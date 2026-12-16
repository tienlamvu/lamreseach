// ============================================================================
// Academic CV Studio v294 — Interactive Timeline Charts, Introduction Profile,
// Theme-Synced Click Shooting-Star FX, World Map & Admin Visual Customizer
// ============================================================================

const CV_THEME_PALETTES = {
  amber: {
    name: "Academic Amber",
    accent: "#b45309",
    accentSoft: "#fef3c7",
    accentDark: "#78350f",
    heroBg: "linear-gradient(135deg, #2b221c 0%, #4a3525 55%, #6b4423 100%)",
    glowRgba: "rgba(217, 119, 6, 0.18)",
    beamRgba: "rgba(251, 191, 36, 0.78)",
    chartBar: "#d97706",
    chartLine: "#0f766e"
  },
  sapphire: {
    name: "Quantum Sapphire",
    accent: "#1d4ed8",
    accentSoft: "#dbeafe",
    accentDark: "#1e3a8a",
    heroBg: "linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #1e40af 100%)",
    glowRgba: "rgba(37, 99, 235, 0.18)",
    beamRgba: "rgba(96, 165, 250, 0.85)",
    chartBar: "#2563eb",
    chartLine: "#0d9488"
  },
  emerald: {
    name: "Nanoscience Teal",
    accent: "#0f766e",
    accentSoft: "#ccfbf1",
    accentDark: "#134e4a",
    heroBg: "linear-gradient(135deg, #062825 0%, #0f3f3a 55%, #0f766e 100%)",
    glowRgba: "rgba(13, 148, 136, 0.18)",
    beamRgba: "rgba(45, 212, 191, 0.82)",
    chartBar: "#0d9488",
    chartLine: "#d97706"
  },
  crimson: {
    name: "Editorial Burgundy",
    accent: "#991b1b",
    accentSoft: "#fee2e2",
    accentDark: "#7f1d1d",
    heroBg: "linear-gradient(135deg, #271216 0%, #4c1d24 55%, #881337 100%)",
    glowRgba: "rgba(190, 24, 93, 0.18)",
    beamRgba: "rgba(251, 113, 133, 0.82)",
    chartBar: "#be123c",
    chartLine: "#b45309"
  },
  graphite: {
    name: "Graphite Monochrome",
    accent: "#334155",
    accentSoft: "#e2e8f0",
    accentDark: "#0f172a",
    heroBg: "linear-gradient(135deg, #090d16 0%, #1e293b 60%, #334155 100%)",
    glowRgba: "rgba(71, 85, 105, 0.18)",
    beamRgba: "rgba(203, 213, 225, 0.82)",
    chartBar: "#334155",
    chartLine: "#b45309"
  }
};

const CV_DEFAULT_BIO = "Computational and Solid-State Materials Science researcher specializing in first-principles DFT simulations of 2D quantum materials, ferroelectrics, and spin-orbit phenomena.";
const CV_DEFAULT_FOCUS = "Solid-State Physics, Multiferroic Materials, 2D Semiconductors";

const CV_DEFAULT_UI = {
  theme: "amber",
  headerStyle: "hero",       // "hero" | "editorial" | "split"
  avatarShape: "portrait",   // "portrait" | "circle" | "hidden"
  enableMotion: true,
  showQuickNav: true,
  showIntro: true,
  showCharts: true,
  showKpis: true,
  showContact: true,
  density: "comfortable",    // "comfortable" | "compact"
  introHeading: "About Me & Research Introduction",
  introSubtitle: "Doctoral Researcher · First-Principles Quantum & Energy Materials",
  introHighlights: [
    "First-principles DFT, non-collinear SOC & magnetic anisotropy (VASP, CASTEP, Quantum ESPRESSO)",
    "Janus 2D semiconductors, multiferroics, ferroelectrics & valleytronic transport",
    "High-throughput crystal screening, phonon stability & optical-field response analysis"
  ],
  customBadge: "Open to Research Collaborations",
  sectionOrder: ["intro", "timeline_charts", "education", "experiences", "skills", "publications", "conferences", "awards"],
  hiddenSections: []
};

const CV_SECTION_LABELS = {
  intro: "Introduction & Biography",
  timeline_charts: "Research Output & Thematic Footprint",
  education: "Education & Academic Training",
  experiences: "Research & Lab Appointments",
  skills: "Computational & Lab Skills",
  publications: "Peer-Reviewed Publications",
  conferences: "Conferences & Seminars",
  awards: "Honors, Fellowships & Awards"
};

let _cvScrollObs = null;
let _cvMotionBound = false;
let _cvScrollSpyBound = false;
let _cvScrollSpyRaf = 0;
let _cvStarUid = 0;

const CV_CONF_STATE = {
  viewMode: "both",       // "both" | "list" | "map"
  mapRegion: "world",     // "world" | "focus"
  selectedIdx: 0
};
window.CV_CONF_STATE = CV_CONF_STATE;

function getCvUiConfig(prof) {
  const saved = prof?.skills?._cv_ui || {};
  const defaultOrder = [...CV_DEFAULT_UI.sectionOrder];
  let order = Array.isArray(saved.sectionOrder) ? saved.sectionOrder.filter(k => defaultOrder.includes(k)) : [...defaultOrder];
  defaultOrder.forEach(k => { if (!order.includes(k)) order.push(k); });
  return {
    ...CV_DEFAULT_UI,
    ...saved,
    sectionOrder: order,
    hiddenSections: Array.isArray(saved.hiddenSections) ? saved.hiddenSections : [],
    introHighlights: Array.isArray(saved.introHighlights) && saved.introHighlights.length
      ? saved.introHighlights
      : [...CV_DEFAULT_UI.introHighlights]
  };
}
window.getCvUiConfig = getCvUiConfig;

function _cvParseYearRange(str, fallbackStart = 2024) {
  const raw = String(str || "");
  const yrs = raw.match(/\b(19|20)\d{2}\b/g)?.map(Number) || [];
  const hasPresent = /present|now|current|ongoing/i.test(raw);
  const curYr = Math.max(2026, new Date().getFullYear());
  if (!yrs.length) return { start: fallbackStart, end: hasPresent ? curYr : fallbackStart, ongoing: hasPresent };
  const start = yrs[0];
  const end = hasPresent ? curYr : (yrs[1] || start);
  return { start, end: Math.max(start, end), ongoing: hasPresent };
}

function _cvSplitSkillsList(txt) {
  return String(txt || "")
    .split(/,(?![^(]*\))/)
    .map(s => s.trim())
    .filter(Boolean);
}

function _cvAnimateNumbers(root) {
  if (!root || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
  root.querySelectorAll(".cv-count-up[data-target]").forEach(el => {
    const target = parseInt(el.dataset.target, 10);
    if (!Number.isFinite(target) || target <= 0) return;
    if (el.dataset.counted === String(target)) return;
    el.dataset.counted = String(target);
    const dur = 680;
    const t0 = performance.now();
    const step = now => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString();
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = target.toLocaleString();
    };
    requestAnimationFrame(step);
  });
}

function _cvSpawnClickShootingStar(clientX, clientY) {
  const sheet = document.getElementById("cv-sheet-container");
  if (!sheet || sheet.classList.contains("cv-motion-off")) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

  let layer = document.getElementById("cv-click-fx-layer");
  if (!layer) {
    layer = document.createElement("div");
    layer.id = "cv-click-fx-layer";
    layer.className = "cv-click-fx-layer no-print";
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
  }
  while (layer.childElementCount >= 4) {
    layer.firstElementChild?.remove();
  }

  const prof = typeof STATE !== "undefined" ? STATE.profile : null;
  const cfg = getCvUiConfig(prof);
  const pal = CV_THEME_PALETTES[cfg.theme] || CV_THEME_PALETTES.amber;
  const accentCol = pal.accent || "#b45309";
  const beamCol = pal.beamRgba || accentCol;
  const uid = (++_cvStarUid) % 100000;

  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 168 40");
  svg.setAttribute("width", "168");
  svg.setAttribute("height", "40");
  svg.setAttribute("class", "cv-click-star-svg");
  svg.style.left = `${Math.round(clientX - 148)}px`;
  svg.style.top = `${Math.round(clientY - 20)}px`;
  svg.style.transform = "translate3d(-44px, -27.5px, 0) rotate(32deg)";
  svg.style.opacity = "0";

  svg.innerHTML = `
    <defs>
      <linearGradient id="cv-cs-tail-${uid}" x1="16" y1="20" x2="140" y2="20" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${beamCol}" stop-opacity="0"/>
        <stop offset="48%" stop-color="${accentCol}" stop-opacity="0.46"/>
        <stop offset="88%" stop-color="${accentCol}" stop-opacity="0.88"/>
        <stop offset="100%" stop-color="${accentCol}" stop-opacity="0.96"/>
      </linearGradient>
      <radialGradient id="cv-cs-halo-${uid}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${accentCol}" stop-opacity="0.46"/>
        <stop offset="52%" stop-color="${beamCol}" stop-opacity="0.24"/>
        <stop offset="100%" stop-color="${beamCol}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="148" cy="20" r="13" fill="url(#cv-cs-halo-${uid})"/>
    <polygon points="16,20 139.5,18.7 139.5,21.3" fill="url(#cv-cs-tail-${uid})"/>
    <circle cx="148" cy="20" r="4.1" fill="#fffdf9" stroke="${accentCol}" stroke-width="2.2"/>
  `;

  svg.addEventListener("animationend", ev => {
    if (ev.animationName === "cvClickStarGlide" && svg.parentNode) svg.remove();
  });
  layer.appendChild(svg);
  window.setTimeout(() => {
    if (svg.parentNode) svg.remove();
  }, 960);
}
window._cvSpawnClickShootingStar = _cvSpawnClickShootingStar;

function initCvInteractiveEffects(alreadyRendered) {
  const sheet = document.getElementById("cv-sheet-container");
  if (!sheet) return;
  const prof = typeof STATE !== "undefined" ? STATE.profile : null;
  const cfg = getCvUiConfig(prof);
  const motionOn = cfg.enableMotion !== false && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  sheet.classList.toggle("cv-motion-off", !motionOn);

  // Only count up KPI numbers on first paint to avoid value-reset jitter on re-renders
  if (motionOn && !alreadyRendered) {
    _cvAnimateNumbers(sheet);
  }

  // Reveal-on-scroll observer (synchronously marks visible sections & skips reset on re-render)
  if (_cvScrollObs) {
    _cvScrollObs.disconnect();
    _cvScrollObs = null;
  }
  const reveals = Array.from(sheet.querySelectorAll(".cv-reveal"));
  if (!motionOn || alreadyRendered || typeof IntersectionObserver === "undefined") {
    reveals.forEach(el => el.classList.add("cv-in-view"));
  } else {
    _cvScrollObs = new IntersectionObserver(entries => {
      entries.forEach(ent => {
        if (ent.isIntersecting) {
          ent.target.classList.add("cv-in-view");
          _cvScrollObs?.unobserve(ent.target);
        }
      });
    }, { threshold: 0.04, rootMargin: "0px 0px 80px 0px" });

    reveals.forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight + 120) {
        el.classList.add("cv-in-view");
      } else {
        _cvScrollObs.observe(el);
      }
    });
  }

  // Click-only slow theme-synced shooting-star effect inside Academic CV tab
  if (!_cvMotionBound) {
    _cvMotionBound = true;
    const cvTab = document.getElementById("tab-cv") || sheet;
    cvTab.addEventListener("click", e => {
      const curSheet = document.getElementById("cv-sheet-container");
      if (!curSheet || curSheet.classList.contains("cv-motion-off")) return;
      if (e.clientX === 0 && e.clientY === 0) return; // Skip keyboard-only synthesized clicks at (0,0)
      _cvSpawnClickShootingStar(e.clientX, e.clientY);
    }, { passive: true });
  }

  // rAF-throttled scrollspy for sticky CV navigation bar & reading progress bar
  if (!_cvScrollSpyBound) {
    _cvScrollSpyBound = true;
    let lastActiveId = "";
    window.addEventListener("scroll", () => {
      if (_cvScrollSpyRaf) return;
      _cvScrollSpyRaf = window.requestAnimationFrame(() => {
        _cvScrollSpyRaf = 0;
        const cvTab = document.getElementById("tab-cv");
        if (!cvTab || !cvTab.classList.contains("active")) return;
        const bar = document.getElementById("cv-reading-progress");
        const sh = document.getElementById("cv-sheet-container");
        if (bar && sh) {
          const rect = sh.getBoundingClientRect();
          const total = Math.max(1, sh.offsetHeight - window.innerHeight * 0.55);
          const passed = Math.max(0, Math.min(total, -rect.top + 130));
          bar.style.width = `${Math.round((passed / total) * 100)}%`;
        }
        const sections = Array.from(document.querySelectorAll("#cv-sheet-container .cv-sec-anchor"));
        let activeId = sections[0]?.id || "";
        for (const sec of sections) {
          if (sec.getBoundingClientRect().top <= 180) activeId = sec.id;
        }
        if (activeId !== lastActiveId) {
          lastActiveId = activeId;
          document.querySelectorAll("#cv-quick-nav .cv-nav-pill").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.cvTarget === activeId);
          });
        }
      });
    }, { passive: true });
  }
}
window.initCvInteractiveEffects = initCvInteractiveEffects;

function cvScrollToSection(secId) {
  const el = document.getElementById(secId);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}
window.cvScrollToSection = cvScrollToSection;

function cvCopyContactChip(val, label) {
  if (!val) return;
  navigator.clipboard?.writeText(val).then(() => {
    if (typeof showToast === "function") showToast(`Copied ${label}: ${val}`, "success");
  }).catch(() => {});
}
window.cvCopyContactChip = cvCopyContactChip;

function _cvShowChartTooltip(evt, html) {
  let tip = document.getElementById("cv-chart-float-tip");
  if (!tip) {
    tip = document.createElement("div");
    tip.id = "cv-chart-float-tip";
    tip.className = "cv-chart-tooltip no-print";
    document.body.appendChild(tip);
  }
  tip.innerHTML = html;
  tip.style.display = "block";
  const x = Math.min(window.innerWidth - 270, Math.max(12, evt.clientX + 14));
  const y = Math.max(12, evt.clientY - 46);
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
}
function _cvHideChartTooltip() {
  const tip = document.getElementById("cv-chart-float-tip");
  if (tip) tip.style.display = "none";
}
window._cvShowChartTooltip = _cvShowChartTooltip;
window._cvHideChartTooltip = _cvHideChartTooltip;

function _cvBuildCareerRoadmapSvg(eduList, expList, confList, awardsList, pal) {
  const curYr = Math.max(2026, new Date().getFullYear());
  const events = [];

  (eduList || []).forEach((e, idx) => {
    const r = _cvParseYearRange(e.period, 2024);
    events.push({ lane: 0, start: r.start, end: r.end, ongoing: r.ongoing, label: e.degree || "Degree", sub: e.institution || "", period: e.period || "", color: pal.accent, kind: "interval", sec: `cv-sec-education` });
  });
  (expList || []).forEach(ex => {
    const r = _cvParseYearRange(ex.period, 2024);
    events.push({ lane: 1, start: r.start, end: r.end, ongoing: r.ongoing, label: ex.role || "Appointment", sub: ex.organization || "", period: ex.period || "", color: "#0d9488", kind: "interval", sec: `cv-sec-experiences` });
  });
  (awardsList || []).forEach(a => {
    const y = parseInt(a.year, 10) || curYr;
    events.push({ lane: 2, start: y, end: y, ongoing: false, label: a.title || "Honor / Award", sub: a.issuer || "", period: String(y), color: "#d97706", kind: "point", sec: `cv-sec-awards` });
  });
  (confList || []).forEach((c, idx) => {
    const y = parseInt(c.year, 10) || curYr;
    events.push({ lane: 3, start: y, end: y, ongoing: false, offset: (idx % 3 - 1) * 0.14, label: c.event || c.title || "Conference", sub: c.type || "Presentation", period: String(y), color: "#7c3aed", kind: "point", sec: `cv-sec-conferences` });
  });

  if (!events.length) {
    return `<div style="font-size:12.5px; color:#64748b; padding:24px 0; text-align:center;">Add education, appointments, awards, or conferences to populate the career timeline roadmap.</div>`;
  }

  const allStarts = events.map(ev => ev.start);
  const allEnds = events.map(ev => ev.end);
  const minY = Math.min(...allStarts, 2019);
  const maxY = Math.max(...allEnds, curYr);
  const span = Math.max(1, maxY - minY + 0.6);

  const W = 720, H = 196;
  const padL = 132, padR = 26, padT = 22, padB = 34;
  const plotW = W - padL - padR;
  const laneNames = ["🎓 Education", "🔬 Research Labs", "🏆 Fellowships", "🎤 Conferences"];
  const laneY = idx => padT + 18 + idx * 34;
  const xPos = y => padL + ((y - minY) / span) * plotW;

  const yearsTicks = [];
  for (let y = minY; y <= maxY; y++) yearsTicks.push(y);

  const gridSvg = yearsTicks.map(y => {
    const x = xPos(y).toFixed(1);
    return `
      <line x1="${x}" y1="${padT}" x2="${x}" y2="${H - padB}" stroke="#e2e8f0" stroke-dasharray="3,3" stroke-width="1"/>
      <text x="${x}" y="${H - 12}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${y === maxY ? pal.accent : "#64748b"}">${y === curYr ? `${y}/Now` : y}</text>
    `;
  }).join("");

  const laneRowsSvg = laneNames.map((nm, i) => {
    const y = laneY(i);
    return `
      <rect x="${padL}" y="${y - 13}" width="${plotW}" height="26" rx="6" fill="${i % 2 === 0 ? "#f8fafc" : "#ffffff"}" stroke="#f1f5f9"/>
      <text x="${padL - 10}" y="${y + 4}" text-anchor="end" font-size="11.5" font-weight="700" fill="#334155">${nm}</text>
    `;
  }).join("");

  const nodesSvg = events.map(ev => {
    const y = laneY(ev.lane);
    const tipHtml = `<strong>${escapeHtml(ev.label)}</strong><br/><span>${escapeHtml(ev.sub)} (${escapeHtml(ev.period)})</span>`;
    const tipAttr = `onmousemove="_cvShowChartTooltip(event, this.dataset.tip)" onmouseleave="_cvHideChartTooltip()" onclick="cvScrollToSection('${ev.sec}')" data-tip="${escapeHtml(tipHtml)}"`;
    if (ev.kind === "interval") {
      const x1 = xPos(ev.start);
      const x2 = xPos(ev.end + (ev.ongoing ? 0.45 : 0.35));
      const bw = Math.max(22, x2 - x1);
      const shortTxt = ev.label.length > 20 ? ev.label.slice(0, 18) + "…" : ev.label;
      return `
        <g class="cv-svg-node" style="cursor:pointer;" ${tipAttr}>
          <rect x="${x1.toFixed(1)}" y="${y - 9}" width="${bw.toFixed(1)}" height="18" rx="9" fill="${ev.color}" fill-opacity="0.18" stroke="${ev.color}" stroke-width="1.6"/>
          <circle cx="${(x1 + 7).toFixed(1)}" cy="${y}" r="3.5" fill="${ev.color}"/>
          ${ev.ongoing ? `<circle cx="${(x1 + bw - 8).toFixed(1)}" cy="${y}" r="3.5" fill="${ev.color}"><animate attributeName="r" values="3;5.5;3" dur="2.1s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0.45;1" dur="2.1s" repeatCount="indefinite"/></circle>` : ""}
          ${bw > 56 ? `<text x="${(x1 + bw / 2).toFixed(1)}" y="${y + 3.5}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0f172a">${escapeHtml(shortTxt)}</text>` : ""}
        </g>
      `;
    } else {
      const cx = xPos(ev.start + 0.18 + (ev.offset || 0));
      return `
        <g class="cv-svg-node" style="cursor:pointer;" ${tipAttr}>
          <polygon points="${cx.toFixed(1)},${y - 7.5} ${(cx + 7.5).toFixed(1)},${y} ${cx.toFixed(1)},${y + 7.5} ${(cx - 7.5).toFixed(1)},${y}" fill="${ev.color}" stroke="#ffffff" stroke-width="1.5"/>
          <title>${escapeHtml(ev.label)} (${escapeHtml(ev.period)})</title>
        </g>
      `;
    }
  }).join("");

  return `
    <svg viewBox="0 0 ${W} ${H}" class="cv-chart-svg" role="img" aria-label="Career & Research Milestone Timeline">
      ${laneRowsSvg}
      ${gridSvg}
      ${nodesSvg}
    </svg>
  `;
}

