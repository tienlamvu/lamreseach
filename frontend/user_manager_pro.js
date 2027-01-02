// ============================================================================
// Pro User Accounts & Workspace Manager — Phase 1 UI & Governance Controller
// Module: user_manager_pro.js (v384)
// Upgrades:
//   - Dual Layout Switcher (Split Inspector View + Dense Sortable Table View)
//   - Clickable KPI Quick-Filters & Multi-Facet Filter Bar
//   - Floating Bulk Action Bar (Groups, Roles, Mentor, Status, Quota/Expiry, CSV/JSON, Safe Delete)
//   - Academic Lab RBAC Permissions Tab (3-Tier Inheritance + Custom Override + Reset)
//   - Custom Role Creator Modal
//   - Upgraded Multi-Group Manager (Lead/PI, Default Quota, Group Permission Template, Weekly Report Rules)
//   - Mentor Pairing, Admin Safety Guardrails & Unsynced Changes Indicator
// ============================================================================

(function (global) {
  "use strict";

  const AUM_PRO_STATE = {
    viewMode: "split", // "split" | "table"
    tableSortCol: "recent", // "name" | "role" | "mentor" | "report" | "status" | "expiry" | "storage" | "recent"
    tableSortDir: "desc",
    visibleCols: {
      auth: true,
      role: true,
      mentor: true,
      groups: true,
      report: true,
      status: true,
      expiry: true,
      storage: true,
      lastLogin: true
    },
    colPickerOpen: false,
    filters: {
      role: "ALL",
      status: "ALL",
      auth: "ALL",
      compliance: "ALL",
      storage: "ALL",
      kpiFocus: "ALL" // "ALL" | "EVENTS" | "PAPERS_CIFS" | "REPORTS_QUIZZES"
    },
    editingCustomRoleId: null,
    rolesModalTab: "matrix", // "matrix" (Public + All Roles Access Policy) | "templates" (Role Inspector & Custom Creator)
    matrixSearch: "",
    matrixGroupFilter: "ALL",
    matrixRoleFilter: "ALL",
    rolesTemplateSearch: "",
    groupDraftPermissions: {}
  };
  global.AUM_PRO_STATE = AUM_PRO_STATE;

  function _esc(s) {
    if (typeof global.escapeHtml === "function") return global.escapeHtml(s ?? "");
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _norm(e) {
    if (typeof global.normalizeEmail === "function") return global.normalizeEmail(e);
    return String(e || "").trim().toLowerCase();
  }

  function _toast(msg, kind = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, kind);
  }

  function _rbac() {
    return global.UserRbacEngine;
  }

  function _getOwnerEmail() {
    return typeof global.OWNER_GOOGLE_EMAIL === "string" ? global.OWNER_GOOGLE_EMAIL : "lamvt.skku@gmail.com";
  }

  function _getMentorOptions(excludeEmail = "") {
    const ownerEm = _norm(_getOwnerEmail());
    const ownerName = (global.STATE && global.STATE.profile && global.STATE.profile.full_name) || "Vu Tien Lam";
    const opts = [{ email: ownerEm, label: `${ownerName} (PI / Super Admin)` }];
    const allUsers = Object.values((global.STATE && global.STATE.usersRegistry) || {});
    const rbac = _rbac();
    allUsers
      .filter(u => u && _norm(u.email) !== _norm(excludeEmail))
      .sort((a, b) => {
        const ra = rbac ? rbac.resolveUserRole(a).rank : 50;
        const rb = rbac ? rbac.resolveUserRole(b).rank : 50;
        return rb - ra || String(a.name || "").localeCompare(String(b.name || ""));
      })
      .forEach(u => {
        const r = rbac ? rbac.resolveUserRole(u) : { shortLabel: u.academicRole || "Member" };
        opts.push({ email: _norm(u.email), label: `${u.name || u.email} (${r.shortLabel})` });
      });
    return opts;
  }

  function _formatMentorName(mentorEmail) {
    const norm = _norm(mentorEmail);
    if (!norm) return "—";
    if (norm === _norm(_getOwnerEmail())) {
      return (global.STATE && global.STATE.profile && global.STATE.profile.full_name) || "Vu Tien Lam (PI)";
    }
    const u = global.STATE && global.STATE.usersRegistry && global.STATE.usersRegistry[norm];
    return u ? (u.name || norm) : norm;
  }

  function _daysSinceLastActivity(u) {
    const ms = Number(u?.updatedAtMs || 0) || Date.parse(String(u?.lastLoginAt || u?.lastUpdatedAt || "").replace(" ", "T")) || 0;
    if (!ms) return 999;
    return Math.max(0, Math.floor((Date.now() - ms) / 86400000));
  }

  // ---------- 1. Dual Layout Switcher & Multi-Facet Filters ----------

  function setAumViewMode(mode) {
    AUM_PRO_STATE.viewMode = mode === "table" ? "table" : "split";
    const btnSplit = document.getElementById("aum-view-btn-split");
    const btnTable = document.getElementById("aum-view-btn-table");
    if (btnSplit) btnSplit.classList.toggle("active", AUM_PRO_STATE.viewMode === "split");
    if (btnTable) btnTable.classList.toggle("active", AUM_PRO_STATE.viewMode === "table");
    renderAdminUsersDirectoryPro();
  }

  function setAumTableSort(col) {
    if (AUM_PRO_STATE.tableSortCol === col) {
      AUM_PRO_STATE.tableSortDir = AUM_PRO_STATE.tableSortDir === "asc" ? "desc" : "asc";
    } else {
      AUM_PRO_STATE.tableSortCol = col;
      AUM_PRO_STATE.tableSortDir = (col === "name" || col === "mentor") ? "asc" : "desc";
    }
    renderAdminUsersDirectoryPro();
  }

  function toggleAumColumnPicker() {
    AUM_PRO_STATE.colPickerOpen = !AUM_PRO_STATE.colPickerOpen;
    renderAdminUsersDirectoryPro();
  }

  function toggleAumTableColumn(colKey, checked) {
    AUM_PRO_STATE.visibleCols[colKey] = Boolean(checked);
    renderAdminUsersDirectoryPro();
  }

  function setAumFilter(key, value) {
    AUM_PRO_STATE.filters[key] = value || "ALL";
    // Keep legacy #admin-user-status-filter in sync for backward compatibility
    if (key === "status") {
      const legacySel = document.getElementById("admin-user-status-filter");
      if (legacySel && [...legacySel.options].some(o => o.value === value)) legacySel.value = value;
    }
    renderAdminUsersDirectoryPro();
  }

  function resetAllAumFilters() {
    AUM_PRO_STATE.filters = { role: "ALL", status: "ALL", auth: "ALL", compliance: "ALL", storage: "ALL", kpiFocus: "ALL" };
    const search = document.getElementById("admin-user-search-input");
    if (search) search.value = "";
    const grpSel = document.getElementById("admin-user-group-filter");
    if (grpSel) grpSel.value = "ALL";
    renderAdminUsersDirectoryPro();
  }

  function filterAdminUsersByKpiFocus(kpiKey) {
    AUM_PRO_STATE.filters.kpiFocus = (AUM_PRO_STATE.filters.kpiFocus === kpiKey) ? "ALL" : kpiKey;
    renderAdminUsersDirectoryPro();
  }

  // ---------- 2. Upgraded Dual-View Directory Renderer ----------

  function renderAdminUsersDirectoryPro() {
    if (typeof global.ensureUserGroupsInitialized === "function") global.ensureUserGroupsInitialized();
    const rbac = _rbac();
    if (!rbac) return;

    const kpiBar = document.getElementById("admin-users-kpi-bar");
    const groupsBar = document.getElementById("admin-users-groups-bar");
    const bulkBar = document.getElementById("admin-users-bulk-bar");
    const groupFilterSel = document.getElementById("admin-user-group-filter");
    const sortSel = document.getElementById("admin-user-sort-select");
    const listPanel = document.getElementById("admin-users-list-panel");
    const splitEl = document.getElementById("aum-split-container") || document.querySelector("#admin-users-modal .aum-split");
    const tableWrap = document.getElementById("aum-table-view-container");
    const headerPill = document.getElementById("aum-header-summary-pill");
    const countLabel = document.getElementById("aum-filtered-count-label");
    const advFilterBar = document.getElementById("aum-pro-filter-bar");
    const query = (document.getElementById("admin-user-search-input")?.value || "").toLowerCase().trim();

    if (!(STATE.adminSelectedUserEmails instanceof Set)) STATE.adminSelectedUserEmails = new Set();

    const allUsers = Object.values(STATE.usersRegistry || {});
    const allGroups = Object.values(STATE.userGroups || {});
    const rolesList = rbac.getRolesList();

    // Enrich every user cleanly with stats, RBAC role, lifecycle status, storage profile & weekly compliance
    const enriched = allUsers.map(u => {
      const stats = typeof global._getAdminUserDetailedStats === "function" ? global._getAdminUserDetailedStats(u) : { norm: _norm(u.email), schedList: [], activePapers: [], structsList: [], reportCount: 0, quizAttempts: [], logs: [], totalContent: 0, storageLabel: "0.1 KB" };
      const groups = typeof global.getGroupsForUserEmail === "function" ? global.getGroupsForUserEmail(stats.norm) : [];
      const evalPerm = rbac.evaluateUserPermissions(u, groups);
      const lifeStatus = rbac.getEffectiveAccountStatus(u);
      const storage = rbac.computeStorageProfile(u, groups);
      const compliance = rbac.computeUserQuickCompliance(u, groups);
      const inactiveDays = _daysSinceLastActivity(u);
      return { u, stats, groups, role: evalPerm.role, evalPerm, lifeStatus, storage, compliance, inactiveDays };
    });

    // Drop stale checkbox selections
    const validEmails = new Set(enriched.map(x => x.stats.norm));
    Array.from(STATE.adminSelectedUserEmails).forEach(em => {
      if (!validEmails.has(em)) STATE.adminSelectedUserEmails.delete(em);
    });

    // Global KPIs
    let activeCnt = 0, suspendedCnt = 0, googleLinked = 0, overdueCnt = 0;
    let totalEvents = 0, totalActivePapers = 0, totalStructs = 0, totalReports = 0, totalQuizzes = 0;
    enriched.forEach(x => {
      if (x.lifeStatus.code === "Active" || x.lifeStatus.code === "On Leave") activeCnt++;
      if (x.lifeStatus.code === "Suspended" || x.lifeStatus.code === "Expired" || x.lifeStatus.code === "Archived") suspendedCnt++;
      if (x.u.googleLinked) googleLinked++;
      if (x.compliance.status === "Overdue") overdueCnt++;
      totalEvents += x.stats.schedList.length;
      totalActivePapers += x.stats.activePapers.length;
      totalStructs += x.stats.structsList.length;
      totalReports += x.stats.reportCount;
      totalQuizzes += x.stats.quizAttempts.length;
    });

    if (headerPill) {
      const pendReqsCount = (global.AccessControl && typeof global.AccessControl.loadRoleUpgradeRequests === "function")
        ? global.AccessControl.loadRoleUpgradeRequests().filter(r => r.status === "Pending").length
        : 0;
      headerPill.textContent = `${allUsers.length} account${allUsers.length === 1 ? "" : "s"} · ${activeCnt} active · ${allGroups.length} group${allGroups.length === 1 ? "" : "s"}${pendReqsCount > 0 ? ` · 🔔 ${pendReqsCount} upgrade req` : ""}`;
    }

    // Pending Role Upgrade Requests Inbox Banner
    const upgBar = document.getElementById("aum-upgrade-requests-bar");
    if (upgBar) {
      const pendingReqs = (global.AccessControl && typeof global.AccessControl.loadRoleUpgradeRequests === "function")
        ? global.AccessControl.loadRoleUpgradeRequests().filter(r => r.status === "Pending")
        : [];
      if (pendingReqs.length === 0) {
        upgBar.style.display = "none";
        upgBar.innerHTML = "";
      } else {
        upgBar.style.display = "flex";
        upgBar.innerHTML = `
          <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap; width:100%; justify-content:space-between;">
            <strong style="font-size:12.2px; color:#92400e;">🔔 ${pendingReqs.length} Pending Role Upgrade Request${pendingReqs.length === 1 ? "" : "s"}</strong>
            <span style="font-size:11.2px; color:#78350f;">Approve to upgrade Guest/member role immediately and sync to data.json</span>
          </div>
          <div class="aum-upgrade-req-list">
            ${pendingReqs.map(req => `
              <div class="aum-upgrade-req-row">
                <div style="min-width:0; flex:1;">
                  <strong style="font-size:12.2px; color:var(--text-main);">${_esc(req.name)}</strong>
                  <code style="font-size:11px; margin-left:4px;">${_esc(req.email)}</code>
                  <span class="badge badge-slate" style="font-size:10px; margin-left:5px;">${_esc(req.currentRoleLabel || "Guest")}</span>
                  <span style="font-size:11px; color:var(--text-muted); margin:0 3px;">→</span>
                  <span class="badge badge-amber" style="font-size:10.5px;">${_esc(req.requestedRoleLabel)}</span>
                  ${req.note ? `<div style="font-size:11.2px; color:var(--text-secondary); margin-top:2px;">“${_esc(req.note)}”</div>` : ""}
                </div>
                <div style="display:flex; gap:5px; flex-shrink:0;">
                  <button type="button" class="btn btn-primary btn-xs" onclick="AccessControl.resolveRoleUpgradeRequest('${_esc(req.id)}', 'Approved')">✅ Approve</button>
                  <button type="button" class="btn btn-outline btn-xs" onclick="AccessControl.resolveRoleUpgradeRequest('${_esc(req.id)}', 'Dismissed')">✕ Dismiss</button>
                </div>
              </div>
            `).join("")}
          </div>
        `;
      }
    }
    rbac.updateUnsyncedUiBadge();

    // Sync hidden group filter select
    if (groupFilterSel) {
      const prevVal = groupFilterSel.value || "ALL";
      let optsHtml = `<option value="ALL">All User Groups (${allUsers.length})</option>`;
      allGroups.forEach(g => {
        const mCount = enriched.filter(x => x.groups.some(ug => ug.id === g.id)).length;
        optsHtml += `<option value="${_esc(g.id)}">${_esc(g.name)} (${mCount})</option>`;
      });
      optsHtml += `<option value="UNGROUPED">Ungrouped</option>`;
      groupFilterSel.innerHTML = optsHtml;
      if ([...groupFilterSel.options].some(o => o.value === prevVal)) groupFilterSel.value = prevVal;
    }

    const activeGroupFilter = groupFilterSel ? groupFilterSel.value : "ALL";
    const f = AUM_PRO_STATE.filters;

    // 1) All 5 Clickable KPI Summary Cards
    if (kpiBar) {
      kpiBar.innerHTML = `
        <div class="aum-kpi-chip clickable ${f.kpiFocus === "ALL" && f.status === "ALL" ? "is-active-kpi" : ""}" style="border-top-color:#b45309;" onclick="resetAllAumFilters()" title="Click to show all accounts">
          <div style="min-width:0;">
            <div class="aum-kpi-label">Accounts</div>
            <div class="aum-kpi-val">${allUsers.length}</div>
            <div class="aum-kpi-sub">${activeCnt} active · ${googleLinked} Google${suspendedCnt ? ` · ${suspendedCnt} restricted` : ""}</div>
          </div>
        </div>
        <div class="aum-kpi-chip clickable" style="border-top-color:#78350f;" onclick="openAdminGroupsModal()" title="Open Multi-Group Manager &amp; Weekly Schedules">
          <div style="min-width:0;">
            <div class="aum-kpi-label">User Groups</div>
            <div class="aum-kpi-val">${allGroups.length}</div>
            <div class="aum-kpi-sub">Roles, quotas &amp; rules →</div>
          </div>
        </div>
        <div class="aum-kpi-chip clickable ${f.kpiFocus === "EVENTS" ? "is-active-kpi" : ""}" style="border-top-color:#0f766e;" onclick="filterAdminUsersByKpiFocus('EVENTS')" title="Filter users with Calendar Events">
          <div style="min-width:0;">
            <div class="aum-kpi-label">Calendar Events</div>
            <div class="aum-kpi-val">${totalEvents}</div>
            <div class="aum-kpi-sub">Click to filter active schedules</div>
          </div>
        </div>
        <div class="aum-kpi-chip clickable ${f.kpiFocus === "PAPERS_CIFS" ? "is-active-kpi" : ""}" style="border-top-color:#2563eb;" onclick="filterAdminUsersByKpiFocus('PAPERS_CIFS')" title="Filter users with Papers or CIF Structures">
          <div style="min-width:0;">
            <div class="aum-kpi-label">Papers / CIFs</div>
            <div class="aum-kpi-val">${totalActivePapers} / ${totalStructs}</div>
            <div class="aum-kpi-sub">Click to filter refs &amp; CIFs</div>
          </div>
        </div>
        <div class="aum-kpi-chip clickable ${f.kpiFocus === "REPORTS_QUIZZES" ? "is-active-kpi" : ""}" style="border-top-color:#7c3aed;" onclick="filterAdminUsersByKpiFocus('REPORTS_QUIZZES')" title="Filter users with Weekly Reports or DFT Quizzes">
          <div style="min-width:0;">
            <div class="aum-kpi-label">Reports / Quizzes</div>
            <div class="aum-kpi-val">${totalReports} / ${totalQuizzes}</div>
            <div class="aum-kpi-sub">${overdueCnt ? `${overdueCnt} report overdue · ` : ""}Click to filter</div>
          </div>
        </div>
      `;
    }

    // 2) Group Pills Strip + Dual Layout Switcher + Custom Roles shortcut
    if (groupsBar) {
      const ungroupedCnt = enriched.filter(x => x.groups.length === 0).length;
      groupsBar.innerHTML = `
        <div class="aum-group-pills">
          <span style="font-size:11.5px; font-weight:700; color:var(--text-secondary); margin-right:2px;">🏷️ Group:</span>
          <button type="button" class="aum-group-pill ${activeGroupFilter === "ALL" ? "active" : ""}" onclick="filterAdminUsersByGroupPill('ALL')">All (${allUsers.length})</button>
          ${allGroups.map(g => {
            const mCount = enriched.filter(x => x.groups.some(ug => ug.id === g.id)).length;
            return `<button type="button" class="aum-group-pill ${activeGroupFilter === g.id ? "active" : ""}" onclick="filterAdminUsersByGroupPill('${_esc(g.id)}')">${_esc(g.name)} (${mCount})</button>`;
          }).join("")}
          <button type="button" class="aum-group-pill ${activeGroupFilter === "UNGROUPED" ? "active" : ""}" onclick="filterAdminUsersByGroupPill('UNGROUPED')">Ungrouped (${ungroupedCnt})</button>
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <div class="aum-view-toggle" role="tablist" aria-label="Directory Layout Mode">
            <button type="button" id="aum-view-btn-split" class="aum-view-btn ${AUM_PRO_STATE.viewMode === "split" ? "active" : ""}" onclick="setAumViewMode('split')">◫ Split Inspector</button>
            <button type="button" id="aum-view-btn-table" class="aum-view-btn ${AUM_PRO_STATE.viewMode === "table" ? "active" : ""}" onclick="setAumViewMode('table')">☰ Directory Table</button>
          </div>
          <button type="button" class="btn btn-outline btn-sm" style="padding:3px 9px; font-size:11.2px;" onclick="openAumCustomRolesModal()">🛡️ Roles</button>
          <button type="button" class="btn btn-outline btn-sm" style="padding:3px 9px; font-size:11.2px;" onclick="openAdminGroupsModal()">⚙️ Groups</button>
        </div>
      `;
    }

    // 3) Unified Compact Multi-Facet Filter Bar (works identically in BOTH Split & Table modes!)
    const hasAnyFilter = f.role !== "ALL" || f.status !== "ALL" || f.auth !== "ALL" || f.compliance !== "ALL" || f.storage !== "ALL" || f.kpiFocus !== "ALL" || activeGroupFilter !== "ALL" || Boolean(query);
    if (advFilterBar) {
      advFilterBar.innerHTML = `
        <select class="aum-select aum-facet-sel" onchange="setAumFilter('role', this.value)" title="Filter by Academic Role">
          <option value="ALL" ${f.role === "ALL" ? "selected" : ""}>Role: All</option>
          ${rolesList.map(r => `<option value="${_esc(r.id)}" ${f.role === r.id ? "selected" : ""}>${_esc(r.label)}</option>`).join("")}
        </select>
        <select class="aum-select aum-facet-sel" onchange="setAumFilter('status', this.value)" title="Filter by Account Lifecycle Status">
          <option value="ALL" ${f.status === "ALL" ? "selected" : ""}>Status: All</option>
          <option value="Active" ${f.status === "Active" ? "selected" : ""}>🟢 Active</option>
          <option value="Pending Approval" ${f.status === "Pending Approval" ? "selected" : ""}>🟡 Pending Approval</option>
          <option value="On Leave" ${f.status === "On Leave" ? "selected" : ""}>🔵 On Leave / Excused</option>
          <option value="Suspended" ${f.status === "Suspended" ? "selected" : ""}>🔴 Suspended</option>
          <option value="Expired" ${f.status === "Expired" ? "selected" : ""}>⌛ Expired</option>
          <option value="Archived" ${f.status === "Archived" ? "selected" : ""}>📦 Archived</option>
        </select>
        <select class="aum-select aum-facet-sel" onchange="setAumFilter('auth', this.value)" title="Filter by Authentication Method">
          <option value="ALL" ${f.auth === "ALL" ? "selected" : ""}>Auth: All</option>
          <option value="GOOGLE" ${f.auth === "GOOGLE" ? "selected" : ""}>🌐 Google OAuth</option>
          <option value="EMAIL" ${f.auth === "EMAIL" ? "selected" : ""}>📧 Email / Password</option>
        </select>
        <select class="aum-select aum-facet-sel" onchange="setAumFilter('compliance', this.value)" title="Filter by Weekly Report Compliance">
          <option value="ALL" ${f.compliance === "ALL" ? "selected" : ""}>Weekly Report: All</option>
          <option value="Submitted" ${f.compliance === "Submitted" ? "selected" : ""}>✓ Submitted</option>
          <option value="Missing" ${f.compliance === "Missing" ? "selected" : ""}>⏳ Missing This Week</option>
          <option value="Overdue" ${f.compliance === "Overdue" ? "selected" : ""}>⚠ Overdue</option>
        </select>
        <select class="aum-select aum-facet-sel" onchange="setAumFilter('storage', this.value)" title="Filter by Storage or Activity">
          <option value="ALL" ${f.storage === "ALL" ? "selected" : ""}>Storage / Activity: All</option>
          <option value="HAS_DATA" ${f.storage === "HAS_DATA" ? "selected" : ""}>📦 Has Content</option>
          <option value="HIGH_STORAGE" ${f.storage === "HIGH_STORAGE" ? "selected" : ""}>💾 Quota &gt; 50%</option>
          <option value="INACTIVE_30" ${f.storage === "INACTIVE_30" ? "selected" : ""}>💤 Inactive &gt; 30d</option>
        </select>
        ${AUM_PRO_STATE.viewMode === "table" ? `
          <div class="aum-table-search-inline">
            <input type="text" class="aum-search-input" style="padding:4px 10px; height:28px; width:180px;"
              value="${_esc(document.getElementById("admin-user-search-input")?.value || "")}"
              placeholder="🔍 Search table..."
              oninput="const s=document.getElementById('admin-user-search-input'); if(s) s.value=this.value; renderAdminUsersDirectory();" />
          </div>
          <div style="position:relative;">
            <button type="button" class="btn btn-outline btn-sm" style="padding:3px 9px; font-size:11.2px;" onclick="toggleAumColumnPicker()">⚙️ Columns</button>
            ${AUM_PRO_STATE.colPickerOpen ? `
              <div class="aum-col-picker-pop">
                <div style="font-size:11px; font-weight:800; color:var(--text-main); margin-bottom:5px;">Visible Table Columns</div>
                ${[
                  ["auth", "Auth Type"],
                  ["role", "Academic Role"],
                  ["mentor", "Mentor / Advisor"],
                  ["groups", "Groups"],
                  ["report", "Weekly Report"],
                  ["status", "Account Status"],
                  ["expiry", "Expiry Date"],
                  ["storage", "Storage Quota"],
                  ["lastLogin", "Last Sign-In"]
                ].map(([k, lbl]) => `
                  <label class="aum-col-chk"><input type="checkbox" ${AUM_PRO_STATE.visibleCols[k] ? "checked" : ""} onchange="toggleAumTableColumn('${k}', this.checked)" /> ${lbl}</label>
                `).join("")}
              </div>
            ` : ""}
          </div>
        ` : ""}
        ${hasAnyFilter ? `<button type="button" class="btn btn-outline btn-sm" style="padding:3px 9px; font-size:11.2px; color:#b91c1c;" onclick="resetAllAumFilters()">✕ Reset Filters</button>` : ""}
      `;
    }

    // 4) Apply Filters
    const filtered = enriched.filter(x => {
      const { u, stats, groups, role, lifeStatus, storage, compliance, inactiveDays } = x;
      if (activeGroupFilter === "UNGROUPED" && groups.length > 0) return false;
      if (activeGroupFilter && activeGroupFilter !== "ALL" && activeGroupFilter !== "UNGROUPED") {
        if (!groups.some(g => g.id === activeGroupFilter)) return false;
      }
      if (f.role !== "ALL" && role.id !== f.role) return false;
      if (f.status !== "ALL" && lifeStatus.code !== f.status) return false;
      if (f.auth === "GOOGLE" && !u.googleLinked) return false;
      if (f.auth === "EMAIL" && u.googleLinked) return false;
      if (f.compliance === "Submitted" && compliance.status !== "Submitted") return false;
      if (f.compliance === "Overdue" && compliance.status !== "Overdue") return false;
      if (f.compliance === "Missing" && !["Missing", "Due Soon", "Overdue"].includes(compliance.status)) return false;
      if (f.storage === "HAS_DATA" && stats.totalContent === 0) return false;
      if (f.storage === "HIGH_STORAGE" && storage.pct < 50) return false;
      if (f.storage === "INACTIVE_30" && inactiveDays < 30) return false;
      if (f.kpiFocus === "EVENTS" && stats.schedList.length === 0) return false;
      if (f.kpiFocus === "PAPERS_CIFS" && (stats.activePapers.length + stats.structsList.length) === 0) return false;
      if (f.kpiFocus === "REPORTS_QUIZZES" && (stats.reportCount + stats.quizAttempts.length) === 0) return false;

      if (!query) return true;
      const gNames = groups.map(g => g.name).join(" ");
      const mentorNm = _formatMentorName(u.mentorEmail);
      const hay = `${u.name || ""} ${u.email || ""} ${u.googleEmail || ""} ${u.affiliation || ""} ${u.academicRole || ""} ${role.label} ${mentorNm} ${gNames} ${lifeStatus.label}`.toLowerCase();
      return hay.includes(query);
    });

    // 5) Sort (uses tableSortCol in Table Mode, or sidebar sort dropdown in Split Mode)
    const sortBy = AUM_PRO_STATE.viewMode === "table" ? AUM_PRO_STATE.tableSortCol : (sortSel ? sortSel.value : "recent");
    const dir = AUM_PRO_STATE.viewMode === "table" ? (AUM_PRO_STATE.tableSortDir === "asc" ? 1 : -1) : 1;

    filtered.sort((a, b) => {
      if (AUM_PRO_STATE.viewMode === "table") {
        let cmp = 0;
        if (sortBy === "name") cmp = String(a.u.name || a.stats.norm).localeCompare(String(b.u.name || b.stats.norm));
        else if (sortBy === "role") cmp = (a.role.rank - b.role.rank) || a.role.label.localeCompare(b.role.label);
        else if (sortBy === "mentor") cmp = _formatMentorName(a.u.mentorEmail).localeCompare(_formatMentorName(b.u.mentorEmail));
        else if (sortBy === "report") cmp = (a.compliance.rowsThisWeek - b.compliance.rowsThisWeek) || a.compliance.status.localeCompare(b.compliance.status);
        else if (sortBy === "status") cmp = a.lifeStatus.code.localeCompare(b.lifeStatus.code);
        else if (sortBy === "expiry") cmp = String(a.u.expiresAt || "9999-99-99").localeCompare(String(b.u.expiresAt || "9999-99-99"));
        else if (sortBy === "storage") cmp = a.storage.totalBytes - b.storage.totalBytes;
        else cmp = (Number(a.u.updatedAtMs || 0) - Number(b.u.updatedAtMs || 0));
        return cmp * dir;
      }
      if (sortBy === "content") return b.stats.totalContent - a.stats.totalContent || String(a.u.name || "").localeCompare(String(b.u.name || ""));
      if (sortBy === "name") return String(a.u.name || a.stats.norm).localeCompare(String(b.u.name || b.stats.norm));
      if (sortBy === "role") return b.role.rank - a.role.rank || String(a.u.name || "").localeCompare(String(b.u.name || ""));
      if (sortBy === "storage") return b.storage.totalBytes - a.storage.totalBytes;
      if (sortBy === "newest") return String(b.u.registeredAt || "").localeCompare(String(a.u.registeredAt || ""));
      return Number(b.u.updatedAtMs || 0) - Number(a.u.updatedAtMs || 0) ||
        String(b.u.lastUpdatedAt || b.u.lastLoginAt || "").localeCompare(String(a.u.lastUpdatedAt || a.u.lastLoginAt || ""));
    });

    STATE._lastFilteredAdminUserEmails = filtered.map(x => x.stats.norm);
    if (countLabel) countLabel.textContent = `${filtered.length} of ${allUsers.length} shown`;

    const selAllChk = document.getElementById("aum-select-all-chk");
    if (selAllChk) {
      selAllChk.checked = filtered.length > 0 && filtered.every(x => STATE.adminSelectedUserEmails.has(x.stats.norm));
    }

    // 6) Upgraded Floating Bulk Action Bar
    if (bulkBar) {
      const selCount = STATE.adminSelectedUserEmails.size;
      if (selCount > 0) {
        bulkBar.style.display = "flex";
        const mentorOpts = _getMentorOptions();
        bulkBar.innerHTML = `
          <div style="display:flex; align-items:center; gap:8px; font-weight:800; white-space:nowrap;">
            <span>☑️ ${selCount} selected</span>
            <button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px; font-size:11px;" onclick="clearAdminUserSelection()">Clear</button>
          </div>
          <div class="aum-bulk-controls">
            ${allGroups.length ? `
              <div class="aum-bulk-cluster">
                <select id="aum-bulk-group-select" class="aum-select" style="width:auto; min-width:115px;">
                  ${allGroups.map(g => `<option value="${_esc(g.id)}">🏷️ ${_esc(g.name)}</option>`).join("")}
                </select>
                <button type="button" class="btn btn-primary btn-sm" style="padding:3px 8px; font-size:11px;" onclick="adminBulkAssignGroup()">+ Group</button>
                <button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px; font-size:11px;" onclick="adminBulkRemoveGroup()">− Group</button>
              </div>
            ` : ""}
            <div class="aum-bulk-cluster">
              <select id="aum-bulk-role-select" class="aum-select" style="width:auto; min-width:120px;">
                ${rolesList.map(r => `<option value="${_esc(r.id)}">${_esc(r.shortLabel)}</option>`).join("")}
              </select>
              <button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px; font-size:11px;" onclick="adminBulkChangeRole()">Set Role</button>
            </div>
            <div class="aum-bulk-cluster">
              <select id="aum-bulk-mentor-select" class="aum-select" style="width:auto; min-width:125px;">
                <option value="">No Mentor</option>
                ${mentorOpts.map(m => `<option value="${_esc(m.email)}">${_esc(m.label)}</option>`).join("")}
              </select>
              <button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px; font-size:11px;" onclick="adminBulkAssignMentor()">Set Mentor</button>
            </div>
            <div class="aum-bulk-cluster">
              <select id="aum-bulk-status-select" class="aum-select" style="width:auto; min-width:105px;">
                <option value="Active">🟢 Active</option>
                <option value="On Leave">🔵 On Leave</option>
                <option value="Pending Approval">🟡 Pending</option>
                <option value="Suspended">🔴 Suspend</option>
                <option value="Archived">📦 Archive</option>
              </select>
              <button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px; font-size:11px;" onclick="adminBulkApplyLifecycleStatus()">Apply Status</button>
            </div>
            <div class="aum-bulk-cluster">
              <button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px; font-size:11px;" onclick="adminBulkPromptQuotaOrExpiry('quota')">💾 Quota</button>
              <button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px; font-size:11px;" onclick="adminBulkPromptQuotaOrExpiry('expiry')">⏳ Expiry</button>
              <button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px; font-size:11px;" onclick="adminBulkExportSelected('csv')">📥 CSV</button>
              <button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px; font-size:11px;" onclick="adminBulkExportSelected('json')">📦 JSON</button>
              <button type="button" class="btn btn-danger btn-sm" style="padding:3px 8px; font-size:11px;" onclick="adminBulkSafeDelete()">🗑️ Delete</button>
            </div>
          </div>
        `;
      } else {
        bulkBar.style.display = "none";
        bulkBar.innerHTML = "";
      }
    }

    // Auto-select first filtered user if current selection is missing
    if (filtered.length > 0 && (!STATE.selectedInspectorUserEmail || !STATE.usersRegistry[STATE.selectedInspectorUserEmail])) {
      STATE.selectedInspectorUserEmail = filtered[0].stats.norm;
    }

    // 7) Render EITHER Full Directory Table View OR Split Inspector View
    if (AUM_PRO_STATE.viewMode === "table") {
      if (splitEl) splitEl.style.display = "none";
      if (tableWrap) {
        tableWrap.style.display = "block";
        _renderFullDirectoryTable(tableWrap, filtered);
      }
      return;
    }

    if (tableWrap) tableWrap.style.display = "none";
    if (splitEl) splitEl.style.display = "grid";

    if (listPanel) {
      if (filtered.length === 0) {
        if (typeof global.hideUnifiedPaginationBar === "function") global.hideUnifiedPaginationBar("inspectorUsers");
        listPanel.innerHTML = `<div style="padding:28px 14px; text-align:center; color:var(--text-muted); font-size:12.5px;">No user accounts match the current search or filters.</div>`;
      } else {
        const paged = typeof global.paginateListSlice === "function" ? global.paginateListSlice("inspectorUsers", filtered) : filtered;
        listPanel.innerHTML = paged.map(({ u, stats, role, lifeStatus, storage, compliance }) => {
          const isActive = STATE.selectedInspectorUserEmail === stats.norm;
          const isRestricted = !lifeStatus.canLogin;
          const isChecked = STATE.adminSelectedUserEmails.has(stats.norm);
          const safeEm = _esc(stats.norm).replace(/'/g, "\\'");
          return `
            <div class="aum-user-item ${isActive ? "active" : ""} ${isRestricted ? "is-suspended" : ""}" onclick="selectAdminInspectorUser('${safeEm}')">
              <div class="aum-user-top">
                <input type="checkbox" ${isChecked ? "checked" : ""} style="margin-top:9px; flex-shrink:0;"
                  onclick="event.stopPropagation()" onchange="toggleAdminSelectUser('${safeEm}', this.checked)"
                  aria-label="Select ${_esc(u.name)}" />
                ${typeof global._renderAumAvatarHtml === "function" ? global._renderAumAvatarHtml(u, false) : ""}
                <div class="aum-user-info">
                  <div class="aum-user-name-row">
                    <span class="aum-user-name" title="${_esc(u.name)}">${_esc(u.name)}</span>
                    <div style="display:inline-flex; align-items:center; gap:4px; flex-shrink:0;">
                      <span class="aum-status-dot ${lifeStatus.dotClass}" title="${_esc(lifeStatus.label)}"></span>
                      <span class="badge badge-${_esc(role.color)}" style="font-size:9.3px; padding:1px 6px;">${_esc(role.shortLabel)}</span>
                    </div>
                  </div>
                  <div class="aum-user-email" title="${_esc(u.email)}">${_esc(u.email)}</div>
                  <div class="aum-user-affil">${_esc(u.affiliation || "Researcher")}${u.mentorEmail ? ` · Mentor: ${_esc(_formatMentorName(u.mentorEmail))}` : ""}</div>
                </div>
              </div>
              <div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:6px;">
                ${typeof global.renderUserGroupBadgesHtml === "function" ? global.renderUserGroupBadgesHtml(stats.norm, true) : ""}
                <span class="badge ${compliance.badgeClass}" style="font-size:9.3px; padding:1px 6px;" title="Weekly Report Status (${compliance.rowsThisWeek} this week)">${_esc(compliance.label)}</span>
                ${lifeStatus.code !== "Active" ? `<span class="badge ${lifeStatus.badgeClass}" style="font-size:9.3px; padding:1px 6px;">${_esc(lifeStatus.label)}</span>` : ""}
              </div>
              <div class="aum-user-counts">
                <div class="aum-count-strip" title="Events · Active Papers · CIFs · Report Rows · DFT Quizzes">
                  <span>📅 ${stats.schedList.length}</span>
                  <span>📚 ${stats.activePapers.length}</span>
                  <span>💎 ${stats.structsList.length}</span>
                  <span>📽️ ${stats.reportCount}</span>
                  ${stats.quizAttempts.length ? `<span>🎓 ${stats.quizAttempts.length}</span>` : ""}
                </div>
                <span style="font-size:10px; color:${storage.pct >= 80 ? "#b91c1c" : "var(--text-muted)"}; font-weight:${storage.pct >= 80 ? "700" : "500"};">${storage.label} (${storage.pct}%)</span>
              </div>
            </div>
          `;
        }).join("");
      }
    }

    renderAdminInspectorContentPro();
  }

  function _renderFullDirectoryTable(host, filtered) {
    const vc = AUM_PRO_STATE.visibleCols;
    const allChecked = filtered.length > 0 && filtered.every(x => STATE.adminSelectedUserEmails.has(x.stats.norm));
    const sortArrow = (col) => AUM_PRO_STATE.tableSortCol === col ? (AUM_PRO_STATE.tableSortDir === "asc" ? " ▲" : " ▼") : "";

    if (!filtered.length) {
      host.innerHTML = `<div class="aum-empty-state">No user accounts match the current filters.</div>`;
      return;
    }

    host.innerHTML = `
      <div class="aum-table-scroll">
        <table class="aum-dir-table">
          <thead>
            <tr>
              <th style="width:32px; text-align:center;">
                <input type="checkbox" ${allChecked ? "checked" : ""} onchange="toggleAdminSelectAllUsers(this.checked)" aria-label="Select all visible rows" />
              </th>
              <th class="aum-th-sort" onclick="setAumTableSort('name')">Member / Email${sortArrow("name")}</th>
              ${vc.auth ? `<th>Auth</th>` : ""}
              ${vc.role ? `<th class="aum-th-sort" onclick="setAumTableSort('role')">Academic Role${sortArrow("role")}</th>` : ""}
              ${vc.mentor ? `<th class="aum-th-sort" onclick="setAumTableSort('mentor')">Mentor / Advisor${sortArrow("mentor")}</th>` : ""}
              ${vc.groups ? `<th>Groups</th>` : ""}
              ${vc.report ? `<th class="aum-th-sort" onclick="setAumTableSort('report')">Weekly Report${sortArrow("report")}</th>` : ""}
              ${vc.status ? `<th class="aum-th-sort" onclick="setAumTableSort('status')">Status${sortArrow("status")}</th>` : ""}
              ${vc.expiry ? `<th class="aum-th-sort" onclick="setAumTableSort('expiry')">Expiry${sortArrow("expiry")}</th>` : ""}
              ${vc.storage ? `<th class="aum-th-sort" onclick="setAumTableSort('storage')">Storage Quota${sortArrow("storage")}</th>` : ""}
              ${vc.lastLogin ? `<th class="aum-th-sort" onclick="setAumTableSort('recent')">Last Sign-In (GMT+9)${sortArrow("recent")}</th>` : ""}
              <th style="text-align:right;">Quick Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map(({ u, stats, role, evalPerm, lifeStatus, storage, compliance }) => {
              const safeEm = _esc(stats.norm).replace(/'/g, "\\'");
              const isChecked = STATE.adminSelectedUserEmails.has(stats.norm);
              const qBarColor = storage.pct >= 85 ? "#dc2626" : (storage.pct >= 60 ? "#d97706" : "#15803d");
              return `
                <tr class="${!lifeStatus.canLogin ? "is-restricted-row" : ""}">
                  <td style="text-align:center;">
                    <input type="checkbox" ${isChecked ? "checked" : ""} onchange="toggleAdminSelectUser('${safeEm}', this.checked)" />
                  </td>
                  <td>
                    <div style="display:flex; align-items:center; gap:8px; cursor:pointer;" onclick="inspectUserFromDirectoryTable('${safeEm}')">
                      ${typeof global._renderAumAvatarHtml === "function" ? global._renderAumAvatarHtml(u, false) : ""}
                      <div style="min-width:0;">
                        <div style="font-weight:700; color:var(--text-main); font-size:12.5px;">${_esc(u.name || stats.norm)}</div>
                        <div style="font-family:var(--font-mono); font-size:11px; color:var(--link-color);">${_esc(u.email)}</div>
                      </div>
                    </div>
                  </td>
                  ${vc.auth ? `<td><span class="badge ${u.googleLinked ? "badge-amber" : "badge-slate"}" style="font-size:10px;">${u.googleLinked ? "Google" : "Email"}</span></td>` : ""}
                  ${vc.role ? `
                    <td>
                      <span class="badge badge-${_esc(role.color)}" style="font-size:10.5px;">${_esc(role.shortLabel)}</span>
                      ${evalPerm.overrideCount > 0 ? `<div style="font-size:9.8px; color:var(--primary-hover); margin-top:2px;">+${evalPerm.overrideCount} override${evalPerm.overrideCount === 1 ? "" : "s"}</div>` : ""}
                    </td>
                  ` : ""}
                  ${vc.mentor ? `<td style="font-size:11.8px; color:var(--text-secondary);">${_esc(_formatMentorName(u.mentorEmail))}</td>` : ""}
                  ${vc.groups ? `<td>${typeof global.renderUserGroupBadgesHtml === "function" ? global.renderUserGroupBadgesHtml(stats.norm, true) : ""}</td>` : ""}
                  ${vc.report ? `<td><span class="badge ${compliance.badgeClass}" style="font-size:10.2px;">${_esc(compliance.label)}</span></td>` : ""}
                  ${vc.status ? `<td><span class="badge ${lifeStatus.badgeClass}" style="font-size:10.2px;">${_esc(lifeStatus.label)}</span></td>` : ""}
                  ${vc.expiry ? `<td style="font-family:var(--font-mono); font-size:11px; white-space:nowrap;">${_esc(u.expiresAt || "—")}</td>` : ""}
                  ${vc.storage ? `
                    <td style="min-width:132px; white-space:nowrap;">
                      <div style="display:flex; justify-content:space-between; gap:6px; font-size:10.5px; color:var(--text-secondary); white-space:nowrap;">
                        <strong>${storage.label}</strong>
                        <span>${storage.pct}% / ${storage.quotaKB} KB</span>
                      </div>
                      <div class="aum-quota-track"><div class="aum-quota-fill" style="width:${storage.pct}%; background:${qBarColor};"></div></div>
                    </td>
                  ` : ""}
                  ${vc.lastLogin ? `<td style="font-family:var(--font-mono); font-size:10.8px; white-space:nowrap; color:var(--text-muted);">${_esc(typeof global.formatToGmt9 === "function" ? global.formatToGmt9(u.lastLoginAt || u.lastUpdatedAt, u.updatedAtMs) : (u.lastLoginAt || "—"))}</td>` : ""}
                  <td style="text-align:right; white-space:nowrap;">
                    <div style="display:inline-flex; gap:4px; align-items:center;">
                      <button type="button" class="mp-btn-xs mp-btn-xs-teal" onclick="inspectUserFromDirectoryTable('${safeEm}')" title="Inspect workspace &amp; permissions">Inspect</button>
                      <button type="button" class="mp-btn-xs" onclick="inspectUserPermissionsFromTable('${safeEm}')" title="Manage Academic Role &amp; Permissions">🔐</button>
                      <button type="button" class="mp-btn-xs" onclick="startAdminUserPreview('${safeEm}')" title="Live View as this user">👁️</button>
                      <button type="button" class="mp-btn-xs" onclick="openAdminEditUserModal('${safeEm}')" title="Edit profile &amp; password">✏️</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function inspectUserFromDirectoryTable(email) {
    STATE.selectedInspectorUserEmail = _norm(email);
    AUM_PRO_STATE.viewMode = "split";
    renderAdminUsersDirectoryPro();
  }

  function inspectUserPermissionsFromTable(email) {
    STATE.selectedInspectorUserEmail = _norm(email);
    STATE.selectedInspectorTab = "permissions";
    AUM_PRO_STATE.viewMode = "split";
    renderAdminUsersDirectoryPro();
  }

  // ---------- 3. Upgraded Inspector Panel with Granular RBAC Permissions Tab ----------

  const _origRenderInspector = global.renderAdminInspectorContent;

  function renderAdminInspectorContentPro(preserveFocus = false) {
    const rbac = _rbac();
    const email = STATE.selectedInspectorUserEmail;
    const u = email && STATE.usersRegistry ? STATE.usersRegistry[email] : null;
    if (!rbac || !u) {
      if (typeof _origRenderInspector === "function") _origRenderInspector(preserveFocus);
      return;
    }

    const tab = STATE.selectedInspectorTab || "overview";

    // Render base inspector first (when tab !== "permissions", or render overview shell then replace body)
    if (tab === "permissions") {
      STATE.selectedInspectorTab = "overview";
      if (typeof _origRenderInspector === "function") _origRenderInspector(false);
      STATE.selectedInspectorTab = "permissions";
    } else {
      if (typeof _origRenderInspector === "function") _origRenderInspector(preserveFocus);
    }

    // Inject enhanced Profile Badges (Academic Role, Mentor, Expiry, Storage Quota Bar, Lifecycle Status)
    const detailPanel = document.getElementById("admin-user-detail-panel");
    if (!detailPanel) return;

    const groups = typeof global.getGroupsForUserEmail === "function" ? global.getGroupsForUserEmail(email) : [];
    const evalPerm = rbac.evaluateUserPermissions(u, groups);
    const lifeStatus = rbac.getEffectiveAccountStatus(u);
    const storage = rbac.computeStorageProfile(u, groups);
    const compliance = rbac.computeUserQuickCompliance(u, groups);
    const safeEmailJs = _esc(email).replace(/'/g, "\\'");

    // Enhance meta chips bar inside profile card with Mentor, Role, Compliance & Storage Quota
    const metaChips = detailPanel.querySelector(".aum-meta-chips");
    if (metaChips) {
      const qBarColor = storage.pct >= 85 ? "#dc2626" : (storage.pct >= 60 ? "#d97706" : "#15803d");
      const extraStrip = document.createElement("div");
      extraStrip.className = "aum-pro-meta-strip";
      extraStrip.innerHTML = `
        <span>🎓 Role: <strong class="badge badge-${_esc(evalPerm.role.color)}" style="font-size:10.5px; padding:1px 7px;">${_esc(evalPerm.role.label)}</strong></span>
        <span>🧭 Mentor: <strong>${_esc(_formatMentorName(u.mentorEmail))}</strong></span>
        <span>📋 Weekly Report: <strong class="badge ${compliance.badgeClass}" style="font-size:10px; padding:1px 6px;">${_esc(compliance.label)}</strong></span>
        <span>🚦 Lifecycle: <strong class="badge ${lifeStatus.badgeClass}" style="font-size:10px; padding:1px 6px;">${_esc(lifeStatus.label)}</strong>${u.expiresAt ? ` <small>(exp ${_esc(u.expiresAt)})</small>` : ""}</span>
        <span style="display:inline-flex; align-items:center; gap:5px;">
          💾 Quota: <strong>${storage.label} / ${storage.quotaKB} KB (${storage.pct}%)</strong>
          <span class="aum-quota-track inline"><span class="aum-quota-fill" style="width:${storage.pct}%; background:${qBarColor};"></span></span>
        </span>
      `;
      metaChips.insertAdjacentElement("afterend", extraStrip);
    }

    // Inject the new 🔐 Permissions tab button into .aum-tabs
    const tabsEl = detailPanel.querySelector(".aum-tabs");
    if (tabsEl && !tabsEl.querySelector('[data-aum-tab="permissions"]')) {
      const overviewBtn = tabsEl.querySelector("button");
      const permBtn = document.createElement("button");
      permBtn.type = "button";
      permBtn.dataset.aumTab = "permissions";
      permBtn.className = `aum-tab-btn ${tab === "permissions" ? "active" : ""}`;
      permBtn.onclick = () => switchAdminInspectorTab("permissions");
      permBtn.innerHTML = `🔐 Permissions${evalPerm.overrideCount > 0 ? ` <span class="aum-tab-cnt">${evalPerm.overrideCount}</span>` : ""}`;
      if (overviewBtn) {
        if (tab === "permissions") overviewBtn.classList.remove("active");
        overviewBtn.insertAdjacentElement("afterend", permBtn);
      } else {
        tabsEl.appendChild(permBtn);
      }
    }

    // If Permissions tab is active, render the complete RBAC & Granular Permissions Matrix!
    if (tab === "permissions") {
      const bodyEl = detailPanel.querySelector(".aum-tab-body");
      if (bodyEl) {
        bodyEl.innerHTML = _renderPermissionsTabHtml(u, email, groups, evalPerm, lifeStatus, storage, safeEmailJs);
      }
    }
  }

  function _renderPermissionsTabHtml(u, email, groups, evalPerm, lifeStatus, storage, safeEmailJs) {
    const rbac = _rbac();
    const rolesList = rbac.getRolesList();
    const mentorOpts = _getMentorOptions(email);
    const curRoleId = evalPerm.role.id;

    return `
      <div class="aum-rbac-header-card">
        <div class="aum-rbac-controls-grid">
          <div class="aum-rbac-field">
            <label>Academic Lab Role</label>
            <select class="aum-select" onchange="aumSetUserRole('${safeEmailJs}', this.value)">
              ${rolesList.map(r => `<option value="${_esc(r.id)}" ${curRoleId === r.id ? "selected" : ""}>${_esc(r.label)}${r.isSystem ? "" : " (Custom)"}</option>`).join("")}
            </select>
          </div>
          <div class="aum-rbac-field">
            <label>Supervisor / Mentor</label>
            <select class="aum-select" onchange="aumSetUserMentor('${safeEmailJs}', this.value)">
              <option value="">— No Designated Mentor —</option>
              ${mentorOpts.map(m => `<option value="${_esc(m.email)}" ${_norm(u.mentorEmail) === m.email ? "selected" : ""}>${_esc(m.label)}</option>`).join("")}
            </select>
          </div>
          <div class="aum-rbac-field">
            <label>Account Lifecycle Status</label>
            <select class="aum-select" onchange="aumSetUserLifecycleStatus('${safeEmailJs}', this.value)">
              ${["Active", "Pending Approval", "On Leave", "Suspended", "Archived"].map(st =>
                `<option value="${st}" ${(u.status || "Active") === st ? "selected" : ""}>${st}</option>`
              ).join("")}
            </select>
          </div>
          <div class="aum-rbac-field">
            <label>Account Expiry (KST)</label>
            <input type="date" class="aum-select" value="${_esc(u.expiresAt || "")}" onchange="aumSetUserExpiry('${safeEmailJs}', this.value)" />
          </div>
          <div class="aum-rbac-field">
            <label>Storage Quota (KB)</label>
            <input type="number" class="aum-select" min="64" max="20480" step="64" value="${storage.quotaKB}" onchange="aumSetUserQuota('${safeEmailJs}', this.value)" />
          </div>
        </div>

        <div class="aum-rbac-role-summary">
          <div>
            <strong>${_esc(evalPerm.role.label)}:</strong>
            <span>${_esc(evalPerm.role.description)}</span>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; flex-shrink:0;">
            <button type="button" class="btn btn-outline btn-sm" style="padding:3px 9px; font-size:11.2px;" onclick="openAumCustomRolesModal()">🛡️ Manage Roles</button>
            ${evalPerm.overrideCount > 0 ? `<button type="button" class="btn btn-primary btn-sm" style="padding:3px 9px; font-size:11.2px;" onclick="aumResetUserPermissionOverrides('${safeEmailJs}')">↺ Reset ${evalPerm.overrideCount} Override${evalPerm.overrideCount === 1 ? "" : "s"} to Default</button>` : ""}
          </div>
        </div>
      </div>

      <div class="aum-perm-matrix-wrap">
        ${rbac.PERMISSION_GROUPS.map(pg => `
          <div class="aum-perm-section">
            <div class="aum-perm-sec-hd">${pg.icon} ${_esc(pg.label)}</div>
            <div class="aum-perm-rows">
              ${pg.items.map(item => {
                const effVal = evalPerm.effective[item.key];
                const src = evalPerm.sources[item.key] || { origin: "role", label: "Role Default" };
                const srcCls = src.origin === "user" ? "is-override" : (src.origin === "group" ? "is-group" : "is-role");
                const ctrlHtml = item.type === "bool"
                  ? `<label class="aum-switch">
                      <input type="checkbox" ${effVal ? "checked" : ""} onchange="aumSetUserPermissionOverride('${safeEmailJs}', '${item.key}', this.checked)" />
                      <span>${effVal ? "Allowed" : "Restricted"}</span>
                    </label>`
                  : `<select class="aum-select" style="width:158px; font-size:11.5px;" onchange="aumSetUserPermissionOverride('${safeEmailJs}', '${item.key}', this.value)">
                      ${item.options.map(opt => `<option value="${_esc(opt.value)}" ${effVal === opt.value ? "selected" : ""}>${_esc(opt.label)}</option>`).join("")}
                    </select>`;
                return `
                  <div class="aum-perm-row ${src.origin === "user" ? "has-override" : ""}">
                    <div class="aum-perm-info">
                      <div class="aum-perm-title">
                        <strong>${_esc(item.label)}</strong>
                        <span class="aum-perm-origin ${srcCls}">${_esc(src.label)}</span>
                      </div>
                      <div class="aum-perm-desc">${_esc(item.desc)}</div>
                    </div>
                    <div class="aum-perm-ctrl">
                      ${ctrlHtml}
                      ${src.origin === "user" ? `<button type="button" class="mp-btn-xs" title="Revert to inherited Role/Group default" onclick="aumClearSingleUserPermissionOverride('${safeEmailJs}', '${item.key}')">↺</button>` : ""}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  // ---------- 4. Per-User RBAC & Lifecycle Mutations ----------

  function _commitUserGovernanceChange(u, auditAction, auditDetail) {
    const rbac = _rbac();
    const nowStr = typeof global.getGmt9NowStr === "function" ? global.getGmt9NowStr() : new Date().toISOString();
    u.lastUpdatedAt = nowStr;
    u.updatedAtMs = Date.now();
    u.activityLog = Array.isArray(u.activityLog) ? u.activityLog : [];
    u.activityLog.unshift({
      timestamp: nowStr,
      timestampMs: Date.now(),
      category: "Governance",
      action: auditAction,
      detail: auditDetail
    });
    if (typeof global.persistUsersRegistryLocal === "function") global.persistUsersRegistryLocal();
    if (typeof global.saveStaticDb === "function") global.saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    if (rbac) {
      rbac.markUnsynced(auditAction);
      rbac.appendAdminAuditLog({ category: "RBAC", action: auditAction, target: u.email, detail: auditDetail });
    }
    renderAdminUsersDirectoryPro();
    if (typeof global.renderDashboardAdminUsersSummary === "function") global.renderDashboardAdminUsersSummary();
  }

  function aumSetUserRole(email, roleId) {
    if (!requireStrictAdminAuth()) return;
    const rbac = _rbac();
    const norm = _norm(email);
    const u = STATE.usersRegistry && STATE.usersRegistry[norm];
    if (!u || !rbac) return;
    const all = rbac.getAllRoles();
    const nextRole = all[roleId];
    if (!nextRole) return;
    const curRole = rbac.resolveUserRole(u);
    if (curRole.id === "super_admin" && nextRole.id !== "super_admin") {
      const guard = rbac.checkAdminSafetyGuardrail([norm], "demote");
      if (!guard.allowed) { _toast(guard.reason, "error"); renderAdminUsersDirectoryPro(); return; }
    }
    u.roleId = nextRole.id;
    u.academicRole = nextRole.label;
    _commitUserGovernanceChange(u, "Changed Academic Role", `Assigned role "${nextRole.label}" to ${u.name} (${u.email}).`);
    _toast(`🎓 Updated ${u.name}'s role to ${nextRole.label}.`, "success");
  }

  function aumSetUserMentor(email, mentorEmail) {
    if (!requireStrictAdminAuth()) return;
    const norm = _norm(email);
    const u = STATE.usersRegistry && STATE.usersRegistry[norm];
    if (!u) return;
    const nextMentor = _norm(mentorEmail);
    if (nextMentor === norm) {
      _toast("A member cannot be assigned as their own mentor.", "warn");
      renderAdminUsersDirectoryPro();
      return;
    }
    u.mentorEmail = nextMentor;
    _commitUserGovernanceChange(u, "Assigned Mentor / Advisor", nextMentor ? `Paired ${u.name} with mentor ${_formatMentorName(nextMentor)} (${nextMentor}).` : `Cleared mentor assignment for ${u.name}.`);
    _toast(`🧭 Mentor updated for ${u.name}.`, "success");
  }

  function aumSetUserLifecycleStatus(email, nextStatus) {
    if (!requireStrictAdminAuth()) return;
    const rbac = _rbac();
    const norm = _norm(email);
    const u = STATE.usersRegistry && STATE.usersRegistry[norm];
    if (!u || !rbac) return;
    const actionKind = nextStatus === "Suspended" ? "suspend" : (nextStatus === "Archived" ? "archive" : "modify");
    const guard = rbac.checkAdminSafetyGuardrail([norm], actionKind);
    if (!guard.allowed) { _toast(guard.reason, "error"); renderAdminUsersDirectoryPro(); return; }
    if (nextStatus === "Suspended") {
      const reason = prompt(`Optional suspension reason for ${u.name} (${u.email}):`, u.suspendedReason || "");
      if (reason === null) { renderAdminUsersDirectoryPro(); return; }
      u.suspendedReason = reason.trim();
    } else if (nextStatus === "Active") {
      u.suspendedReason = "";
    }
    u.status = nextStatus;
    _commitUserGovernanceChange(u, `Account Status → ${nextStatus}`, `Updated lifecycle status for ${u.email} to ${nextStatus}${u.suspendedReason ? ` (${u.suspendedReason})` : ""}.`);
    _toast(`🚦 ${u.name} marked as ${nextStatus}.`, "success");
  }

  function aumSetUserExpiry(email, isoDate) {
    if (!requireStrictAdminAuth()) return;
    const rbac = _rbac();
    const norm = _norm(email);
    const u = STATE.usersRegistry && STATE.usersRegistry[norm];
    if (!u || !rbac) return;
    const clean = String(isoDate || "").trim();
    if (clean && clean < rbac.getKstTodayIsoSafe()) {
      const guard = rbac.checkAdminSafetyGuardrail([norm], "expire");
      if (!guard.allowed) { _toast(guard.reason, "error"); renderAdminUsersDirectoryPro(); return; }
    }
    u.expiresAt = clean;
    _commitUserGovernanceChange(u, "Updated Account Expiry", clean ? `Set expiry date to ${clean} (KST) for ${u.email}.` : `Cleared account expiry date for ${u.email}.`);
    _toast(clean ? `⏳ Expiry set to ${clean} (KST).` : "⏳ Cleared expiry date.", "success");
  }

  function aumSetUserQuota(email, quotaVal) {
    if (!requireStrictAdminAuth()) return;
    const norm = _norm(email);
    const u = STATE.usersRegistry && STATE.usersRegistry[norm];
    if (!u) return;
    const kb = Math.max(64, Math.min(20480, parseInt(quotaVal, 10) || 512));
    u.storageQuotaKB = kb;
    _commitUserGovernanceChange(u, "Updated Storage Quota", `Set workspace storage quota to ${kb} KB for ${u.email}.`);
    _toast(`💾 Storage quota set to ${kb} KB for ${u.name}.`, "success");
  }

  function aumSetUserPermissionOverride(email, permKey, value) {
    if (!requireStrictAdminAuth()) return;
    const rbac = _rbac();
    const norm = _norm(email);
    const u = STATE.usersRegistry && STATE.usersRegistry[norm];
    if (!u || !rbac) return;
    const groups = typeof global.getGroupsForUserEmail === "function" ? global.getGroupsForUserEmail(norm) : [];
    const evalPerm = rbac.evaluateUserPermissions(u, groups);
    u.permissions = (u.permissions && typeof u.permissions === "object") ? { ...u.permissions } : {};
    // If value matches inherited Role/Group value, remove override cleanly so provenance returns to Inherited!
    if (evalPerm.inherited[permKey] === value) {
      delete u.permissions[permKey];
    } else {
      u.permissions[permKey] = value;
    }
    _commitUserGovernanceChange(u, "Updated Module Permission", `Set ${permKey} = ${String(value)} for ${u.email}.`);
  }

  function aumClearSingleUserPermissionOverride(email, permKey) {
    if (!requireStrictAdminAuth()) return;
    const norm = _norm(email);
    const u = STATE.usersRegistry && STATE.usersRegistry[norm];
    if (!u || !u.permissions) return;
    delete u.permissions[permKey];
    _commitUserGovernanceChange(u, "Reset Module Permission", `Reset ${permKey} to Role/Group default for ${u.email}.`);
    _toast("↺ Reverted permission to Role/Group default.", "info");
  }

  function aumResetUserPermissionOverrides(email) {
    if (!requireStrictAdminAuth()) return;
    const norm = _norm(email);
    const u = STATE.usersRegistry && STATE.usersRegistry[norm];
    if (!u) return;
    u.permissions = {};
    _commitUserGovernanceChange(u, "Reset All Permissions", `Cleared all custom permission overrides for ${u.email}.`);
    _toast(`↺ Reset all permissions for ${u.name} to Role/Group defaults.`, "success");
  }

  // ---------- 5. Floating Bulk Operations ----------

  async function adminBulkRemoveGroup() {
    if (!requireStrictAdminAuth()) return;
    const groupId = document.getElementById("aum-bulk-group-select")?.value || "";
    const g = STATE.userGroups && STATE.userGroups[groupId];
    const selected = Array.from(STATE.adminSelectedUserEmails || []);
    if (!g || !selected.length) return;
    const nowStr = getGmt9NowStr();
    g.members = (Array.isArray(g.members) ? g.members : []).filter(m => !selected.includes(_norm(m)));
    selected.forEach(em => {
      const u = STATE.usersRegistry[em];
      if (!u) return;
      u.groups = (Array.isArray(u.groups) ? u.groups : []).filter(id => id !== groupId);
      u.lastUpdatedAt = nowStr;
      u.updatedAtMs = Date.now();
    });
    g.updatedAtMs = Date.now();
    persistUserGroupsLocal();
    persistUsersRegistryLocal();
    saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    _rbac()?.markUnsynced(`Removed ${selected.length} user(s) from ${g.name}`);
    _rbac()?.appendAdminAuditLog({ category: "Group", action: "Bulk Remove from Group", detail: `Removed ${selected.length} user(s) from "${g.name}".` });
    STATE.adminSelectedUserEmails = new Set();
    renderAdminUsersDirectoryPro();
    _toast(`🏷️ Removed ${selected.length} user(s) from "${g.name}".`, "success");
  }

  function adminBulkChangeRole() {
    if (!requireStrictAdminAuth()) return;
    const rbac = _rbac();
    const roleId = document.getElementById("aum-bulk-role-select")?.value || "";
    const selected = Array.from(STATE.adminSelectedUserEmails || []);
    const role = rbac && rbac.getAllRoles()[roleId];
    if (!role || !selected.length) return;
    if (role.id !== "super_admin") {
      const guard = rbac.checkAdminSafetyGuardrail(selected, "demote");
      if (!guard.allowed) { _toast(guard.reason, "error"); return; }
    }
    const nowStr = getGmt9NowStr();
    selected.forEach(em => {
      const u = STATE.usersRegistry[em];
      if (!u) return;
      u.roleId = role.id;
      u.academicRole = role.label;
      u.lastUpdatedAt = nowStr;
      u.updatedAtMs = Date.now();
    });
    persistUsersRegistryLocal();
    saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    rbac.markUnsynced(`Bulk set role → ${role.label} (${selected.length})`);
    rbac.appendAdminAuditLog({ category: "RBAC", action: "Bulk Change Role", detail: `Assigned "${role.label}" to ${selected.length} member(s).` });
    STATE.adminSelectedUserEmails = new Set();
    renderAdminUsersDirectoryPro();
    _toast(`🎓 Updated ${selected.length} member(s) to ${role.label}.`, "success");
  }

  function adminBulkAssignMentor() {
    if (!requireStrictAdminAuth()) return;
    const mentorEmail = _norm(document.getElementById("aum-bulk-mentor-select")?.value || "");
    const selected = Array.from(STATE.adminSelectedUserEmails || []);
    if (!selected.length) return;
    const nowStr = getGmt9NowStr();
    let count = 0;
    selected.forEach(em => {
      const u = STATE.usersRegistry[em];
      if (!u || em === mentorEmail) return;
      u.mentorEmail = mentorEmail;
      u.lastUpdatedAt = nowStr;
      u.updatedAtMs = Date.now();
      count++;
    });
    persistUsersRegistryLocal();
    saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    _rbac()?.markUnsynced(`Bulk assigned mentor (${count})`);
    _rbac()?.appendAdminAuditLog({ category: "Governance", action: "Bulk Assign Mentor", detail: `Assigned mentor "${mentorEmail || "None"}" to ${count} member(s).` });
    STATE.adminSelectedUserEmails = new Set();
    renderAdminUsersDirectoryPro();
    _toast(`🧭 Assigned mentor to ${count} member(s).`, "success");
  }

  function adminBulkApplyLifecycleStatus() {
    if (!requireStrictAdminAuth()) return;
    const rbac = _rbac();
    const targetStatus = document.getElementById("aum-bulk-status-select")?.value || "Active";
    const selected = Array.from(STATE.adminSelectedUserEmails || []);
    if (!selected.length || !rbac) return;
    const actionKind = targetStatus === "Suspended" ? "suspend" : (targetStatus === "Archived" ? "archive" : "modify");
    const guard = rbac.checkAdminSafetyGuardrail(selected, actionKind);
    if (!guard.allowed) { _toast(guard.reason, "error"); return; }
    const nowStr = getGmt9NowStr();
    selected.forEach(em => {
      const u = STATE.usersRegistry[em];
      if (!u) return;
      u.status = targetStatus;
      u.lastUpdatedAt = nowStr;
      u.updatedAtMs = Date.now();
    });
    persistUsersRegistryLocal();
    saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    rbac.markUnsynced(`Bulk status → ${targetStatus} (${selected.length})`);
    rbac.appendAdminAuditLog({ category: "Security", action: `Bulk Status → ${targetStatus}`, detail: `Changed status of ${selected.length} account(s) to ${targetStatus}.` });
    STATE.adminSelectedUserEmails = new Set();
    renderAdminUsersDirectoryPro();
    if (typeof global.renderDashboardAdminUsersSummary === "function") global.renderDashboardAdminUsersSummary();
    _toast(`🚦 Updated ${selected.length} account(s) to ${targetStatus}.`, "success");
  }

  function adminBulkPromptQuotaOrExpiry(mode) {
    if (!requireStrictAdminAuth()) return;
    const selected = Array.from(STATE.adminSelectedUserEmails || []);
    if (!selected.length) return;
    const nowStr = getGmt9NowStr();
    if (mode === "quota") {
      const raw = prompt(`Set storage quota (KB) for ${selected.length} selected account(s) (e.g., 512, 1024, 2048):`, "1024");
      if (raw === null) return;
      const kb = Math.max(64, Math.min(20480, parseInt(raw, 10) || 512));
      selected.forEach(em => {
        const u = STATE.usersRegistry[em];
        if (!u) return;
        u.storageQuotaKB = kb;
        u.lastUpdatedAt = nowStr;
        u.updatedAtMs = Date.now();
      });
      _rbac()?.markUnsynced(`Bulk quota → ${kb} KB (${selected.length})`);
      _toast(`💾 Set storage quota to ${kb} KB for ${selected.length} account(s).`, "success");
    } else {
      const raw = prompt(`Set account expiry date (YYYY-MM-DD in KST) for ${selected.length} account(s), or leave blank to clear:`, "");
      if (raw === null) return;
      const clean = raw.trim();
      if (clean && !/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
        _toast("Invalid date format. Use YYYY-MM-DD (e.g., 2027-02-28).", "warn");
        return;
      }
      selected.forEach(em => {
        const u = STATE.usersRegistry[em];
        if (!u) return;
        u.expiresAt = clean;
        u.lastUpdatedAt = nowStr;
        u.updatedAtMs = Date.now();
      });
      _rbac()?.markUnsynced(`Bulk expiry → ${clean || "Cleared"} (${selected.length})`);
      _toast(clean ? `⏳ Expiry set to ${clean} (KST) for ${selected.length} account(s).` : `⏳ Cleared expiry for ${selected.length} account(s).`, "success");
    }
    persistUsersRegistryLocal();
    saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    STATE.adminSelectedUserEmails = new Set();
    renderAdminUsersDirectoryPro();
  }

  function adminBulkExportSelected(fmt = "json") {
    if (!requireStrictAdminAuth()) return;
    const rbac = _rbac();
    const selected = Array.from(STATE.adminSelectedUserEmails || []);
    const users = selected.map(em => STATE.usersRegistry[em]).filter(Boolean);
    if (!users.length) return;
    const stamp = rbac ? rbac.getKstTodayIsoSafe() : "export";
    if (fmt === "csv") {
      const csvEsc = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const header = ["Name", "Email", "Auth", "Academic Role", "Mentor", "Groups", "Status", "Expiry", "Storage KB", "Quota KB", "Weekly Report", "Last Sign-In (GMT+9)"];
      const rows = users.map(u => {
        const g = typeof global.getGroupsForUserEmail === "function" ? global.getGroupsForUserEmail(u.email) : [];
        const r = rbac.resolveUserRole(u);
        const st = rbac.getEffectiveAccountStatus(u);
        const sp = rbac.computeStorageProfile(u, g);
        const cmp = rbac.computeUserQuickCompliance(u, g);
        return [
          u.name, u.email, u.googleLinked ? "Google" : "Email", r.label, _formatMentorName(u.mentorEmail),
          g.map(x => x.name).join("; "), st.label, u.expiresAt || "", sp.usedKB.toFixed(1), sp.quotaKB, cmp.label, u.lastLoginAt || ""
        ].map(csvEsc).join(",");
      });
      const blob = new Blob(["\uFEFF" + [header.map(csvEsc).join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
      _triggerDownload(blob, `selected_users_${stamp}.csv`);
      _toast(`📥 Exported ${users.length} selected user(s) to CSV.`, "success");
    } else {
      const payload = {
        exported_at: typeof global.getGmt9NowStr === "function" ? global.getGmt9NowStr() : new Date().toISOString(),
        count: users.length,
        users: Object.fromEntries(users.map(u => [_norm(u.email), u]))
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
      _triggerDownload(blob, `users_backup_${stamp}.json`);
      _toast(`📦 Exported JSON backup of ${users.length} user(s).`, "success");
    }
  }

  function _triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ---------- 6. Admin Safety Guardrails + Pre-Delete Backup + Typed Confirmation ----------

  async function safeDeleteUserAccountByAdmin(email) {
    if (!requireStrictAdminAuth()) return;
    const rbac = _rbac();
    const norm = _norm(email);
    const u = STATE.usersRegistry && STATE.usersRegistry[norm];
    if (!u) return;

    const guard = rbac ? rbac.checkAdminSafetyGuardrail([norm], "delete") : { allowed: true };
    if (!guard.allowed) {
      _toast(guard.reason, "error");
      return;
    }

    // Offer automatic pre-delete JSON backup before destructive removal
    const doBackup = confirm(`Before permanently deleting "${u.name}" (${norm}), download an automatic JSON backup of their workspace?\n\nClick OK to download backup first, or Cancel to skip backup.`);
    if (doBackup && typeof global.adminExportUserWorkspaceJson === "function") {
      global.adminExportUserWorkspaceJson(norm);
    }

    const typed = prompt(`FINAL CONFIRMATION: Permanently delete "${u.name}" (${norm}) and all personal workspace data?\n\nType the account email (${norm}) below to confirm:`);
    if (typed === null || _norm(typed) !== norm) {
      _toast("Deletion cancelled — confirmation email did not match.", "info");
      return;
    }

    const delTime = Date.now();
    if (typeof global.addDeletedUserTombstone === "function") global.addDeletedUserTombstone(norm, delTime);
    delete STATE.usersRegistry[norm];
    Object.values(STATE.userGroups || {}).forEach(g => {
      if (Array.isArray(g.members)) g.members = g.members.filter(m => _norm(m) !== norm);
    });
    if (STATE.adminPreviewUserEmail === norm) STATE.adminPreviewUserEmail = null;
    if (STATE.selectedInspectorUserEmail === norm) STATE.selectedInspectorUserEmail = Object.keys(STATE.usersRegistry)[0] || null;

    persistUsersRegistryLocal();
    persistUserGroupsLocal();
    saveStaticDb({ skipCloudPush: true });
    rbac?.markUnsynced(`Deleted user ${norm}`);
    rbac?.appendAdminAuditLog({ category: "Security", action: "Deleted User Account", target: norm, detail: `Permanently deleted ${u.name} (${norm}).` });
    applyActiveWorkspaceData();
    refreshAllWorkspaceViews();
    renderAdminUsersDirectoryPro();
    _toast(`🗑️ Deleted ${u.email}. Syncing to Cloud...`, "info");
    await syncDatabaseToCloudInstant(`Deleted user account (${norm})`, false);
  }

  async function adminBulkSafeDelete() {
    if (!requireStrictAdminAuth()) return;
    const rbac = _rbac();
    const selected = Array.from(STATE.adminSelectedUserEmails || []);
    if (!selected.length) return;

    const guard = rbac ? rbac.checkAdminSafetyGuardrail(selected, "delete") : { allowed: true };
    if (!guard.allowed) {
      _toast(guard.reason, "error");
      return;
    }

    // Automatic pre-delete JSON backup
    adminBulkExportSelected("json");

    const typed = prompt(`FINAL CONFIRMATION: Permanently delete ${selected.length} selected account(s)?\n(A pre-delete JSON backup was automatically downloaded.)\n\nType DELETE to confirm:`);
    if (String(typed || "").trim().toUpperCase() !== "DELETE") {
      _toast("Bulk deletion cancelled.", "info");
      return;
    }

    const delTime = Date.now();
    selected.forEach(norm => {
      if (typeof global.addDeletedUserTombstone === "function") global.addDeletedUserTombstone(norm, delTime);
      delete STATE.usersRegistry[norm];
      Object.values(STATE.userGroups || {}).forEach(g => {
        if (Array.isArray(g.members)) g.members = g.members.filter(m => _norm(m) !== norm);
      });
    });
    STATE.adminSelectedUserEmails = new Set();
    if (!STATE.usersRegistry[STATE.selectedInspectorUserEmail]) {
      STATE.selectedInspectorUserEmail = Object.keys(STATE.usersRegistry)[0] || null;
    }
    persistUsersRegistryLocal();
    persistUserGroupsLocal();
    saveStaticDb({ skipCloudPush: true });
    rbac?.markUnsynced(`Bulk deleted ${selected.length} account(s)`);
    rbac?.appendAdminAuditLog({ category: "Security", action: "Bulk Deleted Users", detail: `Deleted ${selected.length} accounts: ${selected.join(", ")}` });
    applyActiveWorkspaceData();
    refreshAllWorkspaceViews();
    renderAdminUsersDirectoryPro();
    await syncDatabaseToCloudInstant(`Bulk deleted ${selected.length} user accounts`, false);
  }

  // ---------- 7. Roles & Access Policy Matrix Modal (#aum-custom-roles-modal) ----------

  function setAumRolesModalTab(tab) {
    AUM_PRO_STATE.rolesModalTab = tab === "templates" ? "templates" : "matrix";
    renderAumCustomRolesModal();
  }

  function openAumCustomRolesModal(initialRoleId = null, initialTab = null) {
    if (!requireStrictAdminAuth()) return;
    if (global.AccessControl && typeof global.AccessControl.syncDynamicNavTabsIntoCatalog === "function") {
      global.AccessControl.syncDynamicNavTabsIntoCatalog();
    }
    const rbac = _rbac();
    const all = rbac ? rbac.getAllRoles() : {};
    if (initialTab === "matrix" || initialTab === "templates") {
      AUM_PRO_STATE.rolesModalTab = initialTab;
    } else if (initialRoleId) {
      AUM_PRO_STATE.rolesModalTab = "templates";
    } else if (!AUM_PRO_STATE.rolesModalTab) {
      AUM_PRO_STATE.rolesModalTab = "matrix";
    }
    if (initialRoleId && all[initialRoleId]) {
      AUM_PRO_STATE.editingCustomRoleId = initialRoleId;
    } else if (!AUM_PRO_STATE.editingCustomRoleId || !all[AUM_PRO_STATE.editingCustomRoleId]) {
      AUM_PRO_STATE.editingCustomRoleId = all.phd_student ? "phd_student" : (Object.keys(all)[0] || null);
    }
    _closeMatrixColMenu();
    renderAumCustomRolesModal();
    document.getElementById("aum-custom-roles-modal")?.classList.add("open");
  }

  let _policyCloudSyncTimer = null;
  let _policyCloudSyncState = "idle"; // "idle" | "pending" | "syncing" | "synced" | "error"

  function _updatePolicySyncStatusPill() {
    const el = document.getElementById("aum-mx-sync-pill");
    if (!el) return;
    if (_policyCloudSyncState === "pending" || _policyCloudSyncState === "syncing") {
      el.textContent = "⏳ Auto-syncing policy to GitHub Cloud...";
      el.style.color = "#b45309";
      el.style.background = "#fffbeb";
      el.style.borderColor = "#fcd34d";
    } else if (_policyCloudSyncState === "synced") {
      el.textContent = "✅ Policy live on GitHub Cloud";
      el.style.color = "#15803d";
      el.style.background = "#f0fdf4";
      el.style.borderColor = "#86efac";
    } else if (_policyCloudSyncState === "error") {
      el.textContent = "⚠️ Local saved — click Sync Policy Now";
      el.style.color = "#b91c1c";
      el.style.background = "#fef2f2";
      el.style.borderColor = "#fecaca";
    } else {
      el.textContent = "☁️ Auto-sync enabled (live across all visitors)";
      el.style.color = "var(--text-muted)";
      el.style.background = "var(--bg-subtle)";
      el.style.borderColor = "var(--border-color)";
    }
  }

  function _schedulePolicyCloudSync(reason = "Update Access Policy", immediate = false) {
    if (_policyCloudSyncTimer) {
      clearTimeout(_policyCloudSyncTimer);
      _policyCloudSyncTimer = null;
    }
    _policyCloudSyncState = "pending";
    _updatePolicySyncStatusPill();
    const runPush = async () => {
      _policyCloudSyncTimer = null;
      if (typeof global.syncDatabaseToCloudInstant !== "function") return;
      _policyCloudSyncState = "syncing";
      _updatePolicySyncStatusPill();
      try {
        const ok = await global.syncDatabaseToCloudInstant(reason, true);
        _policyCloudSyncState = ok ? "synced" : "error";
        _updatePolicySyncStatusPill();
        if (ok) {
          renderAdminUsersDirectoryPro();
          if (immediate) _toast("☁️ Access policy & roles synced live to GitHub Cloud!", "success");
        }
      } catch (_) {
        _policyCloudSyncState = "error";
        _updatePolicySyncStatusPill();
      }
    };
    if (immediate) {
      runPush();
    } else {
      _policyCloudSyncTimer = setTimeout(runPush, 650);
    }
  }

  function aumSyncPolicyNow() {
    _schedulePolicyCloudSync("Admin Manual Sync Access Policy & Roles", true);
  }

  function aumMatrixToggleCell(roleId, permKey, rawVal, permType) {
    const ac = global.AccessControl;
    const rbac = _rbac();
    const val = permType === "bool" ? Boolean(rawVal) : String(rawVal);

    if (roleId === "public") {
      if (!ac) return;
      const cur = ac.loadAccessPolicy();
      const nextPub = { ...cur.publicPermissions, [permKey]: val };
      ac.saveAccessPolicy({ publicPermissions: nextPub }, { reason: `Public policy: ${permKey} → ${val}` });
      if (typeof ac.reconcileActiveRouteWithPolicy === "function") ac.reconcileActiveRouteWithPolicy();
      _refreshMatrixTableOnly();
      _schedulePolicyCloudSync(`Public policy: ${permKey} → ${val}`);
      _toast(`🌐 Public (Not Signed In) → ${permKey} = ${val}`, "success");
      return;
    }

    if (!rbac) return;
    const role = rbac.getAllRoles()[roleId];
    if (!role) return;
    if (roleId === "super_admin" && (permKey === "public_dashboard" || permKey === "data_export" || permKey === "data_global_sync")) {
      _toast("🛡️ Super Admin always retains Dashboard, Export & Global Sync permissions.", "warn");
      _refreshMatrixTableOnly();
      return;
    }
    const nextPerms = { ...role.permissions, [permKey]: val };
    rbac.createOrUpdateCustomRole({
      id: role.id,
      label: role.label,
      shortLabel: role.shortLabel,
      rank: role.rank,
      color: role.color,
      defaultQuotaKB: role.defaultQuotaKB,
      description: role.description,
      permissions: nextPerms
    });
    if (typeof global.saveStaticDb === "function") global.saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    if (ac && typeof ac.applyAccessControlToUi === "function") ac.applyAccessControlToUi();
    if (ac && typeof ac.reconcileActiveRouteWithPolicy === "function") ac.reconcileActiveRouteWithPolicy();
    _refreshMatrixTableOnly();
    renderAdminUsersDirectoryPro();
    _schedulePolicyCloudSync(`Role policy: ${role.label} → ${permKey} = ${val}`);
    _toast(`🛡️ ${role.shortLabel || role.label} → ${permKey} = ${val}`, "success");
  }

  function _countRoleEnabledPerms(roleId, permsObj, catalog) {
    let enabled = 0;
    const total = catalog.length;
    catalog.forEach(mod => {
      if (roleId === "public" && mod.publicLocked !== undefined) return;
      const v = permsObj ? permsObj[mod.key] : false;
      if (mod.type === "bool" ? Boolean(v) : (String(v || "none") !== "none")) enabled++;
    });
    return { enabled, total };
  }

  function _applyBatchRolePerms(roleId, nextPerms, toastMsg, syncReason) {
    const ac = global.AccessControl;
    const rbac = _rbac();
    if (roleId === "public") {
      if (!ac) return;
      ac.saveAccessPolicy({ publicPermissions: nextPerms }, { reason: syncReason });
      if (typeof ac.reconcileActiveRouteWithPolicy === "function") ac.reconcileActiveRouteWithPolicy();
      _refreshMatrixTableOnly();
      _schedulePolicyCloudSync(syncReason);
      _toast(toastMsg, "success");
      return;
    }
    if (!rbac) return;
    const role = rbac.getAllRoles()[roleId];
    if (!role) return;
    const safePerms = { ...role.permissions, ...nextPerms };
    if (roleId === "super_admin") {
      safePerms.public_dashboard = true;
      safePerms.data_export = true;
      safePerms.data_global_sync = true;
    }
    rbac.createOrUpdateCustomRole({
      id: role.id,
      label: role.label,
      shortLabel: role.shortLabel,
      rank: role.rank,
      color: role.color,
      defaultQuotaKB: role.defaultQuotaKB,
      description: role.description,
      permissions: safePerms
    });
    if (typeof global.saveStaticDb === "function") global.saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    if (ac && typeof ac.applyAccessControlToUi === "function") ac.applyAccessControlToUi();
    if (ac && typeof ac.reconcileActiveRouteWithPolicy === "function") ac.reconcileActiveRouteWithPolicy();
    _refreshMatrixTableOnly();
    renderAdminUsersDirectoryPro();
    _schedulePolicyCloudSync(syncReason);
    _toast(toastMsg, "success");
  }

  function aumMatrixToggleGroupForRole(roleId, groupId) {
    const ac = global.AccessControl;
    const rbac = _rbac();
    if (!ac || !rbac) return;
    const mods = ac.MODULE_CATALOG.filter(m => m.groupId === groupId);
    if (!mods.length) return;
    const isPub = roleId === "public";
    const isSA = roleId === "super_admin";
    const curPerms = isPub
      ? (ac.loadAccessPolicy().publicPermissions || {})
      : ((rbac.getAllRoles()[roleId]?.permissions) || {});

    const editableMods = mods.filter(m => {
      if (isPub && m.publicLocked !== undefined) return false;
      if (isSA && m.superAdminLocked) return false;
      return true;
    });
    if (!editableMods.length) return;

    const allOn = editableMods.every(m => m.type === "bool" ? Boolean(curPerms[m.key]) : String(curPerms[m.key] || "none") !== "none");
    const targetOn = !allOn;
    const nextPerms = { ...curPerms };
    editableMods.forEach(m => {
      if (m.type === "bool") {
        nextPerms[m.key] = targetOn;
      } else if (m.key === "calendar_sync") {
        nextPerms[m.key] = targetOn ? (isPub ? "read" : "write") : "none";
      } else if (m.key === "editorial_desk") {
        nextPerms[m.key] = targetOn ? "draft" : "none";
      } else if (m.key === "reports_quizzes") {
        nextPerms[m.key] = targetOn ? "own" : "none";
      }
    });
    const roleLabel = isPub ? "Public (Not Signed In)" : (rbac.getAllRoles()[roleId]?.shortLabel || roleId);
    const grpLabel = mods[0].group || groupId;
    _applyBatchRolePerms(
      roleId,
      nextPerms,
      `${targetOn ? "✓ Enabled" : "✕ Disabled"} ${grpLabel} for ${roleLabel}`,
      `Group toggle (${groupId} → ${targetOn ? "ON" : "OFF"}) for ${roleLabel}`
    );
  }

  function aumMatrixRowBulkToggle(permKey, enableAll) {
    const ac = global.AccessControl;
    const rbac = _rbac();
    if (!ac || !rbac) return;
    const mod = ac.MODULE_CATALOG.find(m => m.key === permKey);
    if (!mod || mod.type !== "bool") return;
    const roles = rbac.getRolesList().filter(r => r.id !== "super_admin");
    roles.forEach(role => {
      const nextPerms = { ...role.permissions, [permKey]: Boolean(enableAll) };
      rbac.createOrUpdateCustomRole({
        id: role.id,
        label: role.label,
        shortLabel: role.shortLabel,
        rank: role.rank,
        color: role.color,
        defaultQuotaKB: role.defaultQuotaKB,
        description: role.description,
        permissions: nextPerms
      });
    });
    if (typeof global.saveStaticDb === "function") global.saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    if (typeof ac.applyAccessControlToUi === "function") ac.applyAccessControlToUi();
    if (typeof ac.reconcileActiveRouteWithPolicy === "function") ac.reconcileActiveRouteWithPolicy();
    _refreshMatrixTableOnly();
    renderAdminUsersDirectoryPro();
    _schedulePolicyCloudSync(`Row bulk: ${mod.label} → ${enableAll ? "ALL ON" : "ALL OFF"}`);
    _toast(`${enableAll ? "✓ Enabled" : "✕ Disabled"} "${mod.label}" across all ${roles.length} signed-in roles.`, "success");
  }

  let _openColMenuRoleId = null;

  function _closeMatrixColMenu() {
    _openColMenuRoleId = null;
    const existing = document.getElementById("aum-mx-col-popover");
    if (existing) existing.remove();
  }

  function aumToggleMatrixColMenu(roleId, btnEl, evt) {
    if (evt) evt.stopPropagation();
    if (_openColMenuRoleId === roleId && document.getElementById("aum-mx-col-popover")) {
      _closeMatrixColMenu();
      return;
    }
    _closeMatrixColMenu();
    const ac = global.AccessControl;
    const rbac = _rbac();
    if (!ac || !rbac || !btnEl) return;
    const isPub = roleId === "public";
    const allRoles = rbac.getAllRoles();
    const roleObj = isPub ? null : allRoles[roleId];
    const roleLabel = isPub ? "Public (Not Signed In)" : (roleObj?.label || roleId);
    const orderedCopyTargets = [
      ...(isPub ? [] : [{ id: "public", label: "Public (Visitor)" }]),
      ...rbac.getRolesList().filter(r => r.id !== roleId && r.id !== "super_admin").map(r => ({ id: r.id, label: r.shortLabel || r.label }))
    ];

    const pop = document.createElement("div");
    pop.id = "aum-mx-col-popover";
    pop.className = "aum-mx-col-popover";
    pop.onclick = (e) => e.stopPropagation();
    pop.innerHTML = `
      <div class="aum-mx-pop-hd">${_esc(roleLabel)}</div>
      <button type="button" class="aum-mx-pop-item" onclick="aumMatrixColumnAction('${_esc(roleId)}','preview')">👁️ Preview site as this role</button>
      <div class="aum-mx-pop-sep"></div>
      <button type="button" class="aum-mx-pop-item" onclick="aumMatrixColumnAction('${_esc(roleId)}','preset_all')">✓ Allow all safe modules</button>
      <button type="button" class="aum-mx-pop-item" onclick="aumMatrixColumnAction('${_esc(roleId)}','preset_comp_on')">⚛️ Enable all Computation</button>
      <button type="button" class="aum-mx-pop-item" onclick="aumMatrixColumnAction('${_esc(roleId)}','preset_comp_off')">🚫 Lock all Computation</button>
      <button type="button" class="aum-mx-pop-item" onclick="aumMatrixColumnAction('${_esc(roleId)}','preset_readonly')">📖 Read-only / Reference</button>
      <button type="button" class="aum-mx-pop-item" onclick="aumMatrixColumnAction('${_esc(roleId)}','preset_minimal')">✕ Minimal showcase only</button>
      <div class="aum-mx-pop-sep"></div>
      <div class="aum-mx-pop-copy">
        <label>📋 Copy from role:</label>
        <select onchange="if(this.value){aumMatrixColumnAction('${_esc(roleId)}','copy:'+this.value);}">
          <option value="">Choose source role…</option>
          ${orderedCopyTargets.map(t => `<option value="${_esc(t.id)}">${_esc(t.label)}</option>`).join("")}
        </select>
      </div>
      <div class="aum-mx-pop-sep"></div>
      ${!isPub ? `<button type="button" class="aum-mx-pop-item" onclick="aumMatrixColumnAction('${_esc(roleId)}','edit')">✏️ Edit role details</button>` : ""}
      ${!isPub ? `<button type="button" class="aum-mx-pop-item" onclick="aumMatrixColumnAction('${_esc(roleId)}','clone')">📋 Clone as custom role</button>` : ""}
      ${(isPub || roleObj?.isSystem) ? `<button type="button" class="aum-mx-pop-item is-warn" onclick="aumMatrixColumnAction('${_esc(roleId)}','reset')">↺ Reset to default</button>` : ""}
    `;
    document.body.appendChild(pop);
    const rect = btnEl.getBoundingClientRect();
    const popW = pop.offsetWidth || 215;
    const popH = pop.offsetHeight || 310;
    let left = rect.left + rect.width / 2 - popW / 2;
    left = Math.max(12, Math.min(window.innerWidth - popW - 12, left));
    let top = rect.bottom + 6;
    if (top + popH > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popH - 6);
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    _openColMenuRoleId = roleId;
  }

  document.addEventListener("click", (e) => {
    if (_openColMenuRoleId && !e.target.closest("#aum-mx-col-popover") && !e.target.closest(".aum-mx-more-btn")) {
      _closeMatrixColMenu();
    }
  });

  function _shortColRoleName(r) {
    const map = {
      guest: "Guest",
      undergrad_intern: "Undergrad",
      ms_student: "M.S.",
      phd_student: "PhD",
      editorial_manager: "Editorial",
      postdoc: "Postdoc",
      pi_advisor: "PI",
      super_admin: "Admin"
    };
    return map[r.id] || r.shortLabel || r.label;
  }

  function _shortEnumLabel(key, val) {
    const map = {
      none: "Off",
      read: "Read",
      write: "Write",
      draft: "Draft",
      publish: "Publish",
      own: "Own",
      review_group: "Review",
      assign_tasks: "Assign"
    };
    return map[val] || val;
  }

  const _ROLE_DOT_COLORS = {
    slate: "#64748b",
    amber: "#d97706",
    green: "#16a34a",
    teal: "#0d9488",
    purple: "#7c3aed",
    blue: "#2563eb",
    rose: "#e11d48"
  };

  function aumMatrixColumnAction(roleId, actionVal, selectEl) {
    _closeMatrixColMenu();
    if (selectEl) selectEl.value = "";
    if (!actionVal) return;
    const ac = global.AccessControl;
    const rbac = _rbac();
    if (!ac || !rbac) return;
    const isPub = roleId === "public";
    const allRoles = rbac.getAllRoles();
    const roleObj = isPub ? null : allRoles[roleId];
    const roleLabel = isPub ? "Public (Not Signed In)" : (roleObj?.shortLabel || roleId);

    if (actionVal === "preview") {
      closeModal("aum-custom-roles-modal");
      closeModal("admin-users-modal", { force: true });
      ac.setPreviewRole(roleId);
      return;
    }
    if (actionVal === "edit" && !isPub) {
      AUM_PRO_STATE.editingCustomRoleId = roleId;
      setAumRolesModalTab("templates");
      return;
    }
    if (actionVal === "clone" && !isPub) {
      aumCloneRoleAsNew(roleId);
      return;
    }
    if (actionVal === "reset") {
      if (isPub) {
        aumResetPublicAccessPolicy();
      } else {
        resetAumBuiltInRole(roleId);
      }
      return;
    }
    if (actionVal.startsWith("copy:")) {
      const srcId = actionVal.slice(5);
      const srcPerms = srcId === "public"
        ? (ac.loadAccessPolicy().publicPermissions || {})
        : (allRoles[srcId]?.permissions || {});
      const srcLbl = srcId === "public" ? "Public" : (allRoles[srcId]?.shortLabel || srcId);
      const next = { ...srcPerms };
      if (isPub) {
        next.editorial_desk = "none";
        next.reports_quizzes = "none";
        next.data_global_sync = false;
        if (next.calendar_sync === "write") next.calendar_sync = "read";
      } else if (roleId !== "super_admin") {
        next.data_global_sync = Boolean(roleObj?.permissions?.data_global_sync);
      }
      _applyBatchRolePerms(
        roleId,
        next,
        `📋 Copied permissions from ${srcLbl} → ${roleLabel}`,
        `Copied role permissions (${srcLbl} → ${roleLabel})`
      );
      return;
    }

    const curPerms = isPub ? (ac.loadAccessPolicy().publicPermissions || {}) : { ...(roleObj?.permissions || {}) };
    const next = { ...curPerms };
    if (actionVal === "preset_all") {
      ac.MODULE_CATALOG.forEach(m => {
        if (isPub && m.publicLocked !== undefined) return;
        if (m.key === "data_global_sync" && roleId !== "super_admin") return;
        if (m.type === "bool") next[m.key] = true;
        else if (m.key === "calendar_sync") next[m.key] = isPub ? "read" : "write";
        else if (m.key === "editorial_desk") next[m.key] = "draft";
        else if (m.key === "reports_quizzes") next[m.key] = "own";
      });
      _applyBatchRolePerms(roleId, next, `✓ Enabled all safe modules for ${roleLabel}`, `Preset Allow All → ${roleLabel}`);
    } else if (actionVal === "preset_comp_on" || actionVal === "preset_comp_off") {
      const flag = actionVal === "preset_comp_on";
      ac.MODULE_CATALOG.filter(m => m.groupId === "castep" || m.groupId === "vasp_tb").forEach(m => {
        next[m.key] = flag;
      });
      _applyBatchRolePerms(
        roleId,
        next,
        `${flag ? "⚛️ Enabled" : "🚫 Locked"} full Computation Suite for ${roleLabel}`,
        `Preset Computation ${flag ? "ON" : "OFF"} → ${roleLabel}`
      );
    } else if (actionVal === "preset_readonly") {
      ac.MODULE_CATALOG.forEach(m => {
        if (m.type === "bool") {
          next[m.key] = ["public_dashboard", "public_news", "public_cv", "public_dft_theory", "public_literature", "theory_periodic", "extension_pdf", "extension_english_studio", "theory_scholar"].includes(m.key);
        } else if (m.key === "calendar_sync") {
          next[m.key] = "read";
        } else {
          next[m.key] = "none";
        }
      });
      _applyBatchRolePerms(roleId, next, `📖 Applied Read-Only / Academic Reference preset to ${roleLabel}`, `Preset Read-Only → ${roleLabel}`);
    } else if (actionVal === "preset_minimal") {
      ac.MODULE_CATALOG.forEach(m => {
        if (m.type === "bool") {
          next[m.key] = ["public_dashboard", "public_news", "public_cv"].includes(m.key);
        } else {
          next[m.key] = "none";
        }
      });
      _applyBatchRolePerms(roleId, next, `✕ Applied Minimal Showcase preset to ${roleLabel}`, `Preset Minimal → ${roleLabel}`);
    }
  }

  function aumCloneRoleAsNew(sourceRoleId) {
    const rbac = _rbac();
    if (!rbac) return;
    const src = rbac.getAllRoles()[sourceRoleId];
    if (!src) return;
    const cloneLabel = `${src.label} (Copy)`;
    const created = rbac.createOrUpdateCustomRole({
      id: "",
      label: cloneLabel,
      shortLabel: `${(src.shortLabel || src.label).slice(0, 14)} Copy`,
      rank: Math.min(85, Math.max(10, Number(src.rank || 45))),
      color: src.color || "blue",
      defaultQuotaKB: src.defaultQuotaKB || 512,
      description: `Cloned from ${src.label}. ${src.description || ""}`.trim(),
      permissions: { ...src.permissions, data_global_sync: false }
    });
    if (typeof global.saveStaticDb === "function") global.saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    AUM_PRO_STATE.editingCustomRoleId = created.id;
    AUM_PRO_STATE.rolesModalTab = "templates";
    renderAumCustomRolesModal();
    renderAdminUsersDirectoryPro();
    _schedulePolicyCloudSync(`Cloned role ${src.label} → ${created.label}`);
    _toast(`📋 Cloned "${src.label}" → "${created.label}". Customize and click Save!`, "success");
  }

  function aumSetNewUserDefaultRole(roleId) {
    const ac = global.AccessControl;
    const rbac = _rbac();
    if (!ac || !rbac) return;
    const role = rbac.getAllRoles()[roleId];
    if (!role || roleId === "super_admin") return;
    ac.saveAccessPolicy({ defaultNewUserRoleId: roleId }, { reason: `Default new sign-in role → ${role.label}` });
    renderAumCustomRolesModal();
    _schedulePolicyCloudSync(`Default new sign-in role → ${role.label}`);
    _toast(`🔐 New sign-ins will now default to "${role.label}". Auto-syncing to cloud...`, "success");
  }

  function aumSetNewUserDefaultStatus(statusVal) {
    const ac = global.AccessControl;
    if (!ac) return;
    const clean = statusVal === "Pending Approval" ? "Pending Approval" : "Active";
    ac.saveAccessPolicy({ defaultNewUserStatus: clean }, { reason: `New sign-in default status → ${clean}` });
    renderAumCustomRolesModal();
    _schedulePolicyCloudSync(`New sign-in default status → ${clean}`);
    _toast(`Updated new user onboarding status: ${clean}. Auto-syncing to cloud...`, "success");
  }

  function aumSetMatrixFilter(field, val) {
    AUM_PRO_STATE[field] = val;
    _refreshMatrixTableOnly();
  }

  function aumResetPublicAccessPolicy() {
    const ac = global.AccessControl;
    if (!ac) return;
    if (!confirm("Reset Public (Not Signed In) access policy to safe factory defaults (Dashboard, News & Articles, Academic CV only)?")) return;
    ac.resetPublicAccessPolicyToDefault();
    renderAumCustomRolesModal();
    _schedulePolicyCloudSync("Reset Public Access Policy to defaults");
    _toast("↺ Restored Public (Not Signed In) Access Policy to defaults. Syncing to cloud...", "info");
  }

  function _buildMatrixTableHtml(rbac, roles) {
    const ac = global.AccessControl;
    const policy = ac ? ac.loadAccessPolicy() : { defaultNewUserRoleId: "guest", defaultNewUserStatus: "Active", publicPermissions: {} };
    const pubPerms = policy.publicPermissions || {};
    const fullCatalog = ac ? ac.MODULE_CATALOG : [];
    const q = String(AUM_PRO_STATE.matrixSearch || "").trim().toLowerCase();
    const grpFilter = AUM_PRO_STATE.matrixGroupFilter || "ALL";
    const roleFilter = AUM_PRO_STATE.matrixRoleFilter || "ALL";

    const memberCounts = {};
    Object.values((global.STATE && global.STATE.usersRegistry) || {}).forEach(u => {
      if (!u) return;
      const rid = rbac.resolveUserRole(u).id;
      memberCounts[rid] = (memberCounts[rid] || 0) + 1;
    });

    const allOrderedRoles = [
      ...roles.filter(r => r.id === "guest"),
      ...roles.filter(r => r.id !== "guest" && r.id !== "super_admin").sort((a, b) => a.rank - b.rank),
      ...roles.filter(r => r.id === "super_admin")
    ];

    let showPublic = true;
    let visibleRoles = allOrderedRoles;
    if (roleFilter === "EXTERNAL") {
      visibleRoles = allOrderedRoles.filter(r => r.id === "guest");
    } else if (roleFilter === "STUDENTS") {
      visibleRoles = allOrderedRoles.filter(r => ["guest", "undergrad_intern", "ms_student", "phd_student"].includes(r.id) || !r.isSystem);
    } else if (roleFilter === "STAFF") {
      showPublic = false;
      visibleRoles = allOrderedRoles.filter(r => ["editorial_manager", "postdoc", "pi_advisor", "super_admin"].includes(r.id));
    } else if (roleFilter === "CUSTOM") {
      showPublic = false;
      visibleRoles = allOrderedRoles.filter(r => !r.isSystem);
    }

    const catalog = fullCatalog.filter(m => {
      if (grpFilter !== "ALL" && m.groupId !== grpFilter) return false;
      if (q) {
        const hay = `${m.label} ${m.menuPath || ""} ${m.group || ""} ${m.key}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const renderGroupToggleCell = (roleId, groupId) => {
      const isPub = roleId === "public";
      const isSA = roleId === "super_admin";
      const mods = fullCatalog.filter(m => m.groupId === groupId);
      const editableMods = mods.filter(m => !(isPub && m.publicLocked !== undefined) && !(isSA && m.superAdminLocked));
      const curPerms = isPub ? pubPerms : (allOrderedRoles.find(r => r.id === roleId)?.permissions || {});
      if (!editableMods.length) {
        return `<td class="${isPub ? "aum-mx-col-pub " : ""}aum-mx-grp-cell" style="text-align:center;"><span class="aum-mx-dash">—</span></td>`;
      }
      let onCnt = 0;
      editableMods.forEach(m => {
        const v = curPerms[m.key];
        if (m.type === "bool" ? Boolean(v) : String(v || "none") !== "none") onCnt++;
      });
      const allOn = onCnt === editableMods.length;
      const partial = onCnt > 0 && !allOn;
      return `<td class="${isPub ? "aum-mx-col-pub " : ""}aum-mx-grp-cell" style="text-align:center;">
        <input type="checkbox" class="aum-mx-grp-cb" ${allOn ? "checked" : ""} data-indeterminate="${partial ? "true" : "false"}"
          onchange="aumMatrixToggleGroupForRole('${_esc(roleId)}','${_esc(groupId)}')"
          title="Toggle all ${editableMods.length} modules in this group (${onCnt}/${editableMods.length} enabled)" />
      </td>`;
    };

    const renderMatrixCell = (roleId, mod) => {
      const isPub = roleId === "public";
      if (isPub) {
        if (mod.publicLocked !== undefined) {
          return `<td class="aum-mx-col-pub aum-mx-cell" style="text-align:center;"><span class="aum-mx-dash" title="Locked OFF for unauthenticated visitors">—</span></td>`;
        }
        const cur = pubPerms[mod.key];
        if (mod.type === "bool") {
          return `<td class="aum-mx-col-pub aum-mx-cell" style="text-align:center;">
            <label class="aum-mx-check-lbl"><input type="checkbox" ${cur ? "checked" : ""} onchange="aumMatrixToggleCell('public','${mod.key}',this.checked,'bool')" aria-label="Public ${mod.label}" /></label>
          </td>`;
        }
        const opts = mod.publicOptions || mod.options || [];
        const enumCls = String(cur || "none") === "none" ? "is-enum-none" : "is-enum-mid";
        return `<td class="aum-mx-col-pub aum-mx-cell" style="text-align:center;">
          <select class="aum-mx-sel ${enumCls}" onchange="aumMatrixToggleCell('public','${mod.key}',this.value,'enum')" title="${_esc(mod.label)} (Public)">
            ${opts.map(o => `<option value="${_esc(o.value)}" ${String(cur || "none") === o.value ? "selected" : ""}>${_esc(_shortEnumLabel(mod.key, o.value))}</option>`).join("")}
          </select>
        </td>`;
      }

      const roleObj = allOrderedRoles.find(r => r.id === roleId);
      if (!roleObj) return `<td>—</td>`;
      const isSA = roleId === "super_admin";
      const cur = roleObj.permissions ? roleObj.permissions[mod.key] : false;
      const lockedCore = isSA && Boolean(mod.superAdminLocked);
      if (mod.type === "bool") {
        if (lockedCore) {
          return `<td class="aum-mx-cell" style="text-align:center;"><span class="aum-mx-core-dot" title="Core Super Admin permission (always ON)">✓</span></td>`;
        }
        return `<td class="aum-mx-cell" style="text-align:center;">
          <label class="aum-mx-check-lbl"><input type="checkbox" ${cur ? "checked" : ""} onchange="aumMatrixToggleCell('${_esc(roleId)}','${mod.key}',this.checked,'bool')" aria-label="${_esc(roleObj.label)} ${mod.label}" /></label>
        </td>`;
      }
      const valStr = String(cur || "none");
      const enumCls = valStr === "none" ? "is-enum-none" : (["write", "publish", "assign_tasks"].includes(valStr) ? "is-enum-high" : "is-enum-mid");
      return `<td class="aum-mx-cell" style="text-align:center;">
        <select class="aum-mx-sel ${enumCls}" onchange="aumMatrixToggleCell('${_esc(roleId)}','${mod.key}',this.value,'enum')" title="${_esc(mod.label)} (${_esc(roleObj.label)})">
          ${(mod.options || []).map(o => `<option value="${_esc(o.value)}" ${valStr === o.value ? "selected" : ""}>${_esc(_shortEnumLabel(mod.key, o.value))}</option>`).join("")}
        </select>
      </td>`;
    };

    const colSpanTotal = (showPublic ? 2 : 1) + visibleRoles.length;
    let lastGrp = "";
    const rowsHtml = catalog.length ? catalog.map(mod => {
      let grpRow = "";
      if (mod.group !== lastGrp) {
        lastGrp = mod.group;
        grpRow = `<tr class="aum-mx-grp-row">
          <td class="aum-mx-mod-col aum-mx-grp-label">${_esc(mod.group)}</td>
          ${showPublic ? renderGroupToggleCell("public", mod.groupId) : ""}
          ${visibleRoles.map(r => renderGroupToggleCell(r.id, mod.groupId)).join("")}
        </tr>`;
      }
      return `${grpRow}<tr class="aum-mx-data-row">
        <td class="aum-mx-mod-col" title="${_esc(mod.menuPath ? `${mod.label} — ${mod.menuPath}` : mod.label)}">
          <div class="aum-mx-mod-row">
            <span class="aum-mx-mod-name">${_esc(mod.label)}</span>
            ${mod.type === "bool" && mod.key !== "data_global_sync" ? `
              <span class="aum-mx-row-quick" title="Toggle this module for all signed-in roles">
                <button type="button" class="aum-mx-mini-btn" onclick="aumMatrixRowBulkToggle('${mod.key}', true)">All</button>
                <button type="button" class="aum-mx-mini-btn" onclick="aumMatrixRowBulkToggle('${mod.key}', false)">Off</button>
              </span>
            ` : ""}
          </div>
        </td>
        ${showPublic ? renderMatrixCell("public", mod) : ""}
        ${visibleRoles.map(r => renderMatrixCell(r.id, mod)).join("")}
      </tr>`;
    }).join("") : `<tr><td colspan="${colSpanTotal}" style="text-align:center; padding:26px; color:var(--text-muted);">No modules match your search.</td></tr>`;

    const pubCounts = _countRoleEnabledPerms("public", pubPerms, fullCatalog);
    const defRoleId = policy.defaultNewUserRoleId || "guest";

    return `
      <table class="aum-matrix-table">
        <thead>
          <tr>
            <th class="aum-mx-mod-col">
              <div class="aum-mx-th-title">Module / Tool</div>
              <div class="aum-mx-th-sub">${catalog.length} of ${fullCatalog.length} controls</div>
            </th>
            ${showPublic ? `
              <th class="aum-mx-col-pub" style="text-align:center;" title="Public (Not Signed In Visitors)">
                <div class="aum-mx-role-hd"><span class="aum-mx-dot" style="background:#d97706;"></span>Public</div>
                <div class="aum-mx-th-sub-row">
                  <span>${pubCounts.enabled}/${pubCounts.total}</span>
                  <button type="button" class="aum-mx-more-btn" onclick="aumToggleMatrixColMenu('public', this, event)" title="Preview, Presets, Copy or Reset Public">⋯</button>
                </div>
              </th>
            ` : ""}
            ${visibleRoles.map(r => {
              const cnt = _countRoleEnabledPerms(r.id, r.permissions, fullCatalog);
              const mems = memberCounts[r.id] || 0;
              const isDef = r.id === defRoleId;
              const dotColor = _ROLE_DOT_COLORS[r.color] || "#64748b";
              const isSA = r.id === "super_admin";
              const tip = `${r.label}${isDef ? " (Default New Sign-In)" : ""} · ${mems} member(s)${r.isCustomized ? " · Customized" : ""}`;
              return `
                <th style="text-align:center;" title="${_esc(tip)}">
                  <div class="aum-mx-role-hd is-clickable" onclick="AUM_PRO_STATE.editingCustomRoleId='${_esc(r.id)}'; setAumRolesModalTab('templates');">
                    <span class="aum-mx-dot" style="background:${dotColor};"></span>${_esc(_shortColRoleName(r))}
                  </div>
                  <div class="aum-mx-th-sub-row">
                    <span>${cnt.enabled}/${cnt.total}</span>
                    ${!isSA
                      ? `<button type="button" class="aum-mx-more-btn" onclick="aumToggleMatrixColMenu('${_esc(r.id)}', this, event)" title="Preview, Presets, Copy, Clone or Reset ${_esc(r.label)}">⋯</button>`
                      : `<span class="aum-mx-sa-mini" title="Full Super Admin">★</span>`
                    }
                  </div>
                </th>
              `;
            }).join("")}
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
  }

  function _syncMatrixIndeterminateCheckboxes() {
    document.querySelectorAll("#aum-mx-table-host .aum-mx-grp-cb").forEach(cb => {
      cb.indeterminate = cb.dataset.indeterminate === "true";
    });
  }

  function _refreshMatrixTableOnly() {
    const host = document.getElementById("aum-mx-table-host");
    const rbac = _rbac();
    if (!host || !rbac) {
      renderAumCustomRolesModal();
      return;
    }
    const prevScrollLeft = host.scrollLeft || 0;
    const prevScrollTop = host.scrollTop || 0;
    host.innerHTML = _buildMatrixTableHtml(rbac, rbac.getRolesList());
    _syncMatrixIndeterminateCheckboxes();
    host.scrollLeft = prevScrollLeft;
    host.scrollTop = prevScrollTop;
    _updatePolicySyncStatusPill();
  }

  function _renderAumAccessPolicyMatrixHtml(rbac, roles) {
    const ac = global.AccessControl;
    const policy = ac ? ac.loadAccessPolicy() : { defaultNewUserRoleId: "guest", defaultNewUserStatus: "Active", publicPermissions: {} };
    const defRoleId = policy.defaultNewUserRoleId || "guest";
    const nonAdminRoles = roles.filter(r => r.id !== "super_admin");
    const customRolesCnt = roles.filter(r => !r.isSystem).length;
    const fullCatalog = ac ? ac.MODULE_CATALOG : [];
    const groupsList = [];
    fullCatalog.forEach(m => {
      if (!groupsList.some(g => g.id === m.groupId)) {
        groupsList.push({ id: m.groupId, label: m.group, cnt: fullCatalog.filter(x => x.groupId === m.groupId).length });
      }
    });

    return `
      <div class="aum-mx-bar-clean">
        <div class="aum-mx-bar-left">
          <input type="text" id="aum-mx-search-input" class="aum-select aum-mx-search"
            value="${_esc(AUM_PRO_STATE.matrixSearch || "")}"
            placeholder="🔍 Search module…"
            oninput="aumSetMatrixFilter('matrixSearch', this.value)" />
          <select class="aum-select aum-mx-flt" onchange="aumSetMatrixFilter('matrixGroupFilter', this.value)" title="Filter by module group">
            <option value="ALL" ${AUM_PRO_STATE.matrixGroupFilter === "ALL" ? "selected" : ""}>All Groups (${fullCatalog.length})</option>
            ${groupsList.map(g => `<option value="${_esc(g.id)}" ${AUM_PRO_STATE.matrixGroupFilter === g.id ? "selected" : ""}>${_esc(g.label)} (${g.cnt})</option>`).join("")}
          </select>
          <select class="aum-select aum-mx-flt" onchange="aumSetMatrixFilter('matrixRoleFilter', this.value)" title="Filter role columns">
            <option value="ALL" ${AUM_PRO_STATE.matrixRoleFilter === "ALL" ? "selected" : ""}>All Roles</option>
            <option value="EXTERNAL" ${AUM_PRO_STATE.matrixRoleFilter === "EXTERNAL" ? "selected" : ""}>Public &amp; Guest</option>
            <option value="STUDENTS" ${AUM_PRO_STATE.matrixRoleFilter === "STUDENTS" ? "selected" : ""}>Public, Guest &amp; Students</option>
            <option value="STAFF" ${AUM_PRO_STATE.matrixRoleFilter === "STAFF" ? "selected" : ""}>Staff &amp; Admin</option>
            ${customRolesCnt > 0 ? `<option value="CUSTOM" ${AUM_PRO_STATE.matrixRoleFilter === "CUSTOM" ? "selected" : ""}>Custom (${customRolesCnt})</option>` : ""}
          </select>
        </div>
        <div class="aum-mx-bar-right">
          <span class="aum-mx-bar-lbl">New sign-in:</span>
          <select class="aum-select aum-mx-flt" style="max-width:136px;" onchange="aumSetNewUserDefaultRole(this.value)" title="Default role assigned to newly registered accounts">
            ${nonAdminRoles.map(r => `<option value="${_esc(r.id)}" ${defRoleId === r.id ? "selected" : ""}>${_esc(r.shortLabel || r.label)}</option>`).join("")}
          </select>
          <select class="aum-select aum-mx-flt" style="max-width:118px;" onchange="aumSetNewUserDefaultStatus(this.value)" title="Account activation mode for new sign-ins">
            <option value="Active" ${policy.defaultNewUserStatus !== "Pending Approval" ? "selected" : ""}>Active</option>
            <option value="Pending Approval" ${policy.defaultNewUserStatus === "Pending Approval" ? "selected" : ""}>Pending</option>
          </select>
          <button type="button" class="btn btn-outline btn-xs" onclick="AUM_PRO_STATE.editingCustomRoleId=null; setAumRolesModalTab('templates');">+ New Role</button>
        </div>
      </div>

      <div id="aum-mx-table-host" class="aum-matrix-table-wrap">
        ${_buildMatrixTableHtml(rbac, roles)}
      </div>
      <div class="aum-mx-footer-clean">
        <span>All menus remain visible to everyone · Click <strong>⋯</strong> on any role column for Preview, Presets, Copy or Reset.</span>
        <span id="aum-mx-sync-pill" class="aum-mx-sync-badge">☁️ Auto-sync enabled</span>
      </div>
    `;
  }

  function aumApplyTemplateFormPreset(preset) {
    const rbac = _rbac();
    if (!rbac) return;
    if (preset.startsWith("copy:")) {
      const src = rbac.getAllRoles()[preset.slice(5)];
      if (!src) return;
      document.querySelectorAll("[data-acr-perm]").forEach(el => {
        if (el.disabled) return;
        const k = el.dataset.acrPerm;
        if (k === "data_global_sync" && AUM_PRO_STATE.editingCustomRoleId !== "super_admin") {
          el.checked = false;
          return;
        }
        const v = src.permissions ? src.permissions[k] : false;
        if (el.type === "checkbox") el.checked = Boolean(v);
        else el.value = String(v || "none");
      });
      _toast(`📋 Loaded permissions from "${src.shortLabel || src.label}" — click Save to apply.`, "info");
      return;
    }
    document.querySelectorAll("[data-acr-perm]").forEach(el => {
      if (el.disabled) return;
      const k = el.dataset.acrPerm;
      if (preset === "all") {
        if (k === "data_global_sync" && AUM_PRO_STATE.editingCustomRoleId !== "super_admin") { el.checked = false; return; }
        if (el.type === "checkbox") el.checked = true;
        else if (k === "calendar_sync") el.value = "write";
        else if (k === "editorial_desk") el.value = "draft";
        else if (k === "reports_quizzes") el.value = "own";
      } else if (preset === "comp") {
        const isComp = k.startsWith("computation_");
        if (el.type === "checkbox" && isComp) el.checked = true;
      } else if (preset === "readonly") {
        if (el.type === "checkbox") {
          el.checked = ["public_dashboard", "public_news", "public_cv", "public_dft_theory", "public_literature", "theory_periodic", "extension_pdf", "extension_english_studio", "theory_scholar"].includes(k);
        } else {
          el.value = k === "calendar_sync" ? "read" : "none";
        }
      } else if (preset === "minimal") {
        if (el.type === "checkbox") {
          el.checked = ["public_dashboard", "public_news", "public_cv"].includes(k);
        } else {
          el.value = "none";
        }
      }
    });
  }

  function aumToggleTemplateGroup(groupId) {
    const rbac = _rbac();
    if (!rbac) return;
    const pg = rbac.PERMISSION_GROUPS.find(g => g.groupId === groupId);
    if (!pg) return;
    const els = pg.items.map(i => document.querySelector(`[data-acr-perm="${i.key}"]`)).filter(el => el && !el.disabled);
    if (!els.length) return;
    const allOn = els.every(el => el.type === "checkbox" ? el.checked : (el.value !== "none"));
    const targetOn = !allOn;
    els.forEach(el => {
      const k = el.dataset.acrPerm;
      if (el.type === "checkbox") el.checked = targetOn;
      else if (k === "calendar_sync") el.value = targetOn ? "write" : "none";
      else if (k === "editorial_desk") el.value = targetOn ? "draft" : "none";
      else if (k === "reports_quizzes") el.value = targetOn ? "own" : "none";
    });
  }

  function renderAumCustomRolesModal() {
    const body = document.getElementById("aum-custom-roles-body");
    const hdrTabs = document.getElementById("aum-roles-header-tabs");
    const rbac = _rbac();
    const ac = global.AccessControl;
    if (!body || !rbac) return;
    const roles = rbac.getRolesList();
    const activeTab = AUM_PRO_STATE.rolesModalTab === "templates" ? "templates" : "matrix";

    if (hdrTabs) {
      hdrTabs.innerHTML = `
        <button type="button" class="aum-roles-seg-btn ${activeTab === "matrix" ? "active" : ""}" onclick="setAumRolesModalTab('matrix')">Access Matrix</button>
        <button type="button" class="aum-roles-seg-btn ${activeTab === "templates" ? "active" : ""}" onclick="setAumRolesModalTab('templates')">Role Templates (${roles.length})</button>
      `;
    }

    if (activeTab === "matrix") {
      body.innerHTML = _renderAumAccessPolicyMatrixHtml(rbac, roles);
      _syncMatrixIndeterminateCheckboxes();
      _updatePolicySyncStatusPill();
      return;
    }

    const roleMemberCounts = {};
    Object.values((global.STATE && global.STATE.usersRegistry) || {}).forEach(u => {
      if (!u) return;
      const rid = rbac.resolveUserRole(u).id;
      roleMemberCounts[rid] = (roleMemberCounts[rid] || 0) + 1;
    });
    const catalog = ac ? ac.MODULE_CATALOG : [];
    const editRole = AUM_PRO_STATE.editingCustomRoleId ? rbac.getAllRoles()[AUM_PRO_STATE.editingCustomRoleId] : null;
    const perms = editRole ? editRole.permissions : { ...rbac.BUILTIN_ROLES.ms_student.permissions };
    const isSuperAdmin = Boolean(editRole && editRole.id === "super_admin");
    const isBuiltIn = Boolean(editRole && editRole.isSystem);
    const isCreatingNew = !editRole;
    const editMemberCount = editRole ? (roleMemberCounts[editRole.id] || 0) : 0;

    const prevListScroll = document.getElementById("aum-roles-scroll-list")?.scrollTop || 0;
    body.innerHTML = `
      <div class="aum-roles-grid">
        <div class="aum-roles-list-col">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <strong style="font-size:12.5px;">Lab Role Hierarchy (${roles.length})</strong>
            <button type="button" class="btn btn-primary btn-sm" style="padding:3px 9px; font-size:11px;" onclick="AUM_PRO_STATE.editingCustomRoleId=null; renderAumCustomRolesModal();">+ New Role</button>
          </div>
          <div style="font-size:11px; color:var(--text-muted); margin-bottom:6px;">Select any role to customize, clone, or live-preview:</div>
          <div id="aum-roles-scroll-list" style="display:flex; flex-direction:column; gap:6px; max-height:470px; overflow-y:auto; padding-right:2px;">
            ${roles.map(r => {
              const cnt = roleMemberCounts[r.id] || 0;
              const pCnt = _countRoleEnabledPerms(r.id, r.permissions, catalog);
              return `
              <div class="aum-role-list-card ${AUM_PRO_STATE.editingCustomRoleId === r.id ? "active" : ""}" onclick="AUM_PRO_STATE.editingCustomRoleId='${_esc(r.id)}'; renderAumCustomRolesModal();">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                  <span class="badge badge-${_esc(r.color)}" style="font-size:10.8px;">${_esc(r.label)}</span>
                  <span style="font-size:10.4px; color:var(--text-muted); white-space:nowrap;">
                    <strong>${pCnt.enabled}/${pCnt.total}</strong> · ${r.isSystem ? (r.isCustomized ? `<strong style="color:var(--primary-hover);">Custom</strong>` : "Built-in") : "Custom"}
                  </span>
                </div>
                <div style="font-size:11.1px; color:var(--text-secondary); margin-top:4px; line-height:1.35;">${_esc(r.description)}</div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:5px; font-size:10.4px; color:var(--text-muted);">
                  <span>👥 ${cnt} member${cnt === 1 ? "" : "s"} · ${r.defaultQuotaKB} KB</span>
                  ${r.id !== "super_admin" ? `
                    <span style="display:inline-flex; gap:4px;" onclick="event.stopPropagation();">
                      <button type="button" class="aum-mx-mini-btn" onclick="aumMatrixColumnAction('${_esc(r.id)}','preview')" title="Preview website as ${_esc(r.label)}">👁️</button>
                      <button type="button" class="aum-mx-mini-btn" onclick="aumCloneRoleAsNew('${_esc(r.id)}')" title="Clone ${_esc(r.label)} into a new custom role">📋</button>
                    </span>
                  ` : ""}
                </div>
              </div>
              `;
            }).join("")}
          </div>
        </div>
        <div class="aum-roles-form-col">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
            <h4 style="margin:0; font-size:14.2px; color:var(--text-main);">
              ${isCreatingNew ? "➕ Create Custom Academic Role" : `✏️ Edit Role Template — ${_esc(editRole.label)}`}
            </h4>
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              ${!isCreatingNew ? `<span class="badge badge-blue" style="font-size:10.5px;">👥 ${editMemberCount} member${editMemberCount === 1 ? "" : "s"}</span>` : ""}
              ${!isCreatingNew && !isSuperAdmin ? `<button type="button" class="btn btn-outline btn-xs" onclick="aumMatrixColumnAction('${_esc(editRole.id)}','preview')">👁️ Preview Role</button>` : ""}
              ${!isCreatingNew && !isSuperAdmin ? `<button type="button" class="btn btn-outline btn-xs" onclick="aumCloneRoleAsNew('${_esc(editRole.id)}')">📋 Clone</button>` : ""}
            </div>
          </div>
          <div class="form-grid" style="gap:9px;">
            <div class="form-group" style="margin:0;">
              <label>Role Name *</label>
              <input type="text" id="acr-label" value="${_esc(editRole?.label || "")}" ${isSuperAdmin ? "readonly title='Super Admin label is locked for safety'" : ""} placeholder="e.g. Visiting PhD / Lab Technician" />
            </div>
            <div class="form-group" style="margin:0;">
              <label>Badge Color</label>
              <select id="acr-color">
                ${[["blue", "Blue"], ["teal", "Teal"], ["green", "Green"], ["amber", "Amber"], ["purple", "Purple"], ["rose", "Crimson"], ["slate", "Slate"]].map(([v, l]) =>
                  `<option value="${v}" ${(editRole?.color || "teal") === v ? "selected" : ""}>${l}</option>`
                ).join("")}
              </select>
            </div>
            <div class="form-group" style="margin:0;">
              <label>Default Storage Quota (KB)</label>
              <input type="number" id="acr-quota" min="64" max="20480" step="64" value="${editRole?.defaultQuotaKB || 512}" />
            </div>
            <div class="form-group" style="margin:0;">
              <label>Hierarchy Rank (1–${isSuperAdmin ? "100" : "95"})</label>
              <input type="number" id="acr-rank" min="1" max="${isSuperAdmin ? "100" : "95"}" value="${editRole?.rank || 45}" ${isSuperAdmin ? "disabled" : ""} />
            </div>
            <div class="form-group full" style="margin:0;">
              <label>Description</label>
              <input type="text" id="acr-desc" value="${_esc(editRole?.description || "")}" placeholder="Short summary of responsibilities and default tool access..." />
            </div>
          </div>
          <div class="aum-acr-preset-bar">
            <span style="font-size:11.8px; font-weight:700; color:var(--text-main);">Module Permissions (20 controls):</span>
            ${!isSuperAdmin ? `
              <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
                <button type="button" class="aum-mx-mini-btn" onclick="aumApplyTemplateFormPreset('all')">✓ All</button>
                <button type="button" class="aum-mx-mini-btn" onclick="aumApplyTemplateFormPreset('comp')">⚛️ +Comp</button>
                <button type="button" class="aum-mx-mini-btn" onclick="aumApplyTemplateFormPreset('readonly')">📖 Read-Only</button>
                <button type="button" class="aum-mx-mini-btn" onclick="aumApplyTemplateFormPreset('minimal')">✕ Minimal</button>
                <select class="aum-mx-act-sel" style="width:auto; min-width:118px;" onchange="if(this.value){aumApplyTemplateFormPreset('copy:'+this.value); this.value='';}">
                  <option value="">📋 Copy from...</option>
                  ${roles.filter(r => r.id !== editRole?.id).map(r => `<option value="${_esc(r.id)}">${_esc(r.shortLabel || r.label)}</option>`).join("")}
                </select>
              </div>
            ` : ""}
          </div>
          ${isSuperAdmin ? `<div style="font-size:11.2px; color:#92400e; background:#fffbeb; border:1px solid #fcd34d; border-radius:7px; padding:6px 9px; margin-bottom:7px;">🛡️ Super Admin always retains Dashboard, Data Export &amp; Global <code>data.json</code> Sync rights to prevent accidental self-lockout.</div>` : ""}
          <div class="aum-acr-groups-wrap">
            ${rbac.PERMISSION_GROUPS.map(pg => `
              <div class="aum-acr-group-box">
                <div class="aum-acr-group-hd">
                  <span>${pg.icon} ${_esc(pg.label)}</span>
                  ${!isSuperAdmin ? `<button type="button" class="aum-mx-mini-btn" onclick="aumToggleTemplateGroup('${pg.groupId}')">Toggle Group</button>` : ""}
                </div>
                <div class="aum-acr-perms-grid">
                  ${pg.items.map(item => {
                    const lockCore = isSuperAdmin && (item.key === "public_dashboard" || item.key === "data_export" || item.key === "data_global_sync");
                    return `
                      <div class="aum-acr-perm-item">
                        <div style="min-width:0;">
                          <div style="font-weight:600; font-size:11.6px; color:var(--text-main);">${_esc(item.label)}</div>
                          ${item.menuPath ? `<div style="font-size:9.8px; color:var(--text-muted);">${_esc(item.menuPath)}</div>` : ""}
                        </div>
                        ${item.type === "bool"
                          ? `<input type="checkbox" data-acr-perm="${item.key}" ${perms[item.key] ? "checked" : ""} ${lockCore ? "disabled title='Locked ON for Super Admin'" : ""} />`
                          : `<select data-acr-perm="${item.key}" class="aum-select" style="width:128px; font-size:11px; flex-shrink:0;">
                              ${item.options.map(o => `<option value="${_esc(o.value)}" ${String(perms[item.key] || "none") === o.value ? "selected" : ""}>${_esc(o.label)}</option>`).join("")}
                            </select>`
                        }
                      </div>
                    `;
                  }).join("")}
                </div>
              </div>
            `).join("")}
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; padding-top:10px; border-top:1px solid var(--border-color); flex-wrap:wrap; gap:8px;">
            ${isBuiltIn
              ? (editRole.isCustomized
                  ? `<button type="button" class="btn btn-outline btn-sm" onclick="resetAumBuiltInRole('${_esc(editRole.id)}')">↺ Reset to Built-in Default</button>`
                  : `<span style="font-size:11.2px; color:var(--text-muted);">Edit any permission above and click Save to customize this built-in role.</span>`)
              : (editRole
                  ? `<button type="button" class="btn btn-danger btn-sm" onclick="deleteAumCustomRole('${_esc(editRole.id)}')">🗑️ Delete Role</button>`
                  : `<span></span>`)
            }
            <button type="button" class="btn btn-primary btn-sm" onclick="saveAumCustomRoleFromModal()">
              ${isCreatingNew ? "💾 Create Custom Role" : (isBuiltIn ? "💾 Save Role Changes" : "💾 Save Custom Role")}
            </button>
          </div>
        </div>
      </div>
    `;
    const listEl = document.getElementById("aum-roles-scroll-list");
    if (listEl) {
      if (prevListScroll > 0) listEl.scrollTop = prevListScroll;
      const activeCard = listEl.querySelector(".aum-role-list-card.active");
      if (activeCard && typeof activeCard.scrollIntoView === "function") {
        activeCard.scrollIntoView({ block: "nearest" });
      }
    }
  }

  function resetAumBuiltInRole(roleId) {
    const rbac = _rbac();
    if (!rbac) return;
    if (!confirm("Restore this built-in academic role to its factory default permissions and storage quota?")) return;
    rbac.resetBuiltInRoleToDefault(roleId);
    const restored = rbac.getAllRoles()[roleId];
    if (restored && global.STATE && global.STATE.usersRegistry) {
      let touched = false;
      Object.values(global.STATE.usersRegistry).forEach(u => {
        if (u && u.roleId === roleId && u.academicRole !== restored.label) {
          u.academicRole = restored.label;
          u.updatedAtMs = Date.now();
          touched = true;
        }
      });
      if (touched && typeof global.persistUsersRegistryLocal === "function") global.persistUsersRegistryLocal();
    }
    if (typeof global.saveStaticDb === "function") global.saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    renderAumCustomRolesModal();
    renderAdminUsersDirectoryPro();
    _schedulePolicyCloudSync(`Restored built-in role (${roleId})`);
    _toast("↺ Restored built-in role to default permissions. Auto-syncing to cloud...", "info");
  }

  function saveAumCustomRoleFromModal() {
    const rbac = _rbac();
    if (!rbac) return;
    const label = (document.getElementById("acr-label")?.value || "").trim();
    if (!label) { _toast("Please enter a Role Name.", "warn"); return; }
    const perms = {};
    document.querySelectorAll("[data-acr-perm]").forEach(el => {
      const k = el.dataset.acrPerm;
      perms[k] = el.type === "checkbox" ? Boolean(el.checked) : el.value;
    });
    const saved = rbac.createOrUpdateCustomRole({
      id: AUM_PRO_STATE.editingCustomRoleId,
      label,
      color: document.getElementById("acr-color")?.value || "teal",
      defaultQuotaKB: Number(document.getElementById("acr-quota")?.value || 512),
      rank: Number(document.getElementById("acr-rank")?.value || 45),
      description: document.getElementById("acr-desc")?.value || "",
      permissions: perms
    });
    let affectedMembers = 0;
    if (global.STATE && global.STATE.usersRegistry) {
      let labelSynced = false;
      Object.values(global.STATE.usersRegistry).forEach(u => {
        if (!u) return;
        if (rbac.resolveUserRole(u).id === saved.id) {
          affectedMembers++;
          if (u.roleId === saved.id && u.academicRole !== saved.label) {
            u.academicRole = saved.label;
            u.updatedAtMs = Date.now();
            labelSynced = true;
          }
        }
      });
      if (labelSynced && typeof global.persistUsersRegistryLocal === "function") global.persistUsersRegistryLocal();
    }
    if (typeof global.saveStaticDb === "function") global.saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    AUM_PRO_STATE.editingCustomRoleId = saved.id;
    renderAumCustomRolesModal();
    renderAdminUsersDirectoryPro();
    if (rbac && typeof rbac.applyActiveRbacToDom === "function") rbac.applyActiveRbacToDom();
    _schedulePolicyCloudSync(`Saved role "${saved.label}"`);
    _toast(`🛡️ Saved "${saved.label}" — inherited by ${affectedMembers} member${affectedMembers === 1 ? "" : "s"}. Auto-syncing to cloud...`, "success");
  }

  function deleteAumCustomRole(roleId) {
    const rbac = _rbac();
    if (!rbac) return;
    if (!confirm("Delete this custom role? Any assigned members will fall back to M.S. Student.")) return;
    rbac.deleteCustomRole(roleId);
    if (typeof global.persistUsersRegistryLocal === "function") global.persistUsersRegistryLocal();
    if (typeof global.saveStaticDb === "function") global.saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    AUM_PRO_STATE.editingCustomRoleId = null;
    renderAumCustomRolesModal();
    renderAdminUsersDirectoryPro();
    _schedulePolicyCloudSync(`Deleted custom role (${roleId})`);
    _toast("🗑️ Custom role deleted. Auto-syncing to cloud...", "info");
  }

  // ---------- 8. Upgraded Edit User Modal & Multi-Group Manager Hooks ----------

  const _origOpenEditUser = global.openAdminEditUserModal;
  const _origSaveEditUser = global.saveAdminEditedUser;
  const _origSelectGroup = global.selectGroupInAdminModal;
  const _origNewGroup = global.startNewUserGroupInModal;
  const _origSaveGroup = global.saveUserGroupFromModal;
  const _origCloseModal = global.closeModal;

  function openAdminEditUserModalPro(email = null, focusPassword = false) {
    if (typeof _origOpenEditUser === "function") _origOpenEditUser(email, focusPassword);
    const rbac = _rbac();
    if (!rbac) return;
    const norm = email ? _norm(email) : "";
    const u = norm && STATE.usersRegistry ? STATE.usersRegistry[norm] : null;
    const roleSel = document.getElementById("aeu-role-select");
    const mentorSel = document.getElementById("aeu-mentor-select");
    const statusSel = document.getElementById("aeu-status");
    const expiryEl = document.getElementById("aeu-expires-at");
    const quotaEl = document.getElementById("aeu-storage-quota");
    const forcePwEl = document.getElementById("aeu-force-pw-change");

    if (roleSel) {
      const roles = rbac.getRolesList();
      const curRoleId = u ? rbac.resolveUserRole(u).id : "phd_student";
      roleSel.innerHTML = roles.map(r => `<option value="${_esc(r.id)}" ${curRoleId === r.id ? "selected" : ""}>${_esc(r.label)}${r.isSystem ? "" : " (Custom)"}</option>`).join("");
    }
    if (mentorSel) {
      const opts = _getMentorOptions(norm);
      const curMentor = u ? _norm(u.mentorEmail) : "";
      mentorSel.innerHTML = `<option value="">— None —</option>` + opts.map(m => `<option value="${_esc(m.email)}" ${curMentor === m.email ? "selected" : ""}>${_esc(m.label)}</option>`).join("");
    }
    if (statusSel && u) {
      const st = u.status || "Active";
      if ([...statusSel.options].some(o => o.value === st)) statusSel.value = st;
    }
    if (expiryEl) expiryEl.value = u ? (u.expiresAt || "") : "";
    if (quotaEl) quotaEl.value = u ? rbac.getEffectiveStorageQuotaKB(u) : 512;
    if (forcePwEl) forcePwEl.checked = Boolean(u && u.forcePasswordChange);
  }

  async function saveAdminEditedUserPro() {
    const rbac = _rbac();
    const roleSel = document.getElementById("aeu-role-select");
    const legacyRoleInput = document.getElementById("aeu-role");
    const chosenRole = rbac && roleSel ? rbac.getAllRoles()[roleSel.value] : null;
    if (chosenRole && legacyRoleInput) {
      legacyRoleInput.value = chosenRole.label;
    }
    const targetEmail = _norm(document.getElementById("aeu-email")?.value || "");
    const nextStatus = document.getElementById("aeu-status")?.value || "Active";
    if (rbac && targetEmail && ["Suspended", "Archived"].includes(nextStatus)) {
      const g = rbac.checkAdminSafetyGuardrail([targetEmail], nextStatus === "Suspended" ? "suspend" : "archive");
      if (!g.allowed) { _toast(g.reason, "error"); return; }
    }

    if (typeof _origSaveEditUser === "function") await _origSaveEditUser();

    const u = targetEmail && STATE.usersRegistry ? STATE.usersRegistry[targetEmail] : null;
    if (u && rbac) {
      if (chosenRole) {
        u.roleId = chosenRole.id;
        u.academicRole = chosenRole.label;
      }
      u.mentorEmail = _norm(document.getElementById("aeu-mentor-select")?.value || "");
      u.expiresAt = (document.getElementById("aeu-expires-at")?.value || "").trim();
      const qKb = parseInt(document.getElementById("aeu-storage-quota")?.value || "", 10);
      if (qKb >= 64) u.storageQuotaKB = qKb;
      u.forcePasswordChange = Boolean(document.getElementById("aeu-force-pw-change")?.checked);
      u.status = nextStatus;
      persistUsersRegistryLocal();
      saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
      rbac.appendAdminAuditLog({ category: "Account", action: "Saved User Profile", target: targetEmail, detail: `Role: ${u.academicRole}, Status: ${u.status}, Mentor: ${u.mentorEmail || "None"}.` });
      renderAdminUsersDirectoryPro();
    }
  }

  function _populateGroupProFields(g) {
    const rbac = _rbac();
    if (!rbac) return;
    const leadSel = document.getElementById("agm-lead-email");
    const defRoleSel = document.getElementById("agm-default-role");
    const defQuotaEl = document.getElementById("agm-default-quota");
    const wrEnEl = document.getElementById("agm-wr-enabled");
    const wrDayEl = document.getElementById("agm-wr-day");
    const wrTimeEl = document.getElementById("agm-wr-time");
    const wrLeadEl = document.getElementById("agm-wr-lead-hours");
    const permHost = document.getElementById("agm-group-perms-grid");
    const kpiHost = document.getElementById("agm-group-kpis-strip");

    if (leadSel) {
      const opts = _getMentorOptions();
      leadSel.innerHTML = `<option value="">— No Designated Lead —</option>` + opts.map(m =>
        `<option value="${_esc(m.email)}" ${_norm(g?.leadEmail) === m.email ? "selected" : ""}>${_esc(m.label)}</option>`
      ).join("");
    }
    if (defRoleSel) {
      const roles = rbac.getRolesList();
      defRoleSel.innerHTML = `<option value="">— Member's Own Role —</option>` + roles.map(r =>
        `<option value="${_esc(r.id)}" ${(g?.defaultRoleId || "") === r.id ? "selected" : ""}>${_esc(r.label)}</option>`
      ).join("");
    }
    if (defQuotaEl) defQuotaEl.value = g?.defaultStorageQuotaKB || 1024;

    const cfg = (g && g.groupReportConfig) || { enabled: true, deadlineDay: 5, deadlineTimeKst: "17:00", leadHours: 24, minRows: 1 };
    if (wrEnEl) wrEnEl.checked = cfg.enabled !== false;
    if (wrDayEl) wrDayEl.value = String(cfg.deadlineDay || 5);
    if (wrTimeEl) wrTimeEl.value = cfg.deadlineTimeKst || "17:00";
    if (wrLeadEl) wrLeadEl.value = String(cfg.leadHours || 24);

    AUM_PRO_STATE.groupDraftPermissions = { ...(g && g.defaultPermissions ? g.defaultPermissions : {}) };
    if (permHost) {
      permHost.innerHTML = rbac.PERMISSION_GROUPS.flatMap(pg => pg.items).map(item => {
        const cur = AUM_PRO_STATE.groupDraftPermissions[item.key];
        const selVal = (cur === undefined || cur === null) ? "__inherit__" : String(cur);
        const options = item.type === "bool"
          ? [
              { value: "__inherit__", label: "Inherit Role" },
              { value: "true", label: "✓ Allow" },
              { value: "false", label: "✕ Restrict" }
            ]
          : [
              { value: "__inherit__", label: "Inherit Role" },
              ...item.options
            ];
        return `
          <div class="aum-agm-perm-row">
            <span>${_esc(item.label)}</span>
            <select class="aum-select" style="width:130px; font-size:11px;" onchange="aumUpdateGroupDraftPerm('${item.key}', this.value, '${item.type}')">
              ${options.map(o => `<option value="${_esc(o.value)}" ${selVal === String(o.value) ? "selected" : ""}>${_esc(o.label)}</option>`).join("")}
            </select>
          </div>
        `;
      }).join("");
    }

    if (kpiHost) {
      if (!g) {
        kpiHost.innerHTML = "";
      } else {
        const mems = (g.members || []).map(em => STATE.usersRegistry[_norm(em)]).filter(Boolean);
        let kbSum = 0, submittedCnt = 0;
        mems.forEach(u => {
          kbSum += rbac.computeStorageProfile(u, [g]).usedKB;
          if (rbac.computeUserQuickCompliance(u, [g]).status === "Submitted") submittedCnt++;
        });
        kpiHost.innerHTML = `
          <span>👥 <strong>${mems.length}</strong> members</span>
          <span>💾 Storage: <strong>${kbSum.toFixed(1)} KB</strong></span>
          <span>📋 Weekly Reports: <strong>${submittedCnt}/${mems.length}</strong> submitted</span>
          <span>🧭 Lead: <strong>${_esc(_formatMentorName(g.leadEmail))}</strong></span>
        `;
      }
    }
  }

  function aumUpdateGroupDraftPerm(key, rawVal, type) {
    if (rawVal === "__inherit__") {
      delete AUM_PRO_STATE.groupDraftPermissions[key];
    } else if (type === "bool") {
      AUM_PRO_STATE.groupDraftPermissions[key] = (rawVal === "true");
    } else {
      AUM_PRO_STATE.groupDraftPermissions[key] = rawVal;
    }
  }

  function selectGroupInAdminModalPro(gid) {
    if (typeof _origSelectGroup === "function") _origSelectGroup(gid);
    _populateGroupProFields(STATE.userGroups && STATE.userGroups[gid]);
  }

  function startNewUserGroupInModalPro() {
    if (typeof _origNewGroup === "function") _origNewGroup();
    _populateGroupProFields(null);
  }

  async function saveUserGroupFromModalPro() {
    if (typeof _origSaveGroup === "function") await _origSaveGroup();
    const gid = STATE.selectedAdminGroupId;
    const g = gid && STATE.userGroups ? STATE.userGroups[gid] : null;
    if (g) {
      g.leadEmail = _norm(document.getElementById("agm-lead-email")?.value || "");
      g.defaultRoleId = (document.getElementById("agm-default-role")?.value || "").trim();
      g.defaultStorageQuotaKB = Math.max(64, parseInt(document.getElementById("agm-default-quota")?.value || "1024", 10) || 1024);
      g.defaultPermissions = { ...AUM_PRO_STATE.groupDraftPermissions };
      g.groupReportConfig = {
        enabled: Boolean(document.getElementById("agm-wr-enabled")?.checked),
        deadlineDay: parseInt(document.getElementById("agm-wr-day")?.value || "5", 10) || 5,
        deadlineTimeKst: (document.getElementById("agm-wr-time")?.value || "17:00").trim(),
        leadHours: Math.max(1, parseInt(document.getElementById("agm-wr-lead-hours")?.value || "24", 10) || 24),
        minRows: 1
      };
      g.updatedAtMs = Date.now();
      persistUserGroupsLocal();
      saveStaticDb({ skipCloudPush: true });
      _rbac()?.appendAdminAuditLog({ category: "Group", action: "Saved Group Governance", target: g.name, detail: `Updated lead, default quota (${g.defaultStorageQuotaKB} KB), permissions & weekly schedule for "${g.name}".` });
      _populateGroupProFields(g);
      renderAdminUsersDirectoryPro();
      await syncDatabaseToCloudInstant(`Updated Group Governance (${g.name})`, true);
    }
  }

  function closeModalWithUnsyncedGuard(modalId, opts = {}) {
    if (modalId === "admin-users-modal" && !opts.force) {
      const rbac = _rbac();
      const unsynced = rbac ? rbac.getUnsyncedState() : { count: 0 };
      if (unsynced.count > 0) {
        const doSync = confirm(`You have ${unsynced.count} unsynced Admin change${unsynced.count === 1 ? "" : "s"} in User Manager.\n\nClick OK to sync to GitHub data.json now and close, or Cancel to close without syncing yet.`);
        if (doSync && typeof global.syncDatabaseToCloudInstant === "function") {
          global.syncDatabaseToCloudInstant("Sync User Manager Changes", false);
        }
      }
    }
    if (typeof _origCloseModal === "function") _origCloseModal(modalId, opts);
  }

  // ---------- 9. Bind Upgraded Pro Functions onto Window ----------
  global.setAumViewMode = setAumViewMode;
  global.setAumTableSort = setAumTableSort;
  global.toggleAumColumnPicker = toggleAumColumnPicker;
  global.toggleAumTableColumn = toggleAumTableColumn;
  global.setAumFilter = setAumFilter;
  global.resetAllAumFilters = resetAllAumFilters;
  global.filterAdminUsersByKpiFocus = filterAdminUsersByKpiFocus;
  global.inspectUserFromDirectoryTable = inspectUserFromDirectoryTable;
  global.inspectUserPermissionsFromTable = inspectUserPermissionsFromTable;

  global.aumSetUserRole = aumSetUserRole;
  global.aumSetUserMentor = aumSetUserMentor;
  global.aumSetUserLifecycleStatus = aumSetUserLifecycleStatus;
  global.aumSetUserExpiry = aumSetUserExpiry;
  global.aumSetUserQuota = aumSetUserQuota;
  global.aumSetUserPermissionOverride = aumSetUserPermissionOverride;
  global.aumClearSingleUserPermissionOverride = aumClearSingleUserPermissionOverride;
  global.aumResetUserPermissionOverrides = aumResetUserPermissionOverrides;

  global.adminBulkRemoveGroup = adminBulkRemoveGroup;
  global.adminBulkChangeRole = adminBulkChangeRole;
  global.adminBulkAssignMentor = adminBulkAssignMentor;
  global.adminBulkApplyLifecycleStatus = adminBulkApplyLifecycleStatus;
  global.adminBulkPromptQuotaOrExpiry = adminBulkPromptQuotaOrExpiry;
  global.adminBulkExportSelected = adminBulkExportSelected;
  global.adminBulkSafeDelete = adminBulkSafeDelete;

  global.openAumCustomRolesModal = openAumCustomRolesModal;
  global.setAumRolesModalTab = setAumRolesModalTab;
  global.aumMatrixToggleCell = aumMatrixToggleCell;
  global.aumMatrixToggleGroupForRole = aumMatrixToggleGroupForRole;
  global.aumMatrixRowBulkToggle = aumMatrixRowBulkToggle;
  global.aumMatrixColumnAction = aumMatrixColumnAction;
  global.aumToggleMatrixColMenu = aumToggleMatrixColMenu;
  global.aumCloneRoleAsNew = aumCloneRoleAsNew;
  global.aumSetMatrixFilter = aumSetMatrixFilter;
  global.aumApplyTemplateFormPreset = aumApplyTemplateFormPreset;
  global.aumToggleTemplateGroup = aumToggleTemplateGroup;
  global.aumSyncPolicyNow = aumSyncPolicyNow;
  global.aumSetNewUserDefaultRole = aumSetNewUserDefaultRole;
  global.aumSetNewUserDefaultStatus = aumSetNewUserDefaultStatus;
  global.aumResetPublicAccessPolicy = aumResetPublicAccessPolicy;
  global.renderAumCustomRolesModal = renderAumCustomRolesModal;
  global.saveAumCustomRoleFromModal = saveAumCustomRoleFromModal;
  global.resetAumBuiltInRole = resetAumBuiltInRole;
  global.deleteAumCustomRole = deleteAumCustomRole;
  global.aumUpdateGroupDraftPerm = aumUpdateGroupDraftPerm;

  // Seamless drop-in upgrades of core User Manager handlers
  global.renderAdminUsersDirectory = renderAdminUsersDirectoryPro;
  global.renderAdminInspectorContent = renderAdminInspectorContentPro;
  global.openAdminEditUserModal = openAdminEditUserModalPro;
  global.saveAdminEditedUser = saveAdminEditedUserPro;
  global.selectGroupInAdminModal = selectGroupInAdminModalPro;
  global.startNewUserGroupInModal = startNewUserGroupInModalPro;
  global.saveUserGroupFromModal = saveUserGroupFromModalPro;
  global.deleteUserAccountByAdmin = safeDeleteUserAccountByAdmin;
  global.closeModal = closeModalWithUnsyncedGuard;
})(typeof window !== "undefined" ? window : globalThis);
