/**
 * ONS FARMA DIGITAL ENTERPRISE v10.0 - Store, RBAC Guards, CDSS Rules, EMVCo QRIS, ESC/POS & 5-Format Export
 */
(function (global) {
  'use strict';

  const DARK_KEY = 'ons_farma_v10_dark';
  const PROFILE_CACHE_KEY = 'ons_farma_v13_profile';
  const AUDIT_SYS_KEY = 'ons_farma_v164_audit_sys';
  const MULTI_BRANCH_KEY = 'ons_farma_v172_multi_cabang';
  const EXTRA_BRANCHES_KEY = 'ons_farma_v172_branches';

  const _BACKUP_EXCLUDED_KEYS = new Set([
    'ons_farma_v10_session',
    'ons_farma_v10_mode_override',
    'ons_v10_epoch',
    'ons_last_session_uid',
    'ons_farma_v10_offline_queue',
    'ONS_EXTRA_MASTER_PENDING_V1',
    'ons_v18_1_clean_reset_done'
  ]);
  function _isProtectedBackupStorageKey(k) {
    if (!k) return true;
    return _BACKUP_EXCLUDED_KEYS.has(k) || k.indexOf('ons_swr_') === 0 || k.indexOf('ons_pub_receipt_') === 0;
  }

  let _appStateInitialized = false;
  function _isPreviewModeActiveStore() {
    return _appStateInitialized && Boolean(AppState && AppState._isLocalBackupPreview);
  }
  function _readStoreLsOrPreview(k) {
    if (_isPreviewModeActiveStore() && k && !_isProtectedBackupStorageKey(k)) {
      const map = AppState._previewBackupStorage;
      if (map && typeof map === 'object' && Object.prototype.hasOwnProperty.call(map, k) && map[k] !== null && map[k] !== undefined) {
        return String(map[k]);
      }
      return null;
    }
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null;
    } catch (_) {
      return null;
    }
  }

  function loadBranchesList() {
    try {
      const raw = JSON.parse(_readStoreLsOrPreview(EXTRA_BRANCHES_KEY) || 'null');
      if (Array.isArray(raw) && raw.length) return raw;
    } catch (e) {}
    return ['ONS-01'];
  }

  const RBAC_MODULE_CATALOG = [
    { key: 'dashboard', label: 'Beranda & Audit BPOM', group: 'Operasional' },
    { key: 'pos', label: 'Kasir POS FEFO & Riwayat', group: 'Operasional' },
    { key: 'tutup-shift', label: 'Tutup Shift & Laci Kas', group: 'Operasional' },
    { key: 'obat', label: 'Master Data (Produk, Kategori, Satuan, Rak, Gudang, Pajak)', group: 'Produk & Gudang' },
    { key: 'kontak', label: 'Buku Kontak (Supplier, Pelanggan, Dokter, Sales)', group: 'Produk & Gudang' },
    { key: 'gudang', label: 'Persediaan & Stok (Kadaluarsa, Kartu Stok, Suhu)', group: 'Produk & Gudang' },
    { key: 'gudang:opname', label: 'Stok Opname', group: 'Produk & Gudang' },
    { key: 'gudang:penyesuaian', label: 'Penyesuaian Stok', group: 'Produk & Gudang' },
    { key: 'gudang:transfer', label: 'Perpindahan Stok', group: 'Produk & Gudang' },
    { key: 'defecta', label: 'Pengadaan & Faktur PBF (Defecta/SP/GRN/Retur)', group: 'Pengadaan & PBF' },
    { key: 'faktur', label: 'Pengadaan & Faktur PBF (Defecta/SP/GRN/Retur)', group: 'Pengadaan & PBF' },
    { key: 'konsinyasi', label: 'Konsinyasi (Titip Jual, Setoran, Retur)', group: 'Pengadaan & PBF' },
    { key: 'pemeriksaan', label: 'Pemeriksaan Pasien (POCT)', group: 'Klinis & Pasien' },
    { key: 'klinis', label: 'Pelayanan Klinis & E-Resep (SOAP/Racikan/PIO/MESO)', group: 'Klinis & Pasien' },
    { key: 'omnichannel', label: 'Order Online & Delivery Hub', group: 'Klinis & Pasien' },
    { key: 'crm-wa', label: 'CRM & Broadcast WA', group: 'Klinis & Pasien' },
    { key: 'finance', label: 'Keuangan & Kas (P&L, Piutang, Hutang, Pajak)', group: 'Keuangan & Laporan' },
    { key: 'billing', label: 'Tagihan & Kwitansi QR', group: 'Keuangan & Laporan' },
    { key: 'sipnap', label: 'Laporan & SIPNAP Kemenkes', group: 'Keuangan & Laporan' },
    { key: 'analisis', label: 'Analisis (Pareto, Pembelian & Harga)', group: 'Keuangan & Laporan' },
    { key: 'users', label: 'Manajemen Pengguna (User, Peran, Presensi, Shift)', group: 'Sistem' },
    { key: 'users:jadwal', label: 'Isi & Atur Jadwal Kerja 2-Shift Staf (Delegasi)', group: 'Sistem' },
    { key: 'users:presensi', label: 'Riwayat Presensi & Jam Masuk', group: 'Sistem' },
    { key: 'settings', label: 'Pengaturan Apotek & Akun', group: 'Sistem' },
    { key: 'settings:audit', label: 'Edit Sistem Audit & Log Audit', group: 'Sistem' }
  ];

  const ALL_PERM_KEYS = RBAC_MODULE_CATALOG.map((m) => m.key);
  const DEFAULT_ROLE_PERMS = {
    Pemilik: ALL_PERM_KEYS.slice(),
    APJ: ALL_PERM_KEYS.slice(),
    Kasir: ['dashboard', 'pos', 'gudang', 'pemeriksaan', 'omnichannel', 'tutup-shift', 'kontak']
  };

  function _safeB64(s) {
    try {
      if (typeof atob === 'function') return atob(s);
      if (typeof Buffer !== 'undefined') return Buffer.from(s, 'base64').toString('utf8');
    } catch (e) {}
    return '';
  }

  function _isLegacySensitive(val) {
    if (!val) return false;
    const s = String(val).toLowerCase().trim();
    const triggers = ['hendra wijaya', 'anissa faradifa', 'ica faradiva'];
    return triggers.some((t) => s.includes(t));
  }

  function defaultAuditSystem(cabangId) {
    return {
      cabang_id: cabangId || 'ONS-01',
      apj_user_id: 'USR-002',
      apj_nama: 'Apoteker Penanggung Jawab (APJ)',
      apj_sipa: '-',
      kasir_user_id: 'USR-003',
      kasir_nama: 'Kasir Operasional',
      catatan_audit: 'Pemeriksaan rutin CDOB & kesiapan stok harian.',
      updated_at: '',
      updated_by: 'Sistem',
      items: [
        { id: 'AUDC-1', label: 'Verifikasi Laci Narkotika', checked: true, pj_role: 'APJ', pj_nama: 'Apoteker Penanggung Jawab', keterangan: 'Terkunci ganda & kartu stok sesuai' },
        { id: 'AUDC-2', label: 'Prioritas Jual Batch FEFO', checked: true, pj_role: 'Kasir', pj_nama: 'Kasir Operasional', keterangan: 'Batch ED terdekat diprioritaskan di POS' },
        { id: 'AUDC-3', label: 'Order SP PBF Sebelum 14:00', checked: false, pj_role: 'APJ', pj_nama: 'Apoteker Penanggung Jawab', keterangan: 'Menunggu approval SP harian' }
      ]
    };
  }

  function loadCachedAuditSystem(cabangId) {
    const br = String(cabangId || 'ONS-01').trim() || 'ONS-01';
    const def = defaultAuditSystem(br);
    try {
      const raw = _readStoreLsOrPreview(AUDIT_SYS_KEY + '_' + br) || _readStoreLsOrPreview('ONS_AUDIT_SYS_V1_' + br) || _readStoreLsOrPreview(AUDIT_SYS_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return def;
      const res = Object.assign({}, def, parsed, {
        items: Array.isArray(parsed.items) && parsed.items.length ? parsed.items : def.items
      });
      if (res.apj_sipa && _isLegacySensitive(res.apj_sipa)) res.apj_sipa = '-';
      if (_isLegacySensitive(res.apj_nama)) res.apj_nama = 'Apoteker Penanggung Jawab';
      return res;
    } catch (e) {
      return def;
    }
  }

  function defaultStoreProfile() {
    return {
      cabang_id: 'ONS-01',
      nama_pemilik: 'Apoteker Penanggung Jawab',
      jabatan_pemilik: 'Apoteker Penanggung Jawab (APJ)',
      sipa_pemilik: '',
      stra_pemilik: '',
      wa_pemilik: '',
      email_pemilik: 'admin@onsfarma.id',
      npwp_pemilik: '',
      foto_pemilik_url: '',
      nama_usaha: 'Apotek ONS Farma',
      no_sia: '',
      nib_oss: '',
      npwp_usaha: '',
      status_pkp: 'NON_PKP',
      alamat_usaha: 'Jl. Pengayoman Raya, Panakkukang',
      kota: 'Makassar',
      kode_pos: '90231',
      telepon_usaha: '',
      wa_usaha: '',
      email_usaha: 'halo@onsfarma.id',
      jam_operasional: '08:00 - 22:00 WITA',
      zona_waktu: 'Asia/Makassar (WITA)',
      slogan: '',
      provinsi: 'Sulawesi Selatan',
      kecamatan: 'Panakkukang',
      kelurahan: 'Masale',
      latitude: '-5.147665',
      longitude: '119.432732',
      foto_outlet_url: '',
      file_foto_outlet_name: '',
      nitku: '',
      jenis_badan_usaha: 'Perorangan',
      tgl_berlaku_sia: '',
      file_sia_url: '',
      file_sia_name: '',
      ktp_pemilik: '',
      file_ktp_url: '',
      file_ktp_name: '',
      file_npwp_pemilik_url: '',
      file_npwp_pemilik_name: '',
      file_npwp_usaha_url: '',
      file_npwp_usaha_name: '',
      file_nib_url: '',
      file_nib_name: '',
      tgl_berlaku_sipa: '',
      file_sipa_url: '',
      file_sipa_name: '',
      file_sipa_pendamping_1_url: '',
      file_sipa_pendamping_1_name: '',
      file_sipa_pendamping_2_url: '',
      file_sipa_pendamping_2_name: '',
      apoteker_pendamping: [],
      bank_nama: '',
      bank_cabang: '',
      bank_akun_nama: '',
      bank_nomor_rekening: '',
      qris_nmid: '',
      qris_mid: '',
      qris_acquirer: '',
      qris_static_payload: '',
      file_buku_rekening_url: '',
      file_buku_rekening_name: '',
      public_access: true,
      logo_usaha_url: './icons/ons-farma-app-icon.png',
      terkonfirmasi: 'YA',
      dikonfirmasi_oleh: 'Apoteker Penanggung Jawab',
      dikonfirmasi_pada: '',
      updated_at: ''
    };
  }

  function sanitizeLegacyOwnerName(val, fallback) {
    const s = String(val || '').trim();
    const cleanFallback = fallback && !_isLegacySensitive(fallback) ? fallback : 'Apoteker Penanggung Jawab';
    if (!s || _isLegacySensitive(s)) return cleanFallback;
    return s;
  }

  function _normalizeProfileObject(prof) {
    const p = (prof && typeof prof === 'object') ? prof : {};
    const merged = Object.assign({}, defaultStoreProfile(), p);
    if (_isLegacySensitive(merged.nama_pemilik)) merged.nama_pemilik = 'Apoteker Penanggung Jawab';
    if (_isLegacySensitive(merged.dikonfirmasi_oleh)) merged.dikonfirmasi_oleh = merged.nama_pemilik;
    if (_isLegacySensitive(merged.email_pemilik)) merged.email_pemilik = 'admin@onsfarma.id';
    if ((!Array.isArray(merged.apoteker_pendamping) || !merged.apoteker_pendamping.length) && merged.apoteker_pendamping_json) {
      try {
        const parsedAp = typeof merged.apoteker_pendamping_json === 'string' ? JSON.parse(merged.apoteker_pendamping_json) : merged.apoteker_pendamping_json;
        if (Array.isArray(parsedAp)) merged.apoteker_pendamping = parsedAp;
      } catch (e) {}
    }
    if (Array.isArray(merged.apoteker_pendamping)) {
      if (merged.apoteker_pendamping[0] && merged.apoteker_pendamping[0].file_sipa && !merged.file_sipa_pendamping_1_url) {
        merged.file_sipa_pendamping_1_url = merged.apoteker_pendamping[0].file_sipa;
      }
      if (merged.apoteker_pendamping[1] && merged.apoteker_pendamping[1].file_sipa && !merged.file_sipa_pendamping_2_url) {
        merged.file_sipa_pendamping_2_url = merged.apoteker_pendamping[1].file_sipa;
      }
    }
    return merged;
  }

  function loadCachedProfile() {
    try {
      const raw = _readStoreLsOrPreview(PROFILE_CACHE_KEY);
      if (raw) return _normalizeProfileObject(JSON.parse(raw));
    } catch (e) {}
    return defaultStoreProfile();
  }

  const AppState = {
    activeView: 'dashboard',
    activeSubTab: '',
    subTabs: {
      dashboard: 'umum',
      pos: 'kasir',
      obat: 'obat',
      omnichannel: 'SEMUA',
      gudang: 'batch',
      defecta: 'order',
      faktur: 'daftar',
      klinis: 'soap',
      'eresep-prb': 'erx',
      pemeriksaan: 'semua',
      'crm-wa': 'kontak',
      finance: 'pnl',
      billing: 'tagihan',
      sipnap: 'narkotika',
      analisis: 'pareto',
      users: 'daftar',
      'doc-engine': 'surat',
      settings: 'profil'
    },
    booted: false,
    loading: false,
    _isLocalBackupPreview: false,
    _backupPreviewBranch: '',
    _previewBackupStorage: null,
    darkMode: localStorage.getItem(DARK_KEY) === '1',
    user: null,
    cabangId: 'ONS-01',
    storeProfile: loadCachedProfile(),
    staffDirectory: [],
    rbacPermissions: {},
    auditSystem: loadCachedAuditSystem(),
    masterObat: [],
    masterKategori: [],
    masterSatuan: [],
    masterRak: [],
    masterGudang: [],
    masterKategoriPelanggan: [],
    masterPajak: [],
    stokBatch: [],
    members: [],
    supplierPbf: [],
    masterDokter: [],
    coldChain: [],
    rekamKlinis: [],
    penjualan: [],
    detailPenjualan: [],
    mutasiStok: [],
    omnichannelOrders: [],
    strukTemplates: [],
    crmKontak: [],
    antrianNotif: [],
    fakturPbf: [],
    konsinyasiSummary: { items: [], settlements: [], totals: { qty_terjual: 0, qty_sisa: 0, tagihan_belum_bayar: 0, sudah_dibayar: 0 } },
    jurnalKeuangan: [],
    suratPesanan: [],
    deDokumen: [],
    shiftHistory: [],
    activeShift: null,
    piutangPelanggan: [],
    copyResep: [],
    pemeriksaanPasien: [],
    mutasiCabang: [],
    branchStockCompare: null,
    multiCabangAktif: localStorage.getItem(MULTI_BRANCH_KEY) === '1',
    branchesList: loadBranchesList(),
    carts: [
      { id: 'K1', label: 'Pelanggan #1', channel: 'Toko Fisik', id_member: 'UMUM', tier_harga: 'UMUM', items: [], diskon_global: 0, held_note: '', held_at: '' }
    ],
    activeCartIdx: 0,
    posSearchQ: '',
    posFilterGol: '',
    deferredInstallPrompt: null
  };
  _appStateInitialized = true;

  function _syncDarkModeDom(isDark) {
    try {
      if (typeof document !== 'undefined' && document.documentElement && document.documentElement.classList) {
        document.documentElement.classList.toggle('dark', Boolean(isDark));
      }
      if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) metaTheme.setAttribute('content', isDark ? '#051324' : '#072547');
      }
    } catch (_) {}
  }

  function toggleDarkMode(force) {
    AppState.darkMode = force !== undefined ? !!force : !AppState.darkMode;
    localStorage.setItem(DARK_KEY, AppState.darkMode ? '1' : '0');
    _syncDarkModeDom(AppState.darkMode);
    return AppState.darkMode;
  }
  _syncDarkModeDom(AppState.darkMode);

  /**
   * Helper Universal Format Titik Pemisah Ribuan (Indonesian Currency / Number Formatting)
   * Mengubah 1000000 -> "1.000.000", aman untuk input teks, live typing, dan parsing.
   */
  function parseNumber(val) {
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    if (val === null || val === undefined || val === '') return 0;
    const str = String(val).trim()
      .replace(/^([+-]?)\s*(?:rp|idr)\s*\.?\s*:?\s*/i, '$1')
      .replace(/\s*(?:rp|idr)\s*\.?$/i, '');
    const rawNumeric = str.replace(/[^\d.,-]/g, '');
    // Preserve standard HTML5 <input type="number"> decimal dots (e.g. "480.5", "1.5", "0.25")
    // while treating strict 3-digit grouped dots without commas (e.g. "1.000", "1.250.000") as thousands.
    const dotCount = (rawNumeric.match(/\./g) || []).length;
    const hasComma = rawNumeric.indexOf(',') !== -1;
    let cleaned;
    if (!hasComma && dotCount === 1 && (/^-?0\.\d+$/.test(rawNumeric) || !/^-?\d{1,3}\.\d{3}$/.test(rawNumeric))) {
      cleaned = rawNumeric;
    } else {
      cleaned = rawNumeric.replace(/\./g, '').replace(/,/g, '.');
    }
    const n = parseFloat(cleaned);
    return isNaN(n) ? 0 : n;
  }

  function formatNumberWithDots(val, fallback = '') {
    if (val === null || val === undefined || val === '') return fallback;
    const n = typeof val === 'number' ? val : parseNumber(val);
    if (isNaN(n)) return fallback;
    return Math.round(n).toLocaleString('id-ID');
  }

  function _shouldSkipNumberMask(inputEl) {
    if (!inputEl) return true;
    if (inputEl.getAttribute && inputEl.getAttribute('data-allow-negative') === '1') return true;
    const stepAttr = String((inputEl.getAttribute && inputEl.getAttribute('step')) || '').trim().toLowerCase();
    if (!stepAttr) return false;
    if (stepAttr === 'any' || stepAttr.includes('.')) return true;
    const stepNum = Number(stepAttr);
    return Number.isFinite(stepNum) && stepNum > 0 && stepNum % 1 !== 0;
  }

  function maskNumberInput(inputEl) {
    if (_shouldSkipNumberMask(inputEl)) return;
    const oldVal = inputEl.value;
    const selStart = inputEl.selectionStart !== null ? inputEl.selectionStart : oldVal.length;
    const digitsBeforeCursor = (oldVal.slice(0, selStart).match(/\d/g) || []).length;

    const rawDigits = (oldVal.match(/\d/g) || []).join('');
    if (!rawDigits) {
      inputEl.value = '';
      inputEl.dataset.rawNumber = '0';
      return;
    }

    const numVal = parseInt(rawDigits, 10);
    const formatted = numVal.toLocaleString('id-ID');
    inputEl.value = formatted;
    inputEl.dataset.rawNumber = String(numVal);

    // Kembalikan posisi kursor secara logis agar tidak melompat ke akhir input
    let newCursor = 0;
    if (digitsBeforeCursor > 0) {
      newCursor = formatted.length;
      let countedDigits = 0;
      for (let i = 0; i < formatted.length; i++) {
        if (/\d/.test(formatted[i])) {
          countedDigits++;
        }
        if (countedDigits >= digitsBeforeCursor) {
          newCursor = i + 1;
          break;
        }
      }
    }
    try {
      inputEl.setSelectionRange(newCursor, newCursor);
    } catch (_) {}
  }

  global.parseNumber = parseNumber;
  global.parseNum = parseNumber;
  global.formatNumberWithDots = formatNumberWithDots;
  global.formatDots = formatNumberWithDots;
  global.maskNumberInput = maskNumberInput;

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('input', (e) => {
      if (e && e.isComposing) return;
      const t = e.target;
      if (!t || t.tagName !== 'INPUT') return;
      if (
        t.classList.contains('ons-currency-input') ||
        t.classList.contains('ons-input-currency') ||
        t.getAttribute('data-format') === 'dots' ||
        t.getAttribute('data-type') === 'currency'
      ) {
        maskNumberInput(t);
      }
    }, true);
  }

  /**
   * Formatter Uang & Tanggal Indonesia + Escape HTML
   */
  function rp(n) {
    const num = typeof n === 'number' ? n : parseNumber(n);
    return 'Rp ' + Math.round(Number(num || 0)).toLocaleString('id-ID');
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/`/g, '&#96;');
  }

  /**
   * Escape aman khusus untuk string literal JS di dalam atribut event HTML (onclick="fn('${escJs(x)}')")
   * Mencegah HTML-entity decoding breakout, backslash escape, dan template-literal injection.
   */
  function escJs(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\u005C')
      .replace(/'/g, '\\u0027')
      .replace(/"/g, '\\u0022')
      .replace(/`/g, '\\u0060')
      .replace(/\$/g, '\\u0024')
      .replace(/</g, '\\u003C')
      .replace(/>/g, '\\u003E')
      .replace(/&/g, '\\u0026')
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  }

  function normalizeMediaUrl(url) {
    const s = String(url == null ? '' : url).trim();
    if (!s) return '';
    const m = s.match(/^https?:\/\/drive\.google\.com\/(?:uc\?(?:[^#]*&)?id=|file\/d\/|open\?id=|thumbnail\?id=)([A-Za-z0-9_-]{10,})/i);
    if (m && m[1]) {
      return `https://lh3.googleusercontent.com/d/${m[1]}=w800`;
    }
    return s;
  }

  /**
   * Validasi URL aman (blokir javascript:, vbscript:, data:text/html)
   */
  function safeUrl(url, fallback) {
    const s = normalizeMediaUrl(url);
    if (!s) return fallback || '';
    if (s.startsWith('./') || (s.startsWith('/') && !s.startsWith('//')) || /^https?:\/\//i.test(s) || /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(s)) {
      return s;
    }
    return fallback || '';
  }

  let _witaClockFmt = null;
  function _getWitaClockFmt() {
    if (_witaClockFmt !== null) return _witaClockFmt;
    try {
      _witaClockFmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Makassar',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
    } catch (_) {
      _witaClockFmt = false;
    }
    return _witaClockFmt;
  }

  function _witaClock(dt) {
    const d = (dt instanceof Date) ? dt : (dt !== undefined && dt !== null && dt !== '' ? new Date(dt) : new Date());
    if (isNaN(d.getTime())) return null;
    try {
      const fmt = _getWitaClockFmt();
      if (fmt) {
        const parts = {};
        fmt.formatToParts(d).forEach((p) => { parts[p.type] = p.value; });
        const hh = parts.hour === '24' ? '00' : (parts.hour || '00');
        if (parts.year && parts.month && parts.day) {
          return {
            year: parts.year,
            month: parts.month,
            day: parts.day,
            hour: hh,
            minute: parts.minute || '00',
            second: parts.second || '00',
            ymd: `${parts.year}-${parts.month}-${parts.day}`,
            hm: `${hh}:${parts.minute || '00'}`,
            hms: `${hh}:${parts.minute || '00'}:${parts.second || '00'}`
          };
        }
      }
    } catch (_) {}
    const w = new Date(d.getTime() + (8 * 3600000));
    const yr = String(w.getUTCFullYear());
    const mo = _pad2Date(w.getUTCMonth() + 1);
    const dy = _pad2Date(w.getUTCDate());
    const hh = _pad2Date(w.getUTCHours());
    const mm = _pad2Date(w.getUTCMinutes());
    const ss = _pad2Date(w.getUTCSeconds());
    return {
      year: yr,
      month: mo,
      day: dy,
      hour: hh,
      minute: mm,
      second: ss,
      ymd: `${yr}-${mo}-${dy}`,
      hm: `${hh}:${mm}`,
      hms: `${hh}:${mm}:${ss}`
    };
  }

  function formatTgl(iso, withTime) {
    if (!iso) return '-';
    try {
      let dt;
      if (iso instanceof Date) {
        dt = iso;
      } else {
        const raw = String(iso).trim();
        if (!raw) return '-';
        if (raw.includes('T') || /\d{2}:\d{2}/.test(raw)) {
          if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(raw)) {
            dt = new Date(raw.replace(' ', 'T') + '+08:00');
          } else {
            dt = new Date(raw);
          }
        } else {
          const norm = normalizeDateIso(raw);
          dt = norm ? new Date(norm + 'T00:00:00+08:00') : new Date(raw);
        }
        if (isNaN(dt.getTime())) return raw.slice(0, 10);
      }
      if (isNaN(dt.getTime())) return '-';
      try {
        if (withTime) {
          return dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Makassar' }) + ' ' +
            dt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' });
        }
        return dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Makassar' });
      } catch (_) {
        const c = _witaClock(dt);
        if (!c) return String(iso).slice(0, 10);
        return withTime ? `${c.day}-${c.month}-${c.year} ${c.hm}` : `${c.day}-${c.month}-${c.year}`;
      }
    } catch (e) { return String(iso).slice(0, 10); }
  }

  /**
   * Format tampilan tanggal kadaluarsa (ED) standar Indonesia: DD-MM-YYYY (Hari-Bulan-Tahun).
   * Contoh: '2029-07-30' -> '30-07-2029'.
   */
  function formatEd(val) {
    if (!val) return '-';
    const iso = normalizeDateIso(val);
    if (!iso) return String(val).trim() || '-';
    const parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }

  function _localYmd(dt) {
    if (dt === null || dt === undefined || dt === '') return witaYmd(0);
    if (dt instanceof Date) return _witaYmdFromDate(dt);
    if (typeof dt === 'string') {
      const norm = normalizeDateIso(dt);
      if (norm) return norm;
    }
    const d = new Date(dt);
    return isNaN(d.getTime()) ? '' : _witaYmdFromDate(d);
  }

  let _nowCache = { ts: 0, iso: '' };
  function _getNowCache() {
    const now = Date.now();
    if (!_nowCache.iso || (now - _nowCache.ts) > 10000) {
      _nowCache = { ts: now, iso: witaYmd(0) };
    }
    return _nowCache;
  }

  /**
   * Normalisasi berbagai format tanggal ED/transaksi (DD-MM-YYYY, DD/MM/YYYY, MM/YYYY,
   * Excel serial date, nama bulan ID/EN, atau ISO) menjadi format ISO standar YYYY-MM-DD.
   */
  const _MONTH_NAME_MAP = {
    jan: 1, januari: 1, january: 1,
    feb: 2, februari: 2, february: 2,
    mar: 3, maret: 3, march: 3,
    apr: 4, april: 4,
    mei: 5, may: 5,
    jun: 6, juni: 6, june: 6,
    jul: 7, juli: 7, july: 7,
    agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
    sep: 9, sept: 9, september: 9,
    okt: 10, oktober: 10, oct: 10, october: 10,
    nov: 11, november: 11,
    des: 12, desember: 12, dec: 12, december: 12
  };

  function _pad2Date(n) {
    return String(n).padStart(2, '0');
  }

  const _NORM_DATE_CACHE = new Map();
  let _daysUntilNowTs = -1;
  const _DAYS_UNTIL_CACHE = new Map();

  function _witaYmdFromDate(dt) {
    if (!(dt instanceof Date) || isNaN(dt.getTime())) return '';
    const c = _witaClock(dt);
    return c ? c.ymd : '';
  }

  function localYmd(dtOrOffsetDays) {
    if (typeof dtOrOffsetDays === 'number' && isFinite(dtOrOffsetDays)) {
      return witaYmd(Math.trunc(dtOrOffsetDays));
    }
    if (dtOrOffsetDays instanceof Date) {
      return _witaYmdFromDate(dtOrOffsetDays);
    }
    if (typeof dtOrOffsetDays === 'string') {
      const trimmed = dtOrOffsetDays.trim();
      if (!trimmed) return witaYmd(0);
      return normalizeDateIso(trimmed) || '';
    }
    return witaYmd(0);
  }

  function localYm(dt) {
    if (dt instanceof Date) return isNaN(dt.getTime()) ? '' : _witaYmdFromDate(dt).slice(0, 7);
    if (typeof dt === 'string' && dt.trim()) {
      const iso = witaYmdFromIso(dt);
      if (iso) return iso.slice(0, 7);
    }
    return witaYmd(0).slice(0, 7);
  }

  function localDateTime(dt) {
    const d = (dt instanceof Date && !isNaN(dt.getTime()))
      ? dt
      : (typeof dt === 'string' && dt.trim() && !isNaN(new Date(dt).getTime()) ? new Date(dt) : new Date());
    const c = _witaClock(d);
    return c ? `${c.ymd} ${c.hm}` : '';
  }

  function witaIsoNow(dt) {
    const d = (dt instanceof Date && !isNaN(dt.getTime())) ? dt : new Date();
    const c = _witaClock(d);
    return c ? `${c.ymd}T${c.hms}+08:00` : '';
  }

  /**
   * v18.139: Tanggal kalender WITA (Asia/Makassar) format YYYY-MM-DD, tidak bergantung zona waktu perangkat.
   * offsetDays (opsional) menggeser tanggal (mis. -1 = kemarin WITA, 730 = 2 tahun ke depan).
   */
  function witaYmd(offsetDays) {
    const off = Number(offsetDays) || 0;
    return _witaYmdFromDate(new Date(Date.now() + off * 86400000));
  }

  /**
   * Bulan kalender WITA (YYYY-MM).
   */
  function witaYm(dt) {
    if (dt instanceof Date) {
      return isNaN(dt.getTime()) ? '' : _witaYmdFromDate(dt).slice(0, 7);
    }
    if (typeof dt === 'string' && dt.trim()) {
      return witaYmdFromIso(dt).slice(0, 7);
    }
    return witaYmd(0).slice(0, 7);
  }

  /**
   * Konversi Date atau ISO/string tanggal menjadi YYYY-MM-DD dalam zona WITA (Asia/Makassar).
   */
  function witaYmdFromIso(val) {
    if (val === null || val === undefined || val === '') return '';
    if (val instanceof Date) return _witaYmdFromDate(val);
    const s = String(val).trim();
    if (!s) return '';
    return normalizeDateIso(s) || '';
  }

  function _normalizeDateIsoUncached(val) {
    if (val === null || val === undefined) return '';
    if (val instanceof Date) {
      return _witaYmdFromDate(val);
    }
    if (typeof val === 'number' && isFinite(val) && val > 20000 && val < 90000) {
      const dt = new Date(Math.round((val - 25569) * 86400000));
      return isNaN(dt.getTime()) ? '' : `${dt.getUTCFullYear()}-${_pad2Date(dt.getUTCMonth() + 1)}-${_pad2Date(dt.getUTCDate())}`;
    }
    const raw = String(val).trim();
    if (!raw || raw === '-' || raw.toLowerCase() === 'n/a' || raw.toLowerCase() === 'null') return '';
    // Excel serial numeric string
    if (/^\d{5}(\.\d+)?$/.test(raw)) {
      const num = Number(raw);
      if (num > 20000 && num < 90000) {
        const dt = new Date(Math.round((num - 25569) * 86400000));
        if (!isNaN(dt.getTime())) return `${dt.getUTCFullYear()}-${_pad2Date(dt.getUTCMonth() + 1)}-${_pad2Date(dt.getUTCDate())}`;
      }
    }
    // ISO timestamp dengan Z atau offset zona waktu (konversi ke tanggal WITA Asia/Makassar GMT+8)
    if (/^\d{4}-\d{2}-\d{2}[T ].*(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
      const dtIso = new Date(raw);
      if (!isNaN(dtIso.getTime())) {
        return _witaYmdFromDate(dtIso);
      }
    }
    const isCalYmd = (yr, mo, dy) => {
      const c = new Date(Date.UTC(yr, mo - 1, dy));
      return c.getUTCFullYear() === yr && c.getUTCMonth() === mo - 1 && c.getUTCDate() === dy;
    };
    // Already YYYY-MM-DD (with optional time)
    let m = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) {
      const yr = Number(m[1]), mo = Number(m[2]), dy = Number(m[3]);
      if (yr >= 1900 && mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31 && isCalYmd(yr, mo, dy)) {
        return `${yr}-${_pad2Date(mo)}-${_pad2Date(dy)}`;
      }
    }
    // DD-MM-YYYY or DD/MM/YYYY or DD.MM.YYYY (format Indonesia standar & impor Excel)
    m = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:\s.*)?$/);
    if (m) {
      let dy = Number(m[1]), mo = Number(m[2]), yr = Number(m[3]);
      if (mo > 12 && dy <= 12) { const tmp = dy; dy = mo; mo = tmp; }
      if (yr >= 1900 && mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31 && isCalYmd(yr, mo, dy)) {
        return `${yr}-${_pad2Date(mo)}-${_pad2Date(dy)}`;
      }
    }
    // DD-MM-YY or DD/MM/YY
    m = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})$/);
    if (m) {
      let dy = Number(m[1]), mo = Number(m[2]);
      const yy = Number(m[3]);
      const wClock = _witaClock(new Date());
      const curYy = (wClock ? Number(wClock.year) : new Date().getFullYear()) % 100;
      const yr = yy <= (curYy + 15) ? (2000 + yy) : (1900 + yy);
      if (mo > 12 && dy <= 12) { const tmp = dy; dy = mo; mo = tmp; }
      if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31 && isCalYmd(yr, mo, dy)) {
        return `${yr}-${_pad2Date(mo)}-${_pad2Date(dy)}`;
      }
    }
    // MM/YYYY or MM-YYYY (ED bulan/tahun -> hari terakhir bulan tsb)
    m = raw.match(/^(\d{1,2})[-/.](\d{4})$/);
    if (m) {
      const mo = Number(m[1]), yr = Number(m[2]);
      if (yr >= 1900 && mo >= 1 && mo <= 12) {
        const lastDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
        return `${yr}-${_pad2Date(mo)}-${_pad2Date(lastDay)}`;
      }
    }
    // YYYY-MM (ED tahun-bulan -> hari terakhir bulan tsb)
    m = raw.match(/^(\d{4})[-/.](\d{1,2})$/);
    if (m) {
      const yr = Number(m[1]), mo = Number(m[2]);
      if (yr >= 1900 && mo >= 1 && mo <= 12) {
        const lastDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
        return `${yr}-${_pad2Date(mo)}-${_pad2Date(lastDay)}`;
      }
    }
    // DD Mon YYYY / DD-Mon-YYYY / Mon YYYY (ID or EN)
    m = raw.toLowerCase().match(/^(?:(\d{1,2})[\s\-/.]+)?([a-z]{3,9})[\s\-/.]+(\d{2,4})$/);
    if (m && _MONTH_NAME_MAP[m[2]]) {
      const mo = _MONTH_NAME_MAP[m[2]];
      const yr = m[3].length === 2 ? (2000 + Number(m[3])) : Number(m[3]);
      const dy = m[1] ? Number(m[1]) : new Date(Date.UTC(yr, mo, 0)).getUTCDate();
      if (yr >= 1900 && dy >= 1 && dy <= 31) {
        return `${yr}-${_pad2Date(mo)}-${_pad2Date(dy)}`;
      }
    }
    // Native fallback
    const parsed = new Date(raw);
    const wParsed = !isNaN(parsed.getTime()) ? _witaClock(parsed) : null;
    if (wParsed && Number(wParsed.year) >= 1970) {
      return wParsed.ymd;
    }
    return '';
  }

  function normalizeDateIso(val) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'string' || typeof val === 'number') {
      if (_NORM_DATE_CACHE.has(val)) return _NORM_DATE_CACHE.get(val);
      const isoRes = _normalizeDateIsoUncached(val);
      if (_NORM_DATE_CACHE.size > 4000) _NORM_DATE_CACHE.clear();
      _NORM_DATE_CACHE.set(val, isoRes);
      return isoRes;
    }
    return _normalizeDateIsoUncached(val);
  }

  function parseSplitPaymentParts(detailSplit, totalAmt) {
    const g = Math.max(0, Number(totalAmt || 0));
    const raw = (detailSplit && typeof detailSplit === 'object')
      ? JSON.stringify(detailSplit)
      : String(detailSplit || '').trim();
    let cashPart = -1;
    let nonCashPart = -1;
    let qrisPart = -1;
    let transferPart = -1;
    let nonCashLabel = 'QRIS';
    if (raw && raw[0] === '{') {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.tunai !== undefined && parsed.tunai !== null && parsed.tunai !== '') {
          const pt = Number(parsed.tunai);
          if (isFinite(pt)) cashPart = pt;
        }
        const qVal = (parsed && parsed.qris !== undefined && parsed.qris !== null && parsed.qris !== '') ? Number(parsed.qris) : NaN;
        const trVal = (parsed && parsed.transfer !== undefined && parsed.transfer !== null && parsed.transfer !== '') ? Number(parsed.transfer) : NaN;
        const ntVal = (parsed && parsed.non_tunai !== undefined && parsed.non_tunai !== null && parsed.non_tunai !== '') ? Number(parsed.non_tunai) : NaN;
        const cleanQ = (isFinite(qVal) && qVal > 0) ? qVal : 0;
        const cleanTr = (isFinite(trVal) && trVal > 0) ? trVal : 0;
        const sumSplitNon = cleanQ + cleanTr;
        const rawNon = (isFinite(ntVal) && (ntVal > 0 || sumSplitNon <= 0))
          ? ntVal
          : (sumSplitNon > 0 ? sumSplitNon : (isFinite(qVal) ? qVal : (isFinite(trVal) ? trVal : undefined)));
        if (parsed && rawNon !== undefined && rawNon !== null && rawNon !== '') {
          const pnt = Number(rawNon);
          if (isFinite(pnt)) {
            nonCashPart = pnt;
            if (cleanQ > 0 && cleanTr > 0) {
              qrisPart = cleanQ;
              transferPart = cleanTr;
              nonCashLabel = cleanTr >= cleanQ ? 'TRANSFER' : 'QRIS';
            } else if (cleanTr > 0 || /TRANSFER|EDC|BANK/i.test(String(parsed.metode_non_tunai || ''))) {
              nonCashLabel = 'TRANSFER';
              transferPart = pnt;
              qrisPart = 0;
            } else {
              qrisPart = pnt;
              transferPart = 0;
            }
          }
        }
      } catch (_) {}
    }
    if (cashPart < 0) {
      const mCash = raw.match(/Tunai\s*[:=]?\s*(?:Rp\.?\s*)?([\d.,]+)/i);
      if (mCash) cashPart = Number(String(mCash[1]).replace(/[^0-9]/g, '')) || 0;
    }
    if (nonCashPart < 0) {
      const mNon = raw.match(/(?:QRIS\/EDC|QRIS|EDC|Transfer|Bank)\s*[:=]?\s*(?:Rp\.?\s*)?([\d.,]+)/i);
      if (mNon) nonCashPart = Number(String(mNon[1]).replace(/[^0-9]/g, '')) || 0;
    }
    if (/EDC|TRANSFER|BANK/i.test(raw) && !/QRIS/i.test(raw) && !(qrisPart > 0 && transferPart > 0)) nonCashLabel = 'TRANSFER';
    if (cashPart < 0 && nonCashPart < 0) {
      cashPart = Math.round(g / 2);
      nonCashPart = Math.max(0, g - cashPart);
    } else if (cashPart < 0) {
      nonCashPart = Math.min(g, Math.max(0, nonCashPart));
      cashPart = Math.max(0, g - nonCashPart);
    } else {
      cashPart = Math.min(g, Math.max(0, cashPart));
      nonCashPart = Math.max(0, g - cashPart);
    }
    if (qrisPart >= 0 && transferPart >= 0 && qrisPart > 0 && transferPart > 0) {
      const rawTotal = qrisPart + transferPart;
      if (rawTotal !== nonCashPart) {
        qrisPart = rawTotal > 0 ? Math.min(nonCashPart, Math.round(nonCashPart * (qrisPart / rawTotal))) : 0;
        transferPart = Math.max(0, nonCashPart - qrisPart);
      }
    } else if (nonCashLabel === 'TRANSFER') {
      qrisPart = 0;
      transferPart = nonCashPart;
    } else {
      qrisPart = nonCashPart;
      transferPart = 0;
    }
    return { cashPart, qrisPart, transferPart, nonCashPart, nonCashLabel };
  }

  function daysUntil(dateStr, refDateStr) {
    if (!dateStr) return 9999;
    const todayIso = _getNowCache().iso || witaYmd(0);
    let nowTs = new Date(todayIso + 'T00:00:00+08:00').getTime();
    const refIso = refDateStr ? normalizeDateIso(refDateStr) : '';
    if (refIso) {
      const refMs = new Date(refIso + 'T00:00:00+08:00').getTime();
      if (!isNaN(refMs)) nowTs = refMs;
    }
    const isPrim = !refIso && (typeof dateStr === 'string' || typeof dateStr === 'number');
    if (isPrim) {
      if (_daysUntilNowTs !== nowTs) {
        _daysUntilNowTs = nowTs;
        _DAYS_UNTIL_CACHE.clear();
      }
      if (_DAYS_UNTIL_CACHE.has(dateStr)) return _DAYS_UNTIL_CACHE.get(dateStr);
    }
    const iso = normalizeDateIso(dateStr);
    let res = 9999;
    if (iso) {
      const ms = new Date(iso + 'T00:00:00+08:00').getTime() - nowTs;
      if (!isNaN(ms)) {
        res = Math.round(ms / 86400000);
        if (Object.is(res, -0) || res === 0) res = 0;
      }
    }
    if (isPrim) {
      if (_DAYS_UNTIL_CACHE.size > 4000) _DAYS_UNTIL_CACHE.clear();
      _DAYS_UNTIL_CACHE.set(dateStr, res);
    }
    return res;
  }

  function yearsOld(dateStr) {
    const iso = normalizeDateIso(dateStr);
    if (!iso) return null;
    const p = iso.split('-').map(Number);
    if (p.length !== 3 || !p[0] || !p[1] || !p[2]) return null;
    const nowP = localYmd(0).split('-').map(Number);
    let age = nowP[0] - p[0];
    if (nowP[1] < p[1] || (nowP[1] === p[1] && nowP[2] < p[2])) age--;
    return Math.max(0, age);
  }

  function bpomBadge(gol) {
    const g = String(gol || 'BEBAS').toUpperCase().trim();
    let cls = 'bpom-bebas';
    let label = g || 'BEBAS';
    if (g === 'KERAS') {
      cls = 'bpom-keras';
      label = 'KERAS (K)';
    } else if (g === 'TERBATAS' || g === 'BEBAS TERBATAS' || g === 'BEBAS_TERBATAS') {
      cls = 'bpom-terbatas';
      label = 'TERBATAS';
    } else if (g === 'PREKURSOR') {
      cls = 'bpom-prekursor';
      label = 'PREKURSOR';
    } else if (g === 'OOT') {
      cls = 'bpom-oot';
      label = 'OOT';
    } else if (g === 'PSIKOTROPIKA') {
      cls = 'bpom-psikotropika';
      label = 'PSIKOTROPIKA';
    } else if (g === 'NARKOTIKA') {
      cls = 'bpom-narkotika';
      label = 'NARKOTIKA';
    } else if (g === 'HERBAL' || g === 'SUPLEMEN') {
      cls = 'bg-emerald-50 text-emerald-700 border border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-700';
      label = 'HERBAL';
    } else if (g === 'ALKES') {
      cls = 'bg-cyan-50 text-cyan-700 border border-cyan-300 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-700';
      label = 'ALKES';
    }
    return `<span class="badge-bpom ${cls}">${esc(label)}</span>`;
  }

  /**
   * RBAC Guards ketat pada frontend (sejalan dengan enforcement di backend GAS)
   */
  function getRole() {
    return (AppState.user && AppState.user.role) || 'Kasir';
  }

  function getUserPermissions(userObj) {
    const u = userObj || AppState.user;
    const role = (u && u.role) || 'Kasir';
    if (role === 'Pemilik') return ALL_PERM_KEYS.slice();
    // Built-in APJ selalu memakai DEFAULT_ROLE_PERMS.APJ agar konsisten dengan backend sebelum override/custom_role.
    if (role === 'APJ') {
      return (DEFAULT_ROLE_PERMS.APJ || DEFAULT_ROLE_PERMS.Kasir).slice();
    }
    const map = AppState.rbacPermissions || {};
    const uid = u && u.id_user ? String(u.id_user) : '';
    const uname = u && u.username ? String(u.username).toLowerCase() : '';
    if (uid && Object.prototype.hasOwnProperty.call(map, uid) && Array.isArray(map[uid])) {
      return map[uid].slice();
    }
    if (uname && Object.prototype.hasOwnProperty.call(map, uname) && Array.isArray(map[uname])) {
      return map[uname].slice();
    }
    if (u && Object.prototype.hasOwnProperty.call(u, 'hak_akses') && Array.isArray(u.hak_akses)) {
      return u.hak_akses.slice();
    }
    // v18.139: ons_custom_roles & ons_role_perms_overrides adalah pengaturan global toko yang disinkronkan via boot
    // (store_profile.config_json → AppState.storeSettings). Utamakan data tersinkron dari boot agar override lokal usang tidak menang.
    try {
      const cfgSync = AppState && AppState.storeSettings;
      const customRoles = (cfgSync && Array.isArray(cfgSync.custom_roles))
        ? cfgSync.custom_roles
        : JSON.parse(_readStoreLsOrPreview('ons_custom_roles') || 'null');
      const roleMatchName = String((u && u.custom_role) || (!['Pemilik', 'APJ', 'Kasir'].includes(role) ? role : '')).trim().toLowerCase();
      if (Array.isArray(customRoles) && roleMatchName) {
        const cr = customRoles.find((x) => x && String(x.name || x.nama || '').trim().toLowerCase() === roleMatchName);
        const crPerms = cr && (Array.isArray(cr.perms) ? cr.perms : (Array.isArray(cr.permissions) ? cr.permissions : null));
        if (Array.isArray(crPerms)) {
          return crPerms.slice();
        }
      }
      const ovr = (cfgSync && cfgSync.role_perms_overrides && typeof cfgSync.role_perms_overrides === 'object')
        ? cfgSync.role_perms_overrides
        : JSON.parse(_readStoreLsOrPreview('ons_role_perms_overrides') || 'null');
      const roleKey = String(role || '').toLowerCase() === 'pemilik' ? 'admin' : 'cashier';
      if (ovr && typeof ovr === 'object' && Array.isArray(ovr[roleKey])) {
        return ovr[roleKey].slice();
      }
    } catch (_) {}
    return (DEFAULT_ROLE_PERMS[role] || DEFAULT_ROLE_PERMS.Kasir).slice();
  }

  function canAccessView(viewId) {
    if (viewId === 'mobile-preview') return false;
    const r = getRole();
    if (r === 'Pemilik') return true;
    const perms = getUserPermissions(AppState.user);
    const hasMod = (m) => perms.includes(m) || perms.some((p) => String(p).startsWith(m + ':'));
    if (viewId === 'billing') return canSeeFinancialCost() && (r === 'Pemilik' || hasMod('billing'));
    if (viewId === 'doc-engine') return canSeeFinancialCost();
    if (viewId === 'tutup-shift') return canAccessSubTab('pos', 'tutup-shift');
    if (viewId === 'konsinyasi') return hasMod('konsinyasi') || perms.some((p) => String(p).startsWith('faktur:konsinyasi'));
    if (viewId === 'faktur') {
      return perms.includes('faktur') || hasMod('defecta') || perms.some((p) => String(p).startsWith('faktur:') && !String(p).startsWith('faktur:konsinyasi'));
    }
    if (viewId === 'defecta') return hasMod('defecta') || canAccessView('faktur');
    if (viewId === 'eresep-prb') return hasMod('klinis') || hasMod('obat');
    if (viewId === 'kontak') return hasMod('kontak') || hasMod('obat') || hasMod('pos');
    return hasMod(viewId);
  }

  function canAccessSubTab(viewId, subTab) {
    const r = getRole();
    if (r === 'Pemilik') return true;
    const perms = getUserPermissions(AppState.user);
    const hasMod = (m) => perms.includes(m) || perms.some((p) => String(p).startsWith(m + ':'));
    const compound = `${viewId}:${subTab}`;
    if (viewId === 'billing') return canSeeFinancialCost() && (r === 'Pemilik' || hasMod('billing'));
    if (viewId === 'doc-engine') return canSeeFinancialCost();
    if (viewId === 'eresep-prb') return hasMod('klinis') || hasMod('obat');
    if (compound === 'pos:tutup-shift') {
      return perms.includes('pos:tutup-shift') || perms.includes('tutup-shift') || perms.includes('pos');
    }
    if (compound === 'gudang:opname' || compound === 'gudang:penyesuaian' || compound === 'gudang:transfer' || compound === 'settings:audit') {
      return perms.includes(compound);
    }
    if (viewId === 'users') {
      return perms.includes('users') || perms.includes(compound);
    }
    if (viewId === 'konsinyasi') {
      return perms.includes('konsinyasi') || perms.includes(compound) || perms.includes('faktur:konsinyasi-' + subTab);
    }
    if (viewId === 'faktur') {
      if (subTab === 'retur') return perms.includes('faktur') || perms.includes('faktur:retur');
      if (perms.includes('faktur') || perms.includes('defecta') || perms.includes(compound)) return true;
      if (subTab === 'sp') return perms.includes('defecta:sp') || perms.includes('faktur:sp');
      if (subTab === 'faktur' || subTab === 'daftar' || subTab === 'input') return perms.includes('faktur:daftar') || perms.includes('faktur:faktur') || perms.includes('faktur:input');
      if (subTab === 'rencana' || subTab === 'defecta') return perms.includes('faktur:rencana') || perms.includes('defecta:order');
      return false;
    }
    if (compound === 'kontak:supplier' || compound === 'obat:supplier') {
      if (perms.includes('obat:supplier') || perms.includes('kontak:supplier')) return true;
      return canSeeFinancialCost() && (perms.includes('kontak') || perms.includes('obat'));
    }
    if (viewId === 'kontak') {
      if (perms.includes('kontak') || perms.includes(compound) || perms.includes('obat:' + subTab) || perms.includes('obat')) return true;
      return subTab === 'pelanggan' && (perms.includes('pos') || perms.includes('pos:kasir') || perms.includes('pos:riwayat'));
    }
    if (viewId === 'gudang') {
      return perms.includes('gudang') || perms.includes(compound) || ((subTab === 'batch' || subTab === 'coldchain') && perms.includes('gudang:daftar'));
    }
    if (viewId === 'obat') {
      if (subTab === 'dokter') {
        return perms.includes('obat') || perms.includes('obat:dokter') || perms.includes('kontak:dokter');
      }
      if (subTab === 'pelanggan' || subTab === 'sales') {
        return perms.includes('obat') || perms.includes(compound) || perms.includes('kontak:' + subTab);
      }
      return perms.includes('obat') || perms.includes(compound) || (subTab === 'obat' && perms.includes('obat:obat'));
    }
    if (viewId === 'finance') {
      return perms.includes('finance') || perms.includes(compound);
    }
    if (viewId === 'sipnap') {
      return perms.includes('sipnap') || perms.includes(compound) || (subTab === 'deadstock' && perms.includes('sipnap:persediaan'));
    }
    if (viewId === 'settings') {
      return perms.includes('settings') || perms.includes(compound);
    }
    if (viewId === 'dashboard' && subTab === 'pembelian') {
      return canSeeFinancialCost() && (perms.includes('dashboard') || perms.includes(compound));
    }
    if (viewId === 'dashboard' || viewId === 'pos' || viewId === 'analisis') {
      return perms.includes(viewId) || perms.includes(compound);
    }
    if (viewId === 'klinis') {
      return perms.includes('klinis') || perms.includes('klinis:soap') || perms.includes(compound);
    }
    if (viewId === 'pemeriksaan') {
      return perms.includes('pemeriksaan') || perms.includes('pemeriksaan:semua') || perms.includes(compound);
    }
    if (viewId === 'crm-wa') {
      return perms.includes('crm-wa') || perms.includes('crm-wa:kontak') || perms.includes(compound);
    }
    return perms.includes(viewId) || perms.includes(compound);
  }

  function getAuditSystem() {
    const curBranch = AppState.cabangId || 'ONS-01';
    const def = defaultAuditSystem(curBranch);
    let cur = AppState.auditSystem && typeof AppState.auditSystem === 'object' ? AppState.auditSystem : null;
    if (cur && cur.cabang_id && String(cur.cabang_id) !== String(curBranch)) {
      cur = null;
      try {
        const rawBr = _readStoreLsOrPreview(AUDIT_SYS_KEY + '_' + curBranch);
        if (rawBr) {
          const parsedBr = JSON.parse(rawBr);
          if (parsedBr && typeof parsedBr === 'object') cur = parsedBr;
        }
      } catch (e) {}
    }
    if (!cur) cur = def;
    const staff = Array.isArray(AppState.staffDirectory) ? AppState.staffDirectory : [];
    const apjUser = staff.find((u) => u.role === 'APJ' && String(u.status_aktif || 'AKTIF') === 'AKTIF') || staff.find((u) => u.role === 'APJ');
    const kasirUser = staff.find((u) => u.role === 'Kasir' && String(u.status_aktif || 'AKTIF') === 'AKTIF') || staff.find((u) => u.role === 'Kasir');
    const apjNama = cur.apj_nama || (apjUser && apjUser.nama_lengkap) || def.apj_nama;
    const apjSipa = cur.apj_sipa || (apjUser && apjUser.no_sipa) || def.apj_sipa;
    const kasirNama = cur.kasir_nama || (kasirUser && kasirUser.nama_lengkap) || def.kasir_nama;
    return Object.assign({}, def, cur, {
      apj_user_id: cur.apj_user_id || (apjUser && apjUser.id_user) || def.apj_user_id,
      apj_nama: apjNama,
      apj_sipa: apjSipa,
      kasir_user_id: cur.kasir_user_id || (kasirUser && kasirUser.id_user) || def.kasir_user_id,
      kasir_nama: kasirNama,
      items: Array.isArray(cur.items) && cur.items.length ? cur.items : def.items
    });
  }

  function setAuditSystem(nextObj) {
    const curBranch = AppState.cabangId || 'ONS-01';
    const nextBranch = (nextObj && nextObj.cabang_id) ? String(nextObj.cabang_id) : curBranch;
    const base = (AppState.auditSystem && AppState.auditSystem.cabang_id && String(AppState.auditSystem.cabang_id) !== nextBranch)
      ? {}
      : (AppState.auditSystem || {});
    const merged = Object.assign({}, defaultAuditSystem(nextBranch), base, nextObj || {}, { cabang_id: nextBranch });
    AppState.auditSystem = merged;
    if (AppState && AppState._isLocalBackupPreview) {
      if (AppState._previewBackupStorage && typeof AppState._previewBackupStorage === 'object') {
        try {
          const rawMerged = JSON.stringify(merged);
          AppState._previewBackupStorage[AUDIT_SYS_KEY] = rawMerged;
          AppState._previewBackupStorage[AUDIT_SYS_KEY + '_' + nextBranch] = rawMerged;
        } catch (_) {}
      }
      return merged;
    }
    try {
      localStorage.setItem(AUDIT_SYS_KEY, JSON.stringify(merged));
      localStorage.setItem(AUDIT_SYS_KEY + '_' + nextBranch, JSON.stringify(merged));
    } catch (e) {}
    return merged;
  }

  function isSpWaitingStatus(spOrStatus) {
    const raw = (spOrStatus && typeof spOrStatus === 'object') ? spOrStatus.status_sp : spOrStatus;
    const stUp = String(raw || '').trim().toUpperCase();
    return stUp === '' || stUp === 'MENUNGGU_BARANG' || stUp === 'TERBIT' || stUp === 'DIKIRIM_PBF';
  }

  function canEditMasterObat() {
    if (canSeeFinancialCost()) return true;
    const perms = getUserPermissions(AppState.user);
    return perms.includes('obat') || perms.includes('obat:obat');
  }

  function canEditMasterDokter() {
    if (canSeeFinancialCost()) return true;
    const perms = getUserPermissions(AppState.user);
    return perms.includes('obat') || perms.includes('obat:dokter') || perms.includes('kontak:dokter');
  }

  function canEditSupplierPbf() {
    if (canSeeFinancialCost()) return true;
    const perms = getUserPermissions(AppState.user);
    return perms.includes('obat:supplier') || perms.includes('kontak:supplier') || perms.includes('faktur:pbf') || perms.includes('faktur');
  }

  function canEditMasterSales() {
    const r = getRole();
    if (r === 'Pemilik') return true;
    if (r !== 'APJ') return false;
    const api = (typeof global !== 'undefined' && global.ONSApi) ? global.ONSApi : (typeof window !== 'undefined' ? window.ONSApi : null);
    const ses = (api && typeof api.getSession === 'function') ? api.getSession() : null;
    const defBr = String((typeof global !== 'undefined' && global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const curCab = String((AppState && AppState.cabangId) || (ses && ses.cabang_id) || defBr).trim() || defBr;
    return curCab === defBr;
  }

  function canSeeFinancialCost() {
    const r = getRole();
    return r === 'Pemilik' || r === 'APJ';
  }

  function canOverridePosPrice() {
    const r = getRole();
    if (r === 'Pemilik' || r === 'APJ') return true;
    const cfg = getStoreSettings();
    return Boolean(cfg && cfg.cegah_ubah_harga_non_admin === false);
  }

  function isMultiBranchEnabled() {
    if (AppState.multiCabangAktif) return true;
    const cmp = AppState.branchStockCompare;
    if (cmp && Array.isArray(cmp.branches) && cmp.branches.length > 1) return true;
    if (Array.isArray(AppState.mutasiCabang) && AppState.mutasiCabang.length > 0) return true;
    return false;
  }

  function getActiveBranches() {
    const set = new Set(['ONS-01']);
    if (isMultiBranchEnabled()) {
      const cmp = AppState.branchStockCompare;
      if (cmp && Array.isArray(cmp.branches) && cmp.branches.length) {
        cmp.branches.forEach((b) => { if (b) set.add(String(b).trim()); });
      }
      (AppState.branchesList || []).forEach((b) => { if (b) set.add(String(b).trim()); });
      if (set.size < 2) set.add('ONS-02');
    }
    return Array.from(set);
  }

  function getBranchLabel(cabId) {
    const id = String(cabId || 'ONS-01').trim() || 'ONS-01';
    const prof = getStoreProfile();
    if (id === 'ONS-01') {
      return prof.nama_usaha ? `${prof.nama_usaha} (Utama)` : 'Outlet Utama (SIA)';
    }
    return `Cabang ${id}`;
  }

  function setMultiBranchMode(enabled, branchCodes) {
    if (AppState && AppState._isLocalBackupPreview) {
      return { multi_cabang: Boolean(AppState.multiCabangAktif), branches: getActiveBranches(), blockedPreview: true };
    }
    const on = !!enabled;
    AppState.multiCabangAktif = on;
    try { localStorage.setItem(MULTI_BRANCH_KEY, on ? '1' : '0'); } catch (e) {}
    if (on) {
      const nextList = Array.isArray(branchCodes) && branchCodes.length
        ? Array.from(new Set(['ONS-01'].concat(branchCodes.map((x) => String(x || '').trim()).filter(Boolean))))
        : ['ONS-01', 'ONS-02'];
      AppState.branchesList = nextList;
      try { localStorage.setItem(EXTRA_BRANCHES_KEY, JSON.stringify(nextList)); } catch (e) {}
    } else {
      AppState.branchesList = ['ONS-01'];
      AppState.cabangId = 'ONS-01';
      try { localStorage.setItem(EXTRA_BRANCHES_KEY, JSON.stringify(['ONS-01'])); } catch (e) {}
      try {
        if (global.ONSApi && typeof global.ONSApi.getSession === 'function') {
          const curSes = global.ONSApi.getSession();
          if (curSes && curSes.cabang_id !== 'ONS-01') {
            curSes.cabang_id = 'ONS-01';
            global.ONSApi.setSession(curSes);
          }
        }
      } catch (e) {}
    }
    invalidateStockIndex();
    return { multi_cabang: on, branches: getActiveBranches() };
  }

  /**
   * Kalkulator Stok FEFO Total & Layak Jual (Belum Kadaluarsa) per ID Obat
   * O(1) Lookup Indexer (disegarkan otomatis per frame / mutasi data)
   */
  let _batchIdx = { arr: null, len: -1, mLen: -1, br: '', day: '', dirty: true, ts: 0, version: 0, byId: new Map() };

  function invalidateStockIndex() {
    _batchIdx.dirty = true;
    _batchIdx.arr = null;
    _batchIdx.version = (_batchIdx.version || 0) + 1;
    if (AppState) {
      AppState._stockVersion = _batchIdx.version;
      AppState._obatVersion = (Number(AppState._obatVersion || 0) + 1);
    }
  }

  function _getBatchIndex() {
    const nc = _getNowCache();
    const arr = AppState.stokBatch || [];
    const mList = AppState.masterObat || [];
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim();
    const br = AppState.cabangId || defBr;
    const isAllBranch = String(br).toUpperCase() === 'ALL';
    const isDefaultBranch = !isAllBranch && String(br).trim() === defBr;
    if (
      !_batchIdx.dirty &&
      _batchIdx.arr === arr &&
      _batchIdx.len === arr.length &&
      _batchIdx.mLen === mList.length &&
      _batchIdx.br === br &&
      _batchIdx.day === nc.iso &&
      (Date.now() - _batchIdx.ts) <= 60000
    ) {
      return _batchIdx.byId;
    }
    const map = new Map();
    // v18.139: catat obat yang punya baris batch APA PUN statusnya (AKTIF/HABIS/KARANTINA/RECALL/EXPIRED/DIBATALKAN)
    // di cabang aktif — obat seperti ini TIDAK boleh diberi batch sintetis BT-INIT (stok karantina tidak boleh "hidup lagi").
    const anyBatchRowIds = new Set();
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      if (!b || b.id_obat == null) continue;
      if (!isAllBranch && b.cabang_id && String(b.cabang_id).trim() !== String(br).trim()) continue;
      anyBatchRowIds.add(String(b.id_obat).trim());
      if (String(b.status_batch || 'AKTIF').trim().toUpperCase() !== 'AKTIF') continue;
      const bId = String(b.id_obat).trim();
      b.id_obat = bId;
      let ent = map.get(bId);
      if (!ent) {
        ent = { totalStok: 0, sellableStok: 0, nearestEd: null, nearestSellable: null, sellableBatches: [] };
        map.set(bId, ent);
      }
      const qty = Number(b.qty_sisa || 0);
      ent.totalStok += qty;
      if (qty > 0) {
        const iso = normalizeDateIso(b.tgl_kadaluarsa);
        const cmpEd = iso || '9999-12-31';
        if (!ent.nearestEd || cmpEd < ent._nearEdCmp) {
          ent.nearestEd = b;
          ent._nearEdCmp = cmpEd;
        }
        if (!iso || iso >= nc.iso) {
          ent.sellableStok += qty;
          ent.sellableBatches.push(b);
          if (!ent.nearestSellable || cmpEd < ent._nearSellCmp) {
            ent.nearestSellable = b;
            ent._nearSellCmp = cmpEd;
          }
        }
      }
    }

    // Fallback: Sinkronisasi produk katalog master obat yang belum memiliki record batch terpisah (contoh impor dari Excel)
    // Hanya berlaku pada cabang default (DEFAULT_BRANCH / ONS-01) agar cabang sekunder tanpa batch tidak mendapat stok hantu.
    const defaultFutureEd = witaYmd(730);
    for (let i = 0; isDefaultBranch && i < mList.length; i++) {
      const o = mList[i];
      if (!o || o.id_obat == null) continue;
      const oId = String(o.id_obat).trim();
      o.id_obat = oId;
      if (anyBatchRowIds.has(oId)) continue;
      const mStok = Number(o.stok !== undefined ? o.stok : (o.stok_akhir !== undefined ? o.stok_akhir : (o.stok_total || 0)));
      if (mStok <= 0) continue;
      let ent = map.get(oId);
      const oEdIso = normalizeDateIso(o.tgl_kadaluarsa);
      const safeEd = (oEdIso && oEdIso >= nc.iso) ? oEdIso : defaultFutureEd;
      if (!ent) {
        const synthBatch = {
          id_batch: 'BT-INIT-' + oId,
          id_obat: oId,
          cabang_id: br,
          no_batch: o.no_batch || 'BATCH-AWAL',
          tgl_kadaluarsa: safeEd,
          qty_sisa: mStok,
          status_batch: 'AKTIF',
          hpp_beli: Number(o.hpp_avg || o.hpp_terakhir || 0)
        };
        map.set(oId, {
          totalStok: mStok,
          sellableStok: mStok,
          nearestEd: synthBatch,
          nearestSellable: synthBatch,
          sellableBatches: [synthBatch],
          isSynthetic: true
        });
      }
    }

    _batchIdx = { arr, len: arr.length, mLen: mList.length, br, day: nc.iso, dirty: false, ts: Date.now(), version: _batchIdx.version || 0, byId: map };
    return map;
  }

  function isBatchExpired(tglEd) {
    const iso = normalizeDateIso(tglEd);
    if (!iso) return false;
    return iso < _getNowCache().iso;
  }

  function _isActiveBranchBatch(b, branchOverride) {
    const br = branchOverride || AppState.cabangId || 'ONS-01';
    if (String(br).toUpperCase() === 'ALL') return true;
    return !b.cabang_id || String(b.cabang_id) === String(br);
  }

  function getTotalStok(idObat) {
    if (idObat == null || idObat === '') return 0;
    const ent = _getBatchIndex().get(String(idObat).trim());
    return ent ? ent.totalStok : 0;
  }

  function getSellableStok(idObat) {
    if (idObat == null || idObat === '') return 0;
    const ent = _getBatchIndex().get(String(idObat).trim());
    return ent ? ent.sellableStok : 0;
  }

  /**
   * Menghitung total kuantitas (satuan dasar) suatu obat yang sedang ditahan
   * di seluruh antrean keranjang POS lain selain excludeCartIdx.
   */
  function getReservedOtherCartsQty(idObat, excludeCartIdx) {
    if (idObat == null || idObat === '') return 0;
    const targetId = String(idObat).trim();
    const carts = (AppState && Array.isArray(AppState.carts)) ? AppState.carts : [];
    let skipCartRef = null;
    let skipIdx = -1;
    if (excludeCartIdx === undefined) {
      skipIdx = Number.isFinite(Number(AppState && AppState.activeCartIdx)) ? Number(AppState.activeCartIdx) : 0;
    } else if (excludeCartIdx !== null) {
      if (typeof excludeCartIdx === 'object') {
        skipCartRef = excludeCartIdx;
        skipIdx = carts.indexOf(excludeCartIdx);
      } else {
        const parsed = Number(excludeCartIdx);
        if (Number.isFinite(parsed)) skipIdx = parsed;
      }
    }
    let total = 0;
    for (let ci = 0; ci < carts.length; ci++) {
      const c = carts[ci];
      if (!c) continue;
      if (skipCartRef && c === skipCartRef) continue;
      if (skipIdx >= 0 && ci === skipIdx) continue;
      const items = Array.isArray(c.items) ? c.items : [];
      for (let ii = 0; ii < items.length; ii++) {
        const it = items[ii];
        if (!it) continue;
        if (it.id_obat != null && String(it.id_obat).trim() === targetId) {
          const fak = Math.max(1, Number(it.unitFactor || it.faktor_konversi || 1));
          const q = Math.max(0, Number(it.qty || 0));
          total += q * fak;
          continue;
        }
        const ingList = Array.isArray(it.ingredients)
          ? it.ingredients
          : (Array.isArray(it.komposisi)
            ? it.komposisi
            : (it.racikan && Array.isArray(it.racikan.ingredients) ? it.racikan.ingredients : null));
        if (ingList) {
          for (let ri = 0; ri < ingList.length; ri++) {
            const ing = ingList[ri];
            if (!ing || ing.id_obat == null || String(ing.id_obat).trim() !== targetId) continue;
            const rawIngQty = ing.qty_base !== undefined && ing.qty_base !== null
              ? ing.qty_base
              : (ing.qty_total !== undefined && ing.qty_total !== null
                ? ing.qty_total
                : (ing.qtyBulat !== undefined && ing.qtyBulat !== null ? ing.qtyBulat : ing.qty));
            if (rawIngQty !== undefined && rawIngQty !== null) {
              const iFak = Math.max(1, Number(ing.unitFactor || ing.faktor_konversi || 1));
              total += Math.max(0, Number(rawIngQty || 0)) * iFak;
            } else if (ing.qty_per_bungkus !== undefined && ing.qty_per_bungkus !== null) {
              const bQty = Math.max(1, Number(it.qty || it.jumlahBungkus || 1));
              total += bQty * Math.max(0, Number(ing.qty_per_bungkus || 0));
            } else if (ing.dosis_mg !== undefined && ing.dosis_mg !== null) {
              const bQty = Math.max(1, Number(it.qty || it.jumlahBungkus || 1));
              const dMg = Math.max(0.1, Number(ing.dosis_mg || 1));
              const kMg = Math.max(0.1, Number(ing.kekuatan_mg || 1));
              total += Math.max(1, Math.ceil((bQty * dMg) / kMg));
            }
          }
        }
      }
    }
    return total;
  }

  function getAvailableSellableStokForCart(idObat, cartIdx) {
    const rawSell = getSellableStok(idObat);
    const otherCartsQty = getReservedOtherCartsQty(idObat, cartIdx);
    return Math.max(0, rawSell - otherCartsQty);
  }

  function getNearestEdBatch(idObat) {
    if (idObat == null || idObat === '') return null;
    const ent = _getBatchIndex().get(String(idObat).trim());
    return ent ? ent.nearestEd : null;
  }

  function getNearestSellableBatch(idObat) {
    if (idObat == null || idObat === '') return null;
    const ent = _getBatchIndex().get(String(idObat).trim());
    return ent ? ent.nearestSellable : null;
  }

  /**
   * Menghitung estimasi total HPP berdasarkan alokasi FEFO multi-batch untuk kebutuhan qty satuan dasar.
   * Hanya memakai HPP batch terdekat / katalog untuk sisa kebutuhan yang belum tercukupi oleh stok batch layak jual.
   */
  function estimateFefoCost(idObat, baseQtyNeeded) {
    const qtyNeed = Math.max(0, Number(baseQtyNeeded || 0));
    if (idObat == null || idObat === '' || qtyNeed <= 0) return 0;
    const ob = getObatById(idObat);
    const catalogHpp = Math.max(0, Number((ob && (ob.hpp_avg || ob.hpp_terakhir)) || 0));
    const ent = _getBatchIndex().get(String(idObat).trim());
    const batches = (ent && Array.isArray(ent.sellableBatches) ? ent.sellableBatches : []).slice().sort((a, b) => {
      const ea = normalizeDateIso(a.tgl_kadaluarsa) || '9999-12-31';
      const eb = normalizeDateIso(b.tgl_kadaluarsa) || '9999-12-31';
      if (ea < eb) return -1;
      if (ea > eb) return 1;
      return String(a.id_batch || '').localeCompare(String(b.id_batch || ''));
    });
    let rem = qtyNeed;
    let totalCost = 0;
    for (let i = 0; i < batches.length && rem > 0; i++) {
      const b = batches[i];
      const avail = Math.max(0, Number(b && b.qty_sisa || 0));
      if (avail <= 0) continue;
      const take = Math.min(rem, avail);
      const hppUnit = Math.max(0, Number(b.hpp_beli || b.hpp_batch || catalogHpp || 0));
      totalCost += take * hppUnit;
      rem -= take;
    }
    if (rem > 0) {
      const nb = ent && ent.nearestSellable;
      const remHpp = Math.max(0, Number((nb && (nb.hpp_beli || nb.hpp_batch)) || catalogHpp || 0));
      totalCost += rem * remHpp;
    }
    return totalCost;
  }

  let _obatMapCache = { arr: null, len: -1, ver: -1, map: new Map() };
  function getMasterObatMap() {
    const list = AppState.masterObat || [];
    const ver = Number(AppState._obatVersion || 0);
    if (_obatMapCache.arr === list && _obatMapCache.len === list.length && _obatMapCache.ver === ver) {
      return _obatMapCache.map;
    }
    const map = new Map();
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o && o.id_obat != null) {
        const sId = String(o.id_obat).trim();
        o.id_obat = sId;
        map.set(sId, o);
      }
    }
    _obatMapCache = { arr: list, len: list.length, ver, map };
    return map;
  }

  function getObatById(idObat) {
    if (idObat == null || idObat === '') return null;
    return getMasterObatMap().get(String(idObat).trim()) || null;
  }

  /**
   * Stok Minimal & Maksimal opsional:
   * Hanya mengembalikan angka jika diisi oleh pengguna (> 0). Jika kosong, kembalikan null
   * agar sistem tidak memaksa batas default 10 / 100.
   */
  function getStokMin(o) {
    if (!o) return null;
    const raw = (o.stok_min !== undefined && o.stok_min !== null && o.stok_min !== '')
      ? o.stok_min
      : ((o.stok_minimum !== undefined && o.stok_minimum !== null && o.stok_minimum !== '') ? o.stok_minimum : null);
    if (raw === null) return null;
    const n = Number(raw);
    return (isFinite(n) && n > 0) ? n : null;
  }

  function getStokMax(o) {
    if (!o) return null;
    const raw = (o.stok_max !== undefined && o.stok_max !== null && o.stok_max !== '') ? o.stok_max : null;
    if (raw === null) return null;
    const n = Number(raw);
    return (isFinite(n) && n > 0) ? n : null;
  }

  function isLowStock(o, stok) {
    const min = getStokMin(o);
    if (min === null) return false;
    const s = Number(stok !== undefined ? stok : getSellableStok(o && o.id_obat));
    return s > 0 && s <= min;
  }

  function isCriticalStock(o, stok) {
    const s = Number(stok !== undefined ? stok : getSellableStok(o && o.id_obat));
    if (s <= 0) return true;
    const min = getStokMin(o);
    return min !== null && s <= min;
  }

  function calcSuggestedOrderQty(o, stok) {
    const s = Math.max(0, Number(stok !== undefined ? stok : getSellableStok(o && o.id_obat)));
    const max = getStokMax(o);
    if (max !== null && max > s) return Math.max(1, max - s);
    const min = getStokMin(o);
    if (min !== null && min > s) return Math.max(1, min - s);
    return 1;
  }

  function getObatUnitOptions(o, extraSatuan, extraFaktor) {
    const opts = [];
    const seen = new Set();
    if (o && typeof o === 'object') {
      const sat1 = String(o.satuan_1 || o.satuan_dasar || 'Unit').trim() || 'Unit';
      const sat2 = String(o.satuan_2 || o.satuan_sedang || '').trim();
      const ras2 = sat2 ? Math.max(1, Number(o.rasio_2 || o.rasio_sedang || 1)) : 1;
      const sat3 = String(o.satuan_3 || o.satuan_besar || '').trim();
      const ras3 = sat3 ? Math.max(1, Number(o.rasio_3 || o.rasio_besar || 1)) : 1;
      opts.push({
        satuan: sat1,
        faktor: 1,
        tier: 'DASAR',
        baseSatuan: sat1,
        label: sat1 + ' (Dasar · 1)'
      });
      seen.add(sat1.toLowerCase());
      if (sat2 && !seen.has(sat2.toLowerCase())) {
        opts.push({
          satuan: sat2,
          faktor: ras2,
          tier: 'SEDANG',
          baseSatuan: sat1,
          label: sat2 + ' (' + ras2 + ' ' + sat1 + ')'
        });
        seen.add(sat2.toLowerCase());
      }
      if (sat3 && !seen.has(sat3.toLowerCase())) {
        opts.push({
          satuan: sat3,
          faktor: ras3,
          tier: 'BESAR',
          baseSatuan: sat1,
          label: sat3 + ' (' + ras3 + ' ' + sat1 + ')'
        });
        seen.add(sat3.toLowerCase());
      }
      const ex = String(extraSatuan || '').trim();
      if (ex && !seen.has(ex.toLowerCase())) {
        const exF = Math.max(1, Number(extraFaktor || 1));
        opts.push({
          satuan: ex,
          faktor: exF,
          tier: 'LEGACY',
          baseSatuan: sat1,
          label: exF > 1 ? (ex + ' (' + exF + ' ' + sat1 + ')') : ex
        });
        seen.add(ex.toLowerCase());
      }
      return opts;
    }
    const baseCustom = String(extraSatuan || 'Box').trim() || 'Box';
    const customF = Math.max(1, Number(extraFaktor || 1));
    [baseCustom, 'Box', 'Strip', 'Botol', 'Tablet', 'Kapsul', 'Tube', 'Ampul', 'Pack', 'Karton', 'Unit'].forEach((u, i) => {
      const k = u.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      const f = (i === 0) ? customF : 1;
      opts.push({
        satuan: u,
        faktor: f,
        tier: 'CUSTOM',
        baseSatuan: baseCustom,
        label: f > 1 ? (u + ' (×' + f + ')') : u
      });
    });
    return opts;
  }

  /**
   * Clinical Decision Support System (CDSS) Real-Time
   * Mengecek Alergi Pasien, DDI (Drug-Drug Interaction) & Golongan Keras/Prekursor/Narkotika
   */
  function checkCartCdss(cart) {
    const alerts = [];
    const member = AppState.members.find((m) => m.id_member === cart.id_member);
    const zatList = [];
    let needsApjPin = false;
    let betaLactamCount = 0;
    let nsaidCount = 0;

    cart.items.forEach((it) => {
      const obat = AppState.masterObat.find((o) => o.id_obat === it.id_obat);
      if (!obat) return;
      const zat = String(obat.zat_aktif || '').toLowerCase();
      zatList.push(zat);
      if (/amoxicillin|ampicillin|cefadroxil|cefixime|cefuroxime/.test(zat)) betaLactamCount++;
      if (/ibuprofen|mefenam|meloxicam|diclofenac|piroxicam|ketorolac/.test(zat)) nsaidCount++;

      const gol = String(obat.golongan_bpom || '').toUpperCase();
      if (gol === 'KERAS' || gol === 'NARKOTIKA' || gol === 'PSIKOTROPIKA' || gol === 'OOT' || gol === 'PREKURSOR') {
        needsApjPin = true;
      }

      if (member && member.alergi_list) {
        const alg = String(member.alergi_list).toLowerCase();
        if (alg.includes('penisilin') && (zat.includes('amoxicillin') || zat.includes('ampicillin'))) {
          alerts.push({ level: 'DANGER', msg: `BAHAYA ALERGI PENISILIN: Pasien ${member.nama_pasien} memiliki alergi Penisilin! Hindari ${obat.nama_dagang}. Gunakan substitusi non-beta-laktam.` });
          needsApjPin = true;
        } else if (alg.includes('penisilin') && (zat.includes('cefadroxil') || zat.includes('cefixime'))) {
          alerts.push({ level: 'WARN', msg: `REAKSI SILANG BETA-LAKTAM: Pasien ${member.nama_pasien} alergi Penisilin. Pantau tanda alergi pada pemberian Sefalosporin (${obat.nama_dagang}).` });
        }
        if (alg.includes('sulfa') && /sulfameth|cotrimox/.test(zat)) {
          alerts.push({ level: 'DANGER', msg: `BAHAYA ALERGI SULFA pada ${member.nama_pasien} untuk ${obat.nama_dagang}!` });
          needsApjPin = true;
        }
        if (/nsaid|aspirin/.test(alg) && /ibuprofen|mefenam|meloxicam|diclofenac/.test(zat)) {
          alerts.push({ level: 'DANGER', msg: `ALERGI NSAID/ASPIRIN terdeteksi pada ${member.nama_pasien} untuk ${obat.nama_dagang}!` });
          needsApjPin = true;
        }
      }

      const kondisi = member ? String(member.penyakit_kronis || '').toLowerCase() : '';
      if (kondisi) {
        if ((kondisi.includes('gastritis') || kondisi.includes('lambung') || kondisi.includes('gerd')) && /ibuprofen|mefenam|meloxicam|diclofenac/.test(zat)) {
          alerts.push({ level: 'WARN', msg: `PERINGATAN NSAID LAMBUNG: Pasien memiliki riwayat Gastritis/GERD. Wajib minum sesudah makan atau ganti ke Paracetamol.` });
        }
        if ((kondisi.includes('hipertensi') || kondisi.includes('jantung')) && zat.includes('pseudoephedrine')) {
          alerts.push({ level: 'DANGER', msg: `RISIKO KRISIS HIPERTENSI: ${obat.nama_dagang} mengandung Pseudoephedrine! Hati-hati pada pasien Hipertensi/Jantung ${member.nama_pasien}.` });
          needsApjPin = true;
        }
      }
    });

    const zatJoined = zatList.join(' | ');
    if (zatJoined.includes('warfarin') && /ibuprofen|mefenam|meloxicam|diclofenac|amoxicillin|sulfameth|ciprofloxacin/.test(zatJoined)) {
      alerts.push({ level: 'DANGER', msg: `INTERAKSI OBAT MAYOR (DDI): Warfarin + NSAID/Antibiotik meningkatkan risiko perdarahan serius (INR meningkat). Wajib verifikasi APJ!` });
      needsApjPin = true;
    }
    if (/simvastatin|atorvastatin/.test(zatJoined) && zatJoined.includes('amlodipine')) {
      alerts.push({ level: 'WARN', msg: `INTERAKSI MODERAT (FDA Limit): Amlodipine meningkatkan kadar Simvastatin. Batasi dosis Simvastatin maksimal 20 mg/hari.` });
    }
    if (/ciprofloxacin|levofloxacin|tetracycline|doxycycline/.test(zatJoined) && /antasida|aluminium|magnesium|zinc|ferro|kalsium/.test(zatJoined)) {
      alerts.push({ level: 'WARN', msg: `INTERAKSI ABSORPSI KHELASI: Beri jeda minimal 2-4 jam antara Antibiotik Kuinolon/Tetrasiklin dengan Antasida/Zat Besi/Zinc.` });
    }
    if (/captopril|lisinopril|valsartan|candesartan|ramipril/.test(zatJoined) && /ibuprofen|mefenam|meloxicam|diclofenac/.test(zatJoined)) {
      alerts.push({ level: 'WARN', msg: `INTERAKSI ANTIHIPERTENSI + NSAID: NSAID menurunkan efek ACEi/ARB & membebani fungsi ginjal pada pemakaian rutin.` });
    }
    if (betaLactamCount > 1) {
      alerts.push({ level: 'WARN', msg: `DUPLIKASI TERAPI ANTIBIOTIK: Terdapat ${betaLactamCount} jenis Beta-Laktam bersamaan di keranjang.` });
    }
    if (nsaidCount > 1) {
      alerts.push({ level: 'WARN', msg: `DUPLIKASI TERAPI NSAID: Hindari kombinasi >1 obat NSAID bersamaan (risiko perdarahan GI).` });
    }

    return { alerts, needsApjPin, member };
  }

  /**
   * Subtle Audio & Haptic Feedback Suite (v18.47.0)
   * Menggunakan Web Audio API synthesizer murni (tanpa file audio eksternal) dan navigator.vibrate
   */
  const Feedback = (() => {
    let _audioCtx = null;
    let _soundEnabled = typeof localStorage !== 'undefined' ? (localStorage.getItem('ons_feedback_sound') !== '0') : true;
    let _hapticEnabled = typeof localStorage !== 'undefined' ? (localStorage.getItem('ons_feedback_haptic') !== '0') : true;

    function getAudioCtx() {
      if (!_audioCtx) {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (AC) _audioCtx = new AC();
      }
      if (_audioCtx && _audioCtx.state === 'suspended') {
        _audioCtx.resume().catch(() => {});
      }
      return _audioCtx;
    }

    function isSoundEnabled() { return _soundEnabled; }
    function isHapticEnabled() { return _hapticEnabled; }

    function setSoundEnabled(val) {
      _soundEnabled = Boolean(val);
      try { localStorage.setItem('ons_feedback_sound', _soundEnabled ? '1' : '0'); } catch (e) {}
    }

    function setHapticEnabled(val) {
      _hapticEnabled = Boolean(val);
      try { localStorage.setItem('ons_feedback_haptic', _hapticEnabled ? '1' : '0'); } catch (e) {}
    }

    function toggleSound() {
      setSoundEnabled(!_soundEnabled);
      return _soundEnabled;
    }

    function toggleHaptic() {
      setHapticEnabled(!_hapticEnabled);
      return _hapticEnabled;
    }

    function vibrate(pattern) {
      if (!_hapticEnabled) return;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(pattern); } catch (e) {}
      }
    }

    function play(event = 'click') {
      const ev = String(event || 'click').toLowerCase().trim();

      // Haptic Pattern on Mobile
      if (_hapticEnabled) {
        if (ev === 'scan') vibrate(50);
        else if (ev === 'add' || ev === 'cart') vibrate(40);
        else if (ev === 'success' || ev === 'pay' || ev === 'checkout') vibrate([40, 50, 80]);
        else if (ev === 'error' || ev === 'err' || ev === 'warn') vibrate([80, 50, 80]);
        else if (ev === 'key' || ev === 'click') vibrate(15);
      }

      // Audio Synthesis via Web Audio API
      if (!_soundEnabled) return;
      try {
        const ctx = getAudioCtx();
        if (!ctx) return;
        const now = ctx.currentTime;

        if (ev === 'scan') {
          // Crisp 880Hz (A5) barcode beep 70ms
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(880, now);
          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.08);
        } else if (ev === 'add' || ev === 'cart') {
          // Soft rising chime: 523Hz (C5) -> 659Hz (E5)
          const osc1 = ctx.createOscillator();
          const gain1 = ctx.createGain();
          osc1.type = 'sine';
          osc1.frequency.setValueAtTime(523.25, now);
          gain1.gain.setValueAtTime(0.05, now);
          gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
          osc1.connect(gain1);
          gain1.connect(ctx.destination);
          osc1.start(now);
          osc1.stop(now + 0.065);

          const osc2 = ctx.createOscillator();
          const gain2 = ctx.createGain();
          osc2.type = 'sine';
          osc2.frequency.setValueAtTime(659.25, now + 0.04);
          gain2.gain.setValueAtTime(0.06, now + 0.04);
          gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          osc2.connect(gain2);
          gain2.connect(ctx.destination);
          osc2.start(now + 0.04);
          osc2.stop(now + 0.13);
        } else if (ev === 'success' || ev === 'pay' || ev === 'checkout') {
          // Pleasant success major triad chord: C5 (523), E5 (659), G5 (784)
          [523.25, 659.25, 783.99].forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + idx * 0.04);
            gain.gain.setValueAtTime(0.05, now + idx * 0.04);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + idx * 0.04);
            osc.stop(now + 0.3);
          });
        } else if (ev === 'error' || ev === 'err' || ev === 'warn') {
          // Subtle warm low thud (220Hz triangle wave)
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(220, now);
          gain.gain.setValueAtTime(0.07, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.16);
        } else if (ev === 'key' || ev === 'click') {
          // Tactile micro-click 1200Hz 15ms
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(1200, now);
          gain.gain.setValueAtTime(0.02, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.022);
        }
      } catch (e) {}
    }

    return {
      play,
      vibrate,
      isSoundEnabled,
      isHapticEnabled,
      setSoundEnabled,
      setHapticEnabled,
      toggleSound,
      toggleHaptic
    };
  })();

  global.playFeedback = Feedback.play;
  global.ONSFeedback = Feedback;

  /**
   * Progressive Toast Notification & Undo Suite (v18.46.0)
   * Dilengkapi countdown progress bar visual, auto-dismiss pausable on hover, tone gradient, dan tombol Undo instan.
   */
  function showToast(msg, type = 'info', duration = 4000, undoOpts = null) {
    if (typeof type === 'number') {
      const tmp = duration;
      duration = type;
      type = (typeof tmp === 'string') ? tmp : 'info';
    }
    if (typeof duration === 'function' || (typeof duration === 'object' && duration !== null && duration.onUndo)) {
      undoOpts = duration;
      duration = 4000;
    }

    const tNorm = String(type || 'info').toLowerCase().trim();
    const toneCls = (tNorm === 'ok' || tNorm === 'success') ? 'ons-toast-ok'
      : ((tNorm === 'err' || tNorm === 'error') ? 'ons-toast-err'
      : ((tNorm === 'warn' || tNorm === 'warning') ? 'ons-toast-warn' : 'ons-toast-info'));

    const iconSvg = (tNorm === 'ok' || tNorm === 'success')
      ? `<svg class="w-5 h-5 shrink-0 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5"/></svg>`
      : ((tNorm === 'err' || tNorm === 'error')
      ? `<svg class="w-5 h-5 shrink-0 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 6.75h.008v.008H12v-.008Z"/></svg>`
      : ((tNorm === 'warn' || tNorm === 'warning')
      ? `<svg class="w-5 h-5 shrink-0 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"/></svg>`
      : `<svg class="w-5 h-5 shrink-0 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z"/></svg>`));

    let wrap = document.getElementById('onsToastPortal');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'onsToastPortal';
      if (typeof wrap.setAttribute === 'function') {
        wrap.setAttribute('role', 'region');
        wrap.setAttribute('aria-live', 'polite');
        wrap.setAttribute('aria-atomic', 'false');
        wrap.setAttribute('aria-label', 'Notifikasi Sistem');
      }
      document.body.appendChild(wrap);
    }

    const toast = document.createElement('div');
    toast.className = `ons-progressive-toast ${toneCls}`;
    if (typeof toast.setAttribute === 'function') {
      toast.setAttribute('role', (tNorm === 'err' || tNorm === 'error') ? 'alert' : 'status');
    }

    let undoCallback = null;
    let undoLabel = 'Urungkan';
    if (typeof undoOpts === 'function') {
      undoCallback = undoOpts;
    } else if (undoOpts && typeof undoOpts.onUndo === 'function') {
      undoCallback = undoOpts.onUndo;
      if (undoOpts.undoLabel) undoLabel = undoOpts.undoLabel;
    }

    const undoButtonHtml = undoCallback ? `
      <button type="button" class="ons-toast-undo-btn shrink-0" title="Klik untuk membatalkan aksi ini">
        <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3"/></svg>
        ${esc(undoLabel)}
      </button>` : '';

    toast.innerHTML = `
      <div class="flex items-center gap-2.5 min-w-0 flex-1">
        ${iconSvg}
        <span class="leading-snug text-white font-medium text-xs sm:text-[13px] break-words">${esc(msg)}</span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        ${undoButtonHtml}
        <button type="button" aria-label="Tutup notifikasi" class="p-1 text-white/70 hover:text-white rounded-lg transition-colors leading-none" title="Tutup notifikasi">
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="ons-toast-progress-track">
        <div class="ons-toast-progress-fill" style="animation-duration:${Math.max(1000, duration)}ms;"></div>
      </div>
    `;

    const closeBtn = typeof toast.querySelector === 'function' ? toast.querySelector('button[title="Tutup notifikasi"]') : null;
    const undoBtn = typeof toast.querySelector === 'function' ? toast.querySelector('.ons-toast-undo-btn') : null;

    let dismissed = false;
    let timeoutId = null;

    const dismissToast = () => {
      if (dismissed) return;
      dismissed = true;
      if (timeoutId) clearTimeout(timeoutId);
      toast.classList.add('is-leaving');
      setTimeout(() => { if (toast.parentNode) toast.remove(); }, 260);
    };

    if (closeBtn) closeBtn.onclick = dismissToast;

    if (undoBtn && undoCallback) {
      undoBtn.onclick = (e) => {
        e.stopPropagation();
        dismissToast();
        try {
          undoCallback();
          showToast('Aksi berhasil dibatalkan.', 'ok', 2500);
        } catch (err) {
          console.error('[Undo Error]', err);
        }
      };
    }

    const startTimer = () => {
      timeoutId = setTimeout(dismissToast, duration);
    };

    toast.addEventListener('mouseenter', () => {
      if (timeoutId) clearTimeout(timeoutId);
    });

    toast.addEventListener('mouseleave', () => {
      if (!dismissed) startTimer();
    });

    // Hindari notifikasi kembar & tumpukan berlebih (maks. 3 tampil bersamaan)
    try {
      const sig = tNorm + '|' + String(msg);
      if (typeof toast.setAttribute === 'function') toast.setAttribute('data-sig', sig);
      const kids = (wrap && wrap.children) ? Array.from(wrap.children) : [];
      kids.forEach((el) => {
        if (el && typeof el.getAttribute === 'function' && el.getAttribute('data-sig') === sig && typeof el.remove === 'function') el.remove();
      });
      const liveToasts = ((wrap && wrap.children) ? Array.from(wrap.children) : [])
        .filter((el) => !(el.classList && el.classList.contains && el.classList.contains('is-leaving')));
      while (liveToasts.length >= 3) {
        const oldest = liveToasts.shift();
        if (oldest && oldest.parentNode && typeof oldest.remove === 'function') oldest.remove();
      }
    } catch (e) { /* abaikan: hanya optimasi tampilan */ }

    wrap.appendChild(toast);
    startTimer();
    return toast;
  }
  global.toast = showToast;
  global.onsShowToast = showToast;
  global.onsShowSuccess = (m, d, u) => showToast(m, 'success', d, u);
  global.onsShowError   = (m, d, u) => showToast(m, 'error', d, u);
  global.onsShowWarning = (m, d, u) => showToast(m, 'warning', d, u);
  global.onsShowInfo    = (m, d, u) => showToast(m, 'info', d, u);

  let _modalCloseHook = null;

  function onModalClose(fn) {
    _modalCloseHook = typeof fn === 'function' ? fn : null;
  }

  /**
   * Modal Portal Root langsung di <body>
   * v16.1: Default membuka Workspace Layar Penuh (100vw x 100vh) agar form & tabel nyaman,
   * kecuali mode: 'spotlight' untuk pencarian cepat Ctrl+K.
   */
  let _modalPrevFocus = null;
  let _drawerPrevFocus = null;
  const _focusTraps = { modal: null, drawer: null };

  function _attachFocusTrap(container, kind) {
    const trapKind = kind === 'drawer' ? 'drawer' : 'modal';
    _detachFocusTrap(trapKind);
    if (!container || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
    const focusSel = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    const handler = function (e) {
      const confirmOverlay = (typeof document.querySelector === 'function') ? document.querySelector('.ons-confirm-overlay:not([data-closing="1"])') : null;
      if (confirmOverlay) return;
      const topModal = (trapKind === 'drawer' && typeof document.getElementById === 'function') ? document.getElementById('onsModalRoot') : null;
      if (trapKind === 'drawer' && topModal) return;
      const trapTarget = container;
      if (e.key !== 'Tab' || typeof trapTarget.querySelectorAll !== 'function') return;
      const list = Array.from(trapTarget.querySelectorAll(focusSel)).filter((el) => el.offsetParent !== null);
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !trapTarget.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !trapTarget.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };
    _focusTraps[trapKind] = handler;
    document.addEventListener('keydown', handler, true);
    setTimeout(() => {
      try {
        if (!document.body || !document.body.contains || !document.body.contains(container)) return;
        if (typeof document.querySelector === 'function' && document.querySelector('.ons-confirm-overlay:not([data-closing="1"])')) return;
        if (typeof global.onsEnhanceA11y === 'function') global.onsEnhanceA11y(container);
        if (typeof container.contains === 'function' && !container.contains(document.activeElement)) {
          const target = container.querySelector('input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),button:not([disabled])');
          if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
        }
      } catch (_) {}
    }, 30);
  }

  function _detachFocusTrap(kind) {
    const trapKind = kind === 'drawer' ? 'drawer' : 'modal';
    const handler = _focusTraps[trapKind];
    if (handler && typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('keydown', handler, true);
    }
    _focusTraps[trapKind] = null;
  }

  function openModal(html, widthOrOpts = 'full') {
    const isObj = typeof widthOrOpts === 'object' && widthOrOpts !== null;
    if (_modalLock && !(isObj && widthOrOpts.force === true)) {
      try { if (typeof showToast === 'function') showToast('Transaksi sedang diproses. Mohon tunggu hingga selesai.', 'info'); } catch (_) {}
      return false;
    }
    const prevEl = (typeof document !== 'undefined') ? document.activeElement : null;
    const prevRoot = (typeof document !== 'undefined' && typeof document.getElementById === 'function')
      ? document.getElementById('onsModalRoot')
      : null;
    const hasPrevContains = Boolean(prevRoot && typeof prevRoot.contains === 'function');
    const keepPrevFocus = (isModalOpen() && _modalPrevFocus && (!hasPrevContains || !prevRoot.contains(_modalPrevFocus)))
      ? _modalPrevFocus
      : ((prevEl && (!hasPrevContains || !prevRoot.contains(prevEl))) ? prevEl : _modalPrevFocus);
    closeModal({ force: true, preserveFocus: true });
    _modalPrevFocus = keepPrevFocus || null;
    const isSpotlight = isObj && widthOrOpts.mode === 'spotlight';
    const maxWidth = isObj ? (widthOrOpts.maxWidth || '680px') : (typeof widthOrOpts === 'string' && widthOrOpts !== 'full' ? widthOrOpts : '680px');
    const back = document.createElement('div');
    back.id = 'onsModalRoot';
    back.style.zIndex = '10040';
    if (isSpotlight) {
      back.className = 'ons-modal-backdrop is-spotlight';
      back.innerHTML = `<div class="ons-modal-box" role="dialog" aria-modal="true" style="max-width:${esc(maxWidth)};">${html}</div>`;
      back.addEventListener('click', (e) => {
        if (e.target === back) closeModal();
      });
    } else {
      const isCustom = String(html || '').includes('data-ws-custom="1"');
      back.className = 'ons-modal-backdrop is-full';
      back.innerHTML = isCustom
        ? `<div class="ons-modal-box is-full is-custom" role="dialog" aria-modal="true">${html}</div>`
        : `<div class="ons-modal-box is-full" role="dialog" aria-modal="true">
            <div class="ons-ws-topbar">
              <div class="flex items-center gap-2.5 min-w-0">
                <button type="button" onclick="ONSStore.closeModal()" class="ons-ws-back-btn">
                  <svg viewBox="0 0 24 24" class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg>
                  <span>Kembali</span>
                </button>
                <span class="ons-ws-pill hidden sm:inline-flex">Tampilan Penuh</span>
                <span class="text-xs font-semibold truncate hidden md:inline" style="color:var(--ons-text-soft)">Apotek ONS Farma</span>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <span class="hidden sm:inline text-[11px] font-mono-num" style="color:var(--ons-text-muted)">Tekan Esc untuk tutup</span>
                <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup Tampilan" class="ons-ws-close-btn" title="Tutup (Esc)">&times;</button>
              </div>
            </div>
            <div class="ons-ws-body">
              <div class="ons-ws-surface">${html}</div>
            </div>
          </div>`;
    }
    if (isObj && typeof widthOrOpts.onClose === 'function') {
      _modalCloseHook = widthOrOpts.onClose;
    }
    document.body.appendChild(back);
    if (typeof global.onsEnsureTableScroll === 'function') global.onsEnsureTableScroll(back);
    _attachFocusTrap(back, 'modal');
  }

  function isModalOpen() {
    if (typeof document === 'undefined') return false;
    const root = document.getElementById('onsModalRoot');
    return Boolean(root && ((root.classList && !root.classList.contains('hidden')) || (root.innerHTML && root.innerHTML.trim())));
  }

  /**
   * v18.139: Kunci modal selama proses kritis (mis. checkout kasir sedang dikirim) agar Esc / Alt-nav /
   * klik backdrop tidak menutup modal di tengah request. Penutupan programatik paksa: closeModal({ force: true }).
   */
  let _modalLock = false;
  function setModalLock(on) {
    _modalLock = Boolean(on);
    return _modalLock;
  }
  function isModalLocked() {
    return _modalLock;
  }

  function closeModal(opts) {
    const force = opts === true || Boolean(opts && typeof opts === 'object' && opts.force === true);
    const preserveFocus = Boolean(opts && typeof opts === 'object' && opts.preserveFocus === true);
    if (_modalLock && !force) {
      try { if (typeof showToast === 'function') showToast('Transaksi sedang diproses. Mohon tunggu hingga selesai.', 'info'); } catch (_) {}
      return false;
    }
    if (force) _modalLock = false;
    if (typeof global.closeOnsFloatMenu === 'function') {
      try { global.closeOnsFloatMenu(); } catch (_) {}
    }
    _detachFocusTrap('modal');
    const closingEl = (typeof document !== 'undefined' && typeof document.getElementById === 'function')
      ? document.getElementById('onsModalRoot')
      : null;
    if (closingEl) {
      if (typeof closingEl.remove === 'function') closingEl.remove();
      else if (closingEl.parentNode) closingEl.parentNode.removeChild(closingEl);
    }
    const toRestore = preserveFocus ? null : _modalPrevFocus;
    if (!preserveFocus) _modalPrevFocus = null;
    const hook = _modalCloseHook;
    _modalCloseHook = null;
    if (typeof hook === 'function') {
      try { hook(); } catch (_) {}
    }
    if (!preserveFocus && !isModalOpen() && toRestore && typeof toRestore.focus === 'function' && (!document.body || typeof document.body.contains !== 'function' || document.body.contains(toRestore))) {
      try { toRestore.focus({ preventScroll: true }); } catch (_) {}
    }
    return true;
  }

  /**
   * Slide-Over Context Drawer Kanan (v16.0: Detail Obat, Komparasi Cabang, Profil Member PRB)
   */
  function openDrawer(html, maxWidth = '560px') {
    const prevEl = (typeof document !== 'undefined') ? document.activeElement : null;
    closeDrawer();
    _drawerPrevFocus = prevEl;
    const back = document.createElement('div');
    back.id = 'onsDrawerRoot';
    back.className = 'ons-context-drawer-backdrop';
    back.innerHTML = `<div id="onsDrawerBody" class="ons-context-drawer-panel" role="dialog" aria-modal="true" style="max-width:${maxWidth};">${html}</div>`;
    back.addEventListener('click', (e) => {
      if (e.target === back) closeDrawer();
    });
    document.body.appendChild(back);
    if (typeof global.onsEnsureTableScroll === 'function') global.onsEnsureTableScroll(back);
    _attachFocusTrap(back, 'drawer');
  }

  function closeDrawer() {
    _detachFocusTrap('drawer');
    const el = document.getElementById('onsDrawerRoot');
    if (el) el.remove();
    const toRestore = _drawerPrevFocus;
    _drawerPrevFocus = null;
    if (toRestore && typeof toRestore.focus === 'function' && document.body && document.body.contains(toRestore)) {
      try { toRestore.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  /**
   * Normalisasi label program pelanggan agar tidak menampilkan label PRB / BPJS
   */
  /**
   * Helper Universal Status Badge Bernapas (v18.42.0)
   * Menghasilkan HTML pil status warna lembut berdenyut secara otomatis
   */
  function renderStatusBadge(status, customLabel) {
    const raw = String(status || '').trim().toUpperCase();
    const lbl = customLabel || raw.replace(/_/g, ' ');

    const isSuccess = ['LUNAS', 'AKTIF', 'SELESAI', 'SELESAI_DITERIMA', 'TERVERIFIKASI', 'TERVERIFIKASI_APJ', 'DIJUAL', 'SIAP_SERAH', 'AMAN', 'NORMAL', 'PASIEN_DATANG'].includes(raw);
    const isDanger = ['BATAL', 'VOID', 'EXPIRED', 'KADALUARSA', 'NEAR_ED', 'KRITIS', 'DEFECTA', 'JATUH_TEMPO', 'RUSAK', 'DITOLAK'].includes(raw);
    const isWarning = ['TEMPO', 'BELUM_LUNAS', 'PENDING', 'DRAFT', 'VALIDASI_APJ', 'ANTRIAN_VALIDASI_APJ', 'MENUNGGU', 'MENUNGGU_BARANG', 'DIKIRIM_PBF', 'SEBAGIAN', 'TERTAHAN'].includes(raw);

    let variantCls = 'ons-status-info';
    if (isSuccess) {
      variantCls = 'ons-status-success';
    } else if (isDanger) {
      variantCls = 'ons-status-danger';
    } else if (isWarning) {
      variantCls = 'ons-status-warning';
    }

    return `<span class="ons-status-badge ${variantCls}"><span>${esc(lbl)}</span></span>`;
  }

  function formatMemberProgram(raw) {
    const s = String(raw || 'UMUM').trim().toUpperCase();
    if (!s || s === 'UMUM') return 'UMUM';
    if (s.includes('PRB') || s.includes('BPJS') || s === 'MEMBER_RUTIN' || s === 'TERAPI_RUTIN' || s === 'KRONIS') {
      return 'MEMBER_RUTIN';
    }
    return s;
  }

  /**
   * Generator Wireframe Shimmer Skeleton Loading Interaktif (v18.44.0)
   * Menyajikan visualisasi wireframe presisi sesuai jenis tampilan (Dashboard, Table, POS, Struk, Form)
   */
  function renderSkeleton(type = 'dashboard') {
    const t = String(type || 'dashboard').toLowerCase().trim();

    if (t === 'dashboard') {
      return `<div class="ons-skeleton-container space-y-4">
        <div class="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div class="flex items-center gap-3.5">
            <div class="ons-skeleton ons-skeleton-avatar"></div>
            <div class="space-y-2">
              <div class="ons-skeleton h-5 w-48 sm:w-64"></div>
              <div class="ons-skeleton h-3.5 w-36 sm:w-44"></div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <div class="ons-skeleton h-9 w-24 rounded-xl"></div>
            <div class="ons-skeleton h-9 w-28 rounded-xl"></div>
          </div>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          ${[1, 2, 3, 4].map(() => `
            <div class="ons-skeleton-card space-y-3">
              <div class="flex items-center justify-between">
                <div class="ons-skeleton h-3.5 w-20"></div>
                <div class="ons-skeleton w-7 h-7 rounded-lg"></div>
              </div>
              <div class="ons-skeleton h-7 w-32"></div>
              <div class="ons-skeleton h-3 w-28"></div>
            </div>
          `).join('')}
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-7 ons-skeleton-card space-y-4">
            <div class="flex items-center justify-between">
              <div class="ons-skeleton h-4 w-40"></div>
              <div class="ons-skeleton h-7 w-20 rounded-lg"></div>
            </div>
            <div class="space-y-3.5 pt-2">
              ${[85, 60, 45, 30].map(() => `
                <div class="space-y-1.5">
                  <div class="flex justify-between">
                    <div class="ons-skeleton h-3 w-28"></div>
                    <div class="ons-skeleton h-3 w-16"></div>
                  </div>
                  <div class="ons-skeleton h-2 w-full rounded-full"></div>
                </div>
              `).join('')}
            </div>
          </div>
          <div class="lg:col-span-5 ons-skeleton-card space-y-3">
            <div class="flex items-center justify-between">
              <div class="ons-skeleton h-4 w-36"></div>
              <div class="ons-skeleton h-7 w-16 rounded-lg"></div>
            </div>
            <div class="space-y-2 pt-2">
              ${[1, 2, 3, 4].map(() => `
                <div class="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                  <div class="space-y-1">
                    <div class="ons-skeleton h-3.5 w-36"></div>
                    <div class="ons-skeleton h-2.5 w-24"></div>
                  </div>
                  <div class="ons-skeleton h-4 w-16"></div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>`;
    }

    if (t === 'pos') {
      return `<div class="ons-skeleton-container space-y-3">
        <div class="flex flex-col sm:flex-row items-center gap-2">
          <div class="ons-skeleton h-11 flex-1 rounded-2xl w-full"></div>
          <div class="flex gap-2 w-full sm:w-auto">
            <div class="ons-skeleton h-11 w-24 rounded-xl"></div>
            <div class="ons-skeleton h-11 w-28 rounded-xl"></div>
          </div>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4">
          <div class="lg:col-span-8 space-y-3">
            <div class="flex items-center gap-2 overflow-x-auto pb-1">
              ${[1, 2, 3, 4, 5].map(() => `<div class="ons-skeleton h-8 w-20 rounded-full shrink-0"></div>`).join('')}
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
              ${[1, 2, 3, 4, 5, 6].map(() => `
                <div class="ons-skeleton-card space-y-3 p-3">
                  <div class="flex justify-between items-start">
                    <div class="space-y-1 flex-1">
                      <div class="ons-skeleton h-4 w-28"></div>
                      <div class="ons-skeleton h-3 w-20"></div>
                    </div>
                    <div class="ons-skeleton h-4 w-12 rounded-full"></div>
                  </div>
                  <div class="ons-skeleton h-2.5 w-24"></div>
                  <div class="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div class="ons-skeleton h-5 w-20"></div>
                    <div class="ons-skeleton h-7 w-12 rounded-lg"></div>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
          <div class="lg:col-span-4 ons-skeleton-card space-y-4 p-4">
            <div class="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div class="ons-skeleton h-5 w-32"></div>
              <div class="ons-skeleton h-6 w-16 rounded-full"></div>
            </div>
            <div class="space-y-3 py-2">
              ${[1, 2, 3].map(() => `
                <div class="flex items-center justify-between">
                  <div class="space-y-1">
                    <div class="ons-skeleton h-3.5 w-28"></div>
                    <div class="ons-skeleton h-3 w-16"></div>
                  </div>
                  <div class="ons-skeleton h-7 w-20 rounded-lg"></div>
                </div>
              `).join('')}
            </div>
            <div class="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div class="flex justify-between">
                <div class="ons-skeleton h-3.5 w-20"></div>
                <div class="ons-skeleton h-3.5 w-24"></div>
              </div>
              <div class="flex justify-between">
                <div class="ons-skeleton h-5 w-24"></div>
                <div class="ons-skeleton h-6 w-32"></div>
              </div>
              <div class="ons-skeleton h-12 w-full rounded-xl mt-2"></div>
            </div>
          </div>
        </div>
      </div>`;
    }

    if (t === 'struk' || t === 'nota') {
      return `<div class="ons-skeleton-container max-w-md mx-auto p-6 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl space-y-4">
        <div class="text-center space-y-2 pb-3 border-b border-dashed border-slate-300 dark:border-slate-700">
          <div class="ons-skeleton w-12 h-12 rounded-full mx-auto"></div>
          <div class="ons-skeleton h-5 w-48 mx-auto"></div>
          <div class="ons-skeleton h-3 w-36 mx-auto"></div>
          <div class="ons-skeleton h-3 w-28 mx-auto"></div>
        </div>
        <div class="space-y-2 py-2">
          ${[1, 2, 3, 4].map(() => `
            <div class="flex items-center justify-between text-xs">
              <div class="space-y-1">
                <div class="ons-skeleton h-3.5 w-32"></div>
                <div class="ons-skeleton h-2.5 w-20"></div>
              </div>
              <div class="ons-skeleton h-3.5 w-16"></div>
            </div>
          `).join('')}
        </div>
        <div class="pt-3 border-t border-dashed border-slate-300 dark:border-slate-700 space-y-2">
          <div class="flex justify-between">
            <div class="ons-skeleton h-3 w-20"></div>
            <div class="ons-skeleton h-3 w-20"></div>
          </div>
          <div class="flex justify-between">
            <div class="ons-skeleton h-5 w-24"></div>
            <div class="ons-skeleton h-5 w-28"></div>
          </div>
        </div>
        <div class="pt-4 text-center space-y-2">
          <div class="ons-skeleton w-24 h-24 mx-auto rounded-xl"></div>
          <div class="ons-skeleton h-3 w-36 mx-auto"></div>
        </div>
      </div>`;
    }

    if (t === 'form' || t === 'settings' || t === 'profil') {
      return `<div class="ons-skeleton-container space-y-4">
        <div class="flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
          <div class="ons-skeleton h-8 w-24 rounded-lg"></div>
          <div class="ons-skeleton h-8 w-28 rounded-lg"></div>
          <div class="ons-skeleton h-8 w-24 rounded-lg"></div>
        </div>
        <div class="ons-skeleton-card space-y-4">
          <div class="ons-skeleton h-5 w-44"></div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${[1, 2, 3, 4, 5, 6].map(() => `
              <div class="space-y-1.5">
                <div class="ons-skeleton h-3.5 w-28"></div>
                <div class="ons-skeleton h-10 w-full rounded-xl"></div>
              </div>
            `).join('')}
          </div>
          <div class="flex items-center justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div class="ons-skeleton h-9 w-20 rounded-xl"></div>
            <div class="ons-skeleton h-9 w-28 rounded-xl"></div>
          </div>
        </div>
      </div>`;
    }

    // Default: Table Wireframe Skeleton (Master Obat, Gudang, Faktur, Defecta, Finance, dll)
    return `<div class="ons-skeleton-container space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="space-y-1.5">
          <div class="ons-skeleton h-6 w-48"></div>
          <div class="ons-skeleton h-3.5 w-64"></div>
        </div>
        <div class="flex items-center gap-2">
          <div class="ons-skeleton h-9 w-24 rounded-xl"></div>
          <div class="ons-skeleton h-9 w-32 rounded-xl"></div>
        </div>
      </div>

      <div class="ons-skeleton-card p-4 space-y-3">
        <div class="flex flex-col sm:flex-row items-center gap-3">
          <div class="ons-skeleton h-10 w-full sm:w-72 rounded-xl"></div>
          <div class="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
            <div class="ons-skeleton h-8 w-20 rounded-full"></div>
            <div class="ons-skeleton h-8 w-24 rounded-full"></div>
            <div class="ons-skeleton h-8 w-24 rounded-full"></div>
            <div class="ons-skeleton h-8 w-28 rounded-full"></div>
          </div>
        </div>
      </div>

      <div class="ons-skeleton-card p-0 overflow-hidden">
        <div class="p-3.5 bg-slate-100/70 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div class="ons-skeleton h-3.5 w-24"></div>
          <div class="ons-skeleton h-3.5 w-32"></div>
          <div class="ons-skeleton h-3.5 w-20 hidden md:block"></div>
          <div class="ons-skeleton h-3.5 w-28 hidden sm:block"></div>
          <div class="ons-skeleton h-3.5 w-16"></div>
        </div>
        <div class="divide-y divide-slate-100 dark:divide-slate-800 p-2 space-y-1">
          ${[1, 2, 3, 4, 5, 6].map((_, i) => `
            <div class="p-3 flex items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0 flex-1">
                <div class="ons-skeleton w-3 h-3 rounded"></div>
                <div class="space-y-1.5 flex-1 min-w-0">
                  <div class="ons-skeleton h-4 ${i % 2 === 0 ? 'w-48' : 'w-56'} max-w-full"></div>
                  <div class="ons-skeleton h-3 w-32"></div>
                </div>
              </div>
              <div class="ons-skeleton h-5 w-20 rounded-full hidden sm:block"></div>
              <div class="space-y-1 hidden md:block min-w-[100px]">
                <div class="ons-skeleton h-3.5 w-20"></div>
                <div class="ons-skeleton h-2 w-full rounded-full"></div>
              </div>
              <div class="ons-skeleton h-4 w-20 hidden sm:block"></div>
              <div class="flex items-center gap-1.5">
                <div class="ons-skeleton h-7 w-12 rounded-lg"></div>
                <div class="ons-skeleton h-7 w-7 rounded-lg"></div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>`;
  }
  global.renderSkeleton = renderSkeleton;

  /**
   * Generator Friendly Empty States (v18.45.0)
   * Menyajikan tampilan visual ramah saat tabel / list kosong dengan ilustrasi, pesan edukatif, dan tombol aksi cepat.
   */
  function renderEmptyState(opts = {}) {
    const {
      icon = 'box',
      tone = 'blue',
      title = 'Data Tidak Ditemukan',
      desc = 'Belum ada data pada filter atau kategori yang dipilih.',
      actionLabel,
      actionOnClick,
      secondaryLabel,
      secondaryOnClick,
      colspan
    } = opts;

    const toneCls = {
      blue: 'ons-empty-icon-blue',
      emerald: 'ons-empty-icon-emerald',
      amber: 'ons-empty-icon-amber',
      slate: 'ons-empty-icon-slate'
    }[tone] || 'ons-empty-icon-blue';

    const iconSvgs = {
      search: `<svg class="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="8"/><path stroke-linecap="round" stroke-linejoin="round" d="m21 21-4.35-4.35"/><path stroke-linecap="round" stroke-linejoin="round" d="M11 8a3 3 0 0 0-3 3"/></svg>`,
      check: `<svg class="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.745 3.745 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.746 3.746 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z"/></svg>`,
      box: `<svg class="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5m8.25 3.75h.008v.008H12v-.008ZM3.75 7.5l2.25-3.75h12l2.25 3.75M3.75 7.5h16.5"/></svg>`,
      receipt: `<svg class="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z"/></svg>`,
      cart: `<svg class="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z"/></svg>`,
      users: `<svg class="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z"/></svg>`
    };

    const iconSvg = iconSvgs[icon] || iconSvgs.box;

    const actionHtml = actionLabel && actionOnClick ? `
      <button type="button" onclick="${esc(actionOnClick)}" class="ons-btn ons-btn-primary text-xs py-1.5 px-3.5 rounded-xl shadow-xs font-semibold">
        ${esc(actionLabel)}
      </button>` : '';

    const secHtml = secondaryLabel && secondaryOnClick ? `
      <button type="button" onclick="${esc(secondaryOnClick)}" class="ons-btn ons-btn-ghost text-xs py-1.5 px-3.5 rounded-xl font-semibold">
        ${esc(secondaryLabel)}
      </button>` : '';

    const actionsBlock = (actionHtml || secHtml) ? `<div class="ons-empty-actions mt-1">${actionHtml}${secHtml}</div>` : '';

    const inner = `
      <div class="ons-empty-state">
        <div class="ons-empty-state-icon-wrap ${toneCls}">
          ${iconSvg}
        </div>
        <div class="ons-empty-title">${esc(title)}</div>
        <div class="ons-empty-desc">${esc(desc)}</div>
        ${actionsBlock}
      </div>`;

    if (colspan) {
      return `<tr><td colspan="${colspan}" class="p-0 border-0">${inner}</td></tr>`;
    }
    return inner;
  }
  global.renderEmptyState = renderEmptyState;

  function infoTooltip(text, label) {
    const clean = String(text || '').trim();
    if (!clean) return '';
    const aria = label ? String(label).trim() : clean;
    return `<button type="button" class="ons-info-tip" title="${esc(clean)}" aria-label="${esc(aria)}" data-tip="${esc(clean)}" onclick="event.stopPropagation();if(window.ONSStore&&window.ONSStore.toast)window.ONSStore.toast('${escJs(clean)}','info')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg></button>`;
  }

  function _closeInfoTipPortal() {
    if (typeof document === 'undefined') return;
    const old = document.getElementById('onsInfoTipPortal');
    if (old) {
      if (typeof old.remove === 'function') old.remove();
      else if (old.parentNode) old.parentNode.removeChild(old);
    }
    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('.ons-info-tip[data-tip-portal="1"]').forEach((el) => {
        el.removeAttribute('data-tip-portal');
      });
    }
  }
  function _showInfoTipPortal(btn) {
    if (typeof document === 'undefined' || !btn || typeof btn.getAttribute !== 'function') return;
    const tip = String(btn.getAttribute('data-tip') || '').trim();
    if (!tip) return;
    _closeInfoTipPortal();
    const portal = document.createElement('div');
    portal.id = 'onsInfoTipPortal';
    portal.className = 'ons-info-tip-portal';
    portal.setAttribute('role', 'tooltip');
    portal.textContent = tip;
    document.body.appendChild(portal);
    btn.setAttribute('data-tip-portal', '1');
    const r = btn.getBoundingClientRect();
    const vw = (typeof window !== 'undefined' && window.innerWidth) || (document.documentElement && document.documentElement.clientWidth) || 390;
    const vh = (typeof window !== 'undefined' && window.innerHeight) || (document.documentElement && document.documentElement.clientHeight) || 844;
    const pw = portal.offsetWidth || Math.min(320, Math.max(180, vw - 16));
    const ph = portal.offsetHeight || 56;
    let left = Math.round(r.left + (r.width / 2) - (pw / 2));
    left = Math.max(8, Math.min(left, vw - pw - 8));
    let top = Math.round(r.bottom + 8);
    if (top + ph > vh - 8 && (r.top - 8 - ph) >= 8) {
      top = Math.round(r.top - 8 - ph);
    }
    portal.style.left = left + 'px';
    portal.style.top = top + 'px';
  }
  global._closeInfoTipPortal = _closeInfoTipPortal;
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && !global._onsInfoTipPortalBound) {
    global._onsInfoTipPortalBound = true;
    document.addEventListener('pointerenter', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.ons-info-tip[data-tip]') : null;
      if (btn) _showInfoTipPortal(btn);
    }, true);
    document.addEventListener('focusin', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.ons-info-tip[data-tip]') : null;
      if (btn) _showInfoTipPortal(btn);
    }, true);
    document.addEventListener('pointerleave', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.ons-info-tip[data-tip]') : null;
      if (btn) _closeInfoTipPortal();
    }, true);
    document.addEventListener('focusout', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.ons-info-tip[data-tip]') : null;
      if (btn) _closeInfoTipPortal();
    }, true);
    document.addEventListener('scroll', _closeInfoTipPortal, true);
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', _closeInfoTipPortal);
    }
  }


  /**
   * Harga Jual Satuan Dasar & Konversi Kemasan (Umum / Bebas Tiering Pelanggan)
   */
  
  /**
   * Keyboard Shortcut Cheat Sheet Suite (v18.48.0)
   * Menyajikan panduan lengkap hotkey apotek digital dengan pencarian instan dan keycaps visual.
   */
  const SHORTCUT_REGISTRY = [
    {
      category: 'Global & Navigasi Cepat',
      desc: 'Bisa digunakan dari mana saja di seluruh aplikasi ONS Farma',
      items: [
        { keys: ['Ctrl', 'K'], label: 'Command Palette', desc: 'Buka pusat pencarian cepat, navigasi fitur, dan aksi kilat' },
        { keys: ['?'], label: 'Cheat Sheet Pintasan', desc: 'Buka atau tutup dialog panduan tombol shortcut ini' },
        { keys: ['Esc'], label: 'Tutup Dialog / Modal', desc: 'Menutup dialog, popup modal, laci drawer, atau menu terbuka' },
        { keys: ['Alt', '1'], label: 'Dashboard Utama', desc: 'Navigasi langsung ke ringkasan operasional apotek' },
        { keys: ['Alt', '2'], label: 'Kasir POS', desc: 'Langsung menuju modul kasir & transaksi penjualan' },
        { keys: ['Alt', '3'], label: 'Master Data Obat', desc: 'Katalog obat, harga jual bertingkat, dan stok apotek' },
        { keys: ['Alt', '4'], label: 'Gudang & Batch FEFO', desc: 'Cek stok fisik gudang, nomor batch, dan expiry date' },
        { keys: ['Alt', '5'], label: 'Pengadaan & SP PBF', desc: 'Defecta otomatis dan surat pesanan resmi distributor' },
        { keys: ['Alt', '6'], label: 'Keuangan & Kas', desc: 'Buku kas, mutasi pendapatan, dan pengeluaran harian' },
        { keys: ['Alt', 'D'], label: 'Ganti Mode Gelap / Terang', desc: 'Beralih antara tema gelap (dark mode) dan terang' }
      ]
    },
    {
      category: 'Kasir & Transaksi POS',
      desc: 'Dioptimalkan untuk kecepatan transaksi kasir dengan keyboard fisik / USB barcode gun',
      items: [
        { keys: ['F1'], label: 'Fokus Cari / Scan Barcode', desc: 'Langsung meletakkan kursor di kotak pencarian obat & scan barcode' },
        { keys: ['Enter'], label: 'Tambah Item / Konfirmasi', desc: 'Memasukkan produk terpilih ke keranjang belanja atau konfirmasi input' },
        { keys: ['F2'], label: 'Buka Kasir / Bayar Tunai', desc: 'Pindah ke layar Kasir POS atau buka dialog bayar tunai saat di kasir' },
        { keys: ['F4'], label: 'Tahan / Antrean (Hold Cart)', desc: 'Simpan keranjang pelanggan saat ini ke antrean tertunda atau panggil antrean' },
        { keys: ['F6'], label: 'Pilih / Tambah Dokter', desc: 'Buka pilihan dokter penulis resep saat transaksi apotek' },
        { keys: ['F7'], label: 'Pelanggan Baru', desc: 'Buka form cepat tambah data pelanggan / pasien apotek' },
        { keys: ['F8'], label: 'Bayar Non-Tunai / QRIS', desc: 'Buka pembayaran dompet digital QRIS dinamis & transfer bank' },
        { keys: ['F9'], label: 'Obat Racikan & Signa', desc: 'Buka kalkulator & komposisi resep racikan langsung di POS' }
      ]
    },
    {
      category: 'Formulir & Interaksi Tabel',
      desc: 'Pintasan navigasi formulir isian obat, faktur, dan data master',
      items: [
        { keys: ['Tab'], label: 'Input Form Berikutnya', desc: 'Pindah fokus kursor ke kolom isian berikutnya secara berurutan' },
        { keys: ['Shift', 'Tab'], label: 'Input Form Sebelumnya', desc: 'Pindah fokus kursor mundur ke kolom isian sebelumnya' },
        { keys: ['Enter'], label: 'Submit / Simpan', desc: 'Menjalankan tombol aksi utama atau konfirmasi dialog' },
        { keys: ['Esc'], label: 'Batalkan Form', desc: 'Menutup form tanpa menyimpan perubahan' }
      ]
    }
  ];

  function renderShortcutItems(query = '') {
    const q = String(query || '').toLowerCase().trim();
    let totalMatches = 0;

    const sectionsHtml = SHORTCUT_REGISTRY.map((group) => {
      const filteredItems = group.items.filter((it) => {
        if (!q) return true;
        const inKeys = it.keys.some((k) => k.toLowerCase().includes(q));
        const inLabel = it.label.toLowerCase().includes(q);
        const inDesc = it.desc.toLowerCase().includes(q);
        const inCat = group.category.toLowerCase().includes(q);
        return inKeys || inLabel || inDesc || inCat;
      });

      if (!filteredItems.length) return '';
      totalMatches += filteredItems.length;

      const itemsHtml = filteredItems.map((it) => {
        const kbdHtml = it.keys.map((k) => `<kbd class="ons-kbd">${esc(k)}</kbd>`).join('<span class="text-xs font-bold text-slate-400 dark:text-slate-500 mx-0.5">+</span>');
        return `
          <div class="ons-shortcut-card">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span>${esc(it.label)}</span>
              </div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">${esc(it.desc)}</div>
            </div>
            <div class="shrink-0 flex items-center gap-1">
              ${kbdHtml}
            </div>
          </div>
        `;
      }).join('');

      return `
        <div class="space-y-2">
          <div class="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1.5">
            <h4 class="text-xs font-extrabold text-slate-700 dark:text-slate-300 tracking-wide flex items-center gap-1.5">
              ${esc(group.category)}
            </h4>
            <span class="text-[10px] font-medium text-slate-400 dark:text-slate-500">${filteredItems.length} pintasan</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
            ${itemsHtml}
          </div>
        </div>
      `;
    }).filter(Boolean).join('');

    if (!totalMatches) {
      return `
        <div class="py-8 text-center">
          <div class="w-11 h-11 mx-auto mb-2 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center"><svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg></div>
          <div class="text-xs font-semibold text-slate-600 dark:text-slate-300">Tidak ada pintasan yang cocok dengan "${esc(query)}"</div>
        </div>
      `;
    }

    return sectionsHtml;
  }

  /**
   * Sparkline Micro-Charts Generator (Batch 2 - Item 2, v18.50.0)
   * Menghasilkan visualisasi tren 7 hari berbasis SVG murni berukuran mikro (0 KB external dependency).
   * Dilengkapi kurva halus, gradien area tembus pandang, dan glowing pulse dot titik akhir.
   */
  function renderSparklineSvg(series, opts = {}) {
    const vals = Array.isArray(series) ? series.map((v) => Number(v || 0)) : [];
    if (vals.length < 2 || !vals.some((v) => v !== 0)) return '';
    const w = Number(opts.width || 88);
    const h = Number(opts.height || 26);
    const padX = 4;
    const padY = 4;
    const color = String(opts.color || '#0066FE');
    const id = String(opts.id || ('spk_' + Math.random().toString(36).slice(2, 7)));
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const range = (max - min) || 1;
    const dx = (w - 2 * padX) / (vals.length - 1);

    const pts = vals.map((v, i) => {
      const x = Math.round((padX + i * dx) * 10) / 10;
      const y = Math.round((h - padY - ((v - min) / range) * (h - 2 * padY)) * 10) / 10;
      return { x, y, v };
    });

    const dLine = 'M ' + pts.map((p) => `${p.x} ${p.y}`).join(' L ');
    const dArea = `${dLine} L ${pts[pts.length - 1].x} ${h - 1} L ${pts[0].x} ${h - 1} Z`;
    const last = pts[pts.length - 1];

    return `
      <svg class="ons-sparkline" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="overflow:visible;" aria-hidden="true">
        <defs>
          <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${color}" stop-opacity="0.38"/>
            <stop offset="100%" stop-color="${color}" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        <path d="${dArea}" fill="url(#${id})" stroke="none"/>
        <path d="${dLine}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${last.x}" cy="${last.y}" r="3.2" fill="${color}" stroke="#FFFFFF" stroke-width="1.5"/>
      </svg>
    `;
  }
  global.renderSparklineSvg = renderSparklineSvg;

  function showShortcutCheatSheet() {
    if (global.playFeedback) global.playFeedback('key');

    const html = `
      <div id="onsShortcutCheatSheetModal" class="p-4 sm:p-5 space-y-4">
        <!-- Header -->
        <div class="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div class="flex items-center gap-2.5">
            <div class="w-10 h-10 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center text-xl shrink-0 shadow-2xs">
              ⌨️
            </div>
            <div>
              <div class="flex items-center gap-2">
                <h3 class="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">Pintasan Keyboard (Shortcuts)</h3>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">Apotek Pro</span>
              </div>
            </div>
          </div>
          <button type="button" aria-label="Tutup modal" onclick="ONSStore.closeModal(); if(window.playFeedback) window.playFeedback('key');" class="ons-btn ons-btn-ghost w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-base" title="Tutup (Esc)">&times;</button>
        </div>

        <!-- Search Bar -->
        <div class="relative">
          <span class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <svg class="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
          </span>
          <input
            id="shortcutFilterInp"
            type="text"
            placeholder="Cari tombol atau fungsi (contoh: pos, bayar, alt, f2, esc)..."
            autocomplete="off"
            class="ons-input pl-8 pr-8 py-2 text-xs rounded-xl w-full"
            oninput="window.filterShortcutCheatSheet(this.value)"
          />
          <button
            type="button"
            onclick="const inp = document.getElementById('shortcutFilterInp'); if(inp){ inp.value=''; window.filterShortcutCheatSheet(''); inp.focus(); }"
            class="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs"
            title="Bersihkan pencarian"
          >&times;</button>
        </div>

        <!-- Content List -->
        <div id="shortcutListContainer" class="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
          ${renderShortcutItems('')}
        </div>

        <!-- Footer Info -->
        <div class="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800">
          <span>Tips: Tekan <kbd class="ons-kbd text-[10px] min-w-5 h-5 px-1 font-bold">?</kbd> kapan saja untuk membuka panduan ini</span>
          <button type="button" onclick="ONSStore.closeModal(); if(window.playFeedback) window.playFeedback('key');" class="ons-btn ons-btn-subtle text-xs py-1 px-3 rounded-lg font-bold">Tutup</button>
        </div>
      </div>
    `;

    openModal(html, { mode: 'spotlight', maxWidth: '780px' });
    setTimeout(() => {
      const inp = document.getElementById('shortcutFilterInp');
      if (inp) inp.focus();
    }, 50);
  }

  global.filterShortcutCheatSheet = (query) => {
    const el = document.getElementById('shortcutListContainer');
    if (el) el.innerHTML = renderShortcutItems(query);
  };
  global.showShortcutCheatSheet = showShortcutCheatSheet;

  function getEffectiveObatPrice(obat, qtyBase = 1, tierMode = 'UMUM') {
    if (!obat) return { harga: 0, tierApplied: 'UMUM', isGrosirAuto: false };
    const reqTier = String(tierMode || 'UMUM').toUpperCase();
    const h1 = Number(obat.harga_jual_1 !== undefined && obat.harga_jual_1 !== '' ? obat.harga_jual_1 : (obat.harga_umum || 0));
    const q = Math.max(1, Number(qtyBase || 1));
    if (reqTier === 'FASKES' && Number(obat.harga_faskes || 0) > 0) {
      return { harga: Number(obat.harga_faskes), tierApplied: 'FASKES', isGrosirAuto: false };
    }
    if (reqTier === 'GROSIR' && Number(obat.harga_grosir || 0) > 0 && q >= Math.max(1, Number(obat.min_qty_grosir || 1))) {
      return { harga: Number(obat.harga_grosir), tierApplied: 'GROSIR', isGrosirAuto: true };
    }
    if (reqTier === 'MEMBER' && Number(obat.harga_member || 0) > 0) {
      return { harga: Number(obat.harga_member), tierApplied: 'MEMBER', isGrosirAuto: false };
    }
    return { harga: h1, tierApplied: 'UMUM', isGrosirAuto: false };
  }

  function getNearEdBatchInfo(idObat, thresholdDays = 90) {
    if (idObat == null || idObat === '') return { hasNearEd: false, minDays: null, nearQty: 0, suggestedDiscPct: 0, noBatch: '' };
    const ent = _getBatchIndex().get(String(idObat).trim());
    if (!ent || !ent.sellableBatches.length) {
      return { hasNearEd: false, minDays: null, nearQty: 0, suggestedDiscPct: 0, noBatch: '' };
    }
    const maxDays = Number(thresholdDays || 90);
    const batches = ent.sellableBatches
      .map((b) => ({ batch: b, days: daysUntil(b.tgl_kadaluarsa) }))
      .filter((x) => x.days >= 0 && x.days <= maxDays)
      .sort((a, b) => a.days - b.days);
    if (!batches.length) return { hasNearEd: false, minDays: null, nearQty: 0, suggestedDiscPct: 0, noBatch: '' };
    const minDays = batches[0].days;
    const nearQty = batches.reduce((s, x) => s + Number(x.batch.qty_sisa || 0), 0);
    const pct = minDays <= 30 ? 20 : (minDays <= 60 ? 15 : 10);
    return { hasNearEd: true, minDays, nearQty, suggestedDiscPct: pct, noBatch: batches[0].batch.no_batch || '' };
  }

  /**
   * Generator Teks Kartu PIO & Jadwal Minum Obat Pasien WhatsApp (PMK 73/2016)
   */
  function _witaLocaleId(dt, withTime) {
    const d = (dt instanceof Date && !isNaN(dt.getTime())) ? dt : new Date();
    try {
      return withTime
        ? d.toLocaleString('id-ID', { timeZone: 'Asia/Makassar' })
        : d.toLocaleDateString('id-ID', { timeZone: 'Asia/Makassar' });
    } catch (_) {
      const c = _witaClock(d);
      if (!c) return '';
      return withTime ? `${c.day}/${c.month}/${c.year} ${c.hms} WITA` : `${c.day}/${c.month}/${c.year}`;
    }
  }

  function buildPioScheduleWaText(pio) {
    const p = pio || {};
    const prof = getStoreProfile();
    const lines = [
      '*KARTU INFORMASI OBAT & JADWAL MINUM (PIO)*',
      '*' + (prof.nama_usaha || 'APOTEK ONS FARMA') + '*',
      'Apoteker : ' + (prof.nama_pemilik || 'Apoteker Penanggung Jawab'),
      'SIPA     : ' + (prof.sipa_pemilik || '-'),
      '--------------------------------',
      'Pasien   : *' + (p.nama_pasien || 'Pasien') + '*',
      'Tanggal  : ' + (p.tanggal || _witaLocaleId(new Date(), false)),
      ''
    ];
    (p.items || []).forEach((it, idx) => {
      const slots = [];
      if (it.pagi) slots.push('Pagi (' + (it.pagi_jam || '07:00') + ')');
      if (it.siang) slots.push('Siang (' + (it.siang_jam || '13:00') + ')');
      if (it.sore) slots.push('Sore (' + (it.sore_jam || '17:00') + ')');
      if (it.malam) slots.push('Malam (' + (it.malam_jam || '21:00') + ')');
      lines.push((idx + 1) + '. *' + (it.nama_obat || 'Obat') + '* (' + (it.dosis || '1 unit') + ')');
      lines.push('   Jadwal : ' + (slots.length ? slots.join(' | ') : 'Sesuai etiket'));
      if (it.timing) lines.push('   Cara   : _' + it.timing + '_');
      if (it.edukasi) lines.push('   Edukasi: ' + it.edukasi);
    });
    if (p.catatan_apoteker) {
      lines.push('');
      lines.push('Catatan Apoteker: ' + p.catatan_apoteker);
    }
    lines.push('--------------------------------');
    lines.push('_Konsultasi obat GRATIS bersama Apoteker. Semoga lekas sembuh!_');
    return lines.join('\n');
  }

  /**
   * Generator SVG QR Code Deterministik + CRC16 EMVCo QRIS Standar Bank Indonesia
   */
  const _QRIS_CONFIG_KEYS = ['qris_static_payload', 'qris_nmid', 'qris_acquirer', 'qris_mid'];
  let _qrisFieldWriteSeq = 0;
  let _qrisProfExplicitSeq = Object.create(null);
  let _qrisCfgExplicitSeq = Object.create(null);

  function _resetQrisFieldPrecedenceSeq() {
    _qrisProfExplicitSeq = Object.create(null);
    _qrisCfgExplicitSeq = Object.create(null);
  }

  function _utf8BytesFromString(str) {
    const s = String(str == null ? '' : str);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(s);
    }
    const bin = unescape(encodeURIComponent(s));
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function _decodeUtf8BytesStrict(bytes) {
    if (!bytes || !bytes.length) return '';
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    }
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(bin));
  }

  function _truncateUtf8ToMaxBytes(str, maxBytes) {
    const s = String(str == null ? '' : str);
    const limit = Math.max(0, Math.floor(Number(maxBytes) || 0));
    if (limit === 0 || !s) return '';
    if (_utf8BytesFromString(s).length <= limit) return s;
    let out = '';
    let used = 0;
    for (const ch of s) {
      const chLen = _utf8BytesFromString(ch).length;
      if (used + chLen > limit) break;
      out += ch;
      used += chLen;
    }
    return out;
  }

  function _parseProfileConfigJsonObj(profObj) {
    if (!profObj || !profObj.config_json) return {};
    if (typeof profObj.config_json === 'object' && !Array.isArray(profObj.config_json)) {
      return profObj.config_json;
    }
    try {
      const parsed = JSON.parse(String(profObj.config_json));
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function _pickQrisConfigField(profObj, storeCfgObj, key) {
    const profSeq = Number(_qrisProfExplicitSeq[key] || 0);
    const cfgSeq = Number(_qrisCfgExplicitSeq[key] || 0);
    const pCfg = _parseProfileConfigJsonObj(profObj);
    const hasPCfgKey = Object.prototype.hasOwnProperty.call(pCfg, key);
    const pCfgVal = hasPCfgKey ? String(pCfg[key] || '').trim() : '';
    const top = String((profObj && profObj[key]) || '').trim();
    const cfgVal = String((storeCfgObj && storeCfgObj[key]) || '').trim();

    if (cfgSeq > profSeq) {
      return cfgVal;
    }
    if (top) return top;
    if (hasPCfgKey) return pCfgVal;
    if (profSeq > cfgSeq) {
      return '';
    }
    return cfgVal;
  }

  function clearQrisConfigField(keyOrKeys) {
    const aliasMap = { QRIS_MERCHANT_NMID: 'qris_nmid' };
    const list = (Array.isArray(keyOrKeys) ? keyOrKeys : [keyOrKeys])
      .map((k) => aliasMap[String(k || '').trim()] || String(k || '').trim())
      .filter((k) => _QRIS_CONFIG_KEYS.indexOf(k) !== -1);
    if (!list.length) return false;
    const patch = {};
    list.forEach((k) => { patch[k] = ''; });
    setStoreSettings(patch, { clearQrisFields: list });
    setStoreProfile(patch, { clearQrisFields: list });
    return true;
  }

  function crc16Ccitt(data) {
    const bytes = (data instanceof Uint8Array) ? data : _utf8BytesFromString(data);
    let crc = 0xFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc ^= bytes[i] << 8;
      for (let j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  function _parseEmvcoTlvBytesNodes(raw) {
    const str = String(raw == null ? '' : raw).trim();
    const bytes = _utf8BytesFromString(str);
    if (!str || bytes.length < 4) return null;
    const nodes = [];
    let pos = 0;
    while (pos < bytes.length) {
      if (pos + 4 > bytes.length) return null;
      const b0 = bytes[pos], b1 = bytes[pos + 1], b2 = bytes[pos + 2], b3 = bytes[pos + 3];
      if (b0 < 48 || b0 > 57 || b1 < 48 || b1 > 57 || b2 < 48 || b2 > 57 || b3 < 48 || b3 > 57) return null;
      const tag = String.fromCharCode(b0, b1);
      const lenStr = String.fromCharCode(b2, b3);
      const len = parseInt(lenStr, 10);
      pos += 4;
      if (pos + len > bytes.length) return null;
      let val = '';
      try {
        val = _decodeUtf8BytesStrict(bytes.subarray(pos, pos + len));
      } catch (_) {
        return null;
      }
      pos += len;
      nodes.push({ tag, val });
    }
    return nodes;
  }

  function validateQrisStaticPayload(raw) {
    const str = String(raw == null ? '' : raw).trim();
    if (!str) {
      return { valid: false, error: 'Payload QRIS statis kosong.', nodes: null };
    }
    if (!/^000201/.test(str)) {
      return { valid: false, error: 'Payload QRIS harus diawali header EMVCo "000201".', nodes: null };
    }
    const nodes = _parseEmvcoTlvBytesNodes(str);
    if (!nodes || !nodes.length) {
      return { valid: false, error: 'Struktur TLV EMVCo QRIS tidak valid atau panjang tag tidak sesuai byte UTF-8.', nodes: null };
    }
    if (nodes[0].tag !== '00' || nodes[0].val !== '01') {
      return { valid: false, error: 'Tag 00 (Payload Format Indicator) harus bernilai "01".', nodes: null };
    }
    const crcNodes = nodes.filter((n) => n.tag === '63');
    const lastNode = nodes[nodes.length - 1];
    if (crcNodes.length !== 1 || lastNode.tag !== '63' || !/^[0-9A-Fa-f]{4}$/.test(lastNode.val)) {
      return { valid: false, error: 'Tag 63 (CRC-16) wajib berada di akhir payload dengan 4 karakter heksadesimal.', nodes: null };
    }
    const bytes = _utf8BytesFromString(str);
    const expectedCrc = crc16Ccitt(bytes.subarray(0, bytes.length - 4));
    if (lastNode.val.toUpperCase() !== expectedCrc) {
      return {
        valid: false,
        error: `Checksum CRC-16 Tag 63 tidak cocok (terbaca ${lastNode.val.toUpperCase()}, seharusnya ${expectedCrc}).`,
        nodes: null
      };
    }
    const hasMai = nodes.some((n) => {
      const tNum = parseInt(n.tag, 10);
      return tNum >= 26 && tNum <= 51 && String(n.val || '').length > 0;
    });
    if (!hasMai) {
      return { valid: false, error: 'Tag Merchant Account Information (Tag 26-51) tidak ditemukan.', nodes: null };
    }
    const missingTags = ['52', '53', '58', '59', '60'].filter((reqTag) => {
      const found = nodes.find((n) => n.tag === reqTag);
      return !found || !String(found.val || '').length;
    });
    if (missingTags.length) {
      return {
        valid: false,
        error: `Tag wajib EMVCo (${missingTags.join(', ')}) tidak lengkap pada payload QRIS.`,
        nodes: null
      };
    }
    return { valid: true, error: '', nodes };
  }

  function _parseEmvcoTlvNodes(raw, requireHeader01) {
    if (requireHeader01) {
      const vRes = validateQrisStaticPayload(raw);
      return vRes.valid ? vRes.nodes : null;
    }
    return _parseEmvcoTlvBytesNodes(raw);
  }

  function _getQrisMerchantConfig() {
    const prof = (typeof getStoreProfile === 'function' ? getStoreProfile() : {}) || {};
    const cfg = (typeof getStoreSettings === 'function' ? getStoreSettings() : (AppState && AppState.storeSettings)) || {};
    const rawStatic = _pickQrisConfigField(prof, cfg, 'qris_static_payload');
    const staticNodes = _parseEmvcoTlvNodes(rawStatic, true);
    const rawNmid = _pickQrisConfigField(prof, cfg, 'qris_nmid')
      .replace(/[\x00-\x1F\x7F]/g, '')
      .replace(/[^\x20-\x7E]/g, '')
      .trim()
      .toUpperCase();
    const isDummyNmid = !rawNmid || rawNmid === 'ID1020000000001' || /^0+$/.test(rawNmid);
    return {
      prof,
      cfg,
      staticNodes,
      nmid: isDummyNmid ? '' : rawNmid.slice(0, 32)
    };
  }

  function hasConfiguredQrisMerchant() {
    const mc = _getQrisMerchantConfig();
    return Boolean(mc.staticNodes || mc.nmid);
  }

  function buildQrisEmvcoPayload(amount, invoice) {
    const mc = _getQrisMerchantConfig();
    if (!mc.staticNodes && !mc.nmid) return '';

    const utf8ByteLen = (val) => _utf8BytesFromString(String(val == null ? '' : val)).length;
    const tlv = (tag, val) => {
      let s = String(val == null ? '' : val);
      let blen = utf8ByteLen(s);
      if (blen > 99) {
        s = _truncateUtf8ToMaxBytes(s, 99);
        blen = utf8ByteLen(s);
      }
      return tag + String(blen).padStart(2, '0') + s;
    };
    const cleanAscii = (val, maxLen, fallback) => {
      const cleaned = String(val == null ? '' : val)
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .replace(/[^\x20-\x7E]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase()
        .slice(0, maxLen)
        .trim();
      return cleaned || fallback;
    };

    const amtNum = Number(amount || 0);
    const amtInt = (Number.isFinite(amtNum) && amtNum >= 0.5) ? Math.round(amtNum) : 0;
    const aStr = amtInt >= 1 ? String(amtInt) : '';
    const hasTag54 = Boolean(aStr && aStr.length <= 13);
    const poiCode = hasTag54 ? '12' : '11';
    const invClean = invoice
      ? String(invoice).replace(/[\x00-\x1F\x7F]/g, '').replace(/[^\x20-\x7E]/g, '').trim().slice(0, 25).trim()
      : '';

    if (mc.staticNodes) {
      let nodes = mc.staticNodes.filter((n) => n.tag !== '63').map((n) => ({ tag: n.tag, val: n.val }));
      const upsertNode = (tagId, valStr, afterTags, beforeTags) => {
        const ex = nodes.find((n) => n.tag === tagId);
        if (ex) {
          ex.val = valStr;
          return;
        }
        let idx = nodes.length;
        if (Array.isArray(afterTags)) {
          for (let i = 0; i < afterTags.length; i++) {
            const posAfter = nodes.findIndex((n) => n.tag === afterTags[i]);
            if (posAfter !== -1) { idx = posAfter + 1; break; }
          }
        }
        if (idx === nodes.length && Array.isArray(beforeTags)) {
          for (let i = 0; i < beforeTags.length; i++) {
            const posBefore = nodes.findIndex((n) => n.tag === beforeTags[i]);
            if (posBefore !== -1) { idx = posBefore; break; }
          }
        }
        nodes.splice(idx, 0, { tag: tagId, val: valStr });
      };

      upsertNode('01', poiCode, ['00'], null);
      if (hasTag54) {
        upsertNode('54', aStr, ['53', '52'], ['58', '59', '60', '62']);
      } else {
        nodes = nodes.filter((n) => n.tag !== '54');
      }
      if (invClean) {
        const ex62 = nodes.find((n) => n.tag === '62');
        let next62Val = tlv('01', invClean);
        if (ex62 && ex62.val) {
          const subNodes = _parseEmvcoTlvNodes(ex62.val, false);
          if (subNodes) {
            const exBill = subNodes.find((sn) => sn.tag === '01');
            if (exBill) exBill.val = invClean;
            else subNodes.unshift({ tag: '01', val: invClean });
            const rebuilt62 = subNodes.map((sn) => tlv(sn.tag, sn.val)).join('');
            if (utf8ByteLen(rebuilt62) <= 99) next62Val = rebuilt62;
          }
        }
        upsertNode('62', next62Val, ['61', '60', '59', '58'], null);
      }
      const rawStaticOut = nodes.map((n) => tlv(n.tag, n.val)).join('') + '6304';
      return rawStaticOut + crc16Ccitt(rawStaticOut);
    }

    const prof = mc.prof;
    const mName = cleanAscii(prof.nama_usaha, 25, 'APOTEK ONS FARMA');
    const mCity = cleanAscii(prof.kota || 'MAKASSAR', 15, 'MAKASSAR');
    const rawAcq = cleanAscii(_pickQrisConfigField(prof, mc.cfg, 'qris_acquirer'), 32, 'ID.CO.QRIS.WWW');
    const rawMid = cleanAscii(_pickQrisConfigField(prof, mc.cfg, 'qris_mid'), 32, '') || mc.nmid;
    // Budget Tag 26 MAI strictly <= 99 UTF-8 bytes: (4+acq) + (4+mid) + (4+nmid) + (4+3) <= 99 -> variable <= 80
    const maiVarBudget = 99 - 19;
    const nmidSafe = _truncateUtf8ToMaxBytes(mc.nmid, Math.min(32, maiVarBudget));
    const remAcqMid = Math.max(0, maiVarBudget - utf8ByteLen(nmidSafe));
    let acqSafe = _truncateUtf8ToMaxBytes(rawAcq, Math.min(32, remAcqMid));
    let midSafe = rawMid;
    if (utf8ByteLen(acqSafe) + utf8ByteLen(midSafe) > remAcqMid) {
      const targetMidMin = Math.min(utf8ByteLen(midSafe), 15);
      const maxAcqBudget = Math.max(Math.min(utf8ByteLen(acqSafe), 14), remAcqMid - targetMidMin);
      acqSafe = _truncateUtf8ToMaxBytes(acqSafe, Math.min(utf8ByteLen(acqSafe), remAcqMid, maxAcqBudget));
      midSafe = _truncateUtf8ToMaxBytes(midSafe, Math.max(0, remAcqMid - utf8ByteLen(acqSafe)));
    }
    const mai = tlv('00', acqSafe)
      + tlv('01', midSafe)
      + tlv('02', nmidSafe)
      + tlv('03', 'UMI');

    let raw = tlv('00', '01')
      + tlv('01', poiCode)
      + tlv('26', mai)
      + tlv('52', '5912')
      + tlv('53', '360');
    if (hasTag54) {
      raw += tlv('54', aStr);
    }
    raw += tlv('58', 'ID')
      + tlv('59', mName)
      + tlv('60', mCity);
    if (invClean) {
      raw += tlv('62', tlv('01', invClean));
    }
    raw += '6304';
    return raw + crc16Ccitt(raw);
  }

  // Minimal self-contained ISO/IEC 18004 QR Code Matrix Encoder (Byte Mode, ECC-L, V1..V25)
  const _QR_VERSIONS_L = [
    null,
    [26, 7, 1, 19, 0, 0, []],
    [44, 10, 1, 34, 0, 0, [6, 18]],
    [70, 15, 1, 55, 0, 0, [6, 22]],
    [100, 20, 1, 80, 0, 0, [6, 26]],
    [134, 26, 1, 108, 0, 0, [6, 30]],
    [172, 18, 2, 68, 0, 0, [6, 34]],
    [196, 20, 2, 78, 0, 0, [6, 22, 38]],
    [242, 24, 2, 97, 0, 0, [6, 24, 42]],
    [292, 30, 2, 116, 0, 0, [6, 26, 46]],
    [346, 18, 2, 68, 2, 69, [6, 28, 50]],
    [404, 20, 4, 81, 0, 0, [6, 30, 54]],
    [466, 24, 2, 92, 2, 93, [6, 32, 58]],
    [532, 26, 4, 107, 0, 0, [6, 34, 62]],
    [581, 30, 3, 115, 1, 116, [6, 26, 46, 66]],
    [655, 22, 5, 87, 1, 88, [6, 26, 48, 70]],
    [733, 24, 5, 98, 1, 99, [6, 26, 50, 74]],
    [815, 28, 1, 107, 5, 108, [6, 30, 54, 78]],
    [901, 30, 5, 120, 1, 121, [6, 30, 56, 82]],
    [991, 28, 3, 113, 4, 114, [6, 30, 58, 86]],
    [1085, 28, 3, 107, 5, 108, [6, 34, 62, 90]],
    [1156, 28, 4, 116, 4, 117, [6, 28, 50, 72, 94]],
    [1258, 28, 2, 111, 7, 112, [6, 26, 50, 74, 98]],
    [1364, 30, 4, 121, 5, 122, [6, 30, 54, 78, 102]],
    [1474, 30, 6, 117, 4, 118, [6, 28, 54, 80, 106]],
    [1588, 26, 8, 106, 4, 107, [6, 32, 58, 84, 110]]
  ];
  const _QR_GF_EXP = new Uint8Array(512);
  const _QR_GF_LOG = new Uint8Array(256);
  (function _initQrGf() {
    for (let x = 1, i = 0; i < 255; i++) {
      _QR_GF_EXP[i] = x;
      _QR_GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) _QR_GF_EXP[i] = _QR_GF_EXP[i - 255];
  })();

  function _qrGfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : _QR_GF_EXP[_QR_GF_LOG[a] + _QR_GF_LOG[b]];
  }

  function _qrRsGenPoly(degree) {
    let gen = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(gen.length + 1).fill(0);
      const root = _QR_GF_EXP[i];
      for (let j = 0; j < gen.length; j++) {
        next[j] ^= gen[j];
        next[j + 1] ^= _qrGfMul(gen[j], root);
      }
      gen = next;
    }
    return gen;
  }

  function _qrRsRemainder(dataBlock, ecCount, genPoly) {
    const rem = new Uint8Array(ecCount);
    for (let i = 0; i < dataBlock.length; i++) {
      const factor = dataBlock[i] ^ rem[0];
      for (let j = 0; j < ecCount - 1; j++) rem[j] = rem[j + 1];
      rem[ecCount - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecCount; j++) rem[j] ^= _qrGfMul(genPoly[j + 1], factor);
      }
    }
    return rem;
  }

  function _qrFormatBits(maskIdx) {
    const data = (1 << 3) | (maskIdx & 7); // ECC-L = 01
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) rem ^= (0x537 << (i - 10));
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function _qrMaskBit(mask, r, c) {
    switch (mask) {
      case 0: return ((r + c) & 1) === 0;
      case 1: return (r & 1) === 0;
      case 2: return (c % 3) === 0;
      case 3: return ((r + c) % 3) === 0;
      case 4: return (((r >>> 1) + Math.floor(c / 3)) & 1) === 0;
      case 5: return (((r * c) & 1) + ((r * c) % 3)) === 0;
      case 6: return ((((r * c) & 1) + ((r * c) % 3)) & 1) === 0;
      default: return ((((r + c) & 1) + ((r * c) % 3)) & 1) === 0;
    }
  }

  function _qrPenalty(grid, n) {
    let pen = 0;
    for (let r = 0; r < n; r++) {
      let runCol = grid[r][0], runLen = 1;
      for (let c = 1; c < n; c++) {
        if (grid[r][c] === runCol) runLen++;
        else { if (runLen >= 5) pen += runLen - 2; runCol = grid[r][c]; runLen = 1; }
      }
      if (runLen >= 5) pen += runLen - 2;
      for (let c = 0; c <= n - 11; c++) {
        const a = grid[r][c], b = grid[r][c + 1], d = grid[r][c + 2], e = grid[r][c + 3], f = grid[r][c + 4], g = grid[r][c + 5], h = grid[r][c + 6];
        if (a === 1 && b === 0 && d === 1 && e === 1 && f === 1 && g === 0 && h === 1) {
          if (grid[r][c + 7] === 0 && grid[r][c + 8] === 0 && grid[r][c + 9] === 0 && grid[r][c + 10] === 0) pen += 40;
          if (c >= 4 && grid[r][c - 1] === 0 && grid[r][c - 2] === 0 && grid[r][c - 3] === 0 && grid[r][c - 4] === 0) pen += 40;
        }
      }
    }
    for (let c = 0; c < n; c++) {
      let runRow = grid[0][c], runLen = 1;
      for (let r = 1; r < n; r++) {
        if (grid[r][c] === runRow) runLen++;
        else { if (runLen >= 5) pen += runLen - 2; runRow = grid[r][c]; runLen = 1; }
      }
      if (runLen >= 5) pen += runLen - 2;
      for (let r = 0; r <= n - 11; r++) {
        const a = grid[r][c], b = grid[r + 1][c], d = grid[r + 2][c], e = grid[r + 3][c], f = grid[r + 4][c], g = grid[r + 5][c], h = grid[r + 6][c];
        if (a === 1 && b === 0 && d === 1 && e === 1 && f === 1 && g === 0 && h === 1) {
          if (grid[r + 7][c] === 0 && grid[r + 8][c] === 0 && grid[r + 9][c] === 0 && grid[r + 10][c] === 0) pen += 40;
          if (r >= 4 && grid[r - 1][c] === 0 && grid[r - 2][c] === 0 && grid[r - 3][c] === 0 && grid[r - 4][c] === 0) pen += 40;
        }
      }
    }
    let dark = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        dark += grid[r][c];
        if (r < n - 1 && c < n - 1) {
          const v = grid[r][c];
          if (grid[r][c + 1] === v && grid[r + 1][c] === v && grid[r + 1][c + 1] === v) pen += 3;
        }
      }
    }
    const pctDiff = Math.abs((dark * 100) / (n * n) - 50);
    pen += Math.floor(pctDiff / 5) * 10;
    return pen;
  }

  function encodeQrMatrix(text) {
    const rawStr = String(text || ' ');
    let bytes;
    if (typeof TextEncoder !== 'undefined') {
      bytes = Array.from(new TextEncoder().encode(rawStr));
    } else {
      const bin = unescape(encodeURIComponent(rawStr));
      bytes = [];
      for (let i = 0; i < bin.length; i++) bytes.push(bin.charCodeAt(i));
    }
    let ver = 1;
    let spec = null;
    for (let v = 1; v < _QR_VERSIONS_L.length; v++) {
      const sp = _QR_VERSIONS_L[v];
      const dataCw = sp[2] * sp[3] + sp[4] * sp[5];
      const headerBits = v <= 9 ? 12 : 20;
      const capBytes = Math.floor((dataCw * 8 - headerBits) / 8);
      if (bytes.length <= capBytes) {
        ver = v;
        spec = sp;
        break;
      }
    }
    if (!spec) {
      const topSp = _QR_VERSIONS_L[_QR_VERSIONS_L.length - 1];
      const topCap = Math.floor(((topSp[2] * topSp[3] + topSp[4] * topSp[5]) * 8 - 20) / 8);
      const err = new Error(`Payload QR (${bytes.length} byte) melebihi kapasitas maksimum QR Code (${topCap} byte).`);
      err.code = 'QR_CAPACITY_EXCEEDED';
      throw err;
    }
    const [, ecPerBlk, g1Blks, g1Data, g2Blks, g2Data, alignCenters] = spec;
    const totalDataCw = g1Blks * g1Data + g2Blks * g2Data;
    const bitBuf = [];
    const pushBits = (val, width) => {
      for (let i = width - 1; i >= 0; i--) bitBuf.push((val >>> i) & 1);
    };
    pushBits(4, 4); // Byte mode
    pushBits(bytes.length, ver <= 9 ? 8 : 16);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
    const maxDataBits = totalDataCw * 8;
    const term = Math.min(4, maxDataBits - bitBuf.length);
    for (let i = 0; i < term; i++) bitBuf.push(0);
    while (bitBuf.length % 8 !== 0) bitBuf.push(0);
    const padBytes = [0xec, 0x11];
    let padIdx = 0;
    while (bitBuf.length < maxDataBits) {
      pushBits(padBytes[padIdx & 1], 8);
      padIdx++;
    }
    const dataCw = new Uint8Array(totalDataCw);
    for (let i = 0; i < totalDataCw; i++) {
      let b = 0;
      for (let k = 0; k < 8; k++) b = (b << 1) | bitBuf[i * 8 + k];
      dataCw[i] = b;
    }

    const genPoly = _qrRsGenPoly(ecPerBlk);
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < g1Blks; i++) {
      const blk = dataCw.subarray(offset, offset + g1Data);
      offset += g1Data;
      dataBlocks.push(blk);
      ecBlocks.push(_qrRsRemainder(blk, ecPerBlk, genPoly));
    }
    for (let i = 0; i < g2Blks; i++) {
      const blk = dataCw.subarray(offset, offset + g2Data);
      offset += g2Data;
      dataBlocks.push(blk);
      ecBlocks.push(_qrRsRemainder(blk, ecPerBlk, genPoly));
    }

    const interleaved = [];
    const maxDataLen = Math.max(g1Data, g2Data);
    for (let c = 0; c < maxDataLen; c++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (c < dataBlocks[b].length) interleaved.push(dataBlocks[b][c]);
      }
    }
    for (let c = 0; c < ecPerBlk; c++) {
      for (let b = 0; b < ecBlocks.length; b++) interleaved.push(ecBlocks[b][c]);
    }

    const dim = ver * 4 + 17;
    const base = Array.from({ length: dim }, () => new Uint8Array(dim));
    const isFunc = Array.from({ length: dim }, () => new Uint8Array(dim));
    const setFunc = (r, c, dark) => {
      if (r < 0 || r >= dim || c < 0 || c >= dim) return;
      base[r][c] = dark ? 1 : 0;
      isFunc[r][c] = 1;
    };
    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
          setFunc(r0 + dr, c0 + dc, inBox && (dist === 3 || dist <= 1));
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, dim - 7);
    drawFinder(dim - 7, 0);

    for (let ai = 0; ai < alignCenters.length; ai++) {
      for (let aj = 0; aj < alignCenters.length; aj++) {
        const ar = alignCenters[ai];
        const ac = alignCenters[aj];
        if ((ar <= 8 && ac <= 8) || (ar <= 8 && ac >= dim - 8) || (ar >= dim - 8 && ac <= 8)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setFunc(ar + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    for (let i = 8; i < dim - 8; i++) {
      if (!isFunc[6][i]) setFunc(6, i, (i & 1) === 0);
      if (!isFunc[i][6]) setFunc(i, 6, (i & 1) === 0);
    }
    setFunc(dim - 8, 8, 1);

    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        setFunc(8, i, 0);
        setFunc(i, 8, 0);
      }
    }
    for (let i = dim - 7; i < dim; i++) setFunc(i, 8, 0);
    for (let i = dim - 8; i < dim; i++) setFunc(8, i, 0);

    if (ver >= 7) {
      let remVer = ver << 12;
      for (let i = 17; i >= 12; i--) {
        if ((remVer >>> i) & 1) remVer ^= (0x1f25 << (i - 12));
      }
      const verBits = (ver << 12) | remVer;
      for (let k = 0; k < 18; k++) {
        const bit = (verBits >>> k) & 1;
        const a = Math.floor(k / 3);
        const b = k % 3;
        setFunc(a, dim - 11 + b, bit);
        setFunc(dim - 11 + b, a, bit);
      }
    }

    let cwBitIdx = 0;
    const totalCwBits = interleaved.length * 8;
    let upward = true;
    for (let rightCol = dim - 1; rightCol >= 1; rightCol -= 2) {
      if (rightCol === 6) rightCol--;
      for (let step = 0; step < dim; step++) {
        const r = upward ? (dim - 1 - step) : step;
        for (let side = 0; side < 2; side++) {
          const c = rightCol - side;
          if (!isFunc[r][c]) {
            let bit = 0;
            if (cwBitIdx < totalCwBits) {
              const cw = interleaved[cwBitIdx >>> 3];
              bit = (cw >>> (7 - (cwBitIdx & 7))) & 1;
              cwBitIdx++;
            }
            base[r][c] = bit;
          }
        }
      }
      upward = !upward;
    }

    const applyFmtToGrid = (g, maskIdx) => {
      const fmt = _qrFormatBits(maskIdx);
      for (let i = 0; i <= 5; i++) g[8][i] = (fmt >>> (14 - i)) & 1;
      g[8][7] = (fmt >>> 8) & 1;
      g[8][8] = (fmt >>> 7) & 1;
      g[7][8] = (fmt >>> 6) & 1;
      for (let i = 0; i <= 5; i++) g[5 - i][8] = (fmt >>> (5 - i)) & 1;
      for (let i = 0; i < 7; i++) g[dim - 1 - i][8] = (fmt >>> (14 - i)) & 1;
      for (let i = 0; i < 8; i++) g[8][dim - 8 + i] = (fmt >>> (7 - i)) & 1;
    };

    let bestMask = 0;
    let bestPen = Infinity;
    let bestGrid = null;
    for (let m = 0; m < 8; m++) {
      const cand = base.map((row, r) => {
        const copy = new Uint8Array(dim);
        for (let c = 0; c < dim; c++) {
          copy[c] = isFunc[r][c] ? row[c] : (row[c] ^ (_qrMaskBit(m, r, c) ? 1 : 0));
        }
        return copy;
      });
      applyFmtToGrid(cand, m);
      const pen = _qrPenalty(cand, dim);
      if (pen < bestPen) {
        bestPen = pen;
        bestMask = m;
        bestGrid = cand;
      }
    }
    return bestGrid;
  }

  function renderSvgQr(text, size = 180) {
    const matrix = encodeQrMatrix(text);
    const dim = matrix.length;
    const quiet = 3;
    const totalMods = dim + quiet * 2;
    let rects = '';
    for (let r = 0; r < dim; r++) {
      const row = matrix[r];
      let c = 0;
      while (c < dim) {
        if (row[c] === 1) {
          let end = c + 1;
          while (end < dim && row[end] === 1) end++;
          rects += `<rect x="${c + quiet}" y="${r + quiet}" width="${end - c}" height="1" fill="#09202A"/>`;
          c = end;
        } else {
          c++;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalMods} ${totalMods}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="QR Code" style="background:#ffffff;border-radius:8px;border:1px solid #cbd5e1;display:block;margin:0 auto;"><rect x="0" y="0" width="${totalMods}" height="${totalMods}" fill="#ffffff"/>${rects}</svg>`;
  }

  /**
   * Universal 5-Format Export Helper (.xlsx, .doc, .csv, .json, Print/PDF)
   * Menghasilkan keluaran profesional berkop apotek resmi, auto-width, Rp currency,
   * AutoFilter, rumus SUM total, CSV aman UTF-8 BOM & cetak A4 rapi.
   */
  function _xlsxColLetter(idx) {
    let s = '';
    for (let n = idx + 1; n > 0; n = Math.floor((n - 1) / 26)) {
      s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    }
    return s;
  }

  function _inferColType(h) {
    if (h && h.type) {
      const t = String(h.type).toLowerCase();
      if (t === 'num' || t === 'float' || t === 'decimal') return 'decimal';
      if (t === 'str' || t === 'string') return 'text';
      return t;
    }
    const bag = (String((h && h.key) || '') + ' ' + String((h && h.label) || '')).toLowerCase();
    if (/\(rp\)|\bhpp\b|\bharga|\bomzet\b|\bmargin\b|subtotal|grand_total|diskon|biaya|nominal|hutang|piutang|valuasi/.test(bag)) return 'currency';
    if (/\(%\)|margin_pct|persen/.test(bag)) return 'percent';
    if (/^(qty|stok|awal|masuk|keluar|musnah|akhir|rasio|min_qty|poin)/.test(String((h && h.key) || '').toLowerCase()) || /\b(qty|stok|awal|masuk|keluar|musnah|akhir|rasio)\b/.test(String((h && h.label) || '').toLowerCase())) return 'int';
    if (/^(tgl|tanggal|ed_|tempo|jatuh_tempo|timestamp|waktu|batas_retur)/.test(String((h && h.key) || '').toLowerCase())) return 'date';
    if (/status|golongan|risiko|triage/.test(String((h && h.key) || '').toLowerCase())) return 'status';
    if (/zat_aktif|catatan|saran|keterangan|alamat|komposisi|deskripsi|aktivitas/.test(String((h && h.key) || '').toLowerCase())) return 'wrap';
    return 'text';
  }

  function _resolveSemanticStyle(S, val) {
    const up = String(val || '').trim().toUpperCase();
    if (!up) return null;
    if (/^(AMAN|LUNAS|AKTIF|NORMAL|BEBAS|SELESAI|SELESAI_DITERIMA|TERBIT|TERVERIFIKASI|TEPAT_WAKTU|HADIR|MASUK)$/.test(up)) return S.GOOD;
    if (/^(MENIPIS|TERBATAS|PREKURSOR|OOT|SEBAGIAN|DITERIMA_SEBAGIAN|WASPADA|MENUNGGU|MENUNGGU_BARANG|DIKIRIM_PBF|SEDANG|MENUNGGU_VERIFIKASI|TERLAMBAT|UNDERSTOCK|PERLU_PENYESUAIAN)$/.test(up) || up.includes('NEAR')) return S.WARN;
    if (/^(HABIS|KRITIS|KADALUARSA|KERAS|NARKOTIKA|PSIKOTROPIKA|VOID|RETUR|BATAL|DIBATALKAN|BELUM_LUNAS|BELUM_BAYAR|TINGGI|DANGER|BAHAYA|KELUAR|TIDAK_HADIR)$/.test(up) || up.startsWith('RETUR')) return S.DANGER;
    return null;
  }

  function _cleanExportDateStr(raw) {
    if (raw === null || raw === undefined || raw === '') return '';
    const s = String(raw).trim();
    if (!s || s === '-') return s;
    const isoDateTime = s.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (isoDateTime) {
      const base = `${isoDateTime[3]}/${isoDateTime[2]}/${isoDateTime[1]}`;
      if (isoDateTime[4] === '00' && isoDateTime[5] === '00' && (!isoDateTime[6] || isoDateTime[6] === '00')) return base;
      return `${base} ${isoDateTime[4]}:${isoDateTime[5]}`;
    }
    const isoDateOnly = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDateOnly) return `${isoDateOnly[3]}/${isoDateOnly[2]}/${isoDateOnly[1]}`;
    const dmyDash = s.match(/^(\d{2})-(\d{2})-(\d{4})(.*)$/);
    if (dmyDash) return `${dmyDash[1]}/${dmyDash[2]}/${dmyDash[3]}${dmyDash[4] ? ' ' + dmyDash[4].trim() : ''}`;
    return s;
  }

  function _coerceNumericExportVal(raw, colType) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw !== 'string') return null;
    const s = raw.trim();
    if (!s || s === '-') return null;
    if (!['currency', 'int', 'percent', 'decimal'].includes(colType)) return null;
    if (/^-?\d+(\.\d+)?$/.test(s)) {
      const n = Number(s);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  }

  function _csvSafeCell(val) {
    if (val === null || val === undefined) return '""';
    let s = String(val).replace(/\r?\n/g, ' ');
    const isNegativeNumber = /^-\d+(\.\d+)?$/.test(s);
    if (!isNegativeNumber && /^\s*[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function _safeSheetTabName(rawTitle) {
    const clean = String(rawTitle || 'Laporan').replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim();
    return (clean || 'Laporan').slice(0, 31);
  }

  function _safeExportFilename(base) {
    return String(base || 'Export_ONS_Farma').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_').replace(/^_+|_+$/g, '') || 'Export_ONS_Farma';
  }

  function exportDataset(format, title, filenameBase, headers, rows, options) {
    const opts = options || {};
    const cfgExp = getStoreSettings ? getStoreSettings() : {};
    if (!canSeeFinancialCost() && cfgExp.lock_kasir_export !== false && !opts.allowKasirExport) {
      showToast('Akses Export Database dibatasi khusus Pemilik / APJ.', 'warn');
      return false;
    }
    const fmtRaw = String(format || 'xlsx').toLowerCase();
    const fmt = (fmtRaw === 'excel' || fmtRaw === 'xls') ? 'xlsx' : (fmtRaw === 'word' ? 'doc' : fmtRaw);
    const safeFileBase = _safeExportFilename(filenameBase);

    if (fmt === 'xlsx' && !global.ONSXlsxExport) {
      if (typeof global.ensureErpGroup === 'function' && !opts._retryXlsxLoad) {
        showToast('Menyiapkan modul Excel (.xlsx)...', 'info');
        global.ensureErpGroup('xlsx').then(() => {
          if (global.ONSXlsxExport) exportDataset(fmt, title, filenameBase, headers, rows, Object.assign({}, opts, { _retryXlsxLoad: true }));
          else showToast('Modul Excel (.xlsx) gagal dimuat. Coba format CSV atau Print/PDF.', 'err');
        }).catch(() => showToast('Modul Excel (.xlsx) gagal dimuat.', 'err'));
        return false;
      }
      showToast('Modul Excel (.xlsx) belum tersedia.', 'warn');
      return false;
    }

    const normHeaders = (Array.isArray(headers) ? headers : []).map((h, i) => {
      if (typeof h === 'string') return { key: '__col_' + i, label: h, _rawIdx: i };
      return Object.assign({}, h);
    });
    normHeaders.forEach((h) => { h._type = _inferColType(h); });

    const srcRows = Array.isArray(rows) ? rows : [];
    const cleanRows = srcRows.map((r) => normHeaders.map((h) => {
      let val;
      if (Array.isArray(r) && typeof h._rawIdx === 'number') {
        val = r[h._rawIdx] !== undefined && r[h._rawIdx] !== null ? r[h._rawIdx] : '';
      } else {
        val = r && h.key ? r[h.key] : '';
        val = val !== undefined && val !== null ? val : '';
      }
      const numCoerced = _coerceNumericExportVal(val, h._type);
      if (numCoerced !== null) return numCoerced;
      if (val instanceof Date) {
        const c = _witaClock(val);
        return c ? _cleanExportDateStr(c.ymd + (c.hms && c.hms !== '00:00:00' ? (' ' + c.hms) : '')) : formatTgl(val, false);
      }
      if (h._type === 'date' && typeof val === 'string') return _cleanExportDateStr(val);
      if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(val.trim())) return _cleanExportDateStr(val);
      return val;
    }));

    const prof = getStoreProfile();
    const usahaNama = prof.nama_usaha || 'Apotek ONS Farma';
    const siaNo = prof.no_sia || '-';
    const alamatLine = [prof.alamat_usaha, prof.kota].filter(Boolean).join(', ');
    const userName = (AppState.user && AppState.user.nama_lengkap) || prof.nama_pemilik || 'Petugas Apotek';
    const stampText = (() => {
      try {
        return new Date().toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }) + ' WITA';
      } catch (_) {
        const c = _witaClock(new Date());
        return c ? `${c.day}/${c.month}/${c.year} ${c.hms} WITA` : new Date().toLocaleString('id-ID');
      }
    })();
    const colCount = Math.max(1, normHeaders.length);
    const lastCol = _xlsxColLetter(colCount - 1);
    const hasSum = normHeaders.some((h) => h.sum === true) && cleanRows.length > 0;

    if (fmt === 'xlsx' && global.ONSXlsxExport) {
      const S = global.ONSXlsxExport.STYLE;
      const colWidths = normHeaders.map((h, cIdx) => {
        const lbl = String(h.label || '');
        const minHeaderW = lbl.length <= 16 ? (lbl.length + 3) : Math.max(16, Math.ceil(lbl.length / 2) + 4);
        let maxDataW = 0;
        const limitSample = Math.min(cleanRows.length, 250);
        for (let r = 0; r < limitSample; r++) {
          const val = cleanRows[r][cIdx];
          let strLen = String(val === null || val === undefined ? '' : val).length;
          if (h._type === 'currency' && typeof val === 'number') {
            strLen = ('Rp ' + (val < 0 ? '-' : '') + Math.round(Math.abs(val)).toLocaleString('id-ID')).length + 2;
          } else if ((h._type === 'int' || h._type === 'decimal') && typeof val === 'number') {
            strLen = val.toLocaleString('id-ID').length + 2;
          }
          if (strLen > maxDataW) maxDataW = strLen;
        }
        if (h.sum && h._type === 'currency') {
          const sumVal = cleanRows.reduce((acc, r) => acc + (Number(r[cIdx]) || 0), 0);
          const sumLen = ('Rp ' + (sumVal < 0 ? '-' : '') + Math.round(Math.abs(sumVal)).toLocaleString('id-ID')).length + 3;
          if (sumLen > maxDataW) maxDataW = sumLen;
        }
        const typeFloor = h._type === 'currency' ? 17 : (h._type === 'date' ? 13 : (h._type === 'int' ? 8 : 10));
        const reqMin = Math.max(Number(h.width || 0), minHeaderW, typeFloor);
        const target = (h._type === 'wrap' || h.wrap) ? Math.max(reqMin, Math.min(44, maxDataW + 2)) : Math.max(reqMin, maxDataW + 2);
        return Math.min(46, Math.max(6, target));
      });

      const totalColWidths = colWidths.reduce((s, w) => s + w, 0);
      const titleFull = String(title || 'Laporan').toLowerCase().includes(usahaNama.toLowerCase())
        ? String(title || 'Laporan')
        : `${title} - ${usahaNama}`;
      const titleRow = [global.ONSXlsxExport.cell(titleFull.toUpperCase(), S.TITLE)];
      const subText = opts.subtitle
        ? `${usahaNama} | SIA: ${siaNo} | ${opts.subtitle}`
        : `${usahaNama} | SIA: ${siaNo} | Dicetak: ${stampText} | Oleh: ${userName} | Total Data: ${cleanRows.length} baris`;
      const subRow = [global.ONSXlsxExport.cell(subText, S.SUBTITLE)];
      for (let pad = 1; pad < colCount; pad++) {
        titleRow.push(global.ONSXlsxExport.cell('', S.TITLE));
        subRow.push(global.ONSXlsxExport.cell('', S.SUBTITLE));
      }

      const maxHdrLines = normHeaders.reduce((mx, h, i) => {
        const w = Math.max(6, (colWidths[i] || 14) - 2);
        const lines = Math.max(1, Math.ceil(String(h.label || '').length / w));
        return Math.max(mx, lines);
      }, 1);
      const subLines = Math.max(1, Math.ceil(subText.length / Math.max(45, totalColWidths - 4)));
      const titleLines = Math.max(1, Math.ceil(titleFull.length / Math.max(35, totalColWidths * 0.72)));
      const rowHeights = {
        1: Math.min(54, 24 + (titleLines - 1) * 18),
        2: Math.min(54, 16 + subLines * 11),
        3: Math.min(48, 20 + (maxHdrLines - 1) * 13)
      };

      const wrapStyleAlt = S.WRAP_ALT || S.TEXT_ALT;
      const dataRows = cleanRows.length ? cleanRows.map((row, rIdx) => {
        const alt = rIdx % 2 === 1;
        let maxLines = 1;
        const built = row.map((val, cIdx) => {
          const h = normHeaders[cIdx];
          const w = colWidths[cIdx] || 20;
          const isNumericVal = typeof val === 'number' && Number.isFinite(val);
          if (h._type === 'currency' && isNumericVal) {
            return global.ONSXlsxExport.cell(val, alt ? S.CURRENCY_ALT : S.CURRENCY, 'n');
          }
          if (h._type === 'percent' && isNumericVal) {
            return global.ONSXlsxExport.cell(val, alt ? S.PERCENT_ALT : S.PERCENT, 'n');
          }
          if (h._type === 'int' && isNumericVal) {
            return global.ONSXlsxExport.cell(val, alt ? S.INT_ALT : S.INT, 'n');
          }
          if (h._type === 'decimal' && isNumericVal) {
            return global.ONSXlsxExport.cell(val, alt ? (S.DEC_ALT || S.INT_ALT) : (S.DEC || S.INT), 'n');
          }
          if (isNumericVal) {
            const useDec = val % 1 !== 0;
            return global.ONSXlsxExport.cell(val, useDec ? (alt ? (S.DEC_ALT || S.INT_ALT) : (S.DEC || S.INT)) : (alt ? S.INT_ALT : S.INT), 'n');
          }
          if (h._type === 'status') {
            const sem = _resolveSemanticStyle(S, val);
            if (sem !== null) return global.ONSXlsxExport.cell(val, sem);
          }
          if (h._type === 'date' && /^\d{2}\/\d{2}\/\d{4}(\s+\d{2}:\d{2})?$/.test(String(val || ''))) {
            return global.ONSXlsxExport.cell(String(val), alt ? S.DATE_ALT : S.DATE);
          }
          const txt = String(val === null || val === undefined ? '' : val);
          const charsPerLine = Math.max(8, w - 2);
          const explicitNewlines = txt.split(/\r?\n/);
          let lines = 0;
          explicitNewlines.forEach((seg) => { lines += Math.max(1, Math.ceil(seg.length / charsPerLine)); });
          if (lines > maxLines) maxLines = Math.min(lines, 6);
          if (h._type === 'wrap' || h.wrap || lines > 1) {
            return global.ONSXlsxExport.cell(txt, alt ? wrapStyleAlt : S.WRAP);
          }
          return global.ONSXlsxExport.cell(txt, alt ? S.TEXT_ALT : S.TEXT);
        });
        rowHeights[4 + rIdx] = Math.min(108, Math.max(20, 15 + (maxLines - 1) * 14));
        return built;
      }) : [[global.ONSXlsxExport.cell(opts.emptyMessage || 'Belum ada data tersedia untuk diekspor pada tampilan ini.', S.INFO)]];

      const sheetRows = [
        titleRow,
        subRow,
        normHeaders.map((h) => global.ONSXlsxExport.cell(h.label, S.HEADER)),
        ...dataRows
      ];

      if (hasSum) {
        const firstDataExcelRow = 4;
        const lastDataExcelRow = 3 + cleanRows.length;
        const totalRowIndex = lastDataExcelRow + 1;
        rowHeights[totalRowIndex] = 24;
        const sumRow = normHeaders.map((h, cIdx) => {
          if (cIdx === 0 && !h.sum) {
            return global.ONSXlsxExport.cell(`TOTAL (${cleanRows.length} BARIS)`, S.TOTAL_TEXT);
          }
          if (h.sum) {
            const sumVal = cleanRows.reduce((acc, r) => acc + (Number(r[cIdx]) || 0), 0);
            const letter = _xlsxColLetter(cIdx);
            const styleId = h._type === 'currency' ? S.TOTAL_CURRENCY : S.TOTAL_INT;
            return global.ONSXlsxExport.cell(sumVal, styleId, 'n', `SUM(${letter}${firstDataExcelRow}:${letter}${lastDataExcelRow})`);
          }
          return global.ONSXlsxExport.cell('', S.TOTAL_TEXT);
        });
        sheetRows.push(sumRow);
      }

      const merges = [`A1:${lastCol}1`, `A2:${lastCol}2`];
      if (!cleanRows.length && colCount > 1) merges.push(`A4:${lastCol}4`);

      const primarySheet = {
        name: _safeSheetTabName(opts.sheetName || title),
        freezeRows: 3,
        widths: colWidths,
        rowHeights,
        merges,
        autoFilter: cleanRows.length ? `A3:${lastCol}${3 + cleanRows.length}` : '',
        rows: sheetRows
      };
      const allSheets = [primarySheet].concat(Array.isArray(opts.extraSheets) ? opts.extraSheets : []);
      global.ONSXlsxExport.download(allSheets, safeFileBase + '.xlsx', { title, creator: usahaNama });
      showToast('File Excel (.xlsx) rapi berhasil diunduh.', 'ok');
      return;
    }

    if (fmt === 'csv') {
      const lines = [normHeaders.map((h) => _csvSafeCell(h.label)).join(',')];
      cleanRows.forEach((r) => lines.push(r.map((v) => _csvSafeCell(v)).join(',')));
      _triggerDownload(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), safeFileBase + '.csv');
      showToast('File CSV (UTF-8 BOM) berhasil diunduh.', 'ok');
      return;
    }

    if (fmt === 'json') {
      _triggerDownload(new Blob([JSON.stringify(srcRows, null, 2)], { type: 'application/json;charset=utf-8' }), safeFileBase + '.json');
      showToast('File JSON berhasil diunduh.', 'ok');
      return;
    }

    const formatHtmlVal = (val, h) => {
      if (val === null || val === undefined || val === '') return '-';
      if (typeof val === 'number' && Number.isFinite(val)) {
        if (h._type === 'currency') return rp(val);
        if (h._type === 'percent') return val.toFixed(1) + '%';
        return val.toLocaleString('id-ID');
      }
      if (h._type === 'date') return esc(_cleanExportDateStr(val));
      return esc(val);
    };

    const totalFooterHtml = hasSum ? `<tfoot><tr style="background:#EAF2FF;font-weight:700;color:#0F172A;">
      ${normHeaders.map((h, cIdx) => {
        if (cIdx === 0 && !h.sum) return `<td style="padding:7px;border:1px solid #CBD5E1;">TOTAL (${cleanRows.length} BARIS)</td>`;
        if (h.sum) {
          const sumVal = cleanRows.reduce((acc, r) => acc + (Number(r[cIdx]) || 0), 0);
          return `<td style="padding:7px;border:1px solid #CBD5E1;text-align:right;font-family:monospace;white-space:nowrap;">${h._type === 'currency' ? rp(sumVal) : sumVal.toLocaleString('id-ID')}</td>`;
        }
        return `<td style="padding:7px;border:1px solid #CBD5E1;"></td>`;
      }).join('')}
    </tr></tfoot>` : '';

    const htmlDoc = `<style>@page{size:A4 landscape;margin:12mm;}body{font-family:Arial,Helvetica,sans-serif;color:#0F172A;}thead{display:table-header-group;}tfoot{display:table-row-group;}tr{page-break-inside:avoid;break-inside:avoid;}</style>
      <div class="ons-export-doc" style="font-family:Arial,Helvetica,sans-serif;color:#0F172A;max-width:100%;">
        <table style="width:100%;border:0;border-bottom:2px solid #09202A;border-collapse:collapse;margin-bottom:10px;">
          <tr>
            <td style="width:68%;vertical-align:bottom;padding:0 0 8px 0;border:0;">
              <div style="font-size:15px;font-weight:800;letter-spacing:0.2px;color:#09202A;">${esc(title)}</div>
              <div style="font-size:11px;font-weight:700;color:#0050CA;margin-top:2px;">${esc(usahaNama.toUpperCase())}${alamatLine ? (' &bull; ' + esc(alamatLine)) : ''}</div>
              <div style="font-size:10px;color:#475569;">No. SIA: ${esc(siaNo)} &bull; APJ: ${esc(prof.nama_pemilik || '-')} (SIPA: ${esc(prof.sipa_pemilik || '-')})</div>
            </td>
            <td style="width:32%;text-align:right;vertical-align:bottom;padding:0 0 8px 0;border:0;font-size:10px;color:#475569;">
              <div>Dicetak: <b>${esc(stampText)}</b></div>
              <div>Oleh: <b>${esc(userName)}</b></div>
              <div>Jumlah Data: <b>${cleanRows.length} baris</b></div>
            </td>
          </tr>
        </table>
        <table border="1" cellspacing="0" cellpadding="6" style="width:100%;border-collapse:collapse;font-size:10px;table-layout:auto;">
          <thead>
            <tr style="background:#09202A;color:#FFFFFF;">
              ${normHeaders.map((h) => {
                const isNum = h._type === 'currency' || h._type === 'int' || h._type === 'percent' || h._type === 'decimal';
                return `<th style="padding:6px 5px;border:1px solid #334155;text-align:${isNum ? 'right' : 'left'};vertical-align:middle;">${esc(h.label)}</th>`;
              }).join('')}
            </tr>
          </thead>
          <tbody>
            ${cleanRows.length ? cleanRows.map((r, rIdx) => `<tr style="background:${rIdx % 2 ? '#F8FAFC' : '#FFFFFF'};">
              ${r.map((v, cIdx) => {
                const h = normHeaders[cIdx];
                const isNum = (h._type === 'currency' || h._type === 'int' || h._type === 'percent' || h._type === 'decimal') && typeof v === 'number';
                return `<td style="padding:5px;border:1px solid #CBD5E1;vertical-align:top;text-align:${isNum ? 'right' : 'left'};${isNum ? 'font-family:monospace;white-space:nowrap;' : 'word-break:break-word;'}">${formatHtmlVal(v, h)}</td>`;
              }).join('')}
            </tr>`).join('') : `<tr><td colspan="${colCount}" style="padding:14px;text-align:center;color:#64748B;">${esc(opts.emptyMessage || 'Belum ada data tersedia untuk ditampilkan.')}</td></tr>`}
          </tbody>
          ${totalFooterHtml}
        </table>
        <table style="width:100%;border:0;border-collapse:collapse;margin-top:16px;font-size:10px;color:#475569;">
          <tr>
            <td style="width:65%;vertical-align:bottom;border:0;padding:0;">Dokumen dihasilkan secara otomatis oleh Sistem ${esc(usahaNama)}.</td>
            <td style="width:35%;text-align:center;vertical-align:bottom;border:0;padding:0;">
              <div>${esc(prof.kota || 'Lokasi Apotek')}, ${esc((() => { try { return new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Makassar' }); } catch (_) { const c = _witaClock(new Date()); return c ? c.ymd : ''; } })())}</div>
              <div style="height:28px;"></div>
              <div style="font-weight:700;color:#0F172A;text-decoration:underline;">${esc(prof.nama_pemilik || 'Apoteker Penanggung Jawab')}</div>
              <div>SIPA: ${esc(prof.sipa_pemilik || '-')}</div>
            </td>
          </tr>
        </table>
      </div>`;

    if (fmt === 'doc') {
      const wordHtml = `\ufeff<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(title)}</title><!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]--><style>@page WordSection1{size:29.7cm 21.0cm;mso-page-orientation:landscape;margin:1.2cm;}div.ons-export-doc{page:WordSection1;}</style></head><body>${htmlDoc}</body></html>`;
      _triggerDownload(new Blob([wordHtml], { type: 'application/msword;charset=utf-8' }), safeFileBase + '.doc');
      showToast('Dokumen Word (.doc) rapi berhasil diunduh.', 'ok');
      return;
    }

    printHtmlZone(htmlDoc);
  }

  function _triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
  }

  let _printZoneTimer = null;
  let _printZonePreTimer = null;
  let _printZoneFocusTimer = null;
  let _printZoneCleanupFn = null;

  function printHtmlZone(arg1, arg2, arg3) {
    let htmlContent = '';
    let opts = {};
    if (typeof arg2 === 'string' && arg2.includes('<')) {
      htmlContent = arg2;
      opts = (arg3 && typeof arg3 === 'object') ? arg3 : {};
    } else if (typeof arg1 === 'string' && !arg1.includes('<') && typeof document !== 'undefined') {
      const targetEl = document.getElementById(arg1);
      htmlContent = targetEl ? targetEl.outerHTML : arg1;
      opts = (arg3 && typeof arg3 === 'object') ? arg3 : ((arg2 && typeof arg2 === 'object') ? arg2 : {});
    } else {
      htmlContent = String(arg1 || '');
      opts = (arg2 && typeof arg2 === 'object') ? arg2 : {};
    }
    if (opts && opts.widthMm) {
      htmlContent = `<style>@page{margin:4mm;}</style><div style="width:${Number(opts.widthMm)}mm;max-width:100%;margin:0 auto;">${htmlContent}</div>`;
    }
    if (typeof _printZoneCleanupFn === 'function') {
      try { _printZoneCleanupFn(); } catch (_) {}
    }
    let zone = document.getElementById('onsPrintZone');
    if (!zone) {
      zone = document.createElement('div');
      zone.id = 'onsPrintZone';
      zone.setAttribute('aria-hidden', 'true');
      document.body.appendChild(zone);
    }
    zone.removeAttribute('style');
    zone.innerHTML = htmlContent;
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.add('ons-is-printing');
    }
    let cleaned = false;
    const onVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') cleanup();
    };
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (_printZonePreTimer) { clearTimeout(_printZonePreTimer); _printZonePreTimer = null; }
      if (_printZoneTimer) { clearTimeout(_printZoneTimer); _printZoneTimer = null; }
      if (_printZoneFocusTimer) { clearTimeout(_printZoneFocusTimer); _printZoneFocusTimer = null; }
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('afterprint', cleanup);
        window.removeEventListener('focus', cleanup);
      }
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      if (_printZoneCleanupFn === cleanup) _printZoneCleanupFn = null;
      if (zone) zone.innerHTML = '';
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.remove('ons-is-printing');
      }
    };
    _printZoneCleanupFn = cleanup;
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('afterprint', cleanup, { once: true });
    }
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    _printZonePreTimer = setTimeout(() => {
      _printZonePreTimer = null;
      if (cleaned) return;
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
        _printZoneFocusTimer = setTimeout(() => {
          _printZoneFocusTimer = null;
          if (!cleaned && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('focus', cleanup, { once: true });
          }
        }, 300);
        if (_printZoneFocusTimer && typeof _printZoneFocusTimer.unref === 'function') _printZoneFocusTimer.unref();
        _printZoneTimer = setTimeout(cleanup, 15000);
        if (_printZoneTimer && typeof _printZoneTimer.unref === 'function') _printZoneTimer.unref();
      }
    }, 150);
  }

  /**
   * Thermal ESC/POS Bluetooth Connector ringan
   */
  const ThermalPrinter = {
    characteristic: null,
    deviceName: '',
    _device: null,
    _onDisconnected: null,
    async connect() {
      if (!navigator.bluetooth) {
        showToast('Browser/perangkat tidak mendukung Web Bluetooth. Gunakan dialog Cetak Struk 58/80mm.', 'warn');
        return;
      }
      try {
        const dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb'] });
        const server = await dev.gatt.connect();
        const svc = await server.getPrimaryService('000018f0-0000-1000-8000-00805f9b34fb');
        const chars = await svc.getCharacteristics();
        this.characteristic = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse) || chars[0];
        this.deviceName = dev.name || 'Thermal 58mm';
        if (this._device && this._device !== dev && this._onDisconnected && typeof this._device.removeEventListener === 'function') {
          try { this._device.removeEventListener('gattserverdisconnected', this._onDisconnected); } catch (_) {}
        }
        if (!this._onDisconnected) {
          this._onDisconnected = () => {
            this.characteristic = null;
            this.deviceName = '';
            this._device = null;
            if (typeof global.renderActiveView === 'function') {
              try { global.renderActiveView(); } catch (_) {}
            }
          };
        }
        if (dev && typeof dev.addEventListener === 'function') {
          if (typeof dev.removeEventListener === 'function') {
            try { dev.removeEventListener('gattserverdisconnected', this._onDisconnected); } catch (_) {}
          }
          dev.addEventListener('gattserverdisconnected', this._onDisconnected);
        }
        this._device = dev || null;
        showToast('Printer Bluetooth terhubung: ' + this.deviceName, 'ok');
      } catch (e) {
        showToast('Koneksi printer dibatalkan atau gagal: ' + e.message, 'warn');
      }
    },
    async _writeBytesChunked(uint8Arr) {
      if (!this.characteristic) return;
      const props = this.characteristic.properties || {};
      let useNoResp = typeof this.characteristic.writeValueWithoutResponse === 'function'
        && (props.writeWithoutResponse || !props.write);
      const hasWithResp = typeof this.characteristic.writeValueWithResponse === 'function';
      let fellBackToWithResp = false;
      const delayMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      try {
        for (let i = 0; i < uint8Arr.length; i += 20) {
          const chunk = uint8Arr.slice(i, i + 20);
          if (useNoResp) {
            try {
              await this.characteristic.writeValueWithoutResponse(chunk);
            } catch (chunkErr) {
              if (!fellBackToWithResp && hasWithResp) {
                fellBackToWithResp = true;
                useNoResp = false;
                await this.characteristic.writeValueWithResponse(chunk);
              } else {
                throw chunkErr;
              }
            }
            if (useNoResp && i + 20 < uint8Arr.length) await delayMs(20);
          } else if (hasWithResp) {
            await this.characteristic.writeValueWithResponse(chunk);
          } else {
            await this.characteristic.writeValue(chunk);
          }
        }
      } catch (err) {
        this.characteristic = null;
        this.deviceName = '';
        this._device = null;
        if (typeof global.renderActiveView === 'function') {
          try { global.renderActiveView(); } catch (_) {}
        }
        throw err;
      }
    },
    async printReceiptText(text) {
      if (!this.characteristic) {
        printHtmlZone(`<div style="width:58mm;font-family:monospace;font-size:11px;white-space:pre-wrap;line-height:1.35;">${esc(text)}</div>`);
        return;
      }
      const enc = new TextEncoder().encode('\x1B\x40' + text + '\n\n\n\x1D\x56\x42\x00');
      await this._writeBytesChunked(enc);
      showToast('Struk terkirim ke printer Bluetooth!', 'ok');
    },
    async printRawBytes(bytes) {
      if (!this.characteristic) {
        await this.connect();
        if (!this.characteristic) return;
      }
      const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
      await this._writeBytesChunked(arr);
      showToast('Perintah ESC/POS RAW terkirim ke printer Bluetooth!', 'ok');
    }
  };


  const SETTINGS_CACHE_KEY = 'ons_farma_store_settings_v1';

  function defaultStoreSettings() {
    return {
      pembukuan_pkp: false,
      sembunyikan_trx_batal: true,
      cegah_pembukuan_mundur: false,
      tgl_tutup_buku: '',
      format_no_transaksi: 'STANDAR',

      sembunyikan_saldo_kas_non_admin: true,
      sembunyikan_omzet_non_admin: false,
      sembunyikan_hpp_non_admin: true,
      cegah_ubah_harga_non_admin: true,

      allow_negative_stock: false,
      allow_neg_mutasi: false,
      allow_neg_batal: true,

      peringatan_rugi: 'KLIK_BAYAR',
      cegah_penjualan_rugi: true,
      tempo_piutang_hari: 30,
      cegah_jual_piutang_macet: true,

      auto_save_hold_server: true,
      allow_split_payment: true,
      pembulatan_kasir: 100,
      arah_pembulatan: 'TERDEKAT',
      blind_cash_count: true,
      wajib_buka_shift: true,
      max_active_shifts: 2,
      idle_lock_minutes: 15,
      max_kasir_discount_pct: 10,
      lock_kasir_export: true,

      pos_show_embalase: true,
      pos_show_tuslah: true,
      pos_show_diskon_faktur: true,
      pos_show_voucher: true,
      pos_show_ongkir: false,
      pos_show_biaya_lain: true,
      pos_show_add_pelanggan: true,
      pos_show_add_dokter: true,
      pos_show_sales: true,
      pos_show_kanal_jual: true,
      pos_show_resep: true,
      pos_show_piutang: true,

      min_ed_terima_bulan: 6,
      min_ed_jual_bulan: 3,

      blind_stock_opname: true,
      opname_routine_days: 14,
      opname_per_shift: false,

      wajib_foto_presensi: true,
      wajib_gps_presensi: true,
      toleransi_terlambat_menit: 15,
      zona_waktu: 'WITA'
    };
  }

  function loadCachedSettings() {
    try {
      const raw = _readStoreLsOrPreview(SETTINGS_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return Object.assign({}, defaultStoreSettings(), parsed);
        }
      }
    } catch (e) {}
    return defaultStoreSettings();
  }

  function getStoreSettings() {
    if (AppState.storeSettings) return AppState.storeSettings;
    AppState.storeSettings = loadCachedSettings();
    return AppState.storeSettings;
  }

  function setStoreSettings(s, opts) {
    const src = (s && typeof s === 'object') ? s : {};
    const clearList = (opts && Array.isArray(opts.clearQrisFields)) ? opts.clearQrisFields : [];
    const base = getStoreSettings();
    const merged = Object.assign({}, defaultStoreSettings(), base || {}, src);
    _QRIS_CONFIG_KEYS.forEach((k) => {
      if (clearList.indexOf(k) !== -1 || (Object.prototype.hasOwnProperty.call(src, k) && src[k] === null)) {
        merged[k] = '';
        _qrisCfgExplicitSeq[k] = ++_qrisFieldWriteSeq;
      } else if (Object.prototype.hasOwnProperty.call(src, k)) {
        merged[k] = String(src[k] == null ? '' : src[k]).trim();
        _qrisCfgExplicitSeq[k] = ++_qrisFieldWriteSeq;
      }
    });
    AppState.storeSettings = merged;
    if (AppState && AppState._isLocalBackupPreview) {
      if (AppState._previewBackupStorage && typeof AppState._previewBackupStorage === 'object') {
        try { AppState._previewBackupStorage[SETTINGS_CACHE_KEY] = JSON.stringify(merged); } catch (_) {}
      }
      return merged;
    }
    try { localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(merged)); } catch (e) {}
    return merged;
  }

  function applySyncedConfigExtras(cfg, opts) {
    if (!cfg || typeof cfg !== 'object') return;
    const isPreview = Boolean(AppState && AppState._isLocalBackupPreview);
    const previewMap = (isPreview && AppState._previewBackupStorage && typeof AppState._previewBackupStorage === 'object')
      ? AppState._previewBackupStorage
      : null;
    const writeExtra = (lsKey, val) => {
      if (isPreview) {
        if (previewMap) {
          try { previewMap[lsKey] = JSON.stringify(val); } catch (_) {}
        }
        return;
      }
      try { localStorage.setItem(lsKey, JSON.stringify(val)); } catch (_) {}
    };
    const syncLsList = (lsKey, stateKey, arr) => {
      if (!Array.isArray(arr)) return;
      writeExtra(lsKey, arr);
      if (stateKey && AppState) AppState[stateKey] = arr.slice();
    };
    syncLsList('ons_master_kategori_v1', 'masterKategori', cfg.master_kategori);
    syncLsList('ons_master_satuan_v1', 'masterSatuan', cfg.master_satuan);
    syncLsList('ons_master_rak_v1', 'masterRak', cfg.master_rak);
    syncLsList('ons_master_gudang_v1', 'masterGudang', cfg.master_gudang);
    syncLsList('ons_master_kat_pelanggan_v1', 'masterKategoriPelanggan', cfg.master_kat_pelanggan);
    syncLsList('ons_master_pajak_v1', 'masterPajak', cfg.master_pajak);
    syncLsList('ons_payment_channels_v1', null, cfg.payment_channels);
    syncLsList('ons_custom_roles', null, cfg.custom_roles);
    if (cfg.role_perms_overrides && typeof cfg.role_perms_overrides === 'object') {
      writeExtra('ons_role_perms_overrides', cfg.role_perms_overrides);
    }
    if (Array.isArray(cfg.sales_staff)) {
      writeExtra('ONS_SALES_STAFF_V1', cfg.sales_staff);
    }
    if (cfg.anl_po_cfg && typeof cfg.anl_po_cfg === 'object') {
      writeExtra('ons_anl_po_cfg', cfg.anl_po_cfg);
    }
    const skipPosRounding = Boolean(opts && opts.preservePosRounding);
    if (!skipPosRounding && (cfg.pembulatan_kasir !== undefined || cfg.arah_pembulatan !== undefined || (cfg.pos_rounding && typeof cfg.pos_rounding === 'object'))) {
      const prevR = getPosRoundingConfig ? getPosRoundingConfig() : { nominal: 100, arah: 'terdekat' };
      const rObj = (cfg.pos_rounding && typeof cfg.pos_rounding === 'object') ? cfg.pos_rounding : {};
      const nom = cfg.pembulatan_kasir !== undefined ? Number(cfg.pembulatan_kasir || 0) : (rObj.nominal !== undefined ? Number(rObj.nominal || 0) : prevR.nominal);
      const rawA = String(cfg.arah_pembulatan || rObj.arah || prevR.arah || 'terdekat').toLowerCase();
      const arah = (rawA === 'up' || rawA === 'atas' || rawA === 'keatas') ? 'keatas' : ((rawA === 'down' || rawA === 'bawah' || rawA === 'kebawah') ? 'kebawah' : 'terdekat');
      writeExtra('ons_farma_pos_rounding_v1', { nominal: nom, arah });
    }
  }

  function syncConfigPatch(patchObj, opts) {
    if (AppState && AppState._isLocalBackupPreview) {
      const prevErr = new Error('Mode Pratinjau Backup Lokal hanya dapat dibaca (read-only). Klik "Keluar Pratinjau & Muat Data Live" untuk menyimpan data.');
      prevErr.statusCode = 403;
      prevErr.code = 403;
      prevErr.isPreviewBlocked = true;
      return Promise.reject(prevErr);
    }
    const api = (typeof global !== 'undefined' && global.ONSApi) ? global.ONSApi : (typeof window !== 'undefined' ? window.ONSApi : null);
    const ses = (api && typeof api.getSession === 'function') ? api.getSession() : null;
    const role = getRole();
    const defBr = String((typeof global !== 'undefined' && global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const activeCab = String((AppState && AppState.cabangId) || (ses && ses.cabang_id) || defBr).trim() || defBr;
    const targetCab = String((opts && opts.cabang_id !== undefined) ? opts.cabang_id : defBr).trim() || defBr;
    if (role !== 'Pemilik' && (activeCab !== defBr || targetCab !== defBr)) {
      return Promise.reject(new Error(`Akses ditolak: ${role || 'Staf'} di cabang sekunder (${activeCab}) tidak berwenang mengubah konfigurasi global.`));
    }

    const lsKeys = [
      SETTINGS_CACHE_KEY,
      'ons_master_kategori_v1',
      'ons_master_satuan_v1',
      'ons_master_rak_v1',
      'ons_master_gudang_v1',
      'ons_master_kat_pelanggan_v1',
      'ons_master_pajak_v1',
      'ons_payment_channels_v1',
      'ons_custom_roles',
      'ons_role_perms_overrides',
      'ONS_SALES_STAFF_V1',
      'ons_anl_po_cfg',
      'ons_farma_pos_rounding_v1'
    ];
    let prevSettings = null;
    try { prevSettings = AppState.storeSettings ? JSON.parse(JSON.stringify(AppState.storeSettings)) : null; } catch (_) { prevSettings = AppState.storeSettings || null; }
    const arrKeys = ['masterKategori', 'masterSatuan', 'masterRak', 'masterGudang', 'masterKategoriPelanggan', 'masterPajak'];
    const prevArrs = {};
    arrKeys.forEach((ak) => {
      try { prevArrs[ak] = Array.isArray(AppState[ak]) ? JSON.parse(JSON.stringify(AppState[ak])) : AppState[ak]; } catch (_) { prevArrs[ak] = AppState[ak]; }
    });
    const prevLs = {};
    if (typeof localStorage !== 'undefined') {
      lsKeys.forEach((k) => {
        try { prevLs[k] = localStorage.getItem(k); } catch (_) { prevLs[k] = undefined; }
      });
    }
    const restoreSnapshot = () => {
      AppState.storeSettings = prevSettings;
      arrKeys.forEach((ak) => {
        AppState[ak] = prevArrs[ak];
      });
      if (typeof localStorage !== 'undefined') {
        lsKeys.forEach((k) => {
          try {
            if (prevLs[k] === undefined) return;
            if (prevLs[k] === null) localStorage.removeItem(k);
            else localStorage.setItem(k, prevLs[k]);
          } catch (_) {}
        });
      }
    };

    const merged = setStoreSettings(patchObj || {});
    applySyncedConfigExtras(merged);
    try {
      if (api && typeof api.callApi === 'function' && ses) {
        if (role === 'Pemilik' || role === 'APJ') {
          const callPromise = api.callApi(
            'profil.save',
            { cabang_id: targetCab, config_json: JSON.stringify(merged) },
            { isWrite: true, cabang_id: targetCab }
          );
          return Promise.resolve(callPromise).then((res) => {
            if (res && res.ok === false) {
              throw new Error(res.error || res.message || 'Gagal menyinkronkan konfigurasi ke server.');
            }
            return res;
          }).catch((syncErr) => {
            restoreSnapshot();
            throw syncErr;
          });
        }
      }
    } catch (syncErr) {
      restoreSnapshot();
      return Promise.reject(syncErr);
    }
    return Promise.resolve(merged);
  }

  function normalizeStatusPkp(v) {
    const raw = String(v || '').trim().toUpperCase();
    if (!raw || raw.indexOf('NON') >= 0) return 'NON_PKP';
    if (raw === 'PKP' || raw.indexOf('PKP') === 0 || raw.indexOf('PPN') >= 0) return 'PKP';
    return 'NON_PKP';
  }

  function _hasExplicitPembukuanPkpFlag(cfg) {
    if (!cfg || typeof cfg !== 'object' || typeof cfg.pembukuan_pkp !== 'boolean') return false;
    if (cfg.pembukuan_pkp === true) return true;
    try {
      if (_readStoreLsOrPreview(SETTINGS_CACHE_KEY) !== null) return true;
    } catch (_) {}
    if (!Object.prototype.hasOwnProperty.call(cfg, 'pembulatan_kasir')) return true;
    return false;
  }

  /**
   * Resolves effective PKP status ('PKP' | 'NON_PKP') consistently across POS, GRN, Finance, Dashboard, and Settings.
   */
  function resolveEffectiveStatusPkp(prof, cfg, canEditGlobal) {
    const p = prof || getStoreProfile();
    const c = cfg || getStoreSettings();
    let profCfg = null;
    try {
      profCfg = p.config_json
        ? (typeof p.config_json === 'string' ? JSON.parse(p.config_json) : p.config_json)
        : null;
    } catch (_) {}
    const hasProfCfgPkp = Boolean(profCfg && typeof profCfg === 'object' && typeof profCfg.pembukuan_pkp === 'boolean');
    let allowGlobal = canEditGlobal;
    if (allowGlobal === undefined) {
      const role = getRole();
      const defBr = String((typeof global !== 'undefined' && global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim().toUpperCase() || 'ONS-01';
      const activeCab = String((AppState && AppState.cabangId) || defBr).trim().toUpperCase() || defBr;
      allowGlobal = role === 'Pemilik' || (role === 'APJ' && activeCab === defBr);
    }
    const hasExplicitCfgPkp = _hasExplicitPembukuanPkpFlag(c);
    if (!allowGlobal && hasProfCfgPkp) {
      return profCfg.pembukuan_pkp ? 'PKP' : 'NON_PKP';
    }
    if (hasExplicitCfgPkp) {
      return c.pembukuan_pkp ? 'PKP' : 'NON_PKP';
    }
    if (hasProfCfgPkp) {
      return profCfg.pembukuan_pkp ? 'PKP' : 'NON_PKP';
    }
    return normalizeStatusPkp(p.status_pkp || 'NON_PKP');
  }

  function _resolveIsPkpFlag(isPkpOrProf, cfg) {
    if (typeof isPkpOrProf === 'boolean') return isPkpOrProf;
    if (typeof isPkpOrProf === 'string') return normalizeStatusPkp(isPkpOrProf) === 'PKP';
    if (isPkpOrProf && typeof isPkpOrProf === 'object') {
      return resolveEffectiveStatusPkp(isPkpOrProf, cfg) === 'PKP';
    }
    return resolveEffectiveStatusPkp(undefined, cfg) === 'PKP';
  }

  /**
   * Hitung PPN Keluaran per nota: pakai pajak_ppn bila tercatat (> 0),
   * jika 0 pada mode PKP ekstrak PPN inklusif 11/111.
   */
  function calcSalePpn(sale, isPkpOrProf, cfg) {
    if (!sale) return 0;
    const recorded = Number(sale.pajak_ppn || 0);
    if (Number.isFinite(recorded) && recorded > 0) return Math.round(recorded);
    if (!_resolveIsPkpFlag(isPkpOrProf, cfg)) return 0;
    const gt = Number(sale.grand_total || 0);
    if (!Number.isFinite(gt) || gt <= 0) return 0;
    return Math.round((gt * 11) / 111);
  }

  /**
   * Hitung omzet netto bebas PPN per nota secara konsisten untuk Dashboard & Keuangan.
   */
  function calcSaleNetOmzet(sale, isPkpOrProf, cfg) {
    if (!sale) return 0;
    const gt = Number(sale.grand_total || 0);
    const safeGt = Number.isFinite(gt) ? gt : 0;
    return Math.max(0, safeGt - calcSalePpn(sale, isPkpOrProf, cfg));
  }

  function getStoreProfile() {
    if (!AppState.storeProfile) {
      AppState.storeProfile = loadCachedProfile();
    }
    const out = _normalizeProfileObject(AppState.storeProfile);
    if (out.foto_pemilik_url) out.foto_pemilik_url = normalizeMediaUrl(out.foto_pemilik_url);
    if (out.logo_usaha_url) out.logo_usaha_url = normalizeMediaUrl(out.logo_usaha_url);
    if (out.foto_outlet_url) out.foto_outlet_url = normalizeMediaUrl(out.foto_outlet_url);
    return out;
  }

  const MAX_LOCAL_PDF_DATAURL_CHARS = 1200000;
  const PROFILE_DOC_URL_META_MAP = {
    foto_outlet: { urlKey: 'foto_outlet_url', nameKey: 'file_foto_outlet_name' },
    npwp_usaha: { urlKey: 'file_npwp_usaha_url', nameKey: 'file_npwp_usaha_name' },
    nib: { urlKey: 'file_nib_url', nameKey: 'file_nib_name' },
    sia: { urlKey: 'file_sia_url', nameKey: 'file_sia_name' },
    ktp_pemilik: { urlKey: 'file_ktp_url', nameKey: 'file_ktp_name' },
    npwp_pemilik: { urlKey: 'file_npwp_pemilik_url', nameKey: 'file_npwp_pemilik_name' },
    sipa_pemilik: { urlKey: 'file_sipa_url', nameKey: 'file_sipa_name' },
    sipa_pendamping_1: { urlKey: 'file_sipa_pendamping_1_url', nameKey: 'file_sipa_pendamping_1_name', apIdx: 0 },
    sipa_pendamping_2: { urlKey: 'file_sipa_pendamping_2_url', nameKey: 'file_sipa_pendamping_2_name', apIdx: 1 },
    buku_rekening: { urlKey: 'file_buku_rekening_url', nameKey: 'file_buku_rekening_name' }
  };

  function buildLightweightProfileForLocal(obj, forceStripAllPdf) {
    const clone = Object.assign({}, obj || {});
    const meta = Object.assign({}, (clone.file_docs_meta && typeof clone.file_docs_meta === 'object') ? clone.file_docs_meta : {});
    let omitted = false;
    const omittedDocs = Object.create(null);
    Object.keys(PROFILE_DOC_URL_META_MAP).forEach((dk) => {
      const spec = PROFILE_DOC_URL_META_MAP[dk];
      const val = clone[spec.urlKey];
      const isPdfData = typeof val === 'string' && /^data:application\/pdf/i.test(val);
      if (isPdfData && (forceStripAllPdf || val.length > MAX_LOCAL_PDF_DATAURL_CHARS)) {
        const prevMeta = (meta[dk] && typeof meta[dk] === 'object') ? meta[dk] : null;
        meta[dk] = {
          name: String(clone[spec.nameKey] || (prevMeta && prevMeta.name) || `${dk}.pdf`),
          size: Number((prevMeta && prevMeta.size) || val.length),
          type: (prevMeta && prevMeta.type) || 'application/pdf',
          omitted_local: true
        };
        clone[spec.urlKey] = '';
        omitted = true;
        omittedDocs[dk] = true;
      } else if ((val && (!isPdfData || (!forceStripAllPdf && val.length <= MAX_LOCAL_PDF_DATAURL_CHARS))) || (!val && !clone[spec.nameKey])) {
        delete meta[dk];
      }
    });
    if (Array.isArray(clone.apoteker_pendamping)) {
      clone.apoteker_pendamping = clone.apoteker_pendamping.map((ap, idx) => {
        if (!ap || typeof ap !== 'object') return ap;
        const val = ap.file_sipa;
        const isPdfData = typeof val === 'string' && /^data:application\/pdf/i.test(val);
        if ((idx === 0 || idx === 1) && isPdfData && (forceStripAllPdf || val.length > MAX_LOCAL_PDF_DATAURL_CHARS)) {
          const dk = idx === 0 ? 'sipa_pendamping_1' : 'sipa_pendamping_2';
          const spec = PROFILE_DOC_URL_META_MAP[dk];
          const prevMeta = (meta[dk] && typeof meta[dk] === 'object') ? meta[dk] : null;
          if (!prevMeta || !prevMeta.omitted_local) {
            meta[dk] = {
              name: String((spec && clone[spec.nameKey]) || (prevMeta && prevMeta.name) || `${dk}.pdf`),
              size: Number((prevMeta && prevMeta.size) || val.length),
              type: (prevMeta && prevMeta.type) || 'application/pdf',
              omitted_local: true
            };
          }
          omitted = true;
          omittedDocs[dk] = true;
          return Object.assign({}, ap, { file_sipa: '' });
        }
        if ((idx === 0 || idx === 1) && val && (!isPdfData || (!forceStripAllPdf && val.length <= MAX_LOCAL_PDF_DATAURL_CHARS))) {
          const dk = idx === 0 ? 'sipa_pendamping_1' : 'sipa_pendamping_2';
          if (!omittedDocs[dk]) delete meta[dk];
        }
        return Object.assign({}, ap);
      });
    }
    if (omitted || Object.keys(meta).length || (clone.file_docs_meta && typeof clone.file_docs_meta === 'object')) {
      clone.file_docs_meta = meta;
    }
    return { clone, omitted };
  }

  function setStoreProfile(prof, opts) {
    const cur = (AppState.storeProfile && typeof AppState.storeProfile === 'object') ? AppState.storeProfile : loadCachedProfile();
    const p = (prof && typeof prof === 'object') ? prof : {};
    const curCfgObj = _parseProfileConfigJsonObj(cur);
    const hasProfCfgJson = Object.prototype.hasOwnProperty.call(p, 'config_json');
    const nextCfgObj = Object.assign({}, hasProfCfgJson ? _parseProfileConfigJsonObj(p) : curCfgObj);
    const isSameCfgJson = hasProfCfgJson && (
      (cur && cur.config_json === p.config_json)
      || (typeof cur.config_json === 'string' && typeof p.config_json === 'string' && cur.config_json === p.config_json)
      || JSON.stringify(curCfgObj) === JSON.stringify(nextCfgObj)
    );
    const clearList = (opts && Array.isArray(opts.clearQrisFields)) ? opts.clearQrisFields : [];
    const mergedRaw = Object.assign({}, cur, p);
    let cfgDirty = false;

    _QRIS_CONFIG_KEYS.forEach((k) => {
      const hasTopK = Object.prototype.hasOwnProperty.call(p, k);
      const topVal = hasTopK ? String(p[k] == null ? '' : p[k]).trim() : '';
      const curTopVal = String((cur && cur[k]) || '').trim();
      const curCfgHasK = Object.prototype.hasOwnProperty.call(curCfgObj, k);
      const curCfgVal = curCfgHasK ? String(curCfgObj[k] == null ? '' : curCfgObj[k]).trim() : '';
      const nextCfgHasK = Object.prototype.hasOwnProperty.call(nextCfgObj, k);
      const nextCfgVal = nextCfgHasK ? String(nextCfgObj[k] == null ? '' : nextCfgObj[k]).trim() : '';
      const explicitClearOpt = clearList.indexOf(k) !== -1 || (hasTopK && p[k] === null);
      const cfgSeq = Number(_qrisCfgExplicitSeq[k] || 0);
      const profSeq = Number(_qrisProfExplicitSeq[k] || 0);
      const cfgStoreVal = String((AppState.storeSettings && AppState.storeSettings[k]) || '').trim();
      const cfgClearedAfterProf = cfgSeq > profSeq && cfgStoreVal === '';

      if (explicitClearOpt) {
        mergedRaw[k] = '';
        if (nextCfgHasK) {
          nextCfgObj[k] = '';
          cfgDirty = true;
        }
        _qrisProfExplicitSeq[k] = ++_qrisFieldWriteSeq;
        return;
      }

      if (hasTopK) {
        if (topVal !== '') {
          if ((!hasProfCfgJson || isSameCfgJson) && nextCfgHasK && nextCfgVal !== topVal) {
            nextCfgObj[k] = topVal;
            cfgDirty = true;
          } else if (hasProfCfgJson && !isSameCfgJson && topVal === curTopVal && curTopVal !== '') {
            if (nextCfgHasK && nextCfgVal === '') {
              mergedRaw[k] = '';
            } else if (nextCfgHasK && nextCfgVal !== curCfgVal) {
              mergedRaw[k] = nextCfgVal;
            }
          }
          _qrisProfExplicitSeq[k] = ++_qrisFieldWriteSeq;
        } else {
          const clearedTopFromCur = curTopVal !== '';
          const clearedViaNoNewCfg = !hasProfCfgJson;
          const clearedAfterCfgClear = isSameCfgJson && cfgClearedAfterProf;
          if ((clearedTopFromCur && (!hasProfCfgJson || isSameCfgJson)) || clearedViaNoNewCfg || clearedAfterCfgClear) {
            if (nextCfgHasK && nextCfgVal !== '') {
              nextCfgObj[k] = '';
              cfgDirty = true;
            }
          }
          _qrisProfExplicitSeq[k] = ++_qrisFieldWriteSeq;
        }
        return;
      }

      if (hasProfCfgJson) {
        if (nextCfgHasK) {
          if (nextCfgVal === '') {
            mergedRaw[k] = '';
          } else if (!isSameCfgJson && curTopVal && curCfgVal !== nextCfgVal) {
            mergedRaw[k] = nextCfgVal;
          }
          _qrisProfExplicitSeq[k] = ++_qrisFieldWriteSeq;
        } else if (curCfgHasK && curCfgVal !== '') {
          mergedRaw[k] = '';
          _qrisProfExplicitSeq[k] = ++_qrisFieldWriteSeq;
        }
      }
    });

    if (cfgDirty) {
      mergedRaw.config_json = JSON.stringify(nextCfgObj);
    }
    const merged = _normalizeProfileObject(mergedRaw);
    if (merged.foto_pemilik_url) merged.foto_pemilik_url = normalizeMediaUrl(merged.foto_pemilik_url);
    if (merged.logo_usaha_url) merged.logo_usaha_url = normalizeMediaUrl(merged.logo_usaha_url);
    if (merged.foto_outlet_url) merged.foto_outlet_url = normalizeMediaUrl(merged.foto_outlet_url);
    const lite = buildLightweightProfileForLocal(merged, false);
    let persisted = lite.clone;
    const storageMeta = {
      omitted: Boolean(lite.omitted),
      quotaExceeded: false,
      localCacheSaved: true
    };
    AppState.storeProfile = persisted;
    if (AppState && AppState._isLocalBackupPreview) {
      storageMeta.localCacheSaved = false;
      if (AppState._previewBackupStorage && typeof AppState._previewBackupStorage === 'object') {
        try { AppState._previewBackupStorage[PROFILE_CACHE_KEY] = JSON.stringify(persisted); } catch (_) {}
      }
      AppState._lastProfileStorageMeta = storageMeta;
      return persisted;
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(persisted));
      }
    } catch (e) {
      const isQuotaErr = Boolean(e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014 || /quota/i.test(String(e.message || ''))));
      storageMeta.quotaExceeded = isQuotaErr;
      if (isQuotaErr) {
        const liteForced = buildLightweightProfileForLocal(persisted, true);
        if (liteForced.omitted) {
          persisted = liteForced.clone;
          AppState.storeProfile = persisted;
          storageMeta.omitted = true;
          try {
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(persisted));
            }
          } catch (_) {
            storageMeta.localCacheSaved = false;
          }
        } else {
          storageMeta.localCacheSaved = false;
        }
      } else {
        storageMeta.localCacheSaved = false;
      }
    }
    AppState._lastProfileStorageMeta = storageMeta;
    return persisted;
  }

  function getLastProfileStorageMeta() {
    return AppState._lastProfileStorageMeta || null;
  }

  function getProfileCompleteness(prof) {
    const p = prof || getStoreProfile();
    const checks = [
      { key: 'nama_pemilik', label: 'Nama Lengkap Pemilik', ok: !!String(p.nama_pemilik || '').trim() },
      { key: 'sipa_pemilik', label: 'No. SIPA / STRA', ok: !!String(p.sipa_pemilik || '').trim() },
      { key: 'foto_pemilik_url', label: 'Foto Profil Pemilik', ok: !!String(p.foto_pemilik_url || '').trim() },
      { key: 'nama_usaha', label: 'Nama Tempat Usaha', ok: !!String(p.nama_usaha || '').trim() },
      { key: 'logo_usaha_url', label: 'Logo Apotek', ok: !!String(p.logo_usaha_url || '').trim() },
      { key: 'no_sia', label: 'No. SIA & NIB OSS', ok: !!String(p.no_sia || '').trim() && !!String(p.nib_oss || '').trim() },
      { key: 'alamat_usaha', label: 'Alamat & Kota Usaha', ok: !!String(p.alamat_usaha || '').trim() && !!String(p.kota || '').trim() },
      { key: 'wa_usaha', label: 'Telepon / WhatsApp Resmi', ok: !!String(p.wa_usaha || p.telepon_usaha || '').trim() },
      { key: 'jam_operasional', label: 'Jam Operasional', ok: !!String(p.jam_operasional || '').trim() },
      { key: 'terkonfirmasi', label: 'Status Konfirmasi Legal', ok: String(p.terkonfirmasi || '').toUpperCase() === 'YA' }
    ];
    const done = checks.filter((c) => c.ok).length;
    return { done, total: checks.length, pct: Math.round((done / checks.length) * 100), checks };
  }

  function compressImageFile(file, maxDim = 220, quality = 0.8) {
    return new Promise((resolve, reject) => {
      if (!file) { reject(new Error('File gambar tidak dipilih.')); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.onload = () => {
        const src = String(reader.result || '');
        if (typeof Image === 'undefined' || typeof document === 'undefined' || !document.createElement) {
          resolve(src);
          return;
        }
        const img = new Image();
        img.onerror = () => resolve(src);
        img.onload = () => {
          try {
            const w = img.width || maxDim;
            const h = img.height || maxDim;
            const scale = Math.min(1, maxDim / Math.max(w, h));
            const cw = Math.max(1, Math.round(w * scale));
            const ch = Math.max(1, Math.round(h * scale));
            const canvas = document.createElement('canvas');
            canvas.width = cw;
            canvas.height = ch;
            const ctx = canvas.getContext && canvas.getContext('2d');
            if (!ctx) { resolve(src); return; }
            ctx.drawImage(img, 0, 0, cw, ch);
            const isPng = String(file.type || '').toLowerCase().includes('png');
            let mime = isPng ? 'image/png' : 'image/jpeg';
            let out = canvas.toDataURL(mime, quality);
            const maxSafeChars = 32000;
            if (out.length > maxSafeChars) {
              mime = 'image/jpeg';
              const qSteps = [0.82, 0.72, 0.62, 0.52];
              for (let qi = 0; qi < qSteps.length; qi++) {
                const candidate = canvas.toDataURL('image/jpeg', qSteps[qi]);
                out = candidate;
                if (out.length <= maxSafeChars) break;
              }
            }
            if (out.length > maxSafeChars) {
              const shrinkScale = 0.72;
              const c2 = document.createElement('canvas');
              c2.width = Math.max(64, Math.round(cw * shrinkScale));
              c2.height = Math.max(64, Math.round(ch * shrinkScale));
              const ctx2 = c2.getContext && c2.getContext('2d');
              if (ctx2) {
                ctx2.drawImage(canvas, 0, 0, c2.width, c2.height);
                out = c2.toDataURL('image/jpeg', 0.65);
              }
            }
            resolve(out);
          } catch (err) {
            resolve(src);
          }
        };
        img.src = src;
      };
      reader.readAsDataURL(file);
    });
  }

  function normalizeWa62(raw) {
    let digits = String(raw == null ? '' : raw).replace(/[^0-9]/g, '');
    if (!digits || digits.length < 7) return '';
    if (digits.startsWith('0')) digits = '62' + digits.slice(1);
    else if (digits.startsWith('8')) digits = '62' + digits;
    return digits;
  }

  function buildWaUrl(phone, text) {
    const p62 = normalizeWa62(phone);
    const query = text ? ('?text=' + encodeURIComponent(String(text))) : '';
    return p62 ? ('https://wa.me/' + p62 + query) : ('https://wa.me/' + query);
  }

  function formatStrukWaMessage(d) {
    const s = d || {};
    const prof = getStoreProfile();
    const namaApotek = (s.NAMA_TOKO || prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase();
    const lines = [
      '*STRUK BELANJA RESMI*',
      '*' + namaApotek + '*'
    ];
    const almt = s.ALAMAT_TOKO || [prof.alamat_usaha, prof.kota].filter(Boolean).join(', ');
    if (almt) lines.push(almt);
    if (prof.no_sia || s.SIA_TOKO) lines.push('SIA: ' + (prof.no_sia || s.SIA_TOKO));
    const apjNama = prof.nama_pemilik || s.APJ_NAMA || '';
    const apjSipa = prof.sipa_pemilik || s.APJ_SIPA || '';
    if (apjNama && apjNama !== '-') lines.push('Apoteker: ' + apjNama + (apjSipa && apjSipa !== '-' ? (' (SIPA: ' + apjSipa + ')') : ''));
    lines.push('----------------------------------------');
    lines.push('No. Nota    : *' + (s.NOTA || '-') + '*');
    lines.push('Tanggal     : ' + (s.TANGGAL || _witaLocaleId(new Date(), true)));
    lines.push('Pelanggan   : ' + (s.PELANGGAN || 'Pasien Umum'));
    lines.push('Kasir       : ' + (s.KASIR || '-'));
    lines.push('Metode Bayar: ' + (s.METODE || 'TUNAI'));
    lines.push('----------------------------------------');
    lines.push('*RINCIAN ITEM BELANJA:*');
    (s.ITEM || []).forEach((it, idx) => {
      const qty = Number(it.QTY || it.qty || 1);
      const sat = it.SATUAN || it.satuan || 'Unit';
      const hrg = Number(it.HARGA || it.harga_jual || 0);
      const sub = Number(it.SUBTOTAL || (qty * hrg) || 0);
      const aturan = String(it.ATURAN_PAKAI || it.aturan_pakai || '').trim();
      lines.push((idx + 1) + '. ' + (it.NAMA || it.nama || 'Item'));
      lines.push('   ' + qty + ' ' + sat + ' x ' + rp(hrg) + ' = *' + rp(sub) + '*');
      if (aturan) lines.push('   _Aturan pakai: ' + aturan + '_');
    });
    lines.push('----------------------------------------');
    lines.push('Subtotal    : ' + rp(s.SUBTOTAL || s.TOTAL || 0));
    if (Number(s.DISKON || 0) > 0) lines.push('Diskon      : -' + rp(s.DISKON));
    if (Number(s.TUSLAH || 0) > 0) lines.push('Tuslah/Racik: ' + rp(s.TUSLAH));
    if (Number(s.EMBALASE || 0) > 0) lines.push('Embalase    : ' + rp(s.EMBALASE));
    if (Number(s.ONGKIR || 0) > 0) lines.push('Ongkos Kirim: ' + rp(s.ONGKIR));
    if (Number(s.BIAYA_LAIN || 0) > 0) lines.push('Biaya Lain  : ' + rp(s.BIAYA_LAIN));
    if (Number(s.PEMBULATAN || 0) !== 0) lines.push('Pembulatan  : ' + (Number(s.PEMBULATAN) > 0 ? '+' : '') + rp(s.PEMBULATAN));
    if (Number(s.PPN || 0) > 0) lines.push('PPN         : ' + rp(s.PPN));
    lines.push('*TOTAL AKHIR: ' + rp(s.TOTAL || 0) + '*');
    if (s.DIBAYAR != null) lines.push('Bayar / Uang: ' + rp(s.DIBAYAR));
    if (Number(s.KEMBALI || 0) > 0) lines.push('Kembali     : ' + rp(s.KEMBALI));
    if (Number(s.POIN || 0) > 0) lines.push('Poin Member : +' + s.POIN + ' poin');
    lines.push('----------------------------------------');
    const fallbackSig = String(s.STRUK_SIG || s.sig || '').trim();
    const strukUrl = s.QR_URL || (typeof window !== 'undefined' && window.location ? (window.location.origin + window.location.pathname + '?nota=' + encodeURIComponent(s.NOTA || '') + (fallbackSig ? ('&sig=' + encodeURIComponent(fallbackSig)) : '') + '&tot=' + encodeURIComponent(String(s.TOTAL || 0))) : '');
    if (strukUrl) {
      lines.push('*Buka Link Struk Digital:*');
      lines.push(strukUrl);
      lines.push('');
    }
    if (s.CATATAN) lines.push('Catatan: ' + s.CATATAN);
    lines.push('_Struk digital ini adalah bukti transaksi yang sah & resmi._');
    lines.push('_Terima kasih telah berbelanja di ' + (prof.nama_usaha || 'Apotek ONS Farma') + '. Semoga lekas sembuh._');
    return lines.join('\n');
  }

  function _isCancelledSaleStatus(st) {
    const up = String(st || '').trim().toUpperCase();
    return up === 'RETUR' || up === 'VOID' || up === 'BATAL_RETUR' || up === 'BATAL' || up === 'DIBATALKAN';
  }

  /**
   * Generator Teks Rekap Harian Pemilik Apotek (100% Gratis via wa.me)
   * Mencakup: Omzet, Total Laba, Rincian Metode Bayar, Selisih Laci Shift, Obat Habis/Menipis, & Jatuh Tempo PBF
   */
  function buildOwnerDailyDigestText(dateIso, shiftObj) {
    const prof = getStoreProfile();
    const todayIso = dateIso || witaYmd(0);
    const tglDisp = formatEd(todayIso);
    const activeCab = AppState.cabangId || 'ONS-01';
    const inBr = (rec) => !rec || activeCab === 'ALL' || !rec.cabang_id || String(rec.cabang_id) === activeCab;
    const pbfNameMap = {};
    (AppState.supplierPbf || []).forEach((s) => {
      if (s && s.id_pbf) pbfNameMap[String(s.id_pbf)] = s.nama_pbf || s.id_pbf;
    });
    const salesToday = (AppState.penjualan || []).filter((p) => {
      if (!inBr(p)) return false;
      const tgl = normalizeDateIso(p.tanggal);
      return tgl === todayIso && !_isCancelledSaleStatus(p.status_trx);
    });
    let omzet = 0;
    let totalLaba = 0;
    let tunai = 0;
    let qris = 0;
    let transfer = 0;
    let piutangHariIni = 0;
    salesToday.forEach((p) => {
      const gt = Number(p.grand_total || 0);
      const hpp = Number(p.total_hpp || 0);
      const ppn = Math.max(0, Number(p.pajak_ppn || 0));
      const laba = (p.estimasi_margin !== undefined && p.estimasi_margin !== null && p.estimasi_margin !== '')
        ? Number(p.estimasi_margin)
        : (Math.max(0, gt - ppn) - hpp);
      omzet += gt;
      totalLaba += laba;
      const met = String(p.metode_bayar || 'TUNAI').trim().toUpperCase();
      const stUp = String(p.status_trx || 'LUNAS').trim().toUpperCase();
      const isCreditUnpaid = stUp === 'BELUM_LUNAS' || stUp === 'BELUM LUNAS' || stUp === 'TEMPO' || stUp === 'PIUTANG' || stUp === 'CICIL' || stUp === 'SEBAGIAN' || stUp === 'DP' || stUp === 'DP / TEMPO' || stUp === 'TEMPO / PIUTANG';
      if (met === 'TUNAI' && !isCreditUnpaid) tunai += gt;
      else if (met === 'QRIS' && !isCreditUnpaid) qris += gt;
      else if (met === 'SPLIT') {
        const sp = parseSplitPaymentParts(p.detail_split, gt);
        tunai += sp.cashPart;
        qris += sp.qrisPart;
        transfer += sp.transferPart;
        const remSplit = Math.max(0, gt - sp.cashPart - sp.qrisPart - sp.transferPart);
        if (remSplit > 0) piutangHariIni += remSplit;
      } else if (met === 'PIUTANG' || met === 'TEMPO' || isCreditUnpaid) {
        const isPaid = stUp === 'LUNAS' || stUp === 'SELESAI';
        const rawDp = (p.dp_bayar !== undefined && p.dp_bayar !== null && p.dp_bayar !== '') ? p.dp_bayar : p.tunai_diterima;
        const dpPaid = isPaid ? gt : Math.min(gt, Math.max(0, Number(rawDp || 0)));
        const sisaPiutang = Math.max(0, gt - dpPaid);
        piutangHariIni += sisaPiutang;
        if (dpPaid > 0) {
          const dpMet = String(p.metode_dp || 'TUNAI').trim().toUpperCase();
          if (/QRIS|E-?WALLET|WALLET|GOPAY|OVO|DANA|SHOPEE/.test(dpMet)) qris += dpPaid;
          else if (/TRANSFER|BANK|EDC|BCA|MANDIRI|BNI|BRI|GIRO|DEBIT|KREDIT|NON[\s_-]*TUNAI|BRANKAS|KAS[\s_-]*02|KAS[\s_-]*UTAMA|VAULT|CEK|VIRTUAL|\bVA\b/.test(dpMet)) transfer += dpPaid;
          else tunai += dpPaid;
        }
      } else {
        transfer += gt;
      }
    });
    const marginPct = omzet > 0 ? Math.round((totalLaba / omzet) * 1000) / 10 : 0;

    // Obat stok habis / menipis
    const lowList = (AppState.masterObat || [])
      .map((o) => ({ o, stok: getSellableStok(o.id_obat), crit: isCriticalStock(o) }))
      .filter((x) => x.stok <= 0 || x.crit)
      .sort((a, b) => a.stok - b.stok);
    const lowTop = lowList.slice(0, 5).map((x) => `  • ${x.o.nama_dagang} (Sisa ${x.stok} ${x.o.satuan_dasar || 'unit'})`);

    // Faktur PBF jatuh tempo <= 7 hari atau lewat tempo
    const duePbf = (AppState.fakturPbf || []).filter((f) => {
      if (!inBr(f)) return false;
      const sisa = Number(f.sisa_hutang || 0);
      const stBayar = String(f.status_bayar || '').toUpperCase();
      const stBar = String(f.status_bar || '').toUpperCase();
      if (sisa <= 0 || stBayar === 'LUNAS' || stBayar === 'KONSINYASI' || stBayar === 'DIBATALKAN' || stBayar === 'BATAL' || stBar === 'DIBATALKAN' || stBar === 'BATAL') return false;
      const dLeft = daysUntil(f.tgl_jatuh_tempo);
      return Number.isFinite(dLeft) && dLeft <= 7;
    }).sort((a, b) => daysUntil(a.tgl_jatuh_tempo) - daysUntil(b.tgl_jatuh_tempo));
    const duePbfTotal = duePbf.reduce((s, f) => s + Number(f.sisa_hutang || 0), 0);
    const duePbfTop = duePbf.slice(0, 4).map((f) => {
      const dL = daysUntil(f.tgl_jatuh_tempo);
      const tag = dL < 0 ? `TERLAMBAT ${Math.abs(dL)}h` : (dL === 0 ? 'HARI INI' : `H-${dL}`);
      const pbfNama = pbfNameMap[String(f.id_pbf || '')] || f.nama_pbf || f.id_pbf || 'PBF';
      return `  • ${pbfNama} (${f.no_faktur_pbf || '-'}) ${rp(f.sisa_hutang)} [${tag}, JT ${formatEd(f.tgl_jatuh_tempo)}]`;
    });

    // Status shift & selisih kas laci
    const closedToday = (AppState.shiftHistory || []).filter((s) => inBr(s) && String(s.status_shift || '').toUpperCase() !== 'TERBUKA' && normalizeDateIso(s.tgl_tutup) === todayIso);
    const refShift = shiftObj || closedToday[0] || null;
    const actShift = (AppState.activeShift && inBr(AppState.activeShift) ? AppState.activeShift : null)
      || (AppState.shiftHistory || []).find((s) => inBr(s) && String(s.status_shift || '').toUpperCase() === 'TERBUKA');
    let shiftLine = actShift ? ('TERBUKA (' + actShift.id_shift + ')') : 'Semua shift tertutup';
    let selisihLine = '';
    if (refShift) {
      shiftLine = `Ditutup (${refShift.id_shift || '-'} • Kasir: ${refShift.kasir_id || '-'})`;
      if (refShift._blind_masked || typeof refShift.selisih_kas === 'undefined' || refShift.selisih_kas === null) {
        selisihLine = 'Selisih Laci   : Blind Count Aktif';
      } else {
        const sel = Number(refShift.selisih_kas || 0);
        selisihLine = 'Selisih Laci   : ' + (sel === 0 ? 'PAS / KLOP (Rp 0)' : ((sel > 0 ? 'LEBIH +' : 'KURANG -') + rp(Math.abs(sel))));
      }
    }

    const nearEdCount = (AppState.stokBatch || []).filter((b) => inBr(b) && String(b.status_batch || 'AKTIF') === 'AKTIF' && Number(b.qty_sisa || 0) > 0 && daysUntil(b.tgl_kadaluarsa) <= 90).length;

    const lines = [
      '*REKAP HARIAN ' + String(prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase() + '*',
      'Tanggal : ' + tglDisp + ' (' + salesToday.length + ' transaksi)',
      'Pemilik/APJ : ' + (prof.nama_pemilik || 'Apoteker Penanggung Jawab'),
      '--------------------------------',
      'Omzet Hari Ini : *' + rp(omzet) + '*',
      'Total Laba     : *' + rp(totalLaba) + '* (' + marginPct + '%)',
      '- Tunai        : ' + rp(tunai),
      '- QRIS         : ' + rp(qris),
      '- Transfer/EDC : ' + rp(transfer),
      ...(piutangHariIni > 0 ? ['- Piutang Baru : ' + rp(piutangHariIni)] : []),
      '--------------------------------',
      'Status Shift   : ' + shiftLine,
      ...(selisihLine ? [selisihLine] : []),
      'Stok Habis/Tipis: ' + lowList.length + ' produk',
      ...lowTop,
      ...(lowList.length > 5 ? ['  ... dan ' + (lowList.length - 5) + ' produk lainnya'] : []),
      'Faktur PBF <=7h: ' + duePbf.length + ' faktur (' + rp(duePbfTotal) + ')',
      ...duePbfTop,
      'Alert Near ED  : ' + nearEdCount + ' batch (<=90 hari / ED)',
      '--------------------------------',
      '_Dikirim 1-klik dari ONS Farma Digital_'
    ];
    return lines.join('\n');
  }

  const POS_ROUNDING_KEY = 'ons_farma_pos_rounding_v1';
  function getPosRoundingConfig() {
    try {
      const raw = _readStoreLsOrPreview(POS_ROUNDING_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {}
    return { nominal: 100, arah: 'terdekat' };
  }

  function savePosRoundingConfig(cfg) {
    if (AppState && AppState._isLocalBackupPreview) return false;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(POS_ROUNDING_KEY, JSON.stringify(cfg || { nominal: 100, arah: 'terdekat' }));
        return true;
      }
    } catch (e) {}
    return false;
  }

  function calculateRounding(amount, cfg) {
    const c = cfg || getPosRoundingConfig();
    const nom = Number(c.nominal || 1);
    if (nom <= 1) return 0;
    const arah = String(c.arah || 'terdekat').toLowerCase();
    let rounded = amount;
    if (arah === 'keatas' || arah === 'up' || arah === 'atas') {
      rounded = Math.ceil(amount / nom) * nom;
    } else if (arah === 'kebawah' || arah === 'down' || arah === 'bawah') {
      rounded = Math.floor(amount / nom) * nom;
    } else {
      rounded = Math.round(amount / nom) * nom;
    }
    return rounded - amount;
  }

  function renderDokterDatalistHtml(listId) {
    const id = String(listId || 'onsDokterDatalist');
    const docs = (AppState.masterDokter || []).filter((d) => String(d.status_dokter || 'AKTIF').toUpperCase() !== 'NONAKTIF');
    return `<datalist id="${esc(id)}">${docs.map((d) => `<option value="${esc(d.nama_dokter)}">${esc([d.spesialisasi, d.faskes_klinik, d.no_sip].filter(Boolean).join(' • '))}</option>`).join('')}</datalist>`;
  }

  const DEFAULT_MASTER_KATEGORI = [
    { id_kategori: 'KAT-001', nama_kategori: 'Obat Bebas', status: 'Aktif' },
    { id_kategori: 'KAT-002', nama_kategori: 'Obat Bebas Terbatas', status: 'Aktif' },
    { id_kategori: 'KAT-003', nama_kategori: 'Obat Keras', status: 'Aktif' },
    { id_kategori: 'KAT-004', nama_kategori: 'Prekursor Farmasi', status: 'Aktif' },
    { id_kategori: 'KAT-005', nama_kategori: 'Obat-Obat Tertentu (OOT)', status: 'Aktif' },
    { id_kategori: 'KAT-006', nama_kategori: 'Psikotropika', status: 'Aktif' },
    { id_kategori: 'KAT-007', nama_kategori: 'Narkotika', status: 'Aktif' },
    { id_kategori: 'KAT-008', nama_kategori: 'Herbal & Fitofarmaka', status: 'Aktif' },
    { id_kategori: 'KAT-009', nama_kategori: 'Suplemen & Vitamin', status: 'Aktif' },
    { id_kategori: 'KAT-010', nama_kategori: 'Alat Kesehatan', status: 'Aktif' },
    { id_kategori: 'KAT-011', nama_kategori: 'Perlengkapan Bayi & Ibu', status: 'Aktif' },
    { id_kategori: 'KAT-012', nama_kategori: 'Produk Konsumsi & Lainnya', status: 'Aktif' }
  ];

  const DEFAULT_MASTER_SATUAN = [
    { id_satuan: 'SAT-001', nama_satuan: 'Ampul', status: 'Aktif' },
    { id_satuan: 'SAT-002', nama_satuan: 'Batang', status: 'Aktif' },
    { id_satuan: 'SAT-003', nama_satuan: 'Biji', status: 'Aktif' },
    { id_satuan: 'SAT-004', nama_satuan: 'Botol', status: 'Aktif' },
    { id_satuan: 'SAT-005', nama_satuan: 'Box', status: 'Aktif' },
    { id_satuan: 'SAT-006', nama_satuan: 'Buah', status: 'Aktif' },
    { id_satuan: 'SAT-007', nama_satuan: 'Bungkus', status: 'Aktif' },
    { id_satuan: 'SAT-008', nama_satuan: 'Butir', status: 'Aktif' },
    { id_satuan: 'SAT-009', nama_satuan: 'cc', status: 'Aktif' },
    { id_satuan: 'SAT-010', nama_satuan: 'cm', status: 'Aktif' },
    { id_satuan: 'SAT-011', nama_satuan: 'Tablet', status: 'Aktif' },
    { id_satuan: 'SAT-012', nama_satuan: 'Kapsul', status: 'Aktif' },
    { id_satuan: 'SAT-013', nama_satuan: 'Strip', status: 'Aktif' },
    { id_satuan: 'SAT-014', nama_satuan: 'Tube', status: 'Aktif' },
    { id_satuan: 'SAT-015', nama_satuan: 'Sachet', status: 'Aktif' },
    { id_satuan: 'SAT-016', nama_satuan: 'Vial', status: 'Aktif' },
    { id_satuan: 'SAT-017', nama_satuan: 'Pot', status: 'Aktif' },
    { id_satuan: 'SAT-018', nama_satuan: 'Pcs', status: 'Aktif' }
  ];

  const DEFAULT_MASTER_RAK = [
    { id_rak: 'RAK-001', nama_rak: 'Gudang Utama - Rak 1', status: 'Aktif' },
    { id_rak: 'RAK-002', nama_rak: 'Gudang Utama - Rak 2', status: 'Aktif' },
    { id_rak: 'RAK-003', nama_rak: 'Gudang Utama - Rak 3', status: 'Aktif' },
    { id_rak: 'RAK-004', nama_rak: 'Etalase Depan - Rak A (OTC)', status: 'Aktif' },
    { id_rak: 'RAK-005', nama_rak: 'Etalase Depan - Rak B (Suplemen)', status: 'Aktif' },
    { id_rak: 'RAK-006', nama_rak: 'Chiller Kulkas (2-8°C Vaksin & Insulin)', status: 'Aktif' },
    { id_rak: 'RAK-007', nama_rak: 'Lemari Narkotika & Psikotropika (Double Lock)', status: 'Aktif' }
  ];

  const DEFAULT_MASTER_GUDANG = [
    { id_gudang: 'GDG-001', nama_gudang: 'Gudang Utama', status: 'Aktif' }
  ];

  const DEFAULT_MASTER_KAT_PELANGGAN = [
    { id_kat_pelanggan: 'MKP-001', nama_kategori: 'Umum / Reguler', kode: 'REG', status: 'Aktif' },
    { id_kat_pelanggan: 'MKP-002', nama_kategori: 'Member Terapi Rutin', kode: 'RUTIN', status: 'Aktif' },
    { id_kat_pelanggan: 'MKP-003', nama_kategori: 'Pasien Klinik Mitra', kode: 'KLINIK', status: 'Aktif' },
    { id_kat_pelanggan: 'MKP-004', nama_kategori: 'Karyawan / Staf Apotek', kode: 'STAF', status: 'Aktif' },
    { id_kat_pelanggan: 'MKP-005', nama_kategori: 'VIP / Prioritas', kode: 'VIP', status: 'Aktif' }
  ];

  const DEFAULT_MASTER_PAJAK = [
    { id_pajak: 'TAX-001', nama_pajak: 'PPN', nilai_pajak: 11, status: 'Aktif' },
    { id_pajak: 'TAX-002', nama_pajak: 'Tanpa Pajak', nilai_pajak: 0, status: 'Aktif' }
  ];

  /**
   * Helper Regulasi BPOM Cerdas:
   * Mendeteksi golongan resmi BPOM (BEBAS, TERBATAS, KERAS, PREKURSOR, OOT, PSIKOTROPIKA, NARKOTIKA, HERBAL, ALKES)
   * secara akurat dari NIE BPOM, kandungan zat aktif, nama dagang, dan komposisi produk.
   */
  function autoDetectGolonganBpom(obat) {
    if (!obat) return 'BEBAS';
    const raw = String(obat.golongan_bpom || obat.jenis_sp || obat.golongan || '').toUpperCase().trim();
    const nie = String(obat.nie_bpom || '').toUpperCase().trim();

    const text = [
      obat.nama_dagang || '',
      obat.nama_produk || '',
      obat.nama || '',
      obat.zat_aktif || '',
      obat.komposisi || '',
      obat.kode_kfa || '',
      obat.kategori || ''
    ].join(' ').toLowerCase();

    // 1. Narkotika (NIE Awalan DNL/GNL atau mengandung zat narkotika)
    if (/^[DG]N[LI]/i.test(nie) || raw === 'NARKOTIKA' || /(kodein|codeine|morfin|morphine|petidin|pethidine|fentanil|fentanyl|oksikodon|oxycodone|metadon|methadone)/i.test(text)) {
      return 'NARKOTIKA';
    }

    // 2. Psikotropika (NIE Awalan DPL/GPL atau mengandung zat psikotropika)
    if (/^[DG]P[LI]/i.test(nie) || raw === 'PSIKOTROPIKA' || /(diazepam|alprazolam|lorazepam|clobazam|clonazepam|midazolam|phenobarbital|nitrazepam|zolpidem|chlordiazepoxide|estazolam)/i.test(text)) {
      return 'PSIKOTROPIKA';
    }

    // 3. Prekursor Farmasi (PerBPOM No. 24/2021)
    if (raw === 'PREKURSOR' || /(pseudoefedrin|pseudoephedrine|efedrin|ephedrine|fenilpropanolamin|phenylpropanolamine|\bppa\b|ergotamin|ergotamine|ergometrin|ergometrine|kalium\s*permanganat)/i.test(text)) {
      return 'PREKURSOR';
    }

    // 4. Obat-Obat Tertentu (OOT) (PerBPOM No. 10/2019)
    if (raw === 'OOT' || /(tramadol|triheksifenidil|trihexyphenidyl|klorpromazin|chlorpromazine|amitriptilin|amitriptyline|haloperidol|dekstrometorfan|dextromethorphan)/i.test(text)) {
      return 'OOT';
    }

    // 5. Alat Kesehatan (Alkes) & Medis (NIE AKD/AKL/PKD/PKL atau nama produk alkes)
    if (/^(AKD|AKL|PKD|PKL)/i.test(nie) || raw === 'ALKES' ||
        /(spuit|syringe|jarum|kasa|perban|plester|hansaplast|kapas|alkohol\s*70|rivanol|povidone|betadine|handscoon|sarung\s*tangan|infus\s*set|abocath|catheter|termometer|tensimeter|testpack|masker|oxygen|regulator|kantong\s*urin|urin\s*bag)/i.test(text)) {
      return 'ALKES';
    }

    // 6. Herbal, Jamu, OHT, Suplemen & Vitamin (NIE TR/TL/TI/HT/FF/SD/SI atau herbal)
    if (/^(TR|TL|TI|HT|FF|SD|SI)/i.test(nie) || raw === 'HERBAL' || raw === 'SUPLEMEN' ||
        /(tolak\s*angin|antangin|imboost|stimuno|curcuma|madu|minyak\s*telon|minyak\s*kayu\s*putih|enervon|redoxon|\bcdr\b|hemaviton|fitofarmaka|herbal|jamu)/i.test(text)) {
      return 'HERBAL';
    }

    // 7. Obat Keras (K / Lingkaran Merah: NIE DKL/GKL atau antibiotik, kardiovaskular, diabetes, dll.)
    const isNieKeras = /^[DG]K[LI]/i.test(nie);
    const isHardDrugPattern = /(amoxicillin|ampicillin|cefa|cefi|cipro|levo|azithro|erythro|cotrim|doxy|metronid|thiamfen|gentamicin|streptomycin|amikacin|clinda|acyclovir|asiklovir|valacyclovir|fluconazole|flukonazol|itraconazole|ketoconazole|griseofulvin|captopril|amlodipine|amlodipin|candesartan|valsartan|bisoprolol|propranolol|furosemide|furosemid|spironolactone|diltiazem|lisinopril|ramipril|nifedipine|metformin|glimepiride|glibenclamide|acarbose|pioglitazone|simvastatin|atorvastatin|rosuvastatin|fenofibrate|gemfibrozil|allopurinol|febuxostat|omeprazole|lansoprazole|pantoprazole|esomeprazole|sucralfate|domperidone|ondansetron|asam\s*mefenamat|diklofenak|diclofenac|meloxicam|ketorolac|piroxicam|celecoxib|dexamethasone|deksametason|prednisone|prednison|methylprednisolone|metilprednisolon|betamethasone|triamcinolone|cetirizine|setirisin|loratadine|salbutamol|terbutaline|aminophylline|budesonide)/i.test(text);

    if (isNieKeras || isHardDrugPattern || raw === 'KERAS') {
      return 'KERAS';
    }

    // 8. Obat Bebas Terbatas (Lingkaran Biru: NIE DTL/GTL atau CTM, antimo, flu, dll.)
    const isNieTerbatas = /^[DG]T[LI]/i.test(nie);
    const isTerbatasPattern = /(chlorpheniramine|\bctm\b|difenhidramin|dimenhidrinat|antimo|paramex|bodrex|komix|vicks|woods|obh|decolsin|benacol|siladex|paratusin|flucadex|hufagrip)/i.test(text);

    if (isNieTerbatas || isTerbatasPattern || raw === 'TERBATAS' || raw === 'BEBAS TERBATAS' || raw === 'BEBAS_TERBATAS') {
      return 'TERBATAS';
    }

    if (raw && ['BEBAS', 'TERBATAS', 'KERAS', 'PREKURSOR', 'OOT', 'PSIKOTROPIKA', 'NARKOTIKA', 'HERBAL', 'ALKES'].includes(raw)) {
      return raw;
    }

    return 'BEBAS';
  }
  global.autoDetectGolonganBpom = autoDetectGolonganBpom;

  /**
   * Helper Regulasi BPOM CDOB:
   * Menentukan jenis Surat Pesanan (SP) resmi untuk obat.
   * Obat Bebas/Reguler, Prekursor, OOT, Psikotropika, dan Narkotika
   * WAJIB menggunakan SP terpisah masing-masing dan tidak boleh dicampur.
   */
  function resolveObatJenisSp(obat) {
    if (!obat) return 'REGULER';
    const detected = autoDetectGolonganBpom(obat);
    if (detected === 'NARKOTIKA') return 'NARKOTIKA';
    if (detected === 'PSIKOTROPIKA') return 'PSIKOTROPIKA';
    if (detected === 'PREKURSOR') return 'PREKURSOR';
    if (detected === 'OOT') return 'OOT';
    return 'REGULER';
  }
  global.resolveObatJenisSp = resolveObatJenisSp;

  // ============================================================================
  // #2 PENGAMANAN DATA: BACKUP & RESTORE FULL 1-KLIK (.JSON)
  // ============================================================================
  const LAST_BACKUP_KEY = 'ons_farma_last_backup_v1';

  function getLastBackupInfo() {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_BACKUP_KEY) : null;
      if (!raw) return { timestamp: '', isoDate: '', label: 'Belum pernah dibackup', hoursAgo: Infinity, isOverdue: true };
      const obj = JSON.parse(raw);
      const ts = obj && obj.timestamp ? String(obj.timestamp) : '';
      const ms = ts ? new Date(ts).getTime() : NaN;
      if (isNaN(ms)) return { timestamp: '', isoDate: '', label: 'Belum pernah dibackup', hoursAgo: Infinity, isOverdue: true };
      const hoursAgo = Math.max(0, Math.round(((Date.now() - ms) / 3600000) * 10) / 10);
      return {
        timestamp: ts,
        isoDate: witaYmdFromIso(ts) || ts.slice(0, 10),
        filename: obj.filename || '',
        label: formatTgl(ts, true),
        hoursAgo,
        isOverdue: hoursAgo >= 24
      };
    } catch (e) {
      return { timestamp: '', isoDate: '', label: 'Belum pernah dibackup', hoursAgo: Infinity, isOverdue: true };
    }
  }

  const _BACKUP_SNAPSHOT_ARRAY_KEYS = [
    'masterObat', 'stokBatch', 'penjualan', 'detailPenjualan', 'fakturPbf',
    'supplierPbf', 'members', 'shiftHistory', 'mutasiStok', 'jurnalKeuangan',
    'piutangPelanggan', 'suratPesanan', 'pemeriksaanPasien', 'rekamKlinis',
    'copyResep', 'masterDokter', 'coldChain', 'omnichannelOrders',
    'crmKontak', 'antrianNotif', 'deDokumen', 'staffDirectory',
    'mutasiCabang', 'strukTemplates'
  ];

  const _SHARED_LS_MIRROR = {
    cash_drawer_tx: 'ons_cash_drawer_tx_v1',
    kas_accounts: 'ONS_KAS_ACCOUNTS_V1',
    manual_utang: 'ONS_MANUAL_UTANG_V1',
    manual_piutang: 'ONS_MANUAL_PIUTANG_V1',
    ttf_piutang: 'ONS_TTF_PIUTANG_V1',
    purchase_plans: 'ONS_PURCHASE_PLANS_V1',
    lost_sales: 'ons_lost_sales_v10',
    jadwal_kerja: 'ONS_JADWAL_KERJA_V1',
    presensi_logs: 'ONS_PRESENSI_LOGS_V1',
    payroll_config: 'ONS_PAYROLL_CONFIG_V1',
    tele_refill: 'ons_farma_tele_refill_patients_v2',
    internal_transfers: 'ONS_INTERNAL_TRANSFERS_V1',
    opname_hist: 'ONS_OPNAME_HIST_V1',
    sp_preview_config: 'ONS_SP_PREVIEW_CONFIG_V1',
    adj_meta: 'ONS_ADJ_META_V1'
  };

  const _EXTRA_MASTER_LS_MAP = {
    pelanggan: 'ONS_PELANGGAN_EXTRA_V1',
    dokter: 'ONS_DOKTER_EXTRA_V1',
    supplier: 'ONS_SUPPLIER_EXTRA_V1'
  };

  function _pruneDeletedBackupMetaMap(obj) {
    const out = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? Object.assign({}, obj) : {};
    Object.keys(out).forEach((k) => {
      if (out[k] && typeof out[k] === 'object' && out[k].__deleted === true) delete out[k];
    });
    return out;
  }

  function _hydrateBackupSharedSyncAndMirrors(curCab) {
    if (!AppState.sharedSync || typeof AppState.sharedSync !== 'object' || Array.isArray(AppState.sharedSync)) {
      AppState.sharedSync = {};
    }
    const isPreview = Boolean(AppState && AppState._isLocalBackupPreview);
    const previewMap = (isPreview && AppState._previewBackupStorage && typeof AppState._previewBackupStorage === 'object')
      ? AppState._previewBackupStorage
      : null;
    if (!isPreview && typeof localStorage === 'undefined') return;
    const readMir = (k) => {
      if (isPreview) {
        if (!previewMap) return null;
        return (Object.prototype.hasOwnProperty.call(previewMap, k) && previewMap[k] !== null && previewMap[k] !== undefined)
          ? String(previewMap[k])
          : null;
      }
      return localStorage.getItem(k);
    };
    const writeMir = (k, rawJson) => {
      if (isPreview) {
        if (previewMap) previewMap[k] = rawJson;
        return;
      }
      localStorage.setItem(k, rawJson);
    };
    const cabStr = String(curCab || '').trim() || 'ONS-01';
    const isAllBr = cabStr.toUpperCase() === 'ALL';

    // 1. Hydrate missing localStorage (or preview storage) mirror keys from AppState.sharedSync
    Object.keys(AppState.sharedSync).forEach((kvKey) => {
      const val = AppState.sharedSync[kvKey];
      if (!val || typeof val !== 'object') return;
      if (kvKey === 'extra_master_meta') {
        if (Array.isArray(val) || isAllBr) return;
        try {
          Object.keys(_EXTRA_MASTER_LS_MAP).forEach((bucket) => {
            const targetLs = _EXTRA_MASTER_LS_MAP[bucket];
            if (readMir(targetLs) !== null) return;
            const bObj = (val[bucket] && typeof val[bucket] === 'object' && !Array.isArray(val[bucket])) ? val[bucket] : {};
            const lsObj = (val[targetLs] && typeof val[targetLs] === 'object' && !Array.isArray(val[targetLs])) ? val[targetLs] : {};
            if (Object.keys(bObj).length || Object.keys(lsObj).length) {
              writeMir(targetLs, JSON.stringify(_pruneDeletedBackupMetaMap(Object.assign({}, bObj, lsObj))));
            }
          });
          if (val.ONS_JADWAL_META_V1 && typeof val.ONS_JADWAL_META_V1 === 'object' && !Array.isArray(val.ONS_JADWAL_META_V1) && readMir('ONS_JADWAL_META_V1') === null) {
            writeMir('ONS_JADWAL_META_V1', JSON.stringify(_pruneDeletedBackupMetaMap(val.ONS_JADWAL_META_V1)));
          }
        } catch (_) {}
        return;
      }
      const lsKey = _SHARED_LS_MIRROR[kvKey];
      if (!lsKey) return;
      if (kvKey === 'kas_accounts' && Array.isArray(val) && val.length === 0) return;
      if ((kvKey === 'payroll_config' || kvKey === 'sp_preview_config') && !Array.isArray(val) && Object.keys(val).length === 0) return;
      try {
        if (kvKey === 'tele_refill') {
          if (isAllBr) return;
          const brKey = lsKey + '__' + cabStr;
          if (readMir(brKey) === null && readMir(lsKey) === null) {
            writeMir(brKey, JSON.stringify(val));
          }
        } else {
          if (readMir(lsKey) === null) {
            writeMir(lsKey, JSON.stringify(val));
          }
          if (kvKey === 'lost_sales' && Array.isArray(val) && readMir('ons_dash_lost_sales_v1') === null) {
            writeMir('ons_dash_lost_sales_v1', JSON.stringify(val));
          }
          if (kvKey === 'sp_preview_config' && Array.isArray(val.saved_presets) && readMir('ONS_SP_PREVIEW_PRESETS_V1') === null) {
            writeMir('ONS_SP_PREVIEW_PRESETS_V1', JSON.stringify(val.saved_presets));
          }
        }
      } catch (_) {}
    });

    // 2. Hydrate missing AppState.sharedSync keys from restored mirror storage
    Object.keys(_SHARED_LS_MIRROR).forEach((kvKey) => {
      if (Object.prototype.hasOwnProperty.call(AppState.sharedSync, kvKey)) return;
      const lsKey = _SHARED_LS_MIRROR[kvKey];
      try {
        let raw = null;
        if (kvKey === 'tele_refill') {
          raw = (!isAllBr ? readMir(lsKey + '__' + cabStr) : null) || readMir(lsKey);
        } else if (kvKey === 'lost_sales') {
          raw = readMir(lsKey) || readMir('ons_dash_lost_sales_v1');
        } else {
          raw = readMir(lsKey);
        }
        if (!raw) return;
        const parsedVal = JSON.parse(raw);
        if (parsedVal && typeof parsedVal === 'object') {
          AppState.sharedSync[kvKey] = parsedVal;
        }
      } catch (_) {}
    });
    if (!Object.prototype.hasOwnProperty.call(AppState.sharedSync, 'extra_master_meta') && !isAllBr) {
      try {
        const extraMap = {};
        let hasExtra = false;
        Object.values(_EXTRA_MASTER_LS_MAP).concat(['ONS_JADWAL_META_V1']).forEach((lsKey) => {
          const rawEx = readMir(lsKey);
          if (!rawEx) return;
          const pEx = JSON.parse(rawEx);
          if (pEx && typeof pEx === 'object' && !Array.isArray(pEx)) {
            extraMap[lsKey] = _pruneDeletedBackupMetaMap(pEx);
            hasExtra = true;
          }
        });
        if (hasExtra) AppState.sharedSync.extra_master_meta = extraMap;
      } catch (_) {}
    }
  }

  function _defaultKonsinyasiSummary() {
    return { items: [], settlements: [], totals: { qty_terjual: 0, qty_sisa: 0, tagihan_belum_bayar: 0, sudah_dibayar: 0 } };
  }

  function buildFullBackupPayload() {
    const storageDump = {};
    try {
      if (_isPreviewModeActiveStore()) {
        const prevMap = AppState._previewBackupStorage;
        if (prevMap && typeof prevMap === 'object') {
          Object.keys(prevMap).forEach((k) => {
            if (k && /^(ons_|ONS_)/.test(k) && !_isProtectedBackupStorageKey(k) && prevMap[k] !== null && prevMap[k] !== undefined) {
              storageDump[k] = String(prevMap[k]);
            }
          });
        }
      } else if (typeof localStorage !== 'undefined') {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && /^(ons_|ONS_)/.test(k) && !_isProtectedBackupStorageKey(k)) {
            storageDump[k] = localStorage.getItem(k);
          }
        }
      }
    } catch (e) {}
    const prof = getStoreProfile();
    const penjualanSnap = (AppState.penjualan || []).map((p) => {
      if (!p || typeof p !== 'object' || !Object.prototype.hasOwnProperty.call(p, '_offlinePendingSync')) return p;
      const copy = Object.assign({}, p);
      delete copy._offlinePendingSync;
      return copy;
    });
    return {
      app: 'ONS_FARMA_DIGITAL',
      schema_version: (typeof global !== 'undefined' && global.ONS_CONFIG && global.ONS_CONFIG.APP_VERSION) || '18.200.0',
      exported_at: new Date().toISOString(),
      apotek: prof.nama_usaha || 'Apotek ONS Farma',
      counts: {
        masterObat: (AppState.masterObat || []).length,
        stokBatch: (AppState.stokBatch || []).length,
        penjualan: penjualanSnap.length,
        detailPenjualan: (AppState.detailPenjualan || []).length,
        fakturPbf: (AppState.fakturPbf || []).length,
        supplierPbf: (AppState.supplierPbf || []).length,
        members: (AppState.members || []).length
      },
      storage: storageDump,
      snapshot: {
        masterObat: AppState.masterObat || [],
        stokBatch: AppState.stokBatch || [],
        penjualan: penjualanSnap,
        detailPenjualan: AppState.detailPenjualan || [],
        fakturPbf: AppState.fakturPbf || [],
        supplierPbf: AppState.supplierPbf || [],
        members: AppState.members || [],
        shiftHistory: AppState.shiftHistory || [],
        mutasiStok: AppState.mutasiStok || [],
        konsinyasiSummary: AppState.konsinyasiSummary || _defaultKonsinyasiSummary(),
        jurnalKeuangan: AppState.jurnalKeuangan || [],
        piutangPelanggan: AppState.piutangPelanggan || [],
        suratPesanan: AppState.suratPesanan || [],
        pemeriksaanPasien: AppState.pemeriksaanPasien || [],
        rekamKlinis: AppState.rekamKlinis || [],
        copyResep: AppState.copyResep || [],
        masterDokter: AppState.masterDokter || [],
        coldChain: AppState.coldChain || [],
        omnichannelOrders: AppState.omnichannelOrders || [],
        crmKontak: AppState.crmKontak || [],
        antrianNotif: AppState.antrianNotif || [],
        deDokumen: AppState.deDokumen || [],
        staffDirectory: AppState.staffDirectory || [],
        mutasiCabang: AppState.mutasiCabang || [],
        strukTemplates: AppState.strukTemplates || [],
        masterKategori: AppState.masterKategori || [],
        masterSatuan: AppState.masterSatuan || [],
        masterRak: AppState.masterRak || [],
        masterGudang: AppState.masterGudang || [],
        masterKategoriPelanggan: AppState.masterKategoriPelanggan || [],
        masterPajak: AppState.masterPajak || [],
        activeShift: AppState.activeShift || null,
        rbacPermissions: AppState.rbacPermissions || {},
        sharedSync: AppState.sharedSync || {},
        storeSettings: getStoreSettings(),
        storeProfile: prof,
        auditSystem: AppState.auditSystem || loadCachedAuditSystem(AppState.cabangId || 'ONS-01'),
        storeBranches: AppState.storeBranches || AppState.branchesList || [],
        branchesList: AppState.branchesList || loadBranchesList(),
        cabangId: AppState.cabangId || 'ONS-01'
      }
    };
  }

  function downloadFullBackupJson() {
    const payload = buildFullBackupPayload();
    const c = _witaClock(new Date()) || { day: '01', month: '01', year: '2026', hour: '00', minute: '00' };
    const stamp = `${c.day}-${c.month}-${c.year}_${c.hour}${c.minute}`;
    const filename = `ONS_Farma_Backup_${stamp}.json`;
    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = typeof Blob === 'function' ? new Blob([jsonStr], { type: 'application/json;charset=utf-8;' }) : jsonStr;
    _triggerDownload(blob, filename);
    if (!_isPreviewModeActiveStore()) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(LAST_BACKUP_KEY, JSON.stringify({ timestamp: payload.exported_at, filename }));
        }
      } catch (e) {}
    }
    return { filename, counts: payload.counts, exported_at: payload.exported_at };
  }

  function restoreFullBackupJson(rawText, opts) {
    let parsed;
    try {
      parsed = JSON.parse(String(rawText || ''));
    } catch (e) {
      throw new Error('File backup tidak valid (bukan format JSON yang benar).');
    }
    if (!parsed || parsed.app !== 'ONS_FARMA_DIGITAL' || !parsed.storage || typeof parsed.storage !== 'object') {
      throw new Error('File ini bukan file Backup resmi ONS Farma Digital.');
    }
    const previewOnly = Boolean(opts && opts.previewOnly);
    _resetQrisFieldPrecedenceSeq();
    if (previewOnly) {
      AppState._isLocalBackupPreview = true;
      AppState._previewBackupStorage = Object.assign({}, parsed.storage);
    } else {
      AppState._isLocalBackupPreview = false;
      AppState._previewBackupStorage = null;
    }
    let keysRestored = 0;
    const snap = (parsed.snapshot && typeof parsed.snapshot === 'object') ? parsed.snapshot : null;
    const hasExplicitStoredRounding = Boolean(
      Object.prototype.hasOwnProperty.call(parsed.storage, POS_ROUNDING_KEY) &&
      parsed.storage[POS_ROUNDING_KEY] !== null &&
      parsed.storage[POS_ROUNDING_KEY] !== undefined
    );
    if (previewOnly) {
      Object.keys(parsed.storage).forEach((k) => {
        if (/^(ons_|ONS_)/.test(k) && !_isProtectedBackupStorageKey(k)) {
          if (parsed.storage[k] !== null && parsed.storage[k] !== undefined) {
            keysRestored++;
          }
        }
      });
      if (Object.prototype.hasOwnProperty.call(parsed.storage, DARK_KEY) && parsed.storage[DARK_KEY] !== null && parsed.storage[DARK_KEY] !== undefined) {
        AppState.darkMode = String(parsed.storage[DARK_KEY]) === '1';
      } else if (typeof localStorage !== 'undefined') {
        AppState.darkMode = localStorage.getItem(DARK_KEY) === '1';
      }
      _syncDarkModeDom(AppState.darkMode);
      AppState.multiCabangAktif = Object.prototype.hasOwnProperty.call(parsed.storage, MULTI_BRANCH_KEY) && String(parsed.storage[MULTI_BRANCH_KEY]) === '1';
    } else if (typeof localStorage !== 'undefined') {
      const prevSnapshot = new Map();
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && /^(ons_|ONS_)/.test(k) && !_isProtectedBackupStorageKey(k)) {
          prevSnapshot.set(k, localStorage.getItem(k));
          if (
            k !== DARK_KEY &&
            k !== 'ons_farma_v10_demo_db' &&
            !Object.prototype.hasOwnProperty.call(parsed.storage, k)
          ) {
            toRemove.push(k);
          }
        }
      }
      const targetKeys = Object.keys(parsed.storage).filter((k) => /^(ons_|ONS_)/.test(k) && !_isProtectedBackupStorageKey(k));
      targetKeys.forEach((k) => {
        if (!prevSnapshot.has(k)) {
          const curVal = localStorage.getItem(k);
          if (curVal !== null) prevSnapshot.set(k, curVal);
        }
      });

      try {
        toRemove.forEach((k) => { localStorage.removeItem(k); });
        targetKeys.forEach((k) => {
          if (parsed.storage[k] !== null && parsed.storage[k] !== undefined) {
            localStorage.setItem(k, String(parsed.storage[k]));
            keysRestored++;
          } else {
            localStorage.removeItem(k);
          }
        });
      } catch (storageErr) {
        try {
          targetKeys.forEach((k) => {
            if (!prevSnapshot.has(k)) localStorage.removeItem(k);
          });
          prevSnapshot.forEach((val, k) => {
            try { localStorage.setItem(k, val); } catch (_) {}
          });
        } catch (_) {}
        const isQuota = Boolean(
          storageErr && (
            storageErr.name === 'QuotaExceededError' ||
            storageErr.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
            storageErr.code === 22 ||
            storageErr.code === 1014 ||
            /quota/i.test(String(storageErr.message || ''))
          )
        );
        const restoreErr = new Error(isQuota
          ? 'Penyimpanan browser (localStorage) penuh saat memulihkan backup. Data lama telah dikembalikan utuh.'
          : 'Gagal memulihkan backup ke penyimpanan lokal (' + String((storageErr && storageErr.message) || storageErr) + '). Data lama telah dikembalikan utuh.');
        restoreErr.code = isQuota ? 507 : 500;
        throw restoreErr;
      }
      AppState.darkMode = localStorage.getItem(DARK_KEY) === '1';
      _syncDarkModeDom(AppState.darkMode);
      AppState.multiCabangAktif = localStorage.getItem(MULTI_BRANCH_KEY) === '1';
    }

    const _apiRef = (typeof global !== 'undefined' && global.ONSApi) ? global.ONSApi : (typeof window !== 'undefined' ? window.ONSApi : null);
    let _sesRef = null;
    try {
      const rawSsSes = (typeof sessionStorage !== 'undefined') ? sessionStorage.getItem('ons_farma_v10_session') : null;
      if (rawSsSes) {
        _sesRef = JSON.parse(rawSsSes);
      } else if (_apiRef && typeof _apiRef.getSession === 'function') {
        const hasLegacyLsSes = (typeof localStorage !== 'undefined') && Boolean(localStorage.getItem('ons_farma_v10_session'));
        if (!hasLegacyLsSes) _sesRef = _apiRef.getSession();
      }
    } catch (_) {
      _sesRef = null;
    }
    const _sesRole = (_sesRef && _sesRef.user && _sesRef.user.role) || (AppState.user && AppState.user.role) || '';
    const _sesCab = String((_sesRef && (_sesRef.cabang_id || (_sesRef.user && _sesRef.user.cabang_id))) || '').trim();
    const _isDemoRef = Boolean(_apiRef && typeof _apiRef.isDemoMode === 'function' && _apiRef.isDemoMode());
    if (snap && snap.cabangId) {
      const snapBr = String(snap.cabangId).trim() || 'ONS-01';
      AppState._backupPreviewBranch = snapBr;
      if (previewOnly) {
        AppState.cabangId = snapBr;
      } else if (_sesRole === 'Pemilik') {
        AppState.cabangId = snapBr;
        if (_sesRef && _apiRef && typeof _apiRef.setSession === 'function' && String(_sesRef.cabang_id || '') !== snapBr) {
          try { _apiRef.setSession(Object.assign({}, _sesRef, { cabang_id: snapBr })); } catch (_) {}
        }
      } else if (_sesRef && _sesCab) {
        AppState.cabangId = _sesCab;
      } else if (!_sesRef || _isDemoRef) {
        AppState.cabangId = snapBr;
      }
    } else {
      AppState._backupPreviewBranch = '';
      if (!previewOnly && _sesRef && _sesCab && _sesRole !== 'Pemilik') {
        AppState.cabangId = _sesCab;
      }
    }

    // Rehydrate storeProfile (from restored storage, else snapshot fallback, else clean default)
    if (_readStoreLsOrPreview(PROFILE_CACHE_KEY)) {
      AppState.storeProfile = loadCachedProfile();
    } else if (snap && snap.storeProfile && typeof snap.storeProfile === 'object') {
      AppState.storeProfile = null;
      setStoreProfile(snap.storeProfile);
    } else {
      AppState.storeProfile = loadCachedProfile();
    }

    // Reset optional master arrays cleanly from restored storage (prevent old session leakage) before applySyncedConfigExtras
    const _optionalMasterArrPairs = [
      ['masterKategori', 'ons_master_kategori_v1'],
      ['masterSatuan', 'ons_master_satuan_v1'],
      ['masterRak', 'ons_master_rak_v1'],
      ['masterGudang', 'ons_master_gudang_v1'],
      ['masterKategoriPelanggan', 'ons_master_kat_pelanggan_v1'],
      ['masterPajak', 'ons_master_pajak_v1']
    ];
    _optionalMasterArrPairs.forEach(([stateKey, lsKey]) => {
      AppState[stateKey] = [];
      try {
        const rawList = _readStoreLsOrPreview(lsKey);
        if (rawList) {
          const parsedList = JSON.parse(rawList);
          if (Array.isArray(parsedList)) AppState[stateKey] = parsedList;
        }
      } catch (_) {}
    });

    // Rehydrate storeSettings without leaking stale keys from memory, then apply extras
    AppState.storeSettings = null;
    let rawCfgHasExplicitRounding = false;
    const storedCfgRaw = _readStoreLsOrPreview(SETTINGS_CACHE_KEY);
    const hasStoredCfg = storedCfgRaw !== null;
    if (hasStoredCfg) {
      try {
        const rawCfgParsed = JSON.parse(storedCfgRaw || '{}');
        if (rawCfgParsed && typeof rawCfgParsed === 'object') {
          rawCfgHasExplicitRounding = rawCfgParsed.pembulatan_kasir !== undefined || rawCfgParsed.arah_pembulatan !== undefined || (rawCfgParsed.pos_rounding && typeof rawCfgParsed.pos_rounding === 'object');
        }
      } catch (_) {}
      AppState.storeSettings = loadCachedSettings();
    } else if (snap && snap.storeSettings && typeof snap.storeSettings === 'object') {
      rawCfgHasExplicitRounding = snap.storeSettings.pembulatan_kasir !== undefined || snap.storeSettings.arah_pembulatan !== undefined || (snap.storeSettings.pos_rounding && typeof snap.storeSettings.pos_rounding === 'object');
      AppState.storeSettings = Object.assign({}, defaultStoreSettings(), snap.storeSettings);
      if (previewOnly) {
        if (AppState._previewBackupStorage && typeof AppState._previewBackupStorage === 'object') {
          try { AppState._previewBackupStorage[SETTINGS_CACHE_KEY] = JSON.stringify(AppState.storeSettings); } catch (_) {}
        }
      } else {
        try {
          if (typeof localStorage !== 'undefined') localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(AppState.storeSettings));
        } catch (_) {}
      }
    } else {
      AppState.storeSettings = defaultStoreSettings();
    }
    applySyncedConfigExtras(AppState.storeSettings, { preservePosRounding: hasExplicitStoredRounding });
    if (hasExplicitStoredRounding && !rawCfgHasExplicitRounding) {
      const restoredRound = getPosRoundingConfig();
      if (restoredRound && typeof restoredRound === 'object') {
        AppState.storeSettings.pembulatan_kasir = Number(restoredRound.nominal !== undefined ? restoredRound.nominal : 100);
        const rArah = String(restoredRound.arah || 'terdekat').toLowerCase();
        AppState.storeSettings.arah_pembulatan = (rArah === 'keatas' || rArah === 'up' || rArah === 'atas')
          ? 'KEATAS'
          : ((rArah === 'kebawah' || rArah === 'down' || rArah === 'bawah') ? 'KEBAWAH' : 'TERDEKAT');
      }
    }

    // Rehydrate auditSystem for active cabangId
    const curCab = AppState.cabangId || 'ONS-01';
    AppState.auditSystem = null;
    const hasStoredAudit = Boolean(
      _readStoreLsOrPreview(AUDIT_SYS_KEY + '_' + curCab) ||
      _readStoreLsOrPreview('ONS_AUDIT_SYS_V1_' + curCab) ||
      _readStoreLsOrPreview(AUDIT_SYS_KEY)
    );
    if (hasStoredAudit) {
      AppState.auditSystem = loadCachedAuditSystem(curCab);
    } else if (snap && snap.auditSystem && typeof snap.auditSystem === 'object') {
      setAuditSystem(Object.assign({}, snap.auditSystem, { cabang_id: snap.auditSystem.cabang_id || curCab }));
    } else {
      AppState.auditSystem = loadCachedAuditSystem(curCab);
    }

    if (snap) {
      _BACKUP_SNAPSHOT_ARRAY_KEYS.forEach((k) => {
        AppState[k] = Array.isArray(snap[k]) ? snap[k] : [];
      });
      _optionalMasterArrPairs.forEach(([k]) => {
        if (Array.isArray(snap[k])) AppState[k] = snap[k];
      });
      AppState.konsinyasiSummary = (snap.konsinyasiSummary && typeof snap.konsinyasiSummary === 'object' && !Array.isArray(snap.konsinyasiSummary))
        ? snap.konsinyasiSummary
        : _defaultKonsinyasiSummary();
      AppState.sharedSync = (snap.sharedSync && typeof snap.sharedSync === 'object' && !Array.isArray(snap.sharedSync))
        ? Object.assign({}, snap.sharedSync)
        : {};
      AppState.storeBranches = Array.isArray(snap.storeBranches) ? snap.storeBranches : [];
      if (Array.isArray(snap.branchesList)) {
        AppState.branchesList = snap.branchesList;
      } else if (Array.isArray(snap.storeBranches) && snap.storeBranches.length) {
        AppState.branchesList = snap.storeBranches;
      } else {
        AppState.branchesList = loadBranchesList();
      }
      AppState.rbacPermissions = (snap.rbacPermissions && typeof snap.rbacPermissions === 'object' && !Array.isArray(snap.rbacPermissions))
        ? snap.rbacPermissions
        : {};
      AppState.activeShift = (snap.activeShift && typeof snap.activeShift === 'object')
        ? snap.activeShift
        : ((AppState.shiftHistory || []).find((s) => s && String(s.status_shift || '').toUpperCase() === 'TERBUKA' && (!curCab || curCab.toUpperCase() === 'ALL' || !s.cabang_id || String(s.cabang_id) === curCab)) || null);
      AppState.branchStockCompare = snap.branchStockCompare !== undefined ? snap.branchStockCompare : null;
    } else {
      _BACKUP_SNAPSHOT_ARRAY_KEYS.forEach((k) => {
        AppState[k] = [];
      });
      AppState.konsinyasiSummary = _defaultKonsinyasiSummary();
      AppState.sharedSync = {};
      AppState.storeBranches = [];
      AppState.branchesList = loadBranchesList();
      AppState.rbacPermissions = {};
      AppState.activeShift = null;
      AppState.branchStockCompare = null;
    }
    _hydrateBackupSharedSyncAndMirrors(curCab);

    // Reset POS carts cleanly and force reload from restored ONS_POS_CARTS_V1*
    AppState.carts = [
      { id: 'K1', label: 'Pelanggan #1', channel: 'Toko Fisik', id_member: 'UMUM', tier_harga: 'UMUM', items: [], diskon_global: 0, held_note: '', held_at: '' }
    ];
    AppState.activeCartIdx = 0;
    AppState.posSearchQ = '';
    AppState.posFilterGol = '';
    AppState._forcePosCartRestore = true;
    if (typeof global.posRestoreCarts === 'function') {
      try { global.posRestoreCarts({ force: true }); } catch (_) {}
    }

    invalidateStockIndex();
    if (!previewOnly) {
      try {
        if (global.ONSApi && typeof global.ONSApi.clearCachedReads === 'function') {
          global.ONSApi.clearCachedReads();
        }
      } catch (_) {}
    }
    return {
      keysRestored,
      previewOnly,
      exportedAt: parsed.exported_at || '',
      apotek: parsed.apotek || 'Apotek ONS Farma',
      counts: parsed.counts || {},
      hasDemoDb: Boolean(parsed.storage && parsed.storage['ons_farma_v10_demo_db'])
    };
  }

  // ============================================================================
  // #4 RADAR ANTI-SALAH BELI & PERBANDINGAN HARGA PBF OTOMATIS
  // ============================================================================
  function getObatPurchaseBenchmark(idObat) {
    if (!idObat) return { lastBuy: null, cheapestBuy: null, highestBuy: null, pbfCount: 0, historyCount: 0 };
    const batches = (AppState.stokBatch || []).filter((b) => b && b.id_obat === idObat && Number(b.hpp_beli || b.hpp_batch || 0) > 0);
    const fakMap = new Map();
    (AppState.fakturPbf || []).forEach((f) => {
      if (f && f.no_faktur_pbf) fakMap.set(f.no_faktur_pbf, f);
    });
    const rows = batches.map((b) => {
      const f = b.no_faktur_pbf ? fakMap.get(b.no_faktur_pbf) : null;
      const hpp = Number(b.hpp_beli || b.hpp_batch || 0);
      const pbf = String(b.id_pbf || (f && (f.id_pbf || f.nama_pbf)) || '').trim() || 'PBF Umum';
      const tgl = normalizeDateIso((f && (f.tgl_terima || f.tgl_faktur)) || b.created_at || b.tgl_masuk || '') || String(b.created_at || '').slice(0, 10) || '';
      return { hpp, pbf, tgl, no_faktur: b.no_faktur_pbf || '-' };
    });

    if (!rows.length) {
      const ob = (AppState.masterObat || []).find((m) => m.id_obat === idObat);
      const refHpp = ob ? Number(ob.hpp_terakhir || ob.hpp_avg || 0) : 0;
      if (refHpp > 0) {
        const defEntry = { hpp: refHpp, pbf: (ob && ob.pbf_utama) || 'Master Obat', tgl: '', no_faktur: '-' };
        return { lastBuy: defEntry, cheapestBuy: defEntry, highestBuy: defEntry, pbfCount: 1, historyCount: 1 };
      }
      return { lastBuy: null, cheapestBuy: null, highestBuy: null, pbfCount: 0, historyCount: 0 };
    }

    const byDate = rows.slice().sort((a, b) => String(b.tgl || '').localeCompare(String(a.tgl || '')));
    const byPrice = rows.slice().sort((a, b) => a.hpp - b.hpp);
    const pbfSet = new Set(rows.map((r) => r.pbf).filter(Boolean));
    return {
      lastBuy: byDate[0],
      cheapestBuy: byPrice[0],
      highestBuy: byPrice[byPrice.length - 1],
      pbfCount: pbfSet.size,
      historyCount: rows.length
    };
  }

  // ============================================================================
  // #5 RADAR ANTI-KEBOCORAN (PENGAWASAN KHUSUS PEMILIK / APJ)
  // ============================================================================
  function getOwnerLeakageRadar(daysWindow = 1) {
    const winDays = Math.max(1, Number(daysWindow || 1));
    const cutoffIso = witaYmd(-(winDays - 1));
    const activeCab = AppState.cabangId || 'ONS-01';
    const inBr = (rec) => !rec || activeCab === 'ALL' || !rec.cabang_id || String(rec.cabang_id) === String(activeCab);
    const inWindow = (rawDate) => {
      const iso = normalizeDateIso(rawDate) || String(rawDate || '').slice(0, 10);
      if (!iso) return false;
      return iso >= cutoffIso;
    };

    const diskonRugi = [];
    const returVoid = [];
    (AppState.penjualan || []).forEach((p) => {
      if (!p || !inBr(p) || !inWindow(p.tanggal)) return;
      const status = String(p.status_trx || 'LUNAS').trim().toUpperCase();
      const gt = Number(p.grand_total || 0);
      const disc = Number(p.diskon_total || p.diskon_rp || 0);
      const bruto = gt + disc;
      const discPct = bruto > 0 ? Math.round((disc / bruto) * 1000) / 10 : 0;
      const hpp = Number(p.total_hpp || 0);
      const netRev = calcSaleNetOmzet(p);
      const laba = (p.estimasi_margin !== undefined && p.estimasi_margin !== null && p.estimasi_margin !== '')
        ? Number(p.estimasi_margin)
        : (netRev - hpp);

      if (_isCancelledSaleStatus(status) || status === 'RETUR_SEBAGIAN' || Number(p.qty_retur || 0) > 0) {
        returVoid.push({
          no_invoice: p.no_invoice || '-',
          tanggal: p.tanggal || '',
          kasir: p.kasir_id || '-',
          nominal: gt,
          alasan: p.retur_alasan || status
        });
      } else if (laba < 0 || discPct >= 15) {
        diskonRugi.push({
          no_invoice: p.no_invoice || '-',
          tanggal: p.tanggal || '',
          kasir: p.kasir_id || '-',
          nominal: gt,
          diskon: disc,
          discPct,
          laba,
          reason: laba < 0 ? 'Jual Rugi (< HPP)' : `Diskon Besar (${discPct}%)`
        });
      }
    });

    const stokKurangManual = [];
    (AppState.mutasiStok || []).forEach((m) => {
      if (!m || !inBr(m) || !inWindow(m.timestamp)) return;
      const qty = Number(m.qty_ubah || 0);
      const jenis = String(m.jenis_mutasi || '').toUpperCase();
      if (qty < 0 && /(OPNAME|PENYESUAIAN|ADJUST|RUSAK|HILANG|KOREKSI|MUSNAH|SELISIH)/.test(jenis)) {
        const ob = (AppState.masterObat || []).find((o) => o.id_obat === m.id_obat);
        const hpp = Number(m.hpp_beli || (ob && ob.hpp_avg) || 0);
        stokKurangManual.push({
          id_obat: m.id_obat,
          nama_dagang: m.nama_dagang || (ob && ob.nama_dagang) || m.id_obat,
          no_batch: m.no_batch || '-',
          qty_kurang: Math.abs(qty),
          nilai_hpp: Math.abs(qty) * hpp,
          jenis,
          user: m.user_id || '-',
          catatan: m.catatan || '-',
          timestamp: m.timestamp || ''
        });
      }
    });

    const selisihShift = [];
    (AppState.shiftHistory || []).forEach((sh) => {
      if (!sh || !inBr(sh) || String(sh.status_shift || '').toUpperCase() === 'TERBUKA') return;
      if (!inWindow(sh.tgl_tutup || sh.tgl_buka)) return;
      const sel = Number(sh.selisih_kas || 0);
      if (Math.abs(sel) > 0) {
        selisihShift.push({
          id_shift: sh.id_shift || '-',
          kasir: sh.kasir_id || '-',
          tgl_tutup: sh.tgl_tutup || '',
          selisih: sel,
          catatan: sh.catatan_handover || '-'
        });
      }
    });

    const totalAlerts = diskonRugi.length + returVoid.length + stokKurangManual.length + selisihShift.length;
    return { totalAlerts, diskonRugi, returVoid, stokKurangManual, selisihShift, daysWindow: winDays };
  }

  // ============================================================================
  // #6 PELACAK OBAT YANG HARGANYA BERUBAH HARI INI (UNTUK LABEL RAK / SHELF TALKER)
  // ============================================================================
  const PRICE_CHANGED_LOG_KEY = 'ons_price_changed_log_v1';

  function getPriceChangedLog() {
    try {
      const raw = _readStoreLsOrPreview(PRICE_CHANGED_LOG_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }

  function markObatPriceChanged(idObat, oldPrice, newPrice) {
    if (!idObat) return false;
    if (AppState && AppState._isLocalBackupPreview) return false;
    const todayIso = witaYmd(0);
    const log = getPriceChangedLog();
    log[idObat] = {
      id_obat: idObat,
      date: todayIso,
      old_price: Number(oldPrice || 0),
      new_price: Number(newPrice || 0),
      at: new Date().toISOString()
    };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PRICE_CHANGED_LOG_KEY, JSON.stringify(log));
      }
    } catch (e) {}
  }

  function getTodayChangedPriceObatIds(dateIso) {
    const targetIso = dateIso || witaYmd(0);
    const log = getPriceChangedLog();
    return Object.keys(log).filter((id) => log[id] && log[id].date === targetIso);
  }

  global.ONSStore = {
    DARK_KEY,
    MULTI_BRANCH_KEY,
    EXTRA_BRANCHES_KEY,
    loadBranchesList,
    _SHARED_LS_MIRROR,
    _EXTRA_MASTER_LS_MAP,
    getLastBackupInfo,
    buildFullBackupPayload,
    downloadFullBackupJson,
    restoreFullBackupJson,
    getObatPurchaseBenchmark,
    getOwnerLeakageRadar,
    getPriceChangedLog,
    markObatPriceChanged,
    getTodayChangedPriceObatIds,
    autoDetectGolonganBpom,
    resolveObatJenisSp,
    AppState,
    defaultStoreProfile,
    loadCachedProfile,
    DEFAULT_MASTER_KATEGORI,
    DEFAULT_MASTER_SATUAN,
    DEFAULT_MASTER_RAK,
    DEFAULT_MASTER_GUDANG,
    DEFAULT_MASTER_KAT_PELANGGAN,
    DEFAULT_MASTER_PAJAK,
    sanitizeLegacyOwnerName,
    getStoreProfile,
    setStoreProfile,
    getLastProfileStorageMeta,
    buildLightweightProfileForLocal,
    normalizeStatusPkp,
    resolveEffectiveStatusPkp,
    calcSalePpn,
    calcSaleNetOmzet,
    defaultStoreSettings,
    getStoreSettings,
    getStoreConfig: getStoreSettings,
    setStoreSettings,
    applySyncedConfigExtras,
    syncConfigPatch,
    getProfileCompleteness,
    compressImageFile,
    normalizeWa62,
    buildWaUrl,
    formatStrukWaMessage,
    _isCancelledSaleStatus,
    buildOwnerDailyDigestText,
    toggleDarkMode,
    rp,
    parseNumber,
    parseNum: parseNumber,
    formatNumberWithDots,
    formatDots: formatNumberWithDots,
    maskNumberInput,
    renderStatusBadge,
    statusBadge: renderStatusBadge,
    renderSkeleton,
    renderEmptyState,
    infoTooltip,
    showShortcutCheatSheet,
    renderShortcutItems,
    renderSparklineSvg,
    SHORTCUT_REGISTRY,
    emptyState: renderEmptyState,
    Feedback,
    playFeedback: Feedback.play,
    esc,
    escJs,
    safeUrl,
    normalizeMediaUrl,
    formatTgl,
    daysUntil,
    yearsOld,
    bpomBadge,
    getRole,
    RBAC_MODULE_CATALOG,
    DEFAULT_ROLE_PERMS,
    getUserPermissions,
    canAccessView,
    canAccessSubTab,
    canEditMasterObat,
    canEditMasterDokter,
    canEditSupplierPbf,
    canEditMasterSales,
    defaultAuditSystem,
    loadCachedAuditSystem,
    getAuditSystem,
    setAuditSystem,
    canSeeFinancialCost,
    canOverridePosPrice,
    isSpWaitingStatus,
    isMultiBranchEnabled,
    getActiveBranches,
    getBranchLabel,
    setMultiBranchMode,
    isBatchExpired,
    normalizeDateIso,
    localYmd,
    localYm,
    localDateTime,
    witaIsoNow,
    witaYmd,
    witaYm,
    witaYmdFromIso,
    _witaClock,
    _witaYmdFromDate,
    formatEd,
    invalidateStockIndex,
    getMasterObatMap,
    getObatById,
    getTotalStok,
    getSellableStok,
    getReservedOtherCartsQty,
    getAvailableSellableStokForCart,
    getNearestEdBatch,
    getNearestSellableBatch,
    estimateFefoCost,
    getStokMin,
    getStokMax,
    isLowStock,
    isCriticalStock,
    calcSuggestedOrderQty,
    getObatUnitOptions,
    checkCartCdss,
    getEffectiveObatPrice,
    getNearEdBatchInfo,
    formatMemberProgram,
    buildPioScheduleWaText,
    renderDokterDatalistHtml,
    toast: showToast,
    openModal,
    isModalOpen,
    closeModal,
    setModalLock,
    isModalLocked,
    onModalClose,
    openDrawer,
    closeDrawer,
    hasConfiguredQrisMerchant,
    validateQrisStaticPayload,
    getQrisMerchantConfig: _getQrisMerchantConfig,
    pickQrisConfigField: _pickQrisConfigField,
    clearQrisConfigField,
    buildQrisEmvcoPayload,
    encodeQrMatrix,
    renderSvgQr,
    exportDataset,
    downloadFile: _triggerDownload,
    printHtmlZone,
    printHtml: printHtmlZone,
    ThermalPrinter,
    getPosRoundingConfig,
    savePosRoundingConfig,
    calculateRounding,
    _isLegacySensitive,
    sanitizeLegacyOwnerName,
    parseSplitPaymentParts
  };
})(window);


/* ============================================================
   ONS FARMA v18.31.0 — GLOBAL UX UTILITIES
   - Item #4: Konfirmasi Hapus Global
   - Item #5: Toast/Error Notification System
   - Item #7: Page Transition Helper
   - Item #8: Keyboard Shortcuts
   ============================================================ */

// ===== ITEM #4: KONFIRMASI HAPUS GLOBAL ELEGAN & PROMISE-BASED (YA & TIDAK) =====
(function () {
  function _cleanupConfirmOverlays() {
    document.querySelectorAll('.ons-confirm-overlay').forEach((el) => {
      try { if (typeof el._onsForceCancel === 'function') el._onsForceCancel(); } catch (_) {}
      try { el.remove(); } catch (_) {}
    });
  }

  function _capturePreOverlayFocus() {
    const el = (typeof document !== 'undefined') ? document.activeElement : null;
    if (!el) return null;
    if (typeof el.closest === 'function' && el.closest('.ons-confirm-overlay')) return null;
    return el;
  }

  function _handleOverlayTabTrap(overlay, e) {
    if (!overlay || e.key !== 'Tab') return false;
    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
    const raw = Array.from(overlay.querySelectorAll(
      'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
    ));
    const focusables = raw.filter((el) => !el.hidden && (!el.style || el.style.display !== 'none') && el.offsetParent !== null);
    if (!focusables.length) return true;
    const active = document.activeElement;
    const inOverlay = typeof overlay.contains === 'function' ? overlay.contains(active) : focusables.includes(active);
    const curIdx = focusables.indexOf(active);
    let nextEl;
    if (!inOverlay || curIdx < 0) {
      nextEl = e.shiftKey ? focusables[focusables.length - 1] : focusables[0];
    } else {
      const nextIdx = (curIdx + (e.shiftKey ? -1 : 1) + focusables.length) % focusables.length;
      nextEl = focusables[nextIdx];
    }
    if (nextEl && typeof nextEl.focus === 'function') {
      try { nextEl.focus({ preventScroll: true }); } catch (_) {}
    }
    return true;
  }

  function _restoreOverlayFocus(overlay, prevFocused) {
    if (overlay) {
      if (!overlay.dataset) overlay.dataset = {};
      overlay.dataset.closing = '1';
      if (typeof overlay.setAttribute === 'function') overlay.setAttribute('data-closing', '1');
    }
    const activeOverlay = document.querySelector('.ons-confirm-overlay:not([data-closing="1"])');
    if (activeOverlay) return;
    if (prevFocused && typeof prevFocused.focus === 'function' && (!document.body || typeof document.body.contains !== 'function' || document.body.contains(prevFocused))) {
      try { prevFocused.focus({ preventScroll: true }); } catch (_) {}
    }
  }

window.onsConfirmDialog = function(opts, onConfirm, onCancel) {
  return new Promise((resolve) => {
    const config = typeof opts === 'string' ? { itemName: opts } : (opts || {});
    const title = config.title || 'Konfirmasi Hapus';
    const itemName = config.itemName || config.name || '';
    const message = config.message || (itemName ? `Apakah Anda yakin ingin menghapus <strong class="text-rose-600 font-bold" style="color:#ef4444">${(window.ONSStore && window.ONSStore.esc) ? window.ONSStore.esc(itemName) : itemName}</strong>?` : 'Apakah Anda yakin ingin melanjutkan tindakan ini?');
    const subtext = config.subtext !== undefined ? config.subtext : 'Data yang dihapus tidak dapat dikembalikan.';
    const cancelText = config.cancelText || 'Tidak';
    const confirmText = config.confirmText || 'Ya, Hapus';
    const tone = config.tone || 'danger';
    const isDanger = tone === 'danger';
    const isPrimary = tone === 'primary' || tone === 'info';
    const iconBg = isDanger ? 'rgba(239,68,68,0.14)' : (isPrimary ? 'rgba(37,99,235,0.14)' : 'rgba(245,158,11,0.14)');
    const iconBorder = isDanger ? 'rgba(239,68,68,0.32)' : (isPrimary ? 'rgba(37,99,235,0.32)' : 'rgba(245,158,11,0.32)');
    const iconStroke = isDanger ? '#ef4444' : (isPrimary ? '#2563eb' : '#f59e0b');
    const heroSvg = isDanger
      ? '<svg width="26" height="26" fill="none" stroke="' + iconStroke + '" stroke-width="2.2" viewBox="0 0 24 24"><polyline points="3,6 5,6 21,6"/><path d="M19,6l-1,14a2,2,0,0,1-2,2H8a2,2,0,0,1-2-2L5,6"/><path d="M10,11v6M14,11v6"/><path d="M9,6V4a1,1,0,0,1,1-1h4a1,1,0,0,1,1,1v2"/></svg>'
      : (isPrimary
        ? '<svg width="26" height="26" fill="none" stroke="' + iconStroke + '" stroke-width="2.2" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>'
        : '<svg width="26" height="26" fill="none" stroke="' + iconStroke + '" stroke-width="2.2" viewBox="0 0 24 24"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>');
    const okBtnStyle = isPrimary ? 'background:linear-gradient(135deg,#1d4ed8,#2563eb);box-shadow:0 4px 12px rgba(37,99,235,0.28);' : (tone === 'warning' ? 'background:linear-gradient(135deg,#d97706,#f59e0b);box-shadow:0 4px 12px rgba(217,119,6,0.28);' : '');
    const okBtnSvg = isDanger
      ? '<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><polyline points="3,6 5,6 21,6"/><path d="M19,6l-1,14a2,2,0,0,1-2,2H8a2,2,0,0,1-2-2L5,6"/></svg>'
      : '<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>';

    // Bersihkan dialog lama jika ada yang masih menggantung (panggil hook cancel dulu agar Promise & listener tidak bocor)
    _cleanupConfirmOverlays();
    const prevFocused = _capturePreOverlayFocus();

    const overlay = document.createElement('div');
    overlay.className = 'ons-confirm-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    overlay.innerHTML = `
      <div class="ons-confirm-box shadow-2xl">
        <div style="text-align:center;margin-bottom:1.35rem">
          <div style="width:58px;height:58px;background:${iconBg};border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 1rem;flex-shrink:0;border:1.5px solid ${iconBorder}">
            ${heroSvg}
          </div>
          <h3 style="font-size:1.12rem;font-weight:800;margin:0 0 0.5rem;color:var(--ons-text-main,#0f172a)">${(window.ONSStore && window.ONSStore.esc) ? window.ONSStore.esc(title) : title}</h3>
          <div style="color:var(--ons-text-soft,#475569);font-size:0.86rem;margin:0;line-height:1.6">
            ${message}
            ${subtext ? `<div style="font-size:0.78rem;opacity:0.88;margin-top:0.45rem;color:var(--ons-text-muted,#64748b)">${(window.ONSStore && window.ONSStore.esc) ? window.ONSStore.esc(subtext) : subtext}</div>` : ''}
          </div>
        </div>
        <div style="display:flex;gap:0.75rem;align-items:center">
          <button type="button" id="ons-confirm-cancel" class="ons-confirm-btn-no">
            ${(window.ONSStore && window.ONSStore.esc) ? window.ONSStore.esc(cancelText) : cancelText}
          </button>
          <button type="button" id="ons-confirm-ok" class="ons-confirm-btn-yes" style="${okBtnStyle}">
            ${okBtnSvg}
            <span>${(window.ONSStore && window.ONSStore.esc) ? window.ONSStore.esc(confirmText) : confirmText}</span>
          </button>
        </div>
      </div>`;

    document.body.appendChild(overlay);

    let finished = false;
    const finish = (result) => {
      if (finished) return;
      finished = true;
      document.removeEventListener('keydown', escHandler, true);
      overlay.style.opacity = '0';
      overlay.style.transition = 'opacity 0.14s ease';
      _restoreOverlayFocus(overlay, prevFocused);
      setTimeout(() => {
        try { overlay.remove(); } catch (_) {}
      }, 140);

      try {
        if (result) {
          if (typeof onConfirm === 'function') onConfirm();
          if (typeof config.onConfirm === 'function') config.onConfirm();
        } else {
          if (typeof onCancel === 'function') onCancel();
          if (typeof config.onCancel === 'function') config.onCancel();
        }
      } finally {
        resolve(result);
      }
    };

    const btnCancel = overlay.querySelector('#ons-confirm-cancel');
    const btnOk = overlay.querySelector('#ons-confirm-ok');
    if (!btnCancel && !btnOk && typeof window.confirm === 'function') {
      try { overlay.remove(); } catch (_) {}
      const rawMsg = config.plainText || String(title ? title + '\n' + (config.message || '') : (config.message || '')).replace(/<[^>]+>/g, '');
      const ok = Boolean(window.confirm(rawMsg));
      if (ok) {
        if (typeof onConfirm === 'function') onConfirm();
        if (typeof config.onConfirm === 'function') config.onConfirm();
      } else {
        if (typeof onCancel === 'function') onCancel();
        if (typeof config.onCancel === 'function') config.onCancel();
      }
      resolve(ok);
      return;
    }
    if (btnCancel) btnCancel.onclick = () => finish(false);
    if (btnOk) btnOk.onclick = () => finish(true);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(false); });

    const isDangerConfirm = config.tone === 'danger' || config.type === 'danger';
    // v18.139: Enter yang "terbawa" dari aksi sebelumnya (mis. Enter di input pembayaran / key-repeat)
    // diabaikan selama 300 ms pertama agar dialog tidak langsung terkonfirmasi tanpa sengaja.
    const openedAtMs = Date.now();
    function escHandler(e) {
      if (_handleOverlayTabTrap(overlay, e)) return;
      if (e.key === 'Enter' && (Date.now() - openedAtMs) < 300) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        finish(false);
      } else if (e.key === 'Enter' && (document.activeElement === btnOk || (!isDangerConfirm && document.activeElement !== btnCancel))) {
        e.preventDefault();
        e.stopPropagation();
        finish(true);
      }
    }
    document.addEventListener('keydown', escHandler, true);
    overlay._onsForceCancel = () => finish(false);

    // v18.139: fokus ke tombol Batal secara SINKRON (bukan setTimeout) agar tidak ada jendela waktu
    // di mana fokus masih di elemen lama dan Enter memicu konfirmasi.
    if (btnCancel) {
      try { btnCancel.focus(); } catch (_) {}
    }
  });
};

window.onsConfirmDelete = function(itemNameOrOpts, onConfirm, onCancel, extraOpts) {
  if (typeof itemNameOrOpts === 'object' && itemNameOrOpts !== null) {
    return window.onsConfirmDialog(Object.assign({
      title: 'Konfirmasi Hapus',
      confirmText: 'Ya, Hapus',
      cancelText: 'Tidak'
    }, itemNameOrOpts), onConfirm, onCancel);
  }
  return window.onsConfirmDialog(Object.assign({
    itemName: itemNameOrOpts,
    title: 'Konfirmasi Hapus',
    confirmText: 'Ya, Hapus',
    cancelText: 'Tidak'
  }, extraOpts || {}), onConfirm, onCancel);
};

window.onsConfirm = window.onsConfirmDelete;

window.onsConfirmAction = function(messageOrOpts, extraOpts) {
  const esc = (v) => (window.ONSStore && window.ONSStore.esc) ? window.ONSStore.esc(v) : String(v || '');
  const cfg = typeof messageOrOpts === 'string'
    ? Object.assign({ messageText: messageOrOpts }, extraOpts || {})
    : Object.assign({}, messageOrOpts || {});
  const plainText = cfg.plainText || cfg.messageText || String(cfg.message || '').replace(/<[^>]+>/g, '') || cfg.title || 'Lanjutkan tindakan ini?';
  const lines = String(plainText).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const title = cfg.title || (lines.length > 1 && lines[0].length <= 60 ? lines[0].replace(/:$/, '') : 'Konfirmasi Tindakan');
  const htmlBody = cfg.message || lines.map((ln, idx) => (idx === 0 && title === ln.replace(/:$/, '') ? '' : esc(ln))).filter(Boolean).join('<br/>') || esc(plainText);
  return window.onsConfirmDialog(Object.assign({
    tone: cfg.tone || 'primary',
    title,
    message: htmlBody,
    plainText,
    subtext: cfg.subtext !== undefined ? cfg.subtext : '',
    confirmText: cfg.confirmText || 'Ya, Lanjutkan',
    cancelText: cfg.cancelText || 'Batal'
  }, extraOpts || {}));
};

window.onsPromptDialog = function(opts) {
  return new Promise((resolve) => {
    const config = typeof opts === 'string' ? { message: opts } : (opts || {});
    const esc = (v) => (window.ONSStore && window.ONSStore.esc) ? window.ONSStore.esc(v) : String(v || '');
    const title = config.title || 'Masukkan Informasi';
    const message = config.message || '';
    const defaultValue = config.defaultValue || '';
    const placeholder = config.placeholder || 'Ketik di sini...';
    const inputType = config.inputType || 'text';
    const inputMode = config.inputMode ? ` inputmode="${esc(config.inputMode)}"` : '';
    const maxLen = config.maxLength ? ` maxlength="${Number(config.maxLength)}"` : '';
    const autoComp = inputType === 'password' ? ' autocomplete="off"' : '';
    const cancelText = config.cancelText || 'Batal';
    const confirmText = config.confirmText || 'Lanjutkan';
    const isDanger = config.tone === 'danger';

    _cleanupConfirmOverlays();
    const prevFocused = _capturePreOverlayFocus();

    const overlay = document.createElement('div');
    overlay.className = 'ons-confirm-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML = `
      <div class="ons-confirm-box shadow-2xl" style="max-width:440px">
        <div style="margin-bottom:1.1rem">
          <h3 style="font-size:1.08rem;font-weight:800;margin:0 0 0.4rem;color:var(--ons-text-main,#0f172a)">${esc(title)}</h3>
          ${message ? `<p style="color:var(--ons-text-soft,#475569);font-size:0.84rem;margin:0 0 0.85rem;line-height:1.5">${message}</p>` : ''}
          <input id="ons-prompt-input" type="${esc(inputType)}"${inputMode}${maxLen}${autoComp} class="ons-input w-full text-sm${inputType === 'password' ? ' font-mono-num tracking-widest' : ''}" value="${esc(defaultValue)}" placeholder="${esc(placeholder)}"/>
        </div>
        <div style="display:flex;gap:0.75rem;align-items:center">
          <button type="button" id="ons-prompt-cancel" class="ons-confirm-btn-no">${esc(cancelText)}</button>
          <button type="button" id="ons-prompt-ok" class="ons-confirm-btn-yes" style="${isDanger ? '' : 'background:linear-gradient(135deg,#1d4ed8,#2563eb);box-shadow:0 4px 12px rgba(37,99,235,0.28);'}">${esc(confirmText)}</button>
        </div>
      </div>`;

    document.body.appendChild(overlay);
    const inp = overlay.querySelector('#ons-prompt-input');
    const btnCancel = overlay.querySelector('#ons-prompt-cancel');
    const btnOk = overlay.querySelector('#ons-prompt-ok');

    let finished = false;
    const finish = (val) => {
      if (finished) return;
      finished = true;
      document.removeEventListener('keydown', keyHandler, true);
      overlay.style.opacity = '0';
      overlay.style.transition = 'opacity 0.14s ease';
      _restoreOverlayFocus(overlay, prevFocused);
      setTimeout(() => { try { overlay.remove(); } catch (_) {} }, 140);
      resolve(val);
    };

    if (btnCancel) btnCancel.onclick = () => finish(null);
    if (btnOk) btnOk.onclick = () => finish(inp ? inp.value : '');
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(null); });
    const openedAtMs = Date.now();
    function keyHandler(e) {
      if (_handleOverlayTabTrap(overlay, e)) return;
      if (e.key === 'Enter' && (Date.now() - openedAtMs) < 300) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        finish(null);
      } else if (e.key === 'Enter') {
        const targetTag = (e.target && e.target.tagName) ? String(e.target.tagName).toUpperCase() : '';
        if (targetTag === 'TEXTAREA') return;
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        if (btnCancel && typeof document !== 'undefined' && document.activeElement === btnCancel) {
          finish(null);
        } else {
          finish(inp ? inp.value : '');
        }
      }
    }
    document.addEventListener('keydown', keyHandler, true);
    overlay._onsForceCancel = () => finish(null);
    if (inp) {
      try { inp.focus(); } catch (_) {}
      setTimeout(() => { if (!finished) { try { inp.focus(); if (typeof inp.select === 'function') inp.select(); } catch (_) {} } }, 50);
    } else if (btnCancel) {
      try { btnCancel.focus(); } catch (_) {}
    }
  });
};
})();

// ===== ITEM #5: TOAST NOTIFICATION SYSTEM (Unified with showToast) =====
// Catatan: fungsi showToast berada di dalam closure modul di atas dan sudah diekspor
// sebagai window.toast. Alias di bawah memanggil window.toast agar tidak memicu
// ReferenceError "showToast is not defined" saat dipanggil dari luar closure.
(function () {
  const _callToast = function (msg, type, duration, undoOpts) {
    if (typeof window.toast === 'function') return window.toast(msg, type, duration, undoOpts);
    if (typeof console !== 'undefined') console.log('[Toast]', type || 'info', msg);
    return null;
  };
  window.onsShowToast   = function (msg, type, duration, undoOpts) { return _callToast(msg, type, duration, undoOpts); };
  window.onsShowSuccess = function (msg, dur, undoOpts) { return _callToast(msg, 'success', dur, undoOpts); };
  window.onsShowError   = function (msg, dur, undoOpts) { return _callToast(msg, 'error', dur, undoOpts); };
  window.onsShowWarning = function (msg, dur, undoOpts) { return _callToast(msg, 'warning', dur, undoOpts); };
  window.onsShowInfo    = function (msg, dur, undoOpts) { return _callToast(msg, 'info', dur, undoOpts); };
})();

// ===== ITEM #7: PAGE TRANSITION HELPER =====
window.onsAnimateView = function(containerEl) {
  if (!containerEl) return;
  containerEl.classList.remove('ons-view-enter');
  void containerEl.offsetWidth; // force reflow
  containerEl.classList.add('ons-view-enter');
};

window.onsAnimateTab = function(containerEl) {
  if (!containerEl) return;
  containerEl.classList.remove('ons-tab-content-enter');
  void containerEl.offsetWidth;
  containerEl.classList.add('ons-tab-content-enter');
};

// Auto-inject animasi ke mainViewSlot saat navigasi antar menu/subtab saja (hindari re-trigger saat update isi keranjang/tabel)
(function patchViewTransition() {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  var lastAnimKey = '';
  function attachTransitionObserver(slot) {
    if (!slot) return;
    var obs = new MutationObserver(function() {
      var st = window.ONSStore && window.ONSStore.AppState;
      var curKey = st ? ((st.activeView || '') + ':' + ((st.subTabs && st.subTabs[st.activeView]) || '')) : '';
      if (!curKey || curKey === lastAnimKey) return;
      lastAnimKey = curKey;
      slot.classList.remove('ons-view-enter');
      void slot.offsetWidth;
      slot.classList.add('ons-view-enter');
    });
    obs.observe(slot, { childList: true });
  }
  var mainSlot = document.getElementById('mainViewSlot') || document.getElementById('ons-main-content');
  if (!mainSlot) {
    if (document.addEventListener) {
      document.addEventListener('DOMContentLoaded', function() {
        attachTransitionObserver(document.getElementById('mainViewSlot') || document.getElementById('ons-main-content'));
      });
    }
    return;
  }
  attachTransitionObserver(mainSlot);
})();

// ===== ITEM #8: KEYBOARD SHORTCUTS =====
(function initOnsKeyboardShortcuts() {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.addEventListener) return;
  document.addEventListener('keydown', function(e) {
    if (window._isScreenLocked || document.getElementById('onsPinLockOverlay')) return;
    var key = e.key;
    var consumeEvt = function () {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    };
    // Escape tetap diizinkan menutup dialog/modal teratas walau fokus di dalam input (mis. halaman login/portal)
    if (key === 'Escape') {
      if (typeof _closeInfoTipPortal === 'function') _closeInfoTipPortal();
      var modal = document.querySelector('.ons-confirm-overlay:not([data-closing="1"])');
      if (modal) {
        consumeEvt();
        var cBtn = modal.querySelector('#ons-prompt-cancel, #ons-confirm-cancel');
        if (cBtn) cBtn.click();
        else {
          try { if (typeof modal._onsForceCancel === 'function') modal._onsForceCancel(); } catch (_) {}
          modal.remove();
        }
        return;
      }
      if (document.getElementById('headerAlertPopover') && typeof window.closeHeaderAlerts === 'function') {
        consumeEvt();
        window.closeHeaderAlerts();
        return;
      }
      var openModal = document.querySelector('#onsModalRoot, .ons-modal-backdrop, .ons-modal[style*="flex"]');
      if (openModal) {
        consumeEvt();
        if (window.ONSStore && typeof window.ONSStore.isModalLocked === 'function' && window.ONSStore.isModalLocked()) return;
        var closeBtn = openModal.querySelector('.ons-ws-close-btn, .ons-modal-close, [data-dismiss="modal"], [data-dismiss]')
                    || openModal.querySelector('[onclick="window.ONSStore.closeModal()"], [onclick="ONSStore.closeModal()"], [onclick="window.ONSStore.closeModal(true)"], [onclick="ONSStore.closeModal(true)"]');
        if (closeBtn) closeBtn.click();
        else if (window.ONSStore && typeof window.ONSStore.closeModal === 'function') window.ONSStore.closeModal();
        return;
      }
      if (document.getElementById('mobileNavDrawer') && typeof window.closeMobileDrawer === 'function') {
        consumeEvt();
        window.closeMobileDrawer();
        return;
      }
      var openDrawer = document.getElementById('onsDrawerRoot');
      if (openDrawer) {
        consumeEvt();
        if (window.ONSStore && typeof window.ONSStore.closeDrawer === 'function') window.ONSStore.closeDrawer();
        else openDrawer.remove();
        return;
      }
      return;
    }

    // Jangan aktif saat mengetik di form untuk shortcut lain (F1)
    var tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.target && e.target.isContentEditable) return;

    // F1 (di luar Kasir POS) — Fokus ke kotak pencarian halaman aktif; F2 di-handle terpusat oleh Kasir/Navigasi
    if (key === 'F1' && (!window.ONSStore || !window.ONSStore.AppState || window.ONSStore.AppState.activeView !== 'pos')) {
      var el = document.getElementById('ons-global-search')
            || document.querySelector('.ons-search-input')
            || document.querySelector('[placeholder*="Cari"]')
            || document.querySelector('[placeholder*="cari"]')
            || document.querySelector('[placeholder*="Search"]');
      if (el) { consumeEvt(); el.focus(); el.select && el.select(); }
    }
  });

  // Tampilkan hint shortcut hanya ketika sesi staf sudah aktif (tidak mengganggu halaman Login)
  document.addEventListener('DOMContentLoaded', function() {
    var shown = sessionStorage.getItem('ons-shortcut-hint');
    if (!shown) {
      setTimeout(function() {
        var stHint = window.ONSStore && window.ONSStore.AppState;
        if (!stHint || !stHint.user) return;
        window.onsShowInfo && window.onsShowInfo('Tips: Tekan F1 untuk mencari obat di Kasir, F2 untuk membayar, atau ? untuk daftar shortcut.', 4500);
        sessionStorage.setItem('ons-shortcut-hint', '1');
      }, 2500);
    }
  });
})();

// Ekspor shortcuts list (untuk referensi)
window.onsShortcuts = {
  'F1':  'Cari obat (di Kasir) / fokus pencarian halaman',
  'F2':  'Bayar transaksi (di Kasir)',
  'F4':  'Tunda / hold antrean (di Kasir)',
  'Esc': 'Tutup dialog / modal',
  '?':   'Tampilkan daftar shortcut'
};
