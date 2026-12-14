/* ============================================================================
   DFT Theory Curriculum Module (v144) — Word Equation (Cambria) + Auto-Wrap
   Auto-Fetch DOI References + Academic Author/Updated Byline + Dual-Mode CMS
   ============================================================================ */

(function () {
  const STORAGE_KEY = "dft_theory_lectures_v4";
  const LEGACY_KEYS = ["dft_theory_lectures_v3", "dft_theory_lectures_v2", "dft_theory_lectures_v1"];
  const QUIZ_SCORES_KEY = "dft_quiz_scores_v1";
  const QUIZ_DELETED_KEY = "dft_quiz_deleted_scores_v1";
  const ACTIVE_KEY = "dft_theory_active_lec";
  const DEFAULT_AUTHOR = "Vu Tien Lam";
  const DEFAULT_AFFILIATION = "Sungkyunkwan University";
  const DEFAULT_UPDATED_AT = "November 24, 2026";

  function formatEnglishDate(d = new Date()) {
    try {
      return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
    } catch (_) {
      return DEFAULT_UPDATED_AT;
    }
  }

  function getDefaultLectureAuthor() {
    if (typeof STATE !== "undefined" && STATE.profile && STATE.profile.name) {
      return String(STATE.profile.name).trim() || DEFAULT_AUTHOR;
    }
    return DEFAULT_AUTHOR;
  }

  function getDefaultLectureAffiliation() {
    if (typeof STATE !== "undefined" && STATE.profile && STATE.profile.affiliation) {
      const raw = String(STATE.profile.affiliation).trim();
      if (raw) {
        const parts = raw.split(/\s*,\s*/).filter(Boolean);
        if (parts.length >= 2) {
          return `${parts[0]}, ${parts[parts.length - 1]}`;
        }
        return raw;
      }
    }
    return DEFAULT_AFFILIATION;
  }

  function escAttr(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function escHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const vec = (s) => `<span class="dft-vec">${s}</span>`;
  const hat = (s) => `<span class="dft-hat">${s}</span>`;

  // Publication LaTeX / KaTeX display equation helper (cleanly editable in Visual & Code!)
  const eq = (tex, num, note = "") =>
    `<div class="dft-eq-box" data-eqnum="${escAttr(num)}"><div class="dft-eq-inner"><div class="dft-eq-math" data-tex="${escAttr(tex)}">${escHtml(tex)}</div><div class="dft-eq-num">(${escHtml(num)})</div></div>${note ? `<div class="dft-eq-note">${note}</div>` : ""}</div>`;

  const defBox = (title, body) =>
    `<div class="dft-callout dft-callout-def"><div class="dft-callout-title">&#128216; Definition &mdash; ${title}</div><div class="dft-callout-body">${body}</div></div>`;
  const tipBox = (title, body) =>
    `<div class="dft-callout dft-callout-tip"><div class="dft-callout-title">&#128161; Physical Insight &mdash; ${title}</div><div class="dft-callout-body">${body}</div></div>`;
  const labBox = (title, paneId, btnLabel, stepsHtml, extraBtns = "") =>
    `<div class="dft-lab-box">
      <div class="dft-lab-head">
        <div>
          <div class="dft-lab-eyebrow">HANDS-ON PRACTICE IN DATA ANALYSIS</div>
          <div class="dft-lab-title">&#129514; ${title}</div>
        </div>
        <div class="dft-lab-btns">
          <button type="button" class="btn btn-primary btn-sm" onclick="openCastepToolFromLecture('${paneId}')">&#128640; ${btnLabel} &rarr;</button>
          ${extraBtns}
        </div>
      </div>
      <div class="dft-lab-body">${stepsHtml}</div>
    </div>`;

  const TOOL_META_MAP = {
    builder: "3D View & Slab",
    files: "Param Builder & Files",
    gateway: "Gateway & Export",
    convergence: "Conv. & Forces",
    aimd: "AIMD Dynamics",
    phonon: "Phonon & Thermal",
    electronic: "Band & PDOS",
    transport: "m* & Drude",
    stoner: "Stoner & Spin",
    optics: "Optical & Piezo",
    chdiff: "Charge Diff (\u0394\u03c1)",
    potential: "Potential & Polar/FE",
    mulliken: "Mulliken & Spin",
    "post-data:distances": "Post-Data: Distances",
    "post-data:rashba": "Post-Data: Rashba & \u03a9z",
    "post-data:valley": "Post-Data: Spin & Valley",
    "post-data:polarization": "Post-Data: Polar & FE",
    "post-data:optics": "Post-Data: Optics & \u03b5r"
  };

  function cloneJson(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // =========================================================================
  // KATEX EQUATION ENGINE — UNIFIED WORD EQUATION (CAMBRIA) + AUTO LINE-WRAP
  // =========================================================================
  let _katexRetryTimer = null;

  // Split compound LaTeX display equations at top-level \qquad (outside {...} and \left...\right)
  function splitTopLevelQquad(tex) {
    const parts = [];
    let buf = "";
    let braceDepth = 0;
    let leftDepth = 0;
    let i = 0;
    while (i < tex.length) {
      const ch = tex[i];
      if (ch === "\\") {
        // Check \left / \right / \qquad
        if (tex.startsWith("\\left", i) && !/[a-zA-Z]/.test(tex[i + 5] || "")) {
          leftDepth++;
          buf += "\\left";
          i += 5;
          continue;
        }
        if (tex.startsWith("\\right", i) && !/[a-zA-Z]/.test(tex[i + 6] || "")) {
          leftDepth = Math.max(0, leftDepth - 1);
          buf += "\\right";
          i += 6;
          continue;
        }
        if (braceDepth === 0 && leftDepth === 0 && tex.startsWith("\\qquad", i) && !/[a-zA-Z]/.test(tex[i + 6] || "")) {
          if (buf.trim()) parts.push(buf.trim());
          buf = "";
          i += 6;
          continue;
        }
        // Keep escaped char together (e.g. \{, \}, \\)
        buf += tex.slice(i, i + 2);
        i += 2;
        continue;
      }
      if (ch === "{") braceDepth++;
      else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
      buf += ch;
      i++;
    }
    if (buf.trim()) parts.push(buf.trim());
    return parts.length ? parts : [tex];
  }

  function renderSingleKatexNode(el, displayMode) {
    const tex = el.getAttribute("data-tex") || "";
    if (!tex) return false;
    if (typeof window.katex !== "undefined" && typeof window.katex.render === "function") {
      try {
        if (displayMode) {
          const segs = splitTopLevelQquad(tex);
          if (segs.length > 1) {
            el.innerHTML = "";
            const wrap = document.createElement("div");
            wrap.className = "dft-eq-seg-wrap";
            segs.forEach(seg => {
              const segEl = document.createElement("span");
              segEl.className = "dft-eq-seg";
              window.katex.render(seg, segEl, {
                displayMode: true,
                throwOnError: false,
                strict: "ignore",
                trust: false
              });
              wrap.appendChild(segEl);
            });
            el.appendChild(wrap);
            el.setAttribute("data-katex-rendered", "1");
            return true;
          }
        }
        window.katex.render(tex, el, {
          displayMode: Boolean(displayMode),
          throwOnError: false,
          strict: "ignore",
          trust: false
        });
        el.setAttribute("data-katex-rendered", "1");
        return true;
      } catch (err) {
        el.textContent = tex;
        return false;
      }
    }
    return false;
  }

  function upgradeRawDollarMathInTextNodes(rootEl) {
    if (!rootEl || typeof window.katex === "undefined") return;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.includes("$")) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (p.closest("code, pre, textarea, script, style, svg, .katex, .dft-eq-math, .dft-inline-math")) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    const re = /(\$\$[\s\S]+?\$\$|\$(?!\s)([^$\n]+?)(?<!\s)\$)/g;
    textNodes.forEach(tn => {
      const text = tn.nodeValue;
      if (!re.test(text)) return;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        if (m.index > lastIdx) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx, m.index)));
        }
        const token = m[0];
        const isDisp = token.startsWith("$$");
        const tex = isDisp ? token.slice(2, -2).trim() : token.slice(1, -1).trim();
        const span = document.createElement(isDisp ? "div" : "span");
        span.className = isDisp ? "dft-eq-math" : "dft-inline-math";
        span.setAttribute("data-tex", tex);
        renderSingleKatexNode(span, isDisp);
        frag.appendChild(span);
        lastIdx = re.lastIndex;
      }
      if (lastIdx < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx)));
      }
      if (tn.parentNode) tn.parentNode.replaceChild(frag, tn);
    });
  }

  function decorateVisualEquationsForEditing(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll(".dft-eq-box").forEach(box => {
      box.setAttribute("contenteditable", "false");
      box.classList.add("dft-vis-eq-card");
      if (!box.querySelector(".dft-vis-eq-actions")) {
        const bar = document.createElement("div");
        bar.className = "dft-vis-eq-actions";
        bar.setAttribute("data-editor-ui", "1");
        bar.innerHTML = `<button type="button" class="dft-vis-eq-btn" onclick="openDftEquationBuilderForVisualNode(this.closest('.dft-eq-box'))" title="Edit equation in Word/LaTeX builder">&#9999;&#65039; Edit Eq</button><button type="button" class="dft-vis-eq-btn dft-vis-eq-del" onclick="removeDftVisualEquationNode(this.closest('.dft-eq-box'))" title="Remove equation">&times;</button>`;
        box.appendChild(bar);
      }
    });
    rootEl.querySelectorAll(".dft-inline-math[data-tex]").forEach(sp => {
      sp.setAttribute("contenteditable", "false");
      sp.classList.add("dft-vis-inline-eq");
      sp.title = "Double-click to edit inline equation";
    });
  }

  function renderDftMathInElement(rootEl, opts = {}) {
    if (!rootEl) return;
    if (typeof window.katex === "undefined") {
      if (!_katexRetryTimer) {
        _katexRetryTimer = setInterval(() => {
          if (typeof window.katex !== "undefined") {
            clearInterval(_katexRetryTimer);
            _katexRetryTimer = null;
            const stage = document.getElementById("dft-theory-lecture-stage");
            if (stage) renderDftMathInElement(stage);
            const vis = document.getElementById("dft-ed-visual");
            if (vis && vis.offsetParent !== null) renderDftMathInElement(vis, { editable: true });
          }
        }, 120);
        setTimeout(() => {
          if (_katexRetryTimer) { clearInterval(_katexRetryTimer); _katexRetryTimer = null; }
        }, 8000);
      }
      return;
    }

    rootEl.querySelectorAll(".dft-eq-math[data-tex]").forEach(el => {
      renderSingleKatexNode(el, true);
    });
    rootEl.querySelectorAll(".dft-inline-math[data-tex]").forEach(el => {
      renderSingleKatexNode(el, false);
    });
    if (!opts.skipDollarUpgrade) {
      upgradeRawDollarMathInTextNodes(rootEl);
    }
    if (opts.editable) {
      decorateVisualEquationsForEditing(rootEl);
    }
  }
  window.renderDftMathInElement = renderDftMathInElement;

  // =========================================================================
  // BUILT-IN 12-LECTURE CURRICULUM + 120 QUIZ BANK (v279)
  // =========================================================================
  const DEFAULT_LECTURES = [
  {
    "id": "lec1",
    "num": 1,
    "shortTab": "L1: Quantum & HK/KS",
    "level": "Foundation",
    "levelClass": "basic",
    "readTime": "20 min",
    "toolPane": "convergence",
    "toolName": "Conv. & Forces",
    "title": "Lecture 1: Why DFT Works — From Schrödinger's Equation & Electron Density to Kohn–Sham SCF",
    "subtitle": "A beginner-to-graduate guide explaining why tracking 3N wavefunction coordinates fails, how electron density n(r) solves the exponential wall, and how the Self-Consistent Field (SCF) loop converges in practice.",
    "keywords": "beginner fundamentals schrodinger born oppenheimer many-body hohenberg kohn levy lieb variational kohn-sham janak scf self-consistent field pulay kerker hartree electron density convergence",
    "objectives": [
      "Understand intuitively why classical ball-and-spring models cannot predict chemical bonds, band gaps, or magnetism.",
      "Explain the exponential '3N wall' of many-body wavefunctions and the Born–Oppenheimer separation of electrons and nuclei.",
      "State both Hohenberg–Kohn theorems and why electron density n(r) (only 3 spatial coordinates) uniquely encodes all ground-state properties.",
      "Formulate the Kohn–Sham single-particle loop and diagnose SCF convergence, Pulay DIIS mixing, and Kerker damping inside Data Analysis."
    ],
    "contentHtml": "<div class=\"dft-callout dft-callout-intuition\"><div class=\"dft-callout-title\">&#129504; Intuitive Picture (Start From Zero) &mdash; What Problem Does Density Functional Theory Actually Solve?</div><div class=\"dft-callout-body\"><p>In solid-state chemistry and materials physics, every macro-scale material property—why diamond is transparent and insulating while graphene conducts electricity, or why iron is magnetic—comes down to <strong>where the electrons sit and how tightly they are bound</strong> around atomic nuclei.</p><p>Quantum mechanics describes those electrons through the wavefunction $\\psi(\\mathbf{r}_1, \\mathbf{r}_2, \\dots, \\mathbf{r}_N)$. The catch is catastrophic growth: storing just 10 grid points along $(x,y,z)$ for each electron requires $10^{3N}$ numbers. For <em>one single Si<sub>2</sub> unit cell</em> ($N=28$ electrons, or even 8 valence electrons), storing $\\psi$ requires far more memory than all supercomputers on Earth combined! DFT proves we do not need the giant $3N$-dimensional wavefunction at all—the ordinary 3D <strong>electron cloud density $n(x,y,z)$</strong> already contains every ground-state observable.</p></div></div><h3>1.1 Atoms, Wavefunctions &amp; the Born–Oppenheimer Approximation</h3><p>Before simplifying to DFT, consider the exact quantum-mechanical equation governing any crystal or molecule with <i>N</i> electrons at coordinates {<span class=\"dft-vec\">r</span><sub><i>i</i></sub>} and <i>M</i> atomic nuclei of charges <i>Z<sub>I</sub></i> and masses <i>M<sub>I</sub></i> at positions {<span class=\"dft-vec\">R</span><sub><i>I</i></sub>}:</p><div class=\"dft-eq-box\" data-eqnum=\"1.1\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\hat{H}\\,\\Psi\\!\\left(\\{\\mathbf{r}_i\\}, \\{\\mathbf{R}_I\\}\\right) = E\\,\\Psi\\!\\left(\\{\\mathbf{r}_i\\}, \\{\\mathbf{R}_I\\}\\right)\">\\hat{H}\\,\\Psi\\!\\left(\\{\\mathbf{r}_i\\}, \\{\\mathbf{R}_I\\}\\right) = E\\,\\Psi\\!\\left(\\{\\mathbf{r}_i\\}, \\{\\mathbf{R}_I\\}\\right)</div><div class=\"dft-eq-num\">(1.1)</div></div></div><p>Written in atomic units ($\\hbar = m_{\\mathrm{e}} = e = 4\\pi\\varepsilon_0 = 1$, where $1\\,\\text{Bohr} = 0.529177\\,\\text{Å}$ and $1\\,\\text{Hartree} = 27.2114\\,\\text{eV}$), the total Hamiltonian sums five energy contributions:</p><div class=\"dft-eq-box\" data-eqnum=\"1.2\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\hat{H} = -\\frac{1}{2}\\sum_{i=1}^{N}\\nabla_i^2 - \\sum_{I=1}^{M}\\frac{1}{2M_I}\\nabla_I^2 - \\sum_{i,I}\\frac{Z_I}{\\left|\\mathbf{r}_i - \\mathbf{R}_I\\right|} + \\frac{1}{2}\\sum_{i\\neq j}\\frac{1}{\\left|\\mathbf{r}_i - \\mathbf{r}_j\\right|} + \\frac{1}{2}\\sum_{I\\neq J}\\frac{Z_I Z_J}{\\left|\\mathbf{R}_I - \\mathbf{R}_J\\right|}\">\\hat{H} = -\\frac{1}{2}\\sum_{i=1}^{N}\\nabla_i^2 - \\sum_{I=1}^{M}\\frac{1}{2M_I}\\nabla_I^2 - \\sum_{i,I}\\frac{Z_I}{\\left|\\mathbf{r}_i - \\mathbf{R}_I\\right|} + \\frac{1}{2}\\sum_{i\\neq j}\\frac{1}{\\left|\\mathbf{r}_i - \\mathbf{r}_j\\right|} + \\frac{1}{2}\\sum_{I\\neq J}\\frac{Z_I Z_J}{\\left|\\mathbf{R}_I - \\mathbf{R}_J\\right|}</div><div class=\"dft-eq-num\">(1.2)</div></div><div class=\"dft-eq-note\">Left to right: electronic kinetic energy <i>T</i><sub>e</sub>, nuclear kinetic energy <i>T</i><sub>n</sub>, electron–nucleus attraction <i>V</i><sub>ne</sub>, electron–electron repulsion <i>V</i><sub>ee</sub>, and nucleus–nucleus Ewald repulsion <i>E</i><sub>II</sub>.</div></div><div class=\"dft-callout dft-callout-def\"><div class=\"dft-callout-title\">&#128216; Key Definition &mdash; Born–Oppenheimer (Clamped-Nuclei) Approximation</div><div class=\"dft-callout-body\">Even the lightest proton is <strong>1,836 times heavier</strong> than an electron (Mo is &sim;175,000&times; heavier). Just as fast gnats instantaneously adjust around slow-moving boulders, electrons relax immediately to any nuclear motion. Setting fixed nuclear positions $\\{\\mathbf{R}_I\\}$ gives a static external Coulomb potential $v_{\\mathrm{ext}}(\\mathbf{r}) = -\\sum_I Z_I / |\\mathbf{r}-\\mathbf{R}_I|$ and defines the electronic Hamiltonian:</div></div><div class=\"dft-eq-box\" data-eqnum=\"1.3\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\hat{H}_{\\mathrm{el}} = \\hat{T}_{\\mathrm{e}} + \\hat{V}_{\\mathrm{ee}} + \\sum_{i=1}^{N} v_{\\mathrm{ext}}(\\mathbf{r}_i)\">\\hat{H}_{\\mathrm{el}} = \\hat{T}_{\\mathrm{e}} + \\hat{V}_{\\mathrm{ee}} + \\sum_{i=1}^{N} v_{\\mathrm{ext}}(\\mathbf{r}_i)</div><div class=\"dft-eq-num\">(1.3)</div></div></div><p>The sum of the electronic ground-state energy and nuclear repulsion $E(\\{\\mathbf{R}_I\\}) = E_{\\mathrm{el}}(\\{\\mathbf{R}_I\\}) + E_{\\mathrm{II}}(\\{\\mathbf{R}_I\\})$ is called the <strong>Potential Energy Surface (PES)</strong>—the energy landscape that geometry optimization walks downhill to find equilibrium bond lengths.</p><h3>1.2 Electron Density &amp; the Hohenberg–Kohn Theorems (1964)</h3><p>Instead of tracking $3N$ coordinates, suppose we average out all electrons except one—yielding the <strong>electron density $n(\\mathbf{r})$</strong> (measured in electrons per Å<sup>3</sup>), a clean 3D topographic map of electric charge:</p><div class=\"dft-eq-box\" data-eqnum=\"1.4\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"n(\\mathbf{r}) = N \\int \\mathrm{d}^3\\mathbf{r}_2 \\cdots \\mathrm{d}^3\\mathbf{r}_N \\,\\left|\\psi(\\mathbf{r}, \\mathbf{r}_2, \\dots, \\mathbf{r}_N)\\right|^2, \\qquad \\int n(\\mathbf{r})\\,\\mathrm{d}^3\\mathbf{r} = N\">n(\\mathbf{r}) = N \\int \\mathrm{d}^3\\mathbf{r}_2 \\cdots \\mathrm{d}^3\\mathbf{r}_N \\,\\left|\\psi(\\mathbf{r}, \\mathbf{r}_2, \\dots, \\mathbf{r}_N)\\right|^2, \\qquad \\int n(\\mathbf{r})\\,\\mathrm{d}^3\\mathbf{r} = N</div><div class=\"dft-eq-num\">(1.4)</div></div></div><div class=\"dft-two-col\"><div class=\"dft-callout dft-callout-def\"><div class=\"dft-callout-title\">&#128216; Key Definition &mdash; Theorem I: Uniqueness Mapping</div><div class=\"dft-callout-body\">No two distinct crystal external potentials $v_{\\mathrm{ext}}(\\mathbf{r})$ (beyond a constant energy shift) can produce the exact same ground-state electron density $n_0(\\mathbf{r})$. Because cusps in $n_0(\\mathbf{r})$ point straight to each nucleus $Z_I$, $n_0(\\mathbf{r})$ uniquely fixes $v_{\\mathrm{ext}}$, $\\hat{H}_{\\mathrm{el}}$, $\\psi_0$, and <em>every</em> ground-state property.</div></div><div class=\"dft-callout dft-callout-def\"><div class=\"dft-callout-title\">&#128216; Key Definition &mdash; Theorem II: Variational Principle</div><div class=\"dft-callout-body\">There exists a universal functional $F_{\\mathrm{HK}}[n]$ (kinetic + repulsion, independent of the specific material) such that $E[n] = F_{\\mathrm{HK}}[n] + \\int v_{\\mathrm{ext}}(\\mathbf{r})n(\\mathbf{r})\\mathrm{d}^3\\mathbf{r}$ hits its strict global minimum $E_0$ <strong>if and only if</strong> $n = n_0$: any wrong trial density yields $E[n] > E_0$.</div></div></div><p>Hohenberg and Kohn originally assumed non-degenerate ground states. Mel Levy (1979) and Elliott Lieb (1983) removed that restriction via the <strong>Constrained Search</strong> over all antisymmetric wavefunctions matching a target density $n$:</p><div class=\"dft-eq-box\" data-eqnum=\"1.5\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"F_{\\mathrm{LL}}[n] = \\min_{\\psi \\to n}\\langle \\psi | \\hat{T}_{\\mathrm{e}} + \\hat{V}_{\\mathrm{ee}} | \\psi \\rangle, \\qquad E_0 = \\min_{n}\\left\\{\\, F_{\\mathrm{LL}}[n] + \\int v_{\\mathrm{ext}}(\\mathbf{r})\\,n(\\mathbf{r})\\,\\mathrm{d}^3\\mathbf{r} \\,\\right\\}\">F_{\\mathrm{LL}}[n] = \\min_{\\psi \\to n}\\langle \\psi | \\hat{T}_{\\mathrm{e}} + \\hat{V}_{\\mathrm{ee}} | \\psi \\rangle, \\qquad E_0 = \\min_{n}\\left\\{\\, F_{\\mathrm{LL}}[n] + \\int v_{\\mathrm{ext}}(\\mathbf{r})\\,n(\\mathbf{r})\\,\\mathrm{d}^3\\mathbf{r} \\,\\right\\}</div><div class=\"dft-eq-num\">(1.5)</div></div></div><h3>1.3 The Kohn–Sham Trick (1965): Auxiliary Non-Interacting Electrons</h3><p>Why didn't Hohenberg–Kohn immediately solve every crystal directly? Because no exact formula is known for the kinetic energy $T[n]$ purely in terms of $n(\\mathbf{r})$ (early density-only Thomas–Fermi models failed to bind atoms!). Walter Kohn and Lu Jeu Sham introduced a brilliant bypass: construct an auxiliary system of <strong>non-interacting fictitious electrons</strong> whose single-particle orbitals $\\phi_i(\\mathbf{r})$ sum to the <em>exact same ground-state density</em> $n(\\mathbf{r})$:</p><div class=\"dft-eq-box\" data-eqnum=\"1.6\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"n(\\mathbf{r}) = \\sum_{i} f_i\\,\\left|\\phi_i(\\mathbf{r})\\right|^2, \\qquad T_{\\mathrm{s}}[\\{\\phi_i\\}] = -\\frac{1}{2}\\sum_i f_i \\int \\phi_i^*(\\mathbf{r})\\,\\nabla^2\\phi_i(\\mathbf{r})\\,\\mathrm{d}^3\\mathbf{r}\">n(\\mathbf{r}) = \\sum_{i} f_i\\,\\left|\\phi_i(\\mathbf{r})\\right|^2, \\qquad T_{\\mathrm{s}}[\\{\\phi_i\\}] = -\\frac{1}{2}\\sum_i f_i \\int \\phi_i^*(\\mathbf{r})\\,\\nabla^2\\phi_i(\\mathbf{r})\\,\\mathrm{d}^3\\mathbf{r}</div><div class=\"dft-eq-num\">(1.6)</div></div><div class=\"dft-eq-note\">Here $f_i \\in [0,2]$ (non-spin-polarized) or $[0,1]$ per spin channel are occupation numbers.</div></div><p>We then separate total DFT energy into four explicitly computable terms plus one single unknown residual—the <strong>exchange–correlation energy $E_{\\mathrm{xc}}[n]$</strong>:</p><div class=\"dft-eq-box\" data-eqnum=\"1.7\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"E_{\\mathrm{KS}}[n] = T_{\\mathrm{s}}[\\{\\phi_i\\}] + \\int v_{\\mathrm{ext}}(\\mathbf{r})\\,n(\\mathbf{r})\\,\\mathrm{d}^3\\mathbf{r} + \\underbrace{\\frac{1}{2}\\iint \\frac{n(\\mathbf{r})\\,n(\\mathbf{r}&#x27;)}{|\\mathbf{r}-\\mathbf{r}&#x27;|}\\mathrm{d}^3\\mathbf{r}\\,\\mathrm{d}^3\\mathbf{r}&#x27;}_{E_{\\mathrm{H}}[n]\\;(\\text{classical Hartree})} + E_{\\mathrm{xc}}[n] + E_{\\mathrm{II}}\">E_{\\mathrm{KS}}[n] = T_{\\mathrm{s}}[\\{\\phi_i\\}] + \\int v_{\\mathrm{ext}}(\\mathbf{r})\\,n(\\mathbf{r})\\,\\mathrm{d}^3\\mathbf{r} + \\underbrace{\\frac{1}{2}\\iint \\frac{n(\\mathbf{r})\\,n(\\mathbf{r}')}{|\\mathbf{r}-\\mathbf{r}'|}\\mathrm{d}^3\\mathbf{r}\\,\\mathrm{d}^3\\mathbf{r}'}_{E_{\\mathrm{H}}[n]\\;(\\text{classical Hartree})} + E_{\\mathrm{xc}}[n] + E_{\\mathrm{II}}</div><div class=\"dft-eq-num\">(1.7)</div></div></div><p>Minimizing $E_{\\mathrm{KS}}$ with respect to $\\phi_i^*$ turns a hopeless $3N$-D coupled PDE into $N$ decoupled 3D eigenvalue problems called the <strong>Kohn–Sham equations</strong>:</p><div class=\"dft-eq-box\" data-eqnum=\"1.8\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\left[-\\frac{\\hbar^2}{2m_0}\\nabla^2 + v_{\\mathrm{eff}}(\\mathbf{r})\\right]\\phi_i(\\mathbf{r}) = \\varepsilon_i\\,\\phi_i(\\mathbf{r}), \\qquad v_{\\mathrm{eff}}(\\mathbf{r}) = v_{\\mathrm{ext}}(\\mathbf{r}) + v_{\\mathrm{H}}(\\mathbf{r}) + v_{\\mathrm{xc}}(\\mathbf{r})\">\\left[-\\frac{\\hbar^2}{2m_0}\\nabla^2 + v_{\\mathrm{eff}}(\\mathbf{r})\\right]\\phi_i(\\mathbf{r}) = \\varepsilon_i\\,\\phi_i(\\mathbf{r}), \\qquad v_{\\mathrm{eff}}(\\mathbf{r}) = v_{\\mathrm{ext}}(\\mathbf{r}) + v_{\\mathrm{H}}(\\mathbf{r}) + v_{\\mathrm{xc}}(\\mathbf{r})</div><div class=\"dft-eq-num\">(1.8)</div></div><div class=\"dft-eq-note\">If $E_{\\mathrm{xc}}[n]$ were known exactly, Kohn–Sham DFT would return the <strong>exact</strong> ground-state density and total energy of any material.</div></div><div class=\"dft-callout dft-callout-tip\"><div class=\"dft-callout-title\">&#128161; Physical Insight &mdash; What Do Kohn–Sham Eigenvalues ε_i Really Mean?</div><div class=\"dft-callout-body\"><p>Strictly speaking, $\\varepsilon_i$ are Lagrange multipliers enforcing orbital normalization rather than experimental removal energies. However, <strong>Janak's Theorem</strong> proves $\\partial E_{\\mathrm{KS}} / \\partial f_i = \\varepsilon_i$, and for the exact functional, $\\varepsilon_{\\mathrm{HOMO}}$ equals minus the exact first ionization potential. Thus KS bands give very accurate dispersion topology while quantitative band gaps require Hybrid DFT or <i>GW</i> (Lecture 2).</p></div></div><h3>1.4 The Self-Consistent Field (SCF) Loop &amp; Pulay / Kerker Mixing</h3><p>Because $v_{\\mathrm{eff}}[n]$ requires knowing $n(\\mathbf{r})$, while computing $n(\\mathbf{r})$ requires solving Eq. (1.8), DFT solves this feedback cycle iteratively inside the <strong>SCF loop</strong>:</p><div class=\"dft-diagram-wrap\"><svg viewBox=\"0 0 860 155\" width=\"100%\" height=\"155\" role=\"img\" aria-label=\"Self-Consistent Field SCF Loop Flowchart\">\n              <defs><marker id=\"dftArr1\" viewBox=\"0 0 10 10\" refX=\"8\" refY=\"5\" markerWidth=\"6\" markerHeight=\"6\" orient=\"auto-start-reverse\"><path d=\"M 0 1 L 10 5 L 0 9 z\" fill=\"#b45309\"/></marker></defs>\n              <rect x=\"8\" y=\"22\" width=\"128\" height=\"58\" rx=\"8\" fill=\"#fdf3dc\" stroke=\"#b45309\" stroke-width=\"1.6\"/>\n              <text x=\"72\" y=\"45\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"700\" fill=\"#78350f\">1. Initial Guess</text>\n              <text x=\"72\" y=\"62\" text-anchor=\"middle\" font-size=\"10.5\" fill=\"#5c493c\">n_in(r) from atoms</text>\n              <line x1=\"136\" y1=\"51\" x2=\"168\" y2=\"51\" stroke=\"#b45309\" stroke-width=\"1.8\" marker-end=\"url(#dftArr1)\"/>\n              <rect x=\"172\" y=\"22\" width=\"144\" height=\"58\" rx=\"8\" fill=\"#eff6ff\" stroke=\"#1d4ed8\" stroke-width=\"1.6\"/>\n              <text x=\"244\" y=\"45\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"700\" fill=\"#1e3a8a\">2. Build v_eff[n]</text>\n              <text x=\"244\" y=\"62\" text-anchor=\"middle\" font-size=\"10.5\" fill=\"#334155\">v_ext + v_H + v_xc</text>\n              <line x1=\"316\" y1=\"51\" x2=\"348\" y2=\"51\" stroke=\"#b45309\" stroke-width=\"1.8\" marker-end=\"url(#dftArr1)\"/>\n              <rect x=\"352\" y=\"22\" width=\"148\" height=\"58\" rx=\"8\" fill=\"#eff6ff\" stroke=\"#1d4ed8\" stroke-width=\"1.6\"/>\n              <text x=\"426\" y=\"45\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"700\" fill=\"#1e3a8a\">3. Diagonalize H_KS</text>\n              <text x=\"426\" y=\"62\" text-anchor=\"middle\" font-size=\"10.5\" fill=\"#334155\">H_KS phi_i = e_i phi_i</text>\n              <line x1=\"500\" y1=\"51\" x2=\"532\" y2=\"51\" stroke=\"#b45309\" stroke-width=\"1.8\" marker-end=\"url(#dftArr1)\"/>\n              <rect x=\"536\" y=\"22\" width=\"144\" height=\"58\" rx=\"8\" fill=\"#eff6ff\" stroke=\"#1d4ed8\" stroke-width=\"1.6\"/>\n              <text x=\"608\" y=\"45\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"700\" fill=\"#1e3a8a\">4. Sum Density</text>\n              <text x=\"608\" y=\"62\" text-anchor=\"middle\" font-size=\"10.5\" fill=\"#334155\">n_out(r) = sum f_i |phi_i|^2</text>\n              <line x1=\"680\" y1=\"51\" x2=\"712\" y2=\"51\" stroke=\"#b45309\" stroke-width=\"1.8\" marker-end=\"url(#dftArr1)\"/>\n              <rect x=\"716\" y=\"22\" width=\"136\" height=\"58\" rx=\"8\" fill=\"#ecfdf5\" stroke=\"#047857\" stroke-width=\"1.8\"/>\n              <text x=\"784\" y=\"43\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"700\" fill=\"#065f46\">5. Converged?</text>\n              <text x=\"784\" y=\"59\" text-anchor=\"middle\" font-size=\"10\" fill=\"#047857\">|dE| &lt; tol &rarr; DONE!</text>\n              <text x=\"784\" y=\"72\" text-anchor=\"middle\" font-size=\"9.5\" fill=\"#475569\">Forces, Bands, Optics</text>\n              <path d=\"M 784 80 L 784 126 L 244 126 L 244 84\" fill=\"none\" stroke=\"#b45309\" stroke-width=\"1.7\" stroke-dasharray=\"5 3\" marker-end=\"url(#dftArr1)\"/>\n              <rect x=\"335\" y=\"110\" width=\"360\" height=\"30\" rx=\"6\" fill=\"#fffbeb\" stroke=\"#d97706\" stroke-width=\"1.2\"/>\n              <text x=\"515\" y=\"129\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"700\" fill=\"#92400e\">NO &rarr; Pulay DIIS + Kerker Damping: mix previous densities</text>\n            </svg></div><div class=\"dft-eq-box\" data-eqnum=\"1.9\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"G_{\\mathrm{Kerker}}(q) = A\\,\\frac{q^2}{q^2 + q_0^2}, \\qquad v_{\\mathrm{H}}(\\mathbf{q}) = \\frac{4\\pi n(\\mathbf{q})}{q^2}\">G_{\\mathrm{Kerker}}(q) = A\\,\\frac{q^2}{q^2 + q_0^2}, \\qquad v_{\\mathrm{H}}(\\mathbf{q}) = \\frac{4\\pi n(\\mathbf{q})}{q^2}</div><div class=\"dft-eq-num\">(1.9)</div></div><div class=\"dft-eq-note\">Because Hartree feedback $4\\pi/q^2$ diverges at long wavelength $q \\to 0$ (long simulation slabs or metals), naive mixing causes violent 'charge sloshing'. Multiplying residual steps by $G_{\\mathrm{Kerker}}(q)$ tames $q \\to 0$ oscillations smoothly.</div></div><div class=\"dft-callout dft-callout-work\"><div class=\"dft-callout-title\">&#129518; Worked Numerical Example &mdash; Quantifying Dimensionality Collapse & SCF Tolerance</div><div class=\"dft-callout-body\"><ul><li><strong>Dimensionality reduction:</strong> For a single unit cell of MoS<sub>2</sub> ($N=18$ valence electrons) on a coarse $20^3=8{,}000$-point 3D grid, the full wavefunction requires $8{,}000^{18} \\approx 1.8 \\times 10^{70}$ numbers; electron density $n(\\mathbf{r})$ needs only <strong>$8{,}000$ numbers</strong>.</li><li><strong>CASTEP SCF tolerance:</strong> For high-precision phonons or polarization, set <code>elec_energy_tol : 1e-8 eV</code> per atom so total energy noise stays orders of magnitude smaller than harmonic phonon shifts ($\\sim\\text{meV}$).</li></ul></div></div><div class=\"dft-callout dft-callout-warn\"><div class=\"dft-callout-title\">&#9888;&#65039; Common Pitfalls &amp; Practical Rules &mdash; Beginner Checklist: When Your SCF Refuses to Converge</div><div class=\"dft-callout-body\"><ul><li><strong>Symptom:</strong> Oscillating density energy in <strong>📉 Conv.</strong> (classic charge sloshing in metals or long vacuum slabs).</li><li><strong>Fix:</strong> Reduce <code>mix_charge_amp</code> (e.g., <code>0.8 &rarr; 0.3</code>), tune Kerker cutoff <code>mix_charge_gmax</code>, increase <code>nextra_bands</code> (at least 20–30% empty conduction states for metals), or enable smearing.</li><li><strong>Never ignore unconverged SCF:</strong> Stopping at <code>max_scf_cycles</code> corrupts forces, phonons, work functions, and optical spectra!</li></ul></div></div><div class=\"dft-lab-box\"><div class=\"dft-lab-head\"><div><div class=\"dft-lab-eyebrow\">HANDS-ON PRACTICE ON THIS WEBSITE</div><div class=\"dft-lab-title\">&#129514; Inspect Live SCF Convergence & Tune Convergence Parameters</div></div><div class=\"dft-lab-btns\"><button type=\"button\" class=\"btn btn-primary btn-sm\" onclick=\"openCastepToolFromLecture('convergence')\">&#128640; Open Convergence Tab &rarr;</button><button type='button' class='btn btn-outline btn-sm' onclick=\"openCastepToolFromLecture('files')\">&#128221; Open Files &amp; .param</button></div></div><div class=\"dft-lab-body\"><ol class='dft-steps'><li>Switch to <strong>Data Analysis &rarr; 📉 Conv.</strong> and load any CASTEP folder (e.g., <code>KCoHCF+K</code> or <code>J1+4</code>).</li><li>Examine the <strong>Total Energy / Enthalpy vs. SCF Iteration</strong> curve and confirm $\\log_{10}|\\Delta E/\\text{atom}|$ drops cleanly below the dashed tolerance threshold.</li><li>Open <strong>📝 Files</strong> to inspect raw <code>.castep</code> iteration tables and adjust <code>elec_energy_tol</code>, <code>mix_charge_amp</code>, or <code>max_scf_cycles</code> in the Parameter Builder.</li></ol></div></div>",
    "references": [
      {
        "authors": "M. Born & R. Oppenheimer",
        "title": "Zur Quantentheorie der Molekeln (Adiabatic Nuclear–Electronic Separation)",
        "venue": "Ann. Phys. 389, 457–484",
        "year": "1927",
        "doi": "10.1002/andp.19273892002"
      },
      {
        "authors": "P. Hohenberg & W. Kohn",
        "title": "Inhomogeneous Electron Gas",
        "venue": "Phys. Rev. 136, B864–B871",
        "year": "1964",
        "doi": "10.1103/PhysRev.136.B864"
      },
      {
        "authors": "W. Kohn & L. J. Sham",
        "title": "Self-Consistent Equations Including Exchange and Correlation Effects",
        "venue": "Phys. Rev. 140, A1133–A1138",
        "year": "1965",
        "doi": "10.1103/PhysRev.140.A1133"
      },
      {
        "authors": "M. Levy",
        "title": "Universal Variational Functionals of Electron Densities",
        "venue": "Proc. Natl. Acad. Sci. USA 76, 6062–6065",
        "year": "1979",
        "doi": "10.1073/pnas.76.12.6062"
      },
      {
        "authors": "M. C. Payne et al.",
        "title": "Iterative Minimization Techniques for Ab Initio Total-Energy Calculations",
        "venue": "Rev. Mod. Phys. 64, 1045–1097",
        "year": "1992",
        "doi": "10.1103/RevModPhys.64.1045"
      },
      {
        "authors": "R. M. Martin",
        "title": "Electronic Structure: Basic Theory and Practical Methods (2nd Ed.)",
        "venue": "Cambridge University Press",
        "year": "2020",
        "doi": "10.1017/9781108555586"
      }
    ],
    "quiz": {
      "title": "Lecture 1 Mastery Check: Quantum Foundations & Kohn–Sham DFT",
      "durationMinutes": 10,
      "passingPct": 70,
      "questions": [
        {
          "prompt": "Why does directly solving the many-electron wavefunction $\\psi(\\mathbf{r}_1, \\dots, \\mathbf{r}_N)$ become impossible for real solids?",
          "options": [
            "Its storage scales exponentially as $M^{3N}$ with electron count $N$",
            "Schrödinger's equation violates energy conservation in crystals",
            "Electrons possess infinite rest mass under periodic boundary conditions",
            "Nuclei cannot be modeled with point charges"
          ],
          "correctIndex": 0,
          "explanation": "Each electron adds 3 spatial dimensions, so on an $M$-point 3D grid the discrete wavefunction requires $M^{3N}$ complex numbers."
        },
        {
          "prompt": "What physical property justifies the Born–Oppenheimer approximation?",
          "options": [
            "Electrons carry zero electric charge",
            "Nuclei are thousands of times heavier than electrons ($M_I \\gg m_e$), so electrons follow nuclear positions adiabatically",
            "Nuclei move faster than valence electrons inside covalent bonds",
            "Electron-electron repulsion vanishes inside metals"
          ],
          "correctIndex": 1,
          "explanation": "Because $M_I/m_e \\ge 1836$, electrons relax instantaneously compared to atomic nuclei, giving a parametric Potential Energy Surface $E(\\{\\mathbf{R}_I\\})$."
        },
        {
          "prompt": "Hohenberg–Kohn Theorem I establishes that every ground-state property of an interacting electron system is uniquely determined by:",
          "options": [
            "Only the 3N-dimensional correlated wavefunction",
            "The 3-dimensional ground-state electron density $n_0(\\mathbf{r})$",
            "The atomic mass numbers $M_I$ alone",
            "The unoccupied excited conduction bands"
          ],
          "correctIndex": 1,
          "explanation": "Theorem I proves a one-to-one mapping between $n_0(\\mathbf{r})$, the external potential $v_{\\mathrm{ext}}(\\mathbf{r})$ (up to a constant), and the ground-state Hamiltonian."
        },
        {
          "prompt": "In Hohenberg–Kohn Theorem II (the variational principle), what happens if you evaluate $E[n]$ on an inaccurate trial electron density $n \\neq n_0$?",
          "options": [
            "$E[n]$ drops below the true ground-state energy $E_0$",
            "$E[n]$ always stays greater than or equal to the true ground-state energy $E_0$",
            "$E[n]$ becomes purely imaginary",
            "$E[n]$ equals zero"
          ],
          "correctIndex": 1,
          "explanation": "The functional $E[n]$ hits its strict global minimum only at the exact ground-state density $n_0(\\mathbf{r})$, provided the exact universal functional is used."
        },
        {
          "prompt": "How does the Kohn–Sham ansatz solve the inaccuracy of purely density-based kinetic energy models like Thomas–Fermi?",
          "options": [
            "By mapping the system to fictitious non-interacting electrons using orbitals $\\phi_i(\\mathbf{r})$ to compute $T_{\\mathrm{s}}[\\{\\phi_i\\}]$ accurately",
            "By setting all electron kinetic energy to zero",
            "By replacing Coulomb repulsion with harmonic springs",
            "By ignoring valence electrons entirely"
          ],
          "correctIndex": 0,
          "explanation": "Computing the single-particle kinetic energy $T_{\\mathrm{s}}$ via orbitals captures atomic shell structure while isolating many-body differences in $E_{\\mathrm{xc}}[n]$."
        },
        {
          "prompt": "Which term in the Kohn–Sham energy functional $E_{\\mathrm{KS}}[n]$ collects the unknown quantum exchange and correlation effects?",
          "options": [
            "Classical Hartree energy $E_{\\mathrm{H}}[n]$",
            "Exchange–correlation functional $E_{\\mathrm{xc}}[n]$",
            "Nuclear Ewald repulsion $E_{\\mathrm{II}}$",
            "External ion-electron attraction $\\int v_{\\mathrm{ext}} n\\,\\mathrm{d}^3\\mathbf{r}$"
          ],
          "correctIndex": 1,
          "explanation": "All remaining many-body exchange, Coulomb correlation, and $(T - T_{\\mathrm{s}})$ kinetic residual live inside $E_{\\mathrm{xc}}[n]$."
        },
        {
          "prompt": "According to Janak's theorem, what does the derivative $\\partial E_{\\mathrm{KS}} / \\partial f_i$ of total energy with respect to orbital occupation $f_i$ equal?",
          "options": [
            "The Hartree potential at infinity",
            "The Kohn–Sham orbital eigenvalue $\\varepsilon_i$",
            "The total nuclear mass",
            "The plane-wave kinetic cutoff $E_{\\mathrm{cut}}$"
          ],
          "correctIndex": 1,
          "explanation": "Janak proved $\\partial E_{\\mathrm{KS}}/\\partial f_i = \\varepsilon_i$, linking KS eigenvalues rigorously to DFT total-energy slopes."
        },
        {
          "prompt": "Why must Kohn–Sham equations be solved inside a Self-Consistent Field (SCF) loop rather than in one step?",
          "options": [
            "Nuclear coordinates change during every single SCF cycle",
            "The effective potential $v_{\\mathrm{eff}}[n]$ depends on the very electron density $n(\\mathbf{r})$ obtained from solving for $\\phi_i(\\mathbf{r})$",
            "Pseudopotentials vary randomly with wall-clock time",
            "Fourier transforms only work after two iterations"
          ],
          "correctIndex": 1,
          "explanation": "Since $v_{\\mathrm{H}}[n]$ and $v_{\\mathrm{xc}}[n]$ depend on $n(\\mathbf{r})$, input and output densities must match within tolerance."
        },
        {
          "prompt": "In long simulation cells or metals, why does Kerker preconditioning suppress 'charge sloshing'?",
          "options": [
            "It multiplies long-wavelength $q \\to 0$ density residuals by $q^2/(q^2 + q_0^2)$, damping the $4\\pi/q^2$ Hartree instability",
            "It deletes all conduction electrons from the cell",
            "It raises the plane-wave cutoff above 5,000 eV automatically",
            "It freezes every atomic position in place"
          ],
          "correctIndex": 0,
          "explanation": "The reciprocal Hartree kernel $4\\pi/q^2$ diverges as $q \\to 0$; Kerker damping scales long-wavelength steps smoothly down."
        },
        {
          "prompt": "Inside Data Analysis -> Conv., which indicator verifies that an SCF calculation is safely converged?",
          "options": [
            "Non-zero atomic forces on every ion",
            "All $|\\Delta E / \\text{atom}|$ drops smoothly below <code>elec_energy_tol</code> without wild oscillation",
            "Total SCF cycles equal <code>max_scf_cycles</code> with large energy jumps",
            "Setting spin polarization to random"
          ],
          "correctIndex": 1,
          "explanation": "Convergence requires the iterative energy change per atom to fall monotonically beneath the user threshold (<code>elec_energy_tol</code>) before halting."
        }
      ]
    }
  },
  {
    "id": "lec2",
    "num": 2,
    "shortTab": "L2: XC, DFT-D & +U",
    "level": "Basic → Interm.",
    "levelClass": "basic",
    "readTime": "20 min",
    "toolPane": "files",
    "toolName": "Param Builder & Files",
    "title": "Lecture 2: Exchange–Correlation Functionals, Van der Waals (DFT-D) & Strongly Correlated DFT+U",
    "subtitle": "Understanding Pauli exchange, Coulomb correlation holes, Perdew's Jacob's Ladder (LDA -> PBE -> SCAN -> HSE06), why DFT underestimates band gaps, dispersion forces in 2D bilayers, and Hubbard +U.",
    "keywords": "exchange correlation lda pbe pbesol gga meta-gga scan hse06 hybrid band gap self-interaction error derivative discontinuity vdW dft-d2 dft-d3 tkachenko scheffler dft+u hubbard dudarev param",
    "objectives": [
      "Visualize physically why electrons create an 'exchange–correlation hole' around themselves and why ignoring it over-binds or under-predicts gaps.",
      "Navigate Perdew's Jacob's Ladder from LDA and GGA (PBE/PBEsol) to meta-GGA (SCAN/r2SCAN) and range-separated hybrids (HSE06).",
      "Explain why PBE underestimates semiconductor band gaps by 30–50% via Self-Interaction Error (SIE) and derivative discontinuity.",
      "Choose the right van der Waals (DFT-D3 / TS) and Dudarev DFT+U settings in CASTEP Parameter Builder and measure interlayer spacings in Post-Data."
    ],
    "contentHtml": "<div class=\"dft-callout dft-callout-intuition\"><div class=\"dft-callout-title\">&#129504; Intuitive Picture (Start From Zero) &mdash; Exchange & Correlation: Why Electrons Social-Distance</div><div class=\"dft-callout-body\"><p>If electrons only felt the classical average density cloud ($E_{\\mathrm{H}}[n]$), an electron at point $\\mathbf{r}$ would repel <em>everybody—including itself</em>—and two nearby electrons would not dodge one another instantaneously. In real quantum physics, two effects dig a positive depletion zone—the <strong>exchange–correlation hole</strong>—around each electron:</p><ul><li><strong>Exchange (Pauli exclusion):</strong> Identical-spin electrons are strictly forbidden to occupy the same spatial point—zero self-interaction and softer repulsion between parallel spins.</li><li><strong>Correlation (Coulomb avoidance):</strong> Even opposite-spin electrons dance dynamically out of each other's way to minimize $1/|\\mathbf{r}_i-\\mathbf{r}_j|$ repulsion.</li></ul><p>Every functional (<code>LDA</code>, <code>PBE</code>, <code>SCAN</code>, <code>HSE06</code>) is simply a smarter recipe for approximating this missing exchange–correlation hole energy $E_{\\mathrm{xc}}[n]$.</p></div></div><h3>2.1 Inside $E_{\\mathrm{xc}}[n]$ &amp; Why PBE Underestimates Band Gaps</h3><p>When you add one electron to an $N$-electron semiconductor, the exact chemical potential jumps abruptly across the band gap $E_{\\mathrm{g}}^{\\mathrm{exact}}$ because $v_{\\mathrm{xc}}(\\mathbf{r})$ shifts by a constant <strong>derivative discontinuity $\\Delta_{\\mathrm{xc}}$</strong>. Semilocal DFT (LDA and GGA/PBE) varies smoothly with density, giving $\\Delta_{\\mathrm{xc}} = 0$ and leaving a residual <strong>Self-Interaction Error (SIE)</strong> that artificially pushes occupied states up—underestimating semiconductor band gaps by 30–50%:</p><div class=\"dft-eq-box\" data-eqnum=\"2.1\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"E_{\\mathrm{g}}^{\\mathrm{exact}} = E_{\\mathrm{g}}^{\\mathrm{KS}} + \\Delta_{\\mathrm{xc}}, \\qquad E_{\\mathrm{g}}^{\\mathrm{PBE}} \\approx (0.5\\text{–}0.75)\\,E_{\\mathrm{g}}^{\\mathrm{exp}}\">E_{\\mathrm{g}}^{\\mathrm{exact}} = E_{\\mathrm{g}}^{\\mathrm{KS}} + \\Delta_{\\mathrm{xc}}, \\qquad E_{\\mathrm{g}}^{\\mathrm{PBE}} \\approx (0.5\\text{–}0.75)\\,E_{\\mathrm{g}}^{\\mathrm{exp}}</div><div class=\"dft-eq-num\">(2.1)</div></div><div class=\"dft-eq-note\">Hybrid functionals such as <strong>HSE06</strong> mix 25% exact Fock exchange in the short range, partially restoring $\\Delta_{\\mathrm{xc}}$ and reducing SIE to reproduce experimental gaps.</div></div><h3>2.2 Perdew's Jacob's Ladder of XC Functionals</h3><p>John Perdew classified $E_{\\mathrm{xc}}$ approximations into five ascending rungs trading computational speed for quantum exactness:</p><div class=\"dft-table-wrap\"><table class=\"dft-table\">\n              <thead><tr><th>Rung</th><th>Ingredients at $\\mathbf{r}$</th><th>Popular Examples</th><th>CASTEP Cost</th><th>Best Strength &amp; Known Bias</th></tr></thead>\n              <tbody>\n                <tr><td><strong>1. LDA</strong></td><td>Local density $n(\\mathbf{r})$ only (uniform gas)</td><td>CA-PZ, PW92</td><td>1&times; (fastest)</td><td>Accurate phonon frequencies; over-binds lattices by 1–3%, tiny gaps</td></tr>\n                <tr><td><strong>2. GGA</strong></td><td>$n(\\mathbf{r})$ + gradient $|\\nabla n(\\mathbf{r})|$</td><td><strong>PBE</strong>, <strong>PBEsol</strong>, RPBE</td><td>~1.1&times;</td><td>PBE = universal workhorse; PBEsol improves bulk lattice constants; misses vdW</td></tr>\n                <tr><td><strong>3. Meta-GGA</strong></td><td>$n, \\nabla n$ + kinetic density $\\tau(\\mathbf{r}) = \\frac{1}{2}\\sum |\\nabla\\phi_i|^2$</td><td><strong>SCAN</strong>, <strong>r<sup>2</sup>SCAN</strong></td><td>~2–4&times;</td><td>Near-exact lattice constants, polymorphism, and improves gaps without $+U$</td></tr>\n                <tr><td><strong>4. Hybrid</strong></td><td>25% Exact Hartree–Fock exchange $+ 75\\%$ GGA</td><td><strong>HSE06</strong>, PBE0, B3LYP</td><td>20–80&times;</td><td>Benchmark semiconductor band gaps, defect levels, and polarons</td></tr>\n                <tr><td><strong>5. RPA / Double-Hybrid</strong></td><td>Includes unoccupied virtual orbitals $\\phi_a(\\mathbf{r})$</td><td>ACFDT-RPA</td><td>&gt;200&times;</td><td>Exact long-range dispersion &amp; phase-transition benchmark</td></tr>\n              </tbody>\n            </table></div><div class=\"dft-eq-box\" data-eqnum=\"2.2\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"E_{\\mathrm{xc}}^{\\mathrm{HSE06}} = \\frac{1}{4}E_{\\mathrm{x}}^{\\mathrm{HF,SR}}(\\omega_{\\mathrm{scr}}) + \\frac{3}{4}E_{\\mathrm{x}}^{\\mathrm{PBE,SR}}(\\omega_{\\mathrm{scr}}) + E_{\\mathrm{x}}^{\\mathrm{PBE,LR}}(\\omega_{\\mathrm{scr}}) + E_{\\mathrm{c}}^{\\mathrm{PBE}}\">E_{\\mathrm{xc}}^{\\mathrm{HSE06}} = \\frac{1}{4}E_{\\mathrm{x}}^{\\mathrm{HF,SR}}(\\omega_{\\mathrm{scr}}) + \\frac{3}{4}E_{\\mathrm{x}}^{\\mathrm{PBE,SR}}(\\omega_{\\mathrm{scr}}) + E_{\\mathrm{x}}^{\\mathrm{PBE,LR}}(\\omega_{\\mathrm{scr}}) + E_{\\mathrm{c}}^{\\mathrm{PBE}}</div><div class=\"dft-eq-num\">(2.2)</div></div><div class=\"dft-eq-note\">With screening parameter $\\omega_{\\mathrm{scr}} = 0.20\\,\\text{Å}^{-1}$ (0.11 Bohr<sup>&minus;1</sup>), HSE06 evaluates exact Fock exchange cleanly in periodic solids where long-range HF exchange otherwise diverges.</div></div><h3>2.3 Long-Range Van der Waals Dispersion (DFT-D2, DFT-D3 &amp; TS)</h3><p>If two neutral graphene sheets sit $3.4\\,\\text{Å}$ apart, their densities barely overlap! Since LDA/PBE only examine local density at point $\\mathbf{r}$, PBE predicts nearly zero attraction between 2D layers and expands interlayer gaps severely. Real quantum fluctuations induce instantaneous dipoles scaling as $-C_6/R^6$. Pairwise dispersion corrections add this missing binding tail:</p><div class=\"dft-eq-box\" data-eqnum=\"2.3\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"E_{\\mathrm{tot}}^{\\mathrm{DFT-D}} = E_{\\mathrm{KS}} - \\sum_{A &lt; B} f_{\\mathrm{damp}}(R_{AB})\\,\\frac{C_{6}^{AB}}{R_{AB}^6}\">E_{\\mathrm{tot}}^{\\mathrm{DFT-D}} = E_{\\mathrm{KS}} - \\sum_{A &lt; B} f_{\\mathrm{damp}}(R_{AB})\\,\\frac{C_{6}^{AB}}{R_{AB}^6}</div><div class=\"dft-eq-num\">(2.3)</div></div><div class=\"dft-eq-note\"><strong>Grimme DFT-D3</strong> (with Becke–Johnson damping) and <strong>Tkatchenko–Scheffler (TS)</strong> compute coordination- or Hirshfeld-volume-aware $C_6$ coefficients dynamically (CASTEP keyword: <code>sedc_apply: true</code>, <code>sedc_scheme: TS</code> or <code>D3</code>).</div></div><h3>2.4 Strongly Correlated $3d/4f$ Systems: Dudarev DFT+$U$</h3><p>In transition-metal oxides, Prussian-blue batteries (like <code>KCoHCF</code>), and $4f$ magnets, localized $d$ and $f$ orbitals experience strong Self-Interaction Error that unphysically smears electrons across neighboring sites and collapses Mott/charge-transfer band gaps into false metals. <strong>Dudarev's simplified DFT+$U$</strong> adds an energy penalty proportional to $U_{\\mathrm{eff}} = U - J$ that favors integer orbital occupancies $n_m^\\sigma \\in \\{0, 1\\}$:</p><div class=\"dft-eq-box\" data-eqnum=\"2.4\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"E_{\\mathrm{DFT}+U} = E_{\\mathrm{DFT}} + \\frac{U_{\\mathrm{eff}}}{2}\\sum_{I,\\sigma}\\sum_{m}\\left[n_{m}^{I\\sigma} - \\left(n_{m}^{I\\sigma}\\right)^2\\right] = E_{\\mathrm{DFT}} + \\frac{U_{\\mathrm{eff}}}{2}\\sum_{I,\\sigma}\\mathrm{Tr}\\!\\left[\\mathbf{n}^{I\\sigma}\\left(1 - \\mathbf{n}^{I\\sigma}\\right)\\right]\">E_{\\mathrm{DFT}+U} = E_{\\mathrm{DFT}} + \\frac{U_{\\mathrm{eff}}}{2}\\sum_{I,\\sigma}\\sum_{m}\\left[n_{m}^{I\\sigma} - \\left(n_{m}^{I\\sigma}\\right)^2\\right] = E_{\\mathrm{DFT}} + \\frac{U_{\\mathrm{eff}}}{2}\\sum_{I,\\sigma}\\mathrm{Tr}\\!\\left[\\mathbf{n}^{I\\sigma}\\left(1 - \\mathbf{n}^{I\\sigma}\\right)\\right]</div><div class=\"dft-eq-num\">(2.4)</div></div><div class=\"dft-eq-note\">Because $n - n^2 = 0$ at $n=0$ or $1$ and peaks at $n=0.5$, DFT+$U$ penalizes fractional orbital smearing and opens realistic $d$-band splittings and spin moments.</div></div><div class=\"dft-callout dft-callout-work\"><div class=\"dft-callout-title\">&#129518; Worked Numerical Example &mdash; Choosing XC + Dispersion for a Bilayer Heterostructure</div><div class=\"dft-callout-body\"><p>Consider a bilayer MoS<sub>2</sub>/WS<sub>2</sub> stack ($E_{\\mathrm{g}}^{\\mathrm{exp}} \\approx 1.3\\,\\text{eV}$, $d_{\\mathrm{int}} \\approx 6.2\\,\\text{Å}$ atom-to-atom Mo–W):</p><ol><li><strong>Step 1 (Geometry + Interlayer Distance):</strong> Relax coordinates using <code>PBE + TS</code> or <code>PBE + DFT-D3</code> (pure PBE without dispersion drifts $d_{\\mathrm{int}}$ &gt; 0.5 &Aring; too large!).</li><li><strong>Step 2 (Band Gap):</strong> Run single-point <strong>HSE06</strong> on the converged <code>PBE+D3</code> geometry, or apply a Levine–Allan Scissors shift inside <strong>Optics</strong> &amp; <strong>Band/PDOS</strong> if using PBE bands.</li></ol></div></div><div class=\"dft-callout dft-callout-warn\"><div class=\"dft-callout-title\">&#9888;&#65039; Common Pitfalls &amp; Practical Rules &mdash; Avoid Mixing Functionals Across Energy Differences</div><div class=\"dft-callout-body\">Never compare total energies ($E_{\\mathrm{ads}}, E_{\\mathrm{f}}$) computed with PBE against PBE+D3 or different $U_{\\mathrm{eff}}$ values—different $E_{\\mathrm{xc}}$ baselines shift core reference energies by several eV per atom! Keep identical functional, dispersion, $U$, and $E_{\\mathrm{cut}}$ across reactants and products.</div></div><div class=\"dft-lab-box\"><div class=\"dft-lab-head\"><div><div class=\"dft-lab-eyebrow\">HANDS-ON PRACTICE ON THIS WEBSITE</div><div class=\"dft-lab-title\">&#129514; Configure XC/DFT-D/+U in Files & Measure Interlayer Distances</div></div><div class=\"dft-lab-btns\"><button type=\"button\" class=\"btn btn-primary btn-sm\" onclick=\"openCastepToolFromLecture('files')\">&#128640; Open Param Builder & Files &rarr;</button><button type='button' class='btn btn-outline btn-sm' onclick=\"openCastepToolFromLecture('post-data:distances')\">&#128208; Open Post-Data Distances</button></div></div><div class=\"dft-lab-body\"><ol class='dft-steps'><li>Open <strong>Data Analysis &rarr; 📝 Files</strong> and inspect <code>xc_functional</code>, <code>sedc_apply</code> (dispersion), and <code>hubbard_u</code> blocks in real CASTEP <code>.param</code> files.</li><li>Jump to <strong>Field &amp; Param Post-Processing &rarr; 📐 1. Distances</strong> and upload multiple relaxed structures (e.g., PBE vs PBE-D3 or varying E-field) to quantify interlayer spacing $d_{\\mathrm{int}}$ and bond-length response quantitatively!</li></ol></div></div>",
    "references": [
      {
        "authors": "J. P. Perdew & K. Schmidt",
        "title": "Jacob's Ladder of Density Functional Approximations",
        "venue": "AIP Conf. Proc. 577, 1–20",
        "year": "2001",
        "doi": "10.1063/1.1390175"
      },
      {
        "authors": "J. P. Perdew, K. Burke & M. Ernzerhof",
        "title": "Generalized Gradient Approximation Made Simple (PBE)",
        "venue": "Phys. Rev. Lett. 77, 3865–3868",
        "year": "1996",
        "doi": "10.1103/PhysRevLett.77.3865"
      },
      {
        "authors": "J. Heyd, G. E. Scuseria & M. Ernzerhof",
        "title": "Hybrid Functionals Based on a Screened Coulomb Potential (HSE06)",
        "venue": "J. Chem. Phys. 118, 8207–8215",
        "year": "2003",
        "doi": "10.1063/1.1564060"
      },
      {
        "authors": "J. Sun, A. Ruzsinszky & J. P. Perdew",
        "title": "Strongly Constrained and Appropriately Normed Semilocal Functional (SCAN)",
        "venue": "Phys. Rev. Lett. 115, 036402",
        "year": "2015",
        "doi": "10.1103/PhysRevLett.115.036402"
      },
      {
        "authors": "S. Grimme et al.",
        "title": "Ab Initio Parametrization of DFT-D3 Dispersion Correction",
        "venue": "J. Chem. Phys. 132, 154104",
        "year": "2010",
        "doi": "10.1063/1.3382344"
      },
      {
        "authors": "A. Tkatchenko & M. Scheffler",
        "title": "Accurate Molecular Van Der Waals Interactions from Electron Density",
        "venue": "Phys. Rev. Lett. 102, 073005",
        "year": "2009",
        "doi": "10.1103/PhysRevLett.102.073005"
      },
      {
        "authors": "S. L. Dudarev et al.",
        "title": "LSDA+U Study of Nickel Oxide",
        "venue": "Phys. Rev. B 57, 1505–1509",
        "year": "1998",
        "doi": "10.1103/PhysRevB.57.1505"
      }
    ],
    "quiz": {
      "title": "Lecture 2 Mastery Check: Functionals, Van der Waals & DFT+U",
      "durationMinutes": 10,
      "passingPct": 70,
      "questions": [
        {
          "prompt": "Physically, what two quantum effects make up the Exchange–Correlation functional $E_{\\mathrm{xc}}[n]$ beyond classical Hartree repulsion?",
          "options": [
            "Gravitational attraction and nuclear spin",
            "Pauli exchange (same-spin avoidance) and Coulomb correlation (opposite-spin dynamic avoidance)",
            "Thermal phonon vibration and radiation damping",
            "Classical capacitance and Joule heating"
          ],
          "correctIndex": 1,
          "explanation": "Electrons dig a surrounding exchange-correlation hole via Pauli exclusion and dynamical Coulomb avoidance."
        },
        {
          "prompt": "Why do semilocal functionals like LDA and PBE systematically underestimate semiconductor band gaps by 30–50%?",
          "options": [
            "They vanish the derivative discontinuity $\\Delta_{\\mathrm{xc}}$ and suffer from Self-Interaction Error (SIE)",
            "They always set plane-wave cutoff too high",
            "They include 100% Hartree–Fock exchange",
            "They freeze nuclear coordinates"
          ],
          "correctIndex": 0,
          "explanation": "Smooth semilocal functionals yield $\\Delta_{\\mathrm{xc}} = 0$ and destabilize occupied orbitals via uncancelled self-repulsion."
        },
        {
          "prompt": "On Perdew's Jacob's Ladder, which ingredient distinguishes meta-GGA functionals (e.g., SCAN, r2SCAN) from standard GGA (PBE)?",
          "options": [
            "Non-interacting kinetic energy density $\\tau(\\mathbf{r})$ in addition to $n(\\mathbf{r})$ and $\\nabla n(\\mathbf{r})$",
            "Unoccupied conduction-band energies only",
            "Full exact Hartree–Fock exchange in vacuum",
            "Empirical spring constants between nearest neighbors"
          ],
          "correctIndex": 0,
          "explanation": "Meta-GGAs incorporate $\\tau(\\mathbf{r}) = \\frac{1}{2}\\sum_i |\\nabla\\phi_i|^2$, distinguishing single-bond, metallic, and weak-bond regions."
        },
        {
          "prompt": "How does the HSE06 hybrid functional improve band gaps over PBE while keeping periodic crystal calculations tractable?",
          "options": [
            "It mixes 25% exact Hartree–Fock exchange exclusively in the short range (screened by $\\omega$)",
            "It drops the electron kinetic energy operator completely",
            "It removes all core electrons via classical electrostatics",
            "It sets temperature to 10,000 K"
          ],
          "correctIndex": 0,
          "explanation": "Short-range screening cuts off the slowly decaying $1/r$ Coulomb exchange tail in solids while restoring part of $\\Delta_{\\mathrm{xc}}$."
        },
        {
          "prompt": "When relaxing 2D bilayers or molecular adsorption on surfaces, why must dispersion corrections (DFT-D3 or TS) be activated?",
          "options": [
            "Semilocal PBE decays exponentially with density and misses long-range $-C_6/R^6$ London van der Waals attraction",
            "Dispersion forces repel graphene layers infinitely apart",
            "DFT-D3 replaces pseudopotentials for light elements",
            "TS enforces periodic boundary wrapping"
          ],
          "correctIndex": 0,
          "explanation": "Where electron clouds of adjacent 2D sheets do not overlap, semilocal $E_{\\mathrm{xc}}$ predicts zero binding; DFT-D/TS restores the $-C_6/R^6$ attraction."
        },
        {
          "prompt": "What distinguishes Tkatchenko–Scheffler (TS) dispersion from empirical DFT-D2?",
          "options": [
            "TS computes atom-in-molecule $C_6$ coefficients dynamically from Hirshfeld valence density volumes",
            "TS uses identical constant $C_6$ for all carbon environments",
            "TS only works on 1D nanotubes",
            "TS omits damping functions at short range"
          ],
          "correctIndex": 0,
          "explanation": "TS rescales free-atom polarizabilities and $C_6$ weights continuously using the converged Hirshfeld partitioning density."
        },
        {
          "prompt": "In Dudarev's DFT+$U$ Hamiltonian, what does adding $\\frac{U_{\\mathrm{eff}}}{2}\\mathrm{Tr}[\\mathbf{n}(1-\\mathbf{n})]$ accomplish for localized $3d/4f$ ions?",
          "options": [
            "Penalizes fractional orbital occupations $n \\in (0,1)$, favoring integer orbital occupancy ($0$ or $1$) and correcting over-delocalization",
            "Forces all $d$ electrons into plane-wave continuum states",
            "Cancels spin-orbit coupling to zero",
            "Reduces cell volume by 50%"
          ],
          "correctIndex": 0,
          "explanation": "Since $n(1-n)$ is maximum at $0.5$ and zero at $n=0,1$, Dudarev+$U$ drives localized states toward integer occupancy, opening Mott/CT gaps."
        },
        {
          "prompt": "Which GGA functional is specifically re-parametrized to recover accurate lattice constants and surface energies of densely packed bulk solids?",
          "options": [
            "PBEsol",
            "Hartree-only",
            "Thomas–Fermi",
            "Random-phase RPA"
          ],
          "correctIndex": 0,
          "explanation": "PBEsol restores the exact second-order gradient expansion coefficient for slowly varying densities in solids, reducing PBE lattice overexpansion."
        },
        {
          "prompt": "Why is it invalid to compare $E_{\\mathrm{slab+ads}}^{\\mathrm{HSE06}}$ directly against $E_{\\mathrm{slab}}^{\\mathrm{PBE}} + E_{\\mathrm{gas}}^{\\mathrm{PBE}}$ to get adsorption energy?",
          "options": [
            "Different XC functionals have vastly different absolute total-energy references, introducing artificial offsets of tens of eV",
            "HSE06 cannot evaluate gas-phase molecules",
            "Adsorption energies are independent of total energies",
            "Slab cells require different Planck constants"
          ],
          "correctIndex": 0,
          "explanation": "Energy differences are only physically meaningful when reactants, products, and references share identical functional, dispersion, $U$, and cutoff settings."
        },
        {
          "prompt": "Which website module lets you quickly compare interlayer spacing $d_{\\mathrm{int}}$ and bond lengths across relaxed structures using PBE vs. PBE+D3?",
          "options": [
            "Field & Param Post-Processing -> 1. Distances",
            "Data Analysis -> AIMD RDF",
            "Research -> Weekly Report",
            "Data Analysis -> Stoner"
          ],
          "correctIndex": 0,
          "explanation": "The Post-Data Distances tab parses multiple CIF/CELL/CASTEP structures side-by-side to track interlayer spacing and bond trends."
        }
      ]
    }
  },
  {
    "id": "lec3",
    "num": 3,
    "shortTab": "L3: Bloch & PW/PP",
    "level": "Basic → Interm.",
    "levelClass": "basic",
    "readTime": "20 min",
    "toolPane": "builder",
    "toolName": "3D View & Slab",
    "title": "Lecture 3: Periodic Crystals, Bloch's Theorem, Plane Waves, Pseudopotentials & k-Sampling",
    "subtitle": "Understanding real vs. reciprocal space from scratch, why plane-wave cutoff E_cut controls basis completeness, how USPP/PAW pseudopotentials accelerate speed, and how to design 2D slabs with vacuum.",
    "keywords": "crystal lattice bravais reciprocal brillouin zone bloch theorem plane wave cutoff ecut pseudopotential ncpp uspp paw otfg monkhorst pack kpoint smearing methfessel paxton slab vacuum miller index",
    "objectives": [
      "Convert fractional crystal coordinates to Cartesian Ångström positions and dual reciprocal lattice vectors B.",
      "Explain Bloch's Theorem intuitively (plane wave modulated by unit-cell periodicity) and truncate bases using kinetic cutoff E_cut.",
      "Compare Norm-Conserving (NCPP), Ultrasoft (USPP/OTFG), and PAW pseudopotentials visually and computationally.",
      "Select converged Monkhorst–Pack k-meshes, metallic smearing temperatures, and 2D slab vacuum layers in 3D View & Slab Builder."
    ],
    "contentHtml": "<div class=\"dft-callout dft-callout-intuition\"><div class=\"dft-callout-title\">&#129504; Intuitive Picture (Start From Zero) &mdash; How Do We Simulate 10^23 Atoms Using Only 5 Atoms in Memory?</div><div class=\"dft-callout-body\"><p>A macroscopic crystal contains roughly $10^{23}$ atoms—impossible to simulate directly. Instead, because crystals repeat the same atomic motif periodically in all 3 directions like wallpaper tiles, DFT places <strong>one unit cell</strong> inside Periodic Boundary Conditions (PBC). An electron leaving the right wall re-enters seamlessly from the left wall.</p><p>Waves propagating through a periodic lattice behave like sound in a corrugated pipe: they obey <strong>Bloch's Theorem</strong> and only need to be sampled over one fundamental frequency box—the <strong>First Brillouin Zone</strong>—whose wavevector sampling is your <code>k-point grid</code>.</p></div></div><h3>3.1 Real-Space Unit Cells &amp; Reciprocal Lattices</h3><p>A unit cell is defined by three lattice vectors <span class=\"dft-vec\">a</span><sub>1</sub>, <span class=\"dft-vec\">a</span><sub>2</sub>, <span class=\"dft-vec\">a</span><sub>3</sub> spanning volume $\\Omega = |\\mathbf{a}_1 \\cdot (\\mathbf{a}_2 \\times \\mathbf{a}_3)|$. Every atom sits at Cartesian coordinate $\\mathbf{r} = f_1\\mathbf{a}_1 + f_2\\mathbf{a}_2 + f_3\\mathbf{a}_3$ in fractional units $(f_1,f_2,f_3) \\in [0,1)$. The dual <strong>reciprocal lattice</strong> vectors (units: &Aring;<sup>&minus;1</sup>) satisfy $\\mathbf{b}_i \\cdot \\mathbf{a}_j = 2\\pi\\delta_{ij}$:</p><div class=\"dft-eq-box\" data-eqnum=\"3.1\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\mathbf{b}_1 = \\frac{2\\pi}{\\Omega}(\\mathbf{a}_2 \\times \\mathbf{a}_3), \\qquad \\mathbf{b}_2 = \\frac{2\\pi}{\\Omega}(\\mathbf{a}_3 \\times \\mathbf{a}_1), \\qquad \\mathbf{b}_3 = \\frac{2\\pi}{\\Omega}(\\mathbf{a}_1 \\times \\mathbf{a}_2)\">\\mathbf{b}_1 = \\frac{2\\pi}{\\Omega}(\\mathbf{a}_2 \\times \\mathbf{a}_3), \\qquad \\mathbf{b}_2 = \\frac{2\\pi}{\\Omega}(\\mathbf{a}_3 \\times \\mathbf{a}_1), \\qquad \\mathbf{b}_3 = \\frac{2\\pi}{\\Omega}(\\mathbf{a}_1 \\times \\mathbf{a}_2)</div><div class=\"dft-eq-num\">(3.1)</div></div><div class=\"dft-eq-note\">Notice the <em>inverse relationship</em>: doubling the real-space cell ($a \\to 2a$ in a supercell) halves the reciprocal vector ($|\\mathbf{b}| \\to |\\mathbf{b}|/2$), meaning larger supercells need fewer k-points!</div></div><p>The Wigner–Seitz cell around $\\mathbf{k}=0$ ($\\Gamma$ point) in reciprocal space is the <strong>First Brillouin Zone (FBZ)</strong>.</p><h3>3.2 Bloch's Theorem &amp; Plane-Wave Basis Expansion (E_cut)</h3><div class=\"dft-callout dft-callout-def\"><div class=\"dft-callout-title\">&#128216; Key Definition &mdash; Bloch's Theorem (1929)</div><div class=\"dft-callout-body\">Because the effective crystal potential repeats periodically ($v_{\\mathrm{eff}}(\\mathbf{r}+\\mathbf{R}) = v_{\\mathrm{eff}}(\\mathbf{r})$), every Kohn–Sham wavefunction factors cleanly into a traveling plane wave $e^{i\\mathbf{k}\\cdot\\mathbf{r}}$ times a cell-periodic envelope $u_{n\\mathbf{k}}(\\mathbf{r}+\\mathbf{R}) = u_{n\\mathbf{k}}(\\mathbf{r})$:</div></div><div class=\"dft-eq-box\" data-eqnum=\"3.2\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\psi_{n\\mathbf{k}}(\\mathbf{r}) = e^{i\\mathbf{k}\\cdot\\mathbf{r}}\\,u_{n\\mathbf{k}}(\\mathbf{r}) = \\frac{1}{\\sqrt{\\Omega}}\\sum_{\\mathbf{G}} c_{n,\\mathbf{k}+\\mathbf{G}}\\,e^{i(\\mathbf{k}+\\mathbf{G})\\cdot\\mathbf{r}}\">\\psi_{n\\mathbf{k}}(\\mathbf{r}) = e^{i\\mathbf{k}\\cdot\\mathbf{r}}\\,u_{n\\mathbf{k}}(\\mathbf{r}) = \\frac{1}{\\sqrt{\\Omega}}\\sum_{\\mathbf{G}} c_{n,\\mathbf{k}+\\mathbf{G}}\\,e^{i(\\mathbf{k}+\\mathbf{G})\\cdot\\mathbf{r}}</div><div class=\"dft-eq-num\">(3.2)</div></div></div><p>Computers truncate this Fourier sum using a single systematic resolution parameter—the <strong>plane-wave kinetic energy cutoff $E_{\\mathrm{cut}}$</strong> (eV):</p><div class=\"dft-eq-box\" data-eqnum=\"3.3\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\frac{\\hbar^2}{2m_0}\\left|\\mathbf{k}+\\mathbf{G}\\right|^2 \\le E_{\\mathrm{cut}} \\quad\\implies\\quad \\lambda_{\\min}(\\text{Å}) = \\frac{h}{\\sqrt{2m_0 E_{\\mathrm{cut}}}} \\approx \\frac{12.26}{\\sqrt{E_{\\mathrm{cut}}\\;[\\mathrm{eV}]}}\">\\frac{\\hbar^2}{2m_0}\\left|\\mathbf{k}+\\mathbf{G}\\right|^2 \\le E_{\\mathrm{cut}} \\quad\\implies\\quad \\lambda_{\\min}(\\text{Å}) = \\frac{h}{\\sqrt{2m_0 E_{\\mathrm{cut}}}} \\approx \\frac{12.26}{\\sqrt{E_{\\mathrm{cut}}\\;[\\mathrm{eV}]}}</div><div class=\"dft-eq-num\">(3.3)</div></div><div class=\"dft-eq-note\">Think of $E_{\\mathrm{cut}}$ as pixel resolution (DPI): at $E_{\\mathrm{cut}} = 500\\,\\text{eV}$, DFT resolves oscillations down to $\\lambda_{\\min} \\approx 0.55\\,\\text{Å}$. Raising $E_{\\mathrm{cut}}$ converges total energy variatonally and guarantees zero Pulay basis forces.</div></div><h3>3.3 Pseudopotentials (NCPP / USPP) &amp; Projector Augmented Wave (PAW)</h3><p>Near a nucleus ($r < r_c$), inner core electrons oscillate violently with sharp radial nodes to stay orthogonal to $1s/2s$ shells, which would require insane $E_{\\mathrm{cut}} > 10^5\\,\\text{eV}$. Because deep core shells barely react in bonding, <strong>Pseudopotentials</strong> freeze the core and replace the $-Z/r$ singularity inside cutoff radius $r_c$ with a smooth nodeless pseudo-wavefunction matching exact all-electron physics identically for $r \\ge r_c$. <strong>PAW</strong> further maps pseudo-states back to exact all-electron core orbitals linearly:</p><div class=\"dft-eq-box\" data-eqnum=\"3.4\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\left|\\psi_n^{\\mathrm{AE}}\\right\\rangle = \\left|\\tilde{\\psi}_n\\right\\rangle + \\sum_{i}\\left(\\left|\\phi_i^{\\mathrm{AE}}\\right\\rangle - \\left|\\tilde{\\phi}_i\\right\\rangle\\right)\\left\\langle \\tilde{p}_i \\middle| \\tilde{\\psi}_n \\right\\rangle\">\\left|\\psi_n^{\\mathrm{AE}}\\right\\rangle = \\left|\\tilde{\\psi}_n\\right\\rangle + \\sum_{i}\\left(\\left|\\phi_i^{\\mathrm{AE}}\\right\\rangle - \\left|\\tilde{\\phi}_i\\right\\rangle\\right)\\left\\langle \\tilde{p}_i \\middle| \\tilde{\\psi}_n \\right\\rangle</div><div class=\"dft-eq-num\">(3.4)</div></div></div><div class=\"dft-diagram-wrap\"><svg viewBox=\"0 0 860 175\" width=\"100%\" height=\"175\" role=\"img\" aria-label=\"All-electron vs Pseudopotential schematic\">\n              <line x1=\"60\" y1=\"145\" x2=\"400\" y2=\"145\" stroke=\"#334155\" stroke-width=\"1.4\"/><line x1=\"60\" y1=\"20\" x2=\"60\" y2=\"150\" stroke=\"#334155\" stroke-width=\"1.4\"/>\n              <line x1=\"190\" y1=\"22\" x2=\"190\" y2=\"145\" stroke=\"#b45309\" stroke-width=\"1.3\" stroke-dasharray=\"4 3\"/>\n              <text x=\"190\" y=\"162\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"700\" fill=\"#b45309\">r_c (cutoff radius)</text>\n              <text x=\"230\" y=\"18\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"700\" fill=\"#0f172a\">Wavefunction &psi;(r): All-Electron vs. Pseudo</text>\n              <path d=\"M 60 145 Q 80 38 100 138 Q 122 175 142 95 Q 164 38 190 78 C 235 125 305 138 390 143\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"1.8\" stroke-dasharray=\"5 3\"/>\n              <path d=\"M 60 112 C 110 85 150 62 190 78 C 235 125 305 138 390 143\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.4\"/>\n              <text x=\"275\" y=\"54\" font-size=\"10.5\" font-weight=\"700\" fill=\"#dc2626\">--- All-Electron (many nodes)</text>\n              <text x=\"275\" y=\"72\" font-size=\"10.5\" font-weight=\"700\" fill=\"#2563eb\">&mdash;&mdash; Pseudo (smooth inside r_c)</text>\n              <line x1=\"470\" y1=\"55\" x2=\"820\" y2=\"55\" stroke=\"#334155\" stroke-width=\"1.4\"/><line x1=\"470\" y1=\"20\" x2=\"470\" y2=\"155\" stroke=\"#334155\" stroke-width=\"1.4\"/>\n              <line x1=\"600\" y1=\"22\" x2=\"600\" y2=\"150\" stroke=\"#b45309\" stroke-width=\"1.3\" stroke-dasharray=\"4 3\"/>\n              <text x=\"645\" y=\"18\" text-anchor=\"middle\" font-size=\"12\" font-weight=\"700\" fill=\"#0f172a\">Ionic Potential V(r)</text>\n              <path d=\"M 480 155 C 488 120 515 92 600 76 C 675 64 745 59 815 57\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"1.8\" stroke-dasharray=\"5 3\"/>\n              <path d=\"M 470 98 C 510 92 555 84 600 76 C 675 64 745 59 815 57\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.4\"/>\n              <text x=\"655\" y=\"112\" font-size=\"10.5\" font-weight=\"700\" fill=\"#dc2626\">--- Singular -Z/r</text>\n              <text x=\"655\" y=\"129\" font-size=\"10.5\" font-weight=\"700\" fill=\"#2563eb\">&mdash;&mdash; Smooth V_PS (low E_cut)</text>\n            </svg></div><div class=\"dft-table-wrap\"><table class=\"dft-table\">\n              <thead><tr><th>Pseudopotential</th><th>Norm-Conservation</th><th>Typical $E_{\\mathrm{cut}}$</th><th>Usage Notes</th></tr></thead>\n              <tbody>\n                <tr><td><strong>NCPP (Norm-Conserving)</strong></td><td>Strict inside $r_c$</td><td>700–1200 eV</td><td>Standard eigenvalue problem; required by certain linear-response &amp; GW codes</td></tr>\n                <tr><td><strong>USPP / CASTEP OTFG</strong></td><td>Relaxed + augmentation charge</td><td>380–600 eV</td><td>On-The-Fly-Generated in CASTEP; fast &amp; accurate for $3d$/O/N/F</td></tr>\n                <tr><td><strong>PAW</strong></td><td>Exact all-electron reconstruction</td><td>400–600 eV</td><td>Combines USPP speed with core accuracy (spin, hyperfine, NMR)</td></tr>\n              </tbody>\n            </table></div><h3>3.4 Brillouin-Zone Sampling, Metallic Smearing &amp; 2D Slabs</h3><p>BZ integrals are replaced by weighted sums on a uniform <strong>Monkhorst–Pack k-grid</strong> $(N_1 \\times N_2 \\times N_3)$ reduced by symmetry to the Irreducible BZ. For metals, thermal smearing (Gaussian / Methfessel–Paxton) broadens sharp Fermi-surface discontinuities, introducing fictitious $-TS$ entropy that we remove cleanly via $E(T\\to 0) = E(T) - \\frac{1}{2}TS$:</p><div class=\"dft-eq-box\" data-eqnum=\"3.5\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\frac{1}{\\Omega_{\\mathrm{BZ}}}\\int_{\\mathrm{BZ}} g(\\mathbf{k})\\,\\mathrm{d}^3\\mathbf{k} \\approx \\sum_{\\mathbf{k}\\in\\mathrm{IBZ}} w_{\\mathbf{k}}\\,g(\\mathbf{k}), \\qquad k\\text{-spacing }\\Delta k \\approx \\frac{2\\pi}{N_i\\,|\\mathbf{a}_i|}\">\\frac{1}{\\Omega_{\\mathrm{BZ}}}\\int_{\\mathrm{BZ}} g(\\mathbf{k})\\,\\mathrm{d}^3\\mathbf{k} \\approx \\sum_{\\mathbf{k}\\in\\mathrm{IBZ}} w_{\\mathbf{k}}\\,g(\\mathbf{k}), \\qquad k\\text{-spacing }\\Delta k \\approx \\frac{2\\pi}{N_i\\,|\\mathbf{a}_i|}</div><div class=\"dft-eq-num\">(3.5)</div></div></div><div class=\"dft-callout dft-callout-work\"><div class=\"dft-callout-title\">&#129518; Worked Numerical Example &mdash; Designing k-Meshes for Bulk vs. 2D Slabs</div><div class=\"dft-callout-body\"><p>Target $\\Delta k \\le 0.03\\,\\text{Å}^{-1}$ (semiconductors) or $\\le 0.02\\,\\text{Å}^{-1}$ (metals):</p><ul><li>For 2D hexagonal MoSi<sub>2</sub>N<sub>2</sub>P<sub>2</sub> ($a = b = 3.30\\,\\text{Å}$, vacuum $c = 25.15\\,\\text{Å}$): in-plane $N_1 = N_2 \\approx 2\\pi/(a\\cdot \\Delta k) \\ge 12$, giving <strong><code>12 &times; 12 &times; 1</code></strong>!</li><li>Notice $N_3 = 1$ along the vacuum axis because electrons cannot hop across a $15\\text{–}20\\,\\text{Å}$ empty vacuum gap (flat dispersion along $k_z$).</li></ul></div></div><div class=\"dft-callout dft-callout-warn\"><div class=\"dft-callout-title\">&#9888;&#65039; Common Pitfalls &amp; Practical Rules &mdash; Critical Slab & Cutoff Mistakes</div><div class=\"dft-callout-body\"><ul><li><strong>Too thin vacuum (&lt; 15 &Aring;):</strong> Periodic image tails overlap, creating fake band dispersion along $z$ and wrong work functions! Use $18\\text{–}25\\,\\text{Å}$ total vacuum spacing.</li><li><strong>Cell-volume relaxation with fixed low $E_{\\mathrm{cut}}$:</strong> Set <code>finite_basis_corr: 2</code> and run convergence tests with $E_{\\mathrm{cut}}$ steps of $+50\\,\\text{eV}$ until $\\Delta E < 1\\,\\text{meV}/\\text{atom}$.</li></ul></div></div><div class=\"dft-lab-box\"><div class=\"dft-lab-head\"><div><div class=\"dft-lab-eyebrow\">HANDS-ON PRACTICE ON THIS WEBSITE</div><div class=\"dft-lab-title\">&#129514; Build Unit Cells, Cleave Surfaces & Export CASTEP/VASP Inputs</div></div><div class=\"dft-lab-btns\"><button type=\"button\" class=\"btn btn-primary btn-sm\" onclick=\"openCastepToolFromLecture('builder')\">&#128640; Open 3D Crystal Builder &rarr;</button></div></div><div class=\"dft-lab-body\"><ol class='dft-steps'><li>Open <strong>Data Analysis &rarr; 🧱 3D View</strong> and open the left <strong>Cell &amp; Slab</strong> dock.</li><li>Load a <code>.cif</code> or <code>.cell</code> file to verify space group symmetry, lattice vectors, and coordination geometry.</li><li>Cleave Miller planes <code>(001)</code> / <code>(111)</code>, create supercells (<code>2&times;2&times;1</code>), add a <strong>20 &Aring; vacuum layer</strong>, and export <code>.cell</code> / <code>POSCAR</code> directly!</li></ol></div></div>",
    "references": [
      {
        "authors": "F. Bloch",
        "title": "Über die Quantenmechanik der Elektronen in Kristallgittern",
        "venue": "Z. Phys. 52, 555–600",
        "year": "1929",
        "doi": "10.1007/BF01339455"
      },
      {
        "authors": "H. J. Monkhorst & J. D. Pack",
        "title": "Special Points for Brillouin-Zone Integrations",
        "venue": "Phys. Rev. B 13, 5188–5192",
        "year": "1976",
        "doi": "10.1103/PhysRevB.13.5188"
      },
      {
        "authors": "D. Vanderbilt",
        "title": "Soft Self-Consistent Pseudopotentials (USPP)",
        "venue": "Phys. Rev. B 41, 7892–7895",
        "year": "1990",
        "doi": "10.1103/PhysRevB.41.7892"
      },
      {
        "authors": "P. E. Blöchl",
        "title": "Projector Augmented-Wave Method (PAW)",
        "venue": "Phys. Rev. B 50, 17953–17979",
        "year": "1994",
        "doi": "10.1103/PhysRevB.50.17953"
      },
      {
        "authors": "M. Methfessel & A. T. Paxton",
        "title": "High-Precision Sampling for Brillouin-Zone Integration in Metals",
        "venue": "Phys. Rev. B 40, 3616–3621",
        "year": "1989",
        "doi": "10.1103/PhysRevB.40.3616"
      },
      {
        "authors": "S. J. Clark et al.",
        "title": "First Principles Methods Using CASTEP",
        "venue": "Z. Kristallogr. 220, 567–570",
        "year": "2005",
        "doi": "10.1524/zkri.220.5.567.65075"
      }
    ],
    "quiz": {
      "title": "Lecture 3 Mastery Check: Bloch Waves, Cutoffs & Slab Geometry",
      "durationMinutes": 10,
      "passingPct": 70,
      "questions": [
        {
          "prompt": "How does Bloch's Theorem express every electron eigenstate $\\psi_{n\\mathbf{k}}(\\mathbf{r})$ in a periodic crystal?",
          "options": [
            "As a Gaussian localized solely on one isolated atom",
            "As a plane wave $e^{i\\mathbf{k}\\cdot\\mathbf{r}}$ modulated by a lattice-periodic function $u_{n\\mathbf{k}}(\\mathbf{r})$",
            "As a classical harmonic oscillator polynomial",
            "As zero everywhere outside the unit cell"
          ],
          "correctIndex": 1,
          "explanation": "Periodic translational symmetry guarantees $\\psi_{n\\mathbf{k}}(\\mathbf{r}) = e^{i\\mathbf{k}\\cdot\\mathbf{r}}u_{n\\mathbf{k}}(\\mathbf{r})$ with $u_{n\\mathbf{k}}(\\mathbf{r}+\\mathbf{R}) = u_{n\\mathbf{k}}(\\mathbf{r})$."
        },
        {
          "prompt": "What happens to reciprocal lattice vector lengths $|\\mathbf{b}_i|$ if you double real-space supercell dimensions ($2\\times 2\\times 2$)?",
          "options": [
            "They shrink by half ($|b|/2$), allowing proportionately coarser k-point meshes",
            "They double ($2|b|$), requiring $8\\times$ denser k-points",
            "They remain completely unchanged",
            "They become imaginary"
          ],
          "correctIndex": 0,
          "explanation": "Since $\\mathbf{b}_i \\cdot \\mathbf{a}_j = 2\\pi\\delta_{ij}$, larger real-space supercells fold the Brillouin Zone smaller, reducing required $N_i$."
        },
        {
          "prompt": "What physical quantity does the plane-wave energy cutoff $E_{\\mathrm{cut}}$ control?",
          "options": [
            "Maximum number of MD timesteps",
            "Spatial plane-wave basis completeness via $\\frac{\\hbar^2}{2m_0}|\\mathbf{k}+\\mathbf{G}|^2 \\le E_{\\mathrm{cut}}$",
            "Nuclear isotope mass ratio",
            "External magnetic field in Tesla"
          ],
          "correctIndex": 1,
          "explanation": "Raising $E_{\\mathrm{cut}}$ includes higher reciprocal $\\mathbf{G}$-vectors, sharpening real-space electron density resolution systematically."
        },
        {
          "prompt": "Why do practical plane-wave codes replace all-electron $-Z/r$ core potentials with Pseudopotentials or PAW inside cutoff radius $r_c$?",
          "options": [
            "To eliminate sharp radial nodes of core-orthogonal valence states that would otherwise require prohibitive $E_{\\mathrm{cut}}$",
            "Because core electrons spin faster than the speed of light in every atom",
            "To delete all outer valence electrons",
            "To make crystals non-periodic"
          ],
          "correctIndex": 0,
          "explanation": "Core shells barely engage in bonding; smoothing $\\psi(r)$ inside $r_c$ dramatically reduces needed plane waves while reproducing scattering for $r \\ge r_c$."
        },
        {
          "prompt": "Compared to Norm-Conserving Pseudopotentials (NCPP), what advantage do Ultrasoft (USPP) and PAW potentials provide?",
          "options": [
            "Much lower $E_{\\mathrm{cut}}$ (~400–550 eV vs 800–1200 eV) while PAW also reconstructs exact all-electron core regions",
            "Zero plane waves are needed",
            "They eliminate the need for $k$-point sampling",
            "They give exact experimental band gaps automatically without $E_{\\mathrm{xc}}$ approximations"
          ],
          "correctIndex": 0,
          "explanation": "Relaxing norm conservation allows vastly smoother pseudo-wavefunctions for $3d/O/N/F$, speeding calculations by 3–10$\\times$."
        },
        {
          "prompt": "For a 2D monolayer slab placed in a $z$-vacuum box ($c = 25\\,\\text{Å}$), what should the out-of-plane k-grid component $N_3$ be?",
          "options": [
            "$N_3 = 1$ (no dispersion across vacuum)",
            "$N_3 = 25$ (one k-point per Ångström)",
            "$N_3$ must equal $2\\times N_1$",
            "$N_3 = 0$ (divides by zero)"
          ],
          "correctIndex": 0,
          "explanation": "Because isolated 2D slabs do not overlap across a large vacuum gap, bands are flat along $k_z$ and $N_3 = 1$ is exact."
        },
        {
          "prompt": "When smearing is enabled to stabilize k-space integration in metals, which energy should be extrapolated and reported?",
          "options": [
            "Zero-temperature extrapolated energy $E(T \\to 0) = E(T) - \\frac{1}{2}TS$ (<code>Final energy, E-TS/2</code>)",
            "Only kinetic energy $T_{\\mathrm{s}}$",
            "Raw free energy at $T=5000\\,\\mathrm{K}$ without subtracting entropy",
            "Smearing entropy $TS$ multiplied by 10"
          ],
          "correctIndex": 0,
          "explanation": "Finite electronic smearing introduces fictitious $-TS$ entropy; subtracting $\\frac{1}{2}TS$ recovers the variational $T=0$ ground-state total energy."
        },
        {
          "prompt": "Why must a vacuum layer of at least $15\\text{–}22\\,\\text{Å}$ separate periodic images of a 2D slab?",
          "options": [
            "To prevent spurious image wavefunction overlap, artificial $k_z$ dispersion, and distorted vacuum potential plateaus",
            "Because atoms evaporate into vacuum during static DFT",
            "To convert metals into wide-gap insulators",
            "Because CASTEP forbids cells shorter than 15 Å in all axes"
          ],
          "correctIndex": 0,
          "explanation": "Periodic boundary conditions repeat the slab infinitely along $z$; insufficient vacuum creates unphysical image interactions."
        },
        {
          "prompt": "What happens to Pulay basis-set forces and BSSE (Basis Set Superposition Error) in a well-converged plane-wave calculation?",
          "options": [
            "Both vanish cleanly because plane waves $e^{i(\\mathbf{k}+\\mathbf{G})\\cdot\\mathbf{r}}$ are delocalized and independent of nuclear positions",
            "Both blow up exponentially with atom count",
            "They convert GGA into LDA",
            "They require adding helium ghost atoms around every ion"
          ],
          "correctIndex": 0,
          "explanation": "Unlike atom-centered Gaussian basis sets, plane waves stay fixed in space when ions move, eliminating BSSE and Pulay force errors."
        },
        {
          "prompt": "Inside Data Analysis -> 3D View, which tool lets you generate supercells, cleave <code>(hkl)</code> surfaces, and insert a 20 Å vacuum layer automatically?",
          "options": [
            "Cell & Slab dock inside 🧱 3D View",
            "Optical Tauc Plot dock",
            "AIMD RDF histogram",
            "Stoner Criterion panel"
          ],
          "correctIndex": 0,
          "explanation": "The Cell & Slab dock inside 🧱 3D View supports live supercell replication, Miller-index surface cleaving, vacuum padding, and export to <code>.cell</code>/<code>POSCAR</code>."
        }
      ]
    }
  },
  {
    "id": "lec4",
    "num": 4,
    "shortTab": "L4: Forces & Catalysis",
    "level": "Intermediate",
    "levelClass": "interm",
    "readTime": "18 min",
    "toolPane": "convergence",
    "toolName": "Conv. & Forces",
    "title": "Lecture 4: Hellmann–Feynman Forces, Stress Tensor, Geometry Relaxation, NEB & Electrocatalysis",
    "subtitle": "Understanding how DFT moves atoms downhill to equilibrium crystal structures, optimizes lattice stress, computes diffusion barriers (CI-NEB), and builds Computational Hydrogen Electrode (CHE) reaction diagrams.",
    "keywords": "hellmann feynman force stress tensor geometry optimization bfgs lbfgs formation energy cohesive surface energy adsorption gibbs free energy zpe neb activation barrier che",
    "objectives": [
      "Visualize geometry relaxation as walking downhill on the Born–Oppenheimer Potential Energy Surface via Hellmann–Feynman forces.",
      "Interpret Cauchy stress tensors (GPa), Pulay finite-basis stress correction, and BFGS convergence thresholds.",
      "Compute thermodynamic formation energies E_f, surface cleavage energies gamma, and CI-NEB reaction barriers.",
      "Evaluate catalytic activity via Gibbs free energy profiles Delta G(U) using the Computational Hydrogen Electrode (CHE)."
    ],
    "contentHtml": "<div class=\"dft-callout dft-callout-intuition\"><div class=\"dft-callout-title\">&#129504; Intuitive Picture (Start From Zero) &mdash; How Does DFT 'Predict' Bond Lengths & Lattice Constants?</div><div class=\"dft-callout-body\"><p>If you build a guessed molecule or crystal on screen, the nuclei sit slightly off equilibrium—bonds might be stretched or compressed. Calculating total energy once tells you the height on the mountain, while the <strong>Hellmann–Feynman Force</strong> points straight downhill on every single atom $(x,y,z)$!</p><p>Quasi-Newton optimizers (<strong>BFGS / LBFGS</strong>) take trial steps downhill, update lattice lengths via macroscopic pressure (<strong>Stress Tensor</strong>), and stop only when every force and stress component sits tightly near zero.</p></div></div><h3>4.1 Hellmann–Feynman Forces &amp; Cauchy Stress Tensor</h3><p>Differentiating $E = \\langle \\Psi | \\hat{H} | \\Psi \\rangle$ wrt nuclear coordinates $\\mathbf{R}_I$ seems to require complex wavefunction derivatives $\\partial\\Psi/\\partial\\mathbf{R}_I$. By normalization ($\\langle\\Psi|\\Psi\\rangle=1$) and Hermiticity, those wavefunction derivatives vanish identically:</p><div class=\"dft-eq-box\" data-eqnum=\"4.1\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\mathbf{F}_I = -\\frac{\\partial E}{\\partial \\mathbf{R}_I} = -\\left\\langle \\Psi \\left|\\frac{\\partial \\hat{H}}{\\partial \\mathbf{R}_I}\\right| \\Psi \\right\\rangle = -\\int n(\\mathbf{r})\\,\\frac{\\partial v_{\\mathrm{ext}}(\\mathbf{r})}{\\partial \\mathbf{R}_I}\\,\\mathrm{d}^3\\mathbf{r} - \\frac{\\partial E_{\\mathrm{II}}}{\\partial \\mathbf{R}_I}\">\\mathbf{F}_I = -\\frac{\\partial E}{\\partial \\mathbf{R}_I} = -\\left\\langle \\Psi \\left|\\frac{\\partial \\hat{H}}{\\partial \\mathbf{R}_I}\\right| \\Psi \\right\\rangle = -\\int n(\\mathbf{r})\\,\\frac{\\partial v_{\\mathrm{ext}}(\\mathbf{r})}{\\partial \\mathbf{R}_I}\\,\\mathrm{d}^3\\mathbf{r} - \\frac{\\partial E_{\\mathrm{II}}}{\\partial \\mathbf{R}_I}</div><div class=\"dft-eq-num\">(4.1)</div></div><div class=\"dft-eq-note\">Once SCF converges tightly, plane waves give exact electrostatic atomic forces without basis-set Pulay corrections.</div></div><p>Relaxing lattice parameters simultaneously (<code>fix_all_cell: false</code>) uses the macroscopic <strong>Cauchy stress tensor</strong> $\\sigma_{\\alpha\\beta}$ ($1\\,\\text{eV}/\\text{Å}^3 = 160.21766\\,\\text{GPa}$):</p><div class=\"dft-eq-box\" data-eqnum=\"4.2\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\sigma_{\\alpha\\beta} = \\frac{1}{\\Omega}\\frac{\\partial E}{\\partial \\varepsilon_{\\alpha\\beta}}, \\qquad H = E + P\\Omega\">\\sigma_{\\alpha\\beta} = \\frac{1}{\\Omega}\\frac{\\partial E}{\\partial \\varepsilon_{\\alpha\\beta}}, \\qquad H = E + P\\Omega</div><div class=\"dft-eq-num\">(4.2)</div></div><div class=\"dft-eq-note\">Under external hydrostatic pressure $P$, optimization minimizes enthalpy $H$. Enable <code>finite_basis_corr: 2</code> in CASTEP so cell volume changes do not suffer jumps in plane-wave count (Pulay stress).</div></div><h3>4.2 BFGS Convergence Tolerances &amp; Geometry Benchmarks</h3><div class=\"dft-table-wrap\"><table class=\"dft-table\">\n              <thead><tr><th>Convergence Metric</th><th>CASTEP Keyword</th><th>Standard Relaxation</th><th>Tight (Phonons / Ferroelectric / Optics)</th></tr></thead>\n              <tbody>\n                <tr><td>Energy change / atom</td><td><code>geom_energy_tol</code></td><td>$1\\times 10^{-5}$ eV/atom</td><td>$\\le 1\\times 10^{-6}$ eV/atom</td></tr>\n                <tr><td>Max ionic force $|\\mathbf{F}_I|$</td><td><code>geom_force_tol</code></td><td>0.03 eV/&Aring;</td><td>&le; 0.005–0.01 eV/&Aring;</td></tr>\n                <tr><td>Max displacement $|\\Delta\\mathbf{R}_I|$</td><td><code>geom_disp_tol</code></td><td>$1\\times 10^{-3}$ &Aring;</td><td>$5\\times 10^{-4}$ &Aring;</td></tr>\n                <tr><td>Max residual stress $|\\sigma_{\\alpha\\beta}|$</td><td><code>geom_stress_tol</code></td><td>0.05 GPa</td><td>&le; 0.01–0.02 GPa</td></tr>\n              </tbody>\n            </table></div><h3>4.3 Thermodynamic Stability, Activation Barriers (CI-NEB) &amp; CHE Catalysis</h3><p>Energy differences determine thermodynamic synthesizability ($E_{\\mathrm{f}} < 0$), surface exposure stability ($\\gamma_{\\mathrm{surf}}$), diffusion kinetics ($E_{\\mathrm{a}}$ via Climbing-Image Nudged Elastic Band), and electrocatalytic overpotentials (N&oslash;rskov Computational Hydrogen Electrode):</p><div class=\"dft-eq-box\" data-eqnum=\"4.3\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"E_{\\mathrm{f}} = \\frac{E_{\\mathrm{tot}}(\\mathrm{A}_x\\mathrm{B}_y) - x\\mu_{\\mathrm{A}} - y\\mu_{\\mathrm{B}}}{x + y}, \\qquad \\gamma_{\\mathrm{surf}} = \\frac{E_{\\mathrm{slab}} - N_{\\mathrm{slab}}E_{\\mathrm{bulk}}}{2A_{\\mathrm{surf}}}\">E_{\\mathrm{f}} = \\frac{E_{\\mathrm{tot}}(\\mathrm{A}_x\\mathrm{B}_y) - x\\mu_{\\mathrm{A}} - y\\mu_{\\mathrm{B}}}{x + y}, \\qquad \\gamma_{\\mathrm{surf}} = \\frac{E_{\\mathrm{slab}} - N_{\\mathrm{slab}}E_{\\mathrm{bulk}}}{2A_{\\mathrm{surf}}}</div><div class=\"dft-eq-num\">(4.3)</div></div></div><div class=\"dft-eq-box\" data-eqnum=\"4.4\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"E_{\\mathrm{ads}} = E_{\\mathrm{slab+ads}} - E_{\\mathrm{slab}} - E_{\\mathrm{ads(gas)}}, \\qquad \\Delta G(U) = E_{\\mathrm{ads}} + \\Delta E_{\\mathrm{ZPE}} - T\\Delta S - n e U_{\\mathrm{RHE}}\">E_{\\mathrm{ads}} = E_{\\mathrm{slab+ads}} - E_{\\mathrm{slab}} - E_{\\mathrm{ads(gas)}}, \\qquad \\Delta G(U) = E_{\\mathrm{ads}} + \\Delta E_{\\mathrm{ZPE}} - T\\Delta S - n e U_{\\mathrm{RHE}}</div><div class=\"dft-eq-num\">(4.4)</div></div><div class=\"dft-eq-note\">At pH=0, $U=0\\,\\mathrm{V}$, proton–electron transfer equates to $\\frac{1}{2}\\mathrm{H}_2(\\mathrm{g})$. Zero-point energy $\\Delta E_{\\mathrm{ZPE}} = \\frac{1}{2}\\sum\\hbar\\omega_i$ comes from vibrational/phonon frequencies (Lecture 5).</div></div><div class=\"dft-callout dft-callout-work\"><div class=\"dft-callout-title\">&#129518; Worked Numerical Example &mdash; Quick Electrocatalytic HER Benchmark ($\\Delta G_{\\mathrm{H*}}$)</div><div class=\"dft-callout-body\"><p>If H* adsorption on a catalyst gives $E_{\\mathrm{ads}} = -0.32\\,\\text{eV}$ and $\\Delta E_{\\mathrm{ZPE}} - T\\Delta S = +0.24\\,\\text{eV}$ at $300\\,\\text{K}$: $\\Delta G_{\\mathrm{H*}}(0\\,\\text{V}) = -0.32 + 0.24 = \\mathbf{-0.08\\,\\text{eV}}$, extraordinarily close to the ideal thermoneutral catalyst ($\\Delta G_{\\mathrm{H*}} \\to 0\\,\\text{eV}$)!</p></div></div><div class=\"dft-callout dft-callout-warn\"><div class=\"dft-callout-title\">&#9888;&#65039; Common Pitfalls &amp; Practical Rules &mdash; Force Relaxation Pitfalls</div><div class=\"dft-callout-body\"><ul><li><strong>Relaxing a 2D slab along <i>c</i> without constraints:</strong> Setting <code>fix_all_cell: false</code> on a slab with vacuum can squeeze vacuum size continuously. Keep the vacuum axis fixed (or relax only $a,b$) in <code>.cell</code>!</li><li><strong>Zero force != local minimum:</strong> Symmetric high-symmetry saddle points (e.g., paraelectric centrosymmetric phase!) also have $\\mathbf{F}=0$. Always verify phonons ($\\omega^2 \\ge 0$, Lecture 5) or slightly break symmetry.</li></ul></div></div><div class=\"dft-lab-box\"><div class=\"dft-lab-head\"><div><div class=\"dft-lab-eyebrow\">HANDS-ON PRACTICE ON THIS WEBSITE</div><div class=\"dft-lab-title\">&#129514; Inspect Relaxation Forces & Build Surface Adsorbates</div></div><div class=\"dft-lab-btns\"><button type=\"button\" class=\"btn btn-primary btn-sm\" onclick=\"openCastepToolFromLecture('convergence')\">&#128640; Open Convergence & Forces &rarr;</button><button type='button' class='btn btn-outline btn-sm' onclick=\"openCastepToolFromLecture('builder')\">&#129521; Open 3D Adsorb Builder</button></div></div><div class=\"dft-lab-body\"><ol class='dft-steps'><li>Open <strong>Data Analysis &rarr; 📉 Conv.</strong> to plot total enthalpy vs. geometry step and inspect atom-by-atom Symmetrised Forces (eV/&Aring;) &amp; Stress (GPa).</li><li>Switch to <strong>🧱 3D View</strong>, check <strong>Show atomic force vectors</strong>, and open the <strong>Adsorb</strong> dock tab to auto-place <code>*H</code>, <code>*OH</code>, or <code>*OOH</code> on Top/Bridge/Hollow sites!</li></ol></div></div>",
    "references": [
      {
        "authors": "R. P. Feynman",
        "title": "Forces in Molecules",
        "venue": "Phys. Rev. 56, 340–343",
        "year": "1939",
        "doi": "10.1103/PhysRev.56.340"
      },
      {
        "authors": "O. H. Nielsen & R. M. Martin",
        "title": "Quantum-Mechanical Theory of Stress and Force",
        "venue": "Phys. Rev. B 32, 3780–3791",
        "year": "1985",
        "doi": "10.1103/PhysRevB.32.3780"
      },
      {
        "authors": "B. G. Pfrommer et al.",
        "title": "Relaxation of Crystals with the Quasi-Newton Method",
        "venue": "J. Comput. Phys. 131, 233–240",
        "year": "1997",
        "doi": "10.1006/jcph.1996.5612"
      },
      {
        "authors": "G. Henkelman, B. P. Uberuaga & H. Jónsson",
        "title": "A Climbing Image Nudged Elastic Band Method",
        "venue": "J. Chem. Phys. 113, 9901–9904",
        "year": "2000",
        "doi": "10.1063/1.1329672"
      },
      {
        "authors": "J. K. Nørskov et al.",
        "title": "Origin of the Overpotential for Oxygen Reduction (CHE Model)",
        "venue": "J. Phys. Chem. B 108, 17886–17892",
        "year": "2004",
        "doi": "10.1021/jp047349j"
      }
    ],
    "quiz": {
      "title": "Lecture 4 Mastery Check: Forces, Stress & Catalysis",
      "durationMinutes": 10,
      "passingPct": 70,
      "questions": [
        {
          "prompt": "Why does the Hellmann–Feynman theorem eliminate expensive wavefunction derivatives $\\partial\\Psi/\\partial\\mathbf{R}_I$ when computing atomic forces?",
          "options": [
            "Due to wavefunction normalization and Hermiticity at variational eigenstates",
            "Because all electrons have identical spin",
            "Because lattice constants never vary",
            "Because forces only act along vacuum"
          ],
          "correctIndex": 0,
          "explanation": "At any variational eigenstate, $\\langle\\partial\\Psi|\\hat{H}|\\Psi\\rangle + \\langle\\Psi|\\hat{H}|\\partial\\Psi\\rangle = E\\,\\partial\\langle\\Psi|\\Psi\\rangle/\\partial\\mathbf{R}_I = 0$."
        },
        {
          "prompt": "How many GPa correspond to $1\\,\\text{eV}/\\text{Å}^3$ in Cauchy stress unit conversion?",
          "options": [
            "1.602 GPa",
            "16.02 GPa",
            "160.218 GPa",
            "1602 GPa"
          ],
          "correctIndex": 2,
          "explanation": "Since $1\\,\\mathrm{eV} = 1.6021766\\times 10^{-19}\\,\\mathrm{J}$ and $1\\,\\text{Å}^3 = 10^{-30}\\,\\mathrm{m}^3$, $1\\,\\text{eV}/\\text{Å}^3 = 160.21766\\,\\mathrm{GPa}$."
        },
        {
          "prompt": "What is 'Pulay stress' during variable-cell geometry optimization, and how does CASTEP fix it?",
          "options": [
            "Artificial pressure spikes when the number of plane waves jumps discretely with cell volume; fixed via <code>finite_basis_corr</code>",
            "Excess spin splitting on cobalt ions",
            "Zero-point energy of H2 molecules",
            "Doppler broadening of optical spectra"
          ],
          "correctIndex": 0,
          "explanation": "Discrete changes in the finite plane-wave set alter total energy non-variationally during volume changes; finite-basis correction compensates smoothly."
        },
        {
          "prompt": "For demanding phonon or ferroelectric switching calculations, what maximum ionic force tolerance (<code>geom_force_tol</code>) is recommended?",
          "options": [
            "1.0 eV/Å",
            "0.5 eV/Å",
            "≤ 0.005–0.01 eV/Å",
            "10.0 eV/Å"
          ],
          "correctIndex": 2,
          "explanation": "Standard 0.03 eV/Å leaves residual anharmonic tilt or fake soft modes; phonon/FE jobs require forces below 0.005–0.01 eV/Å."
        },
        {
          "prompt": "What does the factor of 2 in the denominator of surface energy $\\gamma_{\\mathrm{surf}} = (E_{\\mathrm{slab}} - N_{\\mathrm{slab}}E_{\\mathrm{bulk}})/(2A_{\\mathrm{surf}})$ account for?",
          "options": [
            "Spin degeneracy up and down",
            "Two identical slab surfaces created (top and bottom faces)",
            "Two atoms per primitive cell",
            "Two plane-wave cutoffs"
          ],
          "correctIndex": 1,
          "explanation": "Cleaving a symmetric slab exposes both an upper and lower surface area $A_{\\mathrm{surf}}$ simultaneously."
        },
        {
          "prompt": "What does a negative formation energy $E_{\\mathrm{f}} < 0$ indicate?",
          "options": [
            "The compound is energetically unstable and melts spontaneously",
            "The compound is thermodynamically stable against decomposition into elemental reference phases",
            "The band gap is necessarily direct",
            "All ionic forces exceed 10 eV/Å"
          ],
          "correctIndex": 1,
          "explanation": "$E_{\\mathrm{f}} < 0$ means forming the crystal releases energy relative to constituent elemental phases."
        },
        {
          "prompt": "Which method finds the exact transition state (saddle point) along an ion-migration or ferroelectric switching pathway?",
          "options": [
            "Climbing-Image Nudged Elastic Band (CI-NEB)",
            "Single-point LDA at Gamma",
            "Kerker charge preconditioning",
            "Kramers–Kronig integration"
          ],
          "correctIndex": 0,
          "explanation": "CI-NEB pushes the highest-energy image uphill along the elastic band tangent straight onto the first-order saddle point."
        },
        {
          "prompt": "In the Computational Hydrogen Electrode (CHE) model at $U = 0\\,\\mathrm{V}$ and $\\mathrm{pH}=0$, the free energy of $(\\mathrm{H}^+ + e^-)$ equals:",
          "options": [
            "One-half the chemical potential of gas-phase $\\mathrm{H}_2$",
            "Free proton in vacuum",
            "Bulk Pt cohesive energy",
            "Liquid water vaporization enthalpy"
          ],
          "correctIndex": 0,
          "explanation": "At standard hydrogen electrode equilibrium ($U=0$), $\\mu(\\mathrm{H}^+ + e^-) = \\frac{1}{2}\\mu(\\mathrm{H}_2(\\mathrm{g}))$, enabling pure neutral DFT energies."
        },
        {
          "prompt": "Why can an exact symmetric structure already satisfy $\\mathbf{F}_I = 0$ even though it is actually unstable?",
          "options": [
            "Symmetry-enforced forces vanish identically at saddle points (e.g., high-symmetry paraelectric phase) until small perturbations or phonon checks reveal imaginary modes",
            "Forces are only nonzero in metals",
            "BFGS always moves to high-energy peaks",
            "Hellmann–Feynman fails in symmetric crystals"
          ],
          "correctIndex": 0,
          "explanation": "Vanishing gradient only identifies a stationary point—positive Hessian curvature (all real phonons) is needed to prove a true minimum."
        },
        {
          "prompt": "Inside Data Analysis -> 3D View, which tool automatically identifies <code>Top</code>, <code>Bridge</code>, and <code>Hollow</code> adsorption sites to attach molecules cleanly?",
          "options": [
            "Adsorb dock panel inside 🧱 3D View",
            "Optics Tauc tab",
            "Mulliken spin histogram",
            "Post-Data Rashba viewer"
          ],
          "correctIndex": 0,
          "explanation": "The 3D Adsorb builder finds symmetric surface adsorption pockets and generates adsorbed <code>.cell</code>/<code>.cif</code> geometries at controllable height $d_z$."
        }
      ]
    }
  },
  {
    "id": "lec5",
    "num": 5,
    "shortTab": "L5: Phonon & AIMD",
    "level": "Intermediate",
    "levelClass": "interm",
    "readTime": "24 min",
    "toolPane": "phonon",
    "toolName": "Phonon & AIMD",
    "title": "Lecture 5: Lattice Vibrations & Thermal Stability — Harmonic Phonons & Ab Initio Molecular Dynamics (AIMD)",
    "subtitle": "From masses connected by quantum interatomic springs and dynamical matrices D(q) to phonon dispersion, group velocity v_g, zero-point energy, NVT thermostats, RDF g(r), and AIMD melting diagnostics.",
    "keywords": "phonon dispersion pdos dynamical matrix dfpt finite displacement acoustic optical lo-to splitting born charge imaginary soft mode group velocity thermodynamics zero point energy zpe helmholtz entropy heat capacity aimd molecular dynamics verlet nve nvt nose-hoover langevin rdf radial distribution vdos",
    "objectives": [
      "Connect ball-and-spring normal modes to the phonon dynamical matrix D(q), acoustic vs. optical branches, and imaginary soft modes (omega < 0).",
      "Distinguish phonon group velocity v_g = d(omega)/dq, Phonon DOS/PDOS, and harmonic thermodynamic functions (E_ZPE, F, S, C_V).",
      "Formulate Ab Initio Molecular Dynamics (AIMD) Verlet time-stepping under NVE, NVT (Nosé–Hoover / Langevin), and NPT ensembles.",
      "Interpret AIMD temperature stability, energy drift, Radial Distribution Function g(r), Lindemann index, and Vibrational DOS inside Data Analysis."
    ],
    "contentHtml": "<div class=\"dft-callout dft-callout-intuition\"><div class=\"dft-callout-title\">&#129504; Intuitive Picture (Start From Zero) &mdash; Do Atoms Sit Perfectly Frozen at Equilibrium?</div><div class=\"dft-callout-body\"><p>Real atoms in a crystal are <strong>never frozen</strong>—even at absolute zero $T = 0\\,\\mathrm{K}$, quantum uncertainty keeps nuclei jiggling with <strong>Zero-Point Energy</strong>! Imagine crystal atoms as balls connected by invisible quantum electron springs. DFT measures bond stiffness via two complementary engines built right into our website:</p><ul><li><strong>&#127925; Harmonic Phonons ($T = 0$ small-vibration limit):</strong> Checks whether tiny ripples make the crystal bounce back stably ($\\omega &gt; 0$) or collapse spontaneously ($\\omega^2 &lt; 0$, plotted as negative imaginary frequencies) and yields sound speeds and free energy $F(T)$.</li><li><strong>&#128293; AIMD (Full finite-$T$ movie):</strong> Integrates Newton's equations using quantum Hellmann–Feynman forces at $300\\text{–}1000\\,\\mathrm{K}$ to test real thermal survival, bond breaking, diffusion, and melting!</li></ul></div></div><h3>5.1 Harmonic Dynamical Matrix, Acoustic/Optical Modes &amp; Stability</h3><p>Expanding crystal potential energy around relaxed atomic positions $\\mathbf{u}_{I\\alpha}$ to second order defines the interatomic force-constant matrix $\\Phi_{I\\alpha, J\\beta}$. Fourier-transforming and mass-weighting yields the $3N_{\\mathrm{at}} \\times 3N_{\\mathrm{at}}$ <strong>Dynamical Matrix $\\mathbf{D}(\\mathbf{q})$</strong> at phonon wavevector $\\mathbf{q}$ ($1\\,\\mathrm{THz} = 33.356\\,\\mathrm{cm}^{-1} = 4.1357\\,\\mathrm{meV}$):</p><div class=\"dft-eq-box\" data-eqnum=\"5.1\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"D_{I\\alpha,J\\beta}(\\mathbf{q}) = \\frac{1}{\\sqrt{M_I M_J}}\\sum_{\\mathbf{R}}\\Phi_{I\\alpha,J\\beta}(\\mathbf{0},\\mathbf{R})\\,e^{i\\mathbf{q}\\cdot\\mathbf{R}}, \\qquad \\mathbf{D}(\\mathbf{q})\\,\\mathbf{e}_{\\nu}(\\mathbf{q}) = \\omega_{\\nu}^2(\\mathbf{q})\\,\\mathbf{e}_{\\nu}(\\mathbf{q})\">D_{I\\alpha,J\\beta}(\\mathbf{q}) = \\frac{1}{\\sqrt{M_I M_J}}\\sum_{\\mathbf{R}}\\Phi_{I\\alpha,J\\beta}(\\mathbf{0},\\mathbf{R})\\,e^{i\\mathbf{q}\\cdot\\mathbf{R}}, \\qquad \\mathbf{D}(\\mathbf{q})\\,\\mathbf{e}_{\\nu}(\\mathbf{q}) = \\omega_{\\nu}^2(\\mathbf{q})\\,\\mathbf{e}_{\\nu}(\\mathbf{q})</div><div class=\"dft-eq-num\">(5.1)</div></div><div class=\"dft-eq-note\">A crystal with $N_{\\mathrm{at}}$ atoms per primitive cell exhibits <strong>3 acoustic branches</strong> ($\\omega \\to 0$ linearly at $\\Gamma$—atoms move together as sound waves) and <strong>$3N_{\\mathrm{at}} - 3$ optical branches</strong> (adjacent atoms vibrate out of phase).</div></div><p><strong>Phonon Group Velocity &amp; Non-Analytical LO–TO Splitting:</strong> Each mode carries heat at speed $\\mathbf{v}_g = \\nabla_{\\mathbf{q}}\\omega_\\nu(\\mathbf{q})$ (slopes near $\\Gamma$ equal acoustic sound speeds in $\\mathrm{km/s}$). In polar insulators/ferroelectrics, macroscopic electric fields from oscillating <strong>Born effective charges $Z^*$</strong> stiffen longitudinal optical modes above transverse ones ($\\omega_{\\mathrm{LO}} &gt; \\omega_{\\mathrm{TO}}$).</p><div class=\"dft-eq-box\" data-eqnum=\"5.2\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\mathbf{v}_{\\mathrm{g},\\nu}(\\mathbf{q}) = \\frac{\\partial \\omega_{\\nu}(\\mathbf{q})}{\\partial \\mathbf{q}}, \\qquad \\Delta\\omega_{\\mathrm{LO-TO}}^2 \\propto \\frac{4\\pi}{\\Omega\\,\\varepsilon_{\\infty}}\\,\\frac{\\left(\\mathbf{q}\\cdot \\mathbf{Z}^*\\cdot \\mathbf{e}_{\\nu}\\right)^2}{|\\mathbf{q}|^2}\">\\mathbf{v}_{\\mathrm{g},\\nu}(\\mathbf{q}) = \\frac{\\partial \\omega_{\\nu}(\\mathbf{q})}{\\partial \\mathbf{q}}, \\qquad \\Delta\\omega_{\\mathrm{LO-TO}}^2 \\propto \\frac{4\\pi}{\\Omega\\,\\varepsilon_{\\infty}}\\,\\frac{\\left(\\mathbf{q}\\cdot \\mathbf{Z}^*\\cdot \\mathbf{e}_{\\nu}\\right)^2}{|\\mathbf{q}|^2}</div><div class=\"dft-eq-num\">(5.2)</div></div></div><h3>5.2 Phonon DOS / PDOS &amp; Harmonic Thermodynamics</h3><p>Summing vibrational states over the Brillouin zone gives total Phonon DOS $g(\\omega)$ and atom-projected PDOS (notice heavy elements like Mo dominate low-frequency branches while light atoms like N, O, C dominate high optical modes because $\\omega \\propto \\sqrt{k/M}$). Treating every mode as a quantized Bose–Einstein harmonic oscillator gives finite-temperature thermodynamics straight from DFT:</p><div class=\"dft-eq-box\" data-eqnum=\"5.3\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"E_{\\mathrm{ZPE}} = \\frac{1}{2}\\sum_{\\mathbf{q},\\nu}\\hbar\\omega_{\\mathbf{q}\\nu}, \\qquad F_{\\mathrm{vib}}(T) = E_{\\mathrm{ZPE}} + k_{\\mathrm{B}}T\\sum_{\\mathbf{q},\\nu}\\ln\\!\\left(1 - e^{-\\hbar\\omega_{\\mathbf{q}\\nu}/k_{\\mathrm{B}}T}\\right)\">E_{\\mathrm{ZPE}} = \\frac{1}{2}\\sum_{\\mathbf{q},\\nu}\\hbar\\omega_{\\mathbf{q}\\nu}, \\qquad F_{\\mathrm{vib}}(T) = E_{\\mathrm{ZPE}} + k_{\\mathrm{B}}T\\sum_{\\mathbf{q},\\nu}\\ln\\!\\left(1 - e^{-\\hbar\\omega_{\\mathbf{q}\\nu}/k_{\\mathrm{B}}T}\\right)</div><div class=\"dft-eq-num\">(5.3)</div></div></div><div class=\"dft-eq-box\" data-eqnum=\"5.4\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"C_V(T) = k_{\\mathrm{B}}\\sum_{\\mathbf{q},\\nu}\\left(\\frac{\\hbar\\omega}{k_{\\mathrm{B}}T}\\right)^2\\frac{e^{\\hbar\\omega/k_{\\mathrm{B}}T}}{\\left(e^{\\hbar\\omega/k_{\\mathrm{B}}T}-1\\right)^2}, \\qquad S_{\\mathrm{vib}}(T) = \\frac{U_{\\mathrm{vib}} - F_{\\mathrm{vib}}}{T}\">C_V(T) = k_{\\mathrm{B}}\\sum_{\\mathbf{q},\\nu}\\left(\\frac{\\hbar\\omega}{k_{\\mathrm{B}}T}\\right)^2\\frac{e^{\\hbar\\omega/k_{\\mathrm{B}}T}}{\\left(e^{\\hbar\\omega/k_{\\mathrm{B}}T}-1\\right)^2}, \\qquad S_{\\mathrm{vib}}(T) = \\frac{U_{\\mathrm{vib}} - F_{\\mathrm{vib}}}{T}</div><div class=\"dft-eq-num\">(5.4)</div></div><div class=\"dft-eq-note\">At high $T \\gg \\Theta_{\\mathrm{D}}$, $C_V$ approaches the classical Dulong–Petit limit $3N_{\\mathrm{at}}R$ ($24.94\\,\\mathrm{J\\,mol^{-1}\\,K^{-1}}$ per atom).</div></div><h3>5.3 Ab Initio Molecular Dynamics (AIMD): Verifying Finite-Temperature Survival</h3><p>Phonons probe only tiny harmonic vibrations ($T=0$ curvature); strongly anharmonic processes—bond reconstruction, alkali ion diffusion, liquid interfaces, or high-$T$ thermal collapse—require <strong>AIMD</strong>. At every tiny time step $\\Delta t$ (typically $0.5\\text{–}2.0\\,\\mathrm{fs}$, shorter than fastest H/C–N vibrations!), DFT solves Kohn–Sham electrons to obtain quantum forces $\\mathbf{F}_I(t)$ and advances nuclei via velocity-Verlet:</p><div class=\"dft-eq-box\" data-eqnum=\"5.5\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\mathbf{R}_I(t+\\Delta t) = \\mathbf{R}_I(t) + \\mathbf{v}_I(t)\\Delta t + \\frac{\\mathbf{F}_I(t)}{2M_I}\\Delta t^2, \\qquad T_{\\mathrm{inst}}(t) = \\frac{2\\,E_{\\mathrm{kin}}(t)}{(3N_{\\mathrm{at}} - N_{\\mathrm{constr}})\\,k_{\\mathrm{B}}}\">\\mathbf{R}_I(t+\\Delta t) = \\mathbf{R}_I(t) + \\mathbf{v}_I(t)\\Delta t + \\frac{\\mathbf{F}_I(t)}{2M_I}\\Delta t^2, \\qquad T_{\\mathrm{inst}}(t) = \\frac{2\\,E_{\\mathrm{kin}}(t)}{(3N_{\\mathrm{at}} - N_{\\mathrm{constr}})\\,k_{\\mathrm{B}}}</div><div class=\"dft-eq-num\">(5.5)</div></div></div><div class=\"dft-table-wrap\"><table class=\"dft-table\"><thead><tr><th>AIMD Ensemble / Diagnostic</th><th>Conserved Quantity</th><th>Thermostat / Meaning</th></tr></thead><tbody><tr><td><strong>NVE (Microcanonical)</strong></td><td>Total $E_{\\mathrm{tot}} = E_{\\mathrm{pot}} + E_{\\mathrm{kin}}$</td><td>Checks timestep accuracy ($\\Delta t$ must keep Hamiltonian drift $\\ll 1\\,\\mathrm{meV/atom/ps}$)</td></tr><tr><td><strong>NVT (Canonical)</strong></td><td>Nos&eacute;–Hoover conserved Hamiltonian / Target $T$</td><td>Simulates constant lab temperature (e.g., $300\\,\\mathrm{K}$–$800\\,\\mathrm{K}$ stability test)</td></tr><tr><td><strong>RDF $g(r)$ &amp; Lindemann $\\delta_L$</strong></td><td>Pair correlation &amp; RMS atomic displacement</td><td>Sharp $g(r)$ peaks + flat $E_{\\mathrm{pot}}(t)$ prove solid structural retention without melting</td></tr><tr><td><strong>VDOS (Power Spectrum)</strong></td><td>Fourier transform of velocity autocorrelation</td><td>Extracts finite-$T$ anharmonic vibrational frequencies directly from AIMD trajectory <code>*.md</code>!</td></tr></tbody></table></div><div class=\"dft-callout dft-callout-work\"><div class=\"dft-callout-title\">&#129518; Worked Numerical Example &mdash; Interpreting a Phonon Frequency & AIMD Timestep</div><div class=\"dft-callout-body\"><ul><li><strong>Unit check:</strong> A nitrogen–silicon bond stretching mode at $900\\,\\mathrm{cm}^{-1}$ oscillates at $\\nu = c/\\lambda = 27.0\\,\\mathrm{THz}$ (period $\\tau = 37\\,\\mathrm{fs}$), energy $\\hbar\\omega = 111.6\\,\\mathrm{meV}$, contributing $\\frac{1}{2}\\hbar\\omega = 55.8\\,\\mathrm{meV}$ to Zero-Point Energy.</li><li><strong>AIMD timestep:</strong> Resolving a $37\\,\\mathrm{fs}$ period needs at least 15–20 steps per cycle, so choose $\\Delta t \\le 1.0\\text{–}1.5\\,\\mathrm{fs}$ (or $0.5\\,\\mathrm{fs}$ if O–H or C–H bonds exist).</li></ul></div></div><div class=\"dft-callout dft-callout-warn\"><div class=\"dft-callout-title\">&#9888;&#65039; Common Pitfalls &amp; Practical Rules &mdash; Phonon & AIMD Diagnosis Traps</div><div class=\"dft-callout-body\"><ul><li><strong>Tiny negative acoustic pocket at $\\Gamma$ (&gt; &minus;5 to &minus;15 cm<sup>&minus;1</sup>):</strong> Often numerical FFT grid/Acoustic Sum Rule noise rather than real instability! Apply <strong>Acoustic Sum Rule (ASR)</strong> enforcement; true structural instabilities show deep broad imaginary pockets (&lt; &minus;30 cm<sup>&minus;1</sup>) across the BZ.</li><li><strong>Too small supercell in AIMD or too short run:</strong> A 5–10 ps NVT simulation (5,000–10,000 steps) in at least a $2\\times 2\\times 1$ or $3\\times 3\\times 1$ supercell prevents artificial periodic symmetry locking.</li></ul></div></div><div class=\"dft-lab-box\"><div class=\"dft-lab-head\"><div><div class=\"dft-lab-eyebrow\">HANDS-ON PRACTICE ON THIS WEBSITE</div><div class=\"dft-lab-title\">&#129514; Inspect Phonon Dispersion, PDOS, Group Velocity & Thermal Curves</div></div><div class=\"dft-lab-btns\"><button type=\"button\" class=\"btn btn-primary btn-sm\" onclick=\"openCastepToolFromLecture('phonon')\">&#128640; Open Phonon Tab &rarr;</button><button type='button' class='btn btn-outline btn-sm' onclick=\"openCastepToolFromLecture('aimd')\">&#128293; Open AIMD Tab</button></div></div><div class=\"dft-lab-body\"><ol class='dft-steps'><li>Open <strong>Data Analysis &rarr; &#127925; Phonon</strong> and load a CASTEP calculation containing <code>*_PhonDisp.phonon</code> &amp; <code>*_PhonDOS.phonon</code>.</li><li>Inspect dispersion along the Brillouin path, verify no imaginary modes ($\\omega &lt; 0$), switch Y-units between <code>THz</code>, <code>cm&minus;1</code>, and <code>meV</code>, and inspect <strong>Group Velocity $v_g(k, \\omega)$</strong> &amp; <strong>Harmonic Thermodynamics ($F, S, C_V, E_{\\mathrm{ZPE}}$)</strong>!</li><li>Then launch <strong>&#128293; AIMD</strong> to analyze <code>*.md</code> / <code>*.trj</code> energy conservation, temperature convergence, Radial Distribution Function $g(r)$, and Vibrational DOS.</li></ol></div></div>",
    "references": [
      {
        "authors": "S. Baroni, S. de Gironcoli, A. Dal Corso & P. Giannozzi",
        "title": "Phonons and Related Crystal Properties from Density-Functional Perturbation Theory",
        "venue": "Rev. Mod. Phys. 73, 515–562",
        "year": "2001",
        "doi": "10.1103/RevModPhys.73.515"
      },
      {
        "authors": "K. Refson, P. R. Tulip & S. J. Clark",
        "title": "Variational Density-Functional Perturbation Theory for Dielectrics and Lattice Dynamics",
        "venue": "Phys. Rev. B 73, 155114",
        "year": "2006",
        "doi": "10.1103/PhysRevB.73.155114"
      },
      {
        "authors": "A. Togo & I. Tanaka",
        "title": "First Principles Phonon Calculations in Materials Science (Phonopy)",
        "venue": "Scripta Mater. 108, 1–5",
        "year": "2015",
        "doi": "10.1016/j.scriptamat.2015.07.021"
      },
      {
        "authors": "S. Nosé",
        "title": "A Unified Formulation of the Constant Temperature Molecular Dynamics Methods",
        "venue": "J. Chem. Phys. 81, 511–519",
        "year": "1984",
        "doi": "10.1063/1.447334"
      },
      {
        "authors": "M. P. Allen & D. J. Tildesley",
        "title": "Computer Simulation of Liquids (2nd Ed., Verlet, Thermostats & RDF)",
        "venue": "Oxford University Press",
        "year": "2017",
        "doi": "10.1093/oso/9780198803195.001.0001"
      }
    ],
    "quiz": {
      "title": "Lecture 5 Mastery Check: Phonons & AIMD Dynamics",
      "durationMinutes": 10,
      "passingPct": 70,
      "questions": [
        {
          "prompt": "What does the presence of significant imaginary phonon frequencies ($\\omega^2 < 0$, plotted as negative values) across a Brillouin zone signal?",
          "options": [
            "Guaranteed room-temperature superconductivity",
            "Dynamical instability—atomic displacement along that normal mode lowers energy spontaneously",
            "Zero-point energy equals zero",
            "Infinite thermal conductivity"
          ],
          "correctIndex": 1,
          "explanation": "Because $\\mathbf{D}(\\mathbf{q})\\mathbf{e} = \\omega^2\\mathbf{e}$ represents energy curvature, $\\omega^2 < 0$ means the structure sits at a saddle point ready to distort."
        },
        {
          "prompt": "How many total phonon branches exist in a primitive crystal containing $N_{\\mathrm{at}} = 7$ atoms (e.g., $\\mathrm{MoSi_2N_2P_2}$)?",
          "options": [
            "7 branches (all acoustic)",
            "21 branches total: 3 acoustic and 18 optical branches",
            "14 branches total",
            "3 branches regardless of atom count"
          ],
          "correctIndex": 1,
          "explanation": "Each atom has 3 spatial degrees of freedom ($3N_{\\mathrm{at}}$ total modes): 3 collective translational acoustic branches and $3N_{\\mathrm{at}}-3$ optical modes."
        },
        {
          "prompt": "In Phonon PDOS spectra, which species typically dominate the highest-frequency optical branches?",
          "options": [
            "Light atoms with stiff covalent bonds (such as N, C, O) since $\\omega \\propto \\sqrt{k/M}$",
            "Heavy transition metals (Mo, W, Pb, Bi)",
            "Vacuum ghost atoms",
            "Only magnetic core shells"
          ],
          "correctIndex": 0,
          "explanation": "Vibrational frequency scales inversely with the square root of atomic mass ($1/\\sqrt{M}$), pushing lighter elements higher in frequency."
        },
        {
          "prompt": "What physical phenomenon causes LO–TO phonon frequency splitting at the $\\Gamma$ point in polar semiconductors and ferroelectrics?",
          "options": [
            "Long-range macroscopic electric fields generated by oscillating Born effective charges $Z^*$",
            "Relativistic mass dilation of protons",
            "Acoustic sound attenuation in vacuum",
            "Fermi-surface Nesting"
          ],
          "correctIndex": 0,
          "explanation": "Longitudinal optical vibrations create macroscopic polarization density charges whose Coulomb restoring force raises $\\omega_{\\mathrm{LO}}$ above $\\omega_{\\mathrm{TO}}$."
        },
        {
          "prompt": "What physical property equals the slope $\\mathbf{v}_g = \\partial\\omega / \\partial\\mathbf{q}$ of an acoustic phonon branch near $\\Gamma$?",
          "options": [
            "Electronic work function",
            "Acoustic speed of sound governing lattice heat transport and thermal conductivity",
            "Optical band gap",
            "Ionic charge state"
          ],
          "correctIndex": 1,
          "explanation": "Phonon group velocity $\\nabla_{\\mathbf{q}}\\omega$ measures the speed at which vibrational wavepackets carry thermal energy across the lattice."
        },
        {
          "prompt": "What does Zero-Point Energy $E_{\\mathrm{ZPE}} = \\frac{1}{2}\\sum_{\\mathbf{q}\\nu}\\hbar\\omega_{\\mathbf{q}\\nu}$ represent physically?",
          "options": [
            "Energy emitted only above the melting temperature",
            "Irreducible quantum vibrational energy retained by nuclei even at $T = 0\\,\\mathrm{K}$",
            "Fictitious smearing entropy",
            "Hartree–Fock exchange shift"
          ],
          "correctIndex": 1,
          "explanation": "Heisenberg uncertainty forbids a bound quantum oscillator from sitting motionless at the potential bottom with zero kinetic energy."
        },
        {
          "prompt": "When running an AIMD simulation on a material containing fast light bonds (like $\\mathrm{N-H}$ or $\\mathrm{C-H}$ stretching near 10 fs period), why must the timestep $\\Delta t$ be kept small (~0.5–1.0 fs)?",
          "options": [
            "To conserve total energy accurately without Verlet integration blow-up",
            "Because DFT crashes after 5 steps otherwise",
            "To convert NVT into NVE automatically",
            "To erase radial distribution peaks"
          ],
          "correctIndex": 0,
          "explanation": "Finite-difference velocity-Verlet integration requires many timesteps per fastest oscillation period to avoid severe Hamiltonian energy drift."
        },
        {
          "prompt": "In CASTEP Data Analysis &rarr; AIMD, what signature in Radial Distribution Function $g(r)$ and potential energy $E_{\\mathrm{pot}}(t)$ proves a crystal survives $500\\,\\mathrm{K}$ without melting?",
          "options": [
            "Distinct persistent nearest-neighbor $g(r)$ peaks and plateauing $E_{\\mathrm{pot}}(t)$ fluctuations without sharp downward reconstruction",
            "All $g(r)$ peaks collapsing into a flat uniform value of 1 at all radii",
            "Exponentially rising total energy in NVE",
            "Zero kinetic energy ($T=0\\,\\mathrm{K}$ throughout)"
          ],
          "correctIndex": 0,
          "explanation": "Preserved discrete coordination shells in $g(r)$ paired with stationary potential energy indicate intact crystal topology at finite $T$."
        },
        {
          "prompt": "Which statistical ensemble should you run when checking timestep conservation accuracy (total Hamiltonian drift) without external bath intervention?",
          "options": [
            "NVE (Microcanonical ensemble)",
            "Grand canonical $\\mu VT$",
            "Isothermal-isobaric NPT",
            "Fixed-atom geometry opt"
          ],
          "correctIndex": 0,
          "explanation": "In NVE, no thermostat injects or removes energy, directly exposing numerical integration errors via drift in $E_{\\mathrm{tot}} = E_{\\mathrm{pot}} + E_{\\mathrm{kin}}$."
        },
        {
          "prompt": "How does Data Analysis &rarr; AIMD compute Vibrational Density of States (VDOS) directly from a finite-temperature trajectory?",
          "options": [
            "Via Fourier transformation of the atomic velocity autocorrelation function",
            "By solving the Kramers–Kronig transform of $\\varepsilon_2(\\omega)$",
            "From Mulliken bond overlap at step 0",
            "From vacuum potential height"
          ],
          "correctIndex": 0,
          "explanation": "The Wiener–Khinchin cosine/Fourier transform of normalized velocity autocorrelation yields finite-temperature anharmonic phonon spectra directly."
        }
      ]
    }
  },
  {
    "id": "lec6",
    "num": 6,
    "shortTab": "L6: Bands & PDOS",
    "level": "Intermediate",
    "levelClass": "interm",
    "readTime": "20 min",
    "toolPane": "electronic",
    "toolName": "Band & PDOS",
    "title": "Lecture 6: Electronic Band Structure E(k), Fermi Alignment & Orbital-Projected DOS (PDOS)",
    "subtitle": "Reading E_n(k) dispersion along Brillouin paths from scratch, VBM vs. Raw E_F referencing (Materials Studio alignment), removing vacuum NFE artifacts, and decoding bonding via .pdos_bin PDOS.",
    "keywords": "band structure dispersion vbm cbm direct indirect bandgap semiconductor metal half-metal spin polarization dos density of states pdos projected orbital hybridization d-band center brillouin path fermi level nfe vacuum states",
    "objectives": [
      "Understand intuitively how isolated atomic energy levels broaden into continuous energy bands E_n(k) as atoms pack into a crystal.",
      "Distinguish direct vs. indirect semiconductors, metals, Dirac semimetals, and half-metals along standard Brillouin paths.",
      "Resolve VBM-pinned zero alignment (Materials Studio style) vs. Raw Fermi energy E_F and suppress spurious vacuum Nearly-Free-Electron (NFE) parabolic bands.",
      "Decode covalent hybridization and catalysis trends (d-band center) from orbital-projected .pdos_bin weights."
    ],
    "contentHtml": "<div class=\"dft-callout dft-callout-intuition\"><div class=\"dft-callout-title\">&#129504; Intuitive Picture (Start From Zero) &mdash; From Discrete Atomic Levels to Continuous Crystal Bands</div><div class=\"dft-callout-body\"><p>Bring two identical hydrogen atoms close together: their $1s$ orbital splits into two energies (bonding + antibonding). Bring $10^{23}$ atoms together into a crystal, and those discrete levels merge into continuous allowed energy highways called <strong>electronic bands</strong>, separated by forbidden energy deserts called <strong>band gaps $E_{\\mathrm{g}}$</strong>.</p><p>Plotting allowed electron energy $E$ versus wavevector $\\mathbf{k}$ (electron crystal momentum) yields the <strong>Band Structure</strong>—the single most diagnostic fingerprint of any material.</p></div></div><h3>6.1 Electronic Band Structure, Direct/Indirect Gaps &amp; Fermi Alignment</h3><p>Solving Kohn–Sham non-self-consistently at converged density along high-symmetry reciprocal paths yields $E_{n\\sigma}(\\mathbf{k})$. The fundamental band gap separates the highest occupied state (<strong>VBM</strong>) from the lowest unoccupied state (<strong>CBM</strong>):</p><div class=\"dft-eq-box\" data-eqnum=\"6.1\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"E_{\\mathrm{g}} = \\min_{\\mathbf{k}} E_{\\mathrm{CBM}}(\\mathbf{k}) - \\max_{\\mathbf{k}} E_{\\mathrm{VBM}}(\\mathbf{k})\">E_{\\mathrm{g}} = \\min_{\\mathbf{k}} E_{\\mathrm{CBM}}(\\mathbf{k}) - \\max_{\\mathbf{k}} E_{\\mathrm{VBM}}(\\mathbf{k})</div><div class=\"dft-eq-num\">(6.1)</div></div><div class=\"dft-eq-note\">If $\\mathbf{k}_{\\mathrm{CBM}} = \\mathbf{k}_{\\mathrm{VBM}}$ (e.g., $\\mathrm{K} \\to \\mathrm{K}$ in monolayer MoS<sub>2</sub>), the gap is <strong>Direct</strong> (efficient light absorption/LED emission without lattice phonon momentum). If $\\mathbf{k}_{\\mathrm{CBM}} \\neq \\mathbf{k}_{\\mathrm{VBM}}$ (e.g., bulk Si), it is <strong>Indirect</strong>.</div></div><div class=\"dft-diagram-wrap\">\n              <svg viewBox=\"0 0 860 175\" width=\"100%\" height=\"175\" role=\"img\" aria-label=\"Direct vs Indirect Band Structure and Synchronized PDOS\">\n                <rect x=\"14\" y=\"14\" width=\"250\" height=\"148\" rx=\"8\" fill=\"#ffffff\" stroke=\"#cbd5e1\" stroke-width=\"1.3\"/>\n                <text x=\"139\" y=\"33\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" fill=\"#0f172a\">Direct Gap (k_CBM = k_VBM)</text>\n                <line x1=\"34\" y1=\"95\" x2=\"246\" y2=\"95\" stroke=\"#94a3b8\" stroke-width=\"1\" stroke-dasharray=\"4 3\"/>\n                <text x=\"42\" y=\"91\" font-size=\"9\" fill=\"#64748b\">E_VBM = 0</text>\n                <path d=\"M 45 48 Q 140 84 235 48\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.4\"/>\n                <path d=\"M 45 142 Q 140 96 235 142\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.4\"/>\n                <line x1=\"140\" y1=\"96\" x2=\"140\" y2=\"68\" stroke=\"#059669\" stroke-width=\"1.8\"/><polygon points=\"140,64 136,72 144,72\" fill=\"#059669\"/>\n                <text x=\"148\" y=\"84\" font-size=\"10\" font-weight=\"700\" fill=\"#047857\">E_g (vertical)</text>\n                <text x=\"140\" y=\"155\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"700\" fill=\"#334155\">K (or &Gamma;)</text>\n\n                <rect x=\"284\" y=\"14\" width=\"250\" height=\"148\" rx=\"8\" fill=\"#ffffff\" stroke=\"#cbd5e1\" stroke-width=\"1.3\"/>\n                <text x=\"409\" y=\"33\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" fill=\"#0f172a\">Indirect Gap (k_CBM &ne; k_VBM)</text>\n                <line x1=\"304\" y1=\"98\" x2=\"516\" y2=\"98\" stroke=\"#94a3b8\" stroke-width=\"1\" stroke-dasharray=\"4 3\"/>\n                <path d=\"M 315 52 Q 365 82 415 74 Q 465 55 505 70\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.4\"/>\n                <path d=\"M 315 138 Q 360 98 410 120 Q 465 145 505 128\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.4\"/>\n                <line x1=\"362\" y1=\"108\" x2=\"458\" y2=\"68\" stroke=\"#d97706\" stroke-width=\"1.8\" stroke-dasharray=\"4 2\"/>\n                <circle cx=\"362\" cy=\"108\" r=\"3.5\" fill=\"#dc2626\"/><circle cx=\"460\" cy=\"64\" r=\"3.5\" fill=\"#2563eb\"/>\n                <text x=\"415\" y=\"102\" font-size=\"9.5\" font-weight=\"700\" fill=\"#b45309\">+ Phonon q</text>\n                <text x=\"362\" y=\"155\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"700\" fill=\"#334155\">&Gamma;</text>\n                <text x=\"460\" y=\"155\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"700\" fill=\"#334155\">M / X</text>\n\n                <rect x=\"554\" y=\"14\" width=\"292\" height=\"148\" rx=\"8\" fill=\"#ffffff\" stroke=\"#cbd5e1\" stroke-width=\"1.3\"/>\n                <text x=\"700\" y=\"33\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" fill=\"#0f172a\">Spin-Mirrored PDOS (+&alpha; / -&beta;)</text>\n                <line x1=\"700\" y1=\"42\" x2=\"700\" y2=\"152\" stroke=\"#334155\" stroke-width=\"1.3\"/>\n                <line x1=\"575\" y1=\"95\" x2=\"830\" y2=\"95\" stroke=\"#b45309\" stroke-width=\"1.2\" stroke-dasharray=\"4 3\"/>\n                <path d=\"M 700 48 Q 765 56 720 74 Q 795 92 740 112 Q 775 130 700 148\" fill=\"#dbeafe\" fill-opacity=\"0.7\" stroke=\"#2563eb\" stroke-width=\"2\"/>\n                <path d=\"M 700 48 Q 635 58 688 74 L 700 82 L 700 110 L 642 124 Q 635 138 700 148\" fill=\"#fee2e2\" fill-opacity=\"0.7\" stroke=\"#dc2626\" stroke-width=\"2\"/>\n                <text x=\"765\" y=\"54\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"700\" fill=\"#1d4ed8\">Spin Up (Metal)</text>\n                <text x=\"632\" y=\"54\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"700\" fill=\"#b91c1c\">Spin Down (Gapped)</text>\n              </svg>\n            </div><p><strong>Crucial Reference Convention (VBM / E<sub>F</sub> vs. Raw E<sub>F</sub>):</strong> In DFT insulators/semiconductors with thermal smearing or finite $k$-grids, the raw CASTEP Fermi level sits arbitrarily near mid-gap or shifted slightly into the gap. Materials Studio—and our website's default <strong><code>VBM / E_F</code></strong> mode—pins $0\\,\\mathrm{eV}$ cleanly onto the exact occupied <strong>VBM</strong> for semiconductors while pinning $0\\,\\mathrm{eV}$ onto $E_{\\mathrm{F}}$ for metals (you can toggle anytime to <code>Raw E_F</code> for direct comparison).</p><h3>6.2 Total DOS, Orbital-Projected PDOS (<code>.pdos_bin</code>) &amp; d-Band Center</h3><p>While band structure resolves momentum $\\mathbf{k}$, the <strong>Density of States $g(E)$</strong> counts available states per eV regardless of direction, and <strong>Projected DOS (PDOS)</strong> decomposes each band into atomic shells ($s,p,d,f$) stored inside CASTEP <code>*.pdos_bin</code>:</p><div class=\"dft-eq-box\" data-eqnum=\"6.2\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"g_\\sigma(E) = \\sum_{n,\\mathbf{k}} g_{\\mathrm{s}}\\,w_{\\mathbf{k}}\\,\\frac{1}{\\sigma\\sqrt{2\\pi}}\\exp\\!\\left[-\\frac{(E - E_{n\\mathbf{k}})^2}{2\\sigma^2}\\right], \\qquad g_{I,lm}(E) = \\sum_{n,\\mathbf{k}} g_{\\mathrm{s}}\\,w_{\\mathbf{k}}\\left|\\langle \\chi_{I,lm} | \\psi_{n\\mathbf{k}} \\rangle\\right|^2 \\delta(E - E_{n\\mathbf{k}})\">g_\\sigma(E) = \\sum_{n,\\mathbf{k}} g_{\\mathrm{s}}\\,w_{\\mathbf{k}}\\,\\frac{1}{\\sigma\\sqrt{2\\pi}}\\exp\\!\\left[-\\frac{(E - E_{n\\mathbf{k}})^2}{2\\sigma^2}\\right], \\qquad g_{I,lm}(E) = \\sum_{n,\\mathbf{k}} g_{\\mathrm{s}}\\,w_{\\mathbf{k}}\\left|\\langle \\chi_{I,lm} | \\psi_{n\\mathbf{k}} \\rangle\\right|^2 \\delta(E - E_{n\\mathbf{k}})</div><div class=\"dft-eq-num\">(6.2)</div></div></div><div class=\"dft-table-wrap\"><table class=\"dft-table\"><thead><tr><th>Electronic Phase</th><th>Band &amp; PDOS Signature</th><th>Representative Example</th></tr></thead><tbody><tr><td><strong>Metal</strong></td><td>Bands cross $E_{\\mathrm{F}}$, $g(E_{\\mathrm{F}}) &gt; 0$</td><td>Cu, Au, graphene-on-metal, strained metallic phases</td></tr><tr><td><strong>Dirac Semimetal</strong></td><td>Linear cones touching cleanly at single $k$-point</td><td>Graphene at $K$, silicene</td></tr><tr><td><strong>Semiconductor</strong></td><td>Clean gap $0.05 &lt; E_{\\mathrm{g}} &lt; 3.5\\,\\mathrm{eV}$</td><td>MoS<sub>2</sub>, MoSi<sub>2</sub>N<sub>2</sub>P<sub>2</sub>, Si</td></tr><tr><td><strong>Half-Metal</strong></td><td>One spin channel metallic ($g_\\uparrow &gt; 0$), opposite gapped ($g_\\downarrow = 0$)</td><td><code>KCoHCF+K</code> ($100\\%$ spin polarization $P(E_{\\mathrm{F}})$)</td></tr></tbody></table></div><div class=\"dft-callout dft-callout-tip\"><div class=\"dft-callout-title\">&#128161; Physical Insight &mdash; Reading Orbital Hybridization & High-Field NFE Vacuum Bands</div><div class=\"dft-callout-body\"><p>Overlapping PDOS peaks from two different atoms at identical energy reveal strong <strong>covalent mixing</strong>. Meanwhile, in catalysis, the first moment of transition-metal $d$-states (<strong>Hammer–N&oslash;rskov $d$-band center</strong> $\\varepsilon_d = \\int E g_d(E)\\,\\mathrm{d}E / \\int g_d(E)\\,\\mathrm{d}E$) predicts adsorption strength! Note also: under extreme electric fields without Dipole Correction, free-electron-like parabolic bands originating in vacuum can intrude near the CBM.</p></div></div><div class=\"dft-callout dft-callout-work\"><div class=\"dft-callout-title\">&#129518; Worked Numerical Example &mdash; Identifying True Optical/Electronic Edges Along Hexagonal Paths</div><div class=\"dft-callout-body\"><p>On hexagonal 2D lattices ($\\Gamma \\to \\mathrm{M} \\to \\mathrm{K} \\to \\Gamma$), check Band &amp; PDOS carefully: if VBM sits at $\\Gamma$ ($0\\,\\mathrm{eV}$) and CBM sits at $\\mathrm{K}$ ($1.02\\,\\mathrm{eV}$), the fundamental gap is <strong>indirect</strong> ($1.02\\,\\mathrm{eV}$), while vertical direct absorption onset may sit slightly higher at $\\mathrm{K} \\to \\mathrm{K}$ (e.g., $1.28\\,\\mathrm{eV}$)—critical when interpreting Optics Tauc gaps in Lecture 8!</p></div></div><div class=\"dft-callout dft-callout-warn\"><div class=\"dft-callout-title\">&#9888;&#65039; Common Pitfalls &amp; Practical Rules &mdash; Wrong Zero-Energy Alignment or Disconnected k-Path Segments</div><div class=\"dft-callout-body\"><ul><li><strong>Mismatched Band vs. DOS Fermi levels:</strong> Band paths walk 1D lines ($\\Gamma-M-K-\\Gamma$) and can miss an off-path VBM peak visible on a dense 3D DOS mesh. Toggle between <code>VBM / E_F</code> and <code>Raw E_F</code> in Band &amp; PDOS if alignment looks shifted!</li><li><strong>Over-smearing PDOS:</strong> Setting $\\sigma &gt; 0.3\\,\\mathrm{eV}$ artificially washes a $0.4\\,\\mathrm{eV}$ narrow gap into zero. Keep $\\sigma \\approx 0.05\\text{–}0.12\\,\\mathrm{eV}$ for clean semiconductors.</li></ul></div></div><div class=\"dft-lab-box\"><div class=\"dft-lab-head\"><div><div class=\"dft-lab-eyebrow\">HANDS-ON PRACTICE ON THIS WEBSITE</div><div class=\"dft-lab-title\">&#129514; Inspect Synchronized Band Structure & Exact .pdos_bin PDOS Live</div></div><div class=\"dft-lab-btns\"><button type=\"button\" class=\"btn btn-primary btn-sm\" onclick=\"openCastepToolFromLecture('electronic')\">&#128640; Open Band & PDOS Tab &rarr;</button></div></div><div class=\"dft-lab-body\"><ol class='dft-steps'><li>Open <strong>Data Analysis &rarr; &#128200; Band &amp; PDOS</strong> and load any job with <code>.bands</code> and <code>.pdos_bin</code> (e.g., <code>J1+4</code> or <code>KCoHCF+K</code>).</li><li>Toggle zero reference (<code>VBM / E_F</code> vs. <code>Raw E_F</code>) and trace exact VBM/CBM coordinates and direct/indirect gaps.</li><li>Filter PDOS by element &amp; orbital (<code>s, p, d, f</code>) or switch Spin layout to <code>Mirror</code>, then click <strong>&#9889; m* &amp; Drude &rarr;</strong> for transport!</li></ol></div></div>",
    "references": [
      {
        "authors": "W. Setyawan & S. Curtarolo",
        "title": "High-Throughput Electronic Band Structure Paths",
        "venue": "Comput. Mater. Sci. 49, 299–312",
        "year": "2010",
        "doi": "10.1016/j.commatsci.2010.05.010"
      },
      {
        "authors": "P. E. Blöchl, O. Jepsen & O. K. Andersen",
        "title": "Improved Tetrahedron Method for Brillouin-Zone Integrations",
        "venue": "Phys. Rev. B 49, 16223–16233",
        "year": "1994",
        "doi": "10.1103/PhysRevB.49.16223"
      },
      {
        "authors": "B. Hammer & J. K. Nørskov",
        "title": "Why Gold Is the Noblest of All the Metals (d-Band Center)",
        "venue": "Nature 376, 238–240",
        "year": "1995",
        "doi": "10.1038/376238a0"
      },
      {
        "authors": "N. W. Ashcroft & N. D. Mermin",
        "title": "Solid State Physics (Ch. 8–12)",
        "venue": "Holt, Rinehart & Winston",
        "year": "1976",
        "doi": ""
      }
    ],
    "quiz": {
      "title": "Lecture 6 Mastery Check: Band Structure & PDOS",
      "durationMinutes": 10,
      "passingPct": 70,
      "questions": [
        {
          "prompt": "What distinguishes a direct semiconductor from an indirect semiconductor on a band structure plot?",
          "options": [
            "Direct has $E_g = 0$; indirect has $E_g > 5\\,\\mathrm{eV}$",
            "In a direct semiconductor, CBM and VBM occur at the exact same wavevector $\\mathbf{k}$; in an indirect semiconductor $\\mathbf{k}_{\\mathrm{CBM}} \\neq \\mathbf{k}_{\\mathrm{VBM}}$",
            "Indirect gaps only occur in cubic metals",
            "Direct semiconductors contain no electrons"
          ],
          "correctIndex": 1,
          "explanation": "Vertical photon absorption/emission conserves crystal momentum cleanly when $\\mathbf{k}_{\\mathrm{CBM}} = \\mathbf{k}_{\\mathrm{VBM}}$, whereas indirect transitions require lattice phonons."
        },
        {
          "prompt": "In Materials Studio and our Band & PDOS tab's default <code>VBM / E_F</code> setting, where is $0\\,\\mathrm{eV}$ aligned for a gapped semiconductor?",
          "options": [
            "At the highest occupied Valence Band Maximum (VBM)",
            "At the top of the empty conduction bands",
            "At $-50\\,\\mathrm{eV}$ vacuum core potential",
            "Halfway above the highest unoccupied plane wave"
          ],
          "correctIndex": 0,
          "explanation": "Because raw DFT thermal smearing can place $E_{\\mathrm{F}}$ ambiguously inside the gap, aligning VBM to $0\\,\\mathrm{eV}$ matches standard semiconductor publications and Materials Studio."
        },
        {
          "prompt": "What binary CASTEP output file stores orbital-resolved projection weights ($s, p, d, f$) for every atom and $\\mathbf{k}$-point?",
          "options": [
            "<code>*.pdos_bin</code>",
            "<code>*.cst_esp</code>",
            "<code>*.ome_bin</code>",
            "<code>*.trj</code>"
          ],
          "correctIndex": 0,
          "explanation": "CASTEP saves atomic LCAO projection weights inside <code>*.pdos_bin</code>, enabling atom- and shell-resolved PDOS curves."
        },
        {
          "prompt": "How can you recognize strong covalent orbital hybridization in a PDOS plot?",
          "options": [
            "Two distinct elements show sharp peaks centered at the exact same energy ranges",
            "All PDOS peaks disappear to zero everywhere",
            "Only $s$ states appear near $+50\\,\\mathrm{eV}$",
            "Total DOS equals zero across the entire valence band"
          ],
          "correctIndex": 0,
          "explanation": "Aligned resonant peaks between adjacent species (e.g., Mo-$d$ and N-$p$) demonstrate bonding/antibonding orbital overlap."
        },
        {
          "prompt": "In Hammer–Nørskov $d$-band center theory, shifting the metal $d$-band center $\\varepsilon_d$ upward closer to $E_{\\mathrm{F}}$ generally:",
          "options": [
            "Pushes antibonding adsorbate–metal states higher above $E_{\\mathrm{F}}$ (emptying them) and strengthens chemisorption",
            "Weakens all chemical bonds toward zero",
            "Turns insulators into superconductors",
            "Eliminates spin polarization"
          ],
          "correctIndex": 0,
          "explanation": "Higher $\\varepsilon_d$ depopulates antibonding metal–adsorbate orbital combinations, strengthening surface binding."
        },
        {
          "prompt": "What defines a Half-Metallic Ferromagnet on a spin-resolved DOS plot?",
          "options": [
            "Both spin channels have wide band gaps",
            "One spin channel has finite states crossing $E_{\\mathrm{F}}$ (metallic) while the opposite spin channel exhibits an energy gap ($P(E_{\\mathrm{F}}) = 100\\%$)",
            "Total magnetic moment is strictly zero",
            "Electron density vanishes everywhere"
          ],
          "correctIndex": 1,
          "explanation": "Complete 100% spin polarization at $E_{\\mathrm{F}}$ makes half-metals ideal spin-filter injectors."
        },
        {
          "prompt": "Along a standard 2D hexagonal Brillouin Zone path, what is the canonical high-symmetry loop?",
          "options": [
            "$\\Gamma(0,0,0) \\to \\mathrm{M}(1/2,0,0) \\to \\mathrm{K}(1/3,1/3,0) \\to \\Gamma(0,0,0)$",
            "$X \\to R \\to A \\to Z$",
            "$W \\to L \\to U$ only",
            "Strictly random wavevectors"
          ],
          "correctIndex": 0,
          "explanation": "Hexagonal 2D lattices (graphene, MoS<sub>2</sub>, MoSi<sub>2</sub>N<sub>2</sub>P<sub>2</sub>) follow $\\Gamma - \\mathrm{M} - \\mathrm{K} - \\Gamma$."
        },
        {
          "prompt": "Why can setting a very large Gaussian smearing $\\sigma$ (e.g., $0.5\\,\\mathrm{eV}$) distort a narrow-gap semiconductor DOS plot?",
          "options": [
            "Broad Gaussian tails smear valence and conduction edges together, artificially filling small band gaps",
            "Large $\\sigma$ cuts off plane waves below $100\\,\\mathrm{eV}$",
            "Large $\\sigma$ doubles nuclear mass",
            "Large $\\sigma$ reverses atomic coordinates"
          ],
          "correctIndex": 0,
          "explanation": "Excessive broadening leaks spectral weight across narrow gaps; keep $\\sigma \\approx 0.05\\text{–}0.12\\,\\mathrm{eV}$ for clear gap edges."
        },
        {
          "prompt": "Why must Band Structure runs typically include unoccupied empty bands (<code>nextra_bands</code>) cleanly above CBM?",
          "options": [
            "To reveal upper conduction band edges, optical transition targets, and identify parabolic CBM dispersion",
            "Because core electrons occupy unoccupied bands at $T=0\\,\\mathrm{K}$",
            "To erase valence bands",
            "To reduce cell volume to zero"
          ],
          "correctIndex": 0,
          "explanation": "Adequate empty conduction bands ensure converged CBM topology and optical transition states."
        },
        {
          "prompt": "Inside Data Analysis &rarr; Band & PDOS, which quick toggle aligns or compares VBM-zero referencing against CASTEP's raw Fermi level?",
          "options": [
            "Reference dropdown switching between <code>VBM / E_F</code> and <code>Raw E_F</code>",
            "Radial Distribution bin slider",
            "Vac Fix slope selector",
            "AIMD temperature target"
          ],
          "correctIndex": 0,
          "explanation": "Switching between <code>VBM / E_F</code> and <code>Raw E_F</code> lets users reproduce Materials Studio VBM-zero bands or inspect raw Fermi alignment immediately."
        }
      ]
    }
  },
  {
    "id": "lec7",
    "num": 7,
    "shortTab": "L7: m*, μ & Drude",
    "level": "Interm. → Adv.",
    "levelClass": "adv",
    "readTime": "22 min",
    "toolPane": "transport",
    "toolName": "m* & Drude",
    "title": "Lecture 7: Carrier Effective Mass (Band & DOS), Mobility μ & Boltzmann–Drude Transport",
    "subtitle": "Understanding intuitively why electrons feel lighter or heavier in crystals (1/m* = curvature), Parabolic vs. Kane fitting, direct DFT DOS effective mass, scattering channels, and Drude plasma response.",
    "keywords": "effective mass parabolic kane non-parabolic dos effective mass conductivity mass mobility bardeen shockley takagi deformation potential frohlich polar optical brooks herring impurity matthiessen drude effective mass relaxation time plasma frequency exciton",
    "objectives": [
      "Visualize carrier effective mass m* as the inverse curvature of band edges (steep bands = light fast carriers; flat bands = heavy carriers).",
      "Extract directional m*_e and m*_h via Parabolic and Kane non-parabolic fits and cross-check against direct cumulative DFT DOS effective mass.",
      "Combine acoustic deformation potential (ADP), Fröhlich polar optical (POP), and Brooks–Herring impurity (IMP) scattering using Matthiessen's rule.",
      "Link Drude plasma frequency hbar*omega_p and damping tau directly from transport calculations into optical conductivity sigma_1(omega)."
    ],
    "contentHtml": "<div class=\"dft-callout dft-callout-intuition\"><div class=\"dft-callout-title\">&#129504; Intuitive Picture (Start From Zero) &mdash; Why Can an Electron Inside Silicon Weigh Only 0.19× Its Vacuum Mass?</div><div class=\"dft-callout-body\"><p>A free electron in empty space has fixed mass $m_0$. Inside a periodic crystal, however, an electron surfs across millions of ion hills and valleys simultaneously. Rather than solving every microscopic ion collision explicitly under a bias voltage, Bloch theory wraps ALL periodic lattice interactions into one effective inertia called the <strong>effective mass $m^*$</strong>!</p><p>Look visually at a band edge $E(k)$: a steep, sharply curved valley acts like a slick waterslide (small $m^* \\approx 0.15\\text{–}0.5\\,m_0$ &rarr; <strong>fast, high-mobility carrier</strong>); a wide flat bowl acts like thick mud (large $m^* &gt; 2\\,m_0$ &rarr; <strong>heavy slow carrier</strong>).</p></div></div><h3>7.1 Band-Edge Curvature &amp; Kane Non-Parabolic Dispersion</h3><p>Near a band extremum $\\mathbf{k}_0$, the acceleration tensor obeys $\\frac{1}{m^*_{\\alpha\\beta}} = \\frac{1}{\\hbar^2}\\frac{\\partial^2 E_n}{\\partial k_\\alpha\\partial k_\\beta}$ (remember hole VBM curves downward, so $m^*_h = -\\hbar^2/(\\partial^2 E/\\partial k^2) &gt; 0$):</p><div class=\"dft-eq-box\" data-eqnum=\"7.1\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\frac{m^*}{m_0} = \\frac{7.61996\\;\\mathrm{eV}\\!\\cdot\\!\\text{Å}^2}{\\partial^2 E / \\partial k^2}, \\qquad \\Delta E\\left(1 + \\alpha_{\\mathrm{K}}\\Delta E\\right) = \\frac{\\hbar^2 |\\mathbf{k}-\\mathbf{k}_0|^2}{2m_0^*}\">\\frac{m^*}{m_0} = \\frac{7.61996\\;\\mathrm{eV}\\!\\cdot\\!\\text{Å}^2}{\\partial^2 E / \\partial k^2}, \\qquad \\Delta E\\left(1 + \\alpha_{\\mathrm{K}}\\Delta E\\right) = \\frac{\\hbar^2 |\\mathbf{k}-\\mathbf{k}_0|^2}{2m_0^*}</div><div class=\"dft-eq-num\">(7.1)</div></div><div class=\"dft-eq-note\">Away from band edges (especially in narrow-gap conductors), the <strong>Kane Non-Parabolic model</strong> ($\\alpha_K &gt; 0$) captures band flattening so effective mass grows smoothly with energy.</div></div><div class=\"dft-diagram-wrap\">\n              <svg viewBox=\"0 0 860 168\" width=\"100%\" height=\"168\" role=\"img\" aria-label=\"Parabolic vs Kane Non-Parabolic Dispersion and Drude Conductivity\">\n                <rect x=\"14\" y=\"12\" width=\"404\" height=\"146\" rx=\"8\" fill=\"#ffffff\" stroke=\"#cbd5e1\" stroke-width=\"1.3\"/>\n                <text x=\"216\" y=\"31\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" fill=\"#0f172a\">Parabolic vs. Kane Non-Parabolic Edge</text>\n                <line x1=\"50\" y1=\"138\" x2=\"390\" y2=\"138\" stroke=\"#334155\" stroke-width=\"1.3\"/><line x1=\"216\" y1=\"42\" x2=\"216\" y2=\"142\" stroke=\"#94a3b8\" stroke-width=\"1.1\" stroke-dasharray=\"4 3\"/>\n                <text x=\"216\" y=\"152\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"700\" fill=\"#334155\">k_0 (CBM)</text>\n                <path d=\"M 86 48 Q 216 218 346 48\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.2\" stroke-dasharray=\"5 3\"/>\n                <path d=\"M 60 72 Q 216 196 372 72\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.3\"/>\n                <text x=\"216\" y=\"54\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"700\" fill=\"#2563eb\">--- Parabolic (&alpha;_K = 0)</text>\n                <text x=\"216\" y=\"70\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"700\" fill=\"#dc2626\">&mdash;&mdash; Kane (&alpha;_K &gt; 0: m* increases)</text>\n\n                <rect x=\"442\" y=\"12\" width=\"404\" height=\"146\" rx=\"8\" fill=\"#ffffff\" stroke=\"#cbd5e1\" stroke-width=\"1.3\"/>\n                <text x=\"644\" y=\"31\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" fill=\"#0f172a\">Drude Optical Conductivity &sigma;_1(&omega;)</text>\n                <line x1=\"478\" y1=\"138\" x2=\"824\" y2=\"138\" stroke=\"#334155\" stroke-width=\"1.3\"/><line x1=\"478\" y1=\"44\" x2=\"478\" y2=\"138\" stroke=\"#334155\" stroke-width=\"1.3\"/>\n                <text x=\"820\" y=\"152\" text-anchor=\"end\" font-size=\"10\" fill=\"#334155\">Photon Energy &hbar;&omega; (eV)</text>\n                <path d=\"M 478 52 C 500 54 516 118 565 130 C 630 135 730 137 820 137\" fill=\"none\" stroke=\"#059669\" stroke-width=\"2.4\"/>\n                <path d=\"M 478 86 C 535 88 585 112 655 126 C 720 134 780 136 820 137\" fill=\"none\" stroke=\"#d97706\" stroke-width=\"2.2\" stroke-dasharray=\"5 3\"/>\n                <text x=\"535\" y=\"70\" font-size=\"9.5\" font-weight=\"700\" fill=\"#047857\">Long &tau; (high &mu;): sharp zero-freq peak</text>\n                <text x=\"605\" y=\"106\" font-size=\"9.5\" font-weight=\"700\" fill=\"#b45309\">Short &tau;: broadened Drude tail</text>\n              </svg>\n            </div><h3>7.2 Conductivity Mass vs. Direct DFT DOS Effective Mass</h3><p>Directional transport depends on the harmonic average ($m^*_c$), whereas thermal carrier concentration depends on total available states across all valleys ($m^*_{\\mathrm{DOS}}$)—which our <strong>m* &amp; Drude</strong> module extracts directly from cumulative DFT state counts $N_{\\mathrm{cell}}(\\Delta E)$ without parabolic assumptions:</p><div class=\"dft-eq-box\" data-eqnum=\"7.2\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\textbf{2D Slab:}\\;\\frac{m^*_{\\mathrm{DOS}}}{m_0} = \\frac{2\\pi(\\hbar^2/m_0)}{g_{\\mathrm{s}}\\,S_{\\mathrm{cell}}}\\frac{N_{\\mathrm{cell}}(\\Delta E)}{\\Delta E}, \\qquad \\textbf{3D Bulk:}\\;\\frac{m^*_{\\mathrm{DOS}}}{m_0} = \\frac{\\hbar^2}{2m_0\\Delta E}\\left(\\frac{6\\pi^2\\,N_{\\mathrm{cell}}(\\Delta E)}{g_{\\mathrm{s}}\\,\\Omega}\\right)^{2/3}\">\\textbf{2D Slab:}\\;\\frac{m^*_{\\mathrm{DOS}}}{m_0} = \\frac{2\\pi(\\hbar^2/m_0)}{g_{\\mathrm{s}}\\,S_{\\mathrm{cell}}}\\frac{N_{\\mathrm{cell}}(\\Delta E)}{\\Delta E}, \\qquad \\textbf{3D Bulk:}\\;\\frac{m^*_{\\mathrm{DOS}}}{m_0} = \\frac{\\hbar^2}{2m_0\\Delta E}\\left(\\frac{6\\pi^2\\,N_{\\mathrm{cell}}(\\Delta E)}{g_{\\mathrm{s}}\\,\\Omega}\\right)^{2/3}</div><div class=\"dft-eq-num\">(7.2)</div></div></div><div class=\"dft-eq-box\" data-eqnum=\"7.3\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\mu^*_{\\mathrm{ex}} = \\frac{m^*_{\\mathrm{e}}m^*_{\\mathrm{h}}}{m^*_{\\mathrm{e}}+m^*_{\\mathrm{h}}}, \\qquad E_{\\mathrm{b}}^{\\mathrm{3D}} = 13.606\\,\\frac{\\mu^*_{\\mathrm{ex}}}{\\varepsilon_{\\mathrm{r}}^2}\\;\\mathrm{eV}, \\qquad a_{\\mathrm{B}}^* = 0.529\\,\\frac{\\varepsilon_{\\mathrm{r}}}{\\mu^*_{\\mathrm{ex}}}\\;\\text{Å}\">\\mu^*_{\\mathrm{ex}} = \\frac{m^*_{\\mathrm{e}}m^*_{\\mathrm{h}}}{m^*_{\\mathrm{e}}+m^*_{\\mathrm{h}}}, \\qquad E_{\\mathrm{b}}^{\\mathrm{3D}} = 13.606\\,\\frac{\\mu^*_{\\mathrm{ex}}}{\\varepsilon_{\\mathrm{r}}^2}\\;\\mathrm{eV}, \\qquad a_{\\mathrm{B}}^* = 0.529\\,\\frac{\\varepsilon_{\\mathrm{r}}}{\\mu^*_{\\mathrm{ex}}}\\;\\text{Å}</div><div class=\"dft-eq-num\">(7.3)</div></div></div><h3>7.3 Multi-Channel Carrier Mobility &amp; Drude Transport (&tau;, &omega;<sub>p</sub>)</h3><p>Total carrier mobility $\\mu_{\\mathrm{tot}} = e\\tau_{\\mathrm{tot}}/m^*$ combines scattering from longitudinal acoustic phonons (<strong>ADP</strong>: Takagi 2D / Bardeen–Shockley 3D), Fr&ouml;hlich polar optical phonons (<strong>POP</strong>), and ionized impurities (<strong>Brooks–Herring IMP</strong>) via <strong>Matthiessen's rule</strong>:</p><div class=\"dft-eq-box\" data-eqnum=\"7.4\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\frac{1}{\\tau_{\\mathrm{tot}}} = \\frac{1}{\\tau_{\\mathrm{ADP}}} + \\frac{1}{\\tau_{\\mathrm{POP}}} + \\frac{1}{\\tau_{\\mathrm{IMP}}}, \\qquad \\mu_{\\mathrm{ADP,2D}} = \\frac{e\\hbar^3 C_{\\mathrm{2D}}}{k_{\\mathrm{B}}T\\,m^*_\\alpha\\,m^*_{\\mathrm{d}}\\,E_1^2}, \\qquad \\tau_c = \\frac{\\hbar}{\\gamma_{\\mathrm{D},c}}\">\\frac{1}{\\tau_{\\mathrm{tot}}} = \\frac{1}{\\tau_{\\mathrm{ADP}}} + \\frac{1}{\\tau_{\\mathrm{POP}}} + \\frac{1}{\\tau_{\\mathrm{IMP}}}, \\qquad \\mu_{\\mathrm{ADP,2D}} = \\frac{e\\hbar^3 C_{\\mathrm{2D}}}{k_{\\mathrm{B}}T\\,m^*_\\alpha\\,m^*_{\\mathrm{d}}\\,E_1^2}, \\qquad \\tau_c = \\frac{\\hbar}{\\gamma_{\\mathrm{D},c}}</div><div class=\"dft-eq-num\">(7.4)</div></div><div class=\"dft-eq-note\">Doping generates collective free-carrier plasma oscillations at $\\omega_p^2 = n e^2 / (\\varepsilon_0 m^*_{\\mathrm{Drude}})$ with optical tail $\\varepsilon^{\\mathrm{Drude}}(\\omega) = \\varepsilon_\\infty - \\omega_p^2 / [\\omega(\\omega + i\\gamma_D)]$.</div></div><div class=\"dft-callout dft-callout-work\"><div class=\"dft-callout-title\">&#129518; Worked Numerical Example &mdash; Fast Curvature Check & Scattering Rule</div><div class=\"dft-callout-body\"><p>If a 2D conduction band rises $\\Delta E = 0.20\\,\\mathrm{eV}$ at $q = 0.15\\,\\text{Å}^{-1}$ away from $\\mathrm{K}$ ($\\partial^2 E/\\partial k^2 \\approx 2\\Delta E/q^2 = 17.78\\,\\mathrm{eV\\!\\cdot\\!\\text{Å}}^2$), then $m^*_e = 7.62 / 17.78 = \\mathbf{0.429\\,m_0}$. If $\\mu = 450\\,\\mathrm{cm^2\\,V^{-1}\\,s^{-1}}$, its scattering relaxation time is $\\tau = m^*\\mu/e \\approx \\mathbf{110\\,fs}$!</p></div></div><div class=\"dft-callout dft-callout-warn\"><div class=\"dft-callout-title\">&#9888;&#65039; Common Pitfalls &amp; Practical Rules &mdash; Fitting Window & Unit Mistakes in Effective Mass</div><div class=\"dft-callout-body\"><ul><li><strong>Fitting too wide an energy window (&gt; 0.3–0.5 eV):</strong> Away from band edges bands flatten, causing naive parabolic fits to overestimate $m^*$ severely. Use narrow $q$ ranges or enable <strong>Kane Non-Parabolic fitting</strong>!</li><li><strong>Forgetting 2D vs. 3D cell normalization:</strong> Never divide 2D Takagi stiffness $C_{\\mathrm{2D}}$ ($\\mathrm{N/m}$) by vacuum height; keep $C_{\\mathrm{2D}}$ normalized strictly per unit area $S_0$.</li></ul></div></div><div class=\"dft-lab-box\"><div class=\"dft-lab-head\"><div><div class=\"dft-lab-eyebrow\">HANDS-ON PRACTICE ON THIS WEBSITE</div><div class=\"dft-lab-title\">&#129514; Fit Effective Mass, Mobility & Push Drude Terms Straight to Optics</div></div><div class=\"dft-lab-btns\"><button type=\"button\" class=\"btn btn-primary btn-sm\" onclick=\"openCastepToolFromLecture('transport')\">&#128640; Open m* & Drude Tab &rarr;</button></div></div><div class=\"dft-lab-body\"><ol class='dft-steps'><li>Open <strong>Data Analysis &rarr; &#128640; m* &amp; Drude</strong> on a semiconductor calculation (e.g., <code>J1+4</code>).</li><li>Inspect automatic Parabolic and Kane fits on VBM and CBM along symmetry legs, comparing <strong>Band DOS Mass</strong> vs. <strong>Direct DFT DOS Mass</strong>.</li><li>Enable <strong>POP + IMP scattering</strong>, sweep Drude carrier density $n/p$, and click <strong>&#9889; e<sup>&minus;</sup>/h<sup>+</sup> Drude &rarr; Optical</strong> to couple intraband plasma tails right into Optical Spectra!</li></ol></div></div>",
    "references": [
      {
        "authors": "J. Bardeen & W. Shockley",
        "title": "Deformation Potentials and Mobilities in Non-Polar Crystals",
        "venue": "Phys. Rev. 80, 72–80",
        "year": "1950",
        "doi": "10.1103/PhysRev.80.72"
      },
      {
        "authors": "S. Takagi et al.",
        "title": "Universality of Inversion Layer Mobility (2D ADP)",
        "venue": "IEEE Trans. Electron Devices 41, 2357–2362",
        "year": "1994",
        "doi": "10.1109/16.337449"
      },
      {
        "authors": "E. O. Kane",
        "title": "Band Structure of Indium Antimonide (Non-Parabolic Model)",
        "venue": "J. Phys. Chem. Solids 1, 249–261",
        "year": "1957",
        "doi": "10.1016/0022-3697(57)90013-6"
      },
      {
        "authors": "H. Fröhlich",
        "title": "Electrons in Lattice Fields (Polar Optical Coupling)",
        "venue": "Adv. Phys. 3, 325–361",
        "year": "1954",
        "doi": "10.1080/00018735400101213"
      },
      {
        "authors": "G. K. H. Madsen & D. J. Singh",
        "title": "BoltzTraP: Band-Structure Transport Quantities",
        "venue": "Comput. Phys. Commun. 175, 67–71",
        "year": "2006",
        "doi": "10.1016/j.cpc.2006.03.007"
      }
    ],
    "quiz": {
      "title": "Lecture 7 Mastery Check: Effective Mass, Mobility & Drude Transport",
      "durationMinutes": 10,
      "passingPct": 70,
      "questions": [
        {
          "prompt": "How does band dispersion curvature relate to carrier effective mass $m^*$?",
          "options": [
            "Steep, sharply curved bands give small (light) $m^*$; flat localized bands give large (heavy) $m^*$",
            "Flatter bands always yield faster carriers",
            "$m^*$ is strictly equal to $m_0$ everywhere in every crystal",
            "Effective mass is defined solely by atomic nucleus weight"
          ],
          "correctIndex": 0,
          "explanation": "Since $m^* = \\hbar^2 / (\\partial^2 E/\\partial k^2)$, large curvature corresponds to low inertia and high mobility."
        },
        {
          "prompt": "Why is the hole effective mass $m_{\\mathrm{h}}^*$ positive even though $\\partial^2 E / \\partial k^2 < 0$ at the Valence Band Maximum?",
          "options": [
            "Hole inertial mass is defined with a minus sign, $m_{\\mathrm{h}}^* = -\\hbar^2 / (\\partial^2 E_{\\mathrm{VBM}}/\\partial k^2) > 0$",
            "Holes possess negative probability density",
            "DFT adds 100 $m_0$ to valence states automatically",
            "Because VBM is always linear"
          ],
          "correctIndex": 0,
          "explanation": "Removing a negatively charged electron near a downward-curving band edge accelerates oppositely like a positive charge with mass $-\\hbar^2/E'' > 0$."
        },
        {
          "prompt": "When fitting beyond the immediate band tip where bands soften away from $k_0$, which dispersion model captures energy-dependent mass increase?",
          "options": [
            "Kane Non-Parabolic model $\\Delta E(1 + \\alpha_{\\mathrm{K}}\\Delta E) = \\hbar^2 q^2/(2m_0^*)$",
            "Classical Hooke spring model",
            "Purely constant flat energy",
            "Zero-curvature Dirac model only"
          ],
          "correctIndex": 0,
          "explanation": "The non-parabolicity parameter $\\alpha_{\\mathrm{K}} > 0$ describes band flattening at elevated carrier energy/doping."
        },
        {
          "prompt": "How can Data Analysis &rarr; m* & Drude compute $m^*_{\\mathrm{DOS}}$ directly from DFT DOS without assuming single isotropic parabolas?",
          "options": [
            "From the cumulative integrated electron/hole state count $N_{\\mathrm{cell}}(\\Delta E)$ normalized by cell area/volume",
            "By counting core electrons inside <code>.cell</code>",
            "From vacuum plateau height in <code>.cst_esp</code>",
            "By ignoring Brillouin-zone integration"
          ],
          "correctIndex": 0,
          "explanation": "Direct cumulative DOS inversion accounts automatically for multi-valley degeneracy, band anisotropy, and warping."
        },
        {
          "prompt": "According to Matthiessen's rule, how do independent scattering channels (ADP, POP, IMP) combine into total carrier mobility $\\mu_{\\mathrm{tot}}$?",
          "options": [
            "Scattering rates add: $1/\\tau_{\\mathrm{tot}} = 1/\\tau_{\\mathrm{ADP}} + 1/\\tau_{\\mathrm{POP}} + 1/\\tau_{\\mathrm{IMP}}$ ($1/\\mu_{\\mathrm{tot}} = \\sum 1/\\mu_i$)",
            "Mobilities add directly: $\\mu_{\\mathrm{tot}} = \\mu_{\\mathrm{ADP}} + \\mu_{\\mathrm{POP}}$",
            "Only the largest mobility survives",
            "They multiply together"
          ],
          "correctIndex": 0,
          "explanation": "The fastest scattering mechanism (smallest $\\tau_i$) limits total transport because rates $1/\\tau_i$ sum."
        },
        {
          "prompt": "In 2D acoustic deformation potential (Takagi) theory, which crystal elastic quantity governs $\\mu_{\\mathrm{ADP,2D}}$ alongside effective mass and $E_1$?",
          "options": [
            "2D in-plane stiffness $C_{\\mathrm{2D}} = (1/S_0)(\\partial^2 E/\\partial \\varepsilon^2)$ in N/m",
            "Optical reflectivity at 10 eV",
            "Nuclear Ewald sum",
            "Vacuum box height $L_z$"
          ],
          "correctIndex": 0,
          "explanation": "Stiffer lattices resist acoustic strain fluctuations, suppressing phonon scattering and raising $\\mu_{\\mathrm{ADP}}$."
        },
        {
          "prompt": "Why do polar crystals exhibit stronger Fröhlich Polar Optical Phonon (POP) scattering?",
          "options": [
            "The difference $(1/\\varepsilon_\\infty - 1/\\varepsilon_0)$ couples carriers electrostatically to macroscopic dipole fields of LO phonons",
            "Because all optical phonons have zero frequency",
            "Because ionic crystals have no valence bands",
            "Because $E_1 = 0$ always"
          ],
          "correctIndex": 0,
          "explanation": "Dynamic dipolar polarization created by ionic LO vibrations scatters carriers proportionally to Fröhlich $\\alpha_{\\mathrm{F}} \\propto (\\varepsilon_\\infty^{-1} - \\varepsilon_0^{-1})$."
        },
        {
          "prompt": "How does the Drude plasma frequency $\\hbar\\omega_p$ connect to Drude effective mass $m^*_{\\mathrm{Drude}}$ at carrier density $n$?",
          "options": [
            "$m^*_{\\mathrm{Drude}} = n e^2 / (\\varepsilon_0 \\omega_p^2)$",
            "$m^*_{\\mathrm{Drude}} = \\omega_p^2 / (n e^2)$",
            "$m^*_{\\mathrm{Drude}}$ vanishes when $n > 0$",
            "It equals the Tauc optical band gap"
          ],
          "correctIndex": 0,
          "explanation": "Plasma oscillations scale as $\\omega_p^2 = n e^2/(\\varepsilon_0 m^*_{\\mathrm{Drude}})$, measuring carrier inertia integrated over the Fermi surface."
        },
        {
          "prompt": "Which relation links Drude optical damping $\\gamma_{\\mathrm{D}}$ (in eV) directly to carrier relaxation time $\\tau$ (in fs)?",
          "options": [
            "$\\tau = \\hbar / \\gamma_{\\mathrm{D}} \\approx 0.65821\\,\\mathrm{eV\\cdot fs} / \\gamma_{\\mathrm{D}}$",
            "$\\tau = \\gamma_{\\mathrm{D}} \\times 1000$",
            "$\\tau$ is independent of $\\gamma_{\\mathrm{D}}$",
            "$\\tau = E_g / k_B T$"
          ],
          "correctIndex": 0,
          "explanation": "Since $\\hbar = 0.65821\\,\\mathrm{eV\\cdot fs}$, narrower Drude damping widths correspond directly to longer mean relaxation times $\\tau$."
        },
        {
          "prompt": "Inside Data Analysis &rarr; m* & Drude, how do you connect Drude carrier transport directly into optical absorption/reflectivity plots?",
          "options": [
            "Click <code>&#9889; e<sup>&minus;</sup>/h<sup>+</sup> Drude &rarr; Optical</code> to inject computed $\\hbar\\omega_p$ and $\\gamma_{\\mathrm{D}}$ straight into the Optical tab",
            "Delete <code>*.bands</code> and restart Chrome",
            "Run AIMD at 5000 K",
            "Toggle Flip z on Potential"
          ],
          "correctIndex": 0,
          "explanation": "The website couples Drude plasma frequencies and damping rates computed from transport directly into the linear-response dielectric function $\\varepsilon(\\omega)$."
        }
      ]
    }
  },
  {
    "id": "lec8",
    "num": 8,
    "shortTab": "L8: Optics & Piezo",
    "level": "Advanced",
    "levelClass": "adv",
    "readTime": "22 min",
    "toolPane": "optics",
    "toolName": "Optical & Piezo",
    "title": "Lecture 8: Linear-Response Optics, Kramers–Kronig, 2D Dielectric Rescaling & Piezoelectricity",
    "subtitle": "From photon dipole transitions (*.ome_bin) and causal Kramers–Kronig transforms to Tauc optical gaps, removing artificial vacuum dilution in 2D dielectric constants (eps_par, eps_perp), Stark shifts, and DFPT piezo e_ij / d_ij.",
    "keywords": "optical properties dielectric function epsilon1 epsilon2 kramers kronig f-sum rule ome_bin absorption tauc gap 2d slab dielectric rescaling vacuum dilution anisotropy birefringence stark shift piezoelectric tensor dfpt e11 d11 d33",
    "objectives": [
      "Trace the physical origin of epsilon_2(omega) from vertical photon-induced transitions (*.ome_bin) and compute epsilon_1(omega) via Kramers–Kronig.",
      "Extract refractive index n/k, absorption alpha(omega), reflectivity R(omega), EELS L(omega), and Tauc direct/indirect optical gaps.",
      "Remove vacuum dilution in 2D periodic supercells using slab rescaling (eps_parallel^2D, eps_perp^2D) and measure dielectric anisotropy.",
      "Interpret electric-field optical Stark shifts, birefringence Delta_n, and DFPT piezoelectric stress/strain coefficients (e_ij, d_ij) in Post-Data Tab 5."
    ],
    "contentHtml": "<div class=\"dft-callout dft-callout-intuition\"><div class=\"dft-callout-title\">&#129504; Intuitive Picture (Start From Zero) &mdash; Why Vacuum Padding Makes Naive 2D Dielectric Constants Wrong!</div><div class=\"dft-callout-body\"><p>When light strikes a crystal, its oscillating electric field shakes electron clouds across the band gap ($\\varepsilon_2$ = light absorbed) and polarizes dipoles ($\\varepsilon_1$ = light slowing down / refraction). One famous trap in 2D DFT: if you put a $6.5\\,\\text{Å}$ monolayer inside a $25\\,\\text{Å}$ vacuum box, raw DFT averages the slab with empty vacuum ($\\varepsilon=1$)! Our website's <strong>2D Slab $\\varepsilon_r$ rescaling</strong> strips out vacuum dilution mathematically to recover intrinsic monolayer $\\varepsilon_\\parallel^{\\mathrm{2D}}$ and $\\varepsilon_\\perp^{\\mathrm{2D}}$.</p></div></div><h3>8.1 Interband Transitions (<code>*.ome_bin</code>) &amp; Kramers–Kronig Relations</h3><p>Vertical photon transitions ($v\\mathbf{k} \\to c\\mathbf{k}$) weighted by dipole momentum matrix elements $\\langle\\psi_{c\\mathbf{k}}|\\hat{p}_\\alpha|\\psi_{v\\mathbf{k}}\\rangle$ determine $\\varepsilon_2(\\omega)$, and causality generates dispersive $\\varepsilon_1(\\omega)$ via Kramers–Kronig:</p><div class=\"dft-eq-box\" data-eqnum=\"8.1\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\varepsilon_{2,\\alpha\\beta}(\\omega) = \\frac{4\\pi^2 e^2}{\\Omega m_0^2 \\omega^2}\\sum_{v,c,\\mathbf{k}} g_{\\mathrm{s}}w_{\\mathbf{k}}(f_{v\\mathbf{k}}-f_{c\\mathbf{k}})\\langle \\psi_{c\\mathbf{k}}|\\hat{p}_\\alpha|\\psi_{v\\mathbf{k}}\\rangle\\langle \\psi_{v\\mathbf{k}}|\\hat{p}_\\beta|\\psi_{c\\mathbf{k}}\\rangle\\delta(E_{c\\mathbf{k}}-E_{v\\mathbf{k}}-\\hbar\\omega)\">\\varepsilon_{2,\\alpha\\beta}(\\omega) = \\frac{4\\pi^2 e^2}{\\Omega m_0^2 \\omega^2}\\sum_{v,c,\\mathbf{k}} g_{\\mathrm{s}}w_{\\mathbf{k}}(f_{v\\mathbf{k}}-f_{c\\mathbf{k}})\\langle \\psi_{c\\mathbf{k}}|\\hat{p}_\\alpha|\\psi_{v\\mathbf{k}}\\rangle\\langle \\psi_{v\\mathbf{k}}|\\hat{p}_\\beta|\\psi_{c\\mathbf{k}}\\rangle\\delta(E_{c\\mathbf{k}}-E_{v\\mathbf{k}}-\\hbar\\omega)</div><div class=\"dft-eq-num\">(8.1)</div></div></div><div class=\"dft-eq-box\" data-eqnum=\"8.2\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\varepsilon_{1,\\alpha\\beta}(\\omega) = \\delta_{\\alpha\\beta} + \\frac{2}{\\pi}\\,\\mathcal{P}\\!\\int_0^\\infty \\frac{\\omega&#x27;\\,\\varepsilon_{2,\\alpha\\beta}(\\omega&#x27;)}{\\omega&#x27;^2 - \\omega^2}\\,\\mathrm{d}\\omega&#x27;, \\qquad \\varepsilon_1(0) = \\varepsilon_\\infty\">\\varepsilon_{1,\\alpha\\beta}(\\omega) = \\delta_{\\alpha\\beta} + \\frac{2}{\\pi}\\,\\mathcal{P}\\!\\int_0^\\infty \\frac{\\omega'\\,\\varepsilon_{2,\\alpha\\beta}(\\omega')}{\\omega'^2 - \\omega^2}\\,\\mathrm{d}\\omega', \\qquad \\varepsilon_1(0) = \\varepsilon_\\infty</div><div class=\"dft-eq-num\">(8.2)</div></div><div class=\"dft-eq-note\">Apply a <strong>Levine–Allan Scissors operator</strong> $\\Delta_{\\mathrm{sc}}$ when correcting PBE gap underestimation while conserving the optical <i>f</i>-sum rule.</div></div><div class=\"dft-diagram-wrap\">\n              <svg viewBox=\"0 0 860 118\" width=\"100%\" height=\"118\" role=\"img\" aria-label=\"First-Principles Optical Tensor Calculation Pipeline\">\n                <defs><marker id=\"dftArrOpt2\" viewBox=\"0 0 10 10\" refX=\"8\" refY=\"5\" markerWidth=\"6\" markerHeight=\"6\" orient=\"auto-start-reverse\"><path d=\"M 0 1 L 10 5 L 0 9 z\" fill=\"#1d4ed8\"/></marker></defs>\n                <rect x=\"8\" y=\"24\" width=\"150\" height=\"68\" rx=\"8\" fill=\"#fdf3dc\" stroke=\"#b45309\" stroke-width=\"1.6\"/>\n                <text x=\"83\" y=\"47\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" fill=\"#78350f\">1. *.ome_bin + *.bands</text>\n                <text x=\"83\" y=\"64\" text-anchor=\"middle\" font-size=\"9.5\" fill=\"#5c493c\">Dipole Matrix &lang;c|p|v&rang;</text>\n                <text x=\"83\" y=\"80\" text-anchor=\"middle\" font-size=\"9.5\" fill=\"#92400e\">+ Band Eigenvalues</text>\n                <line x1=\"158\" y1=\"58\" x2=\"184\" y2=\"58\" stroke=\"#1d4ed8\" stroke-width=\"1.8\" marker-end=\"url(#dftArrOpt2)\"/>\n                <rect x=\"188\" y=\"24\" width=\"154\" height=\"68\" rx=\"8\" fill=\"#eff6ff\" stroke=\"#1d4ed8\" stroke-width=\"1.6\"/>\n                <text x=\"265\" y=\"47\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" fill=\"#1e3a8a\">2. 3&times;3 Tensor &varepsilon;_2(&omega;)</text>\n                <text x=\"265\" y=\"64\" text-anchor=\"middle\" font-size=\"10\" fill=\"#334155\">Polarized / Unpol / Poly</text>\n                <text x=\"265\" y=\"80\" text-anchor=\"middle\" font-size=\"9.5\" fill=\"#1d4ed8\">+ Smearing &sigma; &amp; Scissors</text>\n                <line x1=\"342\" y1=\"58\" x2=\"368\" y2=\"58\" stroke=\"#1d4ed8\" stroke-width=\"1.8\" marker-end=\"url(#dftArrOpt2)\"/>\n                <rect x=\"372\" y=\"24\" width=\"152\" height=\"68\" rx=\"8\" fill=\"#eff6ff\" stroke=\"#1d4ed8\" stroke-width=\"1.6\"/>\n                <text x=\"448\" y=\"47\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" fill=\"#1e3a8a\">3. Kramers–Kronig</text>\n                <text x=\"448\" y=\"64\" text-anchor=\"middle\" font-size=\"10\" fill=\"#334155\">Causal &varepsilon;_1(&omega;) + Drude</text>\n                <text x=\"448\" y=\"80\" text-anchor=\"middle\" font-size=\"9.5\" fill=\"#1d4ed8\">&amp; f-Sum Check</text>\n                <line x1=\"524\" y1=\"58\" x2=\"550\" y2=\"58\" stroke=\"#1d4ed8\" stroke-width=\"1.8\" marker-end=\"url(#dftArrOpt2)\"/>\n                <rect x=\"554\" y=\"24\" width=\"136\" height=\"68\" rx=\"8\" fill=\"#f5f3ff\" stroke=\"#7c3aed\" stroke-width=\"1.6\"/>\n                <text x=\"622\" y=\"47\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" fill=\"#5b21b6\">4. 2D Rescaling</text>\n                <text x=\"622\" y=\"64\" text-anchor=\"middle\" font-size=\"10\" fill=\"#4c1d95\">Strip Vacuum L_z</text>\n                <text x=\"622\" y=\"80\" text-anchor=\"middle\" font-size=\"10\" fill=\"#4c1d95\">&eps;_par, &eps;_perp, &Delta;n</text>\n                <line x1=\"690\" y1=\"58\" x2=\"716\" y2=\"58\" stroke=\"#1d4ed8\" stroke-width=\"1.8\" marker-end=\"url(#dftArrOpt2)\"/>\n                <rect x=\"720\" y=\"24\" width=\"132\" height=\"68\" rx=\"8\" fill=\"#ecfdf5\" stroke=\"#047857\" stroke-width=\"1.8\"/>\n                <text x=\"786\" y=\"47\" text-anchor=\"middle\" font-size=\"11\" font-weight=\"800\" fill=\"#065f46\">5. Optical / Piezo</text>\n                <text x=\"786\" y=\"64\" text-anchor=\"middle\" font-size=\"10\" fill=\"#047857\">&alpha;, R, L, Tauc E_g</text>\n                <text x=\"786\" y=\"80\" text-anchor=\"middle\" font-size=\"9.5\" fill=\"#065f46\">E-Stark &amp; DFPT d_ij</text>\n              </svg>\n            </div><h3>8.2 Optical Functions &amp; Tauc Optical Band Gap</h3><div class=\"dft-eq-box\" data-eqnum=\"8.3\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"n = \\frac{1}{\\sqrt{2}}\\sqrt{|\\varepsilon|+\\varepsilon_1}, \\quad k = \\frac{1}{\\sqrt{2}}\\sqrt{|\\varepsilon|-\\varepsilon_1}, \\quad \\alpha = \\frac{2\\omega k}{c}, \\quad R = \\frac{(n-1)^2+k^2}{(n+1)^2+k^2}, \\quad (\\alpha\\hbar\\omega)^{1/r} \\propto (\\hbar\\omega - E_{\\mathrm{g}}^{\\mathrm{opt}})\">n = \\frac{1}{\\sqrt{2}}\\sqrt{|\\varepsilon|+\\varepsilon_1}, \\quad k = \\frac{1}{\\sqrt{2}}\\sqrt{|\\varepsilon|-\\varepsilon_1}, \\quad \\alpha = \\frac{2\\omega k}{c}, \\quad R = \\frac{(n-1)^2+k^2}{(n+1)^2+k^2}, \\quad (\\alpha\\hbar\\omega)^{1/r} \\propto (\\hbar\\omega - E_{\\mathrm{g}}^{\\mathrm{opt}})</div><div class=\"dft-eq-num\">(8.3)</div></div><div class=\"dft-eq-note\">Exponent $r = 1/2$ extracts direct allowed Tauc gaps ($(\\alpha\\hbar\\omega)^2$); $r = 2$ extracts indirect allowed onsets ($(\\alpha\\hbar\\omega)^{1/2}$).</div></div><h3>8.3 Exact 2D Dielectric Scaling, Stark Tuning &amp; Piezoelectric Response</h3><p>Treating a 2D sheet of effective thickness $t_{\\mathrm{eff}}$ ($= d_{\\mathrm{outer}} + \\mathrm{vdW}$) inside a supercell height $L_z$ as capacitors in parallel (in-plane $\\mathbf{E} \\parallel xy$) vs. capacitors in series (out-of-plane $\\mathbf{E} \\perp z$) yields exact intrinsic 2D dielectric constants (Laturia <i>et al.</i>, <i>npj 2D Mater. Appl.</i>):</p><div class=\"dft-eq-box\" data-eqnum=\"8.4\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\varepsilon_{\\parallel}^{\\mathrm{2D}} = 1 + \\frac{L_z}{t_{\\mathrm{eff}}}\\left(\\varepsilon_{\\parallel}^{\\mathrm{cell}} - 1\\right), \\qquad \\varepsilon_{\\perp}^{\\mathrm{2D}} = \\left[\\,1 + \\frac{L_z}{t_{\\mathrm{eff}}}\\left(\\frac{1}{\\varepsilon_{\\perp}^{\\mathrm{cell}}} - 1\\right)\\,\\right]^{-1}\">\\varepsilon_{\\parallel}^{\\mathrm{2D}} = 1 + \\frac{L_z}{t_{\\mathrm{eff}}}\\left(\\varepsilon_{\\parallel}^{\\mathrm{cell}} - 1\\right), \\qquad \\varepsilon_{\\perp}^{\\mathrm{2D}} = \\left[\\,1 + \\frac{L_z}{t_{\\mathrm{eff}}}\\left(\\frac{1}{\\varepsilon_{\\perp}^{\\mathrm{cell}}} - 1\\right)\\,\\right]^{-1}</div><div class=\"dft-eq-num\">(8.4)</div></div></div><p>Applying a perpendicular electric field tunes $E_{\\mathrm{g}}^{\\mathrm{opt}}$ via the <strong>quantum-confined Stark effect</strong> and alters birefringence $\\Delta n = |n_\\parallel - n_\\perp|$. Meanwhile, in non-centrosymmetric crystals, strain modifies polarization linearly via the DFPT <strong>piezoelectric stress ($e_{ij}$) and strain ($d_{ij}$) tensors</strong>:</p><div class=\"dft-eq-box\" data-eqnum=\"8.5\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"e_{ijk} = \\frac{\\partial P_i}{\\partial \\varepsilon_{jk}}, \\qquad d_{ijk} = \\sum_{l} e_{ijl}\\,(C^{-1})_{lk}, \\qquad e_{31}^{\\mathrm{2D}} = e_{31}^{\\mathrm{cell}} \\cdot L_z\\;(\\mathrm{pC/m})\">e_{ijk} = \\frac{\\partial P_i}{\\partial \\varepsilon_{jk}}, \\qquad d_{ijk} = \\sum_{l} e_{ijl}\\,(C^{-1})_{lk}, \\qquad e_{31}^{\\mathrm{2D}} = e_{31}^{\\mathrm{cell}} \\cdot L_z\\;(\\mathrm{pC/m})</div><div class=\"dft-eq-num\">(8.5)</div></div></div><div class=\"dft-callout dft-callout-work\"><div class=\"dft-callout-title\">&#129518; Worked Numerical Example &mdash; Stripping Vacuum Dilution From a 2D Slab Dielectric Value</div><div class=\"dft-callout-body\"><p>If CASTEP prints $\\varepsilon_\\parallel^{\\mathrm{cell}} = 4.46$ in a box of height $L_z = 25.15\\,\\text{Å}$ housing an $\\mathrm{MoSi_2N_2P_2}$ slab of thickness $t_{\\mathrm{eff}} = 11.33\\,\\text{Å}$: $\\varepsilon_\\parallel^{\\mathrm{2D}} = 1 + (25.15/11.33)(4.46 - 1) = \\mathbf{8.68}$, revealing true dielectric strength nearly double the diluted raw box output!</p></div></div><div class=\"dft-callout dft-callout-warn\"><div class=\"dft-callout-title\">&#9888;&#65039; Common Pitfalls &amp; Practical Rules &mdash; Optics & Dielectric Consistency Traps</div><div class=\"dft-callout-body\"><ul><li><strong>Compare Tab Optical vs. Post-Data Optics fairly:</strong> Both share identical CASTEP Kramers–Kronig &amp; Tauc algorithms—keep smearing ($\\sigma$), scissors ($\\Delta$), and slab thickness $t_{\\mathrm{eff}}$ consistent across E-field sweep folders!</li><li><strong>Metallic E-field collapse:</strong> Near insulator-to-metal transition fields ($E_g \\to 0$), Tauc onsets drop sharply toward $0$ and static $\\varepsilon_\\infty$ spikes due to shrinking denominators in Eq. (8.1).</li></ul></div></div><div class=\"dft-lab-box\"><div class=\"dft-lab-head\"><div><div class=\"dft-lab-eyebrow\">HANDS-ON PRACTICE ON THIS WEBSITE</div><div class=\"dft-lab-title\">&#129514; Inspect Full Dielectric Spectra & E-Field Optical/Piezo Sweeps</div></div><div class=\"dft-lab-btns\"><button type=\"button\" class=\"btn btn-primary btn-sm\" onclick=\"openCastepToolFromLecture('optics')\">&#128640; Open Optical Tab &rarr;</button><button type='button' class='btn btn-outline btn-sm' onclick=\"openCastepToolFromLecture('post-data:optics')\">&#127752; Open Post-Data Optics &amp; Piezo</button></div></div><div class=\"dft-lab-body\"><ol class='dft-steps'><li>In <strong>Data Analysis &rarr; &#127752; Optical</strong>, load <code>*_Optics.ome_bin</code> + <code>.bands</code> to compare Polarized <code>[100]</code> vs <code>[001]</code>, tune smearing &amp; Scissors, and run live Tauc fitting.</li><li>Switch to <strong>Field &amp; Param Post-Processing &rarr; &#127752; 5. Optics &amp; &varepsilon;<sub>r</sub></strong> (click &#10024; <strong>MoSSe Demo</strong> or load multi-field CASTEP Optical + DFPT Piezo folders) to plot <strong>2D Slab $\\varepsilon_\\parallel / \\varepsilon_\\perp$</strong>, dielectric anisotropy $\\Delta\\varepsilon$, optical gap Stark shifts, birefringence $\\Delta n$, and piezoelectric $d_{11} / d_{33}^{\\mathrm{eff}}$!</li></ol></div></div>",
    "references": [
      {
        "authors": "H. Ehrenreich & M. H. Cohen",
        "title": "Self-Consistent Field Approach to the Many-Electron Problem",
        "venue": "Phys. Rev. 115, 786–790",
        "year": "1959",
        "doi": "10.1103/PhysRev.115.786"
      },
      {
        "authors": "M. Gajdoš et al.",
        "title": "Linear Optical Properties in the PAW Methodology",
        "venue": "Phys. Rev. B 73, 045112",
        "year": "2006",
        "doi": "10.1103/PhysRevB.73.045112"
      },
      {
        "authors": "A. Laturia, M. L. Van de Put & W. G. Vandenberghe",
        "title": "Dielectric Properties of Hexagonal BN and Transition Metal Dichalcogenides: From Monolayer to Bulk",
        "venue": "npj 2D Mater. Appl. 2, 6",
        "year": "2018",
        "doi": "10.1038/s41699-018-0050-x"
      },
      {
        "authors": "Z. H. Levine & D. C. Allan",
        "title": "Linear Optical Response in Silicon and Germanium Including Self-Energy Effects",
        "venue": "Phys. Rev. Lett. 63, 1719–1722",
        "year": "1989",
        "doi": "10.1103/PhysRevLett.63.1719"
      },
      {
        "authors": "M. N. Blonsky, H. L. Zhuang, A. K. Singh & R. G. Hennig",
        "title": "Ab Initio Prediction of Piezoelectricity in Two-Dimensional Materials",
        "venue": "ACS Nano 9, 9885–9891",
        "year": "2015",
        "doi": "10.1021/acsnano.5b03394"
      }
    ],
    "quiz": {
      "title": "Lecture 8 Mastery Check: Optics, 2D Dielectrics & Piezoelectricity",
      "durationMinutes": 10,
      "passingPct": 70,
      "questions": [
        {
          "prompt": "What fundamental binary CASTEP file stores interband dipole momentum matrix elements $\\langle\\psi_{c\\mathbf{k}}|\\hat{p}_\\alpha|\\psi_{v\\mathbf{k}}\\rangle$ for $\\varepsilon_2(\\omega)$?",
          "options": [
            "<code>*.ome_bin</code>",
            "<code>*.cst_esp</code>",
            "<code>*.phonon</code>",
            "<code>*.chdiff</code>"
          ],
          "correctIndex": 0,
          "explanation": "The optical matrix elements generated during a CASTEP optics run are written into binary <code>*.ome_bin</code> files."
        },
        {
          "prompt": "How does the real dispersive dielectric function $\\varepsilon_1(\\omega)$ relate to the absorptive imaginary spectrum $\\varepsilon_2(\\omega)$?",
          "options": [
            "Via the causal Kramers–Kronig Cauchy principal-value transform",
            "By multiplying $\\varepsilon_2(\\omega)$ by $-1$",
            "Via Fourier transform of atomic masses",
            "$\\varepsilon_1(\\omega)$ is identically zero everywhere"
          ],
          "correctIndex": 0,
          "explanation": "Electromagnetic causality enforces the Kramers–Kronig integral tying real and imaginary dielectric components strictly together."
        },
        {
          "prompt": "Which derived optical quantity peaks sharply at collective plasmon resonance frequencies ($\\varepsilon_1 \\approx 0$)?",
          "options": [
            "Electron Energy Loss Spectrum $L(\\omega) = \\mathrm{Im}(-1/\\varepsilon) = \\varepsilon_2 / (\\varepsilon_1^2 + \\varepsilon_2^2)$",
            "Total DFT Hartree repulsion",
            "Piezoelectric strain $d_{31}$",
            "Static crystal symmetry number"
          ],
          "correctIndex": 0,
          "explanation": "Zeros of $\\varepsilon_1(\\omega)$ where $\\varepsilon_2$ is moderate drive strong resonance peaks in $L(\\omega)$ marking bulk/surface plasmons."
        },
        {
          "prompt": "When plotting a Tauc fit $(\\alpha\\hbar\\omega)^{1/r}$ to extract a <strong>direct allowed</strong> optical band gap $E_{\\mathrm{g}}^{\\mathrm{opt}}$, which exponent $r$ applies?",
          "options": [
            "$r = 1/2$, meaning plotting $(\\alpha\\hbar\\omega)^2$ vs $\\hbar\\omega$",
            "$r = 2$, meaning plotting $(\\alpha\\hbar\\omega)^{1/2}$",
            "$r = 5$",
            "$r = -1$"
          ],
          "correctIndex": 0,
          "explanation": "Direct allowed transitions follow $(\\alpha\\hbar\\omega)^2 \\propto (\\hbar\\omega - E_{\\mathrm{g}}^{\\mathrm{opt}})$, whereas indirect allowed transitions plot $(\\alpha\\hbar\\omega)^{1/2}$."
        },
        {
          "prompt": "Why must raw CASTEP dielectric constants $\\varepsilon^{\\mathrm{cell}}$ of a 2D slab inside a tall vacuum box be rescaled using $L_z / t_{\\mathrm{eff}}$?",
          "options": [
            "Raw supercell values dilute the slab's high polarizability with surrounding empty vacuum ($\\varepsilon=1$)",
            "Vacuum atoms carry negative dielectric constants",
            "Rescaling removes spin degeneracy",
            "CASTEP reports dielectric constant in Kelvin"
          ],
          "correctIndex": 0,
          "explanation": "Adding vacuum artificially shrinks $\\varepsilon_{\\parallel}^{\\mathrm{cell}}$ toward 1; parallel/series capacitor rescaling restores the intrinsic 2D sheet response."
        },
        {
          "prompt": "Under 2D slab rescaling, why are $\\varepsilon_{\\parallel}^{\\mathrm{2D}}$ (in-plane) and $\\varepsilon_{\\perp}^{\\mathrm{2D}}$ (out-of-plane) converted via different formulas?",
          "options": [
            "In-plane electric fields experience slab + vacuum as capacitors in <strong>parallel</strong>, whereas out-of-plane fields cross them in <strong>series</strong>",
            "Out-of-plane light has negative frequency",
            "In-plane waves violate Bloch's theorem",
            "Atoms vanish along $c$"
          ],
          "correctIndex": 0,
          "explanation": "Maxwell boundary conditions preserve tangential $E_\\parallel$ (additive $\\varepsilon$) vs normal $D_\\perp$ (additive $1/\\varepsilon$) across vacuum-slab interfaces."
        },
        {
          "prompt": "What happens physically when an increasing perpendicular electric field closes a semiconductor band gap via the Stark effect?",
          "options": [
            "Static electronic $\\varepsilon_1(0)$ surges steeply because smaller transition denominators enhance interband polarizability",
            "Refractive index drops strictly to zero",
            "Dielectric anisotropy vanishes permanently",
            "Atomic cores double in number"
          ],
          "correctIndex": 0,
          "explanation": "Small band denominators boost dipole polarizability before transitioning into free-carrier metallic screening."
        },
        {
          "prompt": "What symmetry condition is strictly required for a crystal to exhibit non-zero piezoelectricity ($e_{ijk} \\neq 0$)?",
          "options": [
            "Broken inversion symmetry (Non-Centrosymmetric point group)",
            "Zero electron density",
            "Cubic centrosymmetric space group $Pm\\bar{3}m$",
            "Infinite band gap"
          ],
          "correctIndex": 0,
          "explanation": "Piezoelectric tensors are rank-3 polar tensors that vanish identically under spatial inversion $\\mathbf{r} \\to -\\mathbf{r}$."
        },
        {
          "prompt": "How does the piezoelectric strain tensor $d_{ijk}$ (pC/N or pm/V) relate to DFPT piezoelectric stress $e_{ijl}$ and elastic stiffness $C_{lk}$?",
          "options": [
            "$d_{ijk} = \\sum_l e_{ijl} (C^{-1})_{lk}$",
            "$d = e \\cdot C^2$",
            "$d$ is always equal to the band gap in eV",
            "$d = 1 / \\varepsilon_2(0)$"
          ],
          "correctIndex": 0,
          "explanation": "Strain response $d = \\partial P/\\partial\\sigma$ equals stress response $e = \\partial P/\\partial\\varepsilon$ multiplied by elastic compliance matrix $C^{-1}$."
        },
        {
          "prompt": "Where on the website can you analyze multi-field optical spectra together with 2D dielectric anisotropy $\\Delta\\varepsilon$, birefringence $\\Delta n$, and DFPT piezoelectric coupling?",
          "options": [
            "Field & Param Post-Processing &rarr; 5. Optics & εr",
            "Dashboard &rarr; Welcome Banner",
            "Research &rarr; Journal & Plagiarism",
            "Updates &rarr; Calendar"
          ],
          "correctIndex": 0,
          "explanation": "Post-Data Tab 5 implements the unified KK/Tauc optical engine alongside 2D dielectric rescaling, Stark shifts, birefringence, and piezoelectric DFPT parsing."
        }
      ]
    }
  },
  {
    "id": "lec9",
    "num": 9,
    "shortTab": "L9: Δρ, ELF & Charges",
    "level": "Interm. → Adv.",
    "levelClass": "adv",
    "readTime": "18 min",
    "toolPane": "chdiff",
    "toolName": "Charge Diff (Δρ)",
    "title": "Lecture 9: Charge Density Difference (Δρ), Planar Transfer ΔQ(z), ELF & Charge Partitioning",
    "subtitle": "Visualizing exactly where electrons accumulate or deplete during chemical bonding and heterostructure stacking, computing integrated charge transfer ΔQ(z), ELF topology, and Mulliken vs. Hirshfeld vs. Bader QTAIM.",
    "keywords": "charge density difference chdiff charg_frm deformation density planar average integrated charge transfer deltaQ elf electron localization function bader qtaim hirshfeld mulliken born effective charge isosurface",
    "objectives": [
      "Visualize intuitively why subtracting neutral atomic densities exposes hidden covalent bond lobes and interfacial charge transfers.",
      "Distinguish Deformation Density (*.chdiff) from Interfacial Differential Density (rho_AB - rho_A - rho_B) on matched FFT grids.",
      "Integrate 3D Delta_rho(x,y,z) into 1D planar Delta_rho(z) and cumulative electron transfer Delta_Q(z).",
      "Interpret Electron Localization Function (ELF in [0,1]) and contrast Mulliken, Hirshfeld, Bader (QTAIM), and Born Z* charges."
    ],
    "contentHtml": "<div class=\"dft-callout dft-callout-intuition\"><div class=\"dft-callout-title\">&#129504; Intuitive Picture (Start From Zero) &mdash; How Do We 'See' Electrons Moving During Chemical Bonding?</div><div class=\"dft-callout-body\"><p>Total electron density $\\rho(\\mathbf{r})$ looks almost like round atomic spheres because tight core/valence shells dwarf tiny chemical shifts! To expose where charge actually moves when atoms form bonds or when a molecule adsorbs onto a 2D sheet, we subtract unbonded reference spheres from the bonded total density—leaving bright <strong>positive accumulation clouds ($+\\Delta\\rho$, yellow)</strong> and <strong>negative depletion clouds ($-\\Delta\\rho$, cyan)</strong> right along the bonds and interfaces!</p></div></div><h3>9.1 Deformation Density (<code>*.chdiff</code>) vs. Interfacial Differential Density</h3><p>DFT defines two clean charge-redistribution observables rendered simultaneously as 3D isosurfaces and 2D contours in <strong>&#128267; Charge Diff</strong>:</p><div class=\"dft-eq-box\" data-eqnum=\"9.1\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\Delta\\rho_{\\mathrm{def}}(\\mathbf{r}) = \\rho_{\\mathrm{SCF}}(\\mathbf{r}) - \\sum_I \\rho_I^{\\mathrm{free\\ atom}}(\\mathbf{r}), \\qquad \\Delta\\rho_{\\mathrm{ads}}(\\mathbf{r}) = \\rho_{\\mathrm{AB}}(\\mathbf{r}) - \\rho_{\\mathrm{A}}(\\mathbf{r}) - \\rho_{\\mathrm{B}}(\\mathbf{r})\">\\Delta\\rho_{\\mathrm{def}}(\\mathbf{r}) = \\rho_{\\mathrm{SCF}}(\\mathbf{r}) - \\sum_I \\rho_I^{\\mathrm{free\\ atom}}(\\mathbf{r}), \\qquad \\Delta\\rho_{\\mathrm{ads}}(\\mathbf{r}) = \\rho_{\\mathrm{AB}}(\\mathbf{r}) - \\rho_{\\mathrm{A}}(\\mathbf{r}) - \\rho_{\\mathrm{B}}(\\mathbf{r})</div><div class=\"dft-eq-num\">(9.1)</div></div><div class=\"dft-eq-note\">For $\\Delta\\rho_{\\mathrm{ads}}$ (<code>AB - A - B</code>), components $A$ (substrate/layer 1) and $B$ (adsorbate/layer 2) <strong>must</strong> use identical supercell dimensions, fixed coordinates, and identical FFT grids so grid noise subtracts out.</div></div><h3>9.2 1D Planar Average $\\Delta\\rho(z)$ &amp; Cumulative Charge Transfer $\\Delta Q(z)$</h3><p>Integrating 3D $\\Delta\\rho(x,y,z)$ over the in-plane unit cell area $S_{ab}$ collapses complex 3D clouds into a crisp 1D curve showing net electron buildup vs. loss at every height $z$, and integrating along $z$ reveals net electrons transferred across an interface:</p><div class=\"dft-eq-box\" data-eqnum=\"9.2\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\Delta\\rho_{\\mathrm{1D}}(z) = \\iint_{S_{ab}}\\Delta\\rho(x,y,z)\\,\\mathrm{d}x\\,\\mathrm{d}y, \\qquad \\Delta Q(z) = \\int_0^z \\Delta\\rho_{\\mathrm{1D}}(z&#x27;)\\,\\mathrm{d}z&#x27;\">\\Delta\\rho_{\\mathrm{1D}}(z) = \\iint_{S_{ab}}\\Delta\\rho(x,y,z)\\,\\mathrm{d}x\\,\\mathrm{d}y, \\qquad \\Delta Q(z) = \\int_0^z \\Delta\\rho_{\\mathrm{1D}}(z')\\,\\mathrm{d}z'</div><div class=\"dft-eq-num\">(9.2)</div></div><div class=\"dft-eq-note\">Total cell charge conservation enforces $\\Delta Q(c) = 0$. The value $\\max|\\Delta Q(z_{\\mathrm{int}})|$ at the zero-crossing plane between donor and acceptor layers gives exact transferred electrons $\\Delta q$.</div></div><h3>9.3 Electron Localization Function (ELF) &amp; Four Atomic Charge Schemes</h3><p>Becke and Edgecombe's dimensionless <strong>ELF $\\in [0,1]$</strong> measures Pauli-exclusion localization directly without external references (<strong>ELF $\\approx 1.0$</strong>: covalent shared pairs or lone pairs; <strong>ELF $\\approx 0.5$</strong>: metallic electron gas; <strong>ELF $\\to 0$</strong>: ionic closed shells). Because an 'atom' in a solid has no unique boundary, four complementary schemes exist:</p><div class=\"dft-table-wrap\"><table class=\"dft-table\"><thead><tr><th>Partitioning Method</th><th>Physical Definition</th><th>Strengths &amp; Typical Behavior</th></tr></thead><tbody><tr><td><strong>Mulliken (LCAO)</strong></td><td>Projects Bloch states onto atom-centered orbitals; splits overlap 50/50</td><td>Computes <strong>Bond Overlap Population</strong> $P_{IJ}$ and orbital $s/p/d$ fractions</td></tr><tr><td><strong>Hirshfeld</strong></td><td>Stockholder weights $w_I = \\rho_I^{\\mathrm{free}} / \\sum_J \\rho_J^{\\mathrm{free}}$</td><td>Grid-clean &amp; smooth; magnitudes typically small ($\\sim 0.3\\times$ formal oxidation)</td></tr><tr><td><strong>Bader (QTAIM)</strong></td><td>Topological zero-flux basins $\\nabla\\rho(\\mathbf{r}) \\cdot \\mathbf{n} = 0$</td><td>Basis-independent; standard for catalysis &amp; ionic charge transfer (include core+valence)</td></tr><tr><td><strong>Born Effective Charge $Z^*$</strong></td><td>Dynamic polarization derivative $Z^*_{\\alpha\\beta} = \\Omega\\,\\partial P_\\alpha/\\partial u_\\beta$</td><td>DFPT dynamical charge—can exceed nominal ionic valence (ferroelectrics, LO–TO)</td></tr></tbody></table></div><div class=\"dft-eq-box\" data-eqnum=\"9.3\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\mathrm{ELF}(\\mathbf{r}) = \\frac{1}{1 + \\left[D(\\mathbf{r})/D_{\\mathrm{h}}(\\mathbf{r})\\right]^2}, \\qquad D(\\mathbf{r}) = \\frac{1}{2}\\sum_i |\\nabla\\phi_i|^2 - \\frac{1}{8}\\frac{|\\nabla n|^2}{n}\">\\mathrm{ELF}(\\mathbf{r}) = \\frac{1}{1 + \\left[D(\\mathbf{r})/D_{\\mathrm{h}}(\\mathbf{r})\\right]^2}, \\qquad D(\\mathbf{r}) = \\frac{1}{2}\\sum_i |\\nabla\\phi_i|^2 - \\frac{1}{8}\\frac{|\\nabla n|^2}{n}</div><div class=\"dft-eq-num\">(9.3)</div></div></div><div class=\"dft-callout dft-callout-work\"><div class=\"dft-callout-title\">&#129518; Worked Numerical Example &mdash; Quantifying Heterostructure Electron Transfer via ΔQ(z)</div><div class=\"dft-callout-body\"><p>When a donor bilayer transfers charge into an acceptor monolayer across a van der Waals gap centered at $z_{\\mathrm{int}} = 14.2\\,\\text{Å}$, planar $\\Delta\\rho_{\\mathrm{1D}}(z)$ flips sign from negative ($&lt; 14.2\\,\\text{Å}$, electron loss) to positive ($&gt; 14.2\\,\\text{Å}$, accumulation). Evaluating $\\Delta Q(14.2\\,\\text{Å}) = -0.042\\,e$ immediately reports $0.042$ electrons transferred per unit cell!</p></div></div><div class=\"dft-callout dft-callout-warn\"><div class=\"dft-callout-title\">&#9888;&#65039; Common Pitfalls &amp; Practical Rules &mdash; Differential CDD & Bader Mistakes</div><div class=\"dft-callout-body\"><ul><li><strong>Mismatched FFT grids in <code>AB - A - B</code>:</strong> Even a $0.01\\,\\text{Å}$ box difference or different $E_{\\mathrm{cut}}$ corrupts subtraction with severe grid ripples. Run <code>AB</code>, <code>A</code>, and <code>B</code> with identical <code>.cell</code>, atomic coordinates, and cutoff!</li><li><strong>Valence-only Bader density:</strong> Never compute QTAIM Bader basins on pseudopotential valence charge alone—core maxima are missing inside $r_c$, placing zero-flux surfaces wrongly. Include reconstructed all-electron core + valence density!</li></ul></div></div><div class=\"dft-lab-box\"><div class=\"dft-lab-head\"><div><div class=\"dft-lab-eyebrow\">HANDS-ON PRACTICE ON THIS WEBSITE</div><div class=\"dft-lab-title\">&#129514; Render 3D Isosurface Clouds, 2D Contours & 1D ΔQ(z) Profiles</div></div><div class=\"dft-lab-btns\"><button type=\"button\" class=\"btn btn-primary btn-sm\" onclick=\"openCastepToolFromLecture('chdiff')\">&#128640; Open Charge Diff Tab &rarr;</button></div></div><div class=\"dft-lab-body\"><ol class='dft-steps'><li>Open <strong>Data Analysis &rarr; &#128267; Charge Diff</strong> to inspect <code>*.chdiff</code> (or choose <code>Differential *.charg_frm (AB - A - B)</code> to subtract 3 fragment grids!).</li><li>Sweep 2D contour slices along <code>(100)</code>, <code>(010)</code>, <code>(001)</code>, tune <strong>Iso (e/&Aring;<sup>3</sup>)</strong>, and read quantitative <code>Max |&Delta;Q(z)|</code> from the 1D Charge Transfer panel.</li><li>Toggle <strong>&#129521; 3D Overlay</strong> to inspect high-resolution smoothed yellow/cyan 3D isosurfaces wrapped directly around the crystal bonds!</li></ol></div></div>",
    "references": [
      {
        "authors": "A. D. Becke & K. E. Edgecombe",
        "title": "A Simple Measure of Electron Localization in Atomic and Molecular Systems (ELF)",
        "venue": "J. Chem. Phys. 92, 5397–5403",
        "year": "1990",
        "doi": "10.1063/1.458517"
      },
      {
        "authors": "B. Silvi & A. Savin",
        "title": "Classification of Chemical Bonds Based on Topological Analysis of ELF",
        "venue": "Nature 371, 683–686",
        "year": "1994",
        "doi": "10.1038/371683a0"
      },
      {
        "authors": "R. F. W. Bader",
        "title": "A Quantum Theory of Molecular Structure and Its Applications (QTAIM)",
        "venue": "Chem. Rev. 91, 893–928",
        "year": "1991",
        "doi": "10.1021/cr00005a013"
      },
      {
        "authors": "G. Henkelman, A. Arnaldsson & H. Jónsson",
        "title": "A Fast and Robust Algorithm for Bader Decomposition",
        "venue": "Comput. Mater. Sci. 36, 354–360",
        "year": "2006",
        "doi": "10.1016/j.commatsci.2005.04.010"
      }
    ],
    "quiz": {
      "title": "Lecture 9 Mastery Check: Charge Density Difference, ELF & Charges",
      "durationMinutes": 10,
      "passingPct": 70,
      "questions": [
        {
          "prompt": "What is the crucial prerequisite when calculating interfacial differential density $\\Delta\\rho = \\rho_{\\mathrm{AB}} - \\rho_{\\mathrm{A}} - \\rho_{\\mathrm{B}}$?",
          "options": [
            "Fragments A, B, and combined AB must use identical supercell lattice, fixed coordinates, cutoff $E_{\\mathrm{cut}}$, and FFT grid dimensions",
            "Fragments A and B must relax freely into different box sizes",
            "Only fragment A needs spin polarization",
            "$\\rho_{\\mathrm{A}}$ and $\\rho_{\\mathrm{B}}$ must be multiplied by nuclear masses"
          ],
          "correctIndex": 0,
          "explanation": "Grid-point subtraction requires identical spatial meshes and atomic geometry so numerical core spikes cancel cleanly."
        },
        {
          "prompt": "What physical color convention is standard in 3D Charge Density Difference isosurfaces in Data Analysis &rarr; Charge Diff?",
          "options": [
            "Positive $+\\Delta\\rho$ (yellow) = electron accumulation; Negative $-\\Delta\\rho$ (cyan) = electron depletion",
            "Positive $+\\Delta\\rho$ = temperature increase in Kelvin",
            "Negative $-\\Delta\\rho$ = phonon absorption",
            "Colors indicate only element atomic number"
          ],
          "correctIndex": 0,
          "explanation": "Yellow lobes show regions where electron density increases after interaction; cyan lobes highlight charge-depleted zones."
        },
        {
          "prompt": "By charge conservation over a periodic unit cell height $c$, what must the full-cell integral $\\Delta Q(c) = \\int_0^c \\Delta\\rho_{\\mathrm{1D}}(z)\\,\\mathrm{d}z$ equal for neutral charge difference?",
          "options": [
            "Zero ($\\Delta Q(c) = 0$)",
            "$+100\\,e$",
            "$E_{\\mathrm{F}}$ in eV",
            "Half the plane-wave cutoff"
          ],
          "correctIndex": 0,
          "explanation": "Electrons are merely redistributed within the neutral system—neither created nor destroyed—so total integrated density change vanishes."
        },
        {
          "prompt": "In Electron Localization Function (ELF $\\in [0, 1]$) plots, what does a bright value near $\\mathrm{ELF} \\approx 0.9\\text{–}1.0$ pinpoint?",
          "options": [
            "Strongly localized electron pairs such as covalent shared bonds or non-bonding lone pairs",
            "Pure vacuum empty space",
            "Ideal free-electron metallic sea ($\\mathrm{ELF} = 0.5$)",
            "High-temperature melting transition"
          ],
          "correctIndex": 0,
          "explanation": "Small Pauli kinetic excess $D(\\mathbf{r})$ occurs where paired same-spin/opposite-spin localized electrons reside, driving ELF toward 1."
        },
        {
          "prompt": "How does Bader (QTAIM) atomic charge analysis partition 3D space between neighboring atoms?",
          "options": [
            "Along zero-flux topological surfaces where $\\nabla\\rho(\\mathbf{r}) \\cdot \\mathbf{n} = 0$",
            "By uniform equal spheres of radius 1.0 Å for every element",
            "By dividing FFT overlap linearly 50/50 in momentum space",
            "Using optical matrix elements <code>*.ome_bin</code>"
          ],
          "correctIndex": 0,
          "explanation": "Zero-flux gradient surfaces enclose natural quantum atomic basins independent of arbitrary orbital basis sets."
        },
        {
          "prompt": "Why must Bader charge decomposition use all-electron (core + valence) density rather than smooth pseudopotential valence density alone?",
          "options": [
            "Missing nuclear core peaks inside $r_c$ distort gradient trajectories and shift zero-flux atomic basins inaccurately",
            "Core shells dominate thermal conductivity",
            "Valence density has imaginary values",
            "Bader code only parses <code>.castep_bin</code> files"
          ],
          "correctIndex": 0,
          "explanation": "Reconstructed core charge density anchors topological attractors strictly onto nuclear cusps."
        },
        {
          "prompt": "Unlike static Hirshfeld or Bader charges, what does the DFPT Born effective charge tensor $Z^*_{\\alpha\\beta}$ measure?",
          "options": [
            "Dynamic macroscopic polarization change induced per unit atomic sublattice displacement ($\\Omega\\,\\partial P_\\alpha / \\partial u_\\beta$)",
            "Exact number of core neutrons",
            "Equilibrium covalent bond length",
            "Vacuum box length"
          ],
          "correctIndex": 0,
          "explanation": "Because displacing an ion induces dynamical electronic charge redistribution (orbital rehybridization), $Z^*$ can be anomalously larger than nominal formal valence in ferroelectrics."
        },
        {
          "prompt": "Which information can Mulliken population analysis provide that density-only Hirshfeld or Bader schemes cannot?",
          "options": [
            "Orbital-resolved $s, p, d$ electron counts and Bond Overlap Population ($P_{IJ}$) indicating covalent vs. antibonding bond character",
            "Exact non-collinear Berry curvature",
            "Thermal expansion coefficients",
            "Finite-temperature melting points"
          ],
          "correctIndex": 0,
          "explanation": "Projecting wavefunctions onto local atomic orbitals yields both density matrices and pairwise bond overlap indices $P_{IJ}$."
        },
        {
          "prompt": "Where along $z$ should you read quantitative net interfacial electrons transferred ($\\Delta q$) from the cumulative curve $\\Delta Q(z)$?",
          "options": [
            "At the local extremum of $\\Delta Q(z)$ coinciding with the interfacial zero-crossing of planar $\\Delta\\rho_{\\mathrm{1D}}(z)$",
            "Strictly at $z = c$ where $\\Delta Q(c) = 0$",
            "At the left vacuum edge $z = 0$",
            "From the band gap value in <code>.bands</code>"
          ],
          "correctIndex": 0,
          "explanation": "The cumulative integral peaks right where excess donor depletion switches to acceptor accumulation across the interface plane."
        },
        {
          "prompt": "Inside Data Analysis &rarr; Charge Diff, which tool allows inspecting 2D heatmaps slicing right through specific atomic planes?",
          "options": [
            "2D Contour Slice controls selecting <code>(100)</code>, <code>(010)</code>, or <code>(001)</code> planes and slice position slider <code>Pos</code>",
            "Drude plasma frequency dropdown",
            "NEB double-well plotter",
            "AIMD velocity thermostat"
          ],
          "correctIndex": 0,
          "explanation": "Users can cut real-time 2D volumetric cross-sections through bonds at any fractional slice along crystal axes simultaneously with 3D isosurfaces."
        }
      ]
    }
  },
  {
    "id": "lec10",
    "num": 10,
    "shortTab": "L10: Potential & FE",
    "level": "Advanced",
    "levelClass": "adv",
    "readTime": "24 min",
    "toolPane": "potential",
    "toolName": "Potential & Polar/FE",
    "title": "Lecture 10: Electrostatic Potential V(z), Work Function, Dipole Correction & Ferroelectric Switching",
    "subtitle": "From planar-averaged potential profiles (*.cst_esp), work function & Helmholtz dipoles to Neugebauer–Scheffler dipole correction, high-field anti-ringing rectification, Berry polarization, and Landau double-well FE barriers.",
    "keywords": "electrostatic potential cst_esp work function vacuum level dipole correction helmholtz built-in field anti-ringing slope sawtooth berry phase polarization modern theory centrosymmetric polar ferroelectric switching double well landau nebs",
    "objectives": [
      "Extract left/right work functions Phi = V_vac - E_F, surface potential step Delta_Phi, and built-in electric field E_in from V(z).",
      "Explain why asymmetric polar or biased slabs create artificial vacuum slopes & sawtooth ringing, and how Dipole Correction + Anti-Ringing (Vac Fix) resolve them cleanly.",
      "Distinguish Centrosymmetric vs. Polar point groups, spontaneous polarization P_s (ionic vs. electronic), and the Berry-phase polarization quantum Q.",
      "Model Ferroelectric switching double-well energy E(P), coercive field E_c, and Landau–Ginzburg–Devonshire coefficients inside Post-Data Tab 4."
    ],
    "contentHtml": "<div class=\"dft-callout dft-callout-intuition\"><div class=\"dft-callout-title\">&#129504; Intuitive Picture (Start From Zero) &mdash; Reading a Crystal's Electric Fingerprint: Potential Cliffs & Ferroelectric Switches</div><div class=\"dft-callout-body\"><p>Imagine flying vertically through a 2D crystal slab along axis $z$ inside a box of vacuum: deep inside atomic cores electrons pull potentials strongly negative ($-35\\text{ to }-60\\,\\mathrm{eV}$); out in empty vacuum the energy climbs to a flat plateau $V_{\\mathrm{vac}}$. The energy climb needed to escape from $E_{\\mathrm{F}}$ out into vacuum is the <strong>Work Function $\\Phi$</strong>!</p><p>If a 2D layer is intrinsically polar (like Janus MoSSe or $\\mathrm{MoSi_2N_2P_2}$), one face holds more positive charge than the other—creating a built-in electric step $\\Delta\\Phi = V_{\\mathrm{vac,L}} - V_{\\mathrm{vac,R}}$ and permanent <strong>Spontaneous Polarization $P_s$</strong> that can even flip reversibly (+P &harr; &minus;P) in a <strong>Ferroelectric memory</strong>!</p></div></div><h3>10.1 Planar-Averaged Potential $V(z)$, Work Function $\\Phi$ &amp; Helmholtz Equation</h3><p>Averaging the 3D Kohn–Sham effective electrostatic potential $V_{\\mathrm{loc}}(x,y,z)$ (stored in CASTEP <code>*.cst_esp</code> or <code>*.xcd</code>) across the in-plane unit area $A = |\\mathbf{a}_1 \\times \\mathbf{a}_2|$ produces the macroscopic 1D potential profile $V(z)$, tying surface dipole moment $\\mu_z$ directly to vacuum step $\\Delta\\Phi$:</p><div class=\"dft-eq-box\" data-eqnum=\"10.1\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\bar{V}(z) = \\frac{1}{A}\\iint_A V_{\\mathrm{loc}}(x,y,z)\\,\\mathrm{d}x\\,\\mathrm{d}y, \\qquad \\Phi_{\\mathrm{L/R}} = V_{\\mathrm{vac,L/R}} - E_{\\mathrm{F}}, \\qquad \\Delta\\Phi = \\Phi_{\\mathrm{L}} - \\Phi_{\\mathrm{R}} = \\frac{e\\,\\mu_z}{\\varepsilon_0\\,A}\">\\bar{V}(z) = \\frac{1}{A}\\iint_A V_{\\mathrm{loc}}(x,y,z)\\,\\mathrm{d}x\\,\\mathrm{d}y, \\qquad \\Phi_{\\mathrm{L/R}} = V_{\\mathrm{vac,L/R}} - E_{\\mathrm{F}}, \\qquad \\Delta\\Phi = \\Phi_{\\mathrm{L}} - \\Phi_{\\mathrm{R}} = \\frac{e\\,\\mu_z}{\\varepsilon_0\\,A}</div><div class=\"dft-eq-num\">(10.1)</div></div><div class=\"dft-eq-note\">Note electrostatic units cleanly: $1\\,e\\!\\cdot\\!\\text{Å} = 4.8032\\,\\mathrm{Debye}$ and built-in slab field $E_{\\mathrm{in}} = |\\Delta\\Phi| / d_{\\mathrm{outer}}$ ($1\\,\\mathrm{V}/\\text{Å} = 100\\,\\mathrm{MV/cm}$).</div></div><h3>10.2 Periodic Boundary Artifacts: Sawtooth Dipole Correction &amp; High-Field Anti-Ringing</h3><p>Periodic Boundary Conditions demand $V(0) = V(c)$ at the cell walls! When top and bottom surfaces have unequal vacuum levels ($\\Delta\\Phi \\neq 0$), forcing periodic wrapping injects a fake constant electric field across the entire vacuum—tilting $V(z)$ steeply! Adding a counter-sawtooth <strong>Neugebauer–Scheffler Dipole Correction</strong> restores flat vacuum plateaus.</p><p>Under very large external fields (e.g., $\\pm 0.8\\text{ to }1.0\\,\\mathrm{V/\\text{Å}}$), however, even self-consistent dipole correction can exhibit residual vacuum slopes plus high-frequency <strong>sawtooth / Gibbs / Nearly-Free-Electron (NFE) field-emission ringing</strong> near boundaries whenever $V_{\\mathrm{vac}}$ dips below $E_{\\mathrm{F}}$. On our website's <strong>&#9889; Potential &amp; Polar.</strong> module, our custom <strong><code>Vac Fix</code> (IRLS Huber + $C^2$ Quintic Hermite Anti-Ringing)</strong> isolates the deep atomic slab strictly via vacuum-barrier checks and cleanly rectifies corrupted outer wings without distorting atomic core wells!</p><h3>10.3 Modern Theory of Polarization (Berry Phase) &amp; Polarization Quantum</h3><p>In a bulk periodic crystal, $\\int \\mathbf{r}\\,n(\\mathbf{r})\\,\\mathrm{d}^3\\mathbf{r}$ is ill-defined because unit cell boundaries are arbitrary. King-Smith, Vanderbilt, and Resta solved this by defining polarization changes rigorously via the geometric <strong>Berry phase</strong> of Bloch cell-periodic functions $u_{n\\mathbf{k}}$:</p><div class=\"dft-eq-box\" data-eqnum=\"10.2\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\mathbf{P} = \\mathbf{P}_{\\mathrm{ion}} + \\mathbf{P}_{\\mathrm{el}}, \\qquad \\mathbf{P}_{\\mathrm{el}} = -\\frac{e}{(2\\pi)^3}\\sum_{n\\in\\mathrm{occ}}\\mathrm{Im}\\int_{\\mathrm{BZ}} \\left\\langle u_{n\\mathbf{k}} \\middle| \\nabla_{\\mathbf{k}} u_{n\\mathbf{k}} \\right\\rangle \\mathrm{d}^3\\mathbf{k} \\pmod{\\mathbf{Q}}\">\\mathbf{P} = \\mathbf{P}_{\\mathrm{ion}} + \\mathbf{P}_{\\mathrm{el}}, \\qquad \\mathbf{P}_{\\mathrm{el}} = -\\frac{e}{(2\\pi)^3}\\sum_{n\\in\\mathrm{occ}}\\mathrm{Im}\\int_{\\mathrm{BZ}} \\left\\langle u_{n\\mathbf{k}} \\middle| \\nabla_{\\mathbf{k}} u_{n\\mathbf{k}} \\right\\rangle \\mathrm{d}^3\\mathbf{k} \\pmod{\\mathbf{Q}}</div><div class=\"dft-eq-num\">(10.2)</div></div><div class=\"dft-eq-note\">Because phase is only unique up to $2\\pi$, polarization forms a lattice separated by the <strong>Polarization Quantum</strong> $\\mathbf{Q}_\\alpha = (2e/\\Omega)\\mathbf{a}_\\alpha$ (spin-degenerate) or $(e/\\Omega)\\mathbf{a}_\\alpha$ (spin-polarized). Always measure smooth ferroelectric switching $\\Delta\\mathbf{P}$ along an insulating distortion path inside the same branch!</div></div><h3>10.4 Centrosymmetry, Ferroelectric Switching Double-Well &amp; Landau LGD</h3><p>By Neumann's symmetry principle, a crystal can only carry nonzero spontaneous polarization $P_s$ if it is both <strong>Non-Centrosymmetric (NCS)</strong> AND belongs to one of the <strong>10 Polar Point Groups</strong> ($1, 2, m, mm2, 4, 4mm, 3, 3m, 6, 6mm$). Connecting $+P_s$ through a high-symmetry Centrosymmetric paraelectric bridge ($P=0$) via CI-NEB traces the characteristic <strong>Landau–Ginzburg–Devonshire (LGD) Double-Well potential</strong>:</p><div class=\"dft-eq-box\" data-eqnum=\"10.3\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"E(P) = E_0 + \\frac{\\alpha}{2}P^2 + \\frac{\\beta}{4}P^4 + \\frac{\\gamma}{6}P^6, \\qquad E_{\\mathrm{b}} = E(0) - E(P_s), \\qquad E_{\\mathrm{c}} = \\frac{4\\,E_{\\mathrm{b}}}{3\\sqrt{3}\\,P_s\\,d_{\\mathrm{eff}}}\">E(P) = E_0 + \\frac{\\alpha}{2}P^2 + \\frac{\\beta}{4}P^4 + \\frac{\\gamma}{6}P^6, \\qquad E_{\\mathrm{b}} = E(0) - E(P_s), \\qquad E_{\\mathrm{c}} = \\frac{4\\,E_{\\mathrm{b}}}{3\\sqrt{3}\\,P_s\\,d_{\\mathrm{eff}}}</div><div class=\"dft-eq-num\">(10.3)</div></div><div class=\"dft-eq-note\">A moderate kinetic barrier $E_{\\mathrm{b}} \\sim 20\\text{–}150\\,\\mathrm{meV/f.u.}$ ensures both room-temperature non-volatile retention and experimentally switchable coercive field $E_c$.</div></div><div class=\"dft-callout dft-callout-work\"><div class=\"dft-callout-title\">&#129518; Worked Numerical Example &mdash; Cross-Checking Dipole Moment From Potential ΔΦ vs. Berry Phase</div><div class=\"dft-callout-body\"><p>If <code>MoSi<sub>2</sub>N<sub>2</sub>P<sub>2</sub></code> ($A = 9.41\\,\\text{Å}^2$) shows a work function step $\\Delta\\Phi = 3.85\\,\\mathrm{eV}$ between top and bottom vacuum plateaus: from Helmholtz electrostatics ($\\varepsilon_0 = 5.5263\\times 10^{-3}\\,e/(\\mathrm{V}\\!\\cdot\\!\\text{Å})$), $\\mu_z = \\varepsilon_0 A\\,\\Delta\\Phi = 5.5263\\times 10^{-3} \\times 9.41 \\times 3.85 = 0.200\\,e\\!\\cdot\\!\\text{Å} = \\mathbf{0.961\\,\\mathrm{Debye}}$, agreeing directly with out-of-plane 2D polarization $P_{\\mathrm{2D,z}} = \\mathbf{34.1\\,\\mathrm{pC/m}}$!</p></div></div><div class=\"dft-callout dft-callout-warn\"><div class=\"dft-callout-title\">&#9888;&#65039; Common Pitfalls &amp; Practical Rules &mdash; Polarization Quantum Branch Jumps & Ringing False Wells</div><div class=\"dft-callout-body\"><ul><li><strong>Ignoring Polarization Quantum $Q$:</strong> If $+P$ sits near $+Q/2$, a tiny atomic shift can make CASTEP jump to $-Q/2$ (apparent fake sign flip!). Subtract integer multiples of $Q$ along an adiabatic switching pathway $\\lambda = 0 \\to 1$ in <strong>Post-Data 4. Polar &amp; FE</strong>!</li><li><strong>Evaluating $\\Phi$ inside boundary ringing:</strong> Under $-1\\,\\mathrm{V/\\text{Å}}$, verify <code>Vac Fix</code> (<code>&#129529; Flat + Anti-Ring</code> or <code>&#128208; Slope + Anti-Ring</code>) in <strong>&#9889; Potential &amp; Polar.</strong> so boundary spikes never masquerade as core wells or vacuum levels!</li></ul></div></div><div class=\"dft-lab-box\"><div class=\"dft-lab-head\"><div><div class=\"dft-lab-eyebrow\">HANDS-ON PRACTICE ON THIS WEBSITE</div><div class=\"dft-lab-title\">&#129514; Analyze V(z), Anti-Ringing Vac Fix, Berry Polarization & FE Double-Well</div></div><div class=\"dft-lab-btns\"><button type=\"button\" class=\"btn btn-primary btn-sm\" onclick=\"openCastepToolFromLecture('potential')\">&#128640; Open Potential & Polar Tab &rarr;</button><button type='button' class='btn btn-outline btn-sm' onclick=\"openCastepToolFromLecture('post-data:polarization')\">&#129522; Open Post-Data Polar &amp; FE</button></div></div><div class=\"dft-lab-body\"><ol class='dft-steps'><li>Open <strong>Data Analysis &rarr; &#9889; Potential &amp; Polar.</strong> on a <code>*.cst_esp</code> / <code>*.xcd</code> / <code>*.castep</code> job.</li><li>Examine left/right work functions ($\\Phi_L, \\Phi_R$), $\\Delta\\Phi$, $E_{\\mathrm{in}}$, and Helmholtz vs. Berry dipoles; toggle <strong>Vac Fix</strong> (<code>Flat + Anti-Ring</code> / <code>Slope + Anti-Ring</code>) if high fields introduce boundary slopes or sawtooth ringing!</li><li>Open <strong>Field &amp; Param Post-Processing &rarr; &#129522; 4. Polar &amp; FE</strong> to inspect Centrosymmetric vs. Polar diagnostics, ionic vs. electronic polarization shares, and interactive <strong>FE Double-Well &amp; LGD Switching Barriers</strong>!</li></ol></div></div>",
    "references": [
      {
        "authors": "J. Neugebauer & M. Scheffler",
        "title": "Adsorbate-Substrate Interactions & Sawtooth Dipole Correction",
        "venue": "Phys. Rev. B 46, 16067–16080",
        "year": "1992",
        "doi": "10.1103/PhysRevB.46.16067"
      },
      {
        "authors": "R. D. King-Smith & D. Vanderbilt",
        "title": "Theory of Polarization of Crystalline Solids (Modern Berry Phase)",
        "venue": "Phys. Rev. B 47, 1651–1654",
        "year": "1993",
        "doi": "10.1103/PhysRevB.47.1651"
      },
      {
        "authors": "R. Resta",
        "title": "Macroscopic Polarization in Crystalline Dielectrics: The Geometric Phase Approach",
        "venue": "Rev. Mod. Phys. 66, 899–915",
        "year": "1994",
        "doi": "10.1103/RevModPhys.66.899"
      },
      {
        "authors": "P. J. Huber",
        "title": "Robust Estimation of a Location Parameter (IRLS Robust Regression)",
        "venue": "Ann. Math. Statist. 35, 73–101",
        "year": "1964",
        "doi": "10.1214/aoms/1177703732"
      }
    ],
    "quiz": {
      "title": "Lecture 10 Mastery Check: Potential, Dipole Correction & Ferroelectricity",
      "durationMinutes": 10,
      "passingPct": 70,
      "questions": [
        {
          "prompt": "How is the electronic Work Function $\\Phi$ computed from a planar-averaged electrostatic potential curve $\\bar{V}(z)$?",
          "options": [
            "$\\Phi = V_{\\mathrm{vac}} - E_{\\mathrm{F}}$ (energy required to extract an electron from Fermi level to vacuum plateau)",
            "$\\Phi = E_{\\mathrm{F}} + V_{\\mathrm{core,min}}$",
            "$\\Phi = \\Delta V_{\\mathrm{well}} \\times 10$",
            "$\\Phi$ equals the optical Tauc gap"
          ],
          "correctIndex": 0,
          "explanation": "Work function measures the barrier separating the highest occupied electron energy $E_{\\mathrm{F}}$ from the undisturbed vacuum level $V_{\\mathrm{vac}}$."
        },
        {
          "prompt": "Why does simulating an asymmetric polar 2D slab without Dipole Correction produce an unphysical sloped vacuum potential?",
          "options": [
            "Periodic boundary conditions enforce $V(0) = V(c)$, creating a fictitious constant electric field across the vacuum whenever $\\Phi_{\\mathrm{top}} \\neq \\Phi_{\\mathrm{bot}}$",
            "Plane waves vanish inside slabs",
            "Vacuum temperature reaches 10,000 K",
            "Kernal smearing tilts $E_{\\mathrm{F}}$"
          ],
          "correctIndex": 0,
          "explanation": "Because unequal surface dipoles jump across the cell boundary, periodic continuity inserts a compensating sawtooth slope across empty vacuum."
        },
        {
          "prompt": "What physical mechanism produces sawtooth / Gibbs ringing near cell boundaries under very strong negative external fields (e.g. $-1\\,\\mathrm{V/\\text{Å}}$)?",
          "options": [
            "Field emission / Nearly-Free-Electron (NFE) density pooling where vacuum potential dips near/below $E_{\\mathrm{F}}$ plus FFT boundary discontinuities",
            "Exact all-electron convergence",
            "Zero-point energy of helium",
            "Increasing $E_{\\mathrm{cut}}$ above 1,000 eV"
          ],
          "correctIndex": 0,
          "explanation": "When external field lowers vacuum energy close to $E_{\\mathrm{F}}$, charge sloshes into vacuum boundaries causing sharp oscillatory spikes in $V(z)$."
        },
        {
          "prompt": "Inside Data Analysis &rarr; Potential & Polar., what does <code>Vac Fix: Flat + Anti-Ring</code> do mathematically?",
          "options": [
            "Uses IRLS Huber regression on clean kink-free vacuum regions + $C^2$ quintic Hermite blending to flatten residual E-slopes and remove boundary ringing without altering atomic core wells",
            "Deletes all atomic core wells from memory",
            "Shifts the Fermi level randomly",
            "Rotates the lattice vectors by 90 degrees"
          ],
          "correctIndex": 0,
          "explanation": "Vacuum-barrier checks keep core wells locked while IRLS Huber + $C^2$ Hermite rectification smoothly strips slopes and ringing."
        },
        {
          "prompt": "According to the Helmholtz equation, what physical dipole moment $\\mu_z$ (in $e\\cdot\\text{Å}$) corresponds to a vacuum potential step $\\Delta\\Phi = \\Phi_{\\mathrm{L}} - \\Phi_{\\mathrm{R}}$ across area $A$?",
          "options": [
            "$\\mu_z = \\varepsilon_0 A\\,\\Delta\\Phi / e$",
            "$\\mu_z = \\Delta\\Phi / A^2$",
            "$\\mu_z = 0$ whenever $\\Delta\\Phi \\neq 0$",
            "$\\mu_z = E_{\\mathrm{F}} \\cdot c$"
          ],
          "correctIndex": 0,
          "explanation": "Electrostatic dipole layer jump $\\Delta\\Phi = e\\mu_z / (\\varepsilon_0 A)$ provides an independent real-space cross-check on Berry polarization."
        },
        {
          "prompt": "Why is bulk polarization $\\mathbf{P}$ in periodic crystals only defined modulo the Polarization Quantum $\\mathbf{Q}$?",
          "options": [
            "Wavefunction Berry phases are only unique modulo $2\\pi$, producing a lattice of equivalent polarization values spaced by $(2e/\\Omega)\\mathbf{a}_\\alpha$",
            "Electrons carry variable charges in crystals",
            "Periodic boundary conditions set all dipoles to zero",
            "Nuclei diffuse out of unit cells"
          ],
          "correctIndex": 0,
          "explanation": "Changing unit-cell origin or wrapping Wannier centers across a lattice vector shifts $\\mathbf{P}$ cleanly by integer multiples of $\\mathbf{Q}$."
        },
        {
          "prompt": "Which strict symmetry requirement must a crystal satisfy to host spontaneous polarization $P_s \\neq 0$ (ferroelectricity/pyroelectricity)?",
          "options": [
            "Non-Centrosymmetric AND belonging to one of the 10 Polar Point Groups ($1, 2, m, mm2, 4, 4mm, 3, 3m, 6, 6mm$)",
            "Centrosymmetric inversion symmetry ($P\\bar{1}$ or $Fm\\bar{3}m$)",
            "Strictly cubic high symmetry $O_h$",
            "Zero band gap metal"
          ],
          "correctIndex": 0,
          "explanation": "A polar vector $\\mathbf{P}_s$ must stay invariant under all point-group operations, restricting ferroelectric crystals strictly to the 10 polar point groups."
        },
        {
          "prompt": "What does the central energy peak $E_{\\mathrm{b}} = E(0) - E(P_s)$ of a Landau–Ginzburg–Devonshire (LGD) double-well curve measure?",
          "options": [
            "Intrinsic activation energy barrier required to reverse ferroelectric polarization from $+P_s$ through the paraelectric $P=0$ state to $-P_s$",
            "Melting temperature of the lattice",
            "Optical band gap in eV",
            "Spin-orbit coupling strength"
          ],
          "correctIndex": 0,
          "explanation": "$E_{\\mathrm{b}}$ quantifies switching difficulty (coercive field $E_c$) vs. non-volatile thermal stability."
        },
        {
          "prompt": "In a ferroelectric crystal, why do ionic ($P_{\\mathrm{ion}}$) and electronic ($P_{\\mathrm{el}}$) contributions frequently partially oppose or reinforce one another?",
          "options": [
            "Because displaced cation/anion sublattices drag valence electron clouds asymmetrically along dynamic covalent bonds",
            "Because electrons have zero charge",
            "Because Berry phase vanishes in polar structures",
            "Because $V_{\\mathrm{vac}} = E_{\\mathrm{F}}$ always"
          ],
          "correctIndex": 0,
          "explanation": "Born effective charges capture the subtle interplay between bare ionic displacements and rehybridizing electron cloud polarization."
        },
        {
          "prompt": "Which module on this website analyzes symmetry (<code>CS</code> vs. <code>NCS</code> vs. <code>Polar</code>), branch-unwrapped Berry polarization, and LGD double-well switching barriers simultaneously across multiple structures?",
          "options": [
            "Field & Param Post-Processing &rarr; 4. Polar & FE",
            "Data Analysis &rarr; Phonon",
            "Data Analysis &rarr; AIMD",
            "Research &rarr; Weekly Report"
          ],
          "correctIndex": 0,
          "explanation": "Post-Data Tab 4 classifies space/point groups, resolves ionic+electronic Berry branches, and fits LGD double-well switching curves."
        }
      ]
    }
  },
  {
    "id": "lec11",
    "num": 11,
    "shortTab": "L11: Spin & Stoner",
    "level": "Advanced",
    "levelClass": "adv",
    "readTime": "22 min",
    "toolPane": "stoner",
    "toolName": "Stoner & Spin",
    "title": "Lecture 11: Magnetism in DFT — Spin-Polarized Orbitals, Crystal Field Spin Matrices & Stoner Criterion",
    "subtitle": "From collinear spin-up/spin-down densities (FM, AFM, FiM) and Heisenberg J_ij to octahedral t2g/eg 5x5 d-orbital spin matrices (Mulliken) and exchange splitting / Stoner criterion I·D(E_F) > 1.",
    "keywords": "spin polarized magnetism lsda stoner criterion exchange splitting delta_ex curie temperature heisenberg non-collinear mulliken bond population spin matrix crystal field t2g eg d-orbital itinerant ferromagnetism gating doping",
    "objectives": [
      "Understand intuitively how competition between exchange stabilization and Pauli kinetic penalty creates localized vs. itinerant ferromagnetism.",
      "Classify Ferromagnetic (FM), Antiferromagnetic (AFM), and Ferrimagnetic (FiM) states via net vs. absolute magnetic moments and map Heisenberg J_ij.",
      "Interpret orbital-resolved 5x5 d-orbital Spin Matrices alongside crystal-field splitting (t_2g vs e_g) inside Mulliken & Spin.",
      "Derive and apply the Stoner criterion I*D_NM(E_F) > 1 and gate/doping-induced magnetism inside Data Analysis -> Stoner."
    ],
    "contentHtml": "<div class=\"dft-callout dft-callout-intuition\"><div class=\"dft-callout-title\">&#129504; Intuitive Picture (Start From Zero) &mdash; Why Does Iron Become a Magnet While Copper Does Not?</div><div class=\"dft-callout-body\"><p>Every electron acts like a tiny spin magnet ($\\uparrow$ or $\\downarrow$). Flipping spin-down electrons into spin-up saves <strong>exchange energy</strong> (like-spin electrons avoid one another better), <em>but</em> forces them to climb to higher empty energy rungs because of Pauli exclusion (costing <strong>band kinetic energy</strong>)! If $D(E_{\\mathrm{F}})$ has huge crowded states right at $E_{\\mathrm{F}}$ (like narrow $3d$ bands in Fe, Co, Ni), flipping spins barely costs any kinetic climb while exchange pays off richly—driving spontaneous magnetism (<strong>Stoner Criterion</strong>)!</p></div></div><h3>11.1 Collinear Spin-Polarized DFT, Magnetic Phases &amp; Heisenberg $J_{ij}$</h3><p>Collinear spin-DFT splits charge density into two self-consistent channels $n(\\mathbf{r}) = n_\\uparrow(\\mathbf{r}) + n_\\downarrow(\\mathbf{r})$ and magnetization $m(\\mathbf{r}) = n_\\uparrow(\\mathbf{r}) - n_\\downarrow(\\mathbf{r})$:</p><div class=\"dft-eq-box\" data-eqnum=\"11.1\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"M_{\\mathrm{net}} = \\mu_{\\mathrm{B}}\\sum_I \\mu_I = \\mu_{\\mathrm{B}}\\int \\left[D_\\uparrow(E) - D_\\downarrow(E)\\right]_{-\\infty}^{E_{\\mathrm{F}}}\\mathrm{d}E, \\qquad M_{\\mathrm{abs}} = \\mu_{\\mathrm{B}}\\sum_I |\\mu_I|\">M_{\\mathrm{net}} = \\mu_{\\mathrm{B}}\\sum_I \\mu_I = \\mu_{\\mathrm{B}}\\int \\left[D_\\uparrow(E) - D_\\downarrow(E)\\right]_{-\\infty}^{E_{\\mathrm{F}}}\\mathrm{d}E, \\qquad M_{\\mathrm{abs}} = \\mu_{\\mathrm{B}}\\sum_I |\\mu_I|</div><div class=\"dft-eq-num\">(11.1)</div></div><div class=\"dft-eq-note\"><strong>Magnetic fingerprints:</strong> <strong>FM</strong> ($|M_{\\mathrm{net}}| \\approx M_{\\mathrm{abs}}$), <strong>AFM</strong> ($M_{\\mathrm{net}} \\approx 0, M_{\\mathrm{abs}} &gt; 0$), and <strong>FiM</strong> ($0 &lt; |M_{\\mathrm{net}}| &lt; M_{\\mathrm{abs}}$). Mapping total energies of FM/AFM states yields Heisenberg exchange $J_{ij}$ and Curie temperature $T_{\\mathrm{C}}^{\\mathrm{MF}} = \\frac{2zJS(S+1)}{3k_{\\mathrm{B}}}$.</div></div><h3>11.2 Orbital-Resolved 5&times;5 $d$-Spin Matrices &amp; Crystal Field Splitting</h3><p>Decomposing atomic spin moments across individual $p$ and five $d$ orbitals ($d_{z^2}, d_{zy}, d_{zx}, d_{x^2-y^2}, d_{xy}$) reveals exactly which chemical bonds hold the unpaired electrons (governed in octahedral fields by $t_{2g}$ vs. higher $e_g$ levels):</p><div class=\"dft-eq-box\" data-eqnum=\"11.2\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"S_{m,m&#x27;}^{(I,l)} = \\delta_{mm&#x27;}\\left(n_{I,lm}^\\uparrow - n_{I,lm}^\\downarrow\\right)\\mu_{\\mathrm{B}}, \\qquad \\mathrm{Tr}\\!\\left[\\mathbf{S}^{(I,l)}\\right] = \\mu_{I,l}\">S_{m,m'}^{(I,l)} = \\delta_{mm'}\\left(n_{I,lm}^\\uparrow - n_{I,lm}^\\downarrow\\right)\\mu_{\\mathrm{B}}, \\qquad \\mathrm{Tr}\\!\\left[\\mathbf{S}^{(I,l)}\\right] = \\mu_{I,l}</div><div class=\"dft-eq-num\">(11.2)</div></div></div><div class=\"dft-diagram-wrap\">\n              <svg viewBox=\"0 0 860 205\" width=\"100%\" height=\"205\" role=\"img\" aria-label=\"Exchange Splitting DOS and Stoner Landau Double Well\">\n                <rect x=\"14\" y=\"12\" width=\"410\" height=\"184\" rx=\"8\" fill=\"#f8fafc\" stroke=\"#cbd5e1\" stroke-width=\"1.2\"/>\n                <text x=\"219\" y=\"31\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" fill=\"#0f172a\">Spin-Resolved DOS &amp; Exchange Splitting (&Delta;_ex)</text>\n                <line x1=\"48\" y1=\"112\" x2=\"398\" y2=\"112\" stroke=\"#475569\" stroke-width=\"1.2\"/>\n                <line x1=\"226\" y1=\"42\" x2=\"226\" y2=\"176\" stroke=\"#0f172a\" stroke-width=\"1.3\" stroke-dasharray=\"4 3\"/>\n                <path d=\"M 60 112 C 105 112, 132 105, 152 70 C 166 46, 178 46, 192 70 C 208 95, 232 108, 290 111 L 380 112 Z\" fill=\"rgba(37,99,235,0.18)\" stroke=\"#2563eb\" stroke-width=\"2.1\"/>\n                <circle cx=\"172\" cy=\"52\" r=\"3.8\" fill=\"#1d4ed8\"/><text x=\"112\" y=\"70\" font-size=\"10\" font-weight=\"700\" fill=\"#1d4ed8\">D_up(E)</text>\n                <path d=\"M 110 112 C 160 113, 212 119, 238 152 C 254 174, 268 174, 282 150 C 302 122, 330 114, 385 112 Z\" fill=\"rgba(220,38,38,0.16)\" stroke=\"#dc2626\" stroke-width=\"2.1\"/>\n                <circle cx=\"260\" cy=\"168\" r=\"3.8\" fill=\"#b91c1c\"/><text x=\"318\" y=\"160\" font-size=\"10\" font-weight=\"700\" fill=\"#b91c1c\">D_dn(E)</text>\n                <line x1=\"174\" y1=\"44\" x2=\"258\" y2=\"44\" stroke=\"#0f172a\" stroke-width=\"1.5\"/>\n                <rect x=\"188\" y=\"33\" width=\"58\" height=\"16\" rx=\"3\" fill=\"#fef9c3\" stroke=\"#ca8a04\"/><text x=\"217\" y=\"44\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"800\" fill=\"#713f12\">&Delta;_ex = I&middot;M</text>\n\n                <rect x=\"438\" y=\"12\" width=\"408\" height=\"184\" rx=\"8\" fill=\"#f8fafc\" stroke=\"#cbd5e1\" stroke-width=\"1.2\"/>\n                <text x=\"642\" y=\"31\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" fill=\"#0f172a\">Stoner Landau Free Energy E(m) - E_0</text>\n                <line x1=\"478\" y1=\"126\" x2=\"824\" y2=\"126\" stroke=\"#94a3b8\" stroke-width=\"1.1\" stroke-dasharray=\"3 3\"/>\n                <line x1=\"642\" y1=\"42\" x2=\"642\" y2=\"180\" stroke=\"#475569\" stroke-width=\"1.2\"/>\n                <path d=\"M 535 52 Q 642 198, 749 52\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.2\"/>\n                <text x=\"642\" y=\"72\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"700\" fill=\"#1d4ed8\">I&middot;D(E_F) &lt; 1 (PM single well)</text>\n                <path d=\"M 498 58 C 518 154, 550 172, 578 164 C 606 156, 624 126, 642 126 C 660 126, 678 156, 706 164 C 734 172, 766 154, 786 58\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.4\"/>\n                <circle cx=\"566\" cy=\"165\" r=\"4\" fill=\"#dc2626\"/><circle cx=\"718\" cy=\"165\" r=\"4\" fill=\"#dc2626\"/>\n                <text x=\"642\" y=\"182\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"800\" fill=\"#b91c1c\">I&middot;D(E_F) &gt; 1 (FM double well at &plusmn;M_tot)</text>\n              </svg>\n            </div><h3>11.3 Exchange Splitting $\\Delta_{\\mathrm{ex}}$, Stoner Parameter $I$ &amp; Gating Magnetism</h3><p>Expanding total energy vs. moment $m$ gives $E(m) = E_0 + \\frac{1}{2}[D(E_{\\mathrm{F}})^{-1} - I]m^2 + \\mathcal{O}(m^4)$. Spontaneous ferromagnetism emerges strictly when the curvature reverses sign—the <strong>Stoner Criterion</strong>—and Stoner parameter $I$ extracts cleanly from exchange splitting $\\Delta_{\\mathrm{ex}} = |E_{\\mathrm{peak,\\downarrow}} - E_{\\mathrm{peak,\\uparrow}}|$:</p><div class=\"dft-eq-box\" data-eqnum=\"11.3\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"I \\cdot D_{\\mathrm{NM}}(E_{\\mathrm{F}}) &gt; 1 \\quad (\\text{Spontaneous FM}), \\qquad I = \\frac{\\Delta_{\\mathrm{ex}}}{M_{\\mathrm{tot}}}, \\qquad \\chi = \\frac{\\chi_0}{1 - I \\cdot D_{\\mathrm{NM}}(E_{\\mathrm{F}})}\">I \\cdot D_{\\mathrm{NM}}(E_{\\mathrm{F}}) &gt; 1 \\quad (\\text{Spontaneous FM}), \\qquad I = \\frac{\\Delta_{\\mathrm{ex}}}{M_{\\mathrm{tot}}}, \\qquad \\chi = \\frac{\\chi_0}{1 - I \\cdot D_{\\mathrm{NM}}(E_{\\mathrm{F}})}</div><div class=\"dft-eq-num\">(11.3)</div></div><div class=\"dft-eq-note\">Note: in pristine 2D semiconductors with Van Hove singularities near band edges, electrostatic gating / hole doping ($\\Delta n$) or vertical electric fields can push $E_{\\mathrm{F}}$ right onto a giant DOS peak, triggering gate-tunable Stoner ferromagnetism!</div></div><div class=\"dft-callout dft-callout-work\"><div class=\"dft-callout-title\">&#129518; Worked Numerical Example &mdash; Testing Ferromagnetism Onset for bcc Fe</div><div class=\"dft-callout-body\"><p>From non-magnetic DFT of bcc Fe, $D_{\\mathrm{NM}}(E_{\\mathrm{F}}) \\approx 1.54\\,\\mathrm{states}/(\\mathrm{eV}\\cdot\\mathrm{spin}\\cdot\\mathrm{atom})$, and spin-split calculations give $M_{\\mathrm{tot}} = 2.22\\,\\mu_{\\mathrm{B}}$ with $\\Delta_{\\mathrm{ex}} \\approx 2.04\\,\\mathrm{eV}$. Thus $I = 2.04 / 2.22 = 0.92\\,\\mathrm{eV}$, giving $I\\cdot D_{\\mathrm{NM}}(E_{\\mathrm{F}}) = \\mathbf{1.42 > 1}$—guaranteeing spontaneous itinerant ferromagnetism!</p></div></div><div class=\"dft-callout dft-callout-warn\"><div class=\"dft-callout-title\">&#9888;&#65039; Common Pitfalls &amp; Practical Rules &mdash; Critical Stoner Subtlety: Unsplit D_NM vs. Post-Splitting DOS</div><div class=\"dft-callout-body\"><p>Never evaluate $I\\cdot D(E_{\\mathrm{F}})$ purely on post-splitting gapped PDOS in half-metals without reconstructing the non-magnetic parent DOS! Once spin splitting opens $\\Delta_{\\mathrm{ex}}$, peaks move away from $E_{\\mathrm{F}}$. Our live <strong>&#129517; Stoner</strong> tab automatically reconstructs <strong>Rigid-Band Unsplit DOS $D_{\\mathrm{NM}}^*(E_{\\mathrm{F}})$</strong> and lets you sweep doping $\\Delta n$ right across Van Hove thresholds!</p></div></div><div class=\"dft-lab-box\"><div class=\"dft-lab-head\"><div><div class=\"dft-lab-eyebrow\">HANDS-ON PRACTICE ON THIS WEBSITE</div><div class=\"dft-lab-title\">&#129514; Inspect Stoner Criterion I·D(E_F) & 5x5 Orbital Spin Matrices</div></div><div class=\"dft-lab-btns\"><button type=\"button\" class=\"btn btn-primary btn-sm\" onclick=\"openCastepToolFromLecture('stoner')\">&#128640; Open Stoner & Spin Tab &rarr;</button><button type='button' class='btn btn-outline btn-sm' onclick=\"openCastepToolFromLecture('mulliken')\">&#129522; Open Mulliken &amp; Spin Matrix</button></div></div><div class=\"dft-lab-body\"><ol class='dft-steps'><li>Open <strong>Data Analysis &rarr; &#129517; Stoner</strong> on a spin-polarized job (e.g. <code>KCoHCF+K</code>) to extract spin polarization $P(E_{\\mathrm{F}})$, $\\Delta_{\\mathrm{ex}}$, $I$, $I\\cdot D(E_{\\mathrm{F}})$, Rigid-Band gating $\\Delta n$ maps, and Landau $E(m)$ curves.</li><li>Open <strong>&#129522; Mulliken &amp; Spin</strong> to inspect element-by-element 5&times;5 $d$-orbital spin heatmaps ($t_{2g}$ vs $e_g$), Mulliken vs. Hirshfeld charges, bond populations, and <strong>3D Spin Vector Arrows</strong>!</li></ol></div></div>",
    "references": [
      {
        "authors": "E. C. Stoner",
        "title": "Collective Electron Ferromagnetism",
        "venue": "Proc. R. Soc. Lond. A 165, 372–414",
        "year": "1938",
        "doi": "10.1098/rspa.1938.0066"
      },
      {
        "authors": "J. F. Janak",
        "title": "Uniform Susceptibilities of Metallic Elements",
        "venue": "Phys. Rev. B 16, 255–262",
        "year": "1977",
        "doi": "10.1103/PhysRevB.16.255"
      },
      {
        "authors": "J. B. Goodenough",
        "title": "Theory of the Role of Covalence in Perovskite-Type Manganites (Superexchange)",
        "venue": "Phys. Rev. 100, 564–573",
        "year": "1955",
        "doi": "10.1103/PhysRev.100.564"
      },
      {
        "authors": "M. D. Segall, R. Shah, C. J. Pickard & M. C. Payne",
        "title": "Population Analysis of Plane-Wave Electronic Structure Calculations",
        "venue": "Phys. Rev. B 54, 16317–16320",
        "year": "1996",
        "doi": "10.1103/PhysRevB.54.16317"
      },
      {
        "authors": "T. Cao, Z. Li & S. G. Louie",
        "title": "Tunable Magnetism and Half-Metallicity in Hole-Doped Monolayer GaSe",
        "venue": "Phys. Rev. Lett. 114, 236602",
        "year": "2015",
        "doi": "10.1103/PhysRevLett.114.236602"
      }
    ],
    "quiz": {
      "title": "Lecture 11 Mastery Check: Magnetism, Spin Matrix & Stoner Criterion",
      "durationMinutes": 10,
      "passingPct": 70,
      "questions": [
        {
          "prompt": "How can you distinguish Ferromagnetic (FM), Antiferromagnetic (AFM), and Ferrimagnetic (FiM) ordering from atomic spin moments $\\mu_I$?",
          "options": [
            "FM: $|M_{\\mathrm{net}}| \\approx M_{\\mathrm{abs}}$; AFM: $M_{\\mathrm{net}} \\approx 0$ with $M_{\\mathrm{abs}} > 0$; FiM: $0 < |M_{\\mathrm{net}}| < M_{\\mathrm{abs}}$",
            "All three have identical zero net moments",
            "AFM requires zero local atomic moments everywhere ($M_{\\mathrm{abs}} = 0$)",
            "Only band gap determines FM vs AFM"
          ],
          "correctIndex": 0,
          "explanation": "Comparing vector net moment against absolute sum $|\\mu_I|$ unambiguously classifies parallel (FM), compensated antiparallel (AFM), and uncompensated antiparallel (FiM) states."
        },
        {
          "prompt": "In an octahedral ligand field ($O_h$), which two $d$ orbitals point directly along ligand axes and split upward in energy as the $e_g$ doublet?",
          "options": [
            "$d_{z^2}$ and $d_{x^2-y^2}$",
            "$d_{xy}$, $d_{zx}$, and $d_{zy}$",
            "Only $s$ and $p_z$",
            "$4f$ core shells"
          ],
          "correctIndex": 0,
          "explanation": "Because $d_{z^2}$ and $d_{x^2-y^2}$ lobes point directly toward octahedral ligands, Coulomb repulsion lifts $e_g$ above $t_{2g}$ ($d_{xy}, d_{zx}, d_{zy}$)."
        },
        {
          "prompt": "What does the diagonal trace $\\mathrm{Tr}[\\mathbf{S}^{(I,l)}]$ of an atom's orbital-resolved spin matrix yield?",
          "options": [
            "Total angular-momentum spin magnetic moment $\\mu_{I,l}$ (in $\\mu_{\\mathrm{B}}$) localized on atom $I$'s shell $l$",
            "Plane-wave cutoff energy",
            "Lattice volume in $\\text{Å}^3$",
            "Acoustic sound speed"
          ],
          "correctIndex": 0,
          "explanation": "Summing $n_{I,lm}^\\uparrow - n_{I,lm}^\\downarrow$ across all $(2l+1)$ orbitals returns that shell's exact net spin moment."
        },
        {
          "prompt": "What inequality expresses the Stoner Criterion for spontaneous itinerant ferromagnetism?",
          "options": [
            "$I \\cdot D_{\\mathrm{NM}}(E_{\\mathrm{F}}) > 1$",
            "$I + D(E_{\\mathrm{F}}) = 0$",
            "$E_{\\mathrm{g}} / k_B T < 1$",
            "$I \\cdot D(E_{\\mathrm{F}}) < 0$"
          ],
          "correctIndex": 0,
          "explanation": "When exchange energy savings $I$ times non-magnetic state availability $D_{\\mathrm{NM}}(E_{\\mathrm{F}})$ exceeds 1, the quadratic stiffness in $E(m)$ turns negative into a double well."
        },
        {
          "prompt": "What happens to the Landau free-energy curve $E(m) - E_0$ when $I\\cdot D_{\\mathrm{NM}}(E_{\\mathrm{F}}) > 1$?",
          "options": [
            "It forms a symmetric double-well landscape with two degenerate equilibrium minima at nonzero magnetic moments $\\pm M_{\\mathrm{tot}}$",
            "It becomes flat everywhere",
            "It stabilizes $m = 0$ purely",
            "It diverges to $+\\infty$ at $m=0$"
          ],
          "correctIndex": 0,
          "explanation": "Negative quadratic curvature at $m=0$ destabilizes the paramagnetic state, dropping total energy into stabilized $\\pm M_{\\mathrm{tot}}$ ferromagnetic wells."
        },
        {
          "prompt": "How is the effective Stoner exchange parameter $I$ (in eV) estimated from DFT exchange splitting $\\Delta_{\\mathrm{ex}}$ and total magnetic moment $M_{\\mathrm{tot}}$?",
          "options": [
            "$I = \\Delta_{\\mathrm{ex}} / M_{\\mathrm{tot}}$",
            "$I = M_{\\mathrm{tot}} / \\Delta_{\\mathrm{ex}}^2$",
            "$I = E_{\\mathrm{F}} \\cdot \\Omega$",
            "$I$ is always identically zero for metals"
          ],
          "correctIndex": 0,
          "explanation": "Within rigid-band Stoner theory, majority and minority manifolds shift apart linearly with magnetization via $\\Delta_{\\mathrm{ex}} = I\\cdot M_{\\mathrm{tot}}$."
        },
        {
          "prompt": "Why can a paramagnetic material like fcc Pd ($I\\cdot D_{\\mathrm{NM}}(E_{\\mathrm{F}}) \\approx 0.79$) show dramatically enhanced magnetic susceptibility $\\chi / \\chi_0 \\approx 5\\times$?",
          "options": [
            "Because susceptibility scales as $\\chi = \\chi_0 / [1 - I\\cdot D_{\\mathrm{NM}}(E_{\\mathrm{F}})]$, amplifying near the instability threshold $1$",
            "Because Pd contains $4f$ core electrons",
            "Because Pd is an insulator",
            "Because $\\chi_0 = 0$ in metals"
          ],
          "correctIndex": 0,
          "explanation": "Stoner enhancement factors $1/(1 - I\\cdot D)$ diverge as materials approach the ferromagnetic critical boundary from below."
        },
        {
          "prompt": "How can electrostatic gating or slight carrier doping ($\\Delta n$) induce ferromagnetism in non-magnetic 2D semiconductors like monolayer GaSe?",
          "options": [
            "By shifting $E_{\\mathrm{F}}$ onto sharp Van Hove singularity (VHS) peaks in DOS near band edges, pushing $I\\cdot D(E_{\\mathrm{F}}) > 1$",
            "By doubling the atomic number of Se",
            "By converting the vacuum box into solid diamond",
            "By turning off exchange interaction"
          ],
          "correctIndex": 0,
          "explanation": "Mexican-hat / flat valence band edges in 2D sheets generate giant DOS peaks where modest hole/electron gating triggers Stoner splitting."
        },
        {
          "prompt": "Which CASTEP density-of-states reference should be evaluated to check the onset instability $I\\cdot D(E_{\\mathrm{F}}) > 1$ in a strongly spin-split half-metal?",
          "options": [
            "The non-magnetic unsplit DOS $D_{\\mathrm{NM}}(E_{\\mathrm{F}})$ (or Rigid-Band Unsplit DOS reconstructed by Data Analysis &rarr; Stoner)",
            "Only the empty conduction bands 10 eV above $E_{\\mathrm{F}}$",
            "Total nuclear mass",
            "Phonon PDOS at $300\\,\\mathrm{K}$"
          ],
          "correctIndex": 0,
          "explanation": "Post-splitting DOS has already pushed spin-split peaks away from $E_{\\mathrm{F}}$; testing the paramagnetic instability boundary requires $D_{\\mathrm{NM}}(E_{\\mathrm{F}})$."
        },
        {
          "prompt": "On this website, which module shows BOTH the channel-resolved Stoner Instability Map vs. Rigid-Band Doping $\\Delta n$ AND Landau Free Energy $E(m)$ curves?",
          "options": [
            "Data Analysis &rarr; &#129517; Stoner",
            "Updates &rarr; Scientific News",
            "Research &rarr; Lab Logbook",
            "Data Analysis &rarr; &#128267; Charge Diff"
          ],
          "correctIndex": 0,
          "explanation": "The <code>&#129517; Stoner</code> module computes $\\Delta_{\\mathrm{ex}}$, $P(E_{\\mathrm{F}})$, $I$, rigid-band gating maps, and Landau curves directly from <code>.pdos_bin</code> / <code>.bands</code>."
        }
      ]
    }
  },
  {
    "id": "lec12",
    "num": 12,
    "shortTab": "L12: SOC, Rashba & Valley",
    "level": "Advanced",
    "levelClass": "adv",
    "readTime": "24 min",
    "toolPane": "post-data:rashba",
    "toolName": "Rashba & Valley SOC",
    "title": "Lecture 12: Relativistic DFT — Spin–Orbit Coupling, Rashba Effect, Spin–Valley & Berry Curvature",
    "subtitle": "How relativistic L·S coupling without inversion symmetry splits spin bands in non-magnetic crystals: Rashba parameter alpha_R, helical spin textures, Wannier90 Berry curvature Omega_z, and valley-contrasting K/K' physics.",
    "keywords": "spin-orbit coupling soc rashba dresselhaus alpha_R ER kR spin texture helical wannier90 tight-binding berry curvature anomalous hall spin valley k kprime zeeman trs inversion breaking 2d tmdc janus",
    "objectives": [
      "Explain intuitively why heavy atoms + broken inversion symmetry make electron spin lock directly to momentum k even without magnets.",
      "Quantify Rashba splitting E_R, k_R, and Rashba parameter alpha_R = 2E_R/k_R alongside helical tangential spin textures (S_x, S_y, S_z).",
      "Compute Wannier90 Berry curvature Omega_z(k) hotspots driving the Valley & Anomalous Hall Effects.",
      "Analyze valley-contrasting spin splitting at K and K' under Time-Reversal Symmetry and external magnetic fields inside Post-Data Tabs 2 & 3."
    ],
    "contentHtml": "<div class=\"dft-callout dft-callout-intuition\"><div class=\"dft-callout-title\">&#129504; Intuitive Picture (Start From Zero) &mdash; Spin Currents Without Any Magnets: Relativistic Motion in Crystals</div><div class=\"dft-callout-body\"><p>By Einstein's Special Relativity, an electron flying at velocity $\\mathbf{v}$ through an electric crystal field $\\mathbf{E}$ experiences an <strong>effective magnetic field</strong> $\\mathbf{B}_{\\mathrm{eff}} \\propto \\mathbf{E} \\times \\mathbf{k}$ inside its own rest frame! That relativistic <strong>Spin–Orbit Coupling ($\\lambda_{\\mathrm{SOC}}\\,\\mathbf{L}\\cdot\\mathbf{S}$)</strong> scales strongly with atomic number ($\\sim Z^4$, huge in Bi, W, Pb, Te, I, Mo).</p><p>Normally, spatial inversion symmetry ($\\mathbf{r} \\to -\\mathbf{r}$) keeps $E_\\uparrow(\\mathbf{k}) = E_\\downarrow(\\mathbf{k})$ everywhere in non-magnets. Break inversion symmetry—by making a polar surface, Janus MXY crystal (such as MoSSe or MoSi<sub>2</sub>N<sub>2</sub>P<sub>2</sub>), or asymmetric 2H-TMDC—and spins split cleanly in $\\mathbf{k}$-space: generating <strong>Rashba spin spirals</strong> near $\\Gamma$ and locked <strong>Spin–Valleys at $K$ and $K'$</strong>!</p></div></div><h3>12.1 Spin–Orbit Hamiltonian &amp; Symmetry Splitting Rules</h3><p>Including 2-component non-collinear Pauli spinors $|\\psi_{n\\mathbf{k}}\\rangle = (\\psi_\\uparrow, \\psi_\\downarrow)^T$ adds the relativistic spin–orbit operator to Kohn–Sham DFT:</p><div class=\"dft-eq-box\" data-eqnum=\"12.1\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\hat{H}_{\\mathrm{SOC}} = \\frac{\\hbar}{4 m_0^2 c^2}\\left(\\nabla V_{\\mathrm{eff}} \\times \\hat{\\mathbf{p}}\\right)\\cdot \\boldsymbol{\\sigma} \\;\\approx\\; \\lambda_{\\mathrm{SOC}}\\,\\mathbf{L}\\cdot\\mathbf{S}\">\\hat{H}_{\\mathrm{SOC}} = \\frac{\\hbar}{4 m_0^2 c^2}\\left(\\nabla V_{\\mathrm{eff}} \\times \\hat{\\mathbf{p}}\\right)\\cdot \\boldsymbol{\\sigma} \\;\\approx\\; \\lambda_{\\mathrm{SOC}}\\,\\mathbf{L}\\cdot\\mathbf{S}</div><div class=\"dft-eq-num\">(12.1)</div></div><div class=\"dft-eq-note\">Two symmetries compete: <strong>Time-Reversal Symmetry (TRS)</strong> forces $E_\\uparrow(\\mathbf{k}) = E_\\downarrow(-\\mathbf{k})$, while <strong>Inversion Symmetry (IS)</strong> forces $E_\\sigma(\\mathbf{k}) = E_\\sigma(-\\mathbf{k})$. When BOTH hold (e.g. Si, graphene), bands stay spin-degenerate everywhere; breaking IS lifts spin degeneracy without any net magnetism!</div></div><h3>12.2 Bychkov–Rashba Effect, $\\alpha_R$ &amp; 2D Helical Spin Textures</h3><p>When broken inversion symmetry creates an out-of-plane surface/Janus electric field $E_z\\hat{\\mathbf{z}}$, parabolic band edges split laterally into two spin-polarized concentric branches governed by the <strong>Rashba Hamiltonian</strong>:</p><div class=\"dft-eq-box\" data-eqnum=\"12.2\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\hat{H}_{\\mathrm{R}}(\\mathbf{k}) = \\alpha_{\\mathrm{R}}\\left(\\boldsymbol{\\sigma}\\times\\mathbf{k}\\right)\\cdot\\hat{\\mathbf{z}}, \\qquad E_{\\pm}(\\mathbf{k}) = \\frac{\\hbar^2 k^2}{2m^*} \\pm \\alpha_{\\mathrm{R}}\\,k, \\qquad \\alpha_{\\mathrm{R}} = \\frac{2E_{\\mathrm{R}}}{k_{\\mathrm{R}}}\\;[\\mathrm{eV}\\!\\cdot\\!\\text{Å}]\">\\hat{H}_{\\mathrm{R}}(\\mathbf{k}) = \\alpha_{\\mathrm{R}}\\left(\\boldsymbol{\\sigma}\\times\\mathbf{k}\\right)\\cdot\\hat{\\mathbf{z}}, \\qquad E_{\\pm}(\\mathbf{k}) = \\frac{\\hbar^2 k^2}{2m^*} \\pm \\alpha_{\\mathrm{R}}\\,k, \\qquad \\alpha_{\\mathrm{R}} = \\frac{2E_{\\mathrm{R}}}{k_{\\mathrm{R}}}\\;[\\mathrm{eV}\\!\\cdot\\!\\text{Å}]</div><div class=\"dft-eq-num\">(12.2)</div></div><div class=\"dft-eq-note\">Look visually at the split parabola: $k_R$ is the lateral momentum offset of the shifted minimum from $\\Gamma$, and $E_R$ is its vertical energy drop! Outer and inner Fermi contours carry <strong>opposite tangential chiral spin textures</strong> ($\\mathbf{S}(\\mathbf{k}) \\perp \\mathbf{k}$), suppressing backscattering.</div></div><div class=\"dft-diagram-wrap\">\n              <svg viewBox=\"0 0 860 165\" width=\"100%\" height=\"165\" role=\"img\" aria-label=\"Rashba Spin Splitting and K/Kprime Spin-Valley Diagram\">\n                <rect x=\"14\" y=\"12\" width=\"405\" height=\"142\" rx=\"8\" fill=\"#f8fafc\" stroke=\"#cbd5e1\" stroke-width=\"1.2\"/>\n                <text x=\"216\" y=\"30\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" fill=\"#0f172a\">Rashba Split Around &Gamma;: &alpha;_R = 2E_R / k_R</text>\n                <line x1=\"45\" y1=\"74\" x2=\"388\" y2=\"74\" stroke=\"#94a3b8\" stroke-width=\"1\" stroke-dasharray=\"3 3\"/>\n                <line x1=\"216\" y1=\"38\" x2=\"216\" y2=\"142\" stroke=\"#475569\" stroke-width=\"1.1\" stroke-dasharray=\"4 3\"/>\n                <path d=\"M 85 45 Q 165 162 246 74 Q 290 36 335 45\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.2\"/>\n                <path d=\"M 97 45 Q 142 36 186 74 Q 267 162 347 45\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.2\"/>\n                <line x1=\"216\" y1=\"120\" x2=\"257\" y2=\"120\" stroke=\"#0f172a\" stroke-width=\"1.4\"/>\n                <text x=\"236\" y=\"133\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"700\" fill=\"#0f172a\">k_R</text>\n                <line x1=\"262\" y1=\"74\" x2=\"262\" y2=\"118\" stroke=\"#059669\" stroke-width=\"1.6\"/>\n                <text x=\"278\" y=\"99\" font-size=\"9.5\" font-weight=\"800\" fill=\"#047857\">E_R</text>\n                <text x=\"216\" y=\"148\" text-anchor=\"middle\" font-size=\"9.5\" fill=\"#475569\">&Gamma;</text>\n\n                <rect x=\"438\" y=\"12\" width=\"408\" height=\"142\" rx=\"8\" fill=\"#f8fafc\" stroke=\"#cbd5e1\" stroke-width=\"1.2\"/>\n                <text x=\"642\" y=\"30\" text-anchor=\"middle\" font-size=\"11.5\" font-weight=\"800\" fill=\"#0f172a\">Valley-Contrasting Splitting at K vs. K&prime;</text>\n                <line x1=\"468\" y1=\"90\" x2=\"818\" y2=\"90\" stroke=\"#94a3b8\" stroke-width=\"1\" stroke-dasharray=\"3 3\"/>\n                <path d=\"M 495 138 Q 535 90 575 138\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.2\"/>\n                <path d=\"M 495 148 Q 535 106 575 148\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.2\"/>\n                <text x=\"535\" y=\"75\" text-anchor=\"middle\" font-size=\"10.5\" font-weight=\"800\" fill=\"#1d4ed8\">Valley K (&uarr; top, +&Omega;_z)</text>\n                <path d=\"M 708 138 Q 748 90 788 138\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.2\"/>\n                <path d=\"M 708 148 Q 748 106 788 148\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.2\"/>\n                <text x=\"748\" y=\"75\" text-anchor=\"middle\" font-size=\"10.5\" font-weight=\"800\" fill=\"#b91c1c\">Valley K&prime; (&darr; top, -&Omega;_z)</text>\n                <text x=\"642\" y=\"120\" text-anchor=\"middle\" font-size=\"9.5\" font-weight=\"700\" fill=\"#0f172a\">&Delta;E_VBM (150–450 meV)</text>\n              </svg>\n            </div><h3>12.3 Berry Curvature $\\Omega_z(\\mathbf{k})$ (Wannier90) &amp; Spin–Valley Physics ($K/K'$)</h3><p>Just as real-space magnetic fields bend charged particles, geometric <strong>Berry Curvature $\\Omega_z(\\mathbf{k})$</strong> acts as an effective <em>momentum-space magnetic field</em> bending Bloch wavepackets transversely (Anomalous &amp; Valley Hall Effects), computed smoothly across the FBZ via Wannier90 or Kubo sums:</p><div class=\"dft-eq-box\" data-eqnum=\"12.3\"><div class=\"dft-eq-inner\"><div class=\"dft-eq-math\" data-tex=\"\\Omega_{n,z}(\\mathbf{k}) = -2\\,\\mathrm{Im}\\sum_{m \\neq n}\\frac{\\left\\langle u_{n\\mathbf{k}}\\middle|\\hat{v}_x\\middle|u_{m\\mathbf{k}}\\right\\rangle\\left\\langle u_{m\\mathbf{k}}\\middle|\\hat{v}_y\\middle|u_{n\\mathbf{k}}\\right\\rangle}{\\left(\\varepsilon_{n\\mathbf{k}}-\\varepsilon_{m\\mathbf{k}}\\right)^2}, \\qquad \\Omega_z(-\\mathbf{k}) = -\\Omega_z(\\mathbf{k})\\;(\\mathrm{TRS})\">\\Omega_{n,z}(\\mathbf{k}) = -2\\,\\mathrm{Im}\\sum_{m \\neq n}\\frac{\\left\\langle u_{n\\mathbf{k}}\\middle|\\hat{v}_x\\middle|u_{m\\mathbf{k}}\\right\\rangle\\left\\langle u_{m\\mathbf{k}}\\middle|\\hat{v}_y\\middle|u_{n\\mathbf{k}}\\right\\rangle}{\\left(\\varepsilon_{n\\mathbf{k}}-\\varepsilon_{m\\mathbf{k}}\\right)^2}, \\qquad \\Omega_z(-\\mathbf{k}) = -\\Omega_z(\\mathbf{k})\\;(\\mathrm{TRS})</div><div class=\"dft-eq-num\">(12.3)</div></div><div class=\"dft-eq-note\">In non-centrosymmetric hexagonal 2D layers (e.g. 2H-MoS<sub>2</sub>, WS<sub>2</sub>, Janus MoSSe), $K$ and $K'$ corners are time-reversal partners with identical energies but <strong>opposite out-of-plane spin polarizations ($S_z$)</strong> and <strong>opposite Berry curvatures ($\\pm\\Omega_z$)</strong>—allowing circularly polarized light ($\\sigma^+/\\sigma^-$) to address valleys selectively! Applying a perpendicular Zeeman field or magnetic substrate breaks $K/K'$ valley degeneracy ($E_K \\neq E_{K'}$).</div></div><div class=\"dft-callout dft-callout-work\"><div class=\"dft-callout-title\">&#129518; Worked Numerical Example &mdash; Calculating Rashba Parameter α_R From a SOC Band Curve</div><div class=\"dft-callout-body\"><p>In a polar 2D Rashba semiconductor near $\\Gamma$, if spin-split minima shift by $k_R = 0.048\\,\\text{Å}^{-1}$ and drop by $E_R = 0.036\\,\\mathrm{eV}$ ($36\\,\\mathrm{meV}$) relative to the crossing at $\\Gamma$: $\\alpha_R = 2E_R / k_R = 2(0.036) / 0.048 = \\mathbf{1.50\\,\\mathrm{eV}\\!\\cdot\\!\\text{Å}}$, comparable to classic BiTeI / Au(111) spintronic surfaces!</p></div></div><div class=\"dft-callout dft-callout-warn\"><div class=\"dft-callout-title\">&#9888;&#65039; Common Pitfalls &amp; Practical Rules &mdash; SOC & Wannier90 Checklist</div><div class=\"dft-callout-body\"><ul><li><strong>Using scalar-relativistic pseudopotentials when turning on SOC:</strong> Non-collinear spin–orbit runs must use fully relativistic ($j$-dependent) pseudopotentials; otherwise $L\\cdot S$ matrix elements vanish!</li><li><strong>Evaluating valley splitting at wrong high-symmetry corners:</strong> Always trace a path passing directly through BOTH inequivalent $K(1/3,1/3,0)$ AND $K'(-1/3,-1/3,0)$ so time-reversal spin flip and Zeeman valley breaking are resolved clearly!</li></ul></div></div><div class=\"dft-lab-box\"><div class=\"dft-lab-head\"><div><div class=\"dft-lab-eyebrow\">HANDS-ON PRACTICE ON THIS WEBSITE</div><div class=\"dft-lab-title\">&#129514; Analyze Rashba α_R, 2D Spin Texture, Berry Ω_z & K/K' Valley Splitting Live</div></div><div class=\"dft-lab-btns\"><button type=\"button\" class=\"btn btn-primary btn-sm\" onclick=\"openCastepToolFromLecture('post-data:rashba')\">&#128640; Open Post-Data Rashba & Berry &rarr;</button><button type='button' class='btn btn-outline btn-sm' onclick=\"openCastepToolFromLecture('post-data:valley')\">&#9889; Open Post-Data Spin &amp; Valley</button></div></div><div class=\"dft-lab-body\"><ol class='dft-steps'><li>Open <strong>Field &amp; Param Post-Processing &rarr; &#127744; 2. Rashba &amp; &Omega;<sub>z</sub></strong> to inspect SOC/non-collinear band crossings, extract exact $E_R, k_R, \\alpha_R$, plot 2D spin textures ($S_x, S_y, S_z$) across the First Brillouin Zone, and overlay Wannier90 Berry curvature $\\Omega_z(\\mathbf{k})$!</li><li>Then open <strong>&#9889; 3. Spin &amp; Valley</strong> to measure VBM/CBM valley splitting $\\Delta E_{\\mathrm{val}}$ at $K$ vs. $K'$, net valley polarization across E-field/strain, and Zeeman valley breaking!</li></ol></div></div>",
    "references": [
      {
        "authors": "Y. A. Bychkov & E. I. Rashba",
        "title": "Properties of a 2D Electron Gas with Lifted Spectral Degeneracy",
        "venue": "JETP Lett. 39, 78–81",
        "year": "1984",
        "doi": ""
      },
      {
        "authors": "D. Xiao, G.-B. Liu, W. Feng, X. Xu & W. Yao",
        "title": "Coupled Spin and Valley Physics in Monolayers of MoS2 and Other Group-VI Dichalcogenides",
        "venue": "Phys. Rev. Lett. 108, 196802",
        "year": "2012",
        "doi": "10.1103/PhysRevLett.108.196802"
      },
      {
        "authors": "D. Xiao, M.-C. Chang & Q. Niu",
        "title": "Berry Phase Effects on Electronic Properties",
        "venue": "Rev. Mod. Phys. 82, 1959–2007",
        "year": "2010",
        "doi": "10.1103/RevModPhys.82.1959"
      },
      {
        "authors": "G. Pizzi et al.",
        "title": "Wannier90 as a Community Code: New Features and Applications",
        "venue": "J. Phys.: Condens. Matter 32, 165902",
        "year": "2020",
        "doi": "10.1088/1361-648X/ab51ff"
      }
    ],
    "quiz": {
      "title": "Lecture 12 Mastery Check: SOC, Rashba Splitting, Spin–Valley & Berry Curvature",
      "durationMinutes": 10,
      "passingPct": 70,
      "questions": [
        {
          "prompt": "Why must <strong>spatial inversion symmetry</strong> be broken alongside Spin–Orbit Coupling (SOC) for non-magnetic spin band splitting $E_\\uparrow(\\mathbf{k}) \\neq E_\\downarrow(\\mathbf{k})$ to appear?",
          "options": [
            "If both Time-Reversal ($\\mathbf{k}\\to -\\mathbf{k}$, spin flips) and Inversion ($\\mathbf{k}\\to -\\mathbf{k}$, spin stays fixed) hold, every $\\mathbf{k}$-point remains twofold Kramers spin-degenerate",
            "Inversion symmetry destroys all atomic mass",
            "SOC equals zero unless cell volume doubles",
            "Metals cannot break inversion symmetry"
          ],
          "correctIndex": 0,
          "explanation": "Combining TRS and IS guarantees $E_\\uparrow(\\mathbf{k}) = E_\\downarrow(-\\mathbf{k}) = E_\\downarrow(\\mathbf{k})$ identically at every wavevector."
        },
        {
          "prompt": "Approximately how does atomic Spin–Orbit Coupling strength scale with nuclear charge $Z$?",
          "options": [
            "Roughly as $Z^4$ (strongest in heavy elements such as Bi, W, Pb, Te, I)",
            "Inversely as $1/Z^2$",
            "Independent of atomic species",
            "Only hydrogen shows SOC"
          ],
          "correctIndex": 0,
          "explanation": "Relativistic $\\nabla V\\times \\mathbf{p}$ gradients near heavy nuclei scale strongly with atomic number (~$Z^4$), making Bi/W monolayers exhibit huge splittings."
        },
        {
          "prompt": "Given Rashba momentum shift $k_R$ and Rashba splitting energy barrier $E_R$ near $\\Gamma$, what is the standard formula for Rashba parameter $\\alpha_R$?",
          "options": [
            "$\\alpha_{\\mathrm{R}} = 2 E_{\\mathrm{R}} / k_{\\mathrm{R}}$ (in eV$\\cdot$Å)",
            "$\\alpha_{\\mathrm{R}} = E_{\\mathrm{R}} \\cdot k_{\\mathrm{R}}^2$",
            "$\\alpha_{\\mathrm{R}} = k_{\\mathrm{R}} / (2 E_{\\mathrm{R}})$",
            "$\\alpha_{\\mathrm{R}} = E_g / M_{\\mathrm{tot}}$"
          ],
          "correctIndex": 0,
          "explanation": "Minimizing $E_-(k) = \\frac{\\hbar^2 k^2}{2m^*} - \\alpha_{\\mathrm{R}} k$ gives $k_{\\mathrm{R}} = m^*\\alpha_{\\mathrm{R}}/\\hbar^2$ and $E_{\\mathrm{R}} = \\frac{1}{2}\\alpha_{\\mathrm{R}} k_{\\mathrm{R}}$, hence $\\alpha_{\\mathrm{R}} = 2E_{\\mathrm{R}}/k_{\\mathrm{R}}$."
        },
        {
          "prompt": "What characteristic geometry does the 2D in-plane spin vector $\\mathbf{S}(\\mathbf{k})$ follow around an ideal Rashba Fermi circle?",
          "options": [
            "Helical tangential spin-momentum locking perpendicular to $\\mathbf{k}$ ($\\mathbf{S} \\perp \\mathbf{k}$), with opposite winding directions on inner vs. outer branches",
            "All spins align strictly along $+z$ identically",
            "Spins point randomly with thermal time",
            "Zero spin projection everywhere"
          ],
          "correctIndex": 0,
          "explanation": "The Rashba term $(\\boldsymbol{\\sigma}\\times\\mathbf{k})\\cdot\\hat{\\mathbf{z}} = \\sigma_x k_y - \\sigma_y k_x$ locks spins tangentially perpendicular to crystal momentum."
        },
        {
          "prompt": "How does Berry curvature $\\Omega_z(\\mathbf{k})$ enter semiclassical electron transport across a crystal?",
          "options": [
            "It acts as a momentum-space magnetic field generating an anomalous transverse velocity $\\mathbf{v}_\\perp \\propto \\mathbf{E} \\times \\mathbf{\\Omega}(\\mathbf{k})$",
            "It lowers zero-point vibrational enthalpy",
            "It eliminates effective mass",
            "It converts direct gaps to indirect gaps"
          ],
          "correctIndex": 0,
          "explanation": "Berry curvature bends Bloch electron trajectories perpendicular to applied electric fields without an external magnet, driving Anomalous and Valley Hall currents."
        },
        {
          "prompt": "In a non-magnetic Time-Reversal-Symmetric (TRS) crystal such as monolayer 2H-MoS$_2$, how do Berry curvatures compare between $K$ and $K'$ valleys?",
          "options": [
            "Equal in magnitude and strictly opposite in sign: $\\Omega_z(K') = -\\Omega_z(K)$",
            "Identical both in magnitude and sign",
            "Strictly zero at both valleys",
            "Undefined outside $z$ vacuum"
          ],
          "correctIndex": 0,
          "explanation": "Time-reversal symmetry enforces $\\Omega_z(-\\mathbf{k}) = -\\Omega_z(\\mathbf{k})$, causing electrons in $K$ and $K'$ to deflect to opposite edges (Valley Hall Effect)."
        },
        {
          "prompt": "Why do $K$ and $K'$ valence band edges in inversion-broken 2H-TMDC monolayers exhibit opposite out-of-plane spin splitting ($S_z > 0$ at $K$, $S_z < 0$ at $K'$)?",
          "options": [
            "Broken in-plane inversion + strong transition-metal $d$-orbital SOC locked by Time-Reversal Symmetry between $K$ and $-K = K'$",
            "Because Mo atoms are ferromagnetic in bulk",
            "Because vacuum thickness exceeds 20 Å",
            "Due to acoustic phonon scattering"
          ],
          "correctIndex": 0,
          "explanation": "Broken mirror symmetry along $a\\leftrightarrow -a$ lifts degeneracy at $K/K'$, while TRS flips spin sign cleanly between $K$ and $K'$ (spin-valley locking)."
        },
        {
          "prompt": "What happens to valley energies $E_K$ and $E_{K'}$ when you break Time-Reversal Symmetry via a perpendicular magnetic field or magnetic substrate proximity?",
          "options": [
            "Valley degeneracy lifts ($E_K \\neq E_{K'}$), inducing measurable valley splitting $\\Delta E_{KK'}$",
            "$K$ and $K'$ remain rigidly identical",
            "The band gap doubles to infinity",
            "All electrons become spin-unpolarized"
          ],
          "correctIndex": 0,
          "explanation": "Because $K$ and $K'$ carry opposite spin and orbital magnetic moments, breaking TRS lifts their energy equivalence via valley Zeeman coupling."
        },
        {
          "prompt": "Which post-processing methodology interpolates dense Brillouin-zone meshes seamlessly to compute Wannier90 Berry curvature hotspots $\\Omega_z(\\mathbf{k})$ cleanly?",
          "options": [
            "Maximally Localized Wannier Functions (MLWF) tight-binding Hamiltonian from <code>*.chk</code> / <code>*_hr.dat</code>",
            "Classical Lennard-Jones MD spheres",
            "Mulliken vacuum integration",
            "Tauc direct absorption extrapolation"
          ],
          "correctIndex": 0,
          "explanation": "Wannier90 converts coarse DFT wavefunctions into exponentially localized tight-binding hopping matrices for ultra-dense $\\Omega_z(\\mathbf{k})$ evaluation."
        },
        {
          "prompt": "Which two Post-Data Processing tabs on this website inspect SOC Rashba parameters ($\\alpha_R$), 2D spin textures, Wannier90 $\\Omega_z$, and $K/K'$ valley splitting?",
          "options": [
            "2. Rashba & Ωz AND 3. Spin & Valley",
            "1. Distances AND 5. Optics",
            "4. Polar & FE only",
            "Research &rarr; Lab Logbook"
          ],
          "correctIndex": 0,
          "explanation": "Post-Data Tab 2 resolves Rashba splitting, spin textures, and Wannier90 Berry curvature, while Tab 3 quantifies $K/K'$ spin-valley splitting."
        }
      ]
    }
  }
];

  window.DFT_THEORY_DEFAULT_LECTURES = cloneJson(DEFAULT_LECTURES);

  function normalizeQuizQuestion(item, idx) {
    if (!item || typeof item !== "object") return null;
    const prompt = String(item.prompt || "").trim();
    if (!prompt) return null;
    let opts = Array.isArray(item.options) ? item.options.map(o => String(o || "").trim()).filter(Boolean) : [];
    while (opts.length < 4) opts.push(`Option ${opts.length + 1}`);
    if (opts.length > 6) opts = opts.slice(0, 6);
    const ci = Number.isInteger(item.correctIndex) ? item.correctIndex : parseInt(item.correctIndex || "0", 10);
    const correctIndex = (!isNaN(ci) && ci >= 0 && ci < opts.length) ? ci : 0;
    return {
      id: String(item.id || `q_${idx + 1}`),
      prompt,
      options: opts,
      correctIndex,
      explanation: String(item.explanation || "").trim()
    };
  }

  function normalizeQuizConfig(quizObj, lecId, lecNum, defaultQuiz) {
    const base = defaultQuiz || { title: `Lecture ${lecNum} Mastery Check`, durationMinutes: 10, passingPct: 70, questions: [] };
    if (!quizObj || typeof quizObj !== "object") return cloneJson(base);
    const dur = Math.max(1, Math.min(180, parseInt(quizObj.durationMinutes || base.durationMinutes || 10, 10) || 10));
    const pass = Math.max(10, Math.min(100, parseInt(quizObj.passingPct || base.passingPct || 70, 10) || 70));
    const qsRaw = Array.isArray(quizObj.questions) ? quizObj.questions : base.questions;
    const questions = qsRaw.map((item, i) => normalizeQuizQuestion(item, i)).filter(Boolean);
    return {
      title: String(quizObj.title || base.title || `Lecture ${lecNum} Mastery Check`).trim(),
      durationMinutes: dur,
      passingPct: pass,
      questions: questions.length ? questions : cloneJson(base.questions || [])
    };
  }

  // =========================================================================
  // PERSISTENCE LAYER (STATE.dftLectures + localStorage + GitHub data.json)
  // =========================================================================
  function normalizeLecturesArray(arr) {
    if (!Array.isArray(arr) || !arr.length) return cloneJson(DEFAULT_LECTURES);
    const defQuizById = new Map(DEFAULT_LECTURES.map(d => [d.id, d.quiz]));
    return arr
      .filter(l => l && typeof l === "object" && (l.id || l.title))
      .map((l, idx) => {
        const num = idx + 1;
        const id = String(l.id || `lec_${num}_${Date.now()}`).trim();
        const rawShort = String(l.shortTab || `L${num}: Topic ${num}`).trim();
        const cleanShort = rawShort.replace(/^L\d+:\s*/i, "");
        const toolPane = String(l.toolPane || "electronic").trim();
        const bodyHtml = typeof l.contentHtml === "string"
          ? l.contentHtml
          : (typeof l.html === "function" ? l.html() : String(l.html || ""));
        const refs = Array.isArray(l.references)
          ? l.references
              .filter(r => r && (r.title || r.authors))
              .map(r => ({
                authors: String(r.authors || "").trim(),
                title: String(r.title || "").trim(),
                venue: String(r.venue || "").trim(),
                year: String(r.year || "").trim(),
                doi: String(r.doi || "").trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
              }))
          : [];
        const fallbackQ = defQuizById.get(id) || null;
        return {
          id,
          num,
          shortTab: `L${num}: ${cleanShort}`,
          level: String(l.level || "Intermediate").trim(),
          levelClass: ["basic", "interm", "adv", "cap"].includes(l.levelClass) ? l.levelClass : "interm",
          readTime: String(l.readTime || "15 min").trim(),
          toolPane,
          toolName: String(l.toolName || TOOL_META_MAP[toolPane] || "Data Analysis").trim(),
          title: String(l.title || `Lecture ${num}: Untitled DFT Topic`).trim(),
          subtitle: String(l.subtitle || "").trim(),
          author: String(l.author || getDefaultLectureAuthor()).trim(),
          affiliation: String(l.affiliation || getDefaultLectureAffiliation()).trim(),
          updatedAt: String(l.updatedAt || DEFAULT_UPDATED_AT).trim(),
          keywords: String(l.keywords || "").trim(),
          objectives: Array.isArray(l.objectives)
            ? l.objectives.map(x => String(x || "").trim()).filter(Boolean)
            : [],
          contentHtml: bodyHtml,
          references: refs,
          quiz: normalizeQuizConfig(l.quiz, id, num, fallbackQ)
        };
      });
  }

  function migrateLegacyLecturesIfNeeded() {
    try {
      if (localStorage.getItem(STORAGE_KEY)) return null;
      const legacyBuiltinIds = new Set(["lec1","lec2","lec3","lec4","lec5","lec6","lec7","lec8","lec9","lec10","lec11","lec12"]);
      for (const lkey of LEGACY_KEYS) {
        const legacyRaw = localStorage.getItem(lkey);
        if (!legacyRaw) continue;
        const parsed = JSON.parse(legacyRaw);
        if (!Array.isArray(parsed) || !parsed.length) continue;
        // Preserve any admin-added custom lectures & existing quiz overrides while upgrading built-in lectures cleanly to v4!
        const customExtras = parsed.filter(l => l && l.id && !legacyBuiltinIds.has(l.id));
        const customQuizzes = new Map(parsed.filter(l => l && l.id && l.quiz).map(l => [l.id, l.quiz]));
        const upgraded = cloneJson(DEFAULT_LECTURES).map(d => {
          if (customQuizzes.has(d.id)) d.quiz = normalizeQuizConfig(customQuizzes.get(d.id), d.id, d.num, d.quiz);
          return d;
        });
        return [...upgraded, ...customExtras];
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  function getDftTheoryLectures() {
    if (typeof STATE !== "undefined" && Array.isArray(STATE.dftLectures) && STATE.dftLectures.length > 0) {
      // Ensure every lecture has valid normalized quiz config attached
      const needsQuizFix = STATE.dftLectures.some(l => !l || !l.quiz || !Array.isArray(l.quiz.questions));
      if (needsQuizFix) {
        STATE.dftLectures = normalizeLecturesArray(STATE.dftLectures);
      }
      window.DFT_THEORY_LECTURES = STATE.dftLectures;
      return STATE.dftLectures;
    }
    let loaded = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) loaded = parsed;
      }
    } catch (_) {}
    if (!loaded) {
      loaded = migrateLegacyLecturesIfNeeded();
    }
    if (!loaded && typeof STATE !== "undefined" && STATE.masterData && Array.isArray(STATE.masterData.dft_lectures) && STATE.masterData.dft_lectures.length > 0) {
      loaded = STATE.masterData.dft_lectures;
    }
    if (!loaded && Array.isArray(window._SEED_DFT_LECTURES) && window._SEED_DFT_LECTURES.length > 0) {
      loaded = window._SEED_DFT_LECTURES;
    }
    let merged = loaded ? cloneJson(loaded) : cloneJson(DEFAULT_LECTURES);
    const existingIds = new Set(merged.map(l => l && l.id).filter(Boolean));
    let addedBuiltin = false;
    DEFAULT_LECTURES.forEach(defLec => {
      if (defLec && defLec.id && !existingIds.has(defLec.id)) {
        merged.push(cloneJson(defLec));
        existingIds.add(defLec.id);
        addedBuiltin = true;
      }
    });
    const normalized = normalizeLecturesArray(merged);
    if (addedBuiltin) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized)); } catch (_) {}
    }
    if (typeof STATE !== "undefined") STATE.dftLectures = normalized;
    window.DFT_THEORY_LECTURES = normalized;
    return normalized;
  }
  window.getDftTheoryLectures = getDftTheoryLectures;

  function saveDftTheoryLectures(list, opts = {}) {
    const normalized = normalizeLecturesArray(list);
    if (typeof STATE !== "undefined") {
      STATE.dftLectures = normalized;
      if (!STATE.masterData) STATE.masterData = {};
      STATE.masterData.dft_lectures = cloneJson(normalized);
    }
    window._SEED_DFT_LECTURES = cloneJson(normalized);
    window.DFT_THEORY_LECTURES = normalized;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch (_) {}
    if (!opts.skipDbSave && typeof saveStaticDb === "function") {
      try { saveStaticDb({ reason: opts.reason || "DFT Curriculum & Quiz Update" }); } catch (_) {}
    }
    initDashboardDftCard();
    if (!opts.skipRender) {
      renderDftTheoryTab(opts.focusId || _activeLectureId, true);
    }
    return normalized;
  }
  window.saveDftTheoryLectures = saveDftTheoryLectures;

  function isAdminAuthorized() {
    if (typeof isStrictAdminSession === "function") {
      return isStrictAdminSession();
    }
    return Boolean(typeof STATE !== "undefined" && STATE.auth && STATE.auth.isAdmin && !STATE.adminPreviewUserEmail);
  }

  function notifyUser(msg, type = "success") {
    if (typeof showToast === "function") {
      showToast(msg, type);
    } else {
      console.log(`[DFT Theory] ${msg}`);
    }
  }

  window.DFT_THEORY_LECTURES = getDftTheoryLectures();

  // =========================================================================
  // INTERACTIVE LECTURE CONTROLLER (Sub-Tabs, KaTeX, References, Search)
  // =========================================================================
  let _activeLectureId = "lec1";
  let _editingLectureId = null;
  let _editorMode = "split"; // "visual" | "split" | "code"
  let _syncingEditor = false;
  let _visualSyncTimer = null;
  let _codeSyncTimer = null;
  let _savedVisualRange = null;
  let _eqBuilderTargetNode = null;

  let _sectionsObserver = null;

  // =========================================================================
  // PER-LECTURE PERMANENT DEEP-LINK URL, COPY LINK & SHARE MENU
  // =========================================================================
  function getDftLectureShareUrl(lecId, sectionId = "") {
    const id = String(lecId || _activeLectureId || "lec1").trim();
    const base = `${window.location.origin}${window.location.pathname}`;
    const slug = (typeof TAB_URL_SLUGS !== "undefined" && TAB_URL_SLUGS["dft-theory"]) ? TAB_URL_SLUGS["dft-theory"] : "theory-tools/dft-theory";
    const url = `${base}?tab=${slug}&lecture=${encodeURIComponent(id)}`;
    return sectionId ? `${url}#${encodeURIComponent(sectionId)}` : url;
  }
  window.getDftLectureShareUrl = getDftLectureShareUrl;

  function resolveDftLectureId(rawToken) {
    const token = String(rawToken || "").trim();
    if (!token) return null;
    const lectures = getDftTheoryLectures();
    // Exact ID match (e.g. "lec6" or "lec_1795...")
    const byId = lectures.find(l => String(l.id).toLowerCase() === token.toLowerCase());
    if (byId) return byId.id;
    // Redirect legacy lec11 Stoner deep links cleanly to lec10
    if (/^lec11$/i.test(token)) {
      const l10 = lectures.find(l => l.id === "lec10");
      if (l10) return l10.id;
    }
    // Numeric shorthand match (e.g. "?lecture=6" or "lecture6" or "l6")
    const numMatch = token.match(/^(?:lec(?:ture)?|l)?(\d+)$/i);
    if (numMatch) {
      const n = parseInt(numMatch[1], 10);
      const byNum = lectures.find(l => l.num === n) || lectures[n - 1];
      if (byNum) return byNum.id;
    }
    return null;
  }

  function extractDftLectureFromUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const qLec = params.get("lecture") || params.get("lec");
      const hashRaw = (window.location.hash || "").replace(/^#/, "");
      let lecToken = qLec || "";
      let sectionId = "";

      if (hashRaw) {
        if (hashRaw.startsWith("dft-sec-")) {
          sectionId = decodeURIComponent(hashRaw);
        } else if (/^lecture[=\-_]/i.test(hashRaw)) {
          lecToken = lecToken || decodeURIComponent(hashRaw.replace(/^lecture[=\-_]/i, ""));
        }
      }
      const lecId = resolveDftLectureId(lecToken);
      if (!lecId) return null;
      return { lecId, sectionId };
    } catch (_) {
      return null;
    }
  }
  window.extractDftLectureFromUrl = extractDftLectureFromUrl;

  function syncUrlWithDftLecture(lecId, sectionId = "") {
    try {
      const tabEl = document.getElementById("tab-dft-theory");
      if (!tabEl || !tabEl.classList.contains("active")) return;
      const urlObj = new URL(window.location.href);
      const slug = (typeof TAB_URL_SLUGS !== "undefined" && TAB_URL_SLUGS["dft-theory"]) ? TAB_URL_SLUGS["dft-theory"] : "theory-tools/dft-theory";
      urlObj.searchParams.set("tab", slug);
      urlObj.searchParams.set("lecture", lecId);
      urlObj.searchParams.delete("article");
      urlObj.searchParams.delete("structure");
      const newHash = sectionId ? `#${encodeURIComponent(sectionId)}` : "";
      const qs = (typeof formatCleanQueryString === "function") ? formatCleanQueryString(urlObj) : urlObj.searchParams.toString().replace(/%2F/gi, "/");
      const nextUrl = `${urlObj.pathname}?${qs}${newHash}`;
      window.history.replaceState({ tabId: "dft-theory", dftLectureId: lecId }, "", nextUrl);
    } catch (_) {}
  }
  window.syncUrlWithDftLecture = syncUrlWithDftLecture;

  function clearDftLectureUrlParam() {
    try {
      const urlObj = new URL(window.location.href);
      if (!urlObj.searchParams.has("lecture") && !(window.location.hash || "").startsWith("#dft-sec-")) return;
      urlObj.searchParams.delete("lecture");
      const qs = (typeof formatCleanQueryString === "function") ? formatCleanQueryString(urlObj) : urlObj.searchParams.toString().replace(/%2F/gi, "/");
      const keepHash = (window.location.hash || "").startsWith("#dft-sec-") ? "" : window.location.hash;
      window.history.replaceState({}, "", `${urlObj.pathname}${qs ? "?" + qs : ""}${keepHash}`);
    } catch (_) {}
  }
  window.clearDftLectureUrlParam = clearDftLectureUrlParam;

  function checkAndHandleDftLectureDeepLink() {
    const info = extractDftLectureFromUrl();
    if (!info || !info.lecId) return false;
    const dftPane = document.getElementById("tab-dft-theory");
    const alreadySame = Boolean(
      dftPane && dftPane.classList.contains("active") &&
      _activeLectureId === info.lecId &&
      document.getElementById("dft-theory-root")?.children.length > 0
    );
    _activeLectureId = info.lecId;
    if (!alreadySame) {
      if (typeof switchTabByName === "function") {
        switchTabByName("dft-theory", { skipUrlSync: true });
      } else if (typeof switchTab === "function") {
        switchTab("dft-theory", null, { skipUrlSync: true });
      }
      renderDftTheoryTab(info.lecId, true);
    }
    if (info.sectionId) {
      setTimeout(() => scrollToDftSection(info.sectionId, info.lecId, false), alreadySame ? 40 : 220);
    }
    return true;
  }
  window.checkAndHandleDftLectureDeepLink = checkAndHandleDftLectureDeepLink;

  async function copyTextSafe(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      return true;
    } catch (_) {
      return false;
    }
  }

  async function copyDftLectureLink(lecId, btnEl = null) {
    const lectures = getDftTheoryLectures();
    const lec = lectures.find(l => l.id === lecId) || lectures[0];
    if (!lec) return;
    const url = getDftLectureShareUrl(lec.id);
    const ok = await copyTextSafe(url);
    if (ok) {
      notifyUser(`Copied direct link for Lecture ${lec.num}: ${url}`, "success");
      if (btnEl) {
        const prev = btnEl.innerHTML;
        btnEl.classList.add("is-copied");
        btnEl.innerHTML = "&#10004; Copied!";
        setTimeout(() => {
          btnEl.classList.remove("is-copied");
          btnEl.innerHTML = prev;
        }, 1800);
      }
    } else {
      notifyUser("Could not access clipboard. Copy the link from the address bar.", "error");
    }
    closeAllDftShareMenus();
  }
  window.copyDftLectureLink = copyDftLectureLink;

  async function copyDftLectureCitation(lecId) {
    const lectures = getDftTheoryLectures();
    const lec = lectures.find(l => l.id === lecId) || lectures[0];
    if (!lec) return;
    const author = lec.author || getDefaultLectureAuthor();
    const aff = lec.affiliation || getDefaultLectureAffiliation();
    const updated = lec.updatedAt || DEFAULT_UPDATED_AT;
    const url = getDftLectureShareUrl(lec.id);
    const plainTitle = String(lec.title || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim();
    const citation = `${author}, "${plainTitle}," DFT Theory Curriculum, ${aff} (Updated ${updated}). Available: ${url}`;
    const ok = await copyTextSafe(citation);
    notifyUser(ok ? "Copied academic lecture citation to clipboard!" : "Could not copy citation.", ok ? "success" : "error");
    closeAllDftShareMenus();
  }
  window.copyDftLectureCitation = copyDftLectureCitation;

  function shareDftLectureVia(channel, lecId) {
    const lectures = getDftTheoryLectures();
    const lec = lectures.find(l => l.id === lecId) || lectures[0];
    if (!lec) return;
    const url = getDftLectureShareUrl(lec.id);
    const plainTitle = String(lec.title || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim();
    const text = `${plainTitle} — Density Functional Theory Curriculum`;

    if (channel === "native" && navigator.share) {
      navigator.share({ title: plainTitle, text, url }).catch(() => {});
    } else if (channel === "email") {
      const subject = encodeURIComponent(plainTitle);
      const body = encodeURIComponent(`${text}\n\nRead this DFT lecture online:\n${url}`);
      window.location.href = `mailto:?subject=${subject}&body=${body}`;
    } else if (channel === "linkedin") {
      window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`, "_blank", "noopener,noreferrer");
    } else if (channel === "x") {
      window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, "_blank", "noopener,noreferrer");
    }
    closeAllDftShareMenus();
  }
  window.shareDftLectureVia = shareDftLectureVia;

  function closeAllDftShareMenus() {
    document.querySelectorAll(".dft-share-menu.open").forEach(m => m.classList.remove("open"));
  }
  window.closeAllDftShareMenus = closeAllDftShareMenus;

  function toggleDftShareMenu(event, lecId, menuId = "dft-share-menu-top") {
    if (event) event.stopPropagation();
    const menu = document.getElementById(menuId);
    if (!menu) return;
    const willOpen = !menu.classList.contains("open");
    closeAllDftShareMenus();
    if (willOpen) {
      const urlEl = menu.querySelector(".dft-share-url-preview");
      if (urlEl) urlEl.textContent = getDftLectureShareUrl(lecId);
      menu.classList.add("open");
    }
  }
  window.toggleDftShareMenu = toggleDftShareMenu;

  document.addEventListener("click", (ev) => {
    if (!ev.target.closest(".dft-share-wrap")) {
      closeAllDftShareMenus();
    }
  });

  // =========================================================================
  // NATURE / SPRINGER-STYLE STICKY SECTIONS SIDEBAR & SCROLLSPY
  // =========================================================================
  function scrollToDftSection(secId, lecId = null, updateHash = true) {
    const target = document.getElementById(secId);
    if (!target) return;
    const header = document.querySelector(".top-app-header");
    const headerH = header ? Math.ceil(header.getBoundingClientRect().height) : 116;
    const y = target.getBoundingClientRect().top + window.scrollY - (headerH + 14);
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
    setActiveDftSectionLink(secId);
    if (updateHash) {
      syncUrlWithDftLecture(lecId || _activeLectureId, secId);
    }
    // Collapse mobile sections drawer after tap
    const mobDetails = document.querySelector(".dft-sections-mobile[open]");
    if (mobDetails) mobDetails.removeAttribute("open");
  }
  window.scrollToDftSection = scrollToDftSection;

  function setActiveDftSectionLink(secId) {
    document.querySelectorAll(".dft-sec-link").forEach(a => {
      a.classList.toggle("is-active", a.dataset.secId === secId);
    });
  }

  function buildLectureSectionsNavigation(stage, found) {
    if (_sectionsObserver) {
      try { _sectionsObserver.disconnect(); } catch (_) {}
      _sectionsObserver = null;
    }
    const contentEl = stage.querySelector(".dft-lec-content");
    const headerEl = stage.querySelector(".dft-lec-header");
    if (!contentEl || !headerEl) return;

    const sections = [];
    const overviewId = `dft-sec-${found.id}-overview`;
    headerEl.id = overviewId;
    sections.push({ id: overviewId, label: "Overview" });

    // Extract every H3 section heading automatically (excluding quiz/refs internal headings)
    const proseRoot = contentEl.querySelector("#dft-lec-body-prose") || contentEl;
    const h3s = [...proseRoot.querySelectorAll("h3")].filter(h => !h.closest(".dft-quiz-box") && !h.closest(".dft-refs-box"));
    h3s.forEach((h3, idx) => {
      const secId = `dft-sec-${found.id}-s${idx + 1}`;
      h3.id = secId;
      const cleanLabel = (h3.textContent || "").replace(/\s+/g, " ").trim();
      if (cleanLabel) {
        sections.push({ id: secId, label: cleanLabel });
      }
    });

    // Detect Hands-On Practice Lab box
    const labEl = contentEl.querySelector(".dft-lab-box");
    if (labEl) {
      const labId = `dft-sec-${found.id}-lab`;
      labEl.id = labId;
      sections.push({ id: labId, label: "Hands-on practice" });
    }

    // Detect Peer-Reviewed References box (before Assessment)
    const refsEl = contentEl.querySelector(".dft-refs-box");
    if (refsEl) {
      const refsId = `dft-sec-${found.id}-refs`;
      refsEl.id = refsId;
      sections.push({ id: refsId, label: "References" });
    }

    // Detect Interactive Timed Knowledge Quiz box below References (preserve stable #dft-quiz-container id!)
    const quizEl = contentEl.querySelector(".dft-quiz-box");
    if (quizEl) {
      const quizSecId = quizEl.id || `dft-sec-${found.id}-quiz`;
      if (!quizEl.id) quizEl.id = quizSecId;
      const qCount = Array.isArray(found.quiz?.questions) ? found.quiz.questions.length : 10;
      sections.push({ id: quizSecId, label: `Knowledge Test (${qCount} Qs)` });
    }

    const linksHtml = sections.map((sec, idx) => `
      <a href="#${escAttr(sec.id)}" class="dft-sec-link${idx === 0 ? " is-active" : ""}" data-sec-id="${escAttr(sec.id)}" onclick="event.preventDefault(); scrollToDftSection('${escAttr(sec.id)}', '${escAttr(found.id)}', true);">
        ${escHtml(sec.label)}
      </a>
    `).join("");

    const desktopList = stage.querySelector("#dft-sections-desktop-list");
    if (desktopList) desktopList.innerHTML = linksHtml;

    const mobileList = stage.querySelector("#dft-sections-mobile-list");
    if (mobileList) mobileList.innerHTML = linksHtml;

    // Setup ScrollSpy via IntersectionObserver
    if (typeof IntersectionObserver !== "undefined") {
      const observedEls = sections.map(s => document.getElementById(s.id)).filter(Boolean);
      _sectionsObserver = new IntersectionObserver((entries) => {
        const visible = entries
          .filter(e => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveDftSectionLink(visible[0].target.id);
        }
      }, {
        rootMargin: "-128px 0px -65% 0px",
        threshold: 0.01
      });
      observedEls.forEach(el => _sectionsObserver.observe(el));
    }
  }

  function openCastepToolFromLecture(paneId) {
    const raw = String(paneId || "").trim();
    if (raw.startsWith("post-data:")) {
      const sub = raw.split(":")[1] || "distances";
      if (typeof switchTabByName === "function") {
        switchTabByName("post-data");
      } else if (typeof switchTab === "function") {
        switchTab("post-data");
      }
      setTimeout(() => {
        if (typeof switchPostDataSubTab === "function") {
          switchPostDataSubTab(sub);
        }
      }, 140);
      return;
    }
    if (typeof switchTabByName === "function") {
      switchTabByName("castep");
    } else if (typeof switchTab === "function") {
      switchTab("castep");
    }
    if (raw) {
      setTimeout(() => {
        if (typeof switchCastepStagePane === "function") {
          switchCastepStagePane(raw);
        }
      }, 140);
    }
  }
  window.openCastepToolFromLecture = openCastepToolFromLecture;

  function openDftTheoryLecture(lecId) {
    const lectures = getDftTheoryLectures();
    const fallbackId = lectures[0] ? lectures[0].id : "lec1";
    const chosenId = lecId || fallbackId;
    _activeLectureId = chosenId;
    if (typeof switchTabByName === "function") {
      switchTabByName("dft-theory");
    } else if (typeof switchTab === "function") {
      switchTab("dft-theory");
    }
    renderDftTheoryTab(chosenId, true);
  }
  window.openDftTheoryLecture = openDftTheoryLecture;

  function buildReferencesHtml(refs) {
    if (!Array.isArray(refs) || !refs.length) return "";
    const items = refs.map((r, i) => {
      const doiClean = String(r.doi || "").trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
      const doiBadge = doiClean
        ? ` <a class="dft-doi-pill" href="https://doi.org/${encodeURI(doiClean)}" target="_blank" rel="noopener noreferrer" title="Open official DOI record">DOI: ${escHtml(doiClean)} &#8599;</a>`
        : "";
      const venuePart = r.venue ? ` <em>${escHtml(r.venue)}</em>` : "";
      const yearPart = r.year ? ` (${escHtml(r.year)}).` : ".";
      return `<li class="dft-ref-item"><span class="dft-ref-idx">[${i + 1}]</span><div class="dft-ref-text"><strong>${escHtml(r.authors)}</strong>, &ldquo;${escHtml(r.title)},&rdquo;${venuePart}${yearPart}${doiBadge}</div></li>`;
    }).join("");
    return `
      <section class="dft-refs-box" aria-label="Peer-Reviewed References">
        <div class="dft-refs-head">
          <span>&#128218; Peer-Reviewed References &amp; Further Reading</span>
          <span class="dft-refs-count">${refs.length} ${refs.length === 1 ? "Citation" : "Citations"}</span>
        </div>
        <ol class="dft-refs-list">${items}</ol>
      </section>
    `;
  }

  function switchDftLecture(lecId, shouldScroll = true) {
    const lectures = getDftTheoryLectures();
    const found = lectures.find(l => l.id === lecId) || lectures[0];
    if (!found) return;
    _activeLectureId = found.id;

    const idxNow = lectures.findIndex(l => l.id === found.id);
    document.querySelectorAll(".dft-lec-tab").forEach(btn => {
      const isAct = btn.dataset.lec === found.id;
      btn.classList.toggle("active", isAct);
      if (isAct) {
        const rail = document.getElementById("dft-lec-rail");
        if (rail && rail.scrollWidth > rail.clientWidth + 4) {
          if (idxNow <= 0) {
            rail.scrollLeft = 0;
          } else {
            const leftTarget = btn.offsetLeft - (rail.clientWidth - btn.offsetWidth) / 2;
            rail.scrollLeft = Math.max(0, leftTarget);
          }
        }
      }
    });
    document.querySelectorAll(".dft-syl-item").forEach(item => {
      item.classList.toggle("active", item.dataset.lec === found.id);
    });
    const stepCnt = document.getElementById("dft-lec-stepper-count");
    if (stepCnt) stepCnt.textContent = `${found.num} / ${lectures.length}`;
    const prevBtn = document.getElementById("dft-lec-step-prev");
    const nextBtn = document.getElementById("dft-lec-step-next");
    if (prevBtn) prevBtn.disabled = idxNow <= 0;
    if (nextBtn) nextBtn.disabled = idxNow >= lectures.length - 1;

    const stage = document.getElementById("dft-theory-lecture-stage");
    if (!stage) return;
    const idx = lectures.findIndex(l => l.id === found.id);
    const prevLec = idx > 0 ? lectures[idx - 1] : null;
    const nextLec = idx < lectures.length - 1 ? lectures[idx + 1] : null;

    const objItems = (found.objectives || []).map(o => `<li>${o}</li>`).join("");
    const bodyHtml = typeof found.contentHtml === "string"
      ? found.contentHtml
      : (typeof found.html === "function" ? found.html() : "");
    const refsHtml = buildReferencesHtml(found.references);

    const shareUrl = getDftLectureShareUrl(found.id);
    const hasNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

    const buildShareDropdownHtml = (menuId) => `
      <div id="${menuId}" class="dft-share-menu" role="menu" aria-label="Share this lecture">
        <div class="dft-share-menu-head">Share Lecture ${found.num}</div>
        <div class="dft-share-url-preview" title="Direct URL for this lecture">${escHtml(shareUrl)}</div>
        <button type="button" class="dft-share-item" onclick="copyDftLectureLink('${escHtml(found.id)}')">&#128279; Copy Direct Link</button>
        <button type="button" class="dft-share-item" onclick="copyDftLectureCitation('${escHtml(found.id)}')">&#128203; Copy Academic Citation</button>
        ${hasNativeShare ? `<button type="button" class="dft-share-item" onclick="shareDftLectureVia('native', '${escHtml(found.id)}')">&#128241; Share via Device...</button>` : ""}
        <button type="button" class="dft-share-item" onclick="shareDftLectureVia('email', '${escHtml(found.id)}')">&#9993;&#65039; Share via Email</button>
        <button type="button" class="dft-share-item" onclick="shareDftLectureVia('linkedin', '${escHtml(found.id)}')">&#128188; Share on LinkedIn</button>
        <button type="button" class="dft-share-item" onclick="shareDftLectureVia('x', '${escHtml(found.id)}')">&#120143; Share on X</button>
      </div>
    `;

    stage.innerHTML = `
      <div class="dft-lec-layout">
        <div class="dft-lec-main">
          <article class="dft-lec-article">
            <header class="dft-lec-header">
              <div class="dft-lec-meta-bar">
                <div class="dft-lec-meta-row">
                  <span class="dft-level-badge dft-level-${escHtml(found.levelClass)}">Lecture ${found.num} of ${lectures.length} &bull; ${escHtml(found.level)}</span>
                  <span class="dft-meta-pill">&#9201; ${escHtml(found.readTime)} read</span>
                  <button type="button" class="dft-meta-pill dft-meta-link" onclick="openCastepToolFromLecture('${escHtml(found.toolPane)}')" title="Jump directly to the matching live module in Data Analysis">
                    &#128640; Linked Tool: ${escHtml(found.toolName)} &rarr;
                  </button>
                </div>
                <div class="dft-admin-bar strict-admin-only" role="group" aria-label="Admin Lecture Controls">
                  <button type="button" class="dft-admin-btn dft-admin-edit" onclick="openDftLectureEditorModal('${escHtml(found.id)}')" title="Edit this lecture visually or via HTML/LaTeX code">&#9999;&#65039; Edit Lecture</button>
                  <button type="button" class="dft-admin-btn" onclick="moveDftLecture('${escHtml(found.id)}', -1)" ${idx === 0 ? "disabled" : ""} title="Move lecture earlier in curriculum">&#11013;&#65039;</button>
                  <button type="button" class="dft-admin-btn" onclick="moveDftLecture('${escHtml(found.id)}', 1)" ${idx === lectures.length - 1 ? "disabled" : ""} title="Move lecture later in curriculum">&#10145;&#65039;</button>
                  <button type="button" class="dft-admin-btn dft-admin-del" onclick="deleteDftLecture('${escHtml(found.id)}')" title="Delete this lecture">&#128465;&#65039; Delete</button>
                </div>
              </div>
              <h2 class="dft-lec-title">${found.title}</h2>
              <p class="dft-lec-subtitle">${found.subtitle}</p>
              <div class="dft-byline-bar" aria-label="Lecture authorship, revision date, and share controls">
                <div class="dft-byline-info">
                  <span class="dft-byline-item">&#9997;&#65039; <strong>Compiled by:</strong> ${escHtml(found.author || getDefaultLectureAuthor())}${found.affiliation ? ` <span class="dft-byline-sep">&middot;</span> <em>${escHtml(found.affiliation)}</em>` : ""}</span>
                  <span class="dft-byline-divider">|</span>
                  <span class="dft-byline-item">&#128197; <strong>Last Updated:</strong> ${escHtml(found.updatedAt || DEFAULT_UPDATED_AT)}</span>
                </div>
                <div class="dft-byline-actions">
                  <button type="button" id="dft-copy-link-btn" class="dft-share-pill" onclick="copyDftLectureLink('${escHtml(found.id)}', this)" title="Copy direct shareable URL for Lecture ${found.num}">
                    &#128279; Copy Link
                  </button>
                  <div class="dft-share-wrap">
                    <button type="button" id="dft-share-btn" class="dft-share-pill dft-share-pill-accent" onclick="toggleDftShareMenu(event, '${escHtml(found.id)}', 'dft-share-menu-top')" title="Share Lecture ${found.num}">
                      &#128228; Share &#9662;
                    </button>
                    ${buildShareDropdownHtml("dft-share-menu-top")}
                  </div>
                </div>
              </div>
              ${objItems ? `<div class="dft-obj-box"><div class="dft-obj-title">&#127919; Learning Objectives</div><ul>${objItems}</ul></div>` : ""}
            </header>

            <!-- Collapsible SECTIONS card for Mobile & Tablet (<= 1020px) -->
            <details class="dft-sections-mobile">
              <summary class="dft-sections-mobile-summary">SECTIONS</summary>
              <nav id="dft-sections-mobile-list" class="dft-sections-nav" aria-label="Lecture sections"></nav>
            </details>

            <div class="dft-lec-content">
              <div id="dft-lec-body-prose">${bodyHtml}</div>
              ${refsHtml}
              <div id="dft-quiz-container" class="dft-quiz-box"></div>
            </div>

            <footer class="dft-lec-footer">
              ${prevLec
                ? `<button type="button" class="btn btn-outline btn-sm" onclick="switchDftLecture('${escHtml(prevLec.id)}', true)">&larr; Lecture ${prevLec.num}: ${escHtml(prevLec.shortTab.replace(/^L\d+:\s*/, ""))}</button>`
                : `<span></span>`}
              <span style="font-size:11.5px; color:#64748b; font-weight:600;">Lecture ${found.num} / ${lectures.length} &bull; Density Functional Theory Curriculum</span>
              ${nextLec
                ? `<button type="button" class="btn btn-primary btn-sm" onclick="switchDftLecture('${escHtml(nextLec.id)}', true)">Lecture ${nextLec.num}: ${escHtml(nextLec.shortTab.replace(/^L\d+:\s*/, ""))} &rarr;</button>`
                : `<button type="button" class="btn btn-teal btn-sm" onclick="openCastepToolFromLecture('builder')">&#128640; Launch Data Analysis Workbench &rarr;</button>`}
            </footer>
          </article>
        </div>

        <!-- Sticky Nature / Springer-Style SECTIONS Sidebar (Desktop > 1020px) -->
        <aside class="dft-sections-aside" aria-label="Lecture Sections">
          <div class="dft-sections-card">
            <div class="dft-sections-title">SECTIONS</div>
            <nav id="dft-sections-desktop-list" class="dft-sections-nav"></nav>
            <div class="dft-sections-card-foot">
              <button type="button" class="dft-sec-foot-btn" onclick="copyDftLectureLink('${escHtml(found.id)}', this)" title="Copy direct link to this lecture">&#128279; Copy link</button>
              <div class="dft-share-wrap">
                <button type="button" class="dft-sec-foot-btn" onclick="toggleDftShareMenu(event, '${escHtml(found.id)}', 'dft-share-menu-side')" title="Share this lecture">&#128228; Share</button>
                ${buildShareDropdownHtml("dft-share-menu-side")}
              </div>
            </div>
          </div>
        </aside>
      </div>
    `;

    const isSameActiveExam = Boolean(_activeQuizAttempt && _activeQuizAttempt.lecId === found.id && (!_activeQuizAttempt.submitted || _activeQuizAttempt.refreshWarning));
    if (!isSameActiveExam) {
      if (typeof clearDftQuizTimer === "function") clearDftQuizTimer();
      if (typeof detachDftExamMonitor === "function") detachDftExamMonitor();
      if (_activeQuizAttempt && _activeQuizAttempt.lecId !== found.id) {
        _activeQuizAttempt = null;
      }
    }
    if (typeof updateDftExamFocusMode === "function") updateDftExamFocusMode();
    renderDftMathInElement(stage);
    if (typeof renderDftQuizPanel === "function") renderDftQuizPanel(found);
    buildLectureSectionsNavigation(stage, found);
    syncUrlWithDftLecture(found.id);

    if (shouldScroll) {
      const container = document.getElementById("tab-dft-theory");
      if (container) {
        const y = container.getBoundingClientRect().top + window.scrollY - 90;
        if (window.scrollY > y + 60) window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
      }
    }
  }
  window.switchDftLecture = switchDftLecture;

  let _syllabusDrawerOpen = false;
  let _syllabusLevelFilter = "all";

  function toggleDftSyllabusDrawer(forceState) {
    _syllabusDrawerOpen = typeof forceState === "boolean" ? forceState : !_syllabusDrawerOpen;
    const drawer = document.getElementById("dft-syllabus-drawer");
    const btn = document.getElementById("dft-syllabus-toggle-btn");
    if (drawer) drawer.style.display = _syllabusDrawerOpen ? "block" : "none";
    if (btn) {
      btn.classList.toggle("open", _syllabusDrawerOpen);
      const chev = btn.querySelector(".dft-syl-chev");
      if (chev) chev.textContent = _syllabusDrawerOpen ? "\u25b4" : "\u25be";
    }
  }
  window.toggleDftSyllabusDrawer = toggleDftSyllabusDrawer;

  function setDftSyllabusLevelFilter(lvl) {
    _syllabusLevelFilter = lvl || "all";
    document.querySelectorAll(".dft-syl-filter-chip").forEach(c => {
      c.classList.toggle("active", c.dataset.lvl === _syllabusLevelFilter);
    });
    document.querySelectorAll(".dft-syl-item").forEach(item => {
      const lc = item.dataset.levelClass || "";
      const show = _syllabusLevelFilter === "all" || lc === _syllabusLevelFilter;
      item.style.display = show ? "" : "none";
    });
  }
  window.setDftSyllabusLevelFilter = setDftSyllabusLevelFilter;

  function selectDftLectureFromSyllabus(lecId) {
    toggleDftSyllabusDrawer(false);
    switchDftLecture(lecId, false);
  }
  window.selectDftLectureFromSyllabus = selectDftLectureFromSyllabus;

  function scrollDftLectureRail(deltaPx) {
    const rail = document.getElementById("dft-lec-rail");
    if (!rail) return;
    try { rail.scrollBy({ left: deltaPx, behavior: "smooth" }); } catch (_) { rail.scrollLeft += deltaPx; }
  }
  window.scrollDftLectureRail = scrollDftLectureRail;

  function stepDftLecture(dir) {
    const lectures = getDftTheoryLectures();
    const idx = lectures.findIndex(l => l.id === _activeLectureId);
    const nextIdx = idx + (dir > 0 ? 1 : -1);
    if (nextIdx >= 0 && nextIdx < lectures.length) {
      switchDftLecture(lectures[nextIdx].id, false);
    }
  }
  window.stepDftLecture = stepDftLecture;

  function filterDftLectures(query) {
    const q = (query || "").trim().toLowerCase();
    const lectures = getDftTheoryLectures();
    let firstMatch = null;
    let matchCount = 0;
    const matchSet = new Set();
    lectures.forEach(lec => {
      const refsText = (lec.references || []).map(r => `${r.authors} ${r.title} ${r.venue} ${r.doi}`).join(" ");
      const hay = `${lec.title} ${lec.subtitle} ${lec.keywords} ${lec.toolName} ${lec.level} ${refsText}`.toLowerCase();
      if (!q || hay.includes(q)) {
        matchSet.add(lec.id);
        matchCount++;
        if (!firstMatch) firstMatch = lec.id;
      }
    });
    document.querySelectorAll(".dft-lec-tab").forEach(btn => {
      const matched = matchSet.has(btn.dataset.lec);
      btn.classList.toggle("dft-lec-dim", !matched);
      btn.classList.toggle("dft-lec-hit", !!q && matched);
    });
    document.querySelectorAll(".dft-syl-item").forEach(item => {
      const matched = matchSet.has(item.dataset.lec);
      item.style.display = matched ? "" : "none";
      item.classList.toggle("dft-lec-hit", !!q && matched);
    });
    const statusEl = document.getElementById("dft-theory-search-status");
    if (statusEl) {
      if (q) {
        statusEl.textContent = `${matchCount} / ${lectures.length} matching`;
        statusEl.style.display = "inline-flex";
      } else {
        statusEl.textContent = "";
        statusEl.style.display = "none";
        if (_syllabusLevelFilter !== "all") setDftSyllabusLevelFilter(_syllabusLevelFilter);
      }
    }
    if (q && firstMatch && firstMatch !== _activeLectureId) {
      switchDftLecture(firstMatch, false);
    }
  }
  window.filterDftLectures = filterDftLectures;

  function renderDftTheoryTab(lecIdOverride, forceRebuild = false) {
    const lectures = getDftTheoryLectures();
    const tabsBar = document.getElementById("dft-theory-lecture-tabs");
    if (tabsBar && (forceRebuild || !tabsBar.dataset.built)) {
      tabsBar.dataset.built = "1";
      const railHtml = lectures.map(lec => `
        <button type="button" class="dft-lec-tab${lec.id === _activeLectureId ? " active" : ""}" data-lec="${escHtml(lec.id)}" onclick="switchDftLecture('${escHtml(lec.id)}', false)" title="${escHtml(lec.title)}">
          <span class="dft-lec-tab-num">L${lec.num}</span>
          <span class="dft-lec-tab-lbl">${escHtml(lec.shortTab.replace(/^L\d+:\s*/, ""))}</span>
        </button>
      `).join("");

      const cntBasic = lectures.filter(l => l.levelClass === "basic").length;
      const cntInterm = lectures.filter(l => l.levelClass === "interm").length;
      const cntAdv = lectures.filter(l => l.levelClass === "adv" || l.levelClass === "cap").length;

      const decodeEntities = (s) => {
        const ta = document.createElement("textarea");
        ta.innerHTML = String(s || "");
        return ta.value;
      };
      const sylItemsHtml = lectures.map(lec => {
        const cleanTitle = decodeEntities(lec.title.replace(/^Lecture\s+\d+:\s*/i, ""));
        const lc = lec.levelClass === "cap" ? "adv" : lec.levelClass;
        return `
          <button type="button" class="dft-syl-item${lec.id === _activeLectureId ? " active" : ""}" data-lec="${escHtml(lec.id)}" data-level-class="${escHtml(lc)}" onclick="selectDftLectureFromSyllabus('${escHtml(lec.id)}')" title="${escHtml(cleanTitle)}">
            <span class="dft-syl-num">L${String(lec.num).padStart(2, "0")}</span>
            <span class="dft-syl-body">
              <span class="dft-syl-title">${escHtml(cleanTitle)}</span>
              <span class="dft-syl-meta">
                <span class="dft-syl-dot dft-syl-dot-${escHtml(lc)}"></span>${escHtml(lec.level)} &middot; ${escHtml(lec.readTime)} &middot; ${escHtml(lec.toolName)}
              </span>
            </span>
            <span class="dft-syl-check" aria-hidden="true">&#10003;</span>
          </button>
        `;
      }).join("");

      tabsBar.innerHTML = `
        <div class="dft-lec-nav-shell">
          <div class="dft-lec-nav-bar">
            <button type="button" id="dft-syllabus-toggle-btn" class="dft-syl-toggle-btn${_syllabusDrawerOpen ? " open" : ""}" onclick="toggleDftSyllabusDrawer()" title="Expand or collapse complete lecture directory">
              <span class="dft-syl-ico">&#9776;</span>
              <span>Lectures (${lectures.length})</span>
              <span class="dft-syl-chev">${_syllabusDrawerOpen ? "\u25b4" : "\u25be"}</span>
            </button>
            <div class="dft-lec-rail-wrap">
              <button type="button" class="dft-rail-arrow" onclick="scrollDftLectureRail(-260)" title="Scroll lectures left" aria-label="Scroll lectures left">&#8249;</button>
              <div id="dft-lec-rail" class="dft-lec-rail" role="tablist" aria-label="Lecture quick bar">${railHtml}</div>
              <button type="button" class="dft-rail-arrow" onclick="scrollDftLectureRail(260)" title="Scroll lectures right" aria-label="Scroll lectures right">&#8250;</button>
            </div>
            <div class="dft-lec-stepper" aria-label="Step through lectures">
              <button type="button" id="dft-lec-step-prev" class="dft-step-btn" onclick="stepDftLecture(-1)" title="Previous lecture">&#8249;</button>
              <span id="dft-lec-stepper-count" class="dft-step-count">1 / ${lectures.length}</span>
              <button type="button" id="dft-lec-step-next" class="dft-step-btn" onclick="stepDftLecture(1)" title="Next lecture">&#8250;</button>
            </div>
          </div>
          <div id="dft-syllabus-drawer" class="dft-syllabus-drawer" style="display:${_syllabusDrawerOpen ? "block" : "none"};">
            <div class="dft-syllabus-head">
              <span class="dft-syllabus-title">Curriculum Directory</span>
              <div class="dft-syl-filters" role="group" aria-label="Filter lectures by level">
                <button type="button" class="dft-syl-filter-chip active" data-lvl="all" onclick="setDftSyllabusLevelFilter('all')">All (${lectures.length})</button>
                ${cntBasic ? `<button type="button" class="dft-syl-filter-chip" data-lvl="basic" onclick="setDftSyllabusLevelFilter('basic')">Basic (${cntBasic})</button>` : ""}
                ${cntInterm ? `<button type="button" class="dft-syl-filter-chip" data-lvl="interm" onclick="setDftSyllabusLevelFilter('interm')">Intermediate (${cntInterm})</button>` : ""}
                ${cntAdv ? `<button type="button" class="dft-syl-filter-chip" data-lvl="adv" onclick="setDftSyllabusLevelFilter('adv')">Advanced (${cntAdv})</button>` : ""}
              </div>
            </div>
            <div class="dft-syllabus-grid">${sylItemsHtml}</div>
          </div>
        </div>
      `;
    }
    const statusEl = document.getElementById("dft-theory-search-status");
    const searchInput = document.getElementById("dft-theory-search-input");
    if (statusEl && (!searchInput || !searchInput.value.trim())) {
      statusEl.textContent = "";
      statusEl.style.display = "none";
    }
    if (typeof consumePendingInflightOrRefreshNotice === "function") consumePendingInflightOrRefreshNotice();
    const firstId = lectures[0] ? lectures[0].id : "lec1";
    let target;
    if (_activeQuizAttempt && (_activeQuizAttempt.refreshWarning || !_activeQuizAttempt.submitted) && !lecIdOverride && lectures.some(l => l.id === _activeQuizAttempt.lecId)) {
      // Preserve in-progress or refresh-submitted exam view if student switched tabs or reloaded
      target = _activeQuizAttempt.lecId;
    } else if (lecIdOverride) {
      target = lectures.some(l => l.id === lecIdOverride) ? lecIdOverride : firstId;
    } else if (forceRebuild) {
      // Background data refresh while user is already reading: preserve active lecture if valid
      target = lectures.some(l => l.id === _activeLectureId) ? _activeLectureId : firstId;
    } else {
      // Entering DFT Theory home page: always default to Lecture 1!
      target = firstId;
    }
    switchDftLecture(target, false);
    if (searchInput && searchInput.value.trim()) {
      filterDftLectures(searchInput.value);
    }
  }
  window.renderDftTheoryTab = renderDftTheoryTab;

  function initDashboardDftCard() {
    const grid = document.getElementById("dashboard-dft-lectures-pills");
    const lectures = getDftTheoryLectures();
    const subEl = document.getElementById("dashboard-dft-card-sub");
    if (subEl) {
      subEl.innerHTML = `12 step-by-step lectures from quantum fundamentals to phonons, AIMD, Band/PDOS, transport, optics, &Delta;&rho;, potential/ferroelectrics, Stoner magnetism &amp; Rashba/valley SOC—each with a 10-question mastery test.`;
    }
    if (!grid || !lectures.length) return;
    grid.innerHTML = lectures.map(lec => `
      <button type="button" class="dft-dash-pill" onclick="openDftTheoryLecture('${escHtml(lec.id)}')" title="${escHtml(lec.title)}">
        <span class="dft-dash-num">L${lec.num}</span>
        <span class="dft-dash-name">${escHtml(lec.shortTab.replace(/^L\d+:\s*/, ""))}</span>
      </button>
    `).join("");
  }
  window.initDashboardDftCard = initDashboardDftCard;

  // =========================================================================
  // STRICT-ADMIN DUAL-MODE LECTURE CMS (VISUAL WYSIWYG + SPLIT + CODE)
  // =========================================================================
  function serializeDftVisualToCode(visualEl) {
    if (!visualEl) return "";
    const clone = visualEl.cloneNode(true);
    // Strip editor-only UI overlays
    clone.querySelectorAll("[data-editor-ui='1']").forEach(n => n.remove());
    // Strip transient KaTeX rendered HTML back into crisp semantic data-tex placeholders
    clone.querySelectorAll(".dft-eq-box").forEach(box => {
      box.removeAttribute("contenteditable");
      box.classList.remove("dft-vis-eq-card");
    });
    clone.querySelectorAll(".dft-eq-math[data-tex], .dft-inline-math[data-tex]").forEach(m => {
      const tex = m.getAttribute("data-tex") || "";
      m.removeAttribute("data-katex-rendered");
      m.removeAttribute("contenteditable");
      m.removeAttribute("title");
      m.classList.remove("dft-vis-inline-eq");
      m.textContent = tex;
    });
    return clone.innerHTML.trim();
  }
  window.serializeDftVisualToCode = serializeDftVisualToCode;

  function syncDftCodeToVisual() {
    const ta = document.getElementById("dft-ed-body");
    const vis = document.getElementById("dft-ed-visual");
    if (!ta || !vis) return;
    _syncingEditor = true;
    try {
      vis.innerHTML = ta.value;
      renderDftMathInElement(vis, { editable: true });
    } finally {
      _syncingEditor = false;
    }
  }
  window.syncDftCodeToVisual = syncDftCodeToVisual;

  function syncDftVisualToCodeNow() {
    const ta = document.getElementById("dft-ed-body");
    const vis = document.getElementById("dft-ed-visual");
    if (!ta || !vis) return;
    _syncingEditor = true;
    try {
      ta.value = serializeDftVisualToCode(vis);
    } finally {
      _syncingEditor = false;
    }
  }
  window.syncDftVisualToCodeNow = syncDftVisualToCodeNow;

  function handleDftVisualInput() {
    if (_syncingEditor) return;
    clearTimeout(_visualSyncTimer);
    _visualSyncTimer = setTimeout(() => {
      syncDftVisualToCodeNow();
    }, 110);
  }
  window.handleDftVisualInput = handleDftVisualInput;

  function handleDftCodeInput() {
    if (_syncingEditor) return;
    if (_editorMode === "code") return;
    clearTimeout(_codeSyncTimer);
    _codeSyncTimer = setTimeout(() => {
      syncDftCodeToVisual();
    }, 160);
  }
  window.handleDftCodeInput = handleDftCodeInput;

  function saveDftVisualSelection() {
    const vis = document.getElementById("dft-ed-visual");
    const sel = window.getSelection();
    if (!vis || !sel || sel.rangeCount === 0) return;
    const rng = sel.getRangeAt(0);
    if (vis.contains(rng.commonAncestorContainer)) {
      _savedVisualRange = rng.cloneRange();
    }
  }
  window.saveDftVisualSelection = saveDftVisualSelection;

  function restoreDftVisualSelection() {
    const vis = document.getElementById("dft-ed-visual");
    if (!vis) return false;
    vis.focus();
    if (_savedVisualRange && vis.contains(_savedVisualRange.commonAncestorContainer)) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(_savedVisualRange);
      }
      return true;
    }
    return false;
  }

  function setDftEditorMode(mode) {
    const valid = ["visual", "split", "code"].includes(mode) ? mode : "split";
    // Flush latest changes from whichever pane was active before switching
    if (_editorMode === "visual") {
      syncDftVisualToCodeNow();
    } else if (_editorMode === "code" && valid !== "code") {
      syncDftCodeToVisual();
    }
    _editorMode = valid;
    const workspace = document.getElementById("dft-ed-workspace");
    if (workspace) workspace.setAttribute("data-mode", valid);

    document.querySelectorAll(".dft-ed-mode-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.mode === valid);
    });

    if (valid === "visual" || valid === "split") {
      syncDftCodeToVisual();
    }
  }
  window.setDftEditorMode = setDftEditorMode;

  function execDftVisualCmd(cmd, value = null) {
    if (_editorMode === "code") {
      // Friendly HTML tag wrappers when editing directly in Code-only mode
      const map = {
        bold: ["<strong>", "</strong>"],
        italic: ["<i>", "</i>"],
        underline: ["<u>", "</u>"],
        subscript: ["<sub>", "</sub>"],
        superscript: ["<sup>", "</sup>"],
        insertUnorderedList: ["\n<ul>\n  <li>", "</li>\n</ul>\n"],
        insertOrderedList: ["\n<ol>\n  <li>", "</li>\n</ol>\n"]
      };
      const ta = document.getElementById("dft-ed-body");
      if (ta && map[cmd]) {
        const [pre, post] = map[cmd];
        const s = ta.selectionStart || 0;
        const e = ta.selectionEnd || s;
        const selText = ta.value.slice(s, e) || "text";
        ta.value = ta.value.slice(0, s) + pre + selText + post + ta.value.slice(e);
        ta.selectionStart = s + pre.length;
        ta.selectionEnd = s + pre.length + selText.length;
        ta.focus();
      }
      return;
    }
    restoreDftVisualSelection();
    try {
      document.execCommand(cmd, false, value);
    } catch (_) {}
    saveDftVisualSelection();
    syncDftVisualToCodeNow();
  }
  window.execDftVisualCmd = execDftVisualCmd;

  function execDftVisualBlock(tag) {
    if (!tag) return;
    if (_editorMode === "code") {
      const ta = document.getElementById("dft-ed-body");
      if (!ta) return;
      const t = tag.toLowerCase();
      const s = ta.selectionStart || 0;
      const e = ta.selectionEnd || s;
      const selText = ta.value.slice(s, e) || "Section Heading";
      const ins = `\n<${t}>${selText}</${t}>\n`;
      ta.value = ta.value.slice(0, s) + ins + ta.value.slice(e);
      ta.focus();
      return;
    }
    restoreDftVisualSelection();
    try {
      document.execCommand("formatBlock", false, `<${tag}>`);
    } catch (_) {
      try { document.execCommand("formatBlock", false, tag); } catch (__) {}
    }
    saveDftVisualSelection();
    syncDftVisualToCodeNow();
  }
  window.execDftVisualBlock = execDftVisualBlock;

  function insertDftInlineCode() {
    if (_editorMode === "code") {
      const ta = document.getElementById("dft-ed-body");
      if (!ta) return;
      const s = ta.selectionStart || 0;
      const e = ta.selectionEnd || s;
      const txt = ta.value.slice(s, e) || "keyword";
      ta.value = ta.value.slice(0, s) + `<code>${txt}</code>` + ta.value.slice(e);
      ta.focus();
      return;
    }
    restoreDftVisualSelection();
    const sel = window.getSelection();
    const txt = (sel && sel.toString()) ? sel.toString() : "keyword";
    try {
      document.execCommand("insertHTML", false, `<code>${escHtml(txt)}</code>&nbsp;`);
    } catch (_) {}
    saveDftVisualSelection();
    syncDftVisualToCodeNow();
  }
  window.insertDftInlineCode = insertDftInlineCode;

  function insertHtmlIntoDftEditor(htmlSnippet) {
    if (_editorMode === "code") {
      const ta = document.getElementById("dft-ed-body");
      if (!ta) return;
      const start = ta.selectionStart || ta.value.length;
      const end = ta.selectionEnd || start;
      ta.value = ta.value.slice(0, start) + htmlSnippet + ta.value.slice(end);
      ta.selectionStart = ta.selectionEnd = start + htmlSnippet.length;
      ta.focus();
      return;
    }
    const vis = document.getElementById("dft-ed-visual");
    if (!vis) return;
    const restored = restoreDftVisualSelection();
    if (restored) {
      try {
        document.execCommand("insertHTML", false, htmlSnippet);
      } catch (_) {
        vis.insertAdjacentHTML("beforeend", htmlSnippet);
      }
    } else {
      vis.insertAdjacentHTML("beforeend", htmlSnippet);
    }
    renderDftMathInElement(vis, { editable: true });
    saveDftVisualSelection();
    syncDftVisualToCodeNow();
  }

  function insertDftEditorSnippet(kind) {
    if (kind === "equation") {
      openDftEquationBuilder(null);
      return;
    }
    const lectures = getDftTheoryLectures();
    const lecNum = _editingLectureId
      ? ((lectures.find(l => l.id === _editingLectureId) || {}).num || 1)
      : (lectures.length + 1);
    const snippets = {
      heading: `<h3>${lecNum}.X New Section Title</h3><p>Introduce the theoretical definitions and physical motivation here...</p>`,
      definition: `<div class="dft-callout dft-callout-def"><div class="dft-callout-title">&#128216; Definition &mdash; Key Concept</div><div class="dft-callout-body">Write the formal scientific definition here.</div></div><p></p>`,
      insight: `<div class="dft-callout dft-callout-tip"><div class="dft-callout-title">&#128161; Physical Insight &mdash; Key Takeaway</div><div class="dft-callout-body">Highlight physical intuition or practical DFT caveats here.</div></div><p></p>`,
      table: `<table class="dft-table"><thead><tr><th>Parameter / Symbol</th><th>Physical Meaning</th><th>Typical Range / Units</th></tr></thead><tbody><tr><td><strong>Item 1</strong></td><td>Description</td><td>Value</td></tr><tr><td><strong>Item 2</strong></td><td>Description</td><td>Value</td></tr></tbody></table><p></p>`,
      lab: `<div class="dft-lab-box"><div class="dft-lab-head"><div><div class="dft-lab-eyebrow">HANDS-ON PRACTICE IN DATA ANALYSIS</div><div class="dft-lab-title">&#129514; Practice Exercise Title</div></div><div class="dft-lab-btns"><button type="button" class="btn btn-primary btn-sm" onclick="openCastepToolFromLecture('electronic')">&#128640; Open Tool &rarr;</button></div></div><div class="dft-lab-body"><ol class="dft-steps"><li>Step 1 instruction...</li><li>Step 2 instruction...</li></ol></div></div><p></p>`,
      figure: `<figure class="dft-fig-box"><img src="" alt="Scientific diagram" style="max-width:100%; border-radius:8px;"/><figcaption>Figure: Add descriptive caption here.</figcaption></figure><p></p>`
    };
    const snippet = snippets[kind];
    if (snippet) insertHtmlIntoDftEditor(snippet);
  }
  window.insertDftEditorSnippet = insertDftEditorSnippet;

  function triggerDftFigureImageUpload() {
    const inp = document.getElementById("dft-ed-image-file");
    if (inp) {
      inp.value = "";
      inp.click();
    }
  }
  window.triggerDftFigureImageUpload = triggerDftFigureImageUpload;

  function handleDftFigureImageFile(event) {
    const file = event && event.target && event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const caption = window.prompt("Enter figure caption (optional):", file.name.replace(/\.[^.]+$/, "")) || "";
      const figHtml = `<figure class="dft-fig-box"><img src="${reader.result}" alt="${escAttr(caption || file.name)}" />${caption ? `<figcaption>${escHtml(caption)}</figcaption>` : ""}</figure><p></p>`;
      insertHtmlIntoDftEditor(figHtml);
    };
    reader.readAsDataURL(file);
  }
  window.handleDftFigureImageFile = handleDftFigureImageFile;

  // =========================================================================
  // INTERACTIVE MATHTYPE / LATEX EQUATION BUILDER SUB-DIALOG
  // =========================================================================
  function openDftEquationBuilder(targetNode = null) {
    const modal = document.getElementById("dft-eq-builder-modal");
    if (!modal) return;
    saveDftVisualSelection();
    _eqBuilderTargetNode = targetNode || null;

    const lectures = getDftTheoryLectures();
    const lecNum = _editingLectureId
      ? ((lectures.find(l => l.id === _editingLectureId) || {}).num || 1)
      : (lectures.length + 1);

    const typeSel = document.getElementById("dft-eqb-type");
    const numInp = document.getElementById("dft-eqb-num");
    const texInp = document.getElementById("dft-eqb-tex");
    const noteInp = document.getElementById("dft-eqb-note");
    const titleEl = document.getElementById("dft-eqb-title");

    if (targetNode && targetNode.classList.contains("dft-eq-box")) {
      const mathEl = targetNode.querySelector(".dft-eq-math");
      const numEl = targetNode.querySelector(".dft-eq-num");
      const noteEl = targetNode.querySelector(".dft-eq-note");
      if (typeSel) typeSel.value = "display";
      if (numInp) numInp.value = (targetNode.getAttribute("data-eqnum") || (numEl ? numEl.textContent.replace(/[()]/g, "") : "")).trim();
      if (texInp) texInp.value = (mathEl && mathEl.getAttribute("data-tex")) || "";
      if (noteInp) noteInp.value = noteEl ? noteEl.innerHTML.trim() : "";
      if (titleEl) titleEl.textContent = "\u270f\ufe0f Edit Display Equation (MathType / LaTeX)";
    } else if (targetNode && targetNode.classList.contains("dft-inline-math")) {
      if (typeSel) typeSel.value = "inline";
      if (numInp) numInp.value = "";
      if (texInp) texInp.value = targetNode.getAttribute("data-tex") || "";
      if (noteInp) noteInp.value = "";
      if (titleEl) titleEl.textContent = "\u270f\ufe0f Edit Inline Equation";
    } else {
      const existingCount = document.querySelectorAll("#dft-ed-visual .dft-eq-box").length;
      if (typeSel) typeSel.value = "display";
      if (numInp) numInp.value = `${lecNum}.${existingCount + 1}`;
      if (texInp) texInp.value = String.raw`E(\mathbf{k}) = E_0 + \frac{\hbar^2 k^2}{2m^*}`;
      if (noteInp) noteInp.value = "";
      if (titleEl) titleEl.textContent = "\u2211 Insert Publication Equation (Word / MathType / LaTeX)";
    }

    updateDftEqBuilderPreview();
    modal.style.display = "flex";
    setTimeout(() => { if (texInp) texInp.focus(); }, 40);
  }
  window.openDftEquationBuilder = openDftEquationBuilder;

  function openDftEquationBuilderForVisualNode(node) {
    if (!node) return;
    openDftEquationBuilder(node);
  }
  window.openDftEquationBuilderForVisualNode = openDftEquationBuilderForVisualNode;

  function removeDftVisualEquationNode(node) {
    if (!node) return;
    node.remove();
    syncDftVisualToCodeNow();
  }
  window.removeDftVisualEquationNode = removeDftVisualEquationNode;

  function closeDftEquationBuilder() {
    const modal = document.getElementById("dft-eq-builder-modal");
    if (modal) modal.style.display = "none";
    _eqBuilderTargetNode = null;
  }
  window.closeDftEquationBuilder = closeDftEquationBuilder;

  function insertTexTokenIntoEqBuilder(token, cursorBack = 0) {
    const ta = document.getElementById("dft-eqb-tex");
    if (!ta) return;
    const s = ta.selectionStart || 0;
    const e = ta.selectionEnd || s;
    ta.value = ta.value.slice(0, s) + token + ta.value.slice(e);
    const pos = s + token.length - cursorBack;
    ta.selectionStart = ta.selectionEnd = Math.max(0, pos);
    ta.focus();
    updateDftEqBuilderPreview();
  }
  window.insertTexTokenIntoEqBuilder = insertTexTokenIntoEqBuilder;

  function applyDftEqTemplate(tex, note = "") {
    const texInp = document.getElementById("dft-eqb-tex");
    const noteInp = document.getElementById("dft-eqb-note");
    if (texInp) texInp.value = tex;
    if (noteInp && note) noteInp.value = note;
    updateDftEqBuilderPreview();
  }
  window.applyDftEqTemplate = applyDftEqTemplate;

  function updateDftEqBuilderPreview() {
    const typeSel = document.getElementById("dft-eqb-type");
    const numInp = document.getElementById("dft-eqb-num");
    const texInp = document.getElementById("dft-eqb-tex");
    const prevMath = document.getElementById("dft-eqb-preview-math");
    const prevNum = document.getElementById("dft-eqb-preview-num");
    const numWrap = document.getElementById("dft-eqb-num-group");
    const noteWrap = document.getElementById("dft-eqb-note-group");
    if (!prevMath || !texInp) return;

    const isDisplay = !typeSel || typeSel.value !== "inline";
    if (numWrap) numWrap.style.display = isDisplay ? "" : "none";
    if (noteWrap) noteWrap.style.display = isDisplay ? "" : "none";
    if (prevNum) {
      prevNum.style.display = isDisplay && numInp && numInp.value.trim() ? "" : "none";
      prevNum.textContent = numInp && numInp.value.trim() ? `(${numInp.value.trim()})` : "";
    }

    const tex = texInp.value.trim() || "\\;";
    prevMath.setAttribute("data-tex", tex);
    renderSingleKatexNode(prevMath, isDisplay);
  }
  window.updateDftEqBuilderPreview = updateDftEqBuilderPreview;

  function confirmDftEquationBuilder() {
    const typeVal = document.getElementById("dft-eqb-type")?.value || "display";
    const eqNum = (document.getElementById("dft-eqb-num")?.value || "").trim();
    const tex = (document.getElementById("dft-eqb-tex")?.value || "").trim();
    const note = (document.getElementById("dft-eqb-note")?.value || "").trim();
    if (!tex) {
      notifyUser("Please enter a LaTeX equation expression.", "error");
      return;
    }

    if (_eqBuilderTargetNode) {
      if (_eqBuilderTargetNode.classList.contains("dft-eq-box")) {
        _eqBuilderTargetNode.setAttribute("data-eqnum", eqNum);
        const mathEl = _eqBuilderTargetNode.querySelector(".dft-eq-math");
        if (mathEl) {
          mathEl.setAttribute("data-tex", tex);
          renderSingleKatexNode(mathEl, true);
        }
        const numEl = _eqBuilderTargetNode.querySelector(".dft-eq-num");
        if (numEl) numEl.textContent = eqNum ? `(${eqNum})` : "";
        let noteEl = _eqBuilderTargetNode.querySelector(".dft-eq-note");
        if (note) {
          if (!noteEl) {
            noteEl = document.createElement("div");
            noteEl.className = "dft-eq-note";
            _eqBuilderTargetNode.insertBefore(noteEl, _eqBuilderTargetNode.querySelector(".dft-vis-eq-actions"));
          }
          noteEl.innerHTML = note;
        } else if (noteEl) {
          noteEl.remove();
        }
      } else if (_eqBuilderTargetNode.classList.contains("dft-inline-math")) {
        _eqBuilderTargetNode.setAttribute("data-tex", tex);
        renderSingleKatexNode(_eqBuilderTargetNode, false);
      }
      closeDftEquationBuilder();
      syncDftVisualToCodeNow();
      return;
    }

    const htmlOut = typeVal === "inline"
      ? `<span class="dft-inline-math" data-tex="${escAttr(tex)}">${escHtml(tex)}</span>&nbsp;`
      : `<div class="dft-eq-box" data-eqnum="${escAttr(eqNum)}"><div class="dft-eq-inner"><div class="dft-eq-math" data-tex="${escAttr(tex)}">${escHtml(tex)}</div><div class="dft-eq-num">${eqNum ? `(${escHtml(eqNum)})` : ""}</div></div>${note ? `<div class="dft-eq-note">${note}</div>` : ""}</div><p></p>`;

    closeDftEquationBuilder();
    insertHtmlIntoDftEditor(htmlOut);
  }
  window.confirmDftEquationBuilder = confirmDftEquationBuilder;

  // =========================================================================
  // AUTO-FETCH DOI REFERENCES (CROSSREF + OPENALEX) & MAIN MODAL LIFECYCLE
  // =========================================================================
  function cleanDoiString(raw) {
    return String(raw || "")
      .trim()
      .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
      .replace(/^doi:\s*/i, "")
      .replace(/[.,;)\]]+$/, "")
      .trim();
  }

  function formatAuthorsFromCrossref(authorsArr) {
    if (!Array.isArray(authorsArr) || !authorsArr.length) return "";
    const formatted = authorsArr.map(a => {
      const family = String(a.family || "").trim();
      const given = String(a.given || "").trim();
      if (!family && !given) return String(a.name || "").trim();
      if (!given) return family;
      const initials = given
        .split(/[\s-]+/)
        .filter(Boolean)
        .map(p => (p[0] ? `${p[0].toUpperCase()}.` : ""))
        .join(" ");
      return `${initials} ${family}`.trim();
    }).filter(Boolean);
    if (!formatted.length) return "";
    if (formatted.length === 1) return formatted[0];
    if (formatted.length > 6) return `${formatted[0]} et al.`;
    return `${formatted.slice(0, -1).join(", ")} & ${formatted[formatted.length - 1]}`;
  }

  function formatAuthorsFromOpenAlex(authorships) {
    if (!Array.isArray(authorships) || !authorships.length) return "";
    const formatted = authorships.map(a => {
      const nm = String(a?.author?.display_name || "").trim();
      if (!nm) return "";
      const parts = nm.split(/\s+/).filter(Boolean);
      if (parts.length <= 1) return nm;
      const last = parts.pop();
      const inits = parts.map(p => `${p[0].toUpperCase()}.`).join(" ");
      return `${inits} ${last}`;
    }).filter(Boolean);
    if (!formatted.length) return "";
    if (formatted.length === 1) return formatted[0];
    if (formatted.length > 6) return `${formatted[0]} et al.`;
    return `${formatted.slice(0, -1).join(", ")} & ${formatted[formatted.length - 1]}`;
  }

  async function fetchCitationMetadataByDoi(rawDoi) {
    const doi = cleanDoiString(rawDoi);
    if (!doi || !/^10\.\d{4,9}\/\S+$/i.test(doi)) {
      throw new Error(`Invalid DOI format: "${rawDoi}"`);
    }

    // 1. Primary: Crossref REST API
    try {
      const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}?mailto=lamvt.skku@gmail.com`);
      if (res.ok) {
        const json = await res.json();
        const m = json && json.message;
        if (m) {
          const authors = formatAuthorsFromCrossref(m.author) || formatAuthorsFromCrossref(m.editor) || "Unknown Author";
          const rawTitle = Array.isArray(m.title) ? m.title[0] : (m.title || "");
          const title = String(rawTitle).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
          const journal = (Array.isArray(m["short-container-title"]) && m["short-container-title"][0])
            || (Array.isArray(m["container-title"]) && m["container-title"][0])
            || m.publisher || "";
          const vol = m.volume ? ` ${m.volume}` : "";
          const pageOrArt = m.page || m["article-number"] || "";
          const pages = pageOrArt ? `, ${String(pageOrArt).replace(/-/g, "\u2013")}` : "";
          const venue = `${String(journal).trim()}${vol}${pages}`.trim();
          const dateParts = (m["published-print"] && m["published-print"]["date-parts"])
            || (m["published-online"] && m["published-online"]["date-parts"])
            || (m.issued && m.issued["date-parts"])
            || (m.created && m.created["date-parts"]);
          const year = dateParts && dateParts[0] && dateParts[0][0] ? String(dateParts[0][0]) : "";
          if (title) {
            return { authors, title, venue, year, doi: cleanDoiString(m.DOI || doi) };
          }
        }
      }
    } catch (_) {}

    // 2. Fallback: OpenAlex Works API
    const oaRes = await fetch(`https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doi)}?mailto=lamvt.skku@gmail.com`);
    if (oaRes.ok) {
      const w = await oaRes.json();
      const authors = formatAuthorsFromOpenAlex(w.authorships) || "Unknown Author";
      const title = String(w.display_name || w.title || "").replace(/<[^>]+>/g, "").trim();
      const srcName = w?.primary_location?.source?.display_name || "";
      const vol = w?.biblio?.volume ? ` ${w.biblio.volume}` : "";
      const fp = w?.biblio?.first_page || "";
      const lp = w?.biblio?.last_page || "";
      const pages = fp ? (lp && lp !== fp ? `, ${fp}\u2013${lp}` : `, ${fp}`) : "";
      const venue = `${srcName}${vol}${pages}`.trim();
      const year = w.publication_year ? String(w.publication_year) : "";
      if (title) {
        return { authors, title, venue, year, doi: cleanDoiString(w.doi || doi) };
      }
    }

    throw new Error(`DOI not found in Crossref or OpenAlex: ${doi}`);
  }
  window.fetchCitationMetadataByDoi = fetchCitationMetadataByDoi;

  function updateRefCardPreview(cardEl) {
    if (!cardEl) return;
    const authors = (cardEl.querySelector(".dft-ref-authors")?.value || "").trim() || "Untitled Author";
    const title = (cardEl.querySelector(".dft-ref-title")?.value || "").trim() || "Untitled Reference";
    const venue = (cardEl.querySelector(".dft-ref-venue")?.value || "").trim();
    const year = (cardEl.querySelector(".dft-ref-year")?.value || "").trim();
    const doi = cleanDoiString(cardEl.querySelector(".dft-ref-doi")?.value || "");
    const summaryEl = cardEl.querySelector(".dft-ref-card-summary");
    if (summaryEl) {
      const doiHtml = doi
        ? ` <a class="dft-doi-pill" href="https://doi.org/${encodeURI(doi)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">DOI: ${escHtml(doi)} &#8599;</a>`
        : "";
      summaryEl.innerHTML = `<strong>${escHtml(authors)}</strong>, &ldquo;${escHtml(title)},&rdquo;${venue ? ` <em>${escHtml(venue)}</em>` : ""}${year ? ` (${escHtml(year)}).` : "."}${doiHtml}`;
    }
  }
  window.updateRefCardPreview = updateRefCardPreview;

  function renumberDftRefCards() {
    document.querySelectorAll("#dft-ed-refs-list .dft-ref-edit-card").forEach((c, i) => {
      const badge = c.querySelector(".dft-ref-card-num");
      if (badge) badge.textContent = `[${i + 1}]`;
    });
  }

  function buildRefEditorCardHtml(ref = {}, startExpanded = false) {
    const authors = String(ref.authors || "").trim();
    const title = String(ref.title || "").trim();
    const venue = String(ref.venue || "").trim();
    const year = String(ref.year || "").trim();
    const doi = cleanDoiString(ref.doi || "");
    const doiHtml = doi
      ? ` <a class="dft-doi-pill" href="https://doi.org/${encodeURI(doi)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">DOI: ${escHtml(doi)} &#8599;</a>`
      : "";
    const summaryHtml = (authors || title)
      ? `<strong>${escHtml(authors || "Author")}</strong>, &ldquo;${escHtml(title || "Title")},&rdquo;${venue ? ` <em>${escHtml(venue)}</em>` : ""}${year ? ` (${escHtml(year)}).` : "."}${doiHtml}`
      : `<span style="color:#64748b; font-style:italic;">New manual reference &mdash; fill details below...</span>`;

    return `
      <div class="dft-ref-edit-card${startExpanded ? " is-open" : ""}">
        <div class="dft-ref-card-top">
          <span class="dft-ref-card-num">[1]</span>
          <div class="dft-ref-card-summary">${summaryHtml}</div>
          <div class="dft-ref-card-actions">
            <button type="button" class="dft-ref-mini-btn" onclick="this.closest('.dft-ref-edit-card').classList.toggle('is-open')" title="Edit citation fields">&#9999;&#65039;</button>
            <button type="button" class="dft-ref-mini-btn" onclick="moveDftRefCard(this.closest('.dft-ref-edit-card'), -1)" title="Move up">&#8593;</button>
            <button type="button" class="dft-ref-mini-btn" onclick="moveDftRefCard(this.closest('.dft-ref-edit-card'), 1)" title="Move down">&#8595;</button>
            <button type="button" class="dft-ref-rm-btn" onclick="const c=this.closest('.dft-ref-edit-card'); c.remove(); renumberDftRefCards();" title="Remove reference">&times;</button>
          </div>
        </div>
        <div class="dft-ref-edit-fields">
          <input type="text" class="form-input dft-ref-authors" placeholder="Authors (e.g. P. Hohenberg &amp; W. Kohn)" value="${escHtml(authors)}" oninput="updateRefCardPreview(this.closest('.dft-ref-edit-card'))" />
          <input type="text" class="form-input dft-ref-title" placeholder="Paper or Textbook Title" value="${escHtml(title)}" oninput="updateRefCardPreview(this.closest('.dft-ref-edit-card'))" />
          <input type="text" class="form-input dft-ref-venue" placeholder="Journal / Publisher, Vol, Pages" value="${escHtml(venue)}" oninput="updateRefCardPreview(this.closest('.dft-ref-edit-card'))" />
          <input type="text" class="form-input dft-ref-year" placeholder="Year" value="${escHtml(year)}" oninput="updateRefCardPreview(this.closest('.dft-ref-edit-card'))" />
          <input type="text" class="form-input dft-ref-doi" placeholder="DOI (e.g. 10.1103/PhysRev.136.B864)" value="${escHtml(doi)}" oninput="updateRefCardPreview(this.closest('.dft-ref-edit-card'))" />
        </div>
      </div>
    `;
  }

  function moveDftRefCard(cardEl, delta) {
    if (!cardEl || !cardEl.parentElement) return;
    const parent = cardEl.parentElement;
    if (delta < 0 && cardEl.previousElementSibling) {
      parent.insertBefore(cardEl, cardEl.previousElementSibling);
    } else if (delta > 0 && cardEl.nextElementSibling) {
      parent.insertBefore(cardEl.nextElementSibling, cardEl);
    }
    renumberDftRefCards();
  }
  window.moveDftRefCard = moveDftRefCard;
  window.renumberDftRefCards = renumberDftRefCards;

  function addDftRefRow(ref = {}, startExpanded = false) {
    const listEl = document.getElementById("dft-ed-refs-list");
    if (!listEl) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = buildRefEditorCardHtml(ref, startExpanded).trim();
    if (wrap.firstElementChild) {
      listEl.appendChild(wrap.firstElementChild);
      renumberDftRefCards();
    }
  }
  window.addDftRefRow = addDftRefRow;

  async function fetchAndAddDftRefFromDoi() {
    const inp = document.getElementById("dft-ed-doi-quick-input");
    const btn = document.getElementById("dft-ed-doi-fetch-btn");
    const statusEl = document.getElementById("dft-ed-doi-status");
    if (!inp) return;
    const raw = inp.value.trim();
    if (!raw) {
      notifyUser("Paste one or more DOIs (e.g. 10.1103/PhysRevLett.77.3865).", "error");
      inp.focus();
      return;
    }

    const tokens = raw.split(/[\n,;]+/).map(cleanDoiString).filter(Boolean);
    if (!tokens.length) return;

    // Collect existing DOIs to prevent duplicates
    const existingDois = new Set(
      [...document.querySelectorAll("#dft-ed-refs-list .dft-ref-doi")]
        .map(el => cleanDoiString(el.value).toLowerCase())
        .filter(Boolean)
    );

    const origBtnText = btn ? btn.innerHTML : "";
    if (btn) { btn.disabled = true; btn.innerHTML = "&#8987; Fetching DOI..."; }
    if (statusEl) { statusEl.textContent = `Fetching metadata for ${tokens.length} DOI(s)...`; statusEl.className = "dft-doi-status is-loading"; }

    let added = 0;
    let skipped = 0;
    const failed = [];

    for (const doi of tokens) {
      if (existingDois.has(doi.toLowerCase())) {
        skipped++;
        continue;
      }
      try {
        const meta = await fetchCitationMetadataByDoi(doi);
        addDftRefRow(meta, false);
        existingDois.add(meta.doi.toLowerCase());
        added++;
      } catch (err) {
        failed.push(doi);
      }
    }

    if (btn) { btn.disabled = false; btn.innerHTML = origBtnText; }
    if (added > 0 && failed.length === 0) {
      inp.value = "";
      const msg = skipped > 0
        ? `Added ${added} reference(s) from DOI (${skipped} duplicate skipped).`
        : `Added ${added} peer-reviewed reference(s) automatically from DOI!`;
      if (statusEl) { statusEl.textContent = `\u2714 ${msg}`; statusEl.className = "dft-doi-status is-ok"; }
      notifyUser(msg, "success");
    } else if (added > 0 && failed.length > 0) {
      inp.value = failed.join(", ");
      const msg = `Added ${added} reference(s); failed to resolve: ${failed.join(", ")}`;
      if (statusEl) { statusEl.textContent = msg; statusEl.className = "dft-doi-status is-err"; }
      notifyUser(msg, "warning");
    } else if (skipped > 0 && failed.length === 0) {
      inp.value = "";
      const msg = `DOI already exists in this lecture's reference list (${skipped} skipped).`;
      if (statusEl) { statusEl.textContent = msg; statusEl.className = "dft-doi-status is-ok"; }
      notifyUser(msg, "info");
    } else {
      const msg = `Could not resolve DOI: ${failed.join(", ")}. Check format or use "+ Add Manual".`;
      if (statusEl) { statusEl.textContent = msg; statusEl.className = "dft-doi-status is-err"; }
      notifyUser(msg, "error");
    }
  }
  window.fetchAndAddDftRefFromDoi = fetchAndAddDftRefFromDoi;

  function openDftLectureEditorModal(lecIdOrNull) {
    if (!isAdminAuthorized()) {
      notifyUser("Administrator privileges required to add or edit DFT lectures.", "error");
      return;
    }
    const modal = document.getElementById("dft-lecture-editor-modal");
    if (!modal) return;
    const lectures = getDftTheoryLectures();
    const existing = lecIdOrNull ? lectures.find(l => l.id === lecIdOrNull) : null;
    _editingLectureId = existing ? existing.id : null;

    const nextNum = existing ? existing.num : lectures.length + 1;
    const headingEl = document.getElementById("dft-ed-modal-title");
    if (headingEl) {
      headingEl.textContent = existing
        ? `\u270f\ufe0f Edit Lecture ${existing.num}: ${existing.shortTab.replace(/^L\d+:\s*/, "")}`
        : `\u2795 Add New DFT Lecture (Lecture ${nextNum})`;
    }

    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
    setVal("dft-ed-title", existing ? existing.title : `Lecture ${nextNum}: `);
    setVal("dft-ed-shorttab", existing ? existing.shortTab.replace(/^L\d+:\s*/, "") : "");
    setVal("dft-ed-level", existing ? existing.level : "Advanced");
    setVal("dft-ed-levelclass", existing ? existing.levelClass : "adv");
    setVal("dft-ed-readtime", existing ? existing.readTime : "15 min");
    setVal("dft-ed-toolpane", existing ? existing.toolPane : "electronic");
    setVal("dft-ed-author", existing ? (existing.author || getDefaultLectureAuthor()) : getDefaultLectureAuthor());
    setVal("dft-ed-affiliation", existing ? (existing.affiliation || getDefaultLectureAffiliation()) : getDefaultLectureAffiliation());
    setVal("dft-ed-subtitle", existing ? existing.subtitle : "");
    setVal("dft-ed-keywords", existing ? existing.keywords : "");
    setVal("dft-ed-objectives", existing ? (existing.objectives || []).join("\n") : "");
    setVal("dft-ed-doi-quick-input", "");
    const doiStat = document.getElementById("dft-ed-doi-status");
    if (doiStat) { doiStat.textContent = ""; doiStat.className = "dft-doi-status"; }

    setVal("dft-ed-body", existing
      ? existing.contentHtml
      : `<h3>${nextNum}.1 Core Physical Principles</h3>\n<p>Introduce the theoretical definitions and physical motivation here...</p>\n\n<div class="dft-eq-box" data-eqnum="${nextNum}.1"><div class="dft-eq-inner"><div class="dft-eq-math" data-tex="E(\\mathbf{k}) = E_0 + \\frac{\\hbar^2 k^2}{2m^*}">E(\\mathbf{k}) = E_0 + \\frac{\\hbar^2 k^2}{2m^*}</div><div class="dft-eq-num">(${nextNum}.1)</div></div><div class="dft-eq-note">Add physical explanation of symbols and units here.</div></div>\n\n<h3>${nextNum}.2 Practical Application in Data Analysis</h3>\n<p>Describe how researchers apply this concept on real CASTEP calculations.</p>`
    );

    const refsListEl = document.getElementById("dft-ed-refs-list");
    if (refsListEl) {
      refsListEl.innerHTML = "";
      const refs = existing && Array.isArray(existing.references) ? existing.references : [];
      refs.forEach(r => addDftRefRow(r, false));
    }

    const vis = document.getElementById("dft-ed-visual");
    if (vis && !vis.dataset.dblBound) {
      vis.dataset.dblBound = "1";
      vis.addEventListener("dblclick", (ev) => {
        const eqBox = ev.target.closest(".dft-eq-box");
        if (eqBox) {
          ev.preventDefault();
          openDftEquationBuilder(eqBox);
          return;
        }
        const inl = ev.target.closest(".dft-inline-math[data-tex]");
        if (inl) {
          ev.preventDefault();
          openDftEquationBuilder(inl);
        }
      });
    }

    modal.style.display = "flex";
    document.body.style.overflow = "hidden";
    _editorMode = "code";
    setDftEditorMode("split");

    setTimeout(() => {
      const titleInput = document.getElementById("dft-ed-title");
      if (titleInput) titleInput.focus();
    }, 60);
  }
  window.openDftLectureEditorModal = openDftLectureEditorModal;

  function closeDftLectureEditorModal() {
    const modal = document.getElementById("dft-lecture-editor-modal");
    if (modal) modal.style.display = "none";
    document.body.style.overflow = "";
    _editingLectureId = null;
  }
  window.closeDftLectureEditorModal = closeDftLectureEditorModal;

  function collectRefsFromEditorModal() {
    const cards = document.querySelectorAll("#dft-ed-refs-list .dft-ref-edit-card");
    const refs = [];
    cards.forEach(card => {
      const authors = (card.querySelector(".dft-ref-authors")?.value || "").trim();
      const title = (card.querySelector(".dft-ref-title")?.value || "").trim();
      const venue = (card.querySelector(".dft-ref-venue")?.value || "").trim();
      const year = (card.querySelector(".dft-ref-year")?.value || "").trim();
      const doi = cleanDoiString(card.querySelector(".dft-ref-doi")?.value || "");
      if (authors || title) {
        refs.push({ authors, title, venue, year, doi });
      }
    });
    return refs;
  }

  function saveDftLectureFromModal() {
    if (!isAdminAuthorized()) {
      notifyUser("Administrator privileges required to save DFT lectures.", "error");
      return;
    }
    if (_editorMode === "visual") {
      syncDftVisualToCodeNow();
    }
    const getVal = (id) => (document.getElementById(id)?.value || "").trim();
    const title = getVal("dft-ed-title");
    const shortRaw = getVal("dft-ed-shorttab");
    const bodyHtml = document.getElementById("dft-ed-body")?.value || "";
    if (!title) {
      notifyUser("Please enter a Lecture Title.", "error");
      return;
    }
    const lectures = cloneJson(getDftTheoryLectures());
    const toolPane = getVal("dft-ed-toolpane") || "electronic";
    const objectives = (document.getElementById("dft-ed-objectives")?.value || "")
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean);
    const references = collectRefsFromEditorModal();
    const author = getVal("dft-ed-author") || getDefaultLectureAuthor();
    const affiliation = getVal("dft-ed-affiliation") || getDefaultLectureAffiliation();
    const updatedAt = formatEnglishDate(new Date());

    let savedId = _editingLectureId;
    if (_editingLectureId) {
      const idx = lectures.findIndex(l => l.id === _editingLectureId);
      if (idx >= 0) {
        const num = idx + 1;
        lectures[idx] = {
          ...lectures[idx],
          title,
          shortTab: `L${num}: ${shortRaw || title.replace(/^Lecture\s*\d+:\s*/i, "").slice(0, 22)}`,
          level: getVal("dft-ed-level") || "Intermediate",
          levelClass: getVal("dft-ed-levelclass") || "interm",
          readTime: getVal("dft-ed-readtime") || "15 min",
          toolPane,
          toolName: TOOL_META_MAP[toolPane] || "Data Analysis",
          author,
          affiliation,
          updatedAt,
          subtitle: getVal("dft-ed-subtitle"),
          keywords: getVal("dft-ed-keywords"),
          objectives,
          contentHtml: bodyHtml,
          references
        };
      }
    } else {
      const num = lectures.length + 1;
      savedId = `lec_${Date.now()}`;
      lectures.push({
        id: savedId,
        num,
        shortTab: `L${num}: ${shortRaw || title.replace(/^Lecture\s*\d+:\s*/i, "").slice(0, 22)}`,
        level: getVal("dft-ed-level") || "Advanced",
        levelClass: getVal("dft-ed-levelclass") || "adv",
        readTime: getVal("dft-ed-readtime") || "15 min",
        toolPane,
        toolName: TOOL_META_MAP[toolPane] || "Data Analysis",
        author,
        affiliation,
        updatedAt,
        title,
        subtitle: getVal("dft-ed-subtitle"),
        keywords: getVal("dft-ed-keywords"),
        objectives,
        contentHtml: bodyHtml,
        references
      });
    }

    const wasEdit = Boolean(_editingLectureId);
    closeDftLectureEditorModal();
    saveDftTheoryLectures(lectures, { focusId: savedId });
    notifyUser(wasEdit ? `Lecture updated (${updatedAt}).` : `Added new Lecture (${lectures.length} total).`, "success");
  }
  window.saveDftLectureFromModal = saveDftLectureFromModal;

  function moveDftLecture(lecId, delta) {
    if (!isAdminAuthorized()) {
      notifyUser("Administrator privileges required to reorder lectures.", "error");
      return;
    }
    const lectures = cloneJson(getDftTheoryLectures());
    const idx = lectures.findIndex(l => l.id === lecId);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= lectures.length) return;
    const [item] = lectures.splice(idx, 1);
    lectures.splice(targetIdx, 0, item);
    saveDftTheoryLectures(lectures, { focusId: lecId });
    notifyUser(`Moved lecture to position ${targetIdx + 1}.`, "success");
  }
  window.moveDftLecture = moveDftLecture;

  function deleteDftLecture(lecId) {
    if (!isAdminAuthorized()) {
      notifyUser("Administrator privileges required to delete lectures.", "error");
      return;
    }
    const lectures = cloneJson(getDftTheoryLectures());
    if (lectures.length <= 1) {
      notifyUser("At least one lecture must remain in the curriculum.", "error");
      return;
    }
    const idx = lectures.findIndex(l => l.id === lecId);
    if (idx < 0) return;
    const lec = lectures[idx];
    if (!window.confirm(`Delete "${lec.title}" from the DFT Theory curriculum?`)) return;
    lectures.splice(idx, 1);
    const nextFocus = (lectures[Math.min(idx, lectures.length - 1)] || lectures[0]).id;
    saveDftTheoryLectures(lectures, { focusId: nextFocus });
    notifyUser(`Deleted "${lec.shortTab}" (${lectures.length} lectures remaining).`, "success");
  }
  window.deleteDftLecture = deleteDftLecture;

  function resetDftLecturesToDefault() {
    if (!isAdminAuthorized()) {
      notifyUser("Administrator privileges required to reset built-in lectures.", "error");
      return;
    }
    if (!window.confirm("Restore all 12 built-in DFT Theory lectures, 10-question quizzes, and references? Any custom lecture edits will be replaced.")) {
      return;
    }
    const defaults = cloneJson(DEFAULT_LECTURES);
    saveDftTheoryLectures(defaults, { focusId: "lec1", reason: "Reset Default 12 DFT Lectures & Quizzes" });
    notifyUser("Restored all 12 built-in DFT lectures & quizzes.", "success");
  }
  window.resetDftLecturesToDefault = resetDftLecturesToDefault;


  // =========================================================================
  // INTERACTIVE TIMED QUIZ ENGINE + FOCUS EXAM MODE + PROCTORING + GRADEBOOK
  // =========================================================================
  const MAX_ATTEMPTS_PER_LECTURE = 2;
  const QUIZ_INFLIGHT_KEY = "dft_quiz_inflight_v1";
  const QUIZ_REFRESH_NOTICE_KEY = "dft_quiz_refresh_notice_v1";
  let _activeQuizAttempt = null;
  let _quizTimerId = null;
  let _editingQuizLecId = null;
  let _scoresViewMode = "matrix"; // "matrix" | "log"
  let _examMonitorAttached = false;
  let _examVisibilityHandler = null;
  let _examBlurHandler = null;
  let _examFocusHandler = null;
  let _examCopyHandler = null;
  let _examBeforeUnloadHandler = null;
  let _examPageHideHandler = null;
  let _examScrollHandler = null;
  let _examScrollRaf = 0;

  function shuffleArrayFisherYates(items) {
    const arr = items.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function clearDftQuizTimer() {
    if (_quizTimerId) {
      clearInterval(_quizTimerId);
      _quizTimerId = null;
    }
  }

  function updateDftExamFocusMode() {
    const tabEl = document.getElementById("tab-dft-theory");
    if (!tabEl) return;
    const inExam = Boolean(
      _activeQuizAttempt &&
      _activeQuizAttempt.lecId === _activeLectureId &&
      document.getElementById("dft-quiz-container")
    );
    tabEl.classList.toggle("dft-exam-focus", inExam);
  }

  function formatMmSs(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function formatDurationLabel(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    if (m <= 0) return `${r}s`;
    return `${m}m ${String(r).padStart(2, "0")}s`;
  }

  function getDftQuizUserInfo() {
    if (typeof STATE === "undefined" || !STATE.auth || !STATE.auth.isLoggedIn) {
      return { isLoggedIn: false, isAdmin: false, email: "", name: "", role: "Visitor" };
    }
    const isAdmin = isAdminAuthorized();
    const rawEmail = String(STATE.auth.email || (isAdmin ? (STATE.profile?.email || "admin") : "")).trim().toLowerCase();
    const regUser = (STATE.usersRegistry && rawEmail && STATE.usersRegistry[rawEmail]) ? STATE.usersRegistry[rawEmail] : null;
    const displayName = String(
      (regUser && regUser.name) ||
      STATE.auth.displayName ||
      STATE.auth.name ||
      (isAdmin ? (STATE.profile?.name || "Admin") : rawEmail) ||
      "Registered User"
    ).trim();
    return {
      isLoggedIn: true,
      isAdmin,
      email: rawEmail || (isAdmin ? "admin" : ""),
      name: displayName,
      role: isAdmin ? "Admin" : "User"
    };
  }

  function getDeletedQuizIdsSet() {
    if (typeof window.getDeletedDftQuizMap === "function") {
      return new Set(Object.keys(window.getDeletedDftQuizMap()));
    }
    const ids = new Set();
    try {
      const v2 = localStorage.getItem("dft_quiz_deleted_scores_v2");
      if (v2) {
        const obj = JSON.parse(v2);
        if (obj && typeof obj === "object") Object.keys(obj).forEach(k => ids.add(String(k)));
      }
      const raw = localStorage.getItem(QUIZ_DELETED_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) arr.forEach(k => ids.add(String(k)));
      }
    } catch (_) {}
    return ids;
  }

  function markDeletedQuizAttemptIds(attemptIds) {
    const ids = (Array.isArray(attemptIds) ? attemptIds : [attemptIds]).map(x => String(x || "")).filter(Boolean);
    if (!ids.length) return;
    if (typeof window.getDeletedDftQuizMap === "function" && typeof window.persistDeletedDftQuizMap === "function") {
      const m = window.getDeletedDftQuizMap();
      const now = Date.now();
      ids.forEach(id => { m[id] = now; });
      window.persistDeletedDftQuizMap(m);
      return;
    }
    const del = getDeletedQuizIdsSet();
    ids.forEach(id => del.add(id));
    try { localStorage.setItem(QUIZ_DELETED_KEY, JSON.stringify(Array.from(del))); } catch (_) {}
  }

  function loadAllDftQuizAttempts() {
    const delSet = getDeletedQuizIdsSet();
    const byId = new Map();
    const ingest = (arr, fallbackUser = null) => {
      if (!Array.isArray(arr)) return;
      arr.forEach(a => {
        if (!a || typeof a !== "object" || !a.lectureId) return;
        const id = String(a.id || `${a.userEmail || ""}_${a.lectureId}_${a.submittedAtIso || ""}`);
        if (delSet.has(id)) return;
        if (!byId.has(id)) {
          byId.set(id, {
            ...a,
            id,
            userEmail: String(a.userEmail || fallbackUser?.email || "").trim().toLowerCase(),
            userName: String(a.userName || fallbackUser?.name || a.userEmail || "User").trim()
          });
        }
      });
    };

    try {
      const raw = localStorage.getItem(QUIZ_SCORES_KEY);
      if (raw) ingest(JSON.parse(raw));
    } catch (_) {}

    if (typeof STATE !== "undefined") {
      if (STATE.masterData && Array.isArray(STATE.masterData.dft_quiz_attempts)) {
        ingest(STATE.masterData.dft_quiz_attempts);
      }
      if (STATE.usersRegistry && typeof STATE.usersRegistry === "object") {
        Object.entries(STATE.usersRegistry).forEach(([em, u]) => {
          if (u && u.workspace && Array.isArray(u.workspace.dft_quiz_attempts)) {
            ingest(u.workspace.dft_quiz_attempts, { email: em, name: u.name || em });
          }
        });
      }
    }

    return Array.from(byId.values()).sort((a, b) => {
      const ta = new Date(a.submittedAtIso || 0).getTime() || 0;
      const tb = new Date(b.submittedAtIso || 0).getTime() || 0;
      return tb - ta;
    });
  }
  window.loadAllDftQuizAttempts = loadAllDftQuizAttempts;

  function getUserLectureAttempts(lecId, user) {
    if (!user || !user.isLoggedIn) return [];
    const targetEmail = String(user.email || "").trim().toLowerCase();
    return loadAllDftQuizAttempts().filter(a => {
      if (a.lectureId !== lecId) return false;
      const aEm = String(a.userEmail || "").trim().toLowerCase();
      return aEm === targetEmail || (!aEm && user.isAdmin);
    });
  }

  function computeIntegritySummary(integ) {
    const s = integ || {};
    const tabSwitches = Number(s.tabSwitches) || 0;
    const windowBlurs = Number(s.windowBlurs) || 0;
    const siteNavLeaves = Number(s.siteNavLeaves) || 0;
    const copyAttempts = Number(s.copyAttempts) || 0;
    const refreshAttempts = Number(s.refreshAttempts) || (s.refreshAbuse ? 1 : 0);
    const awayTimeSec = Math.max(0, Math.round(Number(s.awayTimeSec) || 0));
    const totalSwitches = tabSwitches + windowBlurs + siteNavLeaves;

    let status = "clean";
    let label = "Serious (Clean)";
    if (refreshAttempts >= 1) {
      status = "flagged";
      label = "Flagged (Page Refresh)";
    } else if (totalSwitches >= 3 || awayTimeSec > 15 || copyAttempts >= 2) {
      status = "flagged";
      label = "Flagged (Distracted)";
    } else if (totalSwitches >= 1 || awayTimeSec >= 3 || copyAttempts >= 1) {
      status = "caution";
      label = "Caution (Switched)";
    }
    return {
      status,
      label,
      totalSwitches,
      tabSwitches,
      windowBlurs,
      siteNavLeaves,
      copyAttempts,
      refreshAttempts,
      refreshAbuse: refreshAttempts >= 1 || Boolean(s.refreshAbuse),
      awayTimeSec,
      events: Array.isArray(s.events) ? s.events.slice(0, 25) : []
    };
  }

  function syncPinnedQuizBarNow() {
    _examScrollRaf = 0;
    const bar = document.getElementById("dft-quiz-sticky-bar");
    const spacer = document.getElementById("dft-quiz-sticky-spacer");
    const container = document.getElementById("dft-quiz-container");
    if (!bar || !spacer || !container || !_activeQuizAttempt || _activeQuizAttempt.submitted) {
      if (spacer) spacer.style.display = "none";
      if (bar) {
        bar.classList.remove("is-fixed");
        bar.style.top = "";
        bar.style.left = "";
        bar.style.width = "";
      }
      return;
    }
    const hdr = document.querySelector(".top-app-header");
    const hdrBottom = hdr ? Math.max(0, Math.ceil(hdr.getBoundingClientRect().bottom)) : 0;
    const targetTop = hdrBottom + 8;
    const anchor = bar.classList.contains("is-fixed") ? spacer : bar;
    const anchorRect = anchor.getBoundingClientRect();
    const listWrap = container.querySelector(".dft-quiz-questions") || container;
    const wrapRect = listWrap.getBoundingClientRect();
    const shouldPin = anchorRect.top <= targetTop && wrapRect.bottom > (targetTop + 48) && wrapRect.width > 120;
    if (shouldPin) {
      const h = bar.offsetHeight || 52;
      spacer.style.height = `${h + 14}px`;
      spacer.style.display = "block";
      bar.classList.add("is-fixed");
      bar.style.top = `${targetTop}px`;
      bar.style.left = `${Math.round(wrapRect.left)}px`;
      bar.style.width = `${Math.round(wrapRect.width)}px`;
    } else {
      spacer.style.display = "none";
      bar.classList.remove("is-fixed");
      bar.style.top = "";
      bar.style.left = "";
      bar.style.width = "";
    }
  }

  function scheduleSyncPinnedQuizBar() {
    if (_examScrollRaf) return;
    _examScrollRaf = window.requestAnimationFrame(syncPinnedQuizBarNow);
  }

  function persistInflightQuizDraft() {
    if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
    const user = getDftQuizUserInfo();
    if (!user.isLoggedIn) return;
    const lectures = getDftTheoryLectures();
    const lec = lectures.find(l => l.id === _activeQuizAttempt.lecId);
    const payload = {
      id: _activeQuizAttempt.draftId,
      userEmail: user.email,
      userName: user.name,
      userRole: user.role,
      lecId: _activeQuizAttempt.lecId,
      lectureNum: lec ? lec.num : 1,
      lectureTitle: lec ? lec.shortTab : _activeQuizAttempt.lecId,
      quizTitle: _activeQuizAttempt.quizTitle,
      attemptNum: _activeQuizAttempt.attemptNum,
      passingPct: _activeQuizAttempt.passingPct,
      durationSec: _activeQuizAttempt.durationSec,
      remainingSec: _activeQuizAttempt.remainingSec,
      startedAtMs: _activeQuizAttempt.startedAtMs,
      items: _activeQuizAttempt.items,
      integrity: _activeQuizAttempt.integrity,
      updatedAtMs: Date.now()
    };
    try { localStorage.setItem(QUIZ_INFLIGHT_KEY, JSON.stringify(payload)); } catch (_) {}
  }

  function clearInflightQuizDraft() {
    try { localStorage.removeItem(QUIZ_INFLIGHT_KEY); } catch (_) {}
  }

  function buildGradedRecordFromAttempt(att, user, opts = {}) {
    const lectures = getDftTheoryLectures();
    const lec = lectures.find(l => l.id === (att.lecId || att.lectureId)) || lectures[0];
    let score = 0;
    (att.items || []).forEach(it => {
      if (it.selectedOptIdx !== null && it.options[it.selectedOptIdx]?.isCorrect) score++;
    });
    const total = (att.items || []).length;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    const passingPct = Number(att.passingPct) || 70;
    const passed = pct >= passingPct;
    const durSec = Math.max(30, Number(att.durationSec) || 600);
    const remSec = Math.max(0, Math.min(durSec, Number(att.remainingSec) ?? durSec));
    const elapsedSec = Math.max(1, Math.min(durSec, durSec - remSec));
    const priorAttempts = user && user.isLoggedIn ? getUserLectureAttempts(att.lecId || att.lectureId, user) : [];
    const attemptNum = Math.max(Number(att.attemptNum) || 1, priorAttempts.length + 1);
    const revealAnswers = attemptNum >= MAX_ATTEMPTS_PER_LECTURE;
    const integ = cloneJson(att.integrity || {});
    if (opts.isRefresh) {
      integ.refreshAbuse = true;
      integ.refreshAttempts = (Number(integ.refreshAttempts) || 0) + 1;
      integ.events = Array.isArray(integ.events) ? integ.events : [];
      integ.events.push({ type: "refresh", label: "Page refreshed mid-exam (Auto-Submitted)", atSec: elapsedSec });
    } else if (opts.isEarlyExit) {
      integ.events = Array.isArray(integ.events) ? integ.events : [];
      integ.events.push({ type: "early-exit", label: "Exited exam early (Auto-Submitted)", atSec: elapsedSec });
    }
    const integSummary = computeIntegritySummary(integ);
    const now = new Date();
    const recordId = String(att.id || att.draftId || `dftq_${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`);
    const record = {
      id: recordId,
      userEmail: (user && user.email) || att.userEmail || "",
      userName: (user && user.name) || att.userName || "User",
      userRole: (user && user.role) || att.userRole || "User",
      lectureId: att.lecId || att.lectureId,
      lectureNum: lec ? lec.num : (att.lectureNum || 1),
      lectureTitle: lec ? lec.shortTab : (att.lectureTitle || att.lecId),
      quizTitle: att.quizTitle || "Lecture Mastery Check",
      attemptNum,
      score,
      total,
      pct,
      passed,
      passingPct,
      durationLimitSec: durSec,
      timeSpentSec: elapsedSec,
      autoSubmitted: Boolean(opts.isAuto || opts.isRefresh || opts.isEarlyExit),
      refreshSubmitted: Boolean(opts.isRefresh),
      exitSubmitted: Boolean(opts.isEarlyExit),
      integrity: integSummary,
      ...(revealAnswers ? { reviewItems: cloneJson(att.items || []) } : {}),
      submittedAtIso: now.toISOString(),
      submittedAtLocal: typeof getGmt9NowStr === "function" ? getGmt9NowStr() : now.toLocaleString()
    };
    return { record, lec, revealAnswers };
  }

  function persistSyncRecordToLocalStores(record) {
    try {
      const raw = localStorage.getItem(QUIZ_SCORES_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      const next = [record, ...(Array.isArray(arr) ? arr.filter(x => x && x.id !== record.id) : [])];
      localStorage.setItem(QUIZ_SCORES_KEY, JSON.stringify(next));
    } catch (_) {}
    try {
      const regRaw = localStorage.getItem("matsci_users_registry_v1");
      if (regRaw && record.userEmail) {
        const reg = JSON.parse(regRaw);
        const u = reg && reg[record.userEmail];
        if (u) {
          u.workspace = u.workspace || {};
          const prev = Array.isArray(u.workspace.dft_quiz_attempts) ? u.workspace.dft_quiz_attempts : [];
          u.workspace.dft_quiz_attempts = [record, ...prev.filter(x => x && x.id !== record.id)];
          u.updatedAtMs = Date.now();
          localStorage.setItem("matsci_users_registry_v1", JSON.stringify(reg));
        }
      }
    } catch (_) {}
  }

  function finalizeInflightOnUnload() {
    if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
    flushExamAwayDuration();
    const user = getDftQuizUserInfo();
    const att = _activeQuizAttempt;
    att.submitted = true;
    clearDftQuizTimer();
    const { record, revealAnswers } = buildGradedRecordFromAttempt(att, user, { isAuto: true, isRefresh: true });
    clearInflightQuizDraft();
    persistSyncRecordToLocalStores(record);
    try {
      localStorage.setItem(QUIZ_REFRESH_NOTICE_KEY, JSON.stringify({
        record,
        revealAnswers,
        items: revealAnswers ? att.items : []
      }));
    } catch (_) {}
  }

  function consumePendingInflightOrRefreshNotice() {
    if (_activeQuizAttempt && !_activeQuizAttempt.submitted) {
      // Active exam is live in memory during an in-page SPA tab switch, not a browser refresh
      return null;
    }
    if (typeof STATE === "undefined" || !STATE.auth) {
      // Wait for app.js bootstrap so STATE.auth & STATE.usersRegistry are ready before finalizing/clearing
      return null;
    }
    const sessInfo = getDftQuizUserInfo();
    let sessEmail = sessInfo.isLoggedIn ? sessInfo.email : "";
    let sessIsLoggedIn = sessInfo.isLoggedIn;
    if (!sessIsLoggedIn) {
      try {
        const rawSess = localStorage.getItem("matsci_admin_session_v4");
        if (rawSess) {
          const parsed = JSON.parse(rawSess);
          if (parsed && parsed.isLoggedIn) {
            sessIsLoggedIn = true;
            sessEmail = String(parsed.email || (parsed.isAdmin ? "admin" : "")).trim().toLowerCase();
          }
        }
      } catch (_) {}
    }

    // 1. Fail-safe: finalize any unsubmitted inflight draft if pagehide didn't complete it
    try {
      const draftRaw = localStorage.getItem(QUIZ_INFLIGHT_KEY);
      if (draftRaw) {
        const draft = JSON.parse(draftRaw);
        if (draft && (draft.lecId || draft.lectureId)) {
          const draftEmail = String(draft.userEmail || "").trim().toLowerCase();
          const pseudoUser = {
            isLoggedIn: true,
            isAdmin: draft.userRole === "Admin",
            email: draftEmail,
            name: draft.userName || draftEmail,
            role: draft.userRole || "User"
          };
          const { record, revealAnswers } = buildGradedRecordFromAttempt(draft, pseudoUser, { isAuto: true, isRefresh: true });
          clearInflightQuizDraft();
          saveDftQuizAttemptRecord(record);
          localStorage.setItem(QUIZ_REFRESH_NOTICE_KEY, JSON.stringify({
            record,
            revealAnswers,
            items: revealAnswers ? draft.items : []
          }));
        }
      }
    } catch (_) {}

    // 2. Apply pending refresh notice when matching user returns after reload
    try {
      const notRaw = localStorage.getItem(QUIZ_REFRESH_NOTICE_KEY);
      if (!notRaw) return null;
      const notice = JSON.parse(notRaw);
      if (!notice || !notice.record || !notice.record.lectureId) {
        localStorage.removeItem(QUIZ_REFRESH_NOTICE_KEY);
        return null;
      }
      const rec = notice.record;
      const recEmail = String(rec.userEmail || "").trim().toLowerCase();
      if (!sessIsLoggedIn || (sessEmail && recEmail && sessEmail !== recEmail)) {
        return null;
      }
      localStorage.removeItem(QUIZ_REFRESH_NOTICE_KEY);
      // Ensure record is saved into STATE (in case pagehide saved before load)
      saveDftQuizAttemptRecord(rec);
      const rev = Boolean(notice.revealAnswers || Number(rec.attemptNum) >= MAX_ATTEMPTS_PER_LECTURE);
      _activeQuizAttempt = {
        draftId: rec.id,
        lecId: rec.lectureId,
        attemptNum: rec.attemptNum || 1,
        quizTitle: rec.quizTitle,
        passingPct: rec.passingPct || 70,
        durationMinutes: Math.round((rec.durationLimitSec || 600) / 60),
        durationSec: rec.durationLimitSec || 600,
        remainingSec: Math.max(0, (rec.durationLimitSec || 600) - (rec.timeSpentSec || 0)),
        startedAtMs: Date.now(),
        items: Array.isArray(notice.items) && notice.items.length ? notice.items : (Array.isArray(rec.reviewItems) ? rec.reviewItems : []),
        submitted: true,
        revealAnswers: rev,
        refreshWarning: true,
        integrity: rec.integrity || null,
        result: rec
      };
      notifyUser(
        `Warning: Page refresh detected during exam! Attempt ${rec.attemptNum}/${MAX_ATTEMPTS_PER_LECTURE} was automatically submitted (${rec.score}/${rec.total}, ${rec.pct}%).`,
        "error"
      );
      return rec;
    } catch (_) {
      return null;
    }
  }

  function refreshLiveIntegrityUi() {
    if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
    const integ = _activeQuizAttempt.integrity;
    if (integ && integ.lastAwayAtMs) {
      // Live elapsed away readout keeps live status current
    }
    const summary = computeIntegritySummary(integ);
    const pill = document.getElementById("dft-quiz-integrity-live");
    if (pill) {
      pill.className = `dft-quiz-integrity-pill is-${summary.status}`;
      pill.innerHTML = summary.totalSwitches === 0 && summary.copyAttempts === 0
        ? "&#128994; Focused: 0 switches"
        : `${summary.status === "flagged" ? "&#128308;" : "&#128993;"} ${summary.totalSwitches} switch${summary.totalSwitches === 1 ? "" : "es"} &bull; ${summary.awayTimeSec}s away`;
    }
    const alertBox = document.getElementById("dft-quiz-integrity-alert");
    if (alertBox) {
      if (summary.totalSwitches > 0 || summary.copyAttempts > 0) {
        alertBox.style.display = "flex";
        alertBox.innerHTML = `
          <span>&#9888;&#65039; <strong>Integrity Monitor Alert:</strong> Left exam focus <strong>${summary.totalSwitches} time(s)</strong> (Tabs: ${summary.tabSwitches}, Windows: ${summary.windowBlurs}, Site Tabs: ${summary.siteNavLeaves}, Away: ${summary.awayTimeSec}s${summary.copyAttempts ? `, Copy: ${summary.copyAttempts}` : ""}). This is recorded for instructor review.</span>
          <span style="font-size:11px; opacity:0.85;">Status: ${escHtml(summary.label)}</span>`;
      } else {
        alertBox.style.display = "none";
      }
    }
  }

  function recordExamAwayStart(kind, label) {
    if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
    const integ = _activeQuizAttempt.integrity;
    if (!integ) return;
    const now = Date.now();
    if (kind === "tab") {
      integ.tabSwitches++;
      integ.lastHiddenAtMs = now;
    } else if (kind === "blur") {
      if (integ.lastHiddenAtMs && (now - integ.lastHiddenAtMs) < 400) return;
      if (integ.lastBlurAtMs && (now - integ.lastBlurAtMs) < 400) return;
      integ.windowBlurs++;
      integ.lastBlurAtMs = now;
    } else if (kind === "site-tab") {
      integ.siteNavLeaves++;
    } else if (kind === "copy") {
      integ.copyAttempts++;
    }
    if ((kind === "tab" || kind === "blur" || kind === "site-tab") && !integ.lastAwayAtMs) {
      integ.lastAwayAtMs = now;
    }
    const secOffset = Math.max(0, Math.round((now - _activeQuizAttempt.startedAtMs) / 1000));
    if (integ.events.length < 30) {
      integ.events.push({ type: kind, label, atSec: secOffset });
    }
    persistInflightQuizDraft();
    refreshLiveIntegrityUi();
  }

  function flushExamAwayDuration() {
    if (!_activeQuizAttempt || !_activeQuizAttempt.integrity) return;
    const integ = _activeQuizAttempt.integrity;
    if (integ.lastAwayAtMs) {
      const deltaSec = Math.max(0, (Date.now() - integ.lastAwayAtMs) / 1000);
      integ.awayTimeSec = Number(integ.awayTimeSec || 0) + deltaSec;
      integ.lastAwayAtMs = null;
      persistInflightQuizDraft();
      refreshLiveIntegrityUi();
    }
  }

  function attachDftExamMonitor() {
    detachDftExamMonitor();
    _examVisibilityHandler = () => {
      if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
      if (document.hidden) {
        recordExamAwayStart("tab", "Switched browser tab / minimized window");
      } else {
        flushExamAwayDuration();
      }
    };
    _examBlurHandler = () => {
      if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
      setTimeout(() => {
        if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
        if (!document.hidden) {
          recordExamAwayStart("blur", "Window lost focus (switched application/window)");
        }
      }, 120);
    };
    _examFocusHandler = () => {
      if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
      flushExamAwayDuration();
    };
    _examCopyHandler = (ev) => {
      if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
      if (ev.target && ev.target.closest && ev.target.closest("#dft-quiz-container")) {
        recordExamAwayStart("copy", "Copied content during active quiz");
      }
    };
    _examBeforeUnloadHandler = (ev) => {
      if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
      persistInflightQuizDraft();
      ev.preventDefault();
      ev.returnValue = "An exam is in progress. Refreshing or leaving will automatically submit your current answers!";
      return ev.returnValue;
    };
    _examPageHideHandler = () => {
      if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
      finalizeInflightOnUnload();
    };
    _examScrollHandler = () => scheduleSyncPinnedQuizBar();

    document.addEventListener("visibilitychange", _examVisibilityHandler);
    window.addEventListener("blur", _examBlurHandler);
    window.addEventListener("focus", _examFocusHandler);
    document.addEventListener("copy", _examCopyHandler);
    window.addEventListener("beforeunload", _examBeforeUnloadHandler);
    window.addEventListener("pagehide", _examPageHideHandler);
    window.addEventListener("scroll", _examScrollHandler, { passive: true });
    window.addEventListener("resize", _examScrollHandler, { passive: true });
    _examMonitorAttached = true;
    scheduleSyncPinnedQuizBar();
  }

  function detachDftExamMonitor() {
    if (!_examMonitorAttached) return;
    if (_examVisibilityHandler) document.removeEventListener("visibilitychange", _examVisibilityHandler);
    if (_examBlurHandler) window.removeEventListener("blur", _examBlurHandler);
    if (_examFocusHandler) window.removeEventListener("focus", _examFocusHandler);
    if (_examCopyHandler) document.removeEventListener("copy", _examCopyHandler);
    if (_examBeforeUnloadHandler) window.removeEventListener("beforeunload", _examBeforeUnloadHandler);
    if (_examPageHideHandler) window.removeEventListener("pagehide", _examPageHideHandler);
    if (_examScrollHandler) {
      window.removeEventListener("scroll", _examScrollHandler);
      window.removeEventListener("resize", _examScrollHandler);
    }
    _examVisibilityHandler = null;
    _examBlurHandler = null;
    _examFocusHandler = null;
    _examCopyHandler = null;
    _examBeforeUnloadHandler = null;
    _examPageHideHandler = null;
    _examScrollHandler = null;
    _examMonitorAttached = false;
    syncPinnedQuizBarNow();
  }

  function onDftSiteTabChanged(tabId) {
    if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
    if (tabId && tabId !== "dft-theory") {
      recordExamAwayStart("site-tab", `Navigated away to website tab: ${tabId}`);
      notifyUser("Leaving the exam tab was recorded by the assessment focus monitor.", "warning");
    } else if (tabId === "dft-theory") {
      flushExamAwayDuration();
      updateDftExamFocusMode();
    }
  }
  window.onDftSiteTabChanged = onDftSiteTabChanged;

  function saveDftQuizAttemptRecord(attempt) {
    const existing = loadAllDftQuizAttempts().filter(x => x.id !== attempt.id);
    const updatedAll = [attempt, ...existing];
    try {
      localStorage.setItem(QUIZ_SCORES_KEY, JSON.stringify(updatedAll));
    } catch (_) {}

    if (typeof STATE !== "undefined") {
      const activePersonal = typeof getActivePersonalWorkspaceEmail === "function" ? getActivePersonalWorkspaceEmail() : null;
      if (activePersonal && STATE.usersRegistry && STATE.usersRegistry[activePersonal]) {
        const u = STATE.usersRegistry[activePersonal];
        u.workspace = u.workspace || {};
        const prevWs = Array.isArray(u.workspace.dft_quiz_attempts) ? u.workspace.dft_quiz_attempts : [];
        u.workspace.dft_quiz_attempts = [attempt, ...prevWs.filter(x => x && x.id !== attempt.id)];
        u.updatedAtMs = Date.now();
        if (typeof getGmt9NowStr === "function") u.lastUpdatedAt = getGmt9NowStr();
        if (typeof persistUsersRegistryLocal === "function") persistUsersRegistryLocal();
      } else {
        STATE.masterData = STATE.masterData || {};
        const prevMaster = Array.isArray(STATE.masterData.dft_quiz_attempts) ? STATE.masterData.dft_quiz_attempts : [];
        STATE.masterData.dft_quiz_attempts = [attempt, ...prevMaster.filter(x => x && x.id !== attempt.id)];
      }
      if (typeof saveStaticDb === "function") {
        try { saveStaticDb({ reason: `DFT Quiz Attempt (${attempt.lectureTitle})` }); } catch (_) {}
      }
    }
    return updatedAll;
  }

  function buildQuizHeaderHtml(lec, user, myAttempts = []) {
    const qCfg = normalizeQuizConfig(lec.quiz, lec.id, lec.num);
    const qCount = qCfg.questions.length;
    const used = Array.isArray(myAttempts) ? myAttempts.length : 0;
    const left = Math.max(0, MAX_ATTEMPTS_PER_LECTURE - used);
    const attPill = !user.isLoggedIn
      ? `<span class="dft-quiz-pill">&#127915; Max Attempts: ${MAX_ATTEMPTS_PER_LECTURE} per lecture</span>`
      : left > 0
        ? `<span class="dft-quiz-pill is-attempts">&#127915; Attempts Left: ${left} / ${MAX_ATTEMPTS_PER_LECTURE}</span>`
        : `<span class="dft-quiz-pill is-exhausted">&#128274; Attempts Left: 0 / ${MAX_ATTEMPTS_PER_LECTURE}</span>`;

    const inExam = Boolean(_activeQuizAttempt && _activeQuizAttempt.lecId === lec.id);
    const adminBtns = (user.isAdmin && !inExam) ? `
      <div class="dft-quiz-head-actions">
        <button type="button" class="btn btn-outline btn-sm" onclick="openDftQuizEditorModal('${escHtml(lec.id)}')" title="Customize quiz questions, answers, and countdown time limit">&#9999;&#65039; Customize Quiz &amp; Timer</button>
        <button type="button" class="btn btn-outline btn-sm" onclick="openDftQuizScoresModal('${escHtml(lec.id)}')" title="View scores, integrity status, and reset user attempts">&#128202; View User Scores</button>
      </div>` : "";
    return `
      <div class="dft-quiz-head">
        <div>
          <div class="dft-quiz-eyebrow">ASSESSMENT &bull; MAX ${MAX_ATTEMPTS_PER_LECTURE} ATTEMPTS &bull; FOCUSED EXAM MODE</div>
          <h3 class="dft-quiz-title" id="dft-sec-${escHtml(lec.id)}-quiz-h">&#128221; ${escHtml(qCfg.title)}</h3>
          <div class="dft-quiz-meta-pills">
            <span class="dft-quiz-pill">&#10067; ${qCount} Question${qCount === 1 ? "" : "s"}</span>
            <span class="dft-quiz-pill">&#9201; Time Limit: ${qCfg.durationMinutes} min</span>
            <span class="dft-quiz-pill">&#127919; Pass: &ge;${qCfg.passingPct}%</span>
            ${attPill}
          </div>
        </div>
        ${adminBtns}
      </div>`;
  }

  function buildIntegrityBadgeHtml(integObj) {
    if (!integObj || typeof integObj !== "object") {
      return `<span class="dft-quiz-integrity-pill is-clean">&#128338; Focus Not Monitored (Legacy)</span>`;
    }
    const s = computeIntegritySummary(integObj);
    const ico = s.status === "clean" ? "&#128994;" : (s.status === "caution" ? "&#128993;" : "&#128308;");
    const details = s.status === "clean"
      ? "Serious \u2022 0 tab/window switches"
      : `${s.label} \u2022 ${s.totalSwitches} switch(es), ${s.awayTimeSec}s away${s.refreshAttempts ? `, ${s.refreshAttempts} refresh` : ""}${s.copyAttempts ? `, ${s.copyAttempts} copy` : ""}`;
    return `<span class="dft-quiz-integrity-pill is-${s.status}">${ico} ${escHtml(details)}</span>`;
  }

  function renderDftQuizPanel(lecInput = null) {
    const container = document.getElementById("dft-quiz-container");
    if (!container) return;
    const lectures = getDftTheoryLectures();
    const lec = lecInput || lectures.find(l => l.id === _activeLectureId) || lectures[0];
    if (!lec) return;

    const user = getDftQuizUserInfo();
    const qCfg = normalizeQuizConfig(lec.quiz, lec.id, lec.num);
    const myAttempts = user.isLoggedIn ? getUserLectureAttempts(lec.id, user) : [];
    const attemptsUsed = myAttempts.length;
    const attemptsLeft = Math.max(0, MAX_ATTEMPTS_PER_LECTURE - attemptsUsed);

    updateDftExamFocusMode();
    const headHtml = buildQuizHeaderHtml(lec, user, myAttempts);

    // 1. Strict Login Gate for Guests
    if (!user.isLoggedIn) {
      container.innerHTML = `
        ${headHtml}
        <div class="dft-quiz-gate" data-quiz-gate="locked">
          <div class="dft-quiz-gate-info">
            <div class="dft-quiz-gate-title">&#128274; Sign In Required to Attempt This Test</div>
            <div class="dft-quiz-gate-desc">
              Please sign in with your registered User or Admin account to start the <strong>${qCfg.questions.length}-question timed mastery quiz</strong>
              (time limit: <strong>${qCfg.durationMinutes} min</strong>, max <strong>${MAX_ATTEMPTS_PER_LECTURE} attempts</strong> per lecture). Detailed answers &amp; explanations unlock after your 2nd attempt.
            </div>
          </div>
          <div class="dft-quiz-gate-cta">
            <button type="button" class="btn btn-primary btn-sm" onclick="if(typeof openAuthModal==='function') openAuthModal('signin');">&#128273; Sign In</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="if(typeof openAuthModal==='function') openAuthModal('register');">&#128221; Register</button>
          </div>
        </div>`;
      return;
    }

    // 2. Active Attempt or Post-Submission Breakdown (in Focused Exam Mode!)
    if (_activeQuizAttempt && _activeQuizAttempt.lecId === lec.id) {
      const att = _activeQuizAttempt;
      const answeredCount = att.items.filter(it => it.selectedOptIdx !== null).length;
      const totalQ = att.items.length;
      const topBarInteg = computeIntegritySummary(att.result?.integrity || att.integrity);
      const topBarIco = topBarInteg.status === "clean" ? "&#128994;" : (topBarInteg.status === "caution" ? "&#128993;" : "&#128308;");
      const examTopBar = `
        <div class="dft-quiz-exam-topbar">
          <span>&#128221; <strong>Focused Assessment Mode</strong> &mdash; Lecture ${lec.num}: ${escHtml(lec.shortTab.replace(/^L\d+:\s*/i, ""))} (Attempt ${att.attemptNum} of ${MAX_ATTEMPTS_PER_LECTURE})</span>
          <span id="dft-quiz-integrity-live" class="dft-quiz-integrity-pill is-${topBarInteg.status}">${att.submitted ? `${topBarIco} ${escHtml(topBarInteg.label)}` : "&#128994; Focused: 0 switches"}</span>
        </div>`;

      if (!att.submitted) {
        const rem = att.remainingSec;
        const timerClass = rem <= 30 ? "is-danger" : (rem <= 120 ? "is-warn" : "");
        const dots = att.items.map((it, idx) => `
          <button type="button" class="dft-quiz-jump-dot${it.selectedOptIdx !== null ? " is-answered" : ""}" onclick="scrollToDftQuizQuestion(${idx})" title="Jump to Question ${idx + 1}">${idx + 1}</button>
        `).join("");
        const topBarHtml = `
          ${examTopBar}
          <div id="dft-quiz-integrity-alert" class="dft-quiz-integrity-alert" style="display:none;"></div>
          <div id="dft-quiz-sticky-spacer" class="dft-quiz-sticky-spacer"></div>
          <div id="dft-quiz-sticky-bar" class="dft-quiz-sticky-bar">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span id="dft-quiz-timer-badge" class="dft-quiz-timer ${timerClass}">&#9201; ${formatMmSs(rem)}</span>
              <span id="dft-quiz-progress-lbl" style="font-size:12px; font-weight:700; color:#334155;">${answeredCount} / ${totalQ} Answered</span>
            </div>
            <div class="dft-quiz-jump-strip">${dots}</div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" onclick="cancelActiveDftQuiz()">&#8592; Exit to Lecture</button>
              <button type="button" class="btn btn-primary btn-sm" onclick="submitDftLectureQuiz(false)">&#128228; Submit Answers</button>
            </div>
          </div>`;

        const cardsHtml = att.items.map((it, qIdx) => {
          const letters = ["A", "B", "C", "D", "E", "F"];
          const optsHtml = it.options.map((opt, oIdx) => `
            <button type="button" class="dft-quiz-opt${it.selectedOptIdx === oIdx ? " is-selected" : ""}" onclick="selectDftQuizOption(${qIdx}, ${oIdx})">
              <span class="dft-quiz-opt-key">${letters[oIdx] || (oIdx + 1)}</span>
              <span>${opt.text}</span>
            </button>`).join("");
          return `
            <div id="dft-quiz-qcard-${qIdx}" class="dft-quiz-q-card">
              <div class="dft-quiz-q-head">
                <span class="dft-quiz-q-num">Q${qIdx + 1}</span>
                <div class="dft-quiz-q-text">${it.prompt}</div>
              </div>
              <div class="dft-quiz-opts">${optsHtml}</div>
            </div>`;
        }).join("");

        const footBtn = `
          <div class="dft-quiz-submit-row">
            <span style="font-size:12px; color:#64748b;">Verify all ${totalQ} answers before clicking Submit. Staying in this exam tab keeps your focus score clean.</span>
            <button type="button" class="btn btn-primary btn-sm" onclick="submitDftLectureQuiz(false)">&#128228; Submit Answers (${answeredCount}/${totalQ})</button>
          </div>`;

        container.innerHTML = `${examTopBar}${headHtml}${topBarHtml.replace(examTopBar, "")}<div class="dft-quiz-questions">${cardsHtml}</div>${footBtn}`;
        refreshLiveIntegrityUi();
        renderDftMathInElement(container);
        syncPinnedQuizBarNow();
        return;
      }

      // Post-submission view!
      const r = att.result;
      const revealAnswers = Boolean(att.revealAnswers || (r && Number(r.attemptNum) >= MAX_ATTEMPTS_PER_LECTURE));
      const integBadge = buildIntegrityBadgeHtml(r.integrity);
      const canRetake = attemptsLeft > 0;
      const refreshBannerHtml = (att.refreshWarning || r.refreshSubmitted)
        ? `<div class="dft-quiz-integrity-alert" style="display:flex;"><span>&#9888;&#65039; <strong>Auto-Submitted on Page Refresh:</strong> Reloading or refreshing during an active exam automatically submits your attempt immediately to prevent question-peeking. This event has been flagged to the instructor.</span></div>`
        : "";

      if (!revealAnswers) {
        // Attempt 1 Policy: ONLY show correct answer count / percentage + Integrity notice (NO answers / NO explanations!)
        container.innerHTML = `
          ${examTopBar}
          ${refreshBannerHtml}
          ${headHtml}
          <div class="dft-quiz-result-banner ${r.passed ? "is-pass" : "is-fail"}">
            <div>
              <div style="font-size:16px; font-weight:800; color:${r.passed ? "#065f46" : "#9a3412"};">
                ${r.passed ? "&#9989; Passed!" : "&#128214; Attempt 1 Recorded"} &mdash; Correct Answers: <strong>${r.score} / ${r.total}</strong> (${r.pct}%)
              </div>
              <div style="font-size:12px; color:#475569; margin-top:4px;">
                User: <strong>${escHtml(r.userName)}</strong> &bull; Attempt <strong>1 of ${MAX_ATTEMPTS_PER_LECTURE}</strong> (${attemptsLeft} remaining) &bull;
                Time Spent: <strong>${formatDurationLabel(r.timeSpentSec)}</strong> / ${qCfg.durationMinutes}m${r.autoSubmitted ? " (Auto-Submitted)" : ""} &bull; Pass: &ge;${r.passingPct}%
              </div>
              <div style="margin-top:7px;">${integBadge}</div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              ${canRetake ? `<button type="button" class="btn btn-primary btn-sm" onclick="startDftLectureQuiz('${escHtml(lec.id)}')">&#9654; Start Attempt 2 (${attemptsLeft} Left)</button>` : ""}
              <button type="button" class="btn btn-outline btn-sm" onclick="closeDftQuizSummary()">&#8592; Back to Lecture</button>
            </div>
          </div>
          <div class="dft-quiz-attempt1-lock">
            <strong>&#128274; Answers &amp; Explanations Locked After Attempt 1:</strong>
            To keep your second attempt a genuine check of mastery, individual correct/wrong question choices and explanations are not disclosed after Attempt 1—only your total correct count (<strong>${r.score} / ${r.total}</strong>) is shown.
            Once you complete <strong>Attempt 2</strong>, all answers and step-by-step explanations unlock immediately.
          </div>`;
        renderDftMathInElement(container);
        return;
      }

      // Attempt 2+ Policy: Reveal BOTH score AND full Q1-Q10 answers & explanations!
      const dots = att.items.map((it, idx) => {
        const isRight = it.selectedOptIdx !== null && it.options[it.selectedOptIdx]?.isCorrect;
        return `<button type="button" class="dft-quiz-jump-dot ${isRight ? "is-correct" : "is-wrong"}" onclick="scrollToDftQuizQuestion(${idx})">${idx + 1}</button>`;
      }).join("");
      const topBarHtml = `
        ${examTopBar}
        ${refreshBannerHtml}
        ${headHtml}
        <div class="dft-quiz-result-banner ${r.passed ? "is-pass" : "is-fail"}">
          <div>
            <div style="font-size:16px; font-weight:800; color:${r.passed ? "#065f46" : "#9a3412"};">
              ${r.passed ? "&#9989; Passed!" : "&#128214; Review Recommended"} &mdash; Score: <strong>${r.score} / ${r.total}</strong> (${r.pct}%)
            </div>
            <div style="font-size:12px; color:#475569; margin-top:4px;">
              User: <strong>${escHtml(r.userName)}</strong> &bull; Attempt <strong>${r.attemptNum} of ${MAX_ATTEMPTS_PER_LECTURE}</strong> (${attemptsLeft} remaining) &bull;
              Time Spent: <strong>${formatDurationLabel(r.timeSpentSec)}</strong> / ${qCfg.durationMinutes}m${r.autoSubmitted ? " (Auto-Submitted)" : ""} &bull; Pass: &ge;${r.passingPct}%
            </div>
            <div style="margin-top:7px;">${integBadge}</div>
            <div class="dft-quiz-jump-strip" style="margin-top:8px;">${dots}</div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${canRetake ? `<button type="button" class="btn btn-primary btn-sm" onclick="startDftLectureQuiz('${escHtml(lec.id)}')">&#9654; Start Next Attempt</button>` : `<span class="dft-quiz-pill is-exhausted">All 2 attempts used</span>`}
            <button type="button" class="btn btn-outline btn-sm" onclick="closeDftQuizSummary()">&#8592; Back to Lecture</button>
          </div>
        </div>`;

      const cardsHtml = att.items.map((it, qIdx) => {
        const isCorrCard = it.selectedOptIdx !== null && it.options[it.selectedOptIdx]?.isCorrect;
        const cardCls = isCorrCard ? " is-correct-card" : " is-wrong-card";
        const letters = ["A", "B", "C", "D", "E", "F"];
        const optsHtml = it.options.map((opt, oIdx) => {
          let optCls = "";
          if (opt.isCorrect) optCls = " is-correct";
          else if (it.selectedOptIdx === oIdx) optCls = " is-wrong";
          return `
            <button type="button" class="dft-quiz-opt${optCls}" disabled>
              <span class="dft-quiz-opt-key">${letters[oIdx] || (oIdx + 1)}</span>
              <span>${opt.text}</span>
            </button>`;
        }).join("");
        const expHtml = it.explanation
          ? `<div class="dft-quiz-exp"><strong>Explanation:</strong> ${it.explanation}</div>`
          : "";
        return `
          <div id="dft-quiz-qcard-${qIdx}" class="dft-quiz-q-card${cardCls}">
            <div class="dft-quiz-q-head">
              <span class="dft-quiz-q-num">Q${qIdx + 1}</span>
              <div class="dft-quiz-q-text">${it.prompt}</div>
            </div>
            <div class="dft-quiz-opts">${optsHtml}</div>
            ${expHtml}
          </div>`;
      }).join("");

      container.innerHTML = `${topBarHtml}<div class="dft-quiz-questions">${cardsHtml}</div>`;
      renderDftMathInElement(container);
      return;
    }

    // 3. Ready-to-Start Dashboard for Signed-In User (Sits cleanly below References)
    const best = myAttempts.length ? myAttempts.reduce((m, x) => x.pct > m.pct ? x : m, myAttempts[0]) : null;
    const secondAttWithReview = myAttempts.find(a => Number(a.attemptNum) >= MAX_ATTEMPTS_PER_LECTURE && Array.isArray(a.reviewItems) && a.reviewItems.length > 0);
    const histHtml = myAttempts.slice(0, 4).map(a => `
      <span class="dft-quiz-hist-badge ${a.passed ? "pass" : "fail"}">
        #${a.attemptNum || 1}: ${a.score}/${a.total} (${a.pct}%) &middot; ${formatDurationLabel(a.timeSpentSec)}
      </span>
    `).join("");

    const cleanShort = String(lec.title || "").replace(/^Lecture\s*\d+:\s*/i, "");
    const startBtnHtml = attemptsLeft > 0
      ? `<button type="button" id="dft-quiz-start-btn" class="btn btn-primary" onclick="startDftLectureQuiz('${escHtml(lec.id)}')" ${qCfg.questions.length ? "" : "disabled"}>&#9654; Start</button>`
      : `<button type="button" id="dft-quiz-start-btn" class="btn btn-outline" disabled>&#128274; No Attempts Left (0/${MAX_ATTEMPTS_PER_LECTURE})</button>`;

    const reviewBtnHtml = secondAttWithReview
      ? `<button type="button" class="btn btn-outline btn-sm" onclick="viewSavedSecondAttemptReview('${escHtml(lec.id)}')">&#128214; View Attempt 2 Answers</button>`
      : "";

    container.innerHTML = `
      ${headHtml}
      <div class="dft-quiz-start-panel">
        <div class="dft-quiz-start-top">
          <div>
            <div style="font-size:13.5px; font-weight:800; color:#0f172a;">
              Signed in as: <span style="color:#6d28d9;">${escHtml(user.name)}</span>
              <span style="font-size:11.5px; font-weight:600; color:#64748b;">(${escHtml(user.email || user.role)})</span>
            </div>
            ${best ? `<div class="dft-quiz-history-strip"><span style="font-size:11.5px; font-weight:700; color:#334155;">Your Attempts (${attemptsUsed}/${MAX_ATTEMPTS_PER_LECTURE} used &bull; Best: ${best.score}/${best.total}, ${best.pct}%):</span>${histHtml}</div>` : ""}
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            ${reviewBtnHtml}
            ${startBtnHtml}
          </div>
        </div>
        <div class="dft-quiz-instructions">
          <div class="dft-quiz-instructions-title">&#128203; Test Overview &amp; Assessment Guidelines</div>
          <ul>
            <li><strong>Topic &amp; Format:</strong> Covers <em>Lecture ${lec.num} (${escHtml(cleanShort)})</em> with <strong>${qCfg.questions.length} randomized questions</strong> (both question order and A/B/C/D options shuffle automatically on every attempt).</li>
            <li><strong>Timer &amp; Pass Threshold:</strong> Once you click <strong>Start</strong>, you have <strong>${qCfg.durationMinutes} minutes</strong> before automatic submission. Passing score: <strong>&ge;${qCfg.passingPct}%</strong>.</li>
            <li><strong>Maximum 2 Attempts Policy:</strong> Each account has up to <strong>${MAX_ATTEMPTS_PER_LECTURE} attempts</strong> (you currently have <strong>${attemptsLeft} / ${MAX_ATTEMPTS_PER_LECTURE} left</strong>; contact the Admin if an attempt reset is required).</li>
            <li><strong>Answer Disclosure Rule:</strong> After <strong>Attempt 1</strong>, only your total number of correct answers is displayed. After completing <strong>Attempt 2</strong>, both your final score and full answer keys with explanations unlock.</li>
            <li><strong>Focused Exam Mode &amp; Integrity Tracking:</strong> Clicking <strong>Start</strong> hides the lecture notes above so only the exam sheet is visible. Stay on the exam tab—switching browser tabs, switching windows (<code>Alt+Tab</code>), leaving to other site tabs, or copying content is automatically detected and logged to your instructor.</li>
          </ul>
        </div>
      </div>`;
    renderDftMathInElement(container);
  }
  window.renderDftQuizPanel = renderDftQuizPanel;

  function viewSavedSecondAttemptReview(lecId) {
    const user = getDftQuizUserInfo();
    if (!user.isLoggedIn) return;
    const myAttempts = getUserLectureAttempts(lecId, user);
    const secondAtt = myAttempts.find(a => Number(a.attemptNum) >= MAX_ATTEMPTS_PER_LECTURE && Array.isArray(a.reviewItems) && a.reviewItems.length > 0);
    if (!secondAtt) {
      notifyUser("Detailed answer review is unlocked after completing Attempt 2.", "info");
      return;
    }
    clearDftQuizTimer();
    detachDftExamMonitor();
    _activeQuizAttempt = {
      lecId,
      attemptNum: secondAtt.attemptNum || 2,
      quizTitle: secondAtt.quizTitle,
      passingPct: secondAtt.passingPct || 70,
      durationMinutes: Math.round((secondAtt.durationLimitSec || 600) / 60),
      durationSec: secondAtt.durationLimitSec || 600,
      remainingSec: 0,
      startedAtMs: Date.now(),
      items: cloneJson(secondAtt.reviewItems),
      submitted: true,
      revealAnswers: true,
      integrity: secondAtt.integrity || null,
      result: secondAtt
    };
    const lectures = getDftTheoryLectures();
    const lec = lectures.find(l => l.id === lecId) || lectures[0];
    renderDftQuizPanel(lec);
    window.scrollTo({ top: 0, behavior: "auto" });
  }
  window.viewSavedSecondAttemptReview = viewSavedSecondAttemptReview;

  function startDftLectureQuiz(lecId) {
    const user = getDftQuizUserInfo();
    if (!user.isLoggedIn) {
      notifyUser("Please sign in first to take the DFT lecture quiz.", "warning");
      if (typeof openAuthModal === "function") openAuthModal("signin");
      return;
    }
    const lectures = getDftTheoryLectures();
    const lec = lectures.find(l => l.id === lecId) || lectures[0];
    if (!lec) return;
    const qCfg = normalizeQuizConfig(lec.quiz, lec.id, lec.num);
    if (!qCfg.questions.length) {
      notifyUser("No quiz questions are configured for this lecture yet.", "warning");
      return;
    }

    const priorAttempts = getUserLectureAttempts(lec.id, user);
    if (priorAttempts.length >= MAX_ATTEMPTS_PER_LECTURE) {
      notifyUser(`Attempt limit reached (${MAX_ATTEMPTS_PER_LECTURE}/${MAX_ATTEMPTS_PER_LECTURE}) for Lecture ${lec.num}. Ask an Admin to reset attempts if needed.`, "warning");
      renderDftQuizPanel(lec);
      return;
    }

    clearDftQuizTimer();
    const shuffledQs = shuffleArrayFisherYates(qCfg.questions.map((item, origQIdx) => ({ item, origQIdx })));
    const items = shuffledQs.map(({ item, origQIdx }, idx) => {
      const taggedOpts = item.options.map((text, optIdx) => ({
        text,
        origOptIdx: optIdx,
        isCorrect: optIdx === item.correctIndex
      }));
      const shuffledOpts = shuffleArrayFisherYates(taggedOpts);
      return {
        displayNum: idx + 1,
        origQIdx,
        prompt: item.prompt,
        explanation: item.explanation,
        options: shuffledOpts,
        selectedOptIdx: null
      };
    });

    const limitSec = Math.max(30, qCfg.durationMinutes * 60);
    const nowStart = Date.now();
    _activeQuizAttempt = {
      draftId: `dftq_${nowStart}_${Math.random().toString(36).slice(2, 7)}`,
      lecId: lec.id,
      attemptNum: priorAttempts.length + 1,
      quizTitle: qCfg.title,
      passingPct: qCfg.passingPct,
      durationMinutes: qCfg.durationMinutes,
      durationSec: limitSec,
      remainingSec: limitSec,
      startedAtMs: nowStart,
      items,
      submitted: false,
      revealAnswers: false,
      integrity: {
        tabSwitches: 0,
        windowBlurs: 0,
        siteNavLeaves: 0,
        copyAttempts: 0,
        refreshAttempts: 0,
        refreshAbuse: false,
        awayTimeSec: 0,
        lastAwayAtMs: null,
        lastHiddenAtMs: null,
        lastBlurAtMs: null,
        events: []
      },
      result: null
    };

    persistInflightQuizDraft();
    renderDftQuizPanel(lec);
    attachDftExamMonitor();
    window.scrollTo({ top: 0, behavior: "auto" });
    _quizTimerId = setInterval(() => {
      if (!_activeQuizAttempt || _activeQuizAttempt.submitted) {
        clearDftQuizTimer();
        return;
      }
      _activeQuizAttempt.remainingSec = Math.max(0, _activeQuizAttempt.remainingSec - 1);
      persistInflightQuizDraft();
      const badge = document.getElementById("dft-quiz-timer-badge");
      if (badge) {
        badge.innerHTML = `&#9201; ${formatMmSs(_activeQuizAttempt.remainingSec)}`;
        badge.classList.toggle("is-warn", _activeQuizAttempt.remainingSec <= 120 && _activeQuizAttempt.remainingSec > 30);
        badge.classList.toggle("is-danger", _activeQuizAttempt.remainingSec <= 30);
      }
      if (_activeQuizAttempt.remainingSec <= 0) {
        submitDftLectureQuiz(true);
      }
    }, 1000);
  }
  window.startDftLectureQuiz = startDftLectureQuiz;

  function selectDftQuizOption(qIdx, optIdx) {
    if (!_activeQuizAttempt || _activeQuizAttempt.submitted) return;
    if (!getDftQuizUserInfo().isLoggedIn) {
      cancelActiveDftQuiz();
      if (typeof openAuthModal === "function") openAuthModal("signin");
      return;
    }
    const it = _activeQuizAttempt.items[qIdx];
    if (!it || optIdx < 0 || optIdx >= it.options.length) return;
    it.selectedOptIdx = optIdx;
    persistInflightQuizDraft();

    const card = document.getElementById(`dft-quiz-qcard-${qIdx}`);
    if (card) {
      card.querySelectorAll(".dft-quiz-opt").forEach((btn, i) => {
        btn.classList.toggle("is-selected", i === optIdx);
      });
    }
    const dots = document.querySelectorAll(".dft-quiz-jump-strip .dft-quiz-jump-dot");
    if (dots[qIdx]) dots[qIdx].classList.add("is-answered");

    const ansCnt = _activeQuizAttempt.items.filter(x => x.selectedOptIdx !== null).length;
    const tot = _activeQuizAttempt.items.length;
    const progLbl = document.getElementById("dft-quiz-progress-lbl");
    if (progLbl) progLbl.textContent = `${ansCnt} / ${tot} Answered`;
    const subFootBtn = document.querySelector(".dft-quiz-submit-row button");
    if (subFootBtn) subFootBtn.innerHTML = `&#128228; Submit Answers (${ansCnt}/${tot})`;
  }
  window.selectDftQuizOption = selectDftQuizOption;

  function scrollToDftQuizQuestion(qIdx) {
    const el = document.getElementById(`dft-quiz-qcard-${qIdx}`);
    if (!el) return;
    const hdr = document.querySelector(".top-app-header");
    const hdrBottom = hdr ? Math.ceil(hdr.getBoundingClientRect().bottom) : 0;
    const bar = document.getElementById("dft-quiz-sticky-bar");
    const barH = bar ? bar.offsetHeight : 54;
    const y = el.getBoundingClientRect().top + window.scrollY - (hdrBottom + barH + 22);
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  }
  window.scrollToDftQuizQuestion = scrollToDftQuizQuestion;

  function cancelActiveDftQuiz() {
    if (_activeQuizAttempt && !_activeQuizAttempt.submitted) {
      const attNum = _activeQuizAttempt.attemptNum || 1;
      const ok = window.confirm(
        `Warning: Exiting an active exam will automatically submit your current answers immediately (even if unfinished), consuming Attempt ${attNum} of ${MAX_ATTEMPTS_PER_LECTURE}. Continue?`
      );
      if (!ok) return;
      submitDftLectureQuiz(true, { isEarlyExit: true });
      return;
    }
    clearDftQuizTimer();
    detachDftExamMonitor();
    clearInflightQuizDraft();
    _activeQuizAttempt = null;
    updateDftExamFocusMode();
    renderDftQuizPanel();
  }
  window.cancelActiveDftQuiz = cancelActiveDftQuiz;

  function closeDftQuizSummary() {
    clearDftQuizTimer();
    detachDftExamMonitor();
    _activeQuizAttempt = null;
    updateDftExamFocusMode();
    renderDftQuizPanel();
    const qEl = document.getElementById("dft-quiz-container");
    if (qEl) qEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  window.closeDftQuizSummary = closeDftQuizSummary;

  function submitDftLectureQuiz(isAuto = false, extraOpts = {}) {
    const user = getDftQuizUserInfo();
    if (!user.isLoggedIn || !_activeQuizAttempt || _activeQuizAttempt.submitted) return;
    clearDftQuizTimer();
    flushExamAwayDuration();
    clearInflightQuizDraft();
    detachDftExamMonitor();

    const att = _activeQuizAttempt;
    const { record, lec, revealAnswers } = buildGradedRecordFromAttempt(att, user, {
      isAuto: Boolean(isAuto),
      isRefresh: Boolean(extraOpts.isRefresh),
      isEarlyExit: Boolean(extraOpts.isEarlyExit)
    });
    att.submitted = true;
    att.attemptNum = record.attemptNum;
    att.revealAnswers = revealAnswers;
    att.result = record;
    saveDftQuizAttemptRecord(record);
    renderDftQuizPanel(lec);
    window.scrollTo({ top: 0, behavior: "auto" });
    notifyUser(
      isAuto
        ? `${extraOpts.isEarlyExit ? "Exited exam — auto-submitted" : "Time expired! Auto-submitted"} Attempt ${record.attemptNum}: ${record.score}/${record.total} (${record.pct}%).`
        : revealAnswers
          ? `Submitted Attempt ${record.attemptNum}: ${record.score}/${record.total} (${record.pct}%) — Answers unlocked!`
          : `Submitted Attempt ${record.attemptNum}: ${record.score}/${record.total} correct (${record.pct}%) — Retake once to unlock answers.`,
      record.passed ? "success" : "warning"
    );
  }
  window.submitDftLectureQuiz = submitDftLectureQuiz;

  function onDftAuthStateChanged() {
    if (!getDftQuizUserInfo().isLoggedIn) {
      clearDftQuizTimer();
      detachDftExamMonitor();
      _activeQuizAttempt = null;
      closeDftQuizEditorModal();
      closeDftQuizScoresModal();
    } else {
      const recovered = consumePendingInflightOrRefreshNotice();
      if (recovered && recovered.lectureId) {
        if (typeof switchTabByName === "function") switchTabByName("dft-theory");
        switchDftLecture(recovered.lectureId, false);
        return;
      }
    }
    updateDftExamFocusMode();
    const container = document.getElementById("dft-quiz-container");
    if (container) renderDftQuizPanel();
  }
  window.onDftAuthStateChanged = onDftAuthStateChanged;

  // =========================================================================
  // ADMIN: QUIZ QUESTIONS & TIMER CUSTOMIZER MODAL
  // =========================================================================
  function buildDftQuizQuestionCardHtml(qItem, idx, total) {
    const qSafe = normalizeQuizQuestion(qItem, idx) || { prompt: "", options: ["", "", "", ""], correctIndex: 0, explanation: "" };
    const radioName = `dft_qed_corr_${idx}_${Math.random().toString(36).slice(2, 6)}`;
    const optsHtml = qSafe.options.map((optTxt, oIdx) => `
      <div class="dft-qed-opt-row">
        <input type="radio" class="dft-qed-corr-radio" name="${escAttr(radioName)}" value="${oIdx}" ${qSafe.correctIndex === oIdx ? "checked" : ""} title="Mark as correct option" />
        <input type="text" class="form-input dft-qed-opt-inp" value="${escAttr(optTxt)}" placeholder="Choice ${String.fromCharCode(65 + oIdx)}" style="height:30px; font-size:12px;" />
      </div>
    `).join("");
    return `
      <div class="dft-qed-card" data-q-idx="${idx}">
        <div class="dft-qed-card-head">
          <strong class="dft-qed-qnum-lbl" style="font-size:12.5px; color:#5b21b6;">Question ${idx + 1}</strong>
          <div style="display:flex; gap:4px;">
            <button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px;" onclick="moveDftQuizQuestionCard(this.closest('.dft-qed-card'), -1)" title="Move Up">&#8593;</button>
            <button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px;" onclick="moveDftQuizQuestionCard(this.closest('.dft-qed-card'), 1)" title="Move Down">&#8595;</button>
            <button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px; color:#dc2626;" onclick="removeDftQuizQuestionCard(this.closest('.dft-qed-card'))" title="Delete Question">&times;</button>
          </div>
        </div>
        <textarea class="form-input dft-qed-prompt" rows="2" placeholder="Question prompt (supports $...$ KaTeX math & <code>...</code>)" style="font-size:12.5px;">${escHtml(qSafe.prompt)}</textarea>
        <div class="dft-qed-opts-grid">${optsHtml}</div>
        <input type="text" class="form-input dft-qed-exp" value="${escAttr(qSafe.explanation)}" placeholder="Explanation shown after submission (optional)" style="height:30px; font-size:12px;" />
      </div>`;
  }

  function renumberDftQuizEditorCards() {
    const cards = document.querySelectorAll("#dft-qed-list .dft-qed-card");
    cards.forEach((c, i) => {
      c.dataset.qIdx = i;
      const lbl = c.querySelector(".dft-qed-qnum-lbl");
      if (lbl) lbl.textContent = `Question ${i + 1}`;
    });
    const badge = document.getElementById("dft-qed-count-badge");
    if (badge) badge.textContent = `${cards.length} Question${cards.length === 1 ? "" : "s"}`;
  }

  function openDftQuizEditorModal(lecId) {
    if (!isAdminAuthorized()) {
      notifyUser("Administrator privileges required to customize DFT quizzes and timers.", "error");
      return;
    }
    const modal = document.getElementById("dft-quiz-editor-modal");
    if (!modal) return;
    const lectures = getDftTheoryLectures();
    const lec = lectures.find(l => l.id === (lecId || _activeLectureId)) || lectures[0];
    if (!lec) return;
    _editingQuizLecId = lec.id;
    const qCfg = normalizeQuizConfig(lec.quiz, lec.id, lec.num);

    const titleEl = document.getElementById("dft-qed-modal-title");
    if (titleEl) titleEl.textContent = `📝 Customize Quiz & Timer — Lecture ${lec.num}: ${lec.shortTab.replace(/^L\d+:\s*/i, "")}`;
    const tInp = document.getElementById("dft-qed-title");
    const dInp = document.getElementById("dft-qed-duration");
    const pInp = document.getElementById("dft-qed-pass");
    if (tInp) tInp.value = qCfg.title;
    if (dInp) dInp.value = qCfg.durationMinutes;
    if (pInp) pInp.value = qCfg.passingPct;

    const listEl = document.getElementById("dft-qed-list");
    if (listEl) {
      listEl.innerHTML = qCfg.questions.map((it, idx) => buildDftQuizQuestionCardHtml(it, idx, qCfg.questions.length)).join("");
      renumberDftQuizEditorCards();
    }
    modal.style.display = "flex";
    document.body.style.overflow = "hidden";
  }
  window.openDftQuizEditorModal = openDftQuizEditorModal;

  function openDftQuizFromLectureEditor() {
    const targetId = _editingLectureId || _activeLectureId;
    if (targetId) {
      closeDftLectureEditorModal();
      openDftQuizEditorModal(targetId);
    } else {
      notifyUser("Save the new lecture first before editing its quiz questions.", "info");
    }
  }
  window.openDftQuizFromLectureEditor = openDftQuizFromLectureEditor;

  function closeDftQuizEditorModal() {
    const modal = document.getElementById("dft-quiz-editor-modal");
    if (modal) modal.style.display = "none";
    document.body.style.overflow = "";
    _editingQuizLecId = null;
  }
  window.closeDftQuizEditorModal = closeDftQuizEditorModal;

  function addDftQuizQuestionRow() {
    const listEl = document.getElementById("dft-qed-list");
    if (!listEl) return;
    const idx = listEl.querySelectorAll(".dft-qed-card").length;
    listEl.insertAdjacentHTML("beforeend", buildDftQuizQuestionCardHtml({ prompt: "", options: ["", "", "", ""], correctIndex: 0, explanation: "" }, idx, idx + 1));
    renumberDftQuizEditorCards();
    listEl.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  window.addDftQuizQuestionRow = addDftQuizQuestionRow;

  function moveDftQuizQuestionCard(card, delta) {
    if (!card || !card.parentElement) return;
    const parent = card.parentElement;
    if (delta < 0 && card.previousElementSibling) {
      parent.insertBefore(card, card.previousElementSibling);
    } else if (delta > 0 && card.nextElementSibling) {
      parent.insertBefore(card.nextElementSibling, card);
    }
    renumberDftQuizEditorCards();
  }
  window.moveDftQuizQuestionCard = moveDftQuizQuestionCard;

  function removeDftQuizQuestionCard(card) {
    if (!card || !card.parentElement) return;
    if (card.parentElement.querySelectorAll(".dft-qed-card").length <= 1) {
      notifyUser("At least one quiz question is required.", "warning");
      return;
    }
    card.remove();
    renumberDftQuizEditorCards();
  }
  window.removeDftQuizQuestionCard = removeDftQuizQuestionCard;

  function resetCurrentLectureQuizToDefault() {
    if (!_editingQuizLecId) return;
    const defLec = DEFAULT_LECTURES.find(d => d.id === _editingQuizLecId);
    if (!defLec || !defLec.quiz) {
      notifyUser("No built-in default quiz exists for custom lectures.", "info");
      return;
    }
    if (!window.confirm("Restore built-in 10 questions and 10-minute timer for this lecture?")) return;
    const qCfg = cloneJson(defLec.quiz);
    const tInp = document.getElementById("dft-qed-title");
    const dInp = document.getElementById("dft-qed-duration");
    const pInp = document.getElementById("dft-qed-pass");
    if (tInp) tInp.value = qCfg.title;
    if (dInp) dInp.value = qCfg.durationMinutes;
    if (pInp) pInp.value = qCfg.passingPct;
    const listEl = document.getElementById("dft-qed-list");
    if (listEl) {
      listEl.innerHTML = qCfg.questions.map((it, idx) => buildDftQuizQuestionCardHtml(it, idx, qCfg.questions.length)).join("");
      renumberDftQuizEditorCards();
    }
    notifyUser("Restored built-in quiz template into editor (click Save to apply).", "info");
  }
  window.resetCurrentLectureQuizToDefault = resetCurrentLectureQuizToDefault;

  function saveDftQuizFromModal() {
    if (!isAdminAuthorized()) {
      notifyUser("Administrator privileges required to save quiz edits.", "error");
      return;
    }
    const lecId = _editingQuizLecId;
    if (!lecId) return;
    const title = (document.getElementById("dft-qed-title")?.value || "").trim() || "Lecture Mastery Check";
    const durationMinutes = Math.max(1, Math.min(180, parseInt(document.getElementById("dft-qed-duration")?.value || "10", 10) || 10));
    const passingPct = Math.max(10, Math.min(100, parseInt(document.getElementById("dft-qed-pass")?.value || "70", 10) || 70));

    const cards = [...document.querySelectorAll("#dft-qed-list .dft-qed-card")];
    const questions = [];
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      const prompt = (c.querySelector(".dft-qed-prompt")?.value || "").trim();
      if (!prompt) {
        notifyUser(`Question ${i + 1} prompt cannot be empty.`, "error");
        return;
      }
      const opts = [...c.querySelectorAll(".dft-qed-opt-inp")].map(inp => (inp.value || "").trim());
      if (opts.some(o => !o)) {
        notifyUser(`Please fill all 4 choices for Question ${i + 1}.`, "error");
        return;
      }
      const radios = [...c.querySelectorAll(".dft-qed-corr-radio")];
      let corrIdx = radios.findIndex(r => r.checked);
      if (corrIdx < 0) corrIdx = 0;
      const explanation = (c.querySelector(".dft-qed-exp")?.value || "").trim();
      questions.push({ id: `q_${i + 1}_${Date.now().toString(36)}`, prompt, options: opts, correctIndex: corrIdx, explanation });
    }
    if (!questions.length) {
      notifyUser("Quiz must contain at least 1 question.", "error");
      return;
    }

    const lectures = cloneJson(getDftTheoryLectures());
    const idx = lectures.findIndex(l => l.id === lecId);
    if (idx < 0) return;
    lectures[idx].quiz = { title, durationMinutes, passingPct, questions };
    lectures[idx].updatedAt = formatEnglishDate(new Date());

    clearDftQuizTimer();
    detachDftExamMonitor();
    _activeQuizAttempt = null;
    updateDftExamFocusMode();
    closeDftQuizEditorModal();
    saveDftTheoryLectures(lectures, { focusId: lecId, reason: `Customize Quiz & Timer (${lectures[idx].shortTab})` });
    notifyUser(`Saved quiz (${questions.length} questions, ${durationMinutes} min timer) & synced!`, "success");
  }
  window.saveDftQuizFromModal = saveDftQuizFromModal;

  // =========================================================================
  // ADMIN: USER QUIZ SCORES & GRADEBOOK ANALYTICS MODAL
  // =========================================================================
  function openDftQuizScoresModal(preselectLecId = "all") {
    if (!isAdminAuthorized()) {
      notifyUser("Administrator privileges required to view all users' quiz scores.", "error");
      return;
    }
    const modal = document.getElementById("dft-quiz-scores-modal");
    if (!modal) return;
    refreshDftQuizScoresModal(preselectLecId);
    modal.style.display = "flex";
    document.body.style.overflow = "hidden";
  }
  window.openDftQuizScoresModal = openDftQuizScoresModal;

  function closeDftQuizScoresModal() {
    const modal = document.getElementById("dft-quiz-scores-modal");
    if (modal) modal.style.display = "none";
    document.body.style.overflow = "";
  }
  window.closeDftQuizScoresModal = closeDftQuizScoresModal;

  function setDftScoresViewMode(mode) {
    _scoresViewMode = mode === "log" ? "log" : "matrix";
    document.getElementById("dft-qsc-tab-matrix")?.classList.toggle("active", _scoresViewMode === "matrix");
    document.getElementById("dft-qsc-tab-log")?.classList.toggle("active", _scoresViewMode === "log");
    renderDftQuizScoresBody();
  }
  window.setDftScoresViewMode = setDftScoresViewMode;

  function refreshDftQuizScoresModal(preselectLecId = null) {
    if (!isAdminAuthorized()) return;
    const attempts = loadAllDftQuizAttempts();
    const lectures = getDftTheoryLectures();

    // Populate user filter options
    const uSel = document.getElementById("dft-qsc-filter-user");
    if (uSel) {
      const prev = uSel.value || "all";
      const usersMap = new Map();
      if (typeof STATE !== "undefined" && STATE.usersRegistry) {
        Object.entries(STATE.usersRegistry).forEach(([em, u]) => {
          if (u && em) usersMap.set(em.toLowerCase(), `${u.name || em} (${em})`);
        });
      }
      attempts.forEach(a => {
        if (a.userEmail && !usersMap.has(a.userEmail)) usersMap.set(a.userEmail, `${a.userName || a.userEmail} (${a.userEmail})`);
      });
      uSel.innerHTML = `<option value="all">All Users (${usersMap.size})</option>` +
        Array.from(usersMap.entries()).map(([em, lbl]) => `<option value="${escAttr(em)}">${escHtml(lbl)}</option>`).join("");
      uSel.value = usersMap.has(prev) ? prev : "all";
    }

    // Populate lecture filter options
    const lSel = document.getElementById("dft-qsc-filter-lec");
    if (lSel) {
      const targetVal = preselectLecId || lSel.value || "all";
      lSel.innerHTML = `<option value="all">All Lectures (${lectures.length})</option>` +
        lectures.map(l => `<option value="${escAttr(l.id)}">L${l.num}: ${escHtml(l.shortTab.replace(/^L\d+:\s*/i, ""))}</option>`).join("");
      lSel.value = (targetVal !== "all" && lectures.some(l => l.id === targetVal)) ? targetVal : "all";
    }

    // Render KPI Cards
    const kpiEl = document.getElementById("dft-qsc-kpis");
    if (kpiEl) {
      const uniqStudents = new Set(attempts.map(a => a.userEmail || a.userName)).size;
      const totAtt = attempts.length;
      const meanPct = totAtt ? Math.round(attempts.reduce((s, a) => s + (a.pct || 0), 0) / totAtt) : 0;
      const passRate = totAtt ? Math.round((attempts.filter(a => a.passed).length / totAtt) * 100) : 0;
      const monitored = attempts.filter(a => a.integrity && typeof a.integrity === "object");
      const flaggedCnt = monitored.filter(a => computeIntegritySummary(a.integrity).status !== "clean").length;
      const cleanCnt = monitored.length - flaggedCnt;
      kpiEl.innerHTML = `
        <div class="dft-qsc-kpi"><div class="dft-qsc-kpi-lbl">Users Tested</div><div class="dft-qsc-kpi-val">${uniqStudents}</div></div>
        <div class="dft-qsc-kpi" style="border-top-color:#2563eb;"><div class="dft-qsc-kpi-lbl">Total Attempts</div><div class="dft-qsc-kpi-val">${totAtt}</div>${monitored.length ? `<div style="font-size:10.5px; color:#64748b; margin-top:2px;">Clean: ${cleanCnt} &bull; Alert: ${flaggedCnt}</div>` : ""}</div>
        <div class="dft-qsc-kpi" style="border-top-color:#0d9488;"><div class="dft-qsc-kpi-lbl">Mean Score</div><div class="dft-qsc-kpi-val">${totAtt ? meanPct + "%" : "—"}</div></div>
        <div class="dft-qsc-kpi" style="border-top-color:#16a34a;"><div class="dft-qsc-kpi-lbl">Pass Rate</div><div class="dft-qsc-kpi-val">${totAtt ? passRate + "%" : "—"}</div></div>
      `;
    }

    renderDftQuizScoresBody();
  }
  window.refreshDftQuizScoresModal = refreshDftQuizScoresModal;

  function getFilteredDftQuizAttempts() {
    const uFilter = document.getElementById("dft-qsc-filter-user")?.value || "all";
    const lFilter = document.getElementById("dft-qsc-filter-lec")?.value || "all";
    const sFilter = document.getElementById("dft-qsc-filter-status")?.value || "all";
    const query = (document.getElementById("dft-qsc-search")?.value || "").trim().toLowerCase();

    return loadAllDftQuizAttempts().filter(a => {
      if (uFilter !== "all" && a.userEmail !== uFilter) return false;
      if (lFilter !== "all" && a.lectureId !== lFilter) return false;
      if (sFilter === "passed" && !a.passed) return false;
      if (sFilter === "failed" && a.passed) return false;
      if (sFilter === "flagged") {
        const st = a.integrity ? computeIntegritySummary(a.integrity).status : "unknown";
        if (st !== "flagged" && st !== "caution") return false;
      }
      if (sFilter === "clean") {
        const st = a.integrity ? computeIntegritySummary(a.integrity).status : "unknown";
        if (st !== "clean") return false;
      }
      if (query) {
        const hay = `${a.userName} ${a.userEmail} ${a.lectureTitle} ${a.quizTitle} ${a.submittedAtLocal}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }

  function renderDftQuizScoresBody() {
    const bodyEl = document.getElementById("dft-qsc-body");
    if (!bodyEl) return;
    const lectures = getDftTheoryLectures();
    const filtered = getFilteredDftQuizAttempts();

    if (_scoresViewMode === "matrix") {
      // Collect all known registered users + anyone present in filtered attempts
      const uFilter = document.getElementById("dft-qsc-filter-user")?.value || "all";
      const query = (document.getElementById("dft-qsc-search")?.value || "").trim().toLowerCase();
      const studentRows = new Map();

      if (typeof STATE !== "undefined" && STATE.usersRegistry) {
        Object.entries(STATE.usersRegistry).forEach(([em, u]) => {
          if (!u) return;
          const normEm = em.toLowerCase();
          studentRows.set(normEm, { email: normEm, name: u.name || normEm, role: "User", attempts: [] });
        });
      }
      filtered.forEach(a => {
        const key = a.userEmail || a.userName || "user";
        if (!studentRows.has(key)) {
          studentRows.set(key, { email: a.userEmail || key, name: a.userName || key, role: a.userRole || "User", attempts: [] });
        }
        studentRows.get(key).attempts.push(a);
      });

      const list = Array.from(studentRows.values()).filter(st => {
        if (uFilter !== "all" && st.email !== uFilter) return false;
        if (query && !`${st.name} ${st.email}`.toLowerCase().includes(query) && !st.attempts.length) return false;
        return st.attempts.length > 0 || (uFilter === "all" && !query);
      });

      if (!list.length) {
        bodyEl.innerHTML = `<div style="padding:26px; text-align:center; color:#64748b; font-size:13px;">No student quiz submissions match the current filter.</div>`;
        return;
      }

      const hdrCols = lectures.map(l => `<th style="text-align:center;" title="${escAttr(l.title)}">L${l.num}</th>`).join("");
      const rowsHtml = list.map(st => {
        let sumPct = 0, doneCnt = 0;
        const cells = lectures.map(l => {
          const lecAtts = st.attempts.filter(a => a.lectureId === l.id);
          if (!lecAtts.length) return `<td style="text-align:center;"><span class="dft-qsc-chip none">—</span></td>`;
          const best = lecAtts.reduce((m, x) => x.pct > m.pct ? x : m, lecAtts[0]);
          doneCnt++;
          sumPct += best.pct;
          const cls = best.passed ? "pass" : (best.pct >= 50 ? "mid" : "low");
          const hasWarn = lecAtts.some(x => x.integrity && computeIntegritySummary(x.integrity).status !== "clean");
          const hasFlag = lecAtts.some(x => x.integrity && computeIntegritySummary(x.integrity).status === "flagged");
          const flagMark = hasFlag ? "&#128308;" : (hasWarn ? "&#128993;" : "");
          const integDesc = lecAtts.map((x, idx) => {
            const ii = x.integrity ? computeIntegritySummary(x.integrity) : null;
            return `#${x.attemptNum || (idx + 1)}: ${x.score}/${x.total}${ii ? ` (${ii.label}, ${ii.totalSwitches} sw, ${ii.awayTimeSec}s)` : ""}`;
          }).join(" | ");
          return `
            <td style="text-align:center;" title="${escAttr(`${best.score}/${best.total} (${best.pct}%) • ${lecAtts.length}/${MAX_ATTEMPTS_PER_LECTURE} attempts • ${integDesc}`)}">
              <div class="dft-qsc-cell-wrap">
                <span class="dft-qsc-chip ${cls}">${best.score}/${best.total}${flagMark}</span>
                <button type="button" class="dft-qsc-mini-reset" onclick="resetUserLectureAttemptsByAdmin('${escAttr(st.email)}', '${escAttr(l.id)}')" title="Reset ${escAttr(st.name)}'s L${l.num} attempts">&#8634;</button>
              </div>
              <div style="font-size:9.5px; color:#64748b; margin-top:2px;">${lecAtts.length}/${MAX_ATTEMPTS_PER_LECTURE}</div>
            </td>`;
        }).join("");
        const avgStr = doneCnt ? `${Math.round(sumPct / doneCnt)}%` : "—";
        const resetAllBtn = st.attempts.length
          ? `<button type="button" class="btn btn-outline btn-sm" style="padding:2px 6px; font-size:10.5px; color:#dc2626; border-color:#fca5a5;" onclick="resetAllUserAttemptsByAdmin('${escAttr(st.email)}')" title="Reset all quiz attempts for ${escAttr(st.name)}">&#8634; Reset</button>`
          : `<span style="color:#cbd5e1;">—</span>`;
        return `
          <tr>
            <td><strong>${escHtml(st.name)}</strong><div style="font-size:10.5px; color:#64748b;">${escHtml(st.email)}</div></td>
            ${cells}
            <td style="text-align:center;"><strong>${doneCnt}/${lectures.length}</strong></td>
            <td style="text-align:center;"><strong>${avgStr}</strong></td>
            <td style="text-align:center;">${resetAllBtn}</td>
          </tr>`;
      }).join("");

      bodyEl.innerHTML = `
        <table class="dft-qsc-table">
          <thead><tr><th>Student / Account</th>${hdrCols}<th style="text-align:center;">Done</th><th style="text-align:center;">Avg</th><th style="text-align:center;">Reset</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>`;
      return;
    }

    // Detailed Attempt Log View
    if (!filtered.length) {
      bodyEl.innerHTML = `<div style="padding:26px; text-align:center; color:#64748b; font-size:13px;">No quiz attempt logs match the current filter.</div>`;
      return;
    }

    const logRows = filtered.map(a => {
      const cls = a.passed ? "pass" : (a.pct >= 50 ? "mid" : "low");
      const limitMin = Math.round((a.durationLimitSec || 600) / 60);
      const integ = a.integrity ? computeIntegritySummary(a.integrity) : null;
      const integCell = integ
        ? `<span class="dft-quiz-integrity-pill is-${integ.status}" style="padding:2px 7px; font-size:10.5px;">${integ.status === "clean" ? "&#128994;" : (integ.status === "caution" ? "&#128993;" : "&#128308;")} ${escHtml(integ.label)}</span>
           <div style="font-size:10px; color:#64748b; margin-top:2px;">Tabs:${integ.tabSwitches} Win:${integ.windowBlurs} Site:${integ.siteNavLeaves} Copy:${integ.copyAttempts}${integ.refreshAttempts ? ` Ref:${integ.refreshAttempts}` : ""} (${integ.awayTimeSec}s)</div>`
        : `<span style="font-size:10.5px; color:#94a3b8;">Pre-Monitor</span>`;
      return `
        <tr>
          <td><strong>${escHtml(a.userName)}</strong><div style="font-size:10.5px; color:#64748b;">${escHtml(a.userEmail)} (${escHtml(a.userRole || "User")})</div></td>
          <td><strong>L${a.lectureNum}</strong> &middot; ${escHtml(String(a.lectureTitle || "").replace(/^L\d+:\s*/i, ""))}</td>
          <td style="text-align:center;"><strong>#${a.attemptNum || 1}</strong></td>
          <td><span class="dft-qsc-chip ${cls}">${a.score}/${a.total} (${a.pct}%)</span></td>
          <td>${integCell}</td>
          <td>${formatDurationLabel(a.timeSpentSec)} / ${limitMin}m${a.autoSubmitted ? " (Auto)" : ""}</td>
          <td style="font-size:11px; color:#475569;">${escHtml(a.submittedAtLocal || a.submittedAtIso)}</td>
          <td style="text-align:center; white-space:nowrap;">
            <button type="button" class="btn btn-outline btn-sm" style="padding:2px 6px; font-size:10.5px; color:#b45309; margin-right:3px;" onclick="resetUserLectureAttemptsByAdmin('${escAttr(a.userEmail)}', '${escAttr(a.lectureId)}')" title="Reset this user's L${a.lectureNum} attempts">&#8634;</button>
            <button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px; color:#dc2626;" onclick="deleteDftQuizAttemptByAdmin('${escAttr(a.id)}')" title="Delete this single attempt">&times;</button>
          </td>
        </tr>`;
    }).join("");

    bodyEl.innerHTML = `
      <table class="dft-qsc-table">
        <thead><tr><th>User</th><th>Lecture</th><th style="text-align:center;">Try</th><th>Score</th><th>Focus / Integrity</th><th>Time Spent</th><th>Submitted (KST)</th><th style="text-align:center;">Actions</th></tr></thead>
        <tbody>${logRows}</tbody>
      </table>`;
  }
  window.renderDftQuizScoresBody = renderDftQuizScoresBody;

  function purgeQuizAttemptIds(idsToDelete, reasonLabel) {
    const idSet = new Set((idsToDelete || []).map(String).filter(Boolean));
    if (!idSet.size) return 0;
    markDeletedQuizAttemptIds(Array.from(idSet));

    const cleaned = loadAllDftQuizAttempts().filter(x => !idSet.has(String(x.id)));
    try { localStorage.setItem(QUIZ_SCORES_KEY, JSON.stringify(cleaned)); } catch (_) {}

    if (typeof STATE !== "undefined") {
      if (STATE.masterData && Array.isArray(STATE.masterData.dft_quiz_attempts)) {
        STATE.masterData.dft_quiz_attempts = STATE.masterData.dft_quiz_attempts.filter(x => x && !idSet.has(String(x.id)));
      }
      if (STATE.usersRegistry) {
        const nowMs = Date.now();
        const nowStr = typeof getGmt9NowStr === "function" ? getGmt9NowStr() : "";
        Object.values(STATE.usersRegistry).forEach(u => {
          if (u && u.workspace && Array.isArray(u.workspace.dft_quiz_attempts)) {
            const before = u.workspace.dft_quiz_attempts.length;
            u.workspace.dft_quiz_attempts = u.workspace.dft_quiz_attempts.filter(x => x && !idSet.has(String(x.id)));
            if (u.workspace.dft_quiz_attempts.length !== before) {
              u.updatedAtMs = nowMs;
              if (nowStr) u.lastUpdatedAt = nowStr;
            }
          }
        });
        if (typeof persistUsersRegistryLocal === "function") persistUsersRegistryLocal();
      }
      if (typeof saveStaticDb === "function") {
        try { saveStaticDb({ reason: reasonLabel || "Admin Reset Quiz Attempts" }); } catch (_) {}
      }
    }
    if (_activeQuizAttempt && _activeQuizAttempt.submitted && _activeQuizAttempt.result && idSet.has(String(_activeQuizAttempt.result.id))) {
      _activeQuizAttempt = null;
      updateDftExamFocusMode();
    }
    refreshDftQuizScoresModal();
    renderDftQuizPanel();
    return idSet.size;
  }

  function deleteDftQuizAttemptByAdmin(attemptId) {
    if (!isAdminAuthorized()) return;
    if (!window.confirm("Remove this quiz attempt record and restore 1 attempt for the user?")) return;
    purgeQuizAttemptIds([attemptId], "Admin Remove Quiz Attempt");
    notifyUser("Removed attempt record and restored 1 attempt.", "success");
  }
  window.deleteDftQuizAttemptByAdmin = deleteDftQuizAttemptByAdmin;

  function resetUserLectureAttemptsByAdmin(userEmail, lecId) {
    if (!isAdminAuthorized()) return;
    const normEm = String(userEmail || "").trim().toLowerCase();
    const matches = loadAllDftQuizAttempts().filter(a => a.lectureId === lecId && (a.userEmail === normEm || (!a.userEmail && normEm === "admin")));
    if (!matches.length) {
      notifyUser("No attempts recorded for this user and lecture.", "info");
      return;
    }
    if (!window.confirm(`Reset ${matches.length} attempt(s) for ${normEm} on ${lecId.toUpperCase()}? This restores ${MAX_ATTEMPTS_PER_LECTURE}/${MAX_ATTEMPTS_PER_LECTURE} attempts left.`)) return;
    purgeQuizAttemptIds(matches.map(m => m.id), `Admin Reset ${normEm} ${lecId}`);
    notifyUser(`Reset ${normEm}'s ${lecId.toUpperCase()} attempts (${MAX_ATTEMPTS_PER_LECTURE}/${MAX_ATTEMPTS_PER_LECTURE} restored).`, "success");
  }
  window.resetUserLectureAttemptsByAdmin = resetUserLectureAttemptsByAdmin;

  function resetAllUserAttemptsByAdmin(userEmail) {
    if (!isAdminAuthorized()) return;
    const normEm = String(userEmail || "").trim().toLowerCase();
    const matches = loadAllDftQuizAttempts().filter(a => a.userEmail === normEm || (!a.userEmail && normEm === "admin"));
    if (!matches.length) {
      notifyUser("No attempts recorded for this user.", "info");
      return;
    }
    if (!window.confirm(`Reset ALL ${matches.length} quiz attempt(s) across every lecture for ${normEm}?`)) return;
    purgeQuizAttemptIds(matches.map(m => m.id), `Admin Reset All Attempts (${normEm})`);
    notifyUser(`Reset all ${matches.length} attempt(s) for ${normEm}.`, "success");
  }
  window.resetAllUserAttemptsByAdmin = resetAllUserAttemptsByAdmin;

  function resetFilteredDftQuizAttemptsByAdmin() {
    if (!isAdminAuthorized()) return;
    const filtered = getFilteredDftQuizAttempts();
    if (!filtered.length) {
      notifyUser("No quiz attempts match the current filters.", "info");
      return;
    }
    if (!window.confirm(`Delete/reset ${filtered.length} filtered quiz attempt(s)? Affected users will regain attempts.`)) return;
    purgeQuizAttemptIds(filtered.map(a => a.id), "Admin Reset Filtered Quiz Attempts");
    notifyUser(`Reset ${filtered.length} filtered quiz attempt(s).`, "success");
  }
  window.resetFilteredDftQuizAttemptsByAdmin = resetFilteredDftQuizAttemptsByAdmin;

  function exportDftQuizScoresCsv() {
    if (!isAdminAuthorized()) return;
    const rows = getFilteredDftQuizAttempts();
    if (!rows.length) {
      notifyUser("No attempts to export.", "info");
      return;
    }
    const qCsv = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      ["User Name", "Email", "Role", "Lecture", "Attempt #", "Score", "Total", "Pct (%)", "Passed", "Integrity Status", "Tab Switches", "Window Blurs", "Site Nav Leaves", "Copy Events", "Refresh Events", "Away Time (s)", "Time Spent (s)", "Limit (s)", "Submitted"].map(qCsv).join(",")
    ];
    rows.forEach(a => {
      const integ = a.integrity ? computeIntegritySummary(a.integrity) : null;
      lines.push([
        a.userName, a.userEmail, a.userRole, a.lectureTitle, a.attemptNum || 1,
        a.score, a.total, a.pct, a.passed ? "Yes" : "No",
        integ ? integ.label : "Pre-Monitor",
        integ ? integ.tabSwitches : "",
        integ ? integ.windowBlurs : "",
        integ ? integ.siteNavLeaves : "",
        integ ? integ.copyAttempts : "",
        integ ? integ.refreshAttempts : "",
        integ ? integ.awayTimeSec : "",
        a.timeSpentSec, a.durationLimitSec, a.submittedAtLocal || a.submittedAtIso
      ].map(qCsv).join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `DFT_Quiz_Scores_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notifyUser(`Exported ${rows.length} quiz score rows to CSV.`, "success");
  }
  window.exportDftQuizScoresCsv = exportDftQuizScoresCsv;

  function initDftTheoryModule() {
    try { localStorage.removeItem(ACTIVE_KEY); } catch (_) {}
    initDashboardDftCard();
    // Auto-open specific lecture if direct URL (?lecture=lec6) was visited
    setTimeout(() => {
      const recovered = consumePendingInflightOrRefreshNotice();
      if (recovered && recovered.lectureId) {
        if (typeof switchTabByName === "function") switchTabByName("dft-theory");
        switchDftLecture(recovered.lectureId, false);
        return;
      }
      checkAndHandleDftLectureDeepLink();
    }, 60);
  }

  window.addEventListener("popstate", () => {
    checkAndHandleDftLectureDeepLink();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDftTheoryModule);
  } else {
    initDftTheoryModule();
  }
})();
