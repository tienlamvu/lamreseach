// ============================================================================
// Scientific Research Portal — Dashboard Studio & Admin Customizer (v330)
// Modular, vivid, publication-grade Dashboard with Website Introduction Hero,
// Animated 2D Lattice/Band Visual, 6-Studio Ecosystem Hub, Live Scientific
// Analytics Charts, News/Schedule/Structures/Literature Feeds & Full Admin
// Layout/Content Customizer synced to data.json via STATE.profile.skills._dashboard_ui
// ============================================================================

const DASH_UI_STORAGE_KEY = "matsci_dashboard_ui_v1";

const DASH_THEME_PALETTES = {
  amber: {
    name: "Academic Amber",
    accent: "#b45309",
    accentDark: "#78350f",
    accentSoft: "#fef3c7",
    heroBg: "linear-gradient(135deg, #241913 0%, #3d2619 52%, #6e3b17 100%)",
    glow: "rgba(217, 119, 6, 0.18)",
    chartPrimary: "#b45309",
    chartSecondary: "#0f766e",
    chartTertiary: "#2563eb",
    chartViolet: "#7c3aed",
    heroNodeA: "#fbbf24",
    heroNodeB: "#34d399",
    heroWaveA: "#f59e0b",
    heroWaveB: "#38bdf8"
  },
  sapphire: {
    name: "Quantum Sapphire",
    accent: "#1d4ed8",
    accentDark: "#1e3a8a",
    accentSoft: "#dbeafe",
    heroBg: "linear-gradient(135deg, #0f172a 0%, #1e293b 54%, #1e40af 100%)",
    glow: "rgba(37, 99, 235, 0.18)",
    chartPrimary: "#1d4ed8",
    chartSecondary: "#0d9488",
    chartTertiary: "#7c3aed",
    chartViolet: "#d97706",
    heroNodeA: "#60a5fa",
    heroNodeB: "#34d399",
    heroWaveA: "#38bdf8",
    heroWaveB: "#f59e0b"
  },
  emerald: {
    name: "Nanoscience Teal",
    accent: "#0f766e",
    accentDark: "#134e4a",
    accentSoft: "#ccfbf1",
    heroBg: "linear-gradient(135deg, #062825 0%, #0f3f3a 54%, #0f766e 100%)",
    glow: "rgba(13, 148, 136, 0.18)",
    chartPrimary: "#0f766e",
    chartSecondary: "#b45309",
    chartTertiary: "#2563eb",
    chartViolet: "#7c3aed",
    heroNodeA: "#2dd4bf",
    heroNodeB: "#fbbf24",
    heroWaveA: "#34d399",
    heroWaveB: "#fbbf24"
  },
  crimson: {
    name: "Editorial Burgundy",
    accent: "#991b1b",
    accentDark: "#7f1d1d",
    accentSoft: "#fee2e2",
    heroBg: "linear-gradient(135deg, #271216 0%, #4c1d24 54%, #881337 100%)",
    glow: "rgba(190, 24, 93, 0.18)",
    chartPrimary: "#991b1b",
    chartSecondary: "#b45309",
    chartTertiary: "#0f766e",
    chartViolet: "#4f46e5",
    heroNodeA: "#fb7185",
    heroNodeB: "#fbbf24",
    heroWaveA: "#f43f5e",
    heroWaveB: "#fbbf24"
  },
  graphite: {
    name: "Graphite Monochrome",
    accent: "#334155",
    accentDark: "#0f172a",
    accentSoft: "#e2e8f0",
    heroBg: "linear-gradient(135deg, #090d16 0%, #1e293b 58%, #334155 100%)",
    glow: "rgba(71, 85, 105, 0.18)",
    chartPrimary: "#334155",
    chartSecondary: "#b45309",
    chartTertiary: "#0f766e",
    chartViolet: "#6366f1",
    heroNodeA: "#cbd5e1",
    heroNodeB: "#38bdf8",
    heroWaveA: "#94a3b8",
    heroWaveB: "#38bdf8"
  }
};

const DASH_SECTION_META = {
  hero:           { icon: "🌟", label: "Portal Hero & Website Introduction", desc: "Mission banner, focus chips, quick-launch actions & animated 2D lattice visual" },
  announcement:   { icon: "📌", label: "Pinned Spotlight / Lab Announcement", desc: "Highlight featured publications, lab news, or important platform notices" },
  kpis:           { icon: "📊", label: "Key Research Metrics (KPI Strip)", desc: "Interactive clickable counters for papers, structures, schedule & citations" },
  ecosystem:      { icon: "🧭", label: "Website Ecosystem & Interactive Studios", desc: "Complete directory of CastAn, 6 Post-Data Studios, XRD, MAE, DFT Course & Tools" },
  analytics:      { icon: "📈", label: "Live Scientific Analytics & Charts", desc: "Real-time bandgap/DFT structure statistics and annual publication output" },
  admin_users:    { icon: "👥", label: "Registered Users & Groups (Admin Only)", desc: "Visible strictly to Admin — manage personal accounts, groups & cloud sync" },
  dft_course:     { icon: "🎓", label: "12-Module DFT Theory Curriculum", desc: "Direct quick-jump pills for all weekly first-principles lectures & quizzes" },
  feeds_pair:     { icon: "📅", label: "Upcoming Schedule & Recent Structures", desc: "Live calendar sessions paired with recent DFT-computed crystal structures" },
  news_spotlight: { icon: "📰", label: "Latest Research News & Highlights", desc: "Recent published stories & scientific magazine highlights" },
  literature:     { icon: "📚", label: "Recent Literature Library", desc: "Recently curated papers with DOI enrichment & materials science tags" },
  researcher:     { icon: "👤", label: "Principal Researcher & Lab Spotlight", desc: "Researcher portrait, affiliation, bio, ORCID/Scholar & featured paper" }
};

const DASH_DEFAULT_UI = {
  theme: "amber",
  heroStyle: "scholarly",     // "scholarly" | "editorial" | "compact"
  kpiMode: "6",               // "6" | "4"
  feedsLayout: "two_col",     // "two_col" | "wide_left" | "stacked"
  density: "comfortable",     // "comfortable" | "compact"
  feedLimit: 4,
  enableMotion: true,
  showHeroVisual: true,
  showEcoSubpills: true,
  heroEyebrow: "COMPUTATIONAL MATERIALS SCIENCE PORTAL • SUNGKYUNKWAN UNIVERSITY",
  heroTitle: "Computational Materials Database & First-Principles Analytics Studio",
  heroDesc: "An integrated scientific research portal uniting first-principles DFT analysis (CastAn for CASTEP/VASP), six field-dependent Post-Data Studios (distances, Rashba & Berry curvature Ωz, spin-valley, ferroelectric polarization, optics & defect formation energy), powder XRD & MAE simulators, an interactive 12-module DFT curriculum, and a curated materials & literature archive.",
  heroTags: [
    "2D Janus Semiconductors",
    "Spin-Valleytronics & Berry Ωz",
    "Ferroelectric Polarization",
    "CASTEP & VASP DFT",
    "Multiferroics & MAE",
    "12-Module DFT Course"
  ],
  heroCtaLabel: "📊 Launch CastAn →",
  heroCtaTab: "castep",
  announcementEnabled: true,
  announcementBadge: "Featured Research",
  announcementTitle: "Explore Our 6 Field-Dependent Post-Data Studios & Latest Nature Communications (2026) Work",
  announcementBody: "Analyze CASTEP/VASP outputs directly in your browser—from Berry-phase ferroelectric switching, Rashba/valley Berry curvature Ωz, optical anisotropy & defect formation energies to powder XRD and VCMA magnetic anisotropy.",
  announcementCtaLabel: "Open Post-Data Studios →",
  announcementCtaTarget: "post-data",
  sectionOrder: [
    "hero",
    "announcement",
    "kpis",
    "ecosystem",
    "analytics",
    "admin_users",
    "dft_course",
    "feeds_pair",
    "news_spotlight",
    "literature",
    "researcher"
  ],
  hiddenSections: []
};

const DASH_STUDIO_STATE = {
  ecoCategory: "all",
  lastDashData: null,
  heroRafId: 0,
  heroHover: { x: 0.5, y: 0.5, active: false },
  heroPhase: 0,
  heroBound: false,
  workingDraft: null,
  originalSnapshot: null,
  dragSrcSection: null,
  activeCustTab: "layout"
};
window.DASH_STUDIO_STATE = DASH_STUDIO_STATE;

