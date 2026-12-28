// ============================================================================
// Pro Research Calendar — Modern Interactive Views, Direct Manipulation,
// Floating Popover, Comprehensive Event Modal, Sidebar & Keyboard Shortcuts (v359)
// Preserves warm ivory/cream/terracotta Academic Amber design system.
// ============================================================================

(function (global) {
  "use strict";

  const UI_STATE = {
    miniYear: null,
    miniMonth: null,
    activePopoverEventId: null,
    activePopoverOccDate: null,
    modalChecklist: [],
    modalTags: [],
    modalCollaborators: [],
    dragCreate: null,     // { kind: "month"|"timegrid", startIso, endIso, startMin, endMin, dayIso }
    dragMove: null,       // { kind: "month"|"timegrid", eventId, origStartIso, origEndIso, origStartMin, origEndMin, dayDelta, minDelta, moved }
    dragResize: null,     // { kind: "month"|"timegrid", eventId, origEndIso, origEndMin, curEndIso, curEndMin, moved }
    hasScrolledTimegrid: false,
    nowLineTimer: null,
    didInitialAutoSync: false
  };

  const PRIORITY_META = {
    Urgent: { label: "Urgent", color: "#b91c1c", bg: "#fee2e2", border: "#fca5a5", icon: "!" },
    High:   { label: "High",   color: "#c2410c", bg: "#ffedd5", border: "#fdba74", icon: "▲" },
    Medium: { label: "Medium", color: "#a16207", bg: "#fef9c3", border: "#fde047", icon: "●" },
    Low:    { label: "Low",    color: "#475569", bg: "#f1f5f9", border: "#cbd5e1", icon: "▽" }
  };

  const STATUS_META = {
    Planned:       { label: "Planned",     cls: "badge-blue" },
    "In Progress": { label: "In Progress", cls: "badge-amber" },
    Completed:     { label: "Completed",   cls: "badge-green" },
    Postponed:     { label: "Postponed",   cls: "badge-purple" },
    Cancelled:     { label: "Cancelled",   cls: "badge-slate" }
  };

  const RSVP_META = {
    accepted:    { label: "Accepted",     color: "#15803d", bg: "#dcfce7", icon: "✓" },
    tentative:   { label: "Tentative",    color: "#a16207", bg: "#fef9c3", icon: "?" },
    declined:    { label: "Declined",     color: "#b91c1c", bg: "#fee2e2", icon: "✕" },
    needsAction: { label: "Needs action", color: "#475569", bg: "#f1f5f9", icon: "…" }
  };

  function _U() { return global.CalDateUtils; }
  function _C() { return global.CalCategories; }
  function _G() { return global.CalendarGcalSync; }
  function _esc(s) { return _U().escapeHtml(s); }

  function _canEditEvent(ev) {
    if (!global.STATE?.auth?.isLoggedIn) return false;
    const isAdmin = typeof global.isStrictAdminSession === "function" && global.isStrictAdminSession();
    if (isAdmin) return true;
    if (!ev) return true;
    return !ev._sharedFromAdmin && !ev._isParticipantSync;
  }

  function _ensureScheduleNormalized() {
    if (!global.STATE || !Array.isArray(global.STATE.schedule)) return [];
    const U = _U();
    let changed = false;
    for (let i = 0; i < global.STATE.schedule.length; i++) {
      const raw = global.STATE.schedule[i];
      if (!raw) continue;
      if (raw.all_day === undefined || !raw.priority || raw.status === "Scheduled") {
        global.STATE.schedule[i] = U.normalizeEvent(raw);
        changed = true;
      }
    }
    return global.STATE.schedule;
  }

  function _persistEventChange(ev, activityVerb, activityDetail, { pushGcal = true, isDelete = false } = {}) {
    if (typeof global.recordUserActivity === "function") {
      global.recordUserActivity("Calendar", activityVerb, activityDetail);
    }
    if (!isDelete && typeof global.isStrictAdminSession === "function" && global.isStrictAdminSession() && typeof global.syncEventToParticipantsWorkspaces === "function") {
      global.syncEventToParticipantsWorkspaces(ev, { deleted: false });
    }
    if (typeof global.saveStaticDb === "function") global.saveStaticDb();
    if (typeof global.applyActiveWorkspaceData === "function") global.applyActiveWorkspaceData();
    renderProCalendar();
    if (typeof global.renderScheduleList === "function") global.renderScheduleList();
    if (typeof global.renderDashboardSchedule === "function") global.renderDashboardSchedule();

    if (pushGcal && _G() && global.STATE?.auth?.isLoggedIn) {
      if (isDelete && ev.googleEventId) {
        _G().deleteEventFromGoogle(ev, { silent: true });
      } else if (!isDelete && (ev.syncedWithGoogle || ev.googleEventId || ev._syncToGoogleRequested)) {
        _G().pushEventToGoogle(ev, { targetCalendarId: ev.googleCalendarId || null, silent: true }).then((res) => {
          if (res && res.synced && typeof global.saveStaticDb === "function") {
            global.saveStaticDb({ skipCloudPush: true });
            renderSyncHeaderStatus();
          }
        });
      }
    }
  }

  // ---------- Header Sync Status & Incremental OAuth Banner ----------

  function renderSyncHeaderStatus() {
    const U = _U();
    const G = _G();
    const tzEl = document.getElementById("cal-tz-pill");
    if (tzEl) tzEl.textContent = U.getTimezoneShortLabel();

    const emailEl = document.getElementById("calendar-active-email-label");
    if (emailEl && G) emailEl.textContent = G.getActiveGoogleEmail() || "Not connected";

    const badge = document.getElementById("cal-sync-status-badge");
    const info = G ? G.getSyncStatusInfo() : { label: "Sync ready", tone: "neutral", authMode: "signed_out", pendingCount: 0 };
    if (badge) {
      badge.textContent = info.label;
      badge.className = `cal-header-pill is-status is-tone-${info.tone}`;
    }

    const banner = document.getElementById("cal-gcal-auth-banner");
    if (banner) {
      if (info.authMode === "readonly_only") {
        banner.style.display = "flex";
        banner.innerHTML = `
          <div class="cal-auth-banner-text">
            <strong>Read-only Google Calendar connected</strong> (${_esc(info.email)}) — Grant write permission to automatically create, drag, resize &amp; delete events in Google Calendar.
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="calProGrantWriteAccess()">Grant Write Access to Sync</button>
        `;
      } else if (info.authMode === "expired" || (info.pendingCount > 0 && info.authMode !== "signed_out" && info.authMode !== "write_ready")) {
        banner.style.display = "flex";
        banner.innerHTML = `
          <div class="cal-auth-banner-text">
            <strong>Google Calendar authorization needed</strong>${info.pendingCount > 0 ? ` · ${info.pendingCount} local change(s) queued safely and ready to push.` : " · Reconnect to resume two-way sync without losing local edits."}
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="calProGrantWriteAccess()">${info.authMode === "expired" ? "Reconnect Google" : "Grant Write Access to Sync"}</button>
        `;
      } else if (info.pendingCount > 0 && info.online) {
        banner.style.display = "flex";
        banner.innerHTML = `
          <div class="cal-auth-banner-text">
            <strong>${info.pendingCount} pending local calendar change(s)</strong> waiting to sync with Google Calendar.
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="syncWithGoogleCalendarApi()">Sync Pending Now</button>
        `;
      } else {
        banner.style.display = "none";
      }
    }
  }

  async function calProGrantWriteAccess() {
    const G = _G();
    if (!G) return;
    try {
      await G.requestWriteAccessIncremental({ silent: false });
      renderSyncHeaderStatus();
      renderProSidebar();
      renderProCalendar();
    } catch (err) {
      if (err && err.message === "access_denied" && typeof global.openGoogleCalendarVerificationHelperModal === "function") {
        global.openGoogleCalendarVerificationHelperModal(G.getActiveGoogleEmail(), "access_denied");
      } else if (typeof global.showToast === "function") {
        global.showToast("Google Calendar authorization: " + (err?.message || err), "warn");
      }
    }
  }
  global.calProGrantWriteAccess = calProGrantWriteAccess;

  // ---------- Unified Filtering (Search + Category + Status + Priority + Calendar Source) ----------

  function getFilteredProEvents() {
    const all = _ensureScheduleNormalized();
    const C = _C();
    const U = _U();
    const settings = C.getSettings();
    const q = (document.getElementById("cal-search-input")?.value || "").toLowerCase().trim();
    const catFilter = document.getElementById("cal-category-filter")?.value || "ALL";
    const statusFilter = document.getElementById("cal-status-filter")?.value || "ALL";
    const priorityFilter = document.getElementById("cal-priority-filter")?.value || "ALL";
    const sourceFilter = document.getElementById("cal-source-filter")?.value || "ALL";

    return all.filter(rawEv => {
      const ev = U.normalizeEvent(rawEv);
      if (!ev) return false;

      // Sidebar hidden category toggle
      if (catFilter === "ALL" && C.isCategoryHidden(ev.event_type || "")) return false;

      // Sidebar Google Calendar visibility checkboxes
      const calSrcId = ev.googleCalendarId || (ev.syncedWithGoogle ? (ev.googleCalendarName || "primary") : "__LOCAL__");
      if (Array.isArray(settings.visibleCalendarIds) && sourceFilter === "ALL") {
        if (!settings.visibleCalendarIds.includes(calSrcId) && !settings.visibleCalendarIds.includes("__ALL__")) {
          // Only hide if this calendar ID is known in settings
          const knownIds = new Set(["__LOCAL__", ...(settings.googleCalendars || []).map(c => c.id), ..._collectDynamicCalendarSources(all).map(s => s.id)]);
          if (knownIds.has(calSrcId)) return false;
        }
      }

      if (catFilter !== "ALL") {
        if (catFilter === "__GCAL__") {
          if (!ev.syncedWithGoogle && !ev.googleEventId) return false;
        } else if ((ev.event_type || "").toLowerCase() !== catFilter.toLowerCase()) {
          return false;
        }
      }
      if (statusFilter !== "ALL" && ev.status !== statusFilter) return false;
      if (priorityFilter !== "ALL" && ev.priority !== priorityFilter) return false;
      if (sourceFilter !== "ALL") {
        if (sourceFilter === "__LOCAL__" && (ev.syncedWithGoogle || ev.googleEventId)) return false;
        if (sourceFilter !== "__LOCAL__" && calSrcId !== sourceFilter && ev.googleCalendarName !== sourceFilter) return false;
      }

      if (q) {
        const partTxt = typeof global.formatEventParticipantsSummary === "function" ? global.formatEventParticipantsSummary(ev) : "";
        const collabTxt = (ev.collaborators || []).map(c => `${c.name} ${c.email} ${c.role}`).join(" ");
        const tagsTxt = (ev.tags || []).map(t => `#${t} ${t}`).join(" ");
        const hay = `${ev.title || ""} ${ev.event_type || ""} ${ev.instrument_or_location || ""} ${ev.description || ""} ${ev.googleCalendarName || ""} ${partTxt} ${collabTxt} ${tagsTxt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function _collectDynamicCalendarSources(eventsList) {
    const C = _C();
    const settings = C.getSettings();
    const map = new Map();
    map.set("__LOCAL__", { id: "__LOCAL__", summary: "Local Research Calendar", backgroundColor: "#b45309", writable: true, isLocal: true });
    (settings.googleCalendars || []).forEach(c => {
      map.set(c.id, { ...c, isLocal: false });
    });
    (eventsList || []).forEach(ev => {
      if (ev && (ev.syncedWithGoogle || ev.googleEventId)) {
        const id = ev.googleCalendarId || ev.googleCalendarName || "primary";
        if (!map.has(id)) {
          map.set(id, {
            id,
            summary: ev.googleCalendarName || "Google Calendar",
            backgroundColor: ev.googleCalendarColor || "#0369a1",
            writable: id === "primary",
            isLocal: false
          });
        }
      }
    });
    return Array.from(map.values());
  }

  function _syncFilterDropdowns() {
    const C = _C();
    const cats = C.loadCategories();
    const catSel = document.getElementById("cal-category-filter");
    if (catSel) {
      const prev = catSel.value || "ALL";
      let html = `<option value="ALL">All categories</option>`;
      cats.forEach(c => {
        html += `<option value="${_esc(c.name)}"${prev === c.name ? " selected" : ""}>${_esc(c.name)}</option>`;
      });
      html += `<option value="__GCAL__"${prev === "__GCAL__" ? " selected" : ""}>Google Calendar synced</option>`;
      catSel.innerHTML = html;
    }

    const srcSel = document.getElementById("cal-source-filter");
    if (srcSel) {
      const prev = srcSel.value || "ALL";
      const sources = _collectDynamicCalendarSources(global.STATE?.schedule || []);
      let html = `<option value="ALL">All calendars</option>`;
      sources.forEach(s => {
        html += `<option value="${_esc(s.id)}"${prev === s.id ? " selected" : ""}>${_esc(s.summary)}</option>`;
      });
      srcSel.innerHTML = html;
    }
  }

  // ---------- Collapsible Left Sidebar (Mini Month + Calendars + Categories + Upcoming Focus) ----------

  function toggleCalProSidebar() {
    const C = _C();
    const next = !C.getSettings().sidebarCollapsed;
    C.updateSettings({ sidebarCollapsed: next });
    _applySidebarCollapseState();
  }
  global.toggleCalProSidebar = toggleCalProSidebar;

  function _applySidebarCollapseState() {
    const collapsed = Boolean(_C().getSettings().sidebarCollapsed);
    const shell = document.getElementById("cal-pro-shell");
    const btn = document.getElementById("btn-cal-sidebar-toggle");
    if (shell) shell.classList.toggle("sidebar-collapsed", collapsed);
    if (btn) btn.classList.toggle("active", !collapsed);
  }

  function stepMiniMonth(delta) {
    if (UI_STATE.miniYear === null) {
      UI_STATE.miniYear = global.STATE.calendarYear;
      UI_STATE.miniMonth = global.STATE.calendarMonth;
    }
    let m = UI_STATE.miniMonth + delta;
    let y = UI_STATE.miniYear;
    if (m < 0) { m = 11; y--; }
    else if (m > 11) { m = 0; y++; }
    UI_STATE.miniYear = y;
    UI_STATE.miniMonth = m;
    renderProSidebar();
  }
  global.stepMiniMonth = stepMiniMonth;

  function toggleSidebarCalendarSource(calId) {
    const allIds = _collectDynamicCalendarSources(global.STATE?.schedule || []).map(c => c.id);
    _C().toggleCalendarVisible(calId, allIds);
    renderProSidebar();
    renderProCalendar();
  }
  global.toggleSidebarCalendarSource = toggleSidebarCalendarSource;

  function toggleSidebarCategory(catName) {
    _C().toggleCategoryVisibility(catName);
    renderProSidebar();
    renderProCalendar();
  }
  global.toggleSidebarCategory = toggleSidebarCategory;

  function renderProSidebar() {
    const host = document.getElementById("cal-pro-sidebar");
    if (!host) return;
    _applySidebarCollapseState();

    const U = _U();
    const C = _C();
    const todayIso = U.getTodayIso();
    const focusIso = global.getCalendarFocusDateIso ? global.getCalendarFocusDateIso() : todayIso;
    const my = UI_STATE.miniYear !== null ? UI_STATE.miniYear : (global.STATE?.calendarYear ?? new Date().getFullYear());
    const mm = UI_STATE.miniMonth !== null ? UI_STATE.miniMonth : (global.STATE?.calendarMonth ?? new Date().getMonth());

    const allEvents = _ensureScheduleNormalized();
    const mStart = `${my}-${U.pad2(mm + 1)}-01`;
    const mEnd = `${my}-${U.pad2(mm + 1)}-${U.pad2(new Date(my, mm + 1, 0).getDate())}`;
    const expandedMini = U.expandEventsForRange(allEvents, U.addDaysIso(mStart, -7), U.addDaysIso(mEnd, 7));
    const eventDaySet = new Set();
    expandedMini.forEach(ev => {
      U.datesInRange(ev.start_date, ev.end_date, 45).forEach(d => eventDaySet.add(d));
    });

    // 1. Mini Month Grid
    const firstDow = new Date(my, mm, 1).getDay();
    const daysInMon = new Date(my, mm + 1, 0).getDate();
    const totalMini = Math.ceil((firstDow + daysInMon) / 7) * 7;
    const gridStart = U.addDaysIso(mStart, -firstDow);
    let miniCells = U.WEEKDAY_SHORT.map(d => `<div class="cal-mini-dow">${d[0]}</div>`).join("");
    for (let i = 0; i < totalMini; i++) {
      const iso = U.addDaysIso(gridStart, i);
      const dObj = U.parseIsoDate(iso);
      const isOther = dObj.getMonth() !== mm;
      const isToday = iso === todayIso;
      const isSel = iso === focusIso;
      const hasEv = eventDaySet.has(iso);
      miniCells += `<button type="button" class="cal-mini-day ${isOther ? "other-month" : ""} ${isToday ? "is-today" : ""} ${isSel ? "is-selected" : ""} ${hasEv ? "has-ev" : ""}" onclick="calProJumpToDate('${iso}')">${dObj.getDate()}</button>`;
    }

    // 2. Google Calendars & Local Sources
    const sources = _collectDynamicCalendarSources(allEvents);
    const settings = C.getSettings();
    const calsHtml = sources.map(s => {
      const checked = C.isCalendarVisible(s.id);
      const isDefaultTarget = !s.isLocal && settings.defaultTargetCalendarId === s.id;
      return `
        <label class="cal-side-check-row" title="${_esc(s.summary)}">
          <input type="checkbox" ${checked ? "checked" : ""} onchange="toggleSidebarCalendarSource('${_esc(s.id)}')" />
          <span class="cal-side-swatch" style="background:${_esc(s.backgroundColor || "#0369a1")};"></span>
          <span class="cal-side-check-label">${_esc(s.summary)}</span>
          ${isDefaultTarget ? `<span class="cal-side-default-tag">Default</span>` : ""}
        </label>
      `;
    }).join("");

    // 3. Work Categories
    const cats = C.loadCategories();
    const catsHtml = cats.map(c => {
      const visible = !C.isCategoryHidden(c.name);
      return `
        <label class="cal-side-check-row" title="${_esc(c.name)}">
          <input type="checkbox" ${visible ? "checked" : ""} onchange="toggleSidebarCategory('${_esc(c.name).replace(/'/g, "\\'")}')" />
          <span class="cal-side-swatch" style="background:${_esc(c.color)};"></span>
          <span class="cal-side-check-label">${_esc(c.name)}</span>
        </label>
      `;
    }).join("");

    // 4. Today's Focus & Upcoming Deadlines (next 14 days)
    const horizonEnd = U.addDaysIso(todayIso, 14);
    const upcomingExpanded = U.expandEventsForRange(allEvents, todayIso, horizonEnd)
      .filter(ev => ev.status !== "Cancelled")
      .sort((a, b) => {
        const aToday = (a.start_date <= todayIso && a.end_date >= todayIso) ? 0 : 1;
        const bToday = (b.start_date <= todayIso && b.end_date >= todayIso) ? 0 : 1;
        if (aToday !== bToday) return aToday - bToday;
        const aDead = (a.event_type === "Deadline" || a.priority === "Urgent") ? 0 : 1;
        const bDead = (b.event_type === "Deadline" || b.priority === "Urgent") ? 0 : 1;
        if (aDead !== bDead) return aDead - bDead;
        return String(a.start_date).localeCompare(String(b.start_date)) || U.parseTimeToMinutes(a.start_time) - U.parseTimeToMinutes(b.start_time);
      })
      .slice(0, 6);

    const focusHtml = upcomingExpanded.length === 0
      ? `<div class="cal-side-empty">No upcoming deadlines or events in the next 14 days.</div>`
      : upcomingExpanded.map(ev => {
          const vis = C.resolveEventVisual(ev);
          const isToday = ev.start_date <= todayIso && ev.end_date >= todayIso;
          const isDone = ev.status === "Completed";
          return `
            <div class="cal-focus-item ${isDone ? "is-done" : ""}" style="border-left-color:${_esc(vis.color)};">
              <input type="checkbox" class="cal-focus-cb" ${isDone ? "checked" : ""} onclick="event.stopPropagation(); calProToggleComplete(${ev.id})" title="Mark complete" />
              <div class="cal-focus-body" onclick="calProOpenPopover(event, ${ev.id}, '${_esc(ev.start_date)}')">
                <div class="cal-focus-title">${_esc(ev.title)}</div>
                <div class="cal-focus-meta">
                  ${isToday ? `<strong style="color:var(--primary);">Today</strong>` : _esc(ev.start_date.slice(5))}
                  · ${ev.all_day ? "All day" : _esc(ev.start_time || "09:00")}
                  ${ev.priority === "Urgent" || ev.event_type === "Deadline" ? ` · <span style="color:#b91c1c; font-weight:700;">${ev.event_type === "Deadline" ? "Deadline" : "Urgent"}</span>` : ""}
                </div>
              </div>
            </div>
          `;
        }).join("");

    host.innerHTML = `
      <div class="cal-side-card">
        <div class="cal-side-mini-head">
          <button type="button" class="cal-mini-nav-btn" onclick="stepMiniMonth(-1)" title="Previous month">◀</button>
          <span class="cal-side-mini-title">${U.SHORT_MONTH_NAMES[mm]} ${my}</span>
          <button type="button" class="cal-mini-nav-btn" onclick="stepMiniMonth(1)" title="Next month">▶</button>
        </div>
        <div class="cal-mini-grid">${miniCells}</div>
      </div>

      <div class="cal-side-card">
        <div class="cal-side-sec-head">
          <span>Calendars</span>
          <button type="button" class="cal-side-link-btn" onclick="openCalSyncSettingsModal()">Settings</button>
        </div>
        <div class="cal-side-list">${calsHtml}</div>
      </div>

      <div class="cal-side-card">
        <div class="cal-side-sec-head">
          <span>Work categories</span>
          <button type="button" class="cal-side-link-btn" onclick="openCalCategoryManagerModal()">Manage</button>
        </div>
        <div class="cal-side-list">${catsHtml}</div>
      </div>

      <div class="cal-side-card">
        <div class="cal-side-sec-head">
          <span>Today &amp; upcoming</span>
          <span class="cal-side-count">${upcomingExpanded.length}</span>
        </div>
        <div class="cal-focus-list">${focusHtml}</div>
      </div>
    `;
  }

  function calProJumpToDate(iso) {
    if (typeof global.setCalendarFocusDateIso === "function") global.setCalendarFocusDateIso(iso);
    const d = _U().parseIsoDate(iso);
    UI_STATE.miniYear = d.getFullYear();
    UI_STATE.miniMonth = d.getMonth();
    renderProCalendar();
    renderProSidebar();
  }
  global.calProJumpToDate = calProJumpToDate;

  // ---------- Main Calendar Renderer (Month / Week / Day / Agenda) ----------

  function renderProCalendar() {
    const stage = document.getElementById("calendar-view-stage");
    const titleEl = document.getElementById("cal-month-title");
    if (!stage || !titleEl) return;

    const U = _U();
    const mode = typeof global.getCalendarViewMode === "function" ? global.getCalendarViewMode() : "month";
    const todayIso = U.getTodayIso();
    const focusIso = typeof global.getCalendarFocusDateIso === "function" ? global.getCalendarFocusDateIso() : todayIso;
    const focusDate = U.parseIsoDate(focusIso);

    if (UI_STATE.miniYear === null) {
      UI_STATE.miniYear = global.STATE.calendarYear;
      UI_STATE.miniMonth = global.STATE.calendarMonth;
    }

    ["month", "week", "day", "agenda"].forEach(m => {
      const btn = document.getElementById(`btn-cal-mode-${m}`);
      if (btn) btn.classList.toggle("active", m === mode);
    });

    _syncFilterDropdowns();
    renderSyncHeaderStatus();
    renderProSidebar();

    const filtered = getFilteredProEvents();
    const countBadge = document.getElementById("cal-active-count-label");

    if (mode === "month") {
      _renderProMonthView(stage, titleEl, countBadge, filtered, todayIso);
    } else if (mode === "week") {
      _renderProWeekView(stage, titleEl, countBadge, focusDate, filtered, todayIso);
    } else if (mode === "day") {
      _renderProDayView(stage, titleEl, countBadge, focusDate, focusIso, filtered, todayIso);
    } else {
      _renderProAgendaView(stage, titleEl, countBadge, filtered, todayIso);
    }

    // Bind pointer interactions for drag-create, drag-move, and resize
    _bindStageDirectManipulation(stage, mode);
    _ensureNowLineTicker();
  }

  function _eventPriorityIndicatorHtml(ev) {
    if (ev.priority === "Urgent") return `<span class="cal-pri-dot is-urgent" title="Urgent priority"></span>`;
    if (ev.priority === "High") return `<span class="cal-pri-dot is-high" title="High priority"></span>`;
    return "";
  }

  function _eventMiniBadgesHtml(ev) {
    let out = "";
    if (ev.rrule) out += `<span class="cal-ev-ico" title="${_esc(_U().describeRRule(ev.rrule))}">↻</span>`;
    if (ev.checklist && ev.checklist.length) {
      const done = ev.checklist.filter(c => c.done).length;
      out += `<span class="cal-ev-chk-mini" title="Checklist ${done}/${ev.checklist.length}">✓${done}/${ev.checklist.length}</span>`;
    }
    return out;
  }

  // ---------- 1. Upgraded Month View (Continuous Spanning Horizontal Bars + +N more Popover) ----------

  function _renderProMonthView(stage, titleEl, countBadge, filteredEvents, todayIso) {
    const U = _U();
    const C = _C();
    const year = global.STATE.calendarYear;
    const month = global.STATE.calendarMonth;
    titleEl.textContent = `${U.MONTH_NAMES[month]} ${year}`;

    const monthStart = `${year}-${U.pad2(month + 1)}-01`;
    const monthEnd = `${year}-${U.pad2(month + 1)}-${U.pad2(new Date(year, month + 1, 0).getDate())}`;
    const expanded = U.expandEventsForRange(filteredEvents, U.addDaysIso(monthStart, -7), U.addDaysIso(monthEnd, 7));
    const weeks = U.buildMonthWeeksLayout(year, month, expanded);

    const visibleIds = new Set();
    expanded.forEach(ev => {
      if (ev.end_date >= monthStart && ev.start_date <= monthEnd) visibleIds.add(ev.id);
    });
    if (countBadge) countBadge.textContent = `${visibleIds.size} event${visibleIds.size === 1 ? "" : "s"} in ${U.SHORT_MONTH_NAMES[month]}`;

    const MAX_SPAN_LANES = 3;
    const MAX_TOTAL_ROWS = 4;

    const weeksHtml = weeks.map((wk, wIdx) => {
      const visibleSpanLanes = wk.lanes.slice(0, MAX_SPAN_LANES);
      const hiddenSpanCounts = [0, 0, 0, 0, 0, 0, 0];
      wk.lanes.slice(MAX_SPAN_LANES).forEach(lane => {
        lane.forEach(seg => {
          for (let c = seg.startCol; c <= seg.endCol; c++) hiddenSpanCounts[c]++;
        });
      });

      // Background day cells (handles click, drag-create range, drop target)
      const bgCellsHtml = wk.days.map(day => {
        const isToday = day.iso === todayIso;
        return `
          <div class="cal-m2-bg-cell ${day.isOtherMonth ? "other-month" : ""} ${day.isWeekend ? "is-weekend" : ""} ${isToday ? "is-today" : ""}"
               data-iso="${day.iso}">
            <div class="cal-m2-cell-head">
              <button type="button" class="cal-m-day-btn" onclick="event.stopPropagation(); jumpCalendarToDay('${day.iso}')" title="Open Day View (${day.iso})">${day.dayNum}</button>
              <button type="button" class="cal-m-add-hint admin-only" onclick="event.stopPropagation(); openScheduleModalForDate('${day.iso}')" title="Add event on ${day.iso}">+</button>
            </div>
          </div>
        `;
      }).join("");

      // Continuous horizontal spanning bars layer
      const spanBarsHtml = visibleSpanLanes.map((lane, laneIdx) => {
        return lane.map(seg => {
          const ev = seg.ev;
          const vis = C.resolveEventVisual(ev);
          const doneCls = ev.status === "Completed" ? "is-done" : (ev.status === "Cancelled" ? "is-cancelled" : "");
          const canEdit = _canEditEvent(ev);
          const spanLabel = (!ev.all_day && !seg.continuesLeft && ev.start_time) ? `<span class="cal-bar-time">${_esc(ev.start_time)}</span> ` : "";
          return `
            <div class="cal-span-bar ${doneCls} ${seg.continuesLeft ? "cont-left" : ""} ${seg.continuesRight ? "cont-right" : ""}"
                 style="grid-column:${seg.startCol + 1} / span ${seg.span}; grid-row:${laneIdx + 1}; background:${vis.bg}; border-color:${vis.border}; border-left-color:${vis.color}; color:#1f1712;"
                 data-event-id="${ev.id}" data-occ-date="${ev.start_date}" data-draggable="${canEdit ? "1" : "0"}"
                 onclick="event.stopPropagation(); calProOpenPopover(event, ${ev.id}, '${ev.start_date}')"
                 title="${_esc(`${ev.title} · ${U.formatEventTimeSummary(ev)}`)}">
              ${_eventPriorityIndicatorHtml(ev)}
              <span class="cal-span-bar-txt">${spanLabel}${_esc(ev.title)}</span>
              ${_eventMiniBadgesHtml(ev)}
              ${(canEdit && !seg.continuesRight && !ev._isRecurrenceInstance) ? `<span class="cal-span-resize-handle" data-resize-month="${ev.id}" title="Drag to resize multi-day duration"></span>` : ""}
            </div>
          `;
        }).join("");
      }).join("");

      // Timed events + "+N more" per day column below the spanning bars
      const timedColsHtml = wk.days.map((day, colIdx) => {
        const spanLanesUsedHere = visibleSpanLanes.reduce((acc, lane) =>
          acc + (lane.some(seg => seg.startCol <= colIdx && seg.endCol >= colIdx) ? 1 : 0), 0
        );
        const remainingSlots = Math.max(1, MAX_TOTAL_ROWS - visibleSpanLanes.length);
        const timed = wk.timedByCol[colIdx] || [];
        const shownTimed = timed.slice(0, remainingSlots);
        const hiddenTotal = hiddenSpanCounts[colIdx] + Math.max(0, timed.length - shownTimed.length);

        const timedHtml = shownTimed.map(ev => {
          const vis = C.resolveEventVisual(ev);
          const doneCls = ev.status === "Completed" ? "is-done" : (ev.status === "Cancelled" ? "is-cancelled" : "");
          const canEdit = _canEditEvent(ev);
          return `
            <div class="cal-timed-pill ${doneCls}"
                 style="border-left-color:${vis.color}; background:${vis.bg};"
                 data-event-id="${ev.id}" data-occ-date="${ev.start_date}" data-draggable="${canEdit ? "1" : "0"}"
                 onclick="event.stopPropagation(); calProOpenPopover(event, ${ev.id}, '${ev.start_date}')"
                 title="${_esc(`${ev.title} (${ev.start_time}–${ev.end_time})`)}">
              ${_eventPriorityIndicatorHtml(ev)}
              <span class="cal-timed-time">${_esc(ev.start_time || "")}</span>
              <span class="cal-timed-title">${_esc(ev.title)}</span>
              ${_eventMiniBadgesHtml(ev)}
            </div>
          `;
        }).join("");

        const moreHtml = hiddenTotal > 0
          ? `<button type="button" class="cal-m-more-btn" onclick="event.stopPropagation(); calProOpenDayMorePopover(event, '${day.iso}')">+${hiddenTotal} more</button>`
          : "";

        return `<div class="cal-m2-timed-col" data-iso="${day.iso}">${timedHtml}${moreHtml}</div>`;
      }).join("");

      return `
        <div class="cal-m2-week-row" data-week-idx="${wIdx}">
          <div class="cal-m2-bg-grid">${bgCellsHtml}</div>
          <div class="cal-m2-overlay">
            ${visibleSpanLanes.length ? `<div class="cal-m2-spans-grid">${spanBarsHtml}</div>` : ""}
            <div class="cal-m2-timed-grid">${timedColsHtml}</div>
          </div>
        </div>
      `;
    }).join("");

    stage.innerHTML = `
      <div class="cal-month-shell cal-m2-shell">
        <div class="cal-month-weekdays">
          ${U.WEEKDAY_SHORT.map((d, idx) => `<div class="cal-month-weekday ${(idx === 0 || idx === 6) ? "is-weekend" : ""}">${d}</div>`).join("")}
        </div>
        <div id="monthly-calendar-grid" class="cal-m2-weeks-wrap">${weeksHtml}</div>
      </div>
    `;
  }

  // ---------- 2. Full 24-Hour Week & Day Time-Blocking Views ----------

  function _layoutOverlapColumns(timedEvents) {
    const U = _U();
    const items = (timedEvents || []).map(ev => {
      const sMin = U.parseTimeToMinutes(ev.start_time, 9 * 60);
      let eMin = U.parseTimeToMinutes(ev.end_time, sMin + 60);
      if (eMin <= sMin) eMin = Math.min(24 * 60, sMin + 45);
      eMin = Math.min(24 * 60, Math.max(sMin + 20, eMin));
      return { ev, sMin, eMin, col: 0, totalCols: 1 };
    }).sort((a, b) => a.sMin - b.sMin || b.eMin - a.eMin);

    // Group connected overlapping clusters so non-overlapping events take full 100% width
    const clusters = [];
    let cur = null;
    for (const it of items) {
      if (!cur || it.sMin >= cur.maxEnd) {
        cur = { items: [it], maxEnd: it.eMin };
        clusters.push(cur);
      } else {
        cur.items.push(it);
        if (it.eMin > cur.maxEnd) cur.maxEnd = it.eMin;
      }
    }

    for (const cl of clusters) {
      const cols = [];
      for (const it of cl.items) {
        let placed = false;
        for (let c = 0; c < cols.length; c++) {
          if (cols[c][cols[c].length - 1].eMin <= it.sMin) {
            it.col = c;
            cols[c].push(it);
            placed = true;
            break;
          }
        }
        if (!placed) {
          it.col = cols.length;
          cols.push([it]);
        }
      }
      cl.items.forEach(it => { it.totalCols = cols.length; });
    }
    return items;
  }

  function _renderTimeGridBlocksHtml(timedEvents, isoDate, hourHeightPx) {
    const C = _C();
    const placed = _layoutOverlapColumns(timedEvents);
    return placed.map(({ ev, sMin, eMin, col, totalCols }) => {
      const topPx = (sMin / 60) * hourHeightPx;
      const heightPx = Math.max(22, ((eMin - sMin) / 60) * hourHeightPx - 2);
      const widthPct = 100 / totalCols;
      const leftPct = col * widthPct;
      const vis = C.resolveEventVisual(ev);
      const doneCls = ev.status === "Completed" ? "is-done" : (ev.status === "Cancelled" ? "is-cancelled" : "");
      const canEdit = _canEditEvent(ev);
      return `
        <div class="cal-tg2-block ${doneCls}"
             style="top:${topPx}px; height:${heightPx}px; left:calc(${leftPct}% + 2px); width:calc(${widthPct}% - 4px); background:${vis.bg}; border-color:${vis.border}; border-left-color:${vis.color};"
             data-event-id="${ev.id}" data-occ-date="${isoDate}" data-draggable="${canEdit ? "1" : "0"}"
             onclick="event.stopPropagation(); calProOpenPopover(event, ${ev.id}, '${isoDate}')"
             title="${_esc(`${ev.title} (${ev.start_time}–${ev.end_time})`)}">
          <div class="cal-tg2-block-title">
            ${_eventPriorityIndicatorHtml(ev)}
            <span class="cal-tg2-title-txt">${_esc(ev.title)}</span>
          </div>
          ${heightPx >= 34 ? `<div class="cal-tg2-block-sub">${_esc(ev.start_time)}–${_esc(ev.end_time)}${totalCols === 1 && ev.instrument_or_location ? ` · ${_esc(ev.instrument_or_location)}` : ""}${ev.rrule ? " · ↻" : ""}${ev.checklist?.length ? ` · ✓${ev.checklist.filter(c => c.done).length}/${ev.checklist.length}` : ""}</div>` : ""}
          ${(canEdit && !ev._isRecurrenceInstance) ? `<div class="cal-tg2-resize-handle" data-resize-tg="${ev.id}" title="Drag to resize duration"></div>` : ""}
        </div>
      `;
    }).join("");
  }

  function _renderAllDayBannerRow(days, expandedEvents, modeClass) {
    const U = _U();
    const C = _C();
    const weekStartIso = days[0].iso;
    const weekEndIso = days[days.length - 1].iso;
    const spans = [];
    for (const ev of expandedEvents) {
      if (ev.end_date < weekStartIso || ev.start_date > weekEndIso) continue;
      if (!ev.all_day && ev.end_date === ev.start_date) continue;
      const segS = ev.start_date < weekStartIso ? weekStartIso : ev.start_date;
      const segE = ev.end_date > weekEndIso ? weekEndIso : ev.end_date;
      const sCol = Math.max(0, Math.min(days.length - 1, U.diffDaysIso(weekStartIso, segS)));
      const eCol = Math.max(sCol, Math.min(days.length - 1, U.diffDaysIso(weekStartIso, segE)));
      spans.push({ ev, startCol: sCol, endCol: eCol, span: eCol - sCol + 1, continuesLeft: ev.start_date < weekStartIso, continuesRight: ev.end_date > weekEndIso });
    }
    spans.sort((a, b) => a.startCol - b.startCol || b.span - a.span);
    const lanes = [];
    spans.forEach(seg => {
      let placed = false;
      for (let l = 0; l < lanes.length; l++) {
        if (!lanes[l].some(x => !(seg.endCol < x.startCol || seg.startCol > x.endCol))) {
          seg.lane = l; lanes[l].push(seg); placed = true; break;
        }
      }
      if (!placed) { seg.lane = lanes.length; lanes.push([seg]); }
    });

    const barsHtml = lanes.flat().map(seg => {
      const ev = seg.ev;
      const vis = C.resolveEventVisual(ev);
      const doneCls = ev.status === "Completed" ? "is-done" : "";
      return `
        <div class="cal-span-bar ${doneCls} ${seg.continuesLeft ? "cont-left" : ""} ${seg.continuesRight ? "cont-right" : ""}"
             style="grid-column:${seg.startCol + 1} / span ${seg.span}; grid-row:${seg.lane + 1}; background:${vis.bg}; border-color:${vis.border}; border-left-color:${vis.color}; color:#1f1712;"
             onclick="event.stopPropagation(); calProOpenPopover(event, ${ev.id}, '${ev.start_date}')"
             title="${_esc(`${ev.title} · ${U.formatEventTimeSummary(ev)}`)}">
          ${_eventPriorityIndicatorHtml(ev)}
          <span class="cal-span-bar-txt">${_esc(ev.title)}</span>
          ${_eventMiniBadgesHtml(ev)}
        </div>
      `;
    }).join("");

    return `
      <div class="cal-tg2-allday-row ${modeClass}">
        <div class="cal-tg2-corner-allday">All day</div>
        <div class="cal-tg2-allday-lanes" style="grid-template-columns:repeat(${days.length}, minmax(0, 1fr));">
          ${barsHtml || `<div class="cal-tg2-allday-empty" style="grid-column:1 / -1;">No all-day or multi-day banners</div>`}
        </div>
      </div>
    `;
  }

  function _renderTimeGridShell(stage, days, expandedEvents, todayIso, modeClass) {
    const U = _U();
    const hourHeightPx = 54;
    const nowMin = U.getCurrentMinutesInTz();
    const nowTopPx = (nowMin / 60) * hourHeightPx;

    let hoursColHtml = "";
    for (let h = 0; h < 24; h++) {
      hoursColHtml += `<div class="cal-tg2-hour-label">${U.pad2(h)}:00</div>`;
    }

    const dayColsHtml = days.map(day => {
      const timed = expandedEvents.filter(ev => !ev.all_day && ev.start_date === day.iso && ev.end_date === day.iso);
      let slotsHtml = "";
      for (let h = 0; h < 24; h++) {
        slotsHtml += `<div class="cal-tg2-hour-slot" data-iso="${day.iso}" data-hour="${h}"></div>`;
      }
      const blocksHtml = _renderTimeGridBlocksHtml(timed, day.iso, hourHeightPx);
      const nowLineHtml = day.isToday
        ? `<div class="cal-tg2-now-line" data-now-line="1" style="top:${nowTopPx}px;" title="Current time (${U.minutesToTimeStr(nowMin)})"><span class="cal-tg2-now-dot"></span></div>`
        : "";
      return `
        <div class="cal-tg2-day-col ${day.isToday ? "is-today" : ""}" data-iso="${day.iso}" data-hour-height="${hourHeightPx}">
          ${slotsHtml}
          ${blocksHtml}
          ${nowLineHtml}
        </div>
      `;
    }).join("");

    stage.innerHTML = `
      <div class="cal-tg2-wrap" id="cal-tg2-scroll-wrap">
        <div class="cal-tg2-sticky-top">
          <div class="cal-tg2-head-row ${modeClass}">
            <div class="cal-tg2-corner">${_esc(U.getTimezoneShortLabel().split(" ")[0])}</div>
            ${days.map(day => `
              <div class="cal-tg2-day-hdr ${day.isToday ? "is-today" : ""}" onclick="jumpCalendarToDay('${day.iso}')" title="Open Day View (${day.iso})">
                <div class="cal-tg-day-dow">${U.WEEKDAY_SHORT[day.date.getDay()]}</div>
                <div class="cal-tg-day-num">${day.date.getDate()}</div>
              </div>
            `).join("")}
          </div>
          ${_renderAllDayBannerRow(days, expandedEvents, modeClass)}
        </div>
        <div class="cal-tg2-body ${modeClass}" id="monthly-calendar-grid" style="height:${24 * hourHeightPx}px;">
          <div class="cal-tg2-hours-col">${hoursColHtml}</div>
          ${dayColsHtml}
        </div>
      </div>
    `;

    // Auto-scroll to 07:30 on first open so workday hours are immediately visible
    const wrap = document.getElementById("cal-tg2-scroll-wrap");
    if (wrap && !UI_STATE.hasScrolledTimegrid) {
      wrap.scrollTop = Math.round(7.5 * hourHeightPx);
      UI_STATE.hasScrolledTimegrid = true;
    }
  }

  function _renderProWeekView(stage, titleEl, countBadge, focusDate, filteredEvents, todayIso) {
    const U = _U();
    const startOfWeek = new Date(focusDate.getFullYear(), focusDate.getMonth(), focusDate.getDate() - focusDate.getDay());
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + i);
      const iso = U.formatIsoDate(d);
      days.push({ date: d, iso, isToday: iso === todayIso });
    }
    const first = days[0].date, last = days[6].date;
    titleEl.textContent = first.getMonth() === last.getMonth()
      ? `${U.SHORT_MONTH_NAMES[first.getMonth()]} ${first.getDate()} – ${last.getDate()}, ${first.getFullYear()}`
      : `${U.SHORT_MONTH_NAMES[first.getMonth()]} ${first.getDate()} – ${U.SHORT_MONTH_NAMES[last.getMonth()]} ${last.getDate()}, ${last.getFullYear()}`;

    const expanded = U.expandEventsForRange(filteredEvents, days[0].iso, days[6].iso);
    const uniq = new Set(expanded.map(e => e.id));
    if (countBadge) countBadge.textContent = `${uniq.size} event${uniq.size === 1 ? "" : "s"} this week`;
    _renderTimeGridShell(stage, days, expanded, todayIso, "mode-week");
  }

  function _renderProDayView(stage, titleEl, countBadge, focusDate, focusIso, filteredEvents, todayIso) {
    const U = _U();
    const isToday = focusIso === todayIso;
    titleEl.textContent = `${U.WEEKDAY_FULL[focusDate.getDay()]}, ${U.SHORT_MONTH_NAMES[focusDate.getMonth()]} ${focusDate.getDate()}, ${focusDate.getFullYear()}${isToday ? " (Today)" : ""}`;
    const expanded = U.expandEventsForRange(filteredEvents, focusIso, focusIso);
    if (countBadge) countBadge.textContent = `${expanded.length} event${expanded.length === 1 ? "" : "s"} on ${focusIso}`;
    _renderTimeGridShell(stage, [{ date: focusDate, iso: focusIso, isToday }], expanded, todayIso, "mode-day");
  }

  // ---------- 3. Upgraded Agenda / Timeline View ----------

  function _renderProAgendaView(stage, titleEl, countBadge, filteredEvents, todayIso) {
    const U = _U();
    const C = _C();
    const year = global.STATE.calendarYear;
    const month = global.STATE.calendarMonth;
    const monthStart = `${year}-${U.pad2(month + 1)}-01`;
    const monthEnd = `${year}-${U.pad2(month + 1)}-${U.pad2(new Date(year, month + 1, 0).getDate())}`;
    titleEl.textContent = `Agenda · ${U.MONTH_NAMES[month]} ${year}`;

    const expanded = U.expandEventsForRange(filteredEvents, monthStart, monthEnd);
    const byDate = {};
    expanded.forEach(ev => {
      const days = U.datesInRange(ev.start_date < monthStart ? monthStart : ev.start_date, ev.end_date > monthEnd ? monthEnd : ev.end_date, 60);
      days.forEach(iso => {
        if (!byDate[iso]) byDate[iso] = [];
        byDate[iso].push(ev);
      });
    });

    const dates = Object.keys(byDate).sort();
    const uniqIds = new Set(expanded.map(e => e.id));
    if (countBadge) countBadge.textContent = `${uniqIds.size} event${uniqIds.size === 1 ? "" : "s"} in ${U.SHORT_MONTH_NAMES[month]}`;

    if (!dates.length) {
      stage.innerHTML = `
        <div id="monthly-calendar-grid" class="cal-empty-state">
          <div style="font-weight:700; color:#3d2b1f; margin-bottom:4px;">No events scheduled in ${U.MONTH_NAMES[month]} ${year}</div>
          <div style="font-size:12.5px;">Navigate to another month, adjust filters, or press <strong>N</strong> / click <strong>+ Add Event</strong>.</div>
        </div>
      `;
      return;
    }

    stage.innerHTML = `
      <div id="monthly-calendar-grid" class="cal-agenda-list">
        ${dates.map(iso => {
          const dObj = U.parseIsoDate(iso);
          const isToday = iso === todayIso;
          const evs = byDate[iso].sort((a, b) => {
            if (Boolean(a.all_day) !== Boolean(b.all_day)) return a.all_day ? -1 : 1;
            return U.parseTimeToMinutes(a.start_time) - U.parseTimeToMinutes(b.start_time);
          });
          return `
            <div class="cal-agenda-day-group">
              <div class="cal-agenda-day-header ${isToday ? "is-today" : ""}">
                <span style="cursor:pointer;" onclick="jumpCalendarToDay('${iso}')">
                  ${U.WEEKDAY_FULL[dObj.getDay()]}, ${U.SHORT_MONTH_NAMES[dObj.getMonth()]} ${dObj.getDate()}, ${dObj.getFullYear()}
                  ${isToday ? `<span class="badge badge-amber" style="font-size:10px; margin-left:6px;">Today</span>` : ""}
                </span>
                <div style="display:flex; gap:6px; align-items:center;">
                  <span style="font-size:11.5px; color:#786354; font-weight:600;">${evs.length} item${evs.length === 1 ? "" : "s"}</span>
                  <button type="button" class="mp-btn-xs admin-only" onclick="openScheduleModalForDate('${iso}')">+ Add</button>
                </div>
              </div>
              ${evs.map(ev => {
                const vis = C.resolveEventVisual(ev);
                const pri = PRIORITY_META[ev.priority] || PRIORITY_META.Medium;
                const st = STATUS_META[ev.status] || STATUS_META.Planned;
                const isDone = ev.status === "Completed";
                const doneChk = (ev.checklist || []).filter(c => c.done).length;
                const timeStr = ev.all_day
                  ? (ev.end_date > ev.start_date ? `All day (${U.diffDaysIso(ev.start_date, ev.end_date) + 1}d)` : "All day")
                  : `${ev.start_time || "09:00"} – ${ev.end_time || "10:00"}`;
                const collabs = (ev.collaborators || []).slice(0, 3).map(c => c.name || c.email).join(", ");
                return `
                  <div class="cal-agenda-row ${isDone ? "is-done" : ""}" onclick="calProOpenPopover(event, ${ev.id}, '${iso}')">
                    <input type="checkbox" class="cal-agenda-done-cb" ${isDone ? "checked" : ""} onclick="event.stopPropagation(); calProToggleComplete(${ev.id})" title="Toggle Completed" />
                    <div class="cal-agenda-time" style="border-left:3px solid ${vis.color}; padding-left:9px;">
                      <div>${_esc(timeStr)}</div>
                      ${ev.rrule ? `<div style="font-size:10px; color:#786354;">↻ Recurring</div>` : ""}
                    </div>
                    <div style="flex:1; min-width:0;">
                      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <strong class="cal-agenda-title">${_esc(ev.title)}</strong>
                        <span class="cal-cat-chip" style="background:${vis.bg}; color:${vis.color}; border-color:${vis.border};">${_esc(ev.event_type || vis.name)}</span>
                        <span class="cal-pri-chip" style="background:${pri.bg}; color:${pri.color}; border-color:${pri.border};">${pri.label}</span>
                        <span class="badge ${st.cls}" style="font-size:10.5px;">${st.label}</span>
                        ${ev.checklist?.length ? `<span class="badge badge-slate" style="font-size:10.5px;">✓ ${doneChk}/${ev.checklist.length}</span>` : ""}
                      </div>
                      <div class="cal-agenda-sub">
                        ${ev.instrument_or_location ? `<span>📍 ${_esc(ev.instrument_or_location)}</span>` : ""}
                        ${ev.meeting_link ? `<a href="${_esc(ev.meeting_link)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();" class="cal-rich-link">🎥 Join meeting</a>` : ""}
                        ${collabs ? `<span>👥 ${_esc(collabs)}${ev.collaborators.length > 3 ? ` +${ev.collaborators.length - 3}` : ""}</span>` : ""}
                        ${(ev.tags || []).map(t => `<span class="cal-tag-mini">#${_esc(t)}</span>`).join("")}
                      </div>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  // ---------- Direct Manipulation: Drag-Create Range, Drag-Drop Reschedule & Edge Resize ----------

  function _clearDragHighlights() {
    document.querySelectorAll(".cal-drag-range-hi").forEach(el => el.classList.remove("cal-drag-range-hi"));
    document.querySelectorAll(".cal-tg2-drag-preview").forEach(el => el.remove());
  }

  function _bindStageDirectManipulation(stage, mode) {
    if (!stage || mode === "agenda") return;
    const U = _U();

    if (mode === "month") {
      stage.onmousedown = (e) => {
        if (e.button !== 0) return;
        // 1. Month spanning bar right-edge resize
        const resHandle = e.target.closest("[data-resize-month]");
        if (resHandle) {
          e.preventDefault();
          e.stopPropagation();
          const evId = Number(resHandle.dataset.resizeMonth);
          const ev = (global.STATE?.schedule || []).find(x => Number(x.id) === evId);
          if (!ev || !_canEditEvent(ev)) return;
          UI_STATE.dragResize = { kind: "month", eventId: evId, origStartIso: ev.start_date, origEndIso: ev.end_date || ev.start_date, curEndIso: ev.end_date || ev.start_date, moved: false };
          return;
        }

        // 2. Event drag-to-move
        const evEl = e.target.closest("[data-event-id][data-draggable='1']");
        if (evEl) {
          const evId = Number(evEl.dataset.eventId);
          const ev = (global.STATE?.schedule || []).find(x => Number(x.id) === evId);
          if (!ev || !_canEditEvent(ev)) return;
          UI_STATE.dragMove = {
            kind: "month",
            eventId: evId,
            startX: e.clientX,
            startY: e.clientY,
            anchorIso: evEl.dataset.occDate || ev.start_date,
            targetIso: evEl.dataset.occDate || ev.start_date,
            moved: false
          };
          return;
        }

        // 3. Click / drag empty day cells to create single-day or multi-day event
        const cell = e.target.closest(".cal-m2-bg-cell[data-iso], .cal-m2-timed-col[data-iso]");
        if (cell && !e.target.closest("button")) {
          const iso = cell.dataset.iso;
          UI_STATE.dragCreate = { kind: "month", startIso: iso, endIso: iso, startX: e.clientX, startY: e.clientY, dragged: false };
          _highlightMonthRange(iso, iso);
        }
      };
    } else if (mode === "week" || mode === "day") {
      stage.onmousedown = (e) => {
        if (e.button !== 0) return;
        const colEl = e.target.closest(".cal-tg2-day-col[data-iso]");
        if (!colEl) return;
        const hourH = Number(colEl.dataset.hourHeight || 54);
        const rect = colEl.getBoundingClientRect();
        const relY = Math.max(0, e.clientY - rect.top);
        const startMin = U.snapMinutes((relY / hourH) * 60, 15);

        // 1. Timed event bottom-edge resize
        const resHandle = e.target.closest("[data-resize-tg]");
        if (resHandle) {
          e.preventDefault();
          e.stopPropagation();
          const evId = Number(resHandle.dataset.resizeTg);
          const ev = (global.STATE?.schedule || []).find(x => Number(x.id) === evId);
          if (!ev || !_canEditEvent(ev)) return;
          const sMin = U.parseTimeToMinutes(ev.start_time, 540);
          const eMin = Math.max(sMin + 30, U.parseTimeToMinutes(ev.end_time, sMin + 60));
          UI_STATE.dragResize = { kind: "timegrid", eventId: evId, dayIso: colEl.dataset.iso, sMin, origEndMin: eMin, curEndMin: eMin, hourH, blockEl: resHandle.closest(".cal-tg2-block"), moved: false };
          return;
        }

        // 2. Timed event drag-to-move across hours & days
        const evEl = e.target.closest(".cal-tg2-block[data-event-id][data-draggable='1']");
        if (evEl) {
          const evId = Number(evEl.dataset.eventId);
          const ev = (global.STATE?.schedule || []).find(x => Number(x.id) === evId);
          if (!ev || !_canEditEvent(ev)) return;
          const sMin = U.parseTimeToMinutes(ev.start_time, 540);
          const eMin = Math.max(sMin + 30, U.parseTimeToMinutes(ev.end_time, sMin + 60));
          UI_STATE.dragMove = {
            kind: "timegrid",
            eventId: evId,
            startX: e.clientX,
            startY: e.clientY,
            anchorMin: startMin,
            origStartMin: sMin,
            durMin: eMin - sMin,
            origDayIso: colEl.dataset.iso,
            targetDayIso: colEl.dataset.iso,
            targetStartMin: sMin,
            hourH,
            blockEl: evEl,
            moved: false
          };
          return;
        }

        // 3. Click / drag empty time slot to create event
        if (e.target.closest(".cal-tg2-hour-slot")) {
          e.preventDefault();
          UI_STATE.dragCreate = {
            kind: "timegrid",
            dayIso: colEl.dataset.iso,
            anchorMin: Math.min(23 * 60 + 30, startMin),
            startMin: Math.min(23 * 60 + 30, startMin),
            endMin: Math.min(24 * 60, startMin + 60),
            hourH,
            colEl,
            dragged: false
          };
          _renderTimegridSelectionPreview(UI_STATE.dragCreate);
        }
      };
    }
  }

  function _highlightMonthRange(aIso, bIso) {
    const lo = aIso <= bIso ? aIso : bIso;
    const hi = aIso <= bIso ? bIso : aIso;
    document.querySelectorAll(".cal-m2-bg-cell[data-iso]").forEach(el => {
      const iso = el.dataset.iso;
      el.classList.toggle("cal-drag-range-hi", iso >= lo && iso <= hi);
    });
  }

  function _renderTimegridSelectionPreview(dc) {
    if (!dc || !dc.colEl) return;
    _clearDragHighlights();
    const U = _U();
    const div = document.createElement("div");
    div.className = "cal-tg2-drag-preview";
    const topPx = (dc.startMin / 60) * dc.hourH;
    const heightPx = Math.max(18, ((dc.endMin - dc.startMin) / 60) * dc.hourH);
    div.style.top = `${topPx}px`;
    div.style.height = `${heightPx}px`;
    div.textContent = `${U.minutesToTimeStr(dc.startMin)} – ${U.minutesToTimeStr(dc.endMin)}`;
    dc.colEl.appendChild(div);
  }

  function _getIsoUnderPoint(x, y) {
    const els = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [];
    for (const el of els) {
      if (el.dataset && el.dataset.iso && (el.classList.contains("cal-m2-bg-cell") || el.classList.contains("cal-tg2-day-col"))) {
        return { iso: el.dataset.iso, el };
      }
    }
    return null;
  }

  document.addEventListener("mousemove", (e) => {
    const U = _U();
    if (!U) return;

    if (UI_STATE.dragResize) {
      const dr = UI_STATE.dragResize;
      if (dr.kind === "month") {
        const hit = _getIsoUnderPoint(e.clientX, e.clientY);
        if (hit && hit.iso >= dr.origStartIso) {
          dr.curEndIso = hit.iso;
          dr.moved = dr.curEndIso !== dr.origEndIso;
          _highlightMonthRange(dr.origStartIso, dr.curEndIso);
        }
      } else if (dr.kind === "timegrid" && dr.blockEl) {
        const colEl = dr.blockEl.closest(".cal-tg2-day-col");
        if (colEl) {
          const rect = colEl.getBoundingClientRect();
          const curMin = U.snapMinutes(((e.clientY - rect.top) / dr.hourH) * 60, 15);
          const nextEnd = Math.max(dr.sMin + 15, Math.min(24 * 60, curMin));
          if (nextEnd !== dr.curEndMin) {
            dr.curEndMin = nextEnd;
            dr.moved = true;
            dr.blockEl.style.height = `${Math.max(20, ((dr.curEndMin - dr.sMin) / 60) * dr.hourH - 2)}px`;
            const sub = dr.blockEl.querySelector(".cal-tg2-block-sub");
            if (sub) sub.textContent = `${U.minutesToTimeStr(dr.sMin)}–${U.minutesToTimeStr(dr.curEndMin)}`;
          }
        }
      }
      return;
    }

    if (UI_STATE.dragMove) {
      const dm = UI_STATE.dragMove;
      if (!dm.moved && Math.hypot(e.clientX - dm.startX, e.clientY - dm.startY) < 6) return;
      dm.moved = true;
      if (dm.kind === "month") {
        const hit = _getIsoUnderPoint(e.clientX, e.clientY);
        if (hit) {
          dm.targetIso = hit.iso;
          _highlightMonthRange(hit.iso, hit.iso);
        }
      } else if (dm.kind === "timegrid" && dm.blockEl) {
        const hit = _getIsoUnderPoint(e.clientX, e.clientY);
        const colEl = (hit && hit.el.classList.contains("cal-tg2-day-col")) ? hit.el : dm.blockEl.closest(".cal-tg2-day-col");
        if (colEl) {
          const rect = colEl.getBoundingClientRect();
          const ptrMin = U.snapMinutes(((e.clientY - rect.top) / dm.hourH) * 60, 15);
          const delta = ptrMin - dm.anchorMin;
          const nextStart = Math.max(0, Math.min(24 * 60 - dm.durMin, dm.origStartMin + delta));
          dm.targetStartMin = nextStart;
          dm.targetDayIso = colEl.dataset.iso;
          dm.blockEl.style.top = `${(nextStart / 60) * dm.hourH}px`;
          dm.blockEl.style.opacity = "0.75";
          const sub = dm.blockEl.querySelector(".cal-tg2-block-sub");
          if (sub) sub.textContent = `${U.minutesToTimeStr(nextStart)}–${U.minutesToTimeStr(nextStart + dm.durMin)}`;
        }
      }
      return;
    }

    if (UI_STATE.dragCreate) {
      const dc = UI_STATE.dragCreate;
      if (dc.kind === "month") {
        const hit = _getIsoUnderPoint(e.clientX, e.clientY);
        if (hit && hit.iso !== dc.endIso) {
          dc.endIso = hit.iso;
          dc.dragged = true;
          _highlightMonthRange(dc.startIso, dc.endIso);
        }
      } else if (dc.kind === "timegrid" && dc.colEl) {
        const rect = dc.colEl.getBoundingClientRect();
        const curMin = Math.max(0, Math.min(24 * 60, U.snapMinutes(((e.clientY - rect.top) / dc.hourH) * 60, 15)));
        const lo = Math.min(dc.anchorMin, curMin);
        const hi = Math.max(dc.anchorMin + 30, curMin);
        if (lo !== dc.startMin || hi !== dc.endMin) {
          dc.startMin = lo;
          dc.endMin = Math.min(24 * 60, Math.max(lo + 30, hi));
          dc.dragged = true;
          _renderTimegridSelectionPreview(dc);
        }
      }
    }
  });

  document.addEventListener("mouseup", () => {
    const U = _U();
    if (!U) return;

    if (UI_STATE.dragResize) {
      const dr = UI_STATE.dragResize;
      UI_STATE.dragResize = null;
      _clearDragHighlights();
      if (dr.moved) {
        const ev = (global.STATE?.schedule || []).find(x => Number(x.id) === dr.eventId);
        if (ev) {
          if (dr.kind === "month") {
            ev.end_date = dr.curEndIso;
            _persistEventChange(ev, "Resized Event", `${ev.title} (${ev.start_date} → ${ev.end_date})`);
          } else {
            ev.end_time = U.minutesToTimeStr(dr.curEndMin);
            _persistEventChange(ev, "Resized Event", `${ev.title} (${ev.start_time}–${ev.end_time})`);
          }
          if (typeof global.showToast === "function") global.showToast(`Updated duration for "${ev.title}".`, "success");
        }
      }
      return;
    }

    if (UI_STATE.dragMove) {
      const dm = UI_STATE.dragMove;
      UI_STATE.dragMove = null;
      _clearDragHighlights();
      if (dm.moved) {
        // Suppress immediate click popover after a drag-drop move
        UI_STATE._suppressNextClickUntil = Date.now() + 250;
        const ev = (global.STATE?.schedule || []).find(x => Number(x.id) === dm.eventId);
        if (ev) {
          if (dm.kind === "month" && dm.targetIso !== dm.anchorIso) {
            const deltaDays = U.diffDaysIso(dm.anchorIso, dm.targetIso);
            ev.start_date = U.addDaysIso(ev.start_date, deltaDays);
            ev.end_date = U.addDaysIso(ev.end_date || ev.start_date, deltaDays);
            _persistEventChange(ev, "Rescheduled Event", `${ev.title} → ${ev.start_date}`);
            if (typeof global.showToast === "function") global.showToast(`Moved "${ev.title}" to ${ev.start_date}.`, "success");
          } else if (dm.kind === "timegrid") {
            const nextStart = U.minutesToTimeStr(dm.targetStartMin);
            const nextEnd = U.minutesToTimeStr(Math.min(23 * 60 + 59, dm.targetStartMin + dm.durMin));
            if (dm.targetDayIso !== dm.origDayIso || nextStart !== ev.start_time) {
              const spanDays = U.diffDaysIso(ev.start_date, ev.end_date || ev.start_date);
              ev.start_date = dm.targetDayIso;
              ev.end_date = U.addDaysIso(dm.targetDayIso, spanDays);
              ev.start_time = nextStart;
              ev.end_time = nextEnd;
              _persistEventChange(ev, "Rescheduled Event", `${ev.title} → ${ev.start_date} ${nextStart}–${nextEnd}`);
              if (typeof global.showToast === "function") global.showToast(`Moved "${ev.title}" to ${ev.start_date} (${nextStart}–${nextEnd}).`, "success");
            } else {
              renderProCalendar();
            }
          }
        }
      }
      return;
    }

    if (UI_STATE.dragCreate) {
      const dc = UI_STATE.dragCreate;
      UI_STATE.dragCreate = null;
      _clearDragHighlights();
      if (!global.STATE?.auth?.isLoggedIn) {
        if (typeof global.requireAdminAuth === "function") global.requireAdminAuth();
        return;
      }
      if (dc.kind === "month") {
        const lo = dc.startIso <= dc.endIso ? dc.startIso : dc.endIso;
        const hi = dc.startIso <= dc.endIso ? dc.endIso : dc.startIso;
        openProEventModal(null, { startDate: lo, endDate: hi, allDay: hi > lo });
      } else {
        openProEventModal(null, {
          startDate: dc.dayIso,
          endDate: dc.dayIso,
          startTime: U.minutesToTimeStr(dc.startMin),
          endTime: U.minutesToTimeStr(dc.endMin),
          allDay: false
        });
      }
    }
  });

  function _ensureNowLineTicker() {
    if (UI_STATE.nowLineTimer) return;
    UI_STATE.nowLineTimer = setInterval(() => {
      const line = document.querySelector("[data-now-line='1']");
      if (!line) return;
      const col = line.closest(".cal-tg2-day-col");
      const hourH = Number(col?.dataset.hourHeight || 54);
      const mins = _U().getCurrentMinutesInTz();
      line.style.top = `${(mins / 60) * hourH}px`;
    }, 60000);
  }

  // ---------- Floating Quick Detail Popover & "+N more" Day Popover ----------

  function closeCalPopovers() {
    const p1 = document.getElementById("cal-event-popover");
    const p2 = document.getElementById("cal-day-more-popover");
    if (p1) { p1.classList.remove("open"); p1.style.display = "none"; }
    if (p2) { p2.classList.remove("open"); p2.style.display = "none"; }
    UI_STATE.activePopoverEventId = null;
  }
  global.closeCalPopovers = closeCalPopovers;

  function _positionFloatingCard(card, anchorEvt, widthPx = 370) {
    card.style.display = "block";
    card.classList.add("open");
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = anchorEvt?.currentTarget?.getBoundingClientRect ? anchorEvt.currentTarget.getBoundingClientRect() : null;
    const ch = Math.min(card.offsetHeight || 420, vh - 32);
    const cw = Math.min(widthPx, vw - 24);
    let left = rect ? rect.right + 10 : Math.round((vw - cw) / 2);
    if (left + cw > vw - 16) left = rect ? Math.max(12, rect.left - cw - 10) : Math.max(12, vw - cw - 16);
    if (left < 12) left = Math.max(12, Math.round((vw - cw) / 2));
    let top = rect ? rect.top - 12 : Math.round((vh - ch) / 2);
    if (top + ch > vh - 16) top = Math.max(14, vh - ch - 16);
    if (top < 14) top = 14;
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }

  function calProOpenPopover(evt, eventId, occDate = null) {
    if (Date.now() < (UI_STATE._suppressNextClickUntil || 0)) return;
    if (evt) evt.stopPropagation();
    closeCalPopovers();

    const raw = (global.STATE?.schedule || []).find(x => Number(x.id) === Number(eventId));
    if (!raw) return;
    const U = _U();
    const C = _C();
    const ev = U.normalizeEvent(raw);
    const vis = C.resolveEventVisual(ev);
    const pri = PRIORITY_META[ev.priority] || PRIORITY_META.Medium;
    const st = STATUS_META[ev.status] || STATUS_META.Planned;
    const canEdit = _canEditEvent(ev);
    const card = document.getElementById("cal-event-popover");
    if (!card) return;

    UI_STATE.activePopoverEventId = ev.id;
    UI_STATE.activePopoverOccDate = occDate || ev.start_date;

    const mapsUrl = ev.instrument_or_location
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.instrument_or_location)}`
      : "";
    const gcalUrl = ev.googleHtmlLink || (typeof global.buildGoogleCalendarTemplateUrl === "function" ? global.buildGoogleCalendarTemplateUrl(ev) : "https://calendar.google.com");

    const doneChk = (ev.checklist || []).filter(c => c.done).length;
    const totalChk = (ev.checklist || []).length;
    const pctChk = totalChk ? Math.round((doneChk / totalChk) * 100) : 0;

    const checklistHtml = totalChk ? `
      <div class="cal-pop-sec">
        <div class="cal-pop-sec-head">
          <span>Checklist</span>
          <span class="cal-pop-chk-stat">${doneChk}/${totalChk} done</span>
        </div>
        <div class="cal-pop-progress"><div style="width:${pctChk}%;"></div></div>
        <div class="cal-pop-chk-list">
          ${ev.checklist.map((c, idx) => `
            <label class="cal-pop-chk-item ${c.done ? "is-done" : ""}">
              <input type="checkbox" ${c.done ? "checked" : ""} ${canEdit ? "" : "disabled"} onchange="calProTogglePopoverChecklist(${ev.id}, ${idx})" />
              <span>${_esc(c.text)}</span>
            </label>
          `).join("")}
        </div>
      </div>
    ` : "";

    const collabsHtml = (ev.collaborators && ev.collaborators.length) ? `
      <div class="cal-pop-sec">
        <div class="cal-pop-sec-head"><span>Collaborators (${ev.collaborators.length})</span></div>
        <div class="cal-pop-collab-list">
          ${ev.collaborators.map(c => {
            const rv = c.rsvp && RSVP_META[c.rsvp] ? RSVP_META[c.rsvp] : null;
            return `
              <div class="cal-pop-collab-row">
                <div>
                  <strong>${_esc(c.name || c.email)}</strong>
                  ${c.role ? `<span class="cal-role-pill">${_esc(c.role)}</span>` : ""}
                  ${c.email && c.name ? `<div style="font-size:11px; color:var(--text-muted);">${_esc(c.email)}</div>` : ""}
                </div>
                ${rv ? `<span class="cal-rsvp-pill" style="background:${rv.bg}; color:${rv.color};">${rv.icon} ${rv.label}</span>` : ""}
              </div>
            `;
          }).join("")}
        </div>
      </div>
    ` : "";

    card.innerHTML = `
      <div class="cal-pop-accent" style="background:${vis.color};"></div>
      <div class="cal-pop-head">
        <div style="flex:1; min-width:0;">
          <div class="cal-pop-badges">
            <span class="cal-cat-chip" style="background:${vis.bg}; color:${vis.color}; border-color:${vis.border};">${_esc(ev.event_type || vis.name)}</span>
            <span class="cal-pri-chip" style="background:${pri.bg}; color:${pri.color}; border-color:${pri.border};">${pri.label}</span>
            <span class="badge ${st.cls}" style="font-size:10.5px;">${st.label}</span>
          </div>
          <h4 class="cal-pop-title">${_esc(ev.title)}</h4>
        </div>
        <button type="button" class="cal-pop-close" onclick="closeCalPopovers()" title="Close (Esc)">✕</button>
      </div>

      <div class="cal-pop-body">
        <div class="cal-pop-row">
          <span class="cal-pop-ico">🕒</span>
          <div>
            <div><strong>${_esc(ev.start_date)}${ev.end_date > ev.start_date ? ` → ${ev.end_date}` : ""}</strong> · ${_esc(U.formatEventTimeSummary(ev))}</div>
            ${ev.rrule ? `<div class="cal-pop-sub">↻ ${_esc(U.describeRRule(ev.rrule))}</div>` : ""}
            <div class="cal-pop-sub">
              ${ev.syncedWithGoogle ? `🌐 Synced · ${_esc(ev.googleCalendarName || "Google Calendar")}` : "💻 Local Research Calendar"}
              ${ev.reminder_minutes > 0 ? ` · 🔔 Reminder ${ev.reminder_minutes >= 1440 ? `${ev.reminder_minutes / 1440}d` : (ev.reminder_minutes >= 60 ? `${ev.reminder_minutes / 60}h` : `${ev.reminder_minutes}m`)} before` : ""}
            </div>
          </div>
        </div>

        ${ev.instrument_or_location ? `
          <div class="cal-pop-row">
            <span class="cal-pop-ico">📍</span>
            <div>
              <span>${_esc(ev.instrument_or_location)}</span>
              <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="cal-rich-link" style="margin-left:6px;">Open in Maps ↗</a>
            </div>
          </div>
        ` : ""}

        ${ev.meeting_link ? `
          <div class="cal-pop-row">
            <span class="cal-pop-ico">🎥</span>
            <div><a href="${_esc(ev.meeting_link)}" target="_blank" rel="noopener noreferrer" class="cal-rich-link"><strong>Join Online Meeting ↗</strong></a></div>
          </div>
        ` : ""}

        ${(ev.tags && ev.tags.length) ? `
          <div class="cal-pop-tags">
            ${ev.tags.map(t => `<span class="cal-tag-mini">#${_esc(t)}</span>`).join("")}
          </div>
        ` : ""}

        ${ev.description ? `
          <div class="cal-pop-sec">
            <div class="cal-pop-sec-head"><span>Notes</span></div>
            <div class="cal-pop-notes">${U.renderRichNotesHtml(ev.description)}</div>
          </div>
        ` : ""}

        ${checklistHtml}
        ${collabsHtml}
      </div>

      <div class="cal-pop-actions">
        ${canEdit ? `
          <button type="button" class="btn btn-primary btn-sm" onclick="closeCalPopovers(); openProEventModal(${ev.id})">✏️ Edit</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="calProDuplicateEvent(${ev.id})">⧉ Duplicate</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="calProToggleComplete(${ev.id}, true)">${ev.status === "Completed" ? "↺ Reopen" : "✓ Complete"}</button>
        ` : ""}
        <a href="${_esc(gcalUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">Google Cal ↗</a>
        ${canEdit ? `<button type="button" class="btn btn-danger btn-sm" style="margin-left:auto;" onclick="closeCalPopovers(); calProDeleteEvent(${ev.id})">🗑️</button>` : ""}
      </div>
    `;

    _positionFloatingCard(card, evt, 415);
  }
  global.calProOpenPopover = calProOpenPopover;

  function calProOpenDayMorePopover(evt, isoDate) {
    if (evt) evt.stopPropagation();
    closeCalPopovers();
    const U = _U();
    const C = _C();
    const filtered = getFilteredProEvents();
    const expanded = U.expandEventsForRange(filtered, isoDate, isoDate).sort((a, b) => {
      if (Boolean(a.all_day) !== Boolean(b.all_day)) return a.all_day ? -1 : 1;
      return U.parseTimeToMinutes(a.start_time) - U.parseTimeToMinutes(b.start_time);
    });
    const dObj = U.parseIsoDate(isoDate);
    const card = document.getElementById("cal-day-more-popover");
    if (!card) return;

    card.innerHTML = `
      <div class="cal-pop-head" style="padding:10px 14px;">
        <div>
          <div style="font-size:11px; color:var(--text-muted); font-weight:700;">${U.WEEKDAY_FULL[dObj.getDay()]}</div>
          <div style="font-size:15px; font-weight:800; color:var(--text-main);">${U.SHORT_MONTH_NAMES[dObj.getMonth()]} ${dObj.getDate()}, ${dObj.getFullYear()} (${expanded.length})</div>
        </div>
        <div style="display:flex; gap:5px; align-items:center;">
          <button type="button" class="mp-btn-xs admin-only" onclick="closeCalPopovers(); openScheduleModalForDate('${isoDate}')">+ Add</button>
          <button type="button" class="cal-pop-close" onclick="closeCalPopovers()">✕</button>
        </div>
      </div>
      <div class="cal-day-more-list">
        ${expanded.map(ev => {
          const vis = C.resolveEventVisual(ev);
          return `
            <div class="cal-day-more-item" style="border-left-color:${vis.color}; background:${vis.bg};" onclick="calProOpenPopover(event, ${ev.id}, '${isoDate}')">
              <div style="font-weight:700; font-size:12.5px; color:#1f1712;">${_esc(ev.title)}</div>
              <div style="font-size:11px; color:#5c493c;">${ev.all_day ? "All day" : `${_esc(ev.start_time)}–${_esc(ev.end_time)}`} · ${_esc(ev.event_type || vis.name)}</div>
            </div>
          `;
        }).join("")}
      </div>
    `;
    _positionFloatingCard(card, evt, 310);
  }
  global.calProOpenDayMorePopover = calProOpenDayMorePopover;

  function calProTogglePopoverChecklist(eventId, itemIdx) {
    const ev = (global.STATE?.schedule || []).find(x => Number(x.id) === Number(eventId));
    if (!ev || !Array.isArray(ev.checklist) || !ev.checklist[itemIdx]) return;
    ev.checklist[itemIdx].done = !ev.checklist[itemIdx].done;
    _persistEventChange(ev, "Updated Event Checklist", ev.title);
    // Refresh popover cleanly in place
    if (UI_STATE.activePopoverEventId === Number(eventId)) {
      calProOpenPopover(null, eventId, UI_STATE.activePopoverOccDate);
    }
  }
  global.calProTogglePopoverChecklist = calProTogglePopoverChecklist;

  function calProToggleComplete(eventId, reopenPopover = false) {
    if (typeof global.requireAdminAuth === "function" && !global.requireAdminAuth()) return;
    const ev = (global.STATE?.schedule || []).find(x => Number(x.id) === Number(eventId));
    if (!ev || !_canEditEvent(ev)) return;
    ev.status = ev.status === "Completed" ? "Planned" : "Completed";
    _persistEventChange(ev, `Marked Event ${ev.status}`, `${ev.title} (${ev.start_date})`);
    if (typeof global.showToast === "function") global.showToast(`Marked "${ev.title}" as ${ev.status}.`, "success");
    if (reopenPopover) closeCalPopovers();
  }
  global.calProToggleComplete = calProToggleComplete;

  function calProDuplicateEvent(eventId) {
    if (typeof global.requireAdminAuth === "function" && !global.requireAdminAuth()) return;
    const orig = (global.STATE?.schedule || []).find(x => Number(x.id) === Number(eventId));
    if (!orig) return;
    const copy = {
      ...JSON.parse(JSON.stringify(orig)),
      id: Date.now() + Math.floor(Math.random() * 10000),
      title: `${orig.title} (Copy)`,
      googleEventId: "",
      googleHtmlLink: "",
      syncedWithGoogle: false
    };
    global.STATE.schedule.push(copy);
    closeCalPopovers();
    _persistEventChange(copy, "Duplicated Event", copy.title, { pushGcal: false });
    openProEventModal(copy.id);
    if (typeof global.showToast === "function") global.showToast(`Duplicated "${orig.title}" — customize dates or details below.`, "info");
  }
  global.calProDuplicateEvent = calProDuplicateEvent;

  async function calProDeleteEvent(eventId) {
    if (typeof global.requireAdminAuth === "function" && !global.requireAdminAuth()) return;
    if (global.UserRbacEngine && typeof global.UserRbacEngine.canWriteCalendar === "function" && !global.UserRbacEngine.canWriteCalendar()) {
      if (typeof global.showToast === "function") global.showToast("👁️ Research Calendar is Read-Only for your current role.", "warn");
      return;
    }
    const ev = (global.STATE?.schedule || []).find(x => Number(x.id) === Number(eventId));
    if (!ev || !_canEditEvent(ev)) return;
    const ok = typeof global.confirmAction === "function"
      ? await global.confirmAction("Delete this calendar event?", `${ev.title}${ev.syncedWithGoogle ? " (Will also remove from Google Calendar)" : ""}`)
      : confirm(`Delete "${ev.title}"?`);
    if (!ok) return;

    const numId = Number(eventId);
    if (typeof global.addDeletedScheduleTombstone === "function") global.addDeletedScheduleTombstone(numId);
    global.STATE.schedule = (global.STATE.schedule || []).filter(x => Number(x.id) !== numId);
    if (global.STATE.masterData && Array.isArray(global.STATE.masterData.schedule)) {
      global.STATE.masterData.schedule = global.STATE.masterData.schedule.filter(x => Number(x.id) !== numId);
    }
    if (typeof global.syncEventToParticipantsWorkspaces === "function") {
      global.syncEventToParticipantsWorkspaces(ev, { deleted: true });
    }
    _persistEventChange(ev, "Deleted Event", ev.title, { pushGcal: true, isDelete: true });
    if (typeof global.showToast === "function") global.showToast(`Removed "${ev.title}".`, "info");
  }
  global.calProDeleteEvent = calProDeleteEvent;

  // Close popovers when clicking outside (NOT modals — modals strictly respect v343!)
  document.addEventListener("click", (e) => {
    const p1 = document.getElementById("cal-event-popover");
    const p2 = document.getElementById("cal-day-more-popover");
    if (p1 && p1.classList.contains("open") && !p1.contains(e.target) && !e.target.closest("[data-event-id]")) {
      closeCalPopovers();
    }
    if (p2 && p2.classList.contains("open") && !p2.contains(e.target) && !e.target.closest(".cal-m-more-btn")) {
      p2.classList.remove("open");
      p2.style.display = "none";
    }
  });

  // ---------- Comprehensive Pro Event Modal (Add / Edit) ----------

  function _populateModalTargetCalendars(selectedCalId = null) {
    const sel = document.getElementById("sm-target-calendar");
    if (!sel) return;
    const settings = _C().getSettings();
    const writable = (settings.googleCalendars || []).filter(c => c.writable);
    const target = selectedCalId || settings.defaultTargetCalendarId || "primary";
    if (!writable.length) {
      sel.innerHTML = `<option value="primary" selected>Primary Google Calendar (${_esc(_G()?.getActiveGoogleEmail() || "account")})</option>`;
      return;
    }
    sel.innerHTML = writable.map(c =>
      `<option value="${_esc(c.id)}"${c.id === target ? " selected" : ""}>${_esc(c.summary)}${c.primary ? " (Primary)" : ""}</option>`
    ).join("");
  }

  function _populateModalCategorySelect(selectedVal = null) {
    const sel = document.getElementById("sm-type");
    if (!sel) return;
    const cats = _C().loadCategories();
    const names = cats.map(c => c.name);
    if (selectedVal && !names.includes(selectedVal)) names.push(selectedVal);
    const chosen = selectedVal || names[0] || "Research / Simulation";
    sel.innerHTML = names.map(n => `<option value="${_esc(n)}"${n === chosen ? " selected" : ""}>${_esc(n)}</option>`).join("");
    sel.value = chosen;
  }

  function onProAllDayToggle() {
    const isAllDay = Boolean(document.getElementById("sm-all-day")?.checked);
    const sTime = document.getElementById("sm-start");
    const eTime = document.getElementById("sm-end");
    if (sTime) { sTime.disabled = isAllDay; sTime.style.opacity = isAllDay ? "0.45" : "1"; }
    if (eTime) { eTime.disabled = isAllDay; eTime.style.opacity = isAllDay ? "0.45" : "1"; }
    updateProDurationBadge();
  }
  global.onProAllDayToggle = onProAllDayToggle;

  function updateProDurationBadge() {
    const U = _U();
    const sDate = document.getElementById("sm-date")?.value;
    const eDate = document.getElementById("sm-end-date")?.value || sDate;
    const isAllDay = Boolean(document.getElementById("sm-all-day")?.checked);
    const badge = document.getElementById("sm-duration-badge");
    if (!badge || !sDate) return;
    if (eDate < sDate) {
      badge.textContent = "Invalid range";
      badge.style.color = "#b91c1c";
      return;
    }
    const days = U.diffDaysIso(sDate, eDate) + 1;
    badge.style.color = "#8c3d0c";
    if (days > 1) {
      badge.textContent = `${isAllDay ? "All day · " : ""}Multi-day (${days} days)`;
    } else if (isAllDay) {
      badge.textContent = "All day";
    } else {
      const sM = U.parseTimeToMinutes(document.getElementById("sm-start")?.value, 540);
      const eM = U.parseTimeToMinutes(document.getElementById("sm-end")?.value, 600);
      const diff = Math.max(0, eM - sM);
      const hrs = Math.floor(diff / 60), mins = diff % 60;
      badge.textContent = diff > 0 ? `${hrs ? `${hrs}h ` : ""}${mins ? `${mins}m` : ""}`.trim() : "Single day";
    }
  }
  global.updateProDurationBadge = updateProDurationBadge;

  function onProRRuleFieldChange() {
    const freq = document.getElementById("sm-rrule-freq")?.value || "NONE";
    const optsWrap = document.getElementById("sm-rrule-options");
    const wkRow = document.getElementById("sm-rrule-weekdays-row");
    const endMode = document.getElementById("sm-rrule-end-mode")?.value || "NEVER";
    const untilEl = document.getElementById("sm-rrule-until");
    const countEl = document.getElementById("sm-rrule-count");
    const summaryEl = document.getElementById("sm-rrule-summary");

    if (optsWrap) optsWrap.style.display = freq === "NONE" ? "none" : "flex";
    if (wkRow) wkRow.style.display = freq === "WEEKLY" ? "flex" : "none";
    if (untilEl) untilEl.style.display = endMode === "UNTIL" ? "inline-block" : "none";
    if (countEl) countEl.style.display = endMode === "COUNT" ? "inline-block" : "none";
    if (summaryEl) {
      const rule = _readRRuleFromModal();
      summaryEl.textContent = rule ? _U().describeRRule(rule) : "";
    }
  }
  global.onProRRuleFieldChange = onProRRuleFieldChange;

  function _readRRuleFromModal() {
    const freq = document.getElementById("sm-rrule-freq")?.value || "NONE";
    if (freq === "NONE") return "";
    const interval = parseInt(document.getElementById("sm-rrule-interval")?.value || "1", 10) || 1;
    const byday = Array.from(document.querySelectorAll(".sm-rrule-day-cb:checked")).map(cb => cb.value);
    const endMode = document.getElementById("sm-rrule-end-mode")?.value || "NEVER";
    const until = document.getElementById("sm-rrule-until")?.value || "";
    const count = parseInt(document.getElementById("sm-rrule-count")?.value || "10", 10) || 10;
    return _U().buildRRule({ freq, interval, byday, endMode, until, count });
  }

  function _writeRRuleToModal(rruleStr) {
    const p = _U().parseRRule(rruleStr);
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setV("sm-rrule-freq", p.freq);
    setV("sm-rrule-interval", String(p.interval || 1));
    setV("sm-rrule-end-mode", p.endMode || "NEVER");
    setV("sm-rrule-until", p.until || "");
    setV("sm-rrule-count", String(p.count || 10));
    document.querySelectorAll(".sm-rrule-day-cb").forEach(cb => {
      cb.checked = p.byday.includes(cb.value);
    });
    onProRRuleFieldChange();
  }

  // Modal Checklist builder
  function renderModalChecklist() {
    const list = document.getElementById("sm-checklist-list");
    const cnt = document.getElementById("sm-checklist-progress");
    const done = UI_STATE.modalChecklist.filter(c => c.done).length;
    if (cnt) cnt.textContent = UI_STATE.modalChecklist.length ? `${done}/${UI_STATE.modalChecklist.length} done` : "0 items";
    if (!list) return;
    if (!UI_STATE.modalChecklist.length) {
      list.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted); padding:2px 0;">No sub-tasks yet. Add checklist items to track progress.</div>`;
      return;
    }
    list.innerHTML = UI_STATE.modalChecklist.map((c, idx) => `
      <div class="sm-chk-row ${c.done ? "is-done" : ""}">
        <input type="checkbox" ${c.done ? "checked" : ""} onchange="toggleModalChecklistItem(${idx})" />
        <span style="flex:1; font-size:12.5px;">${_esc(c.text)}</span>
        <button type="button" class="mp-btn-xs" style="color:#b91c1c;" onclick="removeModalChecklistItem(${idx})">×</button>
      </div>
    `).join("");
  }

  function addModalChecklistItem() {
    const inp = document.getElementById("sm-checklist-input");
    const txt = (inp?.value || "").trim();
    if (!txt) return;
    UI_STATE.modalChecklist.push({ id: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, text: txt, done: false });
    if (inp) { inp.value = ""; inp.focus(); }
    renderModalChecklist();
  }
  global.addModalChecklistItem = addModalChecklistItem;

  function toggleModalChecklistItem(idx) {
    if (UI_STATE.modalChecklist[idx]) UI_STATE.modalChecklist[idx].done = !UI_STATE.modalChecklist[idx].done;
    renderModalChecklist();
  }
  global.toggleModalChecklistItem = toggleModalChecklistItem;

  function removeModalChecklistItem(idx) {
    UI_STATE.modalChecklist.splice(idx, 1);
    renderModalChecklist();
  }
  global.removeModalChecklistItem = removeModalChecklistItem;

  // Modal Tags builder
  function renderModalTags() {
    const host = document.getElementById("sm-tags-chips");
    if (!host) return;
    host.innerHTML = UI_STATE.modalTags.map((t, idx) => `
      <span class="sm-tag-chip">#${_esc(t)} <button type="button" onclick="removeModalTag(${idx})">×</button></span>
    `).join("");
  }

  function addModalTagFromInput() {
    const inp = document.getElementById("sm-tag-input");
    const raw = (inp?.value || "").trim();
    if (!raw) return;
    raw.split(/[,\s]+/).map(x => x.trim().replace(/^#+/, "")).filter(Boolean).forEach(tag => {
      if (!UI_STATE.modalTags.some(t => t.toLowerCase() === tag.toLowerCase())) UI_STATE.modalTags.push(tag);
    });
    if (inp) inp.value = "";
    renderModalTags();
  }
  global.addModalTagFromInput = addModalTagFromInput;

  function removeModalTag(idx) {
    UI_STATE.modalTags.splice(idx, 1);
    renderModalTags();
  }
  global.removeModalTag = removeModalTag;

  // Modal Collaborators builder
  function renderModalCollaborators() {
    const host = document.getElementById("sm-collab-list");
    if (!host) return;
    if (!UI_STATE.modalCollaborators.length) {
      host.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted);">No collaborators added yet.</div>`;
      return;
    }
    host.innerHTML = UI_STATE.modalCollaborators.map((c, idx) => {
      const rv = c.rsvp && RSVP_META[c.rsvp] ? RSVP_META[c.rsvp] : null;
      return `
        <div class="sm-collab-row">
          <div style="flex:1; min-width:0;">
            <strong style="font-size:12.5px;">${_esc(c.name || c.email)}</strong>
            ${c.email && c.name ? `<span style="font-size:11.5px; color:var(--text-muted); margin-left:4px;">&lt;${_esc(c.email)}&gt;</span>` : ""}
            <span class="cal-role-pill">${_esc(c.role || "Collaborator")}</span>
            ${rv ? `<span class="cal-rsvp-pill" style="background:${rv.bg}; color:${rv.color};">${rv.icon} ${rv.label}</span>` : ""}
          </div>
          <button type="button" class="mp-btn-xs" style="color:#b91c1c;" onclick="removeModalCollaborator(${idx})">×</button>
        </div>
      `;
    }).join("");
  }

  function addModalCollaborator() {
    const nameEl = document.getElementById("sm-collab-name");
    const emailEl = document.getElementById("sm-collab-email");
    const roleEl = document.getElementById("sm-collab-role");
    const name = (nameEl?.value || "").trim();
    const email = (emailEl?.value || "").trim().toLowerCase();
    const role = roleEl?.value || "Collaborator";
    if (!name && !email) return;
    UI_STATE.modalCollaborators.push({ name: name || email.split("@")[0], email, role, rsvp: "" });
    if (nameEl) nameEl.value = "";
    if (emailEl) emailEl.value = "";
    renderModalCollaborators();
  }
  global.addModalCollaborator = addModalCollaborator;

  function removeModalCollaborator(idx) {
    UI_STATE.modalCollaborators.splice(idx, 1);
    renderModalCollaborators();
  }
  global.removeModalCollaborator = removeModalCollaborator;

  function updateModalMapsPreviewLink() {
    const loc = (document.getElementById("sm-location")?.value || "").trim();
    const link = document.getElementById("sm-maps-link");
    if (!link) return;
    if (loc) {
      link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc)}`;
      link.style.display = "inline";
    } else {
      link.style.display = "none";
    }
  }
  global.updateModalMapsPreviewLink = updateModalMapsPreviewLink;

  function openProEventModal(itemId = null, prefill = {}) {
    if (typeof global.requireAdminAuth === "function" && !global.requireAdminAuth()) return;
    if (global.UserRbacEngine && typeof global.UserRbacEngine.canWriteCalendar === "function" && !global.UserRbacEngine.canWriteCalendar()) {
      const rLbl = global.UserRbacEngine.getActiveEffectivePermissions().role?.label || "Current Role";
      if (typeof global.showToast === "function") global.showToast(`👁️ Research Calendar is Read-Only for your role (${rLbl}).`, "warn");
      return;
    }
    closeCalPopovers();
    const modal = document.getElementById("schedule-modal");
    if (!modal) return;
    const U = _U();
    const todayIso = U.getTodayIso();
    const isAdmin = typeof global.isStrictAdminSession === "function" && global.isStrictAdminSession();

    const adminPartBox = document.getElementById("sm-participants-admin-box");
    const sugBox = document.getElementById("sm-participant-suggestions");
    if (adminPartBox) adminPartBox.style.display = isAdmin ? "block" : "none";
    if (sugBox) { sugBox.style.display = "none"; sugBox.innerHTML = ""; }

    const tzHint = document.getElementById("sm-tz-hint");
    if (tzHint) tzHint.textContent = U.getTimezoneShortLabel();

    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };

    if (itemId) {
      const raw = (global.STATE?.schedule || []).find(x => Number(x.id) === Number(itemId));
      if (!raw) return;
      if (!_canEditEvent(raw)) {
        if (typeof global.showToast === "function") global.showToast("This is a read-only shared event.", "info");
        return;
      }
      const ev = U.normalizeEvent(raw);
      document.getElementById("schedule-modal-title").textContent = "Edit Calendar Event";
      setV("sm-id", ev.id);
      setV("sm-title", ev.title || "");
      _populateModalCategorySelect(ev.event_type || _C().loadCategories()[0]?.name);
      setV("sm-priority", ev.priority || "Medium");
      setV("sm-status", ev.status || "Planned");
      setV("sm-location", ev.instrument_or_location || "");
      setV("sm-meeting-link", ev.meeting_link || "");
      setV("sm-date", ev.start_date || todayIso);
      setV("sm-end-date", ev.end_date || ev.start_date || todayIso);
      setChk("sm-all-day", ev.all_day);
      setV("sm-start", ev.start_time || "09:00");
      setV("sm-end", ev.end_time || "10:00");
      setV("sm-reminder", String(ev.reminder_minutes ?? 30));
      setV("sm-desc", ev.description || "");
      setChk("sm-open-gcal", ev.syncedWithGoogle || Boolean(ev.googleEventId) || _G()?.getAuthAccessMode() === "write_ready");
      setChk("sm-attach-meet", Boolean(ev.attach_google_meet));
      setChk("sm-send-updates", Boolean(ev.send_updates));
      _populateModalTargetCalendars(ev.googleCalendarId || null);
      _writeRRuleToModal(ev.rrule || "");
      UI_STATE.modalChecklist = (ev.checklist || []).map(c => ({ ...c }));
      UI_STATE.modalTags = [...(ev.tags || [])];
      UI_STATE.modalCollaborators = (ev.collaborators || []).map(c => ({ ...c }));
      if (isAdmin && typeof global.setScheduleModalParticipants === "function") {
        global.setScheduleModalParticipants(ev.participants || []);
      }
      if (typeof global.setVisibilityControlValues === "function") {
        global.setVisibilityControlValues("sm", ev.visibility || "Public", ev.allowed_users || []);
      }
    } else {
      const sDate = prefill.startDate || todayIso;
      const eDate = prefill.endDate || sDate;
      document.getElementById("schedule-modal-title").textContent = "New Research Event / Plan";
      setV("sm-id", "");
      setV("sm-title", "");
      _populateModalCategorySelect(_C().loadCategories()[0]?.name || "Research / Simulation");
      setV("sm-priority", "Medium");
      setV("sm-status", "Planned");
      setV("sm-location", "");
      setV("sm-meeting-link", "");
      setV("sm-date", sDate);
      setV("sm-end-date", eDate);
      setChk("sm-all-day", Boolean(prefill.allDay));
      setV("sm-start", prefill.startTime || "09:00");
      setV("sm-end", prefill.endTime || "10:00");
      setV("sm-reminder", "30");
      setV("sm-desc", "");
      setChk("sm-open-gcal", _G()?.getAuthAccessMode() === "write_ready");
      setChk("sm-attach-meet", false);
      setChk("sm-send-updates", false);
      _populateModalTargetCalendars(null);
      _writeRRuleToModal("");
      UI_STATE.modalChecklist = [];
      UI_STATE.modalTags = [];
      UI_STATE.modalCollaborators = [];
      if (isAdmin && typeof global.setScheduleModalParticipants === "function") {
        global.setScheduleModalParticipants([]);
      }
      if (typeof global.setVisibilityControlValues === "function") {
        global.setVisibilityControlValues("sm", "Public", []);
      }
    }

    onProAllDayToggle();
    updateModalMapsPreviewLink();
    renderModalChecklist();
    renderModalTags();
    renderModalCollaborators();
    modal.classList.add("open");
    setTimeout(() => document.getElementById("sm-title")?.focus(), 40);
  }
  global.openProEventModal = openProEventModal;

  async function saveProEventFromModal() {
    if (typeof global.requireAdminAuth === "function" && !global.requireAdminAuth()) return;
    if (global.UserRbacEngine && typeof global.UserRbacEngine.canWriteCalendar === "function" && !global.UserRbacEngine.canWriteCalendar()) {
      if (typeof global.showToast === "function") global.showToast("👁️ Research Calendar is Read-Only for your current role.", "warn");
      return;
    }
    // Commit any typed tag or checklist item left in input box
    addModalTagFromInput();
    addModalChecklistItem();
    addModalCollaborator();

    const U = _U();
    const id = document.getElementById("sm-id")?.value || "";
    const title = (document.getElementById("sm-title")?.value || "").trim();
    const sDate = document.getElementById("sm-date")?.value || "";
    const eDate = document.getElementById("sm-end-date")?.value || sDate;
    const allDay = Boolean(document.getElementById("sm-all-day")?.checked);
    const sTime = allDay ? "" : (document.getElementById("sm-start")?.value || "09:00");
    const eTime = allDay ? "" : (document.getElementById("sm-end")?.value || "10:00");

    if (!title || !sDate) {
      if (typeof global.showToast === "function") global.showToast("Title and Start Date are required.", "warn");
      return;
    }
    if (eDate < sDate) {
      if (typeof global.showToast === "function") global.showToast("End Date cannot be earlier than Start Date.", "warn");
      return;
    }

    const isAdmin = typeof global.isStrictAdminSession === "function" && global.isStrictAdminSession();
    const visMeta = isAdmin && typeof global.getVisibilityControlValues === "function"
      ? global.getVisibilityControlValues("sm")
      : { visibility: "Private", allowed_users: [] };

    let participantsCopy = [], participantEmails = [], participantGroups = [];
    if (isAdmin && typeof global._smSelectedParticipants !== "undefined") {
      // app.js keeps _smSelectedParticipants in module scope, read via DOM chips or helper if exposed
    }
    if (isAdmin && typeof global.getSelectedScheduleParticipantsForSave === "function") {
      const pInfo = global.getSelectedScheduleParticipantsForSave();
      participantsCopy = pInfo.participants;
      participantEmails = pInfo.emails;
      participantGroups = pInfo.groups;
    }

    const syncGcal = Boolean(document.getElementById("sm-open-gcal")?.checked);
    const targetCalId = document.getElementById("sm-target-calendar")?.value || _C().getSettings().defaultTargetCalendarId || "primary";
    const targetCalObj = (_C().getSettings().googleCalendars || []).find(c => c.id === targetCalId);

    const payload = U.normalizeEvent({
      title,
      event_type: document.getElementById("sm-type")?.value || "Research / Simulation",
      priority: document.getElementById("sm-priority")?.value || "Medium",
      status: document.getElementById("sm-status")?.value || "Planned",
      instrument_or_location: (document.getElementById("sm-location")?.value || "").trim(),
      meeting_link: (document.getElementById("sm-meeting-link")?.value || "").trim(),
      all_day: allDay,
      start_date: sDate,
      end_date: eDate,
      start_time: sTime,
      end_time: eTime,
      rrule: _readRRuleFromModal(),
      reminder_minutes: parseInt(document.getElementById("sm-reminder")?.value || "30", 10) || 0,
      description: (document.getElementById("sm-desc")?.value || "").trim(),
      checklist: UI_STATE.modalChecklist.map(c => ({ ...c })),
      tags: [...UI_STATE.modalTags],
      collaborators: UI_STATE.modalCollaborators.map(c => ({ ...c })),
      attach_google_meet: Boolean(document.getElementById("sm-attach-meet")?.checked),
      send_updates: Boolean(document.getElementById("sm-send-updates")?.checked),
      googleCalendarId: syncGcal ? targetCalId : "",
      googleCalendarName: syncGcal ? (targetCalObj?.summary || "Google Calendar") : "",
      googleCalendarColor: syncGcal ? (targetCalObj?.backgroundColor || "") : "",
      participants: participantsCopy,
      participant_emails: participantEmails,
      participant_groups: participantGroups,
      in_weekly_report: 1,
      ...visMeta
    });

    let savedObj;
    if (id) {
      const idx = (global.STATE.schedule || []).findIndex(x => Number(x.id) === Number(id));
      if (idx >= 0) {
        const prev = global.STATE.schedule[idx];
        savedObj = {
          ...prev,
          ...payload,
          id: Number(id),
          googleEventId: prev.googleEventId || "",
          googleHtmlLink: prev.googleHtmlLink || "",
          syncedWithGoogle: prev.syncedWithGoogle || syncGcal
        };
        global.STATE.schedule[idx] = savedObj;
      } else {
        savedObj = { ...payload, id: Number(id) };
        global.STATE.schedule.push(savedObj);
      }
    } else {
      savedObj = { ...payload, id: Date.now() };
      global.STATE.schedule.push(savedObj);
    }

    if (syncGcal) savedObj._syncToGoogleRequested = true;
    if (typeof global.closeModal === "function") global.closeModal("schedule-modal");

    _persistEventChange(savedObj, id ? "Updated Event" : "Scheduled Event", `${savedObj.title} (${savedObj.start_date})`, { pushGcal: false });

    let gcalMsg = "";
    if (syncGcal && _G()) {
      const authMode = _G().getAuthAccessMode();
      if (authMode === "write_ready") {
        const res = await _G().pushEventToGoogle(savedObj, { targetCalendarId: targetCalId, silent: true });
        if (res.synced) {
          gcalMsg = " · Synced to Google Calendar";
          if (typeof global.saveStaticDb === "function") global.saveStaticDb({ skipCloudPush: true });
          renderProCalendar();
          renderSyncHeaderStatus();
        } else {
          gcalMsg = " · Queued for Google Calendar sync";
        }
      } else {
        // Queue for automatic push once write scope is granted (never opens disruptive popup unexpectedly)
        await _G().pushEventToGoogle(savedObj, { targetCalendarId: targetCalId, silent: true });
        gcalMsg = " · Saved locally (grant Write Access to push to Google Calendar)";
        renderSyncHeaderStatus();
      }
    }
    delete savedObj._syncToGoogleRequested;

    if (typeof global.showToast === "function") {
      global.showToast(`Saved "${savedObj.title}"${gcalMsg}!`, "success");
    }
  }
  global.saveProEventFromModal = saveProEventFromModal;

  // ---------- Standalone Category Manager Modal ----------

  function openCalCategoryManagerModal() {
    closeCalPopovers();
    const modal = document.getElementById("cal-category-modal");
    if (!modal) return;
    renderCalCategoryManagerModal();
    modal.classList.add("open");
  }
  global.openCalCategoryManagerModal = openCalCategoryManagerModal;

  function renderCalCategoryManagerModal() {
    const C = _C();
    const listEl = document.getElementById("cal-cat-mgr-list");
    const swatchEl = document.getElementById("cal-cat-new-swatches");
    const colInput = document.getElementById("cal-cat-new-color");
    if (swatchEl && colInput) {
      const cur = colInput.value || C.COLOR_SWATCHES[0];
      swatchEl.innerHTML = C.COLOR_SWATCHES.map(hex => `
        <button type="button" class="cal-swatch-btn ${cur.toLowerCase() === hex.toLowerCase() ? "active" : ""}" style="background:${hex};" onclick="document.getElementById('cal-cat-new-color').value='${hex}'; renderCalCategoryManagerModal();" title="${hex}"></button>
      `).join("");
    }
    if (!listEl) return;
    const cats = C.loadCategories();
    listEl.innerHTML = cats.map(c => `
      <div class="cal-cat-mgr-row">
        <input type="color" value="${_esc(c.color)}" class="cal-cat-color-pick" onchange="calProRecolorCategory('${_esc(c.id)}', this.value)" title="Pick color" />
        <input type="text" value="${_esc(c.name)}" class="cal-cat-name-inp" id="cat-inp-${_esc(c.id)}" onkeydown="if(event.key==='Enter'){calProRenameCategory('${_esc(c.id)}');}" />
        <button type="button" class="btn btn-outline btn-sm" onclick="calProRenameCategory('${_esc(c.id)}')">Save</button>
        ${cats.length > 1 ? `<button type="button" class="btn btn-danger btn-sm" onclick="calProDeleteCategory('${_esc(c.id)}')" title="Remove">✕</button>` : ""}
      </div>
    `).join("");
  }
  global.renderCalCategoryManagerModal = renderCalCategoryManagerModal;

  function calProAddCategory() {
    const inp = document.getElementById("cal-cat-new-name");
    const col = document.getElementById("cal-cat-new-color")?.value || "#b45309";
    const res = _C().addCategory(inp?.value || "", col);
    if (!res.ok) {
      if (typeof global.showToast === "function") global.showToast(res.error, "warn");
      return;
    }
    if (inp) inp.value = "";
    renderCalCategoryManagerModal();
    _populateModalCategorySelect(res.item.name);
    renderProCalendar();
    if (typeof global.showToast === "function") global.showToast(`Added category "${res.item.name}".`, "success");
  }
  global.calProAddCategory = calProAddCategory;

  function calProRenameCategory(id) {
    const inp = document.getElementById(`cat-inp-${id}`);
    const res = _C().updateCategory(id, { name: inp?.value || "" });
    if (!res.ok) {
      if (typeof global.showToast === "function") global.showToast(res.error, "warn");
      return;
    }
    renderCalCategoryManagerModal();
    _populateModalCategorySelect();
    renderProCalendar();
    if (typeof global.showToast === "function") global.showToast(`Renamed category to "${res.item.name}".`, "success");
  }
  global.calProRenameCategory = calProRenameCategory;

  function calProRecolorCategory(id, color) {
    _C().updateCategory(id, { color });
    renderCalCategoryManagerModal();
    renderProCalendar();
  }
  global.calProRecolorCategory = calProRecolorCategory;

  function calProDeleteCategory(id) {
    const res = _C().removeCategory(id);
    if (!res.ok) {
      if (typeof global.showToast === "function") global.showToast(res.error, "warn");
      return;
    }
    renderCalCategoryManagerModal();
    _populateModalCategorySelect();
    renderProCalendar();
  }
  global.calProDeleteCategory = calProDeleteCategory;

  function calProResetDefaultCategories() {
    _C().resetDefaultCategories();
    renderCalCategoryManagerModal();
    _populateModalCategorySelect();
    renderProCalendar();
    if (typeof global.showToast === "function") global.showToast("Restored default academic categories.", "info");
  }
  global.calProResetDefaultCategories = calProResetDefaultCategories;

  // ---------- Sync Settings Modal ----------

  function openCalSyncSettingsModal() {
    closeCalPopovers();
    const modal = document.getElementById("cal-sync-settings-modal");
    if (!modal) return;
    const U = _U();
    const C = _C();
    const G = _G();
    const s = C.getSettings();
    const info = G ? G.getSyncStatusInfo() : {};

    const autoLoad = document.getElementById("cs-auto-load");
    const autoFocus = document.getElementById("cs-auto-focus");
    const tzSel = document.getElementById("cs-timezone");
    const calSel = document.getElementById("cs-default-cal");
    const authInfo = document.getElementById("cs-auth-status-box");

    if (autoLoad) autoLoad.checked = Boolean(s.autoSyncOnLoad);
    if (autoFocus) autoFocus.checked = Boolean(s.autoSyncOnFocus);
    if (tzSel) {
      tzSel.innerHTML = U.TIMEZONE_OPTIONS.map(t => `<option value="${_esc(t.id)}"${t.id === s.timezone ? " selected" : ""}>${_esc(t.label)}</option>`).join("");
    }
    if (calSel) {
      const writable = (s.googleCalendars || []).filter(c => c.writable);
      if (writable.length) {
        calSel.innerHTML = writable.map(c => `<option value="${_esc(c.id)}"${c.id === s.defaultTargetCalendarId ? " selected" : ""}>${_esc(c.summary)}${c.primary ? " (Primary)" : ""}</option>`).join("");
      } else {
        calSel.innerHTML = `<option value="primary">Primary Google Calendar</option>`;
      }
    }
    if (authInfo) {
      const modeLabels = {
        write_ready: "Two-way Read & Write authorized",
        readonly_only: "Read-only access (grant write scope to push edits)",
        expired: "OAuth session expired (click Reconnect below)",
        no_cal_scope: "Signed in without Calendar permission",
        no_token: "Signed in locally (connect Google for two-way sync)",
        signed_out: "Not signed in"
      };
      authInfo.innerHTML = `
        <div><strong>Account:</strong> ${_esc(info.email || "Not signed in")}</div>
        <div><strong>Permission:</strong> ${_esc(modeLabels[info.authMode] || info.authMode)}</div>
        <div><strong>Pending local queue:</strong> ${info.pendingCount || 0} change(s)</div>
      `;
    }
    modal.classList.add("open");
  }
  global.openCalSyncSettingsModal = openCalSyncSettingsModal;

  function saveCalSyncSettingsModal() {
    const autoSyncOnLoad = Boolean(document.getElementById("cs-auto-load")?.checked);
    const autoSyncOnFocus = Boolean(document.getElementById("cs-auto-focus")?.checked);
    const timezone = document.getElementById("cs-timezone")?.value || "Asia/Seoul";
    const defaultTargetCalendarId = document.getElementById("cs-default-cal")?.value || "primary";
    _C().updateSettings({ autoSyncOnLoad, autoSyncOnFocus, timezone, defaultTargetCalendarId });
    if (typeof global.closeModal === "function") global.closeModal("cal-sync-settings-modal");
    renderSyncHeaderStatus();
    renderProCalendar();
    if (typeof global.showToast === "function") global.showToast(`Calendar settings saved (${_U().getTimezoneShortLabel(timezone)}).`, "success");
  }
  global.saveCalSyncSettingsModal = saveCalSyncSettingsModal;

  async function calProForceFullResync() {
    if (_G()) {
      _G().clearAllSyncTokens();
      if (typeof global.closeModal === "function") global.closeModal("cal-sync-settings-modal");
      await _G().syncAll({ silent: false, forceFull: true });
    }
  }
  global.calProForceFullResync = calProForceFullResync;

  // ---------- Export (.ics / .csv) & Import (.ics) ----------

  function calProExportIcs() {
    if (global.UserRbacEngine && typeof global.UserRbacEngine.canExportData === "function" && !global.UserRbacEngine.canExportData()) {
      const rLbl = global.UserRbacEngine.getActiveEffectivePermissions().role?.label || "Current Role";
      if (typeof global.showToast === "function") global.showToast(`🔒 Calendar .ics export is restricted for your role (${rLbl}).`, "warn");
      return;
    }
    const evs = getFilteredProEvents();
    if (!evs.length) {
      if (typeof global.showToast === "function") global.showToast("No events to export.", "warn");
      return;
    }
    const ics = _U().exportEventsToIcsString(evs, { calendarName: `Research Calendar (${_G()?.getActiveGoogleEmail() || "local"})` });
    _downloadTextFile(ics, `Research_Calendar_${_U().getTodayIso()}.ics`, "text/calendar;charset=utf-8");
    if (typeof global.showToast === "function") global.showToast(`Exported ${evs.length} event(s) to .ics file.`, "success");
  }
  global.calProExportIcs = calProExportIcs;

  function calProExportCsv() {
    if (global.UserRbacEngine && typeof global.UserRbacEngine.canExportData === "function" && !global.UserRbacEngine.canExportData()) {
      const rLbl = global.UserRbacEngine.getActiveEffectivePermissions().role?.label || "Current Role";
      if (typeof global.showToast === "function") global.showToast(`🔒 Calendar .csv export is restricted for your role (${rLbl}).`, "warn");
      return;
    }
    const evs = getFilteredProEvents();
    if (!evs.length) {
      if (typeof global.showToast === "function") global.showToast("No events to export.", "warn");
      return;
    }
    const csv = _U().exportEventsToCsvString(evs);
    _downloadTextFile(csv, `Research_Calendar_${_U().getTodayIso()}.csv`, "text/csv;charset=utf-8");
    if (typeof global.showToast === "function") global.showToast(`Exported ${evs.length} event(s) to .csv spreadsheet.`, "success");
  }
  global.calProExportCsv = calProExportCsv;

  function _downloadTextFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ---------- Keyboard Shortcuts (N, T, ArrowLeft, ArrowRight, M, W, D, A, Esc) ----------

  document.addEventListener("keydown", (e) => {
    const tab = document.getElementById("tab-calendar") || document.getElementById("tab-schedule");
    if (!tab || !tab.classList.contains("active")) return;

    // Escape always closes active popover or calendar modal
    if (e.key === "Escape") {
      const p1 = document.getElementById("cal-event-popover");
      const p2 = document.getElementById("cal-day-more-popover");
      if ((p1 && p1.classList.contains("open")) || (p2 && p2.classList.contains("open"))) {
        closeCalPopovers();
        return;
      }
      ["cal-category-modal", "cal-sync-settings-modal", "schedule-modal"].forEach(mid => {
        const m = document.getElementById(mid);
        if (m && m.classList.contains("open")) m.classList.remove("open");
      });
      return;
    }

    // Ignore other shortcuts when typing or if any modal is open
    const tag = (e.target && e.target.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector(".modal-backdrop.open")) return;

    const k = e.key.toLowerCase();
    if (k === "n") { e.preventDefault(); openProEventModal(null); }
    else if (k === "t") { e.preventDefault(); if (typeof global.resetCalendarToday === "function") global.resetCalendarToday(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); if (typeof global.navigateCalendar === "function") global.navigateCalendar(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); if (typeof global.navigateCalendar === "function") global.navigateCalendar(1); }
    else if (k === "m") { e.preventDefault(); if (typeof global.setCalendarViewMode === "function") global.setCalendarViewMode("month"); }
    else if (k === "w") { e.preventDefault(); if (typeof global.setCalendarViewMode === "function") global.setCalendarViewMode("week"); }
    else if (k === "d") { e.preventDefault(); if (typeof global.setCalendarViewMode === "function") global.setCalendarViewMode("day"); }
    else if (k === "a") { e.preventDefault(); if (typeof global.setCalendarViewMode === "function") global.setCalendarViewMode("agenda"); }
  });

  // ---------- Clean Override Hooks into Existing App Functions ----------

  function installCalendarProHooks() {
    global.renderMonthlyCalendar = renderProCalendar;
    global.openScheduleModal = (itemId = null, prefillDate = null, prefillStartTime = null, prefillEndTime = null) => {
      openProEventModal(itemId, {
        startDate: prefillDate || undefined,
        endDate: prefillDate || undefined,
        startTime: prefillStartTime || undefined,
        endTime: prefillEndTime || undefined
      });
    };
    global.saveScheduleFromModal = saveProEventFromModal;
    global.deleteScheduleItem = calProDeleteEvent;
    global.exportScheduleToIcs = calProExportIcs;
    global.syncWithGoogleCalendarApi = (opts) => {
      if (global.UserRbacEngine && typeof global.UserRbacEngine.canWriteCalendar === "function" && !global.UserRbacEngine.canWriteCalendar()) {
        if (!(opts && opts.silent) && typeof global.showToast === "function") {
          global.showToast("👁️ Google Calendar sync is disabled for your current read-only role.", "warn");
        }
        return Promise.resolve();
      }
      return _G() ? _G().syncAll(opts || {}) : Promise.resolve();
    };
    global.parseIcsContentAndMerge = (txt, opts) => _G() ? _G().importIcsTextIntoState(txt, opts || {}) : { imported: 0, updated: 0, total: 0 };
    global.updateCalendarActiveAccountDisplay = renderSyncHeaderStatus;

    if (_G()) {
      _G().onSyncStateChange(() => {
        renderSyncHeaderStatus();
        renderProSidebar();
      });
    }

    // Auto-sync gently once when user opens Calendar tab if autoSyncOnLoad is enabled
    const origSwitch = global.switchTabByName;
    if (typeof origSwitch === "function" && !origSwitch.__calProWrapped) {
      global.switchTabByName = function (tabName) {
        const res = origSwitch.apply(this, arguments);
        if (tabName === "schedule" || tabName === "calendar") {
          renderProCalendar();
          if (!UI_STATE.didInitialAutoSync && _C().getSettings().autoSyncOnLoad && _G()) {
            const am = _G().getAuthAccessMode();
            if (am === "write_ready" || am === "readonly_only") {
              UI_STATE.didInitialAutoSync = true;
              setTimeout(() => _G().syncAll({ silent: true }), 400);
            }
          }
        }
        return res;
      };
      global.switchTabByName.__calProWrapped = true;
    }

    // Re-render immediately if Calendar tab is already active
    if (document.getElementById("calendar-view-stage")) {
      renderProCalendar();
    }
  }

  global.CalendarProUI = {
    renderProCalendar,
    renderProSidebar,
    renderSyncHeaderStatus,
    openProEventModal,
    saveProEventFromModal,
    calProOpenPopover,
    calProOpenDayMorePopover,
    closeCalPopovers,
    openCalCategoryManagerModal,
    openCalSyncSettingsModal,
    calProExportIcs,
    calProExportCsv,
    installCalendarProHooks
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", installCalendarProHooks);
  } else {
    installCalendarProHooks();
  }
})(window);
