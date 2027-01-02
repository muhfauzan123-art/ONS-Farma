/**
 * ONS FARMA DIGITAL ENTERPRISE v10.0 - Local Stateful Sandbox / Demo Engine
 * Memungkinkan seluruh fitur PRD, POS FEFO, Recall, Klinis, Tagihan & Doc Engine
 * berjalan 100% interaktif di browser secara instan (<10ms) sebelum/saat GAS_URL dihubungkan,
 * sekaligus tetap menegakkan aturan RBAC & masking HPP identik dengan backend GAS.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'ons_farma_v10_demo_db';
  let _demoJrnSeq = 0;
  function _nextDemoJrnId(sfx) {
    return 'JRN-' + Date.now() + '-' + (++_demoJrnSeq).toString(36) + (sfx ? '-' + sfx : '');
  }
  const WITA_OFFSET_MS = 8 * 3600000;
  function _witaYmdDemo(dtInput) {
    const dt = dtInput instanceof Date ? dtInput : new Date(dtInput);
    if (isNaN(dt.getTime())) return '';
    const wita = new Date(dt.getTime() + WITA_OFFSET_MS);
    return `${wita.getUTCFullYear()}-${String(wita.getUTCMonth() + 1).padStart(2, '0')}-${String(wita.getUTCDate()).padStart(2, '0')}`;
  }
  function _witaMonthDemo(dtInput) {
    const ymd = _witaYmdDemo(dtInput);
    return ymd ? ymd.slice(0, 7) : '';
  }
  function _witaHourDemo(dtInput) {
    const dt = dtInput instanceof Date ? dtInput : new Date(dtInput);
    const wita = new Date((isNaN(dt.getTime()) ? Date.now() : dt.getTime()) + WITA_OFFSET_MS);
    return wita.getUTCHours();
  }
  function _witaStampDemo(dtInput) {
    const dt = dtInput instanceof Date ? dtInput : new Date(dtInput);
    const wita = new Date((isNaN(dt.getTime()) ? Date.now() : dt.getTime()) + WITA_OFFSET_MS);
    return `${wita.getUTCFullYear()}-${String(wita.getUTCMonth() + 1).padStart(2, '0')}-${String(wita.getUTCDate()).padStart(2, '0')} ${String(wita.getUTCHours()).padStart(2, '0')}:${String(wita.getUTCMinutes()).padStart(2, '0')}`;
  }
  const _witaYmdFromValDemo = (val) => {
    if (!val) return '';
    if (val instanceof Date) return _witaYmdDemo(val);
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (/^\d{4}-\d{2}-\d{2}[T\s].*(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
      const y = _witaYmdDemo(s);
      if (y) return y;
    }
    const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
    const d = new Date(val);
    return !isNaN(d.getTime()) ? _witaYmdDemo(d) : s.slice(0, 10);
  };
  const _todayWitaDemo = () => _witaYmdDemo(new Date());
  const _addDaysWitaDemo = (n, baseMs) => _witaYmdDemo(new Date((Number.isFinite(baseMs) ? baseMs : Date.now()) + Number(n || 0) * 86400000));
  function _toWitaIsoWithCurrentTimeDemo(ymdOrTs, nowDt) {
    const refDt = (nowDt instanceof Date && !isNaN(nowDt.getTime())) ? nowDt : new Date();
    const witaRef = new Date(refDt.getTime() + WITA_OFFSET_MS);
    const curWitaTime = `${String(witaRef.getUTCHours()).padStart(2, '0')}:${String(witaRef.getUTCMinutes()).padStart(2, '0')}:${String(witaRef.getUTCSeconds()).padStart(2, '0')}`;
    const fmtWitaIsoFromMs = (ms) => {
      const w = new Date(ms + WITA_OFFSET_MS);
      return `${w.getUTCFullYear()}-${String(w.getUTCMonth() + 1).padStart(2, '0')}-${String(w.getUTCDate()).padStart(2, '0')}T${String(w.getUTCHours()).padStart(2, '0')}:${String(w.getUTCMinutes()).padStart(2, '0')}:${String(w.getUTCSeconds()).padStart(2, '0')}+08:00`;
    };
    if (ymdOrTs instanceof Date && !isNaN(ymdOrTs.getTime())) {
      return fmtWitaIsoFromMs(ymdOrTs.getTime());
    }
    const raw = String(ymdOrTs == null ? '' : ymdOrTs).trim();
    if (!raw) return fmtWitaIsoFromMs(refDt.getTime());
    const mTzIso = raw.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})$/i);
    if (mTzIso) {
      const offNorm = mTzIso[7].toUpperCase() === 'Z'
        ? 'Z'
        : (mTzIso[7].includes(':') ? mTzIso[7] : (mTzIso[7].slice(0, 3) + ':' + mTzIso[7].slice(3)));
      const canon = `${mTzIso[1]}-${mTzIso[2]}-${mTzIso[3]}T${mTzIso[4]}:${mTzIso[5]}:${mTzIso[6] || '00'}${offNorm}`;
      const ms = Date.parse(canon);
      if (Number.isFinite(ms)) return fmtWitaIsoFromMs(ms);
    }
    const mNaiveIso = raw.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/);
    if (mNaiveIso) {
      return `${mNaiveIso[1]}-${mNaiveIso[2]}-${mNaiveIso[3]}T${mNaiveIso[4]}:${mNaiveIso[5]}:${mNaiveIso[6] || '00'}+08:00`;
    }
    const normYmd = _normalizeDateIsoDemo(raw);
    if (/^\d{4}-\d{2}-\d{2}$/.test(normYmd)) {
      return `${normYmd}T${curWitaTime}+08:00`;
    }
    return fmtWitaIsoFromMs(refDt.getTime());
  }
  function _isValidDemoUtcCalYmd(yr, mo, dy) {
    if (!Number.isFinite(yr) || !Number.isFinite(mo) || !Number.isFinite(dy)) return false;
    if (yr < 1900 || yr > 9999 || mo < 1 || mo > 12 || dy < 1 || dy > 31) return false;
    const chk = new Date(Date.UTC(yr, mo - 1, dy));
    return chk.getUTCFullYear() === yr && chk.getUTCMonth() === mo - 1 && chk.getUTCDate() === dy;
  }
  function _parseStrictDemoCalendarYmd(val, fieldLabel) {
    const lbl = fieldLabel || 'tanggal';
    const throwBad = (msg) => {
      const err = new Error(msg);
      err.statusCode = 400;
      throw err;
    };
    if (val instanceof Date) {
      if (isNaN(val.getTime())) throwBad('Format ' + lbl + ' tidak valid (gunakan YYYY-MM-DD).');
      return _witaYmdDemo(val);
    }
    const s = String(val === undefined || val === null ? '' : val).trim();
    if (!s) throwBad('Format ' + lbl + ' tidak valid (gunakan YYYY-MM-DD).');
    const mPlain = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (mPlain) {
      const yr = Number(mPlain[1]), mo = Number(mPlain[2]), dy = Number(mPlain[3]);
      if (!_isValidDemoUtcCalYmd(yr, mo, dy)) {
        throwBad('Tanggal ' + lbl + ' tidak valid: ' + s);
      }
      return s;
    }
    const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})T.*(?:Z|[+-]\d{2}:?\d{2})$/i);
    if (mIso) {
      const yr = Number(mIso[1]), mo = Number(mIso[2]), dy = Number(mIso[3]);
      const parsedMs = Date.parse(s);
      if (!_isValidDemoUtcCalYmd(yr, mo, dy) || !Number.isFinite(parsedMs)) {
        throwBad('Tanggal ' + lbl + ' tidak valid: ' + s);
      }
      return _witaYmdDemo(new Date(parsedMs));
    }
    throwBad('Format ' + lbl + ' tidak valid (gunakan YYYY-MM-DD): ' + s);
  }

  function defaultProfilUsaha() {
    const seedWitaToday = _todayWitaDemo();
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
      logo_usaha_url: './icons/ons-farma-app-icon.png',
      qris_nmid: '',
      qris_acquirer: '',
      qris_static_payload: '',
      terkonfirmasi: 'YA',
      dikonfirmasi_oleh: 'Apoteker Penanggung Jawab',
      dikonfirmasi_pada: seedWitaToday,
      updated_at: seedWitaToday + 'T08:00:00Z'
    };
  }

  function buildSeedDb() {
    const seedWitaToday = _todayWitaDemo();
    return {
      epoch: 2,
      _sanitized_clean_slate_v2: true,
      _factory_reset_clean: true,
      profil_usaha: defaultProfilUsaha(),
      secrets: {
        FONNTE_TOKEN: '',
        SATUSEHAT_CLIENT_ID: '',
        SATUSEHAT_CLIENT_SECRET: '',
        SATUSEHAT_ORG_ID: '',
        WA_OWNER_TARGET: '',
        ADMIN_EMAIL: 'admin@onsfarma.id',
        QRIS_MERCHANT_NMID: '',
        DE_VERIFY_URL_BASE: './index.html'
      },
      users: [
        { id_user: 'USR-001', username: 'pemilik', nama_lengkap: 'Pemilik Sarana Apotek', role: 'Pemilik', cabang_id: 'ONS-01', no_sipa: '-', masa_berlaku_sipa: '-', status_aktif: 'AKTIF' },
        { id_user: 'USR-002', username: 'apj', nama_lengkap: 'Apoteker Penanggung Jawab', role: 'APJ', cabang_id: 'ONS-01', no_sipa: '-', masa_berlaku_sipa: '-', status_aktif: 'AKTIF' },
        { id_user: 'USR-003', username: 'kasir', nama_lengkap: 'Kasir Operasional', role: 'Kasir', cabang_id: 'ONS-01', no_sipa: '-', masa_berlaku_sipa: '-', status_aktif: 'AKTIF' }
      ],
      master_obat: [],
      stok_batch: [],
      members: [],
      supplier_pbf: [],
      master_dokter: [],
      faktur_pbf: [],
      cold_chain: [],
      rekam_klinis: [],
      penjualan: [],
      detail_penjualan: [],
      surat_pesanan: [],
      mutasi_stok: [],
      omnichannel_orders: [],
      crm_kontak: [],
      antrian_notif: [],
      st_template: [
        { id_tpl: 'TPL-58', kode: 'STRUK_POS_58MM', nama: 'Struk Kasir Standar 58mm (Apotek ONS Farma)', lebar_mm: 58, template_teks: (global.StrukEngine && global.StrukEngine.DEFAULT_STRUK_TEMPLATE) || '[C][B]{{NAMA_TOKO}}[/B]\n[LR]No||{{NOTA}}\n[LR]Total||{{TOTAL|rp}}', aktif: 'YA', updated_at: seedWitaToday },
        { id_tpl: 'TPL-80', kode: 'STRUK_80_RESEP', nama: 'Struk Apotek Thermal 80mm (Detail Klinik & Barcode)', lebar_mm: 80, template_teks: (global.StrukEngine && (global.StrukEngine.PRESET_TEMPLATE_80MM || global.StrukEngine.DEFAULT_STRUK_TEMPLATE)) || '[C][B]{{NAMA_TOKO}}[/B]\n[LR]No||{{NOTA}}\n[LR]Total||{{TOTAL|rp}}', aktif: 'YA', updated_at: seedWitaToday }
      ],
      jurnal_keuangan: [],
      tagihan: [],
      pembayaran: [],
      potongan: [],
      reminder_log: [],
      mutasi_cabang: [],
      de_templat: [
        { ID: 'TPL-SP', Kode: 'SP_BPOM_5_GOL', Nama: 'Surat Pesanan Obat 5 Golongan (BPOM)', Kategori: 'PENGADAAN', JenisFile: 'DOCS', PlaceholderJson: JSON.stringify(['NOMOR_SURAT', 'TANGGAL|tanggal', 'GOLONGAN_SP|kapital', 'NAMA_PBF', 'ALAMAT_PBF', 'NAMA_APJ', 'NO_SIPA', 'NAMA_APOTEK']), ButuhTtdPejabat: 'YA', Aktif: 'YA' },
        { ID: 'TPL-BAR', Kode: 'BAR_PBF_RETUR', Nama: 'Berita Acara Retur Barang Ke PBF (BAR-PBF)', Kategori: 'GUDANG', JenisFile: 'DOCS', PlaceholderJson: JSON.stringify(['NOMOR_SURAT', 'TANGGAL|tanggal', 'NAMA_PBF', 'NO_FAKTUR', 'TOTAL_NILAI|rupiah', 'ALASAN_RETUR', 'NAMA_APJ']), ButuhTtdPejabat: 'YA', Aktif: 'YA' },
        { ID: 'TPL-CR', Kode: 'COPY_RESEP', Nama: 'Salinan Resep (Apograph) Resmi', Kategori: 'KLINIS', JenisFile: 'DOCS', PlaceholderJson: JSON.stringify(['NOMOR_SURAT', 'TANGGAL|tanggal', 'NAMA_PASIEN', 'UMUR', 'DOKTER_PENULIS', 'TGL_RESEP', 'ISI_RESEP', 'NAMA_APJ', 'NO_SIPA']), ButuhTtdPejabat: 'YA', Aktif: 'YA' },
        { ID: 'TPL-RECALL', Kode: 'BA_RECALL_BPOM', Nama: 'Berita Acara Penarikan & Karantina Obat (Recall)', Kategori: 'REGULASI', JenisFile: 'DOCS', PlaceholderJson: JSON.stringify(['NOMOR_SURAT', 'TANGGAL|tanggal', 'NAMA_OBAT', 'NO_BATCH', 'QTY_KARANTINA', 'SUMBER_INSTRUKSI', 'NAMA_APJ', 'NO_SIPA']), ButuhTtdPejabat: 'YA', Aktif: 'YA' }
      ],
      de_dokumen: [],
      de_pejabat: [
        { ID: 'PEJ-01', UserId: 'USR-002', Nama: 'Apoteker Penanggung Jawab (APJ)', Jabatan: 'Apoteker Penanggung Jawab', NoSIPA: '-', Email: 'apj@onsfarma.id', Aktif: 'YA' },
        { ID: 'PEJ-02', UserId: 'USR-001', Nama: 'Pemilik Sarana Apotek', Jabatan: 'Pemilik Sarana Apotek', NoSIPA: '-', Email: 'admin@onsfarma.id', Aktif: 'YA' }
      ],
      audit_log: [
        { id_audit: 'AUD-INIT-001', timestamp: seedWitaToday + 'T08:00:00Z', user_id: 'USR-001', role: 'Pemilik', cabang_id: 'ONS-01', aksi: 'SYSTEM_INIT', entitas: 'SYSTEM', entitas_id: 'v18.0', diff_sebelum_json: '{}', diff_sesudah_json: JSON.stringify({ status: 'Apotek ONS Farma siap operasional bersih' }) }
      ],
      piutang_pelanggan: [],
      copy_resep: [],
      pemeriksaan_pasien: [],
      konsinyasi_settlement: [],
      konsinyasi_retur: [],
      retur_penjualan: [],
      retur_pbf: [],
      lost_sales: [],
      kw_counter: 1,
      doc_counter: 1,
      doc_counters_by_key: {}
    };
  }

  function _getStarterCatalogPayload(nowIsoStr) {
    const now = nowIsoStr || new Date().toISOString();
    const baseMs = nowIsoStr ? Date.parse(nowIsoStr) : Date.now();
    const addDays = (d) => _addDaysWitaDemo(d, Number.isFinite(baseMs) ? baseMs : Date.now());
    return {
      master_obat: [
        { id_obat: 'OBT-001', kode_kfa: '93001024', nama_dagang: 'Amoxicillin Trihydrate 500mg', zat_aktif: 'Amoxicillin', kekuatan: '500 mg', golongan_bpom: 'KERAS', bentuk_sediaan: 'Kaplet', nie_bpom: 'GKL9805024104A1', suhu_simpan: 'Suhu Ruang (15-25°C)', rak_lokasi: 'RAK-K1', satuan_1: 'Kaplet', satuan_dasar: 'Kaplet', satuan_2: 'Strip', satuan_sedang: 'Strip', rasio_2: 10, rasio_sedang: 10, satuan_3: 'Box', satuan_besar: 'Box', rasio_3: 100, rasio_besar: 100, stok_min: 50, stok_max: 500, hpp_avg: 480, hpp_terakhir: 500, harga_jual_1: 900, harga_umum: 900, harga_jual_2: 9000, harga_jual_3: 85000, harga_member: 800, harga_grosir: 700, min_qty_grosir: 20, harga_faskes: 650, pbf_utama: 'PT Bina San Prima', status_aktif: 'AKTIF', substitusi_ids: 'OBT-005', updated_at: now },
        { id_obat: 'OBT-002', kode_kfa: '93002110', nama_dagang: 'Paracetamol Sanmol 500mg', zat_aktif: 'Paracetamol', kekuatan: '500 mg', golongan_bpom: 'BEBAS', bentuk_sediaan: 'Tablet', nie_bpom: 'DBL7622235610A1', suhu_simpan: 'Suhu Ruang (15-25°C)', rak_lokasi: 'RAK-B1', satuan_1: 'Tablet', satuan_dasar: 'Tablet', satuan_2: 'Strip', satuan_sedang: 'Strip', rasio_2: 4, rasio_sedang: 4, satuan_3: 'Box', satuan_besar: 'Box', rasio_3: 100, rasio_besar: 100, stok_min: 80, stok_max: 600, hpp_avg: 320, hpp_terakhir: 340, harga_jual_1: 650, harga_umum: 650, harga_jual_2: 2600, harga_jual_3: 60000, harga_member: 600, harga_grosir: 520, min_qty_grosir: 20, harga_faskes: 480, pbf_utama: 'PT Enseval Putera Megatrading', status_aktif: 'AKTIF', substitusi_ids: 'OBT-006', updated_at: now },
        { id_obat: 'OBT-003', kode_kfa: '93004409', nama_dagang: 'Lantus SoloStar Insulin Pen', zat_aktif: 'Insulin Glargine', kekuatan: '100 IU/mL', golongan_bpom: 'KERAS', bentuk_sediaan: 'Injeksi Pen', nie_bpom: 'DKI0185200243A1', suhu_simpan: 'Cold Chain (2-8°C)', rak_lokasi: 'CHILLER-01', satuan_1: 'Pen', satuan_dasar: 'Pen', satuan_2: 'Box Isi 5', satuan_sedang: 'Box Isi 5', rasio_2: 5, rasio_sedang: 5, satuan_3: 'Karton', satuan_besar: 'Karton', rasio_3: 25, rasio_besar: 25, stok_min: 10, stok_max: 40, hpp_avg: 118000, hpp_terakhir: 120000, harga_jual_1: 148000, harga_umum: 148000, harga_jual_2: 730000, harga_jual_3: 3600000, harga_member: 142000, harga_grosir: 136000, min_qty_grosir: 5, harga_faskes: 132000, pbf_utama: 'PT Bina San Prima', status_aktif: 'AKTIF', substitusi_ids: '', updated_at: now },
        { id_obat: 'OBT-004', kode_kfa: '93007721', nama_dagang: 'Rhinos SR Kapsul Lepas Lambat', zat_aktif: 'Loratadine + Pseudoephedrine', kekuatan: '5mg/120mg', golongan_bpom: 'PREKURSOR', bentuk_sediaan: 'Kapsul SR', nie_bpom: 'DKL9905028403A1', suhu_simpan: 'Suhu Ruang (15-25°C)', rak_lokasi: 'LEMARI-PRE', satuan_1: 'Kapsul', satuan_dasar: 'Kapsul', satuan_2: 'Strip', satuan_sedang: 'Strip', rasio_2: 10, rasio_sedang: 10, satuan_3: 'Box', satuan_besar: 'Box', rasio_3: 50, rasio_besar: 50, stok_min: 20, stok_max: 150, hpp_avg: 7800, hpp_terakhir: 8000, harga_jual_1: 11500, harga_umum: 11500, harga_jual_2: 112000, harga_jual_3: 550000, harga_member: 10800, harga_grosir: 9800, min_qty_grosir: 10, harga_faskes: 9200, pbf_utama: 'PT Enseval Putera Megatrading', status_aktif: 'AKTIF', substitusi_ids: '', updated_at: now },
        { id_obat: 'OBT-005', kode_kfa: '93001089', nama_dagang: 'Cefadroxil Monohydrate 500mg', zat_aktif: 'Cefadroxil', kekuatan: '500 mg', golongan_bpom: 'KERAS', bentuk_sediaan: 'Kapsul', nie_bpom: 'GKL0105031101A1', suhu_simpan: 'Suhu Ruang (15-25°C)', rak_lokasi: 'RAK-K2', satuan_1: 'Kapsul', satuan_dasar: 'Kapsul', satuan_2: 'Strip', satuan_sedang: 'Strip', rasio_2: 10, rasio_sedang: 10, satuan_3: 'Box', satuan_besar: 'Box', rasio_3: 100, rasio_besar: 100, stok_min: 40, stok_max: 300, hpp_avg: 1150, hpp_terakhir: 1200, harga_jual_1: 1950, harga_umum: 1950, harga_jual_2: 19000, harga_jual_3: 185000, harga_member: 1800, harga_grosir: 1650, min_qty_grosir: 20, harga_faskes: 1550, pbf_utama: 'PT Bina San Prima', status_aktif: 'AKTIF', substitusi_ids: 'OBT-001', updated_at: now },
        { id_obat: 'OBT-006', kode_kfa: '93009901', nama_dagang: 'Codeine Phosphate 10mg', zat_aktif: 'Codeine', kekuatan: '10 mg', golongan_bpom: 'NARKOTIKA', bentuk_sediaan: 'Tablet', nie_bpom: 'GNL7212401810A1', suhu_simpan: 'Suhu Ruang (15-25°C)', rak_lokasi: 'LEMARI-NARKO', satuan_1: 'Tablet', satuan_dasar: 'Tablet', satuan_2: 'Botol 100', satuan_sedang: 'Botol 100', rasio_2: 100, rasio_sedang: 100, satuan_3: 'Botol 100', satuan_besar: 'Botol 100', rasio_3: 100, rasio_besar: 100, stok_min: 15, stok_max: 100, hpp_avg: 2300, hpp_terakhir: 2350, harga_jual_1: 4200, harga_umum: 4200, harga_jual_2: 410000, harga_jual_3: 410000, harga_member: 4000, harga_grosir: 3800, min_qty_grosir: 20, harga_faskes: 3500, pbf_utama: 'PT Kimia Farma Trading & Dist', status_aktif: 'AKTIF', substitusi_ids: '', updated_at: now }
      ],
      stok_batch: [
        { id_batch: 'BTH-101', cabang_id: 'ONS-01', id_obat: 'OBT-001', no_batch: 'AMX-2601A', tgl_kadaluarsa: addDays(55), qty_sisa: 140, qty_karantina: 0, hpp_beli: 480, no_faktur_pbf: 'FK-BSP-8821', status_batch: 'AKTIF' },
        { id_batch: 'BTH-102', cabang_id: 'ONS-01', id_obat: 'OBT-002', no_batch: 'PCM-2605X', tgl_kadaluarsa: addDays(365), qty_sisa: 300, qty_karantina: 0, hpp_beli: 320, no_faktur_pbf: 'FK-ENS-5501', status_batch: 'AKTIF' },
        { id_batch: 'BTH-103', cabang_id: 'ONS-01', id_obat: 'OBT-003', no_batch: 'INS-2604C', tgl_kadaluarsa: addDays(160), qty_sisa: 18, qty_karantina: 0, hpp_beli: 118000, no_faktur_pbf: 'FK-AAM-7710', status_batch: 'AKTIF' },
        { id_batch: 'BTH-104', cabang_id: 'ONS-01', id_obat: 'OBT-004', no_batch: 'RHN-2602P', tgl_kadaluarsa: addDays(190), qty_sisa: 14, qty_karantina: 0, hpp_beli: 7800, no_faktur_pbf: 'FK-DXA-3302', status_batch: 'AKTIF' },
        { id_batch: 'BTH-105', cabang_id: 'ONS-01', id_obat: 'OBT-005', no_batch: 'CFD-2611Z', tgl_kadaluarsa: addDays(340), qty_sisa: 150, qty_karantina: 0, hpp_beli: 1150, no_faktur_pbf: 'FK-BSP-9104', status_batch: 'AKTIF' },
        { id_batch: 'BTH-106', cabang_id: 'ONS-01', id_obat: 'OBT-006', no_batch: 'COD-2608K', tgl_kadaluarsa: addDays(290), qty_sisa: 40, qty_karantina: 0, hpp_beli: 2300, no_faktur_pbf: 'FK-KFT-1904', status_batch: 'AKTIF' }
      ],
      supplier_pbf: [
        { id_pbf: 'PBF-01', nama_pbf: 'PT Bina San Prima', kode_cdob: 'CDOB-3578-011', npwp_pbf: '01.302.441.2-091.000', kontak_wa: '628113400111', email_pbf: 'order@bsp.co.id', alamat_pbf: 'Jl. Rungkut Industri III No. 45, Surabaya', lead_time_hari: 1, termin_hari: 30, skor_sla: 96, status_pbf: 'AKTIF' },
        { id_pbf: 'PBF-02', nama_pbf: 'PT Enseval Putera Megatrading', kode_cdob: 'CDOB-3578-002', npwp_pbf: '01.300.119.8-054.000', kontak_wa: '628113400222', email_pbf: 'cs@enseval.com', alamat_pbf: 'Jl. Pulo Lentut No. 10, Kawasan Industri Pulogadung, Jakarta', lead_time_hari: 2, termin_hari: 45, skor_sla: 94, status_pbf: 'AKTIF' },
        { id_pbf: 'PBF-03', nama_pbf: 'PT Kimia Farma Trading & Dist', kode_cdob: 'CDOB-0001-KFTD', npwp_pbf: '01.001.662.1-093.000', kontak_wa: '628113400333', email_pbf: 'order@kftd.co.id', alamat_pbf: 'Jl. Budi Utomo No. 1, Jakarta Pusat', lead_time_hari: 2, termin_hari: 30, skor_sla: 98, status_pbf: 'AKTIF' }
      ],
      members: [
        { id_member: 'MBR-001', nama_pasien: 'Tn. Bambang Suryono', no_hp: '6281234567801', tgl_lahir: '1965-04-19', alergi_list: 'Penisilin', penyakit_kronis: 'Hipertensi + Jantung', program_prb: 'MEMBER_RUTIN', obat_rutin_ids: 'OBT-005', tgl_habis_obat: addDays(3), tgl_reminder_berikut: addDays(0), poin_loyalitas: 245, riwayat_skrining_json: '[]' },
        { id_member: 'MBR-002', nama_pasien: 'Ny. Hj. Aminah Kusuma', no_hp: '6281234567802', tgl_lahir: '1969-11-02', alergi_list: 'Sulfa', penyakit_kronis: 'Diabetes Melitus Tipe 2', program_prb: 'MEMBER_RUTIN', obat_rutin_ids: 'OBT-003', tgl_habis_obat: addDays(5), tgl_reminder_berikut: addDays(2), poin_loyalitas: 410, riwayat_skrining_json: '[]' }
      ],
      master_dokter: [
        { id_dokter: 'DOK-001', nama_dokter: 'dr. Andi Pratama, Sp.PD', spesialisasi: 'Penyakit Dalam', no_sip: '446/109/SIP-DOK/2024', no_str: '3111100220145120', faskes_klinik: 'Klinik Pratama Sehat Sentosa', no_wa: '628119900101', email: 'andi.pratama@kliniksehat.id', alamat: 'Jl. Diponegoro No. 45', catatan: 'Dokter mitra utama pasien hipertensi & dislipidemia', status_dokter: 'AKTIF', updated_at: now },
        { id_dokter: 'DOK-002', nama_dokter: 'dr. Rina Wijaya, Sp.PD-KEMD', spesialisasi: 'Endokrin & Diabetes', no_sip: '446/218/SIP-DOK/2025', no_str: '3121100320168891', faskes_klinik: 'RSU Harapan Medika', no_wa: '628119900102', email: 'rina.wijaya@harapanmedika.id', alamat: 'Jl. Ahmad Yani No. 88', catatan: 'Peresep utama insulin cold-chain & DM Tipe 2', status_dokter: 'AKTIF', updated_at: now },
        { id_dokter: 'DOK-003', nama_dokter: 'dr. Hendri Saputra', spesialisasi: 'Dokter Umum', no_sip: '446/312/SIP-DOK/2025', no_str: '3111100119077312', faskes_klinik: 'Praktek Mandiri dr. Hendri', no_wa: '628119900103', email: 'hendri.saputra@dokter.id', alamat: 'Jl. Sudirman No. 12', catatan: 'Layanan resep umum & anak', status_dokter: 'AKTIF', updated_at: now }
      ],
      cold_chain: [
        { id_log_suhu: 'CC-INIT', timestamp: now, cabang_id: 'ONS-01', id_kulkas: 'CHILLER-VAKSIN-01', suhu_celcius: 4.5, kelembapan: 54, status_alarm: 'NORMAL', petugas_id: 'Apoteker Penanggung Jawab', tindakan_korektif: 'Baseline awal CDOB' }
      ]
    };
  }

  function buildDemoSampleData() {
    const db = buildSeedDb();
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const todayStr = _witaYmdDemo(new Date(nowMs));
    const yesterdayStr = _addDaysWitaDemo(-1, nowMs);
    const dueStr = _addDaysWitaDemo(25, nowMs);
    const starter = _getStarterCatalogPayload(now);
    db._sanitized_clean_slate_v2 = true;
    db._factory_reset_clean = false;
    db.master_obat = starter.master_obat;
    db.stok_batch = starter.stok_batch;
    db.supplier_pbf = starter.supplier_pbf;
    db.members = starter.members;
    db.master_dokter = starter.master_dokter;
    db.cold_chain = starter.cold_chain;
    db.faktur_pbf = [
      { id_beli: 'BLI-DEMO-01', no_sp: 'SP/ONS-01/REG/001', jenis_sp: 'REGULER', no_faktur_pbf: 'FK-BSP-9104', tgl_faktur: yesterdayStr, tgl_jatuh_tempo: dueStr, id_pbf: 'PBF-01', cabang_id: 'ONS-01', total_bruto: 220500, diskon_pbf: 0, ppn_masukan: 24255, netto_hutang: 244755, sisa_hutang: 0, status_bayar: 'LUNAS', status_bar: 'TIDAK', catatan: 'Penerimaan faktur lengkap', jenis_penerimaan: 'REGULER' },
      { id_beli: 'BLI-DEMO-02', no_sp: 'SP/ONS-01/REG/002', jenis_sp: 'REGULER', no_faktur_pbf: 'FK-ENS-5501', tgl_faktur: todayStr, tgl_jatuh_tempo: dueStr, id_pbf: 'PBF-02', cabang_id: 'ONS-01', total_bruto: 96000, diskon_pbf: 0, ppn_masukan: 10560, netto_hutang: 106560, sisa_hutang: 106560, status_bayar: 'BELUM_LUNAS', status_bar: 'TIDAK', catatan: 'Kredit 30 hari PBF Enseval', jenis_penerimaan: 'REGULER' }
    ];
    db.surat_pesanan = [
      { id_sp: 'SP-DEMO-01', no_sp: 'SP/ONS-01/REG/001', tanggal: yesterdayStr, cabang_id: 'ONS-01', id_pbf: 'PBF-01', nama_pbf: 'PT Bina San Prima', golongan_sp: 'REGULER', metode_pembayaran: 'TRANSFER', tgl_jatuh_tempo: dueStr, items_json: JSON.stringify([{ id_obat: 'OBT-001', nama_dagang: 'Amoxicillin Trihydrate 500mg', qty: 1, satuan: 'Box', hpp_terakhir: 48000, hpp_unit: 48000 }]), estimasi_total: 244755, status_sp: 'SELESAI_DITERIMA', no_faktur_pbf: 'FK-BSP-9104', tgl_diterima: yesterdayStr, dibuat_oleh: 'Apoteker Penanggung Jawab', catatan: 'Pengadaan rutin antibiotik', updated_at: now },
      { id_sp: 'SP-DEMO-02', no_sp: 'SP/ONS-01/NAR/001', tanggal: todayStr, cabang_id: 'ONS-01', id_pbf: 'PBF-03', nama_pbf: 'PT Kimia Farma Trading & Dist', golongan_sp: 'NARKOTIKA', metode_pembayaran: 'TEMPO', tgl_jatuh_tempo: dueStr, items_json: JSON.stringify([{ id_obat: 'OBT-006', nama_dagang: 'Codeine Phosphate 10mg', qty: 40, satuan: 'Tablet', hpp_terakhir: 2300, hpp_unit: 2300 }]), estimasi_total: 92000, status_sp: 'TERBIT', dibuat_oleh: 'Apoteker Penanggung Jawab', catatan: 'Khusus sediaan narkotika CDOB', updated_at: now }
    ];
    db.penjualan = [
      { id_transaksi: 'TRX-DEMO-01', no_invoice: 'INV-DEMO-001', tanggal: yesterdayStr + 'T10:15:00Z', cabang_id: 'ONS-01', shift_id: 'SHF-DEMO-01', kasir_id: 'USR-003', channel: 'KASIR_OFFLINE', id_member: 'MBR-001', pelanggan_nama: 'Tn. Bambang Suryono', metode_bayar: 'TUNAI', subtotal: 26700, diskon_total: 0, pajak_ppn: 0, grand_total: 26700, tunai_diterima: 30000, kembalian: 3300, total_hpp: 15800, estimasi_margin: 10900, poin_didapat: 26, status_trx: 'LUNAS', catatan: 'Penjualan reguler resep' },
      { id_transaksi: 'TRX-DEMO-02', no_invoice: 'INV-DEMO-002', tanggal: todayStr + 'T09:05:00Z', cabang_id: 'ONS-01', shift_id: 'SHF-DEMO-02', kasir_id: 'USR-003', channel: 'KASIR_OFFLINE', id_member: 'UMUM', pelanggan_nama: 'Umum / Tunai', metode_bayar: 'QRIS', subtotal: 154000, diskon_total: 0, pajak_ppn: 0, grand_total: 154000, tunai_diterima: 0, kembalian: 0, total_hpp: 121200, estimasi_margin: 32800, poin_didapat: 0, status_trx: 'LUNAS', catatan: 'Penjualan QRIS non-tunai' }
    ];
    db.detail_penjualan = [
      { id_detail: 'DTL-DEMO-01', id_transaksi: 'TRX-DEMO-01', no_invoice: 'INV-DEMO-001', id_obat: 'OBT-005', id_batch: 'BTH-105', no_batch: 'CFD-2611Z', qty: 10, satuan: 'Strip', harga_jual: 1800, hpp_unit: 1150, diskon_item: 0, subtotal_item: 18000, qty_retur: 0 },
      { id_detail: 'DTL-DEMO-02', id_transaksi: 'TRX-DEMO-01', no_invoice: 'INV-DEMO-001', id_obat: 'OBT-001', id_batch: 'BTH-101', no_batch: 'AMX-2601A', qty: 10, satuan: 'Strip', harga_jual: 870, hpp_unit: 430, diskon_item: 0, subtotal_item: 8700, qty_retur: 0 },
      { id_detail: 'DTL-DEMO-03', id_transaksi: 'TRX-DEMO-02', no_invoice: 'INV-DEMO-002', id_obat: 'OBT-003', id_batch: 'BTH-103', no_batch: 'INS-2604C', qty: 1, satuan: 'Pen', harga_jual: 148000, hpp_unit: 118000, diskon_item: 0, subtotal_item: 148000, qty_retur: 0 },
      { id_detail: 'DTL-DEMO-04', id_transaksi: 'TRX-DEMO-02', no_invoice: 'INV-DEMO-002', id_obat: 'OBT-002', id_batch: 'BTH-102', no_batch: 'PCM-2605X', qty: 8, satuan: 'Strip', harga_jual: 750, hpp_unit: 400, diskon_item: 0, subtotal_item: 6000, qty_retur: 0 }
    ];
    db.jurnal_keuangan = [
      { id_jurnal: 'JRN-DEMO-01', tanggal: yesterdayStr + 'T10:15:00Z', cabang_id: 'ONS-01', jenis_trx: 'MASUK_PENJUALAN', kategori: 'KASIR_OFFLINE', nominal: 26700, metode: 'TUNAI', referensi_id: 'INV-DEMO-001 [AKUN:KAS-01]', periode_bulan: todayStr.slice(0, 7), status_lock: 'TERBUKA', user_id: 'USR-003' },
      { id_jurnal: 'JRN-DEMO-02', tanggal: yesterdayStr + 'T16:00:00Z', cabang_id: 'ONS-01', jenis_trx: 'BAYAR_HUTANG_PBF', kategori: 'Pembayaran Faktur PBF', nominal: 244755, metode: 'TRANSFER', referensi_id: 'FK-BSP-9104 [AKUN:BANK-01]', periode_bulan: todayStr.slice(0, 7), status_lock: 'TERBUKA', user_id: 'USR-001' },
      { id_jurnal: 'JRN-DEMO-03', tanggal: todayStr + 'T09:05:00Z', cabang_id: 'ONS-01', jenis_trx: 'MASUK_PENJUALAN', kategori: 'KASIR_OFFLINE', nominal: 154000, metode: 'QRIS', referensi_id: 'INV-DEMO-002 [AKUN:WALLET-01]', periode_bulan: todayStr.slice(0, 7), status_lock: 'TERBUKA', user_id: 'USR-003' }
    ];
    db.shift_history = [
      { id_shift: 'SHF-DEMO-02', cabang_id: 'ONS-01', tgl_buka: todayStr + 'T07:00:00Z', tgl_tutup: '', kasir_id: 'USR-003', supervisor_id: '-', modal_awal: 300000, sistem_tunai: 0, sistem_qris: 154000, sistem_transfer: 0, kas_masuk: 0, kas_keluar: 0, aktual_tunai: 0, selisih_kas: 0, catatan_handover: 'Shift Pagi Berjalan', status_shift: 'TERBUKA' },
      { id_shift: 'SHF-DEMO-01', cabang_id: 'ONS-01', tgl_buka: yesterdayStr + 'T07:00:00Z', tgl_tutup: yesterdayStr + 'T15:00:00Z', kasir_id: 'USR-003', supervisor_id: 'Apoteker Penanggung Jawab', modal_awal: 300000, sistem_tunai: 26700, sistem_qris: 0, sistem_transfer: 0, kas_masuk: 0, kas_keluar: 0, aktual_tunai: 326700, selisih_kas: 0, catatan_handover: 'Tutup shift seimbang', status_shift: 'DITUTUP' }
    ];
    db.mutasi_stok = [
      { id_mutasi: 'MTS-DEMO-01', timestamp: yesterdayStr + 'T08:30:00Z', cabang_id: 'ONS-01', id_obat: 'OBT-005', id_batch: 'BTH-105', jenis_mutasi: 'MASUK_PBF', qty_ubah: 150, stok_akhir: 150, referensi_id: 'FK-BSP-9104', user_id: 'USR-002', catatan: 'Penerimaan faktur PBF' },
      { id_mutasi: 'MTS-DEMO-02', timestamp: yesterdayStr + 'T10:15:00Z', cabang_id: 'ONS-01', id_obat: 'OBT-005', id_batch: 'BTH-105', jenis_mutasi: 'KELUAR_POS', qty_ubah: -10, stok_akhir: 140, referensi_id: 'INV-DEMO-001', user_id: 'USR-003', catatan: 'Penjualan POS' }
    ];
    db.pemeriksaan_pasien = [
      {
        id_periksa: 'POCT-DEMO-01',
        tanggal: todayStr + 'T08:40:00Z',
        cabang_id: 'ONS-01',
        id_member: 'MBR-001',
        nama_pasien: 'Tn. Bambang Suryono',
        tensi_sistol: 130,
        tensi_diastol: 80,
        nadi_bpm: 78,
        gula_jenis: 'GDS',
        gula_darah: 118,
        kolesterol_total: 192,
        asam_urat: 6.2,
        berat_badan: 68.5,
        status_tensi: 'HIPERTENSI_1',
        status_nadi: 'NORMAL',
        status_gula: 'NORMAL',
        status_kolesterol: 'NORMAL',
        status_asam_urat: 'NORMAL',
        tingkat_risiko: 'PANTAU',
        petugas: 'Apoteker Penanggung Jawab',
        saran_apoteker: 'Stabil, edukasi kepatuhan minum obat.',
        wa_terkirim: 'BELUM'
      }
    ];
    return db;
  }

  function buildCopyResepSeed(isoToday) {
    return [];
  }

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

  function ensureV11Seed(db) {
    let changed = false;
    const allTableKeys = [
      'penjualan', 'detail_penjualan', 'stok_batch', 'mutasi_stok', 'surat_pesanan',
      'faktur_pbf', 'rekam_klinis', 'pemeriksaan_pasien', 'jurnal_keuangan',
      'shift_history', 'cold_chain', 'tagihan', 'pembayaran', 'potongan', 'reminder_log',
      'de_dokumen', 'omnichannel_orders', 'crm_kontak', 'antrian_notif',
      'piutang_pelanggan', 'copy_resep', 'mutasi_cabang', 'konsinyasi_settlement',
      'konsinyasi_retur', 'retur_penjualan', 'retur_pbf', 'lost_sales',
      'master_obat', 'supplier_pbf', 'members', 'master_dokter'
    ];
    allTableKeys.forEach((k) => {
      if (!Array.isArray(db[k])) db[k] = [];
    });
    if (!db._sanitized_clean_slate_v2) {
      allTableKeys.forEach((k) => { db[k] = []; });
      db._sanitized_clean_slate_v2 = true;
      changed = true;
    }
    if (!Array.isArray(db.users) || !db.users.length) db.users = buildSeedDb().users;
    if (!Array.isArray(db.st_template) || !db.st_template.length) db.st_template = buildSeedDb().st_template;
    if (!Array.isArray(db.audit_log)) db.audit_log = [];
    if (!db.profil_usaha || typeof db.profil_usaha !== 'object') {
      db.profil_usaha = defaultProfilUsaha();
      changed = true;
    } else {
      if (_isLegacySensitive(db.profil_usaha.nama_pemilik)) { db.profil_usaha.nama_pemilik = 'Apoteker Penanggung Jawab'; changed = true; }
      if (_isLegacySensitive(db.profil_usaha.dikonfirmasi_oleh)) { db.profil_usaha.dikonfirmasi_oleh = db.profil_usaha.nama_pemilik; changed = true; }
    }
    if (Array.isArray(db.users)) {
      db.users.forEach((u) => {
        if (_isLegacySensitive(u.nama_lengkap)) {
          u.nama_lengkap = u.role === 'Pemilik' ? 'Pemilik Sarana Apotek' : (u.role === 'APJ' ? 'Apoteker Penanggung Jawab' : 'Kasir Operasional');
          u.no_sipa = '-';
          changed = true;
        }
        if (_isLegacySensitive(u.no_sipa)) {
          u.no_sipa = '-';
          changed = true;
        }
      });
    }
    if (Array.isArray(db.de_pejabat)) {
      db.de_pejabat.forEach((p) => {
        if (_isLegacySensitive(p.Nama)) {
          p.Nama = p.Jabatan && p.Jabatan.includes('Pemilik') ? 'Pemilik Sarana Apotek' : 'Apoteker Penanggung Jawab (APJ)';
          p.NoSIPA = '-';
          p.Email = 'admin@onsfarma.id';
          changed = true;
        }
        if (_isLegacySensitive(p.NoSIPA)) {
          p.NoSIPA = '-';
          changed = true;
        }
      });
    }
    if (!db.rbac_permissions || typeof db.rbac_permissions !== 'object') {
      db.rbac_permissions = {};
      changed = true;
    }
    if (!db.audit_system || typeof db.audit_system !== 'object' || !Array.isArray(db.audit_system.items)) {
      const uApj = (db.users || []).find((u) => u.role === 'APJ') || { id_user: 'USR-002', nama_lengkap: 'Apoteker Penanggung Jawab', no_sipa: '-' };
      const uKas = (db.users || []).find((u) => u.role === 'Kasir') || { id_user: 'USR-003', nama_lengkap: 'Kasir Operasional' };
      db.audit_system = {
        cabang_id: 'ONS-01',
        apj_user_id: uApj.id_user,
        apj_nama: uApj.nama_lengkap,
        apj_sipa: uApj.no_sipa || '-',
        kasir_user_id: uKas.id_user,
        kasir_nama: uKas.nama_lengkap,
        catatan_audit: 'Pemeriksaan rutin CDOB & kesiapan stok harian.',
        updated_at: _todayWitaDemo() + 'T07:55:00Z',
        updated_by: uApj.nama_lengkap,
        items: [
          { id: 'AUDC-1', label: 'Verifikasi Laci Narkotika', checked: true, pj_role: 'APJ', pj_nama: uApj.nama_lengkap, keterangan: 'Terkunci ganda & kartu stok sesuai' },
          { id: 'AUDC-2', label: 'Prioritas Jual Batch FEFO', checked: true, pj_role: 'Kasir', pj_nama: uKas.nama_lengkap, keterangan: 'Batch ED terdekat diprioritaskan di POS' },
          { id: 'AUDC-3', label: 'Order SP PBF Sebelum 14:00', checked: false, pj_role: 'APJ', pj_nama: uApj.nama_lengkap, keterangan: 'Menunggu approval SP harian' }
        ]
      };
      changed = true;
    } else if (db.audit_system) {
      if (_isLegacySensitive(db.audit_system.apj_nama)) { db.audit_system.apj_nama = 'Apoteker Penanggung Jawab'; changed = true; }
      if (_isLegacySensitive(db.audit_system.apj_sipa)) { db.audit_system.apj_sipa = '-'; changed = true; }
    }
    if (db.audit_system_branches && typeof db.audit_system_branches === 'object') {
      Object.keys(db.audit_system_branches).forEach((bKey) => {
        const bAud = db.audit_system_branches[bKey];
        if (!bAud || typeof bAud !== 'object') return;
        if (_isLegacySensitive(bAud.apj_nama)) { bAud.apj_nama = 'Apoteker Penanggung Jawab'; changed = true; }
        if (_isLegacySensitive(bAud.apj_sipa)) { bAud.apj_sipa = '-'; changed = true; }
      });
    }
    if (Array.isArray(db.master_obat)) {
      db.master_obat.forEach((o) => {
        const hu = Number(o.harga_jual_1 !== undefined && o.harga_jual_1 !== '' ? o.harga_jual_1 : (o.harga_umum || 0));
        const hpp = Number(o.hpp_avg || 0);
        if (hu > 0 && hu <= 10 && hpp > hu * 5) {
          o.harga_jual_1 = hu * 1000;
          o.harga_umum = o.harga_jual_1;
          changed = true;
        }
        if (o.satuan_1 === undefined) { o.satuan_1 = o.satuan_dasar !== undefined ? o.satuan_dasar : 'Tablet'; changed = true; }
        else if (!o.satuan_1 && o.satuan_dasar) { o.satuan_1 = o.satuan_dasar; changed = true; }
        if (o.satuan_2 === undefined) { o.satuan_2 = o.satuan_sedang || ''; changed = true; }
        if (o.satuan_3 === undefined) { o.satuan_3 = o.satuan_besar || ''; changed = true; }
        if (o.rasio_2 === undefined) { o.rasio_2 = o.rasio_sedang || 1; changed = true; }
        if (o.rasio_3 === undefined) { o.rasio_3 = o.rasio_besar || 1; changed = true; }
        if (o.harga_jual_1 === undefined) { o.harga_jual_1 = o.harga_umum || 0; changed = true; }
        if (o.harga_jual_2 === undefined) { o.harga_jual_2 = o.harga_sedang || o.harga_strip || 0; changed = true; }
        if (o.harga_jual_3 === undefined) { o.harga_jual_3 = o.harga_besar || o.harga_box || 0; changed = true; }
        if (o.harga_member === undefined) { o.harga_member = 0; changed = true; }
        if (o.harga_grosir === undefined) { o.harga_grosir = 0; changed = true; }
        if (o.min_qty_grosir === undefined) { o.min_qty_grosir = 10; changed = true; }
        if (o.harga_faskes === undefined) { o.harga_faskes = 0; changed = true; }
      });
    }
    if (!Array.isArray(db.master_dokter)) {
      db.master_dokter = [];
      changed = true;
    }
    // Auto-heal format tanggal kadaluarsa (DD-MM-YYYY / DD/MM/YYYY / MM/YYYY -> YYYY-MM-DD) agar FEFO akurat
    if (Array.isArray(db.stok_batch)) {
      db.stok_batch.forEach((b) => {
        if (b && b.tgl_kadaluarsa) {
          const norm = _normalizeDateIsoDemo(b.tgl_kadaluarsa);
          if (norm && norm !== b.tgl_kadaluarsa) {
            b.tgl_kadaluarsa = norm;
            changed = true;
          }
        }
      });
    }
    if (Array.isArray(db.master_obat)) {
      const doClearDefaultMinMax = !db._clearedDefaultMinMaxV1821;
      db.master_obat.forEach((o) => {
        if (o && o.tgl_kadaluarsa) {
          const norm = _normalizeDateIsoDemo(o.tgl_kadaluarsa);
          if (norm && norm !== o.tgl_kadaluarsa) {
            o.tgl_kadaluarsa = norm;
            changed = true;
          }
        }
        if (doClearDefaultMinMax && o && Number(o.stok_min) === 10 && Number(o.stok_max) === 100) {
          o.stok_min = '';
          o.stok_max = '';
          changed = true;
        }
      });
      if (doClearDefaultMinMax) {
        db._clearedDefaultMinMaxV1821 = true;
        changed = true;
      }
    }
    // Auto-heal HPP batch & riwayat transaksi lama yang sempat tercatat total_hpp=0 karena key hpp_batch vs hpp_beli
    if (Array.isArray(db.master_obat)) {
      const obById = {};
      db.master_obat.forEach((o) => { if (o && o.id_obat) obById[o.id_obat] = o; });
      if (Array.isArray(db.stok_batch)) {
        db.stok_batch.forEach((b) => {
          if (!b) return;
          const ob = obById[b.id_obat] || {};
          const isExplicitBonusZero = (
            String(b.catatan || '').includes('[BONUS]') ||
            b.is_bonus === true ||
            /^(YA|TRUE|1)$/i.test(String(b.is_bonus || '')) ||
            (_isDemoPresentNumVal(b.hpp_beli) && Number(b.hpp_beli) === 0 && !Number(b.hpp_batch || 0))
          );
          if (!isExplicitBonusZero && !_isDemoPresentNumVal(b.hpp_beli)) {
            const fixedHpp = Math.max(0, _firstDemoPresentNum([b.hpp_batch, ob.hpp_avg, ob.hpp_terakhir], 0));
            if (fixedHpp > 0) {
              b.hpp_beli = fixedHpp;
              changed = true;
            }
          }
        });
      }
      if (Array.isArray(db.detail_penjualan) && Array.isArray(db.penjualan)) {
        const bById = {};
        (db.stok_batch || []).forEach((b) => { if (b && b.id_batch) bById[b.id_batch] = b; });
        db.detail_penjualan.forEach((dt) => {
          if (!dt) return;
          if (!_isDemoPresentNumVal(dt.hpp_unit)) {
            const bt = bById[dt.id_batch] || {};
            const ob = obById[dt.id_obat] || {};
            const fixedU = Math.max(0, _firstDemoPresentNum([bt.hpp_beli, bt.hpp_batch, ob.hpp_avg, ob.hpp_terakhir], 0));
            if (fixedU > 0) {
              dt.hpp_unit = fixedU;
              changed = true;
            }
          }
        });
        db.penjualan.forEach((p) => {
          if (!p || _isDemoInactiveSaleStatus(p.status_trx)) return;
          if (Number(p.total_hpp || 0) <= 0 && Number(p.grand_total || 0) > 0) {
            const dets = db.detail_penjualan.filter((dt) =>
              (p.id_transaksi && dt.id_transaksi === p.id_transaksi) ||
              (p.no_invoice && dt.no_invoice === p.no_invoice)
            );
            let calcHpp = 0;
            dets.forEach((dt) => {
              const netQ = Math.max(0, Number(dt.qty || 0) - Number(dt.qty_retur || 0));
              if (netQ <= 0) return;
              const ob = obById[dt.id_obat] || {};
              const uHpp = Math.max(0, _firstDemoPresentNum([dt.hpp_unit, ob.hpp_avg, ob.hpp_terakhir], 0));
              calcHpp += netQ * uHpp;
            });
            if (calcHpp > 0) {
              p.total_hpp = calcHpp;
              p.estimasi_margin = Number(p.grand_total || 0) - calcHpp;
              changed = true;
            }
          }
        });
      }
    }
    if (Array.isArray(db.pemeriksaan_pasien)) {
      db.pemeriksaan_pasien.forEach((p) => {
        if (!p || typeof p !== 'object') return;
        if (p.tekanan_darah !== undefined) {
          if (!p.tensi_sistol || !p.tensi_diastol) {
            const bpParts = String(p.tekanan_darah || '').split('/');
            const sys = Number(bpParts[0] || 0);
            const dia = Number(bpParts[1] || 0);
            if (sys > 0 && dia > 0) {
              if (!p.tensi_sistol) p.tensi_sistol = sys;
              if (!p.tensi_diastol) p.tensi_diastol = dia;
            }
          }
          delete p.tekanan_darah;
          changed = true;
        }
        if (p.kolesterol !== undefined) {
          if (p.kolesterol_total === undefined || p.kolesterol_total === '') p.kolesterol_total = p.kolesterol;
          delete p.kolesterol;
          changed = true;
        }
        if (p.petugas_nama !== undefined) {
          if (!p.petugas) p.petugas = p.petugas_nama;
          delete p.petugas_nama;
          changed = true;
        }
        if (p.catatan_apoteker !== undefined) {
          if (!p.saran_apoteker) p.saran_apoteker = p.catatan_apoteker;
          delete p.catatan_apoteker;
          changed = true;
        }
        if (p.id_periksa === 'POCT-DEMO-01' && (p.nadi_bpm === undefined || p.nadi_bpm === '')) {
          p.nadi_bpm = 78;
          changed = true;
        }
      });
    }
    if (changed) saveDb(db);
    return db;
  }

  function _normalizeDateIsoDemo(val) {
    if (val === null || val === undefined) return '';
    if (val instanceof Date && !isNaN(val.getTime())) {
      return _witaYmdDemo(val);
    }
    const raw = String(val).trim();
    if (!raw || raw === '-') return '';
    const mIsoTz = raw.match(/^(\d{4})-(\d{2})-(\d{2})[T ].*(?:Z|[+-]\d{2}:?\d{2})$/i);
    if (mIsoTz) {
      if (!_isValidDemoUtcCalYmd(Number(mIsoTz[1]), Number(mIsoTz[2]), Number(mIsoTz[3]))) return '';
      const dtIso = new Date(raw);
      return !isNaN(dtIso.getTime()) ? _witaYmdDemo(dtIso) : '';
    }
    let m = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
    if (m) {
      const yr = Number(m[1]), mo = Number(m[2]), dy = Number(m[3]);
      return _isValidDemoUtcCalYmd(yr, mo, dy) ? `${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}` : '';
    }
    m = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:\s.*)?$/);
    if (m) {
      let dy = Number(m[1]), mo = Number(m[2]);
      const yr = Number(m[3]);
      if (mo > 12 && dy <= 12) { const tmp = dy; dy = mo; mo = tmp; }
      return _isValidDemoUtcCalYmd(yr, mo, dy) ? `${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}` : '';
    }
    m = raw.match(/^(\d{4})[-/.](\d{1,2})$/);
    if (m) {
      const yr = Number(m[1]), mo = Number(m[2]);
      if (yr >= 1900 && yr <= 9999 && mo >= 1 && mo <= 12) {
        const lastDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
        return `${yr}-${String(mo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      }
      return '';
    }
    m = raw.match(/^(\d{1,2})[-/.](\d{4})$/);
    if (m) {
      const mo = Number(m[1]), yr = Number(m[2]);
      if (yr >= 1900 && yr <= 9999 && mo >= 1 && mo <= 12) {
        const lastDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
        return `${yr}-${String(mo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      }
      return '';
    }
    if (global.ONSStore && typeof global.ONSStore.normalizeDateIso === 'function') {
      return global.ONSStore.normalizeDateIso(val);
    }
    return '';
  }

  function loadDb() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return ensureV11Seed(JSON.parse(raw));
    } catch (e) {}
    const seeded = buildSeedDb();
    saveDb(seeded);
    return seeded;
  }

  function saveDb(db) {
    if (typeof localStorage === 'undefined' || !localStorage || typeof localStorage.setItem !== 'function') {
      return;
    }
    const write = (payloadObj) => localStorage.setItem(STORAGE_KEY, JSON.stringify(payloadObj));
    try {
      write(db);
      return;
    } catch (e) {
      const isQuota = Boolean(
        e && (
          e.name === 'QuotaExceededError' ||
          e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
          e.code === 22 ||
          e.code === 1014 ||
          /quota|storage.*full|exceeded/i.test(String(e.message || ''))
        )
      );
      if (db && typeof db === 'object') {
        const pruneCaps = {
          audit_log: 1500,
          mutasi_stok: 1500,
          antrian_notif: 1000,
          reminder_log: 1000
        };
        const pruned = Object.assign({}, db);
        let didPrune = false;
        Object.keys(pruneCaps).forEach((k) => {
          if (Array.isArray(pruned[k]) && pruned[k].length > pruneCaps[k]) {
            pruned[k] = pruned[k].slice(0, pruneCaps[k]);
            didPrune = true;
          }
        });
        if (didPrune) {
          try {
            write(pruned);
            Object.keys(pruneCaps).forEach((k) => {
              if (Array.isArray(db[k]) && pruned[k] !== db[k]) db[k] = pruned[k];
            });
            if (typeof console !== 'undefined' && console && typeof console.warn === 'function') {
              console.warn('[ONSDemoEngine] Penyimpanan browser penuh; log lama dipangkas otomatis agar data tetap tersimpan.');
            }
            return;
          } catch (retryErr) {
            e = retryErr;
          }
        }
      }
      if (typeof console !== 'undefined' && console && typeof console.error === 'function') {
        console.error('[ONSDemoEngine] Gagal menyimpan DB demo ke localStorage:', e);
      }
      const errOut = new Error(
        isQuota
          ? 'Penyimpanan browser (localStorage) penuh. Hapus log lama atau ekspor lalu reset data demo.'
          : ('Gagal menyimpan data demo ke localStorage: ' + (e && e.message ? e.message : String(e)))
      );
      errOut.statusCode = 507;
      errOut.code = 507;
      throw errOut;
    }
  }

  function maskRow(row, role, entity, opts) {
    const c = Object.assign({}, row);
    delete c._pre_retur_snap;
    delete c.password_hash;
    delete c.pin_hash;
    delete c.salt;
    delete c.supervisor_pin;
    delete c.apj_pin;
    delete c.pin;
    delete c.pin_override;
    delete c.pin_code;
    delete c._clinical_masked;
    if (role !== 'Pemilik' && role !== 'APJ') {
      delete c.hpp_avg;
      delete c.hpp_terakhir;
      delete c.hpp_beli;
      delete c.hpp_unit;
      delete c.total_hpp;
      delete c.estimasi_margin;
      delete c.harga_beli;
      delete c.estimasi_nilai_hpp;
      delete c.total_hpp_nilai;
      delete c.nilai_hpp;
      delete c.estimasi_harga;
      delete c.subtotal_estimasi;
      delete c.soap_notes;
      delete c.nik_terenkripsi;
      delete c.riwayat_skrining_json;
      delete c.nilai_selisih;
      delete c.nilai_selisih_rp;
      if (entity === 'PEMERIKSAAN_PASIEN' && (!opts || opts.maskClinical !== false)) {
        const hasClinical = Boolean(
          String(c.riwayat_terapi || '').trim() ||
          String(c.keluhan_catatan || '').trim() ||
          String(c.saran_apoteker || '').trim()
        );
        delete c.riwayat_terapi;
        delete c.keluhan_catatan;
        delete c.saran_apoteker;
        if (hasClinical) c._clinical_masked = true;
      }
      if (entity === 'PEMBELIAN_PBF') {
        delete c.total_bruto;
        delete c.diskon_pbf;
        delete c.ppn_masukan;
        delete c.netto_hutang;
        delete c.sisa_hutang;
        delete c.cashback;
        delete c.biaya_lainnya;
      }
      if (entity === 'SURAT_PESANAN') {
        delete c.estimasi_total;
        if (c.items_json) {
          try {
            const parsedSp = JSON.parse(String(c.items_json));
            if (Array.isArray(parsedSp)) {
              c.items_json = JSON.stringify(parsedSp.map((it) => {
                const cp = Object.assign({}, it);
                delete cp.hpp;
                delete cp.hpp_beli;
                delete cp.hpp_unit;
                delete cp.hpp_terakhir;
                delete cp.hpp_avg;
                delete cp.harga_beli;
                delete cp.subtotal;
                delete cp.subtotal_estimasi;
                delete cp.estimasi_harga;
                return cp;
              }));
            }
          } catch (_) {}
        }
      }
      if (entity === 'MUTASI_ANTAR_CABANG') {
        delete c.total_hpp_nilai;
        delete c.estimasi_nilai_hpp;
        delete c.nilai_hpp;
        delete c.hpp_beli;
        if (c.items_json) {
          try {
            const parsedMc = JSON.parse(String(c.items_json));
            if (Array.isArray(parsedMc)) {
              c.items_json = JSON.stringify(parsedMc.map((it) => {
                const cp = Object.assign({}, it);
                delete cp.hpp;
                delete cp.hpp_beli;
                return cp;
              }));
            }
          } catch (_) {}
        }
      }
      if (entity === 'KONSINYASI_ITEM') {
        delete c.tagihan_belum_bayar;
        delete c.nilai_sudah_dibayar;
      }
      if (entity === 'KONSINYASI_SETTLEMENT') {
        delete c.total_nilai_hpp;
        delete c.detail_json;
      }
      if (entity === 'TUKAR_SHIFT_CLOSE' && (!opts || opts.blindCash !== false)) {
        delete c.modal_awal;
        delete c.sistem_tunai;
        delete c.sistem_qris;
        delete c.sistem_transfer;
        delete c.kas_masuk;
        delete c.kas_keluar;
        delete c.kas_fisik_dihitung;
        delete c.selisih_kas;
        c._blind_masked = true;
      }
    }
    return c;
  }

  function _maskDemoDocForRole(docObj, role) {
    if (!docObj || typeof docObj !== 'object') return docObj;
    const r = String(role || '').trim();
    if (r === 'Pemilik' || r === 'APJ') {
      if (Object.prototype.hasOwnProperty.call(docObj, 'NomorSurat') && typeof docObj.NomorSurat !== 'string') {
        return Object.assign({}, docObj, { NomorSurat: String(docObj.NomorSurat != null ? docObj.NomorSurat : '') });
      }
      return docObj;
    }
    const clone = Object.assign({}, docObj);
    if (Object.prototype.hasOwnProperty.call(clone, 'NomorSurat')) {
      clone.NomorSurat = String(clone.NomorSurat != null ? clone.NomorSurat : '');
    }
    if (clone.DataJson !== undefined && clone.DataJson !== null && clone.DataJson !== '') {
      try {
        const parsed = (typeof clone.DataJson === 'string')
          ? JSON.parse(clone.DataJson)
          : (typeof clone.DataJson === 'object' ? Object.assign({}, clone.DataJson) : null);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const costKeyRe = /^(estimasi_total|total_hpp|estimasi_margin|hpp|hpp_beli|hpp_unit|hpp_terakhir|hpp_avg|harga_beli|subtotal|subtotal_estimasi|estimasi_harga|total_nilai|total_bruto|netto_hutang|sisa_hutang|diskon_pbf|ppn_masukan|cashback|biaya_lainnya|estimasi_nilai_hpp|total_hpp_nilai|nilai_hpp)$/i;
          Object.keys(parsed).forEach((k) => {
            if (costKeyRe.test(k)) delete parsed[k];
          });
          const stripItemCosts = (arr) => arr.map((it) => {
            if (!it || typeof it !== 'object') return it;
            const cp = Object.assign({}, it);
            Object.keys(cp).forEach((ik) => {
              if (costKeyRe.test(ik)) delete cp[ik];
            });
            return cp;
          });
          Object.keys(parsed).forEach((arrKey) => {
            if (Array.isArray(parsed[arrKey])) {
              parsed[arrKey] = stripItemCosts(parsed[arrKey]);
            }
          });
          ['ITEMS_JSON', 'items_json'].forEach((jsonKey) => {
            if (typeof parsed[jsonKey] === 'string' && parsed[jsonKey].trim()) {
              try {
                const arrParsed = JSON.parse(parsed[jsonKey]);
                if (Array.isArray(arrParsed)) parsed[jsonKey] = JSON.stringify(stripItemCosts(arrParsed));
              } catch (_) {}
            }
          });
          clone.DataJson = JSON.stringify(parsed);
        }
      } catch (_) {
        if (String(clone.KodeTemplat || '').toUpperCase().indexOf('SP') === 0 || /estimasi_total|hpp|harga_beli|total_nilai|total_bruto|netto_hutang|sisa_hutang|diskon_pbf|ppn_masukan|cashback|biaya_lainnya|nilai_hpp/i.test(String(clone.DataJson))) {
          clone.DataJson = '{}';
        }
      }
    }
    return clone;
  }

  const _DEMO_GLOBAL_PROFILE_CFG_KEYS = [
    'custom_roles', 'role_perms_overrides', 'multi_cabang', 'branches_list', 'qris_nmid', 'qris_acquirer', 'qris_static_payload',
    'pos_rounding', 'pembulatan_kasir', 'arah_pembulatan', 'anl_po_cfg',
    'payment_channels', 'sales_staff', 'satuan_list', 'lokasi_rak_list', 'kategori_list',
    'master_kategori', 'master_satuan', 'master_rak', 'master_gudang', 'master_kat_pelanggan', 'master_pajak',
    'blind_cash_count', 'blind_count_tutup_shift', 'blind_stock_opname', 'cegah_penjualan_rugi', 'allow_negative_stock',
    'auto_lock_minutes', 'idle_lock_minutes', 'shift_modal_default',
    'default_jasa_racik', 'default_embalase', 'default_plafon_kredit', 'payroll_config',
    'pembukuan_pkp', 'sembunyikan_trx_batal', 'cegah_pembukuan_mundur', 'tgl_tutup_buku', 'format_no_transaksi',
    'sembunyikan_saldo_kas_non_admin', 'sembunyikan_omzet_non_admin', 'sembunyikan_hpp_non_admin', 'cegah_ubah_harga_non_admin',
    'allow_neg_mutasi', 'allow_neg_batal', 'peringatan_rugi', 'tempo_piutang_hari', 'cegah_jual_piutang_macet',
    'auto_save_hold_server', 'allow_split_payment', 'wajib_buka_shift', 'max_active_shifts', 'max_kasir_discount_pct', 'lock_kasir_export',
    'pos_show_embalase', 'pos_show_tuslah', 'pos_show_diskon_faktur', 'pos_show_voucher', 'pos_show_ongkir', 'pos_show_biaya_lain',
    'pos_show_add_pelanggan', 'pos_show_add_dokter', 'pos_show_sales', 'pos_show_kanal_jual', 'pos_show_resep', 'pos_show_piutang',
    'min_ed_terima_bulan', 'min_ed_jual_bulan', 'opname_routine_days', 'opname_per_shift',
    'wajib_foto_presensi', 'wajib_gps_presensi', 'toleransi_terlambat_menit', 'zona_waktu'
  ];

  function _parseDemoProfileCfg(rawCfg) {
    if (!rawCfg) return {};
    if (typeof rawCfg === 'object' && !Array.isArray(rawCfg)) return Object.assign({}, rawCfg);
    const s = String(rawCfg || '').trim();
    if (!s) return {};
    try {
      const p = JSON.parse(s);
      return (p && typeof p === 'object' && !Array.isArray(p)) ? p : {};
    } catch (_) {
      return {};
    }
  }

  function _canonDemoJsonVal(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(_canonDemoJsonVal).join(',') + ']';
    const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + _canonDemoJsonVal(v[k])).join(',') + '}';
  }

  function _demoDefBranch() {
    return (global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) ? String(global.ONS_CONFIG.DEFAULT_BRANCH) : 'ONS-01';
  }

  function _getDemoSharedBucket(db, branchId, createIfMissing) {
    const defBr = _demoDefBranch();
    const rawBr = String(branchId || defBr).trim();
    const br = (!rawBr || rawBr.toUpperCase() === 'ALL') ? defBr : rawBr;
    if (br === defBr) {
      if (!db.shared_sync || typeof db.shared_sync !== 'object') {
        if (!createIfMissing) return {};
        db.shared_sync = {};
      }
      return db.shared_sync;
    }
    if (!db.shared_sync_branches || typeof db.shared_sync_branches !== 'object') {
      if (!createIfMissing) return {};
      db.shared_sync_branches = {};
    }
    if (!db.shared_sync_branches[br] || typeof db.shared_sync_branches[br] !== 'object') {
      if (!createIfMissing) return {};
      db.shared_sync_branches[br] = {};
    }
    return db.shared_sync_branches[br];
  }

  function _getDemoAuditChecklistState(db, cabangId) {
    const defBr = _demoDefBranch();
    const rawBr = String(cabangId || defBr).trim();
    const br = (!rawBr || rawBr.toUpperCase() === 'ALL') ? defBr : rawBr;
    const branchStaff = (db.users || []).filter((u) => !u.cabang_id || u.cabang_id === 'ALL' || u.cabang_id === br);
    const pickStaff = (rName, defObj) =>
      branchStaff.find((u) => u.role === rName && String(u.status_aktif || 'AKTIF').toUpperCase() === 'AKTIF')
      || branchStaff.find((u) => u.role === rName)
      || (db.users || []).find((u) => u.role === rName && String(u.status_aktif || 'AKTIF').toUpperCase() === 'AKTIF')
      || (db.users || []).find((u) => u.role === rName)
      || defObj;
    const uApj = pickStaff('APJ', { id_user: 'USR-002', nama_lengkap: 'Apoteker Penanggung Jawab', no_sipa: '-' });
    const uKas = pickStaff('Kasir', { id_user: 'USR-003', nama_lengkap: 'Kasir Operasional' });
    const def = {
      cabang_id: br,
      apj_user_id: uApj.id_user,
      apj_nama: uApj.nama_lengkap,
      apj_sipa: uApj.no_sipa || '-',
      kasir_user_id: uKas.id_user,
      kasir_nama: uKas.nama_lengkap,
      catatan_audit: 'Pemeriksaan rutin CDOB & kesiapan stok harian.',
      updated_at: _todayWitaDemo() + 'T07:55:00Z',
      updated_by: uApj.nama_lengkap,
      items: [
        { id: 'AUDC-1', label: 'Verifikasi Laci Narkotika', checked: true, pj_role: 'APJ', pj_nama: uApj.nama_lengkap, keterangan: 'Terkunci ganda & kartu stok sesuai' },
        { id: 'AUDC-2', label: 'Prioritas Jual Batch FEFO', checked: true, pj_role: 'Kasir', pj_nama: uKas.nama_lengkap, keterangan: 'Batch ED terdekat diprioritaskan di POS' },
        { id: 'AUDC-3', label: 'Order SP PBF Sebelum 14:00', checked: false, pj_role: 'APJ', pj_nama: uApj.nama_lengkap, keterangan: 'Menunggu approval SP harian' }
      ]
    };
    const saved = (br === defBr)
      ? ((db && db.audit_system && typeof db.audit_system === 'object' && Array.isArray(db.audit_system.items)) ? db.audit_system : null)
      : ((db && db.audit_system_branches && db.audit_system_branches[br] && typeof db.audit_system_branches[br] === 'object' && Array.isArray(db.audit_system_branches[br].items)) ? db.audit_system_branches[br] : null);
    if (!saved) return def;
    return Object.assign({}, def, saved, {
      cabang_id: br,
      items: Array.isArray(saved.items) && saved.items.length ? saved.items : def.items
    });
  }

  function _encodeDemoErxToken(cabangId, dokterHint, ttlDays) {
    const defBr = _demoDefBranch();
    const rawBr = String(cabangId || defBr).trim();
    const cleanBr = (!rawBr || rawBr.toUpperCase() === 'ALL') ? defBr : rawBr;
    const days = Math.max(1, Math.min(90, Number(ttlDays || 30)));
    const nowSec = Math.floor(Date.now() / 1000);
    const payload = {
      t: 'erx1',
      br: cleanBr,
      doc: String(dokterHint || '').trim().slice(0, 60),
      iat: nowSec,
      exp: nowSec + (days * 86400)
    };
    const jsonStr = JSON.stringify(payload);
    let b64 = '';
    try {
      if (typeof btoa === 'function') b64 = btoa(unescape(encodeURIComponent(jsonStr)));
      else if (typeof Buffer !== 'undefined') b64 = Buffer.from(jsonStr, 'utf8').toString('base64');
    } catch (_) {}
    const b64u = String(b64).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return 'ERX1.' + b64u + '.DEMO';
  }

  function _parseDemoErxToken(tok) {
    const raw = String(tok || '').trim();
    if (!raw || raw.indexOf('ERX1.') !== 0) return null;
    const parts = raw.split('.');
    const defBr = _demoDefBranch();
    if (parts.length === 3 && parts[1] && parts[1] !== 'DEMO') {
      try {
        let b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';
        const bin = _safeB64(b64);
        const jsonStr = (function () {
          try { return decodeURIComponent(escape(bin)); } catch (_) { return bin; }
        })();
        const p = JSON.parse(jsonStr);
        if (p && typeof p === 'object') {
          const nowSec = Math.floor(Date.now() / 1000);
          if (p.exp && Number(p.exp) < nowSec) return null;
          const pBr = String(p.br || p.cabang_id || defBr).trim();
          return {
            br: (!pBr || pBr.toUpperCase() === 'ALL') ? defBr : pBr,
            doc: String(p.doc || ''),
            exp: Number(p.exp || 0)
          };
        }
      } catch (_) {}
    }
    return { br: defBr, doc: '', exp: 0 };
  }

  function _isDemoSipnapGolongan(golStr, targetGol) {
    let gClean = String(golStr || '').toUpperCase();
    const negGolRe = /(^|[^A-Z0-9])(?:NON|BUKAN|TIDAK|TANPA|NO)[\s\-_]*(?:GOLONGAN[\s\-_]+)?(?:OBAT[\s\-_]*(?:OBAT[\s\-_]*)?TERTENTU|TERTENTU|OBAT[\s\-_]*KERAS|NARKOTIKA|PSIKOTROPIKA|PREKURSOR|OOT|KERAS)(?=$|[^A-Z0-9])/g;
    while (negGolRe.test(gClean)) {
      negGolRe.lastIndex = 0;
      gClean = gClean.replace(negGolRe, '$1 ');
    }
    const hasOot = /(?:^|[^A-Z0-9])OOT(?:$|[^A-Z0-9])/.test(gClean) || /(?:^|[^A-Z0-9])(?:OBAT[\s\-_]*(?:OBAT[\s\-_]*)?)?TERTENTU(?:$|[^A-Z0-9])/.test(gClean);
    if (targetGol) {
      const t = String(targetGol).toUpperCase().trim();
      if (t === 'OOT') return hasOot;
      return gClean.indexOf(t) !== -1;
    }
    return gClean.indexOf('NARKOTIKA') !== -1 || gClean.indexOf('PSIKOTROPIKA') !== -1 || gClean.indexOf('PREKURSOR') !== -1 || hasOot;
  }

  function _classifyDemoObatGol(srvOb, vIt) {
    const NARK_RE = /(KODEIN|CODEIN|MORFIN|MORPHINE|PETIDIN|PETHIDINE|FENTANIL|FENTANYL|OKSIKODON|OXYCODONE|METADON|METHADONE|SUFENTANIL|ALFENTANIL|REMIFENTANIL|HIDROMORFON|HYDROMORPHONE|BUPRENORFIN|BUPRENORPHINE)/;
    const PSIKO_RE = /(DIAZEPAM|ALPRAZOLAM|LORAZEPAM|CLOBAZAM|KLOBAZAM|CLONAZEPAM|KLONAZEPAM|MIDAZEPAM|PHENOBARBITAL|FENOBARBITAL|NITRAZEPAM|ZOLPIDEM|CHLORDIAZEPOXIDE|KLORDIAZEPOKSID|ESTAZOLAM|BROMAZEPAM|TRIAZOLAM)/;
    const PREC_SUBST = ['PSEUDOEFEDRIN', 'PSEUDOEPHEDRINE', 'EPHEDRINE', 'EFEDRIN', 'FENILPROPANOLAMIN', 'PHENYLPROPANOLAMINE', 'ERGOTAMIN', 'ERGOTAMINE', 'ERGOMETRIN', 'ERGOMETRINE', 'KALIUM PERMANGANAT'];
    const OOT_SUBST = ['TRAMADOL', 'TRIHEKSIFENIDIL', 'TRIHEXYPHENIDYL', 'KLORPROMAZIN', 'CHLORPROMAZINE', 'AMITRIPTILIN', 'AMITRIPTYLINE', 'HALOPERIDOL', 'DEKSTROMETORFAN', 'DEXTROMETHORPHAN'];
    const vName = String((srvOb && srvOb.nama_dagang) || (vIt && (vIt.nama_dagang || vIt.nama_produk)) || '').toUpperCase();
    const vZat = String((srvOb && srvOb.zat_aktif) || (vIt && vIt.zat_aktif) || '').toUpperCase();
    const vGol = String((srvOb && (srvOb.golongan_bpom || srvOb.golongan)) || (vIt && (vIt.golongan_bpom || vIt.golongan)) || '').toUpperCase();
    const vNieRaw = String((srvOb && (srvOb.nie_bpom || srvOb.no_nie || srvOb.nie)) || (vIt && (vIt.nie_bpom || vIt.no_nie || vIt.nie)) || '').trim().toUpperCase();
    const vNie = vNieRaw.replace(/^(?:BPOM\s*RI|NO\.?\s*REG(?:ISTRASI)?|NIE)\s*[:.\-]?\s*/i, '').trim();
    if (_isDemoSipnapGolongan(vGol, 'NARKOTIKA') || /^[DG]N[LI]/.test(vNie) || NARK_RE.test(vName) || NARK_RE.test(vZat)) return 'NARKOTIKA';
    if (_isDemoSipnapGolongan(vGol, 'PSIKOTROPIKA') || /^[DG]P[LI]/.test(vNie) || PSIKO_RE.test(vName) || PSIKO_RE.test(vZat)) return 'PSIKOTROPIKA';
    if (_isDemoSipnapGolongan(vGol, 'PREKURSOR') || PREC_SUBST.some((s) => vName.includes(s) || vZat.includes(s)) || /\bPPA\b/.test(vName) || /\bPPA\b/.test(vZat)) return 'PREKURSOR';
    if (_isDemoSipnapGolongan(vGol, 'OOT') || OOT_SUBST.some((s) => vName.includes(s) || vZat.includes(s))) return 'OOT';
    if (!vGol && typeof global.resolveObatJenisSp === 'function') {
      const gRes = String(global.resolveObatJenisSp(Object.assign({}, vIt || {}, srvOb || {})) || 'REGULER').toUpperCase();
      if (['NARKOTIKA', 'PSIKOTROPIKA', 'PREKURSOR', 'OOT'].includes(gRes)) return gRes;
    }
    return 'REGULER';
  }

  function _isDemoPresentNumVal(val) {
    if (val === '' || val === null || val === undefined || typeof val === 'boolean') return false;
    if (typeof val === 'string' && val.trim() === '') return false;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0;
  }

  function _firstDemoPresentNum(vals, fallback) {
    for (let i = 0; i < vals.length; i++) {
      if (_isDemoPresentNumVal(vals[i])) return Number(vals[i]);
    }
    return fallback !== undefined ? fallback : 0;
  }

  function _demoCleanNumGlobal(val, def) {
    if (val === undefined || val === null || val === '') return def;
    if (typeof val === 'number') return Number.isFinite(val) ? val : def;
    const rawStr = String(val).trim();
    if (!rawStr) return def;
    let s = rawStr.replace(/^(?:Rp\.?|IDR)\s*/i, '').replace(/Rp\s*/gi, '').replace(/\s+/g, '');
    if (!s || /[a-zA-Z]/.test(s) || !/\d/.test(s)) return def;
    if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) {
      s = s.replace(/\./g, '').replace(/,/g, '.');
    } else if (/^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s)) {
      s = s.replace(/,/g, '');
    } else if (s.indexOf(',') !== -1 && s.indexOf('.') === -1) {
      s = s.replace(/,/g, '.');
    }
    if (!/^-?\d+(\.\d+)?$/.test(s)) return def;
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : def;
  }

  function _normDemoStatusPkpVal(v, fallback) {
    const s = String(v === undefined || v === null ? '' : v).trim().toUpperCase();
    if (!s) return fallback || 'NON_PKP';
    if (s === 'PKP' || s === 'YA' || s === 'TRUE' || s === '1') return 'PKP';
    return 'NON_PKP';
  }

  function _isDemoCegahUbahHargaNonAdminActive(db, cabangId) {
    try {
      const prof = _getDemoStoreProfile(db, cabangId || _demoDefBranch());
      const cfg = _parseDemoProfileCfg(prof && prof.config_json);
      if (cfg && typeof cfg === 'object' && cfg.cegah_ubah_harga_non_admin === false) return false;
    } catch (_) {}
    return true;
  }

  function _assertDemoKasirNoPriceChange(existing, raw) {
    if (!existing || !raw) return;
    const pickExNum = (keys, fallback) => {
      for (let i = 0; i < keys.length; i++) {
        const v = existing[keys[i]];
        if (v !== undefined && v !== null && String(v).trim() !== '') {
          const n = _demoCleanNumGlobal(v, NaN);
          if (Number.isFinite(n)) return n;
        }
      }
      return fallback;
    };
    const pickExStr = (keys, fallback) => {
      for (let i = 0; i < keys.length; i++) {
        const v = existing[keys[i]];
        if (v !== undefined && v !== null && String(v).trim() !== '') {
          return String(v).trim();
        }
      }
      return fallback;
    };
    const isBlankRaw = (v) => v === null || (typeof v === 'string' && v.trim() === '');
    const checkUnitGroup = (inKeys, exKeys, fallback) => {
      const curStr = pickExStr(exKeys, fallback);
      for (let i = 0; i < inKeys.length; i++) {
        const k = inKeys[i];
        if (!Object.prototype.hasOwnProperty.call(raw, k) || raw[k] === undefined) continue;
        const vStr = raw[k] === null ? '' : String(raw[k]).trim();
        if (vStr !== curStr) {
          const errU = new Error('Akses ditolak: Non-admin dilarang mengubah atau menghapus satuan kemasan obat (' + k + ').');
          errU.statusCode = 403;
          throw errU;
        }
      }
    };
    checkUnitGroup(['satuan_1', 'satuan_dasar'], ['satuan_1', 'satuan_dasar'], '');
    checkUnitGroup(['satuan_2', 'satuan_sedang'], ['satuan_2', 'satuan_sedang'], '');
    checkUnitGroup(['satuan_3', 'satuan_besar'], ['satuan_3', 'satuan_besar'], '');

    const checkGroup = (inKeys, exKeys, fallback) => {
      const curVal = pickExNum(exKeys, fallback);
      for (let i = 0; i < inKeys.length; i++) {
        const k = inKeys[i];
        if (!Object.prototype.hasOwnProperty.call(raw, k) || raw[k] === undefined) continue;
        if (isBlankRaw(raw[k])) {
          if (curVal > fallback) {
            const errBlk = new Error('Akses ditolak: Non-admin dilarang mengosongkan harga atau rasio obat.');
            errBlk.statusCode = 403;
            throw errBlk;
          }
          continue;
        }
        const parsed = _demoCleanNumGlobal(raw[k], NaN);
        if (!Number.isFinite(parsed)) {
          const errNan = new Error(
            curVal > fallback
              ? 'Akses ditolak: Non-admin dilarang mengubah harga jual obat.'
              : ('Format angka harga/rasio tidak valid (' + k + ').')
          );
          errNan.statusCode = curVal > fallback ? 403 : 400;
          throw errNan;
        }
        if (parsed !== curVal) {
          const errPr = new Error('Akses ditolak: Non-admin dilarang mengubah harga jual obat.');
          errPr.statusCode = 403;
          throw errPr;
        }
      }
    };
    checkGroup(['harga_jual_1', 'harga_umum'], ['harga_jual_1', 'harga_umum'], 0);
    checkGroup(['harga_jual_2', 'harga_sedang', 'harga_strip'], ['harga_jual_2', 'harga_sedang', 'harga_strip'], 0);
    checkGroup(['harga_jual_3', 'harga_besar', 'harga_box'], ['harga_jual_3', 'harga_besar', 'harga_box'], 0);
    checkGroup(['harga_member'], ['harga_member'], 0);
    checkGroup(['harga_grosir'], ['harga_grosir'], 0);
    checkGroup(['harga_faskes'], ['harga_faskes'], 0);
    const curMinGrosir = pickExNum(['min_qty_grosir'], NaN);
    if (Object.prototype.hasOwnProperty.call(raw, 'min_qty_grosir') && raw.min_qty_grosir !== undefined) {
      if (isBlankRaw(raw.min_qty_grosir)) {
        if (Number.isFinite(curMinGrosir) && curMinGrosir > 1) {
          const errMgBlk = new Error('Akses ditolak: Non-admin dilarang mengosongkan min_qty_grosir obat.');
          errMgBlk.statusCode = 403;
          throw errMgBlk;
        }
      } else {
        const parsedMinG = _demoCleanNumGlobal(raw.min_qty_grosir, NaN);
        if (!Number.isFinite(parsedMinG)) {
          const errMgNan = new Error(
            (Number.isFinite(curMinGrosir) && curMinGrosir > 1)
              ? 'Akses ditolak: Non-admin dilarang mengubah harga jual obat.'
              : 'Format angka tidak valid (min_qty_grosir).'
          );
          errMgNan.statusCode = (Number.isFinite(curMinGrosir) && curMinGrosir > 1) ? 403 : 400;
          throw errMgNan;
        }
        if (Number.isFinite(curMinGrosir)) {
          if (parsedMinG !== curMinGrosir) {
            const errMg = new Error('Akses ditolak: Non-admin dilarang mengubah harga jual obat.');
            errMg.statusCode = 403;
            throw errMg;
          }
        } else if (parsedMinG > 1) {
          const errMg2 = new Error('Akses ditolak: Non-admin dilarang mengubah harga jual obat.');
          errMg2.statusCode = 403;
          throw errMg2;
        }
      }
    }
    checkGroup(['rasio_2', 'rasio_sedang'], ['rasio_2', 'rasio_sedang'], 1);
    checkGroup(['rasio_3', 'rasio_besar'], ['rasio_3', 'rasio_besar'], 1);
  }

  function _extractDemoSharedKvItemTs(item) {
    if (!item || typeof item !== 'object') return null;
    const fields = ['tanggal', 'waktu_trx', 'waktu_terbit', 'created_at', 'waktu_masuk', 'waktu_keluar', 'waktu_checkin', 'waktu', 'timestamp', 'tgl', 'tgl_terima', 'updated_at'];
    for (let i = 0; i < fields.length; i++) {
      const raw = item[fields[i]];
      if (raw === undefined || raw === null) continue;
      const s = String(raw).trim();
      if (!s || s === '-') continue;
      const mDmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
      if (mDmy) {
        let dy = Number(mDmy[1]), mo = Number(mDmy[2]);
        const yr = Number(mDmy[3]);
        if (mo > 12 && dy <= 12) { const t = dy; dy = mo; mo = t; }
        const tsDmy = Date.UTC(yr, mo - 1, dy);
        if (Number.isFinite(tsDmy)) return tsDmy;
      }
      const mYmd = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
      if (mYmd) {
        const tsYmd = Date.UTC(Number(mYmd[1]), Number(mYmd[2]) - 1, Number(mYmd[3]));
        if (Number.isFinite(tsYmd)) return tsYmd;
      }
      const tsIso = Date.parse(s);
      if (Number.isFinite(tsIso)) return tsIso;
    }
    return null;
  }

  function _isDemoDescendingKvList(arr) {
    if (!Array.isArray(arr) || arr.length <= 1) return true;
    let firstTs = null;
    let lastTs = null;
    let prevTs = null;
    let descSteps = 0;
    let ascSteps = 0;
    for (let i = 0; i < arr.length; i++) {
      const ts = _extractDemoSharedKvItemTs(arr[i]);
      if (ts === null) continue;
      if (firstTs === null) firstTs = ts;
      lastTs = ts;
      if (prevTs !== null) {
        if (prevTs > ts) descSteps++;
        else if (prevTs < ts) ascSteps++;
      }
      prevTs = ts;
    }
    if (firstTs === null || lastTs === null) return false;
    if (firstTs > lastTs) return true;
    if (firstTs === lastTs) {
      const fUpd = arr[0] && arr[0].updated_at ? Date.parse(String(arr[0].updated_at)) : NaN;
      const lUpd = arr[arr.length - 1] && arr[arr.length - 1].updated_at ? Date.parse(String(arr[arr.length - 1].updated_at)) : NaN;
      if (Number.isFinite(fUpd) && Number.isFinite(lUpd) && fUpd > lUpd) return true;
      return descSteps > ascSteps;
    }
    return descSteps > ascSteps && descSteps >= 2;
  }

  function _trimDemoSharedKvVal(val, limit, isObject) {
    if (isObject) {
      const obj = {};
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        Object.keys(val).forEach((bk) => {
          const bv = val[bk];
          if (bv && typeof bv === 'object') {
            obj[bk] = Array.isArray(bv) ? bv.slice() : Object.assign({}, bv);
          } else {
            obj[bk] = bv;
          }
        });
      }
      let serialized = JSON.stringify(obj);
      while (serialized.length > 45000) {
        const topKeys = Object.keys(obj);
        if (!topKeys.length) break;
        let largestKey = '';
        let largestLen = -1;
        for (let i = 0; i < topKeys.length; i++) {
          const tk = topKeys[i];
          const bLen = JSON.stringify(obj[tk] === undefined ? null : obj[tk]).length;
          if (bLen > largestLen) { largestLen = bLen; largestKey = tk; }
        }
        const targetBucket = obj[largestKey];
        let trimmedInner = false;
        if (targetBucket && typeof targetBucket === 'object') {
          if (Array.isArray(targetBucket) && targetBucket.length > 0) {
            targetBucket.shift();
            trimmedInner = true;
            if (targetBucket.length === 0 && topKeys.length > 1) delete obj[largestKey];
          } else if (!Array.isArray(targetBucket)) {
            const subKeys = Object.keys(targetBucket);
            if (subKeys.length > 0) {
              delete targetBucket[subKeys[0]];
              trimmedInner = true;
              if (subKeys.length === 1 && topKeys.length > 1) delete obj[largestKey];
            }
          }
        }
        if (!trimmedInner) {
          if (topKeys.length > 1) {
            delete obj[topKeys[0]];
          } else if (serialized.length > 48000) {
            delete obj[largestKey];
          } else {
            break;
          }
        }
        serialized = JSON.stringify(obj);
      }
      return obj;
    }
    const maxLimit = Math.max(1, limit || 100);
    const src = Array.isArray(val) ? val.slice() : [];
    let isDesc = false;
    let hasMixedDescTail = false;
    if (src.length > 1) {
      let firstTs = null;
      let lastTs = null;
      let prevTs = null;
      let descSteps = 0;
      let ascSteps = 0;
      for (let i = 0; i < src.length; i++) {
        const ts = _extractDemoSharedKvItemTs(src[i]);
        if (ts === null) continue;
        if (firstTs === null) firstTs = ts;
        lastTs = ts;
        if (prevTs !== null) {
          if (prevTs > ts) descSteps++;
          else if (prevTs < ts) ascSteps++;
        }
        prevTs = ts;
      }
      if (firstTs !== null && lastTs !== null) {
        if (firstTs > lastTs) {
          isDesc = true;
        } else if (firstTs === lastTs) {
          const fUpd = src[0] && src[0].updated_at ? Date.parse(String(src[0].updated_at)) : NaN;
          const lUpd = src[src.length - 1] && src[src.length - 1].updated_at ? Date.parse(String(src[src.length - 1].updated_at)) : NaN;
          if (Number.isFinite(fUpd) && Number.isFinite(lUpd) && fUpd > lUpd) isDesc = true;
          else if (descSteps > ascSteps) isDesc = true;
        } else if (descSteps > ascSteps && descSteps >= 2) {
          isDesc = true;
          hasMixedDescTail = true;
        }
      }
    }
    let out;
    if (hasMixedDescTail) {
      const decorated = src.map((item, idx) => {
        const ts = _extractDemoSharedKvItemTs(item);
        const upd = item && item.updated_at ? Date.parse(String(item.updated_at)) : NaN;
        return { item, idx, ts: ts !== null ? ts : -Infinity, upd: Number.isFinite(upd) ? upd : 0 };
      });
      decorated.sort((a, b) => {
        if (b.ts !== a.ts) return b.ts - a.ts;
        if (b.upd !== a.upd) return b.upd - a.upd;
        return a.idx - b.idx;
      });
      out = decorated.slice(0, maxLimit).map((x) => x.item);
    } else {
      out = isDesc ? src.slice(0, maxLimit) : src.slice(-maxLimit);
    }
    let serialized = JSON.stringify(out);
    while (serialized.length > 45000 && out.length > 1) {
      if (isDesc) out.pop();
      else out.shift();
      serialized = JSON.stringify(out);
    }
    return out;
  }

  function _isDemoPublicRowOff(r) {
    if (!r || typeof r !== 'object') return false;
    const pa = r.public_access;
    if (pa === false) return true;
    if (typeof pa === 'string') {
      const low = pa.trim().toLowerCase();
      if (low === 'false' || low === 'tidak' || low === '0' || low === 'no' || low === 'off') return true;
    }
    return false;
  }

  function _isDemoPublicPortalEnabled(db, cabangId) {
    const defBr = _demoDefBranch();
    const central = Object.assign({}, defaultProfilUsaha(), (db && db.profil_usaha) || {});
    const brMap = (db && db.profil_usaha_branches && typeof db.profil_usaha_branches === 'object') ? db.profil_usaha_branches : {};
    const br = String(cabangId || defBr).trim() || defBr;
    if (br.toUpperCase() === 'ALL') {
      const allRows = [central].concat(Object.keys(brMap).map((k) => brMap[k]).filter(Boolean));
      return allRows.some((r) => !_isDemoPublicRowOff(r));
    }
    const brUpper = br.toUpperCase();
    if (brUpper === defBr.toUpperCase()) return !_isDemoPublicRowOff(central);
    const matchedKey = Object.keys(brMap).find((k) => String(k || '').trim().toUpperCase() === brUpper);
    if (matchedKey && brMap[matchedKey]) return !_isDemoPublicRowOff(brMap[matchedKey]);
    return !_isDemoPublicRowOff(central);
  }

  function _resolveDemoPublicCatalogBranch(db, cabangId) {
    const defBr = _demoDefBranch();
    const norm = String(cabangId || '').trim();
    const isAll = !norm || norm.toUpperCase() === 'ALL';
    const central = Object.assign({}, defaultProfilUsaha(), (db && db.profil_usaha) || {});
    const brMap = (db && db.profil_usaha_branches && typeof db.profil_usaha_branches === 'object') ? db.profil_usaha_branches : {};
    if (!isAll) {
      const normUp = norm.toUpperCase();
      if (normUp === defBr.toUpperCase()) return defBr;
      const matchedK = Object.keys(brMap).find((k) => String(k || '').trim().toUpperCase() === normUp);
      return matchedK ? String(matchedK).trim() : norm;
    }
    const candidates = [Object.assign({}, central, { cabang_id: defBr })].concat(
      Object.keys(brMap).map((k) => Object.assign({}, brMap[k] || {}, { cabang_id: String(k).trim() }))
    );
    const enabled = candidates.filter((r) => !_isDemoPublicRowOff(r));
    if (enabled.length) {
      const defMatch = enabled.find((r) => String(r.cabang_id || defBr).trim().toUpperCase() === defBr.toUpperCase());
      return String((defMatch || enabled[0]).cabang_id || defBr).trim() || defBr;
    }
    return defBr;
  }

  function _demoHp62(raw) {
    let s = String(raw == null ? '' : raw).replace(/[^0-9]/g, '');
    if (!s) return '';
    if (s.indexOf('0') === 0) s = '62' + s.slice(1);
    else if (s.indexOf('8') === 0) s = '628' + s.slice(1);
    return s;
  }

  function _demoHpValid(raw) {
    const n = _demoHp62(raw);
    return /^628[0-9]{7,13}$/.test(n);
  }

  function _isDemoStorePkp(prof, cfg) {
    let c = cfg;
    if (!c && prof && prof.config_json) {
      c = _parseDemoProfileCfg(prof.config_json);
    }
    if (c && typeof c === 'object' && typeof c.pembukuan_pkp === 'boolean') {
      return c.pembukuan_pkp;
    }
    const pkpRaw = String((prof && prof.status_pkp) || '').trim().toUpperCase();
    return pkpRaw === 'PKP' || (pkpRaw.indexOf('PKP') === 0 && pkpRaw.indexOf('NON') !== 0);
  }

  function _calcDemoProductNetRev(subtotalVal, diskonTotalVal, pajakPpnVal, isPkp) {
    const prodGross = Math.max(0, Number(subtotalVal || 0) - Number(diskonTotalVal || 0));
    const explicitPpn = Math.max(0, Number(pajakPpnVal || 0));
    const effPpn = explicitPpn > 0
      ? Math.round(explicitPpn)
      : ((isPkp && prodGross > 0) ? Math.round((prodGross * 11) / 111) : 0);
    const taxDeducted = explicitPpn > 0 ? 0 : effPpn;
    return {
      prodGross,
      effPpn,
      netProductRev: Math.max(0, Math.round(prodGross - taxDeducted))
    };
  }

  function _getDemoStoreProfile(db, cabangId) {
    const defBr = _demoDefBranch();
    const rawBr = String(cabangId || defBr).trim() || defBr;
    const br = rawBr.toUpperCase() === 'ALL' ? defBr : rawBr;
    const central = Object.assign({}, defaultProfilUsaha(), (db && db.profil_usaha) || {});
    if (br === defBr) return central;
    const branchRow = db && db.profil_usaha_branches && db.profil_usaha_branches[br];
    if (!branchRow) return Object.assign({}, central, { cabang_id: br });
    const out = Object.assign({}, defaultProfilUsaha(), branchRow, { cabang_id: br });
    const cCfg = _parseDemoProfileCfg(central.config_json);
    const bCfg = _parseDemoProfileCfg(out.config_json);
    let changed = false;
    _DEMO_GLOBAL_PROFILE_CFG_KEYS.forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(cCfg, k) && cCfg[k] !== undefined) {
        if (!Object.prototype.hasOwnProperty.call(bCfg, k) || _canonDemoJsonVal(bCfg[k]) !== _canonDemoJsonVal(cCfg[k])) {
          bCfg[k] = cCfg[k];
          changed = true;
        }
      } else if (Object.prototype.hasOwnProperty.call(bCfg, k)) {
        delete bCfg[k];
        changed = true;
      }
    });
    if (Object.prototype.hasOwnProperty.call(central, 'qris_nmid')) {
      const cNmid = String(central.qris_nmid === null || central.qris_nmid === undefined ? '' : central.qris_nmid).trim();
      const cfgNmid = Object.prototype.hasOwnProperty.call(cCfg, 'qris_nmid')
        ? String(cCfg.qris_nmid === null || cCfg.qris_nmid === undefined ? '' : cCfg.qris_nmid).trim()
        : '';
      const resolvedNmid = cNmid || cfgNmid;
      out.qris_nmid = resolvedNmid;
      if (resolvedNmid && bCfg.qris_nmid !== resolvedNmid) {
        bCfg.qris_nmid = resolvedNmid;
        changed = true;
      } else if (!resolvedNmid && Object.prototype.hasOwnProperty.call(bCfg, 'qris_nmid')) {
        delete bCfg.qris_nmid;
        changed = true;
      }
    } else if (Object.prototype.hasOwnProperty.call(cCfg, 'qris_nmid')) {
      out.qris_nmid = String(cCfg.qris_nmid === null || cCfg.qris_nmid === undefined ? '' : cCfg.qris_nmid).trim();
    }
    ['qris_acquirer', 'qris_static_payload'].forEach((qField) => {
      const hasTop = Object.prototype.hasOwnProperty.call(central, qField);
      const topVal = hasTop ? String(central[qField] === null || central[qField] === undefined ? '' : central[qField]).trim() : '';
      const hasCfg = Object.prototype.hasOwnProperty.call(cCfg, qField);
      const cfgVal = hasCfg ? String(cCfg[qField] === null || cCfg[qField] === undefined ? '' : cCfg[qField]).trim() : '';
      if (hasTop || hasCfg) {
        const resolvedQ = topVal || cfgVal;
        out[qField] = resolvedQ;
        if (resolvedQ) {
          if (bCfg[qField] !== resolvedQ) {
            bCfg[qField] = resolvedQ;
            changed = true;
          }
        } else if (Object.prototype.hasOwnProperty.call(bCfg, qField)) {
          delete bCfg[qField];
          changed = true;
        }
      }
    });
    if (central.status_pkp) {
      out.status_pkp = _normDemoStatusPkpVal(central.status_pkp, 'NON_PKP');
    }
    if (Object.keys(bCfg).length > 0) {
      out.config_json = JSON.stringify(bCfg);
    } else if (changed || Object.keys(cCfg).length > 0) {
      out.config_json = '';
    }
    return out;
  }

  function _sanitizeDemoStoreProfileForRole(prof, role, db) {
    const out = Object.assign({}, defaultProfilUsaha(), prof || {});
    out.qris_nmid = String(out.qris_nmid || '').trim();
    if (!out.qris_nmid && db) {
      const rawSecretNmid = (db._secrets_raw && typeof db._secrets_raw.QRIS_MERCHANT_NMID === 'string')
        ? db._secrets_raw.QRIS_MERCHANT_NMID.trim()
        : ((db.secrets && db.secrets.QRIS_MERCHANT_NMID && String(db.secrets.QRIS_MERCHANT_NMID).indexOf('•') === -1)
          ? String(db.secrets.QRIS_MERCHANT_NMID).trim()
          : '');
      if (rawSecretNmid) out.qris_nmid = rawSecretNmid;
    }
    out.qris_acquirer = String(out.qris_acquirer || '').trim();
    out.qris_static_payload = String(out.qris_static_payload || '').trim();
    if (role === 'Pemilik') return out;
    [
      'ktp_pemilik', 'npwp_pemilik', 'wa_pemilik', 'email_pemilik',
      'file_ktp_url', 'file_ktp_name',
      'file_npwp_pemilik_url', 'file_npwp_pemilik_name',
      'file_buku_rekening_url', 'file_buku_rekening_name'
    ].forEach((k) => { out[k] = ''; });
    if (role !== 'APJ') {
      [
        'bank_nomor_rekening', 'bank_akun_nama', 'bank_cabang',
        'npwp_usaha', 'file_npwp_usaha_url', 'file_nib_url',
        'file_sia_url', 'file_sipa_url',
        'file_sipa_pendamping_1_url', 'file_sipa_pendamping_2_url'
      ].forEach((k) => { out[k] = ''; });
      out.apoteker_pendamping_json = '[]';
      out.apoteker_pendamping = [];
    }
    return out;
  }

  function _demoPinLockCheck(db, lockKey) {
    if (!db._pin_fails || typeof db._pin_fails !== 'object') return { locked: false, fails: 0 };
    const rec = db._pin_fails[lockKey];
    if (!rec) return { locked: false, fails: 0 };
    if (rec.lockedUntil && Number(rec.lockedUntil) > Date.now()) {
      return { locked: true, fails: Number(rec.fails || 5) };
    }
    if (rec.lockedUntil && Number(rec.lockedUntil) <= Date.now()) {
      delete db._pin_fails[lockKey];
    }
    return { locked: false, fails: Number(rec.fails || 0) };
  }

  function _demoRecordPinFail(db, lockKey) {
    if (!db._pin_fails || typeof db._pin_fails !== 'object') db._pin_fails = {};
    const cur = db._pin_fails[lockKey] || { fails: 0, lockedUntil: 0 };
    const nextFails = Number(cur.fails || 0) + 1;
    const lockedUntil = nextFails >= 5 ? (Date.now() + 15 * 60 * 1000) : 0;
    db._pin_fails[lockKey] = { fails: nextFails, lockedUntil };
    return { fails: nextFails, locked: lockedUntil > 0 };
  }

  function _demoResetPinFail(db, lockKey) {
    if (db._pin_fails && lockKey && db._pin_fails[lockKey]) {
      delete db._pin_fails[lockKey];
    }
  }

  function _verifyDemoSupPin(db, pinReq, reqUsername, actorUid, actorBranch, opts) {
    const o = opts || {};
    const pemOnly = Boolean(o.pemOnly);
    const selfOnly = Boolean(o.selfOnly);
    const actorLockKey = 'PIN_UID_' + String(actorUid || 'anon').toLowerCase();
    const reqU = String(reqUsername || '').trim().toLowerCase();
    const tgtLockKey = reqU ? ('PIN_USR_' + reqU) : '';
    if (_demoPinLockCheck(db, actorLockKey).locked || (tgtLockKey && _demoPinLockCheck(db, tgtLockKey).locked)) {
      const errLock = new Error('Otorisasi PIN terkunci 15 menit karena 5x percobaan gagal.');
      errLock.statusCode = 429;
      throw errLock;
    }
    const pinStr = String(pinReq || '').trim();
    if (!pinStr) return null;
    const actorUser = actorUid ? (db.users || []).find((u) => String(u.id_user) === String(actorUid)) : null;
    const sessBr = String(actorBranch || (actorUser && actorUser.cabang_id) || 'ONS-01').trim() || 'ONS-01';
    const allSupvs = (db.users || []).filter((x) => {
      const roleOk = pemOnly ? x.role === 'Pemilik' : (x.role === 'APJ' || x.role === 'Pemilik');
      return roleOk && String(x.status_aktif || 'AKTIF').toUpperCase() === 'AKTIF';
    });
    const cands = allSupvs
      .filter((x) => {
        if (selfOnly && (!actorUid || String(x.id_user || '') !== String(actorUid))) return false;
        if (x.role === 'Pemilik') return true;
        const uBr = String(x.cabang_id || 'ONS-01').trim();
        return !sessBr || sessBr === 'ALL' || !uBr || uBr === 'ALL' || uBr === sessBr;
      })
      .slice()
      .sort((a, b) => (actorUid && String(a.id_user) === String(actorUid) ? 0 : 1) - (actorUid && String(b.id_user) === String(actorUid) ? 0 : 1));
    let match = null;
    if (reqU) {
      match = cands.find((x) => String(x.username || '').toLowerCase() === reqU && pinStr === String(x.pin_code || x.pin || '123456')) || null;
    } else {
      match = cands.find((x) => pinStr === String(x.pin_code || x.pin || '123456'))
        || ((!selfOnly && pinStr === '123456' && !allSupvs.length)
          ? (pemOnly ? { id_user: 'USR-001', nama_lengkap: 'Pemilik Sarana Apotek', role: 'Pemilik' } : { id_user: 'USR-002', nama_lengkap: 'Apoteker Penanggung Jawab', role: 'APJ' })
          : null);
    }
    if (!match) {
      _demoRecordPinFail(db, actorLockKey);
      if (tgtLockKey) _demoRecordPinFail(db, tgtLockKey);
      saveDb(db);
      return null;
    }
    _demoResetPinFail(db, actorLockKey);
    if (tgtLockKey) _demoResetPinFail(db, tgtLockKey);
    return match;
  }

  function _computeDemoKonsinyasiSummary(db, filterPbf, branchFilter) {
    const normBr = String(branchFilter || '').trim();
    const normCabDemo = (val) => String(val || 'ONS-01').trim() || 'ONS-01';
    const matchCab = (rec) => !normBr || normBr === 'ALL' || !rec || normCabDemo(rec.cabang_id) === normBr;
    const fMap = {};
    const cancelledFakNoSet = new Set();
    (db.faktur_pbf || []).filter(matchCab).forEach((f) => {
      const fCab = normCabDemo(f.cabang_id);
      const stBayarFak = String(f.status_bayar || '').toUpperCase();
      const stBarFak = String(f.status_bar || '').toUpperCase();
      if (stBayarFak === 'DIBATALKAN' || stBayarFak === 'BATAL' || stBarFak === 'DIBATALKAN' || stBarFak === 'BATAL') {
        if (f.no_faktur_pbf) cancelledFakNoSet.add(fCab + '|' + String(f.no_faktur_pbf));
        return;
      }
      if (String(f.jenis_penerimaan || '').toUpperCase() === 'KONSINYASI' || stBayarFak === 'KONSINYASI') {
        if (f.no_faktur_pbf) fMap[fCab + '|' + String(f.no_faktur_pbf)] = f;
      }
    });
    const obMap = {};
    (db.master_obat || []).forEach((o) => { obMap[o.id_obat] = o; });
    const trxSt = {};
    (db.penjualan || []).filter(matchCab).forEach((p) => { trxSt[String(p.id_transaksi)] = String(p.status_trx || 'LUNAS').toUpperCase(); });
    const soldByB = {};
    (db.detail_penjualan || []).forEach((dt) => {
      if (!Object.prototype.hasOwnProperty.call(trxSt, String(dt.id_transaksi))) return;
      if (trxSt[String(dt.id_transaksi)] === 'RETUR' || trxSt[String(dt.id_transaksi)] === 'VOID' || trxSt[String(dt.id_transaksi)] === 'BATAL_RETUR') return;
      const nq = Math.max(0, Number(dt.qty || 0) - Number(dt.qty_retur || 0));
      if (nq > 0 && dt.id_batch) soldByB[String(dt.id_batch)] = (soldByB[String(dt.id_batch)] || 0) + nq;
    });
    const inByB = {};
    const retSupByB = {};
    const transferOutByB = {};
    (db.mutasi_stok || []).filter(matchCab).forEach((m) => {
      if (!m.id_batch) return;
      const jt = String(m.jenis_mutasi || '').toUpperCase();
      if (jt === 'KONSINYASI_MASUK' || jt === 'PEMBELIAN_PBF' || jt === 'TRANSFER_MASUK_CABANG') inByB[String(m.id_batch)] = (inByB[String(m.id_batch)] || 0) + Math.max(0, Number(m.qty_ubah || 0));
      else if (jt === 'KONSINYASI_RETUR' || jt === 'RETUR_PBF') retSupByB[String(m.id_batch)] = (retSupByB[String(m.id_batch)] || 0) + Math.abs(Number(m.qty_ubah || 0));
      else if (jt === 'TRANSFER_KELUAR_CABANG') transferOutByB[String(m.id_batch)] = (transferOutByB[String(m.id_batch)] || 0) + Math.abs(Number(m.qty_ubah || 0));
      else if (jt === 'TRANSFER_BATAL_CABANG') transferOutByB[String(m.id_batch)] = Math.max(0, (transferOutByB[String(m.id_batch)] || 0) - Math.max(0, Number(m.qty_ubah || 0)));
    });
    const settlements = (Array.isArray(db.konsinyasi_settlement) ? db.konsinyasi_settlement : []).filter(matchCab);
    const settledByB = {};
    settlements.forEach((s) => {
      if (String(s.status_settlement || '').toUpperCase() === 'BATAL') return;
      try {
        const arr = JSON.parse(s.detail_json || '[]');
        if (Array.isArray(arr)) arr.forEach((ln) => { if (ln && ln.id_batch) settledByB[String(ln.id_batch)] = (settledByB[String(ln.id_batch)] || 0) + Math.max(0, Number(ln.qty || 0)); });
      } catch (e) {}
    });
    const items = [];
    let totalTerjual = 0, totalSisa = 0, totalTagihan = 0, totalPaid = 0;
    (db.stok_batch || []).filter(matchCab).forEach((b) => {
      const bCab = normCabDemo(b.cabang_id);
      const stB = String(b.status_batch || 'AKTIF').toUpperCase();
      if (stB === 'DIBATALKAN' || stB === 'BATAL') return;
      if (b.no_faktur_pbf && cancelledFakNoSet.has(bCab + '|' + String(b.no_faktur_pbf))) return;
      const compFak = b.no_faktur_pbf ? fMap[bCab + '|' + String(b.no_faktur_pbf)] : null;
      const isK = String(b.is_konsinyasi || '').toUpperCase() === 'YA' || !!compFak;
      if (!isK) return;
      const pbfName = String(b.id_pbf || (compFak && compFak.id_pbf) || 'Supplier Konsinyasi');
      if (filterPbf && pbfName !== filterPbf) return;
      const ob = obMap[b.id_obat] || {};
      const qs = Math.max(0, Number(b.qty_sisa || 0));
      const qk = Math.max(0, Number(b.qty_karantina || 0));
      const qt = Math.max(0, Number(soldByB[String(b.id_batch)] || 0));
      const qr = Math.max(0, Number(retSupByB[String(b.id_batch)] || 0));
      const qtk = Math.max(0, Number(transferOutByB[String(b.id_batch)] || 0));
      const qa = Math.max(qs + qk + qt + qr + qtk, Number(inByB[String(b.id_batch)] || 0), Number(b.qty_awal || 0));
      const qd = Math.min(qt, Math.max(0, Number(settledByB[String(b.id_batch)] || 0)));
      const qb = Math.max(0, qt - qd);
      const hpp = Math.max(0, _firstDemoPresentNum([b.hpp_beli, b.hpp_batch, ob.hpp_avg], 0));
      totalTerjual += qt;
      totalSisa += qs;
      totalTagihan += qb * hpp;
      totalPaid += qd * hpp;
      items.push({
        id_batch: b.id_batch, cabang_id: b.cabang_id || 'ONS-01', id_obat: b.id_obat, nama_dagang: ob.nama_dagang || b.id_obat,
        satuan_dasar: ob.satuan_dasar || 'Unit', no_batch: b.no_batch || '', tgl_kadaluarsa: b.tgl_kadaluarsa || '',
        no_faktur_pbf: b.no_faktur_pbf || '', id_pbf: pbfName, qty_awal: qa, qty_terjual: qt,
        qty_retur_supplier: qr, qty_transfer_keluar: qtk, qty_karantina: qk, qty_sisa: qs, qty_disettle: qd, qty_belum_bayar: qb, hpp_beli: hpp,
        tagihan_belum_bayar: qb * hpp, nilai_sudah_dibayar: qd * hpp, status_batch: b.status_batch || 'AKTIF'
      });
    });
    return {
      items,
      settlements: settlements.slice().reverse(),
      totals: { qty_terjual: totalTerjual, qty_sisa: totalSisa, tagihan_belum_bayar: totalTagihan, sudah_dibayar: totalPaid }
    };
  }

  function _computeBranchCompareDemo(db, idObat) {
    const todayWitaCmp = _todayWitaDemo();
    const brSet = new Set(['ONS-01']);
    (db.mutasi_cabang || []).forEach((t) => {
      if (t.cabang_asal) brSet.add(t.cabang_asal);
      if (t.cabang_tujuan) brSet.add(t.cabang_tujuan);
    });
    const mapByObat = {};
    (db.stok_batch || []).forEach((b) => {
      if (String(b.status_batch || 'AKTIF') !== 'AKTIF' || Number(b.qty_sisa || 0) <= 0) return;
      if (String(b.tgl_kadaluarsa || '9999-12-31').slice(0, 10) < todayWitaCmp) return;
      const br = b.cabang_id || 'ONS-01';
      brSet.add(br);
      if (idObat && b.id_obat !== idObat) return;
      if (!mapByObat[b.id_obat]) mapByObat[b.id_obat] = {};
      mapByObat[b.id_obat][br] = (mapByObat[b.id_obat][br] || 0) + Number(b.qty_sisa || 0);
    });
    const branchList = Array.from(brSet).sort();
    const target = idObat ? (db.master_obat || []).filter((o) => o.id_obat === idObat) : (db.master_obat || []);
    const items = target.map((o) => {
      const perCb = {};
      let tot = 0;
      branchList.forEach((br) => {
        const q = (mapByObat[o.id_obat] && mapByObat[o.id_obat][br]) || 0;
        perCb[br] = q;
        tot += q;
      });
      return { id_obat: o.id_obat, nama_dagang: o.nama_dagang, satuan_dasar: o.satuan_dasar || 'Unit', stok_per_cabang: perCb, total_semua_cabang: tot };
    });
    return { branches: branchList, items };
  }

  function _resolveDemoFaktor(obat, it) {
    const reqF = Number((it && it.faktor_konversi) || 1);
    if (!obat || !isFinite(reqF) || reqF <= 1) return 1;
    const allowed = [1];
    const r2 = Number(obat.rasio_2 || obat.rasio_sedang || obat.isi_per_strip || 0);
    const r3 = Number(obat.rasio_3 || obat.rasio_besar || 0);
    if (isFinite(r2) && r2 > 1) allowed.push(r2);
    if (isFinite(r3) && r3 > 1) allowed.push(r3);
    return allowed.indexOf(reqF) !== -1 ? reqF : 1;
  }

  function _resolveDemoCheckoutItemPricing(obat, it, tierHarga) {
    const reqSatuan = String((it && it.satuan) || (obat && (obat.satuan_dasar || obat.satuan_1)) || '').trim().toLowerCase();
    const r2 = Number((obat && (obat.rasio_2 || obat.rasio_sedang || obat.isi_per_strip)) || 0);
    const r3 = Number((obat && (obat.rasio_3 || obat.rasio_besar)) || 0);
    const s2 = String((obat && (obat.satuan_sedang || obat.satuan_2)) || '').trim().toLowerCase();
    const s3 = String((obat && (obat.satuan_besar || obat.satuan_3)) || '').trim().toLowerCase();
    const hasExplicitSatuan = Boolean(it && it.satuan !== undefined && it.satuan !== null && String(it.satuan).trim() !== '');
    let konversi = 1;
    if (obat && s3 && reqSatuan === s3 && r3 > 1) konversi = r3;
    else if (obat && s2 && reqSatuan === s2 && r2 > 1) konversi = r2;
    else if (!hasExplicitSatuan) konversi = _resolveDemoFaktor(obat, it);

    const rawQtyInPrc = Number((it && it.qty !== undefined) ? it.qty : 1);
    const qtyOrder = (Number.isFinite(rawQtyInPrc) && rawQtyInPrc > 0) ? rawQtyInPrc : 1;
    const qtyNeededBase = qtyOrder * konversi;
    const base1 = Number((obat && (obat.harga_jual_1 !== undefined && obat.harga_jual_1 !== '' && Number(obat.harga_jual_1) > 0 ? obat.harga_jual_1 : obat.harga_umum)) || 0);
    let serverBaseUnitPrice = base1;
    let appliedTier = 'UMUM';
    if (tierHarga === 'FASKES' && Number((obat && obat.harga_faskes) || 0) > 0) {
      serverBaseUnitPrice = Number(obat.harga_faskes);
      appliedTier = 'FASKES';
    } else if (tierHarga === 'GROSIR' && Number((obat && obat.harga_grosir) || 0) > 0 && qtyNeededBase >= Math.max(1, Number((obat && obat.min_qty_grosir) || 1))) {
      serverBaseUnitPrice = Number(obat.harga_grosir);
      appliedTier = 'GROSIR';
    } else if (tierHarga === 'MEMBER' && Number((obat && obat.harga_member) || 0) > 0) {
      serverBaseUnitPrice = Number(obat.harga_member);
      appliedTier = 'MEMBER';
    }

    let serverPackPrice = serverBaseUnitPrice * konversi;
    const h3 = Number((obat && (obat.harga_jual_3 || obat.harga_besar || obat.harga_box)) || 0);
    const h2 = Number((obat && (obat.harga_jual_2 || obat.harga_sedang || obat.harga_strip)) || 0);
    if (r3 > 1 && konversi === r3 && h3 > 0) {
      serverPackPrice = appliedTier === 'UMUM' ? h3 : Math.min(h3, serverBaseUnitPrice * konversi);
    } else if (r2 > 1 && konversi === r2 && h2 > 0) {
      serverPackPrice = appliedTier === 'UMUM' ? h2 : Math.min(h2, serverBaseUnitPrice * konversi);
    }

    const hasClientPrice = it && it.harga_jual !== undefined && it.harga_jual !== null && String(it.harga_jual).trim() !== '';
    const clientPackPrice = hasClientPrice ? Number(it.harga_jual) : NaN;
    let effectivePackPrice = serverPackPrice;
    let customBelowMaster = false;
    if (hasClientPrice && Number.isFinite(clientPackPrice) && clientPackPrice >= 0 && Math.abs(clientPackPrice - serverPackPrice) > 1) {
      if (clientPackPrice < serverPackPrice) customBelowMaster = true;
      effectivePackPrice = clientPackPrice;
    }
    return {
      faktor: konversi,
      serverPackPrice,
      effectivePackPrice,
      unitSell: effectivePackPrice / konversi,
      customBelowMaster
    };
  }

  function _estimateCheckoutHppDemo(db, itemsReq, branchId, allowNegativeStock, tierHarga) {
    const defBrEst = _demoDefBranch();
    const targetBrEst = String(branchId || defBrEst).trim() || defBrEst;
    const cutTmp = {};
    const virtUsedTmp = {};
    let estHpp = 0;
    let estBruto = 0;
    let hasCustomBelowMaster = false;
    (itemsReq || []).forEach((it) => {
      const obat = (db.master_obat || []).find((o) => o.id_obat === it.id_obat) || {};
      const priced = _resolveDemoCheckoutItemPricing(obat, it, tierHarga || 'UMUM');
      if (priced.customBelowMaster) hasCustomBelowMaster = true;
      const faktor = priced.faktor;
      const qtyNeededBase = Math.round(Number((Number(it.qty || 1) * faktor).toFixed(4)));
      let rem = qtyNeededBase;
      const expectedItemBruto = Math.round(qtyNeededBase * priced.unitSell);
      let allocBruto = 0;
      let hasAnyBatchHere = false;
      const todayWitaEst = _todayWitaDemo();
      const avail = (db.stok_batch || [])
        .filter((b) => {
          const bCab = String((b && b.cabang_id) || defBrEst).trim() || defBrEst;
          if (bCab !== targetBrEst || b.id_obat !== it.id_obat) return false;
          hasAnyBatchHere = true;
          return String(b.status_batch || 'AKTIF') === 'AKTIF' && Number(b.qty_sisa || 0) > 0 && (_normalizeDateIsoDemo(b.tgl_kadaluarsa) || '9999-12-31') >= todayWitaEst;
        })
        .sort((a, b) => (_normalizeDateIsoDemo(a.tgl_kadaluarsa) || '9999-12-31').localeCompare(_normalizeDateIsoDemo(b.tgl_kadaluarsa) || '9999-12-31'));
      const unitSell = priced.unitSell;
      avail.forEach((b) => {
        if (rem <= 0) return;
        const free = Number(b.qty_sisa || 0) - Number(cutTmp[b.id_batch] || 0);
        if (free <= 0) return;
        const cut = Math.min(rem, free);
        cutTmp[b.id_batch] = Number(cutTmp[b.id_batch] || 0) + cut;
        rem -= cut;
        estHpp += cut * Math.max(0, _firstDemoPresentNum([b.hpp_beli, b.hpp_batch, obat.hpp_avg, obat.hpp_terakhir], 0));
        const rowBr = (rem === 0) ? Math.max(0, expectedItemBruto - allocBruto) : Math.round(cut * unitSell);
        allocBruto += rowBr;
        estBruto += rowBr;
      });
      const mStokEst = Number(obat.stok !== undefined ? obat.stok : (obat.stok_akhir !== undefined ? obat.stok_akhir : (obat.stok_total || 0)));
      if (rem > 0 && !hasAnyBatchHere && targetBrEst === defBrEst && mStokEst > 0) {
        const freeVirt = Math.max(0, mStokEst - Number(virtUsedTmp[it.id_obat] || 0));
        const cutVirt = Math.min(rem, freeVirt);
        if (cutVirt > 0) {
          virtUsedTmp[it.id_obat] = Number(virtUsedTmp[it.id_obat] || 0) + cutVirt;
          rem -= cutVirt;
          estHpp += cutVirt * Math.max(0, _firstDemoPresentNum([obat.hpp_avg, obat.hpp_terakhir], 0));
          const rowBrVirt = (rem === 0) ? Math.max(0, expectedItemBruto - allocBruto) : Math.round(cutVirt * unitSell);
          allocBruto += rowBrVirt;
          estBruto += rowBrVirt;
        }
      }
      if (rem > 0 && allowNegativeStock) {
        estHpp += rem * Math.max(0, _firstDemoPresentNum([obat.hpp_avg, obat.hpp_terakhir], 0));
        estBruto += Math.max(0, expectedItemBruto - allocBruto);
      }
    });
    return { estHpp, estBruto, hasCustomBelowMaster };
  }

  function _computeSmartDefectaDemo(db, branchId, role) {
    const todayWitaDef = _todayWitaDemo();
    const cut30 = _addDaysWitaDemo(-30);
    const defBrDef = _demoDefBranch();
    const targetBrDef = String(branchId || '').trim();
    const isAllBr = !targetBrDef || targetBrDef.toUpperCase() === 'ALL';
    const stokMap = {};
    (db.stok_batch || []).forEach((b) => {
      const bCab = String((b && b.cabang_id) || defBrDef).trim() || defBrDef;
      const bEd = _normalizeDateIsoDemo(b && b.tgl_kadaluarsa) || '9999-12-31';
      if ((isAllBr || bCab === targetBrDef) && String((b && b.status_batch) || 'AKTIF') === 'AKTIF' && bEd >= todayWitaDef) {
        stokMap[b.id_obat] = (stokMap[b.id_obat] || 0) + Number(b.qty_sisa || 0);
      }
    });
    const trx30 = {};
    (db.penjualan || []).forEach((p) => {
      const pCab = String((p && p.cabang_id) || defBrDef).trim() || defBrDef;
      if ((isAllBr || pCab === targetBrDef) && !['RETUR', 'BATAL_RETUR', 'VOID'].includes(String((p && p.status_trx) || '').toUpperCase()) && _witaYmdFromValDemo(p.tanggal) >= cut30) {
        if (p.id_transaksi) trx30[p.id_transaksi] = true;
        if (p.no_invoice) trx30[p.no_invoice] = true;
      }
    });
    const sold30 = {};
    (db.detail_penjualan || []).forEach((dt) => {
      if (trx30[dt.id_transaksi] || trx30[dt.no_invoice]) {
        const netQ = Math.max(0, Number(dt.qty || 0) - Number(dt.qty_retur || 0));
        if (netQ > 0) sold30[dt.id_obat] = (sold30[dt.id_obat] || 0) + netQ;
      }
    });
    const pbfLead = {};
    (db.supplier_pbf || []).forEach((p) => { if (p.nama_pbf) pbfLead[String(p.nama_pbf).toLowerCase()] = Number(p.lead_time_hari || 2); });
    const items = [];
    (db.master_obat || []).forEach((o) => {
      if (String(o.status_aktif || 'AKTIF') !== 'AKTIF') return;
      const s = stokMap[o.id_obat] || 0;
      const rawMin = (o.stok_min !== undefined && o.stok_min !== null && o.stok_min !== '')
        ? o.stok_min
        : ((o.stok_minimum !== undefined && o.stok_minimum !== null && o.stok_minimum !== '') ? o.stok_minimum : null);
      const minNum = rawMin !== null ? Number(rawMin) : NaN;
      const hasMin = Number.isFinite(minNum) && minNum > 0;
      const min = hasMin ? minNum : 0;
      const rawMax = (o.stok_max !== undefined && o.stok_max !== null && o.stok_max !== '') ? o.stok_max : null;
      const maxNum = rawMax !== null ? Number(rawMax) : NaN;
      const hasMax = Number.isFinite(maxNum) && maxNum > 0;
      const max = hasMax ? maxNum : 0;
      const qty30 = sold30[o.id_obat] || 0;
      const avgHarian = Math.round((qty30 > 0 ? qty30 / 30 : (hasMin ? Math.max(0.2, min / 14) : 0)) * 100) / 100;
      const leadTime = pbfLead[String(o.pbf_utama || '').toLowerCase()] || 2;
      const rop = avgHarian > 0 ? Math.ceil(avgHarian * (leadTime + 3)) : 0;
      const dos = avgHarian > 0 ? Math.round(s / avgHarian) : 999;
      const target30d = avgHarian > 0 ? Math.ceil(avgHarian * (30 + leadTime)) : 0;
      const smartQty = Math.max(1, Math.max(max, target30d) - s);
      if (s <= 0 || (hasMin && s <= min) || (rop > 0 && s <= rop)) {
        items.push({
          id_obat: o.id_obat, nama_dagang: o.nama_dagang, zat_aktif: o.zat_aktif, golongan_bpom: o.golongan_bpom || 'BEBAS',
          stok_saat_ini: s, stok_min: hasMin ? min : '', reorder_point: rop, terjual_30_hari: qty30, avg_harian: avgHarian,
          lead_time_hari: leadTime, days_of_stock: dos, rekomendasi_order: smartQty,
          satuan_dasar: o.satuan_dasar, hpp_terakhir: (role && role !== 'Pemilik' && role !== 'APJ') ? undefined : Math.max(0, _firstDemoPresentNum([o.hpp_terakhir, o.hpp_avg], 0)), pbf_utama: o.pbf_utama || 'PBF Reguler'
        });
      }
    });
    return { items };
  }

  const _DEMO_SHARED_KV_POLICY = {
    cash_drawer_tx:     { read: ['Pemilik', 'APJ', 'Kasir'], write: ['Pemilik', 'APJ', 'Kasir'], limit: 150, idKey: 'id' },
    lost_sales:         { read: ['Pemilik', 'APJ', 'Kasir'], write: ['Pemilik', 'APJ', 'Kasir'], limit: 100, idKey: '' },
    purchase_plans:     { read: ['Pemilik', 'APJ', 'Kasir'], write: ['Pemilik', 'APJ'], limit: 200, idKey: 'id_plan' },
    kas_accounts:       { read: ['Pemilik', 'APJ'], write: ['Pemilik'], limit: 30, idKey: 'id_akun' },
    manual_utang:       { read: ['Pemilik', 'APJ'], write: ['Pemilik', 'APJ'], limit: 150, idKey: 'id_utang' },
    manual_piutang:     { read: ['Pemilik', 'APJ'], write: ['Pemilik', 'APJ'], limit: 150, idKey: 'id_piutang' },
    ttf_piutang:        { read: ['Pemilik', 'APJ'], write: ['Pemilik', 'APJ'], limit: 150, idKey: 'id_ttf' },
    buku_kas_pajak:     { read: ['Pemilik', 'APJ'], write: ['Pemilik', 'APJ'], limit: 150, idKey: 'id' },
    jadwal_kerja:       { read: ['Pemilik', 'APJ', 'Kasir'], write: ['Pemilik', 'APJ'], limit: 60, idKey: 'id_jadwal' },
    presensi_logs:      { read: ['Pemilik', 'APJ', 'Kasir'], write: ['Pemilik', 'APJ', 'Kasir'], limit: 150, idKey: 'id_presensi' },
    payroll_config:     { read: ['Pemilik', 'APJ'], write: ['Pemilik'], isObject: true, limit: 1 },
    tele_refill:        { read: ['Pemilik', 'APJ', 'Kasir'], write: ['Pemilik', 'APJ', 'Kasir'], limit: 200, idKey: 'id' },
    internal_transfers: { read: ['Pemilik', 'APJ', 'Kasir'], write: ['Pemilik', 'APJ', 'Kasir'], limit: 150, idKey: 'id' },
    opname_hist:        { read: ['Pemilik', 'APJ'], write: ['Pemilik', 'APJ'], limit: 100, idKey: 'id' },
    sp_preview_config:  { read: ['Pemilik', 'APJ', 'Kasir'], write: ['Pemilik', 'APJ'], isObject: true, limit: 1 },
    extra_master_meta:  { read: ['Pemilik', 'APJ', 'Kasir'], write: ['Pemilik', 'APJ'], isObject: true, limit: 1 },
    custom_units_meta:  { read: ['Pemilik', 'APJ', 'Kasir'], write: ['Pemilik', 'APJ'], isObject: true, limit: 1 },
    adj_meta:           { read: ['Pemilik', 'APJ', 'Kasir'], write: ['Pemilik', 'APJ', 'Kasir'], isObject: true, limit: 1 }
  };

  function _getDemoExtraMasterAllowedBuckets(db, role, userId, tokenPayload) {
    if (role === 'Pemilik' || role === 'APJ') {
      return ['ONS_PELANGGAN_EXTRA_V1', 'ONS_DOKTER_EXTRA_V1', 'ONS_SUPPLIER_EXTRA_V1', 'ONS_JADWAL_META_V1'];
    }
    const meta = _resolveDemoPermsMeta(db, role, userId, tokenPayload);
    const uPerms = Array.isArray(meta.perms) ? meta.perms : [];
    if (uPerms.includes('*')) {
      return ['ONS_PELANGGAN_EXTRA_V1', 'ONS_DOKTER_EXTRA_V1', 'ONS_SUPPLIER_EXTRA_V1', 'ONS_JADWAL_META_V1'];
    }
    const isDefaultKasir = (meta.source === 'default' && role === 'Kasir');
    const hasAny = (arr) => arr.some((p) => uPerms.indexOf(p) !== -1);
    const allowed = [];
    if (isDefaultKasir || hasAny(['pos', 'pos:kasir', 'pos:riwayat', 'kontak:pelanggan', 'kontak', 'obat:pelanggan'])) {
      allowed.push('ONS_PELANGGAN_EXTRA_V1');
    }
    if (hasAny(['obat:dokter', 'kontak:dokter', 'obat'])) {
      allowed.push('ONS_DOKTER_EXTRA_V1');
    }
    if (hasAny(['obat:supplier', 'kontak:supplier', 'faktur:pbf', 'faktur', 'obat'])) {
      allowed.push('ONS_SUPPLIER_EXTRA_V1');
    }
    if (hasAny(['users:jadwal', 'users'])) {
      allowed.push('ONS_JADWAL_META_V1');
    }
    return allowed;
  }

  function _hasDemoSharedKvDelegatedPerm(db, kvKey, role, userId, tokenPayload) {
    if (!kvKey || kvKey === 'kas_accounts' || kvKey === 'payroll_config') return false;
    if (!userId && !tokenPayload) return false;
    if (kvKey === 'extra_master_meta') {
      return _getDemoExtraMasterAllowedBuckets(db, role, userId, tokenPayload).length > 0;
    }
    const uPerms = _resolveDemoEffectivePerms(db, role, userId, tokenPayload);
    if (!Array.isArray(uPerms) || !uPerms.length) return false;
    if (uPerms.includes('*')) return true;
    const hasAny = (arr) => arr.some((p) => uPerms.indexOf(p) !== -1);
    if (kvKey === 'opname_hist') return hasAny(['gudang:opname', 'gudang:penyesuaian']);
    if (kvKey === 'purchase_plans') return hasAny(['faktur:rencana', 'defecta:order', 'defecta', 'faktur']);
    if (kvKey === 'sp_preview_config') return hasAny(['faktur:sp', 'defecta:sp', 'faktur']);
    if (kvKey === 'custom_units_meta') return hasAny(['obat:obat', 'obat']);
    if (kvKey === 'manual_utang') return hasAny(['finance:hutang', 'finance']);
    if (kvKey === 'manual_piutang' || kvKey === 'ttf_piutang') return hasAny(['finance:piutang', 'finance']);
    if (kvKey === 'buku_kas_pajak') return hasAny(['finance:pajak', 'finance']);
    if (kvKey === 'jadwal_kerja') return hasAny(['users:jadwal', 'users']);
    if (kvKey === 'tele_refill') {
      return uPerms.some((p) => {
        const s = String(p || '');
        return s === 'crm-wa' || s.indexOf('crm-wa:') === 0;
      });
    }
    return false;
  }

  function _filterDemoSharedSync(db, role, userId, tokenPayload, branchScope) {
    const defBr = _demoDefBranch();
    const scopeStr = String(branchScope || defBr).trim();
    const isAllScope = scopeStr.toUpperCase() === 'ALL';
    const bucketEntries = isAllScope
      ? [{ br: defBr, src: _getDemoSharedBucket(db, defBr, false) }].concat(
        (db.shared_sync_branches && typeof db.shared_sync_branches === 'object')
          ? Object.keys(db.shared_sync_branches).filter((b) => b !== defBr).map((b) => ({ br: String(b || defBr).trim() || defBr, src: db.shared_sync_branches[b] }))
          : []
      )
      : [{ br: scopeStr || defBr, src: _getDemoSharedBucket(db, scopeStr, false) }];
    const out = {};
    const seenArrIds = {};
    const extraMetaByBrD = {};
    const extraMetaOrderD = [];
    let spBestTsD = -1;
    let spBestIsDefD = false;
    bucketEntries.forEach((entry) => {
      const entryBr = entry.br;
      const src = entry.src;
      if (!src || typeof src !== 'object') return;
      Object.keys(src).forEach((k) => {
        const pol = _DEMO_SHARED_KV_POLICY[k];
        if (!pol) return;
        const canRead = pol.read.includes(role) || _hasDemoSharedKvDelegatedPerm(db, k, role, userId, tokenPayload);
        if (!canRead) return;
        const tagDemoBranchItem = (it) => {
          if (it && typeof it === 'object' && !Array.isArray(it) && !String(it.cabang_id || '').trim()) {
            return Object.assign({}, it, { cabang_id: entryBr });
          }
          return it;
        };
        if (Array.isArray(src[k])) {
          if (!isAllScope) {
            out[k] = src[k].map(tagDemoBranchItem);
          } else {
            if (!Array.isArray(out[k])) out[k] = [];
            if (!seenArrIds[k]) seenArrIds[k] = new Set();
            const idKey = pol.idKey || '';
            src[k].forEach((item) => {
              const taggedDemo = tagDemoBranchItem(item);
              const itemBr = (taggedDemo && typeof taggedDemo === 'object' && !Array.isArray(taggedDemo) && taggedDemo.cabang_id)
                ? String(taggedDemo.cabang_id).trim()
                : entryBr;
              const rawIdD = (idKey && taggedDemo && taggedDemo[idKey] !== undefined && taggedDemo[idKey] !== null && String(taggedDemo[idKey]) !== '')
                ? taggedDemo[idKey]
                : ((k === 'presensi_logs' && taggedDemo && taggedDemo.id !== undefined && taggedDemo.id !== null && String(taggedDemo.id) !== '') ? taggedDemo.id : '');
              const hasExplicitItemCab = Boolean(item && typeof item === 'object' && !Array.isArray(item) && String(item.cabang_id || '').trim());
              const isSharedPresensiAliasDemo = Boolean(k === 'presensi_logs' && !(taggedDemo && taggedDemo[idKey] !== undefined && taggedDemo[idKey] !== null && String(taggedDemo[idKey]) !== '') && !hasExplicitItemCab);
              const dedupKey = rawIdD !== ''
                ? (isSharedPresensiAliasDemo ? String(rawIdD) : (itemBr + '|' + String(rawIdD)))
                : (itemBr + '|' + JSON.stringify(taggedDemo));
              if (!seenArrIds[k].has(dedupKey)) {
                seenArrIds[k].add(dedupKey);
                out[k].push(taggedDemo);
              }
            });
          }
          if (role !== 'Pemilik' && role !== 'APJ' && k === 'purchase_plans' && Array.isArray(out[k])) {
            out[k] = out[k].map((plan) => {
              if (!plan || typeof plan !== 'object') return plan;
              const cp = Object.assign({}, plan);
              ['harga_beli', 'hpp', 'hpp_terakhir', 'hpp_avg', 'estimasi_total', 'subtotal'].forEach((ck) => delete cp[ck]);
              return cp;
            });
          }
        } else if (pol.isObject && src[k] && typeof src[k] === 'object') {
          if (isAllScope && k === 'extra_master_meta') {
            if (!Object.prototype.hasOwnProperty.call(extraMetaByBrD, entryBr)) {
              extraMetaOrderD.push(entryBr);
            }
            extraMetaByBrD[entryBr] = src[k];
          } else if (isAllScope && k === 'sp_preview_config') {
            const byBrKeySp = k + '_by_branch';
            if (!out[byBrKeySp] || typeof out[byBrKeySp] !== 'object') out[byBrKeySp] = {};
            out[byBrKeySp][entryBr] = Object.assign({}, src[k]);
            const rawSpTsStr = db._shared_kv_ts && db._shared_kv_ts[entryBr] && db._shared_kv_ts[entryBr].sp_preview_config;
            const rowTsSpD = (typeof rawSpTsStr === 'number' ? rawSpTsStr : Date.parse(String(rawSpTsStr || ''))) || 0;
            const isDefSpD = entryBr === defBr;
            if (!Object.prototype.hasOwnProperty.call(out, k) || rowTsSpD > spBestTsD || (rowTsSpD === spBestTsD && isDefSpD && !spBestIsDefD)) {
              spBestTsD = rowTsSpD;
              spBestIsDefD = isDefSpD;
              out[k] = Object.assign({}, src[k]);
            }
          } else if (isAllScope) {
            const byBrKey = k + '_by_branch';
            if (!out[byBrKey] || typeof out[byBrKey] !== 'object') out[byBrKey] = {};
            out[byBrKey][entryBr] = Object.assign({}, src[k]);
            const existingObjD = (out[k] && typeof out[k] === 'object') ? out[k] : {};
            if (entryBr === defBr) {
              out[k] = Object.assign({}, existingObjD, src[k]);
            } else {
              const mergedNonOvrD = Object.assign({}, existingObjD);
              Object.keys(src[k]).forEach((pk) => {
                if (!Object.prototype.hasOwnProperty.call(mergedNonOvrD, pk)) {
                  mergedNonOvrD[pk] = src[k][pk];
                }
              });
              out[k] = mergedNonOvrD;
            }
          } else {
            out[k] = Object.assign({}, src[k]);
          }
        }
      });
    });
    if (isAllScope && extraMetaOrderD.length) {
      const orderedExtraBrsD = extraMetaOrderD.filter((b) => b !== defBr);
      if (Object.prototype.hasOwnProperty.call(extraMetaByBrD, defBr)) {
        orderedExtraBrsD.push(defBr);
      }
      const mergedExtraAllD = {};
      orderedExtraBrsD.forEach((bKey) => {
        const srcExtraB = extraMetaByBrD[bKey];
        Object.keys(srcExtraB).forEach((bk) => {
          const v = srcExtraB[bk];
          if (v && typeof v === 'object' && !Array.isArray(v) && mergedExtraAllD[bk] && typeof mergedExtraAllD[bk] === 'object' && !Array.isArray(mergedExtraAllD[bk])) {
            mergedExtraAllD[bk] = Object.assign({}, mergedExtraAllD[bk], v);
          } else {
            mergedExtraAllD[bk] = v;
          }
        });
      });
      out.extra_master_meta = mergedExtraAllD;
    }
    if (!isAllScope && (scopeStr || defBr) !== defBr && (!out.sp_preview_config || (typeof out.sp_preview_config === 'object' && !Array.isArray(out.sp_preview_config) && Object.keys(out.sp_preview_config).length === 0))) {
      const spPolDef = _DEMO_SHARED_KV_POLICY.sp_preview_config;
      const canReadSpDef = spPolDef && (spPolDef.read.includes(role) || _hasDemoSharedKvDelegatedPerm(db, 'sp_preview_config', role, userId, tokenPayload));
      const defBucketSp = canReadSpDef ? _getDemoSharedBucket(db, defBr, false) : null;
      if (defBucketSp && defBucketSp.sp_preview_config && typeof defBucketSp.sp_preview_config === 'object' && !Array.isArray(defBucketSp.sp_preview_config) && Object.keys(defBucketSp.sp_preview_config).length > 0) {
        out.sp_preview_config = Object.assign({}, defBucketSp.sp_preview_config);
      }
    }
    return out;
  }

  function _isDemoInactiveSaleStatus(st) {
    return ['RETUR', 'VOID', 'BATAL_RETUR'].indexOf(String(st || '').toUpperCase().trim()) !== -1;
  }

  function _resolveDemoCashAccountTag(metodeStr) {
    const m = String(metodeStr || 'TUNAI').toUpperCase();
    if (/BRANKAS|KAS[\s_-]*UTAMA|KAS[\s_-]*02|VAULT/.test(m)) return 'KAS-02';
    if (/QRIS|E-?WALLET|WALLET|GOPAY|OVO|DANA|SHOPEE/.test(m)) return 'WALLET-01';
    if (/TRANSFER|BANK|EDC|BCA|MANDIRI|BNI|BRI|GIRO|DEBIT|KREDIT|NON[\s_-]*TUNAI|CEK|VIRTUAL/.test(m)) return 'BANK-01';
    return 'KAS-01';
  }

  const _DEMO_NON_CASH_OR_VAULT_RE = /TRANSFER|QRIS|BANK|EDC|WALLET|E-?WALLET|GOPAY|OVO|DANA|SHOPEE|GIRO|DEBIT|KREDIT|CEK|VIRTUAL|NON[\s_-]*TUNAI|BRANKAS|VAULT|KAS[\s_-]*UTAMA|KAS[\s_-]*02|BANK[\s_-]*01|WALLET[\s_-]*01/;

  function _normDemoPiutangRefundChannel(rawMet) {
    const m = String(rawMet || '').trim().toUpperCase();
    if (!m) return '';
    if (_isDemoCashDrawerMethodName(m) || m === 'KAS-01') return 'TUNAI';
    const tag = _resolveDemoCashAccountTag(m);
    if (tag === 'WALLET-01') return 'QRIS';
    if (tag === 'BANK-01') return 'TRANSFER';
    if (tag === 'KAS-02') return 'BRANKAS';
    return '';
  }

  function _allocateDemoPiutangRefundParts(db, trx, retBranch, nominalReversal, reqMetodeRefund, piutangIdSet, paidBeforeSum) {
    const explicitCh = _normDemoPiutangRefundChannel(reqMetodeRefund);
    if (explicitCh === 'TUNAI' || explicitCh === 'QRIS' || explicitCh === 'TRANSFER') {
      return [{ metode: explicitCh, nominal: nominalReversal }];
    }
    const collected = { TUNAI: 0, QRIS: 0, TRANSFER: 0, BRANKAS: 0 };
    const priorRefunds = { TUNAI: 0, QRIS: 0, TRANSFER: 0, BRANKAS: 0 };
    let recordedMasuk = 0;
    let hasDpJrn = false;
    const noInvStr = String((trx && trx.no_invoice) || '').trim();
    const idSet = piutangIdSet || {};
    (db.jurnal_keuangan || []).forEach((j) => {
      if ((String((j && j.cabang_id) || 'ONS-01').trim() || 'ONS-01') !== retBranch) return;
      const rawRef = String((j && j.referensi_id) || '');
      const baseRef = rawRef.replace(/\s*\[AKUN:[^\]]+\]/gi, '').trim();
      if (!baseRef || ((noInvStr && baseRef !== noInvStr) && !idSet[baseRef])) return;
      const nom = Math.max(0, Number((j && j.nominal) || 0));
      if (nom <= 0) return;
      const jt = String((j && j.jenis_trx) || '').toUpperCase();
      if (jt !== 'MASUK_PIUTANG' && jt !== 'KELUAR_RETUR_POS') return;
      const akM = rawRef.toUpperCase().match(/\[AKUN:([^\]]+)\]/);
      const akTag = akM ? String(akM[1] || '').trim() : '';
      const metTrim = String((j && j.metode) || '').trim();
      const tagFromMet = metTrim ? _resolveDemoCashAccountTag(metTrim) : '';
      const tagEff = (tagFromMet && tagFromMet !== 'KAS-01') ? tagFromMet : (akTag || tagFromMet || 'KAS-01');
      const ch = tagEff === 'WALLET-01' ? 'QRIS' : (tagEff === 'BANK-01' ? 'TRANSFER' : (tagEff === 'KAS-02' ? 'BRANKAS' : 'TUNAI'));
      if (jt === 'MASUK_PIUTANG') {
        collected[ch] += nom;
        recordedMasuk += nom;
        if (String((j && j.kategori) || '').indexOf('DP Piutang POS') === 0) hasDpJrn = true;
      } else {
        priorRefunds[ch] += nom;
      }
    });
    const rawTrxPaid = Math.max(0, Number((trx && trx.tunai_diterima) || 0));
    if (!hasDpJrn && rawTrxPaid > 0) {
      const dpCheckCap = Math.max(0, Number(paidBeforeSum || 0) - recordedMasuk);
      const unaccountedDp = Math.min(rawTrxPaid, dpCheckCap);
      if (unaccountedDp > 0) {
        const dpCh = _normDemoPiutangRefundChannel(trx && trx.metode_dp) || 'TUNAI';
        collected[dpCh] += unaccountedDp;
      }
    }
    const channels = ['TUNAI', 'QRIS', 'TRANSFER', 'BRANKAS'];
    const netMap = {};
    let netTotal = 0;
    let grossTotal = 0;
    channels.forEach((c) => {
      const netV = Math.max(0, collected[c] - priorRefunds[c]);
      netMap[c] = netV;
      netTotal += netV;
      grossTotal += collected[c];
    });
    const weights = netTotal > 0 ? netMap : collected;
    const totalW = netTotal > 0 ? netTotal : grossTotal;
    const active = channels.filter((c) => weights[c] > 0);
    if (!active.length || totalW <= 0) return [{ metode: 'TUNAI', nominal: nominalReversal }];
    const parts = [];
    let rem = nominalReversal;
    active.forEach((c, idx) => {
      if (rem <= 0) return;
      const share = (idx === active.length - 1) ? rem : Math.min(rem, Math.round(nominalReversal * (weights[c] / totalW)));
      if (share > 0) {
        parts.push({ metode: c, nominal: share });
        rem -= share;
      }
    });
    return parts.length ? parts : [{ metode: 'TUNAI', nominal: nominalReversal }];
  }

  function _isDemoCashDrawerMethodName(metodeStr) {
    const norm = String(metodeStr || '').trim().toUpperCase().replace(/[\s_-]+/g, ' ').trim();
    return ['TUNAI', 'CASH', 'KAS LACI', 'KAS TUNAI', 'KAS TUNAI KASIR', 'KAS KASIR', 'LACI KASIR', 'KAS 01'].indexOf(norm) !== -1;
  }

  function _isDemoCashDrawerJournalRow(metodeStr, refOrAkunStr, jenisTrxStr) {
    const refUp = String(refOrAkunStr || '').trim().toUpperCase();
    const explicitAkM = refUp.match(/\[AKUN:([^\]]+)\]/);
    const explicitAkId = explicitAkM ? String(explicitAkM[1] || '').trim() : (/^(KAS|BANK|WALLET|VAULT)[-_A-Z0-9]*$/.test(refUp) ? refUp : '');
    if (explicitAkId && explicitAkId !== 'KAS-01') return false;
    const jtUp = String(jenisTrxStr || '').trim().toUpperCase();
    const metUp = String(metodeStr || '').trim().toUpperCase();
    const isCashAccountSettlementJt = (
      jtUp === 'KELUAR_TRANSFER_KAS' ||
      jtUp === 'MASUK_TRANSFER_KAS' ||
      jtUp === 'TRANSFER_KAS' ||
      jtUp === 'KELUAR_HUTANG_PBF' ||
      jtUp === 'KELUAR_PEMBAYARAN_PBF' ||
      jtUp === 'KELUAR_PEMBAYARAN_UTANG' ||
      jtUp === 'MASUK_PIUTANG_TAGIHAN'
    );
    if (isCashAccountSettlementJt && explicitAkId === 'KAS-01') {
      if (!metUp || !/QRIS|WALLET|E-?WALLET|GOPAY|OVO|DANA|SHOPEE|BRANKAS|VAULT|KAS[\s_-]*UTAMA|KAS[\s_-]*02/.test(metUp)) {
        return true;
      }
      return false;
    }
    if (metUp && _DEMO_NON_CASH_OR_VAULT_RE.test(metUp)) return false;
    if (explicitAkId === 'KAS-01') return true;
    return _isDemoCashDrawerMethodName(metUp);
  }

  function _parseDemoSplitMoneyToken(rawNum) {
    let s = String(rawNum || '').trim();
    if (!s) return NaN;
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) {
      s = s.replace(/,/g, '');
    } else if (/^\d+,\d{1,2}$/.test(s)) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  function _parseDemoSplitParts(detailSplit, totalAmt) {
    const g = Math.max(0, Number(totalAmt || 0));
    const raw = String(detailSplit || '').trim();
    let cashPart = -1;
    let nonCashPart = -1;
    let rawCashPart = 0;
    let rawNonCashPart = 0;
    let nonCashLabel = 'QRIS';
    let qrisPart = 0;
    let transferPart = 0;
    let matchedChannelCount = 0;
    let hasUnrecognizedSegment = false;
    if (raw && raw[0] === '{') {
      try {
        const p = JSON.parse(raw);
        if (p && p.tunai !== undefined && p.tunai !== null && p.tunai !== '') {
          const pt = Number(p.tunai);
          if (Number.isFinite(pt)) {
            cashPart = pt;
            rawCashPart = pt;
            matchedChannelCount++;
          }
        }
        const qVal = (p && p.qris !== undefined && p.qris !== null && p.qris !== '') ? Number(p.qris) : NaN;
        const trVal = (p && p.transfer !== undefined && p.transfer !== null && p.transfer !== '') ? Number(p.transfer) : NaN;
        const ntVal = (p && p.non_tunai !== undefined && p.non_tunai !== null && p.non_tunai !== '') ? Number(p.non_tunai) : NaN;
        const cleanQ = (Number.isFinite(qVal) && qVal > 0) ? qVal : 0;
        const cleanTr = (Number.isFinite(trVal) && trVal > 0) ? trVal : 0;
        const sumSplitNon = cleanQ + cleanTr;
        const rawNon = (Number.isFinite(ntVal) && (ntVal > 0 || sumSplitNon <= 0))
          ? ntVal
          : (sumSplitNon > 0 ? sumSplitNon : (Number.isFinite(qVal) ? qVal : (Number.isFinite(trVal) ? trVal : undefined)));
        if (p && rawNon !== undefined && rawNon !== null && rawNon !== '') {
          const pnt = Number(rawNon);
          if (Number.isFinite(pnt)) {
            nonCashPart = pnt;
            rawNonCashPart = pnt;
            matchedChannelCount++;
            if (cleanQ > 0 && cleanTr > 0) {
              qrisPart = cleanQ;
              transferPart = cleanTr;
              nonCashLabel = cleanTr >= cleanQ ? 'TRANSFER' : 'QRIS';
            } else {
              const metNonStr = String(p.metode_non_tunai || '');
              const isExplicitQris = /QRIS|E-?WALLET|GOPAY|OVO|DANA|SHOPEE/i.test(metNonStr);
              const isExplicitTrf = /TRANSFER|EDC|BANK|DEBIT|KREDIT|NON[-\s_]*TUNAI/i.test(metNonStr);
              const cleanNt = (Number.isFinite(ntVal) && ntVal > 0) ? ntVal : 0;
              if (cleanTr > 0 || isExplicitTrf || (cleanQ === 0 && !isExplicitQris && (cleanNt > 0 || Number.isFinite(ntVal)))) {
                nonCashLabel = 'TRANSFER';
                transferPart = pnt;
                qrisPart = 0;
              } else {
                qrisPart = pnt;
                transferPart = 0;
              }
            }
          }
        }
      } catch (_) {}
    } else if (raw) {
      const segments = raw.split(/[+,;\n|&]+/).map((s) => s.trim()).filter(Boolean);
      let sumCashSeg = 0;
      let sumQrisSeg = 0;
      let sumTrfSeg = 0;
      let sumNonAliasSeg = 0;
      let hasCashSeg = false;
      let hasNonSeg = false;
      segments.forEach((seg) => {
        const hasNonWord = /(qris|e-?wallet|gopay|ovo|dana|shopee|transfer|edc|bank|debit|kredit|non[-\s_]*tunai)/i.test(seg);
        const hasCashWord = /\b(tunai|cash|kas\s*laci|kas)\b/i.test(seg) && !/non[-\s_]*tunai/i.test(seg);
        if (!hasNonWord && !hasCashWord) {
          hasUnrecognizedSegment = true;
          return;
        }
        const rpMatches = seg.match(/Rp\.?\s*(\d[\d.,]*)/gi);
        let amt = NaN;
        if (rpMatches && rpMatches.length) {
          const lastRp = rpMatches[rpMatches.length - 1];
          const mRp = lastRp.match(/(\d[\d.,]*)/);
          if (mRp) amt = _parseDemoSplitMoneyToken(mRp[1]);
        } else {
          const colonMatch = seg.match(/[:=]\s*(\d[\d.,]*)/);
          if (colonMatch) {
            amt = _parseDemoSplitMoneyToken(colonMatch[1]);
          } else {
            const allNums = seg.match(/\d[\d.,]*/g);
            if (allNums && allNums.length) {
              amt = _parseDemoSplitMoneyToken(allNums[allNums.length - 1]);
            }
          }
        }
        if (!Number.isFinite(amt) || amt < 0) {
          hasUnrecognizedSegment = true;
          return;
        }
        matchedChannelCount++;
        if (hasCashWord && !hasNonWord) {
          hasCashSeg = true;
          sumCashSeg += amt;
        } else {
          hasNonSeg = true;
          const isQ = /(qris|e-?wallet|gopay|ovo|dana|shopee)/i.test(seg);
          const isT = /(transfer|edc|bank|debit|kredit)/i.test(seg);
          if (isT && !isQ) sumTrfSeg += amt;
          else if (isQ && !isT) sumQrisSeg += amt;
          else if (isQ && isT) sumQrisSeg += amt;
          else sumNonAliasSeg += amt;
        }
      });
      if (hasCashSeg) {
        cashPart = sumCashSeg;
        rawCashPart = sumCashSeg;
      }
      if (hasNonSeg) {
        const totNonSeg = sumQrisSeg + sumTrfSeg + sumNonAliasSeg;
        nonCashPart = totNonSeg;
        rawNonCashPart = totNonSeg;
        if (sumQrisSeg > 0 && (sumTrfSeg > 0 || sumNonAliasSeg > 0)) {
          qrisPart = sumQrisSeg;
          transferPart = sumTrfSeg + sumNonAliasSeg;
          nonCashLabel = transferPart >= qrisPart ? 'TRANSFER' : 'QRIS';
        } else if (sumTrfSeg > 0 || sumNonAliasSeg > 0) {
          qrisPart = 0;
          transferPart = totNonSeg;
          nonCashLabel = 'TRANSFER';
        } else {
          qrisPart = totNonSeg;
          transferPart = 0;
          nonCashLabel = 'QRIS';
        }
      }
    }
    if (/EDC|TRANSFER|BANK|NON[-\s_]*TUNAI/i.test(raw) && !/QRIS|E-?WALLET|GOPAY|OVO|DANA|SHOPEE/i.test(raw) && !(qrisPart > 0 && transferPart > 0)) nonCashLabel = 'TRANSFER';
    let usedFallback = false;
    if (cashPart < 0 && nonCashPart < 0) {
      usedFallback = true;
      cashPart = Math.round(g / 2);
      nonCashPart = Math.max(0, g - cashPart);
    } else if (cashPart < 0) {
      nonCashPart = Math.min(g, Math.max(0, nonCashPart));
      cashPart = Math.max(0, g - nonCashPart);
    } else {
      cashPart = Math.min(g, Math.max(0, cashPart));
      nonCashPart = Math.max(0, g - cashPart);
    }
    if (qrisPart >= 0 && transferPart >= 0 && (qrisPart > 0 && transferPart > 0)) {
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
    return { cashPart, nonCashPart, qrisPart, transferPart, nonCashLabel, rawCashPart, rawNonCashPart, matchedChannelCount, hasUnrecognizedSegment, usedFallback };
  }

  function _syncDemoMasterStockAndEd(db, obatIds, branchId) {
    const idSet = new Set((Array.isArray(obatIds) ? obatIds : []).map((x) => String(x || '').trim()).filter(Boolean));
    if (!idSet.size) return;
    const defSyncBranch = (global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) ? String(global.ONS_CONFIG.DEFAULT_BRANCH) : 'ONS-01';
    if (branchId && String(branchId) !== 'ALL' && String(branchId) !== defSyncBranch) return;
    const nowStr = new Date().toISOString();
    const todayWitaSync = _todayWitaDemo();
    idSet.forEach((id) => {
      const ob = (db.master_obat || []).find((o) => String(o.id_obat || '').trim() === id);
      if (!ob) return;
      const list = (db.stok_batch || []).filter((b) =>
        String(b.id_obat || '').trim() === id &&
        (!branchId || String(branchId) === 'ALL' || !b.cabang_id || b.cabang_id === branchId) &&
        String(b.status_batch || 'AKTIF').toUpperCase() === 'AKTIF' &&
        Number(b.qty_sisa || 0) !== 0
      ).sort((a, b) => (_normalizeDateIsoDemo(a.tgl_kadaluarsa) || '9999-12-31').localeCompare(_normalizeDateIsoDemo(b.tgl_kadaluarsa) || '9999-12-31'));
      const posList = list.filter((b) => Number(b.qty_sisa || 0) > 0);
      const totQty = list.reduce((s, b) => s + Number(b.qty_sisa || 0), 0);
      const sellable = posList.filter((b) => {
        const ed = _normalizeDateIsoDemo(b.tgl_kadaluarsa);
        return !ed || ed >= todayWitaSync;
      });
      const near = sellable[0] || posList[0] || null;
      ob.stok = totQty;
      if (ob.stok_akhir !== undefined) ob.stok_akhir = totQty;
      if (ob.stok_total !== undefined) ob.stok_total = totQty;
      if (near) {
        const edIso = _normalizeDateIsoDemo(near.tgl_kadaluarsa);
        if (edIso) ob.tgl_kadaluarsa = edIso;
        if (near.no_batch) ob.no_batch = near.no_batch;
      } else if (totQty <= 0) {
        ob.tgl_kadaluarsa = '';
      }
      ob.updated_at = nowStr;
    });
  }

  function _parseDemoPermList(val) {
    if (Array.isArray(val)) return val.map((x) => String(x || '').trim()).filter(Boolean);
    if (typeof val === 'string' && val.trim()) {
      const raw = val.trim();
      if (raw[0] === '[') {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed.map((x) => String(x || '').trim()).filter(Boolean);
        } catch (_) {}
      }
      return raw.split(/[,;]+/).map((x) => String(x || '').trim()).filter(Boolean);
    }
    return [];
  }

  function _resolveDemoPermsMeta(db, role, userId, tokenPayload, cfgOverride) {
    if (role === 'Pemilik' || role === 'APJ') return { perms: ['*'], source: 'supervisor' };
    const permsMap = (db && db.rbac_permissions) || {};
    const uname = String((tokenPayload && (tokenPayload.u || tokenPayload.username)) || '').trim().toLowerCase();
    const dbUser = userId
      ? (db.users || []).find((u) => String(u.id_user) === String(userId))
      : (uname ? (db.users || []).find((u) => String(u.username || '').trim().toLowerCase() === uname) : null);
    const effUid = userId || (dbUser && dbUser.id_user) || '';
    if (effUid && Object.prototype.hasOwnProperty.call(permsMap, effUid) && Array.isArray(permsMap[effUid])) {
      return { perms: _parseDemoPermList(permsMap[effUid]), source: 'rbac_uid' };
    }
    if (uname && Object.prototype.hasOwnProperty.call(permsMap, uname) && Array.isArray(permsMap[uname])) {
      return { perms: _parseDemoPermList(permsMap[uname]), source: 'rbac_uname' };
    }
    if (dbUser && (Array.isArray(dbUser.hak_akses) || (typeof dbUser.hak_akses === 'string' && dbUser.hak_akses.trim()))) {
      const rowHakD = _parseDemoPermList(dbUser.hak_akses);
      if (rowHakD.length > 0) return { perms: rowHakD, source: 'row_hak_akses' };
    }
    if (tokenPayload && (Array.isArray(tokenPayload.hak_akses) || (typeof tokenPayload.hak_akses === 'string' && tokenPayload.hak_akses.trim()))) {
      const tokHakD = _parseDemoPermList(tokenPayload.hak_akses);
      if (tokHakD.length > 0) return { perms: tokHakD, source: 'session_hak_akses' };
    }
    const tokExtra = tokenPayload ? _parseDemoPermList(tokenPayload.permissions || tokenPayload.rbac) : [];
    if (tokExtra.length > 0) return { perms: tokExtra, source: 'session_perms' };
    let cfg = (cfgOverride && typeof cfgOverride === 'object') ? cfgOverride : {};
    if (!cfgOverride || typeof cfgOverride !== 'object') {
      try {
        cfg = db && db.profil_usaha && db.profil_usaha.config_json ? JSON.parse(db.profil_usaha.config_json) : {};
      } catch (_) {}
    }
    const customRoles = Array.isArray(cfg.custom_roles) ? cfg.custom_roles : [];
    const roleMatchName = String((dbUser && dbUser.custom_role) || (tokenPayload && tokenPayload.custom_role) || (!['Pemilik', 'APJ', 'Kasir'].includes(role) ? role : '') || '').trim().toLowerCase();
    if (customRoles.length && roleMatchName) {
      const cr = customRoles.find((x) => x && String(x.name || x.nama || '').trim().toLowerCase() === roleMatchName);
      const crPerms = cr && (Array.isArray(cr.perms) ? cr.perms : (Array.isArray(cr.permissions) ? cr.permissions : null));
      if (Array.isArray(crPerms)) return { perms: _parseDemoPermList(crPerms), source: 'custom_role' };
    }
    const ovr = cfg.role_perms_overrides;
    if (ovr && typeof ovr === 'object') {
      const rLowD = String(role || '').toLowerCase().trim();
      const rKey = (rLowD === 'pemilik' || rLowD === 'admin')
        ? 'admin'
        : ((rLowD === 'apj' || rLowD.indexOf('apoteker') !== -1) ? 'apoteker penanggung jawab' : 'cashier');
      const candKeysD = (rKey === 'cashier')
        ? ['cashier', 'kasir', rLowD]
        : ((rKey === 'admin') ? ['admin', 'pemilik', rLowD] : ['apoteker penanggung jawab', 'apj', rLowD]);
      for (let ci = 0; ci < candKeysD.length; ci++) {
        const ck = candKeysD[ci];
        if (ck && Array.isArray(ovr[ck])) return { perms: _parseDemoPermList(ovr[ck]), source: 'role_override' };
      }
    }
    return { perms: [], source: 'default' };
  }

  function _resolveDemoEffectivePerms(db, role, userId, tokenPayload) {
    return _resolveDemoPermsMeta(db, role, userId, tokenPayload).perms;
  }

  function _demoMapActionToPermKey(action) {
    const a = String(action || '');
    if (a.indexOf('obat.') === 0) return 'obat:obat';
    if (a === 'dokter.save' || a === 'dokter.delete') return 'obat:dokter';
    if (a === 'member.delete') return 'obat:pelanggan';
    if (a === 'stok.opnameSave') return 'gudang:opname';
    if (a === 'stok.addBatch' || a === 'stok.recallBatch') return 'gudang:penyesuaian';
    if (a.indexOf('stok.') === 0) return 'gudang';
    if (a.indexOf('cabang.') === 0) return 'gudang:transfer';
    if (a === 'pengadaan.fakturList') return 'faktur:daftar';
    if (a === 'pengadaan.fakturSave' || a === 'pengadaan.fakturCancel') return 'faktur:faktur';
    if (a === 'pengadaan.returBar') return 'faktur:retur';
    if (a.indexOf('sp.') === 0 || a === 'pengadaan.spSave') return 'faktur:sp';
    if (a.indexOf('pbf.') === 0) return 'faktur:pbf';
    if (a.indexOf('konsinyasi.') === 0) return 'konsinyasi';
    if (a.indexOf('pengadaan.') === 0 || a.indexOf('defecta.') === 0) return 'defecta';
    if (a.indexOf('klinis.') === 0 || a.indexOf('erx.') === 0 || a.indexOf('prb.') === 0 || a === 'resep.copySave') return 'klinis';
    if (a.indexOf('pemeriksaan.') === 0) return 'pemeriksaan';
    if (a.indexOf('audit.') === 0) return 'settings:audit';
    if (a.indexOf('finance.') === 0 || a.indexOf('jurnal.') === 0 || a.indexOf('piutang.') === 0) return 'finance';
    if (a === 'sipnap.report') return 'sipnap:narkotika';
    if (a.indexOf('sipnap.') === 0) return 'sipnap';
    if (a.indexOf('billing.') === 0 || a.indexOf('discount.') === 0 || a.indexOf('reminder.') === 0) return 'billing';
    if (a.indexOf('doc.') === 0 || a.indexOf('de.') === 0) return 'doc-engine';
    if (a.indexOf('crm.') === 0 || a === 'notif.list' || a === 'notif.processQueue') return 'crm-wa';
    if (a === 'struk.saveTemplate') return 'settings:struk';
    return '';
  }

  function _demoHasDelegatedPerm(uPerms, action, pKey) {
    if (!Array.isArray(uPerms) || !uPerms.length || !pKey) return false;
    if (uPerms.indexOf('*') !== -1) return true;
    if (uPerms.indexOf(pKey) !== -1) return true;
    const colonIdx = pKey.indexOf(':');
    const strictCompound = pKey === 'gudang:opname' || pKey === 'gudang:penyesuaian' || pKey === 'gudang:transfer' || pKey === 'settings:audit';
    if (!strictCompound && colonIdx > 0 && uPerms.indexOf(pKey.slice(0, colonIdx)) !== -1) return true;
    const a = String(action || '');
    if (a === 'stok.opnameSave' && uPerms.indexOf('gudang:penyesuaian') !== -1) return true;
    if (pKey === 'obat:dokter') {
      return uPerms.indexOf('kontak:dokter') !== -1;
    }
    if (pKey === 'obat:pelanggan') {
      return uPerms.indexOf('kontak:pelanggan') !== -1;
    }
    if (pKey === 'faktur:pbf') {
      return uPerms.indexOf('obat:supplier') !== -1 || uPerms.indexOf('kontak:supplier') !== -1;
    }
    if (pKey === 'pemeriksaan') {
      return uPerms.some((p) => {
        const s = String(p || '');
        return s === 'pemeriksaan' || s.indexOf('pemeriksaan:') === 0 || s === 'klinis' || s.indexOf('klinis:') === 0;
      });
    }
    if (pKey === 'klinis' || pKey === 'finance' || pKey === 'crm-wa') {
      return uPerms.some((p) => {
        const s = String(p || '');
        return s === pKey || s.indexOf(pKey + ':') === 0;
      });
    }
    if (pKey === 'konsinyasi') {
      return uPerms.some((p) => {
        const s = String(p || '');
        return s === 'konsinyasi' || s.indexOf('konsinyasi:') === 0 || s.indexOf('faktur:konsinyasi') === 0;
      });
    }
    if (pKey === 'defecta') {
      if (uPerms.indexOf('faktur') !== -1) return true;
      if ((a === 'pengadaan.smartDefecta' || a === 'defecta.forecast') && (uPerms.indexOf('faktur:rencana') !== -1 || uPerms.indexOf('defecta:order') !== -1)) return true;
      return false;
    }
    if (pKey === 'faktur:sp') {
      return uPerms.indexOf('defecta:sp') !== -1;
    }
    if (pKey === 'faktur:daftar') {
      return uPerms.indexOf('faktur:faktur') !== -1 || uPerms.indexOf('faktur:input') !== -1 || uPerms.indexOf('faktur:retur') !== -1;
    }
    if (pKey === 'faktur:faktur') {
      return uPerms.indexOf('faktur:daftar') !== -1 || uPerms.indexOf('faktur:input') !== -1;
    }
    if (pKey === 'settings:audit' && a === 'audit.list') {
      return uPerms.indexOf('users:log') !== -1 || uPerms.indexOf('users') !== -1;
    }
    return false;
  }

  function _getDemoPoctPermContext(db, role, userId, tokenPayload) {
    if (role === 'Pemilik' || role === 'APJ') {
      return { hasPemeriksaan: true, clinicallyMasked: false };
    }
    const meta = _resolveDemoPermsMeta(db, role, userId, tokenPayload);
    const perms = Array.isArray(meta && meta.perms) ? meta.perms : [];
    const hasCustomPolicy = Boolean((meta && meta.source && meta.source !== 'default') || perms.length > 0);
    const hasStar = perms.indexOf('*') !== -1;
    const hasKlinis = hasStar || perms.some((p) => {
      const s = String(p || '').trim();
      return s === 'klinis' || s.indexOf('klinis:') === 0;
    });
    const hasPem = !hasCustomPolicy || hasStar || hasKlinis || perms.some((p) => {
      const s = String(p || '').trim();
      return s === 'pemeriksaan' || s.indexOf('pemeriksaan:') === 0;
    });
    return { hasPemeriksaan: hasPem, clinicallyMasked: !hasKlinis };
  }

  function _isDemoPeriodLocked(db, ymStr, cabangId) {
    const ym = String(ymStr || '').trim().slice(0, 7);
    if (!ym || !db) return false;
    const cab = String(cabangId || '').trim();
    const isSpecificBr = Boolean(cab && cab.toUpperCase() !== 'ALL');
    const lp = Array.isArray(db.locked_periods) ? db.locked_periods : [];
    if (lp.some((x) => {
      if (typeof x === 'string') {
        if (x === ym) return true;
        return isSpecificBr ? (x === ym + '|' + cab) : (x.indexOf(ym + '|') === 0);
      }
      if (x && typeof x === 'object') {
        const xYm = String(x.periode_bulan || x.periode || '').slice(0, 7);
        const xCab = String(x.cabang_id || '').trim();
        return xYm === ym && (!isSpecificBr || !xCab || xCab === cab);
      }
      return false;
    })) return true;
    const defBrLockChk = (global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) ? String(global.ONS_CONFIG.DEFAULT_BRANCH) : 'ONS-01';
    return Array.isArray(db.jurnal_keuangan) && db.jurnal_keuangan.some((j) => {
      if (!j || j.periode_bulan !== ym) return false;
      if (String(j.status_lock || '').toUpperCase() !== 'TERKUNCI') return false;
      const jCab = String(j.cabang_id || '').trim() || defBrLockChk;
      return !isSpecificBr || jCab === cab;
    });
  }

  function _assertDemoPeriodNotLocked(db, ymStr, cabangId, customMsg) {
    if (_isDemoPeriodLocked(db, ymStr, cabangId)) {
      const ym = String(ymStr || '').trim().slice(0, 7);
      throw new Error(customMsg || ('Periode akuntansi ' + ym + ' sudah TERKUNCI (Lock Period).'));
    }
  }

  function _normDemoPeriodeYm(rawP) {
    const s = String(rawP == null ? '' : rawP).trim();
    if (!s) return '';
    const m = s.match(/^(\d{4})[-/](\d{1,2})$/);
    if (m) {
      const mo = Number(m[2]);
      if (mo >= 1 && mo <= 12) return `${m[1]}-${String(mo).padStart(2, '0')}`;
    }
    return '';
  }

  function _extractDemoPeriodeFromTanggal(rawTgl) {
    const tgl = String(rawTgl == null ? '' : rawTgl).trim();
    if (!tgl) return '';
    const mIsoTz = tgl.match(/^(\d{4})-(\d{2})-(\d{2})T.*(?:Z|[+-]\d{2}:?\d{2})$/i);
    if (mIsoTz) {
      if (!_isValidDemoUtcCalYmd(Number(mIsoTz[1]), Number(mIsoTz[2]), Number(mIsoTz[3]))) return '';
      const wm = _witaMonthDemo(tgl);
      return wm || '';
    }
    let m = tgl.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
    if (m) {
      const yr = Number(m[1]), mo = Number(m[2]), dy = Number(m[3]);
      return _isValidDemoUtcCalYmd(yr, mo, dy) ? `${yr}-${String(mo).padStart(2, '0')}` : '';
    }
    m = tgl.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:\s.*)?$/);
    if (m) {
      let dy = Number(m[1]), mo = Number(m[2]);
      const yr = Number(m[3]);
      if (mo > 12 && dy <= 12) { const tmp = dy; dy = mo; mo = tmp; }
      return _isValidDemoUtcCalYmd(yr, mo, dy) ? `${yr}-${String(mo).padStart(2, '0')}` : '';
    }
    return _normDemoPeriodeYm(tgl);
  }

  function _normalizeDemoTransferKasTimestampWita(rawVal) {
    const throwBadTrf = (msg) => {
      const e = new Error(msg);
      e.statusCode = 400;
      throw e;
    };
    const fmtWitaMs = (ms) => {
      const w = new Date(ms + WITA_OFFSET_MS);
      return `${w.getUTCFullYear()}-${String(w.getUTCMonth() + 1).padStart(2, '0')}-${String(w.getUTCDate()).padStart(2, '0')}T${String(w.getUTCHours()).padStart(2, '0')}:${String(w.getUTCMinutes()).padStart(2, '0')}:${String(w.getUTCSeconds()).padStart(2, '0')}+08:00`;
    };
    if (rawVal instanceof Date) {
      if (isNaN(rawVal.getTime())) throwBadTrf('Format tanggal transfer kas tidak valid.');
      return fmtWitaMs(rawVal.getTime());
    }
    const s = String(rawVal == null ? '' : rawVal).trim();
    if (!s) throwBadTrf('Format tanggal transfer kas tidak valid.');
    const mTz = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})$/i);
    if (mTz) {
      const yr = Number(mTz[1]), mo = Number(mTz[2]), dy = Number(mTz[3]);
      const hh = Number(mTz[4]), mi = Number(mTz[5]), sc = Number(mTz[6] || 0);
      if (!_isValidDemoUtcCalYmd(yr, mo, dy) || hh > 23 || mi > 59 || sc > 59) {
        throwBadTrf('Format tanggal transfer kas tidak valid: ' + s);
      }
      const off = mTz[7].toUpperCase() === 'Z' ? 'Z' : (mTz[7].includes(':') ? mTz[7] : (mTz[7].slice(0, 3) + ':' + mTz[7].slice(3)));
      const ms = Date.parse(`${mTz[1]}-${mTz[2]}-${mTz[3]}T${mTz[4]}:${mTz[5]}:${mTz[6] || '00'}${off}`);
      if (!Number.isFinite(ms)) throwBadTrf('Format tanggal transfer kas tidak valid: ' + s);
      return fmtWitaMs(ms);
    }
    const mNaive = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/);
    if (mNaive) {
      const yr = Number(mNaive[1]), mo = Number(mNaive[2]), dy = Number(mNaive[3]);
      const hh = Number(mNaive[4]), mi = Number(mNaive[5]), sc = Number(mNaive[6] || 0);
      if (!_isValidDemoUtcCalYmd(yr, mo, dy) || hh > 23 || mi > 59 || sc > 59) {
        throwBadTrf('Format tanggal transfer kas tidak valid: ' + s);
      }
      return `${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}T${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}:${String(sc).padStart(2, '0')}+08:00`;
    }
    let mYmd = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (mYmd) {
      const yr = Number(mYmd[1]), mo = Number(mYmd[2]), dy = Number(mYmd[3]);
      if (!_isValidDemoUtcCalYmd(yr, mo, dy)) throwBadTrf('Tanggal transfer kas tidak valid: ' + s);
      return `${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}T12:00:00+08:00`;
    }
    mYmd = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (mYmd) {
      let dy = Number(mYmd[1]), mo = Number(mYmd[2]);
      const yr = Number(mYmd[3]);
      if (mo > 12 && dy <= 12) { const tmp = dy; dy = mo; mo = tmp; }
      if (!_isValidDemoUtcCalYmd(yr, mo, dy)) throwBadTrf('Tanggal transfer kas tidak valid: ' + s);
      return `${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}T12:00:00+08:00`;
    }
    throwBadTrf('Format tanggal transfer kas tidak valid: ' + s);
  }

  function _normDemoDatePreview(rawVal) {
    if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
      return _witaYmdDemo(rawVal);
    }
    const s = String(rawVal || '').trim();
    if (!s || s === '-') return '';
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
      const wy = _witaYmdDemo(s);
      return wy || '';
    }
    const _validCalDemo = (yr, mo, dy) => {
      if (!Number.isInteger(yr) || !Number.isInteger(mo) || !Number.isInteger(dy) || mo < 1 || mo > 12 || dy < 1 || dy > 31) return false;
      const chk = new Date(Date.UTC(yr, mo - 1, dy));
      return !isNaN(chk.getTime()) && chk.getUTCFullYear() === yr && (chk.getUTCMonth() + 1) === mo && chk.getUTCDate() === dy;
    };
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:\s.*)?$/);
    if (m) {
      const yr = Number(m[1]), mo = Number(m[2]), dy = Number(m[3]);
      if (!_validCalDemo(yr, mo, dy)) return '';
      return `${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}`;
    }
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:\s.*)?$/);
    if (m) {
      let dy = Number(m[1]), mo = Number(m[2]), yr = Number(m[3]);
      if (mo > 12 && dy <= 12) { const tmp = dy; dy = mo; mo = tmp; }
      if (!_validCalDemo(yr, mo, dy)) return '';
      return `${yr}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}`;
    }
    return '';
  }

  function handleAction(action, d, tokenPayload) {
    d = Object.assign({}, d || {});
    const rawRouterBrIn = (d._routerBranch !== undefined && d._routerBranch !== null) ? String(d._routerBranch).trim() : '';
    delete d._routerBranch;
    const db = loadDb();
    const role = (tokenPayload && tokenPayload.role) || 'Pemilik';
    const _demoRouterBranch = (role === 'Pemilik' && rawRouterBrIn) ? rawRouterBrIn : '';
    const userNama = (tokenPayload && tokenPayload.nama) || 'Demo User';
    const userId = (tokenPayload && tokenPayload.uid) || 'USR-001';
    const isPublicDemoAction = action === 'ping'
      || action === 'public.catalog' || action === 'public.submitOrder' || action === 'public.trackOrder'
      || action === 'public.struk' || action === 'pos.publicStruk'
      || action === 'auth.login' || action === 'auth.erxLinkPreview' || action === 'auth.erxSubmitDoctor'
      || action === 'kwitansi.verify' || action === 'doc.verify';
    const rawPublicReqBr = (d && (d.cabang_id || d.branch) && String(d.cabang_id || d.branch).trim().toUpperCase() !== 'ALL') ? String(d.cabang_id || d.branch).trim() : '';
    const sessBranchRaw = String((tokenPayload && (tokenPayload.branch || tokenPayload.cabang)) || '').trim();
    const sessBranch = (sessBranchRaw && sessBranchRaw !== 'ALL') ? sessBranchRaw : 'ONS-01';
    const rawReqCabangBeforeClamp = (d && d.cabang_id !== undefined && d.cabang_id !== null && String(d.cabang_id).trim() !== '') ? String(d.cabang_id).trim() : '';
    const cabang = (role === 'Pemilik' && d.cabang_id && String(d.cabang_id).trim().toUpperCase() !== 'ALL') ? String(d.cabang_id).trim() : sessBranch;
    if (role !== 'Pemilik' && !isPublicDemoAction) {
      d.cabang_id = cabang;
      if (d.cabang_asal !== undefined) d.cabang_asal = cabang;
    }
    const ownerReqCabDemo = String((d && d.cabang_id) || sessBranchRaw || 'ONS-01').trim();
    const cabId = (role !== 'Pemilik') ? cabang : (ownerReqCabDemo.toUpperCase() === 'ALL' ? '' : ownerReqCabDemo);
    const matchListBranch = (rec) => !cabId || cabId === 'ALL' || (String((rec && rec.cabang_id) || 'ONS-01').trim() || 'ONS-01') === cabId;
    const nowDt = new Date();
    const witaToday = _witaYmdDemo(nowDt);
    const isoToday = witaToday;
    const witaMonthNow = _witaMonthDemo(nowDt) || witaToday.slice(0, 7);
    const nowIso = nowDt.toISOString();

    if (action === 'ping') return { app: 'Apotek ONS Farma Enterprise', version: ((global.ONS_CONFIG && global.ONS_CONFIG.APP_VERSION) || '18.201.0') + '-DEMO', epoch: db.epoch };

    if (action === 'batch' && d && Array.isArray(d.calls)) {
      if (d.calls.length === 0) return { calls: [] };
      if (d.calls.length > 15) throw new Error('Maksimal 15 panggilan per permintaan batch.');
      const results = d.calls.map((c) => {
        const subT0 = Date.now();
        try {
          if (!c || String(c.action || '') === 'batch') {
            throw new Error('Panggilan batch bersarang tidak diizinkan.');
          }
          const subAct = String((c && c.action) || '');
          const preserveOwnerBatchSub = role === 'Pemilik' && (
            subAct === 'discount.save' || subAct === 'crm.save' ||
            subAct === 'users.save' || subAct === 'user.save' ||
            subAct === 'sp.save' || subAct === 'pengadaan.spSave' || subAct === 'member.save'
          );
          const topCabBatch = (d.cabang_id !== undefined && d.cabang_id !== '') ? d.cabang_id : undefined;
          const effSubCab = (c.cabang_id !== undefined && c.cabang_id !== '')
            ? c.cabang_id
            : ((c.data && c.data.cabang_id !== undefined && c.data.cabang_id !== '')
              ? c.data.cabang_id
              : (preserveOwnerBatchSub ? undefined : topCabBatch));
          const subData = Object.assign({}, c.data || {});
          if (effSubCab !== undefined && (subData.cabang_id === undefined || subData.cabang_id === '')) {
            subData.cabang_id = effSubCab;
          } else if (preserveOwnerBatchSub && topCabBatch !== undefined && (subData.cabang_id === undefined || subData.cabang_id === '')) {
            subData._routerBranch = topCabBatch;
          }
          const subOut = handleAction(c.action, subData, tokenPayload);
          return { ok: true, action: c.action, data: subOut, ms: Date.now() - subT0 };
        } catch (subErr) {
          return { ok: false, action: c && c.action, code: (subErr && (subErr.statusCode || subErr.code)) || 500, error: (subErr && subErr.message) || String(subErr), ms: Date.now() - subT0 };
        }
      });
      return { calls: results };
    }

    // Paritas RBAC Demo vs GAS: blokir aksi khusus Pemilik (strictOwnerOnly) bila peran bukan Pemilik
    const demoPemilikOnlyActions = new Set([
      'auth.logoutAll', 'security.auditStatus', 'system.factoryReset',
      'system.triggerStatus', 'system.setupTriggers',
      'users.list', 'users.save', 'user.save',
      'settings.getSecretsMasked', 'settings.saveSecret',
      'finance.saveJurnal', 'finance.transferKas', 'finance.lockPeriod', 'finance.payHutangPbf',
      'billing.cancel', 'billing.ubahNominal',
      'discount.save', 'discount.delete',
      'migrasi.preview', 'migrasi.run',
      'backup.driveSnapshot'
    ]);
    if (role !== 'Pemilik' && demoPemilikOnlyActions.has(action)) {
      throw new Error('AKSES DITOLAK: Peran ' + role + ' tidak diizinkan menjalankan aksi ' + action + '.');
    }

    // Paritas RBAC Demo vs GAS: blokir aksi sensitif bila peran bukan Pemilik/APJ, kecuali didelegasikan secara eksplisit (non-strictOwnerOnly)
    const demoOwnerOrApjActions = new Set([
      'obat.save', 'obat.delete', 'obat.updatePrices', 'obat.updateBatch', 'obat.bulkImport',
      'stok.addBatch', 'stok.recallBatch', 'stok.opnameSave',
      'pbf.save', 'pbf.delete', 'sp.list', 'sp.save', 'sp.cancel', 'sp.delete', 'pengadaan.spSave',
      'pengadaan.smartDefecta', 'defecta.forecast',
      'dokter.save', 'dokter.delete', 'member.delete',
      'klinis.save', 'klinis.erxApprove', 'klinis.issueErxToken', 'resep.copySave',
      'crm.list', 'crm.sync', 'crm.save', 'crm.toggleOptOut', 'crm.blastWa', 'notif.list', 'notif.processQueue',
      'struk.saveTemplate',
      'billing.list', 'billing.mine', 'billing.eligible', 'billing.genBatch', 'billing.genForSelected',
      'billing.submitProof', 'billing.verifyPayment', 'billing.pending', 'billing.cancel', 'billing.ubahNominal',
      'billing.history', 'billing.receipt', 'discount.list', 'discount.save', 'discount.delete',
      'reminder.preview', 'reminder.run',
      'doc.templates', 'doc.scanTemplate', 'doc.list', 'doc.createDraft', 'doc.signAndIssue', 'doc.pejabatList',
      'audit.saveChecklist', 'audit.list',
      'finance.summary', 'finance.saveJurnal', 'finance.payHutangPbf', 'finance.transferKas', 'finance.lockPeriod',
      'pengadaan.fakturList', 'pengadaan.fakturSave', 'pengadaan.fakturCancel', 'pengadaan.returBar',
      'cabang.stockCompare', 'cabang.transferList', 'cabang.transferSend', 'cabang.transferReceive', 'cabang.transferCancel', 'konsinyasi.summary', 'konsinyasi.settle', 'konsinyasi.returnUnsold',
      'pemeriksaan.delete', 'users.list', 'users.save', 'user.save', 'profil.save', 'settings.save',
      'settings.saveSecret', 'settings.getSecretsMasked', 'sipnap.report', 'backup.driveSnapshot',
      'system.drainQueue', 'system.seedStarterCatalog', 'system.triggerStatus', 'system.setupTriggers',
      'auth.logoutAll', 'security.auditStatus', 'migrasi.preview', 'migrasi.run',
      'db.auditAndRepair', 'system.factoryReset'
    ]);
    if (role !== 'Pemilik' && role !== 'APJ' && demoOwnerOrApjActions.has(action)) {
      const demoStrictNoDelegation = new Set(['stok.addBatch', 'stok.recallBatch', 'konsinyasi.settle', 'doc.signAndIssue', 'struk.saveTemplate', 'pemeriksaan.delete']);
      const hasSupvPinDemoAct = Boolean(d && String(d.supervisor_pin || d.apj_pin || d.pin || '').trim());
      const cegahHargaUpdateBlock = action === 'obat.updatePrices'
        && _isDemoCegahUbahHargaNonAdminActive(db, (d && d.cabang_id) || cabang)
        && !hasSupvPinDemoAct;
      let delegatedGranted = false;
      if (!demoStrictNoDelegation.has(action) && !cegahHargaUpdateBlock) {
        const uPerms = _resolveDemoEffectivePerms(db, role, userId, tokenPayload);
        const pKey = _demoMapActionToPermKey(action);
        if (pKey && pKey !== 'billing' && _demoHasDelegatedPerm(uPerms, action, pKey)) {
          delegatedGranted = true;
        }
      }
      if (!delegatedGranted) {
        const eAuthDemo = new Error('AKSES DITOLAK: Peran ' + role + ' tidak diizinkan menjalankan aksi ' + action + '.');
        eAuthDemo.statusCode = 403;
        throw eAuthDemo;
      }
    }

    if (action === 'public.catalog') {
      const reqCatRaw = String((d && (d.cabang_id || d.branch)) || '').trim();
      const reqCatCheck = reqCatRaw || 'ALL';
      if (!_isDemoPublicPortalEnabled(db, reqCatCheck)) {
        const ePubCat = new Error('Katalog & Pemesanan Publik dinonaktifkan oleh pengelola apotek.');
        ePubCat.statusCode = 403;
        throw ePubCat;
      }
      const catBranch = _resolveDemoPublicCatalogBranch(db, reqCatRaw || 'ALL');
      const catBranchUp = catBranch.toUpperCase();
      const prof = _getDemoStoreProfile(db, catBranch);
      const stockMap = {};
      const defBrCat = _demoDefBranch();
      db.stok_batch.filter((b) => {
        if (String(b.status_batch || 'AKTIF') !== 'AKTIF' || Number(b.qty_sisa || 0) <= 0) return false;
        const bBr = String(b.cabang_id || defBrCat).trim() || defBrCat;
        if (!_isDemoPublicPortalEnabled(db, bBr)) return false;
        if (bBr.toUpperCase() !== catBranchUp) return false;
        const ed = _normalizeDateIsoDemo(b.tgl_kadaluarsa);
        return !ed || ed >= isoToday;
      }).forEach((b) => {
        stockMap[b.id_obat] = (stockMap[b.id_obat] || 0) + Number(b.qty_sisa || 0);
      });
      const classifyKat = (o) => {
        const raw = String((o && (o.kategori || o.sub_kategori)) || '').trim();
        if (raw) return raw;
        const text = [o && o.nama_dagang, o && o.zat_aktif].join(' ').toLowerCase();
        if (/paracetamol|ibuprofen|asam mefenamat|ketoprofen|diklofenak|nyeri|demam|panadol|sanmol/.test(text)) return 'Demam & Nyeri';
        if (/ambroxol|bromhexine|guaifenesin|pseudoefedrin|batuk|flu|chlorpheniramine|ctm|cetirizine|loratadine|pilek/.test(text)) return 'Batuk, Flu & Alergi';
        if (/omeprazole|lansoprazole|antasida|ranitidine|domperidone|loperamide|maag|lambung|oralit/.test(text)) return 'Pencernaan & Maag';
        if (/vitamin|vit\s|zinc|suplemen|imun|neurobion|enervon|curcuma|calc|zat besi/.test(text)) return 'Vitamin & Imun';
        if (/amlodipine|captopril|metformin|glimepiride|simvastatin|atorvastatin|valsartan|insulin|bisoprolol/.test(text)) return 'Terapi Rutin & Kronis';
        if (/amoxicillin|cefixime|azithromycin|ciprofloxacin|antibiotik|prednison|dexamethasone/.test(text)) return 'Resep & Infeksi';
        return 'Kesehatan Umum';
      };
      return {
        apotek: {
          nama: prof.nama_usaha || 'Apotek ONS Farma',
          cabang: catBranch || prof.cabang_id || cabang,
          alamat: [prof.alamat_usaha, prof.kota, prof.kode_pos].filter(Boolean).join(', '),
          wa_admin: String(prof.wa_usaha || '628110000990').replace(/[^0-9]/g, ''),
          telepon: prof.telepon_usaha || '',
          jam_operasional: prof.jam_operasional || '',
          no_sia: prof.no_sia || '',
          nama_pemilik: prof.nama_pemilik || '',
          sipa_pemilik: prof.sipa_pemilik || '',
          logo_usaha_url: prof.logo_usaha_url || './icons/ons-farma-app-icon.png'
        },
        items: db.master_obat.filter((o) => {
          if (String(o.status_aktif || 'AKTIF').trim().toUpperCase() !== 'AKTIF') return false;
          const g = String(o.golongan_bpom || 'BEBAS').trim().toUpperCase();
          return g !== 'NARKOTIKA' && g !== 'PSIKOTROPIKA';
        }).map((o) => {
          const qty = stockMap[o.id_obat] || 0;
          const gol = String(o.golongan_bpom || 'BEBAS').trim().toUpperCase();
          const publicSafeQty = qty > 50 ? 50 : qty;
          return {
            id_obat: o.id_obat, nama_dagang: o.nama_dagang, zat_aktif: o.zat_aktif, kekuatan: o.kekuatan,
            golongan_bpom: gol, kategori: classifyKat(o),
            indikasi_singkat: String(o.indikasi || o.catatan_klinis || o.zat_aktif || '').trim(),
            bentuk_sediaan: o.bentuk_sediaan || 'Unit',
            satuan_dasar: o.satuan_dasar || o.satuan_1 || '',
            satuan_sedang: o.satuan_2 || o.satuan_sedang || '',
            rasio_sedang: Number(o.rasio_2 || o.rasio_sedang || o.isi_per_strip || 0),
            harga_umum: Number(o.harga_jual_1 !== undefined && o.harga_jual_1 !== '' ? o.harga_jual_1 : (o.harga_umum || 0)),
            isi_per_strip: Number(o.rasio_2 || o.rasio_sedang || o.isi_per_strip || 0),
            harga_strip: Number(o.harga_jual_2 || o.harga_sedang || o.harga_strip || 0),
            foto_url: String(o.foto_url || o.gambar_url || '').trim(),
            stok_tersedia: publicSafeQty,
            tersedia: qty > 0,
            status_stok: qty > 20 ? 'TERSEDIA' : (qty > 0 ? 'STOK_TERBATAS' : 'KONSULTASI_RESTOK'),
            butuh_resep: ['KERAS', 'PREKURSOR', 'OOT', 'PSIKOTROPIKA', 'NARKOTIKA'].includes(gol)
          };
        })
      };
    }

    if (action === 'public.submitOrder') {
      const reqOrdRaw = String((d && (d.cabang_id || d.branch)) || '').trim();
      const reqOrdCheck = reqOrdRaw || 'ALL';
      if (!_isDemoPublicPortalEnabled(db, reqOrdCheck)) {
        const ePubOrd = new Error('Pemesanan Online Publik sedang dinonaktifkan oleh apotek.');
        ePubOrd.statusCode = 403;
        throw ePubOrd;
      }
      const ordBranch = _resolveDemoPublicCatalogBranch(db, reqOrdRaw || 'ALL');
      const ordBranchUp = ordBranch.toUpperCase();
      if (!d || !d.nama_pelanggan || !d.no_wa) {
        const eMissOrd = new Error('Nama lengkap dan nomor WhatsApp aktif wajib diisi.');
        eMissOrd.statusCode = 400;
        throw eMissOrd;
      }
      const namaCleanOrd = String(d.nama_pelanggan || '').trim().slice(0, 100);
      const waNormOrd = _demoHp62(d.no_wa);
      if (!namaCleanOrd || !_demoHpValid(waNormOrd)) {
        const eBadWaOrd = new Error('Nama pelanggan atau format nomor WhatsApp (08xxx / 628xxx) tidak valid.');
        eBadWaOrd.statusCode = 400;
        throw eBadWaOrd;
      }
      let rawItems = [];
      try {
        rawItems = Array.isArray(d.items) ? d.items : (typeof d.items_json === 'string' && d.items_json.trim() ? JSON.parse(d.items_json) : []);
      } catch (e) { rawItems = []; }
      if (!Array.isArray(rawItems) || !rawItems.length) {
        const errEmptyOrd = new Error('Keranjang pesanan tidak boleh kosong.');
        errEmptyOrd.statusCode = 400;
        throw errEmptyOrd;
      }
      if (rawItems.length > 25) {
        const errMaxOrd = new Error('Maksimal 25 jenis produk per pesanan online.');
        errMaxOrd.statusCode = 400;
        throw errMaxOrd;
      }
      const stockMap = {};
      const defBrOrd = _demoDefBranch();
      db.stok_batch.filter((b) => {
        if (String(b.status_batch || 'AKTIF') !== 'AKTIF' || Number(b.qty_sisa || 0) <= 0) return false;
        const bBr = String(b.cabang_id || defBrOrd).trim() || defBrOrd;
        if (!_isDemoPublicPortalEnabled(db, bBr)) return false;
        if (bBr.toUpperCase() !== ordBranchUp) return false;
        const ed = _normalizeDateIsoDemo(b.tgl_kadaluarsa);
        return !ed || ed >= isoToday;
      }).forEach((b) => {
        stockMap[b.id_obat] = (stockMap[b.id_obat] || 0) + Number(b.qty_sisa || 0);
      });
      let hasResep = false;
      const cumReq = {};
      const cleanItems = (Array.isArray(rawItems) ? rawItems : []).map((it) => {
        if (!it || typeof it !== 'object' || Array.isArray(it)) {
          const eItFmt = new Error('Format item pesanan tidak valid.');
          eItFmt.statusCode = 400;
          throw eItFmt;
        }
        const rawQVal = (it.qty === undefined || it.qty === null || it.qty === '') ? 1 : it.qty;
        const rawQ = (typeof rawQVal === 'boolean') ? NaN : Number(rawQVal);
        if (!isFinite(rawQ) || !Number.isInteger(rawQ) || rawQ < 1) {
          const eQtyOrd = new Error('Jumlah item pesanan harus bilangan bulat >= 1.');
          eQtyOrd.statusCode = 400;
          throw eQtyOrd;
        }
        const qty = Math.min(50, rawQ);
        const ob = it.id_obat ? db.master_obat.find((x) => x.id_obat === it.id_obat) : null;
        if (!ob || String(ob.status_aktif || 'AKTIF').trim().toUpperCase() !== 'AKTIF') {
          const eObInv = new Error('Produk dalam pesanan tidak valid atau tidak tersedia di katalog resmi.');
          eObInv.statusCode = 400;
          throw eObInv;
        }
        const gol = String(ob.golongan_bpom || 'BEBAS').trim().toUpperCase();
        if (['NARKOTIKA', 'PSIKOTROPIKA'].includes(gol)) {
          const eObNarc = new Error('Obat golongan Narkotika/Psikotropika wajib ditebus langsung di apotek.');
          eObNarc.statusCode = 403;
          throw eObNarc;
        }
        cumReq[ob.id_obat] = (cumReq[ob.id_obat] || 0) + qty;
        const avail = stockMap[ob.id_obat] || 0;
        if (avail < cumReq[ob.id_obat]) {
          const eStkOrd = new Error('Stok ' + ob.nama_dagang + ' tidak mencukupi (tersedia ' + avail + ' ' + (ob.satuan_dasar || 'unit') + ').');
          eStkOrd.statusCode = 400;
          throw eStkOrd;
        }
        if (['KERAS', 'PREKURSOR', 'OOT'].includes(gol)) hasResep = true;
        return { id_obat: ob.id_obat, nama: ob.nama_dagang, satuan: ob.satuan_dasar || it.satuan || 'Unit', golongan_bpom: gol, harga: Number((ob.harga_jual_1 !== undefined && ob.harga_jual_1 !== '' && Number(ob.harga_jual_1) > 0) ? ob.harga_jual_1 : (ob.harga_umum || 0)), qty };
      });
      const ongkir = 0;
      const itemSum = cleanItems.reduce((s, it) => s + Number(it.harga || 0) * Number(it.qty || 1), 0);
      const totalEst = itemSum + ongkir;
      const noOrder = 'WEB-' + witaToday.replace(/-/g, '') + '-' + String((db.omnichannel_orders || []).length + 1).padStart(2, '0');
      const catPubOrd = String(d.catatan_resep || d.catatan || '').trim().slice(0, 500);
      const ord = {
        id_order: 'ORD-' + Date.now().toString().slice(-5),
        no_order: noOrder,
        tanggal: nowIso,
        updated_at: nowIso,
        cabang_id: ordBranch,
        sumber: 'E-Apotek Web',
        channel: 'E-Apotek Web',
        nama_pelanggan: namaCleanOrd,
        no_wa: waNormOrd,
        alamat_kirim: 'Ambil di Apotek',
        alamat: 'Ambil di Apotek',
        kurir: 'Ambil di Apotek',
        biaya_kirim: 0,
        ongkir: 0,
        items_json: JSON.stringify(cleanItems),
        catatan_resep: catPubOrd,
        catatan: catPubOrd,
        subtotal: itemSum,
        total_estimasi: totalEst,
        status_order: 'BARU',
        no_invoice_pos: '',
        handled_by: '',
        petugas_id: 'Public Storefront'
      };
      db.omnichannel_orders.unshift(ord);
      db.epoch++;
      saveDb(db);
      return { ok: true, id_order: ord.id_order, no_order: ord.no_order, track_token: 'TRKDEMO_' + ord.no_order.slice(-6), status_order: 'BARU', has_resep: hasResep, item: ord };
    }

    if (action === 'public.trackOrder') {
      const reqTrkRaw = String((d && (d.cabang_id || d.branch)) || '').trim();
      const reqTrkBr = reqTrkRaw || 'ALL';
      if (!_isDemoPublicPortalEnabled(db, reqTrkBr)) {
        const ePubTrk = new Error('Layanan pelacakan pesanan publik sedang dinonaktifkan.');
        ePubTrk.statusCode = 403;
        throw ePubTrk;
      }
      const qOrder = String((d && d.no_order) || '').trim().toUpperCase();
      const qWaRaw = String((d && d.no_wa) || '').replace(/[^0-9]/g, '');
      const qTrackTok = String((d && d.track_token) || '').trim();
      if (!qOrder || (!qTrackTok && qWaRaw.length < 9)) throw new Error('Masukkan Nomor Order dan Nomor WhatsApp lengkap (minimal 9 digit).');
      const qWaNorm = qWaRaw ? _demoHp62(qWaRaw) : '';
      const defBrTrk = _demoDefBranch();
      const normCabStr = reqTrkBr.toUpperCase();
      const match = (db.omnichannel_orders || []).find((r) => {
        const rCab = String(r.cabang_id || defBrTrk).trim() || defBrTrk;
        if (normCabStr && normCabStr !== 'ALL' && rCab.toUpperCase() !== normCabStr) return false;
        if (normCabStr === 'ALL' && !_isDemoPublicPortalEnabled(db, rCab)) return false;
        if (String(r.no_order || '').trim().toUpperCase() !== qOrder) return false;
        const rWa = _demoHp62(r.no_wa || '');
        const tokOk = qTrackTok && qTrackTok === ('TRKDEMO_' + String(r.no_order || '').slice(-6));
        return tokOk || (rWa && qWaNorm && rWa === qWaNorm);
      });
      if (!match) {
        const eNotFound = new Error('Pesanan tidak ditemukan atau nomor WhatsApp lengkap tidak cocok.');
        eNotFound.statusCode = 404;
        throw eNotFound;
      }
      let items = [];
      try { items = JSON.parse(match.items_json || '[]') || []; } catch (e) { items = []; }
      const maskName = (nm) => String(nm || 'Pelanggan').trim().split(/\s+/).map((w) => (w.length <= 2 ? w[0] + '*' : w.slice(0, 2) + '***')).join(' ');
      const hasResep = items.some((it) => {
        const ob = db.master_obat.find((x) => x.id_obat === it.id_obat);
        const gol = String((ob && ob.golongan_bpom) || it.golongan_bpom || '').trim().toUpperCase();
        return ['KERAS', 'PREKURSOR', 'OOT', 'PSIKOTROPIKA', 'NARKOTIKA'].includes(gol);
      });
      return {
        ok: true,
        order: {
          no_order: match.no_order,
          tanggal: match.tanggal,
          updated_at: match.updated_at || match.tanggal,
          status_order: match.status_order || 'BARU',
          channel: match.sumber || match.channel || 'E-Apotek Web',
          kurir: match.kurir || 'Ambil di Apotek',
          biaya_kirim: Number(match.biaya_kirim !== undefined ? match.biaya_kirim : (match.ongkir || 0)),
          total_estimasi: Number(match.total_estimasi || 0),
          no_invoice_pos: match.no_invoice_pos || '',
          struk_sig: match.no_invoice_pos ? ('DEMOSIG_' + String(match.no_invoice_pos).slice(-6)) : '',
          nama_masked: maskName(match.nama_pelanggan),
          has_resep: hasResep,
          item_count: items.reduce((s, it) => s + Number(it.qty || 1), 0),
          items_preview: items.map((it) => ({ nama: it.nama || it.nama_dagang || 'Obat', qty: Number(it.qty || 1), satuan: it.satuan || 'Unit' }))
        }
      };
    }

    // --- STRUK DIGITAL RESMI PUBLIK (Verifikasi Signature & Masking Nama Pasien) ---
    if (action === 'public.struk' || action === 'pos.publicStruk') {
      const qInv = String((d && (d.no_invoice || d.nota)) || '').trim();
      const qSig = String((d && (d.sig || d.s)) || '').trim();
      if (!qInv) throw new Error('Nomor nota/invoice wajib diisi.');
      const expSig = 'DEMOSIG_' + qInv.slice(-6);
      if (!qSig || qSig !== expSig) {
        throw new Error('Tanda tangan verifikasi struk tidak valid atau tautan tidak lengkap. Pindai ulang QR pada struk resmi.');
      }
      const trx = (db.penjualan || []).find((p) => p && String(p.no_invoice || '').trim() === qInv);
      if (!trx) throw new Error('Struk transaksi dengan nomor ' + qInv + ' tidak ditemukan.');
      const dets = (db.detail_penjualan || []).filter((dt) => String(dt.id_transaksi) === String(trx.id_transaksi));
      const stPubRet = String(trx.status_trx || 'LUNAS').toUpperCase();
      const isPartPubRet = stPubRet === 'RETUR_SEBAGIAN';
      const items = dets.map((dt) => {
        const o = (db.master_obat || []).find((x) => x.id_obat === dt.id_obat) || {};
        const qOrig = Number(dt.qty || 0);
        const qRet = Number(dt.qty_retur || 0);
        const qAktif = isPartPubRet ? Math.max(0, qOrig - qRet) : qOrig;
        if (isPartPubRet && qOrig > 0 && qAktif <= 0) return null;
        const rSub = Number(dt.subtotal_item !== undefined && dt.subtotal_item !== '' ? dt.subtotal_item : (qOrig * Number(dt.harga_jual || 0)));
        return {
          id_obat: dt.id_obat,
          nama_dagang: o.nama_dagang || dt.id_obat,
          qty: qAktif,
          satuan: dt.satuan || o.satuan_1 || o.satuan_dasar || 'Unit',
          harga_jual: Number(dt.harga_jual || 0),
          subtotal_item: (isPartPubRet && qOrig > 0) ? Math.round((qAktif / qOrig) * rSub) : rSub,
          aturan_pakai: dt.aturan_pakai || ''
        };
      }).filter(Boolean);
      const rawPel = String(trx.pelanggan_nama || 'Pasien Umum').trim();
      const maskedPel = rawPel.toLowerCase() === 'pasien umum' ? 'Pasien Umum' : rawPel.split(/\s+/).map((w) => (w.length <= 2 ? w[0] + '*' : w.slice(0, 2) + '***')).join(' ');
      const strBr = String(trx.cabang_id || _demoDefBranch()).trim() || _demoDefBranch();
      const prof = Object.assign(
        {},
        _getDemoStoreProfile(db, strBr),
        strBr === _demoDefBranch() ? (db.store_profile || {}) : {}
      );
      return {
        ok: true,
        verified_hmac: true,
        penjualan: {
          no_invoice: trx.no_invoice,
          tanggal: trx.tanggal,
          pelanggan_nama: maskedPel,
          metode_bayar: trx.metode_bayar || 'TUNAI',
          subtotal: Number(trx.subtotal || trx.grand_total || 0),
          diskon_total: Number(trx.diskon_total || 0),
          biaya_servis: Number(trx.biaya_servis || 0),
          biaya_embalase: Number(trx.biaya_embalase || 0),
          ongkos_kirim: Number(trx.ongkos_kirim || 0),
          biaya_lainnya: Number(trx.biaya_lainnya || 0),
          pajak_ppn: Number(trx.pajak_ppn || 0),
          pembulatan: Number(trx.pembulatan || 0),
          grand_total: Number(trx.grand_total || 0),
          tunai_diterima: (trx.tunai_diterima !== undefined && trx.tunai_diterima !== '' && trx.tunai_diterima !== null) ? Number(trx.tunai_diterima) : Number(trx.grand_total || 0),
          kembalian: Number(trx.kembalian || 0),
          status_trx: trx.status_trx || 'LUNAS',
          kasir_id: 'Staf Kasir',
          catatan: ''
        },
        items: items,
        apotek: {
          nama_usaha: prof.nama_usaha || 'Apotek ONS Farma',
          alamat_usaha: prof.alamat_usaha || '',
          kota: prof.kota || '',
          telepon_usaha: prof.telepon_usaha || '',
          wa_usaha: prof.wa_usaha || prof.wa_admin || '',
          no_sia: prof.no_sia || '',
          nama_pemilik: prof.nama_pemilik || '',
          sipa_pemilik: prof.sipa_pemilik || '',
          logo_usaha_url: prof.logo_usaha_url || ''
        }
      };
    }

    if (action === 'auth.login') {
      const u = db.users.find((x) => x.username.toLowerCase() === String(d.username || '').toLowerCase());
      if (!u) throw new Error('Username tidak ditemukan (gunakan: pemilik / apj / kasir).');
      if (String(u.status_aktif || 'AKTIF').toUpperCase() === 'NONAKTIF') {
        throw new Error('Akun sedang dinonaktifkan oleh Pemilik.');
      }
      const hasExplicitUserPerms = Boolean(db.rbac_permissions && Object.prototype.hasOwnProperty.call(db.rbac_permissions, u.id_user) && Array.isArray(db.rbac_permissions[u.id_user]));
      const userPerms = hasExplicitUserPerms ? db.rbac_permissions[u.id_user] : null;
      const activeLoginBranch = (String(u.role) === 'Pemilik' && d && String(d.cabang_id || '').trim())
        ? String(d.cabang_id).trim()
        : (String(u.cabang_id || 'ONS-01').trim() || 'ONS-01');
      const sesObj = {
        uid: u.id_user,
        u: u.username,
        nama: u.nama_lengkap,
        role: u.role,
        sipa: u.no_sipa,
        branch: activeLoginBranch
      };
      const fakeTok = 'DEMO.' + btoa(unescape(encodeURIComponent(JSON.stringify(sesObj))));
      const out = { token: fakeTok, user: Object.assign({}, u, { cabang_id: sesObj.branch, hak_akses: userPerms }) };
      if (d.include_boot) {
        out.boot = handleAction('boot.getState', d, { uid: sesObj.uid, nama: sesObj.nama, role: sesObj.role, sipa: sesObj.sipa, branch: sesObj.branch, hak_akses: userPerms });
      }
      return out;
    }

    if (action === 'auth.erxLinkPreview') {
      const tok = String((d && d.e_resep_token) || '').trim();
      const tokInfo = _parseDemoErxToken(tok);
      if (!tokInfo) {
        throw new Error('Token E-Resep tidak valid atau sudah kedaluwarsa. Minta tautan resmi bertanda tangan dari Apoteker (APJ).');
      }
      return {
        valid: true,
        cabang_id: tokInfo.br || _demoDefBranch(),
        dokter_hint: tokInfo.doc || '',
        expires_at: tokInfo.exp ? new Date(tokInfo.exp * 1000).toISOString() : new Date(Date.now() + 30 * 86400000).toISOString(),
        existing: null
      };
    }

    if (action === 'auth.erxSubmitDoctor') {
      const tok = String((d && d.e_resep_token) || '').trim();
      const tokInfo = _parseDemoErxToken(tok);
      if (!tokInfo) {
        throw new Error('Token E-Resep dokter tidak valid atau kedaluwarsa.');
      }
      if (!d || !d.nama_pasien || !d.dokter_asal || !d.catatan_resep) {
        throw new Error('Nama pasien, nama dokter, dan isi resep wajib diisi.');
      }
      const idKlinis = 'ERX-' + Date.now().toString().slice(-6);
      db.rekam_klinis.unshift({
        id_klinis: idKlinis,
        tanggal: new Date().toISOString(),
        cabang_id: tokInfo.br || _demoDefBranch(),
        nama_pasien: String(d.nama_pasien).slice(0, 120),
        no_wa_pasien: String(d.no_wa_pasien || '').slice(0, 20),
        dokter_asal: String(d.dokter_asal).slice(0, 120),
        no_sip_dokter: String(d.no_sip_dokter || '').slice(0, 60),
        alergi_pasien: String(d.alergi_pasien || '-').slice(0, 200),
        layanan_jenis: 'E_RESEP_DOKTER',
        soap_notes: String(d.catatan_resep || '').slice(0, 1500),
        etiket_json: Array.isArray(d.obat_list) ? JSON.stringify(d.obat_list.slice(0, 25)) : undefined,
        e_resep_token: tok,
        status_klinis: 'ANTRIAN_VALIDASI_APJ'
      });
      db.epoch++;
      saveDb(db);
      return { ok: true, id_klinis: idKlinis, pesan: 'E-Resep berhasil terkirim ke antrean Apoteker ONS Farma (Mode Demo).' };
    }

    if (action === 'klinis.issueErxToken') {
      const erxBr = (role === 'Pemilik' && d && d.cabang_id && String(d.cabang_id).toUpperCase() !== 'ALL')
        ? String(d.cabang_id).trim()
        : (cabang || _demoDefBranch());
      const ttl = Math.max(1, Math.min(90, Number((d && d.ttl_days) || 30)));
      return { ok: true, e_resep_token: _encodeDemoErxToken(erxBr, d && d.dokter_hint, ttl), ttl_days: ttl };
    }

    if (action === 'auth.verifyPin') {
      const pinReq = String((d && d.pin) || '').trim();
      if (!pinReq) throw new Error('PIN otorisasi wajib diisi.');
      if (d && (d.mode === 'unlock_self' || d.allow_self)) {
        const selfLockKey = 'PIN_UID_' + String(userId || 'anon').toLowerCase();
        if (_demoPinLockCheck(db, selfLockKey).locked) {
          const eLk = new Error('Otorisasi PIN terkunci 15 menit karena 5x percobaan gagal.');
          eLk.statusCode = 429;
          throw eLk;
        }
        const selfU = (userId ? (db.users || []).find((x) => String(x.id_user) === String(userId)) : null)
          || (d.username ? (db.users || []).find((x) => String(x.username || '').toLowerCase() === String(d.username || '').toLowerCase()) : null);
        if (!selfU) throw new Error('Akun pengguna tidak ditemukan.');
        const expectedSelfPin = String(selfU.pin_code || selfU.pin || '123456');
        if (pinReq !== expectedSelfPin) {
          _demoRecordPinFail(db, selfLockKey);
          saveDb(db);
          throw new Error('PIN akun salah.');
        }
        _demoResetPinFail(db, selfLockKey);
        saveDb(db);
        return { verified: true, supervisor_id: selfU.id_user, supervisor_nama: selfU.nama_lengkap, supervisor_role: selfU.role };
      }
      const spvMatch = _verifyDemoSupPin(db, pinReq, d && (d.supervisor_username || d.username), userId, cabang);
      if (!spvMatch) throw new Error('PIN Otorisasi APJ/Pemilik salah (Demo PIN default: 123456).');
      saveDb(db);
      return { verified: true, supervisor_id: spvMatch.id_user, supervisor_nama: spvMatch.nama_lengkap, supervisor_role: spvMatch.role };
    }

    if (action === 'boot.getState') {
      const trxMap = {};
      (db.penjualan || []).forEach((p) => { trxMap[p.id_transaksi] = p; });
      const obatMap = {};
      (db.master_obat || []).forEach((o) => { obatMap[o.id_obat] = o; });
      const batchMap = {};
      (db.stok_batch || []).forEach((b) => { batchMap[b.id_batch] = b; });
      const enrichedDetails = (db.detail_penjualan || []).map((dt) => {
        const t = trxMap[dt.id_transaksi] || {};
        const o = obatMap[dt.id_obat] || {};
        const b = batchMap[dt.id_batch] || {};
        return Object.assign(maskRow(dt, role), {
          no_invoice: dt.no_invoice || t.no_invoice || '',
          cabang_id: dt.cabang_id || t.cabang_id || 'ONS-01',
          nama_dagang: dt.nama_dagang || o.nama_dagang || dt.id_obat,
          no_batch: dt.no_batch || b.no_batch || '-',
          tgl_kadaluarsa: dt.tgl_kadaluarsa || b.tgl_kadaluarsa || ''
        });
      });
      const activeBr = (role !== 'Pemilik')
        ? cabang
        : String((d && d.cabang_id) || sessBranchRaw || 'ONS-01');
      const matchBr = (x) => !activeBr || activeBr === 'ALL' || (String(x.cabang_id || 'ONS-01').trim() || 'ONS-01') === activeBr;
      const permsMap = db.rbac_permissions || {};
      const uidBoot = (tokenPayload && (tokenPayload.uid || tokenPayload.id_user)) || '';
      const unameBoot = String((tokenPayload && (tokenPayload.u || tokenPayload.username)) || '').trim().toLowerCase();
      const dbUserBoot = uidBoot
        ? (db.users || []).find((u) => String(u.id_user) === String(uidBoot))
        : (unameBoot ? (db.users || []).find((u) => String(u.username || '').trim().toLowerCase() === unameBoot) : null);
      const effectiveUidBoot = uidBoot || (dbUserBoot && dbUserBoot.id_user) || '';
      const bootProf = _getDemoStoreProfile(db, activeBr);
      let cfgBoot = {};
      let blindCashBoot = true;
      try {
        cfgBoot = bootProf && bootProf.config_json ? JSON.parse(bootProf.config_json) : {};
        blindCashBoot = (cfgBoot.blind_cash_count !== undefined ? cfgBoot.blind_cash_count : cfgBoot.blind_count_tutup_shift) !== false;
      } catch (_) {}
      const bootMeta = _resolveDemoPermsMeta(db, role, effectiveUidBoot, tokenPayload, cfgBoot);
      const resolveBootPerms = () => (Array.isArray(bootMeta.perms) ? bootMeta.perms : []);
      const bootPerms = resolveBootPerms();
      const hasExplicitBootPerms = ['rbac_uid', 'rbac_uname', 'row_hak_akses', 'session_hak_akses', 'session_perms'].includes(bootMeta.source);
      const hasResolvedBootPerms = hasExplicitBootPerms || bootMeta.source === 'custom_role' || bootMeta.source === 'role_override' || bootPerms.length > 0;
      const bootUser = Object.assign({}, tokenPayload || {}, {
        custom_role: (dbUserBoot && dbUserBoot.custom_role) || (tokenPayload && tokenPayload.custom_role) || '',
        jabatan: (dbUserBoot && dbUserBoot.jabatan) || (tokenPayload && tokenPayload.jabatan) || '',
        jadwal_delegated: Boolean(dbUserBoot && (dbUserBoot.jadwal_delegated === true || /^(YA|TRUE|1)$/i.test(String(dbUserBoot.jadwal_delegated || '').trim()))),
        hak_akses: (role !== 'Pemilik' && role !== 'APJ')
          ? (hasResolvedBootPerms ? bootPerms : null)
          : ((effectiveUidBoot && Object.prototype.hasOwnProperty.call(permsMap, effectiveUidBoot) && Array.isArray(permsMap[effectiveUidBoot]))
            ? permsMap[effectiveUidBoot]
            : ((unameBoot && Object.prototype.hasOwnProperty.call(permsMap, unameBoot) && Array.isArray(permsMap[unameBoot]))
              ? permsMap[unameBoot]
              : ((dbUserBoot && _parseDemoPermList(dbUserBoot.hak_akses).length > 0)
                ? _parseDemoPermList(dbUserBoot.hak_akses)
                : ((tokenPayload && _parseDemoPermList(tokenPayload.hak_akses).length > 0)
                  ? _parseDemoPermList(tokenPayload.hak_akses)
                  : null))))
      });
      const hasBootPerm = (mod) => {
        if (role === 'Pemilik' || role === 'APJ') return true;
        return bootPerms.some((p) => {
          const s = String(p || '');
          return s === '*' || s === mod || s.indexOf(mod + ':') === 0;
        });
      };
      const hasAnyBootPerm = (allowedList) => {
        if (role === 'Pemilik' || role === 'APJ') return true;
        return bootPerms.some((p) => {
          const s = String(p || '').trim();
          return s === '*' || allowedList.indexOf(s) !== -1;
        });
      };
      const canSeeDelegatedStaffDir = role !== 'Pemilik' && role !== 'APJ' && bootPerms.some((p) => {
        const s = String(p || '').trim();
        return s === '*' || s === 'users' || s === 'users:jadwal';
      });
      const rawActShift = (db.shift_history || []).find((s) => String(s.status_shift || '').toUpperCase() === 'TERBUKA' && matchBr(s)) || null;
      const bootKonsAllowed = hasBootPerm('konsinyasi') || bootPerms.some((p) => String(p || '').indexOf('faktur:konsinyasi') === 0);
      let bootKonsSummary = { items: [], settlements: [], totals: { qty_terjual: 0, qty_sisa: 0, tagihan_belum_bayar: 0, sudah_dibayar: 0 } };
      if (bootKonsAllowed) {
        const rawKons = _computeDemoKonsinyasiSummary(db, '', activeBr);
        if (role !== 'Pemilik' && role !== 'APJ') {
          bootKonsSummary = {
            items: (rawKons.items || []).map((it) => maskRow(it, role, 'KONSINYASI_ITEM')),
            settlements: (rawKons.settlements || []).map((stRow) => maskRow(stRow, role, 'KONSINYASI_SETTLEMENT')),
            totals: {
              qty_terjual: rawKons.totals ? rawKons.totals.qty_terjual : 0,
              qty_sisa: rawKons.totals ? rawKons.totals.qty_sisa : 0,
              tagihan_belum_bayar: 0,
              sudah_dibayar: 0
            }
          };
        } else {
          bootKonsSummary = rawKons;
        }
      }
      const bootProfSafe = _sanitizeDemoStoreProfileForRole(bootProf, role, db);
      return {
        user: bootUser,
        epoch: db.epoch,
        cabang_id: activeBr,
        factory_reset_clean: Boolean(db._factory_reset_clean),
        store_profile: bootProfSafe,
        rbac_permissions: (role === 'Pemilik' || role === 'APJ') ? permsMap : {},
        staff_directory: (role === 'Pemilik' || role === 'APJ') ? (db.users || []).map((u) => ({
          id_user: u.id_user,
          username: u.username,
          nama_lengkap: u.nama_lengkap,
          role: u.role,
          cabang_id: u.cabang_id || 'ONS-01',
          no_sipa: u.no_sipa || '-',
          masa_berlaku_sipa: u.masa_berlaku_sipa || '-',
          no_hp: String(u.no_hp || '').trim(),
          jabatan: String(u.jabatan || '').trim(),
          custom_role: String(u.custom_role || '').trim(),
          is_buyer_po: u.is_buyer_po === true || /^(YA|TRUE|1)$/i.test(String(u.is_buyer_po || '').trim()),
          jadwal_delegated: u.jadwal_delegated === true || /^(YA|TRUE|1)$/i.test(String(u.jadwal_delegated || '').trim()),
          status_aktif: u.status_aktif || 'AKTIF'
        })) : (canSeeDelegatedStaffDir ? (db.users || []).filter(matchBr).map((u) => ({
          id_user: u.id_user,
          nama_lengkap: u.nama_lengkap,
          role: u.role,
          cabang_id: u.cabang_id || 'ONS-01',
          jabatan: String(u.jabatan || '').trim(),
          custom_role: String(u.custom_role || '').trim(),
          jadwal_delegated: u.jadwal_delegated === true || /^(YA|TRUE|1)$/i.test(String(u.jadwal_delegated || '').trim()),
          status_aktif: u.status_aktif || 'AKTIF'
        })) : []),
        audit_system: _getDemoAuditChecklistState(db, activeBr),
        master_obat: db.master_obat.map((o) => maskRow(o, role)),
        stok_batch: db.stok_batch.filter(matchBr).map((b) => maskRow(b, role)),
        members: (db.members || []).filter(matchBr).map((m) => maskRow(m, role)),
        supplier_pbf: db.supplier_pbf,
        master_dokter: db.master_dokter || [],
        cold_chain: (db.cold_chain || []).filter(matchBr),
        rekam_klinis: (db.rekam_klinis || []).filter(matchBr).map((r) => maskRow(r, role)),
        penjualan: (db.penjualan || []).filter(matchBr).map((p) => Object.assign(maskRow(p, role), { struk_sig: p.no_invoice ? ('DEMOSIG_' + String(p.no_invoice).slice(-6)) : '' })),
        erx_signed_token: (role === 'Pemilik' || role === 'APJ') ? _encodeDemoErxToken(activeBr, '', 30) : '',
        detail_penjualan: enrichedDetails.filter(matchBr),
        mutasi_stok: (db.mutasi_stok || []).filter(matchBr).map((m) => maskRow(m, role)).sort((a, b) => {
          const tb = Date.parse(String(b.timestamp || ''));
          const ta = Date.parse(String(a.timestamp || ''));
          if (Number.isFinite(tb) && Number.isFinite(ta) && tb !== ta) return tb - ta;
          if (Number.isFinite(tb) !== Number.isFinite(ta)) return Number.isFinite(tb) ? 1 : -1;
          return 0;
        }),
        omnichannel_orders: (db.omnichannel_orders || []).filter(matchBr),
        struk_templates: (db.st_template || []).filter((t) => String((t && t.aktif) || 'YA').toUpperCase() === 'YA'),
        faktur_pbf: hasAnyBootPerm(['faktur', 'faktur:daftar', 'faktur:faktur', 'faktur:input', 'faktur:retur']) ? (db.faktur_pbf || []).filter(matchBr).map((f) => maskRow(f, role, 'PEMBELIAN_PBF')) : [],
        konsinyasi_summary: bootKonsSummary,
        jurnal_keuangan: hasBootPerm('finance') ? (db.jurnal_keuangan || []).filter(matchBr).map((j) => maskRow(j, role, 'KEUANGAN_KAS_PAJAK')) : [],
        surat_pesanan: hasAnyBootPerm(['defecta', 'defecta:sp', 'faktur', 'faktur:sp']) ? (db.surat_pesanan || []).filter(matchBr).map((sp) => maskRow(sp, role, 'SURAT_PESANAN')) : [],
        de_dokumen: hasBootPerm('doc-engine') ? (db.de_dokumen || []).filter(matchBr).map((doc) => _maskDemoDocForRole(doc, role)) : [],
        shift_history: (db.shift_history || []).filter(matchBr).map((s) => maskRow(s, role, 'TUKAR_SHIFT_CLOSE', { blindCash: blindCashBoot })),
        active_shift: rawActShift ? maskRow(rawActShift, role, 'TUKAR_SHIFT_CLOSE', { blindCash: blindCashBoot }) : null,
        piutang_pelanggan: (db.piutang_pelanggan || []).filter(matchBr),
        copy_resep: (db.copy_resep || []).filter(matchBr),
        pemeriksaan_pasien: (role === 'Pemilik' || role === 'APJ' || !hasResolvedBootPerms || hasBootPerm('pemeriksaan') || hasBootPerm('klinis'))
          ? (db.pemeriksaan_pasien || []).filter(matchBr).map((p) => maskRow(p, role, 'PEMERIKSAAN_PASIEN', { maskClinical: !(role === 'Pemilik' || role === 'APJ' || hasBootPerm('klinis')) }))
          : [],
        mutasi_cabang: hasBootPerm('gudang:transfer')
          ? (db.mutasi_cabang || []).filter((mc) => {
              if (role === 'Pemilik' || !activeBr || activeBr === 'ALL') return true;
              if (!mc.cabang_asal && !mc.cabang_tujuan && !mc.cabang_id) return true;
              return mc.cabang_asal === activeBr || mc.cabang_tujuan === activeBr || mc.cabang_id === activeBr;
            }).map((mc) => maskRow(mc, role, 'MUTASI_ANTAR_CABANG'))
          : [],
        branch_stock_compare: hasBootPerm('gudang:transfer') ? _computeBranchCompareDemo(db, '') : null,
        shared_sync: _filterDemoSharedSync(db, role, userId, tokenPayload, activeBr),
        schema_sync: {
          app_version: (global.ONS_CONFIG && global.ONS_CONFIG.APP_VERSION) || '18.201.0',
          stamp: 'DEMO_SYNCED',
          synced_at: nowIso,
          sheets_total: 37,
          in_sync: true
        }
      };
    }

    if (action === 'obat.delete') {
      const idDel = String((d && d.id_obat) || '').trim();
      if (!idDel) throw new Error('ID Obat wajib diisi.');
      const target = (db.master_obat || []).find((o) => String(o.id_obat) === idDel);
      if (!target) throw new Error('Data obat tidak ditemukan di katalog.');
      target.status_aktif = 'NONAKTIF';
      target.updated_at = nowIso;
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role,
        cabang_id: cabang, aksi: 'OBAT_DEACTIVATE', entitas: 'MASTER_OBAT', entitas_id: idDel
      });
      db.epoch++;
      saveDb(db);
      return { ok: true, id_obat: idDel, nama_dagang: target.nama_dagang, status_aktif: 'NONAKTIF' };
    }

    if (action === 'pos.syncOfflineQueue') {
      const qItems = Array.isArray(d && d.items) ? d.items : [];
      const synced = [];
      const processedKeys = {};
      const isOwner = role === 'Pemilik';
      const defBrSync = _demoDefBranch();
      qItems.forEach((tx) => {
        try {
          const safeTx = Object.assign({}, tx || {});
          const rawTxBr = String(safeTx.cabang_id || '').trim();
          const baseBrSync = String(cabang || defBrSync).trim() || defBrSync;
          const brAllowed = isOwner ? ((rawTxBr && rawTxBr.toUpperCase() !== 'ALL') ? rawTxBr : baseBrSync) : baseBrSync;
          safeTx.cabang_id = brAllowed;
          if (Array.isArray(safeTx.items)) {
            safeTx.items = safeTx.items.map((it) => (it && typeof it === 'object') ? Object.assign({}, it, { cabang_id: brAllowed }) : it);
          }
          const kSync = String(safeTx.offline_sync_id || safeTx.id_transaksi || safeTx.client_tx_id || '').trim();
          const dedupScopeKey = kSync ? (brAllowed + '::' + kSync) : '';
          if (dedupScopeKey && processedKeys[dedupScopeKey]) {
            synced.push({ ok: true, deduplicated: true, no_invoice: processedKeys[dedupScopeKey], offline_sync_id: safeTx.offline_sync_id });
            return;
          }
          const dupTrx = kSync ? (db.penjualan || []).find((p) => {
            const pCab = String((p && p.cabang_id) || defBrSync).trim() || defBrSync;
            return pCab === brAllowed && (String(p.offline_sync_id || '') === kSync || String(p.id_transaksi || '') === kSync);
          }) : null;
          if (dupTrx) {
            processedKeys[dedupScopeKey] = dupTrx.no_invoice;
            synced.push({ ok: true, deduplicated: true, no_invoice: dupTrx.no_invoice, offline_sync_id: safeTx.offline_sync_id });
            return;
          }
          const res = handleAction('pos.checkout', safeTx, tokenPayload);
          if (dedupScopeKey) processedKeys[dedupScopeKey] = res.no_invoice;
          synced.push({ ok: true, deduplicated: Boolean(res.deduplicated), no_invoice: res.no_invoice, offline_sync_id: safeTx.offline_sync_id || '' });
        } catch (err) {
          synced.push({ ok: false, error: err && err.message ? err.message : String(err), offline_sync_id: (tx && tx.offline_sync_id) || '' });
        }
      });
      return { synced };
    }

    if (action === 'obat.save') {
      if (!d || !String(d.nama_dagang || '').trim()) {
        const eObName = new Error('Nama dagang obat wajib diisi.');
        eObName.statusCode = 400;
        throw eObName;
      }
      const sanitizeNum = (val, def = 0) => _demoCleanNumGlobal(val, def);
      const hasNumInput = (val) => val !== undefined && val !== null && String(val).trim() !== '';
      const parseStrictOptNum = (val, fieldLabel) => {
        if (!hasNumInput(val)) return NaN;
        const parsed = _demoCleanNumGlobal(val, NaN);
        if (!Number.isFinite(parsed)) {
          const eNan = new Error('Format angka tidak valid untuk ' + fieldLabel + '.');
          eNan.statusCode = 400;
          throw eNan;
        }
        return parsed;
      };
      const resolvedObatId = (d.id_obat !== undefined && d.id_obat !== null && String(d.id_obat).trim())
        ? String(d.id_obat).trim()
        : ('OBT-' + String(db.master_obat.length + 1).padStart(3, '0') + '-' + Date.now().toString(36).slice(-3).toUpperCase());
      const existingIdx = db.master_obat.findIndex((o) => String(o.id_obat || '').trim() === resolvedObatId);
      const prevRow = existingIdx >= 0 ? db.master_obat[existingIdx] : null;
      const isSupvObat = role === 'Pemilik' || role === 'APJ';
      const cegahObatSave = _isDemoCegahUbahHargaNonAdminActive(db, cabang);
      let supvPinObatOk = false;
      if (!isSupvObat && prevRow && cegahObatSave) {
        const supPinReq = String((d && (d.supervisor_pin || d.apj_pin || d.pin)) || '').trim();
        if (supPinReq) {
          const hitObSpv = _verifyDemoSupPin(db, supPinReq, d && (d.supervisor_username || d.username), userId, cabang);
          if (!hitObSpv) {
            const errObPin = new Error('PIN Otorisasi APJ/Pemilik salah.');
            errObPin.statusCode = 403;
            throw errObPin;
          }
          supvPinObatOk = true;
        }
      }
      const lockKasirObatPrice = Boolean(!isSupvObat && prevRow && cegahObatSave && !supvPinObatOk);
      if (lockKasirObatPrice) {
        _assertDemoKasirNoPriceChange(prevRow, d);
      }

      const sat1 = lockKasirObatPrice
        ? String(prevRow.satuan_1 || prevRow.satuan_dasar || '').trim()
        : String(d.satuan_1 || d.satuan_dasar || (prevRow && (prevRow.satuan_1 || prevRow.satuan_dasar)) || 'Tablet').trim();
      const sat2 = lockKasirObatPrice
        ? String(prevRow.satuan_2 || prevRow.satuan_sedang || '').trim()
        : String(d.satuan_2 !== undefined && d.satuan_2 !== null ? d.satuan_2 : (d.satuan_sedang !== undefined && d.satuan_sedang !== null ? d.satuan_sedang : (prevRow ? (prevRow.satuan_2 || prevRow.satuan_sedang || '') : ''))).trim();
      const sat3 = lockKasirObatPrice
        ? String(prevRow.satuan_3 || prevRow.satuan_besar || '').trim()
        : String(d.satuan_3 !== undefined && d.satuan_3 !== null ? d.satuan_3 : (d.satuan_besar !== undefined && d.satuan_besar !== null ? d.satuan_besar : (prevRow ? (prevRow.satuan_3 || prevRow.satuan_besar || '') : ''))).trim();

      const rawRas2 = hasNumInput(d.rasio_2) ? d.rasio_2 : (hasNumInput(d.rasio_sedang) ? d.rasio_sedang : undefined);
      const rawRas3 = hasNumInput(d.rasio_3) ? d.rasio_3 : (hasNumInput(d.rasio_besar) ? d.rasio_besar : undefined);
      const ras2 = lockKasirObatPrice
        ? Math.max(1, sanitizeNum(prevRow.rasio_2 !== undefined && prevRow.rasio_2 !== '' ? prevRow.rasio_2 : prevRow.rasio_sedang, 1))
        : (rawRas2 !== undefined
          ? (() => { const n = parseStrictOptNum(rawRas2, 'rasio_2'); return sat2 ? Math.max(1, n) : 1; })()
          : (sat2 ? Math.max(1, sanitizeNum(prevRow ? (prevRow.rasio_2 || prevRow.rasio_sedang) : 1, 1)) : 1));
      const ras3 = lockKasirObatPrice
        ? Math.max(1, sanitizeNum(prevRow.rasio_3 !== undefined && prevRow.rasio_3 !== '' ? prevRow.rasio_3 : prevRow.rasio_besar, 1))
        : (rawRas3 !== undefined
          ? (() => { const n = parseStrictOptNum(rawRas3, 'rasio_3'); return sat3 ? Math.max(1, n) : 1; })()
          : (sat3 ? Math.max(1, sanitizeNum(prevRow ? (prevRow.rasio_3 || prevRow.rasio_besar) : 1, 1)) : 1));

      const rawHrg1 = hasNumInput(d.harga_jual_1) ? d.harga_jual_1 : (hasNumInput(d.harga_umum) ? d.harga_umum : undefined);
      const hasHrg1 = rawHrg1 !== undefined;
      const hrg1 = lockKasirObatPrice
        ? sanitizeNum(prevRow.harga_jual_1 !== undefined && prevRow.harga_jual_1 !== '' ? prevRow.harga_jual_1 : prevRow.harga_umum, 0)
        : (hasHrg1
          ? parseStrictOptNum(rawHrg1, 'harga_jual_1')
          : (prevRow ? sanitizeNum(prevRow.harga_jual_1 !== undefined && prevRow.harga_jual_1 !== '' ? prevRow.harga_jual_1 : prevRow.harga_umum, 0) : 0));
      const defHrg2 = (sat2 && ras2 > 1) ? Math.round(hrg1 * ras2) : 0;
      const defHrg3 = (sat3 && ras3 > 1) ? Math.round(hrg1 * ras3) : 0;
      const rawHrg2 = hasNumInput(d.harga_jual_2) ? d.harga_jual_2 : (hasNumInput(d.harga_sedang) ? d.harga_sedang : (hasNumInput(d.harga_strip) ? d.harga_strip : undefined));
      const hasHrg2 = rawHrg2 !== undefined;
      const oldHrg2 = prevRow ? (prevRow.harga_jual_2 !== undefined && prevRow.harga_jual_2 !== '' ? prevRow.harga_jual_2 : (prevRow.harga_sedang !== undefined && prevRow.harga_sedang !== '' ? prevRow.harga_sedang : prevRow.harga_strip)) : undefined;
      const parsedRawHrg2 = (!lockKasirObatPrice && hasHrg2) ? parseStrictOptNum(rawHrg2, 'harga_jual_2') : NaN;
      const hrg2 = lockKasirObatPrice
        ? sanitizeNum(oldHrg2, 0)
        : (sat2 ? (hasHrg2 ? parsedRawHrg2 : sanitizeNum(oldHrg2 !== undefined && oldHrg2 !== '' ? oldHrg2 : defHrg2, 0)) : 0);
      const rawHrg3 = hasNumInput(d.harga_jual_3) ? d.harga_jual_3 : (hasNumInput(d.harga_besar) ? d.harga_besar : (hasNumInput(d.harga_box) ? d.harga_box : undefined));
      const hasHrg3 = rawHrg3 !== undefined;
      const oldHrg3 = prevRow ? (prevRow.harga_jual_3 !== undefined && prevRow.harga_jual_3 !== '' ? prevRow.harga_jual_3 : (prevRow.harga_besar !== undefined && prevRow.harga_besar !== '' ? prevRow.harga_besar : prevRow.harga_box)) : undefined;
      const parsedRawHrg3 = (!lockKasirObatPrice && hasHrg3) ? parseStrictOptNum(rawHrg3, 'harga_jual_3') : NaN;
      const hrg3 = lockKasirObatPrice
        ? sanitizeNum(oldHrg3, 0)
        : (sat3 ? (hasHrg3 ? parsedRawHrg3 : sanitizeNum(oldHrg3 !== undefined && oldHrg3 !== '' ? oldHrg3 : defHrg3, 0)) : 0);
      if (lockKasirObatPrice && ((d.satuan_2 !== undefined && !sat2 && hrg2 > 0) || (d.satuan_3 !== undefined && !sat3 && hrg3 > 0))) {
        const errTierClr = new Error('Akses ditolak: Non-admin dilarang mengubah harga jual obat.');
        errTierClr.statusCode = 403;
        throw errTierClr;
      }

      const hasHppAvgInp = hasNumInput(d.hpp_avg);
      const hasHppLastInp = hasNumInput(d.hpp_terakhir);
      const prevHppAvg = prevRow ? sanitizeNum(prevRow.hpp_avg !== undefined && prevRow.hpp_avg !== '' ? prevRow.hpp_avg : prevRow.hpp_terakhir, 0) : 0;
      const prevHppLast = prevRow ? sanitizeNum(prevRow.hpp_terakhir !== undefined && prevRow.hpp_terakhir !== '' ? prevRow.hpp_terakhir : prevRow.hpp_avg, 0) : 0;
      const hppAvgVal = !isSupvObat
        ? (prevRow ? prevHppAvg : 0)
        : (hasHppAvgInp ? parseStrictOptNum(d.hpp_avg, 'hpp_avg') : (hasHppLastInp && !prevRow ? parseStrictOptNum(d.hpp_terakhir, 'hpp_terakhir') : prevHppAvg));
      const hppLastVal = !isSupvObat
        ? (prevRow ? prevHppLast : 0)
        : (hasHppLastInp ? parseStrictOptNum(d.hpp_terakhir, 'hpp_terakhir') : (hasHppAvgInp && !prevRow ? hppAvgVal : prevHppLast));
      const resolveTierPrice = (fieldKey, label) => {
        const exVal = prevRow && prevRow[fieldKey] !== undefined ? prevRow[fieldKey] : '';
        if (lockKasirObatPrice) return exVal;
        const rawVal = d[fieldKey];
        if (!hasNumInput(rawVal)) return exVal;
        return parseStrictOptNum(rawVal, label);
      };
      const hrgMemberVal = resolveTierPrice('harga_member', 'harga_member');
      const hrgGrosirVal = resolveTierPrice('harga_grosir', 'harga_grosir');
      const minQtyGrosirVal = resolveTierPrice('min_qty_grosir', 'min_qty_grosir');
      const hrgFaskesVal = resolveTierPrice('harga_faskes', 'harga_faskes');

      if (hrg1 < 0 || hrg2 < 0 || hrg3 < 0 || hppAvgVal < 0 || hppLastVal < 0 || Number(hrgMemberVal || 0) < 0 || Number(hrgGrosirVal || 0) < 0 || Number(hrgFaskesVal || 0) < 0) {
        const eNegOb = new Error('Harga jual dan HPP tidak boleh bernilai negatif.');
        eNegOb.statusCode = 400;
        throw eNegOb;
      }

      const payloadObat = {
        id_obat: resolvedObatId,
        kode_kfa: d.kode_kfa !== undefined ? d.kode_kfa : (prevRow ? (prevRow.kode_kfa || '') : ''),
        nama_dagang: String(d.nama_dagang).trim(),
        zat_aktif: d.zat_aktif !== undefined ? d.zat_aktif : (prevRow ? (prevRow.zat_aktif || '') : ''),
        kekuatan: d.kekuatan !== undefined ? d.kekuatan : (prevRow ? (prevRow.kekuatan || '') : ''),
        golongan_bpom: String(!isSupvObat
          ? (prevRow ? (prevRow.golongan_bpom || 'BEBAS') : 'BEBAS')
          : (d.golongan_bpom || (prevRow ? prevRow.golongan_bpom : '') || 'BEBAS')).trim().toUpperCase() || 'BEBAS',
        kategori: d.kategori !== undefined ? d.kategori : (prevRow ? (prevRow.kategori || '') : ''),
        bentuk_sediaan: d.bentuk_sediaan !== undefined ? d.bentuk_sediaan : (prevRow && prevRow.bentuk_sediaan ? prevRow.bentuk_sediaan : sat1),
        nie_bpom: d.nie_bpom !== undefined ? d.nie_bpom : (prevRow ? (prevRow.nie_bpom || '') : ''),
        pabrikan: d.pabrikan !== undefined ? String(d.pabrikan || '').trim() : (prevRow ? String(prevRow.pabrikan || '').trim() : ''),
        suhu_simpan: d.suhu_simpan || (prevRow ? prevRow.suhu_simpan : '') || 'Suhu Ruang (15-25°C)',
        rak_lokasi: d.rak_lokasi || (prevRow ? prevRow.rak_lokasi : '') || 'RAK-A1',
        satuan_1: sat1,
        satuan_2: sat2,
        rasio_2: ras2,
        satuan_3: sat3,
        rasio_3: ras3,
        harga_jual_1: hrg1,
        harga_jual_2: hrg2,
        harga_jual_3: hrg3,
        satuan_dasar: sat1,
        satuan_sedang: sat2,
        rasio_sedang: ras2,
        satuan_besar: sat3,
        rasio_besar: ras3,
        stok_min: (d.stok_min !== undefined)
          ? ((d.stok_min !== null && String(d.stok_min).trim() !== '' && sanitizeNum(d.stok_min, 0) > 0) ? sanitizeNum(d.stok_min, 0) : '')
          : (prevRow && prevRow.stok_min !== undefined ? prevRow.stok_min : ''),
        stok_max: (d.stok_max !== undefined)
          ? ((d.stok_max !== null && String(d.stok_max).trim() !== '' && sanitizeNum(d.stok_max, 0) > 0) ? sanitizeNum(d.stok_max, 0) : '')
          : (prevRow && prevRow.stok_max !== undefined ? prevRow.stok_max : ''),
        hpp_avg: hppAvgVal,
        hpp_terakhir: hppLastVal,
        harga_umum: hrg1,
        harga_sedang: hrg2,
        harga_besar: hrg3,
        harga_strip: hrg2,
        harga_box: hrg3,
        harga_member: hrgMemberVal,
        harga_grosir: hrgGrosirVal,
        min_qty_grosir: minQtyGrosirVal,
        harga_faskes: hrgFaskesVal,
        pbf_utama: d.pbf_utama !== undefined ? String(d.pbf_utama || '').trim() : (prevRow ? String(prevRow.pbf_utama || '').trim() : ''),
        status_aktif: String(d.status_aktif || (prevRow ? prevRow.status_aktif : '') || 'AKTIF').trim().toUpperCase() || 'AKTIF',
        substitusi_ids: d.substitusi_ids !== undefined ? d.substitusi_ids : (prevRow ? (prevRow.substitusi_ids || '') : ''),
        updated_at: nowIso
      };
      const item = Object.assign({}, prevRow || {}, payloadObat);

      if (existingIdx >= 0) db.master_obat[existingIdx] = item;
      else db.master_obat.push(item);

      const initBatchStok = Number(d.stok || 0);
      const hasExplicitSeedBatchMeta = Boolean((d.no_batch !== undefined && String(d.no_batch).trim()) || (d.tgl_kadaluarsa !== undefined && String(d.tgl_kadaluarsa).trim()));
      if (existingIdx < 0 && isSupvObat && isFinite(initBatchStok) && initBatchStok > 0 && hasExplicitSeedBatchMeta) {
        if (!Array.isArray(db.stok_batch)) db.stok_batch = [];
        const seedCab = String((d && d.cabang_id) || cabang || 'ONS-01').trim() || 'ONS-01';
        const hasAnySeed = db.stok_batch.some((b) => String(b.id_obat || '') === resolvedObatId && (String(b.cabang_id || 'ONS-01').trim() || 'ONS-01') === seedCab);
        if (!hasAnySeed) {
          const normSeedEd = _normalizeDateIsoDemo(d.tgl_kadaluarsa);
          const seedQty = Math.round(initBatchStok);
          if (seedQty > 0) {
            const seedBtId = 'BT-INIT-' + resolvedObatId;
            const seedBtNo = String(d.no_batch || 'BATCH-AWAL').trim();
            const seedBtEd = (normSeedEd && normSeedEd >= _todayWitaDemo(nowDt.getTime())) ? normSeedEd : _addDaysWitaDemo(730, nowDt.getTime());
            db.stok_batch.push({
              id_batch: seedBtId,
              id_obat: resolvedObatId,
              cabang_id: seedCab,
              no_batch: seedBtNo,
              tgl_kadaluarsa: seedBtEd,
              qty_awal: seedQty,
              qty_sisa: seedQty,
              qty_karantina: 0,
              status_batch: 'AKTIF',
              hpp_beli: Math.max(0, Number(hppAvgVal || hppLastVal || 0))
            });
            if (!Array.isArray(db.mutasi_stok)) db.mutasi_stok = [];
            db.mutasi_stok.unshift({
              id_mutasi: 'MSK-INIT-' + Date.now().toString(36),
              timestamp: nowIso,
              cabang_id: seedCab,
              id_obat: resolvedObatId,
              nama_dagang: item.nama_dagang || resolvedObatId,
              id_batch: seedBtId,
              no_batch: seedBtNo,
              tgl_kadaluarsa: seedBtEd,
              jenis_mutasi: 'SALDO_AWAL',
              qty_ubah: seedQty,
              stok_akhir: seedQty,
              referensi_id: seedBtId,
              user_id: userId,
              catatan: 'Stok awal dari Master Obat'
            });
            _syncDemoMasterStockAndEd(db, [resolvedObatId], seedCab);
          }
        }
      }
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { item: maskRow(item, role) };
    }

    if (action === 'obat.updatePrices') {
      if (role !== 'Pemilik' && role !== 'APJ' && _isDemoCegahUbahHargaNonAdminActive(db, cabang)) {
        const supPinUpdP = String((d && (d.supervisor_pin || d.apj_pin || d.pin)) || '').trim();
        if (!supPinUpdP) {
          const ePrUpd = new Error('Akses ditolak: Non-admin dilarang mengubah harga jual obat.');
          ePrUpd.statusCode = 403;
          throw ePrUpd;
        }
        const spvUpdOk = _verifyDemoSupPin(db, supPinUpdP, d && (d.supervisor_username || d.username), userId, cabang);
        if (!spvUpdOk) {
          const ePrPin = new Error('PIN Otorisasi APJ/Pemilik salah.');
          ePrPin.statusCode = 403;
          throw ePrPin;
        }
      }
      const list = Array.isArray(d.items) ? d.items : (d.id_obat ? [d] : []);
      if (!list.length) throw new Error('Daftar perubahan harga obat kosong.');
      const updatedRows = [];
      list.forEach((p) => {
        if (!p || !p.id_obat) return;
        const idx = db.master_obat.findIndex((o) => o.id_obat === p.id_obat);
        if (idx < 0) return;
        const m = db.master_obat[idx];
        const isOmittedPr = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
        const safeOptNum = (v, label) => {
          if (isOmittedPr(v)) return NaN;
          const n = _demoCleanNumGlobal(v, NaN);
          if (!Number.isFinite(n) || n < 0) {
            const ePrBad = new Error('Format atau nilai harga tidak valid untuk ' + label + '.');
            ePrBad.statusCode = 400;
            throw ePrBad;
          }
          return n;
        };
        const pickPriceVal = (keys, label) => {
          for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            if (Object.prototype.hasOwnProperty.call(p, k) && !isOmittedPr(p[k])) {
              return safeOptNum(p[k], label);
            }
          }
          return NaN;
        };
        const pickCurPrice = (keys, def) => {
          for (let i = 0; i < keys.length; i++) {
            const v = m[keys[i]];
            if (!isOmittedPr(v)) {
              const n = _demoCleanNumGlobal(v, NaN);
              if (Number.isFinite(n)) return n;
            }
          }
          return def;
        };
        let h1 = Math.round(pickCurPrice(['harga_umum', 'harga_jual_1'], 0));
        const r1 = pickPriceVal(['harga_jual_1', 'harga_umum'], 'harga_jual_1');
        if (Number.isFinite(r1)) h1 = Math.round(r1);

        let h2 = Math.round(pickCurPrice(['harga_sedang', 'harga_jual_2', 'harga_strip'], 0));
        const r2 = pickPriceVal(['harga_jual_2', 'harga_sedang', 'harga_strip'], 'harga_jual_2');
        if (Number.isFinite(r2)) h2 = Math.round(r2);

        let h3 = Math.round(pickCurPrice(['harga_besar', 'harga_jual_3', 'harga_box'], 0));
        const r3 = pickPriceVal(['harga_jual_3', 'harga_besar', 'harga_box'], 'harga_jual_3');
        if (Number.isFinite(r3)) h3 = Math.round(r3);

        m.harga_umum = h1 || 0;
        m.harga_sedang = h2 || 0;
        m.harga_besar = h3 || 0;
        m.harga_jual_1 = m.harga_umum;
        m.harga_jual_2 = m.harga_sedang;
        m.harga_jual_3 = m.harga_besar;
        m.harga_strip = m.harga_sedang;
        m.harga_box = m.harga_besar;

        const rMem = pickPriceVal(['harga_member'], 'harga_member');
        if (Number.isFinite(rMem)) m.harga_member = Math.round(rMem);

        const rGro = pickPriceVal(['harga_grosir'], 'harga_grosir');
        if (Number.isFinite(rGro)) m.harga_grosir = Math.round(rGro);

        const rMinGro = pickPriceVal(['min_qty_grosir'], 'min_qty_grosir');
        if (Number.isFinite(rMinGro)) {
          if (rMinGro < 1) {
            const eMinG = new Error('Minimal qty grosir harus >= 1.');
            eMinG.statusCode = 400;
            throw eMinG;
          }
          m.min_qty_grosir = Math.round(rMinGro);
        }

        const rFas = pickPriceVal(['harga_faskes'], 'harga_faskes');
        if (Number.isFinite(rFas)) m.harga_faskes = Math.round(rFas);

        m.updated_at = nowIso;
        updatedRows.push({
          id_obat: m.id_obat,
          nama_dagang: m.nama_dagang,
          harga_jual_1: m.harga_jual_1,
          harga_jual_2: m.harga_jual_2,
          harga_jual_3: m.harga_jual_3,
          harga_umum: m.harga_umum,
          harga_sedang: m.harga_sedang,
          harga_besar: m.harga_besar,
          harga_member: m.harga_member || 0,
          harga_grosir: m.harga_grosir || 0,
          min_qty_grosir: m.min_qty_grosir || 10,
          harga_faskes: m.harga_faskes || 0
        });
      });
      if (!updatedRows.length) throw new Error('Produk Master Obat tidak ditemukan untuk pembaruan harga.');
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(),
        timestamp: nowIso,
        user_id: userId,
        role,
        cabang_id: cabang,
        aksi: 'OBAT_PRICE_ANALYSER_UPDATE',
        entitas: 'MASTER_OBAT',
        entitas_id: updatedRows.map((x) => x.id_obat).slice(0, 5).join(','),
        diff_sesudah_json: JSON.stringify({ count: updatedRows.length, reason: String(d.catatan || 'Analisa Harga & Margin') })
      });
      db.epoch++;
      saveDb(db);
      return { updated: updatedRows.length, items: updatedRows };
    }

    if (action === 'obat.updateBatch') {
      const list = Array.isArray(d.items) ? d.items : [];
      if (!list.length) {
        const eUbEmpty = new Error('Daftar data obat untuk batch update kosong.');
        eUbEmpty.statusCode = 400;
        throw eUbEmpty;
      }
      const isKasirBulkActor = role !== 'Pemilik' && role !== 'APJ';
      if (isKasirBulkActor) {
        list.forEach((p) => {
          if (!p || !p.id_obat) return;
          const hasHppAttempt = (p.hpp_avg !== undefined && p.hpp_avg !== null && String(p.hpp_avg).trim() !== '')
            || (p.hpp_terakhir !== undefined && p.hpp_terakhir !== null && String(p.hpp_terakhir).trim() !== '')
            || (p.hpp !== undefined && p.hpp !== null && String(p.hpp).trim() !== '');
          if (hasHppAttempt) {
            const eHpp = new Error('AKSES DITOLAK: Peran ' + role + ' tidak berhak mengubah HPP obat melalui update batch.');
            eHpp.statusCode = 403;
            throw eHpp;
          }
          if (p.golongan_bpom !== undefined && String(p.golongan_bpom).trim() !== '') {
            const curOb = db.master_obat.find((o) => String(o.id_obat) === String(p.id_obat));
            if (curOb) {
              const curGolUp = String(curOb.golongan_bpom || 'BEBAS').trim().toUpperCase();
              const reqGolUp = String(p.golongan_bpom).trim().toUpperCase();
              if (reqGolUp !== curGolUp) {
                const eGol = new Error('AKSES DITOLAK: Peran ' + role + ' tidak berhak mengubah golongan_bpom melalui update batch.');
                eGol.statusCode = 403;
                throw eGol;
              }
            }
          }
        });
      }
      let updatedCount = 0;
      list.forEach((p) => {
        if (!p || !p.id_obat) return;
        const idx = db.master_obat.findIndex((o) => String(o.id_obat) === String(p.id_obat));
        if (idx < 0) return;
        const m = db.master_obat[idx];
        if (p.golongan_bpom && !isKasirBulkActor) m.golongan_bpom = p.golongan_bpom;
        if (p.kategori) m.kategori = p.kategori;
        if (p.bentuk_sediaan) m.bentuk_sediaan = p.bentuk_sediaan;
        if (p.rak_lokasi !== undefined && p.rak_lokasi !== '') m.rak_lokasi = String(p.rak_lokasi).trim();
        if (p.pbf_utama !== undefined && p.pbf_utama !== '') m.pbf_utama = String(p.pbf_utama).trim();
        if (p.suhu_simpan !== undefined && p.suhu_simpan !== '') m.suhu_simpan = String(p.suhu_simpan).trim();
        if (p.status_aktif) m.status_aktif = String(p.status_aktif).toUpperCase();
        m.updated_at = nowIso;
        updatedCount++;
      });
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(),
        timestamp: nowIso,
        user_id: userId,
        role,
        cabang_id: cabang,
        aksi: 'OBAT_BATCH_UPDATE',
        entitas: 'MASTER_OBAT',
        entitas_id: 'BATCH-' + updatedCount,
        diff_sesudah_json: JSON.stringify({ count: updatedCount, reason: String(d.catatan || 'Sinkronisasi Otomatis') })
      });
      db.epoch++;
      saveDb(db);
      return { success: true, count: updatedCount };
    }

    if (action === 'pos.checkout') {
      const itemsReq = Array.isArray(d.items) ? d.items : [];
      if (!itemsReq.length) throw new Error('Keranjang POS masih kosong.');
      const _assertDemoOptFiniteNum = (val, label) => {
        if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) return 0;
        const n = Number(val);
        if (!Number.isFinite(n)) {
          const eNanCo = new Error('Format angka tidak valid untuk ' + label + '.');
          eNanCo.statusCode = 400;
          throw eNanCo;
        }
        return n;
      };
      itemsReq.forEach((it) => {
        const rawQty = Number(it && it.qty);
        if (!it || !it.id_obat || !Number.isFinite(rawQty) || rawQty <= 0) {
          const errQty = new Error('Qty item kasir harus berupa angka lebih dari 0.');
          errQty.statusCode = 400;
          throw errQty;
        }
        const matchedObat = (db.master_obat || []).find((o) => String(o.id_obat) === String(it.id_obat));
        if (!matchedObat) {
          const errUnkOb = new Error('Obat tidak ditemukan di Master Obat: ' + String(it.id_obat));
          errUnkOb.statusCode = 400;
          throw errUnkOb;
        }
        if (it.diskon_item !== undefined) _assertDemoOptFiniteNum(it.diskon_item, 'diskon_item');
        if (it.harga_jual !== undefined) _assertDemoOptFiniteNum(it.harga_jual, 'harga_jual');
      });
      _assertDemoOptFiniteNum(d.diskon_total, 'diskon_total');
      _assertDemoOptFiniteNum(d.redeem_poin, 'redeem_poin');
      _assertDemoOptFiniteNum(d.biaya_servis, 'biaya_servis');
      _assertDemoOptFiniteNum(d.biaya_embalase, 'biaya_embalase');
      _assertDemoOptFiniteNum(d.ongkos_kirim, 'ongkos_kirim');
      _assertDemoOptFiniteNum(d.biaya_lainnya, 'biaya_lainnya');
      _assertDemoOptFiniteNum(d.pajak_ppn, 'pajak_ppn');
      _assertDemoOptFiniteNum(d.pembulatan, 'pembulatan');
      _assertDemoOptFiniteNum(d.dp_bayar, 'dp_bayar');
      _assertDemoOptFiniteNum(d.tunai_diterima, 'tunai_diterima');
      _assertDemoOptFiniteNum(d.tempo_hari, 'tempo_hari');
      const syncKey = String(d.offline_sync_id || d.request_id || d.client_tx_id || '').trim();
      if (syncKey) {
        const existingTrx = (db.penjualan || []).find((p) => {
          const pCab = String((p && p.cabang_id) || 'ONS-01').trim() || 'ONS-01';
          return pCab === cabang && (String(p.offline_sync_id || '') === syncKey || String(p.id_transaksi || '') === syncKey);
        });
        if (existingTrx) {
          return {
            ok: true,
            deduplicated: true,
            penjualan: maskRow(existingTrx, role),
            detail: (db.detail_penjualan || []).filter((dt) => dt.id_transaksi === existingTrx.id_transaksi).map((dr) => maskRow(dr, role)),
            no_invoice: existingTrx.no_invoice,
            struk_sig: 'DEMOSIG_' + String(existingTrx.no_invoice).slice(-6)
          };
        }
      }
      const reqTrxIdDemo = String((d && d.id_transaksi) || '').trim();
      if (reqTrxIdDemo && (db.penjualan || []).some((x) => String((x && x.id_transaksi) || '') === reqTrxIdDemo)) {
        const errDupTrx = new Error('ID transaksi ' + reqTrxIdDemo + ' sudah terdaftar. Transaksi ganda ditolak.');
        errDupTrx.statusCode = 409;
        throw errDupTrx;
      }
      let demoStoreCfg = {};
      const demoStoreProf = _getDemoStoreProfile(db, cabang);
      try { demoStoreCfg = (demoStoreProf && demoStoreProf.config_json) ? JSON.parse(demoStoreProf.config_json) : {}; } catch (_) {}
      const allowNegativeStock = Boolean(demoStoreCfg && demoStoreCfg.allow_negative_stock);
      const maxKasirDiscDemo = demoStoreCfg.max_kasir_discount_pct !== undefined ? Number(demoStoreCfg.max_kasir_discount_pct) : 10;
      const cegahRugiDemo = demoStoreCfg.cegah_penjualan_rugi !== false;
      const defaultPlafonDemo = Math.max(0, Number(demoStoreCfg.default_plafon_kredit || 2000000));
      const isSupv = role === 'Pemilik' || role === 'APJ';
      let verifiedDemoPinName = '';
      if (d.supervisor_pin && String(d.supervisor_pin).trim()) {
        const pinInDemo = String(d.supervisor_pin).trim();
        const hitSup = _verifyDemoSupPin(db, pinInDemo, d.supervisor_username || d.username, userId, cabang);
        if (!hitSup) throw new Error('PIN Otorisasi APJ/Pemilik salah (Demo PIN: 123456).');
        verifiedDemoPinName = hitSup.nama_lengkap + ' (PIN Verified)';
      }
      const reqMemIdPre = String(d.id_member || '').trim();
      const memCheckDemo = (reqMemIdPre && reqMemIdPre !== 'UMUM')
        ? (db.members || []).find((m) => String(m.id_member) === reqMemIdPre && (String(m.cabang_id || 'ONS-01').trim() || 'ONS-01') === cabang)
        : null;
      const fallbackTierDemo = memCheckDemo ? 'MEMBER' : 'UMUM';
      let tierHarga = String(d.tier_harga || fallbackTierDemo).toUpperCase();
      if (tierHarga === 'MEMBER' && !memCheckDemo) tierHarga = 'UMUM';
      if (tierHarga === 'FASKES' || tierHarga === 'GROSIR') {
        if (!isSupv && !verifiedDemoPinName) {
          if (d.supervisor_pin && String(d.supervisor_pin).trim()) {
            const errTier = new Error('Tier harga ' + tierHarga + ' memerlukan otorisasi PIN APJ/Pemilik.');
            errTier.statusCode = 403;
            throw errTier;
          }
          tierHarga = fallbackTierDemo;
        }
      } else if (tierHarga !== 'MEMBER' && tierHarga !== 'UMUM') {
        tierHarga = fallbackTierDemo;
      }
      const _checkDemoCalYmd = (yr, mo, dy, rawLabel) => {
        const uMs = Date.UTC(yr, mo - 1, dy);
        const chk = new Date(uMs);
        if (!Number.isFinite(uMs) || chk.getUTCFullYear() !== yr || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== dy) {
          const errCalDt = new Error('Tanggal transaksi tidak valid: ' + rawLabel);
          errCalDt.statusCode = 400;
          throw errCalDt;
        }
        return uMs;
      };
      const _throwBadFmtTx = (rawLbl) => {
        const errFmtDt = new Error('Format tanggal transaksi tidak valid (gunakan YYYY-MM-DD): ' + rawLbl);
        errFmtDt.statusCode = 400;
        throw errFmtDt;
      };
      let txIsoYmd = witaToday;
      let txNowIso = nowIso;
      if (d.tgl_transaksi instanceof Date) {
        if (isNaN(d.tgl_transaksi.getTime())) _throwBadFmtTx(String(d.tgl_transaksi));
        txIsoYmd = _witaYmdDemo(d.tgl_transaksi);
        txNowIso = _toWitaIsoWithCurrentTimeDemo(d.tgl_transaksi, nowDt);
      } else {
        const txDateRaw = String(d.tgl_transaksi === undefined || d.tgl_transaksi === null ? '' : d.tgl_transaksi).trim();
        if (txDateRaw) {
          const mPlain = txDateRaw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
          const mTs = mPlain ? null : txDateRaw.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/i);
          if (!mPlain && !mTs) _throwBadFmtTx(txDateRaw);
          const mUse = mPlain || mTs;
          _checkDemoCalYmd(Number(mUse[1]), Number(mUse[2]), Number(mUse[3]), mUse[1] + '-' + mUse[2] + '-' + mUse[3]);
          if (mPlain) {
            txIsoYmd = txDateRaw;
            txNowIso = (txIsoYmd !== witaToday) ? _toWitaIsoWithCurrentTimeDemo(txIsoYmd, nowDt) : nowIso;
          } else {
            const hh = Number(mTs[4]), mi = Number(mTs[5]), ss = mTs[6] !== undefined ? Number(mTs[6]) : 0;
            if (hh > 23 || mi > 59 || ss > 59) _throwBadFmtTx(txDateRaw);
            const tzRaw = mTs[7] || '';
            if (tzRaw) {
              let offNorm = 'Z';
              if (tzRaw.toUpperCase() !== 'Z') {
                const offDigits = tzRaw.slice(1).replace(':', '');
                const offH = Number(offDigits.slice(0, 2));
                const offM = Number(offDigits.slice(2, 4));
                if (offH > 23 || offM > 59) _throwBadFmtTx(txDateRaw);
                offNorm = tzRaw.slice(0, 1) + String(offH).padStart(2, '0') + ':' + String(offM).padStart(2, '0');
              }
              const canonIso = `${mTs[1]}-${mTs[2]}-${mTs[3]}T${mTs[4]}:${mTs[5]}:${mTs[6] || '00'}${offNorm}`;
              const parsedMs = Date.parse(canonIso);
              if (!Number.isFinite(parsedMs)) {
                const errCalDt = new Error('Tanggal transaksi tidak valid: ' + txDateRaw);
                errCalDt.statusCode = 400;
                throw errCalDt;
              }
              txIsoYmd = _witaYmdDemo(new Date(parsedMs)) || txDateRaw.slice(0, 10);
              txNowIso = _toWitaIsoWithCurrentTimeDemo(canonIso, nowDt);
            } else {
              txIsoYmd = `${mTs[1]}-${mTs[2]}-${mTs[3]}`;
              txNowIso = `${txIsoYmd}T${mTs[4]}:${mTs[5]}:${mTs[6] || '00'}+08:00`;
            }
          }
        }
      }
      const tgParts = txIsoYmd.split('-').map(Number);
      const tgUtc = _checkDemoCalYmd(tgParts[0], tgParts[1], tgParts[2], txIsoYmd);
      if (txIsoYmd > witaToday) {
        const errFutDt = new Error('Tanggal transaksi (' + txIsoYmd + ') tidak boleh melebihi hari ini (' + witaToday + ' WITA).');
        errFutDt.statusCode = 400;
        throw errFutDt;
      }
      if (txIsoYmd !== witaToday && !isSupv) {
        const tdParts = witaToday.split('-').map(Number);
        const backDays = Math.round((Date.UTC(tdParts[0], tdParts[1] - 1, tdParts[2]) - tgUtc) / 86400000);
        if (!String(d.offline_sync_id || '').trim()) {
          const errSyncReq = new Error('Backdate transaksi hanya diizinkan untuk sinkronisasi offline atau oleh APJ/Pemilik.');
          errSyncReq.statusCode = 403;
          throw errSyncReq;
        }
        if (backDays > 7) {
          const errBackMax = new Error('Sinkronisasi offline maksimal 7 hari ke belakang (tanggal ' + txIsoYmd + ').');
          errBackMax.statusCode = 403;
          throw errBackMax;
        }
      }
      const txPerDemo = txIsoYmd.slice(0, 7);
      _assertDemoPeriodNotLocked(db, txPerDemo, cabang);

      const DEMO_POS_METODE_WHITELIST = ['TUNAI', 'QRIS', 'TRANSFER', 'TRANSFER_BANK', 'EDC', 'DEBIT', 'KREDIT', 'SPLIT', 'PIUTANG', 'TEMPO', 'NON_TUNAI', 'E_WALLET', 'EWALLET'];
      const metodeBayar = String(d.metode_bayar || 'TUNAI').toUpperCase();
      if (DEMO_POS_METODE_WHITELIST.indexOf(metodeBayar) === -1) {
        const errMet = new Error('Metode bayar tidak dikenal: ' + metodeBayar);
        errMet.statusCode = 400;
        throw errMet;
      }

      // Pra-validasi stok FEFO kumulatif per id_obat layak jual SEBELUM validasi SPLIT/TUNAI/plafon/ANTI-RUGI
      const cumNeededByObatDemo = {};
      const pendingInitBatchesDemo = {};
      itemsReq.forEach((it) => {
        const oid = String(it.id_obat || '');
        const obat = db.master_obat.find((o) => o.id_obat === oid) || {};
        const rawItemQty = Number(it.qty);
        if (!Number.isFinite(rawItemQty) || rawItemQty <= 0) {
          const qErr = new Error('Qty item kasir tidak valid.');
          qErr.statusCode = 400;
          throw qErr;
        }
        const pricedPreF = _resolveDemoCheckoutItemPricing(obat, it, tierHarga);
        const rawNeededBase = Number((rawItemQty * pricedPreF.faktor).toFixed(4));
        const qtyNeeded = Math.round(rawNeededBase);
        if (qtyNeeded <= 0 || Math.abs(rawNeededBase - qtyNeeded) > 1e-4) {
          const qFracErr = new Error('Qty penjualan tidak valid atau menghasilkan unit dasar pecahan untuk ' + (obat.nama_dagang || oid));
          qFracErr.statusCode = 400;
          throw qFracErr;
        }
        cumNeededByObatDemo[oid] = (cumNeededByObatDemo[oid] || 0) + qtyNeeded;
        let availSellable = 0;
        let expiredQty = 0;
        let hasAnyBatchRecordHere = false;
        db.stok_batch.forEach((b) => {
          if ((String(b.cabang_id || 'ONS-01').trim() || 'ONS-01') === cabang && b.id_obat === oid) {
            hasAnyBatchRecordHere = true;
            if (String(b.status_batch || 'AKTIF') === 'AKTIF' && Number(b.qty_sisa || 0) > 0) {
              const ed = _normalizeDateIsoDemo(b.tgl_kadaluarsa) || '9999-12-31';
              if (ed < isoToday) expiredQty += Number(b.qty_sisa || 0);
              else availSellable += Number(b.qty_sisa || 0);
            }
          }
        });
        const mStok = Number(obat.stok !== undefined ? obat.stok : (obat.stok_akhir !== undefined ? obat.stok_akhir : (obat.stok_total || 0)));
        if (!hasAnyBatchRecordHere && availSellable === 0 && expiredQty === 0 && cabang === 'ONS-01' && mStok > 0) {
          const normOEd = _normalizeDateIsoDemo(obat.tgl_kadaluarsa);
          if (!pendingInitBatchesDemo[oid]) {
            pendingInitBatchesDemo[oid] = {
              id_batch: 'BT-INIT-' + (obat.id_obat || oid),
              id_obat: obat.id_obat || oid,
              cabang_id: cabang,
              no_batch: obat.no_batch || 'BATCH-AWAL',
              tgl_kadaluarsa: (normOEd && normOEd >= isoToday) ? normOEd : _addDaysWitaDemo(730, nowDt.getTime()),
              qty_sisa: mStok,
              qty_karantina: 0,
              status_batch: 'AKTIF',
              hpp_beli: Math.max(0, _firstDemoPresentNum([obat.hpp_avg, obat.hpp_terakhir], 0))
            };
          }
          availSellable = mStok;
        }
        if (!allowNegativeStock && availSellable < cumNeededByObatDemo[oid]) {
          const stErrDemo = new Error('Stok layak jual ' + (obat.nama_dagang || oid) + ' tidak mencukupi (tersedia ' + availSellable + ', butuh ' + cumNeededByObatDemo[oid] + (expiredQty > 0 ? '; ada ' + expiredQty + ' stok KADALUARSA terblokir' : '') + ').');
          stErrDemo.statusCode = 409;
          throw stErrDemo;
        }
      });

      const hppEstCheck = _estimateCheckoutHppDemo(db, itemsReq, cabang, allowNegativeStock, tierHarga);
      if (hppEstCheck.hasCustomBelowMaster && !isSupv && !verifiedDemoPinName) {
        const errPriceOvr = new Error('KEAMANAN HARGA: Perubahan harga jual di bawah harga master memerlukan otorisasi PIN APJ/Pemilik.');
        errPriceOvr.statusCode = 403;
        throw errPriceOvr;
      }
      const totalItemDiscDemo = itemsReq.reduce((s, it) => {
        if (!it) return s;
        const oidD = String(it.id_obat || '');
        const obD = (db.master_obat || []).find((o) => o.id_obat === oidD) || {};
        const prD = _resolveDemoCheckoutItemPricing(obD, it, tierHarga);
        const qtyBaseD = Math.max(0, Number((it.qty !== undefined) ? it.qty : 1)) * prD.faktor;
        const itemGrossD = Math.round(qtyBaseD * prD.unitSell);
        return s + Math.min(itemGrossD, Math.max(0, Number(it.diskon_item || 0)));
      }, 0);
      const availMemPoin = memCheckDemo ? Math.max(0, Number(memCheckDemo.poin_loyalitas || 0)) : 0;
      const reqRedeemRawDemo = Math.max(0, Math.floor(Number(d.redeem_poin || 0)));
      const reqRedeemPoinDemo = (reqRedeemRawDemo > 0 && d.id_member && d.id_member !== 'UMUM')
        ? Math.min(availMemPoin, reqRedeemRawDemo)
        : 0;
      const poinDiscDemo = reqRedeemPoinDemo * 100;
      const estBrutoPre = hppEstCheck.estBruto > 0 ? hppEstCheck.estBruto : itemsReq.reduce((s, it) => s + (Math.max(0, Number((it && it.qty !== undefined) ? it.qty : 1)) * Math.max(0, Number((it && it.harga_jual) || 0))), 0);
      const rawClientDiscDemo = Math.max(0, Number(d.diskon_total || 0));
      const reqPointDiscRpDemo = reqRedeemRawDemo * 100;
      const deductedReqPointRpDemo = (reqRedeemRawDemo > 0 && rawClientDiscDemo >= reqPointDiscRpDemo) ? reqPointDiscRpDemo : poinDiscDemo;
      const nonPointDiscDemo = Math.min(estBrutoPre, Math.max(totalItemDiscDemo, Math.max(0, rawClientDiscDemo - deductedReqPointRpDemo)));
      const preExtra = Math.max(0, Number(d.biaya_servis || 0)) + Math.max(0, Number(d.biaya_embalase || 0)) + Math.max(0, Number(d.ongkos_kirim || 0)) + Math.max(0, Number(d.biaya_lainnya || 0));
      const prePpn = Math.max(0, Number(d.pajak_ppn || 0));
      const preBulat = Math.max(-999, Math.min(999, isFinite(Number(d.pembulatan)) ? Number(d.pembulatan) : 0));
      const maxRedeemPre = Math.max(0, estBrutoPre - nonPointDiscDemo + preExtra);
      const effPrePoinCount = Math.min(reqRedeemPoinDemo, Math.floor(maxRedeemPre / 100));
      const effPrePoinDisc = effPrePoinCount * 100;
      const preGrandEst = Math.max(0, Math.round(estBrutoPre - (nonPointDiscDemo + effPrePoinDisc) + preExtra + prePpn + preBulat));
      const isDemoPkpEff = _isDemoStorePkp(demoStoreProf, demoStoreCfg);
      const preProdRev = _calcDemoProductNetRev(estBrutoPre, nonPointDiscDemo + effPrePoinDisc, prePpn, isDemoPkpEff);
      const preNetRev = preProdRev.netProductRev;
      if (cegahRugiDemo && hppEstCheck.estHpp > 0 && preNetRev < hppEstCheck.estHpp && !verifiedDemoPinName && !(isSupv && d.allow_below_hpp === true)) {
        throw new Error('GUARD ANTI-RUGI: Harga jual bersih (Rp ' + preNetRev + ') di bawah HPP modal (Rp ' + hppEstCheck.estHpp + '). Diperlukan otorisasi PIN APJ/Pemilik.');
      }
      const discPctDemo = estBrutoPre > 0 ? ((nonPointDiscDemo / estBrutoPre) * 100) : 0;
      if (!isSupv && maxKasirDiscDemo >= 0 && discPctDemo > maxKasirDiscDemo && !verifiedDemoPinName) {
        throw new Error('BATAS DISKON KASIR: Diskon (' + discPctDemo.toFixed(1) + '%) melebihi batas maksimal (' + maxKasirDiscDemo + '%). Diperlukan PIN APJ/Pemilik.');
      }
      if (metodeBayar === 'SPLIT') {
        const rawSplitInDemo = d ? d.detail_split : null;
        const rawSplitTypeDemo = typeof rawSplitInDemo;
        if (!rawSplitInDemo || Array.isArray(rawSplitInDemo) || (rawSplitTypeDemo !== 'object' && rawSplitTypeDemo !== 'string')) {
          const eSp = new Error('Detail rincian pembayaran Split wajib berupa objek atau teks rincian yang valid (bukan array/angka/boolean).');
          eSp.statusCode = 400;
          throw eSp;
        }
        let splitObjDemo = (rawSplitTypeDemo === 'object' && !Array.isArray(rawSplitInDemo)) ? rawSplitInDemo : null;
        if (!splitObjDemo && rawSplitTypeDemo === 'string') {
          const sTrimD = rawSplitInDemo.trim();
          if (!sTrimD) {
            const eSpEmpty = new Error('Detail rincian pembayaran Split wajib diisi.');
            eSpEmpty.statusCode = 400;
            throw eSpEmpty;
          }
          if (sTrimD[0] === '{' || sTrimD[0] === '[') {
            try { splitObjDemo = JSON.parse(sTrimD); } catch (_) {
              const eSpJson = new Error('Format JSON detail_split tidak valid.');
              eSpJson.statusCode = 400;
              throw eSpJson;
            }
            if (!splitObjDemo || typeof splitObjDemo !== 'object' || Array.isArray(splitObjDemo)) {
              const eSpObj = new Error('Format JSON detail_split wajib berupa objek.');
              eSpObj.statusCode = 400;
              throw eSpObj;
            }
          }
        }
        if (splitObjDemo) {
          const _readSpNumD = (v, lbl) => {
            if (v === undefined || v === null || v === '') return NaN;
            if (typeof v === 'boolean' || typeof v === 'object') {
              const eNum = new Error('Nominal "' + lbl + '" pada pembayaran Split wajib angka >= 0.');
              eNum.statusCode = 400;
              throw eNum;
            }
            const n = Number(v);
            if (!Number.isFinite(n) || n < 0) {
              const eNum2 = new Error('Nominal "' + lbl + '" pada pembayaran Split wajib angka >= 0.');
              eNum2.statusCode = 400;
              throw eNum2;
            }
            return n;
          };
          const pTD = _readSpNumD(splitObjDemo.tunai, 'tunai');
          const pQD = _readSpNumD(splitObjDemo.qris, 'qris');
          const pTrD = _readSpNumD(splitObjDemo.transfer, 'transfer');
          const pNtD = _readSpNumD(splitObjDemo.non_tunai, 'non_tunai');
          if (!Number.isFinite(pTD) && !Number.isFinite(pQD) && !Number.isFinite(pTrD) && !Number.isFinite(pNtD)) {
            const eCmp = new Error('Objek detail_split harus memiliki komponen nominal yang valid.');
            eCmp.statusCode = 400;
            throw eCmp;
          }
          const hasPosSubD = (Number.isFinite(pQD) && pQD > 0) || (Number.isFinite(pTrD) && pTrD > 0);
          const hasAliasD = Number.isFinite(pNtD);
          const qValD = Number.isFinite(pQD) ? pQD : 0;
          const trValD = Number.isFinite(pTrD) ? pTrD : 0;
          const ntValD = Number.isFinite(pNtD) ? pNtD : 0;
          if (hasPosSubD && hasAliasD && Math.abs((qValD + trValD) - ntValD) > 1) {
            const eMis = new Error('Rincian non_tunai Split tidak konsisten dengan qris + transfer.');
            eMis.statusCode = 400;
            throw eMis;
          }
          const nonCashEffD = hasPosSubD ? (qValD + trValD) : (hasAliasD ? ntValD : (qValD + trValD));
          const spSumD = (Number.isFinite(pTD) ? pTD : 0) + nonCashEffD;
          if (Math.abs(spSumD - preGrandEst) > 1) {
            const eTotSp = new Error('Total pembayaran Split tidak sesuai dengan grand total tagihan.');
            eTotSp.statusCode = 400;
            throw eTotSp;
          }
        } else if (rawSplitTypeDemo === 'string') {
          const spStrChk = _parseDemoSplitParts(rawSplitInDemo, preGrandEst);
          if (spStrChk.usedFallback || spStrChk.hasUnrecognizedSegment || spStrChk.matchedChannelCount <= 0) {
            const eFb = new Error('Format teks detail_split tidak dapat dikenali.');
            eFb.statusCode = 400;
            throw eFb;
          }
          if (Math.abs((spStrChk.rawCashPart + spStrChk.rawNonCashPart) - preGrandEst) > 1 || Math.abs((spStrChk.cashPart + spStrChk.nonCashPart) - preGrandEst) > 1) {
            const eStrSum = new Error('Total pembayaran Split tidak sesuai dengan grand total tagihan.');
            eStrSum.statusCode = 400;
            throw eStrSum;
          }
        }
      }
      const isPiutang = metodeBayar === 'PIUTANG' || metodeBayar === 'TEMPO';
      if (!isPiutang && metodeBayar === 'TUNAI' && d.tunai_diterima !== undefined && d.tunai_diterima !== '') {
        const preTunaiNum = Number(d.tunai_diterima);
        if (!isFinite(preTunaiNum) || preTunaiNum < 0) throw new Error('Nominal tunai diterima tidak valid.');
        if (preTunaiNum < preGrandEst) {
          throw new Error('Uang tunai diterima (Rp ' + preTunaiNum.toLocaleString('id-ID') + ') kurang dari total tagihan (Rp ' + preGrandEst.toLocaleString('id-ID') + ').');
        }
      }

      let resolvedPlafonDemo = defaultPlafonDemo;
      let normMetodeDpDemo = '';
      if (isPiutang) {
        if (d.dp_bayar !== undefined && d.dp_bayar !== '') {
          const reqDpCheck = Number(d.dp_bayar);
          if (!Number.isFinite(reqDpCheck) || reqDpCheck < 0) {
            const eDpNeg = new Error('Nominal DP pembayaran tidak boleh negatif (< 0).');
            eDpNeg.statusCode = 400;
            throw eDpNeg;
          }
          if (reqDpCheck > 0) {
            const rawMetDpD = String(d.metode_dp || 'TUNAI').trim().toUpperCase();
            const allowedDpD = ['TUNAI', 'CASH', 'QRIS', 'TRANSFER', 'TRANSFER_BANK', 'DEBIT', 'EDC', 'EWALLET', 'E-WALLET', 'KREDIT', 'NON_TUNAI', 'KAS_UTAMA', 'BANK_BCA', 'BANK_MANDIRI', 'VA'];
            const isValidDpD = allowedDpD.indexOf(rawMetDpD) !== -1 || /^(TRANSFER|BANK|QRIS|EDC|DEBIT|TUNAI|CASH|WALLET|KAS)/.test(rawMetDpD);
            if (!isValidDpD) {
              const eMetDp = new Error('Metode DP piutang tidak valid: ' + rawMetDpD);
              eMetDp.statusCode = 400;
              throw eMetDp;
            }
            normMetodeDpDemo = rawMetDpD === 'CASH' ? 'TUNAI' : rawMetDpD;
          }
        }
        const custNameKey = String(d.pelanggan_nama || '').trim().toLowerCase();
        if ((!d.id_member || d.id_member === 'UMUM') && !custNameKey) {
          throw new Error('Pembayaran Piutang / Tempo wajib memilih Member/Mitra atau mengisi Nama Pelanggan.');
        }
        const estBill = preGrandEst;
        const reqPlafonDemo = Number(d.plafon_kredit);
        const plafon = (isFinite(reqPlafonDemo) && reqPlafonDemo > 0)
          ? ((isSupv || verifiedDemoPinName) ? reqPlafonDemo : Math.min(reqPlafonDemo, defaultPlafonDemo))
          : defaultPlafonDemo;
        resolvedPlafonDemo = plafon;
        const openDebt = (db.piutang_pelanggan || []).filter((p) => {
          if (String(p.status_piutang || '').toUpperCase() === 'LUNAS') return false;
          if ((String(p.cabang_id || 'ONS-01').trim() || 'ONS-01') !== cabang) return false;
          if (d.id_member && d.id_member !== 'UMUM') return String(p.id_member) === String(d.id_member);
          return custNameKey && String(p.nama_pelanggan || '').trim().toLowerCase() === custNameKey;
        }).reduce((sum, p) => sum + Math.max(0, Number(p.sisa_piutang || 0)), 0);
        const dpForDebtDemo = (d.dp_bayar !== undefined && d.dp_bayar !== '') ? Math.max(0, Number(d.dp_bayar)) : 0;
        const newDebtDemo = Math.max(0, estBill - Math.min(estBill, dpForDebtDemo));
        if (plafon > 0 && (openDebt + newDebtDemo) > plafon && !isSupv && !verifiedDemoPinName) {
          throw new Error('Limit piutang/tempo terlampaui (Terpakai Rp ' + openDebt.toLocaleString('id-ID') + ', piutang baru Rp ' + newDebtDemo.toLocaleString('id-ID') + ', plafon Rp ' + plafon.toLocaleString('id-ID') + '). Diperlukan otorisasi PIN APJ.');
        }
      }

      Object.keys(pendingInitBatchesDemo).forEach((oidInit) => {
        db.stok_batch.push(pendingInitBatchesDemo[oidInit]);
      });

      const genDemoTrxId = () => 'TRX-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
      let trxId = reqTrxIdDemo || genDemoTrxId();
      if (!reqTrxIdDemo) {
        const existingTrxIds = new Set((db.penjualan || []).map((x) => String((x && x.id_transaksi) || '')));
        while (existingTrxIds.has(trxId)) {
          trxId = genDemoTrxId();
        }
      }
      const noInv = (d.no_invoice && !(db.penjualan || []).some((x) => String(x.no_invoice || '') === String(d.no_invoice)))
        ? String(d.no_invoice)
        : ('INV-' + txIsoYmd.replace(/-/g, '') + '-' + String(db.penjualan.length + 1).padStart(3, '0'));
      let totalHpp = 0;
      let totalBrutoItems = 0;
      const outDetails = [];
      const outMutasi = [];
      const defSyncBrDemo = (global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) ? String(global.ONS_CONFIG.DEFAULT_BRANCH) : 'ONS-01';
      itemsReq.forEach((it) => {
        const obat = db.master_obat.find((o) => o.id_obat === it.id_obat) || {};
        const pricedDemo = _resolveDemoCheckoutItemPricing(obat, it, tierHarga);
        const faktor = pricedDemo.faktor;
        const qtyNeededBase = Math.round(Number((Number(it.qty || 1) * faktor).toFixed(4)));
        let rem = qtyNeededBase;
        const batches = db.stok_batch
          .filter((b) => (String(b.cabang_id || 'ONS-01').trim() || 'ONS-01') === cabang && b.id_obat === it.id_obat && String(b.status_batch || 'AKTIF') === 'AKTIF' && Number(b.qty_sisa || 0) > 0 && (_normalizeDateIsoDemo(b.tgl_kadaluarsa) || '9999-12-31') >= isoToday)
          .sort((a, b) => (_normalizeDateIsoDemo(a.tgl_kadaluarsa) || '9999-12-31').localeCompare(_normalizeDateIsoDemo(b.tgl_kadaluarsa) || '9999-12-31'));
        const unitSell = pricedDemo.unitSell;
        const expectedItemBrutoDemo = Math.round(qtyNeededBase * unitSell);
        const itemDiscTotal = Math.max(0, Math.min(expectedItemBrutoDemo, Number(it.diskon_item || 0)));
        let allocatedItemDiscDemo = 0;
        let allocatedItemBrutoDemo = 0;
        batches.forEach((b) => {
          if (rem <= 0) return;
          const cut = Math.min(rem, Number(b.qty_sisa || 0));
          b.qty_sisa = Number(b.qty_sisa || 0) - cut;
          if (b.qty_sisa <= 0) { b.qty_sisa = 0; b.status_batch = 'HABIS'; }
          b.updated_at = nowIso;
          if (obat && (!cabang || cabang === defSyncBrDemo)) {
            if (obat.stok !== undefined) obat.stok = Math.max(0, Number(obat.stok || 0) - cut);
            if (obat.stok_akhir !== undefined) obat.stok_akhir = Math.max(0, Number(obat.stok_akhir || 0) - cut);
            if (obat.stok_total !== undefined) obat.stok_total = Math.max(0, Number(obat.stok_total || 0) - cut);
          }
          rem -= cut;
          const unitHpp = Math.max(0, _firstDemoPresentNum([b.hpp_beli, b.hpp_batch, obat.hpp_avg, obat.hpp_terakhir], 0));
          totalHpp += cut * unitHpp;
          const isLastSplitDemo = rem === 0;
          const brutoCut = isLastSplitDemo
            ? Math.max(0, expectedItemBrutoDemo - allocatedItemBrutoDemo)
            : Math.round(cut * unitSell);
          const propDisc = isLastSplitDemo
            ? Math.max(0, itemDiscTotal - allocatedItemDiscDemo)
            : (qtyNeededBase > 0 ? Math.round(itemDiscTotal * (cut / qtyNeededBase)) : 0);
          allocatedItemBrutoDemo += brutoCut;
          allocatedItemDiscDemo += propDisc;
          const netSub = Math.max(0, brutoCut - propDisc);
          totalBrutoItems += brutoCut;
          const detObj = {
            id_detail: 'DTL-' + Date.now() + Math.random().toString(36).slice(2, 5),
            id_transaksi: trxId,
            no_invoice: noInv,
            id_obat: it.id_obat,
            nama_dagang: obat.nama_dagang || it.id_obat,
            id_batch: b.id_batch,
            no_batch: b.no_batch || '-',
            tgl_kadaluarsa: b.tgl_kadaluarsa || '',
            qty: cut,
            satuan: obat.satuan_dasar || it.satuan,
            harga_jual: unitSell,
            hpp_unit: unitHpp,
            diskon_item: propDisc,
            subtotal_item: netSub,
            aturan_pakai: it.aturan_pakai || ''
          };
          db.detail_penjualan.push(detObj);
          outDetails.push(detObj);
          const mutPosRow = {
            id_mutasi: 'MUT-' + Date.now() + Math.random().toString(36).slice(2, 5),
            timestamp: txNowIso, cabang_id: cabang, id_obat: it.id_obat, nama_dagang: obat.nama_dagang || it.id_obat,
            id_batch: b.id_batch, no_batch: b.no_batch, tgl_kadaluarsa: b.tgl_kadaluarsa || '', jenis_mutasi: 'PENJUALAN_POS', qty_ubah: -cut,
            stok_akhir: b.qty_sisa, referensi_id: noInv, user_id: userId, catatan: 'Checkout POS FEFO ' + (d.channel || 'Toko Fisik')
          };
          db.mutasi_stok.unshift(mutPosRow);
          outMutasi.push(mutPosRow);
        });

        if (rem > 0 && allowNegativeStock) {
          const defBrNegD = _demoDefBranch();
          const poolNegDemo = (db.stok_batch || []).filter((b) => {
            if (!b || b.id_obat !== it.id_obat) return false;
            if ((String(b.cabang_id || defBrNegD).trim() || defBrNegD) !== String(cabang)) return false;
            const stUp = String(b.status_batch || 'AKTIF').toUpperCase();
            if (stUp === 'DIBATALKAN' || stUp === 'BATAL' || stUp === 'RETUR_PBF' || stUp === 'RETUR_KONSINYASI' || stUp.indexOf('KARANTINA') !== -1 || stUp.indexOf('RECALL') !== -1) return false;
            if (/^(YA|TRUE|1)$/i.test(String(b.is_konsinyasi || ''))) return false;
            const edNorm = _normalizeDateIsoDemo(b.tgl_kadaluarsa) || '9999-12-31';
            if (edNorm < isoToday && String(b.id_batch || '').indexOf('BT-NEG-') !== 0) return false;
            return true;
          });
          let negTarget = null;
          if (poolNegDemo.length) {
            poolNegDemo.sort((a, b) => {
              const ua = String((a && a.updated_at) || '');
              const ub = String((b && b.updated_at) || '');
              if (ub !== ua) return ub.localeCompare(ua);
              const ea = _normalizeDateIsoDemo(a && a.tgl_kadaluarsa) || '';
              const eb = _normalizeDateIsoDemo(b && b.tgl_kadaluarsa) || '';
              if (eb !== ea) return eb.localeCompare(ea);
              return db.stok_batch.indexOf(b) - db.stok_batch.indexOf(a);
            });
            negTarget = poolNegDemo[0];
          } else {
            negTarget = {
              id_batch: 'BT-NEG-' + cabang + '-' + it.id_obat,
              cabang_id: cabang,
              id_obat: it.id_obat,
              no_batch: 'STOK-MINUS',
              tgl_kadaluarsa: _addDaysWitaDemo(730, nowDt.getTime()),
              qty_awal: 0,
              qty_sisa: 0,
              qty_karantina: 0,
              hpp_beli: Math.max(0, _firstDemoPresentNum([obat.hpp_avg, obat.hpp_terakhir], 0)),
              status_batch: 'AKTIF',
              created_at: nowIso,
              updated_at: nowIso
            };
            db.stok_batch.push(negTarget);
          }
          negTarget.qty_sisa = Number(negTarget.qty_sisa || 0) - rem;
          negTarget.status_batch = negTarget.qty_sisa < 0 ? 'AKTIF' : (negTarget.qty_sisa === 0 ? 'HABIS' : 'AKTIF');
          negTarget.updated_at = nowIso;
          if (obat && (!cabang || cabang === defSyncBrDemo)) {
            if (obat.stok !== undefined) obat.stok = Number(obat.stok || 0) - rem;
            if (obat.stok_akhir !== undefined) obat.stok_akhir = Number(obat.stok_akhir || 0) - rem;
            if (obat.stok_total !== undefined) obat.stok_total = Number(obat.stok_total || 0) - rem;
          }
          const unitHppNeg = Math.max(0, _firstDemoPresentNum([obat.hpp_avg, obat.hpp_terakhir], 0));
          totalHpp += rem * unitHppNeg;
          const propDiscNeg = Math.max(0, itemDiscTotal - allocatedItemDiscDemo);
          const brutoNeg = Math.max(0, expectedItemBrutoDemo - allocatedItemBrutoDemo);
          const netSubNeg = Math.max(0, brutoNeg - propDiscNeg);
          totalBrutoItems += brutoNeg;
          const detNegObj = {
            id_detail: 'DTL-' + Date.now() + Math.random().toString(36).slice(2, 5),
            id_transaksi: trxId,
            no_invoice: noInv,
            id_obat: it.id_obat,
            nama_dagang: obat.nama_dagang || it.id_obat,
            id_batch: negTarget.id_batch,
            no_batch: negTarget.no_batch || 'STOK-MINUS',
            tgl_kadaluarsa: negTarget.tgl_kadaluarsa || '',
            qty: rem,
            satuan: obat.satuan_dasar || it.satuan,
            harga_jual: unitSell,
            hpp_unit: unitHppNeg,
            diskon_item: propDiscNeg,
            subtotal_item: netSubNeg,
            aturan_pakai: it.aturan_pakai || ''
          };
          db.detail_penjualan.push(detNegObj);
          outDetails.push(detNegObj);
          const mutNegPosRow = {
            id_mutasi: 'MUT-' + Date.now() + Math.random().toString(36).slice(2, 5),
            timestamp: txNowIso, cabang_id: cabang, id_obat: it.id_obat, nama_dagang: obat.nama_dagang || it.id_obat,
            id_batch: negTarget.id_batch, no_batch: negTarget.no_batch, tgl_kadaluarsa: negTarget.tgl_kadaluarsa || '', jenis_mutasi: 'PENJUALAN_POS', qty_ubah: -rem,
            stok_akhir: negTarget.qty_sisa, referensi_id: noInv, user_id: userId, catatan: 'Checkout POS FEFO ' + (d.channel || 'Toko Fisik') + ' [STOK_MINUS]'
          };
          db.mutasi_stok.unshift(mutNegPosRow);
          outMutasi.push(mutNegPosRow);
          rem = 0;
        }
      });
      const subCalc = totalBrutoItems;
      const biayaServis = Math.max(0, Number(d.biaya_servis || 0));
      const biayaEmbalase = Math.max(0, Number(d.biaya_embalase || 0));
      const ongkosKirim = Math.max(0, Number(d.ongkos_kirim || 0));
      const biayaLainnya = Math.max(0, Number(d.biaya_lainnya || 0));
      const extraBiaya = biayaServis + biayaEmbalase + ongkosKirim + biayaLainnya;
      const pajakPpn = Math.max(0, Number(d.pajak_ppn || 0));
      const pembulatan = Math.max(-999, Math.min(999, isFinite(Number(d.pembulatan)) ? Number(d.pembulatan) : 0));
      const effNonPointDisc = Math.min(subCalc, nonPointDiscDemo);
      const maxRedeemPost = Math.max(0, subCalc - effNonPointDisc + extraBiaya);
      const effRedeemPoin = Math.min(reqRedeemPoinDemo, Math.floor(maxRedeemPost / 100));
      const effPoinDiscPost = effRedeemPoin * 100;
      const diskonTotal = effNonPointDisc + effPoinDiscPost;
      const grandTotal = Math.max(0, Math.round(subCalc - diskonTotal + extraBiaya + pajakPpn + pembulatan));
      const postInvRevPpn = pajakPpn > 0
        ? Math.round(pajakPpn)
        : ((isDemoPkpEff && grandTotal > 0) ? Math.round((grandTotal * 11) / 111) : 0);
      const netInvoiceRevPost = Math.max(0, Math.round(grandTotal - postInvRevPpn));
      const poinDidapat = Math.floor(grandTotal / 10000);
      const rawTunaiDemo = d.tunai_diterima !== undefined && d.tunai_diterima !== '' ? Number(d.tunai_diterima) : grandTotal;
      if (!isPiutang && metodeBayar === 'TUNAI' && (!isFinite(rawTunaiDemo) || rawTunaiDemo < grandTotal)) {
        throw new Error('Uang tunai diterima (Rp ' + (Number(rawTunaiDemo) || 0).toLocaleString('id-ID') + ') kurang dari total tagihan (Rp ' + grandTotal.toLocaleString('id-ID') + ').');
      }
      const tunaiDiterima = isPiutang
        ? Math.min(grandTotal, Math.max(0, Number(d.dp_bayar || 0)))
        : (metodeBayar === 'TUNAI' ? rawTunaiDemo : grandTotal);
      const finalSisa = isPiutang ? Math.max(0, grandTotal - tunaiDiterima) : 0;
      const kembalianRp = metodeBayar === 'TUNAI' ? Math.max(0, tunaiDiterima - grandTotal) : 0;
      const detailSplit = typeof d.detail_split === 'object' && d.detail_split !== null ? JSON.stringify(d.detail_split) : (d.detail_split || '');
      let activeShiftId = String(d.shift_id || '').trim();
      if (!activeShiftId || activeShiftId === 'SHF-AKTIF') {
        const openSh = (db.shift_history || []).find((s) => (!s.cabang_id || s.cabang_id === cabang) && String(s.status_shift || '').toUpperCase() === 'TERBUKA');
        activeShiftId = openSh ? openSh.id_shift : 'SHF-AKTIF';
      }
      _syncDemoMasterStockAndEd(db, itemsReq.map((it) => it.id_obat), cabang);
      const trx = {
        id_transaksi: trxId,
        no_invoice: noInv,
        tanggal: txNowIso,
        cabang_id: cabang,
        shift_id: activeShiftId,
        kasir_id: userId,
        channel: d.channel || 'Toko Fisik',
        id_member: d.id_member || 'UMUM',
        pelanggan_nama: String(d.pelanggan_nama || 'Pasien Umum').trim(),
        dokter_nama: String(d.dokter_nama || '').trim(),
        apj_override_id: verifiedDemoPinName,
        metode_bayar: d.metode_bayar || 'TUNAI',
        metode_dp: (isPiutang && tunaiDiterima > 0) ? (normMetodeDpDemo || 'TUNAI') : '',
        detail_split: detailSplit,
        subtotal: subCalc,
        diskon_total: diskonTotal,
        biaya_servis: biayaServis,
        biaya_embalase: biayaEmbalase,
        ongkos_kirim: ongkosKirim,
        biaya_lainnya: biayaLainnya,
        pembulatan: pembulatan,
        pajak_ppn: pajakPpn,
        grand_total: grandTotal,
        tunai_diterima: tunaiDiterima,
        kembalian: kembalianRp,
        total_hpp: totalHpp,
        estimasi_margin: Math.round(netInvoiceRevPost - totalHpp),
        poin_didapat: poinDidapat,
        poin_dipakai: effRedeemPoin,
        status_trx: (isPiutang && finalSisa > 0) ? 'BELUM_LUNAS' : 'LUNAS',
        offline_sync_id: syncKey,
        catatan: String(d.catatan || '').trim()
      };
      db.penjualan.unshift(trx);
      const createdJournals = [];
      let createdPiutang = null;
      if (isPiutang) {
        if (!Array.isArray(db.piutang_pelanggan)) db.piutang_pelanggan = [];
        const dp = Math.min(grandTotal, Math.max(0, Number(d.dp_bayar || 0)));
        const sisa = Math.max(0, grandTotal - dp);
        const jtDefault = _addDaysWitaDemo(Number(d.tempo_hari || 14), nowDt.getTime());
        createdPiutang = {
          id_piutang: 'PTG-' + Date.now().toString().slice(-6),
          no_invoice: noInv,
          tanggal_trx: txNowIso,
          tgl_jatuh_tempo: d.tgl_jatuh_tempo || jtDefault,
          cabang_id: trx.cabang_id,
          id_member: trx.id_member,
          nama_pelanggan: d.pelanggan_nama || 'Pelanggan Tempo',
          no_wa: d.send_wa_to || '',
          total_tagihan: grandTotal,
          total_dibayar: dp,
          sisa_piutang: sisa,
          plafon_kredit: resolvedPlafonDemo,
          status_piutang: sisa <= 0 ? 'LUNAS' : (dp > 0 ? 'SEBAGIAN' : 'BELUM_LUNAS'),
          dibuat_oleh: userNama,
          catatan: d.catatan_piutang || ('Tempo POS ' + noInv),
          updated_at: nowIso
        };
        db.piutang_pelanggan.unshift(createdPiutang);
        if (dp > 0) {
          const metDpD = normMetodeDpDemo || 'TUNAI';
          const akunDpD = _resolveDemoCashAccountTag(metDpD);
          const jDp = {
            id_jurnal: _nextDemoJrnId('DP'), tanggal: txNowIso, cabang_id: trx.cabang_id,
            jenis_trx: 'MASUK_PIUTANG', kategori: 'DP Piutang POS (' + noInv + ')', nominal: dp,
            metode: metDpD, referensi_id: noInv + ' [AKUN:' + akunDpD + ']', periode_bulan: txPerDemo,
            status_lock: 'TERBUKA', user_id: userId
          };
          db.jurnal_keuangan.push(jDp);
          createdJournals.push(jDp);
        }
      } else if (metodeBayar === 'SPLIT' && grandTotal > 0) {
        const parts = _parseDemoSplitParts(detailSplit, grandTotal);
        if (parts.cashPart > 0) {
          const jCash = {
            id_jurnal: _nextDemoJrnId('C'), tanggal: txNowIso, cabang_id: trx.cabang_id,
            jenis_trx: 'MASUK_PENJUALAN', kategori: trx.channel + ' (Split Tunai)', nominal: parts.cashPart,
            metode: 'TUNAI', referensi_id: noInv + ' [AKUN:KAS-01]', periode_bulan: txPerDemo,
            status_lock: 'TERBUKA', user_id: userId
          };
          db.jurnal_keuangan.push(jCash);
          createdJournals.push(jCash);
        }
        if (parts.qrisPart > 0) {
          const jQris = {
            id_jurnal: _nextDemoJrnId('QR'), tanggal: txNowIso, cabang_id: trx.cabang_id,
            jenis_trx: 'MASUK_PENJUALAN', kategori: trx.channel + ' (Split QRIS)', nominal: parts.qrisPart,
            metode: 'QRIS', referensi_id: noInv + ' [AKUN:' + _resolveDemoCashAccountTag('QRIS') + ']', periode_bulan: txPerDemo,
            status_lock: 'TERBUKA', user_id: userId
          };
          db.jurnal_keuangan.push(jQris);
          createdJournals.push(jQris);
        }
        if (parts.transferPart > 0) {
          const jTrf = {
            id_jurnal: _nextDemoJrnId('TR'), tanggal: txNowIso, cabang_id: trx.cabang_id,
            jenis_trx: 'MASUK_PENJUALAN', kategori: trx.channel + ' (Split Transfer/EDC)', nominal: parts.transferPart,
            metode: 'TRANSFER', referensi_id: noInv + ' [AKUN:' + _resolveDemoCashAccountTag('TRANSFER') + ']', periode_bulan: txPerDemo,
            status_lock: 'TERBUKA', user_id: userId
          };
          db.jurnal_keuangan.push(jTrf);
          createdJournals.push(jTrf);
        }
        if (parts.qrisPart === 0 && parts.transferPart === 0 && parts.nonCashPart > 0) {
          const ncTag = _resolveDemoCashAccountTag(parts.nonCashLabel);
          const jNon = {
            id_jurnal: _nextDemoJrnId('NC'), tanggal: txNowIso, cabang_id: trx.cabang_id,
            jenis_trx: 'MASUK_PENJUALAN', kategori: trx.channel + ' (Split ' + parts.nonCashLabel + ')', nominal: parts.nonCashPart,
            metode: parts.nonCashLabel, referensi_id: noInv + ' [AKUN:' + ncTag + ']', periode_bulan: txPerDemo,
            status_lock: 'TERBUKA', user_id: userId
          };
          db.jurnal_keuangan.push(jNon);
          createdJournals.push(jNon);
        }
      } else if (grandTotal > 0) {
        const akunTag = _resolveDemoCashAccountTag(metodeBayar);
        const jRow = {
          id_jurnal: _nextDemoJrnId(),
          tanggal: txNowIso,
          cabang_id: trx.cabang_id,
          jenis_trx: 'MASUK_PENJUALAN',
          kategori: trx.channel,
          nominal: trx.grand_total,
          metode: trx.metode_bayar,
          referensi_id: noInv + ' [AKUN:' + akunTag + ']',
          periode_bulan: txPerDemo,
          status_lock: 'TERBUKA',
          user_id: userId
        };
        db.jurnal_keuangan.push(jRow);
        createdJournals.push(jRow);
      }
      if (trx.id_member !== 'UMUM') {
        const mem = db.members.find((m) => m.id_member === trx.id_member && (String(m.cabang_id || 'ONS-01').trim() || 'ONS-01') === cabang);
        if (mem) {
          mem.poin_loyalitas = Math.max(0, Number(mem.poin_loyalitas || 0) - effRedeemPoin + trx.poin_didapat);
        }
      }
      if (d.id_order) {
        const defBrOm = _demoDefBranch();
        const om = db.omnichannel_orders.find((o) => o.id_order === d.id_order && (String(o.cabang_id || defBrOm).trim() || defBrOm) === cabang);
        if (om) {
          om.status_order = 'SELESAI';
          om.no_invoice_pos = noInv;
          om.handled_by = userNama;
          om.updated_at = nowIso;
        }
      }
      if (d.send_wa_to) {
        const antIdPos = 'NTF-' + Date.now().toString().slice(-5);
        db.antrian_notif.unshift({
          id_antrian: antIdPos, id_notif: antIdPos, cabang_id: cabang, dibuat_pada: nowIso, created_at: nowIso,
          kanal: 'WA', channel: 'WA', tujuan: String(d.send_wa_to).replace(/[^0-9]/g, ''),
          nama_penerima: d.pelanggan_nama || 'Pelanggan POS', subjek: 'Struk Digital POS',
          event: 'STRUK_POS', jenis_event: 'STRUK_POS', ref_id: noInv, referensi_id: noInv,
          pesan: 'Struk Digital Apotek ONS Farma No ' + noInv + ' Total Rp ' + Number(trx.grand_total).toLocaleString('id-ID'),
          status: 'ANTRI', percobaan: 0, respon: '', catatan_error: '', dikirim_pada: '', sent_at: ''
        });
      }
      db.epoch++;
      saveDb(db);
      const demoSig = 'DEMOSIG_' + String(noInv).slice(-6);
      const maskedDemoTrx = Object.assign(maskRow(trx, role), { struk_sig: demoSig });
      return { ok: true, penjualan: maskedDemoTrx, detail: outDetails.map((dr) => maskRow(dr, role)), jurnal_entries: createdJournals, piutang_entry: createdPiutang, mutasi_stok: outMutasi, no_invoice: noInv, struk_sig: demoSig };
    }

    if (action === 'stok.addBatch') {
      const qtyAddRaw = Number(d.qty_sisa);
      if (!d.id_obat || !d.no_batch || !Number.isFinite(qtyAddRaw) || qtyAddRaw <= 0 || Math.abs(qtyAddRaw - Math.round(qtyAddRaw)) > 1e-6 || !d.tgl_kadaluarsa) {
        const errBatchQty = new Error('Obat, No. Batch, Tanggal Kadaluarsa, dan Qty Awal bilangan bulat (> 0) wajib diisi.');
        errBatchQty.statusCode = 400;
        throw errBatchQty;
      }
      const normEd = _normalizeDateIsoDemo(d.tgl_kadaluarsa);
      if (!normEd || !/^\d{4}-\d{2}-\d{2}$/.test(normEd)) {
        const errEdAdd = new Error('Format Tanggal Kadaluarsa tidak valid.');
        errEdAdd.statusCode = 400;
        throw errEdAdd;
      }
      const obat = db.master_obat.find((o) => o.id_obat === d.id_obat) || {};
      const qtyAdd = Math.round(qtyAddRaw);
      const rawHppAdd = (d.hpp_beli !== undefined && d.hpp_beli !== null && String(d.hpp_beli).trim() !== '') ? Number(d.hpp_beli) : Math.max(0, _firstDemoPresentNum([obat.hpp_terakhir, obat.hpp_avg], 0));
      if (!Number.isFinite(rawHppAdd) || rawHppAdd < 0) {
        const errHppAdd = new Error('HPP beli batch tidak boleh bernilai negatif atau tidak valid.');
        errHppAdd.statusCode = 400;
        throw errHppAdd;
      }
      const rakLokasiAdd = String(d.rak_lokasi || '').trim();
      const batchCabAdd = (role === 'Pemilik' && d.cabang_id && String(d.cabang_id).toUpperCase() !== 'ALL')
        ? String(d.cabang_id).trim()
        : cabang;
      const pbfInp = String(d.id_pbf || d.nama_pbf || '').trim();
      const matchedPbf = pbfInp ? (db.supplier_pbf || []).find((p) =>
        String(p.id_pbf || '').trim() === pbfInp || String(p.nama_pbf || p.nama_supplier || '').trim().toLowerCase() === pbfInp.toLowerCase()
      ) : null;
      const resolvedIdPbf = matchedPbf ? String(matchedPbf.id_pbf || '') : pbfInp;
      const resolvedNamaPbf = matchedPbf ? String(matchedPbf.nama_pbf || matchedPbf.nama_supplier || pbfInp) : String(d.nama_pbf || pbfInp || '').trim();
      const b = {
        id_batch: d.id_batch || ('BTH-' + Date.now().toString().slice(-6)),
        cabang_id: batchCabAdd,
        id_obat: d.id_obat,
        no_batch: String(d.no_batch).trim().toUpperCase(),
        tgl_kadaluarsa: normEd,
        qty_sisa: qtyAdd,
        qty_awal: qtyAdd,
        qty_karantina: 0,
        hpp_beli: rawHppAdd,
        no_faktur_pbf: d.no_faktur_pbf || 'STOK-AWAL',
        status_batch: 'AKTIF',
        no_sp: d.no_sp || '-',
        id_pbf: resolvedIdPbf,
        rak_lokasi: rakLokasiAdd,
        updated_at: nowIso
      };
      db.stok_batch.unshift(b);
      db.mutasi_stok.unshift({
        id_mutasi: 'MUT-' + Date.now(),
        timestamp: nowIso, cabang_id: b.cabang_id, id_obat: b.id_obat, nama_dagang: obat.nama_dagang || b.id_obat,
        id_batch: b.id_batch, no_batch: b.no_batch, tgl_kadaluarsa: b.tgl_kadaluarsa,
        jenis_mutasi: d.jenis_mutasi || 'PEMBELIAN_PBF', qty_ubah: qtyAdd, stok_akhir: qtyAdd,
        referensi_id: b.no_faktur_pbf, user_id: userId,
        catatan: d.catatan || ('Input Batch Gudang Manual' + (resolvedNamaPbf ? ' - PBF: ' + resolvedNamaPbf : ''))
      });
      _syncDemoMasterStockAndEd(db, [b.id_obat], b.cabang_id);
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: b.cabang_id, aksi: 'STOK_BATCH_MANUAL', entitas: 'STOK_BATCH', entitas_id: b.id_batch, diff_sesudah_json: JSON.stringify({ no_batch: b.no_batch, qty: qtyAdd }) });
      db.epoch++;
      saveDb(db);
      return { item: maskRow(b, role) };
    }

    if (action === 'stok.recallBatch') {
      const b = db.stok_batch.find((x) => x.id_batch === d.id_batch && (role === 'Pemilik' || !x.cabang_id || String(x.cabang_id) === String(cabang)));
      if (!b) throw new Error('Batch tidak ditemukan atau milik cabang lain.');
      const curBatchSt = String(b.status_batch || 'AKTIF').toUpperCase();
      if (Number(b.qty_sisa || 0) <= 0 && curBatchSt.indexOf('KARANTINA') === 0) {
        const errDoubleRecall = new Error('Batch ' + (b.no_batch || b.id_batch) + ' sudah berstatus karantina (' + curBatchSt + ').');
        errDoubleRecall.statusCode = 409;
        throw errDoubleRecall;
      }
      const recallBr = b.cabang_id || cabang || 'ONS-01';
      const rawCurSisaRecall = Number(b.qty_sisa || 0);
      const qtyQ = Math.max(0, rawCurSisaRecall);
      const negDebtReset = rawCurSisaRecall < 0 ? Math.abs(rawCurSisaRecall) : 0;
      b.qty_karantina = Math.max(0, Number(b.qty_karantina || 0)) + qtyQ;
      b.qty_sisa = 0;
      const curSisaAfterRecall = 0;
      b.status_batch = String(d.status_target || (d.is_expired ? 'KARANTINA_ED' : 'KARANTINA_RECALL')).toUpperCase();
      b.updated_at = nowIso;
      const obat = db.master_obat.find((o) => o.id_obat === b.id_obat) || {};
      const alasanRecall = d.alasan || 'Recall Darurat & Karantina BPOM';
      if (negDebtReset > 0) {
        db.mutasi_stok.unshift({
          id_mutasi: 'MUT-ADJ-' + Date.now(),
          timestamp: nowIso, cabang_id: recallBr, id_obat: b.id_obat, nama_dagang: obat.nama_dagang || b.id_obat,
          id_batch: b.id_batch, no_batch: b.no_batch, tgl_kadaluarsa: b.tgl_kadaluarsa || '',
          jenis_mutasi: 'PENYESUAIAN_RECALL_MINUS', qty_ubah: negDebtReset, stok_akhir: 0,
          referensi_id: 'RECALL-' + b.id_batch, user_id: userId,
          catatan: 'Penyesuaian utang stok minus sebelum karantina recall (' + (-negDebtReset) + ' -> 0): ' + alasanRecall
        });
      }
      db.mutasi_stok.unshift({
        id_mutasi: 'MUT-' + Date.now(),
        timestamp: nowIso, cabang_id: recallBr, id_obat: b.id_obat, nama_dagang: obat.nama_dagang || b.id_obat,
        id_batch: b.id_batch, no_batch: b.no_batch, tgl_kadaluarsa: b.tgl_kadaluarsa || '',
        jenis_mutasi: 'RECALL_KARANTINA', qty_ubah: qtyQ > 0 ? -qtyQ : 0, stok_akhir: curSisaAfterRecall,
        referensi_id: b.no_batch, user_id: userId, catatan: alasanRecall
      });
      _syncDemoMasterStockAndEd(db, [b.id_obat], recallBr);
      const trxQtyRecall = {};
      (db.detail_penjualan || []).filter((dt) => dt.id_batch === b.id_batch).forEach((dt) => {
        const netQty = Math.max(0, Number(dt.qty || 0) - Number(dt.qty_retur || 0));
        if (netQty <= 0) return;
        trxQtyRecall[dt.id_transaksi] = (trxQtyRecall[dt.id_transaksi] || 0) + netQty;
      });
      const isKasirRecallD = role === 'Kasir';
      const notifTargetsD = [];
      const inactiveRecallStatusesD = ['RETUR', 'BATAL_RETUR', 'VOID', 'BATAL'];
      const affected = (db.penjualan || []).filter((p) => {
        if (!trxQtyRecall[p.id_transaksi]) return false;
        const stUp = String(p.status_trx || '').toUpperCase().trim();
        return !inactiveRecallStatusesD.includes(stUp);
      }).map((p) => {
        const mem = db.members.find((m) => m.id_member === p.id_member);
        const rawNamaRcl = mem ? mem.nama_pasien : ('Pasien Umum (' + p.no_invoice + ')');
        const rawHpRcl = mem ? mem.no_hp : '';
        if (rawHpRcl) {
          notifTargetsD.push({ no_hp: rawHpRcl, nama_pasien: rawNamaRcl, no_invoice: p.no_invoice });
        }
        return {
          no_invoice: p.no_invoice,
          tanggal: p.tanggal,
          qty_dibeli: trxQtyRecall[p.id_transaksi],
          id_member: p.id_member,
          nama_pasien: isKasirRecallD ? ('Pasien (' + p.no_invoice + ')') : rawNamaRcl,
          no_hp: isKasirRecallD ? '' : rawHpRcl
        };
      });
      if (!Array.isArray(db.antrian_notif)) db.antrian_notif = [];
      notifTargetsD.forEach((p, pIdx) => {
        if (p.no_hp) {
          const antIdRcl = 'NTF-RCL-' + Date.now().toString().slice(-4) + '-' + pIdx;
          const waTargetRcl = _demoHp62(p.no_hp) || String(p.no_hp || '').trim();
          db.antrian_notif.unshift({
            id_antrian: antIdRcl,
            id_notif: antIdRcl,
            cabang_id: recallBr,
            dibuat_pada: nowIso,
            created_at: nowIso,
            kanal: 'WA',
            channel: 'WA',
            tujuan: waTargetRcl,
            no_hp: waTargetRcl,
            nama_penerima: p.nama_pasien || 'Pelanggan',
            subjek: 'Notifikasi ONS Farma',
            event: 'NOTIF_SYSTEM',
            jenis_event: 'NOTIF_SYSTEM',
            ref_id: b.id_batch,
            referensi_id: b.id_batch,
            pesan: 'PEMBERITAHUAN PENTING APOTEK ONS FARMA: Berdasarkan arahan keamanan obat (' + alasanRecall + '), obat dengan No. Batch ' + b.no_batch + ' pada struk ' + p.no_invoice + ' sedang ditarik. Mohon hentikan pemakaian dan bawa kembali ke Apotek untuk penggantian aman gratis.',
            status: 'ANTRI',
            percobaan: 0,
            respon: '',
            catatan_error: '',
            dikirim_pada: '',
            sent_at: ''
          });
        }
      });
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: recallBr, aksi: 'EMERGENCY_RECALL_BATCH', entitas: 'STOK_BATCH', entitas_id: b.id_batch, diff_sebelum_json: '{}', diff_sesudah_json: JSON.stringify({ batch: b.no_batch, karantina: qtyQ, utang_stok_minus_direset: negDebtReset }) });
      db.epoch++;
      saveDb(db);
      return { quarantined_batch: maskRow(b, role), qty_karantina: qtyQ, affected_patients: affected };
    }

    if (action === 'coldchain.log') {
      if (d.suhu_celcius === undefined || d.suhu_celcius === null || String(d.suhu_celcius).trim() === '') {
        const eSuhuEmpty = new Error('Suhu celcius harus berupa angka valid (-50°C s.d. 80°C).');
        eSuhuEmpty.statusCode = 400;
        throw eSuhuEmpty;
      }
      const suhu = Number(d.suhu_celcius);
      if (!Number.isFinite(suhu) || suhu < -50 || suhu > 80) {
        const eSuhuRng = new Error('Suhu celcius harus berupa angka valid (-50°C s.d. 80°C).');
        eSuhuRng.statusCode = 400;
        throw eSuhuRng;
      }
      const hum = (d.kelembapan !== undefined && d.kelembapan !== '') ? Number(d.kelembapan) : 55;
      if (!Number.isFinite(hum) || hum < 0 || hum > 100) {
        const eHumRng = new Error('Kelembapan (% RH) harus berupa angka 0 s.d. 100.');
        eHumRng.statusCode = 400;
        throw eHumRng;
      }
      const rawKat = (d.kategori || '').toUpperCase();
      const kategori = rawKat || (String(d.id_kulkas || '').toUpperCase().includes('RUANG') || String(d.id_kulkas || '').toUpperCase().includes('GUDANG') ? 'RUANGAN' : 'KULKAS');
      const witaHrCc = _witaHourDemo(nowDt);
      const shift = (d.waktu_shift || '').toUpperCase() || (witaHrCc < 12 ? 'PAGI' : (witaHrCc < 16 ? 'SIANG' : 'SORE'));

      let statusAlarm = 'NORMAL';
      if (kategori === 'KULKAS') {
        if (suhu < 2.0 || suhu > 8.0) statusAlarm = 'ALARM_KELUAR_RENTANG';
      } else {
        if (suhu > 30.0 || hum > 75) statusAlarm = 'ALARM_KELUAR_RENTANG';
        else if (suhu > 25.0 || hum > 70) statusAlarm = 'PERINGATAN';
      }

      const defaultUnit = kategori === 'RUANGAN' ? 'RUANG-APOTEK-01' : 'CHILLER-VAKSIN-01';
      const entry = {
        id_log_suhu: 'CC-' + (kategori === 'RUANGAN' ? 'RNG-' : 'KUL-') + Date.now(),
        timestamp: d.timestamp || nowIso,
        cabang_id: cabang,
        kategori: kategori,
        id_kulkas: d.id_kulkas || defaultUnit,
        suhu_celcius: suhu,
        kelembapan: hum,
        waktu_shift: shift,
        status_alarm: statusAlarm,
        petugas_id: d.petugas_id || userNama,
        tindakan_korektif: d.tindakan_korektif || (statusAlarm === 'NORMAL' ? '-' : (kategori === 'KULKAS' ? 'Pintu chiller ditutup rapat & periksa termostat kompresor' : 'Nyalakan pendingin AC ruangan & periksa sirkulasi'))
      };
      db.cold_chain.push(entry);
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { item: entry };
    }

    if (action === 'stok.opnameSave') {
      let adj = 0;
      const refCode = String(d.no_opname || d.sesi_opname || ('SO-' + isoToday + '-' + Math.random().toString(36).slice(2, 6).toUpperCase())).trim();
      const gudangName = d.gudang || 'Gudang Utama';
      let sumPos = 0;
      let sumNeg = 0;
      let sumVal = 0;
      const mutasiRows = [];
      const obatIdsByBranch = {};
      const selisihByBranch = {};
      const targetBranchesOp = new Set();
      const protectedDemoStatuses = ['KARANTINA', 'KARANTINA_ED', 'KARANTINA_RECALL', 'DIBATALKAN', 'RETUR_PBF', 'RETUR_KONSINYASI'];
      const entriesOp = Array.isArray(d && d.entries) ? d.entries : [];
      if (d && d.post_jurnal === false && role !== 'Pemilik' && role !== 'APJ') {
        const eNoJrnOp = new Error('AKSES DITOLAK: Hanya APJ/Pemilik yang berhak menonaktifkan posting jurnal penyesuaian opname.');
        eNoJrnOp.statusCode = 403;
        throw eNoJrnOp;
      }
      if (!entriesOp.length) {
        const eEmptyOp = new Error('Tidak ada item opname untuk disimpan.');
        eEmptyOp.statusCode = 400;
        throw eEmptyOp;
      }
      const validatedEntryByBatchId = {};
      const validatedEntryOrder = [];
      const restrictReqBranchOp = Boolean(rawReqCabangBeforeClamp && rawReqCabangBeforeClamp.toUpperCase() !== 'ALL');
      entriesOp.forEach((ent) => {
        if (!ent || ent.qty_fisik === '' || ent.qty_fisik === null || ent.qty_fisik === undefined || typeof ent.qty_fisik === 'boolean') {
          const eMissQty = new Error('Qty fisik opname wajib diisi pada batch ' + ((ent && ent.id_batch) || '') + '.');
          eMissQty.statusCode = 400;
          throw eMissQty;
        }
        const baruRaw = Number(ent.qty_fisik);
        if (!Number.isFinite(baruRaw) || baruRaw < 0 || Math.floor(baruRaw) !== baruRaw) {
          const eOpQty = new Error('Qty fisik opname harus berupa bilangan bulat non-negatif.');
          eOpQty.statusCode = 400;
          throw eOpQty;
        }
        const b = db.stok_batch.find((x) => x.id_batch === ent.id_batch);
        if (!b) return;
        const bCabOp = String(b.cabang_id || 'ONS-01').trim() || 'ONS-01';
        if (role !== 'Pemilik' && bCabOp !== cabang) {
          throw new Error('AKSES DITOLAK: Stok batch opname milik cabang lain.');
        }
        if (restrictReqBranchOp && bCabOp !== cabang) return;
        const lama = Number(b.qty_sisa || 0);
        const curSt = String(b.status_batch || 'AKTIF').toUpperCase();
        if (protectedDemoStatuses.includes(curSt)) return;
        if (lama < 0 && curSt === 'AKTIF') {
          if (entriesOp.length === 1) {
            const eNegOpn = new Error('Batch stok minus tidak dapat di-opname; akan terekonsiliasi otomatis saat faktur PBF masuk.');
            eNegOpn.statusCode = 400;
            throw eNegOpn;
          }
          return;
        }
        targetBranchesOp.add(bCabOp);
        const bidOp = String(b.id_batch);
        if (!Object.prototype.hasOwnProperty.call(validatedEntryByBatchId, bidOp)) {
          validatedEntryOrder.push(bidOp);
        }
        validatedEntryByBatchId[bidOp] = { ent, b, bCabOp, lama, curSt, baru: Math.max(0, Math.round(baruRaw)) };
      });
      const validatedEntries = validatedEntryOrder.map((bidOp) => validatedEntryByBatchId[bidOp]);
      if (rawReqCabangBeforeClamp && rawReqCabangBeforeClamp.toUpperCase() !== 'ALL') {
        targetBranchesOp.add(cabang);
      } else if (targetBranchesOp.size === 0) {
        targetBranchesOp.add(cabang);
      }
      targetBranchesOp.forEach((brLock) => {
        _assertDemoPeriodNotLocked(db, witaMonthNow, brLock);
      });
      validatedEntries.forEach(({ ent, b, bCabOp, lama, curSt, baru }) => {
        if (!obatIdsByBranch[bCabOp]) obatIdsByBranch[bCabOp] = [];
        obatIdsByBranch[bCabOp].push(b.id_obat);
        const selisih = baru - lama;
        b.qty_sisa = baru;
        if (!protectedDemoStatuses.includes(curSt)) {
          b.status_batch = baru > 0 ? 'AKTIF' : 'HABIS';
        }
        b.updated_at = nowIso;
        adj++;
        const obat = db.master_obat.find((o) => o.id_obat === b.id_obat) || {};
        const hppUnit = selisih !== 0 ? Math.max(0, _firstDemoPresentNum([b.hpp_beli, b.hpp_batch, obat.hpp_avg], 0)) : 0;
        const nilaiSel = selisih * hppUnit;
        if (selisih !== 0) {
          if (selisih > 0) sumPos += selisih;
          else sumNeg += selisih;
          sumVal += nilaiSel;
          selisihByBranch[bCabOp] = (selisihByBranch[bCabOp] || 0) + nilaiSel;
        }
        const penyebab = ent.penyebab || d.penyebab || 'Stok Opname';
        const noteText = ent.catatan || ent.alasan || d.catatan || ((selisih === 0 ? 'Fisik: ' + baru + ' vs Sistem: ' + lama + ' (Selisih 0)' : 'Stok Opname (Sistem: ' + lama + ' -> Fisik: ' + baru + ')'));
        const mutOpnRow = {
          id_mutasi: 'OPN-' + Date.now() + Math.random().toString(36).slice(2, 5),
          timestamp: nowIso, cabang_id: bCabOp, id_obat: b.id_obat, nama_dagang: obat.nama_dagang || b.id_obat,
          id_batch: b.id_batch, no_batch: b.no_batch, tgl_kadaluarsa: b.tgl_kadaluarsa || '',
          jenis_mutasi: d.is_adjustment ? 'PENYESUAIAN' : 'OPNAME', qty_ubah: selisih, stok_akhir: baru,
          referensi_id: refCode, user_id: userId, petugas: userNama, gudang: gudangName,
          penyebab_selisih: penyebab, hpp_unit: hppUnit, nilai_selisih: nilaiSel,
          catatan: noteText
        };
        db.mutasi_stok.unshift(mutOpnRow);
        mutasiRows.push(mutOpnRow);
      });
      Object.keys(obatIdsByBranch).forEach((brKey) => {
        if (obatIdsByBranch[brKey].length) _syncDemoMasterStockAndEd(db, obatIdsByBranch[brKey], brKey);
      });
      const jurnalEntries = [];
      if (d.post_jurnal !== false) {
        Object.keys(selisihByBranch).forEach((brKey, jIdx) => {
          const branchNet = selisihByBranch[brKey] || 0;
          const absBranchRp = Math.round(Math.abs(branchNet));
          if (absBranchRp > 0) {
            const jrnItem = {
              id_jurnal: 'JRN-OPN-' + Date.now() + (jIdx > 0 ? ('-' + jIdx) : ''),
              tanggal: nowIso,
              cabang_id: brKey,
              jenis_trx: branchNet > 0 ? 'MASUK_PENYESUAIAN_STOK' : 'KELUAR_PENYESUAIAN_STOK',
              kategori: 'Penyesuaian Nilai Stok Opname ' + refCode + (branchNet > 0 ? ' (Surplus Fisik)' : ' (Susut/Selisih Fisik)'),
              nominal: absBranchRp,
              metode: 'NON_KAS_STOK',
              referensi_id: refCode + ' [AKUN:NON_KAS_STOK]',
              periode_bulan: witaMonthNow,
              status_lock: 'TERBUKA',
              user_id: userId
            };
            jurnalEntries.push(jrnItem);
            db.jurnal_keuangan.unshift(jrnItem);
          }
        });
      }
      const jurnalSelisih = jurnalEntries[0] || null;
      const opWriteBranch = (rawReqCabangBeforeClamp && rawReqCabangBeforeClamp.toUpperCase() !== 'ALL')
        ? cabang
        : (Object.keys(obatIdsByBranch)[0] || cabang);
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: opWriteBranch, aksi: 'CYCLE_COUNT_OPNAME', entitas: 'STOK_BATCH', entitas_id: refCode, diff_sebelum_json: '{}', diff_sesudah_json: JSON.stringify({ jumlah: adj, gudang: gudangName, pos: sumPos, neg: sumNeg, nilai_selisih_rp: Math.round(sumVal), jurnal_id: jurnalSelisih ? jurnalSelisih.id_jurnal : '' }) });
      db.epoch++;
      saveDb(db);
      const isSupvOpn = role === 'Pemilik' || role === 'APJ';
      return {
        adjusted: adj,
        ref_id: refCode,
        mutasi: mutasiRows.map((m) => maskRow(m, role)),
        pos: sumPos,
        neg: sumNeg,
        nilai: isSupvOpn ? sumVal : undefined,
        nilai_selisih_rp: isSupvOpn ? Math.round(sumVal) : undefined,
        jurnal_entry: isSupvOpn ? jurnalSelisih : null,
        jurnal_entries: isSupvOpn ? jurnalEntries : []
      };
    }

    if (action === 'pbf.save') {
      if (!String(d.nama_pbf || '').trim()) throw new Error('Nama Supplier PBF wajib diisi.');
      const idPbf = String(d.id_pbf || '').trim() || ('PBF-' + Date.now().toString().slice(-5));
      const row = {
        id_pbf: idPbf,
        nama_pbf: String(d.nama_pbf).trim(),
        kode_cdob: d.kode_cdob || '-',
        npwp_pbf: d.npwp_pbf || '-',
        kontak_wa: d.kontak_wa || '',
        email_pbf: d.email_pbf || '',
        alamat_pbf: String(d.alamat_pbf || d.alamat || '').trim(),
        lead_time_hari: Math.max(1, Number(d.lead_time_hari || 3)),
        termin_hari: Math.max(0, Number(d.termin_hari !== undefined ? d.termin_hari : 30)),
        skor_sla: Math.min(100, Math.max(0, Number(d.skor_sla !== undefined ? d.skor_sla : 95))),
        status_pbf: String(d.status_pbf || 'AKTIF').toUpperCase()
      };
      const idx = db.supplier_pbf.findIndex((p) => p.id_pbf === idPbf);
      if (idx >= 0) db.supplier_pbf[idx] = Object.assign(db.supplier_pbf[idx], row);
      else db.supplier_pbf.push(row);
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: cabang, aksi: idx >= 0 ? 'SUPPLIER_PBF_UPDATE' : 'SUPPLIER_PBF_CREATE', entitas: 'SUPPLIER_PBF', entitas_id: idPbf, diff_sesudah_json: JSON.stringify(row) });
      db.epoch++;
      saveDb(db);
      return { item: row };
    }

    if (action === 'pbf.delete') {
      const idPbf = String(d.id_pbf || '').trim();
      const idx = (db.supplier_pbf || []).findIndex((p) => p.id_pbf === idPbf);
      if (idx < 0) throw new Error('Data Supplier PBF tidak ditemukan.');
      const removed = db.supplier_pbf.splice(idx, 1)[0];
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: cabang, aksi: 'SUPPLIER_PBF_DELETE', entitas: 'SUPPLIER_PBF', entitas_id: idPbf, diff_sebelum_json: JSON.stringify({ nama_pbf: removed.nama_pbf }) });
      db.epoch++;
      saveDb(db);
      return { ok: true, id_pbf: idPbf };
    }

    if (action === 'sp.list') {
      return { items: (db.surat_pesanan || []).filter(matchListBranch).map((r) => maskRow(r, role, 'SURAT_PESANAN')) };
    }

    const _isRegDemoSpGol = (g) => ['NARKOTIKA', 'PSIKOTROPIKA', 'PREKURSOR', 'OOT'].includes(String(g || '').toUpperCase().trim());
    const _classifyDemoObatSpGol = (srvOb, vIt) => _classifyDemoObatGol(srvOb, vIt);
    const _assertDemoSpSupvForRegulated = (golOrList) => {
      const list = Array.isArray(golOrList) ? golOrList : [golOrList];
      const hitReg = list.find(_isRegDemoSpGol);
      if (!hitReg) return;
      if (role === 'Pemilik' || role === 'APJ') return;
      const supPin = String((d && (d.supervisor_pin || d.apj_pin || d.pin)) || '').trim();
      if (supPin) {
        const spvOk = _verifyDemoSupPin(db, supPin, d && (d.supervisor_username || d.username), userId, cabang);
        if (spvOk) return;
      }
      const errReg = new Error('AKSES DITOLAK: Surat Pesanan golongan khusus (' + hitReg + ') hanya dapat dikelola oleh Pemilik/APJ atau otorisasi PIN Supervisor.');
      errReg.statusCode = 403;
      throw errReg;
    };

    if (action === 'sp.save' || action === 'pengadaan.spSave') {
      const existing = d.id_sp ? db.surat_pesanan.find((s) => s.id_sp === d.id_sp) : null;
      if (existing && role !== 'Pemilik' && existing.cabang_id && String(existing.cabang_id) !== cabang) {
        throw new Error('AKSES DITOLAK: Surat Pesanan milik cabang lain.');
      }
      if (existing) _assertDemoSpSupvForRegulated(existing.golongan_sp);
      if (existing) {
        const existingStSp = String(existing.status_sp || '').toUpperCase();
        const spLockedStatuses = ['SELESAI_DITERIMA', 'DITERIMA_SEBAGIAN', 'DIBATALKAN'];
        const spNonStatusBusinessKeys = [
          'no_sp', 'tanggal', 'jenis_sp', 'golongan_sp', 'id_pbf', 'nama_pbf',
          'items', 'items_json', 'estimasi_total', 'catatan',
          'alamat_pbf', 'telepon_pbf', 'metode_bayar', 'metode_pembayaran',
          'tgl_jatuh_tempo', 'no_faktur_pbf', 'tgl_diterima',
          'pemesan', 'dibuat_oleh', 'id_dokumen',
          'ppn_pct', 'ongkir', 'diskon'
        ];
        const spBusinessKeys = spNonStatusBusinessKeys.concat(['status_sp']);
        const hasSpBusinessField = spBusinessKeys.some((k) => Object.prototype.hasOwnProperty.call(d, k) && d[k] !== undefined);
        const hasNonStatusBusinessField = spNonStatusBusinessKeys.some((k) => Object.prototype.hasOwnProperty.call(d, k) && d[k] !== undefined);
        const hasOtherNonStatusBusinessField = spNonStatusBusinessKeys.some((k) => k !== 'catatan' && Object.prototype.hasOwnProperty.call(d, k) && d[k] !== undefined);
        const reqTargetSpStatus = String(d.status_sp || '').toUpperCase().trim();
        const isCloseShortSp = existingStSp === 'DITERIMA_SEBAGIAN' && reqTargetSpStatus === 'SELESAI_DITERIMA' && !hasOtherNonStatusBusinessField;
        const isPreviewOnlySpEdit = d.preview_override_json !== undefined && !hasSpBusinessField;
        if (spLockedStatuses.includes(existingStSp)) {
          if (isCloseShortSp) {
            const rawCloseReason = d.sp_close_reason !== undefined ? d.sp_close_reason : (d.close_reason !== undefined ? d.close_reason : d.alasan_tutup);
            const closeReason = String(rawCloseReason || '').trim().slice(0, 500);
            const reqCatatanClose = (d.catatan !== undefined && d.catatan !== null) ? String(d.catatan).trim().slice(0, 1000) : '';
            existing.status_sp = 'SELESAI_DITERIMA';
            const prevCat = String(existing.catatan || '').trim();
            const baseCat = reqCatatanClose || prevCat;
            if (closeReason) {
              existing.sp_close_reason = closeReason;
              const closeTag = '[Tutup Sisa SP: ' + closeReason + ']';
              if (baseCat.indexOf(closeTag) === -1) {
                existing.catatan = baseCat ? (baseCat + ' | ' + closeTag) : closeTag;
              } else {
                existing.catatan = baseCat;
              }
            } else if (reqCatatanClose) {
              existing.catatan = reqCatatanClose;
            }
            if (d.preview_override_json !== undefined) {
              let pOv = '';
              if (d.preview_override_json !== null && d.preview_override_json !== '') {
                pOv = typeof d.preview_override_json === 'string' ? d.preview_override_json : JSON.stringify(d.preview_override_json);
                if (pOv.length <= 45000) existing.preview_override_json = pOv;
              } else {
                existing.preview_override_json = '';
              }
            }
            existing.updated_at = nowIso;
            db.audit_log.unshift({
              id_audit: 'AUD-' + Date.now(),
              timestamp: nowIso,
              user_id: userId,
              role,
              cabang_id: existing.cabang_id || cabang,
              aksi: 'SURAT_PESANAN_CLOSE_SHORT',
              entitas: 'SURAT_PESANAN',
              entitas_id: existing.id_sp,
              diff_sebelum_json: JSON.stringify({ no_sp: existing.no_sp, status_sp: existingStSp }),
              diff_sesudah_json: JSON.stringify({ no_sp: existing.no_sp, status_sp: 'SELESAI_DITERIMA', close_short: true, sp_close_reason: closeReason })
            });
            db.epoch++;
            saveDb(db);
            const safeCloseSp = maskRow(existing, role, 'SURAT_PESANAN');
            if (closeReason && safeCloseSp && typeof safeCloseSp === 'object') {
              safeCloseSp.sp_close_reason = closeReason;
            }
            return { item: safeCloseSp, updated: true, close_short: true, sp_close_reason: closeReason, doc: null };
          }
          if (!isPreviewOnlySpEdit) {
            throw new Error('Surat Pesanan berstatus ' + existingStSp + ' tidak dapat diubah lagi.');
          }
          let previewOnlyStr = '';
          if (d.preview_override_json !== null && d.preview_override_json !== '') {
            previewOnlyStr = typeof d.preview_override_json === 'string'
              ? d.preview_override_json
              : JSON.stringify(d.preview_override_json);
            if (previewOnlyStr.length > 45000) {
              throw new Error('Data pratinjau SP melebihi batas sel 45.000 karakter. Kurangi teks tambahan/gambar.');
            }
          }
          existing.preview_override_json = previewOnlyStr;
          existing.updated_at = nowIso;
          db.audit_log.unshift({
            id_audit: 'AUD-' + Date.now(),
            timestamp: nowIso,
            user_id: userId,
            role,
            cabang_id: existing.cabang_id || cabang,
            aksi: 'SURAT_PESANAN_UPDATE',
            entitas: 'SURAT_PESANAN',
            entitas_id: existing.id_sp,
            diff_sebelum_json: JSON.stringify({ no_sp: existing.no_sp, status_sp: existing.status_sp }),
            diff_sesudah_json: JSON.stringify({ no_sp: existing.no_sp, status_sp: existing.status_sp, preview_override_updated: true })
          });
          db.epoch++;
          saveDb(db);
          return { item: maskRow(existing, role, 'SURAT_PESANAN'), updated: true, doc: null };
        }
      }
      const isUpdate = Boolean(existing);
      const hasExplicitItems = Array.isArray(d.items) && d.items.length > 0;
      let spItems = hasExplicitItems ? d.items : [];
      if (!hasExplicitItems && existing) {
        if (Array.isArray(existing.items)) spItems = existing.items;
        else {
          try { spItems = JSON.parse(existing.items_json || '[]'); } catch (_) { spItems = []; }
        }
      }
      const hasSupplier = Boolean((d.id_pbf || d.nama_pbf) || (existing && (existing.id_pbf || existing.nama_pbf)));
      if (!hasSupplier || !spItems.length) {
        throw new Error('Supplier PBF dan minimal 1 item obat Surat Pesanan wajib diisi.');
      }
      const reqPbfId = d.id_pbf || (existing && existing.id_pbf) || '';
      const reqPbfName = d.nama_pbf || (existing && existing.nama_pbf) || '';
      const pbf = db.supplier_pbf.find((p) => (reqPbfId && p.id_pbf === reqPbfId) || (reqPbfName && String(p.nama_pbf || '').toLowerCase() === String(reqPbfName).toLowerCase()));
      const idSp = isUpdate ? existing.id_sp : (d.id_sp || ('SP-' + Date.now().toString().slice(-6)));
      if (!isUpdate) db.doc_counter = (db.doc_counter || 13) + 1;
      const noSp = String(d.no_sp || (existing && existing.no_sp) || ('SP/' + String(db.doc_counter).padStart(4, '0') + '/ONS/' + witaToday.slice(5, 7) + '/' + witaToday.slice(0, 4))).trim();
      const namaPbf = (pbf && pbf.nama_pbf) || reqPbfName || reqPbfId;
      const alamatPbf = (d && d.alamat_pbf !== undefined)
        ? String(d.alamat_pbf === null ? '' : d.alamat_pbf).trim()
        : String((existing && existing.alamat_pbf) || (pbf && (pbf.alamat_pbf || pbf.alamat)) || '').trim();
      const golSp = String(d.golongan_sp || (existing && existing.golongan_sp) || 'REGULER').toUpperCase();
      _assertDemoSpSupvForRegulated(golSp);

      // Validasi Pemisahan Regulasi BPOM CDOB:
      // Obat Bebas/Reguler, Prekursor, OOT, Psikotropika, dan Narkotika WAJIB SP terpisah!
      const resolver = (typeof global.resolveObatJenisSp === 'function' ? global.resolveObatJenisSp : null);
      if (hasExplicitItems) {
        const masterMap = {};
        (db.master_obat || []).forEach((mo) => { if (mo.id_obat) masterMap[mo.id_obat] = mo; });
        spItems = spItems.map((it) => {
          const clone = Object.assign({}, it);
          const ob = clone.id_obat ? masterMap[clone.id_obat] : null;
          const baseSat = (ob && String(ob.satuan_1 || ob.satuan_dasar || 'Unit').trim()) || String(clone.satuan_dasar_obat || clone.satuan_dasar || clone.satuan || 'Unit').trim() || 'Unit';
          const ordSat = String(clone.satuan_pesan || clone.satuan || clone.satuan_dasar || baseSat).trim() || baseSat;
          let f = Math.max(1, Number(clone.faktor_konversi || 1));
          if (ob) {
            const s2 = String(ob.satuan_2 || ob.satuan_sedang || '').trim();
            const r2 = s2 ? Math.max(1, Number(ob.rasio_2 || ob.rasio_sedang || 1)) : 1;
            const s3 = String(ob.satuan_3 || ob.satuan_besar || '').trim();
            const r3 = s3 ? Math.max(1, Number(ob.rasio_3 || ob.rasio_besar || 1)) : 1;
            if (ordSat.toLowerCase() === baseSat.toLowerCase()) f = 1;
            else if (s2 && ordSat.toLowerCase() === s2.toLowerCase()) f = r2;
            else if (s3 && ordSat.toLowerCase() === s3.toLowerCase()) f = r3;
          }
          const rawQtyValD = clone.qty !== undefined ? clone.qty : (clone.qty_pesan !== undefined ? clone.qty_pesan : (clone.qty_order !== undefined ? clone.qty_order : 1));
          const rawQtySpD = Number(rawQtyValD);
          const rawHppSpD = Number(clone.hpp_unit !== undefined ? clone.hpp_unit : (clone.hpp_terakhir !== undefined ? clone.hpp_terakhir : (clone.hpp || 0)));
          if (rawQtyValD === '' || rawQtyValD === null || typeof rawQtyValD === 'boolean' || !Number.isFinite(rawQtySpD) || rawQtySpD <= 0 || !Number.isInteger(rawQtySpD) || !Number.isFinite(rawHppSpD) || rawHppSpD < 0) {
            const eSpQtyD = new Error('Qty pesan (bilangan bulat >= 1) dan HPP (>= 0) setiap item Surat Pesanan harus berupa angka valid.');
            eSpQtyD.statusCode = 400;
            throw eSpQtyD;
          }
          const q = rawQtySpD;
          if (clone.qty === undefined && clone.qty_pesan === undefined && clone.qty_order === undefined) {
            clone.qty = q;
          }
          clone.satuan = ordSat;
          clone.satuan_pesan = ordSat;
          clone.satuan_dasar = ordSat;
          clone.satuan_dasar_obat = baseSat;
          clone.faktor_konversi = f;
          clone.qty_dasar = q * f;
          return clone;
        });
      }
      let estTotal = spItems.reduce((s, it) => {
        const qVal = it.qty !== undefined ? it.qty : (it.qty_pesan !== undefined ? it.qty_pesan : (it.qty_order !== undefined ? it.qty_order : (hasExplicitItems ? 1 : 0)));
        const q = Number(qVal || 0);
        const h = Number(it.hpp_unit !== undefined ? it.hpp_unit : (it.hpp_terakhir !== undefined ? it.hpp_terakhir : (it.hpp || 0)));
        return s + (q * h);
      }, 0);
      if (!hasExplicitItems && existing && Number(existing.estimasi_total || 0) > 0 && estTotal <= 0) {
        estTotal = Number(existing.estimasi_total || 0);
      }
      if (hasExplicitItems || (d.golongan_sp && existing && String(existing.golongan_sp || '').toUpperCase() !== golSp)) {
        const masterByIdSp = {};
        (db.master_obat || []).forEach((mo) => { if (mo.id_obat) masterByIdSp[mo.id_obat] = mo; });
        for (const it of spItems) {
          const srvOb = it.id_obat ? masterByIdSp[it.id_obat] : null;
          const itemGol = _classifyDemoObatSpGol(srvOb, it);
          _assertDemoSpSupvForRegulated(itemGol);
          if (itemGol !== golSp) {
            throw new Error('Pelanggaran Regulasi BPOM CDOB: Obat "' + ((srvOb && srvOb.nama_dagang) || it.nama_dagang || it.id_obat) + '" (' + itemGol + ') tidak boleh dicampur ke dalam SP ' + golSp + '! Obat bebas/reguler, OOT, dan Prekursor harus menggunakan SP masing-masing.');
          }
        }
      }

      const reqSpCabRaw = (d && d.cabang_id !== undefined && d.cabang_id !== null) ? String(d.cabang_id).trim() : '';
      const isReqSpAll = reqSpCabRaw.toUpperCase() === 'ALL';
      const routerSpCab = (_demoRouterBranch && _demoRouterBranch.toUpperCase() !== 'ALL') ? _demoRouterBranch : '';
      const spCabang = (role === 'Pemilik' && reqSpCabRaw && !isReqSpAll)
        ? reqSpCabRaw
        : ((existing && existing.cabang_id && String(existing.cabang_id).trim().toUpperCase() !== 'ALL')
          ? String(existing.cabang_id).trim()
          : (routerSpCab || cabang));

      let docObj = null;
      if (!isUpdate && d.create_doc !== false) {
        docObj = {
          ID: 'DOC-' + Date.now().toString().slice(-5),
          cabang_id: spCabang,
          ID_Templat: 'TPL-SP',
          KodeTemplat: d.kode_templat || 'SP_BPOM_5_GOL',
          NomorSurat: noSp,
          Judul: 'SP ' + golSp + ' — ' + namaPbf,
          DataJson: JSON.stringify({
            NOMOR_SURAT: noSp,
            TANGGAL: isoToday,
            GOLONGAN_SP: golSp,
            NAMA_PBF: namaPbf,
            ALAMAT_PBF: String(alamatPbf || (pbf && (pbf.alamat_pbf || pbf.alamat)) || '').trim() || '-',
            DAFTAR_OBAT: spItems.map((it, idx) => {
              const q = Number(it.qty || it.qty_pesan || it.qty_order || 0);
              const f = Math.max(1, Number(it.faktor_konversi || 1));
              const s = it.satuan_pesan || it.satuan_dasar || it.satuan || 'Unit';
              const b = it.satuan_dasar_obat || '';
              return (idx + 1) + '. ' + (it.nama_dagang || it.id_obat) + ' (' + q + ' ' + s + (f > 1 && b ? (' / ' + (q * f) + ' ' + b) : '') + ')';
            }).join('; '),
            ESTIMASI_TOTAL: estTotal
          }),
          Status: 'MENUNGGU_TTD',
          KodeVerifikasi: '',
          Pembuat: userNama,
          PenandaTangan: '',
          TglTerbit: '',
          Catatan: 'Terhubung dari Surat Pesanan ' + idSp
        };
        db.de_dokumen.unshift(docObj);
      }

      let previewOverrideStr = (existing && existing.preview_override_json) ? String(existing.preview_override_json) : '';
      if (d.preview_override_json !== undefined) {
        if (d.preview_override_json === null || d.preview_override_json === '') previewOverrideStr = '';
        else if (typeof d.preview_override_json === 'string') previewOverrideStr = d.preview_override_json.slice(0, 20000);
        else if (typeof d.preview_override_json === 'object') previewOverrideStr = JSON.stringify(d.preview_override_json).slice(0, 20000);
      }

      if (isUpdate) {
        const beforeSnapshot = { no_sp: existing.no_sp, pbf: existing.nama_pbf, status_sp: existing.status_sp, estimasi_total: existing.estimasi_total };
        existing.no_sp = noSp;
        existing.tanggal = d.tanggal || existing.tanggal || isoToday;
        existing.cabang_id = spCabang;
        existing.id_pbf = (pbf && pbf.id_pbf) || reqPbfId || '';
        existing.nama_pbf = namaPbf;
        existing.alamat_pbf = alamatPbf;
        existing.golongan_sp = golSp;
        existing.metode_pembayaran = d.metode_pembayaran !== undefined ? String(d.metode_pembayaran || 'KREDIT').toUpperCase() : (existing.metode_pembayaran || 'KREDIT');
        existing.tgl_jatuh_tempo = d.tgl_jatuh_tempo !== undefined ? String(d.tgl_jatuh_tempo || '') : (existing.tgl_jatuh_tempo || '');
        if (d.pemesan || d.dibuat_oleh) existing.dibuat_oleh = String(d.pemesan || d.dibuat_oleh);
        if (d.status_sp) existing.status_sp = String(d.status_sp);
        if (d.no_faktur_pbf !== undefined) existing.no_faktur_pbf = String(d.no_faktur_pbf || '');
        if (d.tgl_diterima !== undefined) existing.tgl_diterima = String(d.tgl_diterima || '');
        if (hasExplicitItems) existing.items_json = JSON.stringify(spItems);
        existing.estimasi_total = Math.round(estTotal);
        if (d.catatan !== undefined) existing.catatan = String(d.catatan || '');
        existing.preview_override_json = previewOverrideStr;
        existing.updated_at = nowIso;
        db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: spCabang, aksi: 'SURAT_PESANAN_UPDATE', entitas: 'SURAT_PESANAN', entitas_id: idSp, diff_sebelum_json: JSON.stringify(beforeSnapshot), diff_sesudah_json: JSON.stringify({ no_sp: noSp, pbf: namaPbf, status_sp: existing.status_sp, estimasi_total: existing.estimasi_total, jml_item: spItems.length }) });
        db.epoch++;
        saveDb(db);
        return { item: maskRow(existing, role, 'SURAT_PESANAN'), updated: true, doc: null };
      }

      const row = {
        id_sp: idSp,
        no_sp: noSp,
        tanggal: d.tanggal || isoToday,
        cabang_id: spCabang,
        id_pbf: (pbf && pbf.id_pbf) || d.id_pbf || '',
        nama_pbf: namaPbf,
        alamat_pbf: alamatPbf,
        golongan_sp: golSp,
        metode_pembayaran: d.metode_pembayaran || 'KREDIT',
        tgl_jatuh_tempo: d.tgl_jatuh_tempo || '',
        items_json: JSON.stringify(spItems),
        estimasi_total: Math.round(estTotal),
        status_sp: d.status_sp || 'MENUNGGU_BARANG',
        id_dokumen: docObj ? docObj.ID : '',
        no_faktur_pbf: '',
        tgl_diterima: '',
        dibuat_oleh: d.pemesan || d.dibuat_oleh || userNama,
        catatan: d.catatan || '',
        preview_override_json: previewOverrideStr,
        updated_at: nowIso
      };
      db.surat_pesanan.unshift(row);
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: row.cabang_id, aksi: 'SURAT_PESANAN_CREATE', entitas: 'SURAT_PESANAN', entitas_id: idSp, diff_sesudah_json: JSON.stringify({ no_sp: noSp, pbf: namaPbf, jml_item: spItems.length }) });
      db.epoch++;
      saveDb(db);
      return { item: maskRow(row, role, 'SURAT_PESANAN'), doc: docObj ? _maskDemoDocForRole(docObj, role) : null };
    }

    
    if (action === 'sp.cancel') {
      const idSp = String((d && d.id_sp) || '').trim();
      if (!idSp) throw new Error('ID Surat Pesanan wajib disertakan.');
      const allSpC = db.surat_pesanan || [];
      let existing = allSpC.find((s) => String(s.id_sp || '') === idSp) || null;
      if (!existing) {
        const noSpCandC = allSpC.filter((s) => String(s.no_sp || '') === idSp);
        if (noSpCandC.length) {
          const effBrC = (role === 'Pemilik')
            ? ((d && d.cabang_id && String(d.cabang_id).toUpperCase() !== 'ALL') ? String(d.cabang_id).trim() : ((sessBranchRaw && sessBranchRaw.toUpperCase() !== 'ALL') ? sessBranchRaw : ''))
            : cabang;
          const brHitC = effBrC ? noSpCandC.filter((s) => (String(s.cabang_id || 'ONS-01').trim() || 'ONS-01') === effBrC) : [];
          existing = brHitC[0] || noSpCandC[0];
        }
      }
      if (!existing) throw new Error('Surat Pesanan tidak ditemukan.');
      const spCancelCab = String(existing.cabang_id || 'ONS-01').trim() || 'ONS-01';
      if (role !== 'Pemilik' && spCancelCab !== cabang) {
        throw new Error('AKSES DITOLAK: Surat Pesanan milik cabang lain.');
      }
      const mobMapCan = {};
      (db.master_obat || []).forEach((mo) => { if (mo && mo.id_obat) mobMapCan[mo.id_obat] = mo; });
      const spCancelItems = Array.isArray(existing.items) ? existing.items : (() => { try { return JSON.parse(existing.items_json || '[]'); } catch (_) { return []; } })();
      _assertDemoSpSupvForRegulated([existing.golongan_sp].concat((spCancelItems || []).map((it) => _classifyDemoObatSpGol(mobMapCan[it && it.id_obat] || null, it))));
      const existingStCancel = String(existing.status_sp || '').toUpperCase();
      if (existingStCancel === 'SELESAI_DITERIMA' || existingStCancel === 'DITERIMA_SEBAGIAN') {
        throw new Error('Surat Pesanan berstatus ' + existingStCancel + ' tidak dapat dibatalkan.');
      }
      const alasanBatal = String((d && d.alasan) || 'Dibatalkan oleh staf apotek');
      const curCatatanSp = String(existing.catatan || '').trim();
      const batalNoteSp = 'Batal: ' + alasanBatal;
      existing.status_sp = 'DIBATALKAN';
      existing.alasan_batal = alasanBatal;
      existing.tgl_batal = isoToday;
      existing.catatan = curCatatanSp ? (curCatatanSp.includes(batalNoteSp) ? curCatatanSp : (curCatatanSp + ' | ' + batalNoteSp)) : batalNoteSp;
      existing.updated_at = nowIso;
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(),
        timestamp: nowIso,
        user_id: userId,
        role,
        cabang_id: existing.cabang_id || cabang,
        aksi: 'SURAT_PESANAN_BATAL',
        entitas: 'SURAT_PESANAN',
        entitas_id: existing.id_sp,
        diff_sesudah_json: JSON.stringify({ no_sp: existing.no_sp, alasan: existing.alasan_batal })
      });
      db.epoch++;
      saveDb(db);
      return { success: true, id_sp: existing.id_sp, status_sp: 'DIBATALKAN', item: maskRow(existing, role, 'SURAT_PESANAN') };
    }

    if (action === 'sp.delete') {
      const idSp = String((d && d.id_sp) || '').trim();
      if (!idSp) throw new Error('ID Surat Pesanan wajib disertakan.');
      const allSpD = db.surat_pesanan || [];
      let targetSpD = allSpD.find((s) => String(s.id_sp || '') === idSp) || null;
      if (!targetSpD) {
        const noSpCandD = allSpD.filter((s) => String(s.no_sp || '') === idSp);
        if (noSpCandD.length) {
          const effBrD = (role === 'Pemilik')
            ? ((d && d.cabang_id && String(d.cabang_id).toUpperCase() !== 'ALL') ? String(d.cabang_id).trim() : ((sessBranchRaw && sessBranchRaw.toUpperCase() !== 'ALL') ? sessBranchRaw : ''))
            : cabang;
          const brHitD = effBrD ? noSpCandD.filter((s) => (String(s.cabang_id || 'ONS-01').trim() || 'ONS-01') === effBrD) : [];
          targetSpD = brHitD[0] || noSpCandD[0];
        }
      }
      const idx = targetSpD ? allSpD.indexOf(targetSpD) : -1;
      if (idx < 0) throw new Error('Surat Pesanan tidak ditemukan.');
      const existing = db.surat_pesanan[idx];
      const spDelCab = String(existing.cabang_id || 'ONS-01').trim() || 'ONS-01';
      if (role !== 'Pemilik' && spDelCab !== cabang) {
        throw new Error('AKSES DITOLAK: Surat Pesanan milik cabang lain.');
      }
      const mobMapDel = {};
      (db.master_obat || []).forEach((mo) => { if (mo && mo.id_obat) mobMapDel[mo.id_obat] = mo; });
      const spDelItems = Array.isArray(existing.items) ? existing.items : (() => { try { return JSON.parse(existing.items_json || '[]'); } catch (_) { return []; } })();
      _assertDemoSpSupvForRegulated([existing.golongan_sp].concat((spDelItems || []).map((it) => _classifyDemoObatSpGol(mobMapDel[it && it.id_obat] || null, it))));
      const existingStDel = String(existing.status_sp || '').toUpperCase();
      if (existingStDel === 'SELESAI_DITERIMA' || existingStDel === 'DITERIMA_SEBAGIAN') {
        throw new Error('Surat Pesanan berstatus ' + existingStDel + ' dan telah diproses ke faktur tidak dapat dihapus.');
      }
      db.surat_pesanan.splice(idx, 1);
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(),
        timestamp: nowIso,
        user_id: userId,
        role,
        cabang_id: existing.cabang_id || cabang,
        aksi: 'SURAT_PESANAN_HAPUS',
        entitas: 'SURAT_PESANAN',
        entitas_id: idSp,
        diff_sebelum_json: JSON.stringify({ no_sp: existing.no_sp, pbf: existing.nama_pbf })
      });
      db.epoch++;
      saveDb(db);
      return { success: true, id_sp: idSp };
    }
    if (action === 'pengadaan.fakturSave') {
      const noFakIn = String(d.no_faktur_pbf || '').trim();
      if (!noFakIn) throw new Error('Nomor faktur PBF wajib diisi.');
      const cabFak = cabang;
      const reqIdBeli = d.id_beli ? String(d.id_beli).trim() : '';
      if (reqIdBeli && (db.faktur_pbf || []).some((x) => String(x.id_beli || '').trim() === reqIdBeli)) {
        throw new Error('ID Faktur "' + reqIdBeli + '" sudah terdaftar.');
      }
      if ((db.faktur_pbf || []).some((x) => String(x.no_faktur_pbf || '').trim().toUpperCase() === noFakIn.toUpperCase() && String(x.status_bayar || '').toUpperCase() !== 'DIBATALKAN' && String(x.cabang_id || cabang) === String(cabFak))) {
        throw new Error('Nomor faktur "' + noFakIn + '" sudah terdaftar.');
      }
      ['total_bruto', 'diskon_pbf', 'ppn_masukan', 'netto_hutang', 'cashback', 'biaya_lainnya', 'bayar_awal', 'dp_bayar', 'sisa_hutang'].forEach((fk) => {
        if (d[fk] !== undefined && d[fk] !== null && d[fk] !== '') {
          const valFak = Number(d[fk]);
          if (!Number.isFinite(valFak) || valFak < 0) {
            const errNeg = new Error('Nilai ' + fk + ' faktur tidak valid atau bernilai negatif.');
            errNeg.statusCode = 400;
            throw errNeg;
          }
        }
      });
      const netto = (d.netto_hutang !== undefined && d.netto_hutang !== '' && d.netto_hutang !== null)
        ? Number(d.netto_hutang)
        : Number(d.total_bruto || 0);
      const noSp = String(d.no_sp || '-').trim();
      if (d.id_sp || (noSp && noSp !== '-')) {
        const cancelledSpDemo = (db.surat_pesanan || []).find((sp) => {
          const sameCab = !sp.cabang_id || String(sp.cabang_id) === String(cabFak);
          const stSp = String(sp.status_sp || '').toUpperCase();
          if (!sameCab || (stSp !== 'DIBATALKAN' && stSp !== 'BATAL')) return false;
          if (d.id_sp) return String(sp.id_sp) === String(d.id_sp);
          return noSp !== '-' && String(sp.no_sp) === noSp;
        });
        if (cancelledSpDemo) {
          throw new Error('Surat Pesanan "' + (cancelledSpDemo.no_sp || cancelledSpDemo.id_sp) + '" berstatus DIBATALKAN dan tidak dapat diterima ke Faktur PBF.');
        }
      }
      const jenisPenerimaan = String(d.jenis_penerimaan || 'BELI_PUTUS').toUpperCase() === 'KONSINYASI' ? 'KONSINYASI' : 'BELI_PUTUS';
      const isKonsinyasi = jenisPenerimaan === 'KONSINYASI';
      const reqStatus = (d.status_bayar !== undefined && d.status_bayar !== null) ? String(d.status_bayar).trim().toUpperCase() : '';
      if (reqStatus === 'DIBATALKAN' || reqStatus === 'BATAL') {
        const errCancFak = new Error('Status bayar "' + reqStatus + '" tidak dapat digunakan saat input faktur PBF baru.');
        errCancFak.statusCode = 400;
        throw errCancFak;
      }
      if (!isKonsinyasi && reqStatus === 'KONSINYASI') {
        const errKnsSt = new Error('Status bayar "KONSINYASI" hanya berlaku untuk jenis penerimaan KONSINYASI.');
        errKnsSt.statusCode = 400;
        throw errKnsSt;
      }
      const rawBayarAwal = (d.bayar_awal !== undefined && d.bayar_awal !== '') ? d.bayar_awal : ((d.dp_bayar !== undefined && d.dp_bayar !== '') ? d.dp_bayar : 0);
      const bayarAwal = (!isKonsinyasi && reqStatus === 'LUNAS')
        ? netto
        : (!isKonsinyasi ? Math.min(netto, Math.max(0, Number(rawBayarAwal || 0))) : 0);
      const metBeliPre = d.metode_bayar || 'TRANSFER_BANK';
      const akTagPre = String(d.id_akun || '').trim() || _resolveDemoCashAccountTag(metBeliPre);
      if (role !== 'Pemilik' && role !== 'APJ' && !isKonsinyasi && (bayarAwal > 0 || reqStatus === 'LUNAS')) {
        const pinFakReq = String(d.supervisor_pin || d.pin_override || d.pin || '').trim();
        if (!pinFakReq) {
          if (akTagPre.toUpperCase() !== 'KAS-01') {
            throw new Error('AKSES DITOLAK: Pengeluaran kas faktur PBF non-KAS-01 (' + akTagPre + ') memerlukan otorisasi PIN APJ/Pemilik.');
          }
          throw new Error('AKSES DITOLAK: Pembayaran/pelunasan faktur PBF oleh Kasir memerlukan otorisasi PIN APJ/Pemilik.');
        }
        const spvFak = _verifyDemoSupPin(db, pinFakReq, d.supervisor_username || d.username, userId, cabang);
        if (!spvFak) throw new Error('PIN Otorisasi APJ/Pemilik salah (Demo PIN: 123456).');
      }
      const sisaHutang = isKonsinyasi ? 0 : Math.max(0, netto - bayarAwal);
      const statusBayar = isKonsinyasi ? 'KONSINYASI' : ((netto - bayarAwal) <= 0 ? 'LUNAS' : (bayarAwal > 0 ? 'SEBAGIAN' : (reqStatus === 'SEBAGIAN' ? 'BELUM_LUNAS' : (reqStatus || 'BELUM_LUNAS'))));
      const hasTglFak = d.tgl_faktur !== undefined && d.tgl_faktur !== null && (d.tgl_faktur instanceof Date || String(d.tgl_faktur).trim() !== '');
      const tglFakturIn = hasTglFak ? _parseStrictDemoCalendarYmd(d.tgl_faktur, 'tgl_faktur') : '';
      const fakPeriode = tglFakturIn ? tglFakturIn.slice(0, 7) : witaMonthNow;
      const hasTglBayar = d.tgl_bayar !== undefined && d.tgl_bayar !== null && (d.tgl_bayar instanceof Date || String(d.tgl_bayar).trim() !== '');
      const tglBayarIn = hasTglBayar ? _parseStrictDemoCalendarYmd(d.tgl_bayar, 'tgl_bayar') : '';
      const fakPayPeriode = tglBayarIn ? (_extractDemoPeriodeFromTanggal(tglBayarIn) || witaMonthNow) : witaMonthNow;
      const fakLockCab = cabFak;
      _assertDemoPeriodNotLocked(db, fakPeriode, fakLockCab);
      if (!isKonsinyasi && (bayarAwal > 0 || reqStatus === 'LUNAS' || Number(d.bayar_awal || d.dp_bayar || 0) > 0)) {
        _assertDemoPeriodNotLocked(db, fakPayPeriode, fakLockCab);
      }
      const items = Array.isArray(d.items) ? d.items : [];
      items.forEach((it) => {
        const rawQtyPre = (it && it.qty_dasar !== undefined && it.qty_dasar !== '')
          ? Number(it.qty_dasar)
          : ((it && it.qty !== undefined && it.qty !== '') ? Number(it.qty) : Number((it && it.bonus_qty) || 0));
        const rawHppPre = (it && it.hpp_unit !== undefined && it.hpp_unit !== '') ? Number(it.hpp_unit) : 0;
        if (!Number.isFinite(rawQtyPre) || rawQtyPre < 0 || !Number.isFinite(rawHppPre) || rawHppPre < 0) {
          const eFakNum = new Error('Qty dan HPP item faktur PBF wajib berupa angka valid >= 0.');
          eFakNum.statusCode = 400;
          throw eFakNum;
        }
        if (rawQtyPre > 0 && Math.abs(rawQtyPre - Math.round(rawQtyPre)) > 1e-6) {
          const eFakFrac = new Error('Qty item faktur PBF wajib bilangan bulat pada unit dasar.');
          eFakFrac.statusCode = 400;
          throw eFakFrac;
        }
        const qtyBasePre = Math.round(rawQtyPre);
        if (qtyBasePre <= 0) return;
        if (!it || !it.id_obat || !String(it.id_obat).trim()) {
          const eFakOb = new Error('Setiap item faktur PBF wajib memiliki ID Obat yang valid.');
          eFakOb.statusCode = 400;
          throw eFakOb;
        }
        const hasRawEdPre = it && it.tgl_kadaluarsa !== undefined && it.tgl_kadaluarsa !== null && String(it.tgl_kadaluarsa).trim() !== '' && String(it.tgl_kadaluarsa).trim() !== '-';
        if (hasRawEdPre) {
          const normEdPre = _normalizeDateIsoDemo(it.tgl_kadaluarsa);
          if (!normEdPre || !/^\d{4}-\d{2}-\d{2}$/.test(normEdPre)) {
            const eBadItemEdPre = new Error('Format Tanggal Kadaluarsa (ED) item faktur PBF tidak valid: ' + it.tgl_kadaluarsa);
            eBadItemEdPre.statusCode = 400;
            throw eBadItemEdPre;
          }
        }
      });
      const tglFakturNorm = tglFakturIn || isoToday;
      const mutasiTsDemo = (tglFakturNorm && /^\d{4}-\d{2}-\d{2}$/.test(tglFakturNorm) && tglFakturNorm < witaToday)
        ? new Date(tglFakturNorm + 'T04:00:00Z').toISOString()
        : nowIso;
      const rawTglTerimaDemo = String((d && d.tgl_terima) || '').trim();
      const tglTerimaNorm = rawTglTerimaDemo ? (_normalizeDateIsoDemo(rawTglTerimaDemo) || rawTglTerimaDemo.slice(0, 10)) : tglFakturNorm;
      const tglJtNorm = _normalizeDateIsoDemo(d.tgl_jatuh_tempo) || tglFakturNorm;
      const f = {
        id_beli: reqIdBeli || ('BLI-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase()),
        no_sp: noSp,
        jenis_sp: d.jenis_sp || (isKonsinyasi ? 'KONSINYASI' : 'REGULER'),
        jenis_penerimaan: jenisPenerimaan,
        no_faktur_pbf: noFakIn,
        tgl_faktur: tglFakturNorm,
        tgl_terima: tglTerimaNorm,
        tgl_jatuh_tempo: tglJtNorm,
        id_pbf: d.id_pbf || '',
        cabang_id: cabFak,
        gudang: String((d && d.gudang) || 'Gudang Utama').trim(),
        petugas: String((d && d.petugas) || userNama || userId || 'Pemilik / APJ').trim(),
        total_bruto: Math.max(0, Number(d.total_bruto !== undefined && d.total_bruto !== '' ? d.total_bruto : netto)),
        diskon_pbf: Math.max(0, Number(d.diskon_pbf || 0)),
        ppn_masukan: Math.max(0, Number(d.ppn_masukan || 0)),
        cashback: Math.max(0, Number(d.cashback || 0)),
        biaya_lainnya: Math.max(0, Number(d.biaya_lainnya || 0)),
        netto_hutang: netto,
        sisa_hutang: sisaHutang,
        status_bayar: statusBayar,
        foto_faktur_url: String(d.foto_faktur_url || '').trim(),
        status_bar: 'AKTIF',
        catatan: d.catatan || ''
      };
      db.faktur_pbf.unshift(f);
      const hppAlerts = [];
      const newBatches = [];
      const touchedObat = [];
      if (items.length) {
        // Hitung weighted average HPP (agregasi per obat + pro-rata diskon header + bonus HPP 0) & update MASTER_OBAT
        const stokSebelum = {};
        db.stok_batch.forEach((b) => {
          if (String(b.status_batch || 'AKTIF').toUpperCase() === 'AKTIF') {
            stokSebelum[b.id_obat] = (stokSebelum[b.id_obat] || 0) + Math.max(0, Number(b.qty_sisa || 0));
          }
        });
        const paidGrossFak = items.reduce((s, it) => {
          const qb = (it && it.qty_dasar !== undefined && it.qty_dasar !== '') ? Number(it.qty_dasar) : ((it && it.qty !== undefined && it.qty !== '') ? Number(it.qty) : Number((it && it.bonus_qty) || 0));
          const hu = (it && it.hpp_unit !== undefined && it.hpp_unit !== '') ? Number(it.hpp_unit) : 0;
          return s + (Number.isFinite(qb) && Number.isFinite(hu) && qb > 0 && hu > 0 ? (qb * hu) : 0);
        }, 0);
        const rawHeadDisc = Math.max(0, Number(d.diskon_pbf || 0));
        const batchDiscRatio = (!d.items_hpp_net && paidGrossFak > 0 && rawHeadDisc > 0)
          ? Math.max(0, (paidGrossFak - Math.min(paidGrossFak, rawHeadDisc)) / paidGrossFak)
          : 1;
        const byObatHpp = {};
        const hppAlertByObatDemo = {};
        items.forEach((it, i) => {
          const rawQty = (it && it.qty_dasar !== undefined && it.qty_dasar !== '') ? Number(it.qty_dasar) : ((it && it.qty !== undefined && it.qty !== '') ? Number(it.qty) : Number((it && it.bonus_qty) || 0));
          const qtyBase = Math.round(rawQty);
          if (qtyBase <= 0) return;
          const isBonusItem = Boolean(it && (it.is_bonus === true || String(it.is_bonus || '').toUpperCase() === 'YA' || Number(it.bonus_qty || 0) > 0));
          touchedObat.push(it.id_obat);
          const rawHppUnit = (it && it.hpp_unit !== undefined && it.hpp_unit !== '') ? Number(it.hpp_unit) : 0;
          const hppUnit = rawHppUnit > 0 ? Math.round(rawHppUnit * batchDiscRatio) : 0;
          const obat = db.master_obat.find((o) => o.id_obat === it.id_obat);
          if (obat) {
            if (!byObatHpp[it.id_obat]) byObatHpp[it.id_obat] = { sumQty: 0, sumVal: 0, lastHpp: 0 };
            byObatHpp[it.id_obat].sumQty += qtyBase;
            byObatHpp[it.id_obat].sumVal += (qtyBase * hppUnit);
            if (hppUnit > 0) {
              byObatHpp[it.id_obat].lastHpp = hppUnit;
              const prevRef = Math.max(0, _firstDemoPresentNum([obat.hpp_terakhir, obat.hpp_avg], 0));
              if (prevRef > 0 && hppUnit > prevRef) {
                const pct = Math.round(((hppUnit - prevRef) / prevRef) * 1000) / 10;
                const alertObjDemo = {
                  id_obat: it.id_obat,
                  nama_dagang: obat.nama_dagang,
                  old_hpp: prevRef,
                  new_hpp: hppUnit,
                  pct_naik: pct,
                  harga_umum: Number(obat.harga_umum || 0),
                  below_hpp: Number(obat.harga_umum || 0) > 0 && hppUnit >= Number(obat.harga_umum || 0)
                };
                if (Object.prototype.hasOwnProperty.call(hppAlertByObatDemo, it.id_obat)) {
                  const existAlert = hppAlertByObatDemo[it.id_obat];
                  if (alertObjDemo.new_hpp >= existAlert.new_hpp) {
                    const idxEx = hppAlerts.indexOf(existAlert);
                    if (idxEx >= 0) hppAlerts[idxEx] = alertObjDemo;
                    hppAlertByObatDemo[it.id_obat] = alertObjDemo;
                  }
                } else {
                  hppAlertByObatDemo[it.id_obat] = alertObjDemo;
                  hppAlerts.push(alertObjDemo);
                }
              }
            }
          }
          const batchId = 'BTH-' + Date.now() + '-' + i + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
          const hasRawEdDemo = it && it.tgl_kadaluarsa !== undefined && it.tgl_kadaluarsa !== null && String(it.tgl_kadaluarsa).trim() !== '' && String(it.tgl_kadaluarsa).trim() !== '-';
          let normEd = '2028-12-31';
          if (hasRawEdDemo) {
            normEd = _normalizeDateIsoDemo(it.tgl_kadaluarsa);
            if (!normEd || !/^\d{4}-\d{2}-\d{2}$/.test(normEd)) {
              const eBadItemEd = new Error('Format Tanggal Kadaluarsa (ED) item faktur PBF tidak valid: ' + it.tgl_kadaluarsa);
              eBadItemEd.statusCode = 400;
              throw eBadItemEd;
            }
          }
          const bNew = {
            id_batch: batchId, cabang_id: cabFak, id_obat: it.id_obat,
            no_batch: String(it.no_batch || ('NEW-' + i)).trim().toUpperCase(), tgl_kadaluarsa: normEd,
            qty_sisa: qtyBase, qty_awal: qtyBase, qty_karantina: 0, hpp_beli: hppUnit,
            no_faktur_pbf: d.no_faktur_pbf, status_batch: 'AKTIF', no_sp: noSp, updated_at: nowIso,
            is_konsinyasi: isKonsinyasi ? 'YA' : 'TIDAK', id_pbf: d.id_pbf || '',
            catatan: isBonusItem ? '[BONUS]' : ''
          };
          db.stok_batch.push(bNew);
          newBatches.push(bNew);
          const inMutRow = {
            id_mutasi: 'MSK-' + Date.now() + i,
            timestamp: mutasiTsDemo, cabang_id: cabFak, id_obat: it.id_obat, nama_dagang: (obat && obat.nama_dagang) || it.id_obat,
            id_batch: batchId, no_batch: bNew.no_batch, tgl_kadaluarsa: bNew.tgl_kadaluarsa,
            jenis_mutasi: isKonsinyasi ? 'KONSINYASI_MASUK' : 'PEMBELIAN_PBF', qty_ubah: qtyBase, stok_akhir: qtyBase,
            referensi_id: d.no_faktur_pbf, user_id: userId, catatan: (isKonsinyasi ? 'Terima Titip Jual Konsinyasi ' : 'Terima Faktur PBF ') + (d.id_pbf || '') + (noSp !== '-' ? ' (SP: ' + noSp + ')' : '') + (isBonusItem ? ' [BONUS]' : '')
          };
          db.mutasi_stok.unshift(inMutRow);
        });
        Object.keys(byObatHpp).forEach((oid) => {
          const obat = db.master_obat.find((o) => o.id_obat === oid);
          const entry = byObatHpp[oid];
          if (!obat || entry.sumQty <= 0) return;
          const oldQ = Number(stokSebelum[oid] || 0);
          const oldAvg = Math.max(0, _firstDemoPresentNum([obat.hpp_avg, obat.hpp_terakhir, entry.lastHpp > 0 ? entry.lastHpp : undefined], 0));
          if (entry.lastHpp > 0) obat.hpp_terakhir = entry.lastHpp;
          obat.hpp_avg = (oldQ + entry.sumQty) > 0
            ? Math.round(((oldQ * oldAvg) + entry.sumVal) / (oldQ + entry.sumQty))
            : (entry.lastHpp > 0 ? entry.lastHpp : oldAvg);
          obat.updated_at = nowIso;
          stokSebelum[oid] = oldQ + entry.sumQty;
        });
        let negPatchesDemo = [];
        if (newBatches.length) {
          const negRekonsilDemo = [];
          const negPatchDemoMap = {};
          const mutInByBatchDemo = {};
          db.mutasi_stok.forEach((m) => {
            if (m && m.id_batch && (m.jenis_mutasi === 'PEMBELIAN_PBF' || m.jenis_mutasi === 'KONSINYASI_MASUK') && m.referensi_id === d.no_faktur_pbf && !mutInByBatchDemo[m.id_batch]) {
              mutInByBatchDemo[m.id_batch] = m;
            }
          });
          newBatches.forEach((nb) => {
            if (String(nb.is_konsinyasi || '').toUpperCase() === 'YA') return;
            const negBatches = (db.stok_batch || []).filter((b) =>
              b && b.id_obat === nb.id_obat &&
              String(b.status_batch || 'AKTIF').toUpperCase() === 'AKTIF' &&
              Number(b.qty_sisa || 0) < 0 &&
              (String(b.cabang_id || 'ONS-01').trim() || 'ONS-01') === String(cabFak)
            ).sort((a, b) => String(a.updated_at || '').localeCompare(String(b.updated_at || '')));
            negBatches.forEach((negObj) => {
              if (Number(nb.qty_sisa || 0) <= 0 || Number(negObj.qty_sisa || 0) >= 0) return;
              const offset = Math.min(Number(nb.qty_sisa || 0), Math.abs(Number(negObj.qty_sisa || 0)));
              if (offset <= 0) return;
              negObj.qty_sisa = Number(negObj.qty_sisa || 0) + offset;
              if (negObj.qty_sisa >= 0) negObj.qty_sisa = 0;
              negObj.status_batch = negObj.qty_sisa === 0 ? 'HABIS' : 'AKTIF';
              negObj.catatan = (negObj.catatan ? negObj.catatan + ' | ' : '') + '[REKONSILIASI_STOK_MINUS: +' + offset + ' via ' + d.no_faktur_pbf + ']';
              negObj.updated_at = nowIso;
              negPatchDemoMap[String(negObj.id_batch)] = negObj;

              nb.qty_sisa = Math.max(0, Number(nb.qty_sisa || 0) - offset);
              if (nb.qty_sisa <= 0) nb.status_batch = 'HABIS';
              nb.catatan = (nb.catatan ? nb.catatan + ' | ' : '') + '[REKONSILIASI_STOK_MINUS: -' + offset + ' -> ' + negObj.id_batch + ']';
              if (mutInByBatchDemo[nb.id_batch]) mutInByBatchDemo[nb.id_batch].stok_akhir = nb.qty_sisa;

              db.mutasi_stok.unshift({
                id_mutasi: 'MSK-RN-' + Date.now() + '-' + negRekonsilDemo.length,
                timestamp: nowIso, cabang_id: cabFak, id_obat: nb.id_obat, id_batch: negObj.id_batch,
                jenis_mutasi: 'REKONSILIASI_STOK_MINUS', qty_ubah: offset, stok_akhir: negObj.qty_sisa,
                referensi_id: d.no_faktur_pbf, user_id: userId,
                catatan: 'REKONSILIASI_STOK_MINUS: Kompensasi utang stok minus ' + negObj.id_batch + ' oleh batch ' + nb.id_batch + ' (' + d.no_faktur_pbf + ')'
              });
              negRekonsilDemo.push({ id_obat: nb.id_obat, neg_batch: negObj.id_batch, new_batch: nb.id_batch, offset });
            });
          });
          negPatchesDemo = Object.keys(negPatchDemoMap).map((bid) => {
            const p = negPatchDemoMap[bid];
            return maskRow({
              id_batch: p.id_batch,
              cabang_id: p.cabang_id || cabFak,
              id_obat: p.id_obat,
              no_batch: p.no_batch || '',
              tgl_kadaluarsa: p.tgl_kadaluarsa || '',
              qty_sisa: p.qty_sisa,
              status_batch: p.status_batch,
              catatan: p.catatan,
              updated_at: p.updated_at
            }, role, 'STOK_BATCH');
          });
          if (negRekonsilDemo.length) {
            db.audit_log.unshift({
              id_audit: 'AUD-RN-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: cabFak,
              aksi: 'REKONSILIASI_STOK_MINUS', entitas: 'STOK_BATCH', entitas_id: f.id_beli,
              diff_sesudah_json: JSON.stringify({ no_faktur: d.no_faktur_pbf, rekonsiliasi: negRekonsilDemo })
            });
          }
        }
        _syncDemoMasterStockAndEd(db, touchedObat, cabFak);
        var _negPatchesDemoOut = negPatchesDemo;
      }
      if (d.id_sp || (noSp && noSp !== '-')) {
        const nextSpStatus = String(d.sp_status || '').toUpperCase() === 'DITERIMA_SEBAGIAN'
          ? 'DITERIMA_SEBAGIAN'
          : 'SELESAI_DITERIMA';
        (db.surat_pesanan || []).forEach((sp) => {
          const stSp = String(sp.status_sp || '').toUpperCase();
          if (stSp === 'DIBATALKAN' || stSp === 'BATAL') return;
          if (sp.cabang_id && String(sp.cabang_id) !== String(cabFak)) return;
          if ((d.id_sp && sp.id_sp === d.id_sp) || (!d.id_sp && noSp !== '-' && sp.no_sp === noSp)) {
            const curSpSt = String(sp.status_sp || '').toUpperCase();
            sp.status_sp = (curSpSt === 'SELESAI_DITERIMA') ? 'SELESAI_DITERIMA' : nextSpStatus;
            sp.no_faktur_pbf = d.no_faktur_pbf;
            sp.tgl_diterima = f.tgl_faktur || isoToday;
          }
        });
      }
      let jrnFak = null;
      if (!isKonsinyasi && bayarAwal > 0) {
        const metBeli = d.metode_bayar || 'TRANSFER_BANK';
        const akTag = String(d.id_akun || '').trim() || _resolveDemoCashAccountTag(metBeli);
        const rawPayDateSrc = (d.tgl_bayar !== undefined && d.tgl_bayar !== null && String(d.tgl_bayar).trim() !== '') ? d.tgl_bayar : witaToday;
        const tglBayarNorm = _normDemoDatePreview(rawPayDateSrc) || witaToday;
        jrnFak = {
          id_jurnal: _nextDemoJrnId(), tanggal: _toWitaIsoWithCurrentTimeDemo(tglBayarNorm, nowDt), cabang_id: f.cabang_id || cabFak,
          jenis_trx: 'KELUAR_PEMBELIAN_PBF', kategori: f.status_bayar === 'LUNAS' ? 'Pembayaran Faktur PBF Tunai/Lunas' : ('Uang Muka Faktur PBF (' + noFakIn + ')'),
          nominal: bayarAwal, metode: metBeli, referensi_id: noFakIn + ' [AKUN:' + akTag + ']',
          periode_bulan: tglBayarNorm.slice(0, 7) || _extractDemoPeriodeFromTanggal(rawPayDateSrc) || witaMonthNow, status_lock: 'TERBUKA', user_id: userId
        };
        db.jurnal_keuangan.push(jrnFak);
      }
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: cabFak, aksi: 'FAKTUR_PBF_CREATE', entitas: 'PEMBELIAN_PBF', entitas_id: f.id_beli, diff_sesudah_json: JSON.stringify({ no_faktur: d.no_faktur_pbf, no_sp: noSp, netto, hpp_naik: hppAlerts.length }) });
      db.epoch++;
      saveDb(db);
      const isNonSupvFakDemo = role !== 'Pemilik' && role !== 'APJ';
      return {
        item: maskRow(f, role, 'PEMBELIAN_PBF'),
        hpp_alerts: isNonSupvFakDemo ? [] : hppAlerts,
        new_batches: newBatches.map((nb) => maskRow(nb, role, 'STOK_BATCH')),
        neg_patches: Array.isArray(_negPatchesDemoOut) ? _negPatchesDemoOut : [],
        jurnal_entry: isNonSupvFakDemo ? null : jrnFak
      };
    }

    if (action === 'pengadaan.fakturCancel') {
      const idBeli = String((d && d.id_beli) || '').trim();
      const noFak = String((d && d.no_faktur_pbf) || '').trim();
      const reason = String((d && d.alasan) || 'Faktur dibatalkan').trim();
      const reqBranchCancelDemo = (role === 'Pemilik' && d && d.cabang_id && String(d.cabang_id).trim().toUpperCase() !== 'ALL')
        ? String(d.cabang_id).trim()
        : '';
      const fakMatchesDemo = (db.faktur_pbf || []).filter((x) => {
        if (idBeli) return x.id_beli === idBeli;
        const fCabD = String(x.cabang_id || 'ONS-01').trim() || 'ONS-01';
        if (role !== 'Pemilik' && fCabD !== cabang) return false;
        if (reqBranchCancelDemo && fCabD !== reqBranchCancelDemo) return false;
        return Boolean(noFak && x.no_faktur_pbf === noFak);
      });
      const activeMatchesDemo = fakMatchesDemo.filter((x) => String(x.status_bayar || '').toUpperCase() !== 'DIBATALKAN');
      if (!idBeli && activeMatchesDemo.length > 1) {
        const errAmb = new Error('Terdapat beberapa faktur aktif dengan nomor "' + noFak + '" di cabang berbeda. Pilih id_beli atau tentukan cabang_id secara eksplisit.');
        errAmb.statusCode = 409;
        throw errAmb;
      }
      const f = idBeli ? fakMatchesDemo[0] : (activeMatchesDemo[0] || fakMatchesDemo[0]);
      if (!f) throw new Error('Faktur PBF tidak ditemukan.');
      const fakCabNorm = String(f.cabang_id || 'ONS-01').trim() || 'ONS-01';
      if (role !== 'Pemilik' && fakCabNorm !== cabang) {
        throw new Error('AKSES DITOLAK: Faktur PBF milik cabang lain.');
      }
      if (String(f.status_bayar || '').toUpperCase() === 'DIBATALKAN') throw new Error('Faktur ini sudah dibatalkan sebelumnya.');
      const activeBatches = (db.stok_batch || []).filter((b) => b.no_faktur_pbf === f.no_faktur_pbf && String(b.status_batch || '').toUpperCase() !== 'DIBATALKAN' && (String(b.cabang_id || 'ONS-01').trim() || 'ONS-01') === fakCabNorm);
      const activeBatchIds = new Set(activeBatches.map((b) => b.id_batch));
      const hasNegReconcileDemo = activeBatches.some((b) => String(b.catatan || '').includes('REKONSILIASI_STOK_MINUS') || (b.qty_awal !== undefined && Number(b.qty_sisa || 0) < Number(b.qty_awal || 0)))
        || (db.mutasi_stok || []).some((m) => String(m.jenis_mutasi || '').toUpperCase() === 'REKONSILIASI_STOK_MINUS' && String(m.referensi_id || '') === String(f.no_faktur_pbf) && (!m.cabang_id || !f.cabang_id || (String(m.cabang_id || 'ONS-01').trim() || 'ONS-01') === fakCabNorm));
      if (hasNegReconcileDemo) {
        const errRec = new Error('Sebagian stok batch dari faktur "' + f.no_faktur_pbf + '" sudah terpakai untuk rekonsiliasi stok minus (REKONSILIASI_STOK_MINUS).');
        errRec.statusCode = 409;
        throw errRec;
      }
      const hasOut = (db.mutasi_stok || []).some((m) => activeBatchIds.has(m.id_batch) && Number(m.qty_ubah || 0) < 0);
      if (hasOut) throw new Error('Sebagian stok batch dari faktur "' + f.no_faktur_pbf + '" sudah terjual/bermutasi. Gunakan menu Retur BAR-PBF.');
      const paidBeforeDemo = Math.max(0, Number((f.netto_hutang !== undefined && f.netto_hutang !== '' && f.netto_hutang !== null) ? f.netto_hutang : (f.total_bruto || 0)) - Number(f.sisa_hutang || 0));
      const cancelPeriodeDemo = witaMonthNow;
      const fakPeriodeDemo = _extractDemoPeriodeFromTanggal(f.tgl_faktur) || String(f.tgl_faktur || '').trim().slice(0, 7);
      const fakCabLockDemo = f.cabang_id || cabang;
      if (fakPeriodeDemo) _assertDemoPeriodNotLocked(db, fakPeriodeDemo, fakCabLockDemo, 'Periode faktur ' + fakPeriodeDemo + ' sudah TERKUNCI; faktur tidak dapat dibatalkan.');
      _assertDemoPeriodNotLocked(db, cancelPeriodeDemo, fakCabLockDemo);
      f.status_bayar = 'DIBATALKAN';
      f.sisa_hutang = 0;
      f.status_bar = 'DIBATALKAN';
      f.catatan = (f.catatan ? f.catatan + ' | ' : '') + '[DIBATALKAN: ' + reason + ']';
      const touched = [];
      const canceledBatchIds = [];
      const cancelMutasi = [];
      const fakturTglCancDemo = _normalizeDateIsoDemo(f.tgl_faktur) || '';
      const cancelMutasiTsDemo = (fakturTglCancDemo && /^\d{4}-\d{2}-\d{2}$/.test(fakturTglCancDemo) && fakturTglCancDemo < witaToday)
        ? new Date(fakturTglCancDemo + 'T04:00:00Z').toISOString()
        : nowIso;
      activeBatches.forEach((b) => {
        if (b.id_batch) canceledBatchIds.push(String(b.id_batch));
        const qtyBefore = Math.max(0, Number(b.qty_sisa || 0));
        if (qtyBefore > 0) {
          const mutEntry = {
            id_mutasi: 'CNC-' + Date.now() + '-' + touched.length, timestamp: cancelMutasiTsDemo, cabang_id: b.cabang_id || f.cabang_id || cabang,
            id_obat: b.id_obat, id_batch: b.id_batch, jenis_mutasi: 'BATAL_FAKTUR_PBF', qty_ubah: -qtyBefore, stok_akhir: 0,
            referensi_id: f.no_faktur_pbf, user_id: userId, catatan: 'Pembatalan faktur PBF ' + f.no_faktur_pbf + ': ' + reason
          };
          db.mutasi_stok.unshift(mutEntry);
          cancelMutasi.push(mutEntry);
        }
        b.status_batch = 'DIBATALKAN';
        b.qty_sisa = 0;
        b.updated_at = nowIso;
        if (b.id_obat) touched.push(b.id_obat);
      });
      const linkedNoSpDemo = String(f.no_sp || '').trim();
      let reversedSpDemo = null;
      if (linkedNoSpDemo && linkedNoSpDemo !== '-') {
        const otherActiveFaks = (db.faktur_pbf || []).filter((x) => String(x.id_beli) !== String(f.id_beli) && String(x.no_sp || '').trim() === linkedNoSpDemo && String(x.status_bayar || '').toUpperCase() !== 'DIBATALKAN' && (!f.cabang_id || !x.cabang_id || String(x.cabang_id) === String(f.cabang_id)));
        if (!otherActiveFaks.length) {
          (db.surat_pesanan || []).forEach((sp) => {
            if (String(sp.no_sp || '').trim() === linkedNoSpDemo && ['SELESAI_DITERIMA', 'DITERIMA_SEBAGIAN'].includes(String(sp.status_sp || '').toUpperCase()) && (!f.cabang_id || !sp.cabang_id || String(sp.cabang_id) === String(f.cabang_id))) {
              sp.status_sp = 'DIKIRIM_PBF';
              if (String(sp.no_faktur_pbf || '') === f.no_faktur_pbf) sp.no_faktur_pbf = '';
              sp.tgl_diterima = '';
              sp.updated_at = nowIso;
              reversedSpDemo = Object.assign({}, sp);
            }
          });
        } else {
          const newestRemFak = otherActiveFaks.slice().sort((a, b) => {
            const da = String((a && (a.tgl_faktur || a.tgl_terima)) || '').slice(0, 10);
            const dbDt = String((b && (b.tgl_faktur || b.tgl_terima)) || '').slice(0, 10);
            if (dbDt !== da) return dbDt.localeCompare(da);
            return String((b && (b.updated_at || b.tgl_terima || b.tgl_faktur)) || '').localeCompare(String((a && (a.updated_at || a.tgl_terima || a.tgl_faktur)) || ''));
          })[0];
          (db.surat_pesanan || []).forEach((sp) => {
            if (String(sp.no_sp || '').trim() === linkedNoSpDemo && ['SELESAI_DITERIMA', 'DITERIMA_SEBAGIAN'].includes(String(sp.status_sp || '').toUpperCase()) && (!f.cabang_id || !sp.cabang_id || String(sp.cabang_id) === String(f.cabang_id))) {
              if (String(sp.status_sp || '').toUpperCase() === 'SELESAI_DITERIMA') sp.status_sp = 'DITERIMA_SEBAGIAN';
              if (newestRemFak) {
                sp.no_faktur_pbf = newestRemFak.no_faktur_pbf || '';
                sp.tgl_diterima = newestRemFak.tgl_faktur || newestRemFak.tgl_terima || '';
              }
              sp.updated_at = nowIso;
              reversedSpDemo = Object.assign({}, sp);
            }
          });
        }
      }
      let canceledJrnCount = 0;
      const revJrnDemo = [];
      if (paidBeforeDemo > 0 && String(f.jenis_penerimaan || '').toUpperCase() !== 'KONSINYASI') {
        const targetFakNoDemo = String(f.no_faktur_pbf || '');
        const payJrnsDemo = (db.jurnal_keuangan || []).filter((j) => {
          const jt = String((j && j.jenis_trx) || '').toUpperCase();
          if (jt !== 'KELUAR_PEMBELIAN_PBF' && jt !== 'KELUAR_PEMBAYARAN_PBF' && jt !== 'BAYAR_HUTANG_PBF') return false;
          const sameCabJ = !j.cabang_id || !f.cabang_id || String(j.cabang_id) === String(f.cabang_id);
          if (!sameCabJ) return false;
          const rawRef = String(j.referensi_id || '').trim();
          const baseRef = rawRef.replace(/\s*\[AKUN:[^\]]+\]/gi, '').replace(/\s+\(.*$/, '').trim();
          return baseRef === targetFakNoDemo || rawRef === targetFakNoDemo || rawRef.indexOf(targetFakNoDemo + ' [') === 0 || rawRef.indexOf(targetFakNoDemo + ' (') === 0;
        });
        const revBucketsDemo = {};
        let remRevDemo = paidBeforeDemo;
        const _normRevMetodeDemo = (mVal) => {
          const mStr = String(mVal || '').trim().toUpperCase();
          if (!mStr) return 'TRANSFER_BANK';
          if (mStr === 'TUNAI' || mStr === 'KAS_LACI' || mStr === 'CASH') return 'TUNAI';
          return mStr;
        };
        const _extractAkunTagDemo = (refStr, revMet) => {
          const akMatch = String(refStr || '').match(/\[AKUN:([^\]]+)\]/i);
          if (akMatch && akMatch[1]) return String(akMatch[1]).trim();
          return _resolveDemoCashAccountTag(revMet);
        };
        payJrnsDemo.forEach((j) => {
          if (remRevDemo <= 0) return;
          const bucketMet = _normRevMetodeDemo(j.metode);
          const bucketAk = _extractAkunTagDemo(j.referensi_id, bucketMet);
          const takeAmt = Math.min(remRevDemo, Math.max(0, Number(j.nominal || 0)));
          if (takeAmt > 0) {
            const bKey = bucketMet + '|' + bucketAk;
            if (!revBucketsDemo[bKey]) revBucketsDemo[bKey] = { metode: bucketMet, akun: bucketAk, nominal: 0 };
            revBucketsDemo[bKey].nominal += takeAmt;
            remRevDemo -= takeAmt;
          }
        });
        if (remRevDemo > 0) {
          const fallbackMet = _normRevMetodeDemo(f.metode_bayar || f.metode || '');
          const fallbackAk = (f.id_akun && String(f.id_akun).trim())
            ? String(f.id_akun).trim()
            : _extractAkunTagDemo(f.referensi_id || '', fallbackMet);
          const fbKey = fallbackMet + '|' + fallbackAk;
          if (!revBucketsDemo[fbKey]) revBucketsDemo[fbKey] = { metode: fallbackMet, akun: fallbackAk, nominal: 0 };
          revBucketsDemo[fbKey].nominal += remRevDemo;
        }
        Object.keys(revBucketsDemo).filter((k) => revBucketsDemo[k].nominal > 0).forEach((bKey, idxBkt) => {
          const bkt = revBucketsDemo[bKey];
          const jrnCancelObj = {
            id_jurnal: 'JRN-CANC-' + Date.now() + '-' + idxBkt, tanggal: nowIso, cabang_id: f.cabang_id || cabang,
            jenis_trx: 'MASUK_RETUR_PEMBELIAN_PBF', kategori: 'Pembalikan Kas Pembatalan Faktur PBF (' + targetFakNoDemo + ')',
            nominal: bkt.nominal, metode: bkt.metode, referensi_id: targetFakNoDemo + ' [AKUN:' + bkt.akun + ']',
            periode_bulan: witaMonthNow, status_lock: 'TERBUKA', user_id: userId
          };
          db.jurnal_keuangan.push(jrnCancelObj);
          revJrnDemo.push(jrnCancelObj);
        });
        canceledJrnCount = revJrnDemo.length;
      }
      const cancelCabSyncDemo = f.cabang_id || cabang;
      _syncDemoMasterStockAndEd(db, touched, cancelCabSyncDemo);
      if (touched.length) {
        const affectedSetDemo = new Set(touched.map((x) => String(x || '').trim()).filter(Boolean));
        const remStatsByObatDemo = {};
        affectedSetDemo.forEach((oid) => {
          remStatsByObatDemo[oid] = { activePaidQty: 0, activePaidVal: 0, activeBonusQty: 0, activeLastHpp: 0, activeLastTs: '', histLastHpp: 0, histLastTs: '' };
        });
        (db.stok_batch || []).forEach((b) => {
          const oid = String((b && b.id_obat) || '').trim();
          if (!oid || !affectedSetDemo.has(oid)) return;
          const stB = String(b.status_batch || 'AKTIF').toUpperCase();
          if (stB === 'DIBATALKAN' || stB === 'BATAL') return;
          const st = remStatsByObatDemo[oid];
          const h = Number(b.hpp_beli || 0);
          const bTs = String(b.updated_at || '');
          if (Number.isFinite(h) && h > 0 && (st.histLastHpp === 0 || bTs >= st.histLastTs)) {
            st.histLastHpp = h;
            st.histLastTs = bTs;
          }
          if (stB !== 'AKTIF') return;
          const q = Math.max(0, Number(b.qty_sisa || 0));
          if (q <= 0) return;
          if (!Number.isFinite(h) || h <= 0) {
            st.activeBonusQty += q;
            return;
          }
          st.activePaidQty += q;
          st.activePaidVal += q * h;
          if (st.activeLastHpp === 0 || bTs >= st.activeLastTs) {
            st.activeLastHpp = h;
            st.activeLastTs = bTs;
          }
        });
        (db.master_obat || []).forEach((m) => {
          const st = remStatsByObatDemo[String((m && m.id_obat) || '').trim()];
          if (!st) return;
          if (st.activePaidQty > 0 && st.activePaidVal > 0) {
            m.hpp_avg = Math.round(st.activePaidVal / (st.activePaidQty + st.activeBonusQty));
            if (st.activeLastHpp > 0) m.hpp_terakhir = Math.round(st.activeLastHpp);
          } else if (st.activeBonusQty > 0) {
            m.hpp_avg = 0;
            m.hpp_terakhir = st.histLastHpp > 0 ? Math.round(st.histLastHpp) : 0;
          } else if (st.histLastHpp > 0) {
            m.hpp_avg = Math.round(st.histLastHpp);
            m.hpp_terakhir = Math.round(st.histLastHpp);
          } else {
            m.hpp_avg = 0;
            m.hpp_terakhir = 0;
          }
          m.updated_at = nowIso;
        });
      }
      db.epoch++;
      saveDb(db);
      const outCancelFak = {
        ok: true,
        item: maskRow(f, role, 'PEMBELIAN_PBF'),
        reversed_sp: reversedSpDemo ? maskRow(reversedSpDemo, role, 'SURAT_PESANAN') : null,
        canceled_batch_ids: canceledBatchIds,
        mutasi_stok: cancelMutasi.map((m) => maskRow(m, role)),
        jurnal_entries: revJrnDemo.map((j) => maskRow(j, role, 'KEUANGAN_KAS_PAJAK')),
        journals_added: canceledJrnCount
      };
      if (role === 'Pemilik' || role === 'APJ') {
        outCancelFak.reversed_cash = paidBeforeDemo;
      }
      return outCancelFak;
    }

    if (action === 'pengadaan.returBar') {
      const b = db.stok_batch.find((x) => x.id_batch === d.id_batch);
      if (!b) throw new Error('Batch retur tidak ditemukan.');
      if (role !== 'Pemilik' && b.cabang_id && String(b.cabang_id) !== cabang) {
        throw new Error('AKSES DITOLAK: Batch retur milik cabang lain.');
      }
      const rawReqQty = Number(d.qty_retur || 0);
      if (!Number.isFinite(rawReqQty) || rawReqQty <= 0 || Math.abs(rawReqQty - Math.round(rawReqQty)) > 1e-6) {
        const errRetQty = new Error('Qty retur tidak valid (wajib bilangan bulat > 0).');
        errRetQty.statusCode = 400;
        throw errRetQty;
      }
      const reqQty = Math.round(rawReqQty);
      const metodePreBar = String(d.metode_penyelesaian || 'POTONG_HUTANG').toUpperCase();
      const akunKasPreBar = String(d.akun_kas || 'KAS-01').trim() || 'KAS-01';
      if (metodePreBar === 'AKUN_KAS') {
        let isKonsPreBarD = String(b.is_konsinyasi || '').toUpperCase() === 'YA' || String(b.is_konsinyasi || '') === 'true';
        if (!isKonsPreBarD && b.no_faktur_pbf && Array.isArray(db.faktur_pbf)) {
          const defBrPreBar = _demoDefBranch();
          const bCabPreBar = String(b.cabang_id || cabang || defBrPreBar).trim() || defBrPreBar;
          isKonsPreBarD = db.faktur_pbf.some((f) => {
            if (!f) return false;
            const fCab = String(f.cabang_id || defBrPreBar).trim() || defBrPreBar;
            if (fCab !== bCabPreBar) return false;
            const stPayF = String(f.status_bayar || '').toUpperCase();
            const stBarF = String(f.status_bar || '').toUpperCase();
            if (stPayF === 'DIBATALKAN' || stPayF === 'BATAL' || stBarF === 'DIBATALKAN' || stBarF === 'BATAL') return false;
            return String(f.no_faktur_pbf || '') === String(b.no_faktur_pbf) && (String(f.jenis_penerimaan || '').toUpperCase() === 'KONSINYASI' || stPayF === 'KONSINYASI');
          });
        }
        if (isKonsPreBarD) {
          const eKnsAk = new Error('Batch konsinyasi tidak dapat diretur dengan refund AKUN_KAS; gunakan konsinyasi.returnUnsold.');
          eKnsAk.statusCode = 400;
          throw eKnsAk;
        }
      }
      if (metodePreBar === 'AKUN_KAS' && akunKasPreBar.toUpperCase() !== 'KAS-01' && role !== 'Pemilik' && role !== 'APJ') {
        const pinRetBar = String(d.supervisor_pin || d.apj_pin || d.pin || '').trim();
        const spvRetBar = pinRetBar ? _verifyDemoSupPin(db, pinRetBar, d.supervisor_username || d.username, userId, cabang) : null;
        if (!spvRetBar) {
          throw new Error('AKSES DITOLAK: Refund BAR PBF ke akun non-KAS-01 (' + akunKasPreBar + ') oleh Kasir memerlukan otorisasi PIN APJ/Pemilik.');
        }
      }
      const sisa = Math.max(0, Number(b.qty_sisa || 0));
      const kar = Math.max(0, Number(b.qty_karantina || 0));
      const curSt = String(b.status_batch || 'AKTIF').toUpperCase();
      const explicitKar = Boolean(d && (d.dari_karantina === true || d.dari_karantina === 'true' || d.dari_karantina === 1));
      const useKar = explicitKar || (curSt.indexOf('KARANTINA') === 0 && kar > 0);
      const availPool = useKar ? kar : sisa;
      if (explicitKar && kar <= 0) {
        const eKar0 = new Error('Stok karantina batch ini kosong (0) sehingga tidak dapat diretur dari karantina.');
        eKar0.statusCode = 409;
        throw eKar0;
      }
      if (availPool <= 0) {
        const ePool0 = new Error('Stok batch sudah kosong (0) sehingga tidak dapat diretur lagi.');
        ePool0.statusCode = 409;
        throw ePool0;
      }
      if (reqQty > availPool) {
        const eOver = new Error('Qty retur (' + reqQty + ') melebihi sisa stok' + (useKar ? ' karantina' : '') + ' tersedia (' + availPool + ').');
        eOver.statusCode = 400;
        throw eOver;
      }
      const hasRetDate = d.tanggal !== undefined && d.tanggal !== null && String(d.tanggal).trim() !== '';
      const tglRetur = hasRetDate ? _parseStrictDemoCalendarYmd(d.tanggal, 'tanggal retur BAR-PBF') : witaToday;
      const perRetBar = tglRetur.slice(0, 7);
      _assertDemoPeriodNotLocked(db, perRetBar, b.cabang_id || cabang);
      const reqIdBeliBarDemo = String((d && d.id_beli) || '').trim();
      if (reqIdBeliBarDemo && Array.isArray(db.faktur_pbf)) {
        const bCabBarD = String(b.cabang_id || 'ONS-01').trim() || 'ONS-01';
        const fakPreBarD = db.faktur_pbf.find((f) => String(f.id_beli || '').trim() === reqIdBeliBarDemo && (String(f.cabang_id || 'ONS-01').trim() || 'ONS-01') === bCabBarD);
        if (fakPreBarD) {
          const fStPayPreD = String(fakPreBarD.status_bayar || '').trim().toUpperCase();
          const fStBarPreD = String(fakPreBarD.status_bar || '').trim().toUpperCase();
          if (fStPayPreD === 'DIBATALKAN' || fStPayPreD === 'BATAL' || fStBarPreD === 'DIBATALKAN') {
            const errCancBarD = new Error('Faktur PBF sudah DIBATALKAN dan tidak dapat diretur/dipotong hutangnya.');
            errCancBarD.statusCode = 400;
            throw errCancBarD;
          }
        }
      }
      const metode = String(d.metode_penyelesaian || 'POTONG_HUTANG').toUpperCase();
      const akunKas = String(d.akun_kas || 'KAS-01').trim() || 'KAS-01';
      let repEdNorm = '';
      if (metode === 'TUKAR_BARANG' && d.no_batch_pengganti && d.ed_pengganti) {
        repEdNorm = _normalizeDateIsoDemo(d.ed_pengganti);
        if (!repEdNorm || !/^\d{4}-\d{2}-\d{2}$/.test(repEdNorm)) {
          const eBadRepEd = new Error('Format Tanggal Kadaluarsa batch pengganti (ed_pengganti) tidak valid: ' + d.ed_pengganti);
          eBadRepEd.statusCode = 400;
          throw eBadRepEd;
        }
      }
      const cut = Math.min(availPool, reqQty);
      if (useKar) {
        b.qty_karantina = kar - cut;
        if (Number(b.qty_karantina || 0) <= 0 && Number(b.qty_sisa || 0) === 0) b.status_batch = 'RETUR_PBF';
      } else {
        b.qty_sisa = sisa - cut;
        if (Number(b.qty_sisa || 0) === 0 && Number(b.qty_karantina || 0) <= 0) b.status_batch = 'RETUR_PBF';
      }
      b.updated_at = nowIso;
      const batchHppBar = Math.max(0, Number(b.hpp_beli || 0));
      const rawHargaRetur = (d.harga_retur !== undefined && d.harga_retur !== '' && Number.isFinite(Number(d.harga_retur)) && Number(d.harga_retur) >= 0)
        ? Number(d.harga_retur)
        : batchHppBar;
      const isSupvBar = role === 'Pemilik' || role === 'APJ';
      const unitReturPrice = isSupvBar ? rawHargaRetur : Math.min(rawHargaRetur, batchHppBar);
      const val = Math.round(cut * unitReturPrice);
      const obat = db.master_obat.find((o) => o.id_obat === b.id_obat) || {};
      const noBar = d.no_bar || ('BAR-' + isoToday);
      const brRet = b.cabang_id || cabang;
      const rawEstPpnRetD = Number((d && d.est_ppn_retur) || 0);
      const estPpnRetNoteD = (Number.isFinite(rawEstPpnRetD) && rawEstPpnRetD > 0 && _isDemoStorePkp(_getDemoStoreProfile(db, brRet)))
        ? (' [Est PPN Retur: Rp ' + Math.round(rawEstPpnRetD) + ']')
        : '';
      db.mutasi_stok.unshift({
        id_mutasi: 'BAR-' + Date.now(),
        timestamp: nowIso, cabang_id: brRet, id_obat: b.id_obat, nama_dagang: obat.nama_dagang || b.id_obat,
        id_batch: b.id_batch, no_batch: b.no_batch, tgl_kadaluarsa: b.tgl_kadaluarsa || '',
        jenis_mutasi: 'RETUR_PBF', qty_ubah: -cut, stok_akhir: b.qty_sisa,
        referensi_id: noBar, user_id: userId, catatan: (d.alasan || 'Retur ED/Rusak ke PBF') + (useKar ? ' [Dari Karantina]' : '') + estPpnRetNoteD
      });
      let replacementBatch = null;
      if (metode === 'TUKAR_BARANG' && d.no_batch_pengganti && d.ed_pengganti) {
        let repIsKons = String(b.is_konsinyasi || '').toUpperCase() === 'YA' || String(b.is_konsinyasi || '') === 'true';
        if (!repIsKons && b.no_faktur_pbf && Array.isArray(db.faktur_pbf)) {
          const defBrRet = _demoDefBranch();
          const retCabNorm = String(brRet || defBrRet).trim() || defBrRet;
          repIsKons = db.faktur_pbf.some((f) => {
            if (!f) return false;
            const fCab = String(f.cabang_id || defBrRet).trim() || defBrRet;
            if (fCab !== retCabNorm) return false;
            const stPayF = String(f.status_bayar || '').toUpperCase();
            const stBarF = String(f.status_bar || '').toUpperCase();
            if (stPayF === 'DIBATALKAN' || stPayF === 'BATAL' || stBarF === 'DIBATALKAN' || stBarF === 'BATAL') return false;
            return String(f.no_faktur_pbf || '') === String(b.no_faktur_pbf) && (String(f.jenis_penerimaan || '').toUpperCase() === 'KONSINYASI' || stPayF === 'KONSINYASI');
          });
        }
        replacementBatch = {
          id_batch: 'BTH-REP-' + Date.now().toString().slice(-5),
          cabang_id: brRet,
          id_obat: b.id_obat,
          no_batch: String(d.no_batch_pengganti).trim().toUpperCase(),
          tgl_kadaluarsa: repEdNorm,
          qty_sisa: cut,
          qty_awal: cut,
          qty_karantina: 0,
          hpp_beli: Math.max(0, _firstDemoPresentNum([unitReturPrice, b.hpp_beli], 0)),
          no_faktur_pbf: noBar + '-PENGGANTI',
          status_batch: 'AKTIF',
          no_sp: b.no_sp || '-',
          is_konsinyasi: repIsKons ? 'YA' : 'TIDAK',
          id_pbf: d.supplier || b.id_pbf || '',
          updated_at: nowIso
        };
        db.stok_batch.push(replacementBatch);
        db.mutasi_stok.unshift({
          id_mutasi: 'TRP-' + Date.now(),
          timestamp: nowIso, cabang_id: brRet, id_obat: b.id_obat, nama_dagang: obat.nama_dagang || b.id_obat,
          id_batch: replacementBatch.id_batch, no_batch: replacementBatch.no_batch, tgl_kadaluarsa: replacementBatch.tgl_kadaluarsa,
          jenis_mutasi: 'RETUR_TUKAR_MASUK', qty_ubah: cut, stok_akhir: cut,
          referensi_id: noBar, user_id: userId, catatan: 'Barang pengganti tukar PBF (' + replacementBatch.no_batch + ')'
        });
      }
      _syncDemoMasterStockAndEd(db, [b.id_obat], brRet);
      let jurnalRefund = null;
      if (metode === 'AKUN_KAS' && val > 0) {
        const akRetDemoUp = akunKas.toUpperCase();
        const metRetDemo = akRetDemoUp === 'KAS-01' ? 'TUNAI'
          : (akRetDemoUp === 'WALLET-01' ? 'QRIS'
            : (akRetDemoUp === 'KAS-02' ? 'BRANKAS' : 'TRANSFER'));
        const retJrnSrc = (hasRetDate && !(d.tanggal instanceof Date) && /T\d{2}:\d{2}/.test(String(d.tanggal).trim()))
          ? String(d.tanggal).trim()
          : tglRetur;
        jurnalRefund = {
          id_jurnal: 'JRN-RET-' + Date.now(),
          tanggal: _toWitaIsoWithCurrentTimeDemo(retJrnSrc, nowDt),
          cabang_id: brRet,
          jenis_trx: 'MASUK_RETUR_PBF',
          kategori: 'Refund Retur PBF ' + noBar + (d.supplier ? (' (' + d.supplier + ')') : ''),
          nominal: val,
          metode: metRetDemo,
          referensi_id: noBar + ' [AKUN:' + akunKas + ']',
          periode_bulan: perRetBar,
          status_lock: 'TERBUKA',
          user_id: userId
        };
        db.jurnal_keuangan.unshift(jurnalRefund);
      }
      let actualPotongHutang = 0;
      if (reqIdBeliBarDemo || b.no_faktur_pbf) {
        const fTarget = db.faktur_pbf.find((f) => {
          const matchCab = (String(f.cabang_id || 'ONS-01').trim() || 'ONS-01') === (String(brRet || 'ONS-01').trim() || 'ONS-01');
          const fStPay = String(f.status_bayar || '').trim().toUpperCase();
          const fStBar = String(f.status_bar || '').trim().toUpperCase();
          const notCancelled = fStPay !== 'DIBATALKAN' && fStPay !== 'BATAL' && fStBar !== 'DIBATALKAN';
          return matchCab && notCancelled && ((reqIdBeliBarDemo && String(f.id_beli || '').trim() === reqIdBeliBarDemo) || (!reqIdBeliBarDemo && b.no_faktur_pbf && f.no_faktur_pbf === b.no_faktur_pbf));
        });
        if (fTarget) {
          const isKons = String(fTarget.jenis_penerimaan || '').toUpperCase() === 'KONSINYASI' || String(fTarget.status_bayar || '').toUpperCase() === 'KONSINYASI';
          const isLunas = String(fTarget.status_bayar || '').toUpperCase() === 'LUNAS';
          if (metode === 'POTONG_HUTANG' && !isKons) {
            const isSisaBlankBar = (fTarget.sisa_hutang === '' || fTarget.sisa_hutang === null || fTarget.sisa_hutang === undefined);
            const baseTagihanBar = (fTarget.netto_hutang !== undefined && fTarget.netto_hutang !== '' && fTarget.netto_hutang !== null)
              ? Number(fTarget.netto_hutang || 0)
              : Number(fTarget.total_bruto || 0);
            const prevSisa = isSisaBlankBar
              ? (isLunas ? 0 : Math.max(0, Number.isFinite(baseTagihanBar) ? baseTagihanBar : 0))
              : (isLunas ? 0 : Math.max(0, Number(fTarget.sisa_hutang || 0)));
            const cutAmt = Math.min(prevSisa, val);
            fTarget.sisa_hutang = Math.max(0, prevSisa - cutAmt);
            actualPotongHutang += cutAmt;
            if (fTarget.sisa_hutang === 0) fTarget.status_bayar = 'LUNAS';
            else if (fTarget.sisa_hutang < Number(fTarget.netto_hutang || fTarget.total_bruto || 0)) fTarget.status_bayar = 'SEBAGIAN';
            fTarget.status_bar = 'RETUR_DIBUAT';
          } else if (metode === 'AKUN_KAS') {
            fTarget.status_bar = 'RETUR_REFUND_KAS';
          } else if (metode === 'TUKAR_BARANG') {
            fTarget.status_bar = replacementBatch ? 'TUKAR_SELESAI' : 'MENUNGGU_PENGGANTI';
          } else {
            fTarget.status_bar = 'RETUR_DIBUAT';
          }
        }
      }
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: brRet, aksi: 'BAR_PBF_RETUR', entitas: 'STOK_BATCH', entitas_id: b.id_batch, diff_sesudah_json: JSON.stringify({ qty_retur: cut, metode, nilai_retur: val, potongan_hutang: actualPotongHutang }) });
      db.epoch++;
      saveDb(db);
      const isKasirBar = role === 'Kasir';
      const maskedRepBatch = replacementBatch ? maskRow(replacementBatch, role, 'STOK_BATCH') : replacementBatch;
      const barOut = { ok: true, qty_retur: cut, metode_penyelesaian: metode, nilai_retur: isKasirBar ? 0 : val, nilai_potong_hutang: isKasirBar ? 0 : actualPotongHutang, replacement_batch: maskedRepBatch, jurnal_entry: isKasirBar ? null : jurnalRefund };
      if (metode === 'POTONG_HUTANG' && actualPotongHutang <= 0) {
        barOut.warning = 'Tidak ada sisa hutang faktur PBF yang terpotong (faktur lunas, konsinyasi, atau belum tertaut).';
      }
      return barOut;
    }

    if (action === 'klinis.save') {
      const idKlinis = String((d && d.id_klinis) || ('KLN-' + Date.now()));
      const idx = db.rekam_klinis.findIndex((x) => String(x.id_klinis || '') === idKlinis);
      const prev = idx >= 0 ? db.rekam_klinis[idx] : {};
      if (idx >= 0 && role !== 'Pemilik' && prev.cabang_id && String(prev.cabang_id) !== cabang) {
        throw new Error('AKSES DITOLAK: Rekam klinis milik cabang lain.');
      }
      const klinisCab = (idx >= 0 && prev.cabang_id) ? String(prev.cabang_id) : cabang;
      const isApjOrOwnerKlinisDemo = role === 'Pemilik' || role === 'APJ';
      let nextStatusKlinis = String(
        d.status_klinis !== undefined
          ? (d.status_klinis || '')
          : ((idx >= 0 && prev.status_klinis) || (isApjOrOwnerKlinisDemo ? 'TERVERIFIKASI_APJ' : 'ANTRIAN_APJ'))
      ).trim();
      if (!nextStatusKlinis) nextStatusKlinis = isApjOrOwnerKlinisDemo ? 'TERVERIFIKASI_APJ' : 'ANTRIAN_APJ';
      let nextVerifiedByKlinis = '';
      if (isApjOrOwnerKlinisDemo) {
        nextVerifiedByKlinis = String(
          d.apj_pin_verified_by !== undefined
            ? (d.apj_pin_verified_by || userNama || '')
            : ((idx >= 0 && prev.apj_pin_verified_by) || userNama || '')
        ).trim();
      } else {
        const supPinKlnDemo = String(d.supervisor_pin || d.apj_pin || d.pin || '').trim();
        let spvKlnDemo = null;
        if (supPinKlnDemo) {
          spvKlnDemo = _verifyDemoSupPin(db, supPinKlnDemo, d.supervisor_username || d.username, userId, cabang);
          if (!spvKlnDemo) throw new Error('PIN Otorisasi APJ/Pemilik salah (Demo PIN: 123456).');
        }
        if (spvKlnDemo) {
          nextVerifiedByKlinis = String(spvKlnDemo.nama_lengkap || spvKlnDemo.supervisor_nama || 'APJ').trim();
          if (!d.status_klinis) nextStatusKlinis = 'TERVERIFIKASI_APJ';
        } else {
          nextVerifiedByKlinis = '';
          const ALLOWED_KASIR_KLINIS_DEMO = ['ANTRIAN_APJ', 'ANTRIAN_VALIDASI_APJ', 'DRAFT_KLINIS'];
          const stKlnUpD = String(nextStatusKlinis || '').toUpperCase().trim();
          nextStatusKlinis = ALLOWED_KASIR_KLINIS_DEMO.includes(stKlnUpD) ? stKlnUpD : 'ANTRIAN_APJ';
        }
      }
      const etiketJsonStr = d.etiket_json !== undefined
        ? (typeof d.etiket_json === 'string' ? d.etiket_json : JSON.stringify(d.etiket_json || {}))
        : (prev.etiket_json !== undefined ? prev.etiket_json : JSON.stringify({}));
      const fhirJsonStr = d.fhir_satusehat_json !== undefined
        ? (typeof d.fhir_satusehat_json === 'string' ? d.fhir_satusehat_json : JSON.stringify(d.fhir_satusehat_json || {}))
        : (prev.fhir_satusehat_json !== undefined ? prev.fhir_satusehat_json : JSON.stringify({}));
      const soapNotesStr = d.soap_notes !== undefined ? String(d.soap_notes || '') : String(prev.soap_notes || '');
      const cdssWarnStr = d.cdss_warning !== undefined ? String(d.cdss_warning || '') : String(prev.cdss_warning || '');
      const item = {
        id_klinis: idKlinis,
        tanggal: d.tanggal || prev.tanggal || nowIso,
        cabang_id: klinisCab,
        pasien_id: d.pasien_id !== undefined ? (d.pasien_id || '') : (prev.pasien_id || ''),
        nama_pasien: d.nama_pasien !== undefined ? (d.nama_pasien || 'Pasien') : (prev.nama_pasien || 'Pasien'),
        no_wa_pasien: d.no_wa_pasien !== undefined ? (d.no_wa_pasien || '') : (prev.no_wa_pasien || ''),
        dokter_asal: d.dokter_asal !== undefined ? (d.dokter_asal || '') : (prev.dokter_asal || ''),
        no_sip_dokter: d.no_sip_dokter !== undefined ? (d.no_sip_dokter || '') : (prev.no_sip_dokter || ''),
        alergi_pasien: d.alergi_pasien !== undefined ? (d.alergi_pasien || 'Tidak Ada') : (prev.alergi_pasien || 'Tidak Ada'),
        layanan_jenis: d.layanan_jenis !== undefined ? (d.layanan_jenis || 'SKRINING_RESEP') : (prev.layanan_jenis || 'SKRINING_RESEP'),
        cdss_warning: cdssWarnStr,
        apj_pin_verified_by: nextVerifiedByKlinis,
        soap_notes: soapNotesStr,
        etiket_json: etiketJsonStr,
        fhir_satusehat_json: fhirJsonStr,
        e_resep_token: d.e_resep_token || prev.e_resep_token || ('ERX-' + Math.random().toString(36).slice(2, 10).toUpperCase()),
        status_klinis: nextStatusKlinis
      };
      if (idx >= 0) db.rekam_klinis[idx] = item;
      else db.rekam_klinis.unshift(item);
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { item: maskRow(item, role) };
    }

    if (action === 'member.list') {
      const mList = (db.members || []).filter(matchListBranch).map((m) => maskRow(m, role));
      return { items: mList };
    }
    if (action === 'member.save') {
      const idMbr = String(d.id_member || '').trim() || ('MBR-' + Date.now().toString().slice(-5));
      const idx = db.members.findIndex((m) => m.id_member === idMbr);
      const prev = idx >= 0 ? db.members[idx] : {};
      const mCabPrev = String(prev.cabang_id || 'ONS-01').trim() || 'ONS-01';
      if (idx >= 0 && role !== 'Pemilik' && mCabPrev !== cabang) {
        const errMbBr = new Error('AKSES DITOLAK: Data pelanggan/member milik cabang lain.');
        errMbBr.statusCode = 403;
        throw errMbBr;
      }
      const reqMbrCabRaw = (d && d.cabang_id !== undefined && d.cabang_id !== null) ? String(d.cabang_id).trim() : '';
      const isReqMbrAll = reqMbrCabRaw.toUpperCase() === 'ALL';
      const routerMbrCab = (_demoRouterBranch && _demoRouterBranch.toUpperCase() !== 'ALL') ? _demoRouterBranch : '';
      const brMbr = idx >= 0
        ? ((role === 'Pemilik' && reqMbrCabRaw && !isReqMbrAll) ? reqMbrCabRaw : String((prev.cabang_id && String(prev.cabang_id).trim().toUpperCase() !== 'ALL') ? prev.cabang_id : (routerMbrCab || cabang || 'ONS-01')).trim())
        : ((role === 'Pemilik' && reqMbrCabRaw && !isReqMbrAll) ? reqMbrCabRaw : (routerMbrCab || cabang));
      const isSupvMbrDemo = role === 'Pemilik' || role === 'APJ';
      let canSaveClinicalDemo = isSupvMbrDemo;
      if (!isSupvMbrDemo) {
        const uPermsMbrDemo = _resolveDemoEffectivePerms(db, role, userId, tokenPayload);
        canSaveClinicalDemo = uPermsMbrDemo.some((p) => {
          const sp = String(p || '');
          return sp === 'klinis' || sp.indexOf('klinis:') === 0 || sp === 'pemeriksaan' || sp.indexOf('pemeriksaan:') === 0;
        }) || _demoHasDelegatedPerm(uPermsMbrDemo, 'klinis.save', 'klinis') || _demoHasDelegatedPerm(uPermsMbrDemo, 'pemeriksaan.save', 'pemeriksaan');
      }
      const safeData = Object.assign({}, d || {});
      if (!canSaveClinicalDemo) {
        ['riwayat_skrining_json', 'alergi_list', 'penyakit_kronis', 'program_prb', 'obat_rutin_ids', 'tgl_habis_obat', 'tgl_reminder_berikut'].forEach((pf) => delete safeData[pf]);
      } else if (safeData.riwayat_skrining_json !== undefined && typeof safeData.riwayat_skrining_json !== 'string') {
        safeData.riwayat_skrining_json = JSON.stringify(safeData.riwayat_skrining_json || []);
      }
      if (!isSupvMbrDemo) {
        ['nik_terenkripsi', 'poin_loyalitas', 'poin_delta', 'poin_loyalitas_awal'].forEach((pf) => delete safeData[pf]);
      } else {
        const basePoinDemo = idx >= 0 ? Math.max(0, Number(prev.poin_loyalitas || 0)) : 0;
        let nextPoinDemo = basePoinDemo;
        const hasDeltaDemo = d.poin_delta !== undefined && d.poin_delta !== '';
        const hasAwalDemo = d.poin_loyalitas_awal !== undefined && d.poin_loyalitas_awal !== '';
        if (hasDeltaDemo) {
          const deltaNumDemo = Number(d.poin_delta);
          if (!Number.isFinite(deltaNumDemo)) throw new Error('Delta poin loyalitas tidak valid.');
          nextPoinDemo = Math.max(0, basePoinDemo + Math.round(deltaNumDemo));
        } else if (idx >= 0) {
          if (hasAwalDemo && d.poin_loyalitas !== undefined) {
            const awalNumDemo = Number(d.poin_loyalitas_awal);
            const rawPoinD = Number(d.poin_loyalitas || 0);
            if (Number.isFinite(awalNumDemo) && Number.isFinite(rawPoinD) && Math.round(rawPoinD) !== Math.round(awalNumDemo)) {
              nextPoinDemo = Math.max(0, basePoinDemo + (Math.round(rawPoinD) - Math.round(awalNumDemo)));
            }
          } else if (role === 'Pemilik' && d.poin_loyalitas !== undefined) {
            nextPoinDemo = Math.max(0, Math.round(Number(d.poin_loyalitas || 0)));
          }
        } else if (d.poin_loyalitas !== undefined) {
          nextPoinDemo = Math.max(0, Math.round(Number(d.poin_loyalitas || 0)));
        }
        safeData.poin_loyalitas = nextPoinDemo;
      }
      const item = Object.assign({
        id_member: idMbr,
        cabang_id: brMbr,
        poin_loyalitas: 0,
        riwayat_skrining_json: '[]',
        alergi_list: 'Tidak Ada',
        penyakit_kronis: '-',
        program_prb: 'UMUM'
      }, prev, safeData, { id_member: idMbr, cabang_id: brMbr });
      if (!String(item.nama_pasien || '').trim()) throw new Error('Nama pelanggan / pasien wajib diisi.');
      if (idx >= 0) db.members[idx] = item;
      else db.members.push(item);
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: cabang, aksi: idx >= 0 ? 'MEMBER_PRB_UPDATE' : 'MEMBER_PRB_CREATE', entitas: 'MEMBER_PRB_KRONIS', entitas_id: idMbr, diff_sesudah_json: JSON.stringify(item) });
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { item: maskRow(item, role) };
    }

    if (action === 'member.delete') {
      const idMbr = String((d && d.id_member) || '').trim();
      const idx = (db.members || []).findIndex((m) => String(m.id_member) === idMbr);
      if (idx < 0) throw new Error('Data pelanggan tidak ditemukan.');
      const targetM = db.members[idx];
      const mCabDel = String(targetM.cabang_id || 'ONS-01').trim() || 'ONS-01';
      if (role !== 'Pemilik' && mCabDel !== cabang) {
        const errMbDel = new Error('AKSES DITOLAK: Data pelanggan/member milik cabang lain.');
        errMbDel.statusCode = 403;
        throw errMbDel;
      }
      const removed = db.members.splice(idx, 1)[0];
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: cabang, aksi: 'MEMBER_PRB_DELETE', entitas: 'MEMBER_PRB_KRONIS', entitas_id: idMbr, diff_sebelum_json: JSON.stringify({ nama_pasien: removed.nama_pasien }) });
      db.epoch++;
      saveDb(db);
      return { ok: true, id_member: idMbr };
    }

    if (action === 'dokter.list') {
      return { items: (db.master_dokter || []).slice() };
    }

    if (action === 'dokter.save') {
      if (!String((d && d.nama_dokter) || '').trim()) throw new Error('Nama dokter wajib diisi.');
      if (!Array.isArray(db.master_dokter)) db.master_dokter = [];
      const idDok = String(d.id_dokter || '').trim() || ('DOK-' + Date.now().toString().slice(-5));
      const row = {
        id_dokter: idDok,
        nama_dokter: String(d.nama_dokter).trim(),
        spesialisasi: String(d.spesialisasi || 'Dokter Umum').trim() || 'Dokter Umum',
        no_sip: String(d.no_sip || '-').trim() || '-',
        no_str: String(d.no_str || '').trim(),
        faskes_klinik: String(d.faskes_klinik || '-').trim() || '-',
        no_wa: String(d.no_wa || '').trim(),
        email: String(d.email || '').trim(),
        alamat: String(d.alamat || '').trim(),
        catatan: String(d.catatan || '').trim(),
        status_dokter: String(d.status_dokter || 'AKTIF').toUpperCase(),
        updated_at: nowIso
      };
      const idx = db.master_dokter.findIndex((dk) => dk.id_dokter === idDok);
      if (idx >= 0) db.master_dokter[idx] = Object.assign({}, db.master_dokter[idx], row);
      else db.master_dokter.push(row);
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: cabang, aksi: idx >= 0 ? 'MASTER_DOKTER_UPDATE' : 'MASTER_DOKTER_CREATE', entitas: 'MASTER_DOKTER', entitas_id: idDok, diff_sesudah_json: JSON.stringify(row) });
      db.epoch++;
      saveDb(db);
      return { item: row };
    }

    if (action === 'dokter.delete') {
      const idDok = String((d && d.id_dokter) || '').trim();
      if (!Array.isArray(db.master_dokter)) db.master_dokter = [];
      const idx = db.master_dokter.findIndex((dk) => String(dk.id_dokter) === idDok);
      if (idx < 0) throw new Error('Data dokter tidak ditemukan.');
      const removed = db.master_dokter.splice(idx, 1)[0];
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: cabang, aksi: 'MASTER_DOKTER_DELETE', entitas: 'MASTER_DOKTER', entitas_id: idDok, diff_sebelum_json: JSON.stringify({ nama_dokter: removed.nama_dokter }) });
      db.epoch++;
      saveDb(db);
      return { ok: true, id_dokter: idDok };
    }

    if (action === 'finance.saveJurnal') {
      const hasExplicitTglJrn = Boolean(d && d.tanggal !== undefined && d.tanggal !== null && (d.tanggal instanceof Date || String(d.tanggal).trim() !== ''));
      let tglStr = hasExplicitTglJrn ? String(d.tanggal).trim() : nowIso;
      if (/^\d{4}-\d{2}-\d{2}$/.test(tglStr) && tglStr === witaToday) {
        const witaTimeSuffix = new Date(nowDt.getTime() + (8 * 3600000)).toISOString().slice(11, 23);
        tglStr = tglStr + 'T' + witaTimeSuffix + '+08:00';
      }
      const datePer = _extractDemoPeriodeFromTanggal(hasExplicitTglJrn ? d.tanggal : tglStr);
      if (hasExplicitTglJrn && !datePer) {
        const eBadJrnTgl = new Error('Format tanggal jurnal tidak valid.');
        eBadJrnTgl.statusCode = 400;
        throw eBadJrnTgl;
      }
      const rawPer = d && d.periode_bulan !== undefined && d.periode_bulan !== null ? String(d.periode_bulan).trim() : '';
      let normPer = '';
      if (rawPer) {
        normPer = _normDemoPeriodeYm(rawPer);
        if (!normPer) throw new Error('Format periode_bulan wajib YYYY-MM (contoh: 2026-12).');
      }
      const per = normPer || (/^\d{4}-(0[1-9]|1[0-2])$/.test(datePer) ? datePer : (_witaMonthDemo(nowDt) || nowIso.slice(0, 7)));
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(per)) throw new Error('Format periode akuntansi wajib YYYY-MM.');
      const nom = Number((d && d.nominal) || 0);
      if (!Number.isFinite(nom) || nom <= 0) throw new Error('Nominal jurnal harus lebih dari Rp 0.');
      const jrnCab = (role === 'Pemilik' && d && d.cabang_id && d.cabang_id !== 'ALL') ? String(d.cabang_id) : (cabang || 'ONS-01');
      _assertDemoPeriodNotLocked(db, per, jrnCab, 'Periode sudah TERKUNCI!');
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(datePer)) {
        _assertDemoPeriodNotLocked(db, datePer, jrnCab, 'Periode sudah TERKUNCI!');
      }
      const rawAkunJrnDemo = String((d && d.id_akun) || '').replace(/[\[\]]/g, '').trim();
      const akMapDemo = { KAS_TUNAI: 'KAS-01', TUNAI: 'KAS-01', CASH: 'KAS-01', KAS_KASIR: 'KAS-01', KAS_UTAMA: 'KAS-02', TRANSFER_BANK: 'BANK-01', BANK_BCA: 'BANK-01', BANK_MANDIRI: 'BANK-01', QRIS: 'WALLET-01' };
      const cleanAkunDemo = akMapDemo[rawAkunJrnDemo.toUpperCase()] || rawAkunJrnDemo;
      let refJrnDemo = String((d && d.referensi_id) || '').trim() || '-';
      if (cleanAkunDemo && !/\[AKUN:[^\]]+\]/i.test(refJrnDemo)) {
        refJrnDemo = refJrnDemo + ' [AKUN:' + cleanAkunDemo + ']';
      }
      const rawMetDemo = String((d && d.metode) || '').trim();
      let normMetDemo = rawMetDemo;
      if (!normMetDemo) {
        if (/^(WALLET|QRIS)/i.test(cleanAkunDemo)) normMetDemo = 'QRIS';
        else if (/^(BANK|TRANSFER)/i.test(cleanAkunDemo)) normMetDemo = 'TRANSFER_BANK';
        else normMetDemo = 'TUNAI';
      } else if (rawMetDemo.toUpperCase() === 'KAS_TUNAI') {
        normMetDemo = 'TUNAI';
      }
      const item = Object.assign({}, d, {
        id_jurnal: _nextDemoJrnId(),
        tanggal: tglStr,
        cabang_id: jrnCab,
        jenis_trx: (d && d.jenis_trx) || 'KELUAR_OPERASIONAL',
        kategori: (d && d.kategori) || 'Petty Cash',
        nominal: nom,
        metode: normMetDemo,
        referensi_id: refJrnDemo,
        periode_bulan: per,
        status_lock: 'TERBUKA',
        user_id: userId
      });
      db.jurnal_keuangan.push(item);
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { item: maskRow(item, role) };
    }

    if (action === 'finance.transferKas') {
      const fromId = String((d && d.from_id) || '').trim();
      const toId = String((d && d.to_id) || '').trim();
      const nom = Number((d && d.nominal) || 0);
      if (!fromId || !toId || fromId === toId) throw new Error('Akun asal & tujuan transfer harus berbeda.');
      if (!Number.isFinite(nom) || nom <= 0) throw new Error('Nominal transfer harus > Rp 0.');
      const rawPerTrf = d && d.periode_bulan !== undefined && d.periode_bulan !== null ? String(d.periode_bulan).trim() : '';
      let normPerTrf = '';
      if (rawPerTrf) {
        normPerTrf = _normDemoPeriodeYm(rawPerTrf);
        if (!normPerTrf) throw new Error('Format periode_bulan wajib YYYY-MM (contoh: 2026-12).');
      }
      const hasTglTrf = Boolean(d && d.tanggal !== undefined && d.tanggal !== null && (d.tanggal instanceof Date || String(d.tanggal).trim() !== ''));
      const rowTglTrf = hasTglTrf ? _normalizeDemoTransferKasTimestampWita(d.tanggal) : nowIso;
      const datePerTrf = hasTglTrf ? rowTglTrf.slice(0, 7) : '';
      const per = normPerTrf || (/^\d{4}-(0[1-9]|1[0-2])$/.test(datePerTrf) ? datePerTrf : (_witaMonthDemo(nowDt) || nowIso.slice(0, 7)));
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(per)) throw new Error('Format periode akuntansi wajib YYYY-MM.');
      const br = (role === 'Pemilik' && d && d.cabang_id && d.cabang_id !== 'ALL') ? String(d.cabang_id) : (cabang || 'ONS-01');
      _assertDemoPeriodNotLocked(db, per, br, 'Periode sudah TERKUNCI!');
      if (datePerTrf) {
        _assertDemoPeriodNotLocked(db, datePerTrf, br, 'Periode sudah TERKUNCI!');
      }
      const refCode = String((d && d.referensi_id) || ('TRF-' + Date.now().toString().slice(-6)));
      const note = String((d && d.note) || '').trim();
      const rOut = { id_jurnal: _nextDemoJrnId('A'), tanggal: rowTglTrf, cabang_id: br, jenis_trx: 'KELUAR_TRANSFER_KAS', kategori: `Transfer ke ${d.to_name || toId}${note ? ' (' + note + ')' : ''}`, nominal: nom, metode: d.from_name || fromId, referensi_id: `${refCode} [AKUN:${fromId}]`, periode_bulan: per, status_lock: 'TERBUKA', user_id: userId };
      const rIn = { id_jurnal: _nextDemoJrnId('B'), tanggal: rowTglTrf, cabang_id: br, jenis_trx: 'MASUK_TRANSFER_KAS', kategori: `Transfer dari ${d.from_name || fromId}${note ? ' (' + note + ')' : ''}`, nominal: nom, metode: d.to_name || toId, referensi_id: `${refCode} [AKUN:${toId}]`, periode_bulan: per, status_lock: 'TERBUKA', user_id: userId };
      db.jurnal_keuangan.push(rOut, rIn);
      db.epoch++;
      saveDb(db);
      return { ok: true, items: [rOut, rIn], referensi_id: refCode };
    }

    if (action === 'finance.lockPeriod') {
      if (!d || !d.periode) {
        const eMissPer = new Error('Periode YYYY-MM wajib ditentukan.');
        eMissPer.statusCode = 400;
        throw eMissPer;
      }
      const pClean = _normDemoPeriodeYm(d.periode);
      if (!pClean) {
        const eBadPer = new Error('Format periode wajib YYYY-MM yang valid (contoh: 2026-12).');
        eBadPer.statusCode = 400;
        throw eBadPer;
      }
      const rawLockCab = (d.cabang_id !== undefined && d.cabang_id !== null && String(d.cabang_id).trim() !== '')
        ? String(d.cabang_id).trim()
        : String(sessBranchRaw || cabang || 'ONS-01').trim();
      const lockCab = (role !== 'Pemilik') ? cabang : rawLockCab;
      const isGlobalLock = !lockCab || lockCab.toUpperCase() === 'ALL';
      const lockKey = isGlobalLock ? pClean : (pClean + '|' + lockCab);
      let c = 0;
      if (!Array.isArray(db.locked_periods)) db.locked_periods = [];
      if (!db.locked_periods.includes(lockKey)) db.locked_periods.push(lockKey);
      const defBrLock = (global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) ? String(global.ONS_CONFIG.DEFAULT_BRANCH) : 'ONS-01';
      (db.jurnal_keuangan || []).forEach((j) => {
        const jCab = String((j && j.cabang_id) || '').trim() || defBrLock;
        if (j && j.periode_bulan === pClean && (isGlobalLock || jCab === lockCab)) {
          j.status_lock = 'TERKUNCI';
          c++;
        }
      });
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { periode: pClean, cabang_id: isGlobalLock ? 'ALL' : lockCab, lock_key: lockKey, locked_rows: c };
    }

    if (action === 'shift.open') {
      if (!Array.isArray(db.shift_history)) db.shift_history = [];
      let blindCashOpenDemo = true;
      try {
        const cfgOpenDemo = db.profil_usaha && db.profil_usaha.config_json ? JSON.parse(db.profil_usaha.config_json) : {};
        blindCashOpenDemo = (cfgOpenDemo.blind_cash_count !== undefined ? cfgOpenDemo.blind_cash_count : cfgOpenDemo.blind_count_tutup_shift) !== false;
      } catch (_) {}
      const shiftCab = (d && d.cabang_id && d.cabang_id !== 'ALL') ? d.cabang_id : (cabang || 'ONS-01');
      const openRow = db.shift_history.find((s) => String(s.status_shift || '').toUpperCase() === 'TERBUKA' && (String(s.cabang_id || 'ONS-01').trim() || 'ONS-01') === String(shiftCab));
      if (openRow) return { shift: maskRow(openRow, role, 'TUKAR_SHIFT_CLOSE', { blindCash: blindCashOpenDemo }), already_open: true };
      const rawModalOpen = (d && d.modal_awal !== undefined && d.modal_awal !== '') ? Number(d.modal_awal) : 0;
      if (!Number.isFinite(rawModalOpen) || rawModalOpen < 0) {
        const eModOpen = new Error('Modal awal buka shift wajib angka >= 0.');
        eModOpen.statusCode = 400;
        throw eModOpen;
      }
      const row = {
        id_shift: 'SHF-' + Date.now().toString().slice(-6),
        cabang_id: shiftCab,
        tgl_buka: nowIso,
        tgl_tutup: '',
        kasir_id: d.kasir_nama || userNama,
        supervisor_id: '-',
        modal_awal: rawModalOpen,
        sistem_tunai: 0,
        sistem_qris: 0,
        sistem_transfer: 0,
        aktual_tunai: 0,
        selisih_kas: 0,
        catatan_handover: d.catatan || 'Buka Shift Kasir',
        status_shift: 'TERBUKA'
      };
      db.shift_history.unshift(row);
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: shiftCab, aksi: 'SHIFT_OPENED', entitas: 'TUKAR_SHIFT_CLOSE', entitas_id: row.id_shift, diff_sesudah_json: JSON.stringify(row) });
      db.epoch++;
      saveDb(db);
      return { shift: maskRow(row, role, 'TUKAR_SHIFT_CLOSE', { blindCash: blindCashOpenDemo }), already_open: false };
    }

    if (action === 'shift.close') {
      const spvShift = _verifyDemoSupPin(db, d && d.supervisor_pin, d && d.supervisor_username, userId, cabang);
      if (!spvShift) throw new Error('PIN Supervisor salah (Demo: 123456).');
      if (!Array.isArray(db.shift_history)) db.shift_history = [];
      const shiftBr = (role === 'Pemilik' && d && d.cabang_id && d.cabang_id !== 'ALL') ? String(d.cabang_id) : (cabang || 'ONS-01');
      const rawKm = (d && d.kas_masuk !== undefined && d.kas_masuk !== '') ? Number(d.kas_masuk) : 0;
      const rawKk = (d && d.kas_keluar !== undefined && d.kas_keluar !== '') ? Number(d.kas_keluar) : 0;
      const rawAkt = (d && d.aktual_tunai !== undefined && d.aktual_tunai !== '') ? Number(d.aktual_tunai) : 0;
      if (!Number.isFinite(rawKm) || rawKm < 0 || !Number.isFinite(rawKk) || rawKk < 0 || !Number.isFinite(rawAkt) || rawAkt < 0) {
        throw new Error('Nominal kas masuk, kas keluar, dan aktual tunai tutup shift wajib angka >= 0.');
      }
      const targetId = String((d && d.id_shift) || '').trim();
      let row = db.shift_history.find((s) => (String(s.cabang_id || 'ONS-01').trim() || 'ONS-01') === String(shiftBr) && ((targetId && String(s.id_shift) === targetId) || (!targetId && String(s.status_shift || '').toUpperCase() === 'TERBUKA')));
      if (targetId && !row) {
        const foreign = db.shift_history.some((s) => String(s.id_shift) === targetId);
        if (foreign) throw new Error('Shift ' + targetId + ' bukan milik cabang ' + shiftBr + '.');
      }
      if (row && String(row.status_shift || '').toUpperCase() === 'DITUTUP') {
        throw new Error('Shift ' + row.id_shift + ' sudah ditutup sebelumnya.');
      }
      let calcTunai = 0;
      let calcQris = 0;
      let calcTransfer = 0;
      const todayWitaShift = _witaYmdDemo(nowDt) || isoToday;
      const startTs = String((row && row.tgl_buka) || (d && d.tgl_buka) || todayWitaShift).trim();
      const _parseShiftTsMs = (raw) => {
        const s = String(raw || '').trim();
        if (!s) return 0;
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(s + 'T00:00:00+08:00').getTime();
        if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?$/.test(s)) return new Date(s.replace(' ', 'T') + '+08:00').getTime();
        return new Date(s).getTime();
      };
      const startMs = /^\d{4}-\d{2}-\d{2}/.test(startTs) ? _parseShiftTsMs(startTs) : 0;
      const endMs = Date.now();
      const shiftBranch = (row && row.cabang_id) || shiftBr;
      const startDayYmd = startMs > 0 ? (_witaYmdDemo(new Date(startMs)) || todayWitaShift) : (startTs.length >= 10 ? startTs.slice(0, 10) : todayWitaShift);
      const startDayMs = _parseShiftTsMs(startDayYmd);
      const closedIdsDemo = new Set();
      let latestClosedMsToday = 0;
      (db.shift_history || []).forEach((cs) => {
        if ((String(cs.cabang_id || 'ONS-01').trim() || 'ONS-01') !== String(shiftBranch)) return;
        if (row && String(cs.id_shift || '') === String(row.id_shift || '')) return;
        if (String(cs.status_shift || '').toUpperCase() !== 'DITUTUP') return;
        if (cs.id_shift) closedIdsDemo.add(String(cs.id_shift));
        const tCloseMs = _parseShiftTsMs(cs.tgl_tutup);
        if (Number.isFinite(tCloseMs) && tCloseMs >= startDayMs && tCloseMs > latestClosedMsToday) {
          latestClosedMsToday = tCloseMs;
        }
      });
      const effectiveStartMs = row ? Math.max(startMs, latestClosedMsToday) : Math.max(startMs, latestClosedMsToday);
      const startWitaYmd = effectiveStartMs > 0 ? (_witaYmdDemo(new Date(effectiveStartMs)) || todayWitaShift) : (startTs.length >= 10 ? startTs.slice(0, 10) : todayWitaShift);
      const endWitaYmd = _witaYmdDemo(new Date(endMs)) || todayWitaShift;
      const allowDateOnlySameDay = !(latestClosedMsToday > 0);

      let kvDrawerKm = 0;
      let kvDrawerKk = 0;
      let kvDrawerCount = 0;
      const cdDrawerRefSet = new Set();
      const cdDrawerJrnIdSet = new Set();
      const cdDrawerInRefSet = new Set();
      const _isGenericDrawerRefD = (val) => {
        const up = String(val || '').trim().toUpperCase();
        return !up || up === 'MANUAL' || up === String(shiftBranch || '').trim().toUpperCase() || /^(?:KAS|BANK|WALLET|VAULT)[-_]?0?\d*$/i.test(up);
      };
      const cdBucketDemo = _getDemoSharedBucket(db, shiftBranch, false);
      const cdListDemo = Array.isArray(cdBucketDemo.cash_drawer_tx) ? cdBucketDemo.cash_drawer_tx : [];
      cdListDemo.forEach((cd) => {
        if (!cd || typeof cd !== 'object') return;
        if ((String(cd.cabang_id || shiftBranch).trim() || shiftBranch) !== String(shiftBranch)) return;
        const cdSid = String(cd.shift_id || '').trim();
        if (row && cdSid && cdSid !== 'SHF-AKTIF') {
          if (cdSid !== String(row.id_shift || '')) return;
        } else {
          if (cdSid && closedIdsDemo.has(cdSid)) return;
          const cdTs = String(cd.tgl || cd.tanggal || '').trim();
          if (!cdTs) return;
          if (/^\d{4}-\d{2}-\d{2}$/.test(cdTs)) {
            if (cdTs < startWitaYmd || cdTs > endWitaYmd) return;
            if (!allowDateOnlySameDay && cdTs === startWitaYmd) return;
          } else {
            const cdMs = _parseShiftTsMs(cdTs);
            if (!Number.isFinite(cdMs) || (effectiveStartMs > 0 && (cdMs < effectiveStartMs || cdMs > endMs))) return;
          }
        }
        const nomCd = Math.max(0, Number(cd.nominal || 0));
        if (!Number.isFinite(nomCd) || nomCd <= 0) return;
        const tipeCd = String(cd.tipe || cd.jenis || '').toUpperCase().trim();
        let isInDrawerD = false;
        if (tipeCd === 'IN' || tipeCd === 'MASUK') {
          kvDrawerKm += nomCd;
          kvDrawerCount++;
          isInDrawerD = true;
        } else if (tipeCd === 'OUT' || tipeCd === 'KELUAR') {
          kvDrawerKk += nomCd;
          kvDrawerCount++;
        } else {
          return;
        }
        [cd.id_jurnal, cd.jurnal_id].forEach((jk) => {
          const jks = String(jk || '').trim();
          if (jks) cdDrawerJrnIdSet.add(jks);
        });
        [cd.id, cd.ref_id, cd.referensi_id].forEach((rk) => {
          const rks = String(rk || '').replace(/\s*\[AKUN:[^\]]+\]/gi, '').trim();
          if (rks && !_isGenericDrawerRefD(rks)) {
            cdDrawerRefSet.add(rks);
            if (isInDrawerD) cdDrawerInRefSet.add(rks);
          }
        });
      });

      const shiftCashJrns = [];
      const dpJrnByInv = {};
      const dpAnyJrnByInv = {};
      const dpNonCashJrns = [];
      const returNonCashJrns = [];
      const payJrnByInv = {};
      const seenShiftJrnIdsDemo = new Set();
      const _DEMO_SHIFT_DRAWER_ALLOWED = new Set([
        'KELUAR_RETUR_POS', 'MASUK_PIUTANG', 'MASUK_PIUTANG_TAGIHAN', 'MASUK_LAYANAN_KLINIS',
        'MASUK_TRANSFER_KAS', 'KELUAR_TRANSFER_KAS', 'TRANSFER_KAS',
        'MASUK_LAINNYA', 'MASUK_RETUR_PBF', 'MASUK_RETUR_PEMBELIAN_PBF',
        'KELUAR_OPERASIONAL', 'KELUAR_PEMBELIAN_PBF', 'KELUAR_PEMBAYARAN_PBF', 'KELUAR_HUTANG_PBF', 'KELUAR_PEMBAYARAN_UTANG'
      ]);
      (db.jurnal_keuangan || []).forEach((j) => {
        if ((String(j.cabang_id || 'ONS-01').trim() || 'ONS-01') !== String(shiftBranch)) return;
        const jIdStr = String(j.id_jurnal || '').trim();
        const jt = String(j.jenis_trx || '').toUpperCase();
        const rawRefJ = String(j.referensi_id || '').trim();
        const baseRefInv = rawRefJ.replace(/\s*\[AKUN:[^\]]+\]/gi, '').trim();
        const katStrJ = String(j.kategori || '');
        const isPoctReversal = jt === 'KELUAR_LAINNYA' && (
          /^REV-(CHK|POCT)-/i.test(baseRefInv) ||
          /(Pembalikan Layanan Klinis|Hapus Pemeriksaan POCT|Pembatalan POCT|Hapus\s+(?:CHK|POCT)-)/i.test(katStrJ)
        );
        if (!_DEMO_SHIFT_DRAWER_ALLOWED.has(jt) && !isPoctReversal) return;
        const akArgD = (rawRefJ && /\[AKUN:/i.test(rawRefJ)) ? rawRefJ : (j.id_akun || rawRefJ);
        const isDpJrnRow = jt === 'MASUK_PIUTANG' && baseRefInv && katStrJ.indexOf('DP Piutang POS') === 0;
        const isReturPosJrnRow = jt === 'KELUAR_RETUR_POS' && Boolean(baseRefInv);
        const isCashDrawerJrn = _isDemoCashDrawerJournalRow(j.metode, akArgD, jt);
        if (!isCashDrawerJrn && !isDpJrnRow && !isReturPosJrnRow) return;
        const jRawTs = String(j.tanggal || '').trim();
        if (!jRawTs) return;
        if (/^\d{4}-\d{2}-\d{2}$/.test(jRawTs)) {
          if (jRawTs < startWitaYmd || jRawTs > endWitaYmd) return;
          if (!allowDateOnlySameDay && jRawTs === startWitaYmd) return;
        } else {
          const jMs = _parseShiftTsMs(jRawTs);
          if (!Number.isFinite(jMs) || (effectiveStartMs > 0 && (jMs < effectiveStartMs || jMs > endMs))) return;
        }
        const nomJ = Math.max(0, Number(j.nominal || 0));
        if (nomJ <= 0) return;
        if (jIdStr) {
          if (seenShiftJrnIdsDemo.has(jIdStr)) return;
          seenShiftJrnIdsDemo.add(jIdStr);
        }
        if (isDpJrnRow) {
          if (!isCashDrawerJrn) {
            dpAnyJrnByInv[baseRefInv] = true;
            const akTagMatch = rawRefJ.toUpperCase().match(/\[AKUN:([^\]]+)\]/);
            const metTagDp = String(j.metode || '').trim() ? _resolveDemoCashAccountTag(j.metode) : '';
            const effDpTag = (metTagDp && metTagDp !== 'KAS-01')
              ? metTagDp
              : ((akTagMatch && akTagMatch[1]) ? akTagMatch[1].trim() : _resolveDemoCashAccountTag(akArgD || j.metode));
            dpNonCashJrns.push({ baseRefInv, nomJ, tag: effDpTag });
            return;
          }
        }
        if (!isCashDrawerJrn && isReturPosJrnRow) {
          const akTagMatchRet = rawRefJ.toUpperCase().match(/\[AKUN:([^\]]+)\]/);
          const metTagRet = String(j.metode || '').trim() ? _resolveDemoCashAccountTag(j.metode) : '';
          const effRetTag = (metTagRet && metTagRet !== 'KAS-01')
            ? metTagRet
            : ((akTagMatchRet && akTagMatchRet[1]) ? akTagMatchRet[1].trim() : _resolveDemoCashAccountTag(akArgD || j.metode));
          returNonCashJrns.push({ baseRefInv, nomJ, tag: effRetTag });
          return;
        }
        if (kvDrawerCount > 0) {
          if (isDpJrnRow) {
            if ((jIdStr && cdDrawerJrnIdSet.has(jIdStr)) || (baseRefInv && cdDrawerInRefSet.has(baseRefInv))) {
              dpAnyJrnByInv[baseRefInv] = true;
              return;
            }
          } else if ((jIdStr && (cdDrawerJrnIdSet.has(jIdStr) || cdDrawerRefSet.has(jIdStr))) || (baseRefInv && cdDrawerRefSet.has(baseRefInv))) {
            return;
          }
        }
        if (jt === 'MASUK_PIUTANG' && baseRefInv) {
          if (katStrJ.indexOf('DP Piutang POS') === 0) {
            dpAnyJrnByInv[baseRefInv] = true;
            dpJrnByInv[baseRefInv] = true;
          } else {
            payJrnByInv[baseRefInv] = true;
          }
        }
        shiftCashJrns.push({ jt, nomJ, baseRefInv, kategori: katStrJ, isPoctReversal });
      });

      const skipReturJrnInvSet = {};
      const thisShiftPiutangInvSet = {};
      const activeShiftPiutangInvSet = {};
      (db.penjualan || []).forEach((t) => {
        if ((String(t.cabang_id || 'ONS-01').trim() || 'ONS-01') !== String(shiftBranch)) return;
        if (row && t.shift_id && String(t.shift_id) !== 'SHF-AKTIF') {
          if (String(t.shift_id) !== String(row.id_shift)) return;
        } else {
          if (t.shift_id && closedIdsDemo.has(String(t.shift_id))) return;
          const tRaw = String(t.tanggal || '').trim();
          const tWitaYmd = /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(tRaw) ? _witaYmdDemo(tRaw) : (/^\d{4}-\d{2}-\d{2}T/.test(tRaw) ? tRaw.slice(0, 10) : '');
          const startDateOnly = startTs.slice(0, 10);
          if (latestClosedMsToday > 0) {
            const tMsWin = _parseShiftTsMs(tRaw);
            if (Number.isFinite(tMsWin) && tMsWin <= latestClosedMsToday) return;
          }
          if (startTs.length <= 10 && tWitaYmd) {
            if (tWitaYmd < startDateOnly) return;
          } else if (/^\d{4}-\d{2}-\d{2}$/.test(tRaw)) {
            if (tRaw < startWitaYmd || tRaw > endWitaYmd) return;
            if (!allowDateOnlySameDay && tRaw === startWitaYmd) return;
          } else {
            const tMs = _parseShiftTsMs(tRaw);
            const effSMs = effectiveStartMs > 0 ? effectiveStartMs : startMs;
            if (Number.isFinite(tMs) && Number.isFinite(effSMs) && effSMs > 0) {
              if (tMs < effSMs) return;
            } else if (tRaw < startTs) {
              return;
            }
          }
        }
        const invKey = String(t.no_invoice || '').trim();
        const stUp = String(t.status_trx || '').toUpperCase();
        const m = String(t.metode_bayar || '').toUpperCase();
        const g = Number(t.grand_total || 0);
        if (m === 'PIUTANG' || m === 'TEMPO') {
          if (invKey) {
            thisShiftPiutangInvSet[invKey] = true;
            if (!dpAnyJrnByInv[invKey] && !payJrnByInv[invKey] && Number(t.tunai_diterima || 0) > 0) {
              skipReturJrnInvSet[invKey] = true;
            }
          }
          if (stUp === 'RETUR' || stUp === 'VOID' || stUp === 'BATAL_RETUR') return;
          if (invKey) activeShiftPiutangInvSet[invKey] = true;
          if (!invKey || (!dpAnyJrnByInv[invKey] && !cdDrawerInRefSet.has(invKey))) {
            const dpAmt = Math.min(g, Math.max(0, Number(t.tunai_diterima || 0)));
            if (dpAmt > 0) {
              const dpTag = _resolveDemoCashAccountTag(t.metode_dp || 'TUNAI');
              if (dpTag === 'WALLET-01') calcQris += dpAmt;
              else if (dpTag === 'BANK-01') calcTransfer += dpAmt;
              else if (dpTag === 'KAS-02') { /* brankas non-laci */ }
              else calcTunai += dpAmt;
            }
          }
          return;
        }
        if (invKey) skipReturJrnInvSet[invKey] = true;
        if (stUp === 'RETUR' || stUp === 'VOID' || stUp === 'BATAL_RETUR') return;
        if (_isDemoCashDrawerMethodName(m)) calcTunai += g;
        else if (m === 'SPLIT') {
          const sp = _parseDemoSplitParts(t.detail_split, g);
          calcTunai += sp.cashPart;
          if (sp.qrisPart > 0 && sp.transferPart > 0) {
            calcQris += sp.qrisPart;
            calcTransfer += sp.transferPart;
          } else if (sp.nonCashLabel === 'TRANSFER') {
            calcTransfer += sp.nonCashPart;
          } else {
            calcQris += sp.nonCashPart;
          }
        } else if (/QRIS|WALLET|GOPAY|OVO|DANA|SHOPEE/.test(m)) calcQris += g;
        else if (/TRANSFER|BANK|EDC|BCA|MANDIRI|BNI|BRI|GIRO|DEBIT|KREDIT|NON[\s_-]*TUNAI|CEK|VIRTUAL/.test(m)) calcTransfer += g;
      });

      const returPosJrnInvSetDemo = {};
      shiftCashJrns.forEach((j) => {
        if (j.jt === 'KELUAR_RETUR_POS' && j.baseRefInv) returPosJrnInvSetDemo[j.baseRefInv] = true;
      });
      shiftCashJrns.forEach((j) => {
        if (j.jt === 'KELUAR_RETUR_POS') {
          if (j.baseRefInv && skipReturJrnInvSet[j.baseRefInv]) return;
          calcTunai -= j.nomJ;
        } else if (j.jt === 'MASUK_PIUTANG') {
          if (j.kategori.indexOf('DP Piutang POS') === 0) {
            if (!j.baseRefInv || !thisShiftPiutangInvSet[j.baseRefInv] || !dpJrnByInv[j.baseRefInv]) return;
          }
          calcTunai += j.nomJ;
        } else if (j.jt === 'MASUK_LAYANAN_KLINIS' || j.jt === 'MASUK_PIUTANG_TAGIHAN' || j.jt === 'MASUK_TRANSFER_KAS' || j.jt === 'TRANSFER_KAS' || j.jt === 'MASUK_LAINNYA' || j.jt === 'MASUK_RETUR_PBF' || j.jt === 'MASUK_RETUR_PEMBELIAN_PBF') {
          calcTunai += j.nomJ;
        } else if (j.jt === 'KELUAR_OPERASIONAL') {
          if (/^Retur\b/i.test(j.kategori) && j.baseRefInv && (skipReturJrnInvSet[j.baseRefInv] || returPosJrnInvSetDemo[j.baseRefInv])) return;
          calcTunai -= j.nomJ;
        } else if (j.jt === 'KELUAR_TRANSFER_KAS' || j.jt === 'KELUAR_PEMBELIAN_PBF' || j.jt === 'KELUAR_PEMBAYARAN_PBF' || j.jt === 'KELUAR_HUTANG_PBF' || j.jt === 'KELUAR_PEMBAYARAN_UTANG') {
          calcTunai -= j.nomJ;
        } else if (j.jt === 'KELUAR_LAINNYA' && j.isPoctReversal) {
          calcTunai -= j.nomJ;
        }
      });
      const dpNonCashInvSet = {};
      dpNonCashJrns.forEach((j) => {
        if (!j.baseRefInv || !activeShiftPiutangInvSet[j.baseRefInv]) return;
        dpNonCashInvSet[j.baseRefInv] = true;
        if (j.tag === 'WALLET-01') calcQris += j.nomJ;
        else if (j.tag === 'BANK-01') calcTransfer += j.nomJ;
      });
      returNonCashJrns.forEach((j) => {
        if (!j.baseRefInv || skipReturJrnInvSet[j.baseRefInv] || !activeShiftPiutangInvSet[j.baseRefInv] || !dpNonCashInvSet[j.baseRefInv]) return;
        if (j.tag === 'WALLET-01') calcQris = Math.max(0, calcQris - j.nomJ);
        else if (j.tag === 'BANK-01') calcTransfer = Math.max(0, calcTransfer - j.nomJ);
      });

      let modal = 0;
      if (row && row.modal_awal !== undefined && row.modal_awal !== '') {
        modal = Number(row.modal_awal || 0);
      } else {
        const rawModalReq = (d && d.modal_awal !== undefined && d.modal_awal !== '') ? Number(d.modal_awal) : 0;
        if (!Number.isFinite(rawModalReq) || rawModalReq < 0) throw new Error('Modal awal shift wajib berupa angka valid >= 0.');
        modal = rawModalReq;
      }
      const sisTunai = calcTunai;
      const sisQris = calcQris;
      const sisTransfer = calcTransfer;
      const kasMasuk = kvDrawerCount > 0 ? kvDrawerKm : Math.max(0, rawKm);
      const kasKeluar = kvDrawerCount > 0 ? kvDrawerKk : Math.max(0, rawKk);
      const aktTunai = Math.max(0, rawAkt);
      const targetLaci = modal + sisTunai + kasMasuk - kasKeluar;
      const selisih = aktTunai - targetLaci;
      if (row) {
        Object.assign(row, {
          tgl_tutup: nowIso,
          supervisor_id: spvShift.nama_lengkap,
          modal_awal: modal,
          sistem_tunai: sisTunai,
          sistem_qris: sisQris,
          sistem_transfer: sisTransfer,
          kas_masuk: kasMasuk,
          kas_keluar: kasKeluar,
          aktual_tunai: aktTunai,
          selisih_kas: selisih,
          catatan_handover: d.catatan_handover || row.catatan_handover || '',
          status_shift: 'DITUTUP'
        });
      } else {
        row = {
          id_shift: d.id_shift || ('SHF-' + Date.now()),
          cabang_id: cabang,
          tgl_buka: d.tgl_buka || nowIso,
          tgl_tutup: nowIso,
          kasir_id: userNama,
          supervisor_id: spvShift.nama_lengkap,
          modal_awal: modal,
          sistem_tunai: sisTunai,
          sistem_qris: sisQris,
          sistem_transfer: sisTransfer,
          kas_masuk: kasMasuk,
          kas_keluar: kasKeluar,
          aktual_tunai: aktTunai,
          selisih_kas: selisih,
          catatan_handover: d.catatan_handover || '',
          status_shift: 'DITUTUP'
        };
        db.shift_history.unshift(row);
      }
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: row.cabang_id || cabang, aksi: 'SHIFT_CLOSED', entitas: 'TUKAR_SHIFT_CLOSE', entitas_id: row.id_shift, diff_sesudah_json: JSON.stringify(row) });
      db.epoch++;
      saveDb(db);
      let blindCashCloseDemo = true;
      try {
        const cfgCloseDemo = db.profil_usaha && db.profil_usaha.config_json ? JSON.parse(db.profil_usaha.config_json) : {};
        blindCashCloseDemo = (cfgCloseDemo.blind_cash_count !== undefined ? cfgCloseDemo.blind_cash_count : cfgCloseDemo.blind_count_tutup_shift) !== false;
      } catch (_) {}
      return { shift: maskRow(row, role, 'TUKAR_SHIFT_CLOSE', { blindCash: blindCashCloseDemo }) };
    }

    if (action === 'piutang.list') {
      return { items: (db.piutang_pelanggan || []).filter(matchListBranch).slice() };
    }

    if (action === 'piutang.pay') {
      const idP = String(d.id_piutang || '').trim();
      const noInv = String(d.no_invoice || '').trim();
      const nom = Number(d.nominal_bayar || 0);
      if ((!idP && !noInv) || !Number.isFinite(nom) || nom <= 0) {
        const ePayP = new Error('ID Piutang / No. Invoice dan nominal bayar (> 0) wajib diisi.');
        ePayP.statusCode = 400;
        throw ePayP;
      }
      const defBrPiut = _demoDefBranch();
      const target = (db.piutang_pelanggan || []).find((p) => {
        if (idP) return String(p.id_piutang) === idP;
        if (noInv) {
          const pCab = String(p.cabang_id || defBrPiut).trim() || defBrPiut;
          if (role !== 'Pemilik' && pCab !== cabang) return false;
          if (role === 'Pemilik' && cabId && pCab !== cabId) return false;
          return String(p.no_invoice) === noInv;
        }
        return false;
      });
      if (!target) throw new Error('Data piutang tidak ditemukan.');
      if (role !== 'Pemilik' && target.cabang_id && String(target.cabang_id) !== cabang) {
        throw new Error('AKSES DITOLAK: Data piutang milik cabang lain.');
      }
      const pStDemo = String(target.status_piutang || '').trim().toUpperCase();
      if (pStDemo === 'BATAL_RETUR' || pStDemo === 'DIBATALKAN') {
        const eSt = new Error('Piutang berstatus ' + pStDemo + ' tidak dapat dibayar.');
        eSt.statusCode = 409;
        throw eSt;
      }
      const sisa = Math.max(0, Number(target.sisa_piutang || 0));
      if (nom > sisa) throw new Error('Nominal bayar melebihi sisa piutang (' + sisa + ').');
      _assertDemoPeriodNotLocked(db, witaMonthNow, target.cabang_id || cabang);
      const isSupvPiutang = role === 'Pemilik' || role === 'APJ';
      const reqMetRaw = String(d.metode || '').trim();
      const reqMetUp = reqMetRaw.toUpperCase();
      const reqAkunRaw = String(d.id_akun || '').trim();
      const reqAkunUp = reqAkunRaw.toUpperCase();
      const isExplicitDrawerName = _isDemoCashDrawerMethodName(reqMetRaw);
      const isDrawerCashPay = _isDemoCashDrawerJournalRow(reqMetRaw, reqAkunRaw);
      let metPiutang = reqMetRaw || (reqAkunUp === 'KAS-01' ? 'TUNAI' : 'TRANSFER_BANK');
      let akTagPiutang = reqAkunRaw || (isExplicitDrawerName ? 'KAS-01' : _resolveDemoCashAccountTag(metPiutang));
      if (!isSupvPiutang) {
        if (reqAkunUp && reqAkunUp !== 'KAS-01') {
          throw new Error('AKSES DITOLAK: Kasir hanya dapat menerima pelunasan piutang ke akun KAS-01.');
        }
        if (reqMetUp && (_DEMO_NON_CASH_OR_VAULT_RE.test(reqMetUp) || (!isExplicitDrawerName && reqAkunUp !== 'KAS-01'))) {
          throw new Error('AKSES DITOLAK: Kasir hanya dapat mencatat pelunasan piutang secara TUNAI.');
        }
        metPiutang = 'TUNAI';
        akTagPiutang = 'KAS-01';
      } else if (reqAkunUp) {
        const normReqAkun = /^(TUNAI|CASH|KAS_TUNAI|KAS_LACI|KAS-01)$/.test(reqAkunUp) ? 'KAS-01'
          : (/^(TRANSFER|TRANSFER_BANK|BANK|BANK-01)$/.test(reqAkunUp) ? 'BANK-01'
            : (/^(QRIS|WALLET|E-?WALLET|WALLET-01)$/.test(reqAkunUp) ? 'WALLET-01'
              : (/^(BRANKAS|VAULT|KAS_UTAMA|KAS-02)$/.test(reqAkunUp) ? 'KAS-02' : reqAkunUp)));
        const expectedTagFromAkun = _resolveDemoCashAccountTag(normReqAkun);
        akTagPiutang = normReqAkun;
        if (!reqMetRaw) {
          metPiutang = normReqAkun === 'KAS-01' ? 'TUNAI' : (expectedTagFromAkun === 'WALLET-01' ? 'QRIS' : (expectedTagFromAkun === 'KAS-02' ? 'KAS_UTAMA' : 'TRANSFER_BANK'));
        } else if (normReqAkun === 'KAS-01' && !_DEMO_NON_CASH_OR_VAULT_RE.test(reqMetUp)) {
          metPiutang = 'TUNAI';
        } else {
          metPiutang = reqMetRaw;
        }
      } else if (isDrawerCashPay) {
        metPiutang = 'TUNAI';
        akTagPiutang = 'KAS-01';
      }
      target.total_dibayar = Number(target.total_dibayar || 0) + nom;
      target.sisa_piutang = Math.max(0, sisa - nom);
      target.status_piutang = target.sisa_piutang <= 0 ? 'LUNAS' : 'SEBAGIAN';
      target.updated_at = nowIso;
      if (d.catatan) target.catatan = (target.catatan ? target.catatan + ' | ' : '') + d.catatan;
      const jrnPiutang = {
        id_jurnal: _nextDemoJrnId(), tanggal: nowIso, cabang_id: target.cabang_id || cabang,
        jenis_trx: 'MASUK_PIUTANG', kategori: 'Pelunasan Piutang ' + (target.nama_pelanggan || ''),
        nominal: nom, metode: metPiutang, referensi_id: (target.no_invoice || target.id_piutang) + ' [AKUN:' + akTagPiutang + ']',
        periode_bulan: witaMonthNow, status_lock: 'TERBUKA', user_id: userId
      };
      db.jurnal_keuangan.push(jrnPiutang);
      if (target.status_piutang === 'LUNAS' && target.no_invoice) {
        const targetCabPiut = String(target.cabang_id || cabang || defBrPiut).trim() || defBrPiut;
        const inv = db.penjualan.find((p) => {
          const pCab = String(p.cabang_id || defBrPiut).trim() || defBrPiut;
          const pSt = String(p.status_trx || '').toUpperCase();
          return pCab === targetCabPiut && String(p.no_invoice) === String(target.no_invoice) && pSt !== 'RETUR_SEBAGIAN' && pSt !== 'RETUR';
        });
        if (inv) inv.status_trx = 'LUNAS';
      }
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: target.cabang_id || cabang, aksi: 'PIUTANG_PAYMENT', entitas: 'PIUTANG_PELANGGAN', entitas_id: target.id_piutang, diff_sesudah_json: JSON.stringify({ nominal: nom, sisa: target.sisa_piutang, status: target.status_piutang }) });
      db.epoch++;
      saveDb(db);
      return { item: target, nominal_bayar: nom, jurnal_entry: jrnPiutang };
    }

    if (action === 'resep.copyList') {
      return { items: (db.copy_resep || []).filter(matchListBranch).slice(0, 120) };
    }

    if (action === 'resep.copySave') {
      const cItems = Array.isArray(d.items) ? d.items : [];
      if (!d.nama_pasien || !cItems.length) throw new Error('Nama pasien dan minimal 1 item obat wajib diisi untuk Salinan Resep (p.c.c).');
      if (!Array.isArray(db.copy_resep)) db.copy_resep = [];
      const profCopy = _getDemoStoreProfile(db, cabang);
      const hasDispenseInfo = cItems.some((it) => it && (it.qty_ambil !== undefined || it.qty_resep !== undefined || it.qty_sisa !== undefined || it.flag !== undefined));
      let computedStatusSerah = d.status_serah || 'DET_ORIG';
      if (hasDispenseInfo) {
        let allNeDet = true;
        let allFullDet = true;
        cItems.forEach((it) => {
          const flg = String((it && it.flag) || '').trim().toLowerCase();
          const qResep = (it && it.qty_resep !== undefined && it.qty_resep !== '') ? Number(it.qty_resep) : ((it && it.qty !== undefined) ? Number(it.qty) : NaN);
          const qAmbil = (it && it.qty_ambil !== undefined && it.qty_ambil !== '') ? Number(it.qty_ambil) : ((it && it.qty !== undefined) ? Number(it.qty) : NaN);
          const qSisa = (it && it.qty_sisa !== undefined && it.qty_sisa !== '')
            ? Number(it.qty_sisa)
            : (Number.isFinite(qResep) && Number.isFinite(qAmbil) ? Math.max(0, qResep - qAmbil) : 0);
          const isNe = (Number.isFinite(qAmbil) && qAmbil <= 0) || /^ne\s*det$|^nedet$/i.test(flg);
          const isFull = !isNe && (qSisa <= 0);
          if (!isNe) allNeDet = false;
          if (!isFull) allFullDet = false;
        });
        computedStatusSerah = allNeDet ? 'NE_DET' : (allFullDet ? 'DET_ORIG' : 'DET_SEBAGIAN');
      }
      const row = {
        id_copy: d.id_copy || ('CR-' + Date.now().toString().slice(-6)),
        no_salinan: d.no_salinan || ('CR/' + String(db.copy_resep.length + 1).padStart(4, '0') + '/' + isoToday.slice(5, 7) + '/' + isoToday.slice(0, 4)),
        tanggal: d.tanggal || isoToday,
        cabang_id: cabang,
        no_resep_asal: d.no_resep_asal || ('R/' + isoToday.replace(/-/g, '')),
        tgl_resep_asal: d.tgl_resep_asal || isoToday,
        nama_dokter: d.nama_dokter || 'Dokter Penulis Resep',
        id_member: d.id_member || 'UMUM',
        nama_pasien: d.nama_pasien,
        umur_pasien: d.umur_pasien || '-',
        items_json: JSON.stringify(cItems),
        status_serah: computedStatusSerah,
        tanda_iterasi: String(d.tanda_iterasi || '').trim(),
        apoteker_nama: d.apoteker_nama || userNama,
        no_sipa: d.no_sipa || (profCopy && profCopy.sipa_pemilik) || '-',
        no_invoice_pos: d.no_invoice_pos || '',
        catatan: d.catatan || 'Salinan resep tebus sebagian (p.c.c)'
      };
      db.copy_resep.unshift(row);
      db.epoch++;
      saveDb(db);
      return { item: row };
    }

    if (action === 'sipnap.report') {
      const targetBulan = String(d.bulan || witaMonthNow).slice(0, 7);
      const sipCabId = cabId;
      const golReq = String(d.gol || 'SEMUA').toUpperCase().trim();
      const list = db.master_obat.filter((o) => {
        const cls = _classifyDemoObatGol(o, o);
        const isSipnap = _isDemoSipnapGolongan(o.golongan_bpom) || ['NARKOTIKA', 'PSIKOTROPIKA', 'PREKURSOR', 'OOT'].includes(cls);
        if (!isSipnap) return false;
        if (!golReq || golReq === 'SEMUA') return true;
        if (golReq === 'OOT') return _isDemoSipnapGolongan(o.golongan_bpom, 'OOT') || cls === 'OOT';
        return _isDemoSipnapGolongan(o.golongan_bpom, golReq) || cls === golReq;
      }).map((o) => {
        const stokNow = db.stok_batch.filter((b) => String(b.id_obat) === String(o.id_obat) && (!sipCabId || String(b.cabang_id || 'ONS-01') === sipCabId)).reduce((sum, b) => sum + Number(b.qty_sisa || 0), 0);
        let deltaAfter = 0;
        let masuk = 0;
        let transferMasuk = 0;
        let keluar = 0;
        let musnah = 0;
        let transferKeluar = 0;
        const pbfRefs = new Set();
        const resepRefs = new Set();
        (db.mutasi_stok || []).filter((m) => String(m.id_obat) === String(o.id_obat) && (!sipCabId || String(m.cabang_id || 'ONS-01') === sipCabId)).forEach((m) => {
          const jm = String(m.jenis_mutasi || '').toUpperCase();
          if ((jm.includes('RETUR_PBF') || jm.includes('KONSINYASI_RETUR')) && String(m.catatan || '').toLowerCase().includes('[dari karantina]')) return;
          if (jm === 'RETUR_KARANTINA' || jm === 'REKONSILIASI_STOK_MINUS') return;
          if (jm.includes('TRANSFER_MASUK') && String(m.catatan || '').toUpperCase().includes('[KARANTINA_ED]')) return;
          const mMonth = _extractDemoPeriodeFromTanggal(m.timestamp) || String(m.timestamp || '').slice(0, 7);
          const q = Number(m.qty_ubah || 0);
          if (mMonth && mMonth > targetBulan) { deltaAfter += q; return; }
          if (mMonth !== targetBulan) return;
          if (q > 0) {
            if (jm.includes('RETUR_PENJUALAN')) {
              keluar -= q;
            } else if (jm.includes('OPNAME') || jm.includes('PENYESUAIAN')) {
              musnah -= q;
            } else if (jm.includes('TRANSFER_BATAL')) {
              transferKeluar -= q;
            } else if (jm.includes('TRANSFER_MASUK')) {
              transferMasuk += q;
            } else {
              masuk += q;
              if (m.referensi_id && (jm.includes('PEMBELIAN') || jm.includes('MASUK_PBF') || jm.includes('KONSINYASI_MASUK') || jm.includes('TUKAR_MASUK'))) pbfRefs.add(String(m.referensi_id).split(' ')[0]);
            }
          } else if (q < 0) {
            if (jm.includes('BATAL_FAKTUR')) {
              masuk += q;
            } else if (jm.includes('TRANSFER_KELUAR')) {
              transferKeluar += Math.abs(q);
            } else if (jm.includes('RECALL') || jm.includes('RETUR_PBF') || jm.includes('KONSINYASI_RETUR') || jm.includes('MUSNAH') || jm.includes('OPNAME') || jm.includes('PENYESUAIAN')) {
              musnah += Math.abs(q);
            } else {
              keluar += Math.abs(q);
              if (m.referensi_id && jm.includes('PENJUALAN')) resepRefs.add(String(m.referensi_id).split(' ')[0]);
            }
          }
        });
        if (keluar < 0) { masuk += Math.abs(keluar); keluar = 0; }
        if (musnah < 0) { masuk += Math.abs(musnah); musnah = 0; }
        if (masuk < 0) { musnah += Math.abs(masuk); masuk = 0; }
        if (transferKeluar < 0) { transferMasuk += Math.abs(transferKeluar); transferKeluar = 0; }
        const sAkhir = stokNow - deltaAfter;
        const sAwal = sAkhir - masuk - transferMasuk + keluar + musnah + transferKeluar;
        return {
          id_obat: o.id_obat,
          kode_kfa: o.kode_kfa,
          nama_dagang: o.nama_dagang,
          nama_obat: o.nama_dagang + (o.zat_aktif ? ' (' + o.zat_aktif + ')' : ''),
          golongan: o.golongan_bpom,
          satuan: o.satuan_dasar,
          stok_awal: sAwal,
          pemasukan_pbf: masuk,
          transfer_masuk: transferMasuk,
          pengeluaran_resep: keluar,
          pemusnahan: musnah,
          transfer_keluar: transferKeluar,
          stok_akhir: sAkhir,
          sumber_pbf: Array.from(pbfRefs).join(', '),
          tujuan_resep: Array.from(resepRefs).join(', ')
        };
      });
      return { bulan: targetBulan, cabang_id: sipCabId || 'ALL', gol: golReq || 'SEMUA', rows: list };
    }

    // --- MODUL TAGIHAN & PEMBAYARAN (/gas-tagihan-pembayaran) ---
    const _resolveBillBrFilterDemo = () => {
      if (role !== 'Pemilik') return cabang;
      const rawReqB = String((d && d.cabang_id) || sessBranchRaw || '').trim();
      if (rawReqB.toUpperCase() === 'ALL') return 'ALL';
      return rawReqB;
    };
    const _matchBillBrDemo = (rec, brF) => {
      if (!brF || brF === 'ALL') return true;
      return String((rec && rec.cabang_id) || 'ONS-01').trim() === brF;
    };
    if (action === 'billing.history') {
      const brF = _resolveBillBrFilterDemo();
      const billCabMap = {};
      (db.tagihan || []).forEach((t) => { if (t.ID) billCabMap[String(t.ID)] = String(t.cabang_id || 'ONS-01').trim(); });
      const histItems = (db.pembayaran || [])
        .filter((p) => !brF || brF === 'ALL' || (String(p.cabang_id || billCabMap[String(p.ID_Tagihan)] || 'ONS-01').trim() || 'ONS-01') === brF)
        .slice(0, 150)
        .map((p) => Object.assign({}, p, { Sig: p.NoKwitansi ? btoa(p.NoKwitansi).slice(0, 12).toUpperCase() : '' }));
      return { items: histItems };
    }
    if (action === 'users.list') {
      if (role !== 'Pemilik') {
        const eUl = new Error('AKSES DITOLAK: Hanya Pemilik yang dapat melihat daftar pengguna.');
        eUl.statusCode = 403;
        throw eUl;
      }
      const permsMap = db.rbac_permissions || {};
      const _stripDemoUserAuth = (u) => {
        const clean = Object.assign({}, u, {
          no_hp: String(u.no_hp || '').trim(),
          jabatan: String(u.jabatan || '').trim(),
          custom_role: String(u.custom_role || '').trim(),
          is_buyer_po: u.is_buyer_po === true || /^(YA|TRUE|1)$/i.test(String(u.is_buyer_po || '').trim()),
          jadwal_delegated: u.jadwal_delegated === true || /^(YA|TRUE|1)$/i.test(String(u.jadwal_delegated || '').trim()),
          hak_akses: Array.isArray(permsMap[u.id_user]) ? permsMap[u.id_user] : (permsMap[u.id_user] || null)
        });
        delete clean.pin_code;
        delete clean.pin;
        delete clean.pin_hash;
        delete clean.password_hash;
        delete clean.salt;
        return clean;
      };
      return {
        items: (db.users || []).map(_stripDemoUserAuth),
        rbac_permissions: permsMap,
        audit_system: _getDemoAuditChecklistState(db, _demoDefBranch())
      };
    }
    if (action === 'users.save' || action === 'user.save') {
      if (role !== 'Pemilik') throw new Error('AKSES DITOLAK: Hanya Pemilik yang dapat mengubah akun & hak akses.');
      const uname = String(d.username || '').trim();
      const nama = String(d.nama_lengkap || '').trim();
      if (!uname || !nama) throw new Error('Username dan nama lengkap wajib diisi.');
      const targetId = String(d.id_user || '').trim();
      const idx = targetId ? db.users.findIndex((u) => String(u.id_user) === targetId) : -1;
      const clash = db.users.find((u, i) => i !== idx && String(u.username || '').toLowerCase() === uname.toLowerCase());
      if (clash) throw new Error('Username "' + uname + '" sudah dipakai akun lain.');
      const parseBoolFlag = (v) => v === true || /^(YA|TRUE|1)$/i.test(String(v === undefined || v === null ? '' : v).trim());
      let permsArrayDemo = null;
      if (d && Array.isArray(d.hak_akses)) {
        permsArrayDemo = d.hak_akses.map((x) => String(x || '').trim()).filter(Boolean);
      } else if (d && typeof d.hak_akses === 'string' && d.hak_akses.trim()) {
        try {
          const pHakD = JSON.parse(d.hak_akses.trim());
          if (Array.isArray(pHakD)) permsArrayDemo = pHakD.map((x) => String(x || '').trim()).filter(Boolean);
        } catch (_) {}
      }
      if (d.pin_baru !== undefined && String(d.pin_baru).trim() !== '' && !/^\d{6}$/.test(String(d.pin_baru).trim())) {
        const ePinFmt = new Error('PIN Otorisasi wajib tepat 6 digit angka.');
        ePinFmt.statusCode = 400;
        throw ePinFmt;
      }
      const _stripDemoSavedUser = (u) => {
        const c = Object.assign({}, u);
        delete c.pin_code;
        delete c.pin;
        delete c.pin_hash;
        delete c.password_hash;
        delete c.salt;
        return c;
      };

      const _ensureDemoJadwalPermIfDelegated = (baseArr, isDel, targetRole, uidLookup, unameLookup, oldUnameLookup) => {
        if (targetRole === 'Pemilik' || targetRole === 'APJ' || !isDel) return baseArr;
        let list = Array.isArray(baseArr) ? baseArr.slice() : null;
        if (!list) {
          const pMap = db.rbac_permissions || {};
          const uLow = String(unameLookup || '').trim().toLowerCase();
          const oldLow = String(oldUnameLookup || '').trim().toLowerCase();
          if (uidLookup && Object.prototype.hasOwnProperty.call(pMap, String(uidLookup)) && Array.isArray(pMap[String(uidLookup)])) {
            list = pMap[String(uidLookup)].slice();
          } else if (uLow && Object.prototype.hasOwnProperty.call(pMap, uLow) && Array.isArray(pMap[uLow])) {
            list = pMap[uLow].slice();
          } else if (oldLow && Object.prototype.hasOwnProperty.call(pMap, oldLow) && Array.isArray(pMap[oldLow])) {
            list = pMap[oldLow].slice();
          } else {
            const resMeta = _resolveDemoPermsMeta(db, targetRole, uidLookup, { u: unameLookup });
            if (resMeta && resMeta.source !== 'default' && Array.isArray(resMeta.perms)) {
              list = resMeta.perms.slice();
            }
          }
          if (!list) {
            list = ['dashboard', 'pos', 'gudang', 'pemeriksaan', 'omnichannel', 'tutup-shift', 'kontak'];
          }
        }
        const hasJad = list.some((p) => {
          const sp = String(p || '').trim();
          return sp === 'users:jadwal' || sp === 'users' || sp === '*';
        });
        if (!hasJad) list.push('users:jadwal');
        return list;
      };
      db.rbac_permissions = db.rbac_permissions || {};
      if (idx >= 0) {
        const old = Object.assign({}, db.users[idx]);
        const nextRole = String(d.role || old.role || 'Kasir');
        const nextStatusUp = String(d.status_aktif || old.status_aktif || 'AKTIF').toUpperCase();
        if (nextStatusUp !== 'AKTIF') {
          if (String(old.id_user) === 'USR-001') {
            const eOwnLock = new Error('AKSES DITOLAK: Akun Pemilik utama (USR-001) tidak dapat dinonaktifkan.');
            eOwnLock.statusCode = 403;
            throw eOwnLock;
          }
          if (String(old.id_user) === String(userId)) {
            const eSelfLock = new Error('Tidak dapat menonaktifkan akun Anda sendiri yang sedang digunakan.');
            eSelfLock.statusCode = 400;
            throw eSelfLock;
          }
        }
        if (String(old.role || '') === 'Pemilik' && (nextStatusUp !== 'AKTIF' || nextRole !== 'Pemilik')) {
          const hasOtherActivePemilikDemo = (db.users || []).some((u) =>
            String(u.id_user) !== String(old.id_user) &&
            String(u.role || '') === 'Pemilik' &&
            String(u.status_aktif || 'AKTIF').toUpperCase() === 'AKTIF'
          );
          if (!hasOtherActivePemilikDemo) {
            const eLastPem = new Error('Tidak dapat menonaktifkan atau menurunkan peran satu-satunya akun Pemilik yang aktif.');
            eLastPem.statusCode = 400;
            throw eLastPem;
          }
        }
        if (!['Pemilik', 'APJ', 'Kasir'].includes(nextRole)) {
          const eRl = new Error('Role harus Pemilik, APJ, atau Kasir.');
          eRl.statusCode = 400;
          throw eRl;
        }
        const isPromotingToSupv = (nextRole === 'APJ' || nextRole === 'Pemilik') && String(old.role || '') !== 'APJ' && String(old.role || '') !== 'Pemilik';
        if (isPromotingToSupv && !String(d.pin_baru || '').trim()) {
          const eProm = new Error('Promosi akun ke ' + nextRole + ' wajib menentukan PIN Otorisasi 6 digit (pin_baru).');
          eProm.statusCode = 400;
          throw eProm;
        }
        const nextNoHp = d.no_hp !== undefined ? String(d.no_hp || '').trim() : String(old.no_hp || '').trim();
        const nextJabatan = d.jabatan !== undefined ? String(d.jabatan || '').trim() : String(old.jabatan || '').trim();
        const nextCustomRole = d.custom_role !== undefined ? String(d.custom_role || '').trim() : String(old.custom_role || '').trim();
        const nextIsBuyerPo = d.is_buyer_po !== undefined ? parseBoolFlag(d.is_buyer_po) : parseBoolFlag(old.is_buyer_po);
        let nextJadwalDelegated = false;
        if (nextRole !== 'Pemilik' && nextRole !== 'APJ') {
          if (d.jadwal_delegated !== undefined) {
            nextJadwalDelegated = parseBoolFlag(d.jadwal_delegated);
          } else if (d.hak_akses === null) {
            nextJadwalDelegated = false;
          } else if (Array.isArray(permsArrayDemo)) {
            const hasJdwD = permsArrayDemo.some((p) => {
              const sp = String(p || '').trim();
              return sp === 'users:jadwal' || sp === 'users' || sp === '*';
            });
            nextJadwalDelegated = hasJdwD ? parseBoolFlag(old.jadwal_delegated) : false;
          } else {
            nextJadwalDelegated = parseBoolFlag(old.jadwal_delegated);
          }
        }
        const reqBrUpdRaw = String((d && d.cabang_id) || '').trim();
        const isReqBrUpdAll = reqBrUpdRaw.toUpperCase() === 'ALL';
        let brTargetUpd = '';
        if (reqBrUpdRaw) {
          if (isReqBrUpdAll) {
            if (nextRole !== 'Pemilik') {
              const eAllRole = new Error('Hanya peran Pemilik yang dapat memiliki akses ALL cabang.');
              eAllRole.statusCode = 400;
              throw eAllRole;
            }
            brTargetUpd = 'ALL';
          } else {
            brTargetUpd = reqBrUpdRaw;
          }
        } else {
          const exBrUpd = String(old.cabang_id || '').trim();
          brTargetUpd = exBrUpd ? (exBrUpd.toUpperCase() === 'ALL' ? 'ALL' : exBrUpd) : _demoDefBranch();
        }
        if (nextRole !== 'Pemilik' && brTargetUpd === 'ALL') brTargetUpd = _demoDefBranch();
        const updatedUser = Object.assign({}, old, {
          username: uname,
          nama_lengkap: nama,
          role: nextRole,
          cabang_id: brTargetUpd,
          no_sipa: d.no_sipa !== undefined ? (d.no_sipa || '-') : old.no_sipa,
          masa_berlaku_sipa: d.masa_berlaku_sipa !== undefined ? (d.masa_berlaku_sipa || '-') : old.masa_berlaku_sipa,
          no_hp: nextNoHp,
          jabatan: nextJabatan,
          custom_role: nextCustomRole,
          is_buyer_po: nextIsBuyerPo,
          jadwal_delegated: nextJadwalDelegated,
          status_aktif: d.status_aktif || old.status_aktif || 'AKTIF'
        });
        if (d.pin_baru && String(d.pin_baru).trim()) {
          updatedUser.pin_code = String(d.pin_baru).trim();
        }
        db.users[idx] = updatedUser;
        if (!db.rbac_permissions || typeof db.rbac_permissions !== 'object') db.rbac_permissions = {};
        const effPermsDemoUpd = (updatedUser.role !== 'Pemilik' && updatedUser.role !== 'APJ' && nextJadwalDelegated)
          ? _ensureDemoJadwalPermIfDelegated(permsArrayDemo, true, updatedUser.role, updatedUser.id_user, uname, old.username)
          : permsArrayDemo;
        if (updatedUser.role === 'Pemilik' || updatedUser.role === 'APJ' || (d.hak_akses === null && !nextJadwalDelegated)) {
          delete db.rbac_permissions[updatedUser.id_user];
          delete db.rbac_permissions[uname];
          delete db.rbac_permissions[uname.toLowerCase()];
          if (old.username) {
            delete db.rbac_permissions[old.username];
            delete db.rbac_permissions[String(old.username).toLowerCase()];
          }
        } else if (Array.isArray(effPermsDemoUpd)) {
          delete db.rbac_permissions[uname];
          delete db.rbac_permissions[uname.toLowerCase()];
          if (old.username) {
            delete db.rbac_permissions[old.username];
            delete db.rbac_permissions[String(old.username).toLowerCase()];
          }
          db.rbac_permissions[updatedUser.id_user] = effPermsDemoUpd.slice();
        }
        if (!Array.isArray(db.de_pejabat)) db.de_pejabat = [];
        const targetAudState = _getDemoAuditChecklistState(db, updatedUser.cabang_id);
        let dirtyUserAud = false;
        if (updatedUser.role === 'APJ' || updatedUser.id_user === 'USR-002') {
          let pejApj = db.de_pejabat.find((p) => p.UserId === updatedUser.id_user || (updatedUser.id_user === 'USR-002' && p.ID === 'PEJ-01'));
          if (pejApj) {
            pejApj.UserId = updatedUser.id_user;
            pejApj.Nama = nama;
            pejApj.NoSIPA = updatedUser.no_sipa || '-';
            pejApj.Aktif = (updatedUser.role === 'APJ' && updatedUser.status_aktif === 'AKTIF') ? 'YA' : 'TIDAK';
          } else if (updatedUser.role === 'APJ') {
            db.de_pejabat.push({ ID: 'PEJ-' + Date.now().toString().slice(-5), UserId: updatedUser.id_user, Nama: nama, Jabatan: 'Apoteker Penanggung Jawab (APJ)', NoSIPA: updatedUser.no_sipa || '-', Email: 'apj+' + uname + '@onsfarma.id', Aktif: updatedUser.status_aktif === 'AKTIF' ? 'YA' : 'TIDAK' });
          }
          if (targetAudState && (targetAudState.apj_user_id === updatedUser.id_user || updatedUser.id_user === 'USR-002')) {
            targetAudState.apj_nama = nama;
            targetAudState.apj_sipa = updatedUser.no_sipa || '-';
            dirtyUserAud = true;
          }
        } else if (updatedUser.role === 'Pemilik' || updatedUser.id_user === 'USR-001') {
          let pejPem = db.de_pejabat.find((p) => p.UserId === updatedUser.id_user || (updatedUser.id_user === 'USR-001' && p.ID === 'PEJ-02'));
          if (pejPem) {
            pejPem.UserId = updatedUser.id_user;
            pejPem.Nama = nama;
            pejPem.NoSIPA = updatedUser.no_sipa || '-';
            pejPem.Aktif = (updatedUser.role === 'Pemilik' && updatedUser.status_aktif === 'AKTIF') ? 'YA' : 'TIDAK';
          } else if (updatedUser.role === 'Pemilik') {
            db.de_pejabat.push({ ID: 'PEJ-' + Date.now().toString().slice(-5), UserId: updatedUser.id_user, Nama: nama, Jabatan: 'Pemilik Sarana Apotek (PSA)', NoSIPA: updatedUser.no_sipa || '-', Email: 'pemilik+' + uname + '@onsfarma.id', Aktif: updatedUser.status_aktif === 'AKTIF' ? 'YA' : 'TIDAK' });
          }
          if (updatedUser.id_user === 'USR-001' && db.profil_usaha) {
            db.profil_usaha.nama_pemilik = nama;
          }
        } else {
          db.de_pejabat.forEach((p) => { if (String(p.UserId || '') === String(updatedUser.id_user)) p.Aktif = 'TIDAK'; });
        }
        if (updatedUser.role === 'Kasir' && targetAudState && (targetAudState.kasir_user_id === updatedUser.id_user || updatedUser.id_user === 'USR-003')) {
          targetAudState.kasir_nama = nama;
          dirtyUserAud = true;
        }
        if (dirtyUserAud) {
          const audBrSave = (!updatedUser.cabang_id || String(updatedUser.cabang_id).toUpperCase() === 'ALL') ? _demoDefBranch() : String(updatedUser.cabang_id).trim();
          if (audBrSave === _demoDefBranch()) db.audit_system = targetAudState;
          else {
            if (!db.audit_system_branches || typeof db.audit_system_branches !== 'object') db.audit_system_branches = {};
            db.audit_system_branches[audBrSave] = targetAudState;
          }
        }
        db.audit_log.unshift({
          id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: updatedUser.cabang_id,
          aksi: 'USER_UPDATED', entitas: 'PENGGUNA_CABANG', entitas_id: updatedUser.id_user,
          diff_sebelum_json: JSON.stringify({ username: old.username, nama_lengkap: old.nama_lengkap, role: old.role, no_hp: old.no_hp || '', jabatan: old.jabatan || '', custom_role: old.custom_role || '', is_buyer_po: !!old.is_buyer_po, jadwal_delegated: !!old.jadwal_delegated }),
          diff_sesudah_json: JSON.stringify({ username: uname, nama_lengkap: nama, role: updatedUser.role, no_hp: nextNoHp, jabatan: nextJabatan, custom_role: nextCustomRole, is_buyer_po: nextIsBuyerPo, jadwal_delegated: nextJadwalDelegated, hak_akses_count: Array.isArray(permsArrayDemo) ? permsArrayDemo.length : 'default' })
        });
        db.epoch++;
        saveDb(db);
        const safeUpd = _stripDemoSavedUser(updatedUser);
        return { ok: true, mode: 'UPDATED', id_user: updatedUser.id_user, username: uname, user: safeUpd, item: safeUpd, rbac_permissions: db.rbac_permissions, audit_system: _getDemoAuditChecklistState(db, updatedUser.cabang_id) };
      }

      if (!d.password_baru) throw new Error('Kata sandi awal wajib diisi untuk akun baru.');
      const newRole = String(d.role || 'Kasir');
      if (!['Pemilik', 'APJ', 'Kasir'].includes(newRole)) {
        const eRlNew = new Error('Role harus Pemilik, APJ, atau Kasir.');
        eRlNew.statusCode = 400;
        throw eRlNew;
      }
      if ((newRole === 'APJ' || newRole === 'Pemilik') && !String(d.pin_baru || '').trim()) {
        const ePinNew = new Error('Akun ' + newRole + ' wajib memiliki PIN Otorisasi 6 digit yang ditentukan secara eksplisit.');
        ePinNew.statusCode = 400;
        throw ePinNew;
      }
      let nextNum = db.users.length + 1;
      let newId = 'USR-' + String(nextNum).padStart(3, '0');
      while (db.users.some((u) => String(u.id_user) === newId)) {
        nextNum++;
        newId = 'USR-' + String(nextNum).padStart(3, '0');
      }
      const newJadwalDelegated = (newRole !== 'Pemilik' && newRole !== 'APJ') ? parseBoolFlag(d.jadwal_delegated) : false;
      const reqBrNewRaw = String((d && d.cabang_id) || '').trim();
      const isReqBrNewAll = reqBrNewRaw.toUpperCase() === 'ALL';
      let brTargetNew = '';
      if (reqBrNewRaw) {
        if (isReqBrNewAll) {
          if (newRole !== 'Pemilik') {
            const eAllRoleNew = new Error('Hanya peran Pemilik yang dapat memiliki akses ALL cabang.');
            eAllRoleNew.statusCode = 400;
            throw eAllRoleNew;
          }
          brTargetNew = 'ALL';
        } else {
          brTargetNew = reqBrNewRaw;
        }
      } else if (_demoRouterBranch && _demoRouterBranch.toUpperCase() !== 'ALL') {
        brTargetNew = _demoRouterBranch;
      } else {
        brTargetNew = cabang || _demoDefBranch();
      }
      if (newRole !== 'Pemilik' && brTargetNew === 'ALL') brTargetNew = _demoDefBranch();
      const usr = {
        id_user: newId,
        username: uname,
        nama_lengkap: nama,
        role: newRole,
        cabang_id: brTargetNew,
        no_sipa: d.no_sipa || '-',
        masa_berlaku_sipa: d.masa_berlaku_sipa || '-',
        pin_code: d.pin_baru ? String(d.pin_baru).trim() : '',
        no_hp: String(d.no_hp || '').trim(),
        jabatan: String(d.jabatan || '').trim(),
        custom_role: String(d.custom_role || '').trim(),
        is_buyer_po: parseBoolFlag(d.is_buyer_po),
        jadwal_delegated: newJadwalDelegated,
        status_aktif: d.status_aktif || 'AKTIF'
      };
      db.users.push(usr);
      if (newRole === 'APJ' || newRole === 'Pemilik') {
        if (!Array.isArray(db.de_pejabat)) db.de_pejabat = [];
        db.de_pejabat.push({
          ID: 'PEJ-' + Date.now().toString().slice(-5),
          UserId: newId,
          Nama: nama,
          Jabatan: newRole === 'APJ' ? 'Apoteker Penanggung Jawab (APJ)' : 'Pemilik Sarana Apotek (PSA)',
          NoSIPA: usr.no_sipa || '-',
          Email: (newRole === 'APJ' ? 'apj+' : 'pemilik+') + uname + '@onsfarma.id',
          Aktif: String(usr.status_aktif || 'AKTIF') === 'AKTIF' ? 'YA' : 'TIDAK'
        });
      }
      if (!db.rbac_permissions || typeof db.rbac_permissions !== 'object') db.rbac_permissions = {};
      const effPermsDemoCreate = (usr.role !== 'Pemilik' && usr.role !== 'APJ' && newJadwalDelegated)
        ? _ensureDemoJadwalPermIfDelegated(permsArrayDemo, true, usr.role, newId, uname, '')
        : permsArrayDemo;
      if (usr.role === 'Pemilik' || usr.role === 'APJ' || (d.hak_akses === null && !newJadwalDelegated)) {
        delete db.rbac_permissions[newId];
        delete db.rbac_permissions[uname];
        delete db.rbac_permissions[uname.toLowerCase()];
      } else if (Array.isArray(effPermsDemoCreate)) {
        delete db.rbac_permissions[uname];
        delete db.rbac_permissions[uname.toLowerCase()];
        db.rbac_permissions[newId] = effPermsDemoCreate.slice();
      }
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: usr.cabang_id,
        aksi: 'USER_CREATED', entitas: 'PENGGUNA_CABANG', entitas_id: newId,
        diff_sesudah_json: JSON.stringify({ username: uname, nama_lengkap: nama, role: usr.role, no_hp: usr.no_hp, jabatan: usr.jabatan, custom_role: usr.custom_role, is_buyer_po: usr.is_buyer_po, jadwal_delegated: usr.jadwal_delegated })
      });
      db.epoch++;
      saveDb(db);
      const safeNew = _stripDemoSavedUser(usr);
      return { ok: true, mode: 'CREATED', id_user: newId, username: uname, user: safeNew, item: safeNew, rbac_permissions: db.rbac_permissions, audit_system: _getDemoAuditChecklistState(db, usr.cabang_id) };
    }
    if (action === 'users.changeCredentials') return { ok: true, pesan: 'Sandi/PIN diperbarui pada sesi lokal!' };
    if (action === 'auth.logout') return { ok: true, revoked: true };
    if (action === 'auth.logoutAll') return { ok: true, session_rev: (db.epoch || 1) + 1 };
    if (action === 'security.auditStatus') {
      return {
        checked_at: nowIso,
        checked_by: userNama,
        hash_algorithm: 'SHA-256 x 250 Iterasi + Salt + Pepper (HMAC-SHA256 Token)',
        active_users_count: (db.users || []).filter((u) => String(u.status_aktif || 'AKTIF') === 'AKTIF').length,
        all_passwords_hashed: true,
        secrets_configured: { SESSION_SECRET: true, HMAC_PEPPER: true, QR_SECRET: true, DE_HMAC_SECRET: true, FONNTE_TOKEN: true, DB_ID: true },
        session_rev_epoch: 1,
        recent_security_alerts: 0,
        needs_initial_rotation: false
      };
    }
    if (action === 'system.triggerStatus') {
      if (role !== 'Pemilik') throw new Error('Hanya Pemilik yang dapat memeriksa Autopilot Triggers.');
      return {
        ok: true,
        count: 3,
        triggers: [
          { handler: 'autoProcessWaQueue_', type: 'EVERY_5_MIN' },
          { handler: 'autoDailyBackupAndMaintenance_', type: 'DAILY_02_00' },
          { handler: 'autoDailyReminder_', type: 'DAILY_08_00' }
        ]
      };
    }
    if (action === 'system.setupTriggers') {
      if (role !== 'Pemilik') throw new Error('Hanya Pemilik yang dapat mengaktifkan Autopilot Triggers.');
      return {
        ok: true,
        triggers: ['autoProcessWaQueue_ (5 menit)', 'autoDailyBackupAndMaintenance_ (harian 02:00)', 'autoDailyReminder_ (harian 08:00)'],
        pesan: 'Mode Demo: simulasi 3 Trigger Autopilot Harian GAS berhasil diaktifkan!'
      };
    }
    if (action === 'system.seedStarterCatalog') {
      const existingObat = Array.isArray(db.master_obat) ? db.master_obat : [];
      if (existingObat.length > 0) {
        return { skipped: true, ok: true, pesan: 'MASTER_OBAT sudah berisi ' + existingObat.length + ' produk. Data eksisting aman & tidak ditimpa.' };
      }
      const starter = _getStarterCatalogPayload(nowIso);
      db.master_obat = starter.master_obat;
      db.stok_batch = starter.stok_batch;
      if (!Array.isArray(db.supplier_pbf) || !db.supplier_pbf.length) db.supplier_pbf = starter.supplier_pbf;
      if (!Array.isArray(db.members) || !db.members.length) db.members = starter.members;
      if (!Array.isArray(db.master_dokter) || !db.master_dokter.length) db.master_dokter = starter.master_dokter;
      if (!Array.isArray(db.cold_chain) || !db.cold_chain.length) db.cold_chain = starter.cold_chain;
      db.epoch = (db.epoch || 1) + 1;
      if (!Array.isArray(db.audit_log)) db.audit_log = [];
      db.audit_log.unshift({
        id_audit: 'AUD-SEED-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: cabang,
        aksi: 'SEED_STARTER_CATALOG', entitas: 'SYSTEM', entitas_id: 'STARTER'
      });
      saveDb(db);
      return { ok: true, pesan: 'Katalog Starter Apotek (6 Produk KFA, Batch FEFO, PBF, Pelanggan, Dokter & Cold-Chain) berhasil dimuat!' };
    }
    if (action === 'obat.bulkImport') {
      const list = Array.isArray(d) ? d : (d && Array.isArray(d.items) ? d.items : []);
      if (!list.length) {
        const eImpEmpty = new Error('Data import Excel kosong.');
        eImpEmpty.statusCode = 400;
        throw eImpEmpty;
      }
      const now = new Date().toISOString();
      const createStok = Boolean((!Array.isArray(d) && d && d.create_stok_awal !== false) || Array.isArray(d));
      const rawReqImpCab = (!Array.isArray(d) && d && d.cabang_id !== undefined && d.cabang_id !== null) ? String(d.cabang_id).trim() : '';
      const effImpCabCtx = rawReqCabangBeforeClamp || rawReqImpCab || sessBranchRaw || '';
      const isAllOrUnselectedImpCab = !effImpCabCtx || effImpCabCtx.toUpperCase() === 'ALL' || (rawReqImpCab && rawReqImpCab.toUpperCase() === 'ALL');
      const findMasterObatImp = (rawIdV, kfaV, cnameV) => {
        if (kfaV) {
          const hitKfa = (db.master_obat || []).find((m) => String(m.kode_kfa || '').trim() === kfaV);
          if (hitKfa) return hitKfa;
        }
        if (rawIdV) {
          const hitId = (db.master_obat || []).find((m) => String(m.id_obat || '').trim() === rawIdV);
          if (hitId) return hitId;
        }
        if (cnameV) {
          const hitName = (db.master_obat || []).find((m) => String(m.nama_dagang || '').trim().toLowerCase() === cnameV);
          if (hitName) return hitName;
        }
        return null;
      };
      const isKasirImportActor = (role !== 'Pemilik' && role !== 'APJ');
      if (isKasirImportActor && createStok) {
        const simIds = new Set((db.master_obat || []).map((m) => String(m.id_obat || '')));
        const simKfas = new Set((db.master_obat || []).map((m) => String(m.kode_kfa || '').trim()).filter(Boolean));
        const simNames = new Set((db.master_obat || []).map((m) => String(m.nama_dagang || '').trim().toLowerCase()).filter(Boolean));
        list.slice(0, 1000).forEach((raw) => {
          if (!raw || !raw.nama_dagang) return;
          const kfaChk = String(raw.kode_kfa || '').trim();
          const rawIdChk = (raw.id_obat !== undefined && raw.id_obat !== null) ? String(raw.id_obat).trim() : '';
          const cnameChk = String(raw.nama_dagang).trim().toLowerCase();
          const existsChk = (kfaChk && simKfas.has(kfaChk)) || (rawIdChk && simIds.has(rawIdChk)) || (cnameChk && simNames.has(cnameChk));
          const sAwalChk = Math.max(0, _demoCleanNumGlobal((raw.stok_awal !== undefined && raw.stok_awal !== '') ? raw.stok_awal : (raw.stok || 0), 0) || 0);
          if (!existsChk && sAwalChk > 0) {
            const eImp = new Error('AKSES DITOLAK: Import stok awal (batch pertama) hanya dapat dilakukan oleh Pemilik atau APJ.');
            eImp.statusCode = 403;
            throw eImp;
          }
          if (!existsChk) {
            if (rawIdChk) simIds.add(rawIdChk);
            if (kfaChk) simKfas.add(kfaChk);
            if (cnameChk) simNames.add(cnameChk);
          }
        });
      }
      const _pickImp = (...vals) => {
        for (let vi = 0; vi < vals.length; vi++) {
          const v = vals[vi];
          if (v !== undefined && v !== null && String(v).trim() !== '') return v;
        }
        return undefined;
      };
      const impNum = (v, def) => _demoCleanNumGlobal(v, def);
      const cegahUbahHargaImp = _isDemoCegahUbahHargaNonAdminActive(db, cabang);
      const impSupPinRaw = (!Array.isArray(d) && d) ? String(d.supervisor_pin || d.apj_pin || d.pin || '').trim() : '';
      const hasValidImpSupPin = Boolean(isKasirImportActor && impSupPinRaw && _verifyDemoSupPin(db, impSupPinRaw, null, userId, cabang));
      const guardKasirPriceImp = Boolean(isKasirImportActor && cegahUbahHargaImp && !hasValidImpSupPin);
      if (guardKasirPriceImp || createStok) {
        const preIds = new Set();
        list.slice(0, 1000).forEach((raw) => {
          if (!raw || !raw.nama_dagang) return;
          const kfaChk = String(raw.kode_kfa || '').trim();
          const rawIdChk = (raw.id_obat !== undefined && raw.id_obat !== null) ? String(raw.id_obat).trim() : '';
          const cnameChk = String(raw.nama_dagang).trim().toLowerCase();
          const preEx = findMasterObatImp(rawIdChk, kfaChk, cnameChk);
          if (guardKasirPriceImp && preEx) {
            _assertDemoKasirNoPriceChange(preEx, raw);
          }
          const newKey = kfaChk ? ('KFA:' + kfaChk) : (rawIdChk ? ('ID:' + rawIdChk) : ('NM:' + cnameChk));
          const isNewSkuPre = !preEx;
          if (isNewSkuPre) preIds.add(newKey);
          const rawSaPre = _pickImp(raw.stok_awal, raw.stok);
          const sAwalPre = Math.max(0, impNum(rawSaPre, 0) || 0);
          if (createStok && sAwalPre > 0) {
            const rawRowCabPre = (role === 'Pemilik' && raw.cabang_id !== undefined && raw.cabang_id !== null) ? String(raw.cabang_id).trim() : '';
            const hasExplicitRowCabPre = Boolean(rawRowCabPre && rawRowCabPre.toUpperCase() !== 'ALL');
            if (!hasExplicitRowCabPre && isAllOrUnselectedImpCab) {
              const errImpBr = new Error('Pilih cabang spesifik untuk membuat stok awal import.');
              errImpBr.statusCode = 400;
              throw errImpBr;
            }
          }
          if (createStok && (isNewSkuPre || preIds.has(newKey)) && sAwalPre > 0 && Math.abs(sAwalPre - Math.round(sAwalPre)) > 1e-4) {
            const errIntSa = new Error('Stok awal untuk ' + raw.nama_dagang + ' harus berupa bilangan bulat (tanpa desimal).');
            errIntSa.statusCode = 400;
            throw errIntSa;
          }
        });
      }
      let inserted = 0;
      let updated = 0;
      let stockBatchesCreated = 0;
      let stokAwalSkippedExisting = 0;
      const touchedIdsByBranch = {};
      const insertedInBatchIds = new Set();
      const updatedInBatchIds = new Set();
      list.slice(0, 1000).forEach((raw, idx) => {
        if (!raw || !raw.nama_dagang) return;
        const kfa = String(raw.kode_kfa || '').trim();
        const rawImpId = (raw.id_obat !== undefined && raw.id_obat !== null) ? String(raw.id_obat).trim() : '';
        const cnameImp = String(raw.nama_dagang).trim().toLowerCase();
        let targetId = rawImpId;
        const existing = findMasterObatImp(rawImpId, kfa, cnameImp);
        const isNewInsertRow = !existing;
        const sat1 = String(_pickImp(raw.satuan_1, raw.satuan_dasar, raw.bentuk_sediaan) || 'Tablet').trim();
        const sat2 = String(_pickImp(raw.satuan_2, raw.satuan_sedang) || '').trim();
        const sat3 = String(_pickImp(raw.satuan_3, raw.satuan_besar) || '').trim();
        const ras2 = sat2 ? Math.max(1, Math.round(impNum(_pickImp(raw.rasio_2, raw.rasio_sedang), 1))) : 1;
        const ras3 = sat3 ? Math.max(1, Math.round(impNum(_pickImp(raw.rasio_3, raw.rasio_besar), 1))) : 1;
        const hrg1 = Math.max(0, impNum(_pickImp(raw.harga_jual_1, raw.harga_umum), 0));
        const defHrg2 = (sat2 && ras2 > 1) ? Math.round(hrg1 * ras2) : 0;
        const defHrg3 = (sat3 && ras3 > 1) ? Math.round(hrg1 * ras3) : 0;
        const rawH2Ins = _pickImp(raw.harga_jual_2, raw.harga_sedang, raw.harga_strip);
        const rawH3Ins = _pickImp(raw.harga_jual_3, raw.harga_besar, raw.harga_box);
        const hrg2 = sat2 ? Math.max(0, rawH2Ins !== undefined ? impNum(rawH2Ins, defHrg2) : defHrg2) : 0;
        const hrg3 = sat3 ? Math.max(0, rawH3Ins !== undefined ? impNum(rawH3Ins, defHrg3) : defHrg3) : 0;

        if (existing) {
          targetId = existing.id_obat;
          const lockRowImp = Boolean(guardKasirPriceImp && !insertedInBatchIds.has(String(targetId)));
          const hasS1 = _pickImp(raw.satuan_1, raw.satuan_dasar) !== undefined;
          const nSat1 = lockRowImp
            ? String(_pickImp(existing.satuan_1, existing.satuan_dasar) || '').trim()
            : (hasS1 ? sat1 : String(_pickImp(existing.satuan_1, existing.satuan_dasar, sat1)).trim());
          const hasS2 = _pickImp(raw.satuan_2, raw.satuan_sedang) !== undefined;
          const nSat2 = lockRowImp
            ? String(_pickImp(existing.satuan_2, existing.satuan_sedang) || '').trim()
            : (hasS2 ? sat2 : String(_pickImp(existing.satuan_2, existing.satuan_sedang) || '').trim());
          const hasS3 = _pickImp(raw.satuan_3, raw.satuan_besar) !== undefined;
          const nSat3 = lockRowImp
            ? String(_pickImp(existing.satuan_3, existing.satuan_besar) || '').trim()
            : (hasS3 ? sat3 : String(_pickImp(existing.satuan_3, existing.satuan_besar) || '').trim());
          const curR2 = Math.max(1, Math.round(impNum(_pickImp(existing.rasio_2, existing.rasio_sedang), 1)));
          const nRas2 = lockRowImp ? curR2 : (nSat2 ? Math.max(1, Math.round(impNum(_pickImp(raw.rasio_2, raw.rasio_sedang), curR2))) : 1);
          const curR3 = Math.max(1, Math.round(impNum(_pickImp(existing.rasio_3, existing.rasio_besar), 1)));
          const nRas3 = lockRowImp ? curR3 : (nSat3 ? Math.max(1, Math.round(impNum(_pickImp(raw.rasio_3, raw.rasio_besar), curR3))) : 1);
          const curH1 = impNum(_pickImp(existing.harga_jual_1, existing.harga_umum), 0);
          const rawH1Upd = _pickImp(raw.harga_jual_1, raw.harga_umum);
          const nH1 = lockRowImp ? curH1 : (rawH1Upd !== undefined ? Math.max(0, impNum(rawH1Upd, curH1)) : curH1);
          const defUpdH2 = (nSat2 && nRas2 > 1) ? Math.round(nH1 * nRas2) : 0;
          const defUpdH3 = (nSat3 && nRas3 > 1) ? Math.round(nH1 * nRas3) : 0;
          const hadPrevS2 = Boolean(_pickImp(existing.satuan_2, existing.satuan_sedang));
          const curH2 = hadPrevS2 ? impNum(_pickImp(existing.harga_jual_2, existing.harga_sedang, existing.harga_strip), defUpdH2) : defUpdH2;
          const rawH2Upd = _pickImp(raw.harga_jual_2, raw.harga_sedang, raw.harga_strip);
          const nH2 = lockRowImp
            ? impNum(_pickImp(existing.harga_jual_2, existing.harga_sedang, existing.harga_strip), 0)
            : (nSat2 ? Math.max(0, rawH2Upd !== undefined ? impNum(rawH2Upd, curH2) : curH2) : 0);
          const hadPrevS3 = Boolean(_pickImp(existing.satuan_3, existing.satuan_besar));
          const curH3 = hadPrevS3 ? impNum(_pickImp(existing.harga_jual_3, existing.harga_besar, existing.harga_box), defUpdH3) : defUpdH3;
          const rawH3Upd = _pickImp(raw.harga_jual_3, raw.harga_besar, raw.harga_box);
          const nH3 = lockRowImp
            ? impNum(_pickImp(existing.harga_jual_3, existing.harga_besar, existing.harga_box), 0)
            : (nSat3 ? Math.max(0, rawH3Upd !== undefined ? impNum(rawH3Upd, curH3) : curH3) : 0);

          const skipUpdCols = {
            _rowNum: 1, __proto__: 1, constructor: 1, prototype: 1,
            id_obat: 1, cabang_id: 1, stok_awal: 1, no_batch: 1, tgl_kadaluarsa: 1, kadaluarsa: 1, stok: 1,
            hpp_avg: 1, hpp_terakhir: 1, stok_min: 1, stok_max: 1,
            harga_jual_1: 1, harga_jual_2: 1, harga_jual_3: 1,
            harga_umum: 1, harga_sedang: 1, harga_besar: 1, harga_strip: 1, harga_box: 1,
            harga_member: 1, harga_grosir: 1, min_qty_grosir: 1, harga_faskes: 1,
            satuan_1: 1, satuan_2: 1, satuan_3: 1, satuan_dasar: 1, satuan_sedang: 1, satuan_besar: 1,
            rasio_2: 1, rasio_3: 1, rasio_sedang: 1, rasio_besar: 1
          };
          Object.keys(raw).forEach((k) => {
            if (skipUpdCols[k]) return;
            if (isKasirImportActor && k === 'golongan_bpom') {
              if (insertedInBatchIds.has(String(targetId))) {
                const dupGolD = String(raw[k] === undefined || raw[k] === null ? '' : raw[k]).trim().toUpperCase();
                if (dupGolD && ['BEBAS', 'HERBAL', 'ALKES'].indexOf(dupGolD) === -1) {
                  const errDupGol = new Error('AKSES DITOLAK: Import produk golongan ' + dupGolD + ' hanya dapat dilakukan oleh Pemilik atau APJ.');
                  errDupGol.statusCode = 403;
                  throw errDupGol;
                }
              }
              return;
            }
            const v = raw[k];
            if (v !== undefined && v !== null && v !== '') {
              existing[k] = (k === 'golongan_bpom' || k === 'status_aktif') ? String(v).trim().toUpperCase() : v;
            }
          });
          if (!isKasirImportActor) {
            const hppAvgImp = impNum(raw.hpp_avg, NaN);
            if (raw.hpp_avg !== undefined && raw.hpp_avg !== null && raw.hpp_avg !== '' && Number.isFinite(hppAvgImp)) {
              existing.hpp_avg = Math.max(0, hppAvgImp);
            }
            const rawHppLast = _pickImp(raw.hpp_terakhir, raw.hpp_avg);
            const hppLastImp = impNum(rawHppLast, NaN);
            if (rawHppLast !== undefined && Number.isFinite(hppLastImp)) {
              existing.hpp_terakhir = Math.max(0, hppLastImp);
            }
          }
          if (raw.stok_min !== undefined && raw.stok_min !== null) {
            const stMinImp = impNum(raw.stok_min, NaN);
            if (raw.stok_min === '' && !(insertedInBatchIds.has(String(targetId)) && existing.stok_min !== '')) {
              existing.stok_min = '';
            } else if (raw.stok_min !== '' && Number.isFinite(stMinImp) && stMinImp > 0) {
              existing.stok_min = stMinImp;
            }
          }
          if (raw.stok_max !== undefined && raw.stok_max !== null) {
            const stMaxImp = impNum(raw.stok_max, NaN);
            if (raw.stok_max === '' && !(insertedInBatchIds.has(String(targetId)) && existing.stok_max !== '')) {
              existing.stok_max = '';
            } else if (raw.stok_max !== '' && Number.isFinite(stMaxImp) && stMaxImp > 0) {
              existing.stok_max = stMaxImp;
            }
          }
          existing.satuan_1 = nSat1;
          existing.satuan_2 = nSat2;
          existing.rasio_2 = nRas2;
          existing.satuan_3 = nSat3;
          existing.rasio_3 = nRas3;
          existing.harga_jual_1 = nH1;
          existing.harga_jual_2 = nH2;
          existing.harga_jual_3 = nH3;
          existing.satuan_dasar = nSat1;
          existing.satuan_sedang = nSat2;
          existing.satuan_besar = nSat3;
          existing.rasio_sedang = nRas2;
          existing.rasio_besar = nRas3;
          existing.harga_umum = nH1;
          existing.harga_sedang = nH2;
          existing.harga_besar = nH3;
          existing.harga_strip = nH2;
          existing.harga_box = nH3;
          if (!lockRowImp) {
            ['harga_member', 'harga_grosir', 'min_qty_grosir', 'harga_faskes'].forEach((pf) => {
              if (raw[pf] !== undefined && raw[pf] !== null && String(raw[pf]).trim() !== '') {
                const pv = impNum(raw[pf], NaN);
                if (Number.isFinite(pv)) existing[pf] = Math.max(0, pv);
              }
            });
          }
          existing.updated_at = now;
          if (!insertedInBatchIds.has(String(targetId)) && !updatedInBatchIds.has(String(targetId))) {
            updatedInBatchIds.add(String(targetId));
            updated++;
          }
        } else {
          const impGolDemo = String(raw.golongan_bpom !== undefined && raw.golongan_bpom !== null ? raw.golongan_bpom : '').trim().toUpperCase() || 'BEBAS';
          if (isKasirImportActor && ['BEBAS', 'HERBAL', 'ALKES'].indexOf(impGolDemo) === -1) {
            const errImpGol = new Error('AKSES DITOLAK: Import produk golongan ' + impGolDemo + ' hanya dapat dilakukan oleh Pemilik atau APJ.');
            errImpGol.statusCode = 403;
            throw errImpGol;
          }
          targetId = rawImpId || ('OBT-IMP-' + Date.now().toString(36).toUpperCase() + idx + Math.random().toString(36).slice(2, 5).toUpperCase());
          insertedInBatchIds.add(String(targetId));
          db.master_obat.push({
            id_obat: targetId,
            kode_kfa: kfa,
            nama_dagang: String(raw.nama_dagang).trim(),
            zat_aktif: raw.zat_aktif || '',
            kekuatan: raw.kekuatan || '',
            kategori: raw.kategori || '',
            golongan_bpom: impGolDemo,
            bentuk_sediaan: raw.bentuk_sediaan || sat1,
            nie_bpom: raw.nie_bpom || '',
            pabrikan: raw.pabrikan || '',
            suhu_simpan: raw.suhu_simpan || 'Suhu Ruang (15-25 C)',
            rak_lokasi: raw.rak_lokasi || 'RAK-A1',
            satuan_1: sat1,
            satuan_2: sat2,
            rasio_2: ras2,
            satuan_3: sat3,
            rasio_3: ras3,
            harga_jual_1: hrg1,
            harga_jual_2: hrg2,
            harga_jual_3: hrg3,
            satuan_dasar: sat1,
            satuan_sedang: sat2,
            rasio_sedang: ras2,
            satuan_besar: sat3,
            rasio_besar: ras3,
            stok_min: (() => { const v = impNum(raw.stok_min, NaN); return Number.isFinite(v) && v > 0 ? v : ''; })(),
            stok_max: (() => { const v = impNum(raw.stok_max, NaN); return Number.isFinite(v) && v > 0 ? v : ''; })(),
            hpp_avg: isKasirImportActor ? 0 : Math.max(0, impNum(raw.hpp_avg, 0)),
            hpp_terakhir: isKasirImportActor ? 0 : Math.max(0, impNum(_pickImp(raw.hpp_terakhir, raw.hpp_avg), 0)),
            harga_umum: hrg1,
            harga_sedang: hrg2,
            harga_besar: hrg3,
            harga_strip: hrg2,
            harga_box: hrg3,
            harga_member: Math.max(0, impNum(raw.harga_member, 0)),
            harga_grosir: Math.max(0, impNum(raw.harga_grosir, 0)),
            min_qty_grosir: Math.max(0, impNum(raw.min_qty_grosir, 0)),
            harga_faskes: Math.max(0, impNum(raw.harga_faskes, 0)),
            pbf_utama: raw.pbf_utama || '',
            status_aktif: 'AKTIF',
            substitusi_ids: raw.substitusi_ids || '',
            updated_at: now
          });
          inserted++;
        }

        // Hanya buat stok_batch awal untuk produk BARU (mencegah duplikasi stok saat re-import SKU eksisting)
        const stokAwalRaw = _pickImp(raw.stok_awal, raw.stok);
        const stokAwal = Math.max(0, impNum(stokAwalRaw, 0) || 0);
        const canCreateInitialBatch = isNewInsertRow || insertedInBatchIds.has(String(targetId));
        if (createStok && stokAwal > 0 && !canCreateInitialBatch) {
          stokAwalSkippedExisting++;
        } else if (canCreateInitialBatch && createStok && stokAwal > 0) {
          const stokAwalInt = Math.round(stokAwal);
          const defaultEd = _addDaysWitaDemo(730, nowDt.getTime());
          const rawEdCand1D = (raw.tgl_kadaluarsa !== undefined && raw.tgl_kadaluarsa !== null && String(raw.tgl_kadaluarsa).trim() !== '' && String(raw.tgl_kadaluarsa).trim() !== '-')
            ? raw.tgl_kadaluarsa
            : raw.kadaluarsa;
          const rawEdStrD = String(rawEdCand1D === undefined || rawEdCand1D === null ? '' : rawEdCand1D).trim();
          const parsedEdD = _normalizeDateIsoDemo(rawEdCand1D);
          if (rawEdStrD && rawEdStrD !== '-' && !parsedEdD) {
            const eBadBulkEd = new Error('Baris #' + (idx + 1) + ' (' + raw.nama_dagang + '): Tanggal kadaluarsa "' + rawEdStrD + '" tidak valid.');
            eBadBulkEd.statusCode = 400;
            throw eBadBulkEd;
          }
          const expDate = parsedEdD || defaultEd;
          const batchNo = String(raw.no_batch || ('BATCH-' + isoToday.slice(2).replace(/-/g, ''))).trim();
          const rowCabImpD = (role === 'Pemilik' && raw.cabang_id !== undefined && raw.cabang_id !== null && String(raw.cabang_id).trim() && String(raw.cabang_id).trim().toUpperCase() !== 'ALL')
            ? String(raw.cabang_id).trim()
            : cabang;
          db.stok_batch = db.stok_batch || [];
          const mutBatchId = 'BTC-' + targetId + '-' + Date.now().toString(36).slice(-4).toUpperCase() + '-' + idx + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
          const mutStokAkhir = stokAwalInt;
          const hppInitBatch = Math.max(0, impNum(_pickImp(raw.hpp_beli, raw.hpp_avg, raw.hpp_terakhir), 0));
          db.stok_batch.push({
            id_batch: mutBatchId,
            cabang_id: rowCabImpD,
            id_obat: targetId,
            no_batch: batchNo,
            tgl_kadaluarsa: expDate,
            qty_awal: stokAwalInt,
            qty_masuk: stokAwalInt,
            qty_sisa: stokAwalInt,
            qty_karantina: 0,
            hpp_beli: hppInitBatch,
            hpp_batch: hppInitBatch,
            harga_jual_batch: hrg1,
            no_faktur_pbf: 'IMPORT-EXCEL',
            no_sp: '-',
            is_konsinyasi: 'TIDAK',
            id_pbf: raw.pbf_utama || '',
            status_batch: 'AKTIF',
            updated_at: now
          });
          stockBatchesCreated++;
          if (!touchedIdsByBranch[rowCabImpD]) touchedIdsByBranch[rowCabImpD] = [];
          touchedIdsByBranch[rowCabImpD].push(targetId);
          db.mutasi_stok = db.mutasi_stok || [];
          db.mutasi_stok.unshift({
            id_mutasi: 'IMP-' + Date.now() + '-' + idx,
            timestamp: now,
            cabang_id: rowCabImpD,
            id_obat: targetId,
            id_batch: mutBatchId,
            jenis_mutasi: 'SALDO_AWAL_IMPORT',
            qty_ubah: stokAwalInt,
            stok_akhir: mutStokAkhir,
            referensi_id: 'IMPORT-EXCEL',
            user_id: userId || 'DEMO',
            catatan: 'Import saldo awal Excel/CSV (' + batchNo + ')'
          });
          db.kartu_stok = db.kartu_stok || [];
          db.kartu_stok.push({
            id_kartu: 'KS-IMP-' + Date.now() + '-' + idx + '-' + Math.random().toString(36).slice(2, 5).toUpperCase(),
            id_obat: targetId,
            cabang_id: rowCabImpD,
            tanggal: now,
            tipe_mutasi: 'SALDO_AWAL_IMPORT',
            jumlah_masuk: stokAwalInt,
            jumlah_keluar: 0,
            sisa_stok: stokAwalInt,
            keterangan: 'Import saldo awal file Excel/CSV (' + batchNo + ')'
          });
        }
      });
      Object.keys(touchedIdsByBranch).forEach((tBrImp) => {
        if (touchedIdsByBranch[tBrImp] && touchedIdsByBranch[tBrImp].length) {
          _syncDemoMasterStockAndEd(db, touchedIdsByBranch[tBrImp], tBrImp);
        }
      });
      db.epoch++;
      saveDb(db);
      return {
        inserted,
        updated,
        stock_batches_created: stockBatchesCreated,
        stok_awal_skipped_existing: stokAwalSkippedExisting,
        items: (db.master_obat || []).map((m) => maskRow(m, role)),
        batches: (db.stok_batch || []).filter(matchListBranch).map((b) => maskRow(b, role))
      };
    }
    if (action === 'finance.payHutangPbf') {
      const reqKeyPbf = String((d && d.id_beli) || '').trim();
      const hasExplicitBrPbf = Boolean(rawReqCabangBeforeClamp && String(rawReqCabangBeforeClamp).trim() !== '' && String(rawReqCabangBeforeClamp).trim().toUpperCase() !== 'ALL');
      let f = (db.faktur_pbf || []).find((x) => x.id_beli === reqKeyPbf) || null;
      if (!f && reqKeyPbf) {
        const activeByNo = (db.faktur_pbf || []).filter((x) => x.no_faktur_pbf === reqKeyPbf && String(x.status_bayar || '').toUpperCase() !== 'DIBATALKAN');
        if (hasExplicitBrPbf) {
          f = activeByNo.find((x) => (String(x.cabang_id || 'ONS-01').trim() || 'ONS-01') === cabang) || null;
        } else if (role !== 'Pemilik') {
          f = activeByNo.find((x) => (String(x.cabang_id || 'ONS-01').trim() || 'ONS-01') === cabang) || null;
        } else if (activeByNo.length > 1) {
          const uniqBrsPbf = Array.from(new Set(activeByNo.map((x) => String(x.cabang_id || 'ONS-01').trim() || 'ONS-01')));
          if (uniqBrsPbf.length > 1) {
            const eAmbPbf = new Error('Nomor faktur PBF (' + reqKeyPbf + ') ditemukan di lebih dari satu cabang; sertakan id_beli atau cabang_id.');
            eAmbPbf.statusCode = 409;
            throw eAmbPbf;
          }
          f = activeByNo[0];
        } else {
          f = activeByNo[0] || null;
        }
      }
      if (!f) {
        const eNfFakP = new Error('Faktur tidak ditemukan.');
        eNfFakP.statusCode = 404;
        throw eNfFakP;
      }
      const fCabPbf = String(f.cabang_id || 'ONS-01').trim() || 'ONS-01';
      if (role !== 'Pemilik' && fCabPbf !== cabang) {
        const eBrPbf = new Error('AKSES DITOLAK: Faktur PBF milik cabang lain.');
        eBrPbf.statusCode = 403;
        throw eBrPbf;
      }
      const stPayF = String(f.status_bayar || '').trim().toUpperCase();
      const baseTagihanPay = (f.netto_hutang !== undefined && f.netto_hutang !== '' && f.netto_hutang !== null)
        ? Number(f.netto_hutang || 0)
        : Number(f.total_bruto || 0);
      const isSisaBlankPay = (f.sisa_hutang === '' || f.sisa_hutang === null || f.sisa_hutang === undefined);
      const oldSisa = isSisaBlankPay
        ? (stPayF === 'LUNAS' ? 0 : Math.max(0, Number.isFinite(baseTagihanPay) ? baseTagihanPay : 0))
        : Math.max(0, Number(f.sisa_hutang || 0));
      if (stPayF === 'DIBATALKAN') {
        const eCanPay = new Error('Faktur PBF ini sudah DIBATALKAN dan tidak dapat dibayar.');
        eCanPay.statusCode = 409;
        throw eCanPay;
      }
      if (stPayF === 'KONSINYASI' || String(f.jenis_penerimaan || '').trim().toUpperCase() === 'KONSINYASI' || String(f.metode_bayar || '').trim().toUpperCase() === 'KONSINYASI') {
        const eKnsPay = new Error('Faktur KONSINYASI tidak dapat dibayar lewat Pelunasan Hutang PBF; gunakan Settlement Konsinyasi.');
        eKnsPay.statusCode = 409;
        throw eKnsPay;
      }
      if (oldSisa <= 0 || stPayF === 'LUNAS') {
        const eLunPay = new Error('Faktur PBF ini sudah berstatus LUNAS.');
        eLunPay.statusCode = 409;
        throw eLunPay;
      }
      const pay = Number((d && d.nominal_bayar) || 0);
      if (!Number.isFinite(pay) || pay <= 0) {
        const eNomPbf = new Error('Nominal pembayaran harus lebih dari 0.');
        eNomPbf.statusCode = 400;
        throw eNomPbf;
      }
      if (pay > oldSisa) {
        const eOverPbf = new Error('Nominal bayar melebihi sisa hutang (' + oldSisa + ').');
        eOverPbf.statusCode = 400;
        throw eOverPbf;
      }
      _assertDemoPeriodNotLocked(db, witaMonthNow, f.cabang_id || cabang);
      f.sisa_hutang = Math.max(0, oldSisa - pay);
      f.status_bayar = f.sisa_hutang === 0 ? 'LUNAS' : 'SEBAGIAN';
      const rawReqMetPbfD = d && d.metode ? String(d.metode).trim() : '';
      const reqAkPbf = String((d && d.id_akun) || '').trim();
      const akMapPbf = {
        BANK_BCA: 'BANK-01',
        BANK_MANDIRI: 'BANK-01',
        TRANSFER_BANK: 'BANK-01',
        TRANSFER: 'BANK-01',
        KAS_UTAMA: 'KAS-02',
        KAS_KASIR: 'KAS-01',
        KAS_TUNAI: 'KAS-01',
        TUNAI: 'KAS-01',
        CASH: 'KAS-01',
        QRIS: 'WALLET-01'
      };
      const mappedReqAkPbf = reqAkPbf ? (akMapPbf[reqAkPbf.toUpperCase()] || reqAkPbf) : '';
      const akTagPbf = mappedReqAkPbf || _resolveDemoCashAccountTag(rawReqMetPbfD || 'TRANSFER_BANK');
      let metPbf = rawReqMetPbfD || (akTagPbf === 'KAS-01' ? 'TUNAI' : (akTagPbf === 'WALLET-01' ? 'QRIS' : (akTagPbf === 'KAS-02' ? 'KAS_UTAMA' : 'TRANSFER_BANK')));
      if (akTagPbf === 'KAS-01' && _resolveDemoCashAccountTag(metPbf) !== 'KAS-01') {
        metPbf = 'TUNAI';
      }
      const fakCabPbf = f.cabang_id || cabang || 'ONS-01';
      const jrnPbf = { id_jurnal: _nextDemoJrnId(), tanggal: nowIso, cabang_id: fakCabPbf, jenis_trx: 'KELUAR_PEMBAYARAN_PBF', kategori: 'Bayar Faktur ' + f.no_faktur_pbf, nominal: pay, metode: metPbf, referensi_id: f.no_faktur_pbf + ' [AKUN:' + akTagPbf + ']', periode_bulan: _witaMonthDemo(nowDt) || isoToday.slice(0, 7), status_lock: 'TERBUKA', user_id: userId };
      db.jurnal_keuangan.push(jrnPbf);
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { faktur: f, jurnal_entry: jrnPbf };
    }
    const _normDemoTagihanPeriode = (v) => {
      if (v === undefined || v === null || v === '') return '';
      const _padYmValidD = (yr, mo) => {
        if (!Number.isInteger(yr) || yr < 1900 || yr > 2999 || !Number.isInteger(mo) || mo < 1 || mo > 12) return '';
        return yr + '-' + String(mo).padStart(2, '0');
      };
      if (v instanceof Date) return isNaN(v.getTime()) ? '' : (_witaMonthDemo(v) || '');
      const s = String(v).trim();
      if (!s) return '';
      if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
        const mIso = _witaMonthDemo(s);
        return mIso || '';
      }
      let m = s.match(/^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)?$/);
      if (m) {
        const y = Number(m[1]), mo = Number(m[2]);
        if (m[3] !== undefined) {
          const dy = Number(m[3]);
          if (dy < 1 || dy > 31) return '';
          const chk = new Date(Date.UTC(y, mo - 1, dy));
          if (isNaN(chk.getTime()) || chk.getUTCFullYear() !== y || (chk.getUTCMonth() + 1) !== mo || chk.getUTCDate() !== dy) return '';
        }
        return _padYmValidD(y, mo);
      }
      m = s.match(/^(\d{1,2})[-/](\d{4})$/);
      if (m) return _padYmValidD(Number(m[2]), Number(m[1]));
      const moNamesD = {
        jan: 1, january: 1, januari: 1,
        feb: 2, february: 2, februari: 2, peb: 2,
        mar: 3, march: 3, maret: 3,
        apr: 4, april: 4,
        may: 5, mei: 5,
        jun: 6, june: 6, juni: 6,
        jul: 7, july: 7, juli: 7,
        aug: 8, august: 8, agu: 8, agt: 8, agustus: 8,
        sep: 9, sept: 9, september: 9,
        oct: 10, october: 10, okt: 10, oktober: 10,
        nov: 11, november: 11, nop: 11,
        dec: 12, december: 12, des: 12, desember: 12
      };
      m = s.match(/^([a-zA-Z]{3,9})[\s\-/]+(\d{2}|\d{4})$/);
      if (m) {
        const moNum = moNamesD[String(m[1]).toLowerCase()];
        if (!moNum) return '';
        const yrRaw = Number(m[2]);
        return _padYmValidD(String(m[2]).length === 2 ? (2000 + yrRaw) : yrRaw, moNum);
      }
      m = s.match(/^(\d{2}|\d{4})[\s\-/]+([a-zA-Z]{3,9})$/);
      if (m) {
        const moNum = moNamesD[String(m[2]).toLowerCase()];
        if (!moNum) return '';
        const yrRaw = Number(m[1]);
        return _padYmValidD(String(m[1]).length === 2 ? (2000 + yrRaw) : yrRaw, moNum);
      }
      m = s.match(/^(\d{1,2})[\s\-/]+([a-zA-Z]{3,9})[\s\-/]+(\d{2}|\d{4})(?:\s.*)?$/);
      if (m) {
        const moNum = moNamesD[String(m[2]).toLowerCase()];
        if (!moNum) return '';
        const yrRaw = Number(m[3]);
        return _padYmValidD(String(m[3]).length === 2 ? (2000 + yrRaw) : yrRaw, moNum);
      }
      if (/[a-zA-Z]{3}/.test(s) && /(?:jan|feb|peb|mar|apr|may|mei|jun|jul|aug|agu|agt|sep|oct|okt|nov|nop|dec|des)/i.test(s)) {
        const dtAny = new Date(s);
        if (!isNaN(dtAny.getTime())) return _witaMonthDemo(dtAny) || '';
      }
      return '';
    };
    if (action === 'billing.list') {
      const brF = _resolveBillBrFilterDemo();
      const f = d || {};
      const targetPerList = f.periode ? _normDemoTagihanPeriode(f.periode) : '';
      const items = (db.tagihan || []).filter((r) => {
        if (!_matchBillBrDemo(r, brF)) return false;
        if (targetPerList && _normDemoTagihanPeriode(r.Periode) !== targetPerList) return false;
        if (f.status && String(r.Status) !== String(f.status)) return false;
        if (f.id_pasien && String(r.ID_Pasien) !== String(f.id_pasien)) return false;
        return true;
      }).slice(0, 200).map((r) => {
        const normP = _normDemoTagihanPeriode(r.Periode);
        return (normP && normP !== r.Periode) ? Object.assign({}, r, { Periode: normP }) : r;
      });
      return { items };
    }
    if (action === 'billing.mine') {
      const brF = _resolveBillBrFilterDemo();
      const idPas = String((d && d.id_pasien) || '');
      const rows = (db.tagihan || []).filter((r) => _matchBillBrDemo(r, brF) && (!idPas || String(r.ID_Pasien) === idPas))
        .map((r) => {
          const normP = _normDemoTagihanPeriode(r.Periode);
          return (normP && normP !== r.Periode) ? Object.assign({}, r, { Periode: normP }) : r;
        });
      return { items: rows.slice(-100), viewer: userNama };
    }
    if (action === 'billing.eligible') {
      const brF = _resolveBillBrFilterDemo();
      const rawPerEl = (d && d.periode) || witaMonthNow;
      const perEl = _normDemoTagihanPeriode(rawPerEl) || String(rawPerEl);
      const hasBillSet = new Set(
        (db.tagihan || []).filter((t) => _matchBillBrDemo(t, brF) && _normDemoTagihanPeriode(t.Periode) === perEl && String(t.Status) !== 'BATAL').map((t) => String(t.ID_Pasien))
      );
      const eligible = (db.members || [])
        .filter((m) => _matchBillBrDemo(m, brF) && !hasBillSet.has(String(m.id_member)))
        .map((m) => ({ id_member: m.id_member, cabang_id: m.cabang_id || 'ONS-01', nama_pasien: m.nama_pasien, no_hp: m.no_hp, program_prb: m.program_prb }));
      return { periode: perEl, eligible };
    }
    if (action === 'billing.pending') {
      const brF = _resolveBillBrFilterDemo();
      const billCabMap = {};
      (db.tagihan || []).forEach((t) => { if (t.ID) billCabMap[String(t.ID)] = String(t.cabang_id || 'ONS-01').trim(); });
      return {
        items: (db.pembayaran || []).filter((p) => p.Status === 'MENUNGGU_VERIFIKASI' && (!brF || brF === 'ALL' || (String(p.cabang_id || billCabMap[String(p.ID_Tagihan)] || 'ONS-01').trim() || 'ONS-01') === brF))
      };
    }
    if (action === 'billing.receipt') {
      const cleanRef = String((d && (d.ref || d.no_kwitansi || d.grup_bayar || d.id)) || '').trim();
      if (!cleanRef) {
        const eRef = new Error('Nomor kwitansi / grup bayar wajib diisi.');
        eRef.statusCode = 400;
        throw eRef;
      }
      const pays = (db.pembayaran || []).filter((p) => String(p.NoKwitansi || '') === cleanRef || String(p.GrupBayar || '') === cleanRef);
      if (!pays.length) {
        const eNF = new Error('Data kwitansi tidak ditemukan.');
        eNF.statusCode = 404;
        throw eNF;
      }
      const billIds = new Set(pays.map((p) => String(p.ID_Tagihan)));
      const bills = (db.tagihan || []).filter((t) => billIds.has(String(t.ID)));
      if (role !== 'Pemilik') {
        if (bills.length && bills.some((b) => !_matchBillBrDemo(b, cabang))) {
          const eRcpBr = new Error('AKSES DITOLAK: Kwitansi / tagihan milik cabang lain.');
          eRcpBr.statusCode = 403;
          throw eRcpBr;
        }
        if (!bills.length && pays.some((p) => !p.cabang_id || String(p.cabang_id).trim() !== cabang)) {
          const eRcpBr2 = new Error('AKSES DITOLAK: Kwitansi / tagihan milik cabang lain.');
          eRcpBr2.statusCode = 403;
          throw eRcpBr2;
        }
      }
      const brF = _resolveBillBrFilterDemo();
      if (brF && brF !== 'ALL') {
        if (bills.length && bills.some((b) => !_matchBillBrDemo(b, brF))) {
          const eRcpNf = new Error('Data kwitansi tidak ditemukan pada cabang ' + brF + '.');
          eRcpNf.statusCode = 404;
          throw eRcpNf;
        }
        if (!bills.length && pays.some((p) => (String(p.cabang_id || 'ONS-01').trim() || 'ONS-01') !== brF)) {
          const eRcpNf2 = new Error('Data kwitansi tidak ditemukan pada cabang ' + brF + '.');
          eRcpNf2.statusCode = 404;
          throw eRcpNf2;
        }
      }
      const kwPayRow = pays.find((p) => String(p.Status || '').toUpperCase() !== 'DITOLAK' && String(p.NoKwitansi || '').trim() !== '')
        || pays.find((p) => String(p.NoKwitansi || '').trim() !== '')
        || pays[0];
      const kwRef = String((kwPayRow && kwPayRow.NoKwitansi) || pays[0].GrupBayar || '');
      return {
        no_kwitansi: kwRef,
        grup_bayar: pays[0].GrupBayar,
        sig: btoa(kwRef).slice(0, 12).toUpperCase(),
        pembayaran: pays,
        tagihan: bills
      };
    }
    if (action === 'discount.list') {
      const brF = _resolveBillBrFilterDemo();
      const defBrDisc = _demoDefBranch();
      return {
        items: (db.potongan || []).filter((p) => {
          const pCab = String((p && p.cabang_id) || defBrDisc).trim() || defBrDisc;
          if (pCab.toUpperCase() === 'ALL') return true;
          return _matchBillBrDemo(p, brF);
        })
      };
    }
    if (action === 'discount.save') {
      const nilaiRaw = Number(d && d.Nilai !== undefined ? d.Nilai : 0);
      const tipeNilai = String((d && d.TipeNilai) || 'NOMINAL').toUpperCase();
      if (!Number.isFinite(nilaiRaw) || nilaiRaw < 0 || (tipeNilai === 'PERSEN' && nilaiRaw > 100)) {
        const eVal = new Error('Nilai potongan tidak valid (wajib >= 0, dan <= 100 untuk PERSEN).');
        eVal.statusCode = 400;
        throw eVal;
      }
      const potId = String((d && d.ID) || ('POT-' + Date.now().toString().slice(-4)));
      const potIdx = (db.potongan || []).findIndex((p) => String(p.ID) === potId);
      const prevPot = potIdx >= 0 ? db.potongan[potIdx] : null;
      if (prevPot && role !== 'Pemilik' && !_matchBillBrDemo(prevPot, cabang)) {
        const ePotBr = new Error('AKSES DITOLAK: Potongan tagihan milik cabang lain.');
        ePotBr.statusCode = 403;
        throw ePotBr;
      }
      const rawExplicitPotCab = (d && d.cabang_id) ? String(d.cabang_id).trim() : '';
      const routerPotCab = _demoRouterBranch;
      const isOwnerGlobalPot = Boolean(
        role === 'Pemilik' && (
          rawExplicitPotCab.toUpperCase() === 'ALL' ||
          (!rawExplicitPotCab && (
            routerPotCab.toUpperCase() === 'ALL' ||
            (!routerPotCab && String((tokenPayload && (tokenPayload.branch || tokenPayload.cabang)) || '').toUpperCase() === 'ALL')
          ))
        )
      );
      const reqCabPot = isOwnerGlobalPot
        ? 'ALL'
        : ((role === 'Pemilik' && rawExplicitPotCab)
          ? rawExplicitPotCab
          : ((role === 'Pemilik' && routerPotCab && routerPotCab.toUpperCase() !== 'ALL') ? routerPotCab : cabang));
      const targetCabPot = (prevPot && prevPot.cabang_id && !rawExplicitPotCab)
        ? String(prevPot.cabang_id).trim()
        : reqCabPot;
      const item = Object.assign({ ID: potId, Aktif: 'YA' }, d, { ID: potId, cabang_id: targetCabPot, Nilai: nilaiRaw, TipeNilai: tipeNilai });
      if (potIdx >= 0) db.potongan[potIdx] = Object.assign({}, prevPot, item);
      else db.potongan.push(item);
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { item: maskRow(item, role) };
    }
    if (action === 'discount.delete') {
      const delId = String((d && (d.id || d.ID)) || '').trim();
      const targetPotDel = (db.potongan || []).find((p) => String(p.ID) === delId) || null;
      if (targetPotDel && role !== 'Pemilik' && !_matchBillBrDemo(targetPotDel, cabang)) {
        const ePotDel = new Error('AKSES DITOLAK: Potongan tagihan milik cabang lain.');
        ePotDel.statusCode = 403;
        throw ePotDel;
      }
      let delCount = 0;
      (db.potongan || []).forEach((p) => {
        if (String(p.ID) === delId) { p.Aktif = 'TIDAK'; delCount++; }
      });
      if (delCount > 0) {
        db.epoch = Number(db.epoch || 1) + 1;
        saveDb(db);
      }
      return { ok: delCount > 0 };
    }
    if (action === 'billing.genBatch') {
      const isBatchAll = role === 'Pemilik' && String((d && d.cabang_id) || '').toUpperCase() === 'ALL';
      const writeBrBatch = isBatchAll ? 'ALL' : cabang;
      const rawPerList = Array.isArray(d.periodes) && d.periodes.length ? d.periodes : [d.periode || witaToday.slice(0, 7)];
      const perList = [];
      const perSeenBatch = {};
      rawPerList.forEach((p) => {
        const pStr = String(p === undefined || p === null ? '' : p).trim();
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(pStr)) {
          const ePerB = new Error('Format periode tagihan wajib YYYY-MM (contoh: 2026-12): ' + pStr);
          ePerB.statusCode = 400;
          throw ePerB;
        }
        if (!perSeenBatch[pStr]) { perSeenBatch[pStr] = true; perList.push(pStr); }
      });
      const hasJtBatch = Boolean(d && d.jatuh_tempo !== undefined && d.jatuh_tempo !== null && (d.jatuh_tempo instanceof Date || String(d.jatuh_tempo).trim() !== ''));
      const explicitJtBatch = hasJtBatch ? _parseStrictDemoCalendarYmd(d.jatuh_tempo, 'jatuh_tempo') : '';
      let nomBatch = 150000;
      if (d.nominal !== undefined && d.nominal !== '') {
        nomBatch = Number(d.nominal);
        if (!Number.isFinite(nomBatch) || nomBatch <= 0) {
          const eNomB = new Error('Nominal tagihan harus berupa angka lebih dari Rp 0.');
          eNomB.statusCode = 400;
          throw eNomB;
        }
      }
      const katBatch = String(d.kategori || 'TERAPI_RUTIN_BULANAN');
      const activeDiscountsBatch = (db.potongan || []).filter((p) => String(p.Aktif || '').toUpperCase() === 'YA');
      const calcCutBatch = (idPasien, kat, nom, perYmRaw, rowCab) => {
        let totCut = 0;
        const perYm = _normDemoTagihanPeriode(perYmRaw) || String(perYmRaw || '').trim().slice(0, 7);
        activeDiscountsBatch.forEach((pot) => {
          if (rowCab && rowCab !== 'ALL') {
            const potCab = String(pot.cabang_id || 'ONS-01').trim() || 'ONS-01';
            if (potCab.toUpperCase() !== 'ALL' && potCab !== rowCab) return;
          }
          if (pot.ID_Pasien && String(pot.ID_Pasien) !== String(idPasien)) return;
          if (pot.Kategori && pot.Kategori !== 'SEMUA' && String(pot.Kategori) !== String(kat)) return;
          const dYm = _normDemoTagihanPeriode(pot.BerlakuDari);
          const sYm = _normDemoTagihanPeriode(pot.BerlakuSampai);
          if (dYm && perYm && perYm < dYm) return;
          if (sYm && perYm && perYm > sYm) return;
          const val = Number(pot.Nilai || 0);
          if (String(pot.TipeNilai || '').toUpperCase() === 'PERSEN') totCut += Math.round((nom * val) / 100);
          else totCut += val;
        });
        return Math.min(nom, totCut);
      };
      const seenKeysBatch = new Set();
      (db.tagihan || []).forEach((t) => {
        if (String(t.Status || '').toUpperCase() !== 'BATAL') {
          seenKeysBatch.add(String(t.ID_Pasien || '').trim().toUpperCase() + '|' + _normDemoTagihanPeriode(t.Periode));
        }
      });
      let created = 0;
      const createdBatchRows = [];
      perList.forEach((per) => {
        const normPer = _normDemoTagihanPeriode(per) || String(per);
        db.members.filter((m) => _matchBillBrDemo(m, writeBrBatch)).forEach((m) => {
          const dupKeyBatch = String(m.id_member || '').trim().toUpperCase() + '|' + normPer;
          if (seenKeysBatch.has(dupKeyBatch)) return;
          seenKeysBatch.add(dupKeyBatch);
          const rowCab = (m.cabang_id && String(m.cabang_id).trim()) ? String(m.cabang_id).trim() : (writeBrBatch !== 'ALL' ? writeBrBatch : 'ONS-01');
          const cut = calcCutBatch(m.id_member, katBatch, nomBatch, per, rowCab);
          const netto = Math.max(0, nomBatch - cut);
          const rowB = {
            ID: 'TGH-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
            cabang_id: rowCab,
            Periode: per,
            ID_Pasien: m.id_member,
            Nama_Pasien: m.nama_pasien,
            HP_Pasien: m.no_hp,
            Program: m.program_prb,
            Kategori: katBatch,
            Deskripsi: (d.deskripsi || 'Paket Home Care / Terapi Bulanan') + ' (' + per + ')',
            Nominal: nomBatch,
            Potongan: cut,
            Netto: netto,
            Terbayar: 0,
            Status: netto === 0 ? 'LUNAS' : 'BELUM_BAYAR',
            JatuhTempo: explicitJtBatch || (per + '-20'),
            TglTerbit: witaToday,
            Catatan: d.catatan || '',
            DibuatOleh: userNama
          };
          db.tagihan.unshift(rowB);
          createdBatchRows.push(rowB);
          created++;
        });
      });
      if (created > 0) db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { created, items: createdBatchRows };
    }
    if (action === 'billing.genForSelected') {
      const pasienIds = Array.isArray(d && d.pasien_ids) ? d.pasien_ids : [];
      if (!pasienIds.length) {
        const ePas = new Error('Pilih minimal satu pasien untuk diterbitkan tagihan.');
        ePas.statusCode = 400;
        throw ePas;
      }
      const periodes = Array.isArray(d.periodes) && d.periodes.length ? d.periodes : [d.periode || witaMonthNow];
      const uniqPer = [];
      const perSeenSelD = {};
      periodes.forEach((p) => {
        const pStr = String(p === undefined || p === null ? '' : p).trim();
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(pStr)) {
          const ePerS = new Error('Format periode tagihan wajib YYYY-MM (contoh: 2026-12): ' + pStr);
          ePerS.statusCode = 400;
          throw ePerS;
        }
        if (!perSeenSelD[pStr]) { perSeenSelD[pStr] = true; uniqPer.push(pStr); }
      });
      const hasJtSel = Boolean(d && d.jatuh_tempo !== undefined && d.jatuh_tempo !== null && (d.jatuh_tempo instanceof Date || String(d.jatuh_tempo).trim() !== ''));
      const explicitJtSel = hasJtSel ? _parseStrictDemoCalendarYmd(d.jatuh_tempo, 'jatuh_tempo') : '';
      const nominal = Number(d.nominal || 0);
      if (!Number.isFinite(nominal) || nominal <= 0) {
        const eNom = new Error('Nominal tagihan harus angka lebih besar dari 0.');
        eNom.statusCode = 400;
        throw eNom;
      }
      const memById = {};
      (db.members || []).forEach((m) => { memById[String(m.id_member || '').trim().toUpperCase()] = m; });
      const activeDiscounts = (db.potongan || []).filter((p) => String(p.Aktif || '').toUpperCase() === 'YA');
      const calcCut = (idPasien, kat, nom, perYmRaw, rowCab) => {
        let totCut = 0;
        const perYm = _normDemoTagihanPeriode(perYmRaw) || String(perYmRaw || '').trim().slice(0, 7);
        activeDiscounts.forEach((pot) => {
          if (rowCab && rowCab !== 'ALL') {
            const potCab = String(pot.cabang_id || 'ONS-01').trim() || 'ONS-01';
            if (potCab.toUpperCase() !== 'ALL' && potCab !== rowCab) return;
          }
          if (pot.ID_Pasien && String(pot.ID_Pasien) !== String(idPasien)) return;
          if (pot.Kategori && pot.Kategori !== 'SEMUA' && String(pot.Kategori) !== String(kat)) return;
          const dYm = _normDemoTagihanPeriode(pot.BerlakuDari);
          const sYm = _normDemoTagihanPeriode(pot.BerlakuSampai);
          if (dYm && perYm && perYm < dYm) return;
          if (sYm && perYm && perYm > sYm) return;
          const val = Number(pot.Nilai || 0);
          if (String(pot.TipeNilai || '').toUpperCase() === 'PERSEN') totCut += Math.round((nom * val) / 100);
          else totCut += val;
        });
        return Math.min(nom, totCut);
      };
      const uniqPas = [];
      const uniqPasSeen = new Set();
      pasienIds.forEach((p) => {
        const s = String(p || '').trim();
        const sKey = s.toUpperCase();
        if (!s || uniqPasSeen.has(sKey)) return;
        uniqPasSeen.add(sKey);
        uniqPas.push(s);
      });
      uniqPas.forEach((pid) => {
        const mChk = memById[String(pid || '').trim().toUpperCase()];
        if (mChk && role !== 'Pemilik' && !_matchBillBrDemo(mChk, cabang)) {
          const ePasBr = new Error('AKSES DITOLAK: Pasien ' + pid + ' terdaftar pada cabang lain.');
          ePasBr.statusCode = 403;
          throw ePasBr;
        }
      });
      const seenKeysSel = new Set();
      (db.tagihan || []).forEach((e) => {
        if (String(e.Status || '').toUpperCase() !== 'BATAL') {
          seenKeysSel.add(String(e.ID_Pasien || '').trim().toUpperCase() + '|' + _normDemoTagihanPeriode(e.Periode));
        }
      });
      const newRows = [];
      uniqPer.forEach((per) => {
        const normPerSelD = _normDemoTagihanPeriode(per) || String(per);
        uniqPas.forEach((pid) => {
          const m = memById[String(pid || '').trim().toUpperCase()] || { id_member: pid, nama_pasien: d.nama_fallback || 'Pasien Umum', no_hp: '', program_prb: 'UMUM' };
          const dupKeySel = String(m.id_member || '').trim().toUpperCase() + '|' + normPerSelD;
          if (seenKeysSel.has(dupKeySel)) return;
          seenKeysSel.add(dupKeySel);
          const kat = d.kategori || 'KREDIT_PASIEN';
          const rowCab = (m.cabang_id && String(m.cabang_id).trim()) ? String(m.cabang_id).trim() : cabang;
          const cut = calcCut(m.id_member, kat, nominal, normPerSelD, rowCab);
          const netto = Math.max(0, nominal - cut);
          const rowBill = {
            ID: 'TGH-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
            Periode: per, ID_Pasien: m.id_member, Nama_Pasien: m.nama_pasien, HP_Pasien: m.no_hp || '',
            Program: m.program_prb || 'UMUM', Kategori: kat,
            Deskripsi: (d.deskripsi || 'Tagihan Farmasi / Terapi') + ' (' + per + ')',
            Nominal: nominal, Potongan: cut, Netto: netto, Terbayar: 0,
            Status: netto === 0 ? 'LUNAS' : 'BELUM_BAYAR',
            JatuhTempo: explicitJtSel || (per + '-25'), TglTerbit: witaToday,
            Catatan: d.catatan || '', DibuatOleh: userNama,
            cabang_id: rowCab
          };
          newRows.push(rowBill);
          db.tagihan.unshift(rowBill);
        });
      });
      if (newRows.length > 0) db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { created: newRows.length, items: newRows };
    }
    if (action === 'billing.cancel') {
      const cancelId = String((d && (d.id || d.ID)) || '').trim();
      const targetCanBill = (db.tagihan || []).find((t) => String(t.ID || '') === cancelId) || null;
      if (targetCanBill && role !== 'Pemilik' && !_matchBillBrDemo(targetCanBill, cabang)) {
        const eBrCan = new Error('AKSES DITOLAK: Tagihan milik cabang lain.');
        eBrCan.statusCode = 403;
        throw eBrCan;
      }
      if (targetCanBill && String(targetCanBill.Status || '').toUpperCase() === 'BATAL') {
        const eAlreadyBat = new Error('Tagihan sudah berstatus BATAL dan tidak dapat dibatalkan ulang.');
        eAlreadyBat.statusCode = 409;
        throw eAlreadyBat;
      }
      const hasPendPay = (db.pembayaran || []).some((p) => String(p.ID_Tagihan) === cancelId && String(p.Status) === 'MENUNGGU_VERIFIKASI');
      if (hasPendPay) {
        const ePend = new Error('Tagihan memiliki bukti pembayaran MENUNGGU_VERIFIKASI. Tolak bukti pembayaran terlebih dahulu sebelum membatalkan tagihan.');
        ePend.statusCode = 409;
        throw ePend;
      }
      let hitCancel = 0;
      let beforeCanBill = null;
      let afterCanBill = null;
      (db.tagihan || []).forEach((t) => {
        if (String(t.ID) === cancelId && String(t.Status || '').toUpperCase() !== 'BATAL' && Number(t.Terbayar || 0) === 0) {
          beforeCanBill = Object.assign({}, t);
          t.Status = 'BATAL';
          t.Catatan = (t.Catatan ? t.Catatan + ' | ' : '') + 'Dibatalkan oleh ' + userNama + ': ' + ((d && d.alasan) || '-');
          afterCanBill = Object.assign({}, t);
          hitCancel++;
        }
      });
      if (!hitCancel) {
        const eC = new Error('Tagihan tidak ditemukan atau sudah memiliki pembayaran aktif sehingga tidak dapat dibatalkan.');
        eC.statusCode = 400;
        throw eC;
      }
      if (!Array.isArray(db.audit_log)) db.audit_log = [];
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role,
        cabang_id: (beforeCanBill && beforeCanBill.cabang_id) || cabang || 'ONS-01',
        aksi: 'BILLING_CANCEL', entitas: 'Tagihan', entitas_id: cancelId,
        diff_sebelum_json: JSON.stringify(beforeCanBill),
        diff_sesudah_json: JSON.stringify(afterCanBill)
      });
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { ok: true, id: cancelId, status: 'BATAL' };
    }
    if (action === 'billing.ubahNominal') {
      const cleanId = String((d && (d.id || d.ID)) || '').trim();
      if (!cleanId) {
        const eId = new Error('ID Tagihan wajib diisi.');
        eId.statusCode = 400;
        throw eId;
      }
      const nom = Number(d && (d.nominal !== undefined ? d.nominal : d.nominal_baru));
      if (!Number.isFinite(nom) || nom < 0) {
        const eNom = new Error('Nominal tidak valid.');
        eNom.statusCode = 400;
        throw eNom;
      }
      const targetNomRow = (db.tagihan || []).find((t) => String(t.ID || '') === cleanId) || null;
      if (!targetNomRow) {
        const eNF = new Error('Tagihan tidak ditemukan atau tidak dapat diubah.');
        eNF.statusCode = 404;
        throw eNF;
      }
      if (role !== 'Pemilik' && !_matchBillBrDemo(targetNomRow, cabang)) {
        const eBrNom = new Error('AKSES DITOLAK: Tagihan milik cabang lain.');
        eBrNom.statusCode = 403;
        throw eBrNom;
      }
      const curBillStNomD = String(targetNomRow.Status || '').trim().toUpperCase();
      if (curBillStNomD === 'BATAL' || curBillStNomD === 'MENUNGGU_VERIFIKASI') {
        const eStNom = new Error('Tagihan berstatus ' + curBillStNomD + ' tidak dapat diubah nominalnya.');
        eStNom.statusCode = 409;
        throw eStNom;
      }
      const tRow = targetNomRow;
      const activeDiscNomD = (db.potongan || []).filter((p) => String(p.Aktif || '').toUpperCase() === 'YA');
      const perYmNomD = _normDemoTagihanPeriode(tRow.Periode) || String(tRow.Periode || '').trim().slice(0, 7);
      const matchesPotNomD = (pot) => {
        const tCab = String(tRow.cabang_id || '').trim();
        if (tCab && tCab !== 'ALL') {
          const potCab = String(pot.cabang_id || 'ONS-01').trim() || 'ONS-01';
          if (potCab.toUpperCase() !== 'ALL' && potCab !== tCab) return false;
        }
        if (pot.ID_Pasien && String(pot.ID_Pasien) !== String(tRow.ID_Pasien)) return false;
        if (pot.Kategori && pot.Kategori !== 'SEMUA' && String(pot.Kategori) !== String(tRow.Kategori)) return false;
        const dYm = _normDemoTagihanPeriode(pot.BerlakuDari);
        const sYm = _normDemoTagihanPeriode(pot.BerlakuSampai);
        if (dYm && perYmNomD && perYmNomD < dYm) return false;
        if (sYm && perYmNomD && perYmNomD > sYm) return false;
        return true;
      };
      const hasPersenDiscD = activeDiscNomD.some((pot) => String(pot.TipeNilai || '').toUpperCase() === 'PERSEN' && matchesPotNomD(pot));
      let potBaruD = Number(tRow.Potongan || 0);
      if (hasPersenDiscD) {
        let totCutD = 0;
        activeDiscNomD.forEach((pot) => {
          if (!matchesPotNomD(pot)) return;
          const valP = Number(pot.Nilai || 0);
          if (String(pot.TipeNilai || '').toUpperCase() === 'PERSEN') totCutD += Math.round((nom * valP) / 100);
          else totCutD += valP;
        });
        potBaruD = Math.min(nom, totCutD);
      } else if (nom < potBaruD) {
        const ePotMin = new Error('Nominal baru (' + nom + ') tidak boleh lebih kecil dari potongan tetap yang sudah ada (' + potBaruD + ').');
        ePotMin.statusCode = 400;
        throw ePotMin;
      }
      const nettoBaru = Math.max(0, nom - potBaruD);
      const terbayar = Number(tRow.Terbayar || 0);
      if (nettoBaru < terbayar) {
        const eMin = new Error('Netto baru (' + nettoBaru + ') tidak boleh kurang dari nominal sudah terbayar (' + terbayar + ').');
        eMin.statusCode = 400;
        throw eMin;
      }
      const beforeNomBill = Object.assign({}, tRow);
      tRow.Nominal = nom;
      tRow.Potongan = potBaruD;
      tRow.Netto = nettoBaru;
      tRow.Status = terbayar >= nettoBaru ? 'LUNAS' : (terbayar > 0 ? 'SEBAGIAN' : 'BELUM_BAYAR');
      tRow.Catatan = (tRow.Catatan ? tRow.Catatan + ' | ' : '') + 'Nominal diubah oleh ' + userNama;
      if (!Array.isArray(db.audit_log)) db.audit_log = [];
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role,
        cabang_id: tRow.cabang_id || cabang || 'ONS-01',
        aksi: 'BILLING_UBAH_NOMINAL', entitas: 'Tagihan', entitas_id: cleanId,
        diff_sebelum_json: JSON.stringify(beforeNomBill),
        diff_sesudah_json: JSON.stringify(tRow)
      });
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { ok: true, id: cleanId, nominal: nom };
    }
    const _resolveDemoBillingMetodeAndAkun = (rawMetode, rawTargetAkun) => {
      const akRaw = String(rawTargetAkun || '').trim().toUpperCase();
      const metRaw = String(rawMetode || '').trim();
      const metUp = metRaw.toUpperCase();
      let targetAkun = '';
      if (akRaw) {
        targetAkun = (akRaw === 'TUNAI' || akRaw === 'CASH' || akRaw === 'KAS_TUNAI' || akRaw === 'KAS_LACI' || akRaw === 'KAS-01')
          ? 'KAS-01'
          : ((akRaw === 'TRANSFER' || akRaw === 'TRANSFER_BANK' || akRaw === 'BANK' || akRaw === 'BANK-01') ? 'BANK-01' : akRaw);
      } else if (metUp) {
        targetAkun = _resolveDemoCashAccountTag(metUp);
      } else {
        targetAkun = 'BANK-01';
      }
      let normMetode = metRaw;
      if (!normMetode) {
        normMetode = targetAkun === 'KAS-01' ? 'TUNAI' : (targetAkun === 'WALLET-01' ? 'QRIS' : 'TRANSFER_BANK');
      } else if (akRaw && targetAkun === 'KAS-01' && metUp === 'TRANSFER_BANK') {
        normMetode = 'TUNAI';
      } else if (akRaw && targetAkun === 'BANK-01' && metUp === 'TUNAI') {
        normMetode = 'TRANSFER_BANK';
      } else if (targetAkun === 'KAS-01' && (metUp === 'KAS-01' || metUp === 'KAS_KASIR' || metUp === 'KAS TUNAI' || metUp === 'KAS LACI')) {
        normMetode = 'TUNAI';
      }
      return { metode: normMetode, target_akun: targetAkun };
    };
    if (action === 'billing.submitProof') {
      const grup = 'GRP-' + Date.now().toString().slice(-6) + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
      const tIdsReq = Array.isArray(d.tagihan_ids) ? d.tagihan_ids.map(String) : [];
      const bills = db.tagihan
        .filter((t) => tIdsReq.includes(String(t.ID)) && t.Status !== 'BATAL' && t.Status !== 'LUNAS')
        .sort((a, b) => String(a.JatuhTempo || '').localeCompare(String(b.JatuhTempo || '')));
      if (!bills.length) throw new Error('Tagihan aktif yang belum lunas tidak ditemukan.');
      if (role !== 'Pemilik' && bills.some((b) => !_matchBillBrDemo(b, cabang))) {
        const eSubBr = new Error('AKSES DITOLAK: Tagihan milik cabang lain.');
        eSubBr.statusCode = 403;
        throw eSubBr;
      }
      const existingPendingDemo = (db.pembayaran || []).filter((p) => p.Status === 'MENUNGGU_VERIFIKASI' && tIdsReq.includes(String(p.ID_Tagihan)));
      if (existingPendingDemo.length) {
        const eDupPend = new Error('Sebagian tagihan sudah memiliki bukti pembayaran yang menunggu verifikasi (' + existingPendingDemo[0].GrupBayar + ').');
        eDupPend.statusCode = 409;
        throw eDupPend;
      }
      const totSisa = bills.reduce((s, b) => s + Math.max(0, Number(b.Netto || 0) - Number(b.Terbayar || 0)), 0);
      const nomPay = Number(d.nominal_bayar || 0);
      if (!isFinite(nomPay) || nomPay <= 0) throw new Error('Nominal pembayaran harus lebih dari Rp 0.');
      if (nomPay > totSisa) throw new Error('Nominal bayar (' + nomPay + ') melebihi sisa tagihan (' + totSisa + ').');
      const hasAnyBillCabSub = bills.some((b) => b && String(b.cabang_id || '').trim() !== '');
      const fallbackSubCab = (role === 'Pemilik' && d && d.cabang_id && d.cabang_id !== 'ALL' ? String(d.cabang_id) : '') || cabang || 'ONS-01';
      const resolveSubCab = (b) => {
        const raw = b && String(b.cabang_id || '').trim();
        return raw ? raw : (hasAnyBillCabSub ? 'ONS-01' : fallbackSubCab);
      };
      const billCabsSub = Array.from(new Set(bills.map(resolveSubCab)));
      const canAutoVerify = Boolean(d.langsung_verif && (role === 'Pemilik' || role === 'APJ'));
      if (canAutoVerify) {
        billCabsSub.forEach((cabLock) => {
          _assertDemoPeriodNotLocked(db, _witaMonthDemo(nowDt) || nowIso.slice(0, 7), cabLock);
        });
      }
      const buktiUrlSub = String((d && d.bukti_url) || '').trim();
      if (buktiUrlSub && !/^(?:https?:\/\/|demo:\/\/)/i.test(buktiUrlSub)) {
        const eBuktiUrl = new Error('URL bukti pembayaran harus diawali https://, http://, atau demo://.');
        eBuktiUrl.statusCode = 400;
        throw eBuktiUrl;
      }
      const subMetaDemo = _resolveDemoBillingMetodeAndAkun(d.metode, d.target_akun);
      const payRowsSub = [];
      let rem = nomPay;
      bills.forEach((b, idx) => {
        if (rem <= 0) return;
        const sisa = Math.max(0, Number(b.Netto || 0) - Number(b.Terbayar || 0));
        const alloc = idx === bills.length - 1 ? rem : Math.min(rem, sisa);
        if (alloc <= 0) return;
        rem -= alloc;
        const pRowSub = {
          ID: 'PAY-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
          cabang_id: resolveSubCab(b),
          GrupBayar: grup,
          ID_Tagihan: b.ID,
          NominalBayar: alloc,
          Metode: subMetaDemo.metode,
          BuktiURL: buktiUrlSub || 'demo://bukti-transfer',
          NoKwitansi: '',
          TglBayar: nowIso,
          Status: 'MENUNGGU_VERIFIKASI',
          Verifikator: '',
          Catatan: d.catatan || ''
        };
        payRowsSub.push(pRowSub);
        db.pembayaran.unshift(pRowSub);
        if (!canAutoVerify) b.Status = 'MENUNGGU_VERIFIKASI';
      });
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      if (canAutoVerify) return handleAction('billing.verifyPayment', { grup_bayar: grup, keputusan: 'TERIMA', metode: subMetaDemo.metode, target_akun: subMetaDemo.target_akun, cabang_id: billCabsSub[0] || d.cabang_id || '' }, tokenPayload);
      return { grup_bayar: grup, rows: payRowsSub, status: 'MENUNGGU_VERIFIKASI' };
    }
    if (action === 'billing.verifyPayment') {
      const pays = db.pembayaran.filter((p) => p.GrupBayar === d.grup_bayar);
      if (!pays.length) throw new Error('GrupBayar tidak ditemukan.');
      if (pays.some((p) => p.Status === 'TERVERIFIKASI') || pays.every((p) => p.Status === 'TERVERIFIKASI' || p.Status === 'DITOLAK')) {
        const firstDoneD = pays.find((p) => p.Status === 'TERVERIFIKASI' || p.Status === 'DITOLAK') || pays[0];
        const eGrupDone = new Error('GrupBayar ' + d.grup_bayar + ' sudah diproses (' + firstDoneD.Status + ').');
        eGrupDone.statusCode = 409;
        throw eGrupDone;
      }
      const matchedBillsVer = pays.map((p) => db.tagihan.find((t) => String(t.ID) === String(p.ID_Tagihan))).filter(Boolean);
      if (role !== 'Pemilik') {
        if (matchedBillsVer.some((t) => !_matchBillBrDemo(t, cabang)) || (!matchedBillsVer.length && pays.some((p) => !p.cabang_id || String(p.cabang_id).trim() !== cabang))) {
          const eVerBr = new Error('AKSES DITOLAK: Tagihan / pembayaran ini milik cabang lain.');
          eVerBr.statusCode = 403;
          throw eVerBr;
        }
      }
      const hasAnyExplicitCabVer = matchedBillsVer.some((t) => !!String(t.cabang_id || '').trim());
      const fallbackWriteVer = (((role === 'Pemilik' && d && d.cabang_id && d.cabang_id !== 'ALL') ? String(d.cabang_id).trim() : '') || cabang || 'ONS-01');
      const resolveBillCabVer = (t) => {
        const raw = t && String(t.cabang_id || '').trim();
        return raw ? raw : (hasAnyExplicitCabVer ? 'ONS-01' : fallbackWriteVer);
      };
      const billCabsVer = Array.from(new Set(matchedBillsVer.map(resolveBillCabVer)));
      if (!billCabsVer.length) {
        const payCabFallback = String((pays[0] && pays[0].cabang_id) || '').trim();
        billCabsVer.push(payCabFallback || fallbackWriteVer);
      }
      const billCab = billCabsVer[0];
      if (d.keputusan === 'TOLAK') {
        const tIdsTolak = pays.map((p) => p.ID_Tagihan);
        pays.forEach((p) => {
          p.Status = 'DITOLAK';
          p.Verifikator = userNama;
          p.TglVerifikasi = nowIso;
          p.Catatan = d.alasan || p.Catatan || 'Bukti transfer tidak valid';
        });
        const stillPendingByTagD = {};
        (db.pembayaran || []).forEach((p) => {
          if (p.GrupBayar !== d.grup_bayar && String(p.Status || '').toUpperCase() === 'MENUNGGU_VERIFIKASI' && p.ID_Tagihan) {
            stillPendingByTagD[String(p.ID_Tagihan)] = true;
          }
        });
        db.tagihan.forEach((t) => {
          if (tIdsTolak.includes(t.ID) && t.Status !== 'BATAL') {
            if (stillPendingByTagD[String(t.ID)]) {
              t.Status = 'MENUNGGU_VERIFIKASI';
            } else {
              t.Status = Number(t.Terbayar || 0) > 0 ? 'SEBAGIAN' : 'BELUM_BAYAR';
            }
          }
        });
        db.epoch = Number(db.epoch || 1) + 1;
        saveDb(db);
        return { grup_bayar: d.grup_bayar, keputusan: 'TOLAK', jurnal_entries: [] };
      }
      const activeBillByIdD = {};
      matchedBillsVer.forEach((t) => {
        if (t && t.Status !== 'BATAL') activeBillByIdD[String(t.ID)] = t;
      });
      const activePaysD = pays.filter((p) => !!activeBillByIdD[String(p.ID_Tagihan || '')]);
      if (!activePaysD.length) {
        const eNoActBill = new Error('Tidak ada tagihan aktif (non-BATAL) yang dapat diverifikasi pada grup pembayaran ini.');
        eNoActBill.statusCode = 400;
        throw eNoActBill;
      }
      const activeAllocMapD = {};
      activePaysD.forEach((p) => {
        const tIdD = String(p.ID_Tagihan || '');
        activeAllocMapD[tIdD] = (activeAllocMapD[tIdD] || 0) + Number(p.NominalBayar || 0);
      });
      Object.keys(activeBillByIdD).forEach((tIdD) => {
        const bChkD = activeBillByIdD[tIdD];
        const nextPaidD = Number(bChkD.Terbayar || 0) + Number(activeAllocMapD[tIdD] || 0);
        const nettoD = Number(bChkD.Netto || 0);
        if (nextPaidD > nettoD) {
          const eOverD = new Error('Total pembayaran untuk tagihan ' + tIdD + ' (' + nextPaidD + ') melebihi Netto (' + nettoD + ').');
          eOverD.statusCode = 409;
          throw eOverD;
        }
      });
      const activeCabsVer = [];
      const activeCabSeenVer = {};
      Object.keys(activeBillByIdD).forEach((tId) => {
        const c = resolveBillCabVer(activeBillByIdD[tId]);
        if (!activeCabSeenVer[c]) { activeCabSeenVer[c] = true; activeCabsVer.push(c); }
      });
      const perBillVer = _witaMonthDemo(nowDt) || nowIso.slice(0, 7);
      activeCabsVer.forEach((cabLock) => {
        _assertDemoPeriodNotLocked(db, perBillVer, cabLock);
      });
      db.kw_counter++;
      const kwYearWita = (witaToday || isoToday).slice(0, 4);
      const kw = 'KW-' + kwYearWita + '-' + String(db.kw_counter).padStart(6, '0');
      let totalGrup = 0;
      const allocByBranchDemo = {};
      const verMetaDemo = _resolveDemoBillingMetodeAndAkun(
        (d.metode !== undefined && d.metode !== '') ? d.metode : activePaysD[0].Metode,
        d.target_akun
      );
      pays.forEach((p) => {
        const b = activeBillByIdD[String(p.ID_Tagihan || '')] || null;
        if (!b) {
          p.Status = 'DITOLAK';
          p.NoKwitansi = '';
          p.Verifikator = userNama;
          p.TglVerifikasi = nowIso;
          p.Catatan = (p.Catatan ? p.Catatan + ' | ' : '') + 'Tagihan dibatalkan atau tidak ditemukan saat verifikasi grup';
          return;
        }
        p.Status = 'TERVERIFIKASI';
        p.NoKwitansi = kw;
        if ((d.metode !== undefined && d.metode !== '') || (d.target_akun !== undefined && d.target_akun !== '')) {
          p.Metode = verMetaDemo.metode;
        }
        p.Verifikator = userNama;
        p.TglVerifikasi = nowIso;
        const nomPay = Number(p.NominalBayar || 0);
        totalGrup += nomPay;
        const bCab = resolveBillCabVer(b);
        allocByBranchDemo[bCab] = (allocByBranchDemo[bCab] || 0) + nomPay;
        b.Terbayar = Number(b.Terbayar || 0) + nomPay;
        b.Status = b.Terbayar >= Number(b.Netto || 0) ? 'LUNAS' : (b.Terbayar > 0 ? 'SEBAGIAN' : 'BELUM_BAYAR');
      });
      const createdJournalsBillDemo = [];
      if (totalGrup > 0) {
        const jBranchesDemo = Object.keys(allocByBranchDemo);
        const metVerDemo = verMetaDemo.metode || 'TRANSFER_BANK';
        const akVerDemo = verMetaDemo.target_akun || _resolveDemoCashAccountTag(metVerDemo);
        jBranchesDemo.forEach((jCab, jIdx) => {
          const jNom = Number(allocByBranchDemo[jCab] || 0);
          if (jBranchesDemo.length > 1 && jNom <= 0) return;
          const jBillRow = {
            id_jurnal: _nextDemoJrnId(jIdx), tanggal: nowIso, cabang_id: jCab,
            jenis_trx: 'MASUK_PIUTANG_TAGIHAN', kategori: 'Pembayaran Tagihan (' + kw + ')',
            nominal: jNom, metode: metVerDemo, referensi_id: kw + ' [AKUN:' + akVerDemo + ']',
            periode_bulan: perBillVer, status_lock: 'TERBUKA', user_id: userId
          };
          db.jurnal_keuangan.push(jBillRow);
          createdJournalsBillDemo.push(jBillRow);
        });
      }
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { no_kwitansi: kw, sig: btoa(kw).slice(0, 12).toUpperCase(), keputusan: 'TERIMA', total_bayar: totalGrup, jurnal_entries: createdJournalsBillDemo };
    }
    if (action === 'kwitansi.verify') {
      const qId = String((d && d.id) || '').trim();
      const qSig = String((d && d.sig) || '').trim().toUpperCase();
      if (!qId || !qSig) return { valid: false, no_kwitansi: qId, alasan: 'Parameter nomor kwitansi dan signature QR dibutuhkan.' };
      const expSig = btoa(qId).slice(0, 12).toUpperCase();
      if (qSig !== expSig) return { valid: false, no_kwitansi: qId, alasan: 'Tanda tangan digital QR tidak cocok (Dokumen tidak sah / dimodifikasi).' };
      const pays = db.pembayaran.filter((p) => p.NoKwitansi === qId && p.Status === 'TERVERIFIKASI');
      if (!pays.length) return { valid: false, no_kwitansi: qId, alasan: 'Kwitansi tidak ditemukan atau belum lunas.' };
      return { valid: true, no_kwitansi: qId, total_terbayar: pays.reduce((s, x) => s + x.NominalBayar, 0), tgl_verifikasi: pays[0].TglVerifikasi, verifikator: pays[0].Verifikator, metode: pays[0].Metode };
    }
    if (action === 'reminder.preview') {
      const reqRemCab = (role !== 'Pemilik')
        ? String((tokenPayload && tokenPayload.branch) || cabang || 'ONS-01').trim()
        : String((d && d.cabang_id) || (tokenPayload && tokenPayload.branch) || '').trim();
      const scope = String(d.scope || 'ALL').toUpperCase();
      const rawHMinus = (d && d.h_minus !== undefined && d.h_minus !== null && d.h_minus !== '') ? Number(d.h_minus) : 3;
      if (!Number.isFinite(rawHMinus) || rawHMinus < 0 || rawHMinus > 3650) {
        const eHm = new Error('Parameter h_minus wajib berupa angka valid >= 0.');
        eHm.statusCode = 400;
        throw eHm;
      }
      const hMinus = Math.floor(rawHMinus);
      const todayMs = nowDt.getTime();
      const targetDue = _addDaysWitaDemo(hMinus, todayMs);
      const prbDue = _addDaysWitaDemo(1, todayMs);
      const cands = [];
      if (scope === 'ALL' || scope === 'TAGIHAN') {
        (db.tagihan || []).filter((t) => (t.Status === 'BELUM_BAYAR' || t.Status === 'SEBAGIAN') && _matchBillBrDemo(t, reqRemCab)).forEach((t) => {
          const jt = _normDemoDatePreview(t.JatuhTempo);
          if (!jt || jt > targetDue) return;
          const jenis = jt === isoToday ? 'H0' : (jt <= targetDue && jt > isoToday ? 'H-3' : (jt < isoToday ? 'TERLAMBAT' : 'JATUH_TEMPO'));
          const sisa = Math.max(0, Number(t.Netto || 0) - Number(t.Terbayar || 0));
          cands.push({
            KategoriReminder: 'TAGIHAN', EventType: 'REMINDER_TAGIHAN', cabang_id: String(t.cabang_id || 'ONS-01').trim() || 'ONS-01', RefId: t.ID,
            ID_Tagihan: t.ID, ID_Pasien: t.ID_Pasien, Nama_Pasien: t.Nama_Pasien, HP_Pasien: t.HP_Pasien,
            JatuhTempo: jt, Jenis: jenis, SisaTagihan: sisa,
            PesanPreview: 'Halo ' + t.Nama_Pasien + ', pengingat tagihan ' + (t.Deskripsi || t.ID) + ' sebesar Rp ' + sisa.toLocaleString('id-ID') + '.'
          });
        });
      }
      if (scope === 'ALL' || scope === 'PIUTANG') {
        (db.piutang_pelanggan || []).forEach((pt) => {
          if (!_matchBillBrDemo(pt, reqRemCab)) return;
          const st = String(pt.status_piutang || '').toUpperCase();
          const sisa = Math.max(0, Number(pt.sisa_piutang || 0));
          if (st === 'LUNAS' || sisa <= 0) return;
          const jt = _normDemoDatePreview(pt.tgl_jatuh_tempo);
          if (!jt || jt > targetDue) return;
          const jenis = jt === isoToday ? 'H0' : (jt < isoToday ? 'TERLAMBAT' : 'H-3');
          const ptCab = String(pt.cabang_id || 'ONS-01').trim() || 'ONS-01';
          const custNameLow = String(pt.nama_pelanggan || '').trim().toLowerCase();
          const mbr = (db.members || []).find((m) => {
            if (!_matchBillBrDemo(m, reqRemCab)) return false;
            const mCab = String(m.cabang_id || 'ONS-01').trim() || 'ONS-01';
            if (mCab !== ptCab) return false;
            return (pt.id_member && m.id_member === pt.id_member) || (custNameLow && String(m.nama_pasien || '').trim().toLowerCase() === custNameLow);
          });
          const hp = String(pt.no_wa || (mbr && mbr.no_hp) || '').trim();
          const inv = pt.no_invoice || pt.id_piutang;
          cands.push({
            KategoriReminder: 'PIUTANG', EventType: 'REMINDER_PIUTANG', cabang_id: String(pt.cabang_id || 'ONS-01').trim() || 'ONS-01', RefId: pt.id_piutang,
            ID_Tagihan: 'PTG:' + pt.id_piutang, NoInvoice: inv, ID_Pasien: pt.id_member || '-',
            Nama_Pasien: pt.nama_pelanggan || 'Pelanggan', HP_Pasien: hp, JatuhTempo: jt, Jenis: jenis, SisaTagihan: sisa,
            PesanPreview: 'Yth. ' + (pt.nama_pelanggan || 'Pelanggan') + ', pengingat piutang Apotek ONS Farma nota ' + inv + ' sebesar Rp ' + sisa.toLocaleString('id-ID') + ' (Jatuh Tempo: ' + jt + ').'
          });
        });
      }
      if (scope === 'ALL' || scope === 'PRB') {
        (db.members || []).forEach((m) => {
          if (!_matchBillBrDemo(m, reqRemCab)) return;
          const remDate = _normDemoDatePreview(m.tgl_reminder_berikut || m.tgl_habis_obat);
          if (!remDate || remDate > prbDue) return;
          const jenis = remDate <= isoToday ? 'PRB_H0' : 'PRB_H1';
          cands.push({
            KategoriReminder: 'PRB', EventType: 'REMINDER_PRB', cabang_id: String(m.cabang_id || 'ONS-01').trim() || 'ONS-01', RefId: m.id_member,
            ID_Tagihan: 'PRB:' + m.id_member, ID_Pasien: m.id_member, Nama_Pasien: m.nama_pasien || 'Pasien PRB',
            HP_Pasien: String(m.no_hp || m.no_wa || '').trim(), JatuhTempo: remDate, Jenis: jenis, SisaTagihan: 0,
            PesanPreview: 'Halo ' + (m.nama_pasien || 'Pasien') + ', jadwal kontrol & tebus ulang obat rutin PRB jatuh pada ' + remDate + '.'
          });
        });
      }
      return { candidates: cands };
    }
    if (action === 'reminder.run') {
      const prevArgs = (!d.cabang_id && _demoRouterBranch)
        ? Object.assign({}, d, { cabang_id: _demoRouterBranch })
        : d;
      const prev = handleAction('reminder.preview', prevArgs, tokenPayload);
      let skippedNoPhone = 0;
      const validList = (prev.candidates || []).filter((c) => {
        const digits = String(c.HP_Pasien || '').replace(/[^0-9]/g, '');
        if (digits.length >= 8) return true;
        skippedNoPhone++;
        return false;
      });
      if (!Array.isArray(db.reminder_log)) db.reminder_log = [];
      const sentToday = {};
      db.reminder_log.forEach((r) => {
        const tStr = String(r.TglKirim || '').trim();
        let rWita = '';
        if (tStr.indexOf('T') !== -1) {
          rWita = _witaYmdDemo(tStr) || '';
        } else if (/^\d{4}-\d{2}-\d{2}/.test(tStr)) {
          rWita = tStr.slice(0, 10);
        }
        if (rWita === witaToday && r.ID_Tagihan) {
          sentToday[String(r.ID_Tagihan) + '|' + String(r.Jenis || '')] = true;
        }
      });
      const logs = [];
      let skippedDup = 0;
      validList.forEach((c) => {
        const k = String(c.ID_Tagihan) + '|' + String(c.Jenis || '');
        if (sentToday[k]) { skippedDup++; return; }
        sentToday[k] = true;
        const cCab = String(c.cabang_id || 'ONS-01').trim() || 'ONS-01';
        if (Array.isArray(db.antrian_notif)) {
          db.antrian_notif.unshift({
            id_antrian: 'NTF-' + Date.now() + '-' + logs.length, cabang_id: cCab, kanal: 'WA', tujuan: c.HP_Pasien, no_hp: c.HP_Pasien,
            nama_penerima: c.Nama_Pasien, subjek: c.EventType, judul_event: c.EventType, pesan: c.PesanPreview, event: c.EventType,
            ref_id: c.RefId || c.ID_Tagihan, status: 'ANTRI', percobaan: 0, created_at: nowIso, dibuat_pada: nowIso
          });
        }
        logs.push({
          ID: 'REM-' + Date.now().toString().slice(-5) + '-' + logs.length,
          cabang_id: cCab,
          ID_Tagihan: c.ID_Tagihan, ID_Pasien: c.ID_Pasien, HP_Pasien: c.HP_Pasien,
          Kanal: 'WHATSAPP', Jenis: c.Jenis, Pesan: c.PesanPreview, StatusKirim: 'DIANTRIKAN', TglKirim: nowIso
        });
      });
      if (logs.length) {
        db.reminder_log.unshift(...logs);
        db.epoch = Number(db.epoch || 1) + 1;
        saveDb(db);
      }
      return { queued: logs.length, skipped_duplicate: skippedDup, skipped_no_phone: skippedNoPhone, logs };
    }

    // --- MODUL DOC ENGINE (/gas-doc-engine) ---
    if (action === 'doc.templates') return { items: (db.de_templat || []).filter((t) => String(t.Aktif || 'YA').toUpperCase() === 'YA') };
    if (action === 'doc.scanTemplate') {
      const scanFid = String((d && d.file_id) || '').trim();
      if (!scanFid) {
        const eFidReq = new Error('File ID Google Docs/Sheets/Slides templat wajib diisi.');
        eFidReq.statusCode = 400;
        throw eFidReq;
      }
      if (d && d.save_template && role !== 'Pemilik') {
        const eSaveDeny = new Error('AKSES DITOLAK: Menyimpan atau mengubah templat DocEngine hanya diizinkan untuk Pemilik.');
        eSaveDeny.statusCode = 403;
        throw eSaveDeny;
      }
      const matchingTpls = (db.de_templat || []).filter((t) => String(t.FileIdTemplate || '').trim() === scanFid);
      const activeRegTpl = matchingTpls.some((t) => String(t.Aktif || 'YA').toUpperCase() === 'YA');
      const isOwnerReactivateDemo = Boolean(role === 'Pemilik' && d && d.save_template);
      if (matchingTpls.length && !activeRegTpl && !isOwnerReactivateDemo) {
        const eTplInact = new Error('Templat Drive (' + scanFid + ') berstatus non-aktif.');
        eTplInact.statusCode = 403;
        throw eTplInact;
      }
      if (role !== 'Pemilik' && !activeRegTpl) {
        const eScanDeny = new Error('AKSES DITOLAK: Memindai file Drive baru hanya diizinkan untuk Pemilik.');
        eScanDeny.statusCode = 403;
        throw eScanDeny;
      }
      const scanRes = { placeholders: ['NOMOR_SURAT', 'TANGGAL|tanggal', 'NAMA_PBF', 'TOTAL_NILAI|rupiah', 'TERBILANG|terbilang', 'NAMA_APJ', 'NO_SIPA'], blocks: ['ITEM_PESANAN'] };
      if (d && d.save_template && scanFid) {
        if (!Array.isArray(db.de_templat)) db.de_templat = [];
        const cleanSlug = String(d.nama || scanFid).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20) || 'TPL_SCAN';
        const suppliedKode = (d.kode !== undefined && d.kode !== null && String(d.kode).trim() !== '')
          ? String(d.kode).trim().toUpperCase()
          : '';
        const kodeTpl = suppliedKode || ('SCAN_' + cleanSlug);
        const rawJ = String(d.jenis_file || 'DOCS').toUpperCase();
        const jenisFile = rawJ.includes('SHEET') ? 'SHEETS' : (rawJ.includes('SLIDE') ? 'SLIDES' : 'DOCS');
        const blkJsonDemo = JSON.stringify(scanRes.blocks || []);
        const byFid = db.de_templat.find((t) => String(t.FileIdTemplate || '').trim() === scanFid);
        let tplObj = null;
        if (byFid) {
          const targetKodeUp = String(byFid.Kode || '').trim().toUpperCase();
          const nextKode = suppliedKode || (!byFid.Kode ? kodeTpl : '');
          if (nextKode && nextKode !== targetKodeUp) {
            const clash = db.de_templat.some((t) => {
              const sameId = byFid.ID && t.ID && String(t.ID) === String(byFid.ID);
              const sameFile = String(t.FileIdTemplate || '').trim() === scanFid;
              return !sameId && !sameFile && String(t.Kode || '').trim().toUpperCase() === nextKode;
            });
            if (clash) {
              const eCol = new Error('Kode templat "' + nextKode + '" sudah digunakan oleh templat lain.');
              eCol.statusCode = 409;
              throw eCol;
            }
          }
          tplObj = byFid;
          tplObj.Nama = d.nama || tplObj.Nama;
          tplObj.JenisFile = jenisFile;
          tplObj.FileIdTemplate = scanFid;
          tplObj.PlaceholderJson = JSON.stringify(scanRes.placeholders);
          tplObj.BlocksJson = blkJsonDemo;
          tplObj.Aktif = 'YA';
          tplObj.Diperbarui = nowIso;
          if (nextKode) tplObj.Kode = nextKode;
        } else {
          const byKodes = db.de_templat.filter((t) => String(t.Kode || '').trim().toUpperCase() === kodeTpl);
          if (byKodes.length) {
            const boundOther = byKodes.find((t) => {
              const existFid = String(t.FileIdTemplate || '').trim();
              return Boolean(existFid && existFid !== scanFid);
            });
            if (boundOther) {
              const eHijack = new Error('Kode templat "' + kodeTpl + '" sudah terikat ke file Drive lain (' + String(boundOther.FileIdTemplate).trim() + ').');
              eHijack.statusCode = 409;
              throw eHijack;
            }
            tplObj = byKodes[0];
            tplObj.Nama = d.nama || tplObj.Nama;
            tplObj.JenisFile = jenisFile;
            tplObj.FileIdTemplate = scanFid;
            tplObj.PlaceholderJson = JSON.stringify(scanRes.placeholders);
            tplObj.BlocksJson = blkJsonDemo;
            tplObj.Aktif = 'YA';
            tplObj.Diperbarui = nowIso;
          } else {
            tplObj = { ID: 'TPL-' + Date.now().toString().slice(-5), Kode: kodeTpl, Nama: d.nama || ('Templat Scan (' + scanFid.slice(0, 8) + ')'), Kategori: d.kategori || 'UMUM', JenisFile: jenisFile, FileIdTemplate: scanFid, PlaceholderJson: JSON.stringify(scanRes.placeholders), BlocksJson: blkJsonDemo, ButuhTtdPejabat: 'YA', Aktif: 'YA', Diperbarui: nowIso };
            db.de_templat.push(tplObj);
          }
        }
        db.epoch = Number(db.epoch || 1) + 1;
        saveDb(db);
        scanRes.template = tplObj;
      }
      return scanRes;
    }
    if (action === 'doc.list') {
      const lim = Number((d && d.limit) || 100);
      return { items: (db.de_dokumen || []).filter(matchListBranch).slice(0, lim).map((doc) => _maskDemoDocForRole(doc, role)) };
    }
    if (action === 'doc.pejabatList') return { items: (db.de_pejabat || []).map((p) => Object.assign({}, p)) };
    if (action === 'doc.createDraft') {
      const kodeTemplat = String((d && d.kode_templat) || '').trim();
      if (!kodeTemplat) {
        const eTpl = new Error('Kode templat wajib dipilih.');
        eTpl.statusCode = 400;
        throw eTpl;
      }
      const tplDoc = (db.de_templat || []).find((t) => String(t.Kode || '').trim() === kodeTemplat);
      if (!tplDoc) {
        const eTplNf = new Error('Templat tidak ditemukan: ' + kodeTemplat);
        eTplNf.statusCode = 404;
        throw eTplNf;
      }
      if (String(tplDoc.Aktif || 'YA').toUpperCase() !== 'YA') {
        const eTplOff = new Error('Templat ' + kodeTemplat + ' berstatus non-aktif.');
        eTplOff.statusCode = 403;
        throw eTplOff;
      }
      const hasTopNomorDoc = d && d.nomor_surat !== undefined && d.nomor_surat !== null && String(d.nomor_surat).trim() !== '';
      const hasDataNomorDoc = Boolean(d && d.data && typeof d.data === 'object' && d.data.NOMOR_SURAT !== undefined && d.data.NOMOR_SURAT !== null && String(d.data.NOMOR_SURAT).trim() !== '');
      let no;
      if (hasTopNomorDoc) {
        no = String(d.nomor_surat).trim();
      } else if (hasDataNomorDoc) {
        no = String(d.data.NOMOR_SURAT).trim();
      } else {
        const yrWitaDoc = Number(witaToday.slice(0, 4));
        const blnWitaDoc = witaToday.slice(5, 7);
        if (!db.doc_counters_by_key || typeof db.doc_counters_by_key !== 'object') db.doc_counters_by_key = {};
        const docCntKey = `${kodeTemplat}_${yrWitaDoc}`;
        const nextDocCnt = (Number(db.doc_counters_by_key[docCntKey]) || 0) + 1;
        db.doc_counters_by_key[docCntKey] = nextDocCnt;
        no = kodeTemplat.slice(0, 3) + '/' + String(nextDocCnt).padStart(4, '0') + '/ONS/' + blnWitaDoc + '/' + yrWitaDoc;
      }
      const needsSignDoc = String(tplDoc.ButuhTtdPejabat || 'YA').toUpperCase() === 'YA';
      const autoVerifCode = needsSignDoc ? '' : ('ONS' + Math.random().toString(36).slice(2) + 'AUTO').slice(0, 20).toUpperCase();
      const dataObjDoc = Object.assign({ TANGGAL: isoToday }, (d && d.data && typeof d.data === 'object' ? d.data : {}), { NOMOR_SURAT: no });
      const docObj = {
        ID: 'DOC-' + Date.now().toString().slice(-5),
        cabang_id: cabang,
        ID_Templat: tplDoc.ID || 'TPL',
        KodeTemplat: tplDoc.Kode || kodeTemplat,
        NomorSurat: no,
        Judul: d.judul || (tplDoc.Nama + ' - ' + no),
        DataJson: JSON.stringify(dataObjDoc),
        Status: needsSignDoc ? 'MENUNGGU_TTD' : 'TERBIT',
        KodeVerifikasi: autoVerifCode,
        Pembuat: userNama,
        PenandaTangan: needsSignDoc ? '' : (userNama + ' (Otomatis)'),
        TglTerbit: needsSignDoc ? '' : nowIso,
        Catatan: d.catatan || ''
      };
      db.de_dokumen.unshift(docObj);
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { item: _maskDemoDocForRole(docObj, role) };
    }
    if (action === 'doc.signAndIssue') {
      if (role !== 'Pemilik' && role !== 'APJ') {
        const errRoleDoc = new Error('AKSES DITOLAK: Peran ' + role + ' tidak berhak menandatangani dan menerbitkan dokumen resmi.');
        errRoleDoc.statusCode = 403;
        throw errRoleDoc;
      }
      const pinDocReq = String((d && d.pin) || '').trim();
      if (!d || !d.id_dokumen || !pinDocReq) {
        const errDocInput = new Error('ID Dokumen dan PIN 6 digit Pejabat wajib diisi.');
        errDocInput.statusCode = 400;
        throw errDocInput;
      }
      const spvDoc = (role === 'Pemilik')
        ? _verifyDemoSupPin(db, pinDocReq, d && d.username, userId, cabang)
        : _verifyDemoSupPin(db, pinDocReq, d && d.username, userId, cabang, { selfOnly: true });
      if (!spvDoc) {
        const errPinDoc = new Error(role === 'Pemilik' ? 'PIN Pejabat salah (Demo PIN: 123456).' : 'PIN yang dimasukkan salah atau tidak sesuai dengan akun Anda.');
        errPinDoc.statusCode = 403;
        throw errPinDoc;
      }
      const docObj = db.de_dokumen.find((x) => x.ID === d.id_dokumen);
      if (!docObj) {
        const errNotFound = new Error('Dokumen tidak ditemukan.');
        errNotFound.statusCode = 404;
        throw errNotFound;
      }
      const docCabSign = String(docObj.cabang_id || 'ONS-01').trim() || 'ONS-01';
      if (role !== 'Pemilik' && docCabSign !== cabang) {
        const errDocBr = new Error('AKSES DITOLAK: Dokumen milik cabang lain (' + docCabSign + ').');
        errDocBr.statusCode = 403;
        throw errDocBr;
      }
      if (String(docObj.Status || '').toUpperCase() === 'TERBIT') {
        const eTerbit = new Error('Dokumen ini sudah berstatus TERBIT dan tidak dapat ditandatangani ulang.');
        eTerbit.statusCode = 409;
        throw eTerbit;
      }
      docObj.Status = 'TERBIT';
      docObj.NomorSurat = String(docObj.NomorSurat != null ? docObj.NomorSurat : '');
      docObj.KodeVerifikasi = ('ONS' + Math.random().toString(36).slice(2) + '98A7F').slice(0, 20).toUpperCase();
      docObj.PenandaTangan = (spvDoc.nama_lengkap || userNama) + ' (' + (spvDoc.no_sipa || spvDoc.role || tokenPayload.sipa || role) + ')';
      docObj.TglTerbit = nowIso;
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { ok: true, status: 'TERBIT', kode_verifikasi: docObj.KodeVerifikasi, nomor_surat: docObj.NomorSurat, penanda_tangan: docObj.PenandaTangan };
    }
    if (action === 'doc.verify') {
      const found = db.de_dokumen.find((x) => String(x.KodeVerifikasi || '').toUpperCase() === String(d.kode || '').toUpperCase() && x.Status === 'TERBIT');
      if (!found) return { valid: false, kode: d.kode, alasan: 'Kode verifikasi surat tidak ditemukan di arsip TERBIT.' };
      return { valid: true, kode: found.KodeVerifikasi, nomor_surat: String(found.NomorSurat != null ? found.NomorSurat : ''), judul: found.Judul, penanda_tangan: found.PenandaTangan, tgl_terbit: found.TglTerbit };
    }

    // --- SETTINGS, AUDIT & MIGRASI ---
    if (action === 'settings.getSecretsMasked') return { secrets: db.secrets };
    if (action === 'settings.saveSecret') {
      const DEMO_SECRET_ALLOWLIST = [
        'FONNTE_TOKEN',
        'SATUSEHAT_CLIENT_ID',
        'SATUSEHAT_CLIENT_SECRET',
        'SATUSEHAT_ORG_ID',
        'WA_OWNER_TARGET',
        'ADMIN_EMAIL',
        'QRIS_MERCHANT_NMID',
        'DE_VERIFY_URL_BASE'
      ];
      const secKey = String((d && d.key) || '');
      if (DEMO_SECRET_ALLOWLIST.indexOf(secKey) === -1) {
        const eSecForb = new Error('Key "' + secKey + '" tidak masuk allowlist atau dilindungi oleh sistem.');
        eSecForb.statusCode = 403;
        throw eSecForb;
      }
      const s = (d && d.clear === true) ? '' : String(d.value == null ? '' : d.value).trim();
      if (!db._secrets_raw || typeof db._secrets_raw !== 'object') db._secrets_raw = {};
      if (!s) {
        delete db._secrets_raw[secKey];
      } else {
        db._secrets_raw[secKey] = s;
      }
      db.secrets[secKey] = !s ? '' : (s.length <= 8 ? '••••••' : (s.slice(0, 4) + '••••••' + s.slice(-3)));
      if (secKey === 'QRIS_MERCHANT_NMID') {
        const syncProfileQris = (profTarget) => {
          if (!profTarget || typeof profTarget !== 'object') return;
          profTarget.qris_nmid = s;
          const cfgObj = _parseDemoProfileCfg(profTarget.config_json);
          if (s) {
            cfgObj.qris_nmid = s;
          } else {
            delete cfgObj.qris_nmid;
          }
          profTarget.config_json = Object.keys(cfgObj).length ? JSON.stringify(cfgObj) : '';
          profTarget.updated_at = nowIso;
        };
        if (!db.profil_usaha || typeof db.profil_usaha !== 'object') {
          db.profil_usaha = defaultProfilUsaha();
        }
        syncProfileQris(db.profil_usaha);
        if (db.store_profile && typeof db.store_profile === 'object') {
          syncProfileQris(db.store_profile);
        } else {
          db.store_profile = Object.assign({}, db.profil_usaha);
        }
        if (db.profil_usaha_branches && typeof db.profil_usaha_branches === 'object') {
          Object.keys(db.profil_usaha_branches).forEach((bKey) => {
            syncProfileQris(db.profil_usaha_branches[bKey]);
          });
        }
      }
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      const secRes = { ok: true, key: secKey, masked: db.secrets[secKey] };
      if (secKey === 'QRIS_MERCHANT_NMID') secRes.qris_nmid = s;
      return secRes;
    }
    if (action === 'audit.list') {
      const reqCabAud = (role !== 'Pemilik') ? (cabang || 'ONS-01') : String((d && d.cabang_id) || '');
      const isNonSupvAud = role !== 'Pemilik' && role !== 'APJ';
      const redactDiffAud = (rawJson) => {
        if (!isNonSupvAud || !rawJson) return rawJson;
        try {
          const obj = JSON.parse(String(rawJson));
          if (!obj || typeof obj !== 'object') return rawJson;
          const sensitiveAuditReDemo = /^(?:hpp|hpp_|harga_beli|modal_awal|sistem_|selisih_kas|total_hpp|estimasi_margin|netto|gross_margin|nilai_selisih_rp|nilai_retur|potongan_hutang|estimasi_total|refund_kas|nominal_kas_dikembalikan|reversed_cash|total_nilai|total_bruto|netto_hutang|sisa_hutang|diskon_pbf|ppn_masukan|cashback|biaya_lainnya|estimasi_nilai_hpp|total_hpp_nilai|nilai_hpp|(?:dibayar|sisa|nominal|aktual_tunai|kas_masuk|kas_keluar)$)/i;
          const stripKeys = (target) => {
            if (!target || typeof target !== 'object') return;
            if (Array.isArray(target)) { target.forEach(stripKeys); return; }
            Object.keys(target).forEach((k) => {
              if (sensitiveAuditReDemo.test(k)) {
                target[k] = '[TERBATAS]';
              } else if (typeof target[k] === 'object' && target[k] !== null) {
                stripKeys(target[k]);
              } else if (typeof target[k] === 'string') {
                const sTrim = target[k].trim();
                if (sTrim && (sTrim[0] === '{' || sTrim[0] === '[')) {
                  try {
                    const nested = JSON.parse(sTrim);
                    if (nested && typeof nested === 'object') {
                      stripKeys(nested);
                      target[k] = JSON.stringify(nested);
                    }
                  } catch (_) {}
                }
              }
            });
          };
          stripKeys(obj);
          return JSON.stringify(obj);
        } catch (_) {
          return '{}';
        }
      };
      const itemsAud = (db.audit_log || [])
        .filter((r) => !reqCabAud || reqCabAud === 'ALL' || !r.cabang_id || String(r.cabang_id) === reqCabAud)
        .slice(0, Number((d && d.limit) || 100))
        .map((r) => Object.assign({}, r, {
          diff_sebelum_json: redactDiffAud(r.diff_sebelum_json),
          diff_sesudah_json: redactDiffAud(r.diff_sesudah_json)
        }));
      return { items: itemsAud };
    }
    if (action === 'audit.getChecklist') {
      const audReadBr = (role !== 'Pemilik') ? cabang : String((d && d.cabang_id) || sessBranchRaw || _demoDefBranch());
      return _getDemoAuditChecklistState(db, audReadBr);
    }
    if (action === 'audit.saveChecklist') {
      const defBrAud = _demoDefBranch();
      const audWriteBr = (role === 'Pemilik' && d && d.cabang_id && String(d.cabang_id).toUpperCase() !== 'ALL')
        ? String(d.cabang_id).trim()
        : ((cabang && String(cabang).toUpperCase() !== 'ALL') ? cabang : defBrAud);
      const cur = _getDemoAuditChecklistState(db, audWriteBr);
      const effAuditPerms = _resolveDemoEffectivePerms(db, role, userId, tokenPayload);
      const canEditMeta = role === 'Pemilik' || role === 'APJ' || effAuditPerms.indexOf('settings:audit') !== -1 || effAuditPerms.indexOf('*') !== -1;
      const itemsIn = Array.isArray(d.items) ? d.items : (cur.items || []);
      const cleanItems = itemsIn.map((it, idx) => {
        const oldIt = (cur.items && cur.items[idx]) || {};
        const pjRole = String((it && it.pj_role) || oldIt.pj_role || 'APJ');
        return {
          id: String((it && it.id) || oldIt.id || ('AUDC-' + (idx + 1))),
          label: canEditMeta ? String((it && it.label) || oldIt.label || '').trim() : String(oldIt.label || (it && it.label) || '').trim(),
          checked: !!(it && it.checked),
          pj_role: pjRole,
          pj_nama: canEditMeta ? String((it && it.pj_nama) || (pjRole === 'Kasir' ? (d.kasir_nama || cur.kasir_nama) : (d.apj_nama || cur.apj_nama))).trim() : String(oldIt.pj_nama || ''),
          keterangan: String((it && it.keterangan) !== undefined ? it.keterangan : (oldIt.keterangan || '')).trim()
        };
      }).filter((x) => !!x.label);

      const apjUid = String(d.apj_user_id || cur.apj_user_id || 'USR-002').trim();
      const kasirUid = String(d.kasir_user_id || cur.kasir_user_id || 'USR-003').trim();
      const apjNama = canEditMeta && d.apj_nama !== undefined ? (String(d.apj_nama).trim() || cur.apj_nama) : cur.apj_nama;
      const apjSipa = canEditMeta && d.apj_sipa !== undefined ? (String(d.apj_sipa).trim() || cur.apj_sipa) : cur.apj_sipa;
      const kasirNama = canEditMeta && d.kasir_nama !== undefined ? (String(d.kasir_nama).trim() || cur.kasir_nama) : cur.kasir_nama;

      const nextAudState = {
        cabang_id: audWriteBr,
        apj_user_id: apjUid,
        apj_nama: apjNama,
        apj_sipa: apjSipa,
        kasir_user_id: kasirUid,
        kasir_nama: kasirNama,
        catatan_audit: String(d.catatan_audit !== undefined ? d.catatan_audit : (cur.catatan_audit || '')).trim(),
        updated_at: nowIso,
        updated_by: userNama || userId,
        items: cleanItems
      };
      if (audWriteBr === defBrAud) {
        db.audit_system = nextAudState;
      } else {
        if (!db.audit_system_branches || typeof db.audit_system_branches !== 'object') db.audit_system_branches = {};
        db.audit_system_branches[audWriteBr] = nextAudState;
      }

      if (role === 'Pemilik' && d.sync_staff_accounts !== false) {
        const apjAcc = db.users.find((u) => u.id_user === apjUid) || db.users.find((u) => u.role === 'APJ');
        if (apjAcc && apjNama) {
          apjAcc.nama_lengkap = apjNama;
          if (apjSipa) apjAcc.no_sipa = apjSipa;
          const pej1 = (db.de_pejabat || []).find((p) => p.ID === 'PEJ-01' || p.UserId === apjAcc.id_user);
          if (pej1) {
            pej1.Nama = apjNama;
            if (apjSipa) pej1.NoSIPA = apjSipa;
          }
        }
        const kasirAcc = db.users.find((u) => u.id_user === kasirUid) || db.users.find((u) => u.role === 'Kasir');
        if (kasirAcc && kasirNama) {
          kasirAcc.nama_lengkap = kasirNama;
        }
      }

      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: audWriteBr,
        aksi: 'AUDIT_CHECKLIST_UPDATED', entitas: 'SYSTEM_AUDIT', entitas_id: audWriteBr,
        diff_sebelum_json: JSON.stringify({ apj_nama: cur.apj_nama, kasir_nama: cur.kasir_nama }),
        diff_sesudah_json: JSON.stringify({ apj_nama: apjNama, kasir_nama: kasirNama, checked: cleanItems.filter((x) => x.checked).length + '/' + cleanItems.length })
      });
      db.epoch++;
      saveDb(db);
      const auditRes = { ok: true, audit_system: nextAudState };
      if (role === 'Pemilik' || role === 'APJ') {
        auditRes.staff_directory = (db.users || []).map((u) => ({
          id_user: u.id_user, username: u.username, nama_lengkap: u.nama_lengkap, role: u.role, cabang_id: u.cabang_id, no_sipa: u.no_sipa,
          no_hp: String(u.no_hp || '').trim(), jabatan: String(u.jabatan || '').trim(), custom_role: String(u.custom_role || '').trim(),
          is_buyer_po: u.is_buyer_po === true || /^(YA|TRUE|1)$/i.test(String(u.is_buyer_po || '').trim()),
          jadwal_delegated: u.jadwal_delegated === true || /^(YA|TRUE|1)$/i.test(String(u.jadwal_delegated || '').trim()),
          status_aktif: u.status_aktif
        }));
      } else if (effAuditPerms.indexOf('users') !== -1 || effAuditPerms.indexOf('users:jadwal') !== -1 || effAuditPerms.indexOf('*') !== -1) {
        auditRes.staff_directory = (db.users || [])
          .filter((u) => !u.cabang_id || String(u.cabang_id) === cabang)
          .map((u) => ({
            id_user: u.id_user,
            nama_lengkap: u.nama_lengkap,
            role: u.role,
            cabang_id: u.cabang_id || cabang,
            jabatan: String(u.jabatan || '').trim(),
            custom_role: String(u.custom_role || '').trim(),
            jadwal_delegated: u.jadwal_delegated === true || /^(YA|TRUE|1)$/i.test(String(u.jadwal_delegated || '').trim()),
            status_aktif: u.status_aktif || 'AKTIF'
          }));
      }
      return auditRes;
    }
    if (action === 'backup.driveSnapshot') return { ok: true, file_name: 'ONS_Farma_Backup_' + isoToday + '.json', file_url: '#' };
    if (action === 'migrasi.preview' || action === 'migrasi.run') {
      const DEMO_ALLOWED_MIGRATION_TARGETS = [
        'MASTER_OBAT', 'STOK_BATCH', 'SUPPLIER_PBF', 'MEMBER_PRB_KRONIS',
        'SURAT_PESANAN', 'PEMBELIAN_PBF', 'MUTASI_STOK'
      ];
      const MIG_TARGET_DB_KEY = {
        MASTER_OBAT: { dbKey: 'master_obat', keyCol: 'id_obat', hasBranchCol: false },
        STOK_BATCH: { dbKey: 'stok_batch', keyCol: 'id_batch', hasBranchCol: true },
        SUPPLIER_PBF: { dbKey: 'supplier_pbf', keyCol: 'id_pbf', hasBranchCol: false },
        MEMBER_PRB_KRONIS: { dbKey: 'members', keyCol: 'id_member', hasBranchCol: true },
        SURAT_PESANAN: { dbKey: 'surat_pesanan', keyCol: 'id_sp', hasBranchCol: true },
        PEMBELIAN_PBF: { dbKey: 'faktur_pbf', keyCol: 'id_beli', hasBranchCol: true },
        MUTASI_STOK: { dbKey: 'mutasi_stok', keyCol: 'id_mutasi', hasBranchCol: true }
      };
      const _normMigPhone = (raw) => {
        let s = String(raw == null ? '' : raw).replace(/[^0-9+]/g, '');
        if (!s) return '';
        if (s.indexOf('+62') === 0) s = s.slice(1);
        if (s.indexOf('08') === 0) s = '62' + s.slice(1);
        if (s.indexOf('8') === 0 && s.length >= 9) s = '62' + s;
        return s;
      };
      const _normMigDriveThumb = (url) => {
        const s = String(url || '').trim();
        const m = s.match(/\/file\/d\/([A-Za-z0-9_-]+)/) || s.match(/[?&]id=([A-Za-z0-9_-]+)/);
        if (m && m[1]) return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w400';
        return s;
      };
      const _isMigNonEmpty = (v) => v !== '' && v !== null && v !== undefined && (typeof v !== 'string' || v.trim() !== '');
      const defBrMig = _demoDefBranch();
      const reqTargetCabMig = (d && d.cabang_id && String(d.cabang_id).trim() && String(d.cabang_id).trim().toUpperCase() !== 'ALL')
        ? String(d.cabang_id).trim()
        : ((role !== 'Pemilik' && cabang && String(cabang).toUpperCase() !== 'ALL') ? String(cabang).trim() : defBrMig);
      const _normMigRow = (meta, row) => {
        const out = Object.assign({}, row);
        if (out.no_hp) out.no_hp = _normMigPhone(out.no_hp);
        if (out.kontak_wa) out.kontak_wa = _normMigPhone(out.kontak_wa);
        if (out.email_pbf) out.email_pbf = String(out.email_pbf).trim().toLowerCase();
        if (out.foto_faktur_url) out.foto_faktur_url = _normMigDriveThumb(out.foto_faktur_url);
        if (out.golongan_bpom !== undefined && out.golongan_bpom !== null && String(out.golongan_bpom).trim() !== '') {
          out.golongan_bpom = String(out.golongan_bpom).trim().toUpperCase();
        }
        if (out.status_aktif !== undefined && out.status_aktif !== null && String(out.status_aktif).trim() !== '') {
          out.status_aktif = String(out.status_aktif).trim().toUpperCase();
        }
        if (meta.hasBranchCol && (!out.cabang_id || String(out.cabang_id).trim() === '')) {
          out._migDefaultCab = reqTargetCabMig;
        }
        return out;
      };
      const sheetMap = (d && d.sheet_map && typeof d.sheet_map === 'object' && !Array.isArray(d.sheet_map))
        ? d.sheet_map
        : { MASTER_OBAT: 'MASTER_OBAT', STOK_BATCH: 'STOK_BATCH', MEMBER_PRB_KRONIS: 'MEMBER_PRB_KRONIS' };
      const targetSheets = Object.keys(sheetMap);
      targetSheets.forEach((tSh) => {
        if (DEMO_ALLOWED_MIGRATION_TARGETS.indexOf(tSh) === -1) {
          const eMig = new Error('Sheet target "' + tSh + '" tidak diizinkan untuk migrasi. Sheet sistem & kredensial dilindungi.');
          eMig.statusCode = 403;
          throw eMig;
        }
      });
      const rawLimitMig = Number(d && d.batch_limit);
      const limitRowsMig = (Number.isFinite(rawLimitMig) && rawLimitMig > 0) ? Math.floor(rawLimitMig) : 2500;
      const rawOffsetMig = Number((d && d.offset) || 0);
      const offsetMig = (Number.isFinite(rawOffsetMig) && rawOffsetMig > 0) ? Math.floor(rawOffsetMig) : 0;
      const srcPayloads = (d && d.source_data && typeof d.source_data === 'object') ? d.source_data : null;
      const isDryRun = action === 'migrasi.preview';
      const summary = [];
      const runResults = [];
      const checkpoints = [];
      const warningsMig = [];
      let maxTotalRowsMig = 0;
      let maxSliceLenMig = 0;
      let anyHasMoreMig = false;
      targetSheets.forEach((tSh) => {
        const meta = MIG_TARGET_DB_KEY[tSh];
        const srcName = String(sheetMap[tSh] || tSh);
        if (!Array.isArray(db[meta.dbKey])) db[meta.dbKey] = [];
        const targetArr = db[meta.dbKey];
        const existingMap = {};
        targetArr.forEach((r) => {
          const kv = String((r && r[meta.keyCol]) || '').trim();
          if (kv) existingMap[kv] = r;
        });
        const rawSrcRows = (srcPayloads && Array.isArray(srcPayloads[srcName]))
          ? srcPayloads[srcName]
          : (srcPayloads && Array.isArray(srcPayloads[tSh]) ? srcPayloads[tSh] : null);
        if (rawSrcRows) {
          const deduped = [];
          const idxByK = {};
          let skipped = 0;
          let dupCount = 0;
          rawSrcRows.forEach((rawRow) => {
            if (!rawRow || typeof rawRow !== 'object') { skipped++; return; }
            const row = _normMigRow(meta, rawRow);
            const kVal = String(row[meta.keyCol] || '').trim();
            if (!kVal) { skipped++; return; }
            if (Object.prototype.hasOwnProperty.call(idxByK, kVal)) {
              dupCount++;
              const base = Object.assign({}, deduped[idxByK[kVal]]);
              Object.keys(row).forEach((rk) => {
                const rv = row[rk];
                if (_isMigNonEmpty(rv)) base[rk] = rv;
              });
              deduped[idxByK[kVal]] = base;
            } else {
              idxByK[kVal] = deduped.length;
              deduped.push(row);
            }
          });
          const uniqueTotal = deduped.length;
          if (uniqueTotal > maxTotalRowsMig) maxTotalRowsMig = uniqueTotal;
          const rowsToApply = isDryRun ? deduped : deduped.slice(offsetMig, offsetMig + limitRowsMig);
          if (!isDryRun && rowsToApply.length > maxSliceLenMig) maxSliceLenMig = rowsToApply.length;
          const nextOffsetSheet = isDryRun ? uniqueTotal : (offsetMig + rowsToApply.length);
          const sheetHasMore = !isDryRun && nextOffsetSheet < uniqueTotal;
          if (sheetHasMore) {
            anyHasMoreMig = true;
            warningsMig.push('Sheet ' + srcName + ' memiliki ' + uniqueTotal + ' baris unik dari ' + rawSrcRows.length + ' baris sumber (batch offset ' + offsetMig + ', limit ' + limitRowsMig + '). Lanjutkan dengan offset=' + nextOffsetSheet + '.');
          }
          let insCnt = 0;
          let updCnt = 0;
          rowsToApply.forEach((row) => {
            const kVal = String(row[meta.keyCol] || '').trim();
            const migDefCab = row._migDefaultCab;
            if (existingMap[kVal]) {
              updCnt++;
              if (!isDryRun) {
                const targetRow = existingMap[kVal];
                Object.keys(row).forEach((rk) => {
                  if (rk === '_migDefaultCab') return;
                  const rv = row[rk];
                  if (_isMigNonEmpty(rv)) {
                    targetRow[rk] = rv;
                  }
                });
                if (meta.hasBranchCol && (!targetRow.cabang_id || String(targetRow.cabang_id).trim() === '')) {
                  targetRow.cabang_id = migDefCab || reqTargetCabMig;
                }
              }
            } else {
              insCnt++;
              if (!isDryRun) {
                const insRow = Object.assign({}, row);
                delete insRow._migDefaultCab;
                if (meta.hasBranchCol && (!insRow.cabang_id || String(insRow.cabang_id).trim() === '')) {
                  insRow.cabang_id = migDefCab || reqTargetCabMig;
                }
                targetArr.push(insRow);
                existingMap[kVal] = insRow;
              }
            }
          });
          summary.push({
            target_sheet: tSh, source_sheet: srcName,
            total_sumber: rawSrcRows.length, akan_ditambah: insCnt, akan_diperbarui: updCnt,
            duplikat_sumber_dibersihkan: dupCount, dilewati: skipped
          });
          runResults.push({
            target_sheet: tSh, total_sumber: rawSrcRows.length, total_rows: uniqueTotal,
            offset: offsetMig, next_offset: nextOffsetSheet, has_more: sheetHasMore, terpotong: sheetHasMore,
            inserted: insCnt, updated: updCnt, duplikat_sumber_dibersihkan: offsetMig === 0 ? dupCount : 0
          });
          checkpoints.push({ target_sheet: tSh, status: 'COMMITTED', inserted: insCnt, updated: updCnt, next_offset: nextOffsetSheet });
        } else {
          const totalDbRows = targetArr.length;
          if (totalDbRows > maxTotalRowsMig) maxTotalRowsMig = totalDbRows;
          const sliceLenDb = isDryRun ? totalDbRows : Math.max(0, Math.min(totalDbRows - offsetMig, limitRowsMig));
          if (!isDryRun && sliceLenDb > maxSliceLenMig) maxSliceLenMig = sliceLenDb;
          const nextOffsetDb = isDryRun ? totalDbRows : (offsetMig + sliceLenDb);
          const hasMoreDb = !isDryRun && nextOffsetDb < totalDbRows;
          if (hasMoreDb) {
            anyHasMoreMig = true;
            warningsMig.push('Sheet ' + srcName + ' memiliki ' + totalDbRows + ' baris unik (batch offset ' + offsetMig + ', limit ' + limitRowsMig + '). Lanjutkan dengan offset=' + nextOffsetDb + '.');
          }
          summary.push({
            target_sheet: tSh, source_sheet: srcName,
            total_sumber: totalDbRows, akan_ditambah: 0, akan_diperbarui: totalDbRows,
            duplikat_sumber_dibersihkan: 0, dilewati: 0
          });
          runResults.push({
            target_sheet: tSh, total_sumber: totalDbRows, total_rows: totalDbRows,
            offset: offsetMig, next_offset: nextOffsetDb, has_more: hasMoreDb, terpotong: hasMoreDb,
            inserted: 0, updated: sliceLenDb, duplikat_sumber_dibersihkan: 0
          });
          checkpoints.push({ target_sheet: tSh, status: 'COMMITTED', inserted: 0, updated: sliceLenDb, next_offset: nextOffsetDb });
        }
      });
      if (isDryRun) {
        return {
          source_name: 'Database_Apotek_Demo (' + ((d && d.source_id) || 'LOCAL_DB') + ')',
          source_sheets: targetSheets,
          dry_run_summary: summary
        };
      }
      if (runResults.some((r) => r.target_sheet === 'STOK_BATCH')) {
        const idsByBranchMig = {};
        (db.stok_batch || []).forEach((b) => {
          if (!b || !b.id_obat) return;
          const rawCabB = String(b.cabang_id || '').trim();
          const bId = (rawCabB && rawCabB.toUpperCase() !== 'ALL') ? rawCabB : reqTargetCabMig;
          if (!idsByBranchMig[bId]) idsByBranchMig[bId] = new Set();
          idsByBranchMig[bId].add(String(b.id_obat));
        });
        Object.keys(idsByBranchMig).forEach((bId) => {
          const oidListBr = Array.from(idsByBranchMig[bId]);
          if (oidListBr.length) _syncDemoMasterStockAndEd(db, oidListBr, bId);
        });
      }
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      const nextOffsetMig = offsetMig + maxSliceLenMig;
      return {
        ok: true,
        offset: offsetMig,
        total_rows: maxTotalRowsMig,
        next_offset: nextOffsetMig,
        has_more: anyHasMoreMig,
        terpotong: anyHasMoreMig,
        results: runResults,
        checkpoints,
        warnings: warningsMig
      };
    }

    if (action === 'finance.summary') {
      const defBrFinD = _demoDefBranch();
      const reqCabFinD = (role === 'Pemilik' && d && d.cabang_id) ? String(d.cabang_id).trim() : cabang;
      const perFilterD = d && d.periode ? String(d.periode).trim() : '';
      const filteredJrn = (db.jurnal_keuangan || []).filter((j) => {
        if (reqCabFinD && reqCabFinD.toUpperCase() !== 'ALL') {
          const jCab = String(j.cabang_id || defBrFinD).trim() || defBrFinD;
          if (jCab !== reqCabFinD) return false;
        }
        if (perFilterD && String(j.periode_bulan || '') !== perFilterD) return false;
        return true;
      });
      let totalMasukD = 0;
      let totalKeluarD = 0;
      filteredJrn.forEach((j) => {
        const jt = String(j.jenis_trx || '').toUpperCase();
        if (jt === 'MASUK_TRANSFER_KAS' || jt === 'KELUAR_TRANSFER_KAS') return;
        if (jt.indexOf('PENYESUAIAN_STOK') !== -1 || String(j.referensi_id || '').indexOf('[AKUN:NON_KAS_STOK]') !== -1) return;
        const nom = Number(j.nominal || 0);
        if (!Number.isFinite(nom)) return;
        if (jt.indexOf('MASUK') !== -1) totalMasukD += nom;
        else totalKeluarD += nom;
      });
      return {
        total_masuk: totalMasukD,
        total_keluar: totalKeluarD,
        saldo_bersih: totalMasukD - totalKeluarD,
        jurnal: filteredJrn.slice(-100)
      };
    }

    if (action === 'pengadaan.fakturList') {
      const itemsFak = (db.faktur_pbf || []).filter(matchListBranch).map((r) => maskRow(r, role, 'PEMBELIAN_PBF'));
      return { items: itemsFak };
    }

    if (action === 'system.drainQueue') {
      const qList = Array.isArray(db.antrian_notif) ? db.antrian_notif : [];
      let processedD = 0;
      let sentD = 0;
      qList.forEach((q) => {
        if (!q || typeof q !== 'object') return;
        const st = String(q.status || '').toUpperCase();
        if (st === 'ANTRI' || st === 'ANTRIAN' || st === 'PENDING') {
          processedD++;
          q.status = 'TERKIRIM';
          q.percobaan = Number(q.percobaan || 0) + 1;
          q.sent_at = nowIso;
          q.dikirim_pada = nowIso;
          q.processed_at = nowIso;
          sentD++;
        }
      });
      if (processedD > 0) {
        db.epoch = Number(db.epoch || 1) + 1;
        saveDb(db);
      }
      return { ok: true, drained: processedD, processed: processedD, sent: sentD, terkirim: sentD, gagal: 0, mode: 'DEMO', cache_drained: 0, cache_sent: 0 };
    }

    // --- MODUL v11.0 (RETUR POS PIN, KARTU STOK, E-RX APJ, OMNICHANNEL, WA CRM & THERMAL STRUK) ---
    if (action === 'pos.details' || action === 'pos.detail') {
      const detCand = (db.penjualan || []).filter((p) => (d.no_invoice && p.no_invoice === d.no_invoice) || (d.id_transaksi && p.id_transaksi === d.id_transaksi));
      const reqDetCabD = (role !== 'Pemilik') ? cabang : ((d && d.cabang_id && String(d.cabang_id).toUpperCase() !== 'ALL') ? String(d.cabang_id).trim() : '');
      const detBrMatch = reqDetCabD ? detCand.filter((p) => (String(p.cabang_id || 'ONS-01').trim() || 'ONS-01') === reqDetCabD) : detCand;
      const trx = detBrMatch[0] || ((!d || !d.cabang_id || String(d.cabang_id).toUpperCase() === 'ALL' || role !== 'Pemilik') ? detCand[0] : null);
      if (!trx) throw new Error('Transaksi POS tidak ditemukan.');
      if (role !== 'Pemilik' && (String(trx.cabang_id || 'ONS-01').trim() || 'ONS-01') !== cabang) {
        throw new Error('AKSES DITOLAK: Transaksi POS milik cabang lain.');
      }
      const items = (db.detail_penjualan || []).filter((dt) => dt.id_transaksi === trx.id_transaksi).map((dt) => {
        const o = db.master_obat.find((x) => x.id_obat === dt.id_obat) || {};
        return Object.assign(maskRow(dt, role), { nama_dagang: o.nama_dagang || dt.id_obat, golongan_bpom: o.golongan_bpom || '' });
      });
      const demoSigDet = trx.no_invoice ? ('DEMOSIG_' + String(trx.no_invoice).slice(-6)) : '';
      return { penjualan: Object.assign(maskRow(trx, role), { struk_sig: demoSigDet }), items, struk_sig: demoSigDet };
    }
    if (action === 'pos.voidReturn') {
      const spvVoid = _verifyDemoSupPin(db, d && (d.pin_override || d.supervisor_pin), d && d.supervisor_username, userId, cabang);
      if (!spvVoid) throw new Error('PIN Otorisasi Retur/Void salah (Demo PIN: 123456).');
      const voidCand = (db.penjualan || []).filter((p) => (d.no_invoice && p.no_invoice === d.no_invoice) || (d.id_transaksi && p.id_transaksi === d.id_transaksi));
      const reqVoidCabD = (role !== 'Pemilik') ? cabang : ((d && d.cabang_id && String(d.cabang_id).toUpperCase() !== 'ALL') ? String(d.cabang_id).trim() : '');
      const voidBrMatch = reqVoidCabD ? voidCand.filter((p) => (String(p.cabang_id || 'ONS-01').trim() || 'ONS-01') === reqVoidCabD) : voidCand;
      const trx = voidBrMatch[0] || ((!d || !d.cabang_id || String(d.cabang_id).toUpperCase() === 'ALL' || role !== 'Pemilik') ? voidCand[0] : null);
      if (!trx) throw new Error('Transaksi tidak ditemukan.');
      const trxCabVoid = String(trx.cabang_id || 'ONS-01').trim() || 'ONS-01';
      if (role !== 'Pemilik' && trxCabVoid !== String(cabang)) {
        throw new Error('Transaksi milik cabang lain.');
      }
      if (String(trx.status_trx || '').toUpperCase() === 'RETUR') throw new Error('Transaksi sudah berstatus RETUR penuh.');
      const dets = (db.detail_penjualan || []).filter((dt) => dt.id_transaksi === trx.id_transaksi);
      if (!dets.length) throw new Error('Detail item transaksi tidak ditemukan.');

      const hasReturItemsArr = Array.isArray(d.retur_items);
      if (hasReturItemsArr && d.retur_items.length > 0) {
        d.retur_items.forEach((it) => {
          const rqChk = Number(it && it.qty);
          if (!it || typeof it !== 'object' || !Number.isFinite(rqChk) || rqChk <= 0 || Math.floor(rqChk) !== rqChk) {
            const eRetQ = new Error('Setiap item retur harus memiliki qty bilangan bulat valid (> 0).');
            eRetQ.statusCode = 400;
            throw eRetQ;
          }
        });
      }
      const reqList = hasReturItemsArr ? d.retur_items : [];
      const reqByDet = {};
      if (reqList.length) {
        reqList.forEach((it) => {
          const reqQty = Number(it.qty || 0);
          if (it.id_detail) {
            const dt = dets.find((x) => String(x.id_detail) === String(it.id_detail));
            if (!dt) throw new Error('Item retur tidak ditemukan pada nota ' + trx.no_invoice);
            reqByDet[dt.id_detail] = (reqByDet[dt.id_detail] || 0) + reqQty;
            return;
          }
          const matchedDets = dets.filter((x) => (it.id_batch && String(x.id_batch) === String(it.id_batch)) || (!it.id_batch && it.id_obat && String(x.id_obat) === String(it.id_obat)));
          if (!matchedDets.length) throw new Error('Item retur tidak ditemukan pada nota ' + trx.no_invoice);
          let remAlloc = reqQty;
          for (let i = 0; i < matchedDets.length && remAlloc > 0; i++) {
            const dt = matchedDets[i];
            const cap = Math.max(0, Number(dt.qty || 0) - Number(dt.qty_retur || 0) - Number(reqByDet[dt.id_detail] || 0));
            if (cap > 0) {
              const take = Math.min(cap, remAlloc);
              reqByDet[dt.id_detail] = (reqByDet[dt.id_detail] || 0) + take;
              remAlloc -= take;
            }
          }
          if (remAlloc > 0) {
            const lastId = matchedDets[matchedDets.length - 1].id_detail;
            reqByDet[lastId] = (reqByDet[lastId] || 0) + remAlloc;
          }
        });
      } else {
        dets.forEach((dt) => {
          const rem = Math.max(0, Number(dt.qty || 0) - Number(dt.qty_retur || 0));
          if (rem > 0) reqByDet[dt.id_detail] = rem;
        });
      }

      let activeLineSubBefore = 0, origFullLineSubDemo = 0, origGrossSubAllDemo = 0, origItemDiscAllDemo = 0, origTotalHppAllDemo = 0;
      let retLineSubSum = 0, retGrossSubSum = 0, activeItemDiscBefore = 0, retItemDiscSum = 0, totalHppRestored = 0, totalQtyRun = 0, totalRemAfter = 0;
      let hadPrevReturnDemo = String(trx.status_trx || '').toUpperCase() === 'RETUR_SEBAGIAN';
      dets.forEach((dt) => {
        const origQ = Math.max(1, Number(dt.qty || 0));
        const prevR = Math.max(0, Number(dt.qty_retur || 0));
        if (prevR > 0) hadPrevReturnDemo = true;
        const availR = Math.max(0, origQ - prevR);
        const addR = Math.max(0, Number(reqByDet[dt.id_detail] || 0));
        if (addR > availR) throw new Error('Qty retur melebihi sisa aktif (maks ' + availR + ').');
        const grossLine = Math.max(0, origQ * Number(dt.harga_jual || 0));
        const itemDiscLine = Math.max(0, Number(dt.diskon_item || 0));
        const lineSub = Math.max(0, Number(dt.subtotal_item !== undefined && dt.subtotal_item !== '' ? dt.subtotal_item : (grossLine - itemDiscLine)));
        origFullLineSubDemo += lineSub;
        origGrossSubAllDemo += grossLine > 0 ? grossLine : (lineSub + itemDiscLine);
        origItemDiscAllDemo += itemDiscLine;
        origTotalHppAllDemo += origQ * Math.max(0, _firstDemoPresentNum([dt.hpp_unit, dt.hpp_per_unit], 0));
        activeLineSubBefore += lineSub * (availR / origQ);
        retLineSubSum += lineSub * (addR / origQ);
        retGrossSubSum += grossLine * (addR / origQ);
        activeItemDiscBefore += itemDiscLine * (availR / origQ);
        retItemDiscSum += itemDiscLine * (addR / origQ);
        totalHppRestored += addR * Math.max(0, _firstDemoPresentNum([dt.hpp_unit, dt.hpp_per_unit], 0));
        totalQtyRun += addR;
        totalRemAfter += Math.max(0, availR - addR);
      });
      if (totalQtyRun <= 0) throw new Error('Pilih minimal 1 item & qty untuk diretur.');
      const voidLockCab = trxCabVoid;
      _assertDemoPeriodNotLocked(db, witaMonthNow, voidLockCab);
      const origTrxPer = _extractDemoPeriodeFromTanggal(trx.tanggal);
      if (origTrxPer && origTrxPer !== witaMonthNow) {
        _assertDemoPeriodNotLocked(db, origTrxPer, voidLockCab, 'Periode transaksi asli ' + origTrxPer + ' sudah TERKUNCI (Lock Period).');
      }

      const isFull = totalRemAfter <= 0;
      const isCompletingPartialDemo = Boolean(isFull && hadPrevReturnDemo);
      const nextStatus = isFull ? 'RETUR' : 'RETUR_SEBAGIAN';
      const oldGrand = Math.max(0, Number(trx.grand_total || 0));
      const oldSub = Math.max(0, Number(trx.subtotal || oldGrand));
      const oldHpp = Math.max(0, Number(trx.total_hpp || 0));
      const origSplitBeforeRet = String(trx.detail_split || '');
      const preSnapDemo = (trx._pre_retur_snap && typeof trx._pre_retur_snap === 'object') ? trx._pre_retur_snap : null;
      const oldPajakPpnDPre = Math.max(0, Number(trx.pajak_ppn || 0));
      const oldServisDPre = Math.max(0, Number(trx.biaya_servis || 0));
      const oldEmbDPre = Math.max(0, Number(trx.biaya_embalase || 0));
      const oldOngkirDPre = Math.max(0, Number(trx.ongkos_kirim || 0));
      const oldLainDPre = Math.max(0, Number(trx.biaya_lainnya || 0));
      const oldBulatDPre = Number(trx.pembulatan || 0);
      if (!isFull && !hadPrevReturnDemo && !preSnapDemo) {
        trx._pre_retur_snap = {
          grand_total: oldGrand,
          subtotal: oldSub,
          diskon_total: Math.max(0, Number(trx.diskon_total || 0)),
          total_hpp: oldHpp,
          pajak_ppn: oldPajakPpnDPre,
          biaya_servis: oldServisDPre,
          biaya_embalase: oldEmbDPre,
          ongkos_kirim: oldOngkirDPre,
          biaya_lainnya: oldLainDPre,
          pembulatan: oldBulatDPre,
          poin_didapat: Math.max(0, Number(trx.poin_didapat || 0)),
          poin_dipakai: Math.max(0, Number(trx.poin_dipakai || 0)),
          estimasi_margin: (trx.estimasi_margin !== undefined && trx.estimasi_margin !== '') ? Number(trx.estimasi_margin) : null,
          detail_split: origSplitBeforeRet,
          tunai_diterima: Number(trx.tunai_diterima || 0),
          kembalian: Number(trx.kembalian || 0)
        };
      }
      const prevRemFracDemo = (isCompletingPartialDemo && origFullLineSubDemo > 0 && activeLineSubBefore > 0)
        ? Math.min(1, activeLineSubBefore / origFullLineSubDemo)
        : 1;
      const totalQtyBeforeDemo = totalRemAfter + totalQtyRun;
      const remainingLineSubAfterDemo = Math.max(0, activeLineSubBefore - retLineSubSum);
      const qtyRatioDemo = totalQtyBeforeDemo > 0 ? Math.min(1, Math.max(0, totalQtyRun / totalQtyBeforeDemo)) : 0;
      const retRatio = activeLineSubBefore > 0 ? Math.min(1, Math.max(0, retLineSubSum / activeLineSubBefore)) : (isFull ? 1 : qtyRatioDemo);
      const feeRetRatioDemo = isFull
        ? 1
        : ((activeLineSubBefore > 0 && remainingLineSubAfterDemo > 0.01) ? retRatio : Math.min(0.999999, Math.max(0, qtyRatioDemo)));
      const remFeesProjDemo = Math.round(oldPajakPpnDPre * (1 - feeRetRatioDemo))
        + Math.round(oldServisDPre * (1 - feeRetRatioDemo))
        + Math.round(oldEmbDPre * (1 - feeRetRatioDemo))
        + Math.round(oldOngkirDPre * (1 - feeRetRatioDemo))
        + Math.round(oldLainDPre * (1 - feeRetRatioDemo));
      const refundGross = isFull
        ? oldGrand
        : ((activeLineSubBefore > 0 && remainingLineSubAfterDemo <= 0.01)
          ? Math.min(oldGrand, Math.max(0, oldGrand - remFeesProjDemo))
          : Math.min(oldGrand, Math.max(0, Math.round(oldGrand * retRatio))));
      const subRed = isFull ? oldSub : Math.min(oldSub, Math.round(retGrossSubSum > 0 ? retGrossSubSum : retLineSubSum));

      let restoredLines = 0;
      const retObatIds = [];
      const mutatedVoidStock = [];
      dets.forEach((dt) => {
        const addR = Math.max(0, Number(reqByDet[dt.id_detail] || 0));
        if (addR <= 0) return;
        restoredLines++;
        retObatIds.push(dt.id_obat);
        dt.qty_retur = Math.max(0, Number(dt.qty_retur || 0)) + addR;
        const b = db.stok_batch.find((x) => x.id_batch === dt.id_batch);
        const o = db.master_obat.find((x) => x.id_obat === dt.id_obat) || {};
        const stBatchUp = b ? String(b.status_batch || '').toUpperCase() : '';
        const edNormVoid = (b ? _normalizeDateIsoDemo(b.tgl_kadaluarsa) : '') || _normalizeDateIsoDemo(dt.tgl_kadaluarsa);
        const isExpiredBatch = Boolean(edNormVoid && edNormVoid < isoToday);
        const isQuarantineBatch = stBatchUp.indexOf('KARANTINA') === 0;
        const isNegDebtOrigin = Boolean(b && (String(b.id_batch || '').indexOf('BT-NEG-') === 0 || String(b.no_batch || '').toUpperCase() === 'STOK-MINUS'));
        const hasNegQtyOnQuarOrEd = Boolean(b && (isExpiredBatch || isQuarantineBatch) && Number(b.qty_sisa || 0) < 0);
        const isInvalidOrigin = !b || isNegDebtOrigin || hasNegQtyOnQuarOrEd || stBatchUp === 'DIBATALKAN' || stBatchUp === 'RETUR_PBF' || stBatchUp === 'RETUR_KONSINYASI';
        if (isInvalidOrigin) {
          const shouldQuarantineNew = isExpiredBatch || isQuarantineBatch;
          const safeRetNoBatch = (b && b.no_batch && String(b.no_batch).toUpperCase() !== 'STOK-MINUS')
            ? b.no_batch
            : ('RET-' + String(trx.no_invoice || '').slice(-4));
          const fbBatch = {
            id_batch: 'BTH-RET-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase(),
            cabang_id: (b && b.cabang_id) || trxCabVoid,
            id_obat: dt.id_obat,
            no_batch: safeRetNoBatch,
            tgl_kadaluarsa: edNormVoid || '',
            qty_sisa: shouldQuarantineNew ? 0 : addR,
            qty_karantina: shouldQuarantineNew ? addR : 0,
            hpp_beli: Math.max(0, _firstDemoPresentNum([dt.hpp_unit, dt.hpp_per_unit, b && b.hpp_beli, b && b.hpp_batch, o.hpp_avg, o.hpp_terakhir], 0)),
            no_faktur_pbf: 'RETUR-' + (trx.no_invoice || trx.id_transaksi || ''),
            status_batch: shouldQuarantineNew ? 'KARANTINA_ED' : 'AKTIF',
            updated_at: nowIso
          };
          db.stok_batch.push(fbBatch);
          const mutVoidRow = {
            id_mutasi: 'MUT-' + Date.now() + Math.random().toString(36).slice(2, 4),
            timestamp: nowIso, cabang_id: fbBatch.cabang_id, id_obat: dt.id_obat, nama_dagang: o.nama_dagang || dt.id_obat,
            id_batch: fbBatch.id_batch, no_batch: fbBatch.no_batch,
            jenis_mutasi: shouldQuarantineNew ? 'RETUR_KARANTINA' : 'RETUR_PENJUALAN',
            qty_ubah: addR,
            stok_akhir: fbBatch.qty_sisa, referensi_id: trx.no_invoice, user_id: userId,
            catatan: (isFull ? 'Retur/Void PIN' : 'Retur Sebagian PIN') + (shouldQuarantineNew ? ' (Batch Fallback Karantina ED): ' : ' (Batch Fallback Aktif): ') + (d.alasan || '-')
          };
          db.mutasi_stok.unshift(mutVoidRow);
          mutatedVoidStock.push(mutVoidRow);
        } else if (isExpiredBatch || isQuarantineBatch) {
          b.qty_karantina = Number(b.qty_karantina || 0) + addR;
          if (isExpiredBatch && !isQuarantineBatch && Number(b.qty_sisa || 0) <= 0) b.status_batch = 'KARANTINA_ED';
          b.updated_at = nowIso;
          const mutVoidRow = {
            id_mutasi: 'MUT-' + Date.now() + Math.random().toString(36).slice(2, 4),
            timestamp: nowIso, cabang_id: b.cabang_id || trx.cabang_id || cabang, id_obat: dt.id_obat, nama_dagang: o.nama_dagang || dt.id_obat,
            id_batch: b.id_batch, no_batch: b.no_batch, jenis_mutasi: 'RETUR_KARANTINA', qty_ubah: addR,
            stok_akhir: Number(b.qty_sisa || 0), referensi_id: trx.no_invoice, user_id: userId,
            catatan: (isFull ? 'Retur/Void PIN (Karantina ED): ' : 'Retur Sebagian PIN (Karantina ED): ') + (d.alasan || '-')
          };
          db.mutasi_stok.unshift(mutVoidRow);
          mutatedVoidStock.push(mutVoidRow);
        } else {
          b.qty_sisa = Number(b.qty_sisa || 0) + addR;
          if (stBatchUp === 'HABIS' && b.qty_sisa > 0) b.status_batch = 'AKTIF';
          else if (b.qty_sisa === 0 && stBatchUp !== 'HABIS') b.status_batch = 'HABIS';
          b.updated_at = nowIso;
          const mutVoidRow = {
            id_mutasi: 'MUT-' + Date.now() + Math.random().toString(36).slice(2, 4),
            timestamp: nowIso, cabang_id: b.cabang_id || trx.cabang_id || cabang, id_obat: dt.id_obat, nama_dagang: o.nama_dagang || dt.id_obat,
            id_batch: b.id_batch, no_batch: b.no_batch, jenis_mutasi: 'RETUR_PENJUALAN', qty_ubah: addR,
            stok_akhir: b.qty_sisa, referensi_id: trx.no_invoice, user_id: userId,
            catatan: (isFull ? 'Retur/Void PIN: ' : 'Retur Sebagian PIN: ') + (d.alasan || '-')
          };
          db.mutasi_stok.unshift(mutVoidRow);
          mutatedVoidStock.push(mutVoidRow);
        }
      });
      _syncDemoMasterStockAndEd(db, retObatIds, trx.cabang_id || cabang);

      const oldDiscDemo = Math.max(0, Number(trx.diskon_total || 0));
      const oldCartDiscOnlyDemo = Math.max(0, oldDiscDemo - activeItemDiscBefore);
      const diskonReductionDemo = isFull ? oldDiscDemo : Math.min(oldDiscDemo, Math.max(0, Math.round(retItemDiscSum + oldCartDiscOnlyDemo * retRatio)));
      const oldPpnDemo = oldPajakPpnDPre;
      const oldServisD = oldServisDPre;
      const oldEmbD = oldEmbDPre;
      const oldOngkirD = oldOngkirDPre;
      const oldLainD = oldLainDPre;
      const oldBulatD = oldBulatDPre;

      const hasSnapCompleteD = Boolean(isCompletingPartialDemo && preSnapDemo && typeof preSnapDemo === 'object');
      const nextGrand = hasSnapCompleteD
        ? Math.max(0, Number(preSnapDemo.grand_total || 0))
        : (isCompletingPartialDemo
          ? (prevRemFracDemo > 0 ? Math.round(oldGrand / prevRemFracDemo) : oldGrand)
          : (isFull ? oldGrand : Math.max(0, oldGrand - refundGross)));
      const nextSub = hasSnapCompleteD
        ? Math.max(0, Number(preSnapDemo.subtotal || 0))
        : (isCompletingPartialDemo
          ? (origGrossSubAllDemo > 0 ? Math.round(origGrossSubAllDemo) : (prevRemFracDemo > 0 ? Math.round(oldSub / prevRemFracDemo) : oldSub))
          : (isFull ? oldSub : Math.max(0, oldSub - subRed)));
      const nextDiscDemo = hasSnapCompleteD
        ? Math.max(0, Number(preSnapDemo.diskon_total || 0))
        : (isCompletingPartialDemo
          ? (prevRemFracDemo > 0 ? Math.round(origItemDiscAllDemo + (oldCartDiscOnlyDemo / prevRemFracDemo)) : oldDiscDemo)
          : (isFull ? oldDiscDemo : Math.max(0, oldDiscDemo - diskonReductionDemo)));
      const nextPpnDemo = hasSnapCompleteD
        ? Math.max(0, Number(preSnapDemo.pajak_ppn || 0))
        : (isCompletingPartialDemo
          ? (prevRemFracDemo > 0 ? Math.round(oldPpnDemo / prevRemFracDemo) : oldPpnDemo)
          : (isFull ? oldPpnDemo : Math.max(0, Math.round(oldPpnDemo * (1 - feeRetRatioDemo)))));
      const nextServisD = hasSnapCompleteD
        ? Math.max(0, Number(preSnapDemo.biaya_servis || 0))
        : (isCompletingPartialDemo
          ? (prevRemFracDemo > 0 ? Math.round(oldServisD / prevRemFracDemo) : oldServisD)
          : (isFull ? oldServisD : Math.max(0, Math.round(oldServisD * (1 - feeRetRatioDemo)))));
      const nextEmbD = hasSnapCompleteD
        ? Math.max(0, Number(preSnapDemo.biaya_embalase || 0))
        : (isCompletingPartialDemo
          ? (prevRemFracDemo > 0 ? Math.round(oldEmbD / prevRemFracDemo) : oldEmbD)
          : (isFull ? oldEmbD : Math.max(0, Math.round(oldEmbD * (1 - feeRetRatioDemo)))));
      const nextOngkirD = hasSnapCompleteD
        ? Math.max(0, Number(preSnapDemo.ongkos_kirim || 0))
        : (isCompletingPartialDemo
          ? (prevRemFracDemo > 0 ? Math.round(oldOngkirD / prevRemFracDemo) : oldOngkirD)
          : (isFull ? oldOngkirD : Math.max(0, Math.round(oldOngkirD * (1 - feeRetRatioDemo)))));
      const nextLainD = hasSnapCompleteD
        ? Math.max(0, Number(preSnapDemo.biaya_lainnya || 0))
        : (isCompletingPartialDemo
          ? (prevRemFracDemo > 0 ? Math.round(oldLainD / prevRemFracDemo) : oldLainD)
          : (isFull ? oldLainD : Math.max(0, Math.round(oldLainD * (1 - feeRetRatioDemo)))));
      const nextBulatD = hasSnapCompleteD
        ? Number(preSnapDemo.pembulatan || 0)
        : (isCompletingPartialDemo
          ? (prevRemFracDemo > 0 ? Math.round(oldBulatD / prevRemFracDemo) : oldBulatD)
          : (isFull ? oldBulatD : Math.round(oldBulatD * (1 - feeRetRatioDemo))));
      const nextHpp = hasSnapCompleteD
        ? Math.max(0, Number(preSnapDemo.total_hpp || 0))
        : (isCompletingPartialDemo
          ? (origTotalHppAllDemo > 0 ? Math.round(origTotalHppAllDemo) : (prevRemFracDemo > 0 ? Math.round(oldHpp / prevRemFracDemo) : oldHpp))
          : (isFull ? oldHpp : Math.max(0, oldHpp - Math.round(totalHppRestored))));
      let nextMarginDemo;
      if (hasSnapCompleteD && preSnapDemo.estimasi_margin !== null && preSnapDemo.estimasi_margin !== undefined) {
        nextMarginDemo = Number(preSnapDemo.estimasi_margin);
      } else if (isFull && !isCompletingPartialDemo && trx.estimasi_margin !== undefined && trx.estimasi_margin !== '') {
        nextMarginDemo = Number(trx.estimasi_margin || 0);
      } else {
        const profVoid = _getDemoStoreProfile(db, trx.cabang_id || cabang);
        const isPkpVoid = _isDemoStorePkp(profVoid);
        const effVoidPpn = nextPpnDemo > 0
          ? Math.round(nextPpnDemo)
          : ((isPkpVoid && nextGrand > 0) ? Math.round((nextGrand * 11) / 111) : 0);
        const netVoidInvRev = Math.max(0, Math.round(nextGrand - effVoidPpn));
        nextMarginDemo = Math.round(netVoidInvRev - nextHpp);
      }
      trx.status_trx = nextStatus;
      trx.apj_override_id = spvVoid.nama_lengkap;
      trx.retur_alasan = String(d.alasan || 'Retur/Void PIN');
      trx.tgl_retur = nowIso;
      if (!isFull || isCompletingPartialDemo) {
        trx.subtotal = nextSub;
        trx.diskon_total = nextDiscDemo;
        trx.pajak_ppn = nextPpnDemo;
        trx.biaya_servis = nextServisD;
        trx.biaya_embalase = nextEmbD;
        trx.ongkos_kirim = nextOngkirD;
        trx.biaya_lainnya = nextLainD;
        trx.pembulatan = nextBulatD;
        trx.grand_total = nextGrand;
        trx.total_hpp = nextHpp;
        trx.estimasi_margin = nextMarginDemo;
        if (hasSnapCompleteD) {
          trx.tunai_diterima = Number(preSnapDemo.tunai_diterima || 0);
          trx.kembalian = Number(preSnapDemo.kembalian || 0);
        }
        const splitRestoreBase = (hasSnapCompleteD && preSnapDemo.detail_split) ? String(preSnapDemo.detail_split) : origSplitBeforeRet;
        if (String(trx.metode_bayar || '').toUpperCase() === 'SPLIT' && splitRestoreBase) {
          if (hasSnapCompleteD && preSnapDemo.detail_split) {
            trx.detail_split = preSnapDemo.detail_split;
          } else {
            const spCur = _parseDemoSplitParts(origSplitBeforeRet, Math.max(1, oldGrand));
            const spSumCur = spCur.cashPart + spCur.nonCashPart;
            const newCash = spSumCur > 0 ? Math.min(nextGrand, Math.round(nextGrand * (spCur.cashPart / spSumCur))) : nextGrand;
            const newNon = Math.max(0, nextGrand - newCash);
            if (spCur.qrisPart > 0 && spCur.transferPart > 0 && Number(spCur.nonCashPart || 0) > 0) {
              const newQ = Math.min(newNon, Math.round(newNon * (spCur.qrisPart / Number(spCur.nonCashPart))));
              const newT = Math.max(0, newNon - newQ);
              trx.detail_split = JSON.stringify({ tunai: newCash, qris: newQ, transfer: newT });
            } else {
              trx.detail_split = `Tunai Rp ${newCash.toLocaleString('id-ID')} + ${spCur.nonCashLabel === 'TRANSFER' ? 'Transfer/EDC' : 'QRIS'} Rp ${newNon.toLocaleString('id-ID')}`;
            }
          }
        } else if (!isFull && (String(trx.metode_bayar || '').toUpperCase() === 'PIUTANG' || String(trx.metode_bayar || '').toUpperCase() === 'TEMPO') && Number(trx.tunai_diterima || 0) > nextGrand) {
          trx.tunai_diterima = nextGrand;
        }
      }
      if (isFull && trx._pre_retur_snap) delete trx._pre_retur_snap;

      let demoUpdatedMemberPoin = null;
      const curTrxPoinEar = Number(trx.poin_didapat || 0);
      const poinDipakaiOrigDemo = (isCompletingPartialDemo && preSnapDemo && preSnapDemo.poin_dipakai !== undefined && preSnapDemo.poin_dipakai !== null)
        ? Math.max(0, Number(preSnapDemo.poin_dipakai || 0))
        : Math.max(0, Number(trx.poin_dipakai || 0));
      const poinRestoreDemo = isFull ? poinDipakaiOrigDemo : 0;
      if (trx.id_member && trx.id_member !== 'UMUM' && (curTrxPoinEar > 0 || poinRestoreDemo > 0)) {
        const pDed = curTrxPoinEar > 0
          ? (isFull ? curTrxPoinEar : Math.max(0, Math.min(curTrxPoinEar, curTrxPoinEar - Math.floor(nextGrand / 10000))))
          : 0;
        const mem = db.members.find((m) => m.id_member === trx.id_member && (String(m.cabang_id || 'ONS-01').trim() || 'ONS-01') === trxCabVoid);
        if (mem && (pDed > 0 || poinRestoreDemo > 0)) {
          mem.poin_loyalitas = Math.max(0, Number(mem.poin_loyalitas || 0) - pDed + poinRestoreDemo);
          demoUpdatedMemberPoin = mem.poin_loyalitas;
        }
        if (!isFull && pDed > 0) trx.poin_didapat = Math.max(0, curTrxPoinEar - pDed);
      }
      if (isCompletingPartialDemo) {
        trx.poin_didapat = (preSnapDemo && preSnapDemo.poin_didapat !== undefined && preSnapDemo.poin_didapat !== null)
          ? Math.max(0, Number(preSnapDemo.poin_didapat || 0))
          : curTrxPoinEar;
        if (preSnapDemo && preSnapDemo.poin_dipakai !== undefined && preSnapDemo.poin_dipakai !== null) {
          trx.poin_dipakai = poinDipakaiOrigDemo;
        }
      }

      let nominalReversal = refundGross;
      let demoPiutangReduced = 0;
      let demoPiutangPaidBeforeSum = 0;
      const demoPiutangIdSet = {};
      const metTrxVoidUp = String(trx.metode_bayar || '').toUpperCase();
      const isPiutangTrx = metTrxVoidUp === 'PIUTANG' || metTrxVoidUp === 'TEMPO';
      if (isPiutangTrx && trx.no_invoice && Array.isArray(db.piutang_pelanggan)) {
        let pCash = 0;
        db.piutang_pelanggan.forEach((p) => {
          if (String(p.no_invoice || '') === String(trx.no_invoice) && (String(p.cabang_id || 'ONS-01').trim() || 'ONS-01') === trxCabVoid) {
            if (p.id_piutang) demoPiutangIdSet[String(p.id_piutang)] = true;
            const paidBefore = Math.max(0, Number(p.total_dibayar || 0));
            demoPiutangPaidBeforeSum += paidBefore;
            if (isFull) {
              pCash += paidBefore;
              demoPiutangReduced += Math.max(0, Number(p.sisa_piutang || 0));
              p.total_tagihan = 0;
              p.total_dibayar = 0;
              p.sisa_piutang = 0;
              p.status_piutang = 'BATAL_RETUR';
              p.catatan = (p.catatan ? p.catatan + ' | ' : '') + 'Dibatalkan Retur (' + (d.alasan || 'PIN') + ')';
            } else {
              const oldSisa = Math.max(0, Number(p.sisa_piutang || 0));
              const redDebt = Math.min(oldSisa, refundGross);
              const cashBack = Math.min(paidBefore, Math.max(0, refundGross - redDebt));
              pCash += cashBack;
              demoPiutangReduced += redDebt;
              p.total_tagihan = Math.max(0, Number(p.total_tagihan || 0) - refundGross);
              p.total_dibayar = Math.max(0, paidBefore - cashBack);
              p.sisa_piutang = Math.max(0, p.total_tagihan - p.total_dibayar);
              p.status_piutang = p.sisa_piutang <= 0 ? (p.total_dibayar > 0 ? 'LUNAS' : 'BATAL_RETUR') : (p.total_dibayar > 0 ? 'SEBAGIAN' : 'BELUM_LUNAS');
            }
            p.updated_at = nowIso;
          }
        });
        nominalReversal = pCash;
      }
      if (isFull && trx.no_invoice && Array.isArray(db.omnichannel_orders)) {
        db.omnichannel_orders.forEach((o) => {
          if (String(o.no_invoice_pos || '') === String(trx.no_invoice) && (String(o.cabang_id || 'ONS-01').trim() || 'ONS-01') === trxCabVoid) {
            o.status_order = 'BATAL';
            o.updated_at = nowIso;
          }
        });
      }
      const retJournals = [];
      if (nominalReversal > 0) {
        // Nota SPLIT: kembalikan dana sesuai proporsi cara bayar asli (tunai ke laci, non-tunai ke QRIS/Bank)
        const refundParts = [];
        if (!isPiutangTrx && String(trx.metode_bayar || '').toUpperCase() === 'SPLIT') {
          const spRet = _parseDemoSplitParts(origSplitBeforeRet || trx.detail_split, oldGrand > 0 ? oldGrand : nominalReversal);
          const spTotal = Number(spRet.cashPart || 0) + Number(spRet.nonCashPart || 0);
          const cashRefund = spTotal > 0 ? Math.min(nominalReversal, Math.round(nominalReversal * Number(spRet.cashPart || 0) / spTotal)) : nominalReversal;
          const nonCashRefund = Math.max(0, nominalReversal - cashRefund);
          if (cashRefund > 0) refundParts.push({ metode: 'TUNAI', nominal: cashRefund });
          if (nonCashRefund > 0) {
            if (spRet.qrisPart > 0 && spRet.transferPart > 0 && Number(spRet.nonCashPart || 0) > 0) {
              const qRef = Math.min(nonCashRefund, Math.round(nonCashRefund * (spRet.qrisPart / Number(spRet.nonCashPart))));
              const tRef = Math.max(0, nonCashRefund - qRef);
              if (qRef > 0) refundParts.push({ metode: 'QRIS', nominal: qRef });
              if (tRef > 0) refundParts.push({ metode: 'TRANSFER', nominal: tRef });
            } else {
              refundParts.push({ metode: spRet.nonCashLabel === 'TRANSFER' ? 'TRANSFER' : 'QRIS', nominal: nonCashRefund });
            }
          }
        } else if (isPiutangTrx) {
          _allocateDemoPiutangRefundParts(db, trx, trxCabVoid, nominalReversal, d && d.metode_refund, demoPiutangIdSet, demoPiutangPaidBeforeSum).forEach((part) => {
            refundParts.push(part);
          });
        } else {
          refundParts.push({ metode: trx.metode_bayar || 'TUNAI', nominal: nominalReversal });
        }
        refundParts.forEach((part, pIdx) => {
          const akRetTag = _resolveDemoCashAccountTag(part.metode);
          const jRet = {
            id_jurnal: 'JRN-RTR-' + Date.now() + '-' + pIdx, tanggal: nowIso, cabang_id: trx.cabang_id || cabang, jenis_trx: 'KELUAR_RETUR_POS',
            kategori: (isFull ? 'Retur / Void POS (' : 'Retur Sebagian POS (') + trx.no_invoice + ')' + (refundParts.length > 1 ? ' - ' + part.metode : ''), nominal: part.nominal,
            metode: part.metode, referensi_id: trx.no_invoice + ' [AKUN:' + akRetTag + ']', periode_bulan: witaMonthNow, status_lock: 'TERBUKA', user_id: userId
          };
          db.jurnal_keuangan.push(jRet);
          retJournals.push(jRet);
        });
      }
      db.audit_log.unshift({ id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: trx.cabang_id || cabang, aksi: isFull ? 'POS_VOID_RETURN' : 'POS_PARTIAL_RETURN', entitas: 'PENJUALAN', entitas_id: trx.no_invoice, diff_sesudah_json: JSON.stringify({ alasan: d.alasan || '-', status_trx: nextStatus, restored_qty: totalQtyRun, nominal_kas_dikembalikan: nominalReversal }) });
      db.epoch++;
      saveDb(db);
      return {
        ok: true, no_invoice: trx.no_invoice, status_trx: nextStatus, is_partial: !isFull,
        restored_items: restoredLines, restored_qty: totalQtyRun, authorized_by: spvVoid.nama_lengkap,
        retur_alasan: trx.retur_alasan, tgl_retur: nowIso,
        nominal_kas_dikembalikan: nominalReversal, piutang_reduced: demoPiutangReduced,
        subtotal_baru: nextSub, diskon_total_baru: nextDiscDemo,
        pajak_ppn_baru: nextPpnDemo,
        total_hpp_baru: (role !== 'Pemilik' && role !== 'APJ') ? undefined : nextHpp,
        estimasi_margin_baru: (role !== 'Pemilik' && role !== 'APJ') ? undefined : nextMarginDemo,
        poin_didapat_baru: Number(trx.poin_didapat || 0), id_member: trx.id_member || '',
        member_poin_baru: demoUpdatedMemberPoin, grand_total_baru: nextGrand,
        detail_split_baru: trx.detail_split || '',
        mutasi_stok: mutatedVoidStock, jurnal_entries: retJournals
      };
    }
    if (action === 'konsinyasi.summary') {
      const knsSumBr = (role === 'Pemilik' && !cabId) ? 'ALL' : (cabId || cabang);
      const sumRes = _computeDemoKonsinyasiSummary(db, d && d.id_pbf, knsSumBr);
      if (role !== 'Pemilik' && role !== 'APJ') {
        return {
          items: (sumRes.items || []).map((it) => maskRow(it, role, 'KONSINYASI_ITEM')),
          settlements: (sumRes.settlements || []).map((stRow) => maskRow(stRow, role, 'KONSINYASI_SETTLEMENT')),
          totals: {
            qty_terjual: sumRes.totals ? sumRes.totals.qty_terjual : 0,
            qty_sisa: sumRes.totals ? sumRes.totals.qty_sisa : 0,
            tagihan_belum_bayar: 0,
            sudah_dibayar: 0
          }
        };
      }
      return sumRes;
    }
    if (action === 'konsinyasi.settle') {
      const idPbf = String((d && d.id_pbf) || '').trim();
      const bIds = Array.isArray(d && d.batch_ids) ? d.batch_ids.map(String) : [];
      if (role !== 'Pemilik' && bIds.length) {
        const foreignBatch = (db.stok_batch || []).find((b) => bIds.includes(String(b.id_batch)) && b.cabang_id && String(b.cabang_id) !== cabang);
        if (foreignBatch) throw new Error('AKSES DITOLAK: Batch konsinyasi milik cabang lain.');
      }
      const knsSettleBr = role !== 'Pemilik' ? cabang : (cabId || 'ALL');
      const sum = _computeDemoKonsinyasiSummary(db, idPbf, knsSettleBr === 'ALL' ? '' : knsSettleBr);
      const rawTargets = sum.items.filter((it) => it.qty_belum_bayar > 0 && (!bIds.length || bIds.includes(String(it.id_batch))));
      if (!rawTargets.length) throw new Error('Tidak ada item konsinyasi terjual yang perlu dilunasi.');
      const branchBuckets = {};
      if (knsSettleBr === 'ALL') {
        rawTargets.forEach((it) => {
          const bk = String(it.cabang_id || cabang || 'ONS-01');
          if (!branchBuckets[bk]) branchBuckets[bk] = [];
          branchBuckets[bk].push(it);
        });
      } else {
        branchBuckets[knsSettleBr || 'ONS-01'] = rawTargets;
      }
      const bucketKeys = Object.keys(branchBuckets);
      bucketKeys.forEach((cabKey) => {
        const cabHpp = branchBuckets[cabKey].reduce((s, t) => s + Number(t.tagihan_belum_bayar || 0), 0);
        if (cabHpp > 0) _assertDemoPeriodNotLocked(db, witaMonthNow, cabKey);
      });
      if (!Array.isArray(db.konsinyasi_settlement)) db.konsinyasi_settlement = [];
      const seqBase = db.konsinyasi_settlement.length;
      const createdRows = [];
      const createdJournals = [];
      let grandTotalQty = 0;
      let grandTotalHpp = 0;
      bucketKeys.forEach((cabKey, bIdx) => {
        const targets = branchBuckets[cabKey];
        const totalQty = targets.reduce((s, t) => s + Number(t.qty_belum_bayar || 0), 0);
        const totalHpp = targets.reduce((s, t) => s + Number(t.tagihan_belum_bayar || 0), 0);
        grandTotalQty += totalQty;
        grandTotalHpp += totalHpp;
        const baseNo = 'STL/' + witaMonthNow.replace('-', '') + '/' + String(seqBase + bIdx + 1).padStart(3, '0');
        const noSet = (d && d.no_settlement) ? (bucketKeys.length > 1 ? (d.no_settlement + '-' + cabKey) : d.no_settlement) : baseNo;
        const supplierLabel = idPbf || targets[0].id_pbf || 'Supplier Konsinyasi';
        const detailLines = targets.map((t) => ({ id_batch: t.id_batch, id_obat: t.id_obat, nama_dagang: t.nama_dagang, no_batch: t.no_batch, qty: t.qty_belum_bayar, hpp_beli: t.hpp_beli, subtotal: t.tagihan_belum_bayar }));
        const akMapKnsD = {
          BANK_BCA: 'BANK-01', BANK_MANDIRI: 'BANK-01', TRANSFER_BANK: 'BANK-01', TRANSFER: 'BANK-01', BANK: 'BANK-01',
          KAS_UTAMA: 'KAS-02', BRANKAS: 'KAS-02', VAULT: 'KAS-02',
          KAS_KASIR: 'KAS-01', KAS_TUNAI: 'KAS-01', KAS_LACI: 'KAS-01', TUNAI: 'KAS-01', CASH: 'KAS-01',
          QRIS: 'WALLET-01', WALLET: 'WALLET-01', EWALLET: 'WALLET-01', 'E-WALLET': 'WALLET-01'
        };
        const reqAkKnsD = String((d && d.id_akun) || '').trim();
        const mappedAkKnsD = reqAkKnsD ? (akMapKnsD[reqAkKnsD.toUpperCase()] || reqAkKnsD.toUpperCase()) : '';
        const defaultMetKnsD = mappedAkKnsD === 'KAS-01' ? 'TUNAI'
          : (mappedAkKnsD === 'WALLET-01' ? 'QRIS'
            : (mappedAkKnsD === 'KAS-02' ? 'KAS_UTAMA' : 'TRANSFER_BANK'));
        const row = {
          id_settlement: 'KNS-' + Date.now() + '-' + bIdx, no_settlement: noSet, tanggal: witaToday, cabang_id: cabKey,
          id_pbf: supplierLabel, periode_awal: (d && d.periode_awal) || (witaMonthNow + '-01'), periode_akhir: (d && d.periode_akhir) || witaToday,
          total_qty_terjual: totalQty, total_nilai_hpp: totalHpp, status_settlement: 'LUNAS',
          metode_bayar: (d && d.metode_bayar) || defaultMetKnsD, referensi_id: (d && d.referensi_id) || noSet,
          detail_json: JSON.stringify(detailLines), catatan: (d && d.catatan) || ('Settlement konsinyasi ' + supplierLabel),
          dibuat_oleh: userId, updated_at: nowIso
        };
        db.konsinyasi_settlement.push(row);
        createdRows.push(row);
        if (totalHpp > 0) {
          const akKnsTag = mappedAkKnsD || _resolveDemoCashAccountTag(row.metode_bayar);
          const jrnKns = {
            id_jurnal: 'JRN-KNS-' + Date.now() + '-' + bIdx, tanggal: nowIso, cabang_id: cabKey, jenis_trx: 'KELUAR_KONSINYASI',
            kategori: 'Settlement Konsinyasi Laku: ' + supplierLabel + ' (' + noSet + ')', nominal: totalHpp,
            metode: row.metode_bayar, referensi_id: noSet + ' [AKUN:' + akKnsTag + ']', periode_bulan: witaMonthNow, status_lock: 'TERBUKA', user_id: userId
          };
          db.jurnal_keuangan.push(jrnKns);
          createdJournals.push(jrnKns);
        }
      });
      db.epoch++;
      saveDb(db);
      return {
        settlement: createdRows[0] || null,
        settlements: createdRows,
        total_qty: grandTotalQty,
        total_nilai_hpp: grandTotalHpp,
        jurnal_entry: createdJournals[0] || null,
        jurnal_entries: createdJournals
      };
    }
    if (action === 'konsinyasi.returnUnsold') {
      const idBatch = String((d && d.id_batch) || '');
      const rawQtyReq = Number((d && d.qty_retur) || 0);
      if (!idBatch || !Number.isFinite(rawQtyReq) || rawQtyReq <= 0 || Math.abs(rawQtyReq - Math.round(rawQtyReq)) > 1e-6) {
        const eQ = new Error('Batch dan jumlah retur konsinyasi (bilangan bulat > 0) tidak valid.');
        eQ.statusCode = 400;
        throw eQ;
      }
      const qtyReq = Math.round(rawQtyReq);
      const b = db.stok_batch.find((x) => x.id_batch === idBatch);
      if (!b) throw new Error('Batch konsinyasi tidak ditemukan.');
      if (role !== 'Pemilik' && b.cabang_id && String(b.cabang_id) !== cabang) {
        throw new Error('AKSES DITOLAK: Batch konsinyasi milik cabang lain.');
      }
      const curStKns = String(b.status_batch || 'AKTIF').toUpperCase();
      if (curStKns === 'DIBATALKAN' || curStKns === 'BATAL') {
        const eCancK = new Error('Batch konsinyasi ' + idBatch + ' sudah dibatalkan.');
        eCancK.statusCode = 409;
        throw eCancK;
      }
      const activeKonsFak = (db.faktur_pbf || []).some((f) => {
        if (!f || String(f.no_faktur_pbf || '') !== String(b.no_faktur_pbf || '')) return false;
        const bCabK = String(b.cabang_id || 'ONS-01').trim() || 'ONS-01';
        const fCabK = String(f.cabang_id || 'ONS-01').trim() || 'ONS-01';
        if (fCabK !== bCabK) return false;
        const stBF = String(f.status_bayar || '').toUpperCase();
        const stBrF = String(f.status_bar || '').toUpperCase();
        if (stBF === 'DIBATALKAN' || stBF === 'BATAL' || stBrF === 'DIBATALKAN' || stBrF === 'BATAL') return false;
        return String(f.jenis_penerimaan || '').toUpperCase() === 'KONSINYASI' || stBF === 'KONSINYASI';
      });
      const isKonsBatch = String(b.is_konsinyasi || '').toUpperCase() === 'YA'
        || String(b.is_konsinyasi || '') === 'true'
        || Boolean(b.no_faktur_pbf && activeKonsFak);
      if (!isKonsBatch) {
        const eKons = new Error('Batch ' + idBatch + ' bukan merupakan barang KONSINYASI.');
        eKons.statusCode = 400;
        throw eKons;
      }
      const availSisa = Math.max(0, Number(b.qty_sisa || 0));
      const availKar = Math.max(0, Number(b.qty_karantina || 0));
      const explicitKar = Boolean(d && (d.dari_karantina === true || d.dari_karantina === 'true' || d.dari_karantina === 1));
      const useKar = explicitKar || (availSisa === 0 && availKar > 0);
      const availK = useKar ? availKar : availSisa;
      if (explicitKar && availKar <= 0) {
        const eKar0 = new Error('Stok karantina batch konsinyasi ini kosong (0) sehingga tidak dapat diretur dari karantina.');
        eKar0.statusCode = 409;
        throw eKar0;
      }
      if (availK <= 0) {
        const eK0 = new Error('Stok konsinyasi batch ini sudah kosong (0) sehingga tidak dapat diretur lagi.');
        eK0.statusCode = 409;
        throw eK0;
      }
      if (qtyReq > availK) {
        const eKOver = new Error('Qty retur (' + qtyReq + ') melebihi sisa stok konsinyasi' + (useKar ? ' karantina' : '') + ' (' + availK + ').');
        eKOver.statusCode = 400;
        throw eKOver;
      }
      if (useKar) {
        b.qty_karantina = availKar - qtyReq;
      } else {
        b.qty_sisa = availSisa - qtyReq;
      }
      if (Number(b.qty_sisa || 0) <= 0 && Number(b.qty_karantina || 0) <= 0) {
        b.status_batch = 'RETUR_KONSINYASI';
      }
      b.updated_at = nowIso;
      db.mutasi_stok.unshift({
        id_mutasi: 'MSK-KR-' + Date.now(), timestamp: nowIso, cabang_id: b.cabang_id || cabang,
        id_obat: b.id_obat, id_batch: b.id_batch, jenis_mutasi: 'KONSINYASI_RETUR',
        qty_ubah: -qtyReq, stok_akhir: b.qty_sisa, referensi_id: b.no_faktur_pbf || b.id_batch,
        user_id: userId, catatan: ((d && d.alasan) || 'Retur Konsinyasi Tak Laku ke Supplier') + (useKar ? ' [Dari Karantina]' : '')
      });
      _syncDemoMasterStockAndEd(db, [b.id_obat], b.cabang_id || cabang);
      db.epoch++;
      saveDb(db);
      return { ok: true, id_batch: idBatch, qty_retur: qtyReq, sisa_stok: b.qty_sisa };
    }
    if (action === 'stok.mutasiList') {
      const fJenis = d && d.jenis_mutasi ? String(d.jenis_mutasi).toUpperCase() : '';
      const tglDari = d && d.tgl_dari ? String(d.tgl_dari).trim().slice(0, 10) : '';
      const tglSampai = d && d.tgl_sampai ? String(d.tgl_sampai).trim().slice(0, 10) : '';
      const rawLim = Number((d && d.limit) || 200);
      const limit = Math.min(Math.max(1, Number.isFinite(rawLim) ? Math.floor(rawLim) : 200), 10000);
      const filteredMut = (db.mutasi_stok || []).filter((m) => {
        if (!matchListBranch(m)) return false;
        if (d.id_obat && m.id_obat !== d.id_obat) return false;
        if (fJenis && String(m.jenis_mutasi || '').toUpperCase() !== fJenis) return false;
        if (tglDari || tglSampai) {
          const rawTs = String(m.timestamp || '').trim();
          const rowYmd = /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(rawTs) ? (_witaYmdDemo(rawTs) || rawTs.slice(0, 10)) : rawTs.slice(0, 10);
          if (tglDari && (!rowYmd || rowYmd < tglDari)) return false;
          if (tglSampai && (!rowYmd || rowYmd > tglSampai)) return false;
        }
        return true;
      }).map((m) => maskRow(m, role));
      filteredMut.sort((a, b) => {
        const tb = Date.parse(String(b.timestamp || ''));
        const ta = Date.parse(String(a.timestamp || ''));
        if (Number.isFinite(tb) && Number.isFinite(ta) && tb !== ta) return tb - ta;
        if (Number.isFinite(tb) !== Number.isFinite(ta)) return Number.isFinite(tb) ? 1 : -1;
        return String(b.timestamp || '').localeCompare(String(a.timestamp || ''));
      });
      return { items: filteredMut.slice(0, limit), total: filteredMut.length };
    }
    if (action === 'klinis.erxApprove') {
      const spvErx = _verifyDemoSupPin(db, d && d.pin, d && (d.supervisor_username || d.username), userId, cabang);
      if (!spvErx) throw new Error('PIN APJ salah (Demo PIN: 123456).');
      const kl = db.rekam_klinis.find((x) => x.id_klinis === d.id_klinis);
      if (!kl) throw new Error('Rekam klinis tidak ditemukan.');
      if (role !== 'Pemilik' && kl.cabang_id && String(kl.cabang_id) !== cabang) {
        throw new Error('AKSES DITOLAK: Rekam klinis e-Resep milik cabang lain.');
      }
      const spvNameErx = spvErx.nama_lengkap || spvErx.supervisor_nama || 'Apoteker Penanggung Jawab';
      const spvSipaErx = spvErx.no_sipa && spvErx.no_sipa !== '-' ? (' (' + spvErx.no_sipa + ')') : ' (SIPA Verified)';
      kl.status_klinis = String(d.status_klinis || 'TERVERIFIKASI_APJ').trim().toUpperCase();
      kl.apj_pin_verified_by = spvNameErx + spvSipaErx;
      if (d.catatan_apoteker) kl.soap_notes = (kl.soap_notes || '') + '\n[Verifikasi APJ] ' + d.catatan_apoteker;
      db.epoch++;
      saveDb(db);
      return { ok: true, item: maskRow(kl, role) };
    }
    if (action === 'omni.list') {
      const rawLimOmni = Number((d && d.limit) || 100);
      const safeLimOmni = (Number.isFinite(rawLimOmni) && rawLimOmni > 0) ? Math.floor(rawLimOmni) : 100;
      return {
        items: (db.omnichannel_orders || [])
          .filter((r) => {
            if (!matchListBranch(r)) return false;
            if (d && d.status && r.status_order !== d.status) return false;
            return true;
          })
          .slice(0, safeLimOmni)
          .map((r) => Object.assign({}, r, {
            channel: r.channel || r.sumber || 'Online',
            sumber: r.sumber || r.channel || 'Online',
            alamat: r.alamat || r.alamat_kirim || '',
            alamat_kirim: r.alamat_kirim || r.alamat || '',
            ongkir: Number(r.ongkir !== undefined ? r.ongkir : (r.biaya_kirim || 0)),
            biaya_kirim: Number(r.biaya_kirim !== undefined ? r.biaya_kirim : (r.ongkir || 0)),
            catatan: r.catatan || r.catatan_resep || '',
            catatan_resep: r.catatan_resep || r.catatan || ''
          }))
      };
    }
    if (action === 'omni.save') {
      if (!Array.isArray(db.omnichannel_orders)) db.omnichannel_orders = [];
      const idOrder = String(d.id_order || ('ORD-' + Date.now().toString().slice(-5) + '-' + Math.random().toString(36).slice(2, 4).toUpperCase())).trim();
      const existingOmni = db.omnichannel_orders.find((x) => String(x.id_order || '') === idOrder) || null;
      if (existingOmni && role !== 'Pemilik' && (String(existingOmni.cabang_id || 'ONS-01').trim() || 'ONS-01') !== cabang) {
        const eOmniCross = new Error('AKSES DITOLAK: Pesanan Omnichannel milik cabang lain.');
        eOmniCross.statusCode = 403;
        throw eOmniCross;
      }
      const isSupervisorOmniD = (role === 'Pemilik' || role === 'APJ');
      const curOmniStatusD = existingOmni ? String(existingOmni.status_order || 'BARU').trim().toUpperCase() : '';
      const omniTerminalD = curOmniStatusD === 'SELESAI' || curOmniStatusD === 'BATAL';
      if (existingOmni && !isSupervisorOmniD) {
        if (d.subtotal !== undefined && Number(d.subtotal) !== Number(existingOmni.subtotal || 0)) {
          const eSubK = new Error('AKSES DITOLAK: Hanya Pemilik/APJ yang dapat mengubah subtotal pesanan.');
          eSubK.statusCode = 403;
          throw eSubK;
        }
        if (d.total_estimasi !== undefined && Number(d.total_estimasi) !== Number(existingOmni.total_estimasi || 0)) {
          const eTotK = new Error('AKSES DITOLAK: Hanya Pemilik/APJ yang dapat mengubah total estimasi pesanan.');
          eTotK.statusCode = 403;
          throw eTotK;
        }
        if (d.status_order !== undefined && String(d.status_order || '').trim().toUpperCase() !== curOmniStatusD) {
          const eStK = new Error('AKSES DITOLAK: Hanya Pemilik/APJ yang dapat mengubah status pesanan dari formulir simpan.');
          eStK.statusCode = 403;
          throw eStK;
        }
        if (d.no_invoice_pos !== undefined && String(d.no_invoice_pos || '').trim() !== String(existingOmni.no_invoice_pos || '').trim()) {
          const eInvK = new Error('AKSES DITOLAK: Hanya Pemilik/APJ yang dapat mengubah nomor invoice POS pada pesanan.');
          eInvK.statusCode = 403;
          throw eInvK;
        }
      }
      if (existingOmni && omniTerminalD && d.status_order !== undefined && String(d.status_order || '').trim().toUpperCase() !== curOmniStatusD) {
        if (!String(d.alasan || d.reason || d.catatan_revisi || '').trim()) {
          const eTermR = new Error('Alasan wajib diisi untuk mengubah status pesanan yang sudah ' + curOmniStatusD + '.');
          eTermR.statusCode = 409;
          throw eTermR;
        }
      }
      const hasOngkirIn = d.biaya_kirim !== undefined || d.ongkir !== undefined;
      const ongkir = hasOngkirIn
        ? Number(d.biaya_kirim !== undefined ? d.biaya_kirim : d.ongkir)
        : Number(existingOmni ? (existingOmni.biaya_kirim !== undefined && existingOmni.biaya_kirim !== '' ? existingOmni.biaya_kirim : (existingOmni.ongkir || 0)) : 0);
      const hasItemsIn = d.items_json !== undefined || Array.isArray(d.items);
      const itemsJsonVal = typeof d.items_json === 'string'
        ? d.items_json
        : (Array.isArray(d.items_json)
          ? JSON.stringify(d.items_json)
          : (Array.isArray(d.items)
            ? JSON.stringify(d.items)
            : ((existingOmni && existingOmni.items_json) || '[]')));
      let parsedItemsArr = [];
      try {
        if (Array.isArray(d.items_json)) parsedItemsArr = d.items_json;
        else if (Array.isArray(d.items)) parsedItemsArr = d.items;
        else {
          const p = JSON.parse(itemsJsonVal || '[]');
          if (Array.isArray(p)) parsedItemsArr = p;
        }
      } catch (_) { parsedItemsArr = []; }
      const itemsHavePrice = parsedItemsArr.some((it) => it && typeof it === 'object' && (it.subtotal !== undefined || it.harga !== undefined || it.harga_jual !== undefined || it.price !== undefined));
      const itemsSubtotal = parsedItemsArr.reduce((s, it) => {
        if (!it || typeof it !== 'object') return s;
        const qRawD = (it.qty === undefined || it.qty === null || it.qty === '') ? 1 : it.qty;
        const q = (typeof qRawD === 'boolean') ? NaN : Number(qRawD);
        if (!Number.isFinite(q) || !Number.isInteger(q) || q < 1) {
          const eOmniQ = new Error('Jumlah (qty) item omnichannel harus bilangan bulat >= 1.');
          eOmniQ.statusCode = 400;
          throw eOmniQ;
        }
        if (it.subtotal !== undefined && it.subtotal !== '') return s + Math.max(0, Number(it.subtotal || 0));
        const unitP = Number(it.harga !== undefined ? it.harga : (it.harga_jual !== undefined ? it.harga_jual : (it.price || 0)));
        return s + (Number.isFinite(unitP) ? Math.max(0, unitP * q) : 0);
      }, 0);
      let subValD;
      if (!existingOmni && !isSupervisorOmniD) {
        subValD = itemsSubtotal;
      } else if (d.subtotal !== undefined) {
        subValD = Number(d.subtotal);
        if (!Number.isFinite(subValD) || subValD < 0) {
          const eSub = new Error('Subtotal omnichannel wajib angka >= 0.');
          eSub.statusCode = 400;
          throw eSub;
        }
      } else if (hasItemsIn && (itemsHavePrice || !existingOmni || parsedItemsArr.length === 0)) {
        subValD = itemsSubtotal;
      } else if (existingOmni && existingOmni.subtotal !== undefined && existingOmni.subtotal !== '') {
        subValD = Number(existingOmni.subtotal);
      } else if (existingOmni) {
        const oldOngkirD = Number(existingOmni.biaya_kirim !== undefined && existingOmni.biaya_kirim !== '' ? existingOmni.biaya_kirim : (existingOmni.ongkir || 0));
        subValD = itemsHavePrice ? itemsSubtotal : Math.max(0, Number(existingOmni.total_estimasi || 0) - oldOngkirD);
      } else {
        subValD = itemsSubtotal;
      }
      const pricingChangedD = d.subtotal !== undefined || hasOngkirIn || hasItemsIn || !existingOmni;
      const totalEst = (!existingOmni && !isSupervisorOmniD)
        ? (subValD + ongkir)
        : (d.total_estimasi !== undefined
          ? Number(d.total_estimasi)
          : (pricingChangedD ? (subValD + ongkir) : Number(existingOmni ? (existingOmni.total_estimasi || 0) : 0)));
      if (!Number.isFinite(ongkir) || ongkir < 0 || !Number.isFinite(totalEst) || totalEst < 0) {
        const eOmniNum = new Error('Biaya kirim dan total estimasi omnichannel wajib angka >= 0.');
        eOmniNum.statusCode = 400;
        throw eOmniNum;
      }
      const ordCab = existingOmni ? (existingOmni.cabang_id || cabang) : cabang;
      const noOrder = d.no_order !== undefined ? d.no_order : ((existingOmni && existingOmni.no_order) || ('ONL-' + witaToday.replace(/-/g, '') + '-' + String(db.omnichannel_orders.length + 1).padStart(2, '0')));
      const srcVal = String(d.sumber !== undefined ? d.sumber : (d.channel !== undefined ? d.channel : ((existingOmni && (existingOmni.sumber || existingOmni.channel)) || 'Resep WA')));
      const alamatVal = String(d.alamat_kirim !== undefined ? d.alamat_kirim : (d.alamat !== undefined ? d.alamat : ((existingOmni && (existingOmni.alamat_kirim !== undefined && existingOmni.alamat_kirim !== '' ? existingOmni.alamat_kirim : existingOmni.alamat)) || 'Ambil di Apotek')));
      const kurirVal = String(d.kurir !== undefined ? d.kurir : ((existingOmni && existingOmni.kurir) || 'Ambil di Apotek'));
      const catVal = d.catatan_resep !== undefined ? d.catatan_resep : (d.catatan !== undefined ? d.catatan : ((existingOmni && (existingOmni.catatan_resep !== undefined ? existingOmni.catatan_resep : existingOmni.catatan)) || ''));
      const rawWaIn = d.no_wa !== undefined ? d.no_wa : ((existingOmni && existingOmni.no_wa) || '');
      const ord = {
        id_order: idOrder,
        no_order: noOrder,
        tanggal: d.tanggal !== undefined ? d.tanggal : ((existingOmni && existingOmni.tanggal) || nowIso),
        cabang_id: ordCab,
        sumber: srcVal,
        channel: srcVal,
        nama_pelanggan: d.nama_pelanggan !== undefined ? d.nama_pelanggan : ((existingOmni && existingOmni.nama_pelanggan) || 'Pelanggan'),
        no_wa: d.no_wa !== undefined ? _demoHp62(rawWaIn) : ((existingOmni && existingOmni.no_wa) || ''),
        alamat_kirim: alamatVal,
        alamat: alamatVal,
        kurir: kurirVal,
        biaya_kirim: ongkir,
        ongkir: ongkir,
        items_json: itemsJsonVal,
        catatan_resep: catVal,
        catatan: catVal,
        status_order: !isSupervisorOmniD ? (existingOmni ? existingOmni.status_order : 'BARU') : (d.status_order !== undefined ? d.status_order : ((existingOmni && existingOmni.status_order) || 'BARU')),
        no_invoice_pos: !isSupervisorOmniD ? (existingOmni ? (existingOmni.no_invoice_pos || '') : '') : (d.no_invoice_pos !== undefined ? d.no_invoice_pos : ((existingOmni && existingOmni.no_invoice_pos) || '')),
        total_estimasi: !isSupervisorOmniD ? (existingOmni ? Number(existingOmni.total_estimasi || 0) : totalEst) : totalEst,
        petugas_id: userNama,
        handled_by: userNama,
        updated_at: nowIso
      };
      if (existingOmni && !isSupervisorOmniD) {
        ord.subtotal = Number(existingOmni.subtotal !== undefined && existingOmni.subtotal !== '' ? existingOmni.subtotal : subValD);
      } else if (pricingChangedD || !existingOmni || !existingOmni.subtotal) {
        ord.subtotal = subValD;
      } else {
        ord.subtotal = Number(existingOmni.subtotal);
      }
      if (d.metode_kirim !== undefined) {
        ord.metode_kirim = String(d.metode_kirim);
      } else if (existingOmni && existingOmni.metode_kirim !== undefined) {
        ord.metode_kirim = existingOmni.metode_kirim;
      }
      if (existingOmni) {
        Object.assign(existingOmni, ord);
      } else {
        db.omnichannel_orders.unshift(ord);
      }
      db.epoch++;
      saveDb(db);
      return { item: Object.assign({}, existingOmni || ord) };
    }
    if (action === 'omni.updateStatus') {
      const idOrderUp = String((d && d.id_order) || '');
      const nextStatusUp = String((d && d.status_order) || '');
      if (!idOrderUp || !nextStatusUp) {
        const eMissUp = new Error('ID Order dan status baru wajib diisi.');
        eMissUp.statusCode = 400;
        throw eMissUp;
      }
      const ord = (db.omnichannel_orders || []).find((x) => x.id_order === idOrderUp);
      if (!ord) {
        const eNfOrd = new Error('Pesanan tidak ditemukan: ' + idOrderUp);
        eNfOrd.statusCode = 404;
        throw eNfOrd;
      }
      if (role !== 'Pemilik' && ord.cabang_id && String(ord.cabang_id) !== cabang) {
        const eCrossOrd = new Error('AKSES DITOLAK: Order omnichannel milik cabang lain.');
        eCrossOrd.statusCode = 403;
        throw eCrossOrd;
      }
      const isSupervisorOmniStD = (role === 'Pemilik' || role === 'APJ');
      const curStD = String(ord.status_order || 'BARU').trim().toUpperCase();
      const nextStUpD = String(nextStatusUp || '').trim().toUpperCase();
      if (!isSupervisorOmniStD) {
        if (d.no_invoice_pos !== undefined && String(d.no_invoice_pos || '').trim() !== String(ord.no_invoice_pos || '').trim()) {
          const eInvSt = new Error('AKSES DITOLAK: Hanya Pemilik/APJ yang dapat mengubah nomor invoice POS pesanan.');
          eInvSt.statusCode = 403;
          throw eInvSt;
        }
        if ((nextStUpD === 'SELESAI' || nextStUpD === 'BATAL') && nextStUpD !== curStD) {
          const eTermTo = new Error('AKSES DITOLAK: Hanya Pemilik/APJ yang dapat mengubah status pesanan ke ' + nextStUpD + '.');
          eTermTo.statusCode = 403;
          throw eTermTo;
        }
      }
      if ((curStD === 'SELESAI' || curStD === 'BATAL') && nextStUpD !== curStD) {
        if (!isSupervisorOmniStD) {
          const eTermFrom = new Error('AKSES DITOLAK: Status pesanan final (' + curStD + ') hanya dapat diubah oleh Pemilik/APJ.');
          eTermFrom.statusCode = 403;
          throw eTermFrom;
        }
        if (!String((d && (d.alasan || d.reason || d.catatan_revisi)) || '').trim()) {
          const eTermNoR = new Error('Alasan wajib diisi untuk mengubah status pesanan yang sudah ' + curStD + '.');
          eTermNoR.statusCode = 409;
          throw eTermNoR;
        }
      }
      ord.status_order = nextStatusUp;
      if (d.kurir !== undefined) ord.kurir = d.kurir;
      if (d.no_invoice_pos) ord.no_invoice_pos = d.no_invoice_pos;
      ord.handled_by = userNama;
      ord.updated_at = nowIso;
      if (d.kirim_wa && _demoHpValid(ord.no_wa)) {
        const labelMap = {
          DIRACIK_APJ: 'sedang disiapkan & diperiksa oleh Apoteker',
          SIAP_DIAMBIL: 'sudah siap diambil di kasir Apotek ONS Farma',
          SIAP_KIRIM: 'pesanan sedang dikemas dan siap dikirim kurir',
          DIKIRIM_KURIR: 'sedang dalam pengiriman oleh kurir',
          SELESAI: 'telah selesai diterima di kasir apotek. Semoga lekas sembuh!',
          BATAL: 'dibatalkan oleh Apotek ONS Farma'
        };
        const nextStatusKey = String(nextStatusUp || '').trim().toUpperCase();
        const statusText = labelMap[nextStatusKey] || nextStatusUp;
        const msgWa = nextStatusKey === 'SIAP_KIRIM'
          ? ('Update Pesanan *' + ord.no_order + '* Apotek ONS Farma: ' + statusText + '.')
          : ('Update Pesanan *' + ord.no_order + '* Apotek ONS Farma: Pesanan Anda ' + statusText + '.');
        const antIdOm = 'NTF-' + Date.now().toString().slice(-5);
        const ordCab = String(ord.cabang_id || cabang || 'ONS-01').trim() || 'ONS-01';
        const waDest = _demoHp62(ord.no_wa);
        if (!Array.isArray(db.antrian_notif)) db.antrian_notif = [];
        db.antrian_notif.unshift({
          id_antrian: antIdOm, id_notif: antIdOm, cabang_id: ordCab, dibuat_pada: nowIso, created_at: nowIso,
          kanal: 'WA', channel: 'WA', tujuan: waDest, no_hp: waDest, nama_penerima: ord.nama_pelanggan,
          subjek: 'Update Order ' + ord.no_order, event: 'OMNI_STATUS', jenis_event: 'OMNI_STATUS',
          ref_id: idOrderUp, referensi_id: idOrderUp,
          pesan: msgWa,
          status: 'ANTRI', percobaan: 0, respon: '', catatan_error: '', dikirim_pada: '', sent_at: ''
        });
      }
      db.epoch++;
      saveDb(db);
      return { item: ord };
    }
    if (action === 'crm.list') return { items: (db.crm_kontak || []).filter(matchListBranch) };
    if (action === 'crm.sync') {
      if (!Array.isArray(db.crm_kontak)) db.crm_kontak = [];
      const normPhone62 = (raw) => {
        const clean = String(raw || '').replace(/[^0-9]/g, '');
        if (!clean || clean.length < 7) return '';
        if (clean.startsWith('0')) return '62' + clean.slice(1);
        if (clean.startsWith('62')) return clean;
        if (clean.startsWith('8')) return '62' + clean;
        return clean;
      };
      const isOwnerAllCrm = role === 'Pemilik' && String((d && d.cabang_id) || '').trim().toUpperCase() === 'ALL';
      const syncBrCrm = isOwnerAllCrm ? 'ALL' : cabang;
      const seen = new Set(db.crm_kontak.map((c) => {
        const cc = String(c.cabang_id || 'ONS-01').trim() || 'ONS-01';
        const wp = normPhone62(c.no_wa_62 || c.no_wa);
        return wp ? (cc + '|' + wp) : '';
      }).filter(Boolean));
      let added = 0;
      (db.members || []).forEach((m) => {
        const mCab = String(m.cabang_id || 'ONS-01').trim() || 'ONS-01';
        if (syncBrCrm !== 'ALL' && mCab !== syncBrCrm) return;
        const p62 = normPhone62(m.no_hp);
        const p08 = p62.startsWith('62') ? ('0' + p62.slice(2)) : p62;
        if (p62 && !seen.has(mCab + '|' + p62)) {
          seen.add(mCab + '|' + p62);
          db.crm_kontak.push({ id_kontak: 'CRM-' + Date.now().toString().slice(-4) + added, cabang_id: mCab, nama: m.nama_pasien, no_wa_08: p08, no_wa_62: p62, segmen: (String(m.program_prb || '').includes('RUTIN') || String(m.program_prb || '').includes('PRB')) ? 'TERAPI_RUTIN' : 'UMUM', sumber: 'MEMBER_PRB_KRONIS', ref_id: m.id_member || '', catatan_medis: m.penyakit_kronis || '-', status_aktif: 'OPT_IN', tgl_gabung: isoToday, terakhir_dikirim: '' });
          added++;
        }
      });
      (db.omnichannel_orders || []).forEach((o) => {
        const oCab = String(o.cabang_id || 'ONS-01').trim() || 'ONS-01';
        if (syncBrCrm !== 'ALL' && oCab !== syncBrCrm) return;
        const p62 = normPhone62(o.no_wa);
        const p08 = p62.startsWith('62') ? ('0' + p62.slice(2)) : p62;
        if (p62 && !seen.has(oCab + '|' + p62)) {
          seen.add(oCab + '|' + p62);
          db.crm_kontak.push({ id_kontak: 'CRM-' + Date.now().toString().slice(-4) + added, cabang_id: oCab, nama: o.nama_pelanggan || 'Pelanggan Online', no_wa_08: p08, no_wa_62: p62, segmen: 'ONLINE', sumber: 'OMNICHANNEL_ORDER', ref_id: o.id_order || '', catatan_medis: o.alamat || o.catatan || 'Pembeli E-Apotek', status_aktif: 'OPT_IN', tgl_gabung: isoToday, terakhir_dikirim: '' });
          added++;
        }
      });
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { synced: added, total: db.crm_kontak.length };
    }
    if (action === 'crm.save') {
      if (!Array.isArray(db.crm_kontak)) db.crm_kontak = [];
      const raw = String(d.no_wa || '').replace(/[^0-9]/g, '');
      const p62 = !raw ? '' : (raw.startsWith('0') ? ('62' + raw.slice(1)) : (raw.startsWith('62') ? raw : ('62' + raw)));
      if (!d.nama || !p62 || p62.length < 8) {
        const eCrm = new Error('Nama dan nomor WA wajib diisi.');
        eCrm.statusCode = 400;
        throw eCrm;
      }
      const p08 = p62.startsWith('62') ? ('0' + p62.slice(2)) : p62;
      const reqId = String(d.id_kontak || '').trim();
      const byId = reqId ? db.crm_kontak.find((x) => String(x.id_kontak || '') === reqId) : null;
      if (byId && role !== 'Pemilik' && (String(byId.cabang_id || 'ONS-01').trim() || 'ONS-01') !== cabang) {
        const eCrmBr = new Error('AKSES DITOLAK: Kontak CRM milik cabang lain.');
        eCrmBr.statusCode = 403;
        throw eCrmBr;
      }
      const reqCrmCabRaw = (d && d.cabang_id !== undefined && d.cabang_id !== null) ? String(d.cabang_id).trim() : '';
      const hasExplicitSpecificCrmCab = Boolean(reqCrmCabRaw && reqCrmCabRaw.toUpperCase() !== 'ALL');
      const routerCrmCab = (_demoRouterBranch && _demoRouterBranch.toUpperCase() !== 'ALL') ? _demoRouterBranch : '';
      const targetCabCrm = (byId && byId.cabang_id && !hasExplicitSpecificCrmCab)
        ? String(byId.cabang_id).trim()
        : (hasExplicitSpecificCrmCab ? reqCrmCabRaw : (routerCrmCab || cabang));
      const _normWa62Crm = (v) => {
        const dg = String(v || '').replace(/[^0-9]/g, '');
        if (!dg) return '';
        if (dg.startsWith('0')) return '62' + dg.slice(1);
        if (dg.startsWith('62')) return dg;
        return '62' + dg;
      };
      const byWa = db.crm_kontak.find((x) => _normWa62Crm(x.no_wa_62 || x.no_wa || x.no_wa_08 || '') === p62 && (String(x.cabang_id || 'ONS-01').trim() || 'ONS-01') === targetCabCrm);
      const existingRow = byId || byWa || null;
      const existingIsOptOut = Boolean(existingRow && (String(existingRow.opt_out || '').trim().toUpperCase() === 'YA' || String(existingRow.status_aktif || '').trim().toUpperCase() === 'OPT_OUT'));
      const reqOptOutUp = (d.opt_out !== undefined && d.opt_out !== null && String(d.opt_out).trim() !== '') ? String(d.opt_out).trim().toUpperCase() : '';
      const reqStatusAktifUp = (d.status_aktif !== undefined && d.status_aktif !== null && String(d.status_aktif).trim() !== '') ? String(d.status_aktif).trim().toUpperCase() : '';
      const nextOptOut = (!byId && existingIsOptOut)
        ? 'YA'
        : (reqOptOutUp === 'YA'
          ? 'YA'
          : (reqOptOutUp === 'TIDAK'
            ? 'TIDAK'
            : (reqStatusAktifUp === 'OPT_OUT'
              ? 'YA'
              : (reqStatusAktifUp === 'OPT_IN'
                ? 'TIDAK'
                : (existingIsOptOut ? 'YA' : 'TIDAK')))));
      const nextStatusAktif = nextOptOut === 'YA' ? 'OPT_OUT' : 'OPT_IN';
      const crmCatVal = d.catatan_medis !== undefined ? d.catatan_medis : (d.catatan !== undefined ? d.catatan : ((existingRow && (existingRow.catatan_medis || existingRow.catatan)) || ''));
      const item = Object.assign({}, existingRow || {}, {
        id_kontak: existingRow ? existingRow.id_kontak : (reqId || ('CRM-' + Date.now().toString().slice(-5))),
        cabang_id: targetCabCrm,
        nama: d.nama,
        no_wa: p62,
        no_wa_08: p08,
        no_wa_62: p62,
        segmen: d.segmen || (existingRow && existingRow.segmen) || 'UMUM',
        catatan: crmCatVal,
        catatan_medis: crmCatVal,
        status_aktif: nextStatusAktif,
        opt_out: nextOptOut,
        tgl_gabung: (existingRow && existingRow.tgl_gabung) || isoToday,
        terakhir_dikirim: (existingRow && existingRow.terakhir_dikirim) || ''
      });
      if (existingRow) {
        const cIdx = db.crm_kontak.indexOf(existingRow);
        db.crm_kontak[cIdx] = item;
      } else {
        db.crm_kontak.unshift(item);
      }
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { item: maskRow(item, role) };
    }
    if (action === 'crm.toggleOptOut') {
      const c = (db.crm_kontak || []).find((x) => x.id_kontak === d.id_kontak);
      if (!c) {
        const errCrmNotFound = new Error('Kontak CRM tidak ditemukan.');
        errCrmNotFound.statusCode = 404;
        throw errCrmNotFound;
      }
      if (role !== 'Pemilik' && (String(c.cabang_id || 'ONS-01').trim() || 'ONS-01') !== cabang) {
        const eOptBr = new Error('AKSES DITOLAK: Kontak CRM milik cabang lain.');
        eOptBr.statusCode = 403;
        throw eOptBr;
      }
      const curOut = String(c.opt_out || 'TIDAK').toUpperCase() === 'YA' || String(c.status_aktif || '').toUpperCase() === 'OPT_OUT';
      const nextActive = curOut ? 'OPT_IN' : 'OPT_OUT';
      c.status_aktif = nextActive;
      c.opt_out = (nextActive === 'OPT_IN' || nextActive === 'AKTIF') ? 'TIDAK' : 'YA';
      c.diperbarui_pada = nowIso;
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { ok: true, id_kontak: c.id_kontak, opt_out: c.opt_out, status_aktif: c.status_aktif, item: c };
    }
    if (action === 'crm.blastWa') {
      const templatePesan = String((d && d.pesan) || '').trim();
      if (!templatePesan) {
        const eMsg = new Error('Teks pesan broadcast tidak boleh kosong.');
        eMsg.statusCode = 400;
        throw eMsg;
      }
      const segReq = String((d && d.segmen) || 'SEMUA').trim();
      const normPhoneDemo = (rawHp) => {
        let dig = String(rawHp || '').replace(/[^0-9]/g, '');
        if (dig.startsWith('0')) dig = '62' + dig.slice(1);
        else if (dig.startsWith('8')) dig = '62' + dig;
        return /^62\d{7,13}$/.test(dig) ? dig : '';
      };
      const reqCabBlastD = String((d && d.cabang_id) || _demoRouterBranch || (tokenPayload && tokenPayload.branch) || 'ONS-01').trim();
      const isOwnerAllBlast = role === 'Pemilik' && reqCabBlastD.toUpperCase() === 'ALL';
      const blastBrDemo = isOwnerAllBlast ? 'ALL' : cabang;
      const _matchDemoCrmSegmen = (rowSeg, reqSeg) => {
        const req = String(reqSeg || 'SEMUA').trim().toUpperCase();
        if (!req || req === 'SEMUA') return true;
        const rs = String(rowSeg || '').trim().toUpperCase();
        if (!rs) return false;
        if (rs === req) return true;
        const tokens = rs.split(/[,;|]+/).map((s) => s.trim()).filter(Boolean);
        if (tokens.includes(req)) return true;
        if (req === 'TERAPI_RUTIN' && (rs === 'TERAPI_RUTIN' || rs.includes('PRB') || rs.includes('KRONIS'))) return true;
        if ((req === 'PRB_KRONIS' || req === 'PRB' || req === 'KRONIS') && (rs.includes('PRB') || rs.includes('KRONIS') || rs === 'TERAPI_RUTIN')) return true;
        if ((req === 'ONLINE' || req === 'OMNICHANNEL') && (rs === 'OMNICHANNEL' || rs.includes('ONLINE'))) return true;
        return false;
      };
      const contacts = (db.crm_kontak || []).filter((c) => {
        if (!c) return false;
        if (blastBrDemo !== 'ALL' && (String(c.cabang_id || 'ONS-01').trim() || 'ONS-01') !== blastBrDemo) return false;
        if (String(c.opt_out || 'TIDAK').toUpperCase() === 'YA' || String(c.status_aktif || '').toUpperCase() === 'OPT_OUT') return false;
        if (!normPhoneDemo(c.no_wa_62 || c.no_wa || c.no_hp)) return false;
        return _matchDemoCrmSegmen(c.segmen, segReq);
      }).slice().sort((a, b) => {
        const aId = String((a && a.id_kontak) || '');
        const bId = String((b && b.id_kontak) || '');
        return aId === bId ? 0 : (aId < bId ? -1 : 1);
      });
      if (!contacts.length) {
        const eNoC = new Error('Tidak ada kontak valid (non Opt-Out) pada segmen tersebut.');
        eNoC.statusCode = 400;
        throw eNoC;
      }
      const rawLim = (d && d.limit !== undefined && d.limit !== null && d.limit !== '') ? Number(d.limit) : 100;
      if (!Number.isFinite(rawLim) || rawLim <= 0) {
        const eLim = new Error('Parameter limit broadcast wajib berupa angka valid > 0.');
        eLim.statusCode = 400;
        throw eLim;
      }
      const rawOff = (d && d.offset !== undefined && d.offset !== null && d.offset !== '') ? Number(d.offset) : 0;
      if (!Number.isFinite(rawOff) || rawOff < 0) {
        const eOff = new Error('Parameter offset broadcast wajib berupa angka valid >= 0.');
        eOff.statusCode = 400;
        throw eOff;
      }
      const offsetBlast = Math.max(0, Math.floor(rawOff));
      const maxPerBlast = Math.min(250, Math.max(1, Math.floor(rawLim)));
      const afterIdDemo = String((d && (d.after_id !== undefined && d.after_id !== null ? d.after_id : d.last_id)) || '').trim();
      const remainingPoolDemo = afterIdDemo
        ? contacts.filter((c) => String((c && c.id_kontak) || '') > afterIdDemo)
        : contacts.slice(offsetBlast);
      const selected = remainingPoolDemo.slice(0, maxPerBlast);
      const blastId = 'BLW-' + Date.now().toString(36).toUpperCase();
      selected.forEach((c, idx) => {
        const safeNama = String(c.nama || 'Pelanggan');
        const safeSeg = String(c.segmen || '');
        const cCab = String(c.cabang_id || 'ONS-01').trim() || 'ONS-01';
        const body = templatePesan.replace(/\{nama\}/gi, safeNama).replace(/\{segmen\}/gi, safeSeg);
        db.antrian_notif.unshift({
          id_antrian: 'ANT-' + Date.now().toString().slice(-4) + idx,
          cabang_id: cCab,
          kanal: 'WA',
          tujuan: normPhoneDemo(c.no_wa_62 || c.no_wa || c.no_hp),
          nama_penerima: safeNama,
          subjek: 'Blast CRM ' + segReq,
          pesan: body,
          event: 'CRM_BLAST',
          ref_id: c.id_kontak || '',
          blast_id: blastId,
          status: 'ANTRI',
          percobaan: 0,
          respon: '',
          dibuat_pada: nowIso,
          dikirim_pada: ''
        });
      });
      if (selected.length) {
        db.epoch = Number(db.epoch || 1) + 1;
        saveDb(db);
      }
      const truncatedRemDemo = Math.max(0, remainingPoolDemo.length - selected.length);
      const nextOffDemo = afterIdDemo ? 0 : (truncatedRemDemo > 0 ? (offsetBlast + selected.length) : 0);
      const lastIdKontakDemo = selected.length ? String(selected[selected.length - 1].id_kontak || '') : '';
      const nextAfterIdDemo = truncatedRemDemo > 0 ? lastIdKontakDemo : '';
      return {
        queued: selected.length,
        offset: offsetBlast,
        next_offset: nextOffDemo,
        after_id: afterIdDemo,
        next_after_id: nextAfterIdDemo,
        last_id_kontak: lastIdKontakDemo,
        total_matched: contacts.length,
        total_matching: contacts.length,
        truncated_remaining: truncatedRemDemo,
        queue_cap: maxPerBlast,
        blast_id: blastId,
        segmen: segReq
      };
    }
    if (action === 'notif.list') {
      const items = (db.antrian_notif || []).filter(matchListBranch).map((q) => {
        const dibuat = q.dibuat_pada || q.created_at || '';
        const dikirim = q.dikirim_pada || q.sent_at || '';
        const ev = q.event || q.jenis_event || 'UMUM';
        const errTxt = q.respon || q.catatan_error || '';
        return Object.assign({}, q, {
          id_antrian: q.id_antrian || q.id_notif || '',
          cabang_id: String(q.cabang_id || 'ONS-01').trim() || 'ONS-01',
          kanal: q.kanal || q.channel || 'WA',
          status: String(q.status || 'ANTRI').toUpperCase(),
          dibuat_pada: dibuat,
          created_at: dibuat,
          dikirim_pada: dikirim,
          sent_at: dikirim,
          event: ev,
          jenis_event: ev,
          ref_id: q.ref_id || q.referensi_id || '',
          respon: errTxt,
          catatan_error: errTxt
        });
      });
      return { items };
    }
    if (action === 'notif.processQueue') {
      let sent = 0;
      let optOutCancelledD = 0;
      const optOutByIdD = new Set();
      const optOutByCabWaD = new Set();
      (db.crm_kontak || []).forEach((c) => {
        if (!c) return;
        const isOut = String(c.opt_out || '').trim().toUpperCase() === 'YA' || String(c.status_aktif || '').trim().toUpperCase() === 'OPT_OUT';
        if (!isOut) return;
        if (c.id_kontak) optOutByIdD.add(String(c.id_kontak));
        const cCabD = String(c.cabang_id || _demoDefBranch()).trim() || _demoDefBranch();
        const cCabKeyD = cCabD.toUpperCase() === 'ALL' ? 'ALL' : cCabD;
        const hpD = _demoHp62(c.no_wa_62 || c.no_wa || c.no_wa_08 || '');
        if (hpD) {
          optOutByCabWaD.add(cCabKeyD + '|' + hpD);
        }
      });
      const sentByRefD = {};
      const sentByWaD = {};
      (db.antrian_notif || []).forEach((q) => {
        if (String(q.status || 'ANTRI').toUpperCase() === 'ANTRI') {
          const evD = String(q.event || q.jenis_event || '');
          const qCabD = String(q.cabang_id || _demoDefBranch()).trim() || _demoDefBranch();
          const qWaD = _demoHp62(q.tujuan || q.no_hp || '');
          const refD = String(q.ref_id || q.referensi_id || '');
          if (/^(?:CRM_BLAST|REMINDER_)/i.test(evD)) {
            if ((refD && optOutByIdD.has(refD)) || (qWaD && (optOutByCabWaD.has(qCabD + '|' + qWaD) || optOutByCabWaD.has('ALL|' + qWaD)))) {
              q.status = 'DIBATALKAN_OPT_OUT';
              q.respon = 'Dibatalkan otomatis: kontak memilih Opt-Out WA';
              q.dikirim_pada = nowIso;
              optOutCancelledD++;
              return;
            }
          }
          q.status = 'TERKIRIM';
          q.percobaan = Number(q.percobaan || 0) + 1;
          q.sent_at = nowIso;
          q.dikirim_pada = nowIso;
          sent++;
          if (String(q.kanal || q.channel || 'WA').toUpperCase() === 'WA') {
            if (refD) sentByRefD[refD] = (sentByRefD[refD] || 0) + 1;
            if (qWaD) {
              sentByWaD[qCabD + '|' + qWaD] = (sentByWaD[qCabD + '|' + qWaD] || 0) + 1;
              if (!q.cabang_id) sentByWaD[qWaD] = (sentByWaD[qWaD] || 0) + 1;
            }
          }
        }
      });
      if (sent > 0) {
        (db.crm_kontak || []).forEach((c) => {
          if (!c) return;
          const cCabD = String(c.cabang_id || 'ONS-01').trim() || 'ONS-01';
          const cWaD = _demoHp62(c.no_wa_62 || c.no_wa || c.no_wa_08 || '');
          const addD = (c.id_kontak && sentByRefD[String(c.id_kontak)]) || (cWaD && (sentByWaD[cCabD + '|' + cWaD] || (!c.cabang_id && sentByWaD[cWaD]))) || 0;
          if (addD > 0) {
            c.jumlah_pesan = Number(c.jumlah_pesan || 0) + addD;
            c.terakhir_dihubungi = nowIso;
            c.diperbarui_pada = nowIso;
          }
        });
      }
      if (sent > 0 || optOutCancelledD > 0) {
        db.epoch = Number(db.epoch || 1) + 1;
        saveDb(db);
      }
      return { ok: true, processed: sent + optOutCancelledD, sent, terkirim: sent, cancelled_opt_out: optOutCancelledD, gagal: 0, mode: 'DEMO_SIMULASI' };
    }
    if (action === 'struk.templates') return { items: (db.st_template || []).filter((t) => !t || String(t.aktif || 'YA').toUpperCase() === 'YA') };
    if (action === 'struk.saveTemplate') {
      const defBrStruk = _demoDefBranch();
      const reqBrRawStruk = rawReqCabangBeforeClamp || ((d && d.cabang_id) ? String(d.cabang_id).trim() : '');
      const reqBrStruk = (reqBrRawStruk && reqBrRawStruk.toUpperCase() !== 'ALL') ? reqBrRawStruk : '';
      if (role !== 'Pemilik' && !(role === 'APJ' && cabang === defBrStruk && (!reqBrStruk || reqBrStruk === defBrStruk))) {
        const eStruk = new Error('AKSES DITOLAK: Template struk thermal global hanya dapat diubah oleh Pemilik atau APJ Cabang Utama (' + defBrStruk + ').');
        eStruk.statusCode = 403;
        throw eStruk;
      }
      if (!d || !String(d.template_teks || '').trim()) {
        const eTpl = new Error('Isi teks template struk wajib ada.');
        eTpl.statusCode = 400;
        throw eTpl;
      }
      const kodeStruk = String(d.kode || 'STRUK_POS_58MM');
      const existingRowStruk = (db.st_template || []).find((t) => t.kode === kodeStruk) || null;
      const idx = existingRowStruk ? db.st_template.indexOf(existingRowStruk) : -1;
      const widthNum = (d.lebar_mm !== undefined && d.lebar_mm !== '') ? Number(d.lebar_mm) : Number((existingRowStruk && existingRowStruk.lebar_mm) || 58);
      const safeWidth = (Number.isFinite(widthNum) && widthNum >= 40 && widthNum <= 120) ? widthNum : 58;
      const tpl = {
        id_tpl: d.id_tpl || (existingRowStruk && existingRowStruk.id_tpl) || ('TPL-' + Date.now().toString().slice(-4)),
        kode: kodeStruk,
        nama: d.nama || (existingRowStruk && existingRowStruk.nama) || 'Struk Kasir Custom',
        lebar_mm: safeWidth,
        template_teks: String(d.template_teks),
        aktif: 'YA',
        updated_at: isoToday
      };
      if (idx >= 0) db.st_template[idx] = tpl;
      else db.st_template.push(tpl);
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      return { item: tpl };
    }

    if (action === 'profil.get') {
      const targetProfBr = (role === 'Pemilik' && d && d.cabang_id && String(d.cabang_id).toUpperCase() !== 'ALL')
        ? String(d.cabang_id).trim()
        : cabang;
      return _sanitizeDemoStoreProfileForRole(_getDemoStoreProfile(db, targetProfBr), role, db);
    }
    if (action === 'profil.save') {
      const isOwnerProf = role === 'Pemilik';
      const targetProfBr = (isOwnerProf && d && d.cabang_id && String(d.cabang_id).toUpperCase() !== 'ALL')
        ? String(d.cabang_id).trim()
        : (cabang || 'ONS-01');
      const existingProf = _getDemoStoreProfile(db, targetProfBr);
      const isPartialCfgOnly = Boolean(d && (d.config_json !== undefined || d.public_access !== undefined) && d.nama_pemilik === undefined && d.nama_usaha === undefined);
      const resolvedOwnerName = isOwnerProf
        ? String(d.nama_pemilik !== undefined ? (d.nama_pemilik || existingProf.nama_pemilik || '') : (existingProf.nama_pemilik || '')).trim()
        : String(existingProf.nama_pemilik || d.nama_pemilik || '').trim();
      const resolvedStoreName = String(d.nama_usaha !== undefined ? (d.nama_usaha || existingProf.nama_usaha || '') : (existingProf.nama_usaha || '')).trim();
      if (!isPartialCfgOnly && (!resolvedOwnerName || !resolvedStoreName)) {
        const eProfReq = new Error('Nama Pemilik dan Nama Tempat Usaha wajib diisi.');
        eProfReq.statusCode = 400;
        throw eProfReq;
      }
      const safePayload = {};
      Object.keys(d || {}).forEach((k) => {
        if (d[k] !== undefined) safePayload[k] = d[k];
      });
      if (safePayload.qris_nmid !== undefined) safePayload.qris_nmid = String(safePayload.qris_nmid === null ? '' : safePayload.qris_nmid).trim();
      if (safePayload.qris_acquirer !== undefined) safePayload.qris_acquirer = String(safePayload.qris_acquirer === null ? '' : safePayload.qris_acquirer).trim();
      if (safePayload.qris_static_payload !== undefined) safePayload.qris_static_payload = String(safePayload.qris_static_payload === null ? '' : safePayload.qris_static_payload).trim();
      // Merge per-item apoteker_pendamping dengan existingProf agar field file_sipa yang omitted_local tidak terhapus
      (function () {
        const existingApList = Array.isArray(existingProf.apoteker_pendamping)
          ? existingProf.apoteker_pendamping
          : (() => { try { const p = JSON.parse(String(existingProf.apoteker_pendamping_json || '[]')); return Array.isArray(p) ? p : []; } catch (_) { return []; } })();
        let rawListInput = null;
        if (d && Array.isArray(d.apoteker_pendamping)) {
          rawListInput = d.apoteker_pendamping;
        } else if (d && d.apoteker_pendamping_json !== undefined) {
          const sAp = String(d.apoteker_pendamping_json || '[]').trim();
          try {
            const parsedAp = JSON.parse(sAp || '[]');
            rawListInput = Array.isArray(parsedAp) ? parsedAp : [];
          } catch (_) {
            const eApFmt = new Error('Format JSON Apoteker Pendamping tidak valid.');
            eApFmt.statusCode = 400;
            throw eApFmt;
          }
        }
        if (rawListInput !== null) {
          const mergedAp = rawListInput.slice(0, 4).map((it, idx) => {
            const o = it && typeof it === 'object' ? it : {};
            const ex = existingApList[idx] && typeof existingApList[idx] === 'object' ? existingApList[idx] : {};
            const mergedFileSipa = o.file_sipa !== undefined
              ? String(o.file_sipa === null ? '' : o.file_sipa).trim()
              : String(ex.file_sipa || '').trim();
            return Object.assign({}, ex, {
              nama: String(o.nama !== undefined ? o.nama : (ex.nama || '')).trim(),
              telp: String(o.telp !== undefined ? o.telp : (ex.telp || '')).trim(),
              email: String(o.email !== undefined ? o.email : (ex.email || '')).trim(),
              no_stra: String(o.no_stra !== undefined ? o.no_stra : (ex.no_stra || '')).trim(),
              no_sipa: String(o.no_sipa !== undefined ? o.no_sipa : (ex.no_sipa || '')).trim(),
              file_sipa: mergedFileSipa
            });
          });
          safePayload.apoteker_pendamping = mergedAp;
          safePayload.apoteker_pendamping_json = JSON.stringify(mergedAp);
        }
      })();
      if (!isPartialCfgOnly) {
        safePayload.nama_pemilik = resolvedOwnerName;
        safePayload.nama_usaha = resolvedStoreName;
      }
      if (!isOwnerProf) {
        [
          'nama_pemilik', 'jabatan_pemilik', 'wa_pemilik', 'email_pemilik', 'npwp_pemilik',
          'npwp_usaha', 'ktp_pemilik', 'bank_nama', 'bank_cabang', 'bank_akun_nama',
          'bank_nomor_rekening', 'qris_nmid', 'qris_acquirer', 'qris_static_payload',
          'public_access', 'file_npwp_usaha_url', 'file_npwp_usaha_name',
          'file_ktp_url', 'file_ktp_name', 'file_npwp_pemilik_url', 'file_npwp_pemilik_name',
          'file_buku_rekening_url', 'file_buku_rekening_name'
        ].forEach((k) => { delete safePayload[k]; });
      }
      const defBrProf = _demoDefBranch();
      const centralProfSave = Object.assign({}, defaultProfilUsaha(), (db && db.profil_usaha) || {});
      const centralStatusPkpSave = _normDemoStatusPkpVal(centralProfSave.status_pkp, 'NON_PKP');
      const canManageGlobalProf = Boolean(isOwnerProf || (role === 'APJ' && targetProfBr === defBrProf));
      const hasExplicitPkpProf = Boolean(safePayload.status_pkp !== undefined && safePayload.status_pkp !== null && String(safePayload.status_pkp).trim() !== '');
      const _parseDemoPkpBool = (v) => {
        if (typeof v === 'boolean') return v;
        if (typeof v === 'number') return v !== 0;
        const low = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
        if (!low || low === 'false' || low === '0' || low === 'no' || low === 'off' || low === 'tidak' || low === 'non_pkp') return false;
        return true;
      };
      if (!isOwnerProf && targetProfBr !== defBrProf && hasExplicitPkpProf) {
        if (_normDemoStatusPkpVal(safePayload.status_pkp, 'NON_PKP') !== centralStatusPkpSave) {
          const ePkpLock = new Error('Status PKP perusahaan adalah pengaturan pajak global dan hanya dapat diubah oleh Pemilik di Cabang Utama (' + defBrProf + ').');
          ePkpLock.statusCode = 403;
          throw ePkpLock;
        }
      }
      let inCfgSubmittedGlobalKeys = [];
      let submittedPembukuanPkpInput = false;
      let parsedInCfgObjDemo = null;
      if (canManageGlobalProf && hasExplicitPkpProf && safePayload.config_json === undefined) {
        const curCfgSync = _parseDemoProfileCfg(existingProf.config_json);
        curCfgSync.pembukuan_pkp = (_normDemoStatusPkpVal(safePayload.status_pkp, 'NON_PKP') === 'PKP');
        safePayload.config_json = JSON.stringify(curCfgSync);
      }
      if (safePayload.config_json !== undefined) {
        if (!isOwnerProf && role !== 'APJ') {
          safePayload.config_json = existingProf.config_json;
        } else {
          const existingCfgStr = typeof existingProf.config_json === 'string'
            ? existingProf.config_json
            : (existingProf.config_json ? JSON.stringify(existingProf.config_json) : '');
          let exCfg = {};
          if (existingCfgStr.trim()) {
            try {
              const pEx = JSON.parse(existingCfgStr);
              if (pEx && typeof pEx === 'object' && !Array.isArray(pEx)) exCfg = pEx;
            } catch (_) {}
          }
          let inCfg = {};
          let hadNonEmptyCfg = false;
          if (typeof safePayload.config_json === 'object') {
            if (safePayload.config_json !== null) {
              if (Array.isArray(safePayload.config_json)) {
                const eArr = new Error('Format config_json harus berupa objek JSON.');
                eArr.statusCode = 400;
                throw eArr;
              }
              inCfg = Object.assign({}, safePayload.config_json);
              hadNonEmptyCfg = true;
            }
          } else if (typeof safePayload.config_json === 'boolean' || typeof safePayload.config_json === 'number') {
            const eTyp = new Error('Format config_json harus berupa objek JSON.');
            eTyp.statusCode = 400;
            throw eTyp;
          } else {
            const rawCfgIn = safePayload.config_json === null ? '' : String(safePayload.config_json).trim();
            if (rawCfgIn.length > 45000) {
              const eBig = new Error('Ukuran konfigurasi sistem terlalu besar (>45.000 karakter) untuk satu sel.');
              eBig.statusCode = 400;
              throw eBig;
            }
            if (rawCfgIn) {
              hadNonEmptyCfg = true;
              let pIn;
              try { pIn = JSON.parse(rawCfgIn); } catch (_) {
                const eFmt = new Error('Format config_json tidak valid.');
                eFmt.statusCode = 400;
                throw eFmt;
              }
              if (!pIn || typeof pIn !== 'object' || Array.isArray(pIn)) {
                const eObj = new Error('Format config_json harus berupa objek JSON.');
                eObj.statusCode = 400;
                throw eObj;
              }
              inCfg = pIn;
            }
          }
          parsedInCfgObjDemo = inCfg;
          submittedPembukuanPkpInput = Object.prototype.hasOwnProperty.call(inCfg, 'pembukuan_pkp') && inCfg.pembukuan_pkp !== undefined;
          if (hasExplicitPkpProf && submittedPembukuanPkpInput) {
            const normPkpS = _normDemoStatusPkpVal(safePayload.status_pkp, 'NON_PKP');
            const pkpBoolD = _parseDemoPkpBool(inCfg.pembukuan_pkp);
            if ((normPkpS === 'PKP') !== pkpBoolD) {
              const ePkpConf = new Error('Konflik antara status_pkp dan config_json.pembukuan_pkp dalam satu permintaan.');
              ePkpConf.statusCode = 400;
              throw ePkpConf;
            }
          }
          const allowEmptyCustomRolesD = Boolean(
            (safePayload && (safePayload.allow_empty_custom_roles === true || safePayload.clear_custom_roles === true)) ||
            (inCfg && inCfg.__clear_custom_roles === true)
          );
          if (inCfg && Object.prototype.hasOwnProperty.call(inCfg, '__clear_custom_roles')) {
            delete inCfg.__clear_custom_roles;
          }
          inCfgSubmittedGlobalKeys = _DEMO_GLOBAL_PROFILE_CFG_KEYS.filter((gk) => {
            if (!Object.prototype.hasOwnProperty.call(inCfg, gk) || inCfg[gk] === undefined) return false;
            if (targetProfBr !== defBrProf && gk === 'custom_roles' && Array.isArray(inCfg[gk]) && inCfg[gk].length === 0 && !allowEmptyCustomRolesD) return false;
            return true;
          });
          const centralCfg = _parseDemoProfileCfg((db && db.profil_usaha && db.profil_usaha.config_json) || '');
          if (!isOwnerProf && targetProfBr !== defBrProf) {
            const hasGlobalWriteDiff = _DEMO_GLOBAL_PROFILE_CFG_KEYS.some((gk) => {
              if (!Object.prototype.hasOwnProperty.call(inCfg, gk) || inCfg[gk] === undefined) return false;
              if (!Object.prototype.hasOwnProperty.call(centralCfg, gk)) return true;
              return _canonDemoJsonVal(inCfg[gk]) !== _canonDemoJsonVal(centralCfg[gk]);
            });
            if (hasGlobalWriteDiff) {
              const eGlob = new Error('Pengaturan operasional global hanya dapat diubah oleh Pemilik atau APJ Cabang Utama (' + defBrProf + ').');
              eGlob.statusCode = 403;
              throw eGlob;
            }
          }
          const mergedCfg = Object.assign({}, exCfg, inCfg);
          if (canManageGlobalProf) {
            if (submittedPembukuanPkpInput && !hasExplicitPkpProf) {
              const pkpBoolOnly = _parseDemoPkpBool(inCfg.pembukuan_pkp);
              safePayload.status_pkp = pkpBoolOnly ? 'PKP' : 'NON_PKP';
              mergedCfg.pembukuan_pkp = pkpBoolOnly;
            } else if (hasExplicitPkpProf && !submittedPembukuanPkpInput) {
              mergedCfg.pembukuan_pkp = (_normDemoStatusPkpVal(safePayload.status_pkp, 'NON_PKP') === 'PKP');
              hadNonEmptyCfg = true;
            } else if (submittedPembukuanPkpInput) {
              mergedCfg.pembukuan_pkp = _parseDemoPkpBool(inCfg.pembukuan_pkp);
            }
          }
          if (targetProfBr !== defBrProf && !isOwnerProf) {
            _DEMO_GLOBAL_PROFILE_CFG_KEYS.forEach((gk) => {
              if (Object.prototype.hasOwnProperty.call(centralCfg, gk) && centralCfg[gk] !== undefined) mergedCfg[gk] = centralCfg[gk];
              else delete mergedCfg[gk];
            });
          } else if (targetProfBr !== defBrProf && isOwnerProf) {
            _DEMO_GLOBAL_PROFILE_CFG_KEYS.forEach((gk) => {
              const submittedThisKey = inCfgSubmittedGlobalKeys.indexOf(gk) !== -1 || (gk === 'pembukuan_pkp' && hasExplicitPkpProf);
              if (submittedThisKey) return;
              if (Object.prototype.hasOwnProperty.call(centralCfg, gk) && centralCfg[gk] !== undefined) mergedCfg[gk] = centralCfg[gk];
              else delete mergedCfg[gk];
            });
          }
          if (!isOwnerProf) {
            ['role_perms_overrides', 'custom_roles', 'qris_nmid', 'qris_acquirer', 'qris_static_payload'].forEach((govKey) => {
              if (Object.prototype.hasOwnProperty.call(exCfg, govKey)) mergedCfg[govKey] = exCfg[govKey];
              else delete mergedCfg[govKey];
            });
          }
          const cfgOutStr = (!hadNonEmptyCfg && !existingCfgStr.trim()) ? '' : (Object.keys(mergedCfg).length > 0 ? JSON.stringify(mergedCfg) : '');
          if (cfgOutStr.length > 45000) {
            const eBigOut = new Error('Ukuran konfigurasi sistem terlalu besar (>45.000 karakter) untuk satu sel.');
            eBigOut.statusCode = 400;
            throw eBigOut;
          }
          safePayload.config_json = cfgOutStr;
        }
      }
      const confName = isPartialCfgOnly
        ? (existingProf.dikonfirmasi_oleh || existingProf.nama_pemilik)
        : ((isOwnerProf || /hendra\s+wijaya/i.test(String(userNama || '')))
          ? String(safePayload.nama_pemilik || existingProf.nama_pemilik || '').trim()
          : (existingProf.terkonfirmasi === 'YA' && existingProf.dikonfirmasi_oleh ? existingProf.dikonfirmasi_oleh : (userNama || existingProf.nama_pemilik)));
      if (safePayload.status_pkp !== undefined && String(safePayload.status_pkp).trim() !== '') {
        safePayload.status_pkp = _normDemoStatusPkpVal(safePayload.status_pkp, 'NON_PKP');
      }
      if (targetProfBr !== defBrProf && !isOwnerProf) {
        safePayload.status_pkp = centralStatusPkpSave;
      } else if (targetProfBr !== defBrProf && isOwnerProf && !hasExplicitPkpProf && !submittedPembukuanPkpInput) {
        safePayload.status_pkp = centralStatusPkpSave;
      }
      const next = Object.assign({}, existingProf, safePayload, {
        cabang_id: targetProfBr,
        terkonfirmasi: (safePayload.terkonfirmasi === false || safePayload.terkonfirmasi === 'BELUM') ? 'BELUM' : 'YA',
        dikonfirmasi_oleh: confName,
        dikonfirmasi_pada: ((isPartialCfgOnly || (!isOwnerProf && existingProf.terkonfirmasi === 'YA')) && existingProf.dikonfirmasi_pada) ? existingProf.dikonfirmasi_pada : nowIso,
        updated_at: nowIso
      });
      const defBrSave = _demoDefBranch();
      const rawInCfgNmid = (parsedInCfgObjDemo && Object.prototype.hasOwnProperty.call(parsedInCfgObjDemo, 'qris_nmid')) ? parsedInCfgObjDemo.qris_nmid : undefined;
      const hasOwnerNmidFieldD = Boolean(isOwnerProf && ((d && Object.prototype.hasOwnProperty.call(d, 'qris_nmid')) || rawInCfgNmid !== undefined));
      const rawInCfgAcqD = (parsedInCfgObjDemo && Object.prototype.hasOwnProperty.call(parsedInCfgObjDemo, 'qris_acquirer')) ? parsedInCfgObjDemo.qris_acquirer : undefined;
      const hasOwnerAcqFieldD = Boolean(isOwnerProf && ((d && Object.prototype.hasOwnProperty.call(d, 'qris_acquirer')) || rawInCfgAcqD !== undefined));
      const rawInCfgStaticD = (parsedInCfgObjDemo && Object.prototype.hasOwnProperty.call(parsedInCfgObjDemo, 'qris_static_payload')) ? parsedInCfgObjDemo.qris_static_payload : undefined;
      const hasOwnerStaticFieldD = Boolean(isOwnerProf && ((d && Object.prototype.hasOwnProperty.call(d, 'qris_static_payload')) || rawInCfgStaticD !== undefined));
      if (hasOwnerNmidFieldD) {
        const resolvedNmidSaveD = String((d && Object.prototype.hasOwnProperty.call(d, 'qris_nmid')) ? (d.qris_nmid == null ? '' : d.qris_nmid) : (rawInCfgNmid == null ? '' : rawInCfgNmid)).trim();
        next.qris_nmid = resolvedNmidSaveD;
        const nmidCfgD = _parseDemoProfileCfg(next.config_json);
        if (resolvedNmidSaveD) nmidCfgD.qris_nmid = resolvedNmidSaveD;
        else delete nmidCfgD.qris_nmid;
        next.config_json = Object.keys(nmidCfgD).length ? JSON.stringify(nmidCfgD) : '';
        if (!db._secrets_raw || typeof db._secrets_raw !== 'object') db._secrets_raw = {};
        if (!db.secrets || typeof db.secrets !== 'object') db.secrets = {};
        if (resolvedNmidSaveD) {
          db._secrets_raw.QRIS_MERCHANT_NMID = resolvedNmidSaveD;
          db.secrets.QRIS_MERCHANT_NMID = resolvedNmidSaveD.length <= 8 ? '••••••' : (resolvedNmidSaveD.slice(0, 4) + '••••••' + resolvedNmidSaveD.slice(-3));
        } else {
          delete db._secrets_raw.QRIS_MERCHANT_NMID;
          db.secrets.QRIS_MERCHANT_NMID = '';
        }
        const applyNmidBranchSync = (pTarget) => {
          if (!pTarget || typeof pTarget !== 'object') return;
          pTarget.qris_nmid = resolvedNmidSaveD;
          const pCfg = _parseDemoProfileCfg(pTarget.config_json);
          if (resolvedNmidSaveD) pCfg.qris_nmid = resolvedNmidSaveD;
          else delete pCfg.qris_nmid;
          pTarget.config_json = Object.keys(pCfg).length ? JSON.stringify(pCfg) : '';
          pTarget.updated_at = nowIso;
        };
        if (db.profil_usaha && typeof db.profil_usaha === 'object') applyNmidBranchSync(db.profil_usaha);
        if (db.store_profile && typeof db.store_profile === 'object') applyNmidBranchSync(db.store_profile);
        if (db.profil_usaha_branches && typeof db.profil_usaha_branches === 'object') {
          Object.keys(db.profil_usaha_branches).forEach((bk) => applyNmidBranchSync(db.profil_usaha_branches[bk]));
        }
      }
      if (hasOwnerAcqFieldD || hasOwnerStaticFieldD) {
        const resolvedAcqSaveD = hasOwnerAcqFieldD
          ? String((d && Object.prototype.hasOwnProperty.call(d, 'qris_acquirer')) ? (d.qris_acquirer == null ? '' : d.qris_acquirer) : (rawInCfgAcqD == null ? '' : rawInCfgAcqD)).trim()
          : String(next.qris_acquirer || '').trim();
        const resolvedStaticSaveD = hasOwnerStaticFieldD
          ? String((d && Object.prototype.hasOwnProperty.call(d, 'qris_static_payload')) ? (d.qris_static_payload == null ? '' : d.qris_static_payload) : (rawInCfgStaticD == null ? '' : rawInCfgStaticD)).trim()
          : String(next.qris_static_payload || '').trim();
        const qCfgD = _parseDemoProfileCfg(next.config_json);
        if (hasOwnerAcqFieldD) {
          next.qris_acquirer = resolvedAcqSaveD;
          if (resolvedAcqSaveD) qCfgD.qris_acquirer = resolvedAcqSaveD;
          else delete qCfgD.qris_acquirer;
        }
        if (hasOwnerStaticFieldD) {
          next.qris_static_payload = resolvedStaticSaveD;
          if (resolvedStaticSaveD) qCfgD.qris_static_payload = resolvedStaticSaveD;
          else delete qCfgD.qris_static_payload;
        }
        next.config_json = Object.keys(qCfgD).length ? JSON.stringify(qCfgD) : '';
        const applyQrisExtraBranchSync = (pTarget) => {
          if (!pTarget || typeof pTarget !== 'object') return;
          const pCfg = _parseDemoProfileCfg(pTarget.config_json);
          if (hasOwnerAcqFieldD) {
            pTarget.qris_acquirer = resolvedAcqSaveD;
            if (resolvedAcqSaveD) pCfg.qris_acquirer = resolvedAcqSaveD;
            else delete pCfg.qris_acquirer;
          }
          if (hasOwnerStaticFieldD) {
            pTarget.qris_static_payload = resolvedStaticSaveD;
            if (resolvedStaticSaveD) pCfg.qris_static_payload = resolvedStaticSaveD;
            else delete pCfg.qris_static_payload;
          }
          pTarget.config_json = Object.keys(pCfg).length ? JSON.stringify(pCfg) : '';
          pTarget.updated_at = nowIso;
        };
        if (db.profil_usaha && typeof db.profil_usaha === 'object') applyQrisExtraBranchSync(db.profil_usaha);
        if (db.store_profile && typeof db.store_profile === 'object') applyQrisExtraBranchSync(db.store_profile);
        if (db.profil_usaha_branches && typeof db.profil_usaha_branches === 'object') {
          Object.keys(db.profil_usaha_branches).forEach((bk) => applyQrisExtraBranchSync(db.profil_usaha_branches[bk]));
        }
      }
      if (targetProfBr === defBrSave) {
        db.profil_usaha = next;
        db.store_profile = next;
      } else {
        if (!db.profil_usaha_branches || typeof db.profil_usaha_branches !== 'object') db.profil_usaha_branches = {};
        db.profil_usaha_branches[targetProfBr] = next;
        if (isOwnerProf && (inCfgSubmittedGlobalKeys.length > 0 || hasExplicitPkpProf || submittedPembukuanPkpInput || hasOwnerNmidFieldD || hasOwnerAcqFieldD || hasOwnerStaticFieldD)) {
          const centralUpdated = Object.assign({}, centralProfSave);
          const centralCfgUpd = _parseDemoProfileCfg(centralUpdated.config_json);
          const branchCfgSaved = _parseDemoProfileCfg(next.config_json);
          inCfgSubmittedGlobalKeys.forEach((gk) => {
            if (branchCfgSaved[gk] === undefined) delete centralCfgUpd[gk];
            else centralCfgUpd[gk] = branchCfgSaved[gk];
          });
          if (hasExplicitPkpProf || submittedPembukuanPkpInput) {
            centralUpdated.status_pkp = next.status_pkp;
            centralCfgUpd.pembukuan_pkp = next.status_pkp === 'PKP';
          }
          if (hasOwnerNmidFieldD) {
            centralUpdated.qris_nmid = next.qris_nmid;
            if (next.qris_nmid) centralCfgUpd.qris_nmid = next.qris_nmid;
            else delete centralCfgUpd.qris_nmid;
          }
          if (hasOwnerAcqFieldD) {
            centralUpdated.qris_acquirer = next.qris_acquirer;
            if (next.qris_acquirer) centralCfgUpd.qris_acquirer = next.qris_acquirer;
            else delete centralCfgUpd.qris_acquirer;
          }
          if (hasOwnerStaticFieldD) {
            centralUpdated.qris_static_payload = next.qris_static_payload;
            if (next.qris_static_payload) centralCfgUpd.qris_static_payload = next.qris_static_payload;
            else delete centralCfgUpd.qris_static_payload;
          }
          centralUpdated.config_json = Object.keys(centralCfgUpd).length ? JSON.stringify(centralCfgUpd) : '';
          centralUpdated.updated_at = nowIso;
          db.profil_usaha = centralUpdated;
          db.store_profile = centralUpdated;
        }
      }
      if (isOwnerProf && targetProfBr === defBrSave && d.sync_akun_pemilik !== false) {
        const uPem = db.users.find((u) => u.id_user === 'USR-001' || u.username === 'pemilik');
        if (uPem) {
          uPem.nama_lengkap = next.nama_pemilik;
          if (next.sipa_pemilik) uPem.no_sipa = next.sipa_pemilik;
        }
        const pejPem = (db.de_pejabat || []).find((p) => p.ID === 'PEJ-02');
        if (pejPem) {
          pejPem.Nama = next.nama_pemilik;
          pejPem.Jabatan = next.jabatan_pemilik;
          pejPem.NoSIPA = next.sipa_pemilik || '-';
          if (next.email_pemilik) pejPem.Email = next.email_pemilik;
        }
      }
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: next.cabang_id || cabang || 'ONS-01',
        aksi: 'STORE_PROFILE_CONFIRMED', entitas: 'PROFIL_USAHA', entitas_id: next.cabang_id || cabang || 'ONS-01',
        diff_sesudah_json: JSON.stringify({ nama_pemilik: next.nama_pemilik, nama_usaha: next.nama_usaha, terkonfirmasi: next.terkonfirmasi }),
        device_info: 'Browser PWA'
      });
      db.epoch++;
      saveDb(db);
      return { ok: true, profile: _sanitizeDemoStoreProfileForRole(_getDemoStoreProfile(db, targetProfBr), role, db) };
    }

    if (action === 'pengadaan.smartDefecta' || action === 'defecta.forecast') {
      return _computeSmartDefectaDemo(db, cabId || 'ALL', role);
    }

    if (action === 'cabang.stockCompare') {
      const cmp = _computeBranchCompareDemo(db, d.id_obat || '');
      if (role !== 'Pemilik' && role !== 'APJ' && Array.isArray(cmp.items)) {
        cmp.items = cmp.items.map((it) => maskRow(it, role, 'MUTASI_ANTAR_CABANG'));
      }
      return cmp;
    }

    if (action === 'cabang.transferList') {
      const brFilter = (role === 'Pemilik' && d && d.all) ? '' : (cabId || '');
      const rawRows = (db.mutasi_cabang || []).filter((r) => !brFilter || r.cabang_asal === brFilter || r.cabang_tujuan === brFilter);
      const maskedRows = rawRows.map((r) => maskRow(r, role, 'MUTASI_ANTAR_CABANG'));
      return { items: maskedRows };
    }

    if (action === 'cabang.transferSend') {
      const asal = (role === 'Pemilik') ? String(d.cabang_asal || cabang || 'ONS-01').trim() : cabang;
      const tujuan = String(d.cabang_tujuan || '').trim();
      const reqItems = Array.isArray(d.items) && d.items.length
        ? d.items
        : (d.id_obat ? [{ id_obat: d.id_obat, qty: Number(d.qty_kirim || d.qty || 1) }] : []);
      if (!tujuan || tujuan.toUpperCase() === 'ALL' || asal.toUpperCase() === 'ALL' || asal === tujuan) {
        const eTrfBr = new Error('Cabang asal & tujuan mutasi tidak valid atau sama (' + asal + ').');
        eTrfBr.statusCode = 400;
        throw eTrfBr;
      }
      if (!reqItems.length) throw new Error('Pilih minimal 1 produk untuk dikirim antar-cabang.');
      if (!Array.isArray(db.mutasi_cabang)) db.mutasi_cabang = [];
      const knsFakSetSendDemo = new Set();
      (db.faktur_pbf || []).forEach((fk) => {
        const fkCab = String(fk.cabang_id || 'ONS-01').trim() || 'ONS-01';
        const stB = String(fk.status_bayar || '').toUpperCase();
        const stBar = String(fk.status_bar || '').toUpperCase();
        if (stB === 'DIBATALKAN' || stB === 'BATAL' || stBar === 'DIBATALKAN' || stBar === 'BATAL') return;
        if ((String(fk.jenis_penerimaan || '').toUpperCase() === 'KONSINYASI' || stB === 'KONSINYASI') && fk.no_faktur_pbf) {
          knsFakSetSendDemo.add(fkCab + '|' + String(fk.no_faktur_pbf));
        }
      });
      const cutMap = {};
      const shippedLines = [];
      let totalQty = 0;
      let totalHppVal = 0;

      reqItems.forEach((reqIt) => {
        const rawNeed = Number(reqIt.qty_dasar !== undefined ? reqIt.qty_dasar : (reqIt.qty || 0));
        if (!Number.isFinite(rawNeed) || rawNeed <= 0 || Math.floor(rawNeed) !== rawNeed) {
          const eTrfQ = new Error('Qty mutasi antar-cabang wajib berupa bilangan bulat > 0.');
          eTrfQ.statusCode = 400;
          throw eTrfQ;
        }
        const need = rawNeed;
        const obat = db.master_obat.find((o) => o.id_obat === reqIt.id_obat) || {};
        const avail = db.stok_batch
          .filter((b) => (b.cabang_id || 'ONS-01') === asal && b.id_obat === reqIt.id_obat && String(b.status_batch || 'AKTIF') === 'AKTIF' && Number(b.qty_sisa || 0) > 0 && (_normalizeDateIsoDemo(b.tgl_kadaluarsa) || '9999-12-31') >= isoToday)
          .sort((a, b) => (_normalizeDateIsoDemo(a.tgl_kadaluarsa) || '9999-12-31').localeCompare(_normalizeDateIsoDemo(b.tgl_kadaluarsa) || '9999-12-31'));
        const freeTotal = avail.reduce((s, b) => s + Math.max(0, Number(b.qty_sisa || 0) - Number(cutMap[b.id_batch] || 0)), 0);
        if (freeTotal < need) {
          throw new Error('Stok cabang ' + asal + ' tidak cukup untuk mutasi ' + (obat.nama_dagang || reqIt.id_obat) + ' (tersedia ' + freeTotal + ', diminta ' + need + ').');
        }
        let rem = need;
        avail.forEach((b) => {
          if (rem <= 0) return;
          const used = Number(cutMap[b.id_batch] || 0);
          const free = Number(b.qty_sisa || 0) - used;
          if (free <= 0) return;
          const take = Math.min(rem, free);
          cutMap[b.id_batch] = used + take;
          rem -= take;
          const hppUnit = Math.max(0, _firstDemoPresentNum([b.hpp_beli, b.hpp_batch, obat ? obat.hpp_avg : undefined], 0));
          totalQty += take;
          totalHppVal += take * hppUnit;
          const bIsKns = String(b.is_konsinyasi || '').toUpperCase() === 'YA' || b.is_konsinyasi === true || (b.no_faktur_pbf && knsFakSetSendDemo.has((String(b.cabang_id || 'ONS-01').trim() || 'ONS-01') + '|' + String(b.no_faktur_pbf)));
          shippedLines.push({
            id_obat: reqIt.id_obat,
            nama_dagang: obat.nama_dagang || reqIt.id_obat,
            satuan_dasar: obat.satuan_dasar || 'Unit',
            id_batch_asal: b.id_batch,
            no_batch: b.no_batch,
            tgl_kadaluarsa: b.tgl_kadaluarsa,
            hpp_beli: hppUnit,
            is_konsinyasi: bIsKns ? 'YA' : 'TIDAK',
            id_pbf: b.id_pbf || '',
            qty: take
          });
        });
      });

      const idTrf = 'TRF-' + Date.now().toString().slice(-6);
      const noSj = 'SJ-MUT/' + isoToday.replace(/-/g, '') + '/' + idTrf.slice(-4);
      Object.keys(cutMap).forEach((bId) => {
        const b = db.stok_batch.find((x) => x.id_batch === bId);
        if (!b) return;
        const take = cutMap[bId];
        b.qty_sisa = Math.max(0, Number(b.qty_sisa || 0) - take);
        if (b.qty_sisa <= 0) { b.qty_sisa = 0; b.status_batch = 'HABIS'; }
        b.updated_at = nowIso;
        const obat = db.master_obat.find((o) => o.id_obat === b.id_obat) || {};
        db.mutasi_stok.unshift({
          id_mutasi: 'MSK-' + Date.now() + Math.random().toString(36).slice(2, 5),
          timestamp: nowIso, cabang_id: asal, id_obat: b.id_obat, nama_dagang: obat.nama_dagang || b.id_obat,
          id_batch: b.id_batch, no_batch: b.no_batch, tgl_kadaluarsa: b.tgl_kadaluarsa || '',
          jenis_mutasi: 'TRANSFER_KELUAR_CABANG', qty_ubah: -take, stok_akhir: b.qty_sisa,
          referensi_id: noSj, user_id: userId, catatan: 'Kirim mutasi ke cabang ' + tujuan
        });
      });

      const row = {
        id_transfer: idTrf,
        no_surat_jalan: noSj,
        tanggal_kirim: nowIso,
        tanggal_terima: '',
        cabang_asal: asal,
        cabang_tujuan: tujuan,
        items_json: JSON.stringify(shippedLines),
        total_qty_dasar: totalQty,
        estimasi_nilai_hpp: Math.round(totalHppVal),
        status_transfer: 'DIKIRIM',
        dikirim_oleh: userNama,
        diterima_oleh: '',
        catatan: d.catatan || ''
      };
      db.mutasi_cabang.unshift(row);
      _syncDemoMasterStockAndEd(db, shippedLines.map((ln) => ln.id_obat), asal);
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: asal,
        aksi: 'TRANSFER_CABANG_KIRIM', entitas: 'MUTASI_ANTAR_CABANG', entitas_id: idTrf,
        diff_sesudah_json: JSON.stringify({ no_surat_jalan: noSj, tujuan, total_qty: totalQty })
      });
      db.epoch++;
      saveDb(db);
      return { item: maskRow(row, role, 'MUTASI_ANTAR_CABANG') };
    }

    if (action === 'cabang.transferReceive') {
      const idTrf = String(d.id_transfer || '').trim();
      if (!idTrf) {
        const eTrfId = new Error('ID transfer antar-cabang wajib diisi.');
        eTrfId.statusCode = 400;
        throw eTrfId;
      }
      const trfRow = (db.mutasi_cabang || []).find((r) => r.id_transfer === idTrf);
      if (!trfRow) {
        const eTrfNf = new Error('Data mutasi antar-cabang tidak ditemukan.');
        eTrfNf.statusCode = 404;
        throw eTrfNf;
      }
      if (role !== 'Pemilik' && trfRow.cabang_tujuan && String(trfRow.cabang_tujuan) !== cabang) {
        const eTrfBrAkses = new Error('AKSES DITOLAK: Transfer antar-cabang ini ditujukan untuk cabang ' + trfRow.cabang_tujuan + '.');
        eTrfBrAkses.statusCode = 403;
        throw eTrfBrAkses;
      }
      const stTrfRecUp = String(trfRow.status_transfer || '').toUpperCase().trim();
      if (stTrfRecUp === 'DITERIMA' || stTrfRecUp === 'DIBATALKAN' || stTrfRecUp === 'BATAL') {
        const eTrfDone = new Error('Mutasi cabang ini sudah berstatus ' + stTrfRecUp + ' dan tidak dapat diterima ulang.');
        eTrfDone.statusCode = 409;
        throw eTrfDone;
      }

      let lines = [];
      try { lines = JSON.parse(trfRow.items_json || '[]'); } catch (e) {}
      if (!Array.isArray(lines)) lines = [];
      const srcBatchMetaMapD = {};
      (db.stok_batch || []).forEach((b) => {
        if (b && b.id_batch) srcBatchMetaMapD[String(b.id_batch)] = b;
      });
      const knsFakSetRecDemo = new Set();
      (db.faktur_pbf || []).forEach((fk) => {
        const fkCab = String(fk.cabang_id || 'ONS-01').trim() || 'ONS-01';
        if ((String(fk.jenis_penerimaan || '').toUpperCase() === 'KONSINYASI' || String(fk.status_bayar || '').toUpperCase() === 'KONSINYASI') && fk.no_faktur_pbf) {
          knsFakSetRecDemo.add(fkCab + '|' + String(fk.no_faktur_pbf));
        }
      });
      const newBatches = [];
      const mutasiIn = [];
      lines.forEach((ln, idx) => {
        if (!ln || typeof ln !== 'object') return;
        const rawQty = Number(ln.qty || 0);
        if (!Number.isFinite(rawQty) || rawQty < 0 || (rawQty > 0 && Math.abs(rawQty - Math.round(rawQty)) > 1e-6)) {
          const eQtyRec = new Error('Qty terima mutasi antar-cabang wajib bilangan bulat >= 0.');
          eQtyRec.statusCode = 400;
          throw eQtyRec;
        }
        const qty = Math.round(rawQty);
        if (qty <= 0) return;
        const srcBD = ln.id_batch_asal ? (srcBatchMetaMapD[String(ln.id_batch_asal)] || null) : null;
        const edVal = String(ln.tgl_kadaluarsa || '').trim() || (srcBD && srcBD.tgl_kadaluarsa ? String(srcBD.tgl_kadaluarsa).trim() : '');
        const normEdRecD = _normalizeDateIsoDemo(edVal);
        const isExpiredRecD = Boolean(normEdRecD && normEdRecD < isoToday);
        const isKnsRecD = String(ln.is_konsinyasi || '').toUpperCase() === 'YA' || ln.is_konsinyasi === true || (srcBD && (String(srcBD.is_konsinyasi || '').toUpperCase() === 'YA' || (srcBD.no_faktur_pbf && knsFakSetRecDemo.has((String(srcBD.cabang_id || 'ONS-01').trim() || 'ONS-01') + '|' + String(srcBD.no_faktur_pbf)))));
        const bId = 'BTH-TRF-' + Date.now().toString().slice(-5) + idx;
        newBatches.push({
          id_batch: bId,
          cabang_id: trfRow.cabang_tujuan,
          id_obat: ln.id_obat,
          no_batch: ln.no_batch || 'TRF-BATCH',
          tgl_kadaluarsa: edVal,
          qty_sisa: isExpiredRecD ? 0 : qty,
          qty_awal: qty,
          qty_karantina: isExpiredRecD ? qty : 0,
          hpp_beli: Math.max(0, _firstDemoPresentNum([ln.hpp_beli], 0)),
          no_faktur_pbf: trfRow.no_surat_jalan,
          status_batch: isExpiredRecD ? 'KARANTINA_ED' : 'AKTIF',
          no_sp: trfRow.id_transfer,
          is_konsinyasi: isKnsRecD ? 'YA' : 'TIDAK',
          id_pbf: ln.id_pbf || (srcBD ? srcBD.id_pbf : '') || '',
          updated_at: nowIso
        });
        mutasiIn.push({
          id_mutasi: 'MSK-' + Date.now() + idx,
          timestamp: nowIso, cabang_id: trfRow.cabang_tujuan, id_obat: ln.id_obat, nama_dagang: ln.nama_dagang || ln.id_obat,
          id_batch: bId, no_batch: ln.no_batch || 'TRF-BATCH', tgl_kadaluarsa: edVal,
          jenis_mutasi: 'TRANSFER_MASUK_CABANG', qty_ubah: qty, stok_akhir: isExpiredRecD ? 0 : qty,
          referensi_id: trfRow.no_surat_jalan, user_id: userId,
          catatan: 'Terima mutasi dari cabang ' + trfRow.cabang_asal + (isExpiredRecD ? ' [KARANTINA_ED]' : '')
        });
      });

      newBatches.forEach((nb) => { db.stok_batch.push(nb); });
      for (let mi = mutasiIn.length - 1; mi >= 0; mi--) {
        db.mutasi_stok.unshift(mutasiIn[mi]);
      }
      const batchesAdded = newBatches.length;
      if (lines.length) _syncDemoMasterStockAndEd(db, lines.map((ln) => ln.id_obat), trfRow.cabang_tujuan);

      trfRow.status_transfer = 'DITERIMA';
      trfRow.tanggal_terima = nowIso;
      trfRow.diterima_oleh = userNama;
      if (d.catatan) trfRow.catatan = (trfRow.catatan ? trfRow.catatan + ' | ' : '') + d.catatan;
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: trfRow.cabang_tujuan,
        aksi: 'TRANSFER_CABANG_TERIMA', entitas: 'MUTASI_ANTAR_CABANG', entitas_id: idTrf,
        diff_sesudah_json: JSON.stringify({ no_surat_jalan: trfRow.no_surat_jalan, asal: trfRow.cabang_asal, diterima: userNama })
      });
      db.epoch++;
      saveDb(db);
      return { item: maskRow(trfRow, role, 'MUTASI_ANTAR_CABANG'), batches_added: batchesAdded };
    }

    if (action === 'cabang.transferCancel') {
      const idTrfCan = String((d && d.id_transfer) || '').trim();
      if (!idTrfCan) {
        const eCanId = new Error('ID transfer antar-cabang wajib diisi.');
        eCanId.statusCode = 400;
        throw eCanId;
      }
      const trfCan = (db.mutasi_cabang || []).find((r) => String(r.id_transfer) === idTrfCan);
      if (!trfCan) {
        const eCanNf = new Error('Data mutasi antar-cabang tidak ditemukan.');
        eCanNf.statusCode = 404;
        throw eCanNf;
      }
      if (role !== 'Pemilik' && String(trfCan.cabang_asal || '').trim() !== cabang) {
        const eCanBr = new Error('AKSES DITOLAK: Hanya cabang pengirim (' + trfCan.cabang_asal + ') atau Pemilik yang dapat membatalkan mutasi.');
        eCanBr.statusCode = 403;
        throw eCanBr;
      }
      const stCanUp = String(trfCan.status_transfer || '').toUpperCase().trim();
      if (stCanUp === 'DITERIMA') {
        const eCanDone = new Error('Mutasi cabang ini sudah DITERIMA dan tidak dapat dibatalkan.');
        eCanDone.statusCode = 409;
        throw eCanDone;
      }
      if (stCanUp === 'DIBATALKAN' || stCanUp === 'BATAL') {
        const eCanDup = new Error('Mutasi cabang ini sudah DIBATALKAN sebelumnya.');
        eCanDup.statusCode = 409;
        throw eCanDup;
      }
      const asalBrCan = String(trfCan.cabang_asal || cabang || 'ONS-01').trim() || 'ONS-01';
      let canLines = [];
      try { canLines = JSON.parse(trfCan.items_json || '[]'); } catch (_) {}
      if (!Array.isArray(canLines)) canLines = [];
      let restoredBatchesCan = 0;
      const touchedCanObat = [];
      canLines.forEach((ln, idxCan) => {
        if (!ln || typeof ln !== 'object') return;
        const qCan = Math.round(Math.max(0, Number(ln.qty || 0)));
        if (qCan <= 0) return;
        if (ln.id_obat) touchedCanObat.push(ln.id_obat);
        const origId = String(ln.id_batch_asal || '').trim();
        const origB = origId ? (db.stok_batch || []).find((b) => String(b.id_batch) === origId) : null;
        if (origB) {
          origB.qty_sisa = Math.max(0, Number(origB.qty_sisa || 0)) + qCan;
          if (String(origB.status_batch || '').toUpperCase() === 'HABIS' && origB.qty_sisa > 0) origB.status_batch = 'AKTIF';
          origB.updated_at = nowIso;
          restoredBatchesCan++;
          db.mutasi_stok.unshift({
            id_mutasi: 'MSK-' + Date.now() + 'C' + idxCan,
            timestamp: nowIso, cabang_id: asalBrCan, id_obat: origB.id_obat, nama_dagang: ln.nama_dagang || origB.id_obat,
            id_batch: origB.id_batch, no_batch: origB.no_batch, tgl_kadaluarsa: origB.tgl_kadaluarsa || '',
            jenis_mutasi: 'TRANSFER_BATAL_CABANG', qty_ubah: qCan, stok_akhir: origB.qty_sisa,
            referensi_id: trfCan.no_surat_jalan || idTrfCan, user_id: userId,
            catatan: 'Batal mutasi antar-cabang ke ' + trfCan.cabang_tujuan
          });
        } else {
          const fbCanId = origId || ('BTH-CAN-' + Date.now().toString(36).toUpperCase() + idxCan);
          db.stok_batch.push({
            id_batch: fbCanId,
            cabang_id: asalBrCan,
            id_obat: ln.id_obat || '',
            no_batch: ln.no_batch || 'TRF-BATAL',
            tgl_kadaluarsa: ln.tgl_kadaluarsa || '',
            qty_sisa: qCan,
            qty_awal: qCan,
            qty_karantina: 0,
            hpp_beli: Math.max(0, _firstDemoPresentNum([ln.hpp_beli], 0)),
            no_faktur_pbf: 'BATAL-' + (trfCan.no_surat_jalan || idTrfCan),
            status_batch: 'AKTIF',
            no_sp: trfCan.id_transfer,
            is_konsinyasi: String(ln.is_konsinyasi || '').toUpperCase() === 'YA' ? 'YA' : 'TIDAK',
            id_pbf: ln.id_pbf || '',
            updated_at: nowIso
          });
          restoredBatchesCan++;
          db.mutasi_stok.unshift({
            id_mutasi: 'MSK-' + Date.now() + 'C' + idxCan,
            timestamp: nowIso, cabang_id: asalBrCan, id_obat: ln.id_obat || '', nama_dagang: ln.nama_dagang || ln.id_obat || '',
            id_batch: fbCanId, no_batch: ln.no_batch || 'TRF-BATAL', tgl_kadaluarsa: ln.tgl_kadaluarsa || '',
            jenis_mutasi: 'TRANSFER_BATAL_CABANG', qty_ubah: qCan, stok_akhir: qCan,
            referensi_id: trfCan.no_surat_jalan || idTrfCan, user_id: userId,
            catatan: 'Batal mutasi antar-cabang (batch asal dibuat ulang)'
          });
        }
      });
      if (touchedCanObat.length) _syncDemoMasterStockAndEd(db, touchedCanObat, asalBrCan);
      trfCan.status_transfer = 'DIBATALKAN';
      const alasanCanStr = (d && d.alasan) ? ('Dibatalkan (' + userNama + '): ' + String(d.alasan)) : ('Dibatalkan oleh ' + userNama);
      trfCan.catatan = trfCan.catatan ? (trfCan.catatan + ' | ' + alasanCanStr) : alasanCanStr;
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: asalBrCan,
        aksi: 'TRANSFER_CABANG_BATAL', entitas: 'MUTASI_ANTAR_CABANG', entitas_id: idTrfCan,
        diff_sesudah_json: JSON.stringify({ status_transfer: 'DIBATALKAN', alasan: (d && d.alasan) || '' })
      });
      db.epoch++;
      saveDb(db);
      return { ok: true, item: maskRow(trfCan, role, 'MUTASI_ANTAR_CABANG'), restored_batches: restoredBatchesCan };
    }

    if (action === 'pemeriksaan.list') {
      const poctCtxListD = _getDemoPoctPermContext(db, role, userId, tokenPayload);
      if (!poctCtxListD.hasPemeriksaan) {
        const ePoctList = new Error('AKSES DITOLAK: Akun tidak memiliki izin modul Pemeriksaan Pasien (POCT).');
        ePoctList.statusCode = 403;
        throw ePoctList;
      }
      const _parseDemoPoctSortMs = (raw) => {
        const s = String(raw || '').trim();
        if (!s) return 0;
        const norm = /^\d{4}-\d{2}-\d{2}$/.test(s)
          ? (s + 'T00:00:00+08:00')
          : (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(s) ? (s.replace(' ', 'T') + '+08:00') : s);
        const ms = Date.parse(norm);
        return Number.isFinite(ms) ? ms : 0;
      };
      const items = (db.pemeriksaan_pasien || []).filter(matchListBranch)
        .map((r) => maskRow(r, role, 'PEMERIKSAAN_PASIEN', { maskClinical: poctCtxListD.clinicallyMasked }))
        .sort((a, b) => {
          const msDiff = _parseDemoPoctSortMs(b.tanggal) - _parseDemoPoctSortMs(a.tanggal);
          if (msDiff !== 0) return msDiff;
          const strCmp = String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
          if (strCmp !== 0) return strCmp;
          const updDiff = _parseDemoPoctSortMs(b.updated_at) - _parseDemoPoctSortMs(a.updated_at);
          if (updDiff !== 0) return updDiff;
          return String(b.id_periksa || '').localeCompare(String(a.id_periksa || ''));
        });
      return { items: items.slice(0, 300) };
    }

    if (action === 'pemeriksaan.save') {
      if (!Array.isArray(db.pemeriksaan_pasien)) db.pemeriksaan_pasien = [];
      const id = String((d && d.id_periksa) || ('CHK-' + Date.now().toString().slice(-6) + '-' + Math.random().toString(36).slice(2, 5).toUpperCase()));
      const existIdx = db.pemeriksaan_pasien.findIndex((x) => x.id_periksa === id);
      const existing = existIdx >= 0 ? db.pemeriksaan_pasien[existIdx] : null;
      if (existing && role !== 'Pemilik' && existing.cabang_id && String(existing.cabang_id) !== cabang) {
        throw new Error('AKSES DITOLAK: Data pemeriksaan milik cabang lain.');
      }
      const poctCtxSaveD = _getDemoPoctPermContext(db, role, userId, tokenPayload);
      if (!poctCtxSaveD.hasPemeriksaan) {
        const ePoctSave = new Error('AKSES DITOLAK: Akun tidak memiliki izin modul Pemeriksaan Pasien (POCT).');
        ePoctSave.statusCode = 403;
        throw ePoctSave;
      }
      const namaPasienPoct = String((d && d.nama_pasien !== undefined) ? d.nama_pasien : ((existing && existing.nama_pasien) || '')).trim();
      if (!d || !namaPasienPoct) {
        throw new Error('Nama pasien wajib diisi.');
      }
      const rawSistolD = d.tensi_sistol !== undefined
        ? ((d.tensi_sistol === '' || d.tensi_sistol === null) ? 0 : Number(d.tensi_sistol))
        : Number((existing && existing.tensi_sistol) || 0);
      const rawDiastolD = d.tensi_diastol !== undefined
        ? ((d.tensi_diastol === '' || d.tensi_diastol === null) ? 0 : Number(d.tensi_diastol))
        : Number((existing && existing.tensi_diastol) || 0);
      const sistol = Number.isFinite(rawSistolD) ? rawSistolD : 0;
      const diastol = Number.isFinite(rawDiastolD) ? rawDiastolD : 0;
      if ((sistol > 0) !== (diastol > 0)) {
        const errTensiOne = new Error('Tekanan darah harus mengisi Sistol dan Diastol secara bersamaan (atau kosongkan keduanya).');
        errTensiOne.statusCode = 400;
        throw errTensiOne;
      }
      const nadiVal = Number(d.nadi_bpm !== undefined ? d.nadi_bpm : ((existing && existing.nadi_bpm) || 0)) || 0;
      const gulaVal = Number(d.gula_darah !== undefined ? d.gula_darah : ((existing && existing.gula_darah) || 0)) || 0;
      const kolVal = Number(d.kolesterol_total !== undefined ? d.kolesterol_total : ((existing && existing.kolesterol_total) || 0)) || 0;
      const auVal = Number(d.asam_urat !== undefined ? d.asam_urat : ((existing && existing.asam_urat) || 0)) || 0;
      if (!((sistol > 0 && diastol > 0) || nadiVal > 0 || gulaVal > 0 || kolVal > 0 || auVal > 0)) {
        const errPoctEmpty = new Error('Isi minimal satu hasil pemeriksaan (Tensi, Nadi, Gula Darah, Kolesterol, atau Asam Urat).');
        errPoctEmpty.statusCode = 400;
        throw errPoctEmpty;
      }
      if (d.tanggal !== undefined && d.tanggal !== null && String(d.tanggal).trim() !== '') {
        const rawTglPoctDemo = String(d.tanggal).trim();
        const extPerDemo = _extractDemoPeriodeFromTanggal(rawTglPoctDemo);
        let validCalDemo = Boolean(extPerDemo && /^\d{4}-(0[1-9]|1[0-2])$/.test(extPerDemo));
        if (validCalDemo && /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(rawTglPoctDemo)) {
          const ptsPD = rawTglPoctDemo.split(/[-/.]/);
          const yPD = Number(ptsPD[0]), mPD = Number(ptsPD[1]), dPD = Number(ptsPD[2]);
          const dtPD = new Date(Date.UTC(yPD, mPD - 1, dPD));
          if (isNaN(dtPD.getTime()) || dtPD.getUTCFullYear() !== yPD || (dtPD.getUTCMonth() + 1) !== mPD || dtPD.getUTCDate() !== dPD) validCalDemo = false;
        }
        if (!validCalDemo) {
          const errDatePoct = new Error('Format tanggal pemeriksaan tidak valid.');
          errDatePoct.statusCode = 400;
          throw errDatePoct;
        }
      }
      const poctCabang = existing ? String(existing.cabang_id || cabang) : cabang;
      const biaya = (d.biaya_cek !== undefined && d.biaya_cek !== null && d.biaya_cek !== '')
        ? Number(d.biaya_cek)
        : ((d.biaya_cek === undefined && existing) ? Number(existing.biaya_cek || 0) : 0);
      if (!Number.isFinite(biaya) || biaya < 0) throw new Error('Biaya pemeriksaan tidak valid.');
      const _sameNumPoctD = (reqV, exV) => {
        if (reqV === undefined) return true;
        const nReq = (reqV === '' || reqV === null) ? 0 : Number(reqV);
        const nEx = (exV === '' || exV === null || exV === undefined) ? 0 : Number(exV);
        return Number(nReq || 0) === Number(nEx || 0);
      };
      const _sameStrPoctD = (reqV, exV) => reqV === undefined || String(reqV || '').trim() === String(exV || '').trim();
      const isMetaOnlyLinkPoctDemo = Boolean(
        existing &&
        d.skip_jurnal === true &&
        biaya === Number(existing.biaya_cek || 0) &&
        (!d.tanggal || String(d.tanggal).trim() === String(existing.tanggal || '').trim()) &&
        !d.metode_bayar && !d.metode && !d.id_akun &&
        d.nominal_bayar === undefined && d.status_bayar === undefined &&
        _sameNumPoctD(d.tensi_sistol, existing.tensi_sistol) &&
        _sameNumPoctD(d.tensi_diastol, existing.tensi_diastol) &&
        _sameNumPoctD(d.nadi_bpm, existing.nadi_bpm) &&
        _sameNumPoctD(d.gula_darah, existing.gula_darah) &&
        _sameNumPoctD(d.kolesterol_total, existing.kolesterol_total) &&
        _sameNumPoctD(d.asam_urat, existing.asam_urat) &&
        _sameStrPoctD(d.riwayat_terapi, existing.riwayat_terapi) &&
        _sameStrPoctD(d.keluhan_catatan, existing.keluhan_catatan) &&
        _sameStrPoctD(d.saran_apoteker, existing.saran_apoteker)
      );
      const isSupvPoctDemo = role === 'Pemilik' || role === 'APJ';
      const skipJurnalPoct = (Boolean(d.skip_jurnal) && isSupvPoctDemo) || isMetaOnlyLinkPoctDemo;
      let metPoctReqDemo = String(d.metode_bayar || d.metode || '').trim();
      let akunPoctReqDemo = String(d.id_akun || '').trim();
      if (biaya > 0 && !isSupvPoctDemo && !isMetaOnlyLinkPoctDemo) {
        const metUpPoctD = metPoctReqDemo.toUpperCase();
        const akunUpPoctD = akunPoctReqDemo.toUpperCase();
        if (akunUpPoctD && akunUpPoctD !== 'KAS-01') {
          const eAkPoct = new Error('AKSES DITOLAK: Kasir hanya dapat mencatat biaya pemeriksaan ke akun KAS-01.');
          eAkPoct.statusCode = 403;
          throw eAkPoct;
        }
        if (metUpPoctD && (_DEMO_NON_CASH_OR_VAULT_RE.test(metUpPoctD) || (!_isDemoCashDrawerMethodName(metUpPoctD) && akunUpPoctD !== 'KAS-01'))) {
          const eMetPoct = new Error('AKSES DITOLAK: Kasir hanya dapat mencatat biaya pemeriksaan secara TUNAI.');
          eMetPoct.statusCode = 403;
          throw eMetPoct;
        }
        metPoctReqDemo = 'TUNAI';
        akunPoctReqDemo = 'KAS-01';
      }
      const targetTanggalPoct = d.tanggal || (existing && existing.tanggal) || nowIso;
      const targetTanggalPoctStr = String(targetTanggalPoct || '').trim();
      const poctJrnTanggalDemo = /^\d{4}-\d{2}-\d{2}$/.test(targetTanggalPoctStr)
        ? (targetTanggalPoctStr === witaToday ? nowIso : (targetTanggalPoctStr + 'T00:00:00+08:00'))
        : targetTanggalPoctStr;
      const perPoctTarget = _extractDemoPeriodeFromTanggal(targetTanggalPoct) || witaMonthNow;
      const oldPerPoct = existing ? (_extractDemoPeriodeFromTanggal(existing.tanggal) || witaMonthNow) : '';
      const _poctRefBaseSave = (ref) => String(ref || '').replace(/\s*\[AKUN:[^\]]+\]\s*$/i, '').trim();
      if (!Array.isArray(db.jurnal_keuangan)) db.jurnal_keuangan = [];
      const matchedPoctJrn = existing ? db.jurnal_keuangan.find((j) =>
        j && j.jenis_trx === 'MASUK_LAYANAN_KLINIS' && _poctRefBaseSave(j.referensi_id) === id && (!j.cabang_id || !poctCabang || String(j.cabang_id) === poctCabang)
      ) : null;
      if (existing) {
        if (!isSupvPoctDemo && !isMetaOnlyLinkPoctDemo) {
          const isExistingNonCashPoctD = Boolean(matchedPoctJrn && !_isDemoCashDrawerJournalRow(matchedPoctJrn.metode, matchedPoctJrn.referensi_id, matchedPoctJrn.jenis_trx));
          if (isExistingNonCashPoctD) {
            const ePoctNc = new Error('AKSES DITOLAK: Data pemeriksaan dengan jurnal non-tunai/non-KAS-01 hanya dapat diubah oleh APJ/Pemilik.');
            ePoctNc.statusCode = 403;
            throw ePoctNc;
          }
          if (poctCtxSaveD.clinicallyMasked && Boolean(String(existing.saran_apoteker || '').trim() || String(existing.riwayat_terapi || '').trim() || String(existing.keluhan_catatan || '').trim())) {
            const ePoctApj = new Error('AKSES DITOLAK: Data pemeriksaan berisi catatan klinis APJ hanya dapat diubah oleh APJ/Pemilik atau staf berizin klinis.');
            ePoctApj.statusCode = 403;
            throw ePoctApj;
          }
        }
        const prevBiayaChk = Number(existing.biaya_cek || 0);
        const biayaChanged = prevBiayaChk !== biaya;
        const needsJrnTouch = !skipJurnalPoct && (biaya > 0 || Boolean(matchedPoctJrn) || prevBiayaChk > 0);
        const movingPeriod = Boolean(oldPerPoct && perPoctTarget && oldPerPoct !== perPoctTarget);
        if (needsJrnTouch || movingPeriod || biayaChanged) {
          _assertDemoPeriodNotLocked(db, perPoctTarget, poctCabang);
          if (movingPeriod) {
            _assertDemoPeriodNotLocked(db, oldPerPoct, poctCabang, 'Periode akuntansi asal ' + oldPerPoct + ' sudah TERKUNCI; pemeriksaan tidak dapat dipindahkan.');
          }
          if (matchedPoctJrn && (String(matchedPoctJrn.status_lock || '').toUpperCase() === 'TERKUNCI' || _isDemoPeriodLocked(db, matchedPoctJrn.periode_bulan, matchedPoctJrn.cabang_id || poctCabang))) {
            throw new Error('Periode akuntansi ' + (matchedPoctJrn.periode_bulan || perPoctTarget) + ' sudah TERKUNCI; jurnal pemeriksaan tidak dapat diubah.');
          }
        }
      } else if (biaya > 0 && !skipJurnalPoct) {
        _assertDemoPeriodNotLocked(db, perPoctTarget, poctCabang);
      }
      const jkRawDemo = String(d.jenis_kelamin !== undefined ? d.jenis_kelamin : ((existing && existing.jenis_kelamin) || 'L')).trim().toUpperCase();
      const jk = ['P', 'PEREMPUAN', 'FEMALE', 'WANITA', 'F'].includes(jkRawDemo) ? 'P' : 'L';
      const usiaRawPoct = d.usia_tahun !== undefined ? d.usia_tahun : (existing && existing.usia_tahun);
      const usia = Number(usiaRawPoct !== undefined && usiaRawPoct !== '' && usiaRawPoct !== null ? usiaRawPoct : 0) || 0;
      const isYouth = usia > 0 && usia < 20;
      const gulaJenisRaw = String(d.gula_jenis !== undefined ? d.gula_jenis : ((existing && existing.gula_jenis) || 'GDS')).toUpperCase();
      const gulaJenis = (gulaJenisRaw === 'GDP' || gulaJenisRaw === 'GD2PP') ? gulaJenisRaw : 'GDS';

      let statusTensi = '';
      if (sistol > 0 && diastol > 0) {
        if (sistol >= 180 || diastol >= 120) statusTensi = 'KRISIS_HIPERTENSI';
        else if (sistol >= 140 || diastol >= 90) statusTensi = 'HIPERTENSI_2';
        else if (sistol >= 130 || diastol >= 80) statusTensi = 'HIPERTENSI_1';
        else if (sistol < 90 || diastol < 60) statusTensi = 'HIPOTENSI';
        else if (sistol >= 120 && diastol < 80) statusTensi = 'MENINGKAT';
        else statusTensi = 'NORMAL';
      }
      let statusNadi = '';
      if (nadiVal > 0) {
        if (nadiVal < 60) statusNadi = 'BRADIKARDIA';
        else if (nadiVal > 100) statusNadi = 'TAKIKARDIA';
        else statusNadi = 'NORMAL';
      }
      let statusGula = '';
      if (gulaVal > 0) {
        if (gulaVal < 70) statusGula = 'HIPOGLIKEMIA';
        else if (gulaJenis === 'GDP') statusGula = gulaVal >= 126 ? 'TINGGI' : (gulaVal >= 100 ? 'WASPADA' : 'NORMAL');
        else statusGula = gulaVal >= 200 ? 'TINGGI' : (gulaVal >= 140 ? 'WASPADA' : 'NORMAL');
      }
      let statusKol = '';
      if (kolVal > 0) {
        const kolWarn = isYouth ? 170 : 200;
        const kolHigh = isYouth ? 200 : 240;
        statusKol = kolVal >= kolHigh ? 'TINGGI' : (kolVal >= kolWarn ? 'BATAS_TINGGI' : 'NORMAL');
      }
      let statusAu = '';
      if (auVal > 0) {
        const hi = jk === 'P' ? 6.0 : 7.0;
        const lo = jk === 'P' ? 2.4 : 3.4;
        statusAu = auVal > hi ? 'TINGGI' : (auVal < lo ? 'RENDAH' : 'NORMAL');
      }

      const bbVal = Number(d.berat_badan !== undefined ? d.berat_badan : ((existing && existing.berat_badan) || 0)) || 0;
      const tbVal = Number(d.tinggi_badan !== undefined ? d.tinggi_badan : ((existing && existing.tinggi_badan) || 0)) || 0;
      const imtBmi = (bbVal > 0 && tbVal >= 50) ? Math.round((bbVal / Math.pow(tbVal / 100, 2)) * 10) / 10 : '';
      let statusBmi = '';
      if (imtBmi) {
        if (imtBmi < 18.5) statusBmi = 'KURUS';
        else if (imtBmi <= 25.0) statusBmi = 'NORMAL';
        else if (imtBmi <= 27.0) statusBmi = 'OVERWEIGHT';
        else statusBmi = 'OBESITAS';
      }
      const allSt = [statusTensi, statusGula, statusKol, statusAu].filter(Boolean);
      const abnCnt = allSt.filter((s) => s !== 'NORMAL').length + (statusNadi && statusNadi !== 'NORMAL' ? 1 : 0);
      let tingkatRisiko = 'NORMAL';
      if (
        statusTensi === 'KRISIS_HIPERTENSI' ||
        sistol >= 180 ||
        diastol >= 120 ||
        (sistol > 0 && sistol < 80) ||
        (diastol > 0 && diastol < 50) ||
        (nadiVal > 0 && nadiVal < 45) ||
        nadiVal >= 130 ||
        statusGula === 'HIPOGLIKEMIA' ||
        gulaVal >= 300
      ) {
        tingkatRisiko = 'KRISIS_RUJUK';
      } else if (statusTensi === 'HIPERTENSI_2' || statusGula === 'TINGGI' || statusKol === 'TINGGI' || statusAu === 'TINGGI' || abnCnt >= 2) {
        tingkatRisiko = 'TINGGI_KONTROL';
      } else if (abnCnt >= 1) {
        tingkatRisiko = 'PANTAU';
      }

      const rawWaInPoctD = d.no_wa !== undefined ? d.no_wa : ((existing && existing.no_wa) || '');
      let waNorm = String(rawWaInPoctD || '').replace(/[^0-9]/g, '');
      if (waNorm.startsWith('0')) waNorm = '62' + waNorm.slice(1);
      else if (waNorm.startsWith('8')) waNorm = '62' + waNorm;

      const row = {
        id_periksa: id,
        tanggal: targetTanggalPoct,
        cabang_id: poctCabang,
        id_member: String(d.id_member !== undefined ? d.id_member : (d.pasien_id !== undefined ? d.pasien_id : ((existing && existing.id_member) || ''))).trim(),
        nama_pasien: namaPasienPoct,
        no_wa: waNorm || String(rawWaInPoctD || '').trim(),
        jenis_kelamin: jk,
        usia_tahun: (usiaRawPoct !== undefined && usiaRawPoct !== null && usiaRawPoct !== '' && Number.isFinite(Number(usiaRawPoct))) ? Number(usiaRawPoct) : '',
        berat_badan: bbVal > 0 ? bbVal : '',
        tinggi_badan: tbVal >= 50 ? tbVal : '',
        imt_bmi: imtBmi,
        tensi_sistol: (sistol > 0 && diastol > 0) ? sistol : '',
        tensi_diastol: (sistol > 0 && diastol > 0) ? diastol : '',
        nadi_bpm: nadiVal > 0 ? nadiVal : '',
        gula_jenis: gulaVal > 0 ? gulaJenis : '',
        gula_darah: gulaVal > 0 ? gulaVal : '',
        kolesterol_total: kolVal > 0 ? kolVal : '',
        asam_urat: auVal > 0 ? auVal : '',
        status_tensi: statusTensi,
        status_nadi: statusNadi,
        status_gula: statusGula,
        status_kolesterol: statusKol,
        status_asam_urat: statusAu,
        status_bmi: statusBmi,
        tingkat_risiko: tingkatRisiko,
        riwayat_terapi: String(d.riwayat_terapi !== undefined && d.riwayat_terapi !== null ? d.riwayat_terapi : ((existing && existing.riwayat_terapi) || '')).trim(),
        keluhan_catatan: String(d.keluhan_catatan !== undefined && d.keluhan_catatan !== null ? d.keluhan_catatan : ((existing && existing.keluhan_catatan) || '')).trim(),
        saran_apoteker: String(d.saran_apoteker !== undefined && d.saran_apoteker !== null ? d.saran_apoteker : ((existing && existing.saran_apoteker) || '')).trim(),
        tgl_kontrol: String(d.tgl_kontrol !== undefined ? d.tgl_kontrol : ((existing && existing.tgl_kontrol) || '')).trim().slice(0, 10),
        biaya_cek: biaya,
        petugas: d.petugas || (existing && existing.petugas) || userNama,
        wa_terkirim: d.queue_wa && waNorm ? ('ANTRIAN_FONNTE (' + _witaStampDemo(nowDt) + ')') : (d.wa_terkirim !== undefined ? (d.wa_terkirim || 'BELUM') : ((existing && existing.wa_terkirim) || 'BELUM')),
        updated_at: nowIso
      };

      const metPoctDemo = metPoctReqDemo || String((matchedPoctJrn && matchedPoctJrn.metode) || 'TUNAI');
      const akPoctDemo = akunPoctReqDemo || _resolveDemoCashAccountTag(metPoctDemo);
      const poctJrnRef = id + ' [AKUN:' + akPoctDemo + ']';
      let poctJrnEntry = null;
      if (existIdx >= 0) {
        db.pemeriksaan_pasien[existIdx] = row;
        if (!skipJurnalPoct) {
          if (matchedPoctJrn) {
            matchedPoctJrn.nominal = biaya;
            matchedPoctJrn.periode_bulan = perPoctTarget;
            if (d.tanggal) {
              const isDateOnlyReqDemo = /^\d{4}-\d{2}-\d{2}$/.test(String(d.tanggal).trim());
              const oldJrnDemoStr = String(matchedPoctJrn.tanggal || '').trim();
              const oldJrnDemoYmd = /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(oldJrnDemoStr) ? (_witaYmdDemo(oldJrnDemoStr) || oldJrnDemoStr.slice(0, 10)) : oldJrnDemoStr.slice(0, 10);
              if (!isDateOnlyReqDemo || /^\d{4}-\d{2}-\d{2}$/.test(oldJrnDemoStr) || oldJrnDemoYmd !== targetTanggalPoctStr) {
                matchedPoctJrn.tanggal = poctJrnTanggalDemo;
              }
            }
            if (d.metode_bayar || d.metode || d.id_akun) {
              matchedPoctJrn.metode = metPoctDemo;
              matchedPoctJrn.referensi_id = poctJrnRef;
            }
            matchedPoctJrn.kategori = biaya > 0 ? 'Pemeriksaan Kesehatan (POCT)' : 'Pemeriksaan Kesehatan (POCT) [Gratis/Nol]';
            matchedPoctJrn.user_id = userId;
            poctJrnEntry = Object.assign({}, matchedPoctJrn);
          } else if (biaya > 0) {
            poctJrnEntry = {
              id_jurnal: _nextDemoJrnId(), tanggal: poctJrnTanggalDemo, cabang_id: row.cabang_id,
              jenis_trx: 'MASUK_LAYANAN_KLINIS', kategori: 'Pemeriksaan Kesehatan (POCT)',
              nominal: biaya, metode: metPoctDemo, referensi_id: poctJrnRef,
              periode_bulan: perPoctTarget, status_lock: 'TERBUKA', user_id: userId
            };
            db.jurnal_keuangan.unshift(poctJrnEntry);
          }
        }
      } else {
        db.pemeriksaan_pasien.unshift(row);
        if (biaya > 0 && !skipJurnalPoct) {
          poctJrnEntry = {
            id_jurnal: _nextDemoJrnId(), tanggal: poctJrnTanggalDemo, cabang_id: row.cabang_id,
            jenis_trx: 'MASUK_LAYANAN_KLINIS', kategori: 'Pemeriksaan Kesehatan (POCT)',
            nominal: biaya, metode: metPoctDemo, referensi_id: poctJrnRef,
            periode_bulan: perPoctTarget, status_lock: 'TERBUKA', user_id: userId
          };
          db.jurnal_keuangan.unshift(poctJrnEntry);
        }
      }

      let updatedMemberPoctD = null;
      if (row.id_member) {
        const poctRowCab = String(row.cabang_id || 'ONS-01').trim() || 'ONS-01';
        const mbr = (db.members || []).find((m) => m.id_member === row.id_member && (String(m.cabang_id || 'ONS-01').trim() || 'ONS-01') === poctRowCab);
        if (mbr) {
          let arr = [];
          try { arr = JSON.parse(mbr.riwayat_skrining_json || '[]'); } catch (e) { arr = []; }
          if (!Array.isArray(arr)) arr = [];
          const snap = {
            tgl: _witaYmdFromValDemo(row.tanggal),
            td: row.tensi_sistol ? (row.tensi_sistol + '/' + row.tensi_diastol) : '',
            gds: row.gula_darah || '',
            kolesterol: row.kolesterol_total || '',
            asam_urat: row.asam_urat || '',
            bmi: row.imt_bmi || '',
            risiko: row.tingkat_risiko || '',
            tgl_kontrol: row.tgl_kontrol || '',
            id_periksa: id
          };
          const sIdx = arr.findIndex((s) => s.id_periksa === id);
          if (sIdx >= 0) arr[sIdx] = snap;
          else arr.push(snap);
          mbr.riwayat_skrining_json = JSON.stringify(arr.slice(-20));
          if (row.tgl_kontrol && !mbr.tgl_reminder_berikut) mbr.tgl_reminder_berikut = row.tgl_kontrol;
          updatedMemberPoctD = maskRow(mbr, role, 'MEMBER_PRB_KRONIS');
        }
      }

      if (d.queue_wa && waNorm) {
        const antIdPoct = 'NTF-CHK-' + Date.now().toString().slice(-4);
        db.antrian_notif.unshift({
          id_antrian: antIdPoct, id_notif: antIdPoct, cabang_id: row.cabang_id,
          dibuat_pada: nowIso, created_at: nowIso, kanal: 'WA', channel: 'WA',
          tujuan: waNorm, nama_penerima: row.nama_pasien, subjek: 'Hasil Pemeriksaan Kesehatan - ' + row.nama_pasien,
          event: 'HASIL_PEMERIKSAAN', jenis_event: 'HASIL_PEMERIKSAAN', ref_id: id, referensi_id: id,
          pesan: String(d.wa_pesan || ('Hasil Pemeriksaan Kesehatan ' + row.nama_pasien + ' siap.')),
          status: 'ANTRI', percobaan: 0, respon: '', catatan_error: '', dikirim_pada: '', sent_at: ''
        });
      }

      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: row.cabang_id,
        aksi: 'PEMERIKSAAN_PASIEN_SAVE', entitas: 'PEMERIKSAAN_PASIEN', entitas_id: id,
        diff_sesudah_json: JSON.stringify({ nama_pasien: row.nama_pasien, td: row.tensi_sistol ? (row.tensi_sistol + '/' + row.tensi_diastol) : '', gula: row.gula_darah || '', kolesterol: row.kolesterol_total || '', asam_urat: row.asam_urat || '' })
      });
      db.epoch++;
      saveDb(db);
      return { item: maskRow(row, role, 'PEMERIKSAAN_PASIEN', { maskClinical: poctCtxSaveD.clinicallyMasked }), jurnal_entry: poctJrnEntry, updated_member: updatedMemberPoctD };
    }

    if (action === 'pemeriksaan.markWaSent') {
      const id = String((d && d.id_periksa) || '').trim();
      const rec = (db.pemeriksaan_pasien || []).find((x) => x.id_periksa === id);
      if (!rec) throw new Error('Data pemeriksaan tidak ditemukan: ' + id);
      if (role !== 'Pemilik' && rec.cabang_id && String(rec.cabang_id) !== cabang) {
        throw new Error('AKSES DITOLAK: Data pemeriksaan milik cabang lain.');
      }
      const poctCtxWaD = _getDemoPoctPermContext(db, role, userId, tokenPayload);
      if (!poctCtxWaD.hasPemeriksaan) {
        const ePoctWa = new Error('AKSES DITOLAK: Akun tidak memiliki izin modul Pemeriksaan Pasien (POCT).');
        ePoctWa.statusCode = 403;
        throw ePoctWa;
      }
      const stamp = (d && d.via === 'FONNTE' ? 'TERKIRIM_FONNTE (' : 'TERKIRIM_WA (') + _witaStampDemo(nowDt) + ')';
      const nextWaNorm = (d && d.no_wa) ? _demoHp62(d.no_wa) : '';
      rec.wa_terkirim = stamp;
      if (nextWaNorm) rec.no_wa = nextWaNorm;
      rec.updated_at = nowIso;
      if (d && d.via === 'FONNTE' && (nextWaNorm || rec.no_wa) && d.wa_pesan) {
        const antIdSent = 'NTF-CHK-' + Date.now().toString().slice(-4);
        const recCabSent = String(rec.cabang_id || cabang || 'ONS-01').trim() || 'ONS-01';
        db.antrian_notif.unshift({
          id_antrian: antIdSent, id_notif: antIdSent, cabang_id: recCabSent,
          dibuat_pada: nowIso, created_at: nowIso, kanal: 'WA', channel: 'WA', tujuan: nextWaNorm || _demoHp62(rec.no_wa),
          nama_penerima: rec.nama_pasien, subjek: 'Hasil Pemeriksaan Kesehatan',
          event: 'HASIL_PEMERIKSAAN', jenis_event: 'HASIL_PEMERIKSAAN', ref_id: id, referensi_id: id,
          pesan: String(d.wa_pesan), status: 'TERKIRIM', percobaan: 1, respon: '', catatan_error: '', dikirim_pada: nowIso, sent_at: nowIso
        });
      }
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role,
        cabang_id: rec.cabang_id || cabang, aksi: 'PEMERIKSAAN_WA_SENT', entitas: 'PEMERIKSAAN_PASIEN', entitas_id: id
      });
      db.epoch++;
      saveDb(db);
      return { ok: true, id_periksa: id, wa_terkirim: stamp, no_wa: rec.no_wa || '' };
    }

    if (action === 'pemeriksaan.delete') {
      if (role !== 'Pemilik' && role !== 'APJ') throw new Error('Hanya Pemilik / APJ yang berhak menghapus data pemeriksaan.');
      const id = String((d && d.id_periksa) || '').trim();
      const idx = (db.pemeriksaan_pasien || []).findIndex((x) => x.id_periksa === id);
      if (idx < 0) throw new Error('Data pemeriksaan tidak ditemukan.');
      const poctDel = db.pemeriksaan_pasien[idx];
      if (role !== 'Pemilik' && poctDel.cabang_id && String(poctDel.cabang_id) !== cabang) {
        throw new Error('AKSES DITOLAK: Data pemeriksaan milik cabang lain.');
      }
      const poctDelCab = poctDel.cabang_id || cabang;
      const poctPerDel = _extractDemoPeriodeFromTanggal(poctDel.tanggal);
      if (poctPerDel) _assertDemoPeriodNotLocked(db, poctPerDel, poctDelCab);
      const _poctRefBase = (ref) => String(ref || '').replace(/\s*\[AKUN:[^\]]+\]\s*$/i, '').trim();
      const linkedJrns = (db.jurnal_keuangan || []).filter((j) =>
        j && j.jenis_trx === 'MASUK_LAYANAN_KLINIS' && _poctRefBase(j.referensi_id) === id && (!j.cabang_id || !poctDel.cabang_id || String(j.cabang_id) === String(poctDel.cabang_id))
      );
      linkedJrns.forEach((j) => {
        if (String(j.status_lock || '').toUpperCase() === 'TERKUNCI' || _isDemoPeriodLocked(db, j.periode_bulan, j.cabang_id || poctDelCab)) {
          throw new Error('Periode akuntansi ' + (j.periode_bulan || poctPerDel || witaMonthNow) + ' sudah TERKUNCI; pemeriksaan tidak dapat dihapus.');
        }
      });
      if (linkedJrns.some((j) => Number(j.nominal || 0) > 0)) {
        _assertDemoPeriodNotLocked(db, witaMonthNow, poctDelCab, 'Periode akuntansi ' + witaMonthNow + ' sudah TERKUNCI untuk mencatat jurnal pembalikan.');
      }
      db.pemeriksaan_pasien.splice(idx, 1);
      const reversalJurnalDemo = [];
      linkedJrns.forEach((j, revIdx) => {
        const nomRev = Number(j.nominal || 0);
        if (nomRev <= 0) return;
        const akunMatch = String(j.referensi_id || '').match(/\[AKUN:[^\]]+\]/i);
        const revRow = {
          id_jurnal: 'JRN-REV-' + Date.now() + '-' + revIdx,
          tanggal: nowIso,
          cabang_id: j.cabang_id || poctDelCab,
          jenis_trx: 'KELUAR_LAINNYA',
          kategori: 'Pembalikan Layanan Klinis (Hapus ' + id + ')',
          nominal: nomRev,
          metode: j.metode || 'TUNAI',
          referensi_id: 'REV-' + id + (akunMatch ? ' ' + akunMatch[0] : ''),
          periode_bulan: witaMonthNow,
          status_lock: 'TERBUKA',
          user_id: userId
        };
        db.jurnal_keuangan.unshift(revRow);
        reversalJurnalDemo.push(revRow);
      });
      let updatedMemberPoctDel = null;
      if (poctDel.id_member) {
        const defBrPoctDel = _demoDefBranch();
        const delPoctBr = String(poctDelCab || defBrPoctDel).trim() || defBrPoctDel;
        const mbrPoct = (db.members || []).find((m) => String(m.id_member) === String(poctDel.id_member) && (String(m.cabang_id || defBrPoctDel).trim() || defBrPoctDel) === delPoctBr);
        if (mbrPoct) {
          let arrSkr = [];
          try { arrSkr = JSON.parse(mbrPoct.riwayat_skrining_json || '[]'); } catch (_) { arrSkr = []; }
          if (Array.isArray(arrSkr)) {
            mbrPoct.riwayat_skrining_json = JSON.stringify(arrSkr.filter((s) => s && String(s.id_periksa || '') !== id));
          }
          updatedMemberPoctDel = maskRow(mbrPoct, role, 'MEMBER_PRB_KRONIS');
        }
      }
      db.audit_log.unshift({
        id_audit: 'AUD-' + Date.now(), timestamp: nowIso, user_id: userId, role,
        cabang_id: poctDelCab, aksi: 'PEMERIKSAAN_PASIEN_DELETE', entitas: 'PEMERIKSAAN_PASIEN', entitas_id: id
      });
      db.epoch++;
      saveDb(db);
      return { ok: true, id_periksa: id, reversal_jurnal: reversalJurnalDemo, updated_member: updatedMemberPoctDel };
    }

    if (action === 'db.auditAndRepair') {
      const dryRun = !!(d && d.dry_run === true);
      if (!dryRun && role !== 'Pemilik') {
        throw new Error('AKSES DITOLAK: Mode Perbaikan Database (non-dry-run) hanya boleh dijalankan oleh Pemilik.');
      }
      const issues = [];
      let stokSynced = 0; let negBatchesCount = 0; let piutangSynced = 0; let hutangSynced = 0; let spSynced = 0; let jurnalBackfilled = 0; let lockedJurnalSkipped = 0; let tagihanSynced = 0; let obatStockSynced = 0; let legacyNorm = 0;
      (db.members || []).forEach((m) => {
        const p = String(m.program_prb || '').toUpperCase();
        if (p === 'PRB_BPJS' || p === 'PRB' || p === 'PRB_KRONIS') {
          issues.push('Member ' + m.id_member + ' berlabel legacy ' + p);
          if (!dryRun) { m.program_prb = p === 'PRB_KRONIS' ? 'TERAPI_RUTIN' : 'MEMBER_RUTIN'; legacyNorm++; }
        }
      });
      (db.stok_batch || []).forEach((b) => {
        const q = Number(b.qty_sisa || 0); const st = String(b.status_batch || 'AKTIF').toUpperCase();
        if (q < 0 && st === 'AKTIF') {
          negBatchesCount++;
          issues.push('Batch ' + b.no_batch + ' memiliki utang stok negatif aktif (qty_sisa=' + q + ')');
        } else if ((q === 0 && st === 'AKTIF') || (q > 0 && st === 'HABIS')) {
          issues.push('Batch ' + b.no_batch + ' status tidak sinkron dengan qty_sisa');
          if (!dryRun) { b.status_batch = q === 0 ? 'HABIS' : 'AKTIF'; stokSynced++; }
        }
      });
      const defaultBranchAuditDemo = (global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) ? String(global.ONS_CONFIG.DEFAULT_BRANCH) : 'ONS-01';
      const trxByNo = {};
      (db.penjualan || []).forEach((t) => {
        if (t.no_invoice) {
          const tCab = String(t.cabang_id || '').trim() || defaultBranchAuditDemo;
          trxByNo[tCab + '|' + String(t.no_invoice)] = t;
        }
      });
      (db.piutang_pelanggan || []).forEach((p) => {
        const pCab = String(p.cabang_id || '').trim() || defaultBranchAuditDemo;
        const trx = p.no_invoice ? trxByNo[pCab + '|' + String(p.no_invoice)] : null;
        const pTagihan = Math.max(0, Number(p.total_tagihan || 0));
        const pDibayar = Math.max(0, Number(p.total_dibayar || 0));
        const pCurSt = String(p.status_piutang || '').toUpperCase();
        const isOrphanBatalReturD = !trx && pCurSt === 'BATAL_RETUR' && pTagihan <= 0 && pDibayar <= 0;
        if (isOrphanBatalReturD || (trx && (_isDemoInactiveSaleStatus(trx.status_trx) || (String(trx.status_trx || '').toUpperCase() === 'RETUR_SEBAGIAN' && pTagihan <= 0 && pDibayar <= 0)))) {
          if (pCurSt !== 'BATAL_RETUR' || Number(p.sisa_piutang || 0) > 0) {
            issues.push('Piutang ' + p.id_piutang + ' nota RETUR masih aktif');
            if (!dryRun) { p.sisa_piutang = 0; p.status_piutang = 'BATAL_RETUR'; piutangSynced++; }
          }
        } else {
          const calcSisa = Math.max(0, Number(p.total_tagihan || 0) - Number(p.total_dibayar || 0));
          const expSt = calcSisa <= 0 ? 'LUNAS' : (Number(p.total_dibayar || 0) > 0 ? 'SEBAGIAN' : 'BELUM_LUNAS');
          if (Math.abs(calcSisa - Number(p.sisa_piutang || 0)) > 0 || p.status_piutang !== expSt) {
            issues.push('Piutang ' + p.id_piutang + ' sisa/status tidak sinkron');
            if (!dryRun) { p.sisa_piutang = calcSisa; p.status_piutang = expSt; piutangSynced++; }
          }
          if (expSt === 'LUNAS' && trx && !_isDemoInactiveSaleStatus(trx.status_trx) && trx.status_trx !== 'LUNAS' && trx.status_trx !== 'RETUR_SEBAGIAN' && !dryRun) trx.status_trx = 'LUNAS';
        }
      });
      const fakturBySp = {};
      (db.faktur_pbf || []).forEach((f) => {
        const jnsPen = String(f.jenis_penerimaan || '').toUpperCase();
        const stBayarFak = String(f.status_bayar || '').toUpperCase();
        const stBarFak = String(f.status_bar || '').toUpperCase();
        if (stBayarFak === 'DIBATALKAN' || stBayarFak === 'BATAL' || stBarFak === 'DIBATALKAN') return;
        if (jnsPen === 'KONSINYASI' || stBayarFak === 'KONSINYASI') return;
        const fSpNo = String(f.no_sp || '').trim();
        if (fSpNo && fSpNo !== '-') {
          const fCab = String(f.cabang_id || '').trim() || defaultBranchAuditDemo;
          fakturBySp[fCab + '|' + fSpNo] = f;
        }
        const net = Math.max(0, Number(f.netto_hutang !== undefined && f.netto_hutang !== '' ? f.netto_hutang : (f.total_bruto || 0)));
        const hasSisa = f.sisa_hutang !== undefined && f.sisa_hutang !== null && String(f.sisa_hutang).trim() !== '';
        const sisaRaw = hasSisa ? Number(f.sisa_hutang) : (stBayarFak === 'LUNAS' ? 0 : net);
        const sisa = Math.min(net, Math.max(0, Number.isFinite(sisaRaw) ? sisaRaw : net));
        const expSt = sisa <= 0 ? 'LUNAS' : (sisa < net ? 'SEBAGIAN' : 'BELUM_LUNAS');
        if (stBayarFak !== expSt || !hasSisa || sisa !== Number(f.sisa_hutang)) {
          issues.push('Faktur PBF ' + f.no_faktur_pbf + ' status/sisa tidak konsisten');
          if (!dryRun) { f.sisa_hutang = sisa; f.status_bayar = expSt; hutangSynced++; }
        }
      });
      (db.surat_pesanan || []).forEach((sp) => {
        const spNo = String(sp.no_sp || '').trim();
        const spCab = String(sp.cabang_id || '').trim() || defaultBranchAuditDemo;
        const activeF = (spNo && spNo !== '-') ? fakturBySp[spCab + '|' + spNo] : null;
        if (activeF && String(sp.status_sp || '').toUpperCase() === 'DIKIRIM_PBF') {
          issues.push('SP ' + sp.no_sp + ' sudah punya faktur tetapi status masih DIKIRIM_PBF');
          if (!dryRun) {
            sp.status_sp = 'SELESAI_DITERIMA';
            if (!sp.no_faktur_pbf && activeF.no_faktur_pbf) sp.no_faktur_pbf = activeF.no_faktur_pbf;
            if (!sp.tgl_diterima && activeF.tgl_faktur) sp.tgl_diterima = activeF.tgl_faktur;
            spSynced++;
          }
        }
      });
      const jSet = new Set();
      const dpJSetAudit = new Set();
      (db.jurnal_keuangan || []).forEach((j) => {
        const baseRef = String(j.referensi_id || '').replace(/\s*\[AKUN:[^\]]+\]/gi, '').trim();
        if (baseRef) {
          const jCab = String(j.cabang_id || '').trim() || defaultBranchAuditDemo;
          const jTp = String(j.jenis_trx || '').toUpperCase();
          jSet.add(jCab + '|' + jTp + '|' + baseRef);
          if (jTp === 'MASUK_PIUTANG' && String(j.kategori || '').indexOf('DP Piutang POS') === 0) {
            dpJSetAudit.add(jCab + '|' + baseRef);
          }
        }
      });
      (db.penjualan || []).forEach((t, tIdx) => {
        const tMetUp = String(t.metode_bayar || '').toUpperCase();
        const grand = Number(t.grand_total || 0);
        const tCab = String(t.cabang_id || '').trim() || defaultBranchAuditDemo;
        if (!_isDemoInactiveSaleStatus(t.status_trx) && (tMetUp === 'PIUTANG' || tMetUp === 'TEMPO') && t.no_invoice) {
          const dpAmt = Math.min(Math.max(0, grand), Math.max(0, Number(t.tunai_diterima || 0)));
          if (dpAmt > 0 && !dpJSetAudit.has(tCab + '|' + String(t.no_invoice))) {
            const jPerDp = _extractDemoPeriodeFromTanggal(t.tanggal || witaToday) || witaMonthNow;
            if (_isDemoPeriodLocked(db, jPerDp, tCab)) {
              issues.push('Nota Piutang POS ' + t.no_invoice + ' belum memiliki jurnal DP MASUK_PIUTANG (dilewati backfill: periode ' + jPerDp + ' TERKUNCI)');
              lockedJurnalSkipped++;
            } else {
              issues.push('Nota Piutang POS ' + t.no_invoice + ' belum memiliki jurnal DP MASUK_PIUTANG');
              if (!dryRun) {
                db.jurnal_keuangan.push({
                  id_jurnal: 'JRN-FIX-DP-' + Date.now() + '-' + tIdx,
                  tanggal: t.tanggal || nowIso,
                  cabang_id: t.cabang_id || defaultBranchAuditDemo,
                  jenis_trx: 'MASUK_PIUTANG',
                  kategori: 'DP Piutang POS (' + t.no_invoice + ')',
                  nominal: dpAmt,
                  metode: 'TUNAI',
                  referensi_id: t.no_invoice + ' [AKUN:KAS-01]',
                  periode_bulan: jPerDp,
                  status_lock: 'TERBUKA',
                  user_id: t.kasir_id || 'SYSTEM_SYNC'
                });
                jurnalBackfilled++;
              }
            }
          }
          return;
        }
        if (!_isDemoInactiveSaleStatus(t.status_trx) && tMetUp !== 'PIUTANG' && tMetUp !== 'TEMPO' && grand > 0 && t.no_invoice) {
          if (!jSet.has(tCab + '|MASUK_PENJUALAN|' + t.no_invoice) && !jSet.has(tCab + '|PENJUALAN_POS|' + t.no_invoice)) {
            const jPer = _extractDemoPeriodeFromTanggal(t.tanggal || witaToday) || witaMonthNow;
            if (_isDemoPeriodLocked(db, jPer, tCab)) {
              issues.push('Nota POS ' + t.no_invoice + ' belum memiliki jurnal MASUK_PENJUALAN (dilewati backfill: periode ' + jPer + ' TERKUNCI)');
              lockedJurnalSkipped++;
              return;
            }
            issues.push('Nota POS ' + t.no_invoice + ' belum memiliki jurnal MASUK_PENJUALAN');
            if (!dryRun) {
              const jBaseTs = Date.now() + '-' + tIdx;
              const jCab = t.cabang_id || defaultBranchAuditDemo;
              const jTgl = t.tanggal || nowIso;
              const jKat = t.channel || 'POS Kasir';
              const jUid = t.kasir_id || 'SYSTEM_SYNC';
              if (tMetUp === 'SPLIT') {
                const sp = _parseDemoSplitParts(t.detail_split, grand);
                if (sp.cashPart > 0) {
                  db.jurnal_keuangan.push({
                    id_jurnal: 'JRN-FIX-' + jBaseTs + '-C', tanggal: jTgl, cabang_id: jCab,
                    jenis_trx: 'MASUK_PENJUALAN', kategori: jKat, nominal: sp.cashPart,
                    metode: 'TUNAI', referensi_id: t.no_invoice + ' [AKUN:KAS-01]', periode_bulan: jPer,
                    status_lock: 'TERBUKA', user_id: jUid
                  });
                  jurnalBackfilled++;
                }
                if (sp.qrisPart > 0) {
                  db.jurnal_keuangan.push({
                    id_jurnal: 'JRN-FIX-' + jBaseTs + '-QR', tanggal: jTgl, cabang_id: jCab,
                    jenis_trx: 'MASUK_PENJUALAN', kategori: jKat, nominal: sp.qrisPart,
                    metode: 'QRIS', referensi_id: t.no_invoice + ' [AKUN:WALLET-01]', periode_bulan: jPer,
                    status_lock: 'TERBUKA', user_id: jUid
                  });
                  jurnalBackfilled++;
                }
                if (sp.transferPart > 0) {
                  db.jurnal_keuangan.push({
                    id_jurnal: 'JRN-FIX-' + jBaseTs + '-TR', tanggal: jTgl, cabang_id: jCab,
                    jenis_trx: 'MASUK_PENJUALAN', kategori: jKat, nominal: sp.transferPart,
                    metode: 'TRANSFER', referensi_id: t.no_invoice + ' [AKUN:BANK-01]', periode_bulan: jPer,
                    status_lock: 'TERBUKA', user_id: jUid
                  });
                  jurnalBackfilled++;
                }
              } else {
                const m = tMetUp || 'TUNAI';
                const tag = _resolveDemoCashAccountTag(m);
                db.jurnal_keuangan.push({
                  id_jurnal: 'JRN-FIX-' + jBaseTs, tanggal: jTgl, cabang_id: jCab,
                  jenis_trx: 'MASUK_PENJUALAN', kategori: jKat, nominal: grand,
                  metode: t.metode_bayar || 'TUNAI', referensi_id: t.no_invoice + ' [AKUN:' + tag + ']', periode_bulan: jPer,
                  status_lock: 'TERBUKA', user_id: jUid
                });
                jurnalBackfilled++;
              }
            }
          }
        }
      });
      (db.tagihan || []).forEach((tg) => {
        const stTg = String(tg.Status || '').toUpperCase();
        if (stTg === 'BATAL' || stTg === 'MENUNGGU_VERIFIKASI') return;
        const net = Math.max(0, Number(tg.Nominal || 0) - Number(tg.Potongan || 0));
        const bayar = Math.max(0, Number(tg.Terbayar || 0));
        const expSt = (net <= 0 || bayar >= net) ? 'LUNAS' : (bayar > 0 ? 'SEBAGIAN' : 'BELUM_BAYAR');
        if (net !== Number(tg.Netto || 0) || stTg !== expSt) {
          issues.push('Tagihan ' + (tg.ID || '-') + ' Netto/Status tidak sinkron');
          if (!dryRun) {
            tg.Netto = net;
            tg.Status = expSt;
            tagihanSynced++;
          }
        }
      });
      const batchQtyByObatDemo = {};
      const activeBatchesByObatDemo = {};
      (db.stok_batch || []).forEach((b) => {
        if (b.cabang_id && String(b.cabang_id) !== String(defaultBranchAuditDemo)) return;
        if (String(b.status_batch || 'AKTIF').toUpperCase() !== 'AKTIF') return;
        const oid = String(b.id_obat || '').trim();
        if (!oid) return;
        batchQtyByObatDemo[oid] = (batchQtyByObatDemo[oid] || 0) + Number(b.qty_sisa || 0);
        if (Number(b.qty_sisa || 0) > 0) {
          if (!activeBatchesByObatDemo[oid]) activeBatchesByObatDemo[oid] = [];
          activeBatchesByObatDemo[oid].push(b);
        }
      });
      const staleObatIdsDemo = [];
      (db.master_obat || []).forEach((o) => {
        const oid = String(o.id_obat || '').trim();
        if (!oid) return;
        const calcQty = batchQtyByObatDemo[oid] || 0;
        let isStaleOb = Number(o.stok || 0) !== calcQty;
        const posBList = (activeBatchesByObatDemo[oid] || []).slice().sort((a, b) => (_normalizeDateIsoDemo(a.tgl_kadaluarsa) || '9999-12-31').localeCompare(_normalizeDateIsoDemo(b.tgl_kadaluarsa) || '9999-12-31'));
        const sellBList = posBList.filter((x) => {
          const ed = _normalizeDateIsoDemo(x.tgl_kadaluarsa);
          return !ed || ed >= witaToday;
        });
        const nearestB = sellBList[0] || posBList[0] || null;
        if (!isStaleOb && nearestB) {
          const expEd = _normalizeDateIsoDemo(nearestB.tgl_kadaluarsa);
          const curEd = _normalizeDateIsoDemo(o.tgl_kadaluarsa);
          if ((expEd && curEd !== expEd) || (nearestB.no_batch && String(o.no_batch || '') !== String(nearestB.no_batch))) {
            isStaleOb = true;
          }
        } else if (!isStaleOb && !nearestB && calcQty <= 0 && _normalizeDateIsoDemo(o.tgl_kadaluarsa) !== '') {
          isStaleOb = true;
        }
        if (isStaleOb) staleObatIdsDemo.push(oid);
      });
      if (staleObatIdsDemo.length) {
        issues.push(staleObatIdsDemo.length + ' produk Master Obat memiliki ringkasan stok tidak sinkron dengan Stok Batch aktif');
      }
      if (!dryRun) {
        if (staleObatIdsDemo.length) {
          _syncDemoMasterStockAndEd(db, staleObatIdsDemo, defaultBranchAuditDemo);
          obatStockSynced = staleObatIdsDemo.length;
        }
        if (Array.isArray(db.mutasi_cabang) && db.mutasi_cabang.length === 0) db.mutasi_cabang = [];
        db.epoch++;
        saveDb(db);
      }
      return {
        ok: true,
        mode: dryRun ? 'SCAN_PREVIEW' : 'REPAIRED',
        issues,
        sheets_deleted: [],
        sheets_healed_headers: [],
        empty_rows_removed: 0,
        legacy_normalized: legacyNorm,
        stok_batch_synced: stokSynced,
        negative_stock_batches: negBatchesCount,
        piutang_synced: piutangSynced,
        hutang_pbf_synced: hutangSynced,
        sp_synced: spSynced,
        jurnal_backfilled: jurnalBackfilled,
        locked_jurnal_skipped: lockedJurnalSkipped,
        tagihan_synced: tagihanSynced,
        obat_stock_synced: obatStockSynced,
        pesan: dryRun ? ('Pindai Selesai: ' + issues.length + ' temuan sinkronisasi.') : ('Sinkronisasi Demo DB selesai (' + (stokSynced + piutangSynced + hutangSynced + spSynced + jurnalBackfilled + tagihanSynced + obatStockSynced + legacyNorm) + ' perbaikan).')
      };
    }

    if (action === 'system.factoryReset') {
      if (role !== 'Pemilik') throw new Error('Hanya Pemilik yang dapat melakukan Reset Data Pabrik.');
      const isRestoreDemo = Boolean(d && d.demo_mode === 'restore_demo');
      const clearJadwalReset = isRestoreDemo
        ? (d.hapus_jadwal !== false)
        : Boolean(d && d.hapus_jadwal === true);
      const clearPayrollReset = Boolean(d && d.hapus_payroll === true);
      const _clearDemoResetLocalCaches = (targetDb, clearMasterLs, clearJadwalLs, clearPayrollLs) => {
        try {
          const lsKeysClear = [
            'ons_cash_drawer_tx_v1',
            'ons_lost_sales_v10', 'ons_lost_sales_v1', 'ons_pos_lost_sales',
            'ons_dash_lost_sales_v1',
            'ONS_MANUAL_UTANG_V1', 'ONS_MANUAL_PIUTANG_V1', 'ONS_TTF_PIUTANG_V1',
            'ONS_PURCHASE_PLANS_V1', 'ONS_FAKTUR_DRAFTS_V1', 'ONS_KONSINYASI_DRAFTS_V1',
            'ONS_RETUR_DRAFTS_V1', 'ONS_SP_DRAFTS_V1', 'ons_sp_drafts_v1',
            'ONS_INTERNAL_TRANSFERS_V1', 'ONS_TRANSFER_DRAFTS_V1', 'ONS_ADJ_META_V1',
            'ONS_OPNAME_HIST_V1', 'ONS_SALES_STAFF_V1', 'ons_pub_recent_orders_v1',
            'ons_pub_customer_v1', 'ons_farma_offline_queue', 'ons_farma_v10_offline_queue',
            'ONS_PRESENSI_LOGS_V1', 'ons_farma_tele_refill_patients_v2',
            'ONS_POS_CARTS_V1'
          ];
          if (clearMasterLs) {
            lsKeysClear.push('ONS_PELANGGAN_EXTRA_V1', 'ONS_DOKTER_EXTRA_V1', 'ONS_SUPPLIER_EXTRA_V1', 'ONS_EXTRA_MASTER_PENDING_V1', 'ons_price_changed_log_v1');
          }
          if (clearPayrollLs) {
            lsKeysClear.push('ONS_PAYROLL_CONFIG_V1');
          }
          if (clearJadwalLs) {
            lsKeysClear.push('ONS_JADWAL_KERJA_V1', 'ONS_JADWAL_PERIODE_V1', 'ONS_JADWAL_WEEK_IDX_V1', 'ONS_JADWAL_AUTO_CFG_V1', 'ONS_JADWAL_META_V1');
          }
          const knownBrs = new Set([_demoDefBranch(), cabang, 'ONS-01', 'ONS-02', 'ONS-03']);
          if (targetDb && targetDb.profil_usaha_branches && typeof targetDb.profil_usaha_branches === 'object') {
            Object.keys(targetDb.profil_usaha_branches).forEach((b) => { if (b) knownBrs.add(String(b).trim()); });
          }
          if (targetDb && targetDb.shared_sync_branches && typeof targetDb.shared_sync_branches === 'object') {
            Object.keys(targetDb.shared_sync_branches).forEach((b) => { if (b) knownBrs.add(String(b).trim()); });
          }
          const prefixes = lsKeysClear.map((k) => k + '__');
          if (typeof localStorage !== 'undefined') {
            const extraMatched = [];
            const _shouldClearPrefixed = (lk) => Boolean(lk && (
              prefixes.some((pf) => lk.indexOf(pf) === 0) ||
              lk.indexOf('ONS_POS_CARTS_V1') === 0 ||
              (clearJadwalLs && lk.indexOf('ONS_JADWAL_') === 0)
            ));
            if (typeof localStorage.length === 'number' && typeof localStorage.key === 'function') {
              for (let li = 0; li < localStorage.length; li++) {
                const lk = localStorage.key(li);
                if (_shouldClearPrefixed(lk) && extraMatched.indexOf(lk) === -1) {
                  extraMatched.push(lk);
                }
              }
            }
            try {
              Object.keys(localStorage).forEach((lk) => {
                if (_shouldClearPrefixed(lk) && extraMatched.indexOf(lk) === -1) {
                  extraMatched.push(lk);
                }
              });
            } catch (_) {}
            extraMatched.forEach((lk) => { try { localStorage.removeItem(lk); } catch (_) {} });
          }
          lsKeysClear.forEach((k) => {
            try { localStorage.removeItem(k); } catch (_) {}
            knownBrs.forEach((b) => {
              if (!b) return;
              try { localStorage.removeItem(k + '__' + b); } catch (_) {}
            });
          });
          knownBrs.forEach((b) => {
            if (!b) return;
            try { localStorage.removeItem('ONS_POS_CARTS_V1::' + userId + '::' + b); } catch (_) {}
          });
          if (global.ONSApi && typeof global.ONSApi.clearCachedReads === 'function') {
            global.ONSApi.clearCachedReads();
          }
        } catch (_) {}
      };
      const _restoreSharedOpKeys = [
        'cash_drawer_tx', 'lost_sales', 'purchase_plans',
        'manual_utang', 'manual_piutang', 'ttf_piutang',
        'opname_hist', 'internal_transfers', 'presensi_logs', 'tele_refill',
        'adj_meta', 'extra_master_meta'
      ];
      if (clearJadwalReset) _restoreSharedOpKeys.push('jadwal_kerja');
      if (d && d.demo_mode === 'restore_demo') {
        const fresh = buildDemoSampleData();
        fresh.profil_usaha = db.profil_usaha || defaultProfilUsaha();
        if (db.profil_usaha_branches && typeof db.profil_usaha_branches === 'object') fresh.profil_usaha_branches = db.profil_usaha_branches;
        if (Array.isArray(db.users) && db.users.length) fresh.users = db.users;
        if (db.rbac_permissions && typeof db.rbac_permissions === 'object') fresh.rbac_permissions = db.rbac_permissions;
        if (db.shared_sync && typeof db.shared_sync === 'object') {
          const cleanSharedSync = Object.assign({}, db.shared_sync);
          const keepJadwalRest = (!clearJadwalReset && cleanSharedSync.extra_master_meta && typeof cleanSharedSync.extra_master_meta === 'object' && Object.prototype.hasOwnProperty.call(cleanSharedSync.extra_master_meta, 'ONS_JADWAL_META_V1'))
            ? cleanSharedSync.extra_master_meta.ONS_JADWAL_META_V1
            : undefined;
          _restoreSharedOpKeys.forEach((kvKey) => { delete cleanSharedSync[kvKey]; });
          if (keepJadwalRest !== undefined) cleanSharedSync.extra_master_meta = { ONS_JADWAL_META_V1: keepJadwalRest };
          fresh.shared_sync = cleanSharedSync;
        }
        if (db.shared_sync_branches && typeof db.shared_sync_branches === 'object') {
          const cleanBrSync = {};
          Object.keys(db.shared_sync_branches).forEach((bKey) => {
            const bMap = db.shared_sync_branches[bKey];
            if (bMap && typeof bMap === 'object') {
              const copyB = Object.assign({}, bMap);
              const keepBrJadwalRest = (!clearJadwalReset && copyB.extra_master_meta && typeof copyB.extra_master_meta === 'object' && Object.prototype.hasOwnProperty.call(copyB.extra_master_meta, 'ONS_JADWAL_META_V1'))
                ? copyB.extra_master_meta.ONS_JADWAL_META_V1
                : undefined;
              _restoreSharedOpKeys.forEach((kvKey) => { delete copyB[kvKey]; });
              if (keepBrJadwalRest !== undefined) copyB.extra_master_meta = { ONS_JADWAL_META_V1: keepBrJadwalRest };
              cleanBrSync[bKey] = copyB;
            }
          });
          fresh.shared_sync_branches = cleanBrSync;
        }
        if (db.audit_system && typeof db.audit_system === 'object') fresh.audit_system = db.audit_system;
        if (db.audit_system_branches && typeof db.audit_system_branches === 'object') fresh.audit_system_branches = db.audit_system_branches;
        ensureV11Seed(fresh);
        fresh.audit_log.unshift({
          id_audit: 'AUD-DEMO-' + Date.now(), timestamp: nowIso, user_id: userId, role, cabang_id: cabang,
          aksi: 'RESTORE_DEMO_DATA', entitas: 'SYSTEM', entitas_id: 'DEMO',
          diff_sesudah_json: JSON.stringify({ info: 'Data contoh simulasi demo dipulihkan' })
        });
        saveDb(fresh);
        _clearDemoResetLocalCaches(fresh, true, clearJadwalReset, clearPayrollReset);
        return { ok: true, demo_mode: 'restore_demo', epoch: fresh.epoch, pesan: 'Data contoh Demo Simulasi berhasil dipulihkan!' };
      }
      const conf = String((d && d.konfirmasi) || '').trim().toUpperCase();
      if (conf !== 'RESET PABRIK') throw new Error('Konfirmasi salah. Ketik tepat: RESET PABRIK');
      const pin = String((d && d.pin) || '').trim();
      if (!pin) throw new Error('PIN Pemilik wajib diisi.');
      const pemMatch = _verifyDemoSupPin(db, pin, d && d.username, userId, cabang, { pemOnly: true });
      if (!pemMatch) throw new Error('PIN Pemilik salah (PIN Demo default: 123456).');

      const hapusMaster = !(d && d.hapus_master === false);
      const opKeys = [
        'stok_batch', 'mutasi_stok', 'kartu_stok', 'penjualan', 'detail_penjualan',
        'surat_pesanan', 'faktur_pbf', 'rekam_klinis', 'pemeriksaan_pasien',
        'jurnal_keuangan', 'shift_history', 'cold_chain',
        'tagihan', 'pembayaran', 'potongan', 'reminder_log',
        'de_dokumen', 'omnichannel_orders', 'crm_kontak', 'antrian_notif',
        'piutang_pelanggan', 'copy_resep', 'mutasi_cabang', 'konsinyasi_settlement',
        'konsinyasi_retur', 'retur_penjualan', 'retur_pbf', 'lost_sales'
      ];
      let totalCleared = 0;
      opKeys.forEach((k) => {
        if (Array.isArray(db[k])) totalCleared += db[k].length;
        db[k] = [];
      });
      if (hapusMaster) {
        ['master_obat', 'supplier_pbf', 'members', 'master_dokter'].forEach((k) => {
          if (Array.isArray(db[k])) totalCleared += db[k].length;
          db[k] = [];
        });
      } else if (Array.isArray(db.master_obat)) {
        db.master_obat.forEach((o) => {
          if (!o || typeof o !== 'object') return;
          o.stok = 0;
          o.stok_akhir = 0;
          o.stok_total = 0;
          o.no_batch = '';
          o.tgl_kadaluarsa = '';
        });
      }
      db.locked_periods = [];
      db.kw_counter = 1;
      db.doc_counter = 1;
      db.doc_counters_by_key = {};
      db._factory_reset_clean = true;

      // Akun login (users), Desain Struk (st_template), dan Log Audit (audit_log)
      // TETAP AMAN DIPERTAHANKAN sesuai instruksi pemilik!
      if (!Array.isArray(db.audit_log)) db.audit_log = [];
      db.audit_log.unshift({
        id_audit: 'AUD-RST-' + Date.now(),
        timestamp: nowIso,
        user_id: userId,
        role: role,
        cabang_id: cabang,
        aksi: 'FACTORY_RESET',
        entitas: 'SYSTEM',
        entitas_id: hapusMaster ? 'PRODUKSI_BERSIH_TOTAL' : 'PRODUKSI_BERSIH_TRANSAKSI',
        diff_sesudah_json: JSON.stringify({
          hapus_master: hapusMaster,
          baris_dihapus: totalCleared,
          dipertahankan: ['users (akun login)', 'st_template (desain struk)', 'audit_log (log audit)', 'profil_usaha']
        })
      });

      if (!db.shared_sync || typeof db.shared_sync !== 'object') db.shared_sync = {};
      const _resetSharedOpKeys = [
        'cash_drawer_tx', 'lost_sales', 'purchase_plans',
        'manual_utang', 'manual_piutang', 'ttf_piutang',
        'opname_hist', 'internal_transfers'
      ];
      const _resetDemoSharedBucket = (targetMap) => {
        if (!targetMap || typeof targetMap !== 'object') return;
        _resetSharedOpKeys.forEach((kvKey) => { delete targetMap[kvKey]; });
        targetMap.presensi_logs = [];
        targetMap.tele_refill = [];
        if (Object.prototype.hasOwnProperty.call(targetMap, 'adj_meta')) {
          targetMap.adj_meta = {};
        }
        if (clearJadwalReset) {
          targetMap.jadwal_kerja = [];
          if (targetMap.extra_master_meta && typeof targetMap.extra_master_meta === 'object') {
            delete targetMap.extra_master_meta.ONS_JADWAL_META_V1;
          }
        }
        if (hapusMaster && Object.prototype.hasOwnProperty.call(targetMap, 'extra_master_meta')) {
          const prevJadwalMeta = (!clearJadwalReset && targetMap.extra_master_meta && typeof targetMap.extra_master_meta === 'object' && Object.prototype.hasOwnProperty.call(targetMap.extra_master_meta, 'ONS_JADWAL_META_V1'))
            ? targetMap.extra_master_meta.ONS_JADWAL_META_V1
            : undefined;
          targetMap.extra_master_meta = prevJadwalMeta !== undefined ? { ONS_JADWAL_META_V1: prevJadwalMeta } : {};
        }
      };
      _resetDemoSharedBucket(db.shared_sync);
      if (db.shared_sync_branches && typeof db.shared_sync_branches === 'object') {
        Object.keys(db.shared_sync_branches).forEach((bKey) => {
          _resetDemoSharedBucket(db.shared_sync_branches[bKey]);
        });
      }
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);

      // Bersihkan juga cache browser & storage transaksi lokal
      _clearDemoResetLocalCaches(db, hapusMaster, clearJadwalReset, clearPayrollReset);

      return {
        ok: true,
        master_terhapus: hapusMaster,
        total_rows_cleared: totalCleared,
        epoch: db.epoch,
        pesan: 'Reset Data Pabrik selesai! ' + totalCleared + ' data transaksi dibersihkan. Akun login, desain struk & log audit tetap aman.'
      };
    }

    if (action === 'sync.getSharedState') {
      const readBrKv = (role !== 'Pemilik') ? cabang : String((d && d.cabang_id) || sessBranchRaw || _demoDefBranch());
      return { shared_sync: _filterDemoSharedSync(db, role, userId, tokenPayload, readBrKv) };
    }

    if (action === 'sync.saveSharedState') {
      const kvKey = String((d && d.kv_key) || '').trim();
      const pol = _DEMO_SHARED_KV_POLICY[kvKey];
      if (!pol) throw new Error('Kunci sinkronisasi tidak dikenal: ' + kvKey);
      const rawSyncReqBr = rawReqCabangBeforeClamp || String((d && d.cabang_id) || '').trim();
      const isAllSyncReq = rawSyncReqBr.toUpperCase() === 'ALL';
      if (isAllSyncReq && role !== 'Pemilik') {
        const eAllForb = new Error('Hanya Pemilik yang dapat mengakses konteks multi-cabang ALL.');
        eAllForb.statusCode = 403;
        throw eAllForb;
      }
      const canWriteKv = pol.write.includes(role) || _hasDemoSharedKvDelegatedPerm(db, kvKey, role, userId, tokenPayload);
      if (!canWriteKv) {
        const eKv = new Error('AKSES DITOLAK: Role ' + role + ' tidak berhak mengubah ' + kvKey);
        eKv.statusCode = 403;
        throw eKv;
      }
      const defBrKv = _demoDefBranch();
      const isAppendModeDemo = Boolean(d && d.mode === 'append');
      if (isAllSyncReq && role === 'Pemilik' && pol.isObject && ['adj_meta', 'payroll_config', 'jadwal_period_meta'].indexOf(kvKey) !== -1) {
        const eSelBrObj = new Error('Pilih cabang spesifik sebelum menyimpan ' + kvKey + '.');
        eSelBrObj.statusCode = 400;
        throw eSelBrObj;
      }
      if (isAllSyncReq && role === 'Pemilik' && !pol.isObject) {
        if (isAppendModeDemo || !Array.isArray(d && d.items)) {
          const eSelBr = new Error('Pilih cabang spesifik sebelum menyimpan ' + kvKey + '.');
          eSelBr.statusCode = 400;
          throw eSelBr;
        }
        const existingBrOrderD = [];
        const mainBucket = _getDemoSharedBucket(db, defBrKv, false);
        if (mainBucket && Object.prototype.hasOwnProperty.call(mainBucket, kvKey)) {
          existingBrOrderD.push(defBrKv);
        }
        if (db.shared_sync_branches && typeof db.shared_sync_branches === 'object') {
          Object.keys(db.shared_sync_branches).forEach((bName) => {
            const bObj = db.shared_sync_branches[bName];
            const bClean = String(bName || '').trim();
            if (bClean && bClean !== defBrKv && bObj && Object.prototype.hasOwnProperty.call(bObj, kvKey) && existingBrOrderD.indexOf(bClean) === -1) {
              existingBrOrderD.push(bClean);
            }
          });
        }
        const partitionedD = {};
        const partBrOrderD = [];
        const reqArrAllD = d.items.slice();
        const explicitClearAllD = Boolean(d && (d.confirm_clear_all === true || d.allow_clear_all === true));
        if (!reqArrAllD.length && (!explicitClearAllD || !existingBrOrderD.length)) {
          const eSelBrEmpty = new Error('Pilih cabang spesifik sebelum menyimpan ' + kvKey + '.');
          eSelBrEmpty.statusCode = 400;
          throw eSelBrEmpty;
        }
        reqArrAllD.forEach((rawIt) => {
          if (!rawIt || typeof rawIt !== 'object' || Array.isArray(rawIt)) {
            const eSelIt = new Error('Pilih cabang spesifik sebelum menyimpan ' + kvKey + '.');
            eSelIt.statusCode = 400;
            throw eSelIt;
          }
          const itBr = String(rawIt.cabang_id || '').trim();
          const itBrUp = itBr.toUpperCase();
          if (!itBr || itBrUp === 'ALL' || itBrUp === 'SEMUA' || itBrUp === 'NULL' || itBrUp === 'UNDEFINED' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,47}$/.test(itBr)) {
            const eSelBrBad = new Error('Pilih cabang spesifik sebelum menyimpan ' + kvKey + '.');
            eSelBrBad.statusCode = 400;
            throw eSelBrBad;
          }
          if (!Object.prototype.hasOwnProperty.call(partitionedD, itBr)) {
            partitionedD[itBr] = [];
            partBrOrderD.push(itBr);
          }
          partitionedD[itBr].push(Object.assign({}, rawIt, { cabang_id: itBr }));
        });
        const targetBranchesD = existingBrOrderD.slice();
        partBrOrderD.forEach((pBr) => {
          if (targetBranchesD.indexOf(pBr) === -1) targetBranchesD.push(pBr);
        });
        let combinedAllItemsD = [];
        targetBranchesD.forEach((tBr) => {
          const bucketD = _getDemoSharedBucket(db, tBr, true);
          const trimmedArrD = _trimDemoSharedKvVal(partitionedD[tBr] || [], pol.limit, false);
          bucketD[kvKey] = trimmedArrD;
          combinedAllItemsD = combinedAllItemsD.concat(trimmedArrD);
        });
        db.epoch = Number(db.epoch || 1) + 1;
        saveDb(db);
        return { ok: true, kv_key: kvKey, cabang_id: 'ALL', items: combinedAllItemsD, updated_at: nowIso };
      }
      const writeBrKv = (role === 'Pemilik')
        ? ((d && d.cabang_id && String(d.cabang_id).toUpperCase() !== 'ALL')
          ? String(d.cabang_id).trim()
          : ((sessBranchRaw && sessBranchRaw.toUpperCase() !== 'ALL') ? sessBranchRaw : defBrKv))
        : cabang;
      const targetSharedBucket = _getDemoSharedBucket(db, writeBrKv, true);
      const _normPresDateD = (raw) => {
        const s = String(raw == null ? '' : raw).trim();
        if (!s || s === '-') return '';
        const validYmdD = (yr, mo, dy) => {
          if (!Number.isFinite(yr) || !Number.isFinite(mo) || !Number.isFinite(dy) || mo < 1 || mo > 12 || dy < 1 || dy > 31) return '';
          const dt = new Date(Date.UTC(yr, mo - 1, dy));
          if (dt.getUTCFullYear() !== yr || (dt.getUTCMonth() + 1) !== mo || dt.getUTCDate() !== dy) return '';
          return String(yr) + '-' + ('0' + mo).slice(-2) + '-' + ('0' + dy).slice(-2);
        };
        let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
        if (m) return validYmdD(Number(m[1]), Number(m[2]), Number(m[3]));
        m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:\s.*)?$/);
        if (m) {
          let dy = Number(m[1]), mo = Number(m[2]);
          const yr = Number(m[3]);
          if (mo > 12 && dy <= 12) { const t = dy; dy = mo; mo = t; }
          return validYmdD(yr, mo, dy);
        }
        return '';
      };
      const _sameCanonD = (a, b) => {
        const _canonSortD = (v) => {
          if (v === null || typeof v !== 'object') return v;
          if (Array.isArray(v)) return v.map(_canonSortD);
          const out = {};
          Object.keys(v).sort().forEach((k) => { out[k] = _canonSortD(v[k]); });
          return out;
        };
        try { return JSON.stringify(_canonSortD(a)) === JSON.stringify(_canonSortD(b)); } catch (_) { return false; }
      };
      const _validateDemoKasirPresensiWrite = (prevItem, nextItem, todayWitaYmd) => {
        if (!nextItem || typeof nextItem !== 'object') {
          const eFmt = new Error('Format entri presensi tidak valid.');
          eFmt.statusCode = 400;
          throw eFmt;
        }
        const rawNextDateD = (nextItem.tgl !== undefined && nextItem.tgl !== null && String(nextItem.tgl).trim() !== '' && String(nextItem.tgl).trim() !== '-')
          ? String(nextItem.tgl).trim()
          : ((nextItem.tanggal !== undefined && nextItem.tanggal !== null && String(nextItem.tanggal).trim() !== '' && String(nextItem.tanggal).trim() !== '-')
            ? String(nextItem.tanggal).trim()
            : '');
        const nextYmd = _normPresDateD(rawNextDateD);
        if (rawNextDateD && !nextYmd) {
          const eInvDt = new Error('Format tanggal presensi tidak valid (gunakan YYYY-MM-DD).');
          eInvDt.statusCode = 400;
          throw eInvDt;
        }
        const nextKor = String(nextItem.koreksi_oleh === null || nextItem.koreksi_oleh === undefined ? '' : nextItem.koreksi_oleh).trim();
        const hasNextKor = Boolean(nextKor && nextKor !== 'null');
        if (!prevItem) {
          if (!nextYmd) {
            const eMissDt = new Error('Tanggal presensi wajib diisi (YYYY-MM-DD).');
            eMissDt.statusCode = 400;
            throw eMissDt;
          }
          if (nextYmd !== todayWitaYmd) {
            const eDt = new Error('Akses ditolak: Kasir hanya dapat mencatat presensi untuk hari ini (' + todayWitaYmd + ' WITA).');
            eDt.statusCode = 403;
            throw eDt;
          }
          if (hasNextKor) {
            const eKr = new Error('Akses ditolak: Kasir tidak berhak mengisi koreksi supervisor.');
            eKr.statusCode = 403;
            throw eKr;
          }
          return;
        }
        if (_sameCanonD(prevItem, nextItem)) return;
        const prevYmd = _normPresDateD(prevItem.tgl || prevItem.tanggal || '');
        const prevOut = String(prevItem.jam_pulang || prevItem.jam_keluar || '').trim();
        const hasPrevOut = Boolean(prevOut && prevOut !== '-');
        const prevKor = String(prevItem.koreksi_oleh === null || prevItem.koreksi_oleh === undefined ? '' : prevItem.koreksi_oleh).trim();
        const hasPrevKor = Boolean(prevKor && prevKor !== 'null');
        const isPastPrev = Boolean(prevYmd && prevYmd !== todayWitaYmd);
        if (hasPrevOut || hasPrevKor || isPastPrev) {
          const ePast = new Error('Akses ditolak: Kasir tidak dapat mengubah riwayat presensi yang sudah selesai, terkoreksi, atau tanggal sebelumnya.');
          ePast.statusCode = 403;
          throw ePast;
        }
        if ((prevYmd && nextYmd !== prevYmd) || (!prevYmd && nextYmd && nextYmd !== todayWitaYmd)) {
          const eChDt = new Error('Akses ditolak: Kasir tidak dapat mengubah atau menghapus tanggal presensi.');
          eChDt.statusCode = 403;
          throw eChDt;
        }
        const prevIn = String(prevItem.jam_masuk || '').trim();
        const nextIn = String(nextItem.jam_masuk || '').trim();
        if (prevIn && nextIn !== prevIn) {
          const eIn = new Error('Akses ditolak: Kasir tidak dapat mengubah jam masuk yang sudah tercatat.');
          eIn.statusCode = 403;
          throw eIn;
        }
        if (hasNextKor) {
          const eKr2 = new Error('Akses ditolak: Kasir tidak berhak mengisi koreksi supervisor.');
          eKr2.statusCode = 403;
          throw eKr2;
        }
      };
      const hasCrmWaSyncDemo = (kvKey === 'tele_refill') && _resolveDemoEffectivePerms(db, role, userId, tokenPayload).some((p) => {
        const sp = String(p || '');
        return sp === '*' || sp === 'crm-wa' || sp.indexOf('crm-wa:') === 0;
      });
      const kasirAppendOnly = Boolean(role === 'Kasir' && !hasCrmWaSyncDemo && ['cash_drawer_tx', 'lost_sales', 'tele_refill', 'internal_transfers', 'adj_meta', 'manual_utang', 'manual_piutang', 'ttf_piutang', 'buku_kas_pajak'].includes(kvKey));
      let rejectedCrossStaff = 0;
      let kasirIgnoredExisting = 0;
      if (pol.isObject) {
        const curObj = (targetSharedBucket[kvKey] && typeof targetSharedBucket[kvKey] === 'object' && !Array.isArray(targetSharedBucket[kvKey]))
          ? Object.assign({}, targetSharedBucket[kvKey]) : {};
        let appendObjDemo = null;
        if (isAppendModeDemo) {
          if (d.item !== undefined) {
            if (!d.item || typeof d.item !== 'object' || Array.isArray(d.item)) {
              const eAppObj = new Error('Payload item mode append untuk ' + kvKey + ' harus berupa objek JSON yang valid.');
              eAppObj.statusCode = 400;
              throw eAppObj;
            }
            appendObjDemo = d.item;
          } else if (d.items !== undefined) {
            if (!d.items || typeof d.items !== 'object' || Array.isArray(d.items)) {
              const eAppObjs = new Error('Payload items mode append untuk ' + kvKey + ' harus berupa objek JSON yang valid.');
              eAppObjs.statusCode = 400;
              throw eAppObjs;
            }
            appendObjDemo = d.items;
          } else {
            const eMissObj = new Error('Payload mode append untuk ' + kvKey + ' wajib menyertakan objek item.');
            eMissObj.statusCode = 400;
            throw eMissObj;
          }
          if (!Object.keys(appendObjDemo).length) {
            const eEmpObj = new Error('Payload mode append untuk ' + kvKey + ' tidak boleh kosong.');
            eEmpObj.statusCode = 400;
            throw eEmpObj;
          }
        }
        const _stripExtraTombstonesD = (srcMap) => {
          const cleanTop = {};
          Object.keys(srcMap || {}).forEach((bk) => {
            const bVal = srcMap[bk];
            if (bVal && typeof bVal === 'object' && !Array.isArray(bVal)) {
              if (bVal.__deleted === true) return;
              const cleanSub = {};
              Object.keys(bVal).forEach((ek) => {
                const ev = bVal[ek];
                if (ev && typeof ev === 'object' && !Array.isArray(ev) && ev.__deleted === true) return;
                if (ev !== undefined && ev !== null) cleanSub[ek] = ev;
              });
              cleanTop[bk] = cleanSub;
            } else if (bVal !== undefined) {
              cleanTop[bk] = bVal;
            }
          });
          return cleanTop;
        };
        const _mergeExtraMasterObjD = (baseMap, patchMap, allowDeleteBucket) => {
          const out = Object.assign({}, (baseMap && typeof baseMap === 'object' && !Array.isArray(baseMap)) ? baseMap : {});
          Object.keys(patchMap || {}).forEach((bk) => {
            const bkVal = patchMap[bk];
            if (bkVal && typeof bkVal === 'object' && !Array.isArray(bkVal) && bkVal.__deleted === true) {
              if (allowDeleteBucket) delete out[bk];
              return;
            }
            if (bkVal && typeof bkVal === 'object' && !Array.isArray(bkVal)) {
              const curSub = (out[bk] && typeof out[bk] === 'object' && !Array.isArray(out[bk])) ? Object.assign({}, out[bk]) : {};
              Object.keys(bkVal).forEach((entryId) => {
                const ev = bkVal[entryId];
                if (ev && typeof ev === 'object' && !Array.isArray(ev) && ev.__deleted === true) {
                  delete curSub[entryId];
                } else if (ev === undefined || ev === null) {
                  if (allowDeleteBucket) delete curSub[entryId];
                } else {
                  curSub[entryId] = ev;
                }
              });
              out[bk] = curSub;
            } else if (bkVal !== undefined && (allowDeleteBucket || !Object.prototype.hasOwnProperty.call(out, bk))) {
              out[bk] = bkVal;
            }
          });
          return out;
        };
        const isSupvDemoKv = role === 'Pemilik' || role === 'APJ';
        if (kvKey === 'extra_master_meta' && !isSupvDemoKv) {
          const allowedBuckets = _getDemoExtraMasterAllowedBuckets(db, role, userId, tokenPayload);
          const srcExtraObj = isAppendModeDemo
            ? appendObjDemo
            : ((d && d.items && typeof d.items === 'object' && !Array.isArray(d.items))
              ? d.items
              : ((d && d.item && typeof d.item === 'object' && !Array.isArray(d.item)) ? d.item : {}));
          const reqBuckets = Object.keys(srcExtraObj);
          if (!reqBuckets.length && !isAppendModeDemo) {
            const eEmptyExtra = new Error('AKSES DITOLAK: Peran ' + role + ' tidak berhak mengosongkan sub-bucket extra_master_meta.');
            eEmptyExtra.statusCode = 403;
            throw eEmptyExtra;
          }
          const deniedBuckets = reqBuckets.filter((bk) => allowedBuckets.indexOf(bk) === -1);
          if (deniedBuckets.length > 0) {
            const eDeniedExtra = new Error('AKSES DITOLAK: Tidak berhak menulis sub-bucket extra_master_meta (' + deniedBuckets.join(', ') + ').');
            eDeniedExtra.statusCode = 403;
            throw eDeniedExtra;
          }
          targetSharedBucket[kvKey] = _mergeExtraMasterObjD(curObj, srcExtraObj, false);
        } else if (kvKey === 'extra_master_meta' && isAppendModeDemo) {
          targetSharedBucket[kvKey] = _mergeExtraMasterObjD(curObj, appendObjDemo, true);
        } else if (kasirAppendOnly) {
          const srcKasirObj = isAppendModeDemo
            ? appendObjDemo
            : ((d && d.items && typeof d.items === 'object' && !Array.isArray(d.items))
              ? d.items
              : ((d && d.item && typeof d.item === 'object' && !Array.isArray(d.item)) ? d.item : {}));
          const nextObjK = Object.assign({}, curObj);
          Object.keys(srcKasirObj).forEach((kk) => {
            if (Object.prototype.hasOwnProperty.call(curObj, kk)) {
              if (!_sameCanonD(curObj[kk], srcKasirObj[kk])) kasirIgnoredExisting++;
              return;
            }
            nextObjK[kk] = srcKasirObj[kk];
          });
          targetSharedBucket[kvKey] = nextObjK;
        } else if (isAppendModeDemo) {
          targetSharedBucket[kvKey] = Object.assign({}, curObj, appendObjDemo);
        } else {
          const srcObj = (d && d.items && typeof d.items === 'object' && !Array.isArray(d.items))
            ? d.items : ((d && d.item && typeof d.item === 'object' && !Array.isArray(d.item)) ? d.item : {});
          targetSharedBucket[kvKey] = (kvKey === 'extra_master_meta')
            ? _stripExtraTombstonesD(srcObj)
            : Object.assign({}, srcObj);
        }
        targetSharedBucket[kvKey] = _trimDemoSharedKvVal(targetSharedBucket[kvKey], pol.limit, true);
      } else {
        const curList = Array.isArray(targetSharedBucket[kvKey]) ? targetSharedBucket[kvKey].slice() : [];
        let nextList;
        if (isAppendModeDemo) {
          let appendArrDemo = [];
          if (d.item !== undefined && d.item !== null) {
            if (typeof d.item !== 'object' || Array.isArray(d.item) || !Object.keys(d.item).length) {
              const eAppIt = new Error('Payload item mode append untuk ' + kvKey + ' wajib berupa objek data yang tidak kosong.');
              eAppIt.statusCode = 400;
              throw eAppIt;
            }
            appendArrDemo = [d.item];
          } else if (d.items !== undefined) {
            if (!Array.isArray(d.items) || !d.items.length) {
              const eAppArr = new Error('Payload items mode append untuk ' + kvKey + ' wajib berupa array objek yang tidak kosong.');
              eAppArr.statusCode = 400;
              throw eAppArr;
            }
            for (let ai = 0; ai < d.items.length; ai++) {
              const cand = d.items[ai];
              if (!cand || typeof cand !== 'object' || Array.isArray(cand) || !Object.keys(cand).length) {
                const eAppEl = new Error('Elemen mode append untuk ' + kvKey + ' wajib berupa objek data yang valid.');
                eAppEl.statusCode = 400;
                throw eAppEl;
              }
              appendArrDemo.push(cand);
            }
          } else {
            const eAppMiss = new Error('Payload mode append untuk ' + kvKey + ' wajib menyertakan item atau items.');
            eAppMiss.statusCode = 400;
            throw eAppMiss;
          }
          const isKasirPresensi = kvKey === 'presensi_logs' && role === 'Kasir';
          const idK = pol.idKey;
          const isDescCurDemo = _isDemoDescendingKvList(curList);
          const _kvItemIdD = (x) => {
            if (!x || typeof x !== 'object') return '';
            if (idK && x[idK] !== undefined && x[idK] !== null && String(x[idK]) !== '') return String(x[idK]);
            if (kvKey === 'presensi_logs') return String(x.id_presensi || x.id || '');
            return '';
          };
          nextList = curList;
          appendArrDemo.forEach((rawIt) => {
            let itemToSave = rawIt;
            if (isKasirPresensi) {
              if (itemToSave.id_user && String(itemToSave.id_user) !== String(userId)) {
                const errCrossA = new Error('Akses ditolak: Kasir tidak dapat menambah atau mengubah data presensi milik staf lain.');
                errCrossA.statusCode = 403;
                throw errCrossA;
              }
              itemToSave = Object.assign({}, itemToSave, { id_user: String(userId) });
            }
            const newId = _kvItemIdD(itemToSave);
            if (newId) {
              const idx = nextList.findIndex((x) => _kvItemIdD(x) === newId);
              if (idx >= 0) {
                if (kasirAppendOnly) {
                  if (!_sameCanonD(nextList[idx], itemToSave)) kasirIgnoredExisting++;
                } else {
                  if (isKasirPresensi) {
                    if (String(nextList[idx].id_user || '') !== String(userId)) {
                      const errCrossA2 = new Error('Akses ditolak: Kasir tidak dapat menambah atau mengubah data presensi milik staf lain.');
                      errCrossA2.statusCode = 403;
                      throw errCrossA2;
                    }
                    _validateDemoKasirPresensiWrite(nextList[idx], itemToSave, witaToday);
                  }
                  nextList[idx] = itemToSave;
                }
              } else {
                if (isKasirPresensi) _validateDemoKasirPresensiWrite(null, itemToSave, witaToday);
                if (isDescCurDemo) nextList.unshift(itemToSave);
                else nextList.push(itemToSave);
              }
            } else if (kasirAppendOnly && !idK) {
              if (nextList.some((x) => _sameCanonD(x, itemToSave))) {
                // identical retry ignored silently
              } else if (isDescCurDemo) nextList.unshift(itemToSave);
              else nextList.push(itemToSave);
            } else {
              if (isKasirPresensi) _validateDemoKasirPresensiWrite(null, itemToSave, witaToday);
              if (isDescCurDemo) nextList.unshift(itemToSave);
              else nextList.push(itemToSave);
            }
          });
        } else {
          const reqArr = Array.isArray(d && d.items) ? d.items.slice() : [];
          if (kasirAppendOnly) {
            const idKeyK = pol.idKey;
            const seenK = new Set();
            curList.forEach((x) => {
              const key = (idKeyK && x && x[idKeyK] !== undefined && x[idKeyK] !== '') ? ('ID:' + String(x[idKeyK])) : ('JS:' + JSON.stringify(x));
              seenK.add(key);
            });
            const newAddedK = [];
            reqArr.forEach((x) => {
              if (!x || typeof x !== 'object') return;
              const key = (idKeyK && x[idKeyK] !== undefined && x[idKeyK] !== '') ? ('ID:' + String(x[idKeyK])) : ('JS:' + JSON.stringify(x));
              if (seenK.has(key)) {
                if (key.indexOf('ID:') === 0) {
                  const cur = curList.find((c) => c && String(c[idKeyK]) === String(x[idKeyK]));
                  if (cur && !_sameCanonD(cur, x)) kasirIgnoredExisting++;
                }
                return;
              }
              seenK.add(key);
              newAddedK.push(x);
            });
            const isDescReplaceK = _isDemoDescendingKvList(curList) || _isDemoDescendingKvList(reqArr) ||
              (curList.length === 1 && newAddedK.length > 0 && (_extractDemoSharedKvItemTs(newAddedK[0]) || 0) >= (_extractDemoSharedKvItemTs(curList[0]) || 0));
            if (isDescReplaceK && newAddedK.length) {
              let prepK = newAddedK.slice();
              if (!_isDemoDescendingKvList(reqArr) && prepK.length > 1) {
                const tFirst = _extractDemoSharedKvItemTs(prepK[0]);
                const tLast = _extractDemoSharedKvItemTs(prepK[prepK.length - 1]);
                if (tFirst !== null && tLast !== null && tLast > tFirst) prepK.reverse();
              }
              nextList = prepK.concat(curList);
            } else {
              nextList = curList.concat(newAddedK);
            }
          } else if (kvKey === 'presensi_logs' && role === 'Kasir') {
            const uidStrD = String(userId || '');
            const idK = pol.idKey || 'id_presensi';
            const _pkD = (x) => String((x && (x[idK] || x.id_presensi || x.id)) || '');
            const othersByIdD = {};
            const othersKeptD = [];
            const curOwn = [];
            const curOwnByIdD = {};
            curList.forEach((x) => {
              if (!x || typeof x !== 'object') return;
              if (String(x.id_user || '') === uidStrD) {
                curOwn.push(x);
                if (_pkD(x)) curOwnByIdD[_pkD(x)] = x;
              } else {
                othersKeptD.push(x);
                const k = _pkD(x);
                if (k) othersByIdD[k] = x;
              }
            });
            const seenOtherD = {};
            const seenOwnIdsD = {};
            const ownNext = [];
            const mergedD = [];
            let ownChangedD = 0;
            let rejectedNewCrossStaffD = 0;
            reqArr.forEach((x) => {
              if (!x || typeof x !== 'object') return;
              const k = _pkD(x);
              if (String(x.id_user || '') === uidStrD) {
                if (k && othersByIdD[k]) {
                  const errColIdD = new Error('Akses ditolak: ID presensi (' + k + ') bentrok dengan catatan presensi staf lain.');
                  errColIdD.statusCode = 403;
                  throw errColIdD;
                }
                const prev = k ? (curOwnByIdD[k] || null) : null;
                _validateDemoKasirPresensiWrite(prev, x, witaToday);
                if (!prev || !_sameCanonD(prev, x)) ownChangedD++;
                ownNext.push(x);
                if (k) seenOwnIdsD[k] = true;
                mergedD.push(x);
              } else if (k && othersByIdD[k]) {
                if (!_sameCanonD(othersByIdD[k], x)) rejectedCrossStaff++;
                if (!seenOtherD[k]) { seenOtherD[k] = true; mergedD.push(othersByIdD[k]); }
              } else {
                rejectedCrossStaff++;
                rejectedNewCrossStaffD++;
              }
            });
            if (rejectedNewCrossStaffD > 0 || (rejectedCrossStaff > 0 && ownChangedD === 0)) {
              const errCrossR = new Error('Akses ditolak: Kasir tidak dapat menambah atau mengubah data presensi milik staf lain.');
              errCrossR.statusCode = 403;
              throw errCrossR;
            }
            curOwn.forEach((prev) => {
              const pk = _pkD(prev);
              const stillPresent = pk ? Boolean(seenOwnIdsD[pk]) : ownNext.some((nx) => _sameCanonD(prev, nx));
              if (!stillPresent) {
                const errDelP = new Error('Akses ditolak: Kasir tidak dapat menghapus catatan presensi yang sudah tersimpan.');
                errDelP.statusCode = 403;
                throw errDelP;
              }
            });
            othersKeptD.forEach((oth) => {
              const ok = _pkD(oth);
              if (ok && !seenOtherD[ok]) { seenOtherD[ok] = true; mergedD.push(oth); }
              else if (!ok && !mergedD.includes(oth)) mergedD.push(oth);
            });
            nextList = mergedD;
          } else {
            nextList = reqArr;
          }
        }
        targetSharedBucket[kvKey] = _trimDemoSharedKvVal(nextList, pol.limit, false);
      }
      let saveUpdatedAtDemo = nowIso;
      if (kvKey === 'sp_preview_config') {
        if (!db._shared_kv_ts || typeof db._shared_kv_ts !== 'object') db._shared_kv_ts = {};
        let maxSpTsD = 0;
        Object.keys(db._shared_kv_ts).forEach((bNameTs) => {
          const rawTsD = db._shared_kv_ts[bNameTs] && db._shared_kv_ts[bNameTs].sp_preview_config;
          const tD = (typeof rawTsD === 'number' ? rawTsD : Date.parse(String(rawTsD || ''))) || 0;
          if (tD > maxSpTsD) maxSpTsD = tD;
        });
        const nowMsSpD = Date.parse(nowIso) || Date.now();
        if (maxSpTsD > 0 && nowMsSpD <= maxSpTsD) {
          saveUpdatedAtDemo = new Date(maxSpTsD + 1).toISOString();
        }
        if (!db._shared_kv_ts[writeBrKv] || typeof db._shared_kv_ts[writeBrKv] !== 'object') db._shared_kv_ts[writeBrKv] = {};
        db._shared_kv_ts[writeBrKv].sp_preview_config = saveUpdatedAtDemo;
        if (isAllSyncReq && db.shared_sync_branches && typeof db.shared_sync_branches === 'object') {
          Object.keys(db.shared_sync_branches).forEach((secBr) => {
            if (secBr !== writeBrKv && db.shared_sync_branches[secBr] && Object.prototype.hasOwnProperty.call(db.shared_sync_branches[secBr], 'sp_preview_config')) {
              db.shared_sync_branches[secBr].sp_preview_config = Object.assign({}, targetSharedBucket[kvKey]);
              if (!db._shared_kv_ts[secBr] || typeof db._shared_kv_ts[secBr] !== 'object') db._shared_kv_ts[secBr] = {};
              db._shared_kv_ts[secBr].sp_preview_config = saveUpdatedAtDemo;
            }
          });
        }
      }
      db.epoch = Number(db.epoch || 1) + 1;
      saveDb(db);
      const outSyncDemo = { ok: true, kv_key: kvKey, cabang_id: (isAllSyncReq && kvKey === 'sp_preview_config') ? 'ALL' : writeBrKv, items: targetSharedBucket[kvKey], updated_at: saveUpdatedAtDemo };
      if (rejectedCrossStaff > 0) {
        outSyncDemo.rejected_cross_staff = rejectedCrossStaff;
        outSyncDemo.warning = rejectedCrossStaff + ' entri presensi staf lain ditolak.';
      }
      if (kasirIgnoredExisting > 0) {
        outSyncDemo.ignored_existing_entries = kasirIgnoredExisting;
      }
      return outSyncDemo;
    }

    // --- STANDALONE READ HANDLERS PARITY (RENDAH #1) ---
    if (action === 'auth.me') {
      const meUser = (db.users || []).find((u) => String(u.id_user) === String(userId)) || null;
      const sessOut = Object.assign({
        uid: userId,
        username: (meUser && meUser.username) || (tokenPayload && (tokenPayload.username || tokenPayload.u)) || '',
        nama: userNama,
        role,
        branch: (tokenPayload && tokenPayload.branch) || cabang,
        no_sipa: (meUser && meUser.no_sipa) || (tokenPayload && tokenPayload.sipa) || '-'
      }, tokenPayload || {});
      return { user: sessOut };
    }
    if (action === 'system.metrics') {
      return { epoch: Number(db.epoch || 1), metrics_ok: true };
    }
    if (action === 'obat.list') {
      return { items: (db.master_obat || []).map((o) => maskRow(o, role)), epoch: Number(db.epoch || 1) };
    }
    if (action === 'stok.batches') {
      const itemsBat = (db.stok_batch || [])
        .filter((b) => {
          if (!matchListBranch(b)) return false;
          if (d && d.id_obat && String(b.id_obat) !== String(d.id_obat)) return false;
          return true;
        })
        .map((b) => {
          const normalized = Object.assign({}, b, {
            qty_awal: (b.qty_awal === undefined || b.qty_awal === '') ? b.qty_sisa : b.qty_awal,
            rak_lokasi: String(b.rak_lokasi || '').trim()
          });
          return maskRow(normalized, role);
        })
        .sort((a, b) => (_normalizeDateIsoDemo(a.tgl_kadaluarsa) || '9999-12-31').localeCompare(_normalizeDateIsoDemo(b.tgl_kadaluarsa) || '9999-12-31'));
      return { items: itemsBat, epoch: Number(db.epoch || 1) };
    }
    if (action === 'coldchain.list') {
      return { items: (db.cold_chain || []).filter(matchListBranch).slice(-100) };
    }
    if (action === 'pos.history') {
      const limHist = Number((d && d.limit) || 150);
      const rowsHist = (db.penjualan || [])
        .filter(matchListBranch)
        .slice()
        .reverse()
        .slice(0, limHist)
        .map((r) => Object.assign(maskRow(r, role), { struk_sig: r.no_invoice ? ('DEMOSIG_' + String(r.no_invoice).slice(-6)) : '' }));
      return { items: rowsHist };
    }
    if (action === 'pbf.list') {
      return { items: (db.supplier_pbf || []).slice() };
    }
    if (action === 'klinis.list') {
      return { items: (db.rekam_klinis || []).filter(matchListBranch).slice().reverse().slice(0, 100).map((r) => maskRow(r, role)) };
    }

    throw new Error('Aksi "' + action + '" tidak dikenali atau belum didukung di Mode Demo.');
  }

  global.ONSDemoEngine = {
    handleAction,
    getDb: () => loadDb(),
    resetDemo: () => {
      localStorage.removeItem(STORAGE_KEY);
      return loadDb();
    },
    cleanFactoryReset: (hapusMaster = true) => {
      return handleAction('system.factoryReset', { konfirmasi: 'RESET PABRIK', pin: '123456', hapus_master: hapusMaster }, { uid: 'USR-001', role: 'Pemilik', cabang: 'ONS-01' });
    }
  };
})(window);