function _dashEsc(s) {
  if (typeof escapeHtml === "function") return escapeHtml(s ?? "");
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function _dashIsStrictAdmin() {
  return typeof isStrictAdminSession === "function"
    ? isStrictAdminSession()
    : Boolean(window.STATE?.auth?.isAdmin && !window.STATE?.adminPreviewUserEmail);
}

function getDashboardUiConfig(profOverride = null) {
  const prof = profOverride || window.STATE?.profile || window.STATE?.masterData?.profile || {};
  let saved = (prof && prof.skills && typeof prof.skills._dashboard_ui === "object" && prof.skills._dashboard_ui)
    ? prof.skills._dashboard_ui
    : null;
  if (!saved) {
    try {
      const raw = localStorage.getItem(DASH_UI_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") saved = parsed;
      }
    } catch (_) {}
  }
  const merged = { ...DASH_DEFAULT_UI, ...(saved || {}) };
  const validKeys = Object.keys(DASH_SECTION_META);
  let order = Array.isArray(merged.sectionOrder)
    ? merged.sectionOrder.filter(k => validKeys.includes(k))
    : [...DASH_DEFAULT_UI.sectionOrder];
  validKeys.forEach(k => { if (!order.includes(k)) order.push(k); });
  const hidden = Array.isArray(merged.hiddenSections)
    ? merged.hiddenSections.filter(k => validKeys.includes(k))
    : [];
  const tags = Array.isArray(merged.heroTags) && merged.heroTags.length
    ? merged.heroTags.map(t => String(t).trim()).filter(Boolean)
    : [...DASH_DEFAULT_UI.heroTags];
  return {
    ...merged,
    theme: DASH_THEME_PALETTES[merged.theme] ? merged.theme : "amber",
    feedLimit: Math.max(2, Math.min(10, parseInt(merged.feedLimit, 10) || 4)),
    sectionOrder: order,
    hiddenSections: hidden,
    heroTags: tags
  };
}
window.getDashboardUiConfig = getDashboardUiConfig;

function _dashCollectVisibleNews() {
  let arts = [];
  if (typeof loadNewsArticles === "function") {
    arts = loadNewsArticles() || [];
  } else if (Array.isArray(window.STATE?.newsArticles) && window.STATE.newsArticles.length) {
    arts = window.STATE.newsArticles;
  } else if (Array.isArray(window._SEED_NEWS_ARTICLES)) {
    arts = window._SEED_NEWS_ARTICLES;
  }
  const isAdmin = _dashIsStrictAdmin();
  return arts.filter(a => {
    if (!a || !a.title) return false;
    if (a.is_draft && !isAdmin) return false;
    if (typeof canCurrentViewerSeeItem === "function" && !canCurrentViewerSeeItem(a)) return false;
    if (!isAdmin && String(a.visibility || "").toLowerCase() === "private") return false;
    return true;
  }).sort((a, b) => {
    const fa = a.is_featured ? 1 : 0;
    const fb = b.is_featured ? 1 : 0;
    if (fa !== fb) return fb - fa;
    return String(b.published_at || b.date || "").localeCompare(String(a.published_at || a.date || ""));
  });
}

function _dashCollectVisiblePublications(prof) {
  let pubs = Array.isArray(prof?.publications) ? prof.publications : [];
  if (!pubs.length && typeof prof?.publications_json === "string" && prof.publications_json.trim()) {
    try {
      const parsed = JSON.parse(prof.publications_json);
      if (Array.isArray(parsed)) pubs = parsed;
    } catch (_) {}
  }
  const isAdmin = _dashIsStrictAdmin();
  return pubs.filter(p => p && (isAdmin || String(p.visibility || "").toLowerCase() !== "private"));
}

function _dashGetDftLectureCount() {
  if (Array.isArray(window.STATE?.dftLectures) && window.STATE.dftLectures.length) return window.STATE.dftLectures.length;
  if (Array.isArray(window.DFT_THEORY_LECTURES) && window.DFT_THEORY_LECTURES.length) return window.DFT_THEORY_LECTURES.length;
  return 12;
}

function _dashApplyThemeAndOrder(cfg) {
  const root = document.getElementById("tab-dashboard");
  if (!root) return;
  const pal = DASH_THEME_PALETTES[cfg.theme] || DASH_THEME_PALETTES.amber;
  root.setAttribute("data-dash-theme", cfg.theme);
  root.style.setProperty("--dash-accent", pal.accent);
  root.style.setProperty("--dash-accent-dark", pal.accentDark);
  root.style.setProperty("--dash-accent-soft", pal.accentSoft);
  root.style.setProperty("--dash-hero-bg", pal.heroBg);
  root.style.setProperty("--dash-glow", pal.glow);

  root.classList.toggle("dash-density-compact", cfg.density === "compact");

  const hiddenSet = new Set(cfg.hiddenSections || []);
  const host = document.getElementById("dashboard-sections-host");
  if (host) {
    cfg.sectionOrder.forEach((key, idx) => {
      const el = host.querySelector(`[data-dash-section="${key}"]`);
      if (!el) return;
      el.style.order = String(idx + 1);
      let shouldHide = hiddenSet.has(key);
      if (key === "announcement" && !cfg.announcementEnabled) shouldHide = true;
      el.classList.toggle("dash-sec-hidden", shouldHide);
    });
  }

  // Fallback admin mini-bar when Hero is hidden so Admin always has 1-click access to Customize!
  const miniBar = document.getElementById("dash-admin-mini-bar");
  if (miniBar) {
    const heroHidden = hiddenSet.has("hero");
    miniBar.style.display = heroHidden ? "flex" : "none";
  }

  // Feeds grid layout mode
  const feedsGrid = document.getElementById("dashboard-feeds-grid");
  if (feedsGrid) {
    feedsGrid.classList.remove("dash-feeds-wide-left", "dash-feeds-stacked");
    if (cfg.feedsLayout === "wide_left") feedsGrid.classList.add("dash-feeds-wide-left");
    else if (cfg.feedsLayout === "stacked") feedsGrid.classList.add("dash-feeds-stacked");
  }
}

// ============================================================================
// 1. Hero Banner + Animated Scientific 2D Lattice & Berry Dispersion Canvas
// ============================================================================

function _dashRenderHero(cfg, dash, prof) {
  const hero = document.getElementById("dashboard-hero-banner");
  if (!hero) return;
  hero.classList.remove("dash-hero-scholarly", "dash-hero-editorial", "dash-hero-compact", "dash-hero-no-visual");
  hero.classList.add(
    cfg.heroStyle === "editorial" ? "dash-hero-editorial"
      : (cfg.heroStyle === "compact" ? "dash-hero-compact" : "dash-hero-scholarly")
  );
  const showVis = Boolean(cfg.showHeroVisual) && cfg.heroStyle !== "compact";
  hero.classList.toggle("dash-hero-no-visual", !showVis);

  const visCol = document.getElementById("dash-hero-visual-col");
  if (visCol) visCol.style.display = showVis ? "flex" : "none";

  const eyebrowEl = document.getElementById("dash-hero-eyebrow");
  const titleEl = document.getElementById("dash-hero-title");
  const descEl = document.getElementById("dash-hero-desc");
  const tagsEl = document.getElementById("dash-hero-tags");
  const ctaBtn = document.getElementById("dash-hero-cta-primary");
  const liveTxt = document.getElementById("dash-hero-live-text");

  if (eyebrowEl) eyebrowEl.textContent = cfg.heroEyebrow || DASH_DEFAULT_UI.heroEyebrow;
  if (titleEl) titleEl.textContent = cfg.heroTitle || DASH_DEFAULT_UI.heroTitle;
  if (descEl) descEl.textContent = cfg.heroDesc || DASH_DEFAULT_UI.heroDesc;
  if (ctaBtn) ctaBtn.textContent = cfg.heroCtaLabel || DASH_DEFAULT_UI.heroCtaLabel;

  const nLec = _dashGetDftLectureCount();
  const nStruct = (dash?.stats?.total_structures ?? window.STATE?.structures?.length) || 0;
  if (liveTxt) {
    liveTxt.textContent = `CastAn • 6 Post-Data Studios • ${nLec} DFT Modules • ${nStruct} Structures`;
  }

  if (tagsEl) {
    tagsEl.innerHTML = (cfg.heroTags || []).map(tag =>
      `<span class="dash-hero-tag">${_dashEsc(tag)}</span>`
    ).join("");
  }

  const miniEl = document.getElementById("dash-hero-researcher-mini");
  if (miniEl && showVis) {
    const fullName = prof?.full_name || "Vu Tien Lam";
    const affil = prof?.affiliation || "Energy Transport Lab., SKKU";
    const cites = prof?.total_citations || dash?.stats?.total_citations || 0;
    const hIdx = prof?.h_index || dash?.stats?.h_index || 0;
    miniEl.innerHTML = `
      <img src="profile_photo.jpg" alt="${_dashEsc(fullName)}" class="dash-hero-avatar"
        onerror="if(this.src.indexOf('/static/')===-1){this.src='/static/profile_photo.jpg';}else{this.style.display='none';}" />
      <div class="dash-hero-res-info">
        <div class="dash-hero-res-name">${_dashEsc(fullName)}</div>
        <div class="dash-hero-res-sub">${_dashEsc(affil)}</div>
      </div>
      <div class="dash-hero-res-metrics">
        <span class="dash-hero-res-pill" title="Total Citations">${cites} cites</span>
        <span class="dash-hero-res-pill" title="h-index">h=${hIdx}</span>
      </div>
    `;
  }

  if (showVis) {
    _dashStartOrDrawHeroCanvas(cfg);
  } else {
    _dashStopHeroAnimation();
  }
}

function _dashStopHeroAnimation() {
  if (DASH_STUDIO_STATE.heroRafId) {
    cancelAnimationFrame(DASH_STUDIO_STATE.heroRafId);
    DASH_STUDIO_STATE.heroRafId = 0;
  }
}

function _dashDrawHeroFrame(canvas, cfg, phase) {
  if (!canvas) return;
  const pal = DASH_THEME_PALETTES[cfg.theme] || DASH_THEME_PALETTES.amber;
  const w = 380, h = 162;
  const dpr = Math.min(2.5, window.devicePixelRatio || 1.5);
  const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(dpr, dpr);

  // Deep scientific backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, "#140e0b");
  bgGrad.addColorStop(0.55, "#1f1611");
  bgGrad.addColorStop(1, "#121826");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle reciprocal-space coordinate grid
  ctx.strokeStyle = "rgba(255, 255, 255, 0.055)";
  ctx.lineWidth = 0.75;
  for (let gx = 24; gx < w; gx += 28) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
  }
  for (let gy = 20; gy < h; gy += 24) {
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
  }

  const hoverDx = DASH_STUDIO_STATE.heroHover.active ? (DASH_STUDIO_STATE.heroHover.x - 0.5) * 8 : 0;
  const hoverDy = DASH_STUDIO_STATE.heroHover.active ? (DASH_STUDIO_STATE.heroHover.y - 0.5) * 6 : 0;

  // LEFT HALF: 2D Hexagonal Janus Crystal Lattice (Mo / S-Se honeycomb)
  const cx = 86 + hoverDx * 0.65;
  const cy = 90 + hoverDy * 0.65;
  const rHex = 21;
  const hexCenters = [
    [0, 0],
    [1.5 * rHex, Math.sqrt(3) * 0.5 * rHex],
    [1.5 * rHex, -Math.sqrt(3) * 0.5 * rHex],
    [-1.5 * rHex, Math.sqrt(3) * 0.5 * rHex],
    [-1.5 * rHex, -Math.sqrt(3) * 0.5 * rHex],
    [0, Math.sqrt(3) * rHex],
    [0, -Math.sqrt(3) * rHex]
  ];

  const atomMap = new Map();
  const edges = [];
  const rot = Math.sin(phase * 0.35) * 0.06;
  const cosR = Math.cos(rot), sinR = Math.sin(rot);
  const rotPt = (x, y) => [cx + x * cosR - y * sinR, cy + x * sinR + y * cosR];

  hexCenters.forEach(([ox, oy]) => {
    const ringPts = [];
    for (let k = 0; k < 6; k++) {
      const ang = (Math.PI / 3) * k;
      const lx = ox + rHex * Math.cos(ang);
      const ly = oy + rHex * Math.sin(ang);
      const [sx, sy] = rotPt(lx, ly);
      const key = `${Math.round(lx * 2)},${Math.round(ly * 2)}`;
      if (!atomMap.has(key)) atomMap.set(key, { x: sx, y: sy, sub: k % 2, k });
      ringPts.push(key);
    }
    for (let k = 0; k < 6; k++) {
      edges.push([ringPts[k], ringPts[(k + 1) % 6]]);
    }
  });

  // Draw crystal bonds
  ctx.strokeStyle = "rgba(255, 247, 237, 0.28)";
  ctx.lineWidth = 1.4;
  edges.forEach(([k1, k2]) => {
    const a = atomMap.get(k1), b = atomMap.get(k2);
    if (!a || !b) return;
    if (a.x < -10 || a.x > 186 || b.x < -10 || b.x > 186) return;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  });

  // Draw glowing lattice atoms
  atomMap.forEach((a) => {
    if (a.x < 8 || a.x > 176 || a.y < 24 || a.y > h - 8) return;
    const pulse = 1 + 0.12 * Math.sin(phase * 1.4 + a.x * 0.04 + a.y * 0.04);
    const rad = (a.sub === 0 ? 4.6 : 3.5) * pulse;
    const col = a.sub === 0 ? pal.heroNodeA : pal.heroNodeB;
    const grd = ctx.createRadialGradient(a.x - 1, a.y - 1, 0.5, a.x, a.y, rad * 2.2);
    grd.addColorStop(0, "#ffffff");
    grd.addColorStop(0.35, col);
    grd.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(a.x, a.y, rad * 2.1, 0, Math.PI * 2); ctx.fill();
  });

  // Subtle divider
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(186, 12); ctx.lineTo(186, h - 12); ctx.stroke();
  ctx.setLineDash([]);

  // RIGHT HALF: Spin-Split Valley Bands E(k) + Berry Curvature Ωz(K / K')
  const bx0 = 198, bwPlot = 170, byMid = 82;
  // Fermi line
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 0.9;
  ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(bx0, byMid); ctx.lineTo(bx0 + bwPlot, byMid); ctx.stroke();
  ctx.setLineDash([]);

  // Berry Curvature Ω_z(k) glowing peaks (+K up, -K' down)
  const drawBerryArea = (peakU, sign, color) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(bx0, byMid);
    const amp = (28 + 4 * Math.sin(phase * 1.2 + (sign > 0 ? 0 : Math.PI))) * sign;
    for (let i = 0; i <= 80; i++) {
      const u = i / 80;
      const g = Math.exp(-Math.pow((u - peakU) / 0.085, 2));
      ctx.lineTo(bx0 + u * bwPlot, byMid - amp * g);
    }
    ctx.lineTo(bx0 + bwPlot, byMid);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.24;
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  };
  drawBerryArea(0.24, +1, pal.heroWaveA);
  drawBerryArea(0.76, -1, pal.heroWaveB);

  // Spin-split conduction & valence bands along K - Γ - K'
  const drawBand = (isCond, spinShift, col) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const u = i / 80;
      const kWave = Math.cos((u - 0.5) * Math.PI * 3.8);
      const valleyDip = Math.exp(-Math.pow((u - 0.24) / 0.14, 2)) + Math.exp(-Math.pow((u - 0.76) / 0.14, 2));
      const zeeman = spinShift * (Math.exp(-Math.pow((u - 0.24) / 0.12, 2)) - Math.exp(-Math.pow((u - 0.76) / 0.12, 2)));
      const drift = 1.6 * Math.sin(phase * 0.9 + u * 4);
      const y = isCond
        ? (byMid - 34 + 14 * valleyDip - 6 * kWave + zeeman * 5 + drift)
        : (byMid + 36 - 16 * valleyDip + 5 * kWave + zeeman * 8 + drift);
      if (i === 0) ctx.moveTo(bx0 + u * bwPlot, y);
      else ctx.lineTo(bx0 + u * bwPlot, y);
    }
    ctx.stroke();
  };
  drawBand(true, +1, pal.heroWaveA);
  drawBand(true, -1, pal.heroWaveB);
  drawBand(false, +1, pal.heroWaveA);
  drawBand(false, -1, pal.heroWaveB);

  // High-symmetry k-point labels (K, Γ, K')
  ctx.fillStyle = "rgba(255, 253, 249, 0.85)";
  ctx.font = "700 10.5px 'Inter', -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("K (+Ωz)", bx0 + bwPlot * 0.24, h - 10);
  ctx.fillText("Γ", bx0 + bwPlot * 0.50, h - 10);
  ctx.fillText("K′ (−Ωz)", bx0 + bwPlot * 0.76, h - 10);

  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(254, 243, 199, 0.78)";
  ctx.font = "700 9.5px 'Inter', -apple-system, sans-serif";
  ctx.fillText("2D P3m1 Lattice", 10, 16);
  ctx.fillText("SOC Bands & Ωz(k)", bx0, 16);

  ctx.restore();
}

