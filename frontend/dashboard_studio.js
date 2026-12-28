// ============================================================================
// Scientific Research Portal — Dashboard Content & Layout Studio (v335)
// Unified Signature Academic Amber Website Identity (CV retains independent theme)
// Comprehensive 4-Tab Admin Dashboard CMS + Crisp Vector SVG Analytics
// + 1:1 HiDPI Hero 2D Lattice/Berry Canvas + Sync to data.json via _dashboard_ui
// ============================================================================

const DASH_UI_STORAGE_KEY = "matsci_dashboard_ui_v1";
const SITE_BRAND_FAST_STORAGE_KEY = "matsci_site_brand_fast_v1";
const DASH_BRAND_FRESH_MS = 600000; // 10 min CDN propagation grace window
const DASH_LEGACY_THEME_KEYS = [
  "matsci_site_theme_css_v1",
  "matsci_site_theme_css_v2",
  "matsci_site_theme_css_v3"
];

function _dashExtractBrandPayload(cfg) {
  const src = cfg && typeof cfg === "object" ? cfg : {};
  return {
    siteTitle: String(src.siteTitle || "").trim() || "Computational Database",
    siteSubtitle: src.siteSubtitle !== undefined ? String(src.siteSubtitle).trim() : "Vu Tien Lam | Sungkyunkwan University",
    siteLogoMode: src.siteLogoMode === "image" && String(src.siteLogoImage || "").trim() ? "image" : "text",
    siteLogoText: String(src.siteLogoText || "").trim() || "CD",
    siteLogoImage: String(src.siteLogoImage || "").trim(),
    siteLogoFit: src.siteLogoFit || "cover",
    _savedAtMs: Number(src._savedAtMs || 0) || Date.now()
  };
}

