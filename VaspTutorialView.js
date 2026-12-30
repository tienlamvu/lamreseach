// ============================================================================
// VASP Tutorial Hub — Interactive 3-Pane Editorial Reader & Hands-On Studio
// Module: VaspTutorialView.js (v419)
// Features:
//   - Dynamically aggregates Part 1 (Ch. 1-8), Part 2 (Ch. 9-17) & Ch. 18 (Applied Lab)
//   - 3-Pane Editorial Layout (Sidebar Curriculum Tree | Main Reader | Right Rail)
//   - Multi-Facet Instant Search (Title + Concept + Material + Exact INCAR Tags)
//   - Syntax-Highlighted Tabbed VASP Input Viewer + Interactive INCAR Tag Tooltips
//   - Searchable 100+ VASP Tag Dictionary Modal (no backdrop-click close)
//   - Interactive vasp_rm Script Customizer + Chapter Concept Check Mini-Quizzes
//   - One-Click "Open in VaspAn Studio", "Open in Tight-Binding", & JSZip Input Pack
//   - Progress, Bookmarks, Deep Links (?tab=computation/vasp-tutorial&lesson=...) & KaTeX
// ============================================================================

(function (global) {
  "use strict";

  const LS_KEY = "vasp_tutorial_progress_v1";

  const VT_STATE = {
    initialized: false,
    activeLessonId: null,
    activeCodeTab: "INCAR",
    searchQuery: "",
    trackFilter: "all", // all | beginner | intermediate | advanced | lab | bookmarked | completed
    sidebarOpenMobile: false,
    expandedChapters: new Set(["ch1", "ch2", "ch3", "ch18"]),
    completed: new Set(),
    bookmarked: new Set(),
    quizState: {}, // { [chapterId]: { [qIdx]: chosenOptionIdx } }
    tagDrawerOpen: false,
    tagDrawerQuery: "",
    tagDrawerCat: "all",
    vaspRmOpts: {
      keepInputs: true,
      rmWavecar: true,
      rmChgcar: true,
      rmLocpot: false,
      rmParchg: true,
      rmOutcar: true,
      rmXmlH5: true,
      rmMlLogs: false,
      dryRun: false
    }
  };

  function _esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _renderRichInline(s) {
    // Safely render inline markdown `code` and **bold** while preserving $...$ math for KaTeX
    return _esc(s)
      .replace(/`([^`]+)`/g, '<code class="vtut-inline-code">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  }

  function _formatTagProse(s) {
    // Cleanly render scientific sub/superscripts inside Tag Dictionary & Tooltips without touching UPPERCASE_VASP_TAGS
    const placeholders = [];
    let out = _esc(s).replace(/\b(?:[A-Z][A-Z0-9]*_[A-Z0-9_]+|(?:vasp|phelel|wannier90|vdw)_[a-z0-9_]+|b_m|total_cores)\b/g, m => {
      placeholders.push(m);
      return `\u0000TAG${placeholders.length - 1}\u0000`;
    });
    out = out
      .replace(/\^\{([^}]+)\}/g, "<sup>$1</sup>")
      .replace(/_\{([^}]+)\}/g, "<sub>$1</sub>")
      .replace(/\^\(([^)]+)\)/g, "<sup>$1</sup>")
      .replace(/([A-Za-zα-ωΑ-ΩΦΔχµ])_([A-Za-z0-9]+)\b/g, "$1<sub>$2</sub>");
    return out.replace(/\u0000TAG(\d+)\u0000/g, (_, idx) => `<code>${placeholders[Number(idx)]}</code>`);
  }

  function _toast(msg, kind = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, kind);
  }

  function _getAllChapters() {
    const p1 = Array.isArray(global.VASP_TUTORIAL_DATA_PART1) ? global.VASP_TUTORIAL_DATA_PART1 : [];
    const p2 = Array.isArray(global.VASP_TUTORIAL_DATA_PART2) ? global.VASP_TUTORIAL_DATA_PART2 : [];
    const ch18 = Array.isArray(global.VASP_TUTORIAL_LAB_CH18) ? global.VASP_TUTORIAL_LAB_CH18 : [];
    return [...p1, ...p2, ...ch18];
  }

  function _getFlatLessons() {
    const out = [];
    _getAllChapters().forEach(ch => {
      (ch.lessons || []).forEach(les => {
        out.push({ chapter: ch, lesson: les });
      });
    });
    return out;
  }

  function _findLesson(lessonId) {
    const all = _getFlatLessons();
    if (!all.length) return null;
    if (lessonId) {
      const hit = all.find(x => x.lesson.id === lessonId);
      if (hit) return hit;
    }
    return all[0];
  }

  function _syncTagCrossLinks() {
    const dict = global.VASP_TAG_DICTIONARY;
    if (!dict || !dict.TAGS_LIST) return;
    dict.TAGS_LIST.forEach(t => { t.lessons = []; });
    _getFlatLessons().forEach(({ chapter, lesson }) => {
      const used = new Set((lesson.tags || []).map(x => String(x).split("=")[0].trim().toUpperCase()));
      // Also scan INCAR keys automatically
      const incar = (lesson.files && lesson.files.INCAR) || "";
      incar.split(/\r?\n/).forEach(line => {
        const clean = line.split(/[#;!]/)[0].trim();
        if (!clean || !clean.includes("=")) return;
        const k = clean.split("=")[0].trim().toUpperCase();
        if (dict.TAGS_MAP[k]) used.add(k);
      });
      used.forEach(k => {
        const entry = dict.TAGS_MAP[k];
        if (entry && !entry.lessons.some(l => l.id === lesson.id)) {
          entry.lessons.push({
            id: lesson.id,
            label: `Ch.${chapter.number} · ${lesson.shortTitle || lesson.title}`
          });
        }
      });
    });
  }

  // ---------- Persistence (localStorage + User Workspace Sync) ----------
  function _loadProgress() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (Array.isArray(p.completed)) VT_STATE.completed = new Set(p.completed);
        if (Array.isArray(p.bookmarked)) VT_STATE.bookmarked = new Set(p.bookmarked);
        if (p.quizState && typeof p.quizState === "object") VT_STATE.quizState = p.quizState;
        if (p.lastLessonId && !VT_STATE.activeLessonId) VT_STATE.activeLessonId = p.lastLessonId;
      }
    } catch (_) {}
    // Merge signed-in user workspace if available
    try {
      const st = global.STATE;
      if (st && st.auth && st.auth.isLoggedIn && !st.auth.isAdmin && st.usersRegistry) {
        const em = String(st.auth.email || "").trim().toLowerCase();
        const wsTut = st.usersRegistry[em]?.workspace?.vaspTutorial;
        if (wsTut) {
          (wsTut.completed || []).forEach(id => VT_STATE.completed.add(id));
          (wsTut.bookmarked || []).forEach(id => VT_STATE.bookmarked.add(id));
        }
      }
    } catch (_) {}
  }

  function _saveProgress() {
    const payload = {
      completed: Array.from(VT_STATE.completed),
      bookmarked: Array.from(VT_STATE.bookmarked),
      quizState: VT_STATE.quizState,
      lastLessonId: VT_STATE.activeLessonId,
      updatedAtMs: Date.now()
    };
    try { localStorage.setItem(LS_KEY, JSON.stringify(payload)); } catch (_) {}
    try {
      const st = global.STATE;
      if (st && st.auth && st.auth.isLoggedIn && !st.auth.isAdmin && st.usersRegistry) {
        const em = String(st.auth.email || "").trim().toLowerCase();
        if (st.usersRegistry[em]) {
          if (!st.usersRegistry[em].workspace) st.usersRegistry[em].workspace = {};
          st.usersRegistry[em].workspace.vaspTutorial = payload;
          if (typeof global.persistUsersRegistryLocal === "function") global.persistUsersRegistryLocal();
        }
      }
    } catch (_) {}
  }

  function _syncLessonUrlParam(lessonId) {
    try {
      const urlObj = new URL(window.location.href);
      urlObj.searchParams.set("tab", "computation/vasp-tutorial");
      if (lessonId) urlObj.searchParams.set("lesson", lessonId);
      const qs = typeof global.formatCleanQueryString === "function"
        ? global.formatCleanQueryString(urlObj)
        : urlObj.searchParams.toString().replace(/%2F/gi, "/");
      window.history.replaceState({ tabId: "vasp-tutorial", lessonId }, "", `${urlObj.pathname}?${qs}`);
    } catch (_) {}
  }

  // ---------- KaTeX Math Rendering (Smart Multi-Line Wrapping, Zero Horizontal Scrollbars) ----------
  function _splitTopLevelQquad(tex) {
    if (!tex || /\\begin\{/.test(tex) || !tex.includes("\\qquad")) return null;
    let depth = 0;
    const splits = [];
    for (let i = 0; i < tex.length; i++) {
      const ch = tex[i];
      if (ch === "\\" && i + 1 < tex.length) {
        if (depth === 0 && tex.startsWith("\\qquad", i)) {
          splits.push(i);
          i += 5;
          continue;
        }
        i++;
        continue;
      }
      if (ch === "{") depth++;
      else if (ch === "}") depth = Math.max(0, depth - 1);
    }
    if (!splits.length) return null;
    const parts = [];
    let prev = 0;
    splits.forEach(idx => {
      const left = tex.slice(prev, idx).trim().replace(/,\s*$/, "").trim();
      if (left) parts.push(left);
      prev = idx + 6;
    });
    const tail = tex.slice(prev).trim().replace(/^,\s*/, "").trim();
    if (tail) parts.push(tail);
    return parts.length >= 2 ? `\\begin{gathered} ${parts.join(" \\\\[8pt] ")} \\end{gathered}` : null;
  }

  function _fitDisplayEquationEl(el) {
    if (!el || typeof global.katex === "undefined" || typeof global.katex.render !== "function") return;
    const rawTex = el.getAttribute("data-tex") || "";
    if (!rawTex) return;
    el.style.fontSize = "";
    try {
      global.katex.render(rawTex, el, { displayMode: true, throwOnError: false, strict: "ignore" });
    } catch (_) {
      el.textContent = rawTex;
      return;
    }

    const cs = getComputedStyle(el);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const availW = Math.max(180, el.clientWidth - padX - 4);
    const getInnerW = () => {
      const khtml = el.querySelector(".katex-html");
      const base = khtml ? khtml.querySelector(".base") : null;
      let sumBases = 0;
      if (khtml) {
        khtml.querySelectorAll(":scope > .base, :scope > .strut, :scope > .mspace").forEach(node => {
          sumBases += node.getBoundingClientRect().width;
        });
      }
      return Math.max(el.scrollWidth - padX, khtml ? khtml.scrollWidth : 0, sumBases);
    };

    // 1) If two equations joined by \qquad overflow container, break cleanly onto centered stacked lines
    if (getInnerW() > availW) {
      const stacked = _splitTopLevelQquad(rawTex);
      if (stacked) {
        try {
          global.katex.render(stacked, el, { displayMode: true, throwOnError: false, strict: "ignore" });
        } catch (_) {}
      }
    }

    // 2) If a single wide fraction/line still exceeds container (e.g. narrow screens / mobile), scale cleanly to fit with 0 scrollbar
    const innerAfter = getInnerW();
    if (innerAfter > availW && availW > 0) {
      const ratio = Math.max(0.50, Math.min(0.97, (availW - 4) / innerAfter));
      el.style.fontSize = `${(ratio * 100).toFixed(1)}%`;
      // Double-check after font-size update (handles sub-pixel glyph rounding)
      const secondCheck = getInnerW();
      if (secondCheck > availW) {
        const ratio2 = Math.max(0.46, ratio * ((availW - 4) / secondCheck));
        el.style.fontSize = `${(ratio2 * 100).toFixed(1)}%`;
      }
    }
    el.dataset.katexDone = "1";
  }

  function _refitAllDisplayEquations() {
    const reader = document.getElementById("vtut-main-reader");
    if (!reader || !reader.offsetParent) return;
    reader.querySelectorAll(".vtut-eq[data-tex]").forEach(el => _fitDisplayEquationEl(el));
  }

  if (!global.__vtutEqResizeBound) {
    global.__vtutEqResizeBound = true;
    let _vtutResizeTmr = null;
    window.addEventListener("resize", () => {
      clearTimeout(_vtutResizeTmr);
      _vtutResizeTmr = setTimeout(_refitAllDisplayEquations, 140);
    });
  }

  function _renderKatexInContainer(rootEl) {
    if (!rootEl || typeof global.katex === "undefined" || typeof global.katex.render !== "function") return;
    // 1) Display equations .vtut-eq[data-tex] with smart multi-line wrapping & zero scrollbar fit
    rootEl.querySelectorAll(".vtut-eq[data-tex]").forEach(el => {
      _fitDisplayEquationEl(el);
    });
    // 2) Inline $...$ math inside prose/lists/benchmarks (skip code/pre/textarea)
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.includes("$")) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || p.closest("code, pre, textarea, option, select, input, script, style, svg, .katex, .vtut-eq, .vtut-code-pre")) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    const re = /\$(?!\s)([^$\n]+?)(?<!\s)\$/g;
    textNodes.forEach(tn => {
      const text = tn.nodeValue;
      if (!re.test(text)) return;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0, m;
      while ((m = re.exec(text)) !== null) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const span = document.createElement("span");
        span.className = "vtut-inline-math";
        try {
          global.katex.render(m[1], span, { displayMode: false, throwOnError: false, strict: "ignore" });
        } catch (_) {
          span.textContent = m[1];
        }
        frag.appendChild(span);
        last = re.lastIndex;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      if (tn.parentNode) tn.parentNode.replaceChild(frag, tn);
    });
  }

  // ---------- Syntax Highlighter + Clickable/Hoverable INCAR Tag Tokens ----------
  function _highlightVaspCode(codeText, tabName) {
    const dict = global.VASP_TAG_DICTIONARY;
    const isIncar = tabName === "INCAR";
    const lines = String(codeText || "").split(/\r?\n/);

    return lines.map(line => {
      if (isIncar) {
        // Split inline comment (# or !)
        const cmIdx = line.search(/[#]/);
        const codePart = cmIdx >= 0 ? line.slice(0, cmIdx) : line;
        const commentPart = cmIdx >= 0 ? line.slice(cmIdx) : "";
        let renderedCode = _esc(codePart);
        if (codePart.includes("=")) {
          renderedCode = codePart.replace(/([A-Za-z][A-Za-z0-9_]*)\s*(=)([^;]*)/g, (full, tag, eq, val) => {
            const cleanTag = tag.trim().toUpperCase();
            const known = dict && dict.lookupTag(cleanTag);
            const tagHtml = known
              ? `<button type="button" class="vtut-tag-tok" data-vtag="${_esc(cleanTag)}" onclick="VaspTutorial.showTagTooltip('${_esc(cleanTag)}', this, event)" onmouseenter="VaspTutorial.hoverTagTooltip('${_esc(cleanTag)}', this)">${_esc(tag)}</button>`
              : `<span class="vtut-syn-key">${_esc(tag)}</span>`;
            const valHtml = _esc(val).replace(/(\.TRUE\.|\.FALSE\.|[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/gi, `<span class="vtut-syn-val">$1</span>`);
            return `${tagHtml} <span class="vtut-syn-eq">${eq}</span>${valHtml}`;
          });
        }
        const commentHtml = commentPart ? `<span class="vtut-syn-cmt">${_esc(commentPart)}</span>` : "";
        return renderedCode + commentHtml;
      }

      // Generic highlighting for POSCAR / KPOINTS / POTCAR / Shell / ICONST
      const trimmed = line.trim();
      if (trimmed.startsWith("#")) {
        return `<span class="vtut-syn-cmt">${_esc(line)}</span>`;
      }
      if (tabName === "KPOINTS" && line.includes("!")) {
        const idx = line.indexOf("!");
        return `${_esc(line.slice(0, idx))}<span class="vtut-syn-cmt">${_esc(line.slice(idx))}</span>`;
      }
      return _esc(line);
    }).join("\n");
  }

  // ---------- Interactive Floating INCAR Tag Tooltip ----------
  let _activeTooltipTag = null;
  let _tooltipPinned = false;

  function hideTagTooltip(force = false) {
    if (_tooltipPinned && !force) return;
    _activeTooltipTag = null;
    _tooltipPinned = false;
    const el = document.getElementById("vtut-tag-tooltip");
    if (el) el.remove();
  }

  function _renderTagTooltipAt(tagName, anchorEl, pinned) {
    const dict = global.VASP_TAG_DICTIONARY;
    const info = dict ? dict.lookupTag(tagName) : null;
    if (!info || !anchorEl) return;

    let el = document.getElementById("vtut-tag-tooltip");
    if (!el) {
      el = document.createElement("div");
      el.id = "vtut-tag-tooltip";
      el.className = "vtut-tag-tooltip";
      el.onclick = (e) => e.stopPropagation();
      document.body.appendChild(el);
    }
    const cat = dict.getCategoryMeta(info.category);
    const lessonChips = (info.lessons || []).slice(0, 4).map(l =>
      `<button type="button" class="vtut-tt-lesson-chip" onclick="VaspTutorial.hideTagTooltip(true); VaspTutorial.selectLesson('${_esc(l.id)}')">${_esc(l.label)}</button>`
    ).join("");

    el.innerHTML = `
      <div class="vtut-tt-head">
        <div>
          <span class="vtut-tt-tag">${_esc(info.tag)}</span>
          <span class="vtut-tt-cat">${cat.icon} ${_esc(cat.label)}</span>
        </div>
        <button type="button" class="vtut-tt-close" onclick="VaspTutorial.hideTagTooltip(true)" aria-label="Close tooltip">✕</button>
      </div>
      <div class="vtut-tt-meta">
        <span><strong>Default:</strong> <code>${_esc(info.defaultVal)}</code></span>
        <span><strong>Values:</strong> <code>${_esc(info.values)}</code></span>
      </div>
      <p class="vtut-tt-summary">${_formatTagProse(info.summary)}</p>
      <div class="vtut-tt-pitfall"><strong>Pitfall:</strong> ${_formatTagProse(info.pitfall)}</div>
      ${lessonChips ? `<div class="vtut-tt-lessons"><span class="vtut-tt-sub">Used in:</span> ${lessonChips}</div>` : ""}
      <div class="vtut-tt-foot">
        <a href="${_esc(info.wikiUrl)}" target="_blank" rel="noopener" class="vtut-tt-wiki">📖 VASP Wiki: ${_esc(info.tag)} ↗</a>
        <button type="button" class="vtut-tt-dict-btn" onclick="VaspTutorial.hideTagTooltip(true); VaspTutorial.openTagDrawer('${_esc(info.tag)}')">All Tags →</button>
      </div>
    `;

    const r = anchorEl.getBoundingClientRect();
    const w = Math.min(350, window.innerWidth - 20);
    el.style.width = `${w}px`;
    const h = el.offsetHeight || 220;
    let left = r.left;
    if (left + w > window.innerWidth - 12) left = window.innerWidth - w - 12;
    if (left < 10) left = 10;
    let top = r.bottom + 8;
    if (top + h > window.innerHeight - 12) top = Math.max(10, r.top - h - 8);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;

    _activeTooltipTag = info.tag;
    _tooltipPinned = Boolean(pinned);
  }

  function showTagTooltip(tagName, anchorEl, evt) {
    if (evt) {
      evt.preventDefault();
      evt.stopPropagation();
    }
    if (_activeTooltipTag === tagName && _tooltipPinned) {
      hideTagTooltip(true);
      return;
    }
    _renderTagTooltipAt(tagName, anchorEl, true);
  }

  function hoverTagTooltip(tagName, anchorEl) {
    if (_tooltipPinned) return;
    _renderTagTooltipAt(tagName, anchorEl, false);
  }

  if (!global.__vtutTooltipDocBound) {
    global.__vtutTooltipDocBound = true;
    document.addEventListener("click", (e) => {
      if (_activeTooltipTag && !e.target.closest("#vtut-tag-tooltip") && !e.target.closest(".vtut-tag-tok") && !e.target.closest(".vtut-tag-pill")) {
        hideTagTooltip(true);
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && _activeTooltipTag) hideTagTooltip(true);
    });
  }

  // ---------- Interactive vasp_rm Customizer Widget (Chapter 1) ----------
  function _generateVaspRmScript() {
    const o = VT_STATE.vaspRmOpts;
    const targets = [];
    if (o.rmOutcar) targets.push("OUTCAR", "OSZICAR", "IBZKPT", "PCDAT", "XDATCAR", "DOSCAR", "EIGENVAL", "PROCAR", "REPORT", "vasp.out");
    if (o.rmXmlH5) targets.push("vasprun.xml", "vaspout.h5");
    if (o.rmWavecar) targets.push("WAVECAR", "WAVEDER");
    if (o.rmChgcar) targets.push("CHGCAR", "CHG", "AECCAR*");
    if (o.rmLocpot) targets.push("LOCPOT", "ELFCAR");
    if (o.rmParchg) targets.push("PARCHG*");
    if (o.rmMlLogs) targets.push("ML_LOGFILE", "ML_REG", "ML_HIS", "ML_EATOM");
    const cmd = o.dryRun ? "echo '[dry-run] would remove:'" : "rm -vf";
    return `#!/usr/bin/env bash
# Safe VASP workspace cleanup script (preserves INCAR, POSCAR, KPOINTS, POTCAR, ICONST, wannier90.win)
set -euo pipefail
TARGETS=(${targets.join(" ")})
for f in "\${TARGETS[@]}"; do
  [ -e "$f" ] && ${cmd} "$f"
done
echo "Done — core VASP inputs remain untouched."`;
  }

  function _renderVaspRmWidgetHtml() {
    const o = VT_STATE.vaspRmOpts;
    const script = _generateVaspRmScript();
    const chk = (key, label) => `
      <label class="vtut-rm-chk">
        <input type="checkbox" ${o[key] ? "checked" : ""} onchange="VaspTutorial.toggleVaspRmOpt('${key}', this.checked)" />
        <span>${_esc(label)}</span>
      </label>
    `;
    return `
      <div class="vtut-widget-card" id="vtut-sec-widget">
        <div class="vtut-widget-hd">
          <div>
            <div class="vtut-widget-title">🧹 Interactive <code>vasp_rm</code> Cleanup Script Builder</div>
            <div class="vtut-widget-sub">Customize which VASP scratch/output files to clean while strictly protecting <code>INCAR</code>, <code>POSCAR</code>, <code>KPOINTS</code> &amp; <code>POTCAR</code>.</div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-xs" onclick="VaspTutorial.copyVaspRm()">📋 Copy Script</button>
            <button type="button" class="btn btn-primary btn-xs" onclick="VaspTutorial.downloadVaspRm()">⬇ Download vasp_rm</button>
          </div>
        </div>
        <div class="vtut-rm-grid">
          ${chk("rmOutcar", "OUTCAR / OSZICAR / DOSCAR / XDATCAR")}
          ${chk("rmXmlH5", "vasprun.xml & vaspout.h5")}
          ${chk("rmWavecar", "WAVECAR & WAVEDER")}
          ${chk("rmChgcar", "CHGCAR / CHG / AECCAR*")}
          ${chk("rmParchg", "PARCHG* (STM files)")}
          ${chk("rmLocpot", "LOCPOT & ELFCAR")}
          ${chk("rmMlLogs", "ML_LOGFILE / ML_HIS")}
          ${chk("dryRun", "Dry-run preview mode (echo only)")}
        </div>
        <pre id="vtut-vasprm-pre" class="vtut-code-pre vtut-rm-pre">${_esc(script)}</pre>
      </div>
    `;
  }

  function toggleVaspRmOpt(key, val) {
    VT_STATE.vaspRmOpts[key] = Boolean(val);
    const pre = document.getElementById("vtut-vasprm-pre");
    if (pre) pre.textContent = _generateVaspRmScript();
  }

  async function copyVaspRm() {
    const txt = _generateVaspRmScript();
    try { await navigator.clipboard.writeText(txt); _toast("📋 Copied vasp_rm script!", "success"); } catch (_) {}
  }

  function downloadVaspRm() {
    const blob = new Blob([_generateVaspRmScript() + "\n"], { type: "text/x-shellscript;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "vasp_rm";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    _toast("⬇ Downloaded vasp_rm (run chmod +x vasp_rm)", "success");
  }

  // ---------- Hands-On Bridges: Open in VaspAn Studio, Tight-Binding & .zip Pack ----------
  function openLessonInVaspAn(lessonId) {
    const hit = _findLesson(lessonId || VT_STATE.activeLessonId);
    if (!hit) return;
    const { chapter, lesson } = hit;
    const files = lesson.files || {};
    if (typeof global.switchTab === "function") {
      global.switchTab("vaspan");
    }
    setTimeout(() => {
      if (global.VASPAN_APP && typeof global.VASPAN_APP.loadFromTutorialLesson === "function") {
        global.VASPAN_APP.loadFromTutorialLesson({
          lessonId: lesson.id,
          title: `Ch.${chapter.number} · ${lesson.title}`,
          shortTitle: lesson.shortTitle || lesson.title,
          poscar: files.POSCAR || "",
          incar: files.INCAR || "",
          kpoints: files.KPOINTS || "",
          potcarScript: files.POTCAR || "",
          extraFiles: files.extraFiles || null,
          preset: lesson.vaspanBridge?.preset || null,
          configOverrides: lesson.vaspanBridge?.configOverrides || null,
          targetPane: lesson.vaspanBridge?.targetPane || "input"
        });
      } else {
        _toast("VaspAn Studio is loading — please try again in a moment.", "warn");
      }
    }, 60);
  }

  function openLessonInTightBinding(lessonId) {
    const hit = _findLesson(lessonId || VT_STATE.activeLessonId);
    if (typeof global.switchTab === "function") {
      global.switchTab("tight-binding");
    }
    _toast(`🔗 Switched to Tight-Binding Suite${hit ? ` from ${hit.lesson.shortTitle}` : ""} — load your wannier90_hr.dat or compare SOC/Valley bands!`, "success");
  }

  async function downloadLessonZip(lessonId) {
    const hit = _findLesson(lessonId || VT_STATE.activeLessonId);
    if (!hit) return;
    const { chapter, lesson } = hit;
    const files = lesson.files || {};
    if (typeof global.JSZip === "undefined") {
      _toast("JSZip library is unavailable right now — use Copy on each input tab instead.", "warn");
      return;
    }
    const zip = new global.JSZip();
    const folderName = `VASP_Ch${chapter.number}_${lesson.id}`;
    const dir = zip.folder(folderName);
    if (files.INCAR) dir.file("INCAR", files.INCAR.trim() + "\n");
    if (files.POSCAR) dir.file("POSCAR", files.POSCAR.trim() + "\n");
    if (files.KPOINTS) dir.file("KPOINTS", files.KPOINTS.trim() + "\n");
    if (files.POTCAR) dir.file("make_potcar.sh", "#!/usr/bin/env bash\n" + files.POTCAR.trim() + "\n");
    if (files.runScript) dir.file("run_analysis.sh", "#!/usr/bin/env bash\n" + files.runScript.trim() + "\n");
    if (files.extraFiles && typeof files.extraFiles === "object") {
      Object.entries(files.extraFiles).forEach(([fn, txt]) => {
        if (txt) dir.file(fn, String(txt).trim() + "\n");
      });
    }
    dir.file("vasp_rm", _generateVaspRmScript() + "\n");

    const readme = [
      `VASP Tutorial Input Pack — Chapter ${chapter.number}: ${chapter.title}`,
      `Lesson: ${lesson.title}`,
      `Difficulty: ${lesson.difficulty} | Requirements: ${lesson.vaspReq || "VASP 6.x"}`,
      `Reference: ${lesson.officialUrl || "https://vasp.at/tutorials/latest/"}`,
      "",
      "=== Step-by-Step Workflow ===",
      ...(lesson.steps || []).map((s, i) => `${i + 1}. ${s.replace(/<[^>]+>/g, "")}`),
      "",
      "=== Expected Benchmarks ===",
      ...(lesson.benchmarks || []).map(b => `- ${b.label}: ${b.value} (${b.note})`),
      "",
      "=== Common Pitfalls ===",
      ...(lesson.pitfalls || []).map(p => `! ${p.replace(/<[^>]+>/g, "")}`),
      ""
    ].join("\n");
    dir.file("README_steps.txt", readme);

    const blob = await zip.generateAsync({ type: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${folderName}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    _toast(`📦 Downloaded ${folderName}.zip (INCAR, POSCAR, KPOINTS, make_potcar.sh, README & vasp_rm)!`, "success");
  }

  // ---------- Search & Filtering Logic (Title + Concept + Material + Exact INCAR Tags) ----------
  function _matchesSearchAndFilter(chapter, lesson) {
    const flt = VT_STATE.trackFilter;
    if (flt === "beginner" && chapter.track !== "beginner") return false;
    if (flt === "intermediate" && chapter.track !== "intermediate") return false;
    if (flt === "advanced" && chapter.track !== "advanced") return false;
    if (flt === "lab" && chapter.track !== "lab") return false;
    if (flt === "bookmarked" && !VT_STATE.bookmarked.has(lesson.id)) return false;
    if (flt === "completed" && !VT_STATE.completed.has(lesson.id)) return false;

    const q = String(VT_STATE.searchQuery || "").trim().toLowerCase();
    if (!q) return true;
    const tokens = q.split(/\s+/).filter(Boolean);
    const rawHaystack = [
      chapter.title,
      chapter.summary,
      lesson.title,
      lesson.shortTitle,
      lesson.difficulty,
      lesson.vaspReq,
      (lesson.materials || []).join(" "),
      (lesson.tags || []).join(" "),
      (lesson.objectives || []).join(" "),
      (lesson.steps || []).join(" "),
      (lesson.pitfalls || []).join(" "),
      (lesson.files && lesson.files.INCAR) || "",
      (lesson.files && lesson.files.extraFiles ? Object.entries(lesson.files.extraFiles).map(([k, v]) => `${k} ${v}`).join(" ") : ""),
      (lesson.physicsHtml || "").replace(/<[^>]+>/g, " ")
    ].join(" ").toLowerCase();
    const compactHaystack = rawHaystack.replace(/\s*=\s*/g, "=");

    return tokens.every(tok => {
      const compactTok = tok.replace(/\s*=\s*/g, "=");
      return rawHaystack.includes(tok) || compactHaystack.includes(compactTok);
    });
  }

  // ---------- Sidebar HTML ----------
  function _renderSidebarHtml() {
    const chapters = _getAllChapters();
    const flatAll = _getFlatLessons();
    const totalCount = flatAll.length;
    const doneCount = flatAll.filter(x => VT_STATE.completed.has(x.lesson.id)).length;
    const pct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;

    const filters = [
      ["all", "All"],
      ["beginner", "Beginner"],
      ["intermediate", "Intermediate"],
      ["advanced", "Advanced"],
      ["lab", "Applied Lab"],
      ["bookmarked", "★ Saved"],
      ["completed", "✓ Done"]
    ];

    const tracks = [
      { id: "beginner", label: "Track A · Beginner", badge: "" },
      { id: "intermediate", label: "Track B · Intermediate", badge: "" },
      { id: "advanced", label: "Track C · Advanced Official", badge: "" },
      { id: "lab", label: "Track D · Applied Lab Workflows", badge: "Applied Lab" }
    ];

    let treeHtml = "";
    let matchCount = 0;

    tracks.forEach(tr => {
      const trChaps = chapters.filter(c => c.track === tr.id);
      if (!trChaps.length) return;
      const renderedChaps = trChaps.map(ch => {
        const matchedLessons = (ch.lessons || []).filter(les => _matchesSearchAndFilter(ch, les));
        if (!matchedLessons.length) return "";
        matchCount += matchedLessons.length;
        const chDone = (ch.lessons || []).filter(l => VT_STATE.completed.has(l.id)).length;
        const isExp = Boolean(VT_STATE.searchQuery.trim()) || VT_STATE.expandedChapters.has(ch.id) || matchedLessons.some(l => l.id === VT_STATE.activeLessonId);
        return `
          <div class="vtut-chap-group ${isExp ? "is-open" : ""}">
            <button type="button" class="vtut-chap-hd" onclick="VaspTutorial.toggleChapter('${_esc(ch.id)}')">
              <span class="vtut-chap-hd-left">
                <span class="vtut-chap-chev">${isExp ? "▾" : "▸"}</span>
                <span class="vtut-chap-ico">${ch.icon || "📘"}</span>
                <span class="vtut-chap-name">${ch.number}. ${_esc(ch.shortTitle || ch.title)}</span>
              </span>
              <span class="vtut-chap-prog ${chDone === ch.lessons.length ? "is-full" : ""}">${chDone}/${ch.lessons.length}</span>
            </button>
            ${isExp ? `
              <div class="vtut-chap-list">
                ${matchedLessons.map(les => {
                  const isAct = les.id === VT_STATE.activeLessonId;
                  const isDone = VT_STATE.completed.has(les.id);
                  const isStar = VT_STATE.bookmarked.has(les.id);
                  return `
                    <button type="button" class="vtut-les-btn ${isAct ? "active" : ""}" onclick="VaspTutorial.selectLesson('${_esc(les.id)}')">
                      <span class="vtut-les-status ${isDone ? "is-done" : ""}">${isDone ? "✓" : "•"}</span>
                      <span class="vtut-les-title">${_esc(les.shortTitle || les.title)}</span>
                      ${isStar ? `<span class="vtut-les-star" title="Bookmarked">★</span>` : ""}
                    </button>
                  `;
                }).join("")}
              </div>
            ` : ""}
          </div>
        `;
      }).join("");

      if (renderedChaps) {
        treeHtml += `
          <div class="vtut-track-hdr ${tr.id === "lab" ? "is-lab-track" : ""}">
            <span>${_esc(tr.label)}</span>
            ${tr.badge ? `<span class="vtut-lab-badge">${_esc(tr.badge)}</span>` : ""}
          </div>
          ${renderedChaps}
        `;
      }
    });

    if (!treeHtml) {
      treeHtml = `<div class="vtut-empty-search">No lessons match "<strong>${_esc(VT_STATE.searchQuery)}</strong>". Try searching an INCAR tag like <code>ISMEAR</code>, <code>ML_LMLFF</code>, <code>LVHAR</code>, or <code>IMAGES</code>.</div>`;
    }

    // Show clean Phase 2 roadmap preview at bottom if Phase 2 modules are not loaded yet
    const hasPart2 = Array.isArray(global.VASP_TUTORIAL_DATA_PART2) && global.VASP_TUTORIAL_DATA_PART2.length > 0;
    const roadmap = !hasPart2 && Array.isArray(global.VASP_TUTORIAL_PHASE2_ROADMAP) ? global.VASP_TUTORIAL_PHASE2_ROADMAP : [];
    const roadmapHtml = roadmap.length && !VT_STATE.searchQuery.trim() && (VT_STATE.trackFilter === "all" || VT_STATE.trackFilter === "advanced" || VT_STATE.trackFilter === "lab") ? `
      <div class="vtut-phase2-box">
        <div class="vtut-phase2-hd">
          <span>Phase 2 Curriculum</span>
          <span class="vtut-phase2-pill">Ch. 9–18</span>
        </div>
        <div class="vtut-phase2-list">
          ${roadmap.map(r => `
            <div class="vtut-phase2-row" title="${_esc(r.desc)}">
              <span>${r.icon} ${r.number}. ${_esc(r.title)}</span>
              <span class="vtut-phase2-cnt">${r.parts}p</span>
            </div>
          `).join("")}
        </div>
      </div>
    ` : "";

    return `
      <div class="vtut-sb-prog">
        <div class="vtut-sb-prog-top">
          <span>Course mastery</span>
          <strong>${doneCount}/${totalCount} (${pct}%)</strong>
        </div>
        <div class="vtut-sb-prog-track"><div class="vtut-sb-prog-fill" style="width:${pct}%"></div></div>
      </div>

      <div class="vtut-sb-filters">
        ${filters.map(([k, lbl]) => `
          <button type="button" class="vtut-flt-chip ${VT_STATE.trackFilter === k ? "active" : ""}" onclick="VaspTutorial.setTrackFilter('${k}')">${_esc(lbl)}</button>
        `).join("")}
      </div>

      ${VT_STATE.searchQuery.trim() ? `<div class="vtut-search-count">${matchCount} matching lesson${matchCount === 1 ? "" : "s"}</div>` : ""}

      <div class="vtut-tree-scroll">
        ${treeHtml}
        ${roadmapHtml}
      </div>

      <div class="vtut-sb-foot">
        <button type="button" class="btn btn-outline btn-xs" style="width:100%;" onclick="VaspTutorial.openTagDrawer()">🏷️ Open VASP Tag Dictionary</button>
      </div>
    `;
  }

  // ---------- Center Lesson Reader HTML ----------
  function _renderCenterLessonHtml(chapter, lesson) {
    const flat = _getFlatLessons();
    const curIdx = flat.findIndex(x => x.lesson.id === lesson.id);
    const prevItem = curIdx > 0 ? flat[curIdx - 1] : null;
    const nextItem = curIdx >= 0 && curIdx < flat.length - 1 ? flat[curIdx + 1] : null;

    const isDone = VT_STATE.completed.has(lesson.id);
    const isStar = VT_STATE.bookmarked.has(lesson.id);
    const files = lesson.files || {};

    // Build available code tabs cleanly
    const codeTabs = [];
    if (files.INCAR) codeTabs.push({ key: "INCAR", label: "INCAR", text: files.INCAR });
    if (files.POSCAR) codeTabs.push({ key: "POSCAR", label: "POSCAR", text: files.POSCAR });
    if (files.KPOINTS) codeTabs.push({ key: "KPOINTS", label: "KPOINTS", text: files.KPOINTS });
    if (files.POTCAR) codeTabs.push({ key: "POTCAR", label: "POTCAR (make_potcar.sh)", text: files.POTCAR });
    if (files.extraFiles && typeof files.extraFiles === "object") {
      Object.entries(files.extraFiles).forEach(([fn, txt]) => {
        if (txt) codeTabs.push({ key: fn, label: fn, text: txt });
      });
    }
    if (files.runScript) codeTabs.push({ key: "RUN", label: "Run & py4vasp", text: files.runScript });

    if (!codeTabs.some(t => t.key === VT_STATE.activeCodeTab)) {
      VT_STATE.activeCodeTab = codeTabs[0]?.key || "INCAR";
    }
    const activeTabObj = codeTabs.find(t => t.key === VT_STATE.activeCodeTab) || codeTabs[0];

    const diffCls = {
      Beginner: "is-beg",
      Intermediate: "is-int",
      Advanced: "is-adv",
      "Applied Lab": "is-lab"
    }[lesson.difficulty] || "is-beg";

    // Chapter Mini-Quiz HTML
    const quizList = Array.isArray(chapter.quiz) ? chapter.quiz : [];
    const chQuizAns = VT_STATE.quizState[chapter.id] || {};
    const quizCorrect = quizList.filter((q, idx) => chQuizAns[idx] === q.answer).length;

    const quizHtml = quizList.length ? `
      <section class="vtut-section vtut-quiz-card" id="vtut-sec-quiz">
        <div class="vtut-sec-hd-row">
          <div>
            <h3 class="vtut-sec-title">Chapter ${chapter.number} Concept Check</h3>
            <p class="vtut-sec-sub">Verify your physical understanding of ${_esc(chapter.title)} (${quizCorrect}/${quizList.length} correct).</p>
          </div>
          ${Object.keys(chQuizAns).length ? `<button type="button" class="btn btn-outline btn-xs" onclick="VaspTutorial.resetChapterQuiz('${_esc(chapter.id)}')">↺ Reset Quiz</button>` : ""}
        </div>
        <div class="vtut-quiz-list">
          ${quizList.map((q, qi) => {
            const chosen = chQuizAns[qi];
            const answered = chosen !== undefined;
            return `
              <div class="vtut-quiz-item">
                <div class="vtut-quiz-q">${qi + 1}. ${_renderRichInline(q.q)}</div>
                <div class="vtut-quiz-opts">
                  ${q.options.map((opt, oi) => {
                    let cls = "";
                    if (answered) {
                      if (oi === q.answer) cls = "is-correct";
                      else if (oi === chosen) cls = "is-wrong";
                    }
                    return `<button type="button" class="vtut-quiz-opt ${cls}" onclick="VaspTutorial.answerQuiz('${_esc(chapter.id)}', ${qi}, ${oi})">
                      <span class="vtut-quiz-let">${String.fromCharCode(65 + oi)}</span>
                      <span>${_renderRichInline(opt)}</span>
                    </button>`;
                  }).join("")}
                </div>
                ${answered ? `
                  <div class="vtut-quiz-exp ${chosen === q.answer ? "is-ok" : "is-no"}">
                    <strong>${chosen === q.answer ? "✓ Correct." : "✕ Review:"}</strong> ${_renderRichInline(q.explain)}
                  </div>
                ` : ""}
              </div>
            `;
          }).join("")}
        </div>
      </section>
    ` : "";

    return `
      <!-- Lesson Header & Metadata Bar -->
      <header class="vtut-lesson-hero" id="vtut-sec-top">
        <div class="vtut-meta-pills">
          <span class="vtut-pill vtut-pill-ch">Chapter ${chapter.number} · ${_esc(chapter.shortTitle || chapter.title)}</span>
          <span class="vtut-pill vtut-pill-diff ${diffCls}">${_esc(lesson.difficulty)}</span>
          <span class="vtut-pill vtut-pill-time">⏱ ${_esc(lesson.estTime || "20 min")}</span>
          <span class="vtut-pill vtut-pill-req">⚙️ ${_esc(lesson.vaspReq || "VASP 6.x")}</span>
          ${lesson.officialUrl
            ? `<a href="${_esc(lesson.officialUrl)}" target="_blank" rel="noopener" class="vtut-pill vtut-pill-link">📘 Official VASP Page ↗</a>`
            : `<span class="vtut-pill vtut-pill-lab">🔬 Lab Protocol</span>`}
        </div>
        <h2 class="vtut-lesson-title">${_esc(lesson.title)}</h2>
        <div class="vtut-lesson-actions-bar">
          <button type="button" class="btn btn-primary btn-sm" onclick="VaspTutorial.openLessonInVaspAn('${_esc(lesson.id)}')">⚡ Open in VaspAn Studio</button>
          ${lesson.tightBindingBridge ? `<button type="button" class="btn btn-teal btn-sm" onclick="VaspTutorial.openLessonInTightBinding('${_esc(lesson.id)}')">🔗 Open in Tight-Binding</button>` : ""}
          <button type="button" class="btn btn-outline btn-sm" onclick="VaspTutorial.downloadLessonZip('${_esc(lesson.id)}')">📦 Download Input Pack (.zip)</button>
          <button type="button" class="btn btn-outline btn-sm ${isDone ? "vtut-btn-done" : ""}" onclick="VaspTutorial.toggleComplete('${_esc(lesson.id)}')">${isDone ? "✓ Completed" : "○ Mark Completed"}</button>
          <button type="button" class="btn btn-outline btn-sm ${isStar ? "vtut-btn-star" : ""}" onclick="VaspTutorial.toggleBookmark('${_esc(lesson.id)}')" title="Bookmark lesson">${isStar ? "★ Saved" : "☆ Bookmark"}</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="VaspTutorial.copyLessonLink('${_esc(lesson.id)}')" title="Copy deep link to this lesson">🔗 Link</button>
        </div>
      </header>

      <!-- Learning Objectives -->
      ${lesson.objectives && lesson.objectives.length ? `
        <section class="vtut-section vtut-obj-card" id="vtut-sec-objectives">
          <h3 class="vtut-sec-title">Learning Objectives</h3>
          <ul class="vtut-obj-list">
            ${lesson.objectives.map(obj => `<li>${_renderRichInline(obj)}</li>`).join("")}
          </ul>
        </section>
      ` : ""}

      <!-- Physical Background & Equations -->
      <section class="vtut-section vtut-prose" id="vtut-sec-physics">
        <h3 class="vtut-sec-title">Physical Background &amp; Governing Equations</h3>
        <div class="vtut-physics-body">${lesson.physicsHtml || ""}</div>
      </section>

      <!-- Optional Interactive Lesson Widget (e.g. vasp_rm Builder in Ch.1, 2D NELECT Calculator in Ch.18) -->
      ${lesson.widget === "vasp_rm" ? _renderVaspRmWidgetHtml() : ""}
      ${lesson.widget === "nelect_2d" && typeof global.renderVaspNelectWidget === "function" ? global.renderVaspNelectWidget() : ""}

      <!-- Complete Ready-to-Use Input Files Panel -->
      ${codeTabs.length ? `
        <section class="vtut-section vtut-code-card" id="vtut-sec-inputs">
          <div class="vtut-code-top">
            <div>
              <h3 class="vtut-sec-title" style="margin:0;">Ready-to-Run VASP Input Files</h3>
              <div class="vtut-code-hint">Hover or click any highlighted <code>INCAR</code> tag for defaults, pitfalls &amp; VASP Wiki links.</div>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-xs" onclick="VaspTutorial.copyActiveCodeTab()">📋 Copy ${_esc(activeTabObj?.key || "")}</button>
              <button type="button" class="btn btn-primary btn-xs" onclick="VaspTutorial.openLessonInVaspAn('${_esc(lesson.id)}')">⚡ Send to VaspAn</button>
            </div>
          </div>
          <div class="vtut-code-tabs" role="tablist">
            ${codeTabs.map(t => `
              <button type="button" class="vtut-code-tab ${t.key === activeTabObj.key ? "active" : ""}" onclick="VaspTutorial.switchCodeTab('${_esc(t.key)}')">${_esc(t.label)}</button>
            `).join("")}
          </div>
          <pre class="vtut-code-pre" id="vtut-code-pre-box">${_highlightVaspCode(activeTabObj.text, activeTabObj.key)}</pre>
        </section>
      ` : ""}

      <!-- Step-by-Step Practical Workflow -->
      ${lesson.steps && lesson.steps.length ? `
        <section class="vtut-section" id="vtut-sec-workflow">
          <h3 class="vtut-sec-title">Step-by-Step Practical Workflow</h3>
          <ol class="vtut-steps-list">
            ${lesson.steps.map(s => `<li>${_renderRichInline(s)}</li>`).join("")}
          </ol>
        </section>
      ` : ""}

      <!-- Expected Numerical Benchmarks -->
      ${lesson.benchmarks && lesson.benchmarks.length ? `
        <section class="vtut-section" id="vtut-sec-benchmarks">
          <h3 class="vtut-sec-title">Expected Benchmarks &amp; Verification</h3>
          <div class="vtut-bench-table-wrap">
            <table class="vtut-bench-table">
              <thead>
                <tr><th>Observable / Metric</th><th>Expected Value</th><th>Physical Reference / Note</th></tr>
              </thead>
              <tbody>
                ${lesson.benchmarks.map(b => `
                  <tr>
                    <td><strong>${_renderRichInline(b.label)}</strong></td>
                    <td><span class="vtut-bench-val">${_renderRichInline(b.value)}</span></td>
                    <td>${_renderRichInline(b.note)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </section>
      ` : ""}

      <!-- Common Pitfalls & Troubleshooting -->
      ${lesson.pitfalls && lesson.pitfalls.length ? `
        <section class="vtut-section vtut-pitfall-box" id="vtut-sec-pitfalls">
          <h3 class="vtut-sec-title">⚠️ Common Pitfalls &amp; Troubleshooting</h3>
          <ul class="vtut-pitfall-list">
            ${lesson.pitfalls.map(p => `<li>${_renderRichInline(p)}</li>`).join("")}
          </ul>
        </section>
      ` : ""}

      <!-- Chapter Mini-Quiz -->
      ${quizHtml}

      <!-- Previous / Next Footer -->
      <nav class="vtut-pager" aria-label="Lesson navigation">
        ${prevItem ? `
          <button type="button" class="vtut-pager-btn is-prev" onclick="VaspTutorial.selectLesson('${_esc(prevItem.lesson.id)}')">
            <span class="vtut-pager-dir">← Previous lesson</span>
            <span class="vtut-pager-lbl">Ch.${prevItem.chapter.number} · ${_esc(prevItem.lesson.shortTitle || prevItem.lesson.title)}</span>
          </button>
        ` : `<div></div>`}
        ${nextItem ? `
          <button type="button" class="vtut-pager-btn is-next" onclick="VaspTutorial.selectLesson('${_esc(nextItem.lesson.id)}')">
            <span class="vtut-pager-dir">Next lesson →</span>
            <span class="vtut-pager-lbl">Ch.${nextItem.chapter.number} · ${_esc(nextItem.lesson.shortTitle || nextItem.lesson.title)}</span>
          </button>
        ` : `<div></div>`}
      </nav>
    `;
  }

  // ---------- Right Rail HTML ----------
  function _renderRightRailHtml(chapter, lesson) {
    const anchors = [
      { id: "vtut-sec-objectives", label: "Learning Objectives", show: Boolean(lesson.objectives?.length) },
      { id: "vtut-sec-physics", label: "Physics & Equations", show: true },
      { id: "vtut-sec-widget", label: lesson.widget === "vasp_rm" ? "vasp_rm Builder" : (lesson.widget === "nelect_2d" ? "2D NELECT Calculator" : "Interactive Widget"), show: Boolean(lesson.widget) },
      { id: "vtut-sec-inputs", label: "Ready-to-Run Inputs", show: Boolean(lesson.files) },
      { id: "vtut-sec-workflow", label: "Practical Workflow", show: Boolean(lesson.steps?.length) },
      { id: "vtut-sec-benchmarks", label: "Expected Benchmarks", show: Boolean(lesson.benchmarks?.length) },
      { id: "vtut-sec-pitfalls", label: "Pitfalls & Fixes", show: Boolean(lesson.pitfalls?.length) },
      { id: "vtut-sec-quiz", label: `Chapter ${chapter.number} Quiz`, show: Boolean(chapter.quiz?.length) }
    ].filter(a => a.show);

    const tags = Array.isArray(lesson.tags) ? lesson.tags : [];

    return `
      <div class="vtut-rail-card">
        <div class="vtut-rail-title">On this page</div>
        <div class="vtut-anchor-list">
          ${anchors.map(a => `<button type="button" class="vtut-anchor-link" onclick="VaspTutorial.scrollToSection('${a.id}')">${_esc(a.label)}</button>`).join("")}
        </div>
      </div>

      ${tags.length ? `
        <div class="vtut-rail-card">
          <div class="vtut-rail-title">Key tags in this lesson</div>
          <div class="vtut-tag-pills">
            ${tags.map(t => `<button type="button" class="vtut-tag-pill" onclick="VaspTutorial.showTagTooltip('${_esc(t)}', this, event)">${_esc(t)}</button>`).join("")}
          </div>
        </div>
      ` : ""}

      <div class="vtut-rail-card">
        <div class="vtut-rail-title">Hands-on actions</div>
        <div class="vtut-rail-actions">
          <button type="button" class="btn btn-primary btn-xs" style="width:100%;" onclick="VaspTutorial.openLessonInVaspAn('${_esc(lesson.id)}')">⚡ Open in VaspAn Studio</button>
          ${lesson.tightBindingBridge ? `<button type="button" class="btn btn-teal btn-xs" style="width:100%;" onclick="VaspTutorial.openLessonInTightBinding('${_esc(lesson.id)}')">🔗 Open in Tight-Binding</button>` : ""}
          <button type="button" class="btn btn-outline btn-xs" style="width:100%;" onclick="VaspTutorial.downloadLessonZip('${_esc(lesson.id)}')">📦 Download .zip Pack</button>
          ${chapter.quiz?.length ? `<button type="button" class="btn btn-outline btn-xs" style="width:100%;" onclick="VaspTutorial.scrollToSection('vtut-sec-quiz')">📝 Take Chapter Quiz</button>` : ""}
          <button type="button" class="btn btn-outline btn-xs" style="width:100%;" onclick="VaspTutorial.openTagDrawer()">🏷️ VASP Tag Dictionary</button>
        </div>
      </div>
    `;
  }

  // ---------- Searchable VASP Tag Dictionary Drawer Modal (Never Closes on Backdrop Click!) ----------
  function _renderTagDrawerModal() {
    let modal = document.getElementById("vtut-tag-dict-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "vtut-tag-dict-modal";
      modal.className = "modal-backdrop";
      document.body.appendChild(modal);
    }
    const dict = global.VASP_TAG_DICTIONARY;
    if (!dict) return;

    const q = String(VT_STATE.tagDrawerQuery || "").trim().toLowerCase();
    const cat = VT_STATE.tagDrawerCat || "all";
    const filtered = dict.TAGS_LIST.filter(t => {
      if (cat !== "all" && t.category !== cat) return false;
      if (!q) return true;
      return `${t.tag} ${t.summary} ${t.pitfall} ${t.values} ${t.defaultVal}`.toLowerCase().includes(q);
    });

    modal.innerHTML = `
      <div class="modal-box vtut-dict-modal-box">
        <div class="vtut-dict-hd">
          <div>
            <div class="vtut-dict-title">🏷️ VASP INCAR Tag Dictionary &amp; Cheat-Sheet (${dict.TAGS_LIST.length} Tags)</div>
            <div class="vtut-dict-sub">Defaults, valid options, common pitfalls, linked tutorial lessons &amp; official VASP Wiki links.</div>
          </div>
          <button type="button" class="btn btn-outline btn-xs" onclick="VaspTutorial.closeTagDrawer()">✕ Close</button>
        </div>
        <div class="vtut-dict-controls">
          <input type="text" id="vtut-dict-search-inp" class="aum-select" style="flex:1; min-width:210px;"
            value="${_esc(VT_STATE.tagDrawerQuery)}"
            placeholder="🔍 Search tag name, physics concept or pitfall (e.g. ISMEAR, LSORBIT, ML_LMLFF, LVHAR)..."
            oninput="VaspTutorial.setTagDrawerSearch(this.value)" />
          <div class="vtut-dict-cats">
            <button type="button" class="vtut-flt-chip ${cat === "all" ? "active" : ""}" onclick="VaspTutorial.setTagDrawerCat('all')">All (${dict.TAGS_LIST.length})</button>
            ${dict.CATEGORIES.map(c => `
              <button type="button" class="vtut-flt-chip ${cat === c.id ? "active" : ""}" onclick="VaspTutorial.setTagDrawerCat('${_esc(c.id)}')">${c.icon} ${_esc(c.label)}</button>
            `).join("")}
          </div>
        </div>
        <div id="vtut-dict-table-host" class="vtut-dict-table-wrap">
          ${_buildTagDrawerTableHtml(filtered, dict)}
        </div>
      </div>
    `;
    modal.classList.toggle("open", VT_STATE.tagDrawerOpen);
  }

  function _buildTagDrawerTableHtml(filtered, dict) {
    if (!filtered.length) {
      return `<div style="padding:28px; text-align:center; color:var(--text-muted);">No VASP tags match your query.</div>`;
    }
    return `
      <table class="vtut-dict-table">
        <thead>
          <tr>
            <th style="width:145px;">Tag</th>
            <th style="width:130px;">Default</th>
            <th>Description &amp; Pitfall</th>
            <th style="width:170px;">Tutorial Lessons</th>
            <th style="width:76px; text-align:center;">Wiki</th>
          </tr>
        </thead>
        <tbody>
          ${filtered.map(t => {
            const c = dict.getCategoryMeta(t.category);
            return `
              <tr>
                <td>
                  <code class="vtut-dict-tag-name">${_esc(t.tag)}</code>
                  <div class="vtut-dict-cat-lbl">${c.icon} ${_esc(c.label)}</div>
                </td>
                <td>
                  <code class="vtut-dict-def">${_esc(t.defaultVal)}</code>
                  <div class="vtut-dict-vals">${_esc(t.values)}</div>
                </td>
                <td>
                  <div class="vtut-dict-sum">${_formatTagProse(t.summary)}</div>
                  <div class="vtut-dict-pit"><strong>Pitfall:</strong> ${_formatTagProse(t.pitfall)}</div>
                </td>
                <td>
                  <div class="vtut-dict-lessons">
                    ${(t.lessons || []).length
                      ? t.lessons.slice(0, 3).map(l => `<button type="button" class="vtut-tt-lesson-chip" onclick="VaspTutorial.closeTagDrawer(); VaspTutorial.selectLesson('${_esc(l.id)}')">${_esc(l.label)}</button>`).join("")
                      : `<span style="font-size:11px; color:var(--text-muted);">Phase 2 / Ref</span>`}
                  </div>
                </td>
                <td style="text-align:center;">
                  <a href="${_esc(t.wikiUrl)}" target="_blank" rel="noopener" class="vtut-tt-wiki">Wiki ↗</a>
                </td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    `;
  }

  function openTagDrawer(prefillTag = "") {
    _syncTagCrossLinks();
    VT_STATE.tagDrawerOpen = true;
    if (prefillTag) {
      VT_STATE.tagDrawerQuery = prefillTag;
      VT_STATE.tagDrawerCat = "all";
    }
    _renderTagDrawerModal();
    setTimeout(() => {
      const inp = document.getElementById("vtut-dict-search-inp");
      if (inp) inp.focus();
    }, 30);
  }

  function closeTagDrawer() {
    VT_STATE.tagDrawerOpen = false;
    const modal = document.getElementById("vtut-tag-dict-modal");
    if (modal) modal.classList.remove("open");
  }

  function setTagDrawerSearch(val) {
    VT_STATE.tagDrawerQuery = val;
    const dict = global.VASP_TAG_DICTIONARY;
    const host = document.getElementById("vtut-dict-table-host");
    if (!dict || !host) return;
    const q = String(val || "").trim().toLowerCase();
    const cat = VT_STATE.tagDrawerCat || "all";
    const filtered = dict.TAGS_LIST.filter(t => {
      if (cat !== "all" && t.category !== cat) return false;
      if (!q) return true;
      return `${t.tag} ${t.summary} ${t.pitfall} ${t.values} ${t.defaultVal}`.toLowerCase().includes(q);
    });
    host.innerHTML = _buildTagDrawerTableHtml(filtered, dict);
  }

  function setTagDrawerCat(cat) {
    VT_STATE.tagDrawerCat = cat;
    _renderTagDrawerModal();
  }

  // ---------- Main Full Render ----------
  function render() {
    const root = document.getElementById("vasp-tutorial-root");
    if (!root) return;
    _syncTagCrossLinks();

    const hit = _findLesson(VT_STATE.activeLessonId);
    if (!hit) {
      root.innerHTML = `<div class="card" style="padding:28px; text-align:center;">VASP Tutorial curriculum data is loading…</div>`;
      return;
    }
    const { chapter, lesson } = hit;
    VT_STATE.activeLessonId = lesson.id;
    VT_STATE.expandedChapters.add(chapter.id);

    const chapters = _getAllChapters();
    const totalLessons = _getFlatLessons().length;
    const dictCount = global.VASP_TAG_DICTIONARY ? global.VASP_TAG_DICTIONARY.TAGS_LIST.length : 100;

    root.innerHTML = `
      <div class="vtut-shell">
        <!-- Top Editorial Hub Bar with Official VASP Logo & Attribution -->
        <div class="vtut-topbar">
          <div class="vtut-tb-main-row">
            <div class="vtut-tb-brand">
              <button type="button" class="btn btn-outline btn-xs vtut-mob-sb-btn" onclick="VaspTutorial.toggleMobileSidebar()">☰ Curriculum</button>
              <a href="https://vasp.at/tutorials/latest/" target="_blank" rel="noopener" class="vtut-vasp-logo-link" title="Visit Official VASP Tutorials (vasp.at/tutorials/latest)">
                <img src="vasp_logo.png" onerror="this.onerror=null;this.src='/static/vasp_logo.png'" alt="VASP Official Logo" class="vtut-vasp-logo-img" />
              </a>
              <div class="vtut-tb-title-wrap">
                <div class="vtut-tb-title">
                  VASP Tutorial Hub
                  <span class="vtut-tb-badge">Study Companion</span>
                </div>
                <div class="vtut-tb-sub">${chapters.length} chapters (${totalLessons} hands-on lessons) · Structured from Official VASP 6.x Tutorials &amp; integrated with VaspAn Studio</div>
              </div>
            </div>
            <div class="vtut-tb-controls">
              <div class="vtut-search-box">
                <input type="text" id="vtut-global-search" class="vtut-search-input"
                  value="${_esc(VT_STATE.searchQuery)}"
                  placeholder="Search title, material, physics or INCAR tag (e.g. ISMEAR, ML_LMLFF, Ni(111))…"
                  oninput="VaspTutorial.setSearchQuery(this.value)" />
                ${VT_STATE.searchQuery ? `<button type="button" class="vtut-search-clr" onclick="VaspTutorial.setSearchQuery('')" aria-label="Clear search">✕</button>` : ""}
              </div>
              <button type="button" class="btn btn-outline btn-sm" onclick="VaspTutorial.openTagDrawer()">🏷️ Tag Dictionary (${dictCount})</button>
            </div>
          </div>
          <div class="vtut-source-bar">
            <span class="vtut-source-lbl">Official Source &amp; Credit:</span>
            <span>Chapters 1–17 are curated for educational study &amp; hands-on practice from the</span>
            <a href="https://vasp.at/tutorials/latest/" target="_blank" rel="noopener" class="vtut-source-link">Official VASP Tutorials ↗</a>
            <span>and</span>
            <a href="https://www.vasp.at/wiki/" target="_blank" rel="noopener" class="vtut-source-link">VASP Wiki ↗</a>
            <span>(© <a href="https://www.vasp.at/" target="_blank" rel="noopener" class="vtut-source-link">VASP Software GmbH ↗</a> — all official rights &amp; trademarks belong to VASP). Chapter 18 provides original group Applied Lab workflows.</span>
          </div>
        </div>

        <!-- 3-Pane Editorial Workspace -->
        <div class="vtut-3pane ${VT_STATE.sidebarOpenMobile ? "mob-sb-open" : ""}">
          <aside class="vtut-sidebar" id="vtut-sidebar-pane">
            ${_renderSidebarHtml()}
          </aside>

          <article class="vtut-main" id="vtut-main-reader">
            ${_renderCenterLessonHtml(chapter, lesson)}
          </article>

          <aside class="vtut-rail" id="vtut-right-rail">
            ${_renderRightRailHtml(chapter, lesson)}
          </aside>
        </div>
      </div>
    `;

    const mainReader = document.getElementById("vtut-main-reader");
    _renderKatexInContainer(mainReader);
  }

  // ---------- Interactive Controller Actions ----------
  function selectLesson(lessonId, opts = {}) {
    const hit = _findLesson(lessonId);
    if (!hit) return;
    hideTagTooltip(true);
    VT_STATE.activeLessonId = hit.lesson.id;
    VT_STATE.activeCodeTab = "INCAR";
    VT_STATE.expandedChapters.add(hit.chapter.id);
    VT_STATE.sidebarOpenMobile = false;
    _saveProgress();
    if (!opts.skipUrl) _syncLessonUrlParam(hit.lesson.id);
    render();
    const reader = document.getElementById("vtut-main-reader");
    if (reader && !opts.noScroll) {
      reader.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function toggleChapter(chapId) {
    if (VT_STATE.expandedChapters.has(chapId)) VT_STATE.expandedChapters.delete(chapId);
    else VT_STATE.expandedChapters.add(chapId);
    const sb = document.getElementById("vtut-sidebar-pane");
    if (sb) sb.innerHTML = _renderSidebarHtml();
  }

  function setSearchQuery(q) {
    VT_STATE.searchQuery = q;
    const sb = document.getElementById("vtut-sidebar-pane");
    if (sb) sb.innerHTML = _renderSidebarHtml();
    // Toggle clear button cleanly without losing input focus
    const box = document.querySelector(".vtut-search-box");
    if (box) {
      let clr = box.querySelector(".vtut-search-clr");
      if (q && !clr) {
        clr = document.createElement("button");
        clr.type = "button";
        clr.className = "vtut-search-clr";
        clr.textContent = "✕";
        clr.onclick = () => {
          const inp = document.getElementById("vtut-global-search");
          if (inp) inp.value = "";
          setSearchQuery("");
        };
        box.appendChild(clr);
      } else if (!q && clr) {
        clr.remove();
      }
    }
  }

  function setTrackFilter(f) {
    VT_STATE.trackFilter = f;
    const sb = document.getElementById("vtut-sidebar-pane");
    if (sb) sb.innerHTML = _renderSidebarHtml();
  }

  function toggleMobileSidebar() {
    VT_STATE.sidebarOpenMobile = !VT_STATE.sidebarOpenMobile;
    document.querySelector(".vtut-3pane")?.classList.toggle("mob-sb-open", VT_STATE.sidebarOpenMobile);
  }

  function switchCodeTab(tabKey) {
    VT_STATE.activeCodeTab = tabKey;
    hideTagTooltip(true);
    const hit = _findLesson(VT_STATE.activeLessonId);
    if (!hit) return;
    const reader = document.getElementById("vtut-main-reader");
    if (reader) {
      reader.innerHTML = _renderCenterLessonHtml(hit.chapter, hit.lesson);
      _renderKatexInContainer(reader);
    }
  }

  async function copyActiveCodeTab() {
    const hit = _findLesson(VT_STATE.activeLessonId);
    if (!hit) return;
    const f = hit.lesson.files || {};
    let txt = "";
    if (VT_STATE.activeCodeTab === "RUN") txt = f.runScript || "";
    else if (f[VT_STATE.activeCodeTab]) txt = f[VT_STATE.activeCodeTab];
    else if (f.extraFiles && f.extraFiles[VT_STATE.activeCodeTab]) txt = f.extraFiles[VT_STATE.activeCodeTab];
    try {
      await navigator.clipboard.writeText(txt);
      _toast(`📋 Copied ${VT_STATE.activeCodeTab} to clipboard!`, "success");
    } catch (_) {}
  }

  function toggleComplete(lessonId) {
    if (VT_STATE.completed.has(lessonId)) VT_STATE.completed.delete(lessonId);
    else VT_STATE.completed.add(lessonId);
    _saveProgress();
    render();
    _toast(VT_STATE.completed.has(lessonId) ? "✓ Marked lesson as completed!" : "Removed completion checkmark.", "success");
  }

  function toggleBookmark(lessonId) {
    if (VT_STATE.bookmarked.has(lessonId)) VT_STATE.bookmarked.delete(lessonId);
    else VT_STATE.bookmarked.add(lessonId);
    _saveProgress();
    render();
    _toast(VT_STATE.bookmarked.has(lessonId) ? "★ Lesson bookmarked!" : "Removed bookmark.", "info");
  }

  async function copyLessonLink(lessonId) {
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = `${base}?tab=computation/vasp-tutorial&lesson=${encodeURIComponent(lessonId)}`;
    try {
      await navigator.clipboard.writeText(url);
      _toast(`🔗 Copied lesson link: ${url}`, "success");
    } catch (_) {
      _toast(url, "info");
    }
  }

  function scrollToSection(secId) {
    const el = document.getElementById(secId);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function answerQuiz(chapId, qIdx, optIdx) {
    if (!VT_STATE.quizState[chapId]) VT_STATE.quizState[chapId] = {};
    VT_STATE.quizState[chapId][qIdx] = optIdx;
    _saveProgress();
    const hit = _findLesson(VT_STATE.activeLessonId);
    if (hit) {
      const reader = document.getElementById("vtut-main-reader");
      if (reader) {
        reader.innerHTML = _renderCenterLessonHtml(hit.chapter, hit.lesson);
        _renderKatexInContainer(reader);
      }
    }
  }

  function resetChapterQuiz(chapId) {
    delete VT_STATE.quizState[chapId];
    _saveProgress();
    const hit = _findLesson(VT_STATE.activeLessonId);
    if (hit) {
      const reader = document.getElementById("vtut-main-reader");
      if (reader) {
        reader.innerHTML = _renderCenterLessonHtml(hit.chapter, hit.lesson);
        _renderKatexInContainer(reader);
      }
    }
  }

  function initVaspTutorialTab(initialLessonId) {
    if (!VT_STATE.initialized) {
      VT_STATE.initialized = true;
      _loadProgress();
    }
    const urlLesson = initialLessonId || new URLSearchParams(window.location.search).get("lesson");
    if (urlLesson && _findLesson(urlLesson)) {
      VT_STATE.activeLessonId = urlLesson;
    } else if (!VT_STATE.activeLessonId) {
      const first = _findLesson(null);
      if (first) VT_STATE.activeLessonId = first.lesson.id;
    }
    render();
  }

  global.VaspTutorial = {
    state: VT_STATE,
    init: initVaspTutorialTab,
    render,
    selectLesson,
    toggleChapter,
    setSearchQuery,
    setTrackFilter,
    toggleMobileSidebar,
    switchCodeTab,
    copyActiveCodeTab,
    toggleComplete,
    toggleBookmark,
    copyLessonLink,
    scrollToSection,
    showTagTooltip,
    hoverTagTooltip,
    hideTagTooltip,
    openTagDrawer,
    closeTagDrawer,
    setTagDrawerSearch,
    setTagDrawerCat,
    toggleVaspRmOpt,
    copyVaspRm,
    downloadVaspRm,
    openLessonInVaspAn,
    openLessonInTightBinding,
    downloadLessonZip,
    answerQuiz,
    resetChapterQuiz,
    getAllChapters: _getAllChapters,
    getFlatLessons: _getFlatLessons
  };
  global.initVaspTutorialTab = initVaspTutorialTab;
})(typeof window !== "undefined" ? window : globalThis);
