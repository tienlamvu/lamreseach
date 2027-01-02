// ============================================================================
// Academic Lab RBAC Engine, Module Permissions Matrix, Lifecycle & Safety Guardrails
// Module: user_rbac_engine.js (v384 — Phase 1 Pro User Accounts & Workspace Manager)
// 100% Backward-Compatible with existing data.json users_registry & user_groups.
// All date/deadline calculations strictly use KST (Asia/Seoul, GMT+9).
// ============================================================================

(function (global) {
  "use strict";

  const CUSTOM_ROLES_LS_KEY = "matsci_custom_roles_v1";
  const AUDIT_LOG_LS_KEY = "matsci_admin_audit_log_v1";
  const DEFAULT_STORAGE_QUOTA_KB = 512;

  // ---------- 1. Granular Per-Module Permissions Schema (20 Independent Controls) ----------
  const PERMISSION_GROUPS = [
    {
      groupId: "core",
      label: "Public & Core Pages",
      icon: "🏛️",
      items: [
        { key: "public_dashboard", label: "Dashboard Overview", menuPath: "Dashboard", type: "bool", desc: "Research workspace home overview, live metrics & quick-launch cards" },
        { key: "public_news", label: "News & Articles (Read)", menuPath: "News & Schedule → News & Articles", type: "bool", desc: "Read scientific discoveries, lab highlights & Lam's Blog articles" },
        { key: "public_cv", label: "Academic CV", menuPath: "Academic CV", type: "bool", desc: "View public curriculum vitae, publications & academic credentials" }
      ]
    },
    {
      groupId: "castep",
      label: "Computation — CASTEP & Structures",
      icon: "🧪",
      items: [
        { key: "computation_structures", label: "Crystal Structures (3D CIF / POSCAR)", menuPath: "Computation → Crystal Structures", type: "bool", desc: "Inspect 3D crystal structures, symmetry & strain structure builder" },
        { key: "computation_castan", label: "CastAn (CASTEP Analysis)", menuPath: "Computation → CASTEP → CastAn", type: "bool", desc: "CASTEP electronic bands, PDOS, phonons, optical spectra & 3D charge density" },
        { key: "computation_postdata", label: "Field / Param Post-Processing", menuPath: "Computation → CASTEP → Post-Processing", type: "bool", desc: "E-field sweeps, strain sweeps, Rashba, Berry curvature, CI-NEB & polarization" },
        { key: "computation_xrd", label: "Powder XRD Simulator", menuPath: "Computation → CASTEP → X-ray diffraction", type: "bool", desc: "Simulate & export powder XRD / SAED diffraction patterns & peak indexing" },
        { key: "computation_mae", label: "Magnetic Anisotropy Energy (MAE)", menuPath: "Computation → CASTEP → MAE", type: "bool", desc: "Polar & azimuthal MAE curves, VCMA E-field sweeps & Bruno SOC analysis" }
      ]
    },
    {
      groupId: "vasp_tb",
      label: "Computation — VASP & Tight-Binding",
      icon: "⚛️",
      items: [
        { key: "computation_vaspan", label: "VaspAn (VASP DFT Suite)", menuPath: "Computation → VASP → VaspAn", type: "bool", desc: "VASP 3D structure engineer, 4-file Input Studio, Terminal & post-processing" },
        { key: "computation_vasp_tutorial", label: "VASP Tutorial Hub (18 Chapters)", menuPath: "Computation → VASP → VASP Tutorial", type: "bool", desc: "Complete VASP curriculum (Ch. 1–17 Official + Ch. 18 Applied Lab Workflows), INCAR tag reference & VaspAn bridge" },
        { key: "computation_tb", label: "Tight-Binding Studio (LCAO & SK)", menuPath: "Computation → Tight-Binding", type: "bool", desc: "Slater–Koster & LCAO Bloch Hamiltonian solver, spin-valley, topology & DFT fitting" }
      ]
    },
    {
      groupId: "theory",
      label: "Theory & Tools",
      icon: "🎓",
      items: [
        { key: "public_dft_theory", label: "DFT Theory Lectures", menuPath: "Theory & Tools → DFT Theory", type: "bool", desc: "Interactive first-principles DFT lectures, derivations & training quizzes" },
        { key: "theory_periodic", label: "Periodic Table & Scientific Calculator", menuPath: "Theory & Tools → Periodic Table & Calc", type: "bool", desc: "118-element scientific reference, DFT unit & stoichiometry calculators" },
        { key: "extension_pdf", label: "Extension — PDF Reader & Converter", menuPath: "Theory & Tools → Extension → PDF Reader & Converter", type: "bool", desc: "Client-side PDF viewer, annotator, page studio, redaction, file converter & OCR" },
        { key: "extension_english_studio", label: "Extension — English Writing Studio", menuPath: "Theory & Tools → Extension → English Writing Studio", type: "bool", desc: "Grammarly-grade English proofreader, rich editor with equations & symbols, and lossless Word (.docx) round-trip reviser" }
      ]
    },
    {
      groupId: "writing",
      label: "Research & Writing",
      icon: "📚",
      items: [
        { key: "theory_scholar", label: "Scholar Search Engine", menuPath: "Research & Writing → Scholar Search", type: "bool", desc: "Live literature discovery via OpenAlex, Crossref & arXiv" },
        { key: "public_literature", label: "References Library", menuPath: "Research & Writing → References", type: "bool", desc: "Browse & organize DOI literature, citation collections & Mendeley sync" },
        { key: "writing_suite", label: "Journal Finder, Plagiarism & Diff", menuPath: "Research & Writing → Journal & Plagiarism", type: "bool", desc: "AI Journal Matcher, originality checker & side-by-side manuscript diff" },
        {
          key: "reports_quizzes",
          label: "Weekly Reports & Quizzes",
          menuPath: "Research & Writing → Weekly Report",
          type: "enum",
          options: [
            { value: "none", label: "None (Locked)" },
            { value: "own", label: "Submit Own" },
            { value: "review_group", label: "Review Group" },
            { value: "assign_tasks", label: "Review & Assign" }
          ],
          desc: "Access PPTX Weekly Reports studio, submit reports, review mentees or assign tasks"
        }
      ]
    },
    {
      groupId: "collab_gov",
      label: "Editorial, Schedule & Governance",
      icon: "🛡️",
      items: [
        {
          key: "editorial_desk",
          label: "Editorial Desk / Blog Authoring",
          menuPath: "News & Articles → Editorial Desk",
          type: "enum",
          options: [
            { value: "none", label: "None" },
            { value: "draft", label: "Draft Only" },
            { value: "publish", label: "Full Publish" }
          ],
          desc: "Submit draft articles or publish directly to News & Articles"
        },
        {
          key: "calendar_sync",
          label: "Research Calendar & Google Sync",
          menuPath: "News & Schedule → Calendar",
          type: "enum",
          options: [
            { value: "none", label: "None (Locked)" },
            { value: "read", label: "Read Only" },
            { value: "write", label: "Read & Write" }
          ],
          desc: "Personal & shared lab calendar schedule + two-way Google Calendar sync"
        },
        { key: "data_export", label: "Allow Export (CSV / JSON / CIF / PPTX)", menuPath: "Global Export Controls", type: "bool", desc: "Download datasets, high-DPI figures, CIF/POSCAR structures & PPTX decks" },
        { key: "data_global_sync", label: "Allow Global data.json Sync", menuPath: "Admin Cloud Sync", type: "bool", desc: "Push platform-wide master data.json updates to GitHub Cloud" }
      ]
    }
  ];

  const ALL_PERMISSION_KEYS = PERMISSION_GROUPS.flatMap(g => g.items.map(i => i.key));

  // Backward-compatibility hydration: legacy data.json roles/policies that only stored
  // `computation_castan` seamlessly populate `computation_postdata` & `computation_mae`
  // until Admin configures them independently.
  function hydrateGranularPermissions(rawPerms) {
    if (!rawPerms || typeof rawPerms !== "object") return {};
    const out = { ...rawPerms };
    if (out.computation_castan !== undefined) {
      if (out.computation_postdata === undefined) out.computation_postdata = Boolean(out.computation_castan);
      if (out.computation_mae === undefined) out.computation_mae = Boolean(out.computation_castan);
    }
    return out;
  }

  // ---------- 2. 8 Built-In Academic Lab Role Presets ----------
  const BUILTIN_ROLES = {
    super_admin: {
      id: "super_admin",
      label: "Super Admin",
      shortLabel: "Super Admin",
      rank: 100,
      color: "rose",
      isSystem: true,
      isAdminRole: true,
      description: "Full platform governance, user/group administration, data.json sync, audit logs, and system configuration.",
      defaultQuotaKB: 4096,
      permissions: {
        public_dashboard: true,
        public_news: true,
        public_cv: true,
        public_dft_theory: true,
        public_literature: true,
        computation_structures: true,
        computation_castan: true,
        computation_postdata: true,
        computation_xrd: true,
        computation_mae: true,
        computation_vaspan: true,
        computation_vasp_tutorial: true,
        computation_tb: true,
        theory_periodic: true,
        extension_pdf: true,
        extension_english_studio: true,
        theory_scholar: true,
        writing_suite: true,
        editorial_desk: "publish",
        calendar_sync: "write",
        reports_quizzes: "assign_tasks",
        data_export: true,
        data_global_sync: true
      }
    },
    pi_advisor: {
      id: "pi_advisor",
      label: "PI / Lab Advisor",
      shortLabel: "PI / Advisor",
      rank: 90,
      color: "amber",
      isSystem: true,
      isAdminRole: false,
      description: "Full visibility across assigned groups & advisees: report review, CIF/paper inspection, task & quiz assignment, reminder dispatch.",
      defaultQuotaKB: 2048,
      permissions: {
        public_dashboard: true,
        public_news: true,
        public_cv: true,
        public_dft_theory: true,
        public_literature: true,
        computation_structures: true,
        computation_castan: true,
        computation_postdata: true,
        computation_xrd: true,
        computation_mae: true,
        computation_vaspan: true,
        computation_vasp_tutorial: true,
        computation_tb: true,
        theory_periodic: true,
        extension_pdf: true,
        extension_english_studio: true,
        theory_scholar: true,
        writing_suite: true,
        editorial_desk: "publish",
        calendar_sync: "write",
        reports_quizzes: "assign_tasks",
        data_export: true,
        data_global_sync: false
      }
    },
    postdoc: {
      id: "postdoc",
      label: "Postdoc",
      shortLabel: "Postdoc",
      rank: 75,
      color: "blue",
      isSystem: true,
      isAdminRole: false,
      description: "Full computational & writing suite, Editorial Desk draft/review rights, and mentoring access for assigned PhD/M.S./Undergrad members.",
      defaultQuotaKB: 1024,
      permissions: {
        public_dashboard: true,
        public_news: true,
        public_cv: true,
        public_dft_theory: true,
        public_literature: true,
        computation_structures: true,
        computation_castan: true,
        computation_postdata: true,
        computation_xrd: true,
        computation_mae: true,
        computation_vaspan: true,
        computation_vasp_tutorial: true,
        computation_tb: true,
        theory_periodic: true,
        extension_pdf: true,
        extension_english_studio: true,
        theory_scholar: true,
        writing_suite: true,
        editorial_desk: "draft",
        calendar_sync: "write",
        reports_quizzes: "review_group",
        data_export: true,
        data_global_sync: false
      }
    },
    phd_student: {
      id: "phd_student",
      label: "PhD Student",
      shortLabel: "PhD Student",
      rank: 60,
      color: "teal",
      isSystem: true,
      isAdminRole: false,
      description: "Full Computation (CASTEP, Post-Data, XRD, MAE, VaspAn, Tight-Binding, Structures), Theory & Tools, Research & Writing, Calendar & Weekly Reports.",
      defaultQuotaKB: 1024,
      permissions: {
        public_dashboard: true,
        public_news: true,
        public_cv: true,
        public_dft_theory: true,
        public_literature: true,
        computation_structures: true,
        computation_castan: true,
        computation_postdata: true,
        computation_xrd: true,
        computation_mae: true,
        computation_vaspan: true,
        computation_vasp_tutorial: true,
        computation_tb: true,
        theory_periodic: true,
        extension_pdf: true,
        extension_english_studio: true,
        theory_scholar: true,
        writing_suite: true,
        editorial_desk: "draft",
        calendar_sync: "write",
        reports_quizzes: "own",
        data_export: true,
        data_global_sync: false
      }
    },
    ms_student: {
      id: "ms_student",
      label: "M.S. Student",
      shortLabel: "M.S. Student",
      rank: 50,
      color: "green",
      isSystem: true,
      isAdminRole: false,
      description: "Core Computation (CASTEP, VASP, XRD, Tight-Binding), Theory & Tools, Weekly Reports, DFT Quizzes, Calendar, and standard Research & Writing tools.",
      defaultQuotaKB: 512,
      permissions: {
        public_dashboard: true,
        public_news: true,
        public_cv: true,
        public_dft_theory: true,
        public_literature: true,
        computation_structures: true,
        computation_castan: true,
        computation_postdata: true,
        computation_xrd: true,
        computation_mae: true,
        computation_vaspan: true,
        computation_vasp_tutorial: true,
        computation_tb: true,
        theory_periodic: true,
        extension_pdf: true,
        extension_english_studio: true,
        theory_scholar: true,
        writing_suite: true,
        editorial_desk: "none",
        calendar_sync: "write",
        reports_quizzes: "own",
        data_export: true,
        data_global_sync: false
      }
    },
    undergrad_intern: {
      id: "undergrad_intern",
      label: "Undergrad Intern",
      shortLabel: "Undergrad Intern",
      rank: 35,
      color: "amber",
      isSystem: true,
      isAdminRole: false,
      description: "Guided research access: DFT training quizzes, Structures, XRD & Tight-Binding, Periodic Table, Scholar Search, Calendar & Weekly Reports.",
      defaultQuotaKB: 256,
      permissions: {
        public_dashboard: true,
        public_news: true,
        public_cv: true,
        public_dft_theory: true,
        public_literature: true,
        computation_structures: true,
        computation_castan: false,
        computation_postdata: false,
        computation_xrd: true,
        computation_mae: false,
        computation_vaspan: false,
        computation_vasp_tutorial: true,
        computation_tb: true,
        theory_periodic: true,
        extension_pdf: true,
        extension_english_studio: true,
        theory_scholar: true,
        writing_suite: false,
        editorial_desk: "none",
        calendar_sync: "write",
        reports_quizzes: "own",
        data_export: true,
        data_global_sync: false
      }
    },
    editorial_manager: {
      id: "editorial_manager",
      label: "Editorial Manager",
      shortLabel: "Editorial Mgr",
      rank: 65,
      color: "purple",
      isSystem: true,
      isAdminRole: false,
      description: "Elevated access to Editorial Desk / Lam's Blog publishing and manuscript research & writing tools.",
      defaultQuotaKB: 768,
      permissions: {
        public_dashboard: true,
        public_news: true,
        public_cv: true,
        public_dft_theory: true,
        public_literature: true,
        computation_structures: false,
        computation_castan: false,
        computation_postdata: false,
        computation_xrd: false,
        computation_mae: false,
        computation_vaspan: false,
        computation_vasp_tutorial: true,
        computation_tb: false,
        theory_periodic: true,
        extension_pdf: true,
        extension_english_studio: true,
        theory_scholar: true,
        writing_suite: true,
        editorial_desk: "publish",
        calendar_sync: "write",
        reports_quizzes: "own",
        data_export: true,
        data_global_sync: false
      }
    },
    guest: {
      id: "guest",
      label: "Guest / Visiting Collaborator",
      shortLabel: "Guest",
      rank: 15,
      color: "slate",
      isSystem: true,
      isAdminRole: false,
      description: "Default least-privilege tier for new sign-ins: Public showcase + DFT Theory, VASP Tutorial, References, Periodic Table & Calculator, Scholar Search, and Read-Only Calendar.",
      defaultQuotaKB: 128,
      permissions: {
        public_dashboard: true,
        public_news: true,
        public_cv: true,
        public_dft_theory: true,
        public_literature: true,
        computation_structures: false,
        computation_castan: false,
        computation_postdata: false,
        computation_xrd: false,
        computation_mae: false,
        computation_vaspan: false,
        computation_vasp_tutorial: true,
        computation_tb: false,
        theory_periodic: true,
        extension_pdf: true,
        extension_english_studio: true,
        theory_scholar: true,
        writing_suite: false,
        editorial_desk: "none",
        calendar_sync: "read",
        reports_quizzes: "own",
        data_export: false,
        data_global_sync: false
      }
    }
  };

  const ROLE_ORDER = [
    "super_admin",
    "pi_advisor",
    "postdoc",
    "phd_student",
    "ms_student",
    "undergrad_intern",
    "editorial_manager",
    "guest"
  ];

  // ---------- 3. Custom Roles Store (Backward-Compatible in data.json) ----------
  function loadCustomRoles() {
    const out = {};
    try {
      const raw = localStorage.getItem(CUSTOM_ROLES_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") Object.assign(out, parsed);
      }
    } catch (_) {}
    if (global.STATE && global.STATE.masterData && global.STATE.masterData.custom_roles && typeof global.STATE.masterData.custom_roles === "object") {
      Object.assign(out, global.STATE.masterData.custom_roles);
    }
    return out;
  }

  function saveCustomRoles(rolesObj) {
    const clean = (rolesObj && typeof rolesObj === "object") ? rolesObj : {};
    if (global.STATE) {
      if (!global.STATE.masterData) global.STATE.masterData = {};
      global.STATE.masterData.custom_roles = clean;
    }
    try { localStorage.setItem(CUSTOM_ROLES_LS_KEY, JSON.stringify(clean)); } catch (_) {}
    return clean;
  }

  function mergeIncomingCustomRoles(remoteRoles, opts = {}) {
    if (!remoteRoles || typeof remoteRoles !== "object") return loadCustomRoles();
    const cur = loadCustomRoles();
    const merged = opts.onlyIfNewer ? { ...cur } : {};
    Object.entries(remoteRoles).forEach(([id, r]) => {
      if (!r || typeof r !== "object") return;
      if (opts.onlyIfNewer && cur[id] && Number(cur[id].updatedAtMs || 0) > Number(r.updatedAtMs || 0)) {
        return; // Preserve newer local/live edit over stale CDN data.json
      }
      merged[id] = r;
    });
    return saveCustomRoles(merged);
  }

  function getAllRoles() {
    const custom = loadCustomRoles();
    const map = {};
    // 1) Built-in roles (with optional Admin-saved customizations merged cleanly on top!)
    ROLE_ORDER.forEach(id => {
      const base = BUILTIN_ROLES[id];
      const ov = custom[id];
      if (ov && typeof ov === "object") {
        const mergedPerms = { ...base.permissions, ...hydrateGranularPermissions(ov.permissions || {}) };
        // Safety guardrail: Super Admin always retains core platform & governance rights
        if (id === "super_admin") {
          mergedPerms.public_dashboard = true;
          mergedPerms.data_export = true;
          mergedPerms.data_global_sync = true;
        }
        map[id] = {
          ...base,
          label: String(ov.label || base.label),
          shortLabel: String(ov.shortLabel || ov.label || base.shortLabel).slice(0, 20),
          rank: id === "super_admin" ? 100 : Number(ov.rank || base.rank),
          color: ov.color || base.color,
          isSystem: true,
          isCustomized: true,
          isAdminRole: base.isAdminRole,
          description: String(ov.description !== undefined ? ov.description : base.description),
          defaultQuotaKB: Math.max(64, Number(ov.defaultQuotaKB || base.defaultQuotaKB)),
          permissions: mergedPerms
        };
      } else {
        map[id] = { ...base, isCustomized: false, permissions: { ...base.permissions } };
      }
    });
    // 2) Pure custom roles created by Admin
    Object.entries(custom).forEach(([id, r]) => {
      if (BUILTIN_ROLES[id] || !r || !r.label) return;
      map[id] = {
        id,
        label: String(r.label),
        shortLabel: String(r.shortLabel || r.label).slice(0, 20),
        rank: Number(r.rank || 45),
        color: r.color || "slate",
        isSystem: false,
        isCustomized: false,
        isAdminRole: Boolean(r.isAdminRole),
        description: String(r.description || "Custom academic role"),
        defaultQuotaKB: Math.max(64, Number(r.defaultQuotaKB || DEFAULT_STORAGE_QUOTA_KB)),
        permissions: { ...BUILTIN_ROLES.ms_student.permissions, ...hydrateGranularPermissions(r.permissions || {}) }
      };
    });
    return map;
  }

  function getRolesList() {
    const all = getAllRoles();
    const builtins = ROLE_ORDER.map(id => all[id]).filter(Boolean);
    const customs = Object.values(all).filter(r => !r.isSystem).sort((a, b) => b.rank - a.rank || a.label.localeCompare(b.label));
    return [...builtins, ...customs];
  }

  function createOrUpdateCustomRole(roleDef) {
    const label = String(roleDef?.label || "").trim();
    if (!label) throw new Error("Role name is required.");
    const custom = loadCustomRoles();
    let id = String(roleDef?.id || "").trim();
    const isBuiltIn = Boolean(id && BUILTIN_ROLES[id]);

    if (isBuiltIn) {
      const base = BUILTIN_ROLES[id];
      const nextPerms = { ...base.permissions, ...hydrateGranularPermissions(roleDef?.permissions || {}) };
      if (id === "super_admin") {
        nextPerms.public_dashboard = true;
        nextPerms.data_export = true;
        nextPerms.data_global_sync = true;
      }
      custom[id] = {
        id,
        label: id === "super_admin" ? base.label : (label || base.label),
        shortLabel: id === "super_admin" ? base.shortLabel : String(roleDef?.shortLabel || label || base.shortLabel).slice(0, 20),
        rank: id === "super_admin" ? 100 : Number(roleDef?.rank || base.rank),
        color: roleDef?.color || base.color,
        isSystem: true,
        isAdminRole: base.isAdminRole,
        description: String(roleDef?.description || "").trim() || base.description,
        defaultQuotaKB: Math.max(64, Number(roleDef?.defaultQuotaKB || base.defaultQuotaKB)),
        permissions: nextPerms,
        updatedAtMs: Date.now()
      };
      saveCustomRoles(custom);
      markUnsynced(`Updated built-in role "${custom[id].label}"`);
      appendAdminAuditLog({ category: "RBAC", action: "Customized Role Template", detail: `Updated permissions & defaults for "${custom[id].label}" (${id}).` });
      return getAllRoles()[id];
    }

    if (!id) {
      const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 22) || "role";
      id = `custom_${slug}_${Date.now().toString(36).slice(-3)}`;
    }
    custom[id] = {
      id,
      label,
      shortLabel: String(roleDef?.shortLabel || label).slice(0, 20),
      rank: Number(roleDef?.rank || 45),
      color: roleDef?.color || "blue",
      isSystem: false,
      isAdminRole: false,
      description: String(roleDef?.description || "").trim() || `Custom lab role (${label})`,
      defaultQuotaKB: Math.max(64, Number(roleDef?.defaultQuotaKB || DEFAULT_STORAGE_QUOTA_KB)),
      permissions: { ...BUILTIN_ROLES.ms_student.permissions, ...(roleDef?.permissions || {}) },
      updatedAtMs: Date.now()
    };
    saveCustomRoles(custom);
    markUnsynced(`Saved custom role "${label}"`);
    appendAdminAuditLog({ category: "RBAC", action: "Saved Custom Role", detail: `Configured custom role "${label}" (${id}).` });
    return getAllRoles()[id];
  }

  function resetBuiltInRoleToDefault(roleId) {
    if (!roleId || !BUILTIN_ROLES[roleId]) return false;
    const custom = loadCustomRoles();
    if (!custom[roleId]) return false;
    const lbl = BUILTIN_ROLES[roleId].label;
    delete custom[roleId];
    saveCustomRoles(custom);
    markUnsynced(`Reset role "${lbl}" to built-in default`);
    appendAdminAuditLog({ category: "RBAC", action: "Reset Built-In Role", detail: `Restored "${lbl}" (${roleId}) to factory permission defaults.` });
    return true;
  }

  function deleteCustomRole(roleId) {
    if (!roleId || BUILTIN_ROLES[roleId]) return false;
    const custom = loadCustomRoles();
    if (!custom[roleId]) return false;
    const label = custom[roleId].label;
    delete custom[roleId];
    saveCustomRoles(custom);
    // Safely fall back any users assigned to this deleted custom role to PhD/M.S. Student
    Object.values((global.STATE && global.STATE.usersRegistry) || {}).forEach(u => {
      if (u && u.roleId === roleId) {
        u.roleId = "ms_student";
        u.academicRole = BUILTIN_ROLES.ms_student.label;
        u.updatedAtMs = Date.now();
      }
    });
    markUnsynced(`Deleted custom role "${label}"`);
    appendAdminAuditLog({ category: "RBAC", action: "Deleted Custom Role", detail: `Deleted custom role "${label}" (${roleId}).` });
    return true;
  }

  // ---------- 4. Backward-Compatible Role Inference ----------
  function inferRoleIdFromLegacy(academicRoleStr, email = "") {
    const normEm = String(email || "").trim().toLowerCase();
    const ownerEm = typeof global.OWNER_GOOGLE_EMAIL === "string" ? global.OWNER_GOOGLE_EMAIL.toLowerCase() : "lamvt.skku@gmail.com";
    if (normEm && normEm === ownerEm) return "super_admin";
    const s = String(academicRoleStr || "").trim().toLowerCase();
    if (!s) return "phd_student";
    if (/super\s*admin|administrator|owner/i.test(s)) return "super_admin";
    if (/\bpi\b|advisor|professor|faculty|principal\s+investigator/i.test(s)) return "pi_advisor";
    if (/postdoc|post-doc|research\s+professor/i.test(s)) return "postdoc";
    if (/editorial|editor|blog\s+manager/i.test(s)) return "editorial_manager";
    if (/undergrad|intern\b|b\.?s\.?\s+student|bachelor/i.test(s)) return "undergrad_intern";
    if (/m\.?s\.?|master/i.test(s)) return "ms_student";
    if (/guest|visiting|collaborator|external/i.test(s)) return "guest";
    if (/ph\.?d|doctoral|researcher/i.test(s)) return "phd_student";
    if (/student/i.test(s)) return "ms_student";
    return "phd_student";
  }

  function resolveUserRole(user) {
    const all = getAllRoles();
    if (!user) return BUILTIN_ROLES.guest;
    if (user.roleId && all[user.roleId]) return all[user.roleId];
    // Exact label match against all roles (builtin + custom)
    const lblLower = String(user.academicRole || "").trim().toLowerCase();
    if (lblLower) {
      const byLabel = Object.values(all).find(r => r.label.toLowerCase() === lblLower || r.shortLabel.toLowerCase() === lblLower);
      if (byLabel) return byLabel;
    }
    const inferred = inferRoleIdFromLegacy(user.academicRole, user.email);
    return all[inferred] || BUILTIN_ROLES.phd_student;
  }

  // ---------- 5. 3-Tier Permissions Evaluator (Role -> Group -> User Override) ----------
  function evaluateUserPermissions(user, userGroupsList = null) {
    const role = resolveUserRole(user);
    const groups = Array.isArray(userGroupsList)
      ? userGroupsList
      : (typeof global.getGroupsForUserEmail === "function" && user?.email ? global.getGroupsForUserEmail(user.email) : []);

    const effective = {};
    const inherited = {};
    const sources = {}; // { [key]: { origin: "role" | "group" | "user", label: string } }
    const userOverrides = hydrateGranularPermissions((user && user.permissions && typeof user.permissions === "object") ? user.permissions : {});

    // Tier 1: Role defaults
    ALL_PERMISSION_KEYS.forEach(k => {
      const baseVal = role.permissions ? role.permissions[k] : false;
      effective[k] = baseVal;
      inherited[k] = baseVal;
      sources[k] = { origin: "role", label: `Role: ${role.shortLabel}` };
    });

    // Tier 2: Group permission template inheritance (if any assigned group defines defaultPermissions)
    // For multi-group users, apply groups deterministically (most permissive for booleans / higher tier for enums)
    const enumRank = {
      editorial_desk: { none: 0, draft: 1, publish: 2 },
      calendar_sync: { none: 0, read: 1, write: 2 },
      reports_quizzes: { none: 0, own: 1, review_group: 2, assign_tasks: 3 }
    };

    groups.forEach(g => {
      if (!g || !g.defaultPermissions || typeof g.defaultPermissions !== "object") return;
      const gPerms = hydrateGranularPermissions(g.defaultPermissions);
      ALL_PERMISSION_KEYS.forEach(k => {
        if (gPerms[k] === undefined || gPerms[k] === null || gPerms[k] === "__inherit__") return;
        const gVal = gPerms[k];
        if (sources[k].origin === "group") {
          // Multi-group union: take higher privilege
          if (typeof gVal === "boolean") {
            if (gVal && !effective[k]) {
              effective[k] = true;
              inherited[k] = true;
              sources[k] = { origin: "group", label: `Group: ${g.name}`, groupId: g.id };
            }
          } else if (enumRank[k]) {
            if ((enumRank[k][gVal] || 0) > (enumRank[k][effective[k]] || 0)) {
              effective[k] = gVal;
              inherited[k] = gVal;
              sources[k] = { origin: "group", label: `Group: ${g.name}`, groupId: g.id };
            }
          }
        } else {
          effective[k] = gVal;
          inherited[k] = gVal;
          sources[k] = { origin: "group", label: `Group: ${g.name}`, groupId: g.id };
        }
      });
    });

    // Tier 3: Explicit User-Level Custom Overrides
    let overrideCount = 0;
    ALL_PERMISSION_KEYS.forEach(k => {
      if (Object.prototype.hasOwnProperty.call(userOverrides, k) && userOverrides[k] !== undefined && userOverrides[k] !== null) {
        effective[k] = userOverrides[k];
        sources[k] = { origin: "user", label: "Custom Override" };
        overrideCount++;
      }
    });

    return { role, effective, inherited, sources, overrideCount };
  }

  // ---------- 6. KST (GMT+9) Account Lifecycle & Expiry Evaluator ----------
  function getKstTodayIsoSafe() {
    if (typeof global.getKstTodayIso === "function") return global.getKstTodayIso();
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    } catch (_) {
      return new Date().toISOString().split("T")[0];
    }
  }

  function isUserOnLeaveToday(user, todayIso = null) {
    const today = todayIso || getKstTodayIsoSafe();
    if (!user) return false;
    if (user.status === "On Leave") return true;
    const ranges = Array.isArray(user.leaveRanges) ? user.leaveRanges : [];
    return ranges.some(r => r && r.start && r.end && today >= r.start && today <= r.end);
  }

  function getEffectiveAccountStatus(user) {
    if (!user) return { code: "Active", label: "Active", badgeClass: "badge-green", dotClass: "active", canLogin: true };
    const raw = String(user.status || "Active").trim();
    const today = getKstTodayIsoSafe();

    if (raw === "Archived") {
      return { code: "Archived", label: "Archived", badgeClass: "badge-slate", dotClass: "archived", canLogin: false };
    }
    if (raw === "Suspended") {
      return { code: "Suspended", label: "Suspended", badgeClass: "badge-rose", dotClass: "suspended", canLogin: false };
    }
    if (raw === "Pending Approval" || raw === "Pending") {
      return { code: "Pending Approval", label: "Pending Approval", badgeClass: "badge-amber", dotClass: "pending", canLogin: false };
    }
    if (user.expiresAt && /^\d{4}-\d{2}-\d{2}$/.test(String(user.expiresAt).trim()) && String(user.expiresAt).trim() < today) {
      return { code: "Expired", label: "Expired", badgeClass: "badge-rose", dotClass: "expired", canLogin: false };
    }
    if (raw === "Expired") {
      return { code: "Expired", label: "Expired", badgeClass: "badge-rose", dotClass: "expired", canLogin: false };
    }
    if (isUserOnLeaveToday(user, today)) {
      return { code: "On Leave", label: "On Leave", badgeClass: "badge-blue", dotClass: "leave", canLogin: true };
    }
    return { code: "Active", label: "Active", badgeClass: "badge-green", dotClass: "active", canLogin: true };
  }

  function checkLoginAllowed(user) {
    const st = getEffectiveAccountStatus(user);
    if (st.canLogin) return { allowed: true, status: st };
    const owner = typeof global.OWNER_GOOGLE_EMAIL === "string" ? global.OWNER_GOOGLE_EMAIL : "lamvt.skku@gmail.com";
    if (st.code === "Suspended") {
      const reason = user?.suspendedReason ? ` Reason: ${user.suspendedReason}` : "";
      return { allowed: false, status: st, message: `This account has been suspended by the Administrator.${reason} Please contact ${owner}.` };
    }
    if (st.code === "Expired") {
      return { allowed: false, status: st, message: `This account expired on ${user?.expiresAt || "a past date"} (KST). Please contact ${owner} to renew access.` };
    }
    if (st.code === "Pending Approval") {
      return { allowed: false, status: st, message: `Your account is pending Administrator approval. Please contact ${owner}.` };
    }
    if (st.code === "Archived") {
      return { allowed: false, status: st, message: `This account has been archived by the Administrator. Please contact ${owner} to restore access.` };
    }
    return { allowed: false, status: st, message: `Account access is currently disabled (${st.label}). Contact ${owner}.` };
  }

  // ---------- 7. Admin Self-Lockout & Last-Admin Safety Guardrails ----------
  function checkAdminSafetyGuardrail(targetEmails, action = "modify") {
    const list = (Array.isArray(targetEmails) ? targetEmails : [targetEmails])
      .map(e => String(e || "").trim().toLowerCase())
      .filter(Boolean);
    const ownerEmail = (typeof global.OWNER_GOOGLE_EMAIL === "string" ? global.OWNER_GOOGLE_EMAIL : "lamvt.skku@gmail.com").toLowerCase();
    const activeAuthEmail = String((global.STATE && global.STATE.auth && global.STATE.auth.email) || "").trim().toLowerCase();

    for (const em of list) {
      if (em === ownerEmail || (activeAuthEmail && em === activeAuthEmail)) {
        return {
          allowed: false,
          reason: `Safety Guardrail: Cannot ${action} the active Administrator account (${em}).`
        };
      }
    }

    // Also guard against removing/demoting/suspending the last remaining active Super Admin in registry (if elevated admins exist)
    const destructiveActions = new Set(["delete", "suspend", "archive", "demote", "expire"]);
    if (destructiveActions.has(action)) {
      const reg = (global.STATE && global.STATE.usersRegistry) || {};
      const activeSuperAdmins = Object.values(reg).filter(u => {
        if (!u || !u.email) return false;
        const r = resolveUserRole(u);
        const st = getEffectiveAccountStatus(u);
        return r.id === "super_admin" && st.canLogin;
      });
      // If active session is NOT the hardcoded ownerEmail, ensure at least 1 active super_admin survives
      if (activeAuthEmail && activeAuthEmail !== ownerEmail && activeSuperAdmins.length > 0) {
        const remaining = activeSuperAdmins.filter(u => !list.includes(String(u.email).trim().toLowerCase()));
        if (remaining.length === 0) {
          return {
            allowed: false,
            reason: `Safety Guardrail: Cannot ${action} the last remaining active Super Admin account.`
          };
        }
      }
    }

    return { allowed: true, reason: "" };
  }

  // ---------- 8. Storage Quota & Quick Weekly Report Compliance (KST GMT+9) ----------
  function getEffectiveStorageQuotaKB(user, userGroupsList = null) {
    if (user && Number(user.storageQuotaKB) > 0) return Number(user.storageQuotaKB);
    const groups = Array.isArray(userGroupsList)
      ? userGroupsList
      : (typeof global.getGroupsForUserEmail === "function" && user?.email ? global.getGroupsForUserEmail(user.email) : []);
    let maxGroupQuota = 0;
    groups.forEach(g => {
      if (g && Number(g.defaultStorageQuotaKB) > maxGroupQuota) maxGroupQuota = Number(g.defaultStorageQuotaKB);
    });
    if (maxGroupQuota > 0) return maxGroupQuota;
    const role = resolveUserRole(user);
    return Number(role.defaultQuotaKB || DEFAULT_STORAGE_QUOTA_KB);
  }

  function computeStorageProfile(user, userGroupsList = null) {
    const ws = (user && user.workspace && typeof user.workspace === "object") ? user.workspace : {};
    const byteLen = (obj) => {
      if (!obj) return 0;
      try { return new Blob([JSON.stringify(obj)]).size; } catch (_) {
        try { return JSON.stringify(obj).length; } catch (__) { return 0; }
      }
    };
    const breakdown = {
      calendar: byteLen(ws.schedule),
      papers: byteLen(ws.papers),
      cifs: byteLen(ws.structures),
      reports: byteLen(ws.expReportRows) + byteLen(ws.litReportRows) + byteLen(ws.weeklyReports) + byteLen(ws.weeklyReportDeck),
      quizzes: byteLen(ws.dft_quiz_attempts),
      tasks: byteLen(ws.tasks),
      logs: byteLen(user?.activityLog)
    };
    const totalBytes = Math.max(byteLen(ws) + breakdown.logs, Object.values(breakdown).reduce((a, b) => a + b, 0));
    const usedKB = totalBytes / 1024;
    const quotaKB = getEffectiveStorageQuotaKB(user, userGroupsList);
    const pct = Math.min(100, Math.round((usedKB / Math.max(1, quotaKB)) * 100));
    const label = totalBytes >= 1048576
      ? `${(totalBytes / 1048576).toFixed(2)} MB`
      : `${Math.max(0.1, usedKB).toFixed(1)} KB`;
    return { totalBytes, usedKB, quotaKB, pct, label, breakdown };
  }

  // Computes current KST week Monday 00:00 -> Sunday 23:59 boundaries & quick compliance status
  function getKstWeekBounds(dateObj = new Date()) {
    const kstIso = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(dateObj);
    const [y, m, d] = kstIso.split("-").map(Number);
    const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
    const diffToMon = utcDay === 0 ? -6 : (1 - utcDay);
    const mon = new Date(Date.UTC(y, m - 1, d + diffToMon));
    const sun = new Date(Date.UTC(y, m - 1, d + diffToMon + 6));
    const fmt = dt => `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
    return { todayIso: kstIso, mondayIso: fmt(mon), sundayIso: fmt(sun), dayOfWeek: utcDay };
  }

  function computeUserQuickCompliance(user, userGroupsList = null) {
    const groups = Array.isArray(userGroupsList)
      ? userGroupsList
      : (typeof global.getGroupsForUserEmail === "function" && user?.email ? global.getGroupsForUserEmail(user.email) : []);
    const { todayIso, mondayIso, sundayIso, dayOfWeek } = getKstWeekBounds();

    if (isUserOnLeaveToday(user, todayIso)) {
      return { status: "Excused", label: "Excused", badgeClass: "badge-blue", rowsThisWeek: 0, totalRows: 0 };
    }

    // Check if any group has weekly reporting enabled (default true for groups with enabled !== false if user belongs to a lab group)
    const activeRuleGroup = groups.find(g => g && g.groupReportConfig && g.groupReportConfig.enabled) || groups[0] || null;
    const rule = (activeRuleGroup && activeRuleGroup.groupReportConfig) || { enabled: true, deadlineDay: 5, deadlineTimeKst: "17:00", leadHours: 24, minRows: 1 };
    if (activeRuleGroup && activeRuleGroup.groupReportConfig && activeRuleGroup.groupReportConfig.enabled === false) {
      return { status: "Exempt", label: "No Schedule", badgeClass: "badge-slate", rowsThisWeek: 0, totalRows: 0 };
    }

    const ws = (user && user.workspace && typeof user.workspace === "object") ? user.workspace : {};
    const expRows = Array.isArray(ws.expReportRows) ? ws.expReportRows : [];
    const litRows = Array.isArray(ws.litReportRows) ? ws.litReportRows : [];
    const savedDecks = Array.isArray(ws.weeklyReports) ? ws.weeklyReports : [];
    const totalRows = expRows.length + litRows.length;

    const extractRowIso = (row) => {
      if (!row || typeof row !== "object") return "";
      const candidates = [row.date, row.updatedAt, row.updated_at, row.createdAt, row.created_at, row.submittedAt, row.weekDate];
      for (const c of candidates) {
        if (!c) continue;
        const m = String(c).match(/(\d{4}-\d{2}-\d{2})/);
        if (m) return m[1];
      }
      if (row.updatedAtMs) {
        try {
          return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Number(row.updatedAtMs)));
        } catch (_) {}
      }
      return "";
    };

    let rowsThisWeek = 0;
    [...expRows, ...litRows].forEach(r => {
      const iso = extractRowIso(r);
      if (iso && iso >= mondayIso && iso <= sundayIso) rowsThisWeek++;
    });
    savedDecks.forEach(d => {
      const iso = extractRowIso(d);
      if (iso && iso >= mondayIso && iso <= sundayIso) rowsThisWeek++;
    });

    // Also inspect user's activityLog for weekly report updates during the current KST week
    const logs = Array.isArray(user?.activityLog) ? user.activityLog : [];
    const loggedReportThisWeek = logs.some(l => {
      if (!l) return false;
      const cat = `${l.category || ""} ${l.action || ""}`.toLowerCase();
      if (!/(report|weekly|slide|deck)/i.test(cat)) return false;
      const iso = extractRowIso({ date: l.timestamp, updatedAtMs: l.timestampMs });
      return Boolean(iso && iso >= mondayIso && iso <= sundayIso);
    });

    if (rowsThisWeek === 0 && loggedReportThisWeek) {
      rowsThisWeek = Math.max(1, totalRows);
    }

    const minRows = Math.max(1, Number(rule.minRows || 1));
    if (rowsThisWeek >= minRows) {
      return { status: "Submitted", label: "Submitted ✓", badgeClass: "badge-green", rowsThisWeek, totalRows };
    }

    // Compare current KST day/time against group's deadlineDay (1=Mon..7=Sun) & deadlineTimeKst
    const curDow1to7 = dayOfWeek === 0 ? 7 : dayOfWeek;
    const deadlineDow = Number(rule.deadlineDay || 5); // Default Friday
    const [dlH, dlM] = String(rule.deadlineTimeKst || "17:00").split(":").map(n => parseInt(n, 10) || 0);
    const curMins = typeof global.getKstCurrentMinutes === "function" ? global.getKstCurrentMinutes() : 12 * 60;
    const dlMins = dlH * 60 + dlM;
    const hoursUntilDeadline = ((deadlineDow - curDow1to7) * 24) + ((dlMins - curMins) / 60);

    if (hoursUntilDeadline < 0) {
      return { status: "Overdue", label: "Overdue ⚠", badgeClass: "badge-rose", rowsThisWeek, totalRows, hoursUntilDeadline };
    }
    if (hoursUntilDeadline <= Number(rule.leadHours || 24)) {
      return { status: "Due Soon", label: "Due Soon ⏳", badgeClass: "badge-amber", rowsThisWeek, totalRows, hoursUntilDeadline };
    }
    return { status: "Missing", label: "Pending", badgeClass: "badge-slate", rowsThisWeek, totalRows, hoursUntilDeadline };
  }

  // ---------- 9. Unsynced Changes Tracker & Admin Governance Audit Log ----------
  const _unsyncedChanges = [];

  function markUnsynced(label = "Admin update") {
    _unsyncedChanges.push({ label: String(label), atMs: Date.now() });
    _updateUnsyncedUiBadge();
  }

  function clearUnsynced() {
    _unsyncedChanges.length = 0;
    _updateUnsyncedUiBadge();
  }

  function getUnsyncedState() {
    return {
      count: _unsyncedChanges.length,
      items: [..._unsyncedChanges]
    };
  }

  function _updateUnsyncedUiBadge() {
    const syncBtn = document.getElementById("aum-sync-btn");
    const pill = document.getElementById("aum-unsynced-pill");
    const cnt = _unsyncedChanges.length;
    if (syncBtn) {
      syncBtn.innerHTML = cnt > 0 ? `☁️ Sync <span class="aum-sync-count">${cnt}</span>` : "☁️ Sync";
      syncBtn.classList.toggle("is-dirty", cnt > 0);
      syncBtn.title = cnt > 0
        ? `${cnt} unsynced change${cnt === 1 ? "" : "s"} — Click to sync data.json to GitHub Cloud`
        : "Sync all changes to GitHub data.json";
    }
    if (pill) {
      if (cnt > 0) {
        pill.style.display = "inline-flex";
        pill.textContent = `● ${cnt} unsynced change${cnt === 1 ? "" : "s"}`;
      } else {
        pill.style.display = "none";
      }
    }
  }

  function loadAdminAuditLog() {
    let list = [];
    if (global.STATE && global.STATE.masterData && Array.isArray(global.STATE.masterData.admin_audit_log)) {
      list = [...global.STATE.masterData.admin_audit_log];
    } else {
      try {
        const raw = localStorage.getItem(AUDIT_LOG_LS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) list = parsed;
        }
      } catch (_) {}
    }
    return list;
  }

  function appendAdminAuditLog(entry) {
    const nowStr = typeof global.getGmt9NowStr === "function" ? global.getGmt9NowStr() : new Date().toISOString();
    const actor = (global.STATE && global.STATE.auth && global.STATE.auth.email) || "lamvt.skku@gmail.com";
    const rec = {
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowStr,
      timestampMs: Date.now(),
      actor,
      category: String(entry?.category || "Governance"),
      action: String(entry?.action || "Admin Action"),
      target: String(entry?.target || ""),
      detail: String(entry?.detail || "")
    };
    const list = loadAdminAuditLog();
    list.unshift(rec);
    const trimmed = list.slice(0, 300);
    if (global.STATE) {
      if (!global.STATE.masterData) global.STATE.masterData = {};
      global.STATE.masterData.admin_audit_log = trimmed;
    }
    try { localStorage.setItem(AUDIT_LOG_LS_KEY, JSON.stringify(trimmed)); } catch (_) {}
    return rec;
  }

  // ---------- 10. Live Runtime RBAC Enforcement for Active Session (v415) ----------
  const TAB_PERMISSION_MAP = {
    dashboard: { key: "public_dashboard", label: "Dashboard Overview" },
    news: { key: "public_news", label: "News & Articles" },
    cv: { key: "public_cv", label: "Academic CV" },
    xrd: { key: "computation_xrd", label: "Powder XRD Simulator" },
    castep: { key: "computation_castan", label: "CastAn (CASTEP Analysis)" },
    "post-data": { key: "computation_postdata", label: "Field / Param Post-Processing" },
    mae: { key: "computation_mae", label: "Magnetic Anisotropy Energy" },
    vaspan: { key: "computation_vaspan", label: "VaspAn (VASP DFT Suite)" },
    "vasp-tutorial": { key: "computation_vasp_tutorial", label: "VASP Tutorial Hub" },
    "tight-binding": { key: "computation_tb", label: "Tight-Binding (LCAO & Topology)" },
    structures: { key: "computation_structures", label: "Crystal Structures Library" },
    "dft-theory": { key: "public_dft_theory", label: "DFT Theory Lectures" },
    literature: { key: "public_literature", label: "References Library" },
    toolkit: { key: "theory_periodic", label: "Periodic Table & Scientific Calculator" },
    "extension-pdf": { key: "extension_pdf", label: "PDF Reader & Converter Studio" },
    "extension-english-studio": { key: "extension_english_studio", label: "English Writing Studio" },
    scholar: { key: "theory_scholar", label: "Scholar Search Engine" },
    manuscript: { key: "writing_suite", label: "Journal Finder, Plagiarism & Compare 2 Files" },
    calendar: { key: "calendar_sync", label: "Research Calendar & Sync", nonNone: true },
    "weekly-report": { key: "reports_quizzes", label: "Weekly Reports Studio", nonNone: true }
  };

  function _normEm(em) {
    if (typeof global.normalizeEmail === "function") return global.normalizeEmail(em);
    return String(em || "").trim().toLowerCase();
  }

  function _isStrictAdminNow() {
    if (typeof global.isStrictAdminSession === "function") return global.isStrictAdminSession();
    const st = global.STATE;
    const owner = typeof global.OWNER_GOOGLE_EMAIL === "string" ? global.OWNER_GOOGLE_EMAIL.toLowerCase() : "lamvt.skku@gmail.com";
    return Boolean(st && st.auth && st.auth.isAdmin && _normEm(st.auth.email) === owner && !st.adminPreviewUserEmail);
  }

  function _getUserGroupsFor(email) {
    const norm = _normEm(email);
    if (!norm) return [];
    if (typeof global.getGroupsForUserEmail === "function") {
      try { return global.getGroupsForUserEmail(norm) || []; } catch (_) {}
    }
    const grps = (global.STATE && global.STATE.userGroups) || {};
    return Object.values(grps).filter(g => g && Array.isArray(g.members) && g.members.some(m => _normEm(m) === norm));
  }

  function getActiveUserRecord() {
    const st = global.STATE;
    if (!st || !st.auth || !st.auth.isLoggedIn) return null;
    if (st.auth.isAdmin && !st.adminPreviewUserEmail) return null;
    const targetEm = _normEm(st.auth.isAdmin ? st.adminPreviewUserEmail : st.auth.email);
    if (!targetEm) return null;
    if (st.usersRegistry && st.usersRegistry[targetEm]) return st.usersRegistry[targetEm];
    return {
      email: targetEm,
      name: st.auth.name || "Researcher",
      affiliation: st.auth.affiliation || "",
      academicRole: st.auth.academicRole || "PhD Student",
      status: "Active",
      googleLinked: Boolean(st.auth.googleLinked),
      googleEmail: st.auth.googleEmail || ""
    };
  }

  function getActiveEffectivePermissions() {
    if (global.AccessControl && typeof global.AccessControl.getEffectiveAccessContext === "function") {
      const ac = global.AccessControl.getEffectiveAccessContext();
      return {
        ...ac,
        isVisitor: !ac.isLoggedIn || ac.tier === "public"
      };
    }
    const allRoles = getAllRoles();
    if (_isStrictAdminNow()) {
      const sa = allRoles.super_admin || BUILTIN_ROLES.super_admin;
      return {
        isAdmin: true,
        isVisitor: false,
        email: _normEm(global.STATE?.auth?.email || "lamvt.skku@gmail.com"),
        user: null,
        groups: [],
        role: sa,
        effective: { ...sa.permissions },
        sources: {},
        overrideCount: 0
      };
    }
    const st = global.STATE;
    if (!st || !st.auth || !st.auth.isLoggedIn) {
      return {
        isAdmin: false,
        isVisitor: true,
        email: "",
        user: null,
        groups: [],
        role: null,
        effective: {
          public_dashboard: true,
          public_news: true,
          public_cv: true,
          public_dft_theory: false,
          public_literature: false,
          computation_xrd: false,
          computation_castan: false,
          computation_postdata: false,
          computation_mae: false,
          computation_vaspan: false,
          computation_vasp_tutorial: false,
          computation_tb: false,
          computation_structures: false,
          theory_periodic: false,
          extension_pdf: false,
          extension_english_studio: false,
          theory_scholar: false,
          writing_suite: false,
          editorial_desk: "none",
          calendar_sync: "none",
          reports_quizzes: "none",
          data_export: false,
          data_global_sync: false
        },
        sources: {},
        overrideCount: 0
      };
    }
    const u = getActiveUserRecord();
    const groups = u ? _getUserGroupsFor(u.email) : [];
    const ev = evaluateUserPermissions(u, groups);
    return {
      isAdmin: false,
      isVisitor: false,
      email: _normEm(u ? u.email : st.auth.email),
      user: u,
      groups,
      ...ev
    };
  }

  function getEditorialPermissionLevel() {
    const ctx = getActiveEffectivePermissions();
    if (ctx.isAdmin && !ctx.isPreviewingRole && !ctx.isLiveView) return "publish";
    if (ctx.isVisitor || ctx.tier === "public") return "none";
    const v = String(ctx.effective.editorial_desk || "none").toLowerCase();
    if (v === "publish" || v === "draft") return v;
    return "none";
  }

  function canPublishNews() {
    return getEditorialPermissionLevel() === "publish";
  }

  function canDraftNews() {
    const lv = getEditorialPermissionLevel();
    return lv === "draft" || lv === "publish";
  }

  function canEditNewsArticle(article) {
    if (canPublishNews()) return true;
    if (!article) return canDraftNews();
    if (getEditorialPermissionLevel() !== "draft") return false;
    const activeEm = _normEm(getActiveEffectivePermissions().email);
    const subEm = _normEm(article.submitted_by_email);
    const isDraftStatus = String(article.status || "").toLowerCase() === "draft";
    return Boolean(activeEm && subEm && activeEm === subEm && isDraftStatus);
  }

  function canDeleteNewsArticle(article) {
    return canEditNewsArticle(article);
  }

  function canAccessTab(tabId) {
    if (global.AccessControl && typeof global.AccessControl.canAccessModule === "function") {
      return global.AccessControl.canAccessModule(tabId);
    }
    const rule = TAB_PERMISSION_MAP[tabId];
    if (!rule) return true;
    const ctx = getActiveEffectivePermissions();
    if (ctx.isAdmin) return true;
    if (ctx.isVisitor) return false;
    const val = ctx.effective[rule.key];
    return rule.nonNone ? (String(val || "none") !== "none") : Boolean(val);
  }

  function getTabRestrictionReason(tabId) {
    const meta = (global.AccessControl && global.AccessControl.TAB_TO_MODULE && global.AccessControl.TAB_TO_MODULE[tabId]) || TAB_PERMISSION_MAP[tabId];
    if (!meta) return "";
    const ctx = getActiveEffectivePermissions();
    const roleLbl = ctx.role ? ctx.role.label : "Public (Not Signed In)";
    return `${meta.label} is restricted for ${roleLbl}.`;
  }

  function canWriteCalendar() {
    if (global.AccessControl && typeof global.AccessControl.canPerformAction === "function") {
      return global.AccessControl.canPerformAction("calendar.write");
    }
    const ctx = getActiveEffectivePermissions();
    if (ctx.isAdmin) return true;
    if (ctx.isVisitor) return false;
    return String(ctx.effective.calendar_sync || "none") === "write";
  }

  function canExportData() {
    if (global.AccessControl && typeof global.AccessControl.canPerformAction === "function") {
      return global.AccessControl.canPerformAction("data.export");
    }
    const ctx = getActiveEffectivePermissions();
    if (ctx.isAdmin) return true;
    return Boolean(ctx.effective.data_export);
  }

  function getReportsPermissionLevel() {
    const ctx = getActiveEffectivePermissions();
    if (ctx.isAdmin && !ctx.isPreviewingRole && !ctx.isLiveView) return "assign_tasks";
    if (ctx.isVisitor || ctx.tier === "public") return "none";
    return String(ctx.effective.reports_quizzes || "none");
  }

  function applyActiveRbacToDom() {
    if (global.AccessControl && typeof global.AccessControl.applyAccessControlToUi === "function") {
      global.AccessControl.applyAccessControlToUi();
      return;
    }
  }

  global.UserRbacEngine = {
    PERMISSION_GROUPS,
    ALL_PERMISSION_KEYS,
    BUILTIN_ROLES,
    ROLE_ORDER,
    DEFAULT_STORAGE_QUOTA_KB,
    TAB_PERMISSION_MAP,
    hydrateGranularPermissions,
    loadCustomRoles,
    saveCustomRoles,
    mergeIncomingCustomRoles,
    getAllRoles,
    getRolesList,
    createOrUpdateCustomRole,
    resetBuiltInRoleToDefault,
    deleteCustomRole,
    inferRoleIdFromLegacy,
    resolveUserRole,
    evaluateUserPermissions,
    getActiveUserRecord,
    getActiveEffectivePermissions,
    getEditorialPermissionLevel,
    canPublishNews,
    canDraftNews,
    canEditNewsArticle,
    canDeleteNewsArticle,
    canAccessTab,
    getTabRestrictionReason,
    canWriteCalendar,
    canExportData,
    getReportsPermissionLevel,
    applyActiveRbacToDom,
    getKstTodayIsoSafe,
    isUserOnLeaveToday,
    getEffectiveAccountStatus,
    checkLoginAllowed,
    checkAdminSafetyGuardrail,
    getEffectiveStorageQuotaKB,
    computeStorageProfile,
    getKstWeekBounds,
    computeUserQuickCompliance,
    markUnsynced,
    clearUnsynced,
    getUnsyncedState,
    updateUnsyncedUiBadge: _updateUnsyncedUiBadge,
    loadAdminAuditLog,
    appendAdminAuditLog
  };
})(typeof window !== "undefined" ? window : globalThis);
