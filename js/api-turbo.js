/**
 * ONS FARMA DIGITAL ENTERPRISE v10.0 - Scale Turbo REST Client & Offline Sync Engine
 * Memenuhi penuh panduan /gas-pro-api dan /gas-scale-turbo:
 * - Mengirim POST dengan header WAJIB 'Content-Type': 'text/plain;charset=utf-8' agar bebas CORS preflight
 * - Deduplikasi in-flight request (klik berulang tidak mengirim request kembar)
 * - Cache SWR instan (<50ms) + invalidasi epoch saat ada mutasi (_writeEpoch)
 * - Bundling otomatis panggilan paralel ke action="batch"
 * - Offline Emergency Queue + Sinkronisasi otomatis saat kembali online
 */
(function (global) {
  'use strict';

  const SESSION_KEY = 'ons_farma_v10_session';
  const OFFLINE_Q_KEY = 'ons_farma_v10_offline_queue';
  const MODE_KEY = 'ons_farma_v10_mode_override';

  const _inflight = new Map();
  let _writeEpoch = (() => {
    try {
      const v = Number(localStorage.getItem('ons_v10_epoch') || '1');
      return (Number.isFinite(v) && v >= 1) ? v : 1;
    } catch (_) { return 1; }
  })();
  let _cacheGen = 0;
  let _lastLatencyMs = 0;
  let _batchQueue = [];
  let _batchScheduled = false;

  function _isLocalBackupPreviewActive() {
    return Boolean(global.ONSStore && global.ONSStore.AppState && global.ONSStore.AppState._isLocalBackupPreview);
  }

  function isDemoFeatureEnabled() {
    return Boolean(global.ONS_CONFIG && global.ONS_CONFIG.ENABLE_DEMO_MODE === true);
  }

  function _purgeStaleDemoStateIfDisabled() {
    if (isDemoFeatureEnabled()) return;
    try {
      if (String(localStorage.getItem(MODE_KEY) || '').toUpperCase() === 'DEMO') {
        localStorage.removeItem(MODE_KEY);
      }
    } catch (_) {}
    try {
      const sessRaw = sessionStorage.getItem(SESSION_KEY);
      if (sessRaw) {
        const parsed = JSON.parse(sessRaw);
        if (parsed && parsed.token && String(parsed.token).indexOf('DEMO.') === 0) {
          sessionStorage.removeItem(SESSION_KEY);
          clearCachedReads();
        }
      }
    } catch (_) {}
  }

  function isDemoMode() {
    if (!isDemoFeatureEnabled()) return false;
    const ovr = String(localStorage.getItem(MODE_KEY) || '').toUpperCase();
    if (ovr === 'DEMO') return true;
    if (ovr === 'LIVE') return false;
    if (global.ONS_CONFIG && global.ONS_CONFIG.AUTO_ENABLE_DEMO_IF_UNCONFIGURED === false) {
      return false;
    }
    const url = (global.ONS_CONFIG && global.ONS_CONFIG.GAS_URL) || '';
    return !url || url.indexOf('GANTI_DENGAN_ID') !== -1;
  }

  function setModeOverride(mode) {
    const clean = String(mode || 'AUTO').toUpperCase();
    if (!isDemoFeatureEnabled() && clean === 'DEMO') {
      try { localStorage.removeItem(MODE_KEY); } catch (_) {}
      return false;
    }
    if (clean === 'AUTO') localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, clean);
    return true;
  }

  function getSession() {
    _purgeStaleDemoStateIfDisabled();
    try {
      const sessRaw = sessionStorage.getItem(SESSION_KEY);
      if (sessRaw) return JSON.parse(sessRaw);
      // Hapus sisa token sesi lama di localStorage agar sesi otomatis berakhir saat browser ditutup di PC kasir bersama
      try { localStorage.removeItem(SESSION_KEY); } catch (_) {}
      return null;
    } catch (e) { return null; }
  }

  let _sessionAuthEpoch = 1;
  const _sessionTokens = new Set();

  function _getUserScopeSig(ses) {
    if (!ses || typeof ses !== 'object') return 'anon';
    const u = ses.user && typeof ses.user === 'object' ? ses.user : null;
    const uid = u && (u.id_user || u.username) ? String(u.id_user || u.username).trim() : '';
    const role = u && u.role ? String(u.role).trim() : '';
    return uid ? (uid + '|' + role) : 'anon';
  }

  function _getSessionScopeSig(ses) {
    if (!ses || typeof ses !== 'object') return 'anon';
    const u = ses.user && typeof ses.user === 'object' ? ses.user : null;
    const uid = u && (u.id_user || u.username) ? String(u.id_user || u.username).trim() : '';
    const role = u && u.role ? String(u.role).trim() : '';
    const br = String(ses.cabang_id || (u && u.cabang_id) || '').trim();
    return uid ? (uid + '|' + role + '|' + br) : 'anon';
  }

  function _setSessionInternal(ses, opts) {
    const o = opts || {};
    const prevSes = getSession();
    if (!ses) {
      _sessionAuthEpoch++;
      _sessionTokens.clear();
      try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
      try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
      clearCachedReads();
      return;
    }
    const nextTok = ses.token ? String(ses.token) : '';
    if (o._slidingRenewal) {
      if (nextTok) _sessionTokens.add(nextTok);
    } else {
      const prevTok = (prevSes && prevSes.token) ? String(prevSes.token) : '';
      const prevUserSig = _getUserScopeSig(prevSes);
      const nextUserSig = _getUserScopeSig(ses);
      const sameUserAndRole = Boolean(prevSes && prevTok && prevUserSig !== 'anon' && prevUserSig === nextUserSig);
      const isBranchOnlyChange = Boolean(
        sameUserAndRole
        && (o._preserveAuthTokens || (nextTok && nextTok === prevTok))
        && (!nextTok || nextTok === prevTok || _sessionTokens.has(nextTok))
      );
      if (!isBranchOnlyChange) {
        const prevSig = _getSessionScopeSig(prevSes);
        const nextSig = _getSessionScopeSig(ses);
        if (!prevSes || !prevTok || prevSig !== nextSig || (nextTok && nextTok !== prevTok)) {
          _sessionAuthEpoch++;
          _sessionTokens.clear();
        }
      } else if (prevTok) {
        _sessionTokens.add(prevTok);
      }
      if (nextTok) _sessionTokens.add(nextTok);
    }
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(ses)); } catch (e) {}
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }

  function setSession(ses, opts) {
    return _setSessionInternal(ses, opts || null);
  }

  let _lastWarmupTs = 0;
  const IDB_NAME = 'ons_farma_swr_idb_v1';
  const IDB_STORE = 'swr';
  let _idbDbPromise = null;

  function _openSwrIdb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (_idbDbPromise) return _idbDbPromise;
    _idbDbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = (ev) => {
          try {
            const db = ev.target.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) {
              db.createObjectStore(IDB_STORE);
            }
          } catch (_) {}
        };
        req.onsuccess = (ev) => resolve(ev.target.result || null);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch (e) { resolve(null); }
    });
    return _idbDbPromise;
  }

  function _idbGet(key) {
    return _openSwrIdb().then((db) => {
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE, 'readonly');
          const req = tx.objectStore(IDB_STORE).get(key);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch (e) { resolve(null); }
      });
    });
  }

  function _idbPut(key, valObj) {
    return _openSwrIdb().then((db) => {
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE, 'readwrite');
          const req = tx.objectStore(IDB_STORE).put(valObj, key);
          req.onsuccess = () => resolve(true);
          req.onerror = () => resolve(false);
        } catch (e) { resolve(false); }
      });
    });
  }

  function _idbPrune(keepToken) {
    return _openSwrIdb().then((db) => {
      if (!db) return;
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        const curReq = store.openCursor();
        curReq.onsuccess = (ev) => {
          const cur = ev.target.result;
          if (!cur) return;
          const k = String(cur.key || '');
          if (!keepToken || k.indexOf(keepToken) === -1) cur.delete();
          cur.continue();
        };
      } catch (e) {}
    });
  }

  function _hashStr(str) {
    let hash = 5381;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) + hash) + str.charCodeAt(i);
      hash = hash & hash;
    }
    return (hash >>> 0).toString(36);
  }

  function _getCacheScopeTag() {
    const ses = getSession();
    const u = ses && ses.user ? ses.user : null;
    const uid = u && (u.id_user || u.username) ? String(u.id_user || u.username).trim() : '';
    const role = u && u.role ? String(u.role).trim() : '';
    const br = ses ? String(ses.cabang_id || (u && u.cabang_id) || '') : '';
    return uid ? (uid + '|' + role + '|' + br) : 'anon';
  }

  function _cacheKey(action, data, scopeTagOverride) {
    const raw = JSON.stringify(data || {});
    const isPublicAction = String(action || '').indexOf('public.') === 0 || action === 'ping' || action === 'auth.erxLinkPreview';
    const scopePart = isPublicAction ? 'pub' : _hashStr(scopeTagOverride !== undefined ? scopeTagOverride : _getCacheScopeTag());
    return 'ons_swr_' + action + '_u' + scopePart + '_e' + _writeEpoch + '_' + _hashStr(raw);
  }

  function _wrapEntry(parsed) {
    if (!parsed) return null;
    if (typeof parsed === 'object' && !Array.isArray(parsed) && typeof parsed.ts === 'number' && Object.prototype.hasOwnProperty.call(parsed, 'data')) {
      return { data: parsed.data, ts: parsed.ts, ageMs: Math.max(0, Date.now() - parsed.ts) };
    }
    return { data: parsed, ts: 0, ageMs: Infinity };
  }

  function getCachedReadEntry(action, data) {
    try {
      const raw = localStorage.getItem(_cacheKey(action, data));
      if (!raw) return null;
      return _wrapEntry(JSON.parse(raw));
    } catch (e) { return null; }
  }

  async function getCachedReadEntryAsync(action, data) {
    const syncHit = getCachedReadEntry(action, data);
    if (syncHit) return syncHit;
    try {
      const idbHit = await _idbGet(_cacheKey(action, data));
      return _wrapEntry(idbHit);
    } catch (e) { return null; }
  }

  function getCachedRead(action, data) {
    const entry = getCachedReadEntry(action, data);
    return entry ? entry.data : null;
  }

  function _bootLiteKey(data, scopeTagOverride) {
    const raw = JSON.stringify(data || {});
    const scopePart = _hashStr(scopeTagOverride !== undefined ? scopeTagOverride : _getCacheScopeTag());
    return 'ons_swr_boot_lite_u' + scopePart + '_e' + _writeEpoch + '_' + _hashStr(raw);
  }

  function _stripBootProfileMediaForLite(prof) {
    if (!prof || typeof prof !== 'object') return prof;
    const out = Object.assign({}, prof);
    Object.keys(out).forEach((k) => {
      if (typeof out[k] === 'string' && out[k].length > 2048 && /^data:/i.test(out[k])) {
        out[k] = '';
      }
    });
    if (Array.isArray(out.apoteker_pendamping)) {
      out.apoteker_pendamping = out.apoteker_pendamping.map((ap) => {
        if (!ap || typeof ap !== 'object') return ap;
        if (typeof ap.file_sipa === 'string' && ap.file_sipa.length > 2048 && /^data:/i.test(ap.file_sipa)) {
          return Object.assign({}, ap, { file_sipa: '' });
        }
        return Object.assign({}, ap);
      });
    }
    return out;
  }

  function _buildBootLiteEntry(val, ts) {
    if (!val || typeof val !== 'object' || Array.isArray(val)) return null;
    const stage1 = Object.assign({}, val, { _isBootLite: true });
    if (stage1.store_profile && typeof stage1.store_profile === 'object') {
      stage1.store_profile = _stripBootProfileMediaForLite(stage1.store_profile);
    }
    if (Array.isArray(stage1.master_obat)) {
      stage1.master_obat = stage1.master_obat.map((o) => {
        if (!o || typeof o !== 'object') return o;
        const c = Object.assign({}, o);
        delete c._searchHay;
        delete c._posHay;
        delete c._cmdkHay;
        delete c._defectaHay;
        return c;
      });
    }
    const maxBytes = 275000;
    let candidate = { ts, data: stage1 };
    let serialized = JSON.stringify(candidate);
    if (serialized.length <= maxBytes) return serialized;

    const stage2 = Object.assign({}, stage1, {
      mutasi_stok: [],
      detail_penjualan: [],
      cold_chain: [],
      de_dokumen: [],
      rekam_klinis: [],
      pemeriksaan_pasien: [],
      copy_resep: [],
      omnichannel_orders: [],
      surat_pesanan: [],
      branch_stock_compare: null,
      konsinyasi_summary: null,
      penjualan: Array.isArray(stage1.penjualan) ? stage1.penjualan.slice(0, 40) : [],
      jurnal_keuangan: Array.isArray(stage1.jurnal_keuangan) ? stage1.jurnal_keuangan.slice(0, 40) : [],
      faktur_pbf: Array.isArray(stage1.faktur_pbf) ? stage1.faktur_pbf.slice(0, 40) : [],
      piutang_pelanggan: Array.isArray(stage1.piutang_pelanggan) ? stage1.piutang_pelanggan.slice(0, 40) : []
    });
    candidate = { ts, data: stage2 };
    serialized = JSON.stringify(candidate);
    if (serialized.length <= maxBytes) return serialized;

    const stage3 = Object.assign({}, stage2, {
      penjualan: [],
      jurnal_keuangan: [],
      faktur_pbf: [],
      piutang_pelanggan: [],
      shift_history: [],
      audit_system: null,
      vault_links: null,
      schema_sync: null,
      shared_sync: {}
    });
    const trimLevels = [600, 300, 120, 40, 0];
    for (let ti = 0; ti < trimLevels.length; ti++) {
      const lim = trimLevels[ti];
      const trimmed = Object.assign({}, stage3, {
        master_obat: Array.isArray(stage3.master_obat) ? stage3.master_obat.slice(0, lim) : [],
        stok_batch: Array.isArray(stage3.stok_batch) ? stage3.stok_batch.slice(0, lim) : [],
        members: Array.isArray(stage3.members) ? stage3.members.slice(0, Math.min(lim, 150)) : []
      });
      const s = JSON.stringify({ ts, data: trimmed });
      if (s.length <= maxBytes) return s;
    }
    return null;
  }

  function getCachedReadBootLiteEntry(data) {
    try {
      const raw = localStorage.getItem(_bootLiteKey(data));
      if (!raw) return null;
      return _wrapEntry(JSON.parse(raw));
    } catch (e) { return null; }
  }

  function getCachedReadBootLite(data) {
    const entry = getCachedReadBootLiteEntry(data);
    return entry ? entry.data : null;
  }

  function setCachedRead(action, data, val, scopeTagOverride) {
    const genAtCall = _cacheGen;
    const epochAtCall = _writeEpoch;
    const key = _cacheKey(action, data, scopeTagOverride);
    const tsNow = Date.now();
    const entry = { ts: tsNow, data: val };
    const scheduleIdb = () => {
      if (typeof setTimeout === 'function') {
        setTimeout(() => {
          if (_cacheGen !== genAtCall || _writeEpoch !== epochAtCall) return;
          try { _idbPut(key, entry); } catch (_) {}
        }, 25);
      } else if (_cacheGen === genAtCall && _writeEpoch === epochAtCall) {
        _idbPut(key, entry);
      }
    };
    const writeBootLite = () => {
      if (action !== 'boot.getState') return;
      try {
        const liteKey = _bootLiteKey(data, scopeTagOverride);
        const liteStr = _buildBootLiteEntry(val, tsNow);
        if (liteStr && liteStr.length <= 280000) {
          _evictOldestSwrCache(MAX_SWR_LS_ENTRIES - 1, 0, liteKey);
          try {
            localStorage.setItem(liteKey, liteStr);
          } catch (qe) {
            if (_isQuotaError(qe)) {
              _evictOldestSwrCache(Math.floor(MAX_SWR_LS_ENTRIES / 2), 4, liteKey);
              try { localStorage.setItem(liteKey, liteStr); } catch (_) {}
            }
          }
        }
      } catch (_) {}
    };
    if (action === 'boot.getState') {
      scheduleIdb();
    }
    try {
      const str = JSON.stringify(entry);
      if (str.length <= 280000) {
        _evictOldestSwrCache(MAX_SWR_LS_ENTRIES - 1, 0, key);
        try {
          localStorage.setItem(key, str);
        } catch (qe) {
          if (_isQuotaError(qe)) {
            _evictOldestSwrCache(Math.floor(MAX_SWR_LS_ENTRIES / 2), 4, key);
            localStorage.setItem(key, str);
          } else {
            throw qe;
          }
        }
        if (action === 'boot.getState') {
          try { localStorage.removeItem(_bootLiteKey(data, scopeTagOverride)); } catch (_) {}
        }
      } else {
        try { localStorage.removeItem(key); } catch (_) {}
        if (action !== 'boot.getState') scheduleIdb();
        writeBootLite();
      }
    } catch (e) {
      if (action !== 'boot.getState') scheduleIdb();
      writeBootLite();
    }
  }

  function warmUpBackend(force) {
    try {
      if (isDemoMode() || typeof fetch !== 'function') return false;
      const url = global.ONS_CONFIG && global.ONS_CONFIG.GAS_URL;
      if (!url || url.indexOf('GANTI_DENGAN_ID') !== -1) return false;
      const now = Date.now();
      if (!force && _lastWarmupTs && (now - _lastWarmupTs) < 240000) return false;
      _lastWarmupTs = now;
      const sep = url.indexOf('?') === -1 ? '?' : '&';
      Promise.resolve(fetch(url + sep + 'action=ping&w=boot&t=' + now, {
        method: 'GET',
        mode: 'cors',
        redirect: 'follow',
        cache: 'no-store'
      })).catch(() => {});
      return true;
    } catch (e) { return false; }
  }

  async function _fetchWithTimeout(url, fetchOpts, timeoutMs) {
    if (typeof AbortController !== 'function' || !timeoutMs) {
      return fetch(url, fetchOpts);
    }
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const optsWithSig = Object.assign({}, fetchOpts, { signal: ctrl.signal });
      return await fetch(url, optsWithSig);
    } catch (err) {
      if (err && err.name === 'AbortError') {
        const tErr = new Error('Koneksi server melebihi batas waktu (' + Math.round(timeoutMs / 1000) + ' dtk).');
        tErr.code = 504;
        throw tErr;
      }
      throw err;
    } finally {
      clearTimeout(tid);
    }
  }

  function bumpClientEpoch() {
    let lsEpoch = 1;
    try {
      const raw = Number(localStorage.getItem('ons_v10_epoch') || '1');
      if (Number.isFinite(raw) && raw >= 1) lsEpoch = raw;
    } catch (_) {}
    _writeEpoch = Math.max(Number.isFinite(_writeEpoch) && _writeEpoch >= 1 ? _writeEpoch : 1, lsEpoch) + 1;
    _cacheGen++;
    try { localStorage.setItem('ons_v10_epoch', String(_writeEpoch)); } catch (e) {}
    _pruneOldEpochCache();
    _idbPrune('_e' + _writeEpoch + '_');
    if (global.ONSStore && typeof global.ONSStore.invalidateStockIndex === 'function') {
      global.ONSStore.invalidateStockIndex();
    }
  }

  function _syncEpochFromStorageEvent(ev) {
    try {
      if (!ev || ev.key !== 'ons_v10_epoch') return;
      const nextEp = Number(ev.newValue || '1');
      if (!Number.isFinite(nextEp) || nextEp < 1) return;
      const synced = Math.max(Number.isFinite(_writeEpoch) && _writeEpoch >= 1 ? _writeEpoch : 1, nextEp);
      if (synced > _writeEpoch) {
        _writeEpoch = synced;
        _cacheGen++;
        _pruneOldEpochCache();
        _idbPrune('_e' + _writeEpoch + '_');
        if (global.ONSStore && typeof global.ONSStore.invalidateStockIndex === 'function') {
          global.ONSStore.invalidateStockIndex();
        }
      }
    } catch (_) {}
  }
  if (typeof global !== 'undefined' && typeof global.addEventListener === 'function') {
    global.addEventListener('storage', _syncEpochFromStorageEvent);
  }

  const MAX_SWR_LS_ENTRIES = 24;

  function _readSwrTimestamp(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return 0;
      const m = /^\s*\{\s*"ts"\s*:\s*(\d+(?:\.\d+)?)/.exec(raw);
      if (m) return Number(m[1]) || 0;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed.ts === 'number') ? parsed.ts : 0;
    } catch (_) {
      return 0;
    }
  }

  function _evictOldestSwrCache(maxKeep, extraEvictCount, protectKey) {
    try {
      const prefix = 'ons_swr_';
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(prefix) === 0 && k !== protectKey) {
          keys.push(k);
        }
      }
      const keepLimit = (typeof maxKeep === 'number' && maxKeep >= 0) ? maxKeep : MAX_SWR_LS_ENTRIES;
      const overflow = Math.max(0, keys.length - keepLimit);
      const toEvict = Math.max(overflow, Number(extraEvictCount) || 0);
      if (toEvict <= 0) return;
      const items = keys.map((k) => ({ key: k, ts: _readSwrTimestamp(k) }));
      items.sort((a, b) => a.ts - b.ts);
      const lim = Math.min(toEvict, items.length);
      for (let j = 0; j < lim; j++) {
        try { localStorage.removeItem(items[j].key); } catch (_) {}
      }
    } catch (e) {}
  }

  function _pruneOldEpochCache() {
    try {
      const prefix = 'ons_swr_';
      const keepToken = '_e' + _writeEpoch + '_';
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(prefix) === 0 && k.indexOf(keepToken) === -1) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch (e) {}
    _evictOldestSwrCache(MAX_SWR_LS_ENTRIES, 0);
  }

  async function callApi(action, data, opts) {
    const o = opts || {};
    const actName = String(action || '').trim();
    const _previewWriteActionRe = /^(auth\.(logoutAll|changeCredentials)|pos\.(checkout|voidReturn|syncOfflineQueue)|kasir\.(openShift|closeShift|arusKas)|shift\.(open|close)|stok\.(addBatch|saveOpname|opnameSave|adjustStock|recallBatch)|obat\.(save|delete|bulkImport|updateBatch|updatePrices)|pengadaan\.(spSave|spDelete|spApprove|fakturSave|fakturCancel|returBar)|sp\.(save|cancel|delete)|pbf\.(save|delete)|finance\.(saveJurnal|payHutangPbf|transferKas|lockPeriod)|piutang\.pay|billing\.(gen|genBatch|genForSelected|generate|submitProof|verify|verifyPayment|cancel|ubahNominal)|reminder\.run|discount\.(save|delete)|konsinyasi\.(settle|returnUnsold)|cabang\.(transferSend|transferReceive|transferCancel)|pemeriksaan\.(save|delete|markWaSent|waSent)|klinis\.(save|erxApprove|issueErxToken)|resep\.copySave|member\.(save|delete)|dokter\.(save|delete)|users?\.(save|delete|changeCredentials)|profil\.save|settings\.(save|saveSecret)|struk\.saveTemplate|coldchain\.log|doc\.(scanTemplate|createDraft|approve|signAndIssue|deleteDraft)|omni\.(save|updateStatus)|crm\.(save|sync|toggleOptOut|blastWa|optOut)|notif\.processQueue|audit\.saveChecklist|sync\.saveSharedState|db\.auditAndRepair|backup\.driveSnapshot|system\.(factoryReset|drainQueue|seedStarterCatalog|setupTriggers)|migrasi\.run)$/i;
    const _previewAllowedAuthPublicRe = /^(?:auth\.(?:login|logout|me|check|ping|erxLinkPreview|erxSubmitDoctor)|public\.trackOrder)$/i;
    const _isPreviewSubCallWrite = (c) => {
      if (!c || typeof c !== 'object') return false;
      const subAct = String(c.action || '').trim();
      if (subAct && _previewAllowedAuthPublicRe.test(subAct)) return false;
      if (c.isWrite || (c.opts && c.opts.isWrite)) return true;
      if (!subAct) return false;
      return _previewWriteActionRe.test(subAct) || !_isReadOnlyBatchAction(subAct, c.opts || c);
    };
    const _isPreviewBlockedCall = (o.isWrite || _previewWriteActionRe.test(actName)) ||
      (actName.toLowerCase() === 'batch' && Array.isArray(data && data.calls) && data.calls.some(_isPreviewSubCallWrite));
    if (
      _isLocalBackupPreviewActive() &&
      !o.allowInBackupPreview &&
      !_previewAllowedAuthPublicRe.test(actName) &&
      _isPreviewBlockedCall
    ) {
      const prevErr = new Error('Mode Pratinjau Backup Lokal hanya dapat dibaca (read-only). Klik "Keluar Pratinjau & Muat Data Live" untuk menyimpan data.');
      prevErr.statusCode = 403;
      prevErr.code = 403;
      prevErr.isPreviewBlocked = true;
      throw prevErr;
    }

    const ses = getSession();
    const token = o.token !== undefined ? o.token : (ses && ses.token ? ses.token : '');
    const defBr = (global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01';
    const isOwnerSes = Boolean(ses && ses.user && ses.user.role === 'Pemilik');
    const explicitDataCab = (isOwnerSes && data && data.cabang_id !== undefined && data.cabang_id !== '')
      ? String(data.cabang_id).trim()
      : '';
    const cabang = o.cabang_id !== undefined
      ? o.cabang_id
      : (explicitDataCab || (ses && (ses.cabang_id || (ses.user && ses.user.cabang_id))) || defBr);

    if (isDemoMode()) {
      if (!global.ONSDemoEngine && typeof global._ensureDemoEngineLoaded === 'function') {
        await global._ensureDemoEngineLoaded();
      }
      if (!global.ONSDemoEngine) {
        throw new Error('Modul Demo Sandbox belum tersedia.');
      }
      const payloadUser = ses && ses.user ? {
        uid: ses.user.id_user,
        nama: ses.user.nama_lengkap,
        role: ses.user.role,
        sipa: ses.user.no_sipa,
        branch: cabang
      } : null;
      const demoRes = await global.ONSDemoEngine.handleAction(action, data || {}, payloadUser);
      if (o.isWrite) {
        bumpClientEpoch();
        if (global.ONSStore && typeof global.ONSStore.invalidateStockIndex === 'function') {
          global.ONSStore.invalidateStockIndex();
        }
      }
      return demoRes;
    }

    const callScopeTag = _getCacheScopeTag();
    const callAuthEpoch = _sessionAuthEpoch;
    const callGen = _cacheGen;
    const callEpoch = _writeEpoch;
    const hadTokenAtStart = Boolean(token);
    const inflightScope = _hashStr(callScopeTag);
    const reqKey = (!o.isWrite && !o._fresh && !o.sesudah)
      ? (
          inflightScope
          + ':ae' + callAuthEpoch
          + ':e' + callEpoch
          + ':g' + callGen
          + ':fr' + (o.fullResponse ? 1 : 0)
          + ':bp' + (o.allowInBackupPreview ? 1 : 0)
          + ':otk' + _hashStr(String(o.token || ''))
          + ':tk' + _hashStr(String(token || ''))
          + ':cb' + _hashStr(String(cabang || ''))
          + ':' + action
          + ':' + JSON.stringify(data || {})
        )
      : null;
    if (reqKey && _inflight.has(reqKey)) {
      const existingEntry = _inflight.get(reqKey);
      if (typeof o.onRenewedToken === 'function' && existingEntry && Array.isArray(existingEntry.subscribers)) {
        existingEntry.subscribers.push(o.onRenewedToken);
      }
      return existingEntry.promise;
    }

    const subscribers = [];
    if (typeof o.onRenewedToken === 'function') {
      subscribers.push(o.onRenewedToken);
    }
    const notifySubscribers = (newTok) => {
      if (!newTok) return;
      const list = subscribers.slice();
      for (let i = 0; i < list.length; i++) {
        try { list[i](newTok); } catch (_) {}
      }
    };
    const inflightEntry = { promise: null, subscribers };

    const execFetch = async () => {
      const reqId = o.requestId || (o.isWrite ? ('REQ-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6)) : '');
      const payloadData = o._fresh ? Object.assign({}, data || {}, { _fresh: true }) : (data || {});
      const bodyPayload = {
        action: action,
        token: token,
        cabang_id: cabang,
        request_id: reqId,
        data: payloadData
      };
      if (action === 'batch' && payloadData && Array.isArray(payloadData.calls)) {
        bodyPayload.calls = payloadData.calls;
      }
      if (Array.isArray(o.sesudah) && o.sesudah.length) {
        bodyPayload._sesudah = o.sesudah.slice(0, 6);
      }
      const maxAttempts = o.isWrite ? 1 : 2;
      let lastErr = null;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const t0 = performance.now();
          // WAJIB text/plain;charset=utf-8 untuk bebas CORS preflight ke GAS Web App!
          const reqTimeoutMs = Number(o.timeoutMs) > 0 ? Number(o.timeoutMs) : (o.isWrite ? 45000 : 18000);
          const resp = await _fetchWithTimeout(global.ONS_CONFIG.GAS_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(bodyPayload),
            redirect: 'follow'
          }, reqTimeoutMs);

          let json;
          try {
            json = await resp.json();
          } catch (parseErr) {
            if (!(parseErr instanceof SyntaxError)) throw parseErr;
            const httpErr = new Error(
              resp && !resp.ok
                ? `Server mengembalikan respons HTTP ${resp.status || 500} (bukan JSON). Coba lagi beberapa saat.`
                : 'Respons server bukan format JSON yang valid (kemungkinan batas kuota atau halaman error HTML GAS).'
            );
            httpErr.code = (resp && resp.status) ? resp.status : 500;
            httpErr.statusCode = httpErr.code;
            throw httpErr;
          }
          if (resp && !resp.ok && (!json || json.ok === undefined)) {
            const httpErr = new Error((json && json.error) || `Server mengembalikan error HTTP ${resp.status || 500}.`);
            httpErr.code = (resp && resp.status) ? resp.status : 500;
            httpErr.statusCode = httpErr.code;
            throw httpErr;
          }
          _lastLatencyMs = Math.round(performance.now() - t0);
          const doc = typeof document !== 'undefined' ? document : (global.document || null);
          const badge = doc && typeof doc.getElementById === 'function' ? doc.getElementById('apiLatencyBadge') : null;
          if (badge) {
            const verStr = (global.ONS_CONFIG && global.ONS_CONFIG.APP_VERSION) ? ('v' + global.ONS_CONFIG.APP_VERSION) : 'v18.201.0';
            const hitTag = json.meta && json.meta.cached ? ' • CACHE' : (json.meta && json.meta.l1_hits ? (' • L1×' + json.meta.l1_hits) : '');
            badge.textContent = verStr + ' • ' + _lastLatencyMs + 'ms' + hitTag;
          }

          if (!json.ok) {
            if (json.code === 401 && action !== 'auth.login' && hadTokenAtStart && _sessionAuthEpoch === callAuthEpoch) {
              const curSes401 = getSession();
              const lockedSes401 = (global._isScreenLocked && typeof global._getLockedOfflineScope === 'function')
                ? global._getLockedOfflineScope()
                : null;
              if ((curSes401 && curSes401.token === token) || (lockedSes401 && lockedSes401.token === token)) {
                _handleUnauthorized();
              }
            }
            const apiErr = new Error(json.error || 'Terjadi kesalahan pada server GAS.');
            apiErr.code = json.code || 500;
            throw apiErr;
          }

          if (reqKey && _inflight.get(reqKey) === inflightEntry) {
            _inflight.delete(reqKey);
          }

          const postSes = getSession();
          const postScopeTag = _getCacheScopeTag();
          const sameAuthEpoch = _sessionAuthEpoch === callAuthEpoch;
          const sameAuthScope = !hadTokenAtStart || (Boolean(postSes && postSes.token) && postScopeTag === callScopeTag && sameAuthEpoch);
          if (json.meta && json.meta.token_baru && hadTokenAtStart) {
            try {
              const newTok = String(json.meta.token_baru || '');
              if (newTok) {
                if (sameAuthScope && !global._isScreenLocked && postSes) {
                  const tokenBelongsToEpoch = postSes.token === token || (sameAuthEpoch && _sessionTokens.has(String(token)));
                  if (postSes.token === token) {
                    _sessionTokens.add(String(token));
                    _sessionTokens.add(newTok);
                    const renewedSes = Object.assign({}, postSes, { token: newTok });
                    _setSessionInternal(renewedSes, { _slidingRenewal: true });
                    notifySubscribers(newTok);
                  } else if (tokenBelongsToEpoch) {
                    _sessionTokens.add(String(postSes.token));
                    _sessionTokens.add(newTok);
                    notifySubscribers(postSes.token);
                  }
                } else if (o.token !== undefined && global._isScreenLocked && !postSes) {
                  const lockedSes = typeof global._getLockedOfflineScope === 'function' ? global._getLockedOfflineScope() : null;
                  if (lockedSes && (lockedSes.token === token || (sameAuthEpoch && _sessionTokens.has(String(token))))) {
                    const effLockedTok = lockedSes.token === token ? newTok : lockedSes.token;
                    _sessionTokens.add(String(effLockedTok));
                    _sessionTokens.add(newTok);
                    notifySubscribers(effLockedTok);
                  }
                }
              }
            } catch (_) {}
          }

          if (o.isWrite) {
            bumpClientEpoch();
            if (sameAuthScope && !global._isScreenLocked && typeof global._onApiWriteSuccess === 'function') {
              try { global._onApiWriteSuccess(action, data || {}, json.data); } catch (err) {
                console.warn('[ONSApi] callback error:', err);
              }
            }
          } else if (action !== 'batch' && sameAuthScope && !global._isScreenLocked && _cacheGen === callGen && _writeEpoch === callEpoch) {
            setCachedRead(action, data, json.data, callScopeTag);
          }

          if (json.sesudah && typeof json.sesudah === 'object' && sameAuthScope && !global._isScreenLocked && (o.isWrite || (_cacheGen === callGen && _writeEpoch === callEpoch))) {
            const isBackupPreview = Boolean(global.ONSStore && global.ONSStore.AppState && global.ONSStore.AppState._isLocalBackupPreview);
            Object.keys(json.sesudah).forEach((sAct) => {
              const sVal = json.sesudah[sAct];
              if (sVal === null || sVal === undefined) return;
              if (sAct === 'boot.getState' && isBackupPreview) return;
              try {
                const sParam = sAct === 'boot.getState' ? { cabang_id: cabang } : {};
                setCachedRead(sAct, sParam, sVal, postScopeTag);
                if (sAct === 'boot.getState' && typeof global.applyBootPayload === 'function') {
                  global.applyBootPayload(sVal);
                }
              } catch (err) {
                console.warn('[ONSApi] callback error:', err);
              }
            });
          }

          return o.fullResponse ? json : json.data;
        } catch (err) {
          lastErr = err;
          if (attempt < maxAttempts && (!err.code || err.code >= 500)) {
            await new Promise((res) => setTimeout(res, 350));
            continue;
          }
          throw err;
        }
      }
      throw lastErr;
    };

    const p = execFetch().finally(() => {
      if (reqKey && _inflight.get(reqKey) === inflightEntry) {
        _inflight.delete(reqKey);
      }
    });
    inflightEntry.promise = p;
    if (reqKey) _inflight.set(reqKey, inflightEntry);
    return p;
  }

  /**
   * v18.139: Penanganan 401 terpusat. Sesi dihapus DULU (setSession(null)) sehingga logoutUser →
   * logoutSession(true) tidak lagi memanggil auth.logout ke server (tanpa loop 401). logoutUser juga
   * membersihkan state user + mirror localStorage bersama agar data kasir sebelumnya tidak tertinggal.
   */
  function _handleUnauthorized() {
    const msg = 'Sesi telah berakhir atau dicabut. Silakan login ulang.';
    setSession(null);
    clearCachedReads();
    if (global._isScreenLocked && typeof global.logoutFromPinLock === 'function') {
      global.logoutFromPinLock(msg, true);
      return;
    }
    if (typeof global.logoutUser === 'function') {
      const stRef = global.ONSStore && global.ONSStore.AppState;
      // Hanya sekali per sesi: 401 paralel (batch + call lain) tidak memunculkan toast berulang.
      const hadUser = !stRef || Boolean(stRef.user);
      try { global.logoutUser(hadUser ? msg : ''); } catch (_) {}
      return;
    }
    if (typeof global.renderApp === 'function') {
      global.renderApp();
    }
  }

  const READ_ONLY_BATCH_ACTIONS = new Set([
    'ping',
    'auth.me',
    'auth.erxLinkPreview',
    'boot.getState',
    'system.metrics',
    'system.triggerStatus',
    'security.auditStatus',
    'profil.get',
    'settings.getSecretsMasked',
    'users.list',
    'audit.list',
    'audit.getChecklist',
    'obat.list',
    'stok.batches',
    'stok.mutasiList',
    'coldchain.list',
    'pos.history',
    'pos.detail',
    'pos.details',
    'pos.publicStruk',
    'public.catalog',
    'public.trackOrder',
    'public.struk',
    'kwitansi.verify',
    'pbf.list',
    'sp.list',
    'pengadaan.smartDefecta',
    'defecta.forecast',
    'cabang.stockCompare',
    'cabang.transferList',
    'pengadaan.fakturList',
    'konsinyasi.summary',
    'klinis.list',
    'member.list',
    'omni.list',
    'crm.list',
    'notif.list',
    'struk.templates',
    'dokter.list',
    'resep.copyList',
    'pemeriksaan.list',
    'finance.summary',
    'piutang.list',
    'sipnap.report',
    'billing.list',
    'billing.mine',
    'billing.eligible',
    'billing.pending',
    'billing.history',
    'billing.receipt',
    'discount.list',
    'reminder.preview',
    'doc.templates',
    'doc.list',
    'doc.pejabatList',
    'doc.verify',
    'migrasi.preview',
    'sync.getSharedState'
  ]);

  function _isReadOnlyBatchAction(act, jobOpts) {
    if (jobOpts && jobOpts.isWrite) return false;
    const a = String(act || '').trim();
    if (!a) return false;
    if (READ_ONLY_BATCH_ACTIONS.has(a)) return true;
    if (/^de\.[a-zA-Z0-9_]+ReadOnly$/.test(a)) return true;
    return false;
  }

  /**
   * Tick Batcher: Menggabungkan beberapa panggilan paralel dalam satu event-loop tick
   */
  function callBatched(action, data, opts) {
    if (isDemoMode()) return callApi(action, data, opts);
    return new Promise((resolve, reject) => {
      _batchQueue.push({ action, data, opts: opts || null, resolve, reject });
      if (!_batchScheduled) {
        _batchScheduled = true;
        queueMicrotask(async () => {
          const allJobs = _batchQueue.splice(0, _batchQueue.length);
          _batchScheduled = false;
          const MAX_BATCH_CHUNK = 15;
          const chunks = [];
          for (let ci = 0; ci < allJobs.length; ci += MAX_BATCH_CHUNK) {
            chunks.push(allJobs.slice(ci, ci + MAX_BATCH_CHUNK));
          }
          const runChunk = async (jobs) => {
            if (jobs.length === 1) {
              try { resolveChunkSingle(jobs[0]); } catch (_) {}
              return;
            }
            const batchHadToken = Boolean(getSession() && getSession().token);
            const batchScopeTag = _getCacheScopeTag();
            const batchAuthEpoch = _sessionAuthEpoch;
            const batchGen = _cacheGen;
            const batchEpoch = _writeEpoch;
            const batchHasWrite = jobs.some((j) => (j.opts && j.opts.isWrite) || !_isReadOnlyBatchAction(j.action, j.opts));
            const maxBatchTimeout = jobs.reduce((mx, j) => Math.max(mx, Number(j.opts && j.opts.timeoutMs) || 0), 0);
            try {
              const batchCallOpts = { isWrite: batchHasWrite };
              if (maxBatchTimeout > 0) batchCallOpts.timeoutMs = maxBatchTimeout;
              const batchRes = await callApi('batch', {
                calls: jobs.map((j) => {
                  const jo = j.opts || {};
                  const itemData = jo._fresh ? Object.assign({}, j.data || {}, { _fresh: true }) : (j.data || {});
                  const subCall = { action: j.action, data: itemData };
                  if (jo.cabang_id !== undefined) subCall.cabang_id = jo.cabang_id;
                  if (jo.requestId) subCall.request_id = jo.requestId;
                  if (jo.token !== undefined) subCall.token = jo.token;
                  return subCall;
                })
              }, batchCallOpts);
              const list = (batchRes && batchRes.calls) || [];
              const postSes = getSession();
              const sameAuthScope = !batchHadToken || (Boolean(postSes && postSes.token) && _getCacheScopeTag() === batchScopeTag && batchAuthEpoch === _sessionAuthEpoch);
              let sawUnauthorized = false;
              jobs.forEach((j, idx) => {
                const r = list[idx];
                if (r && r.ok) {
                  const isReadOnlySub = _isReadOnlyBatchAction(j.action, j.opts);
                  if (isReadOnlySub) {
                    if (!batchHasWrite && sameAuthScope && !global._isScreenLocked && _cacheGen === batchGen && _writeEpoch === batchEpoch) {
                      try { setCachedRead(j.action, j.data, r.data, batchScopeTag); } catch (_) {}
                    }
                  } else if (sameAuthScope && !global._isScreenLocked && typeof global._onApiWriteSuccess === 'function') {
                    try { global._onApiWriteSuccess(j.action, j.data || {}, r.data); } catch (err) {
                      console.warn('[ONSApi] callback error:', err);
                    }
                  }
                  j.resolve(r.data);
                } else {
                  const errCode = Number((r && r.code) || 0);
                  const errMsg = String((r && r.error) || 'Batch call failed');
                  if (j.action !== 'auth.login' && batchHadToken && batchAuthEpoch === _sessionAuthEpoch && (errCode === 401 || /sesi tidak valid|telah berakhir/i.test(errMsg))) {
                    sawUnauthorized = true;
                  }
                  const subErr = new Error(errMsg);
                  subErr.code = errCode || 500;
                  j.reject(subErr);
                }
              });
              if (sawUnauthorized && sameAuthScope && batchAuthEpoch === _sessionAuthEpoch) {
                _handleUnauthorized();
              }
            } catch (err) {
              jobs.forEach((j) => j.reject(err));
            }
          };
          const resolveChunkSingle = async (job) => {
            try { job.resolve(await callApi(job.action, job.data, job.opts)); } catch (e) { job.reject(e); }
          };
          const hasAnyWriteAcrossChunks = allJobs.some((j) => (j.opts && j.opts.isWrite) || !_isReadOnlyBatchAction(j.action, j.opts));
          if (hasAnyWriteAcrossChunks && chunks.length > 1) {
            for (let k = 0; k < chunks.length; k++) {
              await runChunk(chunks[k]);
            }
          } else {
            await Promise.all(chunks.map(runChunk));
          }
        });
      }
    });
  }

  /**
   * Offline Emergency POS Queue Manager (v18.136.0: Terikat scope user & cabang agar aman di PC kasir bersama)
   */
  const OFFLINE_Q_CORRUPT_BACKUP_KEY = 'ons_offline_queue_corrupt_backup';
  const OFFLINE_Q_LEASE_KEY = 'ons_offline_queue_flush_lease_v1';
  const OFFLINE_Q_LEASE_TTL_MS = 30000;
  let _lastCorruptQueueWarnRaw = null;

  function _readRawOfflineQueue() {
    let raw = null;
    try {
      raw = localStorage.getItem(OFFLINE_Q_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      if (raw && raw !== _lastCorruptQueueWarnRaw) {
        _lastCorruptQueueWarnRaw = raw;
        try { localStorage.setItem(OFFLINE_Q_CORRUPT_BACKUP_KEY, raw); } catch (_) {}
        try { console.warn('[ONSApi] Antrean offline corrupt; raw data dicadangkan ke ' + OFFLINE_Q_CORRUPT_BACKUP_KEY, e); } catch (_) {}
        try {
          if (typeof global.toast === 'function') {
            global.toast('Data antrean offline rusak & dicadangkan ke penyimpanan pemulihan. Periksa transaksi terakhir Anda.', 'warn');
          }
        } catch (_) {}
      }
      return [];
    }
  }

  function _hasValidOfflineSyncId(it) {
    return Boolean(it && it.offline_sync_id !== undefined && it.offline_sync_id !== null && String(it.offline_sync_id).trim() !== '');
  }

  function _missingIdQueueSig(it) {
    return String((it && it.saved_at) || '') + '|' + String((it && it.no_invoice) || '') + '|' + String((it && it.grand_total) || 0) + '|' + String((it && it._queued_uid) || '');
  }

  function _matchesCurrentOfflineScope(it) {
    if (!it || typeof it !== 'object') return false;
    if (it._unscoped_queue) return false;
    const ses = getSession() || (global._isScreenLocked && typeof global._getLockedOfflineScope === 'function' ? global._getLockedOfflineScope() : null);
    if (!ses || !ses.user) return false;
    const curUid = String(ses.user.id_user || ses.user.username || '').trim();
    const curBr = String(ses.cabang_id || (ses.user && ses.user.cabang_id) || '').trim();
    const qUid = String(it._queued_uid || '').trim();
    const qBr = String(it._queued_branch || '').trim();
    if (!qUid || qUid === '__UNSCOPED__' || !curUid || qUid !== curUid) return false;
    if (!qBr || qBr === '__UNSCOPED__' || !curBr || (curBr.toUpperCase() !== 'ALL' && qBr !== curBr)) return false;
    return true;
  }

  function getOfflineQueue(includeAll) {
    const raw = _readRawOfflineQueue();
    return includeAll ? raw : raw.filter(_matchesCurrentOfflineScope);
  }

  function pushOfflineQueue(txPayload) {
    if (_isLocalBackupPreviewActive()) {
      const prevErr = new Error('Mode Pratinjau Backup Lokal hanya dapat dibaca (read-only). Klik "Keluar Pratinjau & Muat Data Live" untuk menyimpan data.');
      prevErr.statusCode = 403;
      prevErr.code = 403;
      prevErr.isPreviewBlocked = true;
      throw prevErr;
    }
    const q = _readRawOfflineQueue();
    const sesNow = getSession();
    const qUid = String((txPayload && txPayload._queued_uid) || (sesNow && sesNow.user ? (sesNow.user.id_user || sesNow.user.username || '') : '')).trim();
    const qBr = String((txPayload && txPayload._queued_branch) || (sesNow ? (sesNow.cabang_id || (sesNow.user && sesNow.user.cabang_id) || '') : '') || ((txPayload && txPayload.cabang_id) || '')).trim();
    const isUnscoped = !qUid || !qBr;
    const item = Object.assign({
      offline_sync_id: 'OFF-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      saved_at: new Date().toISOString()
    }, txPayload, {
      _queued_uid: qUid || '__UNSCOPED__',
      _queued_branch: qBr || '__UNSCOPED__'
    });
    if (isUnscoped) item._unscoped_queue = true;
    if (Object.prototype.hasOwnProperty.call(item, 'supervisor_pin')) {
      if (item.supervisor_pin && !item.requires_supervisor_reauth) item.requires_supervisor_reauth = true;
      delete item.supervisor_pin;
    }
    q.push(item);
    _writeOfflineQueueSafe(q);
    return item;
  }

  /**
   * v18.139: Tulis antrean offline dengan aman. Bila kuota localStorage penuh, cache baca SWR
   * (ons_swr_*) dibersihkan lalu dicoba sekali lagi. Bila tetap gagal, lempar error berbahasa
   * Indonesia agar kasir TIDAK kehilangan transaksi secara diam-diam.
   */
  function _isQuotaError(e) {
    if (!e) return false;
    const nm = String(e.name || '');
    return nm === 'QuotaExceededError' || nm === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014 || /quota/i.test(String(e.message || ''));
  }

  function _writeOfflineQueueSafe(list) {
    const raw = JSON.stringify(list);
    try {
      localStorage.setItem(OFFLINE_Q_KEY, raw);
      return true;
    } catch (e1) {
      try { clearCachedReads(); } catch (_) {}
      try {
        localStorage.setItem(OFFLINE_Q_KEY, raw);
        return true;
      } catch (e2) {
        const full = _isQuotaError(e2) || _isQuotaError(e1);
        const err = new Error(full
          ? 'Penyimpanan perangkat penuh: transaksi offline TIDAK dapat disimpan. Kosongkan ruang penyimpanan browser atau sambungkan internet, lalu ulangi.'
          : 'Gagal menyimpan antrean offline di perangkat: ' + String((e2 && e2.message) || e2));
        err.code = 507;
        err.offlineStorageFull = full;
        throw err;
      }
    }
  }

  let _isFlushingOfflineQueue = false;

  function _acquireOfflineFlushLease(owner) {
    try {
      const now = Date.now();
      const raw = localStorage.getItem(OFFLINE_Q_LEASE_KEY);
      if (raw) {
        const cur = JSON.parse(raw);
        if (cur && cur.owner && cur.owner !== owner && Number(cur.expires_at || 0) > now) return false;
      }
      localStorage.setItem(OFFLINE_Q_LEASE_KEY, JSON.stringify({ owner, expires_at: now + OFFLINE_Q_LEASE_TTL_MS }));
      const verify = JSON.parse(localStorage.getItem(OFFLINE_Q_LEASE_KEY) || '{}');
      return Boolean(verify && verify.owner === owner);
    } catch (_) {
      return true;
    }
  }

  function _releaseOfflineFlushLease(owner) {
    try {
      const raw = localStorage.getItem(OFFLINE_Q_LEASE_KEY);
      if (!raw) return;
      const cur = JSON.parse(raw);
      if (cur && cur.owner === owner) localStorage.removeItem(OFFLINE_Q_LEASE_KEY);
    } catch (_) {}
  }

  async function _flushOfflineQueueCore(opts) {
    if (_isLocalBackupPreviewActive()) return { synced: 0, failed: 0, skippedPreview: true };
    if (_isFlushingOfflineQueue) return { synced: 0, failed: 0, busy: true };
    const snapshot = getOfflineQueue(false);
    const sesNow = getSession();
    if (!snapshot.length || !navigator.onLine || global._isScreenLocked || !sesNow || !sesNow.token) {
      return { synced: 0, failed: 0 };
    }
    const supPin = (opts && opts.supervisorPin) ? String(opts.supervisorPin).trim() : '';
    const isManual = Boolean(opts && (opts.manual || opts.includeExhausted));
    const flushAuthEpoch = _sessionAuthEpoch;
    const flushToken = sesNow.token;
    // v18.139: nota yang wajib otorisasi ulang supervisor TIDAK dikirim tanpa PIN supervisor —
    // tetap di antrean dan tidak menambah sync_attempts.
    const sendable = snapshot.filter((it) => {
      if (it && it.requires_supervisor_reauth && !supPin) return false;
      if (!isManual && Number((it && it.sync_attempts) || 0) >= 5) return false;
      return true;
    });
    const skippedReauth = snapshot.filter((it) => it && it.requires_supervisor_reauth && !supPin).length;
    const skippedExhausted = isManual ? 0 : snapshot.filter((it) => !(it && it.requires_supervisor_reauth && !supPin) && Number((it && it.sync_attempts) || 0) >= 5).length;
    if (!sendable.length) {
      return { synced: 0, failed: 0, skipped_reauth: skippedReauth, skipped_exhausted: skippedExhausted };
    }
    const validSendable = [];
    const sentMissingSigs = new Map();
    sendable.forEach((it) => {
      if (_hasValidOfflineSyncId(it)) validSendable.push(it);
      else {
        const sig = _missingIdQueueSig(it);
        sentMissingSigs.set(sig, (sentMissingSigs.get(sig) || 0) + 1);
      }
    });
    const snapshotIds = new Set(validSendable.map((it) => String(it.offline_sync_id)));
    _isFlushingOfflineQueue = true;
    try {
      const okIds = new Set();
      const failedMap = {};
      if (validSendable.length > 0) {
        const sendItems = validSendable.map((it) => {
          if (it && it.requires_supervisor_reauth && supPin) {
            return Object.assign({}, it, { supervisor_pin: supPin });
          }
          return it;
        });
        const branches = Array.from(new Set(sendItems.map((it) => String((it && it._queued_branch) || '').trim()).filter(Boolean)));
        const flushCallOpts = { isWrite: true, token: flushToken };
        if (branches.length === 1) flushCallOpts.cabang_id = branches[0];
        const res = await callApi('pos.syncOfflineQueue', { items: sendItems }, flushCallOpts);
        const postFlushSes = getSession();
        if (_sessionAuthEpoch !== flushAuthEpoch || !postFlushSes || postFlushSes.token !== flushToken) {
          return { synced: 0, failed: 0, skipped_auth_changed: true, skipped_reauth: skippedReauth, skipped_exhausted: skippedExhausted };
        }
        // CRITICAL FIX: server mengembalikan hasil PER NOTA ({ synced: [{ offline_sync_id, ok, error }] }) tanpa throw bila 1 nota gagal.
        // Hanya nota ok:true yang boleh dihapus dari antrean; nota yang ditolak (stok kurang, PIN APJ, dll) TETAP disimpan + diberi catatan error.
        const results = Array.isArray(res && res.synced) ? res.synced : [];
        results.forEach((r) => {
          if (!r || r.offline_sync_id === undefined || r.offline_sync_id === null || String(r.offline_sync_id).trim() === '') return;
          const id = String(r.offline_sync_id);
          if (r.ok) okIds.add(id);
          else failedMap[id] = String(r.error || 'Ditolak server');
        });
      }
      const nowIso = new Date().toISOString();
      const remainingQ = [];
      const errors = [];
      _readRawOfflineQueue().forEach((it) => {
        if (!_hasValidOfflineSyncId(it)) {
          const sig = _missingIdQueueSig(it);
          const rem = sentMissingSigs.get(sig) || 0;
          if (rem > 0) {
            sentMissingSigs.set(sig, rem - 1);
            const missingErr = 'ID sinkronisasi offline hilang (offline_sync_id tidak tersedia)';
            it.sync_error = missingErr;
            it.sync_attempts = Number(it.sync_attempts || 0) + 1;
            it.last_sync_at = nowIso;
            errors.push({ offline_sync_id: '', error: missingErr });
          }
          remainingQ.push(it);
          return;
        }
        const id = String(it.offline_sync_id);
        if (!snapshotIds.has(id)) {
          remainingQ.push(it);
          return;
        }
        if (okIds.has(id)) return;
        const errMsg = Object.prototype.hasOwnProperty.call(failedMap, id)
          ? failedMap[id]
          : 'Server tidak mengembalikan status sinkronisasi untuk nota ini';
        it.sync_error = errMsg;
        it.sync_attempts = Number(it.sync_attempts || 0) + 1;
        it.last_sync_at = nowIso;
        errors.push({ offline_sync_id: id, error: errMsg });
        remainingQ.push(it);
      });
      try { _writeOfflineQueueSafe(remainingQ); } catch (wErr) {
        return { synced: okIds.size, failed: 0, error: wErr.message, skipped_reauth: skippedReauth, skipped_exhausted: skippedExhausted };
      }
      return { synced: okIds.size, failed: errors.length, errors, skipped_reauth: skippedReauth, skipped_exhausted: skippedExhausted };
    } catch (e) {
      return { synced: 0, failed: 0, error: e.message };
    } finally {
      _isFlushingOfflineQueue = false;
    }
  }

  async function flushOfflineQueue(opts) {
    if (_isLocalBackupPreviewActive()) return { synced: 0, failed: 0, skippedPreview: true };
    if (_isFlushingOfflineQueue) return { synced: 0, failed: 0, busy: true };
    if (typeof navigator !== 'undefined' && navigator && navigator.locks && typeof navigator.locks.request === 'function') {
      return navigator.locks.request('ons_offline_queue_flush_v1', { ifAvailable: true }, async (lock) => {
        if (!lock) return { synced: 0, failed: 0, busy: true };
        return _flushOfflineQueueCore(opts);
      });
    }
    const leaseOwner = 'tab-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    if (!_acquireOfflineFlushLease(leaseOwner)) return { synced: 0, failed: 0, busy: true };
    try {
      return await _flushOfflineQueueCore(opts);
    } finally {
      _releaseOfflineFlushLease(leaseOwner);
    }
  }

  function discardOfflineQueueItem(offlineSyncId) {
    if (_isLocalBackupPreviewActive()) return 0;
    const id = String(offlineSyncId || '');
    const q = _readRawOfflineQueue();
    const next = q.filter((it) => String(it.offline_sync_id) !== id);
    _writeOfflineQueueSafe(next);
    return q.length - next.length;
  }

  function _idbDeletePrefixes(prefixes) {
    if (!Array.isArray(prefixes) || !prefixes.length) return Promise.resolve();
    return _openSwrIdb().then((db) => {
      if (!db) return;
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        const curReq = store.openCursor();
        curReq.onsuccess = (ev) => {
          const cur = ev.target.result;
          if (!cur) return;
          const k = String(cur.key || '');
          if (prefixes.some((p) => k.indexOf(p) === 0)) cur.delete();
          cur.continue();
        };
      } catch (e) {}
    });
  }

  function clearCachedReads(actionFilter) {
    _cacheGen++;
    const filterList = actionFilter
      ? (Array.isArray(actionFilter) ? actionFilter : [actionFilter])
          .map((a) => String(a || '').trim())
          .filter(Boolean)
      : null;
    const swrPrefixes = filterList && filterList.length
      ? filterList.reduce((acc, a) => {
          acc.push('ons_swr_' + a + '_');
          if (a === 'boot.getState') acc.push('ons_swr_boot_lite_');
          return acc;
        }, [])
      : null;
    try {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (swrPrefixes) {
          if (swrPrefixes.some((p) => k.indexOf(p) === 0)) toRemove.push(k);
        } else if (k.indexOf('ons_swr_') === 0 || k.indexOf('ons_pub_receipt_') === 0) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch (e) {}
    try {
      if (typeof sessionStorage !== 'undefined') {
        const sRemove = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (!k) continue;
          if (swrPrefixes) {
            if (swrPrefixes.some((p) => k.indexOf(p) === 0)) sRemove.push(k);
          } else if (k.indexOf('ons_pub_receipt_') === 0 || k.indexOf('ons_swr_') === 0) {
            sRemove.push(k);
          }
        }
        sRemove.forEach((k) => sessionStorage.removeItem(k));
      }
    } catch (e) {}
    if (swrPrefixes) {
      _idbDeletePrefixes(swrPrefixes);
    } else {
      _idbPrune(null);
    }
  }

  function logoutSession(notifyServer) {
    const ses = getSession();
    if (notifyServer && !isDemoMode() && ses && ses.token) {
      try { callApi('auth.logout', {}, { isWrite: true }).catch(() => {}); } catch (e) {}
    }
    setSession(null);
    clearCachedReads();
  }

  _purgeStaleDemoStateIfDisabled();
  try {
    const initSes = getSession();
    if (initSes && initSes.token) _sessionTokens.add(String(initSes.token));
  } catch (_) {}

  global.ONSApi = {
    isDemoFeatureEnabled,
    isDemoMode,
    setModeOverride,
    getSession,
    setSession,
    getAuthEpoch: () => _sessionAuthEpoch,
    hasAuthTokenInEpoch: (tok, epoch) => (epoch === undefined || epoch === _sessionAuthEpoch) && Boolean(tok) && _sessionTokens.has(String(tok)),
    clearCachedReads,
    logoutSession,
    callApi,
    callBatched,
    isReadOnlyBatchAction: _isReadOnlyBatchAction,
    getCachedRead,
    getCachedReadEntry,
    getCachedReadEntryAsync,
    getCachedReadBootLite,
    getCachedReadBootLiteEntry,
    setCachedRead,
    warmUpBackend,
    bumpClientEpoch,
    getWriteEpoch: () => _writeEpoch,
    getOfflineQueue,
    pushOfflineQueue,
    flushOfflineQueue,
    discardOfflineQueueItem,
    getLastLatency: () => _lastLatencyMs
  };
})(window);