function _cvBuildPublicationTrajectorySvg(pubList, pal) {
  const papers = Array.isArray(pubList) ? pubList : [];
  if (!papers.length) {
    return `<div style="font-size:12.5px; color:#64748b; padding:24px 0; text-align:center;">No publication timeline data available.</div>`;
  }
  const countsMap = new Map();
  papers.forEach(p => {
    const yr = parseInt(String(p.year || "2026").replace(/^20\./, "20"), 10);
    if (Number.isFinite(yr) && yr >= 2000 && yr <= 2035) {
      if (!countsMap.has(yr)) countsMap.set(yr, { count: 0, cites: 0, sample: p.journal || p.title || "" });
      const rec = countsMap.get(yr);
      rec.count += 1;
      rec.cites += Number(p.citations) || 0;
    }
  });
  const minY = Math.min(...countsMap.keys());
  const maxY = Math.max(...countsMap.keys());
  const series = [];
  let cum = 0;
  for (let y = minY; y <= maxY; y++) {
    const rec = countsMap.get(y) || { count: 0, cites: 0, sample: "" };
    cum += rec.count;
    series.push({ year: y, count: rec.count, cum, cites: rec.cites, sample: rec.sample });
  }

  const W = 460, H = 208;
  const padL = 34, padR = 36, padT = 32, padB = 32;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxBar = Math.max(1, ...series.map(s => s.count));
  const maxCum = Math.max(1, ...series.map(s => s.cum));
  const stepX = plotW / Math.max(1, series.length);
  const barW = Math.min(34, Math.max(14, stepX * 0.46));

  const yTicks = [0, 0.5, 1].map(t => {
    const yy = (padT + plotH * (1 - t)).toFixed(1);
    const valL = Math.round(maxBar * t);
    const valR = Math.round(maxCum * t);
    return `
      <line x1="${padL}" y1="${yy}" x2="${W - padR}" y2="${yy}" stroke="#e2e8f0" stroke-dasharray="2,3"/>
      <text x="${padL - 5}" y="${Number(yy) + 3}" text-anchor="end" font-size="9.5" fill="#64748b">${valL}</text>
      <text x="${W - padR + 5}" y="${Number(yy) + 3}" text-anchor="start" font-size="9.5" fill="${pal.chartLine}">${valR}</text>
    `;
  }).join("");

  const pts = series.map((s, idx) => {
    const cx = padL + stepX * (idx + 0.5);
    const bh = (s.count / maxBar) * plotH;
    const by = padT + plotH - bh;
    const cy = padT + plotH - (s.cum / maxCum) * plotH;
    return { ...s, cx, bh, by, cy };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`).join(" ");
  const barsSvg = pts.map(p => {
    const tip = `<strong>${p.year} Publications: ${p.count}</strong><br/>Cumulative: ${p.cum} works${p.sample ? `<br/>Highlight: ${escapeHtml(String(p.sample).slice(0, 44))}` : ""}`;
    return `
      <g class="cv-svg-node" style="cursor:pointer;" onmousemove="_cvShowChartTooltip(event, this.dataset.tip)" onmouseleave="_cvHideChartTooltip()" onclick="jumpToPubYear('${p.year}')" data-tip="${escapeHtml(tip)}">
        <rect x="${(p.cx - barW / 2).toFixed(1)}" y="${p.by.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(3, p.bh).toFixed(1)}" rx="5" fill="${pal.chartBar}" fill-opacity="0.82"/>
        <text x="${p.cx.toFixed(1)}" y="${Math.max(12, p.by - 4).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#1e293b">${p.count > 0 ? p.count : ""}</text>
        <text x="${p.cx.toFixed(1)}" y="${H - 11}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#475569">${p.year}</text>
      </g>
    `;
  }).join("");

  const cumDotsSvg = pts.map(p => `
    <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="4" fill="#ffffff" stroke="${pal.chartLine}" stroke-width="2.2" style="pointer-events:none;"/>
  `).join("");

  return `
    <svg viewBox="0 0 ${W} ${H}" class="cv-chart-svg" role="img" aria-label="Annual & Cumulative Publication Trajectory">
      ${yTicks}
      ${barsSvg}
      <path d="${linePath}" fill="none" stroke="${pal.chartLine}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"/>
      ${cumDotsSvg}
      <text x="${padL}" y="11" font-size="9" font-weight="700" fill="${pal.chartBar}">■ Annual Papers</text>
      <text x="${W - padR}" y="11" text-anchor="end" font-size="9" font-weight="700" fill="${pal.chartLine}">● Cumulative Total (${maxCum})</text>
    </svg>
  `;
}

function _cvBuildDomainFootprintHtml(pubList, skills, pal) {
  const txtList = (pubList || []).map(p => `${p.title || ""} ${p.journal || ""}`.toLowerCase());
  const skillText = `${skills?.synthesis || ""} ${skills?.characterization || ""} ${skills?.computational || ""}`.toLowerCase();
  const buckets = [
    { label: "First-Principles DFT & Codes", re: /\b(first[- ]principles|dft|vasp|castep|quantum espresso|phonopy|functional|kohn|electronic structure)\b/i, baseColor: pal.accent },
    { label: "2D Semiconductors & Janus", re: /\b(2d|monolayer|janus|dichalcogenide|mos2|mosse|mosi2|mosi|graphene|nanosheet)\b/i, baseColor: "#0d9488" },
    { label: "Ferroelectrics & Multiferroics", re: /\b(ferroelectric|multiferroic|perovskite|polarization|piezoelectric|switching|bifeo|batio)\b/i, baseColor: "#2563eb" },
    { label: "Spin-Valley, SOC & Defects", re: /\b(spin|valley|rashba|magnetic|anisotropy|antisite|defect|interstitial|transport)\b/i, baseColor: "#7c3aed" },
    { label: "Synthesis & Characterization", re: /\b(xrd|tem|sem|xps|raman|sintering|ald|hydrothermal|impedance|spectroscopy)\b/i, baseColor: "#d97706" }
  ];
  const scored = buckets.map(b => {
    const pubHits = txtList.filter(t => b.re.test(t)).length;
    const skillBoost = b.re.test(skillText) ? 2 : 0;
    return { ...b, hits: pubHits, score: pubHits + skillBoost };
  });
  const peak = Math.max(1, ...scored.map(s => s.score));
  return scored.map(s => {
    const pct = Math.max(14, Math.round((s.score / peak) * 100));
    return `
      <div class="cv-domain-row" onmousemove="_cvShowChartTooltip(event, this.dataset.tip)" onmouseleave="_cvHideChartTooltip()" data-tip="<strong>${escapeHtml(s.label)}</strong><br/>Matched in ${s.hits} publications + CV technical stack">
        <div style="display:flex; justify-content:space-between; font-size:11.5px; font-weight:700; color:#1e293b; margin-bottom:3px;">
          <span>${escapeHtml(s.label)}</span>
          <span style="color:${s.baseColor};">${s.hits} ${s.hits === 1 ? "paper" : "papers"}</span>
        </div>
        <div class="cv-domain-track">
          <div class="cv-domain-fill" style="width:${pct}%; background:${s.baseColor};"></div>
        </div>
      </div>
    `;
  }).join("");
}

function renderAcademicCvSheet(prof) {
  const container = document.getElementById("cv-sheet-container");
  if (!container || !prof) return;

  const isAdmin = !!(STATE.auth && STATE.auth.isAdmin);
  const cfg = getCvUiConfig(prof);
  const pal = CV_THEME_PALETTES[cfg.theme] || CV_THEME_PALETTES.amber;

  const rawEdu = prof.education || [];
  const rawExp = prof.experiences || [];
  const rawPub = prof.publications || [];
  const rawConf = prof.conferences || [];
  const skills = prof.skills || {};
  const rawAwards = prof.awards || [];

  const eduList = rawEdu.filter(e => canCurrentViewerSeeItem(e));
  const expList = rawExp.filter(ex => canCurrentViewerSeeItem(ex));
  const pubList = rawPub.filter(p => isAdmin || p.visibility !== "Private");
  const confList = rawConf.filter(c => canCurrentViewerSeeItem(c));
  const awardsList = rawAwards.filter(a => canCurrentViewerSeeItem(a));

  const wasRendered = container.dataset.cvEntered === "1";

  // Set CSS theme variables scoped cleanly to #cv-sheet-container
  container.style.setProperty("--cv-accent", pal.accent);
  container.style.setProperty("--cv-accent-soft", pal.accentSoft);
  container.style.setProperty("--cv-accent-dark", pal.accentDark);
  container.style.setProperty("--cv-hero-bg", pal.heroBg);
  container.style.setProperty("--cv-glow", pal.glowRgba);
  container.style.setProperty("--cv-beam", pal.beamRgba || pal.glowRgba);
  container.classList.toggle("cv-density-compact", cfg.density === "compact");
  if (typeof _cvSyncDownloadBtnState === "function") _cvSyncDownloadBtnState(prof);

  const visibleOrder = cfg.sectionOrder.filter(k => {
    if (cfg.hiddenSections.includes(k)) return false;
    if (k === "intro" && !cfg.showIntro) return false;
    if (k === "timeline_charts" && !cfg.showCharts) return false;
    return true;
  });

  const navLabels = {
    intro: "👤 Intro",
    timeline_charts: "📊 Analytics",
    education: "🎓 Education",
    experiences: "🔬 Research",
    skills: "⚡ Skills",
    publications: `📚 Pubs (${pubList.length})`,
    conferences: "🎤 Conferences",
    awards: "🏆 Awards"
  };

  const quickNavHtml = cfg.showQuickNav ? `
    <div id="cv-quick-nav" class="cv-quick-nav no-print">
      <div class="cv-reading-track"><div id="cv-reading-progress" class="cv-reading-bar"></div></div>
      <div class="cv-nav-pills-wrap">
        ${visibleOrder.map((k, idx) => `
          <button type="button" class="cv-nav-pill ${idx === 0 ? "active" : ""}" data-cv-target="cv-sec-${k}"
            onclick="cvScrollToSection('cv-sec-${k}')">${navLabels[k] || k}</button>
        `).join("")}
        ${isAdmin ? `<button type="button" class="cv-nav-pill cv-nav-admin-pill owner-only-btn" title="Customize CV Theme, Intro &amp; Sections" onclick="openCvCustomizeModal()">🎨 UI</button>` : ""}
      </div>
    </div>
  ` : "";

  const isClassicHdr = cfg.headerStyle === "editorial";
  const avatarHtml = cfg.avatarShape === "hidden" ? "" : `
    <div class="cv-avatar-wrap">
      <img src="profile_photo.jpg" alt="${escapeHtml(prof.full_name || "Vu Tien Lam")}"
        class="cv-avatar-img ${cfg.avatarShape === "circle" ? "cv-avatar-circle" : ""}"
        onerror="if(this.src.indexOf('/static/')===-1){this.src='/static/profile_photo.jpg';}else{this.parentElement.style.display='none';}" />
    </div>
  `;

  const showKpis = cfg.showKpis !== false;
  const showContact = cfg.showContact !== false;
  const kpiStripHtml = (showKpis || prof.orcid_id) ? `
        <div class="cv-hero-kpi-strip">
          ${showKpis ? `
          <div class="cv-kpi-chip cv-glow-card">
            <span class="cv-kpi-num cv-count-up" data-target="${Number(prof.total_citations) || 0}">${Number(prof.total_citations) || 0}</span>
            <span class="cv-kpi-lbl">Citations</span>
          </div>
          <div class="cv-kpi-chip cv-glow-card">
            <span class="cv-kpi-num cv-count-up" data-target="${Number(prof.h_index) || 0}">${Number(prof.h_index) || 0}</span>
            <span class="cv-kpi-lbl">h-index</span>
          </div>
          <div class="cv-kpi-chip cv-glow-card">
            <span class="cv-kpi-num cv-count-up" data-target="${Number(prof.i10_index) || 0}">${Number(prof.i10_index) || 0}</span>
            <span class="cv-kpi-lbl">i10-index</span>
          </div>
          <div class="cv-kpi-chip cv-glow-card">
            <span class="cv-kpi-num cv-count-up" data-target="${pubList.length}">${pubList.length}</span>
            <span class="cv-kpi-lbl">Papers</span>
          </div>` : ""}
          ${prof.orcid_id ? `<a href="https://orcid.org/${encodeURIComponent(prof.orcid_id)}" target="_blank" rel="noopener" class="cv-orcid-chip">🟢 ORCID: ${escapeHtml(prof.orcid_id)} ↗</a>` : ""}
        </div>` : "";
  const contactBoxHtml = showContact ? `
      <div class="cv-contact-box cv-glow-card ${isClassicHdr ? "" : "cv-contact-glass"}">
        <div class="cv-contact-line" title="Click to copy email" style="cursor:pointer;" onclick="cvCopyContactChip('${escapeHtml(prof.email || OWNER_GOOGLE_EMAIL)}', 'Email')"><span class="cv-contact-ico">📧</span> <span class="cv-contact-val">${escapeHtml(prof.email || OWNER_GOOGLE_EMAIL)}</span></div>
        <div class="cv-contact-line"><span class="cv-contact-ico">📞</span> <span class="cv-contact-val">${escapeHtml(prof.phone || "+82-10-0000-0000")}</span></div>
        <div class="cv-contact-line"><span class="cv-contact-ico">📍</span> <span class="cv-contact-val">${escapeHtml(prof.location || "Sungkyunkwan University (SKKU)")}</span></div>
        ${prof.website ? `<div class="cv-contact-line"><span class="cv-contact-ico">🌐</span> <a href="${escapeHtml(prof.website)}" target="_blank" rel="noopener" class="cv-contact-val cv-website-link">${escapeHtml(prof.website)} ↗</a></div>` : ""}
      </div>` : "";

  const headerHtml = `
    <div class="cv-hero-card cv-header-block cv-header-${cfg.headerStyle} cv-reveal cv-in-view">
      ${avatarHtml}
      <div style="flex:1; min-width:250px;">
        ${cfg.customBadge ? `<div class="cv-hero-status-pill">${escapeHtml(cfg.customBadge)}</div>` : ""}
        <div class="cv-name">${escapeHtml(prof.full_name || "Vu Tien Lam")}</div>
        <div class="cv-role">${escapeHtml(prof.title_role || "Ph.D. Researcher in Materials Science & Engineering")}</div>
        <div class="cv-affil">${escapeHtml(prof.affiliation || "Sungkyunkwan University (SKKU)")}${prof.advisor ? ` • Advisor: <strong>${escapeHtml(prof.advisor)}</strong>` : ""}</div>
        ${kpiStripHtml}
      </div>
      ${contactBoxHtml}
    </div>
  `;

  const effectiveFocus = String(prof.research_focus || "").trim() || (typeof CV_DEFAULT_FOCUS !== "undefined" ? CV_DEFAULT_FOCUS : "Solid-State Physics, Multiferroic Materials, 2D Semiconductors");
  const focusTags = effectiveFocus
    .split(/[,;]+/)
    .map(t => t.trim())
    .filter(Boolean);

  const sectionBuilders = {
    intro: (numStr) => `
      <div id="cv-sec-intro" class="cv-section cv-sec-anchor cv-reveal">
        <div class="cv-section-title">
          <span>${numStr}. ${escapeHtml(cfg.introHeading || "Introduction & Research Profile")}</span>
          <button class="btn btn-outline btn-sm no-print owner-only-btn admin-only" onclick="openCvCustomizeModal('intro')">✏️ Edit Intro &amp; UI</button>
        </div>
        <div class="cv-intro-grid">
          <div class="cv-intro-main cv-glow-card">
            ${cfg.introSubtitle ? `<div class="cv-intro-kicker">${escapeHtml(cfg.introSubtitle)}</div>` : ""}
            <p class="cv-intro-bio">${escapeHtml(String(prof.bio || "").trim() || (typeof CV_DEFAULT_BIO !== "undefined" ? CV_DEFAULT_BIO : "Computational and Solid-State Materials Science researcher specializing in first-principles DFT simulations of 2D quantum materials, ferroelectrics, and spin-orbit phenomena."))}</p>
            ${focusTags.length ? `
              <div class="cv-focus-tags">
                ${focusTags.map(t => `<span class="cv-focus-pill">${escapeHtml(t)}</span>`).join("")}
              </div>
            ` : ""}
          </div>
          <div class="cv-intro-highlights cv-glow-card">
            <div style="font-size:11.5px; font-weight:800; letter-spacing:0.6px; text-transform:uppercase; color:var(--cv-accent); margin-bottom:8px;">Core Research Pillars</div>
            <ul class="cv-pillar-list">
              ${cfg.introHighlights.map(h => `<li>${escapeHtml(h)}</li>`).join("")}
            </ul>
            <div class="cv-intro-mini-meta">
              <span>🏛️ <strong>${escapeHtml(prof.affiliation || "SKKU")}</strong></span>
              ${prof.advisor ? `<span>👨‍🏫 Advisor: <strong>${escapeHtml(prof.advisor)}</strong></span>` : ""}
            </div>
          </div>
        </div>
      </div>
    `,
    timeline_charts: (numStr) => `
      <div id="cv-sec-timeline_charts" class="cv-section cv-sec-anchor cv-reveal">
        <div class="cv-section-title">
          <span>${numStr}. Research Output &amp; Thematic Footprint</span>
          <span class="no-print" style="font-size:11px; font-weight:600; text-transform:none; letter-spacing:0; color:#64748b;">Hover over bars or topics for details • Click a year bar to jump</span>
        </div>
        <div class="cv-charts-two-col">
          <div class="cv-chart-card cv-glow-card">
            <div class="cv-chart-hdr">
              <span>📈 Publication Output &amp; Cumulative Growth</span>
              <span class="badge badge-blue" style="font-size:10.5px;">${pubList.length} works</span>
            </div>
            ${_cvBuildPublicationTrajectorySvg(pubList, pal)}
          </div>
          <div class="cv-chart-card cv-glow-card">
            <div class="cv-chart-hdr">
              <span>🧭 Thematic Research Footprint</span>
              <span class="badge badge-green" style="font-size:10.5px;">Multi-Domain</span>
            </div>
            <div style="display:flex; flex-direction:column; gap:10px; padding-top:4px;">
              ${_cvBuildDomainFootprintHtml(pubList, skills, pal)}
            </div>
          </div>
        </div>
      </div>
    `,
    education: (numStr) => `
      <div id="cv-sec-education" class="cv-section cv-sec-anchor cv-reveal">
        <div class="cv-section-title">
          <span>${numStr}. Education &amp; Academic Training</span>
          <button class="btn btn-outline btn-sm no-print owner-only-btn admin-only" onclick="openEducationModal()">+ Add Degree</button>
        </div>
        ${eduList.length === 0 ? `<div style="font-size:13px; color:var(--text-muted); font-style:italic;">No education records listed yet.</div>` : `
          <div class="cv-timeline">
            ${eduList.map((e, i) => {
              const targetIdx = rawEdu.indexOf(e) >= 0 ? rawEdu.indexOf(e) : i;
              return `
              <div class="cv-tl-item cv-reveal">
                <div class="cv-tl-marker"></div>
                <div class="cv-tl-card cv-glow-card">
                  <div class="cv-entry-head">
                    <span>🎓 ${escapeHtml(e.degree)}</span>
                    <div style="display:flex; align-items:center; gap:8px;">
                      <span class="cv-period-pill">${escapeHtml(e.period)}</span>
                      <button class="btn btn-outline btn-sm cv-action-btn no-print owner-only-btn admin-only" title="Edit Degree" onclick="openEducationModal(${targetIdx})">✏️</button>
                      <button class="btn btn-danger btn-sm cv-action-btn no-print owner-only-btn admin-only" title="Delete Degree" onclick="removeCvItem('education', ${targetIdx}, event)">✕</button>
                    </div>
                  </div>
                  <div class="cv-entry-sub">${escapeHtml(e.institution)}</div>
                  ${e.details ? `<div class="cv-entry-desc">${escapeHtml(e.details)}</div>` : ""}
                </div>
              </div>
            `;}).join("")}
          </div>
        `}
      </div>
    `,
    experiences: (numStr) => `
      <div id="cv-sec-experiences" class="cv-section cv-sec-anchor cv-reveal">
        <div class="cv-section-title">
          <span>${numStr}. Research &amp; Academic Appointments</span>
          <button class="btn btn-outline btn-sm no-print owner-only-btn admin-only" onclick="openExperienceModal()">+ Add Position</button>
        </div>
        ${expList.length === 0 ? `<div style="font-size:13px; color:var(--text-muted); font-style:italic;">No appointment records listed yet.</div>` : `
          <div class="cv-timeline cv-timeline-teal">
            ${expList.map((ex, i) => {
              const targetIdx = rawExp.indexOf(ex) >= 0 ? rawExp.indexOf(ex) : i;
              return `
              <div class="cv-tl-item cv-reveal">
                <div class="cv-tl-marker"></div>
                <div class="cv-tl-card cv-glow-card">
                  <div class="cv-entry-head">
                    <span>🔬 ${escapeHtml(ex.role)}</span>
                    <div style="display:flex; align-items:center; gap:8px;">
                      <span class="cv-period-pill">${escapeHtml(ex.period)}</span>
                      <button class="btn btn-outline btn-sm cv-action-btn no-print owner-only-btn admin-only" title="Edit Position" onclick="openExperienceModal(${targetIdx})">✏️</button>
                      <button class="btn btn-danger btn-sm cv-action-btn no-print owner-only-btn admin-only" title="Delete Position" onclick="removeCvItem('experiences', ${targetIdx}, event)">✕</button>
                    </div>
                  </div>
                  <div class="cv-entry-sub">${escapeHtml(ex.organization)}</div>
                  ${ex.description ? `<div class="cv-entry-desc">${escapeHtml(ex.description)}</div>` : ""}
                </div>
              </div>
            `;}).join("")}
          </div>
        `}
      </div>
    `,
    skills: (numStr) => {
      const synthList = _cvSplitSkillsList(skills.synthesis || "VASP (PBE/HSE06), CASTEP, Quantum ESPRESSO, Phonopy");
      const charList = _cvSplitSkillsList(skills.characterization || "Powder & Thin-Film XRD, FE-SEM & EDS, HR-TEM, XPS, Raman");
      const compList = _cvSplitSkillsList(skills.computational || "Python, Pymatgen, OriginPro, LaTeX, Linux HPC");
      const renderSkillCard = (title, borderCol, badgeBg, items) => `
        <div class="cv-skill-card cv-glow-card" style="border-top:3px solid ${borderCol};">
          <div style="font-size:12.5px; font-weight:800; color:#0f172a; margin-bottom:8px;">${title}</div>
          <div class="cv-skill-chips">
            ${items.map(it => `<span class="cv-skill-chip" style="background:${badgeBg};">${escapeHtml(it)}</span>`).join("")}
          </div>
        </div>
      `;
      return `
        <div id="cv-sec-skills" class="cv-section cv-sec-anchor cv-reveal">
          <div class="cv-section-title">
            <span>${numStr}. Materials Synthesis, Characterization &amp; Computational Skills</span>
            <button class="btn btn-outline btn-sm no-print owner-only-btn admin-only" onclick="openCvSkillsModal()">✏️ Edit Skills</button>
          </div>
          <div class="cv-skills-grid">
            ${renderSkillCard("⚗️ Synthesis &amp; Fabrication", "#b45309", "#fffbeb", synthList)}
            ${renderSkillCard("🔬 Characterization &amp; Instrumentation", "#0d9488", "#f0fdfa", charList)}
            ${renderSkillCard("💻 Computational DFT &amp; Software", "#2563eb", "#eff6ff", compList)}
          </div>
        </div>
      `;
    },
    publications: () => `
      <div id="cv-sec-publications" class="cv-sec-anchor cv-reveal">
        ${typeof renderAcademicCvPublicationsSection === "function" ? renderAcademicCvPublicationsSection(prof, pubList) : ""}
      </div>
    `,
    conferences: (numStr) => _cvRenderConferencesSection(numStr, confList, rawConf, pal),
    awards: (numStr) => `
      <div id="cv-sec-awards" class="cv-section cv-sec-anchor cv-reveal" style="margin-bottom:0;">
        <div class="cv-section-title">
          <span>${numStr}. Honors, Fellowships &amp; Academic Awards</span>
          <button class="btn btn-outline btn-sm no-print owner-only-btn admin-only" onclick="openAwardModal()">+ Add Honor/Award</button>
        </div>
        ${awardsList.length === 0 ? `<div style="font-size:13px; color:var(--text-muted); font-style:italic;">No honors or awards listed yet.</div>` : `
          <div class="cv-timeline cv-timeline-gold">
            ${awardsList.map((a, i) => {
              const targetIdx = rawAwards.indexOf(a) >= 0 ? rawAwards.indexOf(a) : i;
              return `
              <div class="cv-tl-item cv-reveal">
                <div class="cv-tl-marker"></div>
                <div class="cv-tl-card cv-glow-card">
                  <div class="cv-entry-head">
                    <span>🏆 ${escapeHtml(a.title)}</span>
                    <div style="display:flex; align-items:center; gap:8px;">
                      <span class="cv-period-pill">${escapeHtml(a.issuer)} (${a.year || 2026})</span>
                      <button class="btn btn-outline btn-sm cv-action-btn no-print owner-only-btn admin-only" title="Edit Honor/Award" onclick="openAwardModal(${targetIdx})">✏️</button>
                      <button class="btn btn-danger btn-sm cv-action-btn no-print owner-only-btn admin-only" title="Delete Honor/Award" onclick="removeCvItem('awards', ${targetIdx}, event)">✕</button>
                    </div>
                  </div>
                  ${a.details ? `<div class="cv-entry-desc">${escapeHtml(a.details)}</div>` : ""}
                </div>
              </div>
            `;}).join("")}
          </div>
        `}
      </div>
    `
  };

  let seq = 1;
  const sectionsHtml = visibleOrder.map(k => {
    const fn = sectionBuilders[k];
    if (!fn) return "";
    const n = seq++;
    return fn(n);
  }).join("");

  container.innerHTML = `${quickNavHtml}${headerHtml}${sectionsHtml}`;
  container.dataset.cvEntered = "1";

  // Synchronously reveal visible sections immediately before paint to eliminate blank-frame flash
  initCvInteractiveEffects(wasRendered);
}
window._cvStudioRenderSheet = renderAcademicCvSheet;
window.renderAcademicCvSheet = renderAcademicCvSheet;

// ============================================================================
// Global Conference Locator, Geocoder & Interactive World Map Builder
// ============================================================================

const CV_CITY_GAZETTEER = [
  [/\bsuwon|skku|sungkyunkwan\b/i, { city: "Suwon", country: "South Korea", iso: "KR", lon: 127.01, lat: 37.29 }],
  [/\bseoul\b/i, { city: "Seoul", country: "South Korea", iso: "KR", lon: 126.98, lat: 37.57 }],
  [/\bjeju\b/i, { city: "Jeju", country: "South Korea", iso: "KR", lon: 126.53, lat: 33.50 }],
  [/\bgwangju\b/i, { city: "Gwangju", country: "South Korea", iso: "KR", lon: 126.85, lat: 35.16 }],
  [/\bdaejeon|kaist\b/i, { city: "Daejeon", country: "South Korea", iso: "KR", lon: 127.38, lat: 36.35 }],
  [/\bbusan|pusan\b/i, { city: "Busan", country: "South Korea", iso: "KR", lon: 129.08, lat: 35.18 }],
  [/\bpohang|postech\b/i, { city: "Pohang", country: "South Korea", iso: "KR", lon: 129.36, lat: 36.02 }],
  [/\bdaegu\b/i, { city: "Daegu", country: "South Korea", iso: "KR", lon: 128.60, lat: 35.87 }],
  [/\bwuhan\b/i, { city: "Wuhan", country: "China", iso: "CN", lon: 114.31, lat: 30.59 }],
  [/\bbeijing\b/i, { city: "Beijing", country: "China", iso: "CN", lon: 116.41, lat: 39.90 }],
  [/\bshanghai\b/i, { city: "Shanghai", country: "China", iso: "CN", lon: 121.47, lat: 31.23 }],
  [/\bshenzhen\b/i, { city: "Shenzhen", country: "China", iso: "CN", lon: 114.06, lat: 22.54 }],
  [/\bguangzhou\b/i, { city: "Guangzhou", country: "China", iso: "CN", lon: 113.26, lat: 23.13 }],
  [/\bnanjing\b/i, { city: "Nanjing", country: "China", iso: "CN", lon: 118.80, lat: 32.06 }],
  [/\bhangzhou\b/i, { city: "Hangzhou", country: "China", iso: "CN", lon: 120.15, lat: 30.27 }],
  [/\bhong\s*kong\b/i, { city: "Hong Kong", country: "China", iso: "CN", lon: 114.17, lat: 22.32 }],
  [/\btaipei|taiwan\b/i, { city: "Taipei", country: "Taiwan", iso: "TW", lon: 121.57, lat: 25.03 }],
  [/\bhanoi|hust\b/i, { city: "Hanoi", country: "Vietnam", iso: "VN", lon: 105.85, lat: 21.03 }],
  [/\bho chi minh|saigon\b/i, { city: "Ho Chi Minh City", country: "Vietnam", iso: "VN", lon: 106.63, lat: 10.82 }],
  [/\bda\s*nang\b/i, { city: "Da Nang", country: "Vietnam", iso: "VN", lon: 108.20, lat: 16.05 }],
  [/\bdalat\b/i, { city: "Dalat", country: "Vietnam", iso: "VN", lon: 108.45, lat: 11.94 }],
  [/\btokyo\b/i, { city: "Tokyo", country: "Japan", iso: "JP", lon: 139.69, lat: 35.69 }],
  [/\bkyoto\b/i, { city: "Kyoto", country: "Japan", iso: "JP", lon: 135.77, lat: 35.01 }],
  [/\bosaka\b/i, { city: "Osaka", country: "Japan", iso: "JP", lon: 135.50, lat: 34.69 }],
  [/\btsukuba\b/i, { city: "Tsukuba", country: "Japan", iso: "JP", lon: 140.08, lat: 36.08 }],
  [/\bsendai\b/i, { city: "Sendai", country: "Japan", iso: "JP", lon: 140.87, lat: 38.27 }],
  [/\bsingapore\b/i, { city: "Singapore", country: "Singapore", iso: "MY", lon: 103.82, lat: 1.35 }],
  [/\blondon\b/i, { city: "London", country: "United Kingdom", iso: "GB", lon: -0.13, lat: 51.51 }],
  [/\bparis\b/i, { city: "Paris", country: "France", iso: "FR", lon: 2.35, lat: 48.86 }],
  [/\bberlin\b/i, { city: "Berlin", country: "Germany", iso: "DE", lon: 13.40, lat: 52.52 }],
  [/\bmunich|münchen\b/i, { city: "Munich", country: "Germany", iso: "DE", lon: 11.58, lat: 48.14 }],
  [/\bdresden\b/i, { city: "Dresden", country: "Germany", iso: "DE", lon: 13.74, lat: 51.05 }],
  [/\bzurich|zürich\b/i, { city: "Zurich", country: "Switzerland", iso: "CH", lon: 8.54, lat: 47.37 }],
  [/\blausanne|epfl\b/i, { city: "Lausanne", country: "Switzerland", iso: "CH", lon: 6.63, lat: 46.52 }],
  [/\bboston|cambridge\b/i, { city: "Boston", country: "USA", iso: "US", lon: -71.06, lat: 42.36 }],
  [/\bnew york\b/i, { city: "New York", country: "USA", iso: "US", lon: -74.01, lat: 40.71 }],
  [/\bsan francisco|berkeley|stanford\b/i, { city: "San Francisco", country: "USA", iso: "US", lon: -122.42, lat: 37.77 }],
  [/\bchicago\b/i, { city: "Chicago", country: "USA", iso: "US", lon: -87.63, lat: 41.88 }],
  [/\bseattle\b/i, { city: "Seattle", country: "USA", iso: "US", lon: -122.33, lat: 47.61 }],
  [/\banaheim|los angeles\b/i, { city: "Los Angeles", country: "USA", iso: "US", lon: -118.24, lat: 34.05 }],
  [/\baustin\b/i, { city: "Austin", country: "USA", iso: "US", lon: -97.74, lat: 30.27 }],
  [/\bsydney\b/i, { city: "Sydney", country: "Australia", iso: "AU", lon: 151.21, lat: -33.87 }],
  [/\bkorea\b/i, { city: "South Korea", country: "South Korea", iso: "KR", lon: 127.50, lat: 36.40 }],
  [/\bchina\b/i, { city: "China", country: "China", iso: "CN", lon: 112.00, lat: 32.00 }],
  [/\bvietnam\b/i, { city: "Vietnam", country: "Vietnam", iso: "VN", lon: 106.00, lat: 16.50 }],
  [/\bjapan\b/i, { city: "Japan", country: "Japan", iso: "JP", lon: 138.20, lat: 36.20 }],
  [/\bgermany\b/i, { city: "Germany", country: "Germany", iso: "DE", lon: 10.45, lat: 51.16 }],
  [/\busa|united states\b/i, { city: "USA", country: "USA", iso: "US", lon: -98.58, lat: 39.83 }]
];

function _cvGeocodeConference(conf) {
  const txt = `${conf?.event || ""} ${conf?.title || ""}`;
  if (Number.isFinite(Number(conf?.lat)) && Number.isFinite(Number(conf?.lon))) {
    return { city: conf.city || conf.event || "Venue", country: conf.country || "", iso: conf.iso || "", lon: Number(conf.lon), lat: Number(conf.lat) };
  }
  for (const [re, info] of CV_CITY_GAZETTEER) {
    if (re.test(txt)) return { ...info };
  }
  return { city: conf?.event || "International Venue", country: "", iso: "", lon: 127.01, lat: 37.29 };
}

function _cvRefreshConferencesDom() {
  const sec = document.getElementById("cv-sec-conferences");
  const prof = typeof STATE !== "undefined" ? STATE.profile : null;
  if (!sec || !prof) {
    if (prof) renderAcademicCvSheet(prof);
    return;
  }
  const cfg = getCvUiConfig(prof);
  const pal = CV_THEME_PALETTES[cfg.theme] || CV_THEME_PALETTES.amber;
  const rawConf = prof.conferences || [];
  const confList = rawConf.filter(c => canCurrentViewerSeeItem(c));
  const visibleOrder = cfg.sectionOrder.filter(k => {
    if (cfg.hiddenSections.includes(k)) return false;
    if (k === "intro" && !cfg.showIntro) return false;
    if (k === "timeline_charts" && !cfg.showCharts) return false;
    return true;
  });
  const idx = visibleOrder.indexOf("conferences");
  const numStr = idx >= 0 ? idx + 1 : 7;
  _cvHideChartTooltip();
  sec.innerHTML = _cvRenderConferencesSectionInnerHtml(numStr, confList, rawConf, pal);
  sec.classList.add("cv-in-view");
  sec.querySelectorAll(".cv-reveal").forEach(el => el.classList.add("cv-in-view"));
}

function setCvConfViewMode(mode) {
  CV_CONF_STATE.viewMode = mode || "both";
  _cvRefreshConferencesDom();
}
window.setCvConfViewMode = setCvConfViewMode;

function setCvConfMapRegion(region) {
  CV_CONF_STATE.mapRegion = region || "world";
  _cvRefreshConferencesDom();
}
window.setCvConfMapRegion = setCvConfMapRegion;

function selectCvConfMarker(idx) {
  CV_CONF_STATE.selectedIdx = Number(idx) || 0;
  _cvRefreshConferencesDom();
}
window.selectCvConfMarker = selectCvConfMarker;

function _cvBuildConferenceWorldMapHtml(confList, pal) {
  const list = Array.isArray(confList) ? confList : [];
  const pins = list.map((c, idx) => {
    const geo = _cvGeocodeConference(c);
    const x = ((geo.lon + 180) / 360) * 1000;
    const y = ((90 - geo.lat) / 180) * 500;
    return { idx, conf: c, geo, x, y };
  });

  const visitedIsos = new Set(pins.map(p => p.geo.iso).filter(Boolean));
  visitedIsos.add("KR"); // Home Lab South Korea
  const visitedCities = new Set(pins.map(p => p.geo.city).filter(Boolean));
  const visitedCountries = new Set(pins.map(p => p.geo.country).filter(Boolean));

  const homePt = { x: ((127.01 + 180) / 360) * 1000, y: ((90 - 37.29) / 180) * 500 };

  let vb = "15 35 970 385";
  let pinScale = 1.0;
  if (CV_CONF_STATE.mapRegion === "focus" && pins.length) {
    const xs = [homePt.x, ...pins.map(p => p.x)];
    const ys = [homePt.y, ...pins.map(p => p.y)];
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const rawW = Math.max(95, (maxX - minX) + 85);
    const rawH = Math.max(55, (maxY - minY) + 55);
    const targetRatio = 2.4;
    let w = rawW, h = rawW / targetRatio;
    if (h < rawH) { h = rawH; w = rawH * targetRatio; }
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const vx = Math.max(0, Math.min(1000 - w, cx - w / 2));
    const vy = Math.max(20, Math.min(430 - h, cy - h / 2));
    vb = `${vx.toFixed(1)} ${vy.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`;
    pinScale = Math.max(0.32, Math.min(0.85, w / 950));
  }

  const countries = typeof CV_WORLD_COUNTRIES !== "undefined" ? CV_WORLD_COUNTRIES : [];
  const mapPathsSvg = countries.map(ct => {
    const isVis = visitedIsos.has(ct.i);
    return `<path d="${ct.d}" fill="${isVis ? pal.accentSoft : "#e8edf3"}" stroke="${isVis ? pal.accent : "#ffffff"}" stroke-width="${(isVis ? 0.85 : 0.45) * Math.max(0.45, pinScale)}" onmousemove="_cvShowChartTooltip(event, this.dataset.tip)" onmouseleave="_cvHideChartTooltip()" data-tip="<strong>${escapeHtml(ct.n)}</strong>${isVis ? "<br/>Visited / Research Destination ✓" : ""}" style="transition:fill 0.2s ease;"/>`;
  }).join("");

  // Graticule gridlines (lat/lon)
  const gratLines = [];
  for (let lon = -150; lon <= 150; lon += 30) {
    const gx = ((lon + 180) / 360 * 1000).toFixed(1);
    gratLines.push(`<line x1="${gx}" y1="35" x2="${gx}" y2="420" stroke="#dbeafe" stroke-width="${(0.5 * Math.max(0.5, pinScale)).toFixed(2)}" stroke-dasharray="2,3"/>`);
  }
  for (let lat = -30; lat <= 60; lat += 30) {
    const gy = ((90 - lat) / 180 * 500).toFixed(1);
    gratLines.push(`<line x1="15" y1="${gy}" x2="985" y2="${gy}" stroke="${lat === 0 ? "#bfdbfe" : "#dbeafe"}" stroke-width="${((lat === 0 ? 0.8 : 0.5) * Math.max(0.5, pinScale)).toFixed(2)}" stroke-dasharray="2,3"/>`);
  }

  // Curved travel arcs from SKKU Home Base to each presentation venue
  const arcsSvg = pins.map(p => {
    const dist = Math.hypot(p.x - homePt.x, p.y - homePt.y);
    if (dist < 1.5) return "";
    const mx = (homePt.x + p.x) / 2;
    const my = (homePt.y + p.y) / 2 - Math.max(6, dist * 0.26);
    return `<path class="cv-conf-arc" d="M ${homePt.x.toFixed(1)} ${homePt.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)}" fill="none" stroke="${pal.accent}" stroke-width="${(1.5 * Math.max(0.5, pinScale)).toFixed(2)}" stroke-dasharray="3,2.5" stroke-opacity="0.72"/>`;
  }).join("");

  const selIdx = Math.min(Math.max(0, CV_CONF_STATE.selectedIdx || 0), Math.max(0, pins.length - 1));

  // Pins with tiny deterministic separation if two conferences share close coordinates
  const seenCoord = new Map();
  const pinsSvg = pins.map(p => {
    const ck = `${Math.round(p.x)}_${Math.round(p.y)}`;
    const dupIdx = seenCoord.get(ck) || 0;
    seenCoord.set(ck, dupIdx + 1);
    const angle = dupIdx * 2.1;
    const offsetR = dupIdx * 4.5 * pinScale;
    const px = p.x + Math.cos(angle) * offsetR;
    const py = p.y + Math.sin(angle) * offsetR;
    const isSel = p.idx === selIdx;
    const r = (isSel ? 6.2 : 4.8) * pinScale;
    const tip = `<strong>${escapeHtml(p.conf.event)} (${escapeHtml(String(p.conf.year || 2026))})</strong><br/><span>📍 ${escapeHtml(p.geo.city)}${p.geo.country ? `, ${escapeHtml(p.geo.country)}` : ""}</span><br/><em style="color:#fde68a;">${escapeHtml(String(p.conf.title || "").slice(0, 72))}</em>`;
    const lblOffY = (p.idx % 2 === 0 ? -9 : 13) * pinScale;
    return `
      <g class="cv-conf-pin ${isSel ? "active" : ""}" style="cursor:pointer;" onmousemove="_cvShowChartTooltip(event, this.dataset.tip)" onmouseleave="_cvHideChartTooltip()" onclick="selectCvConfMarker(${p.idx})" data-tip="${escapeHtml(tip)}">
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(r * (isSel ? 2.3 : 1.9)).toFixed(1)}" fill="${pal.accent}" fill-opacity="${isSel ? "0.24" : "0.12"}"/>
        ${isSel ? `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(r * 1.55).toFixed(1)}" fill="none" stroke="${pal.accent}" stroke-opacity="0.72" stroke-width="${(1.15 * Math.max(0.5, pinScale)).toFixed(2)}"/>` : ""}
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r.toFixed(1)}" fill="${isSel ? pal.accent : "#0d9488"}" stroke="#ffffff" stroke-width="${(1.6 * Math.max(0.5, pinScale)).toFixed(2)}"/>
        <text x="${px.toFixed(1)}" y="${(py + lblOffY).toFixed(1)}" text-anchor="middle" font-size="${(8.5 * Math.max(0.45, pinScale)).toFixed(1)}" font-weight="800" fill="#0f172a" stroke="#ffffff" stroke-width="${(2.2 * Math.max(0.45, pinScale)).toFixed(2)}" paint-order="stroke">${escapeHtml(p.geo.city)} (${p.conf.year || 2026})</text>
      </g>
    `;
  }).join("");

  // Home Base Star (SKKU)
  const hr = 4.2 * pinScale;
  const homeMarker = `
    <g style="cursor:pointer;" onmousemove="_cvShowChartTooltip(event, this.dataset.tip)" onmouseleave="_cvHideChartTooltip()" data-tip="<strong>🏠 Research Home Base: SKKU</strong><br/>Sungkyunkwan University, Suwon, South Korea">
      <circle cx="${homePt.x.toFixed(1)}" cy="${homePt.y.toFixed(1)}" r="${hr.toFixed(1)}" fill="#0f172a" stroke="#fde68a" stroke-width="${(1.5 * Math.max(0.5, pinScale)).toFixed(2)}"/>
    </g>
  `;

  const selectedPin = pins[selIdx];
  const detailHtml = selectedPin ? `
    <div class="cv-conf-detail-box cv-glow-card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <span class="badge badge-amber" style="font-size:11px;">📍 ${escapeHtml(selectedPin.geo.city)}${selectedPin.geo.country ? `, ${escapeHtml(selectedPin.geo.country)}` : ""}</span>
          <span class="badge badge-blue" style="font-size:11px;">${escapeHtml(selectedPin.conf.type || "Presentation")} (${selectedPin.conf.year || 2026})</span>
        </div>
        ${selectedPin.conf.url ? `<a href="${escapeHtml(selectedPin.conf.url)}" target="_blank" rel="noopener" style="font-size:11.5px; font-weight:700; color:var(--cv-accent); text-decoration:none;">Program / Abstract ↗</a>` : ""}
      </div>
      <div style="font-weight:800; font-size:13.5px; color:#0f172a;">🎤 ${escapeHtml(selectedPin.conf.title)}</div>
      <div style="font-size:12px; color:#475569; margin-top:2px;"><strong>${escapeHtml(selectedPin.conf.event)}</strong></div>
    </div>
  ` : "";

  const venuePillsHtml = pins.map(p => `
    <button type="button" class="cv-nav-pill ${p.idx === selIdx ? "active" : ""}" style="font-size:11px; padding:3px 9px;"
      onclick="selectCvConfMarker(${p.idx})">📍 ${escapeHtml(p.geo.city)} · ${p.conf.year || 2026}</button>
  `).join("");

  return `
    <div class="cv-conf-map-card cv-glow-card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span style="font-size:12.5px; font-weight:800; color:#0f172a;">🗺️ Global Conference &amp; Seminar Map</span>
          <span class="badge badge-slate" style="font-size:10.5px;">${list.length} talks · ${visitedCities.size} cities · ${Math.max(visitedCountries.size, 1)} countries</span>
        </div>
        <div class="no-print" style="display:flex; gap:5px; align-items:center;">
          <button type="button" class="cv-nav-pill ${CV_CONF_STATE.mapRegion === "world" ? "active" : ""}" style="font-size:11px; padding:3px 9px;" onclick="setCvConfMapRegion('world')">🌍 Full World</button>
          <button type="button" class="cv-nav-pill ${CV_CONF_STATE.mapRegion === "focus" ? "active" : ""}" style="font-size:11px; padding:3px 9px;" onclick="setCvConfMapRegion('focus')">🔍 Focus Venues</button>
        </div>
      </div>
      <div class="cv-conf-map-viewport">
        <svg viewBox="${vb}" class="cv-conf-svg" role="img" aria-label="World Map of Conference Presentations">
          ${gratLines.join("")}
          ${mapPathsSvg}
          ${arcsSvg}
          ${homeMarker}
          ${pinsSvg}
        </svg>
      </div>
      ${venuePillsHtml ? `<div class="no-print" style="display:flex; gap:5px; flex-wrap:wrap; margin-top:8px;">${venuePillsHtml}</div>` : ""}
      ${detailHtml}
    </div>
  `;
}

function _cvRenderConferencesSectionInnerHtml(numStr, confList, rawConf, pal) {
  const mode = CV_CONF_STATE.viewMode || "both";
  const showMap = mode === "both" || mode === "map";
  const showList = mode === "both" || mode === "list";

  const listHtml = confList.length === 0
    ? `<div style="font-size:13px; color:var(--text-muted); font-style:italic;">No conference presentations listed yet.</div>`
    : `<div class="cv-timeline cv-timeline-purple">
        ${confList.map((c, i) => {
          const targetIdx = rawConf.indexOf(c) >= 0 ? rawConf.indexOf(c) : i;
          const geo = _cvGeocodeConference(c);
          return `
          <div class="cv-tl-item cv-reveal">
            <div class="cv-tl-marker"></div>
            <div class="cv-tl-card cv-glow-card ${CV_CONF_STATE.selectedIdx === i && showMap ? "cv-tl-card-focused" : ""}" onclick="if(CV_CONF_STATE.viewMode!=='list') selectCvConfMarker(${i})">
              <div class="cv-entry-head">
                <span>🎤 ${escapeHtml(c.title)}</span>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span class="badge badge-blue">${escapeHtml(c.type || "Oral")} (${c.year || 2026})</span>
                  <button class="btn btn-outline btn-sm cv-action-btn no-print owner-only-btn admin-only" title="Edit Presentation" onclick="event.stopPropagation(); openConferenceModal(${targetIdx})">✏️</button>
                  <button class="btn btn-danger btn-sm cv-action-btn no-print owner-only-btn admin-only" title="Delete Presentation" onclick="removeCvItem('conferences', ${targetIdx}, event)">✕</button>
                </div>
              </div>
              <div class="cv-entry-sub">
                <span>${escapeHtml(c.event)}</span>
                ${geo.country ? `<span class="badge badge-slate" style="font-size:10px; margin-left:6px;">📍 ${escapeHtml(geo.city)}</span>` : ""}
                ${c.url ? ` • <a href="${escapeHtml(c.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="color:var(--cv-accent); font-size:12px; text-decoration:none;">Program / Slides ↗</a>` : ""}
              </div>
            </div>
          </div>
        `;}).join("")}
      </div>`;

  return `
    <div class="cv-section-title">
      <span>${numStr}. Conference Presentations &amp; Seminars</span>
      <div class="no-print" style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
        <div class="cv-conf-view-bar">
          <button type="button" class="cv-conf-view-btn ${mode === "both" ? "active" : ""}" onclick="setCvConfViewMode('both')">◫ List &amp; Map</button>
          <button type="button" class="cv-conf-view-btn ${mode === "list" ? "active" : ""}" onclick="setCvConfViewMode('list')">📋 List</button>
          <button type="button" class="cv-conf-view-btn ${mode === "map" ? "active" : ""}" onclick="setCvConfViewMode('map')">🗺️ World Map</button>
        </div>
        <button class="btn btn-outline btn-sm owner-only-btn admin-only" onclick="openConferenceModal()">+ Add Presentation</button>
      </div>
    </div>
    ${showMap ? _cvBuildConferenceWorldMapHtml(confList, pal) : ""}
    ${showList ? `<div style="${showMap ? "margin-top:14px;" : ""}">${listHtml}</div>` : ""}
  `;
}

function _cvRenderConferencesSection(numStr, confList, rawConf, pal) {
  return `
    <div id="cv-sec-conferences" class="cv-section cv-sec-anchor cv-reveal">
      ${_cvRenderConferencesSectionInnerHtml(numStr, confList, rawConf, pal)}
    </div>
  `;
}

const CV_WORLD_COUNTRIES = [{"n":"Fiji","i":"FJ","d":"M1000.0,294.6L1000.0,296.0L996.5,297.3L996.1,296.2L1000.0,294.6ZM994.8,298.6L995.5,298.2L996.4,299.0L996.0,300.4L992.7,300.5L992.5,299.2L993.5,298.3L994.8,298.6ZM0.6,294.5L0.0,296.0L0.0,294.6L0.6,294.5Z"},{"n":"Tanzania","i":"TZ","d":"M594.2,252.6L604.7,258.6L604.9,260.2L608.9,263.0L607.6,266.4L607.8,268.0L609.6,269.0L608.9,273.6L611.0,278.1L612.0,278.7L609.8,280.3L601.4,282.6L596.0,282.0L595.2,278.2L593.7,276.2L585.4,273.2L583.9,269.7L582.3,268.1L581.5,262.5L582.6,262.4L585.4,259.3L584.6,256.7L585.4,256.4L585.6,254.7L584.5,253.2L594.2,252.6Z"},{"n":"W. Sahara","i":"EH","d":"M475.9,173.2L475.9,178.1L466.8,178.0L466.8,185.1L464.2,185.3L463.6,186.7L464.1,190.8L453.2,190.7L452.6,191.7L452.7,190.5L459.0,190.3L460.5,188.0L461.4,184.2L465.3,181.2L468.4,175.3L475.6,174.7L475.9,173.2Z"},{"n":"Canada","i":"CA","d":"M158.8,113.9L151.0,110.0L146.0,108.8L144.5,106.3L144.9,104.6L141.3,103.5L140.8,101.2L137.5,99.2L137.4,97.8L138.9,96.4L138.9,94.7L134.1,92.9L129.6,87.7L123.7,83.9L118.2,86.4L113.8,83.3L108.3,82.5L108.4,56.4L120.8,58.6L126.6,56.6L130.8,56.9L139.5,55.0L141.4,56.2L143.4,55.5L144.1,54.2L150.7,57.0L154.4,55.1L154.8,57.2L158.2,56.8L159.2,56.0L162.6,56.1L173.3,58.3L179.9,58.6L183.6,60.0L179.7,61.4L184.7,62.0L194.6,61.2L197.6,62.8L200.6,61.4L197.7,60.2L199.5,59.3L205.1,58.9L210.2,61.1L213.3,60.8L218.2,62.1L226.5,61.7L226.2,60.0L228.7,59.5L233.0,60.4L233.0,63.1L234.8,60.9L237.0,60.9L238.2,58.1L232.0,55.3L232.2,52.2L235.5,50.2L242.0,51.9L245.8,55.0L243.3,56.4L248.5,57.0L248.5,59.8L252.2,57.6L255.5,59.4L254.7,61.5L257.4,63.3L262.3,58.9L262.4,55.9L270.5,56.5L274.2,57.9L274.4,59.3L272.3,60.7L274.3,62.2L273.9,63.6L264.6,66.0L261.8,65.1L257.4,70.1L254.2,71.9L250.2,72.1L248.0,73.3L247.9,75.1L244.6,75.5L238.2,80.8L237.1,83.0L237.0,86.3L241.1,86.7L243.6,91.4L247.5,90.9L252.7,92.1L263.9,96.4L271.5,96.8L271.0,99.2L271.9,102.0L273.9,105.1L278.0,107.8L280.2,106.9L281.7,104.0L280.2,99.6L278.3,98.1L282.7,96.8L287.4,93.0L287.2,91.1L285.3,88.7L281.9,86.7L285.2,83.7L283.0,76.9L285.0,76.2L292.6,77.3L294.9,76.5L300.9,79.1L301.7,80.2L306.7,80.4L307.5,86.2L310.1,86.7L312.1,88.3L316.1,86.8L320.6,82.4L329.5,91.8L328.3,93.5L334.5,96.7L340.7,98.3L341.8,100.6L345.1,102.0L345.3,105.1L341.3,107.2L336.7,108.2L333.2,110.4L315.6,110.5L313.2,112.5L309.7,113.7L302.5,119.9L304.8,119.5L309.3,115.8L315.1,113.5L319.3,113.2L321.7,114.6L319.1,116.5L320.9,121.6L324.5,122.9L329.1,122.5L331.9,119.4L332.1,121.4L333.9,122.4L330.4,124.3L321.5,127.0L318.4,129.0L316.3,128.8L316.2,126.5L321.0,124.2L313.5,124.6L311.7,123.0L311.7,119.3L307.7,118.2L303.7,123.7L301.4,125.0L292.0,125.0L286.6,128.8L281.3,128.8L280.1,129.3L280.7,130.9L271.0,134.2L269.1,133.4L271.8,129.0L270.7,124.0L267.8,122.7L268.1,122.2L266.3,120.8L265.0,121.0L264.2,119.7L254.5,115.8L252.0,116.6L247.7,115.9L245.4,116.3L238.0,114.8L236.6,112.8L235.7,112.8L235.7,113.9L158.8,113.9ZM266.7,76.5L268.7,75.2L272.6,75.3L269.3,77.3L267.3,77.3L266.7,76.5ZM278.4,47.8L275.3,46.3L275.5,45.3L283.2,45.4L287.9,46.9L288.2,47.7L278.4,47.8ZM276.9,77.5L278.0,76.7L279.8,77.3L278.7,78.8L277.5,78.6L276.9,77.5ZM240.0,41.7L238.5,42.8L231.1,41.9L232.5,40.6L236.5,39.9L240.0,41.7ZM239.3,34.7L232.9,34.6L232.1,33.8L237.7,33.8L239.7,34.3L239.3,34.7ZM231.2,31.2L234.6,32.2L233.8,33.2L229.7,33.7L227.4,33.1L226.0,30.9L231.2,31.2ZM255.1,43.4L243.3,42.1L242.0,39.2L239.2,38.0L230.2,36.8L231.3,35.7L245.5,36.7L247.9,37.6L247.3,38.7L252.3,40.0L274.6,39.7L277.6,40.7L278.2,41.9L272.4,43.2L255.1,43.4ZM190.9,32.9L194.8,33.3L193.9,34.2L188.7,35.0L184.6,34.1L190.9,32.9ZM191.8,31.1L195.4,31.7L187.4,32.2L191.8,31.1ZM345.6,107.5L342.2,111.6L344.0,110.7L345.9,111.3L344.9,112.3L347.4,113.0L348.7,112.3L351.5,113.2L350.6,115.2L352.5,114.8L353.8,118.0L352.6,120.4L349.5,120.0L350.1,117.7L349.3,117.4L346.1,119.8L344.5,119.7L346.4,118.4L343.7,117.7L335.4,117.8L334.9,116.9L336.7,116.0L335.5,115.2L337.8,113.5L342.4,107.5L346.1,106.7L345.6,107.5ZM267.0,69.1L273.2,71.0L273.5,72.3L275.5,72.1L277.5,73.0L275.0,73.9L270.7,73.2L269.1,71.9L262.4,74.9L261.5,73.2L257.7,73.5L260.1,72.1L261.4,67.4L263.4,67.6L264.0,68.8L265.4,68.4L267.0,69.1ZM281.2,49.0L283.8,47.9L293.8,50.6L294.2,51.9L299.3,51.2L302.2,53.0L308.9,54.1L311.3,55.2L314.0,57.8L308.9,59.1L319.8,61.5L323.8,64.1L328.2,64.3L327.3,66.2L322.4,69.4L319.0,68.3L314.7,65.6L311.1,65.9L310.7,67.5L317.4,70.4L320.4,73.9L319.4,75.9L308.9,72.9L315.8,77.0L316.2,78.0L308.7,76.9L299.3,73.9L300.3,73.1L292.1,70.3L292.2,71.1L284.1,71.6L281.8,70.6L283.6,68.6L294.6,68.2L293.6,67.2L298.2,63.1L296.4,60.9L286.5,58.6L288.3,57.9L285.3,56.2L280.7,55.1L279.2,55.9L274.2,56.3L253.7,54.4L251.4,53.4L254.3,52.2L250.3,52.2L249.4,49.3L251.6,46.9L254.4,45.7L261.6,45.0L259.5,46.8L261.7,48.5L264.3,46.3L271.3,45.1L276.1,48.0L275.7,49.8L281.2,49.0ZM237.5,44.1L248.6,44.8L238.1,49.9L235.0,49.8L233.2,47.4L233.3,46.0L234.7,44.8L237.5,44.1ZM158.7,38.6L169.2,34.7L177.2,34.3L176.8,36.5L174.7,37.4L162.5,39.2L158.7,38.6ZM131.4,99.9L134.0,99.7L133.2,102.8L135.6,105.1L134.5,105.0L130.4,101.6L130.1,99.5L131.4,99.9ZM207.0,29.7L219.9,31.1L223.1,33.6L207.8,32.3L210.5,31.5L207.2,30.8L207.0,29.7ZM156.9,115.2L155.5,115.6L151.0,114.4L147.1,111.6L144.3,111.1L143.4,109.0L150.7,110.3L156.9,115.2ZM162.4,43.2L173.5,43.9L179.1,45.9L168.8,48.6L165.4,50.5L165.4,51.7L158.1,53.1L156.6,51.8L150.2,50.4L155.7,45.3L153.0,43.6L162.4,43.2ZM200.5,39.3L205.9,39.0L206.4,40.3L204.7,41.7L195.3,42.1L188.3,43.3L184.0,43.3L183.7,42.4L189.5,41.2L173.0,41.0L176.8,38.3L179.4,37.6L197.0,40.4L193.1,37.7L195.6,36.7L198.5,37.0L200.5,39.3ZM204.1,47.0L207.2,48.1L209.8,52.8L219.5,55.5L219.2,56.7L214.6,56.9L216.4,58.0L215.5,59.0L205.7,57.8L185.2,59.6L183.7,58.3L177.5,57.9L174.1,55.7L187.7,54.5L172.5,54.1L171.0,53.0L177.5,51.9L168.3,51.2L172.6,48.0L180.0,46.3L182.9,46.9L181.5,48.2L187.7,47.3L191.5,48.7L194.7,47.3L197.2,48.2L199.5,51.0L200.9,49.8L198.9,47.0L204.1,47.0ZM221.0,48.0L217.9,46.2L221.2,44.9L224.5,45.5L229.5,45.1L230.2,45.9L227.6,47.2L231.8,48.4L231.3,50.9L226.8,52.0L224.1,51.8L215.3,48.6L215.3,47.7L221.0,48.0ZM203.9,45.6L207.6,45.4L209.7,46.1L207.3,47.9L202.9,45.9L203.9,45.6ZM226.4,36.9L228.5,38.2L228.6,39.6L227.3,41.7L222.8,42.0L219.8,41.5L219.8,39.9L215.3,40.1L215.1,38.0L226.4,36.9ZM233.3,26.1L238.1,25.1L236.8,24.4L243.3,24.3L246.9,25.8L256.1,26.9L258.3,28.7L261.6,29.6L252.7,32.5L242.0,32.4L239.0,31.2L239.1,30.2L241.3,29.5L236.2,29.5L231.4,27.3L233.3,26.1ZM245.6,22.5L262.5,20.4L268.9,21.3L271.1,19.8L279.7,19.1L309.7,19.1L328.2,20.5L328.1,21.2L312.1,23.6L318.1,23.6L307.0,26.1L302.3,28.3L286.4,29.7L290.2,30.0L288.3,30.5L290.6,31.9L278.4,35.5L278.8,36.2L283.6,36.0L283.6,36.7L276.2,38.4L269.0,37.6L251.4,37.6L251.1,36.2L256.2,35.6L254.8,33.6L264.0,34.6L260.2,32.8L255.7,32.3L257.9,31.2L262.8,30.6L263.6,29.6L259.7,28.5L258.5,27.1L268.3,27.5L272.6,26.5L256.7,26.3L246.2,23.5L245.6,22.5ZM291.1,62.7L286.1,63.6L285.5,62.3L286.6,60.7L289.2,60.3L291.3,61.1L291.1,62.7ZM232.6,57.0L234.3,58.0L232.6,59.0L226.6,58.5L222.8,57.2L227.2,55.2L232.6,57.0ZM320.8,111.5L325.4,111.9L328.3,113.6L323.4,112.8L320.8,111.5ZM322.2,119.3L323.2,120.7L327.7,121.0L325.3,122.3L321.8,121.1L321.1,120.2L322.2,119.3Z"},{"n":"United States of America","i":"US","d":"M158.8,113.9L235.7,113.9L235.7,112.8L236.6,112.8L238.0,114.8L245.4,116.3L247.7,115.9L252.0,116.6L254.5,115.8L264.2,119.7L265.0,121.0L266.3,120.8L268.1,122.2L267.8,122.7L270.7,124.0L271.8,129.0L269.1,133.1L270.3,134.2L280.7,130.9L280.1,129.3L281.3,128.8L286.6,128.8L292.0,125.0L301.4,125.0L303.7,123.7L307.7,118.2L311.7,119.3L311.7,123.0L314.0,125.5L305.2,128.7L303.3,130.9L303.3,132.4L304.2,133.9L305.3,133.9L305.0,132.9L305.9,133.5L305.7,134.3L295.2,136.3L300.2,136.3L294.6,136.8L293.7,137.6L294.5,137.7L293.9,139.7L291.9,141.8L290.2,140.3L291.5,143.3L289.1,146.6L289.7,144.6L288.2,143.6L287.9,141.3L287.4,142.5L288.0,144.2L286.1,143.8L288.1,144.7L289.6,151.2L287.9,153.3L281.8,155.9L276.9,159.7L274.1,162.7L273.6,164.6L277.6,175.3L276.7,180.0L274.5,180.0L273.0,178.1L269.8,172.5L270.4,170.7L267.5,166.8L266.4,166.4L263.6,167.7L260.0,165.6L251.1,166.2L252.2,168.6L251.6,169.0L247.6,169.0L245.5,167.6L241.0,167.3L237.0,168.1L230.2,172.7L229.5,173.9L230.2,178.1L229.1,178.2L224.9,176.8L223.6,173.5L219.6,168.4L217.6,167.3L215.3,167.3L213.6,169.5L211.3,168.7L209.8,167.9L208.2,164.9L204.1,161.8L199.3,161.8L199.3,162.9L191.6,163.0L181.1,159.7L181.3,159.1L174.6,159.6L174.2,158.2L170.8,155.5L164.9,153.9L164.6,152.3L161.9,149.6L159.7,145.0L156.3,141.8L155.9,139.5L154.4,138.0L155.0,133.3L154.1,131.2L155.2,128.6L155.8,123.5L155.3,119.8L153.6,116.2L154.0,115.6L158.0,116.6L159.5,119.2L160.2,118.4L158.8,113.9ZM68.3,194.2L70.0,195.8L67.5,197.5L66.5,195.3L67.1,193.7L68.3,194.2ZM66.7,192.3L65.5,192.9L64.7,191.9L66.7,192.3ZM64.6,191.2L63.0,191.4L64.6,191.2ZM61.0,189.7L62.1,190.8L60.8,190.8L60.3,190.1L61.0,189.7ZM57.3,188.3L57.0,189.2L56.1,188.7L57.3,188.3ZM37.6,82.3L39.8,82.5L40.1,83.6L38.4,84.0L34.8,82.7L37.6,82.3ZM74.4,89.0L77.4,90.0L72.2,92.4L70.8,91.7L70.4,90.4L74.4,89.0ZM108.4,56.4L108.3,82.5L113.8,83.3L118.2,86.4L123.7,83.9L129.6,87.7L134.1,92.9L138.9,94.7L138.9,96.4L137.4,97.8L133.4,95.8L132.6,93.4L129.1,91.2L127.6,88.5L120.5,88.3L117.2,87.5L111.5,84.6L104.0,83.1L100.1,83.3L91.3,80.9L88.3,81.5L88.8,83.4L78.6,85.7L78.2,84.0L79.4,81.3L82.4,80.5L81.6,79.8L72.2,85.1L74.2,86.5L71.6,88.5L65.8,90.5L65.1,91.7L60.8,93.2L59.9,94.5L56.7,95.6L54.8,95.4L47.0,98.1L42.3,98.9L41.8,98.4L50.5,94.7L54.0,94.4L59.2,91.6L61.9,90.1L63.8,86.3L60.6,87.2L59.7,86.7L58.2,87.7L56.4,86.3L55.6,87.3L54.6,85.9L50.1,87.0L50.3,84.4L48.6,83.4L44.9,83.9L40.7,81.9L40.7,80.4L38.6,79.2L39.6,77.6L42.9,74.6L47.0,74.8L49.3,73.5L53.4,72.9L52.9,71.6L51.3,71.1L53.4,70.0L47.9,71.3L41.8,71.0L37.7,70.3L33.0,67.6L43.1,65.1L45.4,65.1L45.0,66.5L50.9,66.3L40.6,61.0L36.8,60.1L38.3,58.7L43.2,58.6L46.8,57.3L47.4,55.9L50.3,54.6L58.2,53.1L60.8,53.3L65.1,51.8L69.3,52.4L71.3,53.6L77.2,53.3L77.0,53.9L97.4,55.6L101.1,55.1L108.4,56.4ZM23.0,72.8L31.4,74.2L29.1,75.1L22.8,73.9L23.0,72.8Z"},{"n":"Kazakhstan","i":"KZ","d":"M742.7,113.3L740.6,115.1L738.2,115.4L738.1,118.2L736.6,119.4L731.1,118.5L729.1,123.5L722.1,125.2L724.6,130.1L722.7,130.8L722.9,132.4L719.8,131.0L710.1,130.9L706.1,129.7L704.6,130.3L704.1,131.9L699.6,131.0L697.7,131.4L697.1,132.6L691.9,135.0L690.6,137.0L689.6,137.0L688.8,135.7L685.3,135.6L684.8,133.4L683.4,133.3L683.6,130.6L680.3,128.5L672.3,129.2L669.6,126.7L662.5,123.4L655.4,125.0L655.5,135.3L654.0,135.4L652.1,133.2L650.2,132.4L645.8,133.9L646.4,132.1L645.8,131.1L642.6,130.2L639.7,126.1L642.4,126.3L642.5,124.3L647.3,124.3L647.3,119.9L642.2,119.3L636.4,121.1L635.0,120.7L635.3,119.2L633.5,117.4L631.4,117.5L629.1,115.6L630.7,113.5L629.9,112.9L632.1,109.8L634.9,111.5L635.3,109.4L641.0,106.4L645.4,106.3L654.8,109.4L657.7,108.2L662.1,108.2L665.7,109.6L666.5,108.8L670.4,108.9L671.1,107.6L666.6,105.7L669.2,104.3L668.7,103.6L671.4,102.8L669.4,100.9L670.7,100.0L681.1,99.0L691.9,96.2L696.8,96.8L697.7,99.6L700.6,99.0L704.2,99.9L704.0,101.4L706.6,101.3L713.6,98.6L712.6,99.5L716.1,101.7L722.3,108.7L723.8,107.3L727.6,108.9L731.6,108.1L737.6,112.0L741.2,111.6L742.7,113.3Z"},{"n":"Uzbekistan","i":"UZ","d":"M655.5,135.3L655.4,125.0L662.5,123.4L669.6,126.7L672.3,129.2L680.3,128.5L683.6,130.6L683.4,133.3L684.8,133.4L685.3,135.6L688.8,135.7L689.6,137.0L690.6,137.0L691.9,135.0L697.1,132.6L697.9,132.9L695.6,134.7L697.7,135.7L699.6,135.0L702.9,136.5L699.4,138.5L696.1,138.3L696.3,136.2L692.6,136.9L690.4,140.2L688.1,140.1L687.3,141.3L689.4,141.9L690.0,144.0L688.4,146.8L684.8,146.2L684.9,144.5L678.3,142.0L673.3,138.7L671.9,135.9L668.0,135.5L666.9,134.9L666.6,132.7L662.9,131.2L658.1,133.8L658.6,135.2L655.5,135.3Z"},{"n":"Papua New Guinea","i":"PG","d":"M891.7,257.2L901.6,260.7L905.1,263.5L905.5,265.2L910.1,266.9L910.8,268.4L908.3,268.7L908.9,270.5L911.3,272.3L913.2,275.3L914.7,275.2L914.6,276.4L916.8,276.9L915.9,277.4L918.9,278.6L918.6,279.4L916.7,279.6L916.1,278.9L910.9,278.1L907.1,274.8L905.7,272.4L902.1,271.2L898.0,272.9L898.4,275.0L896.2,275.9L891.8,275.3L891.7,257.2ZM924.0,260.2L925.4,262.5L924.5,263.2L923.4,260.5L918.5,257.6L919.3,256.9L924.0,260.2ZM920.3,266.2L915.9,267.5L912.0,266.0L912.2,265.1L916.2,265.3L917.1,263.9L917.3,265.4L918.9,265.2L921.2,263.2L920.9,261.6L922.6,261.5L923.1,263.5L922.2,265.2L920.7,265.4L920.3,266.2ZM929.9,264.8L933.4,268.2L933.0,268.9L932.2,269.2L931.0,268.2L929.2,264.3L929.9,264.8Z"},{"n":"Indonesia","i":"ID","d":"M891.7,257.2L891.8,275.3L889.3,273.0L886.5,272.5L885.8,273.3L882.3,273.4L883.4,271.1L885.2,270.3L883.1,265.0L877.7,262.6L875.5,262.4L871.3,259.8L870.5,261.2L869.4,261.4L868.8,259.2L866.6,257.8L871.6,256.9L871.4,256.2L867.3,256.1L866.2,254.5L863.7,254.0L862.6,252.6L867.7,251.0L872.2,252.2L873.4,257.7L876.3,259.4L878.6,256.4L881.8,254.7L884.2,254.7L891.7,257.2ZM847.1,274.7L847.5,276.1L845.7,278.2L842.9,278.4L844.4,275.8L847.1,274.7ZM872.8,269.2L872.5,267.1L873.6,265.1L874.2,267.3L872.8,269.2ZM827.5,238.5L825.9,241.0L827.9,243.6L827.4,244.9L830.5,247.5L827.3,247.8L826.3,249.7L826.4,252.2L823.8,254.1L822.6,261.1L822.2,260.2L819.1,261.4L818.0,259.7L814.6,258.7L811.3,259.7L810.3,258.3L806.2,258.2L805.8,254.4L804.4,253.7L803.0,251.3L802.6,248.8L803.0,246.3L804.6,244.4L805.1,246.3L807.0,247.9L810.5,247.5L813.5,245.8L816.1,246.6L818.4,246.0L821.8,238.0L827.5,238.5ZM859.4,257.8L862.4,258.6L863.4,260.7L861.1,259.6L855.3,259.4L855.9,257.9L859.4,257.8ZM852.4,260.5L850.5,260.0L850.0,258.8L852.8,258.7L853.5,259.6L852.4,260.5ZM855.4,244.0L855.6,245.5L857.2,245.7L857.5,246.9L857.3,249.3L855.9,249.0L855.5,250.7L856.6,252.2L855.8,252.5L853.9,247.2L855.4,244.0ZM841.5,247.6L844.7,247.5L847.4,245.4L847.9,246.1L845.7,248.8L843.6,249.3L833.8,249.3L833.4,251.4L835.9,253.9L837.4,252.7L842.6,251.7L842.4,253.0L841.2,252.6L840.0,254.2L837.5,255.3L840.2,258.9L839.6,259.8L842.1,263.0L842.1,264.8L840.6,265.7L839.5,264.7L840.9,262.4L838.2,263.5L837.5,262.7L837.8,261.6L835.8,260.0L836.0,257.3L834.2,258.1L834.5,265.4L832.8,265.8L831.6,264.9L832.4,262.4L831.9,259.7L830.8,259.7L829.9,257.8L831.1,256.0L832.8,249.6L835.8,246.4L841.5,247.6ZM834.2,278.5L830.5,276.5L833.1,276.0L835.5,277.7L834.2,278.5ZM837.1,273.7L841.4,272.5L841.0,274.0L836.8,274.8L833.1,274.5L833.1,273.5L835.3,272.9L837.1,273.7ZM828.5,273.2L830.2,273.0L830.9,274.2L824.3,275.1L825.2,273.5L826.8,273.5L827.5,272.5L828.5,273.2ZM801.4,267.8L801.7,268.8L807.1,269.1L807.7,268.0L812.8,269.3L813.8,271.1L818.0,271.6L821.4,273.3L818.2,274.3L815.2,273.2L809.8,273.1L795.7,270.4L795.2,269.2L792.7,269.0L794.6,266.4L798.0,266.5L801.4,267.8ZM789.9,253.0L791.4,256.5L793.4,256.7L794.7,258.5L793.9,266.3L790.9,266.3L785.0,261.7L781.7,257.8L778.2,251.8L775.7,249.5L773.9,244.9L771.4,243.2L769.9,240.8L764.9,236.2L764.7,234.8L770.8,235.4L779.6,244.2L782.4,244.2L784.7,246.1L786.3,248.4L788.4,249.7L787.3,252.0L789.9,253.0Z"},{"n":"Argentina","i":"AR","d":"M309.3,396.2L311.8,399.6L319.3,401.9L318.1,403.3L315.4,403.5L314.0,402.5L309.4,402.4L309.3,396.2ZM339.9,333.9L337.5,345.6L341.0,348.0L340.7,349.9L342.4,351.1L342.3,352.5L339.6,356.1L335.5,357.6L326.8,357.9L327.4,363.0L325.7,364.0L322.9,364.4L320.2,363.3L319.1,364.1L319.5,366.8L321.4,367.7L322.9,366.8L323.7,368.2L318.9,370.8L317.9,375.1L315.3,375.1L313.1,376.5L312.3,378.6L315.0,380.6L317.7,381.2L316.7,383.7L313.4,385.3L311.6,388.5L307.9,390.9L308.8,393.8L310.7,395.4L300.2,394.5L299.1,392.8L299.1,390.8L297.3,390.9L296.3,389.9L296.1,387.0L298.2,385.8L299.1,384.0L298.8,382.6L301.2,376.6L300.9,374.9L302.2,374.4L300.6,372.8L301.5,371.6L300.2,370.6L299.6,367.4L300.7,366.8L300.2,363.4L301.6,358.1L303.3,357.1L302.4,351.8L304.5,350.0L304.5,347.7L306.1,345.0L306.1,342.4L305.3,341.9L304.1,337.1L305.8,334.3L305.5,331.6L306.5,329.1L310.3,324.7L309.5,323.6L310.0,318.1L313.0,316.7L313.6,313.2L315.9,310.6L319.5,311.3L321.2,313.3L322.3,311.1L325.4,311.2L331.0,316.3L339.5,319.9L339.9,321.1L337.2,325.3L343.1,326.5L345.3,326.1L347.8,323.9L348.3,321.5L349.6,321.0L351.0,322.6L351.0,324.8L346.8,327.4L339.9,333.9Z"},{"n":"Chile","i":"CL","d":"M309.3,396.2L309.4,402.4L314.0,402.5L310.7,404.5L302.8,402.9L296.4,399.9L292.6,396.8L302.5,400.2L304.8,397.0L307.4,395.9L309.3,396.2ZM306.7,298.8L308.1,300.7L308.4,302.7L309.9,303.9L309.0,306.6L311.6,313.5L313.6,313.2L313.9,313.9L313.0,316.7L310.0,318.1L309.5,323.6L310.3,324.7L306.5,329.1L305.5,331.6L305.8,334.3L304.1,337.1L305.3,341.9L306.1,342.4L306.1,345.0L304.5,347.7L304.5,350.0L302.4,351.8L303.3,357.1L301.6,358.1L300.2,363.4L300.7,366.8L299.6,367.4L300.2,370.6L301.5,371.6L300.6,372.8L302.2,374.4L300.9,374.9L301.2,376.6L298.8,382.6L299.1,384.0L298.2,385.8L296.1,387.0L296.3,389.9L297.3,390.9L299.1,390.8L299.1,392.8L300.2,394.5L309.5,395.3L307.1,395.3L303.2,396.9L302.8,399.5L301.6,399.6L291.8,395.2L290.9,393.4L291.7,391.8L290.3,389.9L290.0,385.2L291.2,382.5L294.1,380.4L289.9,379.6L292.5,377.1L293.5,372.5L296.6,373.5L298.0,367.7L296.1,367.0L295.3,370.5L293.5,370.1L295.3,361.0L296.6,359.1L295.6,353.2L296.8,353.1L301.6,340.1L300.9,335.9L301.7,333.6L301.4,330.2L303.0,326.8L305.3,309.4L304.5,301.0L306.7,298.8Z"},{"n":"Dem. Rep. Congo","i":"CD","d":"M581.5,262.5L581.7,266.5L585.4,273.2L579.8,273.7L579.0,275.5L579.6,276.7L578.8,282.8L581.5,284.3L582.3,283.8L582.5,286.8L580.4,286.8L578.2,284.1L576.1,283.7L575.5,282.2L573.8,283.1L571.5,282.7L570.6,281.5L567.5,281.3L567.4,280.4L561.5,280.8L561.7,277.5L560.8,276.5L560.4,270.3L557.0,270.3L557.2,269.3L555.8,269.3L553.9,269.9L552.8,272.2L548.5,272.4L545.4,266.3L534.2,266.9L533.8,266.1L535.1,263.9L536.8,263.6L537.8,262.5L539.3,262.5L540.5,263.8L544.5,259.8L544.4,257.5L545.6,254.8L549.0,251.2L551.5,238.3L554.1,236.0L558.1,238.0L562.2,238.8L563.4,236.9L564.7,237.2L567.8,235.8L569.8,236.3L571.3,235.4L576.0,235.5L577.7,237.8L579.0,238.1L582.5,237.2L585.6,240.3L585.5,243.5L586.6,243.9L583.0,248.3L582.2,253.7L580.6,257.9L581.5,262.5Z"},{"n":"Somalia","i":"SO","d":"M615.5,254.7L613.9,252.4L613.8,242.3L617.0,238.2L618.8,238.2L621.3,236.2L624.9,236.1L635.9,223.7L636.0,218.3L642.0,216.6L641.8,220.4L640.4,224.4L635.0,235.2L629.3,242.1L619.8,249.2L615.5,254.7Z"},{"n":"Kenya","i":"KE","d":"M608.9,263.0L604.9,260.2L604.7,258.6L594.2,252.6L594.1,249.7L597.3,244.7L594.5,238.2L598.1,234.7L599.5,235.2L599.5,236.7L600.4,237.6L602.4,237.6L605.9,240.0L609.9,240.5L610.7,239.3L613.2,238.2L614.4,239.1L616.3,239.1L613.8,242.3L613.9,252.4L615.5,254.7L611.8,257.1L610.0,262.1L608.9,263.0Z"},{"n":"Sudan","i":"SD","d":"M568.2,227.1L565.2,225.1L565.4,222.0L562.5,217.6L561.9,214.9L560.9,215.0L561.9,212.9L561.6,211.7L562.5,210.9L562.0,210.2L564.0,206.4L566.4,206.6L566.2,194.4L569.4,194.4L569.4,188.9L602.4,188.9L604.1,198.3L606.7,200.0L605.3,201.6L602.4,202.9L600.8,212.3L596.5,219.7L595.2,220.5L594.4,225.9L593.7,221.3L592.2,220.2L592.2,216.2L591.0,216.0L589.1,216.7L590.0,219.2L587.1,222.7L585.7,223.0L583.3,221.4L580.5,223.9L575.3,223.2L574.3,223.7L571.6,221.1L569.6,221.5L568.2,225.2L566.4,226.1L568.2,227.1Z"},{"n":"Chad","i":"TD","d":"M566.2,195.6L566.4,206.6L564.0,206.4L562.0,210.2L562.5,210.9L561.6,211.7L561.9,212.9L560.9,215.0L561.9,214.9L563.5,219.0L560.3,220.6L558.3,223.7L555.7,225.0L552.3,225.0L552.5,226.0L549.9,228.1L542.4,229.4L542.9,228.6L541.6,225.6L538.8,223.5L539.4,222.2L543.0,222.3L541.5,219.7L540.5,213.0L538.8,212.9L538.8,211.1L537.6,210.1L538.8,206.4L542.4,203.8L542.5,200.2L544.2,193.4L541.9,190.8L541.3,186.5L544.1,185.0L566.2,195.6Z"},{"n":"Haiti","i":"HT","d":"M300.8,195.2L301.0,196.8L300.2,198.3L300.8,199.9L294.7,199.9L293.2,199.0L293.4,198.2L298.1,198.8L299.1,198.1L297.8,196.9L297.8,195.9L296.1,195.4L296.7,194.7L300.8,195.2Z"},{"n":"Dominican Rep.","i":"DO","d":"M300.8,199.9L300.2,198.3L301.1,194.8L305.7,195.4L306.2,196.4L307.7,196.4L307.6,197.2L310.2,198.3L309.2,199.4L305.7,198.8L304.1,199.5L303.7,198.8L301.7,201.1L300.8,199.9Z"},{"n":"Russia","i":"RU","d":"M996.5,52.5L1000.0,51.3L1000.0,53.2L997.0,53.4L996.5,52.5ZM636.4,121.1L635.1,122.8L632.4,123.2L629.7,126.1L632.2,128.7L631.9,130.6L635.0,133.9L632.8,135.7L627.2,133.1L626.3,131.9L622.0,131.8L617.8,129.9L611.0,129.3L601.9,124.3L603.9,123.9L606.2,121.6L604.6,120.5L608.7,119.3L608.7,118.7L606.2,119.2L606.3,117.9L610.4,116.9L610.2,114.5L611.3,112.2L605.6,111.3L603.9,110.0L601.7,110.5L598.2,109.5L597.3,107.8L595.1,107.6L594.8,106.8L595.5,106.2L593.8,104.6L588.3,105.3L587.0,102.6L590.8,101.8L588.1,100.6L585.4,97.7L585.8,95.7L581.6,95.4L578.3,94.0L577.1,91.0L575.8,90.3L577.0,89.5L576.2,86.9L578.1,85.3L577.7,84.8L580.9,83.3L578.0,81.9L586.5,76.8L587.5,75.4L583.4,73.5L584.6,71.7L582.1,69.6L583.9,67.2L580.7,64.0L583.3,61.9L579.0,60.1L579.4,58.2L589.3,55.8L593.8,57.5L601.4,58.2L611.9,61.3L614.1,62.6L614.2,64.5L611.2,65.9L606.6,66.7L594.2,64.6L592.2,64.9L596.7,66.9L597.1,71.1L602.8,72.6L603.2,71.3L601.5,70.1L603.3,69.0L610.0,70.8L612.3,70.1L610.5,68.1L616.9,65.3L622.1,66.5L623.7,64.6L621.4,62.9L622.7,61.2L620.7,59.5L628.5,60.4L630.1,62.0L626.5,62.3L626.6,63.9L628.7,64.8L633.0,64.2L633.7,62.4L649.2,58.7L651.3,58.9L648.6,60.6L652.0,60.8L654.0,59.9L659.2,59.8L663.3,58.7L666.5,60.3L669.7,58.5L666.8,56.9L668.2,56.0L676.4,56.8L690.3,60.9L692.2,59.4L689.3,57.3L685.9,57.1L686.8,55.8L685.3,52.7L690.4,50.2L692.2,47.7L694.3,47.1L701.6,47.8L702.2,49.4L699.6,51.6L701.3,52.5L702.2,54.5L701.6,58.3L704.6,60.0L703.4,61.8L698.0,65.8L701.2,66.2L702.3,65.2L705.3,64.5L706.1,63.1L708.5,61.8L706.9,60.2L708.2,58.4L705.1,58.1L704.4,56.6L706.7,53.8L703.1,51.5L708.0,49.7L707.4,47.7L708.8,47.6L710.2,49.2L709.1,51.8L712.1,52.4L710.8,50.3L715.5,49.3L721.3,49.1L726.4,50.7L723.9,48.4L723.6,45.4L741.2,44.6L738.9,43.2L742.1,41.3L758.1,39.5L759.0,38.8L766.3,38.5L768.6,39.1L774.8,37.6L779.9,37.7L780.7,36.5L783.3,35.3L789.9,34.2L794.6,35.1L790.8,35.8L797.1,36.2L797.9,37.6L800.4,36.9L808.5,36.9L817.0,39.3L816.3,40.8L803.9,43.9L811.4,45.0L813.9,44.5L815.4,46.3L821.0,45.1L829.9,45.6L830.6,46.9L842.2,47.3L842.4,45.2L852.7,45.7L857.2,47.1L858.5,48.9L856.8,50.1L860.3,52.2L864.7,53.4L867.4,50.5L871.8,51.7L876.6,51.0L881.9,51.8L884.0,51.0L888.5,51.4L886.5,48.8L890.2,47.6L915.3,49.4L917.6,51.1L924.9,53.2L941.7,53.1L944.0,54.3L943.6,56.3L947.1,57.1L950.8,56.5L966.2,56.7L971.0,59.2L974.5,58.3L972.2,56.5L973.5,55.3L988.1,55.9L1000.0,58.4L1000.0,69.5L996.4,70.7L992.8,70.5L998.3,75.0L998.6,76.2L997.9,76.9L992.7,76.3L982.4,78.7L974.2,82.4L973.1,83.7L969.2,81.7L961.9,83.9L960.7,82.9L958.0,84.1L954.3,83.7L953.4,85.5L950.0,88.2L950.1,89.3L953.3,90.0L952.9,94.0L950.4,94.1L949.2,96.4L950.3,97.6L945.5,99.0L944.5,102.2L940.4,102.9L939.5,105.7L935.5,108.3L931.8,96.2L933.1,92.3L935.4,90.7L935.6,89.4L939.9,88.7L949.6,82.4L954.6,80.2L956.9,76.2L953.5,76.5L951.8,78.8L944.8,81.8L942.5,78.4L935.3,79.3L928.4,84.0L930.7,85.7L920.2,86.7L920.4,84.7L916.1,84.3L912.6,85.7L904.1,85.2L895.0,86.0L875.4,98.0L879.7,98.3L881.1,100.1L883.8,100.7L885.6,99.3L888.6,99.5L892.6,102.5L892.7,104.9L890.5,107.7L889.1,115.4L884.9,119.4L883.9,121.4L874.6,129.4L870.9,131.1L869.2,131.1L867.4,129.8L863.7,131.8L863.3,132.7L862.9,130.8L864.3,130.8L864.7,127.5L864.0,125.1L866.3,124.1L869.7,124.6L875.1,115.3L868.1,117.3L863.9,117.2L862.7,114.6L859.4,112.7L854.6,111.8L849.9,103.4L843.3,101.5L836.1,102.1L833.8,103.5L835.3,104.1L835.4,105.7L833.8,106.5L831.3,109.5L831.4,110.7L827.4,112.5L824.1,111.4L820.8,111.7L817.7,110.4L813.6,112.4L807.4,113.5L801.3,113.1L796.9,110.3L788.0,110.9L784.0,109.7L783.5,107.6L774.6,105.4L771.7,108.3L772.9,109.9L770.2,111.9L763.4,111.1L761.5,109.8L756.2,108.9L746.7,112.6L742.7,113.3L741.2,111.6L737.6,112.0L731.6,108.1L727.6,108.9L723.8,107.3L722.3,108.7L716.1,101.7L712.6,99.5L713.6,98.6L706.6,101.3L704.0,101.4L704.2,99.9L700.6,99.0L697.7,99.6L696.8,96.8L691.9,96.2L681.1,99.0L670.7,100.0L669.4,100.9L671.4,102.8L668.7,103.6L669.2,104.3L666.6,105.7L671.1,107.6L670.4,108.9L666.5,108.8L665.7,109.6L662.1,108.2L657.7,108.2L654.8,109.4L645.4,106.3L641.0,106.4L635.3,109.4L634.9,111.5L632.1,109.8L629.9,112.9L630.7,113.5L629.1,115.6L631.4,117.5L633.5,117.4L635.3,119.2L635.0,120.7L636.4,121.1ZM760.5,24.9L766.5,24.3L778.3,28.4L777.6,30.9L771.5,31.2L759.2,29.4L757.1,27.4L753.3,26.8L760.5,24.9ZM785.7,29.8L792.7,31.4L791.9,32.5L776.2,33.6L781.3,29.9L785.7,29.8ZM885.6,38.5L893.0,38.6L903.0,40.1L900.8,42.2L886.0,42.7L880.5,40.9L882.0,39.0L885.6,38.5ZM911.7,40.7L918.7,41.4L915.5,42.5L905.9,41.2L906.6,40.3L911.7,40.7ZM888.5,46.2L894.6,44.8L898.6,45.9L898.9,46.6L888.5,46.2ZM624.6,26.1L634.2,25.6L634.8,26.3L639.0,25.2L643.1,25.8L632.2,27.7L629.2,27.1L630.8,26.2L624.6,26.1ZM563.1,99.1L554.6,98.8L555.2,97.6L559.1,96.7L563.2,97.6L563.1,99.1ZM648.6,45.1L655.3,42.7L654.5,41.4L669.9,38.2L689.3,36.3L691.3,37.4L671.1,40.9L662.4,43.6L653.9,49.0L654.5,51.3L659.8,53.6L649.1,53.4L648.4,52.2L643.3,51.5L642.9,50.0L645.8,49.4L645.7,47.8L651.2,45.5L648.6,45.1ZM897.0,100.8L897.9,106.2L901.8,114.0L897.7,113.0L896.0,117.1L898.7,119.9L898.6,121.8L896.5,120.2L894.7,122.3L894.2,114.3L894.9,108.5L893.3,105.7L893.6,101.9L896.1,100.7L895.0,99.4L896.3,99.0L897.0,100.8ZM14.1,63.3L13.8,65.0L15.7,65.7L15.1,63.7L22.6,64.1L28.1,66.7L25.3,67.9L20.7,68.2L20.7,70.9L19.6,71.5L11.2,69.7L10.5,68.5L4.6,68.4L3.0,67.4L3.6,66.4L0.3,67.0L1.6,68.3L0.0,69.5L0.0,58.4L14.1,63.3ZM3.6,53.1L0.0,53.2L0.0,51.3L6.7,52.0L3.6,53.1ZM592.9,122.3L593.6,121.6L596.5,122.3L598.6,123.9L601.5,123.7L600.9,124.7L594.1,126.8L592.6,126.2L593.2,124.9L590.2,124.1L592.9,122.3Z"},{"n":"Bahamas","i":"BS","d":"M280.6,175.6L283.8,175.4L283.8,176.2L280.8,176.6L280.6,175.6ZM283.9,174.9L286.1,176.1L285.6,178.1L283.9,174.9ZM282.8,180.0L283.6,180.1L284.6,184.0L283.9,184.1L282.2,181.7L282.8,180.0Z"},{"n":"Falkland Is.","i":"FK","d":"M330.0,394.0L333.3,392.4L335.7,393.1L337.4,391.9L339.6,393.2L338.8,394.2L335.0,395.0L333.8,394.0L331.4,395.3L330.0,394.0Z"},{"n":"Norway","i":"NO","d":"M542.1,28.7L543.1,27.7L547.2,27.6L559.8,30.7L552.9,31.8L551.3,33.8L548.9,34.3L547.6,36.6L544.2,36.7L538.2,35.1L540.7,34.1L536.6,33.3L531.2,30.9L529.0,28.7L536.6,27.7L538.1,28.7L542.1,28.7ZM586.4,56.8L579.4,58.2L580.6,56.2L577.0,55.1L572.7,56.0L571.4,58.1L568.7,59.3L562.1,58.8L559.0,57.3L555.6,58.2L555.2,60.0L550.0,59.5L549.2,61.1L546.6,61.1L537.7,70.0L538.7,71.0L537.7,72.1L534.9,72.0L533.1,74.6L533.3,78.3L535.1,79.7L534.2,83.0L530.6,86.5L528.8,84.8L523.3,88.0L519.6,88.7L515.7,87.3L513.9,77.9L516.4,76.1L523.8,73.7L529.2,70.9L541.0,61.6L553.3,56.1L559.4,54.8L564.0,55.0L568.2,52.7L578.2,52.3L586.9,54.3L583.3,55.0L586.4,56.8ZM576.1,27.6L572.0,29.1L564.0,29.4L555.8,29.0L555.3,28.2L551.3,28.2L548.2,26.9L556.8,26.1L560.9,26.8L563.7,26.0L576.1,27.6ZM568.7,33.7L562.5,34.9L557.6,34.2L559.5,33.5L557.8,32.6L563.6,32.1L564.7,33.1L568.7,33.7Z"},{"n":"Greenland","i":"GL","d":"M370.1,20.5L379.4,18.8L389.2,18.9L392.7,17.9L424.7,18.0L442.1,20.2L437.0,21.3L411.4,21.7L431.0,22.8L436.4,22.0L438.7,23.0L435.6,24.6L456.2,22.5L464.5,23.0L466.1,24.2L453.2,26.8L444.3,27.3L450.7,27.4L445.3,31.2L445.4,34.3L448.7,36.2L439.8,37.1L444.9,38.6L445.6,41.0L442.6,41.2L446.2,43.6L440.0,43.8L443.2,45.0L442.3,45.9L434.5,46.4L438.0,48.3L438.1,49.5L432.6,48.3L431.1,49.1L434.9,49.8L438.5,51.5L439.6,53.7L434.6,54.2L429.0,51.6L430.0,53.5L426.8,54.9L437.9,55.2L422.9,59.8L411.7,60.8L408.9,61.8L405.0,64.8L399.0,66.7L389.4,68.2L387.0,69.9L387.0,71.8L385.6,73.7L381.1,75.9L382.2,78.1L379.5,83.1L375.6,83.2L371.5,81.0L365.9,80.9L363.2,79.4L361.4,76.7L356.6,73.3L355.2,71.4L354.8,69.0L350.9,66.4L351.9,64.3L350.1,63.4L352.8,60.1L357.0,59.1L358.7,55.8L351.5,57.5L348.1,56.6L347.9,54.8L349.0,53.3L357.2,54.0L350.0,51.3L344.9,51.0L348.0,48.4L340.8,42.5L337.2,41.4L337.3,40.2L329.8,38.6L309.7,38.7L301.7,36.1L314.5,35.1L296.4,33.2L296.8,32.1L317.5,29.5L318.5,28.4L311.0,27.5L313.5,26.3L327.1,24.1L326.0,22.9L341.1,21.7L349.6,21.7L352.7,22.5L360.0,21.0L376.3,23.2L369.7,21.7L370.1,20.5Z"},{"n":"Fr. S. Antarctic Lands","i":"TF","d":"M691.5,385.1L696.0,386.8L695.2,388.1L691.0,388.3L691.5,385.1Z"},{"n":"Timor-Leste","i":"TL","d":"M847.1,274.7L849.9,273.4L853.7,273.3L847.5,276.1L847.1,274.7Z"},{"n":"South Africa","i":"ZA","d":"M545.4,329.4L546.7,328.0L548.3,330.0L551.3,330.7L555.3,329.1L555.3,318.8L557.7,321.9L558.0,324.5L560.0,324.2L564.8,320.2L567.3,321.3L571.3,320.8L572.1,318.6L573.6,318.4L575.3,315.5L581.8,311.4L586.6,311.8L588.7,317.7L588.4,321.8L586.2,321.5L585.2,324.3L586.9,325.8L588.5,325.5L589.1,324.3L591.2,324.3L589.5,329.9L578.4,341.0L572.0,343.5L571.6,344.3L562.7,344.1L555.8,346.7L551.0,344.8L549.8,340.6L550.7,340.1L550.6,337.9L545.4,329.4Z"},{"n":"Lesotho","i":"LS","d":"M580.5,330.4L581.5,331.3L580.1,333.5L578.1,334.8L577.1,335.1L575.0,333.0L578.0,330.1L579.3,329.6L580.5,330.4Z"},{"n":"Mexico","i":"MX","d":"M174.6,159.6L181.3,159.1L181.1,159.7L191.6,163.0L199.3,162.9L199.3,161.8L204.1,161.8L208.2,164.9L209.8,167.9L211.3,168.7L213.6,169.5L215.3,167.3L217.6,167.3L219.6,168.4L223.6,173.5L224.9,176.8L230.2,178.1L228.6,182.6L228.1,187.7L230.0,192.7L233.6,197.7L236.6,198.4L237.7,199.6L246.1,197.6L247.9,196.4L249.2,191.7L254.0,190.3L258.2,190.2L258.9,190.7L258.8,192.1L256.6,195.4L257.1,195.9L256.0,199.3L254.2,198.6L253.2,200.3L247.2,200.5L247.2,202.1L246.0,202.1L248.8,204.4L248.7,205.4L245.1,205.4L243.8,207.6L243.8,209.6L239.2,205.7L237.0,205.0L231.8,206.5L219.9,202.3L216.9,200.2L212.5,199.2L207.0,194.6L206.3,193.2L207.2,193.0L207.6,190.5L205.5,186.7L198.9,180.1L196.5,178.9L196.4,176.5L193.4,174.5L192.7,172.6L191.2,172.4L188.3,169.6L185.7,163.4L181.2,161.7L180.7,162.8L181.5,166.2L190.0,175.9L192.6,182.5L194.0,182.6L196.1,185.1L194.8,186.6L191.8,183.3L188.4,181.3L188.1,177.7L182.0,174.6L180.4,173.0L182.8,171.9L182.9,170.6L179.1,167.9L174.6,159.6Z"},{"n":"Uruguay","i":"UY","d":"M339.9,333.9L341.7,333.6L350.6,339.0L352.2,340.9L351.0,342.2L351.7,343.8L350.5,345.5L347.4,347.1L343.8,346.8L341.3,345.6L339.4,345.7L337.7,344.2L339.9,333.9Z"},{"n":"Brazil","i":"BR","d":"M351.7,343.8L351.0,342.2L352.2,340.9L350.6,339.0L341.7,333.6L339.9,333.9L346.8,327.4L351.0,324.8L351.0,322.6L349.6,321.0L348.3,321.5L349.2,316.7L346.1,316.5L345.0,312.1L339.1,311.4L339.2,307.6L338.4,306.0L339.3,305.5L339.0,303.9L340.3,300.5L339.6,298.8L338.1,298.0L338.2,295.3L332.9,295.2L331.8,291.9L332.6,291.9L331.9,288.3L328.6,287.5L324.5,285.1L321.3,284.6L318.3,282.1L318.5,277.1L314.9,277.6L310.4,280.6L304.0,280.6L304.2,276.4L301.9,278.0L299.5,277.9L298.4,276.4L296.6,276.3L297.2,275.1L294.5,270.9L295.2,269.2L296.9,268.4L296.6,266.9L297.5,264.7L303.3,261.8L305.9,261.9L307.2,253.1L305.5,250.5L305.5,248.5L307.6,248.3L307.7,247.3L306.1,247.0L306.1,245.2L311.5,245.3L312.4,244.3L313.7,246.9L314.2,246.5L315.8,248.0L317.9,247.8L324.0,243.9L323.8,243.3L321.5,243.1L321.2,239.5L320.0,238.7L324.7,239.5L330.6,237.4L331.7,236.3L331.3,235.6L332.7,235.4L333.4,236.1L333.0,237.3L334.6,239.0L333.4,242.3L334.3,245.0L337.4,246.5L340.7,244.6L344.5,245.0L344.5,243.0L347.0,243.0L349.8,244.2L350.6,243.4L351.6,244.3L352.9,244.1L356.5,238.5L357.5,238.3L359.7,244.7L361.2,245.2L361.3,247.1L359.2,249.4L360.0,250.2L364.9,250.7L365.0,253.4L367.2,251.6L375.3,254.3L376.6,255.9L376.2,257.5L379.4,256.6L384.8,258.1L388.9,258.0L393.1,260.3L396.6,263.4L401.1,264.3L402.1,265.2L403.5,270.4L402.4,275.0L392.6,286.3L391.8,288.3L392.0,293.5L390.9,299.6L390.0,300.7L389.6,304.4L386.7,308.1L386.3,310.9L384.0,312.1L383.4,313.8L376.0,314.9L367.6,319.1L365.3,321.9L365.3,325.5L364.2,329.7L362.3,331.2L359.2,336.1L354.8,339.6L353.6,342.2L351.7,343.8Z"},{"n":"Bolivia","i":"BO","d":"M306.9,280.4L310.4,280.6L314.9,277.6L318.5,277.1L318.3,282.1L321.3,284.6L324.5,285.1L328.6,287.5L331.9,288.3L332.6,291.9L331.8,291.9L332.9,295.2L338.2,295.3L338.1,298.0L339.6,298.8L340.3,300.5L339.0,303.9L339.3,305.5L338.4,306.0L338.4,305.2L335.8,303.8L328.4,304.5L327.0,307.0L325.9,311.8L322.3,311.1L321.2,313.3L319.5,311.3L315.9,310.6L313.6,313.2L311.6,313.5L309.0,306.6L309.9,303.9L308.4,302.7L308.1,300.7L306.7,298.8L308.4,295.8L307.3,293.5L307.9,292.6L307.4,291.5L308.5,290.1L309.3,284.9L306.9,280.4Z"},{"n":"Peru","i":"PE","d":"M305.9,261.9L303.3,261.8L297.5,264.7L296.6,266.9L296.9,268.4L295.2,269.2L294.5,270.9L297.2,275.1L296.6,276.3L298.4,276.4L299.5,277.9L301.9,278.0L304.2,276.4L304.0,280.6L306.9,280.4L309.3,284.9L308.5,290.1L307.4,291.5L307.9,292.6L307.3,293.5L308.4,295.8L305.9,300.3L304.5,301.0L301.7,299.4L301.5,298.2L288.9,290.7L287.7,288.4L288.2,287.6L280.5,273.3L278.4,270.0L274.3,267.0L275.2,265.8L273.9,263.2L274.7,261.2L276.9,259.5L277.3,260.6L276.5,262.3L278.8,262.4L280.0,263.8L281.6,262.6L283.8,258.3L287.1,257.2L290.2,254.3L291.0,252.5L290.6,250.4L291.4,250.2L295.4,253.5L297.0,256.4L303.3,256.3L305.4,257.6L303.6,260.4L305.9,261.9Z"},{"n":"Colombia","i":"CO","d":"M314.2,246.5L313.7,246.9L312.4,244.3L311.5,245.3L306.1,245.2L306.1,247.0L307.7,247.3L307.6,248.3L305.5,248.5L305.5,250.5L307.2,253.1L305.9,261.9L303.6,260.4L305.4,257.6L303.3,256.3L297.0,256.4L295.4,253.5L291.4,250.2L288.1,248.8L284.9,248.9L284.3,247.7L281.0,246.2L280.6,245.3L281.6,245.1L282.1,242.7L283.5,242.5L285.8,239.3L284.7,238.6L285.3,237.0L284.6,234.5L285.2,233.8L283.7,229.9L284.0,228.6L284.9,228.8L285.4,228.0L284.8,226.3L286.6,226.0L289.8,223.8L290.3,220.5L291.9,219.2L296.1,218.8L300.7,215.5L301.7,215.6L302.4,216.4L301.9,217.3L300.1,217.8L298.3,219.9L296.4,224.6L297.8,224.8L298.8,226.7L298.8,229.4L300.1,230.6L305.3,230.7L307.3,233.1L312.9,233.1L311.6,237.5L313.0,240.8L311.6,242.2L313.4,243.7L314.2,246.5Z"},{"n":"Panama","i":"PA","d":"M285.1,225.9L285.4,228.0L284.9,228.8L284.0,228.6L283.7,229.9L282.1,227.6L282.8,226.9L280.2,225.0L276.7,226.9L276.4,227.5L277.8,229.0L275.3,229.9L274.8,228.3L274.5,228.8L273.0,227.5L269.5,227.2L270.2,225.2L269.6,223.7L270.7,223.4L271.6,225.0L273.8,225.6L279.0,223.3L280.5,223.5L283.2,224.3L285.1,225.9Z"},{"n":"Costa Rica","i":"CR","d":"M270.7,223.4L269.6,223.7L270.2,225.2L269.5,227.2L268.0,226.5L267.7,224.9L264.0,222.0L263.6,223.5L262.1,222.4L262.1,220.1L261.3,219.7L262.3,218.8L267.0,220.2L267.6,219.6L270.7,223.4Z"},{"n":"Nicaragua","i":"NI","d":"M267.6,219.6L267.0,220.2L264.8,219.2L261.9,219.2L256.5,214.1L259.1,213.2L259.0,211.8L260.8,211.0L261.7,211.6L264.1,208.9L265.4,209.4L269.0,208.3L267.1,218.4L267.6,219.6Z"},{"n":"Honduras","i":"HN","d":"M269.0,208.3L265.4,209.4L264.1,208.9L261.7,211.6L260.8,211.0L259.0,211.8L259.1,213.2L257.5,213.9L256.1,212.8L255.9,211.4L254.2,211.5L251.8,209.9L252.3,208.1L255.8,205.9L263.9,205.6L269.0,208.3Z"},{"n":"El Salvador","i":"SV","d":"M251.8,209.9L254.2,211.5L256.3,211.7L255.8,213.5L249.7,211.8L251.8,209.9Z"},{"n":"Guatemala","i":"GT","d":"M243.8,209.6L243.8,207.6L245.1,205.4L248.7,205.4L248.8,204.4L246.0,202.1L247.2,202.1L247.2,200.5L252.4,200.5L252.1,205.9L254.9,206.3L252.3,208.1L251.8,209.9L249.7,211.8L246.6,211.3L243.8,209.6Z"},{"n":"Belize","i":"BZ","d":"M252.4,200.5L254.2,198.6L255.3,199.0L254.6,204.1L253.0,205.9L252.1,205.9L252.4,200.5Z"},{"n":"Venezuela","i":"VE","d":"M331.3,235.6L331.7,236.3L330.6,237.4L324.7,239.5L320.0,238.7L321.2,239.5L321.5,243.1L323.8,243.3L324.0,243.9L322.0,244.7L321.7,245.9L317.9,247.8L315.8,248.0L314.2,246.5L313.4,243.7L311.6,242.2L313.0,240.8L311.6,237.5L312.9,233.1L307.3,233.1L305.3,230.7L300.1,230.6L298.8,229.4L298.8,226.7L297.8,224.8L296.4,224.6L297.5,221.0L300.1,217.8L301.9,217.3L300.1,218.3L301.1,219.5L301.0,221.0L299.8,222.6L300.8,224.8L302.0,224.6L302.7,222.6L301.8,221.6L301.7,219.5L305.1,218.4L304.7,217.1L305.7,216.2L306.7,218.2L308.7,218.2L310.6,220.7L316.0,220.4L317.6,221.7L319.7,222.0L321.3,220.4L328.1,220.2L325.7,221.1L326.7,222.4L328.9,222.6L331.0,223.9L331.5,226.2L334.0,226.8L331.8,228.4L331.6,229.4L332.5,230.4L330.1,231.4L330.2,232.7L329.4,233.4L331.3,235.6Z"},{"n":"Guyana","i":"GY","d":"M342.9,244.7L340.7,244.6L337.4,246.5L334.3,245.0L333.4,242.3L334.6,239.0L333.0,237.3L333.4,236.1L332.7,235.4L331.3,235.6L329.4,233.4L330.2,232.7L330.1,231.4L332.5,230.4L331.6,229.4L331.8,228.4L334.0,226.8L337.5,229.6L337.6,231.0L338.7,231.1L341.3,233.4L340.8,235.9L339.1,236.6L338.8,238.7L340.0,240.7L340.9,240.7L342.9,244.7Z"},{"n":"Suriname","i":"SR","d":"M348.5,243.6L344.5,243.0L344.5,245.0L342.9,244.7L340.9,240.7L340.0,240.7L338.8,238.7L339.1,236.6L340.8,235.9L341.3,233.4L350.1,234.0L348.7,236.4L350.0,239.9L348.5,243.6Z"},{"n":"France","i":"FR","d":"M356.5,238.5L352.9,244.1L348.5,243.6L350.0,239.9L348.7,236.4L350.1,234.0L353.1,235.0L356.5,238.5ZM517.2,112.6L522.5,113.8L520.7,117.7L518.7,117.9L518.8,118.6L516.8,120.2L516.7,121.5L518.1,121.0L519.0,122.2L519.7,124.1L518.7,124.9L519.5,127.1L521.0,127.4L520.7,128.6L518.1,130.2L512.7,129.4L508.6,130.3L508.3,132.0L505.1,132.4L501.9,131.1L500.9,131.7L495.8,130.5L494.7,129.4L496.2,127.7L496.7,122.2L491.8,117.9L487.5,116.8L487.2,114.8L490.8,114.2L495.5,114.9L494.6,111.7L497.3,112.9L503.7,110.8L504.6,108.5L507.0,107.9L507.4,108.9L508.7,108.9L511.9,111.4L513.3,111.2L517.2,112.6ZM524.3,131.6L526.1,130.5L526.6,132.9L525.6,135.1L524.4,134.5L523.7,132.6L524.3,131.6Z"},{"n":"Ecuador","i":"EC","d":"M290.6,250.4L291.0,252.5L290.2,254.3L287.1,257.2L283.8,258.3L281.6,262.6L280.0,263.8L278.8,262.4L276.5,262.3L277.3,260.6L276.9,259.5L278.4,257.4L277.8,256.2L276.8,257.5L275.1,256.2L275.7,255.5L275.2,252.9L276.2,252.5L277.5,247.9L281.0,246.2L284.3,247.7L284.9,248.9L288.1,248.8L290.6,250.4Z"},{"n":"Puerto Rico","i":"PR","d":"M315.9,198.6L317.8,199.4L317.1,200.1L313.4,200.1L313.6,198.6L315.9,198.6Z"},{"n":"Jamaica","i":"JM","d":"M284.5,198.6L286.4,198.9L288.3,200.3L285.5,200.8L282.4,199.4L282.7,198.7L284.5,198.6Z"},{"n":"Cuba","i":"CU","d":"M271.5,185.6L276.1,185.8L279.8,187.8L282.4,187.5L287.4,191.1L290.0,191.6L289.8,192.4L291.9,192.5L293.9,193.7L291.8,194.7L284.0,194.8L285.9,193.3L283.0,192.4L281.3,190.0L272.7,188.4L271.8,187.8L272.8,187.1L270.1,187.0L266.5,189.1L264.0,189.2L266.0,187.3L271.5,185.6Z"},{"n":"Zimbabwe","i":"ZW","d":"M586.6,311.8L581.8,311.4L577.8,309.7L577.0,306.9L572.7,303.6L570.2,299.3L575.1,299.8L580.4,294.6L584.1,293.1L584.3,294.1L586.6,294.1L591.2,296.4L590.7,306.4L589.6,308.7L586.6,311.8Z"},{"n":"Botswana","i":"BW","d":"M581.8,311.4L575.3,315.5L573.6,318.4L572.1,318.6L571.3,320.8L567.3,321.3L564.8,320.2L560.0,324.2L558.0,324.5L557.7,321.9L555.3,318.8L555.3,310.7L558.0,310.6L558.1,300.7L564.4,299.6L565.5,300.8L567.3,299.7L570.2,299.3L572.7,303.6L577.0,306.9L577.8,309.7L581.8,311.4Z"},{"n":"Namibia","i":"NA","d":"M555.3,318.8L555.3,329.1L551.3,330.7L548.3,330.0L546.7,328.0L545.4,329.4L542.3,325.3L540.0,316.3L539.6,311.4L532.8,300.2L532.6,298.1L537.4,297.1L539.1,298.4L550.7,298.1L552.7,299.4L559.4,299.8L566.8,298.0L569.7,298.8L565.5,300.8L564.4,299.6L558.1,300.7L558.0,310.6L555.3,310.7L555.3,318.8Z"},{"n":"Senegal","i":"SN","d":"M453.6,212.2L451.0,209.1L452.3,208.6L455.2,204.3L459.5,203.9L462.7,205.4L466.2,209.4L468.0,215.4L456.8,214.9L453.7,215.6L453.2,213.5L461.5,212.5L461.0,211.7L460.1,212.2L458.1,211.5L453.6,212.2Z"},{"n":"Mali","i":"ML","d":"M468.0,215.4L466.2,209.4L467.6,207.3L470.4,208.0L473.5,207.0L484.6,206.9L485.2,205.0L482.1,180.7L486.3,180.6L505.1,192.7L505.7,194.0L508.7,195.3L508.8,197.1L511.9,196.8L511.9,203.2L510.3,205.0L510.1,206.8L503.8,207.4L502.8,208.4L497.0,208.4L494.4,209.6L491.4,212.4L490.2,213.0L488.9,212.6L485.5,217.5L485.0,221.2L483.2,222.0L482.8,220.8L481.0,221.8L477.7,221.6L476.8,220.8L477.0,220.0L476.1,220.0L476.7,218.4L474.6,215.8L471.8,217.1L469.3,216.1L468.2,216.5L468.0,215.4Z"},{"n":"Mauritania","i":"MR","d":"M452.6,191.7L453.2,190.7L464.1,190.8L463.6,186.7L464.2,185.3L466.8,185.1L466.8,178.0L475.9,178.1L475.9,173.9L486.3,180.6L482.1,180.7L485.2,205.0L484.6,206.9L473.5,207.0L470.4,208.0L467.6,207.3L466.2,209.4L462.7,205.4L459.5,203.9L455.2,204.3L454.3,205.2L454.0,203.7L455.1,199.7L454.8,194.2L452.6,191.7Z"},{"n":"Benin","i":"BJ","d":"M507.5,232.6L505.2,232.9L504.5,231.0L504.6,224.6L504.0,222.7L502.1,220.9L504.0,217.9L505.4,217.7L506.9,216.0L510.0,217.6L510.5,220.2L510.3,222.0L508.1,224.6L507.6,226.4L507.5,232.6Z"},{"n":"Niger","i":"NE","d":"M541.3,186.5L541.9,190.8L544.2,193.4L542.5,200.2L542.4,203.8L538.8,206.4L537.6,210.1L538.8,211.1L538.8,212.9L540.5,213.0L539.4,215.3L537.0,212.3L534.2,213.8L530.5,212.8L525.0,214.4L521.7,212.9L518.9,213.6L515.1,211.5L511.4,212.4L510.0,217.6L507.9,216.0L506.0,216.8L506.0,214.9L502.8,214.3L502.8,213.0L500.8,209.9L501.0,208.5L502.8,208.4L503.8,207.4L510.1,206.8L510.3,205.0L511.9,203.2L511.9,196.8L515.8,195.6L533.3,184.8L537.7,186.0L539.3,187.5L541.3,186.5Z"},{"n":"Nigeria","i":"NG","d":"M507.5,232.6L507.6,226.4L508.1,224.6L510.3,222.0L510.2,215.1L512.1,211.8L515.1,211.5L518.9,213.6L521.7,212.9L525.0,214.4L530.5,212.8L534.2,213.8L537.0,212.3L538.9,215.4L540.5,216.4L540.0,217.9L537.7,220.0L532.6,230.6L530.7,231.5L528.1,230.4L526.5,232.1L525.6,232.1L523.6,236.7L516.4,238.2L512.0,232.6L507.5,232.6Z"},{"n":"Cameroon","i":"CM","d":"M540.3,214.3L541.4,216.1L541.5,219.7L543.0,222.3L539.4,222.2L538.8,223.5L541.6,225.6L542.9,228.6L540.4,232.7L540.2,236.9L544.1,241.6L544.3,245.2L539.8,243.8L526.8,243.7L527.2,241.5L523.6,237.5L524.3,234.8L525.6,232.1L526.5,232.1L528.1,230.4L530.7,231.5L532.6,230.6L537.7,220.0L540.0,217.9L540.5,216.4L539.4,215.3L539.5,214.4L540.3,214.3Z"},{"n":"Togo","i":"TG","d":"M502.5,219.5L502.1,220.9L504.0,222.7L504.6,224.6L504.5,231.0L505.2,232.9L502.9,233.5L501.6,230.8L502.0,226.9L501.0,221.7L499.9,220.3L500.1,219.4L502.5,219.5Z"},{"n":"Ghana","i":"GH","d":"M500.1,219.4L502.0,226.9L501.6,230.8L502.9,233.5L494.5,236.9L492.1,236.1L491.0,232.6L492.9,227.2L491.8,219.5L500.1,219.4Z"},{"n":"C\u00f4te d'Ivoire","i":"CI","d":"M477.7,221.6L481.0,221.8L482.8,220.8L483.2,222.0L485.0,221.2L488.0,223.3L490.2,222.5L492.1,223.2L492.9,227.2L491.0,232.6L492.1,236.1L487.1,235.6L478.6,237.9L479.0,234.1L476.1,232.0L476.9,226.9L478.2,226.2L476.9,222.8L477.7,221.6Z"},{"n":"Guinea","i":"GN","d":"M461.9,215.0L468.0,215.4L468.2,216.5L469.3,216.1L471.8,217.1L474.1,215.7L475.3,216.4L476.7,218.4L476.1,220.0L477.0,220.0L476.8,220.8L477.7,221.6L476.9,222.8L478.2,226.2L476.9,226.9L477.0,228.6L474.4,229.7L472.9,226.3L470.8,226.8L470.5,224.3L469.1,222.1L465.5,222.7L463.2,225.3L458.0,219.3L459.2,218.0L461.8,217.2L461.9,215.0Z"},{"n":"Guinea-Bissau","i":"GW","d":"M453.7,215.6L461.9,215.0L461.8,217.2L459.2,218.0L458.0,219.3L455.3,218.0L453.7,215.6Z"},{"n":"Liberia","i":"LR","d":"M476.6,228.6L476.1,232.0L479.0,234.1L478.6,237.9L475.0,236.6L468.2,231.2L471.6,226.6L472.9,226.3L474.4,229.7L476.6,228.6Z"},{"n":"Sierra Leone","i":"SL","d":"M463.2,225.3L465.5,222.7L469.1,222.1L470.5,224.3L470.8,226.8L471.6,226.6L468.2,231.2L464.0,228.3L463.2,225.3Z"},{"n":"Burkina Faso","i":"BF","d":"M485.0,221.2L485.5,217.5L487.7,215.2L488.1,213.3L491.4,212.4L494.4,209.6L497.0,208.4L501.0,208.5L500.8,209.9L502.8,213.0L502.8,214.3L506.0,214.9L505.4,217.7L504.0,217.9L502.5,219.5L491.8,219.5L492.1,223.2L490.2,222.5L488.0,223.3L485.0,221.2Z"},{"n":"Central African Rep.","i":"CF","d":"M576.0,235.5L571.3,235.4L568.9,236.4L567.8,235.8L564.7,237.2L563.4,236.9L562.2,238.8L558.1,238.0L554.1,236.0L551.5,238.3L551.3,240.3L547.6,239.6L544.5,243.7L544.1,241.6L540.2,236.9L540.4,232.7L542.4,229.4L549.9,228.1L552.5,226.0L552.3,225.0L555.7,225.0L558.3,223.7L560.3,220.6L563.5,219.0L565.4,222.0L565.2,225.1L569.8,228.3L569.8,229.2L572.8,231.8L573.5,233.5L576.0,235.5Z"},{"n":"Congo","i":"CG","d":"M551.3,240.3L549.7,245.2L548.7,252.1L545.6,254.8L544.4,257.5L544.5,259.8L540.5,263.8L539.3,262.5L537.8,262.5L536.8,263.6L535.1,262.3L533.1,264.0L530.8,261.1L532.9,259.5L531.9,257.7L534.7,256.6L534.9,255.4L536.4,256.7L538.9,256.9L540.1,253.7L539.8,251.5L538.5,249.9L539.7,246.7L536.9,246.3L536.3,243.7L539.8,243.8L544.3,245.2L545.9,241.1L547.6,239.6L551.3,240.3Z"},{"n":"Gabon","i":"GA","d":"M531.3,243.7L536.3,243.7L536.9,246.3L539.7,246.7L538.5,249.9L539.8,251.5L540.1,253.7L538.9,256.9L536.4,256.7L534.9,255.4L534.7,256.6L531.9,257.7L532.9,259.5L530.8,261.1L524.4,253.1L526.4,247.2L531.3,247.1L531.3,243.7Z"},{"n":"Eq. Guinea","i":"GQ","d":"M526.8,243.7L531.3,243.7L531.3,247.1L525.8,246.8L526.8,243.7Z"},{"n":"Zambia","i":"ZM","d":"M585.4,273.2L591.0,275.6L592.3,276.9L593.0,279.2L592.0,282.2L592.5,284.5L590.8,288.1L592.3,288.8L583.8,291.1L584.1,293.1L580.4,294.6L575.1,299.8L570.2,299.3L566.8,298.0L564.5,298.7L560.8,294.7L560.9,285.8L566.7,285.9L566.4,280.4L567.4,280.4L567.5,281.3L570.6,281.5L571.5,282.7L573.8,283.1L575.5,282.2L576.1,283.7L578.2,284.1L580.4,286.8L582.5,286.8L582.3,283.8L581.5,284.3L578.8,282.8L579.6,276.7L579.0,275.5L580.6,273.4L585.4,273.2Z"},{"n":"Malawi","i":"MW","d":"M591.0,275.6L593.7,276.2L595.2,278.2L596.0,287.7L598.0,288.6L599.1,290.6L599.4,294.2L598.2,294.7L597.3,296.7L595.5,295.0L595.7,290.6L590.8,288.1L592.5,284.5L592.0,282.2L593.0,279.2L592.3,276.9L591.0,275.6Z"},{"n":"Mozambique","i":"MZ","d":"M596.0,282.0L601.4,282.6L604.1,282.1L609.8,280.3L612.0,278.7L613.3,290.8L611.4,294.7L609.6,296.4L603.9,298.9L596.6,305.0L596.4,306.9L598.8,311.4L598.5,317.0L591.7,320.4L590.5,321.5L591.4,322.8L591.2,324.3L589.1,324.3L588.2,320.8L588.7,317.7L586.6,311.8L589.6,308.7L590.7,306.4L591.2,296.4L586.6,294.1L584.3,294.1L583.8,291.1L592.3,288.8L595.7,290.6L595.5,295.0L597.3,296.7L598.2,294.7L599.4,294.2L599.1,290.6L598.0,288.6L596.0,287.7L595.2,284.1L596.0,282.0Z"},{"n":"eSwatini","i":"SZ","d":"M589.1,324.3L588.5,325.5L586.9,325.8L585.2,324.3L586.2,321.5L588.4,321.8L589.1,324.3Z"},{"n":"Angola","i":"AO","d":"M536.1,263.3L533.8,266.1L533.1,264.0L535.1,262.3L536.1,263.3ZM534.2,266.9L545.4,266.3L548.5,272.4L552.8,272.2L553.9,269.9L555.8,269.3L557.2,269.3L557.0,270.3L560.4,270.3L560.8,276.5L561.7,277.5L561.5,280.8L565.2,280.2L566.7,281.2L566.7,285.9L560.9,285.8L560.8,294.7L564.5,298.7L559.4,299.8L552.7,299.4L550.7,298.1L539.1,298.4L537.4,297.1L532.6,298.1L532.3,296.3L533.8,290.1L534.7,287.6L537.9,283.4L538.2,281.4L535.8,275.5L536.8,273.8L534.2,266.9Z"},{"n":"Burundi","i":"BI","d":"M584.6,256.7L585.4,259.3L582.6,262.4L581.5,262.5L580.6,257.9L582.3,258.1L583.2,256.5L584.6,256.7Z"},{"n":"Israel","i":"IL","d":"M599.2,159.1L598.7,160.0L597.7,159.6L597.2,161.5L597.8,161.8L597.0,162.9L598.3,162.5L598.4,163.6L597.0,168.1L595.2,163.3L597.5,158.1L599.5,157.6L599.2,159.1Z"},{"n":"Lebanon","i":"LB","d":"M599.5,157.6L597.6,158.1L599.9,153.9L601.2,153.9L601.7,155.0L599.5,157.6Z"},{"n":"Madagascar","i":"MG","d":"M637.6,284.6L640.2,292.3L639.9,293.6L639.4,294.4L638.5,292.8L638.0,293.6L638.3,296.9L637.5,297.5L637.3,299.9L630.8,319.3L626.1,321.1L622.3,319.4L620.4,313.3L620.6,309.3L621.9,308.8L623.3,305.8L622.1,298.4L623.5,295.0L628.6,293.8L632.5,290.5L633.3,289.1L633.0,288.0L634.1,288.3L635.7,286.4L635.7,284.7L636.7,283.4L637.6,284.6Z"},{"n":"Palestine","i":"PS","d":"M598.3,162.5L597.0,162.9L597.8,161.8L597.2,161.5L597.7,159.6L598.7,160.0L598.3,162.5Z"},{"n":"Gambia","i":"GM","d":"M453.6,212.2L458.1,211.5L460.1,212.2L461.0,211.7L461.5,212.5L453.2,213.5L453.6,212.2Z"},{"n":"Tunisia","i":"TN","d":"M526.3,165.8L525.2,160.8L521.1,157.4L520.9,155.3L522.6,153.7L523.4,147.4L526.4,146.3L528.4,146.6L528.3,148.0L530.6,147.0L529.4,148.9L529.4,150.1L530.4,150.8L530.0,153.2L528.2,154.6L528.7,156.2L530.2,156.2L531.9,158.0L531.8,160.1L527.6,162.8L527.7,165.2L526.3,165.8Z"},{"n":"Algeria","i":"DZ","d":"M475.9,173.9L475.9,169.9L480.4,167.8L485.4,166.7L486.5,165.3L489.7,164.2L489.9,162.1L492.7,160.8L496.4,160.4L496.9,159.3L496.1,158.7L494.0,152.3L496.6,150.8L504.1,148.3L514.8,148.0L517.4,146.9L523.4,147.4L522.6,153.7L520.9,155.3L521.1,157.4L525.2,160.8L527.2,168.3L527.0,176.4L525.9,177.5L528.6,182.3L529.9,181.8L533.3,184.8L515.8,195.6L508.8,197.1L508.7,195.3L505.7,194.0L505.1,192.7L475.9,173.9Z"},{"n":"Jordan","i":"JO","d":"M598.7,160.0L599.2,159.1L602.3,160.2L607.8,157.3L608.9,160.7L602.8,162.5L605.6,165.3L604.2,166.7L602.1,167.0L600.2,168.9L597.0,168.1L598.7,160.0Z"},{"n":"United Arab Emirates","i":"AE","d":"M643.3,182.7L643.9,183.3L650.0,183.0L655.8,177.6L656.3,178.6L656.7,180.8L655.2,180.8L655.5,183.0L654.2,183.5L652.8,187.5L644.4,186.1L643.3,182.7Z"},{"n":"Qatar","i":"QA","d":"M641.1,181.2L641.0,179.2L642.5,177.5L643.4,180.0L642.7,181.6L641.1,181.2Z"},{"n":"Kuwait","i":"KW","d":"M633.3,166.7L634.5,170.7L632.5,170.8L631.8,169.4L629.4,169.2L631.4,166.5L633.3,166.7Z"},{"n":"Iraq","i":"IQ","d":"M608.9,160.7L607.8,157.3L613.9,154.4L615.0,151.0L614.7,149.0L618.8,146.2L623.0,147.2L624.4,146.7L626.2,150.1L628.0,150.9L628.2,152.5L626.8,153.5L626.2,155.6L628.1,158.3L631.5,159.8L632.9,161.9L632.5,163.9L633.3,163.9L633.4,165.4L634.9,166.9L631.4,166.5L629.4,169.2L624.2,168.9L616.4,163.4L608.9,160.7Z"},{"n":"Oman","i":"OM","d":"M653.4,186.9L654.2,183.5L655.5,183.0L655.2,180.8L656.7,180.8L659.5,183.7L663.1,184.5L666.1,188.0L662.5,193.3L661.2,193.1L660.6,193.8L660.3,197.4L657.2,198.4L657.0,199.8L653.5,201.0L653.5,202.1L652.2,202.9L647.5,203.7L644.4,197.2L652.8,194.4L654.6,188.9L653.4,186.9ZM656.3,178.6L655.8,177.6L656.6,176.7L656.3,178.6Z"},{"n":"Vanuatu","i":"VU","d":"M964.5,294.1L966.2,295.7L965.3,296.1L964.5,294.1ZM963.3,293.5L962.9,290.6L964.2,291.5L964.6,293.7L963.3,293.5Z"},{"n":"Cambodia","i":"KH","d":"M785.0,216.1L784.3,212.8L786.1,210.5L789.7,210.0L794.6,211.4L795.8,209.5L798.3,210.5L798.6,215.7L793.9,217.9L795.1,219.6L789.8,220.9L787.5,220.5L785.0,216.1Z"},{"n":"Thailand","i":"TH","d":"M792.3,210.4L786.1,210.5L784.3,212.8L785.0,216.1L782.5,214.9L780.1,214.9L780.5,212.7L778.0,212.8L777.8,215.8L775.4,222.3L775.6,224.3L777.4,224.4L779.1,229.4L783.7,232.7L782.8,233.9L781.0,234.2L780.8,232.8L778.5,231.5L778.0,232.0L775.0,228.0L773.6,226.7L773.2,228.3L772.6,226.8L773.8,222.4L776.6,217.0L775.3,211.6L772.8,208.0L774.7,205.1L770.5,198.8L771.7,198.3L772.9,195.3L774.9,195.1L778.1,193.3L779.3,194.1L779.5,195.8L781.3,195.9L780.7,201.4L783.6,199.7L786.1,200.1L786.7,199.1L788.8,199.3L790.9,201.6L791.1,204.3L793.3,206.7L793.2,209.1L792.3,210.4Z"},{"n":"Laos","i":"LA","d":"M798.3,210.5L795.8,209.5L794.6,211.4L792.3,210.4L793.2,209.1L793.3,206.7L791.1,204.3L790.9,201.6L788.8,199.3L786.7,199.1L786.1,200.1L783.6,199.7L780.7,201.4L781.3,195.9L779.5,195.8L779.3,194.1L778.1,193.3L781.1,190.5L782.8,191.2L782.4,188.0L783.8,187.6L786.7,192.3L790.1,192.3L791.2,194.8L788.6,196.5L791.9,198.1L798.1,205.8L798.8,207.8L798.3,210.5Z"},{"n":"Myanmar","i":"MM","d":"M778.1,193.3L774.9,195.1L772.9,195.3L771.7,198.3L770.5,198.8L774.7,205.1L772.8,208.0L775.3,211.6L776.6,217.0L773.8,222.4L773.5,220.3L774.3,218.2L773.4,216.6L773.6,213.5L772.5,212.1L771.1,205.3L769.9,203.0L764.9,206.3L761.6,205.5L762.6,202.0L762.0,199.4L759.8,196.2L760.2,195.2L758.6,194.8L756.6,192.6L756.4,190.3L757.4,190.8L757.4,188.8L758.8,188.1L759.2,183.1L761.4,183.7L764.3,177.8L764.2,176.2L767.8,174.3L769.8,174.8L769.6,173.1L770.6,172.5L770.4,171.5L772.0,171.3L774.1,173.6L774.1,178.0L771.5,180.3L771.1,183.6L774.1,183.2L774.7,185.7L776.5,186.3L775.7,188.6L778.9,190.1L781.0,189.3L781.1,190.5L778.1,193.3Z"},{"n":"Vietnam","i":"VN","d":"M789.8,220.9L795.1,219.6L793.9,217.9L798.6,215.7L798.8,207.8L798.1,205.8L791.9,198.1L788.6,196.5L791.2,194.8L790.1,192.3L786.7,192.3L783.8,187.6L790.2,186.6L792.6,185.1L793.9,186.2L796.5,186.7L796.0,188.3L797.3,189.4L800.1,190.1L796.4,192.5L794.1,195.1L793.5,197.1L798.2,203.6L802.4,207.6L803.7,212.7L803.3,217.6L792.1,226.1L791.1,224.3L791.9,222.4L789.8,220.9Z"},{"n":"North Korea","i":"KP","d":"M862.9,132.2L863.3,132.7L862.2,132.6L860.2,134.4L860.3,136.4L854.3,139.6L853.8,141.1L856.5,142.7L856.1,143.4L853.0,143.7L851.9,145.0L849.1,144.6L848.0,145.4L846.4,144.1L847.8,142.6L848.3,140.6L845.2,139.1L847.4,137.3L850.5,135.8L852.4,133.8L853.7,134.7L856.1,134.8L855.7,133.3L860.0,132.2L861.1,130.6L862.9,132.2Z"},{"n":"South Korea","i":"KR","d":"M850.5,145.1L851.9,145.0L853.0,143.7L856.1,143.4L856.5,142.7L859.6,147.8L859.6,151.0L858.6,152.5L851.3,154.5L851.6,150.9L850.3,148.0L852.4,147.5L850.5,145.1Z"},{"n":"Mongolia","i":"MN","d":"M743.8,113.1L756.2,108.9L761.5,109.8L763.4,111.1L770.2,111.9L772.9,109.9L771.7,108.3L774.6,105.4L783.5,107.6L784.0,109.7L788.0,110.9L796.9,110.3L801.3,113.1L807.4,113.5L813.6,112.4L817.7,110.4L820.8,111.7L824.1,111.4L820.8,116.3L821.5,117.4L825.8,117.5L828.0,116.5L832.7,119.3L832.4,120.3L830.2,120.0L824.2,121.1L822.2,123.0L815.2,125.5L810.8,124.7L809.3,126.5L810.6,128.5L806.7,130.9L794.8,133.0L791.6,134.5L790.3,133.6L787.0,133.6L780.1,131.5L767.6,131.3L764.7,127.1L759.7,125.1L752.6,124.2L751.6,123.0L752.7,119.8L750.8,117.5L746.8,116.5L744.5,115.0L743.8,113.1Z"},{"n":"India","i":"IN","d":"M770.4,171.5L770.6,172.5L769.6,173.1L769.8,174.8L767.8,174.3L764.2,176.2L764.3,177.8L761.4,183.7L759.2,183.1L758.8,188.1L757.4,188.8L756.0,184.4L755.2,184.4L754.7,186.2L753.2,184.7L754.1,183.1L755.3,183.0L756.6,180.6L749.8,179.8L749.5,177.9L746.0,176.5L745.0,178.4L747.0,179.9L744.7,181.9L746.4,182.7L745.9,184.4L746.9,186.4L746.9,189.7L741.6,190.3L741.8,192.4L740.3,194.0L736.3,195.9L733.2,199.2L728.3,202.7L728.3,204.0L723.1,205.8L722.3,208.0L723.0,213.9L721.8,216.5L721.8,221.2L720.4,221.4L719.1,223.5L720.0,224.4L717.4,225.2L715.4,227.9L712.8,225.3L710.4,218.6L708.0,214.6L706.8,209.4L704.3,205.6L701.8,190.7L697.7,192.3L695.8,192.0L692.1,188.6L693.5,187.6L692.6,186.5L689.4,184.2L691.2,182.3L697.3,182.3L696.8,180.0L695.2,178.5L694.9,176.4L693.1,175.2L696.2,172.3L699.4,172.5L706.7,163.9L706.7,162.0L709.1,160.4L706.8,159.0L704.9,154.7L706.2,153.5L710.4,154.2L713.5,153.7L716.2,151.4L719.2,154.7L718.9,156.9L720.0,158.3L719.9,159.8L717.9,159.4L718.7,162.5L725.3,166.2L723.5,167.4L722.5,170.0L731.4,174.0L735.2,174.3L736.8,175.8L744.6,176.6L744.8,172.6L746.5,172.0L746.8,174.7L749.3,175.8L755.6,175.4L755.8,173.7L754.7,172.9L757.0,172.5L762.7,168.7L765.0,169.4L767.0,168.2L768.3,169.9L767.4,171.1L770.4,171.5Z"},{"n":"Bangladesh","i":"BD","d":"M757.4,188.8L757.4,190.8L756.4,190.3L756.6,192.6L753.9,186.8L751.4,186.7L750.8,189.3L747.3,188.7L745.9,184.4L746.4,182.7L744.7,181.9L747.0,179.9L745.0,178.4L746.0,176.5L749.5,177.9L749.8,179.8L756.6,180.6L755.3,183.0L754.1,183.1L753.2,184.7L754.7,186.2L755.2,184.4L756.0,184.4L757.4,188.8Z"},{"n":"Bhutan","i":"BT","d":"M754.7,172.9L755.8,173.7L755.6,175.4L749.3,175.8L746.7,174.2L750.0,171.4L754.7,172.9Z"},{"n":"Nepal","i":"NP","d":"M744.8,172.6L744.6,176.6L742.3,176.7L736.8,175.8L735.2,174.3L731.4,174.0L722.5,170.0L723.5,167.4L726.5,165.5L738.4,171.7L744.8,172.6Z"},{"n":"Pakistan","i":"PK","d":"M716.2,151.4L713.5,153.7L710.4,154.2L706.2,153.5L704.9,154.7L706.8,159.0L709.1,160.4L706.7,162.0L706.7,163.9L699.4,172.5L696.2,172.3L693.1,175.2L694.9,176.4L695.2,178.5L696.8,180.0L697.3,182.3L691.2,182.3L689.4,184.2L687.3,183.5L686.5,181.5L684.4,179.4L670.8,180.3L671.9,177.1L675.9,175.7L675.6,174.4L674.3,173.9L674.2,171.5L671.6,170.3L669.1,167.1L673.7,168.6L678.2,168.5L684.3,167.0L684.4,164.6L685.9,163.0L691.5,162.2L692.5,161.4L692.4,159.7L693.6,158.0L695.3,157.3L694.3,155.5L696.9,155.6L697.7,154.6L697.5,153.5L698.9,152.4L698.0,149.8L699.6,148.6L708.8,146.9L710.8,148.1L711.6,150.3L716.2,151.4Z"},{"n":"Afghanistan","i":"AF","d":"M684.8,146.2L689.3,147.2L691.3,146.3L692.2,146.8L693.1,145.5L694.8,145.6L696.7,143.1L698.2,143.7L698.5,147.0L699.6,147.9L703.5,145.8L708.3,146.1L708.8,146.9L699.6,148.6L698.0,149.8L698.9,152.4L697.5,153.5L696.9,155.6L694.3,155.5L695.3,157.3L693.6,158.0L692.4,159.7L692.5,161.4L691.5,162.2L685.9,163.0L684.4,164.6L684.3,167.0L678.2,168.5L673.7,168.6L669.1,167.1L671.6,164.6L671.4,162.8L669.3,162.4L668.2,158.4L669.3,156.9L668.1,156.5L670.0,151.0L672.9,152.0L675.0,151.7L675.5,150.4L679.3,149.1L679.9,146.9L682.2,146.4L682.6,145.4L684.8,146.2Z"},{"n":"Tajikistan","i":"TJ","d":"M688.4,146.8L690.0,144.0L689.4,141.9L687.3,141.3L688.1,140.1L690.4,140.2L692.6,136.9L696.3,136.2L696.1,138.3L697.3,138.2L696.2,139.1L693.2,138.6L693.0,140.2L696.0,140.0L699.4,140.9L704.7,140.5L705.4,143.0L708.0,143.4L708.3,146.1L703.5,145.8L699.6,147.9L698.5,147.0L698.2,143.7L696.7,143.1L694.8,145.6L693.1,145.5L692.2,146.8L688.4,146.8Z"},{"n":"Kyrgyzstan","i":"KG","d":"M697.1,132.6L697.7,131.4L699.6,131.0L704.1,131.9L704.6,130.3L706.1,129.7L710.1,130.9L719.8,131.0L722.9,132.4L717.2,135.6L713.6,135.9L712.6,137.7L709.6,137.3L707.7,137.9L705.1,139.2L704.7,140.5L699.4,140.9L696.0,140.0L693.0,140.2L693.2,138.6L696.2,139.1L697.3,138.2L699.4,138.5L702.9,136.5L699.6,135.0L697.7,135.7L695.6,134.7L697.9,132.9L697.1,132.6Z"},{"n":"Turkmenistan","i":"TM","d":"M645.8,133.9L650.2,132.4L652.1,133.2L654.0,135.4L658.6,135.2L658.1,133.8L662.9,131.2L666.6,132.7L666.9,134.9L668.0,135.5L671.9,135.9L673.3,138.7L678.3,142.0L684.9,144.5L684.8,146.2L682.6,145.4L682.2,146.4L679.9,146.9L679.3,149.1L675.5,150.4L675.0,151.7L672.9,152.0L670.0,151.0L669.8,148.6L667.7,148.5L664.5,146.1L659.3,144.4L654.2,144.5L652.2,146.1L649.8,146.7L649.7,141.8L647.5,140.9L648.2,139.0L646.4,138.8L647.0,136.5L649.6,137.1L652.0,136.2L649.2,133.0L647.0,133.7L646.7,135.7L645.8,133.9Z"},{"n":"Iran","i":"IR","d":"M634.9,166.9L633.4,165.4L633.3,163.9L632.5,163.9L632.9,161.9L631.5,159.8L628.1,158.3L626.2,155.6L626.8,153.5L628.2,152.5L628.0,150.9L626.2,150.1L622.8,144.5L623.4,143.7L622.5,140.5L624.4,139.7L626.3,142.0L628.2,142.4L633.5,140.0L634.3,140.9L633.4,142.2L635.8,143.6L636.7,145.6L639.3,146.2L641.2,147.6L645.2,148.1L649.5,147.3L654.2,144.5L657.3,144.1L664.5,146.1L667.7,148.5L669.8,148.6L670.0,151.0L668.1,156.5L669.3,156.9L668.2,158.4L669.3,162.4L671.4,162.8L671.6,164.6L669.1,167.1L671.6,170.3L674.2,171.5L674.3,173.9L675.6,174.4L675.9,175.7L671.9,177.1L670.8,180.3L659.4,178.5L658.3,175.1L656.9,174.6L652.0,176.4L648.6,175.5L645.8,173.4L643.1,172.6L639.2,166.3L637.7,166.7L635.9,165.8L634.9,166.9Z"},{"n":"Syria","i":"SY","d":"M599.2,159.1L600.2,156.0L601.7,155.0L601.2,153.9L600.0,153.8L599.7,151.6L601.9,149.3L602.1,147.7L603.0,148.3L606.0,147.5L609.8,148.0L617.6,146.6L614.7,149.0L615.0,151.0L613.9,154.4L602.3,160.2L599.2,159.1Z"},{"n":"Armenia","i":"AM","d":"M629.2,142.3L628.2,142.4L627.1,140.4L621.3,138.2L621.1,135.9L624.9,135.4L626.6,136.6L626.0,137.3L627.5,138.3L626.7,139.2L629.1,140.4L629.2,142.3Z"},{"n":"Sweden","i":"SE","d":"M530.6,86.5L534.2,83.0L535.1,79.7L533.3,78.3L533.1,74.6L534.9,72.0L537.7,72.1L538.7,71.0L537.7,70.0L546.6,61.1L549.2,61.1L550.0,59.5L555.2,60.0L555.6,58.2L557.3,58.0L565.4,61.3L565.5,65.6L566.4,66.6L561.6,67.4L558.9,69.4L559.4,71.1L549.6,75.7L547.6,79.6L552.2,83.1L549.6,86.2L546.7,86.9L545.7,91.6L544.1,94.2L540.7,93.9L539.2,96.1L536.0,96.2L530.6,86.5Z"},{"n":"Belarus","i":"BY","d":"M578.3,94.0L581.6,95.4L585.8,95.7L585.4,97.7L588.1,100.6L590.8,101.8L587.0,102.6L588.3,105.3L585.9,105.4L584.9,107.4L570.4,105.8L565.4,106.7L564.4,104.2L566.1,103.6L565.2,100.2L567.9,100.3L570.9,99.2L571.6,97.6L573.9,96.8L573.6,95.5L578.3,94.0Z"},{"n":"Ukraine","i":"UA","d":"M588.3,105.3L593.8,104.6L595.5,106.2L594.8,106.8L595.1,107.6L597.3,107.8L598.2,109.5L601.7,110.5L603.9,110.0L605.6,111.3L611.3,112.2L610.2,114.5L610.4,116.9L606.3,117.9L606.2,119.2L597.1,121.5L597.3,123.0L593.6,121.6L592.9,122.3L588.2,121.3L588.0,120.3L585.4,120.6L582.2,124.2L579.7,124.2L578.4,123.6L580.2,121.0L583.4,121.0L580.7,118.0L580.9,117.1L579.6,116.3L576.5,115.4L569.1,117.4L564.3,116.4L563.1,117.0L561.3,115.5L563.3,113.8L562.6,112.6L566.5,109.9L565.4,106.7L570.4,105.8L584.9,107.4L585.9,105.4L588.3,105.3Z"},{"n":"Poland","i":"PL","d":"M565.2,100.2L566.1,103.6L564.4,104.2L566.7,109.2L562.6,112.6L563.3,113.8L560.0,112.6L555.1,113.3L553.7,112.3L552.5,112.7L551.1,111.1L549.0,111.0L548.8,110.1L546.9,109.8L546.4,110.5L544.9,109.9L545.1,109.2L541.7,108.0L539.1,102.8L539.9,102.1L539.2,100.7L549.0,97.6L551.7,98.1L551.9,98.8L563.1,99.1L565.2,100.2Z"},{"n":"Austria","i":"AT","d":"M547.2,116.3L547.0,117.5L545.4,117.5L545.9,118.1L544.5,120.3L540.6,121.0L534.4,120.1L533.8,119.1L530.7,120.1L526.3,119.2L527.5,117.8L528.9,118.6L529.3,117.9L533.7,117.5L535.9,118.1L535.8,115.9L537.8,114.2L539.8,115.1L542.4,113.8L545.8,114.5L547.1,115.0L547.2,116.3Z"},{"n":"Hungary","i":"HU","d":"M561.3,115.5L563.1,117.0L561.4,117.6L558.4,121.3L556.2,121.9L554.4,121.7L551.3,122.9L549.0,122.4L545.0,119.9L545.9,118.1L545.4,117.5L547.0,117.5L547.2,116.3L549.6,117.3L557.8,114.9L561.3,115.5Z"},{"n":"Moldova","i":"MD","d":"M573.9,116.1L576.5,115.4L579.6,116.3L580.9,117.1L580.7,118.0L583.4,121.0L580.2,121.0L578.4,123.6L578.1,120.0L573.9,116.1Z"},{"n":"Romania","i":"RO","d":"M578.4,123.6L582.2,124.2L582.3,124.9L580.1,125.2L579.3,128.6L575.7,127.3L571.0,128.6L563.7,128.3L562.4,126.6L563.1,126.2L559.9,125.6L559.7,124.5L556.2,121.9L558.4,121.3L561.4,117.6L564.3,116.4L569.1,117.4L573.9,116.1L578.1,120.0L578.4,123.6Z"},{"n":"Lithuania","i":"LT","d":"M573.6,95.5L573.9,96.8L571.6,97.6L570.9,99.2L567.9,100.3L565.2,100.2L563.1,99.1L563.2,97.6L559.1,96.7L558.5,94.4L561.7,93.5L569.1,93.4L573.6,95.5Z"},{"n":"Latvia","i":"LV","d":"M575.8,90.3L577.1,91.0L578.3,94.0L573.6,95.5L569.1,93.4L561.7,93.5L558.5,94.4L558.6,92.3L559.9,90.5L562.6,89.6L564.8,91.6L567.0,91.6L567.5,89.5L569.9,89.0L575.8,90.3Z"},{"n":"Estonia","i":"EE","d":"M577.7,84.8L578.1,85.3L576.2,86.9L577.0,89.5L575.8,90.3L569.9,89.0L567.5,89.5L567.9,87.8L566.8,88.2L565.1,87.2L564.8,85.6L571.8,84.4L577.7,84.8Z"},{"n":"Germany","i":"DE","d":"M539.2,100.7L539.9,102.1L539.1,102.8L541.7,108.0L539.7,108.0L534.0,110.4L534.8,112.4L537.8,114.2L535.8,115.9L535.9,118.1L533.7,117.5L529.3,117.9L528.9,118.6L523.7,117.1L520.7,117.7L522.5,113.8L518.5,113.3L517.2,112.6L516.8,110.8L516.6,106.0L518.3,106.0L519.0,104.9L519.7,100.9L522.0,100.7L522.6,101.3L524.4,99.9L523.7,97.3L527.6,97.3L527.6,98.3L530.4,99.0L530.4,100.0L534.8,98.7L539.2,100.7Z"},{"n":"Bulgaria","i":"BG","d":"M562.9,127.1L563.7,128.3L571.0,128.6L575.7,127.3L579.3,128.6L576.9,131.7L577.8,133.3L575.4,132.9L572.5,133.8L572.5,135.2L570.0,135.5L568.0,134.5L563.8,135.2L563.6,133.3L562.2,132.4L563.9,130.0L562.5,128.8L562.9,127.1Z"},{"n":"Greece","i":"GR","d":"M573.0,151.9L572.7,152.8L568.7,153.0L565.3,152.0L565.8,150.8L567.4,151.8L573.0,151.9ZM563.8,135.2L568.0,134.5L570.0,135.5L572.5,135.2L572.5,133.8L573.9,134.5L572.4,136.6L565.9,137.0L567.8,138.5L566.4,139.0L564.8,139.0L563.4,137.6L562.9,138.2L564.9,141.1L563.8,141.7L566.7,143.8L566.8,145.4L564.2,144.7L565.0,146.1L563.3,146.4L564.3,148.8L562.5,148.9L560.2,147.7L558.7,143.6L556.0,139.9L558.4,136.5L563.8,135.2Z"},{"n":"Turkey","i":"TR","d":"M624.4,146.7L623.0,147.2L618.8,146.2L609.8,148.0L606.0,147.5L603.0,148.3L602.1,147.7L601.9,149.3L600.4,150.5L599.4,149.2L600.4,148.2L596.4,147.8L594.5,149.4L590.3,149.7L588.1,148.2L585.1,148.1L584.4,149.3L582.5,149.6L579.8,148.1L576.8,148.2L575.1,145.4L573.1,143.9L574.5,141.7L572.7,140.4L575.8,137.7L580.1,137.6L581.2,135.5L586.5,135.9L593.1,133.3L597.7,133.2L606.5,136.3L612.1,136.1L615.4,134.6L618.4,134.5L621.1,135.9L621.3,138.2L624.4,139.7L622.5,140.5L623.4,143.7L622.8,144.5L624.4,146.7ZM572.5,133.8L575.4,132.9L577.8,133.3L578.1,134.4L580.5,135.3L580.0,136.0L576.7,136.1L573.2,138.5L572.4,136.6L573.9,134.5L572.5,133.8Z"},{"n":"Albania","i":"AL","d":"M558.4,136.5L556.0,139.9L553.9,138.2L554.3,134.1L553.6,132.8L554.8,131.4L557.0,132.7L557.2,135.9L558.4,136.5Z"},{"n":"Croatia","i":"HR","d":"M546.0,120.8L549.0,122.4L552.3,122.5L553.9,124.3L552.8,125.4L544.3,124.4L543.8,125.5L549.1,130.5L551.6,131.5L551.3,132.0L544.5,129.1L542.2,127.1L542.7,126.9L541.4,124.8L539.6,124.4L538.8,125.5L537.9,124.6L538.1,123.6L542.6,123.7L543.8,121.6L546.0,120.8Z"},{"n":"Switzerland","i":"CH","d":"M526.7,118.0L526.3,119.2L529.0,119.7L528.8,120.9L525.5,121.0L524.9,122.1L523.1,121.8L520.2,122.8L518.1,121.0L516.7,121.5L516.8,120.2L518.8,118.6L518.7,117.9L520.0,118.2L523.7,117.1L526.7,118.0Z"},{"n":"Luxembourg","i":"LU","d":"M516.8,110.8L517.2,112.6L516.4,112.7L515.8,112.4L516.1,110.9L516.8,110.8Z"},{"n":"Belgium","i":"BE","d":"M517.1,108.9L515.8,112.4L513.3,111.2L511.9,111.4L508.7,108.9L507.4,108.9L507.0,107.9L513.8,107.0L517.1,108.9Z"},{"n":"Netherlands","i":"NL","d":"M519.2,101.4L519.7,102.4L519.0,104.9L518.3,106.0L516.6,106.0L517.1,108.9L513.8,107.0L509.2,107.4L510.6,106.6L513.1,102.5L519.2,101.4Z"},{"n":"Portugal","i":"PT","d":"M474.9,133.7L477.0,132.6L477.7,133.9L481.5,133.7L482.3,135.1L481.0,135.8L480.4,139.7L479.2,139.9L480.3,141.6L479.5,143.4L480.5,144.2L479.1,146.0L479.3,147.0L478.2,147.7L475.3,147.6L475.4,143.7L473.5,142.4L475.6,136.8L474.9,133.7Z"},{"n":"Spain","i":"ES","d":"M479.3,147.0L479.1,146.0L480.5,144.2L479.5,143.4L480.3,141.6L479.2,139.9L480.4,139.7L481.0,135.8L482.3,135.1L481.5,133.7L477.7,133.9L477.0,132.6L474.9,133.7L475.0,131.7L473.9,130.5L477.8,128.5L494.7,129.4L495.8,130.5L500.9,131.7L501.9,131.1L505.1,132.4L508.3,132.0L508.4,133.6L505.8,135.5L502.3,136.1L499.2,140.8L500.3,142.4L498.7,143.6L498.1,145.4L496.0,146.0L494.0,148.1L487.9,148.1L485.1,150.1L483.7,149.9L481.9,147.4L479.3,147.0Z"},{"n":"Ireland","i":"IE","d":"M482.8,100.4L483.2,102.4L481.1,104.8L476.2,106.5L472.3,106.1L474.5,103.2L473.1,100.3L479.0,96.9L479.0,99.8L482.8,100.4Z"},{"n":"New Caledonia","i":"NC","d":"M960.5,308.6L964.2,311.6L963.2,312.2L961.6,311.5L957.9,308.7L955.6,305.8L958.4,306.8L960.5,308.6Z"},{"n":"Solomon Is.","i":"SB","d":"M950.3,279.1L951.1,280.1L949.2,280.1L948.1,278.3L950.3,279.1ZM949.1,276.7L948.7,277.2L946.6,274.8L946.1,273.1L947.0,273.1L949.1,276.7ZM946.8,277.4L944.0,277.2L943.6,275.7L945.5,276.1L946.8,277.4ZM943.4,272.3L944.2,273.7L939.5,270.6L943.4,272.3ZM936.5,269.5L937.6,270.4L935.8,269.9L934.8,268.3L936.5,269.5Z"},{"n":"New Zealand","i":"NZ","d":"M991.3,361.3L988.9,364.7L986.8,365.8L985.1,364.7L986.7,362.4L985.8,360.9L982.8,359.7L982.9,358.7L984.9,357.8L985.3,353.8L979.5,345.9L980.6,345.7L984.2,348.0L987.0,353.4L987.1,351.5L988.4,352.2L988.8,354.3L991.0,355.2L995.9,354.7L994.4,358.8L992.2,358.7L991.3,361.3ZM971.3,371.0L975.3,368.1L978.0,363.8L980.0,362.5L981.2,364.8L983.2,363.7L984.0,364.9L984.0,366.0L979.8,370.5L980.8,371.8L978.6,371.8L976.3,372.9L973.9,377.5L970.4,379.6L963.0,378.4L962.5,377.4L964.0,375.3L967.5,372.6L971.3,371.0Z"},{"n":"Australia","i":"AU","d":"M910.2,363.4L911.9,363.5L912.1,366.8L910.9,370.0L909.9,369.3L908.0,371.2L905.7,371.0L902.0,364.3L902.1,363.1L906.6,364.3L910.2,363.4ZM850.4,339.5L845.1,341.6L843.5,344.1L833.0,344.4L827.8,347.4L824.0,347.3L819.5,345.0L819.6,343.4L821.4,342.4L821.7,339.5L819.4,333.4L819.6,331.8L817.1,328.1L816.8,325.9L814.8,322.5L816.1,323.7L815.1,321.2L817.3,323.1L817.3,321.6L815.0,317.7L816.2,314.1L815.9,312.4L817.1,310.4L817.3,312.5L818.5,310.6L824.2,307.5L826.2,307.6L831.3,305.4L835.7,304.7L839.6,300.5L839.8,297.9L841.7,295.6L842.9,298.0L844.1,297.4L843.1,296.1L843.9,294.8L845.2,295.4L845.5,293.2L849.1,290.3L849.1,289.5L850.3,289.9L850.4,289.2L853.0,288.4L856.6,291.3L860.1,291.6L859.5,290.1L860.8,287.8L862.1,287.1L861.6,286.4L862.8,284.8L864.5,283.8L868.3,283.7L868.2,282.2L866.2,281.3L867.7,280.9L871.0,282.7L875.8,284.0L879.1,282.9L880.4,284.3L879.7,285.8L877.7,287.0L878.0,288.1L876.2,290.9L876.4,291.7L886.4,297.4L886.8,298.3L889.5,299.2L891.3,298.2L892.4,295.5L893.6,291.8L893.6,284.5L894.8,280.7L895.9,279.6L898.7,285.7L899.8,290.4L901.6,289.4L903.8,291.6L903.5,292.9L906.6,302.7L913.5,306.6L913.1,307.3L914.7,309.1L915.8,312.1L916.9,311.5L918.0,312.7L918.7,312.2L919.2,315.2L924.6,320.2L925.4,322.4L925.3,325.7L926.6,328.1L924.7,337.9L923.5,340.4L921.4,341.8L917.6,349.1L916.7,354.0L915.1,354.9L912.0,355.0L906.4,358.4L902.4,356.7L902.9,355.3L898.9,357.8L890.7,355.6L888.9,353.9L887.7,350.4L886.3,349.3L883.7,348.9L884.6,347.6L883.9,345.5L882.6,347.4L880.1,347.9L883.0,343.4L882.8,341.4L878.8,344.7L877.7,346.9L875.6,345.8L875.7,344.3L872.5,341.2L873.0,340.6L864.8,337.5L859.8,337.8L853.1,339.7L850.4,339.5Z"},{"n":"Sri Lanka","i":"LK","d":"M727.2,229.1L726.8,232.0L723.2,233.4L721.9,231.2L721.4,227.2L722.6,222.7L724.6,224.3L727.2,229.1Z"},{"n":"China","i":"CN","d":"M804.1,199.5L801.8,198.6L801.7,196.2L803.1,194.9L807.7,194.2L808.4,195.3L806.5,198.1L804.1,199.5ZM722.9,132.4L722.7,130.8L724.6,130.1L722.1,125.2L729.1,123.5L731.1,118.5L736.6,119.4L738.1,118.2L738.2,115.4L740.6,115.1L743.8,113.1L744.5,115.0L746.8,116.5L750.8,117.5L752.7,119.8L751.6,123.0L752.6,124.2L759.7,125.1L764.7,127.1L767.6,131.3L780.1,131.5L787.0,133.6L790.3,133.6L791.6,134.5L799.3,132.0L803.5,131.9L810.6,128.5L809.3,126.5L810.8,124.7L815.2,125.5L822.2,123.0L824.2,121.1L826.2,120.4L832.4,120.3L832.7,119.3L828.0,116.5L825.8,117.5L821.5,117.4L820.8,116.3L824.1,111.4L827.4,112.5L831.4,110.7L831.3,109.5L833.8,106.5L835.4,105.7L835.3,104.1L833.8,103.5L836.1,102.1L839.6,101.6L843.3,101.5L849.9,103.4L854.6,111.8L859.4,112.7L862.7,114.6L863.9,117.2L868.1,117.3L875.1,115.3L869.7,124.6L866.3,124.1L864.0,125.1L864.7,127.5L864.3,130.8L862.9,130.8L862.9,132.2L861.1,130.6L860.0,132.2L855.7,133.3L856.1,134.8L853.7,134.7L852.4,133.8L845.2,139.1L836.3,142.0L837.7,140.7L837.2,139.6L839.4,137.7L837.9,136.3L832.3,139.2L830.6,141.0L827.9,141.1L826.5,142.4L827.9,144.3L830.2,144.7L830.3,146.0L832.5,146.8L835.6,144.8L839.9,146.0L840.3,147.4L836.4,148.2L831.0,153.0L834.0,154.6L838.6,162.0L838.6,164.0L836.8,164.8L837.5,166.3L839.1,167.1L838.0,171.6L836.5,171.8L829.6,181.8L825.8,184.4L821.9,186.7L818.8,187.0L817.1,188.3L816.1,187.4L814.6,188.7L807.7,190.6L806.8,193.5L805.2,193.7L804.5,191.6L805.2,190.6L797.3,189.4L796.0,188.3L796.5,186.7L793.9,186.2L792.6,185.1L790.2,186.6L785.3,186.9L782.4,188.0L782.8,191.2L781.3,191.1L781.0,189.3L778.9,190.1L775.7,188.6L776.5,186.3L774.7,185.7L774.1,183.2L771.1,183.6L771.5,180.3L774.1,178.0L774.1,173.6L772.0,171.3L767.4,171.1L768.3,169.9L767.0,168.2L765.0,169.4L762.7,168.7L757.0,172.5L754.7,172.9L750.0,171.4L746.7,174.2L746.5,172.0L744.8,172.6L738.4,171.7L734.0,169.9L733.1,168.6L728.7,166.3L726.5,165.5L725.3,166.2L718.7,162.5L717.9,159.4L719.9,159.8L720.0,158.3L718.9,156.9L719.2,154.7L716.2,151.4L711.6,150.3L710.8,148.1L708.3,146.1L708.0,143.4L705.4,143.0L704.7,140.5L705.1,139.2L707.7,137.9L709.6,137.3L712.6,137.7L713.6,135.9L717.2,135.6L722.9,132.4Z"},{"n":"Taiwan","i":"TW","d":"M838.3,182.2L835.4,189.0L833.6,184.6L837.5,179.7L838.8,180.6L838.3,182.2Z"},{"n":"Italy","i":"IT","d":"M529.0,119.7L530.7,120.1L533.8,119.1L534.4,120.1L538.4,120.8L538.7,123.4L536.5,123.0L534.2,123.9L534.1,126.1L535.0,127.5L537.6,128.9L539.0,131.2L542.1,133.5L544.2,133.4L544.9,134.1L544.1,134.6L551.0,137.9L550.8,139.4L549.3,138.1L546.9,137.7L545.7,139.5L547.7,140.5L547.4,141.9L546.2,142.1L544.7,144.5L543.6,144.7L544.7,141.8L542.8,138.8L537.9,135.6L533.6,134.2L529.2,130.7L528.3,128.0L524.7,126.8L520.7,128.6L521.0,127.4L519.5,127.1L518.7,124.9L519.7,124.1L519.0,122.2L520.2,122.8L523.1,121.8L524.9,122.1L525.5,121.0L528.8,120.9L529.0,119.7ZM541.0,144.0L543.1,143.8L541.9,148.3L534.5,145.5L534.9,144.1L541.0,144.0ZM524.2,136.4L525.6,135.5L527.2,137.5L526.9,141.2L525.6,141.0L524.5,141.9L523.4,141.2L522.7,136.2L524.2,136.4Z"},{"n":"Denmark","i":"DK","d":"M527.6,97.3L523.7,97.3L522.6,95.8L522.5,92.9L523.7,91.4L526.2,91.2L529.4,89.6L528.5,92.0L530.3,93.2L526.8,95.9L527.6,97.3ZM534.4,94.1L535.3,95.5L533.6,97.8L530.7,96.2L530.3,95.1L534.4,94.1Z"},{"n":"United Kingdom","i":"GB","d":"M482.8,100.4L479.0,99.8L479.0,96.9L481.3,96.7L484.3,98.5L482.8,100.4ZM491.4,101.7L491.8,100.0L490.0,98.3L486.5,97.8L485.9,97.1L486.9,95.8L486.0,95.0L484.5,96.4L484.3,93.7L482.9,92.3L483.9,89.4L486.1,87.1L491.7,87.1L488.7,90.1L494.6,89.8L493.8,92.0L491.3,94.5L494.2,94.7L496.9,98.3L498.8,98.7L501.3,103.0L504.7,103.5L504.3,105.3L502.9,106.1L504.0,107.5L501.5,109.0L493.1,109.7L491.8,109.2L490.0,110.5L487.4,110.2L485.4,111.2L484.0,110.7L488.0,107.7L490.5,107.1L486.2,106.7L485.4,105.6L488.3,104.7L486.7,103.2L487.3,101.4L491.4,101.7Z"},{"n":"Iceland","i":"IS","d":"M459.7,65.4L459.1,67.2L462.2,69.1L458.6,71.2L448.2,73.6L436.8,72.3L439.5,71.1L433.5,69.7L438.4,69.2L438.3,68.4L432.4,67.7L434.3,65.9L438.5,65.5L442.8,67.4L447.1,65.9L450.6,66.7L455.1,65.2L459.7,65.4Z"},{"n":"Azerbaijan","i":"AZ","d":"M628.9,133.7L632.8,135.7L635.0,133.9L637.8,137.3L640.0,138.2L637.7,138.4L637.2,140.6L635.7,142.2L635.8,143.6L633.4,142.2L634.3,140.9L633.5,140.0L629.2,142.3L629.1,140.4L626.7,139.2L627.5,138.3L624.9,135.4L629.2,135.9L628.2,134.1L628.9,133.7ZM628.2,142.4L626.3,142.0L624.4,139.7L627.1,140.4L628.2,142.4Z"},{"n":"Georgia","i":"GE","d":"M611.0,129.3L617.8,129.9L622.0,131.8L626.3,131.9L628.9,133.7L628.2,134.1L629.5,135.6L625.6,135.0L621.1,135.9L618.4,134.5L615.4,134.6L615.8,133.4L615.1,131.5L611.0,129.3Z"},{"n":"Philippines","i":"PH","d":"M835.6,214.7L834.2,212.6L836.6,212.7L837.6,213.7L836.8,216.1L835.6,214.7ZM840.5,222.3L841.5,219.8L843.1,219.6L842.6,221.5L844.7,218.8L844.4,221.4L841.7,224.9L839.9,223.0L840.5,222.3ZM851.0,226.6L851.5,230.0L850.5,232.6L849.5,229.7L848.2,231.1L849.1,233.2L848.3,234.5L845.1,232.9L844.3,230.9L845.1,229.6L843.4,228.2L842.5,229.4L841.2,229.3L839.1,230.8L838.7,230.0L839.8,227.7L843.0,225.9L844.0,227.1L846.1,226.3L846.6,225.1L848.5,225.0L848.4,222.9L850.6,224.2L851.0,226.6ZM829.2,224.1L825.5,226.8L830.5,221.2L832.0,218.4L832.5,220.7L829.2,224.1ZM839.8,199.4L839.4,200.5L840.3,202.5L839.6,204.8L838.0,205.7L837.5,208.0L838.1,210.2L840.8,210.2L844.3,211.7L844.7,215.2L841.5,212.4L840.8,213.4L839.0,211.7L836.5,212.1L835.1,211.5L836.1,209.7L835.3,209.0L834.9,210.0L833.1,207.2L833.0,204.5L834.1,205.5L835.3,198.6L838.7,199.4L839.6,198.7L839.8,199.4ZM839.0,218.3L838.6,217.0L842.0,217.8L841.9,219.0L838.9,221.0L839.0,218.3ZM848.6,216.2L849.4,219.3L847.3,218.6L848.0,221.2L846.7,221.8L846.6,219.9L845.7,219.8L845.3,218.1L846.9,218.3L846.9,217.2L845.2,215.1L847.9,215.2L848.6,216.2Z"},{"n":"Malaysia","i":"MY","d":"M778.0,232.0L778.5,231.5L780.8,232.8L781.0,234.2L782.8,233.9L783.7,232.7L786.0,234.7L787.2,236.5L787.5,242.2L788.5,243.0L789.5,246.4L787.6,246.6L781.6,242.3L778.3,235.2L778.0,232.0ZM827.5,238.5L821.8,238.0L818.4,246.0L816.1,246.6L813.5,245.8L810.5,247.5L807.0,247.9L805.1,246.3L804.6,244.4L806.7,245.4L808.8,244.9L809.4,242.5L813.9,241.4L817.2,237.4L818.5,238.9L819.1,237.9L820.4,238.0L820.7,234.9L824.2,230.8L825.4,230.8L826.8,232.2L826.9,233.4L831.1,235.0L830.9,236.1L829.0,236.2L829.5,237.6L827.5,238.5Z"},{"n":"Brunei","i":"BN","d":"M820.7,234.9L820.4,238.0L819.1,237.9L818.5,238.9L817.2,237.4L820.7,234.9Z"},{"n":"Slovenia","i":"SI","d":"M538.4,120.8L545.0,119.9L546.0,120.8L543.8,121.6L542.6,123.7L538.1,123.6L538.7,123.4L538.4,120.8Z"},{"n":"Finland","i":"FI","d":"M579.4,58.2L579.0,60.1L583.3,61.9L580.7,64.0L583.9,67.2L582.1,69.6L584.6,71.7L583.4,73.5L587.5,75.4L586.5,76.8L578.0,81.9L563.5,83.8L561.9,82.2L559.2,81.3L559.8,78.6L558.5,76.1L559.8,74.5L570.6,69.1L570.3,68.0L565.5,65.6L565.4,61.3L557.3,58.0L559.0,57.3L562.1,58.8L568.7,59.3L571.4,58.1L572.7,56.0L577.0,55.1L580.6,56.2L579.4,58.2Z"},{"n":"Slovakia","i":"SK","d":"M562.7,113.7L560.8,115.8L557.8,114.9L549.6,117.3L547.2,116.3L546.9,115.4L547.5,114.4L549.7,114.2L551.5,112.5L553.7,112.3L555.1,113.3L560.0,112.6L562.7,113.7Z"},{"n":"Czechia","i":"CZ","d":"M541.7,108.0L545.1,109.2L544.9,109.9L546.4,110.5L546.9,109.8L548.8,110.1L549.0,111.0L551.1,111.1L552.4,112.5L547.1,115.0L542.4,113.8L539.8,115.1L534.8,112.4L534.0,110.4L539.7,108.0L541.7,108.0Z"},{"n":"Eritrea","i":"ER","d":"M601.2,209.9L602.4,202.9L605.3,201.6L606.7,200.0L609.1,205.8L619.7,214.7L617.6,215.2L613.6,210.8L611.2,209.7L608.6,209.1L607.0,209.7L605.3,208.4L604.4,210.5L601.2,209.9Z"},{"n":"Japan","i":"JP","d":"M894.1,141.2L891.6,144.0L891.6,146.8L890.6,149.0L891.0,150.4L889.6,152.4L886.0,153.7L881.2,153.9L877.2,157.0L875.3,156.0L875.2,153.9L863.9,155.9L866.7,157.9L864.8,162.6L863.0,163.8L861.7,162.7L862.4,160.2L860.6,159.4L859.5,157.5L862.1,156.7L868.4,151.6L873.9,150.7L876.9,151.3L879.8,146.4L881.6,147.7L887.3,143.8L889.0,140.4L888.6,137.3L889.7,135.6L892.7,135.1L894.2,138.9L894.1,141.2ZM901.7,127.9L903.7,126.7L904.3,129.8L900.2,130.6L897.7,133.3L893.4,131.4L891.9,134.5L888.8,134.5L888.4,131.8L889.8,129.6L892.7,129.5L894.4,123.5L897.6,126.4L901.7,127.9ZM867.7,157.0L869.2,155.4L870.8,155.7L872.0,154.5L874.0,155.1L874.4,156.1L872.8,157.8L871.6,156.9L870.2,157.5L869.5,159.2L867.7,158.4L867.7,157.0Z"},{"n":"Paraguay","i":"PY","d":"M338.4,306.0L339.2,307.6L339.1,311.4L345.0,312.1L346.1,316.5L349.2,316.7L347.8,323.9L345.3,326.1L343.1,326.5L337.2,325.3L339.9,321.1L339.5,319.9L331.0,316.3L325.9,311.8L327.0,307.0L328.4,304.5L335.8,303.8L338.4,305.2L338.4,306.0Z"},{"n":"Yemen","i":"YE","d":"M644.4,197.2L647.5,203.7L645.5,204.5L644.9,206.7L637.7,209.1L635.2,211.1L626.7,213.1L625.0,214.7L620.8,214.9L618.3,207.7L618.9,207.6L618.8,204.6L620.1,203.7L620.5,201.2L621.6,201.9L629.9,202.0L630.6,202.9L631.9,202.5L633.8,199.5L636.4,198.3L644.4,197.2Z"},{"n":"Saudi Arabia","i":"SA","d":"M597.1,168.5L600.2,168.9L602.1,167.0L604.2,166.7L605.6,165.3L602.8,162.5L608.9,160.7L616.4,163.4L624.2,168.9L631.8,169.4L632.5,170.8L634.5,170.7L635.6,173.1L639.3,175.9L639.6,178.9L641.1,181.2L642.7,181.6L644.4,186.1L652.8,187.5L653.4,186.9L654.6,188.9L652.8,194.4L644.4,197.2L636.4,198.3L633.8,199.5L631.9,202.5L630.6,202.9L629.9,202.0L621.6,201.9L620.5,201.2L620.1,203.7L618.8,204.6L613.7,195.9L608.7,190.9L608.5,187.3L606.9,184.2L604.1,182.5L602.6,178.9L597.6,172.0L596.2,172.1L597.1,168.5Z"},{"n":"N. Cyprus","i":"-99","d":"M590.9,152.4L591.5,151.7L596.0,150.9L594.4,152.6L590.9,152.4Z"},{"n":"Cyprus","i":"CY","d":"M590.9,152.4L594.5,152.8L591.6,154.0L589.6,152.5L590.9,152.4Z"},{"n":"Morocco","i":"MA","d":"M494.0,152.3L496.1,158.7L496.9,159.3L496.4,160.4L492.7,160.8L489.9,162.1L489.7,164.2L486.5,165.3L485.4,166.7L480.4,167.8L475.9,169.9L475.6,174.7L468.4,175.3L465.3,181.2L461.4,184.2L460.5,188.0L459.0,190.3L452.7,190.5L455.6,184.1L458.1,181.9L459.9,177.1L461.7,176.1L464.9,172.1L467.5,171.8L473.4,166.9L472.7,163.4L474.2,159.5L476.0,157.7L480.8,155.2L483.5,150.7L485.6,150.7L487.2,151.9L494.0,152.3Z"},{"n":"Egypt","i":"EG","d":"M602.4,188.9L569.4,188.9L569.4,168.8L568.6,166.5L569.3,164.8L568.9,163.6L569.9,162.3L573.6,162.3L580.3,164.2L586.0,162.3L588.0,162.7L588.8,164.1L589.4,163.2L593.8,164.0L595.2,163.3L597.0,168.1L594.9,172.7L594.2,173.2L592.0,171.1L589.8,167.3L594.7,177.4L599.1,183.5L598.7,185.8L602.4,188.9Z"},{"n":"Libya","i":"LY","d":"M569.4,188.9L569.4,194.4L566.2,194.4L566.2,195.6L544.1,185.0L539.3,187.5L537.7,186.0L533.3,184.8L529.9,181.8L528.6,182.3L525.9,177.5L527.0,176.4L527.4,169.6L526.3,165.8L527.7,165.2L527.6,162.8L531.8,160.1L531.9,158.0L542.3,160.4L543.6,162.8L553.0,165.9L555.7,163.9L555.1,161.8L557.9,159.1L563.6,159.3L564.5,160.6L569.2,161.4L569.9,162.3L568.9,163.6L569.3,164.8L568.6,166.5L569.4,168.8L569.4,188.9Z"},{"n":"Ethiopia","i":"ET","d":"M632.7,227.8L624.9,236.1L621.3,236.2L616.3,239.1L614.4,239.1L613.2,238.2L610.7,239.3L609.9,240.5L605.9,240.0L602.4,237.6L600.4,237.6L599.5,236.7L599.5,235.2L598.1,234.7L594.7,229.9L593.2,228.6L591.5,228.4L592.5,226.8L594.0,226.7L595.2,220.5L596.5,219.7L597.9,216.4L599.6,215.1L601.2,209.9L604.4,210.5L605.3,208.4L607.0,209.7L608.6,209.1L611.2,209.7L615.6,212.6L617.6,215.2L615.7,217.7L616.0,219.3L618.8,219.6L618.2,220.6L621.3,224.5L630.4,227.8L632.7,227.8Z"},{"n":"Djibouti","i":"DJ","d":"M617.6,215.2L619.7,214.7L620.3,215.6L620.2,216.7L618.7,217.4L619.8,218.2L618.8,219.6L616.0,219.3L615.7,217.7L617.6,215.2Z"},{"n":"Somaliland","i":"-99","d":"M636.0,218.3L635.9,223.7L632.7,227.8L630.4,227.8L621.3,224.5L618.2,220.6L619.8,218.2L622.5,221.0L636.0,218.3Z"},{"n":"Uganda","i":"UG","d":"M594.2,252.6L585.5,252.8L582.2,253.7L583.0,248.3L586.6,243.9L585.5,243.5L585.6,240.3L586.8,239.5L588.6,240.1L592.8,239.5L594.5,238.2L595.8,240.1L597.3,244.7L594.1,249.7L594.2,252.6Z"},{"n":"Rwanda","i":"RW","d":"M584.5,253.2L585.6,254.7L585.4,256.4L583.2,256.5L582.3,258.1L580.6,257.9L581.4,254.5L584.5,253.2Z"},{"n":"Bosnia and Herz.","i":"BA","d":"M551.6,131.5L549.1,130.5L545.7,127.7L543.8,125.5L544.3,124.4L553.8,125.4L553.1,126.6L554.4,127.7L554.0,129.0L552.0,130.0L551.6,131.5Z"},{"n":"North Macedonia","i":"MK","d":"M562.2,132.4L563.6,133.3L563.8,135.2L558.4,136.5L557.2,135.9L556.8,134.7L557.7,133.2L562.2,132.4Z"},{"n":"Serbia","i":"RS","d":"M552.3,122.5L556.2,121.9L559.7,124.5L559.9,125.6L563.1,126.2L562.4,126.6L562.5,128.8L563.9,130.0L562.8,130.8L562.6,132.1L559.9,132.7L560.5,131.4L557.8,129.8L556.3,131.1L553.4,129.1L554.4,127.7L553.1,126.6L553.8,125.4L552.8,125.4L553.9,124.3L552.3,122.5Z"},{"n":"Montenegro","i":"ME","d":"M555.8,131.7L554.8,131.4L553.6,132.8L553.8,133.7L551.3,132.0L552.0,130.0L553.4,129.1L556.5,130.8L555.8,131.7Z"},{"n":"Kosovo","i":"XK","d":"M557.2,133.7L555.8,131.7L557.3,130.0L560.5,131.4L559.9,132.7L557.2,133.7Z"},{"n":"Trinidad and Tobago","i":"TT","d":"M328.7,220.1L330.8,219.8L330.7,221.9L327.9,222.0L328.7,220.1Z"},{"n":"S. Sudan","i":"SS","d":"M585.6,240.3L582.5,237.2L577.7,237.8L575.6,234.6L573.5,233.5L572.8,231.8L569.8,229.2L569.8,228.3L566.4,226.1L568.2,225.2L569.6,221.5L571.6,221.1L574.3,223.7L575.3,223.2L580.5,223.9L583.3,221.4L585.7,223.0L587.1,222.7L590.0,219.2L589.1,216.7L592.2,216.2L592.2,220.2L593.7,221.3L594.4,225.9L594.0,226.7L592.5,226.8L591.5,228.4L593.2,228.6L594.7,229.9L598.1,234.7L592.8,239.5L588.6,240.1L586.8,239.5L585.6,240.3Z"}];

// ============================================================================
// Admin UI Customizer & Introduction Editor Modal
// ============================================================================

let _cvWorkingDraft = null;
let _cvOriginalSnapshot = null;
let _cvActiveCustomizeTab = "style";

function _cvFocusPreviewSection(tabKey) {
  if (window.innerWidth < 1024) return;
  if (tabKey === "intro") {
    const intro = document.getElementById("cv-sec-intro");
    if (intro) {
      intro.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }
  }
  const sheet = document.getElementById("cv-sheet-container");
  if (sheet) {
    const hdr = document.querySelector(".top-app-header");
    const hdrH = hdr ? hdr.getBoundingClientRect().height : 96;
    const top = Math.max(0, window.scrollY + sheet.getBoundingClientRect().top - hdrH - 12);
    window.scrollTo({ top, behavior: "smooth" });
  }
}

function cvSwitchCustomizeTab(tabKey = "style", opts = {}) {
  const valid = ["style", "intro", "sections"].includes(tabKey) ? tabKey : "style";
  _cvActiveCustomizeTab = valid;
  const modal = document.getElementById("cv-customize-modal");
  if (!modal) return;
  modal.querySelectorAll(".cvc-tab-btn").forEach(btn => {
    const isAct = btn.dataset.cvcTab === valid;
    btn.classList.toggle("active", isAct);
    btn.setAttribute("aria-selected", isAct ? "true" : "false");
  });
  modal.querySelectorAll(".cvc-tab-pane").forEach(pane => {
    pane.classList.toggle("active", pane.dataset.cvcPane === valid);
  });
  const body = modal.querySelector(".cvc-modal-body");
  if (body) body.scrollTop = 0;
  if (!opts.skipScroll) _cvFocusPreviewSection(valid);
}
window.cvSwitchCustomizeTab = cvSwitchCustomizeTab;

const CV_THEME_META_LABELS = {
  amber: "Academic Amber (Warm SKKU)",
  sapphire: "Quantum Sapphire (Research Blue)",
  emerald: "Nanoscience Teal (Lab Green)",
  crimson: "Editorial Burgundy (Deep Accent)",
  graphite: "Graphite Monochrome (Slate)"
};

function _cvUpdateIntroCounters() {
  const bioEl = document.getElementById("cvc-intro-bio");
  const focusEl = document.getElementById("cvc-intro-focus");
  const bioCnt = document.getElementById("cvc-bio-count");
  const focusCnt = document.getElementById("cvc-focus-count");
  if (bioCnt && bioEl) {
    const n = bioEl.value.trim().length;
    bioCnt.textContent = `${n} chars`;
  }
  if (focusCnt && focusEl) {
    const tags = focusEl.value.split(/[,;]+/).map(s => s.trim()).filter(Boolean);
    focusCnt.textContent = `${tags.length} ${tags.length === 1 ? "tag" : "tags"}`;
  }
}

function _cvRenderCustomizePdfMiniBox() {
  const box = document.getElementById("cvc-pdf-mini-box");
  if (!box) return;
  const meta = STATE?.profile?.skills?._cv_pdf;
  const hasPdf = Boolean(meta && (meta.path || meta.inlineDataUrl));
  const summary = hasPdf
    ? `<div style="font-size:12px; font-weight:700; color:#0f172a;">${escapeHtml(meta.filename || "cv_document.pdf")}</div>
       <div style="font-size:11px; color:#64748b;">${_cvFormatFileSize(meta.sizeBytes || 0)} • Ready via Download CV</div>`
    : `<div style="font-size:12px; font-weight:600; color:#64748b;">No PDF CV attached yet</div>
       <div style="font-size:11px; color:#94a3b8;">Upload a .pdf file to enable Download CV</div>`;
  box.innerHTML = `
    <div style="min-width:0; flex:1 1 160px;">${summary}</div>
    <button type="button" class="btn btn-outline btn-sm" onclick="cvOpenPdfModalFromCustomizer()">📤 ${hasPdf ? "Replace / Manage" : "Upload PDF CV"}</button>
  `;
}

function cvOpenPdfModalFromCustomizer() {
  _cvOriginalSnapshot = null;
  closeModal("cv-customize-modal");
  if (typeof openUploadCvPdfModal === "function") openUploadCvPdfModal();
}
window.cvOpenPdfModalFromCustomizer = cvOpenPdfModalFromCustomizer;

function cvOpenProfileSettingsFromCustomizer() {
  _cvOriginalSnapshot = null;
  closeModal("cv-customize-modal");
  if (typeof switchTabByName === "function") switchTabByName("profile");
  window.scrollTo({ top: 0, behavior: "smooth" });
}
window.cvOpenProfileSettingsFromCustomizer = cvOpenProfileSettingsFromCustomizer;

function cvCancelCustomizeModal() {
  if (_cvOriginalSnapshot && STATE?.profile) {
    STATE.profile.bio = _cvOriginalSnapshot.bio;
    STATE.profile.research_focus = _cvOriginalSnapshot.research_focus;
    if (_cvOriginalSnapshot.ui) {
      STATE.profile.skills = { ...(STATE.profile.skills || {}), _cv_ui: JSON.parse(JSON.stringify(_cvOriginalSnapshot.ui)) };
    } else if (STATE.profile.skills) {
      const nextSkills = { ...STATE.profile.skills };
      delete nextSkills._cv_ui;
      STATE.profile.skills = nextSkills;
    }
    if (typeof renderAcademicCvSheet === "function") renderAcademicCvSheet(STATE.profile);
  }
  _cvOriginalSnapshot = null;
  closeModal("cv-customize-modal");
}
window.cvCancelCustomizeModal = cvCancelCustomizeModal;

function openCvCustomizeModal(focusPane = "") {
  if (typeof requireStrictAdminAuth === "function" && !requireStrictAdminAuth()) return;
  const modal = document.getElementById("cv-customize-modal");
  if (!modal) return;
  const wasOpen = modal.classList.contains("open");
  const prof = STATE.profile || {};
  if (!wasOpen) {
    _cvActiveCustomizeTab = focusPane === "intro" ? "intro" : "style";
    _cvOriginalSnapshot = {
      bio: prof.bio || "",
      research_focus: prof.research_focus || "",
      ui: prof.skills?._cv_ui ? JSON.parse(JSON.stringify(prof.skills._cv_ui)) : null
    };
  }
  _cvWorkingDraft = JSON.parse(JSON.stringify(getCvUiConfig(prof)));

  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ""; };
  const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };

  const bioText = String(prof.bio || "").trim() || CV_DEFAULT_BIO;
  const focusText = String(prof.research_focus || "").trim() || CV_DEFAULT_FOCUS;

  setVal("cvc-theme", _cvWorkingDraft.theme);
  setVal("cvc-header-style", _cvWorkingDraft.headerStyle);
  setVal("cvc-avatar-shape", _cvWorkingDraft.avatarShape);
  setVal("cvc-density", _cvWorkingDraft.density || "comfortable");
  setChk("cvc-enable-motion", _cvWorkingDraft.enableMotion);
  setChk("cvc-show-quicknav", _cvWorkingDraft.showQuickNav);
  setChk("cvc-show-intro", _cvWorkingDraft.showIntro);
  setChk("cvc-show-charts", _cvWorkingDraft.showCharts);
  setChk("cvc-show-kpis", _cvWorkingDraft.showKpis !== false);
  setChk("cvc-show-contact", _cvWorkingDraft.showContact !== false);
  setVal("cvc-badge", _cvWorkingDraft.customBadge);
  setVal("cvc-intro-heading", _cvWorkingDraft.introHeading);
  setVal("cvc-intro-subtitle", _cvWorkingDraft.introSubtitle);
  setVal("cvc-intro-bio", bioText);
  setVal("cvc-intro-focus", focusText);
  setVal("cvc-intro-highlights", (_cvWorkingDraft.introHighlights || []).join("\n"));

  _cvRenderSectionOrderEditor();
  _cvSyncPaletteSwatches(_cvWorkingDraft.theme);
  _cvUpdateIntroCounters();
  _cvRenderCustomizePdfMiniBox();
  document.body.classList.add("cv-customizing-open");
  modal.classList.add("open");
  cvSwitchCustomizeTab(focusPane === "intro" ? "intro" : (_cvActiveCustomizeTab || "style"), { skipScroll: true });

  if (focusPane === "intro") {
    _cvFocusPreviewSection("intro");
    document.getElementById("cvc-intro-bio")?.focus();
  }
}
window.openCvCustomizeModal = openCvCustomizeModal;

function _cvSyncPaletteSwatches(themeKey) {
  const pal = CV_THEME_PALETTES[themeKey] || CV_THEME_PALETTES.amber;
  document.querySelectorAll("#cvc-palette-swatches .cvc-swatch").forEach(btn => {
    const active = btn.dataset.cvTheme === themeKey;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-checked", active ? "true" : "false");
  });
  const dot = document.querySelector("#cvc-active-theme-pill .cvc-active-theme-dot");
  const lbl = document.getElementById("cvc-active-theme-label");
  if (dot) dot.style.background = pal.accent || "#b45309";
  if (lbl) lbl.textContent = CV_THEME_META_LABELS[themeKey] || pal.label || themeKey;
}

function cvSelectThemeSwatch(themeKey) {
  if (!_cvWorkingDraft) _cvWorkingDraft = getCvUiConfig(STATE.profile);
  _cvWorkingDraft.theme = themeKey;
  const sel = document.getElementById("cvc-theme");
  if (sel) sel.value = themeKey;
  _cvSyncPaletteSwatches(themeKey);
  cvPreviewCustomizeDraft();
}
window.cvSelectThemeSwatch = cvSelectThemeSwatch;

function _cvRenderSectionOrderEditor() {
  const listEl = document.getElementById("cvc-section-order-list");
  if (!listEl || !_cvWorkingDraft) return;
  const hidden = new Set(_cvWorkingDraft.hiddenSections || []);
  listEl.innerHTML = _cvWorkingDraft.sectionOrder.map((key, idx) => {
    const visible = !hidden.has(key);
    return `
    <div class="cvc-order-row ${visible ? "" : "is-hidden-sec"}">
      <label style="display:flex; align-items:center; gap:7px; cursor:pointer; font-size:11.5px; font-weight:600; color:#1e293b; flex:1; margin:0; min-width:0;">
        <input type="checkbox" ${visible ? "checked" : ""} onchange="cvToggleSectionVisibility('${key}', this.checked)" />
        <span class="cvc-order-num">${idx + 1}</span>
        <span style="line-height:1.25; white-space:normal; word-break:break-word;">${escapeHtml(CV_SECTION_LABELS[key] || key)}</span>
      </label>
      <div style="display:flex; gap:3px; align-items:center; flex-shrink:0;">
        ${visible ? "" : `<span style="font-size:10px; font-weight:700; color:#64748b; padding:1px 5px; border-radius:999px; background:#e2e8f0;">Hidden</span>`}
        <button type="button" class="btn btn-outline btn-sm cvc-order-move-btn" title="Move section up" ${idx === 0 ? "disabled" : ""} onclick="cvMoveSectionOrder(${idx}, -1)">▲</button>
        <button type="button" class="btn btn-outline btn-sm cvc-order-move-btn" title="Move section down" ${idx === _cvWorkingDraft.sectionOrder.length - 1 ? "disabled" : ""} onclick="cvMoveSectionOrder(${idx}, 1)">▼</button>
      </div>
    </div>
  `;
  }).join("");
}

function cvToggleSectionVisibility(key, isShown) {
  if (!_cvWorkingDraft) return;
  const set = new Set(_cvWorkingDraft.hiddenSections || []);
  if (isShown) set.delete(key); else set.add(key);
  _cvWorkingDraft.hiddenSections = [...set];
  if (key === "intro") {
    _cvWorkingDraft.showIntro = isShown;
    const chk = document.getElementById("cvc-show-intro");
    if (chk) chk.checked = isShown;
  }
  if (key === "timeline_charts") {
    _cvWorkingDraft.showCharts = isShown;
    const chk = document.getElementById("cvc-show-charts");
    if (chk) chk.checked = isShown;
  }
  cvPreviewCustomizeDraft();
}
window.cvToggleSectionVisibility = cvToggleSectionVisibility;

function cvMoveSectionOrder(idx, dir) {
  if (!_cvWorkingDraft) return;
  const arr = _cvWorkingDraft.sectionOrder;
  const target = idx + dir;
  if (target < 0 || target >= arr.length) return;
  [arr[idx], arr[target]] = [arr[target], arr[idx]];
  _cvRenderSectionOrderEditor();
  cvPreviewCustomizeDraft();
}
window.cvMoveSectionOrder = cvMoveSectionOrder;

function _cvCollectDraftIntoProfile(prof) {
  const gVal = id => document.getElementById(id)?.value ?? "";
  const gChk = id => Boolean(document.getElementById(id)?.checked);
  if (!_cvWorkingDraft) _cvWorkingDraft = getCvUiConfig(prof);

  _cvWorkingDraft.theme = gVal("cvc-theme") || _cvWorkingDraft.theme || "amber";
  _cvWorkingDraft.headerStyle = gVal("cvc-header-style") || "hero";
  _cvWorkingDraft.avatarShape = gVal("cvc-avatar-shape") || "portrait";
  _cvWorkingDraft.density = gVal("cvc-density") || "comfortable";
  _cvWorkingDraft.enableMotion = gChk("cvc-enable-motion");
  _cvWorkingDraft.showQuickNav = gChk("cvc-show-quicknav");
  _cvWorkingDraft.showIntro = gChk("cvc-show-intro");
  _cvWorkingDraft.showCharts = gChk("cvc-show-charts");
  _cvWorkingDraft.showKpis = gChk("cvc-show-kpis");
  _cvWorkingDraft.showContact = gChk("cvc-show-contact");
  const hSet = new Set(_cvWorkingDraft.hiddenSections || []);
  if (_cvWorkingDraft.showIntro) hSet.delete("intro"); else hSet.add("intro");
  if (_cvWorkingDraft.showCharts) hSet.delete("timeline_charts"); else hSet.add("timeline_charts");
  _cvWorkingDraft.hiddenSections = [...hSet];

  _cvWorkingDraft.customBadge = gVal("cvc-badge").trim();
  _cvWorkingDraft.introHeading = gVal("cvc-intro-heading").trim() || CV_DEFAULT_UI.introHeading;
  _cvWorkingDraft.introSubtitle = gVal("cvc-intro-subtitle").trim();
  _cvWorkingDraft.introHighlights = gVal("cvc-intro-highlights").split(/\r?\n/).map(s => s.trim()).filter(Boolean);

  prof.bio = gVal("cvc-intro-bio").trim() || prof.bio || CV_DEFAULT_BIO;
  prof.research_focus = gVal("cvc-intro-focus").trim() || prof.research_focus || CV_DEFAULT_FOCUS;
  prof.skills = { ...(prof.skills || {}), _cv_ui: { ..._cvWorkingDraft } };
  _cvSyncPaletteSwatches(_cvWorkingDraft.theme);
  _cvUpdateIntroCounters();
}

function cvPreviewCustomizeDraft() {
  if (!STATE.profile) return;
  _cvCollectDraftIntoProfile(STATE.profile);
  _cvRenderSectionOrderEditor();
  renderAcademicCvSheet(STATE.profile);
}
window.cvPreviewCustomizeDraft = cvPreviewCustomizeDraft;

function cvResetDefaultUiConfig() {
  _cvWorkingDraft = JSON.parse(JSON.stringify(CV_DEFAULT_UI));
  if (STATE.profile?.skills) {
    STATE.profile.skills = { ...STATE.profile.skills, _cv_ui: _cvWorkingDraft };
  }
  openCvCustomizeModal();
  renderAcademicCvSheet(STATE.profile);
  if (typeof showToast === "function") showToast("Reset CV appearance & section order to defaults (click Save to persist).", "info");
}
window.cvResetDefaultUiConfig = cvResetDefaultUiConfig;

async function saveCvCustomizeModal() {
  if (typeof requireStrictAdminAuth === "function" && !requireStrictAdminAuth()) return;
  if (!STATE.profile) return;
  _cvCollectDraftIntoProfile(STATE.profile);

  // Sync mirrored inputs in Profile Settings tab so persistProfileState() captures them reliably
  const bioInp = document.getElementById("prof-bio");
  const focusInp = document.getElementById("prof-focus");
  if (bioInp) bioInp.value = STATE.profile.bio || "";
  if (focusInp) focusInp.value = STATE.profile.research_focus || "";

  _cvOriginalSnapshot = null;
  closeModal("cv-customize-modal");
  renderAcademicCvSheet(STATE.profile);
  if (typeof persistProfileState === "function") await persistProfileState();
  if (typeof showToast === "function") showToast("Saved Academic CV Appearance, Introduction & Layout!", "success");
}
window.saveCvCustomizeModal = saveCvCustomizeModal;

// ============================================================================
// Downloadable PDF CV Attachment, Admin Upload & Multi-Backend Persistence
// ============================================================================

let _cvPendingPdfUpload = null;

function _cvFormatFileSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function _cvSanitizePdfFilename(rawName, fallbackBase = "Vu_Tien_Lam_CV") {
  let name = String(rawName || "").trim().replace(/[\\/:*?"<>|]+/g, "_");
  if (!name) name = fallbackBase;
  if (!/\.pdf$/i.test(name)) name += ".pdf";
  return name;
}

function _cvIsValidPdfBytes(bytes) {
  if (!bytes || bytes.length < 8) return false;
  const limit = Math.min(bytes.length - 5, 32);
  for (let i = 0; i <= limit; i++) {
    if (bytes[i] === 0x25 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46 && bytes[i + 4] === 0x2d) {
      return true; // "%PDF-"
    }
  }
  return false;
}

function _cvBytesToBase64(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function _cvBase64ToBytes(b64) {
  const raw = atob(String(b64 || "").replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, ""));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function _cvIdbOpenVault() {
  return new Promise(resolve => {
    try {
      if (!window.indexedDB) return resolve(null);
      const req = indexedDB.open("MatSciCvPdfVault", 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("files")) db.createObjectStore("files");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

async function _cvIdbSavePdf(record) {
  const db = await _cvIdbOpenVault();
  if (!db) return false;
  return new Promise(resolve => {
    try {
      const tx = db.transaction("files", "readwrite");
      tx.objectStore("files").put(record, "cv_document_pdf");
      tx.oncomplete = () => { try { db.close(); } catch (_) {} resolve(true); };
      tx.onerror = () => { try { db.close(); } catch (_) {} resolve(false); };
    } catch (_) {
      resolve(false);
    }
  });
}

async function _cvIdbLoadPdf() {
  const db = await _cvIdbOpenVault();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction("files", "readonly");
      const req = tx.objectStore("files").get("cv_document_pdf");
      req.onsuccess = () => { try { db.close(); } catch (_) {} resolve(req.result || null); };
      req.onerror = () => { try { db.close(); } catch (_) {} resolve(null); };
    } catch (_) {
      resolve(null);
    }
  });
}

async function _cvIdbDeletePdf() {
  const db = await _cvIdbOpenVault();
  if (!db) return false;
  return new Promise(resolve => {
    try {
      const tx = db.transaction("files", "readwrite");
      tx.objectStore("files").delete("cv_document_pdf");
      tx.oncomplete = () => { try { db.close(); } catch (_) {} resolve(true); };
      tx.onerror = () => { try { db.close(); } catch (_) {} resolve(false); };
    } catch (_) {
      resolve(false);
    }
  });
}

function _cvSyncDownloadBtnState(prof) {
  const btn = document.getElementById("cv-download-pdf-btn");
  if (!btn) return;
  const meta = prof?.skills?._cv_pdf;
  if (meta && (meta.path || meta.inlineDataUrl)) {
    const fn = meta.filename || "CV.pdf";
    const sz = meta.sizeBytes ? ` (${_cvFormatFileSize(meta.sizeBytes)})` : "";
    btn.title = `Download attached PDF CV: ${fn}${sz}`;
    btn.textContent = "📥 Download CV";
  } else {
    btn.title = "Download uploaded PDF CV file";
    btn.textContent = "📥 Download CV";
  }
}

function _cvRenderCurrentPdfBox() {
  const box = document.getElementById("cvp-current-box");
  if (!box) return;
  const meta = STATE?.profile?.skills?._cv_pdf;
  if (!meta || (!meta.path && !meta.inlineDataUrl)) {
    box.innerHTML = `<div style="font-size:12.5px; color:#64748b;">No PDF CV is currently attached. Upload a <code>.pdf</code> file below so visitors can download it via <strong>Download CV</strong>.</div>`;
    return;
  }
  const dt = meta.uploadedAt ? new Date(meta.uploadedAt).toLocaleString() : "Attached";
  const modeLabel = meta.inlineDataUrl ? "Embedded Cloud Copy" : "Hosted Repository PDF (cv_document.pdf)";
  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
      <div>
        <div style="font-size:12.5px; font-weight:800; color:#0f172a;">📄 ${escapeHtml(meta.filename || "cv_document.pdf")}</div>
        <div style="font-size:11.5px; color:#475569; margin-top:2px;">
          ${_cvFormatFileSize(meta.sizeBytes || 0)} • ${escapeHtml(modeLabel)} • Updated ${escapeHtml(dt)}
        </div>
      </div>
      <div style="display:flex; gap:6px;">
        <button type="button" class="btn btn-outline btn-sm" onclick="downloadUploadedCvPdf()">📥 Download</button>
        <button type="button" class="btn btn-danger btn-sm" onclick="removeUploadedCvPdf()">🗑️ Remove</button>
      </div>
    </div>
  `;
}

function _cvSetUploadStatus(msg, tone = "info") {
  const el = document.getElementById("cvp-status");
  if (!el) return;
  if (!msg) {
    el.style.display = "none";
    el.textContent = "";
    return;
  }
  const styles = {
    info: { bg: "#eff6ff", border: "#bfdbfe", color: "#1e40af" },
    success: { bg: "#ecfdf5", border: "#a7f3d0", color: "#065f46" },
    warn: { bg: "#fffbeb", border: "#fde68a", color: "#92400e" },
    error: { bg: "#fef2f2", border: "#fecaca", color: "#991b1b" }
  };
  const st = styles[tone] || styles.info;
  el.style.display = "block";
  el.style.background = st.bg;
  el.style.border = `1px solid ${st.border}`;
  el.style.color = st.color;
  el.textContent = msg;
}

async function _cvAcceptPickedPdfFile(file) {
  if (!file) return;
  _cvSetUploadStatus("");
  const maxBytes = 25 * 1024 * 1024;
  if (file.size <= 0) {
    _cvSetUploadStatus("Selected file is empty.", "error");
    return;
  }
  if (file.size > maxBytes) {
    _cvSetUploadStatus(`File is too large (${_cvFormatFileSize(file.size)}). Maximum allowed size is 25 MB.`, "error");
    return;
  }
  const isPdfExtOrMime = /\.pdf$/i.test(file.name || "") || /application\/pdf/i.test(file.type || "");
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (!isPdfExtOrMime && !_cvIsValidPdfBytes(bytes)) {
    _cvSetUploadStatus("Please select a valid PDF document (.pdf).", "error");
    return;
  }
  if (!_cvIsValidPdfBytes(bytes)) {
    _cvSetUploadStatus("File does not have a valid %PDF- document header.", "error");
    return;
  }

  const cleanName = _cvSanitizePdfFilename(file.name);
  _cvPendingPdfUpload = { filename: cleanName, bytes, sizeBytes: bytes.length };

  const pickedEl = document.getElementById("cvp-picked-info");
  if (pickedEl) {
    pickedEl.style.display = "block";
    pickedEl.innerHTML = `✅ Ready to upload: <strong>${escapeHtml(cleanName)}</strong> (${_cvFormatFileSize(bytes.length)})`;
  }
  const fnInput = document.getElementById("cvp-filename");
  if (fnInput) fnInput.value = cleanName;
}

function cvHandlePdfFileSelected(evt) {
  const file = evt?.target?.files?.[0];
  if (file) _cvAcceptPickedPdfFile(file);
}
window.cvHandlePdfFileSelected = cvHandlePdfFileSelected;

function cvHandlePdfDrop(evt) {
  evt.preventDefault();
  document.getElementById("cvp-dropzone")?.classList.remove("dragover");
  const file = evt?.dataTransfer?.files?.[0];
  if (file) _cvAcceptPickedPdfFile(file);
}
window.cvHandlePdfDrop = cvHandlePdfDrop;

function openUploadCvPdfModal() {
  if (typeof requireStrictAdminAuth === "function" && !requireStrictAdminAuth()) return;
  _cvPendingPdfUpload = null;
  const inp = document.getElementById("cvp-file-input");
  if (inp) inp.value = "";
  const pickedEl = document.getElementById("cvp-picked-info");
  if (pickedEl) pickedEl.style.display = "none";
  _cvSetUploadStatus("");
  _cvRenderCurrentPdfBox();

  const meta = STATE?.profile?.skills?._cv_pdf;
  const defaultBase = String(STATE?.profile?.full_name || "Vu_Tien_Lam").trim().replace(/[^A-Za-z0-9_-]+/g, "_");
  const fnInput = document.getElementById("cvp-filename");
  if (fnInput) fnInput.value = meta?.filename || `${defaultBase}_CV.pdf`;

  document.getElementById("cv-pdf-upload-modal")?.classList.add("open");
}
window.openUploadCvPdfModal = openUploadCvPdfModal;

async function _cvPushFilesAtomicToGitHub(repoFiles, message, token) {
  const repo = "tienlamvu/lamreseach";
  const branch = "main";
  const headers = {
    "Authorization": `token ${token}`,
    "Accept": "application/vnd.github.v3+json",
    "Content-Type": "application/json"
  };

  // Create blobs cleanly (deduplicate identical base64 payloads)
  const blobCache = new Map();
  const treeEntries = [];
  for (const item of repoFiles) {
    if (item.delete) {
      treeEntries.push({ path: item.path, mode: "100644", type: "blob", sha: null });
      continue;
    }
    let bsha = blobCache.get(item.contentBase64);
    if (!bsha) {
      const bRes = await fetch(`https://api.github.com/repos/${repo}/git/blobs`, {
        method: "POST",
        headers,
        body: JSON.stringify({ content: item.contentBase64, encoding: "base64" })
      });
      if (!bRes.ok) {
        const err = await bRes.json().catch(() => ({}));
        throw new Error(err.message || `GitHub blob upload failed (${bRes.status})`);
      }
      const bData = await bRes.json();
      bsha = bData.sha;
      blobCache.set(item.contentBase64, bsha);
    }
    treeEntries.push({ path: item.path, mode: "100644", type: "blob", sha: bsha });
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const refRes = await fetch(`https://api.github.com/repos/${repo}/git/ref/heads/${branch}?_t=${Date.now()}`, { headers, cache: "no-store" });
    if (!refRes.ok) throw new Error(`GitHub ref fetch failed (${refRes.status})`);
    const refJson = await refRes.json();
    const parentSha = refJson.object.sha;

    const commitRes = await fetch(`https://api.github.com/repos/${repo}/git/commits/${parentSha}`, { headers, cache: "no-store" });
    if (!commitRes.ok) throw new Error(`GitHub commit fetch failed (${commitRes.status})`);
    const commitJson = await commitRes.json();
    const baseTreeSha = commitJson.tree.sha;

    const treeRes = await fetch(`https://api.github.com/repos/${repo}/git/trees`, {
      method: "POST",
      headers,
      body: JSON.stringify({ base_tree: baseTreeSha, tree: treeEntries })
    });
    if (!treeRes.ok) throw new Error(`GitHub tree create failed (${treeRes.status})`);
    const treeJson = await treeRes.json();

    const newCommitRes = await fetch(`https://api.github.com/repos/${repo}/git/commits`, {
      method: "POST",
      headers,
      body: JSON.stringify({ message, tree: treeJson.sha, parents: [parentSha] })
    });
    if (!newCommitRes.ok) throw new Error(`GitHub commit create failed (${newCommitRes.status})`);
    const newCommitJson = await newCommitRes.json();

    const patchRes = await fetch(`https://api.github.com/repos/${repo}/git/refs/heads/${branch}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ sha: newCommitJson.sha, force: false })
    });
    if (patchRes.ok) return newCommitJson.sha;
    if (patchRes.status !== 409 && patchRes.status !== 422) {
      const err = await patchRes.json().catch(() => ({}));
      throw new Error(err.message || `GitHub branch update failed (${patchRes.status})`);
    }
  }
  throw new Error("GitHub branch update conflict after retries");
}

async function saveUploadedCvPdf() {
  if (typeof requireStrictAdminAuth === "function" && !requireStrictAdminAuth()) return;
  if (!_cvPendingPdfUpload) {
    _cvSetUploadStatus("Please choose a .pdf file first.", "warn");
    return;
  }
  const btn = document.getElementById("cvp-submit-btn");
  const prevText = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "⏳ Uploading..."; }

  try {
    const fnInp = document.getElementById("cvp-filename");
    const chosenName = _cvSanitizePdfFilename(fnInp?.value || _cvPendingPdfUpload.filename);
    const b64 = _cvBytesToBase64(_cvPendingPdfUpload.bytes);
    const version = Date.now();
    const uploadedAt = new Date().toISOString();
    const sizeBytes = _cvPendingPdfUpload.sizeBytes;

    // Cache locally in IndexedDB immediately so this browser can download right away
    await _cvIdbSavePdf({ version, filename: chosenName, sizeBytes, base64: b64 });

    let meta = {
      filename: chosenName,
      sizeBytes,
      uploadedAt,
      path: "cv_document.pdf",
      version
    };

    const isStatic = typeof STATIC_MODE !== "undefined" ? Boolean(STATIC_MODE) : true;
    if (!isStatic) {
      _cvSetUploadStatus("Saving PDF CV to server & database...", "info");
      const resp = await fetch("/api/profile/cv-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: chosenName, content_base64: b64, version, uploaded_at: uploadedAt })
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.detail || `Server upload failed (${resp.status})`);
      }
      const data = await resp.json();
      if (data?.cv_pdf) meta = data.cv_pdf;
      STATE.profile.skills = { ...(STATE.profile.skills || {}), _cv_pdf: meta };
      if (typeof loadAllData === "function") await loadAllData();
    } else {
      const ghToken = (localStorage.getItem("matsci_github_token") || (typeof getBuiltInCloudToken === "function" ? getBuiltInCloudToken() : "") || "").trim();
      let pushedRepo = false;
      if (ghToken) {
        try {
          _cvSetUploadStatus("Uploading PDF CV to GitHub repository...", "info");
          await _cvPushFilesAtomicToGitHub([
            { path: "cv_document.pdf", contentBase64: b64 },
            { path: "frontend/cv_document.pdf", contentBase64: b64 }
          ], `Upload CV PDF: ${chosenName}`, ghToken);
          pushedRepo = true;
        } catch (ghErr) {
          console.warn("GitHub PDF push warning:", ghErr);
        }
      }
      if (!pushedRepo && sizeBytes <= 1800 * 1024) {
        meta.inlineDataUrl = `data:application/pdf;base64,${b64}`;
      }
      STATE.profile.skills = { ...(STATE.profile.skills || {}), _cv_pdf: meta };
      if (typeof persistProfileState === "function") await persistProfileState();
    }

    _cvPendingPdfUpload = null;
    _cvSyncDownloadBtnState(STATE.profile);
    _cvRenderCurrentPdfBox();
    closeModal("cv-pdf-upload-modal");
    if (typeof showToast === "function") {
      showToast(`📄 Uploaded PDF CV: ${chosenName} (${_cvFormatFileSize(sizeBytes)})`, "success");
    }
  } catch (err) {
    console.error("saveUploadedCvPdf error:", err);
    _cvSetUploadStatus(`Upload failed: ${err.message}`, "error");
    if (typeof showToast === "function") showToast(`Failed to upload PDF CV: ${err.message}`, "error");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = prevText || "📤 Upload & Publish PDF CV"; }
  }
}
window.saveUploadedCvPdf = saveUploadedCvPdf;

async function removeUploadedCvPdf() {
  if (typeof requireStrictAdminAuth === "function" && !requireStrictAdminAuth()) return;
  if (!confirm("Remove the currently attached downloadable PDF CV?")) return;

  await _cvIdbDeletePdf();
  const isStatic = typeof STATIC_MODE !== "undefined" ? Boolean(STATIC_MODE) : true;
  try {
    if (!isStatic) {
      const resp = await fetch("/api/profile/cv-pdf", { method: "DELETE" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      if (STATE.profile?.skills) delete STATE.profile.skills._cv_pdf;
      if (typeof loadAllData === "function") await loadAllData();
    } else {
      if (STATE.profile?.skills) {
        const nextSkills = { ...STATE.profile.skills };
        delete nextSkills._cv_pdf;
        STATE.profile.skills = nextSkills;
      }
      if (typeof persistProfileState === "function") await persistProfileState();
      const ghToken = (localStorage.getItem("matsci_github_token") || (typeof getBuiltInCloudToken === "function" ? getBuiltInCloudToken() : "") || "").trim();
      if (ghToken) {
        _cvPushFilesAtomicToGitHub([
          { path: "cv_document.pdf", delete: true },
          { path: "frontend/cv_document.pdf", delete: true }
        ], "Remove CV PDF attachment", ghToken).catch(() => {});
      }
    }
    _cvSyncDownloadBtnState(STATE.profile);
    _cvRenderCurrentPdfBox();
    if (typeof showToast === "function") showToast("Removed attached PDF CV.", "info");
  } catch (err) {
    if (typeof showToast === "function") showToast(`Could not remove PDF CV: ${err.message}`, "error");
  }
}
window.removeUploadedCvPdf = removeUploadedCvPdf;

async function downloadUploadedCvPdf() {
  const btn = document.getElementById("cv-download-pdf-btn");
  const prevTxt = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "⏳ Downloading..."; }

  try {
    const meta = STATE?.profile?.skills?._cv_pdf || null;
    const downloadName = _cvSanitizePdfFilename(
      meta?.filename || `${String(STATE?.profile?.full_name || "Vu_Tien_Lam").trim().replace(/[^A-Za-z0-9_-]+/g, "_")}_CV`
    );
    let pdfBytes = null;

    // 1. Fast local IndexedDB cache if matching active version (or if no metadata version)
    const idbRec = await _cvIdbLoadPdf();
    if (idbRec?.base64 && (!meta?.version || idbRec.version === meta.version)) {
      const candidate = _cvBase64ToBytes(idbRec.base64);
      if (_cvIsValidPdfBytes(candidate)) pdfBytes = candidate;
    }

    // 2. Inline data URL fallback (stored inside data.json / localStorage when uploaded offline)
    if (!pdfBytes && meta?.inlineDataUrl) {
      const candidate = _cvBase64ToBytes(meta.inlineDataUrl);
      if (_cvIsValidPdfBytes(candidate)) pdfBytes = candidate;
    }

    // 3. Static / Backend URL candidates + Raw GitHub fallback during CDN propagation
    if (!pdfBytes) {
      const v = encodeURIComponent(String(meta?.version || "1"));
      const urls = [
        `./cv_document.pdf?v=${v}`,
        `/static/cv_document.pdf?v=${v}`,
        `./frontend/cv_document.pdf?v=${v}`
      ];
      if (meta?.path) {
        urls.push(`https://raw.githubusercontent.com/tienlamvu/lamreseach/main/frontend/cv_document.pdf?v=${v}`);
      }
      for (const u of urls) {
        try {
          const r = await fetch(u, { cache: "no-store" });
          if (!r.ok) continue;
          const buf = await r.arrayBuffer();
          const candidate = new Uint8Array(buf);
          if (_cvIsValidPdfBytes(candidate)) {
            pdfBytes = candidate;
            break;
          }
        } catch (_) {}
      }
    }

    if (!pdfBytes) {
      const isAdminNow = Boolean(STATE?.auth?.isAdmin);
      if (isAdminNow && confirm("No PDF CV file has been uploaded yet.\n\nWould you like to upload a PDF CV now?")) {
        openUploadCvPdfModal();
      } else if (typeof showToast === "function") {
        showToast("No downloadable PDF CV has been uploaded yet.", "warn");
      }
      return;
    }

    const blob = new Blob([pdfBytes], { type: "application/pdf" });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = downloadName;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
    if (typeof showToast === "function") showToast(`📥 Downloading ${downloadName}`, "success");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = prevTxt || "📥 Download CV"; }
  }
}
window.downloadUploadedCvPdf = downloadUploadedCvPdf;
