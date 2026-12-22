// ============================================================================
// Pro Research Calendar — Date, Timezone, All-Day, RRULE & ICS/CSV Utilities (v359)
// Pure timezone-naive calendar arithmetic + exact Google Calendar start.date vs
// start.dateTime parsing (fixes the 09:00 KST all-day offset bug completely).
// ============================================================================

(function (global) {
  "use strict";

  const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  const SHORT_MONTH_NAMES = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];
  const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const WEEKDAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const RRULE_DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

  const TIMEZONE_OPTIONS = [
    { id: "Asia/Seoul", label: "KST · GMT+9 (Seoul)" },
    { id: "Asia/Tokyo", label: "JST · GMT+9 (Tokyo)" },
    { id: "Asia/Ho_Chi_Minh", label: "ICT · GMT+7 (Ho Chi Minh)" },
    { id: "Asia/Shanghai", label: "CST · GMT+8 (Beijing/Shanghai)" },
    { id: "Asia/Singapore", label: "SGT · GMT+8 (Singapore)" },
    { id: "UTC", label: "UTC · GMT+0" },
    { id: "Europe/London", label: "GMT/BST (London)" },
    { id: "Europe/Berlin", label: "CET/CEST (Berlin)" },
    { id: "America/New_York", label: "EST/EDT (New York)" },
    { id: "America/Chicago", label: "CST/CDT (Chicago)" },
    { id: "America/Los_Angeles", label: "PST/PDT (Los Angeles)" }
  ];

  function pad2(n) {
    return String(Math.floor(Number(n) || 0)).padStart(2, "0");
  }

  // Pure local calendar date (no UTC midnight timezone shift)
  function parseIsoDate(iso) {
    const m = String(iso || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }
    return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
  }

  function formatIsoDate(d) {
    if (!(d instanceof Date) || Number.isNaN(d.getTime())) return getTodayIso();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function addDaysIso(iso, deltaDays) {
    const d = parseIsoDate(iso);
    d.setDate(d.getDate() + Number(deltaDays || 0));
    return formatIsoDate(d);
  }

  function diffDaysIso(startIso, endIso) {
    const a = parseIsoDate(startIso);
    const b = parseIsoDate(endIso);
    const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcB - utcA) / 86400000);
  }

  function datesInRange(startIso, endIso, maxDays = 120) {
    const s = String(startIso || "").slice(0, 10);
    const e = String(endIso || s).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return [];
    const total = Math.max(0, Math.min(maxDays - 1, diffDaysIso(s, e >= s ? e : s)));
    const out = [];
    for (let i = 0; i <= total; i++) out.push(addDaysIso(s, i));
    return out;
  }

  function getActiveTimezone() {
    if (global.CalCategories && typeof global.CalCategories.getSettings === "function") {
      return global.CalCategories.getSettings().timezone || "Asia/Seoul";
    }
    return "Asia/Seoul";
  }

  function getTimezoneShortLabel(tz = null) {
    const zone = tz || getActiveTimezone();
    const found = TIMEZONE_OPTIONS.find(t => t.id === zone);
    if (found) return found.label.split(" (")[0];
    try {
      const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(new Date());
      const tzPart = parts.find(p => p.type === "timeZoneName")?.value || zone;
      return `${zone.split("/").pop().replace(/_/g, " ")} · ${tzPart}`;
    } catch (_) {
      return zone;
    }
  }

  function getTodayIso(tz = null) {
    const zone = tz || getActiveTimezone();
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"
      }).format(new Date());
    } catch (_) {
      return formatIsoDate(new Date());
    }
  }

  function getCurrentMinutesInTz(tz = null) {
    const zone = tz || getActiveTimezone();
    try {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: zone, hour: "2-digit", minute: "2-digit", hour12: false
      }).formatToParts(new Date());
      const hh = parseInt(parts.find(p => p.type === "hour")?.value || "0", 10);
      const mm = parseInt(parts.find(p => p.type === "minute")?.value || "0", 10);
      return ((hh === 24 ? 0 : hh) * 60) + mm;
    } catch (_) {
      const now = new Date();
      return now.getHours() * 60 + now.getMinutes();
    }
  }

  function getTzOffsetString(isoDate, tz = null) {
    const zone = tz || getActiveTimezone();
    if (zone === "Asia/Seoul" || zone === "Asia/Tokyo") return "+09:00";
    if (zone === "UTC") return "+00:00";
    try {
      const probe = new Date(`${isoDate || getTodayIso(zone)}T12:00:00Z`);
      const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" }).formatToParts(probe);
      const val = parts.find(p => p.type === "timeZoneName")?.value || "GMT+09:00";
      const m = val.match(/GMT([+-]\d{2}:\d{2})/i);
      return m ? m[1] : "+09:00";
    } catch (_) {
      return "+09:00";
    }
  }

  // Convert local date + HH:MM in target timezone -> RFC 3339 dateTime string for Google Calendar API
  function buildRfc3339DateTime(isoDate, hhmm, tz = null) {
    const zone = tz || getActiveTimezone();
    const t = /^\d{2}:\d{2}$/.test(String(hhmm || "")) ? hhmm : "09:00";
    const offset = getTzOffsetString(isoDate, zone);
    return `${isoDate}T${t}:00${offset}`;
  }

  // Parse Google Calendar event start/end accurately:
  // - If start.date is present (and NOT start.dateTime): ALL-DAY event!
  //   Timezone-naive local date; end.date is EXCLUSIVE (subtract 1 day cleanly); NO 09:00 shift!
  // - If start.dateTime is present: TIMED event converted to target timezone.
  function parseGoogleEventDates(gStart, gEnd, tz = null) {
    const zone = tz || getActiveTimezone();
    if (gStart && gStart.date && !gStart.dateTime) {
      const startDate = String(gStart.date).slice(0, 10);
      let endDate = startDate;
      if (gEnd && gEnd.date) {
        const rawEnd = String(gEnd.date).slice(0, 10);
        // Google Calendar all-day end.date is EXCLUSIVE (e.g. 1-day Dec 24 -> end.date Dec 25)
        const inclusiveEnd = addDaysIso(rawEnd, -1);
        endDate = inclusiveEnd >= startDate ? inclusiveEnd : startDate;
      }
      return {
        all_day: true,
        start_date: startDate,
        end_date: endDate,
        start_time: "",
        end_time: ""
      };
    }

    const sParts = formatIsoDateTimeInTz(gStart?.dateTime || gStart?.date || "", zone, "09:00");
    const eParts = formatIsoDateTimeInTz(gEnd?.dateTime || gEnd?.date || "", zone, "10:00");
    let endDate = eParts.date || sParts.date;
    let endTime = eParts.time || "10:00";
    // Handle midnight end (e.g. 23:00 -> next day 00:00 should remain same day 23:59 if single timed block or preserve)
    if (endDate < sParts.date) endDate = sParts.date;
    return {
      all_day: false,
      start_date: sParts.date,
      end_date: endDate,
      start_time: sParts.time,
      end_time: endTime
    };
  }

  function formatIsoDateTimeInTz(rawIso, tz = null, fallbackTime = "09:00") {
    const zone = tz || getActiveTimezone();
    const s = String(rawIso || "").trim();
    if (!s) return { date: getTodayIso(zone), time: fallbackTime, isDateOnly: false };
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      return { date: s, time: "", isDateOnly: true };
    }
    try {
      const dt = new Date(s);
      if (!Number.isNaN(dt.getTime())) {
        const dateStr = new Intl.DateTimeFormat("en-CA", {
          timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"
        }).format(dt);
        const parts = new Intl.DateTimeFormat("en-GB", {
          timeZone: zone, hour: "2-digit", minute: "2-digit", hour12: false
        }).formatToParts(dt);
        const hh = parts.find(p => p.type === "hour")?.value || "09";
        const mm = parts.find(p => p.type === "minute")?.value || "00";
        return { date: dateStr, time: `${hh === "24" ? "00" : hh}:${mm}`, isDateOnly: false };
      }
    } catch (_) {}
    return {
      date: s.slice(0, 10),
      time: s.length >= 16 ? s.slice(11, 16) : fallbackTime,
      isDateOnly: false
    };
  }

  function parseTimeToMinutes(timeStr, fallbackMin = 540) {
    const m = String(timeStr || "").match(/^(\d{1,2}):(\d{2})/);
    if (!m) return fallbackMin;
    return Math.min(24 * 60, Math.max(0, parseInt(m[1], 10) * 60 + parseInt(m[2], 10)));
  }

  function minutesToTimeStr(mins) {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(Number(mins) || 0)));
    return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
  }

  function snapMinutes(mins, step = 15) {
    return Math.round((Number(mins) || 0) / step) * step;
  }

  // Detect & auto-heal legacy all-day events (e.g., holidays stored with 09:00–18:00 from pre-v359 bug)
  function isLegacyCorruptedAllDay(ev) {
    if (!ev || typeof ev !== "object") return false;
    if (typeof ev.all_day === "boolean") return ev.all_day;
    if (!ev.start_time && !ev.end_time) return true;
    const isGcal = Boolean(ev.syncedWithGoogle || ev.googleEventId);
    const calName = String(ev.googleCalendarName || "").toLowerCase();
    const is0918 = ev.start_time === "09:00" && ev.end_time === "18:00";
    if (isGcal && is0918) {
      if (calName.includes("holiday") || calName.includes("(kr)")) return true;
      if (ev.end_date && ev.start_date && ev.end_date > ev.start_date) return true;
    }
    return false;
  }

  // Normalize any event object (legacy or Pro) into a consistent schema without losing any field
  function normalizeEvent(raw) {
    if (!raw || typeof raw !== "object") return null;
    const allDay = isLegacyCorruptedAllDay(raw);
    const startDate = String(raw.start_date || getTodayIso()).slice(0, 10);
    let endDate = String(raw.end_date || startDate).slice(0, 10);
    if (endDate < startDate) endDate = startDate;

    // Normalize legacy status ("Scheduled" -> "Planned" optional display; preserve user selection)
    const validStatuses = ["Planned", "Scheduled", "In Progress", "Completed", "Postponed", "Cancelled"];
    let status = validStatuses.includes(raw.status) ? raw.status : "Planned";
    if (status === "Scheduled") status = "Planned";

    const validPriorities = ["Low", "Medium", "High", "Urgent"];
    let priority = raw.priority === "Normal" ? "Medium" : raw.priority;
    if (!validPriorities.includes(priority)) priority = "Medium";

    const checklist = Array.isArray(raw.checklist)
      ? raw.checklist.map((c, idx) => ({
          id: c.id || `chk_${idx}_${Date.now()}`,
          text: String(c.text || "").trim(),
          done: Boolean(c.done)
        })).filter(c => c.text)
      : [];

    const tags = Array.isArray(raw.tags)
      ? Array.from(new Set(raw.tags.map(t => String(t || "").trim().replace(/^#+/, "")).filter(Boolean)))
      : (typeof raw.tags === "string"
          ? Array.from(new Set(raw.tags.split(/[,\s]+/).map(t => t.trim().replace(/^#+/, "")).filter(Boolean)))
          : []);

    const collaborators = Array.isArray(raw.collaborators)
      ? raw.collaborators.map(c => ({
          name: String(c.name || c.label || c.email || "").trim(),
          email: String(c.email || "").trim().toLowerCase(),
          role: String(c.role || "Collaborator").trim(),
          rsvp: String(c.rsvp || c.responseStatus || "").trim()
        })).filter(c => c.name || c.email)
      : [];

    const reminderMinutes = raw.reminder_minutes !== undefined && raw.reminder_minutes !== null && raw.reminder_minutes !== ""
      ? Number(raw.reminder_minutes)
      : 30;

    return {
      ...raw,
      all_day: allDay,
      start_date: startDate,
      end_date: endDate,
      start_time: allDay ? "" : (raw.start_time || "09:00"),
      end_time: allDay ? "" : (raw.end_time || "10:00"),
      status,
      priority,
      tags,
      checklist,
      collaborators,
      meeting_link: String(raw.meeting_link || "").trim(),
      rrule: String(raw.rrule || "").trim(),
      reminder_minutes: Number.isFinite(reminderMinutes) ? reminderMinutes : 30,
      send_updates: Boolean(raw.send_updates),
      attach_google_meet: Boolean(raw.attach_google_meet),
      googleCalendarId: raw.googleCalendarId || (raw.syncedWithGoogle ? "primary" : ""),
      googleCalendarName: raw.googleCalendarName || "",
      googleCalendarColor: raw.googleCalendarColor || "",
      googleHtmlLink: raw.googleHtmlLink || ""
    };
  }

  function formatEventTimeSummary(ev) {
    const norm = normalizeEvent(ev);
    if (!norm) return "";
    const isMulti = norm.end_date && norm.end_date !== norm.start_date;
    const days = isMulti ? (diffDaysIso(norm.start_date, norm.end_date) + 1) : 1;
    if (norm.all_day) {
      return isMulti ? `All day · ${norm.start_date} → ${norm.end_date} (${days}d)` : "All day";
    }
    if (isMulti) {
      return `${norm.start_date} ${norm.start_time} → ${norm.end_date} ${norm.end_time} (${days}d)`;
    }
    return `${norm.start_time} – ${norm.end_time}`;
  }

  // ---------- RRULE Builder, Parser & Range Expander ----------

  function parseRRule(rruleStr) {
    const clean = String(rruleStr || "").replace(/^RRULE:/i, "").trim();
    if (!clean) {
      return { freq: "NONE", interval: 1, byday: [], endMode: "NEVER", until: "", count: 10 };
    }
    const parts = {};
    clean.split(";").forEach(seg => {
      const [k, v] = seg.split("=");
      if (k && v) parts[k.trim().toUpperCase()] = v.trim().toUpperCase();
    });
    const freq = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(parts.FREQ) ? parts.FREQ : "NONE";
    const interval = Math.max(1, parseInt(parts.INTERVAL || "1", 10) || 1);
    const byday = parts.BYDAY ? parts.BYDAY.split(",").filter(d => RRULE_DAYS.includes(d)) : [];
    let endMode = "NEVER";
    let until = "";
    let count = 10;
    if (parts.COUNT) {
      endMode = "COUNT";
      count = Math.max(1, Math.min(365, parseInt(parts.COUNT, 10) || 10));
    } else if (parts.UNTIL) {
      endMode = "UNTIL";
      const m = parts.UNTIL.match(/^(\d{4})(\d{2})(\d{2})/);
      if (m) until = `${m[1]}-${m[2]}-${m[3]}`;
    }
    return { freq, interval, byday, endMode, until, count };
  }

  function buildRRule(cfg) {
    if (!cfg || !cfg.freq || cfg.freq === "NONE") return "";
    const segs = [`FREQ=${cfg.freq}`];
    const interval = Math.max(1, parseInt(cfg.interval || "1", 10) || 1);
    if (interval > 1) segs.push(`INTERVAL=${interval}`);
    if (cfg.freq === "WEEKLY" && Array.isArray(cfg.byday) && cfg.byday.length > 0) {
      const valid = cfg.byday.filter(d => RRULE_DAYS.includes(d));
      if (valid.length) segs.push(`BYDAY=${valid.join(",")}`);
    }
    if (cfg.endMode === "COUNT") {
      const cnt = Math.max(1, Math.min(365, parseInt(cfg.count || "10", 10) || 10));
      segs.push(`COUNT=${cnt}`);
    } else if (cfg.endMode === "UNTIL" && /^\d{4}-\d{2}-\d{2}$/.test(cfg.until || "")) {
      segs.push(`UNTIL=${cfg.until.replace(/-/g, "")}T235959Z`);
    }
    return segs.join(";");
  }

  function describeRRule(rruleStr) {
    const p = parseRRule(rruleStr);
    if (p.freq === "NONE") return "Does not repeat";
    const unitMap = { DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" };
    const unit = unitMap[p.freq] || "day";
    let txt = p.interval === 1 ? `Every ${unit}` : `Every ${p.interval} ${unit}s`;
    if (p.freq === "WEEKLY" && p.byday.length) {
      const dayLabel = { SU: "Sun", MO: "Mon", TU: "Tue", WE: "Wed", TH: "Thu", FR: "Fri", SA: "Sat" };
      txt += ` on ${p.byday.map(d => dayLabel[d] || d).join(", ")}`;
    }
    if (p.endMode === "COUNT") txt += `, ${p.count} times`;
    else if (p.endMode === "UNTIL" && p.until) txt += `, until ${p.until}`;
    return txt;
  }

  // Expand recurring events cleanly inside [rangeStartIso, rangeEndIso]
  function expandEventsForRange(eventsList, rangeStartIso, rangeEndIso) {
    const out = [];
    const maxOccurrences = 180;
    for (const rawEv of (eventsList || [])) {
      const ev = normalizeEvent(rawEv);
      if (!ev || !ev.start_date) continue;
      const spanDays = Math.max(0, diffDaysIso(ev.start_date, ev.end_date || ev.start_date));

      if (!ev.rrule) {
        if (ev.end_date >= rangeStartIso && ev.start_date <= rangeEndIso) {
          out.push(ev);
        }
        continue;
      }

      const rule = parseRRule(ev.rrule);
      if (rule.freq === "NONE") {
        if (ev.end_date >= rangeStartIso && ev.start_date <= rangeEndIso) out.push(ev);
        continue;
      }

      const startD = parseIsoDate(ev.start_date);
      const hardEnd = rule.endMode === "UNTIL" && rule.until
        ? (rule.until < rangeEndIso ? rule.until : rangeEndIso)
        : rangeEndIso;
      const maxCount = rule.endMode === "COUNT" ? rule.count : maxOccurrences;

      let countEmitted = 0;
      let safety = 0;

      const pushOccurrence = (occStartIso) => {
        countEmitted++;
        const occEndIso = addDaysIso(occStartIso, spanDays);
        if (occEndIso >= rangeStartIso && occStartIso <= rangeEndIso) {
          out.push({
            ...ev,
            start_date: occStartIso,
            end_date: occEndIso,
            _isRecurrenceInstance: occStartIso !== ev.start_date,
            _occurrenceKey: `${ev.id}__${occStartIso}`,
            _masterStartDate: ev.start_date
          });
        }
      };

      if (rule.freq === "WEEKLY" && rule.byday.length > 0) {
        const targetDows = new Set(rule.byday.map(d => RRULE_DAYS.indexOf(d)));
        // Start of anchor week (Sunday)
        const anchorWeekStart = new Date(startD.getFullYear(), startD.getMonth(), startD.getDate() - startD.getDay());
        let weekIdx = 0;
        while (countEmitted < maxCount && safety < 500) {
          safety++;
          const wStart = new Date(anchorWeekStart.getFullYear(), anchorWeekStart.getMonth(), anchorWeekStart.getDate() + weekIdx * 7 * rule.interval);
          if (formatIsoDate(wStart) > hardEnd) break;
          for (let dow = 0; dow < 7; dow++) {
            if (!targetDows.has(dow)) continue;
            const cand = new Date(wStart.getFullYear(), wStart.getMonth(), wStart.getDate() + dow);
            const candIso = formatIsoDate(cand);
            if (candIso < ev.start_date) continue;
            if (candIso > hardEnd) break;
            if (countEmitted >= maxCount) break;
            pushOccurrence(candIso);
          }
          weekIdx++;
        }
      } else {
        let stepIdx = 0;
        while (countEmitted < maxCount && safety < 500) {
          safety++;
          let cand;
          if (rule.freq === "DAILY") {
            cand = new Date(startD.getFullYear(), startD.getMonth(), startD.getDate() + stepIdx * rule.interval);
          } else if (rule.freq === "WEEKLY") {
            cand = new Date(startD.getFullYear(), startD.getMonth(), startD.getDate() + stepIdx * 7 * rule.interval);
          } else if (rule.freq === "MONTHLY") {
            cand = new Date(startD.getFullYear(), startD.getMonth() + stepIdx * rule.interval, startD.getDate());
          } else {
            cand = new Date(startD.getFullYear() + stepIdx * rule.interval, startD.getMonth(), startD.getDate());
          }
          const candIso = formatIsoDate(cand);
          if (candIso > hardEnd) break;
          pushOccurrence(candIso);
          stepIdx++;
        }
      }
    }
    return out;
  }

  // ---------- Month Spanning Bar Layout Engine (Google / Notion Style) ----------
  // Computes week rows (7 days each) and assigns spanning multi-day/all-day events into compact lanes!
  function buildMonthWeeksLayout(year, month, expandedEvents) {
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((firstDow + daysInMonth) / 7) * 7;
    const gridStartIso = addDaysIso(`${year}-${pad2(month + 1)}-01`, -firstDow);

    const weeks = [];
    for (let w = 0; w < totalCells / 7; w++) {
      const weekStartIso = addDaysIso(gridStartIso, w * 7);
      const weekEndIso = addDaysIso(weekStartIso, 6);
      const days = [];
      for (let c = 0; c < 7; c++) {
        const iso = addDaysIso(weekStartIso, c);
        const dObj = parseIsoDate(iso);
        days.push({
          iso,
          dayNum: dObj.getDate(),
          month: dObj.getMonth(),
          year: dObj.getFullYear(),
          isOtherMonth: dObj.getMonth() !== month,
          isWeekend: c === 0 || c === 6,
          dow: c
        });
      }

      // Separate spanning events (all-day OR multi-day) from single-day timed events
      const weekSpans = [];
      const timedByCol = [[], [], [], [], [], [], []];

      for (const ev of (expandedEvents || [])) {
        if (ev.end_date < weekStartIso || ev.start_date > weekEndIso) continue;
        const isSpanning = Boolean(ev.all_day || ev.end_date > ev.start_date);
        if (isSpanning) {
          const segStart = ev.start_date < weekStartIso ? weekStartIso : ev.start_date;
          const segEnd = ev.end_date > weekEndIso ? weekEndIso : ev.end_date;
          const startCol = Math.max(0, Math.min(6, diffDaysIso(weekStartIso, segStart)));
          const endCol = Math.max(startCol, Math.min(6, diffDaysIso(weekStartIso, segEnd)));
          weekSpans.push({
            ev,
            startCol,
            endCol,
            span: endCol - startCol + 1,
            continuesLeft: ev.start_date < weekStartIso,
            continuesRight: ev.end_date > weekEndIso
          });
        } else {
          const col = diffDaysIso(weekStartIso, ev.start_date);
          if (col >= 0 && col < 7) timedByCol[col].push(ev);
        }
      }

      // Sort spanning segments: earlier startCol first, then longer span first, then title
      weekSpans.sort((a, b) => a.startCol - b.startCol || b.span - a.span || String(a.ev.title || "").localeCompare(String(b.ev.title || "")));

      // Greedy interval packing into lanes
      const lanes = [];
      for (const seg of weekSpans) {
        let placed = false;
        for (let l = 0; l < lanes.length; l++) {
          const busy = lanes[l].some(x => !(seg.endCol < x.startCol || seg.startCol > x.endCol));
          if (!busy) {
            seg.lane = l;
            lanes[l].push(seg);
            placed = true;
            break;
          }
        }
        if (!placed) {
          seg.lane = lanes.length;
          lanes.push([seg]);
        }
      }

      // Sort timed events in each day chronologically
      timedByCol.forEach(arr => {
        arr.sort((a, b) => parseTimeToMinutes(a.start_time) - parseTimeToMinutes(b.start_time));
      });

      // Also track full event list per day for "+N more" popover & counts
      const allByCol = days.map((day, colIdx) => {
        const spansHere = weekSpans.filter(s => s.startCol <= colIdx && s.endCol >= colIdx).map(s => s.ev);
        return [...spansHere, ...timedByCol[colIdx]];
      });

      weeks.push({ weekStartIso, weekEndIso, days, lanes, timedByCol, allByCol });
    }
    return weeks;
  }

  // ---------- Rich Text Notes Formatter (Safe Escape + Clickable Links + Bullets) ----------

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderRichNotesHtml(rawText) {
    const clean = String(rawText || "").trim();
    if (!clean) return "";
    const linkify = (txt) => escapeHtml(txt).replace(
      /(https?:\/\/[^\s<]+)/gi,
      (url) => `<a href="${url}" target="_blank" rel="noopener noreferrer" class="cal-rich-link">${url}</a>`
    );
    const lines = clean.split(/\r?\n/);
    let html = "";
    let inList = false;
    for (const line of lines) {
      const bullet = line.match(/^\s*(?:[-*•]|\d+\.)\s+(.+)$/);
      if (bullet) {
        if (!inList) { html += `<ul class="cal-rich-ul">`; inList = true; }
        html += `<li>${linkify(bullet[1])}</li>`;
      } else {
        if (inList) { html += `</ul>`; inList = false; }
        if (line.trim()) html += `<p class="cal-rich-p">${linkify(line)}</p>`;
      }
    }
    if (inList) html += `</ul>`;
    return html;
  }

  // ---------- RFC 5545 .ics Parser & Exporter + CSV Exporter ----------

  function _icsUnescape(s) {
    return String(s || "")
      .replace(/\\n/gi, "\n")
      .replace(/\\,/g, ",")
      .replace(/\\;/g, ";")
      .replace(/\\\\/g, "\\")
      .trim();
  }

  function _icsEscape(s) {
    return String(s || "")
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\r?\n/g, "\\n");
  }

  function parseIcsEvents(icsText, { calendarName = "Imported Calendar", timezone = null } = {}) {
    if (!icsText || !icsText.includes("BEGIN:VCALENDAR")) return { calendarName, events: [] };
    const zone = timezone || getActiveTimezone();
    const unfolded = icsText.replace(/\r?\n[ \t]/g, "");
    const calNameM = unfolded.match(/^X-WR-CALNAME:(.+)$/im);
    const calLabel = calNameM ? _icsUnescape(calNameM[1]) : calendarName;
    const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
    const events = [];

    for (const block of blocks) {
      const endIdx = block.search(/END:VEVENT/i);
      const body = endIdx !== -1 ? block.slice(0, endIdx) : block;
      const getField = (name) => {
        const m = body.match(new RegExp(`^${name}(;[^:\\r\\n]*)?:(.+)$`, "im"));
        return m ? { params: (m[1] || "").toUpperCase(), value: m[2].trim() } : null;
      };

      const stField = getField("STATUS");
      if (stField && stField.value.toUpperCase() === "CANCELLED") continue;

      const dtStart = getField("DTSTART");
      if (!dtStart) continue;
      const dtEnd = getField("DTEND");
      const uid = getField("UID")?.value || "";
      const title = _icsUnescape(getField("SUMMARY")?.value || "Untitled Event");
      const desc = _icsUnescape(getField("DESCRIPTION")?.value || "");
      const loc = _icsUnescape(getField("LOCATION")?.value || "");
      const rrule = getField("RRULE")?.value || "";
      const cats = getField("CATEGORIES")?.value ? _icsUnescape(getField("CATEGORIES").value) : "";

      const parseIcsDt = (field) => {
        if (!field) return null;
        const val = field.value.replace(/[^0-9TZ]/gi, "").toUpperCase();
        const isDateOnly = field.params.includes("VALUE=DATE") || (!val.includes("T") && val.length === 8);
        if (val.length < 8) return null;
        const y = val.slice(0, 4), mo = val.slice(4, 6), d = val.slice(6, 8);
        if (isDateOnly) {
          return { date: `${y}-${mo}-${d}`, time: "", all_day: true };
        }
        const tIdx = val.indexOf("T");
        const hh = val.slice(tIdx + 1, tIdx + 3) || "09";
        const mm = val.slice(tIdx + 3, tIdx + 5) || "00";
        const ss = val.slice(tIdx + 5, tIdx + 7) || "00";
        if (val.endsWith("Z")) {
          const p = formatIsoDateTimeInTz(`${y}-${mo}-${d}T${hh}:${mm}:${ss}Z`, zone, "09:00");
          return { date: p.date, time: p.time, all_day: false };
        }
        return { date: `${y}-${mo}-${d}`, time: `${hh}:${mm}`, all_day: false };
      };

      const s = parseIcsDt(dtStart);
      if (!s) continue;
      const e = parseIcsDt(dtEnd);

      let endDate = e ? e.date : s.date;
      let endTime = s.all_day ? "" : (e ? e.time : minutesToTimeStr(parseTimeToMinutes(s.time) + 60));
      if (s.all_day && e && e.date > s.date) {
        // RFC 5545 exclusive DTEND for all-day VALUE=DATE events
        endDate = addDaysIso(e.date, -1);
      }
      if (endDate < s.date) endDate = s.date;

      // Parse ATTENDEE lines
      const collaborators = [];
      const attMatches = body.matchAll(/^ATTENDEE([^:\r\n]*):(?:mailto:)?(.+)$/gim);
      for (const am of attMatches) {
        const pStr = am[1] || "";
        const email = (am[2] || "").trim().toLowerCase();
        const cnM = pStr.match(/CN="?([^";]+)"?/i);
        const partstatM = pStr.match(/PARTSTAT=([A-Z-]+)/i);
        const rsvpMap = { ACCEPTED: "accepted", TENTATIVE: "tentative", DECLINED: "declined", "NEEDS-ACTION": "needsAction" };
        collaborators.push({
          name: cnM ? _icsUnescape(cnM[1]) : (email.split("@")[0] || "Attendee"),
          email,
          role: "Collaborator",
          rsvp: partstatM ? (rsvpMap[partstatM[1].toUpperCase()] || "needsAction") : ""
        });
      }

      events.push(normalizeEvent({
        title,
        event_type: cats || (calLabel.toLowerCase().includes("holiday") ? "Personal" : "Google Calendar Sync"),
        instrument_or_location: loc,
        all_day: s.all_day,
        start_date: s.date,
        end_date: endDate,
        start_time: s.all_day ? "" : s.time,
        end_time: endTime,
        rrule,
        description: desc,
        collaborators,
        syncedWithGoogle: true,
        googleEventId: uid || `${title}_${s.date}`,
        googleCalendarName: calLabel,
        priority: "Medium",
        status: "Planned",
        visibility: "Private",
        allowed_users: [],
        in_weekly_report: 0
      }));
    }
    return { calendarName: calLabel, events };
  }

  function exportEventsToIcsString(eventsList, { calendarName = "Research Calendar", timezone = null } = {}) {
    const zone = timezone || getActiveTimezone();
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Computational Database//Pro Research Calendar//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      `X-WR-CALNAME:${_icsEscape(calendarName)}`,
      `X-WR-TIMEZONE:${zone}`
    ];

    (eventsList || []).forEach(raw => {
      const ev = normalizeEvent(raw);
      if (!ev) return;
      lines.push("BEGIN:VEVENT");
      lines.push(`UID:${ev.googleEventId || `matsci-${ev.id}@research-cal`}`);
      if (ev.all_day) {
        const sCompact = ev.start_date.replace(/-/g, "");
        const eExclCompact = addDaysIso(ev.end_date || ev.start_date, 1).replace(/-/g, "");
        lines.push(`DTSTART;VALUE=DATE:${sCompact}`);
        lines.push(`DTEND;VALUE=DATE:${eExclCompact}`);
      } else {
        const sCompact = ev.start_date.replace(/-/g, "");
        const eCompact = (ev.end_date || ev.start_date).replace(/-/g, "");
        const st = (ev.start_time || "09:00").replace(":", "") + "00";
        const et = (ev.end_time || "10:00").replace(":", "") + "00";
        lines.push(`DTSTART;TZID=${zone}:${sCompact}T${st}`);
        lines.push(`DTEND;TZID=${zone}:${eCompact}T${et}`);
      }
      lines.push(`SUMMARY:${_icsEscape(ev.title)}`);
      if (ev.instrument_or_location) lines.push(`LOCATION:${_icsEscape(ev.instrument_or_location)}`);
      const descLines = [];
      if (ev.description) descLines.push(ev.description);
      if (ev.meeting_link) descLines.push(`Meeting Link: ${ev.meeting_link}`);
      if (ev.tags?.length) descLines.push(`Tags: ${ev.tags.map(t => "#" + t).join(" ")}`);
      if (ev.checklist?.length) {
        descLines.push("Checklist:\n" + ev.checklist.map(c => `[${c.done ? "x" : " "}] ${c.text}`).join("\n"));
      }
      if (descLines.length) lines.push(`DESCRIPTION:${_icsEscape(descLines.join("\n\n"))}`);
      if (ev.event_type) lines.push(`CATEGORIES:${_icsEscape(ev.event_type)}`);
      if (ev.rrule) lines.push(`RRULE:${ev.rrule.replace(/^RRULE:/i, "")}`);
      (ev.collaborators || []).forEach(c => {
        if (c.email) lines.push(`ATTENDEE;CN="${_icsEscape(c.name || c.email)}":mailto:${c.email}`);
      });
      if (ev.reminder_minutes > 0) {
        lines.push("BEGIN:VALARM");
        lines.push("ACTION:DISPLAY");
        lines.push(`DESCRIPTION:${_icsEscape(ev.title)}`);
        lines.push(`TRIGGER:-PT${ev.reminder_minutes}M`);
        lines.push("END:VALARM");
      }
      lines.push("END:VEVENT");
    });

    lines.push("END:VCALENDAR");
    return lines.join("\r\n");
  }

  function exportEventsToCsvString(eventsList) {
    const headers = [
      "Title", "Category", "Priority", "Status", "All Day",
      "Start Date", "Start Time", "End Date", "End Time", "Recurrence",
      "Location", "Meeting Link", "Collaborators", "Tags",
      "Checklist Progress", "Calendar Source", "Notes"
    ];
    const escCsv = (val) => {
      const s = String(val == null ? "" : val).replace(/"/g, '""');
      return `"${s}"`;
    };
    const rows = [headers.map(escCsv).join(",")];
    (eventsList || []).forEach(raw => {
      const ev = normalizeEvent(raw);
      if (!ev) return;
      const doneCnt = (ev.checklist || []).filter(c => c.done).length;
      const chkStr = ev.checklist?.length ? `${doneCnt}/${ev.checklist.length}` : "";
      const collabStr = (ev.collaborators || []).map(c => `${c.name}${c.email ? ` <${c.email}>` : ""}${c.role ? ` (${c.role})` : ""}`).join("; ");
      rows.push([
        ev.title,
        ev.event_type || "",
        ev.priority,
        ev.status,
        ev.all_day ? "Yes" : "No",
        ev.start_date,
        ev.all_day ? "" : ev.start_time,
        ev.end_date,
        ev.all_day ? "" : ev.end_time,
        ev.rrule ? describeRRule(ev.rrule) : "",
        ev.instrument_or_location || "",
        ev.meeting_link || "",
        collabStr,
        (ev.tags || []).map(t => "#" + t).join(" "),
        chkStr,
        ev.googleCalendarName || "Local",
        (ev.description || "").replace(/\r?\n/g, " ")
      ].map(escCsv).join(","));
    });
    return "\uFEFF" + rows.join("\r\n");
  }

  global.CalDateUtils = {
    MONTH_NAMES,
    SHORT_MONTH_NAMES,
    WEEKDAY_SHORT,
    WEEKDAY_FULL,
    RRULE_DAYS,
    TIMEZONE_OPTIONS,
    pad2,
    parseIsoDate,
    formatIsoDate,
    addDaysIso,
    diffDaysIso,
    datesInRange,
    getActiveTimezone,
    getTimezoneShortLabel,
    getTodayIso,
    getCurrentMinutesInTz,
    getTzOffsetString,
    buildRfc3339DateTime,
    parseGoogleEventDates,
    formatIsoDateTimeInTz,
    parseTimeToMinutes,
    minutesToTimeStr,
    snapMinutes,
    isLegacyCorruptedAllDay,
    normalizeEvent,
    formatEventTimeSummary,
    parseRRule,
    buildRRule,
    describeRRule,
    expandEventsForRange,
    buildMonthWeeksLayout,
    escapeHtml,
    renderRichNotesHtml,
    parseIcsEvents,
    exportEventsToIcsString,
    exportEventsToCsvString
  };
})(window);
