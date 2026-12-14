// ============================================================================
// Research & Computational Lab Logbook (Day · Week · Month)
// Daily Lab Check-In/Out, Research Progress Tracking & HPC Simulation Logbook
// Integrated with Workspace Storage, Cloud Sync, CastAn & Weekly Report
// ============================================================================

(function () {
  "use strict";

  const LOGBOOK_CATEGORIES = [
    "DFT Simulation",
    "Post-Processing",
    "Analysis & Plotting",
    "Manuscript Writing",
    "Literature Review",
    "Group Meeting / Admin"
  ];

  const CALC_CODES = ["CASTEP", "VASP", "Wannier90", "Quantum ESPRESSO", "Phonopy", "Python / ML", "Other"];
  const CALC_TYPES = ["GeomOpt", "SCF / Band+PDOS", "Optics", "Berry Polarization", "Phonon / DFPT", "AIMD", "NEB / Barrier", "Workflow"];
  const CALC_STATUSES = ["Planned", "Queued", "Running", "Converged", "Warning", "Failed"];
  const TASK_STATUSES = ["Planned", "In Progress", "Completed", "Blocked"];

  window.LAB_LOGBOOK_STATE = {
    viewMode: "day", // "day" | "week" | "month"
    selectedDate: "", // YYYY-MM-DD in KST (GMT+9)
    monthCursor: "",  // YYYY-MM
    searchQuery: "",
    filterStatus: "all",
    filterCode: "all",
    filterProject: "all",
    bound: false,
    liveClockTimer: null,
    data: {
      days: {},   // { "YYYY-MM-DD": { checkIn, checkOut, breakMin, focus, reflection, mood, checkedInAtMs, updatedAtMs } }
      tasks: [],  // [{ id, date, title, project, category, status, progress, hours, notes, ownerEmail, visibility, updatedAtMs }]
      calcs: []   // [{ id, date, jobName, code, functional, material, calcType, status, cluster, cores, wallHours, ecut, kmesh, resultSummary, folderPath, notes, ownerEmail, visibility, updatedAtMs }]
    }
  };

  function _lbEsc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _lbKstParts(dateObj = new Date()) {
    const kst = new Date(dateObj.getTime() + 9 * 3600 * 1000);
    const y = kst.getUTCFullYear();
    const m = String(kst.getUTCMonth() + 1).padStart(2, "0");
    const d = String(kst.getUTCDate()).padStart(2, "0");
    const hh = String(kst.getUTCHours()).padStart(2, "0");
    const mm = String(kst.getUTCMinutes()).padStart(2, "0");
    const ss = String(kst.getUTCSeconds()).padStart(2, "0");
    return {
      dateStr: `${y}-${m}-${d}`,
      monthStr: `${y}-${m}`,
      timeStr: `${hh}:${mm}`,
      clockStr: `${hh}:${mm}:${ss}`,
      year: y,
      monthIdx: kst.getUTCMonth(),
      dayNum: kst.getUTCDate(),
      dowSun0: kst.getUTCDay()
    };
  }

  function _lbTodayStr() {
    return _lbKstParts(new Date()).dateStr;
  }

  function _lbParseDateUtc(dateStr) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
    if (!m) return new Date(Date.UTC(2026, 0, 1));
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  }

  function _lbFmtDateUtc(dt) {
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function _lbShiftDate(dateStr, deltaDays) {
    const dt = _lbParseDateUtc(dateStr);
    dt.setUTCDate(dt.getUTCDate() + deltaDays);
    return _lbFmtDateUtc(dt);
  }

  function _lbWeekBoundsMonSun(dateStr) {
    const dt = _lbParseDateUtc(dateStr);
    const dow = dt.getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = dow === 0 ? -6 : (1 - dow);
    const mon = new Date(dt.getTime());
    mon.setUTCDate(mon.getUTCDate() + mondayOffset);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(mon.getTime());
      d.setUTCDate(mon.getUTCDate() + i);
      days.push(_lbFmtDateUtc(d));
    }
    return { start: days[0], end: days[6], days };
  }

  function _lbIsoWeekLabel(dateStr) {
    const dt = _lbParseDateUtc(dateStr);
    const dayNum = dt.getUTCDay() || 7;
    dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
    return `Week ${String(weekNo).padStart(2, "0")} · ${dt.getUTCFullYear()}`;
  }

  function _lbFormatHumanDate(dateStr, withWeekday = true) {
    const dt = _lbParseDateUtc(dateStr);
    const wdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const mons = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const d = dt.getUTCDate();
    const m = mons[dt.getUTCMonth()];
    const y = dt.getUTCFullYear();
    return withWeekday ? `${wdays[dt.getUTCDay()]}, ${m} ${d}, ${y}` : `${m} ${d}, ${y}`;
  }

  function _lbFormatMonthTitle(monthStr) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(monthStr || ""));
    if (!m) return monthStr;
    const mons = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return `${mons[Math.max(0, Math.min(11, Number(m[2]) - 1))]} ${m[1]}`;
  }

  function _lbParseTimeMin(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
    if (!m) return null;
    const h = Number(m[1]), mn = Number(m[2]);
    if (h < 0 || h > 23 || mn < 0 || mn > 59) return null;
    return h * 60 + mn;
  }

  function _lbComputeDayHours(dayObj, dateStr) {
    if (!dayObj || typeof dayObj !== "object") return { minutes: 0, hours: 0, isLive: false };
    const inMin = _lbParseTimeMin(dayObj.checkIn);
    if (inMin === null) return { minutes: 0, hours: 0, isLive: false };
    const brk = Math.max(0, Math.min(480, Number(dayObj.breakMin) || 0));
    const outMin = _lbParseTimeMin(dayObj.checkOut);
    if (outMin !== null) {
      let span = outMin - inMin;
      if (span < 0) span += 24 * 60; // overnight HPC monitor session
      const net = Math.max(0, span - brk);
      return { minutes: net, hours: net / 60, isLive: false };
    }
    const nowKst = _lbKstParts(new Date());
    if (dateStr === nowKst.dateStr) {
      const nowMin = _lbParseTimeMin(nowKst.timeStr) || 0;
      const span = Math.max(0, nowMin - inMin);
      const net = Math.max(0, span - brk);
      return { minutes: net, hours: net / 60, isLive: true };
    }
    return { minutes: 0, hours: 0, isLive: false };
  }

  function _lbFmtHours(hoursVal, compact = false) {
    const h = Math.max(0, Number(hoursVal) || 0);
    const totalMin = Math.round(h * 60);
    const hh = Math.floor(totalMin / 60);
    const mm = totalMin % 60;
    if (compact) return `${h.toFixed(1)}h`;
    return mm > 0 ? `${hh}h ${String(mm).padStart(2, "0")}m` : `${hh}h 00m`;
  }

  function _lbNormalizeData(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const cleanDays = {};
    if (src.days && typeof src.days === "object") {
      Object.entries(src.days).forEach(([k, v]) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v === "object") {
          const co = String(v.checkOut || "");
          let coLog = Array.isArray(v.checkOutLog) ? v.checkOutLog.filter(Boolean).map(String) : [];
          if (!coLog.length && co) coLog = [co];
          cleanDays[k] = {
            checkIn: String(v.checkIn || ""),
            checkOut: co,
            checkOutLog: coLog.slice(-12),
            breakMin: Math.max(0, Number(v.breakMin) || 0),
            focus: String(v.focus || ""),
            reflection: String(v.reflection || ""),
            mood: String(v.mood || "Focused"),
            visibility: "Private",
            updatedAtMs: Number(v.updatedAtMs) || 0
          };
        }
      });
    }
    const cleanTasks = (Array.isArray(src.tasks) ? src.tasks : [])
      .filter(t => t && typeof t === "object" && t.id && !_lbIsTombstoned(t.id))
      .map(t => ({
        id: String(t.id),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(t.date || "")) ? String(t.date) : _lbTodayStr(),
        title: String(t.title || "Untitled Research Task"),
        project: String(t.project || "General Research"),
        category: String(t.category || "DFT Simulation"),
        status: TASK_STATUSES.includes(t.status) ? t.status : "In Progress",
        progress: Math.max(0, Math.min(100, Number(t.progress) || 0)),
        hours: Math.max(0, Number(t.hours) || 0),
        notes: String(t.notes || ""),
        visibility: String(t.visibility || "Private"),
        updatedAtMs: Number(t.updatedAtMs) || 0
      }));
    const cleanCalcs = (Array.isArray(src.calcs) ? src.calcs : [])
      .filter(c => c && typeof c === "object" && c.id && !_lbIsTombstoned(c.id))
      .map(c => ({
        id: String(c.id),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(c.date || "")) ? String(c.date) : _lbTodayStr(),
        jobName: String(c.jobName || "Unnamed Run"),
        code: String(c.code || "CASTEP"),
        functional: String(c.functional || "PBE"),
        material: String(c.material || ""),
        calcType: String(c.calcType || "SCF / Band+PDOS"),
        status: CALC_STATUSES.includes(c.status) ? c.status : "Converged",
        cluster: String(c.cluster || "SKKU-HPC"),
        cores: Math.max(1, Number(c.cores) || 32),
        wallHours: Math.max(0, Number(c.wallHours) || 0),
        ecut: String(c.ecut || ""),
        kmesh: String(c.kmesh || ""),
        resultSummary: String(c.resultSummary || ""),
        folderPath: String(c.folderPath || ""),
        notes: String(c.notes || ""),
        visibility: String(c.visibility || "Private"),
        updatedAtMs: Number(c.updatedAtMs) || 0
      }));
    return { days: cleanDays, tasks: cleanTasks, calcs: cleanCalcs };
  }

  // Tombstones so deleted tasks/calcs never resurrect on background cloud pull
  function _lbGetDeletedMap() {
    try {
      const raw = localStorage.getItem("matsci_deleted_lab_logbook_map_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (_) {}
    return {};
  }

  function _lbAddTombstone(id) {
    const map = _lbGetDeletedMap();
    map[String(id)] = Date.now();
    try {
      localStorage.setItem("matsci_deleted_lab_logbook_map_v1", JSON.stringify(map));
    } catch (_) {}
  }

  function _lbIsTombstoned(id) {
    const map = _lbGetDeletedMap();
    return Object.prototype.hasOwnProperty.call(map, String(id));
  }

  window.getDeletedLabLogbookMap = _lbGetDeletedMap;
  window.mergeIncomingDeletedLabLogbook = function (remoteMap) {
    if (!remoteMap || typeof remoteMap !== "object") return;
    const localMap = _lbGetDeletedMap();
    let changed = false;
    Object.entries(remoteMap).forEach(([id, ts]) => {
      const nTs = Number(ts) || Date.now();
      if (!localMap[id] || nTs > localMap[id]) {
        localMap[id] = nTs;
        changed = true;
      }
    });
    if (changed) {
      try {
        localStorage.setItem("matsci_deleted_lab_logbook_map_v1", JSON.stringify(localMap));
      } catch (_) {}
    }
  };

  function _lbLocalKeyForCurrentScope() {
    const activePersonal = typeof getActivePersonalWorkspaceEmail === "function" ? getActivePersonalWorkspaceEmail() : null;
    if (activePersonal) return `matsci_lab_logbook_v1_user_${activePersonal}`;
    if (typeof STATE !== "undefined" && STATE.auth?.isLoggedIn && !STATE.auth?.isAdmin && STATE.auth?.email) {
      return `matsci_lab_logbook_v1_user_${String(STATE.auth.email).trim().toLowerCase()}`;
    }
    return "matsci_lab_logbook_v1_master";
  }

  function _lbCanEdit() {
    if (typeof STATE === "undefined" || !STATE.auth) return false;
    return Boolean(STATE.auth.isLoggedIn);
  }

  function _lbGetVisibleData() {
    const S = window.LAB_LOGBOOK_STATE;
    if (!_lbCanEdit()) return { days: {}, tasks: [], calcs: [] };
    return S.data;
  }

  function loadLabLogbookFromWorkspace() {
    const S = window.LAB_LOGBOOK_STATE;
    if (!_lbCanEdit()) {
      S.data = { days: {}, tasks: [], calcs: [] };
      if (!S.selectedDate) S.selectedDate = _lbTodayStr();
      if (!S.monthCursor) S.monthCursor = S.selectedDate.slice(0, 7);
      return;
    }
    const activePersonal = typeof getActivePersonalWorkspaceEmail === "function" ? getActivePersonalWorkspaceEmail() : null;
    let source = null;

    if (activePersonal && typeof STATE !== "undefined" && STATE.usersRegistry?.[activePersonal]) {
      const u = STATE.usersRegistry[activePersonal];
      u.workspace = u.workspace || {};
      if (u.workspace.lab_logbook && typeof u.workspace.lab_logbook === "object") {
        source = u.workspace.lab_logbook;
      }
    } else if (typeof STATE !== "undefined" && STATE.masterData?.lab_logbook) {
      source = STATE.masterData.lab_logbook;
    }

    if (!source) {
      try {
        const raw = localStorage.getItem(_lbLocalKeyForCurrentScope());
        if (raw) source = JSON.parse(raw);
      } catch (_) {}
    }

    S.data = _lbNormalizeData(source || { days: {}, tasks: [], calcs: [] });
    if (!S.selectedDate) S.selectedDate = _lbTodayStr();
    if (!S.monthCursor) S.monthCursor = S.selectedDate.slice(0, 7);
  }
  window.loadLabLogbookFromWorkspace = loadLabLogbookFromWorkspace;

  function _lbPersist(reason = "Lab Logbook Update") {
    const S = window.LAB_LOGBOOK_STATE;
    const payload = _lbNormalizeData(S.data);
    payload.updatedAtMs = Date.now();
    S.data = payload;

    try {
      localStorage.setItem(_lbLocalKeyForCurrentScope(), JSON.stringify(payload));
    } catch (_) {}

    if (typeof STATE !== "undefined") {
      const activePersonal = typeof getActivePersonalWorkspaceEmail === "function" ? getActivePersonalWorkspaceEmail() : null;
      if (activePersonal && STATE.usersRegistry?.[activePersonal]) {
        const u = STATE.usersRegistry[activePersonal];
        u.workspace = u.workspace || {};
        u.workspace.lab_logbook = payload;
        u.updatedAtMs = Date.now();
        if (typeof getGmt9NowStr === "function") u.lastUpdatedAt = getGmt9NowStr();
        if (typeof persistUsersRegistryLocal === "function") persistUsersRegistryLocal();
      } else {
        STATE.masterData = STATE.masterData || {};
        STATE.masterData.lab_logbook = payload;
        STATE.labLogbook = payload;
      }
      if (typeof saveStaticDb === "function") {
        saveStaticDb({ reason });
      }
    }
  }

  function _lbEnsureActiveMutationAllowed() {
    if (_lbCanEdit()) return true;
    if (typeof showToast === "function") {
      showToast("Sign in (Admin or Personal Account) to save daily check-ins, research tasks, and calculation logs.", "warning");
    }
    if (typeof openAuthModal === "function") openAuthModal("signin");
    return false;
  }

  // ---- Check-In / Check-Out & Day Attendance Actions ----
  function _lbSyncUnsavedDayInputs(dStr, baseObj) {
    const S = window.LAB_LOGBOOK_STATE;
    const cur = {
      checkIn: "", checkOut: "", checkOutLog: [], breakMin: 0,
      focus: "", reflection: "", mood: "Focused", visibility: "Private",
      ...(baseObj || {})
    };
    const todayStr = _lbTodayStr();
    if (dStr === S.selectedDate && document.getElementById("lb-day-checkin")) {
      const getV = (id) => document.getElementById(id)?.value;
      const domIn = getV("lb-day-checkin");
      const domOut = getV("lb-day-checkout");
      const domBrk = getV("lb-day-break");
      const domMood = getV("lb-day-mood");
      const domFocus = getV("lb-day-focus");
      const domRefl = getV("lb-day-reflection");
      if (!cur.checkIn && dStr === todayStr && typeof domIn === "string" && domIn.trim()) cur.checkIn = domIn.trim();
      if (cur.checkIn && typeof domOut === "string") cur.checkOut = domOut.trim();
      if (domBrk !== undefined && domBrk !== "") cur.breakMin = Math.max(0, Number(domBrk) || 0);
      if (domMood) cur.mood = domMood;
      if (typeof domFocus === "string") cur.focus = domFocus.trim();
      if (typeof domRefl === "string") cur.reflection = domRefl.trim();
    }
    return cur;
  }

  function labLogCheckInNow(dateStr = null) {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const todayStr = _lbTodayStr();
    const dStr = dateStr || S.selectedDate || todayStr;
    if (dStr !== todayStr) {
      if (typeof showToast === "function") {
        const msg = dStr > todayStr
          ? `Cannot check in for future date (${dStr}). Check-In is only allowed for Today (${todayStr} KST).`
          : `Cannot check in retroactively for past date (${dStr}). Check-In is only allowed for Today (${todayStr} KST).`;
        showToast(msg, "warning");
      }
      return;
    }
    const cur = _lbSyncUnsavedDayInputs(dStr, S.data.days[dStr]);
    if (cur.checkIn) {
      if (typeof showToast === "function") {
        showToast(`Already checked in for ${dStr} at ${cur.checkIn} KST (only 1 Check-In per day; Check-Out can be updated anytime).`, "info");
      }
      return;
    }
    const kst = _lbKstParts(new Date());
    cur.checkIn = kst.timeStr;
    cur.updatedAtMs = Date.now();
    S.data.days[dStr] = cur;
    _lbPersist("Lab Check-In");
    renderLabLogbookTab();
    if (typeof showToast === "function") showToast(`Checked in to Lab for ${dStr} at ${cur.checkIn} KST.`, "success");
  }
  window.labLogCheckInNow = labLogCheckInNow;

  function labLogCheckOutNow(dateStr = null) {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const todayStr = _lbTodayStr();
    const dStr = dateStr || S.selectedDate || todayStr;
    const kst = _lbKstParts(new Date());
    const cur = _lbSyncUnsavedDayInputs(dStr, S.data.days[dStr]);
    if (!cur.checkIn) {
      if (typeof showToast === "function") {
        showToast(
          dStr === todayStr
            ? "Please Check In first for today before recording Check-Out."
            : `No Check-In recorded for ${dStr}. Check-In is only allowed on Today.`,
          "warning"
        );
      }
      return;
    }
    const prevOut = cur.checkOut || "";
    const newOut = (dStr === kst.dateStr || prevOut) ? kst.timeStr : "18:00";
    cur.checkOut = newOut;
    cur.checkOutLog = Array.isArray(cur.checkOutLog) ? cur.checkOutLog.slice() : (prevOut ? [prevOut] : []);
    if (cur.checkOutLog[cur.checkOutLog.length - 1] !== newOut) {
      cur.checkOutLog.push(newOut);
    }
    cur.updatedAtMs = Date.now();
    S.data.days[dStr] = cur;
    _lbPersist(prevOut ? "Update Lab Check-Out" : "Lab Check-Out");
    renderLabLogbookTab();
    const hrs = _lbComputeDayHours(cur, dStr);
    if (typeof showToast === "function") {
      const msg = prevOut
        ? `Updated Check-Out for ${dStr}: ${newOut} KST (was ${prevOut} · Net: ${_lbFmtHours(hrs.hours)}).`
        : `Checked out for ${dStr} at ${newOut} KST (Net: ${_lbFmtHours(hrs.hours)}).`;
      showToast(msg, "success");
    }
  }
  window.labLogCheckOutNow = labLogCheckOutNow;

  function labLogResumeBench(dateStr = null) {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const dStr = dateStr || S.selectedDate || _lbTodayStr();
    const cur = _lbSyncUnsavedDayInputs(dStr, S.data.days[dStr]);
    cur.checkOut = "";
    cur.updatedAtMs = Date.now();
    S.data.days[dStr] = cur;
    _lbPersist("Resume Lab Session");
    renderLabLogbookTab();
    if (typeof showToast === "function") showToast(`Resumed active lab session for ${dStr}. Click Check Out anytime when finished.`, "info");
  }
  window.labLogResumeBench = labLogResumeBench;

  function labLogSetBreak(dateStr = null, minutes = 0) {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const dStr = dateStr || S.selectedDate || _lbTodayStr();
    const cur = _lbSyncUnsavedDayInputs(dStr, S.data.days[dStr]);
    cur.breakMin = Math.max(0, Math.min(480, Number(minutes) || 0));
    cur.updatedAtMs = Date.now();
    S.data.days[dStr] = cur;
    _lbPersist("Update Break Duration");
    renderLabLogbookTab();
  }
  window.labLogSetBreak = labLogSetBreak;

  function labLogAutoSyncDay(dateStr = null) {
    if (!_lbCanEdit()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const dStr = dateStr || S.selectedDate || _lbTodayStr();
    const cur = _lbSyncUnsavedDayInputs(dStr, S.data.days[dStr]);
    if (cur.checkOut && (!cur.checkOutLog || cur.checkOutLog[cur.checkOutLog.length - 1] !== cur.checkOut)) {
      cur.checkOutLog = [...(cur.checkOutLog || []), cur.checkOut].slice(-12);
    }
    cur.updatedAtMs = Date.now();
    S.data.days[dStr] = cur;
    _lbPersist("Auto-Sync Day Attendance");
    renderLabLogbookTab();
  }
  window.labLogAutoSyncDay = labLogAutoSyncDay;

  function labLogSaveDayMeta(dateStr = null) {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const todayStr = _lbTodayStr();
    const dStr = dateStr || S.selectedDate || todayStr;
    const getV = (id) => document.getElementById(id)?.value ?? "";
    const cur = S.data.days[dStr] || { checkOutLog: [], visibility: "Private" };
    const safeIn = cur.checkIn ? cur.checkIn : (dStr === todayStr ? getV("lb-day-checkin").trim() : "");
    const rawOut = getV("lb-day-checkout").trim();
    const safeOut = safeIn ? rawOut : "";
    const coLog = Array.isArray(cur.checkOutLog) ? cur.checkOutLog.slice() : [];
    if (safeOut && coLog[coLog.length - 1] !== safeOut) coLog.push(safeOut);
    S.data.days[dStr] = {
      ...cur,
      checkIn: safeIn,
      checkOut: safeOut,
      checkOutLog: coLog.slice(-12),
      breakMin: Math.max(0, Number(getV("lb-day-break")) || 0),
      mood: getV("lb-day-mood") || "Focused",
      focus: getV("lb-day-focus").trim(),
      reflection: getV("lb-day-reflection").trim(),
      visibility: "Private",
      updatedAtMs: Date.now()
    };
    _lbPersist("Save Day Attendance & Notes");
    renderLabLogbookTab();
    if (typeof showToast === "function") showToast(`Saved lab logbook for ${dStr}.`, "success");
  }
  window.labLogSaveDayMeta = labLogSaveDayMeta;

  // ---- Task CRUD ----
  function labLogAddQuickTask(dateStr = null) {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const dStr = dateStr || S.selectedDate || _lbTodayStr();
    const titleEl = document.getElementById("lb-new-task-title");
    const title = (titleEl?.value || "").trim();
    if (!title) {
      if (typeof showToast === "function") showToast("Please enter a research task title.", "warning");
      return;
    }
    const task = {
      id: `lbt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: dStr,
      title,
      project: (document.getElementById("lb-new-task-project")?.value || "General Research").trim() || "General Research",
      category: document.getElementById("lb-new-task-category")?.value || "DFT Simulation",
      status: document.getElementById("lb-new-task-status")?.value || "In Progress",
      progress: Math.max(0, Math.min(100, Number(document.getElementById("lb-new-task-progress")?.value) || 0)),
      hours: Math.max(0, Number(document.getElementById("lb-new-task-hours")?.value) || 0),
      notes: (document.getElementById("lb-new-task-notes")?.value || "").trim(),
      visibility: document.getElementById("lb-day-visibility")?.value || "Private",
      updatedAtMs: Date.now()
    };
    if (task.status === "Completed" && task.progress < 100) task.progress = 100;
    if (task.progress === 100 && task.status !== "Completed") task.status = "Completed";
    S.data.tasks.unshift(task);
    if (titleEl) titleEl.value = "";
    const nEl = document.getElementById("lb-new-task-notes");
    if (nEl) nEl.value = "";
    _lbPersist("Add Research Task");
    renderLabLogbookTab();
    if (typeof showToast === "function") showToast(`Added task "${title}" (${dStr}).`, "success");
  }
  window.labLogAddQuickTask = labLogAddQuickTask;

  function labLogToggleTaskDone(taskId) {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const t = S.data.tasks.find(x => x.id === taskId);
    if (!t) return;
    if (t.status === "Completed") {
      t.status = "In Progress";
      if (t.progress === 100) t.progress = 50;
    } else {
      t.status = "Completed";
      t.progress = 100;
    }
    t.updatedAtMs = Date.now();
    _lbPersist("Toggle Research Task");
    renderLabLogbookTab();
  }
  window.labLogToggleTaskDone = labLogToggleTaskDone;

  function labLogUpdateTaskField(taskId, field, value) {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const t = S.data.tasks.find(x => x.id === taskId);
    if (!t) return;
    if (field === "progress") {
      t.progress = Math.max(0, Math.min(100, Number(value) || 0));
      if (t.progress === 100) t.status = "Completed";
      else if (t.status === "Completed") t.status = "In Progress";
    } else if (field === "status") {
      t.status = TASK_STATUSES.includes(value) ? value : t.status;
      if (t.status === "Completed") t.progress = 100;
    } else if (field === "hours") {
      t.hours = Math.max(0, Number(value) || 0);
    } else {
      t[field] = value;
    }
    t.updatedAtMs = Date.now();
    _lbPersist("Update Research Task");
    renderLabLogbookTab();
  }
  window.labLogUpdateTaskField = labLogUpdateTaskField;

  function labLogDeleteTask(taskId) {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    S.data.tasks = S.data.tasks.filter(x => x.id !== taskId);
    _lbAddTombstone(taskId);
    _lbPersist("Delete Research Task");
    renderLabLogbookTab();
  }
  window.labLogDeleteTask = labLogDeleteTask;

  // ---- Computational Calculation Log CRUD ----
  function labLogOpenCalcModal(editId = null) {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const modal = document.getElementById("lb-calc-modal");
    if (!modal) return;
    const S = window.LAB_LOGBOOK_STATE;
    const existing = editId ? S.data.calcs.find(c => c.id === editId) : null;
    const setV = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v ?? "";
    };
    setV("lb-calc-edit-id", existing?.id || "");
    setV("lb-calc-date", existing?.date || S.selectedDate || _lbTodayStr());
    setV("lb-calc-jobname", existing?.jobName || "");
    setV("lb-calc-code", existing?.code || "CASTEP");
    setV("lb-calc-func", existing?.functional || "PBE+SOC");
    setV("lb-calc-material", existing?.material || "");
    setV("lb-calc-type", existing?.calcType || "SCF / Band+PDOS");
    setV("lb-calc-status", existing?.status || "Running");
    setV("lb-calc-cluster", existing?.cluster || "SKKU-HPC");
    setV("lb-calc-cores", existing?.cores || 32);
    setV("lb-calc-wall", existing?.wallHours || 2.0);
    setV("lb-calc-ecut", existing?.ecut || "700 eV");
    setV("lb-calc-kmesh", existing?.kmesh || "15x15x1");
    setV("lb-calc-result", existing?.resultSummary || "");
    setV("lb-calc-folder", existing?.folderPath || "");
    setV("lb-calc-notes", existing?.notes || "");
    const titleEl = document.getElementById("lb-calc-modal-title");
    if (titleEl) titleEl.textContent = existing ? "Edit Computational Simulation Entry" : "Log New Computational / Simulation Run";
    modal.classList.add("open");
  }
  window.labLogOpenCalcModal = labLogOpenCalcModal;

  function labLogSaveCalcModal() {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const getV = (id) => (document.getElementById(id)?.value || "").trim();
    const editId = getV("lb-calc-edit-id");
    const jobName = getV("lb-calc-jobname");
    if (!jobName) {
      if (typeof showToast === "function") showToast("Please enter a Job Name / Run ID.", "warning");
      return;
    }
    const obj = {
      id: editId || `lbc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: /^\d{4}-\d{2}-\d{2}$/.test(getV("lb-calc-date")) ? getV("lb-calc-date") : (S.selectedDate || _lbTodayStr()),
      jobName,
      code: getV("lb-calc-code") || "CASTEP",
      functional: getV("lb-calc-func") || "PBE",
      material: getV("lb-calc-material"),
      calcType: getV("lb-calc-type") || "SCF / Band+PDOS",
      status: getV("lb-calc-status") || "Running",
      cluster: getV("lb-calc-cluster") || "SKKU-HPC",
      cores: Math.max(1, Number(getV("lb-calc-cores")) || 32),
      wallHours: Math.max(0, Number(getV("lb-calc-wall")) || 0),
      ecut: getV("lb-calc-ecut"),
      kmesh: getV("lb-calc-kmesh"),
      resultSummary: getV("lb-calc-result"),
      folderPath: getV("lb-calc-folder"),
      notes: getV("lb-calc-notes"),
      visibility: document.getElementById("lb-day-visibility")?.value || "Private",
      updatedAtMs: Date.now()
    };
    const idx = S.data.calcs.findIndex(x => x.id === obj.id);
    if (idx >= 0) S.data.calcs[idx] = obj;
    else S.data.calcs.unshift(obj);

    const modal = document.getElementById("lb-calc-modal");
    if (modal) modal.classList.remove("open");
    _lbPersist(editId ? "Update Calculation Log" : "Add Calculation Log");
    renderLabLogbookTab();
    if (typeof showToast === "function") showToast(`Saved calculation "${obj.jobName}" to Lab Logbook.`, "success");
  }
  window.labLogSaveCalcModal = labLogSaveCalcModal;

  function labLogImportActiveCastepJob() {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const st = (window.CASTEP_STUDIO_STATE && Array.isArray(window.CASTEP_STUDIO_STATE.jobs) && window.CASTEP_STUDIO_STATE.jobs.length)
      ? window.CASTEP_STUDIO_STATE
      : (typeof CASTEP_STUDIO_STATE !== "undefined" ? CASTEP_STUDIO_STATE : null);
    const job = st?.jobs?.find(j => j.id === st.activeJobId) || st?.jobs?.[0];
    if (!job) {
      if (typeof showToast === "function") showToast("No active CASTEP job loaded in CastAn (Data Analysis). Load a job first or click '+ Log Calculation'.", "info");
      return;
    }
    labLogOpenCalcModal(null);
    const setV = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined && v !== null && v !== "") el.value = v; };
    setV("lb-calc-jobname", job.title || job.seed || "CASTEP_Run");
    setV("lb-calc-code", "CASTEP");
    if (job.functional) setV("lb-calc-func", job.functional);
    if (Number.isFinite(job.cutoffEv)) setV("lb-calc-ecut", `${Math.round(job.cutoffEv)} eV`);
    setV("lb-calc-material", job.material || job.seed || "");
    const isOpt = Boolean(job.has_optics || job.optical_tensor || (job.optical_xcds && job.optical_xcds.length));
    const isPh = Boolean(job.has_phonon || job.phonon_data);
    const isMd = Boolean(job.has_aimd || job.aimd_data);
    setV("lb-calc-type", isOpt ? "Optics" : (isPh ? "Phonon / DFPT" : (isMd ? "AIMD" : (job.task || "SCF / Band+PDOS"))));
    setV("lb-calc-status", /complete|done|converged/i.test(String(job.status || "")) ? "Converged" : "Running");
    setV("lb-calc-folder", job.folder || job.seed || "");
    const parts = [];
    if (Number.isFinite(job.totalEnergyEv)) parts.push(`E_tot=${job.totalEnergyEv.toFixed(3)} eV`);
    if (Number.isFinite(job.bandGapEv)) parts.push(`Eg=${job.bandGapEv.toFixed(3)} eV`);
    if (job.spaceGroup) parts.push(`SG ${job.spaceGroup}`);
    setV("lb-calc-result", parts.join(" | "));
    if (typeof showToast === "function") showToast(`Prefilled calculation form from active CastAn job "${job.seed || job.title}".`, "success");
  }
  window.labLogImportActiveCastepJob = labLogImportActiveCastepJob;

  function labLogCycleCalcStatus(calcId) {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const c = S.data.calcs.find(x => x.id === calcId);
    if (!c) return;
    const order = ["Planned", "Queued", "Running", "Converged", "Warning", "Failed"];
    const nextIdx = (order.indexOf(c.status) + 1) % order.length;
    c.status = order[nextIdx];
    c.updatedAtMs = Date.now();
    _lbPersist("Update Calculation Status");
    renderLabLogbookTab();
  }
  window.labLogCycleCalcStatus = labLogCycleCalcStatus;

  function labLogDeleteCalc(calcId) {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    S.data.calcs = S.data.calcs.filter(x => x.id !== calcId);
    _lbAddTombstone(calcId);
    _lbPersist("Delete Calculation Log");
    renderLabLogbookTab();
  }
  window.labLogDeleteCalc = labLogDeleteCalc;

  // ---- View Switching & Navigation ----
  function setLabLogbookView(mode) {
    const S = window.LAB_LOGBOOK_STATE;
    if (!["day", "week", "month"].includes(mode)) mode = "day";
    S.viewMode = mode;
    if (mode === "month" && S.selectedDate) S.monthCursor = S.selectedDate.slice(0, 7);
    renderLabLogbookTab();
  }
  window.setLabLogbookView = setLabLogbookView;

  function labLogNavigate(step) {
    const S = window.LAB_LOGBOOK_STATE;
    if (!S.selectedDate) S.selectedDate = _lbTodayStr();
    if (step === 0) {
      S.selectedDate = _lbTodayStr();
      S.monthCursor = S.selectedDate.slice(0, 7);
    } else if (S.viewMode === "day") {
      S.selectedDate = _lbShiftDate(S.selectedDate, step);
      S.monthCursor = S.selectedDate.slice(0, 7);
    } else if (S.viewMode === "week") {
      S.selectedDate = _lbShiftDate(S.selectedDate, step * 7);
      S.monthCursor = S.selectedDate.slice(0, 7);
    } else {
      const m = /^(\d{4})-(\d{2})$/.exec(S.monthCursor || S.selectedDate.slice(0, 7));
      if (m) {
        const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + step, 1));
        S.monthCursor = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
        S.selectedDate = `${S.monthCursor}-01`;
      }
    }
    renderLabLogbookTab();
  }
  window.labLogNavigate = labLogNavigate;

  function labLogSelectDate(dateStr, switchToDay = false) {
    const S = window.LAB_LOGBOOK_STATE;
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      S.selectedDate = dateStr;
      S.monthCursor = dateStr.slice(0, 7);
      if (switchToDay) S.viewMode = "day";
      renderLabLogbookTab();
    }
  }
  window.labLogSelectDate = labLogSelectDate;

  function labLogApplyFilters() {
    const S = window.LAB_LOGBOOK_STATE;
    S.searchQuery = (document.getElementById("lb-filter-search")?.value || "").trim().toLowerCase();
    S.filterStatus = document.getElementById("lb-filter-status")?.value || "all";
    S.filterCode = document.getElementById("lb-filter-code")?.value || "all";
    S.filterProject = document.getElementById("lb-filter-project")?.value || "all";
    renderLabLogbookTab();
  }
  window.labLogApplyFilters = labLogApplyFilters;

  // ---- Optional Sample PhD Week Loader (for evaluation or onboarding) ----
  function loadLabLogbookSampleDemo() {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const base = S.selectedDate || _lbTodayStr();
    const wk = _lbWeekBoundsMonSun(base);
    const [mon, tue, wed, thu, fri] = wk.days;

    if (!S.data.days[mon] || !S.data.days[mon].checkIn) S.data.days[mon] = { checkIn: "09:05", checkOut: "18:40", breakMin: 60, mood: "Deep Focus", focus: "Janus MoSSe E-field (+0.6 to +1.0 V/Å) CASTEP optical matrix post-processing", reflection: "Verified Adler-Wiser IR gauge regularization cleanly removes bin-0 singularity.", visibility: "Private", updatedAtMs: Date.now() };
    if (!S.data.days[tue] || !S.data.days[tue].checkIn) S.data.days[tue] = { checkIn: "08:55", checkOut: "19:15", breakMin: 60, mood: "Productive", focus: "P3m1 N₂Si₂P₂Mo Berry-phase polarization & double-well switching barrier check", reflection: "Double-well barrier averaged 66.4 meV/f.u. across NEB images.", visibility: "Private", updatedAtMs: Date.now() };
    if (!S.data.days[wed] || !S.data.days[wed].checkIn) S.data.days[wed] = { checkIn: "09:20", checkOut: "18:10", breakMin: 50, mood: "Analytical", focus: "Optical birefringence Δn & Pockels coefficient fitting + Weekly Group Meeting prep", reflection: "Synchronized Data Analysis Optical & Post-data Tab 5 solver pipelines.", visibility: "Private", updatedAtMs: Date.now() };
    if (!S.data.days[thu] || !S.data.days[thu].checkIn) S.data.days[thu] = { checkIn: "09:10", checkOut: "18:50", breakMin: 60, mood: "Productive", focus: "HSE06 + SOC band structure comparison against Materials Studio reference", reflection: "Direct vs indirect gap transition confirmed at +0.4 V/Å.", visibility: "Private", updatedAtMs: Date.now() };
    if (!S.data.days[fri] || !S.data.days[fri].checkIn) S.data.days[fri] = { checkIn: "09:00", checkOut: "", breakMin: 60, mood: "Focused", focus: "Finalize Phonon dispersion & manuscript Figures 3-4 for submission", reflection: "", visibility: "Private", updatedAtMs: Date.now() };

    const stamp = Date.now().toString(36);
    const sampleTasks = [
      { id: `lbt_demo_${stamp}_1`, date: mon, title: "Run +0.8 V/Å CASTEP Optical Tensor (.ome_bin)", project: "MoSSe Photonics", category: "DFT Simulation", status: "Completed", progress: 100, hours: 3.5, notes: "700 eV cutoff, 15x15x1 k-mesh, SOC enabled.", visibility: "Private", updatedAtMs: Date.now() },
      { id: `lbt_demo_${stamp}_2`, date: mon, title: "Extract 2D Rytova–Keldysh screening length r0", project: "MoSSe Photonics", category: "Post-Processing", status: "Completed", progress: 100, hours: 2.5, notes: "r0 invariant across c=18.75 A and c=35.0 A vacuum cells.", visibility: "Private", updatedAtMs: Date.now() },
      { id: `lbt_demo_${stamp}_3`, date: tue, title: "Ferroelectric NEB switching pathway (9 images)", project: "N2Si2P2Mo FE", category: "DFT Simulation", status: "Completed", progress: 100, hours: 4.0, notes: "Converged residual forces < 0.01 eV/A.", visibility: "Private", updatedAtMs: Date.now() },
      { id: `lbt_demo_${stamp}_4`, date: wed, title: "Prepare 16:9 Group Meeting slide deck", project: "Group Seminar", category: "Group Meeting / Admin", status: "In Progress", progress: 75, hours: 2.0, notes: "Include E-field Δε and Pockels plots.", visibility: "Private", updatedAtMs: Date.now() },
      { id: `lbt_demo_${stamp}_5`, date: thu, title: "Check DFPT Proper Piezoelectric e11 & d11 scaling", project: "MoSSe Photonics", category: "Analysis & Plotting", status: "Completed", progress: 100, hours: 3.0, notes: "e11_2D = 3.74e-10 C/m matches Dong et al.", visibility: "Private", updatedAtMs: Date.now() },
      { id: `lbt_demo_${stamp}_6`, date: fri, title: "Draft Results Section 3.2 (Dielectric & Electro-Optics)", project: "MoSSe Paper", category: "Manuscript Writing", status: "In Progress", progress: 45, hours: 3.5, notes: "Exported 600 DPI figures for panels (a)-(d).", visibility: "Private", updatedAtMs: Date.now() }
    ];
    const sampleCalcs = [
      { id: `lbc_demo_${stamp}_1`, date: mon, jobName: "MoSSe_Ez+0.8_Opt", code: "CASTEP", functional: "PBE+SOC", material: "MoSSe (P3m1)", calcType: "Optics", status: "Converged", cluster: "SKKU-HPC", cores: 64, wallHours: 4.2, ecut: "700 eV", kmesh: "18x18x1", resultSummary: "eps_par=18.2, Eg_opt=1.41 eV, r0=51.4 A", folderPath: "/scratch/mosse/E_+0.8/Optics", notes: "Clean convergence.", visibility: "Private", updatedAtMs: Date.now() },
      { id: `lbc_demo_${stamp}_2`, date: tue, jobName: "N2Si2P2Mo_FE_NEB", code: "VASP", functional: "PBE-D3", material: "N2Si2P2Mo", calcType: "NEB / Barrier", status: "Converged", cluster: "KISTI-Neuron", cores: 128, wallHours: 7.5, ecut: "520 eV", kmesh: "12x12x1", resultSummary: "Eb=66.4 meV, Ps=11.2 pC/m", folderPath: "/work/n2si2p2mo/neb", notes: "Centrosymmetric saddle image 5 verified.", visibility: "Private", updatedAtMs: Date.now() },
      { id: `lbc_demo_${stamp}_3`, date: fri, jobName: "MoSSe_Phonon_DFPT", code: "CASTEP", functional: "PBE+TS", material: "MoSSe", calcType: "Phonon / DFPT", status: "Running", cluster: "SKKU-HPC", cores: 64, wallHours: 3.0, ecut: "750 eV", kmesh: "9x9x1", resultSummary: "4/7 q-points completed, no imag modes so far", folderPath: "/scratch/mosse/phonon", notes: "Check LO-TO splitting at Gamma.", visibility: "Private", updatedAtMs: Date.now() }
    ];
    sampleTasks.forEach(t => { if (!S.data.tasks.some(x => x.date === t.date && x.title === t.title)) S.data.tasks.push(t); });
    sampleCalcs.forEach(c => { if (!S.data.calcs.some(x => x.date === c.date && x.jobName === c.jobName)) S.data.calcs.push(c); });
    _lbPersist("Load Sample PhD Week");
    renderLabLogbookTab();
    if (typeof showToast === "function") showToast(`Loaded sample PhD lab logbook for ${wk.start} – ${wk.end}!`, "success");
  }
  window.loadLabLogbookSampleDemo = loadLabLogbookSampleDemo;

  // ---- Export & Weekly Report Bridge ----
  function labLogExportCSV() {
    const S = window.LAB_LOGBOOK_STATE;
    const visData = _lbGetVisibleData();
    const escCsv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Record_Type", "Date", "Title_or_Attendance", "Code_or_Category", "Project_or_Material", "Status", "Hours_or_Progress", "Key_Params_and_Summary", "Notes"]];
    Object.keys(visData.days).sort().reverse().forEach(dStr => {
      const d = visData.days[dStr];
      const h = _lbComputeDayHours(d, dStr);
      const stLabel = d.checkOut ? "Checked Out" : (d.checkIn ? (dStr < _lbTodayStr() ? "Attended (No Check-Out)" : "Checked In") : "Log Only");
      rows.push(["ATTENDANCE", dStr, `In ${d.checkIn || "--"} -> Out ${d.checkOut || "--"}`, `Break ${d.breakMin || 0}m`, d.mood || "", stLabel, h.hours.toFixed(2) + " h", d.focus || "", d.reflection || ""]);
    });
    visData.tasks.forEach(t => {
      rows.push(["TASK", t.date, t.title, t.category, t.project, t.status, `${t.progress}% (${t.hours}h)`, "", t.notes]);
    });
    visData.calcs.forEach(c => {
      rows.push(["CALCULATION", c.date, c.jobName, `${c.code} (${c.functional})`, c.material, c.status, `${c.cores} cores / ${c.wallHours}h`, `${c.ecut} ${c.kmesh} | ${c.resultSummary}`, c.notes]);
    });
    const csv = rows.map(r => r.map(escCsv).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    if (typeof triggerBlobDownload === "function") {
      triggerBlobDownload(blob, `Lab_Logbook_${S.selectedDate || _lbTodayStr()}.csv`);
    }
    if (typeof showToast === "function") showToast(`Exported ${rows.length - 1} Lab Logbook records (CSV)!`, "success");
  }
  window.labLogExportCSV = labLogExportCSV;

  function labLogSendWeekToWeeklyReport() {
    if (!_lbEnsureActiveMutationAllowed()) return;
    const S = window.LAB_LOGBOOK_STATE;
    const wk = _lbWeekBoundsMonSun(S.selectedDate || _lbTodayStr());
    const wkTasks = S.data.tasks.filter(t => t.date >= wk.start && t.date <= wk.end);
    const wkCalcs = S.data.calcs.filter(c => c.date >= wk.start && c.date <= wk.end);
    const totalHours = wk.days.reduce((s, d) => s + _lbComputeDayHours(S.data.days[d], d).hours, 0);

    const achLines = wkTasks
      .filter(t => t.status === "Completed" || t.progress >= 80)
      .map(t => `• [${t.project}] ${t.title} (${t.progress}%${t.notes ? " — " + t.notes : ""})`);
    if (wkCalcs.filter(c => c.status === "Converged").length) {
      wkCalcs.filter(c => c.status === "Converged").forEach(c => {
        achLines.push(`• [${c.code} ${c.calcType}] ${c.jobName} (${c.material || c.functional}): ${c.resultSummary || "Converged"}`);
      });
    }
    const blockerLines = [
      ...wkTasks.filter(t => t.status === "Blocked").map(t => `• [Blocked] ${t.title}: ${t.notes || "Needs troubleshooting"}`),
      ...wkCalcs.filter(c => c.status === "Failed" || c.status === "Warning").map(c => `• [${c.code} ${c.status}] ${c.jobName}: ${c.notes || c.resultSummary}`)
    ];
    const nextLines = wkTasks
      .filter(t => t.status === "In Progress" || t.status === "Planned")
      .map(t => `• [${t.project}] ${t.title} (currently ${t.progress}%)`);

    if (typeof switchTab === "function") switchTab("weekly-report");
    const setV = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
    setV("rep-start", wk.start);
    setV("rep-end", wk.end);
    if (achLines.length) setV("rep-achievements", `• Lab Attendance: ${totalHours.toFixed(1)} net hours across ${wk.start} to ${wk.end}\n${achLines.join("\n")}`);
    if (blockerLines.length) setV("rep-blockers", blockerLines.join("\n"));
    if (nextLines.length) setV("rep-next-plan", nextLines.join("\n"));
    if (typeof updateSlidePreview === "function") updateSlidePreview();
    if (typeof showToast === "function") showToast(`Sent ${wk.start}–${wk.end} Lab Logbook summary (${achLines.length} items) to Weekly Report!`, "success");
  }
  window.labLogSendWeekToWeeklyReport = labLogSendWeekToWeeklyReport;

  // ---- Filtering & Aggregates ----
  function _lbFilterRecords(list, dateFilterFn, textExtractor) {
    const S = window.LAB_LOGBOOK_STATE;
    const q = S.searchQuery;
    const st = S.filterStatus;
    const cd = S.filterCode;
    const pr = S.filterProject;
    return list.filter(item => {
      if (dateFilterFn && !dateFilterFn(item.date)) return false;
      if (st !== "all" && item.status !== st) return false;
      if (cd !== "all" && item.code && item.code !== cd) return false;
      if (pr !== "all") {
        const proj = item.project || item.material || "";
        if (proj !== pr) return false;
      }
      if (q && !textExtractor(item).toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function _lbStatusBadge(status) {
    const map = {
      "Completed": { bg: "#ecfdf5", col: "#065f46", bdr: "#a7f3d0", ico: "✓" },
      "Converged": { bg: "#ecfdf5", col: "#065f46", bdr: "#a7f3d0", ico: "✓" },
      "In Progress": { bg: "#eff6ff", col: "#1d4ed8", bdr: "#bfdbfe", ico: "●" },
      "Running": { bg: "#eff6ff", col: "#1d4ed8", bdr: "#bfdbfe", ico: "▶" },
      "Planned": { bg: "#f8fafc", col: "#475569", bdr: "#cbd5e1", ico: "○" },
      "Queued": { bg: "#fffbeb", col: "#b45309", bdr: "#fde68a", ico: "⏳" },
      "Warning": { bg: "#fff7ed", col: "#c2410c", bdr: "#fdba74", ico: "⚠" },
      "Blocked": { bg: "#fef2f2", col: "#b91c1c", bdr: "#fecaca", ico: "!" },
      "Failed": { bg: "#fef2f2", col: "#b91c1c", bdr: "#fecaca", ico: "✕" }
    };
    const st = map[status] || map["Planned"];
    return `<span class="lb-status-pill" style="background:${st.bg}; color:${st.col}; border-color:${st.bdr};">${st.ico} ${_lbEsc(status)}</span>`;
  }

  // ---- Monthly Analytics Canvas (Hours & Status Trend) ----
  function _lbDrawMonthChart(monthStr, visData) {
    const canvas = document.getElementById("lb-month-chart-canvas");
    if (!canvas || canvas.offsetParent === null) return;
    const mMatch = /^(\d{4})-(\d{2})$/.exec(monthStr || "");
    if (!mMatch) return;
    const y = Number(mMatch[1]), m0 = Number(mMatch[2]) - 1;
    const daysInMonth = new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

    const parentW = canvas.parentElement && canvas.parentElement.clientWidth > 180 ? (canvas.parentElement.clientWidth - 24) : 820;
    const W = Math.max(320, Math.floor(parentW));
    const H = 200;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1.5);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#fffdf9";
    ctx.fillRect(0, 0, W, H);

    const padL = 42, padR = 16, padT = 24, padB = 30;
    const pw = W - padL - padR;
    const ph = H - padT - padB;

    const dayHours = [];
    const dayTasks = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${y}-${String(m0 + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      dayHours.push(_lbComputeDayHours(visData.days[ds], ds).hours);
      dayTasks.push(visData.tasks.filter(t => t.date === ds).length + visData.calcs.filter(c => c.date === ds).length);
    }
    const maxH = Math.max(10, Math.ceil(Math.max(...dayHours, 8) + 1));

    // Grid
    ctx.strokeStyle = "#e4d8c8";
    ctx.lineWidth = 0.8;
    ctx.font = "600 10.5px Inter, sans-serif";
    ctx.fillStyle = "#5c493c";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let g = 0; g <= 4; g++) {
      const hv = (maxH * g) / 4;
      const gy = padT + ph - (ph * g) / 4;
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(padL + pw, gy); ctx.stroke();
      ctx.fillText(`${hv.toFixed(0)}h`, padL - 6, gy);
    }

    // 8h benchmark line
    if (maxH >= 8) {
      const y8 = padT + ph - (ph * 8) / maxH;
      ctx.save();
      ctx.strokeStyle = "#b45309";
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(padL, y8); ctx.lineTo(padL + pw, y8); ctx.stroke();
      ctx.restore();
    }

    const barSlot = pw / daysInMonth;
    const barW = Math.max(4, Math.min(18, barSlot * 0.65));
    const selDay = window.LAB_LOGBOOK_STATE.selectedDate;

    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${y}-${String(m0 + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const hrs = dayHours[d - 1];
      const cx = padL + (d - 0.5) * barSlot;
      const bh = hrs > 0 ? Math.max(2, (hrs / maxH) * ph) : 0;
      const isSel = ds === selDay;
      if (bh > 0) {
        ctx.fillStyle = isSel ? "#b45309" : (hrs >= 7.5 ? "#0f766e" : "#d97706");
        ctx.fillRect(cx - barW / 2, padT + ph - bh, barW, bh);
      } else if (dayTasks[d - 1] > 0) {
        ctx.fillStyle = "#3b82f6";
        ctx.fillRect(cx - barW / 2, padT + ph - 3, barW, 3);
      }
      if (d === 1 || d % 5 === 0 || d === daysInMonth || isSel) {
        ctx.fillStyle = isSel ? "#b45309" : "#5c493c";
        ctx.font = `${isSel ? "700" : "500"} 10px Inter, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(String(d), cx, padT + ph + 6);
      }
    }

    ctx.strokeStyle = "#2a1f18";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(padL, padT, pw, ph);

    ctx.fillStyle = "#2a1f18";
    ctx.font = "700 12px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(`Daily Net Lab Hours — ${_lbFormatMonthTitle(monthStr)}`, padL, padT - 6);
    ctx.restore();
  }

  // ---- Main Render Engine ----
  function renderLabLogbookTab() {
    const root = document.getElementById("lab-logbook-root");
    if (!root) return;
    const S = window.LAB_LOGBOOK_STATE;
    if (!S.selectedDate) S.selectedDate = _lbTodayStr();
    if (!S.monthCursor) S.monthCursor = S.selectedDate.slice(0, 7);

    const canEdit = _lbCanEdit();
    if (!canEdit) {
      root.innerHTML = `
        <div class="card lb-auth-gate">
          <div class="lb-auth-gate-icon">📓</div>
          <h2>Research &amp; Computational Lab Logbook</h2>
          <p>
            This workspace is strictly reserved for <strong>signed-in researchers</strong> to log daily lab attendance (Check-In / Check-Out), research task progress, and HPC/DFT simulation runs across Day, Week, and Month horizons.
          </p>
          <div class="lb-auth-gate-actions">
            <button type="button" class="btn btn-primary" onclick="openAuthModal('signin')">👤 Sign In to Open Logbook</button>
            <button type="button" class="btn btn-outline" onclick="openAuthModal('register')">✨ Create Researcher Account</button>
          </div>
        </div>
      `;
      return;
    }

    const visData = _lbGetVisibleData();
    const todayStr = _lbTodayStr();
    const roAttr = "";

    // Date range matching active view (Day / Week / Month)
    let rangeStart = S.selectedDate, rangeEnd = S.selectedDate, rangeTitle = _lbFormatHumanDate(S.selectedDate);
    if (S.viewMode === "week") {
      const wk = _lbWeekBoundsMonSun(S.selectedDate);
      rangeStart = wk.start;
      rangeEnd = wk.end;
      rangeTitle = `${_lbIsoWeekLabel(S.selectedDate)} · ${_lbFormatHumanDate(wk.start, false)} – ${_lbFormatHumanDate(wk.end, false)}`;
    } else if (S.viewMode === "month") {
      const m = /^(\d{4})-(\d{2})$/.exec(S.monthCursor);
      const y = Number(m[1]), m0 = Number(m[2]) - 1;
      const lastD = new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
      rangeStart = `${S.monthCursor}-01`;
      rangeEnd = `${S.monthCursor}-${String(lastD).padStart(2, "0")}`;
      rangeTitle = _lbFormatMonthTitle(S.monthCursor);
    }

    const inRange = (dStr) => Boolean(dStr && dStr >= rangeStart && dStr <= rangeEnd);

    // Aggregate metrics for active timeframe
    const rangeDayKeys = Object.keys(visData.days).filter(inRange);
    let totalNetHours = 0, checkedInDays = 0;
    rangeDayKeys.forEach(k => {
      const r = _lbComputeDayHours(visData.days[k], k);
      if (_lbParseTimeMin(visData.days[k].checkIn) !== null) checkedInDays++;
      totalNetHours += r.hours;
    });

    const rangeTasks = _lbFilterRecords(visData.tasks, inRange, t => `${t.title} ${t.project} ${t.category} ${t.notes}`);
    const rangeCalcs = _lbFilterRecords(visData.calcs, inRange, c => `${c.jobName} ${c.code} ${c.functional} ${c.material} ${c.calcType} ${c.resultSummary} ${c.notes}`);

    const doneTasks = rangeTasks.filter(t => t.status === "Completed").length;
    const activeTasks = rangeTasks.filter(t => t.status === "In Progress").length;
    const blockedTasks = rangeTasks.filter(t => t.status === "Blocked").length;
    const avgProgress = rangeTasks.length
      ? Math.round(rangeTasks.reduce((s, t) => s + t.progress, 0) / rangeTasks.length)
      : 0;

    const convCalcs = rangeCalcs.filter(c => c.status === "Converged").length;
    const runCalcs = rangeCalcs.filter(c => c.status === "Running" || c.status === "Queued").length;
    const errCalcs = rangeCalcs.filter(c => c.status === "Failed" || c.status === "Warning").length;
    const cpuHours = rangeCalcs.reduce((s, c) => s + (c.cores || 0) * (c.wallHours || 0), 0);

    // Unique projects list for filter dropdown
    const allProjects = Array.from(new Set([
      ...visData.tasks.map(t => t.project),
      ...visData.calcs.map(c => c.material)
    ].filter(Boolean))).sort();

    // Today's quick status bar
    const todayRec = visData.days[todayStr] || null;
    const todayHours = _lbComputeDayHours(todayRec, todayStr);
    const todayStatusHtml = todayRec && todayRec.checkIn
      ? (todayRec.checkOut
          ? `<span class="lb-badge-ok">✓ Checked Out ${todayRec.checkOut} (${_lbEsc(todayRec.checkIn)}–${_lbEsc(todayRec.checkOut)} · ${_lbFmtHours(todayHours.hours)})</span>`
          : `<span class="lb-badge-live">● On Bench since ${_lbEsc(todayRec.checkIn)} KST (${_lbFmtHours(todayHours.hours)} elapsed)</span>`)
      : `<span class="lb-badge-idle">○ Not Checked In Yet (${todayStr})</span>`;

    const kstNow = _lbKstParts(new Date());

    // Build Main Workspace Body depending on Day / Week / Month
    let bodyHtml = "";
    if (S.viewMode === "day") {
      const dObj = visData.days[S.selectedDate] || { checkIn: "", checkOut: "", checkOutLog: [], breakMin: 0, mood: "Focused", focus: "", reflection: "", visibility: "Private" };
      const dHrs = _lbComputeDayHours(dObj, S.selectedDate);
      const isTodaySel = S.selectedDate === todayStr;
      const isMissedOut = Boolean(dObj.checkIn && !dObj.checkOut && S.selectedDate < todayStr);
      const dayTasks = _lbFilterRecords(visData.tasks, d => d === S.selectedDate, t => `${t.title} ${t.project} ${t.category} ${t.notes}`);
      const dayCalcs = _lbFilterRecords(visData.calcs, d => d === S.selectedDate, c => `${c.jobName} ${c.code} ${c.functional} ${c.material} ${c.calcType} ${c.resultSummary} ${c.notes}`);
      const coHist = Array.isArray(dObj.checkOutLog) ? dObj.checkOutLog : [];

      bodyHtml = `
        <div class="lb-day-top-grid">
          <!-- Top-Left: Daily Attendance & Reflection -->
          <div class="card lb-card">
            <div class="card-header" style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
              <div style="flex:1; min-width:0;">
                <div class="card-title">🕒 Lab Attendance &amp; Daily Log (${_lbEsc(S.selectedDate)})</div>
                <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">Arrival/departure times, break deduction &amp; daily summary. You can re-Check-Out anytime if staying later.</div>
              </div>
              <span class="lb-net-pill">${_lbFmtHours(dHrs.hours)} net${isMissedOut ? " · Attended" : ""}</span>
            </div>

            <div class="lb-time-row">
              <div class="form-group">
                <div class="lb-label-row">
                  <label for="lb-day-checkin">Check-In</label>
                  ${dObj.checkIn
                    ? `<span class="lb-locked-chip" title="First Check-In of the day is locked (only 1 Check-In per day)">🔒 Locked</span>`
                    : (isTodaySel
                        ? `<button type="button" class="lb-mini-stamp-btn" onclick="labLogCheckInNow('${_lbEsc(S.selectedDate)}')" title="Stamp first Check-In for Today (locked once set)">⏱ Now</button>`
                        : `<span class="lb-muted-chip" title="Check-In is only allowed for Today (${todayStr})">${S.selectedDate > todayStr ? "Future" : "Past Day"}</span>`)}
                </div>
                <input type="time" id="lb-day-checkin" value="${_lbEsc(dObj.checkIn)}" ${(dObj.checkIn || !isTodaySel) ? `disabled title="${dObj.checkIn ? "First Check-In of the day is locked (1 Check-In per day)" : `Check-In is disabled for past and future dates (Today: ${todayStr})`}"` : `onchange="labLogAutoSyncDay('${_lbEsc(S.selectedDate)}')"`} />
              </div>
              <div class="form-group">
                <div class="lb-label-row">
                  <label for="lb-day-checkout">Check-Out</label>
                  ${dObj.checkIn
                    ? `<button type="button" class="lb-mini-stamp-btn" onclick="labLogCheckOutNow('${_lbEsc(S.selectedDate)}')" title="Record or update Check-Out to current KST time">${dObj.checkOut ? "🔄 Update" : "⏱ Now"}</button>`
                    : `<span class="lb-muted-chip" title="Requires Check-In first">Need In</span>`}
                </div>
                <input type="time" id="lb-day-checkout" value="${_lbEsc(dObj.checkOut)}" ${!dObj.checkIn ? `disabled title="Record Check-In first"` : `onchange="labLogAutoSyncDay('${_lbEsc(S.selectedDate)}')"`} />
              </div>
              <div class="form-group">
                <div class="lb-label-row">
                  <label for="lb-day-break" title="Break duration (minutes)">Break</label>
                  <span class="lb-break-presets">
                    ${[0, 30, 60].map(m => `<button type="button" class="${Number(dObj.breakMin) === m ? "is-active" : ""}" onclick="labLogSetBreak('${_lbEsc(S.selectedDate)}', ${m})">${m}</button>`).join("")}
                  </span>
                </div>
                <input type="number" id="lb-day-break" value="${Number(dObj.breakMin) || 0}" min="0" max="480" step="10" onchange="labLogAutoSyncDay('${_lbEsc(S.selectedDate)}')" />
              </div>
              <div class="form-group">
                <div class="lb-label-row"><label for="lb-day-mood">Session Mode</label></div>
                <select id="lb-day-mood" onchange="labLogAutoSyncDay('${_lbEsc(S.selectedDate)}')">
                  ${["Focused", "Deep Focus", "Productive", "Analytical", "Writing Sprint", "Troubleshooting"].map(m =>
                    `<option value="${m}" ${dObj.mood === m ? "selected" : ""}>${m}</option>`
                  ).join("")}
                </select>
              </div>
            </div>

            ${coHist.length ? `<div class="lb-checkout-history">🕒 Check-out history (${_lbEsc(S.selectedDate)}): <strong>${coHist.map(_lbEsc).join(" → ")} KST</strong></div>` : ""}

            <div class="form-group" style="margin-top:8px;">
              <label for="lb-day-focus">Primary Research Goal Today</label>
              <input type="text" id="lb-day-focus" placeholder="e.g., Run +0.8 V/A CASTEP optical matrix elements &amp; verify NEB barrier..." value="${_lbEsc(dObj.focus)}" />
            </div>

            <div class="form-group" style="margin-top:8px;">
              <label for="lb-day-reflection">End-of-Day Progress Summary &amp; Next Priority</label>
              <textarea id="lb-day-reflection" rows="2" placeholder="Summarize key outcomes, convergence notes, and tomorrow's first simulation step...">${_lbEsc(dObj.reflection)}</textarea>
            </div>

            <div class="lb-day-actions">
              ${dObj.checkOut
                ? `<button type="button" class="btn btn-outline btn-sm" onclick="labLogResumeBench('${_lbEsc(S.selectedDate)}')" title="Clear check-out and resume active bench timer">↩ Resume Active Session</button>`
                : isMissedOut
                  ? `<span style="font-size:11.5px; color:#b45309; font-weight:600;">⚠ Check-Out missed: attendance recorded (1 day), hours counted as 0h 00m.</span>`
                  : (!dObj.checkIn && !isTodaySel)
                    ? `<span style="font-size:11.5px; color:var(--text-muted);">Check-In is only enabled for Today (${todayStr}); tasks &amp; notes remain editable.</span>`
                    : `<span style="font-size:11.5px; color:var(--text-muted);">KST auto-tracks elapsed hours until check-out.</span>`}
              <button type="button" class="btn btn-primary btn-sm" style="margin-left:auto;" onclick="labLogSaveDayMeta('${_lbEsc(S.selectedDate)}')">💾 Save Day Log</button>
            </div>
          </div>

          <!-- Top-Right: Research Tasks & Daily Progress -->
          <div class="card lb-card">
            <div class="card-header" style="margin-bottom:10px;">
              <div>
                <div class="card-title">📋 Daily Research Tasks &amp; Progress (${dayTasks.length})</div>
                <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">Track simulations, post-processing, literature reading, and manuscript milestones.</div>
              </div>
            </div>

            <div class="lb-quick-add-box">
              <div class="lb-qa-row">
                <input type="text" id="lb-new-task-title" placeholder="New research task (e.g., Post-process MoSSe optical dielectric anisotropy)..." onkeydown="if(event.key==='Enter') labLogAddQuickTask('${_lbEsc(S.selectedDate)}')" />
                <button type="button" class="btn btn-primary btn-sm" onclick="labLogAddQuickTask('${_lbEsc(S.selectedDate)}')">+ Add Task</button>
              </div>
              <div class="lb-qa-meta">
                <input type="text" id="lb-new-task-project" placeholder="Project / Material" value="General Research" title="Project or Material" />
                <select id="lb-new-task-category" title="Category">
                  ${LOGBOOK_CATEGORIES.map(cat => `<option value="${cat}">${cat}</option>`).join("")}
                </select>
                <select id="lb-new-task-status" title="Status">
                  ${TASK_STATUSES.map(st => `<option value="${st}" ${st === "In Progress" ? "selected" : ""}>${st}</option>`).join("")}
                </select>
                <input type="number" id="lb-new-task-progress" value="30" min="0" max="100" step="5" title="Progress %" style="width:68px;" />
                <input type="number" id="lb-new-task-hours" value="1.5" min="0" max="24" step="0.5" title="Hours spent" style="width:66px;" />
                <input type="text" id="lb-new-task-notes" placeholder="Optional note..." style="flex:1; min-width:120px;" />
              </div>
            </div>

            <div class="lb-task-list">
              ${dayTasks.length ? dayTasks.map(t => `
                <div class="lb-task-row ${t.status === "Completed" ? "is-done" : ""}">
                  <input type="checkbox" ${t.status === "Completed" ? "checked" : ""} onchange="labLogToggleTaskDone('${_lbEsc(t.id)}')" title="Mark task complete" />
                  <div class="lb-task-body">
                    <div class="lb-task-top">
                      <span class="lb-task-title">${_lbEsc(t.title)}</span>
                      <span class="lb-chip-tag">${_lbEsc(t.project)}</span>
                      <span class="lb-chip-cat">${_lbEsc(t.category)}</span>
                      ${_lbStatusBadge(t.status)}
                    </div>
                    <div class="lb-task-controls">
                      <label style="font-size:11px; color:var(--text-secondary);">Progress:
                        <input type="range" min="0" max="100" step="5" value="${t.progress}" onchange="labLogUpdateTaskField('${_lbEsc(t.id)}', 'progress', this.value)" style="width:86px; vertical-align:middle;" />
                        <strong style="font-variant-numeric:tabular-nums;">${t.progress}%</strong>
                      </label>
                      <select class="castep-input" style="font-size:11px; padding:1px 5px;" onchange="labLogUpdateTaskField('${_lbEsc(t.id)}', 'status', this.value)">
                        ${TASK_STATUSES.map(st => `<option value="${st}" ${t.status === st ? "selected" : ""}>${st}</option>`).join("")}
                      </select>
                      <label style="font-size:11px; color:var(--text-secondary);">Time:
                        <input type="number" min="0" max="24" step="0.5" value="${t.hours}" onchange="labLogUpdateTaskField('${_lbEsc(t.id)}', 'hours', this.value)" class="castep-input-sm" style="width:52px;" /> h
                      </label>
                      ${t.notes ? `<span class="lb-task-note" title="${_lbEsc(t.notes)}">📝 ${_lbEsc(t.notes)}</span>` : ""}
                    </div>
                  </div>
                  <button type="button" class="pd-side-mini-btn pd-side-mini-danger" onclick="labLogDeleteTask('${_lbEsc(t.id)}')" title="Delete task">×</button>
                </div>
              `).join("") : `<div class="lb-empty-note">No research tasks logged for ${_lbEsc(S.selectedDate)}. Use the quick-add bar above to track today's progress.</div>`}
            </div>
          </div>
        </div>

        <!-- Bottom Full-Width: Computational Simulation Logbook (2-Col Card Grid) -->
        <div class="card lb-card lb-calc-section" style="margin-top:14px;">
          <div class="card-header" style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
            <div>
              <div class="card-title">🖥️ Computational Simulation Logbook (${dayCalcs.length})</div>
              <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">DFT job queue, cutoff/k-mesh settings, convergence outcomes &amp; cluster directories.</div>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" onclick="labLogImportActiveCastepJob()" title="Import details from currently loaded CastAn CASTEP job">📥 From CastAn</button>
              <button type="button" class="btn btn-teal btn-sm" onclick="labLogOpenCalcModal(null)">+ Log Calculation</button>
            </div>
          </div>

          <div class="${dayCalcs.length ? "lb-calc-grid" : "lb-calc-list"}">
            ${dayCalcs.length ? dayCalcs.map(c => `
              <div class="lb-calc-card">
                <div class="lb-calc-hd">
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                    <span class="lb-code-badge">${_lbEsc(c.code)}</span>
                    <strong style="font-size:13.5px; color:var(--text-main);">${_lbEsc(c.jobName)}</strong>
                    ${c.material ? `<span class="lb-chip-tag">${_lbEsc(c.material)}</span>` : ""}
                  </div>
                  <div style="display:flex; align-items:center; gap:5px;">
                    <button type="button" class="lb-status-btn" onclick="labLogCycleCalcStatus('${_lbEsc(c.id)}')" title="Click to cycle job status">${_lbStatusBadge(c.status)}</button>
                    <button type="button" class="pd-side-mini-btn" onclick="labLogOpenCalcModal('${_lbEsc(c.id)}')" title="Edit run">✎</button>
                    <button type="button" class="pd-side-mini-btn pd-side-mini-danger" onclick="labLogDeleteCalc('${_lbEsc(c.id)}')" title="Delete run">×</button>
                  </div>
                </div>
                <div class="lb-calc-meta">
                  <span><strong>Type:</strong> ${_lbEsc(c.calcType)} (${_lbEsc(c.functional)})</span>
                  ${c.ecut || c.kmesh ? `<span><strong>Params:</strong> ${_lbEsc([c.ecut, c.kmesh].filter(Boolean).join(" · "))}</span>` : ""}
                  <span><strong>HPC:</strong> ${_lbEsc(c.cluster)} · ${c.cores}c · ${c.wallHours}h</span>
                </div>
                ${c.resultSummary ? `<div class="lb-calc-res">📊 <strong>Output:</strong> ${_lbEsc(c.resultSummary)}</div>` : ""}
                ${c.folderPath ? `<div class="lb-calc-path">📁 <code>${_lbEsc(c.folderPath)}</code></div>` : ""}
                ${c.notes ? `<div class="lb-calc-notes">${_lbEsc(c.notes)}</div>` : ""}
              </div>
            `).join("") : `<div class="lb-empty-note">No DFT or computational runs logged for ${_lbEsc(S.selectedDate)}. Click <strong>+ Log Calculation</strong> or import from <strong>CastAn</strong>.</div>`}
          </div>
        </div>
      `;
    } else if (S.viewMode === "week") {
      const wk = _lbWeekBoundsMonSun(S.selectedDate);
      const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      const weekCards = wk.days.map((dStr, idx) => {
        const dObj = visData.days[dStr] || {};
        const dHrs = _lbComputeDayHours(dObj, dStr);
        const dtTasks = _lbFilterRecords(visData.tasks, d => d === dStr, t => `${t.title} ${t.project} ${t.category} ${t.notes}`);
        const dtCalcs = _lbFilterRecords(visData.calcs, d => d === dStr, c => `${c.jobName} ${c.code} ${c.material} ${c.resultSummary}`);
        const isToday = dStr === todayStr;
        const isSel = dStr === S.selectedDate;
        const missedOut = Boolean(dObj.checkIn && !dObj.checkOut && dStr < todayStr);
        const attText = dObj.checkIn
          ? (dObj.checkOut ? `${dObj.checkIn}–${dObj.checkOut}` : (isToday ? `${dObj.checkIn}–Now` : `${dObj.checkIn} (No Out)`))
          : "No Check-In";
        const hrsText = dObj.checkIn
          ? (missedOut ? "0.0h" : (dHrs.hours > 0 ? _lbFmtHours(dHrs.hours, true) : (dObj.checkOut ? "0.0h" : "0.0h")))
          : "—";
        return `
          <div class="lb-week-day-card ${isToday ? "is-today" : ""} ${isSel ? "is-selected" : ""}" onclick="labLogSelectDate('${dStr}', false)">
            <div class="lb-wd-hd">
              <div>
                <span class="lb-wd-name">${dayLabels[idx]}</span>
                <span class="lb-wd-date">${dStr.slice(5)}</span>
              </div>
              <button type="button" class="pd-side-mini-btn" onclick="event.stopPropagation(); labLogSelectDate('${dStr}', true);" title="Open Day Workbench">Open →</button>
            </div>
            <div class="lb-wd-att ${dObj.checkIn ? "has-in" : ""}">
              <span>🕒 ${_lbEsc(attText)}</span>
              <strong>${hrsText}</strong>
            </div>
            ${dObj.focus ? `<div class="lb-wd-focus" title="${_lbEsc(dObj.focus)}"><span>🎯 ${_lbEsc(dObj.focus)}</span></div>` : ""}
            <div class="lb-wd-items">
              ${dtTasks.slice(0, 4).map(t => `
                <div class="lb-wd-item">
                  <span>${t.status === "Completed" ? "✓" : (t.status === "Blocked" ? "!" : "•")} ${_lbEsc(t.title)}</span>
                  <em>${t.progress}%</em>
                </div>
              `).join("")}
              ${dtCalcs.slice(0, 3).map(c => `
                <div class="lb-wd-calc">
                  <span>🖥 ${_lbEsc(c.jobName)}</span>
                  <em>${_lbEsc(c.status)}</em>
                </div>
              `).join("")}
              ${(!dtTasks.length && !dtCalcs.length) ? `<div class="lb-wd-empty">No entries</div>` : ""}
            </div>
          </div>
        `;
      }).join("");

      bodyHtml = `
        <div class="card lb-card">
          <div class="card-header" style="margin-bottom:12px;">
            <div>
              <div class="card-title">🗓️ Weekly Lab Schedule &amp; Simulation Overview (${_lbEsc(wk.start)} to ${_lbEsc(wk.end)})</div>
              <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">Click any day card to preview or click <strong>Open →</strong> to jump straight into its daily workbench.</div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              ${canEdit ? `<button type="button" class="btn btn-teal btn-sm" onclick="labLogSendWeekToWeeklyReport()">📤 Send Week to Weekly Report (.pptx)</button>` : ""}
            </div>
          </div>
          <div class="lb-week-grid">${weekCards}</div>
        </div>

        <div class="card lb-card" style="margin-top:14px;">
          <div class="card-header" style="margin-bottom:8px;">
            <div class="card-title">🔬 All Simulations &amp; Key Tasks This Week (${rangeCalcs.length} Runs · ${rangeTasks.length} Tasks)</div>
          </div>
          <div style="overflow-x:auto;">
            <table class="data-table lb-summary-table" style="width:100%; font-size:12.5px;">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Job / Task</th>
                  <th>Project / Material</th>
                  <th>Code / Category</th>
                  <th>Status</th>
                  <th>Progress / Output</th>
                </tr>
              </thead>
              <tbody>
                ${[
                  ...rangeCalcs.slice().sort((a, b) => a.date.localeCompare(b.date)).map(c => `<tr>
                    <td>${_lbEsc(c.date)}</td>
                    <td><span class="lb-code-badge">${_lbEsc(c.code)}</span></td>
                    <td><strong>${_lbEsc(c.jobName)}</strong></td>
                    <td>${_lbEsc(c.material || "—")}</td>
                    <td>${_lbEsc(c.calcType)} (${_lbEsc(c.functional)})</td>
                    <td>${_lbStatusBadge(c.status)}</td>
                    <td>${_lbEsc(c.resultSummary || `${c.cores}c · ${c.wallHours}h`)}</td>
                  </tr>`),
                  ...rangeTasks.slice().sort((a, b) => a.date.localeCompare(b.date)).map(t => `<tr>
                    <td>${_lbEsc(t.date)}</td>
                    <td><span class="lb-chip-tag">Task</span></td>
                    <td><strong>${_lbEsc(t.title)}</strong></td>
                    <td>${_lbEsc(t.project)}</td>
                    <td>${_lbEsc(t.category)}</td>
                    <td>${_lbStatusBadge(t.status)}</td>
                    <td>${t.progress}% (${t.hours}h)${t.notes ? ` — ${_lbEsc(t.notes)}` : ""}</td>
                  </tr>`)
                ].join("") || `<tr><td colspan="7" style="text-align:center; padding:18px; color:var(--text-muted);">No tasks or computational runs recorded this week.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else {
      // MONTH VIEW
      const m = /^(\d{4})-(\d{2})$/.exec(S.monthCursor);
      const y = Number(m[1]), m0 = Number(m[2]) - 1;
      const firstDt = new Date(Date.UTC(y, m0, 1));
      const firstDowMon0 = (firstDt.getUTCDay() + 6) % 7; // Mon=0..Sun=6
      const daysInMonth = new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
      const cells = [];
      for (let i = 0; i < firstDowMon0; i++) cells.push(`<div class="lb-cal-cell is-pad"></div>`);
      for (let d = 1; d <= daysInMonth; d++) {
        const ds = `${y}-${String(m0 + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const dObj = visData.days[ds];
        const dHrs = _lbComputeDayHours(dObj, ds);
        const nT = visData.tasks.filter(t => t.date === ds);
        const nDone = nT.filter(t => t.status === "Completed").length;
        const nC = visData.calcs.filter(c => c.date === ds);
        const isToday = ds === todayStr;
        const hasAtt = Boolean(dObj && _lbParseTimeMin(dObj.checkIn) !== null);
        const heatCls = dHrs.hours >= 8 ? "heat-hi" : (dHrs.hours >= 4 ? "heat-mid" : (dHrs.hours > 0 ? "heat-lo" : (hasAtt ? "heat-att" : "")));
        const isSel = ds === S.selectedDate;
        const cellTime = dObj?.checkIn
          ? (dObj.checkOut ? `${dObj.checkIn}–${dObj.checkOut}` : (isToday ? `${dObj.checkIn}–Now` : `${dObj.checkIn} (No Out)`))
          : "";
        cells.push(`
          <div class="lb-cal-cell ${heatCls} ${isToday ? "is-today" : ""} ${isSel ? "is-selected" : ""}" onclick="labLogSelectDate('${ds}', false)" ondblclick="labLogSelectDate('${ds}', true)">
            <div class="lb-cal-top">
              <span class="lb-cal-num">${d}</span>
              ${(dHrs.hours > 0 || hasAtt) ? `<span class="lb-cal-hrs">${_lbFmtHours(dHrs.hours, true)}</span>` : ""}
            </div>
            ${cellTime ? `<div class="lb-cal-time">${_lbEsc(cellTime)}</div>` : ""}
            <div class="lb-cal-badges">
              ${nT.length ? `<span class="lb-cal-pill-t" title="${nDone}/${nT.length} tasks done">✓ ${nDone}/${nT.length}</span>` : ""}
              ${nC.length ? `<span class="lb-cal-pill-c" title="${nC.length} simulation run(s)">⚡ ${nC.length}</span>` : ""}
            </div>
          </div>
        `);
      }

      const selDayObj = visData.days[S.selectedDate] || {};
      const selHrs = _lbComputeDayHours(selDayObj, S.selectedDate);
      const selTasks = visData.tasks.filter(t => t.date === S.selectedDate);
      const selCalcs = visData.calcs.filter(c => c.date === S.selectedDate);

      bodyHtml = `
        <div class="lb-month-layout">
          <div class="card lb-card">
            <div class="card-header" style="margin-bottom:10px;">
              <div>
                <div class="card-title">📆 Monthly Lab &amp; Simulation Calendar — ${_lbEsc(_lbFormatMonthTitle(S.monthCursor))}</div>
                <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">Click a date to inspect details or double-click to edit in Day View.</div>
              </div>
              <div class="lb-heat-legend">
                <span>Hours:</span>
                <span class="lb-swatch heat-lo">1–4h</span>
                <span class="lb-swatch heat-mid">4–8h</span>
                <span class="lb-swatch heat-hi">8h+</span>
              </div>
            </div>
            <div class="lb-cal-dow">
              <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
            </div>
            <div class="lb-cal-grid">${cells.join("")}</div>
          </div>

          <!-- Selected Day Inspector Side Panel -->
          <div class="card lb-card">
            <div class="card-header" style="margin-bottom:8px;">
              <div>
                <div class="card-title">🔎 ${_lbEsc(_lbFormatHumanDate(S.selectedDate))}</div>
                <div style="font-size:12px; color:var(--text-muted);">${selDayObj.checkIn ? `${_lbEsc(selDayObj.checkIn)} ${selDayObj.checkOut ? `– ${_lbEsc(selDayObj.checkOut)}` : (S.selectedDate === todayStr ? "– Ongoing" : "(Missed Check-Out)")} · ${_lbFmtHours(selHrs.hours)}` : "No attendance logged"}</div>
              </div>
              <button type="button" class="btn btn-primary btn-sm" onclick="labLogSelectDate('${S.selectedDate}', true)">Open Day →</button>
            </div>
            ${selDayObj.focus ? `<div style="padding:7px 10px; background:var(--primary-soft); border:1px solid var(--border-color); border-radius:8px; font-size:12.5px; margin-bottom:10px;"><strong>Goal:</strong> ${_lbEsc(selDayObj.focus)}</div>` : ""}
            <div style="font-size:12px; font-weight:700; color:var(--text-secondary); margin:6px 0 4px;">Research Tasks (${selTasks.length})</div>
            <div style="display:flex; flex-direction:column; gap:5px; margin-bottom:10px;">
              ${selTasks.length ? selTasks.map(t => `<div style="display:flex; justify-content:space-between; gap:6px; font-size:12px; padding:5px 8px; background:#f8fafc; border-radius:6px;"><span>${_lbEsc(t.title)}</span><strong>${t.progress}%</strong></div>`).join("") : `<div class="lb-empty-note">None logged</div>`}
            </div>
            <div style="font-size:12px; font-weight:700; color:var(--text-secondary); margin:6px 0 4px;">Computational Runs (${selCalcs.length})</div>
            <div style="display:flex; flex-direction:column; gap:5px;">
              ${selCalcs.length ? selCalcs.map(c => `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:12px; padding:5px 8px; background:#f8fafc; border-radius:6px;"><span><strong>${_lbEsc(c.code)}</strong>: ${_lbEsc(c.jobName)}</span>${_lbStatusBadge(c.status)}</div>`).join("") : `<div class="lb-empty-note">None logged</div>`}
            </div>
          </div>
        </div>

        <div class="card lb-card" style="margin-top:14px;">
          <canvas id="lb-month-chart-canvas" height="200"></canvas>
        </div>
      `;
    }

    root.innerHTML = `
      <!-- Professional Logbook Top Header & Quick Lab Check-In Bar -->
      <div class="lb-hero-bar">
        <div class="lb-hero-left">
          <div class="lb-hero-title-row">
            <h2 class="lb-hero-title">Research &amp; Computational Lab Logbook</h2>
            <span class="cal-header-pill">KST · <span id="lb-live-clock">${kstNow.clockStr}</span></span>
            ${todayStatusHtml}
          </div>
          <div class="lb-hero-sub">
            Daily lab attendance, DFT/HPC simulation run logbook &amp; milestone tracking across Day, Week, and Month views.
          </div>
        </div>
        <div class="lb-hero-actions">
          ${todayRec && todayRec.checkIn && !todayRec.checkOut
            ? `<button type="button" class="btn btn-primary btn-sm" onclick="labLogCheckOutNow('${todayStr}')" title="Check Out of Lab now (KST)">🔴 Check Out Now</button>`
            : todayRec && todayRec.checkOut
              ? `<button type="button" class="btn btn-primary btn-sm" onclick="labLogCheckOutNow('${todayStr}')" title="Update today's Check-Out to current KST time">🔄 Update Check-Out</button>`
              : `<button type="button" class="btn btn-outline btn-sm" onclick="labLogCheckInNow('${todayStr}')" title="Check In to Lab now (KST)">🟢 Check In Now</button>`}
          <button type="button" class="btn btn-teal btn-sm" onclick="labLogOpenCalcModal(null)">+ Log Calculation</button>
          <details class="castep-export-menu">
            <summary>⚙ Tools &amp; Export</summary>
            <div class="castep-export-popover">
              <button type="button" onclick="labLogExportCSV()"><span>📊 Export Logbook</span><span class="exp-ext">CSV</span></button>
              <button type="button" onclick="labLogSendWeekToWeeklyReport()"><span>📽 Send to Weekly Report</span><span class="exp-ext">PPTX</span></button>
              <div class="exp-div"></div>
              <button type="button" onclick="loadLabLogbookSampleDemo()"><span>✨ Load Sample PhD Week</span><span class="exp-ext">DEMO</span></button>
            </div>
          </details>
        </div>
      </div>

      <!-- 4 KPI Cards (Contextual to Day / Week / Month) -->
      <div class="lb-kpi-grid">
        <div class="tr-kpi-card" style="border-top-color:#b45309;">
          <div class="tr-kpi-hd" style="color:#b45309;">⏱ LAB ATTENDANCE</div>
          <div class="tr-kpi-main" style="color:#78350f;">${_lbFmtHours(totalNetHours)} <span class="tr-unit">(${checkedInDays} day${checkedInDays === 1 ? "" : "s"})</span></div>
          <div class="tr-kpi-note">${S.viewMode === "day" ? "Net hours on bench (after break)" : `Avg ${(checkedInDays ? (totalNetHours / checkedInDays) : 0).toFixed(1)}h / active day`}</div>
        </div>
        <div class="tr-kpi-card" style="border-top-color:#059669;">
          <div class="tr-kpi-hd" style="color:#059669;">✅ RESEARCH PROGRESS</div>
          <div class="tr-kpi-main" style="color:#065f46;">${doneTasks}/${rangeTasks.length} <span class="tr-unit">(${avgProgress}% avg)</span></div>
          <div class="tr-kpi-note">${activeTasks} In Progress · ${blockedTasks} Blocked</div>
        </div>
        <div class="tr-kpi-card" style="border-top-color:#1d4ed8;">
          <div class="tr-kpi-hd" style="color:#1d4ed8;">🖥 SIMULATION LOGBOOK</div>
          <div class="tr-kpi-main" style="color:#1e3a8a;">${convCalcs}/${rangeCalcs.length} <span class="tr-unit">Converged</span></div>
          <div class="tr-kpi-note">${runCalcs} Running/Queued · ${errCalcs} Warning/Failed · ${Math.round(cpuHours).toLocaleString()} core-h</div>
        </div>
        <div class="tr-kpi-card" style="border-top-color:#7c3aed;">
          <div class="tr-kpi-hd" style="color:#7c3aed;">📅 ACTIVE HORIZON</div>
          <div class="tr-kpi-main" style="color:#5b21b6; font-size:16px;">${_lbEsc(rangeTitle)}</div>
          <div class="tr-kpi-note">${rangeStart === rangeEnd ? "Single-day focus workbench" : `${rangeStart} to ${rangeEnd}`}</div>
        </div>
      </div>

      <!-- Unified View Switcher (Day / Week / Month), Date Navigator & Search Filters -->
      <div class="lb-toolbar card">
        <div class="lb-view-pills" role="tablist" aria-label="Logbook Time View">
          <button type="button" class="lb-view-pill ${S.viewMode === "day" ? "active" : ""}" onclick="setLabLogbookView('day')">📅 Day</button>
          <button type="button" class="lb-view-pill ${S.viewMode === "week" ? "active" : ""}" onclick="setLabLogbookView('week')">🗓 Week</button>
          <button type="button" class="lb-view-pill ${S.viewMode === "month" ? "active" : ""}" onclick="setLabLogbookView('month')">📆 Month</button>
        </div>

        <div class="lb-date-nav">
          <button type="button" class="btn btn-outline btn-sm" onclick="labLogNavigate(-1)">‹ Prev</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="labLogNavigate(0)">Today</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="labLogNavigate(1)">Next ›</button>
          <input type="date" value="${_lbEsc(S.selectedDate)}" onchange="labLogSelectDate(this.value, false)" class="castep-input" style="font-weight:700; width:136px;" title="Jump to date" />
        </div>

        <div class="lb-filters">
          <input type="text" id="lb-filter-search" class="castep-input" placeholder="Search tasks, jobs, formulas..." value="${_lbEsc(S.searchQuery)}" oninput="labLogApplyFilters()" />
          <select id="lb-filter-status" class="castep-input" onchange="labLogApplyFilters()">
            <option value="all">All Statuses</option>
            ${Array.from(new Set([...TASK_STATUSES, ...CALC_STATUSES])).map(st => `<option value="${st}" ${S.filterStatus === st ? "selected" : ""}>${st}</option>`).join("")}
          </select>
          <select id="lb-filter-code" class="castep-input" onchange="labLogApplyFilters()">
            <option value="all">All Codes</option>
            ${CALC_CODES.map(cd => `<option value="${cd}" ${S.filterCode === cd ? "selected" : ""}>${cd}</option>`).join("")}
          </select>
          <select id="lb-filter-project" class="castep-input" onchange="labLogApplyFilters()">
            <option value="all">All Projects</option>
            ${allProjects.map(p => `<option value="${_lbEsc(p)}" ${S.filterProject === p ? "selected" : ""}>${_lbEsc(p)}</option>`).join("")}
          </select>
        </div>
      </div>

      <!-- Active View Body -->
      ${bodyHtml}
    `;

    if (S.viewMode === "month") {
      requestAnimationFrame(() => _lbDrawMonthChart(S.monthCursor, visData));
    }
  }
  window.renderLabLogbookTab = renderLabLogbookTab;

  function initLabLogbookTab() {
    const S = window.LAB_LOGBOOK_STATE;
    loadLabLogbookFromWorkspace();
    if (!S.liveClockTimer) {
      S.liveClockTimer = setInterval(() => {
        const el = document.getElementById("lb-live-clock");
        if (el) el.textContent = _lbKstParts(new Date()).clockStr;
      }, 1000);
    }
    if (!S._resizeBound) {
      S._resizeBound = true;
      let resizeTid = null;
      window.addEventListener("resize", () => {
        if (window.LAB_LOGBOOK_STATE.viewMode !== "month") return;
        clearTimeout(resizeTid);
        resizeTid = setTimeout(() => {
          const pane = document.getElementById("tab-lab-logbook");
          if (pane && pane.classList.contains("active")) {
            _lbDrawMonthChart(window.LAB_LOGBOOK_STATE.monthCursor, _lbGetVisibleData());
          }
        }, 120);
      });
    }
    renderLabLogbookTab();
    S.bound = true;
  }
  window.initLabLogbookTab = initLabLogbookTab;
})();