function _dashLoadFastBrandCache() {
  try {
    const raw = localStorage.getItem(SITE_BRAND_FAST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_) {
    return null;
  }
}

function _dashSafeStorageSet(key, val) {
  try {
    localStorage.setItem(key, val);
    return true;
  } catch (err) {
    // QuotaExceededError recovery: evict bulky re-fetchable news cache (already stored in IndexedDB + Cloud)
    try {
      ["matsci_news_articles_v1", "matsci_news_articles_ts_v1", ...DASH_LEGACY_THEME_KEYS].forEach(k => {
        try { localStorage.removeItem(k); } catch (_) {}
      });
      localStorage.setItem(key, val);
      return true;
    } catch (_) {
      return false;
    }
  }
}

function _dashSaveFastBrandCache(cfg) {
  const payload = _dashExtractBrandPayload(cfg);
  const json = JSON.stringify(payload);
  try {
    if (localStorage.getItem(SITE_BRAND_FAST_STORAGE_KEY) === json) return true;
  } catch (_) {}
  return _dashSafeStorageSet(SITE_BRAND_FAST_STORAGE_KEY, json);
}
window._dashSaveFastBrandCache = _dashSaveFastBrandCache;
window._dashLoadFastBrandCache = _dashLoadFastBrandCache;
window._dashExtractBrandPayload = _dashExtractBrandPayload;

// Single unified signature palette: Academic Amber
const DASH_AMBER_PALETTE = {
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
};

const DASH_SECTION_META = {
  hero:           { icon: "🌟", label: "Portal Hero & Website Introduction", desc: "Mission banner, focus chips, quick-launch actions & animated 2D lattice visual" },
  announcement:   { icon: "📌", label: "Pinned Spotlight / Lab Announcement", desc: "Highlight featured publications, lab news, or important platform notices" },
  kpis:           { icon: "📊", label: "Key Research Metrics (KPI Strip)", desc: "Interactive clickable counters for papers, structures, schedule & citations" },
  ecosystem:      { icon: "🧭", label: "Website Ecosystem & Interactive Studios", desc: "Complete directory of CastAn, 7 Post-Data Studios, XRD, MAE, DFT Course & Tools" },
  analytics:      { icon: "📈", label: "Live Scientific Analytics & Charts", desc: "Real-time bandgap/DFT structure statistics and annual publication output" },
  admin_users:    { icon: "👥", label: "Registered Users & Groups (Admin Only)", desc: "Visible strictly to Admin — manage personal accounts, groups & cloud sync" },
  dft_course:     { icon: "🎓", label: "12-Module DFT Theory Curriculum", desc: "Direct quick-jump pills for all weekly first-principles lectures & quizzes" },
  feeds_pair:     { icon: "📅", label: "Upcoming Schedule & Recent Structures", desc: "Live calendar sessions paired with recent DFT-computed crystal structures" },
  news_spotlight: { icon: "📰", label: "Latest Research News & Highlights", desc: "Recent published stories & scientific magazine highlights" },
  literature:     { icon: "📚", label: "Recent Literature Library", desc: "Recently curated papers with DOI enrichment & materials science tags" },
  researcher:     { icon: "👤", label: "Principal Researcher & Lab Spotlight", desc: "Researcher portrait, affiliation, bio, ORCID/Scholar & featured paper" }
};

const DASH_DEFAULT_HEADINGS = {
  ecoTitle: "🧭 Website Research Ecosystem & Interactive Studios",
  ecoSub: "Explore every computational suite, first-principles lecture module, and research workbench available on this portal",
  anaTitle: "📈 Live Scientific Portfolio & Database Analytics",
  anaSub: "Real-time statistical overview of modeled crystal systems, bandgap regimes, publication output & simulation progress",
  schedTitle: "📅 Upcoming Events & Google Calendar Slots",
  structTitle: "💎 Recent Crystal Structures & Simulations (*.cif)",
  newsTitle: "📰 Latest Research News & Scientific Highlights",
  litTitle: "📚 Recent Literature in Library"
};

const DASH_DEFAULT_QUICK_BUTTONS = [
  { label: "📐 7 Post-Data Studios", target: "post-data" },
  { label: "🎓 DFT Course (12)", target: "dft-theory" },
  { label: "📜 Academic CV", target: "cv" }
];

const DASH_DEFAULT_ECOSYSTEM_CARDS = [
  {
    id: "castan",
    cat: "computation",
    icon: "📊",
    iconBg: "#fef3c7",
    badge: "CASTEP · VASP",
    title: "CastAn — DFT Data Analysis",
    desc: "Publication-grade Band/PDOS, Phonon dispersion, AIMD thermodynamics, Optical spectra, 3D Charge Density Difference Δρ, Electrostatic Potential V(z), Spin Matrix & Mulliken analytics.",
    action: "Open CastAn →",
    target: "castep",
    hidden: false,
    subpills: [
      { label: "Band & PDOS", target: "castep" },
      { label: "Phonon / AIMD", target: "castep" },
      { label: "Δρ & V(z)", target: "castep" }
    ]
  },
  {
    id: "post-data",
    cat: "computation",
    icon: "📐",
    iconBg: "#eef2ff",
    badge: "7 Live Studios",
    title: "Field & Param Post-Processing",
    desc: "Multi-folder electric-field, strain & defect sweeps with automatic curve fitting, branch unwrapping, and OriginPro/Excel export.",
    action: "Open Post-Data →",
    target: "post-data",
    hidden: false,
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
    id: "structures",
    cat: "computation",
    icon: "💎",
    iconBg: "#ecfdf5",
    badge: "{structures} CIFs",
    title: "Crystal Structures (*.cif / POSCAR)",
    desc: "Interactive 3D ball-and-stick & polyhedral crystal viewer with space-group detection, lattice geometry, DFT metadata & instant VASP POSCAR export.",
    action: "Browse Library →",
    target: "structures",
    hidden: false,
    subpills: [
      { label: "3D Crystal Viewer", target: "structures" },
      { label: "POSCAR Export", target: "structures" }
    ]
  },
  {
    id: "xrd-mae",
    cat: "computation",
    icon: "📡",
    iconBg: "#f0f9ff",
    badge: "XRD · MAE",
    title: "Diffraction & Magnetism Simulators",
    desc: "Simulate powder XRD Bragg reflections, 2D Debye–Scherrer rings & experimental Rwp fitting, alongside Polar/Azimuthal Magnetic Anisotropy (MAE), VCMA sweeps & Bruno SOC.",
    action: "Open XRD Studio →",
    target: "xrd",
    hidden: false,
    subpills: [
      { label: "📡 Powder XRD", target: "xrd" },
      { label: "🧲 MAE & VCMA", target: "mae" }
    ]
  },
  {
    id: "dft-toolkit",
    cat: "theory",
    icon: "🎓",
    iconBg: "#fdf2f8",
    badge: "{lectures} Modules",
    title: "DFT Curriculum & Periodic Toolkit",
    desc: "Step-by-step first-principles physics lectures (each with a timed 10-question mastery test) paired with an interactive Periodic Table, stoichiometry weigher & unit converters.",
    action: "Start DFT Course →",
    target: "dft-theory",
    hidden: false,
    subpills: [
      { label: "🎓 {lectures} DFT Lectures", target: "dft-theory" },
      { label: "⚛️ Periodic & Calc", target: "toolkit" }
    ]
  },
  {
    id: "research-hub",
    cat: "research",
    icon: "📚",
    iconBg: "#f5f3ff",
    badge: "{pubs_or_refs} · {news} News",
    title: "Literature, Plagiarism, News & CV",
    desc: "DOI-enriched reference manager, AI Journal Finder & manuscript checker, curated Research News magazine, Google Calendar lab scheduler, and interactive Academic CV.",
    action: "Open References →",
    target: "literature",
    hidden: false,
    subpills: [
      { label: "📚 References", target: "literature" },
      { label: "🎯 Journal", target: "manuscript" },
      { label: "📰 News", target: "news" },
      { label: "📜 CV", target: "cv" }
    ]
  }
];

const DASH_DEFAULT_UI = {
  siteTitle: "Computational Database",
  siteSubtitle: "Vu Tien Lam | Sungkyunkwan University",
  siteLogoMode: "text",       // "text" | "image"
  siteLogoText: "CD",
  siteLogoImage: "",
  siteLogoFit: "cover",       // "cover" | "contain" | "contain-white"
  heroStyle: "scholarly",     // "scholarly" | "editorial" | "compact"
  kpiMode: "6",               // "6" | "4"
  feedsLayout: "two_col",     // "two_col" | "wide_left" | "stacked"
  density: "comfortable",     // "comfortable" | "compact"
  feedLimit: 4,
  enableMotion: true,
  showHeroVisual: true,
  showEcoSubpills: true,
  showResearcherPub: true,
  heroEyebrow: "COMPUTATIONAL MATERIALS SCIENCE PORTAL • SUNGKYUNKWAN UNIVERSITY",
  heroLiveText: "",
  heroTitle: "Computational Materials Database & First-Principles Analytics Studio",
  heroDesc: "An integrated scientific research portal uniting first-principles DFT analysis (CastAn for CASTEP/VASP), seven field- and strain-dependent Post-Data Studios (distances, Rashba & Berry curvature Ωz, spin-valley, ferroelectric polarization, optics, defect formation energy & strain engineering), powder XRD & MAE simulators, an interactive 12-module DFT curriculum, and a curated materials & literature archive.",
  heroTags: [
    "2D Janus Semiconductors",
    "Spin-Valleytronics & Berry Ωz",
    "Ferroelectric Polarization",
    "CASTEP & VASP DFT",
    "Multiferroics & MAE",
    "12-Module DFT Course"
  ],
  heroCanvasLabel: "2D Janus Lattice & K/K′ Valley Berry Curvature",
  heroCanvasChip: "DFT · SOC · Berry",
  heroCtaLabel: "📊 Launch CastAn →",
  heroCtaTab: "castep",
  heroQuickButtons: JSON.parse(JSON.stringify(DASH_DEFAULT_QUICK_BUTTONS)),
  announcementEnabled: true,
  announcementBadge: "Featured Research",
  announcementTitle: "Explore Our 7 Post-Data Studios & Latest Nature Communications (2026) Work",
  announcementBody: "Analyze CASTEP/VASP outputs directly in your browser—from Berry-phase ferroelectric switching, Rashba/valley Berry curvature Ωz, optical anisotropy & defect formation energies to powder XRD and VCMA magnetic anisotropy.",
  announcementCtaLabel: "Open Post-Data Studios →",
  announcementCtaTarget: "post-data",
  headings: {
    ecoTitle: "",
    ecoSub: "",
    anaTitle: "",
    anaSub: "",
    schedTitle: "",
    structTitle: "",
    newsTitle: "",
    litTitle: ""
  },
  ecosystemCards: null,
  researcherBio: "",
  researcherPubLabel: "🏆 Featured Publication",
  researcherPubQuery: "",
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

function _dashClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function _dashIsStrictAdmin() {
  return typeof isStrictAdminSession === "function"
    ? isStrictAdminSession()
    : Boolean(window.STATE?.auth?.isAdmin && !window.STATE?.adminPreviewUserEmail);
}

// Clean up any legacy multi-theme overrides so the website is 100% pure Academic Amber
function _dashCleanLegacySiteTheme() {
  try {
    DASH_LEGACY_THEME_KEYS.forEach(k => localStorage.removeItem(k));
  } catch (_) {}
  const docEl = document.documentElement;
  if (!docEl) return;
  docEl.removeAttribute("data-site-theme");
  docEl.removeAttribute("data-site-corners");
  docEl.style.removeProperty("background-color");
  [
    "--bg-body", "--bg-card", "--bg-subtle", "--bg-muted",
    "--border-color", "--border-strong", "--bg-header", "--bg-nav",
    "--bg-dark-pill", "--nav-border-bottom", "--text-main", "--text-secondary",
    "--text-muted", "--primary", "--primary-hover", "--primary-deep",
    "--primary-bright", "--primary-soft", "--primary-tint", "--primary-border",
    "--primary-ring", "--link-color", "--link-hover", "--accent-teal",
    "--brand-grad", "--nav-active-bg", "--nav-active-shadow", "--nav-hover-bg",
    "--nav-drop-hover-bg", "--nav-drop-active-bg", "--nav-drop-active-fg",
    "--header-chip-bg", "--header-chip-border", "--header-chip-fg",
    "--dash-accent", "--dash-accent-dark", "--dash-accent-soft",
    "--dash-hero-bg", "--dash-glow", "--radius-md", "--radius-lg"
  ].forEach(prop => docEl.style.removeProperty(prop));
}

function _dashNormalizeQuickButtons(raw) {
  const src = Array.isArray(raw) ? raw : DASH_DEFAULT_QUICK_BUTTONS;
  const out = [];
  for (let i = 0; i < 3; i++) {
    const item = src[i];
    if (item && typeof item === "object") {
      out.push({
        label: String(item.label ?? "").trim(),
        target: String(item.target ?? "").trim()
      });
    } else if (!Array.isArray(raw)) {
      out.push({ ...DASH_DEFAULT_QUICK_BUTTONS[i] });
    } else {
      out.push({ label: "", target: "" });
    }
  }
  return out;
}

function _dashNormalizeEcosystemCards(raw) {
  if (!Array.isArray(raw) || !raw.length) return null;
  const validCats = new Set(["computation", "theory", "research"]);
  return raw.filter(c => c && typeof c === "object").map((c, idx) => ({
    id: String(c.id || `card_${idx + 1}`),
    cat: validCats.has(c.cat) ? c.cat : "computation",
    icon: String(c.icon || "🔬").trim() || "🔬",
    iconBg: String(c.iconBg || "#fef3c7"),
    badge: String(c.badge ?? "").trim(),
    title: String(c.title || "Research Module").trim(),
    desc: String(c.desc ?? "").trim(),
    action: String(c.action || "Open Module →").trim(),
    target: String(c.target || "castep").trim(),
    hidden: Boolean(c.hidden),
    custom: Boolean(c.custom),
    subpills: Array.isArray(c.subpills)
      ? c.subpills.filter(sp => sp && sp.label && sp.target).map(sp => ({
          label: String(sp.label).trim(),
          target: String(sp.target).trim()
        }))
      : []
  }));
}

function getDashboardUiConfig(profOverride = null) {
  const prof = profOverride || window.STATE?.profile || window.STATE?.masterData?.profile || {};
  const profSaved = (prof && prof.skills && typeof prof.skills._dashboard_ui === "object" && prof.skills._dashboard_ui)
    ? prof.skills._dashboard_ui
    : null;
  let lsSaved = null;
  try {
    const raw = localStorage.getItem(DASH_UI_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") lsSaved = parsed;
    }
  } catch (_) {}
  const fastBrand = _dashLoadFastBrandCache();

  const nowMs = Date.now();
  const isValidTs = (ts) => ts > 0 && ts <= nowMs + 300000;

  let saved = null;
  // CRITICAL: While Admin is actively editing inside Customize Dashboard modal,
  // workingDraft is ALWAYS the single source of truth — never let background cloud pulls revert it!
  if (DASH_STUDIO_STATE.workingDraft) {
    saved = DASH_STUDIO_STATE.workingDraft;
  } else if (profSaved && lsSaved) {
    const pTs = Number(profSaved._savedAtMs || 0);
    const lTs = Number(lsSaved._savedAtMs || 0);
    if (isValidTs(lTs) && lTs > pTs) {
      saved = lsSaved;
    } else {
      saved = profSaved;
    }
  } else {
    saved = profSaved || lsSaved;
  }

  // If fastBrand cache (from local save or fast site_brand.json) is strictly newer than saved, overlay its brand fields
  if (!DASH_STUDIO_STATE.workingDraft && fastBrand) {
    const curTs = Number((saved && saved._savedAtMs) || 0);
    const fbTs = Number(fastBrand._savedAtMs || 0);
    if (!saved || (isValidTs(fbTs) && fbTs > curTs)) {
      saved = {
        ...(saved || {}),
        siteTitle: fastBrand.siteTitle,
        siteSubtitle: fastBrand.siteSubtitle,
        siteLogoMode: fastBrand.siteLogoMode,
        siteLogoText: fastBrand.siteLogoText,
        siteLogoImage: fastBrand.siteLogoImage,
        siteLogoFit: fastBrand.siteLogoFit,
        _savedAtMs: fbTs
      };
    }
  }

  if (!DASH_STUDIO_STATE.workingDraft && profSaved && saved === profSaved) {
    try {
      const nextJson = JSON.stringify(profSaved);
      if (localStorage.getItem(DASH_UI_STORAGE_KEY) !== nextJson) {
        _dashSafeStorageSet(DASH_UI_STORAGE_KEY, nextJson);
      }
    } catch (_) {}
    _dashSaveFastBrandCache(profSaved);
  } else if (!DASH_STUDIO_STATE.workingDraft && saved) {
    _dashSaveFastBrandCache(saved);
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
  const headings = {
    ...DASH_DEFAULT_UI.headings,
    ...(merged.headings && typeof merged.headings === "object" ? merged.headings : {})
  };

  return {
    ...merged,
    feedLimit: Math.max(2, Math.min(10, parseInt(merged.feedLimit, 10) || 4)),
    showResearcherPub: merged.showResearcherPub !== false,
    heroQuickButtons: _dashNormalizeQuickButtons(saved && Array.isArray(saved.heroQuickButtons) ? saved.heroQuickButtons : null),
    headings,
    ecosystemCards: _dashNormalizeEcosystemCards(merged.ecosystemCards),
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

function _dashApplyCustomHeadings(cfg) {
  const h = cfg.headings || {};
  const setTxt = (id, customVal, fallback) => {
    const el = document.getElementById(id);
    if (!el) return;
    const val = String(customVal || "").trim();
    el.textContent = val || fallback;
  };
  setTxt("dash-eco-title", h.ecoTitle, DASH_DEFAULT_HEADINGS.ecoTitle);
  setTxt("dash-eco-sub", h.ecoSub, DASH_DEFAULT_HEADINGS.ecoSub);
  setTxt("dash-analytics-title", h.anaTitle, DASH_DEFAULT_HEADINGS.anaTitle);
  setTxt("dash-analytics-sub", h.anaSub, DASH_DEFAULT_HEADINGS.anaSub);
  setTxt("dash-sched-title", h.schedTitle, DASH_DEFAULT_HEADINGS.schedTitle);
  setTxt("dash-struct-title", h.structTitle, DASH_DEFAULT_HEADINGS.structTitle);
  setTxt("dash-news-title", h.newsTitle, DASH_DEFAULT_HEADINGS.newsTitle);
  setTxt("dash-lit-title", h.litTitle, DASH_DEFAULT_HEADINGS.litTitle);
}

function _dashRenderBrandLogoInto(el, cfg, opts = {}) {
  if (!el) return;
  const mode = cfg.siteLogoMode === "image" && String(cfg.siteLogoImage || "").trim() ? "image" : "text";
  const mono = String(cfg.siteLogoText || "").trim() || DASH_DEFAULT_UI.siteLogoText;
  const fit = cfg.siteLogoFit || "cover";
  const altText = String(cfg.siteTitle || "").trim() || DASH_DEFAULT_UI.siteTitle;

  el.classList.remove("is-brand-pending");

  if (mode === "image") {
    const src = String(cfg.siteLogoImage || "").trim();
    const existingImg = el.querySelector(":scope > img");
    // IDEMPOTENT ZERO-BLINK CHECK: if the exact same logo <img> is already painted
    // (including from the synchronous inline pre-paint boot script), NEVER destroy/recreate it!
    if (existingImg && existingImg.getAttribute("data-brand-src") === src && existingImg.dataset.brandFailed !== "1") {
      el.classList.remove("is-long-monogram");
      el.classList.add("has-logo-img");
      el.classList.toggle("fit-contain", fit === "contain");
      el.classList.toggle("fit-contain-white", fit === "contain-white");
      if (existingImg.alt !== altText) existingImg.alt = altText;
      return;
    }

    const applyImgNode = (fadeIn) => {
      const img = document.createElement("img");
      img.decoding = "sync";
      try { img.fetchPriority = "high"; } catch (_) {}
      img.alt = altText;
      img.setAttribute("data-brand-src", src);
      if (fadeIn) img.className = "brand-logo-fade-in";
      img.onerror = () => {
        img.dataset.brandFailed = "1";
        el.classList.remove("has-logo-img", "fit-contain", "fit-contain-white");
        if (Array.from(mono).length >= 3) el.classList.add("is-long-monogram");
        el.textContent = mono;
      };
      img.src = src;
      el.classList.remove("is-long-monogram");
      el.classList.add("has-logo-img");
      el.classList.toggle("fit-contain", fit === "contain");
      el.classList.toggle("fit-contain-white", fit === "contain-white");
      el.replaceChildren(img);
    };

    // Data URIs are already in memory -> swap synchronously in 1 frame with zero flash
    if (/^data:image\//i.test(src)) {
      applyImgNode(Boolean(opts.animate));
      return;
    }

    // Remote/relative URL -> preload offscreen so the badge never flashes blank or broken
    const reqToken = String(Date.now()) + "_" + Math.random().toString(36).slice(2, 7);
    el.dataset.brandReqToken = reqToken;
    const pre = new Image();
    pre.onload = () => {
      if (el.dataset.brandReqToken !== reqToken) return;
      applyImgNode(true);
    };
    pre.onerror = () => {
      if (el.dataset.brandReqToken !== reqToken) return;
      el.classList.remove("has-logo-img", "fit-contain", "fit-contain-white");
      if (Array.from(mono).length >= 3) el.classList.add("is-long-monogram");
      el.textContent = mono;
    };
    pre.src = src;
  } else {
    delete el.dataset.brandReqToken;
    el.classList.remove("has-logo-img", "fit-contain", "fit-contain-white");
    el.classList.toggle("is-long-monogram", Array.from(mono).length >= 3);
    if (el.children.length > 0 || el.textContent !== mono) {
      el.textContent = mono;
    }
  }
}

function _dashSyncFavicon(cfg) {
  try {
    if (cfg.siteLogoMode === "image" && String(cfg.siteLogoImage || "").trim()) {
      const nextHref = String(cfg.siteLogoImage).trim();
      let link = document.querySelector("link[rel='icon']");
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      if (link.getAttribute("data-brand-href") !== nextHref) {
        link.setAttribute("data-brand-href", nextHref);
        link.href = nextHref;
      }
    }
  } catch (_) {}
}

function applySiteBrandHeader(cfgOverride = null) {
  const cfg = cfgOverride || getDashboardUiConfig();
  const title = String(cfg.siteTitle || "").trim() || DASH_DEFAULT_UI.siteTitle;
  const sub = String(cfg.siteSubtitle ?? "").trim();
  const displaySub = cfg.siteSubtitle === undefined ? DASH_DEFAULT_UI.siteSubtitle : sub;

  const logoEl = document.getElementById("site-brand-logo");
  const titleEl = document.getElementById("site-brand-title");
  const subEl = document.getElementById("header-researcher-sub");
  if (logoEl) _dashRenderBrandLogoInto(logoEl, cfg);
  if (titleEl) titleEl.textContent = title;
  if (subEl) {
    subEl.textContent = displaySub;
    subEl.style.display = displaySub ? "" : "none";
  }

  // Mirror into CMS modal live preview strip if present
  const prevLogo = document.getElementById("dc-site-brand-preview-logo");
  const prevTitle = document.getElementById("dc-site-brand-preview-title");
  const prevSub = document.getElementById("dc-site-brand-preview-sub");
  if (prevLogo) _dashRenderBrandLogoInto(prevLogo, cfg);
  if (prevTitle) prevTitle.textContent = title;
  if (prevSub) {
    prevSub.textContent = displaySub;
    prevSub.style.display = displaySub ? "" : "none";
  }

  _dashSyncFavicon(cfg);
  if (typeof updatePageDocumentTitle === "function") {
    const activeTab = document.querySelector(".tab-pane.active")?.id?.replace(/^tab-/, "") || "dashboard";
    try { updatePageDocumentTitle(activeTab); } catch (_) {}
  }
}
window.applySiteBrandHeader = applySiteBrandHeader;

function handleSiteBrandClick(evt) {
  // Allow Ctrl/Cmd/Shift/Alt/middle-click to open Home in a new browser tab natively
  if (evt && (evt.metaKey || evt.ctrlKey || evt.shiftKey || evt.altKey || evt.button === 1)) {
    return true;
  }
  if (evt) evt.preventDefault();
  if (typeof closeAllNavDropdowns === "function") closeAllNavDropdowns();
  const navWrap = document.querySelector(".header-nav-wrapper");
  if (navWrap && navWrap.classList.contains("mobile-expanded")) {
    navWrap.classList.remove("mobile-expanded");
    const ico = document.getElementById("mobile-strip-toggle-icon");
    if (ico) ico.textContent = "☰";
  }
  if (typeof switchTabByName === "function") {
    switchTabByName("dashboard");
  }
  if (typeof syncUrlWithTab === "function") {
    try { syncUrlWithTab("dashboard"); } catch (_) {}
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
  return false;
}
window.handleSiteBrandClick = handleSiteBrandClick;

function _dashApplyLayoutAndOrder(cfg) {
  _dashCleanLegacySiteTheme();
  applySiteBrandHeader(cfg);
  const root = document.getElementById("tab-dashboard");
  if (!root) return;
  const pal = DASH_AMBER_PALETTE;
  root.setAttribute("data-dash-theme", "amber");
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

  // Fallback admin mini-bar when Hero is hidden so Admin always has 1-click access to Customize
  const miniBar = document.getElementById("dash-admin-mini-bar");
  if (miniBar) {
    miniBar.style.display = hiddenSet.has("hero") ? "flex" : "none";
  }

  // Feeds grid layout mode
  const feedsGrid = document.getElementById("dashboard-feeds-grid");
  if (feedsGrid) {
    feedsGrid.classList.remove("dash-feeds-wide-left", "dash-feeds-stacked");
    if (cfg.feedsLayout === "wide_left") feedsGrid.classList.add("dash-feeds-wide-left");
    else if (cfg.feedsLayout === "stacked") feedsGrid.classList.add("dash-feeds-stacked");
  }

  _dashApplyCustomHeadings(cfg);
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
  const actionsEl = document.getElementById("dash-hero-actions");
  const liveTxt = document.getElementById("dash-hero-live-text");
  const canvasLabelEl = document.getElementById("dash-hero-canvas-label");
  const canvasChipEl = document.getElementById("dash-hero-canvas-chip");

  if (eyebrowEl) eyebrowEl.textContent = cfg.heroEyebrow || DASH_DEFAULT_UI.heroEyebrow;
  if (titleEl) titleEl.textContent = cfg.heroTitle || DASH_DEFAULT_UI.heroTitle;
  if (descEl) descEl.textContent = cfg.heroDesc || DASH_DEFAULT_UI.heroDesc;
  if (canvasLabelEl) canvasLabelEl.textContent = cfg.heroCanvasLabel || DASH_DEFAULT_UI.heroCanvasLabel;
  if (canvasChipEl) canvasChipEl.textContent = cfg.heroCanvasChip || DASH_DEFAULT_UI.heroCanvasChip;

  const nLec = _dashGetDftLectureCount();
  const nStruct = (dash?.stats?.total_structures ?? window.STATE?.structures?.length) || 0;
  if (liveTxt) {
    const customLive = String(cfg.heroLiveText || "").trim();
    liveTxt.textContent = customLive || `CastAn • 7 Studios • ${nLec} Lectures • ${nStruct} CIFs`;
  }

  if (tagsEl) {
    tagsEl.innerHTML = (cfg.heroTags || []).map(tag =>
      `<span class="dash-hero-tag">${_dashEsc(tag)}</span>`
    ).join("");
  }

  // Render clean single-row Hero action buttons (Primary + up to 3 customizable Quick buttons)
  if (actionsEl) {
    const btnsHtml = [];
    const primaryLabel = String(cfg.heroCtaLabel || "").trim();
    const primaryTarget = String(cfg.heroCtaTab || "castep").trim() || "castep";
    if (primaryLabel) {
      btnsHtml.push(
        `<button type="button" id="dash-hero-cta-primary" class="dash-hero-btn dash-hero-btn-primary" onclick="dashStudioOpenTarget('${_dashEsc(primaryTarget)}')">${_dashEsc(primaryLabel)}</button>`
      );
    }
    const qBtns = Array.isArray(cfg.heroQuickButtons) ? cfg.heroQuickButtons : DASH_DEFAULT_QUICK_BUTTONS;
    qBtns.forEach((b, i) => {
      const lbl = String(b?.label || "").trim();
      const tgt = String(b?.target || "").trim();
      if (!lbl) return;
      btnsHtml.push(
        `<button type="button" id="dash-hero-qbtn-${i + 1}" class="dash-hero-btn dash-hero-btn-ghost" onclick="dashStudioOpenTarget('${_dashEsc(tgt || "dashboard")}')">${_dashEsc(lbl)}</button>`
      );
    });
    actionsEl.innerHTML = btnsHtml.join("");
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
  const pal = DASH_AMBER_PALETTE;
  const w = 380, h = 162;
  const rect = canvas.getBoundingClientRect();
  const cssW = rect.width > 80 ? rect.width : w;
  const cssH = rect.height > 40 ? rect.height : (cssW * (h / w));
  const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
  const bw = Math.round(cssW * dpr), bh = Math.round(cssH * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.scale(bw / w, bh / h);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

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
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 0.9;
  ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(bx0, byMid); ctx.lineTo(bx0 + bwPlot, byMid); ctx.stroke();
  ctx.setLineDash([]);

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
    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(() => {
        const cur = getDashboardUiConfig();
        _dashDrawHeroFrame(canvas, cur, DASH_STUDIO_STATE.heroPhase);
      });
      ro.observe(canvas);
    }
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
  dashStudioOpenTarget(cfg.heroCtaTab || "castep");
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
// 3. Upgraded Interactive KPI Strip (4 or 6 Uniform Single-Line Cards)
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
          label: "Publications",
          val: pubs.length,
          color: "#2563eb",
          bg: "#eff6ff",
          icon: "📚",
          pct: Math.min(100, pubs.length * 4),
          sub: `<strong>${pubs.filter(p => Number(p.year) >= 2024).length}</strong> Recent (24–26)`,
          go: "CV →",
          tab: "cv"
        }
      : {
          label: "Literature",
          val: totalPapers,
          color: "#2563eb",
          bg: "#eff6ff",
          icon: "📚",
          pct: totalPapers > 0 ? Math.min(100, Math.round((papersRead / totalPapers) * 100)) : 0,
          sub: `<strong>${papersRead}</strong> Read Refs`,
          go: "Open →",
          tab: "literature"
        },
    {
      label: "Crystal CIFs",
      val: totalStructs,
      color: "#0f766e",
      bg: "#f0fdfa",
      icon: "💎",
      pct: Math.min(100, totalStructs * 4),
      sub: `<strong>${totalStructs}</strong> DFT Modeled`,
      go: "Explore →",
      tab: "structures"
    },
    {
      label: "Lab Schedule",
      val: upcomingTasks,
      color: "#d97706",
      bg: "#fffbeb",
      icon: "📅",
      pct: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
      sub: `<strong>${completedTasks}</strong> Completed`,
      go: "Calendar →",
      tab: "calendar"
    },
    {
      label: "Citations",
      val: totalCites,
      color: "#7c3aed",
      bg: "#f5f3ff",
      icon: "📈",
      pct: Math.min(100, Math.max(15, hIdx * 12)),
      sub: `h=${hIdx} · <strong>${pubs.length}</strong> Pubs`,
      go: "CV →",
      tab: "cv"
    }
  ];

  if (String(cfg.kpiMode) === "6") {
    cards.push(
      {
        label: "DFT Modules",
        val: nLec,
        color: "#b45309",
        bg: "#fef3c7",
        icon: "🎓",
        pct: 100,
        sub: `<strong>${nLec * 10}</strong> Quiz Qs`,
        go: "Learn →",
        tab: "dft-theory"
      },
      {
        label: "Lab News",
        val: visibleNews.length,
        color: "#be123c",
        bg: "#fff1f2",
        icon: "📰",
        pct: Math.min(100, visibleNews.length * 14),
        sub: `Lab Highlights`,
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
        <span class="dash-kpi-sub-txt">${c.sub}</span>
        <span class="dash-kpi-go">${c.go}</span>
      </div>
    </div>
  `).join("");
}

// ============================================================================
// 4. Complete Website Ecosystem & Interactive Studios Hub (Customizable CMS)
// ============================================================================

function _dashExpandEcoTokens(text, stats) {
  return String(text || "")
    .replace(/\{structures\}/g, String(stats.nStruct))
    .replace(/\{lectures\}/g, String(stats.nLec))
    .replace(/\{pubs\}/g, String(stats.nPubs))
    .replace(/\{papers\}/g, String(stats.nPapers))
    .replace(/\{news\}/g, String(stats.nNews))
    .replace(/\{pubs_or_refs\}/g, stats.nPapers > 0 ? `${stats.nPapers} Refs` : `${stats.nPubs} Pubs`);
}

function _dashGetEffectiveEcosystemCards(cfg) {
  if (Array.isArray(cfg?.ecosystemCards) && cfg.ecosystemCards.length) {
    return cfg.ecosystemCards;
  }
  return _dashClone(DASH_DEFAULT_ECOSYSTEM_CARDS);
}

function _dashRenderEcosystem(cfg, dash) {
  const grid = document.getElementById("dashboard-ecosystem-grid");
  if (!grid) return;
  const stats = {
    nStruct: (dash?.stats?.total_structures ?? window.STATE?.structures?.length) || 0,
    nPapers: (dash?.stats?.total_papers ?? window.STATE?.papers?.length) || 0,
    nPubs: _dashCollectVisiblePublications(dash?.profile || window.STATE?.profile || {}).length,
    nNews: _dashCollectVisibleNews().length,
    nLec: _dashGetDftLectureCount()
  };
  const cat = DASH_STUDIO_STATE.ecoCategory || "all";

  document.querySelectorAll("#dash-eco-filter-bar .dash-eco-filter-btn").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-eco-cat") === cat);
  });

  const modules = _dashGetEffectiveEcosystemCards(cfg).filter(m => !m.hidden);
  const visible = cat === "all" ? modules : modules.filter(m => m.cat === cat);

  if (!visible.length) {
    grid.innerHTML = `<div style="grid-column:1 / -1; text-align:center; color:var(--text-muted); font-size:13px; padding:18px;">No module cards in this category.</div>`;
    return;
  }

  grid.innerHTML = visible.map(m => {
    const badgeTxt = _dashExpandEcoTokens(m.badge || "", stats);
    const subpills = Array.isArray(m.subpills) ? m.subpills : [];
    return `
      <div class="dash-eco-card">
        <div>
          <div class="dash-eco-top">
            <span class="dash-eco-icon-badge" style="background:${_dashEsc(m.iconBg || "#fef3c7")};">${_dashEsc(m.icon || "🔬")}</span>
            ${badgeTxt ? `<span class="dash-eco-stat-pill">${_dashEsc(badgeTxt)}</span>` : ""}
          </div>
          <div class="dash-eco-title">${_dashEsc(_dashExpandEcoTokens(m.title, stats))}</div>
          <div class="dash-eco-desc">${_dashEsc(_dashExpandEcoTokens(m.desc, stats))}</div>
          ${cfg.showEcoSubpills && subpills.length ? `
            <div class="dash-eco-subpills">
              ${subpills.map(sp => `
                <button type="button" class="dash-eco-subpill" onclick="dashStudioOpenTarget('${_dashEsc(sp.target)}')">${_dashEsc(_dashExpandEcoTokens(sp.label, stats))}</button>
              `).join("")}
            </div>
          ` : ""}
        </div>
        <div class="dash-eco-footer">
          <button type="button" class="dash-eco-launch-btn" onclick="dashStudioOpenTarget('${_dashEsc(m.target)}')">${_dashEsc(m.action || "Open →")}</button>
        </div>
      </div>
    `;
  }).join("");
}

function dashStudioFilterEcosystem(cat) {
  DASH_STUDIO_STATE.ecoCategory = cat || "all";
  _dashRenderEcosystem(getDashboardUiConfig(), DASH_STUDIO_STATE.lastDashData || {});
}
window.dashStudioFilterEcosystem = dashStudioFilterEcosystem;

// ============================================================================
// 5. Live Scientific Analytics Dual-Panel Charts (Razor-Sharp HTML + Vector SVG)
// ============================================================================

function _dashDrawStructuresChart() {
  const host = document.getElementById("dash-chart-structures");
  const badge = document.getElementById("dash-chart-struct-badge");
  if (!host) return;
  const pal = DASH_AMBER_PALETTE;
  const structs = Array.isArray(window.STATE?.structures) ? window.STATE.structures : [];
  if (badge) badge.textContent = `${structs.length} structure${structs.length === 1 ? "" : "s"}`;

  if (!structs.length) {
    host.innerHTML = `<div style="text-align:center; color:var(--text-muted); font-size:12.8px; padding:26px 12px;">Upload <code>*.cif</code> or CASTEP structures to view bandgap &amp; crystal symmetry analytics.</div>`;
    return;
  }

  const sysCounts = {};
  structs.forEach(st => {
    const k = String(st.crystal_system || "Other").trim() || "Other";
    sysCounts[k] = (sysCounts[k] || 0) + 1;
  });
  const topSys = Object.entries(sysCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maxSys = Math.max(1, ...topSys.map(x => x[1]));
  const barColors = [pal.chartPrimary, pal.chartSecondary, pal.chartTertiary, pal.chartViolet, "#64748b"];

  const sysHtml = topSys.map(([sysName, cnt], i) => {
    const share = Math.round((cnt / structs.length) * 100);
    const barPct = Math.max(5, Math.round((cnt / maxSys) * 100));
    const col = barColors[i % barColors.length];
    return `
      <div class="dash-sys-row">
        <div class="dash-sys-row-top">
          <span class="dash-sys-name" title="${_dashEsc(sysName)}">${_dashEsc(sysName)}</span>
          <span class="dash-sys-val">${cnt} (${share}%)</span>
        </div>
        <div class="dash-sys-track">
          <div class="dash-sys-fill" style="width:${barPct}%; background:${col};"></div>
        </div>
      </div>
    `;
  }).join("");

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

  const r = 38;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  const segGap = regimes.length > 1 ? 1.8 : 0;
  const donutSegs = regimes.map(rg => {
    const len = (rg.val / structs.length) * circ;
    const dashLen = Math.max(0.5, len - segGap);
    const seg = `<circle cx="56" cy="56" r="${r}" fill="none" stroke="${rg.col}" stroke-width="18" stroke-dasharray="${dashLen.toFixed(2)} ${(circ - dashLen).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 56 56)" />`;
    offset += len;
    return seg;
  }).join("");

  const legendHtml = regimes.map(rg => `
    <div class="dash-legend-item">
      <span class="dash-legend-dot" style="background:${rg.col};"></span>
      <span class="dash-legend-num">${rg.val}</span>
      <span class="dash-legend-lbl">${_dashEsc(rg.label)}</span>
    </div>
  `).join("");

  const codeCounts = {};
  structs.forEach(st => {
    const c = String(st.dft_code || "DFT").trim();
    codeCounts[c] = (codeCounts[c] || 0) + 1;
  });
  const codePills = Object.entries(codeCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k, v]) => `<span class="dash-code-pill">${_dashEsc(k)}: ${v}</span>`)
    .join("");

  host.innerHTML = `
    <div class="dash-vec-split">
      <div class="dash-vec-col">
        <div class="dash-vec-kicker">Crystal Systems</div>
        <div class="dash-sys-list">${sysHtml}</div>
      </div>
      <div class="dash-vec-col dash-vec-col-sep">
        <div class="dash-vec-kicker">Bandgap (E<sub>g</sub>) Regimes</div>
        <div class="dash-donut-row">
          <div class="dash-donut-wrap">
            <svg class="dash-donut-svg" viewBox="0 0 112 112" aria-label="Bandgap regime distribution">
              <circle cx="56" cy="56" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="18" />
              ${donutSegs}
            </svg>
            <div class="dash-donut-center">
              <span class="dash-donut-total">${structs.length}</span>
              <span class="dash-donut-unit">CIFs</span>
            </div>
          </div>
          <div class="dash-donut-legend">${legendHtml}</div>
        </div>
        <div class="dash-codes-strip">
          <span style="font-weight:700; color:var(--text-muted);">DFT Codes:</span>
          ${codePills}
        </div>
      </div>
    </div>
  `;
}

function _dashDrawPublicationsChart(dash, prof) {
  const host = document.getElementById("dash-chart-publications");
  const badge = document.getElementById("dash-chart-pub-badge");
  if (!host) return;
  const pal = DASH_AMBER_PALETTE;
  const pubs = _dashCollectVisiblePublications(prof);
  if (badge) badge.textContent = `${pubs.length} publication${pubs.length === 1 ? "" : "s"}`;

  const byYear = {};
  pubs.forEach(p => {
    const yr = parseInt(p.year, 10);
    if (yr >= 2015 && yr <= 2035) byYear[yr] = (byYear[yr] || 0) + 1;
  });
  const years = Object.keys(byYear).map(Number).sort((a, b) => a - b).slice(-6);

  let barsBlock = `<div style="display:flex; align-items:center; justify-content:center; height:152px; color:var(--text-muted); font-size:12.5px; text-align:center;">Sync ORCID / Scholar in Academic CV to populate publication chart</div>`;
  if (years.length) {
    const maxC = Math.max(1, ...years.map(y => byYear[y]));
    const colsHtml = years.map(yr => {
      const cnt = byYear[yr];
      const hPct = Math.max(8, Math.round((cnt / maxC) * 100));
      return `
        <div class="dash-pub-col" title="${yr}: ${cnt} publication${cnt === 1 ? "" : "s"}">
          <span class="dash-pub-count">${cnt}</span>
          <div class="dash-pub-bar" style="height:${hPct}%; background:linear-gradient(180deg, ${pal.chartPrimary} 0%, ${pal.accentDark} 100%);"></div>
        </div>
      `;
    }).join("");
    const yearsHtml = years.map(yr => `<span class="dash-pub-yr">${yr}</span>`).join("");
    barsBlock = `
      <div class="dash-pub-chart-area">${colsHtml}</div>
      <div class="dash-pub-years">${yearsHtml}</div>
    `;
  }

  const cites = Number(dash?.stats?.total_citations ?? prof?.total_citations ?? 0);
  const hIdx = Number(dash?.stats?.h_index ?? prof?.h_index ?? 0);
  const i10 = Number(prof?.i10_index ?? 0);
  const done = Number(dash?.stats?.completed_tasks ?? 0);
  const up = Number(dash?.stats?.upcoming_tasks ?? 0);
  const pctDone = (done + up) > 0 ? Math.round((done / (done + up)) * 100) : 0;

  const rr = 34;
  const rCirc = 2 * Math.PI * rr;
  const rDash = (pctDone / 100) * rCirc;

  const pillsHtml = [
    { k: "Citations", v: cites.toLocaleString(), col: pal.chartViolet },
    { k: "h-index", v: String(hIdx), col: pal.chartPrimary },
    { k: "i10-index", v: String(i10), col: pal.chartSecondary }
  ].map(p => `
    <div class="dash-impact-row">
      <span class="dash-impact-k">${p.k}</span>
      <span class="dash-impact-v" style="color:${p.col};">${p.v}</span>
    </div>
  `).join("");

  host.innerHTML = `
    <div class="dash-vec-split dash-vec-split-pub">
      <div class="dash-vec-col">
        <div class="dash-vec-kicker">Publications per Year</div>
        ${barsBlock}
      </div>
      <div class="dash-vec-col dash-vec-col-sep">
        <div class="dash-vec-kicker">Impact &amp; Progress</div>
        <div class="dash-ring-box">
          <div class="dash-ring-wrap">
            <svg class="dash-ring-svg" viewBox="0 0 88 88" aria-label="Simulation tasks completion">
              <circle cx="44" cy="44" r="${rr}" fill="none" stroke="var(--bg-subtle)" stroke-width="8" />
              <circle cx="44" cy="44" r="${rr}" fill="none" stroke="${pal.chartSecondary}" stroke-width="8"
                stroke-linecap="round"
                stroke-dasharray="${rDash.toFixed(2)} ${(rCirc - rDash).toFixed(2)}"
                transform="rotate(-90 44 44)" />
            </svg>
            <div class="dash-ring-center">
              <span class="dash-ring-pct">${pctDone}%</span>
              <span class="dash-ring-lbl">Tasks Done</span>
            </div>
          </div>
          <div class="dash-impact-pills">${pillsHtml}</div>
        </div>
      </div>
    </div>
  `;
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
            <div style="min-width:0; flex:1 1 200px;">
              <div class="item-title" style="font-size:14px;">${_dashEsc(item.title)}</div>
              <div class="item-meta" style="margin-bottom:4px;">
                📍 ${_dashEsc(item.instrument_or_location || "Lab/Cluster")} &nbsp;|&nbsp; 🕒 ${_dashEsc(item.start_date)} (${item.all_day ? "All day" : `${_dashEsc(item.start_time || "09:00")}–${_dashEsc(item.end_time || "10:00")}`})
              </div>
            </div>
            <div style="display:flex; gap:6px; align-items:center; flex-shrink:0;">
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
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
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
    const customBio = String(cfg.researcherBio || "").trim();
    const rawBio = customBio || String(prof?.bio || "Computational and Solid-State Materials Science researcher specializing in first-principles DFT simulations of 2D quantum materials, ferroelectrics, and spin-orbit phenomena.").trim();
    const shortBio = !customBio && rawBio.length > 260 ? rawBio.slice(0, 257).trim() + "…" : rawBio;

    const pubs = _dashCollectVisiblePublications(prof);
    const pubQuery = String(cfg.researcherPubQuery || "").trim().toLowerCase();
    let featuredPub = null;
    if (cfg.showResearcherPub !== false && pubs.length) {
      if (pubQuery) {
        featuredPub = pubs.find(p =>
          `${p.title || ""} ${p.journal || ""} ${p.year || ""} ${p.doi || ""}`.toLowerCase().includes(pubQuery)
        ) || pubs[0];
      } else {
        featuredPub = pubs.find(p => /nature/i.test(String(p.journal || ""))) || pubs[0];
      }
    }
    const pubLabel = String(cfg.researcherPubLabel || "").trim() || "🏆 Featured Publication";

    resCard.innerHTML = `
      <div class="dash-researcher-inner ${featuredPub ? "" : "dash-researcher-no-pub"}">
        <img src="profile_photo.jpg" alt="${_dashEsc(fullName)}" class="dash-res-photo"
          onerror="if(this.src.indexOf('/static/')===-1){this.src='/static/profile_photo.jpg';}else{this.style.display='none';}" />
        <div style="min-width:0;">
          <div class="dash-res-name">${_dashEsc(fullName)}</div>
          <div class="dash-res-role">${_dashEsc(role)}</div>
          <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">🏛️ ${_dashEsc(affil)}${advisor}</div>
          <div class="dash-res-bio">${_dashEsc(shortBio)}</div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:10px;">
            <button type="button" class="btn btn-primary btn-sm" onclick="switchTabByName('cv')">📜 Academic CV →</button>
            ${prof?.orcid_id ? `<a class="btn btn-outline btn-sm" href="https://orcid.org/${encodeURIComponent(prof.orcid_id)}" target="_blank" rel="noopener">🟢 ORCID ↗</a>` : ""}
            ${prof?.scholar_id ? `<a class="btn btn-outline btn-sm" href="https://scholar.google.com/citations?user=${encodeURIComponent(prof.scholar_id)}" target="_blank" rel="noopener">🎓 Scholar ↗</a>` : ""}
            <button type="button" class="btn btn-outline btn-sm strict-admin-only" onclick="openDashboardCustomizeModal()">⚙️ Customize</button>
          </div>
        </div>
        ${featuredPub ? `
          <div class="dash-res-pub-box">
            <div style="font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.06em; color:var(--dash-accent); margin-bottom:5px;">
              ${_dashEsc(pubLabel)} (${_dashEsc(String(featuredPub.year || ""))})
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
  const prof = (window.STATE && window.STATE.profile && Object.keys(window.STATE.profile).length)
    ? window.STATE.profile
    : (safeDash.profile || {});
  DASH_STUDIO_STATE.lastDashData = { ...safeDash, profile: prof };
  const cfg = getDashboardUiConfig(prof);

  _dashApplyLayoutAndOrder(cfg);
  _dashRenderHero(cfg, safeDash, prof);
  _dashRenderAnnouncement(cfg);
  _dashRenderKpis(cfg, safeDash, prof);
  _dashRenderEcosystem(cfg, safeDash);
  _dashDrawStructuresChart();
  _dashDrawPublicationsChart(safeDash, prof);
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
    _dashDrawStructuresChart();
    _dashDrawPublicationsChart(DASH_STUDIO_STATE.lastDashData || {}, window.STATE?.profile || {});
  } else {
    _dashStopHeroAnimation();
  }
}
window.dashStudioOnTabChanged = dashStudioOnTabChanged;

// ============================================================================
// Admin Comprehensive 4-Tab Dashboard Content & Layout Studio Modal
// ============================================================================

function dashSetPeekMode(on) {
  const modal = document.getElementById("dash-customize-modal");
  if (!modal) return;
  modal.style.opacity = on ? "0.10" : "";
  modal.style.transition = "opacity 0.16s ease";
}
window.dashSetPeekMode = dashSetPeekMode;

function dashSwitchCustomizeTab(tabKey) {
  const validTabs = ["layout", "sections", "content", "modules"];
  DASH_STUDIO_STATE.activeCustTab = validTabs.includes(tabKey) ? tabKey : "layout";
  document.querySelectorAll("#dash-customize-modal .dash-cust-tab").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-dc-tab") === DASH_STUDIO_STATE.activeCustTab);
  });
  validTabs.forEach(k => {
    const pane = document.getElementById(`dc-pane-${k}`);
    if (pane) pane.style.display = k === DASH_STUDIO_STATE.activeCustTab ? "block" : "none";
  });
}
window.dashSwitchCustomizeTab = dashSwitchCustomizeTab;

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

// ---------- Ecosystem Module Cards CMS Editor ----------

function _dashEnsureDraftEcoCards() {
  const draft = DASH_STUDIO_STATE.workingDraft;
  if (!draft) return [];
  if (!Array.isArray(draft.ecosystemCards) || !draft.ecosystemCards.length) {
    draft.ecosystemCards = _dashClone(DASH_DEFAULT_ECOSYSTEM_CARDS);
  }
  return draft.ecosystemCards;
}

function _dashRenderEcoCardsEditor() {
  const host = document.getElementById("dc-eco-cards-editor");
  const draft = DASH_STUDIO_STATE.workingDraft;
  if (!host || !draft) return;
  const cards = _dashGetEffectiveEcosystemCards(draft);

  host.innerHTML = cards.map((card, idx) => `
    <div class="dash-cms-eco-item ${card.hidden ? "is-hidden" : ""}" data-eco-idx="${idx}">
      <div class="dash-cms-eco-row">
        <input type="text" class="form-input dash-cms-ico-inp" value="${_dashEsc(card.icon || "🔬")}"
          title="Emoji Icon" oninput="dashUpdateEcoCardField(${idx}, 'icon', this.value)" />
        <input type="text" class="form-input" style="flex:1; min-width:140px; font-weight:700;"
          value="${_dashEsc(card.title || "")}" placeholder="Module Title"
          oninput="dashUpdateEcoCardField(${idx}, 'title', this.value)" />
        <select class="form-input" style="width:142px; flex-shrink:0;"
          onchange="dashUpdateEcoCardField(${idx}, 'cat', this.value)">
          <option value="computation" ${card.cat === "computation" ? "selected" : ""}>🔬 Computation</option>
          <option value="theory" ${card.cat === "theory" ? "selected" : ""}>🎓 Theory</option>
          <option value="research" ${card.cat === "research" ? "selected" : ""}>📚 Research</option>
        </select>
        <div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
          <button type="button" class="btn btn-outline btn-sm" style="padding:2px 6px;"
            ${idx === 0 ? "disabled" : ""} onclick="dashMoveEcoCard(${idx}, -1)" title="Move Up">↑</button>
          <button type="button" class="btn btn-outline btn-sm" style="padding:2px 6px;"
            ${idx === cards.length - 1 ? "disabled" : ""} onclick="dashMoveEcoCard(${idx}, 1)" title="Move Down">↓</button>
          <label class="dash-cust-chk" style="margin:0 2px;">
            <input type="checkbox" ${!card.hidden ? "checked" : ""}
              onchange="dashUpdateEcoCardField(${idx}, 'hidden', !this.checked)" />
            <span style="font-size:11px;">Show</span>
          </label>
          ${cards.length > 1 ? `<button type="button" class="btn btn-outline btn-sm" style="padding:2px 6px; color:#b91c1c;"
            onclick="dashDeleteEcoCard(${idx})" title="Remove Card">✕</button>` : ""}
        </div>
      </div>
      <div class="dash-cms-eco-row">
        <input type="text" class="form-input" style="flex:0.85; min-width:110px;"
          value="${_dashEsc(card.badge || "")}" placeholder="Badge (e.g. {structures} CIFs)"
          oninput="dashUpdateEcoCardField(${idx}, 'badge', this.value)" />
        <input type="text" class="form-input" style="flex:1; min-width:120px;"
          value="${_dashEsc(card.action || "")}" placeholder="Button label (e.g. Open →)"
          oninput="dashUpdateEcoCardField(${idx}, 'action', this.value)" />
        <input type="text" class="form-input" style="flex:1; min-width:120px;"
          value="${_dashEsc(card.target || "")}" placeholder="Tab ID or https://..."
          oninput="dashUpdateEcoCardField(${idx}, 'target', this.value)" />
      </div>
      <textarea class="form-input" rows="2" placeholder="Concise module description..."
        oninput="dashUpdateEcoCardField(${idx}, 'desc', this.value)">${_dashEsc(card.desc || "")}</textarea>
    </div>
  `).join("");
}

function dashUpdateEcoCardField(idx, field, value) {
  const cards = _dashEnsureDraftEcoCards();
  if (!cards[idx]) return;
  cards[idx][field] = value;
  if (field === "hidden") _dashRenderEcoCardsEditor();
  dashPreviewCustomizeDraft();
}
window.dashUpdateEcoCardField = dashUpdateEcoCardField;

function dashMoveEcoCard(idx, delta) {
  const cards = _dashEnsureDraftEcoCards();
  const next = idx + delta;
  if (idx < 0 || next < 0 || next >= cards.length) return;
  const [moved] = cards.splice(idx, 1);
  cards.splice(next, 0, moved);
  _dashRenderEcoCardsEditor();
  dashPreviewCustomizeDraft();
}
window.dashMoveEcoCard = dashMoveEcoCard;

function dashDeleteEcoCard(idx) {
  const cards = _dashEnsureDraftEcoCards();
  if (cards.length <= 1 || !cards[idx]) return;
  cards.splice(idx, 1);
  _dashRenderEcoCardsEditor();
  dashPreviewCustomizeDraft();
}
window.dashDeleteEcoCard = dashDeleteEcoCard;

function dashAddCustomEcoCard() {
  const cards = _dashEnsureDraftEcoCards();
  cards.push({
    id: `custom_${Date.now()}`,
    cat: "research",
    icon: "🧪",
    iconBg: "#fef3c7",
    badge: "Custom Link",
    title: "New Research Resource",
    desc: "Describe a custom laboratory workflow, external repository, dataset, or tool link.",
    action: "Open Resource →",
    target: "literature",
    hidden: false,
    custom: true,
    subpills: []
  });
  _dashRenderEcoCardsEditor();
  dashPreviewCustomizeDraft();
}
window.dashAddCustomEcoCard = dashAddCustomEcoCard;

function dashResetEcosystemCards() {
  if (!DASH_STUDIO_STATE.workingDraft) return;
  DASH_STUDIO_STATE.workingDraft.ecosystemCards = null;
  _dashRenderEcoCardsEditor();
  dashPreviewCustomizeDraft();
  if (typeof showToast === "function") showToast("Restored the 6 default Ecosystem module cards.", "info");
}
window.dashResetEcosystemCards = dashResetEcosystemCards;

// ---------- Website Logo Mode & Image Upload Helpers ----------

function dashToggleSiteLogoModeUI() {
  const mode = document.getElementById("dc-site-logo-mode")?.value || "text";
  const isImg = mode === "image";
  const txtGrp = document.getElementById("dc-site-logo-text-group");
  const fitGrp = document.getElementById("dc-site-logo-fit-group");
  const imgCtl = document.getElementById("dc-site-logo-image-controls");
  if (txtGrp) txtGrp.style.display = isImg ? "none" : "";
  if (fitGrp) fitGrp.style.display = isImg ? "" : "none";
  if (imgCtl) imgCtl.style.display = isImg ? "block" : "none";
}
window.dashToggleSiteLogoModeUI = dashToggleSiteLogoModeUI;

function _dashSetLogoStatusPill(msg, state = "") {
  const pill = document.getElementById("dc-site-logo-status");
  if (!pill) return;
  if (!msg) {
    pill.style.display = "none";
    pill.textContent = "";
    pill.className = "dash-logo-status-pill";
    return;
  }
  pill.style.display = "inline-flex";
  pill.className = "dash-logo-status-pill" + (state === "ready" ? " is-ready" : state === "error" ? " is-error" : "");
  pill.textContent = msg;
}

function _dashApplyUploadedLogoDataUrl(dataUrl, labelInfo) {
  const urlInp = document.getElementById("dc-site-logo-url");
  if (urlInp) urlInp.value = dataUrl;
  const modeSel = document.getElementById("dc-site-logo-mode");
  if (modeSel) modeSel.value = "image";
  if (DASH_STUDIO_STATE.workingDraft) {
    DASH_STUDIO_STATE.workingDraft.siteLogoMode = "image";
    DASH_STUDIO_STATE.workingDraft.siteLogoImage = dataUrl;
  }
  dashToggleSiteLogoModeUI();
  dashPreviewCustomizeDraft();
  const kb = (dataUrl.length / 1024).toFixed(1);
  _dashSetLogoStatusPill(`✅ New logo loaded (${labelInfo}, ${kb} KB) — click "💾 Save & Sync Dashboard" below to publish!`, "ready");
  if (typeof showToast === "function") {
    showToast(`✅ Logo ready (${labelInfo}, ${kb} KB)! Click "Save & Sync Dashboard" to publish.`, "success");
  }
}

function dashHandleSiteLogoFile(inputEl) {
  const file = inputEl?.files?.[0];
  if (!file) return;
  const looksLikeImage = /^image\//i.test(file.type || "")
    || /\.(png|jpe?g|webp|svg|gif|ico|bmp|avif)$/i.test(file.name || "");
  if (!looksLikeImage) {
    _dashSetLogoStatusPill("⚠️ Unsupported file type. Please choose a PNG, JPG, SVG, WebP, or ICO image.", "error");
    if (typeof showToast === "function") showToast("Please select a valid image file (PNG, JPG, SVG, WebP, ICO).", "warn");
    inputEl.value = "";
    return;
  }
  _dashSetLogoStatusPill(`⏳ Processing "${file.name}"...`, "");
  const reader = new FileReader();
  reader.onerror = () => {
    _dashSetLogoStatusPill("⚠️ Could not read the selected image file. Please try another file.", "error");
    if (typeof showToast === "function") showToast("Could not read logo image file.", "error");
  };
  reader.onload = () => {
    const rawDataUrl = String(reader.result || "");
    if (!rawDataUrl) return;
    // Keep small vector SVG logos crisp natively
    if (/^data:image\/svg\+xml/i.test(rawDataUrl) && rawDataUrl.length < 48000) {
      _dashApplyUploadedLogoDataUrl(rawDataUrl, "Vector SVG");
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width || 160;
        const natH = img.naturalHeight || img.height || 160;
        const maxDim = 160;
        const scale = Math.min(1, maxDim / Math.max(natW, natH));
        const cw = Math.max(1, Math.round(natW * scale));
        const ch = Math.max(1, Math.round(natH * scale));
        const c = document.createElement("canvas");
        c.width = cw;
        c.height = ch;
        const ctx = c.getContext("2d");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, cw, ch);
        let optimized = c.toDataURL("image/png");
        let fmtLabel = `${cw}×${ch} PNG`;
        // If PNG is bulky (>20 KB), try lossless-looking high-quality WebP (preserves alpha!) for ultra-fast load
        if (optimized.length > 20000) {
          try {
            const webp = c.toDataURL("image/webp", 0.90);
            if (webp && /^data:image\/webp/i.test(webp) && webp.length < optimized.length * 0.88) {
              optimized = webp;
              fmtLabel = `${cw}×${ch} WebP`;
            }
          } catch (_) {}
        }
        _dashApplyUploadedLogoDataUrl(optimized, fmtLabel);
      } catch (e) {
        console.warn("[DashboardStudio] logo optimize fallback:", e);
        if (rawDataUrl.length <= 80000) {
          _dashApplyUploadedLogoDataUrl(rawDataUrl, "Original Image");
        } else {
          _dashSetLogoStatusPill("⚠️ Image optimization failed. Please try a smaller PNG/JPG logo.", "error");
          if (typeof showToast === "function") showToast("Failed to optimize logo image.", "error");
        }
      }
    };
    img.onerror = () => {
      if (rawDataUrl.length <= 64000) {
        _dashApplyUploadedLogoDataUrl(rawDataUrl, "Direct Image");
      } else {
        _dashSetLogoStatusPill("⚠️ Browser could not decode this image. Please try PNG, JPG, WebP, or SVG.", "error");
        if (typeof showToast === "function") showToast("Browser could not decode this logo image format.", "error");
      }
    };
    img.src = rawDataUrl;
  };
  reader.readAsDataURL(file);
  inputEl.value = "";
}
window.dashHandleSiteLogoFile = dashHandleSiteLogoFile;

function dashClearSiteLogoImage() {
  const urlInp = document.getElementById("dc-site-logo-url");
  if (urlInp) urlInp.value = "";
  const modeSel = document.getElementById("dc-site-logo-mode");
  if (modeSel) modeSel.value = "text";
  if (DASH_STUDIO_STATE.workingDraft) {
    DASH_STUDIO_STATE.workingDraft.siteLogoMode = "text";
    DASH_STUDIO_STATE.workingDraft.siteLogoImage = "";
  }
  _dashSetLogoStatusPill("");
  dashToggleSiteLogoModeUI();
  dashPreviewCustomizeDraft();
}
window.dashClearSiteLogoImage = dashClearSiteLogoImage;

async function syncSiteBrandJsonToCloud(brandPayload) {
  const token = (typeof localStorage !== "undefined" && localStorage.getItem("matsci_github_token"))
    || (typeof getBuiltInCloudToken === "function" ? getBuiltInCloudToken() : "");
  if (!token) return false;
  const repo = "tienlamvu/lamreseach";
  const payload = _dashExtractBrandPayload(brandPayload);
  const jsonStr = JSON.stringify(payload, null, 2);
  const b64 = typeof encodeUtf8Base64 === "function"
    ? encodeUtf8Base64(jsonStr)
    : btoa(unescape(encodeURIComponent(jsonStr)));

  const putOne = async (path) => {
    const fetchSha = async () => {
      try {
        const gr = await fetch(`https://api.github.com/repos/${repo}/contents/${path}?ref=main&_t=${Date.now()}`, {
          headers: { "Authorization": `token ${token}`, "Accept": "application/vnd.github.v3+json" },
          cache: "no-store"
        });
        if (gr.ok) {
          const meta = await gr.json();
          return meta && meta.sha ? meta.sha : "";
        }
      } catch (_) {}
      return "";
    };
    let sha = await fetchSha();
    let res = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
      method: "PUT",
      headers: {
        "Authorization": `token ${token}`,
        "Accept": "application/vnd.github.v3+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: `Fast Brand Sync (${path}) [${new Date().toISOString()}]`,
        content: b64,
        sha: sha || undefined
      })
    });
    if (!res.ok && res.status === 409) {
      sha = await fetchSha();
      res = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
        method: "PUT",
        headers: {
          "Authorization": `token ${token}`,
          "Accept": "application/vnd.github.v3+json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: `Fast Brand Sync Retry (${path}) [${new Date().toISOString()}]`,
          content: b64,
          sha: sha || undefined
        })
      });
    }
    return res.ok;
  };

  try {
    const [okFront, okRoot] = await Promise.all([
      putOne("frontend/site_brand.json"),
      putOne("site_brand.json")
    ]);
    return Boolean(okFront || okRoot);
  } catch (e) {
    console.warn("[DashboardStudio] syncSiteBrandJsonToCloud notice:", e);
    return false;
  }
}
window.syncSiteBrandJsonToCloud = syncSiteBrandJsonToCloud;

