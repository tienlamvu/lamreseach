// ============================================================================
// Academic CV Studio v292 — Interactive Timeline Charts, Introduction Profile,
// Mouse-Follow Spotlight & Motion Effects, and Admin Visual Customizer
// ============================================================================

const CV_THEME_PALETTES = {
  amber: {
    name: "Academic Amber",
    accent: "#b45309",
    accentSoft: "#fef3c7",
    accentDark: "#78350f",
    heroBg: "linear-gradient(135deg, #2b221c 0%, #4a3525 55%, #6b4423 100%)",
    glowRgba: "rgba(217, 119, 6, 0.16)",
    chartBar: "#d97706",
    chartLine: "#0f766e"
  },
  sapphire: {
    name: "Quantum Sapphire",
    accent: "#1d4ed8",
    accentSoft: "#dbeafe",
    accentDark: "#1e3a8a",
    heroBg: "linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #1e40af 100%)",
    glowRgba: "rgba(37, 99, 235, 0.16)",
    chartBar: "#2563eb",
    chartLine: "#0d9488"
  },
  emerald: {
    name: "Nanoscience Teal",
    accent: "#0f766e",
    accentSoft: "#ccfbf1",
    accentDark: "#134e4a",
    heroBg: "linear-gradient(135deg, #062825 0%, #0f3f3a 55%, #0f766e 100%)",
    glowRgba: "rgba(13, 148, 136, 0.16)",
    chartBar: "#0d9488",
    chartLine: "#d97706"
  },
  crimson: {
    name: "Editorial Burgundy",
    accent: "#991b1b",
    accentSoft: "#fee2e2",
    accentDark: "#7f1d1d",
    heroBg: "linear-gradient(135deg, #271216 0%, #4c1d24 55%, #881337 100%)",
    glowRgba: "rgba(190, 24, 93, 0.15)",
    chartBar: "#be123c",
    chartLine: "#b45309"
  },
  graphite: {
    name: "Graphite Monochrome",
    accent: "#334155",
    accentSoft: "#e2e8f0",
    accentDark: "#0f172a",
    heroBg: "linear-gradient(135deg, #090d16 0%, #1e293b 60%, #334155 100%)",
    glowRgba: "rgba(71, 85, 105, 0.15)",
    chartBar: "#334155",
    chartLine: "#b45309"
  }
};