function _dashStartOrDrawHeroCanvas(cfg) {
  const canvas = document.getElementById("dash-hero-canvas");
  if (!canvas) return;
  if (!DASH_STUDIO_STATE.heroBound) {
    DASH_STUDIO_STATE.heroBound = true;
    canvas.addEventListener("mousemove", (ev) => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      DASH_STUDIO_STATE.heroHover = {
        x: (ev.clientX - r.left) / r.width,
        y: (ev.clientY - r.top) / r.height,
        active: true
      };
    });
    canvas.addEventListener("mouseleave", () => {
      DASH_STUDIO_STATE.heroHover.active = false;
    });
  }

  _dashStopHeroAnimation();
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const dashPane = document.getElementById("tab-dashboard");
  const isDashVisible = dashPane && dashPane.classList.contains("active");

  _dashDrawHeroFrame(canvas, cfg, DASH_STUDIO_STATE.heroPhase);
  if (!cfg.enableMotion || reducedMotion || !isDashVisible) return;

  let lastTs = performance.now();
  const loop = (now) => {
    const pane = document.getElementById("tab-dashboard");
    if (!pane || !pane.classList.contains("active")) {
      DASH_STUDIO_STATE.heroRafId = 0;
      return;
    }
    const dt = Math.min(0.08, (now - lastTs) / 1000);
    lastTs = now;
    DASH_STUDIO_STATE.heroPhase += dt;
    _dashDrawHeroFrame(canvas, getDashboardUiConfig(), DASH_STUDIO_STATE.heroPhase);
    DASH_STUDIO_STATE.heroRafId = requestAnimationFrame(loop);
  };
  DASH_STUDIO_STATE.heroRafId = requestAnimationFrame(loop);
}

function dashStudioHandlePrimaryCta() {
  const cfg = getDashboardUiConfig();
  const target = cfg.heroCtaTab || "castep";
  if (target === "dft-theory" && typeof openDftTheoryLecture === "function") {
    openDftTheoryLecture("lec1");
  } else if (typeof switchTabByName === "function") {
    switchTabByName(target);
  }
}
window.dashStudioHandlePrimaryCta = dashStudioHandlePrimaryCta;

// ============================================================================
// 2. Pinned Spotlight / Custom Announcement Banner
// ============================================================================

function _dashRenderAnnouncement(cfg) {
  const el = document.getElementById("dashboard-announcement-banner");
  if (!el) return;
  if (!cfg.announcementEnabled) {
    el.innerHTML = "";
    return;
  }
  const target = String(cfg.announcementCtaTarget || "").trim();
  const ctaLbl = String(cfg.announcementCtaLabel || "").trim();
  let btnHtml = "";
  if (ctaLbl && target) {
    if (/^https?:\/\//i.test(target)) {
      btnHtml = `<a class="btn btn-primary btn-sm" href="${_dashEsc(target)}" target="_blank" rel="noopener">${_dashEsc(ctaLbl)}</a>`;
    } else {
      btnHtml = `<button type="button" class="btn btn-primary btn-sm" onclick="dashStudioOpenTarget('${_dashEsc(target)}')">${_dashEsc(ctaLbl)}</button>`;
    }
  }
  el.innerHTML = `
    <div class="dash-spotlight-left">
      <span class="dash-spotlight-badge">✨ ${_dashEsc(cfg.announcementBadge || "Spotlight")}</span>
      <div style="min-width:0;">
        <div class="dash-spotlight-title">${_dashEsc(cfg.announcementTitle || "")}</div>
        ${cfg.announcementBody ? `<div class="dash-spotlight-msg">${_dashEsc(cfg.announcementBody)}</div>` : ""}
      </div>
    </div>
    ${btnHtml ? `<div style="flex-shrink:0;">${btnHtml}</div>` : ""}
  `;
}

function dashStudioOpenTarget(target) {
  const t = String(target || "").trim();
  if (!t) return;
  if (/^https?:\/\//i.test(t)) {
    window.open(t, "_blank", "noopener");
    return;
  }
  if (t.startsWith("post-data:")) {
    const sub = t.split(":")[1];
    if (typeof switchTabByName === "function") switchTabByName("post-data");
    if (typeof switchPostDataSubTab === "function") switchPostDataSubTab(sub);
    return;
  }
  if (t === "dft-theory" && typeof openDftTheoryLecture === "function") {
    openDftTheoryLecture("lec1");
    return;
  }
  if (typeof switchTabByName === "function") switchTabByName(t);
}
window.dashStudioOpenTarget = dashStudioOpenTarget;

// ============================================================================
// 3. Upgraded Interactive KPI Strip (4 or 6 Clickable Cards)
// ============================================================================