// ---------- Modal Input Population & Collection ----------

function _dashPopulateModalInputs(cfg) {
  const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v ?? ""); };
  const setC = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };

  // Tab 1: Layout & Display
  setV("dc-hero-style", cfg.heroStyle);
  setV("dc-kpi-mode", cfg.kpiMode);
  setV("dc-feeds-layout", cfg.feedsLayout);
  setV("dc-density", cfg.density);
  setV("dc-feed-limit", cfg.feedLimit);
  setC("dc-enable-motion", cfg.enableMotion);
  setC("dc-show-hero-visual", cfg.showHeroVisual);
  setC("dc-show-eco-subpills", cfg.showEcoSubpills);
  setC("dc-show-res-pub", cfg.showResearcherPub !== false);

  // Tab 3: Website Header Branding + Hero, Buttons & Spotlight
  setV("dc-site-title", cfg.siteTitle || DASH_DEFAULT_UI.siteTitle);
  setV("dc-site-subtitle", cfg.siteSubtitle !== undefined ? cfg.siteSubtitle : DASH_DEFAULT_UI.siteSubtitle);
  setV("dc-site-logo-mode", cfg.siteLogoMode === "image" ? "image" : "text");
  setV("dc-site-logo-text", cfg.siteLogoText || DASH_DEFAULT_UI.siteLogoText);
  setV("dc-site-logo-url", cfg.siteLogoImage || "");
  setV("dc-site-logo-fit", cfg.siteLogoFit || "cover");
  if (cfg.siteLogoMode === "image" && String(cfg.siteLogoImage || "").trim()) {
    const imgStr = String(cfg.siteLogoImage).trim();
    const desc = /^data:image\//i.test(imgStr)
      ? `Current custom logo active (${(imgStr.length / 1024).toFixed(1)} KB embedded)`
      : `Current logo URL: ${imgStr.slice(0, 64)}`;
    _dashSetLogoStatusPill(desc, "");
  } else {
    _dashSetLogoStatusPill("");
  }
  dashToggleSiteLogoModeUI();
  applySiteBrandHeader(cfg);

  setV("dc-hero-eyebrow", cfg.heroEyebrow);
  setV("dc-hero-live-text", cfg.heroLiveText || "");
  setV("dc-hero-title", cfg.heroTitle);
  setV("dc-hero-desc", cfg.heroDesc);
  setV("dc-hero-tags", (cfg.heroTags || []).join(", "));
  setV("dc-hero-canvas-label", cfg.heroCanvasLabel || DASH_DEFAULT_UI.heroCanvasLabel);
  setV("dc-hero-canvas-chip", cfg.heroCanvasChip || DASH_DEFAULT_UI.heroCanvasChip);
  setV("dc-hero-cta-label", cfg.heroCtaLabel);
  setV("dc-hero-cta-tab", cfg.heroCtaTab);

  const qBtns = _dashNormalizeQuickButtons(cfg.heroQuickButtons);
  for (let i = 0; i < 3; i++) {
    setV(`dc-hero-q${i + 1}-label`, qBtns[i]?.label || "");
    setV(`dc-hero-q${i + 1}-target`, qBtns[i]?.target || "");
  }

  setC("dc-ann-enabled", cfg.announcementEnabled);
  setV("dc-ann-badge", cfg.announcementBadge);
  setV("dc-ann-title", cfg.announcementTitle);
  setV("dc-ann-body", cfg.announcementBody);
  setV("dc-ann-cta-label", cfg.announcementCtaLabel);
  setV("dc-ann-cta-target", cfg.announcementCtaTarget);

  // Tab 4: Headings, Ecosystem Cards & Researcher Spotlight
  const h = cfg.headings || {};
  setV("dc-h-eco-title", h.ecoTitle || "");
  setV("dc-h-eco-sub", h.ecoSub || "");
  setV("dc-h-ana-title", h.anaTitle || "");
  setV("dc-h-ana-sub", h.anaSub || "");
  setV("dc-h-sched-title", h.schedTitle || "");
  setV("dc-h-struct-title", h.structTitle || "");
  setV("dc-h-news-title", h.newsTitle || "");
  setV("dc-h-lit-title", h.litTitle || "");

  setV("dc-res-bio", cfg.researcherBio || "");
  setV("dc-res-pub-label", cfg.researcherPubLabel || "🏆 Featured Publication");
  setV("dc-res-pub-query", cfg.researcherPubQuery || "");
}

