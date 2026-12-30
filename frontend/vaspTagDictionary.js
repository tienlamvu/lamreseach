// ============================================================================
// VASP INCAR Tag Dictionary & Interactive Reference (153 Core VASP 6.x Tags)
// Module: vaspTagDictionary.js (v419)
// Powers:
//   - Interactive hover/click INCAR tag tooltips inside all tutorial code blocks
//   - Searchable Tag Dictionary & Cheat-Sheet Drawer grouped by 9 categories
//   - Cross-linking every tag to matching lessons across all 18 chapters
// ============================================================================

(function (global) {
  "use strict";

  const CATEGORIES = [
    { id: "electronic", label: "Electronic & Basis", icon: "⚡" },
    { id: "ionic_md", label: "Ionic Relaxation & MD", icon: "🌡️" },
    { id: "magnetism", label: "Magnetism, SOC & DFT+U", icon: "🧲" },
    { id: "fields_doping", label: "Electric Field, Dipole & Doping", icon: "🔋" },
    { id: "vdw", label: "van der Waals & Dispersion", icon: "🌌" },
    { id: "hybrid", label: "Hybrid Functionals", icon: "✨" },
    { id: "gw_bse_opt", label: "GW, BSE, XAS & Optics", icon: "🌈" },
    { id: "response_ph", label: "Linear Response, NMR, Phonons & El-Ph", icon: "🎵" },
    { id: "mlff_w90", label: "MLFF, NEB & Wannier90", icon: "🤖" }
  ];

  // Compact schema: [tag, category, defaultVal, values, summary, pitfall]
  const RAW_TAGS = [
    // --- 1. Electronic & Basis ---
    ["SYSTEM", "electronic", "unknown system", "String", "Human-readable title written at the top of OUTCAR, vasprun.xml, and vaspout.h5.", "No functional impact on convergence, but keep concise for clean parsing."],
    ["PREC", "electronic", "Normal", "Normal | Accurate | Single | Low | High", "Sets FFT grid density (NGX/Y/Z, NGXF/Y/Z) and default real-space projection precision.", "Always use PREC = Accurate for volume relaxation (ISIF=3), phonons, and stress tensors to suppress egg-box noise."],
    ["ENCUT", "electronic", "max(ENMAX)", "Real (eV), e.g. 400–600", "Plane-wave kinetic energy cutoff defining the basis set size |G + k|²/2 < ENCUT.", "For ISIF=3 cell relaxations and EOS curves, set ENCUT ≥ 1.3 × max(ENMAX) across all POTCAR species to avoid Pulay stress."],
    ["ALGO", "electronic", "Normal", "Normal | Fast | VeryFast | All | Damped | Exact | GW0 | EVGW0 | BSE | CRPA", "Selects the electronic minimization algorithm or many-body perturbation theory driver.", "ALGO = Fast can fail on magnetic or narrow-gap systems; switch to Normal or All/Damped if SCF oscillates."],
    ["EDIFF", "electronic", "1E-4", "Real (eV), e.g. 1E-6 or 1E-8", "Global break condition for the electronic self-consistency loop.", "Default 1E-4 is too loose for forces, phonons, and stress; use ≤ 1E-6 for relaxations and 1E-8 for DFPT/phonons."],
    ["NELM", "electronic", "60", "Integer, e.g. 100–200", "Maximum number of electronic SCF steps allowed per ionic step.", "If SCF hits NELM without converging, forces are invalid—increase NELM or tune AMIX/BMIX."],
    ["NELMIN", "electronic", "2", "Integer, e.g. 4–6", "Minimum number of electronic SCF steps performed per ionic step.", "Set NELMIN = 4–6 in AIMD to prevent premature SCF exit when atomic steps are small."],
    ["ISTART", "electronic", "0 (or 1 if WAVECAR)", "0 (scratch) | 1 (WAVECAR) | 2 (constant basis)", "Controls whether initial orbitals are generated from scratch or read from WAVECAR.", "Using ISTART=1 across runs with different ENCUT or cell volume requires careful checking of plane-wave count."],
    ["ICHARG", "electronic", "2 (or 0 if ISTART≠0)", "0 (from WAVECAR) | 1 (CHGCAR) | 2 (atomic) | 11 (fixed CHGCAR)", "Determines how the initial charge density is constructed; 11 performs non-self-consistent band/DOS runs.", "ICHARG = 11 requires a pre-converged CHGCAR from a static SCF run with identical FFT grid and LCHARG=.TRUE."],
    ["ISMEAR", "electronic", "1", "-5 (tetrahedron Blöchl) | -4 | 0 (Gaussian) | 1–2 (Methfessel–Paxton)", "Determines partial orbital occupancies f_{nk} near the Fermi level.", "NEVER use ISMEAR = -5 for Γ-only (1×1×1) meshes, molecules, or AIMD—VASP will crash! Use ISMEAR = 0 with small SIGMA instead."],
    ["SIGMA", "electronic", "0.2", "Real (eV), e.g. 0.01–0.1", "Smearing width for Gaussian or Methfessel–Paxton occupancy broadening.", "Keep entropy term T*S < 1 meV/atom in OUTCAR; large SIGMA artificially smears narrow gaps or magnetic moments."],
    ["ISYM", "electronic", "2", "-1 (off) | 0 (time-rev only) | 1 | 2 (PAW) | 3 (HF)", "Controls space-group symmetry reduction of k-points and charge density.", "Must set ISYM = 0 for AIMD and ISYM = -1 (or 0) for non-collinear SOC calculations to avoid broken spin symmetry."],
    ["LREAL", "electronic", ".FALSE.", ".FALSE. | Auto | On", "Evaluates PAW projection operators in reciprocal space (.FALSE.) or real space (Auto).", "Use LREAL = .FALSE. for small cells (< 20 atoms) and high accuracy; LREAL = Auto speeds up large slabs/supercells (> 30 atoms)."],
    ["NBANDS", "electronic", "Auto", "Integer", "Total number of Kohn–Sham bands (occupied + empty) included in the calculation.", "Must be ~2× collinear value for SOC, and increased dramatically (3×–10×) for LOPTICS, GW, and BSE convergence."],
    ["NEDOS", "electronic", "301", "Integer, e.g. 2001–4001", "Number of energy grid points on which DOS and dielectric functions are evaluated.", "Default 301 gives coarse, jagged DOS peaks—increase to 2001–3001 for publication-quality PDOS."],
    ["LORBIT", "electronic", "0", "0 | 1 | 10 (spd) | 11 (lm-decomposed) | 12", "Projects Kohn–Sham orbitals onto atomic spheres and writes PROCAR and lm-resolved DOSCAR.", "Set LORBIT = 11 for orbital fat-bands, local magnetic moments, and spin-texture expectations <S_x, S_y, S_z>."],
    ["LWAVE", "electronic", ".TRUE.", ".TRUE. | .FALSE.", "Controls whether Kohn–Sham wavefunctions are written to WAVECAR at the end of a run.", "WAVECAR files can exceed gigabytes; set LWAVE = .FALSE. in long AIMD or bulk sweep jobs unless restarting."],
    ["LCHARG", "electronic", ".TRUE.", ".TRUE. | .FALSE.", "Controls whether charge density is written to CHGCAR and CHG.", "Keep LCHARG = .TRUE. for static SCF runs that feed into ICHARG=11 band structures, Bader analysis, or Δρ."],
    ["ADDGRID", "electronic", ".FALSE.", ".TRUE. | .FALSE.", "Adds an extra support grid for evaluating PAW augmentation charges.", "Helpful for ultra-clean forces in phonons/NEB, though occasionally introduces minor noise in very soft PAW potentials."],
    ["LASPH", "electronic", ".FALSE.", ".TRUE. | .FALSE.", "Includes non-spherical contributions from gradient corrections inside PAW spheres.", "Recommended (.TRUE.) for f-elements, 3d oxides, DFT+U, hybrid functionals, and meta-GGAs (SCAN/r²SCAN)."],
    ["METAGGA", "electronic", "None", "SCAN | R2SCAN | TPSS | MBJ", "Selects a meta-GGA exchange–correlation functional depending on kinetic energy density τ.", "Always pair METAGGA = R2SCAN with LASPH = .TRUE. and PREC = Accurate; R2SCAN converges much more smoothly than SCAN."],
    ["GGA", "electronic", "From POTCAR", "PE (PBE) | PS (PBEsol) | RP | B3 | MK | BO", "Overrides the GGA exchange–correlation functional specified in POTCAR.", "Setting GGA = PS (PBEsol) dramatically improves equilibrium lattice constants and phonon frequencies of solids."],
    ["AMIX", "electronic", "0.4", "Real, e.g. 0.1–0.4", "Linear mixing parameter for Broyden/Kerker charge density mixing.", "Reduce AMIX (0.1–0.2) and BMIX (0.0001) when metallic slabs or magnetic oxides exhibit charge sloshing."],
    ["BMIX", "electronic", "1.0", "Real, e.g. 0.0001–1.0", "Cutoff wavevector for Kerker charge-density preconditioning.", "Set BMIX = 0.0001 for insulating slabs or elongated vacuum cells to damp long-wavelength charge sloshing."],
    ["LMAXMIX", "electronic", "2", "2 (p) | 4 (d) | 6 (f)", "Maximum angular momentum l mixed in the PAW one-center charge density.", "Must set LMAXMIX = 4 for d-electron systems (DFT+U, transition metals) and 6 for f-electron lanthanides/actinides."],
    ["NCORE", "electronic", "1", "Integer (divisor of cores/node)", "Number of compute cores working collaboratively on a single electronic orbital.", "Tuning NCORE = 4–16 per node yields 2×–4× MPI speedup; incompatible with exact-exchange/GW routines (use NPAR=1 or default)."],
    ["KPAR", "electronic", "1", "Integer (divisor of total ranks)", "Number of k-point groups processed simultaneously in parallel.", "Best scaling lever when a job has many k-points; watch memory usage because each KPAR group replicates wavefunctions."],
    ["KSPACING", "electronic", "0.5", "Real (Å⁻¹), e.g. 0.15–0.25", "Generates an automatic Γ-centered k-mesh directly from INCAR without needing a KPOINTS file.", "VASP defines KSPACING in 2π/Å units (unlike 1/Å in some tools): 0.2 Å⁻¹ is dense, 0.5 Å⁻¹ is very coarse."],
    ["KGAMMA", "electronic", ".TRUE.", ".TRUE. | .FALSE.", "Centers the automatic KSPACING mesh at Γ (.TRUE.) instead of Monkhorst–Pack.", "Always keep .TRUE. for hexagonal/trigonal lattices (graphene, TMDs, Ni(111)) so the K/K' points are sampled cleanly."],
    ["NPAR", "electronic", "Number of cores", "Integer (deprecated in favor of NCORE)", "Number of bands treated in parallel (NPAR = total_cores / NCORE). Legacy alternative to NCORE.", "Do not set both NPAR and NCORE simultaneously; prefer NCORE = 4–16 in VASP 6.x."],
    ["SYMPREC", "electronic", "1E-5", "Real, e.g. 1E-5 or 1E-4", "Tolerance for determining crystal space-group symmetry from POSCAR coordinates.", "Loosening to 1E-4 helps VASP recognize symmetry in slightly noisy experimental CIF/POSCAR files; tighten to 1E-6 for strict phonon cells."],
    ["EMIN", "electronic", "Auto", "Real (eV)", "Lower energy boundary of the DOS evaluation grid in DOSCAR.", "Set explicit EMIN and EMAX together with NEDOS ≥ 2001 so DOS meshes align across comparative calculations."],
    ["EMAX", "electronic", "Auto", "Real (eV)", "Upper energy boundary of the DOS evaluation grid in DOSCAR.", "Pair with EMIN and NEDOS to zoom into the valence/conduction band edges around E_F."],
    ["VOSKOWN", "electronic", "0", "0 | 1 (VWN interpolation)", "Switches between standard spin interpolation and Vosko–Wilk–Nusair (VWN) spin interpolation.", "Required (VOSKOWN = 1) when using PW91 or magnetic hybrids to ensure accurate spin-polarized correlation."],
    ["LH5", "electronic", ".FALSE.", ".TRUE. | .FALSE.", "Writes structured HDF5 output (vaspout.h5) for modern py4vasp and automated post-processing workflows.", "Requires VASP 6.4+ compiled with HDF5 support; dramatically speeds up band, DOS, and MD trajectory parsing."],
    ["LMAXPAW", "electronic", "-100 (auto)", "Integer (e.g. 2, 4, 6)", "Maximum angular momentum l evaluated inside the one-center PAW augmentation spheres.", "Leave at default (-100) unless diagnosing subtle PAW expansion issues in heavy f-elements."],

    // --- 2. Ionic Relaxation & Molecular Dynamics ---
    ["IBRION", "ionic_md", "-1 (or 0)", "-1 (static) | 0 (MD) | 1 (RMM-DIIS) | 2 (CG) | 3 (damped) | 5–6 (FD) | 7–8 (DFPT) | 44 (dimer)", "Selects how ions are updated: static SCF, geometry relaxation, AIMD, finite-difference phonons, DFPT, or dimer TS search.", "IBRION = 2 (Conjugate Gradient) is safest for rough starting geometries; IBRION = 1 converges faster near a minimum."],
    ["ISIF", "ionic_md", "2 (or 0 for MD)", "2 (ions) | 3 (ions+shape+vol) | 4 (ions+shape) | 7 (vol only)", "Controls whether stress tensor is calculated and which cell degrees of freedom relax.", "NEVER use ISIF = 3 on 2D slabs with vacuum—the vacuum box will collapse or expand uncontrollably! Use ISIF = 2 + lattice sweep."],
    ["NSW", "ionic_md", "0", "Integer, e.g. 0, 100, 5000", "Maximum number of ionic relaxation or molecular dynamics steps.", "Set NSW = 0 for single-point static SCF, DOS, and band-structure calculations."],
    ["EDIFFG", "ionic_md", "10 × EDIFF", "Negative (eV/Å force) | Positive (eV energy)", "Break condition for ionic relaxation. Negative values stop when all residual forces |F_i| < |EDIFFG|.", "Always prefer negative force tolerances (e.g. -0.01 or -0.005 eV/Å) over positive energy differences."],
    ["POTIM", "ionic_md", "0.5 (relax) / 1.0 (MD)", "Real (step scale or fs)", "Time step in femtoseconds (fs) for AIMD (IBRION=0), or trial step scaling / displacement (Å) for IBRION=1–3, 5–6.", "Use POTIM ≤ 0.5–1.0 fs if H atoms are present in AIMD to conserve energy; 1.5–2.0 fs works for heavier elements (Si, Mo)."],
    ["MDALGO", "ionic_md", "0", "0 (standard) | 1 (Andersen) | 2 (Nosé–Hoover) | 3 (Langevin) | 4 (NH chains) | 5 (CSVR)", "Selects the molecular dynamics thermostat/ensemble algorithm for IBRION = 0.", "Pair MDALGO = 3 (Langevin) with ISIF = 3 for NPT simulations using LANGEVIN_GAMMA and LANGEVIN_GAMMA_L."],
    ["TEBEG", "ionic_md", "0.0001", "Real (K), e.g. 300, 1000", "Initial simulation temperature (K) used to draw initial Maxwell–Boltzmann velocities.", "Set TEBEG = TEEND = 300 for constant-temperature NVT equilibration."],
    ["TEEND", "ionic_md", "TEBEG", "Real (K)", "Target final temperature (K) linearly ramped from TEBEG over NSW MD steps.", "Set TEEND > TEBEG to simulate controlled thermal melting or annealing ramps."],
    ["SMASS", "ionic_md", "-3", "-3 (NVE) | -2 (fixed v) | -1 (rescale) | ≥ 0 (Nosé mass)", "Controls velocities in standard MD or sets the Nosé–Hoover thermostat mass (SMASS = 0 auto-selects 40-step period).", "Check that the conserved energy E_tot does not drift monotonically; too small SMASS causes temperature oscillation."],
    ["NFREE", "ionic_md", "1", "1 | 2 (central diff) | 4", "Number of displacements per degree of freedom for finite-difference Hessians (IBRION=5, 6).", "Always set NFREE = 2 (central differences) to eliminate cubic anharmonic error in vibrational frequencies and elastic constants."],
    ["NBLOCK", "ionic_md", "1", "Integer", "Writes pair-correlation function and XDATCAR configuration every NBLOCK MD steps.", "Keep NBLOCK = 1 for accurate velocity autocorrelation (VACF) and VDOS post-processing."],
    ["LANGEVIN_GAMMA", "ionic_md", "0.0", "Real array (ps⁻¹) per species", "Atomic friction coefficients γ (ps⁻¹) for Langevin thermostat (MDALGO = 3).", "Values around 5–10 ps⁻¹ equilibrate temperature quickly without overdamping vibrational dynamics."],
    ["LANGEVIN_GAMMA_L", "ionic_md", "0.0", "Real (ps⁻¹)", "Lattice friction coefficient for Parrinello–Rahman NPT dynamics (MDALGO=3, ISIF=3).", "Must be > 0 alongside PMASS for stable constant-pressure NPT cell fluctuations."],
    ["PMASS", "ionic_md", "1000", "Real (a.m.u.)", "Fictitious mass assigned to lattice degrees of freedom in Parrinello–Rahman NPT dynamics.", "Too small PMASS causes rapid cell ringing; 100–1000 a.m.u. is typical depending on system size."],
    ["PSTRESS", "ionic_md", "0.0", "Real (kbar)", "Applies an isotropic external hydrostatic pressure (in kbar; 10 kbar = 1 GPa) to the stress tensor.", "Remember units are kbar, not GPa—for 5 GPa external pressure, set PSTRESS = 50."],
    ["ANDERSEN_PROB", "ionic_md", "0.0", "Real (0–1), e.g. 0.1–0.5", "Collision probability per atom per time step for the Andersen thermostat (MDALGO = 1).", "Values around 0.1–0.5 equilibrate temperature smoothly; too large values destroy time-correlation functions (diffusion/VDOS)."],
    ["LBLUEOUT", "ionic_md", ".FALSE.", ".TRUE. | .FALSE.", "Writes free-energy gradient information (λ, |Z|^{-1/2}, ∂A/∂ξ) to REPORT for Blue-Moon & slow-growth integration.", "Must be .TRUE. whenever integrating constrained MD reaction coordinates defined in ICONST."],
    ["INCREM", "ionic_md", "0.0", "Real array (Å/step or rad/step)", "Constant increment applied at each MD step to geometric coordinates marked with status 0 in ICONST (slow-growth).", "Choose very small increments (e.g. 0.0005 Å/step) so the system stays quasi-equilibrium along the reaction path."],

    // --- 3. Magnetism, SOC & DFT+U ---
    ["ISPIN", "magnetism", "1", "1 (non-spin-pol) | 2 (collinear spin-pol)", "Enables collinear spin-polarized DFT with separate spin-up and spin-down Kohn–Sham channels.", "Always initialize MAGMOM generously (e.g. 2–5 µB on 3d/4f atoms) so VASP escapes the zero-moment local extremum."],
    ["MAGMOM", "magnetism", "N*1.0", "Real list (1/atom collinear, 3/atom non-collinear)", "Initial local magnetic moment guess per atom (or 3D vector m_x m_y m_z when LNONCOLLINEAR=.TRUE.).", "When switching to LSORBIT=.TRUE., you MUST specify 3 numbers per atom (e.g. 0 0 3.0) or VASP will misread moments!"],
    ["NUPDOWN", "magnetism", "-1 (unconstrained)", "Real (N_up − N_down), e.g. 0, 2", "Fixes the total spin magnetic moment of the cell to a target integer or fractional value.", "Essential for mapping energy vs. magnetic moment curves or forcing exact singlet/triplet molecular spin states."],
    ["LNONCOLLINEAR", "magnetism", ".FALSE.", ".TRUE. | .FALSE.", "Enables 2-component spinor wavefunctions and non-collinear vector magnetization (requires vasp_ncl binary).", "Cannot run with vasp_std—you must invoke the vasp_ncl executable compiled without -DNGZhalf."],
    ["LSORBIT", "magnetism", ".FALSE.", ".TRUE. | .FALSE.", "Activates relativistic Spin–Orbit Coupling (SOC); automatically turns on LNONCOLLINEAR = .TRUE.", "Requires vasp_ncl, ISYM = -1 (or 0), 3-component MAGMOM, ~2× NBANDS, and LORBIT = 11 to inspect <S_x, S_y, S_z>."],
    ["SAXIS", "magnetism", "0 0 1", "3 reals (x y z)", "Sets the global spin quantization axis in Cartesian coordinates for SOC / MAE calculations.", "To compute out-of-plane vs. in-plane MAE, compare identical converged setups with SAXIS = 0 0 1 and SAXIS = 1 0 0."],
    ["GGA_COMPAT", "magnetism", ".TRUE.", ".TRUE. | .FALSE.", "Restores full lattice symmetry of gradient corrections in non-collinear runs when set to .FALSE.", "Recommended to set GGA_COMPAT = .FALSE. for ultra-precise MAE (µeV scale) with SOC."],
    ["LORBMOM", "magnetism", ".FALSE.", ".TRUE. | .FALSE.", "Prints atomic orbital angular momentum <L> projections inside OUTCAR under LSORBIT = .TRUE.", "Crucial for validating Bruno's relation between MAE and orbital-moment anisotropy Δm_L."],
    ["LDAU", "magnetism", ".FALSE.", ".TRUE. | .FALSE.", "Activates DFT+U Hubbard on-site Coulomb correction for localized d- or f-electrons.", "Always pair with LASPH = .TRUE. and LMAXMIX = 4 (d) or 6 (f)."],
    ["LDAUTYPE", "magnetism", "2", "1 (Liechtenstein U,J) | 2 (Dudarev U_eff=U-J) | 4", "Selects the DFT+U formalism; Type 2 (Dudarev) is rotationally invariant and uses only U_eff = U − J.", "LDAUTYPE = 2 is standard for oxides like NiO; Type 1 allows independent J when magnetic anisotropy depends on Hund's coupling."],
    ["LDAUL", "magnetism", "-1 per species", "Integer array (-1 off, 2=d, 3=f)", "Angular momentum quantum number l to which Hubbard U is applied for each species in POSCAR order.", "Order MUST strictly match the species order in POSCAR/POTCAR."],
    ["LDAUU", "magnetism", "0.0 per species", "Real array (eV)", "On-site Coulomb repulsion parameter U (eV) for each atomic species.", "Compare total energies ONLY across calculations using identical LDAUU/LDAUJ parameters."],
    ["LDAUJ", "magnetism", "0.0 per species", "Real array (eV)", "On-site exchange interaction parameter J (eV) for each atomic species.", "In Dudarev's LDAUTYPE = 2, only the difference (LDAUU − LDAUJ) enters the energy functional."],
    ["I_CONSTRAINED_M", "magnetism", "0", "0 | 1 (direction) | 2 (size+dir) | 4", "Applies a penalty functional to constrain local magnetic moment directions/magnitudes (with M_CONSTR and LAMBDA).", "Monitor the penalty energy E_p in OSZICAR—increase LAMBDA gradually until E_p vanishes cleanly."],

    // --- 4. Electric Field, Dipole, Potential & Doping ---
    ["LVHAR", "fields_doping", ".FALSE.", ".TRUE. | .FALSE.", "Writes the total local electrostatic potential (ionic + Hartree, excluding XC) to LOCPOT.", "Always use LVHAR = .TRUE. (NOT LVTOT) when computing work functions Φ = V_vac − E_F or band offsets!"],
    ["LVTOT", "fields_doping", ".FALSE.", ".TRUE. | .FALSE.", "Writes the full local potential including the exchange–correlation potential V_xc to LOCPOT.", "V_xc decays slowly into vacuum; prefer LVHAR = .TRUE. for clean flat vacuum plateaus."],
    ["LDIPOL", "fields_doping", ".FALSE.", ".TRUE. | .FALSE.", "Turns on dipole corrections to potential and total energy to eliminate spurious periodic slab dipole fields.", "Essential for asymmetric slabs, adsorbed molecules (CO/Ni), Janus 2D monolayers (MoSSe), and applied EFIELD."],
    ["IDIPOL", "fields_doping", "0", "1 (x) | 2 (y) | 3 (z) | 4 (all 3D)", "Direction along which dipole moment and electrostatic dipole corrections are evaluated.", "Set IDIPOL = 3 for 2D slabs/surfaces with vacuum along c; IDIPOL = 4 for isolated molecules in a 3D box."],
    ["DIPOL", "fields_doping", "Center of cell", "3 fractional coords, e.g. 0.5 0.5 0.5", "Specifies the center of charge / slab center of mass for dipole corrections and Berry-phase polarization.", "Center the slab at z = 0.5 and set DIPOL = 0.5 0.5 0.5 so the sawtooth discontinuity sits safely in mid-vacuum (z = 0)."],
    ["EFIELD", "fields_doping", "0.0", "Real (eV/Å)", "Applies a uniform external sawtooth electric field along IDIPOL (requires LDIPOL = .TRUE.).", "Check LOCPOT! Excessive EFIELD × L_vac pulls conduction states into the vacuum sawtooth notch (artificial field emission)."],
    ["NELECT", "fields_doping", "Neutral ZVAL sum", "Real (total electrons)", "Sets total electron number in the cell; deviations add a uniform compensating jellium background.", "Verify exact neutral N_0 from OUTCAR/POTCAR ZVAL first; Δe = n_2D × A_cell for 2D electrostatic carrier doping."],
    ["LCALCPOL", "fields_doping", ".FALSE.", ".TRUE. | .FALSE.", "Computes macroscopic electronic & ionic polarization via the Modern Theory of Polarization (Berry phase).", "System must remain insulating along the switching path; wrap polarization modulo the polarization quantum eR/Ω."],
    ["LPARD", "fields_doping", ".FALSE.", ".TRUE. | .FALSE.", "Evaluates band-decomposed partial charge density (PARCHG) for STM simulations and orbital visualization.", "Requires a converged WAVECAR (ISTART=1) and runs quickly in a single post-processing pass."],
    ["EINT", "fields_doping", "None", "2 reals (eV), e.g. -1.5 0.0", "Energy window relative to E_F (with NBMOD = -3) selecting states included in PARCHG for Tersoff–Hamann STM.", "Negative EINT samples occupied states (filled-state STM); positive EINT samples unoccupied conduction states."],
    ["NBMOD", "fields_doping", "0", "-3 (EINT rel. E_F) | -2 (EINT abs.) | >0 (IBAND)", "Controls how bands are selected when LPARD = .TRUE.", "Use NBMOD = -3 with EINT = -1.0 0.0 to simulate a −1.0 V sample-bias STM image directly."],
    ["IBAND", "fields_doping", "All bands", "Integer list, e.g. 20 21 22", "Explicit list of Kohn–Sham band indices included in partial charge density (LPARD = .TRUE.).", "Ideal for plotting isolated frontier VBM/CBM or molecular HOMO/LUMO orbitals."],
    ["LSEPB", "fields_doping", ".FALSE.", ".TRUE. | .FALSE.", "Writes separate PARCHG.bbbb.ALLK files for each selected band when LPARD = .TRUE.", "Set .TRUE. if you want individual band-resolved orbital isosurfaces rather than a summed charge density."],
    ["LSEPK", "fields_doping", ".FALSE.", ".TRUE. | .FALSE.", "Writes separate PARCHG files for each k-point when LPARD = .TRUE.", "Useful for isolating valley-specific K vs. Γ wavefunctions; generates many files on dense k-meshes."],

    // --- 5. van der Waals & Dispersion ---
    ["IVDW", "vdw", "0", "0 | 10 (D2) | 11 (D3-zero) | 12 (D3-BJ) | 20 (TS) | 202 (MBD)", "Adds empirical/many-body van der Waals dispersion corrections to semi-local DFT energies and forces.", "IVDW = 12 (Grimme DFT-D3 with Becke–Johnson damping) is the reliable workhorse for layered 2D materials and molecular adsorption."],
    ["LUSE_VDW", "vdw", ".FALSE.", ".TRUE. | .FALSE.", "Enables non-local van der Waals correlation functionals (vdW-DF, optB86b-vdW, rev-vdW-DF2).", "Requires the vdw_kernel.bindat kernel file in the run directory (or compiled-in kernel in VASP 6.x) and AGGAC = 0.0."],
    ["AGGAC", "vdw", "1.0", "Real (0.0 for vdW-DF)", "Scaling fraction of GGA correlation energy.", "Must be set to 0.0 when using non-local vdW-DF functionals (optB86b-vdW, vdW-DF2) to avoid double-counting correlation."],
    ["PARAM1", "vdw", "Functional-dep.", "Real", "First exchange parameter κ/μ for optB86b-vdW (0.1234) or optPBE-vdW.", "Double-check exact VASP Wiki parameters for your chosen vdW-DF variant."],
    ["PARAM2", "vdw", "Functional-dep.", "Real", "Second exchange parameter for optB86b-vdW (1.0) or vdW-DF.", "Always set together with GGA = MK and LUSE_VDW = .TRUE. for optB86b-vdW."],

    // --- 6. Hybrid Functionals ---
    ["LHFCALC", "hybrid", ".FALSE.", ".TRUE. | .FALSE.", "Activates Hartree–Fock exact exchange mixing for hybrid functionals (PBE0, HSE06, B3LYP).", "10×–100× more expensive than PBE; pre-converge WAVECAR with PBE first and restart with ISTART = 1."],
    ["HFSCREEN", "hybrid", "0.0", "Real (Å⁻¹), 0.2 for HSE06", "Range-separation screening parameter µ splitting short- and long-range Fock exchange.", "HFSCREEN = 0.2 with AEXX = 0.25 defines HSE06; HFSCREEN = 0.0 with AEXX = 0.25 defines PBE0."],
    ["AEXX", "hybrid", "0.25", "Real (0–1)", "Fraction of exact Hartree–Fock exchange mixed into the hybrid functional.", "Default 0.25 is used in both PBE0 and HSE06; 0.20 is used in B3LYP."],
    ["PRECFOCK", "hybrid", "Normal", "Low | Fast | Normal | Accurate", "Controls the FFT grid resolution used specifically for the Fock exchange operator.", "PRECFOCK = Fast cuts hybrid runtime by ~2×–3× with minimal (< 10 meV) impact on band gaps."],
    ["NKRED", "hybrid", "1", "Integer (e.g. 2)", "Downsamples the q-mesh for exact exchange by integer factor NKRED along each reciprocal axis.", "Only valid when the k-mesh is divisible by NKRED; check band-gap convergence vs. NKRED = 1."],
    ["TIME", "hybrid", "0.4", "Real (0.1–0.5)", "Trial time step for ALGO = Damped or All electronic minimization in hybrid runs.", "If ALGO = Damped diverges on narrow-gap systems, decrease TIME to 0.2."],

    // --- 7. GW, BSE, XAS & Optics ---
    ["LOPTICS", "gw_bse_opt", ".FALSE.", ".TRUE. | .FALSE.", "Computes frequency-dependent dielectric matrix ε(ω) in IPA and writes WAVEDER for GW/BSE.", "Must be .TRUE. in the exact-diagonalization DFT step (ALGO = Exact) immediately preceding G0W0 and BSE."],
    ["CSHIFT", "gw_bse_opt", "0.1", "Real (eV), e.g. 0.05–0.2", "Complex Lorentzian broadening η used in Kramers–Kronig transform of ε(ω).", "Smaller CSHIFT sharpens optical peaks but requires a denser k-mesh to avoid artificial spiky noise."],
    ["NOMEGA", "gw_bse_opt", "50", "Integer, e.g. 50–100", "Number of frequency grid points for GW polarizability and self-energy integration.", "Typically converge NOMEGA between 50 and 100 alongside ENCUTGW."],
    ["ENCUTGW", "gw_bse_opt", "2/3 × ENCUT", "Real (eV)", "Plane-wave cutoff for response functions χ(q,ω) and screened interaction W in GW/BSE.", "Quasiparticle band gaps converge slowly with (NBANDS, ENCUTGW)—test extrapolation vs. 1/ENCUTGW^(3/2)."],
    ["NBANDSO", "gw_bse_opt", "4", "Integer", "Number of highest occupied valence bands included in the Bethe–Salpeter (BSE) Hamiltonian.", "Increase NBANDSO and NBANDSV until the absorption spectrum over your target energy range stops shifting."],
    ["NBANDSV", "gw_bse_opt", "4", "Integer", "Number of lowest unoccupied conduction bands included in the Bethe–Salpeter (BSE) Hamiltonian.", "BSE matrix size scales as (N_k × NBANDSO × NBANDSV)²—memory grows rapidly with dense k-meshes!"],
    ["ANTIRES", "gw_bse_opt", "0", "0 (Tamm–Dancoff) | 2 (full beyond-TDA)", "Controls inclusion of resonant–antiresonant coupling in BSE calculations.", "ANTIRES = 0 (Tamm–Dancoff approximation) is standard for optical absorption; ANTIRES = 2 captures local-field/plasmon effects."],
    ["ICORELEVEL", "gw_bse_opt", "0", "0 | 1 (initial-state) | 2 (final-state core hole)", "Activates core-level shift and X-ray absorption spectroscopy (XAS) core-hole approximation.", "For ICORELEVEL = 2, use a sufficiently large supercell (≥ 10 Å between periodic core holes) to prevent image interaction."],
    ["CLNT", "gw_bse_opt", "1", "Integer (species index)", "Species index in POSCAR on which the core hole is created for XAS (ICORELEVEL = 2).", "Atom #1 of species CLNT receives the excited core hole."],
    ["CLN", "gw_bse_opt", "1", "Integer (principal qn n)", "Principal quantum number n of the excited core electron (1 for K-edge 1s, 2 for L-edge 2p).", "Match CLN and CLL to the desired XAS edge: K-edge uses CLN=1, CLL=0."],
    ["CLL", "gw_bse_opt", "0", "Integer (0=s, 1=p, 2=d)", "Angular momentum quantum number l of the excited core state.", "Use CLL = 0 for K-edge (1s) and CLL = 1 for L_{2,3}-edge (2p)."],
    ["CLZ", "gw_bse_opt", "1.0", "Real (0.5–1.0)", "Core-hole charge removed from the selected core orbital (1.0 full core hole, 0.5 Slater transition state).", "Set CH_LSPEC = .TRUE. alongside CLZ = 1.0 to compute the dipole XAS absorption spectrum."],
    ["CH_LSPEC", "gw_bse_opt", ".FALSE.", ".TRUE. | .FALSE.", "Computes the X-ray absorption spectrum (XANES) using the supercell core-hole method.", "Increase NBANDS and k-mesh density in the supercell to resolve fine near-edge XANES features."],
    ["ALGO_CRPA", "gw_bse_opt", "ALGO=CRPA", "CRPA | CRPA0", "Constrained Random-Phase Approximation driver computing first-principles Hubbard U and Hund's J.", "Define correlated subspace carefully via NTARTGET_STATES or LOCPROJ to disentangle target d/f bands."],
    ["LOCPROJ", "gw_bse_opt", "None", "String, e.g. 1 : d : Pr", "Projects Bloch states onto localized atomic orbitals for DFT+DMFT (TRIQS/PLO) and cRPA.", "Check projection overlaps in LOCPROJ output to ensure the correlated manifold is cleanly spanned."],
    ["NBANDSGW", "gw_bse_opt", "Auto", "Integer", "Number of Kohn–Sham orbitals whose quasiparticle energies are updated in GW calculations.", "Keep large enough to cover all valence and low-lying conduction bands needed for subsequent BSE or optical spectra."],
    ["LSPECTRAL", "gw_bse_opt", ".TRUE.", ".TRUE. | .FALSE.", "Uses fast spectral Hilbert-transform evaluation of polarizability χ(q,ω) in GW routines.", "Keep .TRUE. for dramatic speedup; requires a sufficiently dense NOMEGA grid to avoid aliasing."],
    ["KPOINT_BSE", "gw_bse_opt", "-1 0 0 0", "4 integers (k_idx, qx, qy, qz)", "Selects finite momentum transfer q for momentum-resolved BSE exciton dispersion and EELS.", "Default -1 evaluates optical limit q → 0; specify a k-point index from IBZKPT for indirect/finite-q excitons."],
    ["OMEGAMAX", "gw_bse_opt", "Auto", "Real (eV), e.g. 25–80", "Upper photon energy cutoff (eV) for frequency-dependent dielectric spectra and BSE optical transitions.", "For Core-BSE XAS (e.g. Li 1s K-edge at ~60 eV), raise OMEGAMAX well above the core-level edge!"],
    ["NBSEEIG", "gw_bse_opt", "0", "Integer, e.g. 10–50", "Number of lowest excitonic eigenstates written to BSEFATBAND for k-space exciton fat-band analysis.", "Request only the target lowest excitons (10–50) to keep BSEFATBAND file size manageable."],
    ["CH_NEDOS", "gw_bse_opt", "1000", "Integer, e.g. 2000", "Number of energy grid points used when evaluating supercell core-hole XAS spectra (CH_LSPEC = .TRUE.).", "Increase to 2000–3000 for crisp near-edge XANES peak resolution."],
    ["CH_SIGMA", "gw_bse_opt", "0.3", "Real (eV)", "Broadening width modeling core-hole lifetime and instrumental resolution in supercell XAS (CH_LSPEC).", "Adjust CH_SIGMA (typically 0.2–0.5 eV) to match experimental synchrotron beamline resolution."],

    // --- 8. Linear Response, NMR, Phonons & Electron-Phonon ---
    ["LEPSILON", "response_ph", ".FALSE.", ".TRUE. | .FALSE.", "Computes macroscopic static dielectric tensor ε_∞, Born effective charges Z*, and piezoelectric tensor via DFPT.", "Requires an insulating system (ISMEAR = 0, small SIGMA, EDIFF ≤ 1E-8) and is needed for polar LO–TO phonon splitting."],
    ["LCALCEPS", "response_ph", ".FALSE.", ".TRUE. | .FALSE.", "Evaluates dielectric, Born charge, and piezoelectric tensors via finite electric fields (PEAD method).", "Alternative to LEPSILON that also works with hybrid functionals and DFT+U."],
    ["LPEAD", "response_ph", ".FALSE.", ".TRUE. | .FALSE.", "Uses perturbation expression after discretization (PEAD) to compute derivative of cell-periodic orbitals ∂u/∂k.", "Often enabled with LEPSILON or LCALCEPS for accurate macroscopic dielectric response."],
    ["LCHIMAG", "response_ph", ".FALSE.", ".TRUE. | .FALSE.", "Activates linear-response GIPAW NMR chemical shielding tensor calculations.", "Requires strict convergence (EDIFF = 1E-10, PREC = Accurate) and dense k-mesh for accurate chemical shifts δ."],
    ["DQ", "response_ph", "0.001", "Real (Å⁻¹)", "Finite q-vector step size used in the finite-difference magnetic field perturbation for NMR (LCHIMAG).", "Keep default 0.001 unless testing numerical stability of shielding tensors."],
    ["ICHIBARE", "response_ph", "1", "1 | 2 | 3", "Selects the k-space order of finite differences used to compute magnetic susceptibility χ_bare in NMR.", "Default 1 is well-tested; verify convergence against k-point mesh density."],
    ["LNMR_SYM_RED", "response_ph", ".TRUE.", ".TRUE. | .FALSE.", "Uses crystal symmetry to reduce the number of required linear-response perturbations in NMR calculations.", "Keep .TRUE. for efficiency; disable only when debugging subtle symmetry warnings."],
    ["LNICSALL", "response_ph", ".FALSE.", ".TRUE. | .FALSE.", "Evaluates Nucleus-Independent Chemical Shifts (NICS) across a full 3D grid during LCHIMAG = .TRUE. NMR runs.", "Great for mapping 3D aromatic ring-current isosurfaces; use NUCIND + POSNICS for fast point probes."],
    ["ELPH_RUN", "response_ph", ".FALSE.", ".TRUE. | .FALSE.", "Master switch in VASP 6.5+ activating first-principles electron–phonon calculations (ZPR, mobility, conductivity).", "Requires phelel_params.hdf5 generated via phelel/VASP supercell displacements and HDF5-enabled VASP 6.5+."],
    ["ELPH_MODE", "response_ph", "transport", "transport | zpre | ... ", "Selects high-level preset for electron–phonon workflow (bandgap ZPR vs. Boltzmann transport).", "Combine with ELPH_KSPACING_DENSE or dense KPOINTS_ELPH for converged scattering integrals."],
    ["ELPH_TRANSPORT", "response_ph", ".FALSE.", ".TRUE. | .FALSE.", "Computes Boltzmann transport electrical conductivity σ(T), carrier mobility µ(T), Seebeck S(T), and ZT.", "Requires dense electron/phonon sampling and accurate chemical potential / carrier doping setup (ELPH_SELFEN_CARRIER_DEN)."],
    ["ELPH_SELFEN_FAN", "response_ph", ".TRUE.", ".TRUE. | .FALSE.", "Includes the Fan–Migdal electron–phonon self-energy contribution to bandgap renormalization.", "Must be combined with ELPH_SELFEN_DW = .TRUE. for complete Allen–Heine–Cardona ZPR."],
    ["ELPH_SELFEN_DW", "response_ph", ".TRUE.", ".TRUE. | .FALSE.", "Includes the Debye–Waller self-energy term in perturbative electron–phonon bandgap renormalization.", "Omitting the Debye–Waller term produces unphysically large or wrong-sign gap shifts!"],
    ["ELPH_NBANDS", "response_ph", "Auto", "Integer", "Number of electronic bands summed over in electron–phonon self-energy and ZPR calculations.", "Check ZPR convergence vs. ELPH_NBANDS—empty bands well above the CBM contribute to the Fan–Migdal sum."],
    ["ELPH_KSPACING_DENSE", "response_ph", "0.5", "Real (Å⁻¹)", "Dense k-point spacing used for Brillouin-zone integration of electron–phonon scattering rates.", "Transport mobility µ(T) requires very fine sampling around band extrema; refine until σ(T) plateaus."],
    ["ELPH_SELFEN_CARRIER_DEN", "response_ph", "0.0", "Real array (cm⁻³)", "Target electron (negative) or hole (positive) doping concentration (cm⁻³) for Boltzmann transport calculations.", "Allows scanning mobility and Seebeck coefficient across n-type and p-type doping levels in one VASP 6.5 run."],
    ["ELPH_POT_GENERATE", "response_ph", ".FALSE.", ".TRUE. | .FALSE.", "Writes local and PAW one-center potential derivatives into vaspout.h5 for phelel supercell generation.", "Run with LH5 = .TRUE. and identical ENCUT/PREC across perfect and displaced supercells."],
    ["ELPH_SELFEN_TEMPS", "response_ph", "0 100 ... 500", "Real array (K)", "List of temperatures (K) at which electron–phonon self-energies, ZPR, and Boltzmann transport are evaluated.", "Include 0 K to extract pure Zero-Point Renormalization alongside room-temperature 300 K values."],
    ["ELPH_SELFEN_DELTA", "response_ph", "0.01", "Real array (eV)", "Complex Lorentzian broadening η used in the Fan–Migdal electron–phonon self-energy denominator.", "Test small broadening values (0.01–0.05 eV) together with dense k/q meshes for clean convergence."],

    // --- 9. MLFF, NEB & Wannier90 ---
    ["ML_LMLFF", "mlff_w90", ".FALSE.", ".TRUE. | .FALSE.", "Master flag activating VASP's built-in on-the-fly Machine-Learned Force Field (MLFF) engine.", "Always specify ML_MODE (train, refit, or run) explicitly in VASP 6.4+ rather than relying on deprecated ML_ISTART."],
    ["ML_MODE", "mlff_w90", "train", "train | refit | refitbayesian | run | select", "Selects MLFF workflow stage: on-the-fly active learning (train), hyperparameter refit, or fast production MD (run).", "Copy ML_ABN → ML_AB before running ML_MODE = refit, and ML_FFN → ML_FF before ML_MODE = run."],
    ["ML_RCUT1", "mlff_w90", "8.0", "Real (Å), e.g. 6.0–10.0", "Cutoff radius for the 2-body (radial) SOAP descriptor in MLFF.", "Increase slightly for systems with strong medium-range electrostatics; impacts memory and training speed."],
    ["ML_RCUT2", "mlff_w90", "5.0", "Real (Å), e.g. 4.0–6.0", "Cutoff radius for the 3-body (angular) descriptor in MLFF.", "Keep ML_RCUT2 ≤ ML_RCUT1; 5.0 Å is optimal for most covalent and metallic systems."],
    ["ML_SION1", "mlff_w90", "0.5", "Real (Å), e.g. 0.3–0.7", "Gaussian broadening width of atomic distributions for the 2-body radial descriptor.", "Tune during ML_MODE = refit to minimize validation force RMSE."],
    ["ML_SION2", "mlff_w90", "0.5", "Real (Å), e.g. 0.3–0.7", "Gaussian broadening width for the 3-body angular descriptor.", "Often tuned together with ML_SION1 and ML_W1 during MLFF hyperparameter optimization."],
    ["ML_W1", "mlff_w90", "0.1", "Real (0–1)", "Weight of the 2-body radial descriptor relative to the 3-body angular descriptor (w_2 = 1 − ML_W1).", "Lower ML_W1 emphasizes angular bonding (crucial for directional covalent crystals like Si and water)."],
    ["ML_MB", "mlff_w90", "1500", "Integer, e.g. 1500–4000", "Maximum number of local reference configurations stored per chemical species in ML_AB.", "Increase ML_MB if a multi-phase or high-temperature run hits the local configuration ceiling."],
    ["ML_CTIFOR", "mlff_w90", "0.002", "Real (eV/Å)", "Initial Bayesian force-error threshold triggering an ab initio DFT step during on-the-fly MLFF training.", "With automatic threshold updating (ML_ICRITERIA = 1), ML_CTIFOR adapts automatically during training."],
    ["IMAGES", "mlff_w90", "0", "Integer (e.g. 5 or 7)", "Number of intermediate elastic-band images (excluding 00 and N+1 endpoints) for NEB / CI-NEB.", "Total MPI ranks MUST be an exact multiple of IMAGES; place endpoint structures in 00/ and (IMAGES+1)/ folders."],
    ["SPRING", "mlff_w90", "-5.0", "Real (eV/Å²), e.g. -5.0", "Nudged Elastic Band spring constant; negative values enable nudging (perpendicular forces + tangent springs).", "Keep SPRING = -5.0; pair with VTST LCLIMB = .TRUE. to drive the highest-energy image directly onto the saddle point."],
    ["LCLIMB", "mlff_w90", ".FALSE.", ".TRUE. | .FALSE.", "Enables Climbing-Image NEB (requires VASP compiled with VTST tools) to pinpoint exact transition-state barrier E_a.", "Verify your VASP binary includes VTST—otherwise LCLIMB is silently ignored!"],
    ["ICHAIN", "mlff_w90", "0", "0 (NEB) | 2 (Dimer) | 3 (Lanczos)", "Selects the transition-state chain/saddle method when using VTST tools.", "Standard VASP 6.x also provides built-in improved dimer via IBRION = 44 without external VTST patches."],
    ["LWANNIER90", "mlff_w90", ".FALSE.", ".TRUE. | .FALSE.", "Activates VASP2WANNIER90 interface to generate wannier90.mmn, .amn, and .eig overlap/projection matrices.", "Requires VASP compiled with -DVASP2WANNIER90 and a well-tuned wannier90.win file in the run directory."],
    ["LWRITE_MMN_AMN", "mlff_w90", ".TRUE.", ".TRUE. | .FALSE.", "Writes the overlap (.mmn) and initial projection (.amn) files required by wannier90.x.", "Keep .TRUE. during the dense uniform k-grid NSCF Wannierization step; pair with ISYM = -1."],
    ["LWRITE_UNK", "mlff_w90", ".FALSE.", ".TRUE. | .FALSE.", "Writes periodic Bloch wavefunctions UNK* for real-space Wannier function plotting.", "Generates large files; only enable when visualizing MLWF isosurfaces in VESTA/XCrySDen."],
    ["LWRITE_SPN", "mlff_w90", ".FALSE.", ".TRUE. | .FALSE.", "Writes spin matrix elements wannier90.spn needed for spin Berry curvature and Spin Hall conductivity.", "Requires LSORBIT = .TRUE. (vasp_ncl) and Wannier90 v3.x / WannierBerri post-processing."],
    ["ICONST", "mlff_w90", "File", "Input file (R/A/T/S rows)", "External file defining internal coordinates and constraints for Blue-Moon ensemble, slow-growth, and metadynamics.", "Status flag 0 enforces holonomic constraint (Blue-Moon); status 4/5 drives biased metadynamics or slow-growth."],
    ["PENALTYPOT", "mlff_w90", "File", "Input file", "External file configuring harmonic umbrella/penalty potentials along collective variables defined in ICONST.", "Verify coordinate indices in ICONST match exact 1-based atom ordering in POSCAR."]
  ];

  const TAGS_MAP = {};
  const TAGS_LIST = RAW_TAGS.map(([tag, category, defaultVal, values, summary, pitfall]) => {
    const cleanWiki = tag === "ALGO_CRPA" ? "ALGO" : tag;
    const entry = {
      tag,
      category,
      defaultVal,
      values,
      summary,
      pitfall,
      wikiUrl: `https://www.vasp.at/wiki/index.php/${encodeURIComponent(cleanWiki)}`,
      lessons: [] // populated dynamically by VaspTutorialView from loaded chapters
    };
    TAGS_MAP[tag.toUpperCase()] = entry;
    return entry;
  });

  function lookupTag(rawToken) {
    if (!rawToken) return null;
    const key = String(rawToken).trim().toUpperCase().replace(/[^A-Z0-9_]/g, "");
    if (TAGS_MAP[key]) return TAGS_MAP[key];
    // Handle compound tokens like ALGO=BSE -> ALGO
    const left = String(rawToken).split("=")[0].trim().toUpperCase().replace(/[^A-Z0-9_]/g, "");
    return TAGS_MAP[left] || null;
  }

  function getCategoryMeta(catId) {
    return CATEGORIES.find(c => c.id === catId) || { id: catId, label: catId, icon: "🏷️" };
  }

  global.VASP_TAG_DICTIONARY = {
    CATEGORIES,
    TAGS_LIST,
    TAGS_MAP,
    lookupTag,
    getCategoryMeta
  };
})(typeof window !== "undefined" ? window : globalThis);
