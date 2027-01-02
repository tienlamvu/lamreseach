// ============================================================================
// Centralized Access Control & Live 3-Tier RBAC Guard (Single Source of Truth)
// Module: accessControl.js (v387)
// Tiers:
//   1) Public (Not Signed In) — strict Admin-editable public allowlist
//   2) Signed In (Default Guest) — least-privilege onboarding + Role Upgrade Requests
//   3) Admin-Assigned Roles (Role -> Group -> User Override) + Super Admin Protection
// Features:
//   - getEffectiveAccessContext(currentUser, liveViewUser, previewRole, accessPolicy)
//   - canAccessModule(moduleKey) & canPerformAction(actionKey)
//   - Dynamic Navbar / Dropdown / Mobile-Select Gating (hides empty dropdowns)
//   - Branded Access Gate ("Sign In Required" / "Module Restricted for Your Role")
//   - Admin "Preview As Role" Switcher & Top Banner
//   - Backward-Compatible data.json Persistence (access_policy & role_upgrade_requests)
// ============================================================================

(function (global) {
  "use strict";

  const ACCESS_POLICY_LS_KEY = "matsci_access_policy_v1";
  const UPGRADE_REQS_LS_KEY = "matsci_role_upgrade_requests_v1";
  const PREVIEW_ROLE_SS_KEY = "matsci_admin_preview_role_v1";

  // ---------- 1. Canonical Public Baseline Policy & Module Catalog (20 Granular Controls) ----------
  const DEFAULT_PUBLIC_PERMISSIONS = {
    // Public showcase sections (default ON for unauthenticated visitors, editable by Admin)
    public_dashboard: true,
    public_news: true,
    public_cv: true,
    // Computation, Theory, Writing, Editorial, Calendar, Reports, Export & Global Sync (strictly OFF by default for Public)
    computation_structures: false,
    computation_castan: false,
    computation_postdata: false,
    computation_xrd: false,
    computation_mae: false,
    computation_vaspan: false,
    computation_vasp_tutorial: false,
    computation_tb: false,
    public_dft_theory: false,
    theory_periodic: false,
    extension_pdf: false,
    extension_english_studio: false,
    theory_scholar: false,
    public_literature: false,
    writing_suite: false,
    editorial_desk: "none",
    calendar_sync: "none",
    reports_quizzes: "none",
    data_export: false,
    data_global_sync: false
  };

  const DEFAULT_ACCESS_POLICY = {
    version: 2,
    defaultNewUserRoleId: "guest",
    defaultNewUserStatus: "Active", // "Active" | "Pending Approval"
    publicPermissions: { ...DEFAULT_PUBLIC_PERMISSIONS },
    updatedAtMs: 0
  };

  // Unified Module Catalog (maps EVERY top-level tab, sub-module & governance right independently)
  const MODULE_CATALOG = [
    { key: "public_dashboard", tabIds: ["dashboard"], label: "Dashboard Overview", menuPath: "Dashboard", group: "🏛️ Public & Core Pages", groupId: "core", type: "bool", superAdminLocked: true },
    { key: "public_news", tabIds: ["news"], label: "News & Articles (Read)", menuPath: "News & Schedule → News & Articles", group: "🏛️ Public & Core Pages", groupId: "core", type: "bool" },
    { key: "public_cv", tabIds: ["cv"], label: "Academic CV", menuPath: "Academic CV", group: "🏛️ Public & Core Pages", groupId: "core", type: "bool" },
    { key: "computation_structures", tabIds: ["structures"], label: "Crystal Structures (3D CIF / POSCAR)", menuPath: "Computation → Crystal Structures", group: "🧪 Computation — CASTEP & Structures", groupId: "castep", type: "bool" },
    { key: "computation_castan", tabIds: ["castep"], label: "CastAn (CASTEP Analysis)", menuPath: "Computation → CASTEP → CastAn", group: "🧪 Computation — CASTEP & Structures", groupId: "castep", type: "bool" },
    { key: "computation_postdata", tabIds: ["post-data"], label: "Field / Param Post-Processing", menuPath: "Computation → CASTEP → Post-Processing", group: "🧪 Computation — CASTEP & Structures", groupId: "castep", type: "bool" },
    { key: "computation_xrd", tabIds: ["xrd"], label: "Powder XRD Simulator", menuPath: "Computation → CASTEP → X-ray diffraction", group: "🧪 Computation — CASTEP & Structures", groupId: "castep", type: "bool" },
    { key: "computation_mae", tabIds: ["mae"], label: "Magnetic Anisotropy Energy (MAE)", menuPath: "Computation → CASTEP → MAE", group: "🧪 Computation — CASTEP & Structures", groupId: "castep", type: "bool" },
    { key: "computation_vaspan", tabIds: ["vaspan"], label: "VaspAn (VASP DFT Suite)", menuPath: "Computation → VASP → VaspAn", group: "⚛️ Computation — VASP & Tight-Binding", groupId: "vasp_tb", type: "bool" },
    { key: "computation_vasp_tutorial", tabIds: ["vasp-tutorial"], label: "VASP Tutorial Hub (18 Chapters)", menuPath: "Computation → VASP → VASP Tutorial", group: "⚛️ Computation — VASP & Tight-Binding", groupId: "vasp_tb", type: "bool" },
    { key: "computation_tb", tabIds: ["tight-binding"], label: "Tight-Binding Studio (LCAO & SK)", menuPath: "Computation → Tight-Binding", group: "⚛️ Computation — VASP & Tight-Binding", groupId: "vasp_tb", type: "bool" },
    { key: "public_dft_theory", tabIds: ["dft-theory"], label: "DFT Theory Lectures", menuPath: "Theory & Tools → DFT Theory", group: "🎓 Theory & Tools", groupId: "theory", type: "bool" },
    { key: "theory_periodic", tabIds: ["toolkit"], label: "Periodic Table & Calculator", menuPath: "Theory & Tools → Periodic Table & Calc", group: "🎓 Theory & Tools", groupId: "theory", type: "bool" },
    { key: "extension_pdf", tabIds: ["extension-pdf"], label: "Extension — PDF Reader & Converter", menuPath: "Theory & Tools → Extension → PDF Reader & Converter", group: "🎓 Theory & Tools", groupId: "theory", type: "bool" },
    { key: "extension_english_studio", tabIds: ["extension-english-studio"], label: "Extension — English Writing Studio", menuPath: "Theory & Tools → Extension → English Writing Studio", group: "🎓 Theory & Tools", groupId: "theory", type: "bool" },
    { key: "theory_scholar", tabIds: ["scholar"], label: "Scholar Search Engine", menuPath: "Research & Writing → Scholar Search", group: "📚 Research & Writing", groupId: "writing", type: "bool" },
    { key: "public_literature", tabIds: ["literature"], label: "References Library", menuPath: "Research & Writing → References", group: "📚 Research & Writing", groupId: "writing", type: "bool" },
    { key: "writing_suite", tabIds: ["manuscript"], label: "Journal Finder, Plagiarism & Diff", menuPath: "Research & Writing → Journal & Plagiarism", group: "📚 Research & Writing", groupId: "writing", type: "bool" },
    {
      key: "reports_quizzes",
      tabIds: ["weekly-report"],
      label: "Weekly Reports & Quizzes",
      menuPath: "Research & Writing → Weekly Report",
      group: "📚 Research & Writing",
      groupId: "writing",
      type: "enum",
      options: [
        { value: "none", label: "None (Locked)" },
        { value: "own", label: "Submit Own" },
        { value: "review_group", label: "Review Group" },
        { value: "assign_tasks", label: "Review & Assign" }
      ],
      publicLocked: "none"
    },
    {
      key: "editorial_desk",
      tabIds: [],
      label: "Editorial Desk / Blog Authoring",
      menuPath: "News & Articles → Editorial Desk",
      group: "🛡️ Editorial, Schedule & Governance",
      groupId: "collab_gov",
      type: "enum",
      options: [
        { value: "none", label: "None" },
        { value: "draft", label: "Draft Only" },
        { value: "publish", label: "Full Publish" }
      ],
      publicLocked: "none"
    },
    {
      key: "calendar_sync",
      tabIds: ["calendar"],
      label: "Research Calendar & Sync",
      menuPath: "News & Schedule → Calendar",
      group: "🛡️ Editorial, Schedule & Governance",
      groupId: "collab_gov",
      type: "enum",
      options: [
        { value: "none", label: "None (Locked)" },
        { value: "read", label: "Read Only" },
        { value: "write", label: "Read & Write" }
      ],
      publicOptions: [
        { value: "none", label: "None (Locked)" },
        { value: "read", label: "Read Only" }
      ]
    },
    { key: "data_export", tabIds: [], label: "Allow Export (CSV / JSON / CIF / PPTX)", menuPath: "Global Export Controls", group: "🛡️ Editorial, Schedule & Governance", groupId: "collab_gov", type: "bool", superAdminLocked: true },
    { key: "data_global_sync", tabIds: [], label: "Allow Global data.json Sync", menuPath: "Admin Cloud Sync", group: "🛡️ Editorial, Schedule & Governance", groupId: "collab_gov", type: "bool", publicLocked: false, superAdminLocked: true }
  ];

  const TAB_TO_MODULE = {
    dashboard: { permKey: "public_dashboard", label: "Dashboard Overview", desc: "Research workspace summary, quick metrics, and lab overview." },
    news: { permKey: "public_news", label: "Lam's Blog & Scientific News", desc: "Scientific discoveries, 2D materials research highlights, and newsroom articles." },
    cv: { permKey: "public_cv", label: "Academic CV", desc: "Public curriculum vitae, publications, and academic credentials." },
    "dft-theory": { permKey: "public_dft_theory", label: "DFT Theory Lectures", desc: "Interactive first-principles density functional theory curriculum and quizzes." },
    literature: { permKey: "public_literature", label: "References Library", desc: "DOI literature organizer, citation library, and Mendeley synchronization." },
    structures: { permKey: "computation_structures", label: "Crystal Structures Library (3D CIF / POSCAR)", desc: "Interactive 3D crystal viewer, symmetry analyzer, and strain structure builder." },
    castep: { permKey: "computation_castan", label: "CastAn (CASTEP Analysis)", desc: "Electronic bands, PDOS, phonon dispersion, optical spectra, and 3D charge density tools." },
    "post-data": { permKey: "computation_postdata", label: "Field & Parameter Post-Processing", desc: "Electric-field sweeps, strain sweeps, Rashba, Berry curvature, CI-NEB, and polarization analysis." },
    mae: { permKey: "computation_mae", label: "Magnetic Anisotropy Energy (MAE) Analyzer", desc: "Polar & azimuthal MAE curves, VCMA electric-field sweeps, and Bruno SOC analysis." },
    xrd: { permKey: "computation_xrd", label: "Powder XRD & Diffraction Simulator", desc: "Bragg reflection simulation, phase matching, and crystallographic peak indexing." },
    vaspan: { permKey: "computation_vaspan", label: "VaspAn (VASP DFT Input & Analysis Suite)", desc: "Interactive 3D structure engineer, reactive 4-file VASP Input Studio (INCAR, POSCAR, KPOINTS, POTCAR), pre-flight linter, and post-processing suite." },
    "vasp-tutorial": { permKey: "computation_vasp_tutorial", label: "VASP Tutorial Hub (Official Curriculum & Applied Lab Workflows)", desc: "Complete 18-chapter interactive VASP curriculum with INCAR tag reference, ready-to-run 4-file inputs, VaspAn bridge, and chapter quizzes." },
    "tight-binding": { permKey: "computation_tb", label: "Tight-Binding Suite (LCAO, Slater–Koster & Topology)", desc: "Interactive Bloch Hamiltonian solver with 12 benchmark models, custom crystal Slater–Koster builder, spin-valley fat-bands, 2D/3D BZ dispersion, and DOS/PDOS." },
    toolkit: { permKey: "theory_periodic", label: "Periodic Table & Scientific Calculator", desc: "Full 118-element scientific reference, DFT unit converters, and stoichiometry calculators." },
    "extension-pdf": { permKey: "extension_pdf", label: "PDF Reader & Converter Studio", desc: "Privacy-first client-side PDF viewer, annotator, page organizer, redaction, multi-format converter, and OCR studio." },
    "extension-english-studio": { permKey: "extension_english_studio", label: "English Writing Studio", desc: "Grammarly-grade English proofreader, Word-like rich editor with LaTeX math & symbols, and lossless Microsoft Word (.docx) round-trip reviser with native Track Changes." },
    scholar: { permKey: "theory_scholar", label: "Scholar Search Engine", desc: "Live scientific paper, scientist, topic, and journal discovery via OpenAlex & Crossref." },
    manuscript: { permKey: "writing_suite", label: "AI Journal Finder, Plagiarism Check & Compare 2 Files", desc: "Manuscript submission matcher, originality audit engine, and side-by-side document diff." },
    "weekly-report": { permKey: "reports_quizzes", label: "Weekly Reports Studio (PPTX)", desc: "16:9 SKKU DOES weekly group report composer with editable math and OriginPro graphs.", nonNone: true },
    calendar: { permKey: "calendar_sync", label: "Research Calendar & Google Sync", desc: "Research milestones, group meetings, and two-way Google Calendar synchronization.", nonNone: true }
  };

  let _previewRoleId = null;
  try {
    const savedPrev = sessionStorage.getItem(PREVIEW_ROLE_SS_KEY);
    if (savedPrev) _previewRoleId = savedPrev;
  } catch (_) {}

  function _norm(em) {
    if (typeof global.normalizeEmail === "function") return global.normalizeEmail(em);
    return String(em || "").trim().toLowerCase();
  }

  function _esc(s) {
    if (typeof global.escapeHtml === "function") return global.escapeHtml(s ?? "");
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _ownerEmail() {
    return _norm(typeof global.OWNER_GOOGLE_EMAIL === "string" ? global.OWNER_GOOGLE_EMAIL : "lamvt.skku@gmail.com");
  }

  function _rbac() {
    return global.UserRbacEngine || null;
  }

  function _getUserGroups(email) {
    const norm = _norm(email);
    if (!norm) return [];
    if (typeof global.getGroupsForUserEmail === "function") {
      try { return global.getGroupsForUserEmail(norm) || []; } catch (_) {}
    }
    const grps = (global.STATE && global.STATE.userGroups) || {};
    return Object.values(grps).filter(g => g && Array.isArray(g.members) && g.members.some(m => _norm(m) === norm));
  }

  // ---------- 2. Access Policy Persistence (data.json + localStorage) ----------

  function loadAccessPolicy() {
    const out = {
      ...DEFAULT_ACCESS_POLICY,
      publicPermissions: { ...DEFAULT_PUBLIC_PERMISSIONS }
    };
    const mergeFrom = (src) => {
      if (!src || typeof src !== "object") return;
      if (src.defaultNewUserRoleId && typeof src.defaultNewUserRoleId === "string" && src.defaultNewUserRoleId !== "super_admin") {
        out.defaultNewUserRoleId = src.defaultNewUserRoleId.trim();
      }
      if (src.defaultNewUserStatus === "Pending Approval" || src.defaultNewUserStatus === "Active") {
        out.defaultNewUserStatus = src.defaultNewUserStatus;
      }
      if (src.publicPermissions && typeof src.publicPermissions === "object") {
        const srcPub = (_rbac() && typeof _rbac().hydrateGranularPermissions === "function")
          ? _rbac().hydrateGranularPermissions(src.publicPermissions)
          : src.publicPermissions;
        Object.keys(DEFAULT_PUBLIC_PERMISSIONS).forEach(k => {
          if (srcPub[k] !== undefined) {
            out.publicPermissions[k] = srcPub[k];
          }
        });
      }
      if (Number(src.updatedAtMs) > Number(out.updatedAtMs || 0)) {
        out.updatedAtMs = Number(src.updatedAtMs);
      }
    };
    try {
      const raw = localStorage.getItem(ACCESS_POLICY_LS_KEY);
      if (raw) mergeFrom(JSON.parse(raw));
    } catch (_) {}
    if (global.STATE && global.STATE.masterData && global.STATE.masterData.access_policy) {
      // Master data overrides unless local has a newer unsynced edit
      const masterPol = global.STATE.masterData.access_policy;
      if (Number(masterPol.updatedAtMs || 0) >= Number(out.updatedAtMs || 0)) {
        mergeFrom(masterPol);
      }
    }
    // Enforce absolute Public safety invariants (Public can NEVER publish, manage users, or sync global data.json)
    out.publicPermissions.editorial_desk = "none";
    out.publicPermissions.reports_quizzes = "none";
    out.publicPermissions.data_global_sync = false;
    if (out.publicPermissions.calendar_sync === "write") {
      out.publicPermissions.calendar_sync = "read";
    }
    return out;
  }

  function saveAccessPolicy(nextPolicy, opts = {}) {
    const cur = loadAccessPolicy();
    const curTs = Number(cur.updatedAtMs || 0);
    const incomingTs = Number((nextPolicy && nextPolicy.updatedAtMs) || 0);
    // CRITICAL CDN GUARD: When ingesting remote data.json (onlyIfNewer), NEVER allow a stale
    // GitHub Pages CDN snapshot to clobber a newer local or live-GitHub-API access policy!
    if (opts.onlyIfNewer && curTs > 0 && incomingTs < curTs) {
      if (global.STATE) {
        if (!global.STATE.masterData) global.STATE.masterData = {};
        global.STATE.masterData.access_policy = cur;
      }
      return cur;
    }
    const incomingPubRaw = (nextPolicy && nextPolicy.publicPermissions) || {};
    const incomingPub = (_rbac() && typeof _rbac().hydrateGranularPermissions === "function")
      ? _rbac().hydrateGranularPermissions(incomingPubRaw)
      : incomingPubRaw;
    const rawDefRole = (nextPolicy && nextPolicy.defaultNewUserRoleId) || cur.defaultNewUserRoleId || "guest";
    const safeDefRole = (rawDefRole && rawDefRole !== "super_admin") ? String(rawDefRole).trim() : "guest";
    const merged = {
      ...cur,
      ...(nextPolicy && typeof nextPolicy === "object" ? nextPolicy : {}),
      defaultNewUserRoleId: safeDefRole,
      publicPermissions: {
        ...DEFAULT_PUBLIC_PERMISSIONS,
        ...(opts.onlyIfNewer ? {} : (cur.publicPermissions || {})),
        ...incomingPub
      },
      updatedAtMs: opts.preserveTimestamp && incomingTs ? incomingTs : Date.now()
    };
    merged.publicPermissions.editorial_desk = "none";
    merged.publicPermissions.reports_quizzes = "none";
    merged.publicPermissions.data_global_sync = false;
    if (merged.publicPermissions.calendar_sync === "write") {
      merged.publicPermissions.calendar_sync = "read";
    }
    if (global.STATE) {
      if (!global.STATE.masterData) global.STATE.masterData = {};
      global.STATE.masterData.access_policy = merged;
    }
    try { localStorage.setItem(ACCESS_POLICY_LS_KEY, JSON.stringify(merged)); } catch (_) {}
    if (!opts.silent) {
      const rbac = _rbac();
      if (rbac) {
        rbac.markUnsynced(opts.reason || "Updated Public Access Policy");
        rbac.appendAdminAuditLog({
          category: "Access Policy",
          action: "Updated Access Policy",
          detail: opts.reason || "Updated Public (Not Signed In) & onboarding access policy."
        });
      }
      if (typeof global.saveStaticDb === "function") {
        global.saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
      }
      applyAccessControlToUi();
    }
    return merged;
  }

  function resetPublicAccessPolicyToDefault() {
    return saveAccessPolicy(
      {
        defaultNewUserRoleId: "guest",
        defaultNewUserStatus: "Active",
        publicPermissions: { ...DEFAULT_PUBLIC_PERMISSIONS }
      },
      { reason: "Reset Public Access Policy to safe defaults" }
    );
  }

  function getDefaultNewUserStatus() {
    const pol = loadAccessPolicy();
    return pol.defaultNewUserStatus === "Pending Approval" ? "Pending Approval" : "Active";
  }

  function getDefaultNewUserRole() {
    const pol = loadAccessPolicy();
    const rbac = _rbac();
    const allRoles = rbac ? rbac.getAllRoles() : {};
    const wanted = String(pol.defaultNewUserRoleId || "guest").trim();
    if (wanted && wanted !== "super_admin" && allRoles[wanted]) {
      return allRoles[wanted];
    }
    return allRoles.guest || { id: "guest", label: "Guest / Visiting Collaborator", shortLabel: "Guest" };
  }

  // ---------- 3. Guest Role Upgrade Requests Store ----------

  function loadRoleUpgradeRequests() {
    const byId = new Map();
    const ingest = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach(r => {
        if (!r || !r.id) return;
        const prev = byId.get(String(r.id));
        if (!prev || Number(r.updatedAtMs || r.createdAtMs || 0) >= Number(prev.updatedAtMs || prev.createdAtMs || 0)) {
          byId.set(String(r.id), { ...r });
        }
      });
    };
    try {
      const raw = localStorage.getItem(UPGRADE_REQS_LS_KEY);
      if (raw) ingest(JSON.parse(raw));
    } catch (_) {}
    if (global.STATE && global.STATE.masterData && Array.isArray(global.STATE.masterData.role_upgrade_requests)) {
      ingest(global.STATE.masterData.role_upgrade_requests);
    }
    return Array.from(byId.values()).sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
  }

  function saveRoleUpgradeRequests(list) {
    const clean = Array.isArray(list) ? list.slice(0, 150) : [];
    if (global.STATE) {
      if (!global.STATE.masterData) global.STATE.masterData = {};
      global.STATE.masterData.role_upgrade_requests = clean;
    }
    try { localStorage.setItem(UPGRADE_REQS_LS_KEY, JSON.stringify(clean)); } catch (_) {}
    return clean;
  }

  async function submitRoleUpgradeRequest(requestedRoleId = "phd_student", note = "", triggerModule = "") {
    const ctx = getEffectiveAccessContext();
    if (!ctx.isLoggedIn || ctx.isRealAdmin) {
      if (typeof global.showToast === "function") {
        global.showToast("Sign in with a personal user account to submit a role upgrade request.", "info");
      }
      return null;
    }
    const rbac = _rbac();
    const allRoles = rbac ? rbac.getAllRoles() : {};
    const safeRoleId = (requestedRoleId && allRoles[requestedRoleId] && requestedRoleId !== "super_admin")
      ? requestedRoleId
      : "phd_student";
    const targetRoleLabel = allRoles[safeRoleId] ? allRoles[safeRoleId].label : safeRoleId;
    const nowStr = typeof global.getGmt9NowStr === "function" ? global.getGmt9NowStr() : new Date().toISOString();
    const nowMs = Date.now();
    const list = loadRoleUpgradeRequests();
    const normEm = _norm(ctx.email);

    // Replace existing pending request for the same user so inbox stays clean
    const existingIdx = list.findIndex(r => _norm(r.email) === normEm && r.status === "Pending");
    const rec = {
      id: existingIdx >= 0 ? list[existingIdx].id : `upg_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      email: normEm,
      name: (ctx.user && ctx.user.name) || (global.STATE?.auth?.name) || normEm,
      currentRoleId: ctx.role ? ctx.role.id : "guest",
      currentRoleLabel: ctx.role ? ctx.role.label : "Guest",
      requestedRoleId: safeRoleId,
      requestedRoleLabel: targetRoleLabel,
      note: String(note || "").trim().slice(0, 280),
      triggerModule: String(triggerModule || "").trim(),
      status: "Pending",
      createdAt: nowStr,
      createdAtMs: nowMs,
      updatedAtMs: nowMs
    };
    if (existingIdx >= 0) list[existingIdx] = rec;
    else list.unshift(rec);

    saveRoleUpgradeRequests(list);
    if (typeof global.recordUserActivity === "function") {
      global.recordUserActivity("Account", "Requested Role Upgrade", `Requested ${targetRoleLabel}${rec.note ? ` — ${rec.note}` : ""}`);
    }
    if (typeof global.saveStaticDb === "function") {
      global.saveStaticDb({ skipCloudPush: true });
    }
    if (typeof global.syncDatabaseToCloudInstant === "function") {
      global.syncDatabaseToCloudInstant(`Role Upgrade Request (${normEm} -> ${targetRoleLabel})`, true);
    }
    if (typeof global.showToast === "function") {
      global.showToast(`📨 Role upgrade request to "${targetRoleLabel}" sent to the Lab Administrator!`, "success");
    }
    return rec;
  }

  function resolveRoleUpgradeRequest(reqId, decision = "Approved") {
    const rbac = _rbac();
    if (!isRealStrictAdmin()) return false;
    const list = loadRoleUpgradeRequests();
    const req = list.find(r => String(r.id) === String(reqId));
    if (!req) return false;
    const nowStr = typeof global.getGmt9NowStr === "function" ? global.getGmt9NowStr() : new Date().toISOString();
    req.status = decision === "Approved" ? "Approved" : "Dismissed";
    req.resolvedAt = nowStr;
    req.updatedAtMs = Date.now();
    saveRoleUpgradeRequests(list);

    if (decision === "Approved" && global.STATE && global.STATE.usersRegistry) {
      const normEm = _norm(req.email);
      const u = global.STATE.usersRegistry[normEm];
      const targetRole = rbac ? rbac.getAllRoles()[req.requestedRoleId] : null;
      if (u && targetRole && targetRole.id !== "super_admin") {
        u.roleId = targetRole.id;
        u.academicRole = targetRole.label;
        u.status = "Active";
        u.updatedAtMs = Date.now();
        u.lastUpdatedAt = nowStr;
        if (typeof global.persistUsersRegistryLocal === "function") global.persistUsersRegistryLocal();
        rbac.markUnsynced(`Approved upgrade: ${u.name} → ${targetRole.label}`);
        rbac.appendAdminAuditLog({
          category: "RBAC",
          action: "Approved Role Upgrade Request",
          target: normEm,
          detail: `Upgraded ${u.name} from ${req.currentRoleLabel} to ${targetRole.label}.`
        });
      }
    } else if (rbac) {
      rbac.markUnsynced(`Dismissed upgrade request (${req.email})`);
    }
    if (typeof global.saveStaticDb === "function") {
      global.saveStaticDb({ skipCloudPush: true, skipUserWorkspaceSync: true });
    }
    if (typeof global.renderAdminUsersDirectory === "function") global.renderAdminUsersDirectory();
    if (typeof global.syncDatabaseToCloudInstant === "function") {
      global.syncDatabaseToCloudInstant(`Resolve Role Upgrade (${req.email}: ${req.status})`, true);
    }
    if (typeof global.showToast === "function") {
      global.showToast(
        decision === "Approved"
          ? `✅ Approved! ${req.name} upgraded to ${req.requestedRoleLabel}.`
          : `Dismissed role upgrade request from ${req.name}.`,
        decision === "Approved" ? "success" : "info"
      );
    }
    return true;
  }

  // ---------- 4. Admin "Preview As Role" State ----------

  function isRealStrictAdmin() {
    const st = global.STATE;
    return Boolean(st && st.auth && st.auth.isLoggedIn && st.auth.isAdmin && _norm(st.auth.email) === _ownerEmail());
  }

  function getPreviewRoleId() {
    if (!isRealStrictAdmin()) return null;
    return _previewRoleId || null;
  }

  function setPreviewRole(roleId) {
    if (!isRealStrictAdmin()) {
      _previewRoleId = null;
      return;
    }
    const clean = (roleId && roleId !== "admin" && roleId !== "normal") ? String(roleId).trim() : null;
    _previewRoleId = clean;
    try {
      if (clean) sessionStorage.setItem(PREVIEW_ROLE_SS_KEY, clean);
      else sessionStorage.removeItem(PREVIEW_ROLE_SS_KEY);
    } catch (_) {}

    // Exiting Live View user preview if switching to role preview
    if (clean && global.STATE && global.STATE.adminPreviewUserEmail) {
      global.STATE.adminPreviewUserEmail = null;
    }

    applyAccessControlToUi();
    if (typeof global.renderNewsTab === "function") global.renderNewsTab({ skipViewsFetch: true });
    if (typeof global.renderAuthHeader === "function") global.renderAuthHeader();
    if (typeof global.renderWorkspaceBanner === "function") global.renderWorkspaceBanner();
    if (typeof global.renderDftTheoryTab === "function" && document.getElementById("tab-dft-theory")?.classList.contains("active")) {
      global.renderDftTheoryTab(undefined, true);
    }

    // If the currently active tab is restricted under the previewed role, render the Access Gate immediately!
    const activePane = document.querySelector(".tab-pane.active");
    const curTabId = activePane ? activePane.id.replace("tab-", "") : null;
    if (curTabId && curTabId !== "rbac-access-gate" && !canAccessModule(curTabId)) {
      renderAccessGateForTab(curTabId);
    } else if (!activePane && document.getElementById("rbac-access-gate-pane")?.classList.contains("active")) {
      const gateTab = document.getElementById("rbac-access-gate-pane")?.dataset?.blockedTab;
      if (gateTab && canAccessModule(gateTab) && typeof global.switchTab === "function") {
        hideAccessGate();
        global.switchTab(gateTab, null, { skipUrlSync: true });
      }
    }

    if (typeof global.showToast === "function") {
      if (!clean) {
        global.showToast("🔓 Exited Role Preview — returned to Super Admin view.", "success");
      } else {
        const lbl = clean === "public"
          ? "Public (Not Signed In)"
          : (_rbac()?.getAllRoles()[clean]?.label || clean);
        global.showToast(`👁️ Now previewing site as "${lbl}".`, "info");
      }
    }
  }

  function clearPreviewRoleSilent() {
    _previewRoleId = null;
    try { sessionStorage.removeItem(PREVIEW_ROLE_SS_KEY); } catch (_) {}
  }

  // ---------- 5. Core Single Source of Truth Evaluator ----------

  function getEffectiveAccessContext(currentUser = undefined, liveViewUser = undefined, previewRole = undefined, accessPolicy = undefined) {
    const rbac = _rbac();
    const policy = accessPolicy || loadAccessPolicy();
    const st = global.STATE || {};
    const auth = st.auth || {};
    const realAdmin = Boolean(auth.isLoggedIn && auth.isAdmin && _norm(auth.email) === _ownerEmail());
    const effPreviewRole = previewRole !== undefined ? previewRole : (realAdmin ? _previewRoleId : null);
    const effLiveEmail = liveViewUser !== undefined
      ? (typeof liveViewUser === "string" ? _norm(liveViewUser) : _norm(liveViewUser?.email))
      : (realAdmin && !effPreviewRole ? _norm(st.adminPreviewUserEmail) : "");

    const allRoles = rbac ? rbac.getAllRoles() : {};
    const saRole = allRoles.super_admin || {
      id: "super_admin",
      label: "Super Admin",
      shortLabel: "Super Admin",
      color: "rose",
      rank: 100,
      permissions: {
        public_dashboard: true, public_news: true, public_cv: true,
        public_dft_theory: true, public_literature: true,
        computation_xrd: true, computation_castan: true, computation_postdata: true,
        computation_mae: true, computation_vaspan: true, computation_vasp_tutorial: true, computation_tb: true,
        computation_structures: true,
        theory_periodic: true, extension_pdf: true, extension_english_studio: true, theory_scholar: true, writing_suite: true,
        editorial_desk: "publish", calendar_sync: "write", reports_quizzes: "assign_tasks",
        data_export: true, data_global_sync: true
      }
    };

    const buildPublicContext = (opts = {}) => ({
      tier: "public",
      isLoggedIn: Boolean(opts.isLoggedIn),
      isAdmin: false,
      isRealAdmin: realAdmin,
      isPreviewingRole: Boolean(opts.isPreviewingRole),
      previewRoleId: opts.previewRoleId || null,
      isLiveView: Boolean(opts.isLiveView),
      statusRestricted: Boolean(opts.statusRestricted),
      statusBannerMessage: opts.statusBannerMessage || "",
      email: opts.email || "",
      user: opts.user || null,
      groups: opts.groups || [],
      role: opts.role || {
        id: "public",
        label: "Public (Not Signed In)",
        shortLabel: "Public",
        color: "slate",
        rank: 0
      },
      effective: { ...DEFAULT_PUBLIC_PERMISSIONS, ...(policy.publicPermissions || {}) },
      sources: {},
      overrideCount: 0,
      policy
    });

    // Mode A: Admin Preview As Role
    if (realAdmin && effPreviewRole) {
      if (effPreviewRole === "public") {
        return buildPublicContext({ isLoggedIn: false, isPreviewingRole: true, previewRoleId: "public" });
      }
      const targetRole = allRoles[effPreviewRole] || allRoles.guest;
      if (targetRole) {
        const eff = {
          public_dashboard: true,
          public_news: true,
          public_cv: true,
          ...(targetRole.permissions || {})
        };
        return {
          tier: targetRole.id === "guest" ? "guest" : "role",
          isLoggedIn: true,
          isAdmin: targetRole.id === "super_admin",
          isRealAdmin: true,
          isPreviewingRole: true,
          previewRoleId: targetRole.id,
          isLiveView: false,
          statusRestricted: false,
          statusBannerMessage: "",
          email: `preview+${targetRole.id}@skku.edu`,
          user: { name: `Preview (${targetRole.label})`, email: `preview+${targetRole.id}@skku.edu`, roleId: targetRole.id, status: "Active" },
          groups: [],
          role: targetRole,
          effective: eff,
          sources: {},
          overrideCount: 0,
          policy
        };
      }
    }

    // Mode B: Admin Live View of a specific user account
    if (realAdmin && effLiveEmail) {
      const targetUser = (typeof liveViewUser === "object" && liveViewUser)
        ? liveViewUser
        : (st.usersRegistry && st.usersRegistry[effLiveEmail]);
      if (targetUser) {
        const stChk = rbac ? rbac.checkLoginAllowed(targetUser) : { allowed: true };
        if (!stChk.allowed) {
          return buildPublicContext({
            isLoggedIn: true,
            isLiveView: true,
            statusRestricted: true,
            statusBannerMessage: stChk.message,
            email: effLiveEmail,
            user: targetUser,
            role: rbac ? rbac.resolveUserRole(targetUser) : null
          });
        }
        const groups = _getUserGroups(effLiveEmail);
        const ev = rbac ? rbac.evaluateUserPermissions(targetUser, groups) : { role: allRoles.guest, effective: {}, sources: {}, overrideCount: 0 };
        return {
          tier: ev.role.id === "guest" ? "guest" : "role",
          isLoggedIn: true,
          isAdmin: ev.role.id === "super_admin",
          isRealAdmin: true,
          isPreviewingRole: false,
          previewRoleId: null,
          isLiveView: true,
          statusRestricted: false,
          statusBannerMessage: "",
          email: effLiveEmail,
          user: targetUser,
          groups,
          role: ev.role,
          effective: {
            public_dashboard: true,
            public_news: true,
            public_cv: true,
            ...ev.effective
          },
          sources: ev.sources,
          overrideCount: ev.overrideCount,
          policy
        };
      }
    }

    // Mode C: Super Admin Normal Mode (Protected: NEVER downgraded)
    if (realAdmin && currentUser === undefined) {
      return {
        tier: "admin",
        isLoggedIn: true,
        isAdmin: true,
        isRealAdmin: true,
        isPreviewingRole: false,
        previewRoleId: null,
        isLiveView: false,
        statusRestricted: false,
        statusBannerMessage: "",
        email: _ownerEmail(),
        user: null,
        groups: [],
        role: saRole,
        effective: {
          public_dashboard: true,
          public_news: true,
          public_cv: true,
          public_dft_theory: true,
          public_literature: true,
          ...saRole.permissions,
          data_export: true,
          data_global_sync: true
        },
        sources: {},
        overrideCount: 0,
        policy
      };
    }

    // Mode D: Explicitly passed user or logged-in personal user
    const activeUser = currentUser !== undefined
      ? currentUser
      : (auth.isLoggedIn
          ? ((st.usersRegistry && st.usersRegistry[_norm(auth.email)]) || {
              email: _norm(auth.email),
              name: auth.name || "Guest User",
              affiliation: auth.affiliation || "",
              roleId: "guest",
              academicRole: auth.academicRole || "Guest / Visiting Collaborator",
              status: "Active"
            })
          : null);

    // Resolution Step 1: Not Signed In -> Public Tier
    if (!activeUser || (!auth.isLoggedIn && currentUser === undefined)) {
      return buildPublicContext({ isLoggedIn: false });
    }

    const uEmail = _norm(activeUser.email);
    // Super Admin Protection even when evaluated via activeUser
    if (uEmail === _ownerEmail() || activeUser.roleId === "super_admin") {
      return {
        tier: "admin",
        isLoggedIn: true,
        isAdmin: true,
        isRealAdmin: realAdmin,
        isPreviewingRole: false,
        previewRoleId: null,
        isLiveView: false,
        statusRestricted: false,
        statusBannerMessage: "",
        email: uEmail,
        user: activeUser,
        groups: [],
        role: saRole,
        effective: {
          public_dashboard: true,
          public_news: true,
          public_cv: true,
          public_dft_theory: true,
          public_literature: true,
          ...saRole.permissions,
          data_export: true,
          data_global_sync: true
        },
        sources: {},
        overrideCount: 0,
        policy
      };
    }

    // Resolution Step 2: Suspended / Expired / Pending / Archived -> Restrict to Public Tier + Notice Banner
    const statusCheck = rbac ? rbac.checkLoginAllowed(activeUser) : { allowed: true };
    if (!statusCheck.allowed) {
      return buildPublicContext({
        isLoggedIn: true,
        statusRestricted: true,
        statusBannerMessage: statusCheck.message,
        email: uEmail,
        user: activeUser,
        role: rbac ? rbac.resolveUserRole(activeUser) : null
      });
    }

    // Resolution Step 3: Active Signed-In User -> Existing Role + Group Inheritance + User Overrides
    const groups = _getUserGroups(uEmail);
    const ev = rbac
      ? rbac.evaluateUserPermissions(activeUser, groups)
      : { role: allRoles.guest, effective: {}, sources: {}, overrideCount: 0 };

    return {
      tier: ev.role.id === "guest" ? "guest" : "role",
      isLoggedIn: true,
      isAdmin: false,
      isRealAdmin: false,
      isPreviewingRole: false,
      previewRoleId: null,
      isLiveView: false,
      statusRestricted: false,
      statusBannerMessage: "",
      email: uEmail,
      user: activeUser,
      groups,
      role: ev.role,
      effective: {
        public_dashboard: true,
        public_news: true,
        public_cv: true,
        ...ev.effective
      },
      sources: ev.sources,
      overrideCount: ev.overrideCount,
      policy
    };
  }

  // ---------- 6. Module & Action Guards ----------

  function canAccessModule(moduleKey, ctxOverride = null) {
    const ctx = ctxOverride || getEffectiveAccessContext();
    const k = String(moduleKey || "").trim();
    if (!k) return true;
    if (ctx.isAdmin && !ctx.isPreviewingRole && !ctx.isLiveView) return true;

    // Special governance & sub-module keys
    if (k === "users" || k === "admin.manageUsers") {
      return Boolean(ctx.isAdmin && !ctx.isPreviewingRole && !ctx.isLiveView);
    }
    if (k === "global_sync" || k === "data_global_sync") {
      return Boolean(ctx.effective.data_global_sync);
    }
    if (k === "editorial_desk" || k === "editorial") {
      return ctx.effective.editorial_desk === "draft" || ctx.effective.editorial_desk === "publish";
    }
    if (k === "manuscript.finder" || k === "manuscript.plagiarism" || k === "manuscript.diff") {
      return Boolean(ctx.effective.writing_suite);
    }
    if (k === "scholar.personalLibrary") {
      return Boolean(ctx.isLoggedIn && !ctx.statusRestricted && ctx.effective.theory_scholar);
    }

    // Tab ID lookup
    const tabRule = TAB_TO_MODULE[k];
    if (tabRule) {
      const val = ctx.effective[tabRule.permKey];
      return tabRule.nonNone ? (String(val || "none") !== "none") : Boolean(val);
    }

    // Direct permission key lookup
    if (Object.prototype.hasOwnProperty.call(ctx.effective, k)) {
      const val = ctx.effective[k];
      return typeof val === "string" ? (val !== "none") : Boolean(val);
    }

    return true;
  }

  function canPerformAction(actionKey, ctxOverride = null) {
    const ctx = ctxOverride || getEffectiveAccessContext();
    const a = String(actionKey || "").trim();
    switch (a) {
      case "calendar.read":
        return ctx.effective.calendar_sync === "read" || ctx.effective.calendar_sync === "write";
      case "calendar.write":
        return ctx.isLoggedIn && !ctx.statusRestricted && ctx.effective.calendar_sync === "write";
      case "editorial.draft":
        return ctx.isLoggedIn && !ctx.statusRestricted && (ctx.effective.editorial_desk === "draft" || ctx.effective.editorial_desk === "publish");
      case "editorial.publish":
        return ctx.isLoggedIn && !ctx.statusRestricted && ctx.effective.editorial_desk === "publish";
      case "data.export":
        return Boolean(ctx.effective.data_export);
      case "data.syncGlobal":
        return Boolean(ctx.isLoggedIn && !ctx.statusRestricted && ctx.effective.data_global_sync);
      case "admin.manageUsers":
        return Boolean(ctx.isAdmin && !ctx.isPreviewingRole && !ctx.isLiveView);
      case "admin.previewRole":
        return isRealStrictAdmin();
      case "reports.submitOwn":
        return ctx.isLoggedIn && !ctx.statusRestricted && String(ctx.effective.reports_quizzes || "none") !== "none";
      case "reports.reviewGroup":
        return ctx.isLoggedIn && !ctx.statusRestricted && (ctx.effective.reports_quizzes === "review_group" || ctx.effective.reports_quizzes === "assign_tasks");
      case "reports.assignTasks":
        return ctx.isLoggedIn && !ctx.statusRestricted && ctx.effective.reports_quizzes === "assign_tasks";
      case "scholar.personalLibrary":
        return ctx.isLoggedIn && !ctx.statusRestricted && Boolean(ctx.effective.theory_scholar);
      default:
        return canAccessModule(a, ctx);
    }
  }

  function getDefaultPublicLandingTab(ctxOverride = null) {
    const ctx = ctxOverride || getEffectiveAccessContext();
    if (canAccessModule("dashboard", ctx)) return "dashboard";
    if (canAccessModule("news", ctx)) return "news";
    if (canAccessModule("cv", ctx)) return "cv";
    // Fallback to any permitted tab
    const anyTab = Object.keys(TAB_TO_MODULE).find(t => canAccessModule(t, ctx));
    return anyTab || "news";
  }

  // ---------- 7. Branded Access Gate Renderer (Zero-Flash Route Protection) ----------

  function hideAccessGate() {
    const gate = document.getElementById("rbac-access-gate-pane");
    if (gate) {
      gate.classList.remove("active");
      gate.style.display = "none";
      gate.dataset.blockedTab = "";
    }
  }

  function renderAccessGateForTab(tabId) {
    if (typeof window.clearBootTabOverride === "function") window.clearBootTabOverride();
    const ctx = getEffectiveAccessContext();
    const meta = TAB_TO_MODULE[tabId] || { label: tabId, desc: "This scientific research module requires authorized account access." };
    const gate = document.getElementById("rbac-access-gate-pane");
    if (!gate) return false;

    // Hide every real tab pane immediately so restricted DOM NEVER renders or flashes
    document.querySelectorAll(".tab-pane").forEach(p => p.classList.remove("active"));
    document.querySelectorAll(".nav-btn, .nav-drop-item, .nav-drop-subtrigger").forEach(b => b.classList.remove("active"));

    const homeTab = getDefaultPublicLandingTab(ctx);
    const homeLabel = homeTab === "news" ? "Lam's Blog" : (homeTab === "cv" ? "Academic CV" : "Public Home");
    const rbac = _rbac();
    const allRoles = rbac ? rbac.getRolesList().filter(r => r.id !== "super_admin" && r.id !== "guest") : [];

    if (!ctx.isLoggedIn || ctx.tier === "public") {
      gate.innerHTML = `
        <div class="rbac-gate-card">
          <div class="rbac-gate-icon">🔒</div>
          <div class="rbac-gate-eyebrow">SIGN IN REQUIRED</div>
          <h2 class="rbac-gate-title">${_esc(meta.label)}</h2>
          <p class="rbac-gate-desc">
            ${_esc(meta.desc)}<br />
            This research tool is restricted in <strong>Public (Not Signed In)</strong> mode. Sign in with your Google or Email account to access your personal workspace.
          </p>
          ${ctx.statusRestricted && ctx.statusBannerMessage ? `
            <div class="rbac-gate-alert">${_esc(ctx.statusBannerMessage)}</div>
          ` : ""}
          <div class="rbac-gate-actions">
            ${!ctx.isLoggedIn ? `
              <button type="button" class="btn btn-primary" onclick="openAuthModal('signin')">🔑 Sign In with Google / Email</button>
              <button type="button" class="btn btn-outline" onclick="openAuthModal('register')">✨ Create Account</button>
            ` : ""}
            <button type="button" class="btn btn-outline" onclick="AccessControl.goToPublicHome()">🏠 Go to ${_esc(homeLabel)}</button>
          </div>
        </div>
      `;
    } else {
      const roleLbl = ctx.role ? ctx.role.label : "Guest";
      const roleColor = ctx.role ? (ctx.role.color || "slate") : "slate";
      const existingPending = loadRoleUpgradeRequests().find(r => _norm(r.email) === _norm(ctx.email) && r.status === "Pending");
      gate.innerHTML = `
        <div class="rbac-gate-card">
          <div class="rbac-gate-icon">🛡️</div>
          <div class="rbac-gate-eyebrow">MODULE RESTRICTED FOR YOUR ROLE</div>
          <h2 class="rbac-gate-title">${_esc(meta.label)}</h2>
          <p class="rbac-gate-desc">
            Your account is currently assigned the <span class="badge badge-${_esc(roleColor)}" style="font-size:11.5px; vertical-align:middle;">${_esc(roleLbl)}</span> role, which does not include access to <strong>${_esc(meta.label)}</strong>.
          </p>
          ${existingPending ? `
            <div class="rbac-gate-pending-box">
              ⏳ <strong>Upgrade Request Pending:</strong> Requested <strong>${_esc(existingPending.requestedRoleLabel)}</strong> on ${_esc((existingPending.createdAt || "").slice(0, 16))}. Your Lab Administrator has been notified.
            </div>
          ` : (!ctx.isPreviewingRole ? `
            <div class="rbac-gate-upgrade-box">
              <div style="font-size:12.5px; font-weight:700; color:var(--text-main); margin-bottom:6px;">📨 Request Role Upgrade from Lab Administrator</div>
              <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                <select id="rbac-gate-req-role" class="aum-select" style="flex:1; min-width:170px;">
                  ${allRoles.map(r => `<option value="${_esc(r.id)}" ${r.id === "phd_student" ? "selected" : ""}>Request: ${_esc(r.label)}</option>`).join("")}
                </select>
                <input type="text" id="rbac-gate-req-note" placeholder="Optional short reason (e.g. SKKU lab member, DFT project)..."
                  style="flex:2; min-width:200px; padding:6px 10px; border:1px solid var(--border-color); border-radius:7px; font-size:12.5px;" />
                <button type="button" class="btn btn-primary btn-sm" onclick="AccessControl.submitGateUpgradeRequest('${_esc(tabId)}')">📨 Request Access</button>
              </div>
            </div>
          ` : `
            <div class="rbac-gate-pending-box">
              👁️ <strong>Admin Preview Active:</strong> This is the exact restricted view a <strong>${_esc(roleLbl)}</strong> user sees when opening <code>?tab=${_esc(tabId)}</code>.
            </div>
          `)}
          <div class="rbac-gate-actions">
            <button type="button" class="btn btn-primary" onclick="AccessControl.goToPublicHome()">↩ Back to Allowed Workspace</button>
            ${!ctx.isPreviewingRole ? `<button type="button" class="btn btn-outline" onclick="openUserAccountModal('permissions')">🛡️ View My Permissions</button>` : `<button type="button" class="btn btn-outline" onclick="AccessControl.setPreviewRole(null)">✕ Exit Role Preview</button>`}
          </div>
        </div>
      `;
    }

    gate.dataset.blockedTab = tabId;
    gate.style.display = "block";
    gate.classList.add("active");
    return true;
  }

  function submitGateUpgradeRequest(tabId = "") {
    const roleSel = document.getElementById("rbac-gate-req-role");
    const noteEl = document.getElementById("rbac-gate-req-note");
    const targetRole = roleSel ? roleSel.value : "phd_student";
    const note = noteEl ? noteEl.value : "";
    submitRoleUpgradeRequest(targetRole, note, tabId).then(() => {
      if (tabId) renderAccessGateForTab(tabId);
    });
  }

  function goToPublicHome() {
    hideAccessGate();
    const target = getDefaultPublicLandingTab();
    if (typeof global.switchTab === "function") {
      global.switchTab(target, null, { replaceUrl: true });
    }
  }

  // ---------- 8. Dynamic Navbar, Admin Header & Preview-As DOM Controller ----------

  function _renderAdminPreviewControls(ctx) {
    const realAdmin = isRealStrictAdmin();
    const rbac = _rbac();
    const roles = rbac ? rbac.getRolesList().filter(r => r.id !== "super_admin") : [];
    const curVal = _previewRoleId || "normal";
    const optsHtml = [
      `<option value="normal"${curVal === "normal" ? " selected" : ""}>Admin (Normal)</option>`,
      `<option value="public"${curVal === "public" ? " selected" : ""}>🌐 Public (Visitor)</option>`,
      ...roles.map(r => `<option value="${_esc(r.id)}"${curVal === r.id ? " selected" : ""}>🎭 ${_esc(r.shortLabel || r.label)}</option>`)
    ].join("");

    // 1) Compact Header Switcher inside Admin Account Dropdown (visible ONLY to real Admin)
    const hdrWrap = document.getElementById("header-admin-preview-wrap");
    const hdrSel = document.getElementById("header-admin-preview-select");
    if (hdrWrap) {
      hdrWrap.style.display = realAdmin ? "inline-flex" : "none";
    }
    if (hdrSel && realAdmin) {
      if (hdrSel.dataset.sig !== optsHtml) {
        hdrSel.innerHTML = optsHtml;
        hdrSel.dataset.sig = optsHtml;
      }
      hdrSel.value = curVal;
    }

    // 2) Prominent Top Preview Banner when Admin is previewing a role (includes inline role switcher!)
    const banner = document.getElementById("rbac-preview-role-banner");
    if (banner) {
      if (realAdmin && _previewRoleId) {
        const lbl = _previewRoleId === "public"
          ? "Public (Not Signed In)"
          : (_rbac()?.getAllRoles()[_previewRoleId]?.label || _previewRoleId);
        banner.style.display = "flex";
        banner.innerHTML = `
          <div>
            👁️ <strong>Previewing site as <span class="badge badge-amber" style="font-size:11px; margin:0 3px;">${_esc(lbl)}</span></strong> — Navbar, tools, Blog/Editorial Desk, Calendar, and route guards reflect this role live.
          </div>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <select class="aum-select" style="width:auto; min-width:142px; font-size:11.6px; padding:4px 8px; background:#fff;"
              onchange="AccessControl.setPreviewRole(this.value)" title="Switch preview role live">
              ${optsHtml}
            </select>
            <button type="button" class="btn btn-outline btn-sm" style="background:#fff;" onclick="AccessControl.setPreviewRole(null); openAumCustomRolesModal(null, 'matrix');">⚙️ Role Control</button>
            <button type="button" class="btn btn-primary btn-sm" style="background:#b45309; border-color:#b45309;" onclick="AccessControl.setPreviewRole(null)">✕ Exit Preview</button>
          </div>
        `;
      } else {
        banner.style.display = "none";
        banner.innerHTML = "";
      }
    }

    // 3) Account Status Restricted Banner (Suspended / Expired / Pending)
    const stBanner = document.getElementById("rbac-status-notice-banner");
    if (stBanner) {
      if (ctx.statusRestricted && ctx.statusBannerMessage) {
        stBanner.style.display = "flex";
        stBanner.innerHTML = `
          <div>⚠️ <strong>Account Restricted (Public Access Only):</strong> ${_esc(ctx.statusBannerMessage)}</div>
          <button type="button" class="btn btn-outline btn-sm" onclick="signOutUser()">🚪 Log Out</button>
        `;
      } else {
        stBanner.style.display = "none";
        stBanner.innerHTML = "";
      }
    }
  }

  function syncDynamicNavTabsIntoCatalog() {
    if (typeof document === "undefined") return 0;
    const nav = document.getElementById("main-horizontal-nav");
    if (!nav) return 0;
    const rbac = _rbac();
    let added = 0;
    nav.querySelectorAll("[data-tab]").forEach(el => {
      const tabId = String(el.getAttribute("data-tab") || "").trim();
      if (!tabId || TAB_TO_MODULE[tabId]) return;
      const permKey = `tab_${tabId.replace(/[^a-z0-9]+/gi, "_").toLowerCase()}`;
      const titleEl = el.querySelector(".nav-drop-title");
      const rawTitle = (titleEl ? titleEl.textContent : el.textContent || tabId).replace(/\s+/g, " ").trim();
      const descEl = el.querySelector(".nav-drop-desc");
      const rawDesc = descEl ? descEl.textContent.replace(/\s+/g, " ").trim() : `Access to ${rawTitle} module.`;
      const parentDd = el.closest(".nav-dropdown");
      const groupKey = parentDd ? String(parentDd.getAttribute("data-group") || "extra") : "extra";
      const groupMap = {
        computation: { groupId: "vasp_tb", group: "⚛️ Computation — VASP & Tight-Binding" },
        "theory-tools": { groupId: "theory", group: "🎓 Theory & Tools" },
        research: { groupId: "writing", group: "📚 Research & Writing" },
        updates: { groupId: "collab_gov", group: "🛡️ Editorial, Schedule & Governance" }
      };
      const grpInfo = groupMap[groupKey] || { groupId: "extra", group: "✨ Additional Modules" };

      TAB_TO_MODULE[tabId] = { permKey, label: rawTitle, desc: rawDesc };
      if (!MODULE_CATALOG.some(m => m.key === permKey)) {
        MODULE_CATALOG.push({
          key: permKey,
          tabIds: [tabId],
          label: rawTitle,
          menuPath: rawTitle,
          group: grpInfo.group,
          groupId: grpInfo.groupId,
          type: "bool"
        });
      }
      if (!Object.prototype.hasOwnProperty.call(DEFAULT_PUBLIC_PERMISSIONS, permKey)) {
        DEFAULT_PUBLIC_PERMISSIONS[permKey] = false;
      }
      if (rbac) {
        if (!rbac.ALL_PERMISSION_KEYS.includes(permKey)) {
          rbac.ALL_PERMISSION_KEYS.push(permKey);
        }
        let targetPg = rbac.PERMISSION_GROUPS.find(g => g.groupId === grpInfo.groupId);
        if (!targetPg) {
          targetPg = { groupId: grpInfo.groupId, label: grpInfo.group.replace(/^[^\s]+\s*/, ""), icon: "✨", items: [] };
          rbac.PERMISSION_GROUPS.push(targetPg);
        }
        if (!targetPg.items.some(i => i.key === permKey)) {
          targetPg.items.push({ key: permKey, label: rawTitle, menuPath: rawTitle, type: "bool", desc: rawDesc });
        }
        if (rbac.TAB_PERMISSION_MAP && !rbac.TAB_PERMISSION_MAP[tabId]) {
          rbac.TAB_PERMISSION_MAP[tabId] = { key: permKey, label: rawTitle };
        }
        Object.entries(rbac.BUILTIN_ROLES || {}).forEach(([rid, rObj]) => {
          if (rObj && rObj.permissions && rObj.permissions[permKey] === undefined) {
            rObj.permissions[permKey] = ["super_admin", "pi_advisor", "postdoc", "phd_student", "ms_student"].includes(rid);
          }
        });
      }
      added++;
    });
    return added;
  }

  function applyAccessControlToUi() {
    if (typeof document === "undefined" || !document.body) return;
    syncDynamicNavTabsIntoCatalog();
    const ctx = getEffectiveAccessContext();

    // Sync body access-tier classes (respecting Preview As Role & Live View!)
    document.body.classList.toggle("rbac-tier-public", ctx.tier === "public");
    document.body.classList.toggle("rbac-tier-guest", ctx.tier === "guest");
    document.body.classList.toggle("rbac-preview-active", Boolean(ctx.isPreviewingRole));
    document.body.classList.toggle("rbac-editorial-publish", ctx.effective.editorial_desk === "publish");
    document.body.classList.toggle("rbac-editorial-draft", ctx.effective.editorial_desk === "draft");
    document.body.classList.toggle("rbac-calendar-readonly", ctx.isLoggedIn && !ctx.isAdmin && ctx.effective.calendar_sync === "read");
    document.body.classList.toggle("rbac-no-export", !ctx.effective.data_export);

    // 1) Topbar Admin Controls (Users + Sync data.json): strictly hidden when not permitted or during Preview As / Live View
    const canManageUsers = canPerformAction("admin.manageUsers", ctx);
    const canSyncGlobal = canPerformAction("data.syncGlobal", ctx);
    const adminControlsWrap = document.querySelector(".header-admin-controls");
    if (adminControlsWrap) {
      const usersBtn = adminControlsWrap.querySelector('[onclick*="openAdminUsersModal"]');
      const syncBtn = adminControlsWrap.querySelector('[onclick*="syncOrExportDataJson"]');
      if (usersBtn) usersBtn.style.display = canManageUsers ? "" : "none";
      if (syncBtn) syncBtn.style.display = canSyncGlobal ? "" : "none";
      adminControlsWrap.style.display = (canManageUsers || canSyncGlobal) ? "flex" : "none";
    }

    // 2) Desktop Navbar: ALWAYS keep ALL 6 top-level menus, ALL dropdown items, ALL submenus
    // (CASTEP ▸, VASP ▸) & dividers visible at full contrast for EVERY role (Public, Guest,
    // Students, Collaborators, Custom Roles & Admin) — with zero dimming or padlock icons.
    // Permissions strictly govern access when clicking any menu item or navigating via URL!
    const nav = document.getElementById("main-horizontal-nav");
    if (nav) {
      nav.querySelectorAll("[data-tab]").forEach(el => {
        const tid = el.getAttribute("data-tab");
        if (!tid) return;
        el.classList.remove("rbac-hidden-nav", "rbac-nav-locked");
        el.style.display = "";
        el.removeAttribute("data-rbac-locked");
        if (el.getAttribute("title") && el.getAttribute("title").startsWith("🔒 ")) {
          el.removeAttribute("title");
        }
      });
      nav.querySelectorAll(".nav-submenu-wrap").forEach(sm => {
        sm.classList.remove("rbac-hidden-nav", "rbac-nav-locked");
        sm.style.display = "";
        sm.querySelectorAll(".nav-sub-divider").forEach(d => { d.style.display = ""; });
      });
      nav.querySelectorAll(".nav-dropdown").forEach(dd => {
        dd.classList.remove("rbac-hidden-nav");
        dd.style.display = "";
      });
    }

    // 3) Mobile Select Dropdown: keep all options clean and selectable without 🔒 prefixes
    // (selecting an unpermitted tab still opens the Sign-In / Role Access Gate)
    const mobSel = document.getElementById("mobile-tab-select");
    if (mobSel) {
      mobSel.querySelectorAll("option[value]").forEach(opt => {
        if (!opt.dataset.baseLabel) opt.dataset.baseLabel = opt.textContent.replace(/^🔒\s*/, "");
        opt.hidden = false;
        opt.disabled = false;
        opt.textContent = opt.dataset.baseLabel;
      });
      mobSel.querySelectorAll("optgroup").forEach(og => {
        og.hidden = false;
      });
    }

    // 4) Calendar Read-Only Notice Banner
    const calRoBanner = document.getElementById("cal-rbac-readonly-banner");
    if (calRoBanner) {
      const showRo = ctx.isLoggedIn && !ctx.isAdmin && ctx.effective.calendar_sync === "read";
      calRoBanner.style.display = showRo ? "flex" : "none";
      const roleSpan = document.getElementById("cal-rbac-readonly-role");
      if (roleSpan && ctx.role) roleSpan.textContent = ctx.role.label;
    }

    // 5) Admin Preview As Role switcher & Banners
    _renderAdminPreviewControls(ctx);
  }

  function reconcileActiveRouteWithPolicy() {
    const gate = document.getElementById("rbac-access-gate-pane");
    if (gate && gate.classList.contains("active")) {
      const blockedTab = String(gate.dataset.blockedTab || "").trim();
      if (blockedTab && canAccessModule(blockedTab)) {
        hideAccessGate();
        if (typeof global.switchTab === "function") {
          global.switchTab(blockedTab, null, { skipUrlSync: true });
        }
        return true;
      }
      return false;
    }
    const activePane = document.querySelector(".tab-pane.active");
    const curTabId = activePane ? activePane.id.replace("tab-", "") : "";
    if (curTabId && curTabId !== "rbac-access-gate" && !canAccessModule(curTabId)) {
      renderAccessGateForTab(curTabId);
      return true;
    }
    return false;
  }

  // ---------- 9. Public API ----------
  global.AccessControl = {
    DEFAULT_PUBLIC_PERMISSIONS,
    DEFAULT_ACCESS_POLICY,
    MODULE_CATALOG,
    TAB_TO_MODULE,
    loadAccessPolicy,
    saveAccessPolicy,
    resetPublicAccessPolicyToDefault,
    getDefaultNewUserStatus,
    getDefaultNewUserRole,
    loadRoleUpgradeRequests,
    saveRoleUpgradeRequests,
    submitRoleUpgradeRequest,
    resolveRoleUpgradeRequest,
    isRealStrictAdmin,
    getPreviewRoleId,
    setPreviewRole,
    clearPreviewRoleSilent,
    getEffectiveAccessContext,
    canAccessModule,
    canPerformAction,
    getDefaultPublicLandingTab,
    renderAccessGateForTab,
    hideAccessGate,
    submitGateUpgradeRequest,
    goToPublicHome,
    syncDynamicNavTabsIntoCatalog,
    applyAccessControlToUi,
    reconcileActiveRouteWithPolicy
  };
})(typeof window !== "undefined" ? window : globalThis);