const CV_DEFAULT_UI = {
  theme: "amber",
  headerStyle: "hero",       // "hero" | "editorial" | "split"
  avatarShape: "portrait",   // "portrait" | "circle" | "hidden"
  enableMotion: true,
  showQuickNav: true,
  showIntro: true,
  showCharts: true,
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
  timeline_charts: "Career Roadmap & Analytics",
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

function initCvInteractiveEffects() {
  const sheet = document.getElementById("cv-sheet-container");
  if (!sheet) return;
  const prof = typeof STATE !== "undefined" ? STATE.profile : null;
  const cfg = getCvUiConfig(prof);
  const motionOn = cfg.enableMotion !== false && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  sheet.classList.toggle("cv-motion-off", !motionOn);

  if (motionOn) {
    _cvAnimateNumbers(sheet);
  }

  // Reveal-on-scroll observer (safe: immediately marks elements already inside viewport visible)
  if (_cvScrollObs) {
    _cvScrollObs.disconnect();
    _cvScrollObs = null;
  }
  const reveals = Array.from(sheet.querySelectorAll(".cv-reveal"));
  if (!motionOn || typeof IntersectionObserver === "undefined") {
    reveals.forEach(el => el.classList.add("cv-in-view"));
  } else {
    _cvScrollObs = new IntersectionObserver(entries => {
      entries.forEach(ent => {
        if (ent.isIntersecting) {
          ent.target.classList.add("cv-in-view");
          _cvScrollObs?.unobserve(ent.target);
        }
      });
    }, { threshold: 0.06, rootMargin: "0px 0px -30px 0px" });

    reveals.forEach((el, idx) => {
      el.style.transitionDelay = `${Math.min(idx % 6, 4) * 45}ms`;
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight + 60) {
        el.classList.add("cv-in-view");
      } else {
        _cvScrollObs.observe(el);
      }
    });
  }

  // Delegated cursor-follow spotlight & subtle 3D tilt (zero cost when idle)
  if (!_cvMotionBound) {
    _cvMotionBound = true;
    sheet.addEventListener("pointermove", e => {
      if (sheet.classList.contains("cv-motion-off")) return;
      const card = e.target.closest(".cv-tilt-enabled, .cv-glow-card, .cv-hero-card, .cv-chart-card, .cv-tl-card");
      if (!card) return;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      card.style.setProperty("--cv-mx", `${x.toFixed(1)}px`);
      card.style.setProperty("--cv-my", `${y.toFixed(1)}px`);

      if (card.classList.contains("cv-tilt-enabled")) {
        const px = (x / rect.width - 0.5) * 2;
        const py = (y / rect.height - 0.5) * 2;
        card.style.setProperty("--cv-rx", `${(-py * 3.2).toFixed(2)}deg`);
        card.style.setProperty("--cv-ry", `${(px * 3.2).toFixed(2)}deg`);
      }
      const parentHero = card.closest(".cv-hero-card");
      if (parentHero && parentHero !== card) {
        const pr = parentHero.getBoundingClientRect();
        parentHero.style.setProperty("--cv-mx", `${(e.clientX - pr.left).toFixed(1)}px`);
        parentHero.style.setProperty("--cv-my", `${(e.clientY - pr.top).toFixed(1)}px`);
      }
    }, { passive: true });

    sheet.addEventListener("pointerout", e => {
      const card = e.target.closest(".cv-tilt-enabled");
      if (card && !card.contains(e.relatedTarget)) {
        card.style.setProperty("--cv-rx", "0deg");
        card.style.setProperty("--cv-ry", "0deg");
      }
    }, { passive: true });
  }

  // Scrollspy for sticky CV section navigation bar & progress bar
  if (!_cvScrollSpyBound) {
    _cvScrollSpyBound = true;
    window.addEventListener("scroll", () => {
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
      document.querySelectorAll("#cv-quick-nav .cv-nav-pill").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.cvTarget === activeId);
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

  // Set CSS theme variables scoped cleanly to #cv-sheet-container
  container.style.setProperty("--cv-accent", pal.accent);
  container.style.setProperty("--cv-accent-soft", pal.accentSoft);
  container.style.setProperty("--cv-accent-dark", pal.accentDark);
  container.style.setProperty("--cv-hero-bg", pal.heroBg);
  container.style.setProperty("--cv-glow", pal.glowRgba);

  const visibleOrder = cfg.sectionOrder.filter(k => {
    if (cfg.hiddenSections.includes(k)) return false;
    if (k === "intro" && !cfg.showIntro) return false;
    if (k === "timeline_charts" && !cfg.showCharts) return false;
    return true;
  });

  const navLabels = {
    intro: "👤 Introduction",
    timeline_charts: "📊 Timeline & Charts",
    education: "🎓 Education",
    experiences: "🔬 Appointments",
    skills: "⚡ Skills",
    publications: `📚 Publications (${pubList.length})`,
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
        ${isAdmin ? `<button type="button" class="cv-nav-pill cv-nav-admin-pill owner-only-btn" onclick="openCvCustomizeModal()">🎨 Customize UI</button>` : ""}
      </div>
    </div>
  ` : "";

  const isClassicHdr = cfg.headerStyle === "editorial";
  const avatarHtml = cfg.avatarShape === "hidden" ? "" : `
    <div class="cv-avatar-wrap cv-tilt-enabled">
      <img src="profile_photo.jpg" alt="${escapeHtml(prof.full_name || "Vu Tien Lam")}"
        class="cv-avatar-img ${cfg.avatarShape === "circle" ? "cv-avatar-circle" : ""}"
        onerror="if(this.src.indexOf('/static/')===-1){this.src='/static/profile_photo.jpg';}else{this.parentElement.style.display='none';}" />
    </div>
  `;

  const headerHtml = `
    <div class="cv-hero-card cv-header-block cv-header-${cfg.headerStyle} cv-reveal cv-in-view">
      ${avatarHtml}
      <div style="flex:1; min-width:250px;">
        ${cfg.customBadge ? `<div class="cv-hero-status-pill">${escapeHtml(cfg.customBadge)}</div>` : ""}
        <div class="cv-name">${escapeHtml(prof.full_name || "Vu Tien Lam")}</div>
        <div class="cv-role">${escapeHtml(prof.title_role || "Ph.D. Researcher in Materials Science & Engineering")}</div>
        <div class="cv-affil">${escapeHtml(prof.affiliation || "Sungkyunkwan University (SKKU)")}${prof.advisor ? ` • Advisor: <strong>${escapeHtml(prof.advisor)}</strong>` : ""}</div>
        <div class="cv-hero-kpi-strip">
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
          </div>
          ${prof.orcid_id ? `<a href="https://orcid.org/${encodeURIComponent(prof.orcid_id)}" target="_blank" rel="noopener" class="cv-orcid-chip">🟢 ORCID: ${escapeHtml(prof.orcid_id)} ↗</a>` : ""}
        </div>
      </div>

      <div class="cv-contact-box cv-glow-card ${isClassicHdr ? "" : "cv-contact-glass"}">
        <div class="cv-contact-line" title="Click to copy email" style="cursor:pointer;" onclick="cvCopyContactChip('${escapeHtml(prof.email || OWNER_GOOGLE_EMAIL)}', 'Email')"><span class="cv-contact-ico">📧</span> <span class="cv-contact-val">${escapeHtml(prof.email || OWNER_GOOGLE_EMAIL)}</span></div>
        <div class="cv-contact-line"><span class="cv-contact-ico">📞</span> <span class="cv-contact-val">${escapeHtml(prof.phone || "+82-10-0000-0000")}</span></div>
        <div class="cv-contact-line"><span class="cv-contact-ico">📍</span> <span class="cv-contact-val">${escapeHtml(prof.location || "Sungkyunkwan University (SKKU)")}</span></div>
        ${prof.website ? `<div class="cv-contact-line"><span class="cv-contact-ico">🌐</span> <a href="${escapeHtml(prof.website)}" target="_blank" rel="noopener" class="cv-contact-val cv-website-link">${escapeHtml(prof.website)} ↗</a></div>` : ""}
      </div>
    </div>
  `;

  const focusTags = String(prof.research_focus || "")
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
            <p class="cv-intro-bio">${escapeHtml(prof.bio || "Computational and Solid-State Materials Science researcher specializing in first-principles DFT simulations of 2D quantum materials, ferroelectrics, and spin-orbit phenomena.")}</p>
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
          <span>${numStr}. Career Milestones &amp; Research Trajectory</span>
          <span class="no-print" style="font-size:11px; font-weight:600; text-transform:none; letter-spacing:0; color:#64748b;">Hover over bars or nodes for details • Click to jump</span>
        </div>
        <div class="cv-charts-top-card cv-chart-card cv-glow-card">
          <div class="cv-chart-hdr">
            <span>🗓️ Academic Journey, Appointments, Fellowships &amp; Conferences</span>
            <span class="badge badge-slate" style="font-size:10.5px;">${eduList.length + expList.length + confList.length + awardsList.length} milestones</span>
          </div>
          ${_cvBuildCareerRoadmapSvg(eduList, expList, confList, awardsList, pal)}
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
        <div class="cv-skill-card cv-glow-card cv-tilt-enabled" style="border-top:3px solid ${borderCol};">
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
    conferences: (numStr) => `
      <div id="cv-sec-conferences" class="cv-section cv-sec-anchor cv-reveal">
        <div class="cv-section-title">
          <span>${numStr}. Conference Presentations &amp; Seminars</span>
          <button class="btn btn-outline btn-sm no-print owner-only-btn admin-only" onclick="openConferenceModal()">+ Add Presentation</button>
        </div>
        ${confList.length === 0 ? `<div style="font-size:13px; color:var(--text-muted); font-style:italic;">No conference presentations listed yet.</div>` : `
          <div class="cv-timeline cv-timeline-purple">
            ${confList.map((c, i) => {
              const targetIdx = rawConf.indexOf(c) >= 0 ? rawConf.indexOf(c) : i;
              return `
              <div class="cv-tl-item cv-reveal">
                <div class="cv-tl-marker"></div>
                <div class="cv-tl-card cv-glow-card">
                  <div class="cv-entry-head">
                    <span>🎤 ${escapeHtml(c.title)}</span>
                    <div style="display:flex; align-items:center; gap:8px;">
                      <span class="badge badge-blue">${escapeHtml(c.type || "Oral")} (${c.year || 2026})</span>
                      <button class="btn btn-outline btn-sm cv-action-btn no-print owner-only-btn admin-only" title="Edit Presentation" onclick="openConferenceModal(${targetIdx})">✏️</button>
                      <button class="btn btn-danger btn-sm cv-action-btn no-print owner-only-btn admin-only" title="Delete Presentation" onclick="removeCvItem('conferences', ${targetIdx}, event)">✕</button>
                    </div>
                  </div>
                  <div class="cv-entry-sub">
                    ${escapeHtml(c.event)}
                    ${c.url ? ` • <a href="${escapeHtml(c.url)}" target="_blank" rel="noopener" style="color:var(--cv-accent); font-size:12px; text-decoration:none;">Program / Slides ↗</a>` : ""}
                  </div>
                </div>
              </div>
            `;}).join("")}
          </div>
        `}
      </div>
    `,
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

  // Apply reveal, animations, spotlight tilt & scrollspy cleanly
  requestAnimationFrame(initCvInteractiveEffects);
}
window._cvStudioRenderSheet = renderAcademicCvSheet;
window.renderAcademicCvSheet = renderAcademicCvSheet;

// ============================================================================
// Admin UI Customizer & Introduction Editor Modal
// ============================================================================

let _cvWorkingDraft = null;

function openCvCustomizeModal(focusPane = "") {
  if (typeof requireStrictAdminAuth === "function" && !requireStrictAdminAuth()) return;
  const modal = document.getElementById("cv-customize-modal");
  if (!modal) return;
  const prof = STATE.profile || {};
  _cvWorkingDraft = JSON.parse(JSON.stringify(getCvUiConfig(prof)));

  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ""; };
  const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };

  setVal("cvc-theme", _cvWorkingDraft.theme);
  setVal("cvc-header-style", _cvWorkingDraft.headerStyle);
  setVal("cvc-avatar-shape", _cvWorkingDraft.avatarShape);
  setChk("cvc-enable-motion", _cvWorkingDraft.enableMotion);
  setChk("cvc-show-quicknav", _cvWorkingDraft.showQuickNav);
  setChk("cvc-show-intro", _cvWorkingDraft.showIntro);
  setChk("cvc-show-charts", _cvWorkingDraft.showCharts);
  setVal("cvc-badge", _cvWorkingDraft.customBadge);
  setVal("cvc-intro-heading", _cvWorkingDraft.introHeading);
  setVal("cvc-intro-subtitle", _cvWorkingDraft.introSubtitle);
  setVal("cvc-intro-bio", prof.bio || "");
  setVal("cvc-intro-focus", prof.research_focus || "");
  setVal("cvc-intro-highlights", (_cvWorkingDraft.introHighlights || []).join("\n"));

  _cvRenderSectionOrderEditor();
  _cvSyncPaletteSwatches(_cvWorkingDraft.theme);
  modal.classList.add("open");

  if (focusPane === "intro") {
    document.getElementById("cvc-intro-bio")?.focus();
  }
}
window.openCvCustomizeModal = openCvCustomizeModal;

function _cvSyncPaletteSwatches(themeKey) {
  document.querySelectorAll("#cvc-palette-swatches .cvc-swatch").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.cvTheme === themeKey);
  });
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
  listEl.innerHTML = _cvWorkingDraft.sectionOrder.map((key, idx) => `
    <div class="cvc-order-row">
      <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:12.5px; font-weight:600; color:#1e293b; flex:1;">
        <input type="checkbox" ${!hidden.has(key) ? "checked" : ""} onchange="cvToggleSectionVisibility('${key}', this.checked)" />
        <span>${idx + 1}. ${escapeHtml(CV_SECTION_LABELS[key] || key)}</span>
      </label>
      <div style="display:flex; gap:4px;">
        <button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px; font-size:11px;" ${idx === 0 ? "disabled" : ""} onclick="cvMoveSectionOrder(${idx}, -1)">↑</button>
        <button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px; font-size:11px;" ${idx === _cvWorkingDraft.sectionOrder.length - 1 ? "disabled" : ""} onclick="cvMoveSectionOrder(${idx}, 1)">↓</button>
      </div>
    </div>
  `).join("");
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
  _cvWorkingDraft.enableMotion = gChk("cvc-enable-motion");
  _cvWorkingDraft.showQuickNav = gChk("cvc-show-quicknav");
  _cvWorkingDraft.showIntro = gChk("cvc-show-intro");
  _cvWorkingDraft.showCharts = gChk("cvc-show-charts");
  _cvWorkingDraft.customBadge = gVal("cvc-badge").trim();
  _cvWorkingDraft.introHeading = gVal("cvc-intro-heading").trim() || CV_DEFAULT_UI.introHeading;
  _cvWorkingDraft.introSubtitle = gVal("cvc-intro-subtitle").trim();
  _cvWorkingDraft.introHighlights = gVal("cvc-intro-highlights").split(/\r?\n/).map(s => s.trim()).filter(Boolean);

  prof.bio = gVal("cvc-intro-bio").trim() || prof.bio || "";
  prof.research_focus = gVal("cvc-intro-focus").trim() || prof.research_focus || "";
  prof.skills = { ...(prof.skills || {}), _cv_ui: { ..._cvWorkingDraft } };
  _cvSyncPaletteSwatches(_cvWorkingDraft.theme);
}

function cvPreviewCustomizeDraft() {
  if (!STATE.profile) return;
  _cvCollectDraftIntoProfile(STATE.profile);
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

  closeModal("cv-customize-modal");
  renderAcademicCvSheet(STATE.profile);
  if (typeof persistProfileState === "function") await persistProfileState();
  if (typeof showToast === "function") showToast("Saved Academic CV Appearance, Introduction & Layout!", "success");
}
window.saveCvCustomizeModal = saveCvCustomizeModal;
