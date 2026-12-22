// ============================================================================
// Pro Research Calendar — Full Two-Way Google Calendar API v3 Sync Engine (v359)
// Supports:
//  - Incremental OAuth write-scope upgrade (calendar / calendar.events) without
//    breaking the signed-in Google session
//  - Multi-calendar discovery (calendarList) with original Google colors & roles
//  - Full CRUD push (Create / Update / Move / Delete), Google Meet auto-attach,
//    attendee RSVP sync & sendUpdates invitations
//  - Incremental syncToken pull (410 Gone recovery) + conflict protection
//  - Round-trip custom metadata storage via extendedProperties.private
//  - Offline / expired-token pending queue so local edits are never lost
// ============================================================================

(function (global) {
  "use strict";

  const GCAL_API = "https://www.googleapis.com/calendar/v3";
  const FULL_WRITE_SCOPE = "https://www.googleapis.com/auth/calendar";
  const SYNC_TOKENS_KEY = "matsci_cal_gcal_sync_tokens_v1";
  const PENDING_QUEUE_KEY = "matsci_cal_gcal_pending_ops_v1";

  const SYNC_STATE = {
    status: "idle", // "idle" | "syncing" | "synced" | "pending" | "offline" | "readonly" | "expired" | "error"
    lastSyncedAt: null,
    lastError: "",
    lastFocusSyncMs: 0,
    isSyncing: false,
    listeners: new Set()
  };

  function onSyncStateChange(fn) {
    if (typeof fn === "function") SYNC_STATE.listeners.add(fn);
  }

  function _emitSyncState() {
    SYNC_STATE.listeners.forEach(fn => {
      try { fn(getSyncStatusInfo()); } catch (_) {}
    });
  }

  function getActiveGoogleEmail() {
    if (typeof global.getActivePersonalWorkspaceEmail === "function") {
      const em = global.getActivePersonalWorkspaceEmail();
      if (em && global.STATE?.usersRegistry?.[em]) {
        const u = global.STATE.usersRegistry[em];
        return u.googleEmail || u.email || global.OWNER_GOOGLE_EMAIL || "";
      }
    }
    if (global.STATE?.auth) {
      return global.STATE.auth.googleEmail || global.STATE.auth.email || global.OWNER_GOOGLE_EMAIL || "";
    }
    return global.OWNER_GOOGLE_EMAIL || "";
  }

  // Hydrate token from STATE.auth or localStorage without losing session
  function getTokenInfo() {
    if (typeof global._hydrateGoogleTokenFromLocalStorage === "function") {
      try { global._hydrateGoogleTokenFromLocalStorage(); } catch (_) {}
    }
    let token = global.STATE?.auth?.googleAccessToken || "";
    let expiresAt = Number(global.STATE?.auth?.googleTokenExpiresAt || 0);
    let scope = String(global.STATE?.auth?.googleTokenScope || "");
    if (!token) {
      try {
        const raw = localStorage.getItem("matsci_google_oauth_token_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          token = parsed.access_token || "";
          expiresAt = Number(parsed.expires_at || 0);
          scope = String(parsed.scope || "");
        }
      } catch (_) {}
    }
    const now = Date.now();
    const isExpired = !token || (expiresAt > 0 && now >= (expiresAt - 30000));
    const scopes = scope.split(/\s+/).filter(Boolean);
    const hasWriteScope = scopes.some(s =>
      s === "https://www.googleapis.com/auth/calendar" ||
      s === "https://www.googleapis.com/auth/calendar.events"
    );
    const hasReadScope = hasWriteScope || scopes.some(s =>
      s === "https://www.googleapis.com/auth/calendar.readonly" ||
      s === "https://www.googleapis.com/auth/calendar.events.readonly"
    );
    return { token, expiresAt, scope, isExpired, hasWriteScope, hasReadScope };
  }

  function getAuthAccessMode() {
    const isLoggedIn = Boolean(global.STATE?.auth?.isLoggedIn);
    if (!isLoggedIn) return "signed_out";
    const info = getTokenInfo();
    if (!info.token) return "no_token";
    if (info.isExpired) return "expired";
    if (info.hasWriteScope) return "write_ready";
    if (info.hasReadScope) return "readonly_only";
    return "no_cal_scope";
  }

  // ---------- Pending Queue (Offline / Expired Token Resilience) ----------

  function loadPendingOps() {
    try {
      const raw = localStorage.getItem(PENDING_QUEUE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function _savePendingOps(ops) {
    try { localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(ops.slice(-100))); } catch (_) {}
  }

  function enqueuePendingOp(op) {
    const ops = loadPendingOps();
    // Deduplicate by localId so rapid drags/edits coalesce cleanly
    const idx = ops.findIndex(x => x.localId && op.localId && String(x.localId) === String(op.localId));
    const entry = { ...op, queuedAt: Date.now() };
    if (idx >= 0) {
      if (ops[idx].action === "create" && op.action === "delete") {
        ops.splice(idx, 1); // Never created remotely; just drop
      } else if (ops[idx].action === "create" && op.action === "update") {
        ops[idx] = { ...entry, action: "create" };
      } else {
        ops[idx] = entry;
      }
    } else {
      ops.push(entry);
    }
    _savePendingOps(ops);
    _emitSyncState();
  }

  function clearPendingOpForLocalId(localId) {
    const ops = loadPendingOps().filter(x => String(x.localId) !== String(localId));
    _savePendingOps(ops);
  }

  // ---------- Incremental SyncToken Store ----------

  function _loadSyncTokens() {
    try {
      const raw = localStorage.getItem(SYNC_TOKENS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function _saveSyncToken(email, calId, token) {
    const map = _loadSyncTokens();
    const key = `${String(email || "").toLowerCase()}::${calId}`;
    if (token) map[key] = token;
    else delete map[key];
    try { localStorage.setItem(SYNC_TOKENS_KEY, JSON.stringify(map)); } catch (_) {}
  }

  function _getSyncToken(email, calId) {
    const map = _loadSyncTokens();
    return map[`${String(email || "").toLowerCase()}::${calId}`] || "";
  }

  function clearAllSyncTokens() {
    try { localStorage.removeItem(SYNC_TOKENS_KEY); } catch (_) {}
  }

  // ---------- Status Snapshot ----------

  function getSyncStatusInfo() {
    const pendingCount = loadPendingOps().length;
    const online = typeof navigator === "undefined" ? true : navigator.onLine !== false;
    const authMode = getAuthAccessMode();
    let label = "Sync ready";
    let tone = "neutral";

    if (!online) {
      label = pendingCount > 0 ? `Offline · ${pendingCount} pending` : "Offline";
      tone = "warn";
    } else if (SYNC_STATE.isSyncing) {
      label = "Syncing…";
      tone = "syncing";
    } else if (pendingCount > 0) {
      label = `Pending changes (${pendingCount})`;
      tone = "warn";
    } else if (authMode === "readonly_only") {
      label = "Read-only · Grant write";
      tone = "warn";
    } else if (authMode === "expired") {
      label = "Session expired · Reconnect";
      tone = "warn";
    } else if (SYNC_STATE.lastSyncedAt) {
      const t = new Date(SYNC_STATE.lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const diffSec = Math.round((Date.now() - SYNC_STATE.lastSyncedAt) / 1000);
      label = diffSec < 60 ? "Synced just now" : `Synced · ${t}`;
      tone = "ok";
    } else if (authMode === "write_ready") {
      label = "Two-way sync ready";
      tone = "ok";
    }

    return {
      status: SYNC_STATE.status,
      label,
      tone,
      authMode,
      pendingCount,
      online,
      lastSyncedAt: SYNC_STATE.lastSyncedAt,
      lastError: SYNC_STATE.lastError,
      email: getActiveGoogleEmail()
    };
  }

  // ---------- Incremental Authorization (One-Click Write Upgrade) ----------

  async function requestWriteAccessIncremental({ silent = false } = {}) {
    const email = getActiveGoogleEmail();
    if (typeof global.requestGoogleCalendarToken !== "function") {
      throw new Error("Google OAuth helper is not loaded.");
    }
    const token = await global.requestGoogleCalendarToken(email, !silent, FULL_WRITE_SCOPE);
    if (token) {
      _emitSyncState();
      // Immediately flush any queued local edits and pull calendars
      await flushPendingQueue();
      await syncAll({ silent: false, forceFull: false });
    }
    return token;
  }

  // ---------- Metadata Serialization via extendedProperties.private ----------

  function encodeExtendedPrivate(ev) {
    const U = global.CalDateUtils;
    const norm = U.normalizeEvent(ev);
    const coreObj = {
      cat: norm.event_type || "",
      pri: norm.priority || "Medium",
      st: norm.status || "Planned",
      tags: (norm.tags || []).slice(0, 12),
      meet: norm.meeting_link || "",
      lid: String(norm.id || ""),
      wr: norm.in_weekly_report ? 1 : 0
    };
    const priv = {
      matsci_v: "1",
      matsci_core: JSON.stringify(coreObj).slice(0, 1000)
    };
    if (norm.checklist && norm.checklist.length) {
      // Compact tuple list [[0|1, text], ...] safely under 1024-byte Google property cap
      const tuples = [];
      for (const c of norm.checklist) {
        tuples.push([c.done ? 1 : 0, String(c.text || "").slice(0, 140)]);
        if (JSON.stringify(tuples).length > 960) {
          tuples.pop();
          break;
        }
      }
      priv.matsci_chk = JSON.stringify(tuples);
    }
    if (norm.collaborators && norm.collaborators.length) {
      const roleMap = {};
      norm.collaborators.forEach(c => {
        const key = (c.email || c.name || "").toLowerCase();
        if (key && c.role) roleMap[key] = c.role;
      });
      if (Object.keys(roleMap).length) {
        priv.matsci_roles = JSON.stringify(roleMap).slice(0, 1000);
      }
    }
    return priv;
  }

  function decodeExtendedPrivate(priv) {
    if (!priv || typeof priv !== "object") return null;
    if (!priv.matsci_core && !priv.matsci_v) return null;
    const out = {};
    try {
      if (priv.matsci_core) {
        const core = JSON.parse(priv.matsci_core);
        if (core.cat) out.event_type = core.cat;
        if (core.pri) out.priority = core.pri;
        if (core.st) out.status = core.st;
        if (Array.isArray(core.tags)) out.tags = core.tags;
        if (core.meet) out.meeting_link = core.meet;
        if (core.lid) out._localOriginId = core.lid;
        if (core.wr !== undefined) out.in_weekly_report = core.wr ? 1 : 0;
      }
    } catch (_) {}
    try {
      if (priv.matsci_chk) {
        const tuples = JSON.parse(priv.matsci_chk);
        if (Array.isArray(tuples)) {
          out.checklist = tuples.map((t, idx) => ({
            id: `chk_g_${idx}_${Date.now()}`,
            done: Boolean(t[0]),
            text: String(t[1] || "")
          })).filter(c => c.text);
        }
      }
    } catch (_) {}
    try {
      if (priv.matsci_roles) {
        out.roleMap = JSON.parse(priv.matsci_roles);
      }
    } catch (_) {}
    return out;
  }

  // ---------- Event Resource Conversion (App <-> Google Calendar v3) ----------

  function toGoogleEventResource(ev) {
    const U = global.CalDateUtils;
    const norm = U.normalizeEvent(ev);
    const tz = U.getActiveTimezone();

    let startObj, endObj;
    if (norm.all_day) {
      // Exact Google Calendar all-day format: timezone-naive YYYY-MM-DD, end.date EXCLUSIVE
      startObj = { date: norm.start_date };
      endObj = { date: U.addDaysIso(norm.end_date || norm.start_date, 1) };
    } else {
      const sTime = norm.start_time || "09:00";
      let eDate = norm.end_date || norm.start_date;
      let eTime = norm.end_time || "10:00";
      if (eDate === norm.start_date && U.parseTimeToMinutes(eTime) <= U.parseTimeToMinutes(sTime)) {
        eTime = U.minutesToTimeStr(U.parseTimeToMinutes(sTime) + 60);
      }
      startObj = { dateTime: U.buildRfc3339DateTime(norm.start_date, sTime, tz), timeZone: tz };
      endObj = { dateTime: U.buildRfc3339DateTime(eDate, eTime, tz), timeZone: tz };
    }

    const resource = {
      summary: norm.title || "Untitled Event",
      location: norm.instrument_or_location || "",
      description: norm.description || "",
      start: startObj,
      end: endObj,
      status: norm.status === "Cancelled" ? "cancelled" : "confirmed",
      extendedProperties: {
        private: encodeExtendedPrivate(norm)
      }
    };

    if (norm.rrule) {
      const cleanRule = norm.rrule.replace(/^RRULE:/i, "").trim();
      if (cleanRule) resource.recurrence = [`RRULE:${cleanRule}`];
    } else if (norm.googleEventId) {
      resource.recurrence = null;
    }

    // Attendees (merge collaborators with valid emails + admin participants with emails)
    const attendeeMap = new Map();
    (norm.collaborators || []).forEach(c => {
      if (c.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) {
        attendeeMap.set(c.email.toLowerCase(), {
          email: c.email.toLowerCase(),
          displayName: c.name || c.email
        });
      }
    });
    if (Array.isArray(norm.participant_emails)) {
      norm.participant_emails.forEach(em => {
        const clean = String(em || "").trim().toLowerCase();
        if (clean && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) && !attendeeMap.has(clean)) {
          attendeeMap.set(clean, { email: clean });
        }
      });
    }
    if (attendeeMap.size > 0) {
      resource.attendees = Array.from(attendeeMap.values());
    }

    // Reminders
    if (Number.isFinite(norm.reminder_minutes) && norm.reminder_minutes >= 0) {
      resource.reminders = norm.reminder_minutes === 0
        ? { useDefault: false, overrides: [] }
        : { useDefault: false, overrides: [{ method: "popup", minutes: norm.reminder_minutes }] };
    }

    // Optional Google Meet creation
    if (norm.attach_google_meet && !norm.meeting_link) {
      resource.conferenceData = {
        createRequest: {
          requestId: `matsci-meet-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          conferenceSolutionKey: { type: "hangoutsMeet" }
        }
      };
    }

    return resource;
  }

  function fromGoogleEventResource(item, calMeta = {}) {
    const U = global.CalDateUtils;
    if (!item || typeof item !== "object") return null;
    const tz = U.getActiveTimezone();
    const dates = U.parseGoogleEventDates(item.start, item.end, tz);
    const meta = decodeExtendedPrivate(item.extendedProperties?.private) || {};
    const roleMap = meta.roleMap || {};

    // Extract Google Meet / Conference URL
    let meetUrl = meta.meeting_link || item.hangoutLink || "";
    if (!meetUrl && Array.isArray(item.conferenceData?.entryPoints)) {
      const video = item.conferenceData.entryPoints.find(ep => ep.entryPointType === "video" && ep.uri);
      if (video) meetUrl = video.uri;
    }

    // Extract Attendees + RSVP statuses
    const collaborators = (item.attendees || []).map(a => {
      const em = String(a.email || "").trim().toLowerCase();
      const name = a.displayName || em.split("@")[0] || "Attendee";
      return {
        name,
        email: em,
        role: roleMap[em] || roleMap[name.toLowerCase()] || (a.organizer ? "Lead" : "Collaborator"),
        rsvp: a.responseStatus || "needsAction"
      };
    });

    // Extract RRULE
    let rrule = "";
    if (Array.isArray(item.recurrence)) {
      const rr = item.recurrence.find(r => /^RRULE:/i.test(String(r)));
      if (rr) rrule = String(rr).replace(/^RRULE:/i, "").trim();
    }

    // Extract reminder
    let reminderMinutes = 30;
    if (item.reminders) {
      if (item.reminders.useDefault === false) {
        const firstOv = (item.reminders.overrides || [])[0];
        reminderMinutes = firstOv ? Number(firstOv.minutes || 0) : 0;
      }
    }

    const calName = calMeta.summary || item._gcalCalendarName || "Google Calendar";
    const calId = calMeta.id || item._gcalCalendarId || "primary";
    const calColor = calMeta.backgroundColor || item._gcalCalendarColor || "";
    const isHolidayCal = /holiday/i.test(calName) || /holiday@group/i.test(calId);

    const rawDesc = String(item.description || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ").trim();

    return U.normalizeEvent({
      title: item.summary || "Google Calendar Event",
      event_type: meta.event_type || (isHolidayCal ? "Personal" : "Google Calendar Sync"),
      instrument_or_location: item.location || "",
      all_day: dates.all_day,
      start_date: dates.start_date,
      end_date: dates.end_date,
      start_time: dates.start_time,
      end_time: dates.end_time,
      rrule,
      priority: meta.priority || "Medium",
      status: meta.status || (item.status === "cancelled" ? "Cancelled" : "Planned"),
      tags: meta.tags || [],
      checklist: meta.checklist || [],
      collaborators,
      meeting_link: meetUrl,
      reminder_minutes: reminderMinutes,
      description: rawDesc,
      syncedWithGoogle: true,
      googleEventId: item.id,
      googleCalendarId: calId,
      googleCalendarName: calName,
      googleCalendarColor: calColor,
      googleHtmlLink: item.htmlLink || "",
      googleUpdatedAt: item.updated || "",
      in_weekly_report: meta.in_weekly_report !== undefined ? meta.in_weekly_report : 0,
      visibility: "Private",
      allowed_users: []
    });
  }

  // ---------- Google REST API Helpers ----------

  async function _gcalFetch(path, { method = "GET", body = null, token = null } = {}) {
    const tok = token || getTokenInfo().token;
    if (!tok) {
      const err = new Error("No Google OAuth token available.");
      err.status = 401;
      throw err;
    }
    const headers = { Authorization: `Bearer ${tok}` };
    if (body !== null) headers["Content-Type"] = "application/json";
    const res = await fetch(`${GCAL_API}${path}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined
    });
    if (res.status === 204) return null;
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (_) {}
    if (!res.ok) {
      const msg = json?.error?.message || `Google Calendar API HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      err.reason = json?.error?.errors?.[0]?.reason || "";
      throw err;
    }
    return json;
  }

  async function fetchCalendarList(token = null) {
    const data = await _gcalFetch("/users/me/calendarList?maxResults=50", { token });
    const items = (data?.items || []).filter(c => c && c.id).map(c => ({
      id: c.id,
      summary: c.summaryOverride || c.summary || c.id,
      backgroundColor: c.backgroundColor || "#0369a1",
      foregroundColor: c.foregroundColor || "#ffffff",
      primary: Boolean(c.primary),
      selected: c.selected !== false,
      accessRole: c.accessRole || "reader",
      writable: c.accessRole === "owner" || c.accessRole === "writer"
    }));
    items.sort((a, b) => (b.primary ? 1 : 0) - (a.primary ? 1 : 0) || (b.writable ? 1 : 0) - (a.writable ? 1 : 0) || a.summary.localeCompare(b.summary));

    if (global.CalCategories) {
      const prev = global.CalCategories.getSettings();
      const patch = { googleCalendars: items };
      if (!prev.visibleCalendarIds) {
        patch.visibleCalendarIds = items.filter(c => c.selected || c.primary).map(c => c.id);
      }
      if (!items.some(c => c.id === prev.defaultTargetCalendarId && c.writable)) {
        const primary = items.find(c => c.primary && c.writable) || items.find(c => c.writable);
        if (primary) patch.defaultTargetCalendarId = primary.id;
      }
      global.CalCategories.updateSettings(patch);
    }
    return items;
  }

  // ---------- Push CRUD (App -> Google Calendar) ----------

  async function pushEventToGoogle(ev, { targetCalendarId = null, silent = false } = {}) {
    if (!ev) return { synced: false, reason: "missing_event" };
    const settings = global.CalCategories ? global.CalCategories.getSettings() : {};
    const calId = targetCalendarId || ev.googleCalendarId || settings.defaultTargetCalendarId || "primary";
    const info = getTokenInfo();
    const online = typeof navigator === "undefined" ? true : navigator.onLine !== false;

    if (!online || !info.token || info.isExpired || !info.hasWriteScope) {
      enqueuePendingOp({
        action: ev.googleEventId ? "update" : "create",
        localId: ev.id,
        calendarId: calId,
        googleEventId: ev.googleEventId || "",
        sendUpdates: Boolean(ev.send_updates),
        attachGoogleMeet: Boolean(ev.attach_google_meet)
      });
      return {
        synced: false,
        queued: true,
        reason: !online ? "offline" : (!info.hasWriteScope ? "needs_write_scope" : "token_expired")
      };
    }

    const resource = toGoogleEventResource(ev);
    const params = new URLSearchParams();
    params.set("sendUpdates", ev.send_updates ? "all" : "none");
    if (resource.conferenceData) params.set("conferenceDataVersion", "1");

    try {
      let resp;
      if (ev.googleEventId) {
        const prevCalId = ev.googleCalendarId || calId;
        if (prevCalId && prevCalId !== calId) {
          // Move event to new calendar first
          try {
            await _gcalFetch(`/calendars/${encodeURIComponent(prevCalId)}/events/${encodeURIComponent(ev.googleEventId)}/move?destination=${encodeURIComponent(calId)}`, {
              method: "POST", token: info.token
            });
          } catch (_) {}
        }
        try {
          resp = await _gcalFetch(`/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(ev.googleEventId)}?${params.toString()}`, {
            method: "PATCH", body: resource, token: info.token
          });
        } catch (patchErr) {
          if (patchErr.status === 404 || patchErr.status === 410) {
            resp = await _gcalFetch(`/calendars/${encodeURIComponent(calId)}/events?${params.toString()}`, {
              method: "POST", body: resource, token: info.token
            });
          } else {
            throw patchErr;
          }
        }
      } else {
        resp = await _gcalFetch(`/calendars/${encodeURIComponent(calId)}/events?${params.toString()}`, {
          method: "POST", body: resource, token: info.token
        });
      }

      if (resp && resp.id) {
        const calMeta = (settings.googleCalendars || []).find(c => c.id === calId);
        ev.syncedWithGoogle = true;
        ev.googleEventId = resp.id;
        ev.googleCalendarId = calId;
        ev.googleCalendarName = calMeta?.summary || ev.googleCalendarName || "Google Calendar";
        ev.googleCalendarColor = calMeta?.backgroundColor || ev.googleCalendarColor || "";
        ev.googleHtmlLink = resp.htmlLink || ev.googleHtmlLink || "";
        ev.googleUpdatedAt = resp.updated || new Date().toISOString();
        if (resp.hangoutLink && !ev.meeting_link) ev.meeting_link = resp.hangoutLink;
        if (Array.isArray(resp.attendees)) {
          const rsvpMap = new Map(resp.attendees.map(a => [String(a.email || "").toLowerCase(), a.responseStatus || "needsAction"]));
          (ev.collaborators || []).forEach(c => {
            if (c.email && rsvpMap.has(c.email.toLowerCase())) {
              c.rsvp = rsvpMap.get(c.email.toLowerCase());
            }
          });
        }
        delete ev._pendingSync;
        clearPendingOpForLocalId(ev.id);
        SYNC_STATE.lastSyncedAt = Date.now();
        _emitSyncState();
      }
      return { synced: true, remote: resp };
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        enqueuePendingOp({
          action: ev.googleEventId ? "update" : "create",
          localId: ev.id,
          calendarId: calId,
          googleEventId: ev.googleEventId || ""
        });
        SYNC_STATE.lastError = err.message;
        _emitSyncState();
      }
      if (!silent && typeof global.showToast === "function") {
        global.showToast(`Saved locally; Google Calendar sync pending (${err.message}).`, "warn");
      }
      return { synced: false, error: err.message };
    }
  }

  async function deleteEventFromGoogle(ev, { silent = true } = {}) {
    if (!ev || !ev.googleEventId) return { synced: true };
    const calId = ev.googleCalendarId || "primary";
    const info = getTokenInfo();
    const online = typeof navigator === "undefined" ? true : navigator.onLine !== false;
    if (!online || !info.token || info.isExpired || !info.hasWriteScope) {
      enqueuePendingOp({
        action: "delete",
        localId: ev.id,
        calendarId: calId,
        googleEventId: ev.googleEventId
      });
      return { synced: false, queued: true };
    }
    try {
      await _gcalFetch(`/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(ev.googleEventId)}?sendUpdates=${ev.send_updates ? "all" : "none"}`, {
        method: "DELETE", token: info.token
      });
      clearPendingOpForLocalId(ev.id);
      SYNC_STATE.lastSyncedAt = Date.now();
      _emitSyncState();
      return { synced: true };
    } catch (err) {
      if (err.status === 404 || err.status === 410) {
        clearPendingOpForLocalId(ev.id);
        return { synced: true };
      }
      enqueuePendingOp({
        action: "delete",
        localId: ev.id,
        calendarId: calId,
        googleEventId: ev.googleEventId
      });
      if (!silent && typeof global.showToast === "function") {
        global.showToast(`Deleted locally; Google Calendar delete queued (${err.message}).`, "warn");
      }
      return { synced: false, error: err.message };
    }
  }

  async function flushPendingQueue() {
    const ops = loadPendingOps();
    if (!ops.length) return { flushed: 0, remaining: 0 };
    const info = getTokenInfo();
    if (!info.token || info.isExpired || !info.hasWriteScope) {
      return { flushed: 0, remaining: ops.length };
    }
    let flushed = 0;
    for (const op of ops) {
      if (op.action === "delete" && op.googleEventId) {
        const res = await deleteEventFromGoogle({
          id: op.localId,
          googleEventId: op.googleEventId,
          googleCalendarId: op.calendarId
        }, { silent: true });
        if (res.synced) flushed++;
      } else {
        const localEv = (global.STATE?.schedule || []).find(s => String(s.id) === String(op.localId));
        if (!localEv) {
          clearPendingOpForLocalId(op.localId);
          continue;
        }
        const res = await pushEventToGoogle(localEv, { targetCalendarId: op.calendarId, silent: true });
        if (res.synced) flushed++;
      }
    }
    return { flushed, remaining: loadPendingOps().length };
  }

  // ---------- Pull Sync (Google -> App with Incremental syncToken) ----------

  async function _pullSingleCalendar(cal, email, token, { forceFull = false } = {}) {
    let syncToken = forceFull ? "" : _getSyncToken(email, cal.id);
    const allItems = [];
    let nextPageToken = "";
    let newSyncToken = "";
    let usedIncremental = Boolean(syncToken);

    const runLoop = async (useSyncTok) => {
      allItems.length = 0;
      nextPageToken = "";
      newSyncToken = "";
      for (let page = 0; page < 6; page++) {
        const p = new URLSearchParams();
        p.set("maxResults", "250");
        if (useSyncTok) {
          p.set("syncToken", useSyncTok);
          p.set("showDeleted", "true");
        } else {
          // Fetch full master events (singleEvents=false) so RRULE & extendedProperties stay intact!
          const dMin = new Date(Date.now() - 180 * 86400000).toISOString();
          p.set("timeMin", dMin);
          p.set("showDeleted", "false");
        }
        if (nextPageToken) p.set("pageToken", nextPageToken);
        const res = await _gcalFetch(`/calendars/${encodeURIComponent(cal.id)}/events?${p.toString()}`, { token });
        if (Array.isArray(res?.items)) allItems.push(...res.items);
        if (res?.nextSyncToken) newSyncToken = res.nextSyncToken;
        if (res?.nextPageToken) nextPageToken = res.nextPageToken;
        else break;
      }
    };

    try {
      await runLoop(syncToken);
    } catch (err) {
      if (err.status === 410 && syncToken) {
        // Google expired syncToken -> clean full re-sync automatically
        _saveSyncToken(email, cal.id, "");
        usedIncremental = false;
        await runLoop("");
      } else {
        throw err;
      }
    }

    if (newSyncToken) _saveSyncToken(email, cal.id, newSyncToken);
    return { items: allItems, cal, usedIncremental };
  }

  function _persistScheduleAfterSync(reasonLabel, skipCloud = false) {
    if (typeof global.getActivePersonalWorkspaceEmail === "function") {
      const activeUserEmail = global.getActivePersonalWorkspaceEmail();
      if (activeUserEmail && global.STATE?.usersRegistry?.[activeUserEmail]) {
        const u = global.STATE.usersRegistry[activeUserEmail];
        u.workspace = u.workspace || {};
        u.workspace.schedule = (global.STATE.schedule || []).filter(s => !s._sharedFromAdmin);
        if (typeof global.persistUsersRegistryLocal === "function") global.persistUsersRegistryLocal();
        if (!skipCloud && typeof global.syncDatabaseToCloudInstant === "function") {
          global.syncDatabaseToCloudInstant(reasonLabel, true);
        }
        return;
      }
    }
    if (typeof global.saveStaticDb === "function") {
      global.saveStaticDb({ skipCloudPush: Boolean(skipCloud) });
    }
  }

  async function syncAll({ silent = false, forceFull = false, forceToken = null } = {}) {
    if (SYNC_STATE.isSyncing) return null;
    if (!global.STATE?.auth?.isLoggedIn) {
      if (!silent && typeof global.showToast === "function") {
        global.showToast("Please sign in with your Google account to sync Google Calendar.", "info");
        if (typeof global.openAuthModal === "function") global.openAuthModal("signin");
      }
      return null;
    }

    SYNC_STATE.isSyncing = true;
    SYNC_STATE.lastError = "";
    _emitSyncState();

    const email = getActiveGoogleEmail();
    const info = getTokenInfo();
    const activeToken = forceToken || (!info.isExpired ? info.token : "");
    let imported = 0, updated = 0, removed = 0, flushed = 0;
    let usedRestApi = false;

    try {
      // 1. Flush pending local writes first if write scope is active
      if (activeToken && info.hasWriteScope) {
        const fRes = await flushPendingQueue();
        flushed = fRes.flushed;
      }

      // 2. Pull via Google Calendar REST API v3 (calendarList + incremental syncToken per calendar)
      if (activeToken && (info.hasReadScope || forceToken)) {
        try {
          const calendars = await fetchCalendarList(activeToken);
          const pendingIds = new Set(loadPendingOps().map(o => String(o.localId)));
          const targets = calendars.filter(c => c.selected || c.primary).slice(0, 12);
          const pulls = await Promise.allSettled(
            targets.map(cal => _pullSingleCalendar(cal, email, activeToken, { forceFull }))
          );

          for (const pr of pulls) {
            if (pr.status !== "fulfilled") {
              if (pr.reason?.status === 401 || pr.reason?.status === 403) throw pr.reason;
              continue;
            }
            const { items, cal } = pr.value;
            for (const item of items) {
              if (!item || !item.id) continue;
              // Handle remote cancellations from incremental syncToken
              if (item.status === "cancelled") {
                const idx = (global.STATE.schedule || []).findIndex(s => s.googleEventId === item.id);
                if (idx >= 0 && !pendingIds.has(String(global.STATE.schedule[idx].id))) {
                  global.STATE.schedule.splice(idx, 1);
                  removed++;
                }
                continue;
              }
              if (!item.start) continue;
              const converted = fromGoogleEventResource(item, cal);
              if (!converted) continue;

              const existingIdx = (global.STATE.schedule || []).findIndex(s =>
                (s.googleEventId && s.googleEventId === converted.googleEventId) ||
                (s.syncedWithGoogle && s.title === converted.title && s.start_date === converted.start_date)
              );

              if (existingIdx >= 0) {
                const localEv = global.STATE.schedule[existingIdx];
                // Conflict protection: never overwrite an event with unsynced local edits
                if (pendingIds.has(String(localEv.id))) continue;
                global.STATE.schedule[existingIdx] = {
                  ...localEv,
                  ...converted,
                  id: localEv.id,
                  // Preserve local visibility/participants if not overwritten
                  visibility: localEv.visibility || converted.visibility,
                  allowed_users: localEv.allowed_users || converted.allowed_users,
                  participants: localEv.participants || converted.participants
                };
                updated++;
              } else {
                global.STATE.schedule.unshift({
                  ...converted,
                  id: Date.now() + Math.floor(Math.random() * 100000)
                });
                imported++;
              }
            }
          }
          usedRestApi = true;
        } catch (apiErr) {
          console.warn("Google Calendar REST API sync issue:", apiErr);
          SYNC_STATE.lastError = apiErr.message || "Google API error";
          if (!silent && (apiErr.status === 401 || apiErr.status === 403)) {
            if (typeof global.showToast === "function") {
              global.showToast("Google Calendar permission needed — click 'Grant Write Access to Sync' to reconnect.", "warn");
            }
          }
        }
      }

      // 3. Fallback read-only iCal channel if REST API wasn't authorized yet
      if (!usedRestApi) {
        const savedUrl = typeof global.getSavedGoogleCalendarIcsUrl === "function" ? global.getSavedGoogleCalendarIcsUrl(email) : "";
        const feedUrls = [];
        if (savedUrl) feedUrls.push({ url: savedUrl, name: `Google Calendar (${email})` });
        else if (email) feedUrls.push({ url: `https://calendar.google.com/calendar/ical/${encodeURIComponent(email)}/public/basic.ics`, name: `Google Calendar (${email})` });
        feedUrls.push({ url: "https://calendar.google.com/calendar/ical/en.south_korea%23holiday%40group.v.calendar.google.com/public/basic.ics", name: "Holidays in South Korea" });

        for (const f of feedUrls) {
          if (typeof global.fetchGoogleIcsViaCorsRelay !== "function") continue;
          const icsText = await global.fetchGoogleIcsViaCorsRelay(f.url);
          if (!icsText) continue;
          const res = importIcsTextIntoState(icsText, { calendarName: f.name, silent: true, skipPersist: true });
          imported += res.imported;
          updated += res.updated;
        }
      }

      // Auto-heal any legacy all-day records across STATE.schedule
      if (Array.isArray(global.STATE.schedule)) {
        global.STATE.schedule = global.STATE.schedule.map(ev => global.CalDateUtils.normalizeEvent(ev)).filter(Boolean);
      }

      _persistScheduleAfterSync(`Google Calendar Two-Way Sync (${email})`, false);
      if (typeof global.applyActiveWorkspaceData === "function") global.applyActiveWorkspaceData();
      if (typeof global.renderMonthlyCalendar === "function") global.renderMonthlyCalendar();
      if (typeof global.renderScheduleList === "function") global.renderScheduleList();
      if (typeof global.renderDashboardSchedule === "function") global.renderDashboardSchedule();

      SYNC_STATE.lastSyncedAt = Date.now();
      SYNC_STATE.lastFocusSyncMs = Date.now();
      SYNC_STATE.status = "synced";

      if (!silent && typeof global.showToast === "function") {
        const parts = [];
        if (imported) parts.push(`${imported} new`);
        if (updated) parts.push(`${updated} updated`);
        if (removed) parts.push(`${removed} removed`);
        if (flushed) parts.push(`${flushed} pushed`);
        const summary = parts.length ? parts.join(", ") : "everything up to date";
        global.showToast(
          usedRestApi
            ? `Google Calendar synced (${email}): ${summary}.`
            : `Calendar refreshed (${summary}). Grant write access for full two-way Google Calendar sync.`,
          usedRestApi ? "success" : "info"
        );
      }
      return { usedRestApi, imported, updated, removed, flushed };
    } finally {
      SYNC_STATE.isSyncing = false;
      _emitSyncState();
    }
  }

  function importIcsTextIntoState(icsText, { calendarName = "Imported Calendar", silent = false, skipPersist = false } = {}) {
    const U = global.CalDateUtils;
    const parsed = U.parseIcsEvents(icsText, { calendarName });
    if (!parsed.events.length) {
      if (!silent && typeof global.showToast === "function") {
        global.showToast("No valid events found in that .ics file.", "warn");
      }
      return { imported: 0, updated: 0, total: 0 };
    }
    let imported = 0, updated = 0;
    const list = global.STATE.schedule || (global.STATE.schedule = []);
    for (const ev of parsed.events) {
      const idx = list.findIndex(s =>
        (ev.googleEventId && s.googleEventId === ev.googleEventId) ||
        (s.title === ev.title && s.start_date === ev.start_date && Boolean(s.all_day) === Boolean(ev.all_day))
      );
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...ev, id: list[idx].id };
        updated++;
      } else {
        list.unshift({ ...ev, id: Date.now() + Math.floor(Math.random() * 100000) });
        imported++;
      }
    }
    if (!skipPersist) {
      _persistScheduleAfterSync(`Import ICS (${parsed.calendarName})`, false);
      if (typeof global.applyActiveWorkspaceData === "function") global.applyActiveWorkspaceData();
      if (typeof global.renderMonthlyCalendar === "function") global.renderMonthlyCalendar();
      if (typeof global.renderScheduleList === "function") global.renderScheduleList();
    }
    if (!silent && typeof global.showToast === "function") {
      global.showToast(`Imported ${imported + updated} event(s) from ${parsed.calendarName} (${imported} new, ${updated} updated).`, "success");
    }
    return { imported, updated, total: parsed.events.length };
  }

  // Smart auto-sync on window focus (throttled >= 90s, respects user setting)
  if (typeof window !== "undefined") {
    window.addEventListener("focus", () => {
      const settings = global.CalCategories ? global.CalCategories.getSettings() : {};
      if (!settings.autoSyncOnFocus) return;
      const tab = document.getElementById("tab-calendar") || document.getElementById("tab-schedule");
      if (!tab || !tab.classList.contains("active")) return;
      if (Date.now() - SYNC_STATE.lastFocusSyncMs < 90000) return;
      const authMode = getAuthAccessMode();
      if (authMode === "write_ready" || authMode === "readonly_only") {
        syncAll({ silent: true });
      }
    });
    window.addEventListener("online", () => {
      _emitSyncState();
      if (loadPendingOps().length > 0 && getAuthAccessMode() === "write_ready") {
        syncAll({ silent: true });
      }
    });
    window.addEventListener("offline", () => _emitSyncState());
  }

  global.CalendarGcalSync = {
    FULL_WRITE_SCOPE,
    getActiveGoogleEmail,
    getTokenInfo,
    getAuthAccessMode,
    getSyncStatusInfo,
    onSyncStateChange,
    loadPendingOps,
    clearAllSyncTokens,
    requestWriteAccessIncremental,
    fetchCalendarList,
    encodeExtendedPrivate,
    decodeExtendedPrivate,
    toGoogleEventResource,
    fromGoogleEventResource,
    pushEventToGoogle,
    deleteEventFromGoogle,
    flushPendingQueue,
    syncAll,
    importIcsTextIntoState
  };
})(window);
