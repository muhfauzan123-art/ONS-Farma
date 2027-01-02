/**
 * ONS FARMA DIGITAL ENTERPRISE v17.9 - Thermal Receipt, Label & ESC/POS Engine
 * - Parser direktif baris: [C], [L], [R], [B], [H], [2], [LR]Kiri||Kanan, [-], [=], [BOX], [QR], [BAR], [LOGO], [FEED], [CUT], // komentar
 * - Variabel {{KEY}}, blok berulang {{#ITEM}}...{{/ITEM}}, blok kondisional {{?KEY}}...{{/KEY}},
 *   serta modifier berantai (|rp, |kosong0, |kapital, |kecil, |angka, |tgl)
 * - Auto-normalisasi alias variabel & profil apotek agar template lama maupun baru selalu tampil rapi tanpa kolom kosong
 * - Output multi-target: Live Preview 58/80mm, Browser Print, Web Bluetooth ESC/POS, RawBT Android, PNG HiDPI, & Etiket Obat
 */
(function (global) {
  'use strict';

  const DEFAULT_STRUK_TEMPLATE = `[C][B][2]{{NAMA_TOKO}}[/B][/2]
[C]{{ALAMAT_TOKO}}
{{?SIA_TOKO}}[C]SIA: {{SIA_TOKO}}
{{/SIA_TOKO}}{{?WA_TOKO}}[C]Telp/WA: {{WA_TOKO}}
{{/WA_TOKO}}[=]
[LR]No Nota||{{NOTA}}
[LR]Tanggal||{{TANGGAL}}
[LR]Kasir||{{KASIR}}
[LR]Pasien||{{PELANGGAN}}
[LR]Bayar||{{METODE}}
[-]
{{#ITEM}}
[B]{{NAMA}}[/B]
[LR]  {{QTY}} {{SATUAN}} x {{HARGA|rp}}||{{SUBTOTAL|rp}}
{{?ATURAN_PAKAI}}[L]  Aturan: {{ATURAN_PAKAI}}
{{/ATURAN_PAKAI}}{{/ITEM}}
[-]
[LR]Subtotal||{{SUBTOTAL|rp}}
{{?DISKON}}[LR]Diskon||-{{DISKON|rp}}
{{/DISKON}}{{?TUSLAH}}[LR]Jasa Racik/Tuslah||{{TUSLAH|rp}}
{{/TUSLAH}}{{?EMBALASE}}[LR]Embalase/Kemasan||{{EMBALASE|rp}}
{{/EMBALASE}}{{?ONGKIR}}[LR]Ongkos Kirim||{{ONGKIR|rp}}
{{/ONGKIR}}{{?BIAYA_LAIN}}[LR]Biaya Lainnya||{{BIAYA_LAIN|rp}}
{{/BIAYA_LAIN}}{{?PPN}}[LR]PPN/Pajak||{{PPN|rp}}
{{/PPN}}{{?PEMBULATAN}}[LR]Pembulatan||{{PEMBULATAN|rp}}
{{/PEMBULATAN}}[LR][B]TOTAL BAYAR||{{TOTAL|rp}}[/B]
[LR]Dibayar||{{DIBAYAR|rp}}
{{?KEMBALI}}[LR]Kembali||{{KEMBALI|rp}}
{{/KEMBALI}}[=]
{{?CATATAN}}[C]{{CATATAN}}
{{/CATATAN}}[QR]{{QR_URL}}
[C]Terima kasih, semoga lekas sembuh!
[C]Obat sesuai ketentuan BPOM & Farmasi
[C]Konsultasi gratis bersama Apoteker kami
[CUT]`;

  const PRESET_TEMPLATE_80MM = `[LOGO]
[C][B][2]{{NAMA_TOKO}}[/B][/2]
[C]{{ALAMAT_TOKO}}
{{?SIA_TOKO}}[C]Izin SIA: {{SIA_TOKO}}
{{/SIA_TOKO}}{{?APJ_NAMA}}[C]APJ: {{APJ_NAMA}} ({{APJ_SIPA}})
{{/APJ_NAMA}}{{?WA_TOKO}}[C]WA Konsultasi Apoteker: {{WA_TOKO}}
{{/WA_TOKO}}[=]
[LR]No Nota||{{NOTA}}
[LR]Tanggal||{{TANGGAL}}
[LR]Kasir||{{KASIR}}
[LR]Pasien||{{PELANGGAN}}
[LR]Pembayaran||{{METODE}} ({{CHANNEL}})
[-]
{{#ITEM}}
[B]{{NAMA}}[/B]
[LR]  {{QTY}} {{SATUAN}} x {{HARGA|rp}}||{{SUBTOTAL|rp}}
{{?ATURAN_PAKAI}}[L]  Aturan Pakai: {{ATURAN_PAKAI}}
{{/ATURAN_PAKAI}}{{/ITEM}}
[-]
[LR]Subtotal||{{SUBTOTAL|rp}}
{{?DISKON}}[LR]Diskon||-{{DISKON|rp}}
{{/DISKON}}{{?TUSLAH}}[LR]Jasa Racik/Tuslah||{{TUSLAH|rp}}
{{/TUSLAH}}{{?EMBALASE}}[LR]Embalase/Kemasan||{{EMBALASE|rp}}
{{/EMBALASE}}{{?ONGKIR}}[LR]Ongkos Kirim||{{ONGKIR|rp}}
{{/ONGKIR}}{{?BIAYA_LAIN}}[LR]Biaya Lainnya||{{BIAYA_LAIN|rp}}
{{/BIAYA_LAIN}}{{?PPN}}[LR]PPN/Pajak||{{PPN|rp}}
{{/PPN}}{{?PEMBULATAN}}[LR]Pembulatan||{{PEMBULATAN|rp}}
{{/PEMBULATAN}}[LR][B][2]TOTAL BAYAR||{{TOTAL|rp}}[/2][/B]
[LR]Dibayar||{{DIBAYAR|rp}}
{{?KEMBALI}}[LR]Kembalian||{{KEMBALI|rp}}
{{/KEMBALI}}[=]
[BOX]STATUS: {{STATUS}}
{{?CATATAN}}[C]Catatan: {{CATATAN}}
{{/CATATAN}}[QR]{{QR_URL}}
[BAR]{{NOTA}}
[C]Terima kasih telah mempercayakan kesehatan Anda
[C]kepada Apoteker berizin {{NAMA_TOKO}}
[CUT]`;

  const PRESET_TEMPLATE_HEMAT_58MM = `[C][B]{{NAMA_TOKO}}[/B]
[C]{{ALAMAT_TOKO}}
[-]
[LR]Nota||{{NOTA}}
[LR]Tgl||{{TANGGAL}}
[LR]Kasir||{{KASIR}}
[-]
{{#ITEM}}
[L]{{NAMA}}
[LR] {{QTY}} {{SATUAN}} x {{HARGA|rp}}||{{SUBTOTAL|rp}}
{{/ITEM}}
[-]
{{?DISKON}}[LR]Diskon||-{{DISKON|rp}}
{{/DISKON}}{{?TUSLAH}}[LR]Tuslah||{{TUSLAH|rp}}
{{/TUSLAH}}{{?EMBALASE}}[LR]Embalase||{{EMBALASE|rp}}
{{/EMBALASE}}{{?ONGKIR}}[LR]Ongkir||{{ONGKIR|rp}}
{{/ONGKIR}}{{?BIAYA_LAIN}}[LR]Biaya Lain||{{BIAYA_LAIN|rp}}
{{/BIAYA_LAIN}}{{?PPN}}[LR]PPN||{{PPN|rp}}
{{/PPN}}{{?PEMBULATAN}}[LR]Pembulatan||{{PEMBULATAN|rp}}
{{/PEMBULATAN}}[LR][B]TOTAL||{{TOTAL|rp}}[/B]
[LR]{{METODE}}||{{DIBAYAR|rp}}
{{?KEMBALI}}[LR]Kembali||{{KEMBALI|rp}}
{{/KEMBALI}}[=]
[C]Terima kasih, lekas sembuh!
[CUT]`;

  const TEMPLATE_PRESETS = [
    {
      id: '58_STANDAR',
      label: 'Standar Apotek 58mm',
      kode: 'STRUK_POS_58MM',
      nama: 'Struk Kasir Standar 58mm (Apotek ONS Farma)',
      lebar_mm: 58,
      template_teks: DEFAULT_STRUK_TEMPLATE
    },
    {
      id: '80_KLINIS',
      label: 'Detail Klinis & SIA 80mm',
      kode: 'STRUK_80_RESEP',
      nama: 'Struk Apotek Thermal 80mm (Detail Klinik & Barcode)',
      lebar_mm: 80,
      template_teks: PRESET_TEMPLATE_80MM
    },
    {
      id: '58_HEMAT',
      label: 'Hemat Kertas 58mm',
      kode: 'STRUK_58_HEMAT',
      nama: 'Struk Hemat Kertas 58mm (Ringkas Cepat)',
      lebar_mm: 58,
      template_teks: PRESET_TEMPLATE_HEMAT_58MM
    }
  ];

  function rpNoPrefix(n) {
    return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
  }

  function _witaLocaleStruk(dt, withTime) {
    const d = (dt instanceof Date && !isNaN(dt.getTime())) ? dt : new Date();
    try {
      return withTime
        ? d.toLocaleString('id-ID', { timeZone: 'Asia/Makassar' })
        : d.toLocaleDateString('id-ID', { timeZone: 'Asia/Makassar' });
    } catch (_) {
      const c = (global.ONSStore && typeof global.ONSStore._witaClock === 'function') ? global.ONSStore._witaClock(d) : null;
      if (!c) return '';
      return withTime ? `${c.day}/${c.month}/${c.year} ${c.hms} WITA` : `${c.day}/${c.month}/${c.year}`;
    }
  }

  function formatTglMod(val) {
    if (!val) return '';
    if (global.ONSStore && typeof global.ONSStore.formatTgl === 'function') {
      const formatted = global.ONSStore.formatTgl(val, false);
      if (formatted && formatted !== '-') return formatted;
    }
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Makassar' });
  }

  function applySingleModifier(val, mod) {
    const m = String(mod || '').toLowerCase();
    if (!m) return val === undefined || val === null ? '' : String(val);
    if (m === 'kosong0') {
      if (val === undefined || val === null || String(val).trim() === '') return '';
      return Number(val) === 0 ? '' : val;
    }
    if (val === '' && m !== 'kapital' && m !== 'upper' && m !== 'kecil' && m !== 'lower') {
      // Biarkan string kosong yang dihasilkan modifier sebelumnya (misal |kosong0|rp)
      if (val === '') return '';
    }
    if (m === 'rp' || m === 'rupiah') return rpNoPrefix(val);
    if (m === 'kapital' || m === 'upper') return String(val || '').toUpperCase();
    if (m === 'kecil' || m === 'lower') return String(val || '').toLowerCase();
    if (m === 'angka') return Number(val || 0).toLocaleString('id-ID');
    if (m === 'tgl') return formatTglMod(val);
    return String(val === undefined || val === null ? '' : val);
  }

  function applyModifier(val, modChain) {
    if (!modChain) return val === undefined || val === null ? '' : String(val);
    const parts = String(modChain).split('|').filter(Boolean);
    let cur = val;
    for (let i = 0; i < parts.length; i++) {
      cur = applySingleModifier(cur, parts[i]);
      if (cur === '' && parts[i].toLowerCase() === 'kosong0') return '';
    }
    return cur === undefined || cur === null ? '' : String(cur);
  }

  function isTruthyCond(val) {
    if (val === undefined || val === null || val === false) return false;
    if (Array.isArray(val)) return val.length > 0;
    const s = String(val).trim();
    if (!s || s === '-' || s === '0') return false;
    if (/^-?0+(\.0+)?$/.test(s)) return false;
    return true;
  }

  function enrichStrukData(raw) {
    const src = (raw && typeof raw === 'object') ? raw : {};
    const prof = (global.ONSStore && typeof global.ONSStore.getStoreProfile === 'function')
      ? global.ONSStore.getStoreProfile()
      : {};
    const out = Object.assign({}, src);

    const namaToko = src.NAMA_TOKO || src.TOKO_NAMA || prof.nama_usaha || 'APOTEK ONS FARMA';
    const alamatToko = src.ALAMAT_TOKO || src.TOKO_ALAMAT || [prof.alamat_usaha, prof.kota].filter(Boolean).join(', ') || 'Jl. Kesehatan Raya No. 88';
    const waToko = src.WA_TOKO || src.TOKO_WA || prof.wa_usaha || prof.telepon_usaha || '';
    const siaToko = src.SIA_TOKO || prof.no_sia || '';
    const apjNama = src.APJ_NAMA || prof.nama_pemilik || '';
    const apjSipa = src.APJ_SIPA || prof.sipa_pemilik || '';
    const rawLogo = src.LOGO_URL || prof.logo_usaha_url || prof.logo_url || '';
    const logoUrl = (rawLogo && global.ONSStore && typeof global.ONSStore.normalizeMediaUrl === 'function')
      ? global.ONSStore.normalizeMediaUrl(rawLogo)
      : rawLogo;
    const qrUrl = src.QR_URL || src.URL_VERIFIKASI || '';
    const dibayar = src.DIBAYAR !== undefined ? src.DIBAYAR : (src.DITERIMA !== undefined ? src.DITERIMA : (src.TOTAL || 0));
    const ppn = src.PPN !== undefined ? src.PPN : (src.PAJAK !== undefined ? src.PAJAK : 0);

    out.NAMA_TOKO = String(namaToko).toUpperCase();
    out.TOKO_NAMA = out.NAMA_TOKO;
    out.ALAMAT_TOKO = alamatToko;
    out.TOKO_ALAMAT = alamatToko;
    out.WA_TOKO = waToko;
    out.TOKO_WA = waToko;
    out.SIA_TOKO = siaToko;
    out.APJ_NAMA = apjNama;
    out.APJ_SIPA = apjSipa;
    out.LOGO_URL = logoUrl;
    out.QR_URL = qrUrl;
    out.URL_VERIFIKASI = qrUrl;
    out.DIBAYAR = dibayar;
    out.DITERIMA = dibayar;
    out.PPN = ppn;
    out.PAJAK = ppn;
    out.NOTA = src.NOTA || '-';
    out.TANGGAL = src.TANGGAL || _witaLocaleStruk(new Date(), true);
    out.KASIR = src.KASIR || 'Kasir';
    out.PELANGGAN = src.PELANGGAN || 'Pasien Umum';
    out.METODE = src.METODE || 'TUNAI';
    out.CHANNEL = src.CHANNEL || 'Toko Fisik';
    out.STATUS = src.STATUS || (String(out.METODE).toUpperCase() === 'PIUTANG' || Number(dibayar) < Number(src.TOTAL || 0) ? 'BELUM LUNAS' : 'LUNAS');
    out.TUSLAH = Number(src.TUSLAH !== undefined ? src.TUSLAH : (src.biaya_servis !== undefined ? src.biaya_servis : (src.tuslah !== undefined ? src.tuslah : 0)));
    out.EMBALASE = Number(src.EMBALASE !== undefined ? src.EMBALASE : (src.biaya_embalase !== undefined ? src.biaya_embalase : (src.embalase !== undefined ? src.embalase : 0)));
    out.ONGKIR = Number(src.ONGKIR !== undefined ? src.ONGKIR : (src.ongkos_kirim !== undefined ? src.ongkos_kirim : 0));
    out.BIAYA_LAIN = Number(src.BIAYA_LAIN !== undefined ? src.BIAYA_LAIN : (src.biaya_lainnya !== undefined ? src.biaya_lainnya : 0));
    out.PEMBULATAN = Number(src.PEMBULATAN !== undefined ? src.PEMBULATAN : (src.pembulatan !== undefined ? src.pembulatan : 0));

    const rawItems = Array.isArray(src.ITEM) ? src.ITEM : (Array.isArray(src.items) ? src.items : []);
    out.ITEM = rawItems.map((it) => {
      const qty = Number(it.QTY !== undefined ? it.QTY : (it.qty !== undefined ? it.qty : 1));
      const harga = Number(it.HARGA !== undefined ? it.HARGA : (it.harga_jual !== undefined ? it.harga_jual : (it.harga !== undefined ? it.harga : 0)));
      const sub = Number(it.SUBTOTAL !== undefined ? it.SUBTOTAL : (it.SUB !== undefined ? it.SUB : (it.subtotal_item !== undefined ? it.subtotal_item : qty * harga)));
      const nama = it.NAMA || it.nama || it.nama_dagang || 'Item';
      const satuan = it.SATUAN || it.satuan || 'Unit';
      const aturan = String(it.ATURAN_PAKAI || it.aturan_pakai || '').trim();
      return Object.assign({}, it, {
        NAMA: nama,
        nama: nama,
        QTY: qty,
        qty: qty,
        SATUAN: satuan,
        satuan: satuan,
        HARGA: harga,
        harga: harga,
        SUBTOTAL: sub,
        SUB: sub,
        ATURAN_PAKAI: aturan,
        aturan_pakai: aturan
      });
    });

    if (out.SUBTOTAL === undefined) {
      out.SUBTOTAL = out.ITEM.reduce((s, it) => s + Number(it.SUBTOTAL || 0), 0) || Number(out.TOTAL || 0);
    }
    if (out.TOTAL === undefined) {
      const extraFeeSum = Number(out.TUSLAH || 0) + Number(out.EMBALASE || 0) + Number(out.ONGKIR || 0) + Number(out.BIAYA_LAIN || 0) + Number(out.PEMBULATAN || 0);
      const discBase = Number(out.DISKON || 0);
      const discPoinExtra = (discBase === 0) ? Math.max(0, Number(out.DISKON_POIN || out.POIN_DISKON || 0)) : 0;
      out.TOTAL = Math.max(0, Number(out.SUBTOTAL || 0) - discBase - discPoinExtra + Number(out.PPN || 0) + extraFeeSum);
    }
    return out;
  }

  function lookupField(obj, key) {
    if (!obj || !key) return undefined;
    if (obj[key] !== undefined) return obj[key];
    const lo = key.toLowerCase();
    if (obj[lo] !== undefined) return obj[lo];
    const up = key.toUpperCase();
    if (obj[up] !== undefined) return obj[up];
    return undefined;
  }

  function expandConditionals(tpl, obj) {
    let cur = String(tpl || '');
    const condRx = /\{\{\?([A-Z0-9_]+)\}\}([\s\S]*?)\{\{\/\1\}\}/gi;
    // Evaluasi berulang maksimal 3 pass untuk blok kondisional bertingkat ringan
    for (let pass = 0; pass < 3; pass++) {
      const next = cur.replace(condRx, (_, key, inner) => {
        const val = lookupField(obj, key);
        return isTruthyCond(val) ? inner : '';
      });
      if (next === cur) break;
      cur = next;
    }
    return cur;
  }

  // v18.139: Proteksi nilai data agar TIDAK diinterpretasi ulang sebagai template/directive.
  // - '{{' / '}}' di dalam data diganti karakter private-use lalu dipulihkan saat render (tidak ter-interpolasi ulang).
  // - Nilai yang diawali '//' atau persis '-' / '=' diberi penanda \uE094 agar baris tersebut tidak dianggap komentar/garis.
  const DATA_MARK = '\uE094';
  function _protectDataValue(v) {
    const escaped = String(v === undefined || v === null ? '' : v)
      .replace(/[\uE090-\uE094]/g, '')
      .replace(/\{\{/g, '\uE092').replace(/\}\}/g, '\uE093');
    return escaped.split(/\r?\n/).map((ln) => {
      const t = ln.trim();
      return (/^\/\//.test(t) || t === '-' || t === '=' || /^\[/.test(t)) ? (DATA_MARK + ln) : ln;
    }).join('\n');
  }
  function _restoreDataMarks(s) {
    return String(s || '').replace(/\uE094/g, '').replace(/\uE092/g, '{{').replace(/\uE093/g, '}}');
  }

  function interpolateVars(tpl, data) {
    return _restoreDataMarks(_interpolateVarsRaw(tpl, data));
  }

  function _interpolateVarsRaw(tpl, data) {
    const norm = enrichStrukData(data);
    let out = String(tpl || DEFAULT_STRUK_TEMPLATE);

    // 1. Expand repeating blocks: {{#ITEM}}...{{/ITEM}}
    const itemBlockRx = /\{\{#ITEM\}\}([\s\S]*?)\{\{\/ITEM\}\}/g;
    out = out.replace(itemBlockRx, (_, inner) => {
      const items = norm.ITEM || [];
      if (!items.length) return '[L](Tidak ada item)\n';
      return items.map((it) => {
        const expanded = expandConditionals(inner, it);
        return expanded.replace(/\{\{([A-Z0-9_]+)(?:\|([a-z0-9_|]+))?\}\}/gi, (__, key, mod) => {
          const val = lookupField(it, key);
          return _protectDataValue(applyModifier(val === undefined || val === null ? '' : val, mod));
        }).trimEnd();
      }).join('\n');
    });

    // 2. Expand top-level conditionals {{?KEY}}...{{/KEY}}
    out = expandConditionals(out, norm);

    // 3. Replace scalar placeholders {{KEY}} or {{KEY|mod1|mod2}}
    out = out.replace(/\{\{([A-Z0-9_]+)(?:\|([a-z0-9_|]+))?\}\}/gi, (_, key, mod) => {
      const raw = lookupField(norm, key);
      if (raw === undefined || raw === null) return '';
      return _protectDataValue(applyModifier(raw, mod));
    });

    return out;
  }

  function _markTemplateDirectives(tpl) {
    return String(tpl || '').replace(/\[(\/?(?:B|2|H|C|L|R|LR|CUT|FEED|LOGO|QR|BAR|BOX|-|=))\]/gi, '\uE090$1\uE091');
  }

  function _compileTemplateText(tpl, norm) {
    const marked = _markTemplateDirectives(tpl);
    return _interpolateVarsRaw(marked, norm);
  }

  function stripInlineTags(str) {
    return _restoreDataMarks(String(str || '').replace(/\uE090(\/?)(B|2|H|C|L|R|LR|CUT|FEED|LOGO|QR|BAR|BOX|-|=)\uE091/gi, ''));
  }

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function parseLineDirective(rawLine) {
    let line = String(rawLine || '').trimEnd();
    // Jika parseLineDirective dipanggil langsung tanpa _compileTemplateText, tandai directive hanya di awal baris
    if (!/\uE090/.test(line)) {
      line = line.replace(/^((?:\s*\[(?:\/?(?:B|2|H|C|L|R|LR|CUT|FEED|LOGO|QR|BAR|BOX|-|=))\])+)/i, (grp) => _markTemplateDirectives(grp));
    }
    let align = 'left';
    let bold = false;
    let dbl = false;
    let tall = false;

    if (/^\s*\/\//.test(line)) return { type: 'comment' };
    if (/^\uE090CUT\uE091$/i.test(line.trim())) return { type: 'cut' };
    if (/^\uE090FEED\uE091$/i.test(line.trim())) return { type: 'feed' };
    if (/^\uE090LOGO\uE091/i.test(line.trim())) return { type: 'logo', value: stripInlineTags(line.trim().slice(6)).trim() };

    const trimmed = line.trim();
    if (trimmed === '\uE090-\uE091' || trimmed === '-') return { type: 'hr', char: '-' };
    if (trimmed === '\uE090=\uE091' || trimmed === '=') return { type: 'hr', char: '=' };
    if (/^\uE090QR\uE091/i.test(line)) return { type: 'qr', value: stripInlineTags(line.replace(/^\uE090QR\uE091/i, '').trim()) };
    if (/^\uE090BAR\uE091/i.test(line)) return { type: 'bar', value: stripInlineTags(line.replace(/^\uE090BAR\uE091/i, '').trim()) };
    if (/^\uE090BOX\uE091/i.test(line)) return { type: 'box', value: stripInlineTags(line.replace(/^\uE090BOX\uE091/i, '').trim()) };

    // Cek flag gaya dari token template yang telah ditandai (data produk seperti "Vitamin [C]" aman tidak ikut terhapus)
    if (/\uE090B\uE091/i.test(line)) bold = true;
    if (/\uE0902\uE091/i.test(line)) dbl = true;
    if (/\uE090H\uE091/i.test(line)) tall = true;

    if (/\uE090LR\uE091/i.test(line)) {
      const rest = line.replace(/\uE090LR\uE091/gi, '');
      const clean = stripInlineTags(rest);
      const dblIdx = clean.indexOf('||');
      const sngIdx = clean.indexOf('|');
      let left = clean;
      let right = '';
      if (dblIdx >= 0) {
        left = clean.slice(0, dblIdx).trim();
        right = clean.slice(dblIdx + 2).trim();
      } else if (sngIdx >= 0) {
        left = clean.slice(0, sngIdx).trim();
        right = clean.slice(sngIdx + 1).trim();
      }
      return { type: 'lr', left, right, bold, dbl, tall };
    }

    if (/\uE090C\uE091/i.test(line)) align = 'center';
    else if (/\uE090R\uE091/i.test(line)) align = 'right';
    else if (/\uE090L\uE091/i.test(line)) align = 'left';

    return { type: 'text', align, text: stripInlineTags(line), bold, dbl, tall };
  }

  function isSafeLogoUrl(url) {
    const s = String(url || '').trim();
    if (!s || /^\/\//.test(s)) return false;
    return /^https?:\/\//i.test(s) || /^data:image\/(?:png|jpeg|jpg|webp|gif|bmp|avif);base64,/i.test(s) || /^(?:\.?\.?\/)[^\/]/i.test(s);
  }

  function renderHtml(templateText, data, lebarMm) {
    const mm = Number(lebarMm) === 80 ? 80 : 58;
    const maxWidthPx = mm === 80 ? 344 : 256;
    const cols = mm === 80 ? 48 : 32;
    const norm = enrichStrukData(data);
    const compiled = _compileTemplateText(templateText, norm);
    const lines = compiled.split(/\r?\n/);

    const parts = [];
    for (const raw of lines) {
      const p = parseLineDirective(raw);
      if (p.type === 'comment') continue;
      if (p.type === 'feed') {
        parts.push('<div style="height:7px;"></div>');
        continue;
      }
      if (p.type === 'cut') {
        parts.push('<div class="no-print" style="margin:9px -12px -4px;border-top:1px dashed #94a3b8;text-align:center;font-size:8.5px;color:#64748b;letter-spacing:0.06em;padding-top:4px;">&#9986; POTONG KERTAS THERMAL</div>');
        continue;
      }
      if (p.type === 'logo') {
        const srcUrl = isSafeLogoUrl(p.value) ? p.value : (isSafeLogoUrl(norm.LOGO_URL) ? norm.LOGO_URL : '');
        if (srcUrl) {
          parts.push(`<div style="text-align:center;margin:0 auto 5px;"><img src="${escHtml(srcUrl)}" alt="Logo Apotek" onerror="this.style.display='none'" style="max-height:42px;max-width:120px;margin:0 auto;display:block;object-fit:contain;filter:grayscale(100%) contrast(1.15);"/></div>`);
        }
        continue;
      }
      if (p.type === 'hr') {
        const border = p.char === '=' ? '2px solid #0f172a' : '1px dashed #64748b';
        parts.push(`<div style="border-top:${border};margin:5px 0;"></div>`);
      } else if (p.type === 'lr') {
        const fw = p.bold ? '700' : '400';
        const fs = p.dbl ? '13.5px' : (p.tall ? '12.5px' : '11px');
        parts.push(
          `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;font-weight:${fw};font-size:${fs};line-height:1.38;">` +
          `<span style="flex:1 1 auto;min-width:0;word-break:break-word;">${escHtml(p.left)}</span>` +
          `<span style="flex:0 0 auto;max-width:62%;text-align:right;overflow-wrap:anywhere;">${escHtml(p.right)}</span>` +
          `</div>`
        );
      } else if (p.type === 'box') {
        if (p.value) {
          parts.push(`<div style="background:#0f172a;color:#ffffff;padding:3px 6px;margin:5px 0;text-align:center;font-weight:700;font-size:10.5px;letter-spacing:0.06em;border-radius:3px;">${escHtml(p.value)}</div>`);
        }
      } else if (p.type === 'qr') {
        const qrVal = p.value || norm.QR_URL || norm.URL_VERIFIKASI || '';
        if (qrVal) {
          let localQrSvg = '';
          const storeRef = (typeof window !== 'undefined' && window.ONSStore) ? window.ONSStore : global.ONSStore;
          if (storeRef && typeof storeRef.renderSvgQr === 'function') {
            try { localQrSvg = storeRef.renderSvgQr(qrVal, 96) || ''; } catch (_) { localQrSvg = ''; }
          }
          const qrVisual = localQrSvg
            ? `<div style="display:inline-block;padding:3px;background:#fff;border:1px solid #cbd5e1;border-radius:4px;">${localQrSvg}</div>`
            : `<div style="font-size:8.5px;font-family:monospace;padding:4px 6px;border:1px dashed #94a3b8;border-radius:4px;word-break:break-all;">${escHtml(qrVal)}</div>`;
          parts.push(`<div style="text-align:center;margin:7px 0 4px;" data-qr-val="${escHtml(qrVal)}">
            ${qrVisual}
            <div style="font-size:8.5px;color:#475569;margin-top:3px;">Scan QR untuk Verifikasi Keaslian Struk</div>
          </div>`);
        }
      } else if (p.type === 'bar') {
        const barVal = p.value || norm.NOTA || '';
        if (barVal) {
          let barSvg = '';
          if (global.ONSCode128 && typeof global.ONSCode128.toSvg === 'function') {
            try { barSvg = global.ONSCode128.toSvg(barVal, { height: 28, width: 1.2, displayValue: false }); } catch (_) { barSvg = ''; }
          }
          parts.push(`<div style="text-align:center;margin:5px 0;">${barSvg}<div style="font-size:9.5px;letter-spacing:1.2px;margin-top:2px;">${escHtml(barVal)}</div></div>`);
        }
      } else {
        if (!p.text.trim()) continue;
        const fw = p.bold ? '700' : '400';
        const fs = p.dbl ? '14px' : (p.tall ? '12.5px' : '11px');
        const ls = p.dbl ? '0.02em' : '0';
        parts.push(`<div style="text-align:${p.align};font-weight:${fw};font-size:${fs};letter-spacing:${ls};line-height:1.38;word-break:break-word;">${escHtml(p.text)}</div>`);
      }
    }

    return `<div id="thermalPaperRender" data-cols="${cols}" data-mm="${mm}" style="width:${maxWidthPx}px;max-width:100%;margin:0 auto;background:#ffffff;color:#0f172a;padding:14px 12px;border:1px solid #cbd5e1;border-top:3px solid #0050ca;border-radius:4px;box-shadow:0 10px 24px -14px rgba(15,23,42,0.28);font-family:'JetBrains Mono','Courier New',monospace;">${parts.join('')}</div>`;
  }

  function wrapThermalLines(text, maxCols) {
    const raw = String(text || '');
    const lim = Math.max(4, Number(maxCols) || 32);
    if (!raw) return [''];
    if (raw.length <= lim) return [raw];
    const words = raw.split(/\s+/);
    const out = [];
    let cur = '';
    for (const w of words) {
      if (!w) continue;
      if (w.length > lim) {
        if (cur) { out.push(cur); cur = ''; }
        for (let i = 0; i < w.length; i += lim) {
          const piece = w.slice(i, i + lim);
          if (piece.length === lim && i + lim < w.length) out.push(piece);
          else cur = piece;
        }
      } else {
        const cand = cur ? (cur + ' ' + w) : w;
        if (cand.length <= lim) cur = cand;
        else { out.push(cur); cur = w; }
      }
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }

  function sanitizeEscPosText(s) {
    let out = String(s || '')
      .replace(/\u00D7/g, 'x')
      .replace(/\u2022/g, '*')
      .replace(/\u00B0/g, ' deg')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2264/g, '<=')
      .replace(/\u2265/g, '>=')
      .replace(/\u00BD/g, '1/2');
    if (typeof out.normalize === 'function') {
      out = out.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    }
    return out.replace(/[^\x20-\x7E\n]/g, ' ');
  }

  function formatLrFixedLines(left, right, cols) {
    const l = String(left || '');
    const r = String(right || '');
    const lim = Math.max(4, Number(cols) || 32);
    if (!r) return wrapThermalLines(l, lim);
    if (l.length + 1 + r.length <= lim) {
      return [l + ' '.repeat(lim - l.length - r.length) + r];
    }
    const leftLines = wrapThermalLines(l, lim);
    const rightLines = wrapThermalLines(r, lim).map((rn) => (rn.length < lim ? (' '.repeat(lim - rn.length) + rn) : rn));
    return leftLines.concat(rightLines);
  }

  function formatPlainText(templateText, data, lebarMm) {
    const cols = Number(lebarMm) === 80 ? 48 : 32;
    const norm = enrichStrukData(data);
    const compiled = _compileTemplateText(templateText, norm);
    const lines = compiled.split(/\r?\n/);
    const out = [];
    for (const raw of lines) {
      const p = parseLineDirective(raw);
      if (p.type === 'comment' || p.type === 'cut' || p.type === 'logo') continue;
      if (p.type === 'feed') { out.push(''); continue; }
      const effCols = p.dbl ? Math.max(8, Math.floor(cols / 2)) : cols;
      if (p.type === 'hr') {
        out.push((p.char === '=' ? '=' : '-').repeat(cols));
      } else if (p.type === 'lr') {
        formatLrFixedLines(p.left, p.right, effCols).forEach((ln) => out.push(ln));
      } else if (p.type === 'box') {
        if (p.value) out.push('[ ' + p.value + ' ]');
      } else if (p.type === 'qr') {
        const qv = p.value || norm.QR_URL || norm.URL_VERIFIKASI || '';
        if (qv) out.push('Verifikasi: ' + qv);
      } else if (p.type === 'bar') {
        const bv = p.value || norm.NOTA || '';
        if (bv) out.push('Ref: ' + bv);
      } else if (p.text.trim()) {
        wrapThermalLines(p.text, effCols).forEach((ln) => {
          if (p.align === 'center' && ln.length < effCols) {
            out.push(' '.repeat(Math.floor((effCols - ln.length) / 2)) + ln);
          } else if (p.align === 'right' && ln.length < effCols) {
            out.push(' '.repeat(effCols - ln.length) + ln);
          } else {
            out.push(ln);
          }
        });
      }
    }
    return out.join('\n');
  }

  function buildEscPosBytes(templateText, data, lebarMm) {
    const cols = Number(lebarMm) === 80 ? 48 : 32;
    const norm = enrichStrukData(data);
    const compiled = _compileTemplateText(templateText, norm);
    const lines = compiled.split(/\r?\n/);
    const chunks = [];
    const enc = new TextEncoder();
    const pushBytes = (arr) => chunks.push(new Uint8Array(arr));
    const pushStr = (s) => chunks.push(enc.encode(sanitizeEscPosText(s)));

    // ESC @ Init
    pushBytes([0x1B, 0x40]);

    for (const raw of lines) {
      const p = parseLineDirective(raw);
      if (p.type === 'comment' || p.type === 'cut' || p.type === 'logo') continue;
      if (p.type === 'feed') {
        pushStr('\n');
        continue;
      }
      if (p.type === 'hr') {
        pushBytes([0x1B, 0x61, 0x00, 0x1B, 0x45, 0x00, 0x1D, 0x21, 0x00]);
        pushStr((p.char === '=' ? '=' : '-').repeat(cols) + '\n');
      } else if (p.type === 'lr') {
        const sizeByte = p.dbl ? 0x11 : (p.tall ? 0x01 : 0x00);
        const effCols = p.dbl ? Math.max(8, Math.floor(cols / 2)) : cols;
        pushBytes([0x1B, 0x61, 0x00, 0x1B, 0x45, p.bold ? 0x01 : 0x00, 0x1D, 0x21, sizeByte]);
        formatLrFixedLines(p.left, p.right, effCols).forEach((ln) => pushStr(ln + '\n'));
      } else if (p.type === 'qr') {
        const qv = p.value || norm.QR_URL || norm.URL_VERIFIKASI || '';
        pushBytes([0x1B, 0x61, 0x01, 0x1B, 0x45, 0x00, 0x1D, 0x21, 0x00]);
        if (qv) {
          // Cetak QR ESC/POS asli (GS ( k Model 2) + cetak teks verifikasi utuh terbungkus
          try {
            const qrBytes = (typeof TextEncoder !== 'undefined')
              ? Array.from(new TextEncoder().encode(qv))
              : qv.split('').map((ch) => ch.charCodeAt(0) & 0xFF);
            if (qrBytes.length > 0 && qrBytes.length <= 700) {
              const storeLen = qrBytes.length + 3;
              const pL = storeLen & 0xFF;
              const pH = (storeLen >> 8) & 0xFF;
              pushBytes([0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]); // Model 2
              pushBytes([0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, 0x04]);       // Size 4
              pushBytes([0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x31]);       // ECC M
              pushBytes([0x1D, 0x28, 0x6B, pL, pH, 0x31, 0x50, 0x30]);           // Store data
              pushBytes(qrBytes);
              pushBytes([0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30]);       // Print QR
              pushStr('\n');
            }
          } catch (_) {}
          const wrapLine = 'Verifikasi Nota:\n';
          pushStr(wrapLine);
          for (let qi = 0; qi < qv.length; qi += cols) {
            pushStr(qv.slice(qi, qi + cols) + '\n');
          }
        }
      } else if (p.type === 'bar') {
        const bv = sanitizeEscPosText(p.value || norm.NOTA || '').replace(/\n/g, '').slice(0, 32);
        pushBytes([0x1B, 0x61, 0x01, 0x1B, 0x45, 0x00, 0x1D, 0x21, 0x00]);
        if (bv) {
          const codeB = '{B' + bv.replace(/\{/g, '{{');
          const bBytes = Array.from(enc.encode(codeB));
          pushBytes([0x1D, 0x48, 0x02, 0x1D, 0x68, 48, 0x1D, 0x77, 0x02, 0x1D, 0x6B, 0x49, bBytes.length]);
          pushBytes(bBytes);
          pushStr('\n');
        }
      } else if (p.type === 'box') {
        pushBytes([0x1B, 0x61, 0x01, 0x1B, 0x45, 0x01, 0x1D, 0x21, 0x00]);
        if (p.value) pushStr('[ ' + p.value + ' ]\n');
      } else if (p.text.trim()) {
        const alignByte = p.align === 'center' ? 0x01 : (p.align === 'right' ? 0x02 : 0x00);
        const boldByte = p.bold ? 0x01 : 0x00;
        const sizeByte = p.dbl ? 0x11 : (p.tall ? 0x01 : 0x00);
        const effCols = p.dbl ? Math.max(8, Math.floor(cols / 2)) : cols;
        pushBytes([0x1B, 0x61, alignByte, 0x1B, 0x45, boldByte, 0x1D, 0x21, sizeByte]);
        wrapThermalLines(sanitizeEscPosText(p.text), effCols).forEach((ln) => pushStr(ln + '\n'));
      }
    }

    pushBytes([0x1B, 0x61, 0x00, 0x1B, 0x45, 0x00, 0x1D, 0x21, 0x00]);
    pushStr('\n\n\n');
    pushBytes([0x1D, 0x56, 0x41, 0x10]); // Partial cut

    let totalLen = 0;
    chunks.forEach((c) => { totalLen += c.length; });
    const joined = new Uint8Array(totalLen);
    let offset = 0;
    chunks.forEach((c) => { joined.set(c, offset); offset += c.length; });
    return joined;
  }

  function openRawBtAndroid(templateText, data, lebarMm) {
    const bytes = buildEscPosBytes(templateText, data, lebarMm);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = btoa(bin);
    const href = 'rawbt:base64,' + b64;
    if (href.length > 16000) {
      if (typeof global.toast === 'function') {
        global.toast('Data struk terlalu panjang untuk tautan RawBT Android (' + href.length + ' karakter). Dialihkan ke unduh PNG.', 'warn');
      }
      if (typeof document !== 'undefined' && typeof downloadStrukPng === 'function') {
        try { downloadStrukPng(templateText, data, lebarMm); } catch (_) {}
      }
      return false;
    }
    const a = document.createElement('a');
    a.href = href;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  }

  function _wrapPngCanvasLines(ctx, text, maxW) {
    const raw = String(text || '');
    if (!raw) return [''];
    if (!ctx || typeof ctx.measureText !== 'function' || maxW <= 20) return [raw];
    const words = raw.split(/\s+/);
    const out = [];
    let cur = '';
    const pushLongToken = (tok) => {
      let chunk = '';
      for (let i = 0; i < tok.length; i++) {
        const next = chunk + tok[i];
        if (chunk && ctx.measureText(next).width > maxW) {
          out.push(chunk);
          chunk = tok[i];
        } else {
          chunk = next;
        }
      }
      return chunk;
    };
    words.forEach((w) => {
      if (!w) return;
      const candidate = cur ? (cur + ' ' + w) : w;
      if (ctx.measureText(candidate).width <= maxW) {
        cur = candidate;
      } else {
        if (cur) out.push(cur);
        cur = ctx.measureText(w).width > maxW ? pushLongToken(w) : w;
      }
    });
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }

  function downloadStrukPng(templateText, data, lebarMm) {
    const mm = Number(lebarMm) === 80 ? 80 : 58;
    const norm = enrichStrukData(data);
    const compiled = _compileTemplateText(templateText, norm);
    const parsedLines = compiled.split(/\r?\n/).map(parseLineDirective).filter((p) => {
      if (p.type === 'comment' || p.type === 'cut' || p.type === 'logo') return false;
      if (p.type === 'text' && !p.text.trim()) return false;
      return true;
    });

    const scale = 2;
    const logicalW = mm === 80 ? 440 : 320;
    const padX = 18;
    const maxLineW = logicalW - padX * 2;
    const lineH = 20;
    const qrImgSize = mm === 80 ? 132 : 112;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    const drawOps = [];
    let totalLogicalH = 44;
    parsedLines.forEach((p) => {
      if (p.type === 'feed') {
        totalLogicalH += 10;
        drawOps.push({ type: 'feed' });
      } else if (p.type === 'hr') {
        totalLogicalH += lineH - 4;
        drawOps.push({ type: 'hr', char: p.char });
      } else if (p.type === 'box') {
        const fontStr = '700 11px monospace';
        ctx.font = fontStr;
        const wrapped = _wrapPngCanvasLines(ctx, p.value, maxLineW - 10);
        const hBox = Math.max(lineH + 2, wrapped.length * (lineH - 2) + 4);
        totalLogicalH += hBox;
        drawOps.push({ type: 'box', lines: wrapped, font: fontStr, height: hBox });
      } else if (p.type === 'qr') {
        const qv = p.value || norm.QR_URL || norm.URL_VERIFIKASI || '';
        if (qv) {
          const hasQr = Boolean(global.ONSStore && typeof global.ONSStore.encodeQrMatrix === 'function');
          let mat = null;
          let modPx = 2;
          let boxPx = qrImgSize;
          let blockH = lineH - 2;
          if (hasQr) {
            try {
              mat = global.ONSStore.encodeQrMatrix(qv);
              if (Array.isArray(mat) && mat.length) {
                const dim = mat.length;
                modPx = Math.max(2, Math.floor(qrImgSize / (dim + 4)));
                boxPx = (dim + 4) * modPx;
                blockH = Math.max(qrImgSize + 28, boxPx + 26);
              } else {
                mat = null;
              }
            } catch (_) {
              mat = null;
            }
          }
          totalLogicalH += blockH;
          drawOps.push({ type: 'qr', value: qv, hasQr: Boolean(hasQr && Array.isArray(mat) && mat.length), mat, modPx, boxPx, blockH });
        }
      } else if (p.type === 'bar') {
        const bv = p.value || norm.NOTA || '';
        if (bv) {
          const hasBar = Boolean(global.ONSCode128 && typeof global.ONSCode128.encode === 'function');
          totalLogicalH += hasBar ? 48 : lineH;
          drawOps.push({ type: 'bar', value: bv, hasBar });
        }
      } else if (p.type === 'lr') {
        const fontStr = (p.bold ? '700 ' : '400 ') + (p.dbl ? '14px' : '11.5px') + ' monospace';
        ctx.font = fontStr;
        const rightW = ctx.measureText(p.right || '').width;
        const leftMaxW = Math.max(60, maxLineW - rightW - 10);
        const leftLines = _wrapPngCanvasLines(ctx, p.left || '', leftMaxW);
        const stackSplit = rightW > maxLineW * 0.68;
        if (stackSplit) {
          const fullLeft = _wrapPngCanvasLines(ctx, p.left || '', maxLineW);
          const fullRight = _wrapPngCanvasLines(ctx, p.right || '', maxLineW);
          fullLeft.forEach((ln) => {
            totalLogicalH += lineH;
            drawOps.push({ type: 'text', text: ln, font: fontStr, align: 'left', yStep: lineH });
          });
          fullRight.forEach((ln) => {
            totalLogicalH += lineH;
            drawOps.push({ type: 'text', text: ln, font: fontStr, align: 'right', yStep: lineH });
          });
        } else {
          leftLines.forEach((ln, li) => {
            totalLogicalH += lineH;
            drawOps.push({
              type: 'lr',
              font: fontStr,
              left: ln,
              right: li === 0 ? (p.right || '') : ''
            });
          });
        }
      } else {
        const fontSize = p.dbl ? 14.5 : (p.tall ? 13 : 11.5);
        const fontStr = (p.bold ? '700 ' : '400 ') + fontSize + 'px monospace';
        ctx.font = fontStr;
        const yStep = p.dbl ? lineH + 4 : lineH;
        const wrapped = _wrapPngCanvasLines(ctx, p.text || '', maxLineW);
        wrapped.forEach((ln) => {
          totalLogicalH += yStep;
          drawOps.push({ type: 'text', text: ln, font: fontStr, align: p.align || 'left', yStep });
        });
      }
    });

    const logicalH = Math.max(240, totalLogicalH);
    canvas.width = logicalW * scale;
    canvas.height = logicalH * scale;
    ctx.scale(scale, scale);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, logicalW, logicalH);
    ctx.fillStyle = '#0050ca';
    ctx.fillRect(0, 0, logicalW, 4);

    let y = 26;
    drawOps.forEach((op) => {
      ctx.fillStyle = '#0f172a';
      if (op.type === 'feed') {
        y += 10;
        return;
      }
      if (op.type === 'hr') {
        ctx.save();
        ctx.strokeStyle = op.char === '=' ? '#0f172a' : '#64748b';
        ctx.lineWidth = op.char === '=' ? 1.8 : 1;
        if (op.char !== '=') ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(padX, y - 5);
        ctx.lineTo(logicalW - padX, y - 5);
        ctx.stroke();
        ctx.restore();
        y += lineH - 4;
        return;
      }
      if (op.type === 'lr') {
        ctx.font = op.font;
        ctx.textAlign = 'left';
        ctx.fillText(op.left, padX, y);
        if (op.right) {
          ctx.textAlign = 'right';
          ctx.fillText(op.right, logicalW - padX, y);
        }
        y += lineH;
        return;
      }
      if (op.type === 'box') {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(padX, y - 13, logicalW - padX * 2, op.height - 2);
        ctx.fillStyle = '#ffffff';
        ctx.font = op.font;
        ctx.textAlign = 'center';
        op.lines.forEach((ln, li) => {
          ctx.fillText(ln, logicalW / 2, y + li * (lineH - 2));
        });
        y += op.height;
        return;
      }
      if (op.type === 'qr') {
        if (op.hasQr && Array.isArray(op.mat) && op.mat.length) {
          const mat = op.mat;
          const dim = mat.length;
          const modPx = op.modPx || Math.max(2, Math.floor(qrImgSize / (dim + 4)));
          const boxPx = op.boxPx || ((dim + 4) * modPx);
          const x0 = Math.round((logicalW - boxPx) / 2);
          const y0 = y - 10;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x0, y0, boxPx, boxPx);
          ctx.fillStyle = '#0f172a';
          for (let r = 0; r < dim; r++) {
            for (let c = 0; c < dim; c++) {
              if (mat[r][c] === 1) ctx.fillRect(x0 + (c + 2) * modPx, y0 + (r + 2) * modPx, modPx, modPx);
            }
          }
          ctx.font = '600 9.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#475569';
          ctx.fillText('Scan QR untuk Verifikasi Keaslian Struk', logicalW / 2, y0 + boxPx + 12);
          y += op.blockH || Math.max(qrImgSize + 28, boxPx + 26);
        } else {
          ctx.font = '600 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#334155';
          ctx.fillText('[QR Verifikasi Nota]', logicalW / 2, y);
          y += op.blockH || (lineH - 2);
        }
        return;
      }
      if (op.type === 'bar') {
        const bv = op.value;
        let drewBar = false;
        if (op.hasBar && global.ONSCode128 && typeof global.ONSCode128.encode === 'function') {
          try {
            const bits = global.ONSCode128.encode(bv);
            const barW = Math.min(logicalW - padX * 2, bits.length * 1.3);
            const modW = barW / bits.length;
            const startX = (logicalW - barW) / 2;
            const topY = y - 12;
            ctx.fillStyle = '#0f172a';
            let bi = 0;
            while (bi < bits.length) {
              if (bits[bi] === '1') {
                let bj = bi + 1;
                while (bj < bits.length && bits[bj] === '1') bj++;
                ctx.fillRect(startX + bi * modW, topY, (bj - bi) * modW, 26);
                bi = bj;
              } else {
                bi++;
              }
            }
            ctx.font = '700 10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(bv, logicalW / 2, topY + 38);
            y += 48;
            drewBar = true;
          } catch (_) {}
        }
        if (!drewBar) {
          ctx.font = '700 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('Ref: ' + bv, logicalW / 2, y);
          y += lineH;
        }
        return;
      }

      ctx.font = op.font;
      if (op.align === 'center') {
        ctx.textAlign = 'center';
        ctx.fillText(op.text, logicalW / 2, y);
      } else if (op.align === 'right') {
        ctx.textAlign = 'right';
        ctx.fillText(op.text, logicalW - padX, y);
      } else {
        ctx.textAlign = 'left';
        ctx.fillText(op.text, padX, y);
      }
      y += op.yStep;
    });

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    const safeNota = String((norm && norm.NOTA) || Date.now())
      .replace(/[\\\/:*?"<>|\x00-\x1F]+/g, '_')
      .replace(/\.{2,}/g, '_')
      .replace(/^[._\s]+|[._\s]+$/g, '')
      .slice(0, 80) || String(Date.now());
    a.download = 'Struk_' + safeNota + '.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function buildEtiketHtml(item, patientName, aturanPakai, apjInfo, labelColor) {
    const nowStr = _witaLocaleStruk(new Date(), false);
    const prof = (global.ONSStore && typeof global.ONSStore.getStoreProfile === 'function') ? global.ONSStore.getStoreProfile() : {};
    const storeName = (prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase();
    const apjText = apjInfo || [prof.nama_pemilik || 'Apoteker Penanggung Jawab', prof.sipa_pemilik ? ('SIPA: ' + prof.sipa_pemilik) : ''].filter(Boolean).join(' • ');
    const rule = (item && (item.ATURAN_PAKAI || item.aturan_pakai)) || aturanPakai || '3 x 1 Sesudah Makan';
    const isLuar = String(labelColor || ((item && item.etiket_warna) || '')).toLowerCase() === 'biru' || /luar|oles|tetes|salep|krim|injeksi/i.test(rule);
    const accent = isLuar ? '#1d4ed8' : '#0f766e';
    const boxBg = isLuar ? '#eff6ff' : '#f0fdfa';
    const labelJenis = isLuar ? 'OBAT LUAR • TIDAK UNTUK DITELAN' : 'OBAT DALAM / ORAL • JANGAN MELEBIHI DOSIS';
    return `
      <div style="width:270px;border:2px solid ${accent};border-radius:8px;padding:10px;background:#fff;color:#0f172a;font-family:'Plus Jakarta Sans',sans-serif;margin:0 auto;">
        <div style="background:${accent};color:#fff;padding:5px 8px;border-radius:5px;display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:11px;">${escHtml(storeName)}</strong>
          <span style="font-size:10px;">${escHtml(nowStr)}</span>
        </div>
        <div style="font-size:9.5px;color:#475569;margin-top:4px;border-bottom:1px solid #cbd5e1;padding-bottom:3px;">
          APJ: ${escHtml(apjText)}
        </div>
        <div style="margin-top:6px;font-size:11px;">
          <div>Pasien: <strong>${escHtml(patientName || 'Pasien Umum')}</strong></div>
          <div style="margin-top:2px;">Obat: <strong>${escHtml((item && (item.nama || item.nama_dagang || item.NAMA)) || '-')}</strong></div>
          <div>Jumlah: <strong>${escHtml(String((item && (item.qty || item.QTY)) || 1))} ${escHtml((item && (item.satuan || item.SATUAN)) || '')}</strong></div>
        </div>
        <div style="margin-top:8px;border:1.5px dashed ${accent};padding:6px;border-radius:5px;text-align:center;font-weight:800;font-size:13px;background:${boxBg};">
          ${escHtml(rule)}
        </div>
        <div style="margin-top:6px;font-size:8.5px;text-align:center;color:#dc2626;font-weight:700;">
          ${labelJenis}
        </div>
      </div>`;
  }

  global.StrukEngine = {
    DEFAULT_STRUK_TEMPLATE,
    PRESET_TEMPLATE_80MM,
    PRESET_TEMPLATE_HEMAT_58MM,
    TEMPLATE_PRESETS,
    enrichStrukData,
    interpolateVars,
    renderHtml,
    formatPlainText,
    buildEscPosBytes,
    openRawBtAndroid,
    downloadStrukPng,
    buildEtiketHtml
  };
})(window);