function _dashRenderKpis(cfg, dash, prof) {
  const kpiEl = document.getElementById("dashboard-kpis");
  if (!kpiEl) return;
  const s = dash?.stats || {};
  const totalPapers = Number(s.total_papers || 0);
  const papersRead = Number(s.papers_read || 0);
  const totalStructs = Number(s.total_structures ?? window.STATE?.structures?.length ?? 0);
  const upcomingTasks = Number(s.upcoming_tasks || 0);
  const completedTasks = Number(s.completed_tasks || 0);
  const totalTasks = upcomingTasks + completedTasks;
  const totalCites = Number(s.total_citations ?? prof?.total_citations ?? 0);
  const hIdx = Number(s.h_index ?? prof?.h_index ?? 0);
  const pubs = _dashCollectVisiblePublications(prof);
  const nLec = _dashGetDftLectureCount();
  const visibleNews = _dashCollectVisibleNews();

  const showPubsAsKpi1 = totalPapers === 0 && pubs.length > 0;
  const cards = [
    showPubsAsKpi1
      ? {
          label: "Peer-Reviewed Pubs",
          val: pubs.length,
          color: "#2563eb",
          bg: "#eff6ff",
          icon: "📚",
          pct: Math.min(100, pubs.length * 4),
          sub: `<strong>${pubs.filter(p => Number(p.year) >= 2024).length}</strong> Recent (2024–26)`,
          go: "CV →",
          tab: "cv"
        }
      : {
          label: "Literature Library",
          val: totalPapers,
          color: "#2563eb",
          bg: "#eff6ff",
          icon: "📚",
          pct: totalPapers > 0 ? Math.min(100, Math.round((papersRead / totalPapers) * 100)) : 0,
          sub: `<strong>${papersRead}</strong> Read / Key Refs`,
          go: "Open →",
          tab: "literature"
        },
    {
      label: "Crystal Structures (*.cif)",
      val: totalStructs,
      color: "#0f766e",
      bg: "#f0fdfa",
      icon: "💎",
      pct: Math.min(100, totalStructs * 4),
      sub: `<strong>${totalStructs}</strong> Modeled &amp; DFT`,
      go: "Explore →",
      tab: "structures"
    },
    {
      label: "Simulation Tasks & Cal",
      val: upcomingTasks,
      color: "#d97706",
      bg: "#fffbeb",
      icon: "📅",
      pct: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
      sub: `Upcoming / <strong>${completedTasks}</strong> Done`,
      go: "Schedule →",
      tab: "calendar"
    },
    {
      label: "Citation Impact",
      val: totalCites,
      color: "#7c3aed",
      bg: "#f5f3ff",
      icon: "📈",
      pct: Math.min(100, Math.max(15, hIdx * 12)),
      sub: `h-index <strong>${hIdx}</strong> · <strong>${pubs.length}</strong> Pubs`,
      go: "CV →",
      tab: "cv"
    }
  ];

  if (String(cfg.kpiMode) === "6") {
    cards.push(
      {
        label: "DFT Curriculum",
        val: nLec,
        color: "#b45309",
        bg: "#fef3c7",
        icon: "🎓",
        pct: 100,
        sub: `<strong>${nLec * 10}</strong> Quiz Qs · Live Labs`,
        go: "Learn →",
        tab: "dft-theory"
      },
      {
        label: "Research News",
        val: visibleNews.length,
        color: "#be123c",
        bg: "#fff1f2",
        icon: "📰",
        pct: Math.min(100, visibleNews.length * 14),
        sub: `Articles &amp; Highlights`,
        go: "Read →",
        tab: "news"
      }
    );
  }

  kpiEl.classList.toggle("dash-kpi-6", cards.length === 6);
  kpiEl.innerHTML = cards.map(c => `
    <div class="kpi-card dash-kpi-card" style="border-top-color:${c.color};"
      onclick="dashStudioOpenTarget('${c.tab}')" role="button" tabindex="0"
      onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();dashStudioOpenTarget('${c.tab}');}">
      <div class="dash-kpi-top">
        <div class="kpi-label">${c.label}</div>
        <span class="dash-kpi-icon" style="background:${c.bg};">${c.icon}</span>
      </div>
      <div class="kpi-value" style="color:${c.color};">${c.val.toLocaleString()}</div>
      <div class="dash-kpi-bar-track">
        <div class="dash-kpi-bar-fill" style="width:${c.pct}%; background:${c.color};"></div>
      </div>
      <div class="dash-kpi-foot">
        <span>${c.sub}</span>
        <span class="dash-kpi-go">${c.go}</span>
      </div>
    </div>
  `).join("");
}

// ============================================================================
// 4. Complete Website Ecosystem & Interactive Studios Hub
// ============================================================================

function _dashRenderEcosystem(cfg, dash) {
  const grid = document.getElementById("dashboard-ecosystem-grid");
  if (!grid) return;
  const nStruct = (dash?.stats?.total_structures ?? window.STATE?.structures?.length) || 0;
  const nPapers = (dash?.stats?.total_papers ?? window.STATE?.papers?.length) || 0;
  const nPubs = _dashCollectVisiblePublications(dash?.profile || window.STATE?.profile || {}).length;
  const nNews = _dashCollectVisibleNews().length;
  const nLec = _dashGetDftLectureCount();
  const cat = DASH_STUDIO_STATE.ecoCategory || "all";

  document.querySelectorAll("#dash-eco-filter-bar .dash-eco-filter-btn").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-eco-cat") === cat);
  });

  const modules = [
    {
      cat: "computation",
      icon: "📊",
      iconBg: "#fef3c7",
      badge: "CASTEP · VASP",
      title: "CastAn — DFT Data Analysis",
      desc: "Publication-grade Band/PDOS, Phonon dispersion, AIMD thermodynamics, Optical spectra, 3D Charge Density Difference Δρ, Electrostatic Potential V(z), Spin Matrix & Mulliken analytics.",
      action: "Open CastAn →",
      target: "castep",
      subpills: [
        { label: "Band & PDOS", target: "castep" },
        { label: "Phonon / AIMD", target: "castep" },
        { label: "Δρ & V(z)", target: "castep" }
      ]
    },
    {
      cat: "computation",
      icon: "📐",
      iconBg: "#eef2ff",
      badge: "6 Live Studios",
      title: "Field & Param Post-Processing",
      desc: "Multi-folder electric-field, strain & defect sweeps with automatic curve fitting, branch unwrapping, and OriginPro/Excel export.",
      action: "Open Post-Data →",
      target: "post-data",
      subpills: [
        { label: "1. Distances", target: "post-data:distances" },
        { label: "2. Rashba & Ωz", target: "post-data:rashba" },
        { label: "3. Spin-Valley", target: "post-data:valley" },
        { label: "4. Polar & FE", target: "post-data:polarization" },
        { label: "5. Optics & εr", target: "post-data:optics" },
        { label: "6. Formation E", target: "post-data:formation" }
      ]
    },
    {
      cat: "computation",
      icon: "💎",
      iconBg: "#ecfdf5",
      badge: `${nStruct} CIFs`,
      title: "Crystal Structures (*.cif / POSCAR)",
      desc: "Interactive 3D ball-and-stick & polyhedral crystal viewer with space-group detection, lattice geometry, DFT metadata & instant VASP POSCAR export.",
      action: "Browse Library →",
      target: "structures",
      subpills: [
        { label: "3D Crystal Viewer", target: "structures" },
        { label: "POSCAR Export", target: "structures" }
      ]
    },
    {
      cat: "computation",
      icon: "📡",
      iconBg: "#f0f9ff",
      badge: "XRD · MAE",
      title: "Diffraction & Magnetism Simulators",
      desc: "Simulate powder XRD Bragg reflections, 2D Debye–Scherrer rings & experimental Rwp fitting, alongside Polar/Azimuthal Magnetic Anisotropy (MAE), VCMA sweeps & Bruno SOC.",
      action: "Open XRD Studio →",
      target: "xrd",
      subpills: [
        { label: "📡 Powder XRD", target: "xrd" },
        { label: "🧲 MAE & VCMA", target: "mae" }
      ]
    },
    {
      cat: "theory",
      icon: "🎓",
      iconBg: "#fdf2f8",
      badge: `${nLec} Modules`,
      title: "DFT Curriculum & Periodic Toolkit",
      desc: "Step-by-step first-principles physics lectures (each with a timed 10-question mastery test) paired with an interactive Periodic Table, stoichiometry weigher & unit converters.",
      action: "Start DFT Course →",
      target: "dft-theory",
      subpills: [
        { label: `🎓 ${nLec} DFT Lectures`, target: "dft-theory" },
        { label: "⚛️ Periodic & Calc", target: "toolkit" }
      ]
    },
    {
      cat: "research",
      icon: "📚",
      iconBg: "#f5f3ff",
      badge: `${nPapers > 0 ? `${nPapers} Refs` : `${nPubs} Pubs`} · ${nNews} News`,
      title: "Literature, Plagiarism, News & CV",
      desc: "DOI-enriched reference manager, AI Journal Finder & manuscript checker, curated Research News magazine, Google Calendar lab scheduler, and interactive Academic CV.",
      action: "Open References →",
      target: "literature",
      subpills: [
        { label: "📚 References", target: "literature" },
        { label: "🎯 Journal & Check", target: "manuscript" },
        { label: "📰 News", target: "news" },
        { label: "📜 CV", target: "cv" }
      ]
    }
  ];

  const visible = cat === "all" ? modules : modules.filter(m => m.cat === cat);
  grid.innerHTML = visible.map(m => `
    <div class="dash-eco-card">
      <div>
        <div class="dash-eco-top">
          <span class="dash-eco-icon-badge" style="background:${m.iconBg};">${m.icon}</span>
          <span class="dash-eco-stat-pill">${_dashEsc(m.badge)}</span>
        </div>
        <div class="dash-eco-title">${_dashEsc(m.title)}</div>
        <div class="dash-eco-desc">${_dashEsc(m.desc)}</div>
        ${cfg.showEcoSubpills && m.subpills?.length ? `
          <div class="dash-eco-subpills">
            ${m.subpills.map(sp => `
              <button type="button" class="dash-eco-subpill" onclick="dashStudioOpenTarget('${_dashEsc(sp.target)}')">${_dashEsc(sp.label)}</button>
            `).join("")}
          </div>
        ` : ""}
      </div>
      <div class="dash-eco-footer">
        <button type="button" class="dash-eco-launch-btn" onclick="dashStudioOpenTarget('${_dashEsc(m.target)}')">${_dashEsc(m.action)}</button>
      </div>
    </div>
  `).join("");
}

function dashStudioFilterEcosystem(cat) {
  DASH_STUDIO_STATE.ecoCategory = cat || "all";
  _dashRenderEcosystem(getDashboardUiConfig(), DASH_STUDIO_STATE.lastDashData || {});
}
window.dashStudioFilterEcosystem = dashStudioFilterEcosystem;

// ============================================================================
// 5. Live Scientific Analytics Dual-Panel Charts (Crisp HiDPI Inter Canvas)
// ============================================================================

