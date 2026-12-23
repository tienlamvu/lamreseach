// ============================================================================
// Scholar Search — Google Scholar-Style Interactive Discovery UI (v368)
// Pillars: Accurate · Complete · Clean · Live
// Modes: Papers | Scientists (Authors) | Topics & Fields | Journals / Venues
// Features: Truthful Per-Provider Live Status Bar, Seamless Failover Banner,
// API Settings Modal (optional OpenAlex API key), Matching Scientist Profiles
// Banner, AbortController Cancellation, Rich Chemical Formula Sanitization,
// On-Demand Abstract Enrichment, Cite Modal (BibTeX/APA/IEEE/Nature),
// Author Profile Drawer (OpenAlex + ORCID), My Library Drawer & Live Alerts
// ============================================================================

(function (global) {
  "use strict";

  const SCHOLAR_STATE = {
    mode: "papers",         // "papers" | "authors" | "topics" | "sources"
    query: "",
    page: 1,
    perPage: 15,
    totalCount: 0,
    sort: "relevance",      // "relevance" | "cited" | "newest"
    yearPreset: "any",      // "any" | "7d" | "30d" | "90d" | "2026" | "2025" | "2022" | "custom"
    dateWindow: null,       // "7d" | "30d" | "90d" | null
    yearFrom: null,
    yearTo: null,
    oaOnly: false,
    docType: "all",         // "all" | "article" | "preprint" | "review" | "book"
    liveMultiSource: true,  // Federated Crossref + Europe PMC live enrichment/failover
    autoRefreshSec: 0,
    autoRefreshTimer: null,
    lastSyncIso: "",
    lastLiveSources: [],
    fallbackUsed: false,
    fallbackNotice: "",
    matchingProfiles: [],
    newIdsInLastRefresh: new Set(),
    citeDeltas: new Map(),
    alertsOpen: false,
    alertsChecking: false,
    contextFilter: null,    // { kind, id, ids?, issn?, label }
    authorTopicId: null,
    loading: false,
    error: null,
    results: [],
    resultsById: new Map(),
    expandedAbstracts: new Set(),
    expandedAuthors: new Set(),
    activeCiteWork: null,
    activeCiteFmt: "bibtex",
    activeAuthorProfile: null,
    authorPapersTab: "top",
    librarySearch: "",
    debounceTimer: null,
    activeAbortCtrl: null,
    reqSeq: 0,
    initialized: false
  };
  global.SCHOLAR_STATE = SCHOLAR_STATE;

  function _esc(s) {
    if (typeof escapeHtml === "function") return escapeHtml(s ?? "");
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _richHtml(s) {
    if (ScholarService && typeof ScholarService.formatSafeRichHtml === "function") {
      return ScholarService.formatSafeRichHtml(s);
    }
    return _esc(s);
  }

  function _fmtInt(n) {
    return Number(n || 0).toLocaleString("en-US");
  }

  function _domKey(id) {
    return String(id || "").replace(/[^a-zA-Z0-9_-]/g, "_");
  }

  // ---------- Truthful Per-Provider Live Status Bar ----------

  function _updateLiveSyncBadge(statuses = null) {
    const el = document.getElementById("scholar-live-indicator");
    if (!el) return;
    const stMap = statuses || (ScholarService.getProviderStatuses ? ScholarService.getProviderStatuses() : {});
    const order = ["openalex", "crossref", "europepmc", "orcid"];

    const pills = order.map(pid => {
      const p = stMap[pid] || { name: pid, state: "ready", message: "Ready", cooldownRemainingSec: 0 };
      let cls = "is-ready";
      let shortState = "Ready";
      if (p.state === "live") { cls = "is-live"; shortState = "Live"; }
      else if (p.state === "rate_limited") {
        cls = "is-warn";
        shortState = p.cooldownRemainingSec > 0 ? `429 (${p.cooldownRemainingSec}s)` : "429";
      } else if (p.state === "auth_error") { cls = "is-err"; shortState = "Key err"; }
      else if (p.state === "offline" || p.state === "error") { cls = "is-err"; shortState = p.state === "offline" ? "Offline" : "Err"; }

      return `<span class="scholar-prov-chip ${cls}" title="${_esc(p.name)}: ${_esc(p.message || shortState)}"><span class="scholar-prov-dot"></span>${_esc(p.name)}<em>${_esc(shortState)}</em></span>`;
    }).join("");

    const ts = SCHOLAR_STATE.lastSyncIso
      ? `Synced ${new Date(SCHOLAR_STATE.lastSyncIso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`
      : "Idle";
    const autoTxt = SCHOLAR_STATE.autoRefreshSec > 0 ? ` · Auto ${SCHOLAR_STATE.autoRefreshSec / 60}m` : "";
    el.innerHTML = `${pills}<span class="scholar-sync-ts">${_esc(ts)}${_esc(autoTxt)}</span>`;
  }

  // ---------- Search Execution, AbortController & History ----------

  function onScholarQueryInput(val) {
    SCHOLAR_STATE.query = String(val || "");
    if (SCHOLAR_STATE.debounceTimer) clearTimeout(SCHOLAR_STATE.debounceTimer);
    if (!SCHOLAR_STATE.query.trim() && !SCHOLAR_STATE.contextFilter) return;
    SCHOLAR_STATE.debounceTimer = setTimeout(() => {
      runScholarSearch({ page: 1, recordHistory: false });
    }, 480);
  }

  function triggerScholarSearchSubmit(overrideQuery = null) {
    if (SCHOLAR_STATE.debounceTimer) clearTimeout(SCHOLAR_STATE.debounceTimer);
    const inp = document.getElementById("scholar-search-input");
    if (overrideQuery !== null) {
      SCHOLAR_STATE.query = String(overrideQuery);
      if (inp) inp.value = SCHOLAR_STATE.query;
    } else if (inp) {
      SCHOLAR_STATE.query = inp.value;
    }
    const ident = ScholarService.detectQueryIdentifier(SCHOLAR_STATE.query);
    if (ident.kind === "orcid" && SCHOLAR_STATE.mode !== "authors") {
      SCHOLAR_STATE.mode = "authors";
      _syncScholarModeTabs();
      _syncScholarFilterVisibility();
    } else if (ident.kind === "doi" || ident.kind === "arxiv") {
      SCHOLAR_STATE.mode = "papers";
      SCHOLAR_STATE.contextFilter = null;
      _syncScholarModeTabs();
      _syncScholarFilterVisibility();
    }
    runScholarSearch({ page: 1, recordHistory: true });
  }

  function switchScholarMode(mode) {
    const next = ["papers", "authors", "topics", "sources"].includes(mode) ? mode : "papers";
    SCHOLAR_STATE.mode = next;
    if (next !== "papers") SCHOLAR_STATE.contextFilter = null;
    if (next !== "authors") SCHOLAR_STATE.authorTopicId = null;
    SCHOLAR_STATE.page = 1;
    _syncScholarModeTabs();
    _syncScholarFilterVisibility();
    if (SCHOLAR_STATE.query.trim() || SCHOLAR_STATE.contextFilter || SCHOLAR_STATE.authorTopicId) {
      runScholarSearch({ page: 1, recordHistory: false });
    } else {
      renderScholarResultsArea();
    }
  }

  function _syncScholarModeTabs() {
    document.querySelectorAll(".scholar-mode-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.scMode === SCHOLAR_STATE.mode);
    });
  }

  function _syncScholarFilterVisibility() {
    const paperOnly = document.getElementById("scholar-paper-filters");
    const oaWrap = document.getElementById("scholar-oa-filter-wrap");
    if (paperOnly) paperOnly.style.display = SCHOLAR_STATE.mode === "papers" ? "block" : "none";
    if (oaWrap) oaWrap.style.display = (SCHOLAR_STATE.mode === "papers" || SCHOLAR_STATE.mode === "sources") ? "block" : "none";
  }

  function setScholarYearPreset(preset) {
    SCHOLAR_STATE.yearPreset = preset || "any";
    const custBox = document.getElementById("scholar-custom-year-row");
    if (preset === "7d" || preset === "30d" || preset === "90d") {
      SCHOLAR_STATE.dateWindow = preset;
      SCHOLAR_STATE.yearFrom = null;
      SCHOLAR_STATE.yearTo = null;
      if (custBox) custBox.style.display = "none";
      if (SCHOLAR_STATE.sort === "relevance") {
        SCHOLAR_STATE.sort = "newest";
        const sel = document.getElementById("scholar-sort-select");
        if (sel) sel.value = "newest";
      }
    } else if (preset === "any") {
      SCHOLAR_STATE.dateWindow = null;
      SCHOLAR_STATE.yearFrom = null;
      SCHOLAR_STATE.yearTo = null;
      if (custBox) custBox.style.display = "none";
    } else if (preset === "2026" || preset === "2025" || preset === "2022") {
      SCHOLAR_STATE.dateWindow = null;
      SCHOLAR_STATE.yearFrom = parseInt(preset, 10);
      SCHOLAR_STATE.yearTo = null;
      if (custBox) custBox.style.display = "none";
    } else if (preset === "custom") {
      SCHOLAR_STATE.dateWindow = null;
      if (custBox) custBox.style.display = "grid";
      return;
    }
    document.querySelectorAll(".scholar-year-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.yr === SCHOLAR_STATE.yearPreset);
    });
    if (SCHOLAR_STATE.query.trim() || SCHOLAR_STATE.contextFilter) runScholarSearch({ page: 1 });
  }

  function applyScholarCustomYears() {
    const f = parseInt(document.getElementById("scholar-year-from")?.value, 10);
    const t = parseInt(document.getElementById("scholar-year-to")?.value, 10);
    SCHOLAR_STATE.yearPreset = "custom";
    SCHOLAR_STATE.dateWindow = null;
    SCHOLAR_STATE.yearFrom = Number.isFinite(f) ? f : null;
    SCHOLAR_STATE.yearTo = Number.isFinite(t) ? t : null;
    document.querySelectorAll(".scholar-year-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.yr === "custom");
    });
    if (SCHOLAR_STATE.query.trim() || SCHOLAR_STATE.contextFilter) runScholarSearch({ page: 1 });
  }

  function setScholarSort(sortKey) {
    SCHOLAR_STATE.sort = sortKey || "relevance";
    const sel = document.getElementById("scholar-sort-select");
    if (sel && sel.value !== SCHOLAR_STATE.sort) sel.value = SCHOLAR_STATE.sort;
    if (SCHOLAR_STATE.query.trim() || SCHOLAR_STATE.contextFilter || SCHOLAR_STATE.authorTopicId) {
      runScholarSearch({ page: 1 });
    }
  }

  function setScholarOaOnly(checked) {
    SCHOLAR_STATE.oaOnly = Boolean(checked);
    if (SCHOLAR_STATE.query.trim() || SCHOLAR_STATE.contextFilter) runScholarSearch({ page: 1 });
  }

  function setScholarDocType(typeKey) {
    SCHOLAR_STATE.docType = typeKey || "all";
    document.querySelectorAll(".scholar-doctype-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.dt === SCHOLAR_STATE.docType);
    });
    if (SCHOLAR_STATE.query.trim() || SCHOLAR_STATE.contextFilter) runScholarSearch({ page: 1 });
  }

  function clearScholarContextFilter() {
    SCHOLAR_STATE.contextFilter = null;
    SCHOLAR_STATE.authorTopicId = null;
    SCHOLAR_STATE.page = 1;
    if (SCHOLAR_STATE.query.trim()) runScholarSearch({ page: 1 });
    else {
      SCHOLAR_STATE.results = [];
      SCHOLAR_STATE.matchingProfiles = [];
      SCHOLAR_STATE.totalCount = 0;
      SCHOLAR_STATE.fallbackUsed = false;
      SCHOLAR_STATE.fallbackNotice = "";
      renderScholarResultsArea();
    }
  }

  function setScholarLiveMultiSource(enabled) {
    SCHOLAR_STATE.liveMultiSource = Boolean(enabled);
    _updateLiveSyncBadge();
    if (SCHOLAR_STATE.query.trim() || SCHOLAR_STATE.contextFilter) {
      runScholarSearch({ page: 1, forceLive: true });
    }
  }

  function setScholarAutoRefresh(secVal) {
    const sec = Math.max(0, parseInt(secVal, 10) || 0);
    SCHOLAR_STATE.autoRefreshSec = sec;
    if (SCHOLAR_STATE.autoRefreshTimer) {
      clearInterval(SCHOLAR_STATE.autoRefreshTimer);
      SCHOLAR_STATE.autoRefreshTimer = null;
    }
    if (sec > 0) {
      SCHOLAR_STATE.autoRefreshTimer = setInterval(() => {
        const isScholarActive = Boolean(document.querySelector("#tab-scholar.active"));
        if (document.hidden || !isScholarActive) return;
        if (SCHOLAR_STATE.query.trim() || SCHOLAR_STATE.contextFilter || SCHOLAR_STATE.authorTopicId) {
          runScholarSearch({ page: SCHOLAR_STATE.page, forceLive: true, silentRefresh: true });
        }
        if (ScholarService.loadAlerts().length) {
          refreshAllScholarAlerts({ silent: true, autoTriggered: true });
        }
      }, sec * 1000);
      if (typeof showToast === "function") {
        showToast(`🟢 Real-time auto-refresh enabled (every ${sec >= 60 ? (sec / 60) + " min" : sec + " s"}).`, "success");
      }
    }
    _updateLiveSyncBadge();
  }

  async function forceRefreshScholarLive() {
    const hasQuery = Boolean(SCHOLAR_STATE.query.trim() || SCHOLAR_STATE.contextFilter || SCHOLAR_STATE.authorTopicId);
    const btn = document.getElementById("scholar-live-refresh-btn");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Syncing…"; }
    try {
      ScholarService.clearCache();
      const tasks = [];
      if (hasQuery) tasks.push(runScholarSearch({ page: SCHOLAR_STATE.page, forceLive: true, silentRefresh: true }));
      if (ScholarService.loadAlerts().length) tasks.push(refreshAllScholarAlerts({ silent: true, autoTriggered: false }));
      if (!tasks.length) {
        if (typeof showToast === "function") showToast("Enter a search query or add a watched topic first.", "info");
        return;
      }
      await Promise.all(tasks);
      const newCnt = SCHOLAR_STATE.newIdsInLastRefresh.size;
      if (typeof showToast === "function") {
        showToast(
          newCnt > 0
            ? `🆕 Live sync complete: ${newCnt} newly arrived paper(s) highlighted!`
            : `✅ Live sync complete (${SCHOLAR_STATE.lastLiveSources.join(" + ") || "Live API"}).`,
          "success"
        );
      }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "🔄 Refresh Live"; }
    }
  }

  async function runScholarSearch({ page = 1, recordHistory = false, forceLive = false, silentRefresh = false } = {}) {
    const q = (SCHOLAR_STATE.query || "").trim();
    if (!q && !SCHOLAR_STATE.contextFilter && !SCHOLAR_STATE.authorTopicId) {
      SCHOLAR_STATE.results = [];
      SCHOLAR_STATE.matchingProfiles = [];
      SCHOLAR_STATE.totalCount = 0;
      SCHOLAR_STATE.error = null;
      SCHOLAR_STATE.fallbackUsed = false;
      SCHOLAR_STATE.fallbackNotice = "";
      renderScholarResultsArea();
      return;
    }

    if (recordHistory && q) {
      ScholarService.pushSearchHistory(q);
      renderScholarHistoryChips();
    }

    // Cancel any superseded in-flight search immediately via AbortController!
    if (SCHOLAR_STATE.activeAbortCtrl) {
      try { SCHOLAR_STATE.activeAbortCtrl.abort(); } catch (_) {}
    }
    const abortCtrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    SCHOLAR_STATE.activeAbortCtrl = abortCtrl;

    const prevMap = silentRefresh ? new Map(SCHOLAR_STATE.resultsById) : null;
    const seq = ++SCHOLAR_STATE.reqSeq;
    SCHOLAR_STATE.page = Math.max(1, page);
    if (!silentRefresh) {
      SCHOLAR_STATE.loading = true;
      SCHOLAR_STATE.newIdsInLastRefresh.clear();
      SCHOLAR_STATE.citeDeltas.clear();
      SCHOLAR_STATE.fallbackUsed = false;
      SCHOLAR_STATE.fallbackNotice = "";
      SCHOLAR_STATE.matchingProfiles = [];
      renderScholarResultsArea();
    }
    SCHOLAR_STATE.error = null;

    try {
      let res;
      const sig = abortCtrl ? abortCtrl.signal : null;
      if (SCHOLAR_STATE.mode === "papers") {
        res = await ScholarService.searchWorks({
          query: q,
          page: SCHOLAR_STATE.page,
          perPage: SCHOLAR_STATE.perPage,
          sort: SCHOLAR_STATE.sort,
          yearFrom: SCHOLAR_STATE.yearFrom,
          yearTo: SCHOLAR_STATE.yearTo,
          dateWindow: SCHOLAR_STATE.dateWindow,
          oaOnly: SCHOLAR_STATE.oaOnly,
          docType: SCHOLAR_STATE.docType,
          contextFilter: SCHOLAR_STATE.contextFilter,
          forceLive,
          liveMultiSource: SCHOLAR_STATE.liveMultiSource,
          signal: sig
        });
      } else if (SCHOLAR_STATE.mode === "authors") {
        res = await ScholarService.searchAuthors({
          query: q,
          page: SCHOLAR_STATE.page,
          perPage: SCHOLAR_STATE.perPage,
          sort: SCHOLAR_STATE.sort,
          topicId: SCHOLAR_STATE.authorTopicId,
          forceLive,
          signal: sig
        });
      } else if (SCHOLAR_STATE.mode === "topics") {
        res = await ScholarService.searchTopics({
          query: q,
          page: SCHOLAR_STATE.page,
          perPage: SCHOLAR_STATE.perPage,
          sort: SCHOLAR_STATE.sort,
          forceLive,
          signal: sig
        });
      } else {
        res = await ScholarService.searchSources({
          query: q,
          page: SCHOLAR_STATE.page,
          perPage: SCHOLAR_STATE.perPage,
          sort: SCHOLAR_STATE.sort,
          oaOnly: SCHOLAR_STATE.oaOnly,
          forceLive,
          signal: sig
        });
      }

      if (seq !== SCHOLAR_STATE.reqSeq) return;
      const nextResults = res.results || [];
      if (prevMap && prevMap.size > 0) {
        SCHOLAR_STATE.newIdsInLastRefresh.clear();
        SCHOLAR_STATE.citeDeltas.clear();
        nextResults.forEach(item => {
          if (!item || !item.id) return;
          const old = prevMap.get(item.id);
          if (!old) SCHOLAR_STATE.newIdsInLastRefresh.add(item.id);
          else if (Number(item.citedByCount || 0) > Number(old.citedByCount || 0)) {
            SCHOLAR_STATE.citeDeltas.set(item.id, Number(item.citedByCount) - Number(old.citedByCount));
          }
        });
      }
      SCHOLAR_STATE.results = nextResults;
      SCHOLAR_STATE.matchingProfiles = Array.isArray(res.matchingProfiles) ? res.matchingProfiles : [];
      SCHOLAR_STATE.totalCount = Number(res.count || 0);
      SCHOLAR_STATE.lastSyncIso = res.fetchedAt || new Date().toISOString();
      SCHOLAR_STATE.lastLiveSources = res.liveSources || [];
      SCHOLAR_STATE.fallbackUsed = Boolean(res.fallbackUsed);
      SCHOLAR_STATE.fallbackNotice = res.fallbackNotice || "";
      SCHOLAR_STATE.resultsById.clear();
      SCHOLAR_STATE.results.forEach(item => {
        if (item && item.id) SCHOLAR_STATE.resultsById.set(item.id, item);
      });
      SCHOLAR_STATE.matchingProfiles.forEach(p => {
        if (p && p.id) SCHOLAR_STATE.resultsById.set(p.id, p);
      });
      _updateLiveSyncBadge();
    } catch (err) {
      if (err && err.name === "AbortError") return;
      if (seq !== SCHOLAR_STATE.reqSeq) return;
      _updateLiveSyncBadge();
      if (!silentRefresh) {
        SCHOLAR_STATE.error = err?.message || "All scholarly API providers are currently unavailable.";
        SCHOLAR_STATE.results = [];
        SCHOLAR_STATE.matchingProfiles = [];
        SCHOLAR_STATE.totalCount = 0;
      }
    } finally {
      if (seq === SCHOLAR_STATE.reqSeq) {
        SCHOLAR_STATE.loading = false;
        renderScholarResultsArea();
      }
    }
  }

  // ---------- API Settings Modal (Optional OpenAlex API Key & Live Connection Test) ----------

  function openScholarApiSettingsModal() {
    const s = ScholarService.getApiSettings();
    const mailEl = document.getElementById("scholar-api-mailto");
    const keyEl = document.getElementById("scholar-api-oa-key");
    const diagEl = document.getElementById("scholar-api-test-output");
    if (mailEl) mailEl.value = s.mailto || "";
    if (keyEl) keyEl.value = s.openAlexApiKey || "";
    if (diagEl) diagEl.innerHTML = _renderCurrentProviderDiagnostics();
    document.getElementById("scholar-api-settings-modal")?.classList.add("open");
  }

  function _renderCurrentProviderDiagnostics(probeResults = null) {
    const st = ScholarService.getProviderStatuses();
    return ["openalex", "crossref", "europepmc", "orcid"].map(pid => {
      const p = st[pid];
      const pr = probeResults && probeResults[pid];
      const ok = pr ? pr.ok : (p.state === "live");
      const badgeCls = ok ? "badge-green" : (p.state === "ready" ? "badge-slate" : (p.state === "rate_limited" ? "badge-amber" : "badge-red"));
      const msg = pr ? `${pr.message} (${pr.ms} ms)` : (p.message || "Ready");
      return `
        <div class="scholar-diag-row">
          <strong>${_esc(p.name)}</strong>
          <span class="badge ${badgeCls}" style="font-size:11px;">${_esc(msg)}</span>
        </div>
      `;
    }).join("");
  }

  function saveScholarApiSettingsFromUI() {
    const mailto = document.getElementById("scholar-api-mailto")?.value || "";
    const openAlexApiKey = document.getElementById("scholar-api-oa-key")?.value || "";
    ScholarService.saveApiSettings({ mailto, openAlexApiKey });
    _updateLiveSyncBadge();
    closeScholarDrawer("scholar-api-settings-modal");
    if (typeof showToast === "function") {
      showToast(openAlexApiKey.trim() ? "✅ Saved OpenAlex API key & settings!" : "✅ Saved API settings.", "success");
    }
    if (SCHOLAR_STATE.query.trim() || SCHOLAR_STATE.contextFilter || SCHOLAR_STATE.authorTopicId) {
      runScholarSearch({ page: 1, forceLive: true });
    }
  }

  async function runScholarConnectionTest() {
    const btn = document.getElementById("scholar-api-test-btn");
    const diagEl = document.getElementById("scholar-api-test-output");
    // Save current input values first so test uses the key the user just typed
    const mailto = document.getElementById("scholar-api-mailto")?.value || "";
    const openAlexApiKey = document.getElementById("scholar-api-oa-key")?.value || "";
    ScholarService.saveApiSettings({ mailto, openAlexApiKey });
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Testing 4 APIs…"; }
    if (diagEl) diagEl.innerHTML = `<div style="font-size:12px; color:var(--text-muted); padding:6px;">Probing OpenAlex, Crossref, Europe PMC &amp; ORCID live…</div>`;
    try {
      const res = await ScholarService.testProviderConnections();
      if (diagEl) diagEl.innerHTML = _renderCurrentProviderDiagnostics(res);
      _updateLiveSyncBadge();
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "🧪 Test Connections"; }
    }
  }

  // ---------- Live Research Alerts / Topic Watchlist UI ----------

  function _syncAlertsBadge() {
    const alerts = ScholarService.loadAlerts();
    const totalNew = alerts.reduce((s, a) => s + Number(a.recentCount || 0), 0);
    const cntEl = document.getElementById("scholar-alerts-badge");
    if (cntEl) {
      cntEl.textContent = totalNew > 0 ? `${alerts.length} · ${totalNew} new` : String(alerts.length);
      cntEl.classList.toggle("has-unread", totalNew > 0);
    }
  }

  function toggleScholarAlertsPanel(forceOpen = null) {
    SCHOLAR_STATE.alertsOpen = forceOpen !== null ? Boolean(forceOpen) : !SCHOLAR_STATE.alertsOpen;
    const panel = document.getElementById("scholar-alerts-panel");
    if (panel) panel.style.display = SCHOLAR_STATE.alertsOpen ? "block" : "none";
    if (SCHOLAR_STATE.alertsOpen) renderScholarAlertsPanel();
  }

  async function watchCurrentScholarQuery() {
    const inp = document.getElementById("scholar-search-input");
    const q = (inp ? inp.value : SCHOLAR_STATE.query || "").trim();
    if (!q) {
      if (typeof showToast === "function") showToast("Type a research topic or query first, then click Watch.", "warn");
      return;
    }
    const { added } = ScholarService.addOrUpdateAlert(q, {
      latestWorkId: SCHOLAR_STATE.results[0]?.id || "",
      totalCount: SCHOLAR_STATE.totalCount
    });
    _syncAlertsBadge();
    toggleScholarAlertsPanel(true);
    if (added) {
      if (typeof showToast === "function") showToast(`🔔 Added "${q}" to Live Research Alerts.`, "success");
      await refreshAllScholarAlerts({ silent: true, autoTriggered: false });
    } else if (typeof showToast === "function") {
      showToast(`Already watching "${q}" in Live Research Alerts.`, "info");
    }
  }

  async function refreshAllScholarAlerts({ silent = false, autoTriggered = false } = {}) {
    if (SCHOLAR_STATE.alertsChecking) return;
    SCHOLAR_STATE.alertsChecking = true;
    renderScholarAlertsPanel();
    try {
      const updated = await ScholarService.checkAllAlertsLive({ autoTriggered });
      _syncAlertsBadge();
      if (!silent && typeof showToast === "function") {
        const sumNew = updated.reduce((s, a) => s + Number(a.recentCount || 0), 0);
        showToast(`🔔 Checked ${updated.length} alert(s) live: ${sumNew} recent paper(s) found.`, "success");
      }
    } finally {
      SCHOLAR_STATE.alertsChecking = false;
      renderScholarAlertsPanel();
    }
  }

  function openScholarAlertQuery(alertId) {
    const al = ScholarService.loadAlerts().find(a => a.id === alertId);
    if (!al) return;
    ScholarService.markAlertRead(alertId);
    _syncAlertsBadge();
    renderScholarAlertsPanel();
    SCHOLAR_STATE.mode = "papers";
    SCHOLAR_STATE.contextFilter = null;
    SCHOLAR_STATE.sort = "newest";
    const sel = document.getElementById("scholar-sort-select");
    if (sel) sel.value = "newest";
    SCHOLAR_STATE.yearPreset = "30d";
    SCHOLAR_STATE.dateWindow = "30d";
    SCHOLAR_STATE.yearFrom = null;
    SCHOLAR_STATE.yearTo = null;
    document.querySelectorAll(".scholar-year-btn").forEach(b => b.classList.toggle("active", b.dataset.yr === "30d"));
    _syncScholarModeTabs();
    _syncScholarFilterVisibility();
    triggerScholarSearchSubmit(al.query);
  }

  function deleteScholarAlert(alertId) {
    ScholarService.removeAlert(alertId);
    _syncAlertsBadge();
    renderScholarAlertsPanel();
  }

  function renderScholarAlertsPanel() {
    _syncAlertsBadge();
    const listEl = document.getElementById("scholar-alerts-list");
    if (!listEl) return;
    const alerts = ScholarService.loadAlerts();
    if (!alerts.length) {
      listEl.innerHTML = `<div style="font-size:12.5px; color:var(--text-muted); padding:6px 2px;">No watched queries yet. Search any topic (e.g. <em>Janus MoSSe</em>, <em>MoSi2N4</em>) and click <strong>🔔 Watch</strong> to track new publications automatically.</div>`;
      return;
    }
    listEl.innerHTML = alerts.map(a => {
      const checkedTs = a.lastCheckedIso ? new Date(a.lastCheckedIso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
      const cnt = Number(a.recentCount || 0);
      return `
        <div class="scholar-alert-row">
          <div style="flex:1; min-width:0; cursor:pointer;" onclick="openScholarAlertQuery('${_esc(a.id)}')">
            <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
              <strong style="color:var(--text-main); font-size:13px;">${_esc(a.query)}</strong>
              <span class="scholar-alert-count-pill ${cnt > 0 ? "has-new" : ""}">${cnt > 0 ? `+${_fmtInt(cnt)} since ${_esc(a.sinceDate)}` : "Up to date"}</span>
              ${checkedTs ? `<span style="font-size:11px; color:var(--text-muted);">Checked ${checkedTs}</span>` : ""}
            </div>
            ${a.topRecentTitle ? `<div style="font-size:11.5px; color:var(--text-secondary); margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">Latest: ${_richHtml(a.topRecentTitle)} ${a.topRecentDate ? `(${_esc(a.topRecentDate)})` : ""}</div>` : ""}
          </div>
          <div style="display:flex; gap:5px; align-items:center; flex-shrink:0;">
            <button type="button" class="btn btn-outline btn-sm" onclick="openScholarAlertQuery('${_esc(a.id)}')">View latest →</button>
            <button type="button" class="castep-job-icon-btn del" onclick="deleteScholarAlert('${_esc(a.id)}')" title="Remove alert">✕</button>
          </div>
        </div>
      `;
    }).join("");
  }

  // ---------- Interactive Pivots (Cited By, Related Works, Topic/Venue Drill-Down) ----------

  function openScholarCitedBy(workId) {
    const w = SCHOLAR_STATE.resultsById.get(workId) || ScholarService.loadLibrary().find(x => x.id === workId);
    const oaId = w?.oaId || (String(workId).startsWith("W") ? workId : "");
    if (!oaId) {
      if (w?.doi) window.open(`https://scholar.google.com/scholar?q=${encodeURIComponent(w.doi)}`, "_blank", "noopener,noreferrer");
      return;
    }
    const label = w ? `Papers citing "${w.title.slice(0, 72)}${w.title.length > 72 ? "…" : ""}"` : `Papers citing ${oaId}`;
    SCHOLAR_STATE.mode = "papers";
    SCHOLAR_STATE.query = "";
    const inp = document.getElementById("scholar-search-input");
    if (inp) inp.value = "";
    SCHOLAR_STATE.contextFilter = { kind: "cites", id: oaId, label };
    SCHOLAR_STATE.sort = "cited";
    const sel = document.getElementById("scholar-sort-select");
    if (sel) sel.value = "cited";
    _syncScholarModeTabs();
    _syncScholarFilterVisibility();
    closeScholarDrawer("scholar-author-drawer");
    closeScholarDrawer("scholar-library-drawer");
    runScholarSearch({ page: 1 });
  }

  function openScholarRelatedWorks(workId) {
    const w = SCHOLAR_STATE.resultsById.get(workId) || ScholarService.loadLibrary().find(x => x.id === workId);
    if (!w) return;
    SCHOLAR_STATE.mode = "papers";
    const inp = document.getElementById("scholar-search-input");
    if (w.relatedIds && w.relatedIds.length) {
      SCHOLAR_STATE.query = "";
      if (inp) inp.value = "";
      SCHOLAR_STATE.contextFilter = {
        kind: "related",
        ids: w.relatedIds,
        label: `Related works for "${w.title.slice(0, 68)}${w.title.length > 68 ? "…" : ""}"`
      };
    } else if (w.topics && w.topics.length && w.topics[0].id) {
      SCHOLAR_STATE.query = "";
      if (inp) inp.value = "";
      SCHOLAR_STATE.contextFilter = {
        kind: "topic",
        id: w.topics[0].id,
        label: `Related topic: ${w.topics[0].name}`
      };
    } else {
      const kw = (w.topics?.[0]?.name) || w.title.split(/\s+/).slice(0, 7).join(" ");
      SCHOLAR_STATE.query = kw;
      if (inp) inp.value = kw;
      SCHOLAR_STATE.contextFilter = null;
    }
    _syncScholarModeTabs();
    _syncScholarFilterVisibility();
    runScholarSearch({ page: 1 });
  }

  function drillDownScholarTopic(topicId, topicName, targetMode = "papers") {
    const inp = document.getElementById("scholar-search-input");
    if (!topicId) {
      // Synthesized topic from Crossref/EPMC — search directly by topic name
      SCHOLAR_STATE.mode = targetMode === "authors" ? "authors" : "papers";
      SCHOLAR_STATE.contextFilter = null;
      SCHOLAR_STATE.authorTopicId = null;
      SCHOLAR_STATE.query = topicName || "";
      if (inp) inp.value = SCHOLAR_STATE.query;
      _syncScholarModeTabs();
      _syncScholarFilterVisibility();
      runScholarSearch({ page: 1 });
      return;
    }
    SCHOLAR_STATE.query = "";
    if (inp) inp.value = "";
    if (targetMode === "authors") {
      SCHOLAR_STATE.mode = "authors";
      SCHOLAR_STATE.contextFilter = null;
      SCHOLAR_STATE.authorTopicId = topicId;
      SCHOLAR_STATE.sort = "cited";
    } else {
      SCHOLAR_STATE.mode = "papers";
      SCHOLAR_STATE.authorTopicId = null;
      SCHOLAR_STATE.contextFilter = { kind: "topic", id: topicId, label: `Top papers in topic: ${topicName}` };
      SCHOLAR_STATE.sort = "cited";
    }
    const sel = document.getElementById("scholar-sort-select");
    if (sel) sel.value = "cited";
    _syncScholarModeTabs();
    _syncScholarFilterVisibility();
    runScholarSearch({ page: 1 });
  }

  function drillDownScholarSource(sourceId, sourceName, issn = "") {
    SCHOLAR_STATE.mode = "papers";
    SCHOLAR_STATE.query = "";
    const inp = document.getElementById("scholar-search-input");
    if (inp) inp.value = "";
    if (String(sourceId || "").startsWith("ISSN:") || (!String(sourceId || "").startsWith("S") && issn)) {
      const cleanIssn = issn || String(sourceId).replace(/^ISSN:/, "");
      SCHOLAR_STATE.contextFilter = { kind: "issn", issn: cleanIssn, label: `Papers published in ${sourceName}` };
    } else {
      SCHOLAR_STATE.contextFilter = { kind: "source", id: sourceId, label: `Papers published in ${sourceName}` };
    }
    SCHOLAR_STATE.sort = "cited";
    const sel = document.getElementById("scholar-sort-select");
    if (sel) sel.value = "cited";
    _syncScholarModeTabs();
    _syncScholarFilterVisibility();
    runScholarSearch({ page: 1 });
  }

  // ---------- Rendering: History, Skeletons, Papers, Profiles Banner, Authors, Topics, Sources ----------

  function renderScholarHistoryChips() {
    const host = document.getElementById("scholar-history-bar");
    if (!host) return;
    const hist = ScholarService.loadSearchHistory();
    const examples = ["Janus MoSSe monolayer", "Berry curvature 2D ferromagnet", "Lead-free ferroelectric Bi0.5Na0.5TiO3", "MoSi2N4 DFT"];
    if (!hist.length) {
      host.innerHTML = `
        <span class="scholar-hist-label">Try searching:</span>
        ${examples.map(ex => `<button type="button" class="scholar-hist-chip" onclick="triggerScholarSearchSubmit('${_esc(ex)}')">${_esc(ex)}</button>`).join("")}
      `;
      return;
    }
    host.innerHTML = `
      <span class="scholar-hist-label">Recent:</span>
      ${hist.slice(0, 7).map(h => `<button type="button" class="scholar-hist-chip" onclick="triggerScholarSearchSubmit('${_esc(h)}')">${_esc(h)}</button>`).join("")}
      <button type="button" class="castep-link-btn" style="font-size:11px; color:var(--text-muted);" onclick="ScholarService.clearSearchHistory(); renderScholarHistoryChips();">Clear</button>
    `;
  }

  function _renderSkeletonCards(n = 4) {
    return Array.from({ length: n }).map(() => `
      <div class="scholar-card scholar-skeleton-card">
        <div class="scholar-skel-line" style="width:78%; height:17px;"></div>
        <div class="scholar-skel-line" style="width:52%; height:12px; margin-top:9px;"></div>
        <div class="scholar-skel-line" style="width:94%; height:12px; margin-top:10px;"></div>
        <div class="scholar-skel-line" style="width:68%; height:12px; margin-top:6px;"></div>
        <div style="display:flex; gap:8px; margin-top:12px;">
          <div class="scholar-skel-line" style="width:76px; height:22px; border-radius:999px;"></div>
          <div class="scholar-skel-line" style="width:68px; height:22px; border-radius:999px;"></div>
          <div class="scholar-skel-line" style="width:82px; height:22px; border-radius:999px;"></div>
        </div>
      </div>
    `).join("");
  }

  function toggleScholarAbstract(workId) {
    if (SCHOLAR_STATE.expandedAbstracts.has(workId)) SCHOLAR_STATE.expandedAbstracts.delete(workId);
    else SCHOLAR_STATE.expandedAbstracts.add(workId);
    const key = _domKey(workId);
    const el = document.getElementById(`sc-abs-${key}`);
    const btn = document.getElementById(`sc-abs-btn-${key}`);
    const w = SCHOLAR_STATE.resultsById.get(workId);
    if (!el || !w) return;
    const expanded = SCHOLAR_STATE.expandedAbstracts.has(workId);
    const txt = expanded ? w.abstract : (w.abstract.length > 270 ? w.abstract.slice(0, 270) + "…" : w.abstract);
    el.innerHTML = _richHtml(txt);
    if (btn) btn.textContent = expanded ? "Show less" : "Read full abstract";
  }

  function toggleScholarMoreAuthors(workId) {
    if (SCHOLAR_STATE.expandedAuthors.has(workId)) SCHOLAR_STATE.expandedAuthors.delete(workId);
    else SCHOLAR_STATE.expandedAuthors.add(workId);
    const w = SCHOLAR_STATE.resultsById.get(workId);
    const span = document.getElementById(`sc-auths-${_domKey(workId)}`);
    if (!w || !span) return;
    span.innerHTML = _renderAuthorsInlineHtml(w);
  }

  async function fetchScholarCardAbstract(workId) {
    const w = SCHOLAR_STATE.resultsById.get(workId);
    if (!w || !w.doi) return;
    const key = _domKey(workId);
    const btn = document.getElementById(`sc-fetch-abs-${key}`);
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Fetching…"; }
    try {
      const enriched = await ScholarService.enrichWorkViaCrossref(w);
      SCHOLAR_STATE.resultsById.set(workId, enriched);
      const idx = SCHOLAR_STATE.results.findIndex(x => x.id === workId);
      if (idx >= 0) SCHOLAR_STATE.results[idx] = enriched;
      if (enriched.abstract) {
        SCHOLAR_STATE.expandedAbstracts.add(workId);
        renderScholarResultsArea();
      } else {
        if (btn) { btn.textContent = "No abstract indexed"; btn.disabled = true; }
      }
    } catch (_) {
      if (btn) { btn.disabled = false; btn.textContent = "📄 Fetch abstract"; }
    }
  }

  function _renderAuthorsInlineHtml(w) {
    const list = w.authors || [];
    if (!list.length) return `<span style="color:var(--text-muted);">Authors listed at publisher</span>`;
    const exp = SCHOLAR_STATE.expandedAuthors.has(w.id);
    const shown = exp ? list : list.slice(0, 6);
    const html = shown.map(a => {
      const targetId = a.id || (a.orcid ? `ORCID:${a.orcid}` : "");
      return targetId
        ? `<button type="button" class="scholar-author-link" onclick="openScholarAuthorProfile('${_esc(targetId)}')">${_esc(a.name)}</button>`
        : `<button type="button" class="scholar-author-link is-plain" onclick="triggerScholarSearchSubmit('${_esc(a.name)}')" title="Search papers by ${_esc(a.name)}">${_esc(a.name)}</button>`;
    }).join(", ");
    if (list.length > 6) {
      return `${html} <button type="button" class="castep-link-btn" style="font-size:11.2px;" onclick="toggleScholarMoreAuthors('${_esc(w.id)}')">${exp ? "Show fewer" : `+${list.length - 6} more`}</button>`;
    }
    return html;
  }

  function _renderSourceAttributionBadges(w) {
    const srcs = Array.isArray(w.sources) && w.sources.length ? w.sources : [w.sourceTag || "OpenAlex"];
    return srcs.map(s => {
      const cls = s === "OpenAlex" ? "is-oa" : (s === "Crossref" ? "is-cr" : (s === "Europe PMC" ? "is-epmc" : "is-orcid"));
      return `<span class="scholar-src-badge ${cls}">${_esc(s)}</span>`;
    }).join("");
  }

  function _renderPaperCard(w) {
    const saved = ScholarService.isWorkSaved(w.id);
    const isExp = SCHOLAR_STATE.expandedAbstracts.has(w.id);
    const isFreshNew = SCHOLAR_STATE.newIdsInLastRefresh.has(w.id);
    const citeDelta = SCHOLAR_STATE.citeDeltas.get(w.id) || 0;
    const gsUrl = `https://scholar.google.com/scholar?q=${encodeURIComponent(w.doi || w.title)}`;
    const dateLabel = w.pubDate && w.pubDate.length >= 7 ? w.pubDate : (w.year ? String(w.year) : "");
    const bibDetails = [w.volume ? `Vol. ${w.volume}${w.issue ? `(${w.issue})` : ""}` : "", w.pages ? `pp. ${w.pages}` : ""].filter(Boolean).join(", ");
    const key = _domKey(w.id);

    const absShort = w.abstract
      ? (isExp || w.abstract.length <= 270 ? w.abstract : w.abstract.slice(0, 270) + "…")
      : "";

    const hasCitedCount = w.citedByCount !== null && w.citedByCount !== undefined;
    const canDrillCites = Boolean(w.oaId);

    return `
      <article class="scholar-card ${isFreshNew ? "is-live-new" : ""}">
        <div class="scholar-card-top">
          <div style="flex:1; min-width:0;">
            <div class="scholar-title-row">
              ${isFreshNew ? `<span class="scholar-new-pill">🆕 New</span> ` : ""}
              <a class="scholar-paper-title" href="${_esc(w.landingUrl || gsUrl)}" target="_blank" rel="noopener noreferrer">${_richHtml(w.rawTitle || w.title)}</a>
            </div>
            <div class="scholar-meta-line">
              <span class="scholar-authors-line" id="sc-auths-${key}">${_renderAuthorsInlineHtml(w)}</span>
              ${w.venue ? ` &nbsp;·&nbsp; <span class="scholar-venue-txt">${_esc(w.venue)}</span>` : ""}
              ${bibDetails ? ` &nbsp;·&nbsp; <span style="color:var(--text-muted);">${_esc(bibDetails)}</span>` : ""}
              ${dateLabel ? ` &nbsp;·&nbsp; <strong>${_esc(dateLabel)}</strong>` : ""}
              ${w.type && w.type !== "article" ? ` &nbsp;<span class="badge badge-slate" style="font-size:10.5px;">${_esc(w.type)}</span>` : ""}
            </div>
          </div>
          <div class="scholar-card-right-badges">
            ${w.pdfUrl
              ? `<a class="scholar-pdf-badge" href="${_esc(w.pdfUrl)}" target="_blank" rel="noopener noreferrer" title="Verified Open Access PDF">[PDF]</a>`
              : (w.doi ? `<a class="scholar-doi-pill" href="https://doi.org/${_esc(w.doi)}" target="_blank" rel="noopener noreferrer" title="Open publisher DOI landing page">Publisher / DOI</a>` : "")}
            ${w.arxivId ? `<a class="scholar-arxiv-badge" href="https://arxiv.org/abs/${_esc(w.arxivId)}" target="_blank" rel="noopener noreferrer">arXiv</a>` : ""}
          </div>
        </div>

        ${absShort ? `
          <div class="scholar-abstract-wrap">
            <p class="scholar-abstract-text" id="sc-abs-${key}">${_richHtml(absShort)}</p>
            ${w.abstract.length > 270 ? `<button type="button" id="sc-abs-btn-${key}" class="castep-link-btn" style="font-size:11.5px; margin-top:2px;" onclick="toggleScholarAbstract('${_esc(w.id)}')">${isExp ? "Show less" : "Read full abstract"}</button>` : ""}
          </div>
        ` : ""}

        ${w.topics && w.topics.length ? `
          <div class="scholar-topic-chips">
            ${w.topics.map(t => `<button type="button" class="scholar-topic-pill" onclick="drillDownScholarTopic('${_esc(t.id)}', '${_esc(t.name)}', 'papers')">${_esc(t.name)}</button>`).join("")}
          </div>
        ` : ""}

        <div class="scholar-action-bar">
          <button type="button" class="scholar-act-btn" onclick="openScholarCiteModal('${_esc(w.id)}')">❞ Cite</button>
          ${canDrillCites
            ? `<button type="button" class="scholar-act-btn" onclick="openScholarCitedBy('${_esc(w.id)}')">Cited by <strong>${hasCitedCount ? _fmtInt(w.citedByCount) : "—"}</strong>${citeDelta > 0 ? ` <span style="color:#15803d;">+${citeDelta}</span>` : ""}</button>`
            : (hasCitedCount ? `<span class="scholar-act-btn" style="cursor:default;" title="Verified citation count">Cited by <strong>${_fmtInt(w.citedByCount)}</strong></span>` : "")}
          ${w.oaId ? `<button type="button" class="scholar-act-btn" onclick="openScholarRelatedWorks('${_esc(w.id)}')">Related works</button>` : ""}
          ${!w.abstract && w.doi ? `<button type="button" class="scholar-act-btn" id="sc-fetch-abs-${key}" onclick="fetchScholarCardAbstract('${_esc(w.id)}')">📄 Fetch abstract</button>` : ""}
          <button type="button" class="scholar-act-btn ${saved ? "is-saved" : ""}" id="sc-save-btn-${key}" onclick="handleToggleSaveScholarWork('${_esc(w.id)}')">
            ${saved ? "★ Saved" : "☆ Save to Library"}
          </button>
          ${w.doi ? `<a class="scholar-act-link" href="https://doi.org/${_esc(w.doi)}" target="_blank" rel="noopener noreferrer">DOI ↗</a>` : ""}
          <a class="scholar-act-link" href="${_esc(gsUrl)}" target="_blank" rel="noopener noreferrer">Google Scholar ↗</a>
          <span class="scholar-src-badges-wrap">${_renderSourceAttributionBadges(w)}</span>
        </div>
      </article>
    `;
  }

  function _renderMatchingProfilesBanner(profiles) {
    if (!profiles || !profiles.length) return "";
    return `
      <div class="scholar-profiles-banner">
        <div class="scholar-profiles-hd">
          <span>👤 <strong>Matching Scientist Profiles</strong></span>
          <button type="button" class="castep-link-btn" style="font-size:11.5px;" onclick="switchScholarMode('authors')">See all matching scientists →</button>
        </div>
        <div class="scholar-profiles-grid">
          ${profiles.map(p => `
            <div class="scholar-profile-mini" onclick="openScholarAuthorProfile('${_esc(p.id)}')">
              <div style="min-width:0; flex:1;">
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <strong style="font-size:13.5px; color:#1d4ed8;">${_esc(p.name)}</strong>
                  ${p.orcid ? `<span class="scholar-orcid-badge" style="font-size:10px;">ORCID ${_esc(p.orcid)}</span>` : ""}
                  <span class="scholar-src-badge ${p.sourceTag === "OpenAlex" ? "is-oa" : "is-orcid"}">${_esc(p.sourceTag || "ORCID")}</span>
                </div>
                <div style="font-size:11.8px; color:var(--text-secondary); margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                  ${p.institution ? `🏛️ ${_esc(p.institution)}` : "Click to inspect verified publications &amp; affiliation"}
                  ${p.worksCount !== null ? ` · ${_fmtInt(p.worksCount)} works` : ""}${p.hIndex !== null ? ` · h-index ${p.hIndex}` : ""}
                </div>
              </div>
              <span class="btn btn-outline btn-sm" style="flex-shrink:0;">Profile →</span>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function _renderAuthorCard(a) {
    const instLine = a.institution
      ? `🏛️ <strong>${_esc(a.institution)}</strong>${a.allInstitutions?.length > 1 ? ` <span style="color:var(--text-muted);">(${_esc(a.allInstitutions.slice(1, 3).join("; "))})</span>` : ""}`
      : "Affiliation not listed";
    const hasMetrics = a.worksCount !== null || a.citedByCount !== null || a.hIndex !== null;

    return `
      <article class="scholar-card scholar-author-card">
        <div class="scholar-card-top">
          <div style="flex:1; min-width:0;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <button type="button" class="scholar-paper-title" style="background:none; border:none; padding:0; text-align:left; cursor:pointer;" onclick="openScholarAuthorProfile('${_esc(a.id)}')">${_esc(a.name)}</button>
              ${a.orcid ? `<a class="scholar-orcid-badge" href="https://orcid.org/${_esc(a.orcid)}" target="_blank" rel="noopener noreferrer">ORCID ${_esc(a.orcid)}</a>` : ""}
              <span class="scholar-src-badge ${a.sourceTag === "OpenAlex" ? "is-oa" : "is-orcid"}">${_esc(a.sourceTag || "OpenAlex")}</span>
            </div>
            <div class="scholar-meta-line" style="margin-top:4px;">
              ${instLine}${a.country ? ` (${_esc(a.country)})` : ""}
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="openScholarAuthorProfile('${_esc(a.id)}')">View profile →</button>
        </div>

        ${hasMetrics ? `
          <div class="scholar-metrics-strip">
            <div class="scholar-metric-pill"><span>Publications</span><strong>${a.worksCount !== null ? _fmtInt(a.worksCount) : "—"}</strong></div>
            <div class="scholar-metric-pill"><span>Citations</span><strong>${a.citedByCount !== null ? _fmtInt(a.citedByCount) : "—"}</strong></div>
            <div class="scholar-metric-pill"><span>h-index</span><strong>${a.hIndex !== null ? a.hIndex : "—"}</strong></div>
            <div class="scholar-metric-pill"><span>i10-index</span><strong>${a.i10Index !== null ? a.i10Index : "—"}</strong></div>
          </div>
        ` : `<div style="font-size:12px; color:var(--text-muted); margin-top:8px;">Click <strong>View profile →</strong> to load verified publications, citation counts &amp; co-authors from ORCID + Crossref.</div>`}

        ${a.topics.length ? `
          <div class="scholar-topic-chips" style="margin-top:8px;">
            ${a.topics.map(t => `<button type="button" class="scholar-topic-pill" onclick="drillDownScholarTopic('${_esc(t.id)}', '${_esc(t.name)}', 'papers')">${_esc(t.name)}</button>`).join("")}
          </div>
        ` : ""}
      </article>
    `;
  }

  function _renderTopicCard(t) {
    const hierarchy = [t.domain, t.field, t.subfield].filter(Boolean).join(" › ");
    return `
      <article class="scholar-card">
        <div class="scholar-card-top">
          <div style="flex:1; min-width:0;">
            ${hierarchy ? `<div style="font-size:11.5px; color:var(--primary); font-weight:700; margin-bottom:2px;">${_esc(hierarchy)}</div>` : ""}
            <div class="scholar-paper-title" style="cursor:pointer;" onclick="drillDownScholarTopic('${_esc(t.id)}', '${_esc(t.name)}', 'papers')">${_esc(t.name)}</div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            ${t.worksCount !== null ? `<span class="badge badge-blue">${_fmtInt(t.worksCount)} works</span>` : ""}
            ${t.citedByCount !== null ? `<span class="badge badge-amber">${_fmtInt(t.citedByCount)} citations</span>` : ""}
            <span class="scholar-src-badge ${t.sourceTag === "OpenAlex" ? "is-oa" : "is-cr"}">${_esc(t.sourceTag || "OpenAlex")}</span>
          </div>
        </div>
        ${t.description ? `<p class="scholar-abstract-text" style="margin-top:6px;">${_esc(t.description)}</p>` : ""}
        ${t.keywords.length ? `
          <div class="scholar-topic-chips">
            ${t.keywords.map(kw => `<span class="badge badge-slate" style="font-size:11px;">${_esc(kw)}</span>`).join("")}
          </div>
        ` : ""}
        <div class="scholar-action-bar">
          <button type="button" class="scholar-act-btn" onclick="drillDownScholarTopic('${_esc(t.id)}', '${_esc(t.name)}', 'papers')">📄 Explore top papers →</button>
          <button type="button" class="scholar-act-btn" onclick="drillDownScholarTopic('${_esc(t.id)}', '${_esc(t.name)}', 'authors')">👤 Leading scientists →</button>
        </div>
      </article>
    `;
  }

  function _renderSourceCard(s) {
    return `
      <article class="scholar-card">
        <div class="scholar-card-top">
          <div style="flex:1; min-width:0;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span class="scholar-paper-title" style="cursor:pointer;" onclick="drillDownScholarSource('${_esc(s.id)}', '${_esc(s.name)}', '${_esc(s.issn || "")}')">${_esc(s.name)}</span>
              ${s.isOa ? `<span class="scholar-pdf-badge">Open Access</span>` : ""}
              <span class="badge badge-slate" style="font-size:11px;">${_esc(s.type)}</span>
              <span class="scholar-src-badge ${s.sourceTag === "OpenAlex" ? "is-oa" : "is-cr"}">${_esc(s.sourceTag || "OpenAlex")}</span>
            </div>
            <div class="scholar-meta-line" style="margin-top:3px;">
              ${s.publisher ? `Publisher: <strong>${_esc(s.publisher)}</strong>` : ""}${s.issn ? ` &nbsp;·&nbsp; ISSN: <code>${_esc(s.issn)}</code>` : ""}${s.country ? ` &nbsp;·&nbsp; ${_esc(s.country)}` : ""}
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="drillDownScholarSource('${_esc(s.id)}', '${_esc(s.name)}', '${_esc(s.issn || "")}')">Browse papers →</button>
        </div>
        <div class="scholar-metrics-strip">
          <div class="scholar-metric-pill"><span>Indexed works</span><strong>${s.worksCount !== null ? _fmtInt(s.worksCount) : "—"}</strong></div>
          <div class="scholar-metric-pill"><span>${s.sourceTag === "Crossref" ? "Recent DOIs" : "Total citations"}</span><strong>${s.sourceTag === "Crossref" ? _fmtInt(s.currentDois || 0) : (s.citedByCount !== null ? _fmtInt(s.citedByCount) : "—")}</strong></div>
          ${s.hIndex !== null ? `<div class="scholar-metric-pill"><span>h-index</span><strong>${s.hIndex}</strong></div>` : ""}
          ${s.meanCited2yr > 0 ? `<div class="scholar-metric-pill"><span>2-yr mean citedness</span><strong>${s.meanCited2yr.toFixed(2)}</strong></div>` : ""}
        </div>
        <div class="scholar-action-bar">
          <button type="button" class="scholar-act-btn" onclick="drillDownScholarSource('${_esc(s.id)}', '${_esc(s.name)}', '${_esc(s.issn || "")}')">📄 Top papers in venue</button>
          ${s.homepage ? `<a class="scholar-act-link" href="${_esc(s.homepage)}" target="_blank" rel="noopener noreferrer">Venue homepage ↗</a>` : ""}
        </div>
      </article>
    `;
  }

  function renderScholarResultsArea() {
    const host = document.getElementById("scholar-results-host");
    const statusEl = document.getElementById("scholar-results-status");
    const ctxEl = document.getElementById("scholar-context-banner");
    const fbEl = document.getElementById("scholar-fallback-banner");
    const pagEl = document.getElementById("scholar-pagination-bar");
    if (!host) return;

    // Context drill-down banner
    if (ctxEl) {
      if (SCHOLAR_STATE.contextFilter) {
        ctxEl.style.display = "flex";
        ctxEl.innerHTML = `
          <span>🔎 <strong>Active filter:</strong> ${_esc(SCHOLAR_STATE.contextFilter.label)}</span>
          <button type="button" class="btn btn-outline btn-sm" onclick="clearScholarContextFilter()">✕ Clear filter</button>
        `;
      } else if (SCHOLAR_STATE.authorTopicId) {
        ctxEl.style.display = "flex";
        ctxEl.innerHTML = `
          <span>👤 Showing leading scientists for selected topic</span>
          <button type="button" class="btn btn-outline btn-sm" onclick="clearScholarContextFilter()">✕ Clear filter</button>
        `;
      } else {
        ctxEl.style.display = "none";
      }
    }

    // Subtle non-blocking Failover Notice Banner (when OpenAlex throttled and backup APIs served live data!)
    if (fbEl) {
      if (SCHOLAR_STATE.fallbackUsed && SCHOLAR_STATE.fallbackNotice && !SCHOLAR_STATE.loading && !SCHOLAR_STATE.error) {
        fbEl.style.display = "flex";
        fbEl.innerHTML = `
          <span>⚡ ${_esc(SCHOLAR_STATE.fallbackNotice)}</span>
          <button type="button" class="btn btn-outline btn-sm" onclick="openScholarApiSettingsModal()">⚙️ API Settings</button>
        `;
      } else {
        fbEl.style.display = "none";
      }
    }

    if (SCHOLAR_STATE.loading) {
      if (statusEl) statusEl.textContent = "Querying live scholarly indexes (OpenAlex · Crossref · Europe PMC · ORCID)…";
      host.innerHTML = _renderSkeletonCards(5);
      if (pagEl) pagEl.innerHTML = "";
      return;
    }

    if (SCHOLAR_STATE.error) {
      if (statusEl) statusEl.textContent = "All providers unreachable";
      host.innerHTML = `
        <div class="scholar-empty-state is-error">
          <div style="font-size:28px; margin-bottom:6px;">⚠️</div>
          <div style="font-weight:800; font-size:15px; color:#991b1b;">Unable to reach scholarly APIs</div>
          <p style="font-size:13px; color:#7f1d1d; margin:6px auto 14px; max-width:560px;">${_esc(SCHOLAR_STATE.error)}</p>
          <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" onclick="runScholarSearch({ page: SCHOLAR_STATE.page, forceLive: true })">↻ Retry live</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="openScholarApiSettingsModal()">⚙️ API Settings / Test</button>
          </div>
        </div>
      `;
      if (pagEl) pagEl.innerHTML = "";
      return;
    }

    const hasQuery = Boolean(SCHOLAR_STATE.query.trim() || SCHOLAR_STATE.contextFilter || SCHOLAR_STATE.authorTopicId);
    if (!hasQuery) {
      if (statusEl) statusEl.textContent = "Ready · Federated search across OpenAlex, Crossref, Europe PMC & ORCID";
      host.innerHTML = `
        <div class="scholar-empty-state">
          <div style="font-size:34px; margin-bottom:6px;">🔎</div>
          <div style="font-weight:800; font-size:16px; color:var(--text-main);">Discover Papers, Scientists, Research Topics &amp; Journals</div>
          <p style="font-size:13px; color:var(--text-secondary); max-width:580px; margin:6px auto 14px; line-height:1.55;">
            Search by keyword, paper title, chemical formula (e.g. <code>Bi0.5Na0.5TiO3</code>), <strong>DOI</strong>, <strong>arXiv ID</strong>, <strong>ORCID</strong>, or scientist name. Multi-API automatic failover keeps results live across OpenAlex, Crossref, Europe PMC &amp; ORCID.
          </p>
          <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" onclick="triggerScholarSearchSubmit('Vu Tien Lam')">👤 Vu Tien Lam</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="triggerScholarSearchSubmit('Janus MoSSe monolayer')">Janus MoSSe monolayer</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="triggerScholarSearchSubmit('First-principles calculation of the impact of interstitial point defects on the Bi0.5Na0.5TiO3 (110) surface')">Bi0.5Na0.5TiO3 (110) DFT</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="switchScholarMode('sources'); triggerScholarSearchSubmit('Applied Surface Science')">📰 Journal: Applied Surface Science</button>
          </div>
        </div>
      `;
      if (pagEl) pagEl.innerHTML = "";
      return;
    }

    if (!SCHOLAR_STATE.results.length && !SCHOLAR_STATE.matchingProfiles.length) {
      if (statusEl) statusEl.textContent = "0 results found";
      host.innerHTML = `
        <div class="scholar-empty-state">
          <div style="font-size:28px; margin-bottom:6px;">📭</div>
          <div style="font-weight:800; font-size:15px; color:var(--text-main);">No matching results found</div>
          <p style="font-size:13px; color:var(--text-secondary); margin:6px 0 12px;">Try broader keywords, switch entity tabs, or relax the date / Open Access filters.</p>
          <button type="button" class="btn btn-outline btn-sm" onclick="setScholarYearPreset('any'); setScholarOaOnly(false); setScholarDocType('all');">Reset filters</button>
        </div>
      `;
      if (pagEl) pagEl.innerHTML = "";
      return;
    }

    const totalPages = Math.max(1, Math.min(200, Math.ceil(SCHOLAR_STATE.totalCount / SCHOLAR_STATE.perPage)));
    if (statusEl) {
      const qVal = SCHOLAR_STATE.query.trim();
      const srcStr = SCHOLAR_STATE.lastLiveSources.length ? ` · Sources: <strong>${_esc(SCHOLAR_STATE.lastLiveSources.join(", "))}</strong>` : "";
      const arxivLink = qVal && SCHOLAR_STATE.mode === "papers"
        ? ` &nbsp;·&nbsp; <a href="https://arxiv.org/search/?query=${encodeURIComponent(qVal)}&searchtype=all&order=-announced_date_first" target="_blank" rel="noopener noreferrer" style="color:var(--primary); font-weight:700; text-decoration:none;">arXiv preprints ↗</a>`
        : "";
      statusEl.innerHTML = `About <strong>${_fmtInt(SCHOLAR_STATE.totalCount)}</strong> results &nbsp;·&nbsp; Page <strong>${SCHOLAR_STATE.page}</strong> of ${_fmtInt(totalPages)}${srcStr}${arxivLink}`;
    }

    if (SCHOLAR_STATE.mode === "papers") {
      const profHtml = _renderMatchingProfilesBanner(SCHOLAR_STATE.matchingProfiles);
      host.innerHTML = profHtml + SCHOLAR_STATE.results.map(_renderPaperCard).join("");
    } else if (SCHOLAR_STATE.mode === "authors") {
      host.innerHTML = SCHOLAR_STATE.results.map(_renderAuthorCard).join("");
    } else if (SCHOLAR_STATE.mode === "topics") {
      host.innerHTML = SCHOLAR_STATE.results.map(_renderTopicCard).join("");
    } else {
      host.innerHTML = SCHOLAR_STATE.results.map(_renderSourceCard).join("");
    }

    // Pagination bar
    if (pagEl) {
      if (totalPages <= 1) {
        pagEl.innerHTML = "";
      } else {
        const p = SCHOLAR_STATE.page;
        pagEl.innerHTML = `
          <button type="button" class="btn btn-outline btn-sm" ${p <= 1 ? "disabled" : ""} onclick="runScholarSearch({ page: ${p - 1} }); document.getElementById('tab-scholar')?.scrollIntoView({ behavior: 'smooth' });">← Previous</button>
          <span style="font-size:12.5px; font-weight:700; color:var(--text-secondary);">Page ${p} of ${_fmtInt(totalPages)}</span>
          <button type="button" class="btn btn-outline btn-sm" ${p >= totalPages ? "disabled" : ""} onclick="runScholarSearch({ page: ${p + 1} }); document.getElementById('tab-scholar')?.scrollIntoView({ behavior: 'smooth' });">Next →</button>
        `;
      }
    }
  }

  // ---------- Cite Modal (BibTeX, APA, IEEE, Nature + Crossref Enrichment) ----------

  function openScholarCiteModal(workId) {
    const work = SCHOLAR_STATE.resultsById.get(workId)
      || ScholarService.loadLibrary().find(x => x.id === workId)
      || (SCHOLAR_STATE.activeAuthorProfile?.topWorks || []).find(x => x.id === workId)
      || (SCHOLAR_STATE.activeAuthorProfile?.recentWorks || []).find(x => x.id === workId);
    if (!work) return;
    SCHOLAR_STATE.activeCiteWork = work;
    SCHOLAR_STATE.activeCiteFmt = "bibtex";
    _renderCiteModalContent();
    document.getElementById("scholar-cite-modal")?.classList.add("open");
  }

  function switchScholarCiteFormat(fmt) {
    SCHOLAR_STATE.activeCiteFmt = fmt || "bibtex";
    _renderCiteModalContent();
  }

  function _renderCiteModalContent() {
    const w = SCHOLAR_STATE.activeCiteWork;
    if (!w) return;
    const titleEl = document.getElementById("scholar-cite-paper-title");
    const ta = document.getElementById("scholar-cite-textarea");
    const crBtn = document.getElementById("scholar-cite-crossref-btn");
    if (titleEl) titleEl.textContent = w.title;
    const fmts = ScholarService.formatCitations(w);
    if (ta) ta.value = fmts[SCHOLAR_STATE.activeCiteFmt] || fmts.bibtex;
    document.querySelectorAll(".scholar-cite-tab").forEach(b => {
      b.classList.toggle("active", b.dataset.cfmt === SCHOLAR_STATE.activeCiteFmt);
    });
    if (crBtn) {
      crBtn.style.display = w.doi ? "" : "none";
      crBtn.textContent = w._crossrefEnriched ? "✓ Verified with Crossref" : "🔄 Verify via Crossref DOI";
    }
  }

  async function enrichActiveCiteWithCrossref() {
    const w = SCHOLAR_STATE.activeCiteWork;
    if (!w || !w.doi) return;
    const btn = document.getElementById("scholar-cite-crossref-btn");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Querying Crossref…"; }
    try {
      const enriched = await ScholarService.enrichWorkViaCrossref(w);
      SCHOLAR_STATE.activeCiteWork = enriched;
      _renderCiteModalContent();
      if (typeof showToast === "function") showToast("Enriched citation metadata from Crossref DOI!", "success");
    } catch (err) {
      if (typeof showToast === "function") showToast(`Crossref lookup failed: ${err?.message || err}`, "warn");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function copyActiveScholarCitation() {
    const ta = document.getElementById("scholar-cite-textarea");
    if (!ta || !ta.value) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ta.value).then(() => {
        if (typeof showToast === "function") showToast(`Copied ${SCHOLAR_STATE.activeCiteFmt.toUpperCase()} citation!`, "success");
      });
    }
  }

  // ---------- Author Profile Slide-Over Drawer (OpenAlex + ORCID Fallback) ----------

  async function openScholarAuthorProfile(authorId) {
    const drawer = document.getElementById("scholar-author-drawer");
    const body = document.getElementById("scholar-author-drawer-body");
    if (!drawer || !body) return;
    drawer.classList.add("open");
    body.innerHTML = `<div style="padding:20px;">${_renderSkeletonCards(3)}</div>`;
    const hintAuthor = SCHOLAR_STATE.resultsById.get(authorId) || null;
    try {
      const profile = await ScholarService.getAuthorProfile(authorId, hintAuthor);
      if (!profile) {
        body.innerHTML = `<div class="scholar-empty-state">Author profile could not be loaded.</div>`;
        return;
      }
      SCHOLAR_STATE.activeAuthorProfile = profile;
      SCHOLAR_STATE.authorPapersTab = profile.author.sourceTag === "ORCID" ? "recent" : "top";
      [...profile.topWorks, ...profile.recentWorks].forEach(w => {
        if (w && w.id) SCHOLAR_STATE.resultsById.set(w.id, w);
      });
      _renderAuthorProfileDrawer();
    } catch (err) {
      body.innerHTML = `<div class="scholar-empty-state is-error">⚠️ ${_esc(err?.message || "Failed to load author profile.")}</div>`;
    }
  }

  function switchScholarAuthorWorksTab(tabKey) {
    SCHOLAR_STATE.authorPapersTab = tabKey === "recent" ? "recent" : "top";
    _renderAuthorProfileDrawer();
  }

  function _renderAuthorTrendSvg(countsByYear, mode = "citations") {
    const rows = (countsByYear || []).slice(-10);
    if (!rows.length) return `<div style="font-size:12px; color:var(--text-muted);">No yearly trend data available.</div>`;
    const field = mode === "publications" ? "works_count" : "cited_by_count";
    const W = 520, H = 148, padL = 42, padR = 14, padT = 16, padB = 26;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const maxV = Math.max(1, ...rows.map(r => Number(r[field] || 0)));
    const barW = Math.max(12, Math.min(34, (plotW / rows.length) * 0.62));
    const step = plotW / rows.length;

    const bars = rows.map((r, i) => {
      const c = Number(r[field] || 0);
      const h = (c / maxV) * plotH;
      const x = padL + i * step + (step - barW) / 2;
      const y = padT + plotH - h;
      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1.5, h).toFixed(1)}" rx="3" fill="#b45309" opacity="0.86">
            <title>${r.year}: ${_fmtInt(r.works_count || 0)} publications, ${_fmtInt(r.cited_by_count || 0)} citations</title>
          </rect>
          <text x="${(x + barW / 2).toFixed(1)}" y="${(H - 8).toFixed(1)}" text-anchor="middle" font-size="10" fill="#64748b">${r.year}</text>
          ${c > 0 ? `<text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(11, y - 4).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#78350f">${c >= 1000 ? (c / 1000).toFixed(1) + "k" : c}</text>` : ""}
        </g>
      `;
    }).join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; max-width:540px; height:auto; display:block;" role="img" aria-label="Yearly scholarly trend chart">
        <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#cbd5e1" stroke-width="1"/>
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#cbd5e1" stroke-width="1"/>
        <text x="${padL - 5}" y="${padT + 8}" text-anchor="end" font-size="9.5" fill="#64748b">${maxV >= 1000 ? (maxV / 1000).toFixed(1) + "k" : maxV}</text>
        <text x="${padL - 5}" y="${padT + plotH}" text-anchor="end" font-size="9.5" fill="#64748b">0</text>
        ${bars}
      </svg>
    `;
  }

  function _renderAuthorProfileDrawer() {
    const body = document.getElementById("scholar-author-drawer-body");
    const prof = SCHOLAR_STATE.activeAuthorProfile;
    if (!body || !prof) return;
    const { author, topWorks, recentWorks, coAuthors, metricChartMode } = prof;
    const worksList = SCHOLAR_STATE.authorPapersTab === "recent" ? recentWorks : topWorks;
    const chartTitle = metricChartMode === "publications" ? "Publications per year (ORCID verified)" : "Citations per year (last 10 years)";

    body.innerHTML = `
      <div class="scholar-author-prof-head">
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <h3 style="margin:0; font-size:19px; font-weight:800; color:var(--text-main);">${_esc(author.name)}</h3>
          ${author.orcid ? `<a class="scholar-orcid-badge" href="https://orcid.org/${_esc(author.orcid)}" target="_blank" rel="noopener noreferrer">ORCID ${_esc(author.orcid)} ↗</a>` : ""}
          <span class="scholar-src-badge ${author.sourceTag === "OpenAlex" ? "is-oa" : "is-orcid"}">${_esc(author.sourceTag || "OpenAlex")}</span>
        </div>
        <div style="font-size:13px; color:var(--text-secondary); margin-top:4px;">
          ${author.institution ? `🏛️ ${_esc(author.institution)}` : "Institution not listed"}${author.country ? ` (${_esc(author.country)})` : ""}
        </div>
        <div class="scholar-metrics-strip" style="margin-top:10px;">
          <div class="scholar-metric-pill"><span>Publications</span><strong>${author.worksCount !== null ? _fmtInt(author.worksCount) : "—"}</strong></div>
          <div class="scholar-metric-pill"><span>Total citations</span><strong>${author.citedByCount !== null ? _fmtInt(author.citedByCount) : "—"}</strong></div>
          <div class="scholar-metric-pill"><span>h-index</span><strong>${author.hIndex !== null ? author.hIndex : "—"}</strong></div>
          <div class="scholar-metric-pill"><span>i10-index</span><strong>${author.i10Index !== null ? author.i10Index : "—"}</strong></div>
        </div>
      </div>

      <div class="scholar-drawer-section">
        <div class="scholar-drawer-sec-title">${chartTitle}</div>
        ${_renderAuthorTrendSvg(author.countsByYear, metricChartMode)}
      </div>

      ${coAuthors.length ? `
        <div class="scholar-drawer-section">
          <div class="scholar-drawer-sec-title">Frequent co-authors</div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${coAuthors.map(c => c.id ? `
              <button type="button" class="scholar-coauthor-chip" onclick="openScholarAuthorProfile('${_esc(c.id)}')" title="${_esc(c.institution || "")}">
                ${_esc(c.name)} <span class="scholar-co-cnt">${c.count}</span>
              </button>
            ` : `
              <button type="button" class="scholar-coauthor-chip" onclick="closeScholarDrawer('scholar-author-drawer'); triggerScholarSearchSubmit('${_esc(c.name)}')">
                ${_esc(c.name)} <span class="scholar-co-cnt">${c.count}</span>
              </button>
            `).join("")}
          </div>
        </div>
      ` : ""}

      <div class="scholar-drawer-section">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
          <div class="scholar-drawer-sec-title" style="margin:0;">Publications (${worksList.length})</div>
          <div style="display:flex; gap:5px;">
            <button type="button" class="scholar-act-btn ${SCHOLAR_STATE.authorPapersTab === "top" ? "is-saved" : ""}" onclick="switchScholarAuthorWorksTab('top')">Most cited</button>
            <button type="button" class="scholar-act-btn ${SCHOLAR_STATE.authorPapersTab === "recent" ? "is-saved" : ""}" onclick="switchScholarAuthorWorksTab('recent')">Most recent</button>
          </div>
        </div>
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${worksList.length ? worksList.map(_renderPaperCard).join("") : `<div style="font-size:12.5px; color:var(--text-muted);">No publications found.</div>`}
        </div>
      </div>
    `;
  }

  // ---------- Personal Reading List ("My Library") Slide-Over Drawer ----------

  function _syncLibraryCountBadge() {
    const cnt = ScholarService.loadLibrary().length;
    const badge = document.getElementById("scholar-library-count");
    if (badge) badge.textContent = String(cnt);
  }

  function handleToggleSaveScholarWork(workId) {
    const w = SCHOLAR_STATE.resultsById.get(workId) || ScholarService.loadLibrary().find(x => x.id === workId);
    if (!w) return;
    const { saved } = ScholarService.toggleSaveWork(w);
    _syncLibraryCountBadge();
    const btn = document.getElementById(`sc-save-btn-${_domKey(workId)}`);
    if (btn) {
      btn.classList.toggle("is-saved", saved);
      btn.textContent = saved ? "★ Saved" : "☆ Save to Library";
    }
    if (document.getElementById("scholar-library-drawer")?.classList.contains("open")) {
      renderScholarLibraryDrawer();
    }
    if (typeof showToast === "function") {
      showToast(saved ? "★ Saved paper to My Library!" : "Removed paper from My Library.", saved ? "success" : "info");
    }
  }

  function openScholarLibraryDrawer() {
    renderScholarLibraryDrawer();
    document.getElementById("scholar-library-drawer")?.classList.add("open");
  }

  function closeScholarDrawer(id) {
    document.getElementById(id)?.classList.remove("open");
  }

  function onScholarLibrarySearch(val) {
    SCHOLAR_STATE.librarySearch = String(val || "").trim().toLowerCase();
    renderScholarLibraryDrawer();
  }

  function saveScholarLibraryNote(workId) {
    const key = _domKey(workId);
    const noteEl = document.getElementById(`sclib-note-${key}`);
    const tagsEl = document.getElementById(`sclib-tags-${key}`);
    ScholarService.updateLibraryMeta(workId, {
      note: noteEl ? noteEl.value : "",
      tags: tagsEl ? tagsEl.value : ""
    });
    if (typeof showToast === "function") showToast("Saved note & tags.", "success");
  }

  function _downloadTextFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function exportScholarLibraryFile(fmt) {
    const list = ScholarService.loadLibrary();
    if (!list.length) {
      if (typeof showToast === "function") showToast("Your reading list is empty.", "warn");
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    if (fmt === "csv") {
      _downloadTextFile(`scholar_library_${stamp}.csv`, ScholarService.exportLibraryCsv(list), "text/csv;charset=utf-8");
      if (typeof showToast === "function") showToast(`Exported ${list.length} paper(s) to CSV!`, "success");
    } else {
      _downloadTextFile(`scholar_library_${stamp}.bib`, ScholarService.exportLibraryBibtex(list), "application/x-bibtex;charset=utf-8");
      if (typeof showToast === "function") showToast(`Exported ${list.length} paper(s) to BibTeX (.bib)!`, "success");
    }
  }

  function renderScholarLibraryDrawer() {
    _syncLibraryCountBadge();
    const body = document.getElementById("scholar-library-drawer-body");
    if (!body) return;
    const all = ScholarService.loadLibrary();
    const q = SCHOLAR_STATE.librarySearch;
    const filtered = !q ? all : all.filter(w => {
      const hay = `${w.title} ${(w.authors || []).map(a => a.name).join(" ")} ${w.venue} ${w.note || ""} ${(w.tags || []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });

    if (!all.length) {
      body.innerHTML = `
        <div class="scholar-empty-state">
          <div style="font-size:28px; margin-bottom:6px;">⭐</div>
          <div style="font-weight:800; color:var(--text-main);">Your reading list is empty</div>
          <p style="font-size:12.5px; color:var(--text-secondary); margin-top:4px;">Click <strong>☆ Save to Library</strong> on any search result to bookmark papers, add notes/tags, and export to BibTeX or CSV.</p>
        </div>
      `;
      return;
    }

    if (!filtered.length) {
      body.innerHTML = `<div style="padding:20px; text-align:center; color:var(--text-muted); font-size:13px;">No saved papers match "${_esc(q)}".</div>`;
      return;
    }

    body.innerHTML = filtered.map(w => {
      const key = _domKey(w.id);
      return `
        <div class="scholar-lib-item">
          <div style="display:flex; justify-content:space-between; gap:8px; align-items:flex-start;">
            <a class="scholar-paper-title" style="font-size:14px;" href="${_esc(w.landingUrl || "#")}" target="_blank" rel="noopener noreferrer">${_richHtml(w.rawTitle || w.title)}</a>
            <button type="button" class="castep-job-icon-btn del" onclick="handleToggleSaveScholarWork('${_esc(w.id)}')" title="Remove from library">✕</button>
          </div>
          <div style="font-size:12px; color:var(--text-secondary); margin-top:3px;">
            ${_esc((w.authors || []).slice(0, 4).map(a => a.name).join(", "))}${w.venue ? ` · <em>${_esc(w.venue)}</em>` : ""}${w.year ? ` (${w.year})` : ""}
          </div>
          <div style="display:grid; grid-template-columns:1fr; gap:6px; margin-top:8px;">
            <input type="text" id="sclib-tags-${key}" class="form-input" style="font-size:12px; padding:5px 8px;"
              value="${_esc((w.tags || []).join(", "))}" placeholder="Tags (comma-separated, e.g. 2D, DFT, Ferroelectric)" />
            <textarea id="sclib-note-${key}" class="form-input" rows="2" style="font-size:12px; padding:5px 8px;"
              placeholder="Personal reading notes...">${_esc(w.note || "")}</textarea>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:7px; flex-wrap:wrap;">
            <div style="display:flex; gap:6px;">
              <button type="button" class="scholar-act-btn" onclick="openScholarCiteModal('${_esc(w.id)}')">❞ Cite</button>
              ${w.pdfUrl ? `<a class="scholar-pdf-badge" href="${_esc(w.pdfUrl)}" target="_blank" rel="noopener noreferrer">[PDF]</a>` : ""}
            </div>
            <button type="button" class="btn btn-primary btn-sm" onclick="saveScholarLibraryNote('${_esc(w.id)}')">Save note</button>
          </div>
        </div>
      `;
    }).join("");
  }

  function initScholarSearchTab() {
    _syncScholarModeTabs();
    _syncScholarFilterVisibility();
    _syncLibraryCountBadge();
    _syncAlertsBadge();
    _updateLiveSyncBadge();
    renderScholarHistoryChips();
    if (!SCHOLAR_STATE.initialized) {
      SCHOLAR_STATE.initialized = true;
      if (ScholarService && typeof ScholarService.onProviderStatusChange === "function") {
        ScholarService.onProviderStatusChange(_updateLiveSyncBadge);
      }
      renderScholarResultsArea();
      // Throttled background alert check (15-min cooldown, never bursts parallel requests!)
      if (ScholarService.loadAlerts().length) {
        refreshAllScholarAlerts({ silent: true, autoTriggered: true });
      }
    }
  }

  // Export globals
  global.onScholarQueryInput = onScholarQueryInput;
  global.triggerScholarSearchSubmit = triggerScholarSearchSubmit;
  global.switchScholarMode = switchScholarMode;
  global.setScholarYearPreset = setScholarYearPreset;
  global.applyScholarCustomYears = applyScholarCustomYears;
  global.setScholarSort = setScholarSort;
  global.setScholarOaOnly = setScholarOaOnly;
  global.setScholarDocType = setScholarDocType;
  global.setScholarLiveMultiSource = setScholarLiveMultiSource;
  global.setScholarAutoRefresh = setScholarAutoRefresh;
  global.forceRefreshScholarLive = forceRefreshScholarLive;
  global.openScholarApiSettingsModal = openScholarApiSettingsModal;
  global.saveScholarApiSettingsFromUI = saveScholarApiSettingsFromUI;
  global.runScholarConnectionTest = runScholarConnectionTest;
  global.toggleScholarAlertsPanel = toggleScholarAlertsPanel;
  global.watchCurrentScholarQuery = watchCurrentScholarQuery;
  global.refreshAllScholarAlerts = refreshAllScholarAlerts;
  global.openScholarAlertQuery = openScholarAlertQuery;
  global.deleteScholarAlert = deleteScholarAlert;
  global.clearScholarContextFilter = clearScholarContextFilter;
  global.runScholarSearch = runScholarSearch;
  global.openScholarCitedBy = openScholarCitedBy;
  global.openScholarRelatedWorks = openScholarRelatedWorks;
  global.drillDownScholarTopic = drillDownScholarTopic;
  global.drillDownScholarSource = drillDownScholarSource;
  global.renderScholarHistoryChips = renderScholarHistoryChips;
  global.toggleScholarAbstract = toggleScholarAbstract;
  global.toggleScholarMoreAuthors = toggleScholarMoreAuthors;
  global.fetchScholarCardAbstract = fetchScholarCardAbstract;
  global.openScholarCiteModal = openScholarCiteModal;
  global.switchScholarCiteFormat = switchScholarCiteFormat;
  global.enrichActiveCiteWithCrossref = enrichActiveCiteWithCrossref;
  global.copyActiveScholarCitation = copyActiveScholarCitation;
  global.openScholarAuthorProfile = openScholarAuthorProfile;
  global.switchScholarAuthorWorksTab = switchScholarAuthorWorksTab;
  global.handleToggleSaveScholarWork = handleToggleSaveScholarWork;
  global.openScholarLibraryDrawer = openScholarLibraryDrawer;
  global.closeScholarDrawer = closeScholarDrawer;
  global.onScholarLibrarySearch = onScholarLibrarySearch;
  global.saveScholarLibraryNote = saveScholarLibraryNote;
  global.exportScholarLibraryFile = exportScholarLibraryFile;
  global.renderScholarLibraryDrawer = renderScholarLibraryDrawer;
  global.initScholarSearchTab = initScholarSearchTab;
})(typeof window !== "undefined" ? window : globalThis);