function _dashCollectDraftFromInputs() {
  const draft = DASH_STUDIO_STATE.workingDraft || _dashClone(DASH_DEFAULT_UI);
  const gV = (id, fb) => { const el = document.getElementById(id); return el ? el.value : fb; };
  const gC = (id, fb) => { const el = document.getElementById(id); return el ? Boolean(el.checked) : fb; };

  // Tab 1: Layout & Display
  draft.heroStyle = gV("dc-hero-style", draft.heroStyle);
  draft.kpiMode = gV("dc-kpi-mode", draft.kpiMode);
  draft.feedsLayout = gV("dc-feeds-layout", draft.feedsLayout);
  draft.density = gV("dc-density", draft.density);
  draft.feedLimit = parseInt(gV("dc-feed-limit", draft.feedLimit), 10) || 4;
  draft.enableMotion = gC("dc-enable-motion", true);
  draft.showHeroVisual = gC("dc-show-hero-visual", true);
  draft.showEcoSubpills = gC("dc-show-eco-subpills", true);
  draft.showResearcherPub = gC("dc-show-res-pub", true);

  // Tab 3: Website Header Branding + Hero, Buttons & Spotlight
  draft.siteTitle = gV("dc-site-title", "").trim() || DASH_DEFAULT_UI.siteTitle;
  draft.siteSubtitle = gV("dc-site-subtitle", "").trim();
  draft.siteLogoMode = gV("dc-site-logo-mode", "text") === "image" ? "image" : "text";
  draft.siteLogoText = gV("dc-site-logo-text", "").trim() || DASH_DEFAULT_UI.siteLogoText;
  draft.siteLogoImage = gV("dc-site-logo-url", "").trim();
  draft.siteLogoFit = gV("dc-site-logo-fit", "cover") || "cover";

  draft.heroEyebrow = gV("dc-hero-eyebrow", "").trim() || DASH_DEFAULT_UI.heroEyebrow;
  draft.heroLiveText = gV("dc-hero-live-text", "").trim();
  draft.heroTitle = gV("dc-hero-title", "").trim() || DASH_DEFAULT_UI.heroTitle;
  draft.heroDesc = gV("dc-hero-desc", "").trim() || DASH_DEFAULT_UI.heroDesc;
  const rawTags = gV("dc-hero-tags", "").split(",").map(s => s.trim()).filter(Boolean);
  draft.heroTags = rawTags.length ? rawTags : [...DASH_DEFAULT_UI.heroTags];
  draft.heroCanvasLabel = gV("dc-hero-canvas-label", "").trim() || DASH_DEFAULT_UI.heroCanvasLabel;
  draft.heroCanvasChip = gV("dc-hero-canvas-chip", "").trim() || DASH_DEFAULT_UI.heroCanvasChip;
  draft.heroCtaLabel = gV("dc-hero-cta-label", "").trim();
  draft.heroCtaTab = gV("dc-hero-cta-tab", "castep").trim() || "castep";
  draft.heroQuickButtons = [0, 1, 2].map(i => ({
    label: gV(`dc-hero-q${i + 1}-label`, "").trim(),
    target: gV(`dc-hero-q${i + 1}-target`, "").trim()
  }));

  draft.announcementEnabled = gC("dc-ann-enabled", true);
  draft.announcementBadge = gV("dc-ann-badge", "").trim() || "Spotlight";
  draft.announcementTitle = gV("dc-ann-title", "").trim();
  draft.announcementBody = gV("dc-ann-body", "").trim();
  draft.announcementCtaLabel = gV("dc-ann-cta-label", "").trim();
  draft.announcementCtaTarget = gV("dc-ann-cta-target", "").trim();

  // Tab 4: Headings & Researcher Spotlight (ecosystemCards updated live in draft)
  draft.headings = {
    ecoTitle: gV("dc-h-eco-title", "").trim(),
    ecoSub: gV("dc-h-eco-sub", "").trim(),
    anaTitle: gV("dc-h-ana-title", "").trim(),
    anaSub: gV("dc-h-ana-sub", "").trim(),
    schedTitle: gV("dc-h-sched-title", "").trim(),
    structTitle: gV("dc-h-struct-title", "").trim(),
    newsTitle: gV("dc-h-news-title", "").trim(),
    litTitle: gV("dc-h-lit-title", "").trim()
  };
  draft.researcherBio = gV("dc-res-bio", "").trim();
  draft.researcherPubLabel = gV("dc-res-pub-label", "").trim() || "🏆 Featured Publication";
  draft.researcherPubQuery = gV("dc-res-pub-query", "").trim();

  // Keep announcement visibility in sync with checkbox
  const hSet = new Set(draft.hiddenSections || []);
  if (draft.announcementEnabled) hSet.delete("announcement");
  else hSet.add("announcement");
  draft.hiddenSections = Array.from(hSet);

  // Strip obsolete site-theme fields if loaded from an older saved snapshot
  delete draft.theme;
  delete draft.applyThemeSiteWide;
  delete draft.surfaceMode;
  delete draft.cornerStyle;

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
    draft.showResearcherPub = true;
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
    draft.showResearcherPub = true;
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

function openDashboardCustomizeModal(initialTab = "layout", focusInputId = "") {
  if (typeof requireStrictAdminAuth === "function" && !requireStrictAdminAuth()) return;
  const modal = document.getElementById("dash-customize-modal");
  if (!modal) return;
  if (!window.STATE) window.STATE = {};
  if (!window.STATE.profile) window.STATE.profile = {};
  if (!DASH_STUDIO_STATE.originalSnapshot) {
    DASH_STUDIO_STATE.originalSnapshot = window.STATE.profile.skills?._dashboard_ui
      ? _dashClone(window.STATE.profile.skills._dashboard_ui)
      : null;
  }
  const cur = getDashboardUiConfig(window.STATE.profile);
  DASH_STUDIO_STATE.workingDraft = _dashClone(cur);
  _dashPopulateModalInputs(DASH_STUDIO_STATE.workingDraft);
  _dashRenderSectionOrderEditor();
  _dashRenderEcoCardsEditor();
  dashSwitchCustomizeTab(initialTab);
  modal.classList.add("open");
  if (focusInputId) {
    setTimeout(() => {
      const targetInp = document.getElementById(focusInputId);
      if (targetInp) {
        targetInp.scrollIntoView({ behavior: "smooth", block: "center" });
        targetInp.focus();
      }
    }, 60);
  }
}
window.openDashboardCustomizeModal = openDashboardCustomizeModal;

function dashPreviewCustomizeDraft() {
  if (!window.STATE) return;
  if (!window.STATE.profile) window.STATE.profile = {};
  const draft = _dashCollectDraftFromInputs();
  window.STATE.profile.skills = { ...(window.STATE.profile.skills || {}), _dashboard_ui: _dashClone(draft) };
  _dashStudioRender({ ...(DASH_STUDIO_STATE.lastDashData || { stats: {} }), profile: window.STATE.profile });
}
window.dashPreviewCustomizeDraft = dashPreviewCustomizeDraft;

function dashResetDefaultUiConfig() {
  DASH_STUDIO_STATE.workingDraft = _dashClone(DASH_DEFAULT_UI);
  _dashPopulateModalInputs(DASH_STUDIO_STATE.workingDraft);
  _dashRenderSectionOrderEditor();
  _dashRenderEcoCardsEditor();
  dashPreviewCustomizeDraft();
  if (typeof showToast === "function") showToast("Reset all Dashboard content & layout settings to defaults (click Save & Sync to persist).", "info");
}
window.dashResetDefaultUiConfig = dashResetDefaultUiConfig;

function dashCancelCustomizeModal() {
  const orig = DASH_STUDIO_STATE.originalSnapshot;
  DASH_STUDIO_STATE.originalSnapshot = null;
  DASH_STUDIO_STATE.workingDraft = null;
  if (window.STATE?.profile) {
    const nextSkills = { ...(window.STATE.profile.skills || {}) };
    if (orig) {
      nextSkills._dashboard_ui = _dashClone(orig);
    } else {
      delete nextSkills._dashboard_ui;
    }
    window.STATE.profile.skills = nextSkills;
    _dashStudioRender({ ...(DASH_STUDIO_STATE.lastDashData || { stats: {} }), profile: window.STATE.profile });
  }
  if (typeof closeModal === "function") closeModal("dash-customize-modal");
  else document.getElementById("dash-customize-modal")?.classList.remove("open");
}
window.dashCancelCustomizeModal = dashCancelCustomizeModal;

async function saveDashboardCustomizeModal() {
  if (typeof requireStrictAdminAuth === "function" && !requireStrictAdminAuth()) return;
  if (!window.STATE) window.STATE = {};
  if (!window.STATE.profile) window.STATE.profile = {};
  const saveBtn = document.getElementById("dc-save-sync-btn");
  const prevBtnHtml = saveBtn ? saveBtn.innerHTML : "";
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerHTML = "⏳ Saving &amp; Syncing...";
  }

  try {
    const draft = _dashCollectDraftFromInputs();
    draft._savedAtMs = Date.now();
    const clonedDraft = _dashClone(draft);
    window.STATE.profile.skills = {
      ...(window.STATE.profile.skills || {}),
      _dashboard_ui: clonedDraft
    };
    if (window.STATE.masterData) {
      window.STATE.masterData.profile = {
        ...(window.STATE.masterData.profile || window.STATE.profile || {}),
        skills: {
          ...((window.STATE.masterData.profile && window.STATE.masterData.profile.skills) || window.STATE.profile.skills || {}),
          _dashboard_ui: _dashClone(draft)
        }
      };
    }
    window.STATE._localMasterUpdatedMs = Date.now();

    // Always write BOTH tiny fast-boot brand key (~10-20 KB) AND full UI config key
    _dashSaveFastBrandCache(draft);
    _dashSafeStorageSet(DASH_UI_STORAGE_KEY, JSON.stringify(draft));

    DASH_STUDIO_STATE.originalSnapshot = null;
    DASH_STUDIO_STATE.workingDraft = null;
    if (typeof closeModal === "function") closeModal("dash-customize-modal");
    else document.getElementById("dash-customize-modal")?.classList.remove("open");

    _dashStudioRender({ ...(DASH_STUDIO_STATE.lastDashData || { stats: {} }), profile: window.STATE.profile });

    if (typeof showToast === "function") {
      showToast("💾 Saved locally — syncing logo & dashboard to GitHub Cloud...", "info");
    }

    // Push BOTH fast site_brand.json (~18 KB) AND full data.json via serialized cloud sync
    const tasks = [syncSiteBrandJsonToCloud(draft).catch(() => false)];
    if (typeof persistProfileState === "function") {
      tasks.push(persistProfileState().catch(e => {
        console.warn("[DashboardStudio] persistProfileState notice:", e);
        return false;
      }));
    } else if (typeof saveStaticDb === "function") {
      saveStaticDb();
    }
    const results = await Promise.all(tasks);
    const cloudSynced = results.some(Boolean);
    if (typeof showToast === "function") {
      if (cloudSynced) {
        showToast("✅ Saved & synced logo and Dashboard settings to GitHub Cloud!", "success");
      } else {
        showToast("⚠️ Saved locally on this device (cloud sync skipped/offline — click Sync data.json when online).", "warn");
      }
    }
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerHTML = prevBtnHtml || "💾 Save &amp; Sync Dashboard";
    }
  }
}
window.saveDashboardCustomizeModal = saveDashboardCustomizeModal;

// Pause/resume hero canvas cleanly when switching browser tabs
document.addEventListener("visibilitychange", () => {
  if (document.hidden) _dashStopHeroAnimation();
  else dashStudioOnTabChanged(document.querySelector(".tab-pane.active")?.id?.replace("tab-", "") || "");
});

// Immediately ensure pure Academic Amber & apply cached Site Brand on boot
_dashCleanLegacySiteTheme();
try {
  applySiteBrandHeader(getDashboardUiConfig());
} catch (_) {}
