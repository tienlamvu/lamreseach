/* ============================================================================
   MatSci Hub — v193 Mendeley-Style Smart Reference Manager Engine
   Smart Views, Collections & Groups, Multi-Facet Filtering, Duplicate Merger,
   Right Inspector, 9-Style Citations, Microsoft Word OOXML / Rich-Text Cite,
   Universal Importers (.bib/.ris/.xml/.enw/.json/PDF/arXiv/DOI) & Mendeley Sync
   ============================================================================ */

(function () {
  "use strict";

  const LS_COLLECTIONS_PREFIX = "matsci_rm_collections_v2";
  const LS_GROUPS_PREFIX = "matsci_rm_groups_v2";
  const LS_READ_MAP_PREFIX = "matsci_rm_read_map_v2";
  const LS_MEND_ACCT_PREFIX = "matsci_rm_mendeley_acct_v2";
  const LS_MEND_DISMISSED_PREFIX = "matsci_rm_mendeley_dismissed_v2";
  const LS_DISPLAY = "matsci_rm_display_mode_v1";
  const LS_STYLE = "matsci_rm_cite_style_v1";
  // Legacy v195 global keys (migrated once into signed-in account slot, then deleted so they never leak!)
  const LEGACY_MEND_CLIENT = "matsci_rm_mendeley_client_id_v1";
  const LEGACY_MEND_SECRET = "matsci_rm_mendeley_client_secret_v1";
  const LEGACY_MEND_TOKEN = "matsci_rm_mendeley_token_v1";
  const LEGACY_MEND_REFRESH = "matsci_rm_mendeley_refresh_v1";
  const LEGACY_MEND_SYNC = "matsci_rm_mendeley_last_sync_v1";
  const LEGACY_MEND_DISMISSED = "matsci_rm_mendeley_dismissed_v1";
  const LEGACY_COLLECTIONS = "matsci_rm_collections_v1";
  const LEGACY_GROUPS = "matsci_rm_groups_v1";
  const SS_MEND_PENDING = "matsci_rm_mendeley_oauth_pending";
  const SS_MEND_PENDING_ACCT = "matsci_rm_mendeley_oauth_pending_acct";

  // Capture OAuth redirect parameters immediately before any URL normalization runs
  const _CAPTURED_MEND_HASH = window.location.hash || "";
  const _CAPTURED_MEND_SEARCH = window.location.search || "";
  let _lastRmAccountKey = null;

  const RM_STATE = {
    view: "all", // all | recent_added | recent_read | favorites | my_pubs | unsorted | duplicates | trash | collection | group
    activeFolderName: "",
    sortBy: "added", // added | year | authors | title | journal
    sortDir: "desc",
    displayMode: localStorage.getItem(LS_DISPLAY) || "table",
    citeStyle: localStorage.getItem(LS_STYLE) || "aps",
    inspPaperId: null,
    inspTab: "info", // info | citations | notes
    filtersOpen: false,
    lastFiltered: [],
    readMap: {},
    wordTab: "builder",
    importTab: "doi",
    mendeleyTab: "export_sync"
  };

  window.RM_STATE = RM_STATE;

  // --------------------------------------------------------------------------
  // Per-User Account Isolation & Persistent Mendeley Credential Store
  // --------------------------------------------------------------------------
  function _getCurrentAccountKey() {
    if (typeof STATE === "undefined" || !STATE || !STATE.auth) return "";
    if (!STATE.auth.isLoggedIn && !STATE.auth.isAdmin) return "";
    if (STATE.auth.isAdmin && !STATE.adminPreviewUserEmail) return "admin";
    const emailRaw = STATE.adminPreviewUserEmail || STATE.auth.email || STATE.auth.userEmail || "";
    const norm = typeof normalizeEmail === "function" ? normalizeEmail(emailRaw) : String(emailRaw || "").trim().toLowerCase();
    return norm ? `user::${norm}` : "";
  }

  function _getCurrentAccountLabel() {
    if (typeof STATE === "undefined" || !STATE || !STATE.auth) return "";
    if (!STATE.auth.isLoggedIn && !STATE.auth.isAdmin) return "";
    if (STATE.auth.isAdmin && !STATE.adminPreviewUserEmail) {
      const em = STATE.auth.email || (typeof OWNER_GOOGLE_EMAIL !== "undefined" ? OWNER_GOOGLE_EMAIL : "Administrator");
      return `Administrator (${em})`;
    }
    const em = STATE.adminPreviewUserEmail || STATE.auth.email || STATE.auth.userEmail || "Personal User";
    const nm = STATE.auth.name ? `${STATE.auth.name} — ` : "";
    return `${nm}${em}`;
  }

  function _scopedLsKey(prefix, accountKeyOverride = null) {
    const k = accountKeyOverride !== null ? accountKeyOverride : _getCurrentAccountKey();
    return k ? `${prefix}::${k}` : "";
  }

  function _migrateLegacyMendeleyIntoAccount(accountKey) {
    if (!accountKey) return;
    try {
      const hasLegacy = Boolean(
        localStorage.getItem(LEGACY_MEND_TOKEN) ||
        localStorage.getItem(LEGACY_MEND_CLIENT) ||
        localStorage.getItem(LEGACY_MEND_SECRET)
      );
      if (!hasLegacy) return;
      const targetKey = `${LS_MEND_ACCT_PREFIX}::${accountKey}`;
      if (!localStorage.getItem(targetKey)) {
        const migrated = {
          client_id: localStorage.getItem(LEGACY_MEND_CLIENT) || "",
          client_secret: localStorage.getItem(LEGACY_MEND_SECRET) || "",
          access_token: localStorage.getItem(LEGACY_MEND_TOKEN) || "",
          refresh_token: localStorage.getItem(LEGACY_MEND_REFRESH) || "",
          last_sync: localStorage.getItem(LEGACY_MEND_SYNC) || ""
        };
        localStorage.setItem(targetKey, JSON.stringify(migrated));
      }
      // Remove legacy global keys so they can NEVER leak when logged out or to another user
      localStorage.removeItem(LEGACY_MEND_CLIENT);
      localStorage.removeItem(LEGACY_MEND_SECRET);
      localStorage.removeItem(LEGACY_MEND_TOKEN);
      localStorage.removeItem(LEGACY_MEND_REFRESH);
      localStorage.removeItem(LEGACY_MEND_SYNC);
      if (localStorage.getItem(LEGACY_MEND_DISMISSED) && !localStorage.getItem(`${LS_MEND_DISMISSED_PREFIX}::${accountKey}`)) {
        localStorage.setItem(`${LS_MEND_DISMISSED_PREFIX}::${accountKey}`, localStorage.getItem(LEGACY_MEND_DISMISSED));
      }
      localStorage.removeItem(LEGACY_MEND_DISMISSED);
      localStorage.removeItem(LEGACY_COLLECTIONS);
      localStorage.removeItem(LEGACY_GROUPS);
    } catch (e) {}
  }

  function _isMendeleyVaultAllowedForSession() {
    if (typeof STATE === "undefined" || !STATE || !STATE.auth) return false;
    if (!STATE.auth.isLoggedIn && !STATE.auth.isAdmin) return false;
    // Admin inspecting another user's workspace (Preview Mode) MUST NOT access or overwrite that user's Mendeley OAuth vault!
    if (STATE.auth.isAdmin && STATE.adminPreviewUserEmail) return false;
    return true;
  }

  function _hasLiveMendeleyCreds(creds) {
    if (!creds || typeof creds !== "object") return false;
    const hasTok = Boolean(creds.access_token && String(creds.access_token).trim().length > 24);
    const hasRef = Boolean(creds.refresh_token && creds.client_id && creds.client_secret);
    return hasTok || hasRef;
  }

  function _emptyMendeleyCreds() {
    return {
      client_id: "",
      client_secret: "",
      access_token: "",
      refresh_token: "",
      last_sync: "",
      two_way_sync: true,
      folder_id_map: {},
      redirect_uri: "",
      token_obtained_at: 0,
      updated_at_ms: 0
    };
  }

  function _getUserMendeleyCreds(accountKeyOverride = null) {
    if (accountKeyOverride === null && !_isMendeleyVaultAllowedForSession()) return _emptyMendeleyCreds();
    const key = accountKeyOverride !== null ? accountKeyOverride : _getCurrentAccountKey();
    if (!key) return _emptyMendeleyCreds();
    if (key === "admin") _migrateLegacyMendeleyIntoAccount(key);
    try {
      const raw = localStorage.getItem(`${LS_MEND_ACCT_PREFIX}::${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) || {};
        return {
          client_id: String(parsed.client_id || ""),
          client_secret: String(parsed.client_secret || ""),
          access_token: String(parsed.access_token || ""),
          refresh_token: String(parsed.refresh_token || ""),
          last_sync: String(parsed.last_sync || ""),
          two_way_sync: parsed.two_way_sync !== false,
          folder_id_map: (parsed.folder_id_map && typeof parsed.folder_id_map === "object" && !Array.isArray(parsed.folder_id_map))
            ? { ...parsed.folder_id_map }
            : {},
          redirect_uri: String(parsed.redirect_uri || ""),
          token_obtained_at: Number(parsed.token_obtained_at) || 0,
          updated_at_ms: Number(parsed.updated_at_ms) || 0
        };
      }
    } catch (e) {}
    return _emptyMendeleyCreds();
  }

  // --------------------------------------------------------------------------
  // Cross-Device Encrypted Mendeley Cloud Vault (AES-256-GCM + PBKDF2-SHA256)
  // Allows signing in on ANY other computer with the same account to inherit
  // the live Mendeley connection & Two-Way Sync — ZERO plaintext secrets in cloud!
  // --------------------------------------------------------------------------
  let _mendCloudPushTimer = null;
  let _mendHydrateInFlight = null;
  let _lastAutoSyncedVaultKey = "";

  function _u8ToB64(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function _b64ToU8(b64) {
    const bin = atob(String(b64 || "").replace(/\s+/g, ""));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function _getMendeleyVaultPassphrase(accountKey) {
    const seed = (typeof getBuiltInCloudToken === "function" ? getBuiltInCloudToken() : "") || "matsci-hub-cloud-seed-v211";
    return `MatSciHub::MendeleyCloudVault::v2::${String(accountKey || "").toLowerCase()}::${seed}`;
  }

  async function _deriveMendeleyAesKey(accountKey, saltBytes, usage) {
    const enc = new TextEncoder();
    const baseKey = await window.crypto.subtle.importKey(
      "raw",
      enc.encode(_getMendeleyVaultPassphrase(accountKey)),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );
    return window.crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: saltBytes, iterations: 100000, hash: "SHA-256" },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      [usage]
    );
  }

  async function _encryptMendeleyVault(accountKey, credsObj) {
    if (!accountKey || !credsObj || !window.crypto || !window.crypto.subtle) return null;
    const payload = {
      client_id: String(credsObj.client_id || ""),
      client_secret: String(credsObj.client_secret || ""),
      access_token: String(credsObj.access_token || ""),
      refresh_token: String(credsObj.refresh_token || ""),
      last_sync: String(credsObj.last_sync || ""),
      two_way_sync: credsObj.two_way_sync !== false,
      folder_id_map: (credsObj.folder_id_map && typeof credsObj.folder_id_map === "object") ? credsObj.folder_id_map : {},
      redirect_uri: String(credsObj.redirect_uri || ""),
      token_obtained_at: Number(credsObj.token_obtained_at) || 0,
      updated_at_ms: Number(credsObj.updated_at_ms) || Date.now()
    };
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const key = await _deriveMendeleyAesKey(accountKey, salt, "encrypt");
    const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
    const ctBuf = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plainBytes);
    return {
      v: 2,
      alg: "AES-256-GCM",
      salt: _u8ToB64(salt),
      iv: _u8ToB64(iv),
      ct: _u8ToB64(new Uint8Array(ctBuf)),
      connected: _hasLiveMendeleyCreds(payload),
      disconnected: false,
      two_way_sync: payload.two_way_sync,
      last_sync: payload.last_sync,
      updated_at_ms: payload.updated_at_ms
    };
  }

  async function _decryptMendeleyVault(accountKey, vaultObj) {
    if (!accountKey || !vaultObj || typeof vaultObj !== "object") return null;
    if (vaultObj.disconnected || !vaultObj.ct || !vaultObj.iv || !vaultObj.salt) return null;
    if (!window.crypto || !window.crypto.subtle) return null;
    try {
      const salt = _b64ToU8(vaultObj.salt);
      const iv = _b64ToU8(vaultObj.iv);
      const ct = _b64ToU8(vaultObj.ct);
      const key = await _deriveMendeleyAesKey(accountKey, salt, "decrypt");
      const plainBuf = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
      const parsed = JSON.parse(new TextDecoder("utf-8").decode(new Uint8Array(plainBuf)));
      if (!parsed || typeof parsed !== "object") return null;
      return {
        client_id: String(parsed.client_id || ""),
        client_secret: String(parsed.client_secret || ""),
        access_token: String(parsed.access_token || ""),
        refresh_token: String(parsed.refresh_token || ""),
        last_sync: String(parsed.last_sync || vaultObj.last_sync || ""),
        two_way_sync: parsed.two_way_sync !== false,
        folder_id_map: (parsed.folder_id_map && typeof parsed.folder_id_map === "object" && !Array.isArray(parsed.folder_id_map))
          ? { ...parsed.folder_id_map }
          : {},
        redirect_uri: String(parsed.redirect_uri || ""),
        token_obtained_at: Number(parsed.token_obtained_at) || 0,
        updated_at_ms: Number(parsed.updated_at_ms || vaultObj.updated_at_ms) || Date.now()
      };
    } catch (e) {
      console.warn("Mendeley cloud vault decrypt notice:", e?.message || e);
      return null;
    }
  }

  function _getCloudVaultForAccount(accountKey) {
    if (!accountKey || typeof STATE === "undefined" || !STATE) return null;
    if (accountKey === "admin") {
      return (STATE.masterData && STATE.masterData.mendeley_cloud_vault && typeof STATE.masterData.mendeley_cloud_vault === "object")
        ? STATE.masterData.mendeley_cloud_vault
        : null;
    }
    if (accountKey.startsWith("user::")) {
      const email = accountKey.slice(6);
      const u = STATE.usersRegistry && STATE.usersRegistry[email];
      const ws = u && u.workspace;
      return (ws && ws.mendeley_cloud_vault && typeof ws.mendeley_cloud_vault === "object")
        ? ws.mendeley_cloud_vault
        : null;
    }
    return null;
  }

  function _setCloudVaultForAccount(accountKey, vaultObj) {
    if (!accountKey || typeof STATE === "undefined" || !STATE) return false;
    if (accountKey === "admin") {
      if (!STATE.masterData) STATE.masterData = {};
      STATE.masterData.mendeley_cloud_vault = vaultObj;
      return true;
    }
    if (accountKey.startsWith("user::")) {
      const email = accountKey.slice(6);
      const u = STATE.usersRegistry && STATE.usersRegistry[email];
      if (!u) return false;
      u.workspace = u.workspace || { schedule: [], papers: [], structures: [], expReportRows: [], litReportRows: [] };
      u.workspace.mendeley_cloud_vault = vaultObj;
      u.updatedAtMs = Date.now();
      if (typeof getGmt9NowStr === "function") u.lastUpdatedAt = getGmt9NowStr();
      if (typeof persistUsersRegistryLocal === "function") persistUsersRegistryLocal();
      return true;
    }
    return false;
  }

  function _patchLocalStaticDbVaultOnly(accountKey, vaultObj) {
    try {
      const raw = localStorage.getItem("matsci_static_db_v4");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return;
      if (accountKey === "admin") {
        parsed.mendeley_cloud_vault = vaultObj;
      } else if (accountKey.startsWith("user::")) {
        const em = accountKey.slice(6);
        if (parsed.users_registry && parsed.users_registry[em]) {
          parsed.users_registry[em].workspace = parsed.users_registry[em].workspace || {};
          parsed.users_registry[em].workspace.mendeley_cloud_vault = vaultObj;
        }
      }
      localStorage.setItem("matsci_static_db_v4", JSON.stringify(parsed));
    } catch (e) {}
  }

  async function _encryptAndAttachVaultToMemory(accountKey, credsObj) {
    if (!accountKey || !_isMendeleyVaultAllowedForSession() || !_hasLiveMendeleyCreds(credsObj)) return null;
    try {
      const vaultObj = await _encryptMendeleyVault(accountKey, credsObj);
      if (!vaultObj) return null;
      _setCloudVaultForAccount(accountKey, vaultObj);
      _patchLocalStaticDbVaultOnly(accountKey, vaultObj);
      return vaultObj;
    } catch (e) {
      return null;
    }
  }

  function _scheduleMendeleyVaultCloudPush(accountKey, credsObj, opts = {}) {
    if (!accountKey || !_isMendeleyVaultAllowedForSession()) return;
    if (accountKey !== _getCurrentAccountKey()) return;
    // CRITICAL SAFETY GATE: NEVER push to GitHub Cloud before initial live DB hydration finishes!
    if (!window._DATA_JSON_LOADED || !window._CLOUD_DB_INITIAL_SYNC_DONE) return;
    const isDisconnect = Boolean(opts.disconnected);
    if (!isDisconnect && !_hasLiveMendeleyCreds(credsObj)) return;

    const doPush = async () => {
      try {
        if (!window._DATA_JSON_LOADED || !window._CLOUD_DB_INITIAL_SYNC_DONE) return;
        let vaultObj;
        if (isDisconnect) {
          vaultObj = {
            v: 2,
            alg: "AES-256-GCM",
            connected: false,
            disconnected: true,
            two_way_sync: false,
            last_sync: "",
            updated_at_ms: Number(opts.updatedAtMs) || Date.now()
          };
        } else {
          vaultObj = await _encryptMendeleyVault(accountKey, credsObj);
          if (!vaultObj) return;
        }
        if (!_setCloudVaultForAccount(accountKey, vaultObj)) return;
        // Patch ONLY mendeley_cloud_vault in local cache (NEVER touch papers / structures / master_updated_at!)
        _patchLocalStaticDbVaultOnly(accountKey, vaultObj);
        rmUpdateMendeleyStatusBadge();
        if (typeof syncDatabaseToCloudInstant === "function") {
          await syncDatabaseToCloudInstant(opts.reason || "Mendeley Vault Sync", true, { vaultOnly: true });
        }
      } catch (err) {
        console.warn("Mendeley cloud vault push notice:", err);
      }
    };

    if (_mendCloudPushTimer) {
      clearTimeout(_mendCloudPushTimer);
      _mendCloudPushTimer = null;
    }
    if (opts.immediate) {
      doPush();
    } else {
      _mendCloudPushTimer = setTimeout(() => {
        _mendCloudPushTimer = null;
        doPush();
      }, 450);
    }
  }

  async function rmHydrateMendeleyFromCloudVault(opts = {}) {
    if (!_isMendeleyVaultAllowedForSession()) {
      rmUpdateMendeleyStatusBadge();
      return { status: "blocked" };
    }
    const key = _getCurrentAccountKey();
    if (!key) {
      rmUpdateMendeleyStatusBadge();
      return { status: "logged_out" };
    }
    if (_mendHydrateInFlight) return _mendHydrateInFlight;

    const run = (async () => {
      const localCreds = _getUserMendeleyCreds(key);
      const localHasLive = _hasLiveMendeleyCreds(localCreds);
      const localTs = Number(localCreds.updated_at_ms) || (localHasLive ? 1 : 0);
      const cloudVault = _getCloudVaultForAccount(key);
      const cloudTs = Number(cloudVault && cloudVault.updated_at_ms) || 0;

      // Case 1: Remote explicit Disconnect Tombstone newer than local credentials
      if (cloudVault && cloudVault.disconnected && cloudTs > localTs) {
        _clearUserMendeleyCreds(key, { skipCloud: true });
        rmUpdateMendeleyStatusBadge();
        const modal = document.getElementById("rm-mendeley-modal");
        if (modal && modal.classList.contains("open")) {
          ["rm-mend-client-id", "rm-mend-client-secret", "rm-mend-token"].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = "";
          });
        }
        return { status: "disconnected_from_cloud" };
      }

      // Case 2: Cloud vault has live encrypted credentials newer than local (e.g., Machine #2 login or Machine #1 token refresh!)
      if (cloudVault && !cloudVault.disconnected && cloudVault.ct && (!localHasLive || cloudTs > localTs)) {
        const decrypted = await _decryptMendeleyVault(key, cloudVault);
        if (decrypted && _hasLiveMendeleyCreds(decrypted)) {
          const wasDisconnectedLocally = !localHasLive;
          _saveUserMendeleyCreds(decrypted, key, { skipCloud: true, updatedAtMs: decrypted.updated_at_ms || cloudTs });
          rmUpdateMendeleyStatusBadge();

          // Live-update modal fields if Mendeley modal is already open
          const modal = document.getElementById("rm-mendeley-modal");
          if (modal && modal.classList.contains("open")) {
            const cidEl = document.getElementById("rm-mend-client-id");
            if (cidEl) cidEl.value = decrypted.client_id || "";
            const secEl = document.getElementById("rm-mend-client-secret");
            if (secEl) secEl.value = decrypted.client_secret || "";
            const tokEl = document.getElementById("rm-mend-token");
            if (tokEl) tokEl.value = decrypted.access_token || "";
            const twCb = document.getElementById("rm-mend-twoway-cb");
            if (twCb) twCb.checked = decrypted.two_way_sync !== false;
          }

          if (wasDisconnectedLocally) {
            const sessionTag = `${key}::${cloudTs}`;
            if (_lastAutoSyncedVaultKey !== sessionTag) {
              _lastAutoSyncedVaultKey = sessionTag;
              const modeTxt = decrypted.two_way_sync !== false ? "Two-Way Sync" : "One-Way Sync";
              if (typeof showToast === "function" && !opts.silentToast) {
                showToast(`☁️ Restored your Mendeley ${modeTxt} connection from cloud!`, "success");
              }
              if (opts.allowAutoSync !== false && typeof window.rmSyncFromMendeleyApi === "function") {
                setTimeout(() => {
                  if (_getCurrentAccountKey() === key && _isMendeleyVaultAllowedForSession()) {
                    window.rmSyncFromMendeleyApi({ includeDismissed: false, quiet: true });
                  }
                }, 400);
              }
            }
          }
          return { status: "hydrated_from_cloud", wasDisconnectedLocally };
        }
      }

      // Case 3: Local device (Machine #1) already connected before v211 (or has newer local creds) -> auto-upload encrypted vault to cloud!
      // STRICT GATE: Only upload AFTER live GitHub Cloud pull has completed so we never push stale/empty pre-boot state!
      if (localHasLive && window._DATA_JSON_LOADED && window._CLOUD_DB_INITIAL_SYNC_DONE && (!cloudVault || localTs > cloudTs)) {
        const stampedTs = localCreds.updated_at_ms || Date.now();
        if (!localCreds.updated_at_ms) {
          _saveUserMendeleyCreds({ updated_at_ms: stampedTs }, key, { skipCloud: true, updatedAtMs: stampedTs });
        }
        _scheduleMendeleyVaultCloudPush(key, { ...localCreds, updated_at_ms: stampedTs }, {
          immediate: Boolean(opts.immediateUpload),
          reason: "Sync Existing Mendeley Connection to Cloud"
        });
        return { status: "uploaded_local_to_cloud" };
      }

      rmUpdateMendeleyStatusBadge();
      return { status: "in_sync" };
    })();

    _mendHydrateInFlight = run;
    try {
      return await run;
    } finally {
      _mendHydrateInFlight = null;
    }
  }
  window.rmHydrateMendeleyFromCloudVault = rmHydrateMendeleyFromCloudVault;
  window._rmEncryptMendeleyVault = _encryptMendeleyVault;
  window._rmDecryptMendeleyVault = _decryptMendeleyVault;

  function _saveUserMendeleyCreds(patch, accountKeyOverride = null, opts = {}) {
    if (accountKeyOverride === null && !_isMendeleyVaultAllowedForSession()) return null;
    const key = accountKeyOverride !== null ? accountKeyOverride : _getCurrentAccountKey();
    if (!key) return null;
    const prev = _getUserMendeleyCreds(key);
    const ts = Number(opts.updatedAtMs) || Date.now();
    const next = { ...prev, ...(patch || {}), updated_at_ms: ts };
    if (patch && patch.access_token && patch.access_token !== prev.access_token && !patch.token_obtained_at) {
      next.token_obtained_at = Date.now();
    }
    try {
      localStorage.setItem(`${LS_MEND_ACCT_PREFIX}::${key}`, JSON.stringify(next));
    } catch (e) {}
    if (!opts.skipCloud && _hasLiveMendeleyCreds(next)) {
      _scheduleMendeleyVaultCloudPush(key, next, {
        immediate: Boolean(opts.immediate),
        reason: opts.reason || "Mendeley Cross-Device Sync"
      });
    }
    return next;
  }

  function _clearUserMendeleyCreds(accountKeyOverride = null, opts = {}) {
    const key = accountKeyOverride !== null ? accountKeyOverride : _getCurrentAccountKey();
    if (!key) return;
    try {
      localStorage.removeItem(`${LS_MEND_ACCT_PREFIX}::${key}`);
    } catch (e) {}
    if (!opts.skipCloud) {
      _scheduleMendeleyVaultCloudPush(key, null, {
        disconnected: true,
        immediate: true,
        updatedAtMs: Date.now(),
        reason: "Mendeley Disconnect"
      });
    }
  }

  function _loadAccountReadMap() {
    const lsKey = _scopedLsKey(LS_READ_MAP_PREFIX);
    if (!lsKey) {
      RM_STATE.readMap = {};
      return;
    }
    try {
      RM_STATE.readMap = JSON.parse(localStorage.getItem(lsKey) || "{}") || {};
    } catch (e) {
      RM_STATE.readMap = {};
    }
  }

  function _purgeStaleFolderLocalStorage() {
    try {
      localStorage.removeItem(LEGACY_COLLECTIONS);
      localStorage.removeItem(LEGACY_GROUPS);
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith(LS_COLLECTIONS_PREFIX + "::") || k.startsWith(LS_GROUPS_PREFIX + "::"))) {
          toRemove.push(k);
        }
      }
      toRemove.forEach(k => localStorage.removeItem(k));
    } catch (e) {}
  }
  _purgeStaleFolderLocalStorage();

  let _rmFoldersOwnerKey = "";

  function _getAuthoritativeWorkspaceFolders(accountKey) {
    if (!accountKey || typeof STATE === "undefined" || !STATE) {
      return { cols: [], grps: [] };
    }
    if (accountKey === "admin") {
      const cols = (STATE.masterData && Array.isArray(STATE.masterData.ref_collections)) ? STATE.masterData.ref_collections : [];
      const grps = (STATE.masterData && Array.isArray(STATE.masterData.ref_groups)) ? STATE.masterData.ref_groups : [];
      return { cols: [...cols], grps: [...grps] };
    }
    if (accountKey.startsWith("user::")) {
      const email = accountKey.slice(6);
      const u = STATE.usersRegistry && STATE.usersRegistry[email];
      const ws = (u && u.workspace) || {};
      return {
        cols: Array.isArray(ws.ref_collections) ? [...ws.ref_collections] : [],
        grps: Array.isArray(ws.ref_groups) ? [...ws.ref_groups] : []
      };
    }
    return { cols: [], grps: [] };
  }

  function rmOnAuthStateChanged() {
    const curKey = _getCurrentAccountKey();
    if (curKey === _lastRmAccountKey) {
      rmUpdateMendeleyStatusBadge();
      if (curKey && _isMendeleyVaultAllowedForSession() && window._DATA_JSON_LOADED && window._CLOUD_DB_INITIAL_SYNC_DONE) {
        rmHydrateMendeleyFromCloudVault({ allowAutoSync: true });
      }
      return;
    }
    _lastRmAccountKey = curKey;
    _lastAutoSyncedVaultKey = "";
    _rmFoldersOwnerKey = "";
    rmCloseInspector();
    if (typeof STATE !== "undefined" && STATE.selectedPaperIds) STATE.selectedPaperIds.clear();
    RM_STATE.view = "all";
    RM_STATE.activeFolderName = "";
    RM_STATE.search = "";
    RM_STATE.filterAuthor = "";
    RM_STATE.filterTag = "";
    RM_STATE.filterJournal = "";
    RM_STATE.filterYear = "";
    _loadAccountReadMap();

    if (!curKey) {
      if (typeof STATE !== "undefined" && STATE) {
        STATE.refCollections = [];
        STATE.refGroups = [];
        STATE.mendeleyDismissed = [];
      }
      // Logged out: close any reference/Mendeley modals & clear sensitive inputs from DOM (per-user storage stays safely preserved!)
      ["rm-mendeley-modal", "rm-import-modal", "rm-word-modal", "paper-modal"].forEach(id => {
        if (typeof closeModal === "function") closeModal(id);
      });
      ["rm-mend-client-id", "rm-mend-client-secret", "rm-mend-token"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });
    } else {
      // Logged in: hydrate strictly from this account's own authoritative workspace (never leaking previous account's folders!)
      const authFolders = _getAuthoritativeWorkspaceFolders(curKey);
      if (typeof STATE !== "undefined" && STATE) {
        STATE.refCollections = authFolders.cols;
        STATE.refGroups = authFolders.grps;
      }
      _rmFoldersOwnerKey = curKey;
      if (_isMendeleyVaultAllowedForSession()) {
        _getUserMendeleyCreds(curKey);
        if (window._DATA_JSON_LOADED && window._CLOUD_DB_INITIAL_SYNC_DONE) {
          rmHydrateMendeleyFromCloudVault({ allowAutoSync: true });
        }
      }
    }
    rmUpdateMendeleyStatusBadge();
  }
  window.rmOnAuthStateChanged = rmOnAuthStateChanged;

  // --------------------------------------------------------------------------
  // Helper Utilities
  // --------------------------------------------------------------------------
  function _esc(s) {
    if (typeof escapeHtml === "function") return escapeHtml(String(s == null ? "" : s));
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _xmlEsc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function _cleanText(s) {
    if (typeof cleanScientificPlainText === "function") return cleanScientificPlainText(String(s || ""));
    return String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }

  function _renderTitle(s) {
    if (typeof renderScientificTitle === "function") return renderScientificTitle(String(s || ""));
    return _esc(s || "");
  }

  function _normSearch(s) {
    if (typeof _normalizeSubSupForSearch === "function") return _normalizeSubSupForSearch(String(s || "").toLowerCase());
    return String(s || "").toLowerCase();
  }

  function _normDoi(raw) {
    if (typeof normalizeDoiClient === "function") return normalizeDoiClient(raw);
    return String(raw || "").trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "").toLowerCase();
  }

  function _normTitleKey(title) {
    return _cleanText(title || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  }

  function _canEditPaper(p) {
    if (!STATE || !STATE.auth || !STATE.auth.isLoggedIn) return false;
    if (STATE.auth.isAdmin) return true;
    return !p || !p._sharedFromAdmin;
  }

  function _isLoggedInAny() {
    return Boolean(STATE && STATE.auth && (STATE.auth.isLoggedIn || STATE.auth.isAdmin));
  }

  function _getPaperAddedMs(p) {
    if (!p) return 0;
    if (typeof p.added_at === "number" && p.added_at > 1e9) return p.added_at;
    if (typeof p.added_at === "string" && p.added_at) {
      const parsed = Date.parse(p.added_at);
      if (!isNaN(parsed)) return parsed;
    }
    const numId = Number(p.id);
    if (numId > 1e12) return numId;
    // Deterministic fallback for small integer seed IDs
    const yr = parseInt(p.year, 10) || 2024;
    return Date.UTC(Math.min(2026, Math.max(1990, yr)), 0, 1) + (numId % 100000);
  }

  function _formatShortDate(ms) {
    if (!ms || ms < 1e9) return "—";
    const d = new Date(ms);
    if (isNaN(d.getTime())) return "—";
    return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
  }

  function _getPaperReadMs(p) {
    if (!p) return 0;
    const fromObj = Number(p.last_read_at) || 0;
    const fromLs = Number(RM_STATE.readMap[String(p.id)]) || 0;
    return Math.max(fromObj, fromLs);
  }

  function _isMyPublication(p) {
    if (!p) return false;
    if (p.is_my_pub === true) return true;
    if (p.is_my_pub === false) return false;
    const profName = (STATE && STATE.profile && STATE.profile.name) ? STATE.profile.name.toLowerCase() : "vu tien lam";
    const auth = (p.authors || "").toLowerCase();
    if (!auth) return false;
    if (auth.includes("vu tien lam") || auth.includes("tien lam vu") || auth.includes("tien-lam vu") || auth.includes("lam, vu tien")) {
      return true;
    }
    if (profName && profName.length > 4 && auth.includes(profName)) return true;
    return false;
  }

  function _ensurePaperArrays(p) {
    if (!p) return;
    if (!Array.isArray(p.collections)) {
      p.collections = typeof p.collections === "string"
        ? p.collections.split(",").map(x => x.trim()).filter(Boolean)
        : [];
    }
    if (!Array.isArray(p.groups)) {
      p.groups = typeof p.groups === "string"
        ? p.groups.split(",").map(x => x.trim()).filter(Boolean)
        : [];
    }
  }

  function _getOwnAccountPapers() {
    if (!_isLoggedInAny()) return [];
    return (STATE.papers || []).filter(p => p && !p._fromUserEmail && !p._sharedFromAdmin);
  }

  // --------------------------------------------------------------------------
  // Collections & Groups Registry Management (Strictly Scoped Per Account)
  // --------------------------------------------------------------------------
  function rmEnsureFolderLists() {
    const curKey = _getCurrentAccountKey();
    if (!_isLoggedInAny() || !curKey) {
      STATE.refCollections = [];
      STATE.refGroups = [];
      _rmFoldersOwnerKey = "";
      return;
    }
    const colSet = new Set();
    const grpSet = new Set();

    const addFrom = (arr, target) => {
      if (Array.isArray(arr)) {
        arr.forEach(v => {
          const s = String(v || "").trim();
          if (s) target.add(s);
        });
      }
    };

    // Only keep in-memory STATE.refCollections / STATE.refGroups if they actually belong to THIS account!
    if (_rmFoldersOwnerKey === curKey) {
      addFrom(STATE.refCollections, colSet);
      addFrom(STATE.refGroups, grpSet);
    }

    // Authoritative workspace folders strictly for THIS account (never cross-contaminate Admin <-> User!)
    const authFolders = _getAuthoritativeWorkspaceFolders(curKey);
    addFrom(authFolders.cols, colSet);
    addFrom(authFolders.grps, grpSet);

    // Folders referenced by THIS account's own papers
    _getOwnAccountPapers().forEach(p => {
      _ensurePaperArrays(p);
      addFrom(p.collections, colSet);
      addFrom(p.groups, grpSet);
    });

    STATE.refCollections = Array.from(colSet).sort((a, b) => a.localeCompare(b));
    STATE.refGroups = Array.from(grpSet).sort((a, b) => a.localeCompare(b));
    _rmFoldersOwnerKey = curKey;
  }

  function rmPersistFolderLists(saveCloud = true, overwriteStorage = false) {
    const curKey = _getCurrentAccountKey();
    if (!_isLoggedInAny() || !curKey) return;
    if (!overwriteStorage) {
      rmEnsureFolderLists();
    } else {
      STATE.refCollections = Array.from(new Set((STATE.refCollections || []).map(x => String(x || "").trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));
      STATE.refGroups = Array.from(new Set((STATE.refGroups || []).map(x => String(x || "").trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));
      _rmFoldersOwnerKey = curKey;
    }

    if (curKey === "admin" && STATE.masterData) {
      STATE.masterData.ref_collections = [...STATE.refCollections];
      STATE.masterData.ref_groups = [...STATE.refGroups];
    } else if (curKey.startsWith("user::") && STATE.usersRegistry) {
      const email = curKey.slice(6);
      const u = STATE.usersRegistry[email];
      if (u) {
        u.workspace = u.workspace || {};
        u.workspace.ref_collections = [...STATE.refCollections];
        u.workspace.ref_groups = [...STATE.refGroups];
        u.workspace._folderSanitizedV202 = true;
        if (typeof persistUsersRegistryLocal === "function") persistUsersRegistryLocal();
      }
    }

    if (saveCloud && typeof saveStaticDb === "function") {
      saveStaticDb();
    }
  }

  function rmPersistPaperChanges(activityAction, activityDetail) {
    if (activityAction && typeof recordUserActivity === "function") {
      recordUserActivity("References", activityAction, activityDetail || "");
    }
    if (STATE.masterData && STATE.auth && STATE.auth.isAdmin && !STATE.adminPreviewUserEmail) {
      STATE.masterData.papers = (STATE.papers || []).filter(p => !p._fromUserEmail);
    }
    rmPersistFolderLists(false);
    if (typeof saveStaticDb === "function") {
      saveStaticDb();
    }
    if (typeof applyActiveWorkspaceData === "function" && (!shouldUseBackendApi || !shouldUseBackendApi())) {
      applyActiveWorkspaceData();
    }
    rmRenderSidebar();
    rmRenderPapersList();
    if (RM_STATE.inspPaperId) rmRenderInspector();
  }

  // --------------------------------------------------------------------------
  // Duplicate Detection Engine
  // --------------------------------------------------------------------------
  function rmFindDuplicateGroups(papers) {
    const active = (papers || []).filter(p => !p.in_trash);
    const parent = new Map();
    active.forEach(p => parent.set(p.id, p.id));

    const find = (x) => {
      let cur = x;
      while (parent.get(cur) !== cur) cur = parent.get(cur);
      return cur;
    };
    const union = (a, b) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };

    const doiMap = new Map();
    const titleMap = new Map();

    active.forEach(p => {
      const nd = _normDoi(p.doi);
      if (nd) {
        if (doiMap.has(nd)) union(doiMap.get(nd), p.id);
        else doiMap.set(nd, p.id);
      }
      const tk = _normTitleKey(p.title);
      if (tk && tk.length >= 14) {
        const key = `${tk}__${p.year || ""}`;
        if (titleMap.has(key)) union(titleMap.get(key), p.id);
        else titleMap.set(key, p.id);
        if (titleMap.has(tk)) union(titleMap.get(tk), p.id);
        else titleMap.set(tk, p.id);
      }
    });

    const buckets = new Map();
    active.forEach(p => {
      const r = find(p.id);
      if (!buckets.has(r)) buckets.set(r, []);
      buckets.get(r).push(p);
    });

    const groups = [];
    buckets.forEach(list => {
      if (list.length > 1) {
        list.sort((a, b) => (_cleanText(b.abstract).length + (b.doi ? 500 : 0)) - (_cleanText(a.abstract).length + (a.doi ? 500 : 0)));
        groups.push(list);
      }
    });
    return groups;
  }

  window.rmMergeDuplicateCluster = function (idsCsv) {
    if (!requireAdminAuth()) return;
    const ids = String(idsCsv || "").split(",").map(Number).filter(Boolean);
    if (ids.length < 2) return;
    const papers = ids.map(id => (STATE.papers || []).find(p => Number(p.id) === id)).filter(Boolean);
    if (papers.length < 2) return;

    // Pick richest record as master
    papers.sort((a, b) => {
      const score = x => (_cleanText(x.abstract).length) + (x.doi ? 500 : 0) + (x.volume ? 100 : 0) + (x.pages ? 100 : 0) + (x.pdf_url ? 200 : 0) + (x.notes ? x.notes.length : 0);
      return score(b) - score(a);
    });
    const master = papers[0];
    const extras = papers.slice(1);
    _ensurePaperArrays(master);

    const colSet = new Set(master.collections);
    const grpSet = new Set(master.groups);
    const tagSet = new Set((master.characterization_tags || "").split(",").map(x => x.trim()).filter(Boolean));
    const noteParts = master.notes ? [master.notes.trim()] : [];

    extras.forEach(ex => {
      _ensurePaperArrays(ex);
      if (!master.doi && ex.doi) master.doi = ex.doi;
      if (!master.volume && ex.volume) master.volume = ex.volume;
      if (!master.issue && ex.issue) master.issue = ex.issue;
      if (!master.pages && ex.pages) master.pages = ex.pages;
      if (!master.pdf_url && ex.pdf_url) master.pdf_url = ex.pdf_url;
      if (!master.abstract && ex.abstract) master.abstract = ex.abstract;
      if (!master.material_system && ex.material_system) master.material_system = ex.material_system;
      if ((ex.citation_count || 0) > (master.citation_count || 0)) master.citation_count = ex.citation_count;
      if (ex.favorite) master.favorite = true;
      if (ex.is_my_pub) master.is_my_pub = true;
      if (ex.in_weekly_report) master.in_weekly_report = 1;
      ex.collections.forEach(c => colSet.add(c));
      ex.groups.forEach(g => grpSet.add(g));
      (ex.characterization_tags || "").split(",").map(x => x.trim()).filter(Boolean).forEach(t => tagSet.add(t));
      if (ex.notes && ex.notes.trim() && !noteParts.includes(ex.notes.trim())) {
        noteParts.push(ex.notes.trim());
      }
      ex.in_trash = true;
      ex.trashed_at = Date.now();
    });

    master.collections = Array.from(colSet);
    master.groups = Array.from(grpSet);
    master.characterization_tags = Array.from(tagSet).join(", ");
    master.notes = noteParts.join("\n---\n");

    rmPersistPaperChanges("Merged Duplicates", `Merged ${papers.length} copies of "${_cleanText(master.title).slice(0, 60)}"`);
    if (_isMendeleyTwoWayActive()) {
      (async () => {
        if (_isOwnEditablePaper(master)) await rmPushUpdateToMendeley(master, { silent: true });
        for (const ex of extras) {
          if (_isOwnEditablePaper(ex) && ex.mendeley_id) {
            await rmPushTrashToMendeley(ex, { silent: true });
          }
        }
      })();
      showToast(`✅ Merged ${papers.length} duplicate entries & synced to Mendeley (extras moved to Trash).`, "success");
    } else {
      showToast(`✅ Merged ${papers.length} duplicate entries into 1 clean record (extras moved to Trash).`, "success");
    }
  };

  // --------------------------------------------------------------------------
  // Author Parsing & 9-Style Citation Formatting Engine
  // --------------------------------------------------------------------------
  function rmParseAuthors(rawAuthors) {
    const str = _cleanText(rawAuthors || "");
    if (!str) return [{ first: "", last: "Unknown", initials: "" }];

    let parts = [];
    if (str.includes(";")) {
      parts = str.split(";").map(s => s.trim()).filter(Boolean);
    } else if (/\band\b/i.test(str) && !str.includes(",")) {
      parts = str.split(/\s+and\s+/i).map(s => s.trim()).filter(Boolean);
    } else if (/\s+and\s+/i.test(str)) {
      // BibTeX style: "Last, First and Last2, First2" or "First Last and First2 Last2"
      parts = str.split(/\s+and\s+/i).map(s => s.trim()).filter(Boolean);
    } else {
      const commaParts = str.split(",").map(s => s.trim()).filter(Boolean);
      // Detect "Last, First" single author vs "First Last, First2 Last2"
      if (commaParts.length === 2 && !commaParts[0].includes(" ") && commaParts[1].split(/\s+/).length <= 3) {
        parts = [str];
      } else {
        parts = commaParts;
      }
    }

    return parts.map(token => {
      token = token.replace(/^and\s+/i, "").trim();
      if (!token) return null;
      let first = "";
      let last = "";
      if (token.includes(",")) {
        const [l, ...rest] = token.split(",");
        last = (l || "").trim();
        first = rest.join(" ").trim();
      } else {
        const words = token.split(/\s+/).filter(Boolean);
        if (words.length === 1) {
          last = words[0];
        } else {
          last = words[words.length - 1];
          first = words.slice(0, -1).join(" ");
        }
      }
      const initials = first
        .split(/[\s-]+/)
        .filter(Boolean)
        .map(w => w[0].toUpperCase() + ".")
        .join(" ");
      return { first, last, initials };
    }).filter(Boolean);
  }

  function _fmtAuthInitialsFirst(list, maxEtAl = 8, useAmp = false) {
    if (!list.length) return "Unknown";
    const fmtOne = a => (a.initials ? `${a.initials} ${a.last}` : a.last);
    if (list.length > maxEtAl) return `${fmtOne(list[0])} et al.`;
    if (list.length === 1) return fmtOne(list[0]);
    if (list.length === 2) return `${fmtOne(list[0])} ${useAmp ? "&" : "and"} ${fmtOne(list[1])}`;
    return `${list.slice(0, -1).map(fmtOne).join(", ")}, ${useAmp ? "&" : "and"} ${fmtOne(list[list.length - 1])}`;
  }

  function _fmtAuthLastFirst(list, sep = ", ", amp = " & ", maxEtAl = 8) {
    if (!list.length) return "Unknown";
    const fmtOne = a => (a.initials ? `${a.last}, ${a.initials}` : a.last);
    if (list.length > maxEtAl) return `${fmtOne(list[0])} et al.`;
    if (list.length === 1) return fmtOne(list[0]);
    if (list.length === 2) return `${fmtOne(list[0])}${amp}${fmtOne(list[1])}`;
    return `${list.slice(0, -1).map(fmtOne).join(sep)}${amp}${fmtOne(list[list.length - 1])}`;
  }

  function rmFormatBibtexEntry(p) {
    const authors = rmParseAuthors(p.authors);
    const firstLast = (authors[0]?.last || "Ref").replace(/[^A-Za-z0-9]/g, "") || "Ref";
    const key = `${firstLast}${p.year || 2026}_${String(p.id).slice(-4)}`;
    const typeMap = {
      "Journal Article": "article",
      "Book": "book",
      "Conference Proceedings": "inproceedings",
      "Preprint": "misc",
      "Thesis": "phdthesis",
      "Software / Manual": "manual"
    };
    const bibType = typeMap[p.ref_type] || "article";
    const bibAuth = authors.map(a => a.first ? `${a.last}, ${a.first}` : a.last).join(" and ");
    const lines = [
      `@${bibType}{${key},`,
      `  title = {${_cleanText(p.title || "")}},`,
      `  author = {${bibAuth || p.authors || ""}},`,
      `  journal = {${_cleanText(p.journal || "")}},`,
      `  year = {${p.year || 2026}}`
    ];
    if (p.volume) lines.push(`  volume = {${p.volume}}`);
    if (p.issue) lines.push(`  number = {${p.issue}}`);
    if (p.pages) lines.push(`  pages = {${p.pages}}`);
    if (p.doi) lines.push(`  doi = {${p.doi}}`);
    if (p.pdf_url) lines.push(`  url = {${p.pdf_url}}`);
    if (p.characterization_tags) lines.push(`  keywords = {${p.characterization_tags}}`);
    if (Array.isArray(p.groups) && p.groups.length > 0) lines.push(`  mendeley-groups = {${p.groups.join(",")}}`);
    if (p.abstract) lines.push(`  abstract = {${_cleanText(p.abstract).replace(/[{}]/g, "")}}`);
    // Join with trailing commas on all interior lines
    const body = lines.slice(1).map((l, idx, arr) => {
      const bare = l.replace(/,$/, "");
      return idx < arr.length - 1 ? bare + "," : bare;
    }).join("\n");
    return `${lines[0]}\n${body}\n}`;
  }

  function rmFormatRisEntry(p) {
    const authors = rmParseAuthors(p.authors);
    const typeMap = {
      "Journal Article": "JOUR",
      "Book": "BOOK",
      "Conference Proceedings": "CONF",
      "Preprint": "UNPB",
      "Thesis": "THES",
      "Software / Manual": "COMP"
    };
    const lines = [`TY  - ${typeMap[p.ref_type] || "JOUR"}`];
    lines.push(`TI  - ${_cleanText(p.title || "")}`);
    authors.forEach(a => lines.push(`AU  - ${a.first ? `${a.last}, ${a.first}` : a.last}`));
    if (p.journal) lines.push(`JO  - ${_cleanText(p.journal)}`);
    if (p.year) lines.push(`PY  - ${p.year}`);
    if (p.volume) lines.push(`VL  - ${p.volume}`);
    if (p.issue) lines.push(`IS  - ${p.issue}`);
    if (p.pages) {
      const pp = String(p.pages).split(/[-–]/);
      if (pp[0]) lines.push(`SP  - ${pp[0].trim()}`);
      if (pp[1]) lines.push(`EP  - ${pp[1].trim()}`);
    }
    if (p.doi) lines.push(`DO  - ${p.doi}`);
    if (p.pdf_url) lines.push(`UR  - ${p.pdf_url}`);
    if (p.abstract) lines.push(`AB  - ${_cleanText(p.abstract)}`);
    if (p.notes) lines.push(`N1  - ${_cleanText(p.notes)}`);
    (p.characterization_tags || "").split(",").map(x => x.trim()).filter(Boolean).forEach(k => lines.push(`KW  - ${k}`));
    (p.groups || []).forEach(g => lines.push(`KW  - ${g}`));
    lines.push("ER  - ");
    return lines.join("\n");
  }

  function rmFormatCitation(p, style = RM_STATE.citeStyle, indexNum = 1) {
    const authors = rmParseAuthors(p.authors);
    const titleHtml = _renderTitle(p.title || "Untitled");
    const titlePlain = _cleanText(p.title || "Untitled");
    const journalPlain = _cleanText(p.journal || "");
    const journalEsc = _esc(journalPlain);
    const yr = p.year || "";
    const vol = _esc(p.volume || "");
    const iss = _esc(p.issue || "");
    const pages = _esc(p.pages || "");
    const doi = p.doi ? `https://doi.org/${p.doi}` : "";
    const firstLast = authors[0]?.last || "Author";
    const inTextAuthorYear = authors.length > 2
      ? `(${firstLast} et al., ${yr || "n.d."})`
      : authors.length === 2
        ? `(${authors[0].last} & ${authors[1].last}, ${yr || "n.d."})`
        : `(${firstLast}, ${yr || "n.d."})`;

    if (style === "bibtex") {
      const bib = rmFormatBibtexEntry(p);
      return {
        html: `<pre style="margin:0; font-family:monospace; font-size:11.5px; white-space:pre-wrap;">${_esc(bib)}</pre>`,
        plain: bib,
        inText: `\\cite{${firstLast.replace(/[^A-Za-z0-9]/g, "")}${yr || 2026}}`
      };
    }

    if (style === "ris") {
      const ris = rmFormatRisEntry(p);
      return {
        html: `<pre style="margin:0; font-family:monospace; font-size:11.5px; white-space:pre-wrap;">${_esc(ris)}</pre>`,
        plain: ris,
        inText: `[${indexNum}]`
      };
    }

    let html = "";
    let inText = `[${indexNum}]`;

    switch (style) {
      case "nature": {
        const a = _esc(_fmtAuthLastFirst(authors, ", ", " & ", 6));
        html = `${indexNum}. ${a} ${titleHtml}. ${journalEsc ? `<em>${journalEsc}</em> ` : ""}${vol ? `<strong>${vol}</strong>` : ""}${pages ? `, ${pages}` : ""}${yr ? ` (${yr})` : ""}.${doi ? ` ${doi}` : ""}`;
        inText = `[${indexNum}]`;
        break;
      }
      case "science": {
        const a = _esc(_fmtAuthInitialsFirst(authors, 6, false));
        html = `${indexNum}. ${a}, ${titleHtml}. ${journalEsc ? `<em>${journalEsc}</em> ` : ""}${vol ? `<strong>${vol}</strong>` : ""}${pages ? `, ${pages}` : ""}${yr ? ` (${yr})` : ""}.`;
        inText = `(${indexNum})`;
        break;
      }
      case "acs": {
        const a = _esc(_fmtAuthLastFirst(authors, "; ", "; ", 10));
        html = `(${indexNum}) ${a} ${titleHtml}. ${journalEsc ? `<em>${journalEsc}</em> ` : ""}${yr ? `<strong>${yr}</strong>` : ""}${vol ? `, <em>${vol}</em>` : ""}${iss ? ` (${iss})` : ""}${pages ? `, ${pages}` : ""}.${doi ? ` DOI: ${_esc(p.doi)}.` : ""}`;
        inText = `[${indexNum}]`;
        break;
      }
      case "ieee": {
        const a = _esc(_fmtAuthInitialsFirst(authors, 6, false));
        html = `[${indexNum}] ${a}, "${titleHtml}," ${journalEsc ? `<em>${journalEsc}</em>` : ""}${vol ? `, vol. ${vol}` : ""}${iss ? `, no. ${iss}` : ""}${pages ? `, pp. ${pages}` : ""}${yr ? `, ${yr}` : ""}.${p.doi ? ` doi: ${_esc(p.doi)}.` : ""}`;
        inText = `[${indexNum}]`;
        break;
      }
      case "apa": {
        const a = _esc(_fmtAuthLastFirst(authors, ", ", ", & ", 20));
        html = `${a} (${yr || "n.d."}). ${titleHtml}. ${journalEsc ? `<em>${journalEsc}</em>` : ""}${vol ? `, <em>${vol}</em>` : ""}${iss ? `(${iss})` : ""}${pages ? `, ${pages}` : ""}.${doi ? ` ${doi}` : ""}`;
        inText = inTextAuthorYear;
        break;
      }
      case "rsc": {
        const a = _esc(_fmtAuthInitialsFirst(authors, 8, false));
        html = `${indexNum}. ${a}, ${journalEsc ? `<em>${journalEsc}</em>` : ""}${yr ? `, ${yr}` : ""}${vol ? `, <strong>${vol}</strong>` : ""}${pages ? `, ${pages}` : ""}.`;
        inText = `[${indexNum}]`;
        break;
      }
      case "elsevier": {
        const a = _esc(_fmtAuthInitialsFirst(authors, 6, false));
        html = `[${indexNum}] ${a}, ${titleHtml}, ${journalEsc ? `<em>${journalEsc}</em> ` : ""}${vol ? `${vol} ` : ""}${yr ? `(${yr})` : ""}${pages ? ` ${pages}` : ""}.${doi ? ` ${doi}.` : ""}`;
        inText = `[${indexNum}]`;
        break;
      }
      case "aps":
      default: {
        const a = _esc(_fmtAuthInitialsFirst(authors, 8, false));
        html = `[${indexNum}] ${a}, ${titleHtml}, ${journalEsc ? `<em>${journalEsc}</em> ` : ""}${vol ? `<strong>${vol}</strong>` : ""}${pages ? `, ${pages}` : ""}${yr ? ` (${yr})` : ""}.${p.doi ? ` [${_esc(p.doi)}]` : ""}`;
        inText = `[${indexNum}]`;
        break;
      }
    }

    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    const plain = (tmp.textContent || tmp.innerText || titlePlain).replace(/\s+/g, " ").trim();
    return { html, plain, inText };
  }

  window.rmFormatCitation = rmFormatCitation;

  // --------------------------------------------------------------------------
  // Rich-Text Clipboard Copy (Preserves Italics / Bold / Subscripts in MS Word!)
  // --------------------------------------------------------------------------
  async function rmCopyRichHtml(htmlContent, plainContent) {
    try {
      if (navigator.clipboard && window.ClipboardItem) {
        const wrappedHtml = `<!DOCTYPE html><html><body style="font-family:'Times New Roman',serif; font-size:11pt; line-height:1.45;">${htmlContent}</body></html>`;
        const item = new ClipboardItem({
          "text/html": new Blob([wrappedHtml], { type: "text/html" }),
          "text/plain": new Blob([plainContent], { type: "text/plain" })
        });
        await navigator.clipboard.write([item]);
        return true;
      }
    } catch (err) {
      // Fallback below
    }
    try {
      const div = document.createElement("div");
      div.contentEditable = "true";
      div.style.position = "fixed";
      div.style.left = "-9999px";
      div.innerHTML = htmlContent;
      document.body.appendChild(div);
      const range = document.createRange();
      range.selectNodeContents(div);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      const ok = document.execCommand("copy");
      sel.removeAllRanges();
      document.body.removeChild(div);
      if (ok) return true;
    } catch (e) {}

    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(plainContent);
      return true;
    }
    return false;
  }

  // --------------------------------------------------------------------------
  // Microsoft Word Native OOXML Sources.xml Generator
  // --------------------------------------------------------------------------
  function rmBuildWordSourcesXml(papers) {
    const typeMap = {
      "Journal Article": "JournalArticle",
      "Book": "Book",
      "Conference Proceedings": "ConferenceProceedings",
      "Preprint": "Report",
      "Thesis": "Misc",
      "Software / Manual": "Misc"
    };
    const itemsXml = (papers || []).map((p, idx) => {
      const authors = rmParseAuthors(p.authors);
      const firstLast = (authors[0]?.last || "Ref").replace(/[^A-Za-z0-9]/g, "") || "Ref";
      const tag = `${firstLast}${String(p.year || 2026).slice(-2)}_${idx + 1}`;
      const persons = authors.map(a =>
        `          <b:Person><b:Last>${_xmlEsc(a.last)}</b:Last>${a.first ? `<b:First>${_xmlEsc(a.first)}</b:First>` : ""}</b:Person>`
      ).join("\n");
      const srcType = typeMap[p.ref_type] || "JournalArticle";
      const cleanTitle = _cleanText(p.title || "Untitled");
      const cleanJournal = _cleanText(p.journal || "");
      const urlVal = p.pdf_url || (p.doi ? `https://doi.org/${p.doi}` : "");
      return `  <b:Source>
    <b:Tag>${_xmlEsc(tag)}</b:Tag>
    <b:SourceType>${srcType}</b:SourceType>
    <b:Guid>{${String(p.id || idx + 1).padStart(8, "0")}-4A2B-4C3D-8E4F-MATSCIHUBREF}</b:Guid>
    <b:Title>${_xmlEsc(cleanTitle)}</b:Title>
    <b:Year>${_xmlEsc(p.year || 2026)}</b:Year>
    <b:JournalName>${_xmlEsc(cleanJournal)}</b:JournalName>
    ${p.volume ? `<b:Volume>${_xmlEsc(p.volume)}</b:Volume>` : ""}
    ${p.issue ? `<b:Issue>${_xmlEsc(p.issue)}</b:Issue>` : ""}
    ${p.pages ? `<b:Pages>${_xmlEsc(p.pages)}</b:Pages>` : ""}
    ${p.doi ? `<b:DOI>${_xmlEsc(p.doi)}</b:DOI>` : ""}
    ${urlVal ? `<b:URL>${_xmlEsc(urlVal)}</b:URL>` : ""}
    ${p.notes ? `<b:Comments>${_xmlEsc(_cleanText(p.notes))}</b:Comments>` : ""}
    <b:Author>
      <b:Author>
        <b:NameList>
${persons}
        </b:NameList>
      </b:Author>
    </b:Author>
  </b:Source>`;
    }).join("\n");

    return `<?xml version="1.0" encoding="UTF-8"?>
<b:Sources SelectedStyle="" xmlns:b="http://schemas.openxmlformats.org/officeDocument/2006/bibliography" xmlns="http://schemas.openxmlformats.org/officeDocument/2006/bibliography">
${itemsXml}
</b:Sources>
`;
  }
  window.rmBuildWordSourcesXml = rmBuildWordSourcesXml;

  function _downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 250);
  }

  function _getScopedPapers(scope) {
    if (scope === "selected") {
      const ids = STATE.selectedPaperIds || new Set();
      return (STATE.papers || []).filter(p => !p.in_trash && ids.has(Number(p.id)));
    }
    if (scope === "all") {
      return (STATE.papers || []).filter(p => !p.in_trash);
    }
    if (Array.isArray(RM_STATE.lastFiltered) && RM_STATE.lastFiltered.length > 0) {
      return RM_STATE.lastFiltered;
    }
    return (STATE.papers || []).filter(p => !p.in_trash);
  }

  // --------------------------------------------------------------------------
  // Sidebar Rendering & Navigation
  // --------------------------------------------------------------------------
  function rmRenderSidebar() {
    rmOnAuthStateChanged();
    const loggedIn = _isLoggedInAny();
    const setCnt = (id, n) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(n);
    };

    if (!loggedIn) {
      ["all", "recent_added", "recent_read", "favorites", "my_pubs", "unsorted", "duplicates", "trash"].forEach(k => setCnt(`rm-cnt-${k}`, 0));
      document.querySelectorAll("#rm-smart-views .rm-nav-item").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.rmView === "all");
      });
      const colBox = document.getElementById("rm-collections-list");
      if (colBox) colBox.innerHTML = `<div style="font-size:11.2px; color:#94a3b8; padding:2px 9px;">Sign in to view</div>`;
      const grpBox = document.getElementById("rm-groups-list");
      if (grpBox) grpBox.innerHTML = `<div style="font-size:11.2px; color:#94a3b8; padding:2px 9px;">Sign in to view</div>`;
      rmUpdateMendeleyStatusBadge();
      return;
    }

    rmEnsureFolderLists();
    const allPapers = _getOwnAccountPapers();
    const active = allPapers.filter(p => !p.in_trash);
    const trash = allPapers.filter(p => p.in_trash);
    const dupClusters = rmFindDuplicateGroups(allPapers);
    const dupCount = dupClusters.reduce((acc, g) => acc + g.length, 0);

    const nowMs = Date.now();
    const thirtyDaysMs = 30 * 24 * 3600 * 1000;
    const recentAddedList = active.filter(p => (nowMs - _getPaperAddedMs(p)) <= thirtyDaysMs);
    const recentAddedCount = recentAddedList.length > 0 ? recentAddedList.length : Math.min(active.length, 10);
    const recentReadCount = active.filter(p => _getPaperReadMs(p) > 0).length;
    const favCount = active.filter(p => Boolean(p.favorite)).length;
    const myPubCount = active.filter(p => _isMyPublication(p)).length;
    const unsortedCount = active.filter(p => (!p.collections || p.collections.length === 0) && (!p.groups || p.groups.length === 0)).length;

    setCnt("rm-cnt-all", active.length);
    setCnt("rm-cnt-recent_added", recentAddedCount);
    setCnt("rm-cnt-recent_read", recentReadCount);
    setCnt("rm-cnt-favorites", favCount);
    setCnt("rm-cnt-my_pubs", myPubCount);
    setCnt("rm-cnt-unsorted", unsortedCount);
    setCnt("rm-cnt-duplicates", dupCount);
    setCnt("rm-cnt-trash", trash.length);

    // Highlight active smart view
    document.querySelectorAll("#rm-smart-views .rm-nav-item").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.rmView === RM_STATE.view);
    });

    // Collections list
    const colBox = document.getElementById("rm-collections-list");
    if (colBox) {
      if (STATE.refCollections.length === 0) {
        colBox.innerHTML = `<div style="font-size:11.2px; color:#94a3b8; padding:2px 9px;">No collections yet</div>`;
      } else {
        colBox.innerHTML = STATE.refCollections.map(name => {
          const cnt = active.filter(p => Array.isArray(p.collections) && p.collections.includes(name)).length;
          const isAct = RM_STATE.view === "collection" && RM_STATE.activeFolderName === name;
          const safeArg = _esc(name).replace(/'/g, "\\'");
          return `<div class="rm-nav-item ${isAct ? "active" : ""}" onclick="rmSelectFolder('collection', '${safeArg}')">
            <span class="rm-nav-left"><span>📁</span><span class="rm-nav-label" title="${_esc(name)}">${_esc(name)}</span></span>
            <span style="display:inline-flex; align-items:center; gap:4px;">
              <span class="rm-folder-actions admin-only" onclick="event.stopPropagation()">
                <button type="button" class="rm-folder-mini-btn" title="Rename collection" onclick="rmRenameFolder('collection', '${safeArg}')">✎</button>
                <button type="button" class="rm-folder-mini-btn" title="Remove collection" onclick="rmDeleteFolder('collection', '${safeArg}')">✕</button>
              </span>
              <span class="rm-nav-count">${cnt}</span>
            </span>
          </div>`;
        }).join("");
      }
    }

    // Groups list
    const grpBox = document.getElementById("rm-groups-list");
    if (grpBox) {
      if (STATE.refGroups.length === 0) {
        grpBox.innerHTML = `<div style="font-size:11.2px; color:#94a3b8; padding:2px 9px;">No groups yet</div>`;
      } else {
        grpBox.innerHTML = STATE.refGroups.map(name => {
          const cnt = active.filter(p => Array.isArray(p.groups) && p.groups.includes(name)).length;
          const isAct = RM_STATE.view === "group" && RM_STATE.activeFolderName === name;
          const safeArg = _esc(name).replace(/'/g, "\\'");
          return `<div class="rm-nav-item ${isAct ? "active" : ""}" onclick="rmSelectFolder('group', '${safeArg}')">
            <span class="rm-nav-left"><span>👥</span><span class="rm-nav-label" title="${_esc(name)}">${_esc(name)}</span></span>
            <span style="display:inline-flex; align-items:center; gap:4px;">
              <span class="rm-folder-actions admin-only" onclick="event.stopPropagation()">
                <button type="button" class="rm-folder-mini-btn" title="Rename group" onclick="rmRenameFolder('group', '${safeArg}')">✎</button>
                <button type="button" class="rm-folder-mini-btn" title="Remove group" onclick="rmDeleteFolder('group', '${safeArg}')">✕</button>
              </span>
              <span class="rm-nav-count">${cnt}</span>
            </span>
          </div>`;
        }).join("");
      }
    }

    // Update Batch Organize & Import target dropdowns
    const folderOptionsHtml = (placeholder) => {
      let h = `<option value="">${placeholder}</option>`;
      if (STATE.refCollections.length) {
        h += `<optgroup label="📁 Collections">${STATE.refCollections.map(c => `<option value="collection::${_esc(c)}">📁 ${_esc(c)}</option>`).join("")}</optgroup>`;
      }
      if (STATE.refGroups.length) {
        h += `<optgroup label="👥 Groups">${STATE.refGroups.map(g => `<option value="group::${_esc(g)}">👥 ${_esc(g)}</option>`).join("")}</optgroup>`;
      }
      return h;
    };
    const batchSel = document.getElementById("rm-batch-folder-select");
    if (batchSel) batchSel.innerHTML = folderOptionsHtml("Organize into...");
    const impSel = document.getElementById("rm-imp-target-folder");
    if (impSel) {
      const prev = impSel.value;
      impSel.innerHTML = folderOptionsHtml("All References (Unassigned)");
      if (prev) impSel.value = prev;
      else if (RM_STATE.view === "collection" && RM_STATE.activeFolderName) impSel.value = `collection::${RM_STATE.activeFolderName}`;
      else if (RM_STATE.view === "group" && RM_STATE.activeFolderName) impSel.value = `group::${RM_STATE.activeFolderName}`;
    }

    rmUpdateMendeleyStatusBadge();
  }

  window.rmSelectView = function (viewName) {
    RM_STATE.view = viewName || "all";
    RM_STATE.activeFolderName = "";
    if (typeof PAGINATION !== "undefined" && PAGINATION.papers) PAGINATION.papers.page = 1;
    rmRenderSidebar();
    rmRenderPapersList();
  };

  window.rmSelectFolder = function (kind, name) {
    RM_STATE.view = kind === "group" ? "group" : "collection";
    RM_STATE.activeFolderName = name || "";
    if (typeof PAGINATION !== "undefined" && PAGINATION.papers) PAGINATION.papers.page = 1;
    rmRenderSidebar();
    rmRenderPapersList();
  };

  window.rmPromptCreateFolder = function (kind) {
    if (!requireAdminAuth()) return;
    const label = kind === "group" ? "Group (e.g., MoSSe Stoner paper, Supplementary)" : "Collection (e.g., 2D Ferromagnets, Drude Mobility)";
    const name = prompt(`Create new ${label}:`);
    if (!name || !name.trim()) return;
    const clean = name.trim();
    rmEnsureFolderLists();
    if (kind === "group") {
      if (!STATE.refGroups.includes(clean)) STATE.refGroups.push(clean);
    } else {
      if (!STATE.refCollections.includes(clean)) STATE.refCollections.push(clean);
    }
    rmPersistFolderLists(true);
    rmSelectFolder(kind, clean);
    if (kind === "collection" && _isMendeleyTwoWayActive()) {
      rmPushFolderCreateToMendeley(clean);
      showToast(`✅ Created collection "${clean}" & syncing to Mendeley...`, "success");
    } else {
      showToast(`✅ Created ${kind} "${clean}"`, "success");
    }
  };

  window.rmRenameFolder = function (kind, oldName) {
    if (!requireAdminAuth()) return;
    const next = prompt(`Rename ${kind} "${oldName}" to:`, oldName);
    if (!next || !next.trim() || next.trim() === oldName) return;
    const clean = next.trim();
    rmEnsureFolderLists();
    const list = kind === "group" ? STATE.refGroups : STATE.refCollections;
    const field = kind === "group" ? "groups" : "collections";
    const idx = list.indexOf(oldName);
    if (idx >= 0) list[idx] = clean;
    else list.push(clean);
    (STATE.papers || []).forEach(p => {
      _ensurePaperArrays(p);
      p[field] = p[field].map(x => (x === oldName ? clean : x));
    });
    if (RM_STATE.activeFolderName === oldName) RM_STATE.activeFolderName = clean;
    rmPersistFolderLists(false, true);
    rmPersistPaperChanges(`Renamed ${kind}`, `${oldName} → ${clean}`);
    if (kind === "collection" && _isMendeleyTwoWayActive()) {
      rmPushFolderRenameToMendeley(oldName, clean);
      showToast(`✅ Renamed collection to "${clean}" & synced to Mendeley!`, "success");
    } else {
      showToast(`✅ Renamed ${kind} to "${clean}"`, "success");
    }
  };

  window.rmDeleteFolder = async function (kind, name) {
    if (!requireAdminAuth()) return;
    const syncMendeleyCol = kind === "collection" && _isMendeleyTwoWayActive();
    const desc = syncMendeleyCol
      ? "References inside remain in All References. Two-Way Sync is ON — this Collection folder will also be removed in Mendeley."
      : "References inside will remain safely in All References.";
    const ok = await confirmAction(`Remove ${kind} "${name}"?`, desc);
    if (!ok) return;
    rmEnsureFolderLists();
    if (kind === "group") STATE.refGroups = STATE.refGroups.filter(x => x !== name);
    else STATE.refCollections = STATE.refCollections.filter(x => x !== name);
    const field = kind === "group" ? "groups" : "collections";
    (STATE.papers || []).forEach(p => {
      _ensurePaperArrays(p);
      p[field] = p[field].filter(x => x !== name);
    });
    if (RM_STATE.activeFolderName === name) {
      RM_STATE.view = "all";
      RM_STATE.activeFolderName = "";
    }
    rmPersistFolderLists(false, true);
    rmPersistPaperChanges(`Removed ${kind}`, name);
    if (syncMendeleyCol) {
      rmPushFolderDeleteToMendeley(name);
      showToast(`Removed collection "${name}" on website & Mendeley. References remain in your library.`, "info");
    } else {
      showToast(`Removed ${kind} "${name}". References remain in your library.`, "info");
    }
  };

  // --------------------------------------------------------------------------
  // Dropdowns, Facets, Filters & Sorting
  // --------------------------------------------------------------------------
  window.rmToggleAddMenu = function (ev) {
    if (ev) ev.stopPropagation();
    const menu = document.getElementById("rm-add-menu");
    if (menu) menu.classList.toggle("open");
  };
  window.rmCloseAddMenu = function () {
    const menu = document.getElementById("rm-add-menu");
    if (menu) menu.classList.remove("open");
  };

  window.rmToggleFiltersDrawer = function () {
    RM_STATE.filtersOpen = !RM_STATE.filtersOpen;
    const drawer = document.getElementById("rm-filters-drawer");
    if (drawer) drawer.classList.toggle("open", RM_STATE.filtersOpen);
  };

  window.rmToggleDisplayMode = function () {
    RM_STATE.displayMode = RM_STATE.displayMode === "table" ? "cards" : "table";
    try { localStorage.setItem(LS_DISPLAY, RM_STATE.displayMode); } catch (e) {}
    const btn = document.getElementById("rm-view-toggle-btn");
    if (btn) btn.textContent = RM_STATE.displayMode === "table" ? "⊞ Table" : "☰ Cards";
    rmRenderPapersList();
  };

  window.rmChangeCiteStyle = function (style) {
    RM_STATE.citeStyle = style || "aps";
    try { localStorage.setItem(LS_STYLE, RM_STATE.citeStyle); } catch (e) {}
    const topSel = document.getElementById("rm-style-select");
    if (topSel && topSel.value !== RM_STATE.citeStyle) topSel.value = RM_STATE.citeStyle;
    const wordSel = document.getElementById("rm-word-style");
    if (wordSel && RM_STATE.citeStyle !== "bibtex" && wordSel.value !== RM_STATE.citeStyle) {
      wordSel.value = RM_STATE.citeStyle;
    }
    if (RM_STATE.inspPaperId && RM_STATE.inspTab === "citations") {
      rmRenderInspector();
    }
  };

  window.rmClearSearch = function () {
    const inp = document.getElementById("paper-search");
    if (inp) {
      inp.value = "";
      inp.focus();
    }
    rmRenderPapersList();
  };

  window.rmResetFilters = function () {
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
    setVal("paper-search", "");
    setVal("paper-status-filter", "ALL");
    setVal("rm-filter-author", "ALL");
    setVal("rm-filter-journal", "ALL");
    setVal("rm-filter-year-from", "");
    setVal("rm-filter-year-to", "");
    setVal("rm-filter-tag", "ALL");
    setVal("rm-filter-type", "ALL");
    setVal("paper-audience-filter", "ALL");
    setVal("paper-folder-filter", "ALL");
    rmRenderPapersList();
  };

  window.rmSortBy = function (col) {
    if (RM_STATE.sortBy === col) {
      RM_STATE.sortDir = RM_STATE.sortDir === "desc" ? "asc" : "desc";
    } else {
      RM_STATE.sortBy = col;
      RM_STATE.sortDir = (col === "year" || col === "added") ? "desc" : "asc";
    }
    rmRenderPapersList();
  };

  function rmPopulateFilterFacets() {
    const papers = _getOwnAccountPapers().filter(p => !p.in_trash);
    const authorSet = new Set();
    const journalSet = new Set();
    const tagSet = new Set();

    papers.forEach(p => {
      rmParseAuthors(p.authors).forEach(a => {
        if (a.last && a.last !== "Unknown") authorSet.add(a.last);
      });
      const j = _cleanText(p.journal || "");
      if (j) journalSet.add(j);
      (p.characterization_tags || "").split(",").map(t => t.trim()).filter(Boolean).forEach(t => tagSet.add(t));
    });

    const fillSelect = (id, allLabel, items) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const cur = sel.value || "ALL";
      const sorted = Array.from(items).sort((a, b) => a.localeCompare(b));
      sel.innerHTML = `<option value="ALL">${allLabel}</option>` + sorted.map(v => `<option value="${_esc(v)}">${_esc(v)}</option>`).join("");
      if (cur !== "ALL" && sorted.includes(cur)) sel.value = cur;
    };

    fillSelect("rm-filter-author", "All Authors", authorSet);
    fillSelect("rm-filter-journal", "All Journals", journalSet);
    fillSelect("rm-filter-tag", "All Tags", tagSet);
  }

  function _getActiveViewLabel() {
    const map = {
      all: "All References",
      recent_added: "Recently Added",
      recent_read: "Recently Read",
      favorites: "Favorites",
      my_pubs: "My Publications",
      unsorted: "Unsorted",
      duplicates: "Duplicates",
      trash: "Trash"
    };
    if (RM_STATE.view === "collection") return `📁 ${RM_STATE.activeFolderName}`;
    if (RM_STATE.view === "group") return `👥 ${RM_STATE.activeFolderName}`;
    return map[RM_STATE.view] || "All References";
  }

  function rmFilterAndSortPapers() {
    const all = STATE.papers || [];
    all.forEach(_ensurePaperArrays);

    const nowMs = Date.now();
    const thirtyDaysMs = 30 * 24 * 3600 * 1000;

    // Step 1: Base slice by Smart View / Collection / Group
    let base = [];
    if (RM_STATE.view === "trash") {
      base = all.filter(p => Boolean(p.in_trash));
    } else {
      const active = all.filter(p => !p.in_trash);
      switch (RM_STATE.view) {
        case "recent_added": {
          const rec = active.filter(p => (nowMs - _getPaperAddedMs(p)) <= thirtyDaysMs);
          base = rec.length > 0 ? rec : [...active].sort((a, b) => _getPaperAddedMs(b) - _getPaperAddedMs(a)).slice(0, 10);
          break;
        }
        case "recent_read":
          base = active.filter(p => _getPaperReadMs(p) > 0).sort((a, b) => _getPaperReadMs(b) - _getPaperReadMs(a));
          break;
        case "favorites":
          base = active.filter(p => Boolean(p.favorite));
          break;
        case "my_pubs":
          base = active.filter(p => _isMyPublication(p));
          break;
        case "unsorted":
          base = active.filter(p => p.collections.length === 0 && p.groups.length === 0);
          break;
        case "collection":
          base = active.filter(p => p.collections.includes(RM_STATE.activeFolderName));
          break;
        case "group":
          base = active.filter(p => p.groups.includes(RM_STATE.activeFolderName));
          break;
        case "all":
        default:
          base = active;
          break;
      }
    }

    // Step 2: Facet & Search Filters
    const rawQuery = (document.getElementById("paper-search")?.value || "").trim();
    const query = _normSearch(rawQuery);
    const clearBtn = document.getElementById("rm-search-clear-btn");
    if (clearBtn) clearBtn.style.display = rawQuery ? "inline-block" : "none";

    const statusFilter = document.getElementById("paper-status-filter")?.value || "ALL";
    const authorFilter = document.getElementById("rm-filter-author")?.value || "ALL";
    const journalFilter = document.getElementById("rm-filter-journal")?.value || "ALL";
    const yrFrom = parseInt(document.getElementById("rm-filter-year-from")?.value || "", 10);
    const yrTo = parseInt(document.getElementById("rm-filter-year-to")?.value || "", 10);
    const tagFilter = document.getElementById("rm-filter-tag")?.value || "ALL";
    const typeFilter = document.getElementById("rm-filter-type")?.value || "ALL";
    const audienceFilter = document.getElementById("paper-audience-filter")?.value || "ALL";
    const folderFilter = (typeof isStrictAdminSession === "function" && isStrictAdminSession())
      ? (document.getElementById("paper-folder-filter")?.value || "ALL")
      : "ALL";

    let activeFacetCount = 0;
    if (statusFilter !== "ALL") activeFacetCount++;
    if (authorFilter !== "ALL") activeFacetCount++;
    if (journalFilter !== "ALL") activeFacetCount++;
    if (!isNaN(yrFrom) || !isNaN(yrTo)) activeFacetCount++;
    if (tagFilter !== "ALL") activeFacetCount++;
    if (typeFilter !== "ALL") activeFacetCount++;
    if (audienceFilter !== "ALL") activeFacetCount++;
    if (folderFilter !== "ALL") activeFacetCount++;

    const badge = document.getElementById("rm-active-filters-badge");
    if (badge) {
      badge.style.display = activeFacetCount > 0 ? "inline-block" : "none";
      badge.textContent = String(activeFacetCount);
    }

    const filtered = base.filter(p => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (typeof doesItemMatchAudienceFilter === "function" && !doesItemMatchAudienceFilter(p, audienceFilter)) return false;
      if (folderFilter === "ALL" || folderFilter === "__ADMIN__") {
        if (p._fromUserEmail || p._sharedFromAdmin) return false;
      } else {
        if ((p.project_folder || "") !== folderFilter) return false;
      }
      if (authorFilter !== "ALL") {
        const hasAuth = rmParseAuthors(p.authors).some(a => a.last.toLowerCase() === authorFilter.toLowerCase());
        if (!hasAuth) return false;
      }
      if (journalFilter !== "ALL" && _cleanText(p.journal || "") !== journalFilter) return false;
      const py = parseInt(p.year, 10);
      if (!isNaN(yrFrom) && (!py || py < yrFrom)) return false;
      if (!isNaN(yrTo) && (!py || py > yrTo)) return false;
      if (tagFilter !== "ALL") {
        const tags = (p.characterization_tags || "").split(",").map(t => t.trim().toLowerCase());
        if (!tags.includes(tagFilter.toLowerCase())) return false;
      }
      if (typeFilter !== "ALL" && (p.ref_type || "Journal Article") !== typeFilter) return false;
      if (query) {
        const hay = _normSearch(`${_cleanText(p.title)} ${p.authors || ""} ${_cleanText(p.journal)} ${p.doi || ""} ${p.year || ""} ${p.material_system || ""} ${p.characterization_tags || ""} ${p.notes || ""} ${(p.collections || []).join(" ")} ${(p.groups || []).join(" ")}`);
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    // Step 3: Sort
    const dir = RM_STATE.sortDir === "asc" ? 1 : -1;
    if (RM_STATE.view !== "recent_read") {
      filtered.sort((a, b) => {
        switch (RM_STATE.sortBy) {
          case "authors":
            return dir * String(a.authors || "").localeCompare(String(b.authors || ""));
          case "year":
            return dir * ((parseInt(a.year, 10) || 0) - (parseInt(b.year, 10) || 0));
          case "title":
            return dir * _cleanText(a.title).localeCompare(_cleanText(b.title));
          case "journal":
            return dir * _cleanText(a.journal).localeCompare(_cleanText(b.journal));
          case "added":
          default:
            return dir * (_getPaperAddedMs(a) - _getPaperAddedMs(b));
        }
      });
    }

    return filtered;
  }

  // --------------------------------------------------------------------------
  // Main Renderer (Table, Cards, Duplicates Cluster View, Trash View)
  // --------------------------------------------------------------------------
  function rmRenderPapersList() {
    rmRenderSidebar();

    const titleEl = document.getElementById("rm-active-view-title");
    const countEl = document.getElementById("rm-active-view-count");
    const searchInp = document.getElementById("paper-search");
    const container = document.getElementById("papers-list-container");
    const ctxBanner = document.getElementById("rm-context-banner");
    if (!container) return;

    // Strict Logged-Out Gate: Show NO reference documents when user is not signed in!
    if (!_isLoggedInAny()) {
      RM_STATE.lastFiltered = [];
      if (titleEl) titleEl.textContent = "References";
      if (countEl) countEl.textContent = "0";
      if (searchInp) searchInp.placeholder = "Sign in to search your personal references...";
      if (ctxBanner) ctxBanner.style.display = "none";
      if (typeof hideUnifiedPaginationBar === "function") hideUnifiedPaginationBar("papers");
      rmUpdatePaperBatchBar([]);
      rmCloseInspector();
      container.innerHTML = `<div style="padding:64px 24px; text-align:center; max-width:520px; margin:0 auto;">
        <div style="font-size:40px; margin-bottom:10px;">🔒</div>
        <div style="font-size:17px; font-weight:800; color:#0f172a; margin-bottom:6px;">Sign In to Access Your Reference Library</div>
        <div style="font-size:13px; color:#64748b; line-height:1.6; margin-bottom:18px;">
          References and <strong>Mendeley Reference Manager</strong> sync are private to each user account.
          Sign in to view your references, organize Collections &amp; Groups, cite in Microsoft Word, and keep your Mendeley account permanently linked to your profile.
        </div>
        <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" onclick="openAuthModal('signin')">👤 Sign In</button>
          <button type="button" class="btn btn-outline" onclick="openAuthModal('register')">✨ Create Account</button>
        </div>
      </div>`;
      return;
    }

    rmPopulateFilterFacets();
    const viewLabel = _getActiveViewLabel();
    if (titleEl) titleEl.textContent = viewLabel;
    if (searchInp) searchInp.placeholder = `Search in ${viewLabel.replace(/^[📁👥]\s*/, "")} (title, author, journal, DOI, formula e.g. MoS2)...`;

    const viewToggleBtn = document.getElementById("rm-view-toggle-btn");
    if (viewToggleBtn) viewToggleBtn.textContent = RM_STATE.displayMode === "table" ? "⊞ Table" : "☰ Cards";
    const styleSel = document.getElementById("rm-style-select");
    if (styleSel) styleSel.value = RM_STATE.citeStyle;

    // Special View: Duplicates Manager
    if (RM_STATE.view === "duplicates") {
      const clusters = rmFindDuplicateGroups(_getOwnAccountPapers());
      const totalDupItems = clusters.reduce((s, g) => s + g.length, 0);
      RM_STATE.lastFiltered = clusters.flat();
      if (countEl) countEl.textContent = `${clusters.length} group${clusters.length === 1 ? "" : "s"}`;
      if (typeof hideUnifiedPaginationBar === "function") hideUnifiedPaginationBar("papers");
      if (ctxBanner) {
        ctxBanner.style.display = "flex";
        ctxBanner.style.background = "#fffbeb";
        ctxBanner.style.borderBottomColor = "#fde68a";
        ctxBanner.innerHTML = `<span>📑 <strong>Smart Duplicate Detector:</strong> Matches exact DOIs and near-identical titles. Found <strong>${clusters.length}</strong> duplicate cluster(s) (${totalDupItems} records).</span>`;
      }
      rmUpdatePaperBatchBar([]);
      if (clusters.length === 0) {
        container.innerHTML = `<div style="padding:44px 20px; text-align:center; color:#64748b;">
          <div style="font-size:32px; margin-bottom:8px;">✨</div>
          <div style="font-weight:700; color:#0f172a; font-size:14px;">No duplicate references detected!</div>
          <div style="font-size:12.5px; margin-top:4px;">Your library is clean and deduplicated across DOIs and titles.</div>
        </div>`;
        return;
      }

      container.innerHTML = `<div style="padding:14px 16px;">${clusters.map((cluster, idx) => {
        const idsCsv = cluster.map(p => p.id).join(",");
        return `<div class="rm-dup-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
            <strong style="color:#92400e; font-size:12.5px;">Duplicate Group #${idx + 1} (${cluster.length} copies)</strong>
            <button type="button" class="btn btn-primary btn-sm admin-only" onclick="rmMergeDuplicateCluster('${idsCsv}')">🔀 Merge into 1 Clean Record</button>
          </div>
          ${cluster.map(p => `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:7px 9px; background:#fff; border:1px solid #fde68a; border-radius:6px; margin-bottom:5px; cursor:pointer;" onclick="rmOpenInspector(${p.id})">
              <div style="min-width:0; flex:1;">
                <div style="font-weight:700; font-size:12.5px; color:#0f172a;">${_renderTitle(p.title)}</div>
                <div style="font-size:11.5px; color:#475569;">${_esc(p.authors || "Unknown")} · <em>${_esc(p.journal || "")}</em> (${p.year || ""}) ${p.doi ? `· DOI: <code>${_esc(p.doi)}</code>` : ""}</div>
              </div>
              <button type="button" class="btn btn-danger btn-sm admin-only" onclick="event.stopPropagation(); deletePaperItem(${p.id})">🗑️ Trash</button>
            </div>`).join("")}
        </div>`;
      }).join("")}</div>`;
      return;
    }

    // Standard Views + Trash
    const filtered = rmFilterAndSortPapers();
    RM_STATE.lastFiltered = filtered;
    if (countEl) countEl.textContent = String(filtered.length);

    if (ctxBanner) {
      if (RM_STATE.view === "trash") {
        ctxBanner.style.display = "flex";
        ctxBanner.style.background = "#fef2f2";
        ctxBanner.style.borderBottomColor = "#fecaca";
        ctxBanner.innerHTML = `<span style="color:#991b1b;">🗑️ <strong>Trash Bin:</strong> Items here can be restored anytime or permanently deleted.</span>
          <div class="admin-only" style="display:flex; gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" onclick="rmRestoreAllTrash()">♻️ Restore All</button>
            <button type="button" class="btn btn-danger btn-sm" style="background:#dc2626; color:#fff; border:none;" onclick="rmEmptyTrashPermanently()">🔥 Empty Trash</button>
          </div>`;
      } else {
        ctxBanner.style.display = "none";
      }
    }

    rmUpdatePaperBatchBar(filtered);

    if (filtered.length === 0) {
      if (typeof hideUnifiedPaginationBar === "function") hideUnifiedPaginationBar("papers");
      const emptyMsg = RM_STATE.view === "trash"
        ? "Trash is empty."
        : RM_STATE.view === "favorites"
          ? "No favorites yet. Click the ☆ star beside any reference to bookmark it here."
          : RM_STATE.view === "recent_read"
            ? "No recently read papers yet. Click any reference row to open the Inspector."
            : "No matching references found. Click ＋ Add references or adjust your filters.";
      container.innerHTML = `<div style="padding:44px 20px; text-align:center; color:#64748b;">
        <div style="font-size:28px; margin-bottom:6px;">📚</div>
        <div style="font-size:13px; font-weight:600; color:#334155;">${emptyMsg}</div>
      </div>`;
      return;
    }

    const paged = typeof paginateListSlice === "function" ? paginateListSlice("papers", filtered) : filtered;
    const selSet = STATE.selectedPaperIds || new Set();
    const allChecked = filtered.length > 0 && filtered.every(p => selSet.has(Number(p.id)));

    if (RM_STATE.displayMode === "cards") {
      container.innerHTML = `<div style="padding:12px 14px; display:flex; flex-direction:column; gap:10px;">` + paged.map(p => {
        const isSelected = selSet.has(Number(p.id));
        const isActive = Number(RM_STATE.inspPaperId) === Number(p.id);
        const canEdit = _canEditPaper(p);
        return `
        <div class="item-card" id="paper-card-${p.id}" onclick="rmOpenInspector(${p.id})"
          style="cursor:pointer; margin:0; ${isActive ? 'border-color:#1d4ed8; box-shadow:0 0 0 2px rgba(29,78,216,0.14);' : isSelected ? 'border-color:#2563eb; background:#f0f7ff;' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
            <div style="display:flex; gap:10px; align-items:flex-start; flex:1; min-width:240px;">
              <input type="checkbox" class="paper-select-cb" data-id="${p.id}" ${isSelected ? "checked" : ""}
                onclick="event.stopPropagation()" onchange="toggleSelectPaper(${p.id}, this.checked)"
                style="width:16px; height:16px; margin-top:3px; accent-color:#2563eb; cursor:pointer;" />
              <button type="button" class="rm-star-btn ${p.favorite ? "starred" : ""}" onclick="rmToggleStar(${p.id}, event)" title="Toggle Favorite">${p.favorite ? "★" : "☆"}</button>
              <div style="flex:1; min-width:0;">
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
                  <span class="badge ${p.status === 'Key Reference' ? 'badge-rose' : p.status === 'Read' ? 'badge-green' : 'badge-blue'}">${_esc(p.status || "To Read")}</span>
                  ${typeof renderVisibilityBadgeHtml === "function" ? renderVisibilityBadgeHtml(p) : ""}
                  ${(p.groups || []).map(g => `<span class="rm-chip rm-chip-group">👥 ${_esc(g)}</span>`).join("")}
                  ${(p.collections || []).map(c => `<span class="rm-chip">📁 ${_esc(c)}</span>`).join("")}
                  ${p.doi ? `<a href="https://doi.org/${encodeURIComponent(p.doi)}" target="_blank" onclick="event.stopPropagation()" style="font-size:11.5px; color:#1d4ed8; text-decoration:none; font-weight:600;">DOI ↗</a>` : ""}
                </div>
                <div class="item-title" style="font-size:14px;">${_renderTitle(p.title)}</div>
                <div class="item-meta" style="font-size:12px;">
                  <strong>${_esc(p.authors || "Unknown")}</strong> · <em>${_esc(_cleanText(p.journal || ""))}</em> (${p.year || ""})
                  ${p.volume ? `, Vol. ${_esc(p.volume)}` : ""}${p.pages ? `, pp. ${_esc(p.pages)}` : ""}
                </div>
              </div>
            </div>
            <div style="display:flex; gap:5px; align-items:center;" onclick="event.stopPropagation()">
              <button type="button" class="btn btn-outline btn-sm" onclick="rmQuickCopySingleCitation(${p.id})">📋 Cite</button>
              ${RM_STATE.view === "trash"
                ? (canEdit ? `<button type="button" class="btn btn-outline btn-sm admin-only" onclick="rmRestorePaper(${p.id})">♻️ Restore</button><button type="button" class="btn btn-danger btn-sm admin-only" onclick="deletePaperItem(${p.id})">✕</button>` : "")
                : (canEdit ? `<button type="button" class="btn btn-outline btn-sm admin-only" onclick="openPaperModal(${p.id})">✏️</button><button type="button" class="btn btn-danger btn-sm admin-only" onclick="deletePaperItem(${p.id})">🗑️</button>` : "")}
            </div>
          </div>
          ${p.abstract ? `<div style="font-size:12px; color:#475569; margin:6px 0 4px 52px; line-height:1.45;">${_renderTitle(_cleanText(p.abstract).slice(0, 260))}${_cleanText(p.abstract).length > 260 ? "..." : ""}</div>` : ""}
        </div>`;
      }).join("") + `</div>`;
      return;
    }

    // Default Mendeley Crisp Table View
    const sortArrow = (col) => RM_STATE.sortBy === col ? (RM_STATE.sortDir === "asc" ? " ▲" : " ▼") : "";
    const rowsHtml = paged.map(p => {
      const isSelected = selSet.has(Number(p.id));
      const isActive = Number(RM_STATE.inspPaperId) === Number(p.id);
      const addedStr = _formatShortDate(_getPaperAddedMs(p));
      const fileCell = p.pdf_url
        ? `<a class="rm-file-pill rm-file-pill-pdf" href="${_esc(p.pdf_url)}" target="_blank" onclick="event.stopPropagation()" title="Open PDF">PDF</a>`
        : p.doi
          ? `<a class="rm-file-pill" href="https://doi.org/${encodeURIComponent(p.doi)}" target="_blank" onclick="event.stopPropagation()" title="Open DOI: ${_esc(p.doi)}">DOI</a>`
          : `<span style="color:#cbd5e1;">—</span>`;

      const rowClass = [
        isSelected ? "rm-row-selected" : "",
        isActive ? "rm-row-active" : ""
      ].filter(Boolean).join(" ");

      const badgesMini = [
        (p.groups && p.groups.length) ? `<span style="font-size:10px; color:#92400e; background:#fef3c7; border-radius:4px; padding:0 4px; margin-left:5px; font-weight:700;">${_esc(p.groups[0])}${p.groups.length > 1 ? ` +${p.groups.length - 1}` : ""}</span>` : "",
        (p.collections && p.collections.length) ? `<span style="font-size:10px; color:#1d4ed8; background:#eff6ff; border-radius:4px; padding:0 4px; margin-left:4px; font-weight:700;">${_esc(p.collections[0])}</span>` : ""
      ].join("");

      return `<tr id="paper-card-${p.id}" class="${rowClass}" onclick="rmOpenInspector(${p.id})">
        <td style="text-align:center;" onclick="event.stopPropagation()">
          <input type="checkbox" class="paper-select-cb" data-id="${p.id}" ${isSelected ? "checked" : ""}
            onchange="toggleSelectPaper(${p.id}, this.checked)"
            style="width:15px; height:15px; accent-color:#2563eb; cursor:pointer; vertical-align:middle;" />
        </td>
        <td style="text-align:center;" onclick="event.stopPropagation()">
          <button type="button" class="rm-star-btn ${p.favorite ? "starred" : ""}" onclick="rmToggleStar(${p.id}, event)" title="${p.favorite ? "Remove from Favorites" : "Add to Favorites"}">${p.favorite ? "★" : "☆"}</button>
        </td>
        <td title="${_esc(p.authors || "")}">${_esc(p.authors || "Unknown")}</td>
        <td style="font-variant-numeric:tabular-nums; color:#475569;">${p.year || "—"}</td>
        <td class="rm-title-cell" title="${_esc(_cleanText(p.title || ""))}">${_renderTitle(p.title || "Untitled")}${badgesMini}</td>
        <td class="rm-source-cell" title="${_esc(_cleanText(p.journal || ""))}">${_esc(_cleanText(p.journal || "—"))}</td>
        <td style="font-variant-numeric:tabular-nums; color:#64748b; font-size:11.8px;">${addedStr}</td>
        <td style="text-align:center;">${RM_STATE.view === "trash"
          ? `<button type="button" class="rm-file-pill admin-only" onclick="event.stopPropagation(); rmRestorePaper(${p.id})" title="Restore from Trash">♻️</button>`
          : fileCell}</td>
      </tr>`;
    }).join("");

    container.innerHTML = `
      <table class="rm-table">
        <colgroup>
          <col style="width:32px;" />
          <col style="width:32px;" />
          <col style="width:18%;" />
          <col style="width:48px;" />
          <col style="width:44%;" />
          <col style="width:18%;" />
          <col style="width:78px;" />
          <col style="width:48px;" />
        </colgroup>
        <thead>
          <tr>
            <th style="text-align:center; cursor:default;">
              <input type="checkbox" ${allChecked ? "checked" : ""} onchange="toggleSelectAllPapers(this.checked)"
                style="width:15px; height:15px; accent-color:#2563eb; cursor:pointer; vertical-align:middle;" title="Select all shown references" />
            </th>
            <th style="text-align:center; cursor:default;" title="Favorites">★</th>
            <th onclick="rmSortBy('authors')">Authors${sortArrow("authors")}</th>
            <th onclick="rmSortBy('year')">Year${sortArrow("year")}</th>
            <th onclick="rmSortBy('title')">Title${sortArrow("title")}</th>
            <th onclick="rmSortBy('journal')">Source${sortArrow("journal")}</th>
            <th onclick="rmSortBy('added')">Added${sortArrow("added")}</th>
            <th style="text-align:center; cursor:default;">File</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>`;
  }

  // --------------------------------------------------------------------------
  // Right Slide-Over Reference Inspector (Info | Citations | Notes)
  // --------------------------------------------------------------------------
  window.rmOpenInspector = function (paperId) {
    if (!_isLoggedInAny()) {
      if (typeof requireAdminAuth === "function") requireAdminAuth();
      return;
    }
    const numId = Number(paperId);
    const p = (STATE.papers || []).find(x => Number(x.id) === numId);
    if (!p) return;
    RM_STATE.inspPaperId = numId;

    // Record Recently Read timestamp scoped to current user account
    const now = Date.now();
    RM_STATE.readMap[String(numId)] = now;
    const readLsKey = _scopedLsKey(LS_READ_MAP_PREFIX);
    try { if (readLsKey) localStorage.setItem(readLsKey, JSON.stringify(RM_STATE.readMap)); } catch (e) {}
    if (_canEditPaper(p)) {
      p.last_read_at = now;
    }

    const shell = document.getElementById("rm-shell");
    if (shell) shell.classList.add("rm-inspector-open");

    // Highlight active row without full rerender
    document.querySelectorAll(".rm-row-active").forEach(el => el.classList.remove("rm-row-active"));
    const row = document.getElementById(`paper-card-${numId}`);
    if (row) row.classList.add("rm-row-active");

    rmRenderInspector();
    rmRenderSidebar();
  };

  window.rmCloseInspector = function () {
    RM_STATE.inspPaperId = null;
    const shell = document.getElementById("rm-shell");
    if (shell) shell.classList.remove("rm-inspector-open");
    document.querySelectorAll(".rm-row-active").forEach(el => el.classList.remove("rm-row-active"));
  };

  window.rmSwitchInspectorTab = function (tab) {
    RM_STATE.inspTab = tab || "info";
    document.querySelectorAll(".rm-insp-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.rmInspTab === RM_STATE.inspTab);
    });
    rmRenderInspector();
  };

  function rmRenderInspector() {
    const body = document.getElementById("rm-inspector-body");
    if (!body) return;
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(RM_STATE.inspPaperId));
    if (!p) {
      rmCloseInspector();
      return;
    }
    _ensurePaperArrays(p);
    rmEnsureFolderLists();
    const canEdit = _canEditPaper(p);

    document.querySelectorAll(".rm-insp-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.rmInspTab === RM_STATE.inspTab);
    });

    if (RM_STATE.inspTab === "citations") {
      const style = RM_STATE.citeStyle;
      const cited = rmFormatCitation(p, style, 1);
      const stylesList = [
        ["aps", "APS / Physical Review"],
        ["nature", "Nature / npj"],
        ["science", "Science"],
        ["acs", "ACS / Nano Letters"],
        ["ieee", "IEEE"],
        ["apa", "APA 7th Edition"],
        ["rsc", "RSC"],
        ["elsevier", "Elsevier"],
        ["bibtex", "BibTeX (.bib)"],
        ["ris", "RIS (.ris)"]
      ];
      body.innerHTML = `
        <div class="rm-insp-title">${_renderTitle(p.title)}</div>
        <div style="margin:8px 0;">
          <label style="font-size:11px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">Citation Style</label>
          <select id="rm-insp-style-sel" onchange="rmChangeCiteStyle(this.value)" style="width:100%; padding:6px 8px; border:1px solid #cbd5e1; border-radius:6px; font-size:12.2px; font-weight:700;">
            ${stylesList.map(([k, lbl]) => `<option value="${k}" ${style === k ? "selected" : ""}>${lbl}</option>`).join("")}
          </select>
        </div>
        <div style="font-size:11px; font-weight:700; color:#475569; margin-top:10px;">Formatted Reference Preview</div>
        <div class="rm-cite-preview">${cited.html}</div>
        <div style="font-size:11.5px; color:#475569; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:6px 8px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;">
          <span><strong>In-Text:</strong> <code>${_esc(cited.inText)}</code></span>
          <button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px; font-size:11px;" onclick="rmCopyInspectorInText(${p.id})">Copy</button>
        </div>
        <div style="display:flex; flex-direction:column; gap:6px;">
          <button type="button" class="btn btn-primary btn-sm" style="width:100%; justify-content:center;" onclick="rmQuickCopySingleCitation(${p.id})">📋 Copy Rich Citation for Word (Ctrl+V)</button>
          <button type="button" class="btn btn-outline btn-sm" style="width:100%; justify-content:center;" onclick="rmDownloadSingleWordXml(${p.id})">📘 Download Word Sources.xml (Single)</button>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" onclick="rmCopyRawFormat(${p.id}, 'bibtex')">📄 Copy BibTeX</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="rmCopyRawFormat(${p.id}, 'ris')">📚 Copy RIS</button>
          </div>
        </div>
      `;
      return;
    }

    if (RM_STATE.inspTab === "notes") {
      body.innerHTML = `
        <div class="rm-insp-title">${_renderTitle(p.title)}</div>
        <div style="font-size:11.5px; color:#64748b; margin-bottom:8px;">Personal Research Notes, Key Equations &amp; Takeaways</div>
        <textarea id="rm-insp-notes-area" rows="11" ${canEdit ? "" : "readonly"}
          placeholder="Write key findings, DFT parameters, comparison notes, or figure takeaways..."
          style="width:100%; padding:9px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:12.5px; line-height:1.5; box-sizing:border-box; resize:vertical;">${_esc(p.notes || "")}</textarea>
        ${canEdit ? `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px;">
          <span id="rm-insp-notes-saved" style="font-size:11.5px; color:#16a34a;"></span>
          <button type="button" class="btn btn-primary btn-sm" onclick="rmSaveInspectorNotes(${p.id})">💾 Save Notes</button>
        </div>` : `<div style="font-size:11.5px; color:#94a3b8; margin-top:6px;">Sign in to edit notes.</div>`}
      `;
      return;
    }

    // Default: Info Tab
    const availCols = STATE.refCollections.filter(c => !p.collections.includes(c));
    const availGrps = STATE.refGroups.filter(g => !p.groups.includes(g));
    const isMyPub = _isMyPublication(p);

    body.innerHTML = `
      <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap; margin-bottom:8px;">
        <span class="badge badge-blue" style="font-size:10.5px;">${_esc(p.ref_type || "Journal Article")}</span>
        ${typeof renderVisibilityBadgeHtml === "function" ? renderVisibilityBadgeHtml(p) : ""}
        ${p.in_trash ? `<span class="badge badge-rose">🗑️ In Trash</span>` : ""}
      </div>

      <div class="rm-insp-title">${_renderTitle(p.title)}</div>
      <div style="font-size:12.2px; color:#334155; margin-bottom:8px;">${_esc(p.authors || "Unknown Authors")}</div>

      <!-- Quick Action Strip -->
      <div style="display:flex; flex-wrap:nowrap; gap:4px; margin-bottom:10px; padding-bottom:10px; border-bottom:1px solid #e2e8f0; align-items:center;">
        <button type="button" class="btn btn-outline btn-sm" style="padding:3px 7px; font-size:11px; white-space:nowrap; ${p.favorite ? "background:#fef3c7; border-color:#f59e0b; color:#92400e;" : ""}"
          onclick="rmToggleStar(${p.id}, event)">${p.favorite ? "★ Starred" : "☆ Star"}</button>
        ${canEdit ? `
        <button type="button" class="btn btn-outline btn-sm" style="padding:3px 7px; font-size:11px; white-space:nowrap; ${isMyPub ? "background:#eff6ff; border-color:#2563eb; color:#1d4ed8;" : ""}"
          onclick="rmToggleMyPub(${p.id})">🎓 ${isMyPub ? "My Pub ✓" : "My Pub"}</button>
        <button type="button" class="btn btn-outline btn-sm" style="padding:3px 7px; font-size:11px; white-space:nowrap;" onclick="openPaperModal(${p.id})">✏️ Edit</button>
        ${p.doi ? `<button type="button" class="btn btn-outline btn-sm" style="padding:3px 6px; font-size:11px; white-space:nowrap;" onclick="rmRefreshCrossrefMeta(${p.id})" title="Refresh Volume, Pages, Abstract & Citations from Crossref">🔄</button>` : ""}
        ${p.in_trash
          ? `<button type="button" class="btn btn-primary btn-sm" style="padding:3px 7px; font-size:11px; white-space:nowrap; margin-left:auto;" onclick="rmRestorePaper(${p.id})">♻️ Restore</button>`
          : `<button type="button" class="btn btn-danger btn-sm" style="padding:3px 7px; font-size:11px; white-space:nowrap; margin-left:auto;" onclick="deletePaperItem(${p.id})" title="Move to Trash">🗑️</button>`}
        ` : ""}
      </div>

      <!-- Metadata Grid -->
      <div class="rm-insp-meta-grid">
        <div class="rm-insp-meta-k">Source</div>
        <div style="font-style:italic;">${_esc(_cleanText(p.journal || "—"))}</div>

        <div class="rm-insp-meta-k">Year</div>
        <div>${p.year || "—"}${p.volume ? ` · Vol. ${_esc(p.volume)}` : ""}${p.issue ? ` (${_esc(p.issue)})` : ""}${p.pages ? ` · pp. ${_esc(p.pages)}` : ""}</div>

        <div class="rm-insp-meta-k">Status</div>
        <div>
          ${canEdit ? `<select onchange="rmQuickSetStatus(${p.id}, this.value)" style="padding:2px 6px; border:1px solid #cbd5e1; border-radius:5px; font-size:11.5px; font-weight:600;">
            ${["To Read", "Reading", "Read", "Key Reference", "Cited in Thesis"].map(s => `<option value="${s}" ${p.status === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>` : `<span class="badge badge-blue">${_esc(p.status || "To Read")}</span>`}
        </div>

        <div class="rm-insp-meta-k">DOI</div>
        <div style="word-break:break-all;">${p.doi ? `<a href="https://doi.org/${encodeURIComponent(p.doi)}" target="_blank" style="color:#1d4ed8; font-weight:600; text-decoration:none;">${_esc(p.doi)} ↗</a>` : "—"}</div>

        <div class="rm-insp-meta-k">PDF / File</div>
        <div>
          ${p.pdf_url
            ? `<a href="${_esc(p.pdf_url)}" target="_blank" class="rm-file-pill rm-file-pill-pdf">📄 Open PDF ↗</a>`
            : `<span style="color:#94a3b8;">None linked</span>`}
          ${canEdit ? `<button type="button" class="btn btn-outline btn-sm" style="padding:1px 6px; font-size:10.5px; margin-left:4px;" onclick="rmPromptAttachPdfUrl(${p.id})">${p.pdf_url ? "Change" : "+ Link PDF"}</button>` : ""}
        </div>

        <div class="rm-insp-meta-k">Citations</div>
        <div><strong>${p.citation_count || 0}</strong></div>

        ${p.material_system ? `<div class="rm-insp-meta-k">Material</div><div>${_esc(p.material_system)}</div>` : ""}
      </div>

      <!-- Collections Chips -->
      <div style="margin-top:10px; padding-top:8px; border-top:1px solid #eef2f7;">
        <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:0.04em;">Collections</div>
        <div class="rm-insp-chip-row">
          ${p.collections.length ? p.collections.map(c => {
            const safe = _esc(c).replace(/'/g, "\\'");
            return `<span class="rm-chip">📁 ${_esc(c)}${canEdit ? `<button type="button" class="rm-chip-rm" onclick="rmTogglePaperFolder(${p.id}, 'collection', '${safe}', false)">×</button>` : ""}</span>`;
          }).join("") : `<span style="font-size:11.5px; color:#94a3b8;">Unassigned</span>`}
        </div>
        ${canEdit && availCols.length ? `
        <select onchange="if(this.value){rmTogglePaperFolder(${p.id}, 'collection', this.value, true); this.value='';}"
          style="margin-top:5px; width:100%; padding:4px 6px; border:1px dashed #cbd5e1; border-radius:6px; font-size:11.5px; color:#334155;">
          <option value="">＋ Add to Collection...</option>
          ${availCols.map(c => `<option value="${_esc(c)}">${_esc(c)}</option>`).join("")}
        </select>` : ""}
      </div>

      <!-- Groups Chips -->
      <div style="margin-top:10px; padding-top:8px; border-top:1px solid #eef2f7;">
        <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:0.04em;">Groups / Manuscripts</div>
        <div class="rm-insp-chip-row">
          ${p.groups.length ? p.groups.map(g => {
            const safe = _esc(g).replace(/'/g, "\\'");
            return `<span class="rm-chip rm-chip-group">👥 ${_esc(g)}${canEdit ? `<button type="button" class="rm-chip-rm" onclick="rmTogglePaperFolder(${p.id}, 'group', '${safe}', false)">×</button>` : ""}</span>`;
          }).join("") : `<span style="font-size:11.5px; color:#94a3b8;">None</span>`}
        </div>
        ${canEdit && availGrps.length ? `
        <select onchange="if(this.value){rmTogglePaperFolder(${p.id}, 'group', this.value, true); this.value='';}"
          style="margin-top:5px; width:100%; padding:4px 6px; border:1px dashed #fcd34d; border-radius:6px; font-size:11.5px; color:#78350f;">
          <option value="">＋ Add to Group...</option>
          ${availGrps.map(g => `<option value="${_esc(g)}">${_esc(g)}</option>`).join("")}
        </select>` : ""}
      </div>

      <!-- Keywords & Abstract -->
      ${p.characterization_tags ? `
      <div style="margin-top:10px; padding-top:8px; border-top:1px solid #eef2f7;">
        <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:0.04em; margin-bottom:4px;">Tags</div>
        <div class="rm-insp-chip-row">${p.characterization_tags.split(",").map(t => t.trim()).filter(Boolean).map(t => `<span class="badge badge-slate" style="font-size:10.5px;">${_esc(t)}</span>`).join("")}</div>
      </div>` : ""}

      ${p.abstract ? `
      <div style="margin-top:10px; padding-top:8px; border-top:1px solid #eef2f7;">
        <div style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:0.04em; margin-bottom:4px;">Abstract</div>
        <div style="font-size:12px; color:#334155; line-height:1.52; text-align:justify;">${_renderTitle(_cleanText(p.abstract))}</div>
      </div>` : ""}
    `;
  }

  // --------------------------------------------------------------------------
  // Quick Item Actions (Star, MyPub, Status, Folder Assign, Notes, Crossref Refresh, Trash)
  // --------------------------------------------------------------------------
  window.rmToggleStar = function (paperId, ev) {
    if (ev) ev.stopPropagation();
    if (!requireAdminAuth()) return;
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
    if (!p || !_canEditPaper(p)) {
      showToast("Read-only shared reference.", "info");
      return;
    }
    p.favorite = !p.favorite;
    rmPersistPaperChanges(p.favorite ? "Starred Reference" : "Unstarred Reference", _cleanText(p.title).slice(0, 65));
    if (_isMendeleyTwoWayActive() && _isOwnEditablePaper(p)) {
      rmPushUpdateToMendeley(p, { silent: true });
    }
  };

  window.rmToggleMyPub = function (paperId) {
    if (!requireAdminAuth()) return;
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
    if (!p || !_canEditPaper(p)) return;
    p.is_my_pub = !_isMyPublication(p);
    rmPersistPaperChanges("Updated My Publication", _cleanText(p.title).slice(0, 65));
    if (_isMendeleyTwoWayActive() && _isOwnEditablePaper(p)) {
      rmPushUpdateToMendeley(p, { silent: true });
    }
  };

  window.rmQuickSetStatus = function (paperId, newStatus) {
    if (!requireAdminAuth()) return;
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
    if (!p || !_canEditPaper(p)) return;
    p.status = newStatus;
    rmPersistPaperChanges("Updated Reading Status", `${newStatus} — ${_cleanText(p.title).slice(0, 50)}`);
    if (_isMendeleyTwoWayActive() && _isOwnEditablePaper(p)) {
      rmPushUpdateToMendeley(p, { silent: true });
    }
    showToast(`Updated status to "${newStatus}"`, "success");
  };

  window.rmPromptAttachPdfUrl = function (paperId) {
    if (!requireAdminAuth()) return;
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
    if (!p || !_canEditPaper(p)) return;
    const url = prompt("Paste PDF / Full-Text URL (e.g. arXiv, Google Drive, or Publisher PDF link):", p.pdf_url || "");
    if (url === null) return;
    p.pdf_url = url.trim();
    rmPersistPaperChanges("Updated PDF Link", _cleanText(p.title).slice(0, 55));
    if (_isMendeleyTwoWayActive() && _isOwnEditablePaper(p)) {
      rmPushUpdateToMendeley(p, { silent: true });
    }
    showToast(p.pdf_url ? "✅ Attached PDF link." : "Removed PDF link.", "success");
  };

  window.rmTogglePaperFolder = function (paperId, kind, folderName, shouldAdd) {
    if (!requireAdminAuth()) return;
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
    if (!p || !_canEditPaper(p)) return;
    _ensurePaperArrays(p);
    const field = kind === "group" ? "groups" : "collections";
    if (shouldAdd) {
      if (!p[field].includes(folderName)) p[field].push(folderName);
    } else {
      p[field] = p[field].filter(x => x !== folderName);
    }
    rmPersistPaperChanges(shouldAdd ? `Added to ${kind}` : `Removed from ${kind}`, `${folderName} — ${_cleanText(p.title).slice(0, 50)}`);
    if (kind === "collection" && _isMendeleyTwoWayActive() && _isOwnEditablePaper(p)) {
      rmPushFolderDocLinkToMendeley(p, folderName, Boolean(shouldAdd));
    }
  };

  window.rmSaveInspectorNotes = function (paperId) {
    if (!requireAdminAuth()) return;
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
    const area = document.getElementById("rm-insp-notes-area");
    if (!p || !area || !_canEditPaper(p)) return;
    p.notes = area.value.trim();
    rmPersistPaperChanges("Updated Reference Notes", _cleanText(p.title).slice(0, 65));
    const msg = document.getElementById("rm-insp-notes-saved");
    if (msg) msg.textContent = "✓ Saved!";
    showToast("💾 Saved reference notes.", "success");
  };

  window.rmRefreshCrossrefMeta = async function (paperId) {
    if (!requireAdminAuth()) return;
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
    if (!p || !p.doi || !_canEditPaper(p)) return;
    showToast("🔄 Refreshing metadata from Crossref...", "info");
    try {
      const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(_normDoi(p.doi))}`);
      if (!res.ok) throw new Error("Crossref lookup failed");
      const msg = (await res.json()).message || {};
      if (msg.volume) p.volume = msg.volume;
      if (msg.issue) p.issue = msg.issue;
      if (msg.page || msg["article-number"]) p.pages = msg.page || msg["article-number"];
      if (msg["is-referenced-by-count"] != null) p.citation_count = msg["is-referenced-by-count"];
      if (msg.abstract && !p.abstract) p.abstract = _cleanText(msg.abstract);
      if (msg.author && msg.author.length) {
        p.authors = msg.author.map(a => `${a.given || ""} ${a.family || ""}`.trim()).filter(Boolean).join(", ");
      }
      rmPersistPaperChanges("Refreshed Crossref Metadata", `${p.doi} (Citations: ${p.citation_count})`);
      if (_isMendeleyTwoWayActive() && _isOwnEditablePaper(p)) {
        rmPushUpdateToMendeley(p, { silent: true });
        showToast(`✅ Refreshed & synced to Mendeley! Citations: ${p.citation_count || 0}`, "success");
      } else {
        showToast(`✅ Refreshed! Citations: ${p.citation_count || 0}`, "success");
      }
    } catch (err) {
      showToast(`Could not refresh Crossref metadata: ${err.message}`, "error");
    }
  };

  window.rmRestorePaper = function (paperId) {
    if (!requireAdminAuth()) return;
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
    if (!p) return;
    p.in_trash = false;
    delete p.trashed_at;
    delete p.removed_from_mendeley;
    _unmarkMendeleyDismissed(p);
    if (typeof clearDeletedPaperTombstone === "function") clearDeletedPaperTombstone(p.id, p.doi || "");
    rmPersistPaperChanges("Restored Reference", _cleanText(p.title).slice(0, 65));
    if (_isMendeleyTwoWayActive() && _isOwnEditablePaper(p)) {
      rmPushRestoreToMendeley(p, { silent: true });
      showToast("♻️ Restored reference on website & Mendeley.", "success");
    } else {
      showToast("♻️ Restored reference from Trash.", "success");
    }
  };

  window.rmRestoreAllTrash = function () {
    if (!requireAdminAuth()) return;
    const restoredList = [];
    (STATE.papers || []).forEach(p => {
      if (p.in_trash && _canEditPaper(p)) {
        p.in_trash = false;
        delete p.trashed_at;
        delete p.removed_from_mendeley;
        _unmarkMendeleyDismissed(p);
        if (typeof clearDeletedPaperTombstone === "function") clearDeletedPaperTombstone(p.id, p.doi || "");
        restoredList.push(p);
      }
    });
    if (restoredList.length === 0) return;
    rmPersistPaperChanges("Restored All Trash", `Restored ${restoredList.length} references`);
    if (_isMendeleyTwoWayActive()) {
      (async () => {
        for (const p of restoredList) {
          if (_isOwnEditablePaper(p)) await rmPushRestoreToMendeley(p, { silent: true });
        }
      })();
      showToast(`♻️ Restored ${restoredList.length} reference(s) on website & Mendeley.`, "success");
    } else {
      showToast(`♻️ Restored ${restoredList.length} reference(s) from Trash.`, "success");
    }
  };

  window.rmEmptyTrashPermanently = async function () {
    if (!requireAdminAuth()) return;
    const trashed = (STATE.papers || []).filter(p => p.in_trash && _canEditPaper(p));
    if (trashed.length === 0) {
      showToast("Trash is already empty.", "info");
      return;
    }
    const twoWay = _isMendeleyTwoWayActive();
    const desc = twoWay
      ? "Two-Way Sync is ON — these references will ALSO be permanently deleted from your connected Mendeley account!"
      : "Website only — your Mendeley app will NOT be affected.";
    const ok = await confirmAction(`Permanently delete ${trashed.length} item(s) in Trash?`, desc);
    if (!ok) return;
    const ids = new Set(trashed.map(p => Number(p.id)));
    trashed.forEach(p => {
      _markMendeleyDismissed(p);
      if (typeof addDeletedPaperTombstone === "function") addDeletedPaperTombstone(Number(p.id), p.doi || "");
    });
    STATE.papers = (STATE.papers || []).filter(p => !ids.has(Number(p.id)));
    if (STATE.masterData && Array.isArray(STATE.masterData.papers)) {
      STATE.masterData.papers = STATE.masterData.papers.filter(p => !ids.has(Number(p.id)));
    }
    if (RM_STATE.inspPaperId && ids.has(Number(RM_STATE.inspPaperId))) rmCloseInspector();
    rmPersistPaperChanges("Emptied Trash", `Permanently removed ${trashed.length} reference(s)`);
    if (twoWay) {
      (async () => {
        for (const p of trashed) {
          if (_isOwnEditablePaper(p) && p.mendeley_id) await rmPushPermanentDeleteToMendeley(p, { silent: true });
        }
      })();
      showToast(`🔥 Permanently deleted ${trashed.length} reference(s) on website & Mendeley.`, "success");
    } else {
      showToast(`🔥 Permanently deleted ${trashed.length} reference(s) on website (Mendeley untouched).`, "success");
    }
  };

  // --------------------------------------------------------------------------
  // Single Citation Quick Actions
  // --------------------------------------------------------------------------
  window.rmQuickCopySingleCitation = async function (paperId) {
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
    if (!p) return;
    const c = rmFormatCitation(p, RM_STATE.citeStyle, 1);
    await rmCopyRichHtml(c.html, c.plain);
    showToast(`📋 Copied ${RM_STATE.citeStyle.toUpperCase()} citation (paste directly into Word with Ctrl+V)!`, "success");
  };

  window.rmCopyInspectorInText = async function (paperId) {
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
    if (!p) return;
    const c = rmFormatCitation(p, RM_STATE.citeStyle, 1);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(c.inText);
    }
    showToast(`Copied in-text citation: ${c.inText}`, "success");
  };

  window.rmCopyRawFormat = async function (paperId, fmt) {
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
    if (!p) return;
    const txt = fmt === "ris" ? rmFormatRisEntry(p) : rmFormatBibtexEntry(p);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(txt);
    }
    showToast(`Copied ${fmt.toUpperCase()} entry to clipboard!`, "success");
  };

  window.rmDownloadSingleWordXml = function (paperId) {
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
    if (!p) return;
    const xml = rmBuildWordSourcesXml([p]);
    _downloadBlob(xml, `Word_Source_${p.year || 2026}.xml`, "application/xml;charset=utf-8");
    showToast("📘 Downloaded Word Sources.xml for this reference!", "success");
  };

  // --------------------------------------------------------------------------
  // Batch Selection & Operations
  // --------------------------------------------------------------------------
  function rmUpdatePaperBatchBar(filtered = null) {
    if (!STATE.selectedPaperIds) STATE.selectedPaperIds = new Set();
    const bar = document.getElementById("paper-batch-bar");
    const countTextEl = document.getElementById("paper-batch-count-text");
    const customControls = document.getElementById("paper-batch-custom-controls");
    const delCountEl = document.getElementById("paper-batch-delete-count");
    const delLabelEl = document.getElementById("paper-batch-delete-label");
    const selectAllCb = document.getElementById("paper-select-all-cb");
    const specBox = document.getElementById("batch-lit-specific-box");
    const visSel = document.getElementById("batch-lit-visibility");

    const visibleList = filtered || RM_STATE.lastFiltered || [];
    const count = STATE.selectedPaperIds.size;

    if (bar) bar.classList.toggle("show", count > 0);
    if (countTextEl) countTextEl.textContent = `${count} selected`;
    if (delCountEl) delCountEl.textContent = String(count);
    if (delLabelEl) delLabelEl.textContent = RM_STATE.view === "trash" ? "Delete Forever" : "Trash";
    if (customControls) customControls.style.display = count > 0 ? "flex" : "none";

    if (specBox) {
      const m = visSel && typeof normalizeVisibilityMode === "function" ? normalizeVisibilityMode(visSel.value) : "Public";
      specBox.style.display = (count > 0 && (m === "Specific" || m === "Groups")) ? "block" : "none";
    }
    if (selectAllCb) {
      if (visibleList.length > 0 && visibleList.every(p => STATE.selectedPaperIds.has(Number(p.id)))) {
        selectAllCb.checked = true;
        selectAllCb.indeterminate = false;
      } else if (visibleList.some(p => STATE.selectedPaperIds.has(Number(p.id)))) {
        selectAllCb.checked = false;
        selectAllCb.indeterminate = true;
      } else {
        selectAllCb.checked = false;
        selectAllCb.indeterminate = false;
      }
    }
  }

  function rmToggleSelectPaper(id, isChecked) {
    if (!STATE.selectedPaperIds) STATE.selectedPaperIds = new Set();
    const numId = Number(id);
    if (isChecked) STATE.selectedPaperIds.add(numId);
    else STATE.selectedPaperIds.delete(numId);
    const row = document.getElementById(`paper-card-${numId}`);
    if (row) row.classList.toggle("rm-row-selected", Boolean(isChecked));
    rmUpdatePaperBatchBar();
  }

  function rmToggleSelectAllPapers(isChecked) {
    if (!STATE.selectedPaperIds) STATE.selectedPaperIds = new Set();
    const list = RM_STATE.lastFiltered || [];
    list.forEach(p => {
      if (isChecked) STATE.selectedPaperIds.add(Number(p.id));
      else STATE.selectedPaperIds.delete(Number(p.id));
    });
    rmRenderPapersList();
  }

  window.rmBatchAssignFolder = function () {
    if (!requireAdminAuth()) return;
    const val = document.getElementById("rm-batch-folder-select")?.value || "";
    if (!val || !val.includes("::")) {
      showToast("Choose a Collection or Group first.", "warn");
      return;
    }
    const [kind, name] = val.split("::");
    const field = kind === "group" ? "groups" : "collections";
    const ids = new Set(Array.from(STATE.selectedPaperIds || []).map(Number));
    const modified = [];
    (STATE.papers || []).forEach(p => {
      if (ids.has(Number(p.id)) && _canEditPaper(p)) {
        _ensurePaperArrays(p);
        if (!p[field].includes(name)) p[field].push(name);
        modified.push(p);
      }
    });
    rmPersistPaperChanges(`Organized ${kind}`, `Added ${modified.length} reference(s) to "${name}"`);
    if (kind === "collection" && _isMendeleyTwoWayActive() && modified.length > 0) {
      (async () => {
        for (const p of modified) {
          if (_isOwnEditablePaper(p)) await rmPushFolderDocLinkToMendeley(p, name, true);
        }
      })();
      showToast(`✅ Added ${modified.length} reference(s) to collection "${name}" & synced to Mendeley!`, "success");
    } else {
      showToast(`✅ Added ${modified.length} selected reference(s) to ${kind} "${name}"!`, "success");
    }
  };

  window.rmBatchToggleFavorite = function (flag) {
    if (!requireAdminAuth()) return;
    const ids = new Set(Array.from(STATE.selectedPaperIds || []).map(Number));
    const modified = [];
    (STATE.papers || []).forEach(p => {
      if (ids.has(Number(p.id)) && _canEditPaper(p)) {
        p.favorite = Boolean(flag);
        modified.push(p);
      }
    });
    rmPersistPaperChanges("Batch Starred References", `Marked ${modified.length} reference(s) as Favorite`);
    if (_isMendeleyTwoWayActive() && modified.length > 0) {
      (async () => {
        for (const p of modified) {
          if (_isOwnEditablePaper(p)) await rmPushUpdateToMendeley(p, { silent: true });
        }
      })();
      showToast(`⭐ Marked ${modified.length} reference(s) as Favorite & synced to Mendeley!`, "success");
    } else {
      showToast(`⭐ Marked ${modified.length} reference(s) as Favorite!`, "success");
    }
  };

  // --------------------------------------------------------------------------
  // Upgraded Add/Edit Manual Paper Modal & Soft-Delete Trash
  // --------------------------------------------------------------------------
  function rmOpenPaperModal(paperId = null) {
    if (!requireAdminAuth()) return;
    const modal = document.getElementById("paper-modal");
    if (!modal) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };

    if (paperId) {
      const p = (STATE.papers || []).find(x => Number(x.id) === Number(paperId));
      if (!p) return;
      if (!_canEditPaper(p)) {
        showToast("This is a shared Administrator reference paper (Read-Only).", "info");
        return;
      }
      _ensurePaperArrays(p);
      document.getElementById("paper-modal-title").textContent = "Edit Reference Details";
      set("pm-id", p.id);
      set("pm-title", _cleanText(p.title || ""));
      set("pm-authors", p.authors || "");
      set("pm-journal", _cleanText(p.journal || ""));
      set("pm-type", p.ref_type || "Journal Article");
      set("pm-year", p.year || 2026);
      set("pm-volume", p.volume || "");
      set("pm-issue", p.issue || "");
      set("pm-pages", p.pages || "");
      set("pm-doi", p.doi || "");
      set("pm-pdf-url", p.pdf_url || "");
      set("pm-collections", p.collections.join(", "));
      set("pm-groups", p.groups.join(", "));
      set("pm-material", p.material_system || "");
      set("pm-synthesis", p.synthesis_method || "First-principles DFT");
      set("pm-char", p.characterization_tags || "");
      set("pm-status", p.status || "To Read");
      set("pm-notes", p.notes || "");
      set("pm-abstract", _cleanText(p.abstract || ""));
      setChk("pm-weekly", p.in_weekly_report);
      setChk("pm-favorite", p.favorite);
      setChk("pm-mypub", _isMyPublication(p));
      if (typeof setVisibilityControlValues === "function") setVisibilityControlValues("pm", p.visibility || "Public", p.allowed_users || []);
    } else {
      document.getElementById("paper-modal-title").textContent = "Add Reference Manually";
      set("pm-id", "");
      set("pm-title", "");
      set("pm-authors", "");
      set("pm-journal", "");
      set("pm-type", "Journal Article");
      set("pm-year", 2026);
      set("pm-volume", "");
      set("pm-issue", "");
      set("pm-pages", "");
      set("pm-doi", "");
      set("pm-pdf-url", "");
      set("pm-collections", RM_STATE.view === "collection" ? RM_STATE.activeFolderName : "");
      set("pm-groups", RM_STATE.view === "group" ? RM_STATE.activeFolderName : "");
      set("pm-material", "");
      set("pm-synthesis", "First-principles DFT");
      set("pm-char", "");
      set("pm-status", "To Read");
      set("pm-notes", "");
      set("pm-abstract", "");
      setChk("pm-weekly", true);
      setChk("pm-favorite", RM_STATE.view === "favorites");
      setChk("pm-mypub", RM_STATE.view === "my_pubs");
      if (typeof setVisibilityControlValues === "function") setVisibilityControlValues("pm", "Public", []);
    }
    modal.classList.add("open");
  }

  async function rmSavePaperFromModal() {
    if (!requireAdminAuth()) return;
    const id = document.getElementById("pm-id")?.value || "";
    const existing = id ? (STATE.papers || []).find(x => Number(x.id) === Number(id)) : {};
    const rawDoi = (document.getElementById("pm-doi")?.value || "").trim();

    if (rawDoi && typeof findDuplicatePaperClient === "function") {
      const dup = findDuplicatePaperClient(rawDoi, id ? Number(id) : null);
      if (dup && !dup.in_trash) {
        closeModal("paper-modal");
        showDuplicateDoiWarning(dup, rawDoi);
        return;
      }
    }

    const curPersonalUser = (typeof isStrictAdminSession === "function" && !isStrictAdminSession() && typeof getCurrentPersonalUserRecord === "function")
      ? getCurrentPersonalUserRecord()
      : null;

    let visMeta = { visibility: "Public", allowed_users: [], allowed_groups: [] };
    if (typeof isStrictAdminSession === "function" && isStrictAdminSession()) {
      if (existing && existing._fromUserEmail) {
        visMeta = {
          visibility: "Private",
          allowed_users: [],
          allowed_groups: [],
          project_folder: existing.project_folder || "",
          owner_email: existing._fromUserEmail,
          owner_name: existing._fromUserName || existing.owner_name || "",
          _fromUserEmail: existing._fromUserEmail,
          _fromUserName: existing._fromUserName || ""
        };
      } else if (typeof getVisibilityControlValues === "function") {
        visMeta = getVisibilityControlValues("pm");
      }
    } else if (curPersonalUser) {
      visMeta = {
        visibility: "Private",
        allowed_users: [],
        allowed_groups: [],
        project_folder: typeof getPersonalUserFolderName === "function" ? getPersonalUserFolderName(curPersonalUser) : "",
        owner_email: typeof normalizeEmail === "function" ? normalizeEmail(curPersonalUser.email || "") : "",
        owner_name: curPersonalUser.name || ""
      };
    }

    const parseCsv = (idEl) => (document.getElementById(idEl)?.value || "").split(",").map(s => s.trim()).filter(Boolean);
    const titleVal = (document.getElementById("pm-title")?.value || "").trim();
    if (!titleVal) {
      showToast("Paper Title is required.", "warn");
      return;
    }

    const payload = {
      ...existing,
      title: titleVal,
      authors: (document.getElementById("pm-authors")?.value || "").trim(),
      journal: (document.getElementById("pm-journal")?.value || "").trim(),
      ref_type: document.getElementById("pm-type")?.value || "Journal Article",
      year: parseInt(document.getElementById("pm-year")?.value || "2026", 10) || 2026,
      volume: (document.getElementById("pm-volume")?.value || "").trim(),
      issue: (document.getElementById("pm-issue")?.value || "").trim(),
      pages: (document.getElementById("pm-pages")?.value || "").trim(),
      doi: rawDoi ? _normDoi(rawDoi) : "",
      pdf_url: (document.getElementById("pm-pdf-url")?.value || "").trim(),
      collections: parseCsv("pm-collections"),
      groups: parseCsv("pm-groups"),
      material_system: (document.getElementById("pm-material")?.value || "").trim(),
      synthesis_method: (document.getElementById("pm-synthesis")?.value || "").trim(),
      characterization_tags: (document.getElementById("pm-char")?.value || "").trim(),
      status: document.getElementById("pm-status")?.value || "To Read",
      notes: (document.getElementById("pm-notes")?.value || "").trim(),
      abstract: (document.getElementById("pm-abstract")?.value || "").trim(),
      in_weekly_report: document.getElementById("pm-weekly")?.checked ? 1 : 0,
      favorite: Boolean(document.getElementById("pm-favorite")?.checked),
      is_my_pub: Boolean(document.getElementById("pm-mypub")?.checked),
      added_at: existing?.added_at || Date.now(),
      in_trash: false,
      ...visMeta
    };

    let savedPaper = null;
    const prevCollections = id && existing && Array.isArray(existing.collections) ? [...existing.collections] : [];
    if (id) {
      const idx = STATE.papers.findIndex(x => Number(x.id) === Number(id));
      if (idx >= 0) {
        STATE.papers[idx] = { ...STATE.papers[idx], ...payload };
        savedPaper = STATE.papers[idx];
      }
    } else {
      payload.id = Date.now() + Math.floor(Math.random() * 100);
      STATE.papers.unshift(payload);
      savedPaper = payload;
    }

    closeModal("paper-modal");
    rmPersistPaperChanges(id ? "Updated Reference" : "Added Reference", payload.title.slice(0, 70));
    if (savedPaper && _isMendeleyTwoWayActive() && _isOwnEditablePaper(savedPaper)) {
      showToast(id ? "✅ Updated reference — syncing to Mendeley..." : "✅ Added reference — syncing to Mendeley...", "success");
      if (id) {
        rmPushUpdateToMendeley(savedPaper, { prevCollections });
      } else {
        rmPushCreateToMendeley(savedPaper);
      }
    } else {
      showToast(id ? "✅ Updated reference." : "✅ Added reference to library.", "success");
    }
  }

  async function rmDeletePaperItem(id) {
    if (!requireAdminAuth()) return;
    const p = (STATE.papers || []).find(x => Number(x.id) === Number(id));
    if (!p) return;
    if (!_canEditPaper(p)) {
      showToast("This is a shared Administrator reference paper (Read-Only).", "info");
      return;
    }
    const twoWay = _isMendeleyTwoWayActive() && _isOwnEditablePaper(p);

    // Soft-delete into Trash unless already in Trash
    if (!p.in_trash) {
      p.in_trash = true;
      p.trashed_at = Date.now();
      _markMendeleyDismissed(p);
      if (STATE.selectedPaperIds) STATE.selectedPaperIds.delete(Number(id));
      if (Number(RM_STATE.inspPaperId) === Number(id)) rmCloseInspector();
      rmPersistPaperChanges("Moved Reference to Trash", _cleanText(p.title).slice(0, 65));
      if (twoWay && p.mendeley_id) {
        rmPushTrashToMendeley(p, { silent: true });
        showToast("🗑️ Moved to Trash (synced to Mendeley Trash).", "info");
      } else {
        showToast("🗑️ Moved to website Trash (your Mendeley app is unaffected).", "info");
      }
      return;
    }

    const confirmTitle = twoWay && p.mendeley_id
      ? "Permanently delete this reference on website & Mendeley?"
      : "Permanently delete this reference on website?";
    const confirmDesc = twoWay && p.mendeley_id
      ? `${_cleanText(p.title)} (Two-Way Sync is ON — will also be permanently deleted from Mendeley)`
      : `${_cleanText(p.title)} (Will NOT be deleted in Mendeley app)`;
    const ok = await confirmAction(confirmTitle, confirmDesc);
    if (!ok) return;
    _markMendeleyDismissed(p);
    if (typeof addDeletedPaperTombstone === "function") addDeletedPaperTombstone(Number(id), p.doi || "");
    STATE.papers = (STATE.papers || []).filter(x => Number(x.id) !== Number(id));
    if (STATE.masterData && Array.isArray(STATE.masterData.papers)) {
      STATE.masterData.papers = STATE.masterData.papers.filter(x => Number(x.id) !== Number(id));
    }
    if (STATE.selectedPaperIds) STATE.selectedPaperIds.delete(Number(id));
    if (Number(RM_STATE.inspPaperId) === Number(id)) rmCloseInspector();
    rmPersistPaperChanges("Deleted Reference Permanently", _cleanText(p.title).slice(0, 65));
    if (twoWay && p.mendeley_id) {
      rmPushPermanentDeleteToMendeley(p, { silent: true });
      showToast("🔥 Permanently deleted on website & Mendeley.", "success");
    } else {
      showToast("🔥 Permanently removed on website (Mendeley app untouched).", "success");
    }
  }

  async function rmDeleteSelectedPapers() {
    if (!requireAdminAuth()) return;
    if (!STATE.selectedPaperIds || STATE.selectedPaperIds.size === 0) return;
    const ids = new Set(Array.from(STATE.selectedPaperIds).map(Number));
    const twoWay = _isMendeleyTwoWayActive();

    if (RM_STATE.view !== "trash") {
      const movedList = [];
      (STATE.papers || []).forEach(p => {
        if (ids.has(Number(p.id)) && _canEditPaper(p)) {
          p.in_trash = true;
          p.trashed_at = Date.now();
          _markMendeleyDismissed(p);
          movedList.push(p);
        }
      });
      STATE.selectedPaperIds.clear();
      if (RM_STATE.inspPaperId && ids.has(Number(RM_STATE.inspPaperId))) rmCloseInspector();
      rmPersistPaperChanges("Moved References to Trash", `Moved ${movedList.length} reference(s) to Trash`);
      if (twoWay) {
        (async () => {
          for (const p of movedList) {
            if (_isOwnEditablePaper(p) && p.mendeley_id) await rmPushTrashToMendeley(p, { silent: true });
          }
        })();
        showToast(`🗑️ Moved ${movedList.length} reference(s) to Trash (synced to Mendeley Trash).`, "info");
      } else {
        showToast(`🗑️ Moved ${movedList.length} reference(s) to website Trash (Mendeley app untouched).`, "info");
      }
      return;
    }

    const toDelete = (STATE.papers || []).filter(p => ids.has(Number(p.id)) && _canEditPaper(p));
    const confirmDesc = twoWay
      ? "Two-Way Sync is ON — these references will ALSO be permanently deleted from your connected Mendeley account!"
      : "Website only — your Mendeley app will NOT be affected.";
    const ok = await confirmAction(`Permanently delete ${toDelete.length} reference(s)?`, confirmDesc);
    if (!ok) return;
    toDelete.forEach(p => {
      _markMendeleyDismissed(p);
      if (typeof addDeletedPaperTombstone === "function") addDeletedPaperTombstone(Number(p.id), p.doi || "");
    });
    const delIds = new Set(toDelete.map(p => Number(p.id)));
    STATE.papers = (STATE.papers || []).filter(p => !delIds.has(Number(p.id)));
    if (STATE.masterData && Array.isArray(STATE.masterData.papers)) {
      STATE.masterData.papers = STATE.masterData.papers.filter(p => !delIds.has(Number(p.id)));
    }
    STATE.selectedPaperIds.clear();
    if (RM_STATE.inspPaperId && delIds.has(Number(RM_STATE.inspPaperId))) rmCloseInspector();
    rmPersistPaperChanges("Permanently Deleted References", `Removed ${toDelete.length} reference(s)`);
    if (twoWay) {
      (async () => {
        for (const p of toDelete) {
          if (_isOwnEditablePaper(p) && p.mendeley_id) await rmPushPermanentDeleteToMendeley(p, { silent: true });
        }
      })();
      showToast(`🔥 Permanently deleted ${toDelete.length} reference(s) on website & Mendeley.`, "success");
    } else {
      showToast(`🔥 Permanently deleted ${toDelete.length} reference(s) on website.`, "success");
    }
  }

  // --------------------------------------------------------------------------
  // Universal Importers: DOI, arXiv, BibTeX, RIS, Word XML, EndNote, CSL-JSON, PDF
  // --------------------------------------------------------------------------
  window.rmOpenImportModal = function (tab = "doi") {
    rmCloseAddMenu();
    if (!requireAdminAuth()) return;
    rmRenderSidebar();
    rmSwitchImportTab(tab);
    const m = document.getElementById("rm-import-modal");
    if (m) m.classList.add("open");
  };

  window.rmSwitchImportTab = function (tab) {
    RM_STATE.importTab = tab || "doi";
    document.querySelectorAll("[data-rm-imp-tab]").forEach(b => b.classList.toggle("active", b.dataset.rmImpTab === RM_STATE.importTab));
    ["doi", "file", "pdf"].forEach(t => {
      const p = document.getElementById(`rm-imp-pane-${t}`);
      if (p) p.style.display = t === RM_STATE.importTab ? "block" : "none";
    });
  };

  function _getDefaultImportMeta() {
    const targetVal = document.getElementById("rm-imp-target-folder")?.value || "";
    const cols = [];
    const grps = [];
    if (targetVal.startsWith("collection::")) cols.push(targetVal.slice(12));
    else if (targetVal.startsWith("group::")) grps.push(targetVal.slice(7));

    const curPersonalUser = (typeof isStrictAdminSession === "function" && !isStrictAdminSession() && typeof getCurrentPersonalUserRecord === "function")
      ? getCurrentPersonalUserRecord()
      : null;

    let visMeta = { visibility: "Public", allowed_users: [], allowed_groups: [] };
    if (typeof isStrictAdminSession === "function" && isStrictAdminSession() && typeof getVisibilityControlValues === "function") {
      visMeta = getVisibilityControlValues("lit-doi");
    } else if (curPersonalUser) {
      visMeta = {
        visibility: "Private",
        allowed_users: [],
        allowed_groups: [],
        project_folder: typeof getPersonalUserFolderName === "function" ? getPersonalUserFolderName(curPersonalUser) : "",
        owner_email: typeof normalizeEmail === "function" ? normalizeEmail(curPersonalUser.email || "") : "",
        owner_name: curPersonalUser.name || ""
      };
    }
    return { cols, grps, visMeta };
  }

  function _addParsedRecordsToLibrary(records, sourceLabel = "Import") {
    const { cols, grps, visMeta } = _getDefaultImportMeta();
    let added = 0;
    let skipped = 0;
    let newFolders = 0;
    const newlyAddedPapers = [];
    const baseTs = Date.now();

    (records || []).forEach((rec, i) => {
      const cleanTitle = _cleanText(rec.title || "");
      if (!cleanTitle) return;
      const cleanDoi = rec.doi ? _normDoi(rec.doi) : "";

      // Duplicate check by DOI or exact title+year
      const dup = (STATE.papers || []).find(p => {
        if (p.in_trash) return false;
        if (cleanDoi && p.doi && _normDoi(p.doi) === cleanDoi) return true;
        const k1 = _normTitleKey(p.title);
        const k2 = _normTitleKey(cleanTitle);
        return k1.length >= 16 && k1 === k2 && String(p.year || "") === String(rec.year || "");
      });
      if (dup) {
        // Even if duplicate, merge any new groups/collections
        _ensurePaperArrays(dup);
        (rec.groups || []).forEach(g => { if (g && !dup.groups.includes(g)) dup.groups.push(g); });
        (rec.collections || []).forEach(c => { if (c && !dup.collections.includes(c)) dup.collections.push(c); });
        skipped++;
        return;
      }

      const paperCols = Array.from(new Set([...(rec.collections || []), ...cols].filter(Boolean)));
      const paperGrps = Array.from(new Set([...(rec.groups || []), ...grps].filter(Boolean)));

      paperCols.forEach(c => {
        if (!STATE.refCollections.includes(c)) { STATE.refCollections.push(c); newFolders++; }
      });
      paperGrps.forEach(g => {
        if (!STATE.refGroups.includes(g)) { STATE.refGroups.push(g); newFolders++; }
      });

      const newPaper = {
        id: baseTs + i * 7 + Math.floor(Math.random() * 5),
        doi: cleanDoi,
        title: cleanTitle,
        authors: rec.authors || "Unknown",
        journal: _cleanText(rec.journal || ""),
        ref_type: rec.ref_type || "Journal Article",
        year: parseInt(rec.year, 10) || 2026,
        volume: rec.volume || "",
        issue: rec.issue || "",
        pages: rec.pages || "",
        pdf_url: rec.pdf_url || "",
        abstract: _cleanText(rec.abstract || ""),
        citation_count: Number(rec.citation_count) || 0,
        material_system: rec.material_system || "",
        synthesis_method: rec.synthesis_method || "",
        characterization_tags: rec.characterization_tags || "",
        collections: paperCols,
        groups: paperGrps,
        status: rec.status || "To Read",
        notes: rec.notes || "",
        favorite: Boolean(rec.favorite),
        is_my_pub: Boolean(rec.is_my_pub),
        in_weekly_report: 1,
        added_at: baseTs - i,
        in_trash: false,
        ...visMeta
      };
      STATE.papers.unshift(newPaper);
      newlyAddedPapers.push(newPaper);
      added++;
    });

    rmPersistPaperChanges(sourceLabel, `Added ${added}, skipped ${skipped} duplicate(s)`);
    if (newlyAddedPapers.length > 0 && _isMendeleyTwoWayActive()) {
      (async () => {
        let pushed = 0;
        for (const np of newlyAddedPapers) {
          if (_isOwnEditablePaper(np)) {
            const r = await rmPushCreateToMendeley(np, { silent: true });
            if (r && r.ok) pushed++;
          }
        }
        if (pushed > 0) {
          showToast(`☁️ Synced ${pushed} new reference(s) to your connected Mendeley account!`, "success");
        }
      })();
    }
    return { added, skipped, newFolders };
  }

  async function _fetchSingleIdentifier(rawToken) {
    const token = String(rawToken || "").trim();
    if (!token) return null;

    // 1. Detect arXiv ID
    const arxivMatch = token.match(/(?:arxiv\.org\/(?:abs|pdf)\/|arxiv:\s*)(\d{4}\.\d{4,5}(?:v\d+)?)/i)
      || (/^\d{4}\.\d{4,5}(?:v\d+)?$/.test(token) ? [token, token] : null);
    if (arxivMatch) {
      const aid = arxivMatch[1];
      const res = await fetch(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(aid)}`);
      if (!res.ok) throw new Error(`arXiv ${aid} not found`);
      const xmlText = await res.text();
      const doc = new DOMParser().parseFromString(xmlText, "application/xml");
      const entry = doc.querySelector("entry");
      if (!entry) throw new Error(`arXiv ${aid} returned empty entry`);
      const title = (entry.querySelector("title")?.textContent || "").replace(/\s+/g, " ").trim();
      const authors = Array.from(entry.querySelectorAll("author name")).map(n => n.textContent.trim()).join(", ");
      const published = entry.querySelector("published")?.textContent || "";
      const year = parseInt(published.slice(0, 4), 10) || 2026;
      const abstract = (entry.querySelector("summary")?.textContent || "").replace(/\s+/g, " ").trim();
      const doiEl = entry.querySelector("doi");
      return {
        title,
        authors,
        journal: `arXiv:${aid}`,
        ref_type: "Preprint",
        year,
        doi: doiEl ? doiEl.textContent.trim() : `10.48550/arXiv.${aid.replace(/v\d+$/i, "")}`,
        pdf_url: `https://arxiv.org/pdf/${aid}.pdf`,
        abstract
      };
    }

    // 2. Standard Crossref DOI
    const cleaned = _normDoi(token);
    if (!cleaned || !cleaned.startsWith("10.")) throw new Error(`Invalid DOI or arXiv ID: ${token}`);
    const crRes = await fetch(`https://api.crossref.org/works/${encodeURIComponent(cleaned)}`);
    if (!crRes.ok) throw new Error(`DOI '${cleaned}' not found on Crossref.`);
    const msg = (await crRes.json()).message || {};
    return {
      doi: cleaned,
      title: _cleanText((msg.title && msg.title[0]) || "Untitled Paper"),
      authors: (msg.author || []).map(a => `${a.given || ""} ${a.family || ""}`.trim()).filter(Boolean).join(", ") || "Unknown",
      journal: _cleanText((msg["container-title"] && msg["container-title"][0]) || msg.publisher || "Journal"),
      ref_type: msg.type === "book" ? "Book" : msg.type === "proceedings-article" ? "Conference Proceedings" : "Journal Article",
      year: msg.issued?.["date-parts"]?.[0]?.[0] || 2026,
      volume: msg.volume || "",
      issue: msg.issue || "",
      pages: msg.page || msg["article-number"] || "",
      abstract: _cleanText(msg.abstract || ""),
      citation_count: msg["is-referenced-by-count"] || 0,
      pdf_url: (msg.link && msg.link.find(l => l["content-type"] === "application/pdf")?.URL) || ""
    };
  }

  async function rmHandleLitDoiFetch() {
    if (!requireAdminAuth()) return;
    const input = document.getElementById("lit-doi-input");
    const val = (input?.value || "").trim();
    if (!val) {
      showToast("Paste a DOI, URL, or arXiv ID first.", "warn");
      return;
    }
    if (typeof findDuplicatePaperClient === "function") {
      const dup = findDuplicatePaperClient(val);
      if (dup && !dup.in_trash) {
        showDuplicateDoiWarning(dup, val);
        return;
      }
    }
    const btn = document.getElementById("lit-doi-btn");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Fetching..."; }
    try {
      const rec = await _fetchSingleIdentifier(val);
      if (rec) {
        const res = _addParsedRecordsToLibrary([rec], "Quick DOI/arXiv Import");
        if (input) input.value = "";
        if (res.added > 0) showToast(`✅ Added "${rec.title.slice(0, 58)}..."`, "success");
        else showToast("⚠️ Reference already exists in your library.", "warn");
      }
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "⚡ Add DOI"; }
    }
  }

  window.rmRunBulkIdentifierImport = async function () {
    if (!requireAdminAuth()) return;
    const raw = (document.getElementById("rm-bulk-doi-input")?.value || "").trim();
    const statusEl = document.getElementById("rm-bulk-doi-status");
    const btn = document.getElementById("rm-bulk-doi-btn");
    const tokens = raw.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
    if (tokens.length === 0) {
      showToast("Paste at least one DOI, URL, or arXiv ID.", "warn");
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = `⏳ Fetching 0/${tokens.length}...`; }
    const fetched = [];
    const errors = [];
    for (let i = 0; i < tokens.length; i++) {
      if (btn) btn.textContent = `⏳ Fetching ${i + 1}/${tokens.length}...`;
      if (statusEl) statusEl.textContent = `Resolving (${i + 1}/${tokens.length}): ${tokens[i]}`;
      try {
        const rec = await _fetchSingleIdentifier(tokens[i]);
        if (rec) fetched.push(rec);
      } catch (e) {
        errors.push(`${tokens[i]} (${e.message})`);
      }
    }
    const { added, skipped } = _addParsedRecordsToLibrary(fetched, "Bulk DOI/arXiv Import");
    if (btn) { btn.disabled = false; btn.textContent = "⚡ Fetch & Add All"; }
    if (statusEl) {
      statusEl.textContent = `Done: Added ${added}, Skipped ${skipped} duplicate(s)${errors.length ? `, Failed ${errors.length}` : ""}.`;
    }
    if (added > 0) {
      document.getElementById("rm-bulk-doi-input").value = "";
      showToast(`✅ Imported ${added} reference(s)${skipped ? ` (${skipped} duplicates skipped)` : ""}!`, "success");
      if (errors.length === 0) closeModal("rm-import-modal");
    } else if (errors.length > 0) {
      showToast(`Import issue: ${errors[0]}`, "error");
    } else {
      showToast(`All ${skipped} reference(s) are already in your library.`, "info");
    }
  };

  // --- BibTeX Parser (Preserves mendeley-groups & mendeley-tags!) ---
  function rmParseBibtex(text) {
    const records = [];
    const str = String(text || "");
    const entryRe = /@(\w+)\s*\{\s*([^,\s]*)\s*,/g;
    let match;
    while ((match = entryRe.exec(str)) !== null) {
      const typeRaw = match[1].toLowerCase();
      if (typeRaw === "comment" || typeRaw === "preamble" || typeRaw === "string") continue;
      // Walk balanced braces to find entry end
      let depth = 1;
      let pos = match.index + match[0].length;
      const startBody = pos;
      while (pos < str.length && depth > 0) {
        if (str[pos] === "{") depth++;
        else if (str[pos] === "}") depth--;
        pos++;
      }
      const body = str.slice(startBody, Math.max(startBody, pos - 1));
      const fields = {};
      let i = 0;
      while (i < body.length) {
        while (i < body.length && /[\s,]/.test(body[i])) i++;
        const kStart = i;
        while (i < body.length && /[A-Za-z0-9_-]/.test(body[i])) i++;
        const key = body.slice(kStart, i).toLowerCase();
        if (!key) { i++; continue; }
        while (i < body.length && /\s/.test(body[i])) i++;
        if (body[i] !== "=") {
          while (i < body.length && body[i] !== ",") i++;
          continue;
        }
        i++; // skip '='
        while (i < body.length && /\s/.test(body[i])) i++;
        let val = "";
        if (body[i] === "{") {
          let d = 1; i++;
          const vStart = i;
          while (i < body.length && d > 0) {
            if (body[i] === "{") d++;
            else if (body[i] === "}") d--;
            i++;
          }
          val = body.slice(vStart, Math.max(vStart, i - 1));
        } else if (body[i] === '"') {
          i++;
          const vStart = i;
          while (i < body.length && !(body[i] === '"' && body[i - 1] !== "\\")) i++;
          val = body.slice(vStart, i);
          i++;
        } else {
          const vStart = i;
          while (i < body.length && body[i] !== "," && body[i] !== "\n") i++;
          val = body.slice(vStart, i).trim();
        }
        // Clean BibTeX wrapper braces & LaTeX accents gently
        fields[key] = val
          .replace(/\{\\textsubscript\{([^}]+)\}\}/g, "<sub>$1</sub>")
          .replace(/\\textsubscript\{([^}]+)\}/g, "<sub>$1</sub>")
          .replace(/\{\\textsuperscript\{([^}]+)\}\}/g, "<sup>$1</sup>")
          .replace(/\\textsuperscript\{([^}]+)\}/g, "<sup>$1</sup>")
          .replace(/\$\_\{([^}]+)\}\$/g, "<sub>$1</sub>")
          .replace(/\$\_([0-9a-zA-Z+-]+)\$/g, "<sub>$1</sub>")
          .replace(/\$\^\{([^}]+)\}\$/g, "<sup>$1</sup>")
          .replace(/\$\^([0-9a-zA-Z+-]+)\$/g, "<sup>$1</sup>")
          .replace(/\\textit\{([^}]+)\}/g, "<i>$1</i>")
          .replace(/\\emph\{([^}]+)\}/g, "<i>$1</i>")
          .replace(/[{}]/g, "")
          .replace(/\s+/g, " ")
          .trim();
      }

      if (!fields.title) continue;
      const typeMap = {
        article: "Journal Article",
        book: "Book",
        inbook: "Book",
        inproceedings: "Conference Proceedings",
        conference: "Conference Proceedings",
        phdthesis: "Thesis",
        mastersthesis: "Thesis",
        manual: "Software / Manual",
        misc: "Preprint"
      };
      const rawGroups = (fields["mendeley-groups"] || fields["groups"] || "")
        .split(/[,;]/).map(s => s.trim()).filter(Boolean);
      const rawTags = [fields["mendeley-tags"], fields["keywords"]].filter(Boolean).join(", ");
      const authorsClean = (fields.author || "").replace(/\s+and\s+/gi, "; ");

      records.push({
        title: fields.title,
        authors: authorsClean,
        journal: fields.journal || fields.booktitle || fields.publisher || "",
        ref_type: typeMap[typeRaw] || "Journal Article",
        year: parseInt(fields.year, 10) || 2026,
        volume: fields.volume || "",
        issue: fields.number || fields.issue || "",
        pages: (fields.pages || "").replace(/--/g, "–"),
        doi: fields.doi || "",
        pdf_url: fields.url || "",
        abstract: fields.abstract || "",
        notes: fields.annote || fields.note || "",
        characterization_tags: rawTags,
        groups: rawGroups
      });
    }
    return records;
  }

  // --- RIS Parser ---
  function rmParseRis(text) {
    const records = [];
    let cur = null;
    const lines = String(text || "").split(/\r?\n/);
    const flush = () => {
      if (cur && cur.title) {
        cur.authors = cur._authors.join("; ");
        cur.pages = cur._sp ? (cur._ep ? `${cur._sp}–${cur._ep}` : cur._sp) : "";
        cur.characterization_tags = cur._kw.join(", ");
        records.push(cur);
      }
      cur = null;
    };
    lines.forEach(line => {
      const m = line.match(/^([A-Z0-9]{2})\s{1,2}-\s?(.*)$/);
      if (!m) return;
      const tag = m[1];
      const val = m[2].trim();
      if (tag === "TY") {
        flush();
        const tMap = { JOUR: "Journal Article", BOOK: "Book", CONF: "Conference Proceedings", THES: "Thesis", UNPB: "Preprint", COMP: "Software / Manual" };
        cur = { ref_type: tMap[val] || "Journal Article", _authors: [], _kw: [], groups: [] };
      } else if (tag === "ER") {
        flush();
      } else if (cur) {
        if (tag === "TI" || tag === "T1") cur.title = val;
        else if (tag === "AU" || tag === "A1") cur._authors.push(val);
        else if (tag === "JO" || tag === "JF" || tag === "T2") { if (!cur.journal) cur.journal = val; }
        else if (tag === "PY" || tag === "Y1") cur.year = parseInt(val.slice(0, 4), 10) || 2026;
        else if (tag === "VL") cur.volume = val;
        else if (tag === "IS") cur.issue = val;
        else if (tag === "SP") cur._sp = val;
        else if (tag === "EP") cur._ep = val;
        else if (tag === "DO") cur.doi = val;
        else if (tag === "AB" || tag === "N2") cur.abstract = val;
        else if (tag === "UR" || tag === "L1") { if (!cur.pdf_url) cur.pdf_url = val; }
        else if (tag === "N1") cur.notes = val;
        else if (tag === "KW") cur._kw.push(val);
      }
    });
    flush();
    return records;
  }

  // --- Microsoft Word Sources.xml Parser ---
  function rmParseWordXml(text) {
    const records = [];
    const doc = new DOMParser().parseFromString(String(text || ""), "application/xml");
    const sources = Array.from(doc.getElementsByTagName("*")).filter(el => el.localName === "Source");
    const getChild = (parent, name) => {
      const el = Array.from(parent.getElementsByTagName("*")).find(x => x.localName === name);
      return el ? (el.textContent || "").trim() : "";
    };
    sources.forEach(src => {
      const title = getChild(src, "Title");
      if (!title) return;
      const persons = Array.from(src.getElementsByTagName("*")).filter(x => x.localName === "Person");
      const authors = persons.map(per => {
        const l = getChild(per, "Last");
        const f = getChild(per, "First");
        return f ? `${f} ${l}` : l;
      }).filter(Boolean).join(", ");
      records.push({
        title,
        authors,
        journal: getChild(src, "JournalName") || getChild(src, "BookTitle") || getChild(src, "Publisher"),
        year: parseInt(getChild(src, "Year"), 10) || 2026,
        volume: getChild(src, "Volume"),
        issue: getChild(src, "Issue"),
        pages: getChild(src, "Pages"),
        doi: getChild(src, "DOI"),
        pdf_url: getChild(src, "URL"),
        notes: getChild(src, "Comments")
      });
    });
    return records;
  }

  // --- EndNote (.enw) Parser ---
  function rmParseEnw(text) {
    const records = [];
    const blocks = String(text || "").split(/\r?\n\s*\r?\n/);
    blocks.forEach(blk => {
      const rec = { _authors: [], _kw: [] };
      blk.split(/\r?\n/).forEach(l => {
        const m = l.match(/^%([A-Z0-9])\s+(.*)$/);
        if (!m) return;
        const [, k, v] = m;
        if (k === "T") rec.title = v.trim();
        else if (k === "A") rec._authors.push(v.trim());
        else if (k === "J" || k === "B") rec.journal = v.trim();
        else if (k === "D") rec.year = parseInt(v.trim().slice(0, 4), 10) || 2026;
        else if (k === "V") rec.volume = v.trim();
        else if (k === "N") rec.issue = v.trim();
        else if (k === "P") rec.pages = v.trim();
        else if (k === "R") rec.doi = v.trim();
        else if (k === "X") rec.abstract = v.trim();
        else if (k === "U") rec.pdf_url = v.trim();
        else if (k === "K") rec._kw.push(v.trim());
      });
      if (rec.title) {
        rec.authors = rec._authors.join("; ");
        rec.characterization_tags = rec._kw.join(", ");
        records.push(rec);
      }
    });
    return records;
  }

  // --- CSL-JSON Parser ---
  function rmParseCslJson(text) {
    let arr = JSON.parse(text);
    if (!Array.isArray(arr)) arr = [arr];
    return arr.map(item => ({
      title: item.title || "",
      authors: (item.author || []).map(a => `${a.given || ""} ${a.family || ""}`.trim()).filter(Boolean).join(", "),
      journal: item["container-title"] || item.publisher || "",
      year: item.issued?.["date-parts"]?.[0]?.[0] || 2026,
      volume: item.volume || "",
      issue: item.issue || "",
      pages: item.page || "",
      doi: item.DOI || item.doi || "",
      pdf_url: item.URL || item.url || "",
      abstract: item.abstract || "",
      notes: item.note || ""
    })).filter(r => r.title);
  }

  function rmParseAnyReferenceText(text, filename = "") {
    const trimmed = String(text || "").trim();
    const ext = filename.toLowerCase();
    if (!trimmed) return [];
    if (ext.endsWith(".json") || trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try { return rmParseCslJson(trimmed); } catch (e) {}
    }
    if (ext.endsWith(".xml") || trimmed.startsWith("<?xml") || trimmed.includes("<b:Sources") || trimmed.includes("<Sources")) {
      return rmParseWordXml(trimmed);
    }
    if (ext.endsWith(".ris") || /^TY\s+-/m.test(trimmed)) {
      return rmParseRis(trimmed);
    }
    if (ext.endsWith(".enw") || /^%0\s+/m.test(trimmed)) {
      return rmParseEnw(trimmed);
    }
    return rmParseBibtex(trimmed);
  }

  window.rmParseBibtex = rmParseBibtex;
  window.rmParseRis = rmParseRis;
  window.rmParseWordXml = rmParseWordXml;

  function _processUploadedRefFiles(files, isMendeleySync = false) {
    if (!requireAdminAuth()) return;
    if (!files || !files.length) return;
    const allParsed = [];
    let remaining = files.length;

    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = rmParseAnyReferenceText(reader.result, file.name);
          allParsed.push(...parsed);
        } catch (err) {
          showToast(`Failed to parse ${file.name}: ${err.message}`, "error");
        }
        remaining--;
        if (remaining === 0) {
          if (isMendeleySync) {
            const mirrorRemovals = Boolean(document.getElementById("rm-mend-file-mirror-removals")?.checked);
            const stats = _reconcileMendeleyRecords(allParsed, {
              sourceLabel: "Mendeley File Sync",
              mirrorRemovals,
              includeDismissed: false
            });
            _saveUserMendeleyCreds({ last_sync: new Date().toISOString() });
            rmUpdateMendeleyStatusBadge();
            closeModal("rm-mendeley-modal");
            showToast(`✅ Mendeley Sync: +${stats.added} added, ↻${stats.updated} updated${stats.removed ? `, −${stats.removed} removed (deleted in Mendeley)` : ""}${stats.dismissedSkipped ? `, ⊘${stats.dismissedSkipped} kept deleted on website` : ""}!`, "success");
          } else {
            const { added, skipped, newFolders } = _addParsedRecordsToLibrary(allParsed, "Imported Reference File");
            closeModal("rm-import-modal");
            showToast(`✅ Imported ${added} new reference(s)${newFolders ? ` & ${newFolders} Group(s)` : ""}${skipped ? ` (${skipped} duplicates merged/skipped)` : ""}!`, "success");
          }
        }
      };
      reader.readAsText(file);
    });
  }

  window.rmHandleFileDrop = function (ev, isMendeleySync = false) {
    ev.preventDefault();
    ev.currentTarget?.classList.remove("dragover");
    _processUploadedRefFiles(ev.dataTransfer?.files, isMendeleySync);
  };
  window.rmHandleFileInputChange = function (ev, isMendeleySync = false) {
    _processUploadedRefFiles(ev.target?.files, isMendeleySync);
    if (ev.target) ev.target.value = "";
  };

  window.rmImportPastedBibOrRis = function () {
    if (!requireAdminAuth()) return;
    const raw = (document.getElementById("rm-raw-bib-input")?.value || "").trim();
    if (!raw) {
      showToast("Paste BibTeX, RIS, Word XML, or CSL-JSON text first.", "warn");
      return;
    }
    const parsed = rmParseAnyReferenceText(raw, "");
    if (!parsed.length) {
      showToast("Could not detect any valid BibTeX / RIS / XML entries.", "error");
      return;
    }
    const { added, skipped, newFolders } = _addParsedRecordsToLibrary(parsed, "Pasted BibTeX/RIS Import");
    document.getElementById("rm-raw-bib-input").value = "";
    closeModal("rm-import-modal");
    showToast(`✅ Imported ${added} reference(s)${newFolders ? ` & ${newFolders} group(s)` : ""}${skipped ? ` (${skipped} duplicates skipped)` : ""}!`, "success");
  };

  // --- Client-Side PDF Auto-DOI Scanner ---
  async function _scanPdfFilesForDois(files) {
    if (!requireAdminAuth()) return;
    if (!files || !files.length) return;
    const statusEl = document.getElementById("rm-pdf-status");
    const foundRecords = [];
    let noDoiCount = 0;

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (statusEl) statusEl.textContent = `Scanning PDF (${i + 1}/${files.length}): ${f.name}...`;
      const buf = await f.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const head = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 380000)));
      const tail = bytes.length > 380000
        ? new TextDecoder("latin1").decode(bytes.subarray(Math.max(0, bytes.length - 90000)))
        : "";
      const sample = head + "\n" + tail;

      const doiMatch = sample.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/);
      const arxivMatch = sample.match(/arXiv:(\d{4}\.\d{4,5}(?:v\d+)?)/i);
      const ident = doiMatch ? doiMatch[1].replace(/[.,;)\]]+$/, "") : (arxivMatch ? `arXiv:${arxivMatch[1]}` : "");

      if (ident) {
        if (statusEl) statusEl.textContent = `Found ${ident} in ${f.name} — fetching Crossref/arXiv...`;
        try {
          const rec = await _fetchSingleIdentifier(ident);
          if (rec) foundRecords.push(rec);
        } catch (e) {
          noDoiCount++;
        }
      } else {
        noDoiCount++;
      }
    }

    if (foundRecords.length > 0) {
      const { added, skipped } = _addParsedRecordsToLibrary(foundRecords, "PDF DOI Auto-Import");
      if (statusEl) statusEl.textContent = `Done: Added ${added} from PDF (${skipped} duplicates${noDoiCount ? `, ${noDoiCount} without embedded DOI` : ""}).`;
      showToast(`📄 Extracted & added ${added} reference(s) from PDF!`, "success");
      if (noDoiCount === 0) closeModal("rm-import-modal");
    } else {
      if (statusEl) statusEl.textContent = "No readable DOI/arXiv string found inside PDF stream (scanned/compressed PDF). Please paste DOI or BibTeX instead.";
      showToast("No plain DOI found inside PDF. Try DOI or BibTeX tab.", "warn");
    }
  }

  window.rmHandlePdfDrop = function (ev) {
    ev.preventDefault();
    ev.currentTarget?.classList.remove("dragover");
    _scanPdfFilesForDois(ev.dataTransfer?.files);
  };
  window.rmHandlePdfInputChange = function (ev) {
    _scanPdfFilesForDois(ev.target?.files);
    if (ev.target) ev.target.value = "";
  };

  // --------------------------------------------------------------------------
  // Microsoft Word Integration & Citation Composer Modal
  // --------------------------------------------------------------------------
  window.rmOpenWordModal = function (tab = "builder", scopeOverride = null) {
    if (!requireAdminAuth()) return;
    const modal = document.getElementById("rm-word-modal");
    if (!modal) return;
    const scopeSel = document.getElementById("rm-word-scope");
    if (scopeSel) {
      if (scopeOverride) scopeSel.value = scopeOverride;
      else if (STATE.selectedPaperIds && STATE.selectedPaperIds.size > 0) scopeSel.value = "selected";
      else scopeSel.value = "active";
    }
    const styleSel = document.getElementById("rm-word-style");
    if (styleSel && RM_STATE.citeStyle !== "bibtex" && RM_STATE.citeStyle !== "ris") {
      styleSel.value = RM_STATE.citeStyle;
    }
    rmSwitchWordTab(tab);
    rmRefreshWordPreview();
    modal.classList.add("open");
  };

  window.rmSwitchWordTab = function (tab) {
    RM_STATE.wordTab = tab || "builder";
    document.querySelectorAll("[data-rm-word-tab]").forEach(b => b.classList.toggle("active", b.dataset.rmWordTab === RM_STATE.wordTab));
    ["builder", "sourcesxml", "export"].forEach(t => {
      const p = document.getElementById(`rm-word-pane-${t}`);
      if (p) p.style.display = t === RM_STATE.wordTab ? "block" : "none";
    });
  };

  window.rmRefreshWordPreview = function () {
    const scope = document.getElementById("rm-word-scope")?.value || "active";
    const style = document.getElementById("rm-word-style")?.value || "aps";
    const papers = _getScopedPapers(scope);

    const badge = document.getElementById("rm-word-count-badge");
    if (badge) badge.textContent = `${papers.length} ref${papers.length === 1 ? "" : "s"}`;

    const inTextEl = document.getElementById("rm-word-intext-preview");
    const previewEl = document.getElementById("rm-word-bib-preview");
    if (!previewEl) return;

    if (papers.length === 0) {
      if (inTextEl) inTextEl.textContent = "—";
      previewEl.innerHTML = `<div style="color:#64748b; text-align:center; padding:16px;">No references in selected scope.</div>`;
      return;
    }

    const formatted = papers.map((p, idx) => rmFormatCitation(p, style, idx + 1));
    if (inTextEl) {
      if (style === "apa") {
        inTextEl.textContent = formatted.slice(0, 3).map(f => f.inText).join("; ") + (formatted.length > 3 ? " ..." : "");
      } else if (papers.length === 1) {
        inTextEl.textContent = formatted[0].inText;
      } else if (style === "science") {
        inTextEl.textContent = `(1–${papers.length})`;
      } else {
        inTextEl.textContent = `[1–${papers.length}]`;
      }
    }

    previewEl.innerHTML = formatted.map(f => `<p style="margin:0 0 7px; padding-left:22px; text-indent:-22px;">${f.html}</p>`).join("");
  };

  window.rmCopyWordInText = async function () {
    const txt = document.getElementById("rm-word-intext-preview")?.textContent || "";
    if (!txt || txt === "—") return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(txt);
    }
    showToast(`📋 Copied in-text citation: ${txt}`, "success");
  };

  window.rmCopyWordRichBib = async function () {
    const scope = document.getElementById("rm-word-scope")?.value || "active";
    const style = document.getElementById("rm-word-style")?.value || "aps";
    const papers = _getScopedPapers(scope);
    if (!papers.length) {
      showToast("No references to copy.", "warn");
      return;
    }
    const items = papers.map((p, idx) => rmFormatCitation(p, style, idx + 1));
    const html = items.map(f => `<p style="margin:0 0 6pt 24pt; text-indent:-24pt; font-family:'Times New Roman',serif; font-size:11pt;">${f.html}</p>`).join("\n");
    const plain = items.map(f => f.plain).join("\n");
    await rmCopyRichHtml(html, plain);
    showToast(`📘 Copied ${papers.length} rich-text reference(s) — paste directly into Microsoft Word (Ctrl+V)!`, "success");
  };

  window.rmDownloadWordDoc = function () {
    const scope = document.getElementById("rm-word-scope")?.value || "active";
    const style = document.getElementById("rm-word-style")?.value || "aps";
    const papers = _getScopedPapers(scope);
    if (!papers.length) {
      showToast("No references to export.", "warn");
      return;
    }
    const items = papers.map((p, idx) => rmFormatCitation(p, style, idx + 1));
    const docHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>References (${style.toUpperCase()})</title>
<style>body{font-family:"Times New Roman",serif;font-size:11pt;line-height:1.45;} h2{font-size:13pt;margin-bottom:10pt;} p{margin:0 0 6pt 24pt;text-indent:-24pt;}</style></head>
<body><h2>References (${style.toUpperCase()} Style)</h2>
${items.map(f => `<p>${f.html}</p>`).join("\n")}
</body></html>`;
    _downloadBlob(docHtml, `References_${style}_${papers.length}.doc`, "application/msword;charset=utf-8");
    showToast(`📄 Downloaded Word bibliography (${papers.length} refs)!`, "success");
  };

  window.rmExportWordXml = function (scope = "active") {
    const papers = _getScopedPapers(scope);
    if (!papers.length) {
      showToast("No references to export.", "warn");
      return;
    }
    const xml = rmBuildWordSourcesXml(papers);
    _downloadBlob(xml, "MatSci_Word_Sources.xml", "application/xml;charset=utf-8");
    showToast(`📘 Downloaded MatSci_Word_Sources.xml (${papers.length} refs) — open in Word → References → Manage Sources → Browse!`, "success");
  };

  window.rmDownloadBibtex = function (scope = "active") {
    const papers = _getScopedPapers(scope);
    if (!papers.length) { showToast("No references to export.", "warn"); return; }
    const bib = papers.map(rmFormatBibtexEntry).join("\n\n");
    _downloadBlob(bib, `MatSci_References_${papers.length}.bib`, "application/x-bibtex;charset=utf-8");
    showToast(`📄 Downloaded ${papers.length} BibTeX entries (.bib)!`, "success");
  };

  window.rmDownloadRis = function (scope = "active") {
    const papers = _getScopedPapers(scope);
    if (!papers.length) { showToast("No references to export.", "warn"); return; }
    const ris = papers.map(rmFormatRisEntry).join("\n\n");
    _downloadBlob(ris, `MatSci_References_${papers.length}.ris`, "application/x-research-info-systems;charset=utf-8");
    showToast(`📚 Downloaded ${papers.length} RIS entries (.ris) for Mendeley Cite / EndNote / Zotero!`, "success");
  };

  window.rmDownloadCslJson = function (scope = "active") {
    const papers = _getScopedPapers(scope);
    if (!papers.length) { showToast("No references to export.", "warn"); return; }
    const csl = papers.map(p => ({
      id: `ref_${p.id}`,
      type: "article-journal",
      title: _cleanText(p.title),
      author: rmParseAuthors(p.authors).map(a => ({ family: a.last, given: a.first })),
      "container-title": _cleanText(p.journal),
      issued: { "date-parts": [[parseInt(p.year, 10) || 2026]] },
      volume: p.volume || undefined,
      issue: p.issue || undefined,
      page: p.pages || undefined,
      DOI: p.doi || undefined,
      URL: p.pdf_url || undefined,
      abstract: _cleanText(p.abstract || "") || undefined
    }));
    _downloadBlob(JSON.stringify(csl, null, 2), `MatSci_References_${papers.length}.json`, "application/json;charset=utf-8");
    showToast(`🧾 Downloaded ${papers.length} CSL-JSON entries!`, "success");
  };

  // --------------------------------------------------------------------------
  // Mendeley One-Way Safe Sync Helpers (Website deletions NEVER affect Mendeley!)
  // --------------------------------------------------------------------------
  function _mendeleyIdentityKeys(obj) {
    const keys = [];
    if (!obj) return keys;
    const mid = obj.mendeley_id || obj._mid || "";
    if (mid) keys.push(`mid:${String(mid).trim().toLowerCase()}`);
    const nd = obj.doi ? _normDoi(obj.doi) : "";
    if (nd) keys.push(`doi:${nd}`);
    const tk = _normTitleKey(obj.title);
    if (tk && tk.length >= 14) keys.push(`ttl:${tk}__${obj.year || ""}`);
    return keys;
  }

  function _getMendeleyDismissedSet() {
    const set = new Set();
    if (!_isLoggedInAny()) return set;
    const addArr = (arr) => {
      if (Array.isArray(arr)) arr.forEach(k => { if (k) set.add(String(k)); });
    };
    addArr(STATE.mendeleyDismissed);
    if (STATE.masterData && STATE.auth && STATE.auth.isAdmin && !STATE.adminPreviewUserEmail && Array.isArray(STATE.masterData.mendeley_dismissed)) {
      addArr(STATE.masterData.mendeley_dismissed);
    }
    const disKey = _scopedLsKey(LS_MEND_DISMISSED_PREFIX);
    try { if (disKey) addArr(JSON.parse(localStorage.getItem(disKey) || "[]")); } catch (e) {}
    return set;
  }

  function _saveMendeleyDismissedSet(set) {
    if (!_isLoggedInAny()) return;
    const arr = Array.from(set);
    STATE.mendeleyDismissed = arr;
    if (STATE.masterData && STATE.auth && STATE.auth.isAdmin && !STATE.adminPreviewUserEmail) {
      STATE.masterData.mendeley_dismissed = [...arr];
    }
    const disKey = _scopedLsKey(LS_MEND_DISMISSED_PREFIX);
    try { if (disKey) localStorage.setItem(disKey, JSON.stringify(arr)); } catch (e) {}
  }

  function _markMendeleyDismissed(paper) {
    if (!paper) return;
    const keys = _mendeleyIdentityKeys(paper);
    if (!keys.length) return;
    const set = _getMendeleyDismissedSet();
    keys.forEach(k => set.add(k));
    _saveMendeleyDismissedSet(set);
  }

  function _unmarkMendeleyDismissed(paper) {
    if (!paper) return;
    const keys = _mendeleyIdentityKeys(paper);
    if (!keys.length) return;
    const set = _getMendeleyDismissedSet();
    let changed = false;
    keys.forEach(k => { if (set.delete(k)) changed = true; });
    if (changed) _saveMendeleyDismissedSet(set);
  }

  function _clearMendeleyDismissed() {
    _saveMendeleyDismissedSet(new Set());
  }

  function _reconcileMendeleyRecords(remoteRecords, opts = {}) {
    const sourceLabel = opts.sourceLabel || "Mendeley Cloud Sync";
    const mirrorRemovals = opts.mirrorRemovals !== false;
    const includeDismissed = Boolean(opts.includeDismissed);

    if (includeDismissed) {
      _clearMendeleyDismissed();
    }
    const dismissedSet = includeDismissed ? new Set() : _getMendeleyDismissedSet();
    const { cols: defaultCols, grps: defaultGrps, visMeta: baseVisMeta } = _getDefaultImportMeta();
    // Mendeley-synced references are ALWAYS Private to the signed-in account (never leaked to other users!)
    const visMeta = { ...baseVisMeta, visibility: "Private", allowed_users: [], allowed_groups: [] };
    const now = Date.now();

    let added = 0;
    let updated = 0;
    let restored = 0;
    let removed = 0;
    let dismissedSkipped = 0;

    // Build lookup set of ALL remote identity keys for removal mirroring
    const remoteKeySet = new Set();
    (remoteRecords || []).forEach(rec => {
      _mendeleyIdentityKeys(rec).forEach(k => remoteKeySet.add(k));
    });

    (remoteRecords || []).forEach((rec, i) => {
      const cleanTitle = _cleanText(rec.title || "");
      if (!cleanTitle) return;
      const cleanDoi = rec.doi ? _normDoi(rec.doi) : "";
      const mendeleyId = rec._mid || rec.mendeley_id || "";
      const recKeys = _mendeleyIdentityKeys({ mendeley_id: mendeleyId, doi: cleanDoi, title: cleanTitle, year: rec.year });

      // Clear stale app.js tombstone when explicitly syncing / full re-syncing from Mendeley
      const isDismissed = !includeDismissed && recKeys.some(k => dismissedSet.has(k));
      if (isDismissed) {
        dismissedSkipped++;
        return;
      }

      if (typeof clearDeletedPaperTombstone === "function" && cleanDoi) {
        clearDeletedPaperTombstone(null, cleanDoi);
      }

      // Find matching existing paper belonging strictly to the CURRENT account (active OR in Trash)
      const match = (STATE.papers || []).find(p => {
        if (!p || p._fromUserEmail || p._sharedFromAdmin) return false;
        if (mendeleyId && p.mendeley_id && String(p.mendeley_id) === String(mendeleyId)) return true;
        if (cleanDoi && p.doi && _normDoi(p.doi) === cleanDoi) return true;
        const k1 = _normTitleKey(p.title);
        const k2 = _normTitleKey(cleanTitle);
        return k1.length >= 14 && k1 === k2 && String(p.year || "") === String(rec.year || "");
      });

      const recCols = Array.from(new Set([...(rec.collections || []), ...defaultCols].filter(Boolean)));
      const recGrps = Array.from(new Set([...(rec.groups || []), ...defaultGrps].filter(Boolean)));
      recCols.forEach(c => { if (!STATE.refCollections.includes(c)) STATE.refCollections.push(c); });
      recGrps.forEach(g => { if (!STATE.refGroups.includes(g)) STATE.refGroups.push(g); });

      if (match) {
        _ensurePaperArrays(match);
        // If user deleted it to website Trash earlier, respect that on normal sync unless includeDismissed OR it was previously removed by Mendeley and now re-added in Mendeley!
        if (match.in_trash) {
          if (includeDismissed || match.removed_from_mendeley) {
            match.in_trash = false;
            delete match.trashed_at;
            delete match.removed_from_mendeley;
            restored++;
          } else {
            dismissedSkipped++;
            return;
          }
        }
        // Update metadata from Mendeley while preserving website notes / reading status / visibility / weekly report
        if (mendeleyId) match.mendeley_id = mendeleyId;
        match.source_origin = "mendeley";
        match.mendeley_synced_at = now;
        match.title = cleanTitle;
        if (rec.authors) match.authors = rec.authors;
        if (rec.journal) match.journal = _cleanText(rec.journal);
        if (rec.year) match.year = parseInt(rec.year, 10) || match.year;
        if (rec.volume) match.volume = rec.volume;
        if (rec.issue) match.issue = rec.issue;
        if (rec.pages) match.pages = rec.pages;
        if (cleanDoi) match.doi = cleanDoi;
        if (rec.pdf_url && !match.pdf_url) match.pdf_url = rec.pdf_url;
        if (rec.abstract) match.abstract = _cleanText(rec.abstract);
        if (rec.characterization_tags) match.characterization_tags = rec.characterization_tags;
        if (rec.favorite !== undefined) match.favorite = Boolean(rec.favorite);
        if (rec.is_my_pub !== undefined) match.is_my_pub = Boolean(rec.is_my_pub);
        // Mirror Mendeley Collections & Groups accurately
        match.collections = recCols;
        match.groups = recGrps;
        updated++;
      } else {
        STATE.papers.unshift({
          id: now + i * 7 + Math.floor(Math.random() * 5),
          mendeley_id: mendeleyId || "",
          source_origin: "mendeley",
          mendeley_synced_at: now,
          doi: cleanDoi,
          title: cleanTitle,
          authors: rec.authors || "Unknown",
          journal: _cleanText(rec.journal || ""),
          ref_type: rec.ref_type || "Journal Article",
          year: parseInt(rec.year, 10) || 2026,
          volume: rec.volume || "",
          issue: rec.issue || "",
          pages: rec.pages || "",
          pdf_url: rec.pdf_url || "",
          abstract: _cleanText(rec.abstract || ""),
          citation_count: Number(rec.citation_count) || 0,
          material_system: rec.material_system || "",
          synthesis_method: rec.synthesis_method || "",
          characterization_tags: rec.characterization_tags || "",
          collections: recCols,
          groups: recGrps,
          status: rec.status || "To Read",
          notes: rec.notes || "",
          favorite: Boolean(rec.favorite),
          is_my_pub: Boolean(rec.is_my_pub),
          in_weekly_report: 1,
          added_at: now - i,
          in_trash: false,
          ...visMeta
        });
        added++;
      }
    });

    // Mirror removals made inside the Mendeley app (ONLY affects current account's Mendeley-synced papers!)
    if (mirrorRemovals) {
      (STATE.papers || []).forEach(p => {
        if (!p || p.in_trash || p._fromUserEmail || p._sharedFromAdmin) return;
        const isFromMendeley = p.source_origin === "mendeley" || Boolean(p.mendeley_id);
        if (!isFromMendeley || !_canEditPaper(p)) return;
        const pKeys = _mendeleyIdentityKeys(p);
        const stillInMendeley = pKeys.some(k => remoteKeySet.has(k));
        if (!stillInMendeley) {
          p.in_trash = true;
          p.trashed_at = now;
          p.removed_from_mendeley = true;
          removed++;
        }
      });
    }

    rmPersistPaperChanges(sourceLabel, `+${added} added, ↻${updated} updated, −${removed} removed`);
    return { added, updated, restored, removed, dismissedSkipped };
  }
  window._reconcileMendeleyRecords = _reconcileMendeleyRecords;

  // --------------------------------------------------------------------------
  // Mendeley Account OAuth 2.0 (Authorization Code + Implicit) & Cloud Sync
  // --------------------------------------------------------------------------
  function _getMendeleyRedirectUri() {
    const cleanPath = (window.location.pathname || "/").replace(/\/index\.html$/i, "/");
    return `${window.location.origin}${cleanPath}`;
  }

  function rmUpdateMendeleyStatusBadge() {
    const dot = document.getElementById("rm-mendeley-dot");
    const lbl = document.getElementById("rm-mendeley-btn-lbl");
    const quickBtn = document.getElementById("rm-quick-mendeley-sync-btn");
    const modalSyncBtn = document.getElementById("rm-mend-sync-btn");
    const cloudBadge = document.getElementById("rm-mend-cloud-sync-badge");

    if (!_isMendeleyVaultAllowedForSession()) {
      if (dot) dot.classList.remove("connected");
      if (lbl) lbl.textContent = "Mendeley Connect";
      if (quickBtn) quickBtn.style.display = "none";
      if (cloudBadge) {
        cloudBadge.style.background = "#f8fafc";
        cloudBadge.style.borderColor = "#cbd5e1";
        cloudBadge.style.color = "#475569";
        cloudBadge.innerHTML = "🔒 Sign in to your own account to enable cross-device encrypted Mendeley sync.";
      }
      return;
    }

    const creds = _getUserMendeleyCreds();
    const key = _getCurrentAccountKey();
    const cloudVault = _getCloudVaultForAccount(key);
    const isConnected = _hasLiveMendeleyCreds(creds);
    const hasCloudVault = Boolean(cloudVault && cloudVault.connected && !cloudVault.disconnected && cloudVault.ct);
    const isTwoWay = isConnected && creds.two_way_sync !== false;
    if (dot) dot.classList.toggle("connected", isConnected || Boolean(creds.last_sync));
    if (lbl) lbl.textContent = isTwoWay ? "Mendeley 2-Way" : isConnected ? "Mendeley Connected" : creds.last_sync ? "Mendeley Synced" : "Mendeley Connect";
    if (quickBtn) {
      quickBtn.style.display = isConnected ? "inline-flex" : "none";
      if (!quickBtn.disabled) {
        quickBtn.textContent = isTwoWay ? "⇄ Sync Mendeley" : "🔄 Sync Mendeley";
      }
      quickBtn.title = isTwoWay
        ? "Two-Way Sync with your connected Mendeley account (auto-synced across all computers you sign into!)"
        : "One-Way Sync from your connected Mendeley account (Read-Only)";
    }
    if (modalSyncBtn && !modalSyncBtn.disabled) {
      modalSyncBtn.textContent = creds.two_way_sync !== false ? "⇄ Sync Now (Two-Way)" : "🔄 Sync (One-Way)";
    }
    if (cloudBadge) {
      if (isConnected) {
        cloudBadge.style.background = "#f0fdf4";
        cloudBadge.style.borderColor = "#86efac";
        cloudBadge.style.color = "#166534";
        const autoRefreshNote = (creds.refresh_token && creds.client_id && creds.client_secret)
          ? " · Auto-refresh enabled"
          : " · Add App ID & Secret for auto-refresh";
        cloudBadge.innerHTML = hasCloudVault
          ? `☁️ <strong>Cross-Device Sync Active (AES-256-GCM Encrypted):</strong> Sign into this same account on any other computer to automatically continue ${isTwoWay ? "Two-Way" : "One-Way"} Mendeley sync!${autoRefreshNote}`
          : `☁️ <strong>Cross-Device Sync Ready:</strong> Encrypting & syncing your Mendeley link to your account cloud so other computers stay connected automatically.${autoRefreshNote}`;
      } else {
        cloudBadge.style.background = "#f8fafc";
        cloudBadge.style.borderColor = "#cbd5e1";
        cloudBadge.style.color = "#475569";
        cloudBadge.innerHTML = "☁️ <strong>Cross-Device Sync:</strong> Connect Mendeley once here — your encrypted connection will automatically follow your account on every computer you sign into.";
      }
    }
  }

  window.rmToggleMendeleyTwoWay = function (enabled) {
    if (!requireAdminAuth()) return;
    if (!_isMendeleyVaultAllowedForSession()) {
      showToast("Exit Admin User Preview to modify your own Mendeley sync settings.", "warn");
      return;
    }
    const on = Boolean(enabled);
    _saveUserMendeleyCreds({ two_way_sync: on }, null, { immediate: true, reason: "Mendeley Two-Way Mode Toggle" });
    const cb = document.getElementById("rm-mend-twoway-cb");
    if (cb) cb.checked = on;
    rmUpdateMendeleyStatusBadge();
    showToast(
      on
        ? "⇄ Live Two-Way Sync ON (synced across all devices) — Add, Edit, Star, Collections, Trash & Delete sync automatically to Mendeley!"
        : "🛡️ One-Way Read-Only Mode (synced across all devices) — website edits & deletes will NOT modify Mendeley.",
      "info"
    );
  };

  window.rmCopyMendeleyRedirectUri = async function () {
    const uri = _getMendeleyRedirectUri();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(uri);
        showToast(`📋 Copied Redirection URL: ${uri}`, "success");
        return;
      }
    } catch (e) {}
    prompt("Copy this exact Redirection URL into dev.mendeley.com:", uri);
  };

  window.rmValidateMendeleyInputs = function () {
    const cid = (document.getElementById("rm-mend-client-id")?.value || "").trim();
    const sec = (document.getElementById("rm-mend-client-secret")?.value || "").trim();
    const swapBtn = document.getElementById("rm-mend-swap-btn");
    const st = document.getElementById("rm-mend-sync-status");

    if (cid && !/^\d+$/.test(cid)) {
      if (swapBtn) swapBtn.style.display = "inline-flex";
      if (st) {
        st.innerHTML = `<span style="color:#b45309; font-weight:600;">⚠️ "${_esc(cid)}" contains letters — it looks like your 16-char <strong>App Secret</strong>, NOT your numeric App ID! On <code>dev.mendeley.com/myapps.html</code>, copy the <strong>numeric ID</strong> (digits only, e.g. 17482) into App ID, and put "${_esc(cid)}" in App Secret.</span>`;
      }
      return false;
    }
    if (swapBtn) swapBtn.style.display = "none";
    if (cid && sec && st && st.textContent.includes("contains letters")) {
      st.textContent = "Ready — click Sign In with Mendeley Account to authorize.";
    }
    return true;
  };

  window.rmSwapMendeleyIdSecret = function () {
    if (!requireAdminAuth()) return;
    const cidEl = document.getElementById("rm-mend-client-id");
    const secEl = document.getElementById("rm-mend-client-secret");
    if (!cidEl || !secEl) return;
    const oldCid = cidEl.value.trim();
    const oldSec = secEl.value.trim();
    secEl.value = oldCid;
    cidEl.value = /^\d+$/.test(oldSec) ? oldSec : "";
    _saveUserMendeleyCreds({ client_id: cidEl.value, client_secret: secEl.value });
    rmValidateMendeleyInputs();
    cidEl.focus();
    showToast("Moved Secret into App Secret box. Now enter your numeric App ID from dev.mendeley.com!", "info");
  };

  window.rmOpenMendeleyModal = function (tab = "export_sync") {
    if (!requireAdminAuth()) return;
    if (!_isMendeleyVaultAllowedForSession()) {
      showToast("Mendeley connection is private to each user's own login — exit Admin Preview Mode to manage your Mendeley link.", "info");
      return;
    }
    const m = document.getElementById("rm-mendeley-modal");
    if (!m) return;
    rmSwitchMendeleyTab(tab);
    const creds = _getUserMendeleyCreds();
    const acctPill = document.getElementById("rm-mend-account-pill");
    if (acctPill) {
      acctPill.innerHTML = `👤 Account: <strong>${_esc(_getCurrentAccountLabel())}</strong> · encrypted &amp; auto-synced across all computers you sign into`;
    }
    const uriEl = document.getElementById("rm-mend-redirect-uri");
    if (uriEl) uriEl.textContent = _getMendeleyRedirectUri();
    const cidEl = document.getElementById("rm-mend-client-id");
    if (cidEl) cidEl.value = creds.client_id || "";
    const secEl = document.getElementById("rm-mend-client-secret");
    if (secEl) secEl.value = creds.client_secret || "";
    const tokEl = document.getElementById("rm-mend-token");
    if (tokEl) tokEl.value = creds.access_token || "";
    const twCb = document.getElementById("rm-mend-twoway-cb");
    if (twCb) twCb.checked = creds.two_way_sync !== false;
    const syncBtn = document.getElementById("rm-mend-sync-btn");
    if (syncBtn && !syncBtn.disabled) {
      syncBtn.textContent = creds.two_way_sync !== false ? "⇄ Sync Now (Two-Way)" : "🔄 Sync (One-Way)";
    }
    const st = document.getElementById("rm-mend-sync-status");
    if (st) {
      const hasLive = _hasLiveMendeleyCreds(creds);
      const modeLabel = creds.two_way_sync !== false ? "Two-Way Sync is ON" : "One-Way Read-Only";
      st.textContent = creds.last_sync
        ? `Last synced: ${new Date(creds.last_sync).toLocaleString()} (${modeLabel}) — website Add/Edit/Delete syncs automatically on every computer; click Sync Now anytime to pull Mendeley app changes.`
        : hasLive
          ? `✅ Mendeley connected for your account (${modeLabel}) — click 'Sync Now' to synchronize.`
          : "Enter your numeric Mendeley App ID & App Secret from dev.mendeley.com, then click Sign In with Mendeley Account.";
    }
    rmUpdateMendeleyStatusBadge();
    rmValidateMendeleyInputs();
    m.classList.add("open");
    // Ensure latest cloud vault state is hydrated when opening modal
    rmHydrateMendeleyFromCloudVault({ allowAutoSync: false, silentToast: true });
  };

  window.rmSwitchMendeleyTab = function (tab) {
    RM_STATE.mendeleyTab = tab || "export_sync";
    document.querySelectorAll("[data-rm-mend-tab]").forEach(b => b.classList.toggle("active", b.dataset.rmMendTab === RM_STATE.mendeleyTab));
    ["export_sync", "oauth"].forEach(t => {
      const p = document.getElementById(`rm-mend-pane-${t}`);
      if (p) p.style.display = t === RM_STATE.mendeleyTab ? "block" : "none";
    });
  };

  window.rmStartMendeleyOAuthLogin = function () {
    if (!requireAdminAuth()) return;
    const cid = (document.getElementById("rm-mend-client-id")?.value || "").trim();
    const sec = (document.getElementById("rm-mend-client-secret")?.value || "").trim();
    if (!cid) {
      showToast("Enter your numeric Mendeley App ID from dev.mendeley.com first.", "warn");
      return;
    }
    if (!/^\d+$/.test(cid)) {
      rmValidateMendeleyInputs();
      showToast("Mendeley App ID must be numeric digits (e.g. 17482). Click 'Move Secret to Secret Box' if you pasted your Secret.", "error");
      return;
    }
    const acctKey = _getCurrentAccountKey();
    const redirectUri = _getMendeleyRedirectUri();
    _saveUserMendeleyCreds({ client_id: cid, client_secret: sec, redirect_uri: redirectUri }, acctKey, { skipCloud: true });
    try {
      sessionStorage.setItem(SS_MEND_PENDING, "1");
      sessionStorage.setItem(SS_MEND_PENDING_ACCT, acctKey);
    } catch (e) {}

    const responseType = sec ? "code" : "token";
    const url = `https://api.mendeley.com/oauth/authorize?client_id=${encodeURIComponent(cid)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=${responseType}&scope=all&state=mendeley_rm`;
    window.location.href = url;
  };

  window.rmDisconnectMendeley = function () {
    if (!requireAdminAuth()) return;
    if (!_isMendeleyVaultAllowedForSession()) return;
    _clearUserMendeleyCreds(null, { skipCloud: false });
    _lastAutoSyncedVaultKey = "";
    try {
      sessionStorage.removeItem(SS_MEND_PENDING);
      sessionStorage.removeItem(SS_MEND_PENDING_ACCT);
    } catch (e) {}
    ["rm-mend-client-id", "rm-mend-client-secret", "rm-mend-token"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    const st = document.getElementById("rm-mend-sync-status");
    if (st) st.textContent = "Disconnected Mendeley from this account (synced across all devices).";
    rmUpdateMendeleyStatusBadge();
    showToast("🔌 Disconnected Mendeley from your account across all devices.", "info");
  };

  let _mendeleyRefreshInFlight = null;

  async function _mendeleyTokenRequest(formParams, cid, sec, accountKeyOverride = null) {
    const body = new URLSearchParams(formParams);
    const res = await fetch("https://api.mendeley.com/oauth/token", {
      method: "POST",
      headers: {
        Authorization: "Basic " + btoa(`${cid}:${sec}`),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json"
      },
      body: body.toString()
    });
    const text = await res.text();
    let data = {};
    try { data = JSON.parse(text); } catch (e) {}
    if (!res.ok || !data.access_token) {
      const detail = data.error_description || data.message || data.error || `HTTP ${res.status}`;
      throw new Error(`Mendeley OAuth token error: ${detail}`);
    }
    const patch = {
      client_id: cid,
      client_secret: sec,
      access_token: data.access_token,
      token_obtained_at: Date.now()
    };
    if (data.refresh_token) patch.refresh_token = data.refresh_token;
    if (formParams.redirect_uri) patch.redirect_uri = formParams.redirect_uri;
    _saveUserMendeleyCreds(patch, accountKeyOverride, { immediate: true, reason: "Mendeley OAuth Token Sync" });
    return data.access_token;
  }

  async function _tryRefreshMendeleyAccessToken() {
    if (_mendeleyRefreshInFlight) return _mendeleyRefreshInFlight;
    const creds = _getUserMendeleyCreds();
    const refTok = creds.refresh_token || "";
    const cid = (document.getElementById("rm-mend-client-id")?.value || creds.client_id || "").trim();
    const sec = (document.getElementById("rm-mend-client-secret")?.value || creds.client_secret || "").trim();
    if (!refTok || !cid || !sec) return null;
    const redirectUri = creds.redirect_uri || _getMendeleyRedirectUri();
    const run = (async () => {
      try {
        const newTok = await _mendeleyTokenRequest({
          grant_type: "refresh_token",
          refresh_token: refTok,
          redirect_uri: redirectUri
        }, cid, sec);
        const tokEl = document.getElementById("rm-mend-token");
        if (tokEl) tokEl.value = newTok;
        return newTok;
      } catch (e) {
        return null;
      }
    })();
    _mendeleyRefreshInFlight = run;
    try {
      return await run;
    } finally {
      _mendeleyRefreshInFlight = null;
    }
  }

  // --------------------------------------------------------------------------
  // Live Two-Way Mendeley Sync Engine (Website <-> api.mendeley.com)
  // --------------------------------------------------------------------------
  const _mendeleyPendingCreate = new Map();

  function _isMendeleyTwoWayActive() {
    if (!_isMendeleyVaultAllowedForSession()) return false;
    const creds = _getUserMendeleyCreds();
    if (creds.two_way_sync === false) return false;
    return _hasLiveMendeleyCreds(creds);
  }
  window._isMendeleyTwoWayActive = _isMendeleyTwoWayActive;

  function _isOwnEditablePaper(p) {
    return Boolean(p && !p._fromUserEmail && !p._sharedFromAdmin && _canEditPaper(p));
  }

  function _findLivePaperById(paperId) {
    return (STATE.papers || []).find(x => Number(x.id) === Number(paperId)) || null;
  }

  function _stampPaperMendeleyId(paperObj, mendeleyId) {
    if (!mendeleyId) return;
    const now = Date.now();
    const applyStamp = (obj) => {
      if (!obj) return;
      obj.mendeley_id = mendeleyId;
      obj.source_origin = "mendeley";
      obj.mendeley_synced_at = now;
    };
    applyStamp(paperObj);
    if (paperObj && paperObj.id != null) {
      const pid = Number(paperObj.id);
      applyStamp((STATE.papers || []).find(x => Number(x.id) === pid));
      if (STATE.masterData && Array.isArray(STATE.masterData.papers)) {
        applyStamp(STATE.masterData.papers.find(x => Number(x.id) === pid));
      }
    }
    if (typeof saveStaticDb === "function") {
      try { saveStaticDb(); } catch (e) {}
    }
  }

  async function _mendeleyApiWrite(method, pathOrUrl, bodyObj = null, contentType = "application/vnd.mendeley-document.1+json", acceptType = "") {
    if (!_isMendeleyTwoWayActive()) return { ok: false, skipped: true, status: 0, data: null, error: "two_way_disabled" };
    const creds = _getUserMendeleyCreds();
    let tok = (creds.access_token || "").trim();
    const tokenAgeMs = creds.token_obtained_at ? (Date.now() - creds.token_obtained_at) : 0;
    const canRefresh = Boolean(creds.refresh_token && creds.client_id && creds.client_secret);
    if ((!tok || tokenAgeMs > 50 * 60 * 1000) && canRefresh) {
      const fresh = await _tryRefreshMendeleyAccessToken();
      if (fresh) tok = fresh;
    }
    if (!tok) return { ok: false, skipped: true, status: 0, data: null, error: "no_token" };

    const url = /^https?:\/\//i.test(pathOrUrl)
      ? pathOrUrl
      : `https://api.mendeley.com${pathOrUrl.startsWith("/") ? pathOrUrl : "/" + pathOrUrl}`;

    const execOnce = async (accessToken) => {
      const headers = { Authorization: `Bearer ${accessToken}` };
      if (acceptType) headers.Accept = acceptType;
      const init = { method, headers };
      if (bodyObj !== null && bodyObj !== undefined) {
        if (contentType) headers["Content-Type"] = contentType;
        init.body = typeof bodyObj === "string" ? bodyObj : JSON.stringify(bodyObj);
      }
      return fetch(url, init);
    };

    try {
      let res = await execOnce(tok);
      if (res.status === 401) {
        const refreshed = await _tryRefreshMendeleyAccessToken();
        if (refreshed) {
          tok = refreshed;
          res = await execOnce(tok);
        }
      }
      let data = null;
      let errText = "";
      if (res.status !== 204) {
        const txt = await res.text().catch(() => "");
        if (txt) {
          try { data = JSON.parse(txt); } catch (e) { errText = txt; }
        }
      }
      if (!res.ok) {
        const msg = (data && (data.message || data.error_description || data.error)) || errText || `HTTP ${res.status}`;
        return { ok: false, status: res.status, data, error: msg };
      }
      return { ok: true, status: res.status, data, error: "" };
    } catch (err) {
      return { ok: false, status: 0, data: null, error: err?.message || "Network error" };
    }
  }

  function _buildMendeleyDocPayload(paper) {
    const typeMap = {
      "Journal Article": "journal",
      "Book": "book",
      "Conference Proceedings": "conference_proceedings",
      "Thesis": "thesis",
      "Software / Manual": "computer_program",
      "Preprint": "working_paper"
    };
    const mType = typeMap[paper.ref_type] || "journal";
    const payload = {
      type: mType,
      title: _cleanText(paper.title || "") || "Untitled Reference",
      starred: Boolean(paper.favorite),
      authored: Boolean(_isMyPublication(paper)),
      read: Boolean(paper.status === "Read" || paper.status === "Cited")
    };

    const parsedAuthors = rmParseAuthors(paper.authors || "")
      .filter(a => a && a.last && a.last.toLowerCase() !== "unknown")
      .map(a => {
        const entry = { last_name: a.last };
        if (a.first) entry.first_name = a.first;
        return entry;
      });
    if (parsedAuthors.length > 0) payload.authors = parsedAuthors;

    const src = _cleanText(paper.journal || "");
    if (src) payload.source = src;

    const yr = parseInt(paper.year, 10);
    if (!Number.isNaN(yr) && yr >= 1800 && yr <= 2100) payload.year = yr;

    const vol = String(paper.volume || "").trim();
    if (vol) payload.volume = vol;

    const iss = String(paper.issue || "").trim();
    if (iss) payload.issue = iss;

    const pgs = String(paper.pages || "").trim();
    if (pgs) payload.pages = pgs;

    const abs = _cleanText(paper.abstract || "");
    if (abs) payload.abstract = abs;

    const cleanDoi = paper.doi ? _normDoi(paper.doi) : "";
    if (cleanDoi) payload.identifiers = { doi: cleanDoi };

    const pdfUrl = String(paper.pdf_url || "").trim();
    if (pdfUrl && /^https?:\/\//i.test(pdfUrl)) payload.websites = [pdfUrl];

    const tags = String(paper.characterization_tags || "")
      .split(",")
      .map(t => t.trim())
      .filter(Boolean);
    if (tags.length > 0) payload.tags = tags;

    return payload;
  }

  async function _refreshMendeleyFolderMapFromApi() {
    const res = await _mendeleyApiWrite("GET", "/folders?limit=500", null, "", "application/vnd.mendeley-folder.1+json");
    if (!res.ok || !Array.isArray(res.data)) return _getUserMendeleyCreds().folder_id_map || {};
    const merged = { ...(_getUserMendeleyCreds().folder_id_map || {}) };
    res.data.forEach(f => {
      if (f && f.id && f.name) merged[f.name] = f.id;
    });
    _saveUserMendeleyCreds({ folder_id_map: merged });
    return merged;
  }

  async function _ensureMendeleyFolderId(folderName, createIfMissing = true) {
    const clean = String(folderName || "").trim();
    if (!clean || !_isMendeleyTwoWayActive()) return "";
    let map = _getUserMendeleyCreds().folder_id_map || {};
    if (map[clean]) return map[clean];

    map = await _refreshMendeleyFolderMapFromApi();
    if (map[clean]) return map[clean];
    if (!createIfMissing) return "";

    const res = await _mendeleyApiWrite(
      "POST",
      "/folders",
      { name: clean },
      "application/vnd.mendeley-folder.1+json",
      "application/vnd.mendeley-folder.1+json"
    );
    if (res.ok && res.data && res.data.id) {
      const nextMap = { ...(_getUserMendeleyCreds().folder_id_map || {}), [clean]: res.data.id };
      _saveUserMendeleyCreds({ folder_id_map: nextMap });
      return res.data.id;
    }
    return "";
  }

  async function rmPushFolderCreateToMendeley(name) {
    if (!_isMendeleyTwoWayActive()) return { ok: false, skipped: true };
    const fid = await _ensureMendeleyFolderId(name, true);
    return { ok: Boolean(fid), id: fid };
  }
  window.rmPushFolderCreateToMendeley = rmPushFolderCreateToMendeley;

  async function rmPushFolderRenameToMendeley(oldName, newName) {
    if (!_isMendeleyTwoWayActive()) return { ok: false, skipped: true };
    const fid = await _ensureMendeleyFolderId(oldName, false);
    if (!fid) {
      return rmPushFolderCreateToMendeley(newName);
    }
    const res = await _mendeleyApiWrite(
      "PATCH",
      `/folders/${encodeURIComponent(fid)}`,
      { name: String(newName || "").trim() },
      "application/vnd.mendeley-folder.1+json",
      "application/vnd.mendeley-folder.1+json"
    );
    if (res.ok) {
      const map = { ...(_getUserMendeleyCreds().folder_id_map || {}) };
      delete map[oldName];
      map[String(newName || "").trim()] = fid;
      _saveUserMendeleyCreds({ folder_id_map: map });
    }
    return res;
  }
  window.rmPushFolderRenameToMendeley = rmPushFolderRenameToMendeley;

  async function rmPushFolderDeleteToMendeley(name) {
    if (!_isMendeleyTwoWayActive()) return { ok: false, skipped: true };
    const fid = await _ensureMendeleyFolderId(name, false);
    if (!fid) return { ok: true, skipped: true };
    const res = await _mendeleyApiWrite("DELETE", `/folders/${encodeURIComponent(fid)}`, null, "", "");
    if (res.ok || res.status === 404) {
      const map = { ...(_getUserMendeleyCreds().folder_id_map || {}) };
      delete map[name];
      _saveUserMendeleyCreds({ folder_id_map: map });
    }
    return res;
  }
  window.rmPushFolderDeleteToMendeley = rmPushFolderDeleteToMendeley;

  async function rmPushFolderDocLinkToMendeley(paper, folderName, shouldAdd) {
    if (!paper || !_isMendeleyTwoWayActive() || !_isOwnEditablePaper(paper)) return { ok: false, skipped: true };
    const pid = Number(paper.id);
    if (_mendeleyPendingCreate.has(pid)) {
      await _mendeleyPendingCreate.get(pid);
    }
    let live = _findLivePaperById(pid) || paper;
    let mid = live.mendeley_id || paper.mendeley_id || "";
    if (!mid) {
      if (!shouldAdd) return { ok: true, skipped: true };
      const cr = await rmPushCreateToMendeley(live, { silent: true });
      mid = (cr && cr.id) || (_findLivePaperById(pid)?.mendeley_id) || "";
      if (!mid) return { ok: false, error: "Could not create paper on Mendeley first" };
    }
    const fid = await _ensureMendeleyFolderId(folderName, Boolean(shouldAdd));
    if (!fid) return { ok: false, error: "Mendeley folder not found" };
    if (shouldAdd) {
      return _mendeleyApiWrite(
        "POST",
        `/folders/${encodeURIComponent(fid)}/documents`,
        { id: mid },
        "application/vnd.mendeley-document.1+json",
        ""
      );
    }
    return _mendeleyApiWrite(
      "DELETE",
      `/folders/${encodeURIComponent(fid)}/documents/${encodeURIComponent(mid)}`,
      null,
      "",
      ""
    );
  }
  window.rmPushFolderDocLinkToMendeley = rmPushFolderDocLinkToMendeley;

  async function rmPushCreateToMendeley(paper, opts = {}) {
    if (!paper || !_isMendeleyTwoWayActive() || !_isOwnEditablePaper(paper)) return { ok: false, skipped: true };
    const pid = Number(paper.id);
    if (_mendeleyPendingCreate.has(pid)) {
      return _mendeleyPendingCreate.get(pid);
    }
    const live = _findLivePaperById(pid) || paper;
    if (live.mendeley_id) {
      return rmPushUpdateToMendeley(live, opts);
    }

    const run = (async () => {
      const payload = _buildMendeleyDocPayload(live);
      const res = await _mendeleyApiWrite(
        "POST",
        "/documents",
        payload,
        "application/vnd.mendeley-document.1+json",
        "application/vnd.mendeley-document.1+json"
      );
      if (res.ok && res.data && res.data.id) {
        const newMid = res.data.id;
        _stampPaperMendeleyId(live, newMid);
        if (paper !== live) _stampPaperMendeleyId(paper, newMid);
        // Also link any assigned Collections on Mendeley!
        const cols = Array.isArray(live.collections) ? live.collections : [];
        for (const cname of cols) {
          if (!cname) continue;
          const fid = await _ensureMendeleyFolderId(cname, true);
          if (fid) {
            await _mendeleyApiWrite(
              "POST",
              `/folders/${encodeURIComponent(fid)}/documents`,
              { id: newMid },
              "application/vnd.mendeley-document.1+json",
              ""
            );
          }
        }
        if (!opts.silent) showToast("☁️ Synced new reference to Mendeley!", "success");
        return { ok: true, id: newMid };
      }
      if (!res.skipped && !opts.silent) {
        showToast(`⚠️ Saved on website, but Mendeley sync failed (${res.error}). Click ⇄ Sync Mendeley to retry.`, "warn");
      }
      return res;
    })();

    _mendeleyPendingCreate.set(pid, run);
    try {
      return await run;
    } finally {
      _mendeleyPendingCreate.delete(pid);
    }
  }
  window.rmPushCreateToMendeley = rmPushCreateToMendeley;

  async function rmPushUpdateToMendeley(paper, opts = {}) {
    if (!paper || !_isMendeleyTwoWayActive() || !_isOwnEditablePaper(paper)) return { ok: false, skipped: true };
    const pid = Number(paper.id);
    if (_mendeleyPendingCreate.has(pid)) {
      await _mendeleyPendingCreate.get(pid);
    }
    const live = _findLivePaperById(pid) || paper;
    const mid = live.mendeley_id || paper.mendeley_id || "";
    if (!mid) {
      return rmPushCreateToMendeley(live, opts);
    }

    const payload = _buildMendeleyDocPayload(live);
    const res = await _mendeleyApiWrite(
      "PATCH",
      `/documents/${encodeURIComponent(mid)}`,
      payload,
      "application/vnd.mendeley-document.1+json",
      "application/vnd.mendeley-document.1+json"
    );
    if (res.status === 404) {
      live.mendeley_id = "";
      paper.mendeley_id = "";
      return rmPushCreateToMendeley(live, opts);
    }
    if (res.ok) {
      _stampPaperMendeleyId(live, mid);
      // Sync Collection additions/removals if prevCollections was provided (e.g. from Edit Modal)
      if (Array.isArray(opts.prevCollections)) {
        const prevSet = new Set(opts.prevCollections.filter(Boolean));
        const nextSet = new Set((live.collections || []).filter(Boolean));
        for (const c of nextSet) {
          if (!prevSet.has(c)) await rmPushFolderDocLinkToMendeley(live, c, true);
        }
        for (const c of prevSet) {
          if (!nextSet.has(c)) await rmPushFolderDocLinkToMendeley(live, c, false);
        }
      }
      if (!opts.silent) showToast("☁️ Synced changes to Mendeley!", "success");
      return { ok: true, id: mid };
    }
    if (!res.skipped && !opts.silent) {
      showToast(`⚠️ Updated on website, but Mendeley sync failed (${res.error}).`, "warn");
    }
    return res;
  }
  window.rmPushUpdateToMendeley = rmPushUpdateToMendeley;

  async function rmPushTrashToMendeley(paper, opts = {}) {
    if (!paper || !_isMendeleyTwoWayActive() || !_isOwnEditablePaper(paper)) return { ok: false, skipped: true };
    const pid = Number(paper.id);
    if (_mendeleyPendingCreate.has(pid)) {
      await _mendeleyPendingCreate.get(pid);
    }
    const live = _findLivePaperById(pid) || paper;
    const mid = live.mendeley_id || paper.mendeley_id || "";
    if (!mid) return { ok: true, skipped: true };

    const res = await _mendeleyApiWrite("POST", `/documents/${encodeURIComponent(mid)}/trash`, null, "", "");
    if (res.ok || res.status === 404) {
      return { ok: true, id: mid };
    }
    if (!res.skipped && !opts.silent) {
      showToast(`⚠️ Moved to website Trash, but Mendeley Trash sync failed (${res.error}).`, "warn");
    }
    return res;
  }
  window.rmPushTrashToMendeley = rmPushTrashToMendeley;

  async function rmPushRestoreToMendeley(paper, opts = {}) {
    if (!paper || !_isMendeleyTwoWayActive() || !_isOwnEditablePaper(paper)) return { ok: false, skipped: true };
    const pid = Number(paper.id);
    const live = _findLivePaperById(pid) || paper;
    const mid = live.mendeley_id || paper.mendeley_id || "";
    if (!mid) {
      return rmPushCreateToMendeley(live, opts);
    }
    const res = await _mendeleyApiWrite("POST", `/trash/${encodeURIComponent(mid)}/restore`, null, "", "");
    if (res.status === 404) {
      live.mendeley_id = "";
      paper.mendeley_id = "";
      return rmPushCreateToMendeley(live, opts);
    }
    if (res.ok) return { ok: true, id: mid };
    if (!res.skipped && !opts.silent) {
      showToast(`⚠️ Restored on website, but Mendeley restore failed (${res.error}).`, "warn");
    }
    return res;
  }
  window.rmPushRestoreToMendeley = rmPushRestoreToMendeley;

  async function rmPushPermanentDeleteToMendeley(paper, opts = {}) {
    if (!paper || !_isMendeleyTwoWayActive() || !_isOwnEditablePaper(paper)) return { ok: false, skipped: true };
    const pid = Number(paper.id);
    if (_mendeleyPendingCreate.has(pid)) {
      await _mendeleyPendingCreate.get(pid);
    }
    const mid = paper.mendeley_id || "";
    if (!mid) return { ok: true, skipped: true };

    let res = await _mendeleyApiWrite("DELETE", `/trash/${encodeURIComponent(mid)}`, null, "", "");
    if (res.status === 404) {
      // Fallback if the document was still in active library instead of Mendeley Trash
      res = await _mendeleyApiWrite("DELETE", `/documents/${encodeURIComponent(mid)}`, null, "", "");
    }
    if (res.ok || res.status === 404) return { ok: true, id: mid };
    if (!res.skipped && !opts.silent) {
      showToast(`⚠️ Deleted on website, but Mendeley delete failed (${res.error}).`, "warn");
    }
    return res;
  }
  window.rmPushPermanentDeleteToMendeley = rmPushPermanentDeleteToMendeley;

  async function _mendeleyFetchAllPages(startUrl, token, acceptHeader, maxPages = 15) {
    const all = [];
    let nextUrl = startUrl;
    let page = 0;
    let totalHeaderCount = null;
    while (nextUrl && page < maxPages) {
      page++;
      const headers = { Authorization: `Bearer ${token}` };
      if (acceptHeader) headers.Accept = acceptHeader;
      const res = await fetch(nextUrl, { headers });
      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        let msg = `HTTP ${res.status}`;
        try {
          const j = JSON.parse(errBody);
          if (j.message) msg += ` (${j.message})`;
        } catch (e) {}
        const err = new Error(msg);
        err.status = res.status;
        throw err;
      }
      if (page === 1) {
        const mc = res.headers.get("Mendeley-Count") || res.headers.get("mendeley-count");
        if (mc != null) totalHeaderCount = Number(mc);
      }
      const chunk = await res.json();
      if (Array.isArray(chunk)) all.push(...chunk);
      else if (chunk && Array.isArray(chunk.documents)) all.push(...chunk.documents);
      else if (chunk && Array.isArray(chunk.items)) all.push(...chunk.items);
      const linkHdr = res.headers.get("Link") || res.headers.get("link") || "";
      const nextMatch = linkHdr.match(/<([^>]+)>\s*;\s*rel="next"/i);
      nextUrl = nextMatch ? nextMatch[1] : null;
    }
    all._mendeleyCountHeader = totalHeaderCount;
    return all;
  }

  window.rmSyncFromMendeleyApi = async function (opts = {}) {
    const quiet = Boolean(opts && opts.quiet);
    if (quiet) {
      if (!_isMendeleyVaultAllowedForSession()) return;
    } else {
      if (!requireAdminAuth()) return;
      if (!_isMendeleyVaultAllowedForSession()) {
        showToast("Exit Admin Preview Mode to sync your own Mendeley account.", "info");
        return;
      }
    }
    const includeDismissed = Boolean(opts && opts.includeDismissed);
    const creds = _getUserMendeleyCreds();
    let tok = (document.getElementById("rm-mend-token")?.value || creds.access_token || "").trim();
    const savedSec = (document.getElementById("rm-mend-client-secret")?.value || creds.client_secret || "").trim();
    const st = document.getElementById("rm-mend-sync-status");
    const btn = document.getElementById("rm-mend-sync-btn");
    const quickBtn = document.getElementById("rm-quick-mendeley-sync-btn");

    // Proactively refresh if access_token is missing or older than 50 minutes and refresh_token exists!
    const tokenAgeMs = creds.token_obtained_at ? (Date.now() - creds.token_obtained_at) : 0;
    if ((!tok || tokenAgeMs > 50 * 60 * 1000) && creds.refresh_token && creds.client_id && creds.client_secret) {
      const refreshedInit = await _tryRefreshMendeleyAccessToken();
      if (refreshedInit) tok = refreshedInit;
    }

    if (!tok) {
      if (!quiet) {
        rmOpenMendeleyModal("oauth");
        showToast("Click 'Sign In with Mendeley Account' first to get an Access Token.", "warn");
      }
      return;
    }
    if ((savedSec && tok === savedSec) || (tok.length <= 24 && !tok.includes("."))) {
      if (!quiet) {
        if (st) {
          st.innerHTML = `<span style="color:#b91c1c; font-weight:600;">⚠️ That looks like an <strong>App Secret</strong> (${tok.length} chars), NOT an OAuth Access Token! Enter your numeric App ID + App Secret above and click <strong>🔐 Sign In with Mendeley Account</strong> so Mendeley issues a real Access Token automatically.</span>`;
        }
        showToast("Do not paste App Secret into Access Token — click 'Sign In with Mendeley Account' first!", "error");
      }
      return;
    }

    // Persist any manual token or App ID/Secret entered in modal locally first (bundled atomically into cloud vault at end of sync!)
    const inputCid = (document.getElementById("rm-mend-client-id")?.value || "").trim();
    const inputSec = (document.getElementById("rm-mend-client-secret")?.value || "").trim();
    const savePatch = { access_token: tok };
    if (inputCid && /^\d+$/.test(inputCid)) savePatch.client_id = inputCid;
    if (inputSec) savePatch.client_secret = inputSec;
    if (!quiet || tok !== creds.access_token) {
      _saveUserMendeleyCreds(savePatch, null, { skipCloud: true });
    }
    const isTwoWayMode = _isMendeleyTwoWayActive();
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Syncing Mendeley..."; }
    if (quickBtn) { quickBtn.disabled = true; quickBtn.textContent = "⏳ Syncing..."; }
    if (st) st.textContent = isTwoWayMode ? "Connecting to api.mendeley.com (Two-Way Sync)..." : "Connecting to api.mendeley.com (One-Way Read-Only)...";

    const runPull = async (accessToken) => {
      const diag = { personalCount: 0, folderCount: 0, folderDocLinks: 0, groupCount: 0, groupDocCount: 0, mendeleyCountHeader: null };

      // 1. Fetch personal folders (Collections) & map document IDs -> folder names
      const docToCollections = {};
      const folderDocIdsSeen = new Set();
      let folders = [];
      try {
        if (st) st.textContent = "1/4 Fetching Mendeley Collections (/folders)...";
        folders = await _mendeleyFetchAllPages("https://api.mendeley.com/folders?limit=500", accessToken, "application/vnd.mendeley-folder.1+json", 5);
      } catch (e) {
        if (e.status === 401) throw e;
      }
      if (folders.length === 0) {
        try {
          folders = await _mendeleyFetchAllPages("https://api.mendeley.com/user_folders?limit=500", accessToken, "application/json", 5);
        } catch (e) {}
      }
      diag.folderCount = folders.length;
      const folderNameById = {};
      const folderIdByName = {};
      for (const f of folders) {
        if (!f || !f.id || !f.name) continue;
        folderNameById[f.id] = f.name;
        folderIdByName[f.name] = f.id;
        if (!STATE.refCollections.includes(f.name)) STATE.refCollections.push(f.name);
        try {
          const fDocs = await _mendeleyFetchAllPages(`https://api.mendeley.com/folders/${encodeURIComponent(f.id)}/documents?limit=500`, accessToken, "application/vnd.mendeley-document.1+json", 5);
          fDocs.forEach(item => {
            const did = typeof item === "string" ? item : item.id;
            if (!did) return;
            folderDocIdsSeen.add(did);
            diag.folderDocLinks++;
            if (!docToCollections[did]) docToCollections[did] = [];
            if (!docToCollections[did].includes(f.name)) docToCollections[did].push(f.name);
          });
        } catch (e) {}
      }

      // 2. Fetch Mendeley Groups — BOTH /groups/v2 (Mendeley Reference Manager) AND legacy /groups!
      const groupById = new Map();
      const tryGroups = async (url, acceptHdr) => {
        try {
          const list = await _mendeleyFetchAllPages(url, accessToken, acceptHdr, 5);
          list.forEach(g => {
            if (g && g.id && g.name && !groupById.has(g.id)) {
              groupById.set(g.id, g);
            }
          });
        } catch (e) {
          if (e.status === 401) throw e;
        }
      };
      if (st) st.textContent = "2/4 Fetching Mendeley Groups (/groups/v2 & /groups)...";
      await tryGroups("https://api.mendeley.com/groups/v2?limit=200", "application/vnd.mendeley-group.2+json");
      if (groupById.size === 0) await tryGroups("https://api.mendeley.com/groups/v2?limit=200", "application/json");
      await tryGroups("https://api.mendeley.com/groups?limit=200", "application/vnd.mendeley-group.1+json");
      const groups = Array.from(groupById.values());
      diag.groupCount = groups.length;
      groups.forEach(g => {
        if (!STATE.refGroups.includes(g.name)) STATE.refGroups.push(g.name);
      });

      // 3. Fetch Personal Library Documents (try view=all first, fallback without view=all if 0)
      if (st) st.textContent = "3/4 Downloading personal library documents (/documents)...";
      let personalDocs = await _mendeleyFetchAllPages("https://api.mendeley.com/documents?view=all&limit=500", accessToken, "application/vnd.mendeley-document.1+json", 20);
      diag.mendeleyCountHeader = personalDocs._mendeleyCountHeader;
      if (personalDocs.length === 0) {
        try {
          const fallbackDocs = await _mendeleyFetchAllPages("https://api.mendeley.com/documents?limit=500", accessToken, "application/vnd.mendeley-document.1+json", 20);
          if (fallbackDocs.length > 0) personalDocs = fallbackDocs;
        } catch (e) {}
      }
      // If folder links referenced any doc IDs missing from personalDocs, fetch them individually
      const personalIdSet = new Set(personalDocs.map(d => d && d.id).filter(Boolean));
      const missingFolderDocIds = Array.from(folderDocIdsSeen).filter(did => !personalIdSet.has(did)).slice(0, 150);
      for (const did of missingFolderDocIds) {
        try {
          const rOne = await fetch(`https://api.mendeley.com/documents/${encodeURIComponent(did)}?view=all`, {
            headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/vnd.mendeley-document.1+json" }
          });
          if (rOne.ok) {
            const oneDoc = await rOne.json();
            if (oneDoc && oneDoc.title) personalDocs.push(oneDoc);
          }
        } catch (e) {}
      }
      diag.personalCount = personalDocs.length;

      // 4. Map Personal + Group Documents
      const docMap = new Map();
      const mapMendeleyDoc = (d, extraGroup = "") => {
        const colsFromUuids = (Array.isArray(d.folder_uuids) ? d.folder_uuids : []).map(fid => folderNameById[fid]).filter(Boolean);
        const cols = Array.from(new Set([...(docToCollections[d.id] || []), ...colsFromUuids]));
        const grps = extraGroup ? [extraGroup] : [];
        if (d.group_id && groupById.has(d.group_id)) {
          const gn = groupById.get(d.group_id).name;
          if (gn && !grps.includes(gn)) grps.push(gn);
        }
        return {
          _mid: d.id,
          mendeley_id: d.id,
          title: d.title || "",
          authors: (d.authors || []).map(a => `${a.first_name || ""} ${a.last_name || ""}`.trim()).filter(Boolean).join(", "),
          journal: d.source || "",
          ref_type: d.type === "book" ? "Book" : d.type === "conference_proceedings" ? "Conference Proceedings" : d.type === "thesis" ? "Thesis" : d.type === "computer_program" ? "Software / Manual" : "Journal Article",
          year: parseInt(d.year, 10) || 2026,
          volume: d.volume || "",
          issue: d.issue || "",
          pages: d.pages || "",
          doi: d.identifiers?.doi || "",
          pdf_url: (d.websites && d.websites[0]) || "",
          abstract: d.abstract || "",
          characterization_tags: (d.tags || []).join(", "),
          favorite: Boolean(d.starred),
          is_my_pub: Boolean(d.authored),
          collections: cols,
          groups: grps
        };
      };

      personalDocs.forEach(d => {
        if (!d || !d.title) return;
        const key = (d.identifiers?.doi ? _normDoi(d.identifiers.doi) : "") || _normTitleKey(d.title) || d.id;
        docMap.set(key, mapMendeleyDoc(d, ""));
      });

      if (groups.length > 0) {
        if (st) st.textContent = `4/4 Downloading documents from ${groups.length} Mendeley Group(s)...`;
        for (const g of groups) {
          let gDocs = [];
          try {
            gDocs = await _mendeleyFetchAllPages(`https://api.mendeley.com/documents?group_id=${encodeURIComponent(g.id)}&view=all&limit=500`, accessToken, "application/vnd.mendeley-document.1+json", 10);
          } catch (e) {}
          if (gDocs.length === 0) {
            try {
              gDocs = await _mendeleyFetchAllPages(`https://api.mendeley.com/groups/v2/${encodeURIComponent(g.id)}/documents?view=all&limit=500`, accessToken, "application/vnd.mendeley-document.1+json", 10);
            } catch (e) {}
          }
          diag.groupDocCount += gDocs.length;
          gDocs.forEach(d => {
            if (!d || !d.title) return;
            const key = (d.identifiers?.doi ? _normDoi(d.identifiers.doi) : "") || _normTitleKey(d.title) || d.id;
            if (docMap.has(key)) {
              const existing = docMap.get(key);
              if (!existing.groups.includes(g.name)) existing.groups.push(g.name);
            } else {
              docMap.set(key, mapMendeleyDoc(d, g.name));
            }
          });
        }
      }

      return { records: Array.from(docMap.values()), diag, folderIdByName };
    };

    try {
      let result;
      try {
        result = await runPull(tok);
      } catch (err) {
        if (err.status === 401) {
          if (st) st.textContent = "Access token expired — attempting automatic refresh...";
          const refreshed = await _tryRefreshMendeleyAccessToken();
          if (refreshed) {
            tok = refreshed;
            result = await runPull(tok);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }

      // Cache latest Mendeley folder UUIDs locally (encrypted & pushed atomically together with reconciled papers!)
      if (result.folderIdByName && Object.keys(result.folderIdByName).length > 0) {
        const prevMap = _getUserMendeleyCreds().folder_id_map || {};
        _saveUserMendeleyCreds({ folder_id_map: { ...prevMap, ...result.folderIdByName } }, null, { skipCloud: true });
      }

      const d = result.diag;
      const twoWayActive = _isMendeleyTwoWayActive();

      // If Mendeley Cloud API returned 0 documents:
      // - In Two-Way mode, if the website has unsynced local papers, push them up to Mendeley!
      // - Otherwise DO NOT wipe website; show clear diagnostics.
      if (result.records.length === 0) {
        const unsyncedWhenEmpty = twoWayActive
          ? (STATE.papers || []).filter(p => p && !p.in_trash && _isOwnEditablePaper(p) && !p.mendeley_id)
          : [];
        if (unsyncedWhenEmpty.length > 0) {
          let pushedCount = 0;
          if (st) st.textContent = `Uploading ${unsyncedWhenEmpty.length} local reference(s) to Mendeley Cloud...`;
          for (const lp of unsyncedWhenEmpty) {
            const r = await rmPushCreateToMendeley(lp, { silent: true });
            if (r && r.ok) pushedCount++;
          }
          _saveUserMendeleyCreds({ last_sync: new Date().toISOString() });
          rmUpdateMendeleyStatusBadge();
          const summary = `✅ Two-Way Sync complete: ↑${pushedCount} local reference(s) uploaded to your Mendeley Cloud!`;
          if (st) st.innerHTML = `<span style="color:#15803d; font-weight:700;">${summary}</span>`;
          if (!quiet || pushedCount > 0) showToast(summary, "success");
          if (!opts.fromQuickBtn && !quiet) closeModal("rm-mendeley-modal");
          return;
        }

        if (quiet) {
          console.log("[Mendeley Quiet Sync] Cloud API returned 0 documents; skipping modal prompt.");
          return;
        }
        const trashedCount = (STATE.papers || []).filter(p => p.in_trash).length;
        const restoreTrashHtml = trashedCount > 0
          ? `<div style="margin-top:6px; padding:6px 8px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:6px; color:#1e3a8a;">💡 Note: You currently have <strong>${trashedCount} paper(s) in Website Trash</strong>. <button type="button" class="btn btn-primary btn-sm" style="padding:2px 8px; font-size:11px; margin-left:6px;" onclick="rmRestoreAllTrash(); closeModal('rm-mendeley-modal');">♻️ Restore All ${trashedCount} from Trash</button></div>`
          : "";
        rmOpenMendeleyModal("oauth");
        if (st) {
          st.innerHTML = `<div style="background:#fffbeb; border:1px solid #fcd34d; border-radius:8px; padding:9px 11px; color:#92400e; font-size:11.8px; line-height:1.55;">
            <strong>⚠️ Mendeley Cloud API connected (HTTP 200), but returned 0 documents for the signed-in Elsevier account!</strong><br/>
            <span>Diagnostics: <code>/documents=${d.personalCount}</code> · <code>/folders=${d.folderCount}</code> · <code>/groups/v2=${d.groupCount}</code> (docs=${d.groupDocCount})</span>
            <ul style="margin:5px 0 0; padding-left:18px;">
              <li><strong>Check account email:</strong> Open <a href="https://www.mendeley.com/reference-manager/library/all-references" target="_blank" style="color:#1d4ed8; font-weight:700;">mendeley.com/reference-manager/library</a> — make sure you signed into OAuth with the <strong>exact same email</strong> shown in your Mendeley desktop app (avatar <code>LV</code>).</li>
              <li><strong>Sync Mendeley Desktop App:</strong> Click the circular <strong>↻ Sync</strong> button at the bottom-left of your Mendeley Reference Manager desktop app so local papers upload to Mendeley Cloud.</li>
              <li>Or switch to the <strong>⚡ 1-Click Mendeley Library Sync (.bib/.ris)</strong> tab to sync directly from your desktop app right away!</li>
            </ul>
            ${restoreTrashHtml}
          </div>`;
        }
        showToast("⚠️ Mendeley Cloud returned 0 documents — check diagnostics inside the Mendeley window.", "warn");
        return;
      }

      // Encrypt latest Mendeley credentials into memory BEFORE saving papers so ONE single atomic commit persists BOTH papers AND encrypted vault!
      const syncNowIso = new Date().toISOString();
      const updatedCreds = _saveUserMendeleyCreds({ last_sync: syncNowIso }, null, { skipCloud: true });
      await _encryptAndAttachVaultToMemory(_getCurrentAccountKey(), updatedCreds || _getUserMendeleyCreds());

      const stats = _reconcileMendeleyRecords(result.records, {
        sourceLabel: includeDismissed ? "Mendeley Full Re-Sync" : (twoWayActive ? "Mendeley Two-Way Sync" : "Mendeley Delta Sync"),
        mirrorRemovals: true,
        includeDismissed
      });

      // Two-Way Sync: push any active own-account website papers that STILL have no mendeley_id up to Mendeley!
      let pushedCount = 0;
      if (twoWayActive) {
        const unsyncedLocal = (STATE.papers || []).filter(p => p && !p.in_trash && _isOwnEditablePaper(p) && !p.mendeley_id);
        if (unsyncedLocal.length > 0) {
          if (st) st.textContent = `Pushing ${unsyncedLocal.length} local website reference(s) to Mendeley Cloud...`;
          for (const lp of unsyncedLocal) {
            const r = await rmPushCreateToMendeley(lp, { silent: true });
            if (r && r.ok) pushedCount++;
          }
        }
      }

      rmUpdateMendeleyStatusBadge();
      const summary = `✅ Mendeley ${twoWayActive ? "Two-Way " : ""}Sync complete (${result.records.length + pushedCount} in cloud, ${d.folderCount} Collections, ${d.groupCount} Groups): +${stats.added} pulled, ↻${stats.updated} updated${pushedCount ? `, ↑${pushedCount} pushed to Mendeley` : ""}${stats.restored ? `, ♻️${stats.restored} restored` : ""}${stats.removed ? `, −${stats.removed} removed (deleted in Mendeley)` : ""}${stats.dismissedSkipped ? `, ⊘${stats.dismissedSkipped} kept deleted on website` : ""}.`;
      if (st) st.innerHTML = `<span style="color:#15803d; font-weight:700;">${summary}</span>`;
      const anyDelta = (stats.added + stats.restored + stats.removed + pushedCount) > 0;
      if (!quiet || anyDelta) showToast(summary, "success");
      if (!opts.fromQuickBtn && !quiet) closeModal("rm-mendeley-modal");
    } catch (err) {
      if (st) {
        const extraHint = err.status === 401
          ? "Token is invalid or expired — click <strong>🔐 Sign In with Mendeley Account</strong> above to authenticate again."
          : "Verify your Mendeley App ID, Secret, and Redirection URL, or use the <strong>1-Click Mendeley Library Sync (.bib/.ris)</strong> tab.";
        st.innerHTML = `<span style="color:#b91c1c;">⚠️ Mendeley API error (${_esc(err.message)}). ${extraHint}</span>`;
      }
      if (!quiet) {
        if (opts.fromQuickBtn) rmOpenMendeleyModal("oauth");
        showToast(`Mendeley sync failed (${err.message})`, "error");
      } else {
        console.warn("[Mendeley Quiet Cross-Device Sync]", err?.message || err);
      }
    } finally {
      const tw = _isMendeleyTwoWayActive();
      if (btn) { btn.disabled = false; btn.textContent = tw ? "⇄ Sync Now (Two-Way)" : "🔄 Sync (One-Way)"; }
      if (quickBtn) { quickBtn.disabled = false; quickBtn.textContent = tw ? "⇄ Sync Mendeley" : "🔄 Sync Mendeley"; }
    }
  };

  async function _waitForInitialCloudDbReady(maxWaitMs = 4500) {
    const start = Date.now();
    while (Date.now() - start < maxWaitMs) {
      if (window._CLOUD_DB_INITIAL_SYNC_DONE) return;
      if (window._DATA_JSON_LOADED && Date.now() - start > 1800) return;
      await new Promise(r => setTimeout(r, 150));
    }
  }

  async function _checkMendeleyOAuthHashOnLoad() {
    const isPending = sessionStorage.getItem(SS_MEND_PENDING) === "1";
    const pendingAcctKey = sessionStorage.getItem(SS_MEND_PENDING_ACCT) || "";

    // Case 1: Authorization Code Flow callback (?code=...&state=mendeley_rm)
    const searchParams = new URLSearchParams(_CAPTURED_MEND_SEARCH.replace(/^\?/, ""));
    const code = searchParams.get("code");
    const qState = searchParams.get("state") || "";
    const qErr = searchParams.get("error");
    if ((code || qErr) && (qState === "mendeley_rm" || isPending)) {
      try {
        sessionStorage.removeItem(SS_MEND_PENDING);
        sessionStorage.removeItem(SS_MEND_PENDING_ACCT);
      } catch (e) {}
      searchParams.delete("code");
      searchParams.delete("state");
      searchParams.delete("error");
      searchParams.delete("error_description");
      const nextQs = searchParams.toString();
      try { history.replaceState(null, "", window.location.pathname + (nextQs ? "?" + nextQs : "")); } catch (e) {}

      await _waitForInitialCloudDbReady(4500);
      if (typeof switchTabByName === "function") switchTabByName("literature");
      if (!_isLoggedInAny()) {
        showToast("🔒 Please sign in to your account before connecting Mendeley.", "warn");
        return;
      }
      const acctKey = _getCurrentAccountKey() || pendingAcctKey;
      rmOpenMendeleyModal("oauth");
      const st = document.getElementById("rm-mend-sync-status");
      if (qErr) {
        if (st) st.innerHTML = `<span style="color:#b91c1c;">⚠️ Mendeley sign-in declined or failed: ${_esc(qErr)}</span>`;
        return;
      }
      const creds = _getUserMendeleyCreds(acctKey);
      const cid = creds.client_id || "";
      const sec = creds.client_secret || "";
      if (!cid || !sec) {
        if (st) st.innerHTML = `<span style="color:#b91c1c;">⚠️ Missing App ID or App Secret to exchange authorization code. Please re-enter and sign in again.</span>`;
        return;
      }
      if (st) st.textContent = "🔐 Exchanging Mendeley authorization code for Access Token...";
      try {
        const tok = await _mendeleyTokenRequest({
          grant_type: "authorization_code",
          code,
          redirect_uri: _getMendeleyRedirectUri()
        }, cid, sec, acctKey);
        const tokEl = document.getElementById("rm-mend-token");
        if (tokEl) tokEl.value = tok;
        rmUpdateMendeleyStatusBadge();
        if (st) st.innerHTML = `<span style="color:#15803d; font-weight:700;">✅ Signed in with Mendeley! Pulling your library...</span>`;
        showToast("✅ Signed in with Mendeley! Pulling library...", "success");
        await rmSyncFromMendeleyApi({ includeDismissed: false });
      } catch (err) {
        if (st) st.innerHTML = `<span style="color:#b91c1c;">⚠️ ${_esc(err.message)}. Verify your Redirection URL on dev.mendeley.com matches <code>${_esc(_getMendeleyRedirectUri())}</code> exactly.</span>`;
        showToast(err.message, "error");
      }
      return;
    }

    // Case 2: Implicit Flow callback (#access_token=...&state=mendeley_rm)
    const hashParams = new URLSearchParams(_CAPTURED_MEND_HASH.replace(/^#/, ""));
    const token = hashParams.get("access_token");
    const hState = hashParams.get("state") || "";
    if (token && (hState === "mendeley_rm" || isPending)) {
      try {
        sessionStorage.removeItem(SS_MEND_PENDING);
        sessionStorage.removeItem(SS_MEND_PENDING_ACCT);
      } catch (e) {}
      try { history.replaceState(null, "", window.location.pathname + window.location.search); } catch (e) {}
      await _waitForInitialCloudDbReady(4500);
      if (typeof switchTabByName === "function") switchTabByName("literature");
      if (!_isLoggedInAny()) {
        showToast("🔒 Please sign in to your account before connecting Mendeley.", "warn");
        return;
      }
      const acctKey = _getCurrentAccountKey() || pendingAcctKey;
      _saveUserMendeleyCreds({ access_token: token, redirect_uri: _getMendeleyRedirectUri() }, acctKey, { immediate: true, reason: "Mendeley OAuth Connect" });
      rmUpdateMendeleyStatusBadge();
      rmOpenMendeleyModal("oauth");
      showToast("✅ Signed in with Mendeley! Syncing across devices & pulling your library...", "success");
      await rmSyncFromMendeleyApi({ includeDismissed: false });
    }
  }

  // --------------------------------------------------------------------------
  // Override Legacy Global Paper Hooks Seamlessly (Order-Independent)
  // --------------------------------------------------------------------------
  window.rmRenderPapersList = rmRenderPapersList;
  window.rmUpdatePaperBatchBar = rmUpdatePaperBatchBar;
  window.rmToggleSelectPaper = rmToggleSelectPaper;
  window.rmToggleSelectAllPapers = rmToggleSelectAllPapers;
  window.rmOpenPaperModal = rmOpenPaperModal;
  window.rmSavePaperFromModal = rmSavePaperFromModal;
  window.rmDeletePaperItem = rmDeletePaperItem;
  window.rmDeleteSelectedPapers = rmDeleteSelectedPapers;
  window.rmHandleLitDoiFetch = rmHandleLitDoiFetch;

  function rmCopySelectedPapersBibtex() {
    if (!STATE.selectedPaperIds || STATE.selectedPaperIds.size === 0) {
      showToast("No papers selected.", "warn");
      return;
    }
    const ids = new Set(Array.from(STATE.selectedPaperIds).map(Number));
    const list = (STATE.papers || []).filter(p => ids.has(Number(p.id)));
    if (!list.length) return;
    const bib = list.map(rmFormatBibtexEntry).join("\n\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(bib).then(() => {
        showToast(`📋 Copied BibTeX for ${list.length} selected reference(s)!`, "success");
      });
    }
  }
  window.rmCopySelectedPapersBibtex = rmCopySelectedPapersBibtex;

  function _installRmHooks() {
    window.renderPapersList = rmRenderPapersList;
    window.updatePaperBatchBar = rmUpdatePaperBatchBar;
    window.toggleSelectPaper = rmToggleSelectPaper;
    window.toggleSelectAllPapers = rmToggleSelectAllPapers;
    window.openPaperModal = rmOpenPaperModal;
    window.savePaperFromModal = rmSavePaperFromModal;
    window.deletePaperItem = rmDeletePaperItem;
    window.deleteSelectedPapers = rmDeleteSelectedPapers;
    window.handleLitDoiFetch = rmHandleLitDoiFetch;
    window.copySelectedPapersBibtex = rmCopySelectedPapersBibtex;
  }
  _installRmHooks();

  // Close "+ Add references" dropdown on outside click
  document.addEventListener("click", (e) => {
    const wrap = document.querySelector(".rm-add-wrap");
    if (wrap && !wrap.contains(e.target)) {
      rmCloseAddMenu();
    }
  });

  // Boot check (covers both synchronous GitHub Pages and async local /static/ fallback)
  // NOTE: Never run rmHydrateMendeleyFromCloudVault() here — loadAllData() + pullCloudDatabaseInstant() have not loaded yet!
  const _onReady = () => {
    _installRmHooks();
    _checkMendeleyOAuthHashOnLoad();
    rmUpdateMendeleyStatusBadge();
    if (typeof STATE !== "undefined" && Array.isArray(STATE.papers)) {
      rmRenderPapersList();
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", _onReady);
  } else {
    _onReady();
  }
  window.addEventListener("load", () => {
    _installRmHooks();
    rmUpdateMendeleyStatusBadge();
    if (typeof STATE !== "undefined" && Array.isArray(STATE.papers)) {
      rmRenderPapersList();
    }
  });
})();
