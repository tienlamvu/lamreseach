// ============================================================================
// VASP Tutorial Hub — Curriculum Data Track D: Chapter 18 Applied Lab Workflows
// Module: vaspTutorialLabCh18.js (v420)
// 6 complete hands-on lab protocols for 2D Materials, Janus Monolayers, SOC/Rashba,
// EFIELD + LOCPOT safety, Electrostatic Carrier Doping (with embedded live
// 2D NELECT Calculator Widget), 2D NVT AIMD, and VASP -> Wannier90 -> Tight-Binding.
// ============================================================================

(function (global) {
  "use strict";

  // ---------- Embedded Interactive 2D Carrier Doping (NELECT) Calculator Widget ----------
  const NELECT_PRESETS = {
    mosse:    { name: "Janus MoSSe (1×1)",   a: 3.240, b: 3.240, gamma: 120, n0: 26, zvalNote: "Mo_pv(14) + S(6) + Se(6) = 26 e⁻" },
    mosi2n2p2:{ name: "Janus MoSi₂N₂P₂ (1×1)", a: 3.165, b: 3.165, gamma: 120, n0: 42, zvalNote: "Mo_pv(14) + 2×Si(4) + 2×N(5) + 2×P(5) = 42 e⁻" },
    mos2:     { name: "2H-MoS₂ (1×1)",       a: 3.184, b: 3.184, gamma: 120, n0: 26, zvalNote: "Mo_pv(14) + 2×S(6) = 26 e⁻" },
    graphene: { name: "Graphene (1×1)",      a: 2.467, b: 2.467, gamma: 120, n0: 8,  zvalNote: "2×C(4) = 8 e⁻" }
  };

  const NELECT_STATE = {
    preset: "mosse",
    a: 3.240,
    b: 3.240,
    gamma: 120,
    n0: 26,
    n2d: 3.0,        // in units of 10^14 cm^-2
    carrier: "hole"  // "hole" (p-type, remove e-) | "electron" (n-type, add e-)
  };

  function _computeNelectMetrics() {
    const a = Math.max(0.5, Number(NELECT_STATE.a) || 3.24);
    const b = Math.max(0.5, Number(NELECT_STATE.b) || 3.24);
    const gRad = ((Number(NELECT_STATE.gamma) || 120) * Math.PI) / 180;
    const areaA2 = Math.abs(a * b * Math.sin(gRad));         // Å²
    const areaCm2 = areaA2 * 1e-16;                          // cm²
    const n2dVal = Math.max(0, Number(NELECT_STATE.n2d) || 0); // ×10^14 cm^-2
    const deltaE = n2dVal * 1e14 * areaCm2;                  // electrons per unit cell
    const n0 = Math.max(1, Number(NELECT_STATE.n0) || 26);
    const nelect = NELECT_STATE.carrier === "hole" ? (n0 - deltaE) : (n0 + deltaE);
    const signStr = NELECT_STATE.carrier === "hole" ? "−" : "+";
    const chargeTag = NELECT_STATE.carrier === "hole" ? "p-type (hole doping)" : "n-type (electron doping)";
    return { a, b, gamma: Number(NELECT_STATE.gamma) || 120, areaA2, n0, n2dVal, deltaE, nelect, signStr, chargeTag };
  }

  function _buildNelectSnippet(m) {
    return `# ${m.chargeTag}: n_2D = ${m.n2dVal.toFixed(2)} x 10^14 cm^-2  (A_cell = ${m.areaA2.toFixed(3)} A^2)
# Neutral N_0 = ${m.n0.toFixed(4)} e-  |  Delta_e = ${m.signStr}${m.deltaE.toFixed(5)} e-/cell
NELECT = ${m.nelect.toFixed(5)}
ISPIN  = 2          # Always enable spin polarization to detect Stoner magnetism!
IDIPOL = 3          # Recommended for 2D slabs with compensating jellium background
LDIPOL = .TRUE.`;
  }

  function renderVaspNelectWidget() {
    const m = _computeNelectMetrics();
    const snippet = _buildNelectSnippet(m);
    const pNote = NELECT_PRESETS[NELECT_STATE.preset]?.zvalNote || "Sum of POTCAR ZVAL × atom counts in POSCAR";
    return `
      <div class="vtut-widget-card vtut-nelect-card" id="vtut-sec-widget">
        <div class="vtut-widget-hd">
          <div>
            <div class="vtut-widget-title">🔋 Interactive 2D Doping &amp; <code>NELECT</code> Calculator</div>
            <div class="vtut-widget-sub">Convert target areal carrier density $n_{\\text{2D}}$ ($10^{14}\\,\\text{cm}^{-2}$) and unit-cell area $A_{\\text{cell}}$ into exact VASP <code>NELECT</code>.</div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-xs" onclick="VaspNelectCalc.copySnippet()">📋 Copy INCAR Block</button>
            <button type="button" class="btn btn-primary btn-xs" onclick="VaspNelectCalc.sendToVaspAn()">⚡ Apply to VaspAn</button>
          </div>
        </div>

        <div class="vtut-nelect-presets">
          ${Object.entries(NELECT_PRESETS).map(([k, p]) => `
            <button type="button" class="vtut-flt-chip ${NELECT_STATE.preset === k ? "active" : ""}" onclick="VaspNelectCalc.applyPreset('${k}')">${p.name}</button>
          `).join("")}
        </div>

        <div class="vtut-nelect-grid">
          <label class="vtut-nelect-fld">
            <span>Lattice $a$ (Å)</span>
            <input type="number" id="vtut-nel-a" step="0.005" min="1" value="${m.a}" oninput="VaspNelectCalc.update()" />
          </label>
          <label class="vtut-nelect-fld">
            <span>Lattice $b$ (Å)</span>
            <input type="number" id="vtut-nel-b" step="0.005" min="1" value="${m.b}" oninput="VaspNelectCalc.update()" />
          </label>
          <label class="vtut-nelect-fld">
            <span>Angle $\\gamma$ (°)</span>
            <input type="number" id="vtut-nel-g" step="1" min="30" max="150" value="${m.gamma}" oninput="VaspNelectCalc.update()" />
          </label>
          <label class="vtut-nelect-fld">
            <span>Neutral $N_0$ ($e^-$)</span>
            <input type="number" id="vtut-nel-n0" step="1" min="1" value="${m.n0}" oninput="VaspNelectCalc.update()" />
          </label>
          <label class="vtut-nelect-fld">
            <span>Doping $n_{\\text{2D}}$ ($\\times 10^{14}\\,\\text{cm}^{-2}$)</span>
            <input type="number" id="vtut-nel-n2d" step="0.1" min="0" max="20" value="${m.n2dVal}" oninput="VaspNelectCalc.update()" />
          </label>
          <label class="vtut-nelect-fld">
            <span>Carrier Type</span>
            <select id="vtut-nel-type" onchange="VaspNelectCalc.update()">
              <option value="hole" ${NELECT_STATE.carrier === "hole" ? "selected" : ""}>Hole (p-type, −Δe)</option>
              <option value="electron" ${NELECT_STATE.carrier === "electron" ? "selected" : ""}>Electron (n-type, +Δe)</option>
            </select>
          </label>
        </div>

        <div class="vtut-nelect-note">POTCAR reference: <code>${pNote}</code></div>

        <div class="vtut-nelect-results" id="vtut-nel-results">
          <div class="vtut-nel-kpi">
            <span>2D Cell Area $A_{\\text{cell}}$</span>
            <strong id="vtut-nel-out-area">${m.areaA2.toFixed(3)} Å²</strong>
          </div>
          <div class="vtut-nel-kpi">
            <span>Carrier Shift $\\Delta e$</span>
            <strong id="vtut-nel-out-de">${m.signStr}${m.deltaE.toFixed(5)} e⁻/cell</strong>
          </div>
          <div class="vtut-nel-kpi is-accent">
            <span>Exact VASP <code>NELECT</code></span>
            <strong id="vtut-nel-out-nelect">${m.nelect.toFixed(5)}</strong>
          </div>
        </div>

        <pre id="vtut-nel-snippet" class="vtut-code-pre vtut-rm-pre">${snippet}</pre>
      </div>
    `;
  }

  function _refreshNelectDom() {
    const m = _computeNelectMetrics();
    const elArea = document.getElementById("vtut-nel-out-area");
    const elDe = document.getElementById("vtut-nel-out-de");
    const elNe = document.getElementById("vtut-nel-out-nelect");
    const elPre = document.getElementById("vtut-nel-snippet");
    if (elArea) elArea.textContent = `${m.areaA2.toFixed(3)} Å²`;
    if (elDe) elDe.textContent = `${m.signStr}${m.deltaE.toFixed(5)} e⁻/cell`;
    if (elNe) elNe.textContent = m.nelect.toFixed(5);
    if (elPre) elPre.textContent = _buildNelectSnippet(m);
  }

  global.VaspNelectCalc = {
    state: NELECT_STATE,
    applyPreset(key) {
      const p = NELECT_PRESETS[key];
      if (!p) return;
      NELECT_STATE.preset = key;
      NELECT_STATE.a = p.a;
      NELECT_STATE.b = p.b;
      NELECT_STATE.gamma = p.gamma;
      NELECT_STATE.n0 = p.n0;
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      setVal("vtut-nel-a", p.a);
      setVal("vtut-nel-b", p.b);
      setVal("vtut-nel-g", p.gamma);
      setVal("vtut-nel-n0", p.n0);
      document.querySelectorAll(".vtut-nelect-presets .vtut-flt-chip").forEach(btn => {
        btn.classList.toggle("active", btn.textContent.trim() === p.name);
      });
      const noteEl = document.querySelector(".vtut-nelect-note code");
      if (noteEl) noteEl.textContent = p.zvalNote;
      _refreshNelectDom();
    },
    update() {
      const getVal = (id, fb) => { const el = document.getElementById(id); return el ? el.value : fb; };
      NELECT_STATE.a = Number(getVal("vtut-nel-a", NELECT_STATE.a));
      NELECT_STATE.b = Number(getVal("vtut-nel-b", NELECT_STATE.b));
      NELECT_STATE.gamma = Number(getVal("vtut-nel-g", NELECT_STATE.gamma));
      NELECT_STATE.n0 = Number(getVal("vtut-nel-n0", NELECT_STATE.n0));
      NELECT_STATE.n2d = Number(getVal("vtut-nel-n2d", NELECT_STATE.n2d));
      NELECT_STATE.carrier = String(getVal("vtut-nel-type", NELECT_STATE.carrier));
      _refreshNelectDom();
    },
    async copySnippet() {
      const txt = _buildNelectSnippet(_computeNelectMetrics());
      try {
        await navigator.clipboard.writeText(txt);
        if (typeof global.showToast === "function") global.showToast("📋 Copied exact NELECT INCAR block!", "success");
      } catch (_) {}
    },
    sendToVaspAn() {
      const m = _computeNelectMetrics();
      const dNe = NELECT_STATE.carrier === "hole" ? -m.deltaE : m.deltaE;
      if (global.VaspTutorial && typeof global.VaspTutorial.openLessonInVaspAn === "function") {
        global.VaspTutorial.openLessonInVaspAn("ch18-part4");
        setTimeout(() => {
          if (global.VASPAN_APP && global.VASPAN_APP.state && global.VASPAN_APP.state.config) {
            global.VASPAN_APP.state.config.DELTA_NELECT = Number(dNe.toFixed(4));
            global.VASPAN_APP.state.config.ISPIN = 2;
            if (typeof global.VASPAN_APP.renderAll === "function") global.VASPAN_APP.renderAll();
          }
        }, 180);
      }
    }
  };
  global.renderVaspNelectWidget = renderVaspNelectWidget;

  // ---------- Chapter 18 Data (6 Complete Lab Protocols) ----------
  const CHAPTER_18_LAB = [
    {
      id: "ch18",
      number: 18,
      track: "lab",
      trackLabel: "Track D · Applied Lab Workflows",
      title: "Applied 2D Materials, Spintronics, External Fields & Wannier90",
      shortTitle: "Applied 2D & Spintronics Lab",
      icon: "🔬",
      summary: "Production research recipes for 2D Janus monolayers (MoSSe / MoSi₂N₂P₂), SOC/Rashba spin–valley physics, vertical EFIELD + LOCPOT safety, NELECT doping, NVT AIMD, and VASP → Wannier90 → Tight-Binding.",
      officialUrl: "",
      lessons: [
        // --------------------------------------------------------------------
        // PART 1: 2D MONOLAYERS & JANUS STANDARD PROTOCOL
        // --------------------------------------------------------------------
        {
          id: "ch18-part1",
          partNum: 1,
          title: "Part 1: 2D Monolayers & Janus Materials Protocol (MoSSe / MoSi₂N₂P₂)",
          shortTitle: "1. 2D & Janus Standard Protocol",
          difficulty: "Applied Lab",
          estTime: "30 min",
          vaspReq: "VASP 6.x · vasp_std · IVDW=12 · Dipole Corr.",
          officialUrl: "",
          materials: ["MoSSe", "MoSi2N2P2", "Janus", "2D", "Work-Function"],
          tags: ["ISIF", "IBRION", "IVDW", "IDIPOL", "LDIPOL", "DIPOL", "LVHAR", "EDIFFG"],
          objectives: [
            "Construct clean periodic 2D monolayer cells ($L_z \\ge 20\\text{–}25\\,\\text{Å}$ vacuum, slab centered strictly at $z = 0.50$) with $\\Gamma$-centered $N_a \\times N_b \\times 1$ `KPOINTS`.",
            "Optimize the in-plane lattice constant $a_0$ safely without collapsing the vacuum box using fixed-$c$ `ISIF = 2` lattice sweeps (never raw `ISIF = 3`!).",
            "Eliminate spurious periodic electric fields of out-of-plane asymmetric **Janus monolayers** (MoSSe, MoSi₂N₂P₂) via `IDIPOL = 3`, `LDIPOL = .TRUE.`, `DIPOL = 0.5 0.5 0.5`, and extract $\\Phi_{\\text{top}}$, $\\Phi_{\\text{bottom}}$, and the intrinsic dipole potential step $\\Delta\\Phi$ from `LOCPOT` (`LVHAR = .TRUE.`)."
          ],
          physicsHtml: `
            <p>Breaking out-of-plane mirror symmetry ($M_z$) in a Janus 2D monolayer such as <strong>MoSSe</strong> or <strong>MoSi₂N₂P₂</strong> creates an intrinsic permanent vertical dipole moment $p_z$ pointing from the less electronegative face (Se or P) toward the more electronegative face (S or N). Under periodic boundary conditions, this dipole generates a crisp electrostatic potential step $\\Delta\\Phi$ across the monolayer that directly splits the top and bottom surface work functions:</p>
            <div class="vtut-eq" data-tex="\\Delta\\Phi = \\Phi_{\\text{S}} - \\Phi_{\\text{Se}} = \\frac{e\\,p_z}{\\varepsilon_0\\,A_{\\text{cell}}}, \\qquad \\Phi_{\\text{top/bot}} = \\bar{V}_{\\text{vac}}^{\\text{top/bot}} - E_F"></div>
            <p>Enabling <code>IDIPOL = 3</code>, <code>LDIPOL = .TRUE.</code>, and <code>DIPOL = 0.5 0.5 0.5</code> introduces a compensating planar dipole sheet precisely at the vacuum boundary ($z = 0$), restoring two perfectly flat vacuum plateaus in <code>LOCPOT</code> (<code>LVHAR = .TRUE.</code>)!</p>
          `,
          files: {
            INCAR: `# Ch.18 Part 1 — 2D Janus MoSSe Standard Protocol (Fixed-c Relax + Intrinsic Dipole)
SYSTEM  = Janus_MoSSe_2D_Protocol
PREC    = Accurate
ENCUT   = 500
EDIFF   = 1E-7
IBRION  = 2          # Conjugate-gradient ionic relaxation
ISIF    = 2          # CRITICAL: Keep vacuum c = 22 A fixed! (Sweep a_0 via script below)
NSW     = 100
EDIFFG  = -0.005     # Tight force convergence (5 meV/A)
ISMEAR  = 0
SIGMA   = 0.05
IVDW    = 12         # Grimme DFT-D3(BJ) dispersion (essential for 2D bilayers/heterostructures)
IDIPOL  = 3          # Out-of-plane z dipole correction for broken M_z Janus symmetry
LDIPOL  = .TRUE.     # Cancel artificial periodic electric field in vacuum!
DIPOL   = 0.5 0.5 0.5  # Slab centered at z = 0.5 -> dipole step sits safely at z = 0
LVHAR   = .TRUE.     # Write Hartree + ionic LOCPOT for exact Phi_S, Phi_Se & Delta_Phi
LWAVE   = .TRUE.     # Save converged WAVECAR for Part 2 (SOC) & Part 3 (EFIELD)
LCHARG  = .TRUE.`,
            POSCAR: `2D Janus MoSSe Monolayer (P3m1, a = 3.240 A, 22 A vacuum, centered at z = 0.50)
 1.0
  3.240000  0.000000  0.000000
 -1.620000  2.805922  0.000000
  0.000000  0.000000 22.000000
Mo S Se
 1 1 1
Direct
  0.33333333  0.66666667  0.50000000
  0.66666667  0.33333333  0.57120000
  0.66666667  0.33333333  0.42250000`,
            KPOINTS: `Gamma-centered 12x12x1 (Mandatory Gamma for hexagonal K/K' & k_z = 1!)
0
Gamma
 12 12 1
  0  0 0`,
            POTCAR: `# Assemble Mo_pv + S + Se PAW_PBE POTCAR (matching POSCAR order)
cat "$VASP_PP_PATH/Mo_pv/POTCAR" "$VASP_PP_PATH/S/POTCAR" "$VASP_PP_PATH/Se/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Safe Fixed-c In-Plane Lattice Optimization Sweep (NO vacuum collapse!)
for a in 3.20 3.22 3.24 3.26 3.28; do
  mkdir -p lat_$a && cp INCAR KPOINTS POTCAR lat_$a/
  python3 -c "
a = $a
lines = open('POSCAR').readlines()
lines[2] = f'  {a:.6f}  0.000000  0.000000\\n'
lines[3] = f' {-a/2:.6f}  {a*0.8660254:.6f}  0.000000\\n'
open('lat_$a/POSCAR','w').writelines(lines)
"
  (cd lat_$a && mpirun -np 8 vasp_std > vasp.out)
  E0=$(awk '/F=/{e=$5} END{print e}' lat_$a/OSZICAR)
  echo "$a  $E0" >> ev_2d_curve.dat
done
cat ev_2d_curve.dat`
          },
          steps: [
            "Center the 2D slab strictly at `z = 0.50` in fractional coordinates with `L_z ≥ 20–22 Å` vacuum so neither face approaches the dipole sawtooth plane at `z = 0`.",
            "Run the fixed-$c$ `ISIF = 2` lattice sweep across `a = 3.20 .. 3.28 Å` and fit the parabola $E(a)$ (or use VASP compiled with `OPTCELL` `1 1 0`) to lock in the exact zero-stress equilibrium $a_0 \\approx 3.24\\,\\text{Å}$ for MoSSe ($a_0 \\approx 3.165\\,\\text{Å}$ for MoSi₂N₂P₂).",
            "Load the converged `LOCPOT` + `OUTCAR` into **VaspAn → Potential & Polar.** to visualize the two flat vacuum plateaus and measure $\\Phi_{\\text{S}} \\approx 5.88\\,\\text{eV}$, $\\Phi_{\\text{Se}} \\approx 5.15\\,\\text{eV}$, and intrinsic Janus step $\\Delta\\Phi \\approx 0.73\\,\\text{eV}$."
          ],
          benchmarks: [
            { label: "Janus MoSSe equilibrium lattice $a_0$ (PBE)", value: "3.24–3.25 Å", note: "Midway between MoS₂ (3.18 Å) and MoSe₂ (3.32 Å)" },
            { label: "Intrinsic dipole step $\\Delta\\Phi = \\Phi_{\\text{S}} - \\Phi_{\\text{Se}}$", value: "0.70–0.75 eV", note: "Generates internal built-in field aiding photocatalytic water splitting" },
            { label: "Janus MoSi₂N₂P₂ intrinsic $\\Delta\\Phi$", value: "~1.4–1.6 eV", note: "Strong N–P electronegativity asymmetry across the 7-atom septuple layer" }
          ],
          pitfalls: [
            "Running plain `ISIF = 3` on a 2D slab shrinks or balloons the $c$-axis unpredictably—ALWAYS use fixed-$c$ `ISIF = 2` sweeps or `OPTCELL` (`110` mask)!",
            "Leaving `LDIPOL = .FALSE.` on a Janus monolayer leaves a tilted electric field across vacuum, shifting work functions by $> 0.4\\,\\text{eV}$ and biasing total energies.",
            "Using an even Monkhorst–Pack (`M`) grid instead of `Gamma` (`G`) in hexagonal 2D lattices misses the high-symmetry $K/K'$ valleys where the direct band gap sits!"
          ],
          vaspanBridge: { preset: "relax_ions", configOverrides: { LVHAR: true, LDIPOL: true, IDIPOL: 3, IVDW: 12 }, targetPane: "input" }
        },

        // --------------------------------------------------------------------
        // PART 2: SPIN-ORBIT COUPLING (SOC), RASHBA & SPIN-VALLEY SPLITTING
        // --------------------------------------------------------------------
        {
          id: "ch18-part2",
          partNum: 2,
          title: "Part 2: Spin–Orbit Coupling (SOC), Rashba ($\\alpha_R$) & Spin–Valley Splitting",
          shortTitle: "2. SOC, Rashba & Spin–Valley",
          difficulty: "Applied Lab",
          estTime: "35 min",
          vaspReq: "VASP 6.x · vasp_ncl · LORBIT=11",
          officialUrl: "",
          materials: ["MoSSe", "MoSi2N2P2", "SOC", "Rashba", "Spin-Valley"],
          tags: ["LSORBIT", "LNONCOLLINEAR", "ISYM", "SAXIS", "MAGMOM", "LORBIT", "NBANDS", "GGA_COMPAT"],
          tightBindingBridge: true,
          objectives: [
            "Execute the strict 2-step SOC workflow: (1) Collinear SCF (`vasp_std`, writing `CHGCAR`) → (2) Non-collinear relativistic SOC (`vasp_ncl`, `LSORBIT = .TRUE.`, `LNONCOLLINEAR = .TRUE.`, `ISYM = -1`, `SAXIS = 0 0 1`, 3-component `MAGMOM`).",
            "Set `LORBIT = 11` and `NBANDS` ($\\sim 2\\times$ collinear) so VASP writes full spin expectations $(\\langle S_x \\rangle, \\langle S_y \\rangle, \\langle S_z \\rangle)$ per $(n,\\mathbf{k})$ into `PROCAR`.",
            "Extract both out-of-plane Zeeman-type **spin–valley splitting** $\\Delta E_{\\text{VBM}}(K)$ and in-plane helical **Rashba splitting** $\\alpha_R = 2 E_R / k_R$ around $\\Gamma$ in Janus MoSSe."
          ],
          physicsHtml: `
            <p>Relativistic Spin–Orbit Coupling ($H_{\\text{SO}} = \\frac{\\hbar}{4 m_e^2 c^2}(\\nabla V \\times \\mathbf{p}) \\cdot \\boldsymbol{\\sigma}$) splits degenerate bands whenever inversion symmetry is broken. In Janus 2D MoSSe ($C_{3v}$ symmetry), <em>in-plane</em> inversion breaking locks out-of-plane spin $\\langle S_z \\rangle$ oppositely at $K$ vs. $K'$, while <em>out-of-plane</em> mirror breaking ($\\mathbf{E}_{\\text{int}} \\parallel \\hat{\\mathbf{z}}$) induces an in-plane helical <strong>Rashba spin texture</strong> around $\\Gamma$:</p>
            <div class="vtut-eq" data-tex="E_\\pm(\\mathbf{k}) = \\frac{\\hbar^2 k^2}{2 m^*} \\pm \\alpha_R |\\mathbf{k}|, \\qquad \\alpha_R = \\frac{2 E_R}{k_R}, \\qquad \\Delta E_{\\text{SO}}(K) = E_{\\uparrow}(K) - E_{\\downarrow}(K)"></div>
            <p>Always run with <strong><code>vasp_ncl</code></strong>, disable symmetry reduction (<code>ISYM = -1</code>), double <code>NBANDS</code> (spinors carry twice as many states!), and supply <strong>3 numbers per atom</strong> in <code>MAGMOM</code>.</p>
          `,
          files: {
            INCAR: `# Ch.18 Part 2 — Non-Collinear SOC Band Structure & Spin Texture (MUST use vasp_ncl!)
SYSTEM        = Janus_MoSSe_SOC_Rashba
PREC          = Accurate
ENCUT         = 500
EDIFF         = 1E-7
LSORBIT       = .TRUE.      # Activate relativistic spin-orbit coupling
LNONCOLLINEAR = .TRUE.      # 2-component spinor wavefunctions (requires vasp_ncl!)
ISYM          = -1          # Disable symmetry to prevent broken spin-texture artifacts
SAXIS         = 0 0 1       # Global spin quantization axis along z
MAGMOM        = 9*0.0       # CRITICAL: 3 components per atom! (3 atoms x 3 = 9 zeros; or 0 0 2.0 for FM)
GGA_COMPAT    = .FALSE.     # Restores full gradient symmetry for accurate SOC/MAE
NBANDS        = 64          # ~2x collinear NBANDS for 2-component spinors
LORBIT        = 11          # Write <S_x>, <S_y>, <S_z> spin projections to PROCAR!
ICHARG        = 11          # Non-SC band path reading pre-converged SOC CHGCAR (set 2 for SOC SCF!)
ISMEAR        = 0
SIGMA         = 0.05
IDIPOL        = 3
LDIPOL        = .TRUE.
DIPOL         = 0.5 0.5 0.5
LWAVE         = .FALSE.`,
            POSCAR: `2D Janus MoSSe Monolayer (Relaxed from Part 1)
 1.0
  3.240000  0.000000  0.000000
 -1.620000  2.805922  0.000000
  0.000000  0.000000 22.000000
Mo S Se
 1 1 1
Direct
  0.33333333  0.66666667  0.50000000
  0.66666667  0.33333333  0.57120000
  0.66666667  0.33333333  0.42250000`,
            KPOINTS: `High-symmetry path showing K <-> Gamma <-> K' spin-valley & Rashba splitting
40
Line-mode
Reciprocal
 -0.333333  0.333333  0.000000   ! K'
  0.000000  0.000000  0.000000   ! Gamma

  0.000000  0.000000  0.000000   ! Gamma
  0.333333 -0.333333  0.000000   ! K

  0.333333 -0.333333  0.000000   ! K
  0.500000  0.000000  0.000000   ! M

  0.500000  0.000000  0.000000   ! M
  0.000000  0.000000  0.000000   ! Gamma`,
            POTCAR: `# Assemble Mo_pv + S + Se PAW_PBE POTCAR
cat "$VASP_PP_PATH/Mo_pv/POTCAR" "$VASP_PP_PATH/S/POTCAR" "$VASP_PP_PATH/Se/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Step 1: Self-consistent SOC SCF (ICHARG=2, LCHARG=.TRUE., 12x12x1 Gamma KPOINTS) with vasp_ncl
# Step 2: Band-structure NSCF (ICHARG=11, Line-mode KPOINTS above, LORBIT=11) with vasp_ncl
mpirun -np 8 vasp_ncl > vasp_soc_bands.out

# Upload PROCAR + EIGENVAL + OUTCAR directly into VaspAn -> Band & PDOS (or Tight-Binding -> Fit to DFT)!
echo "Done! Inspect <Sx, Sy, Sz> spin-projected fat-bands in VaspAn or fit alpha_R in Tight-Binding Studio."`
          },
          steps: [
            "First run self-consistent SOC (`vasp_ncl`, `LSORBIT = .TRUE.`, `ICHARG = 2`, `LCHARG = .TRUE.`) on a dense `12×12×1` $\\Gamma$-centered mesh to converge the relativistic spinor `CHGCAR`.",
            "Copy `CHGCAR` into `bands_soc/`, set `ICHARG = 11`, `LORBIT = 11`, and run `vasp_ncl` along the explicit $K' \\to \\Gamma \\to K \\to M \\to \\Gamma$ path (including BOTH $K'$ and $K$ confirms exact time-reversal spin-valley locking $\\langle S_z(K') \\rangle = -\\langle S_z(K) \\rangle$!).",
            "Upload the folder to **VaspAn → Band & PDOS** to plot $\\langle S_x, S_y, S_z \\rangle$-colored bands, or click **`🔗 Open in Tight-Binding`** to fit the minimal 3-band $d$-orbital + Rashba $\\alpha_R$ Hamiltonian directly to your DFT SOC bands."
          ],
          benchmarks: [
            { label: "Janus MoSSe VBM spin–valley splitting $\\Delta E_{\\text{SO}}(K)$", value: "165–175 meV", note: "Between MoS₂ (~148 meV) and MoSe₂ (~185 meV)" },
            { label: "Janus MoSSe Rashba constant $\\alpha_R$ near $\\Gamma$ (VBM)", value: "0.45–0.55 eV·Å", note: "Tunable linearly with vertical electric field $E_z$ (Part 3)" },
            { label: "Spin–valley polarization $\\langle S_z \\rangle$ at $K / K'$", value: "$+1.00 / -1.00\\,\\hbar/2$", note: "Opposite out-of-plane spin locking protected by $T$-symmetry" }
          ],
          pitfalls: [
            "Running `vasp_std` instead of `vasp_ncl` when `LSORBIT = .TRUE.` aborts immediately with a binary mismatch error!",
            "Specifying only 1 `MAGMOM` value per atom instead of 3 `(mx my mz)` causes VASP to misparse atomic moments or crash!",
            "Leaving `ISYM = 2` under `LSORBIT = .TRUE.` can break non-collinear spin symmetry and corrupt Rashba spin textures—ALWAYS set `ISYM = -1` (or `0`)."
          ],
          vaspanBridge: { preset: "soc_mag", configOverrides: { LSORBIT: true, LNONCOLLINEAR: true, ISYM: -1, LORBIT: 11 }, targetPane: "input" }
        },

        // --------------------------------------------------------------------
        // PART 3: EXTERNAL ELECTRIC FIELD (EFIELD + LDIPOL), STARK & BERRY PHASE
        // --------------------------------------------------------------------
        {
          id: "ch18-part3",
          partNum: 3,
          title: "Part 3: External Electric Field (EFIELD), LOCPOT Safety & Ferroelectric Switching",
          shortTitle: "3. EFIELD, LOCPOT Safety & FE",
          difficulty: "Applied Lab",
          estTime: "35 min",
          vaspReq: "VASP 6.x · vasp_std/vasp_ncl · LOCPOT Check",
          officialUrl: "",
          materials: ["MoSSe", "Bilayer", "In2Se3", "EFIELD", "Stark", "Ferroelectric"],
          tags: ["EFIELD", "IDIPOL", "LDIPOL", "DIPOL", "LVHAR", "LCALCPOL", "ISTART", "AMIX", "BMIX"],
          objectives: [
            "Apply uniform vertical sawtooth electric fields (`EFIELD` in eV/Å, `IDIPOL = 3`, `LDIPOL = .TRUE.`, `DIPOL = 0.5 0.5 0.5`) to tune band gaps (Giant Stark effect) and Rashba splitting in 2D materials.",
            "Ramp `EFIELD` smoothly (`0.0 → 0.1 → 0.2 → 0.4 V/Å`) restarting from the previous `WAVECAR` (`ISTART = 1`) for clean SCF stability.",
            "<strong>Mandatory Safety Diagnostic:</strong> Inspect the planar-averaged `LOCPOT` sawtooth profile to detect artificial <em>vacuum field emission / Zener breakdown</em> before trusting any high-field band gap or charge transfer!",
            "Compute spontaneous out-of-plane / in-plane ferroelectric polarization via the Berry phase (`LCALCPOL = .TRUE.`)."
          ],
          physicsHtml: `
            <p>VASP models an external vertical electric field $E_z$ (<code>EFIELD</code>, in $\\text{eV/Å} \\equiv \\text{V/Å}$) by inserting a periodic triangular <strong>sawtooth potential</strong> $V_{\\text{ext}}(z)$ with a sharp discontinuity positioned in mid-vacuum ($z = 0$ when the slab is centered at <code>DIPOL = 0.5 0.5 0.5</code>). Because the potential drops linearly across the vacuum region, the vacuum sawtooth notch falls below the slab Fermi level whenever the applied field exceeds the critical breakdown threshold:</p>
            <div class="vtut-eq" data-tex="\\begin{gathered} \\left|e\\,E_z\\right| \\cdot \\frac{L_{\\text{vac}}}{2} \\;\\ge\\; \\Phi_{\\min} - E_{\\text{CBM}} \\\\[5pt] \\Longrightarrow\\quad \\text{Artificial Vacuum Field Emission (Unphysical!)} \\end{gathered}"></div>
            <p><strong>Rule of thumb:</strong> For a typical work function $\\Phi \\approx 5\\,\\text{eV}$ and $L_{\\text{vac}} = 20\\,\\text{Å}$, artificial vacuum electron spill-out begins around $|E_z| \\gtrsim 0.45\\text{–}0.50\\,\\text{V/Å}$! If you need stronger fields ($0.6\\text{–}0.8\\,\\text{V/Å}$), <em>trim</em> $L_{\\text{vac}}$ slightly (e.g., to $15\\,\\text{Å}$) and verify in <code>LOCPOT</code> that the sawtooth minimum stays cleanly above $E_F$ (and zero vacuum NFE states cross $E_F$).</p>
          `,
          files: {
            INCAR: `# Ch.18 Part 3 — Vertical External Electric Field on 2D Janus MoSSe (Ramp from 0 V/A)
SYSTEM = Janus_MoSSe_EFIELD_0.20
PREC   = Accurate
ENCUT  = 500
EDIFF  = 1E-7
ISTART = 1          # Restart from smaller EFIELD WAVECAR for smooth convergence!
IDIPOL = 3          # Field direction along c (out-of-plane z)
LDIPOL = .TRUE.     # Mandatory alongside EFIELD to generate sawtooth potential!
DIPOL  = 0.5 0.5 0.5  # Center of slab -> sawtooth jump safely in mid-vacuum (z=0)
EFIELD = 0.20       # Vertical field = +0.20 eV/A (= 2.0 V/nm = 20 MV/cm)
LVHAR  = .TRUE.     # ALWAYS check LOCPOT for vacuum sawtooth field emission!
ISMEAR = 0
SIGMA  = 0.05
AMIX   = 0.2        # Gentle charge mixing damps field-induced charge sloshing
BMIX   = 0.0001
LWAVE  = .TRUE.     # Pass converged WAVECAR to next field step (e.g. 0.30 V/A)
LCHARG = .TRUE.
# --- For ferroelectric Berry-phase polarization, add (in static SCF): ---
# LCALCPOL = .TRUE.`,
            POSCAR: `2D Janus MoSSe Monolayer (c = 18 A trimmed vacuum for higher safe EFIELD ceiling)
 1.0
  3.240000  0.000000  0.000000
 -1.620000  2.805922  0.000000
  0.000000  0.000000 18.000000
Mo S Se
 1 1 1
Direct
  0.33333333  0.66666667  0.50000000
  0.66666667  0.33333333  0.58700000
  0.66666667  0.33333333  0.40530000`,
            KPOINTS: `Gamma-centered 12x12x1 mesh
0
Gamma
 12 12 1
  0  0 0`,
            POTCAR: `# Assemble Mo_pv + S + Se PAW_PBE POTCAR
cat "$VASP_PP_PATH/Mo_pv/POTCAR" "$VASP_PP_PATH/S/POTCAR" "$VASP_PP_PATH/Se/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Smooth Electric Field Ramping Loop (Chaining WAVECAR to prevent SCF divergence)
PREV="ef_0.00"
for ef in 0.00 0.10 0.20 0.30 0.40; do
  DIR="ef_$ef"
  mkdir -p "$DIR" && cp POSCAR KPOINTS POTCAR "$DIR/"
  sed "s/EFIELD = .*/EFIELD = $ef/" INCAR > "$DIR/INCAR"
  [ -f "$PREV/WAVECAR" ] && cp "$PREV/WAVECAR" "$DIR/"
  (cd "$DIR" && mpirun -np 8 vasp_std > vasp.out)
  PREV="$DIR"
done
echo "CRITICAL: Load each ef_*/LOCPOT into VaspAn -> Potential & Polar. to verify NO vacuum field emission!"`
          },
          steps: [
            "Run the chained field-ramp script (`0.00 → 0.10 → 0.20 → 0.30 → 0.40` eV/Å) reusing `WAVECAR` at every step; repeat in the negative direction (`-0.10 .. -0.40` eV/Å) because Janus monolayers respond asymmetrically to $+E_z$ vs. $-E_z$!",
            "Load every `ef_*/LOCPOT` into **VaspAn → Potential & Polar.** and verify the linear sawtooth slope equals your applied `EFIELD` cleanly and the vacuum sawtooth minimum sits well above $E_F$.",
            "Check `PROCAR` / band structure at high $|E_z|$: if a nearly parabolic free-electron-like conduction band plunges across $E_F$ with zero atomic orbital projection, you have hit artificial vacuum field emission—discard that field or trim $L_z$."
          ],
          benchmarks: [
            { label: "Unit conversion check", value: "0.10 eV/Å = 1.0 V/nm", note: "Equals $10\\,\\text{MV/cm}$ (realistic dual-gate FET field: $\\sim 0.1\\text{–}0.3\\,\\text{V/Å}$)" },
            { label: "Safe `EFIELD` ceiling ($L_z = 18\\,\\text{Å}$)", value: "$|E_z| \\lesssim 0.45\\text{–}0.55\\,\\text{V/Å}$", note: "Verify explicitly in `LOCPOT` + projected bands" },
            { label: "2D Janus / bilayer Stark shift", value: "$\\Delta E_g \\propto -e d_{\\text{eff}} E_z$", note: "Strongest in vdW bilayers & multi-layer septuple MoSi₂N₂P₂" }
          ],
          pitfalls: [
            "Jumping directly from `EFIELD = 0` to `EFIELD = 0.6` without `WAVECAR` ramping or with large `L_vac = 30 Å` causes instant charge sloshing into the vacuum sawtooth trough!",
            "Forgetting `LDIPOL = .TRUE.` causes VASP to silently ignore `EFIELD`—ALWAYS verify the tilted vacuum potential in `LOCPOT`!",
            "For Berry-phase polarization (`LCALCPOL = .TRUE.`), the crystal MUST remain strictly insulating at every step along the switching path; wrap polarization values modulo the polarization quantum $eR/\\Omega$."
          ],
          vaspanBridge: { preset: "scf", configOverrides: { EFIELD: 0.2, LDIPOL: true, IDIPOL: 3, LVHAR: true }, targetPane: "input" }
        },

        // --------------------------------------------------------------------
        // PART 4: ELECTROSTATIC CARRIER DOPING (NELECT), STONER & DEFECTS
        // --------------------------------------------------------------------
        {
          id: "ch18-part4",
          partNum: 4,
          title: "Part 4: Carrier Doping (NELECT), Stoner Magnetism & Charged Point Defects",
          shortTitle: "4. NELECT Doping & Stoner FM",
          difficulty: "Applied Lab",
          estTime: "35 min",
          vaspReq: "VASP 6.x · NELECT · ISPIN=2 · 2D Calculator",
          officialUrl: "",
          materials: ["MoSSe", "MoSi2N2P2", "Doping", "NELECT", "Stoner", "Defect"],
          tags: ["NELECT", "ISPIN", "MAGMOM", "IDIPOL", "LDIPOL", "LVHAR", "ISMEAR", "SIGMA"],
          widget: "nelect_2d",
          objectives: [
            "Compute the exact neutral electron count $N_0 = \\sum_i n_i Z_{\\text{val},i}$ from `POTCAR` and convert any target 2D areal doping density $n_{\\text{2D}}$ ($\\text{cm}^{-2}$) into exact `NELECT` $= N_0 \\pm \\Delta e$ using the interactive calculator below.",
            "Detect carrier-induced **Stoner itinerant ferromagnetism** ($I\\,g(E_F) > 1$) in hole- or electron-doped 2D semiconductors (like Janus MoSSe or Mexican-hat-VBM GaSe/InSe) by running `ISPIN = 2` across a doping scan.",
            "Evaluate charged point-defect formation energies $E_f(X^q)$ cleanly with chemical potentials $\\mu_i$, Fermi-level slope $q E_F$, and finite-size potential alignment."
          ],
          physicsHtml: `
            <p>Electrostatic gating (ion-gel or dual-gate FETs) injects up to $n_{\\text{2D}} \\sim 1\\text{–}5 \\times 10^{14}\\,\\text{cm}^{-2}$ holes or electrons into 2D monolayers without introducing chemical disorder. In VASP, shifting <code>NELECT</code> away from neutral $N_0$ adds a uniform neutralizing jellium background automatically:</p>
            <div class="vtut-eq" data-tex="\\Delta e = n_{\\text{2D}} \\cdot A_{\\text{cell}} \\times 10^{-16}, \\qquad \\text{NELECT} = N_0 \\mp \\Delta e\\;(\\text{hole } -\\; /\\; \\text{electron } +)"></div>
            <p>When Fermi-level doping sweeps through a sharp Van Hove singularity (e.g., flat Mexican-hat valence band edge), the Stoner criterion $I\\,g(E_F) > 1$ triggers spontaneous spin polarization ($M > 0$). For <strong>charged point defects</strong> ($V_{\\text{S}}^{2+}$, antisites) in a supercell, the formation energy as a function of electronic Fermi level $E_F$ obeys the Zhang–Northrup relation:</p>
            <div class="vtut-eq" data-tex="\\begin{aligned} E_f(X^q, E_F) &= E_{\\text{tot}}(X^q) - E_{\\text{tot}}(\\text{pristine}) - \\sum_i n_i \\mu_i \\\\ &\\quad + q\\left(E_{\\text{VBM}} + E_F + \\Delta V\\right) + E_{\\text{corr}}^{\\text{FNV}} \\end{aligned}"></div>
          `,
          files: {
            INCAR: `# Ch.18 Part 4 — Hole-Doped 2D Janus MoSSe (n_2D = 3.0 x 10^14 cm^-2) + Stoner FM Check
SYSTEM = Janus_MoSSe_HoleDoped_Stoner
PREC   = Accurate
ENCUT  = 500
EDIFF  = 1E-7
# Neutral N_0 = Mo_pv(14) + S(6) + Se(6) = 26.0000; A_cell = 9.091 A^2 -> Delta_e = 0.27274
NELECT = 25.72726    # p-type hole doping (use widget above for exact custom values!)
ISPIN  = 2           # Mandatory to detect spontaneous Stoner spin splitting!
MAGMOM = 1.0 0.2 0.2 # Seed small non-zero spin moment so SCF can break symmetry
ISMEAR = 0
SIGMA  = 0.03        # Small smearing preserves sharp Van Hove peak at E_F!
IDIPOL = 3
LDIPOL = .TRUE.
DIPOL  = 0.5 0.5 0.5
LORBIT = 11
LVHAR  = .TRUE.`,
            POSCAR: `2D Janus MoSSe Monolayer (a = 3.240 A, A_cell = 9.0912 A^2)
 1.0
  3.240000  0.000000  0.000000
 -1.620000  2.805922  0.000000
  0.000000  0.000000 22.000000
Mo S Se
 1 1 1
Direct
  0.33333333  0.66666667  0.50000000
  0.66666667  0.33333333  0.57120000
  0.66666667  0.33333333  0.42250000`,
            KPOINTS: `Very dense Gamma-centered k-mesh to resolve Fermi-level DOS g(E_F)!
0
Gamma
 24 24 1
  0  0 0`,
            POTCAR: `# Check ZVAL inside POTCAR: grep ZVAL POTCAR -> 14.0 (Mo_pv) + 6.0 (S) + 6.0 (Se) = 26.0
cat "$VASP_PP_PATH/Mo_pv/POTCAR" "$VASP_PP_PATH/S/POTCAR" "$VASP_PP_PATH/Se/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Always verify neutral N_0 directly from OUTCAR before scanning NELECT!
grep "NELECT" OUTCAR | head -n 3
grep "ZVAL"   POTCAR

# Compare spin-polarized (ISPIN=2) vs non-magnetic (ISPIN=1) at each doping level:
# Delta E_spin = E(ISPIN=2) - E(ISPIN=1) < 0 confirms genuine Stoner ferromagnetism!
mpirun -np 8 vasp_std > vasp_doped.out
tail -n 3 OSZICAR`
          },
          steps: [
            "ALWAYS verify exact neutral $N_0$ directly from `grep NELECT OUTCAR` (or `grep ZVAL POTCAR`)—using `Mo_pv` ($Z_{\\text{val}}=14$) vs `Mo` ($Z_{\\text{val}}=6$) changes $N_0$ by 8 electrons!",
            "Use the interactive **2D Doping Calculator** above to pick your target $n_{\\text{2D}}$ and click **`⚡ Apply to VaspAn`** or copy the exact `NELECT` value.",
            "Run BOTH `ISPIN = 2` (with non-zero `MAGMOM` seed) and `ISPIN = 1` on a dense `24×24×1` k-mesh with small `SIGMA = 0.03` eV: a negative spin-polarization energy $\\Delta E = E_{\\text{FM}} - E_{\\text{NM}} < 0$ and saturated moment $M \\to \\Delta e\\,\\mu_B$ confirms half-metallic Stoner ferromagnetism!"
          ],
          benchmarks: [
            { label: "Unit conversion ($10^{14}\\,\\text{cm}^{-2}$)", value: "$0.01\\,e^-/\\text{Å}^2$", note: "For $A = 9.09\\,\\text{Å}^2$, $1\\times 10^{14}\\,\\text{cm}^{-2} = 0.0909\\,e^-/\\text{cell}$" },
            { label: "Half-metallic saturation limit", value: "$M_{\\text{sat}} = |\\Delta e|\\,\\mu_B$", note: "100% spin-polarized carriers when Stoner splitting exceeds Fermi width" },
            { label: "Charged 2D defect correction $E_{\\text{corr}}$", value: "FNV / Sxdefectalign2d", note: "Mandatory for 2D charged defects due to anisotropic dielectric image interaction" }
          ],
          pitfalls: [
            "Leaving `ISPIN = 1` (or `MAGMOM = 0`) hides Stoner magnetism completely—always seed a small non-zero `MAGMOM` and compare $E(\\text{ISPIN}=2) - E(\\text{ISPIN}=1)$.",
            "Using large `SIGMA = 0.20` eV smears out sharp 2D Van Hove DOS peaks at $E_F$ and artificially suppresses the Stoner magnetic transition!",
            "For charged 2D slabs, do NOT compare raw total energies across different $L_z$ vacuum heights without Freysoldt–Neugebauer–Van de Walle (`sxdefectalign2d`) jellium/image-charge corrections."
          ],
          vaspanBridge: { preset: "scf", configOverrides: { ISPIN: 2, LDIPOL: true, IDIPOL: 3, LVHAR: true, DELTA_NELECT: -0.2727 }, targetPane: "input" }
        },

        // --------------------------------------------------------------------
        // PART 5: 2D THERMAL STABILITY VIA NVT AIMD
        // --------------------------------------------------------------------
        {
          id: "ch18-part5",
          partNum: 5,
          title: "Part 5: 2D Thermal Stability via AIMD (NVT Equilibration, Drift & VDOS)",
          shortTitle: "5. 2D Thermal Stability (AIMD)",
          difficulty: "Applied Lab",
          estTime: "35 min",
          vaspReq: "VASP 6.x · vasp_gam · MDALGO=2 NVT",
          officialUrl: "",
          materials: ["MoSSe", "2D", "AIMD", "Thermal-Stability", "VDOS"],
          tags: ["IBRION", "MDALGO", "SMASS", "POTIM", "TEBEG", "TEEND", "NSW", "ISYM", "ALGO", "LREAL"],
          objectives: [
            "Set up a fast, rock-solid **NVT Ab Initio Molecular Dynamics (AIMD)** thermal stability test (`300 K` and `500 K` for `5–10 ps`) on a $3\\times 3\\times 1$ (or $4\\times 4\\times 1$) 2D supercell using `vasp_gam`.",
            "Avoid classic AIMD crashes and speed traps by setting `ISYM = 0`, `IBRION = 0`, `MDALGO = 2`, `SMASS = 0`, `POTIM = 1.0` fs, `ISMEAR = 0`, `ALGO = VeryFast`, `LREAL = Auto`, and `LWAVE = .FALSE.`.",
            "Diagnose thermal stability quantitatively in **VaspAn → AIMD**: potential-energy plateau, conserved Nosé–Hoover drift ($< 1\\text{–}2\\,\\text{meV/(atom}\\cdot\\text{ps)}$), bounded MSD, intact bond lengths, and COM-velocity-subtracted VACF/VDOS."
          ],
          physicsHtml: `
            <p>Dynamic stability at $0\\,\\text{K}$ (no imaginary phonons) does not guarantee a newly predicted 2D monolayer survives finite-temperature structural reconstruction or bond breaking. Running a $5\\text{–}10\\,\\text{ps}$ canonical <strong>NVT Nosé–Hoover AIMD</strong> trajectory (<code>IBRION = 0</code>, <code>MDALGO = 2</code>, <code>SMASS = 0</code>) tests thermal robustness directly while monitoring the conserved extended Nosé–Hoover Hamiltonian $\\mathcal{H}_{\\text{NH}}$ and Mean Squared Displacement (MSD):</p>
            <div class="vtut-eq" data-tex="\\text{MSD}(t) = \\frac{1}{N}\\sum_{i=1}^N \\left\\langle \\left|\\mathbf{R}_i(t) - \\mathbf{R}_i(0)\\right|^2 \\right\\rangle, \\qquad \\text{VDOS}(\\omega) = \\int_0^\\infty \\frac{\\langle \\mathbf{v}(0) \\cdot \\mathbf{v}(t) \\rangle}{\\langle |\\mathbf{v}(0)|^2 \\rangle}\\,\\cos(\\omega t)\\,dt"></div>
            <p>A thermally stable 2D crystal exhibits: (1) smooth free-energy oscillation around a constant mean after $\\sim 0.5\\,\\text{ps}$ equilibration, (2) a flat bounded MSD (zero diffusive melting slope), and (3) intact coordination without broken covalent bonds at the end of $5000\\text{–}10000$ fs.</p>
          `,
          files: {
            INCAR: `# Ch.18 Part 5 — 2D Supercell NVT AIMD Thermal Stability at 300 K (Run with vasp_gam!)
SYSTEM = Janus_MoSSe_3x3_AIMD_300K
PREC   = Normal
ENCUT  = 400         # Balanced cutoff for 5000-step AIMD
EDIFF  = 1E-5        # Sufficient for NVT forces; tighten to 1E-6 if drift > 2 meV/(atom*ps)
NELMIN = 4           # Prevent premature SCF exit during small ionic steps
ALGO   = VeryFast    # Fast RMM-DIIS electronic solver for large AIMD supercells
LREAL  = Auto        # Real-space PAW projection yields 2x-3x speedup on >25 atoms
ISYM   = 0           # MANDATORY for AIMD!
IBRION = 0           # Molecular dynamics driver
MDALGO = 2           # Nosé-Hoover NVT canonical thermostat
SMASS  = 0           # Auto-scaled thermostat mass (~40-step oscillation period)
POTIM  = 1.0         # 1.0 fs time step (use 0.5 fs if H atoms are present!)
NSW    = 5000        # 5000 x 1.0 fs = 5.0 ps total simulation
TEBEG  = 300         # Constant target temperature = 300 K (test 500 K / 800 K too)
TEEND  = 300
ISMEAR = 0           # Gaussian smearing (NEVER ISMEAR=-5 on Gamma-only AIMD!)
SIGMA  = 0.05
NBLOCK = 1           # Save every step to XDATCAR for crisp VACF / VDOS
LWAVE  = .FALSE.     # Avoid rewriting GB-sized WAVECAR every step
LCHARG = .FALSE.`,
            POSCAR: `3x3x1 Supercell of 2D Janus MoSSe (27 atoms, 18 A vacuum, P1 for AIMD)
 1.0
  9.720000  0.000000  0.000000
 -4.860000  8.417767  0.000000
  0.000000  0.000000 18.000000
Mo S Se
 9 9 9
Direct
  0.1111  0.2222  0.5000
  0.4444  0.2222  0.5000
  0.7778  0.2222  0.5000
  0.1111  0.5556  0.5000
  0.4444  0.5556  0.5000
  0.7778  0.5556  0.5000
  0.1111  0.8889  0.5000
  0.4444  0.8889  0.5000
  0.7778  0.8889  0.5000
  0.2222  0.1111  0.5870
  0.5556  0.1111  0.5870
  0.8889  0.1111  0.5870
  0.2222  0.4444  0.5870
  0.5556  0.4444  0.5870
  0.8889  0.4444  0.5870
  0.2222  0.7778  0.5870
  0.5556  0.7778  0.5870
  0.8889  0.7778  0.5870
  0.2222  0.1111  0.4053
  0.5556  0.1111  0.4053
  0.8889  0.1111  0.4053
  0.2222  0.4444  0.4053
  0.5556  0.4444  0.4053
  0.8889  0.4444  0.4053
  0.2222  0.7778  0.4053
  0.5556  0.7778  0.4053
  0.8889  0.7778  0.4053`,
            KPOINTS: `Gamma-only mesh -> run with vasp_gam for ~2x speedup!
0
Gamma
 1 1 1
 0 0 0`,
            POTCAR: `# Assemble Mo_pv + S + Se PAW_PBE POTCAR
cat "$VASP_PP_PATH/Mo_pv/POTCAR" "$VASP_PP_PATH/S/POTCAR" "$VASP_PP_PATH/Se/POTCAR" > POTCAR`,
            runScript: `#!/usr/bin/env bash
# Use vasp_gam (2x faster than vasp_std on Gamma-only supercells!)
mpirun -np 16 vasp_gam > vasp_aimd.out

# Monitor live T(t) and conserved energy E0 from OSZICAR:
awk '/T=/{print $1, $3, $5, $7}' OSZICAR | tail -n 10
echo "Upload OSZICAR + XDATCAR into VaspAn -> AIMD tab for T(t), E(t), MSD & COM-subtracted VDOS!"`
          },
          steps: [
            "Build a supercell with lateral vectors $\\ge 9\\text{–}10\\,\\text{Å}$ (`3×3×1` or `4×4×1`) so long-wavelength thermal ripples are allowed and $\\Gamma$-only (`vasp_gam`) sampling is well-converged.",
            "Run `5000` steps (`5 ps`) at `300 K` (and optionally `500 K` or `700 K`) checking `OSZICAR` temperature fluctuations ($\\Delta T \\sim T/\\sqrt{3N} \\approx \\pm 35\\,\\text{K}$ for 27 atoms is physically normal!).",
            "Load `OSZICAR` and `XDATCAR` into **VaspAn → AIMD** to verify flat energy convergence, zero conserved-energy drift, bounded MSD, and visually inspect the final `CONTCAR` snapshot in the 3D viewer."
          ],
          benchmarks: [
            { label: "Conserved energy drift check", value: "< 1–2 meV/(atom·ps)", note: "Larger drift indicates `POTIM` too big or `EDIFF` too loose" },
            { label: "Expected thermal $T$-fluctuation (27 atoms)", value: "$300 \\pm 35\\,\\text{K}$", note: "Canonical variance $\\sigma_T = T\\sqrt{2 / (3N - 3)}$" },
            { label: "Mo–S / Mo–Se bond retention at 300 K", value: "2.41 ± 0.08 / 2.53 ± 0.09 Å", note: "Zero bond breaking confirms room-temperature stability" }
          ],
          pitfalls: [
            "Setting `ISMEAR = -5` on a `1×1×1` AIMD job crashes VASP immediately—ALWAYS use `ISMEAR = 0`, `SIGMA = 0.05`!",
            "Running AIMD on a tiny `1×1×1` or `2×2×1` unit cell artificially suppresses structural buckling and gives false-positive thermal stability—always use $\\ge 3\\times 3\\times 1$ ($\\ge 25\\text{–}50$ atoms).",
            "Forgetting to subtract center-of-mass drift velocity when computing VACF/VDOS adds a fake zero-frequency $\\omega = 0$ spike—**VaspAn → AIMD** subtracts COM drift automatically."
          ],
          vaspanBridge: { preset: "aimd", targetPane: "input" }
        },

        // --------------------------------------------------------------------
        // PART 6: VASP -> WANNIER90 INTERFACE (MLWFs, BERRY CURVATURE & VALLEY HALL)
        // --------------------------------------------------------------------
        {
          id: "ch18-part6",
          partNum: 6,
          title: "Part 6: VASP → Wannier90 Interface (MLWFs, Berry Curvature & Valley Hall)",
          shortTitle: "6. VASP → Wannier90 → TB Bridge",
          difficulty: "Applied Lab",
          estTime: "45 min",
          vaspReq: "VASP 6.x (-DVASP2WANNIER90) · wannier90.x · Tight-Binding",
          officialUrl: "",
          materials: ["MoSSe", "Wannier90", "Berry-Curvature", "Valley-Hall", "Topological"],
          tags: ["LWANNIER90", "LWRITE_MMN_AMN", "LWRITE_SPN", "LWRITE_UNK", "LSORBIT", "ISYM", "NBANDS"],
          tightBindingBridge: true,
          objectives: [
            "Execute the complete 3-step **VASP → Wannier90** pipeline: (1) High-precision SOC SCF, (2) Dense uniform $k$-grid NSCF (`LWANNIER90 = .TRUE.`, `LWRITE_MMN_AMN = .TRUE.`, `ISYM = -1`) generating `.mmn`, `.amn`, and `.eig`, and (3) Running `wannier90.x` to construct Maximally Localized Wannier Functions (MLWFs).",
            "Design clean `wannier90.win` disentanglement windows (`dis_win_min/max`, `dis_froz_min/max`), `spinors = .true.`, and physically motivated orbital projections (`Mo:d`, `S:p`, `Se:p` $\\Rightarrow 22$ spinor MLWFs).",
            "Verify MLWF quality (`Im/Re < 10⁻³`, converged spread $\\Omega_I + \\Omega_{\\text{OD}}$, exact DFT vs. Wannier band overlay) and load **`wannier90_hr.dat`** directly into our site's **`Tight-Binding`** studio to compute Berry curvature $\\Omega_z(\\mathbf{k})$, Chern number, Anomalous Hall & Valley Hall conductivity!"
          ],
          physicsHtml: `
            <p>Maximally Localized Wannier Functions (MLWFs) $|\\mathbf{R}n\\rangle$ perform an exact unitary gauge transformation from delocalized VASP Bloch states $|\\psi_{m\\mathbf{k}}\\rangle$ into an exponentially localized tight-binding Hamiltonian $H_{nm}(\\mathbf{R}) = \\langle \\mathbf{0}n | \\hat{H} | \\mathbf{R}m \\rangle$ (saved in <code>wannier90_hr.dat</code>) by minimizing the Marzari–Vanderbilt quadratic spread $\\Omega = \\Omega_I + \\tilde{\\Omega}$:</p>
            <div class="vtut-eq" data-tex="H_{nm}(\\mathbf{R}) = \\frac{1}{N_k}\\sum_{\\mathbf{k}} e^{-i\\mathbf{k}\\cdot\\mathbf{R}}\\left[U^\\dagger(\\mathbf{k})\\,\\mathbf{H}^{\\text{KS}}(\\mathbf{k})\\,U(\\mathbf{k})\\right]_{nm}, \\qquad \\Omega_z^{(n)}(\\mathbf{k}) = -2\\operatorname{Im}\\sum_{m \\neq n} \\frac{\\langle u_{n\\mathbf{k}} | \\partial_{k_x} H | u_{m\\mathbf{k}} \\rangle\\langle u_{m\\mathbf{k}} | \\partial_{k_y} H | u_{n\\mathbf{k}} \\rangle}{(E_{n\\mathbf{k}} - E_{m\\mathbf{k}})^2}"></div>
            <p>Because $H_{nm}(\\mathbf{R})$ decays exponentially in real space, Wannier interpolation evaluates eigenvalues, velocity matrices, and Berry curvature $\\Omega_z(\\mathbf{k})$ on $300\\times 300$ k-grids in milliseconds—making it the bridge between VASP DFT and our interactive <strong>Tight-Binding</strong> studio!</p>
          `,
          files: {
            INCAR: `# Ch.18 Part 6 — Step 2: VASP2WANNIER90 Interface with SOC (vasp_ncl)
# Prerequisite: Converged SOC CHGCAR from Step 1 (12x12x1 Gamma mesh, vasp_ncl)
SYSTEM         = Janus_MoSSe_Wannier90_SOC
PREC           = Accurate
ENCUT          = 500
EDIFF          = 1E-8
ICHARG         = 11          # Non-SC dense uniform grid using converged SOC CHGCAR
LSORBIT        = .TRUE.
LNONCOLLINEAR  = .TRUE.
ISYM           = -1          # MANDATORY: Wannier90 requires full unreduced BZ mesh!
SAXIS          = 0 0 1
MAGMOM         = 9*0.0
NBANDS         = 44          # >= num_bands in wannier90.win (must cover Mo-d + S/Se-p!)
LWANNIER90     = .TRUE.      # Invoke VASP2WANNIER90 library
LWRITE_MMN_AMN = .TRUE.      # Write wannier90.mmn (overlaps) & wannier90.amn (projections)
LWRITE_SPN     = .TRUE.      # Optional: write wannier90.spn for Spin Hall conductivity
LWRITE_UNK     = .FALSE.     # Set .TRUE. only when plotting 3D real-space MLWF isosurfaces
ISMEAR         = 0
SIGMA          = 0.05
IDIPOL         = 3
LDIPOL         = .TRUE.
DIPOL          = 0.5 0.5 0.5
LWAVE          = .FALSE.`,
            POSCAR: `2D Janus MoSSe Monolayer (Relaxed P3m1 cell)
 1.0
  3.240000  0.000000  0.000000
 -1.620000  2.805922  0.000000
  0.000000  0.000000 22.000000
Mo S Se
 1 1 1
Direct
  0.33333333  0.66666667  0.50000000
  0.66666667  0.33333333  0.57120000
  0.66666667  0.33333333  0.42250000`,
            KPOINTS: `Dense uniform Gamma-centered BZ mesh (MUST match mp_grid in wannier90.win!)
0
Gamma
 12 12 1
  0  0 0`,
            POTCAR: `# Assemble Mo_pv + S + Se PAW_PBE POTCAR
cat "$VASP_PP_PATH/Mo_pv/POTCAR" "$VASP_PP_PATH/S/POTCAR" "$VASP_PP_PATH/Se/POTCAR" > POTCAR`,
            extraFiles: {
              "wannier90.win": `# Production Wannier90 input for SOC 2D Janus MoSSe (22 spinor MLWFs: Mo-d + S-p + Se-p)
num_wann        = 22        # (5 Mo-d + 3 S-p + 3 Se-p) x 2 spinors = 22
num_bands       = 44        # Must match NBANDS in INCAR (or exclude_bands)
spinors         = .true.    # Mandatory for LSORBIT = .TRUE. (vasp_ncl)

# Energy windows (adjust to your E_F from SCF OUTCAR! Example assumes E_F ~ -1.2 eV)
dis_win_min     = -8.0
dis_win_max     =  5.5
dis_froz_min    = -6.5      # Freeze all valence + lowest conduction bands exactly!
dis_froz_max    =  2.0

dis_num_iter    = 400
num_iter        = 300
conv_tol        = 1.0e-10
conv_window     = 5

begin projections
  Mo : d
  S  : p
  Se : p
end projections

write_hr        = .true.    # Exports wannier90_hr.dat -> Load into Tight-Binding Studio!
write_xyz       = .true.
bands_plot      = .true.

begin kpoint_path
  K'  -0.333333  0.333333  0.000000   G   0.000000  0.000000  0.000000
  G    0.000000  0.000000  0.000000   K   0.333333 -0.333333  0.000000
  K    0.333333 -0.333333  0.000000   M   0.500000  0.000000  0.000000
  M    0.500000  0.000000  0.000000   G   0.000000  0.000000  0.000000
end kpoint_path

mp_grid = 12 12 1`
            },
            runScript: `#!/usr/bin/env bash
# Step 1: Converge SOC SCF (vasp_ncl, ICHARG=2, LCHARG=.TRUE.) -> copy CHGCAR here
# Step 2: Run VASP2WANNIER90 (vasp_ncl) to generate wannier90.mmn, .amn, .eig
mpirun -np 8 vasp_ncl > vasp_w90.out

# Step 3: Run wannier90.x to minimize spreads & export wannier90_hr.dat
wannier90.x wannier90

# Quick MLWF quality diagnostics:
grep -A 25 "Final State" wannier90.wout | head -n 28
grep "Im/Re" wannier90.wout | tail -n 5
echo "Now click 'Open in Tight-Binding' and upload wannier90_hr.dat to plot Berry curvature Omega_z(k)!"`
          },
          steps: [
            "Check your SOC SCF `E_F` and band-edge energies in `OUTCAR`/`DOSCAR`, then set `dis_froz_min/max` in `wannier90.win` to freeze the entire target valence + lowest conduction manifold cleanly.",
            "Run `vasp_ncl` with `LWANNIER90 = .TRUE.`, `LWRITE_MMN_AMN = .TRUE.`, and `ISYM = -1`, then execute `wannier90.x wannier90`.",
            "Inspect `wannier90.wout`: confirm individual spreads $\\Omega_n \\approx 1.5\\text{–}3.5\\,\\text{Å}^2$, imaginary/real ratios $< 10^{-3}$, and visually verify `wannier90_band.dat` sits pixel-for-pixel atop your VASP SOC bands.",
            "Click **`🔗 Open in Tight-Binding`** above and load **`wannier90_hr.dat`** directly into the site's Tight-Binding Studio to map out opposing Berry curvature peaks $\\Omega_z(K) = -\\Omega_z(K')$ and Valley Hall conductivity!"
          ],
          benchmarks: [
            { label: "MLWF spread $\\Omega_n$ (Mo-$d$, S/Se-$p$)", value: "1.4–3.2 Å²/orbital", note: "Compact, atom-centered MLWFs guarantee fast real-space decay" },
            { label: "DFT vs. Wannier band RMSE (frozen window)", value: "< 1–2 meV", note: "Exact reproduction of SOC valley splitting & Rashba bands" },
            { label: "Berry curvature at $K / K'$ (Janus MoSSe)", value: "$\\Omega_z(K) = -\\Omega_z(K') \\approx \\pm 10\\,\\text{Å}^2$", note: "Opposite signs drive the Valley Hall effect under in-plane bias" }
          ],
          pitfalls: [
            "Forgetting `spinors = .true.` in `wannier90.win` when running `LSORBIT = .TRUE.` cuts `num_wann` in half and crashes `wannier90.x` immediately!",
            "Setting `dis_froz_max` too high pulls free-electron vacuum states into the frozen window, blowing up MLWF spreads ($\\Omega_n > 20\\,\\text{Å}^2$) and ruining band interpolation!",
            "Never forget `ISYM = -1` during the `LWANNIER90 = .TRUE.` step—Wannier90 requires overlaps across the full unreduced Brillouin zone."
          ],
          vaspanBridge: { preset: "soc_mag", configOverrides: { LSORBIT: true, LNONCOLLINEAR: true, ISYM: -1, LWANNIER90: true }, targetPane: "input" }
        }
      ],
      quiz: [
        {
          q: "Why should you NEVER run `ISIF = 3` directly when relaxing a 2D Janus monolayer like MoSSe with $22\\,\\text{Å}$ vacuum?",
          options: [
            "`ISIF = 3` disables spin–orbit coupling",
            "`ISIF = 3` relaxes all 3 cell vectors including the vacuum $c$-axis, causing unphysical vacuum collapse or expansion",
            "`ISIF = 3` only works with `vasp_gam`",
            "`ISIF = 3` requires `NELECT` doping"
          ],
          answer: 1,
          explain: "Always relax 2D slabs with `ISIF = 2` plus an in-plane lattice constant sweep (or a fixed-$c$ `OPTCELL` build) to keep vacuum height strictly constant."
        },
        {
          q: "When applying a strong vertical `EFIELD` to a 2D monolayer, what does the mandatory `LOCPOT` safety check guard against?",
          options: [
            "Incorrect `POTCAR` species ordering",
            "Artificial vacuum field emission / Zener breakdown when the linear sawtooth vacuum trough drops below $E_F$",
            "Too many k-points along $k_z$",
            "Missing `WAVEDER` file"
          ],
          answer: 1,
          explain: "When $|e E_z| \\cdot L_{\\text{vac}}/2$ exceeds the work function $\\Phi$, electrons artificially spill into the vacuum sawtooth notch—always inspect `LOCPOT` and projected bands."
        },
        {
          q: "Which 3 settings are ALL mandatory when running a non-collinear SOC Wannier90 projection (`LWANNIER90 = .TRUE.`, `LSORBIT = .TRUE.`)?",
          options: [
            "`vasp_gam`, `ISMEAR = -5`, and `ISYM = 2`",
            "`vasp_ncl`, `ISYM = -1`, and `spinors = .true.` inside `wannier90.win`",
            "`ISIF = 3`, `LREAL = Auto`, and `LBLUEOUT = .TRUE.`",
            "`IBRION = 0`, `SMASS = 0`, and `POTIM = 1.0`"
          ],
          answer: 1,
          explain: "SOC requires `vasp_ncl`, Wannier90 requires the full unreduced BZ (`ISYM = -1`), and 2-component spinor projections require `spinors = .true.` in `wannier90.win`."
        }
      ]
    }
  ];

  global.VASP_TUTORIAL_LAB_CH18 = CHAPTER_18_LAB;
})(typeof window !== "undefined" ? window : globalThis);
