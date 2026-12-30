// ============================================================================
// VASP Tutorial Hub — Curriculum Data Part 1 (Track A & Track B: Chapters 1–8)
// Module: vaspTutorialDataPart1.js (v419)
// Complete 8 chapters / 20 hands-on lessons aligned with https://vasp.at/tutorials/latest/
// Every lesson includes LaTeX physics, ready-to-run 4-file VASP inputs,
// py4vasp / HPC analysis scripts, numerical benchmarks, pitfalls, and VaspAn bridge.
// ============================================================================

(function (global) {
  "use strict";

  const CHAPTERS_PART1 = [
    // ========================================================================
    // TRACK A — BEGINNER: GETTING STARTED & CORE DFT FUNDAMENTALS
    // ========================================================================
    {
      id: "ch1",
      number: 1,
      track: "beginner",
      trackLabel: "Track A · Beginner",
      title: "Quick Start & Workspace Setup",
      shortTitle: "Quick Start",
      icon: "🚀",
      summary: "Configure VASP 6.x, PATH & $TUTORIALS, official Jupyter notebooks, py4vasp, HPC shell utilities, and safe cleanup scripts.",
      officialUrl: "https://vasp.at/tutorials/latest/",
      lessons: [
        {
          id: "ch1-quickstart",
          partNum: 1,
          title: "Quick Start, Environment Setup & HPC Workflow",
          shortTitle: "Workspace, py4vasp & vasp_rm",
          difficulty: "Beginner",
          estTime: "15 min",
          vaspReq: "VASP 6.3+ · HDF5 · py4vasp · JupyterLab",
          officialUrl: "https://vasp.at/tutorials/latest/",
          materials: ["Si", "Setup", "HPC", "Jupyter", "py4vasp"],
          tags: ["SYSTEM", "PREC", "ENCUT", "ISMEAR", "SIGMA", "EDIFF", "NCORE", "KPAR"],
          widget: "vasp_rm",
          objectives: [
            "Export clean PATH and $TUTORIALS environment variables on Linux or HPC clusters.",
            "Understand the three compiled VASP executables (vasp_std, vasp_gam, vasp_ncl) and optional HDF5 / Wannier90 build features.",
            "Download and run official VASP JupyterLab tutorial notebooks alongside py4vasp post-processing.",
            "Build a safe, customizable vasp_rm cleanup script that removes scratch outputs without touching input files."
          ],
          physicsHtml: `
            <p>VASP (<em>Vienna Ab initio Simulation Package</em>) solves the Kohn–Sham equations of density functional theory using the Projector Augmented-Wave (PAW) method and a plane-wave basis set:</p>
            <div class="vtut-eq" data-tex="\\left[ -\\frac{\\hbar^2}{2m_e}\\nabla^2 + V_{\\text{eff}}(\\mathbf{r}) \\right] \\psi_{n\\mathbf{k}}(\\mathbf{r}) = \\varepsilon_{n\\mathbf{k}} \\psi_{n\\mathbf{k}}(\\mathbf{r}), \\qquad \\frac{\\hbar^2 |\\mathbf{k} + \\mathbf{G}|^2}{2m_e} \\le E_{\\text{cut}}"></div>
            <p>Every VASP calculation requires exactly <strong>four core input files</strong> in the working directory: <code>INCAR</code> (calculation settings), <code>POSCAR</code> (lattice vectors &amp; atomic positions), <code>KPOINTS</code> (Brillouin-zone sampling mesh), and <code>POTCAR</code> (PAW pseudopotentials matching the exact species order in <code>POSCAR</code>).</p>
            <div class="vtut-info-grid">
              <div class="vtut-info-card">
                <strong>3 VASP Executables</strong>
                <ul>
                  <li><code>vasp_std</code> — Standard complex k-point version for bulk, slabs &amp; bands.</li>
                  <li><code>vasp_gam</code> — $\\Gamma$-point-only real-valued binary ($\\sim 2\\times$ faster for large molecules &amp; AIMD supercells).</li>
                  <li><code>vasp_ncl</code> — Non-collinear spinor version required whenever <code>LSORBIT = .TRUE.</code> or <code>LNONCOLLINEAR = .TRUE.</code>.</li>
                </ul>
              </div>
              <div class="vtut-info-card">
                <strong>Recommended VASP 6.x Build Flags</strong>
                <ul>
                  <li><code>-DVASP_HDF5</code> — Writes structured <code>vaspout.h5</code> for instant <code>py4vasp</code> plotting.</li>
                  <li><code>-DVASP2WANNIER90</code> — Enables direct VASP $\\rightarrow$ Wannier90 interface (<code>LWANNIER90=.TRUE.</code>).</li>
                  <li><code>-Duse_shmem</code> &amp; OpenMP — Cuts node memory overhead during large hybrid/GW/MLFF jobs.</li>
                </ul>
              </div>
            </div>
            <div class="vtut-links-strip">
              <a href="https://vasp.at/tutorials/latest/" target="_blank" rel="noopener">📘 Official VASP Tutorials</a>
              <a href="https://www.vasp.at/wiki/index.php/The_VASP_Manual" target="_blank" rel="noopener">📖 VASP Wiki Manual</a>
              <a href="https://www.vasp.at/py4vasp/latest/" target="_blank" rel="noopener">🐍 py4vasp Documentation</a>
              <a href="https://www.vasp.at/forum/index.php" target="_blank" rel="noopener">💬 Official VASP Forum</a>
            </div>
          `,
          files: {
            INCAR: `# Quick-Start Smoke Test (Diamond Silicon)
SYSTEM = Si_quickstart_test
PREC   = Accurate
ENCUT  = 350
EDIFF  = 1E-6
ISMEAR = 0
SIGMA  = 0.05
NCORE  = 4
KPAR   = 1`,
            POSCAR: `Diamond Silicon (2-atom primitive cell)
5.4309
 0.0  0.5  0.5
 0.5  0.0  0.5
 0.5  0.5  0.0
Si
2
Direct
 0.00  0.00  0.00
 0.25  0.25  0.25`,
            KPOINTS: `Automatic Gamma-centered mesh
0
Gamma
 6  6  6
 0  0  0`,
            POTCAR: `# Concatenate PAW_PBE potential in exact POSCAR species order
export VASP_PP_PATH="/opt/vasp/potpaw_PBE.64"
cat "$VASP_PP_PATH/Si/POTCAR" > POTCAR
grep TITEL POTCAR`,
            runScript: `# 1) Configure PATH & workspace variables (~/.bashrc)
export VASP_BIN="/opt/vasp/vasp.6.4.3/bin"
export PATH="$VASP_BIN:$PATH"
export TUTORIALS="$HOME/vasp_tutorials"
mkdir -p "$TUTORIALS" && cd "$TUTORIALS"

# 2) Install py4vasp + JupyterLab in an isolated Python environment
python3 -m venv .venv && source .venv/bin/activate
pip install --upgrade pip py4vasp jupyterlab

# 3) Download official tutorial starter archive & launch JupyterLab
curl -O https://vasp.at/tutorials/latest/get_started.zip
unzip get_started.zip
jupyter lab --no-browser --port=8888

# 4) Essential HPC terminal commands & running VASP
ls -lh                   # inspect files and sizes
mpirun -np 8 vasp_std > vasp.out 2>&1 &
tail -f OSZICAR          # monitor live SCF convergence
grep "free  energy   TOTEN" OUTCAR | tail -n 1

# 5) Quick py4vasp verification in Python / Jupyter
python3 -c "import py4vasp; calc = py4vasp.Calculation.from_path('.'); print(calc.energy.read())"`
          },
          steps: [
            "Add your compiled VASP `bin/` directory to `$PATH` and verify `which vasp_std`, `which vasp_gam`, and `which vasp_ncl`.",
            "Create a dedicated `$TUTORIALS` directory and install `py4vasp` + `jupyterlab` inside a Python virtual environment so every tutorial notebook runs side-by-side with a live terminal.",
            "Run the 2-atom Si smoke test above (`mpirun -np 4 vasp_std`) and verify SCF completes in ~6–10 electronic steps with `TOTEN ≈ -10.84 eV`.",
            "Use the interactive `vasp_rm` builder below to install a safe cleanup helper in `~/bin/vasp_rm` so re-running exercises never mixes stale `WAVECAR`/`CHGCAR` files."
          ],
          benchmarks: [
            { label: "Si 2-atom SCF runtime (4 cores)", value: "< 2 s", note: "Confirms working MPI + FFT + PAW setup" },
            { label: "Expected E0 (PBE, 350 eV, 6×6×6)", value: "−10.84 eV", note: "~−5.42 eV/atom (reference smoke test)" },
            { label: "Key output verification", value: "vaspout.h5 + OUTCAR", note: "Confirm py4vasp reads HDF5 cleanly" }
          ],
          pitfalls: [
            "Running `vasp_gam` on a k-mesh larger than `1×1×1` causes VASP to abort immediately—always use `vasp_std` for periodic k-grids.",
            "Forgetting to clean stale `CHGCAR`/`WAVECAR` after changing `ENCUT` or cell size can silently trigger `ISTART=1` restarts or crashes.",
            "Using `rm -rf *` in a hurry deletes `INCAR`/`POSCAR`/`KPOINTS`/`POTCAR`—always use a whitelist-safe `vasp_rm` script."
          ],
          vaspanBridge: { preset: "static_scf", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "Which VASP binary MUST be used when Spin–Orbit Coupling (LSORBIT = .TRUE.) is enabled?",
          options: ["vasp_std", "vasp_gam", "vasp_ncl", "Any of the three binaries"],
          answer: 2,
          explain: "LSORBIT requires 2-component spinor wavefunctions and non-collinear magnetization, which are only compiled into vasp_ncl."
        },
        {
          q: "Which optional VASP 6.x compilation feature enables direct HDF5 output (vaspout.h5) for fast py4vasp analysis?",
          options: ["-DVASP_HDF5", "-DNGZhalf", "-DscaLAPACK", "-Davoidalloc"],
          answer: 0,
          explain: "Compiling with -DVASP_HDF5 causes VASP 6.x to write structured vaspout.h5 datasets read natively by py4vasp."
        },
        {
          q: "What are the four mandatory input files required to start a standard VASP calculation?",
          options: [
            "INCAR, POSCAR, KPOINTS, POTCAR",
            "INCAR, CONTCAR, OSZICAR, OUTCAR",
            "POSCAR, WAVECAR, CHGCAR, POTCAR",
            "INCAR, KPOINTS, vasprun.xml, POTCAR"
          ],
          answer: 0,
          explain: "INCAR (settings), POSCAR (structure), KPOINTS (BZ sampling, unless KSPACING is set in INCAR), and POTCAR (PAW potentials) form the canonical 4-file VASP input."
        }
      ]
    },

    {
      id: "ch2",
      number: 2,
      track: "beginner",
      trackLabel: "Track A · Beginner",
      title: "Atoms and Molecules",
      shortTitle: "Atoms & Molecules",
      icon: "🫧",
      summary: "Isolated atoms in symmetry-broken boxes, molecular dimer relaxation, finite-difference vibrational modes, and H₂O charge density.",
      officialUrl: "https://vasp.at/tutorials/latest/molecules/",
      lessons: [
        {
          id: "ch2-part1",
          partNum: 1,
          title: "Part 1: Introduction to VASP (Isolated Atom in a Box)",
          shortTitle: "1. Isolated Atom (O)",
          difficulty: "Beginner",
          estTime: "20 min",
          vaspReq: "VASP 6.x · vasp_gam / vasp_std · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/molecules/part1/",
          materials: ["O", "Oxygen atom", "Molecule"],
          tags: ["ISMEAR", "SIGMA", "ISPIN", "MAGMOM", "ENCUT", "EDIFF", "ISYM"],
          objectives: [
            "Compute the accurate ground-state total energy of an isolated open-shell oxygen atom (³P triplet) needed as a reference for molecular binding energies.",
            "Understand why a slightly orthorhombic box (e.g. 11 × 12 × 13 Å) breaks artificial cubic crystal-field degeneracy of p-orbitals.",
            "Choose correct Gaussian smearing (ISMEAR = 0, very small SIGMA = 0.01 eV) and spin polarization (ISPIN = 2) for discrete atomic levels."
          ],
          physicsHtml: `
            <p>Because VASP uses 3D periodic boundary conditions (PBC), an isolated atom is modeled by placing it inside a large vacuum supercell ($L \\ge 10\\text{–}15\\,\\text{Å}$) sampled only at the $\\Gamma$-point. For an open-shell atom like oxygen ($2s^2 2p^4$), Hund's rules dictate a spin-triplet ground state ($S = 1$, magnetic moment $m = 2.0\\,\\mu_B$) with <strong>integer orbital occupancies</strong>:</p>
            <div class="vtut-eq" data-tex="E_{\\text{bind}}(\\text{O}_2) = 2 E_{\\text{atom}}(\\text{O},\\,{}^{3}P) - E_{\\text{mol}}(\\text{O}_2,\\,{}^{3}\\Sigma_g^-)"></div>
            <p>In a perfectly cubic box ($a=b=c$), octahedral symmetry forces the three $2p$ orbitals ($p_x, p_y, p_z$) to stay strictly degenerate, causing fractional $1/3$ occupation in the minority-spin channel and raising the energy by $\\sim 0.1\\text{–}0.3\\,\\text{eV}$. Breaking cubic symmetry with an orthorhombic cell ($11 \\times 12 \\times 13\\,\\text{Å}$) lifts this degeneracy and lets VASP find the true lower-energy integer-occupied $\\mathrm{{}^{3}P}$ ground state.</p>
          `,
          files: {
            INCAR: `# Ch.2 Part 1 — Isolated Oxygen Atom (3P Ground State)
SYSTEM = O_atom_in_box
PREC   = Accurate
ENCUT  = 450
EDIFF  = 1E-7
ISMEAR = 0         # Gaussian smearing (mandatory for Gamma-only)
SIGMA  = 0.01      # Tiny smearing to enforce integer occupations
ISPIN  = 2         # Spin-polarized (Hund's rule triplet)
MAGMOM = 2.0       # Initial spin moment = 2 uB
ISYM   = 0         # Prevent symmetry-enforced fractional p-occupancies
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `Isolated O atom in symmetry-broken orthorhombic box
1.0
 11.0  0.0  0.0
  0.0 12.0  0.0
  0.0  0.0 13.0
O
1
Cartesian
 0.0  0.0  0.0`,
            KPOINTS: `Gamma-point only for isolated atom
0
Gamma
 1  1  1
 0  0  0`,
            POTCAR: `# Use standard PAW_PBE O potential (ENMAX = 400 eV)
cat "$VASP_PP_PATH/O/POTCAR" > POTCAR`,
            runScript: `# Run with Gamma-point optimized executable
mpirun -np 4 vasp_gam

# Verify integer spin moment (should be 2.000 uB) and orbital occupations
grep "mag=" OSZICAR | tail -n 1
grep -A 12 "spin component 2" OUTCAR | head -n 14`
          },
          steps: [
            "First run a test in a perfectly cubic $12 \\times 12 \\times 12\\,\\text{Å}$ box with `ISPIN = 1` (non-spin-polarized), then switch on `ISPIN = 2`, and finally break the box symmetry to $11 \\times 12 \\times 13\\,\\text{Å}$ with `ISYM = 0`.",
            "Inspect the eigenvalues and occupancies of spin channels 1 and 2 in `OUTCAR`: confirm spin-up has 4 occupied states (`1.000`) and spin-down has 2 occupied states (`1.000`) with zero fractional occupancy.",
            "Check `T*S` (electronic entropy) in `OUTCAR` — it should be `0.000000 eV`, confirming clean integer occupations."
          ],
          benchmarks: [
            { label: "Total spin moment (O atom)", value: "2.000 µB", note: "Matches ³P triplet (2 unpaired 2p electrons)" },
            { label: "Spin-pol. energy gain vs ISPIN=1", value: "~−1.5 eV", note: "Omitting ISPIN=2 causes massive binding-energy error" },
            { label: "Symmetry-breaking lowering", value: "~−0.12 eV", note: "Orthorhombic box avoids fractional 2p↓ occupation" }
          ],
          pitfalls: [
            "Setting `ISMEAR = -5` (tetrahedron method) on a `1×1×1` k-mesh crashes VASP immediately because at least 4 distinct k-points are needed to form tetrahedra.",
            "Using the default `SIGMA = 0.2` eV smears across atomic $2p$ levels and gives non-integer magnetic moments—always use `SIGMA ≤ 0.01` eV for free atoms and molecules.",
            "Comparing a free atom computed at `ENCUT = 400` eV with a molecule computed at `ENCUT = 520` eV breaks error cancellation—always keep `ENCUT` identical!"
          ],
          vaspanBridge: { preset: "static_scf", targetPane: "input" }
        },
        {
          id: "ch2-part2",
          partNum: 2,
          title: "Part 2: Molecules in VASP (O₂ Dimer Relaxation & Vibrations)",
          shortTitle: "2. Molecules & Vibrations (O₂)",
          difficulty: "Beginner",
          estTime: "25 min",
          vaspReq: "VASP 6.x · vasp_gam · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/molecules/part2/",
          materials: ["O2", "Oxygen dimer", "CO"],
          tags: ["IBRION", "NSW", "EDIFFG", "POTIM", "NFREE", "ISPIN", "ISMEAR", "SIGMA"],
          objectives: [
            "Relax the bond length of the spin-triplet O₂ molecule using Conjugate Gradient (`IBRION = 2`) to force tolerance `EDIFFG = -0.01` eV/Å.",
            "Calculate molecular atomization / binding energy cleanly against the symmetry-broken O atom from Part 1.",
            "Extract harmonic vibrational frequencies and zero-point energy (ZPE) via central finite differences (`IBRION = 5`, `NFREE = 2`)."
          ],
          physicsHtml: `
            <p>A molecule relaxes toward its equilibrium geometry by following Hellmann–Feynman forces $\\mathbf{F}_I = -\\partial E / \\partial \\mathbf{R}_I$ until $\\max_I |\\mathbf{F}_I| < |\\text{EDIFFG}|$. Near equilibrium, expanding the potential energy surface to second order defines the mass-weighted Hessian matrix $\\mathbf{D}$ whose eigenvalues yield harmonic vibrational frequencies $\\omega_\\nu$ and zero-point energy:</p>
            <div class="vtut-eq" data-tex="D_{I\\alpha, J\\beta} = \\frac{1}{\\sqrt{M_I M_J}}\\frac{\\partial^2 E}{\\partial R_{I\\alpha}\\,\\partial R_{J\\beta}}, \\qquad E_{\\text{ZPE}} = \\frac{1}{2}\\sum_{\\nu=1}^{3N-5} \\hbar \\omega_\\nu"></div>
            <p>Setting <code>IBRION = 5</code> with <code>NFREE = 2</code> displaces each relaxed atom by $\\pm\\,\\text{POTIM}$ (typically $0.015\\,\\text{Å}$) along $x, y, z$ and evaluates central-difference forces to build the dynamical matrix automatically.</p>
          `,
          files: {
            INCAR: `# Ch.2 Part 2 — Step A: O2 Geometry Optimization
# (For Step B Vibrations: copy CONTCAR -> POSCAR, set IBRION=5, NFREE=2, POTIM=0.015, NSW=1, EDIFF=1E-8)
SYSTEM = O2_dimer_relax
PREC   = Accurate
ENCUT  = 450
EDIFF  = 1E-7
ISMEAR = 0
SIGMA  = 0.01
ISPIN  = 2
MAGMOM = 1.0 1.0   # Triplet 3Sigma_g- ground state (total 2 uB)
IBRION = 2         # Conjugate-Gradient ionic relaxation
NSW    = 60        # Max ionic steps
EDIFFG = -0.01     # Stop when all forces < 0.01 eV/A
POTIM  = 0.5
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `O2 dimer in 12 A cubic vacuum box
1.0
 12.0  0.0  0.0
  0.0 12.0  0.0
  0.0  0.0 12.0
O
2
Cartesian
 0.000  0.000  0.000
 0.000  0.000  1.280`,
            KPOINTS: `Gamma-point only
0
Gamma
 1  1  1
 0  0  0`,
            POTCAR: `cat "$VASP_PP_PATH/O/POTCAR" > POTCAR`,
            runScript: `# Step A: Relax O2 bond length
mpirun -np 4 vasp_gam
cp CONTCAR POSCAR

# Step B: Compute O-O stretching frequency via finite differences
sed -i 's/IBRION = 2/IBRION = 5\nNFREE  = 2/; s/POTIM  = 0.5/POTIM  = 0.015/; s/EDIFF  = 1E-7/EDIFF  = 1E-8/; s/NSW    = 60/NSW    = 1/' INCAR
mpirun -np 4 vasp_gam

# Read stretching mode (cm^-1 and meV)
grep "f  =" OUTCAR
python3 -c "import py4vasp; c=py4vasp.Calculation.from_path('.'); print(c.structure.to_dict())"`
          },
          steps: [
            "Run Step A (`IBRION = 2`) starting from an elongated O–O bond ($1.28\\,\\text{Å}$) and inspect `CONTCAR`: verify convergence to $d_{\\text{O-O}} \\approx 1.234\\,\\text{Å}$ with residual force $< 0.01\\,\\text{eV/Å}$.",
            "Compute the PBE atomization energy $E_b = 2E(\\text{O}) - E(\\text{O}_2) \\approx 6.0\\text{–}6.2\\,\\text{eV}$ (PBE famously overbinds $\\text{O}_2$ by $\\sim 0.9\\,\\text{eV}$ relative to experiment $5.12\\,\\text{eV}$).",
            "Copy `CONTCAR` to `POSCAR`, switch to `IBRION = 5`, `NFREE = 2`, `POTIM = 0.015`, `EDIFF = 1E-8`, and inspect `OUTCAR` for the single real O–O stretch mode (~$1555\\,\\text{cm}^{-1}$) plus 5 near-zero translational/rotational modes."
          ],
          benchmarks: [
            { label: "PBE O–O bond length", value: "1.234 Å", note: "Experiment: 1.208 Å (+2.1% GGA bond stretch)" },
            { label: "Total magnetic moment", value: "2.000 µB", note: "Paramagnetic triplet ground state (two unpaired π* electrons)" },
            { label: "Harmonic stretch ν(O–O)", value: "~1555 cm⁻¹", note: "Experiment: 1580 cm⁻¹ (ZPE ≈ 0.096 eV)" }
          ],
          pitfalls: [
            "Forgetting `cp CONTCAR POSCAR` before Step B evaluates the Hessian at the unrelaxed starting geometry, producing erroneous frequencies and spurious imaginary modes.",
            "Leaving `EDIFF = 1E-4` during `IBRION = 5` adds numerical force noise that corrupts finite-difference second derivatives—always tighten to `EDIFF = 1E-8`.",
            "Setting `NFREE = 1` uses one-sided differences that mix cubic anharmonicity; always use `NFREE = 2` (central differences)."
          ],
          vaspanBridge: { preset: "relax_ions", targetPane: "input" }
        },
        {
          id: "ch2-part3",
          partNum: 3,
          title: "Part 3: Water (H₂O) — Relaxation, Molecular Orbitals & Normal Modes",
          shortTitle: "3. Water (H₂O) & Orbitals",
          difficulty: "Beginner",
          estTime: "25 min",
          vaspReq: "VASP 6.x · vasp_gam · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/molecules/part3/",
          materials: ["H2O", "Water", "Molecule"],
          tags: ["IBRION", "EDIFFG", "NFREE", "LPARD", "NBMOD", "IBAND", "LWAVE", "IDIPOL", "LDIPOL"],
          objectives: [
            "Optimize the triatomic H₂O molecule geometry (O–H bond length and H–O–H bond angle) with dipole correction (`IDIPOL = 4`, `LDIPOL = .TRUE.`).",
            "Visualize frontier molecular orbitals ($1b_1$ HOMO lone pair and $3a_1$) via band-decomposed partial charge density (`LPARD = .TRUE.` -> `PARCHG`).",
            "Identify all $3N - 6 = 3$ normal vibrational modes (scissoring bend, symmetric stretch, and antisymmetric stretch) from `IBRION = 5`."
          ],
          physicsHtml: `
            <p>Water ($C_{2v}$ symmetry) has 8 valence electrons occupying four molecular orbitals ($1a_1, 1b_2, 2a_1, 1b_1$) and $3N - 6 = 3$ internal vibrational normal modes. Because H₂O carries a permanent dipole moment ($\\mu \\approx 1.85\\,\\text{D}$), periodic image interactions decay as $L^{-3}$ unless canceled with <code>IDIPOL = 4</code> and <code>LDIPOL = .TRUE.</code>:</p>
            <div class="vtut-eq" data-tex="\\rho_n(\\mathbf{r}) = |\\psi_{n,\\Gamma}(\\mathbf{r})|^2, \\qquad E_{\\text{dip-corr}} = -\\frac{2\\pi}{3\\Omega}|\\boldsymbol{\\mu}|^2"></div>
            <p>After converging <code>WAVECAR</code>, setting <code>LPARD = .TRUE.</code> writes individual orbital charge densities <code>PARCHG.0004.ALLK</code> (HOMO $1b_1$ out-of-plane oxygen $p$ lone pair), which can be rendered directly as 3D isosurfaces in VaspAn or <code>py4vasp</code>.</p>
          `,
          files: {
            INCAR: `# Ch.2 Part 3 — H2O Relaxation + Dipole Correction
# (Post-step: set LPARD=.TRUE., ISTART=1, LSEPB=.TRUE., IBAND=1 2 3 4 to write molecular orbitals)
SYSTEM = H2O_relax
PREC   = Accurate
ENCUT  = 450
EDIFF  = 1E-7
ISMEAR = 0
SIGMA  = 0.01
IBRION = 2
NSW    = 60
EDIFFG = -0.005
POTIM  = 0.4
IDIPOL = 4         # 3D molecular dipole moment calculation
LDIPOL = .TRUE.    # Cancel periodic dipole-dipole interaction
LWAVE  = .TRUE.    # Save WAVECAR for LPARD molecular orbital plotting
LCHARG = .TRUE.`,
            POSCAR: `Water (H2O) molecule in 12 A cubic box
1.0
 12.0  0.0  0.0
  0.0 12.0  0.0
  0.0  0.0 12.0
O H
1 2
Cartesian
 6.0000  6.0000  6.0000
 6.7600  6.5900  6.0000
 5.2400  6.5900  6.0000`,
            KPOINTS: `Gamma-point only
0
Gamma
 1  1  1
 0  0  0`,
            POTCAR: `# Exact POSCAR order: O first, then H
cat "$VASP_PP_PATH/O/POTCAR" "$VASP_PP_PATH/H/POTCAR" > POTCAR`,
            runScript: `# 1) Relax H2O & write WAVECAR
mpirun -np 4 vasp_gam

# 2) Check relaxed O-H distance (~0.972 A) & H-O-H angle (~104.5 deg)
cp CONTCAR POSCAR

# 3) Compute all 3 normal vibrational modes (IBRION=5, NFREE=2)
cat > INCAR.vib << 'EOF'
SYSTEM = H2O_vib
PREC   = Accurate
ENCUT  = 450
EDIFF  = 1E-8
ISMEAR = 0
SIGMA  = 0.01
IBRION = 5
NFREE  = 2
POTIM  = 0.015
NSW    = 1
EOF
cp INCAR.vib INCAR && mpirun -np 4 vasp_gam
grep "f  =" OUTCAR`
          },
          steps: [
            "Center H₂O near `(6, 6, 6)` Å inside the $12\\,\\text{Å}$ box so `LDIPOL = .TRUE.` places the dipole correction smoothly at the cell boundaries away from atomic charge.",
            "Relax with `IBRION = 2` (`EDIFFG = -0.005` eV/Å) and verify the relaxed geometry ($d_{\\text{O-H}} \\approx 0.972\\,\\text{Å}$, $\\angle \\text{H-O-H} \\approx 104.5^\\circ$) and molecular dipole ($\\approx 1.81\\text{–}1.85\\,\\text{D}$) in `OUTCAR`.",
            "Run a quick `LPARD = .TRUE.` post-processing pass (`ISTART = 1`, `IBAND = 4`) to export the $1b_1$ HOMO lone-pair density (`PARCHG`), then run `IBRION = 5` to confirm the 3 harmonic modes (bend $\\sim 1585$, sym stretch $\\sim 3720$, asym stretch $\\sim 3830\\,\\text{cm}^{-1}$)."
          ],
          benchmarks: [
            { label: "Relaxed O–H bond & angle", value: "0.972 Å · 104.5°", note: "Experiment: 0.958 Å, 104.5°" },
            { label: "Bending mode ν₂ (a₁)", value: "~1585 cm⁻¹", note: "Experiment: 1595 cm⁻¹" },
            { label: "Sym / Asym O–H stretches", value: "3720 / 3830 cm⁻¹", note: "Harmonic PBE frequencies (anharmonic exp: 3657 / 3756 cm⁻¹)" }
          ],
          pitfalls: [
            "Placing H₂O at `(0, 0, 0)` wraps H atoms across periodic faces, which breaks `LDIPOL = .TRUE.` dipole-center placement—always center isolated molecules at `(0.5, 0.5, 0.5)` fractional.",
            "Concatenating `POTCAR` in `H + O` order when `POSCAR` lists `O H` assigns hydrogen potentials to oxygen and produces completely unphysical results."
          ],
          vaspanBridge: { preset: "relax_ions", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "Why should an isolated open-shell atom (like O) be simulated in an orthorhombic (e.g. 11×12×13 Å) box rather than a perfectly cubic box?",
          options: [
            "To reduce the plane-wave count by 50%",
            "To break cubic crystal-field symmetry and avoid artificial fractional 2p orbital occupancies",
            "Because VASP forbids cubic cells when ISPIN = 2",
            "To enable ISMEAR = -5 tetrahedron smearing"
          ],
          answer: 1,
          explain: "Breaking cubic symmetry lifts the artificial 3-fold degeneracy of atomic p-orbitals, allowing VASP to reach the lower-energy integer-occupied ³P ground state."
        },
        {
          q: "Which INCAR combination computes accurate central-difference harmonic vibrational frequencies for a relaxed molecule?",
          options: [
            "IBRION = 2, ISIF = 3, NSW = 50",
            "IBRION = 5, NFREE = 2, POTIM = 0.015, EDIFF = 1E-8",
            "IBRION = 0, MDALGO = 2, TEBEG = 300",
            "IBRION = -1, ISMEAR = -5, LORBIT = 11"
          ],
          answer: 1,
          explain: "IBRION = 5 with NFREE = 2 performs ±POTIM central finite-difference displacements; strict EDIFF = 1E-8 suppresses force noise in the Hessian."
        },
        {
          q: "How many internal vibrational normal modes should appear for a nonlinear triatomic molecule like H₂O?",
          options: ["3N = 9", "3N − 5 = 4", "3N − 6 = 3", "2"],
          answer: 2,
          explain: "A nonlinear N-atom molecule has 3 translational and 3 rotational zero-frequency modes, leaving 3N − 6 = 3 internal vibrational modes (bend, symmetric stretch, antisymmetric stretch)."
        }
      ]
    },

    {
      id: "ch3",
      number: 3,
      track: "beginner",
      trackLabel: "Track A · Beginner",
      title: "Bulk Systems",
      shortTitle: "Bulk Systems",
      icon: "💎",
      summary: "Diamond Si equation of state & convergence, DOS & band structure, ferromagnetic Fe/Ni, and van der Waals layered graphite.",
      officialUrl: "https://vasp.at/tutorials/latest/bulk/",
      lessons: [
        {
          id: "ch3-part1",
          partNum: 1,
          title: "Part 1: Silicon as a Typical Bulk Material (EOS & Convergence)",
          shortTitle: "1. Bulk Si & Birch–Murnaghan",
          difficulty: "Beginner",
          estTime: "25 min",
          vaspReq: "VASP 6.x · vasp_std · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/bulk/part1/",
          materials: ["Si", "Silicon", "Diamond Si", "Bulk"],
          tags: ["ENCUT", "PREC", "EDIFF", "ISMEAR", "SIGMA", "ISIF", "KSPACING"],
          objectives: [
            "Construct the 2-atom FCC primitive cell of diamond Si and perform systematic ENCUT and k-point convergence tests (< 1 meV/atom).",
            "Sweep the cubic lattice parameter a across ±4% around equilibrium at fixed ENCUT to eliminate Pulay stress.",
            "Fit E(V) to the 3rd-order Birch–Murnaghan equation of state to extract equilibrium lattice constant a₀ and bulk modulus B₀."
          ],
          physicsHtml: `
            <p>For periodic crystals, evaluating $E(V)$ across a grid of fixed volumes (<code>IBRION = -1</code>, <code>NSW = 0</code>) avoids Pulay stress errors that occur when the plane-wave basis size jumps discontinuously during cell relaxation. Fitting the curve to the 3rd-order Birch–Murnaghan equation of state yields $V_0$, bulk modulus $B_0$, and its pressure derivative $B_0'$:</p>
            <div class="vtut-eq" data-tex="\\begin{aligned} E(V) = E_0 + \\frac{9 V_0 B_0}{16} \\Bigg\\{ &\\left[\\left(\\frac{V_0}{V}\\right)^{\\frac{2}{3}} - 1\\right]^3 B_0' \\\\ &+ \\left[\\left(\\frac{V_0}{V}\\right)^{\\frac{2}{3}} - 1\\right]^2 \\left[6 - 4\\left(\\frac{V_0}{V}\\right)^{\\frac{2}{3}}\\right] \\Bigg\\} \\end{aligned}"></div>
            <p>Always test both <strong>basis convergence</strong> (<code>ENCUT = 250 → 500 eV</code>) and <strong>Brillouin-zone sampling</strong> ($4\\times 4\\times 4 \\rightarrow 11\\times 11\\times 11$ $\\Gamma$-centered) before extracting elastic or thermodynamic observables.</p>
          `,
          files: {
            INCAR: `# Ch.3 Part 1 — Bulk Diamond Si Static SCF / EOS Point
SYSTEM = Si_bulk_EOS
PREC   = Accurate
ENCUT  = 400       # ≥ 1.3 * ENMAX(Si=245 eV) for Pulay-free EOS
EDIFF  = 1E-7
ISMEAR = 0         # Gaussian smearing (or -5 for >=4 k-points)
SIGMA  = 0.05
IBRION = -1
NSW    = 0
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `Diamond Si primitive FCC cell (sweep scale factor a = 5.25 .. 5.65 A)
5.468
 0.0  0.5  0.5
 0.5  0.0  0.5
 0.5  0.5  0.0
Si
2
Direct
 0.00  0.00  0.00
 0.25  0.25  0.25`,
            KPOINTS: `Gamma-centered k-mesh for FCC Si
0
Gamma
 9  9  9
 0  0  0`,
            POTCAR: `cat "$VASP_PP_PATH/Si/POTCAR" > POTCAR`,
            runScript: `# Automated lattice-constant sweep for Birch-Murnaghan EOS
rm -f eos_summary.dat
for a in 5.25 5.30 5.35 5.40 5.45 5.50 5.55 5.60 5.65; do
  mkdir -p vol_$a && cp INCAR KPOINTS POTCAR vol_$a/
  sed "2s/.*/$a/" POSCAR > vol_$a/POSCAR
  (cd vol_$a && mpirun -np 4 vasp_std > vasp.out)
  E=$(awk '/F=/{e=$5} END{print e}' vol_$a/OSZICAR)
  V=$(awk '/volume of cell/{v=$5} END{print v}' vol_$a/OUTCAR)
  echo "$a  $V  $E" >> eos_summary.dat
done
cat eos_summary.dat`
          },
          steps: [
            "Run an `ENCUT` convergence loop (`250, 300, 350, 400, 450, 500` eV) and confirm total energy differences converge within `< 1 meV/atom` by `350–400 eV`.",
            "Run the volume sweep loop (`a = 5.25 .. 5.65` Å) and load the `(V, E)` points into **VaspAn → Conv. & EOS** to fit the Birch–Murnaghan curve automatically.",
            "Compare your fitted PBE equilibrium constant ($a_0 \\approx 5.468\\,\\text{Å}$, $B_0 \\approx 89\\,\\text{GPa}$) against experimental diamond Si ($5.431\\,\\text{Å}$, $98\\,\\text{GPa}$)."
          ],
          benchmarks: [
            { label: "PBE Equilibrium lattice a₀", value: "5.468 Å", note: "Experiment: 5.431 Å (+0.7% typical PBE underbinding)" },
            { label: "PBE Bulk modulus B₀", value: "88.9 GPa", note: "Experiment: 97.8 GPa (PBEsol gives ~94 GPa)" },
            { label: "Minimum safe ENCUT for EOS", value: "≥ 350–400 eV", note: "Suppresses Pulay stress jumps across volumes" }
          ],
          pitfalls: [
            "Using `ISIF = 3` at the default `ENCUT = ENMAX (245 eV)` introduces significant Pulay stress—always raise `ENCUT ≥ 1.3 × ENMAX` or verify with an explicit $E(V)$ curve.",
            "Using an even Monkhorst–Pack grid without `Gamma` centering misses the $\\Gamma$ point in FCC/hexagonal lattices and degrades convergence."
          ],
          vaspanBridge: { preset: "static_scf", targetPane: "input" }
        },
        {
          id: "ch3-part2",
          partNum: 2,
          title: "Part 2: More Silicon — Tetrahedron DOS & Band Structure",
          shortTitle: "2. Si DOS & Band Structure",
          difficulty: "Beginner",
          estTime: "25 min",
          vaspReq: "VASP 6.x · vasp_std · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/bulk/part2/",
          materials: ["Si", "Silicon", "Semiconductor"],
          tags: ["ISMEAR", "ICHARG", "LORBIT", "NEDOS", "LCHARG", "EDIFF"],
          objectives: [
            "Compute a sharp, publication-grade electronic Density of States (DOS) and orbital PDOS using Blöchl's tetrahedron method (`ISMEAR = -5`, `NEDOS = 3001`, `LORBIT = 11`).",
            "Run a two-step band-structure workflow: (1) static SCF saving `CHGCAR` (`LCHARG = .TRUE.`), then (2) non-self-consistent band run (`ICHARG = 11`) along the FCC high-symmetry path $L\\text{–}\\Gamma\\text{–}X\\text{–}U,K\\text{–}\\Gamma$.",
            "Identify the indirect PBE band gap of silicon ($\\Gamma \\rightarrow 0.85\\,\\Gamma\\text{–}X$, $E_g \\approx 0.61\\,\\text{eV}$) and understand the DFT band-gap underestimation."
          ],
          physicsHtml: `
            <p>Electronic band structures $\\varepsilon_{n\\mathbf{k}}$ are evaluated non-self-consistently at fixed ground-state potential $V_{\\text{eff}}[\\rho_0]$ (<code>ICHARG = 11</code>) because a 1D k-path cannot properly integrate the 3D Brillouin-zone charge density:</p>
            <div class="vtut-eq" data-tex="g(E) = \\frac{1}{\\Omega_{\\text{BZ}}} \\sum_n \\int_{\\text{BZ}} \\delta\\!\\left(E - \\varepsilon_{n\\mathbf{k}}\\right) d^3k, \\qquad E_g^{\\text{ind}} = \\min_{\\mathbf{k}}\\varepsilon_{\\text{CB}}(\\mathbf{k}) - \\max_{\\mathbf{k}}\\varepsilon_{\\text{VB}}(\\mathbf{k})"></div>
            <p>For the DOS step, Blöchl's tetrahedron integration (<code>ISMEAR = -5</code>) yields exact Van Hove singularities without artificial Gaussian smearing tails. For the 1D band path (<code>Line-mode</code> in <code>KPOINTS</code>), switch back to <code>ISMEAR = 0</code> because 1D line paths have no 3D tetrahedra!</p>
          `,
          files: {
            INCAR: `# Ch.3 Part 2 — Step 2: Band Structure (Non-SCF from Step 1 CHGCAR)
# (For Step 1 SCF/DOS: set ICHARG=2, ISMEAR=-5, LCHARG=.TRUE., NEDOS=3001 on 11x11x11 Gamma mesh)
SYSTEM = Si_bands_ICHARG11
PREC   = Accurate
ENCUT  = 400
EDIFF  = 1E-7
ICHARG = 11        # Fixed charge density from SCF CHGCAR
ISMEAR = 0         # Required for 1D Line-mode k-path
SIGMA  = 0.05
LORBIT = 11        # Write s, px, py, pz orbital projections to PROCAR
NEDOS  = 3001
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `Diamond Si at PBE equilibrium a0 = 5.468 A
5.468
 0.0  0.5  0.5
 0.5  0.0  0.5
 0.5  0.5  0.0
Si
2
Direct
 0.00  0.00  0.00
 0.25  0.25  0.25`,
            KPOINTS: `FCC High-Symmetry Path: L - Gamma - X - U,K - Gamma
40
Line-mode
Reciprocal
 0.5000  0.5000  0.5000  ! L
 0.0000  0.0000  0.0000  ! Gamma

 0.0000  0.0000  0.0000  ! Gamma
 0.5000  0.0000  0.5000  ! X

 0.5000  0.0000  0.5000  ! X
 0.6250  0.2500  0.6250  ! U

 0.3750  0.3750  0.7500  ! K
 0.0000  0.0000  0.0000  ! Gamma`,
            POTCAR: `cat "$VASP_PP_PATH/Si/POTCAR" > POTCAR`,
            runScript: `# Step 1: SCF + Dense Tetrahedron DOS (11x11x11 Gamma)
mkdir -p scf && cp POSCAR POTCAR scf/
cat > scf/INCAR << 'EOF'
SYSTEM = Si_SCF_DOS
PREC = Accurate; ENCUT = 400; EDIFF = 1E-7
ISMEAR = -5; NEDOS = 3001; LORBIT = 11
LCHARG = .TRUE.; LWAVE = .FALSE.
EOF
printf "Gamma\\n0\\nGamma\\n11 11 11\\n0 0 0\\n" > scf/KPOINTS
(cd scf && mpirun -np 4 vasp_std)

# Step 2: Band Structure along Line-mode KPOINTS
mkdir -p bands && cp scf/CHGCAR POSCAR POTCAR INCAR KPOINTS bands/
(cd bands && mpirun -np 4 vasp_std)

# Plot interactively with py4vasp
python3 -c "import py4vasp; c=py4vasp.Calculation.from_path('bands'); print(c.band.read())"`
          },
          steps: [
            "Run Step 1 (`scf/`) on an $11\\times 11\\times 11$ $\\Gamma$-centered mesh with `ISMEAR = -5`, `NEDOS = 3001`, and `LCHARG = .TRUE.` to produce a converged `CHGCAR` and sharp `DOSCAR`.",
            "Copy `scf/CHGCAR` into `bands/`, use the `Line-mode` `KPOINTS` file and `ICHARG = 11`, `ISMEAR = 0`, `LORBIT = 11`, and run `vasp_std`.",
            "Locate the VBM at $\\Gamma$ and CBM at $\\sim 85\\%$ along $\\Gamma\\text{–}X$: confirm the PBE indirect gap ($\\sim 0.61\\,\\text{eV}$) and direct $\\Gamma\\text{–}\\Gamma$ gap ($\\sim 2.56\\,\\text{eV}$), and notice how PBE underestimates the experimental $1.12\\,\\text{eV}$ gap (resolved by HSE06/GW in Chapters 9 & 11)."
          ],
          benchmarks: [
            { label: "PBE Indirect band gap (Γ → Δ)", value: "0.61 eV", note: "Experiment: 1.12 eV (DFT derivative discontinuity)" },
            { label: "PBE Direct gap at Γ", value: "2.56 eV", note: "Experiment: 3.40 eV" },
            { label: "Valence band width", value: "~11.9 eV", note: "Bottom s-band at Γ to triply degenerate p-VBM at Γ" }
          ],
          pitfalls: [
            "Keeping `ISMEAR = -5` in the `Line-mode` band-structure step crashes VASP—always switch to `ISMEAR = 0` for 1D k-paths.",
            "Changing `ENCUT` or `PREC` between Step 1 (`scf`) and Step 2 (`bands`) alters the FFT grid (`NGXF/Y/Z`) and invalidates the copied `CHGCAR`.",
            "Note that `ICHARG = 11` does NOT work for hybrid functionals (`LHFCALC = .TRUE.`)—Chapter 9 shows the zero-weight k-point method required for HSE06 bands."
          ],
          vaspanBridge: { preset: "band_str", targetPane: "input" }
        },
        {
          id: "ch3-part3",
          partNum: 3,
          title: "Part 3: Spin-Polarized Bulk Systems (Ferromagnetic FCC Ni / BCC Fe)",
          shortTitle: "3. Spin-Polarized Ni & Fe",
          difficulty: "Beginner",
          estTime: "20 min",
          vaspReq: "VASP 6.x · vasp_std · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/bulk/part3/",
          materials: ["Ni", "Fe", "Nickel", "Iron", "Ferromagnet"],
          tags: ["ISPIN", "MAGMOM", "ISMEAR", "SIGMA", "LORBIT", "LMAXMIX", "NEDOS"],
          objectives: [
            "Run spin-polarized metallic DFT (`ISPIN = 2`, `MAGMOM`, Methfessel–Paxton `ISMEAR = 1`) for ferromagnetic FCC Ni and BCC Fe.",
            "Quantify exchange splitting between majority ($\\uparrow$) and minority ($\\downarrow$) $3d$ bands in spin-resolved DOS.",
            "Verify convergence of local magnetic moments with respect to k-point density (metals require dense meshes, e.g. $13\\times 13\\times 13$)."
          ],
          physicsHtml: `
            <p>In itinerant $3d$ transition-metal ferromagnets (Fe, Co, Ni), intra-atomic exchange favors parallel spin alignment whenever the Stoner criterion $I\\,g(E_F) > 1$ is satisfied. The magnetization density $m(\\mathbf{r}) = \\rho_\\uparrow(\\mathbf{r}) - \\rho_\\downarrow(\\mathbf{r})$ shifts spin-up and spin-down $d$-bands apart by the Stoner splitting $\\Delta_{\\text{ex}} = I\\,m$:</p>
            <div class="vtut-eq" data-tex="m_{\\text{tot}} = \\int_{-\\infty}^{E_F} \\!\\left[ g_\\uparrow(E) - g_\\downarrow(E) \\right] dE, \\qquad I\\,g_0(E_F) > 1"></div>
            <p>Because metals possess a sharp Fermi surface, first-order Methfessel–Paxton smearing (<code>ISMEAR = 1</code>, <code>SIGMA = 0.1–0.2 eV</code>) accelerates k-point convergence during relaxations, while a final static run with <code>ISMEAR = -5</code> gives the cleanest spin-resolved DOS.</p>
          `,
          files: {
            INCAR: `# Ch.3 Part 3 — Ferromagnetic FCC Nickel (Collinear Spin-Polarized)
SYSTEM = FCC_Ni_FM
PREC   = Accurate
ENCUT  = 400
EDIFF  = 1E-7
ISPIN  = 2         # Enable spin-up / spin-down channels
MAGMOM = 2.0       # Generous initial moment (converges to ~0.62 uB)
ISMEAR = 1         # Methfessel-Paxton order 1 for metals
SIGMA  = 0.10      # Keep |T*S| < 1 meV/atom
LORBIT = 11        # Print site-projected spin moments & spin PDOS
LMAXMIX = 4        # Recommended for 3d transition metals
NEDOS  = 3001
LWAVE  = .FALSE.
LCHARG = .TRUE.`,
            POSCAR: `FCC Nickel primitive cell (a = 3.52 A)
3.52
 0.0  0.5  0.5
 0.5  0.0  0.5
 0.5  0.5  0.0
Ni
1
Direct
 0.0  0.0  0.0`,
            KPOINTS: `Dense Gamma-centered k-mesh for metallic Fermi surface
0
Gamma
 13  13  13
  0   0   0`,
            POTCAR: `cat "$VASP_PP_PATH/Ni/POTCAR" > POTCAR`,
            runScript: `mpirun -np 4 vasp_std

# Extract total magnetic moment (uB/atom) & check electronic entropy T*S
grep "mag=" OSZICAR | tail -n 1
grep -A 5 "magnetization (x)" OUTCAR
grep "EENTRO" OUTCAR | tail -n 1`
          },
          steps: [
            "Run FCC Ni first with `ISPIN = 1` (non-magnetic) and then with `ISPIN = 2`, `MAGMOM = 2.0` — verify that the ferromagnetic state is lower in energy by $\\sim 50\\text{–}60\\,\\text{meV/atom}$.",
            "Inspect the spin-resolved DOS (`DOSCAR` or `py4vasp`): notice that majority-spin $3d$ states lie completely below $E_F$, while minority-spin $3d$ states cross $E_F$, yielding $m \\approx 0.62\\,\\mu_B/\\text{atom}$.",
            "Check `EENTRO` in `OUTCAR` to ensure $|T\\cdot S| < 1\\,\\text{meV/atom}$, then repeat on BCC Fe ($a = 2.83\\,\\text{Å}$) to confirm $m_{\\text{Fe}} \\approx 2.20\\,\\mu_B/\\text{atom}$."
          ],
          benchmarks: [
            { label: "FCC Ni magnetic moment (PBE)", value: "0.62 µB/atom", note: "Experiment: 0.61 µB/atom (excellent PBE match)" },
            { label: "BCC Fe magnetic moment (PBE)", value: "2.20 µB/atom", note: "Experiment: 2.22 µB/atom" },
            { label: "FCC Ni FM stabilization ΔE", value: "−55 meV/atom", note: "Relative to non-magnetic ISPIN=1" }
          ],
          pitfalls: [
            "Initializing `MAGMOM = 0.0` traps SCF at the unstable non-magnetic stationary point—always seed `MAGMOM` larger than the expected moment (e.g. `2.0–3.0 µB`).",
            "Using `ISMEAR = 1` with large `SIGMA ≥ 0.4` eV washes out sharp $3d$ peaks near $E_F$ and underestimates magnetization."
          ],
          vaspanBridge: { preset: "static_scf", targetPane: "input" }
        },
        {
          id: "ch3-part4",
          partNum: 4,
          title: "Part 4: Van der Waals Forces (Layered Graphite: PBE vs D3 vs vdW-DF)",
          shortTitle: "4. van der Waals (Graphite)",
          difficulty: "Beginner",
          estTime: "25 min",
          vaspReq: "VASP 6.x · vasp_std · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/bulk/part4/",
          materials: ["Graphite", "C", "Carbon", "2D Layered"],
          tags: ["IVDW", "LUSE_VDW", "AGGAC", "GGA", "PARAM1", "PARAM2", "ISIF", "ENCUT"],
          objectives: [
            "Understand why semi-local PBE fails to capture long-range London dispersion ($-C_6/R^6$) between weakly bound layers.",
            "Compare interlayer lattice constant $c$ and binding energy $E_b$ of AB-stacked graphite across plain PBE, Grimme DFT-D3 (`IVDW = 11` / `12`), and non-local `optB86b-vdW` (`LUSE_VDW = .TRUE.`).",
            "Establish reliable dispersion settings transferable to all 2D van der Waals heterostructures and molecular crystals."
          ],
          physicsHtml: `
            <p>Standard semi-local functionals (PBE) depend only on local density $\\rho(\\mathbf{r})$ and its gradient $\\nabla\\rho(\\mathbf{r})$, missing nonlocal dipole–dipole fluctuations that govern interlayer cohesion in graphite, TMDs, and molecular crystals. Two widely used families restore dispersion:</p>
            <div class="vtut-eq" data-tex="E_{\\text{DFT-D3}} = E_{\\text{KS-DFT}} - \\sum_{A<B}\\sum_{n=6,8} s_n \\frac{C_n^{AB}}{R_{AB}^n} f_{\\text{damp}}^{(n)}(R_{AB}), \\qquad E_c^{\\text{nl}}[\\rho] = \\frac{1}{2}\\iint \\rho(\\mathbf{r})\\,\\phi(\\mathbf{r},\\mathbf{r}')\\,\\rho(\\mathbf{r}')\\,d^3r\\,d^3r'"></div>
            <p><strong>Grimme DFT-D3(BJ)</strong> (<code>IVDW = 12</code>) adds a fast pairwise dispersion correction with Becke–Johnson damping at negligible CPU cost, whereas <strong>non-local vdW-DF</strong> functionals (e.g. <code>optB86b-vdW</code> via <code>LUSE_VDW = .TRUE.</code>, <code>AGGAC = 0.0</code>, <code>GGA = MK</code>) evaluate the full density–density correlation kernel self-consistently.</p>
          `,
          files: {
            INCAR: `# Ch.3 Part 4 — AB-Stacked Graphite with Grimme DFT-D3(BJ)
# (To test non-local optB86b-vdW instead: remove IVDW and set GGA=MK, LUSE_VDW=.TRUE., AGGAC=0.0, PARAM1=0.1234, PARAM2=1.0)
SYSTEM = Graphite_AB_PBE_D3BJ
PREC   = Accurate
ENCUT  = 520       # High cutoff required for accurate carbon stress tensor
EDIFF  = 1E-7
ISMEAR = 0
SIGMA  = 0.05
IVDW   = 12        # Grimme DFT-D3 with Becke-Johnson damping (11 = zero-damping)
IBRION = 2
ISIF   = 3         # Relax both in-plane a and interlayer c
NSW    = 60
EDIFFG = -0.005
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `AB-stacked Hexagonal Graphite (4 atoms/cell)
1.0
  2.4612   0.0000   0.0000
 -1.2306   2.1315   0.0000
  0.0000   0.0000   6.7080
C
4
Direct
 0.000000  0.000000  0.250000
 0.000000  0.000000  0.750000
 0.333333  0.666667  0.250000
 0.666667  0.333333  0.750000`,
            KPOINTS: `Gamma-centered hexagonal mesh (includes exact K point)
0
Gamma
 12  12  4
  0   0  0`,
            POTCAR: `cat "$VASP_PP_PATH/C/POTCAR" > POTCAR`,
            runScript: `# Compare plain PBE (IVDW=0) vs DFT-D3(zero) (IVDW=11) vs DFT-D3(BJ) (IVDW=12)
for iv in 0 11 12; do
  mkdir -p d3_$iv && cp POSCAR KPOINTS POTCAR d3_$iv/
  sed "s/IVDW   = 12/IVDW   = $iv/" INCAR > d3_$iv/INCAR
  (cd d3_$iv && mpirun -np 4 vasp_std > vasp.out)
  c_len=$(awk 'NR==5{print $3}' d3_$iv/CONTCAR)
  E=$(awk '/F=/{e=$5} END{print e}' d3_$iv/OSZICAR)
  echo "IVDW=$iv  c=$c_len A (d_int=$(echo "$c_len/2" | bc -l | cut -c1-5) A)  E=$E eV"
done`
          },
          steps: [
            "Run AB graphite with `IVDW = 0` (plain PBE) and notice the severe interlayer overexpansion ($c \\approx 8.3\\text{–}8.8\\,\\text{Å}$, $d_{\\text{int}} > 4.1\\,\\text{Å}$) and near-zero interlayer binding.",
            "Repeat with `IVDW = 12` (DFT-D3(BJ)) and `optB86b-vdW`: confirm $d_{\\text{int}} = c/2$ snaps right to the experimental $3.35\\,\\text{Å}$ within $\\sim 0.03\\,\\text{Å}$.",
            "Compute the interlayer binding energy $E_b = E(\\text{graphene, } L_z=20\\,\\text{Å}) - E(\\text{graphite})/2$ per atom ($\\approx 50\\text{–}65\\,\\text{meV/atom}$)."
          ],
          benchmarks: [
            { label: "Plain PBE (IVDW=0) interlayer d", value: "> 4.1 Å", note: "Qualitative failure (Experiment: 3.35 Å)" },
            { label: "PBE + DFT-D3(BJ) (IVDW=12)", value: "d ≈ 3.37 Å · Eb ≈ 52 meV/at", note: "Fast, accurate baseline for layered 2D materials" },
            { label: "optB86b-vdW (LUSE_VDW=.TRUE.)", value: "d ≈ 3.31 Å · Eb ≈ 65 meV/at", note: "Self-consistent non-local vdW correlation" }
          ],
          pitfalls: [
            "Forgetting `AGGAC = 0.0` when enabling `LUSE_VDW = .TRUE.` double-counts correlation energy and drastically overbinds layers.",
            "Using `Monkhorst-Pack` instead of `Gamma` centering on hexagonal graphite misses the Dirac cone at the $K$ point—always use `Gamma` with $N_a = N_b$ divisible by 3 or 6."
          ],
          vaspanBridge: { preset: "relax_cell", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "Why should a Birch–Murnaghan E(V) curve be evaluated at ENCUT ≥ 1.3 × max(ENMAX) with fixed volumes?",
          options: [
            "To enable spin polarization automatically",
            "To suppress Pulay stress discontinuities caused by changing plane-wave basis counts",
            "Because VASP refuses to run with ENCUT < 400 eV",
            "To disable Brillouin-zone symmetry"
          ],
          answer: 1,
          explain: "Higher ENCUT and fixed-volume sweeps eliminate Pulay stress errors that arise from finite plane-wave basis incompleteness."
        },
        {
          q: "Which ISMEAR setting is recommended for a 1D Line-mode band structure calculation (ICHARG = 11)?",
          options: ["ISMEAR = -5", "ISMEAR = 0 (with small SIGMA)", "ISMEAR = 5", "ISMEAR = -10"],
          answer: 1,
          explain: "ISMEAR = -5 (tetrahedron method) crashes on 1D Line-mode k-paths; use ISMEAR = 0 with small SIGMA for band plots and ISMEAR = -5 for dense 3D DOS meshes."
        },
        {
          q: "When configuring non-local optB86b-vdW in VASP (LUSE_VDW = .TRUE.), which tag prevents double-counting semi-local correlation?",
          options: ["IVDW = 12", "AGGAC = 0.0", "ISIF = 2", "LASPH = .FALSE."],
          answer: 1,
          explain: "Non-local vdW-DF functionals replace the GGA correlation part, so AGGAC must be set to 0.0."
        }
      ]
    },

    // ========================================================================
    // TRACK B — INTERMEDIATE: MAGNETISM, MD, MLFF, SURFACES & TRANSITION STATES
    // ========================================================================
    {
      id: "ch4",
      number: 4,
      track: "intermediate",
      trackLabel: "Track B · Intermediate",
      title: "Magnetism",
      shortTitle: "Magnetism",
      icon: "🧲",
      summary: "Collinear spin states, fixed-spin-moment NUPDOWN curves, site-projected moments, and FM vs AFM exchange coupling J.",
      officialUrl: "https://vasp.at/tutorials/latest/magnetism/",
      lessons: [
        {
          id: "ch4-part1",
          partNum: 1,
          title: "Part 1: Spin-Polarized Calculations & Constrained Moments (HCP Co)",
          shortTitle: "1. Collinear Spin & NUPDOWN",
          difficulty: "Intermediate",
          estTime: "25 min",
          vaspReq: "VASP 6.x · vasp_std · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/magnetism/part1/",
          materials: ["Co", "Cobalt", "HCP Co", "Magnet"],
          tags: ["ISPIN", "MAGMOM", "NUPDOWN", "LORBIT", "LMAXMIX", "ISMEAR", "SIGMA"],
          objectives: [
            "Configure collinear spin-polarized DFT (`ISPIN = 2`, `MAGMOM`, `LORBIT = 11`) for HCP Cobalt (2 atoms/cell).",
            "Map the fixed-spin-moment energy landscape $E(M)$ by scanning `NUPDOWN` from $0$ to $5\\,\\mu_B$ per cell.",
            "Distinguish between total cell magnetization (`OSZICAR` `mag=`) and PAW sphere-projected local moments (`OUTCAR` `magnetization (x)`)."
          ],
          physicsHtml: `
            <p>Mapping total energy as a function of total spin moment $M = N_\\uparrow - N_\\downarrow$ using <code>NUPDOWN</code> applies separate spin-up and spin-down Fermi levels ($E_F^\\uparrow \\neq E_F^\\downarrow$) to map out metastable high-spin / low-spin states and magnetic stiffness:</p>
            <div class="vtut-eq" data-tex="E(M) = E_0 + \\frac{1}{2\\chi_s}(M - M_{\\text{eq}})^2 + \\cdots, \\qquad \\Delta \\mu_s = E_F^\\uparrow - E_F^\\downarrow = 2\\mu_B B_{\\text{eff}}"></div>
            <p>In HCP Co, the unconstrained minimum sits near $M_{\\text{eq}} \\approx 3.20\\,\\mu_B/\\text{cell}$ ($1.60\\,\\mu_B/\\text{atom}$). Notice that the sum of PAW sphere moments (<code>LORBIT = 11</code>) differs slightly from the exact total cell moment because delocalized $4s/4p$ interstitial electrons carry a small negative polarization ($\\sim -0.05\\,\\mu_B$).</p>
          `,
          files: {
            INCAR: `# Ch.4 Part 1 — HCP Cobalt Collinear Magnetism & Fixed-Spin-Moment
SYSTEM = HCP_Co_spin
PREC   = Accurate
ENCUT  = 400
EDIFF  = 1E-7
ISPIN  = 2
MAGMOM = 2*2.5     # 2 Co atoms in HCP primitive cell
# NUPDOWN = 3.2    # Uncomment to scan fixed total spin moment M = N_up - N_dn
ISMEAR = 1
SIGMA  = 0.10
LORBIT = 11        # Site-projected s, p, d moments in OUTCAR
LMAXMIX = 4
LWAVE  = .FALSE.
LCHARG = .TRUE.`,
            POSCAR: `HCP Cobalt primitive cell (2 atoms)
1.0
  2.5071   0.0000   0.0000
 -1.2535   2.1712   0.0000
  0.0000   0.0000   4.0695
Co
2
Direct
 0.333333  0.666667  0.250000
 0.666667  0.333333  0.750000`,
            KPOINTS: `Gamma-centered hexagonal mesh for HCP Co
0
Gamma
 13  13  7
  0   0  0`,
            POTCAR: `cat "$VASP_PP_PATH/Co/POTCAR" > POTCAR`,
            runScript: `# Scan Fixed-Spin-Moment curve E(M) with NUPDOWN
rm -f fsm_co.dat
for M in 0.0 1.0 2.0 3.0 3.2 3.5 4.0 4.5; do
  mkdir -p m_$M && cp POSCAR KPOINTS POTCAR m_$M/
  sed "s/# NUPDOWN = 3.2/NUPDOWN = $M/" INCAR > m_$M/INCAR
  (cd m_$M && mpirun -np 4 vasp_std > vasp.out)
  E=$(awk '/F=/{e=$5} END{print e}' m_$M/OSZICAR)
  echo "$M  $E" >> fsm_co.dat
done
cat fsm_co.dat`
          },
          steps: [
            "Run unconstrained HCP Co (`NUPDOWN` commented out) and compare the total cell moment (`OSZICAR` `mag ≈ 3.20 µB`) against the sum of site moments in `OUTCAR` (`~1.62 µB` per Co atom).",
            "Uncomment `NUPDOWN` and run the fixed-spin-moment sweep (`M = 0.0 .. 4.5 µB`): plot $E(M)$ to observe the deep ferromagnetic double-well minimum around $1.6\\,\\mu_B/\\text{atom}$.",
            "Verify that at $M = 0$, the non-magnetic state sits $\\sim 0.21\\,\\text{eV/atom}$ higher in energy."
          ],
          benchmarks: [
            { label: "HCP Co magnetic moment (PBE)", value: "1.60 µB/atom", note: "Experiment: 1.72 µB (including ~0.13 µB orbital moment)" },
            { label: "FM energy gain vs M = 0", value: "~−0.21 eV/atom", note: "Strong itinerant ferromagnetism" },
            { label: "Interstitial sp polarization", value: "~−0.05 µB/atom", note: "Explains small difference between total & PAW-sphere moment" }
          ],
          pitfalls: [
            "Setting `NUPDOWN` to a positive value while keeping `ISPIN = 1` has no effect—`ISPIN = 2` must be active.",
            "Using too coarse a k-mesh on hexagonal metals produces noisy $E(M)$ curves; keep $k_a \\cdot a \\ge 30\\,\\text{Å}$."
          ],
          vaspanBridge: { preset: "static_scf", targetPane: "input" }
        },
        {
          id: "ch4-part2",
          partNum: 2,
          title: "Part 2: Comparing Collinear Magnetic Structures (FM vs AFM in NiO & J)",
          shortTitle: "2. FM vs AFM & Exchange J (NiO)",
          difficulty: "Intermediate",
          estTime: "30 min",
          vaspReq: "VASP 6.x · vasp_std · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/magnetism/part2/",
          materials: ["NiO", "Nickel Oxide", "Antiferromagnet", "TMO"],
          tags: ["ISPIN", "MAGMOM", "LDAU", "LDAUTYPE", "LDAUL", "LDAUU", "LDAUJ", "LMAXMIX", "LASPH"],
          objectives: [
            "Build a magnetic supercell of rocksalt NiO capable of hosting both Ferromagnetic (FM) and Type-II Antiferromagnetic (AFM-II along [111]) spin orders.",
            "Compare total energies of FM vs AFM-II under strictly identical cell geometry, ENCUT, k-mesh, and Dudarev DFT+U (`LDAUTYPE = 2`).",
            "Map $\\Delta E = E_{\\text{FM}} - E_{\\text{AFM}}$ onto the classical Heisenberg model to extract the next-nearest-neighbor superexchange coupling $J_2$ and estimate Néel temperature $T_N$."
          ],
          physicsHtml: `
            <p>Rocksalt NiO is a canonical Type-II antiferromagnet: ferromagnetic $(111)$ sheets of $\\text{Ni}^{2+}$ ($3d^8, S=1$) stack antiferromagnetically along $[111]$ via $180^\\circ$ Ni–O–Ni superexchange. Mapping the DFT+U total energy difference onto the Heisenberg Hamiltonian $H = -\\sum_{\\langle i,j\\rangle} J_{ij} \\mathbf{S}_i \\cdot \\mathbf{S}_j$ gives:</p>
            <div class="vtut-eq" data-tex="E_{\\text{FM}} - E_{\\text{AFM-II}} = -12 J_2 S^2 \\;\\text{(per 2 Ni atoms)}, \\qquad T_N^{\\text{MF}} = \\frac{2 z_2 |J_2| S(S+1)}{3 k_B}"></div>
            <p>Crucially, to compute accurate $\\Delta E$ values on the meV scale, <strong>both FM and AFM calculations must use the exact same supercell, k-point grid, ENCUT, and Hubbard U</strong> so systematic discretization errors cancel cleanly.</p>
          `,
          files: {
            INCAR: `# Ch.4 Part 2 — NiO AFM-II vs FM Energy Comparison (DFT+U Dudarev)
# Switch MAGMOM to "2.0 2.0 0.0 0.0" for FM, or "2.0 -2.0 0.0 0.0" for AFM-II!
SYSTEM = NiO_AFM2_PBEU
PREC   = Accurate
ENCUT  = 520
EDIFF  = 1E-7
ISMEAR = -5        # Insulating oxide -> tetrahedron method
ISPIN  = 2
MAGMOM = 2.0 -2.0 0.0 0.0  # AFM-II: Ni1(+2), Ni2(-2), O1(0), O2(0)
LORBIT = 11
LMAXMIX = 4
LASPH  = .TRUE.    # Non-spherical PAW gradients (essential for DFT+U)
LDAU     = .TRUE.
LDAUTYPE = 2       # Dudarev rotationally invariant U_eff = U - J
LDAUL    = 2 -1    # Apply U to Ni d-orbitals (l=2), off on O (-1)
LDAUU    = 6.0 0.0 # U = 6.0 eV on Ni 3d
LDAUJ    = 1.0 0.0 # J = 1.0 eV -> U_eff = 5.0 eV
AMIX     = 0.2
BMIX     = 0.0001
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `Rhombohedral NiO magnetic cell (2 Ni + 2 O for AFM-II along [111])
4.170
 1.0  0.5  0.5
 0.5  1.0  0.5
 0.5  0.5  1.0
Ni O
2 2
Direct
 0.00  0.00  0.00
 0.50  0.50  0.50
 0.25  0.25  0.25
 0.75  0.75  0.75`,
            KPOINTS: `Identical Gamma-centered mesh for both FM and AFM-II
0
Gamma
 7  7  7
 0  0  0`,
            POTCAR: `cat "$VASP_PP_PATH/Ni/POTCAR" "$VASP_PP_PATH/O/POTCAR" > POTCAR`,
            runScript: `# Run AFM-II and FM in identical supercells and extract J2
mkdir -p afm2 fm
cp POSCAR KPOINTS POTCAR INCAR afm2/
cp POSCAR KPOINTS POTCAR fm/
sed 's/MAGMOM = 2.0 -2.0 0.0 0.0/MAGMOM = 2.0 2.0 0.0 0.0/; s/AFM2/FM/' INCAR > fm/INCAR

(cd afm2 && mpirun -np 4 vasp_std > vasp.out)
(cd fm   && mpirun -np 4 vasp_std > vasp.out)

E_AFM=$(awk '/F=/{e=$5} END{print e}' afm2/OSZICAR)
E_FM=$(awk '/F=/{e=$5} END{print e}' fm/OSZICAR)
python3 -c "de = ($E_FM) - ($E_AFM); print(f'E_FM - E_AFM = {de*1000:.2f} meV / 2 Ni  ->  J2 = {-de*1000/12:.2f} meV (S=1)')"
grep -A 6 "magnetization (x)" afm2/OUTCAR`
          },
          steps: [
            "Run `afm2/` (`MAGMOM = 2.0 -2.0 0.0 0.0`) and `fm/` (`MAGMOM = 2.0 2.0 0.0 0.0`) using the identical 4-atom rhombohedral cell, `KPOINTS`, and `LDAU` parameters.",
            "Confirm in `afm2/OUTCAR` that Ni1 and Ni2 converge to equal and opposite moments ($\\pm 1.68\\,\\mu_B$) and total cell moment is `0.000 µB`.",
            "Check that $E_{\\text{FM}} - E_{\\text{AFM-II}} \\approx +210\\text{–}240\\,\\text{meV}$ per 2 Ni atoms ($+105\\text{–}120\\,\\text{meV/Ni}$), confirming AFM-II as the insulating ground state ($E_g \\approx 3.1\\,\\text{eV}$ with $U_{\\text{eff}}=5\\,\\text{eV}$, vs. nearly metallic in plain PBE)."
          ],
          benchmarks: [
            { label: "Ni local magnetic moment", value: "±1.68 µB", note: "Experiment: 1.64–1.90 µB" },
            { label: "E(FM) − E(AFM-II) per Ni", value: "+110 meV/Ni", note: "Strong 180° superexchange J₂ ≈ −18 meV" },
            { label: "NiO Band gap ($U_{\\text{eff}} = 5\\,\\text{eV}$)", value: "~3.1 eV", note: "Plain PBE severely underestimates (~0.4 eV)" }
          ],
          pitfalls: [
            "Computing FM in a 2-atom primitive cell and AFM in a 4-atom supercell introduces k-mesh mismatch errors—always run BOTH spin orders in the identical magnetic supercell.",
            "Forgetting `LASPH = .TRUE.` or `LMAXMIX = 4` causes sluggish SCF convergence and inaccurate relative magnetic energies in DFT+U.",
            "Verify final site moments in `OUTCAR` after convergence! Occasionally a weakly seeded AFM state flips back into FM during SCF."
          ],
          vaspanBridge: { preset: "dft_u", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "When computing the energy difference ΔE = E(FM) − E(AFM) to extract Heisenberg exchange J, what is the golden rule?",
          options: [
            "Use the smallest primitive cell for FM and a supercell for AFM to save CPU time",
            "Use the exact same supercell, ENCUT, k-mesh, and DFT+U settings for both spin configurations",
            "Disable spin polarization (ISPIN = 1) for the AFM run",
            "Use different POTCAR variants for spin-up and spin-down atoms"
          ],
          answer: 1,
          explain: "Identical supercells, basis cutoffs, k-meshes, and functionals guarantee clean cancellation of systematic discretization errors on the meV scale."
        },
        {
          q: "In Dudarev's DFT+U (`LDAUTYPE = 2`), which quantity controls the on-site Coulomb correction?",
          options: ["Only `LDAUU`", "Only `LDAUJ`", "The effective difference $U_{\\text{eff}} = \\text{LDAUU} - \\text{LDAUJ}$", "The product $\\text{LDAUU} \\times \\text{LDAUJ}$"],
          answer: 2,
          explain: "Dudarev's rotationally invariant DFT+U formulation depends solely on $U_{\\text{eff}} = U - J$."
        },
        {
          q: "What does setting `NUPDOWN = 2.0` enforce during a spin-polarized VASP calculation?",
          options: [
            "Fixes the total spin excess $(N_\\uparrow - N_\\downarrow) = 2.0$ electrons in the simulation cell",
            "Forces every single atom to have $2.0\\,\\mu_B$",
            "Enables non-collinear SOC along the $z$-axis",
            "Limits the calculation to 2 SCF steps"
          ],
          answer: 0,
          explain: "`NUPDOWN` constrains the global spin moment $N_\\uparrow - N_\\downarrow$ of the cell, allowing fixed-spin-moment energy curves $E(M)$."
        }
      ]
    },

    {
      id: "ch5",
      number: 5,
      track: "intermediate",
      trackLabel: "Track B · Intermediate",
      title: "Molecular Dynamics",
      shortTitle: "Molecular Dynamics",
      icon: "🔥",
      summary: "Ab initio MD of melting silicon, on-the-fly MLFF active learning, and biased Sₙ2 free-energy simulations with ICONST.",
      officialUrl: "https://vasp.at/tutorials/latest/md/",
      lessons: [
        {
          id: "ch5-part1",
          partNum: 1,
          title: "Part 1: Melting Silicon (NVT/NPT AIMD, Thermostats & RDF)",
          shortTitle: "1. Melting Silicon (AIMD)",
          difficulty: "Intermediate",
          estTime: "30 min",
          vaspReq: "VASP 6.x · vasp_gam · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/md/part1/",
          materials: ["Si", "Liquid Silicon", "AIMD"],
          tags: ["IBRION", "MDALGO", "TEBEG", "TEEND", "POTIM", "NSW", "SMASS", "ISYM", "LREAL", "ALGO"],
          objectives: [
            "Set up stable Born–Oppenheimer ab initio molecular dynamics (`IBRION = 0`, `ISYM = 0`, `POTIM = 2.0` fs, `ALGO = VeryFast`).",
            "Choose between Nosé–Hoover (`MDALGO = 2`, `SMASS = 0`) and Langevin (`MDALGO = 3`, `LANGEVIN_GAMMA`) thermostats for NVT/NPT heating ramps.",
            "Diagnose the crystalline-to-liquid melting transition of Si from `OSZICAR` temperature/energy jumps, MSD slope, and radial distribution function $g(r)$."
          ],
          physicsHtml: `
            <p>In Born–Oppenheimer AIMD, nuclei evolve classically under Newton's equations using quantum-mechanical Hellmann–Feynman forces recomputed at each time step $\\Delta t = \\text{POTIM}$:</p>
            <div class="vtut-eq" data-tex="M_I \\ddot{\\mathbf{R}}_I(t) = -\\nabla_{\\mathbf{R}_I} E_{\\text{DFT}}[\\{\\mathbf{R}(t)\\}], \\qquad g(r) = \\frac{V}{4\\pi r^2 N^2}\\left\\langle \\sum_{i \\neq j} \\delta(r - r_{ij}) \\right\\rangle"></div>
            <p>When heating diamond silicon above $T_m \\approx 1687\\,\\text{K}$, tetrahedral 4-fold covalent coordination collapses into a denser, metallic ~6-fold coordinated liquid—clearly visible as the disappearance of the second crystalline peak in $g(r)$ and a sharp uptick in mean-square displacement $\\text{MSD}(t) = 6 D t$.</p>
          `,
          files: {
            INCAR: `# Ch.5 Part 1 — Melting Silicon NVT Heating Ramp (AIMD)
SYSTEM = Si_melting_NVT
PREC   = Normal
ENCUT  = 300
ALGO   = VeryFast  # Fast RMM-DIIS electronic solver for MD
LREAL  = Auto      # Real-space PAW projection speeds up supercells
EDIFF  = 1E-5
NELMIN = 4         # Avoid premature SCF exit during small MD steps
ISMEAR = 0
SIGMA  = 0.05
ISYM   = 0         # Mandatory for molecular dynamics!
IBRION = 0         # Enable ab initio molecular dynamics
MDALGO = 2         # Nosé-Hoover NVT thermostat (3 = Langevin)
SMASS  = 0.0       # Auto thermostat mass (~40-step oscillation period)
TEBEG  = 1500      # Starting temperature (K)
TEEND  = 2500      # Linear heating ramp to melt Si
POTIM  = 2.0       # 2.0 fs time step (safe for heavy Si; use <=1.0 fs for H)
NSW    = 1000      # 2.0 ps total trajectory
NBLOCK = 1
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `Cubic Diamond Silicon 8-atom conventional cell (expand 2x2x2 = 64 atoms in VaspAn for production!)
5.468
 1.0  0.0  0.0
 0.0  1.0  0.0
 0.0  0.0  1.0
Si
8
Direct
 0.00  0.00  0.00
 0.00  0.50  0.50
 0.50  0.00  0.50
 0.50  0.50  0.00
 0.25  0.25  0.25
 0.25  0.75  0.75
 0.75  0.25  0.75
 0.75  0.75  0.25`,
            KPOINTS: `Gamma-point sampling (use 2x2x2 supercell = 64 atoms for liquid Si)
0
Gamma
 1  1  1
 0  0  0`,
            POTCAR: `cat "$VASP_PP_PATH/Si/POTCAR" > POTCAR`,
            runScript: `# Build 2x2x2 64-atom supercell (or click Supercell 2x2x2 in VaspAn!) and run vasp_gam
mpirun -np 16 vasp_gam

# Monitor live Temperature (T=), Total Energy (E=), and Potential Energy (F=)
grep "T=" OSZICAR | tail -n 15

# Analyze trajectory, pair correlation g(r) & MSD with py4vasp
python3 -c "import py4vasp; c=py4vasp.Calculation.from_path('.'); print(c.energy.read('temperature')[-5:])"`
          },
          steps: [
            "Open this lesson in **VaspAn Studio**, expand the 8-atom cubic cell to a `2×2×2` (64-atom) supercell under **Cell → Supercell**, and export the pack for production melting MD.",
            "Monitor `OSZICAR`: verify temperature tracks smoothly from `1500 K` to `2500 K` and look for the latent-heat jump in potential energy `F=` when the crystal melts.",
            "Load `XDATCAR` into **VaspAn → AIMD** (or use `py4vasp`) to animate the trajectory and inspect the loss of long-range crystalline peaks in $g(r)$ and linear diffusive growth of $\\text{MSD}(t)$."
          ],
          benchmarks: [
            { label: "Experimental Si melting point", value: "1687 K", note: "Finite supercells superheat (~2000–2200 K) without a solid-liquid interface" },
            { label: "Liquid Si 1st RDF peak", value: "~2.45 Å", note: "Coordination jumps from 4 (crystal) → ~6 (metallic liquid)" },
            { label: "Conserved energy drift check", value: "< 1 meV/(atom·ps)", note: "Validates POTIM and EDIFF accuracy" }
          ],
          pitfalls: [
            "Forgetting `ISYM = 0` during AIMD causes VASP to symmetrize forces along initial crystal axes, freezing atomic motion or crashing.",
            "Using `POTIM = 2.0` fs on systems containing light H atoms explodes kinetic energy within 50 steps—reduce `POTIM` to `0.5–1.0` fs whenever H is present.",
            "Setting `ISMEAR = -5` in a $\\Gamma$-only AIMD run crashes immediately—always use `ISMEAR = 0`."
          ],
          vaspanBridge: { preset: "aimd_nvt", targetPane: "input" }
        },
        {
          id: "ch5-part2",
          partNum: 2,
          title: "Part 2: Machine Learning Force Fields (On-the-Fly AIMD)",
          shortTitle: "2. On-the-Fly MLFF AIMD",
          difficulty: "Intermediate",
          estTime: "25 min",
          vaspReq: "VASP 6.4+ · vasp_gam / vasp_std · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/md/part2/",
          materials: ["Si", "MLFF", "AIMD"],
          tags: ["ML_LMLFF", "ML_MODE", "IBRION", "MDALGO", "TEBEG", "TEEND", "POTIM", "NSW", "ML_MB"],
          objectives: [
            "Activate VASP 6.4+'s built-in on-the-fly Machine-Learned Force Field (`ML_LMLFF = .TRUE.`, `ML_MODE = train`) during an AIMD trajectory.",
            "Understand Bayesian linear-regression uncertainty estimation that decides automatically whether each step uses the fast ML surrogate or triggers a first-principles DFT step.",
            "Read `ML_LOGFILE` (`STATUS`, `BEEF`, `ERR`, `THETA`) and manage the output database (`ML_ABN` -> `ML_AB`, `ML_FFN` -> `ML_FF`)."
          ],
          physicsHtml: `
            <p>VASP's on-the-fly MLFF decomposes total potential energy into local atomic environments described by 2-body radial and 3-body angular SOAP descriptors $\\mathbf{X}_i$ and fits forces, energies, and stresses via Bayesian Linear Regression (BLR):</p>
            <div class="vtut-eq" data-tex="E_{\\text{ML}} = \\sum_{i=1}^N U(\\mathbf{X}_i) = \\sum_{i=1}^N \\sum_{B=1}^{N_B} w_B K(\\mathbf{X}_i, \\mathbf{X}_B), \\qquad \\sigma_F^{\\text{Bayes}}(\\mathbf{R}) > \\tau_{\\text{thresh}} \\;\\Rightarrow\\; \\text{Run DFT}"></div>
            <p>Whenever the predicted Bayesian force error (<code>BEEF</code>) stays below the adaptive threshold <code>CTIFOR</code>, VASP skips DFT completely—accelerating 100 ps–1 ns AIMD simulations by <strong>$50\\times\\text{–}300\\times$</strong> while retaining near-DFT accuracy ($< 50\\,\\text{meV/Å}$).</p>
          `,
          files: {
            INCAR: `# Ch.5 Part 2 — On-the-Fly Machine-Learned Force Field Training (VASP 6.4+)
SYSTEM = Si_MLFF_on_the_fly
PREC   = Accurate
ENCUT  = 350
ALGO   = Fast
LREAL  = Auto
EDIFF  = 1E-5
ISMEAR = 0
SIGMA  = 0.05
ISYM   = 0

# --- Molecular Dynamics (NPT Langevin heating) ---
IBRION = 0
MDALGO = 3         # Langevin thermostat (supports NPT with ISIF=3)
ISIF   = 3         # Constant-pressure NPT cell fluctuations
LANGEVIN_GAMMA   = 5.0
LANGEVIN_GAMMA_L = 5.0
PMASS  = 500
TEBEG  = 300
TEEND  = 1800
POTIM  = 2.0
NSW    = 5000      # 10 ps on-the-fly training!

# --- Built-In MLFF Active Learning ---
ML_LMLFF = .TRUE.  # Activate VASP Machine-Learned Force Field
ML_MODE  = train   # On-the-fly active learning (writes ML_ABN, ML_FFN, ML_LOGFILE)
ML_MB    = 2000    # Max local reference configurations per species
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `Cubic Diamond Silicon 8-atom cell (use 2x2x2 = 64 atoms for training)
5.468
 1.0  0.0  0.0
 0.0  1.0  0.0
 0.0  0.0  1.0
Si
8
Direct
 0.00  0.00  0.00
 0.00  0.50  0.50
 0.50  0.00  0.50
 0.50  0.50  0.00
 0.25  0.25  0.25
 0.25  0.75  0.75
 0.75  0.25  0.75
 0.75  0.75  0.25`,
            KPOINTS: `Gamma-point mesh (2x2x2 on 64-atom supercell for higher accuracy)
0
Gamma
 2  2  2
 0  0  0`,
            POTCAR: `cat "$VASP_PP_PATH/Si/POTCAR" > POTCAR`,
            runScript: `# Launch on-the-fly MLFF training
mpirun -np 16 vasp_std

# Monitor Bayesian Force Error (BEEF), training RMSE (ERR), and DFT call ratio!
grep "^BEEF" ML_LOGFILE | tail -n 15
grep "^ERR"  ML_LOGFILE | tail -n 10
echo "DFT steps performed:" $(grep -c "^STDAB" ML_LOGFILE)

# Prepare trained files for Chapter 6 refit or production ML_MODE=run:
cp ML_ABN ML_AB
cp ML_FFN ML_FF`
          },
          steps: [
            "Launch the 5,000-step heating ramp with `ML_LMLFF = .TRUE.` and `ML_MODE = train`. Early steps invoke DFT frequently, then Bayesian error drops rapidly and > 95% of subsequent steps run purely on the MLFF.",
            "Inspect `ML_LOGFILE`: track `BEEF` (Bayesian force error vs. threshold `CTIFOR`) and `ERR` (in-sample RMSE on energies in eV/atom, forces in eV/Å, and stresses in kbar).",
            "Once training finishes, copy `ML_ABN` $\\rightarrow$ `ML_AB` (for hyperparameter refitting in Chapter 6) and `ML_FFN` $\\rightarrow$ `ML_FF` (for ultra-fast production runs with `ML_MODE = run`)."
          ],
          benchmarks: [
            { label: "DFT calls in 5,000 MD steps", value: "~150–350 (3–7%)", note: "15×–30× speedup even during training" },
            { label: "Production ML_MODE=run speedup", value: "> 1,000× vs AIMD", note: "Enables nanosecond trajectories of 500+ atoms" },
            { label: "Typical Si training force RMSE", value: "35–60 meV/Å", note: "Energy RMSE ~1–3 meV/atom" }
          ],
          pitfalls: [
            "Forgetting to rename `ML_ABN` $\\rightarrow$ `ML_AB` (or `ML_FFN` $\\rightarrow$ `ML_FF`) before restarting causes VASP to start from scratch instead of continuing training!",
            "Training solely at 300 K and then running production MLFF at 1800 K extrapolates into unseen liquid environments—always include a heating ramp covering all target phases."
          ],
          vaspanBridge: { preset: "aimd_nvt", targetPane: "input" }
        },
        {
          id: "ch5-part3",
          partNum: 3,
          title: "Part 3: Substitution Reaction CH₃Cl + Cl⁻ (Sₙ2 Biased MD & ICONST)",
          shortTitle: "3. Sₙ2 Biased MD (ICONST)",
          difficulty: "Intermediate",
          estTime: "30 min",
          vaspReq: "VASP 6.x · vasp_gam · ICONST · PENALTYPOT",
          officialUrl: "https://vasp.at/tutorials/latest/md/part3/",
          materials: ["CH3Cl", "Chloromethane", "SN2", "Catalysis"],
          tags: ["IBRION", "MDALGO", "NELECT", "ICONST", "PENALTYPOT", "POTIM", "TEBEG", "ISYM"],
          objectives: [
            "Model the classic bimolecular nucleophilic substitution ($\\text{S}_\\text{N}2$) reaction $\\text{Cl}^- + \\text{CH}_3\\text{Cl} \\rightarrow [\\text{Cl}\\cdots\\text{CH}_3\\cdots\\text{Cl}]^- \\rightarrow \\text{ClCH}_3 + \\text{Cl}^-$ with an extra electron (`NELECT`).",
            "Define a combined collective reaction coordinate $\\xi = d(\\text{C–Cl}_1) - d(\\text{C–Cl}_2)$ inside the `ICONST` file.",
            "Drive rare barrier crossings via slow-growth / metadynamics / umbrella sampling (`PENALTYPOT`) and integrate the free-energy profile $\\Delta A(\\xi)$."
          ],
          physicsHtml: `
            <p>Chemical reactions with activation barriers $\\Delta A^\\ddagger \\gg k_B T$ rarely occur spontaneously on picosecond AIMD timescales. Defining a collective variable $\\xi(\\mathbf{R}) = r(\\text{C–Cl}_1) - r(\\text{C–Cl}_2)$ in <code>ICONST</code> enables biased sampling (umbrella sampling, metadynamics, or slow-growth thermodynamic integration) to reconstruct the Helmholtz free-energy surface:</p>
            <div class="vtut-eq" data-tex="\\xi = r_{1} - r_{2}, \\qquad \\Delta A(\\xi) = -\\int_{\\xi_0}^{\\xi} \\left\\langle \\frac{\\partial H}{\\partial \\xi} \\right\\rangle_{\\xi'} d\\xi' = -\\int_{\\xi_0}^{\\xi} \\langle \\lambda \\rangle_{\\xi'}\\,d\\xi'"></div>
            <p>Because the attacking nucleophile is $\\text{Cl}^-$, the total cell carries charge $-1e$, set explicitly via <code>NELECT = N_neutral + 1</code> (for C=4, 3×H=3, 2×Cl=14 $\\Rightarrow N_0 = 21$, so <code>NELECT = 22</code>).</p>
          `,
          files: {
            INCAR: `# Ch.5 Part 3 — SN2 Reaction (Cl- + CH3Cl) Slow-Growth Biased MD
SYSTEM = SN2_CH3Cl_Cl_minus
PREC   = Normal
ENCUT  = 400
ALGO   = VeryFast
EDIFF  = 1E-5
ISMEAR = 0
SIGMA  = 0.05
ISYM   = 0
NELECT = 22        # Neutral (4 + 3*1 + 2*7 = 21) + 1 extra electron (Cl-)

# --- Biased NVT MD (Slow-Growth via ICONST + INCREM) ---
IBRION = 0
MDALGO = 2         # Nosé-Hoover thermostat
SMASS  = 0.0
TEBEG  = 300
TEEND  = 300
POTIM  = 0.5       # 0.5 fs mandatory because C-H bonds are present!
NSW    = 4000      # 2.0 ps reaction traversal
INCREM = 0.001     # Increment of collective variable xi per MD step (A/step)
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `Cl- + CH3Cl complex in 14 A cubic box
1.0
 14.0  0.0  0.0
  0.0 14.0  0.0
  0.0  0.0 14.0
C H Cl
1 3 2
Cartesian
 7.000  7.000  7.000
 7.000  8.030  7.360
 7.892  6.485  7.360
 6.108  6.485  7.360
 7.000  7.000  5.210
 7.000  7.000 10.200`,
            KPOINTS: `Gamma-point only for isolated reacting complex
0
Gamma
 1  1  1
 0  0  0`,
            POTCAR: `cat "$VASP_PP_PATH/C/POTCAR" "$VASP_PP_PATH/H/POTCAR" "$VASP_PP_PATH/Cl/POTCAR" > POTCAR`,
            extraFiles: {
              ICONST: `# Collective variable xi = r(C1-Cl5) - r(C1-Cl6) (1-based POSCAR indices)
R 1 5 7
R 1 6 7
S 1 -1 0`,
              PENALTYPOT: `# Optional harmonic umbrella window (used when ICONST status = 4)
# type  width  height  position
# 1     0.05   2.0     0.0`
            },
            runScript: `# Ensure ICONST is present in working directory alongside INCAR/POSCAR/KPOINTS/POTCAR
mpirun -np 8 vasp_gam

# Extract constraint force (cc) & reaction coordinate (cv) from REPORT
grep "b_m" REPORT | head -n 10
grep "cc " REPORT | awk '{print NR, $2, $3}' > sn2_work.dat`
          },
          steps: [
            "Verify the 1-based atom indices in `POSCAR`: atom `1` is Carbon, atoms `2–4` are Hydrogens, atom `5` is bound $\\text{Cl}_1$, and atom `6` is attacking $\\text{Cl}_2^-$.",
            "Place the `ICONST` file in the run folder (`R 1 5 7`, `R 1 6 7`, `S 1 -1 0` defines $\\xi = r_{15} - r_{16}$ as a constrained coordinate incremented by `INCREM = 0.001` Å/step).",
            "Run slow-growth MD and watch the classic Walden umbrella inversion of the three H atoms as $\\xi$ passes through the symmetric trigonal-bipyramidal transition state ($\\xi = 0$, $d_{\\text{C-Cl}} \\approx 2.34\\,\\text{Å}$)."
          ],
          benchmarks: [
            { label: "Symmetric TS bond length d(C–Cl)", value: "~2.34 Å", note: "Both C–Cl bonds equal at ξ = 0 with planar CH₃" },
            { label: "Gas-phase central barrier ΔA‡", value: "~0.40–0.55 eV", note: "Relative to ion-dipole complex (well-known PBE underestimation vs CCSD(T))" },
            { label: "Safe time step with C–H bonds", value: "POTIM = 0.5 fs", note: "Resolves ~3000 cm⁻¹ C–H stretching cleanly" }
          ],
          pitfalls: [
            "Wrong atom numbering in `ICONST` constrains a C–H bond instead of C–Cl—always verify 1-based indices directly against `POSCAR`.",
            "Too large `INCREM` (> 0.005 Å/step) drives the reaction non-adiabatically and introduces hysteresis between forward and reverse free-energy integration."
          ],
          vaspanBridge: { preset: "aimd_nvt", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "Which INCAR tag MUST be set to 0 in every ab initio Molecular Dynamics (IBRION = 0) calculation?",
          options: ["ISPIN = 0", "ISYM = 0", "NSW = 0", "POTIM = 0"],
          answer: 1,
          explain: "Setting ISYM = 0 disables crystal symmetry constraints on forces and velocities during MD trajectories."
        },
        {
          q: "After running on-the-fly MLFF training (ML_MODE = train), which file must be copied to ML_AB before refitting hyperparameters?",
          options: ["ML_LOGFILE", "ML_ABN", "XDATCAR", "OSZICAR"],
          answer: 1,
          explain: "VASP writes the updated training structures to ML_ABN (new) and reads ML_AB on subsequent refit/continue runs."
        },
        {
          q: "What time step (POTIM) is safest for AIMD simulations containing hydrogen atoms (e.g. H₂O or CH₃Cl)?",
          options: ["5.0 fs", "3.0 fs", "0.5–1.0 fs", "0.01 fs"],
          answer: 2,
          explain: "Fast O–H / C–H stretches (~10 fs period) require POTIM ≤ 0.5–1.0 fs to maintain energy conservation."
        }
      ]
    },

    {
      id: "ch6",
      number: 6,
      track: "intermediate",
      trackLabel: "Track B · Intermediate",
      title: "Machine-Learned Force Fields",
      shortTitle: "MLFF Tuning",
      icon: "🤖",
      summary: "Refitting ML_AB databases, tuning radial/angular descriptors (ML_RCUT1/2, ML_SION1/2, ML_W1), and cross-validation error analysis.",
      officialUrl: "https://vasp.at/tutorials/latest/mlff/",
      lessons: [
        {
          id: "ch6-part1",
          partNum: 1,
          title: "Part 1: Error Analysis & Hyperparameter Optimization of MLFF",
          shortTitle: "1. MLFF Refit & Error Analysis",
          difficulty: "Intermediate",
          estTime: "25 min",
          vaspReq: "VASP 6.4+ · ML_AB · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/mlff/part1/",
          materials: ["Si", "MLFF", "Force Field"],
          tags: ["ML_LMLFF", "ML_MODE", "ML_RCUT1", "ML_RCUT2", "ML_SION1", "ML_SION2", "ML_W1", "ML_MB"],
          objectives: [
            "Separate fast descriptor refitting (`ML_MODE = refit`) from production inference (`ML_MODE = run`) using a previously collected `ML_AB` dataset.",
            "Systematically tune radial (`ML_RCUT1`, `ML_SION1`) and angular (`ML_RCUT2`, `ML_SION2`, `ML_W1`) SOAP descriptors to minimize validation energy, force, and stress RMSE.",
            "Perform true out-of-sample cross-validation against independent DFT test snapshots rather than relying solely on in-sample training errors."
          ],
          physicsHtml: `
            <p>Once an <code>ML_AB</code> training set has been gathered (Chapter 5 Part 2), you can re-optimize the descriptor basis and regression weights in seconds—without running a single additional DFT step—using <code>ML_MODE = refit</code>. The similarity kernel blends 2-body radial and 3-body angular descriptors controlled by weight $w_1 = \\text{ML\\_W1}$:</p>
            <div class="vtut-eq" data-tex="K(\\mathbf{X}_i, \\mathbf{X}_B) = \\left[ w_1\\, \\hat{\\mathbf{p}}_i^{(2)} \\cdot \\hat{\\mathbf{p}}_B^{(2)} + (1 - w_1)\\, \\hat{\\mathbf{p}}_i^{(3)} \\cdot \\hat{\\mathbf{p}}_B^{(3)} \\right]^{\\zeta}, \\qquad \\text{RMSE}_F = \\sqrt{\\frac{1}{3N_{\\text{test}}}\\sum_{k,\\alpha} \\left(F_{k\\alpha}^{\\text{ML}} - F_{k\\alpha}^{\\text{DFT}}\\right)^2}"></div>
            <p>In covalent semiconductors and molecular liquids, lowering <code>ML_W1</code> (putting more weight on 3-body angular triplets) and sharpening <code>ML_SION2</code> ($\\sim 0.3\\text{–}0.5\\,\\text{Å}$) often cuts validation force RMSE by $20\\%\\text{–}40\\%$.</p>
          `,
          files: {
            INCAR: `# Ch.6 Part 1 — Fast MLFF Hyperparameter Refit (Zero DFT calls!)
# Requires ML_AB from Ch.5 Part 2 in working directory -> outputs fast ML_FFN!
SYSTEM = Si_MLFF_refit_tune
ML_LMLFF = .TRUE.
ML_MODE  = refit   # Generates ultra-fast ML_FFN (or refitbayesian to retain BEEF)

# --- Tunable 2-Body Radial & 3-Body Angular SOAP Descriptors ---
ML_RCUT1 = 8.0     # Radial cutoff (A): sweep 6.0, 8.0, 10.0
ML_RCUT2 = 5.0     # Angular cutoff (A): sweep 4.0, 5.0, 6.0
ML_SION1 = 0.5     # Radial Gaussian broadening (A)
ML_SION2 = 0.4     # Angular Gaussian broadening (A)
ML_W1    = 0.1     # Radial weight (angular weight w2 = 1 - ML_W1 = 0.9)
ML_MB    = 2500

# --- Minimal MD stub (NSW=0 executes refit only) ---
IBRION = 0
NSW    = 0`,
            POSCAR: `Cubic Diamond Silicon 8-atom reference cell (matches ML_AB species)
5.468
 1.0  0.0  0.0
 0.0  1.0  0.0
 0.0  0.0  1.0
Si
8
Direct
 0.00  0.00  0.00
 0.00  0.50  0.50
 0.50  0.00  0.50
 0.50  0.50  0.00
 0.25  0.25  0.25
 0.25  0.75  0.75
 0.75  0.25  0.75
 0.75  0.75  0.25`,
            KPOINTS: `Dummy k-mesh (unused during pure ML_MODE=refit / ML_MODE=run)
0
Gamma
 1  1  1
 0  0  0`,
            POTCAR: `cat "$VASP_PP_PATH/Si/POTCAR" > POTCAR`,
            runScript: `# 1) Grid search over angular broadening ML_SION2 using existing ML_AB
for s2 in 0.3 0.4 0.5 0.7; do
  mkdir -p refit_$s2 && cp ML_AB POSCAR KPOINTS POTCAR refit_$s2/
  sed "s/ML_SION2 = 0.4/ML_SION2 = $s2/" INCAR > refit_$s2/INCAR
  (cd refit_$s2 && mpirun -np 4 vasp_std > vasp.out)
  echo -n "ML_SION2=$s2 -> "
  grep "^ERR" refit_$s2/ML_LOGFILE | tail -n 1
done

# 2) Deploy best force field into production fast MD (ML_MODE = run)
# cp refit_0.4/ML_FFN prod_md/ML_FF
# Set ML_LMLFF=.TRUE., ML_MODE=run, IBRION=0, NSW=100000 in prod_md/INCAR`
          },
          steps: [
            "Copy your trained `ML_AB` file from Chapter 5 into a refit folder and run `ML_MODE = refit` across a grid of `ML_RCUT2` (`4.0, 5.0, 6.0` Å) and `ML_SION2` (`0.3, 0.4, 0.5, 0.7` Å).",
            "Hold out 20–50 independent DFT snapshots (`test_set/`) and evaluate true out-of-sample force RMSE (eV/Å), energy RMSE (meV/atom), and stress RMSE (kbar) using `ML_MODE = run` (`NSW = 0` single-point evaluation on each test POSCAR).",
            "Select the hyperparameters that minimize **validation** RMSE (not just training RMSE, to avoid overfitting), copy the resulting `ML_FFN` $\\rightarrow$ `ML_FF`, and run nanosecond production MD with `ML_MODE = run`."
          ],
          benchmarks: [
            { label: "Target validation energy RMSE", value: "< 2–5 meV/atom", note: "Chemical accuracy for phase transitions & thermal properties" },
            { label: "Target validation force RMSE", value: "< 40–80 meV/Å", note: "Sufficient for accurate phonons, diffusion & melting" },
            { label: "Refit runtime (500 configs)", value: "10–60 s", note: "Zero DFT calls needed during hyperparameter sweeps" }
          ],
          pitfalls: [
            "Note that `ML_MODE = refit` optimizes a fast-execution force field (`ML_FFN`) that drops Bayesian error bars—if you still want live uncertainty estimates during MD, use `ML_MODE = refitbayesian`.",
            "Comparing `ML_FF` predictions against DFT energies computed with a DIFFERENT `ENCUT` or `POTCAR` shifts the energy reference offset—keep validation DFT settings 100% identical to training!"
          ],
          vaspanBridge: { preset: "aimd_nvt", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "What is the key advantage of running ML_MODE = refit on an existing ML_AB database?",
          options: [
            "It doubles the number of DFT SCF steps",
            "It re-optimizes descriptor hyperparameters (ML_RCUT, ML_SION, ML_W1) in seconds with zero new DFT calls and produces a fast ML_FFN",
            "It replaces POTCAR with an empirical Lennard-Jones potential",
            "It automatically computes GW quasiparticle band gaps"
          ],
          answer: 1,
          explain: "ML_MODE = refit re-trains solely from the stored DFT energies, forces, and stresses in ML_AB, enabling rapid hyperparameter optimization."
        },
        {
          q: "In VASP MLFF, what does lowering ML_W1 (e.g. from 0.5 to 0.1) emphasize?",
          options: [
            "Long-range electrostatic Ewald sums",
            "3-body angular descriptors (w2 = 1 − ML_W1 = 0.9), improving directional covalent bonding accuracy",
            "Core-hole XAS excitations",
            "Spin-orbit coupling strength"
          ],
          answer: 1,
          explain: "Since $w_1 + w_2 = 1$, smaller `ML_W1` puts greater weight on 3-body angular features."
        }
      ]
    },

    {
      id: "ch7",
      number: 7,
      track: "intermediate",
      trackLabel: "Track B · Intermediate",
      title: "Surfaces",
      shortTitle: "Surfaces & STM",
      icon: "🧱",
      summary: "Metal slabs, Selective dynamics, surface energy γ, work function Φ (LOCPOT), CO adsorption & dipole corrections, and Tersoff–Hamann STM.",
      officialUrl: "https://vasp.at/tutorials/latest/surface/",
      lessons: [
        {
          id: "ch7-part1",
          partNum: 1,
          title: "Part 1: A Nickel Surface — Slabs, Surface Energy γ & Work Function Φ",
          shortTitle: "1. Ni(111) Slab & Work Function",
          difficulty: "Intermediate",
          estTime: "30 min",
          vaspReq: "VASP 6.x · vasp_std · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/surface/part1/",
          materials: ["Ni(111)", "Ni(100)", "Nickel surface", "Slab"],
          tags: ["LVHAR", "ISIF", "IBRION", "ISPIN", "ISMEAR", "SIGMA", "EDIFFG", "LDIPOL", "IDIPOL"],
          objectives: [
            "Construct a 5-layer Ni(111) periodic slab with ≥ 15 Å vacuum and apply `Selective dynamics` to fix bottom bulk-like layers (`F F F`) while relaxing top surface layers (`T T T`).",
            "Compute converged surface energy $\\gamma$ and check layer-thickness + vacuum convergence.",
            "Extract the planar-averaged electrostatic potential from `LOCPOT` (`LVHAR = .TRUE.`) to compute the surface work function $\\Phi = V_{\\text{vac}} - E_F$."
          ],
          physicsHtml: `
            <p>A crystalline surface is modeled as a finite-thickness periodic slab separated from its periodic images by a vacuum region ($L_{\\text{vac}} \\ge 15\\,\\text{Å}$). Two fundamental surface observables are the <strong>surface formation energy</strong> $\\gamma$ and the <strong>work function</strong> $\\Phi$:</p>
            <div class="vtut-eq" data-tex="\\gamma = \\frac{E_{\\text{slab}}(N) - N\\,E_{\\text{bulk}}}{2A}, \\qquad \\Phi = \\bar{V}_{\\text{vac}}(z) - E_F"></div>
            <p>Always set <code>LVHAR = .TRUE.</code> (ionic + Hartree potential, excluding $V_{xc}$) rather than <code>LVTOT = .TRUE.</code> so the vacuum plateau $\\bar{V}_{\\text{vac}}(z)$ converges quickly to a flat horizontal line—and NEVER use <code>ISIF = 3</code> on a slab!</p>
          `,
          files: {
            INCAR: `# Ch.7 Part 1 — 5-Layer Ni(111) Slab Relaxation & Work Function (LOCPOT)
SYSTEM = Ni111_5L_slab
PREC   = Accurate
ENCUT  = 400
EDIFF  = 1E-6
ISPIN  = 2
MAGMOM = 5*1.5
ISMEAR = 1         # Methfessel-Paxton for metallic slab
SIGMA  = 0.10
IBRION = 2         # Relax top layers respecting Selective dynamics
ISIF   = 2         # Keep lateral lattice & vacuum box strictly fixed!
NSW    = 80
EDIFFG = -0.01
LVHAR  = .TRUE.    # Write Hartree + ionic LOCPOT for work function Phi
LDIPOL = .TRUE.    # Remove spurious dipole field across vacuum
IDIPOL = 3
LORBIT = 11
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `Ni(111) 1x1 5-layer slab (15 A vacuum; bottom 2 layers fixed)
1.0
  2.4890   0.0000   0.0000
 -1.2445   2.1555   0.0000
  0.0000   0.0000  23.1280
Ni
5
Selective dynamics
Direct
 0.000000  0.000000  0.150000   F F F
 0.333333  0.666667  0.237870   F F F
 0.666667  0.333333  0.325740   T T T
 0.000000  0.000000  0.413610   T T T
 0.333333  0.666667  0.501480   T T T`,
            KPOINTS: `Gamma-centered 2D surface mesh (kz = 1 always!)
0
Gamma
 11  11  1
  0   0  0`,
            POTCAR: `cat "$VASP_PP_PATH/Ni/POTCAR" > POTCAR`,
            runScript: `mpirun -np 8 vasp_std

# Extract Fermi level E_F and inspect LOCPOT in VaspAn -> Potential & Polar.
grep "E-fermi" OUTCAR | tail -n 1

# Quick py4vasp planar potential plot
python3 -c "import py4vasp; c=py4vasp.Calculation.from_path('.'); print(c.potential.read())"`
          },
          steps: [
            "Open this Ni(111) slab in **VaspAn Studio** to inspect the 5 ABCAB atomic layers, 15 Å vacuum, and `Selective dynamics` (`F F F` bottom 2 layers, `T T T` top 3 layers).",
            "Relax with `ISIF = 2` and inspect surface interlayer contraction $\\Delta d_{12}$ (~−1.2% inward relaxation on the top layer) and enhanced surface magnetic moment (~$0.68\\,\\mu_B$ vs bulk $0.62\\,\\mu_B$).",
            "Load `LOCPOT` into **VaspAn → Potential & Polar.** to measure the flat vacuum level $\\bar{V}_{\\text{vac}}$ and verify the Ni(111) work function $\\Phi = \\bar{V}_{\\text{vac}} - E_F \\approx 5.10\\,\\text{eV}$."
          ],
          benchmarks: [
            { label: "Ni(111) surface energy γ (PBE)", value: "1.92–2.01 J/m²", note: "Ni(100) is higher (~2.20 J/m²) because (111) is close-packed" },
            { label: "Ni(111) work function Φ", value: "~5.10 eV", note: "Experiment: 5.35 eV (Ni(100) ≈ 4.95 eV)" },
            { label: "Top-layer magnetic moment", value: "~0.68 µB", note: "Reduced coordination narrows surface 3d bandwidth" }
          ],
          pitfalls: [
            "Running `ISIF = 3` on a slab shrinks or blows up the vacuum direction—ALWAYS use `ISIF = 2` for slabs and 2D materials!",
            "Using `LVTOT = .TRUE.` instead of `LVHAR = .TRUE.` includes slowly decaying $V_{xc}$ in `LOCPOT`, making the vacuum plateau noisy.",
            "Remember to use `k_z = 1` in `KPOINTS` (zero dispersion normal to vacuum)."
          ],
          vaspanBridge: { preset: "relax_ions", targetPane: "input" }
        },
        {
          id: "ch7-part2",
          partNum: 2,
          title: "Part 2: CO Adsorbed on Ni(111) (Adsorption Energy, Dipole & Back-Donation)",
          shortTitle: "2. CO on Ni(111) Adsorption",
          difficulty: "Intermediate",
          estTime: "30 min",
          vaspReq: "VASP 6.x · vasp_std · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/surface/part2/",
          materials: ["CO/Ni(111)", "Ni", "CO", "Catalysis"],
          tags: ["LDIPOL", "IDIPOL", "DIPOL", "IBRION", "ISIF", "EDIFFG", "ISPIN", "LORBIT", "IVDW"],
          objectives: [
            "Place a vertical CO molecule (C-down) on top, bridge, fcc-hollow, and hcp-hollow sites of a $p(2\\times 2)$ Ni(111) slab (0.25 ML coverage).",
            "Calculate adsorption energy $E_{\\text{ads}} = E_{\\text{slab+CO}} - E_{\\text{slab}} - E_{\\text{CO}}$ cleanly with dipole correction (`LDIPOL = .TRUE.`, `IDIPOL = 3`).",
            "Interpret the Blyholder mechanism (CO $5\\sigma$ donation to Ni + Ni $3d \\rightarrow$ CO $2\\pi^*$ back-donation) and the famous DFT 'CO/metal site puzzle'."
          ],
          physicsHtml: `
            <p>The chemisorption stability of an adsorbate on a clean catalyst surface is defined by the adsorption energy (negative values denote exothermic binding):</p>
            <div class="vtut-eq" data-tex="E_{\\text{ads}} = E_{\\text{slab+CO}} - E_{\\text{slab}} - E_{\\text{CO(gas)}}, \\qquad \\Delta\\rho(\\mathbf{r}) = \\rho_{\\text{slab+CO}} - \\rho_{\\text{slab}} - \\rho_{\\text{CO}}"></div>
            <p>Because CO is adsorbed on only <em>one</em> face of the slab, the asymmetric surface dipole creates an artificial electric field across the vacuum unless canceled by <code>LDIPOL = .TRUE.</code> and <code>IDIPOL = 3</code>. According to the Blyholder model, metal $d \\rightarrow \\text{CO}\\,2\\pi^*$ back-donation strengthens the Ni–C bond while elongating and red-shifting the internal C–O bond.</p>
          `,
          files: {
            INCAR: `# Ch.7 Part 2 — CO Chemisorption on p(2x2) Ni(111) (Top / Hollow Sites)
SYSTEM = CO_on_Ni111_fcc
PREC   = Accurate
ENCUT  = 450       # Must match clean Ni slab and gas-phase CO!
EDIFF  = 1E-6
ISPIN  = 2
MAGMOM = 16*1.5 0.0 0.0
ISMEAR = 1
SIGMA  = 0.10
IBRION = 2
ISIF   = 2
NSW    = 100
EDIFFG = -0.02
LDIPOL = .TRUE.    # Mandatory for single-sided slab adsorption!
IDIPOL = 3
IVDW   = 12        # Optional DFT-D3(BJ) for dispersion
LORBIT = 11
LCHARG = .TRUE.    # Save CHGCAR for 3-file charge difference Δρ in VaspAn
LWAVE  = .FALSE.`,
            POSCAR: `CO on p(2x2) 4-layer Ni(111) fcc-hollow site (bottom 2 Ni layers fixed)
1.0
  4.9780   0.0000   0.0000
 -2.4890   4.3111   0.0000
  0.0000   0.0000  23.0000
Ni C O
16 1 1
Selective dynamics
Direct
 0.0000  0.0000  0.1000  F F F
 0.5000  0.0000  0.1000  F F F
 0.0000  0.5000  0.1000  F F F
 0.5000  0.5000  0.1000  F F F
 0.1667  0.3333  0.1883  F F F
 0.6667  0.3333  0.1883  F F F
 0.1667  0.8333  0.1883  F F F
 0.6667  0.8333  0.1883  F F F
 0.3333  0.1667  0.2766  T T T
 0.8333  0.1667  0.2766  T T T
 0.3333  0.6667  0.2766  T T T
 0.8333  0.6667  0.2766  T T T
 0.0000  0.0000  0.3649  T T T
 0.5000  0.0000  0.3649  T T T
 0.0000  0.5000  0.3649  T T T
 0.5000  0.5000  0.3649  T T T
 0.1667  0.3333  0.4220  T T T
 0.1667  0.3333  0.4730  T T T`,
            KPOINTS: `Gamma-centered mesh for p(2x2) Ni(111)
0
Gamma
 5  5  1
 0  0  0`,
            POTCAR: `cat "$VASP_PP_PATH/Ni/POTCAR" "$VASP_PP_PATH/C/POTCAR" "$VASP_PP_PATH/O/POTCAR" > POTCAR`,
            runScript: `# Run CO/Ni(111), clean p(2x2) Ni(111), and gas-phase CO at IDENTICAL ENCUT=450 eV!
mpirun -np 16 vasp_std

# Compute E_ads (eV) from OSZICAR E0 values
# E_ads = E(Ni111+CO) - E(Ni111) - E(CO_gas)
grep "F=" OSZICAR | tail -n 1`
          },
          steps: [
            "Open this `CO/Ni(111)` cell in **VaspAn Studio**: you can also use **Adsorb Dock → Auto-Detect Sites** to test `top`, `bridge`, `fcc`, and `hcp` positions interactively!",
            "Relax `CO/Ni(111)`, clean `p(2×2)` `Ni(111)` (same k-mesh & `ENCUT = 450` eV), and gas-phase `CO` in a $12\\,\\text{Å}$ box (`ENCUT = 450` eV, `1×1×1`).",
            "Compare $E_{\\text{ads}}$ across sites: PBE favors the 3-fold hollow sites ($E_{\\text{ads}} \\approx -1.9\\,\\text{eV}$) over top ($-1.55\\,\\text{eV}$), and note how C–O stretches from $1.14\\,\\text{Å}$ (gas) to $1.19\\,\\text{Å}$ (hollow) due to $2\\pi^*$ back-donation."
          ],
          benchmarks: [
            { label: "PBE $E_{\\text{ads}}$ (hollow vs top)", value: "−1.90 vs −1.55 eV", note: "Experimental heat of adsorption ≈ −1.3 eV (PBE overbinds CO)" },
            { label: "C–O bond elongation (hollow)", value: "1.14 → 1.19 Å", note: "Signature of Ni 3d → CO 2π* back-donation" },
            { label: "Local Ni moment quenching", value: "0.68 → ~0.35 µB", note: "CO bonding quenches surface Ni atoms beneath adsorbate" }
          ],
          pitfalls: [
            "Computing `E_CO(gas)` at `ENCUT = 400` eV while `E_slab+CO` uses `ENCUT = 450` eV breaks total-energy cancellation by > 0.5 eV—ALWAYS use identical `ENCUT` and `POTCAR`!",
            "Adsorbing CO on a $1\\times 1$ unit cell (1.0 ML) causes huge lateral CO–CO steric repulsion; use at least $p(2\\times 2)$ (0.25 ML) for isolated adsorption."
          ],
          vaspanBridge: { preset: "relax_ions", targetPane: "input" }
        },
        {
          id: "ch7-part3",
          partNum: 3,
          title: "Part 3: STM Simulations (Tersoff–Hamann Partial Charge PARCHG)",
          shortTitle: "3. STM Simulations (PARCHG)",
          difficulty: "Intermediate",
          estTime: "20 min",
          vaspReq: "VASP 6.x · vasp_std · LPARD · py4vasp",
          officialUrl: "https://vasp.at/tutorials/latest/surface/part3/",
          materials: ["Ni(111)", "CO/Ni(111)", "STM", "Graphene"],
          tags: ["LPARD", "NBMOD", "EINT", "ISTART", "LWAVE", "LSEPB", "LSEPK"],
          objectives: [
            "Apply the Tersoff–Hamann approximation to simulate Scanning Tunneling Microscopy (STM) images directly from Kohn–Sham wavefunctions (`WAVECAR`).",
            "Configure `LPARD = .TRUE.`, `NBMOD = -3`, and bias window `EINT` to generate energy-resolved partial charge densities (`PARCHG`).",
            "Contrast filled-state ($V_{\\text{bias}} < 0$) vs. empty-state ($V_{\\text{bias}} > 0$) constant-height and constant-current STM maps."
          ],
          physicsHtml: `
            <p>Within the Tersoff–Hamann model of a spherically symmetric $s$-wave STM tip at position $\\mathbf{r}_0$ and sample bias $V_{\\text{bias}}$, the tunneling current $I(\\mathbf{r}_0, V_{\\text{bias}})$ is directly proportional to the integrated Local Density of States (ILDOS) between $E_F$ and $E_F + eV_{\\text{bias}}$:</p>
            <div class="vtut-eq" data-tex="I(\\mathbf{r}_0, V_{\\text{bias}}) \\propto \\rho_{\\text{STM}}(\\mathbf{r}_0; E_F, E_F + eV_{\\text{bias}}) = \\sum_{n,\\mathbf{k}} w_{\\mathbf{k}} |\\psi_{n\\mathbf{k}}(\\mathbf{r}_0)|^2 \\int_{E_F}^{E_F + eV_{\\text{bias}}} \\delta(E - \\varepsilon_{n\\mathbf{k}})\\,dE"></div>
            <p>Setting <code>LPARD = .TRUE.</code> and <code>NBMOD = -3</code> tells VASP to integrate $|\\psi_{n\\mathbf{k}}(\\mathbf{r})|^2$ over the bias window <code>EINT</code> relative to $E_F$ and output the 3D scalar grid to <code>PARCHG</code> in seconds using a pre-converged <code>WAVECAR</code>.</p>
          `,
          files: {
            INCAR: `# Ch.7 Part 3 — Tersoff-Hamann STM Simulation (Post-Processing WAVECAR)
# Prerequisite: converged static SCF run with LWAVE = .TRUE.
SYSTEM = STM_CO_Ni111_minus1V
ISTART = 1         # Read converged wavefunctions from WAVECAR
PREC   = Accurate
ENCUT  = 450
ISPIN  = 2
ISMEAR = 0
SIGMA  = 0.05

# --- Partial Charge Density (Tersoff-Hamann ILDOS) ---
LPARD  = .TRUE.    # Compute band-decomposed partial charge -> PARCHG
NBMOD  = -3        # Interpret EINT relative to Fermi energy E_F
EINT   = -1.0 0.0  # Filled states: sample bias V_bias = -1.0 V (use "0.0 1.0" for empty states)
LSEPB  = .FALSE.   # Sum all bands within EINT into a single PARCHG file
LSEPK  = .FALSE.   # Sum over all k-points`,
            POSCAR: `CO on p(2x2) 4-layer Ni(111) (use relaxed CONTCAR from Part 2!)
1.0
  4.9780   0.0000   0.0000
 -2.4890   4.3111   0.0000
  0.0000   0.0000  23.0000
Ni C O
16 1 1
Direct
 0.0000  0.0000  0.1000
 0.5000  0.0000  0.1000
 0.0000  0.5000  0.1000
 0.5000  0.5000  0.1000
 0.1667  0.3333  0.1883
 0.6667  0.3333  0.1883
 0.1667  0.8333  0.1883
 0.6667  0.8333  0.1883
 0.3333  0.1667  0.2766
 0.8333  0.1667  0.2766
 0.3333  0.6667  0.2766
 0.8333  0.6667  0.2766
 0.0000  0.0000  0.3649
 0.5000  0.0000  0.3649
 0.0000  0.5000  0.3649
 0.5000  0.5000  0.3649
 0.1667  0.3333  0.4220
 0.1667  0.3333  0.4730`,
            KPOINTS: `Must match the exact k-mesh used to generate WAVECAR!
0
Gamma
 5  5  1
 0  0  0`,
            POTCAR: `cat "$VASP_PP_PATH/Ni/POTCAR" "$VASP_PP_PATH/C/POTCAR" "$VASP_PP_PATH/O/POTCAR" > POTCAR`,
            runScript: `# Ensure WAVECAR from static SCF is in this directory, then run LPARD (~seconds!)
mpirun -np 8 vasp_std

# Slice PARCHG at z = z_surface + 2.5 A (constant-height) or isosurface 1e-5 e/A^3 (constant-current)
# Tip: Load PARCHG directly into VaspAn -> Charge Diff / Volumetric 2D Slice!
python3 -c "import py4vasp; c=py4vasp.Calculation.from_path('.'); print(c.partial_charge)"`
          },
          steps: [
            "First run a single static SCF on your relaxed surface (`LWAVE = .TRUE.`, `NSW = 0`) so `WAVECAR` is written.",
            "Keep `WAVECAR` in place, switch `INCAR` to `LPARD = .TRUE.`, `NBMOD = -3`, `EINT = -1.0 0.0` (filled states) and run `vasp_std` — VASP writes `PARCHG` in just a few seconds without re-running SCF.",
            "Load `PARCHG` directly into **VaspAn → Charge Diff / Volumetric** to inspect 2D horizontal $(x, y)$ constant-height slices $2\\text{–}3\\,\\text{Å}$ above the adsorbate, then compare against positive bias (`EINT = 0.0 1.0`)."
          ],
          benchmarks: [
            { label: "Typical tip–surface height", value: "2.0–3.5 Å", note: "Above topmost surface/adsorbate atom" },
            { label: "Constant-current isosurface", value: "10⁻⁵ – 10⁻⁴ e/Å³", note: "Matches typical 0.1–1 nA tunneling currents" },
            { label: "CO STM contrast on metals", value: "Often dark depression!", note: "CO 5σ/2π* states lie far from E_F, suppressing s-wave tunneling" }
          ],
          pitfalls: [
            "Running `LPARD = .TRUE.` without a matching `WAVECAR` (or with a changed `KPOINTS`/`ENCUT`) fails or writes empty `PARCHG`.",
            "Forgetting `NBMOD = -3` causes VASP to interpret `EINT` as absolute energies instead of energies relative to $E_F$—giving an all-zero grid!"
          ],
          vaspanBridge: { preset: "static_scf", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "Which `INCAR` tag writes the electrostatic potential (excluding $V_{xc}$) to `LOCPOT` for accurate work function $\\Phi = V_{\\text{vac}} - E_F$?",
          options: ["`LVTOT = .TRUE.`", "`LVHAR = .TRUE.`", "`LPARD = .TRUE.`", "`LOPTICS = .TRUE.`"],
          answer: 1,
          explain: "`LVHAR = .TRUE.` excludes the slowly decaying exchange–correlation potential $V_{xc}$, producing a crisp flat vacuum plateau."
        },
        {
          q: "Why must LDIPOL = .TRUE. and IDIPOL = 3 be enabled when adsorbing CO onto one side of a metal slab?",
          options: [
            "To enable spin-orbit coupling",
            "To cancel the spurious periodic electrostatic field caused by the asymmetric slab dipole",
            "To double the k-point mesh automatically",
            "To relax the vacuum height"
          ],
          answer: 1,
          explain: "Single-sided adsorption creates an out-of-plane dipole that produces an artificial sawtooth field across vacuum under PBC unless corrected by LDIPOL/IDIPOL=3."
        },
        {
          q: "Which pair of tags selects a sample-bias window relative to the Fermi level $E_F$ for Tersoff–Hamann STM (`LPARD = .TRUE.`)?",
          options: ["`NBMOD = -3` and `EINT`", "`ISMEAR = -5` and `NEDOS`", "`IBRION = 5` and `NFREE`", "`ISIF = 3` and `PSTRESS`"],
          answer: 0,
          explain: "`NBMOD = -3` tells VASP to interpret `EINT` energies relative to $E_F$, directly matching experimental STM bias voltage."
        }
      ]
    },

    {
      id: "ch8",
      number: 8,
      track: "intermediate",
      trackLabel: "Track B · Intermediate",
      title: "Transition States",
      shortTitle: "Transition States",
      icon: "⛰️",
      summary: "Potential energy surfaces & saddle-point verification, static CI-NEB & Dimer searches, and dynamic Blue-Moon constrained MD.",
      officialUrl: "https://vasp.at/tutorials/latest/transition_states/",
      lessons: [
        {
          id: "ch8-part1",
          partNum: 1,
          title: "Part 1: Basic Transition States (PES, Saddle Points & Imaginary Frequency)",
          shortTitle: "1. Saddle Points & TST",
          difficulty: "Intermediate",
          estTime: "20 min",
          vaspReq: "VASP 6.x · vasp_std · IBRION=5",
          officialUrl: "https://vasp.at/tutorials/latest/transition_states/part1/",
          materials: ["H/Ni(111)", "Surface Diffusion", "Catalysis"],
          tags: ["IBRION", "NFREE", "POTIM", "EDIFF", "EDIFFG", "ISIF"],
          objectives: [
            "Define a first-order transition state mathematically as a stationary point ($\\nabla E = 0$) whose Hessian has strictly one negative eigenvalue (one imaginary vibrational mode $\\nu^\\ddagger$).",
            "Compute reaction rate constants using Harmonic Transition-State Theory (Eyring–Polanyi / Vineyard equation) including zero-point energy corrections.",
            "Verify candidate transition states in VASP using a selective finite-difference vibrational check (`IBRION = 5`, `NFREE = 2`)."
          ],
          physicsHtml: `
            <p>A true transition state (TS) connecting reactant $A$ and product $B$ sits at a <strong>first-order saddle point</strong> on the $3N$-dimensional Potential Energy Surface (PES): energy is a maximum along the single reaction coordinate and a minimum along all $3N - 1$ orthogonal directions. Within Harmonic Transition-State Theory (HTST), the reaction rate is:</p>
            <div class="vtut-eq" data-tex="k_{\\text{HTST}}(T) = \\frac{\\prod_{i=1}^{3N} \\nu_i^{\\text{IS}}}{\\prod_{j=1}^{3N-1} \\nu_j^{\\text{TS}}} \\exp\\!\\left(-\\frac{E_a + \\Delta E_{\\text{ZPE}}}{k_B T}\\right), \\qquad \\Delta E_{\\text{ZPE}} = \\frac{1}{2}\\sum_{j}^{3N-1}\\hbar\\omega_j^{\\text{TS}} - \\frac{1}{2}\\sum_{i}^{3N}\\hbar\\omega_i^{\\text{IS}}"></div>
            <p>Never trust a barrier height until you run a vibrational check (<code>IBRION = 5</code>) on the mobile atoms at the TS and confirm <strong>exactly one imaginary mode</strong> (<code>f/i = ... cm-1</code>) whose eigenvector points directly from reactant to product!</p>
          `,
          files: {
            INCAR: `# Ch.8 Part 1 — Transition-State Vibrational Verification (Single Imaginary Mode Check)
# Freeze spectator slab atoms (F F F) and leave reacting H/adsorbate atoms (T T T) in POSCAR!
SYSTEM = H_Ni111_bridge_TS_vib
PREC   = Accurate
ENCUT  = 400
EDIFF  = 1E-8      # Tight electronic tolerance mandatory for Hessian!
ISPIN  = 2
ISMEAR = 1
SIGMA  = 0.10
IBRION = 5         # Finite-difference Hessian only on T T T degrees of freedom
NFREE  = 2         # Central differences (+/- POTIM)
POTIM  = 0.015     # 0.015 A displacement
NSW    = 1
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `H at bridge TS between fcc and hcp hollow sites on p(2x2) Ni(111)
1.0
  4.9780   0.0000   0.0000
 -2.4890   4.3111   0.0000
  0.0000   0.0000  22.0000
Ni H
12 1
Selective dynamics
Direct
 0.0000  0.0000  0.1000  F F F
 0.5000  0.0000  0.1000  F F F
 0.0000  0.5000  0.1000  F F F
 0.5000  0.5000  0.1000  F F F
 0.1667  0.3333  0.1920  F F F
 0.6667  0.3333  0.1920  F F F
 0.1667  0.8333  0.1920  F F F
 0.6667  0.8333  0.1920  F F F
 0.3333  0.1667  0.2840  F F F
 0.8333  0.1667  0.2840  F F F
 0.3333  0.6667  0.2840  F F F
 0.8333  0.6667  0.2840  F F F
 0.3333  0.4167  0.3340  T T T`,
            KPOINTS: `Gamma-centered surface mesh
0
Gamma
 5  5  1
 0  0  0`,
            POTCAR: `cat "$VASP_PP_PATH/Ni/POTCAR" "$VASP_PP_PATH/H/POTCAR" > POTCAR`,
            runScript: `mpirun -np 8 vasp_std

# Inspect real modes (f  =) vs imaginary saddle mode (f/i=)
grep -E "f  =|f/i=" OUTCAR`
          },
          steps: [
            "Note how `Selective dynamics` speeds up TS verification enormously: setting `F F F` on the rigid Ni slab and `T T T` on the diffusing H atom requires only $2 \\times 3 = 6$ displacements!",
            "Run `IBRION = 5` on the bridge saddle structure and confirm `OUTCAR` reports **2 real modes** (vertical Ni–H stretch & parallel bridge mode) and **exactly 1 imaginary mode** (`f/i = ~650–800 cm⁻¹`) oscillating directly between the fcc and hcp hollow basins.",
            "Compute $\\Delta E_{\\text{ZPE}}$ from the real frequencies at the hollow minimum vs. bridge TS—for light H diffusion, ZPE lowers the classical barrier by $\\sim 20\\text{–}40\\,\\text{meV}$!"
          ],
          benchmarks: [
            { label: "H diffusion barrier on Ni(111)", value: "Ea ≈ 0.13–0.16 eV", note: "fcc hollow → bridge TS → hcp hollow" },
            { label: "Imaginary saddle frequency ν‡", value: "~720i cm⁻¹", note: "Unique negative curvature along fcc–hcp path" },
            { label: "ZPE correction for H hop", value: "~−0.03 eV", note: "Important for light H/D kinetic isotope effect" }
          ],
          pitfalls: [
            "Finding TWO imaginary frequencies means you landed on a second-order hilltop, not a true transition state—displace slightly along the extra imaginary eigenvector and re-converge.",
            "Small spurious imaginary frequencies (< 30i cm⁻¹) often arise from coarse FFT grids (`PREC = Normal`) or loose `EDIFF`—tighten to `PREC = Accurate` + `EDIFF = 1E-8`."
          ],
          vaspanBridge: { preset: "static_scf", targetPane: "input" }
        },
        {
          id: "ch8-part2",
          partNum: 2,
          title: "Part 2: Static Approaches — CI-NEB & Improved Dimer Method",
          shortTitle: "2. CI-NEB & Dimer Method",
          difficulty: "Intermediate",
          estTime: "30 min",
          vaspReq: "VASP 6.x (+ VTST for LCLIMB) · vasp_std",
          officialUrl: "https://vasp.at/tutorials/latest/transition_states/part2/",
          materials: ["H/Ni(111)", "CI-NEB", "Dimer", "Catalysis"],
          tags: ["IMAGES", "SPRING", "LCLIMB", "IBRION", "EDIFFG", "POTIM", "ICHAIN", "ISYM"],
          objectives: [
            "Construct an interpolated chain of intermediate images (`00/`, `01/`, …, `06/`) between relaxed initial and final states for Nudged Elastic Band (NEB).",
            "Configure Climbing-Image NEB (`IMAGES = 5`, `SPRING = -5.0`, `LCLIMB = .TRUE.`) so the highest-energy image climbs rigorously to the exact saddle point.",
            "Refine any saddle candidate locally without needing both endpoints using VASP's built-in Improved Dimer method (`IBRION = 44`)."
          ],
          physicsHtml: `
            <p>In the Nudged Elastic Band (NEB) method, a chain of $M$ elastic images $\\{\\mathbf{R}_1, \\dots, \\mathbf{R}_M\\}$ connects fixed endpoints $\\mathbf{R}_0$ (IS) and $\\mathbf{R}_{M+1}$ (FS). Projecting true forces perpendicular to the local path tangent $\\hat{\\boldsymbol{\\tau}}_i$ and spring forces parallel to $\\hat{\\boldsymbol{\\tau}}_i$ prevents corner-cutting and sliding down:</p>
            <div class="vtut-eq" data-tex="\\mathbf{F}_i^{\\text{NEB}} = \\mathbf{F}_i^{\\perp} + \\mathbf{F}_{i}^{\\text{spring}\\,\\parallel}, \\qquad \\mathbf{F}_{i_{\\max}}^{\\text{CI-NEB}} = \\mathbf{F}_{i_{\\max}} - 2\\left(\\mathbf{F}_{i_{\\max}} \\cdot \\hat{\\boldsymbol{\\tau}}_{i_{\\max}}\\right)\\hat{\\boldsymbol{\\tau}}_{i_{\\max}}"></div>
            <p>In <strong>Climbing-Image NEB</strong> (<code>LCLIMB = .TRUE.</code>), the highest-energy image $i_{\\max}$ drops its spring forces and inverts the parallel force component so it climbs directly onto the exact transition state. Alternatively, VASP's native <strong>Improved Dimer</strong> (<code>IBRION = 44</code>) locates the saddle from a single starting geometry and an initial tangent vector.</p>
          `,
          files: {
            INCAR: `# Ch.8 Part 2 — Climbing-Image NEB (5 Intermediate Images: 01..05)
# Endpoints sit in 00/POSCAR (IS) and 06/POSCAR (FS); total MPI ranks must be multiple of 5!
SYSTEM = H_Ni111_CINEB
PREC   = Accurate
ENCUT  = 400
EDIFF  = 1E-6
ISPIN  = 2
ISMEAR = 1
SIGMA  = 0.10
ISYM   = 0

# --- Climbing-Image Nudged Elastic Band ---
IMAGES = 5         # 5 intermediate images (folders 01..05)
SPRING = -5.0      # Negative value activates nudging (eV/A^2)
LCLIMB = .TRUE.    # Climbing-Image NEB (requires VTST-compiled VASP)
IBRION = 3         # Damped MD / Quick-Min (or IBRION=1 once close to MEP)
POTIM  = 0.1       # Conservative step for NEB stability
NSW    = 150
EDIFFG = -0.03     # Force tolerance perpendicular to path (eV/A)
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `Endpoint 00/POSCAR — H in fcc hollow site on p(2x2) Ni(111)
1.0
  4.9780   0.0000   0.0000
 -2.4890   4.3111   0.0000
  0.0000   0.0000  22.0000
Ni H
12 1
Selective dynamics
Direct
 0.0000  0.0000  0.1000  F F F
 0.5000  0.0000  0.1000  F F F
 0.0000  0.5000  0.1000  F F F
 0.5000  0.5000  0.1000  F F F
 0.1667  0.3333  0.1920  F F F
 0.6667  0.3333  0.1920  F F F
 0.1667  0.8333  0.1920  F F F
 0.6667  0.8333  0.1920  F F F
 0.3333  0.1667  0.2840  T T T
 0.8333  0.1667  0.2840  T T T
 0.3333  0.6667  0.2840  T T T
 0.8333  0.6667  0.2840  T T T
 0.1667  0.3333  0.3260  T T T`,
            KPOINTS: `Identical k-mesh across 00..06
0
Gamma
 5  5  1
 0  0  0`,
            POTCAR: `cat "$VASP_PP_PATH/Ni/POTCAR" "$VASP_PP_PATH/H/POTCAR" > POTCAR`,
            runScript: `# 1) Create 00..06 folders (interpolate 01..05 linearly or via IDPP / ASE)
# 2) Run CI-NEB with MPI ranks = multiple of IMAGES (e.g. 5 images x 4 cores = 20 ranks)
mpirun -np 20 vasp_std

# 3) Inspect energy profile across 00..06 (upload OSZICAR/OUTCARs into VaspAn -> NEB!)
for d in 00 01 02 03 04 05 06; do
  E=$(awk '/F=/{e=$5} END{print e}' $d/OSZICAR 2>/dev/null || echo "endpoint")
  echo "Image $d : E0 = $E eV"
done

# 4) Built-in VASP Improved Dimer refinement (no VTST required!):
# Copy highest-energy image CONTCAR -> POSCAR, remove IMAGES/SPRING, set IBRION = 44, NSW = 100`
          },
          steps: [
            "Relax endpoints `00` (H in fcc hollow) and `06` (H in hcp hollow) separately with identical `INCAR`/`KPOINTS` first, then linearly interpolate 5 intermediate images `01..05` (making sure no atom wraps across a periodic boundary!).",
            "Run CI-NEB using a multiple of `IMAGES` MPI ranks (e.g. `20` ranks for `IMAGES = 5`), starting with `IBRION = 3`, `POTIM = 0.1` for smooth initial relaxation.",
            "Upload the resulting `00..06` `OUTCAR`/`OSZICAR` files into **VaspAn → NEB & Catalysis** to plot the cubic-spline minimum energy path (MEP) and forward/reverse activation barriers $E_a$."
          ],
          benchmarks: [
            { label: "Forward barrier Ea (fcc → hcp)", value: "0.14 eV", note: "Symmetric barrier ~0.13–0.15 eV on Ni(111)" },
            { label: "Recommended MPI ranks", value: "k × IMAGES", note: "Each image gets k dedicated MPI ranks simultaneously" },
            { label: "Native VASP Dimer tag", value: "IBRION = 44", note: "Refines TS locally without external VTST patches" }
          ],
          pitfalls: [
            "If an atom jumps from $x = 0.98$ in IS to $x = 0.02$ in FS, naive linear interpolation drags the atom straight through the slab! Always unwrap coordinates using minimum-image convention before generating `01..05`.",
            "Using `IBRION = 2` (Conjugate Gradient) on a rough initial NEB band often stalls due to non-conservative spring-force line searches—prefer `IBRION = 3` (damped MD) or VTST `IOPT = 1/3`.",
            "Do NOT forget to place pre-converged `00/OUTCAR` and `06/OUTCAR` when using post-processing scripts that read endpoint energies."
          ],
          vaspanBridge: { preset: "relax_ions", targetPane: "input" }
        },
        {
          id: "ch8-part3",
          partNum: 3,
          title: "Part 3: Dynamic Approaches — Blue-Moon Ensemble & Thermodynamic Integration",
          shortTitle: "3. Blue-Moon Constrained MD",
          difficulty: "Intermediate",
          estTime: "25 min",
          vaspReq: "VASP 6.x · vasp_gam / vasp_std · ICONST",
          officialUrl: "https://vasp.at/tutorials/latest/transition_states/part3/",
          materials: ["Blue-Moon", "Constrained MD", "Free Energy", "Catalysis"],
          tags: ["IBRION", "MDALGO", "ICONST", "TEBEG", "POTIM", "NSW", "ISYM"],
          objectives: [
            "Understand when finite-temperature entropic & solvent contributions require dynamic free-energy sampling instead of 0 K static NEB.",
            "Set up a series of holonomically constrained NVT MD windows (`ICONST` status `0`) along a reaction coordinate $\\xi$.",
            "Compute the exact Blue-Moon free-energy gradient $\\partial A / \\partial \\xi$ from `REPORT` (`b_m`) using the Fixman metric-tensor weight $Z^{-1/2}$."
          ],
          physicsHtml: `
            <p>Static NEB finds the $0\\,\\text{K}$ potential energy barrier $E_a$, missing finite-temperature entropy $T\\Delta S^\\ddagger$ and dynamic solvent reorganization. In the <strong>Blue-Moon ensemble</strong>, a reaction coordinate $\\xi(\\mathbf{R}) = \\xi^*$ is held strictly fixed via SHAKE/RATTLE (<code>ICONST</code> status <code>0</code>) across independent NVT MD windows, and the exact free-energy derivative is evaluated via Carter–Ciccotti–Hynes–Kapral formula:</p>
            <div class="vtut-eq" data-tex="\\frac{\\partial A}{\\partial \\xi} = \\frac{\\left\\langle Z^{-1/2}\\left[-\\lambda + k_B T G\\right] \\right\\rangle_{\\xi^*}}{\\left\\langle Z^{-1/2} \\right\\rangle_{\\xi^*}}, \\qquad \\Delta A(\\xi_A \\to \\xi_B) = \\int_{\\xi_A}^{\\xi_B} \\frac{\\partial A}{\\partial \\xi}\\,d\\xi"></div>
            <p>VASP prints all three ingredients—Lagrange multiplier $\\lambda$, Fixman geometric factor $G$, and inverse mass-metric determinant $Z^{-1/2}$—automatically on every <code>b_m</code> line of the <code>REPORT</code> file when <code>LBLUEOUT = .TRUE.</code>!</p>
          `,
          files: {
            INCAR: `# Ch.8 Part 3 — Blue-Moon Constrained MD Window (Fixed Reaction Coordinate)
SYSTEM = BlueMoon_window_xi
PREC   = Normal
ENCUT  = 400
ALGO   = VeryFast
EDIFF  = 1E-5
ISMEAR = 0
SIGMA  = 0.05
ISYM   = 0

# --- Constrained NVT Molecular Dynamics ---
IBRION = 0
MDALGO = 2         # Nosé-Hoover NVT thermostat
SMASS  = 0.0
TEBEG  = 300
TEEND  = 300
POTIM  = 0.5       # 0.5 fs for systems with H
NSW    = 2000      # 1.0 ps sampling per window (discard initial 0.2 ps equilibration)
LBLUEOUT = .TRUE.  # Write Blue-Moon lambda, Z^(-1/2), and G terms to REPORT!
LWAVE  = .FALSE.
LCHARG = .FALSE.`,
            POSCAR: `Dissociating H2 over catalytic site (example constrained bond r_H-H in 12 A box)
1.0
 12.0  0.0  0.0
  0.0 12.0  0.0
  0.0  0.0 12.0
H
2
Cartesian
 6.000  6.000  5.500
 6.000  6.000  6.700`,
            KPOINTS: `Gamma-point sampling
0
Gamma
 1  1  1
 0  0  0`,
            POTCAR: `cat "$VASP_PP_PATH/H/POTCAR" > POTCAR`,
            extraFiles: {
              ICONST: `# Hold distance R between atom 1 and atom 2 strictly fixed (status = 0)
R 1 2 0`
            },
            runScript: `# Run independent Blue-Moon windows (e.g. r = 0.75, 0.95, 1.20, 1.50, 1.90, 2.40 A)
mpirun -np 8 vasp_gam

# Compute exact Blue-Moon dA/dxi (eV/A) from REPORT (discarding first 400 equilibration steps)
awk '/b_m/{n++; if(n>400){num+=$2*$4+$3; den+=$4}} END{printf "dA/dxi = %.5f eV/A (over %d steps)\\n", num/den, n-400}' REPORT`
          },
          steps: [
            "Prepare 6–10 initial geometries spanning $\\xi$ from reactant to product (e.g. taken from a fast slow-growth or NEB path) and place `ICONST` with status `0` in each window folder.",
            "Set `LBLUEOUT = .TRUE.` in `INCAR` so VASP outputs the Blue-Moon terms (`lambda`, `kT*G`, `Z^(-1/2)`) to `REPORT` at every MD step.",
            "Discard the initial equilibration transient (~200–500 fs), verify cumulative running average convergence of $\\langle\\partial A / \\partial\\xi\\rangle$ in each window, and integrate numerically (Simpson/trapezoid rule) to obtain $\\Delta A^\\ddagger(T)$."
          ],
          benchmarks: [
            { label: "Window spacing Δξ", value: "0.10–0.25 Å", note: "Denser windows near the steep TS region improve quadrature accuracy" },
            { label: "Sampling per window", value: "1–5 ps", note: "Confirm running average of <λ> plateaus within ±0.05 eV/Å" },
            { label: "Zero-crossing signature", value: "dA/dξ = 0 at TS", note: "Free-energy barrier sits exactly where mean constraint force changes sign" }
          ],
          pitfalls: [
            "Forgetting `LBLUEOUT = .TRUE.` omits the metric-tensor factor $Z^{-1/2}$ from `REPORT`—for nonlinear coordinates (angles, differences of bonds), neglecting $Z^{-1/2}$ biases the free-energy barrier!",
            "Including the initial non-equilibrated transient steps in the average corrupts $\\langle\\lambda\\rangle$; always inspect the time series of `b_m` first."
          ],
          vaspanBridge: { preset: "aimd_nvt", targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "How many imaginary vibrational frequencies must a true first-order transition state have?",
          options: ["Zero", "Strictly one (pointing along the reaction coordinate)", "Two", "3N − 6"],
          answer: 1,
          explain: "A first-order saddle point has energy maximum along 1 reaction coordinate (1 imaginary mode) and minimum along all orthogonal directions."
        },
        {
          q: "If you run a CI-NEB calculation with IMAGES = 5, which MPI core count is valid?",
          options: ["12 cores", "16 cores", "20 cores (exact multiple of 5)", "8 cores"],
          answer: 2,
          explain: "VASP splits total MPI ranks evenly across IMAGES, so total cores must be an exact integer multiple of IMAGES."
        },
        {
          q: "Which INCAR tag activates writing the Blue-Moon Lagrange multiplier and metric-tensor weights to REPORT?",
          options: ["LBLUEOUT = .TRUE.", "LCLIMB = .TRUE.", "LVHAR = .TRUE.", "LPARD = .TRUE."],
          answer: 0,
          explain: "`LBLUEOUT = .TRUE.` outputs the `b_m` lines containing $\\lambda$, $k_B T G$, and $Z^{-1/2}$ required for exact Blue-Moon thermodynamic integration."
        }
      ]
    }
  ];

  // Phase 2 Roadmap Metadata (Chapters 9–17 Track C + Chapter 18 Track D — populated cleanly in Phase 2)
  const PHASE2_ROADMAP = [
    { number: 9, track: "advanced", title: "Hybrid Functionals", parts: 1, icon: "✨", desc: "PBE0, HSE06, B3LYP, PRECFOCK, NKRED & zero-weight k-path bands" },
    { number: 10, track: "advanced", title: "Linear Response", parts: 1, icon: "📡", desc: "LEPSILON, LCALCEPS, LOPTICS, Born charges & dielectric/piezo tensors" },
    { number: 11, track: "advanced", title: "GW Approximation", parts: 1, icon: "🌀", desc: "3-step G0W0 / EVGW0, ALGO=Exact, NOMEGA, ENCUTGW quasiparticle gaps" },
    { number: 12, track: "advanced", title: "Bethe–Salpeter Equation (BSE)", parts: 3, icon: "🌈", desc: "Diamond C, LiF bound excitons, Model-BSE & exciton k-space analysis" },
    { number: 13, track: "advanced", title: "X-Ray Absorption (XAS)", parts: 2, icon: "☢️", desc: "LiCl supercell core-hole ICORELEVEL=2 & core-state BSE K-edge" },
    { number: 14, track: "advanced", title: "Strongly Correlated Systems", parts: 3, icon: "⚛️", desc: "cRPA U/J, DFT+U & DFT+DMFT (LOCPROJ/TRIQS), correlated BSE" },
    { number: 15, track: "advanced", title: "Nuclear Magnetic Resonance (NMR)", parts: 3, icon: "🧲", desc: "GIPAW LCHIMAG shielding, J-coupling two-center terms & NICS aromaticity" },
    { number: 16, track: "advanced", title: "Phonons", parts: 2, icon: "🎵", desc: "Graphene flexural ZA mode & MgO polar LO–TO splitting at Gamma" },
    { number: 17, track: "advanced", title: "Electron–Phonon Interactions", parts: 5, icon: "⚡", desc: "AHC ZPR, statistical sampling, phelel, Fe conductivity & mobility/ZT" },
    { number: 18, track: "lab", title: "Applied Lab Workflows (2D, SOC, E-Field, Doping, AIMD & Wannier90)", parts: 6, icon: "🔬", desc: "Janus MoSSe/MoSi₂N₂P₂, SOC/Rashba, EFIELD+LOCPOT safety, NELECT widget, NVT AIMD & VASP→Wannier90→Tight-Binding bridge" }
  ];

  global.VASP_TUTORIAL_DATA_PART1 = CHAPTERS_PART1;
  global.VASP_TUTORIAL_PHASE2_ROADMAP = PHASE2_ROADMAP;
})(typeof window !== "undefined" ? window : globalThis);
