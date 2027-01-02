
/**
 * ONS Farma Enterprise v16.3 - Procurement Pro, Surat Pesanan A4, Stock Flow & Price Decision Analyzer
 * Ekstensi modular untuk Surat Pesanan (Manual + Preview/Cetak A4), Alur Obat Masuk/Keluar,
 * & Analisa Keputusan Kenaikan Harga Jual berbasis HPP & Margin.
 */
(function (global) {
  'use strict';

  const S = () => global.ONSStore;
  const API = () => global.ONSApi;
  const _PREVIEW_READONLY_MSG_SP = 'Mode Pratinjau Backup Lokal hanya dapat dibaca (read-only). Klik "Keluar Pratinjau & Muat Data Live" untuk menyimpan data.';
  function _isPreviewReadOnlySp(toastOnBlock) {
    const st = S() && S().AppState;
    if (!st || !st._isLocalBackupPreview) return false;
    if (toastOnBlock !== false && typeof global.toast === 'function') {
      global.toast(_PREVIEW_READONLY_MSG_SP, 'warn');
    }
    return true;
  }
  function _readStorageOrPreviewSp(key) {
    const st = S() && S().AppState;
    if (st && st._isLocalBackupPreview) {
      const map = st._previewBackupStorage;
      if (map && typeof map === 'object' && Object.prototype.hasOwnProperty.call(map, key) && map[key] !== null && map[key] !== undefined) {
        return String(map[key]);
      }
      return null;
    }
    try {
      const storage = global.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
      return storage && typeof storage.getItem === 'function' ? storage.getItem(key) : null;
    } catch (_) {
      return null;
    }
  }
  const _proInflightLocks = Object.create(null);
  function _canSeeCostPro() {
    return Boolean(S() && typeof S().canSeeFinancialCost === 'function' && S().canSeeFinancialCost());
  }
  function _canUpdatePricePro() {
    if (!S()) return false;
    const role = typeof S().getRole === 'function'
      ? S().getRole()
      : ((S().AppState && S().AppState.user && S().AppState.user.role) || '');
    return role === 'Pemilik' || role === 'APJ';
  }
  function withProLock(key, fn) {
    const k = String(key || 'pro');
    if (_proInflightLocks[k]) return Promise.resolve();
    _proInflightLocks[k] = true;
    try {
      return Promise.resolve(fn()).finally(() => { _proInflightLocks[k] = false; });
    } catch (e) {
      _proInflightLocks[k] = false;
      return Promise.reject(e);
    }
  }

  function _witaYmdSpFallback(offsetDays, baseDt) {
    const dt = baseDt instanceof Date ? baseDt : new Date(Date.now() + (Number(offsetDays) || 0) * 86400000);
    if (isNaN(dt.getTime())) return '';
    try {
      const parts = {};
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(dt).forEach((p) => { parts[p.type] = p.value; });
      if (parts.year && parts.month && parts.day) return `${parts.year}-${parts.month}-${parts.day}`;
    } catch (_) {}
    const w = new Date(dt.getTime() + 8 * 3600000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${w.getUTCFullYear()}-${pad(w.getUTCMonth() + 1)}-${pad(w.getUTCDate())}`;
  }

  function generateSpNumber(gol) {
    const stMod = S();
    const dYmd = (stMod && stMod.localYmd) ? stMod.localYmd(0) : _witaYmdSpFallback(0);
    const dStr = dYmd.slice(2, 10).replace(/-/g, '');
    const g = String(gol || 'REGULER').toUpperCase();
    const pfx = g === 'NARKOTIKA' ? 'SP-NARK' : (g === 'PSIKOTROPIKA' ? 'SP-PSI' : (g === 'PREKURSOR' ? 'SP-PREK' : (g === 'OOT' ? 'SP-OOT' : 'SP-REG')));
    let randNum;
    if (typeof global.crypto !== 'undefined' && typeof global.crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      global.crypto.getRandomValues(buf);
      randNum = (buf[0] % 900000) + 100000;
    } else {
      randNum = Math.floor(100000 + Math.random() * 900000);
    }
    return pfx + '/' + dStr + '/' + String(randNum);
  }

  // ==========================
  // STATE INTERNAL MODUL & QUICK PILL HELPERS
  // ==========================
  global.setSpQuickPill = (type, val) => {
    if (type === 'STATUS') {
      const nextSt = (!val || String(val).toUpperCase() === 'ALL') ? 'SEMUA' : val;
      spFilterStatus = nextSt;
      spFilterGol = 'SEMUA';
    } else if (type === 'GOL') {
      const nextGol = (!val || String(val).toUpperCase() === 'ALL') ? 'SEMUA' : val;
      spFilterGol = nextGol;
      spFilterStatus = 'SEMUA';
    } else if (type === 'DRAFT') {
      if (typeof global.openSpDraftModal === 'function') global.openSpDraftModal();
      return;
    }
    if (typeof global.playFeedback === 'function') global.playFeedback('key');
    _pruneSpSelectedIds();
    if (typeof global.renderActiveView === 'function') global.renderActiveView();
  };

  global.setSpQuickDate = (preset) => {
    const isoToday = (S() && typeof S().witaYmd === 'function')
      ? S().witaYmd(0)
      : (S() && typeof S().localYmd === 'function' ? S().localYmd(0) : _witaYmdSpFallback(0));

    if (preset === 'ALL') {
      spDateFrom = '';
      spDateTo = '';
    } else if (preset === 'TODAY') {
      spDateFrom = isoToday;
      spDateTo = isoToday;
    } else if (preset === '7D') {
      spDateFrom = (S() && typeof S().witaYmd === 'function') ? S().witaYmd(-7) : _witaYmdSpFallback(-7);
      spDateTo = isoToday;
    } else if (preset === 'MONTH') {
      spDateFrom = `${isoToday.slice(0, 7)}-01`;
      spDateTo = isoToday;
    }
    if (typeof global.playFeedback === 'function') global.playFeedback('key');
    _pruneSpSelectedIds();
    if (typeof global.renderActiveView === 'function') global.renderActiveView();
  };

  global.openSpModal = () => {
    if (typeof global.openCreateSpModal === 'function') {
      global.openCreateSpModal();
    }
  };
  const SP_DRAFTS_KEY = 'ONS_SP_DRAFTS_V1';
  const SP_PREVIEW_CONFIG_KEY = 'ONS_SP_PREVIEW_CONFIG_V1';
  const SP_PREVIEW_PRESETS_KEY = 'ONS_SP_PREVIEW_PRESETS_V1';
  const SP_PREVIEW_ACCENT_PRESETS = ['#003d99', '#0f172a', '#047857', '#1d4ed8', '#6d28d9'];
  let spFilterStatus = 'SEMUA';
  let spFilterPbf = '';
  let spFilterGol = 'SEMUA';
  let spPreviewRangkap = 0;
  let spPreviewHideKop = false;
  let spPaperSize = 'A4';
  let spViewMode = 'PESANAN';
  let spSearchQ = '';
  let spDateFrom = '';
  let spDateTo = '';
  let spSelectedIds = new Set();
  let spPreviewShowPrice = true;
  let spPreviewEditOpen = false;
  let spPreviewDraftSpId = '';
  let spPreviewDraftCfg = null;
  let spPreviewDirty = false;
  let spSelectedPresetId = '';
  let spSearchRestoreSel = null;
  let spCreatePreviewOpen = true;
  let spCreateMobileTab = 'FORM'; // 'FORM' | 'PREVIEW'
  let spPreviewBatchIds = [];
  let spPreviewZoom = 'FIT'; // 'FIT' | '75' | '100' | '125'
  const _spInlineTokenWarned = new Set();

  const SP_SUPPLIER_EXTRA_KEY = 'ONS_SUPPLIER_EXTRA_V1';
  const SP_REGULATED_GOLS = new Set(['NARKOTIKA', 'PSIKOTROPIKA', 'PREKURSOR', 'OOT']);

  function _isRegulatedSpGolPro(gol) {
    return SP_REGULATED_GOLS.has(String(gol || '').trim().toUpperCase());
  }

  function _spTerbilang(num) {
    const raw = Number(num);
    if (!Number.isFinite(raw)) return 'nol';
    const abs = Math.abs(Math.floor(raw));
    const satuan = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
    const cvt = (x) => {
      if (x < 12) return satuan[x];
      if (x < 20) return cvt(x - 10) + ' belas';
      if (x < 100) return cvt(Math.floor(x / 10)) + ' puluh' + (x % 10 ? ' ' + cvt(x % 10) : '');
      if (x < 200) return 'seratus' + (x % 100 ? ' ' + cvt(x - 100) : '');
      if (x < 1000) return cvt(Math.floor(x / 100)) + ' ratus' + (x % 100 ? ' ' + cvt(x % 100) : '');
      if (x < 2000) return 'seribu' + (x % 1000 ? ' ' + cvt(x - 1000) : '');
      if (x < 1000000) return cvt(Math.floor(x / 1000)) + ' ribu' + (x % 1000 ? ' ' + cvt(x % 1000) : '');
      if (x < 1000000000) return cvt(Math.floor(x / 1000000)) + ' juta' + (x % 1000000 ? ' ' + cvt(x % 1000000) : '');
      if (x < 1000000000000) return cvt(Math.floor(x / 1000000000)) + ' miliar' + (x % 1000000000 ? ' ' + cvt(x % 1000000000) : '');
      return cvt(Math.floor(x / 1000000000000)) + ' triliun' + (x % 1000000000000 ? ' ' + cvt(x % 1000000000000) : '');
    };
    const words = abs === 0 ? 'nol' : cvt(abs).replace(/\s+/g, ' ').trim();
    return raw < 0 && abs > 0 ? 'minus ' + words : words;
  }

  function _resolveSpPbfExtra(pbf, sp) {
    const st = (typeof S === 'function' && S() && S().AppState) ? S().AppState : {};
    let lsMap = {};
    try {
      const raw = _readStorageOrPreviewSp(SP_SUPPLIER_EXTRA_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object' && !Array.isArray(p)) lsMap = p;
      }
    } catch (_) {}
    const cloudMap = (st && st.sharedSync && st.sharedSync.extra_master_meta && st.sharedSync.extra_master_meta[SP_SUPPLIER_EXTRA_KEY] && typeof st.sharedSync.extra_master_meta[SP_SUPPLIER_EXTRA_KEY] === 'object')
      ? st.sharedSync.extra_master_meta[SP_SUPPLIER_EXTRA_KEY]
      : {};
    const merged = Object.assign({}, lsMap, cloudMap);
    const idKey = String((pbf && pbf.id_pbf) || (sp && sp.id_pbf) || '').trim();
    const nmRaw = String((pbf && pbf.nama_pbf) || (sp && sp.nama_pbf) || '').trim();
    const nmKey = nmRaw ? ('NAME::' + nmRaw.toLowerCase()) : '';
    const exRec = Object.assign({}, nmKey && merged[nmKey] && merged[nmKey].__deleted !== true ? merged[nmKey] : {}, idKey && merged[idKey] && merged[idKey].__deleted !== true ? merged[idKey] : {});
    const rawCdob = String((pbf && pbf.kode_cdob) || '').trim();
    const cdob = (rawCdob && rawCdob !== 'CDOB-PBF-') ? rawCdob : '-';
    const alamat = String((sp && (sp.alamat_pbf || sp.alamat)) || (pbf && (pbf.alamat_pbf || pbf.alamat)) || exRec.alamat || '').trim();
    return {
      alamat,
      cdob,
      npwp: String((pbf && pbf.npwp_pbf) || '').trim(),
      wa: String((pbf && pbf.kontak_wa) || (sp && sp.kontak_wa) || '').trim(),
      email: String((pbf && pbf.email_pbf) || '').trim()
    };
  }

  function _collectRegulatedSpGolsPro(input, outSet) {
    if (!input) return;
    if (Array.isArray(input)) {
      input.forEach((x) => _collectRegulatedSpGolsPro(x, outSet));
      return;
    }
    if (typeof input === 'object') {
      const hdrGol = String(input.golongan_sp || input.jenis_sp || '').trim().toUpperCase();
      if (_isRegulatedSpGolPro(hdrGol)) outSet.add(hdrGol);
      const items = parseSpItems(input);
      const st = (typeof S === 'function' && S() && S().AppState) ? S().AppState : {};
      const master = Array.isArray(st.masterObat) ? st.masterObat : [];
      const resolver = typeof global.resolveObatJenisSp === 'function' ? global.resolveObatJenisSp : null;
      items.forEach((it) => {
        if (!it) return;
        const o = it.id_obat ? master.find((m) => m.id_obat === it.id_obat) : null;
        const g = o && resolver
          ? resolver(o)
          : (resolver ? resolver(it) : (it.jenis_sp || it.golongan_bpom || ''));
        const gUp = String(g || '').trim().toUpperCase();
        if (_isRegulatedSpGolPro(gUp)) outSet.add(gUp);
      });
      return;
    }
    const gStr = String(input || '').trim().toUpperCase();
    if (_isRegulatedSpGolPro(gStr)) outSet.add(gStr);
  }

  async function _promptSupervisorPinForSpPro(golOrSpOrList, actionLabel) {
    const st = S() && S().AppState;
    const role = (S() && typeof S().getRole === 'function')
      ? S().getRole()
      : ((st && st.user && st.user.role) || '');
    if (!role || role === 'Pemilik' || role === 'APJ') return '';
    const regSet = new Set();
    _collectRegulatedSpGolsPro(golOrSpOrList, regSet);
    const regFound = Array.from(regSet);
    if (!regFound.length) return '';
    if (typeof window.onsPromptDialog !== 'function') {
      global.toast('Dialog otorisasi PIN Supervisor tidak tersedia. Aksi SP golongan khusus (' + regFound.join(', ') + ') diblokir.', 'warn');
      return null;
    }
    const isDemo = Boolean(API() && typeof API().isDemoMode === 'function' && API().isDemoMode());
    const pinAns = await window.onsPromptDialog({
      tone: 'primary',
      title: 'Otorisasi PIN Supervisor (SP Khusus)',
      message: `${S().esc(actionLabel || 'Mengelola')} Surat Pesanan golongan <b>${S().esc(regFound.join(', '))}</b> atas peran <b>${S().esc(role)}</b> memerlukan PIN Supervisor (APJ / Pemilik).${isDemo ? ' <span class="text-blue-600 font-semibold">(Demo PIN: 123456)</span>' : ''}`,
      defaultValue: '',
      placeholder: isDemo ? 'PIN 6 digit (Demo: 123456)' : 'Masukkan PIN Supervisor / APJ',
      inputType: 'password',
      inputMode: 'numeric',
      maxLength: 12,
      confirmText: 'Verifikasi & Lanjutkan',
      cancelText: 'Batal'
    });
    const cleanPin = String(pinAns || '').trim();
    if (!cleanPin) {
      global.toast('Aksi SP golongan khusus (' + regFound.join(', ') + ') dibatalkan karena PIN Supervisor belum diisi.', 'warn');
      return null;
    }
    return cleanPin;
  }

  function _buildSpDraftVirtualObj() {
    const st = S().AppState || {};
    const pbfs = st.supplierPbf || [];
    const pbf = pbfs.find((p) => p.id_pbf === spDraftPbfId || p.nama_pbf === spDraftPbfId) || {};
    const pbfMeta = _resolveSpPbfExtra(pbf, null);
    const existingSp = spEditingId ? (st.suratPesanan || []).find((x) => x.id_sp === spEditingId) : null;
    const estTotal = spDraftItems.reduce((s, x) => {
      const q = Math.max(0, Number(x.qty || 0));
      const h = Math.max(0, Number(x.hpp_terakhir !== undefined ? x.hpp_terakhir : (x.hpp_unit || 0)));
      return s + (Number.isFinite(q) && Number.isFinite(h) ? q * h : 0);
    }, 0);
    return {
      id_sp: spEditingId || 'DRAFT-LIVE',
      no_sp: String(spDraftNoSp || '').trim() || '(Otomatis Saat Simpan)',
      tanggal: spDraftTanggal || (S().localYmd ? S().localYmd(0) : _witaYmdSpFallback(0)),
      id_pbf: pbf.id_pbf || spDraftPbfId || '',
      nama_pbf: pbf.nama_pbf || (spDraftPbfId ? spDraftPbfId : 'Belum Memilih Supplier PBF'),
      alamat_pbf: spDraftAlamatPbf || pbfMeta.alamat || '',
      golongan_sp: spDraftGol || 'REGULER',
      metode_pembayaran: spDraftPayMethod || 'KREDIT',
      tgl_jatuh_tempo: spDraftPayMethod === 'TUNAI' ? '' : (spDraftDueDate || ''),
      status_sp: (existingSp && existingSp.status_sp) || 'DRAFT_PREVIEW',
      dibuat_oleh: String(spDraftPemesan || '').trim(),
      catatan: String(spDraftCatatan || '').trim(),
      estimasi_total: Math.round(estTotal),
      items: spDraftItems.slice(),
      preview_override_json: (existingSp && existingSp.preview_override_json) || ''
    };
  }

  function _getSpZoomTransformStyle(paperSize) {
    const z = String(spPreviewZoom || 'FIT').toUpperCase();
    if (z === 'FIT') return '';
    const pct = Math.max(50, Math.min(150, Number(z) || 100));
    const scale = pct / 100;
    const baseW = String(paperSize || 'A4').toUpperCase() === 'A5' ? 560 : 794;
    if (pct === 100) return `width:${baseW}px;max-width:${baseW}px;margin:0 auto;`;
    return `width:${baseW}px;max-width:${baseW}px;transform:scale(${scale});transform-origin:top left;margin:0;`;
  }

  function _syncSpZoomSpacer() {
    if (typeof document === 'undefined') return;
    const zoomBox = document.getElementById('spPreviewZoomBox');
    if (!zoomBox || !zoomBox.style) return;
    const z = String(spPreviewZoom || 'FIT').toUpperCase();
    if (z === 'FIT' || Number(z) === 100) {
      zoomBox.style.marginBottom = '';
      zoomBox.style.marginRight = '';
      return;
    }
    const pct = Math.max(50, Math.min(150, Number(z) || 100));
    const scale = pct / 100;
    const rawH = Number(zoomBox.scrollHeight || zoomBox.offsetHeight || 0);
    const rawW = Number(zoomBox.scrollWidth || zoomBox.offsetWidth || 0);
    zoomBox.style.marginBottom = rawH > 0 ? `${Math.round(rawH * (scale - 1))}px` : '';
    zoomBox.style.marginRight = (scale > 1 && rawW > 0) ? `${Math.round(rawW * (scale - 1))}px` : '';
  }

  function _buildSpDocSequenceHtml(sp, cfg, extraOpt) {
    const gol = String((sp && sp.golongan_sp) || 'REGULER').toUpperCase();
    const isNarc = gol === 'NARKOTIKA';
    const rReq = Number(cfg && cfg.rangkap || 0);
    const optClean = Object.assign({}, cfg, extraOpt || {});
    if (isNarc && rReq === 0) {
      return [1, 2, 3, 4].map((rIdx) => {
        const isPrint = Boolean(optClean._forPrint);
        const sep = rIdx < 4
          ? (isPrint ? 'page-break-after:always;' : 'margin-bottom:20px;')
          : '';
        const labelBar = isPrint
          ? ''
          : `<div class="ons-sp-page-chip">Lembar ${rIdx} dari 4 &bull; ${rIdx === 1 ? 'Asli PBF' : (rIdx === 2 ? 'Arsip Dinkes' : (rIdx === 3 ? 'Arsip BBPOM' : 'Arsip Apotek'))}</div>`;
        const sheetOpt = Object.assign({}, optClean, { _isFirstSheet: rIdx === 1 });
        return `<div class="ons-sp-page-block" style="${sep}">${labelBar}${buildSpA4DocumentHtml(sp, cfg.show_price, rIdx, cfg.hide_kop, cfg.paper_size, sheetOpt)}</div>`;
      }).join('');
    }
    return buildSpA4DocumentHtml(sp, cfg.show_price, rReq || 1, cfg.hide_kop, cfg.paper_size, Object.assign({}, optClean, { _isFirstSheet: true }));
  }

  function getSpPreviewDefaultConfig() {
    return {
      show_price: true,
      hide_kop: false,
      paper_size: 'A4',
      rangkap: 0,
      show_zat_aktif: true,
      show_qr: true,
      font_scale: 'normal',
      accent_color: '#003d99',
      kop_title: '',
      kop_address: '',
      kop_badge_sub: 'Format Regulasi CDOB / BPOM',
      banner_label: '',
      doc_title: '',
      signer_intro: 'Yang bertanda tangan di bawah ini:',
      signer_name: '',
      signer_sipa: '',
      signer_stra: '',
      signer_role_label: 'Apoteker Penanggung Jawab (APJ)',
      recipient_heading: 'Mengajukan Pesanan Kepada:',
      body_intro: 'Agar dikirimkan sediaan farmasi / alat kesehatan untuk keperluan pelayanan kefarmasian di apotek sebagai berikut:',
      footer_note_default: '',
      closing_text: '',
      signature_city: '',
      signature_heading: 'Pemesan / Apoteker Penanggung Jawab,',
      custom_extra_note: '',
      updated_at: '',
      updated_by: '',
      saved_version: 0
    };
  }

  function sanitizeSpPreviewDraftObj(raw) {
    const def = getSpPreviewDefaultConfig();
    if (!raw || typeof raw !== 'object') return def;
    const cleanText = (v, maxLen) => String(v === undefined || v === null ? '' : v).replace(/\r/g, '').trim().slice(0, maxLen || 600);
    const col = String(raw.accent_color || '').trim();
    const validColor = /^#[0-9a-fA-F]{6}$/.test(col) ? col : def.accent_color;
    const paper = String(raw.paper_size || '').toUpperCase() === 'A5' ? 'A5' : 'A4';
    const scale = ['compact', 'normal', 'large'].includes(String(raw.font_scale || '').toLowerCase())
      ? String(raw.font_scale).toLowerCase() : 'normal';
    const rVal = Number(raw.rangkap);
    return {
      show_price: raw.show_price !== undefined ? Boolean(raw.show_price) : def.show_price,
      hide_kop: raw.hide_kop !== undefined ? Boolean(raw.hide_kop) : def.hide_kop,
      paper_size: paper,
      rangkap: (Number.isFinite(rVal) && rVal >= 0 && rVal <= 4) ? Math.floor(rVal) : 0,
      show_zat_aktif: raw.show_zat_aktif !== undefined ? Boolean(raw.show_zat_aktif) : def.show_zat_aktif,
      show_qr: raw.show_qr !== undefined ? Boolean(raw.show_qr) : def.show_qr,
      font_scale: scale,
      accent_color: validColor,
      kop_title: cleanText(raw.kop_title, 200),
      kop_address: cleanText(raw.kop_address, 300),
      kop_badge_sub: raw.kop_badge_sub !== undefined ? cleanText(raw.kop_badge_sub, 120) : def.kop_badge_sub,
      banner_label: cleanText(raw.banner_label, 180),
      doc_title: cleanText(raw.doc_title, 200),
      signer_intro: raw.signer_intro !== undefined ? cleanText(raw.signer_intro, 200) : def.signer_intro,
      signer_name: cleanText(raw.signer_name, 140),
      signer_sipa: cleanText(raw.signer_sipa, 120),
      signer_stra: cleanText(raw.signer_stra, 120),
      signer_role_label: raw.signer_role_label !== undefined ? cleanText(raw.signer_role_label, 140) : def.signer_role_label,
      recipient_heading: raw.recipient_heading !== undefined ? cleanText(raw.recipient_heading, 140) : def.recipient_heading,
      body_intro: raw.body_intro !== undefined ? cleanText(raw.body_intro, 400) : def.body_intro,
      footer_note_default: cleanText(raw.footer_note_default, 600),
      closing_text: cleanText(raw.closing_text, 600),
      signature_city: cleanText(raw.signature_city, 100),
      signature_heading: raw.signature_heading !== undefined ? cleanText(raw.signature_heading, 160) : def.signature_heading,
      custom_extra_note: cleanText(raw.custom_extra_note, 600),
      updated_at: cleanText(raw.updated_at, 60),
      updated_by: cleanText(raw.updated_by, 120),
      saved_version: Math.max(0, Number(raw.saved_version || 0))
    };
  }

  function readLocalSpPreviewConfigRaw() {
    try {
      const raw = _readStorageOrPreviewSp(SP_PREVIEW_CONFIG_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : null;
    } catch (_) { return null; }
  }

  function writeLocalSpPreviewConfigRaw(obj) {
    if (_isPreviewReadOnlySp(false)) return false;
    try {
      if (global.localStorage) {
        global.localStorage.setItem(SP_PREVIEW_CONFIG_KEY, JSON.stringify(obj || {}));
        return true;
      }
    } catch (_) {}
    return false;
  }

  function _getActiveNonAllBranchesProPreview(st) {
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const raw = (S() && typeof S().getActiveBranches === 'function')
      ? (S().getActiveBranches() || [])
      : ((st && Array.isArray(st.branchesList)) ? st.branchesList : []);
    const out = [];
    (Array.isArray(raw) ? raw : []).forEach((b) => {
      const c = String(b || '').trim();
      if (c && c.toUpperCase() !== 'ALL' && !out.includes(c)) out.push(c);
    });
    return out.length ? out : [defBr];
  }

  function _resolveSpPreviewSyncBranches(st) {
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const curCab = String((st && st.cabangId) || '').trim();
    const isAll = !curCab || curCab.toUpperCase() === 'ALL';
    const sess = API() && typeof API().getSession === 'function' ? API().getSession() : null;
    const role = String(((st && st.user && st.user.role) || (sess && sess.user && sess.user.role) || '')).trim();
    const isOwner = role === 'Pemilik';
    const authCab = isAll ? defBr : curCab;
    const targets = [authCab];
    if (isOwner) {
      if (!targets.includes(defBr)) targets.push(defBr);
      _getActiveNonAllBranchesProPreview(st).forEach((b) => {
        if (!targets.includes(b)) targets.push(b);
      });
      const byBr = st && st.sharedSync && st.sharedSync.sp_preview_config_by_branch;
      if (byBr && typeof byBr === 'object' && !Array.isArray(byBr)) {
        Object.keys(byBr).forEach((b) => {
          const cleanB = String(b || '').trim();
          if (cleanB && cleanB.toUpperCase() !== 'ALL' && !targets.includes(cleanB)) targets.push(cleanB);
        });
      }
    }
    return targets;
  }

  function _resolveCloudSpPreviewConfigObj(st) {
    const shared = st && st.sharedSync;
    if (!shared || typeof shared !== 'object') return null;
    const curCab = String((st && st.cabangId) || '').trim();
    const isAll = curCab.toUpperCase() === 'ALL';
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const primary = (shared.sp_preview_config && typeof shared.sp_preview_config === 'object' && !Array.isArray(shared.sp_preview_config) && Object.keys(shared.sp_preview_config).length)
      ? shared.sp_preview_config
      : null;
    const byBr = (shared.sp_preview_config_by_branch && typeof shared.sp_preview_config_by_branch === 'object' && !Array.isArray(shared.sp_preview_config_by_branch))
      ? shared.sp_preview_config_by_branch
      : null;
    if (!byBr) return primary;
    if (!isAll) {
      const brObj = (curCab && byBr[curCab] && typeof byBr[curCab] === 'object' && !Array.isArray(byBr[curCab]) && Object.keys(byBr[curCab]).length)
        ? byBr[curCab]
        : null;
      if (primary && brObj) {
        return String(brObj.updated_at || '') > String(primary.updated_at || '') ? brObj : primary;
      }
      return primary || brObj || null;
    }
    let winner = primary;
    let winnerTime = String((primary && primary.updated_at) || '');
    Object.keys(byBr).forEach((bk) => {
      const cand = byBr[bk];
      if (!cand || typeof cand !== 'object' || Array.isArray(cand) || !Object.keys(cand).length) return;
      const candTime = String(cand.updated_at || '');
      if (!winner || candTime > winnerTime || (candTime === winnerTime && bk === defBr)) {
        winner = cand;
        winnerTime = candTime;
      }
    });
    return winner;
  }

  function _resolveWinnerSpGlobalConfigRaw() {
    const st = S() && S().AppState;
    const cloudObj = _resolveCloudSpPreviewConfigObj(st);
    const localObj = readLocalSpPreviewConfigRaw();
    if (cloudObj && localObj) {
      const cTime = String(cloudObj.updated_at || '');
      const lTime = String(localObj.updated_at || '');
      return lTime > cTime ? localObj : cloudObj;
    }
    return cloudObj || localObj || null;
  }

  function getSavedSpGlobalPreviewConfig() {
    const chosen = _resolveWinnerSpGlobalConfigRaw();
    if (!chosen || chosen.is_reset === true) return null;
    return sanitizeSpPreviewDraftObj(chosen);
  }

  function _getCurrentGlobalBaseForPresetWrite(fallbackIso) {
    const chosen = _resolveWinnerSpGlobalConfigRaw();
    if (!chosen) return { is_reset: true, updated_at: fallbackIso || new Date().toISOString() };
    if (chosen.is_reset === true) {
      return {
        is_reset: true,
        updated_at: String(chosen.updated_at || fallbackIso || new Date().toISOString()).slice(0, 60)
      };
    }
    return sanitizeSpPreviewDraftObj(chosen);
  }

  function sanitizeSpPreviewPresetList(rawList) {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    const seen = new Set();
    for (let i = 0; i < rawList.length && out.length < 15; i++) {
      const item = rawList[i];
      if (!item || typeof item !== 'object') continue;
      const pid = String(item.id_preset || '').trim();
      const name = String(item.name || '').replace(/\r/g, '').trim().slice(0, 80);
      if (!pid || !name || seen.has(pid)) continue;
      seen.add(pid);
      out.push({
        id_preset: pid,
        name,
        created_at: String(item.created_at || item.updated_at || '').slice(0, 60),
        updated_at: String(item.updated_at || item.created_at || '').slice(0, 60),
        updated_by: String(item.updated_by || '').slice(0, 120),
        config: sanitizeSpPreviewDraftObj(item.config || {})
      });
    }
    return out;
  }

  function readLocalSpPreviewPresets() {
    try {
      const raw = _readStorageOrPreviewSp(SP_PREVIEW_PRESETS_KEY);
      if (!raw) return [];
      return sanitizeSpPreviewPresetList(JSON.parse(raw));
    } catch (_) { return []; }
  }

  function writeLocalSpPreviewPresets(list) {
    if (_isPreviewReadOnlySp(false)) return false;
    try {
      if (global.localStorage) {
        global.localStorage.setItem(SP_PREVIEW_PRESETS_KEY, JSON.stringify(sanitizeSpPreviewPresetList(list)));
        return true;
      }
    } catch (_) {}
    return false;
  }

  function getSavedSpPresets() {
    const st = S() && S().AppState;
    const cloudCfg = _resolveCloudSpPreviewConfigObj(st);
    const localCfg = readLocalSpPreviewConfigRaw();
    const hasCloudList = Boolean(cloudCfg && Array.isArray(cloudCfg.saved_presets));
    const hasLocalEmbedded = Boolean(localCfg && Array.isArray(localCfg.saved_presets));
    const cloudTime = String((cloudCfg && cloudCfg.updated_at) || '');
    const localTime = String((localCfg && localCfg.updated_at) || '');
    let chosenList = null;
    if (hasCloudList && hasLocalEmbedded) {
      chosenList = localTime > cloudTime ? localCfg.saved_presets : cloudCfg.saved_presets;
    } else if (hasCloudList) {
      chosenList = cloudCfg.saved_presets;
    } else if (hasLocalEmbedded) {
      chosenList = localCfg.saved_presets;
    } else {
      chosenList = readLocalSpPreviewPresets();
    }
    return sanitizeSpPreviewPresetList(chosenList)
      .sort((a, b) => String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || '')))
      .slice(0, 15);
  }

  async function persistSpPreviewGlobalAndPresets(baseGlobalObj, presetList) {
    if (_isPreviewReadOnlySp()) {
      const prevErr = new Error(_PREVIEW_READONLY_MSG_SP);
      prevErr.statusCode = 403;
      prevErr.code = 403;
      prevErr.isPreviewBlocked = true;
      throw prevErr;
    }
    const st = S() && S().AppState;
    const ls = global.localStorage;
    let prevPresetsRaw = null;
    let prevConfigRaw = null;
    try {
      if (ls) {
        prevPresetsRaw = ls.getItem(SP_PREVIEW_PRESETS_KEY);
        prevConfigRaw = ls.getItem(SP_PREVIEW_CONFIG_KEY);
      }
    } catch (_) {}
    const hadSharedSync = Boolean(st && st.sharedSync && typeof st.sharedSync === 'object');
    const prevSharedSyncObj = st ? st.sharedSync : undefined;
    const hadSharedConfigKey = hadSharedSync && Object.prototype.hasOwnProperty.call(st.sharedSync, 'sp_preview_config');
    let prevSharedConfigVal;
    if (hadSharedConfigKey) {
      try { prevSharedConfigVal = JSON.parse(JSON.stringify(st.sharedSync.sp_preview_config)); } catch (_) { prevSharedConfigVal = st.sharedSync.sp_preview_config; }
    }
    const hadSharedByBrKey = hadSharedSync && Object.prototype.hasOwnProperty.call(st.sharedSync, 'sp_preview_config_by_branch');
    let prevSharedByBrVal;
    if (hadSharedByBrKey) {
      try { prevSharedByBrVal = JSON.parse(JSON.stringify(st.sharedSync.sp_preview_config_by_branch)); } catch (_) { prevSharedByBrVal = st.sharedSync.sp_preview_config_by_branch; }
    }

    const rollbackPreviewPersist = () => {
      try {
        if (ls) {
          if (prevPresetsRaw === null) ls.removeItem(SP_PREVIEW_PRESETS_KEY);
          else ls.setItem(SP_PREVIEW_PRESETS_KEY, prevPresetsRaw);
          if (prevConfigRaw === null) ls.removeItem(SP_PREVIEW_CONFIG_KEY);
          else ls.setItem(SP_PREVIEW_CONFIG_KEY, prevConfigRaw);
        }
      } catch (_) {}
      if (st) {
        if (!hadSharedSync) {
          st.sharedSync = prevSharedSyncObj;
        } else {
          if (hadSharedConfigKey) st.sharedSync.sp_preview_config = prevSharedConfigVal;
          else delete st.sharedSync.sp_preview_config;
          if (hadSharedByBrKey) st.sharedSync.sp_preview_config_by_branch = prevSharedByBrVal;
          else delete st.sharedSync.sp_preview_config_by_branch;
        }
      }
    };

    const syncTargets = _resolveSpPreviewSyncBranches(st);
    const cleanPresets = sanitizeSpPreviewPresetList(presetList);
    writeLocalSpPreviewPresets(cleanPresets);
    const baseObj = (baseGlobalObj && typeof baseGlobalObj === 'object')
      ? Object.assign({}, baseGlobalObj)
      : { is_reset: true, updated_at: new Date().toISOString() };
    const payload = Object.assign({}, baseObj, { saved_presets: cleanPresets });
    writeLocalSpPreviewConfigRaw(payload);
    if (st) {
      if (!st.sharedSync || typeof st.sharedSync !== 'object') st.sharedSync = {};
      st.sharedSync.sp_preview_config = payload;
      if (hadSharedByBrKey || (st.cabangId && String(st.cabangId).trim().toUpperCase() === 'ALL')) {
        if (!st.sharedSync.sp_preview_config_by_branch || typeof st.sharedSync.sp_preview_config_by_branch !== 'object' || Array.isArray(st.sharedSync.sp_preview_config_by_branch)) {
          st.sharedSync.sp_preview_config_by_branch = {};
        }
        syncTargets.forEach((tgtCab) => {
          st.sharedSync.sp_preview_config_by_branch[tgtCab] = payload;
        });
      }
    }
    const hasSession = API() && typeof API().getSession === 'function' && API().getSession() && API().getSession().token;
    if (hasSession && API() && typeof API().callApi === 'function') {
      try {
        for (let i = 0; i < syncTargets.length; i++) {
          const tgtCab = syncTargets[i];
          const res = await API().callApi('sync.saveSharedState', {
            kv_key: 'sp_preview_config',
            mode: 'replace',
            items: payload,
            cabang_id: tgtCab
          }, { isWrite: true });
          if (res && res.ok === false) {
            throw new Error(res.error || res.message || 'Gagal menyinkronkan konfigurasi preview SP.');
          }
        }
      } catch (err) {
        rollbackPreviewPersist();
        throw err;
      }
    }
    return { globalPayload: payload, presets: cleanPresets };
  }

  function parseSpPreviewOverride(sp) {
    if (!sp || !sp.preview_override_json) return null;
    try {
      const parsed = typeof sp.preview_override_json === 'string'
        ? JSON.parse(sp.preview_override_json) : sp.preview_override_json;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.is_reset === true) return null;
      return sanitizeSpPreviewDraftObj(parsed);
    } catch (_) { return null; }
  }

  function resolveEffectiveSpPreviewConfig(sp, draftOpt) {
    const def = getSpPreviewDefaultConfig();
    const globalCfg = getSavedSpGlobalPreviewConfig();
    const spOverride = parseSpPreviewOverride(sp);
    let merged = Object.assign({}, def);
    if (globalCfg) merged = Object.assign(merged, globalCfg);
    if (spOverride) merged = Object.assign(merged, spOverride);
    if (draftOpt && typeof draftOpt === 'object') {
      const cleanDraft = sanitizeSpPreviewDraftObj(draftOpt);
      merged = Object.assign(merged, cleanDraft);
    }
    return merged;
  }

  function interpolateSpPreviewTokens(tmpl, ctx) {
    return String(tmpl || '').replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, k) => {
      return ctx && ctx[k] !== undefined && ctx[k] !== null ? String(ctx[k]) : '';
    });
  }

  // Hydrate initial layout vars from persisted SP preview template if present
  try {
    const _initSpPrev = readLocalSpPreviewConfigRaw();
    if (_initSpPrev && !_initSpPrev.is_reset) {
      const _c = sanitizeSpPreviewDraftObj(_initSpPrev);
      spPreviewShowPrice = _c.show_price;
      spPreviewHideKop = _c.hide_kop;
      spPaperSize = _c.paper_size;
      spPreviewRangkap = _c.rangkap;
    }
  } catch (_) {}

  let spEditingId = '';
  let spActiveDraftLocalId = '';
  let spDraftPlanIds = [];
  let spDraftCabangId = '';
  let spDraftTanggal = '';
  let spDraftPbfId = '';
  let spDraftAlamatPbf = '';
  let spDraftGol = 'REGULER';
  let spDraftNoSp = generateSpNumber('REGULER');
  let spDraftPayMethod = 'KREDIT';
  let spDraftDueDate = '';
  let spDraftPemesan = '';
  let spDraftCatatan = '';
  let spDraftSearch = '';
  let spDraftItems = [];

  function _getActiveNonAllBranchesSp(st) {
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const raw = (S() && typeof S().getActiveBranches === 'function')
      ? (S().getActiveBranches() || [])
      : ((st && Array.isArray(st.branchesList)) ? st.branchesList : []);
    const list = [];
    raw.forEach((b) => {
      const code = String(b || '').trim();
      if (code && code.toUpperCase() !== 'ALL' && !list.includes(code)) list.push(code);
    });
    return list.length ? list : [defBr];
  }

  function _getSpDraftScope() {
    const st = (typeof S === 'function' && S() && S().AppState) ? S().AppState : {};
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const cab = String(st.cabangId || defBr).trim() || defBr;
    const u = st.user || {};
    const uid = String(u.id_user || u.username || '').trim() || 'anon';
    return { cabang_id: cab, id_user: uid };
  }

  function _isMatchingSpDraftScope(item, scope) {
    if (!item || typeof item !== 'object') return false;
    const itemCab = item.cabang_id != null ? String(item.cabang_id).trim() : '';
    const itemUsr = item.id_user != null ? String(item.id_user).trim() : '';
    if (!itemCab || !itemUsr || itemCab === '__LEGACY__' || itemUsr === '__LEGACY__') return false;
    return itemCab === scope.cabang_id && itemUsr === scope.id_user;
  }

  function loadSpLocalDrafts() {
    try {
      const raw = _readStorageOrPreviewSp(SP_DRAFTS_KEY) || '[]';
      const parsed = JSON.parse(raw || '[]');
      const arr = Array.isArray(parsed) ? parsed : [];
      let touchedLegacy = false;
      const tagged = arr.map((it) => {
        if (it && typeof it === 'object' && (!it.cabang_id || !it.id_user)) {
          touchedLegacy = true;
          return Object.assign({}, it, {
            cabang_id: it.cabang_id ? String(it.cabang_id).trim() : '__LEGACY__',
            id_user: it.id_user ? String(it.id_user).trim() : '__LEGACY__'
          });
        }
        return it;
      });
      const isPreview = Boolean(S() && S().AppState && S().AppState._isLocalBackupPreview);
      if (touchedLegacy && !isPreview && global.localStorage) {
        try { global.localStorage.setItem(SP_DRAFTS_KEY, JSON.stringify(tagged)); } catch (_) {}
      }
      const scope = _getSpDraftScope();
      return tagged.filter((it) => _isMatchingSpDraftScope(it, scope));
    } catch (e) { return []; }
  }

  function saveSpLocalDrafts(list) {
    if (_isPreviewReadOnlySp(false)) return false;
    try {
      if (!global.localStorage) return false;
      const scope = _getSpDraftScope();
      const raw = global.localStorage.getItem(SP_DRAFTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      const existing = Array.isArray(parsed) ? parsed : [];
      const preservedOthers = existing
        .map((it) => (it && typeof it === 'object' && (!it.cabang_id || !it.id_user))
          ? Object.assign({}, it, {
              cabang_id: it.cabang_id ? String(it.cabang_id).trim() : '__LEGACY__',
              id_user: it.id_user ? String(it.id_user).trim() : '__LEGACY__'
            })
          : it)
        .filter((it) => it && typeof it === 'object' && !_isMatchingSpDraftScope(it, scope));
      const stampedCurrent = (Array.isArray(list) ? list : []).map((it) =>
        Object.assign({}, it, { cabang_id: scope.cabang_id, id_user: scope.id_user })
      );
      global.localStorage.setItem(SP_DRAFTS_KEY, JSON.stringify(stampedCurrent.concat(preservedOthers)));
      return true;
    } catch (e) { return false; }
  }

  function _getSpItemUnitList(obRef, curSat, curFaktor) {
    if (S() && typeof S().getObatUnitOptions === 'function') {
      return S().getObatUnitOptions(obRef, curSat, curFaktor);
    }
    const baseSat = (obRef && String(obRef.satuan_1 || obRef.satuan_dasar || '').trim()) || String(curSat || 'Unit').trim() || 'Unit';
    const f = Math.max(1, Number(curFaktor || 1));
    return [{ satuan: String(curSat || baseSat), faktor: f, tier: 'DASAR', baseSatuan: baseSat, label: String(curSat || baseSat) }];
  }

  function _resolveSpItemFaktor(it) {
    const rawF = Number((it && it.faktor_konversi) || 0);
    if (rawF > 0) return rawF;
    const st = (S() && S().AppState) || {};
    const obRef = (it && it.id_obat && Array.isArray(st.masterObat))
      ? st.masterObat.find((m) => String(m.id_obat) === String(it.id_obat))
      : null;
    if (!obRef) return 1;
    const curSat = String((it && (it.satuan_pesan || it.satuan || it.satuan_dasar)) || '').trim();
    if (!curSat) return 1;
    const uOpts = _getSpItemUnitList(obRef, curSat, 1);
    const m = uOpts.find((u) => u.satuan.toLowerCase() === curSat.toLowerCase());
    return m ? Math.max(1, Number(m.faktor || 1)) : 1;
  }

  function _buildNormalizedSpItem(rawIt, defaultGol) {
    const st = (S() && S().AppState) || {};
    const obRef = (rawIt && rawIt.id_obat && Array.isArray(st.masterObat))
      ? st.masterObat.find((m) => String(m.id_obat) === String(rawIt.id_obat))
      : null;
    const baseSat = (obRef && String(obRef.satuan_1 || obRef.satuan_dasar || 'Unit').trim())
      || String((rawIt && (rawIt.satuan_dasar_obat || rawIt.satuan_dasar || rawIt.satuan)) || 'Unit').trim()
      || 'Unit';
    const curSatRaw = String((rawIt && (rawIt.satuan_pesan || rawIt.satuan || rawIt.satuan_dasar)) || baseSat).trim() || baseSat;
    const rawFaktorHint = Number((rawIt && rawIt.faktor_konversi) || 0);
    const uOpts = _getSpItemUnitList(obRef, curSatRaw, rawFaktorHint > 0 ? rawFaktorHint : 1);
    const matchedOpt = uOpts.find((u) => u.satuan.toLowerCase() === curSatRaw.toLowerCase()) || uOpts[0];
    const chosenSat = matchedOpt ? matchedOpt.satuan : curSatRaw;
    const faktor = Math.max(1, Number((matchedOpt && matchedOpt.faktor) || (rawFaktorHint > 0 ? rawFaktorHint : 1)));
    const rawQty = Number((rawIt && (rawIt.qty !== undefined ? rawIt.qty : (rawIt.qty_pesan !== undefined ? rawIt.qty_pesan : (rawIt.kuantitas !== undefined ? rawIt.kuantitas : rawIt.qty_order)))));
    const qty = (Number.isFinite(rawQty) && rawQty >= 1) ? Math.max(1, Math.round(rawQty)) : 1;
    const catalogBaseHpp = obRef ? Math.max(0, Number(obRef.hpp_terakhir || obRef.hpp_avg || 0)) : 0;
    const explicitUnitHpp = (rawIt && (rawIt.hpp_terakhir !== undefined ? rawIt.hpp_terakhir : (rawIt.hpp_unit !== undefined ? rawIt.hpp_unit : (rawIt.harga_beli !== undefined ? rawIt.harga_beli : rawIt.hpp))));
    const rawBaseHint = (rawIt && rawIt.hpp_dasar !== undefined) ? Math.max(0, Number(rawIt.hpp_dasar || 0)) : 0;
    const hasExplicitUnit = explicitUnitHpp !== undefined && explicitUnitHpp !== null && explicitUnitHpp !== '' && Number(explicitUnitHpp) >= 0;
    let unitHpp = hasExplicitUnit ? Math.max(0, Number(explicitUnitHpp)) : Math.round((rawBaseHint || catalogBaseHpp) * faktor);
    const baseHpp = rawBaseHint > 0 ? rawBaseHint : (catalogBaseHpp > 0 ? catalogBaseHpp : (faktor > 0 ? Math.round(unitHpp / faktor) : unitHpp));
    if (!hasExplicitUnit && unitHpp === 0 && baseHpp > 0) unitHpp = Math.round(baseHpp * faktor);
    return {
      id_obat: (rawIt && rawIt.id_obat) || (obRef && obRef.id_obat) || ('CUSTOM-' + Date.now().toString().slice(-5)),
      nama_dagang: (rawIt && (rawIt.nama_dagang || rawIt.nama_produk)) || (obRef && obRef.nama_dagang) || 'Produk',
      zat_aktif: (rawIt && rawIt.zat_aktif) || (obRef && obRef.zat_aktif) || '',
      golongan_bpom: (rawIt && rawIt.golongan_bpom) || (obRef && obRef.golongan_bpom) || defaultGol || 'REGULER',
      satuan: chosenSat,
      satuan_pesan: chosenSat,
      satuan_dasar: chosenSat,
      satuan_dasar_obat: baseSat,
      faktor_konversi: faktor,
      qty,
      qty_dasar: qty * faktor,
      hpp_dasar: baseHpp,
      hpp_terakhir: unitHpp,
      hpp_unit: unitHpp,
      keterangan: (rawIt && rawIt.keterangan) || ''
    };
  }

  function buildPendingSpQtyMap(st) {
    const map = {};
    (st.suratPesanan || []).forEach((sp) => {
      const s = String(sp.status_sp || '').toUpperCase(); if (s === 'SELESAI_DITERIMA' || s === 'DIBATALKAN') return;
      parseSpItems(sp).forEach((it) => {
        if (!it.id_obat) return;
        const qtyOrder = Number(it.qty || it.qty_pesan || it.qty_order || 0);
        const faktor = _resolveSpItemFaktor(it);
        const qtyBase = Number(it.qty_dasar || 0) > 0 ? Number(it.qty_dasar) : (qtyOrder * faktor);
        map[it.id_obat] = (map[it.id_obat] || 0) + qtyBase;
      });
    });
    return map;
  }

  function computeSpDueFromPbf(pbfIdOrName, baseDate) {
    const st = S().AppState;
    const pbf = (st.supplierPbf || []).find((p) => p.id_pbf === pbfIdOrName || p.nama_pbf === pbfIdOrName);
    const termin = Number((pbf && pbf.termin_hari) || 30);
    let baseMs = Date.now();
    if (baseDate instanceof Date) {
      if (!isNaN(baseDate.getTime())) baseMs = baseDate.getTime();
    } else if (typeof baseDate === 'string' && baseDate.trim()) {
      const s = baseDate.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        baseMs = new Date(s + 'T00:00:00+08:00').getTime();
      } else if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s) && !s.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(s)) {
        baseMs = new Date(s.replace(' ', 'T') + '+08:00').getTime();
      } else {
        const parsed = new Date(s).getTime();
        if (Number.isFinite(parsed)) {
          baseMs = parsed;
        } else if (S() && typeof S().normalizeDateIso === 'function') {
          const norm = S().normalizeDateIso(s);
          if (norm) baseMs = new Date(norm + 'T00:00:00+08:00').getTime();
        }
      }
    } else if (baseDate) {
      const parsed = new Date(baseDate).getTime();
      if (Number.isFinite(parsed)) baseMs = parsed;
    }
    const validMs = Number.isFinite(baseMs) ? baseMs : Date.now();
    const dt = new Date(validMs + termin * 86400000);
    return (S() && typeof S().witaYmdFromIso === 'function')
      ? S().witaYmdFromIso(dt)
      : (S() && typeof S().localYmd === 'function' ? S().localYmd(dt) : _witaYmdSpFallback(0, dt));
  }

  let priceTargetMargin = 25;
  let priceHppBasis = 'LAST'; // LAST | AVG
  let priceRoundStep = 500; // 0 | 100 | 500 | 1000
  let priceFilterStatus = 'ACTION'; // SEMUA | ACTION | WAJIB_NAIK | BARU_NAIK
  let priceSearchQ = '';
  let priceDraftEdits = {}; // { [id_obat]: { harga_jual_1, harga_jual_2, harga_jual_3 } }

  const SP_EDIT_LOCKED_STATUSES = new Set(['SELESAI_DITERIMA', 'DITERIMA_SEBAGIAN', 'DIBATALKAN']);

  function _isSpEditLocked(sp) {
    return Boolean(sp && SP_EDIT_LOCKED_STATUSES.has(String(sp.status_sp || '').toUpperCase()));
  }

  function parseSpItems(sp) {
    if (!sp) return [];
    if (Array.isArray(sp.items)) return sp.items;
    try {
      const parsed = JSON.parse(sp.items_json || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function spStatusBadge(status) {
    const s = String(status || 'MENUNGGU_BARANG').toUpperCase();
    if (s === 'SELESAI_DITERIMA') return '<span class="badge-bpom bpom-bebas inline-flex items-center gap-1.5 font-bold"><span class="ons-status-pulse bg-emerald-500"></span><span>SELESAI DITERIMA</span></span>';
    if (s === 'DITERIMA_SEBAGIAN') return '<span class="badge-bpom bpom-terbatas inline-flex items-center gap-1.5 font-bold"><span class="ons-status-pulse bg-sky-500"></span><span>DITERIMA SEBAGIAN</span></span>';
    if (s === 'DIBATALKAN') return '<span class="badge-bpom inline-flex items-center gap-1.5 font-bold" style="background:#fee2e2;color:#991b1b;border-color:#f87171"><span class="ons-status-pulse bg-red-500"></span><span>DIBATALKAN</span></span>';
    return '<span class="badge-bpom bpom-prekursor inline-flex items-center gap-1.5 font-bold"><span class="ons-status-pulse bg-amber-500"></span><span>MENUNGGU BARANG</span></span>';
  }

  function spGolBadge(gol) {
    const g = String(gol || 'REGULER').toUpperCase();
    if (g === 'NARKOTIKA') return '<span class="badge-bpom bpom-keras font-extrabold inline-flex items-center gap-1 shadow-xs">NARKOTIKA</span>';
    if (g === 'PSIKOTROPIKA') return '<span class="badge-bpom font-extrabold inline-flex items-center gap-1 shadow-xs bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/35">PSIKOTROPIKA</span>';
    if (g === 'PREKURSOR') return '<span class="badge-bpom bpom-prekursor font-extrabold inline-flex items-center gap-1 shadow-xs">PREKURSOR</span>';
    if (g === 'OOT') return '<span class="badge-bpom font-extrabold inline-flex items-center gap-1 shadow-xs bg-orange-500/12 text-orange-700 dark:text-orange-300 border border-orange-500/35">OOT</span>';
    return '<span class="badge-bpom bpom-bebas font-extrabold inline-flex items-center gap-1 shadow-xs">REGULER</span>';
  }

  function spGolTitle(gol) {
    const g = String(gol || 'REGULER').toUpperCase();
    if (g === 'NARKOTIKA') return 'SURAT PESANAN NARKOTIKA';
    if (g === 'PSIKOTROPIKA') return 'SURAT PESANAN PSIKOTROPIKA';
    if (g === 'PREKURSOR') return 'SURAT PESANAN OBAT MENGANDUNG PREKURSOR FARMASI';
    if (g === 'OOT') return 'SURAT PESANAN OBAT-OBAT TERTENTU (OOT)';
    return 'SURAT PESANAN OBAT & ALKES (REGULER)';
  }

  function ceilToStep(val, step) {
    const n = Math.ceil(Number(val || 0));
    if (!Number.isFinite(n) || n <= 0) return 0;
    if (!step || step <= 1) return n;
    return Math.ceil(n / step) * step;
  }

  // ==========================
  // 1. KALKULATOR KEPUTUSAN HARGA & MARGIN
  // ==========================
  function computePriceDecision(obat, opts) {
    const cfg = opts || {};
    const targetPct = Math.min(85, Math.max(1, Number(cfg.targetMarginPct !== undefined ? cfg.targetMarginPct : priceTargetMargin)));
    const basis = cfg.hppBasis || priceHppBasis || 'LAST';
    const roundStep = cfg.roundStep !== undefined ? Number(cfg.roundStep) : priceRoundStep;
    const alertMap = cfg.alertMap || {};

    const hppLast = Number(obat.hpp_terakhir || 0);
    const hppAvg = Number(obat.hpp_avg || 0);
    const hppRef = basis === 'AVG' ? (hppAvg || hppLast) : (hppLast || hppAvg);
    const hppDiffPct = (hppAvg > 0 && hppLast > hppAvg)
      ? Math.round(((hppLast - hppAvg) / hppAvg) * 1000) / 10
      : 0;

    const sat1 = String(obat.satuan_1 || obat.satuan_dasar || 'Unit').trim();
    const sat2 = String(obat.satuan_2 !== undefined ? obat.satuan_2 : (obat.satuan_sedang || '')).trim();
    const sat3 = String(obat.satuan_3 !== undefined ? obat.satuan_3 : (obat.satuan_besar || '')).trim();
    const ras2 = sat2 ? Math.max(1, Number(obat.rasio_2 !== undefined ? obat.rasio_2 : (obat.rasio_sedang || 1))) : 1;
    const ras3 = sat3 ? Math.max(1, Number(obat.rasio_3 !== undefined ? obat.rasio_3 : (obat.rasio_besar || 1))) : 1;

    const valid2 = Boolean(sat2 && sat2.toLowerCase() !== sat1.toLowerCase() && ras2 > 1);
    const valid3 = Boolean(sat3 && sat3.toLowerCase() !== sat1.toLowerCase() && (!valid2 || sat3.toLowerCase() !== sat2.toLowerCase()) && ras3 > 1);

    const hargaJual1 = Number(obat.harga_jual_1 !== undefined && obat.harga_jual_1 !== '' ? obat.harga_jual_1 : (obat.harga_umum || 0));
    const defHrg2 = (valid2 && ras2 > 1) ? Math.round(hargaJual1 * ras2) : 0;
    const defHrg3 = (valid3 && ras3 > 1) ? Math.round(hargaJual1 * ras3) : 0;
    const hargaJual2 = valid2 ? Number(obat.harga_jual_2 !== undefined && obat.harga_jual_2 !== '' ? obat.harga_jual_2 : (obat.harga_sedang !== undefined && obat.harga_sedang !== '' ? obat.harga_sedang : (obat.harga_strip || defHrg2))) : 0;
    const hargaJual3 = valid3 ? Number(obat.harga_jual_3 !== undefined && obat.harga_jual_3 !== '' ? obat.harga_jual_3 : (obat.harga_besar !== undefined && obat.harga_besar !== '' ? obat.harga_besar : (obat.harga_box || defHrg3))) : 0;

    const hargaUmum = hargaJual1;

    const marginRp = hargaJual1 - hppRef;
    const marginPct = hargaJual1 > 0
      ? Math.round(((marginRp) / hargaJual1) * 1000) / 10
      : (hppRef === 0 ? null : -100);
    const markupPct = hppRef > 0 ? Math.round(((marginRp) / hppRef) * 1000) / 10 : 0;

    const targetRatio = Math.min(0.85, Math.max(0.05, targetPct / 100));
    const rawTarget = hppRef > 0 ? (hppRef / (1 - targetRatio)) : hargaJual1;
    const saranHarga1 = hppRef > 0 ? Math.max(ceilToStep(rawTarget, roundStep), hppRef + (roundStep || 100)) : hargaJual1;
    const scaleTier2 = (valid2 && hargaJual1 > 0 && hargaJual2 > 0) ? (hargaJual2 / (hargaJual1 * ras2)) : 1;
    const scaleTier3 = (valid3 && hargaJual1 > 0 && hargaJual3 > 0) ? (hargaJual3 / (hargaJual1 * ras3)) : 1;
    const rawSaran2 = valid2 ? (scaleTier2 > 0 && scaleTier2 < 0.99 ? Math.round(saranHarga1 * ras2 * scaleTier2) : Math.round(saranHarga1 * ras2)) : 0;
    const rawSaran3 = valid3 ? (scaleTier3 > 0 && scaleTier3 < 0.99 ? Math.round(saranHarga1 * ras3 * scaleTier3) : Math.round(saranHarga1 * ras3)) : 0;
    const saranHarga2 = valid2 ? Math.max(hppRef > 0 ? Math.round(hppRef * ras2) : 0, ceilToStep(rawSaran2, roundStep)) : 0;
    const saranHarga3 = valid3 ? Math.max(hppRef > 0 ? Math.round(hppRef * ras3) : 0, ceilToStep(rawSaran3, roundStep)) : 0;
    const saranUmum = saranHarga1;

    const isAlerted = Boolean(alertMap[obat.id_obat]) || hppDiffPct >= 2;
    let status = 'PERTAHANKAN';
    let label = 'PERTAHANKAN (Margin Aman)';
    let tone = 'bpom-bebas';
    let needsAction = false;

    if (hppRef > 0 && (hargaJual1 <= 0 || hppRef >= hargaJual1)) {
      status = 'WAJIB_NAIK';
      label = 'WAJIB NAIK (Rugi / Di Bawah HPP)';
      tone = 'bpom-narkotika';
      needsAction = true;
    } else if (hppRef > 0 && marginPct < targetPct - 0.5) {
      status = 'SARAN_NAIK';
      label = 'SARAN NAIK (< Target ' + targetPct + '%)';
      tone = 'bpom-prekursor';
      needsAction = true;
    } else if (isAlerted && marginPct !== null && marginPct < targetPct + 4) {
      status = 'PANTAU';
      label = 'PANTAU (HPP Naik, Margin Tipis)';
      tone = 'bpom-keras';
      needsAction = false;
    }

    const deltaNaikRp = Math.max(0, saranHarga1 - hargaJual1);
    const deltaNaikPct = hargaJual1 > 0 ? Math.round(((saranHarga1 - hargaJual1) / hargaJual1) * 1000) / 10 : 0;

    return {
      hppRef,
      hppLast,
      hppAvg,
      hppDiffPct,
      isAlerted,
      sat1,
      sat2,
      ras2,
      sat3,
      ras3,
      valid2,
      valid3,
      hargaJual1,
      hargaJual2,
      hargaJual3,
      scaleTier2,
      scaleTier3,
      hargaUmum,
      marginRp,
      marginPct,
      markupPct,
      saranHarga1,
      saranHarga2,
      saranHarga3,
      saranUmum,
      deltaNaikRp,
      deltaNaikPct,
      status,
      label,
      tone,
      needsAction
    };
  }

  function renderAnalisaHargaTab() {
    const st = S().AppState;
    const seeCost = _canSeeCostPro();
    if (!seeCost) {
      return `<div class="ons-card p-6 text-center space-y-2.5 text-xs">
        <div class="flex items-center justify-center gap-2">
          <span class="badge-bpom bg-slate-100 text-slate-600 border border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 font-bold">*** Terbatas</span>
        </div>
        <div class="font-bold text-sm text-amber-700 dark:text-amber-300">Akses Analisa Margin &amp; HPP Terbatas</div>
        <p style="color:var(--ons-text-soft)">Akses Analisa Margin &amp; HPP dibatasi untuk Pemilik/APJ.</p>
        <button type="button" onclick="window.setFakturPilihanData ? window.setFakturPilihanData('FAKTUR') : (window.setFakturTab && window.setFakturTab('faktur'))" class="ons-btn ons-btn-primary text-xs">&larr; Kembali ke Daftar Faktur</button>
      </div>`;
    }
    const canEditPrices = _canUpdatePricePro();
    const alerts = Array.isArray(st._lastHppAlerts) ? st._lastHppAlerts : [];
    const alertMap = {};
    alerts.forEach((a) => { if (a && a.id_obat) alertMap[a.id_obat] = a; });

    const q = priceSearchQ.trim().toLowerCase();
    const evaluated = (st.masterObat || []).map((o) => ({
      o,
      calc: computePriceDecision(o, {
        targetMarginPct: priceTargetMargin,
        hppBasis: priceHppBasis,
        roundStep: priceRoundStep,
        alertMap
      })
    }));

    const wajibCount = evaluated.filter((x) => x.calc.status === 'WAJIB_NAIK').length;
    const saranCount = evaluated.filter((x) => x.calc.status === 'SARAN_NAIK').length;
    const baruNaikCount = evaluated.filter((x) => x.calc.isAlerted).length;
    const amanCount = evaluated.filter((x) => x.calc.status === 'PERTAHANKAN').length;

    const filtered = evaluated.filter(({ o, calc }) => {
      if (priceFilterStatus === 'ACTION' && !calc.needsAction && calc.status !== 'PANTAU') return false;
      if (priceFilterStatus === 'WAJIB_NAIK' && calc.status !== 'WAJIB_NAIK') return false;
      if (priceFilterStatus === 'BARU_NAIK' && !calc.isAlerted) return false;
      if (q) {
        const hay = `${o.nama_dagang || ''} ${o.zat_aktif || ''} ${o.id_obat || ''} ${o.pbf_utama || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      const rank = { WAJIB_NAIK: 0, SARAN_NAIK: 1, PANTAU: 2, PERTAHANKAN: 3 };
      const ra = rank[a.calc.status] !== undefined ? rank[a.calc.status] : 9;
      const rb = rank[b.calc.status] !== undefined ? rank[b.calc.status] : 9;
      if (ra !== rb) return ra - rb;
      const ma = a.calc.marginPct;
      const mb = b.calc.marginPct;
      if (ma === null && mb === null) return 0;
      if (ma === null) return 1;
      if (mb === null) return -1;
      return ma - mb;
    });

    const needAdjustItems = evaluated.filter((x) => x.calc.needsAction && x.calc.saranUmum > x.calc.hargaUmum);

    const kpiFilterBtn = (val, title, count, sub, cls, badgeText, badgeClass) => {
      const active = priceFilterStatus === val;
      return `<div onclick="window.setPriceFilterStatus('${val}')" class="ons-glance-tile cursor-pointer transition-all ${active ? 'is-selected' : ''}">
        <div class="ons-glance-tile-header">
          <span class="ons-glance-tile-label ${active ? 'text-blue-700 dark:text-sky-400 font-bold' : ''}">${title}</span>
        </div>
        <div class="ons-glance-tile-value font-mono-num mt-1.5 ${cls}">${count} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Produk</span></div>
      </div>`;
    };

    return `<div class="space-y-4">
      <div class="ons-card p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="window.setFakturPilihanData ? window.setFakturPilihanData('FAKTUR') : (window.setFakturTab && window.setFakturTab('faktur'))" class="ons-btn ons-btn-ghost text-xs font-bold">&larr; Kembali ke Daftar Faktur</button>
          <span class="font-bold" style="color:var(--ons-text-main)">Analisa Margin &amp; Penyesuaian Harga Jual</span>
        </div>
        <button type="button" onclick="window.setFakturTab ? window.setFakturTab('faktur') : (window.setFakturPilihanData && window.setFakturPilihanData('FAKTUR'))" class="ons-btn ons-btn-primary text-xs font-bold">Lihat Daftar Faktur</button>
      </div>
      ${alerts.length ? `
        <div class="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs" style="background:rgba(245,158,11,.10);border-color:rgba(245,158,11,.45)">
          <div>
            <b class="text-amber-700">&#9888; Kenaikan HPP Faktur Terbaru Terdeteksi (${alerts.length} Produk):</b>
            <span class="ml-1">${alerts.map((a) => `${S().esc(a.nama_dagang)} (${seeCost ? `${S().rp(a.old_hpp)} &rarr; ${S().rp(a.new_hpp)}` : '*** Terbatas'})`).join(', ')}</span>
          </div>
          <button type="button" onclick="window.setPriceFilterStatus('BARU_NAIK')" class="ons-btn ons-btn-primary text-xs py-1 px-2.5">Fokus HPP Naik</button>
        </div>
      ` : ''}

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        ${kpiFilterBtn('WAJIB_NAIK', 'Wajib Naik (BEP/Rugi)', wajibCount, 'Harga jual <= HPP faktur', wajibCount ? 'text-rose-600' : 'text-emerald-600', 'Mendesak', 'badge-rose')}
        ${kpiFilterBtn('ACTION', 'Perlu Evaluasi Naik', wajibCount + saranCount, `Margin < ${priceTargetMargin}% target apotek`, (wajibCount + saranCount) ? 'text-amber-600' : 'text-emerald-600', 'Margin Rendah', 'badge-amber')}
        ${kpiFilterBtn('BARU_NAIK', 'HPP Faktur Naik', baruNaikCount, 'Dibanding rata-rata HPP lama', baruNaikCount ? 'text-blue-600' : '', 'Faktur Baru', 'badge-blue')}
        ${kpiFilterBtn('SEMUA', 'Margin Sudah Aman', amanCount, `Total ${evaluated.length} produk katalog`, 'text-emerald-600', 'Stabil', 'badge-emerald')}
      </div>

      <div class="ons-card p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b" style="border-color:var(--ons-border)">
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="font-bold">Target Gross Margin (dari Harga Jual):</span>
            ${[15, 20, 25, 30, 35].map((pct) => `<button type="button" onclick="window.setPriceTargetMargin(${pct})" class="px-2.5 py-1 rounded-lg font-bold border transition-all ${priceTargetMargin === pct ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-600'}">${pct}%</button>`).join('')}
            <input type="number" min="1" max="85" class="ons-input w-20 text-xs font-mono-num py-1 min-h-0" value="${priceTargetMargin}" onchange="window.setPriceTargetMargin(this.value)" title="Target Gross Margin % Custom"/>
          </div>
          <div class="flex flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
            <select class="ons-select text-xs w-full sm:w-52" onchange="window.setPriceHppBasis(this.value)" aria-label="Basis HPP">
              <option value="LAST" ${priceHppBasis === 'LAST' ? 'selected' : ''}>Basis: HPP Terakhir Faktur (Default)</option>
              <option value="AVG" ${priceHppBasis === 'AVG' ? 'selected' : ''}>Basis: HPP Rata-Rata</option>
            </select>
            <select class="ons-select text-xs w-full sm:w-44" onchange="window.setPriceRoundStep(this.value)" aria-label="Pembulatan Harga">
              <option value="500" ${priceRoundStep === 500 ? 'selected' : ''}>Bulatkan ke Rp 500</option>
              <option value="100" ${priceRoundStep === 100 ? 'selected' : ''}>Bulatkan ke Rp 100</option>
              <option value="1000" ${priceRoundStep === 1000 ? 'selected' : ''}>Bulatkan ke Rp 1.000</option>
              <option value="0" ${priceRoundStep === 0 ? 'selected' : ''}>Tanpa Pembulatan</option>
            </select>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2 w-full sm:flex-1">
            <input id="priceAnalysisSearchInput" class="ons-input text-xs w-full sm:w-64" placeholder="Cari nama obat, zat aktif, atau PBF..." value="${S().esc(priceSearchQ)}" oninput="window.setPriceSearchQ(this.value)"/>
            <select class="ons-select text-xs w-full sm:w-48" onchange="window.setPriceFilterStatus(this.value)">
              <option value="ACTION" ${priceFilterStatus === 'ACTION' ? 'selected' : ''}>Tampilkan: Perlu Naik / Pantau</option>
              <option value="WAJIB_NAIK" ${priceFilterStatus === 'WAJIB_NAIK' ? 'selected' : ''}>Hanya Wajib Naik (Rugi)</option>
              <option value="BARU_NAIK" ${priceFilterStatus === 'BARU_NAIK' ? 'selected' : ''}>Hanya HPP Faktur Naik</option>
              <option value="SEMUA" ${priceFilterStatus === 'SEMUA' ? 'selected' : ''}>Semua Produk Katalog</option>
            </select>
          </div>
          ${seeCost && canEditPrices && needAdjustItems.length ? `<button type="button" onclick="window.applyBulkPriceAnalysis()" class="ons-btn ons-btn-emerald text-xs">Terapkan Saran Harga (${needAdjustItems.length} Produk Perlu Naik)</button>` : ''}
        </div>

        ${(() => {
          const paRows = filtered.map(({ o, calc }) => {
            const draft = priceDraftEdits[o.id_obat] || {};
            const curH1 = draft.harga_jual_1 !== undefined ? Number(draft.harga_jual_1) : (draft.harga_umum !== undefined ? Number(draft.harga_umum) : calc.hargaJual1);
            const curH2 = draft.harga_jual_2 !== undefined ? Number(draft.harga_jual_2) : (draft.harga_sedang !== undefined ? Number(draft.harga_sedang) : calc.hargaJual2);
            const curH3 = draft.harga_jual_3 !== undefined ? Number(draft.harga_jual_3) : (draft.harga_besar !== undefined ? Number(draft.harga_besar) : calc.hargaJual3);
            const newMarginPct = curH1 > 0 ? Math.round(((curH1 - calc.hppRef) / curH1) * 1000) / 10 : -100;
            const isDirty = draft.harga_jual_1 !== undefined || draft.harga_jual_2 !== undefined || draft.harga_jual_3 !== undefined || draft.harga_umum !== undefined;
            const oid = S().esc(o.id_obat);
            const oidJs = S().escJs(o.id_obat);
            const marginToneCls = newMarginPct >= priceTargetMargin ? 'text-emerald-600' : (newMarginPct > 0 ? 'text-amber-600' : 'text-red-600');
            return { o, calc, curH1, curH2, curH3, newMarginPct, isDirty, oid, oidJs, marginToneCls };
          });
          return `<div class="ons-desktop-table-wrap">
            <div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
              <table class="ons-table ons-table-sticky-col">
                <thead>
                  <tr>
                    <th>Produk Obat &amp; Satuan</th>
                    <th>HPP Modal</th>
                    <th>Harga Jual Lama</th>
                    <th>Status Keputusan</th>
                    <th>Harga Jual Baru (Satuan 1, 2, 3)</th>
                    <th>Margin Baru</th>
                    <th>Aksi Cepat</th>
                  </tr>
                </thead>
                <tbody>
                  ${paRows.length ? paRows.map(({ o, calc, curH1, curH2, curH3, newMarginPct, isDirty, oid, oidJs, marginToneCls }) => `<tr>
                    <td>
                      <div class="font-bold text-xs">${S().esc(o.nama_dagang)}</div>
                      <div class="text-xs" style="color:var(--ons-text-soft)">${S().esc(window.formatKonversiRasio ? window.formatKonversiRasio(calc.sat1, calc.sat2, calc.ras2, calc.sat3, calc.ras3) : calc.sat1)} &bull; ${S().esc(o.pbf_utama || '-')}</div>
                    </td>
                    <td class="font-mono-num text-xs">
                      ${seeCost ? `
                        <div class="font-bold">${S().rp(calc.hppRef)}</div>
                        <div class="text-xs" style="color:var(--ons-text-soft)">Avg: ${S().rp(calc.hppAvg)} ${calc.hppDiffPct > 0 ? `<span class="text-red-600 font-bold">(+${calc.hppDiffPct}%)</span>` : ''}</div>
                      ` : `
                        <div class="font-bold text-slate-400">*** Terbatas</div>
                        <div class="text-xs" style="color:var(--ons-text-soft)">Avg: *** Terbatas</div>
                      `}
                    </td>
                    <td class="font-mono-num text-xs">
                      <div><b>${S().rp(calc.hargaJual1)}</b> <span class="text-xs text-slate-500">/${S().esc(calc.sat1)}</span></div>
                      ${calc.valid2 ? `<div class="text-xs text-emerald-600">${S().rp(calc.hargaJual2)} <span class="text-xs">/${S().esc(calc.sat2)}</span></div>` : ''}
                      ${calc.valid3 ? `<div class="text-xs text-indigo-600 dark:text-indigo-400">${S().rp(calc.hargaJual3)} <span class="text-xs">/${S().esc(calc.sat3)}</span></div>` : ''}
                      ${seeCost
                        ? (calc.marginPct === null
                          ? `<div class="text-xs text-slate-400">Gross Margin 1: - (belum ada harga)</div>`
                          : `<div class="text-xs ${calc.marginPct < priceTargetMargin ? 'text-red-600 font-bold' : 'text-emerald-600'}">Gross Margin 1: ${calc.marginPct}% &bull; Markup: ${calc.markupPct}%</div>`)
                        : `<div class="text-xs text-slate-400">Gross Margin 1: *** Terbatas</div>`}
                    </td>
                    <td>
                      ${seeCost ? `
                        <span class="badge-bpom ${calc.tone}">${calc.label}</span>
                        <div class="text-xs font-mono-num mt-1" style="color:var(--ons-text-soft)">Saran 1: <b class="text-blue-600">${S().rp(calc.saranHarga1)}</b> / ${S().esc(calc.sat1)} ${calc.deltaNaikRp > 0 ? `(+${S().rp(calc.deltaNaikRp)} / +${calc.deltaNaikPct}%)` : ''}</div>
                        ${calc.valid2 ? `<div class="text-xs font-mono-num text-emerald-600">Saran 2: ${S().rp(calc.saranHarga2)} / ${S().esc(calc.sat2)}</div>` : ''}
                        ${calc.valid3 ? `<div class="text-xs font-mono-num text-indigo-600 dark:text-indigo-400">Saran 3: ${S().rp(calc.saranHarga3)} / ${S().esc(calc.sat3)}</div>` : ''}
                      ` : `<span class="badge-bpom bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">*** Terbatas</span>`}
                    </td>
                    <td>
                      <div class="flex flex-col gap-1 min-w-[210px]">
                        <label class="text-xs flex items-center justify-between gap-1" style="color:var(--ons-text-soft)">
                          <span class="font-bold text-blue-600">Harga 1 (${S().esc(calc.sat1)}):</span>
                          <input id="paPriceInp_${oid}_harga_jual_1" data-pa-obat="${oid}" data-pa-field="harga_jual_1" type="text" inputmode="numeric" ${canEditPrices ? '' : 'disabled'} class="ons-input ons-currency-input text-xs font-mono-num font-bold py-1 px-2 w-32 min-h-0 text-right ${canEditPrices ? '' : 'opacity-60 cursor-not-allowed'}" value="${S().formatDots(curH1)}" oninput="window.maskNumberInput(this)" onchange="window.setPriceDraftField('${oidJs}','harga_jual_1',this.value,this)"/>
                        </label>
                        ${calc.valid2 ? `
                        <label class="text-xs flex items-center justify-between gap-1" style="color:var(--ons-text-soft)">
                          <span class="font-bold text-emerald-600">Harga 2 (${S().esc(calc.sat2)}):</span>
                          <input id="paPriceInp_${oid}_harga_jual_2" data-pa-obat="${oid}" data-pa-field="harga_jual_2" type="text" inputmode="numeric" ${canEditPrices ? '' : 'disabled'} class="ons-input ons-currency-input text-xs font-mono-num py-1 px-2 w-32 min-h-0 text-right ${canEditPrices ? '' : 'opacity-60 cursor-not-allowed'}" value="${S().formatDots(curH2)}" oninput="window.maskNumberInput(this)" onchange="window.setPriceDraftField('${oidJs}','harga_jual_2',this.value,this)"/>
                        </label>` : ''}
                        ${calc.valid3 ? `
                        <label class="text-xs flex items-center justify-between gap-1" style="color:var(--ons-text-soft)">
                          <span class="font-bold text-indigo-600 dark:text-indigo-400">Harga 3 (${S().esc(calc.sat3)}):</span>
                          <input id="paPriceInp_${oid}_harga_jual_3" data-pa-obat="${oid}" data-pa-field="harga_jual_3" type="text" inputmode="numeric" ${canEditPrices ? '' : 'disabled'} class="ons-input ons-currency-input text-xs font-mono-num py-1 px-2 w-32 min-h-0 text-right ${canEditPrices ? '' : 'opacity-60 cursor-not-allowed'}" value="${S().formatDots(curH3)}" oninput="window.maskNumberInput(this)" onchange="window.setPriceDraftField('${oidJs}','harga_jual_3',this.value,this)"/>
                        </label>` : ''}
                        ${!calc.valid2 && !calc.valid3 ? `<div class="text-xs text-slate-400 italic">Satuan 1 Tunggal (${S().esc(calc.sat1)})</div>` : ''}
                      </div>
                    </td>
                    <td id="paMarginCell_${oid}" class="font-mono-num text-xs">
                      ${seeCost ? `
                        <div class="font-extrabold ${marginToneCls}">${newMarginPct}%</div>
                        <div class="text-xs" style="color:var(--ons-text-soft)">Laba: ${S().rp(curH1 - calc.hppRef)}</div>
                      ` : `
                        <div class="font-bold text-slate-400">*** Terbatas</div>
                        <div class="text-xs" style="color:var(--ons-text-soft)">Laba: *** Terbatas</div>
                      `}
                    </td>
                    <td>
                      ${canEditPrices ? `
                        <div class="flex flex-col gap-1">
                          <button type="button" onclick="window.fillSuggestedPriceRow('${oidJs}')" class="ons-btn ons-btn-ghost text-xs py-1 px-2">Pakai Saran</button>
                          <button type="button" onclick="window.applySinglePriceAnalysis('${oidJs}')" class="ons-btn ${isDirty || calc.needsAction ? 'ons-btn-primary' : 'ons-btn-emerald'} text-xs py-1 px-2">Simpan Harga</button>
                        </div>
                      ` : `<span class="text-xs font-semibold text-slate-400">*** Terbatas</span>`}
                    </td>
                  </tr>`).join('') : `<tr><td colspan="7" class="text-center py-8 text-xs" style="color:var(--ons-text-soft)">Semua produk pada filter ini sudah memiliki margin jual yang sehat (&ge; ${priceTargetMargin}%).</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
          <div class="ons-mobile-card-wrap">
            ${paRows.length ? paRows.map(({ o, calc, curH1, curH2, curH3, newMarginPct, isDirty, oid, oidJs, marginToneCls }) => `<article class="ons-mobile-card">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-bold text-sm text-slate-900 dark:text-slate-100">${S().esc(o.nama_dagang)}</div>
                  <div class="text-xs mt-0.5" style="color:var(--ons-text-soft)">${S().esc(window.formatKonversiRasio ? window.formatKonversiRasio(calc.sat1, calc.sat2, calc.ras2, calc.sat3, calc.ras3) : calc.sat1)} &bull; ${S().esc(o.pbf_utama || '-')}</div>
                </div>
                ${seeCost ? `<span class="badge-bpom ${calc.tone} shrink-0">${calc.label}</span>` : `<span class="badge-bpom bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 shrink-0">*** Terbatas</span>`}
              </div>
              <div class="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs font-mono-num">
                <div>
                  <div style="color:var(--ons-text-soft)">HPP vs Harga 1</div>
                  <div class="font-bold mt-0.5">${seeCost ? S().rp(calc.hppRef) : '*** Terbatas'} &rarr; ${S().rp(calc.hargaJual1)}</div>
                </div>
                <div class="text-right" data-price-margin="${oid}">
                  ${seeCost ? `
                    <div class="font-extrabold ${marginToneCls}">${newMarginPct}%</div>
                    <div class="text-xs" style="color:var(--ons-text-soft)">Laba: ${S().rp(curH1 - calc.hppRef)}</div>
                  ` : `
                    <div class="font-bold text-slate-400">*** Terbatas</div>
                    <div class="text-xs" style="color:var(--ons-text-soft)">Laba: *** Terbatas</div>
                  `}
                </div>
              </div>
              <div class="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <label class="text-xs flex items-center justify-between gap-2" style="color:var(--ons-text-soft)">
                  <span class="font-bold text-blue-600">Harga 1 (${S().esc(calc.sat1)})</span>
                  <input data-price-row="${oid}" data-pa-field="harga_jual_1" type="text" inputmode="numeric" ${canEditPrices ? '' : 'disabled'} class="ons-input ons-currency-input text-xs font-mono-num font-bold py-1 px-2 w-32 text-right ${canEditPrices ? '' : 'opacity-60 cursor-not-allowed'}" value="${S().formatDots(curH1)}" oninput="window.maskNumberInput(this)" onchange="window.setPriceDraftField('${oidJs}','harga_jual_1',this.value,this)"/>
                </label>
                ${calc.valid2 ? `
                <label class="text-xs flex items-center justify-between gap-2" style="color:var(--ons-text-soft)">
                  <span class="font-bold text-emerald-600">Harga 2 (${S().esc(calc.sat2)})</span>
                  <input data-price-row="${oid}" data-pa-field="harga_jual_2" type="text" inputmode="numeric" ${canEditPrices ? '' : 'disabled'} class="ons-input ons-currency-input text-xs font-mono-num py-1 px-2 w-32 text-right ${canEditPrices ? '' : 'opacity-60 cursor-not-allowed'}" value="${S().formatDots(curH2)}" oninput="window.maskNumberInput(this)" onchange="window.setPriceDraftField('${oidJs}','harga_jual_2',this.value,this)"/>
                </label>` : ''}
                ${calc.valid3 ? `
                <label class="text-xs flex items-center justify-between gap-2" style="color:var(--ons-text-soft)">
                  <span class="font-bold text-indigo-600 dark:text-indigo-400">Harga 3 (${S().esc(calc.sat3)})</span>
                  <input data-price-row="${oid}" data-pa-field="harga_jual_3" type="text" inputmode="numeric" ${canEditPrices ? '' : 'disabled'} class="ons-input ons-currency-input text-xs font-mono-num py-1 px-2 w-32 text-right ${canEditPrices ? '' : 'opacity-60 cursor-not-allowed'}" value="${S().formatDots(curH3)}" oninput="window.maskNumberInput(this)" onchange="window.setPriceDraftField('${oidJs}','harga_jual_3',this.value,this)"/>
                </label>` : ''}
              </div>
              <div class="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                ${seeCost ? `<div class="text-xs font-mono-num" style="color:var(--ons-text-soft)">Saran: <b class="text-blue-600">${S().rp(calc.saranHarga1)}</b></div>` : '<span></span>'}
                ${canEditPrices ? `
                  <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" onclick="window.fillSuggestedPriceRow('${oidJs}')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5">Pakai Saran</button>
                    <button type="button" onclick="window.applySinglePriceAnalysis('${oidJs}')" class="ons-btn ${isDirty || calc.needsAction ? 'ons-btn-primary' : 'ons-btn-emerald'} text-xs py-1 px-2.5">Simpan Harga</button>
                  </div>
                ` : `<span class="text-xs font-semibold text-slate-400">*** Terbatas</span>`}
              </div>
            </article>`).join('') : `<div class="ons-card p-6 text-center text-xs" style="color:var(--ons-text-soft)">Semua produk pada filter ini sudah memiliki margin jual yang sehat (&ge; ${priceTargetMargin}%).</div>`}
          </div>`;
        })()}
      </div>
    </div>`;
  }

  // ==========================
  // 2. SURAT PESANAN (SP) & PREVIEW CETAK A4
  // ==========================
  function buildSpA4DocumentHtml(sp, showPrice, rangkapIdx, hideKop, paperSize, previewOpt) {
    const st = S().AppState;
    const prof = S().getStoreProfile();
    const items = parseSpItems(sp);
    const pbf = (st.supplierPbf || []).find((p) => p.id_pbf === sp.id_pbf || p.nama_pbf === sp.nama_pbf) || {};
    const gol = String(sp.golongan_sp || 'REGULER').toUpperCase();
    const isNarc = gol === 'NARKOTIKA';
    const isEditMode = Boolean(previewOpt && previewOpt._editMode);

    let cfg = resolveEffectiveSpPreviewConfig(sp, (previewOpt && typeof previewOpt === 'object') ? previewOpt : (typeof showPrice === 'object' ? showPrice : null));
    if (showPrice !== undefined && showPrice !== null && typeof showPrice !== 'object') {
      cfg.show_price = Boolean(showPrice);
    }
    if (hideKop !== undefined && hideKop !== null) {
      cfg.hide_kop = Boolean(hideKop);
    }
    if (paperSize) {
      cfg.paper_size = String(paperSize).toUpperCase() === 'A5' ? 'A5' : 'A4';
    }
    const rIdxResolved = (rangkapIdx !== undefined && rangkapIdx !== null) ? Number(rangkapIdx) : Number(cfg.rangkap || 0);

    const seeCostSpA4 = _canSeeCostPro();
    const includePrice = seeCostSpA4 && Boolean(cfg.show_price);
    const effectiveHideKop = Boolean(cfg.hide_kop);
    const isA5 = cfg.paper_size === 'A5';
    const showZat = cfg.show_zat_aktif !== false;
    const showQr = cfg.show_qr !== false;
    const accent = /^#[0-9a-fA-F]{6}$/.test(String(cfg.accent_color || '')) ? cfg.accent_color : '#003d99';

    const estSum = items.reduce((s, it) => s + (Number(it.qty || it.qty_pesan || it.qty_order || 0) * Number(it.hpp_terakhir !== undefined ? it.hpp_terakhir : (it.hpp_unit !== undefined ? it.hpp_unit : (it.hpp || 0)))), 0);

    const baseApotekName = prof.nama_usaha || prof.nama_apotek || 'APOTEK ONS FARMA';
    const baseApotekAddr = [prof.alamat_usaha || prof.alamat || '', prof.kota || '', prof.kode_pos || ''].filter(Boolean).join(', ') || '-';
    const apotekTelp = prof.wa_usaha || prof.telepon_usaha || prof.telp_wa || '-';
    const apotekEmail = prof.email_usaha || '';
    const apotekLogo = typeof S().safeUrl === 'function' ? S().safeUrl(prof.logo_usaha_url || '') : (prof.logo_usaha_url || '');
    const apotekSia = prof.no_sia || '-';
    const spDibuatOleh = String(sp.dibuat_oleh || '').trim();
    const baseApjName = spDibuatOleh || prof.nama_pemilik || prof.nama_apj || 'Apoteker Penanggung Jawab';
    const baseApjSipa = prof.sipa_pemilik || prof.no_sipa || '-';
    const baseApjStra = prof.stra_pemilik || prof.no_stra || '-';
    const baseCity = prof.kota || '-';
    const spTanggalFormatted = S().formatTgl(sp.tanggal || sp.tgl_sp || (S().localYmd ? S().localYmd(0) : _witaYmdSpFallback(0)));
    const pbfMeta = _resolveSpPbfExtra(pbf, sp);
    const totalBaseQty = items.reduce((s, it) => {
      const q = Number(it.qty || it.qty_pesan || it.qty_order || 0);
      const f = _resolveSpItemFaktor(it);
      const base = Number.isFinite(q) ? (q * f) : 0;
      return s + (base > 0 ? base : 0);
    }, 0);

    const apotekName = cfg.kop_title || baseApotekName;
    const apotekAddr = cfg.kop_address || baseApotekAddr;
    const apjName = cfg.signer_name || baseApjName;
    const apjSipa = cfg.signer_sipa || baseApjSipa;
    const apjStra = cfg.signer_stra || baseApjStra;
    const sigCity = cfg.signature_city || baseCity;

    const ctx = {
      NAMA_APOTEK: apotekName,
      NO_SIA: apotekSia,
      GOLONGAN: gol,
      NO_SP: sp.no_sp || '-',
      TANGGAL_SP: spTanggalFormatted,
      NAMA_PBF: sp.nama_pbf || pbf.nama_pbf || '-',
      APJ_NAME: apjName,
      NO_SIPA: apjSipa,
      NO_STRA: apjStra
    };

    // Rangkap Text & Color Tone for Narkotika / BPOM
    let defaultRangkapLabel = '';
    let rangkapBadgeColor = accent;
    let rangkapBgTint = '#f1f5f9';
    if (isNarc) {
      const rNum = Number(rIdxResolved || 1);
      if (rNum === 1) { defaultRangkapLabel = 'RANGKAP 1: ASLI UNTUK DISTRIBUTOR / PEDAGANG BESAR FARMASI (PBF)'; rangkapBadgeColor = '#b91c1c'; rangkapBgTint = '#fef2f2'; }
      else if (rNum === 2) { defaultRangkapLabel = 'RANGKAP 2: ARSIP DINAS KESEHATAN KABUPATEN / KOTA'; rangkapBadgeColor = '#b45309'; rangkapBgTint = '#fffbeb'; }
      else if (rNum === 3) { defaultRangkapLabel = 'RANGKAP 3: ARSIP BALAI BESAR PENGAWAS OBAT DAN MAKANAN (BBPOM)'; rangkapBadgeColor = '#1d4ed8'; rangkapBgTint = '#eff6ff'; }
      else if (rNum === 4) { defaultRangkapLabel = 'RANGKAP 4: ARSIP RESMI APOTEK PEMESAN'; rangkapBadgeColor = '#047857'; rangkapBgTint = '#ecfdf5'; }
      else { defaultRangkapLabel = 'RANGKAP 1: ASLI UNTUK PEDAGANG BESAR FARMASI (PBF)'; rangkapBadgeColor = '#b91c1c'; rangkapBgTint = '#fef2f2'; }
    } else if (gol === 'PSIKOTROPIKA') {
      defaultRangkapLabel = 'SURAT PESANAN KHUSUS PSIKOTROPIKA (ARSIP APOTEK & PBF)';
      rangkapBadgeColor = '#4338ca';
      rangkapBgTint = '#eef2ff';
    } else if (gol === 'PREKURSOR') {
      defaultRangkapLabel = 'SURAT PESANAN KHUSUS OBAT MENGANDUNG PREKURSOR FARMASI';
      rangkapBadgeColor = '#b45309';
      rangkapBgTint = '#fffbeb';
    } else if (gol === 'OOT') {
      defaultRangkapLabel = 'SURAT PESANAN KHUSUS OBAT-OBAT TERTENTU (OOT)';
      rangkapBadgeColor = '#c2410c';
      rangkapBgTint = '#fff7ed';
    } else {
      defaultRangkapLabel = 'LEMBAR ASLI PEMESANAN RESMI APOTEK';
    }

    const bannerLabel = interpolateSpPreviewTokens(cfg.banner_label || defaultRangkapLabel, ctx);
    const kopBadgeSub = interpolateSpPreviewTokens(cfg.kop_badge_sub || 'Format Regulasi CDOB / BPOM', ctx);
    const docTitle = interpolateSpPreviewTokens(cfg.doc_title || spGolTitle(gol), ctx);
    const signerIntro = interpolateSpPreviewTokens(cfg.signer_intro || 'Yang bertanda tangan di bawah ini:', ctx);
    const signerRoleLabel = interpolateSpPreviewTokens(cfg.signer_role_label || 'Apoteker Penanggung Jawab (APJ)', ctx);
    const recipientHeading = interpolateSpPreviewTokens(cfg.recipient_heading || 'Mengajukan Pesanan Kepada:', ctx);
    const bodyIntro = interpolateSpPreviewTokens(cfg.body_intro || 'Agar dikirimkan sediaan farmasi / alat kesehatan untuk keperluan pelayanan kefarmasian di apotek sebagai berikut:', ctx);
    const defaultClosing = 'Obat tersebut di atas akan dipergunakan untuk memenuhi kebutuhan pelayanan kefarmasian di {{NAMA_APOTEK}} (SIA: {{NO_SIA}}). Atas kerja sama dan pengirimannya kami ucapkan terima kasih.';
    const closingText = interpolateSpPreviewTokens(cfg.closing_text || defaultClosing, ctx);
    const sigHeading = interpolateSpPreviewTokens(cfg.signature_heading || 'Pemesan / Apoteker Penanggung Jawab,', ctx);
    const footerTemplateNote = interpolateSpPreviewTokens(cfg.footer_note_default || '', ctx);
    const extraNoteText = interpolateSpPreviewTokens(cfg.custom_extra_note || '', ctx);

    const editableAttr = (field, label, renderedText, placeholderText) => {
      if (!isEditMode) return '';
      const rawFieldVal = field === 'closing_text' ? (cfg.closing_text || defaultClosing) : (cfg[field] || '');
      const hasToken = typeof rawFieldVal === 'string' && rawFieldVal.indexOf('{{') !== -1;
      const phAttr = placeholderText ? ` data-placeholder="${S().esc(placeholderText)}"` : '';
      const tokAttr = hasToken ? ` data-sp-raw-template="${S().esc(rawFieldVal)}"` : '';
      return ` contenteditable="true" spellcheck="false" data-sp-edit-field="${S().esc(field)}" data-sp-orig-rendered="${S().esc(String(renderedText || ''))}"${phAttr}${tokAttr} title="Klik untuk edit ${S().esc(label)}" oninput="window.onSpPaperInlineEdit('${S().escJs(field)}', this)" style="outline:1.5px dashed rgba(37,99,235,0.55);outline-offset:2px;border-radius:3px;background:rgba(239,246,255,0.5);cursor:text;padding:0 2px"`;
    };

    const isBatal = String(sp.status_sp || '').toUpperCase() === 'DIBATALKAN';
    const isDraftLive = String(sp.status_sp || '').toUpperCase() === 'DRAFT_PREVIEW';
    const qrPayload = 'ONS-FARMA|SP|' + (sp.no_sp || '-') + '|' + spTanggalFormatted + '|' + apjName + '|VALID-BPOM';
    const qrVisualHtml = (typeof S().renderSvgQr === 'function')
      ? S().renderSvgQr(qrPayload, 64)
      : '';

    const maxWidth = isA5 ? '560px' : '794px';
    const scaleKey = cfg.font_scale || 'normal';
    const padVal = isA5
      ? (scaleKey === 'compact' ? '14px 18px' : '18px 22px')
      : (scaleKey === 'compact' ? '22px 26px' : (scaleKey === 'large' ? '34px 40px' : '30px 36px'));
    const fontSize = isA5
      ? (scaleKey === 'compact' ? '10px' : '11px')
      : (scaleKey === 'compact' ? '10.5px' : (scaleKey === 'large' ? '13px' : '12px'));
    const tblFontSize = scaleKey === 'compact' ? '10px' : (scaleKey === 'large' ? '11.5px' : '11px');
    const colSpanEmpty = 4 + (showZat ? 1 : 0) + (includePrice ? 2 : 0);
    const colSpanTotal = 4 + (showZat ? 1 : 0) + (includePrice ? 1 : 0);
    const estFinal = Math.round(estSum || sp.estimasi_total || 0);
    const statusLabelDisp = isDraftLive ? 'DRAFT (PRATINJAU)' : String(sp.status_sp || 'MENUNGGU_BARANG');
    const dueDisp = sp.tgl_jatuh_tempo ? S().formatTgl(sp.tgl_jatuh_tempo) : '';

    const isFirstSheet = !(previewOpt && previewOpt._isFirstSheet === false);
    const sheetIdAttr = isFirstSheet ? ' id="spA4PaperSheet"' : '';
    return `<div${sheetIdAttr} class="ons-sp-paper-sheet" style="width:100%;max-width:${maxWidth};margin:0 auto;background:#ffffff;color:#0f172a;padding:${padVal};border:1px solid #cbd5e1;border-top:5px solid ${accent};border-radius:6px;font-family:'Segoe UI',Arial,sans-serif;font-size:${fontSize};line-height:1.48;box-shadow:0 12px 32px rgba(15,23,42,.12);position:relative;box-sizing:border-box">
      ${isBatal ? `
        <div style="position:absolute;top:42%;left:50%;transform:translate(-50%,-50%) rotate(-24deg);border:5px dashed #ef4444;color:#ef4444;font-size:44px;font-weight:900;padding:10px 26px;opacity:0.28;pointer-events:none;letter-spacing:4px;z-index:2">
          DIBATALKAN
        </div>
      ` : (isDraftLive ? `
        <div style="position:absolute;top:44%;left:50%;transform:translate(-50%,-50%) rotate(-24deg);border:4px dashed #2563eb;color:#2563eb;font-size:36px;font-weight:900;padding:8px 22px;opacity:0.10;pointer-events:none;letter-spacing:5px;z-index:1">
          PRATINJAU
        </div>
      ` : '')}

      <!-- KOP SURAT APOTEK RESMI (ATAU SPACE PRE-PRINTED KOP) -->
      ${effectiveHideKop ? `
        <div class="ons-kop-preprinted" style="height:36mm;border:1px dashed #cbd5e1;border-radius:4px;margin-bottom:14px;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:10px;text-transform:uppercase;letter-spacing:1px">
          [ Ruang Cetak Kop Surat Apotek Pre-Printed ]
        </div>
      ` : `
        <div style="border-bottom:3px double #0f172a;padding-bottom:12px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:flex-start;gap:14px">
          <div style="display:flex;align-items:center;gap:12px;min-width:0">
            ${apotekLogo ? `<img src="${S().esc(apotekLogo)}" alt="Logo Apotek" style="width:52px;height:52px;border-radius:10px;object-fit:cover;border:1.5px solid #cbd5e1;flex-shrink:0;background:#fff"/>` : `<div style="width:46px;height:46px;border-radius:10px;background:${accent};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:18px;letter-spacing:.5px;flex-shrink:0">Rx</div>`}
            <div style="min-width:0">
              <div style="font-size:17px;font-weight:900;letter-spacing:.4px;text-transform:uppercase;color:${accent};line-height:1.18"${editableAttr('kop_title', 'Nama Apotek / Kop', apotekName)}>${S().esc(apotekName)}</div>
              <div style="font-size:10.5px;color:#334155;margin-top:2px"${editableAttr('kop_address', 'Alamat Kop Surat', apotekAddr)}>${S().esc(apotekAddr)}</div>
              <div style="font-size:10.5px;color:#475569;margin-top:2px">SIA: <b style="color:#0f172a">${S().esc(apotekSia)}</b> &bull; Telp/WA: ${S().esc(apotekTelp)}${apotekEmail ? ` &bull; ${S().esc(apotekEmail)}` : ''}</div>
            </div>
          </div>
          <div style="text-align:right;font-size:10.5px;flex-shrink:0">
            <div style="display:inline-block;padding:4px 10px;border:1.5px solid ${rangkapBadgeColor};background:${rangkapBgTint};border-radius:4px;font-weight:900;letter-spacing:.5px;color:${rangkapBadgeColor}">${S().esc(gol)}</div>
            <div style="margin-top:4px;color:#475569;font-size:9.5px"${editableAttr('kop_badge_sub', 'Sub-label Kanan Kop', kopBadgeSub)}>${S().esc(kopBadgeSub)}</div>
          </div>
        </div>
      `}

      <!-- WATERMARK / INDIKATOR RANGKAP BPOM -->
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;padding:5px 10px;background:${rangkapBgTint};border:1px solid #cbd5e1;border-left:4px solid ${rangkapBadgeColor};border-radius:3px;margin-bottom:14px;font-size:10px;font-weight:800;color:${rangkapBadgeColor};letter-spacing:.25px">
        <span${editableAttr('banner_label', 'Label Lembar / Rangkap', bannerLabel)}>${S().esc(bannerLabel)}</span>
        <span style="font-family:monospace;font-size:9.5px;color:#334155;background:rgba(255,255,255,0.75);padding:1px 6px;border-radius:3px;border:1px solid #cbd5e1">${S().esc(statusLabelDisp)}</span>
      </div>

      <!-- JUDUL & META SP -->
      <div style="text-align:center;margin-bottom:14px">
        <div style="font-size:${isA5 ? '13.5px' : '15.5px'};font-weight:900;text-decoration:underline;text-underline-offset:4px;letter-spacing:.5px;color:#0f172a"${editableAttr('doc_title', 'Judul Surat Pesanan', docTitle)}>${S().esc(docTitle)}</div>
        <div style="font-size:11.5px;font-family:monospace;margin-top:5px;color:#334155">Nomor SP: <b style="color:${accent};font-size:12px">${S().esc(sp.no_sp || '-')}</b> &nbsp;|&nbsp; Tanggal: <b>${S().esc(spTanggalFormatted)}</b></div>
      </div>

      <!-- BLOK IDENTITAS SIMETRIS APJ VS DISTRIBUTOR PBF -->
      <table style="width:100%;border-collapse:separate;border-spacing:8px 0;margin:0 -8px 14px -8px;font-size:${tblFontSize}">
        <tr>
          <td style="width:50%;vertical-align:top;padding:9px 11px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:5px">
            <div style="font-size:9.5px;font-weight:800;text-transform:uppercase;letter-spacing:.4px;color:${accent};border-bottom:1px solid #e2e8f0;padding-bottom:3px;margin-bottom:5px"${editableAttr('signer_intro', 'Kalimat Pembuka Pemesan', signerIntro)}>${S().esc(signerIntro)}</div>
            <table style="width:100%;border-collapse:collapse;font-size:${tblFontSize}">
              <tr><td style="width:82px;color:#475569;padding:1px 0;vertical-align:top">Nama</td><td style="padding:1px 0">: <b${editableAttr('signer_name', 'Nama Apoteker / Pemesan', apjName)}>${S().esc(apjName)}</b></td></tr>
              <tr><td style="color:#475569;padding:1px 0;vertical-align:top">No. SIPA</td><td style="padding:1px 0;font-family:monospace">: <span${editableAttr('signer_sipa', 'Nomor SIPA', apjSipa)}>${S().esc(apjSipa)}</span></td></tr>
              <tr><td style="color:#475569;padding:1px 0;vertical-align:top">No. STRA</td><td style="padding:1px 0;font-family:monospace">: <span${editableAttr('signer_stra', 'Nomor STRA', apjStra)}>${S().esc(apjStra)}</span></td></tr>
              <tr><td style="color:#475569;padding:1px 0;vertical-align:top">Jabatan</td><td style="padding:1px 0">: <span${editableAttr('signer_role_label', 'Jabatan Pemesan', signerRoleLabel)}>${S().esc(signerRoleLabel)}</span></td></tr>
            </table>
          </td>
          <td style="width:50%;vertical-align:top;padding:9px 11px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:5px">
            <div style="font-size:9.5px;font-weight:800;text-transform:uppercase;letter-spacing:.4px;color:${accent};border-bottom:1px solid #e2e8f0;padding-bottom:3px;margin-bottom:5px"${editableAttr('recipient_heading', 'Heading Penerima PBF', recipientHeading)}>${S().esc(recipientHeading)}</div>
            <div style="font-weight:900;font-size:12.5px;color:#0f172a;margin-bottom:2px">${S().esc(sp.nama_pbf || pbf.nama_pbf || '-')}</div>
            <div style="font-size:10.5px;color:#334155;margin-bottom:2px">Alamat: <b>${S().esc(pbfMeta.alamat || '-')}</b></div>
            <div style="font-size:10px;color:#475569">Izin CDOB: <span style="font-family:monospace;font-weight:700;color:#0f172a">${S().esc(pbfMeta.cdob)}</span>${pbfMeta.npwp && pbfMeta.npwp !== '-' ? ` &bull; NPWP: <span style="font-family:monospace">${S().esc(pbfMeta.npwp)}</span>` : ''}</div>
            <div style="font-size:10px;color:#475569">Telp / Email: ${S().esc(pbfMeta.wa || '-')} / ${S().esc(pbfMeta.email || '-')}</div>
            <div style="font-size:10px;color:#475569;margin-top:2px">Pembayaran: <b>${S().esc(sp.metode_pembayaran || 'KREDIT')}</b>${dueDisp ? ` &bull; Tempo: <b>${S().esc(dueDisp)}</b>` : ''}</div>
          </td>
        </tr>
      </table>

      <div style="margin-bottom:7px;font-size:${tblFontSize};color:#1e293b"${editableAttr('body_intro', 'Kalimat Permintaan Pengiriman', bodyIntro)}>${S().esc(bodyIntro)}</div>

      <!-- TABEL ITEM PESANAN -->
      <table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:${tblFontSize}">
        <thead>
          <tr style="background:${accent};color:#ffffff">
            <th style="border:1px solid ${accent};padding:6px 5px;text-align:center;width:30px">No</th>
            <th style="border:1px solid ${accent};padding:6px 7px;text-align:left">Nama Obat / Bentuk &amp; Kekuatan</th>
            ${showZat ? `<th style="border:1px solid ${accent};padding:6px 7px;text-align:left">Zat Aktif &amp; Gol</th>` : ''}
            <th style="border:1px solid ${accent};padding:6px 5px;text-align:center;width:72px">Satuan</th>
            <th style="border:1px solid ${accent};padding:6px 6px;text-align:right;width:90px">Qty Pesan</th>
            ${includePrice ? `<th style="border:1px solid ${accent};padding:6px 6px;text-align:right;width:96px">Est. HPP Unit</th><th style="border:1px solid ${accent};padding:6px 6px;text-align:right;width:104px">Est. Subtotal</th>` : ''}
          </tr>
        </thead>
        <tbody>
          ${items.length ? items.map((it, idx) => {
            const qty = Number(it.qty || it.qty_pesan || it.qty_order || 0);
            const hpp = Number(it.hpp_terakhir !== undefined ? it.hpp_terakhir : (it.hpp_unit !== undefined ? it.hpp_unit : (it.hpp || 0)));
            const obRef = (st.masterObat || []).find((m) => m.id_obat === it.id_obat) || {};
            const satDisp = it.satuan_pesan || it.satuan_dasar || it.satuan || obRef.satuan_dasar || 'Unit';
            const faktor = _resolveSpItemFaktor(it);
            const baseSat = it.satuan_dasar_obat || obRef.satuan_1 || obRef.satuan_dasar || '';
            const showConv = faktor > 1 && baseSat && baseSat.toLowerCase() !== String(satDisp).toLowerCase();
            const bentukKekuatan = [it.bentuk_sediaan || obRef.bentuk_sediaan || '', it.kekuatan || obRef.kekuatan || ''].filter(Boolean).join(' • ');
            const rowBg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
            return `<tr style="background:${rowBg}">
              <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:center;vertical-align:top">${idx + 1}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 7px;vertical-align:top">
                <div style="font-weight:700;color:#0f172a">${S().esc(it.nama_dagang || obRef.nama_dagang || it.id_obat)}</div>
                ${bentukKekuatan ? `<div style="font-size:9.5px;color:#475569">${S().esc(bentukKekuatan)}</div>` : ''}
                ${it.keterangan ? `<div style="font-size:9.5px;color:#64748b;font-style:italic">Ket: ${S().esc(it.keterangan)}</div>` : ''}
              </td>
              ${showZat ? `<td style="border:1px solid #cbd5e1;padding:6px 7px;color:#334155;vertical-align:top"><div>${S().esc(it.zat_aktif || obRef.zat_aktif || '-')}</div><div style="font-size:9px;color:#64748b">${S().esc(it.golongan_bpom || obRef.golongan_bpom || gol)}</div></td>` : ''}
              <td style="border:1px solid #cbd5e1;padding:6px 5px;text-align:center;vertical-align:top"><div><b>${S().esc(satDisp)}</b></div>${showConv ? `<div style="font-size:9px;color:#64748b">Isi ${faktor} ${S().esc(baseSat)}</div>` : ''}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 6px;text-align:right;vertical-align:top">
                <div style="font-weight:800;font-family:monospace;color:#0f172a">${qty}</div>
                <div style="font-size:8.8px;color:#64748b;font-style:italic">(${S().esc(_spTerbilang(qty))})</div>
                ${showConv ? `<div style="font-size:9px;font-weight:600;color:${accent};font-family:monospace">= ${qty * faktor} ${S().esc(baseSat)}</div>` : ''}
              </td>
              ${includePrice ? `<td style="border:1px solid #cbd5e1;padding:6px 6px;text-align:right;font-family:monospace;vertical-align:top">${S().rp(hpp)}</td><td style="border:1px solid #cbd5e1;padding:6px 6px;text-align:right;font-family:monospace;font-weight:700;vertical-align:top">${S().rp(qty * hpp)}</td>` : ''}
            </tr>`;
          }).join('') : `<tr><td colspan="${colSpanEmpty}" style="border:1px solid #cbd5e1;padding:16px;text-align:center;color:#64748b;font-style:italic">Belum ada item obat pada Surat Pesanan ini. Tambahkan produk dari katalog di panel kiri.</td></tr>`}
          ${includePrice ? `
            <tr style="background:#f1f5f9">
              <td colspan="${colSpanTotal}" style="border:1px solid #94a3b8;padding:7px;text-align:right;font-weight:800;color:#0f172a">
                TOTAL ESTIMASI NILAI PESANAN (${items.length} jenis &bull; ${totalBaseQty} qty)
                ${estFinal > 0 ? `<div style="font-size:9.2px;font-weight:500;font-style:italic;color:#475569;margin-top:2px">Terbilang: ${S().esc(_spTerbilang(estFinal))} rupiah</div>` : ''}
              </td>
              <td style="border:1px solid #94a3b8;padding:7px;text-align:right;font-weight:900;font-family:monospace;color:${accent};font-size:12px">${S().rp(estFinal)}</td>
            </tr>
          ` : `
            <tr style="background:#f8fafc">
              <td colspan="${colSpanEmpty}" style="border:1px solid #cbd5e1;padding:5px 8px;text-align:right;font-size:9.5px;color:#475569">Jumlah Item Dipesan: <b style="color:#0f172a">${items.length} jenis produk</b> &bull; Total Kuantitas: <b style="color:#0f172a">${totalBaseQty}</b> (${S().esc(_spTerbilang(totalBaseQty))})</td>
            </tr>
          `}
        </tbody>
      </table>

      ${sp.catatan ? `<div style="margin-bottom:8px;padding:6px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-left:3.5px solid ${accent};border-radius:3px;font-size:10.5px"><b>Catatan Pengadaan:</b> ${S().esc(sp.catatan)}</div>` : ''}
      ${(footerTemplateNote || isEditMode) ? `<div style="margin-bottom:8px;padding:6px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-left:3.5px solid #64748b;border-radius:3px;font-size:10.5px"><b>Syarat &amp; Ketentuan Pengiriman:</b> <span${editableAttr('footer_note_default', 'Syarat Baku Pengiriman', footerTemplateNote, 'Klik untuk menulis syarat pengiriman standar (mis. ED min. 2 tahun / sertakan faktur asli)...')}>${S().esc(footerTemplateNote || '')}</span></div>` : ''}
      ${(extraNoteText || isEditMode) ? `<div style="margin-bottom:10px;padding:6px 10px;border:1px dashed #cbd5e1;border-radius:4px;font-size:10px;color:#334155"><b>Informasi Tambahan:</b> <span${editableAttr('custom_extra_note', 'Info Tambahan Preview', extraNoteText, 'Tambahkan info tambahan bila perlu (kosongkan jika tidak dipakai)...')}>${S().esc(extraNoteText || '')}</span></div>` : ''}

      <div style="font-size:10.5px;color:#334155;margin-bottom:16px"${editableAttr('closing_text', 'Kalimat Penutup Surat', closingText)}>${S().esc(closingText)}</div>

      <!-- TANDA TANGAN APJ, STEMPEL PBF & VERIFIKASI QR CODE -->
      <table style="width:100%;border-collapse:collapse;margin-top:12px">
        <tr>
          <td style="width:${showQr ? '36%' : '30%'};vertical-align:bottom;padding-right:10px">
            ${showQr ? `
              <div style="display:flex;align-items:center;gap:8px;border:1px solid #cbd5e1;padding:6px 9px;border-radius:5px;background:#f8fafc;max-width:255px">
                <div style="flex-shrink:0;line-height:0">${qrVisualHtml}</div>
                <div style="font-size:9px;color:#475569;line-height:1.35;min-width:0">
                  <div style="color:${accent};font-weight:800">Verifikasi Digital BPOM</div>
                  <div style="font-family:monospace;font-size:8.5px;word-break:break-all">${S().esc(sp.no_sp || '-')}</div>
                  <div>Status: <b>${S().esc(statusLabelDisp)}</b></div>
                  <div style="color:#64748b">Pindai QR untuk validasi</div>
                </div>
              </div>
            ` : ''}
          </td>
          <td style="width:${isA5 ? '26%' : '28%'};vertical-align:bottom;text-align:center;padding:0 6px">
            <div style="border:1px dashed #cbd5e1;border-radius:5px;padding:6px 8px;background:#fafafa">
              <div style="font-size:9px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.3px">Diterima PBF / Sales</div>
              <div style="height:42px"></div>
              <div style="border-top:1px solid #94a3b8;padding-top:3px;font-size:9px;color:#475569">Nama, Tgl &amp; Stempel</div>
            </div>
          </td>
          <td style="width:${isA5 ? '38%' : '36%'};vertical-align:bottom;text-align:center;padding-left:10px">
            <div style="font-size:10.5px;color:#334155"><span${editableAttr('signature_city', 'Kota Penandatangan', sigCity)}>${S().esc(sigCity)}</span>, ${spTanggalFormatted}</div>
            <div style="font-weight:800;font-size:10.5px;color:#0f172a;margin-top:2px"${editableAttr('signature_heading', 'Jabatan Di Atas Tanda Tangan', sigHeading)}>${S().esc(sigHeading)}</div>
            <div style="height:46px;display:flex;align-items:flex-end;justify-content:center;color:#cbd5e1;font-size:8.5px;letter-spacing:1px">Stempel &amp; Tanda Tangan APJ</div>
            <div style="font-weight:900;text-decoration:underline;color:#0f172a">${S().esc(apjName)}</div>
            <div style="font-size:10px;color:#334155;font-family:monospace">SIPA: ${S().esc(apjSipa)}</div>
            <div style="font-size:10px;color:#334155;font-family:monospace">STRA: ${S().esc(apjStra)}</div>
          </td>
        </tr>
      </table>
    </div>`;
  }

  function _getFilteredSuratPesanan() {
    const st = S().AppState;
    const allSp = st.suratPesanan || [];
    const q = spSearchQ.trim().toLowerCase();
    const qTokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const matchSpQuery = (sp, tokens) => {
      if (!tokens.length) return true;
      const itemsText = parseSpItems(sp).map((x) => `${x.nama_dagang || ''} ${x.zat_aktif || ''} ${x.golongan_bpom || ''} ${x.satuan_dasar || ''} ${x.id_obat || ''} ${x.keterangan || ''}`).join(' ');
      const isoDate = (S().normalizeDateIso ? S().normalizeDateIso(sp.tanggal || sp.tgl_sp) : '') || String(sp.tanggal || sp.tgl_sp || '').slice(0, 10);
      const dispDate = isoDate ? S().formatTgl(isoDate) : '';
      const hay = `${sp.id_sp || ''} ${sp.no_sp || ''} ${sp.nama_pbf || ''} ${sp.id_pbf || ''} ${sp.no_faktur_pbf || ''} ${sp.golongan_sp || ''} ${sp.metode_pembayaran || ''} ${sp.status_sp || ''} ${sp.dibuat_oleh || ''} ${sp.catatan || ''} ${sp.tgl_diterima || ''} ${isoDate} ${dispDate} ${itemsText}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    };
    return allSp.filter((sp) => {
      const s = String(sp.status_sp || 'MENUNGGU_BARANG').toUpperCase();
      if (spFilterStatus === 'MENUNGGU' && (s === 'SELESAI_DITERIMA' || s === 'DITERIMA_SEBAGIAN' || s === 'DIBATALKAN')) return false;
      if (spFilterStatus === 'SEBAGIAN' && s !== 'DITERIMA_SEBAGIAN') return false;
      if (spFilterStatus === 'SELESAI' && s !== 'SELESAI_DITERIMA') return false;
      if (spFilterStatus === 'BATAL' && s !== 'DIBATALKAN') return false;
      if (spFilterStatus !== 'BATAL' && spFilterStatus !== 'SEMUA' && s === 'DIBATALKAN') return false;
      if (spFilterPbf && sp.id_pbf !== spFilterPbf && sp.nama_pbf !== spFilterPbf) return false;
      if (spFilterGol && spFilterGol !== 'SEMUA' && String(sp.golongan_sp || 'REGULER').toUpperCase() !== spFilterGol) return false;
      const tStr = (S().normalizeDateIso ? S().normalizeDateIso(sp.tanggal || sp.tgl_sp) : '') || String(sp.tanggal || sp.tgl_sp || '').slice(0, 10);
      if (spDateFrom && (!tStr || tStr < spDateFrom)) return false;
      if (spDateTo && (!tStr || tStr > spDateTo)) return false;
      if (!matchSpQuery(sp, qTokens)) return false;
      return true;
    });
  }

  function _pruneSpSelectedIds(activeRows) {
    if (!spSelectedIds.size) return;
    const rows = Array.isArray(activeRows) ? activeRows : (_getFilteredSuratPesanan ? _getFilteredSuratPesanan() : (S().AppState.suratPesanan || []));
    const activeIds = new Set(rows.map((sp) => sp && sp.id_sp).filter(Boolean));
    Array.from(spSelectedIds).forEach((id) => {
      if (!activeIds.has(id)) spSelectedIds.delete(id);
    });
  }

  const SP_WAITING_STATUSES = new Set(['', 'MENUNGGU_BARANG', 'TERBIT', 'DIKIRIM_PBF']);

  function _isSpWaitingStatus(sp) {
    if (typeof S === 'function' && S() && typeof S().isSpWaitingStatus === 'function') {
      return S().isSpWaitingStatus(sp);
    }
    return SP_WAITING_STATUSES.has(String((sp && sp.status_sp) || '').trim().toUpperCase());
  }

  function renderSuratPesananTab() {
    const st = S().AppState;
    const seeCost = _canSeeCostPro();
    const prof = (S().getStoreProfile && S().getStoreProfile()) || {};
    const allSp = st.suratPesanan || [];
    const q = spSearchQ.trim().toLowerCase();
    const drafts = loadSpLocalDrafts();

    const waitingCnt = allSp.filter(_isSpWaitingStatus).length;
    const partialCnt = allSp.filter((s) => s.status_sp === 'DITERIMA_SEBAGIAN').length;
    const doneCnt = allSp.filter((s) => s.status_sp === 'SELESAI_DITERIMA').length;
    const batalCnt = allSp.filter((s) => s.status_sp === 'DIBATALKAN').length;

    // Counts by Golongan BPOM
    const regulerCnt = allSp.filter((s) => String(s.golongan_sp || 'REGULER').toUpperCase() === 'REGULER').length;
    const prekursorCnt = allSp.filter((s) => String(s.golongan_sp || '').toUpperCase() === 'PREKURSOR').length;
    const ootCnt = allSp.filter((s) => String(s.golongan_sp || '').toUpperCase() === 'OOT').length;
    const psikotropikaCnt = allSp.filter((s) => String(s.golongan_sp || '').toUpperCase() === 'PSIKOTROPIKA').length;
    const narkotikaCnt = allSp.filter((s) => String(s.golongan_sp || '').toUpperCase() === 'NARKOTIKA').length;

    const totalNilaiAllSp = allSp.reduce((sum, sp) => sum + Number(sp.estimasi_total || 0), 0);

    const matchSpQuery = (sp, tokens) => {
      if (!tokens.length) return true;
      const itemsText = parseSpItems(sp).map((x) => `${x.nama_dagang || ''} ${x.zat_aktif || ''} ${x.golongan_bpom || ''} ${x.satuan_dasar || ''} ${x.id_obat || ''} ${x.keterangan || ''}`).join(' ');
      const isoDate = (S().normalizeDateIso ? S().normalizeDateIso(sp.tanggal || sp.tgl_sp) : '') || String(sp.tanggal || sp.tgl_sp || '').slice(0, 10);
      const dispDate = isoDate ? S().formatTgl(isoDate) : '';
      const hay = `${sp.id_sp || ''} ${sp.no_sp || ''} ${sp.nama_pbf || ''} ${sp.id_pbf || ''} ${sp.no_faktur_pbf || ''} ${sp.golongan_sp || ''} ${sp.metode_pembayaran || ''} ${sp.status_sp || ''} ${sp.dibuat_oleh || ''} ${sp.catatan || ''} ${sp.tgl_diterima || ''} ${isoDate} ${dispDate} ${itemsText}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    };
    const qTokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const archiveQueryOnlyCount = qTokens.length ? allSp.filter((sp) => matchSpQuery(sp, qTokens)).length : 0;

    const rows = _getFilteredSuratPesanan();
    _pruneSpSelectedIds(rows);

    if (spSearchRestoreSel) {
      const restore = spSearchRestoreSel;
      spSearchRestoreSel = null;
      const tryRestore = () => {
        const el = document.getElementById('spArchiveSearchInp');
        if (el) {
          el.focus();
          try { el.setSelectionRange(restore.start, restore.end); } catch (_) {}
        }
      };
      if (typeof global.requestAnimationFrame === 'function') global.requestAnimationFrame(tryRestore);
      else setTimeout(tryRestore, 0);
    }

    const totalNilaiPesanan = rows.reduce((sum, sp) => sum + Number(sp.estimasi_total || 0), 0);
    const selectedNilaiPesanan = spSelectedIds.size > 0
      ? rows.reduce((sum, sp) => sum + (spSelectedIds.has(sp.id_sp) ? Number(sp.estimasi_total || 0) : 0), 0)
      : 0;
    const allVisibleSelected = rows.length > 0 && rows.every((sp) => spSelectedIds.has(sp.id_sp));

    // Compute flat items count and suppliers count for badges
    const flatItems = [];
    rows.forEach((sp) => {
      parseSpItems(sp).forEach((it) => {
        flatItems.push({ sp, it });
      });
    });
    const pbfMap = {};
    rows.forEach((sp) => {
      const pId = sp.id_pbf || sp.nama_pbf || 'LAIN';
      if (!pbfMap[pId]) pbfMap[pId] = true;
    });
    const uniquePbfCount = Object.keys(pbfMap).length;

    return `<div class="space-y-4">
      <!-- 4 ENTERPRISE KPI STAT CARDS -->
      <div class="ons-cockpit-strip mb-4">
        <div onclick="window.setSpQuickPill('STATUS','SEMUA')" class="ons-cockpit-card cursor-pointer transition-all ${(spFilterStatus === 'SEMUA' && spFilterGol === 'SEMUA') ? 'is-selected' : ''}">
          <span class="ons-cockpit-label">Total Pesanan (SP)</span>
          <span class="ons-cockpit-val font-mono-num text-slate-900 dark:text-white">${allSp.length} <span class="text-xs font-normal text-slate-500">SP</span></span>
        </div>

        <div onclick="window.setSpQuickPill('STATUS','MENUNGGU')" class="ons-cockpit-card cursor-pointer transition-all ${spFilterStatus === 'MENUNGGU' ? 'is-selected' : ''}">
          <span class="ons-cockpit-label">Menunggu Pengiriman</span>
          <span class="ons-cockpit-val font-mono-num text-amber-600">${waitingCnt} <span class="text-xs font-normal text-slate-500">SP</span></span>
        </div>

        <div onclick="window.setSpQuickPill('STATUS','SEBAGIAN')" class="ons-cockpit-card cursor-pointer transition-all ${spFilterStatus === 'SEBAGIAN' ? 'is-selected' : ''}">
          <span class="ons-cockpit-label">Diterima Sebagian</span>
          <span class="ons-cockpit-val font-mono-num text-blue-700 dark:text-sky-400">${partialCnt} <span class="text-xs font-normal text-slate-500">SP</span></span>
        </div>

        <div onclick="window.setSpQuickPill('STATUS','SELESAI')" class="ons-cockpit-card cursor-pointer transition-all ${spFilterStatus === 'SELESAI' ? 'is-selected' : ''}">
          <span class="ons-cockpit-label">Selesai Diterima</span>
          <span class="ons-cockpit-val font-mono-num text-emerald-600">${doneCnt} <span class="text-xs font-normal text-slate-500">SP</span></span>
        </div>
      </div>

      <!-- MAIN CONTROL CONTAINER -->
      <div class="ons-card p-3 sm:p-4 space-y-3.5">
        <!-- 1. SEGMENTED VIEW SWITCHER & BULK ACTIONS -->
        <div class="flex flex-wrap items-center justify-between gap-2.5 border-b pb-3" style="border-color:var(--ons-border)">
          <div class="flex flex-wrap sm:inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1">
            <button type="button" onclick="window.setSpViewMode('PESANAN')" class="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs rounded-lg font-bold transition-all ${spViewMode === 'PESANAN' ? 'bg-slate-900 text-white dark:bg-slate-700 dark:text-white' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}">
              <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              <span>Daftar Pesanan (SP)</span>
              <span class="text-xs py-0.5 px-1.5 rounded-full font-mono-num ${spViewMode === 'PESANAN' ? 'bg-white/20 text-white dark:bg-slate-900 dark:text-slate-200' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}">${rows.length}</span>
            </button>
            <button type="button" onclick="window.setSpViewMode('PRODUK')" class="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs rounded-lg font-bold transition-all ${spViewMode === 'PRODUK' ? 'bg-slate-900 text-white dark:bg-slate-700 dark:text-white' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}">
              <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>
              <span>Rincian Produk</span>
              <span class="text-xs py-0.5 px-1.5 rounded-full font-mono-num ${spViewMode === 'PRODUK' ? 'bg-white/20 text-white dark:bg-slate-900 dark:text-slate-200' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}">${flatItems.length}</span>
            </button>
            <button type="button" onclick="window.setSpViewMode('SUPPLIER')" class="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs rounded-lg font-bold transition-all ${spViewMode === 'SUPPLIER' ? 'bg-slate-900 text-white dark:bg-slate-700 dark:text-white' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}">
              <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/><path d="M13 8h4"/><path d="M13 12h4"/><path d="M13 16h4"/></svg>
              <span>Rekap Supplier</span>
              <span class="text-xs py-0.5 px-1.5 rounded-full font-mono-num ${spViewMode === 'SUPPLIER' ? 'bg-white/20 text-white dark:bg-slate-900 dark:text-slate-200' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}">${uniquePbfCount}</span>
            </button>
          </div>

          <div class="flex items-center gap-2">
            ${spSelectedIds.size ? `<button type="button" onclick="window.deleteBulkSelectedSp()" class="ons-btn text-xs py-1.5 px-3 text-rose-600 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 font-bold rounded-xl shadow-sm hover:bg-rose-100 transition" title="Hapus seluruh SP yang dicentang"><svg class="w-3.5 h-3.5 mr-1 inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>Hapus ${spSelectedIds.size} SP Terpilih</button>` : ''}
            <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-xs shadow-xs">
              ${spSelectedIds.size > 0 ? `
                <span class="text-slate-400">Terpilih:</span>
                <b class="font-mono-num text-slate-800 dark:text-slate-200">${spSelectedIds.size} SP</b>
                <span class="text-slate-300 dark:text-slate-600">•</span>
                <span class="text-slate-400">Nilai Terpilih:</span>
                <b class="font-mono-num text-blue-600 dark:text-blue-400 font-extrabold">${seeCost ? S().rp(selectedNilaiPesanan) : '*** Terbatas'}</b>
              ` : `
                <span class="text-slate-400">Terfilter:</span>
                <b class="font-mono-num text-slate-800 dark:text-slate-200">${rows.length} SP</b>
                <span class="text-slate-300 dark:text-slate-600">•</span>
                <span class="text-slate-400">Total Nilai:</span>
                <b class="font-mono-num text-blue-600 dark:text-blue-400 font-extrabold">${seeCost ? S().rp(totalNilaiPesanan) : '*** Terbatas'}</b>
              `}
            </div>
          </div>
        </div>

        <!-- 2. QUICK FILTER PILLS HORIZONTAL RIBBON (v18.86.0) -->
        <div class="ons-quick-pills-ribbon" role="toolbar" aria-label="Filter Cepat Status dan Golongan SP">
          <button type="button" onclick="window.setSpQuickPill('STATUS', 'SEMUA')" class="ons-quick-pill ${(spFilterStatus === 'SEMUA' && spFilterGol === 'SEMUA') ? 'is-active' : ''}">
            <span>Semua Pesanan</span>
            <span class="ons-quick-pill-badge">${allSp.length}</span>
          </button>
          <button type="button" onclick="window.setSpQuickPill('STATUS', 'MENUNGGU')" class="ons-quick-pill tone-warn ${spFilterStatus === 'MENUNGGU' ? 'is-active' : ''}">
            <span class="w-2 h-2 rounded-full bg-amber-500 shrink-0"></span>
            <span>Menunggu PBF</span>
            <span class="ons-quick-pill-badge">${waitingCnt}</span>
          </button>
          <button type="button" onclick="window.setSpQuickPill('STATUS', 'SEBAGIAN')" class="ons-quick-pill ${spFilterStatus === 'SEBAGIAN' ? 'is-active' : ''}">
            <span class="w-2 h-2 rounded-full bg-sky-500 shrink-0"></span>
            <span>Diterima Sebagian</span>
            <span class="ons-quick-pill-badge">${partialCnt}</span>
          </button>
          <button type="button" onclick="window.setSpQuickPill('STATUS', 'SELESAI')" class="ons-quick-pill tone-emerald ${spFilterStatus === 'SELESAI' ? 'is-active' : ''}">
            <span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
            <span>Selesai Diterima</span>
            <span class="ons-quick-pill-badge">${doneCnt}</span>
          </button>
          <button type="button" onclick="window.setSpQuickPill('GOL', 'REGULER')" class="ons-quick-pill tone-emerald ${spFilterGol === 'REGULER' ? 'is-active' : ''}">
            <span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
            <span>Reguler Bebas</span>
            <span class="ons-quick-pill-badge">${regulerCnt}</span>
          </button>
          <button type="button" onclick="window.setSpQuickPill('GOL', 'PREKURSOR')" class="ons-quick-pill tone-warn ${spFilterGol === 'PREKURSOR' ? 'is-active' : ''}">
            <span class="w-2 h-2 rounded-full bg-amber-500 shrink-0"></span>
            <span>Prekursor</span>
            <span class="ons-quick-pill-badge">${prekursorCnt}</span>
          </button>
          <button type="button" onclick="window.setSpQuickPill('GOL', 'OOT')" class="ons-quick-pill tone-warn ${spFilterGol === 'OOT' ? 'is-active' : ''}">
            <span class="w-2 h-2 rounded-full bg-orange-500 shrink-0"></span>
            <span>OOT</span>
            <span class="ons-quick-pill-badge">${ootCnt}</span>
          </button>
          <button type="button" onclick="window.setSpQuickPill('GOL', 'PSIKOTROPIKA')" class="ons-quick-pill tone-danger ${spFilterGol === 'PSIKOTROPIKA' ? 'is-active' : ''}">
            <span class="w-2 h-2 rounded-full bg-indigo-500 shrink-0"></span>
            <span>Psikotropika</span>
            <span class="ons-quick-pill-badge">${psikotropikaCnt}</span>
          </button>
          <button type="button" onclick="window.setSpQuickPill('GOL', 'NARKOTIKA')" class="ons-quick-pill tone-danger ${spFilterGol === 'NARKOTIKA' ? 'is-active' : ''}">
            <span class="w-2 h-2 rounded-full bg-rose-500 shrink-0"></span>
            <span>Narkotika</span>
            <span class="ons-quick-pill-badge">${narkotikaCnt}</span>
          </button>
          ${batalCnt > 0 ? `
          <button type="button" onclick="window.setSpQuickPill('STATUS', 'BATAL')" class="ons-quick-pill tone-danger ${spFilterStatus === 'BATAL' ? 'is-active' : ''}">
            <span class="w-2 h-2 rounded-full bg-rose-500 shrink-0"></span>
            <span>Dibatalkan</span>
            <span class="ons-quick-pill-badge">${batalCnt}</span>
          </button>` : ''}
          <button type="button" onclick="window.openSpDraftModal()" class="ons-quick-pill">
            <svg class="w-3.5 h-3.5 shrink-0 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            <span>Draft Tersimpan</span>
            <span class="ons-quick-pill-badge">${drafts.length}</span>
          </button>
        </div>

        <!-- 3. SEARCH & FILTER CONTROLS TOOLBAR -->
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-2 w-full md:flex-1 md:min-w-0">
            <!-- Search Input with icon -->
            <div class="relative w-full sm:flex-1 sm:min-w-[220px]">
              <input id="spArchiveSearchInp" class="ons-input text-xs pl-8 pr-7 py-2 w-full rounded-xl" placeholder="Cari No. SP, PBF, nama obat, zat aktif, no. faktur, catatan, tanggal..." value="${S().esc(spSearchQ)}" oninput="window.setSpSearchQ(this.value, this)"/>
              <svg class="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
              ${spSearchQ ? `<button type="button" onclick="window.setSpSearchQ('');" class="absolute right-2 top-2.5 text-slate-400 hover:text-slate-600 p-0.5" title="Bersihkan pencarian">&times;</button>` : ''}
            </div>

            <!-- PBF Supplier Filter -->
            <select aria-label="Filter Supplier PBF" class="ons-select text-xs py-2 rounded-xl w-full sm:w-44" onchange="window.setSpFilterPbf(this.value)">
              <option value="">Semua PBF (${(st.supplierPbf || []).length})</option>
              ${(st.supplierPbf || []).map((p) => `<option value="${S().esc(p.id_pbf)}" ${spFilterPbf === p.id_pbf ? 'selected' : ''}>${S().esc(p.nama_pbf)}</option>`).join('')}
            </select>

            <!-- Date Range Picker with Quick Presets -->
            <div class="w-full sm:w-auto inline-flex flex-wrap items-center gap-1 px-2 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs shadow-xs">
              <svg class="w-3.5 h-3.5 ml-1 text-slate-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              <input type="date" aria-label="Filter Tanggal SP Dari" class="ons-input border-0 bg-transparent text-xs px-1.5 py-0.5 focus:ring-0 w-auto min-w-[122px] text-slate-700 dark:text-slate-200 font-mono-num" value="${S().esc(spDateFrom)}" onchange="window.setSpDateRange('from', this.value)"/>
              <span class="text-slate-300 dark:text-slate-600">&ndash;</span>
              <input type="date" aria-label="Filter Tanggal SP Sampai" class="ons-input border-0 bg-transparent text-xs px-1.5 py-0.5 focus:ring-0 w-auto min-w-[122px] text-slate-700 dark:text-slate-200 font-mono-num" value="${S().esc(spDateTo)}" onchange="window.setSpDateRange('to', this.value)"/>
              ${(spDateFrom || spDateTo) ? `<button type="button" onclick="window.setSpQuickDate('ALL')" class="text-xs px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 font-bold" title="Reset Rentang Tanggal">&times;</button>` : ''}
            </div>

            <!-- Quick Date Chips -->
            <div class="hidden xl:inline-flex items-center gap-1 text-xs">
              <button type="button" onclick="window.setSpQuickDate('MONTH')" class="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300">Bulan Ini</button>
              <button type="button" onclick="window.setSpQuickDate('7D')" class="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300">7 Hari</button>
            </div>
          </div>

          <!-- Draft Shortcut (Aksi Excel & Buat SP sudah ada di banner atas) -->
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" onclick="window.openSpDraftModal()" aria-label="Lihat Draft Surat Pesanan" class="ons-btn text-xs py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:text-emerald-600 transition flex items-center gap-1.5 shadow-xs">
              <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              <span>Draft</span>
              <span class="px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 font-bold text-xs font-mono-num">${drafts.length}</span>
            </button>
          </div>
        </div>

        <!-- 4. DATA TABLES -->
        ${q && !rows.length && archiveQueryOnlyCount > 0 ? `
          <div class="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="text-amber-800 dark:text-amber-200">Ditemukan <b>${archiveQueryOnlyCount} Surat Pesanan</b> yang cocok dengan <b>"${S().esc(spSearchQ)}"</b> di arsip (tersembunyi oleh filter status/tanggal/PBF saat ini).</span>
            <button type="button" onclick="window.resetSpArchiveFilters()" class="ons-btn ons-btn-amber text-xs py-1 px-3 font-bold">Tampilkan Semua Hasil Arsip</button>
          </div>
        ` : (q && rows.length ? `
          <div class="text-[11px] flex flex-wrap items-center justify-between gap-2 px-1" style="color:var(--ons-text-soft)">
            <span>Menampilkan <b>${rows.length}</b> arsip Surat Pesanan cocok dengan <b>"${S().esc(spSearchQ)}"</b>.</span>
            ${(spFilterStatus !== 'SEMUA' || spFilterGol !== 'SEMUA' || spFilterPbf || spDateFrom || spDateTo) ? `<button type="button" onclick="window.resetSpArchiveFilters()" class="text-blue-600 dark:text-blue-400 font-bold hover:underline">Reset filter status &amp; tanggal</button>` : ''}
          </div>
        ` : '')}
          <div class="ons-sp-table-outer ${spViewMode === 'PESANAN' ? '' : 'ons-table-wrap overflow-x-auto rounded-xl border'}" ${spViewMode === 'PESANAN' ? '' : 'style="border-color:var(--ons-border)"'}>
          ${spViewMode === 'PRODUK' ? `
            <table class="ons-table ons-table-sticky-col">
              <thead>
                <tr>
                  <th class="w-10">No.</th>
                  <th>Nama Produk / Obat</th>
                  <th>No. SP</th>
                  <th>Tanggal</th>
                  <th>Supplier PBF</th>
                  <th class="text-right">Qty Pesan</th>
                  <th>Satuan</th>
                  <th class="text-right">Est. HPP Unit</th>
                  <th class="text-right">Subtotal</th>
                  <th>Status</th>
                  <th class="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${(() => {
                  if (!flatItems.length) return S().renderEmptyState({
                    icon: 'receipt',
                    tone: 'blue',
                    title: 'Belum Ada Rincian Produk',
                    desc: 'Tidak ada produk pesanan yang cocok dengan filter saat ini.',
                    actionLabel: '+ Buat Pesanan Baru',
                    actionOnClick: 'window.openCreateSpModal()',
                    colspan: 11
                  });
                  return flatItems.map((row, idx) => {
                    const it = row.it;
                    const sp = row.sp;
                    const qty = Number(it.qty || it.qty_pesan || 0);
                    const hpp = Number(it.hpp_terakhir !== undefined ? it.hpp_terakhir : (it.hpp_unit || 0));
                    const satDisp = it.satuan_pesan || it.satuan_dasar || it.satuan || 'Unit';
                    const faktor = _resolveSpItemFaktor(it);
                    const baseSat = it.satuan_dasar_obat || '';
                    return `<tr class="cursor-pointer hover:bg-blue-50/50 dark:hover:bg-slate-800/50 transition-colors" onclick="window.openSpDetailModal('${S().escJs(sp.id_sp)}')">
                      <td class="font-mono-num text-xs text-slate-400">${idx + 1}.</td>
                      <td class="text-xs">
                        <div class="font-bold text-slate-900 dark:text-white">${S().esc(it.nama_dagang || it.id_obat)}</div>
                        ${it.zat_aktif ? `<div class="text-[10.5px] text-slate-400">${S().esc(it.zat_aktif)}</div>` : ''}
                      </td>
                      <td class="font-mono-num text-xs font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">${S().esc(sp.no_sp)}</td>
                      <td class="text-xs font-mono-num whitespace-nowrap">${S().formatTgl(sp.tanggal || sp.tgl_sp || '')}</td>
                      <td class="text-xs font-medium text-slate-700 dark:text-slate-300">${S().esc(sp.nama_pbf || '-')}</td>
                      <td class="font-mono-num text-xs font-extrabold text-right text-slate-900 dark:text-white"><div>${qty}</div>${faktor > 1 && baseSat ? `<div class="text-[10px] font-normal text-slate-400">(${qty * faktor} ${S().esc(baseSat)})</div>` : ''}</td>
                      <td class="text-xs text-slate-500"><div>${S().esc(satDisp)}</div>${faktor > 1 && baseSat ? `<div class="text-[10px] text-slate-400">×${faktor} ${S().esc(baseSat)}</div>` : ''}</td>
                      <td class="font-mono-num text-xs text-right text-slate-600 dark:text-slate-400">${seeCost ? S().rp(hpp) : '*** Terbatas'}</td>
                      <td class="font-mono-num text-xs font-extrabold text-right text-blue-600 dark:text-blue-400">${seeCost ? S().rp(qty * hpp) : '*** Terbatas'}</td>
                      <td>${spStatusBadge(sp.status_sp)}</td>
                      <td onclick="event.stopPropagation()" class="text-right">
                        <button type="button" onclick="window.openSpDetailModal('${S().escJs(sp.id_sp)}')" class="ons-btn ons-btn-ghost text-[11px] py-1 px-2.5 rounded-lg font-semibold">Detail SP</button>
                      </td>
                    </tr>`;
                  }).join('');
                })()}
              </tbody>
            </table>
          ` : spViewMode === 'SUPPLIER' ? `
            <table class="ons-table ons-table-sticky-col">
              <thead>
                <tr>
                  <th class="w-10">No.</th>
                  <th>Supplier / Distributor PBF</th>
                  <th class="text-right">Jumlah SP</th>
                  <th class="text-right">Total Item Produk</th>
                  <th class="text-right">Total Nilai Pesanan</th>
                  <th>Kontak Sales</th>
                  <th class="text-right">Aksi Cepat</th>
                </tr>
              </thead>
              <tbody>
                ${(() => {
                  const pbfAgg = {};
                  rows.forEach((sp) => {
                    const pId = sp.id_pbf || sp.nama_pbf || 'LAIN';
                    if (!pbfAgg[pId]) pbfAgg[pId] = { id: pId, nama: sp.nama_pbf || 'PBF', spList: [], totalItem: 0, totalRp: 0 };
                    pbfAgg[pId].spList.push(sp);
                    const items = parseSpItems(sp);
                    pbfAgg[pId].totalItem += items.length;
                    pbfAgg[pId].totalRp += Number(sp.estimasi_total || 0);
                  });
                  const pbfRows = Object.values(pbfAgg);
                  if (!pbfRows.length) return S().renderEmptyState({
                    icon: 'users',
                    tone: 'blue',
                    title: 'Belum Ada Rekap Supplier',
                    desc: 'Tidak ada supplier yang memiliki pesanan pada filter saat ini.',
                    actionLabel: '+ Buat Pesanan Baru',
                    actionOnClick: 'window.openCreateSpModal()',
                    colspan: 7
                  });
                  return pbfRows.map((p, idx) => {
                    const pRef = (st.supplierPbf || []).find((x) => x.id_pbf === p.id || x.nama_pbf === p.nama) || {};
                    const waDigits = typeof S().normalizeWa62 === 'function'
                      ? S().normalizeWa62(pRef.kontak_wa || '')
                      : String(pRef.kontak_wa || '').replace(/\D/g, '').replace(/^0/, '62').replace(/^8/, '628');
                    const waUrl = typeof S().buildWaUrl === 'function' ? S().buildWaUrl(pRef.kontak_wa || '') : (waDigits ? ('https://wa.me/' + waDigits) : '');
                    return `<tr class="cursor-pointer hover:bg-blue-50/50 dark:hover:bg-slate-800/50 transition-colors" onclick="window.setSpFilterPbf('${S().escJs(p.id)}');window.setSpViewMode('PESANAN');">
                      <td class="font-mono-num text-xs text-slate-400">${idx + 1}.</td>
                      <td class="text-xs">
                        <div class="font-bold text-blue-700 dark:text-blue-300">${S().esc(p.nama)}</div>
                        ${pRef.kode_cdob ? `<div class="text-[10px] text-slate-400 font-mono-num">CDOB: ${S().esc(pRef.kode_cdob)}</div>` : ''}
                      </td>
                      <td class="font-mono-num text-xs font-bold text-right">${p.spList.length} SP</td>
                      <td class="font-mono-num text-xs text-right text-slate-700 dark:text-slate-300">${p.totalItem} Produk</td>
                      <td class="font-mono-num text-xs font-extrabold text-right text-emerald-600 dark:text-emerald-400">${seeCost ? S().rp(p.totalRp) : '*** Terbatas'}</td>
                      <td class="text-xs">
                        ${waDigits ? `
                          <a href="${S().esc(waUrl)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline">
                            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg><span>${S().esc(pRef.kontak_wa)}</span>
                          </a>
                        ` : `<span class="text-slate-400">-</span>`}
                      </td>
                      <td onclick="event.stopPropagation()" class="text-right">
                        <button type="button" onclick="window.setSpFilterPbf('${S().escJs(p.id)}');window.setSpViewMode('PESANAN');" class="ons-btn ons-btn-ghost text-[11px] py-1 px-3 rounded-lg font-bold text-blue-600 dark:text-blue-400">Lihat SP PBF Ini</button>
                      </td>
                    </tr>`;
                  }).join('');
                })()}
              </tbody>
            </table>
          ` : `
            <div class="ons-sp-desktop-wrap ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
              <table class="ons-table ons-table-sticky-col">
                <thead>
                  <tr>
                    <th class="w-8"><input type="checkbox" aria-label="Pilih semua pesanan" ${allVisibleSelected ? 'checked' : ''} onchange="window.toggleSelectAllSp(this.checked)"/></th>
                    <th class="w-10">No.</th>
                    <th>Tanggal</th>
                    <th>No. SP</th>
                    <th>Distributor PBF</th>
                    <th>Produk Dipesan</th>
                    <th>Status Kiriman</th>
                    <th>Golongan &amp; Metode</th>
                    <th class="text-right">Total Estimasi</th>
                    <th class="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows.length ? rows.map((sp, idx) => {
                    const items = parseSpItems(sp);
                    const sttUp = String(sp.status_sp || '').toUpperCase();
                    const done = sttUp === 'SELESAI_DITERIMA';
                    const isPartial = sttUp === 'DITERIMA_SEBAGIAN';
                    const isDeleteLocked = done || isPartial;
                    const isBatal = sttUp === 'DIBATALKAN';
                    const isEditLocked = _isSpEditLocked(sp);
                    const itemPreview = items.slice(0, 2).map((x) => {
                      const q = Number(x.qty || x.qty_pesan || 0);
                      const sLbl = x.satuan_pesan || x.satuan_dasar || x.satuan || '';
                      const f = _resolveSpItemFaktor(x);
                      const bSat = x.satuan_dasar_obat || '';
                      return `${x.nama_dagang || x.id_obat} (${q} ${sLbl}${f > 1 && bSat ? ` = ${q * f} ${bSat}` : ''})`;
                    }).join(', ');
                    const checked = spSelectedIds.has(sp.id_sp);
                    const pRef = (st.supplierPbf || []).find((x) => x.id_pbf === sp.id_pbf || x.nama_pbf === sp.nama_pbf) || {};
                    const pbfMetaRow = _resolveSpPbfExtra(pRef, sp);
                    const pbfWa = pbfMetaRow.wa || '';
                    const pbfWaDigits = typeof S().normalizeWa62 === 'function'
                      ? S().normalizeWa62(pbfWa)
                      : String(pbfWa).replace(/\D/g, '').replace(/^0/, '62').replace(/^8/, '628');
                    const waTotalTxt = seeCost ? (', total ' + S().rp(sp.estimasi_total || 0)) : '';
                    const waMsg = `Halo ${sp.nama_pbf || 'PBF'}, kami dari ${prof.nama_usaha || 'Apotek ONS Farma'} ingin konfirmasi Surat Pesanan ${sp.no_sp} (${items.length} item${waTotalTxt}). Mohon info ketersediaan stok & perkiraan pengiriman. Terima kasih.`;
                    const pbfWaHref = typeof S().buildWaUrl === 'function'
                      ? S().buildWaUrl(pbfWa, waMsg)
                      : (pbfWaDigits ? `https://wa.me/${pbfWaDigits}?text=${encodeURIComponent(waMsg)}` : '');
                    const safeIdJs = S().escJs(sp.id_sp);

                    return `<tr class="cursor-pointer hover:bg-blue-50/50 dark:hover:bg-slate-800/50 transition-colors" onclick="window.openSpDetailModal('${safeIdJs}')">
                      <td onclick="event.stopPropagation()"><input type="checkbox" aria-label="Pilih ${S().esc(sp.no_sp)}" ${checked ? 'checked' : ''} onchange="window.toggleSelectSpRow('${safeIdJs}', this.checked)"/></td>
                      <td class="font-mono-num text-xs text-slate-400">${idx + 1}.</td>
                      <td class="text-xs font-mono-num whitespace-nowrap">${S().formatTgl(sp.tanggal || sp.tgl_sp || '')}</td>
                      <td class="text-xs font-mono-num font-bold whitespace-nowrap">
                        <button type="button" onclick="event.stopPropagation();window.openSpA4PreviewModal('${safeIdJs}')" class="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:text-blue-800 hover:underline font-extrabold text-left font-mono-num" title="Klik untuk Pratinjau, Edit Preview &amp; Cetak A4 Resmi">
                          <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                          <span>${S().esc(sp.no_sp)}</span>
                        </button>
                        ${parseSpPreviewOverride(sp) ? '<div class="mt-0.5"><span class="inline-flex items-center px-1.5 py-0.5 rounded-md text-xs font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25">Preview Kustom</span></div>' : ''}
                      </td>
                      <td class="text-xs">
                        <div class="font-bold text-slate-800 dark:text-slate-100">${S().esc(sp.nama_pbf || '-')}</div>
                        <div class="flex flex-wrap items-center gap-1.5 mt-0.5">
                          ${pbfWaDigits ? `
                            <a href="${S().esc(pbfWaHref)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 transition" title="Chat Sales PBF via WhatsApp">
                              <svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg><span>WA</span>
                            </a>
                          ` : ''}
                          ${pbfMetaRow.cdob && pbfMetaRow.cdob !== '-' ? `<span class="text-xs font-mono-num text-slate-500 dark:text-slate-400">CDOB: ${S().esc(pbfMetaRow.cdob)}</span>` : ''}
                        </div>
                      </td>
                      <td class="text-xs">
                        <div><b class="text-slate-900 dark:text-white">${items.length} item</b></div>
                        <div class="text-xs truncate max-w-[220px]" style="color:var(--ons-text-soft)">${S().esc(itemPreview)}${items.length > 2 ? ', +' + (items.length - 2) + ' lagi' : ''}</div>
                      </td>
                      <td class="text-xs">
                        ${spStatusBadge(sp.status_sp)}
                        ${sp.no_faktur_pbf ? `<div class="text-xs font-mono-num mt-1 text-slate-500">Faktur: ${S().esc(sp.no_faktur_pbf)}</div>` : ''}
                        ${sp.tgl_diterima ? `<div class="text-xs font-mono-num text-emerald-600 dark:text-emerald-400">Tiba: ${S().formatTgl(sp.tgl_diterima)}</div>` : ''}
                        ${sp.dibuat_oleh ? `<div class="text-xs text-slate-500 truncate max-w-[150px]">Oleh: ${S().esc(sp.dibuat_oleh)}</div>` : ''}
                      </td>
                      <td>
                        <div class="flex flex-col gap-1 items-start">
                          ${spGolBadge(sp.golongan_sp)}
                          <span class="text-xs font-mono-num font-semibold text-slate-500 dark:text-slate-400">${S().esc(sp.metode_pembayaran || 'KREDIT')}</span>
                        </div>
                      </td>
                      <td class="text-right font-mono-num text-xs font-extrabold text-blue-700 dark:text-blue-400 whitespace-nowrap">${seeCost ? S().rp(sp.estimasi_total || 0) : '*** Terbatas'}</td>
                      <td onclick="event.stopPropagation()" class="text-right whitespace-nowrap">
                        <div class="inline-flex items-center justify-end gap-1.5">
                          <button type="button" onclick="window.openSpA4PreviewModal('${safeIdJs}')" class="ons-btn ons-btn-primary text-xs py-1.5 px-2.5 rounded-lg font-bold inline-flex items-center gap-1" title="Pratinjau &amp; Cetak Dokumen A4 Resmi">
                            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg><span>Preview A4</span>
                          </button>
                          ${!done && !isBatal ? `
                            <button type="button" onclick="window.loadSpIntoGrn('${safeIdJs}')" class="ons-btn ons-btn-emerald text-xs py-1.5 px-2.5 rounded-lg font-bold inline-flex items-center gap-1" title="Barang Tiba &rarr; Input Faktur Pembelian (GRN)">
                              <span>&rarr; Faktur</span>
                            </button>
                          ` : ''}
                          <div class="ons-dd-wrap">
                            <button type="button" class="ons-btn ons-btn-ghost ons-btn-icon rounded-lg border border-slate-200 dark:border-slate-700" aria-label="Aksi lainnya untuk ${S().esc(sp.no_sp)}" title="Aksi Lainnya" onclick="window.toggleOnsDropdown(this, event)">
                              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>
                            </button>
                            <div class="ons-dd-items hidden" role="menu">
                              <button type="button" class="ons-float-item" role="menuitem" onclick="window.openSpDetailModal('${safeIdJs}')">Detail SP</button>
                              ${!isEditLocked ? `<button type="button" class="ons-float-item" role="menuitem" onclick="window.openEditSpModal('${safeIdJs}')">Edit SP</button>` : ''}
                              <button type="button" class="ons-float-item" role="menuitem" onclick="window.sendSpViaWa('${safeIdJs}')">Kirim WA PBF</button>
                              <button type="button" class="ons-float-item" role="menuitem" onclick="window.duplicateSp('${safeIdJs}')">Duplikat SP</button>
                              ${(!isEditLocked || isPartial) ? `<button type="button" class="ons-float-item" role="menuitem" onclick="window.markSpClosed('${safeIdJs}')">${isPartial ? 'Tutup Sisa SP (Selesai)' : 'Tandai Selesai'}</button>` : ''}
                              ${!isEditLocked ? `<button type="button" class="ons-float-item is-danger text-amber-600 dark:text-amber-400" role="menuitem" onclick="window.confirmCancelSp('${safeIdJs}')">Batalkan SP</button>` : ''}
                              ${!isDeleteLocked ? `<button type="button" class="ons-float-item is-danger text-rose-600 dark:text-rose-400" role="menuitem" onclick="window.deleteSp('${safeIdJs}')">Hapus SP</button>` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>`;
                  }).join('') : S().renderEmptyState({
                      icon: 'receipt',
                      tone: 'blue',
                      title: 'Belum Ada Surat Pesanan (SP)',
                      desc: 'Terbitkan Surat Pesanan resmi 5 Golongan BPOM ke distributor PBF, atau konversi otomatis dari usulan Defecta Kritis.',
                      actionLabel: '+ Terbitkan SP Baru (A4)',
                      actionOnClick: 'window.openCreateSpModal()',
                      secondaryLabel: 'Buat dari Defecta Kritis',
                      secondaryOnClick: "window.setFakturTab('rencana');window.setRencanaSubMode('DEFECTA');",
                      colspan: 10
                    })}
                </tbody>
              </table>
            </div>
            <div class="ons-sp-mobile-wrap">
              ${rows.length ? rows.map((sp) => {
                const items = parseSpItems(sp);
                const sttUp = String(sp.status_sp || '').toUpperCase();
                const done = sttUp === 'SELESAI_DITERIMA';
                const isPartial = sttUp === 'DITERIMA_SEBAGIAN';
                const isDeleteLocked = done || isPartial;
                const isBatal = sttUp === 'DIBATALKAN';
                const isEditLocked = _isSpEditLocked(sp);
                const checked = spSelectedIds.has(sp.id_sp);
                const safeIdJs = S().escJs(sp.id_sp);
                const pRef = (st.supplierPbf || []).find((x) => x.id_pbf === sp.id_pbf || x.nama_pbf === sp.nama_pbf) || {};
                const pbfMetaM = _resolveSpPbfExtra(pRef, sp);
                const itemPreviewM = items.slice(0, 2).map((x) => `${x.nama_dagang || x.id_obat} (${Number(x.qty || x.qty_pesan || 0)} ${x.satuan_pesan || x.satuan_dasar || x.satuan || ''})`).join(', ');
                return `<article class="ons-sp-mobile-card ${checked ? 'is-selected' : ''}" onclick="window.openSpDetailModal('${safeIdJs}')">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-2.5 min-w-0">
                      <input type="checkbox" class="mt-1 shrink-0" aria-label="Pilih ${S().esc(sp.no_sp)}" ${checked ? 'checked' : ''} onclick="event.stopPropagation()" onchange="window.toggleSelectSpRow('${safeIdJs}', this.checked)"/>
                      <div class="min-w-0">
                        <button type="button" onclick="event.stopPropagation();window.openSpA4PreviewModal('${safeIdJs}')" class="font-mono-num text-sm font-extrabold text-blue-700 dark:text-blue-400 text-left break-all">${S().esc(sp.no_sp)}</button>
                        <div class="text-xs font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">${S().formatTgl(sp.tanggal || sp.tgl_sp || '')} &bull; ${S().esc(sp.metode_pembayaran || 'KREDIT')}</div>
                      </div>
                    </div>
                    <div class="flex flex-col items-end gap-1 shrink-0">
                      ${spStatusBadge(sp.status_sp)}
                      ${spGolBadge(sp.golongan_sp)}
                    </div>
                  </div>
                  <div class="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs">
                    <div class="font-bold text-slate-900 dark:text-slate-100 truncate">${S().esc(sp.nama_pbf || '-')}${pbfMetaM.cdob && pbfMetaM.cdob !== '-' ? ` <span class="font-normal font-mono-num text-slate-500">&bull; ${S().esc(pbfMetaM.cdob)}</span>` : ''}</div>
                    <div class="text-slate-600 dark:text-slate-300 truncate">${items.length} item: ${S().esc(itemPreviewM)}${items.length > 2 ? ', +' + (items.length - 2) + ' lagi' : ''}</div>
                    ${sp.no_faktur_pbf ? `<div class="font-mono-num text-slate-500">Faktur: ${S().esc(sp.no_faktur_pbf)}</div>` : ''}
                  </div>
                  <div class="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div class="font-mono-num text-sm font-extrabold text-slate-900 dark:text-white">${seeCost ? S().rp(sp.estimasi_total || 0) : '*** Terbatas'}</div>
                    <div class="flex items-center gap-1.5" onclick="event.stopPropagation()">
                      <button type="button" onclick="window.openSpA4PreviewModal('${safeIdJs}')" class="ons-btn ons-btn-primary text-xs px-3 py-1.5 rounded-lg font-bold">Preview A4</button>
                      ${!done && !isBatal ? `<button type="button" onclick="window.loadSpIntoGrn('${safeIdJs}')" class="ons-btn ons-btn-emerald text-xs px-2.5 py-1.5 rounded-lg font-bold">&rarr; Faktur</button>` : ''}
                      <div class="ons-dd-wrap">
                        <button type="button" class="ons-btn ons-btn-ghost ons-btn-icon rounded-lg border border-slate-200 dark:border-slate-700" aria-label="Aksi lainnya untuk ${S().esc(sp.no_sp)}" onclick="window.toggleOnsDropdown(this, event)">
                          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>
                        </button>
                        <div class="ons-dd-items hidden" role="menu">
                          <button type="button" class="ons-float-item" role="menuitem" onclick="window.openSpDetailModal('${safeIdJs}')">Detail SP</button>
                          ${!isEditLocked ? `<button type="button" class="ons-float-item" role="menuitem" onclick="window.openEditSpModal('${safeIdJs}')">Edit SP</button>` : ''}
                          <button type="button" class="ons-float-item" role="menuitem" onclick="window.sendSpViaWa('${safeIdJs}')">Kirim WA PBF</button>
                          <button type="button" class="ons-float-item" role="menuitem" onclick="window.duplicateSp('${safeIdJs}')">Duplikat SP</button>
                          ${(!isEditLocked || isPartial) ? `<button type="button" class="ons-float-item" role="menuitem" onclick="window.markSpClosed('${safeIdJs}')">${isPartial ? 'Tutup Sisa SP (Selesai)' : 'Tandai Selesai'}</button>` : ''}
                          ${!isEditLocked ? `<button type="button" class="ons-float-item is-danger text-amber-600 dark:text-amber-400" role="menuitem" onclick="window.confirmCancelSp('${safeIdJs}')">Batalkan SP</button>` : ''}
                          ${!isDeleteLocked ? `<button type="button" class="ons-float-item is-danger text-rose-600 dark:text-rose-400" role="menuitem" onclick="window.deleteSp('${safeIdJs}')">Hapus SP</button>` : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                </article>`;
              }).join('') : `<div class="ons-card p-6 text-center space-y-2.5">
                <div class="text-sm font-bold text-slate-900 dark:text-slate-100">Belum Ada Surat Pesanan (SP)</div>
                <div class="flex flex-wrap justify-center gap-2">
                  <button type="button" onclick="window.openCreateSpModal()" class="ons-btn ons-btn-primary text-xs font-bold">+ Terbitkan SP Baru (A4)</button>
                  <button type="button" onclick="window.setFakturTab('rencana');window.setRencanaSubMode('DEFECTA');" class="ons-btn ons-btn-ghost text-xs font-semibold">Buat dari Defecta Kritis</button>
                </div>
              </div>`}
            </div>
          `}
        </div>
      </div>
    </div>`;
  }

  function _renderSpCatalogCandidatesHtml() {
    const st = S().AppState;
    const dq = spDraftSearch.trim().toLowerCase();
    const resolver = typeof global.resolveObatJenisSp === 'function' ? global.resolveObatJenisSp : null;
    const candidates = (st.masterObat || []).filter((o) => {
      if (!dq) return true;
      return `${o.nama_dagang || ''} ${o.zat_aktif || ''} ${o.pbf_utama || ''}`.toLowerCase().includes(dq);
    }).sort((a, b) => {
      const aMatch = resolver && resolver(a) === spDraftGol ? 0 : 1;
      const bMatch = resolver && resolver(b) === spDraftGol ? 0 : 1;
      return aMatch - bMatch;
    }).slice(0, 16);
    const seeCostCand = _canSeeCostPro();
    const pendingMap = buildPendingSpQtyMap(st);
    return candidates.length ? candidates.map((o) => {
      const stok = S().getSellableStok(o.id_obat);
      const sedang = Number(pendingMap[o.id_obat] || 0);
      const oGol = resolver ? resolver(o) : (o.golongan_bpom || 'REGULER');
      const isMatch = oGol === spDraftGol;
      return `<div class="p-2 rounded-lg border flex items-center justify-between gap-2 text-xs" style="border-color:${isMatch ? 'var(--ons-border)' : 'rgba(239, 68, 68, 0.35)'};background:var(--ons-bg-subtle)">
        <div class="min-w-0">
          <div class="font-bold truncate flex items-center gap-1.5">
            <span class="truncate">${S().esc(o.nama_dagang)}</span>
            <span class="badge-bpom ${isMatch ? (oGol === 'REGULER' ? 'bpom-bebas' : 'bpom-keras') : 'bpom-terbatas'} text-[9px] shrink-0">${oGol}</span>
          </div>
          <div class="text-[10px]" style="color:var(--ons-text-soft)">Stok: <b>${stok}</b> &bull; Dipesan: <b>${sedang}</b> &bull; HPP: ${seeCostCand ? S().rp(o.hpp_terakhir || o.hpp_avg || 0) : '*** Terbatas'}</div>
        </div>
        ${isMatch ? `
          <button type="button" onclick="window.addSpDraftItem('${S().escJs(o.id_obat)}')" class="ons-btn ons-btn-primary text-[11px] py-1 px-2.5 shrink-0">+ Tambah</button>
        ` : `
          <button type="button" onclick="window.addSpDraftItem('${S().escJs(o.id_obat)}')" aria-label="Beda Golongan SP" class="ons-btn ons-btn-ghost text-[10px] py-1 px-2 text-rose-600 border border-rose-300 dark:border-rose-800 shrink-0 font-semibold" title="Obat ${oGol} tidak boleh masuk ke SP ${spDraftGol}">Beda SP</button>
        `}
      </div>`;
    }).join('') : '<div class="text-center py-6 text-xs" style="color:var(--ons-text-soft)">Produk tidak ditemukan.</div>';
  }

  function _getSpDraftLivePreviewCfg(virtualSp) {
    const baseCfg = resolveEffectiveSpPreviewConfig(virtualSp);
    return Object.assign({}, baseCfg, { _editMode: false, _forPrint: false, rangkap: Number(baseCfg.rangkap || 0) === 0 && String(virtualSp.golongan_sp || '').toUpperCase() === 'NARKOTIKA' ? 1 : baseCfg.rangkap });
  }

  function _refreshSpDraftLivePreview() {
    if (typeof document === 'undefined') return;
    const host = document.getElementById('spCreateLivePreviewHost');
    if (!host) return;
    const vSp = _buildSpDraftVirtualObj();
    const pCfg = _getSpDraftLivePreviewCfg(vSp);
    host.innerHTML = _buildSpDocSequenceHtml(vSp, pCfg, { _editMode: false, _forPrint: false });
    const badge = document.getElementById('spCreateLivePreviewMeta');
    if (badge) badge.textContent = `${pCfg.paper_size || 'A4'} • ${vSp.golongan_sp || 'REGULER'} • ${spDraftItems.length} item`;
  }

  global.toggleSpCreatePreview = () => {
    syncSpDraftDomInputs();
    spCreatePreviewOpen = !spCreatePreviewOpen;
    S().openModal(buildCreateSpModalHtml(), 'full');
  };

  global.setSpCreateMobileTab = (tab) => {
    syncSpDraftDomInputs();
    spCreateMobileTab = tab === 'PREVIEW' ? 'PREVIEW' : 'FORM';
    const formPane = document.getElementById('spCreateFormPane');
    const prevPane = document.getElementById('spCreatePreviewPane');
    const btnForm = document.getElementById('spCreateTabFormBtn');
    const btnPrev = document.getElementById('spCreateTabPrevBtn');
    if (formPane && prevPane) {
      formPane.classList.toggle('is-mobile-hidden', spCreateMobileTab !== 'FORM');
      prevPane.classList.toggle('is-mobile-hidden', spCreateMobileTab !== 'PREVIEW');
      if (btnForm) btnForm.classList.toggle('is-active', spCreateMobileTab === 'FORM');
      if (btnPrev) btnPrev.classList.toggle('is-active', spCreateMobileTab === 'PREVIEW');
      if (spCreateMobileTab === 'PREVIEW') _refreshSpDraftLivePreview();
      return;
    }
    S().openModal(buildCreateSpModalHtml(), 'full');
  };

  function buildCreateSpModalHtml() {
    const st = S().AppState;
    const prof = S().getStoreProfile();
    const pbfs = st.supplierPbf || [];
    const isAllSpMode = String((st && st.cabangId) || '').trim().toUpperCase() === 'ALL';
    const activeBranchesSp = isAllSpMode ? _getActiveNonAllBranchesSp(st) : [];
    const selSpCab = (spDraftCabangId && activeBranchesSp.includes(spDraftCabangId)) ? spDraftCabangId : '';
    if (!spDraftTanggal) spDraftTanggal = (S().localYmd ? S().localYmd(0) : _witaYmdSpFallback(0));
    if (!spDraftDueDate && spDraftPayMethod !== 'TUNAI') spDraftDueDate = computeSpDueFromPbf(spDraftPbfId, spDraftTanggal);
    if (!spDraftPemesan) spDraftPemesan = prof.nama_pemilik || prof.nama_apj || (st.user && (st.user.nama_lengkap || st.user.nama)) || 'Apoteker Penanggung Jawab';
    const isEdit = Boolean(spEditingId);
    const seeCostSpModal = _canSeeCostPro();
    const pendingMap = buildPendingSpQtyMap(st);
    const estTotal = spDraftItems.reduce((s, x) => s + (Number(x.qty || 0) * Number(x.hpp_terakhir || x.hpp_unit || 0)), 0);
    const virtualSpPreview = _buildSpDraftVirtualObj();
    const draftPrevCfg = _getSpDraftLivePreviewCfg(virtualSpPreview);
    const livePreviewHtml = _buildSpDocSequenceHtml(virtualSpPreview, draftPrevCfg, { _editMode: false, _forPrint: false });
    const showDesktopSplit = Boolean(spCreatePreviewOpen);

    return `<div class="ons-ws-modal" data-ws-custom="1">
      <div class="ons-ws-header">
        <div class="min-w-0">
          <h2 class="text-base sm:text-lg font-extrabold tracking-tight truncate">${isEdit ? `Edit Surat Pesanan (SP): ${S().esc(spDraftNoSp || spEditingId)}` : 'Buat Surat Pesanan (SP) Manual: Pesanan Pembelian'}</h2>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <button type="button" onclick="window.toggleSpCreatePreview()" class="ons-btn ${showDesktopSplit ? 'ons-btn-primary' : 'ons-btn-ghost border border-slate-300 dark:border-slate-600'} text-xs font-bold hidden lg:inline-flex items-center gap-1.5" title="Tampilkan atau sembunyikan panel Live Preview di kanan">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="14" y1="4" x2="14" y2="20"/></svg>
            <span>${showDesktopSplit ? 'Sembunyikan Preview' : 'Preview Live'}</span>
          </button>
          <button type="button" onclick="window.saveSpDraftToLocal()" class="ons-btn ons-btn-ghost text-xs">Simpan Draft</button>
          <button type="button" onclick="window.ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs ons-modal-close">Tutup (Esc)</button>
        </div>
      </div>
      <div class="ons-sp-create-mobtabs" role="tablist" aria-label="Tampilan Formulir atau Live Preview SP">
        <button id="spCreateTabFormBtn" type="button" role="tab" onclick="window.setSpCreateMobileTab('FORM')" class="ons-sp-create-mobtab ${spCreateMobileTab === 'FORM' ? 'is-active' : ''}">Form Pesanan</button>
        <button id="spCreateTabPrevBtn" type="button" role="tab" onclick="window.setSpCreateMobileTab('PREVIEW')" class="ons-sp-create-mobtab ${spCreateMobileTab === 'PREVIEW' ? 'is-active' : ''}">Live Preview ${S().esc(draftPrevCfg.paper_size || 'A4')}</button>
      </div>
      <div class="ons-ws-body ons-sp-create-body">
        <div class="ons-sp-create-split ${showDesktopSplit ? '' : 'is-preview-closed'}">
          <div id="spCreateFormPane" class="space-y-4 min-w-0 ${spCreateMobileTab === 'PREVIEW' ? 'is-mobile-hidden' : ''}">
            <!-- Banner Edukasi Regulasi BPOM CDOB -->
            <div class="p-3 rounded-xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2.5 ${spDraftGol === 'REGULER' ? 'bg-blue-50/70 border-blue-200 text-blue-900 dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-200' : 'bg-amber-50/80 border-amber-300 text-amber-900 dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-200'}">
              <div class="flex items-center gap-2 min-w-0">
                <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${spDraftGol === 'REGULER' ? '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>' : '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'}</svg>
                <span><b>Regulasi BPOM CDOB:</b> Formulir <b>SP ${spDraftGol}</b>. Obat Reguler, Prekursor, OOT, Psikotropika &amp; Narkotika dipisah otomatis per lembar SP.</span>
              </div>
              <span class="badge-bpom ${spDraftGol === 'REGULER' ? 'bpom-bebas' : 'bpom-keras'} shrink-0">${spDraftGol}</span>
            </div>

            <div class="ons-card p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 text-xs">
              <div class="lg:col-span-2">
                <label class="text-xs font-bold block mb-1">Supplier *</label>
                <div class="flex gap-1.5">
                  <select class="ons-select text-xs flex-1" onchange="window.setSpDraftField('pbf', this.value)">
                    ${!pbfs.length ? '<option value="">-- Belum ada Supplier PBF (klik +) --</option>' : (!spDraftPbfId ? '<option value="">-- Pilih Supplier PBF --</option>' : '')}
                    ${pbfs.map((p) => `<option value="${S().esc(p.id_pbf)}" ${spDraftPbfId === p.id_pbf ? 'selected' : ''}>${S().esc(p.nama_pbf)} (${S().esc(p.kode_cdob || 'CDOB')})</option>`).join('')}
                  </select>
                  <button type="button" onclick="window.openSupplierFromCreateSp()" title="Tambah Supplier Baru" class="ons-btn ons-btn-primary text-xs px-2.5 shrink-0">+</button>
                </div>
              </div>
              <div>
                <label class="text-xs font-bold block mb-1">No. Surat Pesanan *</label>
                <div class="flex gap-1.5">
                  <input id="spDraftNoInp" class="ons-input font-mono-num text-xs flex-1" value="${S().esc(spDraftNoSp)}" placeholder="Kosongkan untuk Otomatis" oninput="window.setSpDraftField('no_sp', this.value)"/>
                  <button type="button" onclick="window.regenerateDraftSpNumber()" title="Generate Nomor SP Otomatis" class="ons-btn ons-btn-ghost text-xs px-2 shrink-0">Auto</button>
                </div>
              </div>
              <div>
                <label class="text-xs font-bold block mb-1">Tanggal Pemesanan</label>
                <input id="spDraftTglInp" type="date" class="ons-input text-xs" value="${S().esc(spDraftTanggal)}" onchange="window.setSpDraftField('tanggal', this.value)"/>
              </div>
              <div>
                <label class="text-xs font-bold block mb-1">Jenis Surat Pesanan</label>
                <select class="ons-select w-full text-xs" onchange="window.setSpDraftField('gol', this.value)">
                  ${['REGULER', 'PREKURSOR', 'OOT', 'PSIKOTROPIKA', 'NARKOTIKA'].map((g) => `<option value="${g}" ${spDraftGol === g ? 'selected' : ''}>${g === 'REGULER' ? 'Biasa (Reguler)' : g}</option>`).join('')}
                </select>
              </div>
              <div class="ons-sp-due-grid">
                <div>
                  <label class="text-xs font-bold block mb-1">Metode Bayar</label>
                  <select class="ons-select w-full text-xs" onchange="window.setSpDraftField('pay_method', this.value)">
                    <option value="KREDIT" ${spDraftPayMethod !== 'TUNAI' ? 'selected' : ''}>Kredit</option>
                    <option value="TUNAI" ${spDraftPayMethod === 'TUNAI' ? 'selected' : ''}>Tunai</option>
                  </select>
                </div>
                <div>
                  <label class="text-xs font-bold block mb-1">Jatuh Tempo</label>
                  <input id="spDraftDueInp" type="date" class="ons-input text-xs w-full" ${spDraftPayMethod === 'TUNAI' ? 'disabled' : ''} value="${S().esc(spDraftPayMethod === 'TUNAI' ? '' : spDraftDueDate)}" onchange="window.setSpDraftField('due_date', this.value)"/>
                </div>
              </div>
              ${isAllSpMode ? `<div class="sm:col-span-2 lg:col-span-3 xl:col-span-2">
                <label class="text-xs font-bold block mb-1">Cabang Tujuan *</label>
                <select id="spDraftCabangInp" class="ons-select w-full text-xs" onchange="window.setSpDraftField('cabang_id', this.value)">
                  <option value="" ${!selSpCab ? 'selected' : ''}>-- Pilih Cabang --</option>
                  ${activeBranchesSp.map((b) => `<option value="${S().esc(b)}" ${selSpCab === b ? 'selected' : ''}>${S().esc(b)}</option>`).join('')}
                </select>
              </div>` : ''}
            </div>

            <div class="grid grid-cols-1 ${showDesktopSplit ? '' : 'lg:grid-cols-12'} gap-4">
              <div class="${showDesktopSplit ? '' : 'lg:col-span-4'} ons-card p-4 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <div class="text-xs font-extrabold uppercase tracking-wider text-blue-600">Pilih Produk Katalog</div>
                  <button type="button" onclick="window.addSpBulkLowStockItems()" class="text-xs font-bold text-blue-600 hover:underline">Tambah Produk Sekaligus</button>
                </div>
                <input id="spDraftSearchInp" class="ons-input text-xs" value="${S().esc(spDraftSearch)}" placeholder="Cari produk, zat aktif, supplier..." oninput="window.setSpDraftField('search', this.value)"/>
                <div id="spDraftCatalogList" class="${showDesktopSplit ? 'max-h-44 grid grid-cols-1 sm:grid-cols-2 gap-1.5' : 'max-h-56 space-y-1.5'} overflow-y-auto pr-1">
                  ${_renderSpCatalogCandidatesHtml()}
                </div>
                <div class="pt-2 border-t space-y-1.5" style="border-color:var(--ons-border)">
                  <div class="text-xs font-bold" style="color:var(--ons-text-soft)">Atau Tambah Item Manual (Belum Ada di Katalog):</div>
                  <div class="ons-sp-custom-grid">
                    <input id="spCustomNameInp" class="ons-input text-xs ons-sp-custom-name" placeholder="Nama Obat / Alkes..."/>
                    <select id="spCustomUnitInp" aria-label="Satuan Item Manual" class="ons-select text-xs ons-sp-custom-unit">
                      ${['Box', 'Strip', 'Botol', 'Tablet', 'Kapsul', 'Tube', 'Ampul', 'Pack', 'Karton', 'Unit'].map((u) => `<option value="${u}">${u}</option>`).join('')}
                    </select>
                    <button type="button" onclick="window.addSpDraftCustomItem()" class="ons-btn ons-btn-ghost text-xs ons-sp-custom-btn px-2 justify-center">+ Item</button>
                  </div>
                </div>
              </div>

              <div class="${showDesktopSplit ? '' : 'lg:col-span-8'} ons-card p-4 space-y-3 flex flex-col">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div class="text-xs font-extrabold uppercase tracking-wider text-emerald-600">Daftar Item Pesanan (${spDraftItems.length} Produk)</div>
                    <div class="text-xs" style="color:var(--ons-text-soft)">Ubah satuan, kuantitas, atau HPP, Live Preview langsung ikut berubah.</div>
                  </div>
                  <span id="spDraftEstTotalBadge" class="font-mono-num text-sm font-extrabold text-blue-600">TOTAL ${seeCostSpModal ? S().rp(estTotal) : '*** Terbatas'}</span>
                </div>
                <div class="ons-table-wrap overflow-x-auto rounded-xl border flex-1" style="border-color:var(--ons-border)">
                  <table class="ons-table ons-table-sticky-col">
                    <thead><tr><th>No.</th><th>Produk</th><th class="text-right">Stok</th><th class="text-right">Dipesan</th><th>Kuantitas</th><th>Satuan &amp; Konversi</th><th>HPP Satuan</th><th class="text-right">Sub Total</th><th>Keterangan</th><th></th></tr></thead>
                    <tbody>
                      ${spDraftItems.length ? spDraftItems.map((it, idx) => {
                        const obRef = (it.id_obat && !String(it.id_obat).startsWith('CUSTOM-'))
                          ? (st.masterObat || []).find((m) => String(m.id_obat) === String(it.id_obat))
                          : null;
                        const stokSys = obRef ? S().getSellableStok(it.id_obat) : '-';
                        const sedangSys = it.id_obat ? Number(pendingMap[it.id_obat] || 0) : 0;
                        const hppVal = Number(it.hpp_terakhir !== undefined ? it.hpp_terakhir : (it.hpp_unit || 0));
                        const curSat = String(it.satuan_pesan || it.satuan || it.satuan_dasar || (obRef && (obRef.satuan_1 || obRef.satuan_dasar)) || 'Unit').trim() || 'Unit';
                        const faktor = _resolveSpItemFaktor(it);
                        const baseSat = String(it.satuan_dasar_obat || (obRef && (obRef.satuan_1 || obRef.satuan_dasar)) || curSat).trim();
                        const uOpts = _getSpItemUnitList(obRef, curSat, faktor);
                        const hppPerBase = faktor > 1 ? Math.round(hppVal / faktor) : hppVal;
                        const qtyOrder = Math.max(1, Number(it.qty || 1));
                        const qtyBaseTotal = qtyOrder * faktor;
                        const showConv = faktor > 1 && baseSat && baseSat.toLowerCase() !== curSat.toLowerCase();
                        const bench = (it.id_obat && S().getObatPurchaseBenchmark) ? S().getObatPurchaseBenchmark(it.id_obat) : null;
                        const cheap = bench && bench.cheapestBuy && bench.cheapestBuy.hpp > 0 ? bench.cheapestBuy : null;
                        const isOverCheap = cheap && hppPerBase > cheap.hpp;
                        const overPct = isOverCheap ? Math.round(((hppPerBase - cheap.hpp) / cheap.hpp) * 100) : 0;
                        return `<tr>
                          <td class="font-mono-num text-xs">${idx + 1}.</td>
                          <td>
                            <input data-sp-row="${idx}" data-sp-field="nama_dagang" class="ons-input text-xs font-bold py-1 min-h-0 min-w-[140px]" value="${S().esc(it.nama_dagang)}" oninput="window.updateSpDraftField(${idx}, 'nama_dagang', this.value)"/>
                            ${seeCostSpModal && cheap ? `<div class="text-xs font-mono-num mt-0.5 ${isOverCheap ? 'text-amber-600 font-bold' : ''}" style="${isOverCheap ? '' : 'color:var(--ons-text-soft)'}">Termurah: <b>${S().esc(cheap.pbf)}</b> @ ${S().rp(cheap.hpp)}/${S().esc(baseSat)}${isOverCheap ? ` (+${overPct}%)` : ''}</div>` : ''}
                          </td>
                          <td class="text-right font-mono-num text-xs font-semibold">${stokSys}${obRef && baseSat ? ` <span class="text-xs font-normal" style="color:var(--ons-text-soft)">${S().esc(baseSat)}</span>` : ''}</td>
                          <td class="text-right font-mono-num text-xs">${sedangSys > 0 ? `<span class="badge-bpom bpom-terbatas">${sedangSys}${baseSat ? ` ${S().esc(baseSat)}` : ''}</span>` : '0'}</td>
                          <td>
                            <input type="number" min="1" step="1" data-sp-row="${idx}" data-sp-field="qty" class="ons-input w-20 text-xs font-mono-num py-1 min-h-0 text-right" value="${qtyOrder}" oninput="window.previewSpDraftNumericInput(${idx}, 'qty', this.value)" onchange="window.updateSpDraftQty(${idx}, this.value)"/>
                            <div id="spDraftBaseQty_${idx}" class="text-xs font-mono-num text-blue-600 dark:text-blue-400 font-bold text-right mt-0.5 whitespace-nowrap ${showConv ? '' : 'hidden'}">= ${qtyBaseTotal} ${S().esc(baseSat)}</div>
                          </td>
                          <td>
                            <select aria-label="Pilih satuan konversi pesanan" style="min-width:145px" class="ons-select text-xs py-1 min-h-0 w-full" onchange="window.changeSpDraftUnit(${idx}, this.value)">
                              ${uOpts.map((u) => `<option value="${S().esc(u.satuan)}" ${u.satuan.toLowerCase() === curSat.toLowerCase() ? 'selected' : ''}>${S().esc(u.label)}</option>`).join('')}
                              <option value="__CUSTOM__">+ Ketik Satuan Lain...</option>
                            </select>
                            ${showConv
                              ? `<div class="text-xs font-mono-num mt-0.5 whitespace-nowrap" style="color:var(--ons-text-soft)">1 ${S().esc(curSat)} = ${faktor} ${S().esc(baseSat)}</div>`
                              : (obRef && uOpts.length === 1 ? `<div class="text-xs mt-0.5 whitespace-nowrap" style="color:var(--ons-text-soft)">Satuan dasar</div>` : '')}
                          </td>
                          <td>
                            ${seeCostSpModal ? `
                              <input type="number" min="0" data-sp-row="${idx}" data-sp-field="hpp_terakhir" class="ons-input w-24 text-xs font-mono-num py-1 min-h-0 text-right" value="${hppVal}" oninput="window.previewSpDraftNumericInput(${idx}, 'hpp_terakhir', this.value)" onchange="window.updateSpDraftField(${idx}, 'hpp_terakhir', this.value)"/>
                              <div id="spDraftBaseHpp_${idx}" class="text-xs font-mono-num mt-0.5 text-right whitespace-nowrap ${showConv ? '' : 'hidden'}" style="color:var(--ons-text-soft)">${S().rp(hppPerBase)}/${S().esc(baseSat)}</div>
                            ` : `<span class="font-mono-num text-xs text-slate-400">*** Terbatas</span>`}
                          </td>
                          <td id="spDraftSubCell_${idx}" class="font-mono-num text-xs font-bold text-right whitespace-nowrap">${seeCostSpModal ? S().rp(qtyOrder * hppVal) : '*** Terbatas'}</td>
                          <td><input data-sp-row="${idx}" data-sp-field="keterangan" class="ons-input text-xs w-28 py-1 min-h-0" value="${S().esc(it.keterangan || '')}" placeholder="Catatan..." oninput="window.updateSpDraftField(${idx}, 'keterangan', this.value)"/></td>
                          <td><button type="button" onclick="window.removeSpDraftItem(${idx})" class="text-xs text-red-600 font-bold px-1.5 py-1">Hapus</button></td>
                        </tr>`;
                      }).join('') : '<tr><td colspan="10" class="text-center py-8 text-xs" style="color:var(--ons-text-soft)">Pilih produk dari katalog atau klik <b>Tambah Produk Sekaligus</b>.</td></tr>'}
                    </tbody>
                  </table>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t text-xs" style="border-color:var(--ons-border)">
                  <div>
                    <label class="text-xs font-bold block mb-1">Pemesan / Penandatangan (tampil di A4)</label>
                    <input id="spDraftPemesanInp" class="ons-input text-xs" value="${S().esc(spDraftPemesan)}" oninput="window.setSpDraftField('pemesan', this.value)"/>
                  </div>
                  <div>
                    <label class="text-xs font-bold block mb-1">Catatan Pesanan</label>
                    <input id="spDraftCatatanInp" class="ons-input text-xs" value="${S().esc(spDraftCatatan)}" placeholder="Tulis catatan pesanan di sini..." oninput="window.setSpDraftField('catatan', this.value)"/>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <aside id="spCreatePreviewPane" class="ons-sp-create-preview-pane ${showDesktopSplit ? '' : 'is-desktop-hidden'} ${spCreateMobileTab === 'PREVIEW' ? '' : 'is-mobile-hidden'}">
            <div class="ons-sp-create-preview-head">
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                <span class="text-xs font-extrabold tracking-tight text-slate-900 dark:text-slate-100">Live Preview Surat</span>
              </div>
              <span id="spCreateLivePreviewMeta" class="text-xs font-mono-num font-semibold text-slate-500 dark:text-slate-400 shrink-0">${S().esc(draftPrevCfg.paper_size || 'A4')} &bull; ${S().esc(virtualSpPreview.golongan_sp || 'REGULER')} &bull; ${spDraftItems.length} item</span>
            </div>
            <div class="ons-sp-create-preview-stage">
              <div id="spCreateLivePreviewHost" class="ons-sp-live-paper-scale">${livePreviewHtml}</div>
            </div>
          </aside>
        </div>
      </div>
      <div class="ons-ws-footer flex flex-wrap items-center justify-between gap-2">
        <div id="spDraftFooterTotal" class="text-xs font-extrabold text-blue-600 font-mono-num">TOTAL PESANAN: ${seeCostSpModal ? S().rp(estTotal) : '*** Terbatas'}</div>
        <div class="flex flex-wrap gap-2">
          <button type="button" onclick="window.ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Batal</button>
          <button type="button" onclick="window.saveSpDraftToLocal()" class="ons-btn ons-btn-ghost text-xs">Simpan Draft</button>
          ${isEdit ? `<button type="button" onclick="window.submitCreateSpManual(true)" class="ons-btn ons-btn-ghost border border-blue-400 dark:border-blue-600 text-blue-700 dark:text-blue-300 text-xs font-bold">Simpan Sebagai SP Baru</button>` : ''}
          <button type="button" onclick="window.submitCreateSpManual(false)" class="ons-btn ons-btn-primary text-xs font-bold">${isEdit ? 'Simpan Perubahan &amp; Preview A4' : 'Simpan SP &amp; Buka Preview A4'}</button>
        </div>
      </div>
    </div>`;
  }

  // ==========================
  // 3. RINGKASAN ALUR OBAT MASUK & KELUAR
  // ==========================
  function renderStockFlowSummary(mutasiRows) {
    let masukUnit = 0;
    let keluarUnit = 0;
    let masukTrx = 0;
    let keluarTrx = 0;
    (mutasiRows || []).forEach((m) => {
      const q = Number(m.qty_ubah || 0);
      if (q > 0) { masukUnit += q; masukTrx++; }
      else if (q < 0) { keluarUnit += Math.abs(q); keluarTrx++; }
    });
    const netUnit = masukUnit - keluarUnit;
    return `<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
      <div class="p-3 rounded-xl border" style="background:rgba(16,185,129,.08);border-color:rgba(16,185,129,.3)">
        <div class="text-[11px] font-bold text-emerald-700">&#8595; Total Obat Masuk (+)</div>
        <div class="text-2xl font-extrabold font-mono-num text-emerald-600 mt-0.5">+${masukUnit} unit</div>
        <div class="text-[11px]" style="color:var(--ons-text-soft)">${masukTrx} log penerimaan faktur / retur</div>
      </div>
      <div class="p-3 rounded-xl border" style="background:rgba(239,68,68,.08);border-color:rgba(239,68,68,.3)">
        <div class="text-[11px] font-bold text-red-700">&#8593; Total Obat Keluar (-)</div>
        <div class="text-2xl font-extrabold font-mono-num text-red-600 mt-0.5">-${keluarUnit} unit</div>
        <div class="text-[11px]" style="color:var(--ons-text-soft)">${keluarTrx} log penjualan POS / BAR-PBF</div>
      </div>
      <div class="p-3 rounded-xl border" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
        <div class="text-[11px] font-bold" style="color:var(--ons-text-soft)">Selisih Arus Bersih (Net Flow)</div>
        <div class="text-2xl font-extrabold font-mono-num mt-0.5 ${netUnit >= 0 ? 'text-emerald-600' : 'text-amber-600'}">${netUnit > 0 ? '+' : ''}${netUnit} unit</div>
        <div class="text-[11px]" style="color:var(--ons-text-soft)">Keseimbangan masuk vs keluar</div>
      </div>
      <div class="p-3 rounded-xl border flex flex-col justify-between" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
        <div>
          <div class="text-[11px] font-bold" style="color:var(--ons-text-soft)">Cetak Laporan Resmi BPOM</div>
          <div class="text-xs mt-1">Format Kartu Stok A4 siap arsip.</div>
        </div>
        <button type="button" onclick="window.printAlurObatA4()" class="ons-btn ons-btn-primary text-[11px] py-1.5 mt-2">Cetak Alur Obat A4</button>
      </div>
    </div>`;
  }

  // ==========================
  // EKSPOR GLOBAL HANDLERS
  // ==========================
  global.setSpFilterStatus = (v) => { spFilterStatus = v || 'SEMUA'; _pruneSpSelectedIds(); global.renderActiveView(); };
  global.setSpSearchQ = (v, inpEl) => {
    spSearchQ = v || '';
    _pruneSpSelectedIds();
    if (inpEl && typeof inpEl.selectionStart === 'number') {
      spSearchRestoreSel = { start: inpEl.selectionStart, end: inpEl.selectionEnd };
    } else if (v === '') {
      spSearchRestoreSel = { start: 0, end: 0 };
    }
    (global.renderActiveViewDebounced || global.renderActiveView)(90);
  };
  global.resetSpArchiveFilters = () => {
    spFilterStatus = 'SEMUA';
    spFilterGol = 'SEMUA';
    spFilterPbf = '';
    spDateFrom = '';
    spDateTo = '';
    _pruneSpSelectedIds();
    global.renderActiveView();
  };
  global.setSpDateRange = (which, val) => {
    if (which === 'from') spDateFrom = val || '';
    else if (which === 'to') spDateTo = val || '';
    else if (which === 'clear') { spDateFrom = ''; spDateTo = ''; }
    _pruneSpSelectedIds();
    global.renderActiveView();
  };
  global.toggleSelectSpRow = (idSp, checked) => {
    if (checked) spSelectedIds.add(idSp); else spSelectedIds.delete(idSp);
    global.renderActiveView();
  };
  global.toggleSelectAllSp = (checked) => {
    const visibleSp = _getFilteredSuratPesanan ? _getFilteredSuratPesanan() : (S().AppState.suratPesanan || []);
    if (!checked) {
      visibleSp.forEach((sp) => spSelectedIds.delete(sp.id_sp));
    } else {
      visibleSp.forEach((sp) => spSelectedIds.add(sp.id_sp));
    }
    _pruneSpSelectedIds(visibleSp);
    global.renderActiveView();
  };
  global.exportSpList = (fmt) => {
    const seeCostExp = _canSeeCostPro();
    const baseList = _getFilteredSuratPesanan ? _getFilteredSuratPesanan() : (S().AppState.suratPesanan || []);
    _pruneSpSelectedIds(baseList);
    const selectedVisible = baseList.filter((sp) => spSelectedIds.has(sp.id_sp));
    const allSp = selectedVisible.length ? selectedVisible : baseList;
    const rows = allSp.map((sp, i) => {
      const rowObj = {
        no: i + 1,
        tanggal: (S().normalizeDateIso ? S().normalizeDateIso(sp.tanggal || sp.tgl_sp) : '') || String(sp.tanggal || sp.tgl_sp || '').slice(0, 10),
        no_sp: sp.no_sp || '',
        golongan: sp.golongan_sp || 'REGULER',
        supplier: sp.nama_pbf || '',
        metode: sp.metode_pembayaran || 'KREDIT',
        jml_item: parseSpItems(sp).length,
        daftar_obat: parseSpItems(sp).map((x) => {
          const q = Number(x.qty || x.qty_pesan || 0);
          const sLbl = x.satuan_pesan || x.satuan_dasar || x.satuan || '';
          const f = _resolveSpItemFaktor(x);
          const bSat = x.satuan_dasar_obat || '';
          return `${x.nama_dagang || x.id_obat} (${q} ${sLbl}${f > 1 && bSat ? ` = ${q * f} ${bSat}` : ''})`;
        }).join('; '),
        status_terima: sp.status_sp || 'MENUNGGU_BARANG',
        no_faktur: sp.no_faktur_pbf || '',
        dibuat_oleh: sp.dibuat_oleh || '',
        catatan: sp.catatan || ''
      };
      if (seeCostExp) rowObj.total = Number(sp.estimasi_total || 0);
      return rowObj;
    });
    const cols = [
      { key: 'no', label: 'No', type: 'int', width: 6 },
      { key: 'tanggal', label: 'Tanggal', type: 'str', width: 13 },
      { key: 'no_sp', label: 'No. SP', type: 'str', width: 22 },
      { key: 'golongan', label: 'Jenis SP', type: 'str', width: 13 },
      { key: 'supplier', label: 'Supplier', type: 'wrap', width: 26 },
      { key: 'metode', label: 'Metode', type: 'str', width: 10 },
      { key: 'jml_item', label: 'Produk', type: 'int', width: 10 },
      { key: 'daftar_obat', label: 'Rincian Obat', type: 'wrap', width: 34 },
      { key: 'status_terima', label: 'Status Penerimaan', type: 'str', width: 18 },
      { key: 'no_faktur', label: 'No. Faktur PBF', type: 'str', width: 18 },
      { key: 'dibuat_oleh', label: 'Pemesan / APJ', type: 'str', width: 18 },
      { key: 'catatan', label: 'Catatan', type: 'wrap', width: 24 }
    ];
    if (seeCostExp) cols.push({ key: 'total', label: 'Total', type: 'currency', sum: true, width: 18 });
    S().exportDataset(fmt || 'xlsx', 'Daftar Pesanan Pembelian (SP)', `pesanan-pembelian-${S().localYmd ? S().localYmd(0) : _witaYmdSpFallback(0)}`, cols, rows, { sheetName: 'PesananPembelian' });
  };

  global.openSpDraftModal = () => {
    const seeCostDraft = _canSeeCostPro();
    const drafts = loadSpLocalDrafts();
    S().openModal(`<div class="p-5 sm:p-6 space-y-4">
      <div class="flex items-center justify-between gap-2 bg-blue-600 text-white -m-5 sm:-m-6 mb-4 px-5 py-3.5 rounded-t-2xl">
        <h3 class="font-extrabold text-base">Draft Pesanan Pembelian (${drafts.length})</h3>
        <button type="button" aria-label="Tutup modal" onclick="window.ONSStore.closeModal()" class="text-white/90 hover:text-white text-lg px-2">&times;</button>
      </div>
      <div class="ons-table-wrap max-h-80">
        <table class="ons-table">
          <thead><tr><th>No.</th><th>Terakhir Disimpan</th><th>Supplier</th><th>No. SP</th><th>Produk</th><th class="text-right">Total</th><th>Action</th></tr></thead>
          <tbody>
            ${drafts.length ? drafts.map((d, idx) => {
              const total = (d.items || []).reduce((s, it) => s + Number(it.qty || 0) * Number(it.hpp_terakhir || it.hpp_unit || 0), 0);
              return `<tr>
                <td class="font-mono-num text-xs">${idx + 1}.</td>
                <td class="font-mono-num text-xs">${S().formatTgl(d.saved_at || '', true)}</td>
                <td class="text-xs font-bold">${S().esc(d.nama_pbf || d.id_pbf || '-')}</td>
                <td class="font-mono-num text-xs">${S().esc(d.no_sp || '(Otomatis)')}</td>
                <td class="text-xs">${(d.items || []).length} item</td>
                <td class="text-right font-mono-num text-xs font-bold">${seeCostDraft ? S().rp(total) : '*** Terbatas'}</td>
                <td>
                  <div class="flex gap-1.5">
                    <button type="button" onclick="window.loadSpDraftFromLocal('${S().escJs(d.id_draft)}')" class="ons-btn ons-btn-primary text-[11px] py-1 px-2.5">Lanjutkan</button>
                    <button type="button" onclick="window.deleteSpDraftFromLocal('${S().escJs(d.id_draft)}')" class="ons-btn ons-btn-danger text-[11px] py-1 px-2">Hapus</button>
                  </div>
                </td>
              </tr>`;
            }).join('') : '<tr><td colspan="7" class="text-center py-8 text-xs" style="color:var(--ons-text-soft)">Data tidak ditemukan.</td></tr>'}
          </tbody>
        </table>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t text-xs" style="border-color:var(--ons-border)">
        <div class="p-2.5 rounded-xl border bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300 flex-1">
          <b>Catatan:</b> Draft ini tersimpan di perangkat &amp; browser ini. Klik <b>Lanjutkan</b> lalu <b>Simpan SP</b> untuk menerbitkan Surat Pesanan resmi.
        </div>
        <button type="button" onclick="window.ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Kembali</button>
      </div>
    </div>`, { mode: 'spotlight', maxWidth: '820px' });
  };

  function syncSpDraftDomInputs(opts) {
    if (typeof document === 'undefined') return;
    const skipKey = (opts && opts.skipKey) ? String(opts.skipKey) : '';
    if (skipKey !== 'no_sp') {
      const noEl = document.getElementById('spDraftNoInp');
      if (noEl) spDraftNoSp = String(noEl.value || '').trim();
    }
    if (skipKey !== 'tanggal') {
      const tglEl = document.getElementById('spDraftTglInp');
      if (tglEl && tglEl.value) spDraftTanggal = String(tglEl.value || '').trim();
    }
    if (skipKey !== 'due_date' && spDraftPayMethod !== 'TUNAI') {
      const dueEl = document.getElementById('spDraftDueInp');
      if (dueEl) spDraftDueDate = String(dueEl.value || '').trim();
    }
    if (skipKey !== 'pemesan') {
      const pemEl = document.getElementById('spDraftPemesanInp');
      if (pemEl) spDraftPemesan = String(pemEl.value || '').trim();
    }
    if (skipKey !== 'catatan') {
      const catEl = document.getElementById('spDraftCatatanInp');
      if (catEl) spDraftCatatan = String(catEl.value || '').trim();
    }
    if (skipKey !== 'search') {
      const srcEl = document.getElementById('spDraftSearchInp');
      if (srcEl) spDraftSearch = String(srcEl.value || '');
    }
    if (skipKey !== 'cabang_id') {
      const cabEl = document.getElementById('spDraftCabangInp');
      if (cabEl) spDraftCabangId = String(cabEl.value || '').trim();
    }
    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('[data-sp-row][data-sp-field]').forEach((inp) => {
        const idx = Number(inp.getAttribute('data-sp-row'));
        const field = inp.getAttribute('data-sp-field');
        const it = spDraftItems[idx];
        if (!it || !field) return;
        const f = _resolveSpItemFaktor(it);
        if (field === 'hpp_terakhir') {
          const rawHStr = String(inp.value !== undefined && inp.value !== null ? inp.value : '').trim();
          const hParsed = rawHStr === '' ? NaN : Number(rawHStr);
          if (!Number.isFinite(hParsed) || hParsed < 0) {
            const safePrev = _getSafePrevSpHpp(it);
            it.hpp_terakhir = safePrev;
            it.hpp_unit = safePrev;
            it.hpp_dasar = f > 0 ? Math.round(safePrev / f) : safePrev;
            inp.value = String(safePrev);
            if (opts && opts.fromSubmit) {
              it._invalidHppRaw = rawHStr || String(inp.value);
            } else {
              delete it._invalidHppRaw;
              if (typeof global.toast === 'function') global.toast('Harga beli satuan (HPP) harus berupa angka valid (>= 0).', 'err');
              _refreshSpDraftRowTotalsDom(idx);
            }
          } else {
            delete it._invalidHppRaw;
            it.hpp_terakhir = hParsed;
            it.hpp_unit = hParsed;
            it.hpp_dasar = f > 0 ? Math.round(hParsed / f) : hParsed;
          }
        } else if (field === 'qty') {
          const rawQStr = String(inp.value !== undefined && inp.value !== null ? inp.value : '').trim();
          const qParsed = rawQStr === '' ? NaN : Number(rawQStr);
          if (!Number.isFinite(qParsed) || !Number.isInteger(qParsed) || qParsed < 1) {
            it._invalidQtyRaw = rawQStr || String(inp.value);
            it.qty = qParsed;
          } else {
            delete it._invalidQtyRaw;
            it.qty = qParsed;
            it.qty_dasar = qParsed * f;
          }
        } else {
          it[field] = String(inp.value || '');
        }
      });
    }
  }
  global.syncCreateSpInputsToState = syncSpDraftDomInputs;

  global.reopenCreateSpModal = (savedPbf) => {
    if (savedPbf && savedPbf.id_pbf) {
      if (String(savedPbf.id_pbf) !== String(spDraftPbfId || '')) spDraftAlamatPbf = '';
      spDraftPbfId = savedPbf.id_pbf;
      if (spDraftPayMethod !== 'TUNAI') {
        spDraftDueDate = computeSpDueFromPbf(spDraftPbfId, spDraftTanggal);
      }
    }
    S().openModal(buildCreateSpModalHtml(), 'full');
  };

  global.openSupplierFromCreateSp = () => {
    syncSpDraftDomInputs();
    S().closeModal();
    if (typeof global.openSupplierPbfModal === 'function') {
      global.openSupplierPbfModal('', {
        returnToCreateSp: true,
        onDone: (savedPbf) => global.reopenCreateSpModal(savedPbf)
      });
    }
  };

  global.saveSpDraftToLocal = () => {
    if (_isPreviewReadOnlySp()) return false;
    syncSpDraftDomInputs();
    const pbf = (S().AppState.supplierPbf || []).find((p) => p.id_pbf === spDraftPbfId || p.nama_pbf === spDraftPbfId) || {};
    const drafts = loadSpLocalDrafts();
    const draftId = spActiveDraftLocalId || ('SPD-' + Date.now());
    const entry = {
      id_draft: draftId,
      saved_at: new Date().toISOString(),
      editing_sp_id: spEditingId || '',
      plan_ids: spDraftPlanIds.slice(),
      target_cabang_id: spDraftCabangId || '',
      id_pbf: pbf.id_pbf || spDraftPbfId || '',
      nama_pbf: pbf.nama_pbf || spDraftPbfId || 'PBF Reguler',
      alamat_pbf: spDraftAlamatPbf || '',
      no_sp: spDraftNoSp,
      tanggal: spDraftTanggal || (S().localYmd ? S().localYmd(0) : _witaYmdSpFallback(0)),
      golongan_sp: spDraftGol || 'REGULER',
      metode_pembayaran: spDraftPayMethod || 'KREDIT',
      tgl_jatuh_tempo: spDraftDueDate || '',
      pemesan: spDraftPemesan || '',
      catatan: spDraftCatatan || '',
      items: spDraftItems
    };
    const idx = drafts.findIndex((x) => x.id_draft === draftId);
    if (idx >= 0) drafts[idx] = entry; else drafts.unshift(entry);
    saveSpLocalDrafts(drafts);
    spActiveDraftLocalId = '';
    spDraftPlanIds = [];
    S().closeModal();
    global.toast('Draft Pesanan Pembelian tersimpan di browser.', 'ok');
    global.renderActiveView();
  };

  global.loadSpDraftFromLocal = (draftId) => {
    const d = loadSpLocalDrafts().find((x) => x.id_draft === draftId);
    if (!d) return global.toast('Draft pesanan tidak ditemukan.', 'warn');
    spEditingId = d.editing_sp_id || '';
    spActiveDraftLocalId = d.id_draft;
    spDraftPlanIds = Array.isArray(d.plan_ids) ? d.plan_ids.map(String).filter(Boolean) : [];
    const savedTgtCab = String(d.target_cabang_id || '').trim();
    spDraftCabangId = (savedTgtCab && savedTgtCab.toUpperCase() !== 'ALL') ? savedTgtCab : '';
    spDraftNoSp = d.no_sp || '';
    spDraftTanggal = d.tanggal || (S().localYmd ? S().localYmd(0) : _witaYmdSpFallback(0));
    spDraftPbfId = d.id_pbf || '';
    spDraftAlamatPbf = String(d.alamat_pbf || '').trim();
    spDraftGol = d.golongan_sp || 'REGULER';
    spDraftPayMethod = d.metode_pembayaran || 'KREDIT';
    spDraftDueDate = d.tgl_jatuh_tempo || '';
    spDraftPemesan = d.pemesan || '';
    spDraftCatatan = d.catatan || '';
    spDraftSearch = '';
    spDraftItems = Array.isArray(d.items) ? d.items.map((it) => _buildNormalizedSpItem(it, spDraftGol)) : [];
    S().openModal(buildCreateSpModalHtml(), 'full');
  };

  global.deleteSpDraftFromLocal = (draftId) => {
    if (_isPreviewReadOnlySp()) return false;
    window.onsConfirmDelete({
      title: 'Hapus Draf SP',
      itemName: 'Draf Surat Pesanan',
      message: 'Apakah Anda yakin ingin menghapus draf Surat Pesanan ini?',
      confirmText: 'Ya, Hapus',
      cancelText: 'Tidak'
    }, () => {
      const next = loadSpLocalDrafts().filter((x) => x.id_draft !== draftId);
      saveSpLocalDrafts(next);
      global.openSpDraftModal();
    });
  };

  global.addSpBulkLowStockItems = () => {
    const st = S().AppState;
    const pbf = (st.supplierPbf || []).find((p) => p.id_pbf === spDraftPbfId || p.nama_pbf === spDraftPbfId);
    const pbfName = pbf ? pbf.nama_pbf : '';
    const lowAll = (st.masterObat || []).filter((o) => S().isCriticalStock ? S().isCriticalStock(o) : S().getSellableStok(o.id_obat) <= 0);
    const filtered = pbfName ? lowAll.filter((o) => o.pbf_utama === pbfName) : lowAll;
    const pool = filtered.length ? filtered : lowAll;
    // Strict BPOM compliance: Only include drugs matching current SP category (spDraftGol)
    const picked = pool.filter((o) => {
      const g = typeof global.resolveObatJenisSp === 'function' ? global.resolveObatJenisSp(o) : 'REGULER';
      return g === spDraftGol;
    });
    if (!picked.length) {
      return global.toast(`Tidak ada obat stok menipis dengan kategori regulasi ${spDraftGol} untuk distributor ini.`, 'info');
    }
    let added = 0;
    picked.forEach((o) => {
      if (!spDraftItems.some((x) => x.id_obat === o.id_obat)) {
        const s = S().getSellableStok(o.id_obat);
        spDraftItems.push(_buildNormalizedSpItem({
          id_obat: o.id_obat,
          nama_dagang: o.nama_dagang,
          zat_aktif: o.zat_aktif || '',
          golongan_bpom: spDraftGol,
          satuan: o.satuan_dasar || 'Unit',
          qty: S().calcSuggestedOrderQty ? S().calcSuggestedOrderQty(o, s) : 1,
          hpp_terakhir: Number(o.hpp_terakhir || o.hpp_avg || 0),
          keterangan: 'Defecta stok tipis'
        }, spDraftGol));
        added++;
      }
    });
    global.toast(added ? `${added} produk ${spDraftGol} stok menipis ditambahkan sekaligus.` : 'Semua produk rekomendasi sudah ada di daftar pesanan.', added ? 'ok' : 'info');
    S().openModal(buildCreateSpModalHtml(), 'full');
  };

  global.openSpModalFromPlans = (pbfName, golSp, itemsArr, catatan, planIds, targetCab) => {
    const st = S().AppState;
    const pbfs = st.supplierPbf || [];
    const matchedPbf = pbfs.find((p) => p.nama_pbf === pbfName || p.id_pbf === pbfName) || pbfs[0] || {};
    spEditingId = '';
    spActiveDraftLocalId = '';
    spDraftPlanIds = Array.isArray(planIds) ? planIds.map(String).filter(Boolean) : (itemsArr || []).map((x) => x.id_plan).filter(Boolean).map(String);
    const reqCab = String(targetCab || '').trim();
    spDraftCabangId = (reqCab && reqCab.toUpperCase() !== 'ALL') ? reqCab : '';
    spDraftGol = String(golSp || 'REGULER').toUpperCase();
    spDraftNoSp = generateSpNumber(spDraftGol);
    spDraftTanggal = S().localYmd ? S().localYmd(0) : _witaYmdSpFallback(0);
    spDraftPbfId = matchedPbf.id_pbf || '';
    spDraftAlamatPbf = '';
    spDraftPayMethod = 'KREDIT';
    spDraftDueDate = computeSpDueFromPbf(spDraftPbfId, spDraftTanggal);
    spDraftPemesan = '';
    spDraftCatatan = catatan || 'Dibuat dari Rencana Pembelian Apotek';
    spDraftSearch = '';
    
    // BPOM CDOB Guard: Only import items matching this specific SP category
    const filteredItems = (itemsArr || []).filter((it) => {
      const o = (st.masterObat || []).find((m) => m.id_obat === it.id_obat);
      const itemGol = o && typeof global.resolveObatJenisSp === 'function'
        ? global.resolveObatJenisSp(o)
        : (it.jenis_sp || (typeof global.resolveObatJenisSp === 'function' && it.golongan_bpom ? global.resolveObatJenisSp(it) : spDraftGol));
      return itemGol === spDraftGol;
    });

    spDraftItems = filteredItems.map((it) => _buildNormalizedSpItem(it, spDraftGol));
    S().openModal(buildCreateSpModalHtml(), 'full');
  };

  global.openCreateSpModal = () => {
    const pbfs = S().AppState.supplierPbf || [];
    spEditingId = '';
    spActiveDraftLocalId = '';
    spDraftPlanIds = [];
    spDraftCabangId = '';
    spDraftGol = 'REGULER';
    spDraftNoSp = generateSpNumber('REGULER');
    spDraftTanggal = S().localYmd ? S().localYmd(0) : _witaYmdSpFallback(0);
    spDraftPbfId = (pbfs[0] && pbfs[0].id_pbf) || '';
    spDraftAlamatPbf = '';
    spDraftPayMethod = 'KREDIT';
    spDraftDueDate = computeSpDueFromPbf(spDraftPbfId, spDraftTanggal);
    spDraftPemesan = '';
    spDraftItems = [];
    spDraftSearch = '';
    spDraftCatatan = '';
    S().openModal(buildCreateSpModalHtml(), 'full');
  };

  global.openEditSpModal = (idSp) => {
    const st = S().AppState;
    const sp = (st.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return global.toast('Data Surat Pesanan tidak ditemukan.', 'warn');
    if (_isSpEditLocked(sp)) {
      return global.toast('Surat Pesanan yang sudah diterima atau dibatalkan tidak dapat diubah lagi.', 'warn');
    }
    const pbf = (st.supplierPbf || []).find((p) => p.id_pbf === sp.id_pbf || p.nama_pbf === sp.nama_pbf);
    spEditingId = sp.id_sp;
    spActiveDraftLocalId = '';
    spDraftPlanIds = [];
    const editSpCab = String(sp.cabang_id || '').trim();
    spDraftCabangId = (editSpCab && editSpCab.toUpperCase() !== 'ALL') ? editSpCab : '';
    spDraftNoSp = sp.no_sp || '';
    spDraftTanggal = (S().normalizeDateIso ? S().normalizeDateIso(sp.tanggal || sp.tgl_sp) : '') || (S().localYmd ? S().localYmd(0) : _witaYmdSpFallback(0));
    spDraftPbfId = (pbf && pbf.id_pbf) || sp.id_pbf || ((st.supplierPbf[0] && st.supplierPbf[0].id_pbf) || '');
    spDraftAlamatPbf = String(sp.alamat_pbf || '').trim();
    spDraftGol = String(sp.golongan_sp || 'REGULER').toUpperCase();
    spDraftPayMethod = String(sp.metode_pembayaran || 'KREDIT').toUpperCase();
    const normDue = S().normalizeDateIso ? S().normalizeDateIso(sp.tgl_jatuh_tempo) : sp.tgl_jatuh_tempo;
    spDraftDueDate = normDue || (spDraftPayMethod === 'TUNAI' ? '' : computeSpDueFromPbf(spDraftPbfId, spDraftTanggal));
    spDraftPemesan = sp.dibuat_oleh || '';
    spDraftCatatan = sp.catatan || '';
    spDraftSearch = '';
    spDraftItems = parseSpItems(sp).map((it) => _buildNormalizedSpItem(it, spDraftGol));
    S().openModal(buildCreateSpModalHtml(), 'full');
  };

  global.setSpDraftField = async (key, val) => {
    if (key === 'search') {
      spDraftSearch = val;
      const listEl = document.getElementById('spDraftCatalogList');
      if (listEl) {
        listEl.innerHTML = _renderSpCatalogCandidatesHtml();
        return;
      }
    }
    syncSpDraftDomInputs({ skipKey: key });
    if (key === 'no_sp') spDraftNoSp = val;
    else if (key === 'tanggal') {
      spDraftTanggal = val;
      if (spDraftPayMethod !== 'TUNAI') spDraftDueDate = computeSpDueFromPbf(spDraftPbfId, val);
    } else if (key === 'pbf') {
      if (String(val || '') !== String(spDraftPbfId || '')) spDraftAlamatPbf = '';
      spDraftPbfId = val;
      if (spDraftPayMethod !== 'TUNAI') spDraftDueDate = computeSpDueFromPbf(val, spDraftTanggal);
    } else if (key === 'gol') {
      const newGol = String(val || 'REGULER').toUpperCase();
      if (spDraftItems.length > 0) {
        const mismatched = spDraftItems.filter((it) => {
          const o = (S().AppState.masterObat || []).find((m) => m.id_obat === it.id_obat);
          const itGol = o && typeof global.resolveObatJenisSp === 'function'
            ? global.resolveObatJenisSp(o)
            : (it.jenis_sp || (typeof global.resolveObatJenisSp === 'function' ? global.resolveObatJenisSp(it) : (it.golongan_bpom || 'REGULER')));
          return itGol !== newGol;
        });
        if (mismatched.length > 0) {
          const msgGol = `Perhatian Regulasi BPOM:\nMengubah jenis SP menjadi ${newGol} akan menghapus ${mismatched.length} item obat yang tidak sesuai dengan regulasi SP ini (${mismatched.map((x) => x.nama_dagang).slice(0, 3).join(', ')}...).\n\nLanjutkan perubahan jenis SP?`;
          const proceed = typeof window.onsConfirmAction === 'function'
            ? await window.onsConfirmAction({ tone: 'warning', title: 'Perhatian Regulasi BPOM', plainText: msgGol, confirmText: 'Ya, Lanjutkan' })
            : true;
          if (!proceed) {
            S().openModal(buildCreateSpModalHtml(), 'full');
            return;
          }
          spDraftItems = spDraftItems.filter((it) => !mismatched.includes(it));
        }
      }
      spDraftGol = newGol;
      if (!spEditingId) {
        spDraftNoSp = generateSpNumber(newGol);
      }
    } else if (key === 'pay_method') {
      spDraftPayMethod = val;
      spDraftDueDate = val === 'TUNAI' ? '' : computeSpDueFromPbf(spDraftPbfId, spDraftTanggal);
    } else if (key === 'due_date') spDraftDueDate = val;
    else if (key === 'pemesan') spDraftPemesan = val;
    else if (key === 'catatan') spDraftCatatan = val;
    else if (key === 'cabang_id') spDraftCabangId = String(val || '').trim();
    if (!['catatan', 'no_sp', 'pemesan', 'cabang_id'].includes(key)) {
      S().openModal(buildCreateSpModalHtml(), 'full');
    } else {
      _refreshSpDraftLivePreview();
    }
  };

  global.addSpDraftCustomItem = () => {
    syncSpDraftDomInputs();
    const nmEl = document.getElementById('spCustomNameInp');
    const unitEl = document.getElementById('spCustomUnitInp');
    const nm = nmEl ? String(nmEl.value || '').trim() : '';
    const unit = (unitEl ? String(unitEl.value || '').trim() : '') || 'Box';
    if (!nm) return global.toast('Isi nama obat/alkes terlebih dahulu.', 'warn');
    spDraftItems.push(_buildNormalizedSpItem({
      id_obat: 'CUSTOM-' + Date.now().toString().slice(-5),
      nama_dagang: nm,
      zat_aktif: '-',
      golongan_bpom: spDraftGol || 'REGULER',
      satuan: unit,
      qty: 1,
      hpp_terakhir: 0,
      keterangan: ''
    }, spDraftGol));
    S().openModal(buildCreateSpModalHtml(), 'full');
  };

  global.addSpDraftItem = (idObat) => {
    syncSpDraftDomInputs();
    const o = (S().AppState.masterObat || []).find((m) => m.id_obat === idObat);
    if (!o) return;
    const itemGol = typeof global.resolveObatJenisSp === 'function' ? global.resolveObatJenisSp(o) : 'REGULER';
    if (itemGol !== spDraftGol) {
      return global.toast(`Pelanggaran Regulasi BPOM: Obat "${o.nama_dagang}" (${itemGol}) TIDAK BOLEH dicampur ke dalam SP ${spDraftGol}! Silakan buat SP ${itemGol} tersendiri.`, 'err');
    }
    const exist = spDraftItems.find((x) => x.id_obat === idObat);
    if (exist) {
      const f = _resolveSpItemFaktor(exist);
      exist.qty = Number(exist.qty || 0) + (f > 1 ? 1 : 10);
      exist.qty_dasar = exist.qty * f;
    } else {
      spDraftItems.push(_buildNormalizedSpItem({
        id_obat: o.id_obat,
        nama_dagang: o.nama_dagang,
        zat_aktif: o.zat_aktif || '',
        golongan_bpom: itemGol,
        satuan: o.satuan_1 || o.satuan_dasar || 'Unit',
        qty: (S().getStokMin && S().getStokMin(o)) ? S().getStokMin(o) : 1,
        hpp_terakhir: Number(o.hpp_terakhir || o.hpp_avg || 0),
        keterangan: ''
      }, itemGol));
    }
    S().openModal(buildCreateSpModalHtml(), 'full');
  };

  global.changeSpDraftUnit = async (idx, satVal) => {
    syncSpDraftDomInputs();
    const it = spDraftItems[idx];
    if (!it) return;
    const st = (S() && S().AppState) || {};
    const obRef = (it.id_obat && !String(it.id_obat).startsWith('CUSTOM-') && Array.isArray(st.masterObat))
      ? st.masterObat.find((m) => String(m.id_obat) === String(it.id_obat))
      : null;
    let targetSat = String(satVal || '').trim();
    let customFaktor = null;
    if (targetSat === '__CUSTOM__') {
      const curSat = String(it.satuan_pesan || it.satuan || it.satuan_dasar || 'Box').trim();
      const curFak = _resolveSpItemFaktor(it);
      const rawAns = typeof window.onsPromptDialog === 'function'
        ? await window.onsPromptDialog({
            title: 'Satuan Pesanan Kustom',
            message: 'Ketik nama satuan sesuai keinginan (atau Format Satuan:Isi agar stok terkonversi, misal "Dus:12" atau "Karton:100").',
            defaultValue: curFak > 1 ? `${curSat}:${curFak}` : curSat,
            placeholder: 'Contoh: Dus:12 atau Strip',
            confirmText: 'Gunakan Satuan',
            cancelText: 'Batal'
          })
        : (global.toast('Dialog input kustom belum siap.', 'warn'), null);
      const cleanedAns = String(rawAns || '').trim();
      if (!cleanedAns) {
        S().openModal(buildCreateSpModalHtml(), 'full');
        return;
      }
      const m = cleanedAns.match(/^([^:=]+?)(?:\s*[:=]\s*(\d+))?$/);
      targetSat = m ? String(m[1] || '').trim() : cleanedAns;
      if (m && m[2]) customFaktor = Math.max(1, Number(m[2]));
      if (!targetSat) {
        S().openModal(buildCreateSpModalHtml(), 'full');
        return;
      }
    }
    const uOpts = _getSpItemUnitList(obRef, targetSat, customFaktor !== null ? customFaktor : 1);
    const chosen = uOpts.find((u) => u.satuan.toLowerCase() === targetSat.toLowerCase()) || uOpts[0];
    if (!chosen) return;
    const oldFaktor = _resolveSpItemFaktor(it);
    const oldHpp = Number(it.hpp_terakhir !== undefined ? it.hpp_terakhir : (it.hpp_unit || 0));
    const catalogBase = obRef ? Math.max(0, Number(obRef.hpp_terakhir || obRef.hpp_avg || 0)) : 0;
    const baseHpp = Number(it.hpp_dasar || 0) > 0
      ? Number(it.hpp_dasar)
      : (oldHpp > 0 ? Math.round(oldHpp / oldFaktor) : catalogBase);
    const newFaktor = Math.max(1, Number(customFaktor !== null ? customFaktor : (chosen.faktor || 1)));
    const newUnitHpp = Math.round(baseHpp * newFaktor);
    const baseSat = (obRef && String(obRef.satuan_1 || obRef.satuan_dasar || 'Unit').trim()) || it.satuan_dasar_obat || chosen.baseSatuan || chosen.satuan;
    it.satuan = chosen.satuan;
    it.satuan_pesan = chosen.satuan;
    it.satuan_dasar = chosen.satuan;
    it.satuan_dasar_obat = baseSat;
    it.faktor_konversi = newFaktor;
    it.qty = Math.max(1, Number(it.qty || 1));
    it.qty_dasar = it.qty * newFaktor;
    it.hpp_dasar = baseHpp;
    it.hpp_terakhir = newUnitHpp;
    it.hpp_unit = newUnitHpp;
    S().openModal(buildCreateSpModalHtml(), 'full');
  };

  function _refreshSpDraftRowTotalsDom(idx) {
    const it = spDraftItems[idx];
    const seeCostDom = _canSeeCostPro();
    let f = 1;
    let subEl = null;
    let baseHppEl = null;
    if (it) {
      f = _resolveSpItemFaktor(it);
      const q = Math.max(1, Number(it.qty || 1));
      const h = Math.max(0, Number(it.hpp_terakhir !== undefined ? it.hpp_terakhir : (it.hpp_unit || 0)));
      const obRef = (it.id_obat && !String(it.id_obat).startsWith('CUSTOM-'))
        ? (S().AppState.masterObat || []).find((m) => String(m.id_obat) === String(it.id_obat))
        : null;
      const baseSat = String(it.satuan_dasar_obat || (obRef && (obRef.satuan_1 || obRef.satuan_dasar)) || it.satuan || 'Unit').trim();
      subEl = document.getElementById('spDraftSubCell_' + idx);
      if (subEl) subEl.textContent = seeCostDom ? S().rp(q * h) : '*** Terbatas';
      const baseQtyEl = document.getElementById('spDraftBaseQty_' + idx);
      if (baseQtyEl && f > 1) baseQtyEl.textContent = '= ' + (q * f) + ' ' + baseSat;
      baseHppEl = document.getElementById('spDraftBaseHpp_' + idx);
      if (baseHppEl && f > 1) baseHppEl.textContent = seeCostDom ? (S().rp(Math.round(h / f)) + '/' + baseSat) : '*** Terbatas';
    }
    const grand = spDraftItems.reduce((s, r) => s + (Math.max(1, Number(r.qty || 1)) * Math.max(0, Number(r.hpp_terakhir !== undefined ? r.hpp_terakhir : (r.hpp_unit || 0)))), 0);
    const hdrBadge = document.getElementById('spDraftEstTotalBadge');
    if (subEl && it && !seeCostDom) subEl.textContent = '*** Terbatas';
    if (baseHppEl && f > 1 && !seeCostDom) baseHppEl.textContent = '*** Terbatas';
    if (hdrBadge) hdrBadge.textContent = 'TOTAL ' + (seeCostDom ? S().rp(grand) : '*** Terbatas');
    const ftrTotal = document.getElementById('spDraftFooterTotal');
    if (ftrTotal) ftrTotal.textContent = 'TOTAL PESANAN: ' + (seeCostDom ? S().rp(grand) : '*** Terbatas');
    _refreshSpDraftLivePreview();
  }

  global.previewSpDraftNumericInput = (idx, field, val) => {
    const it = spDraftItems[idx];
    if (!it) return;
    const rawStr = String(val !== undefined && val !== null ? val : '').trim();
    if (rawStr === '') return;
    const n = Number(rawStr);
    const f = _resolveSpItemFaktor(it);
    if (field === 'qty') {
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) return;
      delete it._invalidQtyRaw;
      it.qty = n;
      it.qty_dasar = n * f;
    } else if (field === 'hpp_terakhir') {
      if (!Number.isFinite(n) || n < 0) return;
      delete it._invalidHppRaw;
      it.hpp_terakhir = n;
      it.hpp_unit = n;
      it.hpp_dasar = f > 0 ? Math.round(n / f) : n;
    }
    _refreshSpDraftRowTotalsDom(idx);
  };

  function _getSafePrevSpHpp(it) {
    const prev = Number(it && (it.hpp_terakhir !== undefined ? it.hpp_terakhir : it.hpp_unit));
    return (Number.isFinite(prev) && prev >= 0) ? prev : 0;
  }

  function _applySpDraftHppVal(idx, val) {
    const it = spDraftItems[idx];
    if (!it) return false;
    const rawStr = String(val !== undefined && val !== null ? val : '').trim();
    const h = rawStr === '' ? NaN : Number(rawStr);
    if (!Number.isFinite(h) || h < 0) {
      if (typeof global.toast === 'function') global.toast('Harga beli satuan (HPP) harus berupa angka valid (>= 0).', 'err');
      const safePrev = _getSafePrevSpHpp(it);
      const fPrev = _resolveSpItemFaktor(it);
      it.hpp_terakhir = safePrev;
      it.hpp_unit = safePrev;
      it.hpp_dasar = fPrev > 0 ? Math.round(safePrev / fPrev) : safePrev;
      delete it._invalidHppRaw;
      if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
        const inp = document.querySelector(`[data-sp-row="${idx}"][data-sp-field="hpp_terakhir"]`);
        if (inp) inp.value = String(safePrev);
      }
      _refreshSpDraftRowTotalsDom(idx);
      return false;
    }
    delete it._invalidHppRaw;
    const f = _resolveSpItemFaktor(it);
    it.hpp_terakhir = h;
    it.hpp_unit = h;
    it.hpp_dasar = f > 0 ? Math.round(h / f) : h;
    return true;
  }

  function _applySpDraftQtyVal(idx, val) {
    const it = spDraftItems[idx];
    if (!it) return false;
    const rawStr = String(val !== undefined && val !== null ? val : '').trim();
    const q = rawStr === '' ? NaN : Number(rawStr);
    if (!Number.isFinite(q) || !Number.isInteger(q) || q < 1) {
      if (typeof global.toast === 'function') global.toast('Kuantitas SP harus berupa bilangan bulat positif (>= 1).', 'err');
      const safePrev = (Number.isFinite(Number(it.qty)) && Number.isInteger(Number(it.qty)) && Number(it.qty) >= 1) ? Number(it.qty) : 1;
      it.qty = safePrev;
      it.qty_dasar = safePrev * _resolveSpItemFaktor(it);
      delete it._invalidQtyRaw;
      if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
        const inp = document.querySelector(`[data-sp-row="${idx}"][data-sp-field="qty"]`);
        if (inp) inp.value = String(safePrev);
      }
      _refreshSpDraftRowTotalsDom(idx);
      return false;
    }
    delete it._invalidQtyRaw;
    it.qty = q;
    it.qty_dasar = q * _resolveSpItemFaktor(it);
    return true;
  }

  global.updateSpDraftField = (idx, field, val) => {
    const it = spDraftItems[idx];
    if (!it) return;
    let needModalRebuild = false;
    if (field === 'hpp_terakhir') {
      if (!_applySpDraftHppVal(idx, val)) return false;
    } else if (field === 'qty') {
      if (!_applySpDraftQtyVal(idx, val)) return false;
    } else {
      it[field] = String(val || '');
      if (field === 'satuan_dasar' || field === 'satuan') {
        it.satuan = it[field];
        it.satuan_pesan = it[field];
        it.satuan_dasar = it[field];
        needModalRebuild = true;
      }
    }
    if (needModalRebuild) {
      S().openModal(buildCreateSpModalHtml(), 'full');
    } else {
      _refreshSpDraftRowTotalsDom(idx);
    }
  };

  global.updateSpDraftQty = (idx, val) => {
    if (spDraftItems[idx]) {
      if (!_applySpDraftQtyVal(idx, val)) return false;
    }
    _refreshSpDraftRowTotalsDom(idx);
  };

  global.removeSpDraftItem = (idx) => {
    syncSpDraftDomInputs();
    spDraftItems.splice(idx, 1);
    S().openModal(buildCreateSpModalHtml(), 'full');
  };

  global.submitCreateSpManual = async (asNew) => {
    if (_isPreviewReadOnlySp()) return false;
    try {
      syncSpDraftDomInputs({ fromSubmit: true });
      if (!spDraftItems.length) throw new Error('Tambahkan minimal 1 item obat ke Surat Pesanan.');
      const saveAsNew = asNew === true;
      const pbf = (S().AppState.supplierPbf || []).find((p) => p.id_pbf === spDraftPbfId || p.nama_pbf === spDraftPbfId) || null;
      if (!pbf || !pbf.id_pbf || !pbf.nama_pbf) {
        throw new Error('Pilih Supplier / Distributor PBF resmi yang valid sebelum menerbitkan Surat Pesanan.');
      }

      // BPOM CDOB Segregation check + strict integer qty + finite non-negative HPP check
      for (const it of spDraftItems) {
        const q = Number(it && it.qty);
        if ((it && it._invalidQtyRaw !== undefined) || !Number.isFinite(q) || !Number.isInteger(q) || q < 1) {
          throw new Error(`Kuantitas pesanan "${(it && it.nama_dagang) || 'Produk'}" harus berupa bilangan bulat positif (>= 1).`);
        }
        const rawH = it && (it.hpp_terakhir !== undefined ? it.hpp_terakhir : it.hpp_unit);
        const h = (rawH === '' || rawH === null || rawH === undefined) ? NaN : Number(rawH);
        const hadInvalidHpp = Boolean(it && it._invalidHppRaw !== undefined);
        if (hadInvalidHpp) delete it._invalidHppRaw;
        if (hadInvalidHpp || !Number.isFinite(h) || h < 0) {
          throw new Error(`Harga beli satuan (HPP) "${(it && it.nama_dagang) || 'Produk'}" harus berupa angka valid (>= 0).`);
        }
        const o = (S().AppState.masterObat || []).find((m) => m.id_obat === it.id_obat);
        const itemGol = o && typeof global.resolveObatJenisSp === 'function'
          ? global.resolveObatJenisSp(o)
          : (it.jenis_sp || (typeof global.resolveObatJenisSp === 'function' && it.golongan_bpom ? global.resolveObatJenisSp(it) : (it.golongan_bpom || 'REGULER')));
        if (itemGol !== spDraftGol) {
          throw new Error(`Pelanggaran Regulasi BPOM: Obat "${it.nama_dagang}" terdeteksi golongan ${itemGol}, TIDAK BOLEH dicampur ke dalam SP ${spDraftGol}. Harap hapus item tersebut dan terbitkan SP tersendiri.`);
        }
      }

      const existingSp = spEditingId ? (S().AppState.suratPesanan || []).find((x) => x.id_sp === spEditingId) : null;
      const wasEdit = Boolean(spEditingId) && !saveAsNew;
      if (wasEdit && existingSp && _isSpEditLocked(existingSp)) {
        throw new Error('Surat Pesanan yang sudah diterima atau dibatalkan tidak dapat diubah lagi.');
      }
      let finalNoSp = spDraftNoSp;
      if (saveAsNew && existingSp && (!finalNoSp || finalNoSp === existingSp.no_sp)) {
        finalNoSp = generateSpNumber(spDraftGol || 'REGULER');
      }

      const stSp = S().AppState || {};
      const stSpCab = String(stSp.cabangId || '').trim();
      const isAllSpMode = stSpCab.toUpperCase() === 'ALL';
      let resolvedSpCabang = '';
      if (isAllSpMode) {
        const cabEl = (typeof document !== 'undefined' && typeof document.getElementById === 'function')
          ? document.getElementById('spDraftCabangInp')
          : null;
        const pickedCab = cabEl ? String(cabEl.value || '').trim() : String(spDraftCabangId || '').trim();
        if (pickedCab && pickedCab.toUpperCase() !== 'ALL') {
          resolvedSpCabang = pickedCab;
        } else if (!cabEl && wasEdit && existingSp && existingSp.cabang_id && String(existingSp.cabang_id).trim().toUpperCase() !== 'ALL') {
          resolvedSpCabang = String(existingSp.cabang_id).trim();
        } else {
          throw new Error('Mode Semua Cabang (ALL): pilih cabang tujuan terlebih dahulu sebelum menerbitkan Surat Pesanan.');
        }
      } else {
        const defBrSp = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
        resolvedSpCabang = stSpCab || defBrSp;
      }

      const pbfMetaSave = _resolveSpPbfExtra(pbf, null);
      const payload = {
        cabang_id: resolvedSpCabang,
        id_pbf: pbf.id_pbf,
        nama_pbf: pbf.nama_pbf,
        alamat_pbf: spDraftAlamatPbf || pbfMetaSave.alamat || '',
        golongan_sp: spDraftGol || 'REGULER',
        metode_pembayaran: spDraftPayMethod || 'KREDIT',
        tgl_jatuh_tempo: spDraftPayMethod === 'TUNAI' ? '' : spDraftDueDate,
        pemesan: spDraftPemesan,
        tanggal: spDraftTanggal || (S().localYmd ? S().localYmd(0) : _witaYmdSpFallback(0)),
        items: spDraftItems,
        create_doc: false,
        catatan: spDraftCatatan
      };
      if (wasEdit) payload.id_sp = spEditingId;
      if (finalNoSp) payload.no_sp = finalNoSp;
      const confirmSpMsg = wasEdit
        ? ('Konfirmasi: Simpan perubahan Surat Pesanan (SP) untuk ' + (pbf.nama_pbf || 'PBF') + '?')
        : ('Konfirmasi: Terbitkan Surat Pesanan (SP) baru untuk ' + (pbf.nama_pbf || 'PBF') + ' (' + spDraftItems.length + ' item)?');
      if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction(confirmSpMsg))) return;
      const supPinSave = await _promptSupervisorPinForSpPro(existingSp ? [payload, existingSp] : payload, wasEdit ? 'Mengedit' : 'Menerbitkan');
      if (supPinSave === null) return false;
      if (supPinSave) payload.supervisor_pin = supPinSave;
      const res = await API().callApi('sp.save', payload, { isWrite: true });
      if (spDraftPlanIds.length && typeof global.removeConvertedPlans === 'function') {
        global.removeConvertedPlans(spDraftPlanIds);
      }
      spDraftPlanIds = [];
      if (spActiveDraftLocalId) {
        saveSpLocalDrafts(loadSpLocalDrafts().filter((x) => x.id_draft !== spActiveDraftLocalId));
        spActiveDraftLocalId = '';
      }
      spEditingId = '';
      spDraftCabangId = '';
      spDraftAlamatPbf = '';
      S().closeModal();
      global.toast('Surat Pesanan ' + (res && res.item ? res.item.no_sp : '') + (wasEdit ? ' berhasil diperbarui!' : ' berhasil dibuat!'), 'ok');
      await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
      if (typeof global.setFakturTab === 'function') global.setFakturTab('sp');
      if (res && res.item && res.item.id_sp) {
        global.openSpA4PreviewModal(res.item.id_sp);
      }
    } catch (e) {
      global.toast(e.message, 'err');
      return false;
    }
  };

  global.setSpFilterPbf = (pbfId) => {
    spFilterPbf = pbfId || '';
    _pruneSpSelectedIds();
    if (typeof global.setFakturTab === 'function') global.setFakturTab('sp');
    else global.renderActiveView();
  };

  global.setSpFilterGol = (gol) => {
    spFilterGol = gol || 'SEMUA';
    _pruneSpSelectedIds();
    if (typeof global.setFakturTab === 'function') global.setFakturTab('sp');
    else global.renderActiveView();
  };

  global.regenerateDraftSpNumber = () => {
    syncSpDraftDomInputs();
    spDraftNoSp = generateSpNumber(spDraftGol);
    const noInp = document.getElementById('spDraftNoInp');
    if (noInp) noInp.value = spDraftNoSp;
    S().openModal(buildCreateSpModalHtml(), 'full');
    global.toast('Nomor SP otomatis diperbarui: ' + spDraftNoSp, 'info');
  };

  global.duplicateSp = (idSp) => {
    const st = S().AppState;
    const sp = (st.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return global.toast('Surat Pesanan tidak ditemukan.', 'warn');
    const pbf = (st.supplierPbf || []).find((p) => p.id_pbf === sp.id_pbf || p.nama_pbf === sp.nama_pbf);
    spEditingId = '';
    spActiveDraftLocalId = '';
    spDraftPlanIds = [];
    const dupSpCab = String(sp.cabang_id || '').trim();
    spDraftCabangId = (dupSpCab && dupSpCab.toUpperCase() !== 'ALL') ? dupSpCab : '';
    spDraftGol = String(sp.golongan_sp || 'REGULER').toUpperCase();
    spDraftNoSp = generateSpNumber(spDraftGol);
    spDraftTanggal = S().localYmd ? S().localYmd(0) : _witaYmdSpFallback(0);
    spDraftPbfId = (pbf && pbf.id_pbf) || sp.id_pbf || ((st.supplierPbf[0] && st.supplierPbf[0].id_pbf) || '');
    spDraftAlamatPbf = String(sp.alamat_pbf || '').trim();
    spDraftPayMethod = String(sp.metode_pembayaran || 'KREDIT').toUpperCase();
    spDraftDueDate = computeSpDueFromPbf(spDraftPbfId, spDraftTanggal);
    spDraftPemesan = (st.user && (st.user.nama_lengkap || st.user.nama)) || 'Apoteker Penanggung Jawab';
    spDraftCatatan = sp.catatan ? 'Duplikat dari ' + (sp.no_sp || '') + ': ' + sp.catatan : '';
    spDraftSearch = '';
    spDraftItems = parseSpItems(sp).map((it) => _buildNormalizedSpItem(it, spDraftGol));
    S().closeModal();
    S().openModal(buildCreateSpModalHtml(), 'full');
    global.toast('Data SP berhasil diduplikat ke draf baru dengan No. SP otomatis!', 'ok');
  };

  global.confirmCancelSp = (idSp) => withProLock('confirmCancelSp:' + idSp, async () => {
    if (_isPreviewReadOnlySp()) return false;
    const st = S().AppState;
    const sp = (st.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return global.toast('Surat Pesanan tidak ditemukan.', 'warn');
    const sttUp = String(sp.status_sp || '').toUpperCase();
    if (_isSpEditLocked(sp)) {
      const lockMsg = sttUp === 'DIBATALKAN'
        ? 'Surat Pesanan ini sudah dibatalkan.'
        : 'Surat Pesanan yang sudah diterima (penuh/sebagian) tidak dapat dibatalkan.';
      return global.toast(lockMsg, 'warn');
    }
    const alasan = await window.onsPromptDialog({
      tone: 'danger',
      title: 'Batalkan Surat Pesanan ' + (sp.no_sp || idSp),
      message: 'Masukkan alasan pembatalan resmi untuk tercatat di jejak audit pengadaan:',
      defaultValue: 'Stok PBF kosong / Revisi pemesanan',
      placeholder: 'Contoh: Stok PBF kosong / Revisi pemesanan',
      confirmText: 'Ya, Batalkan SP',
      cancelText: 'Kembali'
    });
    if (alasan === null) return;
    const supPinCancel = await _promptSupervisorPinForSpPro(sp, 'Membatalkan');
    if (supPinCancel === null) return;
    try {
      const cancelPayload = { id_sp: idSp, alasan: (alasan || '').trim() || 'Dibatalkan oleh staf apotek' };
      if (supPinCancel) cancelPayload.supervisor_pin = supPinCancel;
      await API().callApi('sp.cancel', cancelPayload, { isWrite: true });
      if (typeof S().closeModal === 'function') S().closeModal();
      global.toast('Surat Pesanan ' + (sp.no_sp || idSp) + ' berhasil dibatalkan.', 'ok');
      await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
      if (typeof global.setFakturTab === 'function') global.setFakturTab('sp');
      else global.renderActiveView();
    } catch (e) {
      global.toast('Gagal membatalkan Surat Pesanan: ' + e.message, 'err');
    }
  });

  function getCurrentSpPreviewCfg(idSp) {
    const st = S().AppState;
    const sp = (st.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return getSpPreviewDefaultConfig();
    if (spPreviewDraftCfg && spPreviewDraftSpId === idSp) return spPreviewDraftCfg;
    return resolveEffectiveSpPreviewConfig(sp);
  }

  function refreshSpPreviewDomLive(idSp) {
    const sp = (S().AppState.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return;
    const host = document.getElementById('spA4PreviewPaperHost');
    if (host) {
      const cfg = getCurrentSpPreviewCfg(idSp);
      host.innerHTML = _buildSpDocSequenceHtml(sp, cfg, { _editMode: spPreviewEditOpen, _forPrint: false });
      const zoomBox = document.getElementById('spPreviewZoomBox');
      if (zoomBox && typeof zoomBox.setAttribute === 'function') zoomBox.setAttribute('style', _getSpZoomTransformStyle(cfg.paper_size));
      _syncSpZoomSpacer();
    }
    const dirtyBanner = document.getElementById('spPreviewDirtyIndicator');
    if (dirtyBanner) dirtyBanner.classList.toggle('hidden', !spPreviewDirty);
  }

  global.downloadSpDocument = (idSp) => {
    const sp = (S().AppState.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return global.toast('Surat Pesanan tidak ditemukan.', 'warn');
    const cfg = getCurrentSpPreviewCfg(idSp);
    const pageSizeCss = cfg.paper_size === 'A5' ? '@page { size: A5 portrait; margin: 8mm; }' : '@page { size: A4 portrait; margin: 12mm; }';
    const docHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8"/>
  <title>Surat Pesanan - ${S().esc(sp.no_sp || idSp)}</title>
  <style>
    ${pageSizeCss}
    body { margin: 0; background: #e2e8f0; font-family: 'Segoe UI', Arial, sans-serif; display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 20px; }
    .ons-sp-page-block { width: 100%; display: flex; flex-direction: column; align-items: center; }
    .ons-sp-page-chip { font-size: 11px; font-weight: 700; color: #334155; background: #fff; border: 1px solid #cbd5e1; border-radius: 999px; padding: 3px 10px; margin-bottom: 6px; }
    @media print { body { background: #fff; padding: 0; display: block; gap: 0; } .ons-sp-page-chip { display: none !important; } .ons-sp-page-block { display: block; margin-bottom: 0 !important; } .ons-sp-page-block:not(:last-child) { page-break-after: always; break-after: page; } .ons-kop-preprinted { border: none !important; visibility: hidden !important; } }
  </style>
</head>
<body>
  ${_buildSpDocSequenceHtml(sp, cfg, { _editMode: false, _forPrint: false })}
</body>
</html>`;
    const blob = new Blob([docHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Surat_Pesanan_${String(sp.no_sp || idSp).replace(/[^a-zA-Z0-9_-]/g, '_')}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    global.toast('Dokumen Surat Pesanan HTML berhasil diunduh sesuai preview terbaru.', 'ok');
  };

  global.changeSpRangkap = (idSp, val) => {
    const n = Number(val || 0);
    spPreviewRangkap = n;
    const cfg = getCurrentSpPreviewCfg(idSp);
    spPreviewDraftSpId = idSp;
    spPreviewDraftCfg = Object.assign({}, cfg, { rangkap: n });
    spPreviewDirty = true;
    global.openSpA4PreviewModal(idSp);
  };

  global.setSpViewMode = (mode) => {
    spViewMode = mode || 'PESANAN';
    if (typeof global.setFakturTab === 'function') global.setFakturTab('sp');
    else global.renderActiveView();
  };

  global.toggleSpHideKopPreview = (idSp, checked) => {
    const b = Boolean(checked);
    spPreviewHideKop = b;
    const cfg = getCurrentSpPreviewCfg(idSp);
    spPreviewDraftSpId = idSp;
    spPreviewDraftCfg = Object.assign({}, cfg, { hide_kop: b });
    spPreviewDirty = true;
    global.openSpA4PreviewModal(idSp);
  };

  global.changeSpPaperSize = (idSp, size) => {
    const sVal = String(size || 'A4').toUpperCase() === 'A5' ? 'A5' : 'A4';
    spPaperSize = sVal;
    const cfg = getCurrentSpPreviewCfg(idSp);
    spPreviewDraftSpId = idSp;
    spPreviewDraftCfg = Object.assign({}, cfg, { paper_size: sVal });
    spPreviewDirty = true;
    global.openSpA4PreviewModal(idSp);
  };

  global.toggleSpPreviewEditMode = (idSp) => {
    spPreviewEditOpen = !spPreviewEditOpen;
    if (!spPreviewDraftCfg || spPreviewDraftSpId !== idSp) {
      const sp = (S().AppState.suratPesanan || []).find((x) => x.id_sp === idSp);
      spPreviewDraftSpId = idSp;
      spPreviewDraftCfg = resolveEffectiveSpPreviewConfig(sp);
    }
    global.openSpA4PreviewModal(idSp);
  };

  global.onSpPaperInlineEdit = (field, el) => {
    if (!el || !spPreviewDraftSpId) return;
    if (!spPreviewDraftCfg) spPreviewDraftCfg = getCurrentSpPreviewCfg(spPreviewDraftSpId);
    const val = String(el.innerText || '').replace(/\r/g, '').trim();
    const origRendered = typeof el.getAttribute === 'function' ? el.getAttribute('data-sp-orig-rendered') : null;
    if (origRendered !== null && val === String(origRendered).replace(/\r/g, '').trim()) return;
    const rawTmpl = typeof el.getAttribute === 'function' ? el.getAttribute('data-sp-raw-template') : '';
    if (rawTmpl && !_spInlineTokenWarned.has(spPreviewDraftSpId + ':' + field)) {
      _spInlineTokenWarned.add(spPreviewDraftSpId + ':' + field);
      if (typeof global.toast === 'function') {
        global.toast('Perhatian: edit langsung mengganti token dinamis ({{...}}) dengan teks statis. Gunakan panel editor di kiri untuk menjaga token.', 'info');
      }
    }
    spPreviewDraftCfg[field] = val;
    spPreviewDirty = true;
    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      document.querySelectorAll(`[data-sp-edit-field="${field}"]`).forEach((peer) => {
        if (peer !== el && peer.innerText !== val) peer.innerText = val;
      });
    }
    const panelInp = document.getElementById('spPrevInp_' + field);
    if (panelInp && panelInp.value !== val) panelInp.value = val;
    const dirtyBanner = document.getElementById('spPreviewDirtyIndicator');
    if (dirtyBanner) dirtyBanner.classList.remove('hidden');
  };

  global.updateSpPreviewDraftField = (idSp, field, val, source) => {
    const sp = (S().AppState.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return;
    if (!spPreviewDraftCfg || spPreviewDraftSpId !== idSp) {
      spPreviewDraftSpId = idSp;
      spPreviewDraftCfg = resolveEffectiveSpPreviewConfig(sp);
    }
    if (['show_price', 'hide_kop', 'show_zat_aktif', 'show_qr'].includes(field)) {
      spPreviewDraftCfg[field] = Boolean(val);
    } else if (field === 'rangkap') {
      spPreviewDraftCfg[field] = Math.max(0, Math.min(4, Number(val || 0)));
    } else {
      spPreviewDraftCfg[field] = String(val === undefined || val === null ? '' : val);
    }
    spPreviewShowPrice = Boolean(spPreviewDraftCfg.show_price);
    spPreviewHideKop = Boolean(spPreviewDraftCfg.hide_kop);
    spPaperSize = spPreviewDraftCfg.paper_size || 'A4';
    spPreviewRangkap = Number(spPreviewDraftCfg.rangkap || 0);
    spPreviewDirty = true;
    if (source === 'panel' || ['show_price', 'hide_kop', 'show_zat_aktif', 'show_qr', 'paper_size', 'font_scale', 'accent_color', 'rangkap'].includes(field)) {
      refreshSpPreviewDomLive(idSp);
    }
    if (['paper_size', 'accent_color'].includes(field)) {
      global.openSpA4PreviewModal(idSp);
    }
  };

  global.saveSpPreviewAsGlobalLatest = Object.assign((idSp) => withProLock('spPreviewConfig', async () => {
    if (_isPreviewReadOnlySp()) return false;
    try {
      const sp = (S().AppState.suratPesanan || []).find((x) => x.id_sp === idSp);
      if (!sp) return global.toast('Surat Pesanan tidak ditemukan.', 'warn');
      const curCfg = getCurrentSpPreviewCfg(idSp);
      const prevGlobal = getSavedSpGlobalPreviewConfig();
      const nextVersion = Math.max(Number((prevGlobal && prevGlobal.saved_version) || 0), Number(curCfg.saved_version || 0)) + 1;
      const nowIso = new Date().toISOString();
      const userObj = S().AppState.user || {};
      const finalCfg = sanitizeSpPreviewDraftObj(Object.assign({}, curCfg, {
        updated_at: nowIso,
        updated_by: userObj.nama || userObj.username || 'APJ/Pemilik',
        saved_version: nextVersion
      }));
      finalCfg.is_reset = false;

      const hasSession = API() && typeof API().getSession === 'function' && API().getSession() && API().getSession().token;
      const needsSpClear = Boolean(parseSpPreviewOverride(sp) && hasSession && API() && typeof API().callApi === 'function');
      let supPinClear = '';
      if (needsSpClear) {
        supPinClear = await _promptSupervisorPinForSpPro(sp, 'Memperbarui preview');
        if (supPinClear === null) return;
      }

      // Persist immediately locally + AppState + Cloud SHARED_APP_KV (preserve saved named presets)
      const preservedPresets = getSavedSpPresets();
      await persistSpPreviewGlobalAndPresets(finalCfg, preservedPresets);
      spPreviewShowPrice = finalCfg.show_price;
      spPreviewHideKop = finalCfg.hide_kop;
      spPaperSize = finalCfg.paper_size;
      spPreviewRangkap = finalCfg.rangkap;

      // If current SP previously had a custom per-SP override, sync it to match the newly promoted latest global preview
      if (needsSpClear) {
        const clrPayload = { id_sp: idSp, preview_override_json: '' };
        if (supPinClear) clrPayload.supervisor_pin = supPinClear;
        await API().callApi('sp.save', clrPayload, { isWrite: true });
        sp.preview_override_json = '';
      }

      spPreviewDraftSpId = idSp;
      spPreviewDraftCfg = finalCfg;
      spPreviewDirty = false;
      spPreviewEditOpen = false;
      global.toast(`Preview Surat Pesanan v${nextVersion} disimpan sebagai Preview Terbaru (berlaku untuk semua cetak/preview berikutnya)!`, 'ok');
      global.openSpA4PreviewModal(idSp);
    } catch (e) {
      global.toast('Gagal menyimpan preview terbaru: ' + e.message, 'err');
    }
  }), { __onsProLocked: true });

  global.saveSpPreviewForThisSp = Object.assign((idSp) => withProLock('saveSpPreviewForThisSp:' + (idSp || ''), async () => {
    if (_isPreviewReadOnlySp()) return false;
    try {
      const sp = (S().AppState.suratPesanan || []).find((x) => x.id_sp === idSp);
      if (!sp) return global.toast('Surat Pesanan tidak ditemukan.', 'warn');
      const curCfg = getCurrentSpPreviewCfg(idSp);
      const nowIso = new Date().toISOString();
      const userObj = S().AppState.user || {};
      const perSpCfg = sanitizeSpPreviewDraftObj(Object.assign({}, curCfg, {
        updated_at: nowIso,
        updated_by: userObj.nama || userObj.username || 'APJ/Pemilik',
        saved_version: Math.max(1, Number(curCfg.saved_version || 0) + 1)
      }));
      const supPinPrev = await _promptSupervisorPinForSpPro(sp, 'Menyimpan preview khusus');
      if (supPinPrev === null) return;
      const savePrevPayload = {
        id_sp: idSp,
        preview_override_json: JSON.stringify(perSpCfg)
      };
      if (supPinPrev) savePrevPayload.supervisor_pin = supPinPrev;
      const res = await API().callApi('sp.save', savePrevPayload, { isWrite: true });
      if (res && res.item) {
        sp.preview_override_json = res.item.preview_override_json || JSON.stringify(perSpCfg);
      } else {
        sp.preview_override_json = JSON.stringify(perSpCfg);
      }
      spPreviewDraftSpId = idSp;
      spPreviewDraftCfg = perSpCfg;
      spPreviewDirty = false;
      spPreviewEditOpen = false;
      global.toast('Preview khusus untuk SP ' + (sp.no_sp || idSp) + ' berhasil disimpan!', 'ok');
      await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
      global.openSpA4PreviewModal(idSp);
    } catch (e) {
      global.toast('Gagal menyimpan preview khusus SP: ' + e.message, 'err');
    }
  }), { __onsProLocked: true });

  global.resetSpPreviewConfig = Object.assign((idSp) => withProLock('spPreviewConfig', async () => {
    if (_isPreviewReadOnlySp()) return false;
    const sp = (S().AppState.suratPesanan || []).find((x) => x.id_sp === idSp);
    const hasSpOverride = Boolean(sp && parseSpPreviewOverride(sp));
    const ok = typeof window.onsConfirmDialog === 'function'
      ? await window.onsConfirmDialog({
          tone: 'danger',
          title: 'Kembalikan Preview ke Bawaan Aplikasi?',
          message: hasSpOverride
            ? 'Preview khusus SP ini dan/atau template Preview Terbaru akan dikembalikan ke format bawaan awal aplikasi.'
            : 'Template Preview Terbaru akan dikembalikan ke format bawaan awal aplikasi.',
          confirmText: 'Ya, Reset Bawaan',
          cancelText: 'Batal'
        })
      : true;
    if (!ok) return;
    try {
      const hasSession = API() && typeof API().getSession === 'function' && API().getSession() && API().getSession().token;
      const needsSpClear = Boolean(hasSession && API() && typeof API().callApi === 'function' && hasSpOverride);
      let supPinReset = '';
      if (needsSpClear) {
        supPinReset = await _promptSupervisorPinForSpPro(sp, 'Mereset preview');
        if (supPinReset === null) return;
      }
      const resetMarker = { is_reset: true, updated_at: new Date().toISOString() };
      const preservedPresets = getSavedSpPresets();
      await persistSpPreviewGlobalAndPresets(resetMarker, preservedPresets);
      if (needsSpClear) {
        const rstPayload = { id_sp: idSp, preview_override_json: '' };
        if (supPinReset) rstPayload.supervisor_pin = supPinReset;
        await API().callApi('sp.save', rstPayload, { isWrite: true });
        sp.preview_override_json = '';
      }
      const def = getSpPreviewDefaultConfig();
      spPreviewShowPrice = def.show_price;
      spPreviewHideKop = def.hide_kop;
      spPaperSize = def.paper_size;
      spPreviewRangkap = def.rangkap;
      spPreviewDraftSpId = idSp;
      spPreviewDraftCfg = def;
      spPreviewDirty = false;
      spPreviewEditOpen = false;
      spSelectedPresetId = '';
      global.toast('Preview dikembalikan ke format bawaan aplikasi.', 'info');
      global.openSpA4PreviewModal(idSp);
    } catch (e) {
      global.toast('Gagal reset preview: ' + e.message, 'err');
    }
  }), { __onsProLocked: true });

  global.saveSpPreviewAsNamedPreset = Object.assign((idSp, explicitName) => withProLock('spPreviewConfig', async () => {
    if (_isPreviewReadOnlySp()) return false;
    try {
      const sp = (S().AppState.suratPesanan || []).find((x) => x.id_sp === idSp);
      if (!sp) return global.toast('Surat Pesanan tidak ditemukan.', 'warn');
      const curCfg = sanitizeSpPreviewDraftObj(getCurrentSpPreviewCfg(idSp));
      let rawName = explicitName !== undefined ? String(explicitName || '').trim() : '';
      if (!rawName) {
        const suggested = curCfg.doc_title || (`Template ${curCfg.paper_size}${curCfg.hide_kop ? ' Pre-Printed' : ''}`);
        const ans = typeof window.onsPromptDialog === 'function'
          ? await window.onsPromptDialog({
              title: 'Simpan Template Preview Surat Pesanan',
              message: 'Beri nama template ini agar bisa langsung dipilih & dipakai ulang kapan saja saat mencetak SP.',
              defaultValue: suggested.slice(0, 60),
              placeholder: 'Misal: Format BPOM Tanpa Harga',
              confirmText: 'Simpan Template',
              cancelText: 'Batal'
            })
          : (global.toast('Dialog simpan template belum siap.', 'warn'), '');
        rawName = String(ans || '').trim();
      }
      if (!rawName) return;
      const cleanName = rawName.slice(0, 80);
      const nowIso = new Date().toISOString();
      const userObj = S().AppState.user || {};
      const existing = getSavedSpPresets();
      const match = existing.find((p) => p.name.toLowerCase() === cleanName.toLowerCase());
      const entry = {
        id_preset: match ? match.id_preset : ('SPP-' + Date.now().toString(36)),
        name: cleanName,
        created_at: match ? match.created_at : nowIso,
        updated_at: nowIso,
        updated_by: userObj.nama || userObj.username || 'APJ/Pemilik',
        config: curCfg
      };
      const nextList = [entry].concat(existing.filter((p) => p.id_preset !== entry.id_preset)).slice(0, 15);
      const currentGlobal = _getCurrentGlobalBaseForPresetWrite(nowIso);
      await persistSpPreviewGlobalAndPresets(currentGlobal, nextList);
      spSelectedPresetId = entry.id_preset;
      global.toast(`Template "${cleanName}" berhasil disimpan & siap dipakai ulang kapan saja!`, 'ok');
      global.openSpA4PreviewModal(idSp);
    } catch (e) {
      global.toast('Gagal menyimpan template preview: ' + e.message, 'err');
    }
  }), { __onsProLocked: true });

  global.applySpPreviewPreset = (idSp, presetId) => {
    const pid = String(presetId || spSelectedPresetId || '').trim();
    if (!pid) {
      spSelectedPresetId = '';
      return;
    }
    const preset = getSavedSpPresets().find((p) => p.id_preset === pid);
    if (!preset) return global.toast('Template tersimpan tidak ditemukan.', 'warn');
    const cleanCfg = sanitizeSpPreviewDraftObj(preset.config);
    spPreviewDraftSpId = idSp;
    spPreviewDraftCfg = Object.assign({}, cleanCfg);
    spPreviewShowPrice = Boolean(cleanCfg.show_price);
    spPreviewHideKop = Boolean(cleanCfg.hide_kop);
    spPaperSize = cleanCfg.paper_size || 'A4';
    spPreviewRangkap = Number(cleanCfg.rangkap || 0);
    spSelectedPresetId = preset.id_preset;
    spPreviewDirty = true;
    global.toast(`Template "${preset.name}" diterapkan! Klik Jadikan Preview Terbaru atau Cetak.`, 'ok');
    global.openSpA4PreviewModal(idSp);
  };

  global.deleteSpPreviewPreset = Object.assign((idSp, presetId) => withProLock('spPreviewConfig', async () => {
    if (_isPreviewReadOnlySp()) return false;
    const pid = String(presetId || spSelectedPresetId || '').trim();
    if (!pid) return;
    const presets = getSavedSpPresets();
    const target = presets.find((p) => p.id_preset === pid);
    if (!target) return;
    const ok = typeof window.onsConfirmDialog === 'function'
      ? await window.onsConfirmDialog({
          tone: 'danger',
          title: 'Hapus Template Tersimpan?',
          message: `Template preview "${S().esc(target.name)}" akan dihapus dari daftar preset tersimpan.`,
          confirmText: 'Ya, Hapus Template',
          cancelText: 'Batal'
        })
      : true;
    if (!ok) return;
    try {
      const nextList = presets.filter((p) => p.id_preset !== pid);
      const currentGlobal = _getCurrentGlobalBaseForPresetWrite(new Date().toISOString());
      await persistSpPreviewGlobalAndPresets(currentGlobal, nextList);
      if (spSelectedPresetId === pid) spSelectedPresetId = '';
      global.toast(`Template "${target.name}" dihapus.`, 'info');
      global.openSpA4PreviewModal(idSp);
    } catch (e) {
      global.toast('Gagal menghapus template: ' + e.message, 'err');
    }
  }), { __onsProLocked: true });

  global.markSpClosed = Object.assign((idSp) => withProLock('markSpClosed:' + (idSp || ''), async () => {
    if (_isPreviewReadOnlySp()) return false;
    const st = S().AppState;
    const sp = (st.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return global.toast('Surat Pesanan tidak ditemukan.', 'warn');
    const sttUp = String(sp.status_sp || '').toUpperCase();
    const isPartial = sttUp === 'DITERIMA_SEBAGIAN';
    if (sttUp === 'DIBATALKAN' || sttUp === 'BATAL' || sttUp === 'SELESAI_DITERIMA') {
      const lockMsg = (sttUp === 'DIBATALKAN' || sttUp === 'BATAL')
        ? 'Surat Pesanan yang sudah dibatalkan tidak dapat ditandai selesai.'
        : 'Surat Pesanan ini sudah berstatus selesai diterima.';
      return global.toast(lockMsg, 'warn');
    }
    const okClose = await window.onsConfirmDialog({
      tone: 'primary',
      title: isPartial ? 'Tutup Sisa Surat Pesanan (Close Short)?' : 'Tandai Surat Pesanan Selesai',
      message: isPartial
        ? `Surat Pesanan <b>${S().esc(sp.no_sp || idSp)}</b> berstatus <b>DITERIMA SEBAGIAN</b>. Tutup sisa pesanan (backorder tidak menyusul) dan tandai <b>SELESAI DITERIMA</b>?`
        : `Tandai Surat Pesanan <b>${S().esc(sp.no_sp || idSp)}</b> sebagai <b>SELESAI (CLOSED)</b>?`,
      subtext: isPartial
        ? 'Sisa item yang belum dikirim tidak akan ditunggu lagi; riwayat faktur yang sudah diterima tetap tersimpan.'
        : 'Status SP akan ditutup manual dan tidak lagi muncul sebagai pesanan terbuka.',
      confirmText: isPartial ? 'Ya, Tutup Sisa & Selesai' : 'Ya, Tandai Selesai',
      cancelText: 'Batal'
    });
    if (!okClose) return;
    const supPinClose = await _promptSupervisorPinForSpPro(sp, isPartial ? 'Menutup sisa' : 'Menandai selesai');
    if (supPinClose === null) return;
    const closeReason = 'Sisa pesanan ditutup selesai manual (close-short)';
    const closeNote = (sp.catatan ? sp.catatan + ' | ' : '') + 'Ditutup selesai manual';
    try {
      const spPayload = isPartial
        ? { id_sp: sp.id_sp || idSp, status_sp: 'SELESAI_DITERIMA', sp_close_reason: closeReason }
        : { id_sp: sp.id_sp || idSp, status_sp: 'SELESAI_DITERIMA', catatan: closeNote };
      if (supPinClose) spPayload.supervisor_pin = supPinClose;
      const res = await API().callApi('sp.save', spPayload, { isWrite: true });
      sp.status_sp = (res && res.item && res.item.status_sp) ? res.item.status_sp : 'SELESAI_DITERIMA';
      if (isPartial) {
        const appliedReason = String((res && (res.sp_close_reason || (res.item && res.item.sp_close_reason))) || closeReason).trim();
        if (appliedReason) sp.sp_close_reason = appliedReason;
        if (res && res.item && res.item.catatan !== undefined) {
          sp.catatan = res.item.catatan;
        } else if (appliedReason) {
          const prevCat = String(sp.catatan || '').trim();
          const closeTag = '[Tutup Sisa SP: ' + appliedReason + ']';
          if (prevCat.indexOf(closeTag) === -1) {
            sp.catatan = prevCat ? (prevCat + ' | ' + closeTag) : closeTag;
          }
        }
      } else {
        sp.catatan = (res && res.item && res.item.catatan !== undefined) ? res.item.catatan : closeNote;
      }
      global.toast('Surat Pesanan ' + (sp.no_sp || idSp) + (isPartial ? ' ditutup selesai (sisa backorder dihentikan).' : ' ditandai selesai (CLOSED).'), 'ok');
      await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
      if (typeof global.setFakturTab === 'function') global.setFakturTab('sp');
      else global.renderActiveView();
    } catch (e) {
      global.toast('Gagal menandai selesai: ' + e.message, 'err');
    }
  }), { __onsProLocked: true });

  global.openSpDetailModal = (idSp) => {
    const st = S().AppState;
    const sp = (st.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return global.toast('Surat Pesanan tidak ditemukan.', 'warn');
    const sttUp = String(sp.status_sp || '').toUpperCase();
    const isDeleteLocked = sttUp === 'SELESAI_DITERIMA' || sttUp === 'DITERIMA_SEBAGIAN';
    const isEditLocked = _isSpEditLocked(sp);
    const seeCostDet = _canSeeCostPro();
    const items = parseSpItems(sp);
    const pbf = (st.supplierPbf || []).find((p) => p.id_pbf === sp.id_pbf || p.nama_pbf === sp.nama_pbf) || {};
    const pbfMetaDet = _resolveSpPbfExtra(pbf, sp);

    const html = `<div class="ons-ws-modal" data-ws-custom="1">
      <div class="ons-ws-header">
        <div>
          <h2 class="text-base sm:text-lg font-extrabold tracking-tight">Detail Surat Pesanan: ${S().esc(sp.no_sp)}</h2>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="window.openSpA4PreviewModal('${S().escJs(idSp)}')" class="ons-btn ons-btn-primary text-xs font-bold">Cetak / Preview A4</button>
          ${!isEditLocked ? `<button type="button" onclick="window.openEditSpModal('${S().escJs(idSp)}')" class="ons-btn ons-btn-amber text-xs">Edit SP</button>` : ''}
          <button type="button" onclick="window.duplicateSp('${S().escJs(idSp)}')" class="ons-btn ons-btn-ghost text-xs">Duplikat</button>
          ${!isDeleteLocked ? `<button type="button" onclick="window.deleteSp('${S().escJs(idSp)}')" aria-label="Hapus Surat Pesanan" class="ons-btn text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 font-bold border border-rose-300 dark:border-rose-800" title="Hapus SP">Hapus SP</button>` : ''}
          <button type="button" onclick="window.ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs ons-modal-close">Tutup</button>
        </div>
      </div>
      <div class="ons-ws-body space-y-4">
        <div class="ons-card p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div><span class="text-slate-500 block text-[10.5px]">No. Surat Pesanan</span><b class="font-mono-num text-sm text-blue-600">${S().esc(sp.no_sp)}</b></div>
          <div><span class="text-slate-500 block text-[10.5px]">Supplier PBF</span><b>${S().esc(sp.nama_pbf || pbf.nama_pbf || '-')}</b></div>
          <div><span class="text-slate-500 block text-[10.5px]">Tanggal SP</span><b class="font-mono-num">${S().formatTgl(sp.tanggal || sp.tgl_sp || '')}</b></div>
          <div><span class="text-slate-500 block text-[10.5px]">Jenis SP BPOM</span>${spGolBadge(sp.golongan_sp)}</div>
          <div><span class="text-slate-500 block text-[10.5px]">Metode Bayar</span><b>${S().esc(sp.metode_pembayaran || 'KREDIT')}</b></div>
          <div><span class="text-slate-500 block text-[10.5px]">Jatuh Tempo</span><b class="font-mono-num">${S().esc(sp.tgl_jatuh_tempo || '-')}</b></div>
          <div><span class="text-slate-500 block text-[10.5px]">Status Dokumen</span>${spStatusBadge(sp.status_sp)}${parseSpPreviewOverride(sp) ? ' <span class="badge-bpom bpom-terbatas">Preview Kustom</span>' : ''}</div>
          <div><span class="text-slate-500 block text-[10.5px]">Total Estimasi Nilai</span><b class="font-mono-num text-sm text-emerald-600">${seeCostDet ? S().rp(sp.estimasi_total || 0) : '*** Terbatas'}</b></div>
          <div><span class="text-slate-500 block text-[10.5px]">No. Faktur / Tgl Terima</span><b class="font-mono-num">${S().esc(sp.no_faktur_pbf || '-')}</b>${sp.tgl_diterima ? ` <span class="text-slate-400">(${S().formatTgl(sp.tgl_diterima)})</span>` : ''}</div>
          <div><span class="text-slate-500 block text-[10.5px]">Dibuat / Pemesan</span><b>${S().esc(sp.dibuat_oleh || '-')}</b></div>
          <div class="col-span-2"><span class="text-slate-500 block text-[10.5px]">Catatan Arsip SP</span><span>${S().esc(sp.catatan || '-')}</span></div>
          <div class="col-span-2"><span class="text-slate-500 block text-[10.5px]">Alamat PBF</span><span>${S().esc(pbfMetaDet.alamat || '-')}</span></div>
          <div class="col-span-2"><span class="text-slate-500 block text-[10.5px]">Meta PBF (CDOB / WA / NPWP)</span><span class="font-mono-num">CDOB: <b>${S().esc(pbfMetaDet.cdob || '-')}</b> &bull; WA: <b>${S().esc(pbfMetaDet.wa || '-')}</b> &bull; NPWP: <b>${S().esc(pbfMetaDet.npwp || '-')}</b></span></div>
          ${sp.sp_close_reason ? `<div class="col-span-2 sm:col-span-4 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"><span class="text-blue-700 dark:text-blue-300 font-bold">Alasan Tutup Sisa SP:</span> <span>${S().esc(sp.sp_close_reason)}</span></div>` : ''}
        </div>

        <div class="ons-card p-4 space-y-2">
          <div class="text-xs font-extrabold text-slate-700 dark:text-slate-200 uppercase tracking-wide">Daftar Item Obat Terlampir (${items.length} Produk)</div>
          <div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
            <table class="ons-table ons-table-sticky-col">
              <thead><tr><th>No.</th><th>Produk Obat</th><th>Zat Aktif &amp; Golongan</th><th class="text-right">Qty Pesan</th><th>Satuan</th><th class="text-right">Est. HPP Unit</th><th class="text-right">Est. Subtotal</th><th>Catatan</th></tr></thead>
              <tbody>
                ${items.map((it, idx) => {
                  const qty = Number(it.qty || it.qty_pesan || 0);
                  const hpp = Number(it.hpp_terakhir !== undefined ? it.hpp_terakhir : (it.hpp_unit || 0));
                  const satDisp = it.satuan_pesan || it.satuan_dasar || it.satuan || 'Unit';
                  const f = _resolveSpItemFaktor(it);
                  const bSat = it.satuan_dasar_obat || '';
                  return `<tr>
                    <td class="font-mono-num text-xs">${idx + 1}.</td>
                    <td class="font-bold text-xs">${S().esc(it.nama_dagang || it.id_obat)}</td>
                    <td class="text-xs text-slate-500">${S().esc(it.zat_aktif || '-')}</td>
                    <td class="font-mono-num text-xs font-bold text-right"><div>${qty}</div>${f > 1 && bSat ? `<div class="text-[10px] font-normal text-slate-400">= ${qty * f} ${S().esc(bSat)}</div>` : ''}</td>
                    <td class="text-xs"><div>${S().esc(satDisp)}</div>${f > 1 && bSat ? `<div class="text-[10px] text-slate-400">Isi ${f} ${S().esc(bSat)}</div>` : ''}</td>
                    <td class="font-mono-num text-xs text-right">${seeCostDet ? S().rp(hpp) : '*** Terbatas'}</td>
                    <td class="font-mono-num text-xs font-bold text-right">${seeCostDet ? S().rp(qty * hpp) : '*** Terbatas'}</td>
                    <td class="text-xs text-slate-500">${S().esc(it.keterangan || '-')}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>`;
    S().openModal(html, 'full');
  };

  function buildSpPreviewEditorPanelHtml(idSp, cfg, hasSpOverride, globalCfg) {
    const safeIdJs = S().escJs(idSp);
    const inpCls = 'ons-input text-xs py-1.5 px-2.5 w-full rounded-lg';
    const presets = getSavedSpPresets();
    const activePresetExists = presets.some((p) => p.id_preset === spSelectedPresetId);
    return `<div id="spPreviewEditorPanel" class="ons-card p-3.5 sm:p-4 space-y-3 h-fit border-2 border-blue-500/30 shadow-lg">
      <div class="flex items-start justify-between gap-2 border-b pb-2.5" style="border-color:var(--ons-border)">
        <div>
          <div class="text-xs font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
            <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            <span>Editor Preview Surat Pesanan</span>
          </div>
        </div>
        <button type="button" onclick="window.toggleSpPreviewEditMode('${safeIdJs}')" class="ons-btn ons-btn-ghost text-[11px] py-1 px-2" title="Tutup panel editor">&times;</button>
      </div>

      <!-- STATUS TEMPLATE AKTIF -->
      <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px] space-y-1">
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold text-slate-700 dark:text-slate-200">Status Preview:</span>
          ${hasSpOverride
            ? '<span class="px-2 py-0.5 rounded-full bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/35 font-bold text-[10px]">Khusus SP Ini</span>'
            : (globalCfg
              ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">Preview Terbaru v${globalCfg.saved_version || 1}</span>`
              : '<span class="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-[10px]">Bawaan Aplikasi</span>')}
        </div>
        ${cfg.updated_at ? `<div class="text-[10px] text-slate-400">Terakhir disimpan: ${S().formatTgl(cfg.updated_at, true)}${cfg.updated_by ? ' oleh ' + S().esc(cfg.updated_by) : ''}</div>` : ''}
      </div>

      <!-- TEMPLATE TERSIMPAN SAYA -->
      <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px] space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold text-slate-700 dark:text-slate-200">Template Tersimpan Saya</span>
          <span class="text-[10px] text-slate-400">${presets.length} tersimpan</span>
        </div>
        <div class="flex items-center gap-1.5">
          <select id="spPrevPresetSelect" class="ons-select text-xs flex-1 py-1.5" onchange="window.applySpPreviewPreset('${safeIdJs}', this.value)">
            <option value="">${presets.length ? '-- Pilih template tersimpan... --' : '-- Belum ada template tersimpan --'}</option>
            ${presets.map((p) => `<option value="${S().esc(p.id_preset)}" ${p.id_preset === spSelectedPresetId ? 'selected' : ''}>${S().esc(p.name)}</option>`).join('')}
          </select>
          ${activePresetExists ? `<button type="button" onclick="window.deleteSpPreviewPreset('${safeIdJs}','${S().escJs(spSelectedPresetId)}')" class="ons-btn ons-btn-ghost text-[11px] text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 py-1.5 px-2" title="Hapus template terpilih">Hapus</button>` : ''}
        </div>
      </div>

      <!-- 1. TATA LETAK & TAMPILAN -->
      <div class="space-y-2 pt-1">
        <div class="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">1. Tata Letak &amp; Elemen Kertas</div>
        <div class="grid grid-cols-2 gap-1.5 text-xs">
          <label class="flex items-center gap-1.5 p-1.5 rounded-lg border cursor-pointer" style="border-color:var(--ons-border)">
            <input type="checkbox" ${cfg.show_price ? 'checked' : ''} onchange="window.updateSpPreviewDraftField('${safeIdJs}','show_price',this.checked,'panel')"/>
            <span>Kolom Harga</span>
          </label>
          <label class="flex items-center gap-1.5 p-1.5 rounded-lg border cursor-pointer" style="border-color:var(--ons-border)">
            <input type="checkbox" ${cfg.hide_kop ? 'checked' : ''} onchange="window.updateSpPreviewDraftField('${safeIdJs}','hide_kop',this.checked,'panel')"/>
            <span>Kop Pre-Printed</span>
          </label>
          <label class="flex items-center gap-1.5 p-1.5 rounded-lg border cursor-pointer" style="border-color:var(--ons-border)">
            <input type="checkbox" ${cfg.show_zat_aktif !== false ? 'checked' : ''} onchange="window.updateSpPreviewDraftField('${safeIdJs}','show_zat_aktif',this.checked,'panel')"/>
            <span>Kolom Zat Aktif</span>
          </label>
          <label class="flex items-center gap-1.5 p-1.5 rounded-lg border cursor-pointer" style="border-color:var(--ons-border)">
            <input type="checkbox" ${cfg.show_qr !== false ? 'checked' : ''} onchange="window.updateSpPreviewDraftField('${safeIdJs}','show_qr',this.checked,'panel')"/>
            <span>QR Verifikasi</span>
          </label>
        </div>

        <div class="grid grid-cols-2 gap-2 text-xs">
          <label class="space-y-1">
            <span class="text-[11px] font-semibold block" style="color:var(--ons-text-soft)">Ukuran Kertas</span>
            <select class="ons-select text-xs w-full py-1.5" onchange="window.updateSpPreviewDraftField('${safeIdJs}','paper_size',this.value,'panel')">
              <option value="A4" ${cfg.paper_size === 'A4' ? 'selected' : ''}>A4 Portrait</option>
              <option value="A5" ${cfg.paper_size === 'A5' ? 'selected' : ''}>A5 Ringkas</option>
            </select>
          </label>
          <label class="space-y-1">
            <span class="text-[11px] font-semibold block" style="color:var(--ons-text-soft)">Ukuran Teks</span>
            <select class="ons-select text-xs w-full py-1.5" onchange="window.updateSpPreviewDraftField('${safeIdJs}','font_scale',this.value,'panel')">
              <option value="compact" ${cfg.font_scale === 'compact' ? 'selected' : ''}>Padat (Compact)</option>
              <option value="normal" ${cfg.font_scale === 'normal' ? 'selected' : ''}>Standar</option>
              <option value="large" ${cfg.font_scale === 'large' ? 'selected' : ''}>Besar (Jelas)</option>
            </select>
          </label>
        </div>

        <div class="flex items-center justify-between gap-2 text-xs pt-0.5">
          <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Warna Aksen Surat:</span>
          <div class="flex items-center gap-1.5">
            ${SP_PREVIEW_ACCENT_PRESETS.map((hex) => `
              <button type="button" onclick="window.updateSpPreviewDraftField('${safeIdJs}','accent_color','${S().escJs(hex)}','panel')" title="Pilih warna ${hex}" class="w-5 h-5 rounded-full border-2 transition" style="background:${hex};${cfg.accent_color === hex ? 'transform:scale(1.15);border-color:#0f172a;box-shadow:0 0 0 2px #fff' : 'border-color:transparent'}"></button>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- 2. KOP, JUDUL & PENANDATANGAN -->
      <div class="space-y-2 pt-2 border-t text-xs" style="border-color:var(--ons-border)">
        <div class="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">2. Kop Surat, Judul &amp; Identitas APJ</div>
        <label class="block space-y-1">
          <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Judul Dokumen (kosong = otomatis golongan; dukung <code>{{GOLONGAN}}</code>)</span>
          <input id="spPrevInp_doc_title" class="${inpCls}" placeholder="Contoh: SURAT PESANAN RESMI {{GOLONGAN}}" value="${S().esc(cfg.doc_title)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','doc_title',this.value,'panel')"/>
        </label>
        <label class="block space-y-1">
          <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Judul Kop Apotek (kosong = ikut Profil Bisnis)</span>
          <input id="spPrevInp_kop_title" class="${inpCls}" placeholder="Otomatis dari Profil Apotek..." value="${S().esc(cfg.kop_title)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','kop_title',this.value,'panel')"/>
        </label>
        <label class="block space-y-1">
          <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Alamat Kop Surat (kosong = ikut Profil Bisnis)</span>
          <input id="spPrevInp_kop_address" class="${inpCls}" placeholder="Otomatis dari Profil Apotek..." value="${S().esc(cfg.kop_address)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','kop_address',this.value,'panel')"/>
        </label>
        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Sub-label Kop</span>
            <input id="spPrevInp_kop_badge_sub" class="${inpCls}" value="${S().esc(cfg.kop_badge_sub)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','kop_badge_sub',this.value,'panel')"/>
          </label>
          <label class="block space-y-1">
            <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Label Lembar</span>
            <input id="spPrevInp_banner_label" class="${inpCls}" placeholder="Auto CDOB..." value="${S().esc(cfg.banner_label)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','banner_label',this.value,'panel')"/>
          </label>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Nama APJ Override</span>
            <input id="spPrevInp_signer_name" class="${inpCls}" placeholder="Ikut Profil..." value="${S().esc(cfg.signer_name)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','signer_name',this.value,'panel')"/>
          </label>
          <label class="block space-y-1">
            <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Kota TTD</span>
            <input id="spPrevInp_signature_city" class="${inpCls}" placeholder="Ikut Profil..." value="${S().esc(cfg.signature_city)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','signature_city',this.value,'panel')"/>
          </label>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">No. SIPA Override</span>
            <input id="spPrevInp_signer_sipa" class="${inpCls}" placeholder="Ikut Profil..." value="${S().esc(cfg.signer_sipa)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','signer_sipa',this.value,'panel')"/>
          </label>
          <label class="block space-y-1">
            <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">No. STRA Override</span>
            <input id="spPrevInp_signer_stra" class="${inpCls}" placeholder="Ikut Profil..." value="${S().esc(cfg.signer_stra)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','signer_stra',this.value,'panel')"/>
          </label>
        </div>
        <label class="block space-y-1">
          <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Jabatan &amp; Heading TTD</span>
          <div class="grid grid-cols-2 gap-2">
            <input id="spPrevInp_signer_role_label" class="${inpCls}" value="${S().esc(cfg.signer_role_label)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','signer_role_label',this.value,'panel')"/>
            <input id="spPrevInp_signature_heading" class="${inpCls}" value="${S().esc(cfg.signature_heading)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','signature_heading',this.value,'panel')"/>
          </div>
        </label>
      </div>

      <!-- 3. REDAKSI SURAT & CATATAN -->
      <div class="space-y-2 pt-2 border-t text-xs" style="border-color:var(--ons-border)">
        <div class="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">3. Redaksi Surat &amp; Syarat Pengiriman</div>
        <div class="grid grid-cols-2 gap-2">
          <label class="block space-y-1">
            <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Pembuka Pemesan</span>
            <input id="spPrevInp_signer_intro" class="${inpCls}" value="${S().esc(cfg.signer_intro)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','signer_intro',this.value,'panel')"/>
          </label>
          <label class="block space-y-1">
            <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Heading Tujuan PBF</span>
            <input id="spPrevInp_recipient_heading" class="${inpCls}" value="${S().esc(cfg.recipient_heading)}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','recipient_heading',this.value,'panel')"/>
          </label>
        </div>
        <label class="block space-y-1">
          <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Kalimat Pengantar Daftar Item</span>
          <textarea id="spPrevInp_body_intro" rows="2" class="${inpCls}" oninput="window.updateSpPreviewDraftField('${safeIdJs}','body_intro',this.value,'panel')">${S().esc(cfg.body_intro)}</textarea>
        </label>
        <label class="block space-y-1">
          <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Syarat Pengiriman Standar (muncul di bawah tabel)</span>
          <textarea id="spPrevInp_footer_note_default" rows="2" class="${inpCls}" placeholder="Misal: Sertakan faktur asli, COA, dan ED minimal 24 bulan..." oninput="window.updateSpPreviewDraftField('${safeIdJs}','footer_note_default',this.value,'panel')">${S().esc(cfg.footer_note_default)}</textarea>
        </label>
        <label class="block space-y-1">
          <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Kalimat Penutup (kosong = default; dukung <code>{{NAMA_APOTEK}}</code>, <code>{{NO_SIA}}</code>)</span>
          <textarea id="spPrevInp_closing_text" rows="2" class="${inpCls}" placeholder="Otomatis penutup standar apotek..." oninput="window.updateSpPreviewDraftField('${safeIdJs}','closing_text',this.value,'panel')">${S().esc(cfg.closing_text)}</textarea>
        </label>
        <label class="block space-y-1">
          <span class="text-[11px] font-semibold" style="color:var(--ons-text-soft)">Informasi Tambahan (opsional)</span>
          <textarea id="spPrevInp_custom_extra_note" rows="2" class="${inpCls}" placeholder="Misal: Jadwal penerimaan barang Senin-Sabtu 08.00-20.00..." oninput="window.updateSpPreviewDraftField('${safeIdJs}','custom_extra_note',this.value,'panel')">${S().esc(cfg.custom_extra_note)}</textarea>
        </label>
      </div>

      <!-- 4. AKSI SIMPAN -->
      <div class="pt-2 border-t space-y-2" style="border-color:var(--ons-border)">
        <button type="button" onclick="window.saveSpPreviewAsGlobalLatest('${safeIdJs}')" class="ons-btn ons-btn-primary w-full text-xs font-extrabold py-2.5 shadow-sm">
          Jadikan Preview Terbaru (Semua SP &amp; Tersimpan Permanen)
        </button>
        <button type="button" onclick="window.saveSpPreviewAsNamedPreset('${safeIdJs}')" class="ons-btn ons-btn-ghost w-full border border-blue-400 dark:border-blue-600 text-blue-700 dark:text-blue-300 text-xs font-bold py-2">
          + Simpan Sebagai Template Baru (Pakai Lagi Nanti)
        </button>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" onclick="window.saveSpPreviewForThisSp('${safeIdJs}')" class="ons-btn ons-btn-emerald text-[11px] font-bold py-2">
            Simpan Khusus SP Ini
          </button>
          <button type="button" onclick="window.resetSpPreviewConfig('${safeIdJs}')" class="ons-btn ons-btn-ghost text-[11px] text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 py-2">
            Reset Bawaan
          </button>
        </div>
      </div>
    </div>`;
  }

  global.setSpPreviewZoom = (idSp, zoomVal) => {
    const z = String(zoomVal || 'FIT').toUpperCase();
    spPreviewZoom = ['FIT', '75', '100', '125'].includes(z) ? z : 'FIT';
    const zoomBox = document.getElementById('spPreviewZoomBox');
    if (zoomBox) {
      const cfg = getCurrentSpPreviewCfg(idSp);
      if (typeof zoomBox.setAttribute === 'function') {
        zoomBox.setAttribute('style', _getSpZoomTransformStyle(cfg.paper_size));
        zoomBox.setAttribute('data-sp-zoom', spPreviewZoom);
      }
      _syncSpZoomSpacer();
      if (typeof document.querySelectorAll === 'function') {
        document.querySelectorAll('.ons-sp-zoom-btn').forEach((btn) => {
          if (btn && btn.classList && typeof btn.getAttribute === 'function') {
            btn.classList.toggle('is-active', btn.getAttribute('data-zoom-val') === spPreviewZoom);
          }
        });
      }
      return;
    }
    global.openSpA4PreviewModal(idSp, { preserveBatch: true });
  };

  global.switchSpPreviewBatchItem = async (targetIdSp) => {
    if (!targetIdSp) return;
    if (spPreviewDirty && spPreviewDraftSpId && spPreviewDraftSpId !== targetIdSp && typeof window.onsConfirmDialog === 'function') {
      const ok = await window.onsConfirmDialog({
        tone: 'warn',
        title: 'Buang Perubahan Preview Belum Disimpan?',
        message: 'Ada perubahan pengaturan/tampilan preview yang belum disimpan pada Surat Pesanan saat ini. Beralih ke SP lain akan membuang perubahan tersebut.',
        confirmText: 'Buang & Beralih',
        cancelText: 'Tetap di Sini'
      });
      if (!ok) return;
    }
    global.openSpA4PreviewModal(targetIdSp, { preserveBatch: true });
  };

  global.printAllSpBatchA4 = () => {
    const st = S().AppState;
    const validBatch = spPreviewBatchIds
      .map((id) => (st.suratPesanan || []).find((x) => x.id_sp === id))
      .filter(Boolean);
    if (!validBatch.length) return global.toast('Tidak ada Surat Pesanan dalam batch ini.', 'warn');
    const bodyHtml = validBatch.map((spItem, idx) => {
      const cfgItem = (spItem.id_sp === spPreviewDraftSpId)
        ? getCurrentSpPreviewCfg(spItem.id_sp)
        : resolveEffectiveSpPreviewConfig(spItem);
      const pageRule = cfgItem.paper_size === 'A5' ? 'page:spA5;' : 'page:spA4;';
      const seq = _buildSpDocSequenceHtml(spItem, cfgItem, { _editMode: false, _forPrint: true });
      return `<div style="${pageRule}${idx < validBatch.length - 1 ? 'page-break-after:always;' : ''}">${seq}</div>`;
    }).join('');
    const html = `<style>@page spA4{size:A4 portrait;margin:10mm;}@page spA5{size:A5 portrait;margin:8mm;}@media print{body{margin:0;background:#fff;}.ons-kop-preprinted{border:none !important;visibility:hidden !important;}}</style>${bodyHtml}`;
    S().printHtmlZone(html);
  };

  global.openSpA4PreviewModal = (idSp, opts) => {
    if (typeof global.closeOnsFloatMenu === 'function') global.closeOnsFloatMenu();
    const st = S().AppState;
    const sp = (st.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return global.toast('Data Surat Pesanan tidak ditemukan.', 'warn');
    const sttUp = String(sp.status_sp || '').toUpperCase();
    const done = sttUp === 'SELESAI_DITERIMA';
    const isDeleteLocked = done || sttUp === 'DITERIMA_SEBAGIAN';
    const isBatal = sttUp === 'DIBATALKAN';
    const isEditLocked = _isSpEditLocked(sp);
    const seeCostPrev = _canSeeCostPro();
    const isNarc = String(sp.golongan_sp || '').toUpperCase() === 'NARKOTIKA';

    const modalWasMissing = !document.getElementById('spPreviewModalRoot');
    if (opts && Array.isArray(opts.batchIds)) {
      const seen = new Set();
      const filtered = opts.batchIds
        .map((id) => String(id || '').trim())
        .filter((id) => {
          if (!id || seen.has(id)) return false;
          if (!(st.suratPesanan || []).some((x) => x.id_sp === id)) return false;
          seen.add(id);
          return true;
        });
      spPreviewBatchIds = filtered.length > 1 ? filtered : [];
    } else if (opts && opts.preserveBatch) {
      if (!spPreviewBatchIds.includes(idSp)) spPreviewBatchIds = [];
    } else if (modalWasMissing || !spPreviewBatchIds.includes(idSp)) {
      spPreviewBatchIds = [];
    }
    if (modalWasMissing) {
      spPreviewEditOpen = false;
      spSelectedPresetId = '';
      _spInlineTokenWarned.clear();
    }
    if (spPreviewDraftSpId !== idSp || !spPreviewDraftCfg || modalWasMissing) {
      _spInlineTokenWarned.clear();
      spPreviewDraftSpId = idSp;
      spPreviewDraftCfg = resolveEffectiveSpPreviewConfig(sp);
      spPreviewDirty = false;
    }
    const cfg = spPreviewDraftCfg;
    spPreviewShowPrice = Boolean(cfg.show_price);
    spPreviewHideKop = Boolean(cfg.hide_kop);
    spPaperSize = cfg.paper_size || 'A4';
    spPreviewRangkap = Number(cfg.rangkap || 0);

    const globalCfg = getSavedSpGlobalPreviewConfig();
    const hasSpOverride = Boolean(parseSpPreviewOverride(sp));
    const safeIdJs = S().escJs(idSp);
    const batchItems = spPreviewBatchIds.length > 1
      ? spPreviewBatchIds.map((bid) => (st.suratPesanan || []).find((x) => x.id_sp === bid)).filter(Boolean)
      : [];
    const curBatchIdx = batchItems.findIndex((x) => x.id_sp === idSp);
    const prevBatchId = curBatchIdx > 0 ? batchItems[curBatchIdx - 1].id_sp : '';
    const nextBatchId = curBatchIdx >= 0 && curBatchIdx < batchItems.length - 1 ? batchItems[curBatchIdx + 1].id_sp : '';
    const zoomStyle = _getSpZoomTransformStyle(cfg.paper_size);
    const renderedPagesHtml = _buildSpDocSequenceHtml(sp, cfg, { _editMode: spPreviewEditOpen, _forPrint: false });

    const modalHtml = `<div id="spPreviewModalRoot" class="ons-ws-modal" data-ws-custom="1">
      <div class="ons-ws-header ons-sp-preview-header">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-base sm:text-lg font-extrabold tracking-tight truncate">Preview ${S().esc(cfg.paper_size)}: ${S().esc(sp.no_sp)}</h2>
            ${hasSpOverride
              ? '<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/35">Preview Kustom SP Ini</span>'
              : (globalCfg
                ? `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">Preview Terbaru v${globalCfg.saved_version || 1}</span>`
                : '<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">Format Bawaan</span>')}
            <span id="spPreviewDirtyIndicator" class="${spPreviewDirty ? '' : 'hidden'} px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">Belum Disimpan</span>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <select aria-label="Ukuran Kertas" class="ons-select text-xs w-24" onchange="window.changeSpPaperSize('${safeIdJs}', this.value)">
            <option value="A4" ${cfg.paper_size === 'A4' ? 'selected' : ''}>A4</option>
            <option value="A5" ${cfg.paper_size === 'A5' ? 'selected' : ''}>A5</option>
          </select>
          ${isNarc ? `
            <select aria-label="Pilih Rangkap Narkotika" class="ons-select text-xs w-40" onchange="window.changeSpRangkap('${safeIdJs}', this.value)">
              <option value="0" ${cfg.rangkap === 0 ? 'selected' : ''}>Semua 4 Rangkap</option>
              <option value="1" ${cfg.rangkap === 1 ? 'selected' : ''}>Rangkap 1 (PBF)</option>
              <option value="2" ${cfg.rangkap === 2 ? 'selected' : ''}>Rangkap 2 (Dinkes)</option>
              <option value="3" ${cfg.rangkap === 3 ? 'selected' : ''}>Rangkap 3 (BBPOM)</option>
              <option value="4" ${cfg.rangkap === 4 ? 'selected' : ''}>Rangkap 4 (Apotek)</option>
            </select>
          ` : ''}
          <button type="button" onclick="window.toggleSpPreviewEditMode('${safeIdJs}')" class="ons-btn ${spPreviewEditOpen ? 'ons-btn-amber' : 'ons-btn-ghost border border-blue-400 dark:border-blue-600 text-blue-700 dark:text-blue-300'} text-xs font-bold">
            ${spPreviewEditOpen ? 'Selesai Edit' : 'Edit Preview'}
          </button>
          ${spPreviewDirty ? `
            <button type="button" onclick="window.saveSpPreviewAsGlobalLatest('${safeIdJs}')" class="ons-btn ons-btn-emerald text-xs font-extrabold shadow-sm">
              Jadikan Preview Terbaru
            </button>
          ` : ''}
          <button type="button" onclick="window.printSuratPesananA4('${safeIdJs}')" class="ons-btn ons-btn-primary text-xs font-bold">Cetak ${S().esc(cfg.paper_size)}</button>
          <div class="ons-dd-wrap">
            <button type="button" class="ons-btn ons-btn-ghost ons-btn-icon rounded-lg border border-slate-300 dark:border-slate-600" aria-label="Menu opsi cetak dan aksi SP" title="Opsi &amp; Aksi Lainnya" onclick="window.toggleOnsDropdown(this, event)">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>
            </button>
            <div class="ons-dd-items hidden" role="menu">
              ${seeCostPrev ? `<label class="ons-float-item flex items-center gap-2 cursor-pointer" onclick="event.stopPropagation()">
                <input type="checkbox" ${cfg.show_price ? 'checked' : ''} onchange="window.toggleSpA4PricePreview('${safeIdJs}', this.checked)"/>
                <span>Tampilkan Estimasi Harga</span>
              </label>` : ''}
              <label class="ons-float-item flex items-center gap-2 cursor-pointer" onclick="event.stopPropagation()">
                <input type="checkbox" ${cfg.hide_kop ? 'checked' : ''} onchange="window.toggleSpHideKopPreview('${safeIdJs}', this.checked)"/>
                <span>Kop Pre-Printed (Sembunyikan Kop)</span>
              </label>
              <div class="ons-float-sep"></div>
              <button type="button" class="ons-float-item" role="menuitem" onclick="window.downloadSpDocument('${safeIdJs}')">Unduh HTML</button>
              ${!isEditLocked ? `<button type="button" class="ons-float-item" role="menuitem" onclick="window.openEditSpModal('${safeIdJs}')">Edit Isi SP</button>` : ''}
              <button type="button" class="ons-float-item" role="menuitem" onclick="window.duplicateSp('${safeIdJs}')">Duplikat SP</button>
              <button type="button" class="ons-float-item" role="menuitem" onclick="window.sendSpViaWa('${safeIdJs}')">Kirim WA PBF</button>
              ${sttUp === 'DITERIMA_SEBAGIAN' ? `<button type="button" class="ons-float-item text-emerald-700 dark:text-emerald-400" role="menuitem" onclick="window.markSpClosed('${safeIdJs}')">Tutup Sisa SP (Selesai)</button>` : ''}
              ${!done && !isBatal ? `<button type="button" class="ons-float-item" role="menuitem" onclick="window.ONSStore.closeModal();window.loadSpIntoGrn('${safeIdJs}')">Barang Tiba &rarr; Terima Faktur</button>` : ''}
              ${!isEditLocked ? `<button type="button" class="ons-float-item is-danger text-amber-600 dark:text-amber-400" role="menuitem" onclick="window.confirmCancelSp('${safeIdJs}')">Batalkan SP</button>` : ''}
              ${!isDeleteLocked ? `<button type="button" class="ons-float-item is-danger text-rose-600 dark:text-rose-400" role="menuitem" onclick="window.deleteSp('${safeIdJs}')">Hapus SP</button>` : ''}
            </div>
          </div>
          <button type="button" onclick="window.ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs ons-modal-close">Tutup</button>
        </div>
      </div>
      ${batchItems.length > 1 ? `
        <div class="ons-sp-batch-bar" role="toolbar" aria-label="Navigasi Multi-SP Batch">
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" ${prevBatchId ? `onclick="window.switchSpPreviewBatchItem('${S().escJs(prevBatchId)}')"` : 'disabled'} class="ons-btn ons-btn-ghost text-xs px-2 py-1" aria-label="SP sebelumnya">&lsaquo;</button>
            <span class="text-xs font-extrabold text-slate-700 dark:text-slate-200 whitespace-nowrap">${curBatchIdx + 1}/${batchItems.length} SP</span>
            <button type="button" ${nextBatchId ? `onclick="window.switchSpPreviewBatchItem('${S().escJs(nextBatchId)}')"` : 'disabled'} class="ons-btn ons-btn-ghost text-xs px-2 py-1" aria-label="SP berikutnya">&rsaquo;</button>
          </div>
          <div class="ons-sp-batch-chips">
            ${batchItems.map((bi, biIdx) => {
              const activeChip = bi.id_sp === idSp;
              return `<button type="button" onclick="window.switchSpPreviewBatchItem('${S().escJs(bi.id_sp)}')" class="ons-sp-batch-chip ${activeChip ? 'is-active' : ''}">
                <span>SP ${biIdx + 1}:</span> <span class="font-mono-num">${S().esc(bi.no_sp || bi.id_sp)}</span> <span class="opacity-75">(${S().esc(bi.golongan_sp || 'REGULER')})</span>
              </button>`;
            }).join('')}
          </div>
          <button type="button" onclick="window.printAllSpBatchA4()" class="ons-btn ons-btn-emerald text-xs font-bold shrink-0">Cetak Semua (${batchItems.length})</button>
        </div>
      ` : ''}
      <div class="ons-sp-zoom-bar">
        <span class="text-xs font-semibold text-slate-600 dark:text-slate-300">Skala Tampilan:</span>
        <div class="inline-flex items-center gap-1">
          ${[['FIT', 'Fit HP'], ['75', '75%'], ['100', '100%'], ['125', '125%']].map(([zv, zlbl]) => `<button type="button" data-zoom-val="${zv}" onclick="window.setSpPreviewZoom('${safeIdJs}','${zv}')" class="ons-sp-zoom-btn ${String(spPreviewZoom || 'FIT').toUpperCase() === zv ? 'is-active' : ''}">${zlbl}</button>`).join('')}
        </div>
      </div>
      <div class="ons-ws-body bg-slate-200 dark:bg-slate-900" style="padding:14px 10px">
        ${spPreviewEditOpen ? `
          <div id="spPreviewStudioGrid" class="ons-sp-preview-grid">
            ${buildSpPreviewEditorPanelHtml(idSp, cfg, hasSpOverride, globalCfg)}
            <div class="ons-sp-paper-stage">
              <div id="spPreviewZoomBox" class="ons-sp-paper-zoom" data-sp-zoom="${S().esc(spPreviewZoom || 'FIT')}" style="${S().esc(zoomStyle)}">
                <div id="spA4PreviewPaperHost" class="ons-sp-preview-paper-wrap">${renderedPagesHtml}</div>
              </div>
            </div>
          </div>
        ` : `
          <div class="ons-sp-paper-stage">
            <div id="spPreviewZoomBox" class="ons-sp-paper-zoom" data-sp-zoom="${S().esc(spPreviewZoom || 'FIT')}" style="${S().esc(zoomStyle)}">
              <div id="spA4PreviewPaperHost" class="ons-sp-preview-paper-wrap">${renderedPagesHtml}</div>
            </div>
          </div>
        `}
      </div>
    </div>`;
    S().openModal(modalHtml, 'full');
    if (typeof setTimeout === 'function') setTimeout(_syncSpZoomSpacer, 0);
  };

  global.deleteSp = (idSp) => withProLock('deleteSp:' + idSp, async () => {
    if (_isPreviewReadOnlySp()) return false;
    const st = S().AppState;
    const sp = (st.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return global.toast('Surat Pesanan tidak ditemukan.', 'warn');
    const sttUp = String(sp.status_sp || '').toUpperCase();
    if (sttUp === 'SELESAI_DITERIMA' || sttUp === 'DITERIMA_SEBAGIAN') {
      return global.toast('Surat Pesanan yang sudah diterima (penuh/sebagian) atau berfaktur tidak dapat dihapus.', 'warn');
    }
    const confirmed = await window.onsConfirmDelete({
      title: 'Konfirmasi Hapus Surat Pesanan',
      itemName: sp.no_sp || idSp,
      message: `Apakah Anda yakin ingin menghapus Surat Pesanan:<br><b class="text-blue-600 font-bold">${S().esc(sp.no_sp || idSp)}</b> &bull; Supplier: <b>${S().esc(sp.nama_pbf || '-')}</b> (${S().esc(sp.golongan_sp || 'REGULER')})?`,
      subtext: 'Data yang dihapus tidak dapat dikembalikan.',
      confirmText: 'Ya, Hapus',
      cancelText: 'Tidak'
    });
    if (!confirmed) return;
    const supPinDel = await _promptSupervisorPinForSpPro(sp, 'Menghapus');
    if (supPinDel === null) return;

    try {
      const delPayload = { id_sp: idSp };
      if (supPinDel) delPayload.supervisor_pin = supPinDel;
      await API().callApi('sp.delete', delPayload, { isWrite: true });
      spSelectedIds.delete(idSp);
      const wasInBatch = spPreviewBatchIds.includes(idSp);
      spPreviewBatchIds = spPreviewBatchIds.filter((bid) => bid !== idSp);
      global.toast(`Surat Pesanan ${sp.no_sp || idSp} berhasil dihapus.`, 'ok');
      await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
      if (typeof global.setFakturTab === 'function') global.setFakturTab('sp');
      else global.renderActiveView();
      const modalStillOpen = typeof document !== 'undefined' && Boolean(document.getElementById('spPreviewModalRoot'));
      if (modalStillOpen && wasInBatch && spPreviewBatchIds.length > 0) {
        const nextId = spPreviewBatchIds.find((bid) => (S().AppState.suratPesanan || []).some((x) => x.id_sp === bid));
        if (nextId) {
          global.openSpA4PreviewModal(nextId, { preserveBatch: true });
          return;
        }
      }
      if (typeof S().closeModal === 'function' && (typeof S().isModalOpen !== 'function' || S().isModalOpen())) S().closeModal();
    } catch (e) {
      global.toast('Gagal menghapus Surat Pesanan: ' + e.message, 'err');
    }
  });

  global.deleteBulkSelectedSp = () => withProLock('deleteBulkSelectedSp', async () => {
    if (_isPreviewReadOnlySp()) return false;
    const baseList = _getFilteredSuratPesanan ? _getFilteredSuratPesanan() : (S().AppState.suratPesanan || []);
    _pruneSpSelectedIds(baseList);
    if (!spSelectedIds.size) return global.toast('Pilih minimal 1 Surat Pesanan untuk dihapus.', 'warn');
    const st = S().AppState;
    const selectedList = Array.from(spSelectedIds).map((id) => baseList.find((x) => x.id_sp === id) || (st.suratPesanan || []).find((x) => x.id_sp === id)).filter(Boolean);
    const nonDeletable = selectedList.filter((x) => {
      const sttUp = String(x.status_sp || '').toUpperCase();
      return sttUp === 'SELESAI_DITERIMA' || sttUp === 'DITERIMA_SEBAGIAN';
    });
    if (nonDeletable.length > 0) {
      return global.toast(`${nonDeletable.length} SP yang sudah diterima (SELESAI/DITERIMA_SEBAGIAN) tidak dapat dihapus. Hapus centang pada SP tersebut.`, 'warn');
    }
    const confirmed = await window.onsConfirmDelete({
      title: 'Konfirmasi Hapus Massal',
      itemName: `${selectedList.length} Surat Pesanan Terpilih`,
      message: `Apakah Anda yakin ingin menghapus <b>${selectedList.length} Surat Pesanan</b> yang dicentang sekaligus?`,
      subtext: 'Seluruh data SP terpilih akan dihapus permanen.',
      confirmText: 'Ya, Hapus Semua',
      cancelText: 'Tidak'
    });
    if (!confirmed) return;
    let supPinBulk = await _promptSupervisorPinForSpPro(selectedList, 'Menghapus massal');
    if (supPinBulk === null) return;

    let successCount = 0;
    let firstErrMsg = '';
    let retriedPin = false;
    for (let idx = 0; idx < selectedList.length; ) {
      const sp = selectedList[idx];
      try {
        const delPayload = { id_sp: sp.id_sp };
        if (supPinBulk) delPayload.supervisor_pin = supPinBulk;
        await API().callApi('sp.delete', delPayload, { isWrite: true });
        spSelectedIds.delete(sp.id_sp);
        spPreviewBatchIds = spPreviewBatchIds.filter((bid) => bid !== sp.id_sp);
        successCount++;
        idx++;
      } catch (err) {
        const errMsg = (err && err.message) ? String(err.message) : String(err || 'Gagal hapus');
        const errStatus = Number((err && (err.status || err.httpStatus)) || 0);
        if (!firstErrMsg) firstErrMsg = errMsg;
        console.error('Failed to delete SP:', sp.id_sp, err);
        const isPinErr = /pin\b/i.test(errMsg) && !/nonaktif|terkunci|blokir/i.test(errMsg);
        const isAuthErr = isPinErr || errStatus === 401 || errStatus === 403 || /akses ditolak|otorisasi|unauthorized|sesi.*habis|token.*tidak valid/i.test(errMsg);
        if (isPinErr && supPinBulk && !retriedPin && typeof window.onsPromptDialog === 'function') {
          retriedPin = true;
          const retryAns = await _promptSupervisorPinForSpPro(selectedList.slice(idx), 'PIN salah — coba ulang hapus massal');
          const cleanRetry = retryAns === null ? '' : String(retryAns).trim();
          if (cleanRetry && cleanRetry !== supPinBulk) {
            supPinBulk = cleanRetry;
            continue;
          }
        }
        if (isAuthErr) break;
        idx++;
      }
    }
    const delTone = successCount === 0 ? 'err' : (successCount < selectedList.length ? 'warn' : 'ok');
    const errSuffix = (successCount < selectedList.length && firstErrMsg) ? ` (${firstErrMsg})` : '';
    global.toast(`${successCount} dari ${selectedList.length} Surat Pesanan berhasil dihapus.${errSuffix}`, delTone);
    await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
    if (typeof global.setFakturTab === 'function') global.setFakturTab('sp');
    else global.renderActiveView();
  });

  global.toggleSpA4PricePreview = (idSp, checked) => {
    const b = Boolean(checked);
    spPreviewShowPrice = b;
    const cfg = getCurrentSpPreviewCfg(idSp);
    spPreviewDraftSpId = idSp;
    spPreviewDraftCfg = Object.assign({}, cfg, { show_price: b });
    spPreviewDirty = true;
    global.openSpA4PreviewModal(idSp);
  };

  global.printSuratPesananA4 = (idSp) => {
    const sp = (S().AppState.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return global.toast('Surat Pesanan tidak ditemukan.', 'warn');
    const cfg = getCurrentSpPreviewCfg(idSp);
    const isA5 = cfg.paper_size === 'A5';
    const printBody = _buildSpDocSequenceHtml(sp, cfg, { _editMode: false, _forPrint: true });
    const pageSizeCss = isA5 ? 'size:A5 portrait;margin:8mm;' : 'size:A4 portrait;margin:10mm;';
    const a4Html = `<style>@page{${pageSizeCss}}@media print{body{margin:0;background:#fff;}.ons-kop-preprinted{border:none !important;visibility:hidden !important;}}</style>${printBody}`;
    S().printHtmlZone(a4Html);
  };

  global.sendSpViaWa = (idSp) => {
    const st = S().AppState;
    const sp = (st.suratPesanan || []).find((x) => x.id_sp === idSp);
    if (!sp) return;
    const pbf = (st.supplierPbf || []).find((p) => p.id_pbf === sp.id_pbf || p.nama_pbf === sp.nama_pbf) || {};
    const phone = pbf.kontak_wa || '';
    if (!phone) return global.toast('Nomor WhatsApp sales PBF belum diisi di Direktori PBF.', 'warn');
    const prof = S().getStoreProfile();
    const items = parseSpItems(sp);
    const lines = items.map((it, i) => {
      const q = Number(it.qty || it.qty_pesan || 0);
      const sLbl = it.satuan_pesan || it.satuan_dasar || it.satuan || 'Unit';
      const f = _resolveSpItemFaktor(it);
      const bSat = it.satuan_dasar_obat || '';
      return `${i + 1}. ${it.nama_dagang || it.id_obat}: ${q} ${sLbl}${f > 1 && bSat ? ` (total ${q * f} ${bSat})` : ''}`;
    }).join('\n');
    const msg = `Halo tim *${sp.nama_pbf}*,\nBerikut pemesanan resmi dari *${prof.nama_usaha || prof.nama_apotek || 'Apotek ONS Farma'}* (SIA: ${prof.no_sia || '-'}):\n\n*No. SP:* ${sp.no_sp} (${sp.golongan_sp || 'REGULER'})\n*Daftar Item:*\n${lines}\n\nMohon konfirmasi ketersediaan & estimasi pengiriman. Terima kasih.\n_${prof.nama_pemilik || prof.nama_apj || 'Apoteker Penanggung Jawab'} (APJ)_`;
    const url = S().buildWaUrl(phone, msg);
    if (url) window.open(url, '_blank', 'noopener');
  };

  function _parseMutasiTsMsPro(raw) {
    if (raw instanceof Date) {
      const t = raw.getTime();
      return Number.isFinite(t) ? t : 0;
    }
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
    const s = String(raw || '').trim();
    if (!s) return 0;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const ms = Date.parse(s + 'T00:00:00+08:00');
      return Number.isFinite(ms) ? ms : 0;
    }
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(s)) {
      const ms = Date.parse(s.replace(' ', 'T') + '+08:00');
      return Number.isFinite(ms) ? ms : 0;
    }
    const ms = Date.parse(s);
    return Number.isFinite(ms) ? ms : 0;
  }

  function _resolveMutasiSisaStokPro(m, emptyVal) {
    if (!m) return emptyVal;
    const cand = m.stok_akhir !== undefined && m.stok_akhir !== null && m.stok_akhir !== ''
      ? m.stok_akhir
      : (m.sisa_stok !== undefined && m.sisa_stok !== null && m.sisa_stok !== ''
        ? m.sisa_stok
        : (m.stok_sisa !== undefined && m.stok_sisa !== null && m.stok_sisa !== '' ? m.stok_sisa : undefined));
    if (cand === undefined) return emptyVal;
    const n = Number(cand);
    return Number.isFinite(n) ? n : String(cand);
  }

  function _inProBranchRec(rec, st) {
    if (!rec || typeof rec !== 'object') return false;
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const curCab = String((st && st.cabangId) || '').trim();
    if (!curCab || curCab.toUpperCase() === 'ALL') return true;
    const recCab = String(rec.cabang_id || defBr).trim() || defBr;
    return recCab === curCab;
  }

  global.printAlurObatA4 = () => {
    const st = S().AppState;
    const prof = S().getStoreProfile();
    const mutasi = (Array.isArray(st && st.mutasiStok) ? st.mutasiStok : [])
      .filter((m) => _inProBranchRec(m, st))
      .slice()
      .sort((a, b) => _parseMutasiTsMsPro(b && b.timestamp) - _parseMutasiTsMsPro(a && a.timestamp));
    const A4_PRINT_LIMIT = 150;
    const shownMutasi = mutasi.slice(0, A4_PRINT_LIMIT);
    const isTruncated = mutasi.length > A4_PRINT_LIMIT;
    const masuk = mutasi.filter((m) => Number(m.qty_ubah || 0) > 0).reduce((s, m) => s + Number(m.qty_ubah || 0), 0);
    const keluar = mutasi.filter((m) => Number(m.qty_ubah || 0) < 0).reduce((s, m) => s + Math.abs(Number(m.qty_ubah || 0)), 0);
    const html = `<style>@page{size:A4 portrait;margin:12mm;}</style>
      <div style="font-family:Arial,sans-serif;color:#0f172a;font-size:11px">
        <div style="border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px">
          <div style="font-size:16px;font-weight:800">${S().esc(prof.nama_usaha || prof.nama_apotek || 'APOTEK ONS FARMA')}</div>
          <div>Laporan Kartu Stok &amp; Alur Obat Masuk / Keluar &bull; Dicetak: ${S().formatTgl(new Date().toISOString(), true)}</div>
        </div>
        <div style="margin-bottom:10px;font-weight:700">Ringkasan Arus: Total Masuk +${masuk} Unit | Total Keluar -${keluar} Unit | Net ${masuk - keluar} Unit | Total ${mutasi.length} log${isTruncated ? ` (Ditampilkan ${shownMutasi.length} terbaru)` : ''}</div>
        ${isTruncated ? `<div style="margin-bottom:8px;padding:6px 8px;background:#fef3c7;border:1px solid #f59e0b;color:#92400e;font-size:10px;font-weight:700;">Catatan: Cetak A4 dibatasi ${A4_PRINT_LIMIT} mutasi terbaru dari total ${mutasi.length} log tercatat. Gunakan Export Excel untuk laporan lengkap.</div>` : ''}
        <table style="width:100%;border-collapse:collapse;font-size:10.5px">
          <thead><tr style="background:#e2e8f0"><th style="border:1px solid #64748b;padding:5px">Waktu</th><th style="border:1px solid #64748b;padding:5px">Produk</th><th style="border:1px solid #64748b;padding:5px">Batch</th><th style="border:1px solid #64748b;padding:5px">Jenis Mutasi</th><th style="border:1px solid #64748b;padding:5px">Masuk / Keluar</th><th style="border:1px solid #64748b;padding:5px">Stok Akhir</th><th style="border:1px solid #64748b;padding:5px">Referensi</th></tr></thead>
          <tbody>
            ${shownMutasi.map((m) => `<tr>
              <td style="border:1px solid #94a3b8;padding:4px">${S().formatTgl(m.timestamp, true)}</td>
              <td style="border:1px solid #94a3b8;padding:4px"><b>${S().esc(m.nama_dagang || m.id_obat)}</b></td>
              <td style="border:1px solid #94a3b8;padding:4px">${S().esc(m.no_batch || m.id_batch || '-')}</td>
              <td style="border:1px solid #94a3b8;padding:4px">${S().esc(m.jenis_mutasi || '-')}</td>
              <td style="border:1px solid #94a3b8;padding:4px;text-align:right;font-weight:700">${Number(m.qty_ubah) > 0 ? '+' : ''}${Number(m.qty_ubah || 0)}</td>
              <td style="border:1px solid #94a3b8;padding:4px;text-align:right">${S().esc(String(_resolveMutasiSisaStokPro(m, '-')))}</td>
              <td style="border:1px solid #94a3b8;padding:4px">${S().esc(m.referensi_id || '-')}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
    S().printHtmlZone(html);
  };

  function _parseValidPricePro(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
    const raw = String(val === undefined || val === null ? '' : val).trim();
    if (!raw) return NaN;
    const stripped = raw.replace(/^rp\.?\s*/i, '').trim().replace(/,-$/, '');
    if (!/^-?\d+(?:[.,]\d+)*$/.test(stripped)) return NaN;
    const n = window.parseNumber ? window.parseNumber(stripped) : Number(stripped);
    return Number.isFinite(n) ? n : NaN;
  }

  // Price Decision Handlers
  global.setPriceTargetMargin = (v) => { priceTargetMargin = Math.min(85, Math.max(1, Number(v || 25))); global.renderActiveView(); };
  global.setPriceHppBasis = (v) => { priceHppBasis = v || 'LAST'; global.renderActiveView(); };
  global.setPriceRoundStep = (v) => { priceRoundStep = Number(v || 0); global.renderActiveView(); };
  global.setPriceFilterStatus = (v) => { priceFilterStatus = v || 'ACTION'; global.renderActiveView(); };
  global.setPriceSearchQ = (v) => { priceSearchQ = v || ''; (global.renderActiveViewDebounced || global.renderActiveView)(90); };

  function _resolveLastValidPricePro(idObat, field) {
    const draft = priceDraftEdits[idObat];
    const aliasMap = {
      harga_jual_1: 'harga_umum',
      harga_umum: 'harga_jual_1',
      harga_jual_2: 'harga_sedang',
      harga_sedang: 'harga_jual_2',
      harga_jual_3: 'harga_besar',
      harga_besar: 'harga_jual_3'
    };
    const altField = aliasMap[field];
    if (draft && typeof draft === 'object') {
      if (draft[field] !== undefined && Number.isFinite(Number(draft[field]))) return Number(draft[field]);
      if (altField && draft[altField] !== undefined && Number.isFinite(Number(draft[altField]))) return Number(draft[altField]);
    }
    const o = (S().AppState.masterObat || []).find((m) => m.id_obat === idObat);
    if (o) {
      const calc = computePriceDecision(o);
      if (field === 'harga_jual_1' || field === 'harga_umum') return Number(calc.hargaJual1 || 0);
      if (field === 'harga_jual_2' || field === 'harga_sedang') return Number(calc.hargaJual2 || 0);
      if (field === 'harga_jual_3' || field === 'harga_besar') return Number(calc.hargaJual3 || 0);
      if (o[field] !== undefined) return Number(o[field] || 0);
    }
    return 0;
  }

  function _restorePriceDraftInputDom(idObat, field, inputEl) {
    if (typeof document === 'undefined' && !inputEl) return;
    let targetEl = (inputEl && typeof inputEl === 'object' && 'value' in inputEl) ? inputEl : null;
    if (!targetEl && typeof document !== 'undefined') {
      if (typeof document.getElementById === 'function') {
        targetEl = document.getElementById('paPriceInp_' + idObat + '_' + field);
        if (!targetEl && field === 'harga_umum') targetEl = document.getElementById('paPriceInp_' + idObat + '_harga_jual_1');
        if (!targetEl && field === 'harga_sedang') targetEl = document.getElementById('paPriceInp_' + idObat + '_harga_jual_2');
        if (!targetEl && field === 'harga_besar') targetEl = document.getElementById('paPriceInp_' + idObat + '_harga_jual_3');
      }
      if (!targetEl && typeof document.querySelector === 'function') {
        const safeOb = String(idObat || '').replace(/"/g, '\\"');
        const safeFld = String(field || '').replace(/"/g, '\\"');
        targetEl = document.querySelector(`[data-pa-obat="${safeOb}"][data-pa-field="${safeFld}"]`);
      }
    }
    if (!targetEl) return;
    const validVal = _resolveLastValidPricePro(idObat, field);
    targetEl.value = (S() && typeof S().formatDots === 'function') ? S().formatDots(validVal) : String(validVal);
  }

  global.setPriceDraftField = (idObat, field, val, inputEl) => {
    if (!_canUpdatePricePro()) {
      _restorePriceDraftInputDom(idObat, field, inputEl);
      if (typeof global.toast === 'function') global.toast('Akses ditolak: Hanya Pemilik atau APJ yang berhak mengubah harga jual.', 'warn');
      return false;
    }
    const parsedPrice = _parseValidPricePro(val);
    const oTier = (S().AppState.masterObat || []).find((m) => m.id_obat === idObat);
    const calcTier = oTier ? computePriceDecision(oTier) : null;
    const isActiveTier2 = Boolean(calcTier && calcTier.valid2 && (field === 'harga_jual_2' || field === 'harga_sedang'));
    const isActiveTier3 = Boolean(calcTier && calcTier.valid3 && (field === 'harga_jual_3' || field === 'harga_besar'));
    const mustBePositive = ['harga_jual_1', 'harga_umum'].includes(field) || isActiveTier2 || isActiveTier3;
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || (mustBePositive && parsedPrice <= 0)) {
      _restorePriceDraftInputDom(idObat, field, inputEl);
      if (typeof global.toast === 'function') global.toast('Nominal harga harus berupa angka valid (> 0 untuk Harga 1 dan satuan bertingkat aktif).', 'err');
      return false;
    }
    if (!priceDraftEdits[idObat]) priceDraftEdits[idObat] = {};
    priceDraftEdits[idObat][field] = parsedPrice;
    const fmtVal = (S() && typeof S().formatDots === 'function') ? S().formatDots(parsedPrice) : String(parsedPrice);
    if (typeof document !== 'undefined' && document.querySelectorAll) {
      document.querySelectorAll(`[data-pa-field="${field}"]`).forEach((el) => {
        if (el !== inputEl && (el.getAttribute('data-pa-obat') === String(idObat) || el.getAttribute('data-price-row') === String(idObat))) {
          el.value = fmtVal;
        }
      });
    }
    const marginCell = document.getElementById('paMarginCell_' + idObat);
    const mobileMarginEls = (typeof document !== 'undefined' && document.querySelectorAll)
      ? Array.from(document.querySelectorAll('[data-price-margin]')).filter((el) => el.getAttribute('data-price-margin') === String(idObat))
      : [];
    if (marginCell || mobileMarginEls.length) {
      let html = '';
      if (!_canSeeCostPro()) {
        html = `<div class="font-bold text-slate-400">*** Terbatas</div><div class="text-xs" style="color:var(--ons-text-soft)">Laba: *** Terbatas</div>`;
      } else {
        const o = (S().AppState.masterObat || []).find((m) => m.id_obat === idObat);
        if (o) {
          const h1 = priceDraftEdits[idObat].harga_jual_1 !== undefined ? Number(priceDraftEdits[idObat].harga_jual_1) : Number(o.harga_jual_1 || o.harga_umum || 0);
          const hppLast = Number(o.hpp_terakhir || 0);
          const hppAvg = Number(o.hpp_avg || 0);
          const hppRef = priceHppBasis === 'AVG' ? (hppAvg || hppLast) : (hppLast || hppAvg);
          const pct = h1 > 0 ? Math.round(((h1 - hppRef) / h1) * 1000) / 10 : 0;
          const cls = pct >= priceTargetMargin ? 'text-emerald-600' : (pct > 0 ? 'text-amber-600' : 'text-red-600');
          html = `<div class="font-extrabold ${cls}">${pct}%</div><div class="text-xs" style="color:var(--ons-text-soft)">Laba: ${S().rp(h1 - hppRef)}</div>`;
        }
      }
      if (html) {
        if (marginCell) marginCell.innerHTML = html;
        mobileMarginEls.forEach((el) => { el.innerHTML = html; });
        return;
      }
    }
    global.renderActiveView();
  };

  global.fillSuggestedPriceRow = (idObat) => {
    if (!_canUpdatePricePro()) {
      if (typeof global.toast === 'function') global.toast('Akses ditolak: Hanya Pemilik atau APJ yang berhak mengubah harga jual.', 'warn');
      return;
    }
    const o = (S().AppState.masterObat || []).find((m) => m.id_obat === idObat);
    if (!o) return;
    const calc = computePriceDecision(o);
    priceDraftEdits[idObat] = {
      harga_jual_1: calc.saranHarga1,
      harga_jual_2: calc.saranHarga2,
      harga_jual_3: calc.saranHarga3,
      harga_umum: calc.saranHarga1,
      harga_sedang: calc.saranHarga2,
      harga_besar: calc.saranHarga3
    };
    global.toast(`Saran Harga 1 (${S().rp(calc.saranHarga1)} / ${calc.sat1}) diisi ke baris ${o.nama_dagang}. Klik Simpan Harga untuk menerapkan.`, 'info');
    global.renderActiveView();
  };

  global.applySinglePriceAnalysis = (idObat) => withProLock('applySinglePriceAnalysis_' + idObat, async () => {
    if (_isPreviewReadOnlySp()) return false;
    if (!_canUpdatePricePro()) {
      if (typeof global.toast === 'function') global.toast('Akses ditolak: Hanya Pemilik atau APJ yang berhak menyimpan perubahan harga jual.', 'warn');
      return;
    }
    const o = (S().AppState.masterObat || []).find((m) => m.id_obat === idObat);
    if (!o) return;
    const calc = computePriceDecision(o);
    const d = priceDraftEdits[idObat] || {};
    const h1 = d.harga_jual_1 !== undefined
      ? Number(d.harga_jual_1)
      : (d.harga_umum !== undefined
        ? Number(d.harga_umum)
        : (calc.needsAction ? calc.saranHarga1 : calc.hargaJual1));
    const h1Rose = h1 > Number(calc.hargaJual1 || 0);
    const hasManualH2 = d.harga_jual_2 !== undefined || d.harga_sedang !== undefined;
    const hasManualH3 = d.harga_jual_3 !== undefined || d.harga_besar !== undefined;
    let h2 = d.harga_jual_2 !== undefined ? Number(d.harga_jual_2) : (d.harga_sedang !== undefined ? Number(d.harga_sedang) : (calc.hargaJual2 || calc.saranHarga2));
    let h3 = d.harga_jual_3 !== undefined ? Number(d.harga_jual_3) : (d.harga_besar !== undefined ? Number(d.harga_besar) : (calc.hargaJual3 || calc.saranHarga3));
    if (h1Rose) {
      if (!hasManualH2 && calc.valid2) {
        const rawScale2 = Number(calc.scaleTier2);
        const effScale2 = (Number.isFinite(rawScale2) && rawScale2 > 0 && rawScale2 < 0.99 && Number(calc.hargaJual2 || 0) >= Number(calc.hargaJual1 || 0))
          ? rawScale2
          : ((Number(calc.hargaJual1 || 0) > 0 && Number(calc.hargaJual2 || 0) >= Number(calc.hargaJual1 || 0))
            ? Math.min(1, Number(calc.hargaJual2) / (Number(calc.hargaJual1) * calc.ras2))
            : 1);
        const scaledH2 = Math.round(h1 * calc.ras2 * effScale2);
        h2 = Math.max(Number(calc.hargaJual2 || 0), Number(calc.saranHarga2 || 0), scaledH2, h1);
      }
      if (!hasManualH3 && calc.valid3) {
        const rawScale3 = Number(calc.scaleTier3);
        const effScale3 = (Number.isFinite(rawScale3) && rawScale3 > 0 && rawScale3 < 0.99 && Number(calc.hargaJual3 || 0) >= Number(calc.hargaJual1 || 0))
          ? rawScale3
          : ((Number(calc.hargaJual1 || 0) > 0 && Number(calc.hargaJual3 || 0) >= Number(calc.hargaJual1 || 0))
            ? Math.min(1, Number(calc.hargaJual3) / (Number(calc.hargaJual1) * calc.ras3))
            : 1);
        const scaledH3 = Math.round(h1 * calc.ras3 * effScale3);
        h3 = Math.max(Number(calc.hargaJual3 || 0), Number(calc.saranHarga3 || 0), scaledH3, h2, h1);
      }
    }
    if (!Number.isFinite(h1) || h1 <= 0 || !Number.isFinite(h2) || h2 < 0 || (calc.valid2 && h2 <= 0) || !Number.isFinite(h3) || h3 < 0 || (calc.valid3 && h3 <= 0)) {
      if (typeof global.toast === 'function') global.toast('Nominal harga jual harus berupa angka valid (> 0 untuk Harga 1 dan satuan bertingkat aktif).', 'err');
      return false;
    }
    const isBelowHpp = Number(calc.hppRef || 0) > 0 && h1 < Number(calc.hppRef || 0);
    if (isBelowHpp && typeof window.onsConfirmAction !== 'function') {
      if (typeof global.toast === 'function') global.toast(`Peringatan: Harga jual baru (${S().rp(h1)}) di bawah HPP (${S().rp(calc.hppRef)}). Diperlukan konfirmasi untuk menyimpan rugi.`, 'warn');
      return false;
    }
    const belowHppWarn = isBelowHpp ? `\n\nPERINGATAN RUGI: Harga jual baru (${S().rp(h1)}) di BAWAH HPP (${S().rp(calc.hppRef)}). Lanjutkan simpan rugi?` : '';
    if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction('Konfirmasi Perubahan Harga:\nPerbarui harga jual obat "' + o.nama_dagang + '" (' + calc.sat1 + ') menjadi ' + S().rp(h1) + '?' + belowHppWarn))) return;
    const payload = {
      id_obat: idObat,
      harga_jual_1: h1,
      harga_jual_2: h2,
      harga_jual_3: h3,
      harga_umum: h1,
      harga_sedang: h2,
      harga_besar: h3
    };
    try {
      await API().callApi('obat.updatePrices', { items: [payload], catatan: 'Analisa Harga & Margin Satuan' }, { isWrite: true });
      delete priceDraftEdits[idObat];
      global.toast(`Harga jual ${o.nama_dagang} (Harga 1 / ${calc.sat1}) berhasil diperbarui ke ${S().rp(h1)}!`, 'ok');
      await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
    } catch (e) {
      global.toast(e.message, 'err');
    }
  });

  global.applyBulkPriceAnalysis = () => withProLock('applyBulkPriceAnalysis', async () => {
    if (_isPreviewReadOnlySp()) return false;
    if (!_canUpdatePricePro()) {
      if (typeof global.toast === 'function') global.toast('Akses ditolak: Hanya Pemilik atau APJ yang berhak memperbarui harga jual secara massal.', 'warn');
      return;
    }
    const st = S().AppState;
    const items = (st.masterObat || []).map((o) => {
      const calc = computePriceDecision(o);
      if (!calc.needsAction || calc.saranHarga1 <= calc.hargaJual1) return null;
      return {
        id_obat: o.id_obat,
        harga_jual_1: calc.saranHarga1,
        harga_jual_2: calc.saranHarga2,
        harga_jual_3: calc.saranHarga3,
        harga_umum: calc.saranHarga1,
        harga_sedang: calc.saranHarga2,
        harga_besar: calc.saranHarga3
      };
    }).filter(Boolean);
    if (!items.length) return global.toast('Tidak ada produk yang perlu dinaikkan saat ini.', 'info');
    if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction('Konfirmasi Kenaikan Harga Massal:\nTerapkan pembaruan harga jual untuk ' + items.length + ' produk sesuai target margin ' + priceTargetMargin + '%?'))) return;
    try {
      await API().callApi('obat.updatePrices', { items, catatan: 'Penyesuaian Massal Target Margin ' + priceTargetMargin + '%' }, { isWrite: true });
      priceDraftEdits = {};
      st._lastHppAlerts = [];
      global.toast(items.length + ' produk berhasil diperbarui harga jualnya sesuai target margin ' + priceTargetMargin + '%!', 'ok');
      await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
    } catch (e) {
      global.toast(e.message, 'err');
    }
  });

  global.ONSProcurementPro = {
    parseSpItems,
    computePriceDecision,
    buildSpA4DocumentHtml,
    getSpPreviewDefaultConfig,
    getSavedSpGlobalPreviewConfig,
    resolveEffectiveSpPreviewConfig,
    parseSpPreviewOverride,
    getSavedSpPresets,
    persistSpPreviewGlobalAndPresets,
    renderSuratPesananTab,
    renderAnalisaHargaTab,
    renderStockFlowSummary
  };

  // v18.139 (Paket 18 #1): kunci in-flight submitCreateSpManual (cegah SP ganda saat klik ganda).
  (function () {
    const orig = global.submitCreateSpManual;
    if (typeof orig !== 'function' || orig.__onsProLocked) return;
    const wrapped = function (...args) {
      return withProLock('submitCreateSpManual', () => orig.apply(this, args));
    };
    wrapped.__onsProLocked = true;
    wrapped.__onsOrig = orig;
    global.submitCreateSpManual = wrapped;
  })();

  function _resetProModuleDrafts() {
    spEditingId = '';
    spActiveDraftLocalId = '';
    spDraftPlanIds = [];
    spDraftCabangId = '';
    spDraftTanggal = '';
    spDraftPbfId = '';
    spDraftAlamatPbf = '';
    spDraftGol = 'REGULER';
    spDraftNoSp = generateSpNumber('REGULER');
    spDraftPayMethod = 'KREDIT';
    spDraftDueDate = '';
    spDraftPemesan = '';
    spDraftCatatan = '';
    spDraftSearch = '';
    spDraftItems = [];
    spSelectedIds.clear();
    priceDraftEdits = {};
    spPreviewDraftSpId = '';
    spPreviewDraftCfg = null;
    spPreviewDirty = false;
    spPreviewEditOpen = false;
    spSelectedPresetId = '';
    spCreatePreviewOpen = true;
    spCreateMobileTab = 'FORM';
    spPreviewBatchIds = [];
    spPreviewZoom = 'FIT';
  }
  function _snapshotProModuleDrafts() {
    const snap = {
      spEditingId,
      spActiveDraftLocalId,
      spDraftPlanIds: JSON.parse(JSON.stringify(spDraftPlanIds || [])),
      spDraftCabangId,
      spDraftTanggal,
      spDraftPbfId,
      spDraftAlamatPbf,
      spDraftGol,
      spDraftNoSp,
      spDraftPayMethod,
      spDraftDueDate,
      spDraftPemesan,
      spDraftCatatan,
      spDraftSearch,
      spDraftItems: JSON.parse(JSON.stringify(spDraftItems || [])),
      spSelectedIds: Array.from(spSelectedIds || []),
      priceDraftEdits: JSON.parse(JSON.stringify(priceDraftEdits || {})),
      spPreviewDraftSpId,
      spPreviewDraftCfg: spPreviewDraftCfg ? JSON.parse(JSON.stringify(spPreviewDraftCfg)) : null,
      spPreviewDirty,
      spPreviewEditOpen,
      spSelectedPresetId,
      spCreatePreviewOpen,
      spCreateMobileTab,
      spPreviewBatchIds: Array.isArray(spPreviewBatchIds) ? spPreviewBatchIds.slice() : [],
      spPreviewZoom
    };
    return () => {
      spEditingId = snap.spEditingId;
      spActiveDraftLocalId = snap.spActiveDraftLocalId;
      spDraftPlanIds = snap.spDraftPlanIds;
      spDraftCabangId = snap.spDraftCabangId || '';
      spDraftTanggal = snap.spDraftTanggal;
      spDraftPbfId = snap.spDraftPbfId;
      spDraftAlamatPbf = snap.spDraftAlamatPbf || '';
      spDraftGol = snap.spDraftGol;
      spDraftNoSp = snap.spDraftNoSp;
      spDraftPayMethod = snap.spDraftPayMethod;
      spDraftDueDate = snap.spDraftDueDate;
      spDraftPemesan = snap.spDraftPemesan;
      spDraftCatatan = snap.spDraftCatatan;
      spDraftSearch = snap.spDraftSearch;
      spDraftItems = snap.spDraftItems;
      spSelectedIds.clear();
      snap.spSelectedIds.forEach((id) => spSelectedIds.add(id));
      priceDraftEdits = snap.priceDraftEdits;
      spPreviewDraftSpId = snap.spPreviewDraftSpId;
      spPreviewDraftCfg = snap.spPreviewDraftCfg;
      spPreviewDirty = snap.spPreviewDirty;
      spPreviewEditOpen = snap.spPreviewEditOpen;
      spSelectedPresetId = snap.spSelectedPresetId;
      spCreatePreviewOpen = snap.spCreatePreviewOpen !== false;
      spCreateMobileTab = snap.spCreateMobileTab === 'PREVIEW' ? 'PREVIEW' : 'FORM';
      spPreviewBatchIds = Array.isArray(snap.spPreviewBatchIds) ? snap.spPreviewBatchIds.slice() : [];
      spPreviewZoom = snap.spPreviewZoom || 'FIT';
    };
  }
  if (typeof global._onsRegisterDraftReset === 'function') {
    global._onsRegisterDraftReset(_resetProModuleDrafts, _snapshotProModuleDrafts);
  } else {
    global._onsPendingDraftResets = global._onsPendingDraftResets || [];
    global._onsPendingDraftResets.push([_resetProModuleDrafts, _snapshotProModuleDrafts]);
  }
})(window);