function _dashDrawStructuresChart(cfg) {
  const canvas = document.getElementById("dash-chart-structures");
  const badge = document.getElementById("dash-chart-struct-badge");
  if (!canvas) return;
  const pal = DASH_THEME_PALETTES[cfg.theme] || DASH_THEME_PALETTES.amber;
  const structs = Array.isArray(window.STATE?.structures) ? window.STATE.structures : [];
  if (badge) badge.textContent = `${structs.length} structure${structs.length === 1 ? "" : "s"}`;

  const w = 480, h = 210;
  const dpr = Math.min(2.5, window.devicePixelRatio || 1.5);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  const uiSans = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  if (!structs.length) {
    ctx.fillStyle = "#64748b";
    ctx.font = `600 13px ${uiSans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Upload *.cif or CASTEP structures to view bandgap & symmetry analytics", w * 0.5, h * 0.5);
    ctx.restore();
    return;
  }

  // Group 1 (Left): Crystal System horizontal bars
  const sysCounts = {};
  structs.forEach(st => {
    const k = String(st.crystal_system || "Other").trim() || "Other";
    sysCounts[k] = (sysCounts[k] || 0) + 1;
  });
  const topSys = Object.entries(sysCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maxSys = Math.max(1, ...topSys.map(x => x[1]));

  ctx.fillStyle = "#475569";
  ctx.font = `700 11px ${uiSans}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("CRYSTAL SYSTEMS", 12, 10);

  const barColors = [pal.chartPrimary, pal.chartSecondary, pal.chartTertiary, pal.chartViolet, "#64748b"];
  topSys.forEach(([sysName, cnt], i) => {
    const y = 32 + i * 33;
    ctx.fillStyle = "#1e293b";
    ctx.font = `600 11.5px ${uiSans}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(sysName.slice(0, 14), 12, y);

    ctx.fillStyle = "#475569";
    ctx.font = `700 11px ${uiSans}`;
    ctx.textAlign = "right";
    ctx.fillText(`${cnt} (${Math.round((cnt / structs.length) * 100)}%)`, 228, y);

    const trackY = y + 16;
    ctx.fillStyle = "#f1ece3";
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(12, trackY, 216, 8, 4);
    else ctx.rect(12, trackY, 216, 8);
    ctx.fill();

    const fillW = Math.max(8, (cnt / maxSys) * 216);
    ctx.fillStyle = barColors[i % barColors.length];
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(12, trackY, fillW, 8, 4);
    else ctx.rect(12, trackY, fillW, 8);
    ctx.fill();
  });

  // Divider
  ctx.strokeStyle = "#e4d8c8";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(246, 12); ctx.lineTo(246, h - 12); ctx.stroke();

  // Group 2 (Right): Bandgap (Eg) Regime Donut + Legend
  let metallic = 0, narrow = 0, semi = 0, wide = 0;
  structs.forEach(st => {
    const eg = Number(st.bandgap_ev);
    if (!Number.isFinite(eg) || eg <= 0.05) metallic++;
    else if (eg < 1.2) narrow++;
    else if (eg <= 2.5) semi++;
    else wide++;
  });
  const regimes = [
    { label: "Metal / Zero", val: metallic, col: "#64748b" },
    { label: "0.05–1.2 eV", val: narrow, col: pal.chartTertiary },
    { label: "1.2–2.5 eV", val: semi, col: pal.chartSecondary },
    { label: "> 2.5 eV", val: wide, col: pal.chartPrimary }
  ].filter(r => r.val > 0);

  ctx.fillStyle = "#475569";
  ctx.font = `700 11px ${uiSans}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("BANDGAP (Eg) REGIMES", 262, 10);

  const dcx = 316, dcy = 104, rOut = 48, rIn = 27;
  let ang0 = -Math.PI * 0.5;
  regimes.forEach(r => {
    const sweep = (r.val / structs.length) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(dcx, dcy, rOut, ang0, ang0 + sweep);
    ctx.arc(dcx, dcy, rIn, ang0 + sweep, ang0, true);
    ctx.closePath();
    ctx.fillStyle = r.col;
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ang0 += sweep;
  });

  // Donut center total
  ctx.fillStyle = "#0f172a";
  ctx.font = `800 16px ${uiSans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(structs.length), dcx, dcy - 5);
  ctx.fillStyle = "#64748b";
  ctx.font = `600 9.5px ${uiSans}`;
  ctx.fillText("CIFs", dcx, dcy + 10);

  // Right Legend
  regimes.forEach((r, i) => {
    const ly = 58 + i * 27;
    ctx.fillStyle = r.col;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(376, ly, 10, 10, 3);
    else ctx.rect(376, ly, 10, 10);
    ctx.fill();
    ctx.fillStyle = "#1e293b";
    ctx.font = `700 11px ${uiSans}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`${r.val}`, 391, ly - 1);
    ctx.fillStyle = "#64748b";
    ctx.font = `500 10.5px ${uiSans}`;
    ctx.fillText(r.label, 408, ly - 1);
  });

  // DFT code footer summary
  const codeCounts = {};
  structs.forEach(st => {
    const c = String(st.dft_code || "DFT").trim();
    codeCounts[c] = (codeCounts[c] || 0) + 1;
  });
  const codeTxt = Object.entries(codeCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k}: ${v}`).join("  •  ");
  ctx.fillStyle = "#5c493c";
  ctx.font = `600 10.5px ${uiSans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(`Codes: ${codeTxt}`, 364, h - 8);

  ctx.restore();
}

function _dashDrawPublicationsChart(cfg, dash, prof) {
  const canvas = document.getElementById("dash-chart-publications");
  const badge = document.getElementById("dash-chart-pub-badge");
  if (!canvas) return;
  const pal = DASH_THEME_PALETTES[cfg.theme] || DASH_THEME_PALETTES.amber;
  const pubs = _dashCollectVisiblePublications(prof);
  if (badge) badge.textContent = `${pubs.length} publication${pubs.length === 1 ? "" : "s"}`;

  const w = 480, h = 210;
  const dpr = Math.min(2.5, window.devicePixelRatio || 1.5);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  const uiSans = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  const byYear = {};
  pubs.forEach(p => {
    const yr = parseInt(p.year, 10);
    if (yr >= 2015 && yr <= 2035) byYear[yr] = (byYear[yr] || 0) + 1;
  });
  const years = Object.keys(byYear).map(Number).sort((a, b) => a - b).slice(-6);

  ctx.fillStyle = "#475569";
  ctx.font = `700 11px ${uiSans}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("PUBLICATIONS PER YEAR", 12, 10);

  if (!years.length) {
    ctx.fillStyle = "#64748b";
    ctx.font = `600 12.5px ${uiSans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Sync ORCID / Scholar in Academic CV to populate publication chart", 155, h * 0.52);
  } else {
    const px = 28, py = 36, pw = 258, ph = 136;
    const maxC = Math.max(1, ...years.map(y => byYear[y]));
    // Subtle horizontal grid
    ctx.strokeStyle = "#f1ece3";
    ctx.lineWidth = 1;
    for (let k = 0; k <= 3; k++) {
      const gy = py + ph - (k / 3) * ph;
      ctx.beginPath(); ctx.moveTo(px, gy); ctx.lineTo(px + pw, gy); ctx.stroke();
    }
    const slotW = pw / years.length;
    const barW = Math.min(28, slotW * 0.56);
    years.forEach((yr, idx) => {
      const cnt = byYear[yr];
      const cx = px + (idx + 0.5) * slotW;
      const bh = Math.max(6, (cnt / maxC) * (ph - 16));
      const top = py + ph - bh;
      const grad = ctx.createLinearGradient(0, top, 0, py + ph);
      grad.addColorStop(0, pal.chartPrimary);
      grad.addColorStop(1, pal.accentDark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") ctx.roundRect(cx - barW * 0.5, top, barW, bh, [5, 5, 0, 0]);
      else ctx.rect(cx - barW * 0.5, top, barW, bh);
      ctx.fill();

      // Count on top
      ctx.fillStyle = "#0f172a";
      ctx.font = `800 11.5px ${uiSans}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(String(cnt), cx, top - 4);

      // Year label
      ctx.fillStyle = "#475569";
      ctx.font = `600 11px ${uiSans}`;
      ctx.textBaseline = "top";
      ctx.fillText(String(yr), cx, py + ph + 7);
    });
  }

  // Vertical divider
  ctx.strokeStyle = "#e4d8c8";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(304, 12); ctx.lineTo(304, h - 12); ctx.stroke();

  // Right Panel: Impact Summary + Schedule Completion Ring
  const cites = Number(dash?.stats?.total_citations ?? prof?.total_citations ?? 0);
  const hIdx = Number(dash?.stats?.h_index ?? prof?.h_index ?? 0);
  const i10 = Number(prof?.i10_index ?? 0);
  const done = Number(dash?.stats?.completed_tasks ?? 0);
  const up = Number(dash?.stats?.upcoming_tasks ?? 0);
  const pctDone = (done + up) > 0 ? Math.round((done / (done + up)) * 100) : 0;

  ctx.fillStyle = "#475569";
  ctx.font = `700 11px ${uiSans}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("IMPACT & PROGRESS", 320, 10);

  // Schedule completion progress ring
  const rcx = 392, rcy = 72, rr = 32;
  ctx.strokeStyle = "#f1ece3";
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(rcx, rcy, rr, 0, Math.PI * 2); ctx.stroke();

  ctx.strokeStyle = pal.chartSecondary;
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(rcx, rcy, rr, -Math.PI * 0.5, -Math.PI * 0.5 + (pctDone / 100) * Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.font = `800 13.5px ${uiSans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${pctDone}%`, rcx, rcy - 4);
  ctx.fillStyle = "#64748b";
  ctx.font = `600 9px ${uiSans}`;
  ctx.fillText("Tasks Done", rcx, rcy + 10);

  // Compact metric pills below ring
  const pills = [
    { k: "Citations", v: String(cites), col: pal.chartViolet },
    { k: "h-index", v: String(hIdx), col: pal.chartPrimary },
    { k: "i10-index", v: String(i10), col: pal.chartSecondary }
  ];
  pills.forEach((p, i) => {
    const pyPill = 122 + i * 24;
    ctx.fillStyle = "#faf6ef";
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(320, pyPill, 146, 19, 5);
    else ctx.rect(320, pyPill, 146, 19);
    ctx.fill();
    ctx.fillStyle = "#475569";
    ctx.font = `600 10.5px ${uiSans}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(p.k, 328, pyPill + 9.5);
    ctx.fillStyle = p.col;
    ctx.font = `800 11.5px ${uiSans}`;
    ctx.textAlign = "right";
    ctx.fillText(p.v, 458, pyPill + 9.5);
  });

  ctx.restore();
}

// ============================================================================
// 6. Feeds (Schedule, Structures, News Spotlight, Literature & Researcher Card)
// ============================================================================

function _dashRenderFeeds(cfg, dash, prof) {
  const lim = cfg.feedLimit || 4;

  // Schedule List
  const schedList = document.getElementById("dashboard-schedule-list");
  if (schedList) {
    const stateSched = Array.isArray(window.STATE?.schedule) ? window.STATE.schedule : [];
    const items = stateSched.length >= (dash?.upcoming_schedule?.length || 0) ? stateSched : (dash?.upcoming_schedule || []);
    if (!items.length) {
      schedList.innerHTML = `<div style="color:var(--text-muted); font-size:13px; padding:12px;">No scheduled sessions yet. Click "Open Full Calendar" to add events.</div>`;
    } else {
      schedList.innerHTML = items.slice(0, lim).map(item => `
        <div class="item-card" style="padding:12px 14px; margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
            <div>
              <div class="item-title" style="font-size:14px;">${_dashEsc(item.title)}</div>
              <div class="item-meta" style="margin-bottom:4px;">
                📍 ${_dashEsc(item.instrument_or_location || "Lab/Cluster")} &nbsp;|&nbsp; 🕒 ${_dashEsc(item.start_date)} (${_dashEsc(item.start_time)}–${_dashEsc(item.end_time)})
              </div>
            </div>
            <div style="display:flex; gap:6px; align-items:center;">
              <button class="btn btn-outline btn-sm" onclick="pushSingleEventToGoogleCalendar(${item.id})" title="Add to Google Calendar">📅 +GCal</button>
              <span class="badge ${item.status === 'Completed' ? 'badge-green' : item.status === 'In Progress' ? 'badge-amber' : 'badge-blue'}">
                ${_dashEsc(item.status)}
              </span>
            </div>
          </div>
        </div>
      `).join("");
    }
  }

  // Recent Structures
  const structList = document.getElementById("dashboard-structures-list");
  if (structList) {
    const stateStructs = Array.isArray(window.STATE?.structures) ? window.STATE.structures : [];
    const structs = stateStructs.length >= (dash?.recent_structures?.length || 0) ? stateStructs : (dash?.recent_structures || []);
    if (!structs.length) {
      structList.innerHTML = `<div style="color:var(--text-muted); font-size:13px; padding:12px;">No crystal structures saved yet. Drag &amp; drop a *.cif file in the Crystal Structures tab!</div>`;
    } else {
      structList.innerHTML = structs.slice(0, Math.min(lim, 6)).map(st => `
        <div class="item-card" style="padding:12px 14px; margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <div style="display:flex; gap:6px; align-items:center;">
              <span class="badge badge-purple">${_dashEsc(st.crystal_system || "Cubic")}</span>
              <span class="badge badge-teal">${_dashEsc(st.dft_code || "VASP")} (${_dashEsc(st.dft_functional || "PBE")})</span>
            </div>
            <span class="badge ${st.bandgap_ev > 0 ? 'badge-green' : 'badge-amber'}">Eg: ${Number(st.bandgap_ev || 0).toFixed(2)} eV</span>
          </div>
          <div class="item-title" style="font-size:14px; margin-top:6px;">
            💎 <strong>${_dashEsc(st.chemical_formula)}</strong> — ${_dashEsc(st.name)}
          </div>
          <div style="font-size:12px; color:var(--text-secondary); margin-top:4px;">
            Lattice: <em>a</em>=${Number(st.a || 0).toFixed(3)} Å, <em>b</em>=${Number(st.b || 0).toFixed(3)} Å, <em>c</em>=${Number(st.c || 0).toFixed(3)} Å &nbsp;|&nbsp; Space Group: <code>${_dashEsc(st.space_group || "")}</code>
          </div>
          <div style="display:flex; justify-content:flex-end; gap:6px; margin-top:8px;">
            <button class="btn btn-outline btn-sm" onclick="viewCifModal(${st.id})">👁️ View CIF / POSCAR</button>
            <button class="btn btn-teal btn-sm" onclick="downloadPoscarById(${st.id})">⚡ POSCAR</button>
          </div>
        </div>
      `).join("");
    }
  }

  // News Spotlight
  const newsList = document.getElementById("dashboard-news-list");
  if (newsList) {
    const arts = _dashCollectVisibleNews();
    if (!arts.length) {
      newsList.innerHTML = `<div style="color:var(--text-muted); font-size:13px; padding:10px;">No published research news articles yet. Open News &amp; Articles to explore or publish highlights.</div>`;
    } else {
      newsList.innerHTML = `<div class="dash-news-grid">` + arts.slice(0, lim >= 5 ? 6 : 3).map(a => {
        const excerpt = String(a.summary || a.subtitle || a.excerpt || "").replace(/<[^>]+>/g, "").trim();
        const dt = String(a.published_at || a.date || "").slice(0, 10);
        const safeId = _dashEsc(String(a.id || ""));
        return `
          <div class="dash-news-item" onclick="dashStudioOpenNewsArticle('${safeId}')">
            <div>
              <div class="dash-news-meta">
                <span class="badge badge-amber">${_dashEsc(a.category || "Research")}</span>
                <span>${_dashEsc(dt)}</span>
              </div>
              <div class="dash-news-title" style="margin-top:6px;">${_dashEsc(a.title)}</div>
              ${excerpt ? `<div class="dash-news-excerpt" style="margin-top:5px;">${_dashEsc(excerpt)}</div>` : ""}
            </div>
            <div style="font-size:11.5px; font-weight:700; color:var(--dash-accent);">Read Article →</div>
          </div>
        `;
      }).join("") + `</div>`;
    }
  }

  // Recent Literature (falls back to peer-reviewed publications when visitor workspace has 0 public library entries)
  const papersList = document.getElementById("dashboard-papers-list");
  if (papersList) {
    const statePapers = (window.STATE?.papers || []).filter(p => !p.in_trash && !p._fromUserEmail);
    const papers = statePapers.length >= (dash?.recent_papers?.length || 0) ? statePapers : (dash?.recent_papers || []);
    if (!papers.length) {
      const pubs = _dashCollectVisiblePublications(prof);
      if (pubs.length) {
        papersList.innerHTML = `<div class="grid-3">` + pubs.slice(0, lim >= 5 ? 6 : 3).map(pub => `
          <div class="item-card" style="margin-bottom:0; display:flex; flex-direction:column; justify-content:space-between;">
            <div>
              <div style="display:flex; justify-content:space-between; gap:6px; margin-bottom:6px; align-items:center;">
                <span class="badge badge-amber">Peer-Reviewed (${_dashEsc(String(pub.year || ""))})</span>
                ${pub.doi ? `<a href="https://doi.org/${encodeURIComponent(pub.doi)}" target="_blank" rel="noopener" style="font-size:11.5px; font-weight:700; color:var(--dash-accent); text-decoration:none;">DOI ↗</a>` : ""}
              </div>
              <div class="item-title" style="font-size:13.8px; line-height:1.4;">${typeof renderScientificTitle === "function" ? renderScientificTitle(pub.title) : _dashEsc(pub.title)}</div>
              <div class="item-meta" style="margin-top:4px;"><em>${_dashEsc(pub.journal || "")}</em>${pub.volume ? `, <strong>${_dashEsc(pub.volume)}</strong>` : ""}${pub.pages ? `, ${_dashEsc(pub.pages)}` : ""}</div>
            </div>
            <div class="item-tags" style="margin-top:8px;">
              <span class="badge badge-slate">📄 Lab Publication</span>
              ${pub.authors ? `<span class="badge badge-purple" title="${_dashEsc(pub.authors)}">${_dashEsc(String(pub.authors).split(",")[0] + (String(pub.authors).includes(",") ? " et al." : ""))}</span>` : ""}
            </div>
          </div>
        `).join("") + `</div>`;
      } else {
        papersList.innerHTML = `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:8px 4px;">
            <span style="color:var(--text-muted); font-size:13px;">No public papers displayed in this workspace yet. Visit References to paste a DOI or explore our peer-reviewed publications in Academic CV.</span>
            <button type="button" class="btn btn-outline btn-sm" onclick="switchTabByName('literature')">➕ Add Reference via DOI</button>
          </div>
        `;
      }
    } else {
      papersList.innerHTML = `<div class="grid-3">` + papers.slice(0, lim >= 5 ? 6 : 3).map(p => `
        <div class="item-card" style="margin-bottom:0; display:flex; flex-direction:column; justify-content:space-between;">
          <div>
            <div style="display:flex; justify-content:space-between; gap:6px; margin-bottom:6px;">
              <span class="badge badge-green">${_dashEsc(p.status)}</span>
              <span style="font-size:11.5px; color:var(--text-muted);">Cited: ${p.citation_count || 0}</span>
            </div>
            <div class="item-title" style="font-size:14px;">${typeof renderScientificTitle === "function" ? renderScientificTitle(p.title) : _dashEsc(p.title)}</div>
            <div class="item-meta">${_dashEsc(p.authors)} — <em>${_dashEsc(p.journal)}</em> (${p.year || ""})</div>
          </div>
          <div class="item-tags">
            ${p.material_system ? `<span class="badge badge-purple">⚛️ ${_dashEsc(p.material_system)}</span>` : ""}
            ${p.characterization_tags ? `<span class="badge badge-slate">🔬 ${_dashEsc(p.characterization_tags)}</span>` : ""}
          </div>
        </div>
      `).join("") + `</div>`;
    }
  }

  // Researcher Spotlight Card
  const resCard = document.getElementById("dashboard-researcher-card");
  if (resCard) {
    const fullName = prof?.full_name || "Vu Tien Lam";
    const role = prof?.title_role || "Ph.D. Researcher in Materials Science & Engineering";
    const affil = prof?.affiliation || "Energy Transport Lab., Sungkyunkwan University";
    const advisor = prof?.advisor ? ` • Advisor: <strong>${_dashEsc(prof.advisor)}</strong>` : "";
    const bio = String(prof?.bio || "Computational and Solid-State Materials Science researcher specializing in first-principles DFT simulations of 2D quantum materials, ferroelectrics, and spin-orbit phenomena.").trim();
    const shortBio = bio.length > 260 ? bio.slice(0, 257).trim() + "…" : bio;
    const pubs = _dashCollectVisiblePublications(prof);
    const featuredPub = pubs.find(p => /nature/i.test(String(p.journal || ""))) || pubs[0] || null;
    resCard.innerHTML = `
      <div class="dash-researcher-inner">
        <img src="profile_photo.jpg" alt="${_dashEsc(fullName)}" class="dash-res-photo"
          onerror="if(this.src.indexOf('/static/')===-1){this.src='/static/profile_photo.jpg';}else{this.style.display='none';}" />
        <div style="min-width:0;">
          <div class="dash-res-name">${_dashEsc(fullName)}</div>
          <div class="dash-res-role">${_dashEsc(role)}</div>
          <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">🏛️ ${_dashEsc(affil)}${advisor}</div>
          <div class="dash-res-bio">${_dashEsc(shortBio)}</div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:10px;">
            <button type="button" class="btn btn-primary btn-sm" onclick="switchTabByName('cv')">📜 Full Academic CV →</button>
            ${prof?.orcid_id ? `<a class="btn btn-outline btn-sm" href="https://orcid.org/${encodeURIComponent(prof.orcid_id)}" target="_blank" rel="noopener">🟢 ORCID ↗</a>` : ""}
            ${prof?.scholar_id ? `<a class="btn btn-outline btn-sm" href="https://scholar.google.com/citations?user=${encodeURIComponent(prof.scholar_id)}" target="_blank" rel="noopener">🎓 Google Scholar ↗</a>` : ""}
            <button type="button" class="btn btn-outline btn-sm strict-admin-only" onclick="openDashboardCustomizeModal()">🎨 Customize Dashboard</button>
          </div>
        </div>
        ${featuredPub ? `
          <div class="dash-res-pub-box">
            <div style="font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.06em; color:var(--dash-accent); margin-bottom:5px;">
              🏆 Featured Publication (${_dashEsc(String(featuredPub.year || ""))})
            </div>
            <div style="font-family:'Source Serif 4', Georgia, serif; font-size:13.2px; font-weight:700; color:var(--text-main); line-height:1.38;">
              ${typeof renderScientificTitle === "function" ? renderScientificTitle(featuredPub.title) : _dashEsc(featuredPub.title)}
            </div>
            <div style="font-size:11.5px; color:var(--text-secondary); margin-top:5px;">
              <em>${_dashEsc(featuredPub.journal || "")}</em>${featuredPub.volume ? `, <strong>${_dashEsc(featuredPub.volume)}</strong>` : ""}${featuredPub.pages ? `, ${_dashEsc(featuredPub.pages)}` : ""}
            </div>
            ${featuredPub.doi ? `<a href="https://doi.org/${encodeURIComponent(featuredPub.doi)}" target="_blank" rel="noopener" style="display:inline-block; margin-top:6px; font-size:11.5px; font-weight:700; color:var(--dash-accent); text-decoration:none;">DOI: ${_dashEsc(featuredPub.doi)} ↗</a>` : ""}
          </div>
        ` : ""}
      </div>
    `;
  }
}

function dashStudioOpenNewsArticle(articleId) {
  if (typeof switchTabByName === "function") switchTabByName("news");
  setTimeout(() => {
    if (typeof openNewsJournalModal === "function" && articleId) {
      openNewsJournalModal(articleId);
    }
  }, 120);
}
window.dashStudioOpenNewsArticle = dashStudioOpenNewsArticle;

// ============================================================================
// Master Render Entrypoint (called by app.js renderDashboard)
// ============================================================================

function _dashStudioRender(dash) {
  const safeDash = dash || DASH_STUDIO_STATE.lastDashData || { stats: {} };
  DASH_STUDIO_STATE.lastDashData = safeDash;
  const prof = safeDash.profile || window.STATE?.profile || {};
  const cfg = getDashboardUiConfig(prof);

  _dashApplyThemeAndOrder(cfg);
  _dashRenderHero(cfg, safeDash, prof);
  _dashRenderAnnouncement(cfg);
  _dashRenderKpis(cfg, safeDash, prof);
  _dashRenderEcosystem(cfg, safeDash);
  _dashDrawStructuresChart(cfg);
  _dashDrawPublicationsChart(cfg, safeDash, prof);
  _dashRenderFeeds(cfg, safeDash, prof);

  if (typeof initDashboardDftCard === "function") {
    initDashboardDftCard();
  }
}
window._dashStudioRender = _dashStudioRender;

function dashStudioOnTabChanged(tabId) {
  if (tabId === "dashboard") {
    const cfg = getDashboardUiConfig();
    if (cfg.showHeroVisual && cfg.heroStyle !== "compact") {
      _dashStartOrDrawHeroCanvas(cfg);
    }
    _dashDrawStructuresChart(cfg);
    _dashDrawPublicationsChart(cfg, DASH_STUDIO_STATE.lastDashData || {}, window.STATE?.profile || {});
  } else {
    _dashStopHeroAnimation();
  }
}
window.dashStudioOnTabChanged = dashStudioOnTabChanged;

// ============================================================================
// Admin Dashboard Customization Modal (Theme, Layout, Section Order, Content)
// ============================================================================

function dashSetPeekMode(on) {
  const modal = document.getElementById("dash-customize-modal");
  if (!modal) return;
  modal.style.opacity = on ? "0.10" : "";
  modal.style.transition = "opacity 0.16s ease";
}
window.dashSetPeekMode = dashSetPeekMode;

function dashSwitchCustomizeTab(tabKey) {
  DASH_STUDIO_STATE.activeCustTab = tabKey || "layout";
  document.querySelectorAll("#dash-customize-modal .dash-cust-tab").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-dc-tab") === DASH_STUDIO_STATE.activeCustTab);
  });
  ["layout", "sections", "content"].forEach(k => {
    const pane = document.getElementById(`dc-pane-${k}`);
    if (pane) pane.style.display = k === DASH_STUDIO_STATE.activeCustTab ? "block" : "none";
  });
}
window.dashSwitchCustomizeTab = dashSwitchCustomizeTab;

function _dashSyncThemeSwatches(themeKey) {
  const key = DASH_THEME_PALETTES[themeKey] ? themeKey : "amber";
  const inp = document.getElementById("dc-theme");
  if (inp) inp.value = key;
  document.querySelectorAll("#dc-palette-swatches .cvc-swatch").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-dc-theme") === key);
  });
  const pill = document.getElementById("dc-active-theme-pill");
  if (pill) pill.textContent = DASH_THEME_PALETTES[key].name;
}

function dashSelectThemeSwatch(themeKey) {
  _dashSyncThemeSwatches(themeKey);
  dashPreviewCustomizeDraft();
}
window.dashSelectThemeSwatch = dashSelectThemeSwatch;

function _dashRenderSectionOrderEditor() {
  const listEl = document.getElementById("dc-section-order-list");
  const draft = DASH_STUDIO_STATE.workingDraft;
  if (!listEl || !draft) return;
  const hiddenSet = new Set(draft.hiddenSections || []);
  listEl.innerHTML = draft.sectionOrder.map((key, idx) => {
    const meta = DASH_SECTION_META[key] || { icon: "📦", label: key, desc: "" };
    const visible = !hiddenSet.has(key);
    return `
      <div class="dash-order-item ${visible ? "" : "is-hidden"}" draggable="true"
           data-sec-key="${key}"
           ondragstart="_dashSecDragStart(event, '${key}')"
           ondragover="_dashSecDragOver(event)"
           ondragleave="_dashSecDragLeave(event)"
           ondrop="_dashSecDrop(event, '${key}')"
           ondragend="_dashSecDragEnd(event)">
        <div class="dash-order-left">
          <span class="dash-order-grip" title="Drag to reorder">⋮⋮</span>
          <span style="font-size:15px;">${meta.icon}</span>
          <div style="min-width:0;">
            <div style="font-size:12.5px; font-weight:700; color:var(--text-main);">${_dashEsc(meta.label)}</div>
            <div style="font-size:11px; color:var(--text-muted);">${_dashEsc(meta.desc)}</div>
          </div>
        </div>
        <div class="dash-order-right">
          <button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px;"
            ${idx === 0 ? "disabled" : ""} onclick="dashMoveSectionOrder('${key}', -1)" title="Move Up">↑</button>
          <button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px;"
            ${idx === draft.sectionOrder.length - 1 ? "disabled" : ""} onclick="dashMoveSectionOrder('${key}', 1)" title="Move Down">↓</button>
          <label class="dash-cust-chk" style="margin-left:4px;">
            <input type="checkbox" ${visible ? "checked" : ""} onchange="dashToggleSectionVisibility('${key}', this.checked)" />
            <span style="font-size:11.5px;">Show</span>
          </label>
        </div>
      </div>
    `;
  }).join("");
}

function dashMoveSectionOrder(key, delta) {
  const draft = DASH_STUDIO_STATE.workingDraft;
  if (!draft) return;
  const idx = draft.sectionOrder.indexOf(key);
  const next = idx + delta;
  if (idx < 0 || next < 0 || next >= draft.sectionOrder.length) return;
  const [moved] = draft.sectionOrder.splice(idx, 1);
  draft.sectionOrder.splice(next, 0, moved);
  _dashRenderSectionOrderEditor();
  dashPreviewCustomizeDraft();
}
window.dashMoveSectionOrder = dashMoveSectionOrder;

function dashToggleSectionVisibility(key, isVisible) {
  const draft = DASH_STUDIO_STATE.workingDraft;
  if (!draft) return;
  const set = new Set(draft.hiddenSections || []);
  if (isVisible) set.delete(key);
  else set.add(key);
  draft.hiddenSections = Array.from(set);
  if (key === "announcement") {
    draft.announcementEnabled = Boolean(isVisible);
    const annChk = document.getElementById("dc-ann-enabled");
    if (annChk) annChk.checked = Boolean(isVisible);
  }
  _dashRenderSectionOrderEditor();
  dashPreviewCustomizeDraft();
}
window.dashToggleSectionVisibility = dashToggleSectionVisibility;

function _dashSecDragStart(ev, key) {
  DASH_STUDIO_STATE.dragSrcSection = key;
  ev.dataTransfer.effectAllowed = "move";
  ev.currentTarget.style.opacity = "0.45";
}
function _dashSecDragOver(ev) {
  ev.preventDefault();
  ev.currentTarget.classList.add("drag-over");
}
function _dashSecDragLeave(ev) {
  ev.currentTarget.classList.remove("drag-over");
}
function _dashSecDrop(ev, destKey) {
  ev.preventDefault();
  ev.currentTarget.classList.remove("drag-over");
  const srcKey = DASH_STUDIO_STATE.dragSrcSection;
  const draft = DASH_STUDIO_STATE.workingDraft;
  if (!draft || !srcKey || srcKey === destKey) return;
  const from = draft.sectionOrder.indexOf(srcKey);
  const to = draft.sectionOrder.indexOf(destKey);
  if (from < 0 || to < 0) return;
  const [moved] = draft.sectionOrder.splice(from, 1);
  draft.sectionOrder.splice(to, 0, moved);
  _dashRenderSectionOrderEditor();
  dashPreviewCustomizeDraft();
}
function _dashSecDragEnd(ev) {
  ev.currentTarget.style.opacity = "";
  DASH_STUDIO_STATE.dragSrcSection = null;
}
window._dashSecDragStart = _dashSecDragStart;
window._dashSecDragOver = _dashSecDragOver;
window._dashSecDragLeave = _dashSecDragLeave;
window._dashSecDrop = _dashSecDrop;
window._dashSecDragEnd = _dashSecDragEnd;

function _dashPopulateModalInputs(cfg) {
  const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v ?? ""); };
  const setC = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
  _dashSyncThemeSwatches(cfg.theme);
  setV("dc-hero-style", cfg.heroStyle);
  setV("dc-kpi-mode", cfg.kpiMode);
  setV("dc-feeds-layout", cfg.feedsLayout);
  setV("dc-density", cfg.density);
  setV("dc-feed-limit", cfg.feedLimit);
  setC("dc-enable-motion", cfg.enableMotion);
  setC("dc-show-hero-visual", cfg.showHeroVisual);
  setC("dc-show-eco-subpills", cfg.showEcoSubpills);

  setV("dc-hero-eyebrow", cfg.heroEyebrow);
  setV("dc-hero-title", cfg.heroTitle);
  setV("dc-hero-desc", cfg.heroDesc);
  setV("dc-hero-tags", (cfg.heroTags || []).join(", "));
  setV("dc-hero-cta-label", cfg.heroCtaLabel);
  setV("dc-hero-cta-tab", cfg.heroCtaTab);

  setC("dc-ann-enabled", cfg.announcementEnabled);
  setV("dc-ann-badge", cfg.announcementBadge);
  setV("dc-ann-title", cfg.announcementTitle);
  setV("dc-ann-body", cfg.announcementBody);
  setV("dc-ann-cta-label", cfg.announcementCtaLabel);
  setV("dc-ann-cta-target", cfg.announcementCtaTarget);
}

function _dashCollectDraftFromInputs() {
  const draft = DASH_STUDIO_STATE.workingDraft || JSON.parse(JSON.stringify(DASH_DEFAULT_UI));
  const gV = (id, fb) => { const el = document.getElementById(id); return el ? el.value : fb; };
  const gC = (id, fb) => { const el = document.getElementById(id); return el ? Boolean(el.checked) : fb; };

  draft.theme = gV("dc-theme", draft.theme);
  draft.heroStyle = gV("dc-hero-style", draft.heroStyle);
  draft.kpiMode = gV("dc-kpi-mode", draft.kpiMode);
  draft.feedsLayout = gV("dc-feeds-layout", draft.feedsLayout);
  draft.density = gV("dc-density", draft.density);
  draft.feedLimit = parseInt(gV("dc-feed-limit", draft.feedLimit), 10) || 4;
  draft.enableMotion = gC("dc-enable-motion", true);
  draft.showHeroVisual = gC("dc-show-hero-visual", true);
  draft.showEcoSubpills = gC("dc-show-eco-subpills", true);

  draft.heroEyebrow = gV("dc-hero-eyebrow", "").trim() || DASH_DEFAULT_UI.heroEyebrow;
  draft.heroTitle = gV("dc-hero-title", "").trim() || DASH_DEFAULT_UI.heroTitle;
  draft.heroDesc = gV("dc-hero-desc", "").trim() || DASH_DEFAULT_UI.heroDesc;
  const rawTags = gV("dc-hero-tags", "").split(",").map(s => s.trim()).filter(Boolean);
  draft.heroTags = rawTags.length ? rawTags : [...DASH_DEFAULT_UI.heroTags];
  draft.heroCtaLabel = gV("dc-hero-cta-label", "").trim() || DASH_DEFAULT_UI.heroCtaLabel;
  draft.heroCtaTab = gV("dc-hero-cta-tab", "castep");

  draft.announcementEnabled = gC("dc-ann-enabled", true);
  draft.announcementBadge = gV("dc-ann-badge", "").trim() || "Spotlight";
  draft.announcementTitle = gV("dc-ann-title", "").trim();
  draft.announcementBody = gV("dc-ann-body", "").trim();
  draft.announcementCtaLabel = gV("dc-ann-cta-label", "").trim();
  draft.announcementCtaTarget = gV("dc-ann-cta-target", "").trim();

  // Keep announcement visibility in sync with checkbox
  const hSet = new Set(draft.hiddenSections || []);
  if (draft.announcementEnabled) hSet.delete("announcement");
  else hSet.add("announcement");
  draft.hiddenSections = Array.from(hSet);

  DASH_STUDIO_STATE.workingDraft = draft;
  return draft;
}

function dashApplyLayoutPreset(preset) {
  const draft = _dashCollectDraftFromInputs();
  if (preset === "showcase") {
    draft.heroStyle = "scholarly";
    draft.kpiMode = "6";
    draft.feedsLayout = "two_col";
    draft.density = "comfortable";
    draft.showHeroVisual = true;
    draft.showEcoSubpills = true;
    draft.hiddenSections = [];
    draft.announcementEnabled = true;
    draft.sectionOrder = [...DASH_DEFAULT_UI.sectionOrder];
  } else if (preset === "compact_lab") {
    draft.heroStyle = "compact";
    draft.kpiMode = "4";
    draft.feedsLayout = "wide_left";
    draft.density = "compact";
    draft.showHeroVisual = false;
    draft.showEcoSubpills = true;
    draft.announcementEnabled = false;
    draft.hiddenSections = ["announcement", "researcher"];
    draft.sectionOrder = ["hero", "kpis", "admin_users", "ecosystem", "feeds_pair", "analytics", "dft_course", "literature", "news_spotlight", "announcement", "researcher"];
  } else if (preset === "academic_teaching") {
    draft.heroStyle = "editorial";
    draft.kpiMode = "6";
    draft.feedsLayout = "two_col";
    draft.density = "comfortable";
    draft.showHeroVisual = true;
    draft.showEcoSubpills = true;
    draft.announcementEnabled = true;
    draft.hiddenSections = [];
    draft.sectionOrder = ["hero", "dft_course", "ecosystem", "kpis", "researcher", "analytics", "news_spotlight", "feeds_pair", "literature", "announcement", "admin_users"];
  }
  _dashPopulateModalInputs(draft);
  _dashRenderSectionOrderEditor();
  dashPreviewCustomizeDraft();
  if (typeof showToast === "function") showToast("Applied Dashboard layout preset (click Save & Sync to persist).", "info");
}
window.dashApplyLayoutPreset = dashApplyLayoutPreset;

function openDashboardCustomizeModal(initialTab = "layout") {
  if (typeof requireStrictAdminAuth === "function" && !requireStrictAdminAuth()) return;
  const modal = document.getElementById("dash-customize-modal");
  if (!modal) return;
  if (!window.STATE) window.STATE = {};
  if (!window.STATE.profile) window.STATE.profile = {};
  if (!DASH_STUDIO_STATE.originalSnapshot) {
    DASH_STUDIO_STATE.originalSnapshot = window.STATE.profile.skills?._dashboard_ui
      ? JSON.parse(JSON.stringify(window.STATE.profile.skills._dashboard_ui))
      : null;
  }
  const cur = getDashboardUiConfig(window.STATE.profile);
  DASH_STUDIO_STATE.workingDraft = JSON.parse(JSON.stringify(cur));
  _dashPopulateModalInputs(DASH_STUDIO_STATE.workingDraft);
  _dashRenderSectionOrderEditor();
  dashSwitchCustomizeTab(initialTab);
  modal.classList.add("open");
}
window.openDashboardCustomizeModal = openDashboardCustomizeModal;

function dashPreviewCustomizeDraft() {
  if (!window.STATE) return;
  if (!window.STATE.profile) window.STATE.profile = {};
  const draft = _dashCollectDraftFromInputs();
  window.STATE.profile.skills = { ...(window.STATE.profile.skills || {}), _dashboard_ui: JSON.parse(JSON.stringify(draft)) };
  _dashStudioRender(DASH_STUDIO_STATE.lastDashData || { stats: {}, profile: window.STATE.profile });
}
window.dashPreviewCustomizeDraft = dashPreviewCustomizeDraft;

function dashResetDefaultUiConfig() {
  DASH_STUDIO_STATE.workingDraft = JSON.parse(JSON.stringify(DASH_DEFAULT_UI));
  _dashPopulateModalInputs(DASH_STUDIO_STATE.workingDraft);
  _dashRenderSectionOrderEditor();
  dashPreviewCustomizeDraft();
  if (typeof showToast === "function") showToast("Reset Dashboard settings to defaults (click Save & Sync to persist).", "info");
}
window.dashResetDefaultUiConfig = dashResetDefaultUiConfig;

function dashCancelCustomizeModal() {
  if (window.STATE?.profile) {
    const nextSkills = { ...(window.STATE.profile.skills || {}) };
    if (DASH_STUDIO_STATE.originalSnapshot) {
      nextSkills._dashboard_ui = JSON.parse(JSON.stringify(DASH_STUDIO_STATE.originalSnapshot));
    } else {
      delete nextSkills._dashboard_ui;
    }
    window.STATE.profile.skills = nextSkills;
    _dashStudioRender(DASH_STUDIO_STATE.lastDashData || { stats: {}, profile: window.STATE.profile });
  }
  DASH_STUDIO_STATE.originalSnapshot = null;
  DASH_STUDIO_STATE.workingDraft = null;
  if (typeof closeModal === "function") closeModal("dash-customize-modal");
  else document.getElementById("dash-customize-modal")?.classList.remove("open");
}
window.dashCancelCustomizeModal = dashCancelCustomizeModal;

async function saveDashboardCustomizeModal() {
  if (typeof requireStrictAdminAuth === "function" && !requireStrictAdminAuth()) return;
  if (!window.STATE) window.STATE = {};
  if (!window.STATE.profile) window.STATE.profile = {};
  const draft = _dashCollectDraftFromInputs();
  window.STATE.profile.skills = {
    ...(window.STATE.profile.skills || {}),
    _dashboard_ui: JSON.parse(JSON.stringify(draft))
  };
  try {
    localStorage.setItem(DASH_UI_STORAGE_KEY, JSON.stringify(draft));
  } catch (_) {}

  DASH_STUDIO_STATE.originalSnapshot = null;
  DASH_STUDIO_STATE.workingDraft = null;
  if (typeof closeModal === "function") closeModal("dash-customize-modal");
  else document.getElementById("dash-customize-modal")?.classList.remove("open");

  _dashStudioRender(DASH_STUDIO_STATE.lastDashData || { stats: {}, profile: window.STATE.profile });

  if (typeof persistProfileState === "function") {
    try {
      await persistProfileState();
    } catch (e) {
      console.warn("[DashboardStudio] persistProfileState notice:", e);
    }
  } else if (typeof saveStaticDb === "function") {
    saveStaticDb();
  }
  if (typeof showToast === "function") {
    showToast("✅ Saved Dashboard layout, theme & introduction! Syncing to cloud...", "success");
  }
}
window.saveDashboardCustomizeModal = saveDashboardCustomizeModal;

// Pause/resume hero canvas cleanly when switching browser tabs
document.addEventListener("visibilitychange", () => {
  if (document.hidden) _dashStopHeroAnimation();
  else dashStudioOnTabChanged(document.querySelector(".tab-pane.active")?.id?.replace("tab-", "") || "");
});
