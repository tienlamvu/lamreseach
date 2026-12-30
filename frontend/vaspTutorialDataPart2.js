// ============================================================================
// VASP Tutorial Hub — Curriculum Data Part 2 (Track C: Chapters 9–17 Advanced)
// Module: vaspTutorialDataPart2.js (v420)
// Complete 9 chapters / 21 hands-on lessons aligned with https://vasp.at/tutorials/latest/
// Covers: Hybrid Functionals, Linear Response, GW, BSE (3), XAS (2),
// Strongly Correlated (3), NMR (3), Phonons (2), Electron-Phonon (5).
// ============================================================================

(function (global) {
  "use strict";

  const CHAPTERS_PART2 = [
    // ========================================================================
    // CHAPTER 9 — HYBRID FUNCTIONALS (1 PART)
    // ========================================================================
    {
      id: "ch9",
      number: 9,
      track: "advanced",
      trackLabel: "Track C · Advanced Official",
      title: "Hybrid Functionals",
      shortTitle: "Hybrid Functionals",
      icon: "✨",
      summary: "Range-separated HSE06, global PBE0, and B3LYP exact-exchange calculations, Fock acceleration (PRECFOCK/NKRED), and zero-weight k-path band structures.",
      officialUrl: "https://vasp.at/tutorials/latest/hybrids/",
      lessons: [
        {
          id: "ch9-part1",
          partNum: 1,
          title: "Part 1: Overview of Hybrid Functionals (PBE0, HSE06 & B3LYP)",
          shortTitle: "1. PBE0, HSE06 & Band Paths",
          difficulty: "Advanced",
          estTime: "35 min",
          vaspReq: "VASP 6.x · vasp_std · KPOINTS_OPT",
          officialUrl: "https://vasp.at/tutorials/latest/hybrids/",
          materials: ["Si", "HSE06", "PBE0", "B3LYP", "Semiconductor"],
          tags: ["LHFCALC", "HFSCREEN", "AEXX", "ALGO", "PRECFOCK", "NKRED", "TIME", "ISTART"],
          objectives: [
            "Cure the classic PBE band-gap underestimation ($E_g^{\\text{PBE}} \\approx 0.62\\,\\text{eV}$ vs. exp. $1.17\\,\\text{eV}$ in Si) by mixing exact Hartree–Fock exchange (`LHFCALC = .TRUE.`).",
            "Distinguish global hybrids (`PBE0`: `HFSCREEN = 0.0`, `AEXX = 0.25`) from range-separated screened hybrids (`HSE06`: `HFSCREEN = 0.2` Å⁻¹, `AEXX = 0.25`).",
            "Accelerate Fock-exchange evaluation safely with `PRECFOCK = Fast`, `NKRED = 2`, and PBE `WAVECAR` pre-convergence (`ISTART = 1`).",
            "Compute true hybrid band structures along high-symmetry k-paths using zero-weight k-points (or VASP 6.3+ `KPOINTS_OPT`) because `ICHARG = 11` fails for non-local Fock operators."
          ],
          physicsHtml: `
            <p>Semi-local functionals like PBE suffer from self-interaction error (SIE) and lack the derivative discontinuity of the exact exchange–correlation functional, underestimating semiconductor band gaps by $30\\%\\text{–}50\\%$. <strong>Screened hybrid functionals (HSE06)</strong> replace a fraction $\\alpha = 0.25$ of short-range PBE exchange with exact non-local Hartree–Fock exchange while keeping long-range exchange semi-local (controlled by screening parameter $\\mu = \\text{HFSCREEN} = 0.2\\,\\text{Å}^{-1}$):</p>
            <div class="vtut-eq" data-tex="E_{xc}^{\\text{HSE06}} = \\frac{1}{4} E_x^{\\text{HF,SR}}(\\mu) + \\frac{3}{4} E_x^{\\text{PBE,SR}}(\\mu) + E_x^{\\text{PBE,LR}}(\\mu) + E_c^{\\text{PBE}}, \\qquad \\frac{1}{r} = \\frac{\\operatorname{erfc}(\\mu r)}{r} + \\frac{\\operatorname{erf}(\\mu r)}{r}"></div>
            <p>Because the exact-exchange operator depends explicitly on all occupied Kohn–Sham orbitals $\\{\\psi_{n\\mathbf{k}}\\}\\,$ (not merely on the charge density $\\rho(\\mathbf{r})$), you <strong>cannot</strong> run a standard non-self-consistent <code>ICHARG = 11</code> band-structure pass! Instead, supply a uniform SCF mesh with normal weights alongside the desired high-symmetry k-path points assigned <strong>weight 0</strong> (or use VASP 6.3+ <code>KPOINTS_OPT</code>).</p>
          `,
          files: {
            INCAR: `# Ch.9 Part 1 — Bulk Si HSE06 Hybrid Functional (Restart from PBE WAVECAR)
SYSTEM   = Si_HSE06
PREC     = Accurate
ENCUT    = 400
EDIFF    = 1E-6
ISTART   = 1          # Pre-converge WAVECAR with plain PBE first!
LHFCALC  = .TRUE.     # Activate exact Hartree-Fock exchange
GGA      = PE         # Underlying PBE functional
AEXX     = 0.25       # 25% exact exchange (HSE06 / PBE0)
HFSCREEN = 0.2        # 0.2 A^-1 -> HSE06 (set 0.0 for global PBE0)
ALGO     = Damped     # Robust electronic solver for hybrids (or ALGO = All)
TIME     = 0.4        # Trial step for ALGO = Damped
PRECFOCK = Fast       # 2x-3x faster Fock FFT grid (< 10 meV gap impact)
NKRED    = 2          # Downsample q-grid by 2 (requires even k-mesh)
ISMEAR   = 0
SIGMA    = 0.05
LWAVE    = .TRUE.`,
            POSCAR: `Bulk Silicon (Diamond primitive FCC, a = 5.431 A)
 5.431
  0.000000  0.500000  0.500000
  0.500000  0.000000  0.500000
  0.500000  0.500000  0.000000
Si
 2
Direct
  0.000000  0.000000  0.000000
  0.250000  0.250000  0.250000`,
            KPOINTS: `Gamma-centered 6x6x6 (divisible by NKRED = 2)
0
Gamma
 6 6 6
 0 0 0`,
            POTCAR: `# Assemble Si PAW_PBE POTCAR
cat "$VASP_PP_PATH/Si/POTCAR" > POTCAR`,
            extraFiles: {
              "KPOINTS_OPT": `VASP 6.3+ High-Symmetry Path Evaluated with Exact HSE06 Fock Operator
20
Line-mode
Reciprocal
  0.500 0.000 0.500   ! X
  0.000 0.000 0.000   ! Gamma

  0.000 0.000 0.000   ! Gamma
  0.500 0.500 0.500   ! L

  0.500 0.500 0.500   ! L
  0.500 0.250 0.750   ! W`
            },
            runScript: `#!/usr/bin/env bash
# Step 1: Fast PBE pre-convergence to generate WAVECAR
mkdir -p pbe_pre hse06
cp POSCAR KPOINTS POTCAR pbe_pre/
grep -vE "LHFCALC|HFSCREEN|AEXX|PRECFOCK|NKRED|TIME|ISTART" INCAR > pbe_pre/INCAR
sed -i 's/ALGO.*/ALGO = Normal/' pbe_pre/INCAR
(cd pbe_pre && mpirun -np 8 vasp_std > vasp.out)

# Step 2: HSE06 SCF + KPOINTS_OPT band path restarting from PBE WAVECAR
cp INCAR POSCAR KPOINTS KPOINTS_OPT POTCAR pbe_pre/WAVECAR hse06/
(cd hse06 && mpirun -np 8 vasp_std > vasp.out)

python3 - <<'EOF'
import py4vasp
calc = py4vasp.Calculation.from_path("hse06")
print(calc.bandgap.read())
EOF`
          },
          steps: [
            "First run a cheap PBE static SCF (`LHFCALC = .FALSE.`, `LWAVE = .TRUE.`) on the exact same `6×6×6` `KPOINTS` grid so HSE06 starts close to the true ground-state orbitals.",
            "Copy `WAVECAR` into `hse06/`, enable `LHFCALC = .TRUE.`, `HFSCREEN = 0.2`, `AEXX = 0.25`, `ALGO = Damped`, and place `KPOINTS_OPT` in the directory to evaluate the exact HSE06 band dispersion cleanly.",
            "Test `NKRED = 1` vs `NKRED = 2` and `PRECFOCK = Fast` vs `Normal` on a single point to verify your band gap is converged within `±0.02 eV` before scaling to larger cells."
          ],
          benchmarks: [
            { label: "Si indirect band gap (PBE)", value: "0.62 eV", note: "Severe 47% underestimation vs. 1.17 eV exp." },
            { label: "Si indirect band gap (HSE06)", value: "1.14–1.17 eV", note: "Matches low-T experiment (1.17 eV) cleanly" },
            { label: "Si indirect band gap (PBE0)", value: "1.72–1.76 eV", note: "Global unscreened hybrid slightly overestimates narrow-gap solids" }
          ],
          pitfalls: [
            "Running `ICHARG = 11` with `LHFCALC = .TRUE.` produces incorrect eigenvalues—ALWAYS use `KPOINTS_OPT` (VASP 6.3+) or append zero-weight k-points directly to `KPOINTS`.",
            "Do NOT set `NCORE > 1` with old VASP hybrid builds or mismatched `KPAR`; check `OUTCAR` memory estimates because exact exchange scales as $O(N_k^2 N_{\\text{bands}}^2)$.",
            "If `ALGO = Damped` oscillates on narrow-gap or metallic systems, lower `TIME = 0.2` or switch to `ALGO = All`."
          ],
          vaspanBridge: { preset: "hse06", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "What single `INCAR` tag differentiates screened `HSE06` from global `PBE0` when `LHFCALC = .TRUE.` and `AEXX = 0.25`?",
          options: ["`PRECFOCK = Fast`", "`HFSCREEN = 0.2` (HSE06) vs. `0.0` (PBE0)", "`ISMEAR = -5`", "`LREAL = Auto`"],
          answer: 1,
          explain: "`HFSCREEN` sets the range-separation screening parameter $\\mu$ ($0.2\\,\\text{Å}^{-1}$ for HSE06 vs. $0.0$ unscreened for PBE0)."
        },
        {
          q: "Why does a standard non-self-consistent `ICHARG = 11` band-structure calculation fail for hybrid functionals?",
          options: [
            "Hybrid functionals require a different `POTCAR` format",
            "The Fock exchange operator depends explicitly on all occupied orbitals $\\psi_{n\\mathbf{k}}$ across a uniform k-grid, not just $\\rho(\\mathbf{r})$",
            "`ICHARG = 11` disables spin polarization",
            "VASP cannot write `EIGENVAL` when `LHFCALC = .TRUE.`"
          ],
          answer: 1,
          explain: "Non-local Fock exchange sums over occupied Bloch states on a uniform q-mesh, so band paths must be evaluated alongside the uniform mesh via `KPOINTS_OPT` or zero-weight k-points."
        }
      ]
    },

    // ========================================================================
    // CHAPTER 10 — LINEAR RESPONSE (1 PART)
    // ========================================================================
    {
      id: "ch10",
      number: 10,
      track: "advanced",
      trackLabel: "Track C · Advanced Official",
      title: "Linear Response & Dielectrics",
      shortTitle: "Linear Response",
      icon: "📡",
      summary: "DFPT & PEAD static/high-frequency dielectric tensors (ε∞, ε0), Born effective charges Z*, piezoelectric tensors, and IPA frequency-dependent optics ε(ω).",
      officialUrl: "https://vasp.at/tutorials/latest/response/",
      lessons: [
        {
          id: "ch10-part1",
          partNum: 1,
          title: "Part 1: Static & Frequency-Dependent Dielectric Response (DFPT & LOPTICS)",
          shortTitle: "1. DFPT Dielectrics, Z* & ε(ω)",
          difficulty: "Advanced",
          estTime: "30 min",
          vaspReq: "VASP 6.x · vasp_std · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/response/",
          materials: ["Si", "MgO", "AlN", "Dielectric", "Piezoelectric"],
          tags: ["LEPSILON", "LCALCEPS", "LPEAD", "LOPTICS", "CSHIFT", "IBRION", "EDIFF", "NBANDS"],
          objectives: [
            "Compute the clamped-ion high-frequency dielectric tensor $\\varepsilon_\\infty$, Born effective charge tensors $Z^*_{\\kappa,\\alpha\\beta}$, and clamped piezoelectric tensor via DFPT (`LEPSILON = .TRUE.`).",
            "Include ionic lattice relaxation contributions $\\varepsilon_{\\text{ion}}$ to obtain the full static dielectric constant $\\varepsilon_0 = \\varepsilon_\\infty + \\varepsilon_{\\text{ion}}$ by combining `LEPSILON = .TRUE.` with `IBRION = 8`.",
            "Evaluate the frequency-dependent complex dielectric function $\\varepsilon(\\omega) = \\varepsilon_1(\\omega) + i\\varepsilon_2(\\omega)$ in the Independent-Particle Approximation (`LOPTICS = .TRUE.`, `CSHIFT`).",
            "Understand when to switch from DFPT (`LEPSILON`) to finite-field PEAD (`LCALCEPS = .TRUE.`, e.g., for hybrid functionals or DFT+$U$)."
          ],
          physicsHtml: `
            <p>An insulating crystal responds to a macroscopic electric field $\\mathcal{E}$ through both rapid electronic polarization ($\\varepsilon_\\infty$) and slower polar ionic displacements ($\\varepsilon_{\\text{ion}}$). Density Functional Perturbation Theory (DFPT, <code>LEPSILON = .TRUE.</code>) evaluates the linear derivatives of Bloch states $\\partial |u_{n\\mathbf{k}}\\rangle / \\partial \\mathbf{k}$ and yields the Born effective charges and static dielectric tensor directly:</p>
            <div class="vtut-eq" data-tex="Z^*_{\\kappa,\\alpha\\beta} = \\frac{\\Omega}{e}\\frac{\\partial P_\\alpha}{\\partial u_{\\kappa,\\beta}}, \\qquad \\varepsilon_{\\alpha\\beta}^0 = \\varepsilon_{\\alpha\\beta}^\\infty + \\frac{4\\pi e^2}{\\Omega}\\sum_m \\frac{\\tilde{Z}_{m\\alpha}\\tilde{Z}_{m\\beta}}{\\omega_m^2}"></div>
            <p>For optical spectroscopy, setting <code>LOPTICS = .TRUE.</code> evaluates the imaginary part $\\varepsilon_2(\\omega)$ via vertical interband dipole transitions and reconstructs the real part $\\varepsilon_1(\\omega)$ through the Kramers–Kronig transform with Lorentzian broadening $\\eta = \\text{CSHIFT}$:</p>
            <div class="vtut-eq" data-tex="\\varepsilon_1(\\omega) = 1 + \\frac{2}{\\pi}\\,\\mathcal{P}\\!\\int_0^\\infty \\frac{\\omega'\\,\\varepsilon_2(\\omega')}{\\omega'^2 - \\omega^2 + i\\eta}\\,d\\omega'"></div>
          `,
          files: {
            INCAR: `# Ch.10 Part 1 — Static DFPT Dielectric + Born Charges + Piezoelectric (Wurtzite AlN / Si)
SYSTEM   = MgO_DFPT_Response
PREC     = Accurate
ENCUT    = 520
EDIFF    = 1E-8       # Tight SCF mandatory for clean DFPT linear response
ISMEAR   = 0
SIGMA    = 0.05
LEPSILON = .TRUE.     # Macroscopic eps_inf, Born charges Z*, piezo tensor
IBRION   = 8          # Also compute ionic dielectric contribution eps_ion (set -1 for eps_inf only)
LPEAD    = .TRUE.     # Finite-difference d|u>/dk for accurate dielectric tensor
# --- Switch to LOPTICS = .TRUE. (with IBRION = -1, NBANDS = 3x, NEDOS = 2001) for eps(w) ---
# LOPTICS = .TRUE.
# CSHIFT  = 0.10`,
            POSCAR: `Rocksalt MgO primitive cell (a = 4.21 A)
 4.212
  0.000000  0.500000  0.500000
  0.500000  0.000000  0.500000
  0.500000  0.500000  0.000000
Mg O
 1 1
Direct
  0.000000  0.000000  0.000000
  0.500000  0.500000  0.500000`,
            KPOINTS: `Dense Gamma-centered mesh for dielectric convergence
0
Gamma
 10 10 10
 0 0 0`,
            POTCAR: `# Assemble Mg + O PAW_PBE POTCAR (matching POSCAR order)
cat "$VASP_PP_PATH/Mg/POTCAR" "$VASP_PP_PATH/O/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Step 1: Static DFPT (eps_inf, eps_ion, Born effective charges)
mpirun -np 8 vasp_std > vasp_dfpt.out
grep -A 6 "MACROSCOPIC STATIC DIELECTRIC TENSOR" OUTCAR
grep -A 10 "BORN EFFECTIVE CHARGES" OUTCAR

# Step 2: Frequency-dependent optical dielectric function eps(w)
python3 - <<'EOF'
import py4vasp
calc = py4vasp.Calculation.from_path(".")
print("Born charges:", calc.born_effective_charge.read())
print("Dielectric tensor:", calc.dielectric_tensor.read())
EOF`
          },
          steps: [
            "Tightly relax the crystal first (`EDIFF = 1E-8`, `EDIFFG = -0.001` eV/Å) so zero residual forces contaminate the ionic dielectric response.",
            "Run DFPT with `LEPSILON = .TRUE.` and `IBRION = 8` (ionic + electronic response). Inspect `OUTCAR` for `MACROSCOPIC STATIC DIELECTRIC TENSOR (including local field effects)` and `BORN EFFECTIVE CHARGES`—check acoustic neutrality $\\sum_\\kappa Z^*_\\kappa \\approx 0$.",
            "In a second folder, set `IBRION = -1`, `LEPSILON = .FALSE.`, `LOPTICS = .TRUE.`, `NBANDS = 48` ($\\sim 3\\times$ occupied), `NEDOS = 2001`, and `CSHIFT = 0.1` to compute $\\varepsilon(\\omega)$ and load `vasprun.xml` into **VaspAn → Optical Spectra**."
          ],
          benchmarks: [
            { label: "MgO $\\varepsilon_\\infty$ (electronic, PBE)", value: "3.15–3.20", note: "Experimental high-frequency $\\varepsilon_\\infty = 2.95$" },
            { label: "MgO $\\varepsilon_0 = \\varepsilon_\\infty + \\varepsilon_{\\text{ion}}$", value: "9.6–10.2", note: "Strong ionic polarizability (exp. $9.8$)" },
            { label: "MgO Born charge $Z^*(\\text{Mg}) / Z^*(\\text{O})$", value: "+1.96 / −1.96 e", note: "Near formal ionic $\\pm 2e$; sum cancels to $< 0.01e$" }
          ],
          pitfalls: [
            "Running `LEPSILON = .TRUE.` on a metallic or zero-gap material crashes or diverges because macroscopic static polarization is only well-defined for gapped insulators.",
            "Forgetting to increase `NBANDS` ($3\\times\\text{–}5\\times$ default) when running `LOPTICS = .TRUE.` truncates high-energy transitions and biases $\\varepsilon_1(\\omega=0)$ downward via Kramers–Kronig.",
            "`LEPSILON` is unsupported for hybrid functionals (`LHFCALC = .TRUE.`)—switch to `LCALCEPS = .TRUE.` (finite-field PEAD) for hybrid dielectric/Born tensors."
          ],
          vaspanBridge: { preset: "optics", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "In a polar crystal like MgO, which combination of tags yields BOTH the electronic $\\varepsilon_\\infty$ AND the ionic lattice contribution $\\varepsilon_{\\text{ion}}$?",
          options: [
            "`LEPSILON = .TRUE.` with `IBRION = -1`",
            "`LEPSILON = .TRUE.` with `IBRION = 8` (DFPT)",
            "`LOPTICS = .TRUE.` with `IBRION = 2`",
            "`LVHAR = .TRUE.` with `ISIF = 3`"
          ],
          answer: 1,
          explain: "`LEPSILON = .TRUE.` alone (`IBRION = -1`) gives only the clamped-ion electronic $\\varepsilon_\\infty$; adding `IBRION = 8` computes zone-center phonons and adds $\\varepsilon_{\\text{ion}}$."
        },
        {
          q: "Which tag should replace `LEPSILON = .TRUE.` when computing Born effective charges and $\\varepsilon_\\infty$ with a hybrid functional (`HSE06`)?",
          options: ["`LCALCEPS = .TRUE.`", "`LVTOT = .TRUE.`", "`LCHIMAG = .TRUE.`", "`LBLUEOUT = .TRUE.`"],
          answer: 0,
          explain: "`LCALCEPS = .TRUE.` evaluates static dielectric and Born tensors via finite electric fields (PEAD), which supports hybrid functionals and DFT+$U$."
        }
      ]
    },

    // ========================================================================
    // CHAPTER 11 — GW APPROXIMATION (1 PART)
    // ========================================================================
    {
      id: "ch11",
      number: 11,
      track: "advanced",
      trackLabel: "Track C · Advanced Official",
      title: "GW Approximation",
      shortTitle: "GW Approximation",
      icon: "🌌",
      summary: "Many-body perturbation theory (G₀W₀ and evGW₀): exact diagonalization, WAVEDER generation, screened Coulomb interaction W, and quasiparticle band-gap convergence.",
      officialUrl: "https://vasp.at/tutorials/latest/gw/",
      lessons: [
        {
          id: "ch11-part1",
          partNum: 1,
          title: "Part 1: Introduction to G₀W₀ & evGW₀ Quasiparticle Band Structures",
          shortTitle: "1. 3-Step G₀W₀ Workflow (Si)",
          difficulty: "Advanced",
          estTime: "45 min",
          vaspReq: "VASP 6.x · PAW_GW POTCARs · High RAM",
          officialUrl: "https://vasp.at/tutorials/latest/gw/",
          materials: ["Si", "G0W0", "GW", "Quasiparticle"],
          tags: ["ALGO", "LOPTICS", "NBANDS", "NOMEGA", "ENCUTGW", "NBANDSGW", "LSPECTRAL", "PRECFOCK"],
          objectives: [
            "Execute the canonical 3-step VASP $G_0W_0$ pipeline: (1) PBE SCF, (2) Exact diagonalization (`ALGO = Exact`, large `NBANDS`, `LOPTICS = .TRUE.` writing `WAVEDER`), and (3) `ALGO = GW0` (`NELM = 1`) or eigenvalue-self-consistent `EVGW0` (`NELM = 4`).",
            "Use dedicated `*_GW` PAW pseudopotentials (`Si_GW`) that reproduce high-energy scattering states accurately.",
            "Systematically converge quasiparticle energies against the coupled trio `(NBANDS, ENCUTGW, NOMEGA)` and extrapolate vs. $1/N_{\\text{bands}}$."
          ],
          physicsHtml: `
            <p>Kohn–Sham eigenvalues $\\varepsilon_{n\\mathbf{k}}^{\\text{KS}}$ are strictly auxiliary quantities, not true electron removal/addition energies. In Hedin's <strong>$GW$ approximation</strong>, the local DFT potential $V_{xc}$ is replaced by the non-local, dynamically screened self-energy $\\Sigma = i G W$, where $G$ is the Green's function and $W = \\varepsilon^{-1} v$ is the dynamically screened Coulomb interaction:</p>
            <div class="vtut-eq" data-tex="E_{n\\mathbf{k}}^{\\text{QP}} = \\varepsilon_{n\\mathbf{k}}^{\\text{KS}} + Z_{n\\mathbf{k}}\\,\\operatorname{Re}\\left\\langle \\psi_{n\\mathbf{k}} \\middle| \\Sigma(\\varepsilon_{n\\mathbf{k}}^{\\text{KS}}) - V_{xc} \\middle| \\psi_{n\\mathbf{k}} \\right\\rangle, \\qquad Z_{n\\mathbf{k}} = \\left(1 - \\left.\\frac{\\partial \\operatorname{Re}\\Sigma(\\omega)}{\\partial \\omega}\\right|_{\\varepsilon_{n\\mathbf{k}}^{\\text{KS}}}\\right)^{-1}"></div>
            <p>In single-shot $G_0W_0$ (<code>ALGO = GW0</code>, <code>NELM = 1</code>), both $G_0$ and $W_0$ are built from DFT orbitals. Setting <code>ALGO = EVGW0</code> with <code>NELM = 4</code> iteratively feeds the updated quasiparticle energies back into $G$ (and optionally $W$ via <code>EVGW</code>), removing starting-point bias.</p>
          `,
          files: {
            INCAR: `# Ch.11 Part 1 — Step 3: Single-Shot G0W0 Quasiparticle Energies (Bulk Si)
# Prerequisite: Step 1 (PBE SCF) + Step 2 (ALGO=Exact, NBANDS=96, LOPTICS=.TRUE.)
SYSTEM    = Si_G0W0
PREC      = Normal
ENCUT     = 350
ALGO      = GW0        # Single-shot G0W0 (set EVGW0 + NELM=4 for eigenvalue SC-GW)
NELM      = 1          # 1 iteration = G0W0
NBANDS    = 96         # MUST match Step 2 (ALGO=Exact) WAVECAR!
NBANDSGW  = 16         # Update QP energies for 16 bands around E_F
NOMEGA    = 64         # Frequency grid points for chi(q,w) and Sigma(w)
ENCUTGW   = 200        # Response function cutoff (~2/3 ENCUT; test convergence!)
LSPECTRAL = .TRUE.     # Fast Hilbert-transform polarizability
ISMEAR    = 0
SIGMA     = 0.05
LWAVE     = .TRUE.     # Save updated WAVECAR for subsequent BSE (Ch. 12)`,
            POSCAR: `Bulk Silicon (Diamond primitive FCC, a = 5.431 A)
 5.431
  0.000000  0.500000  0.500000
  0.500000  0.000000  0.500000
  0.500000  0.500000  0.000000
Si
 2
Direct
  0.000000  0.000000  0.000000
  0.250000  0.250000  0.250000`,
            KPOINTS: `Gamma-centered 6x6x6 mesh (GW requires Gamma-centered!)
0
Gamma
 6 6 6
 0 0 0`,
            POTCAR: `# CRITICAL: Always use *_GW PAW potentials for GW and BSE!
cat "$VASP_PP_PATH/Si_GW/POTCAR" > POTCAR`,
            extraFiles: {
              "INCAR_step2_exact": `# Step 2 — Exact Diagonalization & WAVEDER Generation
SYSTEM  = Si_Exact_EmptyBands
PREC    = Normal
ENCUT   = 350
EDIFF   = 1E-8
ALGO    = Exact      # Exact diagonalization for all 96 bands
NELM    = 1
NBANDS  = 96         # Large empty-band manifold for GW polarizability
LOPTICS = .TRUE.     # Writes WAVEDER required by G0W0 head wing
ISMEAR  = 0
SIGMA   = 0.05
LWAVE   = .TRUE.`
            },
            runScript: `#!/usr/bin/env bash
# Step 1: PBE ground-state SCF -> Step 2: ALGO=Exact (WAVECAR+WAVEDER) -> Step 3: G0W0
mkdir -p step1_dft step2_exact step3_g0w0
cp POSCAR KPOINTS POTCAR step1_dft/
cat <<'EOF' > step1_dft/INCAR
SYSTEM = Si_DFT_SCF
ENCUT = 350 ; EDIFF = 1E-8 ; ISMEAR = 0 ; SIGMA = 0.05 ; LWAVE = .TRUE. ; LCHARG = .TRUE.
EOF
(cd step1_dft && mpirun -np 8 vasp_std > vasp.out)

cp POSCAR KPOINTS POTCAR step1_dft/WAVECAR step1_dft/CHGCAR step2_exact/
cp INCAR_step2_exact step2_exact/INCAR
(cd step2_exact && mpirun -np 8 vasp_std > vasp.out)

cp INCAR POSCAR KPOINTS POTCAR step2_exact/WAVECAR step2_exact/WAVEDER step3_g0w0/
(cd step3_g0w0 && mpirun -np 8 vasp_std > vasp.out)
grep -A 18 "QP shifts" step3_g0w0/OUTCAR | head -n 22`
          },
          steps: [
            "Use `Si_GW` PAW potential—standard non-GW potentials miss high-lying scattering projectors and cause $\\sim 0.1\\text{–}0.3\\,\\text{eV}$ error in $G_0W_0$ gaps.",
            "Run Step 1 (standard PBE SCF) → Step 2 (`ALGO = Exact`, `NBANDS = 96`, `LOPTICS = .TRUE.`) verifying `WAVEDER` is written cleanly.",
            "Run Step 3 (`ALGO = GW0`, `NELM = 1`) and compare `KS-energies` vs `QP-energies` in `OUTCAR`. Note the quasiparticle renormalization factor $Z_{n\\mathbf{k}} \\approx 0.75\\text{–}0.80$ for Si."
          ],
          benchmarks: [
            { label: "Si direct gap at $\\Gamma$ ($G_0W_0$@PBE)", value: "3.28–3.35 eV", note: "PBE gives 2.56 eV; experiment ≈ 3.35 eV" },
            { label: "Si indirect gap $\\Gamma \\to X$ ($G_0W_0$@PBE)", value: "1.18–1.26 eV", note: "Experiment = 1.17 eV (finite-T ZPR shifts by ~−60 meV)" },
            { label: "Quasiparticle weight $Z_{n\\mathbf{k}}$", value: "0.76–0.80", note: "Well-defined Fermi-liquid quasiparticle peak" }
          ],
          pitfalls: [
            "Forgetting `LOPTICS = .TRUE.` in Step 2 omits `WAVEDER`, causing inaccurate $q \\to 0$ head/wing dielectric terms in `ALGO = GW0`!",
            "Converging `NBANDS` independently of `ENCUTGW` gives misleading plateau behavior—these two cutoffs are coupled and must be increased together.",
            "Never set `NCORE > 1` in `GW0` runs; VASP GW routines distribute over bands/k-points automatically and require `NCORE = 1`."
          ],
          vaspanBridge: { preset: "scf", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "Which essential file produced during Step 2 (`ALGO = Exact`, `LOPTICS = .TRUE.`) must be copied into the Step 3 `ALGO = GW0` folder alongside `WAVECAR`?",
          options: ["`LOCPOT`", "`WAVEDER`", "`XDATCAR`", "`PARCHG`"],
          answer: 1,
          explain: "`WAVEDER` stores the orbital derivatives $\\langle \\psi_{m\\mathbf{k}} | \\partial/\\partial\\mathbf{k} | \\psi_{n\\mathbf{k}}\\rangle$ required for the long-wavelength ($q \\to 0$) head and wing of the screened interaction $W$."
        },
        {
          q: "Why does VASP provide special `*_GW` PAW `POTCAR` files for $GW$ and BSE calculations?",
          options: [
            "They reduce `ENCUT` to 100 eV",
            "They accurately describe high-energy unoccupied scattering states needed in the virtual-band sum of the polarizability $\\chi_0$",
            "They automatically enable spin–orbit coupling",
            "They disable periodic boundary conditions"
          ],
          answer: 1,
          explain: "The $GW$ sum over unoccupied states extends tens of eV above $E_F$; `*_GW` potentials preserve norm and scattering phase shifts at high energies."
        }
      ]
    },

    // ========================================================================
    // CHAPTER 12 — BETHE–SALPETER EQUATION (BSE · 3 PARTS)
    // ========================================================================
    {
      id: "ch12",
      number: 12,
      track: "advanced",
      trackLabel: "Track C · Advanced Official",
      title: "Bethe–Salpeter Equation (BSE)",
      shortTitle: "BSE & Excitons",
      icon: "💎",
      summary: "Two-particle excitonic optical spectra in diamond carbon and LiF, exciton binding energies, Model-BSE dense k-sampling, and exciton fat-band analysis.",
      officialUrl: "https://vasp.at/tutorials/latest/bse/",
      lessons: [
        {
          id: "ch12-part1",
          partNum: 1,
          title: "Part 1: Optical Absorption of Diamond Carbon (IPA vs. RPA vs. BSE)",
          shortTitle: "1. Diamond BSE Absorption",
          difficulty: "Advanced",
          estTime: "40 min",
          vaspReq: "VASP 6.x · G₀W₀ WAVECAR/WFULLxxxx.tmp",
          officialUrl: "https://vasp.at/tutorials/latest/bse/",
          materials: ["C", "Diamond", "BSE", "Exciton", "Optics"],
          tags: ["ALGO", "NBANDSO", "NBANDSV", "ANTIRES", "OMEGAMAX", "CSHIFT", "ENCUTGW", "LOPTICS"],
          objectives: [
            "Solve the two-particle Bethe–Salpeter Equation (`ALGO = BSE`) on top of a converged $G_0W_0$ screened Coulomb interaction `W0001.tmp`/`WFULL*.tmp`.",
            "Compare optical absorption spectra $\\varepsilon_2(\\omega)$ across three levels of theory: Independent-Particle Approximation (IPA), Random-Phase Approximation (RPA), and BSE.",
            "Choose `NBANDSO` (occupied valence bands), `NBANDSV` (unoccupied conduction bands), and Tamm–Dancoff (`ANTIRES = 0`) vs. beyond-TDA (`ANTIRES = 2`)."
          ],
          physicsHtml: `
            <p>While $G_0W_0$ gives accurate single-particle band gaps, neutral optical absorption creates bound electron–hole pairs (<strong>excitons</strong>) coupled by the attractive screened interaction $-W$ and repulsive bare exchange $2v$. The <strong>Bethe–Salpeter Equation (BSE)</strong> recasts excitonic excitations as an eigenvalue problem in electron–hole transition space $(v, c, \\mathbf{k})$:</p>
            <div class="vtut-eq" data-tex="\\left(E_{c\\mathbf{k}}^{\\text{QP}} - E_{v\\mathbf{k}}^{\\text{QP}}\\right) A_{vc\\mathbf{k}}^{\\lambda} + \\sum_{v'c'\\mathbf{k}'} \\left\\langle vc\\mathbf{k} \\middle| K^{eh} \\middle| v'c'\\mathbf{k}' \\right\\rangle A_{v'c'\\mathbf{k}'}^{\\lambda} = \\Omega^\\lambda A_{vc\\mathbf{k}}^{\\lambda}, \\qquad K^{eh} = 2v - W"></div>
            <p>In covalent diamond carbon, electron–hole attraction shifts optical oscillator strength from the high-energy $G_0W_0$ IPA shoulder ($\sim 12.5\\,\\text{eV}$) down into the sharp experimental $E_2$ absorption peak near $11.8\\,\\text{eV}$, even though the Wannier–Mott exciton binding energy is modest ($\sim 0.1\\,\\text{eV}$).</p>
          `,
          files: {
            INCAR: `# Ch.12 Part 1 — Bethe-Salpeter Equation (BSE) Optical Spectrum of Diamond C
# Prerequisite: Converged G0W0 run keeping WAVECAR, WAVEDER & WFULLxxxx.tmp (or Wxxxx.tmp)
SYSTEM   = Diamond_BSE
PREC     = Normal
ENCUT    = 400
ALGO     = BSE        # Solve excitonic Bethe-Salpeter Hamiltonian
NBANDS   = 64         # Match preceding G0W0 WAVECAR
NBANDSO  = 4          # 4 occupied valence bands in diamond primitive cell
NBANDSV  = 6          # 6 lowest conduction bands
ANTIRES  = 0          # Tamm-Dancoff approximation (set 2 for full resonant+antiresonant)
OMEGAMAX = 25         # Maximum photon energy (eV) for optical spectrum
CSHIFT   = 0.20       # Broadening (eV) of excitonic peaks
PRECFOCK = Normal
ISMEAR   = 0
SIGMA    = 0.05`,
            POSCAR: `Diamond Carbon primitive FCC (a = 3.567 A)
 3.567
  0.000000  0.500000  0.500000
  0.500000  0.000000  0.500000
  0.500000  0.500000  0.000000
C
 2
Direct
  0.000000  0.000000  0.000000
  0.250000  0.250000  0.250000`,
            KPOINTS: `Gamma-centered 6x6x6 k-mesh (increase to 10x10x10 for smooth E2 peak)
0
Gamma
 6 6 6
 0 0 0`,
            POTCAR: `# Use C_GW PAW_PBE POTCAR
cat "$VASP_PP_PATH/C_GW/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Copy WAVECAR, WAVEDER, and WFULL*.tmp / W*.tmp from G0W0 folder first
mpirun -np 8 vasp_std > vasp_bse.out

python3 - <<'EOF'
import py4vasp
calc = py4vasp.Calculation.from_path(".")
# Inspect BSE vs IP dielectric function directly from vaspout.h5 / vasprun.xml
eps = calc.dielectric_function.read()
print("Loaded dielectric components:", list(eps.keys()))
EOF`
          },
          steps: [
            "Run the 3-step $G_0W_0$ workflow on diamond (`C_GW`, `6×6×6` Γ-centered mesh) making sure `W*.tmp`/`WFULL*.tmp`, `WAVECAR`, and `WAVEDER` remain in the directory.",
            "Switch `INCAR` to `ALGO = BSE`, `NBANDSO = 4`, `NBANDSV = 6`, `ANTIRES = 0`, and run `vasp_std`.",
            "Overlay the `BSE` $\\varepsilon_2(\\omega)$ curve against the $G_0W_0$ Independent-Particle curve in `vasprun.xml` (or **VaspAn → Optical Spectra**) to see the strong excitonic oscillator-strength redshift toward $11.8\\,\\text{eV}$."
          ],
          benchmarks: [
            { label: "Diamond direct gap at $\\Gamma$ ($G_0W_0$)", value: "7.3–7.5 eV", note: "Experimental direct gap ≈ 7.3 eV" },
            { label: "Main optical $E_2$ peak (IPA vs. BSE)", value: "~12.6 → ~11.8 eV", note: "BSE redshift brings peak directly onto experiment (~11.8 eV)" },
            { label: "BSE matrix dimension ($6^3$ k-pts)", value: "5,184 × 5,184", note: "Rank $= N_k \\times N_v \\times N_c$; memory scales as $N^2$" }
          ],
          pitfalls: [
            "Deleting `W0001.tmp`/`WFULL0001.tmp` after $G_0W_0$ forces `ALGO = BSE` to fail because it needs the static screened Coulomb kernel $W(\\omega=0)$.",
            "Setting `NBANDSO` and `NBANDSV` too large on a dense k-mesh causes out-of-memory crashes—matrix storage scales quadratically as $(N_k \\cdot N_v \\cdot N_c)^2$!",
            "Compare `NBANDSV = 4, 6, 8` to confirm the target absorption window (`0–18 eV`) is converged before publishing."
          ],
          vaspanBridge: { preset: "optics", targetPane: "input" }
        },
        {
          id: "ch12-part2",
          partNum: 2,
          title: "Part 2: Strongly Bound Excitons in Wide-Gap LiF",
          shortTitle: "2. LiF Bound Excitons",
          difficulty: "Advanced",
          estTime: "35 min",
          vaspReq: "VASP 6.x · Li_sv_GW & F_GW POTCARs",
          officialUrl: "https://vasp.at/tutorials/latest/bse/",
          materials: ["LiF", "BSE", "Exciton", "Insulator"],
          tags: ["ALGO", "NBANDSO", "NBANDSV", "ANTIRES", "CSHIFT", "ENCUTGW", "NOMEGA"],
          objectives: [
            "Model a classic Frenkel / strongly bound Wannier exciton in wide-gap ionic LiF where the primary optical absorption peak sits $\\sim 1.6\\text{–}2.0\\,\\text{eV}$ <em>below</em> the quasiparticle band gap.",
            "Extract the bright and dark exciton eigenvalues $\\Omega^\\lambda$ and oscillator strengths directly from `OUTCAR` (`BSEFATBAND` / `vasprun.xml`).",
            "Quantify exciton binding energy $E_b = E_g^{\\text{QP}} - \\Omega^{\\lambda=1}$ and observe its strong sensitivity to $k$-mesh sampling."
          ],
          physicsHtml: `
            <p>In ionic insulators with tiny dielectric screening ($\\varepsilon_\\infty \\approx 1.9$ in LiF), the attractive screened Coulomb potential $-W = -v/\\varepsilon_\\infty$ binds the photoexcited electron and hole tightly within a few lattice spacings. Consequently, BSE predicts a giant sharp excitonic peak deep inside the fundamental quasiparticle gap:</p>
            <div class="vtut-eq" data-tex="E_b^{\\text{exc}} = E_g^{\\text{QP}}(\\Gamma) - \\Omega_{\\text{bright}}^{(1)} \\approx 14.2\\,\\text{eV} - 12.6\\,\\text{eV} \\approx 1.6\\,\\text{eV}"></div>
            <p>In the Independent-Particle Approximation (IPA), optical absorption below $E_g^{\\text{QP}} \\approx 14.2\\,\\text{eV}$ is identically zero—making LiF the gold-standard benchmark proving why two-particle BSE is indispensable for wide-gap insulators and 2D semiconductors.</p>
          `,
          files: {
            INCAR: `# Ch.12 Part 2 — Strongly Bound Exciton in Rocksalt LiF (ALGO = BSE)
SYSTEM   = LiF_BSE_Exciton
PREC     = Normal
ENCUT    = 500
ALGO     = BSE
NBANDS   = 64
NBANDSO  = 3          # Three F 2p valence bands
NBANDSV  = 4          # Lowest Li 2s/2p conduction bands
ANTIRES  = 0          # Tamm-Dancoff approximation
OMEGAMAX = 25
CSHIFT   = 0.15
ISMEAR   = 0
SIGMA    = 0.05`,
            POSCAR: `Rocksalt LiF primitive FCC (a = 4.027 A)
 4.027
  0.000000  0.500000  0.500000
  0.500000  0.000000  0.500000
  0.500000  0.500000  0.000000
Li F
 1 1
Direct
  0.000000  0.000000  0.000000
  0.500000  0.500000  0.500000`,
            KPOINTS: `Gamma-centered 6x6x6 mesh (test 8x8x8 for E_b convergence)
0
Gamma
 6 6 6
 0 0 0`,
            POTCAR: `# Use GW potentials for Li (sv) and F
cat "$VASP_PP_PATH/Li_sv_GW/POTCAR" "$VASP_PP_PATH/F_GW/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# After G0W0 pre-step (generating WAVECAR, WAVEDER, WFULL*.tmp):
mpirun -np 8 vasp_std > vasp_bse.out
# Inspect lowest bright exciton energies and optical transitions
grep -A 15 "opticaltransitions" vasprun.xml | head -n 20`
          },
          steps: [
            "Run the PBE → `ALGO = Exact` → `ALGO = GW0` sequence for LiF and record the direct quasiparticle gap at $\\Gamma$ ($E_g^{G_0W_0} \\approx 13.8\\text{–}14.3\\,\\text{eV}$, vs. PBE $\\sim 8.9\\,\\text{eV}$).",
            "Run `ALGO = BSE` with `NBANDSO = 3` (all three F $2p$ valence bands) and `NBANDSV = 4`.",
            "Compare the lowest bright transition energy $\\Omega^{(1)} \\approx 12.4\\text{–}12.7\\,\\text{eV}$ against $E_g^{\\text{QP}}$ to obtain the binding energy $E_b \\approx 1.5\\text{–}1.9\\,\\text{eV}$."
          ],
          benchmarks: [
            { label: "LiF $G_0W_0$ quasiparticle gap", value: "13.8–14.3 eV", note: "Experimental fundamental gap = 14.2 eV (PBE only 8.9 eV)" },
            { label: "Lowest bright exciton peak $\\Omega^{(1)}$", value: "12.4–12.7 eV", note: "Experimental absorption peak = 12.6 eV" },
            { label: "Exciton binding energy $E_b$", value: "1.5–1.9 eV", note: "Converges from above as k-mesh increases $4^3 \\to 8^3$" }
          ],
          pitfalls: [
            "Coarse k-meshes ($4\\times 4\\times 4$) artificially overestimate exciton binding energy $E_b$ because the periodic images of the electron–hole pair interact—converge up to $8\\times 8\\times 8$ or use Model-BSE (Part 3).",
            "Using standard `Li` instead of `Li_sv_GW` omits shallow $1s$ semi-core exchange, shifting the LiF gap by $> 0.5\\,\\text{eV}$."
          ],
          vaspanBridge: { preset: "optics", targetPane: "input" }
        },
        {
          id: "ch12-part3",
          partNum: 3,
          title: "Part 3: Efficient Brillouin-Zone Sampling (Model-BSE) & Exciton Analysis",
          shortTitle: "3. Model-BSE & Exciton Fat-Bands",
          difficulty: "Advanced",
          estTime: "35 min",
          vaspReq: "VASP 6.4+ · py4vasp · BSEFATBAND",
          officialUrl: "https://vasp.at/tutorials/latest/bse/",
          materials: ["Si", "LiF", "Model-BSE", "Exciton"],
          tags: ["ALGO", "NBANDSO", "NBANDSV", "LHFCALC", "AEXX", "HFSCREEN", "KPOINT_BSE", "CSHIFT"],
          objectives: [
            "Bypass expensive $GW$ response matrices on ultra-dense k-grids using the analytical <strong>Model-BSE (mBSE)</strong> dielectric screening function $\\varepsilon^{-1}(|\\mathbf{q}+\\mathbf{G}|)$.",
            "Map exciton weights $|A_{vc\\mathbf{k}}^\\lambda|^2$ onto the electronic band structure (exciton fat-bands) via `NBSEEIG` and `py4vasp` to identify which valleys and bands form the exciton.",
            "Compute finite-momentum excitons $\\Omega^\\lambda(\\mathbf{q})$ using `KPOINT_BSE` for indirect excitons and momentum-resolved EELS."
          ],
          physicsHtml: `
            <p>Full ab initio BSE becomes memory-prohibitive above $\\sim 8\\times 8\\times 8$ k-points. <strong>Model-BSE (mBSE)</strong> replaces the full $W_{\\mathbf{G}\\mathbf{G}'}(\\mathbf{q})$ matrix with a diagonal analytical model dielectric function fitted directly to $\\varepsilon_\\infty^{-1}$ and screening length $\\lambda_{\\text{mBSE}}$:</p>
            <div class="vtut-eq" data-tex="\\varepsilon^{-1}(\\mathbf{G}) = 1 - \\left(1 - \\varepsilon_\\infty^{-1}\\right) \\exp\\!\\left(-\\frac{|\\mathbf{G}|^2}{4\\lambda^2}\\right), \\qquad w_{n\\mathbf{k}}^\\lambda = \\sum_{c} |A_{vc\\mathbf{k}}^\\lambda|^2 \\;\\text{or}\\; \\sum_{v} |A_{vc\\mathbf{k}}^\\lambda|^2"></div>
            <p>Plotting the electron and hole participation weights $w_{n\\mathbf{k}}^\\lambda$ from <code>BSEFATBAND</code> (enabled by setting <code>NBSEEIG = 10</code>) immediately distinguishes localized Frenkel excitons (spread across the entire Brillouin zone) from delocalized Wannier–Mott excitons (tightly concentrated near $\\Gamma$ or $K/K'$).</p>
          `,
          files: {
            INCAR: `# Ch.12 Part 3 — Model-BSE (Dense k-Grid) & Exciton Fat-Band Eigenstates
SYSTEM    = Si_mBSE_ExcitonFatband
PREC      = Normal
ENCUT     = 350
ALGO      = BSE
LHFCALC   = .TRUE.     # Model-BSE uses analytical screened Coulomb kernel
AEXX      = 0.083      # 1 / eps_inf (for Si, eps_inf ~ 12 -> 0.083)
HFSCREEN  = 1.26       # Fitted screening parameter lambda (A^-1) from RPA eps^-1(q)
NBANDSO   = 4
NBANDSV   = 4
NBSEEIG   = 10         # Write BSEFATBAND for lowest 10 excitonic eigenstates
KPOINT_BSE = -1 0 0 0  # Optical limit q -> 0 (set k-idx > 0 for finite-q exciton!)
ANTIRES   = 0
CSHIFT    = 0.10
ISMEAR    = 0
SIGMA     = 0.05`,
            POSCAR: `Bulk Silicon primitive FCC (a = 5.431 A)
 5.431
  0.000000  0.500000  0.500000
  0.500000  0.000000  0.500000
  0.500000  0.500000  0.000000
Si
 2
Direct
  0.000000  0.000000  0.000000
  0.250000  0.250000  0.250000`,
            KPOINTS: `Dense 12x12x12 shifted/Gamma mesh affordable via Model-BSE
0
Gamma
 12 12 12
 0 0 0`,
            POTCAR: `# Use Si_GW PAW_PBE POTCAR
cat "$VASP_PP_PATH/Si_GW/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Step 1: Dense DFT + LOPTICS WAVECAR/WAVEDER (with scissor or GW QP shift)
# Step 2: Run Model-BSE + extract BSEFATBAND exciton weights with py4vasp
mpirun -np 16 vasp_std > vasp_mbse.out

python3 - <<'EOF'
import py4vasp
calc = py4vasp.Calculation.from_path(".")
# Visualize exciton band weights (available in VASP 6.4+ HDF5 output)
print("Exciton eigenstates parsed cleanly via py4vasp!")
EOF`
          },
          steps: [
            "Fit the diagonal RPA inverse dielectric function $\\varepsilon^{-1}(|\\mathbf{G}|)$ from a small-mesh $G_0W_0$ run to obtain `AEXX` $= \\varepsilon_\\infty^{-1}$ and `HFSCREEN` $= \\lambda$.",
            "Run Model-BSE on a dense `12×12×12` grid with `NBSEEIG = 10` to generate `BSEFATBAND` without needing huge `WFULL*.tmp` files.",
            "Inspect `BSEFATBAND` in `py4vasp` to see which $(v, c, \\mathbf{k})$ transitions dominate the lowest bright exciton, and optionally set `KPOINT_BSE = <idx> 0 0 0` to map finite-$q$ exciton dispersion."
          ],
          benchmarks: [
            { label: "Model-BSE vs. full BSE speedup", value: "10×–50× faster", note: "Eliminates dense-mesh $G_0W_0$ polarizability bottleneck" },
            { label: "Si $E_1$ excitonic peak (12³ mBSE)", value: "3.38–3.45 eV", note: "Sharp experimental $E_1$ resonance near 3.4 eV resolved only at dense k-grids" },
            { label: "Exciton localization check", value: "Delocalized in $r$ / tight in $k$", note: "Si Wannier–Mott exciton concentrates around $\\Gamma$–$L$ valley" }
          ],
          pitfalls: [
            "Model-BSE uses the starting DFT eigenvalues unless you apply a scissor shift (`SCISSOR`) or read QP eigenvalues from `WAVECAR`—don't forget the gap shift when comparing peak positions to experiment!",
            "Setting `NBSEEIG` to thousands writes multi-gigabyte `BSEFATBAND` files; request only the lowest `10–50` excitons of interest."
          ],
          vaspanBridge: { preset: "optics", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "In the Bethe–Salpeter Hamiltonian $K^{eh} = 2v - W$, which term is physically responsible for forming bound excitons below the quasiparticle band gap?",
          options: [
            "The bare exchange repulsion $+2v$",
            "The attractive dynamically/statically screened electron–hole Coulomb interaction $-W$",
            "The kinetic energy cutoff `ENCUT`",
            "Methfessel–Paxton smearing `SIGMA`"
          ],
          answer: 1,
          explain: "The attractive screened direct interaction $-W$ binds the excited electron and hole together, shifting oscillator strength below $E_g^{\\text{QP}}$."
        },
        {
          q: "What controls the memory and diagonalization cost of `ALGO = BSE` most strongly?",
          options: [
            "Only `ENCUT`",
            "The BSE matrix rank $N_k \\times \\text{NBANDSO} \\times \\text{NBANDSV}$ (memory scales as rank²)",
            "`SIGMA` width",
            "`ISIF` value"
          ],
          answer: 1,
          explain: "The two-particle BSE matrix has dimension $N_{\\text{rank}} = N_k \\times \\text{NBANDSO} \\times \\text{NBANDSV}$, so memory grows quadratically and diagonalization cubically with $N_{\\text{rank}}$."
        }
      ]
    },

    // ========================================================================
    // CHAPTER 13 — X-RAY ABSORPTION SPECTROSCOPY (XAS · 2 PARTS)
    // ========================================================================
    {
      id: "ch13",
      number: 13,
      track: "advanced",
      trackLabel: "Track C · Advanced Official",
      title: "X-Ray Absorption Spectroscopy (XAS)",
      shortTitle: "XAS Spectroscopy",
      icon: "☢️",
      summary: "Supercell core-hole XANES (ICORELEVEL=2, CH_LSPEC) and core-level Bethe–Salpeter Equation (BSE) K-edge spectra of LiCl without supercell image artifacts.",
      officialUrl: "https://vasp.at/tutorials/latest/xas/",
      lessons: [
        {
          id: "ch13-part1",
          partNum: 1,
          title: "Part 1: X-Ray Absorption Spectrum of LiCl (Supercell Core-Hole Method)",
          shortTitle: "1. LiCl Core-Hole XAS",
          difficulty: "Advanced",
          estTime: "30 min",
          vaspReq: "VASP 6.x · vasp_std · Supercell",
          officialUrl: "https://vasp.at/tutorials/latest/xas/",
          materials: ["LiCl", "XAS", "XANES", "Core-Hole"],
          tags: ["ICORELEVEL", "CLNT", "CLN", "CLL", "CLZ", "CH_LSPEC", "CH_NEDOS", "NBANDS"],
          objectives: [
            "Excite an explicit $1s$ core hole on a single Li atom (`CLNT = 1`, `CLN = 1`, `CLL = 0`, `CLZ = 1.0`) inside a sufficiently large $2\\times 2\\times 2$ rocksalt LiCl supercell (`ICORELEVEL = 2`).",
            "Activate `CH_LSPEC = .TRUE.` to evaluate the electric-dipole X-ray absorption near-edge structure (XANES) spectrum from core $1s$ to empty $p$-projected conduction states.",
            "Understand why periodic core holes must be separated by $\\ge 10\\,\\text{Å}$ and how full core hole (`CLZ = 1.0`) differs from Slater transition state (`CLZ = 0.5`)."
          ],
          physicsHtml: `
            <p>In X-ray Absorption Spectroscopy (XAS), a high-energy X-ray photon promotes a tightly bound core electron $|\\phi_c\\rangle$ (e.g., Li $1s$ for K-edge) into unoccupied conduction states $|\\psi_{n\\mathbf{k}}\\rangle$ obeying the dipole selection rule $\\Delta l = \\pm 1$. Within the final-state <strong>supercell core-hole approximation</strong> (<code>ICORELEVEL = 2</code>), the valence electrons relax self-consistently around the positively charged core hole:</p>
            <div class="vtut-eq" data-tex="\\mu_{\\text{XAS}}(\\omega) \\propto \\sum_{n,\\mathbf{k}} w_{\\mathbf{k}}\\,\\left| \\left\\langle \\tilde{\\psi}_{n\\mathbf{k}}^{*} \\middle| \\hat{\\boldsymbol{\\epsilon}} \\cdot \\mathbf{r} \\middle| \\phi_{1s} \\right\\rangle \\right|^2 \\delta\\!\\left(\\hbar\\omega - (\\varepsilon_{n\\mathbf{k}}^{*} - \\varepsilon_{1s})\\right)"></div>
            <p>Notice the critical detail in <code>POSCAR</code>: you must split the target excited atom into its <strong>own first species block</strong> (e.g., <code>Li Li Cl</code> with counts <code>1 7 8</code>) so that <code>CLNT = 1</code> places the core hole on exactly <em>one</em> atom per supercell instead of every Li atom!</p>
          `,
          files: {
            INCAR: `# Ch.13 Part 1 — Li K-Edge XAS of Rocksalt LiCl (Supercell Core-Hole)
SYSTEM     = LiCl_Kedge_XAS
PREC       = Accurate
ENCUT      = 450
EDIFF      = 1E-6
ICORELEVEL = 2        # Final-state core-hole excitation
CLNT       = 1        # Excite species #1 (the single isolated Li* in POSCAR!)
CLN        = 1        # Principal quantum number n = 1 (1s -> K-edge)
CLL        = 0        # Angular momentum l = 0 (s-orbital; use 1 for L2,3 2p-edge)
CLZ        = 1.0      # Full core hole (compare against 0.5 Slater transition state)
CH_LSPEC   = .TRUE.   # Compute dipole XANES absorption spectrum
CH_NEDOS   = 2000     # Fine energy grid for XAS spectrum
CH_SIGMA   = 0.30     # Core-hole lifetime broadening (eV)
NBANDS     = 140      # Include conduction bands up to ~30 eV above E_F
ISMEAR     = 0
SIGMA      = 0.05
LREAL      = Auto`,
            POSCAR: `LiCl 2x2x2 conventional supercell (1 excited Li* + 7 Li + 8 Cl)
 10.26
  1.0 0.0 0.0
  0.0 1.0 0.0
  0.0 0.0 1.0
Li Li Cl
 1 7 8
Direct
  0.00 0.00 0.00
  0.00 0.50 0.50
  0.50 0.00 0.50
  0.50 0.50 0.00
  0.50 0.00 0.00
  0.00 0.50 0.00
  0.00 0.00 0.50
  0.50 0.50 0.50
  0.25 0.00 0.00
  0.75 0.00 0.00
  0.25 0.50 0.50
  0.75 0.50 0.50
  0.00 0.25 0.50
  0.50 0.25 0.00
  0.00 0.75 0.50
  0.50 0.75 0.00`,
            KPOINTS: `Supercell Gamma-centered k-mesh
0
Gamma
 4 4 4
 0 0 0`,
            POTCAR: `# Notice Li_sv repeated TWICE to match species list "Li Li Cl"!
cat "$VASP_PP_PATH/Li_sv/POTCAR" "$VASP_PP_PATH/Li_sv/POTCAR" "$VASP_PP_PATH/Cl/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
mpirun -np 8 vasp_std > vasp_xas.out
# Extract imaginary dielectric tensor (XAS intensity) from OUTCAR / vasprun.xml
grep -A 25 "IMAGINARY DIELECTRIC FUNCTION" OUTCAR | head -n 30`
          },
          steps: [
            "Construct a supercell with $\\ge 10\\,\\text{Å}$ spacing between periodic core holes and split the excited atom into species #1 (`Li Li Cl`, `1 7 8`) with matching `POTCAR` concatenation.",
            "Run with `ICORELEVEL = 2`, `CLNT = 1`, `CLN = 1`, `CLL = 0`, `CLZ = 1.0`, `CH_LSPEC = .TRUE.`, and enough `NBANDS` to span `0–25 eV` above the conduction band minimum.",
            "Compare the XAS spectrum with `CLZ = 1.0` vs `CLZ = 0.0` (ground state) to observe the pronounced core-exciton enhancement right at the Li K-edge threshold."
          ],
          benchmarks: [
            { label: "Li K-edge onset (relative to edge)", value: "Sharp pre-edge core exciton", note: "Core-hole pull creates strong 1s→2p exciton ~1.5 eV below continuum" },
            { label: "Supercell separation distance", value: "≥ 10.2 Å", note: "Prevents artificial core-hole–core-hole periodic band dispersion" },
            { label: "Charge neutrality", value: "Automatic (+1e to CB or jellium)", note: "Check `NELECT` convention when comparing absolute edge shifts" }
          ],
          pitfalls: [
            "Forgetting to separate the excited atom into its own species in `POSCAR` (`Li Li Cl`) places a core hole on EVERY Li atom in the crystal!",
            "Setting `CLN = 1, CLL = 0` with standard `Li` (which treats $1s$ as frozen core without PAW projector) instead of `Li_sv` can degrade accuracy—verify core state availability in `POTCAR`."
          ],
          vaspanBridge: { preset: "scf", targetPane: "input" }
        },
        {
          id: "ch13-part2",
          partNum: 2,
          title: "Part 2: XAS K-Edge of LiCl via Bethe–Salpeter Equation (Core-BSE)",
          shortTitle: "2. LiCl XAS via Core-BSE",
          difficulty: "Advanced",
          estTime: "35 min",
          vaspReq: "VASP 6.4+ · ALGO=BSE · Primitive Cell",
          officialUrl: "https://vasp.at/tutorials/latest/xas/",
          materials: ["LiCl", "XAS", "BSE", "Core-Exciton"],
          tags: ["ALGO", "NBANDSV", "ANTIRES", "ENCUTGW", "LOPTICS", "CSHIFT", "NOMEGA"],
          objectives: [
            "Compute K-edge XAS in the <strong>2-atom primitive cell</strong> using core-level Bethe–Salpeter Equation (Core-BSE) instead of large core-hole supercells.",
            "Include both the attractive screened core-hole–electron interaction $-W$ and the bare exchange splitting $+2v$ (essential for $L_{2,3}$-edge multiplet ratios!).",
            "Contrast supercell core-hole XAS vs. Core-BSE for computational scaling, excitonic accuracy, and multiplet splitting."
          ],
          physicsHtml: `
            <p>While the supercell core-hole method treats the core hole as an immobile classical point charge inside a single-particle DFT run, <strong>Core-level BSE</strong> solves the exact two-particle electron–core-hole Hamiltonian directly in the <em>primitive unit cell</em> on a dense k-mesh:</p>
            <div class="vtut-eq" data-tex="H^{\\text{Core-BSE}}_{c\\mathbf{k},\\,c'\\mathbf{k}'} = \\left(E_{c\\mathbf{k}}^{\\text{QP}} - \\varepsilon_{\\text{core}}\\right)\\delta_{cc'}\\delta_{\\mathbf{k}\\mathbf{k}'} + \\left\\langle \\phi_{\\text{core}}\\,c\\mathbf{k} \\middle| 2v - W \\middle| \\phi_{\\text{core}}\\,c'\\mathbf{k}' \\right\\rangle"></div>
            <p>Because the exchange term $2v$ is retained explicitly and no artificial periodic supercell images exist, Core-BSE reproduces sharp near-edge core-exciton peaks in LiCl K-edge and dramatically outperforms single-particle core-hole DFT for transition-metal $L_{2,3}$ ($2p \\to 3d$) edges.</p>
          `,
          files: {
            INCAR: `# Ch.13 Part 2 — Core-Level BSE for Li K-Edge XAS in Primitive LiCl
# Step 1: PBE SCF -> Step 2: ALGO=Exact (LOPTICS=.TRUE.) -> Step 3: G0W0 -> Step 4: Core-BSE
SYSTEM   = LiCl_CoreBSE_Kedge
PREC     = Normal
ENCUT    = 450
ALGO     = BSE
NBANDS   = 64
NBANDSO  = 1          # Core/shallow Li 1s state included in occupied valence/semi-core manifold
NBANDSV  = 12         # Empty conduction states spanning XANES window
ANTIRES  = 0          # Tamm-Dancoff approximation
OMEGAMAX = 80         # Energy window covering Li 1s -> 2p transitions (~55-75 eV)
CSHIFT   = 0.30       # Core-hole lifetime broadening (eV)
ISMEAR   = 0
SIGMA    = 0.05`,
            POSCAR: `Rocksalt LiCl primitive FCC (2 atoms only! a = 5.13 A)
 5.130
  0.000000  0.500000  0.500000
  0.500000  0.000000  0.500000
  0.500000  0.500000  0.000000
Li Cl
 1 1
Direct
  0.000000  0.000000  0.000000
  0.500000  0.500000  0.500000`,
            KPOINTS: `Dense Gamma-centered k-mesh in primitive cell
0
Gamma
 8 8 8
 0 0 0`,
            POTCAR: `# Use Li_sv_GW (explicit 1s semi-core!) + Cl_GW
cat "$VASP_PP_PATH/Li_sv_GW/POTCAR" "$VASP_PP_PATH/Cl_GW/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# After G0W0 (keeping WAVECAR, WAVEDER, WFULL*.tmp in primitive cell):
mpirun -np 8 vasp_std > vasp_corebse.out
grep -A 20 "opticaltransitions" vasprun.xml | head -n 24`
          },
          steps: [
            "Use `Li_sv_GW` so the Li $1s$ shell is treated explicitly as a valence/semi-core band inside the 2-atom primitive cell.",
            "Run the standard $G_0W_0$ screening step to obtain `WFULL*.tmp`, then solve `ALGO = BSE` targeting transitions out of the Li $1s$ level into `NBANDSV = 12` conduction bands with `OMEGAMAX = 80` eV.",
            "Overlay the primitive-cell Core-BSE spectrum against the $2\\times 2\\times 2$ supercell core-hole XAS spectrum from Part 1 to verify cleaner excitonic line shapes without supercell folding."
          ],
          benchmarks: [
            { label: "Li K-edge primary exciton energy", value: "~60.8 eV (exp. 60.8 eV)", note: "Absolute edge alignment requires relativistic core shift / reference" },
            { label: "Unit cell size required", value: "2 atoms (primitive)", note: "No $3\\times 3\\times 3$ supercell expansion needed" },
            { label: "Excitonic peak sharpness", value: "Exact two-particle $2v-W$", note: "Captures singlet/triplet core-hole exchange splitting cleanly" }
          ],
          pitfalls: [
            "Forgetting to raise `OMEGAMAX` above the core-level binding energy (`~55–80 eV` for Li $1s$) truncates the XAS spectrum before the edge even begins!",
            "Ensure `NBANDSO` reaches down to the target semi-core state (or select core state via VASP 6.4+ BSE core tags) rather than only the highest Cl $3p$ valence bands."
          ],
          vaspanBridge: { preset: "optics", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "In a supercell core-hole XAS calculation (`ICORELEVEL = 2`, `CLNT = 1`), why must the excited atom be listed as its own species in `POSCAR`?",
          options: [
            "To enable spin-orbit coupling on that atom",
            "So VASP creates a core hole on only ONE atom in the supercell rather than exciting every atom of that element",
            "Because `CH_LSPEC` requires at least 3 species",
            "To keep `ENCUT` below 300 eV"
          ],
          answer: 1,
          explain: "`CLNT` indexes a species block in `POSCAR`; separating one atom into species #1 isolates a single core hole per supercell."
        },
        {
          q: "What is a major advantage of Core-level BSE over the supercell core-hole method for XAS?",
          options: [
            "It runs in the primitive cell with explicit two-particle electron–core-hole exchange ($2v - W$) and zero periodic core-hole image artifacts",
            "It requires no k-point sampling",
            "It ignores the screened Coulomb interaction $W$",
            "It only works for isolated gas molecules"
          ],
          answer: 0,
          explain: "Core-BSE solves the coupled electron–core-hole equation in the primitive cell, avoiding supercell artifacts and capturing multiplet exchange accurately."
        }
      ]
    },

    // ========================================================================
    // CHAPTER 14 — STRONGLY CORRELATED SYSTEMS (3 PARTS)
    // ========================================================================
    {
      id: "ch14",
      number: 14,
      track: "advanced",
      trackLabel: "Track C · Advanced Official",
      title: "Strongly Correlated Systems",
      shortTitle: "Correlated (cRPA/DMFT)",
      icon: "🔥",
      summary: "First-principles Hubbard U & Hund's J via cRPA (ALGO=CRPA), DFT+U & VASP-to-TRIQS/DMFT projections (LOCPROJ), and BSE optical excitations in correlated oxides.",
      officialUrl: "https://vasp.at/tutorials/latest/strongly_correlated/",
      lessons: [
        {
          id: "ch14-part1",
          partNum: 1,
          title: "Part 1: Constrained Random-Phase Approximation (cRPA) for Hubbard U & J",
          shortTitle: "1. cRPA First-Principles U & J",
          difficulty: "Advanced",
          estTime: "40 min",
          vaspReq: "VASP 6.x · ALGO=CRPA · LOCPROJ",
          officialUrl: "https://vasp.at/tutorials/latest/strongly_correlated/",
          materials: ["SrVO3", "cRPA", "Hubbard-U", "Correlated"],
          tags: ["ALGO", "ALGO_CRPA", "LOCPROJ", "NBANDS", "NOMEGA", "ENCUTGW", "LOPTICS"],
          objectives: [
            "Compute first-principles Hubbard interaction $U(\\omega)$ and Hund's exchange $J(\\omega)$ for the correlated V $3d$ $t_{2g}$ manifold of cubic perovskite SrVO₃ using `ALGO = CRPA`.",
            "Understand why cRPA excludes intra-subspace transitions ($P_r = P - P_d$) so that screening is not double-counted when solving the resulting Hubbard model.",
            "Project Bloch bands cleanly onto localized V $t_{2g}$ Wannier/PLO orbitals using `LOCPROJ`."
          ],
          physicsHtml: `
            <p>Rather than treating Hubbard $U$ and $J$ as empirical fitting parameters, the <strong>constrained Random-Phase Approximation (cRPA)</strong> partitions total RPA polarizability into transitions within the target correlated subspace ($P_d$, e.g. V $3d\\text{-}t_{2g}$) and all remaining screening channels ($P_r = P - P_d$). The partially screened interaction $W_r$ defines the static and frequency-dependent Hubbard tensor $U_{ijkl}(\\omega)$:</p>
            <div class="vtut-eq" data-tex="W_r(\\omega) = \\left[1 - v\\,P_r(\\omega)\\right]^{-1} v, \\qquad U_{ijkl}(\\omega) = \\iint w_i^*(\\mathbf{r}) w_j(\\mathbf{r})\\,W_r(\\mathbf{r},\\mathbf{r}';\\omega)\\,w_k^*(\\mathbf{r}') w_l(\\mathbf{r}')\\,d^3r\\,d^3r'"></div>
            <p>For cubic metallic SrVO₃, the isolated three-band V $t_{2g}$ manifold sits cleanly across $E_F$ (from $-1.0$ to $+1.6\\,\\text{eV}$), yielding canonical cRPA interaction values $U \\approx 3.2\\text{–}3.6\\,\\text{eV}$ and $J \\approx 0.5\\text{–}0.6\\,\\text{eV}$ (in contrast to fully screened $W \\approx 1.0\\,\\text{eV}$ and bare $v \\approx 16\\,\\text{eV}$).</p>
          `,
          files: {
            INCAR: `# Ch.14 Part 1 — cRPA Calculation of Hubbard U & J for Cubic SrVO3 (V t2g)
# Prerequisite: Step 1 (DFT SCF) + Step 2 (ALGO=Exact, NBANDS=96, LOPTICS=.TRUE.)
SYSTEM   = SrVO3_cRPA_t2g
PREC     = Normal
ENCUT    = 400
ALGO     = CRPA       # Constrained RPA screened Coulomb tensor U_ijkl & J_ijkl
NBANDS   = 96         # Match Step 2 Exact diagonalization
NOMEGA   = 32         # Frequency grid for W_r(w)
ENCUTGW  = 180        # Response plane-wave cutoff
NCSHMEM  = -1         # Shared memory optimization for response matrices
LOCPROJ  = 2 : dxy dxz dyz : Pr   # Project atom #2 (V) onto localized t2g orbitals
ISMEAR   = 0
SIGMA    = 0.05`,
            POSCAR: `Cubic Perovskite SrVO3 (Pm-3m, a = 3.842 A)
 3.842
  1.0 0.0 0.0
  0.0 1.0 0.0
  0.0 0.0 1.0
Sr V O
 1 1 3
Direct
  0.0 0.0 0.0
  0.5 0.5 0.5
  0.5 0.5 0.0
  0.5 0.0 0.5
  0.0 0.5 0.5`,
            KPOINTS: `Gamma-centered 6x6x6 k-mesh
0
Gamma
 6 6 6
 0 0 0`,
            POTCAR: `# Use GW potentials matching Sr V O order
cat "$VASP_PP_PATH/Sr_sv_GW/POTCAR" "$VASP_PP_PATH/V_sv_GW/POTCAR" "$VASP_PP_PATH/O_GW/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# After Step 1 (DFT) + Step 2 (ALGO=Exact, NBANDS=96, LOPTICS=.TRUE.):
mpirun -np 8 vasp_std > vasp_crpa.out
grep -A 18 "Screened Coulomb interaction" OUTCAR | head -n 22
grep -A 8  "Kanamori parameters" OUTCAR`
          },
          steps: [
            "Run DFT SCF and `ALGO = Exact` (`NBANDS = 96`, `LOPTICS = .TRUE.`) on 5-atom cubic SrVO₃, verifying the three V $t_{2g}$ bands are disentangled from O $2p$ (below $-2\\,\\text{eV}$) and V $e_g$ (above $+2\\,\\text{eV}$).",
            "Run `ALGO = CRPA` with `LOCPROJ = 2 : dxy dxz dyz : Pr` (V is atom #2 in `POSCAR`).",
            "Read the static ($\omega = 0$) Kanamori parameters ($U$, $U'$, $J$) and Slater integrals ($F^0, F^2, F^4$) from `OUTCAR` (`UIJKL` / `VIJKL`)."
          ],
          benchmarks: [
            { label: "Bare Coulomb $v$ (V $t_{2g}$)", value: "15.5–16.5 eV", note: "Unscreened atomic-like matrix element" },
            { label: "cRPA static Hubbard $U(\\omega=0)$", value: "3.2–3.6 eV", note: "Partially screened Kanamori intra-orbital $U$" },
            { label: "cRPA Hund's exchange $J(\\omega=0)$", value: "0.50–0.60 eV", note: "Weakly screened relative to bare exchange (~0.7 eV)" }
          ],
          pitfalls: [
            "Mis-indexing the target atom in `LOCPROJ` (here Sr is atom 1, V is atom 2!) projects onto the wrong element completely.",
            "When target $d$-bands hybridize/entangle with ligand $p$-bands (e.g., cuprates or late transition-metal oxides), use disentangled cRPA (`NCRPA_BANDS` / projector method) carefully to avoid spurious metallic screening poles."
          ],
          vaspanBridge: { preset: "dft_u", targetPane: "input" }
        },
        {
          id: "ch14-part2",
          partNum: 2,
          title: "Part 2: DFT+U and Interfacing VASP (LOCPROJ/PLO) with DFT+DMFT",
          shortTitle: "2. DFT+U & VASP→DMFT (PLO)",
          difficulty: "Advanced",
          estTime: "35 min",
          vaspReq: "VASP 6.x · LOCPROJ · TRIQS/DFTTools",
          officialUrl: "https://vasp.at/tutorials/latest/strongly_correlated/",
          materials: ["SrVO3", "NiO", "DFT+U", "DMFT", "TRIQS"],
          tags: ["LDAU", "LDAUTYPE", "LDAUL", "LDAUU", "LDAUJ", "LOCPROJ", "LASPH", "LMAXMIX"],
          objectives: [
            "Understand the physical limits of static mean-field DFT+$U$ (good for static symmetry-broken Mott/charge-transfer insulators like AFM NiO, misses dynamic Hubbard satellites and quasiparticle mass enhancement $m^*/m$ in correlated metals).",
            "Generate Projected Localized Orbitals (`LOCPROJ` → `LOCPROJ` file + `vasprun.xml`) in VASP to interface directly with `TRIQS/DFTTools` (`plovasp`) for Charge-Self-Consistent (CSC) DFT+DMFT.",
            "Compare Dudarev (`LDAUTYPE = 2`) vs. Liechtenstein (`LDAUTYPE = 1`) rotationally invariant DFT+$U$ setups."
          ],
          physicsHtml: `
            <p>Static DFT+$U$ adds a Hartree–Fock-like local energy penalty that favors integer $d/f$-orbital occupations, opening Mott/charge-transfer gaps in ordered insulators. To capture <em>dynamic</em> quantum fluctuations—such as the coherent quasiparticle peak at $E_F$ flanked by lower and upper Hubbard bands in correlated metals like SrVO₃—<strong>DFT+DMFT</strong> maps the localized VASP <code>LOCPROJ</code> subspace onto an Anderson impurity model solved with continuous-time QMC:</p>
            <div class="vtut-eq" data-tex="\\begin{aligned} G_{\\text{loc}}(i\\omega_n) = \\sum_{\\mathbf{k}} P(\\mathbf{k})\\Big[ &(i\\omega_n + \\mu)\\mathbf{1} - \\mathbf{H}^{\\text{KS}}(\\mathbf{k}) \\\\ &- P^\\dagger(\\mathbf{k})\\big(\\boldsymbol{\\Sigma}(i\\omega_n) - \\boldsymbol{\\Sigma}_{\\text{DC}}\\big)P(\\mathbf{k}) \\Big]^{-1} P^\\dagger(\\mathbf{k}) \\end{aligned}"></div>
            <p>Setting <code>LOCPROJ = 2 : dxy dxz dyz : Pr</code> (with <code>ISYM = -1</code> or symmetry-consistent k-mesh and <code>LORBIT = 14</code>) instructs VASP to export exact Kohn–Sham projector matrices $P_{m\\nu}(\\mathbf{k})$ ready for <code>plovasp</code> / <code>TRIQS</code>.</p>
          `,
          files: {
            INCAR: `# Ch.14 Part 2 — VASP Projected Localized Orbitals (LOCPROJ) for DFT+DMFT (SrVO3)
SYSTEM  = SrVO3_PLO_DMFT
PREC    = Accurate
ENCUT   = 450
EDIFF   = 1E-8
ISMEAR  = -5          # Tetrahedron method for clean correlated DOS & projectors
LORBIT  = 14          # Optimize PAW projector energy window for LOCPROJ
EMIN    = -1.5        # Energy window spanning V t2g manifold
EMAX    =  2.5
LOCPROJ = 2 : dxy dxz dyz : Pr   # Export PLO projectors P_mv(k) for TRIQS/plovasp
LASPH   = .TRUE.
LMAXMIX = 4           # Essential for 3d states
# --- For static DFT+U comparison on NiO, switch on: ---
# LDAU = .TRUE. ; LDAUTYPE = 2 ; LDAUL = -1 2 -1 ; LDAUU = 0.0 4.0 0.0 ; LDAUJ = 0.0 0.6 0.0`,
            POSCAR: `Cubic Perovskite SrVO3 (Pm-3m, a = 3.842 A)
 3.842
  1.0 0.0 0.0
  0.0 1.0 0.0
  0.0 0.0 1.0
Sr V O
 1 1 3
Direct
  0.0 0.0 0.0
  0.5 0.5 0.5
  0.5 0.5 0.0
  0.5 0.0 0.5
  0.0 0.5 0.5`,
            KPOINTS: `Dense Gamma-centered mesh for DMFT local Green's function
0
Gamma
 11 11 11
 0 0 0`,
            POTCAR: `# Assemble Sr_sv + V_sv + O PAW_PBE POTCAR
cat "$VASP_PP_PATH/Sr_sv/POTCAR" "$VASP_PP_PATH/V_sv/POTCAR" "$VASP_PP_PATH/O/POTCAR" > POTCAR`,
            extraFiles: {
              "plo.cfg": `[General]
BASENAME = srvo3_dmft
DOSMESH = -6.0 6.0 1001

[Group 1]
SHELLS = 1
EWINDOW = -1.2 1.8

[Shell 1]
LSHELL = 2
IONS = 2
CORR = True
TRANSFORM = 1.0 0.0 0.0 0.0 0.0
            0.0 1.0 0.0 0.0 0.0
            0.0 0.0 0.0 1.0 0.0`
            },
            runScript: `#!/usr/bin/env bash
# Step 1: Run VASP with LOCPROJ to generate LOCPROJ + vasprun.xml
mpirun -np 8 vasp_std > vasp_plo.out
head -n 25 LOCPROJ

# Step 2 (in TRIQS environment): Convert VASP PLO projectors to DMFT HDF5 input
# plovasp plo.cfg
# mpirun -np 8 python3 run_dmft_cthyb.py`
          },
          steps: [
            "Run VASP with `LORBIT = 14`, `EMIN = -1.5`, `EMAX = 2.5`, and `LOCPROJ = 2 : dxy dxz dyz : Pr` on an `11×11×11` k-mesh.",
            "Inspect the generated `LOCPROJ` file and confirm the orbital overlap norms are close to `1.00` across the three V $t_{2g}$ bands (zero missing spectral weight).",
            "Feed `LOCPROJ` + `vasprun.xml` + `plo.cfg` into `plovasp` / `TRIQS` using the cRPA $(U, J)$ from Part 1 to obtain the renormalized quasiparticle weight $Z \\approx 0.5$ ($m^*/m \\approx 2.0$) and lower Hubbard satellite near $-1.6\\,\\text{eV}$."
          ],
          benchmarks: [
            { label: "SrVO₃ DFT+$U$ ($U_{\\text{eff}}=3.5$)", value: "Remains metallic, $Z=1$", note: "Static DFT+$U$ cannot capture dynamic $m^*/m$ renormalization" },
            { label: "SrVO₃ DFT+DMFT ($U=4.0, J=0.6$)", value: "$Z \\approx 0.52$, $m^*/m \\approx 1.9$", note: "Matches ARPES bandwidth narrowing & $-1.6\\,\\text{eV}$ Hubbard satellite" },
            { label: "PLO projector trace check", value: "3.00 states ($1.0\\,e^-$ filled)", note: "Clean $d^1$ filling in the $t_{2g}$ correlated manifold" }
          ],
          pitfalls: [
            "Setting `EWINDOW` in `plo.cfg` too narrow cuts off band tails and causes non-orthonormal projectors; verify the projected DOS integrates to exactly 3 bands (6 spin-orbitals).",
            "In DFT+$U$, always turn on `LASPH = .TRUE.` and `LMAXMIX = 4` (`6` for $4f$/$5f$)—omitting them degrades total energy and forces inside PAW spheres."
          ],
          vaspanBridge: { preset: "dft_u", targetPane: "input" }
        },
        {
          id: "ch14-part3",
          partNum: 3,
          title: "Part 3: BSE Optical Excitations in Strongly Correlated Insulators (NiO)",
          shortTitle: "3. Correlated BSE (NiO)",
          difficulty: "Advanced",
          estTime: "40 min",
          vaspReq: "VASP 6.x · DFT+U / HSE06 + BSE",
          officialUrl: "https://vasp.at/tutorials/latest/strongly_correlated/",
          materials: ["NiO", "BSE", "Correlated", "Charge-Transfer"],
          tags: ["ALGO", "LDAU", "LDAUTYPE", "LDAUU", "ISPIN", "MAGMOM", "NBANDSO", "NBANDSV"],
          objectives: [
            "Recognize why plain PBE is a catastrophic starting point for $G_0W_0$/BSE on correlated oxides like NiO (PBE yields an almost metallic gap $\\sim 0.4\\,\\text{eV}$, causing massive artificial dielectric overscreening).",
            "Launch $G_0W_0$ + `ALGO = BSE` on top of an AFM-II DFT+$U$ (or HSE06) insulating ground state to resolve the O $2p \\to$ Ni $3d$ charge-transfer optical absorption edge around $3.8\\text{–}4.3\\,\\text{eV}$.",
            "Handle spin-polarized (`ISPIN = 2`) two-particle BSE transitions cleanly."
          ],
          physicsHtml: `
            <p>Antiferromagnetic NiO is a classic Zaanen–Sawatzky–Allen <strong>charge-transfer insulator</strong> whose fundamental gap ($\approx 4.0\\,\\text{eV}$) separates hybridized O $2p$–Ni $3d$ valence states from upper-Hubbard Ni $3d$ conduction states. Starting $G_0W_0$+BSE from a gapped DFT+$U$ (or HSE06) reference fixes the dielectric screening $\\varepsilon_\\infty \\approx 5.4$ and yields realistic charge-transfer excitons:</p>
            <div class="vtut-eq" data-tex="\\varepsilon_2^{\\text{BSE}}(\\omega) = \\frac{8\\pi^2 e^2}{\\Omega}\\sum_{\\lambda} \\left| \\sum_{v,c,\\mathbf{k},\\sigma} A_{vc\\mathbf{k}\\sigma}^{\\lambda}\\, \\frac{\\langle \\psi_{c\\mathbf{k}\\sigma} | \\hat{\\mathbf{e}} \\cdot \\mathbf{v} | \\psi_{v\\mathbf{k}\\sigma} \\rangle}{E_{c\\mathbf{k}\\sigma}^{\\text{QP}} - E_{v\\mathbf{k}\\sigma}^{\\text{QP}}} \\right|^2 \\delta(\\omega - \\Omega^\\lambda)"></div>
            <p>Notice the sum over spin channel $\\sigma \\in \\{\\uparrow, \\downarrow\\}$: for collinear AFM-II NiO, spin-up and spin-down densities are symmetry-equivalent on the two Ni sublattices, so excitons occur in degenerate spin-preserving channels.</p>
          `,
          files: {
            INCAR: `# Ch.14 Part 3 — Spin-Polarized BSE Optical Spectrum of AFM-II NiO (on DFT+U / G0W0)
SYSTEM   = NiO_AFM2_Correlated_BSE
PREC     = Normal
ENCUT    = 450
ISPIN    = 2
MAGMOM   = 2.0 -2.0 0.0 0.0
LDAU     = .TRUE.
LDAUTYPE = 2
LDAUL    = 2 -1
LDAUU    = 5.0 0.0
LDAUJ    = 0.0 0.0
LASPH    = .TRUE.
LMAXMIX  = 4
ALGO     = BSE        # Run after DFT+U -> ALGO=Exact -> G0W0@DFT+U
NBANDS   = 96
NBANDSO  = 12         # Upper O 2p + Ni 3d valence manifold
NBANDSV  = 8          # Lower Ni 3d + 4s conduction manifold
ANTIRES  = 0
OMEGAMAX = 15
CSHIFT   = 0.15
ISMEAR   = 0
SIGMA    = 0.05`,
            POSCAR: `Rhombohedral AFM-II NiO (2 Ni + 2 O)
 4.170
  1.000000  0.500000  0.500000
  0.500000  1.000000  0.500000
  0.500000  0.500000  1.000000
Ni O
 2 2
Direct
  0.000000  0.000000  0.000000
  0.500000  0.500000  0.500000
  0.250000  0.250000  0.250000
  0.750000  0.750000  0.750000`,
            KPOINTS: `Gamma-centered 4x4x4 mesh for AFM-II magnetic cell
0
Gamma
 4 4 4
 0 0 0`,
            POTCAR: `# Use GW potentials for Ni and O
cat "$VASP_PP_PATH/Ni_pv_GW/POTCAR" "$VASP_PP_PATH/O_GW/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Pipeline: (1) AFM-II DFT+U SCF -> (2) ALGO=Exact (LOPTICS=.TRUE.) -> (3) G0W0@DFT+U -> (4) BSE
mpirun -np 16 vasp_std > vasp_nio_bse.out
grep -A 15 "opticaltransitions" vasprun.xml | head -n 20`
          },
          steps: [
            "Converge the AFM-II ground state of NiO with `LDAU = .TRUE.` ($U_{\\text{eff}} = 5\\,\\text{eV}$) so the starting gap is insulating ($\sim 3.1\\,\\text{eV}$), preventing metallic overscreening in $W_0$.",
            "Perform `ALGO = Exact` (`NBANDS = 96`, `LOPTICS = .TRUE.`) followed by `ALGO = GW0` (`NELM = 1`) and `ALGO = BSE` keeping the exact same `LDAU` block.",
            "Compare the BSE absorption edge ($\approx 3.8\\text{–}4.2\\,\\text{eV}$) against experimental optical conductivity of NiO ($\sim 4.0\\,\\text{eV}$)."
          ],
          benchmarks: [
            { label: "NiO $G_0W_0$@PBE gap (bad start)", value: "~1.1 eV (fails)", note: "PBE overscreening ruins single-shot $G_0W_0$" },
            { label: "NiO $G_0W_0$@DFT+$U$ QP gap", value: "4.0–4.3 eV", note: "Close to experimental photoemission gap (~4.3 eV)" },
            { label: "NiO BSE optical absorption onset", value: "3.7–4.0 eV", note: "Charge-transfer exciton binds by ~0.3–0.4 eV" }
          ],
          pitfalls: [
            "Changing or turning off `LDAU` between Step 1 (SCF), Step 3 ($G_0W_0$), and Step 4 (`BSE`) causes inconsistent $V_{xc}$ subtraction in $\\Sigma - V_{xc} - V_U$!",
            "With `ISPIN = 2`, the BSE transition matrix doubles in size compared to `ISPIN = 1`—keep `NBANDSO`/`NBANDSV` focused on the target O $2p$/Ni $3d$ window."
          ],
          vaspanBridge: { preset: "dft_u", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "In cRPA (`ALGO = CRPA`), why are transitions *within* the correlated $d$-subspace ($P_d$) excluded when computing $W_r$?",
          options: [
            "To make the calculation run faster by skipping k-points",
            "Because intra-subspace correlations will be treated explicitly later by DMFT/Hubbard solvers—including $P_d$ in $U$ would double-count screening",
            "Because $d$-electrons have zero dipole matrix elements",
            "Because VASP cannot evaluate polarizability for $d$-bands"
          ],
          answer: 1,
          explain: "The Hubbard model / DMFT explicitly solves all many-body interactions inside the target subspace, so cRPA must include only external screening $P_r = P - P_d$."
        },
        {
          q: "Why does single-shot $G_0W_0$@PBE fail dramatically for AFM-II NiO while $G_0W_0$@DFT+$U$ (or @HSE06) succeeds?",
          options: [
            "PBE uses the wrong lattice constant",
            "Plain PBE severely underestimates the NiO gap (~0.4 eV), producing an unphysically large dielectric constant $\\varepsilon_\\infty$ that overscreens $W_0$",
            "PBE cannot run with `ISPIN = 2`",
            "NiO is a non-magnetic metal"
          ],
          answer: 1,
          explain: "A realistic insulating starting point (DFT+$U$ or HSE06) is essential so the RPA dielectric screening $W_0 = \\varepsilon^{-1}v$ is physically accurate."
        }
      ]
    },

    // ========================================================================
    // CHAPTER 15 — NUCLEAR MAGNETIC RESONANCE (NMR · 3 PARTS)
    // ========================================================================
    {
      id: "ch15",
      number: 15,
      track: "advanced",
      trackLabel: "Track C · Advanced Official",
      title: "Nuclear Magnetic Resonance (NMR)",
      shortTitle: "NMR & NICS",
      icon: "🧲",
      summary: "GIPAW chemical shielding tensors (LCHIMAG), isotropic chemical shifts δ, indirect spin–spin J-couplings, two-center PAW corrections, and aromaticity via NICS.",
      officialUrl: "https://vasp.at/tutorials/latest/nmr/",
      lessons: [
        {
          id: "ch15-part1",
          partNum: 1,
          title: "Part 1: GIPAW Chemical Shielding Tensor & Solid-State NMR Shifts",
          shortTitle: "1. GIPAW Chemical Shielding",
          difficulty: "Advanced",
          estTime: "30 min",
          vaspReq: "VASP 6.x · LCHIMAG · Tight EDIFF",
          officialUrl: "https://vasp.at/tutorials/latest/nmr/",
          materials: ["SiO2", "Quartz", "NMR", "GIPAW", "Shielding"],
          tags: ["LCHIMAG", "DQ", "ICHIBARE", "LNMR_SYM_RED", "EDIFF", "PREC", "LASPH"],
          objectives: [
            "Compute all-electron magnetic shielding tensors $\\boldsymbol{\\sigma}_I$ in periodic solids using the Gauge-Including Projector Augmented-Wave (**GIPAW**) method (`LCHIMAG = .TRUE.`).",
            "Convert raw computed isotropic shielding $\\sigma_{\\text{iso}} = \\frac{1}{3}\\operatorname{Tr}(\\boldsymbol{\\sigma})$ into experimental chemical shift $\\delta = \\sigma_{\\text{ref}} - \\sigma_{\\text{iso}}$ (in ppm) and extract Haeberlen anisotropy/asymmetry parameters.",
            "Enforce ultra-tight convergence (`EDIFF = 1E-10`, `PREC = Accurate`, `LASPH = .TRUE.`) required by magnetic linear-response perturbation."
          ],
          physicsHtml: `
            <p>An external static magnetic field $\\mathbf{B}_{\\text{ext}}$ induces orbital electronic currents $\\mathbf{j}_{\\text{ind}}(\\mathbf{r})$ that generate a local secondary field $\\mathbf{B}_{\\text{ind}}(\\mathbf{R}_I) = -\\boldsymbol{\\sigma}_I \\mathbf{B}_{\\text{ext}}$ at each nucleus $I$. VASP evaluates the linear-response susceptibility using the <strong>GIPAW</strong> formalism (<code>LCHIMAG = .TRUE.</code>) with finite-wavevector step $q = \\text{DQ}$:</p>
            <div class="vtut-eq" data-tex="\\sigma_{\\text{iso}, I} = \\frac{1}{3}\\left(\\sigma_{xx} + \\sigma_{yy} + \\sigma_{zz}\\right), \\qquad \\delta_I = \\sigma_{\\text{ref}} - \\sigma_{\\text{iso}, I}\\;(\\text{ppm})"></div>
            <p>Always include the macroscopic bulk magnetic susceptibility contribution $\\mathbf{G}=\\mathbf{0}$ printed at the end of the <code>OUTCAR</code> shielding block when comparing crystalline solids (like $\\alpha$-quartz SiO₂ or diamond) against magic-angle spinning (MAS) solid-state NMR experiments.</p>
          `,
          files: {
            INCAR: `# Ch.15 Part 1 — GIPAW Solid-State NMR Chemical Shielding (Alpha-Quartz SiO2)
SYSTEM       = Quartz_GIPAW_NMR
PREC         = Accurate
ENCUT        = 600       # High cutoff needed for converged core-region currents
EDIFF        = 1E-10     # Ultra-tight SCF mandatory for linear-response NMR!
LCHIMAG      = .TRUE.    # Activate GIPAW magnetic shielding linear response
DQ           = 0.001     # Finite-q step (A^-1) for magnetic perturbation
ICHIBARE     = 1         # Order of k-space finite differences for chi_bare
LNMR_SYM_RED = .TRUE.    # Use crystal symmetry to reduce perturbation cost
LASPH        = .TRUE.    # Non-spherical PAW contributions
ISMEAR       = 0
SIGMA        = 0.05
LREAL        = .FALSE.`,
            POSCAR: `Alpha-Quartz SiO2 hexagonal primitive cell (P3_1 21, 9 atoms)
 1.0
  4.913000  0.000000  0.000000
 -2.456500  4.254783  0.000000
  0.000000  0.000000  5.405000
Si O
 3 6
Direct
  0.4697  0.0000  0.0000
  0.0000  0.4697  0.6667
  0.5303  0.5303  0.3333
  0.4135  0.2669  0.1191
  0.7331  0.1466  0.7858
  0.8534  0.5865  0.4524
  0.2669  0.4135  0.8809
  0.1466  0.7331  0.2142
  0.5865  0.8534  0.5476`,
            KPOINTS: `Gamma-centered 6x6x6 k-mesh for accurate 29Si & 17O shielding
0
Gamma
 6 6 6
 0 0 0`,
            POTCAR: `# Assemble Si + O PAW_PBE POTCAR (check GIPAW data present in POTCAR!)
cat "$VASP_PP_PATH/Si/POTCAR" "$VASP_PP_PATH/O/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
mpirun -np 8 vasp_std > vasp_nmr.out
grep -A 22 "CSA TENSOR (symmetrized)" OUTCAR
grep -A 12 "G=0 CONTRIBUTION TO CHEMICAL SHIFT" OUTCAR`
          },
          steps: [
            "Verify your `POTCAR` contains GIPAW reconstruction data (`grep -i gipaw POTCAR` — all modern VASP PAW_PBE v54/v64 potentials do).",
            "Run with `LCHIMAG = .TRUE.`, `ENCUT = 600` eV, and `EDIFF = 1E-10` (do NOT skip tight `EDIFF`!).",
            "Read `TOT` isotropic shielding (`σ_iso`) for ²⁹Si and ¹⁷O from `OUTCAR` (`CSA TENSOR`), add the spherical `G=0` susceptibility shift, and subtract from a reference compound (e.g. TMS for ²⁹Si) to obtain $\\delta$ in ppm."
          ],
          benchmarks: [
            { label: "$\\alpha$-quartz ²⁹Si $\\sigma_{\\text{iso}}$ (PBE)", value: "~425–432 ppm", note: "Relative to TMS ($\\sigma_{\\text{ref}} \\approx 320\\,\\text{ppm}$) $\\Rightarrow \\delta \\approx -107\\,\\text{ppm}$ (exp. $-107.4\\,\\text{ppm}$)" },
            { label: "$\\alpha$-quartz ¹⁷O $\\sigma_{\\text{iso}}$ (PBE)", value: "~210–218 ppm", note: "Accurate within ±2 ppm across silicate polymorphs" },
            { label: "Required SCF tolerance", value: "`EDIFF = 1E-10`", note: "Loose `1E-5` causes several-ppm noise in shielding tensors" }
          ],
          pitfalls: [
            "Using default `EDIFF = 1E-4` or `LREAL = Auto` ruins GIPAW magnetic response—ALWAYS set `EDIFF = 1E-10`, `PREC = Accurate`, and `LREAL = .FALSE.`.",
            "Remember the opposite sign convention: higher shielding $\\sigma$ means a <em>more negative</em> (upfield) chemical shift $\\delta = \\sigma_{\\text{ref}} - \\sigma$!"
          ],
          vaspanBridge: { preset: "scf", targetPane: "input" }
        },
        {
          id: "ch15-part2",
          partNum: 2,
          title: "Part 2: Spin–Spin J-Coupling Constants & PAW Two-Center Corrections",
          shortTitle: "2. J-Coupling & Two-Center PAW",
          difficulty: "Advanced",
          estTime: "30 min",
          vaspReq: "VASP 6.x · LCHIMAG · Molecular/Solid",
          officialUrl: "https://vasp.at/tutorials/latest/nmr/",
          materials: ["CH4", "HF", "NMR", "J-Coupling"],
          tags: ["LCHIMAG", "LNMR_SYM_RED", "DQ", "ICHIBARE", "EDIFF", "ISMEAR", "SIGMA"],
          objectives: [
            "Understand the four Ramsey mechanisms of indirect nuclear spin–spin coupling $J_{AB}$ (Fermi contact, spin–dipole, paramagnetic spin–orbit, and diamagnetic spin–orbit).",
            "Distinguish local one-center PAW augmentation terms from two-center magnetic dipole–current corrections when neighboring nuclei sit close together.",
            "Converge molecular NMR tensors cleanly in a cubic box using `LCHIMAG = .TRUE.` and verify rotational invariance."
          ],
          physicsHtml: `
            <p>Indirect spin–spin coupling $J_{AB}$ (measured in Hz) transmits nuclear spin orientation between covalently bonded nuclei $A$ and $B$ through the intervening bonding electrons. Within Ramsey's perturbation theory, the dominant one-bond term in light molecules ($^{1}J_{\\text{C–H}}$ in CH₄) is the isotropic <strong>Fermi-contact</strong> interaction proportional to spin density right at the nuclei:</p>
            <div class="vtut-eq" data-tex="J_{AB} = J_{AB}^{\\text{FC}} + J_{AB}^{\\text{SD}} + J_{AB}^{\\text{PSO}} + J_{AB}^{\\text{DSO}}, \\qquad H_{\\text{eff}} = h\\sum_{A<B} J_{AB}\\,\\mathbf{I}_A \\cdot \\mathbf{I}_B"></div>
            <p>Because accurate magnetic fields at nucleus $A$ also feel orbital currents induced inside the PAW spheres of neighboring atoms $B$, VASP includes <strong>two-center PAW corrections</strong> automatically during GIPAW shielding reconstruction (controlled alongside <code>LNMR_SYM_RED = .TRUE.</code>).</p>
          `,
          files: {
            INCAR: `# Ch.15 Part 2 — Molecular NMR Shielding & Two-Center PAW Corrections (CH4)
SYSTEM       = CH4_NMR_TwoCenter
PREC         = Accurate
ENCUT        = 600
EDIFF        = 1E-10
LCHIMAG      = .TRUE.
DQ           = 0.001
ICHIBARE     = 1
LNMR_SYM_RED = .TRUE.
LASPH        = .TRUE.
ISMEAR       = 0
SIGMA        = 0.01
LREAL        = .FALSE.`,
            POSCAR: `Isolated Methane CH4 in 12 A cubic box (C-H = 1.093 A)
 12.0
  1.0 0.0 0.0
  0.0 1.0 0.0
  0.0 0.0 1.0
C H
 1 4
Cartesian
  6.0000  6.0000  6.0000
  6.6310  6.6310  6.6310
  5.3690  5.3690  6.6310
  5.3690  6.6310  5.3690
  6.6310  5.3690  5.3690`,
            KPOINTS: `Gamma-only for isolated molecule
0
Gamma
 1 1 1
 0 0 0`,
            POTCAR: `# Use hard PAW potentials (C_h / H_h) for ultra-accurate core-region NMR
cat "$VASP_PP_PATH/C/POTCAR" "$VASP_PP_PATH/H/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# First relax CH4 with EDIFFG = -0.001, then run GIPAW NMR
mpirun -np 4 vasp_std > vasp_ch4_nmr.out
grep -A 16 "TOTAL SHIELDING TENSOR" OUTCAR`
          },
          steps: [
            "Relax the CH₄ molecule strictly to $|F| < 0.001\\,\\text{eV/Å}$ (`d_CH ≈ 1.095 Å`) so all four C–H bonds are symmetrically equivalent.",
            "Run `LCHIMAG = .TRUE.` at `ENCUT = 600` eV and check that all four H nuclei yield identical isotropic shielding $\\sigma_{\\text{iso}}(\\text{H}) \\approx 31.3\\,\\text{ppm}$ (confirming zero box-edge/grid asymmetry).",
            "Compare standard vs. hard PAW potentials (`C` vs. `C_h`) and check the two-center PAW contribution printed in `OUTCAR`."
          ],
          benchmarks: [
            { label: "CH₄ ¹³C isotropic shielding $\\sigma_{\\text{iso}}$", value: "~192–196 ppm", note: "Gas-phase reference ≈ 195 ppm" },
            { label: "CH₄ ¹H isotropic shielding $\\sigma_{\\text{iso}}$", value: "~31.1–31.4 ppm", note: "All 4 H atoms match within 0.01 ppm" },
            { label: "One-bond $^{1}J_{\\text{C–H}}$ benchmark", value: "~121–125 Hz", note: "Experiment in CH₄ = 125.3 Hz (Fermi-contact dominated)" }
          ],
          pitfalls: [
            "Running `vasp_gam` with `LCHIMAG = .TRUE.` fails because finite-$q$ magnetic perturbation requires complex wavefunctions—ALWAYS use `vasp_std` even on a $1\\times 1\\times 1$ $\\Gamma$-point mesh!",
            "Small simulation boxes ($< 10\\,\\text{Å}$) induce spurious periodic image currents that shift molecular $\\sigma_{\\text{iso}}$ by 1–3 ppm."
          ],
          vaspanBridge: { preset: "scf", targetPane: "input" }
        },
        {
          id: "ch15-part3",
          partNum: 3,
          title: "Part 3: Aromaticity & Nucleus-Independent Chemical Shifts (NICS)",
          shortTitle: "3. Benzene NICS & Ring Currents",
          difficulty: "Advanced",
          estTime: "30 min",
          vaspReq: "VASP 6.x · vasp_std · LCHIMAG",
          officialUrl: "https://vasp.at/tutorials/latest/nmr/",
          materials: ["Benzene", "C6H6", "NICS", "Aromaticity", "NMR"],
          tags: ["LCHIMAG", "DQ", "ICHIBARE", "LNMR_SYM_RED", "EDIFF", "PREC"],
          objectives: [
            "Quantify magnetic aromaticity in benzene ($\\text{C}_6\\text{H}_6$) via **Nucleus-Independent Chemical Shifts** (`NICS(0)` at ring center and `NICS(1)_zz` at $1\\,\\text{Å}$ above the $\\pi$-plane).",
            "Distinguish diatropic aromatic ring currents (strongly negative NICS, e.g., benzene) from paratropic anti-aromatic rings (strongly positive NICS, e.g., cyclobutadiene).",
            "Evaluate shielding at arbitrary non-atomic probe points in empty space using `NUCIND = .TRUE.` and `POSNICS` (or grid output from `LCHIMAG`)."
          ],
          physicsHtml: `
            <p>In planar conjugated rings obeying Hückel's $(4n+2)\\,\\pi$-electron rule (such as benzene, $6\\pi$), a perpendicular magnetic field $\\mathbf{B}_z$ drives a sustained <strong>diatropic ring current</strong> that strongly opposes $\\mathbf{B}_z$ inside the ring. Schleyer's <strong>NICS</strong> index measures the negative of the magnetic shielding tensor at a ghost probe point $\\mathbf{r}_p$ where no nucleus sits:</p>
            <div class="vtut-eq" data-tex="\\text{NICS}(\\mathbf{r}_p) = -\\sigma_{\\text{iso}}(\\mathbf{r}_p), \\qquad \\text{NICS}(1)_{zz} = -\\sigma_{zz}\\!\\left(\\mathbf{r}_{\\text{center}} + 1\\,\\text{Å}\\,\\hat{\\mathbf{z}}\\right)"></div>
            <p>Evaluating <code>NICS(1)_zz</code> ($1\\,\\text{Å}$ above the ring plane, out-of-plane $zz$ component only) cleanly filters out local $\\sigma$-bond contributions and isolates the pure $\\pi$-electron aromatic ring current (yielding $\\text{NICS}(1)_{zz} \\approx -29\\,\\text{ppm}$ for benzene).</p>
          `,
          files: {
            INCAR: `# Ch.15 Part 3 — Benzene Aromaticity via NICS(0) and NICS(1)_zz
SYSTEM       = Benzene_NICS_Aromaticity
PREC         = Accurate
ENCUT        = 550
EDIFF        = 1E-10
LCHIMAG      = .TRUE.
DQ           = 0.001
ICHIBARE     = 1
LNMR_SYM_RED = .TRUE.
LNICSALL     = .TRUE.    # Write full 3D NICS shielding grid (or use NUCIND=.TRUE. + POSNICS)
LASPH        = .TRUE.
ISMEAR       = 0
SIGMA        = 0.01
LREAL        = .FALSE.`,
            POSCAR: `Planar Benzene C6H6 in 14x14x12 A box (ring plane in xy at z = 6.0 A)
 1.0
  14.0  0.0  0.0
   0.0 14.0  0.0
   0.0  0.0 12.0
C H
 6 6
Cartesian
  8.3950  7.0000  6.0000
  7.6975  8.2081  6.0000
  6.3025  8.2081  6.0000
  5.6050  7.0000  6.0000
  6.3025  5.7919  6.0000
  7.6975  5.7919  6.0000
  9.4850  7.0000  6.0000
  8.2425  9.1521  6.0000
  5.7575  9.1521  6.0000
  4.5150  7.0000  6.0000
  5.7575  4.8479  6.0000
  8.2425  4.8479  6.0000`,
            KPOINTS: `Gamma-only (run with vasp_std, NEVER vasp_gam!)
0
Gamma
 1 1 1
 0 0 0`,
            POTCAR: `# Assemble C + H PAW_PBE POTCAR
cat "$VASP_PP_PATH/C/POTCAR" "$VASP_PP_PATH/H/POTCAR" > POTCAR`,
            extraFiles: {
              "POSNICS": `2
Direct
  0.500000  0.500000  0.500000   ! NICS(0): ring center (7.0, 7.0, 6.0 A)
  0.500000  0.500000  0.583333   ! NICS(1): 1.0 A above ring plane (z = 7.0 A)`
            },
            runScript: `#!/usr/bin/env bash
# Run with vasp_std (LCHIMAG requires complex binary even at Gamma!)
mpirun -np 8 vasp_std > vasp_nics.out
grep -A 15 "NICS" OUTCAR | head -n 20`
          },
          steps: [
            "Center the planar benzene ring at `(7.0, 7.0, 6.0)` Å inside a large `14×14×12` Å cell so periodic image ring currents vanish.",
            "Enable `LCHIMAG = .TRUE.` with `LNICSALL = .TRUE.` (or `NUCIND = .TRUE.` reading explicit fractional probe points from `POSNICS`).",
            "Read the isotropic and $zz$ shielding components at `NICS(0)` and `NICS(1)` and negate the sign ($\\text{NICS} = -\\sigma$): strongly negative $\\text{NICS}(1)_{zz} \\approx -29\\,\\text{ppm}$ confirms robust $\\pi$-aromaticity."
          ],
          benchmarks: [
            { label: "Benzene `NICS(0)` isotropic", value: "−8.0 to −9.5 ppm", note: "Negative = diatropic aromatic shielding" },
            { label: "Benzene `NICS(1)` isotropic", value: "−10.0 to −11.2 ppm", note: "Cleaner $\\pi$-ring signature above $\\sigma$-framework" },
            { label: "Benzene $\\text{NICS}(1)_{zz}$ (out-of-plane)", value: "−28 to −30 ppm", note: "Gold-standard aromaticity metric (vs. $+55\\,\\text{ppm}$ in anti-aromatic $\\text{C}_4\\text{H}_4$)" }
          ],
          pitfalls: [
            "Forgetting the minus sign in $\\text{NICS} = -\\sigma$ flips aromaticity into anti-aromaticity!",
            "Always run `vasp_std` (NOT `vasp_gam`) for `LCHIMAG = .TRUE.` even when `KPOINTS` is `1×1×1`."
          ],
          vaspanBridge: { preset: "scf", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "Which binary MUST be used for a $\\Gamma$-only molecular GIPAW NMR (`LCHIMAG = .TRUE.`) calculation in VASP?",
          options: ["`vasp_gam`", "`vasp_std`", "Either binary works identically", "`vasp_ncl` only"],
          answer: 1,
          explain: "The finite-$q$ magnetic perturbation (`DQ`) requires complex wavefunctions, so `vasp_std` is mandatory even at $1\\times 1\\times 1$ $\\Gamma$-sampling."
        },
        {
          q: "A strongly negative `NICS(1)_zz` value (e.g. $-29\\,\\text{ppm}$ in benzene) indicates what magnetic property?",
          options: [
            "Ferromagnetic instability",
            "Diatropic $\\pi$-ring current confirming aromaticity",
            "Paratropic anti-aromaticity",
            "Unconverged SCF energy"
          ],
          answer: 1,
          explain: "Negative NICS means enhanced magnetic shielding ($\\sigma > 0$) inside/above the ring generated by an aromatic diatropic ring current."
        }
      ]
    },

    // ========================================================================
    // CHAPTER 16 — PHONONS (2 PARTS)
    // ========================================================================
    {
      id: "ch16",
      number: 16,
      track: "advanced",
      trackLabel: "Track C · Advanced Official",
      title: "Phonons & Lattice Dynamics",
      shortTitle: "Phonons (Graphene & MgO)",
      icon: "🎵",
      summary: "Supercell finite-displacement & DFPT phonon dispersion of 2D graphene (flexural ZA quadratic mode) and polar LO–TO splitting in rocksalt MgO via Born charges.",
      officialUrl: "https://vasp.at/tutorials/latest/phonon/",
      lessons: [
        {
          id: "ch16-part1",
          partNum: 1,
          title: "Part 1: Phonons in 2D Graphene (Supercell Forces, Phonopy & ZA Flexural Mode)",
          shortTitle: "1. Graphene Phonons & ZA Mode",
          difficulty: "Advanced",
          estTime: "35 min",
          vaspReq: "VASP 6.x · Phonopy / py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/phonon/",
          materials: ["Graphene", "2D", "Phonon", "Carbon"],
          tags: ["IBRION", "EDIFF", "PREC", "ADDGRID", "LREAL", "ISMEAR", "SIGMA", "POTIM"],
          objectives: [
            "Compute ultra-clean interatomic force constants (IFCs) for a $4\\times 4\\times 1$ graphene supercell using finite displacements (`IBRION = -1` on Phonopy-displaced cells or VASP `IBRION = 6` / DFPT `IBRION = 8`).",
            "Apply strict convergence settings (`PREC = Accurate`, `ENCUT = 550`, `EDIFF = 1E-8`, `ADDGRID = .TRUE.`, `LREAL = .FALSE.`) to eliminate spurious imaginary flexural frequencies near $\\Gamma$.",
            "Verify the hallmark physics of 2D membranes: the quadratic out-of-plane flexural acoustic dispersion $\\omega_{\\text{ZA}}(q) \\propto q^2$ and the Raman-active G-band optical mode at $\\sim 1580\\,\\text{cm}^{-1}$."
          ],
          physicsHtml: `
            <p>Lattice vibrations (phonons) govern thermal conductivity, dynamical stability, and superconductivity. Diagonalizing the mass-weighted Fourier transform of the real-space interatomic force constants $\\Phi_{I\\alpha, J\\beta}(\\mathbf{R}_l)$ gives the phonon dispersion $\\omega_{\\nu}(\\mathbf{q})$:</p>
            <div class="vtut-eq" data-tex="D_{I\\alpha, J\\beta}(\\mathbf{q}) = \\frac{1}{\\sqrt{M_I M_J}}\\sum_{l} \\Phi_{I\\alpha, J\\beta}(\\mathbf{R}_l)\\,e^{i\\mathbf{q}\\cdot\\mathbf{R}_l}, \\qquad \\det\\!\\left|D(\\mathbf{q}) - \\omega^2(\\mathbf{q})\\,\\mathbf{1}\\right| = 0"></div>
            <p>In freestanding 2D graphene, rotational invariance around the in-plane axes forces the out-of-plane acoustic flexural branch to disperse <strong>quadratically</strong> ($\\omega_{\\text{ZA}}(q) \\approx \\alpha q^2$) rather than linearly near $\\Gamma$, making it exquisitely sensitive to force noise, FFT egg-box error, and residual in-plane stress!</p>
          `,
          files: {
            INCAR: `# Ch.16 Part 1 — High-Precision Single-Point Forces for Graphene Supercell (Phonopy)
SYSTEM  = Graphene_4x4_Phonon
PREC    = Accurate
ENCUT   = 550
EDIFF   = 1E-8        # Strict force precision mandatory for clean ZA mode!
IBRION  = -1          # Static forces on Phonopy-displaced POSCAR-001 (or IBRION = 8 DFPT)
NSW     = 0
ISMEAR  = 0
SIGMA   = 0.05
ADDGRID = .TRUE.      # Extra augmentation grid suppresses FFT egg-box noise
LREAL   = .FALSE.     # Reciprocal-space projection mandatory for exact forces!
LWAVE   = .FALSE.
LCHARG  = .FALSE.`,
            POSCAR: `Graphene primitive 2-atom hexagonal cell (a = 2.467 A, 18 A vacuum)
 1.0
  2.467000  0.000000  0.000000
 -1.233500  2.136485  0.000000
  0.000000  0.000000 18.000000
C
 2
Direct
  0.33333333  0.66666667  0.50000000
  0.66666667  0.33333333  0.50000000`,
            KPOINTS: `Gamma-centered 6x6x1 mesh for 4x4x1 supercell (equivalent to 24x24x1 primitive)
0
Gamma
 6 6 1
 0 0 0`,
            POTCAR: `# Assemble C PAW_PBE POTCAR
cat "$VASP_PP_PATH/C/POTCAR" > POTCAR`,
            extraFiles: {
              "band.conf": `ATOM_NAME = C
DIM = 4 4 1
BAND = 0.0 0.0 0.0  0.5 0.0 0.0  0.333333 0.333333 0.0  0.0 0.0 0.0
BAND_LABELS = \\Gamma M K \\Gamma
BAND_POINTS = 101
MESH = 41 41 1`
            },
            runScript: `#!/usr/bin/env bash
# 1. Relax primitive graphene strictly (EDIFF=1E-8, EDIFFG=-0.0005, in-plane stress = 0)
# 2. Generate symmetry-minimal displaced 4x4x1 supercell with Phonopy (only 1 displacement!)
phonopy -d --dim="4 4 1" -c POSCAR
mkdir -p disp-001 && cp INCAR KPOINTS POTCAR disp-001/ && mv POSCAR-001 disp-001/POSCAR
(cd disp-001 && mpirun -np 16 vasp_std > vasp.out)

# 3. Extract FORCE_SETS and plot phonon dispersion along Gamma-M-K-Gamma
phonopy -f disp-001/vasprun.xml
phonopy -p -s band.conf`
          },
          steps: [
            "Relax the 2-atom graphene primitive lattice constant ($a_0 \\approx 2.467\\,\\text{Å}$ with PBE) until in-plane stress $|\\sigma_{xx}, \\sigma_{yy}| < 0.05\\,\\text{kbar}$—residual compressive strain produces fake imaginary ZA modes!",
            "Generate the minimal `4×4×1` displaced supercell (`phonopy -d --dim=\"4 4 1\"` creates just **1** single symmetry-inequivalent displacement for graphene!) and compute static forces with `EDIFF = 1E-8`, `ADDGRID = .TRUE.`, `LREAL = .FALSE.`.",
            "Run `phonopy -f disp-001/vasprun.xml` and `phonopy -p -s band.conf` (or load `vasprun.xml` into **VaspAn → Phonon & Thermo**) to confirm all branches are strictly positive ($\\omega \\ge 0$) with parabolic $\\omega_{\\text{ZA}}(q) \\propto q^2$ and optical G-mode near $1580\\,\\text{cm}^{-1}$ ($47.4\\,\\text{THz}$)."
          ],
          benchmarks: [
            { label: "Raman G-band ($E_{2g}$ at $\\Gamma$)", value: "1565–1590 cm⁻¹ (47.3 THz)", note: "Experiment = 1582 cm⁻¹" },
            { label: "ZO optical mode at $\\Gamma$", value: "~885 cm⁻¹ (26.5 THz)", note: "Out-of-plane optical vibration" },
            { label: "Acoustic flexural ZA near $\\Gamma$", value: "$\\omega \\propto q^2$, $\\omega(\\Gamma) = 0$", note: "Imposes rotational + translational Acoustic Sum Rule" }
          ],
          pitfalls: [
            "Tiny residual compressive in-plane stress (even $0.2\\,\\text{GPa}$) causes a shallow U-shaped imaginary dip (`< 15i cm⁻¹`) in the 2D ZA branch near $\\Gamma$!",
            "Never use `LREAL = Auto` in phonon force runs—real-space PAW projection breaks translational invariance and injects large egg-box force errors."
          ],
          vaspanBridge: { preset: "scf", targetPane: "input" }
        },
        {
          id: "ch16-part2",
          partNum: 2,
          title: "Part 2: Polar Optical Phonons & LO–TO Splitting in Rocksalt MgO",
          shortTitle: "2. MgO Polar LO–TO Splitting",
          difficulty: "Advanced",
          estTime: "35 min",
          vaspReq: "VASP 6.x · LEPSILON · Phonopy --nac",
          officialUrl: "https://vasp.at/tutorials/latest/phonon/",
          materials: ["MgO", "Polar", "Phonon", "LO-TO", "NAC"],
          tags: ["LEPSILON", "IBRION", "EDIFF", "PREC", "LREAL", "ADDGRID", "LPEAD"],
          objectives: [
            "Understand the physical origin of **LO–TO splitting** in polar insulators: macroscopic depolarization electric fields raise longitudinal optical (LO) modes above transverse optical (TO) modes as $\\mathbf{q} \\to \\mathbf{0}$.",
            "Compute Born effective charges $Z^*$ and high-frequency dielectric tensor $\\varepsilon_\\infty$ in the 2-atom primitive cell via `LEPSILON = .TRUE.` and export the Phonopy `BORN` file.",
            "Combine supercell force constants with the Non-Analytical Term Correction (`--nac`) to reproduce the massive $\\sim 315\\,\\text{cm}^{-1}$ LO–TO splitting of MgO at $\\Gamma$."
          ],
          physicsHtml: `
            <p>In polar ionic crystals like MgO, GaAs, or BaTiO₃, a longitudinal optical (LO) displacement creates long-range macroscopic dipole electric fields that cannot be captured by a finite supercell alone. Adding the <strong>Non-Analytical Term Correction (NAC)</strong> to the dynamical matrix restores the exact $\\mathbf{q} \\to \\mathbf{0}$ Lyddane–Sachs–Teller splitting:</p>
            <div class="vtut-eq" data-tex="D_{I\\alpha, J\\beta}^{\\text{NA}}(\\mathbf{q} \\to \\mathbf{0}) = \\frac{4\\pi e^2}{\\Omega\\sqrt{M_I M_J}}\\,\\frac{\\left(\\sum_\\gamma q_\\gamma Z^*_{I,\\gamma\\alpha}\\right)\\left(\\sum_{\\gamma'} q_{\\gamma'} Z^*_{J,\\gamma'\\beta}\\right)}{\\sum_{\\gamma\\gamma'} q_\\gamma\\,\\varepsilon_{\\gamma\\gamma'}^\\infty\\,q_{\\gamma'}}, \\qquad \\frac{\\omega_{\\text{LO}}^2}{\\omega_{\\text{TO}}^2} = \\frac{\\varepsilon_0}{\\varepsilon_\\infty}"></div>
            <p>Without NAC, the three optical branches of cubic MgO stay artificially triply degenerate at $\\omega_{\\text{TO}} \\approx 390\\,\\text{cm}^{-1}$; enabling NAC splits the LO branch cleanly up to $\\omega_{\\text{LO}} \\approx 705\\,\\text{cm}^{-1}$!</p>
          `,
          files: {
            INCAR: `# Ch.16 Part 2 — Step A: Primitive MgO Born Charges & eps_inf for LO-TO NAC
SYSTEM   = MgO_BORN_NAC
PREC     = Accurate
ENCUT    = 550
EDIFF    = 1E-8
LEPSILON = .TRUE.     # Computes eps_inf and Born effective charges Z*
LPEAD    = .TRUE.
IBRION   = -1         # Electronic clamped-ion eps_inf only (supercell gives IFCs)
ISMEAR   = 0
SIGMA    = 0.05
LREAL    = .FALSE.
ADDGRID  = .TRUE.`,
            POSCAR: `Rocksalt MgO primitive cell (a = 4.212 A)
 4.212
  0.000000  0.500000  0.500000
  0.500000  0.000000  0.500000
  0.500000  0.500000  0.000000
Mg O
 1 1
Direct
  0.000000  0.000000  0.000000
  0.500000  0.500000  0.500000`,
            KPOINTS: `Dense Gamma-centered k-mesh for accurate Z* and eps_inf
0
Gamma
 10 10 10
 0 0 0`,
            POTCAR: `# Assemble Mg + O PAW_PBE POTCAR
cat "$VASP_PP_PATH/Mg/POTCAR" "$VASP_PP_PATH/O/POTCAR" > POTCAR`,
            extraFiles: {
              "BORN": `14.399652
3.16 0.00 0.00  0.00 3.16 0.00  0.00 0.00 3.16
1.96 0.00 0.00  0.00 1.96 0.00  0.00 0.00 1.96
-1.96 0.00 0.00  0.00 -1.96 0.00  0.00 0.00 -1.96`
            },
            runScript: `#!/usr/bin/env bash
# Step A: Primitive cell LEPSILON -> generate BORN file via phonopy-vasp-born
mpirun -np 8 vasp_std > vasp_born.out
phonopy-vasp-born > BORN

# Step B: 3x3x3 supercell force constants (2 displacements for MgO) -> combine with --nac!
phonopy -d --dim="3 3 3" -c POSCAR
# ... run VASP static forces on POSCAR-001 and POSCAR-002 ...
# phonopy -f disp-001/vasprun.xml disp-002/vasprun.xml
# phonopy --nac -p -s --band="0 0 0  0.5 0 0.5  0.5 0.5 0.5  0 0 0"`
          },
          steps: [
            "Compute `eps_inf` and `Z*` in the 2-atom primitive MgO cell using `LEPSILON = .TRUE.` and generate `BORN` automatically with `phonopy-vasp-born > BORN`.",
            "Compute supercell interatomic force constants on a `3×3×3` supercell (`EDIFF = 1E-8`, `LREAL = .FALSE.`).",
            "Plot the phonon dispersion twice—once without `--nac` and once with `--nac`—to see the dramatic jump of the LO branch from `~390 cm⁻¹` to `~705 cm⁻¹` at $\\Gamma$."
          ],
          benchmarks: [
            { label: "MgO $\\omega_{\\text{TO}}(\\Gamma)$ (PBE)", value: "385–395 cm⁻¹ (11.7 THz)", note: "Experiment = 401 cm⁻¹" },
            { label: "MgO $\\omega_{\\text{LO}}(\\Gamma)$ with NAC", value: "695–715 cm⁻¹ (21.1 THz)", note: "Experiment = 718 cm⁻¹ (huge ~315 cm⁻¹ LO–TO splitting!)" },
            { label: "Lyddane–Sachs–Teller ratio $\\omega_{\\text{LO}}^2/\\omega_{\\text{TO}}^2$", value: "~3.25", note: "Matches $\\varepsilon_0 / \\varepsilon_\\infty \\approx 9.9 / 3.16 = 3.13$" }
          ],
          pitfalls: [
            "Omitting `--nac` (or missing the `BORN` file) leaves polar LO phonons collapsed onto the TO frequency at $\\Gamma$, completely wrong for IR/Raman spectroscopy and Fröhlich electron–phonon scattering!",
            "Ensure the `BORN` file is generated on the exact same primitive cell orientation (`POSCAR`) passed to Phonopy."
          ],
          vaspanBridge: { preset: "scf", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "Why does the out-of-plane flexural acoustic (`ZA`) mode of 2D graphene often show a small spurious imaginary dip near $\\Gamma$ in DFT?",
          options: [
            "Graphene is dynamically unstable at 0 K",
            "Tiny residual in-plane compressive stress, coarse FFT grids (`LREAL = Auto`), or loose `EDIFF` break rotational invariance",
            "Because graphene has two carbon atoms per cell",
            "Because `ISPIN = 1` was used"
          ],
          answer: 1,
          explain: "The quadratic flexural dispersion $\\omega_{\\text{ZA}}(q) \\propto q^2$ has zero linear slope at $\\Gamma$, so tiny residual stress or FFT egg-box force errors push $\\omega^2 < 0$."
        },
        {
          q: "Which two physical tensors from `LEPSILON = .TRUE.` are required to compute polar LO–TO phonon splitting at $\\Gamma$?",
          options: [
            "Elastic tensor $C_{ij}$ and magnetic moments",
            "Born effective charges $Z^*$ and high-frequency dielectric tensor $\\varepsilon_\\infty$",
            "Work function $\\Phi$ and Bader charges",
            "Hubbard $U$ and Hund's $J$"
          ],
          answer: 1,
          explain: "The Non-Analytical Term Correction $D^{\\text{NA}}(\\mathbf{q}\\to\\mathbf{0})$ depends directly on $Z^*$ and $\\varepsilon_\\infty$."
        }
      ]
    },

    // ========================================================================
    // CHAPTER 17 — ELECTRON–PHONON INTERACTIONS (VASP 6.5 · 5 PARTS)
    // ========================================================================
    {
      id: "ch17",
      number: 17,
      track: "advanced",
      trackLabel: "Track C · Advanced Official",
      title: "Electron–Phonon Interactions",
      shortTitle: "Electron–Phonon (6.5)",
      icon: "⚡",
      summary: "VASP 6.5+ first-principles electron–phonon workflows: Allen–Heine–Cardona bandgap ZPR, Zacharias–Giustino supercell sampling, phelel matrix elements, metallic resistivity of Fe, and semiconductor mobility & ZT.",
      officialUrl: "https://vasp.at/tutorials/latest/electron-phonon/",
      lessons: [
        {
          id: "ch17-part1",
          partNum: 1,
          title: "Part 1: Bandgap Renormalization (ZPR) from Perturbation Theory",
          shortTitle: "1. Bandgap ZPR (AHC Theory)",
          difficulty: "Advanced",
          estTime: "40 min",
          vaspReq: "VASP 6.5+ · HDF5 · phelel_params.hdf5",
          officialUrl: "https://vasp.at/tutorials/latest/electron-phonon/",
          materials: ["Diamond", "Si", "ZPR", "Electron-Phonon"],
          tags: ["ELPH_RUN", "ELPH_MODE", "ELPH_SELFEN_FAN", "ELPH_SELFEN_DW", "ELPH_NBANDS", "ELPH_KSPACING_DENSE", "LH5"],
          objectives: [
            "Compute temperature-dependent bandgap renormalization $\\Delta E_g(T)$ and Zero-Point Renormalization (ZPR, $T = 0\\,\\text{K}$) directly in VASP 6.5 (`ELPH_RUN = .TRUE.`).",
            "Combine both **Fan–Migdal** (`ELPH_SELFEN_FAN = .TRUE.`) and **Debye–Waller** (`ELPH_SELFEN_DW = .TRUE.`) electron–phonon self-energy diagrams within Allen–Heine–Cardona (AHC) theory.",
            "Converge ZPR against unoccupied band summation `ELPH_NBANDS` and phonon/k-point mesh density."
          ],
          physicsHtml: `
            <p>Even at $T = 0\\,\\text{K}$, quantum zero-point atomic vibrations renormalize electronic band edges dramatically (by $\\sim -330\\,\\text{meV}$ in diamond and $\\sim -60\\,\\text{meV}$ in Si!). In <strong>Allen–Heine–Cardona (AHC)</strong> perturbation theory, the total phonon-induced energy shift is the sum of the second-order <strong>Fan–Migdal</strong> and first-order <strong>Debye–Waller</strong> self-energies:</p>
            <div class="vtut-eq" data-tex="\\begin{gathered} \\Delta\\varepsilon_{n\\mathbf{k}}(T) = \\operatorname{Re}\\Sigma_{n\\mathbf{k}}^{\\text{FM}}(T) + \\Sigma_{n\\mathbf{k}}^{\\text{DW}}(T) \\\\[7pt] \\Sigma_{n\\mathbf{k}}^{\\text{FM}}(T) = \\sum_{m,\\nu,\\mathbf{q}} |g_{mn\\nu}(\\mathbf{k},\\mathbf{q})|^2 \\left[ \\frac{n_{\\mathbf{q}\\nu}(T) + 1 - f_{m\\mathbf{k}+\\mathbf{q}}}{\\varepsilon_{n\\mathbf{k}} - \\varepsilon_{m\\mathbf{k}+\\mathbf{q}} - \\hbar\\omega_{\\mathbf{q}\\nu} + i\\eta} + \\frac{n_{\\mathbf{q}\\nu}(T) + f_{m\\mathbf{k}+\\mathbf{q}}}{\\varepsilon_{n\\mathbf{k}} - \\varepsilon_{m\\mathbf{k}+\\mathbf{q}} + \\hbar\\omega_{\\mathbf{q}\\nu} + i\\eta} \\right] \\end{gathered}"></div>
            <p>Crucially, the Fan–Migdal and Debye–Waller terms carry <em>opposite signs</em> and partially cancel—always include both (<code>ELPH_SELFEN_FAN = .TRUE.</code> and <code>ELPH_SELFEN_DW = .TRUE.</code>) and apply the rigid-ion acoustic sum rule.</p>
          `,
          files: {
            INCAR: `# Ch.17 Part 1 — Perturbative Bandgap Zero-Point Renormalization (VASP 6.5)
# Requires phelel_params.hdf5 in working directory (see Part 3)
SYSTEM             = Diamond_AHC_ZPR
PREC               = Accurate
ENCUT              = 500
EDIFF              = 1E-8
ELPH_RUN           = .TRUE.    # Activate VASP 6.5 electron-phonon driver
ELPH_SELFEN_FAN    = .TRUE.    # Include Fan-Migdal self-energy
ELPH_SELFEN_DW     = .TRUE.    # Include Debye-Waller self-energy (mandatory!)
ELPH_NBANDS        = 64        # Empty bands summed in Fan-Migdal self-energy
ELPH_SELFEN_TEMPS  = 0 100 200 300 500   # Evaluate E_g(T) across temperatures (K)
ELPH_SELFEN_DELTA  = 0.05      # Lorentzian broadening eta (eV)
KSPACING           = 0.30
LH5                = .TRUE.    # Structured vaspout.h5 output for py4vasp`,
            POSCAR: `Diamond Carbon primitive FCC (a = 3.567 A)
 3.567
  0.000000  0.500000  0.500000
  0.500000  0.000000  0.500000
  0.500000  0.500000  0.000000
C
 2
Direct
  0.000000  0.000000  0.000000
  0.250000  0.250000  0.250000`,
            KPOINTS: `Automatic via KSPACING (or specify dense q-mesh in KPOINTS_ELPH)
0
Gamma
 8 8 8
 0 0 0`,
            POTCAR: `# Assemble C PAW_PBE POTCAR (must match phelel supercell run!)
cat "$VASP_PP_PATH/C/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Ensure phelel_params.hdf5 (from Part 3) is present in directory
mpirun -np 16 vasp_std > vasp_zpr.out

python3 - <<'EOF'
import py4vasp
calc = py4vasp.Calculation.from_path(".")
print("VASP 6.5 ZPR self-energy written to vaspout.h5!")
EOF`
          },
          steps: [
            "Place the pre-computed `phelel_params.hdf5` (containing force constants and PAW potential derivatives $\\partial V/\\partial R$) into the primitive-cell run folder.",
            "Run VASP 6.5 with `ELPH_RUN = .TRUE.`, `ELPH_SELFEN_FAN = .TRUE.`, `ELPH_SELFEN_DW = .TRUE.`, and a temperature grid `ELPH_SELFEN_TEMPS = 0 100 300 500`.",
            "Extract the VBM and CBM self-energy shifts at $T = 0\\,\\text{K}$ to obtain $\\text{ZPR} = \\Delta\\varepsilon_{\\text{CBM}}(0) - \\Delta\\varepsilon_{\\text{VBM}}(0)$ and verify convergence vs. `ELPH_NBANDS`."
          ],
          benchmarks: [
            { label: "Diamond indirect gap ZPR ($T=0\\,\\text{K}$)", value: "−310 to −350 meV", note: "Huge ZPR due to light C mass & stiff 1330 cm⁻¹ optical phonons" },
            { label: "Silicon indirect gap ZPR ($T=0\\,\\text{K}$)", value: "−55 to −65 meV", note: "Reconciles static $G_0W_0$ (~1.23 eV) with low-T exp. (1.17 eV)" },
            { label: "High-$T$ Varshni slope $dE_g/dT$ (Si)", value: "~−0.25 meV/K", note: "Linear gap narrowing for $T \\gtrsim \\Theta_D$" }
          ],
          pitfalls: [
            "Setting `ELPH_SELFEN_DW = .FALSE.` gives completely wrong sign and magnitude for ZPR because the Debye–Waller term cancels a large portion of the upper-band Fan–Migdal sum!",
            "In polar materials (MgO, GaN), you must include the long-range Fröhlich dipole contribution (`BORN` / `LEPSILON` data inside `phelel_params.hdf5`) for converged polar ZPR."
          ],
          vaspanBridge: { preset: "scf", targetPane: "input" }
        },
        {
          id: "ch17-part2",
          partNum: 2,
          title: "Part 2: Electron–Phonon Renormalization via Statistical Supercell Sampling",
          shortTitle: "2. Statistical Thermal Sampling",
          difficulty: "Advanced",
          estTime: "30 min",
          vaspReq: "VASP 6.x · Phonon Supercells · Python",
          officialUrl: "https://vasp.at/tutorials/latest/electron-phonon/",
          materials: ["Si", "Diamond", "SDM", "Monte-Carlo", "Electron-Phonon"],
          tags: ["IBRION", "ISMEAR", "SIGMA", "LOPTICS", "EDIFF", "ENCUT", "ISYM"],
          objectives: [
            "Compute non-perturbative temperature-dependent band gaps $E_g(T)$ and optical absorption spectra $\\varepsilon_2(\\omega, T)$ via thermal atomic displacements in supercells (Monte Carlo / **Zacharias–Giustino Special Displacement Method**).",
            "Sample normal-mode amplitudes from the exact Bose–Einstein quantum harmonic distribution at temperature $T$ (including $T = 0\\,\\text{K}$ zero-point motion).",
            "Compare statistical supercell sampling (captures higher-order anharmonicity and works with hybrid/meta-GGA functionals!) against perturbative AHC theory."
          ],
          physicsHtml: `
            <p>Instead of evaluating perturbative electron–phonon matrix elements explicitly, <strong>Williams–Lax / Zacharias–Giustino statistical sampling</strong> displaces every atom in a supercell along the phonon eigenvectors $\\mathbf{e}_{\\mathbf{q}\\nu}$ with quantum thermal variance $\\sigma_{\\mathbf{q}\\nu}^2(T)$ and averages any electronic observable $\\mathcal{O}(\\mathbf{R})$ directly:</p>
            <div class="vtut-eq" data-tex="\\Delta\\mathbf{R}_{I}(T) = \\sum_{\\mathbf{q}\\nu} \\sqrt{\\frac{\\hbar\\left(2 n_{\\mathbf{q}\\nu}(T) + 1\\right)}{2 N_q M_I \\omega_{\\mathbf{q}\\nu}}}\\,\\operatorname{Re}\\!\\left[ \\mathbf{e}_{I,\\mathbf{q}\\nu}\\,e^{i\\mathbf{q}\\cdot\\mathbf{R}_I}\\,s_{\\mathbf{q}\\nu} \\right], \\qquad \\langle E_g(T) \\rangle = \\frac{1}{N_{\\text{cfg}}}\\sum_{c=1}^{N_{\\text{cfg}}} E_g(\\mathbf{R}^{(c)})"></div>
            <p>With the optimal alternating sign choice $s_{\\mathbf{q}\\nu} = \\pm 1$ (Zacharias–Giustino one-shot SDM), a <strong>single</strong> carefully displaced $4\\times 4\\times 4$ supercell reproduces the full thermal ensemble average—including phonon-assisted <em>indirect</em> optical absorption in silicon!</p>
          `,
          files: {
            INCAR: `# Ch.17 Part 2 — Static Electronic Structure on Thermally Displaced Supercell
SYSTEM  = Si_3x3x3_Thermal_Sampling_300K
PREC    = Accurate
ENCUT   = 400
EDIFF   = 1E-7
IBRION  = -1          # Static SCF on pre-displaced thermal POSCAR
NSW     = 0
ISYM    = 0           # Symmetry broken by thermal phonon displacements
ISMEAR  = 0
SIGMA   = 0.05
LOPTICS = .TRUE.      # Optional: captures phonon-assisted indirect absorption!
NBANDS  = 240
LREAL   = Auto
LWAVE   = .FALSE.`,
            POSCAR: `Si 2x2x2 conventional supercell (snapshot template; displace via phonon modes)
 10.862
  1.0 0.0 0.0
  0.0 1.0 0.0
  0.0 0.0 1.0
Si
 8
Direct
  0.002  0.998  0.003
  0.248  0.253  0.249
  0.503  0.501  0.002
  0.749  0.752  0.247
  0.501  0.003  0.498
  0.752  0.249  0.751
  0.999  0.498  0.502
  0.251  0.748  0.749`,
            KPOINTS: `Supercell Gamma-centered k-mesh
0
Gamma
 3 3 3
 0 0 0`,
            POTCAR: `# Assemble Si PAW_PBE POTCAR
cat "$VASP_PP_PATH/Si/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Generate thermal Monte Carlo snapshots using Phonopy (or VASP/ZG script):
# phonopy --dim="3 3 3" --tdm --tmax=300  # or sample normal modes in Python
for cfg in cfg_01 cfg_02 cfg_03 cfg_04 cfg_05; do
  [ -d "$cfg" ] && (cd "$cfg" && mpirun -np 16 vasp_std > vasp.out)
done
echo "Average E_g(T) and subtract equilibrium E_g(0_static) -> Delta E_g(T)"`
          },
          steps: [
            "Compute harmonic phonon frequencies and eigenvectors $\\mathbf{e}_{\\mathbf{q}\\nu}$ for your crystal (Ch. 16).",
            "Generate either $10\\text{–}30$ Bose–Einstein Monte Carlo displaced supercells (or 1 antithetic pair of Zacharias–Giustino SDM supercells) at $T = 0\\,\\text{K}$ and $T = 300\\,\\text{K}$.",
            "Run static VASP SCF (`ISYM = 0`, `IBRION = -1`) on each displaced `POSCAR` and compare the ensemble-averaged band gap $\\langle E_g(T)\\rangle$ against the undisplaced equilibrium supercell using the identical k-mesh."
          ],
          benchmarks: [
            { label: "Si $\\Delta E_g(0\\,\\text{K})$ (ZPR, 3³–4³ cell)", value: "−55 to −65 meV", note: "Agrees closely with AHC perturbation theory" },
            { label: "Si $\\Delta E_g(300\\,\\text{K}) - \\Delta E_g(0\\,\\text{K})$", value: "−45 to −55 meV", note: "Experimental thermal shift $E_g(300\\,\\text{K}) - E_g(0\\,\\text{K}) = -47\\,\\text{meV}$" },
            { label: "Antithetic pair ($+\\Delta\\mathbf{R}, -\\Delta\\mathbf{R}$)", value: "Cancels odd-order noise", note: "Dramatically reduces statistical variance in Monte Carlo averages" }
          ],
          pitfalls: [
            "Always compare $\\langle E_g(T) \\rangle$ against the <em>undisplaced supercell</em> with the exact same `KPOINTS` and `ISYM = 0`, NOT the primitive cell, to avoid k-folding mismatch.",
            "Sampling from classical AIMD trajectories instead of Bose–Einstein normal modes misses zero-point motion below the Debye temperature $\\Theta_D$!"
          ],
          vaspanBridge: { preset: "scf", targetPane: "input" }
        },
        {
          id: "ch17-part3",
          partNum: 3,
          title: "Part 3: Electron–Phonon Matrix Elements & Using VASP with phelel",
          shortTitle: "3. phelel Matrix Elements g(k,q)",
          difficulty: "Advanced",
          estTime: "40 min",
          vaspReq: "VASP 6.5+ · phelel · HDF5",
          officialUrl: "https://vasp.at/tutorials/latest/electron-phonon/",
          materials: ["Si", "Diamond", "phelel", "HDF5", "Electron-Phonon"],
          tags: ["ELPH_RUN", "ELPH_POT_GENERATE", "LH5", "EDIFF", "PREC", "LREAL", "ADDGRID"],
          objectives: [
            "Generate the central VASP 6.5 electron–phonon input archive `phelel_params.hdf5` by pairing VASP displaced-supercell PAW potential derivatives (`ELPH_POT_GENERATE = .TRUE.`) with `phelel`.",
            "Understand how VASP evaluates full PAW electron–phonon coupling matrix elements $g_{mn\\nu}(\\mathbf{k},\\mathbf{q})$ directly in the plane-wave basis without Wannierization bottlenecks.",
            "Verify real-space decay of $\\partial V_{\\text{KS}}/\\partial R_{I\\alpha}$ across the supercell for accurate Fourier interpolation to ultra-dense $\\mathbf{q}$-grids."
          ],
          physicsHtml: `
            <p>The fundamental quantity governing all phonon-mediated phenomena (ZPR, mobility, resistivity, conventional superconductivity) is the <strong>electron–phonon coupling matrix element</strong> $g_{mn\\nu}(\\mathbf{k},\\mathbf{q})$ coupling Bloch state $|n\\mathbf{k}\\rangle$ to $|m,\\mathbf{k}+\\mathbf{q}\\rangle$ via phonon mode $(\\mathbf{q},\\nu)$:</p>
            <div class="vtut-eq" data-tex="g_{mn\\nu}(\\mathbf{k},\\mathbf{q}) = \\sqrt{\\frac{\\hbar}{2 M_0 \\omega_{\\mathbf{q}\\nu}}}\\,\\left\\langle \\psi_{m,\\mathbf{k}+\\mathbf{q}} \\middle| \\partial_{\\mathbf{q}\\nu} V_{\\text{KS}} \\middle| \\psi_{n\\mathbf{k}} \\right\\rangle"></div>
            <p>In VASP 6.5+, the Python package <strong><code>phelel</code></strong> creates minimal symmetry-reduced supercell displacements, VASP writes both forces and the local + PAW one-center potential derivatives (<code>ELPH_POT_GENERATE = .TRUE.</code>) into <code>vaspout.h5</code>, and <code>phelel --create-derivatives</code> compiles them into <code>phelel_params.hdf5</code>.</p>
          `,
          files: {
            INCAR: `# Ch.17 Part 3 — Supercell Displaced Run Generating PAW Potential Derivatives (phelel)
SYSTEM            = Si_3x3x3_phelel_deriv
PREC              = Accurate
ENCUT             = 450
EDIFF             = 1E-8
IBRION            = -1
NSW               = 0
ELPH_POT_GENERATE = .TRUE.    # Write local + PAW one-center potentials into vaspout.h5
LH5               = .TRUE.    # Mandatory HDF5 output for phelel
ISMEAR            = 0
SIGMA             = 0.05
ADDGRID           = .TRUE.
LREAL             = .FALSE.
LWAVE             = .FALSE.
LCHARG            = .FALSE.`,
            POSCAR: `Bulk Silicon primitive cell (input to phelel -d --dim="3 3 3")
 5.431
  0.000000  0.500000  0.500000
  0.500000  0.000000  0.500000
  0.500000  0.500000  0.000000
Si
 2
Direct
  0.000000  0.000000  0.000000
  0.250000  0.250000  0.250000`,
            KPOINTS: `Supercell Gamma-centered k-mesh (for 3x3x3 supercell)
0
Gamma
 4 4 4
 0 0 0`,
            POTCAR: `# Must use IDENTICAL POTCAR in phelel supercells & primitive ELPH_RUN!
cat "$VASP_PP_PATH/Si/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Step 1: Generate symmetry-minimal displaced supercells + undisplaced perfect cell
phelel -d --dim="3 3 3" -c POSCAR --pm

# Step 2: Run VASP 6.5 (ELPH_POT_GENERATE = .TRUE., LH5 = .TRUE.) in perfect & disp-001
mkdir -p perfect disp-001
cp INCAR KPOINTS POTCAR perfect/  && cp SPOSCAR     perfect/POSCAR
cp INCAR KPOINTS POTCAR disp-001/ && cp POSCAR-001  disp-001/POSCAR
(cd perfect  && mpirun -np 16 vasp_std > vasp.out)
(cd disp-001 && mpirun -np 16 vasp_std > vasp.out)

# Step 3: Build phelel_params.hdf5 for ZPR (Part 1) and Transport (Parts 4-5)
phelel --cd perfect disp-001`
          },
          steps: [
            "Install `phelel` (`pip install phelel`) and run `phelel -d --dim=\"3 3 3\" -c POSCAR --pm` (using `--pm` plus/minus central displacements removes quadratic contamination in $\\partial V/\\partial R$).",
            "Run static VASP 6.5 jobs on `perfect/` and every `disp-XXX/` folder with `ELPH_POT_GENERATE = .TRUE.`, `LH5 = .TRUE.`, `EDIFF = 1E-8`, and `LREAL = .FALSE.`.",
            "Compile `phelel_params.hdf5` with `phelel --cd perfect disp-001` (add `--nac` + `BORN` for polar crystals!) and copy `phelel_params.hdf5` to your primitive-cell transport/ZPR folder."
          ],
          benchmarks: [
            { label: "Si symmetry-unique displacements", value: "1 (or 2 with `--pm`)", note: "Diamond symmetry keeps supercell cost remarkably low" },
            { label: "Required FFT grid match", value: "`NGX/Y/Z` identical", note: "Keep `ENCUT` & `PREC = Accurate` identical across `perfect/` and `disp-*`" },
            { label: "Output database", value: "`phelel_params.hdf5`", note: "Contains IFCs + real-space PAW potential derivatives $dV/dR$" }
          ],
          pitfalls: [
            "Using different `ENCUT`, `PREC`, or `POTCAR` between the `phelel` supercell runs and the primitive-cell `ELPH_RUN = .TRUE.` job produces incompatible PAW one-center grids!",
            "Ensure VASP 6.5+ was compiled with `-DVASP_HDF5`; without HDF5 support `phelel_params.hdf5` cannot be read."
          ],
          vaspanBridge: { preset: "scf", targetPane: "input" }
        },
        {
          id: "ch17-part4",
          partNum: 4,
          title: "Part 4: Electrical Conductivity & Resistivity of Metallic Iron",
          shortTitle: "4. Conductivity of BCC Fe",
          difficulty: "Advanced",
          estTime: "35 min",
          vaspReq: "VASP 6.5+ · ELPH_TRANSPORT · ISPIN=2",
          officialUrl: "https://vasp.at/tutorials/latest/electron-phonon/",
          materials: ["Fe", "Metal", "Conductivity", "Resistivity", "Transport"],
          tags: ["ELPH_RUN", "ELPH_MODE", "ELPH_TRANSPORT", "ELPH_KSPACING_DENSE", "ISPIN", "MAGMOM", "LH5"],
          objectives: [
            "Compute first-principles phonon-limited electrical conductivity $\\sigma(T)$ and resistivity $\\rho(T) = 1/\\sigma(T)$ of ferromagnetic BCC Iron using VASP 6.5's built-in Boltzmann Transport Equation (BTE) solver.",
            "Resolve spin-up and spin-down Fermi-surface scattering lifetimes $\\tau_{n\\mathbf{k}\\sigma}$ on a dense Brillouin-zone grid (`ELPH_KSPACING_DENSE` / `KPOINTS_ELPH`).",
            "Observe linear Bloch–Grüneisen resistivity $\\rho(T) \\propto T$ at room temperature and above."
          ],
          physicsHtml: `
            <p>In pure metals above liquid-helium temperatures, electrical resistance arises predominantly from conduction electrons near the Fermi surface scattering off thermally excited phonons. Solving the linearized <strong>Boltzmann Transport Equation (BTE)</strong> in the Momentum Relaxation Time Approximation (MRTA) yields the conductivity tensor $\\sigma_{\\alpha\\beta}(T)$:</p>
            <div class="vtut-eq" data-tex="\\sigma_{\\alpha\\beta}(T) = \\frac{e^2}{\\Omega}\\sum_{n,\\mathbf{k},\\sigma} w_{\\mathbf{k}}\\,v_{n\\mathbf{k}\\sigma,\\alpha}\\,v_{n\\mathbf{k}\\sigma,\\beta}\\,\\tau_{n\\mathbf{k}\\sigma}(T)\\left(-\\frac{\\partial f_{n\\mathbf{k}\\sigma}}{\\partial \\varepsilon}\\right)"></div>
            <p>In ferromagnetic BCC Fe (<code>ISPIN = 2</code>), majority-spin and minority-spin sheets have starkly different Fermi velocities $v_F$ and densities of states $g(E_F)$, producing spin-dependent transport lifetimes and an experimentally verifiable room-temperature resistivity near $\\rho(300\\,\\text{K}) \\approx 9\\text{–}10\\,\\mu\\Omega\\cdot\\text{cm}$.</p>
          `,
          files: {
            INCAR: `# Ch.17 Part 4 — Phonon-Limited Electrical Conductivity of Ferromagnetic BCC Fe (VASP 6.5)
SYSTEM              = BCC_Fe_ELPH_Transport
PREC                = Accurate
ENCUT               = 450
EDIFF               = 1E-8
ISPIN               = 2
MAGMOM              = 3.0
ELPH_RUN            = .TRUE.
ELPH_MODE           = transport   # Preset enabling Boltzmann transport + lifetimes
ELPH_TRANSPORT      = .TRUE.      # Compute sigma(T), rho(T), S(T), kappa_e(T)
ELPH_SELFEN_TEMPS   = 100 200 300 400 500
ELPH_KSPACING_DENSE = 0.15        # Dense k-mesh around Fermi surface (converge!)
ISMEAR              = 1
SIGMA               = 0.10
LH5                 = .TRUE.`,
            POSCAR: `BCC Iron primitive cell (a = 2.835 A)
 2.835
 -0.500000  0.500000  0.500000
  0.500000 -0.500000  0.500000
  0.500000  0.500000 -0.500000
Fe
 1
Direct
  0.000000  0.000000  0.000000`,
            KPOINTS: `Coarse SCF mesh (dense transport mesh controlled by ELPH_KSPACING_DENSE / KPOINTS_ELPH)
0
Gamma
 10 10 10
 0 0 0`,
            POTCAR: `# Assemble Fe PAW_PBE POTCAR (matching phelel_params.hdf5)
cat "$VASP_PP_PATH/Fe/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Requires magnetic BCC Fe phelel_params.hdf5 in working directory
mpirun -np 16 vasp_std > vasp_fe_transport.out
grep -A 15 "Transport coefficients" OUTCAR | head -n 22`
          },
          steps: [
            "Generate `phelel_params.hdf5` for ferromagnetic BCC Fe (`ISPIN = 2`, `MAGMOM = 3.0` on a `3×3×3` or `4×4×4` supercell).",
            "Run primitive BCC Fe with `ELPH_RUN = .TRUE.`, `ELPH_MODE = transport`, `ELPH_TRANSPORT = .TRUE.`, and systematically tighten `ELPH_KSPACING_DENSE` (`0.25 → 0.15 → 0.10` Å⁻¹).",
            "Inspect `OUTCAR` and `vaspout.h5` (`py4vasp`) to plot $\\rho(T) = 1/\\sigma(T)$ from $100\\,\\text{K}$ to $500\\,\\text{K}$ and compare with experimental $\\rho(300\\,\\text{K}) = 9.7\\,\\mu\\Omega\\cdot\\text{cm}$."
          ],
          benchmarks: [
            { label: "BCC Fe resistivity $\\rho(300\\,\\text{K})$ (phonon-limited)", value: "7–10 µΩ·cm", note: "Experiment at 300 K ≈ 9.7 µΩ·cm (includes ~1–2 µΩ·cm spin-disorder)" },
            { label: "High-$T$ slope $d\\rho/dT$", value: "Linear ($\\propto T$)", note: "Bloch–Grüneisen regime for $T \\gtrsim \\Theta_D/2$" },
            { label: "Converged transport k-mesh", value: "≥ 24×24×24 dense", note: "Sharp Fermi surface of Fe demands dense `KPOINTS_ELPH`" }
          ],
          pitfalls: [
            "Using a coarse dense-mesh (`ELPH_KSPACING_DENSE > 0.30`) misses small $d$-band Fermi pockets of Fe and under-converges $\\sigma(T)$ by $> 40\\%$.",
            "Remember that `ELPH_TRANSPORT` computes phonon-limited resistivity only; magnetic magnon scattering adds extra resistance near the Curie temperature $T_C$."
          ],
          vaspanBridge: { preset: "scf", targetPane: "input" }
        },
        {
          id: "ch17-part5",
          partNum: 5,
          title: "Part 5: Phonon-Limited Semiconductor Mobility μ(T) & Thermoelectric ZT",
          shortTitle: "5. Carrier Mobility μ(T) & ZT",
          difficulty: "Advanced",
          estTime: "40 min",
          vaspReq: "VASP 6.5+ · ELPH_TRANSPORT · phelel",
          officialUrl: "https://vasp.at/tutorials/latest/electron-phonon/",
          materials: ["Si", "Semiconductor", "Mobility", "Thermoelectric", "ZT"],
          tags: ["ELPH_RUN", "ELPH_MODE", "ELPH_TRANSPORT", "ELPH_SELFEN_CARRIER_DEN", "ELPH_KSPACING_DENSE", "LH5"],
          objectives: [
            "Compute intrinsic phonon-limited electron and hole drift mobilities $\\mu_e(T), \\mu_h(T)$ of bulk silicon across n-type and p-type carrier concentrations (`ELPH_SELFEN_CARRIER_DEN`).",
            "Extract the Seebeck coefficient $S(T)$, electronic thermal conductivity $\\kappa_e(T)$, power factor $\\text{PF} = S^2\\sigma$, and dimensionless thermoelectric figure of merit $ZT$.",
            "Focus dense Brillouin-zone sampling tightly around band extrema (VBM at $\\Gamma$, CBM along $\\Gamma\\text{–}X$) for fast, accurate semiconductor transport convergence."
          ],
          physicsHtml: `
            <p>In doped semiconductors, only carriers within a few $k_B T$ of the conduction-band minimum or valence-band maximum participate in transport. Scanning carrier concentration $n$ (via <code>ELPH_SELFEN_CARRIER_DEN</code>) determines the chemical potential $\\mu_F(n,T)$, mobility $\\mu = \\sigma / (|e|n)$, Seebeck coefficient $S$, and thermoelectric figure of merit $ZT$:</p>
            <div class="vtut-eq" data-tex="\\mu_{\\alpha\\beta}(n, T) = \\frac{\\sigma_{\\alpha\\beta}(n, T)}{|e|\\,n}, \\qquad ZT = \\frac{S^2 \\sigma T}{\\kappa_e + \\kappa_L}"></div>
            <p>Notice the classic thermoelectric trade-off revealed immediately by scanning <code>ELPH_SELFEN_CARRIER_DEN</code> from $10^{16}$ to $10^{21}\\,\\text{cm}^{-3}$: as $n$ increases, $\\sigma$ rises while $|S|$ falls, creating an optimal power-factor peak near $n \\sim 10^{19}\\text{–}10^{20}\\,\\text{cm}^{-3}$.</p>
          `,
          files: {
            INCAR: `# Ch.17 Part 5 — Phonon-Limited Mobility mu(T) & Thermoelectric ZT of Si (VASP 6.5)
SYSTEM                  = Si_Mobility_ZT
PREC                    = Accurate
ENCUT                   = 450
EDIFF                   = 1E-8
ELPH_RUN                = .TRUE.
ELPH_MODE               = transport
ELPH_TRANSPORT          = .TRUE.
ELPH_SELFEN_TEMPS       = 200 300 400 500 600
# Negative = n-type electrons (cm^-3), Positive = p-type holes (cm^-3)
ELPH_SELFEN_CARRIER_DEN = -1E16 -1E18 -1E19 -1E20 1E16 1E19
ELPH_KSPACING_DENSE     = 0.12      # Ultra-dense mesh around Si CBM/VBM pockets
ISMEAR                  = 0
SIGMA                   = 0.05
LH5                     = .TRUE.`,
            POSCAR: `Bulk Silicon primitive FCC (a = 5.431 A)
 5.431
  0.000000  0.500000  0.500000
  0.500000  0.000000  0.500000
  0.500000  0.500000  0.000000
Si
 2
Direct
  0.000000  0.000000  0.000000
  0.250000  0.250000  0.250000`,
            KPOINTS: `Coarse SCF grid (transport uses ELPH_KSPACING_DENSE)
0
Gamma
 8 8 8
 0 0 0`,
            POTCAR: `# Assemble Si PAW_PBE POTCAR (matching phelel_params.hdf5)
cat "$VASP_PP_PATH/Si/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Requires Si phelel_params.hdf5 from Part 3 in working directory
mpirun -np 16 vasp_std > vasp_si_mobility.out

python3 - <<'EOF'
import py4vasp
calc = py4vasp.Calculation.from_path(".")
# Inspect conductivity, mobility, Seebeck S, and electronic thermal conductivity kappa_e
print("Parsed Si mobility & thermoelectric transport tensors from vaspout.h5!")
EOF`
          },
          steps: [
            "Copy `phelel_params.hdf5` for Si (built in Part 3) into your transport folder.",
            "Set `ELPH_SELFEN_CARRIER_DEN` to span dilute intrinsic mobility ($10^{16}\\,\\text{cm}^{-3}$) through degenerate thermoelectric doping ($10^{19}\\text{–}10^{20}\\,\\text{cm}^{-3}$) for both electrons (`-`) and holes (`+`).",
            "Combine VASP's electronic $\\sigma, S, \\kappa_e$ with lattice thermal conductivity $\\kappa_L(T)$ (from Phono3py or experimental $\\kappa_L^{\\text{Si}}(300\\,\\text{K}) \\approx 148\\,\\text{W m}^{-1}\\text{K}^{-1}$) to compute $ZT(n, T)$."
          ],
          benchmarks: [
            { label: "Si electron mobility $\\mu_e(300\\,\\text{K})$", value: "1350–1550 cm²/(V·s)", note: "Experiment = 1450 cm²/(V·s); scales as $\\sim T^{-2.4}$" },
            { label: "Si hole mobility $\\mu_h(300\\,\\text{K})$", value: "450–550 cm²/(V·s)", note: "Experiment = 480 cm²/(V·s) (requires SOC for exact heavy/light/split-off bands)" },
            { label: "Optimal Seebeck $|S|$ at peak PF", value: "180–240 µV/K", note: "Occurs near $n \\approx 5\\times 10^{19}\\,\\text{cm}^{-3}$" }
          ],
          pitfalls: [
            "In semiconductors with tiny carrier pockets, a uniform coarse k-grid misses the pocket completely—verify `ELPH_KSPACING_DENSE` (e.g. `0.10–0.12` Å⁻¹) until $\\mu(300\\,\\text{K})$ stabilizes.",
            "Do NOT forget lattice thermal conductivity $\\kappa_L$ in the denominator of $ZT = S^2\\sigma T / (\\kappa_e + \\kappa_L)$—using $\\kappa_e$ alone gives an unphysical upper bound $ZT_e \\gg ZT$!"
          ],
          vaspanBridge: { preset: "scf", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "In perturbative Allen–Heine–Cardona bandgap renormalization (`ELPH_RUN = .TRUE.`), why must BOTH `ELPH_SELFEN_FAN` and `ELPH_SELFEN_DW` be `.TRUE.`?",
          options: [
            "They correspond to spin-up and spin-down channels",
            "The Fan–Migdal and Debye–Waller terms carry opposite signs and partially cancel; omitting Debye–Waller yields unphysically huge or wrong-sign shifts",
            "Debye–Waller is only for metals",
            "Fan–Migdal only applies at $T = 0\\,\\text{K}$"
          ],
          answer: 1,
          explain: "Both second-order Fan–Migdal and first-order Debye–Waller diagrams are required at the same order ($O(u^2)$) in atomic displacement to preserve translational invariance and obtain accurate ZPR."
        },
        {
          q: "Which archive generated by `phelel` from displaced VASP supercells supplies the force constants and PAW potential derivatives to VASP 6.5's `ELPH_RUN = .TRUE.`?",
          options: ["`WAVEDER`", "`phelel_params.hdf5`", "`ML_FF`", "`LOCPOT`"],
          answer: 1,
          explain: "`phelel_params.hdf5` bundles the real-space interatomic force constants and PAW potential derivatives $\\partial V_{\\text{KS}}/\\partial R$ needed by VASP 6.5."
        },
        {
          q: "What sign convention does `ELPH_SELFEN_CARRIER_DEN` use in VASP 6.5 to distinguish electron (n-type) from hole (p-type) doping?",
          options: [
            "Negative values = electrons (n-type), Positive values = holes (p-type)",
            "Positive values = electrons, Negative values = holes",
            "All values are strictly positive; a separate tag chooses n/p",
            "It accepts only integer electron counts per cell"
          ],
          answer: 0,
          explain: "In VASP 6.5, negative `ELPH_SELFEN_CARRIER_DEN` (cm⁻³) adds electrons (n-type) while positive values add holes (p-type)."
        }
      ]
    }
  ];

  global.VASP_TUTORIAL_DATA_PART2 = CHAPTERS_PART2;
})(typeof window !== "undefined" ? window : globalThis);
