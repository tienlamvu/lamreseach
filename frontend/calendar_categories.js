// ============================================================================
// Pro Research Calendar — Custom Categories Store & Sync Preferences (v359)
// Manages color-coded research/academic work categories + calendar settings
// ============================================================================

(function (global) {
  "use strict";

  const CATS_KEY = "matsci_cal_pro_categories_v1";
  const SETTINGS_KEY = "matsci_cal_pro_settings_v1";

  const COLOR_SWATCHES = [
    "#b45309", // Terracotta Amber
    "#2f6f5e", // Sage Teal
    "#4f5d75", // Slate Indigo
    "#9a3412", // Burnt Sienna
    "#6d28d9", // Royal Plum
    "#b91c1c", // Crimson Deadline
    "#0369a1", // Cobalt Blue
    "#0f766e", // Deep Emerald
    "#a16207", // Ochre Gold
    "#be185d", // Berry Rose
    "#334155", // Charcoal
    "#15803d"  // Forest Green
  ];

  const DEFAULT_CATEGORIES = [
    { id: "research_sim", name: "Research / Simulation", color: "#b45309" },
    { id: "lab_exp", name: "Lab / Experiment", color: "#2f6f5e" },
    { id: "data_writing", name: "Data Analysis & Writing", color: "#4f5d75" },
    { id: "group_meeting", name: "Group / PI Meeting", color: "#9a3412" },
    { id: "conf_travel", name: "Conference / Travel", color: "#6d28d9" },
    { id: "deadline", name: "Deadline", color: "#b91c1c" },
    { id: "personal", name: "Personal", color: "#0369a1" }
  ];

  const DEFAULT_SETTINGS = {
    autoSyncOnLoad: true,
    autoSyncOnFocus: true,
    defaultTargetCalendarId: "primary",
    timezone: "Asia/Seoul",
    sidebarCollapsed: false,
    visibleCalendarIds: null, // null = all calendars visible
    hiddenCategories: [],
    googleCalendars: []
  };

  function _hexToRgba(hex, alpha) {
    const clean = String(hex || "#b45309").replace("#", "").trim();
    const full = clean.length === 3 ? clean.split("").map(c => c + c).join("") : clean;
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return `rgba(180, 83, 9, ${alpha})`;
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function buildPaletteFromColor(hex) {
    const color = /^#[0-9a-f]{3,6}$/i.test(String(hex || "").trim()) ? hex.trim() : "#b45309";
    return {
      color,
      bg: _hexToRgba(color, 0.11),
      border: _hexToRgba(color, 0.34),
      solidText: "#ffffff"
    };
  }

  function loadCategories() {
    let list = null;
    try {
      const raw = localStorage.getItem(CATS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          list = parsed.filter(c => c && c.name).map(c => ({
            id: c.id || `cat_${Math.random().toString(36).slice(2, 7)}`,
            name: String(c.name).trim(),
            color: c.color || "#b45309"
          }));
        }
      }
    } catch (_) {}
    if (!list || !list.length) {
      list = DEFAULT_CATEGORIES.map(c => ({ ...c }));
    }
    return list;
  }

  function saveCategories(list) {
    const cleaned = (Array.isArray(list) ? list : [])
      .filter(c => c && String(c.name || "").trim())
      .map(c => ({
        id: c.id || `cat_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: String(c.name).trim(),
        color: /^#[0-9a-f]{3,6}$/i.test(String(c.color || "")) ? c.color : "#b45309"
      }));
    const finalList = cleaned.length ? cleaned : DEFAULT_CATEGORIES.map(c => ({ ...c }));
    try { localStorage.setItem(CATS_KEY, JSON.stringify(finalList)); } catch (_) {}

    // Keep legacy STATE.eventCategories in sync for backward compatibility
    if (global.STATE) {
      global.STATE.eventCategories = finalList.map(c => c.name);
      try { localStorage.setItem("matsci_event_categories_v1", JSON.stringify(global.STATE.eventCategories)); } catch (_) {}
    }
    return finalList;
  }

  function addCategory(name, color = "#b45309") {
    const clean = String(name || "").trim();
    if (!clean) return { ok: false, error: "Category name cannot be empty." };
    const list = loadCategories();
    if (list.some(c => c.name.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, error: `Category "${clean}" already exists.` };
    }
    const item = { id: `cat_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, name: clean, color };
    list.push(item);
    saveCategories(list);
    return { ok: true, item, categories: list };
  }

  function updateCategory(id, { name, color }) {
    const list = loadCategories();
    const idx = list.findIndex(c => c.id === id);
    if (idx < 0) return { ok: false, error: "Category not found." };
    const oldName = list[idx].name;
    const nextName = name !== undefined ? String(name).trim() : oldName;
    if (!nextName) return { ok: false, error: "Category name cannot be empty." };
    if (list.some((c, i) => i !== idx && c.name.toLowerCase() === nextName.toLowerCase())) {
      return { ok: false, error: `Category "${nextName}" already exists.` };
    }
    list[idx] = {
      ...list[idx],
      name: nextName,
      color: color || list[idx].color
    };
    saveCategories(list);

    // Rename matching events smoothly when category renamed
    if (nextName !== oldName && global.STATE && Array.isArray(global.STATE.schedule)) {
      global.STATE.schedule.forEach(ev => {
        if (ev && ev.event_type === oldName) ev.event_type = nextName;
      });
    }
    return { ok: true, item: list[idx], categories: list };
  }

  function removeCategory(id) {
    const list = loadCategories();
    if (list.length <= 1) return { ok: false, error: "At least one category must remain." };
    const next = list.filter(c => c.id !== id);
    saveCategories(next);
    return { ok: true, categories: next };
  }

  function resetDefaultCategories() {
    return saveCategories(DEFAULT_CATEGORIES.map(c => ({ ...c })));
  }

  function resolveEventVisual(ev) {
    const cats = loadCategories();
    const evType = String(ev?.event_type || "").trim();
    const found = cats.find(c => c.name.toLowerCase() === evType.toLowerCase());
    if (found) {
      return { name: found.name, ...buildPaletteFromColor(found.color) };
    }

    // Use Google Calendar native color if synced from a specific Google calendar and category is generic
    if (ev && ev.googleCalendarColor && (!evType || evType === "Google Calendar Sync")) {
      return { name: ev.googleCalendarName || "Google Calendar", ...buildPaletteFromColor(ev.googleCalendarColor) };
    }

    // Smart semantic fallback for legacy categories
    const low = evType.toLowerCase();
    if (low.includes("synthesis") || low.includes("furnace") || low.includes("simulation") || low.includes("dft")) {
      return { name: evType || "Research / Simulation", ...buildPaletteFromColor("#b45309") };
    }
    if (low.includes("characterization") || low.includes("experiment") || low.includes("lab") || low.includes("electrochem")) {
      return { name: evType || "Lab / Experiment", ...buildPaletteFromColor("#2f6f5e") };
    }
    if (low.includes("data") || low.includes("writing") || low.includes("manuscript")) {
      return { name: evType || "Data Analysis & Writing", ...buildPaletteFromColor("#4f5d75") };
    }
    if (low.includes("meeting") || low.includes("pi") || low.includes("seminar")) {
      return { name: evType || "Group / PI Meeting", ...buildPaletteFromColor("#9a3412") };
    }
    if (low.includes("conference") || low.includes("travel") || low.includes("flight")) {
      return { name: evType || "Conference / Travel", ...buildPaletteFromColor("#6d28d9") };
    }
    if (low.includes("deadline") || low.includes("submission") || low.includes("due")) {
      return { name: evType || "Deadline", ...buildPaletteFromColor("#b91c1c") };
    }
    if (ev?.syncedWithGoogle || ev?.googleEventId || low.includes("google")) {
      return { name: ev?.googleCalendarName || "Google Calendar", ...buildPaletteFromColor("#0369a1") };
    }
    return { name: evType || "Personal", ...buildPaletteFromColor("#0369a1") };
  }

  // ---------- Settings & Calendar List Preferences ----------

  function getSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      }
    } catch (_) {}
    return { ...DEFAULT_SETTINGS };
  }

  function updateSettings(patch) {
    const next = { ...getSettings(), ...(patch || {}) };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch (_) {}
    return next;
  }

  function isCalendarVisible(calId) {
    const s = getSettings();
    if (!Array.isArray(s.visibleCalendarIds)) return true;
    return s.visibleCalendarIds.includes(calId);
  }

  function toggleCalendarVisible(calId, allCalIds) {
    const s = getSettings();
    const base = Array.isArray(s.visibleCalendarIds)
      ? new Set(s.visibleCalendarIds)
      : new Set(allCalIds || [calId]);
    if (base.has(calId)) base.delete(calId);
    else base.add(calId);
    return updateSettings({ visibleCalendarIds: Array.from(base) });
  }

  function isCategoryHidden(catName) {
    const s = getSettings();
    return Array.isArray(s.hiddenCategories) && s.hiddenCategories.includes(catName);
  }

  function toggleCategoryVisibility(catName) {
    const s = getSettings();
    const set = new Set(Array.isArray(s.hiddenCategories) ? s.hiddenCategories : []);
    if (set.has(catName)) set.delete(catName);
    else set.add(catName);
    return updateSettings({ hiddenCategories: Array.from(set) });
  }

  global.CalCategories = {
    COLOR_SWATCHES,
    DEFAULT_CATEGORIES,
    buildPaletteFromColor,
    loadCategories,
    saveCategories,
    addCategory,
    updateCategory,
    removeCategory,
    resetDefaultCategories,
    resolveEventVisual,
    getSettings,
    updateSettings,
    isCalendarVisible,
    toggleCalendarVisible,
    isCategoryHidden,
    toggleCategoryVisibility
  };
})(window);
