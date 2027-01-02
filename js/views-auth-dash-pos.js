/**
 * ONS FARMA DIGITAL ENTERPRISE v10.0 - Modul W-01 (Auth/Verify), W-02 (Command Center) & W-03 (High-Speed POS)
 */
(function (global) {
  'use strict';
  const S = () => global.ONSStore;
  const API = () => global.ONSApi;
  const _PREVIEW_READONLY_MSG_POS = 'Mode Pratinjau Backup Lokal hanya dapat dibaca (read-only). Klik "Keluar Pratinjau & Muat Data Live" untuk menyimpan data.';
  function _isPreviewReadOnlyPos(toastOnBlock) {
    const st = S() && S().AppState;
    if (!st || !st._isLocalBackupPreview) return false;
    if (toastOnBlock !== false && typeof global.toast === 'function') {
      global.toast(_PREVIEW_READONLY_MSG_POS, 'warn');
    }
    return true;
  }

  const _OMNI_TRACK_META = {
    BARU: { label: 'Diterima', badge: 'bpom-terbatas' },
    DIRACIK_APJ: { label: 'Diracik APJ', badge: 'bpom-prekursor' },
    SIAP_DIAMBIL: { label: 'Siap Diambil', badge: 'bpom-bebas' },
    SIAP_KIRIM: { label: 'Siap Kirim', badge: 'bpom-bebas' },
    DIKIRIM_KURIR: { label: 'Dikirim Kurir', badge: 'bpom-prekursor' },
    SELESAI: { label: 'Selesai', badge: 'bpom-bebas' },
    BATAL: { label: 'Dibatalkan', badge: 'bpom-keras' }
  };
  const _OMNI_PENDING_STATUSES = new Set([
    'BARU', 'DIRACIK_APJ', 'SIAP_DIAMBIL', 'SIAP_KIRIM', 'DIKIRIM_KURIR',
    'DIPROSES', 'SIAP_AMBIL', 'DIKIRIM'
  ]);
  function _normalizeOmniOrderStatus(raw) {
    const up = String(raw || 'BARU').trim().toUpperCase();
    if (up === 'DIPROSES') return 'DIRACIK_APJ';
    if (up === 'SIAP_AMBIL') return 'SIAP_DIAMBIL';
    if (up === 'DIKIRIM') return 'DIKIRIM_KURIR';
    if (up === 'DIBATALKAN') return 'BATAL';
    return up || 'BARU';
  }
  function _getOmniTrackProgress(o) {
    const stOrder = _normalizeOmniOrderStatus(o && o.status_order);
    const meta = _OMNI_TRACK_META[stOrder] || { label: stOrder, badge: 'bpom-terbatas' };
    const kurirRaw = String((o && o.kurir) || '').trim();
    const isPickupKurir = !kurirRaw || /^(PICKUP|PICK[\s_-]*UP|AMBIL(?:\s+.*)?|-)$/i.test(kurirRaw);
    const isDelivery = stOrder !== 'SIAP_DIAMBIL' && (stOrder === 'SIAP_KIRIM' || stOrder === 'DIKIRIM_KURIR' || !isPickupKurir);
    const steps = isDelivery
      ? ['BARU', 'DIRACIK_APJ', 'SIAP_KIRIM', 'DIKIRIM_KURIR', 'SELESAI']
      : ['BARU', 'DIRACIK_APJ', 'SIAP_DIAMBIL', 'SELESAI'];
    const curIdx = stOrder === 'BATAL' ? -1 : Math.max(0, steps.indexOf(stOrder));
    return { stOrder, meta, steps, curIdx };
  }

  /**
   * Halaman Verifikasi Publik QR (#kwitansi=KW-...&sig=... atau #doc=KODE20) + Portal E-Resep Dokter (?erx=TOKEN)
   */
  function renderPublicStandaloneIfApplicable(root) {
    const hash = global.location.hash || '';
    const search = new URLSearchParams(global.location.search || '');
    const prof = S().getStoreProfile ? S().getStoreProfile() : {};
    const usahaLogo = prof.logo_usaha_url || './icons/ons-farma-app-icon.png';
    const usahaNama = prof.nama_usaha || 'Apotek ONS Farma';

    const qDoc = search.get('doc') || search.get('verify') || '';
    const qKw = search.get('kwitansi') || '';
    const qSig = search.get('sig') || '';
    if (hash.startsWith('#kwitansi=') || hash.startsWith('#doc=') || hash.startsWith('#verify=') || qDoc || qKw) {
      const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : '');
      const isKw = hash.startsWith('#kwitansi=') || Boolean(qKw);
      const id = isKw
        ? (hashParams.get('kwitansi') || qKw)
        : (hashParams.get('doc') || hashParams.get('verify') || qDoc);
      const sig = hashParams.get('sig') || qSig || '';
      root.innerHTML = `<div class="min-h-screen flex items-center justify-center p-4" style="background:linear-gradient(135deg,#09202A,#0F172A);">
        <div class="ons-card max-w-lg w-full p-6 text-center space-y-4">
          <img src="${S().esc(S().safeUrl ? S().safeUrl(usahaLogo, './icons/ons-farma-app-icon.png') : usahaLogo)}" alt="${S().esc(usahaNama)}" class="w-14 h-14 mx-auto rounded-xl shadow object-cover bg-white"/>
          <h1 class="text-xl font-bold">Verifikasi Keaslian ${isKw ? 'Kwitansi Pembayaran' : 'Dokumen Resmi Apotek'}</h1>
          <p class="text-xs font-semibold" style="color:var(--ons-text-soft)">${S().esc(usahaNama)} &bull; ${S().esc(prof.no_sia || '')}</p>
          <p class="text-sm" style="color:var(--ons-text-soft)">Memeriksa tanda tangan kriptografis HMAC-SHA256 secara langsung...</p>
          <div id="publicVerifyResult" class="p-4 rounded-xl border text-left text-sm">Memuat...</div>
          <a href="./index.html" class="ons-btn ons-btn-primary w-full">Kembali ke Aplikasi Utama</a>
        </div>
      </div>`;
      API().callApi(isKw ? 'kwitansi.verify' : 'doc.verify', isKw ? { id, sig } : { kode: id }, { token: '' })
        .then((res) => {
          const box = document.getElementById('publicVerifyResult');
          if (!box) return;
          if (res.valid) {
            box.style.borderColor = '#10B981';
            box.innerHTML = `<div class="text-emerald-600 font-bold text-base mb-2">TERVERIFIKASI ASLI &amp; SAH</div>
              <div class="space-y-1 font-mono-num text-xs">
                <div><b>Nomor:</b> ${S().esc(res.no_kwitansi || res.nomor_surat)}</div>
                ${res.judul ? `<div><b>Judul:</b> ${S().esc(res.judul)}</div>` : ''}
                ${res.total_terbayar ? `<div><b>Nominal:</b> ${S().rp(res.total_terbayar)}</div>` : ''}
                <div><b>Otorisasi:</b> ${S().esc(res.verifikator || res.penanda_tangan)}</div>
                <div><b>Waktu Sah:</b> ${S().esc(res.tgl_verifikasi || res.tgl_terbit)}</div>
              </div>`;
          } else {
            box.style.borderColor = '#DC2626';
            box.innerHTML = `<div class="text-red-600 font-bold text-base mb-1">TIDAK VALID / TIDAK DITEMUKAN</div>
              <p>${S().esc(res.alasan || 'Signature tidak cocok.')}</p>`;
          }
        }).catch((e) => {
          const box = document.getElementById('publicVerifyResult');
          if (box) box.innerHTML = `<span class="text-red-600">${S().esc(e.message)}</span>`;
        });
      return true;
    }

    if (search.get('nota')) {
      const notaNo = search.get('nota');
      const sigParam = search.get('sig') || search.get('s') || '';
      const totParam = Number(search.get('tot') || 0);
      const tglParam = search.get('tgl') || '';

      // 1. Cek apakah ada struk di sessionStorage browser ini (hanya sesi aktif yang sama, bukan persisten localStorage)
      let cachedReceipt = null;
      try {
        if (global.sessionStorage && sigParam) {
          const raw = global.sessionStorage.getItem('ons_pub_receipt_' + notaNo);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.STRUK_SIG && String(parsed.STRUK_SIG) === String(sigParam)) cachedReceipt = parsed;
          }
        }
      } catch (_) {}

      // 2. Fallback cek di AppState.penjualan (wajib sertakan sig HMAC yang cocok)
      if (!cachedReceipt && sigParam && S().AppState && Array.isArray(S().AppState.penjualan)) {
        const found = S().AppState.penjualan.find((p) => p && p.no_invoice === notaNo && p.struk_sig && String(p.struk_sig) === String(sigParam));
        if (found) {
          const items = _getPosItemsForTrx ? _getPosItemsForTrx(S().AppState, found) : [];
          const rawBayar = found.tunai_diterima;
          const dibayarVal = (rawBayar !== undefined && rawBayar !== null && rawBayar !== '') ? Number(rawBayar) : Number(found.grand_total || 0);
          cachedReceipt = {
            NOTA: found.no_invoice,
            TANGGAL: S().formatTgl ? S().formatTgl(found.tanggal, true) : found.tanggal,
            PELANGGAN: found.pelanggan_nama || 'Pasien Umum',
            KASIR: found.kasir_id || 'Kasir',
            METODE: found.metode_bayar || 'TUNAI',
            STATUS: found.status_trx || 'LUNAS',
            TOTAL: found.grand_total,
            SUBTOTAL: found.subtotal || found.grand_total,
            DISKON: found.diskon_total || 0,
            TUSLAH: Number(found.biaya_servis || 0),
            EMBALASE: Number(found.biaya_embalase || 0),
            ONGKIR: Number(found.ongkos_kirim || 0),
            BIAYA_LAIN: Number(found.biaya_lainnya || 0),
            PPN: found.pajak_ppn || 0,
            PEMBULATAN: found.pembulatan || 0,
            DIBAYAR: dibayarVal,
            KEMBALI: found.kembalian || 0,
            POIN: 0,
            ITEM: items.map((it) => {
              const rawQ = Number(it.qty || 0);
              const retQ = Math.min(rawQ, Math.max(0, Number(it.qty_retur || 0)));
              const netQ = String(found.status_trx || '').toUpperCase() === 'RETUR_SEBAGIAN' ? Math.max(0, rawQ - retQ) : rawQ;
              const rawSub = (it.subtotal_item !== undefined && it.subtotal_item !== null && it.subtotal_item !== '') ? Number(it.subtotal_item) : (rawQ * Number(it.harga_jual || 0));
              const netSub = (rawQ > 0 && netQ !== rawQ) ? Math.round(rawSub * (netQ / rawQ)) : rawSub;
              return {
                NAMA: it.nama_dagang || it.id_obat,
                QTY: netQ,
                SATUAN: it.satuan,
                HARGA: it.harga_jual,
                SUBTOTAL: netSub,
                ATURAN_PAKAI: it.aturan_pakai || ''
              };
            }).filter((x) => Number(x.QTY || 0) > 0 || String(found.status_trx || '').toUpperCase() !== 'RETUR_SEBAGIAN'),
            CATATAN: found.catatan || ''
          };
        }
      }

      function _renderPublicReceiptHtml(d) {
        const data = d || {};
        const pApotek = data.apotek || prof;
        const trx = data.penjualan || data;
        const items = data.items || data.ITEM || [];
        const namaApotek = (pApotek.nama_usaha || pApotek.nama || usahaNama || 'Apotek ONS Farma').toUpperCase();
        const almtApotek = [pApotek.alamat_usaha, pApotek.kota].filter(Boolean).join(', ') || 'Jl. Kesehatan Raya No. 88';
        const apjNama = pApotek.nama_pemilik || data.APJ_NAMA || 'Apoteker Penanggung Jawab';
        const apjSia = pApotek.no_sia || data.SIA_TOKO || '-';
        const apjSipa = pApotek.sipa_pemilik || data.APJ_SIPA || '-';
        const rawLogo = pApotek.logo_usaha_url || usahaLogo;
        const safeMedia = S().normalizeMediaUrl ? S().normalizeMediaUrl(rawLogo) : rawLogo;
        const logoUrl = (S().safeUrl && S().safeUrl(safeMedia)) || './icons/ons-farma-app-icon.png';
        const waNum = pApotek.wa_usaha || pApotek.wa_admin || pApotek.telepon_usaha || prof.wa_usaha || '';
        const waKonsul = (waNum && S().buildWaUrl) ? S().buildWaUrl(waNum, `Halo Apoteker ${namaApotek}, saya pasien Nota ${notaNo} ingin konsultasi aturan pakai obat.`) : '';

        const grandTot = Number(trx.TOTAL != null ? trx.TOTAL : (trx.grand_total != null ? trx.grand_total : totParam));
        const subTot = Number(trx.SUBTOTAL != null ? trx.SUBTOTAL : (trx.subtotal != null ? trx.subtotal : grandTot));
        const diskonRp = Number(trx.DISKON != null ? trx.DISKON : (trx.diskon_total != null ? trx.diskon_total : 0));
        const tuslahRp = Number(trx.TUSLAH != null ? trx.TUSLAH : (trx.biaya_servis != null ? trx.biaya_servis : 0));
        const embalaseRp = Number(trx.EMBALASE != null ? trx.EMBALASE : (trx.biaya_embalase != null ? trx.biaya_embalase : 0));
        const ongkirRp = Number(trx.ONGKIR != null ? trx.ONGKIR : (trx.ongkos_kirim != null ? trx.ongkos_kirim : 0));
        const biayaLainRp = Number(trx.BIAYA_LAIN != null ? trx.BIAYA_LAIN : (trx.biaya_lainnya != null ? trx.biaya_lainnya : 0));
        const ppnRp = Number(trx.PPN != null ? trx.PPN : (trx.pajak_ppn != null ? trx.pajak_ppn : 0));
        const pembulatanRp = Number(trx.PEMBULATAN != null ? trx.PEMBULATAN : (trx.pembulatan != null ? trx.pembulatan : 0));
        const rawDibayar = (trx.DIBAYAR !== undefined && trx.DIBAYAR !== null && trx.DIBAYAR !== '') ? trx.DIBAYAR : trx.tunai_diterima;
        const dibayarRp = Number((rawDibayar !== undefined && rawDibayar !== null && rawDibayar !== '') ? rawDibayar : grandTot);
        const kembaliRp = Number(trx.KEMBALI != null ? trx.KEMBALI : (trx.kembalian != null ? trx.kembalian : 0));
        const tglStr = trx.TANGGAL || (trx.tanggal ? (S().formatTgl ? S().formatTgl(trx.tanggal, true) : trx.tanggal) : (tglParam || _witaFormatDateId(new Date())));
        const pelangganNama = trx.PELANGGAN || trx.pelanggan_nama || 'Pasien Umum';
        const kasirNama = trx.KASIR || trx.kasir_id || '-';
        const metodeBayar = trx.METODE || trx.metode_bayar || 'TUNAI';
        const rawStatusTrx = String(trx.STATUS || trx.status_trx || '').trim().toUpperCase();
        const isCancelledTrx = rawStatusTrx === 'RETUR' || rawStatusTrx === 'VOID' || rawStatusTrx === 'BATAL_RETUR' || rawStatusTrx === 'DIBATALKAN';
        const isSettledStatus = rawStatusTrx === 'LUNAS' || rawStatusTrx === 'SELESAI';
        const isUnpaidPiutang = !isCancelledTrx
          && rawStatusTrx !== 'RETUR_SEBAGIAN'
          && !isSettledStatus
          && (
            rawStatusTrx === 'BELUM_LUNAS'
            || rawStatusTrx === 'BELUM LUNAS'
            || rawStatusTrx === 'TEMPO'
            || rawStatusTrx === 'SEBAGIAN'
            || rawStatusTrx === 'DP'
            || rawStatusTrx === 'DP / TEMPO'
            || rawStatusTrx === 'TEMPO / PIUTANG'
            || (String(metodeBayar).toUpperCase() === 'PIUTANG' && dibayarRp < grandTot)
          );
        const statusNotaLabel = isCancelledTrx
          ? (rawStatusTrx === 'VOID' ? 'VOID / DIBATALKAN' : (rawStatusTrx === 'BATAL_RETUR' ? 'BATAL / RETUR' : 'RETUR / DIBATALKAN'))
          : (rawStatusTrx === 'RETUR_SEBAGIAN'
            ? 'RETUR SEBAGIAN'
            : (isUnpaidPiutang
              ? ((dibayarRp > 0 || rawStatusTrx === 'DP' || rawStatusTrx === 'DP / TEMPO' || rawStatusTrx === 'SEBAGIAN') ? 'DP / TEMPO' : 'BELUM LUNAS')
              : 'LUNAS'));
        const isPartialReturTrx = rawStatusTrx === 'RETUR_SEBAGIAN';
        const notaBadgeTone = isCancelledTrx
          ? { wrap: 'ons-pub-tone-red border-red-200 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10', txt: 'ons-pub-red text-red-800 dark:text-red-300', dot: 'bg-red-600 dark:bg-red-400', label: 'Nota Dibatalkan / Retur', pill: 'ons-pub-pill bg-red-100 dark:bg-red-500/15 text-red-800 dark:text-red-300 border-red-300 dark:border-red-500/40' }
          : (isPartialReturTrx
            ? { wrap: 'ons-pub-tone-amber border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10', txt: 'ons-pub-amber text-amber-800 dark:text-amber-300', dot: 'bg-amber-600 dark:bg-amber-400', label: 'Nota Retur Sebagian', pill: 'ons-pub-pill bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40' }
            : (isUnpaidPiutang
              ? { wrap: 'ons-pub-tone-amber border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10', txt: 'ons-pub-amber text-amber-800 dark:text-amber-300', dot: 'bg-amber-600 dark:bg-amber-400', label: `Nota Piutang / ${statusNotaLabel}`, pill: 'ons-pub-pill bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40' }
              : { wrap: 'ons-pub-tone-emerald border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40', txt: 'ons-pub-emerald text-emerald-800 dark:text-emerald-300', dot: 'bg-emerald-600 dark:bg-emerald-400', label: 'Bukti Pembelian Sah &amp; Resmi', pill: 'ons-pub-pill bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40' }));
        const statusNotaCls = isCancelledTrx
          ? 'ons-pub-red text-red-800 dark:text-red-400'
          : (statusNotaLabel !== 'LUNAS' ? 'ons-pub-amber text-amber-800 dark:text-amber-300' : 'ons-pub-emerald text-emerald-800 dark:text-emerald-300');

        return `<div class="ons-public-receipt-wrap min-h-screen py-6 px-3 sm:px-6 flex items-center justify-center">
          <div class="ons-card ons-public-receipt-card max-w-xl w-full p-5 sm:p-7 space-y-5 shadow-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
            <!-- Header Apotek -->
            <div class="ons-pub-divider flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div class="flex items-center gap-3">
                <img src="${S().esc(logoUrl)}" alt="${S().esc(namaApotek)}" class="w-14 h-14 rounded-2xl border border-emerald-500/40 object-cover bg-white p-0.5 shadow-md"/>
                <div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <h1 class="ons-pub-emerald text-base sm:text-lg font-black tracking-wide text-emerald-800 dark:text-emerald-400">${S().esc(namaApotek)}</h1>
                    <span class="badge-bpom bpom-bebas text-[10px] py-0.5 px-2 font-bold">RESMI BPOM</span>
                  </div>
                  <p class="ons-pub-muted text-xs text-slate-700 dark:text-slate-300 mt-0.5">${S().esc(almtApotek)}</p>
                  <p class="ons-pub-muted text-[11px] text-slate-600 dark:text-slate-400 font-mono-num mt-0.5">SIA: <b class="ons-pub-ink text-slate-900 dark:text-slate-200">${S().esc(apjSia)}</b> &bull; SIPA: <b class="ons-pub-ink text-slate-900 dark:text-slate-200">${S().esc(apjSipa)}</b></p>
                  <p class="ons-pub-emerald text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">APJ: ${S().esc(apjNama)}</p>
                </div>
              </div>
            </div>

            <!-- Struk Header Badge -->
            <div class="p-3.5 rounded-xl border ${notaBadgeTone.wrap} space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1.5 text-xs font-extrabold ${notaBadgeTone.txt} uppercase tracking-wider">
                  <span class="w-2 h-2 rounded-full ${notaBadgeTone.dot}"></span>
                  ${notaBadgeTone.label}
                </span>
                <span class="px-2.5 py-0.5 rounded-md font-mono-num font-extrabold text-xs border ${notaBadgeTone.pill}">${S().esc(notaNo)}</span>
              </div>
              <div class="ons-pub-divider grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-200 dark:border-slate-700 font-mono-num">
                <div><span class="ons-pub-muted text-slate-700 dark:text-slate-400">Waktu:</span> <span class="ons-pub-ink text-slate-900 dark:text-slate-200">${S().esc(tglStr)}</span></div>
                <div><span class="ons-pub-muted text-slate-700 dark:text-slate-400">Kasir:</span> <span class="ons-pub-ink text-slate-900 dark:text-slate-200">${S().esc(kasirNama)}</span></div>
                <div><span class="ons-pub-muted text-slate-700 dark:text-slate-400">Pasien:</span> <span class="ons-pub-ink font-bold text-slate-900 dark:text-slate-100">${S().esc(pelangganNama)}</span></div>
                <div><span class="ons-pub-muted text-slate-700 dark:text-slate-400">Bayar:</span> <span class="font-bold ${statusNotaCls}">${S().esc(metodeBayar)} (${S().esc(statusNotaLabel)})</span></div>
              </div>
            </div>

            <!-- Rincian Item Belanja -->
            <div>
              <div class="flex items-center justify-between mb-2">
                <div class="ons-pub-ink text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-300 flex items-center gap-1.5">
                  <svg class="ons-pub-blue w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>
                  <span>Rincian Item Obat &amp; Produk (${items.length} item)</span>
                </div>
                <span class="ons-pub-emerald text-[11px] text-emerald-800 dark:text-emerald-400 font-semibold">Harga Resmi Toko</span>
              </div>
              ${items.length ? `
              <div class="ons-pub-items divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800 font-mono-num text-xs">
                ${items.map((it, idx) => {
                  const qty = Number(it.QTY != null ? it.QTY : (it.qty || 1));
                  const sat = it.SATUAN || it.satuan || 'Unit';
                  const hrg = Number(it.HARGA != null ? it.HARGA : (it.harga_jual || 0));
                  const sub = Number(it.SUBTOTAL != null ? it.SUBTOTAL : (it.subtotal_item || (qty * hrg) || 0));
                  const aturan = String(it.ATURAN_PAKAI || it.aturan_pakai || '').trim();
                  return `<div class="py-2.5 flex items-start justify-between gap-2">
                    <div class="min-w-0 flex-1">
                      <div class="ons-pub-ink font-bold text-slate-900 dark:text-slate-100 text-xs sm:text-sm leading-snug">${idx + 1}. ${S().esc(it.NAMA || it.nama_dagang || it.nama || 'Item')}</div>
                      <div class="ons-pub-muted text-[11px] text-slate-700 dark:text-slate-400 mt-0.5">${qty} ${S().esc(sat)} &times; ${S().rp(hrg)}</div>
                      ${aturan ? `<div class="ons-pub-aturan mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                        <svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>
                        <span>Aturan Pakai: ${S().esc(aturan)}</span>
                      </div>` : ''}
                    </div>
                    <div class="ons-pub-ink font-bold text-slate-900 dark:text-slate-100 text-right whitespace-nowrap pt-0.5">${S().rp(sub)}</div>
                  </div>`;
                }).join('')}
              </div>` : `
              <div class="ons-pub-subbox p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-700 dark:text-slate-400 font-mono-num">
                Total Transaksi: <b class="ons-pub-ink text-slate-900 dark:text-slate-100">${S().rp(grandTot)}</b>
              </div>`}
            </div>

            <!-- Rekap Finansial -->
            <div class="ons-pub-subbox p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-1.5 font-mono-num text-xs">
              <div class="ons-pub-muted flex justify-between text-slate-700 dark:text-slate-400"><span>Subtotal:</span> <span class="ons-pub-ink font-semibold text-slate-900 dark:text-slate-200">${S().rp(subTot)}</span></div>
              ${diskonRp > 0 ? `<div class="ons-pub-emerald flex justify-between text-emerald-800 dark:text-emerald-400"><span>Diskon:</span> <span>-${S().rp(diskonRp)}</span></div>` : ''}
              ${tuslahRp > 0 ? `<div class="ons-pub-muted flex justify-between text-slate-700 dark:text-slate-400"><span>Tuslah / Jasa Racik:</span> <span class="ons-pub-ink font-semibold text-slate-900 dark:text-slate-200">${S().rp(tuslahRp)}</span></div>` : ''}
              ${embalaseRp > 0 ? `<div class="ons-pub-muted flex justify-between text-slate-700 dark:text-slate-400"><span>Embalase:</span> <span class="ons-pub-ink font-semibold text-slate-900 dark:text-slate-200">${S().rp(embalaseRp)}</span></div>` : ''}
              ${ongkirRp > 0 ? `<div class="ons-pub-muted flex justify-between text-slate-700 dark:text-slate-400"><span>Ongkos Kirim:</span> <span class="ons-pub-ink font-semibold text-slate-900 dark:text-slate-200">${S().rp(ongkirRp)}</span></div>` : ''}
              ${biayaLainRp > 0 ? `<div class="ons-pub-muted flex justify-between text-slate-700 dark:text-slate-400"><span>Biaya Lainnya:</span> <span class="ons-pub-ink font-semibold text-slate-900 dark:text-slate-200">${S().rp(biayaLainRp)}</span></div>` : ''}
              ${pembulatanRp !== 0 ? `<div class="ons-pub-muted flex justify-between text-slate-700 dark:text-slate-400"><span>Pembulatan:</span> <span class="ons-pub-ink font-semibold text-slate-900 dark:text-slate-200">${pembulatanRp > 0 ? '+' : ''}${S().rp(pembulatanRp)}</span></div>` : ''}
              ${ppnRp > 0 ? `<div class="ons-pub-muted flex justify-between text-slate-700 dark:text-slate-400"><span>PPN:</span> <span class="ons-pub-ink font-semibold text-slate-900 dark:text-slate-200">${S().rp(ppnRp)}</span></div>` : ''}
              <div class="ons-pub-divider flex justify-between items-center text-sm sm:text-base font-extrabold text-slate-900 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-800">
                <span class="ons-pub-emerald text-emerald-800 dark:text-emerald-400">TOTAL BAYAR:</span>
                <span class="ons-pub-emerald text-emerald-800 dark:text-emerald-400 text-lg">${S().rp(grandTot)}</span>
              </div>
              <div class="ons-pub-muted flex flex-wrap justify-between gap-x-2 gap-y-0.5 text-[11px] text-slate-700 dark:text-slate-400 pt-1">
                <span>Diterima (${S().esc(metodeBayar)}): ${S().rp(dibayarRp)}</span>
                ${kembaliRp > 0 ? `<span class="ons-pub-emerald text-emerald-800 dark:text-emerald-300 font-bold">Kembalian: ${S().rp(kembaliRp)}</span>` : `<span class="${statusNotaCls} font-bold">${statusNotaLabel === 'LUNAS' ? 'Lunas' : S().esc(statusNotaLabel)}</span>`}
              </div>
            </div>

            <!-- Catatan Edukasi Obat -->
            <div class="ons-pub-subbox p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-400 space-y-1">
              <div class="ons-pub-ink font-bold text-slate-900 dark:text-slate-300 flex items-center gap-1.5">
                <svg class="ons-pub-emerald w-4 h-4 text-emerald-800 dark:text-emerald-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>
                <span>Informasi Keamanan &amp; Penyimpanan Obat</span>
              </div>
              <p class="ons-pub-muted text-slate-700 dark:text-slate-400">Simpan obat pada tempat sejuk &amp; kering (&lt;25&deg;C), terhindar dari paparan sinar matahari langsung, dan jauhkan dari jangkauan anak-anak. Jangan hentikan konsumsi antibiotik sebelum habis tanpa izin dokter/apoteker.</p>
            </div>

            <!-- Tombol Aksi Pasien -->
            <div class="no-print grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              ${waKonsul ? `<a href="${S().esc(waKonsul)}" target="_blank" rel="noopener" class="ons-btn ons-pub-wa-btn text-white text-xs font-bold py-2.5 px-3 rounded-xl text-center shadow flex items-center justify-center gap-1.5" style="background:linear-gradient(135deg, #047857 0%, #065F46 100%);">
                <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                <span>Konsultasi Apoteker (WA)</span>
              </a>` : `<span class="ons-btn ons-btn-ghost text-xs font-semibold py-2.5 px-3 rounded-xl text-center opacity-60 cursor-not-allowed border border-slate-300 dark:border-slate-700">WA Apotek Belum Diatur</span>`}
              <button type="button" onclick="window.print()" class="ons-btn ons-btn-ghost ons-pub-print-btn text-xs font-bold py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100">
                <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                <span>Cetak / Simpan PDF</span>
              </button>
            </div>

            <div class="no-print flex items-center justify-between text-xs pt-2 border-t border-slate-200 dark:border-slate-800 ons-pub-divider text-slate-700 dark:text-slate-400">
              <a href="./index.html?katalog=1" class="ons-pub-emerald text-emerald-800 dark:text-emerald-400 hover:underline font-semibold inline-flex items-center gap-1.5">
                <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
                <span>Pesan Obat Lagi Online</span>
              </a>
              <a href="./index.html" class="ons-pub-muted hover:underline text-slate-700 dark:text-slate-400">Portal Staf Apotek</a>
            </div>
          </div>
        </div>`;
      }

      if (cachedReceipt) {
        root.innerHTML = _renderPublicReceiptHtml(cachedReceipt);
        return true;
      }

      // Render skeleton wireframe while querying public.struk API
      root.innerHTML = `<div class="min-h-screen py-8 px-4 flex items-center justify-center" style="background: radial-gradient(circle at 50% 10%, #0d2331 0%, #061117 100%);">
        <div id="pubNotaContainer" class="w-full max-w-md space-y-3">
          <div class="text-center mb-1">
            <span class="text-xs text-emerald-400 font-bold font-mono-num uppercase tracking-wider">Memuat Rincian Struk Resmi Digital...</span>
            <div class="text-[11px] text-slate-400 font-mono-num">Nota: ${S().esc(notaNo)}</div>
          </div>
          ${S().renderSkeleton ? S().renderSkeleton('struk') : ''}
        </div>
      </div>`;

      const _renderInvalidPublicStruk = (errMsg) => `<div class="min-h-screen py-8 px-4 flex items-center justify-center" style="background: radial-gradient(circle at 50% 10%, #0d2331 0%, #061117 100%);">
        <div class="max-w-md w-full p-6 text-center space-y-4 rounded-2xl border" style="background:rgba(15,23,42,0.96);border-color:rgba(239,68,68,0.45);color:#F1F5F9;box-shadow:0 24px 60px rgba(0,0,0,0.45);">
          <div class="text-3xl">&#128274;</div>
          <h1 class="text-base font-extrabold" style="color:#F87171;">Verifikasi Struk Digital Ditolak</h1>
          <p class="text-xs leading-relaxed" style="color:#E2E8F0;">${S().esc(errMsg || 'Tautan struk tidak memiliki tanda tangan verifikasi HMAC yang sah. Silakan pindai ulang kode QR langsung dari struk resmi apotek.')}</p>
          <div class="text-[11px] font-mono-num" style="color:#94A3B8;">Nota: ${S().esc(notaNo)}</div>
          <a href="./index.html" class="ons-btn ons-btn-primary w-full text-xs">Kembali ke Portal Apotek</a>
        </div>
      </div>`;

      if (!sigParam) {
        if (search.get('offline') === '1') {
          root.innerHTML = `<div class="min-h-screen py-8 px-4 flex items-center justify-center" style="background: radial-gradient(circle at 50% 10%, #0d2331 0%, #061117 100%);">
            <div class="max-w-md w-full p-6 text-center space-y-4 rounded-2xl border" style="background:rgba(15,23,42,0.96);border-color:rgba(245,158,11,0.45);color:#F1F5F9;box-shadow:0 24px 60px rgba(0,0,0,0.45);">
              <div class="text-3xl">&#128246;</div>
              <h1 class="text-base font-extrabold" style="color:#FBBF24;">Struk Dicetak Saat Mode Offline</h1>
              <p class="text-xs leading-relaxed" style="color:#E2E8F0;">Nota ini dicetak ketika kasir sedang offline sehingga tanda tangan QR HMAC belum dapat diterbitkan. Setelah sistem kembali online, silakan minta cetak ulang nota dari Kasir untuk verifikasi QR resmi.</p>
              <div class="text-[11px] font-mono-num" style="color:#94A3B8;">Nota: ${S().esc(notaNo)}</div>
              <a href="./index.html" class="ons-btn ons-btn-primary w-full text-xs">Kembali ke Portal Apotek</a>
            </div>
          </div>`;
          return true;
        }
        root.innerHTML = _renderInvalidPublicStruk('Tautan struk tidak memiliki tanda tangan verifikasi HMAC (sig). Pindai ulang kode QR pada struk resmi.');
        return true;
      }

      API().callApi('public.struk', { no_invoice: notaNo, sig: sigParam }, { token: '' }).then((res) => {
        if (res && res.ok && res.penjualan) {
          root.innerHTML = _renderPublicReceiptHtml(res);
        } else {
          root.innerHTML = _renderInvalidPublicStruk('Data struk tidak ditemukan atau tanda tangan tidak valid.');
        }
      }).catch((err) => {
        root.innerHTML = _renderInvalidPublicStruk(err && err.message);
      });
      return true;
    }

    if (search.get('erx')) {
      const tok = search.get('erx');
      root.innerHTML = `<div class="min-h-screen flex items-center justify-center p-4" style="background:linear-gradient(135deg,#09202A,#0B1C30);">
        <div class="ons-card max-w-xl w-full p-6 space-y-4">
          <div class="flex items-center gap-3">
            <img src="${S().esc(S().safeUrl ? S().safeUrl(usahaLogo, './icons/ons-farma-app-icon.png') : usahaLogo)}" alt="${S().esc(usahaNama)}" class="w-11 h-11 rounded-lg object-cover bg-white border"/>
            <div>
              <h1 class="text-lg font-bold">Mini-Portal E-Resep Dokter Mitra ${S().esc(usahaNama)}</h1>
              <p id="erxTokenStatusLine" class="text-xs font-mono-num" style="color:var(--ons-text-soft)">Memverifikasi tanda tangan kriptografis token E-Resep...</p>
            </div>
          </div>
          <div id="erxInvalidBanner" class="hidden p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold"></div>
          <div id="erxFormWrap" class="space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div><label class="text-xs font-semibold">Nama Dokter Pengirim</label><input id="erxDokter" list="onsDokterDatalist" class="ons-input" placeholder="dr. Andi Pratama, Sp.PD"/></div>
              ${S().renderDokterDatalistHtml ? S().renderDokterDatalistHtml('onsDokterDatalist') : ''}
              <div><label class="text-xs font-semibold">No. SIP Dokter</label><input id="erxSip" class="ons-input" placeholder="446/123/SIP-DOK"/></div>
              <div><label class="text-xs font-semibold">Nama Pasien</label><input id="erxPasien" class="ons-input" placeholder="Nama lengkap pasien"/></div>
              <div><label class="text-xs font-semibold">No. WhatsApp Pasien</label><input id="erxWa" class="ons-input" placeholder="62812xxxx"/></div>
            </div>
            <div><label class="text-xs font-semibold">Riwayat Alergi Obat</label><input id="erxAlergi" class="ons-input" value="Tidak Ada"/></div>
            <div><label class="text-xs font-semibold">Instruksi / Daftar R/ Resep</label><textarea id="erxBody" rows="4" class="ons-textarea" placeholder="R/ Amoxicillin 500mg No. X&#10;S 3 dd 1 tab pc (habiskan)"></textarea></div>
            <button id="erxSubmitBtn" type="button" onclick="window.submitDoctorErx('${S().escJs(tok)}')" class="ons-btn ons-btn-primary w-full">Kirim E-Resep Langsung ke Apoteker (APJ)</button>
          </div>
          <a href="./index.html" class="block text-center text-xs underline" style="color:var(--ons-text-soft)">Kembali ke Login Apotek</a>
        </div>
      </div>`;
      API().callApi('auth.erxLinkPreview', { e_resep_token: tok }, { token: '' }).then((ver) => {
        const stEl = document.getElementById('erxTokenStatusLine');
        if (stEl) {
          const expTxt = ver && ver.expires_at ? (' • Berlaku s/d ' + String(ver.expires_at).slice(0, 10)) : '';
          stEl.textContent = 'Tautan Resmi Terverifikasi HMAC' + expTxt + ' • APJ: ' + (prof.nama_pemilik || 'Apoteker Penanggung Jawab');
        }
      }).catch((err) => {
        const stEl = document.getElementById('erxTokenStatusLine');
        const ban = document.getElementById('erxInvalidBanner');
        const wrap = document.getElementById('erxFormWrap');
        if (stEl) stEl.textContent = 'Token E-Resep Tidak Valid / Kedaluwarsa';
        if (ban) {
          ban.textContent = (err && err.message) || 'Tautan E-Resep ini tidak valid atau sudah kedaluwarsa. Minta tautan terbaru dari Apoteker.';
          ban.classList.remove('hidden');
        }
        if (wrap) wrap.classList.add('hidden');
      });
      return true;
    }

    if (search.get('katalog') || String(search.get('page') || '').toLowerCase() === 'katalog') {
      const defaultPubCabang = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
      const pubCabang = (search.get('cabang') || search.get('branch') || '').trim() || defaultPubCabang;
      const pubCartStorageKey = 'ons_pub_cart_v1__' + pubCabang;
      const shortUsaha = String(usahaNama || 'ONS Farma').replace(/^Apotek\s+/i, '');
      const waInitNum = String(prof.wa_usaha || '').replace(/[^0-9]/g, '');
      const waConsultInit = (waInitNum && S().buildWaUrl) ? S().buildWaUrl(waInitNum, `Halo Apoteker ${usahaNama}, saya ingin konsultasi keluhan & ketersediaan obat.`) : '';
      const waResepInit = (waInitNum && S().buildWaUrl) ? S().buildWaUrl(waInitNum, `Halo Apoteker ${usahaNama}, saya ingin menebus resep dokter. Berikut saya lampirkan foto resepnya:`) : '';

      const safeGetLs = (k, fallback) => {
        try {
          const raw = global.localStorage ? global.localStorage.getItem(k) : null;
          return raw ? JSON.parse(raw) : fallback;
        } catch (e) { return fallback; }
      };
      const safeSetLs = (k, v) => {
        try { if (global.localStorage) global.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
      };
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
      const isApotekOpenNow = (hoursStr) => {
        const m = String(hoursStr || '').match(/(\d{1,2})[.:](\d{2})\s*[-–]\s*(\d{1,2})[.:](\d{2})/);
        if (!m) return true;
        const c = _witaClockPos();
        const curMin = Number(c.hour) * 60 + Number(c.minute);
        const openMin = Number(m[1]) * 60 + Number(m[2]);
        const closeMin = Number(m[3]) * 60 + Number(m[4]);
        if (closeMin <= openMin) return curMin >= openMin || curMin <= closeMin;
        return curMin >= openMin && curMin <= closeMin;
      };
      const openNow = isApotekOpenNow(prof.jam_operasional || '07.00 - 22.00');
      const savedCustomer = safeGetLs('ons_pub_customer_v1', { nama: '', wa: '' });
      const savedRecent = safeGetLs('ons_pub_recent_orders_v1', []);

      root.innerHTML = `<div class="min-h-screen pb-20 lg:pb-8 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <header class="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <div class="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <img id="pubKatLogo" src="${S().esc(S().safeUrl ? S().safeUrl(usahaLogo, './icons/ons-farma-app-icon.png') : usahaLogo)}" alt="${S().esc(usahaNama)}" class="w-10 h-10 rounded-xl object-cover bg-white border shrink-0"/>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <h1 id="pubKatTitle" class="font-extrabold text-base leading-tight truncate">E-Apotek Publik ${S().esc(shortUsaha)}</h1>
                  <span id="pubKatOpenBadge" class="badge-bpom ${openNow ? 'bpom-bebas' : 'bpom-terbatas'}">${openNow ? 'BUKA &bull; ONLINE OPEN' : 'PRE-ORDER WA'}</span>
                </div>
                <div id="pubKatSub" class="text-xs truncate" style="color:var(--ons-text-soft)">${S().esc(prof.alamat_usaha || 'Pesan Obat Asli BPOM')} &bull; SIA: ${S().esc(prof.no_sia || '-')}</div>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <div class="relative flex items-center">
                <input id="pubKatSearch" oninput="window.filterPublicCatalog(this.value)" class="ons-input w-44 sm:w-56 text-xs pr-7" placeholder="Cari obat / vitamin / zat aktif..."/>
                <button type="button" onclick="window.clearPublicSearch()" title="Bersihkan Pencarian" aria-label="Bersihkan Pencarian" class="absolute right-1.5 text-xs px-1 opacity-60 hover:opacity-100">&times;</button>
              </div>
              <button type="button" onclick="window.openPublicTrackModal()" class="ons-btn ons-btn-ghost text-xs py-2">Lacak Pesanan${savedRecent.length ? ` <span class="ml-1 px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-xs font-bold">${savedRecent.length}</span>` : ''}</button>
              <a id="pubKatConsultWa" target="_blank" rel="noopener" ${waConsultInit ? `href="${S().esc(waConsultInit)}"` : 'aria-disabled="true"'} class="ons-btn ons-btn-emerald text-xs py-2${waConsultInit ? '' : ' hidden'}">Tanya Apoteker (WA)</a>
              <button type="button" id="pubDarkBtn" onclick="window.togglePublicDarkMode()" class="ons-btn ons-btn-ghost text-xs py-2 px-2.5" title="Ganti Tema Terang / Malam">${S().AppState.darkMode ? 'Terang' : 'Malam'}</button>
              <a href="./index.html" class="ons-btn ons-btn-ghost text-xs py-2">Login Staf</a>
            </div>
          </div>
        </header>

        <main class="max-w-6xl mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div class="lg:col-span-8 space-y-3">
            <!-- Info Apotek & Layanan Cepat -->
            <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <div id="pubKatApjLine" class="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">${S().esc(usahaNama)} &bull; ${S().esc(prof.nama_pemilik || 'Apoteker Penanggung Jawab')}</div>
                  <span class="badge-bpom bpom-bebas">100% ASLI BPOM</span>
                </div>
                <div id="pubKatHoursLine" class="text-xs" style="color:var(--ons-text-soft)">SIA: ${S().esc(prof.no_sia || '-')} &bull; SIPA: ${S().esc(prof.sipa_pemilik || '-')} &bull; ${S().esc(prof.jam_operasional || 'Senin - Minggu 07.00 - 22.00 WITA')}</div>
              </div>
              <div class="flex flex-wrap items-center gap-2 shrink-0">
                <a id="pubKatResepWaCta" target="_blank" rel="noopener" ${waResepInit ? `href="${S().esc(waResepInit)}"` : 'aria-disabled="true"'} class="ons-btn ons-btn-emerald text-xs py-2 px-3.5 font-bold${waResepInit ? '' : ' hidden'}">Tebus Resep</a>
                <button type="button" onclick="window.openPublicTrackModal()" class="ons-btn ons-btn-ghost text-xs py-2 px-3.5 font-semibold border" style="border-color:var(--ons-border)">Lacak Pesanan</button>
                <button type="button" onclick="window.copyPublicStoreUrl()" class="ons-btn ons-btn-ghost text-xs py-2 px-2.5" title="Salin Link Etalase">Salin Link</button>
              </div>
            </div>

            <!-- Filter Golongan BPOM, Kategori Kebutuhan & Urutkan -->
            <div class="ons-card p-3 space-y-2.5">
              <div id="pubKatFilters" class="flex flex-wrap items-center justify-between gap-2">
                <div class="ons-tab-bar">
                  <button type="button" onclick="window.setPublicCatalogFilter('SEMUA')" data-pcat="SEMUA" class="ons-tab-btn active">Semua Produk</button>
                  <button type="button" onclick="window.setPublicCatalogFilter('TERSEDIA')" data-pcat="TERSEDIA" class="ons-tab-btn">Stok Tersedia</button>
                  <button type="button" onclick="window.setPublicCatalogFilter('BEBAS')" data-pcat="BEBAS" class="ons-tab-btn">Obat Bebas</button>
                  <button type="button" onclick="window.setPublicCatalogFilter('TERBATAS')" data-pcat="TERBATAS" class="ons-tab-btn">Bebas Terbatas</button>
                  <button type="button" onclick="window.setPublicCatalogFilter('KERAS')" data-pcat="KERAS" class="ons-tab-btn">Obat Keras (K)</button>
                  <button type="button" onclick="window.setPublicCatalogFilter('PREKURSOR')" data-pcat="PREKURSOR" class="ons-tab-btn">Prekursor</button>
                  <button type="button" onclick="window.setPublicCatalogFilter('OOT')" data-pcat="OOT" class="ons-tab-btn">OOT</button>
                </div>
                <div class="flex items-center gap-2">
                  <select id="pubKatSort" onchange="window.setPublicSortMode(this.value)" aria-label="Urutkan Katalog" class="ons-select w-auto text-xs py-1">
                    <option value="REKOMENDASI">Urut: Stok Ready Dulu</option>
                    <option value="TERMURAH">Harga Termurah</option>
                    <option value="TERMAHAL">Harga Termahal</option>
                    <option value="STOK_TERBANYAK">Stok Terbanyak</option>
                    <option value="NAMA_AZ">Nama Obat (A–Z)</option>
                  </select>
                  <span id="pubKatCountLabel" class="text-xs font-mono-num shrink-0" style="color:var(--ons-text-soft)">Memuat...</span>
                </div>
              </div>
              <div id="pubKatCategoryBar" class="flex flex-wrap items-center gap-1.5 text-xs"></div>
            </div>

            <div id="pubKatGrid" class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">Memuat katalog obat Apotek ONS Farma...</div>
          </div>

          <div class="lg:col-span-4 space-y-3" id="pubCartSection">
            <div class="ons-card p-4 space-y-3 sticky top-20">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <h2 class="font-extrabold text-sm">Keranjang E-Apotek</h2>
                  <span id="pubCartCountBadge" class="badge-bpom bpom-terbatas">0 Item</span>
                </div>
                <button type="button" id="pubCartClearBtn" onclick="window.clearPublicCart()" class="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline hidden">Kosongkan</button>
              </div>
              <div id="pubCartResepWarning" class="hidden p-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 space-y-0.5"></div>
              <div id="pubCartList" class="space-y-1.5 text-xs max-h-52 overflow-y-auto border-y py-2" style="border-color:var(--ons-border)">Keranjang masih kosong.</div>
              <div class="p-2.5 rounded-xl border text-xs flex items-center gap-2.5 bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-semibold">
                <svg class="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                <div>
                  <div>Metode: Ambil Langsung di Apotek</div>
                  <div class="text-xs font-normal text-slate-500 dark:text-slate-400">Pesanan disiapkan oleh Apoteker untuk diambil langsung.</div>
                </div>
              </div>
              <div class="space-y-1 text-xs border-t pt-2" style="border-color:var(--ons-border)">
                <div class="flex justify-between font-extrabold text-sm"><span>Total Tagihan Obat</span><span id="pubCartTotal" class="font-mono-num text-blue-700 dark:text-sky-400">Rp 0</span></div>
              </div>
              <div class="space-y-2 text-xs">
                <input id="pubNama" class="ons-input" value="${S().esc(savedCustomer.nama || '')}" placeholder="Nama Pembeli / Pasien *"/>
                <input id="pubWa" type="tel" class="ons-input font-mono-num" value="${S().esc(savedCustomer.wa || '')}" placeholder="No. WhatsApp Aktif (08xx) *"/>
                <input id="pubCatatan" class="ons-input" placeholder="Catatan / Keluhan / No. Resep untuk Apoteker"/>
                <button id="pubSubmitOrderBtn" type="button" onclick="window.submitPublicStoreOrder()" class="ons-btn ons-btn-emerald w-full py-2.5 font-bold">Kirim Pesanan &amp; Lanjut WA Apoteker</button>
              </div>
              <div id="pubOrderSuccessBox" class="hidden p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs space-y-2"></div>
              <div id="pubRecentOrdersBox" class="pt-2 border-t space-y-1.5 text-xs ${savedRecent.length ? '' : 'hidden'}" style="border-color:var(--ons-border)"></div>
            </div>
          </div>
        </main>

        <!-- Sticky Bottom Cart Bar untuk Layar HP (<lg) -->
        <div id="pubMobileCartBar" class="hidden lg:hidden fixed inset-x-3 z-40" style="bottom: calc(0.75rem + env(safe-area-inset-bottom, 0px))">
          <div class="rounded-2xl shadow-xl border border-slate-700 px-3.5 py-2.5 flex items-center justify-between gap-2 text-white" style="background:#1D4ED8;border-color:#1E40AF">
            <div class="min-w-0">
              <div id="pubMobileCartMeta" class="text-xs font-semibold text-slate-300">0 Item di Keranjang</div>
              <div id="pubMobileCartTotal" class="font-mono-num font-extrabold text-sm text-white">Rp 0</div>
            </div>
            <button type="button" onclick="window.scrollToPublicCart()" class="px-3.5 py-2 rounded-xl font-extrabold text-xs shrink-0" style="background:#047857;color:#FFFFFF">Lihat Keranjang</button>
          </div>
        </div>
      </div>`;

      global._pubCatalogItems = [];
      let restoredCart = safeGetLs(pubCartStorageKey, null);
      if (restoredCart === null && pubCabang === defaultPubCabang) {
        const legacyPubCart = safeGetLs('ons_pub_cart_v1', null);
        if (Array.isArray(legacyPubCart)) restoredCart = legacyPubCart;
      }
      global._pubCart = Array.isArray(restoredCart)
        ? restoredCart.reduce((acc, x) => {
            if (!x || typeof x !== 'object' || !x.id_obat || typeof x.qty === 'boolean') return acc;
            const q = Number(x.qty);
            if (!Number.isInteger(q) || q < 1) return acc;
            acc.push(Object.assign({}, x, { qty: q }));
            return acc;
          }, [])
        : [];
      if (pubCabang === defaultPubCabang) {
        try {
          if (global.localStorage && global.localStorage.getItem('ons_pub_cart_v1') !== null) {
            global.localStorage.removeItem('ons_pub_cart_v1');
          }
        } catch (_) {}
      }
      global._pubKatFilter = 'SEMUA';
      global._pubKatCategory = 'SEMUA';
      global._pubKatSort = 'REKOMENDASI';
      global._pubDeliveryMode = 'AMBIL';
      global._pubApotekMeta = {
        cabang: pubCabang,
        nama: usahaNama,
        alamat: prof.alamat_usaha || '',
        wa_admin: waInitNum || '',
        nama_pemilik: prof.nama_pemilik || 'Apoteker Penanggung Jawab',
        sipa_pemilik: prof.sipa_pemilik || '',
        no_sia: prof.no_sia || '',
        jam_operasional: prof.jam_operasional || ''
      };

      const renderRecentOrdersBox = () => {
        const box = document.getElementById('pubRecentOrdersBox');
        if (!box) return;
        const recs = safeGetLs('ons_pub_recent_orders_v1', []);
        if (!recs.length) {
          box.classList.add('hidden');
          box.innerHTML = '';
          return;
        }
        box.classList.remove('hidden');
        box.innerHTML = `<div class="flex items-center justify-between"><span class="font-bold text-xs" style="color:var(--ons-text-soft)">Riwayat Pesanan Terakhir</span><button type="button" onclick="window.openPublicTrackModal()" class="text-xs font-semibold text-blue-700 dark:text-sky-400 hover:underline">Cek Nomor Lain</button></div>` +
          recs.slice(0, 3).map((r) => `<div class="flex items-center justify-between gap-2 p-2 rounded-lg border text-xs" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
            <div class="min-w-0">
              <div class="font-mono-num font-bold truncate">${S().esc(r.no_order)}</div>
              <div style="color:var(--ons-text-soft)">${S().rp(r.total || 0)}</div>
            </div>
            <button type="button" onclick="window.openPublicTrackModal('${S().escJs(r.no_order)}','${S().escJs(r.no_wa || '')}')" class="ons-btn ons-btn-ghost text-xs py-1 px-2 shrink-0">Lacak</button>
          </div>`).join('');
      };

      const renderCategoryPills = () => {
        const bar = document.getElementById('pubKatCategoryBar');
        if (!bar) return;
        const counts = {};
        global._pubCatalogItems.forEach((o) => {
          const kat = classifyKat(o);
          o.kategori = kat;
          counts[kat] = (counts[kat] || 0) + 1;
        });
        const cats = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
        const curKat = global._pubKatCategory || 'SEMUA';
        bar.innerHTML = `<button type="button" onclick="window.setPublicCategoryPill('SEMUA')" class="px-2.5 py-1 rounded-full border font-semibold transition-colors ${curKat === 'SEMUA' ? 'bg-blue-600 text-white border-blue-600' : ''}" style="${curKat === 'SEMUA' ? '' : 'border-color:var(--ons-border);background:var(--ons-bg-subtle)'}">Semua Kebutuhan</button>` +
          cats.map((k) => `<button type="button" onclick="window.setPublicCategoryPill('${S().escJs(k)}')" class="px-2.5 py-1 rounded-full border font-semibold transition-colors ${curKat === k ? 'bg-blue-600 text-white border-blue-600' : ''}" style="${curKat === k ? '' : 'border-color:var(--ons-border);background:var(--ons-bg-subtle)'}">${S().esc(k)} <span class="opacity-70">(${counts[k]})</span></button>`).join('');
      };

      global.togglePublicDarkMode = () => {
        const darkNow = S().toggleDarkMode();
        const btn = document.getElementById('pubDarkBtn');
        if (btn) btn.textContent = darkNow ? 'Terang' : 'Malam';
      };

      global.copyPublicStoreUrl = async () => {
        const cabQs = pubCabang !== defaultPubCabang ? ('&cabang=' + encodeURIComponent(pubCabang)) : '';
        const url = global.location.origin + global.location.pathname + '?katalog=1' + cabQs;
        try {
          if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
            await global.navigator.clipboard.writeText(url);
          }
          global.toast('Link Etalase Publik disalin! Siap dibagikan ke pasien.', 'ok');
        } catch (e) {
          global.toast('Link etalase: ' + url, 'info');
        }
      };

      global.clearPublicSearch = () => {
        const inp = document.getElementById('pubKatSearch');
        if (inp) { inp.value = ''; inp.focus && inp.focus(); }
        global.renderPublicCatalogGrid('');
      };

      global.scrollToPublicCart = () => {
        const sec = document.getElementById('pubCartSection');
        if (sec && typeof sec.scrollIntoView === 'function') {
          try { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
        }
      };

      global.setPublicCatalogFilter = (cat) => {
        global._pubKatFilter = cat || 'SEMUA';
        document.querySelectorAll('#pubKatFilters [data-pcat]').forEach((btn) => {
          btn.classList.toggle('active', btn.getAttribute('data-pcat') === global._pubKatFilter);
        });
        global.renderPublicCatalogGrid((document.getElementById('pubKatSearch') || {}).value || '');
      };

      global.setPublicCategoryPill = (kat) => {
        global._pubKatCategory = kat || 'SEMUA';
        renderCategoryPills();
        global.renderPublicCatalogGrid((document.getElementById('pubKatSearch') || {}).value || '');
      };

      global.setPublicSortMode = (sortVal) => {
        global._pubKatSort = sortVal || 'REKOMENDASI';
        global.renderPublicCatalogGrid((document.getElementById('pubKatSearch') || {}).value || '');
      };

      global.setPublicDeliveryMode = () => {
        global._pubDeliveryMode = 'AMBIL';
        global.renderPublicCartUi();
      };

      global.filterPublicCatalog = (q) => global.renderPublicCatalogGrid(q);

      global.renderPublicCatalogGrid = (qRaw) => {
        const q = String(qRaw || '').trim().toLowerCase();
        const cat = global._pubKatFilter || 'SEMUA';
        const katNeed = global._pubKatCategory || 'SEMUA';
        const sortMode = global._pubKatSort || 'REKOMENDASI';

        const items = global._pubCatalogItems.filter((o) => {
          const itemKat = o.kategori || classifyKat(o);
          if (q && !`${o.nama_dagang} ${o.zat_aktif} ${o.bentuk_sediaan || ''} ${itemKat}`.toLowerCase().includes(q)) return false;
          const gol = String(o.golongan_bpom || '').toUpperCase();
          if (cat === 'TERSEDIA' && Number(o.stok_tersedia || 0) <= 0) return false;
          if ((cat === 'BEBAS' || cat === 'TERBATAS' || cat === 'KERAS' || cat === 'PREKURSOR' || cat === 'OOT') && !gol.includes(cat)) return false;
          if (katNeed !== 'SEMUA' && itemKat !== katNeed) return false;
          return true;
        }).slice();

        items.sort((a, b) => {
          if (sortMode === 'TERMURAH') return Number(a.harga_umum || 0) - Number(b.harga_umum || 0);
          if (sortMode === 'TERMAHAL') return Number(b.harga_umum || 0) - Number(a.harga_umum || 0);
          if (sortMode === 'STOK_TERBANYAK') return Number(b.stok_tersedia || 0) - Number(a.stok_tersedia || 0);
          if (sortMode === 'NAMA_AZ') return String(a.nama_dagang || '').localeCompare(String(b.nama_dagang || ''));
          const avA = Number(a.stok_tersedia || 0) > 0 ? 1 : 0;
          const avB = Number(b.stok_tersedia || 0) > 0 ? 1 : 0;
          if (avA !== avB) return avB - avA;
          return String(a.nama_dagang || '').localeCompare(String(b.nama_dagang || ''));
        });

        const cntEl = document.getElementById('pubKatCountLabel');
        if (cntEl) cntEl.textContent = items.length + ' produk ditemukan';
        const g = document.getElementById('pubKatGrid');
        if (!g) return;
        const ap = global._pubApotekMeta || {};
        const cartMap = {};
        global._pubCart.forEach((c, idx) => { cartMap[c.id_obat] = { qty: c.qty, idx }; });

        g.innerHTML = items.length ? items.map((o) => {
          const askWa = (ap.wa_admin && S().buildWaUrl) ? S().buildWaUrl(ap.wa_admin, `Halo Apoteker ${ap.nama || usahaNama}, saya mau tanya ketersediaan / dosis obat: ${o.nama_dagang} (${o.zat_aktif}).`) : '';
          const stok = Number(o.stok_tersedia || 0);
          const gol = String(o.golongan_bpom || 'BEBAS').toUpperCase();
          const butuhResep = Boolean(o.butuh_resep || ['KERAS', 'PREKURSOR', 'OOT', 'PSIKOTROPIKA', 'NARKOTIKA'].includes(gol));
          const katLbl = o.kategori || classifyKat(o);
          const inCart = cartMap[o.id_obat];
          const stokCls = stok > 10 ? 'text-emerald-700 dark:text-emerald-400' : (stok > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-red-700 dark:text-red-400');
          const stokTxt = stok > 10 ? `Stok Tersedia (${stok})` : (stok > 0 ? `Sisa Terbatas (${stok})` : 'Stok Kosong (Tanya Restok)');
          return `
          <div class="ons-product-card flex flex-col justify-between gap-2.5">
            <div>
              <div class="flex justify-between gap-2 items-start">
                <button type="button" onclick="window.openPublicProductModal('${S().escJs(o.id_obat)}')" class="font-bold text-sm leading-snug text-left hover:text-blue-600 transition-colors">${S().esc(o.nama_dagang)}</button>
                ${S().bpomBadge(o.golongan_bpom)}
              </div>
              <div class="text-xs mt-1" style="color:var(--ons-text-soft)">${S().esc(o.zat_aktif)} &bull; ${S().esc(o.bentuk_sediaan)} ${o.kekuatan ? ('(' + S().esc(o.kekuatan) + ')') : ''}</div>
              <div class="flex flex-wrap items-center gap-1.5 mt-1.5">
                <span class="px-2 py-0.5 rounded-md text-xs font-semibold" style="background:var(--ons-bg-subtle);color:var(--ons-text-soft)">${S().esc(katLbl)}</span>
                ${butuhResep ? '<span class="px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">Wajib Resep Dokter (APJ)</span>' : ''}
              </div>
            </div>
            <div class="flex items-center justify-between pt-2 border-t gap-2" style="border-color:var(--ons-border)">
              <div>
                <div class="font-mono-num font-extrabold text-sm text-blue-700 dark:text-sky-400">${S().rp(o.harga_umum)} <span class="text-xs font-normal">/ ${S().esc(o.satuan_dasar)}</span></div>
                <div class="text-xs font-semibold ${stokCls}">${stokTxt}</div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" onclick="window.openPublicProductModal('${S().escJs(o.id_obat)}')" class="ons-btn ons-btn-ghost text-xs py-1.5 px-2" title="Lihat Detail Obat &amp; Aturan Aman">Detail</button>
                ${stok <= 0
                  ? (askWa ? `<a target="_blank" rel="noopener" href="${S().esc(askWa)}" class="ons-btn ons-btn-emerald text-xs py-1.5 px-2.5">Tanya Restok</a>` : `<span class="ons-btn ons-btn-ghost text-xs py-1.5 px-2.5 opacity-60 cursor-not-allowed">Stok Habis</span>`)
                  : (inCart
                    ? `<div class="flex items-center gap-1 rounded-lg border px-1 py-0.5" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
                        <button type="button" onclick="window.stepPublicCartQty(${inCart.idx}, -1)" class="ons-btn ons-btn-ghost text-xs px-2 py-0.5 min-h-0 h-7">-</button>
                        <span class="font-mono-num font-bold text-xs px-1">${inCart.qty}</span>
                        <button type="button" onclick="window.stepPublicCartQty(${inCart.idx}, 1)" class="ons-btn ons-btn-primary text-xs px-2 py-0.5 min-h-0 h-7">+</button>
                      </div>`
                    : `<button type="button" onclick="window.addToPublicCart('${S().escJs(o.id_obat)}')" class="ons-btn ons-btn-primary text-xs py-1.5 px-3">+ Keranjang</button>`)}
              </div>
            </div>
          </div>`;
        }).join('') : `<div class="col-span-1 sm:col-span-2 ons-card p-8 text-center space-y-2">
          <div class="font-bold text-sm">Produk tidak ditemukan pada filter ini</div>
          <p class="text-xs" style="color:var(--ons-text-soft)">Coba kata kunci lain atau tanyakan ketersediaan langsung ke Apoteker kami via WhatsApp.</p>
          <div class="flex justify-center gap-2 pt-1">
            <button type="button" onclick="window.setPublicCatalogFilter('SEMUA');window.setPublicCategoryPill('SEMUA');window.clearPublicSearch();" class="ons-btn ons-btn-ghost text-xs">Reset Filter</button>
            ${(ap.wa_admin && S().buildWaUrl) ? `<a target="_blank" rel="noopener" href="${S().esc(S().buildWaUrl(ap.wa_admin, `Halo Apoteker ${ap.nama || usahaNama}, saya ingin konsultasi keluhan & ketersediaan obat.`))}" class="ons-btn ons-btn-emerald text-xs">Tanya Apoteker (WA)</a>` : (waConsultInit ? `<a target="_blank" rel="noopener" href="${S().esc(waConsultInit)}" class="ons-btn ons-btn-emerald text-xs">Tanya Apoteker (WA)</a>` : '')}
          </div>
        </div>`;
      };

      global.openPublicProductModal = (idObat) => {
        const ob = global._pubCatalogItems.find((x) => x.id_obat === idObat);
        if (!ob) return;
        const ap = global._pubApotekMeta || {};
        const askWa = (ap.wa_admin && S().buildWaUrl) ? S().buildWaUrl(ap.wa_admin, `Halo Apoteker ${ap.nama || usahaNama}, saya ingin tanya dosis/aturan pakai obat: ${ob.nama_dagang} (${ob.zat_aktif}).`) : '';
        const gol = String(ob.golongan_bpom || 'BEBAS').toUpperCase();
        const butuhResep = Boolean(ob.butuh_resep || ['KERAS', 'PREKURSOR', 'OOT', 'PSIKOTROPIKA', 'NARKOTIKA'].includes(gol));
        const bpomExplain = gol.includes('BEBAS') && !gol.includes('TERBATAS')
          ? 'Lingkaran Hijau (Obat Bebas): Dapat dibeli bebas sesuai aturan pakai pada kemasan.'
          : (gol.includes('TERBATAS')
            ? 'Lingkaran Biru (Bebas Terbatas): Perhatikan tanda peringatan pada kemasan dan dosis maksimal.'
            : 'Lingkaran Merah (Obat Keras/Resep): Penyerahan WAJIB disertai resep dokter dan verifikasi Apoteker (APJ).');
        const stok = Number(ob.stok_tersedia || 0);
        const existing = global._pubCart.find((c) => c.id_obat === ob.id_obat);
        S().openModal(`
          <div class="p-5 sm:p-6 space-y-3 text-xs">
            <div class="flex items-start justify-between gap-2 pb-2 border-b" style="border-color:var(--ons-border)">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="font-extrabold text-base">${S().esc(ob.nama_dagang)}</h3>
                  ${S().bpomBadge(ob.golongan_bpom)}
                </div>
                <div class="mt-0.5" style="color:var(--ons-text-soft)">${S().esc(ob.zat_aktif || '-')} &bull; ${S().esc(ob.bentuk_sediaan || 'Unit')} ${ob.kekuatan ? ('(' + S().esc(ob.kekuatan) + ')') : ''}</div>
              </div>
              <button type="button" onclick="window.ONSStore.closeModal()" aria-label="Tutup Detail Obat" class="text-xl leading-none px-1.5 opacity-70 hover:opacity-100">&times;</button>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div class="p-2.5 rounded-xl border" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
                <div style="color:var(--ons-text-soft)">Harga Publik</div>
                <div class="font-mono-num font-extrabold text-base text-blue-700 dark:text-sky-400">${S().rp(ob.harga_umum)} <span class="text-xs font-normal">/ ${S().esc(ob.satuan_dasar)}</span></div>
                ${ob.harga_strip > 0 ? `<div class="text-xs" style="color:var(--ons-text-soft)">Per Strip${ob.isi_per_strip ? (' (' + ob.isi_per_strip + ' ' + S().esc(ob.satuan_dasar) + ')') : ''}: ${S().rp(ob.harga_strip)}</div>` : ''}
              </div>
              <div class="p-2.5 rounded-xl border" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
                <div style="color:var(--ons-text-soft)">Ketersediaan Stok</div>
                <div class="font-mono-num font-extrabold text-base ${stok > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}">${stok > 0 ? (stok + ' ' + S().esc(ob.satuan_dasar)) : 'Kosong'}</div>
                <div class="text-xs" style="color:var(--ons-text-soft)">Kategori: ${S().esc(ob.kategori || classifyKat(ob))}</div>
              </div>
            </div>
            <div class="p-3 rounded-xl border space-y-1 ${butuhResep ? 'border-amber-500/40 bg-amber-500/10' : ''}" style="${butuhResep ? '' : 'background:var(--ons-bg-subtle);border-color:var(--ons-border)'}">
              <div class="font-bold">Klasifikasi Keamanan BPOM</div>
              <p>${S().esc(bpomExplain)}</p>
            </div>
            <div class="p-3 rounded-xl border space-y-1" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
              <div class="font-bold">Cara Penyimpanan &amp; Keamanan</div>
              <p style="color:var(--ons-text-soft)">Simpan di tempat sejuk &amp; kering (&lt;25&deg;C), jauh dari sinar matahari langsung dan jangkauan anak-anak. Jaminan 100% asli berizin BPOM.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2 pt-1">
              ${stok > 0
                ? `<button type="button" onclick="window.addToPublicCart('${S().escJs(ob.id_obat)}');window.ONSStore.closeModal();" class="ons-btn ons-btn-primary flex-1 py-2.5 font-bold">${existing ? ('Tambah Lagi (' + existing.qty + ' di keranjang)') : '+ Tambah ke Keranjang'}</button>`
                : (askWa ? `<a target="_blank" rel="noopener" href="${S().esc(askWa)}" class="ons-btn ons-btn-emerald flex-1 py-2.5 font-bold text-center">Tanya Jadwal Restok via WA</a>` : `<span class="ons-btn ons-btn-ghost flex-1 py-2.5 font-semibold text-center opacity-60 cursor-not-allowed">Stok Kosong (WA Belum Diatur)</span>`)}
              ${askWa ? `<a target="_blank" rel="noopener" href="${S().esc(askWa)}" class="ons-btn ons-btn-ghost py-2.5 font-semibold">Tanya Apoteker</a>` : ''}
            </div>
          </div>`, { mode: 'spotlight', maxWidth: '540px' });
      };

      global.addToPublicCart = (idObat) => {
        const ob = global._pubCatalogItems.find((x) => x.id_obat === idObat);
        if (!ob) return;
        const maxStok = Number(ob.stok_tersedia || 0);
        if (maxStok <= 0) {
          global.toast('Stok ' + ob.nama_dagang + ' sedang habis. Hubungi Apoteker via WA untuk cek restok.', 'warn');
          return;
        }
        const ex = global._pubCart.find((c) => c.id_obat === idObat);
        if (ex) {
          if (ex.qty >= maxStok) {
            global.toast(`Maksimal stok tersedia saat ini: ${maxStok} ${ob.satuan_dasar}.`, 'warn');
            return;
          }
          ex.qty++;
        } else {
          global._pubCart.push({
            id_obat: ob.id_obat,
            nama: ob.nama_dagang,
            satuan: ob.satuan_dasar,
            golongan_bpom: String(ob.golongan_bpom || 'BEBAS').toUpperCase(),
            butuh_resep: Boolean(ob.butuh_resep),
            harga: Number(ob.harga_umum || 0),
            qty: 1
          });
        }
        global.renderPublicCartUi();
      };

      global.stepPublicCartQty = (idx, delta) => {
        const c = global._pubCart[idx];
        if (!c) return;
        const ob = global._pubCatalogItems.find((x) => x.id_obat === c.id_obat);
        const maxStok = ob ? Number(ob.stok_tersedia || 0) : 9999;
        const nextQty = c.qty + delta;
        if (delta > 0 && ob && nextQty > maxStok) {
          global.toast(`Stok tersedia untuk ${c.nama} maksimal ${maxStok} ${c.satuan}.`, 'warn');
          return;
        }
        c.qty = nextQty;
        if (c.qty <= 0) global._pubCart.splice(idx, 1);
        global.renderPublicCartUi();
      };

      global.clearPublicCart = () => {
        global._pubCart = [];
        global.renderPublicCartUi();
      };

      global.renderPublicCartUi = () => {
        safeSetLs(pubCartStorageKey, global._pubCart);
        const list = document.getElementById('pubCartList');
        const subEl = document.getElementById('pubCartSub');
        const ongEl = document.getElementById('pubCartOngkir');
        const totEl = document.getElementById('pubCartTotal');
        const cntEl = document.getElementById('pubCartCountBadge');
        const clearBtn = document.getElementById('pubCartClearBtn');
        const rxWarn = document.getElementById('pubCartResepWarning');
        const mobBar = document.getElementById('pubMobileCartBar');
        const mobMeta = document.getElementById('pubMobileCartMeta');
        const mobTot = document.getElementById('pubMobileCartTotal');

        const subTotal = global._pubCart.reduce((s, c) => s + Number(c.harga || 0) * Number(c.qty || 0), 0);
        const estTotal = subTotal;
        const itemCount = global._pubCart.reduce((s, c) => s + Number(c.qty || 0), 0);

        if (cntEl) cntEl.textContent = itemCount + ' Item';
        if (clearBtn) clearBtn.classList.toggle('hidden', global._pubCart.length === 0);

        const rxItems = global._pubCart.filter((c) => c.butuh_resep || ['KERAS', 'PREKURSOR', 'OOT', 'PSIKOTROPIKA', 'NARKOTIKA'].includes(String(c.golongan_bpom || '').toUpperCase()));
        if (rxWarn) {
          if (rxItems.length) {
            rxWarn.classList.remove('hidden');
            rxWarn.innerHTML = `<div class="font-bold">&#9888; Keranjang Memuat Obat Resep (${rxItems.length} item)</div>
              <div>Siapkan foto resep dokter (${rxItems.map((x) => S().esc(x.nama)).join(', ')}) untuk dikirim saat konfirmasi WhatsApp ke Apoteker (APJ).</div>`;
          } else {
            rxWarn.classList.add('hidden');
            rxWarn.innerHTML = '';
          }
        }

        if (list) {
          list.innerHTML = global._pubCart.length ? global._pubCart.map((c, idx) => `
            <div class="flex justify-between items-center gap-1.5 p-1.5 rounded bg-slate-500/5">
              <div class="min-w-0 flex-1">
                <div class="truncate font-semibold">${S().esc(c.nama)}</div>
                <div class="text-[10px] font-mono-num" style="color:var(--ons-text-soft)">${S().rp(c.harga)} &times; ${c.qty} = ${S().rp(c.harga * c.qty)}</div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" onclick="window.stepPublicCartQty(${idx}, -1)" class="ons-btn ons-btn-ghost text-xs px-2 py-0.5 min-h-0 h-7">-</button>
                <span class="font-mono-num font-bold w-5 text-center">${c.qty}</span>
                <button type="button" onclick="window.stepPublicCartQty(${idx}, 1)" class="ons-btn ons-btn-ghost text-xs px-2 py-0.5 min-h-0 h-7">+</button>
                <button type="button" onclick="window.stepPublicCartQty(${idx}, -9999)" title="Hapus Item" aria-label="Hapus Item" class="text-xs px-1.5 text-red-500 font-bold">&times;</button>
              </div>
            </div>`).join('') : 'Keranjang masih kosong. Klik "+ Keranjang" pada produk obat.';
        }
        if (subEl) subEl.textContent = S().rp(subTotal);
        if (ongEl) ongEl.textContent = 'Rp 0';
        if (totEl) totEl.textContent = S().rp(estTotal);

        if (mobBar) mobBar.classList.toggle('hidden', global._pubCart.length === 0);
        if (mobMeta) mobMeta.textContent = `${itemCount} Item di Keranjang (Ambil di Apotek)`;
        if (mobTot) mobTot.textContent = S().rp(estTotal);

        // Sinkronkan stepper inline di kartu grid bila sudah dirender
        if (global._pubCatalogItems && global._pubCatalogItems.length && document.getElementById('pubKatGrid')) {
          global.renderPublicCatalogGrid((document.getElementById('pubKatSearch') || {}).value || '');
        }
      };

      global.openPublicTrackModal = (prefillOrder, prefillWa) => {
        const recs = safeGetLs('ons_pub_recent_orders_v1', []);
        const cust = safeGetLs('ons_pub_customer_v1', { wa: '' });
        const defOrd = prefillOrder || (recs[0] && recs[0].no_order) || '';
        const defWa = prefillWa || (recs[0] && recs[0].no_wa) || cust.wa || '';
        S().openModal(`
          <div class="p-5 sm:p-6 space-y-3 text-xs">
            <div class="flex items-center justify-between gap-2 pb-2 border-b" style="border-color:var(--ons-border)">
              <h3 class="font-extrabold text-base">Lacak Status Pesanan E-Apotek</h3>
              <button type="button" onclick="window.ONSStore.closeModal()" aria-label="Tutup Lacak Pesanan" class="text-xl leading-none px-1.5 opacity-70 hover:opacity-100">&times;</button>
            </div>
            <p style="color:var(--ons-text-soft)">Masukkan <b>Nomor Order</b> dan <b>Nomor WhatsApp lengkap</b> pemesan untuk melihat progres penyiapan obat oleh Apoteker.</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input id="pubTrkNoInp" class="ons-input font-mono-num uppercase" value="${S().esc(defOrd)}" placeholder="Contoh: WEB-20261112-A1B2"/>
              <input id="pubTrkWaInp" type="tel" class="ons-input font-mono-num" value="${S().esc(defWa)}" placeholder="Nomor WA lengkap (08xxx)"/>
            </div>
            <button type="button" onclick="window.runPublicTrackOrder()" class="ons-btn ons-btn-primary w-full py-2 font-bold">Cek Status Pesanan</button>
            <div id="pubTrackResultBox" class="space-y-2"></div>
          </div>`, { mode: 'spotlight', maxWidth: '540px' });
        if (defOrd && defWa) global.runPublicTrackOrder();
      };

      global.runPublicTrackOrder = async () => {
        const noOrd = (document.getElementById('pubTrkNoInp')?.value || '').trim();
        const wa = (document.getElementById('pubTrkWaInp')?.value || '').trim();
        const box = document.getElementById('pubTrackResultBox');
        if (!box) return;
        const recs = safeGetLs('ons_pub_recent_orders_v1', []);
        const savedRec = recs.find((r) => r && String(r.no_order || '').toUpperCase() === noOrd.toUpperCase());
        const trackTok = (savedRec && savedRec.track_token) || '';
        if (!noOrd || (!trackTok && wa.replace(/[^0-9]/g, '').length < 9)) {
          box.innerHTML = `<div class="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300">Mohon isi Nomor Order dan Nomor WhatsApp lengkap pemesan (minimal 9 digit).</div>`;
          return;
        }
        box.innerHTML = `<div class="p-3 rounded-xl border text-center" style="border-color:var(--ons-border)">Memeriksa status pesanan <b>${S().esc(noOrd)}</b>...</div>`;
        const ap = global._pubApotekMeta || {};
        const pubTrackCab = ap.cabang || pubCabang || 'ONS-01';
        try {
          const res = await API().callApi('public.trackOrder', { no_order: noOrd, no_wa: wa, track_token: trackTok, cabang_id: pubTrackCab }, { token: '', cabang_id: pubTrackCab });
          const o = res && res.order;
          if (!o) throw new Error('Data pesanan tidak tersedia.');
          const { stOrder, meta: stMeta, steps, curIdx } = _getOmniTrackProgress(o);
          const askStatusWa = (ap.wa_admin && S().buildWaUrl) ? S().buildWaUrl(ap.wa_admin, `Halo Apoteker ${ap.nama || usahaNama}, saya ingin menanyakan progres pesanan *${o.no_order}*.`) : '';
          box.innerHTML = `
            <div class="p-3.5 rounded-xl border space-y-3" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <div class="font-mono-num font-extrabold text-sm">${S().esc(o.no_order)}</div>
                  <div class="text-[11px]" style="color:var(--ons-text-soft)">Pemesan: ${S().esc(o.nama_masked || '-')} &bull; ${S().esc(o.kurir || '-')}</div>
                </div>
                <span class="badge-bpom ${stMeta.badge}">${S().esc(stMeta.label)}</span>
              </div>
              ${stOrder === 'BATAL' ? `<div class="p-2 rounded-lg bg-red-500/10 text-red-600 font-semibold">Pesanan ini berstatus dibatalkan. Silakan hubungi apoteker via WA untuk informasi lanjut.</div>` : `
              <div class="grid ${steps.length === 5 ? 'grid-cols-5' : 'grid-cols-4'} gap-1 text-center text-[10px]">
                ${steps.map((sp, i) => `<div class="p-1.5 rounded-lg border ${i <= curIdx ? 'border-emerald-500 bg-emerald-500/15 font-bold text-emerald-700 dark:text-emerald-300' : 'opacity-50'}" style="${i <= curIdx ? '' : 'border-color:var(--ons-border)'}">${S().esc((_OMNI_TRACK_META[sp] && _OMNI_TRACK_META[sp].label) || sp)}</div>`).join('')}
              </div>`}
              ${Array.isArray(o.items_preview) && o.items_preview.length ? `<div class="space-y-0.5 text-[11px] border-t pt-2" style="border-color:var(--ons-border)">
                <div class="font-bold">Ringkasan Item (${o.item_count} qty):</div>
                ${o.items_preview.map((it) => `<div>&bull; ${S().esc(it.nama)} (${it.qty} ${S().esc(it.satuan || '')})</div>`).join('')}
              </div>` : ''}
              <div class="flex items-center justify-between pt-2 border-t font-bold" style="border-color:var(--ons-border)">
                <span>Total Estimasi</span>
                <span class="font-mono-num text-blue-600">${S().rp(o.total_estimasi || 0)}</span>
              </div>
              <div class="flex flex-wrap gap-2">
                ${o.no_invoice_pos ? `<a href="./index.html?nota=${encodeURIComponent(o.no_invoice_pos)}&sig=${encodeURIComponent(o.struk_sig || '')}&tot=${Number(o.total_estimasi || 0)}" class="ons-btn ons-btn-primary flex-1 text-center py-2 font-bold">Lihat Nota Digital</a>` : ''}
                ${askStatusWa ? `<a target="_blank" rel="noopener" href="${S().esc(askStatusWa)}" class="ons-btn ons-btn-emerald flex-1 text-center py-2 font-bold">Tanya Status via WA</a>` : ''}
              </div>
            </div>`;
        } catch (err) {
          const askStatusWa = (ap.wa_admin && S().buildWaUrl) ? S().buildWaUrl(ap.wa_admin, `Halo Apoteker ${ap.nama || usahaNama}, saya ingin cek status pesanan *${noOrd}*.`) : '';
          box.innerHTML = `<div class="p-3 rounded-xl border border-red-500/40 bg-red-500/10 space-y-2">
            <div class="font-semibold text-red-600">${S().esc(err.message)}</div>
            ${askStatusWa ? `<a target="_blank" rel="noopener" href="${S().esc(askStatusWa)}" class="ons-btn ons-btn-emerald w-full text-center py-2 font-bold">Cek Manual ke WhatsApp Apoteker</a>` : `<div class="text-[11px] opacity-75">Nomor WhatsApp apotek belum dikonfigurasi.</div>`}
          </div>`;
        }
      };

      let _pubOrderSubmitting = false;
      global.submitPublicStoreOrder = async () => {
        if (_pubOrderSubmitting) return;
        const nama = (document.getElementById('pubNama')?.value || '').trim();
        const wa = (document.getElementById('pubWa')?.value || '').trim();
        const catatanRaw = (document.getElementById('pubCatatan')?.value || '').trim();
        if (!nama || !wa) { global.toast('Nama & nomor WhatsApp wajib diisi.', 'warn'); return; }
        if (!global._pubCart.length) { global.toast('Pilih minimal 1 obat ke keranjang terlebih dahulu.', 'warn'); return; }
        const cartSnapshot = global._pubCart.slice();
        const totalEst = cartSnapshot.reduce((s, c) => s + Number(c.harga || 0) * Number(c.qty || 0), 0);
        const ongkir = 0;
        const ap = global._pubApotekMeta || {};
        const btn = document.getElementById('pubSubmitOrderBtn');
        const prevBtnHtml = btn ? btn.innerHTML : '';
        _pubOrderSubmitting = true;
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Mengirim Pesanan...';
        }
        try {
          const res = await API().callApi('public.submitOrder', {
            cabang_id: ap.cabang || pubCabang || 'ONS-01',
            nama_pelanggan: nama,
            no_wa: wa,
            alamat: 'Ambil di Apotek',
            catatan: catatanRaw,
            total_estimasi: totalEst,
            ongkir: 0,
            items_json: JSON.stringify(cartSnapshot)
          }, { isWrite: true, token: '' });
          const finalTotal = Number((res.item && res.item.total_estimasi) || totalEst);
          safeSetLs('ons_pub_customer_v1', { nama, wa });
          const recs = safeGetLs('ons_pub_recent_orders_v1', []).filter((r) => r.no_order !== res.no_order);
          recs.unshift({ no_order: res.no_order, no_wa: wa, track_token: res.track_token || '', tanggal: (S().witaIsoNow ? S().witaIsoNow() : new Date().toISOString()), total: finalTotal });
          safeSetLs('ons_pub_recent_orders_v1', recs.slice(0, 5));

          const hasRx = Boolean(res.has_resep || cartSnapshot.some((c) => c.butuh_resep || ['KERAS', 'PREKURSOR', 'OOT', 'PSIKOTROPIKA', 'NARKOTIKA'].includes(String(c.golongan_bpom || '').toUpperCase())));
          const waSummary = [
            `*PESANAN E-APOTEK ${(ap.nama || usahaNama).toUpperCase()}*`,
            `No. Order : *${res.no_order}*`,
            `Nama      : ${nama}`,
            `No. WA    : ${wa}`,
            `Metode    : Ambil Langsung di Apotek (Pick Up)`,
            '--------------------------------',
            ...cartSnapshot.map((it, i) => `${i + 1}. ${it.nama} (${it.qty} ${it.satuan}) = ${S().rp(it.harga * it.qty)}`),
            '--------------------------------',
            `*Total Tagihan : ${S().rp(finalTotal)}*`,
            hasRx ? '_*Pesanan memuat Obat Keras: mohon verifikasi foto resep dokter bersama Apoteker._' : '',
            catatanRaw ? `Catatan: ${catatanRaw}` : ''
          ].filter(Boolean).join('\n');
          const waOrderNum = ap.wa_admin || prof.wa_usaha || '';
          const waOrderUrl = (waOrderNum && S().buildWaUrl) ? S().buildWaUrl(waOrderNum, waSummary) : '';
          const box = document.getElementById('pubOrderSuccessBox');
          if (box) {
            box.classList.remove('hidden');
            box.innerHTML = `<div class="font-bold text-emerald-700 dark:text-emerald-300">Order ${S().esc(res.no_order)} Diterima</div>
              <div>Tim Farmasi ${S().esc(ap.nama || usahaNama)} siap menyiapkan obat untuk diambil di apotek. Total: <b>${S().rp(finalTotal)}</b></div>
              ${hasRx ? '<div class="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">Mohon lampirkan foto resep dokter di chat WhatsApp untuk verifikasi APJ.</div>' : ''}
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                ${waOrderUrl ? `<a target="_blank" rel="noopener" href="${S().esc(waOrderUrl)}" class="ons-btn ons-btn-emerald py-2 font-bold text-center">Kirim Rincian ke WhatsApp Apotek (Gratis)</a>` : `<span class="ons-btn ons-btn-ghost py-2 text-center opacity-70 cursor-not-allowed">WA Apotek Belum Diatur</span>`}
                <button type="button" onclick="window.openPublicTrackModal('${S().escJs(res.no_order)}','${S().escJs(wa)}')" class="ons-btn ons-btn-ghost py-2 font-bold">Lacak Status Pesanan</button>
              </div>`;
          }
          global._pubCart = [];
          global.renderPublicCartUi();
          renderRecentOrdersBox();
        } catch (e) { global.toast(e.message, 'err'); }
        finally {
          _pubOrderSubmitting = false;
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = prevBtnHtml;
          }
        }
      };

      renderRecentOrdersBox();
      global.renderPublicCartUi();

      API().callApi('public.catalog', { cabang_id: pubCabang }, { token: '' }).then((res) => {
        global._pubCatalogItems = (res && res.items) || [];
        if (res && Array.isArray(res.items)) {
          const catalogById = new Map();
          global._pubCatalogItems.forEach((ob) => {
            if (ob && ob.id_obat !== undefined && ob.id_obat !== null && String(ob.id_obat).trim()) {
              catalogById.set(String(ob.id_obat).trim(), ob);
            }
          });
          const reconciledCart = [];
          let cartChanged = false;
          global._pubCart.forEach((c) => {
            if (!c || !c.id_obat) { cartChanged = true; return; }
            const ob = catalogById.get(String(c.id_obat).trim());
            const maxStok = ob ? Math.floor(Number(ob.stok_tersedia || 0)) : 0;
            if (!ob || maxStok < 1) {
              cartChanged = true;
              return;
            }
            const nextQty = Math.min(c.qty, maxStok);
            const nextHarga = Number(ob.harga_umum || 0);
            const nextNama = ob.nama_dagang || c.nama || '';
            const nextSat = ob.satuan_dasar || c.satuan || '';
            const nextGol = String(ob.golongan_bpom || c.golongan_bpom || 'BEBAS').toUpperCase();
            const nextRx = Boolean(ob.butuh_resep);
            if (nextQty !== c.qty || nextHarga !== c.harga || nextNama !== c.nama || nextSat !== c.satuan || nextGol !== c.golongan_bpom || nextRx !== Boolean(c.butuh_resep)) {
              cartChanged = true;
            }
            reconciledCart.push(Object.assign({}, c, {
              id_obat: ob.id_obat,
              nama: nextNama,
              satuan: nextSat,
              golongan_bpom: nextGol,
              butuh_resep: nextRx,
              harga: nextHarga,
              qty: nextQty
            }));
          });
          if (cartChanged) {
            global._pubCart = reconciledCart;
            global.renderPublicCartUi();
            if (typeof global.toast === 'function') global.toast('Keranjang diperbarui sesuai stok & harga terbaru.', 'warn');
          }
        }
        if (res && res.apotek) {
          const ap = res.apotek;
          global._pubApotekMeta = Object.assign({ cabang: pubCabang }, global._pubApotekMeta, ap);
          const logoEl = document.getElementById('pubKatLogo');
          const titleEl = document.getElementById('pubKatTitle');
          const subEl = document.getElementById('pubKatSub');
          const apjEl = document.getElementById('pubKatApjLine');
          const hrsEl = document.getElementById('pubKatHoursLine');
          const openEl = document.getElementById('pubKatOpenBadge');
          const waTopEl = document.getElementById('pubKatConsultWa');
          const waRxEl = document.getElementById('pubKatResepWaCta');
          if (logoEl && ap.logo_usaha_url) {
            const normLogo = S().normalizeMediaUrl ? S().normalizeMediaUrl(ap.logo_usaha_url) : ap.logo_usaha_url;
            const safeLogo = S().safeUrl ? S().safeUrl(normLogo) : '';
            if (safeLogo) logoEl.src = safeLogo;
          }
          if (titleEl && ap.nama) titleEl.textContent = 'E-Apotek Publik ' + String(ap.nama).replace(/^Apotek\s+/i, '');
          if (subEl && ap.alamat) subEl.textContent = ap.alamat + (ap.no_sia ? ' • SIA: ' + ap.no_sia : '');
          if (apjEl && ap.nama_pemilik) apjEl.textContent = 'Layanan Farmasi Digital • ' + ap.nama_pemilik;
          if (hrsEl) hrsEl.textContent = (ap.sipa_pemilik ? ('SIPA: ' + ap.sipa_pemilik + ' • ') : '') + (ap.jam_operasional || 'Buka Setiap Hari');
          if (openEl) {
            const liveOpen = isApotekOpenNow(ap.jam_operasional || '07.00 - 22.00');
            openEl.className = 'badge-bpom ' + (liveOpen ? 'bpom-bebas' : 'bpom-terbatas');
            openEl.innerHTML = liveOpen ? 'BUKA &bull; ONLINE OPEN' : 'PRE-ORDER WA';
          }
          if (waTopEl && S().buildWaUrl) {
            if (ap.wa_admin) {
              waTopEl.href = S().buildWaUrl(ap.wa_admin, `Halo Apoteker ${ap.nama || usahaNama}, saya ingin konsultasi keluhan & ketersediaan obat.`);
              waTopEl.removeAttribute('aria-disabled');
              waTopEl.classList.remove('hidden');
            } else {
              waTopEl.removeAttribute('href');
              waTopEl.setAttribute('aria-disabled', 'true');
              waTopEl.classList.add('hidden');
            }
          }
          if (waRxEl && S().buildWaUrl) {
            if (ap.wa_admin) {
              waRxEl.href = S().buildWaUrl(ap.wa_admin, `Halo Apoteker ${ap.nama || usahaNama}, saya ingin menebus resep dokter. Berikut saya lampirkan foto resepnya:`);
              waRxEl.removeAttribute('aria-disabled');
              waRxEl.classList.remove('hidden');
            } else {
              waRxEl.removeAttribute('href');
              waRxEl.setAttribute('aria-disabled', 'true');
              waRxEl.classList.add('hidden');
            }
          }
        }
        renderCategoryPills();
        global.renderPublicCatalogGrid((document.getElementById('pubKatSearch') || {}).value || '');
      }).catch((err) => {
        const g = document.getElementById('pubKatGrid');
        if (g) g.innerHTML = `<div class="ons-card p-4 text-red-600">${S().esc(err.message)}</div>`;
      });

      return true;
    }

    const qTrackOrd = search.get('track') || (search.get('page') === 'track' ? (search.get('order') || search.get('no_order') || '') : '');
    const qTrackWa = search.get('wa') || search.get('no_wa') || '';
    const qTrackTok = search.get('token') || search.get('track_token') || '';
    if (search.get('track') !== null || search.get('page') === 'track') {
      const logoNorm = S().normalizeMediaUrl ? S().normalizeMediaUrl(usahaLogo) : usahaLogo;
      const safePubLogo = (S().safeUrl && S().safeUrl(logoNorm)) || './icons/ons-farma-app-icon.png';
      root.innerHTML = `<div class="min-h-screen flex items-center justify-center p-4" style="background:linear-gradient(135deg,#09202A,#0F172A);">
        <div class="ons-card max-w-lg w-full p-6 space-y-4 text-xs">
          <div class="flex items-center gap-3 pb-3 border-b" style="border-color:var(--ons-border)">
            <img src="${S().esc(safePubLogo)}" alt="${S().esc(usahaNama)}" class="w-12 h-12 rounded-xl shadow object-cover bg-white"/>
            <div>
              <h1 class="text-base sm:text-lg font-extrabold">Lacak Status Pesanan E-Apotek</h1>
              <p class="text-[11px]" style="color:var(--ons-text-soft)">${S().esc(usahaNama)}${prof.no_sia ? ' &bull; ' + S().esc(prof.no_sia) : ''}</p>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input id="pubTrkPageNo" class="ons-input font-mono-num uppercase" value="${S().esc(qTrackOrd)}" placeholder="No. Order (Cth: WEB-...)"/>
            <input id="pubTrkPageWa" type="tel" class="ons-input font-mono-num" value="${S().esc(qTrackWa)}" placeholder="Nomor WA Pemesan"/>
          </div>
          <button type="button" id="pubTrkPageBtn" onclick="window.runStandaloneTrackPage && window.runStandaloneTrackPage()" class="ons-btn ons-btn-primary w-full py-2 font-bold">Cek Status Pesanan</button>
          <div id="pubTrkPageResult" class="space-y-2"></div>
          <div class="flex gap-2 pt-2 border-t" style="border-color:var(--ons-border)">
            <a href="./index.html?katalog=1" class="ons-btn ons-btn-ghost flex-1 text-center">Buka E-Katalog</a>
            <a href="./index.html" class="ons-btn ons-btn-ghost flex-1 text-center">Portal Kasir</a>
          </div>
        </div>
      </div>`;
      global.runStandaloneTrackPage = async () => {
        const noOrd = (document.getElementById('pubTrkPageNo')?.value || '').trim();
        const wa = (document.getElementById('pubTrkPageWa')?.value || '').trim();
        const box = document.getElementById('pubTrkPageResult');
        if (!box) return;
        const trackTokForOrd = (qTrackTok && noOrd.toUpperCase() === qTrackOrd.toUpperCase()) ? qTrackTok : '';
        if (!noOrd || (!trackTokForOrd && wa.replace(/[^0-9]/g, '').length < 9)) {
          box.innerHTML = '<div class="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300">Masukkan Nomor Order dan Nomor WhatsApp lengkap (minimal 9 digit).</div>';
          return;
        }
        box.innerHTML = `<div class="p-3 rounded-xl border text-center" style="border-color:var(--ons-border)">Memeriksa status <b>${S().esc(noOrd)}</b>...</div>`;
        try {
          const res = await API().callApi('public.trackOrder', { no_order: noOrd, no_wa: wa, track_token: trackTokForOrd, cabang_id: search.get('cabang') || 'ALL' }, { token: '' });
          const o = res && res.order;
          if (!o) throw new Error('Data pesanan tidak ditemukan.');
          const { stOrder, meta: stMeta, steps, curIdx } = _getOmniTrackProgress(o);
          box.innerHTML = `<div class="p-3.5 rounded-xl border space-y-2.5" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
            <div class="flex items-center justify-between gap-2">
              <div class="font-mono-num font-extrabold text-sm">${S().esc(o.no_order)}</div>
              <span class="badge-bpom ${stMeta.badge}">${S().esc(stMeta.label)}</span>
            </div>
            <div style="color:var(--ons-text-soft)">Pemesan: ${S().esc(o.nama_masked || '-')} &bull; ${S().esc(o.kurir || '-')} &bull; Est. ${S().rp(o.total_estimasi || 0)}</div>
            ${stOrder === 'BATAL' ? `<div class="p-2 rounded-lg bg-red-500/10 text-red-600 font-semibold">Pesanan ini berstatus dibatalkan. Silakan hubungi apoteker via WA untuk informasi lanjut.</div>` : `
            <div class="grid ${steps.length === 5 ? 'grid-cols-5' : 'grid-cols-4'} gap-1 text-center text-[10px]">
              ${steps.map((sp, i) => `<div class="p-1.5 rounded-lg border ${i <= curIdx ? 'border-emerald-500 bg-emerald-500/15 font-bold text-emerald-700 dark:text-emerald-300' : 'opacity-50'}" style="${i <= curIdx ? '' : 'border-color:var(--ons-border)'}">${S().esc((_OMNI_TRACK_META[sp] && _OMNI_TRACK_META[sp].label) || sp)}</div>`).join('')}
            </div>`}
            ${o.no_invoice_pos ? `<a href="./index.html?nota=${encodeURIComponent(o.no_invoice_pos)}&sig=${encodeURIComponent(o.struk_sig || '')}&tot=${Number(o.total_estimasi || 0)}" class="ons-btn ons-btn-primary w-full text-center py-2 font-bold">Lihat Nota Digital</a>` : ''}
          </div>`;
        } catch (err) {
          box.innerHTML = `<div class="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-600">${S().esc(err.message)}</div>`;
        }
      };
      if (qTrackOrd && (qTrackWa || qTrackTok)) global.runStandaloneTrackPage();
      return true;
    }
    return false;
  }

  global.submitDoctorErx = async function (tok) {
    if (global.submitDoctorErx._busy) return;
    global.submitDoctorErx._busy = true;
    let succeeded = false;
    const btn = (typeof document !== 'undefined') ? (document.getElementById('erxSubmitBtn') || document.querySelector('[onclick*="submitDoctorErx"]')) : null;
    if (btn) btn.disabled = true;
    try {
      const payload = {
        e_resep_token: tok,
        dokter_asal: document.getElementById('erxDokter')?.value || '',
        no_sip_dokter: document.getElementById('erxSip')?.value || '',
        nama_pasien: document.getElementById('erxPasien')?.value || '',
        no_wa_pasien: document.getElementById('erxWa')?.value || '',
        alergi_pasien: document.getElementById('erxAlergi')?.value || '',
        catatan_resep: document.getElementById('erxBody')?.value || ''
      };
      const res = await API().callApi('auth.erxSubmitDoctor', payload, { isWrite: true, token: '' });
      succeeded = true;
      const msgOk = (res && res.pesan) || 'E-Resep terkirim!';
      global.toast(msgOk, 'ok');
      const wrap = (typeof document !== 'undefined') ? document.getElementById('erxFormWrap') : null;
      if (wrap) {
        wrap.innerHTML = `<div class="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 space-y-1.5 text-center">
          <div class="font-bold text-sm">E-Resep Berhasil Terkirim</div>
          <div class="text-xs">${S().esc(msgOk)}</div>
          ${payload.nama_pasien ? `<div class="text-[11px] opacity-80">Pasien: <b>${S().esc(payload.nama_pasien)}</b></div>` : ''}
          <div class="text-[11px] opacity-75 pt-1">Tim Apoteker (APJ) akan segera memvalidasi resep ini. Silakan tutup halaman atau buka tautan baru untuk resep lainnya.</div>
        </div>`;
      } else if (btn) {
        btn.disabled = true;
        btn.textContent = 'Terkirim';
      }
    } catch (e) {
      global.toast(e.message, 'err');
    } finally {
      global.submitDoctorErx._busy = false;
      if (btn && !succeeded) btn.disabled = false;
    }
  };

  /**
   * Ikon SVG Terpadu Halaman Login (2px stroke — UI/UX Pro Max)
   */
  function _loginIco(name, cls) {
    const p = {
      shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
      lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
      user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
      eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
      eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
      moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
      check: '<polyline points="20 6 9 17 4 12"/>',
      bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
      cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
      building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>',
      clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
      arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
      qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M20 14v3h-3"/><path d="M14 20h7"/><path d="M20 17v3"/>',
      store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/>',
      rx: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="M12 18v-6"/><path d="M9 15h6"/>',
      warn: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
      sparkles: '<path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>',
      key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
      calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
      zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
      chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>'
    };
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls || 'w-4 h-4 shrink-0'}">${p[name] || p.shield}</svg>`;
  }

  /**
   * W-01: Portal Autentikasi Modern Apotek — Split Showcase & Biru Medis-Toska (v18.95.0)
   */
  function _witaClockPos(dt) {
    if (S() && typeof S()._witaClock === 'function') {
      const c = S()._witaClock(dt);
      if (c) return c;
    }
    const d = (dt instanceof Date) ? dt : (dt !== undefined && dt !== null && dt !== '' ? new Date(dt) : new Date());
    if (isNaN(d.getTime())) return null;
    try {
      const parts = {};
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Makassar',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }).formatToParts(d).forEach((p) => { parts[p.type] = p.value; });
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
    } catch (_) {}
    const isoW = new Date(d.getTime() + (8 * 3600000)).toISOString();
    return {
      year: isoW.slice(0, 4),
      month: isoW.slice(5, 7),
      day: isoW.slice(8, 10),
      hour: isoW.slice(11, 13),
      minute: isoW.slice(14, 16),
      second: isoW.slice(17, 19),
      ymd: isoW.slice(0, 10),
      hm: isoW.slice(11, 16),
      hms: isoW.slice(11, 19)
    };
  }

  function _formatLoginTimeWita(dt) {
    const d = (dt instanceof Date && !isNaN(dt.getTime())) ? dt : new Date();
    const c = _witaClockPos(d);
    let tgl = '';
    try {
      tgl = d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Makassar' });
    } catch (_) {
      tgl = `${Number(c.day)}/${Number(c.month)}/${c.year}`;
    }
    return { clock: `${c.hm} WITA`, date: tgl };
  }

  function renderLoginView(root) {
    const demoEnabled = Boolean(API() && typeof API().isDemoFeatureEnabled === 'function' ? API().isDemoFeatureEnabled() : (global.ONS_CONFIG && global.ONS_CONFIG.ENABLE_DEMO_MODE === true));
    const demoMode = demoEnabled && API().isDemoMode();
    const prof = S().getStoreProfile ? S().getStoreProfile() : {};
    const usahaLogo = prof.logo_usaha_url || './icons/ons-farma-app-icon.png';
    const usahaNama = prof.nama_usaha || 'Apotek ONS Farma';
    const usahaTag = prof.tagline || 'Sistem Manajemen Apotek, Kasir FEFO & Layanan Klinis';
    const nowDt = new Date();
    const hr = Number(_witaClockPos(nowDt).hour);
    const autoShift = (hr >= 15 && hr < 22) ? 'SORE' : 'PAGI';
    const timeInfo = _formatLoginTimeWita(nowDt);
    const isDark = !!(S().AppState && S().AppState.darkMode);
    const gasConfigured = !!(global.ONS_CONFIG && global.ONS_CONFIG.GAS_URL && global.ONS_CONFIG.GAS_URL.indexOf('GANTI_DENGAN_ID') === -1);
    const appVer = (global.ONS_CONFIG && global.ONS_CONFIG.APP_VERSION) || '18.200.0';
    const multiBranch = !!(S().isMultiBranchEnabled && S().isMultiBranchEnabled());
    const branches = (S().getActiveBranches && S().getActiveBranches()) || ['ONS-01'];

    root.innerHTML = `<div class="ons-login-stage">
      <div class="ons-login-orb ons-login-orb-1" aria-hidden="true"></div>
      <div class="ons-login-orb ons-login-orb-2" aria-hidden="true"></div>
      <div class="ons-login-grid-bg" aria-hidden="true"></div>

      <div class="ons-auth-shell">
        <aside class="ons-auth-showcase">
          <div class="ons-auth-showcase-inner">
            <div class="ons-auth-top-badge">
              <span class="ons-auth-pulse-dot" aria-hidden="true"></span>
              <span>SISTEM OPERASIONAL APOTEK TERPADU</span>
            </div>

            <div class="ons-auth-brand">
              <div class="ons-auth-logo-wrap">
                <img src="${S().esc(S().safeUrl ? S().safeUrl(usahaLogo, './icons/ons-farma-app-icon.png') : usahaLogo)}" alt="Logo ${S().esc(usahaNama)}" class="ons-auth-logo-img"/>
              </div>
              <div class="ons-auth-brand-text">
                <h1 class="ons-auth-brand-title">${S().esc(usahaNama)}</h1>
                <p class="ons-auth-brand-sub">${S().esc(usahaTag)}</p>
              </div>
            </div>

            <div class="ons-auth-livebar">
              <div class="ons-auth-live-item">
                <span class="ons-auth-live-ico">${_loginIco('clock', 'w-4 h-4')}</span>
                <div>
                  <div class="ons-auth-live-val" id="loginLiveClock">${S().esc(timeInfo.clock)}</div>
                  <div class="ons-auth-live-lbl" id="loginLiveDate">${S().esc(timeInfo.date)}</div>
                </div>
              </div>
              <div class="ons-auth-live-sep" aria-hidden="true"></div>
              <div class="ons-auth-live-item">
                <span class="ons-auth-live-ico">${_loginIco(autoShift === 'PAGI' ? 'sun' : 'moon', 'w-4 h-4')}</span>
                <div>
                  <div class="ons-auth-live-val">Shift ${autoShift === 'PAGI' ? 'Pagi' : 'Sore'}</div>
                  <div class="ons-auth-live-lbl">${autoShift === 'PAGI' ? '08:00 – 15:00' : '15:00 – 22:00'}</div>
                </div>
              </div>
            </div>

            <ul class="ons-auth-pillars" aria-label="Keunggulan Operasional">
              <li class="ons-auth-pillar">
                <span class="ons-auth-pillar-ico">${_loginIco('bolt', 'w-4 h-4')}</span>
                <div>
                  <div class="ons-auth-pillar-title">Kasir POS &amp; FEFO Otomatis</div>
                  <div class="ons-auth-pillar-desc">Prioritas batch tercepat &amp; pencegahan kedaluwarsa.</div>
                </div>
              </li>
              <li class="ons-auth-pillar">
                <span class="ons-auth-pillar-ico">${_loginIco('rx', 'w-4 h-4')}</span>
                <div>
                  <div class="ons-auth-pillar-title">E-Resep &amp; Pelayanan Klinis</div>
                  <div class="ons-auth-pillar-desc">Skrining resep, catatan PRB, hingga copy resep.</div>
                </div>
              </li>
              <li class="ons-auth-pillar">
                <span class="ons-auth-pillar-ico">${_loginIco('shield', 'w-4 h-4')}</span>
                <div>
                  <div class="ons-auth-pillar-title">Kendali Stok, PBF &amp; Tutup Shift</div>
                  <div class="ons-auth-pillar-desc">Faktur, audit CDOB &amp; rekonsiliasi kas terbaru.</div>
                </div>
              </li>
            </ul>

            <div class="ons-auth-trust-footer">
              <button type="button" onclick="window.openManualVerifyPrompt()" class="ons-auth-qr-btn">
                ${_loginIco('qr', 'w-3.5 h-3.5 shrink-0')}
                <span>Verifikasi Struk / Dokumen QR</span>
              </button>
            </div>
          </div>
        </aside>

        <main class="ons-auth-panel">
          <div class="ons-auth-panel-top" style="justify-content:flex-end">
            <button type="button" id="loginThemeToggleBtn" onclick="window.toggleLoginDarkMode(this);" aria-label="${isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}" title="${isDark ? 'Mode Terang' : 'Mode Gelap'}" class="ons-login-theme-float">
              ${_loginIco(isDark ? 'sun' : 'moon', 'w-4 h-4')}
            </button>
          </div>

          <header class="ons-auth-panel-head">
            <h2 class="ons-login-title">Masuk ke Ruang Kerja</h2>
            <p class="ons-login-subtitle">${demoMode ? 'Pilih peran demo di bawah atau langsung tekan tombol Masuk.' : 'Masuk menggunakan akun staf terdaftar untuk memulai sesi shift.'}</p>
          </header>

          <form onsubmit="event.preventDefault();window.handleLoginSubmit();" class="ons-login-form" autocomplete="on">
            ${multiBranch && branches.length > 1 ? `<div class="ons-login-group">
              <label for="loginBranch" class="ons-login-label">Lokasi Cabang</label>
              <div class="ons-login-field-wrap">
                <span class="ons-login-field-icon">${_loginIco('building', 'w-4 h-4')}</span>
                <select id="loginBranch" class="ons-select ons-login-select w-full">
                  ${branches.map((bid) => `<option value="${S().esc(bid)}">${S().esc(bid)} &bull; ${S().esc(S().getBranchLabel ? S().getBranchLabel(bid) : bid)}</option>`).join('')}
                </select>
              </div>
            </div>` : `<input type="hidden" id="loginBranch" value="ONS-01"/>`}

            <div class="ons-login-group">
              <label for="loginUser" class="ons-login-label">Username</label>
              <div class="ons-login-field-wrap">
                <span class="ons-login-field-icon">${_loginIco('user', 'w-4 h-4')}</span>
                <input id="loginUser" name="username" autocomplete="username" oninput="window.clearLoginInlineError();window._syncLoginRolePills && window._syncLoginRolePills(this.value);" class="ons-input" placeholder="${demoMode ? 'pemilik / apj / kasir' : 'Masukkan username staf'}" value="${demoMode ? 'pemilik' : ''}" required/>
              </div>
              ${demoMode ? `<div class="ons-login-quick-row" role="group" aria-label="Masuk cepat akun demo">
                <span class="ons-login-quick-label">Cepat:</span>
                <div class="ons-login-role-pills">
                  <button type="button" data-login-role="pemilik" onclick="window.quickRoleLogin('pemilik')" class="ons-login-role-pill is-selected">Pemilik</button>
                  <button type="button" data-login-role="apj" onclick="window.quickRoleLogin('apj')" class="ons-login-role-pill">APJ</button>
                  <button type="button" data-login-role="kasir" onclick="window.quickRoleLogin('kasir')" class="ons-login-role-pill">Kasir</button>
                </div>
              </div>` : ''}
            </div>

            <div class="ons-login-group">
              <div class="ons-login-label-row">
                <label for="loginPass" class="ons-login-label">Kata Sandi</label>
                ${demoMode ? `<span class="ons-login-hint-demo">Opsional di Mode Demo</span>` : ''}
              </div>
              <div class="ons-login-field-wrap">
                <span class="ons-login-field-icon">${_loginIco('lock', 'w-4 h-4')}</span>
                <input id="loginPass" name="password" type="password" autocomplete="current-password" oninput="window.clearLoginInlineError()" onkeyup="window.handleLoginCapsCheck(event)" onkeydown="window.handleLoginCapsCheck(event)" class="ons-input" placeholder="${demoMode ? 'Boleh dikosongkan' : 'Masukkan kata sandi'}" value="" ${demoMode ? '' : 'required'}/>
                <button type="button" data-icon-only="1" onclick="window.togglePasswordFieldVis('loginPass', this)" aria-label="Tampilkan kata sandi" title="Tampilkan kata sandi" class="ons-login-eye-btn">
                  ${_loginIco('eye', 'w-4 h-4')}
                </button>
              </div>
              <div id="loginCapsWarn" class="ons-login-caps hidden">
                ${_loginIco('warn', 'w-3.5 h-3.5 shrink-0')}
                <span>Caps Lock aktif</span>
              </div>
            </div>

            <div class="ons-login-group">
              <label class="ons-login-label">Jadwal Shift Kerja</label>
              <input type="hidden" id="loginShift" value="${autoShift}"/>
              <div class="ons-shift-seg" role="group" aria-label="Pilih Shift">
                <button type="button" data-login-shift="PAGI" onclick="window.selectLoginShift('PAGI')" class="ons-shift-seg-btn ${autoShift === 'PAGI' ? 'is-active' : ''}">
                  ${_loginIco('sun', 'w-4 h-4 shrink-0')}
                  <span class="ons-shift-name"><span class="ons-shift-pfx">Shift </span>Pagi</span>
                  <span class="ons-shift-time">08:00–15:00</span>
                </button>
                <button type="button" data-login-shift="SORE" onclick="window.selectLoginShift('SORE')" class="ons-shift-seg-btn ${autoShift === 'SORE' ? 'is-active' : ''}">
                  ${_loginIco('moon', 'w-4 h-4 shrink-0')}
                  <span class="ons-shift-name"><span class="ons-shift-pfx">Shift </span>Sore</span>
                  <span class="ons-shift-time">15:00–22:00</span>
                </button>
              </div>
            </div>

            <div id="loginInlineError" role="alert" class="ons-login-error hidden">
              ${_loginIco('warn', 'w-4 h-4 shrink-0')}
              <span id="loginInlineErrorText"></span>
            </div>

            <button id="loginSubmitBtn" type="submit" class="ons-login-submit-btn">
              <span>Masuk Ruang Kerja</span>
            </button>
          </form>

          <footer class="ons-login-meta-bar">
            <button type="button" onclick="window.pingBackendHealth()" title="Klik untuk cek koneksi server" class="ons-login-status-btn">
              <span class="ons-login-dot ${demoMode ? 'is-demo' : 'is-live'}"></span>
              <span>${demoMode ? 'Mode Demo' : 'Cloud Aktif'}</span>
            </button>
            ${demoEnabled ? `<span class="ons-login-sep" aria-hidden="true">&middot;</span>
            ${demoMode
              ? `<button type="button" onclick="window.switchBackendMode('LIVE')" class="ons-login-meta-link">Cloud Live</button>`
              : `<button type="button" onclick="window.switchBackendMode('DEMO')" class="ons-login-meta-link">Mode Demo</button>`}` : ''}
            <span class="ons-login-sep ons-auth-mobile-only" aria-hidden="true">&middot;</span>
            <button type="button" onclick="window.openManualVerifyPrompt()" class="ons-login-meta-link ons-auth-mobile-only">Cek QR</button>
            <span class="ons-login-sep" aria-hidden="true">&middot;</span>
            <span class="ons-login-ver font-mono-num">v${S().esc(appVer)}</span>
          </footer>
          <div id="loginPingResult" class="ons-login-ping-result font-mono-num hidden"></div>
        </main>
      </div>
    </div>`;

    if (global._loginClockTimer) {
      try { clearInterval(global._loginClockTimer); } catch (_) {}
      global._loginClockTimer = null;
    }
    if (typeof setInterval === 'function') {
      global._loginClockTimer = setInterval(() => {
        const el = typeof document !== 'undefined' && document.getElementById ? document.getElementById('loginLiveClock') : null;
        if (!el) {
          try { clearInterval(global._loginClockTimer); } catch (_) {}
          global._loginClockTimer = null;
          return;
        }
        const cur = _formatLoginTimeWita(new Date());
        el.textContent = cur.clock;
        const dtEl = document.getElementById('loginLiveDate');
        if (dtEl) dtEl.textContent = cur.date;
      }, 15000);
    }
    if (!demoMode && gasConfigured && API() && typeof API().warmUpBackend === 'function') {
      API().warmUpBackend();
    }
  }

  global._syncLoginRolePills = (username) => {
    const clean = String(username || '').trim().toLowerCase();
    if (typeof document !== 'undefined' && document.querySelectorAll) {
      document.querySelectorAll('[data-login-role]').forEach((btn) => {
        btn.classList.toggle('is-selected', btn.getAttribute('data-login-role') === clean);
      });
    }
  };

  global.quickFillUsername = (username) => {
    const u = document.getElementById('loginUser');
    if (u) {
      u.value = username;
      global.clearLoginInlineError();
    }
    global._syncLoginRolePills(username);
    const p = document.getElementById('loginPass');
    if (p) {
      p.focus();
    }
  };

  global.toggleLoginDarkMode = (btnEl) => {
    const isDarkNow = Boolean(S() && typeof S().toggleDarkMode === 'function' ? S().toggleDarkMode() : false);
    const btn = btnEl || (typeof document !== 'undefined' && document.getElementById ? document.getElementById('loginThemeToggleBtn') : null);
    if (btn) {
      btn.innerHTML = _loginIco(isDarkNow ? 'sun' : 'moon', 'w-4 h-4');
      const lbl = isDarkNow ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap';
      const ttl = isDarkNow ? 'Mode Terang' : 'Mode Gelap';
      if (typeof btn.setAttribute === 'function') {
        btn.setAttribute('aria-label', lbl);
        btn.setAttribute('title', ttl);
      } else {
        btn.title = ttl;
      }
    }
    return isDarkNow;
  };

  global.selectLoginShift = (val) => {
    const shift = val === 'SORE' ? 'SORE' : 'PAGI';
    const inp = document.getElementById('loginShift');
    if (inp) inp.value = shift;
    if (typeof document !== 'undefined' && document.querySelectorAll) {
      document.querySelectorAll('[data-login-shift]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.getAttribute('data-login-shift') === shift);
      });
    }
  };

  global.clearLoginInlineError = () => {
    const box = document.getElementById('loginInlineError');
    if (box && box.classList && typeof box.classList.add === 'function') {
      box.classList.add('hidden');
    }
  };

  global.handleLoginCapsCheck = (ev) => {
    const warn = document.getElementById('loginCapsWarn');
    if (!warn || !ev || typeof ev.getModifierState !== 'function') return;
    const isOn = !!ev.getModifierState('CapsLock');
    if (warn.classList && typeof warn.classList.toggle === 'function') {
      warn.classList.toggle('hidden', !isOn);
    }
  };

  global.pingBackendHealth = async () => {
    const resEl = document.getElementById('loginPingResult');
    if (resEl) {
      if (resEl.classList && typeof resEl.classList.remove === 'function') {
        resEl.classList.remove('hidden', 'is-err');
      }
      resEl.textContent = 'Menguji koneksi ke server backend...';
    }
    const t0 = (global.performance && typeof global.performance.now === 'function') ? global.performance.now() : Date.now();
    try {
      const pong = await API().callApi('ping', {}, { token: '' });
      const ms = Math.max(1, Math.round(((global.performance && typeof global.performance.now === 'function') ? global.performance.now() : Date.now()) - t0));
      const ver = (pong && pong.version) || 'Aktif';
      const msg = `Terhubung (v${String(ver).replace(/^v/i, '')}) • ${ms} ms`;
      if (resEl) resEl.textContent = msg;
      global.toast('Koneksi backend berhasil: ' + msg, 'ok');
    } catch (e) {
      if (resEl) {
        if (resEl.classList && typeof resEl.classList.add === 'function') resEl.classList.add('is-err');
        resEl.textContent = 'Gagal terhubung: ' + e.message;
      }
      global.toast('Koneksi server gagal: ' + e.message, 'err');
    }
  };

  global.togglePasswordFieldVis = (inputId, btnEl) => {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const isPw = inp.type === 'password';
    inp.type = isPw ? 'text' : 'password';
    if (btnEl) {
      const iconOnly = typeof btnEl.getAttribute === 'function' && btnEl.getAttribute('data-icon-only') === '1';
      if (iconOnly) {
        btnEl.innerHTML = _loginIco(isPw ? 'eyeOff' : 'eye', 'w-4 h-4');
        const lbl = isPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi';
        if (typeof btnEl.setAttribute === 'function') {
          btnEl.setAttribute('aria-label', lbl);
          btnEl.setAttribute('title', lbl);
        }
      } else {
        btnEl.innerHTML = `${_loginIco(isPw ? 'eyeOff' : 'eye', 'w-3.5 h-3.5')}<span>${isPw ? 'Tutup' : 'Lihat'}</span>`;
      }
    }
  };

  global.switchBackendMode = (mode) => {
    const clean = String(mode || '').toUpperCase();
    const demoEnabled = Boolean(API() && typeof API().isDemoFeatureEnabled === 'function' ? API().isDemoFeatureEnabled() : (global.ONS_CONFIG && global.ONS_CONFIG.ENABLE_DEMO_MODE === true));
    if (clean === 'DEMO' && !demoEnabled) {
      global.toast('Mode Demo sedang dinonaktifkan untuk operasional Cloud Live.', 'warn');
      return;
    }
    API().setModeOverride(mode);
    if (clean === 'LIVE' && API() && typeof API().warmUpBackend === 'function') {
      API().warmUpBackend();
    }
    global.toast('Mode koneksi diubah ke: ' + (clean === 'LIVE' ? 'Live Google Apps Script' : 'Demo Sandbox'), 'info');
    global.renderApp();
  };

  global.openManualVerifyPrompt = () => {
    S().openModal(`<div class="p-6 space-y-4">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="font-bold text-lg">Verifikasi Keaslian Dokumen &amp; Kwitansi</h3>
        </div>
      </div>
      <div class="space-y-3">
        <div>
          <label for="manDocKode" class="text-xs font-semibold block mb-1">Kode Verifikasi Surat / Tautan QR</label>
          <input id="manDocKode" class="ons-input font-mono-num" placeholder="Masukkan 20 karakter kode surat resmi (contoh: ONS...)"/>
        </div>
        <button type="button" onclick="const el=document.getElementById('manDocKode');const v=((el&&el.value)||'').trim();if(!v){toast('Masukkan kode verifikasi terlebih dahulu.','warn');return;}window.location.hash=v.indexOf('=')!==-1?v.replace(/^#/,''):('doc='+encodeURIComponent(v));ONSStore.closeModal();renderApp();" class="ons-btn ons-btn-primary w-full">Verifikasi Dokumen Resmi</button>
      </div>
    </div>`, '460px');
  };

  global.quickRoleLogin = (username) => {
    if (!API().isDemoMode()) {
      global.toast('Pintasan masuk cepat hanya tersedia pada mode Demo Sandbox.', 'warn');
      return;
    }
    const u = document.getElementById('loginUser');
    if (u) u.value = username;
    global.handleLoginSubmit({ demoQuick: true });
  };

  global.handleLoginSubmit = async (opts) => {
    const username = (document.getElementById('loginUser')?.value || '').trim();
    const password = document.getElementById('loginPass')?.value || '';
    const branch = document.getElementById('loginBranch')?.value || '';
    const shift = document.getElementById('loginShift')?.value || '';
    const setInlineErr = (msg) => {
      const box = document.getElementById('loginInlineError');
      const txt = document.getElementById('loginInlineErrorText');
      if (txt) txt.textContent = msg;
      if (box && box.classList && typeof box.classList.remove === 'function') box.classList.remove('hidden');
    };
    global.clearLoginInlineError();
    if (!username || (!password && !(opts && opts.demoQuick) && !API().isDemoMode())) {
      const m = 'Masukkan username dan kata sandi terlebih dahulu.';
      setInlineErr(m);
      global.toast(m, 'warn');
      return;
    }
    const btn = document.getElementById('loginSubmitBtn');
    const prevHtml = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="ons-spinner-sm inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span><span>Memverifikasi akun...</span>`;
    }
    try {
      // 1. Hanya gunakan SWR boot cache bila pemilik cache sama persis dengan akun login (anti-keracunan cache lintas user di PC bersama)
      const prevSes = (API() && typeof API().getSession === 'function') ? API().getSession() : null;
      const canReuseBootCache = Boolean(prevSes && prevSes.user && String(prevSes.user.username || '').toLowerCase() === username.toLowerCase());
      const preCacheBranch = String(
        (prevSes && prevSes.user && prevSes.user.role !== 'Pemilik' && prevSes.user.cabang_id)
          ? prevSes.user.cabang_id
          : (branch || (prevSes && (prevSes.cabang_id || (prevSes.user && prevSes.user.cabang_id))) || 'ONS-01')
      ).trim() || 'ONS-01';
      let cachedBoot = (canReuseBootCache && API() && typeof API().getCachedRead === 'function')
        ? API().getCachedRead('boot.getState', { cabang_id: preCacheBranch })
        : null;
      if (!cachedBoot && canReuseBootCache && API() && typeof API().getCachedReadEntryAsync === 'function') {
        const idbEntry = await API().getCachedReadEntryAsync('boot.getState', { cabang_id: preCacheBranch });
        cachedBoot = idbEntry ? idbEntry.data : null;
      }
      if (cachedBoot && cachedBoot.user && String(cachedBoot.user.username || '').toLowerCase() !== username.toLowerCase()) {
        cachedBoot = null;
      }
      const hadPreCachedBoot = Boolean(cachedBoot && typeof global.applyBootPayload === 'function');

      const res = await API().callApi('auth.login', {
        username,
        password: password || (API().isDemoMode() ? 'demo-sandbox' : ''),
        cabang_id: branch,
        include_boot: !hadPreCachedBoot
      }, { isWrite: true, token: '' });

      const passEl = document.getElementById('loginPass');
      if (passEl) passEl.value = '';

      const resRole = String((res.user && res.user.role) || '').trim();
      const resUserCab = String((res.user && res.user.cabang_id) || '').trim();
      const resBootCab = String((res.boot && res.boot.cabang_id) || '').trim();
      const formBranch = String(branch || '').trim();
      const authBranch = (resRole === 'Pemilik' && formBranch)
        ? formBranch
        : String(resUserCab || resBootCab || formBranch || 'ONS-01').trim();

      if (authBranch !== preCacheBranch) {
        cachedBoot = (canReuseBootCache && API() && typeof API().getCachedRead === 'function')
          ? API().getCachedRead('boot.getState', { cabang_id: authBranch })
          : null;
        if (!cachedBoot && canReuseBootCache && API() && typeof API().getCachedReadEntryAsync === 'function') {
          const idbEntryAuth = await API().getCachedReadEntryAsync('boot.getState', { cabang_id: authBranch });
          cachedBoot = idbEntryAuth ? idbEntryAuth.data : null;
        }
        if (cachedBoot && cachedBoot.user && String(cachedBoot.user.username || '').toLowerCase() !== username.toLowerCase()) {
          cachedBoot = null;
        }
      }
      if (cachedBoot && cachedBoot.cabang_id && String(cachedBoot.cabang_id).trim() !== authBranch) {
        cachedBoot = null;
      }
      if (cachedBoot && cachedBoot.user && cachedBoot.user.role !== 'Pemilik' && cachedBoot.user.cabang_id && String(cachedBoot.user.cabang_id).trim() !== authBranch) {
        cachedBoot = null;
      }
      const hasLocalBoot = Boolean(cachedBoot && typeof global.applyBootPayload === 'function');

      // 2. Bersihkan cache SWR sisa akun lain sebelum menyimpan sesi user baru
      try {
        const lastUid = localStorage.getItem('ons_last_session_uid');
        const nextUid = String((res.user && (res.user.id_user || res.user.username)) || '');
        if (lastUid && nextUid && lastUid !== nextUid && API() && typeof API().clearCachedReads === 'function') {
          API().clearCachedReads();
        }
        if (nextUid) localStorage.setItem('ons_last_session_uid', nextUid);
      } catch (_) {}
      API().setSession({ token: res.token, user: res.user, cabang_id: authBranch, shift });
      // v18.139: reset state keranjang & shift sebelum menerapkan pengguna baru agar sesi kasir lama tidak terbawa.
      const _stLogin = S().AppState;
      _stLogin._isLocalBackupPreview = false;
      _stLogin._backupPreviewBranch = '';
      _stLogin._previewBackupStorage = null;
      _stLogin.carts = [
        { id: 'K1', label: 'Pelanggan #1', channel: 'Toko Fisik', id_member: 'UMUM', tier_harga: 'UMUM', items: [], diskon_global: 0, held_note: '', held_at: '' }
      ];
      _stLogin.activeCartIdx = 0;
      _stLogin.activeShift = null;
      _stLogin.booted = false;
      _stLogin.posSearchQ = '';
      _stLogin.posFilterGol = '';
      _posCartMutationEpoch++;
      _stLogin.user = res.user;
      _stLogin.cabangId = authBranch;
      _posCartActiveScope = '';
      if (typeof global.posRestoreCarts === 'function') global.posRestoreCarts();
      _stLogin.needsPasswordUpgrade = !!(res.security_notice && res.security_notice.needs_password_upgrade);
      _stLogin.activeView = 'dashboard';

      if (hasLocalBoot) {
        // Instant Render in 0ms: User immediately enters the dashboard without waiting!
        global.applyBootPayload(cachedBoot);
        S().AppState.booted = true;
        global.renderApp();
        global.toast('Selamat datang, ' + res.user.nama_lengkap, 'ok');

        // Silent SWR background refresh: fetches live delta without blocking UI
        if (typeof global.bootLoadState === 'function') {
          global.bootLoadState({ force: false, background: true, exitBackupPreview: true }).catch(() => {});
        }
      } else if (res.boot && typeof global.applyBootPayload === 'function') {
        // Cold Login 1-Roundtrip Hit: payload boot sudah menempel dari auth.login!
        if (API() && typeof API().setCachedRead === 'function') {
          try { API().setCachedRead('boot.getState', { cabang_id: authBranch }, res.boot); } catch (_) {}
        }
        global.applyBootPayload(res.boot);
        S().AppState.booted = true;
        global.renderApp();
        global.toast('Selamat datang, ' + res.user.nama_lengkap, 'ok');
      } else {
        // Fallback jika backend belum mengembalikan boot payload
        global.renderApp();
        if (typeof global.showViewSkeleton === 'function') {
          global.showViewSkeleton('dashboard');
        }
        const connectToast = !API().isDemoMode() ? global.toast('Menyambungkan katalog apotek...', 'info') : null;
        await global.bootLoadState({ force: true, exitBackupPreview: true });
        if (connectToast && connectToast.parentNode) connectToast.remove();
        global.toast('Selamat datang, ' + res.user.nama_lengkap, 'ok');
      }

      if (S().AppState.needsPasswordUpgrade && !API().isDemoMode()) {
        setTimeout(() => global.toast('Peringatan Keamanan: Segera ganti sandi & PIN awal Anda di Pengaturan -> Akun.', 'warn'), 1200);
      }
      if ((typeof navigator === 'undefined' || navigator.onLine !== false) && !(S().AppState && S().AppState._isLocalBackupPreview) && API() && typeof API().getOfflineQueue === 'function' && typeof API().flushOfflineQueue === 'function') {
        const allPending = API().getOfflineQueue(false) || [];
        const reauthCount = allPending.filter((it) => it && it.requires_supervisor_reauth).length;
        const autoCount = allPending.length - reauthCount;
        if (autoCount > 0) {
          API().flushOfflineQueue().then((fq) => {
            if (fq && fq.synced > 0) {
              global.toast(fq.synced + ' transaksi antrean offline berhasil disinkronkan.', 'ok');
              if (typeof global.bootLoadState === 'function') global.bootLoadState({ force: true, background: true }).catch(() => {});
            } else if (fq && fq.failed > 0) {
              global.toast(fq.failed + ' antrean offline memerlukan perhatian di Kasir.', 'warn');
            }
          }).catch(() => {});
        }
        if (reauthCount > 0) {
          setTimeout(() => global.toast(reauthCount + ' transaksi offline perlu otorisasi ulang PIN APJ/Pemilik di menu Antrean Offline Kasir.', 'warn'), 1500);
        }
      }
    } catch (e) {
      setInlineErr(e.message);
      global.toast(e.message, 'err');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = prevHtml;
      }
    }
  };

  /**
   * W-02: Pusat Komando & Dashboard Eksekutif Apotek Digital
   */
  global.copyPublicApotekLink = () => {
    const url = global.location.origin + global.location.pathname + '?katalog=1';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    global.toast('Tautan Etalase E-Apotek Publik disalin: ' + url, 'ok');
  };

  function _witaFormatDateId(dt, opts) {
    const d = (dt instanceof Date) ? dt : (dt !== undefined && dt !== null && dt !== '' ? new Date(dt) : new Date());
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleDateString('id-ID', Object.assign({ timeZone: 'Asia/Makassar' }, opts || {}));
    } catch (_) {
      const c = _witaClockPos(d);
      return c ? `${c.day}/${c.month}/${c.year}` : '';
    }
  }

  function _witaHmPos(dt) {
    const d = (dt instanceof Date) ? dt : (dt !== undefined && dt !== null && dt !== '' ? new Date(dt) : new Date());
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' });
    } catch (_) {
      const c = _witaClockPos(d);
      return c ? c.hm : '';
    }
  }

  function _witaYmdFromDateLocal_(dt) {
    if (!(dt instanceof Date) || isNaN(dt.getTime())) return '';
    if (S() && typeof S().witaYmdFromIso === 'function') return S().witaYmdFromIso(dt);
    try {
      const parts = {};
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(dt).forEach((p) => { parts[p.type] = p.value; });
      if (parts.year && parts.month && parts.day) return `${parts.year}-${parts.month}-${parts.day}`;
    } catch (_) {}
    const w = new Date(dt.getTime() + 8 * 3600000);
    return `${w.getUTCFullYear()}-${String(w.getUTCMonth() + 1).padStart(2, '0')}-${String(w.getUTCDate()).padStart(2, '0')}`;
  }

  function toLocalYmd_(val) {
    if (val === null || val === undefined || val === '') {
      return (S() && typeof S().witaYmd === 'function') ? S().witaYmd(0) : _witaYmdFromDateLocal_(new Date());
    }
    if (val instanceof Date) {
      return _witaYmdFromDateLocal_(val);
    }
    const s = String(val).trim();
    if (!s) {
      return (S() && typeof S().witaYmd === 'function') ? S().witaYmd(0) : _witaYmdFromDateLocal_(new Date());
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s) && !s.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(s)) {
      return s.slice(0, 10);
    }
    if (S() && typeof S().witaYmdFromIso === 'function') {
      const w = S().witaYmdFromIso(s);
      if (w) return w;
    }
    const dt = new Date(s);
    if (!isNaN(dt.getTime())) {
      return _witaYmdFromDateLocal_(dt);
    }
    return s.slice(0, 10);
  }

  function sameCabang_(row, cabId) {
    if (!cabId || String(cabId).toUpperCase() === 'ALL') return true;
    if (!row) return false;
    const rowCab = String(row.cabang_id || 'ONS-01').trim() || 'ONS-01';
    return rowCab === String(cabId).trim();
  }

  function _isValidActiveFaktur(f) {
    if (!f) return false;
    const stBayar = String(f.status_bayar || '').toUpperCase();
    const stBar = String(f.status_bar || '').toUpperCase();
    const stJns = String(f.jenis_penerimaan || '').toUpperCase();
    return !['BATAL', 'DIBATALKAN', 'KONSINYASI'].includes(stBayar)
      && !['BATAL', 'DIBATALKAN'].includes(stBar)
      && stJns !== 'KONSINYASI';
  }

  let dashSubTab = 'umum';
  let dashPeriodPreset = '30d';
  let dashCustomStart = '';
  let dashCustomEnd = '';
  let dashSalesGranularity = 'harian';
  let dashSalesNetRetur = true;
  let dashPurchaseGranularity = 'harian';
  let dashInvJenis = 'SEMUA';
  let dashInvSupplier = 'SEMUA';
  let dashKpiYear = ((S() && S().witaYmd ? S().witaYmd(0) : '').slice(0, 4)) || String(new Date().getFullYear());

  const DASH_LOST_SALES_KEY = 'ons_lost_sales_v10';
  function _readPosLsOrPreview(key) {
    const st = S() && S().AppState;
    if (st && st._isLocalBackupPreview) {
      const map = st._previewBackupStorage;
      if (map && typeof map === 'object' && Object.prototype.hasOwnProperty.call(map, key) && map[key] !== null && map[key] !== undefined) {
        return String(map[key]);
      }
      return null;
    }
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch (_) {
      return null;
    }
  }
  function _getActiveNonAllBranchesPos(st) {
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const set = new Set();
    const addBr = (b) => {
      const code = String(b || '').trim();
      if (code && code.toUpperCase() !== 'ALL') set.add(code);
    };
    if (S() && typeof S().getActiveBranches === 'function') {
      (S().getActiveBranches() || []).forEach(addBr);
    }
    if (st && Array.isArray(st.branchesList)) st.branchesList.forEach(addBr);
    if (st && st.branchStockCompare && Array.isArray(st.branchStockCompare.branches)) st.branchStockCompare.branches.forEach(addBr);
    if (!set.size) set.add(defBr);
    return Array.from(set);
  }
  function _resolveLostSaleTargetBranch(st, explicitCab, selectElId) {
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const role = String((st && st.user && st.user.role) || '').trim();
    const userCab = String((st && st.user && st.user.cabang_id) || '').trim();
    const stCab = String((st && st.cabangId) || '').trim();
    if (role && role !== 'Pemilik' && userCab && userCab.toUpperCase() !== 'ALL') {
      return { ok: true, cabangId: userCab, isAllMode: false };
    }
    const exp = String(explicitCab || '').trim();
    if (stCab && stCab.toUpperCase() !== 'ALL') {
      return { ok: true, cabangId: (exp && exp.toUpperCase() !== 'ALL') ? exp : stCab, isAllMode: false };
    }
    if (exp && exp.toUpperCase() !== 'ALL') {
      return { ok: true, cabangId: exp, isAllMode: true };
    }
    if (selectElId && typeof document !== 'undefined' && typeof document.getElementById === 'function') {
      const el = document.getElementById(selectElId);
      const picked = String((el && el.value) || '').trim();
      if (picked && picked.toUpperCase() !== 'ALL') {
        return { ok: true, cabangId: picked, isAllMode: true };
      }
    }
    return { ok: false, cabangId: '', isAllMode: true };
  }
  function _saveDashLostSales(arr, limit) {
    const st = S() && S().AppState;
    if (st && st._isLocalBackupPreview) return false;
    const rawArr = Array.isArray(arr) ? arr : [];
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const isAllMode = Boolean(st && String(st.cabangId || '').trim().toUpperCase() === 'ALL');
    let next;
    if (limit && limit > 0) {
      if (isAllMode) {
        const countsByBr = new Map();
        const keptRev = [];
        for (let i = rawArr.length - 1; i >= 0; i--) {
          const item = rawArr[i];
          const b = String((item && item.cabang_id) || defBr).trim() || defBr;
          const cnt = countsByBr.get(b) || 0;
          if (cnt < limit) {
            countsByBr.set(b, cnt + 1);
            keptRev.push(item);
          }
        }
        next = keptRev.reverse();
      } else {
        next = rawArr.slice(-limit);
      }
    } else {
      next = rawArr;
    }
    try {
      const jsonStr = JSON.stringify(next);
      localStorage.setItem(DASH_LOST_SALES_KEY, jsonStr);
      localStorage.setItem('ons_dash_lost_sales_v1', jsonStr);
      return true;
    } catch (e) {
      return false;
    }
  }

  function _shiftLocalYmd(baseDtOrYmd, offsetDays) {
    const baseYmd = (typeof baseDtOrYmd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(baseDtOrYmd))
      ? baseDtOrYmd
      : toLocalYmd_(baseDtOrYmd);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(baseYmd || ''));
    if (!m) return toLocalYmd_(baseDtOrYmd);
    const dtUtc = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Math.trunc(Number(offsetDays || 0))));
    return `${dtUtc.getUTCFullYear()}-${String(dtUtc.getUTCMonth() + 1).padStart(2, '0')}-${String(dtUtc.getUTCDate()).padStart(2, '0')}`;
  }

  function _getDashDateRange(nowDt) {
    const todayIso = (S() && typeof S().witaYmd === 'function' && (!nowDt || nowDt instanceof Date))
      ? (nowDt ? toLocalYmd_(nowDt) : S().witaYmd(0))
      : toLocalYmd_(nowDt);
    let startYmd = todayIso;
    let endYmd = todayIso;
    let label = 'Hari Ini';
    if (dashPeriodPreset === 'today') {
      startYmd = todayIso;
      endYmd = todayIso;
      label = 'Hari Ini';
    } else if (dashPeriodPreset === '7d') {
      startYmd = _shiftLocalYmd(todayIso, -6);
      endYmd = todayIso;
      label = '7 Hari Terakhir';
    } else if (dashPeriodPreset === '30d') {
      startYmd = _shiftLocalYmd(todayIso, -29);
      endYmd = todayIso;
      label = '30 Hari Terakhir';
    } else if (dashPeriodPreset === 'month') {
      startYmd = `${todayIso.slice(0, 7)}-01`;
      endYmd = todayIso;
      label = 'Bulan Ini';
    } else if (dashPeriodPreset === 'year') {
      startYmd = `${todayIso.slice(0, 4)}-01-01`;
      endYmd = todayIso;
      label = 'Tahun Ini';
    } else if (dashPeriodPreset === 'all') {
      startYmd = '2000-01-01';
      endYmd = '2099-12-31';
      label = 'Semua Waktu';
    } else if (dashPeriodPreset === 'custom') {
      startYmd = dashCustomStart || _shiftLocalYmd(todayIso, -6);
      endYmd = dashCustomEnd || todayIso;
      if (startYmd > endYmd) {
        const tmp = startYmd;
        startYmd = endYmd;
        endYmd = tmp;
      }
      label = `${startYmd} s.d. ${endYmd}`;
    }
    return { preset: dashPeriodPreset, startYmd, endYmd, label };
  }

  function _inDashRange(dateVal, range) {
    if (!dateVal) return false;
    const ymd = toLocalYmd_(dateVal);
    return ymd >= range.startYmd && ymd <= range.endYmd;
  }

  function _getDashLostSales(range) {
    let arr = [];
    try {
      const st = S() && S().AppState;
      const raw = _readPosLsOrPreview(DASH_LOST_SALES_KEY) || (st && st._isLocalBackupPreview ? _readPosLsOrPreview('ons_dash_lost_sales_v1') : null);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) arr = parsed;
      } else if (st && st._isLocalBackupPreview && st.sharedSync && Array.isArray(st.sharedSync.lost_sales)) {
        arr = st.sharedSync.lost_sales;
      }
    } catch (e) {}
    return range ? arr.filter((ls) => !ls.tanggal || _inDashRange(ls.tanggal, range)) : arr;
  }
  global._getDashLostSales = _getDashLostSales;

  function _computeDashInventoryStatus(st, cabId) {
    const obatArr = st.masterObat || [];
    const obatMap = S().getMasterObatMap ? S().getMasterObatMap() : new Map(obatArr.map((o) => [o.id_obat, o]));
    const batches = st.stokBatch || [];
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim();
    const isAllBranch = !cabId || String(cabId).toUpperCase() === 'ALL';
    const isDefaultBranch = !isAllBranch && String(cabId).trim() === defBr;
    const activeBatches = [];
    const expiredBatches = [];
    const nearEdBatches = [];
    const anyBatchRowIds = new Set();
    let currentStockVal = 0;
    let currentStockUnits = 0;
    for (let i = 0; i < batches.length; i++) {
      const b = batches[i];
      if (!b || b.id_obat == null) continue;
      if (!sameCabang_(b, cabId)) continue;
      const bObId = String(b.id_obat).trim();
      anyBatchRowIds.add(bObId);
      if (String(b.status_batch || 'AKTIF') !== 'AKTIF') continue;
      const qty = Number(b.qty_sisa || 0);
      if (!(qty > 0)) continue;
      activeBatches.push(b);
      currentStockUnits += qty;
      const ob = obatMap.get(bObId);
      const hpp = Number(b.hpp_beli || (ob && (ob.hpp_avg || ob.hpp_terakhir)) || 0);
      currentStockVal += qty * hpp;
      const d = S().daysUntil(b.tgl_kadaluarsa);
      if (d < 0) expiredBatches.push(b);
      else if (d <= 90) nearEdBatches.push(b);
    }
    if (isDefaultBranch) {
      const ncIso = S().witaYmd ? S().witaYmd(0) : toLocalYmd_(new Date());
      const defaultFutureEd = S().witaYmd ? S().witaYmd(730) : _shiftLocalYmd(new Date(), 730);
      for (let i = 0; i < obatArr.length; i++) {
        const o = obatArr[i];
        if (!o || o.id_obat == null) continue;
        const oId = String(o.id_obat).trim();
        if (anyBatchRowIds.has(oId)) continue;
        const mStok = Number(o.stok !== undefined ? o.stok : (o.stok_akhir !== undefined ? o.stok_akhir : (o.stok_total || 0)));
        if (!(mStok > 0)) continue;
        const oEdIso = S().normalizeDateIso ? S().normalizeDateIso(o.tgl_kadaluarsa) : '';
        const safeEd = (oEdIso && oEdIso >= ncIso) ? oEdIso : defaultFutureEd;
        const hpp = Number(o.hpp_avg || o.hpp_terakhir || 0);
        const synthBatch = {
          id_batch: 'BT-INIT-' + oId,
          id_obat: oId,
          cabang_id: cabId || 'ONS-01',
          no_batch: o.no_batch || 'BATCH-AWAL',
          tgl_kadaluarsa: safeEd,
          qty_sisa: mStok,
          status_batch: 'AKTIF',
          hpp_beli: hpp
        };
        activeBatches.push(synthBatch);
        currentStockUnits += mStok;
        currentStockVal += mStok * hpp;
        const d = S().daysUntil(safeEd);
        if (d < 0) expiredBatches.push(synthBatch);
        else if (d <= 90) nearEdBatches.push(synthBatch);
      }
    }
    const lossProducts = [];
    const zeroProducts = [];
    const defectaProducts = [];
    const hasCritFn = typeof S().isCriticalStock === 'function';
    for (let i = 0; i < obatArr.length; i++) {
      const o = obatArr[i];
      const hpp = Number(o.hpp_terakhir || o.hpp_avg || 0);
      const hj = Number(o.harga_umum || 0);
      if (hpp > 0 && hj > 0 && hj <= hpp) lossProducts.push(o);
      const sellStok = S().getSellableStok(o.id_obat);
      if (sellStok <= 0) zeroProducts.push(o);
      if (hasCritFn ? S().isCriticalStock(o, sellStok) : sellStok <= 0) defectaProducts.push(o);
    }
    return { activeBatches, expiredBatches, nearEdBatches, lossProducts, zeroProducts, defectaProducts, currentStockVal, totalNilaiAset: currentStockVal, currentStockUnits };
  }

  let _dashHppCache = {
    det: null, detLen: -1,
    bat: null, batLen: -1,
    obt: null, obtLen: -1,
    stockVer: -1, obatVer: -1, cabang: '',
    detsByTrx: null, detsByInv: null, batchById: null, obatMap: null,
    trxHppCache: null
  };
  function _getDashHppMaps(st) {
    const det = (st && Array.isArray(st.detailPenjualan)) ? st.detailPenjualan : [];
    const bat = (st && Array.isArray(st.stokBatch)) ? st.stokBatch : [];
    const obt = (st && Array.isArray(st.masterObat)) ? st.masterObat : [];
    const stockVer = Number((st && st._stockVersion) || 0);
    const obatVer = Number((st && st._obatVersion) || 0);
    const cabang = String((st && st.cabangId) || '');
    if (
      _dashHppCache.det === det && _dashHppCache.detLen === det.length &&
      _dashHppCache.bat === bat && _dashHppCache.batLen === bat.length &&
      _dashHppCache.obt === obt && _dashHppCache.obtLen === obt.length &&
      _dashHppCache.stockVer === stockVer && _dashHppCache.obatVer === obatVer &&
      _dashHppCache.cabang === cabang && _dashHppCache.trxHppCache
    ) {
      return _dashHppCache;
    }
    const detsByTrx = new Map();
    const detsByInv = new Map();
    for (let i = 0; i < det.length; i++) {
      const d = det[i];
      if (!d) continue;
      if (d.id_transaksi) {
        let a = detsByTrx.get(d.id_transaksi);
        if (!a) { a = []; detsByTrx.set(d.id_transaksi, a); }
        a.push(d);
      }
      if (d.no_invoice) {
        let b = detsByInv.get(d.no_invoice);
        if (!b) { b = []; detsByInv.set(d.no_invoice, b); }
        b.push(d);
      }
    }
    const batchById = new Map();
    for (let i = 0; i < bat.length; i++) {
      const bt = bat[i];
      if (bt && bt.id_batch) batchById.set(bt.id_batch, bt);
    }
    let obatMap = S().getMasterObatMap ? S().getMasterObatMap() : null;
    if (!obatMap) {
      obatMap = new Map();
      for (let i = 0; i < obt.length; i++) {
        if (obt[i] && obt[i].id_obat) obatMap.set(obt[i].id_obat, obt[i]);
      }
    }
    _dashHppCache = {
      det, detLen: det.length,
      bat, batLen: bat.length,
      obt, obtLen: obt.length,
      stockVer, obatVer, cabang,
      detsByTrx, detsByInv, batchById, obatMap,
      trxHppCache: new Map()
    };
    return _dashHppCache;
  }

  /**
   * Hitung HPP modal per transaksi secara akurat (fallback ke detailPenjualan -> stokBatch -> masterObat.hpp_avg
   * bila total_hpp transaksi sempat tercatat 0 akibat perbedaan key hpp_batch vs hpp_beli).
   */
  function _calcPosTrxHpp(st, p) {
    if (!p || _isCancelledPosTrxStatus(p.status_trx)) return 0;
    const hppRow = Number(p.total_hpp || 0);
    if (hppRow > 0) return hppRow;
    const maps = _getDashHppMaps(st);
    const cacheKey = p.id_transaksi || p.no_invoice || p;
    if (maps.trxHppCache.has(cacheKey)) return maps.trxHppCache.get(cacheKey);
    const d1 = p.id_transaksi ? maps.detsByTrx.get(p.id_transaksi) : null;
    const d2 = p.no_invoice ? maps.detsByInv.get(p.no_invoice) : null;
    let dets = d1 || d2;
    if (d1 && d2 && d1 !== d2) {
      const seen = new Set(d1);
      dets = d1.slice();
      for (let k = 0; k < d2.length; k++) {
        if (!seen.has(d2[k])) dets.push(d2[k]);
      }
    }
    let estHpp = 0;
    if (dets && dets.length) {
      for (let i = 0; i < dets.length; i++) {
        const d = dets[i];
        const netQty = Math.max(0, Number(d.qty || 0) - Number(d.qty_retur || 0));
        if (netQty <= 0) continue;
        const bt = d.id_batch ? maps.batchById.get(d.id_batch) : null;
        const ob = d.id_obat ? maps.obatMap.get(d.id_obat) : null;
        const uHpp = Number(d.hpp_unit || (bt && (bt.hpp_beli || bt.hpp_batch)) || (ob && (ob.hpp_avg || ob.hpp_terakhir)) || 0);
        estHpp += netQty * uHpp;
      }
    }
    maps.trxHppCache.set(cacheKey, estHpp);
    return estHpp;
  }

  /**
   * Hitung laba kotor per transaksi secara konsisten (Omzet netto bebas PPN dikurangi Modal HPP aktual).
   */
  function _calcPosTrxLaba(st, p, isPkpOpt) {
    if (!p || _isCancelledPosTrxStatus(p.status_trx)) return 0;
    const grand = Number(p.grand_total || 0);
    const ppn = Math.max(0, Number(p.pajak_ppn || 0));
    const isPkp = typeof isPkpOpt === 'boolean'
      ? isPkpOpt
      : (typeof S().resolveEffectiveStatusPkp === 'function' ? S().resolveEffectiveStatusPkp() === 'PKP' : false);
    const netRev = typeof S().calcSaleNetOmzet === 'function'
      ? S().calcSaleNetOmzet(p, isPkp)
      : Math.max(0, grand - (ppn > 0 ? ppn : (isPkp && grand > 0 ? Math.round((grand * 11) / 111) : 0)));
    const hpp = _calcPosTrxHpp(st, p);
    if (hpp > 0) return netRev - hpp;
    if (p.estimasi_margin !== undefined && p.estimasi_margin !== null && p.estimasi_margin !== '') {
      const em = Number(p.estimasi_margin);
      if (Number.isFinite(em) && em !== grand) return em;
    }
    return netRev - hpp;
  }

  function _compactNumLabel(v) {
    const n = Number(v || 0);
    if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'jt';
    if (n >= 1000) return Math.round(n / 1000) + 'rb';
    return String(Math.round(n));
  }

  function _renderSvgVerticalBars(items, seriesDefs, opts) {
    const cfg = opts || {};
    const emptyMsg = cfg.emptyMsg || 'Belum ada data pada rentang waktu yang dipilih.';
    const hasAnyVal = items.some((it) => seriesDefs.some((sd) => Number(it[sd.key] || 0) > 0));
    const svgW = Math.max(360, items.length * (cfg.barSlotW || 44) + 56);
    const svgH = 192;
    const padL = 44;
    const padR = 14;
    const padT = 22;
    const padB = 34;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;
    const rawMaxPrim = Math.max(0, ...items.map((it) => Math.max(...seriesDefs.map((sd) => Number(it[sd.key] || 0)))));
    // Skala sumbu Y "rapi": 4 langkah dengan nilai bulat agar label tidak dobel (mis. 1, 1, 1, 0, 0)
    const maxPrim = (() => {
      if (!(rawMaxPrim > 0)) return 4;
      const rough = rawMaxPrim / 4;
      const pow = Math.pow(10, Math.floor(Math.log10(rough)));
      const steps = cfg.isCurrency ? [1, 2, 2.5, 5, 10] : [1, 2, 5, 10];
      let step = steps.map((m) => m * pow).find((s) => s >= rough) || 10 * pow;
      if (step < 1) step = 1;
      return step * 4;
    })();
    const gridSteps = [0, 0.25, 0.5, 0.75, 1];
    const slotW = items.length ? (plotW / items.length) : plotW;
    const barCount = seriesDefs.length || 1;
    const groupW = Math.min(34, Math.max(10, slotW * 0.68));
    const singleW = Math.max(5, (groupW - (barCount - 1) * 2) / barCount);
    const uid = 'vb_' + Math.random().toString(36).slice(2, 7);
    const showBarLabels = hasAnyVal && items.length <= 14 && seriesDefs.length === 1;

    return `<div class="space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div class="flex flex-wrap items-center gap-3">
          ${seriesDefs.map((sd) => `<span class="inline-flex items-center gap-1.5 font-semibold" style="color:var(--ons-text-main)"><span class="w-3 h-2.5 rounded-sm inline-block" style="background:${sd.color}"></span>${S().esc(sd.label)}</span>`).join('')}
        </div>
        ${cfg.unitHint ? `<span class="font-mono-num text-[10.5px] px-2 py-0.5 rounded-md border" style="background:var(--ons-bg-subtle);border-color:var(--ons-border);color:var(--ons-text-soft)">${S().esc(cfg.unitHint)}</span>` : ''}
      </div>
      <div class="ons-dash-chart-scroll">
        <svg viewBox="0 0 ${svgW} ${svgH}" class="w-full min-w-[280px] sm:min-w-[340px] h-44 overflow-visible" role="img" aria-label="${S().esc(cfg.ariaLabel || 'Grafik Dashboard')}">
          <defs>
            ${seriesDefs.map((sd, sIdx) => `<linearGradient id="${uid}_${sIdx}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${sd.color}" stop-opacity="0.96"/><stop offset="100%" stop-color="${sd.color}" stop-opacity="0.68"/></linearGradient>`).join('')}
          </defs>
          ${gridSteps.map((ratio) => {
            const y = padT + plotH * (1 - ratio);
            const lbl = !hasAnyVal ? (ratio === 0 ? '0' : '') : (cfg.isCurrency ? _compactNumLabel(maxPrim * ratio) : Math.round(maxPrim * ratio * 10) / 10);
            return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${svgW - padR}" y2="${y.toFixed(1)}" stroke="var(--ons-border)" stroke-width="${ratio === 0 ? '1.3' : '1'}" ${ratio > 0 ? 'stroke-dasharray="3 3"' : ''}/>
              <text x="${padL - 7}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--ons-text-soft, #64748B)">${lbl}</text>`;
          }).join('')}
          ${items.map((it, idx) => {
            const cx = padL + idx * slotW + slotW / 2;
            const startX = cx - groupW / 2;
            const bars = seriesDefs.map((sd, sIdx) => {
              const raw = Number(it[sd.key] || 0);
              const h = raw > 0 ? Math.max(5, (raw / maxPrim) * plotH) : 3;
              const x = startX + sIdx * (singleW + 2);
              const y = padT + plotH - h;
              const valStr = sd.isCurrency ? S().rp(raw) : (raw + (sd.suffix || ''));
              const topLbl = showBarLabels && raw > 0 ? `<text x="${(x + singleW / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="${sd.color}">${S().esc(cfg.isCurrency ? _compactNumLabel(raw) : String(raw))}</text>` : '';
              return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${singleW.toFixed(1)}" height="${h.toFixed(1)}" rx="3.5" fill="${raw > 0 ? `url(#${uid}_${sIdx})` : sd.color}" opacity="${raw > 0 ? '1' : '0.18'}"><title>${S().esc(it.label)} (${S().esc(sd.label)}): ${S().esc(valStr)}</title></rect>${topLbl}`;
            }).join('');
            return `${bars}<text x="${cx.toFixed(1)}" y="${svgH - 12}" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--ons-text-soft, #64748B)">${S().esc(it.shortLabel || it.label)}</text>`;
          }).join('')}
        </svg>
      </div>
      ${!hasAnyVal ? `<div class="text-[11px] text-center py-2 px-3 rounded-xl border border-dashed" style="color:var(--ons-text-soft);border-color:var(--ons-border);background:var(--ons-bg-subtle)">${S().esc(emptyMsg)}</div>` : ''}
    </div>`;
  }

  function _renderSvgDonutChart(segments, opts) {
    const cfg = opts || {};
    const list = (Array.isArray(segments) ? segments : []).filter((sg) => Number(sg && sg.value || 0) > 0);
    const total = list.reduce((s, sg) => s + Number(sg.value || 0), 0);
    const size = Number(cfg.size || 108);
    const r = 38;
    const circ = 2 * Math.PI * r;
    let offsetAcc = 0;
    const arcs = total > 0 ? list.map((sg) => {
      const val = Number(sg.value || 0);
      const frac = val / total;
      const dash = Math.max(2, frac * circ - (list.length > 1 ? 2.5 : 0));
      const dashOffset = -offsetAcc;
      offsetAcc += frac * circ;
      const pct = Math.round(frac * 100);
      return `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${S().esc(sg.color || '#0066FE')}" stroke-width="14" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" stroke-linecap="butt" transform="rotate(-90 50 50)"><title>${S().esc(sg.label)}: ${pct}%</title></circle>`;
    }).join('') : `<circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--ons-border)" stroke-width="14"/>`;
    return `<div class="relative inline-flex items-center justify-center shrink-0" style="width:${size}px;height:${size}px">
      <svg viewBox="0 0 100 100" class="w-full h-full overflow-visible" role="img" aria-label="${S().esc(cfg.ariaLabel || 'Diagram Donat')}">
        <circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--ons-border)" stroke-opacity="0.35" stroke-width="14"/>
        ${arcs}
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
        <span class="text-sm font-black font-mono-num leading-none" style="color:var(--ons-text-main)">${S().esc(cfg.centerVal !== undefined ? String(cfg.centerVal) : (list.length ? list.length : '0'))}</span>
        ${cfg.centerSub ? `<span class="text-xs font-bold uppercase tracking-wider mt-0.5 leading-none" style="color:var(--ons-text-soft)">${S().esc(cfg.centerSub)}</span>` : ''}
      </div>
    </div>`;
  }

  function _renderDashFilterBar(range, extraRightHtml) {
    return `<div class="ons-dash-filterbar flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 w-full sm:w-auto">
      <div class="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
        <select aria-label="Pilih Rentang Waktu Dashboard" onchange="window.setDashPeriodPreset(this.value)" class="ons-select text-xs py-1.5 px-3 w-full sm:w-auto font-semibold">
          <option value="today" ${dashPeriodPreset === 'today' ? 'selected' : ''}>Hari Ini</option>
          <option value="7d" ${dashPeriodPreset === '7d' ? 'selected' : ''}>7 Hari Terakhir</option>
          <option value="30d" ${dashPeriodPreset === '30d' ? 'selected' : ''}>30 Hari Terakhir</option>
          <option value="month" ${dashPeriodPreset === 'month' ? 'selected' : ''}>Bulan Ini</option>
          <option value="year" ${dashPeriodPreset === 'year' ? 'selected' : ''}>Tahun Ini</option>
          <option value="all" ${dashPeriodPreset === 'all' ? 'selected' : ''}>Semua Waktu</option>
          <option value="custom" ${dashPeriodPreset === 'custom' ? 'selected' : ''}>Custom Tanggal</option>
        </select>
        ${dashPeriodPreset === 'custom' ? `
          <div class="grid grid-cols-[1fr_auto_1fr] sm:flex items-center gap-1.5 text-xs w-full sm:w-auto">
            <input id="dashRangeStart" type="date" value="${S().esc(range.startYmd)}" onchange="window.setDashCustomRange(this.value, (document.getElementById('dashRangeEnd')||{}).value)" class="ons-input text-xs py-1 px-2 font-mono-num w-full sm:w-auto"/>
            <span class="text-center" style="color:var(--ons-text-soft)">s.d.</span>
            <input id="dashRangeEnd" type="date" value="${S().esc(range.endYmd)}" onchange="window.setDashCustomRange((document.getElementById('dashRangeStart')||{}).value, this.value)" class="ons-input text-xs py-1 px-2 font-mono-num w-full sm:w-auto"/>
          </div>
        ` : `<span class="text-xs font-mono-num px-2.5 py-1.5 rounded-lg border text-center sm:text-left" style="background:var(--ons-bg-subtle);border-color:var(--ons-border);color:var(--ons-text-soft)">${S().esc(range.startYmd)} s.d. ${S().esc(range.endYmd)}</span>`}
      </div>
      ${extraRightHtml ? `<div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">${extraRightHtml}</div>` : ''}
    </div>`;
  }

  function _renderDashStatusPersediaanSection(invStatus, seeCost, canGudang, canDefecta, canFaktur) {
    const cards = [];
    if (seeCost) {
      cards.push({
        title: 'Berpotensi Rugi',
        headCls: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
        icoBg: 'bg-rose-500/15 text-rose-600 dark:text-rose-300',
        badgeCls: invStatus.lossProducts.length ? 'bpom-keras' : 'bpom-bebas',
        count: invStatus.lossProducts.length,
        unit: 'produk (harga &le; HPP)',
        actionLabel: 'Cek Harga &amp; HPP',
        icon: '<path d="M12 9v2m0 4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"/>',
        onClick: canFaktur ? `navigateView('faktur','harga')` : (canGudang ? `navigateView('gudang','batch')` : '')
      });
    }
    cards.push(
      {
        title: 'Stok Habis / Kosong',
        headCls: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
        icoBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-300',
        badgeCls: invStatus.zeroProducts.length ? 'bpom-prekursor' : 'bpom-bebas',
        count: invStatus.zeroProducts.length,
        unit: 'produk stok 0',
        actionLabel: 'Order Defecta',
        icon: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m9 12 2 2 4-4"/>',
        onClick: canDefecta ? `navigateView('faktur','defecta')` : (canGudang ? `navigateView('gudang','batch')` : '')
      },
      {
        title: 'Dekat Kadaluarsa',
        headCls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
        icoBg: 'bg-sky-500/15 text-sky-600 dark:text-sky-300',
        badgeCls: invStatus.nearEdBatches.length ? 'bpom-prekursor' : 'bpom-bebas',
        count: invStatus.nearEdBatches.length,
        unit: 'batch (&le;90 hari)',
        actionLabel: 'Cek FEFO Gudang',
        icon: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
        onClick: canGudang ? `navigateView('gudang','batch')` : ''
      },
      {
        title: 'Sudah Kadaluarsa',
        headCls: 'bg-red-500/10 text-red-700 dark:text-red-300',
        icoBg: 'bg-red-500/15 text-red-600 dark:text-red-300',
        badgeCls: invStatus.expiredBatches.length ? 'bpom-keras' : 'bpom-bebas',
        count: invStatus.expiredBatches.length,
        unit: 'batch kadaluarsa',
        actionLabel: 'Karantina / Recall',
        icon: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
        onClick: canGudang ? `navigateView('gudang','batch')` : ''
      }
    );
    const gridColsCls = cards.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3';
    return `<div class="space-y-3">
      <div class="ons-dash-sec-title">
        <span class="flex items-center gap-2">
          <span class="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
          <span>Status Persediaan &amp; Mitigasi Risiko</span>
        </span>
        ${canGudang ? `<button type="button" onclick="navigateView('gudang','batch')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5">Kelola Stok &amp; FEFO</button>` : ''}
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-2 ${gridColsCls} gap-3.5">
        ${cards.map((c) => `
          <button type="button" class="ons-dash-status-card group" ${c.onClick ? `onclick="${c.onClick}"` : ''}>
            <div class="ons-dash-status-head ${c.headCls}">
              <span class="flex items-center gap-1.5 min-w-0 font-bold">
                <span class="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${c.icoBg}">
                  <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${c.icon}</svg>
                </span>
                <span class="leading-tight">${c.title}</span>
              </span>
              <span class="badge-bpom ${c.badgeCls} font-mono-num text-[10px] shrink-0">${c.count}</span>
            </div>
            <div class="ons-dash-status-body">
              <div class="text-2xl sm:text-3xl font-extrabold font-mono-num" style="color:var(--ons-text-main)">${c.count}</div>
              <div class="text-xs mt-1 leading-snug" style="color:var(--ons-text-soft)">${c.unit}</div>
              <div class="mt-3 pt-2 border-t flex items-center justify-between text-[11px] font-semibold text-blue-600 dark:text-blue-400 group-hover:underline" style="border-color:var(--ons-border)">
                <span>${c.actionLabel}</span>
                <span aria-hidden="true">&rsaquo;</span>
              </div>
            </div>
          </button>
        `).join('')}
      </div>
    </div>`;
  }

  function _getBucketKeys(range, granularity) {
    const tStart = Date.parse(range.startYmd + 'T00:00:00Z');
    const tEnd = Date.parse(range.endYmd + 'T00:00:00Z');
    const diffDays = (Number.isFinite(tStart) && Number.isFinite(tEnd))
      ? Math.max(0, Math.min(90, Math.round((tEnd - tStart) / 86400000)))
      : 0;
    const list = [];
    if (granularity === 'mingguan' || diffDays > 21) {
      const weeks = Math.max(1, Math.min(12, Math.ceil((diffDays + 1) / 7)));
      for (let i = 0; i < weeks; i++) {
        const wStart = _shiftLocalYmd(range.endYmd, -(weeks - 1 - i) * 7 - 6);
        const wEnd = _shiftLocalYmd(range.endYmd, -(weeks - 1 - i) * 7);
        list.push({ startYmd: wStart, endYmd: wEnd, label: wStart.slice(5) + '..' + wEnd.slice(5), shortLabel: wEnd.slice(8) + '/' + wEnd.slice(5, 7) });
      }
      return list;
    }
    const totalDays = Math.max(1, Math.min(14, diffDays + 1));
    for (let i = totalDays - 1; i >= 0; i--) {
      const ymd = _shiftLocalYmd(range.endYmd, -i);
      list.push({ startYmd: ymd, endYmd: ymd, label: ymd, shortLabel: ymd.slice(8) + '/' + ymd.slice(5, 7) });
    }
    return list;
  }

  
  function _getDashRecentActivities(st, cabId, limit = 5) {
    const acts = [];
    const byLatestDesc = (getRaw) => (a, b) => {
      const ta = new Date(getRaw(a) || 0).getTime() || 0;
      const tb = new Date(getRaw(b) || 0).getTime() || 0;
      return tb - ta;
    };
    const sales = (st.penjualan || []).filter((p) => sameCabang_(p, cabId)).sort(byLatestDesc((p) => p.tanggal || p.created_at));
    sales.slice(0, 8).forEach((p) => {
      acts.push({
        dt: new Date(p.tanggal || p.created_at || 0),
        type: 'POS',
        badge: 'POS',
        badgeCls: 'bpom-bebas',
        title: 'Penjualan Kasir POS',
        user: p.kasir_nama || p.kasir_id || p.dibuat_oleh || 'Kasir',
        desc: (p.no_invoice || p.id_transaksi || 'Nota') + ' \u2022 ' + (p.metode_bayar || 'TUNAI') + ' \u2022 ' + S().rp(p.grand_total || 0),
        actionView: 'pos',
        actionSub: 'riwayat'
      });
    });

    const canCost = S().canSeeFinancialCost ? S().canSeeFinancialCost() : false;
    if (canCost) {
      const faktu = (st.fakturPbf || []).filter((f) => sameCabang_(f, cabId)).sort(byLatestDesc((f) => f.tgl_faktur || f.tgl_terima || f.created_at));
      faktu.slice(0, 6).forEach((f) => {
        acts.push({
          dt: new Date(f.tgl_faktur || f.tgl_terima || f.created_at || 0),
          type: 'FAKTUR',
          badge: 'PBF',
          badgeCls: 'bpom-terbatas',
          title: 'Penerimaan Faktur PBF',
          user: f.petugas || f.penerima || 'Petugas Gudang',
          desc: (f.no_faktur_pbf || f.no_faktur || f.id_beli || 'Faktur') + ' \u2022 ' + (f.nama_pbf || f.id_pbf || f.nama_supplier || 'Supplier') + ' \u2022 ' + S().rp(f.netto_hutang || f.total_tagihan || f.total_bruto || 0),
          actionView: 'faktur',
          actionSub: 'daftar'
        });
      });
    }

    const shifts = (st.shiftHistory || st.riwayatShift || []).filter((s) => sameCabang_(s, cabId) && String(s.status_shift || '').toUpperCase() !== 'TERBUKA').sort(byLatestDesc((s) => s.tgl_tutup || s.waktu_tutup || s.tanggal));
    shifts.slice(0, 4).forEach((s) => {
      const isMaskedBlind = !canCost && s.aktual_tunai === undefined && s.kas_fisik_dihitung === undefined && s.selisih_kas === undefined;
      const selisih = Number(s.selisih_kas || 0);
      acts.push({
        dt: new Date(s.tgl_tutup || s.waktu_tutup || s.tanggal || 0),
        type: 'SHIFT',
        badge: 'SHIFT',
        badgeCls: isMaskedBlind ? 'bpom-bebas' : (selisih === 0 ? 'bpom-bebas' : 'bpom-keras'),
        title: 'Rekap Tutup Shift Kasir',
        user: s.kasir_nama || s.kasir_id || 'Kasir',
        desc: isMaskedBlind
          ? ((s.id_shift || 'Shift') + ' \u2022 Selesai Ditutup (Blind Count Terjaga)')
          : ((s.id_shift || 'Shift') + ' \u2022 Kas Fisik ' + S().rp(s.aktual_tunai !== undefined ? s.aktual_tunai : (s.kas_fisik_dihitung || 0)) + ' \u2022 Selisih ' + (selisih >= 0 ? '+' : '') + S().rp(selisih)),
        actionView: 'pos',
        actionSub: 'tutup-shift'
      });
    });

    if (canCost) {
      const pbfPayJournals = (st.jurnalKeuangan || []).filter((j) => sameCabang_(j, cabId) && ['KELUAR_PEMBELIAN_PBF', 'KELUAR_PEMBAYARAN_PBF'].includes(String(j.jenis_trx || ''))).sort(byLatestDesc((h) => h.tanggal));
      pbfPayJournals.slice(0, 4).forEach((h) => {
        acts.push({
          dt: new Date(h.tanggal || 0),
          type: 'HUTANG',
          badge: 'UTANG',
          badgeCls: 'bpom-prekursor',
          title: 'Pembayaran Utang PBF',
          user: h.user_id || 'Keuangan',
          desc: (h.referensi_id || h.id_jurnal || 'Bayar Utang') + ' \u2022 ' + (h.kategori || 'PBF') + ' \u2022 ' + S().rp(h.nominal || 0),
          actionView: 'finance',
          actionSub: 'hutang'
        });
      });

      const konsi = ((st.konsinyasiSummary && st.konsinyasiSummary.items) || st.konsinyasi || []).filter((k) => sameCabang_(k, cabId)).sort(byLatestDesc((k) => k.tgl_faktur || k.tgl_terima || k.tgl_masuk || k.tanggal));
      konsi.slice(0, 4).forEach((k) => {
        acts.push({
          dt: new Date(k.tgl_faktur || k.tgl_terima || k.tgl_masuk || k.tanggal || 0),
          type: 'KONSINYASI',
          badge: 'KONSINYASI',
          badgeCls: 'bpom-terbatas',
          title: 'Konsinyasi Masuk',
          user: k.petugas || k.penerima || 'Petugas Gudang',
          desc: (k.no_faktur_pbf || k.no_konsinyasi || k.no_batch || 'Konsinyasi') + ' \u2022 ' + (k.nama_dagang || k.id_pbf || 'Principal'),
          actionView: 'konsinyasi',
          actionSub: 'masuk'
        });
      });
    }

    if (acts.length === 0) {
      acts.push({
        dt: new Date(),
        type: 'SISTEM',
        badge: 'SISTEM',
        badgeCls: 'bpom-bebas',
        title: 'Sesi Aplikasi Aktif',
        user: S().getRole(),
        desc: 'Sistem ONS Farma Digital sinkron dan siap melayani',
        actionView: 'dashboard',
        actionSub: 'umum'
      });
    }

    acts.sort((a, b) => b.dt.getTime() - a.dt.getTime());
    return acts.slice(0, limit);
  }

  function _renderDashRecentActivitiesHtml(st, cabId) {
    const list = _getDashRecentActivities(st, cabId, 5);
    if (!list.length) {
      return '<div class="py-6 text-center text-xs rounded-xl border border-dashed" style="color:var(--ons-text-soft);border-color:var(--ons-border)">Belum ada aktivitas tercatat hari ini.</div>';
    }
    return list.map((act) => {
      const timeStr = act.dt instanceof Date && !isNaN(act.dt.getTime())
        ? act.dt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' }) + ' WITA'
        : '-';
      return '<div class="p-3 rounded-xl border transition hover:border-blue-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">' +
        '<div class="flex items-start gap-2.5 min-w-0">' +
          '<span class="badge-bpom ' + act.badgeCls + ' shrink-0 text-xs font-bold font-mono mt-0.5">' + act.badge + '</span>' +
          '<div class="min-w-0 flex-1">' +
            '<div class="font-bold leading-snug" style="color:var(--ons-text-main)">' + S().esc(act.title) + '</div>' +
            '<div class="text-xs leading-snug mt-0.5 break-words" style="color:var(--ons-text-soft)">Oleh <b>' + S().esc(act.user) + '</b> &bull; ' + S().esc(act.desc) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="shrink-0 flex items-center justify-between sm:justify-end gap-2 pt-1.5 sm:pt-0 border-t sm:border-t-0" style="border-color:var(--ons-border)">' +
          '<span class="text-xs font-mono-num font-semibold" style="color:var(--ons-text-soft)">' + timeStr + '</span>' +
          (act.actionView ? '<button type="button" onclick="navigateView(\'' + act.actionView + '\',\'' + (act.actionSub || '') + '\')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5 font-semibold">Buka &rsaquo;</button>' : '') +
        '</div>' +
      '</div>';
    }).join('');
  }

  function _getActiveBranchShift(st) {
    const sh = st && st.activeShift;
    if (!sh) return null;
    const curBr = st && st.cabangId ? String(st.cabangId).trim() : '';
    if (curBr && curBr.toUpperCase() !== 'ALL' && sh.cabang_id && String(sh.cabang_id).trim() !== curBr) {
      return null;
    }
    return sh;
  }

  function renderDashboardView() {
    const st = S().AppState;
    const cabId = st.cabangId || 'ONS-01';
    const seeCost = S().canSeeFinancialCost();
    const curSubRaw = (st.subTabs && st.subTabs.dashboard) || dashSubTab || 'umum';
    const allowedTabs = ['umum', 'penjualan', 'persediaan'].concat(seeCost ? ['pembelian'] : []);
    dashSubTab = allowedTabs.includes(curSubRaw) ? curSubRaw : 'umum';
    if (st.subTabs) st.subTabs.dashboard = dashSubTab;

    const prof = S().getStoreProfile ? S().getStoreProfile() : {};
    const usahaLogo = prof.logo_usaha_url || './icons/ons-farma-app-icon.png';
    const usahaNama = prof.nama_usaha || 'Apotek ONS Farma';
    const pemilikNama = prof.nama_pemilik || 'Apoteker Penanggung Jawab';
    const fotoPem = prof.foto_pemilik_url || '';

    const nowDt = new Date();
    let hourNow = Number((_witaClockPos(nowDt) || {}).hour || 0);
    try {
      const hrStr = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Makassar' }).format(nowDt);
      const hrParsed = Number(hrStr);
      if (isFinite(hrParsed)) hourNow = hrParsed % 24;
    } catch (_) {}
    const greetText = hourNow < 11 ? 'Selamat Pagi' : (hourNow < 15 ? 'Selamat Siang' : (hourNow < 19 ? 'Selamat Sore' : 'Selamat Malam'));
    let fullDateLabel = '';
    try {
      fullDateLabel = nowDt.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Makassar' });
    } catch (_) {
      fullDateLabel = _witaFormatDateId(nowDt);
    }
    const todayIso = (S().witaYmd ? S().witaYmd(0) : toLocalYmd_(nowDt));
    const curWitaYr = Number(todayIso.slice(0, 4)) || Number((_witaClockPos(nowDt) || {}).year || 2026);
    const range = _getDashDateRange(nowDt);

    const allBranchSales = (st.penjualan || []).filter((p) => sameCabang_(p, cabId));
    const validSales = allBranchSales.filter((p) => !_isCancelledPosTrxStatus(p && p.status_trx));
    const returSales = allBranchSales.filter((p) => {
      const up = String(p.status_trx || '').toUpperCase();
      return up.includes('RETUR') || up === 'VOID' || up === 'DIBATALKAN';
    });
    const validTrxIds = new Set(validSales.map((p) => p.id_transaksi));

    const canPos = S().canAccessView('pos');
    const canObat = S().canAccessView('obat');
    const canPoct = S().canAccessView('pemeriksaan');
    const canGudang = S().canAccessView('gudang');
    const canDefecta = S().canAccessView('defecta');
    const canFaktur = S().canAccessView('faktur');
    const canShift = S().canAccessView('tutup-shift');
    const canFin = S().canAccessView('finance');
    const canErx = S().canAccessView('eresep-prb');
    const canOnline = S().canAccessView('omnichannel');

    const isDemoMode = (typeof API === 'function' && API() && typeof API().isDemoMode === 'function') ? API().isDemoMode() : false;
    const invStatus = _computeDashInventoryStatus(st, cabId);
    const todaySales = validSales.filter((p) => toLocalYmd_(p.tanggal) === todayIso);
    const expiredBatches = invStatus.expiredBatches;
    const nearEdBatches = invStatus.nearEdBatches;
    const warningEdCount = expiredBatches.length + nearEdBatches.length;
    const defectaCount = invStatus.defectaProducts.length;
    const activeBatches = invStatus.activeBatches;
    const branchFaktur = seeCost ? (st.fakturPbf || []).filter((f) => sameCabang_(f, cabId)) : [];
    const openFaktur = branchFaktur.filter((f) => _isValidActiveFaktur(f) && Number(f.sisa_hutang || 0) > 0);
    const apTotal = seeCost ? openFaktur.reduce((s, f) => s + Number(f.sisa_hutang || 0), 0) : 0;
    const apNearDueCount = seeCost ? openFaktur.filter((f) => f.tgl_jatuh_tempo && S().daysUntil(f.tgl_jatuh_tempo) <= 7).length : 0;
    const branchSp = seeCost ? (st.suratPesanan || []).filter((sp) => sameCabang_(sp, cabId)) : [];
    const spOpenCount = seeCost ? branchSp.filter((sp) => !['SELESAI_DITERIMA', 'DITERIMA_PENUH', 'BATAL', 'DIBATALKAN'].includes(String(sp.status_sp || '').toUpperCase())).length : 0;
    const purchAlertCount = spOpenCount + apNearDueCount;
    const invAlertCount = warningEdCount + defectaCount;

    const activeTabList = [
      { id: 'umum', label: 'Dashboard Umum', badgeTxt: '', icon: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>' },
      { id: 'penjualan', label: 'Penjualan &amp; Omzet', badgeTxt: todaySales.length > 0 ? (todaySales.length + ' nota') : '', badgeCls: 'is-emerald', icon: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>' },
      ...(seeCost ? [{ id: 'pembelian', label: 'Pembelian &amp; PBF', badgeTxt: purchAlertCount > 0 ? String(purchAlertCount) : '', badgeCls: apNearDueCount > 0 ? 'is-amber' : 'is-blue', icon: '<rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>' }] : []),
      { id: 'persediaan', label: 'Persediaan &amp; FEFO', badgeTxt: invAlertCount > 0 ? String(invAlertCount) : '', badgeCls: expiredBatches.length > 0 ? 'is-rose' : 'is-amber', icon: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>' }
    ];

    const modeBadgeHtml = `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${isDemoMode ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25' : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'}">
      <span class="w-2 h-2 rounded-full ${isDemoMode ? 'bg-amber-500' : 'bg-emerald-500'}"></span>
      <span>${isDemoMode ? 'Mode Lokal' : 'Tersinkron'}</span>
    </span>`;

    const tabBarHtml = `<div class="ons-dash-tab-nav ons-dash-4tab-bar mb-4">
      <div class="ons-dash-4tab-list flex items-center gap-1.5 py-0.5" data-count="${activeTabList.length}" role="tablist" aria-label="Sub-Menu Dashboard Apotek">
        ${activeTabList.map((tb) => `<button type="button" role="tab" aria-selected="${dashSubTab === tb.id ? 'true' : 'false'}" onclick="window.setDashboardTab('${tb.id}')" class="ons-dash-tab-btn ${dashSubTab === tb.id ? 'is-active' : ''}">
          <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${tb.icon}</svg>
          <span>${tb.label}</span>
          ${tb.badgeTxt ? `<span class="ons-dash-pill-cnt ${tb.badgeCls || ''}">${S().esc(tb.badgeTxt)}</span>` : ''}
        </button>`).join('')}
      </div>
      <div class="ons-dash-4tab-meta flex items-center justify-between md:justify-end gap-2 text-xs shrink-0">
        ${modeBadgeHtml}
        <div class="flex items-center gap-1.5">
          ${canFin && seeCost ? `<button type="button" onclick="navigateView('finance','pnl')" class="ons-btn ons-btn-ghost text-xs flex items-center gap-1 py-1 px-2.5" title="Buka Laporan Laba Rugi"><span>Laba/Rugi</span></button>` : ''}
          <button type="button" onclick="bootLoadState(true)" class="ons-btn ons-btn-ghost text-xs flex items-center gap-1.5 py-1 px-2.5" title="Segarkan Data Terbaru">
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
            <span>Segarkan</span>
          </button>
        </div>
      </div>
    </div>`;

    if (dashSubTab === 'penjualan') {
      return `<div class="space-y-4 ons-view-enter">${tabBarHtml}${renderDashboardPenjualanTab(st, cabId, seeCost, nowDt, range, validSales, returSales, canPos, canObat)}</div>`;
    }
    if (dashSubTab === 'pembelian') {
      return `<div class="space-y-4 ons-view-enter">${tabBarHtml}${renderDashboardPembelianTab(st, cabId, seeCost, nowDt, range, canDefecta, canFaktur, canFin)}</div>`;
    }
    if (dashSubTab === 'persediaan') {
      return `<div class="space-y-4 ons-view-enter">${tabBarHtml}${renderDashboardPersediaanTab(st, cabId, seeCost, nowDt, range, invStatus, canGudang, canDefecta, canFaktur)}</div>`;
    }

    // === DASHBOARD UMUM (Integrasi Kokpit Eksekutif + Analisis Toko Apotek Digital) ===
    const isPkpDash = typeof S().resolveEffectiveStatusPkp === 'function' ? (S().resolveEffectiveStatusPkp() === 'PKP') : false;
    const _saleNetOmz = (p) => (typeof S().calcSaleNetOmzet === 'function' ? S().calcSaleNetOmzet(p, isPkpDash) : Number((p && p.grand_total) || 0));
    const omzetHariIni = todaySales.reduce((s, p) => s + _saleNetOmz(p), 0);
    const omzetTotal = validSales.reduce((s, p) => s + _saleNetOmz(p), 0);
    const marginHariIni = seeCost ? todaySales.reduce((s, p) => s + _calcPosTrxLaba(st, p, isPkpDash), 0) : null;
    const marginTotal = seeCost ? validSales.reduce((s, p) => s + _calcPosTrxLaba(st, p, isPkpDash), 0) : null;
    const marginDenom = omzetTotal > 0 ? omzetTotal : omzetHariIni;
    const marginNum = omzetTotal > 0 ? (marginTotal || 0) : (marginHariIni || 0);
    const marginPct = seeCost && marginDenom > 0 ? Math.round((marginNum / marginDenom) * 100) : 0;

    const openPiutang = (st.piutangPelanggan || []).filter((pt) => sameCabang_(pt, cabId) && String(pt.status_piutang || '') !== 'LUNAS' && Number(pt.sisa_piutang || 0) > 0);
    const piutangTotal = openPiutang.reduce((s, pt) => s + Number(pt.sisa_piutang || 0), 0);

    const erxAntre = (st.rekamKlinis || []).filter((r) => {
      const sk = String(r.status_klinis || '').toUpperCase();
      return sameCabang_(r, cabId) && (sk.includes('ANTRIAN') || sk.includes('MENUNGGU'));
    }).length;
    const prbUrgentCount = (st.members || []).filter((m) => m.tgl_habis_obat && S().daysUntil(m.tgl_habis_obat) <= 5).length;

    const branchOnline = (st.omnichannelOrders || []).filter((o) => sameCabang_(o, cabId));
    const onlinePendingCount = branchOnline.filter((o) => _OMNI_PENDING_STATUSES.has(String(o.status_order || '').trim().toUpperCase())).length;

    const branchPoct = (st.pemeriksaanPasien || []).filter((px) => sameCabang_(px, cabId));
    const poctTodayCount = branchPoct.filter((px) => toLocalYmd_(px.tanggal) === todayIso).length;

    const branchCold = (st.coldChain || [])
      .filter((c) => sameCabang_(c, cabId))
      .slice()
      .sort((a, b) => (new Date(a.timestamp || 0).getTime() || 0) - (new Date(b.timestamp || 0).getTime() || 0));
    const latestCold = branchCold.length ? branchCold[branchCold.length - 1] : null;
    const activeShift = _getActiveBranchShift(st);
    const totalPoinMember = validSales.reduce((a, b) => a + Number(b.poin_didapat || 0), 0);

    const auditSys = S().getAuditSystem ? S().getAuditSystem() : { apj_nama: 'Apoteker Penanggung Jawab', kasir_nama: 'Kasir Operasional', items: [] };
    const auditItems = Array.isArray(auditSys.items) ? auditSys.items : [];
    const auditChecked = auditItems.filter((it) => it.checked).length;
    const auditPct = auditItems.length ? Math.round((auditChecked / auditItems.length) * 100) : 100;
    const stockScore = Math.max(40, Math.min(100, 100 - warningEdCount * 4 - defectaCount * 3));
    const readiness = Math.max(55, Math.min(100, Math.round((stockScore * 0.65) + (auditPct * 0.35))));
    const dashArray = Math.round((readiness / 100) * 251.2);

    const salesByDay = new Map();
    for (let i = 0; i < validSales.length; i++) {
      const p = validSales[i];
      const dKey = toLocalYmd_(p.tanggal);
      if (!dKey) continue;
      let a = salesByDay.get(dKey);
      if (!a) { a = []; salesByDay.set(dKey, a); }
      a.push(p);
    }
    const fakturByDay = new Map();
    const rawFakturList = st.fakturPbf || [];
    for (let i = 0; i < rawFakturList.length; i++) {
      const f = rawFakturList[i];
      if (!sameCabang_(f, cabId) || !_isValidActiveFaktur(f)) continue;
      const fDtRaw = f.tgl_faktur || f.tanggal_faktur || f.created_at || '';
      const dKey = fDtRaw ? toLocalYmd_(fDtRaw) : '';
      if (!dKey) continue;
      let a = fakturByDay.get(dKey);
      if (!a) { a = []; fakturByDay.set(dKey, a); }
      a.push(f);
    }
    const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const days = [];
    const omzSeries = [];
    const labaSeries = [];
    const trxSeries = [];
    const apSeries = [];
    for (let offset = 6; offset >= 0; offset--) {
      const iso = _shiftLocalYmd(todayIso, -offset);
      const wd = new Date(iso + 'T12:00:00Z').getUTCDay();
      days.push(offset === 0 ? 'Hari Ini' : dayNames[wd]);
      const daySales = salesByDay.get(iso) || [];
      let dayOmz = 0;
      let dayLaba = 0;
      for (let j = 0; j < daySales.length; j++) {
        dayOmz += _saleNetOmz(daySales[j]);
        if (seeCost) dayLaba += _calcPosTrxLaba(st, daySales[j], isPkpDash);
      }
      omzSeries.push(dayOmz);
      labaSeries.push(dayLaba);
      trxSeries.push(daySales.length);
      const dayFaktur = fakturByDay.get(iso) || [];
      let dayAp = 0;
      for (let j = 0; j < dayFaktur.length; j++) {
        dayAp += Number(dayFaktur[j].netto_hutang || 0);
      }
      apSeries.push(dayAp);
    }
    const maxVal = Math.max(...omzSeries, 100000);
    const total7Hari = omzSeries.reduce((a, b) => a + b, 0);
    const avg7Hari = Math.round(total7Hari / 7);
    const trendCoords = omzSeries.map((val, idx) => {
      const x = 15 + idx * 45;
      const y = 44 - Math.round((Number(val || 0) / maxVal) * 34);
      return `${x},${y}`;
    }).join(' ');

    const payTotals = {};
    validSales.forEach((p) => {
      const mt = String(p.metode_bayar || 'TUNAI').toUpperCase();
      payTotals[mt] = (payTotals[mt] || 0) + _saleNetOmz(p);
    });
    const payRows = Object.keys(payTotals).map((k) => ({ name: k, total: payTotals[k] })).sort((a, b) => b.total - a.total);
    const payDenom = payRows.reduce((s, r) => s + r.total, 0) || 1;
    const payColors = { TUNAI: '#10B981', QRIS: '#0066FE', TRANSFER: '#0284C7', SPLIT: '#F59E0B', TEMPO: '#D97706', PIUTANG: '#D97706' };

    const dashObatMap = S().getMasterObatMap ? S().getMasterObatMap() : null;
    const soldMap = {};
    (st.detailPenjualan || []).forEach((d) => {
      if (!d.id_transaksi || !validTrxIds.has(d.id_transaksi)) return;
      const soldQ = Number(d.qty || 1);
      const q = Math.max(0, soldQ - Number(d.qty_retur || 0));
      if (q <= 0) return;
      const key = d.id_obat || d.nama_dagang;
      if (!key) return;
      if (!soldMap[key]) {
        const ob = d.id_obat ? (dashObatMap ? dashObatMap.get(d.id_obat) : st.masterObat.find((o) => o.id_obat === d.id_obat)) : null;
        soldMap[key] = { id_obat: d.id_obat || '', nama: d.nama_dagang || (ob && ob.nama_dagang) || key, qty: 0, omz: 0 };
      }
      const rawSub = (d.subtotal_item !== undefined && d.subtotal_item !== null && d.subtotal_item !== '') ? Number(d.subtotal_item) : (soldQ * Number(d.harga_jual || 0));
      const sub = soldQ > 0 ? Math.round(rawSub * (q / soldQ)) : 0;
      soldMap[key].qty += q;
      soldMap[key].omz += sub;
    });
    const topObatList = Object.values(soldMap).sort((a, b) => b.qty - a.qty).slice(0, 5);
    const activeUserDisplay = (S().getRole() === 'Pemilik' ? pemilikNama : ((st.user && st.user.nama_lengkap) || pemilikNama));
    const vsAvgPct = avg7Hari > 0 && omzetHariIni > 0 ? Math.round(((omzetHariIni - avg7Hari) / avg7Hari) * 100) : null;
    const topMaxQty = topObatList.length ? Math.max(1, Number(topObatList[0].qty || 1)) : 1;

    // Ringkasan Penjualan Berbasis Rentang Waktu (Apotek Digital)
    const rangeValidSales = validSales.filter((p) => _inDashRange(p.tanggal, range));
    const rangeReturSales = returSales.filter((p) => _inDashRange(p.tgl_retur || p.tanggal, range));
    const rangeSalesSum = rangeValidSales.reduce((s, p) => s + _saleNetOmz(p), 0);
    const rangeProfitSum = seeCost ? rangeValidSales.reduce((s, p) => s + _calcPosTrxLaba(st, p, isPkpDash), 0) : 0;
    const rangeProfitPct = (seeCost && rangeSalesSum > 0) ? Math.round((rangeProfitSum / rangeSalesSum) * 1000) / 10 : 0;
    const rangeReturSum = rangeReturSales.reduce((s, p) => s + _calcPosTrxReturNominal(st, p), 0);
    const rangeLostSales = _getDashLostSales(range);
    const rangeLostQty = rangeLostSales.reduce((s, l) => s + Number(l.qty || 1), 0);

    // Analisis Toko: Freq Jam (7 hari terakhir) & Freq Hari (4 pekan terakhir)
    const sevenDaysRange = { startYmd: _shiftLocalYmd(todayIso, -6), endYmd: todayIso };
    const sales7d = validSales.filter((p) => _inDashRange(p.tanggal, sevenDaysRange));
    const hourBuckets = [
      { label: '07-09', shortLabel: '07-09', cnt: 0, hFrom: 0, hTo: 9 },
      { label: '10-12', shortLabel: '10-12', cnt: 0, hFrom: 10, hTo: 12 },
      { label: '13-15', shortLabel: '13-15', cnt: 0, hFrom: 13, hTo: 15 },
      { label: '16-18', shortLabel: '16-18', cnt: 0, hFrom: 16, hTo: 18 },
      { label: '19-21', shortLabel: '19-21', cnt: 0, hFrom: 19, hTo: 21 },
      { label: '22+', shortLabel: '22+', cnt: 0, hFrom: 22, hTo: 23 }
    ];
    const _extractWitaHour = (rawDtStr) => {
      const rawDt = String(rawDtStr || '').trim();
      if (!/[T ]\d{2}:\d{2}/.test(rawDt)) return null;
      if (rawDt.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(rawDt)) {
        const dtObj = new Date(rawDt);
        if (!isNaN(dtObj.getTime())) {
          try {
            const p = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Makassar' }).format(dtObj);
            const h = Number(p);
            if (isFinite(h)) return h % 24;
          } catch (_) {
            const cw = _witaClockPos(dtObj);
            return cw ? Number(cw.hour) : null;
          }
        }
      }
      const m = /(?:T| )(\d{2}):/.exec(rawDt);
      return m ? Number(m[1]) : null;
    };
    sales7d.forEach((p) => {
      const hr = _extractWitaHour(p.tanggal || p.created_at);
      if (hr === null) return;
      const bk = hourBuckets.find((b) => hr >= b.hFrom && hr <= b.hTo);
      if (bk) bk.cnt += 1;
    });

    const fourWeeksRange = { startYmd: _shiftLocalYmd(todayIso, -27), endYmd: todayIso };
    const sales4w = validSales.filter((p) => _inDashRange(p.tanggal, fourWeeksRange));
    const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];
    const weekdayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const weekdayBuckets = weekdayOrder.map((wd) => ({ wd, label: weekdayNames[wd], shortLabel: weekdayNames[wd], cnt: 0 }));
    sales4w.forEach((p) => {
      const dt = new Date(toLocalYmd_(p.tanggal) + 'T12:00:00Z');
      const bk = weekdayBuckets.find((b) => b.wd === dt.getUTCDay());
      if (bk) bk.cnt += 1;
    });

    // Performa KPI Karyawan per Tahun
    const yearSales = validSales.filter((p) => toLocalYmd_(p.tanggal).startsWith(String(dashKpiYear)));
    const staffMap = {};
    (st.staffDirectory || []).forEach((u) => {
      const id = String(u.id_user || u.username || u.nama_lengkap || '');
      if (id) staffMap[id] = { label: u.nama_lengkap || u.username || id, shortLabel: String(u.nama_lengkap || id).split(' ')[0].slice(0, 10), trx: 0, omz: 0 };
    });
    yearSales.forEach((p) => {
      const key = String(p.kasir_id || p.dibuat_oleh || 'Kasir');
      if (!staffMap[key]) {
        staffMap[key] = { label: key, shortLabel: key.split(' ')[0].slice(0, 10), trx: 0, omz: 0 };
      }
      staffMap[key].trx += 1;
      staffMap[key].omz += _saleNetOmz(p);
    });
    const kpiStaffRows = Object.values(staffMap).sort((a, b) => b.trx - a.trx || b.omz - a.omz);

    // Tipe Produk breakdown
    const bpomCounts = {};
    (st.masterObat || []).forEach((o) => {
      const g = String(o.golongan_bpom || 'BEBAS').toUpperCase();
      bpomCounts[g] = (bpomCounts[g] || 0) + 1;
    });
    const bpomSummary = Object.keys(bpomCounts).slice(0, 4).map((g) => `${g}: ${bpomCounts[g]}`).join(' • ') || 'Belum ada produk';

    const opsTiles = [
      canOnline ? {
        title: 'Pesanan E-Apotek / WA',
        value: onlinePendingCount + ' Perlu Proses',
        valCls: onlinePendingCount ? 'text-blue-600' : '',
        badge: branchOnline.length + ' total',
        badgeCls: 'bpom-terbatas',
        icoBg: 'bg-blue-500/10 text-blue-600',
        ico: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
        onClick: `navigateView('omnichannel','')`
      } : {
        title: 'Pelayanan Kasir POS',
        value: todaySales.length + ' Nota Hari Ini',
        valCls: 'text-blue-600',
        badge: validSales.length + ' total',
        badgeCls: 'bpom-terbatas',
        icoBg: 'bg-blue-500/10 text-blue-600',
        ico: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h8M6 12h12M6 16h6"/>',
        onClick: canPos ? `navigateView('pos','kasir')` : ''
      },
      {
        title: 'Pemeriksaan Kesehatan',
        value: poctTodayCount + ' Hari Ini',
        valCls: 'text-emerald-700 dark:text-emerald-400',
        badge: branchPoct.length + ' riwayat',
        badgeCls: 'bpom-bebas',
        icoBg: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
        ico: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
        onClick: canPoct ? `navigateView('pemeriksaan','semua')` : ''
      },
      {
        title: seeCost ? 'Surat Pesanan PBF' : 'Katalog Produk Aktif',
        value: seeCost ? (spOpenCount + ' SP Terbuka') : (st.masterObat.length + ' Produk'),
        valCls: '',
        badge: seeCost ? (branchSp.length + ' SP') : (activeBatches.length + ' batch'),
        badgeCls: seeCost && spOpenCount ? 'bpom-prekursor' : 'bpom-bebas',
        icoBg: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
        ico: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
        onClick: seeCost && canDefecta ? `navigateView('defecta','sp')` : (!seeCost && canObat ? `navigateView('obat','obat')` : '')
      },
      {
        title: 'Monitor Suhu (Ruang &amp; Kulkas)',
        value: latestCold ? (Number(latestCold.suhu_celcius || 0).toFixed(1) + '&deg;C') : 'Belum Dicatat',
        valCls: latestCold ? (String(latestCold.status_alarm || 'NORMAL') !== 'NORMAL' ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400') : 'text-amber-700 dark:text-amber-400',
        badge: latestCold ? S().esc(latestCold.status_alarm || 'NORMAL') : 'Catat Suhu',
        badgeCls: latestCold && String(latestCold.status_alarm || 'NORMAL') !== 'NORMAL' ? 'bpom-keras' : (latestCold ? 'bpom-bebas' : 'bpom-prekursor'),
        icoBg: latestCold && String(latestCold.status_alarm || 'NORMAL') !== 'NORMAL' ? 'bg-red-500/10 text-red-700 dark:text-red-400' : 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
        ico: '<path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0Z"/>',
        onClick: canGudang ? `navigateView('gudang','coldchain')` : ''
      }
    ];

    const canKlinisErx = S().canAccessView('klinis');
    const priorityItems = [
      {
        label: 'Batch Kadaluarsa &amp; Near ED (&le;90h)',
        count: warningEdCount,
        dotCls: warningEdCount ? 'bg-red-500' : 'bg-emerald-500',
        pillCls: warningEdCount ? 'bg-red-500/15 text-red-600' : 'bg-slate-500/10 text-slate-500',
        onClick: canGudang ? `navigateView('gudang','batch')` : ''
      },
      {
        label: 'Item Defecta / Stok Menipis',
        count: defectaCount,
        dotCls: defectaCount ? 'bg-amber-500' : 'bg-emerald-500',
        pillCls: defectaCount ? 'bg-amber-500/15 text-amber-600' : 'bg-slate-500/10 text-slate-500',
        onClick: seeCost && canDefecta ? `navigateView('faktur','defecta')` : (canGudang ? `navigateView('gudang','batch')` : '')
      },
      ...(seeCost || canKlinisErx ? [{
        label: 'Antrean Validasi E-Resep APJ',
        count: erxAntre,
        dotCls: 'bg-blue-500',
        pillCls: 'bg-blue-500/15 text-blue-600',
        onClick: canKlinisErx ? `navigateView('klinis','erx')` : ''
      }] : []),
      {
        label: 'Pasien Kontrol Refill (&le;5 hari)',
        count: prbUrgentCount,
        dotCls: prbUrgentCount ? 'bg-blue-500' : 'bg-slate-400',
        pillCls: 'bg-blue-500/15 text-blue-600',
        onClick: (canObat || S().canAccessView('kontak') || canKlinisErx) ? `navigateView('obat','pelanggan')` : ''
      }
    ];
    if (canOnline) {
      priorityItems.push({
        label: 'Pesanan E-Apotek / WA Perlu Proses',
        count: onlinePendingCount,
        dotCls: onlinePendingCount ? 'bg-emerald-500' : 'bg-slate-400',
        pillCls: 'bg-emerald-500/15 text-emerald-600',
        onClick: `navigateView('omnichannel','')`
      });
    }
    if (seeCost && canFin) {
      priorityItems.push({
        label: 'Tagihan PBF Tempo (&le;7h) &amp; Piutang',
        count: apNearDueCount + openPiutang.length,
        dotCls: (apNearDueCount + openPiutang.length) ? 'bg-amber-500' : 'bg-emerald-500',
        pillCls: 'bg-amber-500/15 text-amber-600',
        onClick: `navigateView('finance','${openPiutang.length && !apNearDueCount ? 'piutang' : 'hutang'}')`
      });
    }

    return `<div class="space-y-4 sm:space-y-5 ons-view-enter">
      ${tabBarHtml}

      <!-- Executive Medical Hero Cockpit -->
      <div class="ons-dash-hero space-y-3">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3.5 min-w-0">
          <div class="flex items-start gap-3 sm:gap-3.5 min-w-0">
            <div class="relative shrink-0 pt-0.5">
              <img src="${S().esc(S().safeUrl ? S().safeUrl(fotoPem && S().getRole() === 'Pemilik' ? fotoPem : usahaLogo, './icons/ons-farma-app-icon.png') : (fotoPem && S().getRole() === 'Pemilik' ? fotoPem : usahaLogo))}" alt="${S().esc(usahaNama)}" class="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border-2 border-white/40 dark:border-slate-500/60 shadow-lg object-cover bg-white/95 dark:bg-slate-800/90 p-0.5"/>
              <span class="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full ${activeShift ? 'bg-emerald-400' : 'bg-amber-400'} border-2 border-[#0A192F]" title="${activeShift ? 'Shift Kasir Terbuka' : 'Shift Belum Dibuka'}"></span>
            </div>
            <div class="flex-1 min-w-0 space-y-1">
              <h1 class="text-lg sm:text-[22px] font-extrabold tracking-tight leading-snug break-words text-white">${greetText}, ${S().esc(activeUserDisplay)}</h1>
              <div class="flex flex-wrap items-center gap-1.5 text-xs text-sky-100/90">
                <span class="font-semibold text-white">${S().esc(usahaNama)}</span>
                <span aria-hidden="true">&bull;</span>
                <span>${S().esc(fullDateLabel)}</span>
                <span aria-hidden="true">&bull;</span>
                <span>${(S().isMultiBranchEnabled && S().isMultiBranchEnabled()) ? ('Cabang ' + S().esc(cabId)) : 'Outlet Utama'} &bull; ${S().esc(S().getRole())}</span>
                ${canShift ? `<button type="button" onclick="navigateView('pos','tutup-shift')" class="ml-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${activeShift ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/35' : 'bg-amber-400/20 text-amber-100 border border-amber-300/35'} cursor-pointer hover:bg-white/20 transition-colors">${activeShift ? 'Shift Aktif: ' + S().esc(activeShift.kasir_nama || activeShift.id_shift || 'Buka') : 'Shift Belum Dibuka'}</button>` : ''}
              </div>
              <div class="flex flex-wrap items-center gap-2 text-xs text-sky-100/90">
                <span>${prof.no_sia ? 'SIA: ' + S().esc(prof.no_sia) : 'Izin SIA belum diisi'}</span>
                <span aria-hidden="true">&bull;</span>
                <span>${S().esc(prof.jam_operasional || 'Siap Melayani')}</span>
              </div>
            </div>
          </div>
          <!-- Primary Hero Actions -->
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            ${canPos ? `<button type="button" onclick="navigateView('pos','kasir')" class="ons-dash-hero-btn ons-dash-hero-btn-primary shadow-lg"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h8M6 12h12M6 16h6"/></svg><span>Kasir POS <span class="ons-kbd-desktop opacity-85">(F2)</span></span></button>` : ''}
            ${seeCost ? `<button type="button" onclick="window.openOwnerDailyDigestModal()" class="ons-dash-hero-btn bg-emerald-500/25 hover:bg-emerald-500/35 text-white border-emerald-300/35" title="Kirim Rekap Harian ke WA Pemilik"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span>Rekap WA</span></button>` : ''}
          </div>
        </div>

        <div class="pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-1.5">
            ${canFaktur && seeCost ? `<button type="button" onclick="navigateView('faktur','faktur')" class="ons-dash-hero-btn text-xs py-1 px-2.5">+ Faktur PBF</button>` : ''}
            ${canDefecta && seeCost ? `<button type="button" onclick="navigateView('defecta','sp')" class="ons-dash-hero-btn text-xs py-1 px-2.5">+ Surat Pesanan</button>` : ''}
            ${canGudang && S().canAccessSubTab('gudang', 'opname') ? `<button type="button" onclick="navigateView('gudang','opname')" class="ons-dash-hero-btn text-xs py-1 px-2.5">+ Stok Opname</button>` : ''}
            ${canPoct ? `<button type="button" onclick="navigateView('pemeriksaan','semua')" class="ons-dash-hero-btn text-xs py-1 px-2.5">Pemeriksaan POCT</button>` : ''}
          </div>
          <div class="flex items-center gap-1.5">
            ${seeCost ? (() => {
              const bk = S().getLastBackupInfo ? S().getLastBackupInfo() : { isOverdue: false, label: '-' };
              return `<button type="button" onclick="window.runQuickBackupNow()" class="ons-dash-hero-btn text-xs py-1 px-2.5 ${bk.isOverdue ? 'bg-amber-500/25 border-amber-300/45' : ''}" title="Backup Data (Terakhir: ${S().esc(bk.label)})"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span>Backup Data</span>${bk.isOverdue ? '<span class="px-1.5 py-0.5 rounded-full bg-amber-300/90 dark:bg-amber-400/25 text-slate-900 dark:text-amber-200 border border-amber-400/40 text-xs font-extrabold">Perlu</span>' : ''}</button>`;
            })() : ''}
            <button type="button" onclick="if(window.openCommandPalette)window.openCommandPalette()" class="ons-dash-hero-btn text-xs py-1 px-2.5 md:hidden" title="Cari Cepat"><span>Cari</span></button>
          </div>
        </div>
      </div>

      ${st.masterObat.length === 0 ? `<div class="ons-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-start gap-3 min-w-0">
          <span class="w-8 h-8 rounded-xl bg-blue-500/12 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg></span>
          <div class="min-w-0">
            <div class="font-bold text-xs sm:text-sm">Belum Ada Produk Obat di ${(S().isMultiBranchEnabled && S().isMultiBranchEnabled()) ? 'Katalog Cabang Ini' : 'Katalog Apotek Ini'}</div>
            <p class="text-[11.5px] leading-snug mt-0.5" style="color:var(--ons-text-soft)">Tambahkan daftar obat melalui <b>Master Katalog Obat</b> atau terima barang lewat <b>Faktur Masuk</b> agar POS &amp; pantauan stok langsung aktif.</p>
          </div>
        </div>
        ${canObat ? `<button type="button" onclick="navigateView('obat')" class="ons-btn ons-btn-primary text-xs shrink-0 w-full sm:w-auto">Buka Master Katalog Obat</button>` : ''}
      </div>` : ''}

      <!-- 4 Executive Glance Tiles: Database & Status Persediaan -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="ons-glance-tile cursor-pointer" onclick="navigateView('gudang','batch')">
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="text-xs font-bold uppercase tracking-wider leading-tight" style="color:var(--ons-text-soft)">${seeCost ? 'Total Nilai Aset Stok' : 'Total Stok Fisik'}</span>
            <span class="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-sky-400 flex items-center justify-center shrink-0"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/></svg></span>
          </div>
          <div class="text-lg sm:text-xl font-extrabold font-mono-num text-slate-900 dark:text-white leading-tight">${seeCost ? S().rp(invStatus.totalNilaiAset || 0) : `${activeBatches.reduce((s, b) => s + Number(b.qty_sisa || 0), 0).toLocaleString('id-ID')} Unit`}</div>
        </div>

        <div class="ons-glance-tile cursor-pointer" onclick="window.openDashLostSaleModal()">
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="text-xs font-bold uppercase tracking-wider leading-tight" style="color:var(--ons-text-soft)">Penjualan Tertolak</span>
            <span class="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg></span>
          </div>
          <div class="text-lg sm:text-xl font-extrabold font-mono-num text-slate-900 dark:text-white leading-tight">${_getDashLostSales().length} Item</div>
        </div>

        <div class="ons-glance-tile cursor-pointer" onclick="navigateView('obat','pelanggan')">
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="text-xs font-bold uppercase tracking-wider leading-tight" style="color:var(--ons-text-soft)">Pelanggan / CRM</span>
            <span class="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span>
          </div>
          <div class="text-lg sm:text-xl font-extrabold font-mono-num text-slate-900 dark:text-white leading-tight">${st.members.length} Member</div>
        </div>

        ${S().canAccessSubTab('kontak', 'supplier') ? `<div class="ons-glance-tile cursor-pointer" onclick="navigateView('kontak','supplier')">
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="text-xs font-bold uppercase tracking-wider leading-tight" style="color:var(--ons-text-soft)">Distributor &amp; Mitra</span>
            <span class="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-sky-400 flex items-center justify-center shrink-0"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9h1"/><path d="M9 13h1"/></svg></span>
          </div>
          <div class="text-lg sm:text-xl font-extrabold font-mono-num text-slate-900 dark:text-white leading-tight">${st.supplierPbf.length} PBF &bull; ${(st.masterDokter || st.dokterPerujuk || []).length} Dokter</div>
        </div>` : `<div class="ons-glance-tile cursor-pointer" onclick="navigateView('kontak','dokter')">
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="text-xs font-bold uppercase tracking-wider leading-tight" style="color:var(--ons-text-soft)">Dokter Mitra</span>
            <span class="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-sky-400 flex items-center justify-center shrink-0"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9h1"/><path d="M9 13h1"/></svg></span>
          </div>
          <div class="text-lg sm:text-xl font-extrabold font-mono-num text-slate-900 dark:text-white leading-tight">${(st.masterDokter || st.dokterPerujuk || []).length} Dokter</div>
        </div>`}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div class="ons-kpi-card" ${canPos ? `onclick="navigateView('pos','riwayat')"` : ''}>
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Omzet Penjualan Hari Ini</div>
              <div class="flex items-baseline justify-between gap-2 mt-2">
                <div class="text-xl lg:text-2xl font-extrabold font-mono-num text-blue-700 dark:text-sky-400 tracking-tight leading-tight break-words">${S().rp(omzetHariIni)}</div>
                <div class="shrink-0 pt-0.5" title="Tren Omzet 7 Hari">${S().renderSparklineSvg ? S().renderSparklineSvg(omzSeries, { color: '#1D4ED8', id: 'spk-omz-dash', width: 76, height: 24 }) : ''}</div>
              </div>
            </div>
            <span class="ons-kpi-ico bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-sky-400 font-extrabold text-[15px] tracking-tight shrink-0" aria-hidden="true">Rp</span>
          </div>
        </div>

        ${seeCost ? `<div class="ons-kpi-card" ${canFin ? `onclick="navigateView('finance','pnl')"` : ''}>
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Total Laba Penjualan</div>
              <div class="flex items-baseline justify-between gap-2 mt-2">
                <div class="text-xl lg:text-2xl font-extrabold font-mono-num ${(marginTotal || 0) >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'} tracking-tight leading-tight break-words">${S().rp(marginTotal || 0)}</div>
                <div class="shrink-0 pt-0.5" title="Tren Margin Laba 7 Hari">${S().renderSparklineSvg ? S().renderSparklineSvg(labaSeries, { color: '#059669', id: 'spk-laba-dash', width: 76, height: 24 }) : ''}</div>
              </div>
            </div>
            <span class="ons-kpi-ico bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 font-extrabold text-xs tracking-tight shrink-0" aria-hidden="true">${marginPct}%</span>
          </div>
        </div>` : `<div class="ons-kpi-card" ${canPoct ? `onclick="navigateView('pemeriksaan','semua')"` : ''}>
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Pemeriksaan Pasien (POCT)</div>
              <div class="flex items-baseline justify-between gap-2 mt-2">
                <div class="text-xl lg:text-2xl font-extrabold font-mono-num text-emerald-700 dark:text-emerald-400 tracking-tight leading-tight">${poctTodayCount} Pasien</div>
                <div class="shrink-0 pt-0.5" title="Tren Transaksi 7 Hari">${S().renderSparklineSvg ? S().renderSparklineSvg(trxSeries, { color: '#059669', id: 'spk-poct-dash', width: 76, height: 24 }) : ''}</div>
              </div>
            </div>
            <span class="ons-kpi-ico bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shrink-0"><svg viewBox="0 0 24 24"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg></span>
          </div>
        </div>`}

        <div class="ons-kpi-card" ${canGudang ? `onclick="navigateView('gudang','batch')"` : ''}>
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Kesehatan Stok &amp; FEFO</div>
              <div class="flex items-baseline justify-between gap-2 mt-2">
                <div class="text-xl lg:text-2xl font-extrabold font-mono-num tracking-tight whitespace-nowrap ${warningEdCount ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}">${warningEdCount} Batch ED</div>
                <div class="shrink-0 pt-0.5" title="Tren Transaksi Penjualan 7 Hari">${S().renderSparklineSvg ? S().renderSparklineSvg(trxSeries, { color: warningEdCount ? '#DC2626' : '#059669', id: 'spk-trx-dash', width: 76, height: 24 }) : ''}</div>
              </div>
            </div>
            <span class="ons-kpi-ico bg-slate-100 dark:bg-slate-800 ${warningEdCount ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'} shrink-0"><svg viewBox="0 0 24 24"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/></svg></span>
          </div>
        </div>

        ${seeCost ? `<div class="ons-kpi-card" ${canFin ? `onclick="navigateView('finance','hutang')"` : ''}>
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Hutang PBF (${openFaktur.length} faktur)</div>
              <div class="flex items-baseline justify-between gap-2 mt-2">
                <div class="text-xl lg:text-2xl font-extrabold font-mono-num text-amber-700 dark:text-amber-400 tracking-tight leading-tight break-words">${S().rp(apTotal)}</div>
                <div class="shrink-0 pt-0.5" title="Tren Tagihan PBF">${S().renderSparklineSvg ? S().renderSparklineSvg(apSeries, { color: '#D97706', id: 'spk-ap-dash', width: 76, height: 24 }) : ''}</div>
              </div>
            </div>
            <span class="ons-kpi-ico bg-slate-100 dark:bg-slate-800 text-amber-700 dark:text-amber-400 shrink-0"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 10h10M7 14h6"/></svg></span>
          </div>
        </div>` : `<div class="ons-kpi-card" ${canShift ? `onclick="navigateView('pos','tutup-shift')"` : ''}>
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Status Shift Kasir</div>
              <div class="flex items-baseline justify-between gap-2 mt-2">
                <div class="text-2xl font-extrabold font-mono-num tracking-tight ${activeShift ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}">${activeShift ? 'Shift Buka' : 'Belum Buka'}</div>
                <div class="shrink-0 pt-0.5" title="Tren Transaksi 7 Hari">${S().renderSparklineSvg ? S().renderSparklineSvg(trxSeries, { color: '#D97706', id: 'spk-shift-dash', width: 76, height: 24 }) : ''}</div>
              </div>
              ${activeShift ? (activeShift._blind_masked ? '<div class="text-xs font-semibold text-amber-700 dark:text-amber-400 mt-1">Blind Count</div>' : `<div class="text-xs font-semibold font-mono-num mt-1" style="color:var(--ons-text-soft)">Modal awal ${S().rp(activeShift.modal_awal || 0)}</div>`) : ''}
            </div>
            <span class="ons-kpi-ico bg-slate-100 dark:bg-slate-800 text-amber-700 dark:text-amber-400 shrink-0"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></span>
          </div>
        </div>`}
      </div>

      ${seeCost && S().getOwnerLeakageRadar ? (() => {
        const winDays = Number(global._onsLeakageDays || 1);
        const rad = S().getOwnerLeakageRadar(winDays);
        const periodLbl = winDays === 1 ? 'Hari Ini' : `${winDays} Hari Terakhir`;
        const c1 = rad.diskonRugi.length;
        const c2 = rad.returVoid.length;
        const c3 = rad.stokKurangManual.length;
        const c4 = rad.selisihShift.length;
        return `<div class="ons-card p-4 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span class="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${rad.totalAlerts > 0 ? 'bg-amber-500/12 text-amber-600 dark:text-amber-400' : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'}">
                ${rad.totalAlerts > 0
                  ? '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>'
                  : '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>'}
              </span>
              <div>
                <div class="font-extrabold text-xs flex flex-wrap items-center gap-2">
                  <span>Radar Anti-Kebocoran (Pengawasan Pemilik)</span>
                  <span class="badge-bpom ${rad.totalAlerts > 0 ? 'bpom-prekursor' : 'bpom-bebas'} text-xs">${rad.totalAlerts > 0 ? `${rad.totalAlerts} Temuan (${periodLbl})` : `Aman (${periodLbl})`}</span>
                </div>
                <div class="text-xs" style="color:var(--ons-text-soft)">${rad.totalAlerts > 0 ? 'Pilih kategori di bawah untuk melihat detail transaksi sensitif, retur, penyesuaian stok, atau selisih laci kasir.' : 'Tidak ada diskon tidak wajar/rugi, retur kasir, pengurangan stok manual, maupun selisih laci kasir pada periode ini.'}</div>
              </div>
            </div>
            <div class="inline-flex rounded-lg border p-0.5 text-xs" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
              <button type="button" onclick="window.setLeakageRadarDays(1)" class="px-2.5 py-1 rounded-md font-semibold ${winDays === 1 ? 'bg-blue-600 text-white' : ''}">Hari Ini</button>
              <button type="button" onclick="window.setLeakageRadarDays(7)" class="px-2.5 py-1 rounded-md font-semibold ${winDays === 7 ? 'bg-blue-600 text-white' : ''}">7 Hari</button>
            </div>
          </div>
          ${rad.totalAlerts > 0 ? `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 pt-2.5 border-t text-xs" style="border-color:var(--ons-border)">
            <button type="button" onclick="window.openAntiKebocoranDetailModal('diskonRugi')" class="text-left px-3 py-2 rounded-lg transition hover:bg-slate-50 dark:hover:bg-slate-800">
              <div class="flex items-center gap-1.5 text-xs font-bold ${c1 > 0 ? 'text-red-700 dark:text-red-400' : ''}" style="${c1 > 0 ? '' : 'color:var(--ons-text-soft)'}"><span class="w-2 h-2 rounded-full shrink-0 ${c1 > 0 ? 'bg-red-500' : 'bg-emerald-500'}"></span>Diskon Besar / Rugi</div>
              <div class="text-sm font-extrabold font-mono-num mt-0.5 ${c1 > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}">${c1} Transaksi</div>
              <div class="text-xs truncate" style="color:var(--ons-text-soft)">Diskon &ge;15% atau Laba &lt; Rp 0</div>
            </button>
            <button type="button" onclick="window.openAntiKebocoranDetailModal('returVoid')" class="text-left px-3 py-2 rounded-lg transition hover:bg-slate-50 dark:hover:bg-slate-800">
              <div class="flex items-center gap-1.5 text-xs font-bold ${c2 > 0 ? 'text-amber-700 dark:text-amber-400' : ''}" style="${c2 > 0 ? '' : 'color:var(--ons-text-soft)'}"><span class="w-2 h-2 rounded-full shrink-0 ${c2 > 0 ? 'bg-amber-500' : 'bg-emerald-500'}"></span>Retur / Batal Kasir</div>
              <div class="text-sm font-extrabold font-mono-num mt-0.5 ${c2 > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}">${c2} Nota</div>
              <div class="text-xs truncate" style="color:var(--ons-text-soft)">Total ${S().rp(rad.returVoid.reduce((s, x) => s + Number(x.nominal || 0), 0))}</div>
            </button>
            <button type="button" onclick="window.openAntiKebocoranDetailModal('stokKurangManual')" class="text-left px-3 py-2 rounded-lg transition hover:bg-slate-50 dark:hover:bg-slate-800">
              <div class="flex items-center gap-1.5 text-xs font-bold ${c3 > 0 ? 'text-sky-700 dark:text-sky-400' : ''}" style="${c3 > 0 ? '' : 'color:var(--ons-text-soft)'}"><span class="w-2 h-2 rounded-full shrink-0 ${c3 > 0 ? 'bg-sky-500' : 'bg-emerald-500'}"></span>Stok Kurang Manual</div>
              <div class="text-sm font-extrabold font-mono-num mt-0.5 ${c3 > 0 ? 'text-sky-700 dark:text-sky-400' : 'text-emerald-700 dark:text-emerald-400'}">${c3} Catatan</div>
              <div class="text-xs truncate" style="color:var(--ons-text-soft)">Penyesuaian / selisih opname (-)</div>
            </button>
            <button type="button" onclick="window.openAntiKebocoranDetailModal('selisihShift')" class="text-left px-3 py-2 rounded-lg transition hover:bg-slate-50 dark:hover:bg-slate-800">
              <div class="flex items-center gap-1.5 text-xs font-bold ${c4 > 0 ? 'text-rose-700 dark:text-rose-400' : ''}" style="${c4 > 0 ? '' : 'color:var(--ons-text-soft)'}"><span class="w-2 h-2 rounded-full shrink-0 ${c4 > 0 ? 'bg-rose-500' : 'bg-emerald-500'}"></span>Selisih Laci Shift</div>
              <div class="text-sm font-extrabold font-mono-num mt-0.5 ${c4 > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}">${c4} Shift</div>
              <div class="text-xs truncate" style="color:var(--ons-text-soft)">Kas fisik &ne; sistem saat tutup shift</div>
            </button>
          </div>` : ''}
        </div>`;
      })() : ''}

      <!-- SEKSI APOTEK DIGITAL 1: - Ringkasan Penjualan -->
      <div class="space-y-3">
        <div class="ons-dash-sec-title">
          <span class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            <span>Ringkasan Penjualan Apotek</span>
          </span>
          ${_renderDashFilterBar(range, `<button type="button" onclick="window.setDashboardTab('penjualan')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5">Detail Penjualan</button>`)}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 ${seeCost ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3.5">
          <div class="ons-dash-stat-tile ${canPos ? 'is-clickable' : ''}" ${canPos ? `onclick="navigateView('pos','riwayat')"` : ''}>
            <span class="ons-dash-tile-ico bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 font-extrabold text-sm">Rp</span>
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Total Penjualan (${S().esc(range.label)})</div>
              <div class="text-xl font-extrabold font-mono-num text-emerald-600 dark:text-emerald-400 leading-tight mt-1">${S().rp(rangeSalesSum)}</div>
            </div>
          </div>
          ${seeCost ? `<div class="ons-dash-stat-tile ${canPos ? 'is-clickable' : ''}" ${canPos ? `onclick="navigateView('pos','riwayat')"` : ''}>
            <span class="ons-dash-tile-ico bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-sky-400 font-extrabold text-xs">${rangeProfitPct}%</span>
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Total Laba (${S().esc(range.label)})</div>
              <div class="text-xl font-extrabold font-mono-num ${rangeProfitSum >= 0 ? 'text-blue-700 dark:text-sky-400' : 'text-red-600 dark:text-red-400'} leading-tight mt-1">${S().rp(rangeProfitSum)}</div>
            </div>
          </div>` : ''}
          <div class="ons-dash-stat-tile ${canPos ? 'is-clickable' : ''}" ${canPos ? `onclick="navigateView('pos','riwayat')"` : ''}>
            <span class="ons-dash-tile-ico bg-slate-100 dark:bg-slate-800 text-amber-600 dark:text-amber-400"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></span>
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Retur Penjualan</div>
              <div class="text-xl font-extrabold font-mono-num text-amber-600 dark:text-amber-400 leading-tight mt-1">${S().rp(rangeReturSum)}</div>
            </div>
          </div>
          <div class="ons-dash-stat-tile is-clickable" onclick="window.openDashLostSaleModal()">
            <span class="ons-dash-tile-ico bg-slate-100 dark:bg-slate-800 text-rose-600 dark:text-rose-400"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 10 4 4m0-4-4 4"/></svg></span>
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Penjualan Tertolak</div>
              <div class="text-xl font-extrabold font-mono-num text-rose-600 dark:text-rose-400 leading-tight mt-1">${rangeLostSales.length} Kasus</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Strip Ringkas Operasional & Klinis Berikon -->
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
        ${opsTiles.map((tl) => `
          <div class="ons-ops-tile flex-wrap gap-y-2 ${tl.onClick ? 'is-clickable' : ''}" ${tl.onClick ? `onclick="${tl.onClick}"` : ''}>
            <div class="flex items-center gap-2.5 min-w-0 flex-1">
              <span class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tl.icoBg}">
                <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${tl.ico}</svg>
              </span>
              <div class="min-w-0 flex-1">
                <div class="text-[11px] leading-snug" style="color:var(--ons-text-soft)">${tl.title}</div>
                <div class="font-extrabold text-sm mt-0.5 font-mono-num leading-tight ${tl.valCls}">${tl.value}</div>
              </div>
            </div>
            <span class="badge-bpom ${tl.badgeCls} shrink-0">${tl.badge}</span>
          </div>
        `).join('')}
      </div>

      <!-- SEKSI APOTEK DIGITAL 2: - Analisis Toko (Frekuensi Jam & Hari) -->
      <div class="space-y-3">
        <div class="ons-dash-sec-title">
          <span class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-sky-500"></span>
            <span>Analisis Waktu Transaksi Toko</span>
          </span>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div class="ons-card p-5 space-y-2">
            ${_renderSvgVerticalBars(hourBuckets, [{ key: 'cnt', label: 'Freq. Penjualan 7 Hari Terakhir Berdasarkan Jam', color: '#0EA5E9', suffix: ' transaksi' }], { ariaLabel: 'Frekuensi penjualan berdasarkan jam', emptyMsg: 'Belum ada transaksi dalam 7 hari terakhir.' })}
          </div>
          <div class="ons-card p-5 space-y-2">
            ${_renderSvgVerticalBars(weekdayBuckets, [{ key: 'cnt', label: 'Freq. Penjualan 4 Pekan Terakhir Berdasarkan Hari', color: '#10B981', suffix: ' transaksi' }], { ariaLabel: 'Frekuensi penjualan berdasarkan hari', emptyMsg: 'Belum ada transaksi dalam 4 pekan terakhir.' })}
          </div>
        </div>
      </div>

      <!-- SEKSI APOTEK DIGITAL 3: - Database Apotek -->
      <div class="space-y-3">
        <div class="ons-dash-sec-title">
          <span class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
            <span>Database &amp; Ekosistem Apotek</span>
          </span>
          ${canObat ? `<button type="button" onclick="navigateView('obat','obat')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5">Kelola Master Data</button>` : ''}
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 lg:col-span-2">
            <div class="ons-dash-stat-tile ${canObat ? 'is-clickable' : ''}" ${canObat ? `onclick="navigateView('obat','pelanggan')"` : ''}>
              <span class="ons-dash-tile-ico bg-emerald-500/12 text-emerald-600"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></svg></span>
              <div>
                <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Database Pelanggan</div>
                <div class="text-xl font-extrabold font-mono-num text-emerald-600">${(st.members || []).length}</div>
              </div>
            </div>
            <div class="ons-dash-stat-tile ${(canObat && seeCost) ? 'is-clickable' : ''}" ${(canObat && seeCost) ? `onclick="navigateView('obat','supplier')"` : ''}>
              <span class="ons-dash-tile-ico bg-amber-500/12 text-amber-600"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/></svg></span>
              <div>
                <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Database Supplier PBF</div>
                <div class="text-xl font-extrabold font-mono-num text-amber-600">${(st.supplierPbf || []).length}</div>
              </div>
            </div>
            <div class="ons-dash-stat-tile ${canObat ? 'is-clickable' : ''}" ${canObat ? `onclick="navigateView('obat','obat')"` : ''}>
              <span class="ons-dash-tile-ico bg-blue-500/12 text-blue-600"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg></span>
              <div>
                <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Database Produk</div>
                <div class="text-xl font-extrabold font-mono-num text-blue-600">${(st.masterObat || []).length}</div>
              </div>
            </div>
            <div class="ons-dash-stat-tile ${canObat ? 'is-clickable' : ''}" ${canObat ? `onclick="navigateView('obat','dokter')"` : ''}>
              <span class="ons-dash-tile-ico bg-rose-500/12 text-rose-600"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/><path d="M12 11v4m-2-2h4"/></svg></span>
              <div>
                <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Database Dokter</div>
                <div class="text-xl font-extrabold font-mono-num text-rose-600">${(st.masterDokter || []).length}</div>
              </div>
            </div>
          </div>
          <button type="button" onclick="window.openDashTipeProdukModal()" class="ons-dash-status-card justify-start group">
            <div class="ons-dash-status-head bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
              <span>Tipe Produk &amp; Golongan BPOM</span>
              <span aria-hidden="true">&rsaquo;</span>
            </div>
            <div class="p-4 text-left space-y-2.5 flex-1 flex flex-col justify-between">
              <div class="flex flex-wrap gap-1.5">
                ${Object.keys(bpomCounts).length ? Object.keys(bpomCounts).slice(0, 5).map((g) => {
                  const chipCls = /KERAS|NARKOTIKA|PSIKOTROPIKA/.test(g) ? 'bpom-keras' : (/PREKURSOR|OOT|TERBATAS/.test(g) ? 'bpom-prekursor' : 'bpom-bebas');
                  return `<span class="badge-bpom ${chipCls} text-[10px] font-bold font-mono-num">${S().esc(g)}: ${bpomCounts[g]}</span>`;
                }).join('') : `<span class="text-xs" style="color:var(--ons-text-soft)">${S().esc(bpomSummary)}</span>`}
              </div>
              <div class="text-[11px] font-bold text-blue-600 dark:text-blue-400 group-hover:underline">Klik untuk rincian komposisi tipe produk</div>
            </div>
          </button>
        </div>
      </div>

      <!-- SEKSI APOTEK DIGITAL 4: - Status Persediaan -->
      ${_renderDashStatusPersediaanSection(invStatus, seeCost, canGudang, canDefecta, canFaktur)}

      <!-- Baris Tengah: Tren 7 Hari + Agenda Prioritas + Kepatuhan BPOM -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="ons-card p-5 lg:col-span-5 flex flex-col justify-between gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-bold text-sm">Tren ${seeCost ? 'Omzet vs Laba Kotor' : 'Penjualan'} 7 Hari</h3>
              <div class="text-[11px]" style="color:var(--ons-text-soft)">Performa harian ${(S().isMultiBranchEnabled && S().isMultiBranchEnabled()) ? ('cabang ' + S().esc(cabId)) : 'outlet aktif'}</div>
            </div>
            <div class="flex items-center gap-2.5 text-[10px]">
              <span class="inline-flex items-center gap-1 font-semibold"><span class="w-2.5 h-2.5 rounded-full inline-block" style="background:#0066FE"></span> Omzet</span>
              ${seeCost ? `<span class="inline-flex items-center gap-1 font-semibold"><span class="w-2.5 h-2.5 rounded-full inline-block" style="background:#10B981"></span> Laba</span>` : ''}
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="p-2 rounded-xl border" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
              <div class="text-[10px]" style="color:var(--ons-text-soft)">Hari Ini</div>
              <div class="font-mono-num font-extrabold text-[11px] sm:text-xs text-blue-600 dark:text-blue-400 break-words leading-tight mt-0.5">${S().rp(omzetHariIni)}</div>
            </div>
            <div class="p-2 rounded-xl border" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
              <div class="text-[10px]" style="color:var(--ons-text-soft)">Total 7 Hari</div>
              <div class="font-mono-num font-extrabold text-[11px] sm:text-xs break-words leading-tight mt-0.5">${S().rp(total7Hari)}</div>
            </div>
            <div class="p-2 rounded-xl border" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
              <div class="text-[10px]" style="color:var(--ons-text-soft)">Rata-rata/Hr</div>
              <div class="font-mono-num font-extrabold text-[11px] sm:text-xs text-emerald-600 dark:text-emerald-400 break-words leading-tight mt-0.5">${S().rp(avg7Hari)}</div>
            </div>
          </div>
          <svg viewBox="0 0 300 50" class="w-full h-10 overflow-visible">
            <defs>
              <linearGradient id="onsDashSparkGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#0284C7"/>
                <stop offset="100%" stop-color="#10B981"/>
              </linearGradient>
            </defs>
            <polyline fill="none" stroke="url(#onsDashSparkGrad)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${trendCoords}"/>
          </svg>
          <div class="ons-dash-chart-grid flex items-end gap-2 h-36 pt-2 px-1 rounded-xl border-b" style="border-color:var(--ons-border)">
            ${days.map((d, i) => {
              const vOmz = Number(omzSeries[i] || 0);
              const hOmz = vOmz > 0 ? Math.max(14, Math.round((vOmz / maxVal) * 100)) : 5;
              const vLaba = seeCost ? Number(labaSeries[i] || 0) : 0;
              const hLaba = seeCost && vLaba > 0 ? Math.max(10, Math.round((vLaba / maxVal) * 100)) : 0;
              const isToday = i === days.length - 1;
              return `<div class="flex-1 flex flex-col items-center gap-1 h-full justify-end" title="${d}: Omzet ${S().rp(vOmz)}${seeCost ? ' | Laba ' + S().rp(vLaba) : ''}">
                <div class="text-[10px] font-mono-num font-semibold" style="color:${isToday ? '#0066FE' : 'var(--ons-text-soft)'}">${vOmz >= 1000000 ? (vOmz / 1000000).toFixed(1) + 'jt' : (vOmz >= 1000 ? Math.round(vOmz / 1000) + 'rb' : '0')}</div>
                <div class="w-full max-w-[36px] h-full flex items-end justify-center gap-1">
                  <div class="flex-1 rounded-t-md transition-all" style="height:${hOmz}%;background:${isToday ? 'linear-gradient(180deg,#3B82F6,#0050CA)' : '#38BDF8'};opacity:${vOmz > 0 ? (isToday ? '1' : '0.82') : '0.22'};"></div>
                  ${seeCost ? `<div class="w-2/5 rounded-t-md transition-all" style="height:${Math.max(4, hLaba)}%;background:#10B981;opacity:${vLaba > 0 ? (isToday ? '1' : '0.85') : '0.22'};"></div>` : ''}
                </div>
                <div class="text-[10px] font-bold ${isToday ? 'text-blue-600 px-1.5 py-0.5 rounded bg-blue-500/10' : ''}">${d}</div>
              </div>`;
            }).join('')}
          </div>
        </div>

        <div class="ons-card p-5 lg:col-span-4 flex flex-col justify-between space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="font-bold text-sm">Agenda Prioritas Hari Ini</h3>
              <div class="text-[11px]" style="color:var(--ons-text-soft)">Klik item untuk menindaklanjuti antrean aktif</div>
            </div>
            <span class="text-[11px] font-mono-num px-2 py-0.5 rounded-lg border font-bold" style="background:var(--ons-bg-subtle);border-color:var(--ons-border);color:var(--ons-text-soft)">${todayIso}</span>
          </div>
          <div class="space-y-2 text-xs">
            ${priorityItems.map((it) => `
              <div class="ons-priority-pill${it.onClick ? '' : ' is-static'}" ${it.onClick ? `onclick="${it.onClick}"` : ''}>
                <span class="flex items-center gap-2 min-w-0 font-medium">
                  <span class="w-2 h-2 rounded-full shrink-0 ${it.dotCls}"></span>
                  <span class="truncate">${it.label}</span>
                </span>
                <span class="font-bold font-mono-num px-2.5 py-0.5 rounded-full shrink-0 ${it.pillCls}">${it.count}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="ons-card p-5 lg:col-span-3 flex flex-col items-center justify-between gap-2.5">
          <div class="w-full flex items-center justify-between gap-1">
            <h3 class="font-bold text-sm">Kepatuhan BPOM</h3>
            <span class="badge-bpom ${readiness >= 85 ? 'bpom-bebas' : (readiness >= 65 ? 'bpom-terbatas' : 'bpom-prekursor')} font-bold">${readiness >= 85 ? 'SIAP AUDIT' : (readiness >= 65 ? 'CUKUP BAIK' : 'PERLU TINDAK')}</span>
          </div>
          <svg viewBox="0 0 120 120" class="w-28 h-28 my-0.5">
            <defs>
              <linearGradient id="onsAuditRingGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#10B981"/>
                <stop offset="100%" stop-color="#0284C7"/>
              </linearGradient>
            </defs>
            <circle cx="60" cy="60" r="40" fill="none" stroke="var(--ons-border)" stroke-width="11"/>
            <circle cx="60" cy="60" r="40" fill="none" stroke="url(#onsAuditRingGrad)" stroke-width="11" stroke-linecap="round"
              stroke-dasharray="${dashArray} 251.2" transform="rotate(-90 60 60)"/>
            <text x="60" y="57" text-anchor="middle" font-size="22" font-weight="800" fill="currentColor">${readiness}%</text>
            <text x="60" y="74" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--ons-text-soft)">Skor ${auditChecked}/${auditItems.length || 3} Audit</text>
          </svg>
          <div class="w-full space-y-1.5 text-xs pt-2 border-t" style="border-color:var(--ons-border)">
            ${(() => {
              const roleAudit = S().getRole ? S().getRole() : ((st.user && st.user.role) || 'Kasir');
              const canEditAuditChk = roleAudit === 'Pemilik' || roleAudit === 'APJ' || Boolean(S().canAccessSubTab && S().canAccessSubTab('settings', 'audit'));
              return auditItems.slice(0, 4).map((it) => `
              <label class="flex items-start justify-between gap-2 ${canEditAuditChk ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'}" ${canEditAuditChk ? '' : 'title="Hanya Pemilik / APJ / Pengelola Audit yang dapat mengubah checklist"'}>
                <span class="flex items-start gap-2 min-w-0">
                  <input type="checkbox" ${it.checked ? 'checked' : ''} ${canEditAuditChk ? '' : 'disabled'} onchange="window.toggleDashAuditCheck('${S().escJs(it.id)}', this.checked)" class="accent-blue-600 rounded mt-0.5 shrink-0"/>
                  <span class="leading-snug">${S().esc(it.label)}</span>
                </span>
                <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-500/10 shrink-0">${S().esc(it.pj_role || 'APJ')}</span>
              </label>
            `).join('');
            })()}
          </div>
          <div class="w-full p-2.5 rounded-xl border text-[11px] space-y-1" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
            <div class="leading-snug break-words" style="color:var(--ons-text-soft)">APJ: <b style="color:var(--ons-text)">${S().esc(auditSys.apj_nama || '-')}</b></div>
            <div class="leading-snug break-words" style="color:var(--ons-text-soft)">Kasir: <b style="color:var(--ons-text)">${S().esc(auditSys.kasir_nama || '-')}</b></div>
            ${S().canAccessView('settings') ? `<button type="button" onclick="navigateView('settings','audit')" class="ons-btn ons-btn-ghost w-full text-[11px] py-1 mt-1">Edit Sistem Audit, APJ &amp; Kasir</button>` : ''}
          </div>
        </div>
      </div>

      <!-- SEKSI APOTEK DIGITAL 5: - Performa KPI Karyawan -->
      <div class="space-y-3">
        <div class="ons-dash-sec-title">
          <span class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
            <span>Performa KPI Karyawan Apotek</span>
          </span>
          <div class="flex items-center gap-2">
            <select aria-label="Pilih Tahun KPI Karyawan" onchange="window.setDashKpiYear(this.value)" class="ons-input text-xs py-1 px-2.5 w-auto font-mono-num font-bold">
              ${[curWitaYr, curWitaYr - 1].map((yr) => `<option value="${yr}" ${String(dashKpiYear) === String(yr) ? 'selected' : ''}>${yr}</option>`).join('')}
            </select>
            <button type="button" onclick="window.openDashUserSalesModal()" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5">Rincian Per User &rsaquo;</button>
          </div>
        </div>
        <div class="ons-card p-5">
          ${kpiStaffRows.length ? _renderSvgVerticalBars(
            kpiStaffRows,
            [{ key: 'trx', label: 'Jumlah Transaksi Selesai', color: '#0066FE', suffix: ' nota' }],
            { ariaLabel: 'Grafik KPI Transaksi Karyawan', unitHint: `Tahun ${dashKpiYear} (${yearSales.length} total nota)`, barSlotW: 85, emptyMsg: 'Belum ada transaksi karyawan pada tahun ini.' }
          ) : `<div class="py-6 text-center text-xs" style="color:var(--ons-text-soft)">Belum ada data performa karyawan pada tahun ${S().esc(dashKpiYear)}.</div>`}
        </div>
      </div>

      <!-- Baris Bawah: Komposisi Pembayaran + Top Obat Terlaris -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="ons-card p-5 lg:col-span-6 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="font-bold text-sm">Komposisi Metode Pembayaran Kasir</h3>
              <div class="text-[11px]" style="color:var(--ons-text-soft)">${validSales.length} transaksi tercatat &bull; Total ${S().rp(omzetTotal)}</div>
            </div>
            ${canPos ? `<button onclick="navigateView('pos','riwayat')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5">Riwayat Transaksi</button>` : ''}
          </div>
          ${payRows.length ? `<div class="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-4 pt-1">
            <div class="flex justify-center">
              ${_renderSvgDonutChart(
                payRows.map((ch) => ({ label: ch.name, value: ch.total, color: payColors[ch.name] || '#0066FE' })),
                { size: 112, centerVal: validSales.length, centerSub: 'Nota', ariaLabel: 'Komposisi Pembayaran Kasir' }
              )}
            </div>
            <div class="space-y-2.5 text-xs min-w-0">
              ${payRows.map((ch) => {
                const pct = Math.min(100, Math.max(2, Math.round((ch.total / payDenom) * 100)));
                const barColor = payColors[ch.name] || '#0066FE';
                return `<div>
                  <div class="flex justify-between font-semibold mb-1 gap-2">
                    <span class="inline-flex items-center gap-1.5 min-w-0"><span class="w-2.5 h-2.5 rounded-full inline-block shrink-0" style="background:${barColor}"></span><span class="truncate">${S().esc(ch.name)}</span></span>
                    <span class="font-mono-num shrink-0">${S().rp(ch.total)} (${pct}%)</span>
                  </div>
                  <div class="ons-stock-track"><div class="ons-stock-fill" style="width:${pct}%;background:${barColor};"></div></div>
                </div>`;
              }).join('')}
            </div>
          </div>` : '<div class="py-6 text-center rounded-xl border border-dashed" style="color:var(--ons-text-soft);border-color:var(--ons-border)">Belum ada penjualan tercatat pada periode ini.</div>'}
        </div>
        <div class="ons-card p-5 lg:col-span-6 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="font-bold text-sm">Top Obat Terlaris (Fast Moving)</h3>
              <div class="text-[11px]" style="color:var(--ons-text-soft)">Produk paling sering terjual dari kasir POS</div>
            </div>
            ${canObat ? `<button onclick="navigateView('obat')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5">Buka Master Obat</button>` : ''}
          </div>
          <div class="space-y-2 text-xs">
            ${topObatList.length ? topObatList.map((item, idx) => {
              const sharePct = Math.max(10, Math.round((Number(item.qty || 0) / topMaxQty) * 100));
              const rankBadgeCls = idx === 0 ? 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-400/25 dark:text-amber-200' : (idx === 1 ? 'bg-blue-600 text-white' : (idx === 2 ? 'bg-teal-600 text-white' : 'bg-slate-500/15 text-slate-700 dark:text-slate-300'));
              const rankIcon = '#' + (idx + 1);
              return `<div class="p-2.5 rounded-xl border transition hover:border-blue-500 space-y-1.5" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="px-2 py-0.5 rounded-md ${rankBadgeCls} font-extrabold text-[10px] flex items-center justify-center shrink-0 font-mono-num">${rankIcon}</span>
                    <span class="font-semibold truncate">${S().esc(item.nama)}</span>
                  </div>
                  <div class="font-mono-num shrink-0 text-right">
                    <b>${item.qty}</b> unit &bull; <span class="text-blue-600 dark:text-blue-400 font-bold">${S().rp(item.omz)}</span>
                  </div>
                </div>
                <div class="h-1.5 rounded-full overflow-hidden" style="background:var(--ons-border)">
                  <div class="h-full rounded-full ${idx === 0 ? 'bg-amber-500' : 'bg-blue-500'}" style="width:${sharePct}%"></div>
                </div>
              </div>`;
            }).join('') : '<div class="py-6 text-center rounded-xl border border-dashed" style="color:var(--ons-text-soft);border-color:var(--ons-border)">Top produk otomatis terhitung setelah transaksi kasir berlangsung.</div>'}
          </div>
        </div>
      </div>

      <!-- Radar Kadaluarsa FEFO -->
      <div class="ons-card p-5">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div class="flex items-center gap-1.5">
            <h3 class="font-bold text-sm">Radar Batch Mendekati Kadaluarsa (FEFO Terdekat)</h3>
            ${S().infoTooltip(`Prioritaskan penjualan batch aktif ${(S().isMultiBranchEnabled && S().isMultiBranchEnabled()) ? ('cabang ' + cabId) : 'apotek'} yang paling cepat mendekati tanggal kedaluwarsa.`)}
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="badge-bpom ${expiredBatches.length ? 'bpom-keras' : 'bpom-bebas'} font-mono-num">${expiredBatches.length} Expired</span>
            <span class="badge-bpom ${nearEdBatches.length ? 'bpom-prekursor' : 'bpom-bebas'} font-mono-num">${nearEdBatches.length} Near ED (&le;90h)</span>
            ${canGudang ? `<button onclick="navigateView('gudang','batch')" class="ons-btn ons-btn-ghost text-xs ml-1">Kelola Gudang &amp; Recall</button>` : ''}
          </div>
        </div>
        ${activeBatches.length ? `<div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
          <table class="ons-table ons-table-sticky-col">
            <thead><tr><th>Nama Obat</th><th>No. Batch</th><th>Tanggal ED</th><th>Sisa Hari</th><th>Stok Sisa</th><th>Aksi</th></tr></thead>
            <tbody>
              ${activeBatches.slice().sort((a, b) => String(a.tgl_kadaluarsa).localeCompare(String(b.tgl_kadaluarsa))).slice(0, 6).map((b) => {
                const ob = S().getObatById ? S().getObatById(b.id_obat) : st.masterObat.find((o) => o.id_obat === b.id_obat);
                const d = S().daysUntil(b.tgl_kadaluarsa);
                const badgeCls = d <= 90 ? 'bpom-keras' : (d <= 180 ? 'bpom-prekursor' : 'bpom-bebas');
                const dayTxt = d < 0 ? ('EXPIRED (' + Math.abs(d) + 'h lalu)') : (d + ' hari');
                return `<tr>
                  <td class="font-semibold">${S().esc(ob ? ob.nama_dagang : b.id_obat)}</td>
                  <td class="font-mono-num">${S().esc(b.no_batch)}</td>
                  <td class="font-mono-num">${S().esc(S().formatEd(b.tgl_kadaluarsa))}</td>
                  <td><span class="badge-bpom ${badgeCls} font-mono-num font-bold">${dayTxt}</span></td>
                  <td class="font-mono-num font-bold">${b.qty_sisa}</td>
                  <td>${d < 0 ? (canGudang ? `<button onclick="navigateView('gudang','batch')" class="ons-btn ons-btn-danger text-xs py-1 px-2.5">Cek Recall</button>` : '-') : (canPos ? `<button onclick="navigateView('pos','kasir')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5">Prioritaskan Jual</button>` : '-')}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>` : `<div class="py-6 text-center text-xs rounded-xl border border-dashed" style="color:var(--ons-text-soft);border-color:var(--ons-border)">Belum ada stok batch aktif${(S().isMultiBranchEnabled && S().isMultiBranchEnabled()) ? (' pada cabang ' + S().esc(cabId)) : ''}.</div>`}
      </div>

      <!-- SEKSI APOTEK DIGITAL: Aktivitas Terakhir Akun & Catatan Pembaruan Sistem -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <!-- Kolom Kiri: Aktivitas Terakhir Akun (Audit Trail Terkini) -->
        <div class="ons-card p-5 lg:col-span-7 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-bold text-sm flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
              <span>Aktivitas Terakhir Akun &amp; Transaksi Terkini</span>
              ${S().infoTooltip('Log audit transaksi riil staf apotek secara langsung')}
            </h3>
            ${S().canAccessView('settings') ? `<button type="button" onclick="navigateView('settings','audit')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5">Semua Log Audit</button>` : ''}
          </div>
          <div class="space-y-2.5">
            ${_renderDashRecentActivitiesHtml(st, cabId)}
          </div>
        </div>

        <!-- Kolom Kanan: Status Sistem, Pintasan Cepat & Bantuan -->
        <div class="ons-card p-5 lg:col-span-5 flex flex-col justify-between space-y-3">
          <div>
            <div class="flex items-center justify-between gap-2 mb-2.5">
              <h3 class="font-bold text-sm flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                <span>Pusat Kendali &amp; Status Sistem</span>
              </h3>
              <span class="badge-bpom bpom-bebas font-mono-num text-[10px]">v${S().esc((global.ONS_CONFIG && global.ONS_CONFIG.APP_VERSION) || '18.200.0')} STABLE</span>
            </div>
            <div class="text-[11px] leading-relaxed space-y-1.5" style="color:var(--ons-text-soft)">
              <div class="flex items-center justify-between gap-2 py-1 border-b" style="border-color:var(--ons-border)">
                <span>Arsitektur Sistem</span>
                <b class="text-emerald-600 dark:text-emerald-400">Client SPA + GAS REST API</b>
              </div>
              <div class="flex items-center justify-between gap-2 py-1 border-b" style="border-color:var(--ons-border)">
                <span>Database Cloud</span>
                <b style="color:var(--ons-text-main)">Google Sheets (Multi-Sheet)</b>
              </div>
              <div class="flex items-center justify-between gap-2 py-1 border-b" style="border-color:var(--ons-border)">
                <span>Konektivitas &amp; PWA</span>
                <span class="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                  <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
                  Online / LocalStorage Ready
                </span>
              </div>
              <div class="flex items-center justify-between gap-2 py-1 border-b" style="border-color:var(--ons-border)">
                <span>Proteksi Data Kasir</span>
                <b style="color:var(--ons-text-main)">Blind Count &amp; PIN Supervisor</b>
              </div>
            </div>
          </div>

          <div class="space-y-2 pt-2 border-t" style="border-color:var(--ons-border)">
            <div class="text-[11px] font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Aksi Bantuan Cepat</div>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <button type="button" onclick="window.testAllPrintCapabilities ? window.testAllPrintCapabilities() : (window.ONSStore && window.ONSStore.printHtmlZone ? window.ONSStore.printHtmlZone('<h3>Tes Cetak ONS Farma</h3><p>Printer Thermal &amp; A4 Berfungsi Normal</p>','Tes Cetak') : window.print())" class="ons-btn ons-btn-ghost text-xs flex items-center justify-center gap-1.5 py-1.5" title="Uji Coba Cetak Thermal / A4">
                <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                <span>Tes Cetak</span>
              </button>
              <button type="button" onclick="if(window.openCommandPalette)window.openCommandPalette()" class="ons-btn ons-btn-ghost text-xs flex items-center justify-center gap-1.5 py-1.5" title="Buka Pintasan Keyboard">
                <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M6 12h.01M10 12h.01M14 12h.01M18 12h.01M7 16h10"/></svg>
                <span>Pintasan (Ctrl+K)</span>
              </button>
              ${S().canAccessView('settings') ? `<button type="button" onclick="navigateView('settings','konfigurasi')" class="ons-btn ons-btn-ghost text-xs flex items-center justify-center gap-1.5 py-1.5 col-span-2" title="Buka Pengaturan &amp; Kebijakan Toko">
                <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                <span>Konfigurasi Kebijakan Apotek</span>
              </button>` : ''}
            </div>
          </div>
        </div>
      </div>
    </div>`;
  }

  function renderDashboardPenjualanTab(st, cabId, seeCost, nowDt, range, validSales, returSales, canPos, canObat) {
    const isPkpDash = typeof S().resolveEffectiveStatusPkp === 'function' ? (S().resolveEffectiveStatusPkp() === 'PKP') : false;
    const _saleNetOmz = (p) => (typeof S().calcSaleNetOmzet === 'function' ? S().calcSaleNetOmzet(p, isPkpDash) : Number((p && p.grand_total) || 0));
    const _retNetOmz = (p) => {
      const nom = _calcPosTrxReturNominal(st, p);
      if (!isPkpDash || nom <= 0) return nom;
      const gt = Number((p && p.grand_total) || 0);
      const ppn = (typeof S().calcSalePpn === 'function') ? S().calcSalePpn(p, isPkpDash) : 0;
      if (gt > 0 && ppn > 0 && ppn < gt) {
        return Math.max(0, Math.round(nom * ((gt - ppn) / gt)));
      }
      return Math.max(0, nom - Math.round((nom * 11) / 111));
    };
    const todayWitaYmd = toLocalYmd_(nowDt);
    const curWitaYr = Number(todayWitaYmd.slice(0, 4)) || nowDt.getFullYear();
    const curWitaMo = Number(todayWitaYmd.slice(5, 7)) || (nowDt.getMonth() + 1);
    const curMonthPrefix = todayWitaYmd.slice(0, 7);
    const prevMonthDt = new Date(Date.UTC(curWitaYr, curWitaMo - 2, 1));
    const prevMonthPrefix = `${prevMonthDt.getUTCFullYear()}-${String(prevMonthDt.getUTCMonth() + 1).padStart(2, '0')}`;
    const curYearPrefix = `${curWitaYr}-`;
    const prevYearPrefix = `${curWitaYr - 1}-`;

    const calcNetMetrics = (prefix) => {
      const vList = validSales.filter((p) => toLocalYmd_(p.tanggal).startsWith(prefix));
      const allRList = returSales.filter((p) => toLocalYmd_(p.tgl_retur || p.tanggal).startsWith(prefix));
      const netSales = vList.reduce((s, p) => s + _saleNetOmz(p), 0);
      const retNominal = allRList.reduce((s, p) => s + _retNetOmz(p), 0);
      const netProfit = vList.reduce((s, p) => s + _calcPosTrxLaba(st, p, isPkpDash), 0);
      return {
        sales: dashSalesNetRetur ? netSales : (netSales + retNominal),
        profit: netProfit,
        trxCount: vList.length,
        retCount: allRList.length
      };
    };
    const mNow = calcNetMetrics(curMonthPrefix);
    const mPrev = calcNetMetrics(prevMonthPrefix);
    const yNow = calcNetMetrics(curYearPrefix);
    const yPrev = calcNetMetrics(prevYearPrefix);

    const momSalesPct = mPrev.sales > 0 ? Math.round(((mNow.sales - mPrev.sales) / mPrev.sales) * 100) : (mNow.sales > 0 ? 100 : 0);
    const yoySalesPct = yPrev.sales > 0 ? Math.round(((yNow.sales - yPrev.sales) / yPrev.sales) * 100) : (yNow.sales > 0 ? 100 : 0);
    const momProfitPct = mPrev.profit > 0 ? Math.round(((mNow.profit - mPrev.profit) / mPrev.profit) * 100) : (mNow.profit > 0 ? 100 : 0);
    const yoyProfitPct = yPrev.profit > 0 ? Math.round(((yNow.profit - yPrev.profit) / yPrev.profit) * 100) : (yNow.profit > 0 ? 100 : 0);

    const rValid = validSales.filter((p) => _inDashRange(p.tanggal, range));
    const rRetur = returSales.filter((p) => _inDashRange(p.tgl_retur || p.tanggal, range));
    const rNetSales = rValid.reduce((s, p) => s + _saleNetOmz(p), 0);
    const rTotalRetur = rRetur.reduce((s, p) => s + _retNetOmz(p), 0);
    const rGrossSales = rNetSales + rTotalRetur;
    const rTotalSales = dashSalesNetRetur ? rNetSales : rGrossSales;
    const rTotalProfit = seeCost ? rValid.reduce((s, p) => s + _calcPosTrxLaba(st, p, isPkpDash), 0) : 0;
    const rLost = _getDashLostSales(range);
    const rLostQty = rLost.reduce((s, l) => s + Number(l.qty || 1), 0);
    const rTrxCount = rValid.length;
    const avgBasket = rTrxCount > 0 ? Math.round(rTotalSales / rTrxCount) : 0;
    const returRatio = rTotalSales > 0 ? ((rTotalRetur / rTotalSales) * 100).toFixed(1) : '0.0';
    const profitMarginPct = (seeCost && rTotalSales > 0) ? Math.round((rTotalProfit / rTotalSales) * 100) : 0;

    const buckets = _getBucketKeys(range, dashSalesGranularity).map((bk) => {
      const bSales = rValid.filter((p) => {
        const y = toLocalYmd_(p.tanggal);
        return y >= bk.startYmd && y <= bk.endYmd;
      });
      const bReturNominal = dashSalesNetRetur ? 0 : rRetur.filter((p) => {
        const y = toLocalYmd_(p.tgl_retur || p.tanggal);
        return y >= bk.startYmd && y <= bk.endYmd;
      }).reduce((s, p) => s + _retNetOmz(p), 0);
      return {
        label: bk.label,
        shortLabel: bk.shortLabel,
        nilai: bSales.reduce((s, p) => s + _saleNetOmz(p), 0) + bReturNominal,
        laba: seeCost ? bSales.reduce((s, p) => s + _calcPosTrxLaba(st, p, isPkpDash), 0) : 0,
        frek: bSales.length
      };
    });

    const rTrxIds = new Set(rValid.map((p) => p.id_transaksi));
    const prodMap = {};
    (st.detailPenjualan || []).forEach((d) => {
      if (!d.id_transaksi || !rTrxIds.has(d.id_transaksi)) return;
      const soldQ = Number(d.qty || 1);
      const q = Math.max(0, soldQ - Number(d.qty_retur || 0));
      if (q <= 0) return;
      const key = d.id_obat || d.nama_dagang;
      if (!key) return;
      if (!prodMap[key]) prodMap[key] = { nama: d.nama_dagang || key, qty: 0, total: 0 };
      const rawSub = (d.subtotal_item !== undefined && d.subtotal_item !== null && d.subtotal_item !== '') ? Number(d.subtotal_item) : (soldQ * Number(d.harga_jual || 0));
      const sub = soldQ > 0 ? Math.round(rawSub * (q / soldQ)) : 0;
      prodMap[key].qty += q;
      prodMap[key].total += sub;
    });
    const top10Produk = Object.values(prodMap).sort((a, b) => b.qty - a.qty).slice(0, 10);
    const maxProdQty = top10Produk.length ? Math.max(1, top10Produk[0].qty) : 1;

    const custMap = {};
    rValid.forEach((p) => {
      const midRaw = String(p.id_member || '').trim();
      const mid = midRaw.toUpperCase() === 'UMUM' ? '' : midRaw;
      const mbr = mid ? (st.members || []).find((m) => m.id_member === mid) : null;
      const nama = (mbr && mbr.nama_pasien) || (mid ? mid : 'Pelanggan Umum / Walk-in');
      const key = mid || 'UMUM';
      if (!custMap[key]) custMap[key] = { nama, nota: 0, total: 0, isMember: !!mid };
      custMap[key].nota += 1;
      custMap[key].total += _saleNetOmz(p);
    });
    const top10Cust = Object.values(custMap).sort((a, b) => b.total - a.total).slice(0, 10);

    // Analisis Jam Ramai (Inti 08:00 - 22:00 + jam 00-07 & 23 bila ada transaksi)
    const hourlyCounts = {};
    const hourlyOmzets = {};
    for (let h = 0; h < 24; h++) {
      hourlyCounts[h] = 0;
      hourlyOmzets[h] = 0;
    }
    rValid.forEach((p) => {
      const rawDt = String(p.tanggal || p.created_at || '').trim();
      if (!/[T ]\d{2}:\d{2}/.test(rawDt)) return;
      let h = null;
      if (rawDt.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(rawDt)) {
        const dt = new Date(rawDt);
        if (!isNaN(dt.getTime())) {
          try {
            h = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Makassar' }).format(dt)) % 24;
          } catch (_) {
            const cw = _witaClockPos(dt);
            h = cw ? Number(cw.hour) : null;
          }
        }
      } else {
        const m = /(?:T| )(\d{2}):/.exec(rawDt);
        if (m) h = Number(m[1]);
      }
      if (h !== null && h >= 0 && h <= 23) {
        hourlyCounts[h] = (hourlyCounts[h] || 0) + 1;
        hourlyOmzets[h] = (hourlyOmzets[h] || 0) + _saleNetOmz(p);
      }
    });

    const offHours = [0, 1, 2, 3, 4, 5, 6, 7, 23];
    const displayHours = [];
    for (let h = 0; h < 24; h++) {
      if ((h >= 8 && h <= 22) || hourlyCounts[h] > 0) displayHours.push(h);
    }

    let peakHour = 8;
    let maxHourTrx = 0;
    for (let h = 0; h < 24; h++) {
      if (hourlyCounts[h] > maxHourTrx) {
        maxHourTrx = hourlyCounts[h];
        peakHour = h;
      }
    }

    // Pembagian Shift Operasional: Pagi (08:00 - 15:00), Sore (15:00 - 22:00), & Luar Jam (23:00 - 07:59 bila ada)
    const pagiHours = [8, 9, 10, 11, 12, 13, 14];
    const soreHours = [15, 16, 17, 18, 19, 20, 21, 22];

    const shiftPagi = pagiHours.reduce((s, h) => s + hourlyCounts[h], 0);
    const shiftPagiOmzet = pagiHours.reduce((s, h) => s + hourlyOmzets[h], 0);

    const shiftSore = soreHours.reduce((s, h) => s + hourlyCounts[h], 0);
    const shiftSoreOmzet = soreHours.reduce((s, h) => s + hourlyOmzets[h], 0);

    const shiftOff = offHours.reduce((s, h) => s + hourlyCounts[h], 0);
    const shiftOffOmzet = offHours.reduce((s, h) => s + hourlyOmzets[h], 0);

    return `<div class="space-y-5">
      <!-- Sub-Hero Executive Banner Penjualan -->
      <div class="ons-subhero-banner is-penjualan">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-start gap-3 min-w-0">
            <span class="w-10 h-10 rounded-xl bg-blue-500/12 text-blue-700 dark:text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
              <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
            </span>
            <div class="min-w-0 flex items-center gap-2">
              <h2 class="text-base sm:text-lg font-extrabold tracking-tight" style="color:var(--ons-text-main)">Analisis Performa Penjualan &amp; Margin Apotek</h2>
              ${S().infoTooltip('Pantau pertumbuhan MoM/YoY, margin kotor kasir, jam ramai kunjungan & kontribusi produk terlaris.')}
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            ${canPos ? `<button type="button" onclick="navigateView('pos','kasir')" class="ons-btn ons-btn-primary text-xs px-3.5 py-1.5 shadow-sm font-bold flex items-center gap-1.5"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h8M6 12h12M6 16h6"/></svg><span>Kasir POS (F2)</span></button>` : ''}
            <button type="button" onclick="window.openDashUserSalesModal()" class="ons-btn ons-btn-ghost text-xs py-1.5 px-3">Performa User Kasir &rsaquo;</button>
          </div>
        </div>
      </div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">Rata-rata Nota</div>
          <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-blue-700 dark:text-sky-400 mt-1">${S().rp(avgBasket)}</div>
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">Transaksi Selesai</div>
          <div class="text-xl sm:text-2xl font-extrabold font-mono-num mt-1" style="color:var(--ons-text-main)">${rTrxCount} nota</div>
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">Rasio Retur</div>
          <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-amber-700 dark:text-amber-400 mt-1">${returRatio}%</div>
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">${seeCost ? 'Margin Keuntungan' : 'Permintaan Tertolak'}</div>
          <div class="text-xl sm:text-2xl font-extrabold font-mono-num ${seeCost ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'} mt-1">${seeCost ? (profitMarginPct + '%') : (rLost.length + ' kasus')}</div>
        </div>
      </div>
      ${rGrossSales > 0 || rTotalRetur > 0 ? `<div class="grid ${seeCost ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'} gap-3 text-xs">
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">Omzet Bruto</div>
          <div class="text-xl sm:text-2xl font-extrabold font-mono-num mt-1" style="color:var(--ons-text-main)">${S().rp(rGrossSales)}</div>
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">Potongan Retur</div>
          <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-amber-700 dark:text-amber-400 mt-1">-${S().rp(rTotalRetur)}</div>
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">Omzet Bersih</div>
          <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-blue-700 dark:text-sky-400 mt-1">${S().rp(rNetSales)}</div>
        </div>
        ${seeCost ? `<div class="ons-cockpit-card">
          <div class="ons-cockpit-label">Estimasi Laba</div>
          <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-emerald-700 dark:text-emerald-400 mt-1">${S().rp(rTotalProfit)}</div>
        </div>` : ''}
      </div>` : ''}

      <!-- Kartu Pertumbuhan MoM & YoY -->
      <div class="space-y-3">
        <div class="ons-dash-sec-title">
          <span class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
            <span>Pertumbuhan Penjualan &amp; Laba (MoM &amp; YoY)</span>
          </span>
          <label class="ons-dash-switch">
            <input type="checkbox" ${dashSalesNetRetur ? 'checked' : ''} onchange="window.toggleDashNetRetur(this.checked)"/>
            <span class="text-xs">Kurangi total penjualan dengan retur</span>
          </label>
        </div>

        <div class="grid grid-cols-1 ${seeCost ? 'lg:grid-cols-2' : ''} gap-4">
          <div class="ons-card p-5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-blue-500"></span>
                <div class="font-bold text-sm">Total Omzet Penjualan</div>
              </div>
              <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">${mNow.trxCount} nota bulan ini</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div class="ons-cockpit-card">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-semibold uppercase tracking-wider" style="color:var(--ons-text-soft)">Bulan Ini (${S().esc(curMonthPrefix)})</span>
                  <span class="px-2 py-0.5 rounded-full text-xs font-bold font-mono-num ${momSalesPct >= 0 ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-600'}">${momSalesPct >= 0 ? '+' : ''}${momSalesPct}% MoM</span>
                </div>
                <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-blue-700 dark:text-sky-400 mt-1.5">${S().rp(mNow.sales)}</div>
              </div>
              <div class="ons-cockpit-card">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-semibold uppercase tracking-wider" style="color:var(--ons-text-soft)">Tahun Ini (${curWitaYr})</span>
                  <span class="px-2 py-0.5 rounded-full text-xs font-bold font-mono-num ${yoySalesPct >= 0 ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-600'}">${yoySalesPct >= 0 ? '+' : ''}${yoySalesPct}% YoY</span>
                </div>
                <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-blue-700 dark:text-sky-400 mt-1.5">${S().rp(yNow.sales)}</div>
              </div>
            </div>
          </div>

          ${seeCost ? `<div class="ons-card p-5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
                <div class="font-bold text-sm">Keuntungan Penjualan (Gross Profit)</div>
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div class="ons-cockpit-card">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-semibold uppercase tracking-wider" style="color:var(--ons-text-soft)">Bulan Ini (${S().esc(curMonthPrefix)})</span>
                  <span class="px-2 py-0.5 rounded-full text-xs font-bold font-mono-num ${momProfitPct >= 0 ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-600'}">${momProfitPct >= 0 ? '+' : ''}${momProfitPct}% MoM</span>
                </div>
                <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-emerald-600 mt-1.5">${S().rp(mNow.profit)}</div>
              </div>
              <div class="ons-cockpit-card">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-semibold uppercase tracking-wider" style="color:var(--ons-text-soft)">Tahun Ini (${curWitaYr})</span>
                  <span class="px-2 py-0.5 rounded-full text-xs font-bold font-mono-num ${yoyProfitPct >= 0 ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-600'}">${yoyProfitPct >= 0 ? '+' : ''}${yoyProfitPct}% YoY</span>
                </div>
                <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-emerald-600 mt-1.5">${S().rp(yNow.profit)}</div>
              </div>
            </div>
          </div>` : ''}
        </div>
      </div>

      <!-- Riwayat & Tren Penjualan -->
      <div class="space-y-3">
        <div class="ons-dash-sec-title">
          <span class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            <span>Riwayat &amp; Tren Penjualan</span>
          </span>
          ${_renderDashFilterBar(range, `<select aria-label="Granularitas Penjualan" onchange="window.setDashSalesGranularity(this.value)" class="ons-input text-xs py-1.5 px-3 w-auto font-semibold">
            <option value="harian" ${dashSalesGranularity === 'harian' ? 'selected' : ''}>Harian</option>
            <option value="mingguan" ${dashSalesGranularity === 'mingguan' ? 'selected' : ''}>Mingguan</option>
          </select>`)}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 ${seeCost ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3.5">
          <div class="ons-dash-stat-tile ${canPos ? 'is-clickable' : ''}" ${canPos ? `onclick="navigateView('pos','riwayat')"` : ''}>
            <span class="ons-dash-tile-ico bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 font-extrabold text-sm">Rp</span>
            <div class="min-w-0 flex-1"><div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Total Penjualan</div><div class="text-xl font-extrabold font-mono-num text-emerald-600 dark:text-emerald-400 leading-tight mt-1">${S().rp(rTotalSales)}</div></div>
          </div>
          <div class="ons-dash-stat-tile ${canPos ? 'is-clickable' : ''}" ${canPos ? `onclick="navigateView('pos','riwayat')"` : ''}>
            <span class="ons-dash-tile-ico bg-slate-100 dark:bg-slate-800 text-amber-600 dark:text-amber-400"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></span>
            <div class="min-w-0 flex-1"><div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Retur Penjualan</div><div class="text-xl font-extrabold font-mono-num text-amber-600 dark:text-amber-400 leading-tight mt-1">${S().rp(rTotalRetur)}</div></div>
          </div>
          <div class="ons-dash-stat-tile is-clickable" onclick="window.openDashLostSaleModal()">
            <span class="ons-dash-tile-ico bg-slate-100 dark:bg-slate-800 text-rose-600 dark:text-rose-400"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 10 4 4m0-4-4 4"/></svg></span>
            <div class="min-w-0 flex-1"><div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Penjualan Tertolak</div><div class="text-xl font-extrabold font-mono-num text-rose-600 dark:text-rose-400 leading-tight mt-1">${rLost.length} Kasus</div></div>
          </div>
          ${seeCost ? `<div class="ons-dash-stat-tile">
            <span class="ons-dash-tile-ico bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-sky-400"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg></span>
            <div class="min-w-0 flex-1"><div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Keuntungan Penjualan</div><div class="text-xl font-extrabold font-mono-num text-blue-700 dark:text-sky-400 leading-tight mt-1">${S().rp(rTotalProfit)}</div></div>
          </div>` : ''}
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="ons-card p-5 lg:col-span-8">
            ${_renderSvgVerticalBars(
              buckets,
              [
                { key: 'nilai', label: 'Total Nilai Penjualan', color: '#10B981', isCurrency: true },
                ...(seeCost ? [{ key: 'laba', label: 'Keuntungan Penjualan', color: '#0066FE', isCurrency: true }] : [])
              ],
              { isCurrency: true, ariaLabel: 'Grafik Riwayat Penjualan', unitHint: `${rValid.length} transaksi pada rentang ini` }
            )}
          </div>
          <div class="ons-card p-5 lg:col-span-4 flex flex-col justify-between gap-3">
            <div>
              <div class="font-bold text-sm">Ringkasan Frekuensi &amp; Kasir</div>
              <div class="text-xs mt-1" style="color:var(--ons-text-soft)">Total <b>${rValid.length} transaksi</b> selesai pada ${S().esc(range.label)} dengan omzet <b>${S().rp(rTotalSales)}</b>.</div>
            </div>
            <div class="space-y-2">
              <button type="button" onclick="window.openDashUserSalesModal()" class="ons-btn ons-btn-ghost w-full justify-between text-xs py-2.5 px-3 border" style="border-color:var(--ons-border)">
                <span class="font-bold text-emerald-700 dark:text-emerald-300">Rincian Penjualan Per User</span>
                <span aria-hidden="true">&rsaquo;</span>
              </button>
              ${canPos ? `<button type="button" onclick="navigateView('pos','riwayat')" class="ons-btn ons-btn-primary w-full text-xs py-2 font-bold">Buka Riwayat Nota Lengkap</button>` : ''}
            </div>
          </div>
        </div>
      </div>

      <!-- Jam Ramai & Heatmap Transaksi Apotek (Peak Hours) -->
      <div class="ons-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-start gap-2.5">
            <span class="w-8 h-8 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </span>
            <div class="flex items-center gap-1.5">
              <h3 class="font-extrabold text-sm sm:text-base" style="color:var(--ons-text-main)">Pola Kunjungan Pasien &amp; Jam Ramai (08:00 &ndash; 22:00)</h3>
              ${S().infoTooltip('Distribusi jam transaksi untuk optimalisasi jadwal shift apoteker & kesiapan kasir.')}
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            ${maxHourTrx > 0 ? `
              <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>
                <span>Puncak:</span>
                <span class="font-mono-num font-extrabold">${String(peakHour).padStart(2, '0')}:00 &ndash; ${String(peakHour).padStart(2, '0')}:59</span>
                <span class="font-normal opacity-85">(${maxHourTrx} nota)</span>
              </div>
            ` : `<span class="text-xs px-2.5 py-1 rounded-full border" style="background:var(--ons-bg-subtle);border-color:var(--ons-border);color:var(--ons-text-soft)">Belum ada pola jam</span>`}
          </div>
        </div>

        <!-- Shift Breakdown Cards (2 Shift Operasional Apotek + Luar Jam bila ada transaksi) -->
        ${(() => {
          const totalShiftTrx = shiftPagi + shiftSore + shiftOff;
          const pagiPct = totalShiftTrx > 0 ? Math.round((shiftPagi / totalShiftTrx) * 100) : 50;
          const sorePct = totalShiftTrx > 0 ? (shiftOff > 0 ? Math.round((shiftSore / totalShiftTrx) * 100) : (100 - pagiPct)) : 50;
          const offPct = totalShiftTrx > 0 && shiftOff > 0 ? Math.max(0, 100 - pagiPct - sorePct) : 0;
          return totalShiftTrx > 0 ? `<div class="space-y-1">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span class="text-blue-700 dark:text-sky-400">Shift Pagi ${pagiPct}% (${shiftPagi} nota)</span>
              <span class="text-emerald-700 dark:text-emerald-400">Shift Sore ${sorePct}% (${shiftSore} nota)</span>
              ${shiftOff > 0 ? `<span class="text-amber-700 dark:text-amber-400">Luar Jam ${offPct}% (${shiftOff} nota)</span>` : ''}
            </div>
            <div class="h-2 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
              <div class="h-full bg-blue-600 transition-all" style="width:${pagiPct}%"></div>
              <div class="h-full bg-emerald-600 transition-all" style="width:${sorePct}%"></div>
              ${shiftOff > 0 ? `<div class="h-full bg-amber-500 transition-all" style="width:${offPct}%"></div>` : ''}
            </div>
          </div>` : '';
        })()}
        <div class="grid grid-cols-1 sm:grid-cols-2 ${shiftOff > 0 ? 'lg:grid-cols-3' : ''} gap-3 text-xs">
          <div class="ons-cockpit-card flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                <span>Shift Pagi (08:00 &ndash; 15:00)</span>
                <span class="text-xs px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-300 font-semibold">7 Jam</span>
              </div>
              <div class="text-xl sm:text-2xl font-extrabold font-mono-num mt-1" style="color:var(--ons-text-main)">${shiftPagi} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">nota</span> &bull; <span class="text-sky-600 dark:text-sky-400 font-bold">${S().rp(shiftPagiOmzet)}</span></div>
              <div class="text-xs mt-0.5" style="color:var(--ons-text-soft)">Rata-rata: ${Math.round((shiftPagi / 7) * 10) / 10} transaksi/jam</div>
            </div>
            <span class="w-10 h-10 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
            </span>
          </div>
          <div class="ons-cockpit-card flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                <span>Shift Sore (15:00 &ndash; 22:00)</span>
                <span class="text-xs px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 font-semibold">7 Jam</span>
              </div>
              <div class="text-xl sm:text-2xl font-extrabold font-mono-num mt-1" style="color:var(--ons-text-main)">${shiftSore} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">nota</span> &bull; <span class="text-emerald-600 dark:text-emerald-400 font-bold">${S().rp(shiftSoreOmzet)}</span></div>
              <div class="text-xs mt-0.5" style="color:var(--ons-text-soft)">Rata-rata: ${Math.round((shiftSore / 7) * 10) / 10} transaksi/jam</div>
            </div>
            <span class="w-10 h-10 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
            </span>
          </div>
          ${shiftOff > 0 ? `<div class="ons-cockpit-card flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                <span>Luar Jam (23:00 &ndash; 07:59)</span>
              </div>
              <div class="text-xl sm:text-2xl font-extrabold font-mono-num mt-1" style="color:var(--ons-text-main)">${shiftOff} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">nota</span> &bull; <span class="text-amber-700 dark:text-amber-400 font-bold">${S().rp(shiftOffOmzet)}</span></div>
              <div class="text-xs mt-0.5" style="color:var(--ons-text-soft)">Transaksi dini hari / lembur malam</div>
            </div>
            <span class="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </span>
          </div>` : ''}
        </div>

        <!-- Heatmap Hourly Bars (Pagi 08-14, Sore 15-22, plus jam 00-07 / 23 bila nonzero) -->
        <div class="pt-1">
          <div class="ons-dash-chart-scroll">
            <div class="grid gap-1.5 items-end h-36 pt-6 pb-2.5 px-2.5 rounded-xl border min-w-[440px]" style="grid-template-columns:repeat(${displayHours.length},minmax(24px,1fr));background:var(--ons-bg-subtle);border-color:var(--ons-border)">
              ${(() => {
                const bars = [];
                const maxRef = Math.max(1, maxHourTrx);
                displayHours.forEach((h) => {
                  const cnt = hourlyCounts[h] || 0;
                  const omz = hourlyOmzets[h] || 0;
                  const heightPct = cnt > 0 ? Math.max(12, Math.round((cnt / maxRef) * 100)) : 6;
                  const isPeak = cnt > 0 && cnt === maxHourTrx;
                  const isOff = h < 8 || h === 23;
                  const shiftLbl = isOff ? 'Luar Jam' : (h < 15 ? 'Shift Pagi' : 'Shift Sore');
                  const barColor = isPeak
                    ? 'bg-amber-500 ring-2 ring-amber-400/70 shadow-sm'
                    : (isOff ? 'bg-amber-600' : (h < 15 ? 'bg-sky-500' : 'bg-emerald-500'));
                  bars.push(`
                    <div class="flex flex-col items-center h-full justify-end group relative ${h === 15 ? 'border-l pl-1' : ''}" style="${h === 15 ? 'border-color:var(--ons-border)' : ''}" title="Jam ${String(h).padStart(2, '0')}:00 (${shiftLbl}) &bull; ${cnt} Transaksi &bull; Omzet ${S().rp(omz)}">
                      <span class="text-xs font-mono-num font-bold mb-1 ${cnt > 0 ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition" style="color:var(--ons-text-main)">${cnt}</span>
                      <div class="w-full max-w-[22px] rounded-t-md transition-all ${barColor}" style="height:${heightPct}%;opacity:${cnt > 0 ? '0.95' : '0.24'}"></div>
                      <span class="text-xs font-mono-num mt-1.5 font-semibold ${isPeak ? 'text-amber-700 dark:text-amber-400 font-extrabold' : ''}" style="${isPeak ? '' : 'color:var(--ons-text-soft)'}">${String(h).padStart(2, '0')}</span>
                    </div>
                  `);
                });
                return bars.join('');
              })()}
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs px-1 mt-1.5 font-medium" style="color:var(--ons-text-soft)">
            <span>08:00 &bull; Shift Pagi</span>
            <span class="font-bold" style="color:var(--ons-text-main)">15:00 &bull; Pergantian Shift Sore</span>
            <span>22:00 &bull; Tutup</span>
          </div>
        </div>
      </div>

      <!-- Top Produk & Pelanggan Terloyal -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="ons-card overflow-hidden">
          <div class="ons-dash-status-head bg-amber-500/10 text-amber-700 dark:text-amber-300">
            <span class="flex items-center gap-2 font-bold">
              <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
              <span>Top 10 Produk Paling Laku</span>
            </span>
            ${canObat ? `<button type="button" onclick="navigateView('obat','obat')" class="text-xs font-bold underline">Katalog &rsaquo;</button>` : ''}
          </div>
          <div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
            <table class="ons-table ons-table-sticky-col ons-table-compact text-xs">
              <thead><tr><th>#</th><th>Nama Produk</th><th class="text-right">Terjual</th><th class="text-right">Total Nilai</th></tr></thead>
              <tbody>
                ${top10Produk.length ? top10Produk.map((p, i) => {
                  const sharePct = Math.max(10, Math.round((Number(p.qty || 0) / maxProdQty) * 100));
                  const badgeCls = i === 0 ? 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-400/25 dark:text-amber-200' : (i === 1 ? 'bg-blue-600 text-white' : (i === 2 ? 'bg-teal-600 text-white' : 'bg-slate-500/15 text-slate-700 dark:text-slate-300'));
                  return `<tr>
                    <td><span class="px-2 py-0.5 rounded font-mono-num font-extrabold text-xs ${badgeCls}">#${i + 1}</span></td>
                    <td class="font-semibold max-w-[140px] sm:max-w-none">
                      <div class="truncate">${S().esc(p.nama)}</div>
                      <div class="h-1 rounded-full bg-slate-200 dark:bg-slate-700 mt-1 max-w-[110px] overflow-hidden">
                        <div class="h-full bg-blue-500" style="width:${sharePct}%"></div>
                      </div>
                    </td>
                    <td class="text-right font-mono-num font-bold">${p.qty} unit</td>
                    <td class="text-right font-mono-num font-extrabold text-blue-600 dark:text-blue-400">${S().rp(p.total)}</td>
                  </tr>`;
                }).join('') : '<tr><td colspan="4" class="text-center py-6" style="color:var(--ons-text-soft)">Data transaksi belum tersedia pada rentang ini.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        <div class="ons-card overflow-hidden">
          <div class="ons-dash-status-head bg-sky-500/10 text-sky-700 dark:text-sky-300">
            <span class="flex items-center gap-2 font-bold">
              <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></svg>
              <span>Top 10 Pelanggan Terloyal</span>
            </span>
            ${canObat ? `<button type="button" onclick="navigateView('obat','pelanggan')" class="text-xs font-bold underline">Member &rsaquo;</button>` : ''}
          </div>
          <div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
            <table class="ons-table ons-table-sticky-col ons-table-compact text-xs">
              <thead><tr><th>#</th><th>Nama Pelanggan</th><th>Status</th><th class="text-right">Frek.</th><th class="text-right">Total Belanja</th></tr></thead>
              <tbody>
                ${top10Cust.length ? top10Cust.map((c, i) => `<tr>
                  <td class="font-mono-num">${i + 1}</td>
                  <td class="font-semibold max-w-[130px] sm:max-w-none truncate">${S().esc(c.nama)}</td>
                  <td><span class="badge-bpom ${c.isMember ? 'bpom-bebas' : 'bpom-terbatas'} font-semibold text-xs">${c.isMember ? 'Member' : 'Umum'}</span></td>
                  <td class="text-right font-mono-num">${c.nota} nota</td>
                  <td class="text-right font-mono-num font-extrabold text-emerald-600 dark:text-emerald-400">${S().rp(c.total)}</td>
                </tr>`).join('') : '<tr><td colspan="5" class="text-center py-6" style="color:var(--ons-text-soft)">Data pelanggan belum tersedia pada rentang ini.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>`;
  }

  function renderDashboardPembelianTab(st, cabId, seeCost, nowDt, range, canDefecta, canFaktur, canFin) {
    if (!seeCost) {
      return `<div class="ons-card p-6 text-center space-y-2">
        <div class="font-bold text-sm">Akses Terbatas: Dashboard Pembelian</div>
        <p class="text-xs" style="color:var(--ons-text-soft)">Data nilai pembelian, SP PBF, dan hutang faktur hanya tersedia untuk Pemilik dan APJ.</p>
        <button type="button" onclick="window.setDashboardTab('umum')" class="ons-btn ons-btn-primary text-xs">Kembali ke Dashboard Umum</button>
      </div>`;
    }

    const branchSp = (st.suratPesanan || []).filter((sp) => sameCabang_(sp, cabId));
    const branchFaktur = (st.fakturPbf || []).filter((f) => sameCabang_(f, cabId));

    const rencanaPembelianRp = (st.masterObat || []).reduce((sum, o) => {
      const stok = S().getSellableStok(o.id_obat);
      if (!(S().isCriticalStock ? S().isCriticalStock(o, stok) : stok <= 0)) return sum;
      const qtyOrder = S().calcSuggestedOrderQty ? S().calcSuggestedOrderQty(o, stok) : 1;
      return sum + qtyOrder * Number(o.hpp_terakhir || o.hpp_avg || 0);
    }, 0);

    const openSpList = branchSp.filter((sp) => !['SELESAI_DITERIMA', 'DITERIMA_PENUH', 'BATAL', 'DIBATALKAN'].includes(String(sp.status_sp || '').toUpperCase()));
    const pesananAktifRp = openSpList.reduce((s, sp) => s + Number(sp.estimasi_total || 0), 0);

    const openFakturList = branchFaktur
      .filter((f) => _isValidActiveFaktur(f) && Number(f.sisa_hutang || 0) > 0)
      .slice()
      .sort((a, b) => String(a.tgl_jatuh_tempo || '9999-12-31').localeCompare(String(b.tgl_jatuh_tempo || '9999-12-31')));
    const hutangPembelianRp = openFakturList.reduce((s, f) => s + Number(f.sisa_hutang || 0), 0);
    const apNearDueList = openFakturList.filter((f) => f.tgl_jatuh_tempo && S().daysUntil(f.tgl_jatuh_tempo) <= 7);
    const apNearDueCount = apNearDueList.length;

    const rSp = branchSp.filter((sp) => !['BATAL', 'DIBATALKAN'].includes(String(sp.status_sp || '').toUpperCase()) && _inDashRange(sp.tanggal || sp.created_at, range));
    const rFaktur = branchFaktur.filter((f) => _isValidActiveFaktur(f) && _inDashRange(f.tgl_faktur || f.tanggal_faktur || f.created_at, range));
    const hppMapsPur = _getDashHppMaps(st);
    const rReturMuts = (st.mutasiStok || []).filter((m) => {
      if (!sameCabang_(m, cabId)) return false;
      const jm = String(m.jenis_mutasi || '').toUpperCase();
      if (!(jm.includes('RETUR_PBF') || jm.includes('RETUR_PEMBELIAN'))) return false;
      return _inDashRange(m.timestamp || m.tanggal || m.created_at, range);
    });
    const calcMutReturRp = (m) => {
      if (!m) return 0;
      const qty = Math.abs(Number(m.qty_ubah || 0));
      const bt = m.id_batch ? hppMapsPur.batchById.get(m.id_batch) : null;
      const ob = m.id_obat ? hppMapsPur.obatMap.get(m.id_obat) : null;
      const hrMatch = /\[H_RETUR:([0-9.]+)\]/i.exec(String(m.catatan || ''));
      const hpp = Number(
        (hrMatch ? hrMatch[1] : 0) ||
        (bt && (bt.hpp_beli || bt.hpp_batch)) ||
        m.hpp_unit || m.harga_retur ||
        (ob && (ob.hpp_avg || ob.hpp_terakhir)) || 0
      );
      if (qty > 0 && hpp > 0) return Math.round(qty * hpp);
      return Math.max(0, Number(m.nilai_retur || m.nominal || 0));
    };
    const rReturEventCount = new Set(rReturMuts.map((m, i) => String(m.referensi_id || m.id_mutasi || ('RET-' + i)))).size;
    const rSpRp = rSp.reduce((s, sp) => s + Number(sp.estimasi_total || 0), 0);
    const rFakturRp = rFaktur.reduce((s, f) => s + Number(f.netto_hutang || f.total_bruto || 0), 0);
    const rReturRp = rReturMuts.reduce((s, m) => s + calcMutReturRp(m), 0);

    const buckets = _getBucketKeys(range, dashPurchaseGranularity).map((bk) => {
      const fList = rFaktur.filter((f) => {
        const y = toLocalYmd_(f.tgl_faktur || f.tanggal_faktur || f.created_at);
        return y >= bk.startYmd && y <= bk.endYmd;
      });
      const retList = rReturMuts.filter((m) => {
        const y = toLocalYmd_(m.timestamp || m.tanggal || m.created_at);
        return y >= bk.startYmd && y <= bk.endYmd;
      });
      return {
        label: bk.label,
        shortLabel: bk.shortLabel,
        faktur: fList.reduce((s, f) => s + Number(f.netto_hutang || f.total_bruto || 0), 0),
        retur: retList.reduce((s, m) => s + calcMutReturRp(m), 0)
      };
    });

    return `<div class="space-y-5">
      <!-- Sub-Hero Executive Banner Pembelian & PBF -->
      <div class="ons-subhero-banner is-pembelian">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-start gap-3 min-w-0">
            <span class="w-10 h-10 rounded-xl bg-sky-500/12 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
              <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
            </span>
            <div class="min-w-0 flex items-center gap-2">
              <h2 class="text-base sm:text-lg font-extrabold tracking-tight" style="color:var(--ons-text-main)">Pusat Kendali Pengadaan Obat &amp; Hutang PBF</h2>
              ${S().infoTooltip('Kendalikan rencana order defecta, status Surat Pesanan (SP) & jadwal jatuh tempo tagihan PBF.')}
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            ${canDefecta ? `<button type="button" onclick="navigateView('faktur','defecta')" class="ons-btn ons-btn-primary text-xs px-3.5 py-1.5 shadow-sm font-bold flex items-center gap-1.5"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg><span>Rencana Order (Defecta)</span></button>` : ''}
            ${canDefecta ? `<button type="button" onclick="navigateView('defecta','sp')" class="ons-btn ons-btn-ghost text-xs py-1.5 px-3">Buka Buku SP &rsaquo;</button>` : ''}
            ${canFin ? `<button type="button" onclick="navigateView('finance','hutang')" class="ons-btn ons-btn-ghost text-xs py-1.5 px-3">Buku Hutang PBF &rsaquo;</button>` : ''}
          </div>
        </div>
      </div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">Komitmen Pengadaan</div>
          <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-blue-700 dark:text-sky-400 mt-1">${S().rp(rencanaPembelianRp + pesananAktifRp + hutangPembelianRp)}</div>
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">Pesanan Aktif</div>
          <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-slate-900 dark:text-white mt-1">${openSpList.length} SP</div>
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">Faktur Belum Lunas</div>
          <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-amber-700 dark:text-amber-400 mt-1">${openFakturList.length} Faktur</div>
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">Jatuh Tempo &le;7 Hari</div>
          <div class="text-xl sm:text-2xl font-extrabold font-mono-num ${apNearDueCount > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'} mt-1">${apNearDueCount} Faktur</div>
        </div>
      </div>
      ${(() => {
        let apOver = 0; let ap3d = 0; let ap7d = 0; let apLater = 0;
        openFakturList.forEach((f) => {
          const val = Number(f.sisa_hutang || 0);
          const d = f.tgl_jatuh_tempo ? S().daysUntil(f.tgl_jatuh_tempo) : 999;
          if (d < 0) apOver += val;
          else if (d <= 3) ap3d += val;
          else if (d <= 7) ap7d += val;
          else apLater += val;
        });
        const apTotAll = Math.max(1, apOver + ap3d + ap7d + apLater);
        const segs = [
          { lbl: 'Lewat Tempo', val: apOver, cls: 'bg-rose-500', txt: 'text-rose-700 dark:text-rose-400' },
          { lbl: 'Tempo 0–3h', val: ap3d, cls: 'bg-amber-500', txt: 'text-amber-700 dark:text-amber-400' },
          { lbl: 'Tempo 4–7h', val: ap7d, cls: 'bg-sky-500', txt: 'text-sky-700 dark:text-sky-400' },
          { lbl: 'Tempo >7h', val: apLater, cls: 'bg-emerald-500', txt: 'text-emerald-700 dark:text-emerald-400' }
        ];
        return openFakturList.length ? `<div class="ons-card p-3.5 space-y-1.5 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold uppercase tracking-wider text-xs" style="color:var(--ons-text-soft)">Sebaran Aging Hutang PBF</span>
            <div class="flex flex-wrap items-center gap-3">
              ${segs.map((sg) => `<span class="inline-flex items-center gap-1 font-semibold ${sg.txt}"><span class="w-2 h-2 rounded-full ${sg.cls}"></span>${sg.lbl}: <b class="font-mono-num">${S().rp(sg.val)}</b></span>`).join('')}
            </div>
          </div>
          <div class="h-2 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800 gap-0.5">
            ${segs.filter((s) => s.val > 0).map((sg) => `<div class="${sg.cls} h-full" style="width:${Math.max(3, Math.round((sg.val / apTotAll) * 100))}%" title="${sg.lbl}: ${S().rp(sg.val)}"></div>`).join('')}
          </div>
        </div>` : '';
      })()}

      <!-- Kartu Status Pembelian -->
      <div class="space-y-3">
        <div class="ons-dash-sec-title">
          <span class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-sky-500"></span>
            <span>Status Pengadaan &amp; Hutang Berjalan</span>
          </span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div class="ons-dash-stat-tile ${canDefecta ? 'is-clickable' : ''}" ${canDefecta ? `onclick="navigateView('faktur','defecta')"` : ''}>
            <span class="ons-dash-tile-ico bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/></svg></span>
            <div class="min-w-0 flex-1"><div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Rencana Pembelian (Defecta)</div><div class="text-xl font-extrabold font-mono-num text-emerald-600 dark:text-emerald-400 leading-tight mt-1">${S().rp(rencanaPembelianRp)}</div></div>
          </div>
          <div class="ons-dash-stat-tile ${canDefecta ? 'is-clickable' : ''}" ${canDefecta ? `onclick="navigateView('defecta','sp')"` : ''}>
            <span class="ons-dash-tile-ico bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-sky-400"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></span>
            <div class="min-w-0 flex-1"><div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Pesanan Aktif (${openSpList.length} SP)</div><div class="text-xl font-extrabold font-mono-num text-blue-700 dark:text-sky-400 leading-tight mt-1">${S().rp(pesananAktifRp)}</div></div>
          </div>
          <div class="ons-dash-stat-tile ${canFin ? 'is-clickable' : ''}" ${canFin ? `onclick="navigateView('finance','hutang')"` : ''}>
            <span class="ons-dash-tile-ico bg-slate-100 dark:bg-slate-800 text-amber-600 dark:text-amber-400"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h10M7 14h6"/></svg></span>
            <div class="min-w-0 flex-1"><div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Hutang Pembelian (${openFakturList.length} Faktur)</div><div class="text-xl font-extrabold font-mono-num text-amber-600 dark:text-amber-400 leading-tight mt-1">${S().rp(hutangPembelianRp)}</div></div>
          </div>
        </div>
      </div>

      <!-- 2 Tabel Kritis Pengadaan -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="ons-card overflow-hidden">
          <div class="ons-dash-status-head bg-rose-500/10 text-rose-700 dark:text-rose-300">
            <span class="flex items-center gap-2 font-bold min-w-0">
              <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              <span class="leading-snug">Jatuh Tempo Faktur (H-7)</span>
            </span>
            ${canFaktur ? `<button type="button" onclick="navigateView('faktur','daftar')" class="text-xs font-bold underline shrink-0">Daftar Faktur &rsaquo;</button>` : ''}
          </div>
          <div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
            <table class="ons-table ons-table-sticky-col ons-table-compact text-xs">
              <thead><tr><th class="w-8">#</th><th>Supplier PBF</th><th>Tempo</th><th>Urgensi</th><th class="text-right">Sisa Hutang</th></tr></thead>
              <tbody>
                ${openFakturList.length ? openFakturList.slice(0, 6).map((f, i) => {
                  const d = f.tgl_jatuh_tempo ? S().daysUntil(f.tgl_jatuh_tempo) : 999;
                  const badgeCls = d < 0 ? 'bpom-keras' : (d <= 3 ? 'bpom-keras' : (d <= 7 ? 'bpom-prekursor' : 'bpom-bebas'));
                  const badgeTxt = d < 0 ? ('Lewat ' + Math.abs(d) + 'h') : (d === 0 ? 'Hari Ini' : ('H-' + d));
                  return `<tr class="cursor-pointer hover:bg-blue-500/5 transition" onclick="if(window.openFakturDetailModal)window.openFakturDetailModal('${S().escJs(f.id_beli || f.id_faktur || f.no_faktur_pbf)}')">
                    <td class="font-mono-num">${i + 1}</td>
                    <td class="font-semibold max-w-[130px] sm:max-w-[165px] truncate">${S().esc(f.id_pbf || f.nama_pbf || '-')}</td>
                    <td class="font-mono-num">${S().esc(f.tgl_jatuh_tempo ? S().formatEd(f.tgl_jatuh_tempo) : '-')}</td>
                    <td><span class="badge-bpom ${badgeCls} font-mono-num font-bold">${badgeTxt}</span></td>
                    <td class="text-right font-mono-num font-bold text-amber-600 dark:text-amber-400">${S().rp(f.sisa_hutang)}</td>
                  </tr>`;
                }).join('') : '<tr><td colspan="5" class="text-center py-6" style="color:var(--ons-text-soft)">Semua tagihan faktur PBF lunas / tidak ada hutang aktif.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        <div class="ons-card overflow-hidden">
          <div class="ons-dash-status-head bg-sky-500/10 text-sky-700 dark:text-sky-300">
            <span class="flex items-center gap-2 font-bold min-w-0">
              <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>
              <span class="leading-snug">Pesanan Aktif (SP PBF)</span>
            </span>
            ${canDefecta ? `<button type="button" onclick="navigateView('defecta','sp')" class="text-xs font-bold underline shrink-0">Surat Pesanan &rsaquo;</button>` : ''}
          </div>
          <div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
            <table class="ons-table ons-table-sticky-col ons-table-compact text-xs">
              <thead><tr><th class="w-8">#</th><th>Supplier PBF</th><th>Tgl. SP</th><th>Status</th><th class="text-right">Estimasi</th></tr></thead>
              <tbody>
                ${openSpList.length ? openSpList.slice(0, 6).map((sp, i) => `<tr class="cursor-pointer hover:bg-blue-500/5 transition" onclick="if(window.openSpA4PreviewModal)window.openSpA4PreviewModal('${S().escJs(sp.id_sp)}')">
                  <td class="font-mono-num">${i + 1}</td>
                  <td class="font-semibold max-w-[130px] sm:max-w-[165px] truncate">${S().esc(sp.nama_pbf || sp.id_pbf || '-')}</td>
                  <td class="font-mono-num">${S().esc(sp.tanggal || '-')}</td>
                  <td><span class="badge-bpom bpom-prekursor font-bold text-xs">${S().esc(sp.status_sp || 'AKTIF')}</span></td>
                  <td class="text-right font-mono-num font-bold text-blue-600 dark:text-blue-400">${S().rp(sp.estimasi_total || 0)}</td>
                </tr>`).join('') : '<tr><td colspan="5" class="text-center py-6" style="color:var(--ons-text-soft)">Semua Surat Pesanan sudah selesai diterima / tidak ada SP aktif.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Riwayat Pembelian & Pengadaan -->
      <div class="space-y-3">
        <div class="ons-dash-sec-title">
          <span class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
            <span>Riwayat Pembelian &amp; Penerimaan Barang PBF</span>
          </span>
          ${_renderDashFilterBar(range, `<select aria-label="Granularitas Pembelian" onchange="window.setDashPurchaseGranularity(this.value)" class="ons-input text-xs py-1.5 px-3 w-auto font-semibold">
            <option value="harian" ${dashPurchaseGranularity === 'harian' ? 'selected' : ''}>Harian</option>
            <option value="mingguan" ${dashPurchaseGranularity === 'mingguan' ? 'selected' : ''}>Mingguan</option>
          </select>`)}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div class="ons-dash-stat-tile">
            <span class="ons-dash-tile-ico bg-emerald-500/12 text-emerald-600"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/></svg></span>
            <div><div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Pesanan Pembelian (${rSp.length} SP)</div><div class="text-lg font-extrabold font-mono-num text-emerald-600">${S().rp(rSpRp)}</div></div>
          </div>
          <div class="ons-dash-stat-tile">
            <span class="ons-dash-tile-ico bg-blue-500/12 text-blue-600"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2"/></svg></span>
            <div><div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Faktur Pembelian (${rFaktur.length} Faktur)</div><div class="text-lg font-extrabold font-mono-num text-blue-600">${S().rp(rFakturRp)}</div></div>
          </div>
          <div class="ons-dash-stat-tile">
            <span class="ons-dash-tile-ico bg-rose-500/12 text-rose-600"><svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></span>
            <div><div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Retur Pembelian (${rReturEventCount}${rReturMuts.length > rReturEventCount ? (' &bull; ' + rReturMuts.length + ' item') : ''})</div><div class="text-lg font-extrabold font-mono-num text-rose-600">${S().rp(rReturRp)}</div></div>
          </div>
        </div>
        <div class="ons-card p-5">
          ${_renderSvgVerticalBars(
            buckets,
            [
              { key: 'faktur', label: 'Faktur Pembelian Masuk', color: '#38BDF8', isCurrency: true },
              { key: 'retur', label: 'Retur Pembelian ke PBF', color: '#F43F5E', isCurrency: true }
            ],
            { isCurrency: true, ariaLabel: 'Grafik Riwayat Pembelian', unitHint: `Total penerimaan faktur ${S().rp(rFakturRp)}` }
          )}
        </div>
      </div>
    </div>`;
  }

  function renderDashboardPersediaanTab(st, cabId, seeCost, nowDt, range, invStatus, canGudang, canDefecta, canFaktur) {
    const obatById = {};
    (st.masterObat || []).forEach((o) => { obatById[o.id_obat] = o; });
    const batchById = {};
    (st.stokBatch || []).forEach((b) => { if (b && b.id_batch) batchById[b.id_batch] = b; });
    (invStatus.activeBatches || []).forEach((b) => { if (b && b.id_batch && !batchById[b.id_batch]) batchById[b.id_batch] = b; });
    const allSupMuts = (st.mutasiStok || []).filter((m) => {
      if (!sameCabang_(m, cabId) || !m.timestamp) return false;
      if (dashInvSupplier !== 'SEMUA') {
        const ob = obatById[m.id_obat];
        if (!ob || String(ob.pbf_utama || '') !== dashInvSupplier) return false;
      }
      return true;
    });
    const rangeAllMuts = allSupMuts.filter((m) => _inDashRange(m.timestamp, range));
    const muts = rangeAllMuts.filter((m) => {
      const jm = String(m.jenis_mutasi || '').toUpperCase();
      if (dashInvJenis === 'SEMUA') return true;
      if (dashInvJenis === 'PENJUALAN') return (jm.includes('PENJUALAN') || jm.includes('KELUAR_POS')) && !jm.includes('RETUR');
      if (dashInvJenis === 'PEMBELIAN') return (jm.includes('PEMBELIAN') && !jm.includes('RETUR')) || jm.includes('MASUK_PBF') || jm.includes('GRN') || jm.includes('KONSINYASI_MASUK') || jm.includes('SALDO_AWAL_IMPORT');
      if (dashInvJenis === 'OPNAME') return jm.includes('OPNAME') || jm.includes('PENYESUAIAN');
      if (dashInvJenis === 'RETUR') return jm.includes('RETUR');
      return jm.includes(dashInvJenis);
    });

    const getMutUnitHpp = (m) => {
      const bt = m && m.id_batch ? batchById[m.id_batch] : null;
      const ob = m && m.id_obat ? obatById[m.id_obat] : null;
      return Number(
        (bt && (bt.hpp_beli || bt.hpp_batch)) ||
        (m && (m.hpp_unit || m.hpp_beli)) ||
        (ob && (ob.hpp_avg || ob.hpp_terakhir)) ||
        0
      );
    };
    const getMutVal = (m) => Math.abs(Number(m.qty_ubah || 0)) * getMutUnitHpp(m);
    const getMutSignedVal = (m) => Number(m.qty_ubah || 0) * getMutUnitHpp(m);

    let penyesuaianRp = 0; let penyesuaianQty = 0;
    let mutasiLainRp = 0; let mutasiLainQty = 0;
    let terjualRp = 0; let terjualQty = 0;
    let pembelianRp = 0; let pembelianQty = 0;
    muts.forEach((m) => {
      const jm = String(m.jenis_mutasi || '').toUpperCase();
      const q = Number(m.qty_ubah || 0);
      const val = getMutVal(m);
      if (jm.includes('OPNAME') || jm.includes('PENYESUAIAN')) {
        penyesuaianQty += q;
        penyesuaianRp += (q >= 0 ? val : -val);
      } else if (jm.includes('RETUR_PENJUALAN') || jm.includes('RETUR_KARANTINA')) {
        mutasiLainQty += q;
        mutasiLainRp += (q >= 0 ? val : -val);
      } else if (jm.includes('RETUR_PBF') || jm.includes('RETUR_PEMBELIAN') || jm.includes('KONSINYASI_RETUR')) {
        mutasiLainQty += q;
        mutasiLainRp += (q >= 0 ? val : -val);
      } else if ((jm.includes('PENJUALAN') || jm.includes('KELUAR_POS')) && !jm.includes('RETUR')) {
        terjualQty += Math.abs(q);
        terjualRp += val;
      } else if (q >= 0 && (jm.includes('PEMBELIAN') || jm.includes('MASUK_PBF') || jm.includes('GRN') || jm.includes('KONSINYASI_MASUK') || jm.includes('TRANSFER_MASUK_CABANG') || jm.includes('RETUR_TUKAR_MASUK') || jm.includes('SALDO_AWAL_IMPORT'))) {
        pembelianQty += Math.abs(q);
        pembelianRp += val;
      } else {
        mutasiLainQty += q;
        mutasiLainRp += (q >= 0 ? val : -val);
      }
    });

    let liveScopedVal = 0;
    let liveScopedUnits = 0;
    (invStatus.activeBatches || []).forEach((b) => {
      const ob = obatById[b.id_obat];
      if (dashInvSupplier !== 'SEMUA' && (!ob || String(ob.pbf_utama || '') !== dashInvSupplier)) return;
      const q = Number(b.qty_sisa || 0);
      const hpp = Number(b.hpp_beli || (ob && (ob.hpp_avg || ob.hpp_terakhir)) || 0);
      liveScopedUnits += q;
      liveScopedVal += q * hpp;
    });

    let deltaAfterEndUnits = 0;
    let deltaAfterEndRp = 0;
    allSupMuts.forEach((m) => {
      if (toLocalYmd_(m.timestamp) > range.endYmd) {
        deltaAfterEndUnits += Number(m.qty_ubah || 0);
        deltaAfterEndRp += getMutSignedVal(m);
      }
    });
    const persediaanAkhirUnits = Math.max(0, liveScopedUnits - deltaAfterEndUnits);
    const persediaanAkhirRp = Math.max(0, liveScopedVal - deltaAfterEndRp);

    let netRangeUnits = 0;
    let netRangeRp = 0;
    rangeAllMuts.forEach((m) => {
      netRangeUnits += Number(m.qty_ubah || 0);
      netRangeRp += getMutSignedVal(m);
    });
    const persediaanAwalUnits = Math.max(0, persediaanAkhirUnits - netRangeUnits);
    const persediaanAwalRp = Math.max(0, persediaanAkhirRp - netRangeRp);

    const buckets = _getBucketKeys(range, 'harian');
    let runningVal = persediaanAwalRp;
    let runningUnits = persediaanAwalUnits;
    const invTrendPoints = buckets.map((bk) => {
      const dayMuts = rangeAllMuts.filter((m) => {
        const y = toLocalYmd_(m.timestamp);
        return y >= bk.startYmd && y <= bk.endYmd;
      });
      dayMuts.forEach((m) => {
        const q = Number(m.qty_ubah || 0);
        runningUnits = Math.max(0, runningUnits + q);
        runningVal = Math.max(0, runningVal + getMutSignedVal(m));
      });
      return { label: bk.label, shortLabel: bk.shortLabel, val: seeCost ? runningVal : runningUnits };
    });
    if (invTrendPoints.length) {
      invTrendPoints[invTrendPoints.length - 1].val = seeCost ? persediaanAkhirRp : persediaanAkhirUnits;
    }

    const fmtCard = (rpVal, qtyVal, prefix) => seeCost ? ((prefix || '') + S().rp(rpVal)) : `${qtyVal} unit`;

    const totalKatalog = (st.masterObat || []).length;
    const safeStockCount = Math.max(0, totalKatalog - invStatus.defectaProducts.length);
    const safeStockPct = totalKatalog > 0 ? Math.round((safeStockCount / totalKatalog) * 100) : 0;

    // Prioritas Defecta Kritis
    const defectaList = (st.masterObat || []).filter((o) => {
      const stok = S().getSellableStok(o.id_obat);
      return S().isCriticalStock ? S().isCriticalStock(o, stok) : stok <= 0;
    }).slice(0, 5);

    return `<div class="space-y-5">
      <!-- Sub-Hero Executive Banner Persediaan -->
      <div class="ons-subhero-banner is-persediaan space-y-3.5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-start gap-3 min-w-0">
            <span class="w-10 h-10 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
              <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>
            </span>
            <div class="min-w-0 flex items-center gap-2">
              <h2 class="text-base sm:text-lg font-extrabold tracking-tight" style="color:var(--ons-text-main)">Valuasi Persediaan, Arus Mutasi &amp; Kontrol FEFO</h2>
              ${S().infoTooltip(seeCost ? 'Pantau nilai aset gudang (HPP), mutasi masuk-keluar stok, kontrol kadaluarsa & prioritas defecta.' : 'Pantau ketersediaan stok gudang, mutasi masuk-keluar stok, kontrol kadaluarsa & prioritas defecta.')}
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            ${canGudang ? `<button type="button" onclick="navigateView('gudang','opname')" class="ons-btn ons-btn-primary text-xs px-3.5 py-1.5 shadow-sm font-bold flex items-center gap-1.5"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg><span>Stok Opname</span></button>` : ''}
            ${canGudang ? `<button type="button" onclick="navigateView('gudang','batch')" class="ons-btn ons-btn-ghost text-xs py-1.5 px-3">Kontrol FEFO ED &rsaquo;</button>` : ''}
            ${canDefecta ? `<button type="button" onclick="navigateView('faktur','defecta')" class="ons-btn ons-btn-ghost text-xs py-1.5 px-3">Defecta Kritis &rsaquo;</button>` : ''}
          </div>
        </div>
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t text-xs" style="border-color:var(--ons-border)">
          <div class="ons-cockpit-card">
            <div class="ons-cockpit-label">${seeCost ? 'Total Valuasi Aset' : 'Total Stok Fisik'}</div>
            <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-emerald-600 dark:text-emerald-400 mt-1">${seeCost ? S().rp(persediaanAkhirRp) : (persediaanAkhirUnits + ' unit')}</div>
          </div>
          <div class="ons-cockpit-card">
            <div class="ons-cockpit-label">Katalog Obat</div>
            <div class="text-xl sm:text-2xl font-extrabold font-mono-num mt-1" style="color:var(--ons-text-main)">${totalKatalog} produk</div>
          </div>
          <div class="ons-cockpit-card">
            <div class="ons-cockpit-label">Stok Aman</div>
            <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-blue-700 dark:text-sky-400 mt-1">${safeStockPct}%</div>
          </div>
          <div class="ons-cockpit-card">
            <div class="ons-cockpit-label">Batch Aktif</div>
            <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-slate-900 dark:text-white mt-1">${invStatus.activeBatches.length} batch</div>
          </div>
        </div>
        ${totalKatalog > 0 ? `<div class="pt-2.5 border-t space-y-1.5 text-xs" style="border-color:var(--ons-border)">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold uppercase tracking-wider text-xs" style="color:var(--ons-text-soft)">Ketersediaan Stok Aman (${totalKatalog} SKU)</span>
            <div class="flex flex-wrap items-center gap-3">
              <span class="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>Aman: <b class="font-mono-num">${safeStockCount}</b></span>
              <span class="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold"><span class="w-2 h-2 rounded-full bg-amber-500"></span>Defecta/Menipis: <b class="font-mono-num">${invStatus.defectaProducts.length}</b></span>
              <span class="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 font-semibold"><span class="w-2 h-2 rounded-full bg-sky-500"></span>Near ED &le;90h: <b class="font-mono-num">${invStatus.nearEdBatches.length} batch</b></span>
              <span class="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold"><span class="w-2 h-2 rounded-full bg-rose-500"></span>Expired: <b class="font-mono-num">${invStatus.expiredBatches.length} batch</b></span>
            </div>
          </div>
          <div class="h-2 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800 gap-0.5">
            ${safeStockCount > 0 ? `<div class="bg-emerald-500 h-full" style="width:${Math.max(4, Math.round((safeStockCount / totalKatalog) * 100))}%"></div>` : ''}
            ${invStatus.defectaProducts.length > 0 ? `<div class="bg-amber-500 h-full" style="width:${Math.max(4, Math.round((invStatus.defectaProducts.length / totalKatalog) * 100))}%"></div>` : ''}
          </div>
        </div>` : ''}
      </div>

      <!-- Arus Mutasi Persediaan (Alur Akuntansi Stok 6 Kartu) -->
      <div class="space-y-3">
        <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div class="ons-dash-sec-title">
            <span class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
              <span>Arus Mutasi Stok (${S().esc(range.label)})</span>
            </span>
          </div>
          <div class="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2">
            <select aria-label="Filter Jenis Mutasi" onchange="window.setDashInvFilter(this.value, '${S().escJs(dashInvSupplier)}')" class="ons-input text-xs py-1.5 px-3 w-full sm:w-auto font-semibold">
              <option value="SEMUA" ${dashInvJenis === 'SEMUA' ? 'selected' : ''}>Semua Mutasi</option>
              <option value="PENJUALAN" ${dashInvJenis === 'PENJUALAN' ? 'selected' : ''}>Penjualan POS</option>
              <option value="PEMBELIAN" ${dashInvJenis === 'PEMBELIAN' ? 'selected' : ''}>Pembelian / GRN</option>
              <option value="OPNAME" ${dashInvJenis === 'OPNAME' ? 'selected' : ''}>Penyesuaian / Opname</option>
              <option value="RETUR" ${dashInvJenis === 'RETUR' ? 'selected' : ''}>Retur</option>
            </select>
            ${seeCost ? `<select aria-label="Filter Supplier Persediaan" onchange="window.setDashInvFilter('${S().escJs(dashInvJenis)}', this.value)" class="ons-input text-xs py-1.5 px-3 w-full sm:w-auto font-semibold">
              <option value="SEMUA" ${dashInvSupplier === 'SEMUA' ? 'selected' : ''}>Semua Supplier</option>
              ${(st.supplierPbf || []).map((p) => `<option value="${S().esc(p.nama_pbf)}" ${dashInvSupplier === p.nama_pbf ? 'selected' : ''}>${S().esc(p.nama_pbf)}</option>`).join('')}
            </select>` : ''}
            ${_renderDashFilterBar(range)}
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <div class="ons-cockpit-card ons-dash-flow-card flex-col items-start gap-1">
            <div class="flex items-center justify-between w-full gap-1">
              <span class="ons-cockpit-label">Saldo Awal</span>
              <span class="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center text-xs font-bold shrink-0">&bull;</span>
            </div>
            <div class="text-xl sm:text-2xl font-extrabold font-mono-num mt-1.5 leading-tight break-words" style="color:var(--ons-text-main)">${seeCost ? S().rp(persediaanAwalRp) : (persediaanAwalUnits + ' unit')}</div>
          </div>

          <div class="ons-cockpit-card ons-dash-flow-card flex-col items-start gap-1">
            <div class="flex items-center justify-between w-full gap-1">
              <span class="ons-cockpit-label">(+) Pembelian</span>
              <span class="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-sky-400 flex items-center justify-center text-xs font-bold shrink-0">+</span>
            </div>
            <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-blue-700 dark:text-sky-400 mt-1.5 leading-tight break-words">${seeCost ? `${fmtCard(pembelianRp, pembelianQty)}<span class="block text-xs font-semibold mt-1 font-sans" style="color:var(--ons-text-soft)">${pembelianQty} unit masuk</span>` : `${pembelianQty} unit masuk`}</div>
          </div>

          <div class="ons-cockpit-card ons-dash-flow-card flex-col items-start gap-1">
            <div class="flex items-center justify-between w-full gap-1">
              <span class="ons-cockpit-label">(-) Terjual POS</span>
              <span class="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-bold shrink-0">&minus;</span>
            </div>
            <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-emerald-600 dark:text-emerald-400 mt-1.5 leading-tight break-words">${seeCost ? `${fmtCard(terjualRp, terjualQty)}<span class="block text-xs font-semibold mt-1 font-sans" style="color:var(--ons-text-soft)">${terjualQty} unit keluar</span>` : `${terjualQty} unit keluar`}</div>
          </div>

          <div class="ons-cockpit-card ons-dash-flow-card flex-col items-start gap-1">
            <div class="flex items-center justify-between w-full gap-1">
              <span class="ons-cockpit-label">(&plusmn;) Opname</span>
              <span class="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xs font-bold shrink-0">&plusmn;</span>
            </div>
            <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-amber-600 dark:text-amber-400 mt-1.5 leading-tight break-words">${seeCost ? `${fmtCard(penyesuaianRp, penyesuaianQty)}<span class="block text-xs font-semibold mt-1 font-sans" style="color:var(--ons-text-soft)">${penyesuaianQty >= 0 ? '+' : ''}${penyesuaianQty} unit selisih</span>` : `${penyesuaianQty >= 0 ? '+' : ''}${penyesuaianQty} unit selisih`}</div>
          </div>

          <div class="ons-cockpit-card ons-dash-flow-card flex-col items-start gap-1">
            <div class="flex items-center justify-between w-full gap-1">
              <span class="ons-cockpit-label">(&plusmn;) Mutasi Lain</span>
              <span class="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center text-xs font-bold shrink-0">&sim;</span>
            </div>
            <div class="text-xl sm:text-2xl font-extrabold font-mono-num mt-1.5 leading-tight break-words" style="color:var(--ons-text-main)">${seeCost ? `${fmtCard(mutasiLainRp, mutasiLainQty)}<span class="block text-xs font-semibold mt-1 font-sans" style="color:var(--ons-text-soft)">${mutasiLainQty >= 0 ? '+' : ''}${mutasiLainQty} unit internal</span>` : `${mutasiLainQty >= 0 ? '+' : ''}${mutasiLainQty} unit internal`}</div>
          </div>

          <div class="ons-cockpit-card ons-dash-flow-card flex-col items-start gap-1">
            <div class="flex items-center justify-between w-full gap-1">
              <span class="ons-cockpit-label">(=) Saldo Akhir</span>
              <span class="w-6 h-6 rounded-lg bg-slate-900 dark:bg-slate-700 text-white flex items-center justify-center text-xs font-bold shrink-0">=</span>
            </div>
            <div class="text-xl sm:text-2xl font-extrabold font-mono-num text-slate-900 dark:text-white mt-1.5 leading-tight break-words">${seeCost ? S().rp(persediaanAkhirRp) : (persediaanAkhirUnits + ' unit')}</div>
          </div>
        </div>

        <!-- Grafik Perjalanan Nilai Persediaan -->
        <div class="ons-card p-5">
          ${_renderSvgVerticalBars(
            invTrendPoints,
            [{ key: 'val', label: seeCost ? 'Total Nilai Persediaan (HPP)' : 'Total Unit Persediaan', color: '#06B6D4', isCurrency: seeCost, suffix: seeCost ? '' : ' unit' }],
            { isCurrency: seeCost, ariaLabel: 'Grafik Nilai Persediaan', unitHint: `${invStatus.activeBatches.length} batch aktif terdata` }
          )}
        </div>
      </div>

      <!-- Status Persediaan & Mitigasi Risiko -->
      ${_renderDashStatusPersediaanSection(invStatus, seeCost, canGudang, canDefecta, canFaktur)}

      <!-- Prioritas Restock Defecta -->
      ${defectaList.length ? `<div class="ons-card overflow-hidden">
        <div class="ons-dash-status-head bg-amber-500/10 text-amber-700 dark:text-amber-300">
          <span class="flex items-center gap-2 font-bold">
            <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            <span>Prioritas Pengadaan Defecta (Stok &le; Batas Minimum)</span>
          </span>
          ${canDefecta ? `<button type="button" onclick="navigateView('faktur','defecta')" class="text-xs font-bold underline">Buka Buku Defecta &rsaquo;</button>` : ''}
        </div>
        <div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
          <table class="ons-table ons-table-sticky-col ons-table-compact text-xs">
            <thead><tr><th>Nama Obat</th><th>Golongan</th><th>Stok Saat Ini</th><th>Batas Min &bull; Max</th><th>Saran Pesan</th><th>Aksi</th></tr></thead>
            <tbody>
              ${defectaList.map((o) => {
                const stok = S().getSellableStok(o.id_obat);
                const minVal = S().getStokMin ? S().getStokMin(o) : null;
                const maxVal = S().getStokMax ? S().getStokMax(o) : null;
                const saran = S().calcSuggestedOrderQty ? S().calcSuggestedOrderQty(o, stok) : 1;
                return `<tr>
                  <td class="font-semibold">${S().esc(o.nama_dagang)}</td>
                  <td>${S().bpomBadge(o.golongan_bpom || 'BEBAS')}</td>
                  <td><span class="badge-bpom ${stok === 0 ? 'bpom-keras' : 'bpom-prekursor'} font-mono-num font-bold">${stok} ${S().esc(o.satuan_1 || o.satuan_dasar || 'pcs')}</span></td>
                  <td class="font-mono-num">${minVal !== null ? minVal : '-'} &bull; ${maxVal !== null ? maxVal : '-'}</td>
                  <td class="font-mono-num font-extrabold text-blue-600 dark:text-blue-400">${saran} ${S().esc(o.satuan_1 || o.satuan_dasar || 'pcs')}</td>
                  <td>${canDefecta ? `<button type="button" onclick="navigateView('faktur','defecta')" class="ons-btn ons-btn-primary text-xs py-1 px-2.5 font-bold">Pesan SP</button>` : '-'}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>` : ''}
    </div>`;
  }

    global.setDashboardTab = (t) => {
    const seeCost = S().canSeeFinancialCost();
    const allowed = ['umum', 'penjualan', 'persediaan'].concat(seeCost ? ['pembelian'] : []);
    dashSubTab = allowed.includes(t) ? t : 'umum';
    if (S().AppState.subTabs) S().AppState.subTabs.dashboard = dashSubTab;
    global.renderActiveView();
    if (typeof global.syncNavHighlight === 'function') global.syncNavHighlight();
  };
  global.setDashPeriodPreset = (p) => { dashPeriodPreset = p || '30d'; global.renderActiveView(); };
  global.setDashCustomRange = (s, e) => { dashCustomStart = s || ''; dashCustomEnd = e || ''; dashPeriodPreset = 'custom'; global.renderActiveView(); };
  global.setDashSalesGranularity = (g) => { dashSalesGranularity = g || 'harian'; global.renderActiveView(); };
  global.toggleDashNetRetur = (chk) => { dashSalesNetRetur = !!chk; global.renderActiveView(); };
  global.setDashPurchaseGranularity = (g) => { dashPurchaseGranularity = g || 'harian'; global.renderActiveView(); };
  global.setDashInvFilter = (jenis, sup) => { dashInvJenis = jenis || 'SEMUA'; dashInvSupplier = sup || 'SEMUA'; global.renderActiveView(); };
  global.setDashKpiYear = (yr) => { dashKpiYear = String(yr || (S() && S().witaYmd ? S().witaYmd(0).slice(0, 4) : new Date().getFullYear())); global.renderActiveView(); };

  global.openDashUserSalesModal = () => {
    const st = S().AppState;
    const cabId = st.cabangId || 'ONS-01';
    const seeCost = S().canSeeFinancialCost();
    const isPkpDash = typeof S().resolveEffectiveStatusPkp === 'function' ? (S().resolveEffectiveStatusPkp() === 'PKP') : false;
    const range = _getDashDateRange(new Date());
    const rValid = (st.penjualan || []).filter((p) => sameCabang_(p, cabId) && !_isCancelledPosTrxStatus(p && p.status_trx) && _inDashRange(p.tanggal, range));
    const userMap = {};
    rValid.forEach((p) => {
      const id = String(p.kasir_id || p.dibuat_oleh || 'Kasir');
      const uObj = (st.staffDirectory || []).find((u) => u.id_user === id || u.username === id);
      if (!userMap[id]) userMap[id] = { nama: (uObj && uObj.nama_lengkap) || id, role: (uObj && uObj.role) || 'Kasir', nota: 0, omz: 0, laba: 0 };
      userMap[id].nota += 1;
      userMap[id].omz += typeof S().calcSaleNetOmzet === 'function' ? S().calcSaleNetOmzet(p, isPkpDash) : Number(p.grand_total || 0);
      userMap[id].laba += _calcPosTrxLaba(st, p, isPkpDash);
    });
    const rows = Object.values(userMap).sort((a, b) => b.omz - a.omz);
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <div>
          <h3 class="font-bold text-base">Rincian Penjualan Per User (${S().esc(range.label)})</h3>
          <div style="color:var(--ons-text-soft)">${S().esc(range.startYmd)} s.d. ${S().esc(range.endYmd)}</div>
        </div>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      <div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
        <table class="ons-table ons-table-sticky-col text-xs">
          <thead><tr><th>Nama Pengguna</th><th>Role</th><th class="text-right">Nota</th><th class="text-right">Total Penjualan</th>${seeCost ? '<th class="text-right">Laba</th>' : ''}</tr></thead>
          <tbody>
            ${rows.length ? rows.map((r) => `<tr>
              <td class="font-semibold">${S().esc(r.nama)}</td>
              <td><span class="badge-bpom bpom-terbatas">${S().esc(r.role)}</span></td>
              <td class="text-right font-mono-num">${r.nota}</td>
              <td class="text-right font-mono-num font-bold">${S().rp(r.omz)}</td>
              ${seeCost ? `<td class="text-right font-mono-num text-emerald-600">${S().rp(r.laba)}</td>` : ''}
            </tr>`).join('') : `<tr><td colspan="${seeCost ? 5 : 4}" class="text-center py-6">Belum ada transaksi user pada rentang ini.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>`, '620px');
  };

  global.openDashTipeProdukModal = () => {
    const st = S().AppState;
    const total = Math.max(1, (st.masterObat || []).length);
    const map = {};
    (st.masterObat || []).forEach((o) => {
      const g = String(o.golongan_bpom || 'BEBAS').toUpperCase();
      map[g] = (map[g] || 0) + 1;
    });
    const rows = Object.keys(map).map((g) => ({ g, count: map[g], pct: Math.round((map[g] / total) * 100) })).sort((a, b) => b.count - a.count);
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Komposisi Tipe Produk &amp; Golongan BPOM</h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      <div class="space-y-2.5">
        ${rows.length ? rows.map((r) => `<div>
          <div class="flex justify-between font-semibold mb-1"><span>${S().bpomBadge(r.g)}</span><span class="font-mono-num">${r.count} produk (${r.pct}%)</span></div>
          <div class="ons-stock-track"><div class="ons-stock-fill" style="width:${r.pct}%;background:#0066FE"></div></div>
        </div>`).join('') : '<div class="text-center py-4">Belum ada produk pada Master Obat.</div>'}
      </div>
      ${S().canAccessView('obat') ? `<button type="button" onclick="ONSStore.closeModal();navigateView('obat','obat')" class="ons-btn ons-btn-primary w-full text-xs">Buka Master Data Obat</button>` : ''}
    </div>`, '480px');
  };

  global.openDashLostSaleModal = () => {
    const st = S() && S().AppState;
    const isAllMode = Boolean(st && String(st.cabangId || '').trim().toUpperCase() === 'ALL');
    const branchOpts = isAllMode ? _getActiveNonAllBranchesPos(st) : [];
    const arr = _getDashLostSales();
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Log Penjualan Tertolak (Lost Sales)</h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      <p style="color:var(--ons-text-soft)">Catat permintaan obat dari pasien yang belum tersedia / stok kosong sebagai bahan evaluasi pengadaan.</p>
      ${isAllMode ? `<div>
        <label class="text-xs font-bold block mb-1">Cabang Target *</label>
        <select id="dashLsCabang" class="ons-select w-full text-xs">
          <option value="">-- Pilih Cabang Target --</option>
          ${branchOpts.map((b) => `<option value="${S().esc(b)}">${S().esc(b)}</option>`).join('')}
        </select>
      </div>` : ''}
      <div class="flex gap-2">
        <input id="dashLsNama" class="ons-input flex-1" placeholder="Nama obat yang dicari pasien..."/>
        <input id="dashLsQty" type="number" min="1" class="ons-input w-20 font-mono-num" value="1"/>
        <button type="button" onclick="window.submitDashLostSale()" class="ons-btn ons-btn-primary">Simpan</button>
      </div>
      <div class="space-y-1.5 max-h-56 overflow-auto">
        ${arr.slice().reverse().map((ls) => `<div class="p-2 rounded-lg border flex justify-between items-center" style="border-color:var(--ons-border)">
          <span>${isAllMode && ls.cabang_id ? `<span class="badge-bpom bpom-bebas text-[10px] mr-1">${S().esc(ls.cabang_id)}</span>` : ''}<b>${S().esc(ls.nama_obat)}</b> (${Number(ls.qty || 1)}x)</span>
          <span class="font-mono-num" style="color:var(--ons-text-soft)">${S().esc(ls.tanggal || '-')}</span>
        </div>`).join('')}
      </div>
    </div>`, '500px');
  };

  global.submitDashLostSale = (targetCabang) => {
    if (_isPreviewReadOnlyPos()) return false;
    const st = S() && S().AppState;
    const nama = ((document.getElementById('dashLsNama') || {}).value || '').trim();
    const qty = Math.max(1, Number((document.getElementById('dashLsQty') || {}).value || 1));
    if (!nama) {
      global.toast('Tulis nama obat yang dicari pasien.', 'warn');
      return false;
    }
    const resolved = _resolveLostSaleTargetBranch(st, targetCabang, 'dashLsCabang');
    if (!resolved.ok) {
      global.toast('Mode Semua Cabang (ALL): pilih cabang target terlebih dahulu sebelum mencatat penjualan tertolak.', 'warn');
      return false;
    }
    const arr = _getDashLostSales();
    const lsItem = { tanggal: toLocalYmd_(new Date()), nama_obat: nama, qty, alasan: 'Tidak tersedia saat diminta', cabang_id: resolved.cabangId };
    arr.push(lsItem);
    _saveDashLostSales(arr, 100);
    if (typeof global.onsSyncSharedList === 'function') global.onsSyncSharedList('lost_sales', lsItem, 'append', { cabang_id: resolved.cabangId });
    S().closeModal();
    global.toast('Penjualan tertolak dicatat!', 'ok');
    global.renderActiveView();
    return true;
  };

  /**
   * W-03: Kasir POS Next-Gen v11 (Kasir FEFO, Split Pay, Poin, Riwayat/Retur PIN & Struk Thermal)
   */
  let posSubTab = 'kasir';
  let posHistQ = '';
  let posHistFilter = 'SEMUA';
  let posHistMethod = 'SEMUA';
  let posHistPeriod = 'ALL';
  let posHistStart = '';
  let posHistEnd = '';
  let posReturQ = '';
  let posReturPeriod = 'ALL';
  let posReturStart = '';
  let posReturEnd = '';
  let posTertolakQ = '';
  let posRekapExpanded = true;
  let posCatalogExpanded = true;
  let posStockFilter = 'ALL'; // ALL | READY | LOW | NEAR_ED
  let posCatalogView = (typeof localStorage !== 'undefined' && localStorage.getItem('ons_pos_view')) || 'GRID';
  let posBeepEnabled = typeof localStorage !== 'undefined' ? (localStorage.getItem('ons_pos_beep') !== '0') : true;
  let _posCartMutationEpoch = 0;

  function _markPosCartMutated(cart) {
    _posCartMutationEpoch++;
    if (cart && typeof cart === 'object') {
      cart._cartEpoch = (Number(cart._cartEpoch) || 0) + 1;
      cart._activeCheckoutId = null;
      cart._activeCheckoutFp = '';
    }
  }

  function _computeCartSnapshotFingerprint(cart) {
    if (!cart || typeof cart !== 'object') return '';
    return JSON.stringify({
      id_member: cart.id_member || 'UMUM',
      tier_harga: cart.tier_harga || 'UMUM',
      channel: cart.channel || '',
      tgl_transaksi: cart.tgl_transaksi || '',
      diskon_mode: cart.diskon_mode || 'RP',
      diskon_input: Number(cart.diskon_input || 0),
      diskon_global: Number(cart.diskon_global || 0),
      biaya_servis: Number(cart.biaya_servis || 0),
      biaya_embalase: Number(cart.biaya_embalase || 0),
      ongkos_kirim: Number(cart.ongkos_kirim || 0),
      biaya_lainnya: Number(cart.biaya_lainnya || 0),
      pajak_ppn: Number(cart.pajak_ppn || 0),
      items: (cart.items || []).map((it) => ({
        id: String(it.id_obat || ''),
        sat: String(it.satuan || ''),
        fak: Number(it.faktor_konversi || 1),
        q: Number(it.qty || 0),
        h: Number(it.harga_jual || 0),
        d: Number(it.diskon_item || 0),
        rc: String(it.racikan_nama || '')
      }))
    });
  }

  function _computePosCheckoutFingerprint(p) {
    if (!p || typeof p !== 'object') return '';
    return JSON.stringify({
      cabang_id: p.cabang_id || '',
      id_member: p.id_member || 'UMUM',
      tier_harga: p.tier_harga || 'UMUM',
      channel: p.channel || '',
      metode_bayar: p.metode_bayar || '',
      metode_dp: p.metode_dp || '',
      detail_split: p.detail_split || '',
      redeem_poin: Number(p.redeem_poin || 0),
      tgl_transaksi: p.tgl_transaksi || '',
      diskon_total: Number(p.diskon_total || 0),
      biaya_servis: Number(p.biaya_servis || 0),
      biaya_embalase: Number(p.biaya_embalase || 0),
      ongkos_kirim: Number(p.ongkos_kirim || 0),
      biaya_lainnya: Number(p.biaya_lainnya || 0),
      pajak_ppn: Number(p.pajak_ppn || 0),
      pembulatan: Number(p.pembulatan || 0),
      grand_total: Number(p.grand_total || 0),
      tunai_diterima: Number(p.tunai_diterima || 0),
      dp_bayar: Number(p.dp_bayar || 0),
      tgl_jatuh_tempo: p.tgl_jatuh_tempo || '',
      items: (p.items || []).map((it) => ({
        id: String(it.id_obat || ''),
        sat: String(it.satuan || ''),
        fak: Number(it.faktor_konversi || 1),
        q: Number(it.qty || 0),
        h: Number(it.harga_jual || 0),
        d: Number(it.diskon_item || 0),
        rc: String(it.racikan_nama || '')
      }))
    });
  }

  function computePosCartTotals(cart, extraPoinDiscRp) {
    if (!cart) {
      return { subtotal: 0, itemDiscTotal: 0, subAfterItemDisc: 0, diskonGlobal: 0, poinDiskonRp: 0, biayaServis: 0, biayaEmbalase: 0, ongkosKirim: 0, biayaLainnya: 0, totalBiayaTambahan: 0, pajakPpn: 0, pembulatan: 0, grandTotal: 0 };
    }
    let subtotal = 0;
    let itemDiscTotal = 0;
    (cart.items || []).forEach((it) => {
      const lineGross = Math.max(0, Number((it && it.harga_jual) || 0) * Number((it && it.qty) || 0));
      const clampedDisc = Math.min(lineGross, Math.max(0, Number((it && it.diskon_item) || 0)));
      subtotal += lineGross;
      itemDiscTotal += clampedDisc;
    });
    const subAfterItemDisc = Math.max(0, subtotal - itemDiscTotal);
    if (cart.diskon_mode === 'PCT') {
      const pct = Math.min(100, Math.max(0, Number(cart.diskon_input || 0)));
      cart.diskon_global = Math.round(subAfterItemDisc * (pct / 100));
    } else {
      cart.diskon_global = Math.min(subAfterItemDisc, Math.max(0, Number(cart.diskon_input || 0)));
    }
    const posCfgTotals = (typeof S().getStoreSettings === 'function' ? S().getStoreSettings() : {}) || {};
    const showTuslahTotals = posCfgTotals.pos_show_tuslah !== false;
    const showEmbalaseTotals = posCfgTotals.pos_show_embalase !== false;
    const biayaServis = showTuslahTotals ? Math.max(0, Number(cart.biaya_servis || 0)) : 0;
    const biayaEmbalase = showEmbalaseTotals ? Math.max(0, Number(cart.biaya_embalase || 0)) : 0;
    const ongkosKirim = Math.max(0, Number(cart.ongkos_kirim || 0));
    const biayaLainnya = Math.max(0, Number(cart.biaya_lainnya || 0));
    const totalBiayaTambahan = biayaServis + biayaEmbalase + ongkosKirim + biayaLainnya;
    const pajakPpn = Math.max(0, Number(cart.pajak_ppn || 0));
    const maxRedeemRp = Math.max(0, subAfterItemDisc - Number(cart.diskon_global || 0) + totalBiayaTambahan);
    const extraDisc = Math.min(maxRedeemRp, Math.max(0, Number(extraPoinDiscRp || 0)));
    const rawTotal = Math.max(0, subAfterItemDisc - Number(cart.diskon_global || 0) - extraDisc + totalBiayaTambahan + pajakPpn);
    const roundCfg = typeof S().getPosRoundingConfig === 'function' ? S().getPosRoundingConfig() : { nominal: 100, arah: 'terdekat' };
    const pembulatan = typeof S().calculateRounding === 'function' ? S().calculateRounding(rawTotal, roundCfg) : 0;
    const grandTotal = Math.max(0, rawTotal + pembulatan);
    return {
      subtotal,
      itemDiscTotal,
      subAfterItemDisc,
      diskonGlobal: Number(cart.diskon_global || 0),
      poinDiskonRp: extraDisc,
      biayaServis,
      biayaEmbalase,
      ongkosKirim,
      biayaLainnya,
      totalBiayaTambahan,
      pajakPpn,
      pembulatan,
      grandTotal
    };
  }

  function _isPosEffectivePkpMode() {
    const prof = (typeof S().getStoreProfile === 'function' ? S().getStoreProfile() : {}) || {};
    const cfg = (typeof S().getStoreSettings === 'function' ? S().getStoreSettings() : {}) || {};
    if (typeof S().resolveEffectiveStatusPkp === 'function') {
      return S().resolveEffectiveStatusPkp(prof, cfg) === 'PKP';
    }
    const pkpRaw = String(prof.status_pkp || '').trim().toUpperCase();
    return pkpRaw.indexOf('PKP') === 0 && pkpRaw.indexOf('NON') !== 0
      ? true
      : (!pkpRaw && Boolean(cfg && cfg.pembukuan_pkp));
  }

  function _calcPosCartProductNetRev(cart, tot) {
    const c = cart || {};
    const t = tot || computePosCartTotals(c, 0);
    const prodGross = Math.max(
      0,
      Number(t.subAfterItemDisc || 0) - Number(t.diskonGlobal || 0) - Number(t.poinDiskonRp || 0)
    );
    const explicitPpn = Math.max(
      0,
      Number(t.ppnAmt !== undefined ? t.ppnAmt : (t.pajakPpn !== undefined ? t.pajakPpn : (c.pajak_ppn || 0)))
    );
    let ppnDeduct = 0;
    if (explicitPpn === 0 && prodGross > 0 && _isPosEffectivePkpMode()) {
      ppnDeduct = Math.round((prodGross * 11) / 111);
    }
    return Math.max(0, prodGross - ppnDeduct);
  }

  function renderPosSearchDropdownHtml(catalog) {
    const q = String(S().AppState.posSearchQ || '').trim();
    if (!q) return '';
    const hits = (catalog || []).slice(0, 10);
    if (!hits.length) {
      const canTertolak = !S().canAccessSubTab || S().canAccessSubTab('pos', 'tertolak');
      return `<div class="p-4 text-sm text-center" style="color:var(--ons-text-soft)">Produk "${S().esc(q)}" tidak ditemukan${canTertolak ? ` &bull; <button type="button" onclick="window.setPosSubTab('tertolak')" class="text-blue-600 font-bold hover:underline">Catat ke Penjualan Tertolak</button>` : ''}</div>`;
    }
    return hits.map((o) => {
      const stok = _getPosAvailableSellableStok(o.id_obat);
      const nearest = S().getNearestSellableBatch(o.id_obat);
      const sat1 = String(o.satuan_1 || o.satuan_dasar || 'Unit').trim();
      const sat2 = String(o.satuan_2 !== undefined ? o.satuan_2 : (o.satuan_sedang || '')).trim();
      const rSed = sat2 ? Math.max(1, Number(o.rasio_2 !== undefined ? o.rasio_2 : (o.rasio_sedang || 1))) : 1;
      const unitHint = (sat2 && rSed > 1) ? ` &bull; Tersedia ${S().esc(sat1)} / ${S().esc(sat2)} (${rSed})` : '';
      return `<button type="button" onclick="window.posSelectProduct('${S().escJs(o.id_obat)}')" class="w-full text-left px-4 py-3 flex items-center justify-between gap-3 border-b last:border-b-0 hover:bg-blue-500/10 transition" style="border-color:var(--ons-border)">
        <div class="min-w-0 flex-1 space-y-0.5">
          <div class="font-bold text-sm truncate flex items-center gap-2">${S().esc(o.nama_dagang)} ${S().bpomBadge(o.golongan_bpom)}</div>
          <div class="text-xs truncate" style="color:var(--ons-text-soft)">${S().esc(o.zat_aktif || '-')} &bull; Rak ${S().esc(o.rak_lokasi || '-')}${unitHint}${nearest ? ` &bull; ED ${S().formatEd(nearest.tgl_kadaluarsa)}` : ''}</div>
        </div>
        <div class="text-right shrink-0 space-y-0.5">
          <div class="font-mono-num font-extrabold text-sm text-blue-600 dark:text-sky-400">${S().rp(o.harga_umum)}<span class="text-xs font-medium opacity-80">/${S().esc(sat1)}</span></div>
          <div class="font-mono-num text-xs ${stok > 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-red-600 font-bold'}">${stok > 0 ? `Stok: ${stok} ${S().esc(sat1)}` : 'Stok Habis'}</div>
        </div>
      </button>`;
    }).join('');
  }

  function playPosBeep(kind) {
    if (!posBeepEnabled) return;
    if (S().playFeedback) {
      const ev = (kind === 'err' || kind === 'error') ? 'error'
        : ((kind === 'success' || kind === 'pay' || kind === 'checkout') ? 'success'
        : ((kind === 'add' || kind === 'cart') ? 'add' : 'scan'));
      S().playFeedback(ev);
    }
  }

  function getPosActiveCart() {
    const st = S().AppState;
    return st.carts[st.activeCartIdx] || st.carts[0];
  }

  function getCartItemCountsMap(cart) {
    const counts = {};
    ((cart && cart.items) || []).forEach((it) => {
      counts[it.id_obat] = (counts[it.id_obat] || 0) + Number(it.qty || 0);
    });
    return counts;
  }

  function findBatchMatchObatIds(qLower) {
    const ids = {};
    if (!qLower || qLower.length < 2) return ids;
    const batches = S().AppState.stokBatch || [];
    for (let i = 0; i < batches.length; i++) {
      const b = batches[i];
      if (!b || !b.id_obat) continue;
      if (!b._batchHay) {
        b._batchHay = `${b.no_batch || ''} ${b.id_batch || ''}`.toLowerCase();
      }
      if (b._batchHay.includes(qLower)) {
        ids[b.id_obat] = true;
      }
    }
    return ids;
  }

  function getFilteredPosCatalog() {
    const st = S().AppState;
    const q = (st.posSearchQ || '').trim().toLowerCase();
    const fGol = st.posFilterGol || '';
    const batchMatchIds = findBatchMatchObatIds(q);

    const sellStokMap = new Map();
    const list = (st.masterObat || []).filter((o) => {
      if (fGol) {
        const oG = String(o.golongan_bpom || 'BEBAS').toUpperCase().trim();
        const tG = String(fGol).toUpperCase().trim();
        const normO = (oG === 'TERBATAS' || oG === 'BEBAS TERBATAS' || oG === 'BEBAS_TERBATAS') ? 'TERBATAS' : oG;
        const normT = (tG === 'TERBATAS' || tG === 'BEBAS TERBATAS' || tG === 'BEBAS_TERBATAS') ? 'TERBATAS' : tG;
        if (normO !== normT) return false;
      }
      if (q) {
        if (!o._posHay) {
          o._posHay = `${o.nama_dagang || ''} ${o.zat_aktif || ''} ${o.golongan_bpom || ''} ${o.kategori || ''} ${o.kode_kfa || ''} ${o.barcode_ean || ''} ${o.nie_bpom || ''} ${o.id_obat || ''} ${o.rak_lokasi || ''}`.toLowerCase();
        }
        if (!o._posHay.includes(q) && !batchMatchIds[o.id_obat]) return false;
      }
      const sellStok = _getPosAvailableSellableStok(o.id_obat);
      sellStokMap.set(o.id_obat, sellStok);
      if (posStockFilter === 'READY' && sellStok <= 0) return false;
      if (posStockFilter === 'LOW' && !(S().isLowStock ? S().isLowStock(o, sellStok) : false)) return false;
      if (posStockFilter === 'NEAR_ED') {
        const nearEd = S().getNearEdBatchInfo ? S().getNearEdBatchInfo(o.id_obat, 90) : { hasNearEd: false };
        if (!nearEd.hasNearEd) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const sa = (sellStokMap.get(a.id_obat) || 0) > 0 ? 1 : 0;
      const sb = (sellStokMap.get(b.id_obat) || 0) > 0 ? 1 : 0;
      if (sa !== sb) return sb - sa;
      return String(a.nama_dagang || '').localeCompare(String(b.nama_dagang || ''));
    });
  }

  let posCatalogLimit = 36;
  global.posLoadMoreCatalog = (n) => {
    if (n === 'ALL') {
      posCatalogLimit = 99999;
    } else {
      posCatalogLimit += (parseInt(n, 10) || 36);
    }
    if (document.getElementById('posCatalogGrid') && typeof global.renderActiveView === 'function') {
      global.renderActiveView();
    } else {
      syncPosCatalogDomOnly();
    }
  };

  function renderPosCatalogCardsHtml(catalog, cart) {
    if (!catalog.length) {
      const totalMaster = (S().AppState && Array.isArray(S().AppState.masterObat)) ? S().AppState.masterObat.length : 0;
      if (totalMaster === 0) {
        const canOpenObat = S().canAccessView ? S().canAccessView('obat') : false;
        const canOpenGudang = S().canAccessView ? S().canAccessView('gudang') : false;
        const emptyTargetView = canOpenObat ? 'obat' : (canOpenGudang ? 'gudang' : '');
        const emptyTargetLabel = canOpenObat ? 'Buka Master Produk' : 'Buka Stok Gudang';
        return `<div class="col-span-full p-8 text-center rounded-2xl border border-dashed space-y-2.5" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
          <div class="text-sm font-bold">Katalog Obat Masih Kosong</div>
          <div class="text-xs" style="color:var(--ons-text-soft)">Belum ada produk obat terdaftar di apotek ini. Tambahkan produk di Master Data atau terima barang melalui Faktur PBF.</div>
          ${emptyTargetView ? `<button type="button" onclick="navigateView('${emptyTargetView}')" class="ons-btn ons-btn-primary text-xs py-1.5 px-4">${emptyTargetLabel}</button>` : ''}
        </div>`;
      }
      return `<div class="col-span-full p-8 text-center rounded-2xl border border-dashed space-y-2.5" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
        <div class="text-sm font-bold">Obat tidak ditemukan pada filter saat ini</div>
        <div class="text-xs" style="color:var(--ons-text-soft)">Coba ubah kata kunci pencarian, hapus filter golongan BPOM, atau tampilkan semua status stok.</div>
        <button type="button" onclick="window.resetPosCatalogFilters()" class="ons-btn ons-btn-primary text-xs py-1.5 px-4">Reset Semua Filter Katalog</button>
      </div>`;
    }
    const hasSearch = Boolean(String(S().AppState.posSearchQ || '').trim());
    const effectiveLimit = hasSearch ? 48 : posCatalogLimit;
    const isClamped = catalog.length > effectiveLimit;
    const visibleItems = isClamped ? catalog.slice(0, effectiveLimit) : catalog;

    const tierMode = (cart && cart.tier_harga) || ((cart && cart.id_member !== 'UMUM') ? 'MEMBER' : 'UMUM');
    const inCartMap = getCartItemCountsMap(cart);
    const isList = posCatalogView === 'LIST';
    const allowNegCatalog = Boolean(S().getStoreSettings && S().getStoreSettings().allow_negative_stock);

    const cardsHtml = visibleItems.map((o) => {
      const sellStok = _getPosAvailableSellableStok(o.id_obat);
      const totalFisik = S().getTotalStok(o.id_obat);
      const expiredQty = Math.max(0, totalFisik - sellStok);
      const nearest = S().getNearestSellableBatch(o.id_obat);
      const edDays = nearest ? S().daysUntil(nearest.tgl_kadaluarsa) : null;
      const edBadgeCls = edDays === null ? '' : (edDays <= 90 ? 'text-red-600 font-bold' : (edDays <= 180 ? 'text-amber-600 font-semibold' : 'text-emerald-600'));
      const nearEd = S().getNearEdBatchInfo ? S().getNearEdBatchInfo(o.id_obat, 90) : { hasNearEd: false };
      const qtyInCart = inCartMap[o.id_obat] || 0;
      const isLow = S().isLowStock ? S().isLowStock(o, sellStok) : false;
      const isEmpty = sellStok <= 0;

      // Standarisasi Satuan 1, Satuan 2, Satuan 3 & Harga Jual 1, 2, 3 (Sinkron Kasir POS)
      const sat1 = String(o.satuan_1 || o.satuan_dasar || 'Tablet').trim();
      const sat2 = String(o.satuan_2 !== undefined ? o.satuan_2 : (o.satuan_sedang || '')).trim();
      const sat3 = String(o.satuan_3 !== undefined ? o.satuan_3 : (o.satuan_besar || '')).trim();
      const ras2 = sat2 ? Math.max(1, Number(o.rasio_2 !== undefined ? o.rasio_2 : (o.rasio_sedang || 1))) : 1;
      const ras3 = sat3 ? Math.max(1, Number(o.rasio_3 !== undefined ? o.rasio_3 : (o.rasio_besar || 1))) : 1;
      const valid2 = !!(sat2 && sat2.toLowerCase() !== sat1.toLowerCase() && ras2 > 1);
      const valid3 = !!(sat3 && sat3.toLowerCase() !== sat1.toLowerCase() && sat3.toLowerCase() !== sat2.toLowerCase() && ras3 > 1);

      const effPrice = S().getEffectiveObatPrice ? S().getEffectiveObatPrice(o, 1, tierMode) : null;
      const h1 = effPrice ? Number(effPrice.harga || 0) : Number(o.harga_jual_1 !== undefined && o.harga_jual_1 !== '' ? o.harga_jual_1 : (o.harga_umum || 0));
      const appliedTier = effPrice ? String(effPrice.tierApplied || 'UMUM') : 'UMUM';
      const defH2 = valid2 ? Math.round(h1 * ras2) : 0;
      const defH3 = valid3 ? Math.round(h1 * ras3) : 0;
      const stdH2 = valid2 ? Number(o.harga_jual_2 !== undefined && o.harga_jual_2 !== '' ? o.harga_jual_2 : (o.harga_sedang !== undefined && o.harga_sedang !== '' ? o.harga_sedang : (o.harga_strip || 0))) : 0;
      const stdH3 = valid3 ? Number(o.harga_jual_3 !== undefined && o.harga_jual_3 !== '' ? o.harga_jual_3 : (o.harga_besar !== undefined && o.harga_besar !== '' ? o.harga_besar : (o.harga_box || 0))) : 0;
      const h2 = valid2 ? (appliedTier === 'UMUM' ? (stdH2 > 0 ? stdH2 : defH2) : (stdH2 > 0 ? Math.min(stdH2, defH2) : defH2)) : 0;
      const h3 = valid3 ? (appliedTier === 'UMUM' ? (stdH3 > 0 ? stdH3 : defH3) : (stdH3 > 0 ? Math.min(stdH3, defH3) : defH3)) : 0;

      if (isList) {
        return `<div onclick="window.posAddToCart('${S().escJs(o.id_obat)}')" class="ons-pos-listrow ${qtyInCart ? 'is-incart' : ''} ${isEmpty ? 'opacity-70' : ''}">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-bold text-xs truncate">${S().esc(o.nama_dagang)}</span>
              ${S().bpomBadge(o.golongan_bpom)}
              ${qtyInCart ? `<span class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-600 text-white">${qtyInCart}x</span>` : ''}
              ${nearEd.hasNearEd ? `<span class="badge-bpom bpom-prekursor text-[9px]">ED ${nearEd.minDays}h</span>` : ''}
              ${valid2 ? `<span class="px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300">Sat 2 (${S().esc(sat2)}): ${S().rp(h2)}</span>` : ''}
              ${valid3 ? `<span class="px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">Sat 3 (${S().esc(sat3)}): ${S().rp(h3)}</span>` : ''}
            </div>
            <div class="text-[11px] truncate" style="color:var(--ons-text-soft)">${S().esc(o.zat_aktif)} &bull; Rak ${S().esc(o.rak_lokasi || '-')} &bull; ${nearest ? `Batch ${S().esc(nearest.no_batch)} (<span class="${edBadgeCls}">ED ${S().formatEd(nearest.tgl_kadaluarsa)}</span>)` : (expiredQty > 0 ? '<span class="text-red-600 font-bold">Batch ED Terblokir</span>' : '<span class="text-red-600 font-bold">Kosong</span>')}</div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <div class="text-right">
              <div class="text-xs font-extrabold font-mono-num text-blue-600">${S().rp(h1)}<span class="text-[10px] font-normal">/${S().esc(sat1)}</span></div>
              <div class="text-[10px] font-mono-num ${isLow || isEmpty ? 'text-red-600 font-bold' : 'text-emerald-600'}">Stok: ${sellStok} ${S().esc(sat1)}</div>
              <div class="ons-stock-track mt-1 w-16 ml-auto"><div class="ons-stock-fill ${isEmpty ? 'is-danger' : (isLow ? 'is-warn' : 'is-safe')}" style="width:${Math.min(100, Math.max(isEmpty ? 0 : 6, Math.round((sellStok / Math.max(sellStok, (o.stok_min ? o.stok_min * 2 : 10), 1)) * 100)))}%;"></div></div>
            </div>
            ${(S().isMultiBranchEnabled && S().isMultiBranchEnabled()) ? `<button type="button" onclick="event.stopPropagation();window.openBranchCompareDrawer('${S().escJs(o.id_obat)}')" class="ons-btn ons-btn-ghost text-[10px] px-2 py-1 min-h-0 h-7">Cabang</button>` : ''}
            ${(isEmpty && !allowNegCatalog) ? `
              <button type="button" onclick="event.stopPropagation();window.openSubstitusiModal('${S().escJs(o.id_obat)}')" class="ons-btn ons-btn-amber text-[10px] px-2 py-1 min-h-0 h-7 font-bold" title="Cari Alternatif Obat Sejenis">Substitusi</button>
            ` : `
              <button type="button" onclick="event.stopPropagation();window.posAddToCart('${S().escJs(o.id_obat)}')" class="ons-btn ons-btn-primary text-xs px-2.5 py-1 min-h-0 h-7">+</button>
            `}
          </div>
        </div>`;
      }

      const emptyAction = allowNegCatalog ? `window.posAddToCart('${S().escJs(o.id_obat)}')` : `window.openSubstitusiModal('${S().escJs(o.id_obat)}')`;

      return `<div onclick="${isEmpty ? emptyAction : `window.posAddToCart('${S().escJs(o.id_obat)}')`}" class="ons-pos-card gap-2 ${qtyInCart ? 'is-incart' : ''} ${isEmpty ? 'is-empty' : ''}">
        <div>
          <div class="flex items-start justify-between gap-2">
            <div class="font-bold text-sm leading-snug line-clamp-2">${S().esc(o.nama_dagang)}</div>
            <div class="shrink-0 flex flex-col items-end gap-1">
              ${S().bpomBadge(o.golongan_bpom)}
              ${qtyInCart ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-600 text-white shadow-sm">${qtyInCart} di keranjang</span>` : ''}
            </div>
          </div>
          <div class="text-[11px] mt-1 truncate" style="color:var(--ons-text-soft)">${S().esc(o.zat_aktif)} &bull; Rak <b>${S().esc(o.rak_lokasi || '-')}</b></div>
          <div class="text-[11px] font-mono-num mt-1" style="color:var(--ons-text-soft)">
            FEFO: ${nearest ? `${S().esc(nearest.no_batch)} &bull; <span class="${edBadgeCls}">ED ${S().formatEd(nearest.tgl_kadaluarsa)} (${edDays}h)</span>` : (expiredQty > 0 ? `<span class="text-red-500 font-bold">Batch ED (${expiredQty} Terblokir)</span>` : '<span class="text-red-500 font-bold">Stok Kosong</span>')}
          </div>
          <div class="flex flex-wrap gap-1 mt-1.5">
            ${nearEd.hasNearEd ? `<span class="badge-bpom bpom-prekursor text-[10px]">Promo Near-ED &le;${nearEd.minDays}h: -${nearEd.suggestedDiscPct}%</span>` : ''}
            ${isLow ? '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">Stok Menipis</span>' : ''}
            ${valid2 ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300">Satuan 2 (${S().esc(sat2)}): ${S().rp(h2)}</span>` : ''}
            ${valid3 ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">Satuan 3 (${S().esc(sat3)}): ${S().rp(h3)}</span>` : ''}
            ${!valid2 && !valid3 ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-500/10 text-slate-700 dark:text-slate-300">Satuan 1 Tunggal (${S().esc(sat1)})</span>` : ''}
          </div>
        </div>
        <div class="flex items-center justify-between pt-2 border-t gap-2" style="border-color:var(--ons-border)">
          <div class="min-w-0">
            <div class="text-sm font-extrabold font-mono-num text-blue-600">${S().rp(h1)} <span class="text-[10px] font-normal" style="color:var(--ons-text-soft)">/${S().esc(sat1)}</span></div>
            <div class="text-[11px] font-mono-num ${isLow || isEmpty ? 'text-red-600 font-bold' : 'text-emerald-600'}">Stok Jual: ${sellStok} ${S().esc(sat1)}${expiredQty > 0 ? ` <span class="text-amber-600">(+${expiredQty} ED)</span>` : ''}</div>
            <div class="ons-stock-track mt-1.5 w-full max-w-[130px]"><div class="ons-stock-fill ${isEmpty ? 'is-danger' : (isLow ? 'is-warn' : 'is-safe')}" style="width:${Math.min(100, Math.max(isEmpty ? 0 : 6, Math.round((sellStok / Math.max(sellStok, (o.stok_min ? o.stok_min * 2 : 10), 1)) * 100)))}%;"></div></div>
          </div>
          <div class="flex gap-1 shrink-0">
            ${(S().isMultiBranchEnabled && S().isMultiBranchEnabled()) ? `<button type="button" onclick="event.stopPropagation();window.openBranchCompareDrawer('${S().escJs(o.id_obat)}')" class="ons-btn ons-btn-ghost text-xs px-2.5 py-1.5" title="Cek Stok Antar-Cabang">Cabang</button>` : ''}
            <button type="button" onclick="event.stopPropagation();window.openSubstitusiModal('${S().escJs(o.id_obat)}')" class="ons-btn ons-btn-ghost text-xs px-2.5 py-1.5 font-semibold" title="Alternatif Substitusi Sejenis">Sub</button>
            ${(isEmpty && !allowNegCatalog) ? `
              <button type="button" onclick="event.stopPropagation();window.openSubstitusiModal('${S().escJs(o.id_obat)}')" class="ons-btn ons-btn-amber text-xs px-3 py-1.5 font-bold" title="Stok habis: cari alternatif dengan zat aktif sejenis">Cari Pengganti</button>
            ` : `
              <button type="button" onclick="event.stopPropagation();window.posAddToCart('${S().escJs(o.id_obat)}')" class="ons-btn ons-btn-primary text-xs px-3 py-1.5">+ Keranjang</button>
            `}
          </div>
        </div>
      </div>`;
    }).join('');

    const moreBtnHtml = isClamped ? `
      <div class="col-span-full p-3 text-center rounded-xl border border-dashed flex flex-wrap items-center justify-center gap-2 mt-2" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
        <span class="text-xs text-slate-500 font-medium">Menampilkan <b>${effectiveLimit}</b> dari <b>${catalog.length}</b> obat.</span>
        <button type="button" onclick="window.posLoadMoreCatalog(36)" class="ons-btn ons-btn-primary text-xs py-1 px-3 shadow-sm font-semibold">+ Muat 36 Obat Lainnya</button>
        <button type="button" onclick="window.posLoadMoreCatalog('ALL')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5 font-semibold">Tampilkan Semua (${catalog.length})</button>
      </div>` : '';

    return cardsHtml + moreBtnHtml;
  }

  function syncPosCatalogDomOnly() {
    const ddEl = document.getElementById('posSearchDropdown');
    const clrBtn = document.getElementById('posSearchClearBtn');
    const hasQ = Boolean(String(S().AppState.posSearchQ || '').trim());
    if (clrBtn) clrBtn.classList.toggle('hidden', !hasQ);
    if (ddEl) {
      const catalog = hasQ ? getFilteredPosCatalog() : [];
      ddEl.innerHTML = hasQ ? renderPosSearchDropdownHtml(catalog) : '';
      ddEl.classList.toggle('hidden', !hasQ);
    }
  }

  function pickSmartCrossSellCandidate(cart, masterObat) {
    if (!cart || !cart.items.length || !Array.isArray(masterObat)) return null;
    const inCartIds = new Set(cart.items.map((it) => it.id_obat));
    const readyList = masterObat.filter((o) => !inCartIds.has(o.id_obat) && _getPosAvailableSellableStok(o.id_obat) > 0);
    if (!readyList.length) return null;

    const cartNames = cart.items.map((it) => String(it.nama_dagang || '').toLowerCase()).join(' ');
    const isAbx = /amox|cefix|azithro|cipro|antibiotik/.test(cartNames);
    const isPainFever = /paracetamol|sanmol|ibuprofen|asam mefenamat|demam/.test(cartNames);
    const preferRe = isAbx
      ? /probiotik|lacto|zinc|vitamin|imboost|enervon/i
      : (isPainFever ? /vitamin|c\b|imboost|antasida|oralit|madu/i : /vitamin|probiotik|oralit|antasida|paracetamol|sanmol/i);

    const exact = readyList.find((o) => preferRe.test(`${o.nama_dagang || ''} ${o.zat_aktif || ''}`));
    if (exact) return exact;
    return readyList.find((o) => String(o.golongan_bpom || '').toUpperCase() !== 'KERAS') || readyList[0];
  }

  function _estimateCartFefoHpp(cart) {
    const items = (cart && Array.isArray(cart.items)) ? cart.items : [];
    const baseNeedByObat = new Map();
    items.forEach((it) => {
      if (!it || it.id_obat == null || it.id_obat === '') return;
      const oid = String(it.id_obat).trim();
      const baseNeed = Math.max(0, Number(it.qty || 1) * Math.max(1, Number(it.faktor_konversi || 1)));
      if (baseNeed > 0) baseNeedByObat.set(oid, (baseNeedByObat.get(oid) || 0) + baseNeed);
    });
    let totalHpp = 0;
    baseNeedByObat.forEach((baseNeed, oid) => {
      if (typeof S().estimateFefoCost === 'function') {
        totalHpp += Number(S().estimateFefoCost(oid, baseNeed) || 0);
      } else {
        const ob = S().getObatById ? S().getObatById(oid) : (S().AppState.masterObat || []).find((o) => o.id_obat === oid);
        const nb = S().getNearestSellableBatch ? S().getNearestSellableBatch(oid) : null;
        totalHpp += Number((nb && nb.hpp_beli) || (ob && ob.hpp_avg) || 0) * baseNeed;
      }
    });
    return totalHpp;
  }

  function _calcPosTrxReturNominal(st, p) {
    if (!p) return 0;
    const stUp = String(p.status_trx || '').toUpperCase();
    if (_isCancelledPosTrxStatus(stUp)) return Math.max(0, Number(p.grand_total || 0));
    const noInv = String(p.no_invoice || '').trim();
    const idTrx = String(p.id_transaksi || '').trim();
    if (noInv && Array.isArray(st && st.jurnalKeuangan)) {
      const jSum = st.jurnalKeuangan
        .filter((j) => String(j.jenis_trx || '').toUpperCase() === 'KELUAR_RETUR_POS' && String(j.referensi_id || '').replace(/\s*\[AKUN:[^\]]+\]/gi, '').trim() === noInv)
        .reduce((s, j) => s + Math.max(0, Number(j.nominal || 0)), 0);
      if (jSum > 0) return jSum;
    }
    if (Array.isArray(st && st.detailPenjualan)) {
      let retSub = 0;
      let remSub = 0;
      let remGross = 0;
      st.detailPenjualan
        .filter((d) => (idTrx && String(d.id_transaksi || '') === idTrx) || (noInv && String(d.no_invoice || '') === noInv))
        .forEach((d) => {
          const rq = Math.max(0, Number(d.qty_retur || 0));
          const q = Math.max(1, Number(d.qty || 1));
          const grossLine = Math.max(0, q * Number(d.harga_jual || 0));
          const itemDiscLine = Math.min(grossLine > 0 ? grossLine : Infinity, Math.max(0, Number(d.diskon_item || 0)));
          const sub = Number(d.subtotal_item !== undefined && d.subtotal_item !== null && d.subtotal_item !== ''
            ? d.subtotal_item
            : Math.max(0, grossLine - itemDiscLine));
          const grossBase = grossLine > 0 ? grossLine : (sub + itemDiscLine);
          const fracRet = rq > 0 ? (Math.min(q, rq) / q) : 0;
          const partRet = rq > 0 ? Math.round(sub * fracRet) : 0;
          const partGrossRet = rq > 0 ? Math.round(grossBase * fracRet) : 0;
          retSub += partRet;
          remSub += Math.max(0, sub - partRet);
          remGross += Math.max(0, grossBase - partGrossRet);
        });
      if (retSub > 0) {
        const curGrand = Math.max(0, Number(p.grand_total || 0));
        const curSub = Math.max(0, Number(p.subtotal || 0));
        const matchesRemGross = remGross > 0 && Math.abs(curSub - remGross) <= 5;
        const matchesRemSub = remSub > 0 && Math.abs(curSub - remSub) <= 5;
        if (stUp === 'RETUR_SEBAGIAN' && remSub > 0 && curGrand > 0 && curSub > 0 && (matchesRemGross || matchesRemSub)) {
          return Math.round(curGrand * (retSub / remSub));
        }
        return retSub;
      }
    }
    return 0;
  }

  function buildPosDailySummaryStats(penjualan, seeCost) {
    const stNow = S().AppState;
    const todayKey = toLocalYmd_(new Date());
    const branchSales = (penjualan || []).filter((p) => p && sameCabang_(p, stNow && stNow.cabangId));
    const activeRows = branchSales.filter((p) => !_isCancelledPosTrxStatus(p && p.status_trx));
    const todayRows = activeRows.filter((p) => toLocalYmd_(p.tanggal || p.created_at) === todayKey);
    const todayReturRows = branchSales.filter((p) => {
      const up = String(p.status_trx || '').toUpperCase();
      return (up.includes('RETUR') || up === 'VOID' || up === 'DIBATALKAN') && toLocalYmd_(p.tgl_retur || p.tanggal || p.created_at) === todayKey;
    });
    const isPkpNow = typeof S().resolveEffectiveStatusPkp === 'function'
      ? (S().resolveEffectiveStatusPkp() === 'PKP')
      : false;
    const _saleNetOmz = (p) => (typeof S().calcSaleNetOmzet === 'function'
      ? S().calcSaleNetOmzet(p, isPkpNow)
      : Math.max(0, Number((p && p.grand_total) || 0) - Math.max(0, Number((p && p.pajak_ppn) || 0))));
    const omzetToday = todayRows.reduce((s, p) => s + Number(p.grand_total || 0), 0);
    const omzetNetToday = todayRows.reduce((s, p) => s + _saleNetOmz(p), 0);
    const returNominalToday = todayReturRows.reduce((s, p) => s + _calcPosTrxReturNominal(stNow, p), 0);
    let tunaiToday = 0;
    let nonTunaiToday = 0;
    let piutangToday = 0;
    todayRows.forEach((p) => {
      const m = String(p.metode_bayar || 'TUNAI').trim().toUpperCase();
      const stUp = String(p.status_trx || 'LUNAS').trim().toUpperCase();
      const gt = Math.max(0, Number(p.grand_total || 0));
      if (m === 'TUNAI' && !_isPosCreditUnpaidStatus(stUp)) {
        tunaiToday += gt;
      } else if (m === 'SPLIT') {
        const sp = S().parseSplitPaymentParts ? S().parseSplitPaymentParts(p.detail_split, gt) : null;
        const splitCash = sp ? Math.min(gt, Math.max(0, Number(sp.cashPart || 0))) : 0;
        const splitNonCash = (sp && sp.nonCashPart !== undefined && Number(sp.nonCashPart) >= 0)
          ? Math.min(gt - splitCash, Math.max(0, Number(sp.nonCashPart || 0)))
          : Math.max(0, gt - splitCash);
        tunaiToday += splitCash;
        nonTunaiToday += splitNonCash;
        const remSplit = Math.max(0, gt - splitCash - splitNonCash);
        if (remSplit > 0) piutangToday += remSplit;
      } else if (m === 'PIUTANG' || m === 'TEMPO' || _isPosCreditUnpaidStatus(stUp)) {
        const isPaid = stUp === 'LUNAS' || stUp === 'SELESAI';
        const rawDp = (p.dp_bayar !== undefined && p.dp_bayar !== null && p.dp_bayar !== '') ? p.dp_bayar : p.tunai_diterima;
        const dpPaid = isPaid ? gt : Math.min(gt, Math.max(0, Number(rawDp || 0)));
        const dpMethod = String(p.metode_dp || 'TUNAI').trim().toUpperCase();
        if (dpPaid > 0) {
          const isNonCashDp = /QRIS|E-?WALLET|WALLET|GOPAY|OVO|DANA|SHOPEE|TRANSFER|BANK|EDC|BCA|MANDIRI|BNI|BRI|GIRO|DEBIT|KREDIT|NON[\s_-]*TUNAI|BRANKAS|KAS[\s_-]*02|KAS[\s_-]*UTAMA|VAULT|CEK|VIRTUAL|\bVA\b/.test(dpMethod);
          if (isNonCashDp) {
            nonTunaiToday += dpPaid;
          } else {
            tunaiToday += dpPaid;
          }
        }
        piutangToday += Math.max(0, gt - dpPaid);
      } else {
        nonTunaiToday += gt;
      }
    });
    const labaToday = seeCost ? todayRows.reduce((s, p) => s + _calcPosTrxLaba(stNow, p, isPkpNow), 0) : 0;
    const poinToday = todayRows.reduce((s, p) => s + Number(p.poin_didapat || 0), 0);
    return {
      countToday: todayRows.length,
      todayRetur: todayReturRows.length,
      returNominalToday,
      omzetToday,
      omzetNetToday,
      isPkp: isPkpNow,
      tunaiToday,
      nonTunaiToday,
      piutangToday,
      labaToday,
      poinToday,
      totalCount: activeRows.length
    };
  }

  /**
   * Mengambil detail penanda retur (otorisator PIN, alasan & bukti pemulihan stok) dari nota + MUTASI_STOK.
   */
  function _isCancelledPosTrxStatus(statusTrx) {
    const stUp = String(statusTrx || '').trim().toUpperCase();
    return stUp === 'RETUR' || stUp === 'VOID' || stUp === 'BATAL_RETUR' || stUp === 'DIBATALKAN';
  }
  function _isPosCreditUnpaidStatus(statusTrx) {
    const stUp = String(statusTrx || '').trim().toUpperCase();
    return stUp === 'BELUM_LUNAS' || stUp === 'BELUM LUNAS' || stUp === 'TEMPO' || stUp === 'PIUTANG' || stUp === 'CICIL' || stUp === 'SEBAGIAN' || stUp === 'DP' || stUp === 'DP / TEMPO' || stUp === 'TEMPO / PIUTANG';
  }

  function _extractPosReturInfo(trx, mutasiStok) {
    const isFullRetur = _isCancelledPosTrxStatus(trx && trx.status_trx);
    const stUp = String((trx && trx.status_trx) || '').trim().toUpperCase();
    const isPartialRetur = stUp === 'RETUR_SEBAGIAN';
    const noInv = String((trx && trx.no_invoice) || '');
    const muts = (mutasiStok || []).filter((m) => String(m.jenis_mutasi || '') === 'RETUR_PENJUALAN' && String(m.referensi_id || '') === noInv);
    const hasReturHistory = isFullRetur || isPartialRetur || muts.length > 0;
    if (!hasReturHistory) return { isRetur: false, isFullRetur: false, isPartialRetur: false, hasReturHistory: false, authorizer: '', alasan: '', tglRetur: '', restoredQty: 0, restoredItemsCount: 0, muts: [] };
    const cat = String((muts[0] && muts[0].catatan) || '');
    const match = /Retur\/Void PIN \(([^)]+)\):\s*(.*)$/i.exec(cat);
    const authorizer = String(trx.apj_override_id || (match && match[1]) || 'APJ / Pemilik');
    const alasan = String(trx.retur_alasan || (match && match[2]) || cat.replace(/^Retur\/Void PIN\s*:\s*/i, '') || 'Retur/Void terotorisasi PIN').trim();
    const tglRetur = String(trx.tgl_retur || (muts[0] && muts[0].timestamp) || '');
    const restoredQty = muts.reduce((s, m) => s + Number(m.qty_ubah || 0), 0);
    return { isRetur: isFullRetur, isFullRetur, isPartialRetur, hasReturHistory, authorizer, alasan, tglRetur, restoredQty, restoredItemsCount: muts.length, muts };
  }

  function _getPosItemsForTrx(st, trx) {
    const noInv = String((trx && trx.no_invoice) || '');
    const idTrx = String((trx && trx.id_transaksi) || '');
    return (st.detailPenjualan || []).filter((d) => (noInv && String(d.no_invoice || '') === noInv) || (idTrx && String(d.id_transaksi || '') === idTrx));
  }

  function _getPosMethodBadgeTone(metode) {
    const map = {
      TUNAI: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      QRIS: 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/30',
      TRANSFER: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30',
      SPLIT: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30',
      PIUTANG: 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-500/30'
    };
    return map[String(metode || 'TUNAI').toUpperCase()] || 'bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/30';
  }

  function _getPosPpnLabel(trx) {
    const ppn = Math.max(0, Number((trx && trx.pajak_ppn) || 0));
    const gt = Math.max(0, Number((trx && trx.grand_total) || 0));
    if (ppn <= 0 || gt <= ppn) return 'PPN';
    const dpp = gt - ppn;
    const rate = Math.round((ppn / dpp) * 100);
    if (rate >= 10 && rate <= 12) return `PPN (${rate}%)`;
    if (rate > 0 && rate <= 25) return `PPN (~${rate}%)`;
    return 'PPN';
  }

  function _matchesPosMethodFilter(metode, filterVal) {
    const f = String(filterVal || 'SEMUA').trim().toUpperCase();
    if (!f || f === 'SEMUA') return true;
    const m = String(metode || '').trim().toUpperCase();
    if (f === 'PIUTANG') return m === 'PIUTANG' || m === 'TEMPO';
    if (f === 'TRANSFER') return m === 'TRANSFER' || m === 'EDC' || m === 'DEBIT';
    return m === f;
  }

  function _formatPosPayExtraNote(p) {
    if (!p) return '';
    const metUp = String(p.metode_bayar || '').trim().toUpperCase();
    const stUp = String(p.status_trx || 'LUNAS').trim().toUpperCase();
    const gt = Math.max(0, Number(p.grand_total || 0));
    if (metUp === 'SPLIT' && p.detail_split) {
      const sp = S().parseSplitPaymentParts ? S().parseSplitPaymentParts(p.detail_split, gt) : null;
      if (sp && (Number(sp.cashPart) > 0 || Number(sp.nonCashPart) > 0)) {
        const parts = [];
        if (Number(sp.cashPart) > 0) parts.push(`Tunai ${S().rp(sp.cashPart)}`);
        if (Number(sp.nonCashPart) > 0) parts.push(`${sp.nonCashLabel || 'Non-Tunai'} ${S().rp(sp.nonCashPart)}`);
        return parts.join(' / ');
      }
      const rawSplit = typeof p.detail_split === 'string' ? p.detail_split.trim() : '';
      return rawSplit && rawSplit[0] !== '{' ? rawSplit.slice(0, 60) : '';
    }
    if ((metUp === 'PIUTANG' || metUp === 'TEMPO' || _isPosCreditUnpaidStatus(stUp)) && !_isCancelledPosTrxStatus(stUp) && stUp !== 'LUNAS' && stUp !== 'SELESAI') {
      const rawDp = (p.dp_bayar !== undefined && p.dp_bayar !== null && p.dp_bayar !== '') ? p.dp_bayar : p.tunai_diterima;
      const dp = Math.min(gt, Math.max(0, Number(rawDp || 0)));
      const sisa = Math.max(0, gt - dp);
      if (dp > 0 && sisa > 0) return `DP ${S().rp(dp)} • Sisa ${S().rp(sisa)}`;
      if (sisa > 0) return `Sisa ${S().rp(sisa)}`;
    }
    return '';
  }

  function _filterPosSalesByPeriod(salesList) {
    const now = new Date();
    const todayIso = toLocalYmd_(now);
    const sevenStart = _shiftLocalYmd(now, -6);
    const thirtyStart = _shiftLocalYmd(now, -29);
    return (salesList || []).filter((p) => {
      const ymd = toLocalYmd_(p.tanggal);
      if (posHistStart || posHistEnd) {
        if (!ymd) return false;
        if (posHistStart && ymd < posHistStart) return false;
        if (posHistEnd && ymd > posHistEnd) return false;
        return true;
      }
      if (posHistPeriod === 'TODAY') return ymd === todayIso;
      if (posHistPeriod === '7D') return ymd >= sevenStart && ymd <= todayIso;
      if (posHistPeriod === '30D') return ymd >= thirtyStart && ymd <= todayIso;
      return true;
    });
  }

  function _getFilteredPosHistoryRows(st) {
    const hq = posHistQ.trim().toLowerCase();
    const branchRows = (st.penjualan || []).filter((p) => p && sameCabang_(p, st.cabangId));
    const periodRows = _filterPosSalesByPeriod(branchRows);
    const filtered = periodRows.filter((p) => {
      const statusUp = String(p.status_trx || 'LUNAS').trim().toUpperCase();
      const metUp = String(p.metode_bayar || '').trim().toUpperCase();
      if (posHistFilter === 'RETUR' && !_isCancelledPosTrxStatus(statusUp) && statusUp !== 'RETUR_SEBAGIAN') return false;
      if (posHistFilter === 'BELUM_LUNAS' && !_isPosCreditUnpaidStatus(statusUp)) return false;
      if (posHistFilter === 'LUNAS' && statusUp !== 'LUNAS') return false;
      if (!_matchesPosMethodFilter(metUp, posHistMethod)) return false;
      if (hq) {
        const mem = (st.members || []).find((m) => m.id_member === p.id_member);
        const itemNames = _getPosItemsForTrx(st, p).map((it) => it.nama_dagang || it.id_obat || '').join(' ');
        const hay = `${p.no_invoice || ''} ${p.kode_eksternal || ''} ${p.channel || ''} ${p.metode_bayar || ''} ${p.kasir_id || ''} ${p.id_member || ''} ${p.pelanggan_nama || ''} ${mem ? mem.nama_pasien : ''} ${p.detail_split || ''} ${p.apj_override_id || ''} ${p.retur_alasan || ''} ${itemNames}`.toLowerCase();
        if (!hay.includes(hq)) return false;
      }
      return true;
    });
    return { periodRows, filtered };
  }

  function _formatIndoRangeCaption(rows, customStart, customEnd, periodCode, dateGetter) {
    const fmt = (ymd) => {
      if (!ymd) return '';
      const dt = new Date(ymd + 'T12:00:00Z');
      if (isNaN(dt.getTime())) return ymd;
      return dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Makassar' });
    };
    const todayYmd = S().witaYmd ? S().witaYmd() : toLocalYmd_(new Date());
    if (customStart && customEnd) return `${fmt(customStart)} s.d. ${fmt(customEnd)}`;
    if (customStart && !customEnd) return `Sejak ${fmt(customStart)}`;
    if (!customStart && customEnd) return `s.d. ${fmt(customEnd)}`;
    if (periodCode === 'TODAY') return `${fmt(todayYmd)} s.d. ${fmt(todayYmd)}`;
    if (periodCode === '7D') return `${fmt(_shiftLocalYmd(new Date(), -6))} s.d. ${fmt(todayYmd)}`;
    if (periodCode === '30D') return `${fmt(_shiftLocalYmd(new Date(), -29))} s.d. ${fmt(todayYmd)}`;
    const dates = (rows || []).map((r) => toLocalYmd_(dateGetter ? dateGetter(r) : (r.tanggal || r.tgl_retur))).filter(Boolean).sort();
    if (!dates.length) return `${fmt(todayYmd)} s.d. ${fmt(todayYmd)}`;
    return `${fmt(dates[0])} s.d. ${fmt(dates[dates.length - 1])}`;
  }

  function _renderPosHistorySummaryAndRowsHtml(st, filteredSales) {
    const seeCost = S().canSeeFinancialCost ? S().canSeeFinancialCost() : false;
    const isPkpPosHist = typeof S().resolveEffectiveStatusPkp === 'function'
      ? (S().resolveEffectiveStatusPkp() === 'PKP')
      : false;
    const _saleNetOmzPos = (p) => (typeof S().calcSaleNetOmzet === 'function'
      ? S().calcSaleNetOmzet(p, isPkpPosHist)
      : Math.max(0, Number((p && p.grand_total) || 0) - Math.max(0, Number((p && p.pajak_ppn) || 0))));
    const activeSubset = filteredSales.filter((p) => !_isCancelledPosTrxStatus(p && p.status_trx));
    const returSubset = filteredSales.filter((p) => _isCancelledPosTrxStatus(p && p.status_trx));
    const partialReturSubset = filteredSales.filter((p) => String(p.status_trx || '').trim().toUpperCase() === 'RETUR_SEBAGIAN');
    const activeNominal = activeSubset.reduce((s, p) => s + Number(p.grand_total || 0), 0);
    const activeNetNominal = activeSubset.reduce((s, p) => s + _saleNetOmzPos(p), 0);
    const activeDisplayNominal = isPkpPosHist ? activeNetNominal : activeNominal;
    const activeLaba = seeCost ? activeSubset.reduce((s, p) => s + _calcPosTrxLaba(st, p, isPkpPosHist), 0) : 0;
    const returNominal = returSubset.reduce((s, p) => s + Number(p.grand_total || 0), 0);

    const summaryHtml = `<div class="ons-pos-hist-summary">
      <div class="ons-pos-hist-sum-item">
        <span class="ons-pos-hist-sum-lbl">Transaksi</span>
        <b class="font-mono-num text-slate-900 dark:text-slate-100">${filteredSales.length}${filteredSales.length > 500 ? ' <span class="font-normal text-slate-500">(500 terbaru)</span>' : ''}</b>
      </div>
      <div class="ons-pos-hist-sum-item">
        <span class="ons-pos-hist-sum-lbl">${isPkpPosHist ? 'Netto Aktif (excl. PPN)' : 'Netto Aktif'}</span>
        <b class="font-mono-num text-emerald-700 dark:text-emerald-400">${S().rp(activeDisplayNominal)}</b>
        <span class="text-slate-500 dark:text-slate-400 font-mono-num">(${activeSubset.length} nota${isPkpPosHist && activeNominal !== activeNetNominal ? ` &bull; Bruto ${S().rp(activeNominal)}` : ''})</span>
      </div>
      ${seeCost ? `<div class="ons-pos-hist-sum-item">
        <span class="ons-pos-hist-sum-lbl">Laba Bersih</span>
        <b class="font-mono-num ${activeLaba >= 0 ? 'text-blue-700 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'}">${S().rp(activeLaba)}</b>
        ${activeNetNominal > 0 ? `<span class="ons-pos-hist-margin-pill ${activeLaba >= 0 ? 'is-pos' : 'is-neg'}">${Math.round((activeLaba / activeNetNominal) * 1000) / 10}%</span>` : ''}
      </div>` : ''}
      ${partialReturSubset.length ? `<div class="ons-pos-hist-sum-item">
        <span class="ons-pos-hist-sum-lbl text-amber-700 dark:text-amber-400">Retur Sebagian</span>
        <b class="font-mono-num text-amber-700 dark:text-amber-400">${partialReturSubset.length} nota</b>
      </div>` : ''}
      ${returSubset.length ? `<div class="ons-pos-hist-sum-item">
        <span class="ons-pos-hist-sum-lbl text-rose-700 dark:text-rose-400">Void Penuh</span>
        <b class="font-mono-num text-rose-700 dark:text-rose-400">${returSubset.length} nota (-${S().rp(returNominal)})</b>
      </div>` : ''}
    </div>`;

    const visibleSales = filteredSales.slice(0, 500);
    const buildMeta = (p) => {
      const mem = (st.members || []).find((m) => m.id_member === p.id_member);
      const ret = _extractPosReturInfo(p, st.mutasiStok);
      const items = _getPosItemsForTrx(st, p);
      const trxHpp = seeCost ? _calcPosTrxHpp(st, p) : 0;
      const trxLaba = seeCost ? _calcPosTrxLaba(st, p, isPkpPosHist) : 0;
      const trxNetRev = _saleNetOmzPos(p);
      const trxMarginPct = (seeCost && !ret.isFullRetur && trxNetRev > 0) ? Math.round((trxLaba / trxNetRev) * 1000) / 10 : 0;
      const payExtra = _formatPosPayExtraNote(p);
      const itemPreview = items.length
        ? items.slice(0, 2).map((it) => {
            const qtyRet = Number(it.qty_retur || 0);
            const qtySisa = Math.max(0, Number(it.qty || 0) - qtyRet);
            return `${S().esc(it.nama_dagang || it.id_obat)} &times;${qtyRet > 0 ? `${qtySisa}<span class="text-amber-600">(ret:${qtyRet})</span>` : Number(it.qty || 1)}`;
          }).join(', ') + (items.length > 2 ? ` <span class="font-semibold text-slate-600 dark:text-slate-300">(+${items.length - 2})</span>` : '')
        : 'Lihat rincian item';
      const statusUp = String(p.status_trx || 'LUNAS').trim().toUpperCase();
      const isCreditUnpaidRow = _isPosCreditUnpaidStatus(statusUp);
      const statusCls = ret.isFullRetur ? 'bpom-keras' : (ret.isPartialRetur ? 'bpom-prekursor' : (isCreditUnpaidRow ? 'bpom-prekursor' : 'bpom-bebas'));
      const statusLabel = ret.isFullRetur ? '&#8617; VOID / RETUR' : (ret.isPartialRetur ? '&#8617; RETUR SEBAGIAN' : (isCreditUnpaidRow ? (statusUp === 'SEBAGIAN' || statusUp === 'CICIL' ? 'DP / TEMPO' : 'TEMPO') : 'LUNAS'));
      const metodeCls = _getPosMethodBadgeTone(p.metode_bayar);
      const customerLabel = mem ? mem.nama_pasien : (p.pelanggan_nama || (p.id_member && p.id_member !== 'UMUM' ? p.id_member : 'Pasien Umum'));
      const safeInvJs = S().escJs(p.no_invoice);
      return { mem, ret, items, trxHpp, trxLaba, trxMarginPct, payExtra, itemPreview, statusCls, statusLabel, metodeCls, customerLabel, safeInvJs };
    };

    const rowsHtml = visibleSales.map((p, idx) => {
      const m = buildMeta(p);
      return `<tr class="cursor-pointer transition-colors ${m.ret.isFullRetur ? 'ons-trx-row-retur' : 'hover:bg-blue-50/50 dark:hover:bg-slate-800/50'}" onclick="window.openPosDetailItemsModal('${m.safeInvJs}')">
        <td class="text-xs align-top font-mono-num text-slate-500">${idx + 1}</td>
        <td class="text-xs align-top font-mono-num whitespace-nowrap">
          <div class="font-semibold text-slate-800 dark:text-slate-200">${S().formatTgl(p.tanggal, true)}</div>
          <div class="text-xs text-slate-500 dark:text-slate-400">${S().esc(p.channel || 'Offline')}</div>
        </td>
        <td class="text-xs align-top whitespace-nowrap">
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" onclick="event.stopPropagation();window.openPosDetailItemsModal('${m.safeInvJs}')" class="font-mono-num font-extrabold hover:underline text-left ${m.ret.isFullRetur ? 'text-rose-700 dark:text-rose-300' : 'text-blue-700 dark:text-sky-400'}">${S().esc(p.no_invoice)}</button>
            ${m.ret.isFullRetur ? '<span class="ons-retur-stamp">&#8617; VOID</span>' : (m.ret.isPartialRetur ? '<span class="badge-bpom bpom-prekursor text-xs">&#8617; SEBAGIAN</span>' : '')}
          </div>
          <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Kasir: <b class="text-slate-700 dark:text-slate-300">${S().esc(p.kasir_id || '-')}</b>${p.kode_eksternal ? ` &bull; ${S().esc(p.kode_eksternal)}` : ''}</div>
        </td>
        <td class="text-xs align-top">
          <div class="font-bold text-slate-900 dark:text-slate-100">${S().esc(m.customerLabel)}</div>
          ${p.dokter_nama ? `<div class="text-xs text-slate-500 dark:text-slate-400">Dr. ${S().esc(p.dokter_nama)}</div>` : ''}
        </td>
        <td class="text-xs align-top max-w-[260px]">
          <div class="text-xs text-slate-700 dark:text-slate-200 truncate">${m.itemPreview}</div>
          ${m.ret.hasReturHistory ? `<div class="ons-retur-trace-pill">
            <div class="font-bold ${m.ret.isFullRetur ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}">&#8617; ${m.ret.isPartialRetur ? 'Retur Sebagian' : 'Retur'}: ${S().esc(m.ret.authorizer)}</div>
            <div class="text-xs text-slate-600 dark:text-slate-300">${S().esc(m.ret.alasan)} &bull; <b class="text-emerald-700 dark:text-emerald-300">${m.ret.restoredQty > 0 ? '+' + m.ret.restoredQty + ' qty ' : ''}FEFO dipulihkan</b></div>
          </div>` : ''}
        </td>
        <td class="text-xs align-top text-right whitespace-nowrap">
          <div class="inline-flex items-center justify-end gap-1.5 mb-0.5">
            <span class="inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-bold ${m.metodeCls}">${S().esc(p.metode_bayar || 'TUNAI')}</span>
          </div>
          ${m.ret.isFullRetur ? `<div class="font-mono-num">
            <span class="text-xs line-through text-slate-400">${S().rp(p.grand_total)}</span>
            <div class="font-extrabold text-rose-600 dark:text-rose-400">-${S().rp(p.grand_total)}</div>
          </div>` : `<div class="font-mono-num font-extrabold text-sm text-slate-900 dark:text-white">${S().rp(p.grand_total)}${m.ret.isPartialRetur ? ' <span class="text-xs font-semibold text-amber-600">(Netto)</span>' : ''}</div>
          ${Number(p.diskon_total || 0) > 0 ? `<div class="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">Disc -${S().rp(p.diskon_total)}</div>` : ''}
          ${m.payExtra ? `<div class="text-xs text-slate-500 dark:text-slate-400 font-mono-num">${S().esc(m.payExtra)}</div>` : ''}`}
        </td>
        ${seeCost ? `<td class="text-xs align-top text-right font-mono-num whitespace-nowrap">
          ${m.ret.isFullRetur
            ? `<div class="text-xs text-slate-400 line-through">Rp 0</div><div class="text-xs text-rose-600 dark:text-rose-400 font-semibold">Void</div>`
            : `<div class="inline-flex items-center justify-end gap-1.5">
                 <span class="font-extrabold ${m.trxLaba >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${m.trxLaba >= 0 ? '+' : ''}${S().rp(m.trxLaba)}</span>
                 ${m.trxHpp > 0 ? `<span class="ons-pos-hist-margin-pill ${m.trxLaba >= 0 ? 'is-pos' : 'is-neg'}">${m.trxMarginPct}%</span>` : ''}
               </div>
               <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${m.trxHpp > 0 ? `Modal ${S().rp(m.trxHpp)}` : '<span class="text-amber-600 font-semibold">HPP Rp 0</span>'}</div>`}
        </td>` : ''}
        <td class="align-top whitespace-nowrap">
          <span class="badge-bpom ${m.statusCls}">${m.statusLabel}</span>
          ${m.ret.hasReturHistory && m.ret.tglRetur ? `<div class="text-xs font-mono-num mt-1 ${m.ret.isFullRetur ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}">${S().formatTgl(m.ret.tglRetur, true)}</div>` : ''}
        </td>
        <td class="align-top text-right whitespace-nowrap" onclick="event.stopPropagation()">
          <div class="inline-flex items-center justify-end gap-1.5">
            <button type="button" onclick="window.openPosReprintModal('${m.safeInvJs}')" class="ons-btn ${m.ret.isFullRetur ? 'ons-btn-ghost' : 'ons-btn-primary'} text-xs py-1.5 px-2.5 rounded-lg font-bold">${m.ret.isFullRetur ? 'Nota Void' : 'Struk'}</button>
            <button type="button" onclick="window.openPosDetailItemsModal('${m.safeInvJs}')" class="ons-btn ons-btn-ghost text-xs py-1.5 px-2.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700">${m.ret.isFullRetur ? 'Bukti' : 'Rincian'}</button>
            <div class="ons-dd-wrap">
              <button type="button" class="ons-btn ons-btn-ghost ons-btn-icon rounded-lg border border-slate-200 dark:border-slate-700" aria-label="Aksi lainnya untuk ${S().esc(p.no_invoice)}" title="Aksi Lainnya" onclick="window.toggleOnsDropdown(this, event)">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>
              </button>
              <div class="ons-dd-items hidden" role="menu">
                <button type="button" class="ons-float-item" role="menuitem" onclick="window.printFakturPenjualanA4('${m.safeInvJs}')"><span>Cetak Faktur A4</span></button>
                ${!m.ret.isFullRetur ? `<button type="button" class="ons-float-item is-danger text-rose-600 dark:text-rose-400" role="menuitem" onclick="window.openPosVoidReturnModal('${m.safeInvJs}', ${Number(p.grand_total || 0)})"><span>Retur / Void PIN</span></button>` : ''}
              </div>
            </div>
          </div>
        </td>
      </tr>`;
    }).join('') || S().renderEmptyState({
      icon: 'receipt',
      tone: 'blue',
      title: 'Riwayat Transaksi Tidak Ditemukan',
      desc: 'Tidak ada transaksi penjualan yang cocok dengan filter atau periode tanggal ini.',
      actionLabel: 'Reset Filter Pencarian',
      actionOnClick: 'window.resetPosHistFilters()',
      colspan: seeCost ? 9 : 8
    });

    const mobileCardsHtml = visibleSales.map((p) => {
      const m = buildMeta(p);
      return `<article class="ons-pos-hist-card ${m.ret.isFullRetur ? 'is-retur' : ''}" onclick="window.openPosDetailItemsModal('${m.safeInvJs}')">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <button type="button" onclick="event.stopPropagation();window.openPosDetailItemsModal('${m.safeInvJs}')" class="font-mono-num text-sm font-extrabold text-left break-all ${m.ret.isFullRetur ? 'text-rose-700 dark:text-rose-300' : 'text-blue-700 dark:text-sky-400'}">${S().esc(p.no_invoice)}</button>
            <div class="text-xs font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">${S().formatTgl(p.tanggal, true)} &bull; ${S().esc(p.channel || 'Offline')}${p.kode_eksternal ? ` &bull; ${S().esc(p.kode_eksternal)}` : ''}</div>
          </div>
          <div class="flex flex-col items-end gap-1 shrink-0">
            <span class="badge-bpom ${m.statusCls}">${m.statusLabel}</span>
            <span class="inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-bold ${m.metodeCls}">${S().esc(p.metode_bayar || 'TUNAI')}</span>
          </div>
        </div>
        <div class="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="font-bold text-slate-900 dark:text-slate-100 truncate">${S().esc(m.customerLabel)}</div>
              ${p.dokter_nama ? `<div class="text-xs text-slate-500 dark:text-slate-400 truncate">Dr. ${S().esc(p.dokter_nama)}</div>` : ''}
            </div>
            <span class="text-slate-500 dark:text-slate-400 shrink-0">Kasir: ${S().esc(p.kasir_id || '-')}</span>
          </div>
          <div class="text-slate-600 dark:text-slate-300 truncate">${m.itemPreview}</div>
          ${m.ret.hasReturHistory ? `<div class="ons-retur-trace-pill">
            <div class="font-bold ${m.ret.isFullRetur ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}">&#8617; ${m.ret.isPartialRetur ? 'Retur Sebagian' : 'Retur'}: ${S().esc(m.ret.authorizer)}${m.ret.tglRetur ? ` &bull; <span class="font-mono-num font-normal">${S().formatTgl(m.ret.tglRetur, true)}</span>` : ''}</div>
            <div class="text-xs text-slate-600 dark:text-slate-300">${S().esc(m.ret.alasan)} &bull; <b class="text-emerald-700 dark:text-emerald-300">${m.ret.restoredQty > 0 ? '+' + m.ret.restoredQty + ' qty ' : ''}FEFO dipulihkan</b></div>
          </div>` : ''}
        </div>
        <div class="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            ${m.ret.isFullRetur
              ? `<div class="font-mono-num flex flex-wrap items-center gap-1.5"><span class="text-xs line-through text-slate-400">${S().rp(p.grand_total)}</span><span class="text-sm font-extrabold text-rose-600 dark:text-rose-400">-${S().rp(p.grand_total)}</span></div>`
              : `<div class="font-mono-num text-sm font-extrabold text-slate-900 dark:text-white">${S().rp(p.grand_total)}${m.ret.isPartialRetur ? ' <span class="text-xs font-semibold text-amber-600">(Netto)</span>' : ''}</div>
                 ${Number(p.diskon_total || 0) > 0 ? `<div class="text-xs text-emerald-700 dark:text-emerald-400 font-semibold font-mono-num">Disc -${S().rp(p.diskon_total)}</div>` : ''}
                 ${m.payExtra ? `<div class="text-xs text-slate-500 dark:text-slate-400 font-mono-num break-words">${S().esc(m.payExtra)}</div>` : ''}`}
            ${seeCost && !m.ret.isFullRetur ? `<div class="text-xs font-mono-num ${m.trxLaba >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'} font-semibold">Laba ${m.trxLaba >= 0 ? '+' : ''}${S().rp(m.trxLaba)}${m.trxHpp > 0 ? ` (${m.trxMarginPct}%)` : ''}</div>
            <div class="text-xs font-mono-num text-slate-500 dark:text-slate-400">${m.trxHpp > 0 ? `Modal ${S().rp(m.trxHpp)}` : '<span class="text-amber-600 font-semibold">HPP Rp 0</span>'}</div>` : ''}
          </div>
          <div class="flex flex-wrap items-center gap-1.5 shrink-0" onclick="event.stopPropagation()">
            <button type="button" onclick="window.openPosReprintModal('${m.safeInvJs}')" class="ons-btn ${m.ret.isFullRetur ? 'ons-btn-ghost' : 'ons-btn-primary'} text-xs px-3 py-1.5 rounded-lg font-bold">${m.ret.isFullRetur ? 'Nota Void' : 'Struk'}</button>
            <button type="button" onclick="window.openPosDetailItemsModal('${m.safeInvJs}')" class="ons-btn ons-btn-ghost text-xs px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700">${m.ret.isFullRetur ? 'Bukti' : 'Rincian'}</button>
            <div class="ons-dd-wrap">
              <button type="button" class="ons-btn ons-btn-ghost ons-btn-icon rounded-lg border border-slate-200 dark:border-slate-700" aria-label="Aksi lainnya untuk ${S().esc(p.no_invoice)}" onclick="window.toggleOnsDropdown(this, event)">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>
              </button>
              <div class="ons-dd-items hidden" role="menu">
                <button type="button" class="ons-float-item" role="menuitem" onclick="window.printFakturPenjualanA4('${m.safeInvJs}')"><span>Cetak Faktur A4</span></button>
                ${!m.ret.isFullRetur ? `<button type="button" class="ons-float-item is-danger text-rose-600 dark:text-rose-400" role="menuitem" onclick="window.openPosVoidReturnModal('${m.safeInvJs}', ${Number(p.grand_total || 0)})"><span>Retur / Void PIN</span></button>` : ''}
              </div>
            </div>
          </div>
        </div>
      </article>`;
    }).join('') || `<div class="ons-card p-6 text-center space-y-2.5">
      <div class="text-sm font-bold text-slate-900 dark:text-slate-100">Riwayat Transaksi Tidak Ditemukan</div>
      <div class="text-xs text-slate-500 dark:text-slate-400">Tidak ada transaksi yang cocok dengan filter atau periode tanggal ini.</div>
      <button type="button" onclick="window.resetPosHistFilters()" class="ons-btn ons-btn-primary text-xs font-bold">Reset Filter Pencarian</button>
    </div>`;

    return { summaryHtml, rowsHtml, mobileCardsHtml, activeNominal, activeNetNominal, activeLaba, activeCount: activeSubset.length };
  }

  function _syncPosHistoryDomOnly(syncInputVal) {
    const tbody = document.getElementById('posHistoryTableBody');
    if (!tbody) {
      global.renderActiveView();
      return;
    }
    const st = S().AppState;
    const { filtered } = _getFilteredPosHistoryRows(st);
    const { summaryHtml, rowsHtml, mobileCardsHtml, activeNominal, activeLaba, activeCount } = _renderPosHistorySummaryAndRowsHtml(st, filtered);
    tbody.innerHTML = rowsHtml;
    const mobBody = document.getElementById('posHistoryMobileBody');
    if (mobBody) mobBody.innerHTML = mobileCardsHtml;
    const sumEl = document.getElementById('posHistorySummaryLine');
    if (sumEl) sumEl.innerHTML = summaryHtml;
    const kpiLabaEl = document.getElementById('posHistKpiLaba');
    if (kpiLabaEl) {
      kpiLabaEl.textContent = S().rp(activeLaba);
      kpiLabaEl.className = `text-2xl font-black font-mono-num mt-2 tracking-tight ${activeLaba >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`;
    }
    const totEl = document.getElementById('posRekapTotalSales');
    if (totEl) totEl.textContent = S().rp(activeNominal);
    const labaEl = document.getElementById('posRekapTotalLaba');
    if (labaEl) {
      labaEl.textContent = S().rp(activeLaba);
      labaEl.className = `font-mono-num font-extrabold text-base ${activeLaba >= 0 ? 'text-blue-700 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'}`;
    }
    const cntEl = document.getElementById('posRekapCountSales');
    if (cntEl) cntEl.textContent = `${activeCount} transaksi`;
    const rangeEl = document.getElementById('posHistRekapRange');
    if (rangeEl) rangeEl.textContent = `Rekap ${_formatIndoRangeCaption(filtered, posHistStart, posHistEnd, posHistPeriod)}`;
    const hasActiveHistFilter = Boolean(posHistStart || posHistEnd || posHistFilter !== 'SEMUA' || posHistMethod !== 'SEMUA' || posHistPeriod !== 'ALL' || posHistQ.trim());
    const resetBtn = document.getElementById('posHistResetBtn');
    if (resetBtn) resetBtn.classList.toggle('hidden', !hasActiveHistFilter);
    const clrBtn = document.getElementById('posHistClearBtn');
    if (clrBtn) clrBtn.classList.toggle('hidden', !posHistQ.trim());
    if (syncInputVal) {
      const inpEl = document.getElementById('posHistSearchInp');
      if (inpEl && inpEl.value !== posHistQ) inpEl.value = posHistQ;
    }
  }

  function renderPosHistoryView(st, subTabHeader) {
    const seeCost = S().canSeeFinancialCost ? S().canSeeFinancialCost() : false;
    const { periodRows, filtered: filteredSales } = _getFilteredPosHistoryRows(st);
    const { summaryHtml, rowsHtml, mobileCardsHtml, activeNominal, activeLaba, activeCount } = _renderPosHistorySummaryAndRowsHtml(st, filteredSales);
    const ds = buildPosDailySummaryStats(st.penjualan, seeCost);
    const displayOmzetToday = ds.isPkp ? ds.omzetNetToday : ds.omzetToday;
    const avgBasketToday = ds.countToday > 0 ? Math.round(displayOmzetToday / ds.countToday) : 0;

    const branchAllSales = (st.penjualan || []).filter((p) => p && sameCabang_(p, st.cabangId));
    const allFullVoidRows = branchAllSales.filter((p) => _isCancelledPosTrxStatus(p && p.status_trx));
    const allPartialReturRows = branchAllSales.filter((p) => String((p && p.status_trx) || '').trim().toUpperCase() === 'RETUR_SEBAGIAN');
    const allReturTotalCount = allFullVoidRows.length + allPartialReturRows.length;
    const allVoidNominal = allFullVoidRows.reduce((s, p) => s + Number(p.grand_total || 0), 0);
    const allPartialReturNominal = allPartialReturRows.reduce((s, p) => s + _calcPosTrxReturNominal(st, p), 0);
    const draftCount = (st.carts || []).filter((c) => (c.items && c.items.length > 0) || c.held_at).length;
    const rekapRangeTxt = _formatIndoRangeCaption(filteredSales, posHistStart, posHistEnd, posHistPeriod);
    const hasActiveHistFilter = Boolean(posHistStart || posHistEnd || posHistFilter !== 'SEMUA' || posHistMethod !== 'SEMUA' || posHistPeriod !== 'ALL' || posHistQ.trim());

    return `<div class="space-y-4 ons-view-enter">
      ${subTabHeader}

      <!-- Executive Sub-Hero Banner -->
      <div class="ons-subhero-banner is-penjualan">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3.5 min-w-0">
            <div class="w-11 h-11 rounded-2xl bg-blue-600/10 text-blue-700 dark:text-sky-400 border border-blue-600/20 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
            </div>
            <h2 class="text-lg sm:text-xl font-extrabold truncate" style="color:var(--ons-text-main)">Daftar Penjualan &amp; Riwayat Struk</h2>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="window.openPosDraftModal()" class="ons-btn ons-btn-ghost text-xs px-3.5 py-2 font-bold border rounded-xl inline-flex items-center gap-1.5" style="border-color:var(--ons-border-strong)"><svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg><span>Draft (${draftCount})</span></button>
            <button type="button" onclick="window.setPosSubTab('kasir')" class="ons-btn ons-btn-primary text-xs px-4 py-2 font-bold rounded-xl shadow-sm">+ Buka Kasir Baru</button>
          </div>
        </div>
      </div>

      <!-- 4 Glance KPI Tiles -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="ons-glance-tile ons-pos-hist-kpi">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Transaksi Hari Ini</span>
            <span class="ons-pos-hist-kpi-ico is-slate" aria-hidden="true"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></span>
          </div>
          <div class="text-2xl font-black font-mono-num mt-2 tracking-tight" style="color:var(--ons-text-main)">${ds.countToday} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">nota</span></div>
        </div>
        <div class="ons-glance-tile ons-pos-hist-kpi">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">${ds.isPkp ? 'Omzet Netto Hari Ini' : 'Omzet Bersih Hari Ini'}</span>
            <span class="ons-pos-hist-kpi-ico is-emerald" aria-hidden="true"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></span>
          </div>
          <div class="text-2xl font-black font-mono-num mt-2 tracking-tight text-emerald-700 dark:text-emerald-400">${S().rp(displayOmzetToday)}</div>
          ${ds.isPkp && ds.omzetToday !== ds.omzetNetToday ? `<div class="text-xs font-mono-num mt-0.5" style="color:var(--ons-text-soft)">Bruto ${S().rp(ds.omzetToday)} (incl. PPN)</div>` : ''}
        </div>
        <div class="ons-glance-tile ons-pos-hist-kpi">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Tunai / Non-Tunai</span>
            <span class="ons-pos-hist-kpi-ico is-blue" aria-hidden="true"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg></span>
          </div>
          <div class="text-base sm:text-lg font-black font-mono-num mt-2 text-blue-700 dark:text-sky-400 break-words">${S().rp(ds.tunaiToday)} <span class="text-xs font-bold" style="color:var(--ons-text-soft)">/ ${S().rp(ds.nonTunaiToday)}</span></div>
          ${ds.piutangToday > 0 ? `<div class="text-xs font-semibold text-amber-700 dark:text-amber-400 mt-0.5 font-mono-num" title="Piutang/Tempo belum lunas hari ini">Tempo: ${S().rp(ds.piutangToday)}</div>` : ''}
        </div>
        ${seeCost ? `<div class="ons-glance-tile ons-pos-hist-kpi">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Total Laba (Filter)</span>
            <span class="ons-pos-hist-kpi-ico ${activeLaba >= 0 ? 'is-emerald' : 'is-rose'}" aria-hidden="true"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg></span>
          </div>
          <div id="posHistKpiLaba" class="text-2xl font-black font-mono-num mt-2 tracking-tight ${activeLaba >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${S().rp(activeLaba)}</div>
        </div>` : `<div class="ons-glance-tile ons-pos-hist-kpi">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Rata-Rata Nota</span>
            <span class="ons-pos-hist-kpi-ico is-amber" aria-hidden="true"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20V10M18 20V4M6 20v-4"/></svg></span>
          </div>
          <div class="text-2xl font-black font-mono-num mt-2 tracking-tight text-amber-600 dark:text-amber-400">${S().rp(avgBasketToday)}</div>
        </div>`}
      </div>

      ${allReturTotalCount > 0 ? `<div class="ons-retur-alert-bar text-xs rounded-xl flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex items-center gap-2.5 min-w-0 flex-1">
          <span class="ons-retur-stamp shrink-0">&#8617; RETUR / VOID</span>
          <div class="font-semibold text-rose-800 dark:text-rose-200 min-w-0">
            ${allFullVoidRows.length && allPartialReturRows.length
              ? `<b>${allFullVoidRows.length} Void Penuh</b> (<span class="font-mono-num">${S().rp(allVoidNominal)}</span>) &amp; <b>${allPartialReturRows.length} Retur Sebagian</b> (<span class="font-mono-num">${S().rp(allPartialReturNominal)}</span>): nilai void dikecualikan dari omzet &amp; stok FEFO dipulihkan.`
              : (allFullVoidRows.length
                ? `<b>${allFullVoidRows.length} transaksi</b> berstatus Void Penuh (<span class="font-mono-num">${S().rp(allVoidNominal)}</span>): dikecualikan dari omzet &amp; stok FEFO dipulihkan.`
                : `<b>${allPartialReturRows.length} transaksi</b> memiliki Retur Sebagian (<span class="font-mono-num">${S().rp(allPartialReturNominal)}</span>): nilai aktif sudah netto &amp; stok FEFO dipulihkan.`)}
          </div>
        </div>
        ${posHistFilter === 'RETUR'
          ? `<button type="button" onclick="window.setPosHistFilter('SEMUA')" class="ons-btn ons-btn-ghost text-xs shrink-0 rounded-lg font-bold">Tampilkan Semua</button>`
          : `<button type="button" onclick="window.setPosHistFilter('RETUR')" class="ons-btn ons-btn-danger text-xs shrink-0 rounded-lg font-bold">Lihat Retur (${allReturTotalCount})</button>`}
      </div>` : ''}

      <div class="ons-card p-4 sm:p-5 space-y-3.5 rounded-2xl shadow-sm">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div class="flex flex-wrap items-end gap-2.5 flex-1 w-full lg:w-auto">
            <div class="w-full sm:w-auto">
              <label class="text-xs font-bold block mb-1" style="color:var(--ons-text-soft)">Status Data</label>
              <select aria-label="Pilihan Data Penjualan" class="ons-select text-xs min-h-[40px] py-1.5 w-full sm:w-44 rounded-xl" onchange="window.setPosHistFilter(this.value)">
                ${[
                  { id: 'SEMUA', lbl: `Semua Transaksi (${periodRows.length})` },
                  { id: 'LUNAS', lbl: 'Struk Penjualan (Lunas)' },
                  { id: 'BELUM_LUNAS', lbl: 'Faktur Tempo / Belum Lunas' },
                  { id: 'RETUR', lbl: 'Retur / Void' }
                ].map((opt) => `<option value="${opt.id}" ${posHistFilter === opt.id ? 'selected' : ''}>${opt.lbl}</option>`).join('')}
              </select>
            </div>
            <div class="w-full sm:flex-1 sm:max-w-xs">
              <label class="text-xs font-bold block mb-1" style="color:var(--ons-text-soft)">Cari Transaksi</label>
              <div class="relative">
                <svg class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                <input id="posHistSearchInp" class="ons-input text-xs min-h-[40px] py-1.5 pl-9 pr-8 rounded-xl w-full" placeholder="Cari No. Struk, Pelanggan, Kasir, Obat..." value="${S().esc(posHistQ)}" oninput="window.setPosHistQ(this.value)"/>
                <button id="posHistClearBtn" type="button" onclick="window.setPosHistQ('', true)" aria-label="Bersihkan pencarian" class="${posHistQ.trim() ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-base leading-none px-1 font-bold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">&times;</button>
              </div>
            </div>
            <div class="w-full sm:w-auto">
              <label class="text-xs font-bold block mb-1" style="color:var(--ons-text-soft)">Metode Bayar</label>
              <select aria-label="Filter metode pembayaran" class="ons-select text-xs min-h-[40px] py-1.5 w-full sm:w-36 rounded-xl" onchange="window.setPosHistMethod(this.value)">
                ${[
                  { id: 'SEMUA', lbl: 'Semua Metode' },
                  { id: 'TUNAI', lbl: 'Tunai' },
                  { id: 'QRIS', lbl: 'QRIS' },
                  { id: 'TRANSFER', lbl: 'Transfer / EDC' },
                  { id: 'SPLIT', lbl: 'Split Payment' },
                  { id: 'PIUTANG', lbl: 'Piutang / Tempo' }
                ].map((m) => `<option value="${m.id}" ${posHistMethod === m.id ? 'selected' : ''}>${m.lbl}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="flex flex-wrap items-end gap-2 w-full lg:w-auto">
            <div class="w-full sm:w-auto">
              <label class="text-xs font-bold block mb-1" style="color:var(--ons-text-soft)">Rentang Tanggal</label>
              <div class="flex items-center gap-1.5 w-full sm:w-auto">
                <input id="posHistDateStart" type="date" value="${S().esc(posHistStart)}" onchange="window.setPosHistDateRange(this.value, document.getElementById('posHistDateEnd')?.value)" class="ons-input text-xs min-h-[40px] py-1.5 flex-1 sm:w-36 font-mono-num rounded-xl"/>
                <span class="text-xs text-slate-400">&ndash;</span>
                <input id="posHistDateEnd" type="date" value="${S().esc(posHistEnd)}" onchange="window.setPosHistDateRange(document.getElementById('posHistDateStart')?.value, this.value)" class="ons-input text-xs min-h-[40px] py-1.5 flex-1 sm:w-36 font-mono-num rounded-xl"/>
              </div>
            </div>
            ${seeCost ? `<div class="ons-dd-wrap inline-block">
              <button type="button" onclick="window.toggleOnsDropdown(this, event)" class="ons-btn ons-btn-emerald text-xs min-h-[40px] px-3.5 font-semibold rounded-xl inline-flex items-center gap-1.5"><svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span>Ekspor &#9662;</span></button>
              <div class="ons-dd-items hidden">
                <div class="ons-float-hdr">Unduh Riwayat Penjualan</div>
                <button type="button" onclick="window.exportPosHistoryExcel('xlsx')" class="ons-float-item"><svg class="w-3.5 h-3.5 shrink-0 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13h8M8 17h8"/></svg><span>Export Excel (.xlsx)</span></button>
                <button type="button" onclick="window.exportPosHistoryExcel('doc')" class="ons-float-item"><svg class="w-3.5 h-3.5 shrink-0 text-blue-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 13h6M9 17h4"/></svg><span>Export Word (.doc)</span></button>
                <button type="button" onclick="window.exportPosHistoryExcel('csv')" class="ons-float-item"><svg class="w-3.5 h-3.5 shrink-0 text-sky-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg><span>Export CSV</span></button>
                <button type="button" onclick="window.exportPosHistoryExcel('pdf')" class="ons-float-item"><svg class="w-3.5 h-3.5 shrink-0 text-rose-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/></svg><span>Export PDF</span></button>
              </div>
            </div>` : ''}
            <button type="button" onclick="bootLoadState(true)" class="ons-btn ons-btn-primary text-xs min-h-[40px] px-3.5 rounded-xl font-bold">Segarkan</button>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t" style="border-color:var(--ons-border)">
          <div class="flex flex-wrap items-center gap-1.5">
            ${[
              { id: 'ALL', lbl: 'Semua Waktu' },
              { id: 'TODAY', lbl: 'Hari Ini' },
              { id: '7D', lbl: '7 Hari' },
              { id: '30D', lbl: '30 Hari' }
            ].map((pr) => `<button type="button" onclick="window.setPosHistPeriod('${pr.id}')" class="ons-pos-chip ${!posHistStart && !posHistEnd && posHistPeriod === pr.id ? 'is-active' : ''}">${pr.lbl}</button>`).join('')}
            <span class="hidden sm:inline-block h-4 bg-slate-200 dark:bg-slate-700 mx-1" style="width:1px" aria-hidden="true"></span>
            ${[
              { id: 'LUNAS', lbl: 'Lunas' },
              { id: 'BELUM_LUNAS', lbl: 'Tempo' },
              { id: 'RETUR', lbl: 'Retur/Void' }
            ].map((stP) => `<button type="button" onclick="window.setPosHistFilter('${posHistFilter === stP.id ? 'SEMUA' : stP.id}')" class="ons-pos-chip ${posHistFilter === stP.id ? 'is-active' : ''}">${stP.lbl}</button>`).join('')}
            <button id="posHistResetBtn" type="button" onclick="window.resetPosHistFilters()" class="${hasActiveHistFilter ? '' : 'hidden '}ons-pos-chip text-rose-600 dark:text-rose-400 border-rose-300 dark:border-rose-700">Reset Filter</button>
          </div>
        </div>

        <div id="posHistorySummaryLine">${summaryHtml}</div>

        <div class="ons-pos-hist-desktop-wrap ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
          <table class="ons-table ons-table-sticky-col">
            <thead><tr><th class="w-12">No.</th><th>Tanggal</th><th>No. Struk</th><th>Pelanggan</th><th>Produk</th><th class="text-right">Total Penjualan</th>${seeCost ? '<th class="text-right">Laba &amp; Margin</th>' : ''}<th>Status</th><th class="text-right">Aksi</th></tr></thead>
            <tbody id="posHistoryTableBody">${rowsHtml}</tbody>
          </table>
        </div>
        <div id="posHistoryMobileBody" class="ons-pos-hist-mobile-wrap">${mobileCardsHtml}</div>
      </div>

      <div class="ons-pos-rekap-foot text-xs rounded-2xl shadow-sm">
        <button type="button" onclick="window.togglePosRekapFoot()" class="w-full flex items-center justify-between text-left font-extrabold text-sm" style="color:var(--ons-primary)">
          <div class="flex flex-wrap items-center gap-2">
            <span id="posHistRekapRange">Rekap ${S().esc(rekapRangeTxt)}</span>
            <span class="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-500/10 text-blue-700 dark:text-sky-300">Ringkasan</span>
          </div>
          <span aria-hidden="true">${posRekapExpanded ? '&#9650;' : '&#9660;'}</span>
        </button>
        ${posRekapExpanded ? `<div class="grid grid-cols-1 ${seeCost ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3 pt-3.5 mt-2.5 border-t" style="border-color:var(--ons-border)">
          <div class="ons-pos-hist-rekap-tile">
            <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">Total Penjualan</span>
            <span id="posRekapTotalSales" class="font-mono-num font-extrabold text-base text-emerald-700 dark:text-emerald-400">${S().rp(activeNominal)}</span>
          </div>
          ${seeCost ? `<div class="ons-pos-hist-rekap-tile">
            <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">Total Laba</span>
            <span id="posRekapTotalLaba" class="font-mono-num font-extrabold text-base ${activeLaba >= 0 ? 'text-blue-700 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'}">${S().rp(activeLaba)}</span>
          </div>` : ''}
          <div class="ons-pos-hist-rekap-tile">
            <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">Jumlah Transaksi Aktif</span>
            <span id="posRekapCountSales" class="font-mono-num font-extrabold text-base text-slate-900 dark:text-white">${activeCount} transaksi</span>
          </div>
        </div>` : ''}
      </div>
    </div>`;
  }

  function _getFilteredPosReturRows(st) {
    const q = posReturQ.trim().toLowerCase();
    const todayIso = toLocalYmd_(new Date());
    const sevenStart = _shiftLocalYmd(todayIso, -6);
    const thirtyStart = _shiftLocalYmd(todayIso, -29);
    const returRowsAll = (st.penjualan || []).filter((p) => {
      if (!p || !sameCabang_(p, st.cabangId)) return false;
      return _extractPosReturInfo(p, st.mutasiStok).hasReturHistory;
    });
    const filtered = returRowsAll.filter((p) => {
      const ret = _extractPosReturInfo(p, st.mutasiStok);
      const ymd = toLocalYmd_(ret.tglRetur || p.tanggal);
      if (posReturStart || posReturEnd) {
        if (!ymd) return false;
        if (posReturStart && ymd < posReturStart) return false;
        if (posReturEnd && ymd > posReturEnd) return false;
      } else if (posReturPeriod === 'TODAY' && ymd !== todayIso) {
        return false;
      } else if (posReturPeriod === '7D' && (!ymd || ymd < sevenStart || ymd > todayIso)) {
        return false;
      } else if (posReturPeriod === '30D' && (!ymd || ymd < thirtyStart || ymd > todayIso)) {
        return false;
      }
      if (q) {
        const mem = (st.members || []).find((m) => m.id_member === p.id_member);
        const items = _getPosItemsForTrx(st, p).map((it) => it.nama_dagang || it.id_obat || '').join(' ');
        const hay = `${p.no_invoice || ''} RET-${p.no_invoice || ''} ${p.kode_eksternal || ''} ${mem ? mem.nama_pasien : ''} ${p.pelanggan_nama || ''} ${ret.authorizer} ${ret.alasan} ${items}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      const ra = _extractPosReturInfo(a, st.mutasiStok);
      const rb = _extractPosReturInfo(b, st.mutasiStok);
      const da = String(ra.tglRetur || a.tanggal || '');
      const db = String(rb.tglRetur || b.tanggal || '');
      return db.localeCompare(da);
    });
    return { returRowsAll, filtered };
  }

  function _renderPosReturSummaryAndRowsHtml(st, filtered) {
    let fullCount = 0;
    let partialCount = 0;
    let fullNominal = 0;
    let partialNominal = 0;
    const metas = filtered.map((p) => {
      const ret = _extractPosReturInfo(p, st.mutasiStok);
      const isFull = ret.isFullRetur || _isCancelledPosTrxStatus(p && p.status_trx);
      const mem = (st.members || []).find((m) => m.id_member === p.id_member);
      const items = _getPosItemsForTrx(st, p);
      const retVal = _calcPosTrxReturNominal(st, p);
      if (isFull) { fullCount++; fullNominal += retVal; }
      else { partialCount++; partialNominal += retVal; }
      const prodText = items.length
        ? items.map((it) => `${S().esc(it.nama_dagang || it.id_obat)} (${Number(it.qty_retur || (isFull ? it.qty : 0) || it.qty || 1)} ${S().esc(it.satuan || '')})`).join(', ')
        : 'Lihat Bukti Retur';
      const customerLabel = mem ? mem.nama_pasien : (p.pelanggan_nama || 'Pasien Umum');
      const safeInvJs = S().escJs(p.no_invoice);
      return { p, ret, isFull, retVal, prodText, customerLabel, safeInvJs };
    });
    const totalReturNominal = fullNominal + partialNominal;

    const summaryHtml = `<div class="ons-pos-hist-summary">
      <div class="ons-pos-hist-sum-item">
        <span class="ons-pos-hist-sum-lbl">Data Retur</span>
        <b class="font-mono-num text-slate-900 dark:text-slate-100">${filtered.length} nota</b>
      </div>
      <div class="ons-pos-hist-sum-item">
        <span class="ons-pos-hist-sum-lbl">Total Retur</span>
        <b class="font-mono-num text-rose-700 dark:text-rose-400">-${S().rp(totalReturNominal)}</b>
      </div>
      ${fullCount > 0 ? `<div class="ons-pos-hist-sum-item">
        <span class="ons-pos-hist-sum-lbl text-rose-700 dark:text-rose-400">Void Penuh</span>
        <b class="font-mono-num text-rose-700 dark:text-rose-400">${fullCount} nota (-${S().rp(fullNominal)})</b>
      </div>` : ''}
      ${partialCount > 0 ? `<div class="ons-pos-hist-sum-item">
        <span class="ons-pos-hist-sum-lbl text-amber-700 dark:text-amber-400">Retur Sebagian</span>
        <b class="font-mono-num text-amber-700 dark:text-amber-400">${partialCount} nota (-${S().rp(partialNominal)})</b>
      </div>` : ''}
    </div>`;

    const rowsHtml = metas.length ? metas.map((m, idx) => `<tr class="${m.isFull ? 'ons-trx-row-retur' : 'hover:bg-blue-50/50 dark:hover:bg-slate-800/50'}">
      <td class="text-xs font-mono-num">${idx + 1}</td>
      <td class="text-xs font-mono-num whitespace-nowrap">${S().formatTgl(m.ret.tglRetur || m.p.tanggal, true)}</td>
      <td class="text-xs font-mono-num whitespace-nowrap">
        <div class="font-bold ${m.isFull ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}">RET-${S().esc(m.p.no_invoice)}</div>
        <span class="badge-bpom ${m.isFull ? 'bpom-keras' : 'bpom-prekursor'} text-xs mt-0.5">${m.isFull ? 'VOID PENUH' : 'RETUR SEBAGIAN'}</span>
      </td>
      <td class="text-xs whitespace-nowrap"><button type="button" onclick="window.openPosDetailItemsModal('${m.safeInvJs}')" class="font-mono-num font-bold text-blue-600 dark:text-sky-400 hover:underline">${S().esc(m.p.no_invoice)}</button></td>
      <td class="text-xs font-semibold">${S().esc(m.customerLabel)}</td>
      <td class="text-xs max-w-[260px]">
        <div class="truncate font-semibold">${m.prodText}</div>
        <div class="text-xs" style="color:var(--ons-text-soft)">PIN: <b>${S().esc(m.ret.authorizer)}</b> &bull; <i>${S().esc(m.ret.alasan)}</i></div>
      </td>
      <td class="text-xs font-mono-num font-extrabold ${m.isFull ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-300'} whitespace-nowrap">-${S().rp(m.retVal)}</td>
      <td class="text-xs whitespace-nowrap">
        <div class="flex flex-wrap gap-1">
          <button type="button" onclick="window.openPosDetailItemsModal('${m.safeInvJs}')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700">Bukti Retur</button>
          <button type="button" onclick="window.openPosReprintModal('${m.safeInvJs}')" class="ons-btn ons-btn-primary text-xs py-1 px-2.5 rounded-lg">${m.isFull ? 'Nota Void' : 'Struk'}</button>
        </div>
      </td>
    </tr>`).join('') : S().renderEmptyState({
      icon: 'receipt',
      tone: 'amber',
      title: 'Data Retur Tidak Ditemukan',
      desc: 'Tidak ada data retur pada filter atau rentang tanggal ini. Klik + Proses Retur Nota untuk meretur transaksi.',
      actionLabel: 'Reset Filter',
      actionOnClick: 'window.resetPosReturFilters()',
      colspan: 8
    });

    const mobileCardsHtml = metas.length ? metas.map((m) => `<article class="ons-pos-hist-card ${m.isFull ? 'is-retur' : ''}" onclick="window.openPosDetailItemsModal('${m.safeInvJs}')">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="font-mono-num text-sm font-extrabold break-all ${m.isFull ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}">RET-${S().esc(m.p.no_invoice)}</div>
          <div class="text-xs font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">${S().formatTgl(m.ret.tglRetur || m.p.tanggal, true)} &bull; Faktur: ${S().esc(m.p.no_invoice)}</div>
        </div>
        <span class="badge-bpom ${m.isFull ? 'bpom-keras' : 'bpom-prekursor'} shrink-0">${m.isFull ? 'VOID PENUH' : 'SEBAGIAN'}</span>
      </div>
      <div class="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs">
        <div class="font-bold text-slate-900 dark:text-slate-100 truncate">${S().esc(m.customerLabel)}</div>
        <div class="text-slate-600 dark:text-slate-300 truncate">${m.prodText}</div>
        <div class="ons-retur-trace-pill">
          <div class="font-bold ${m.isFull ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}">PIN: ${S().esc(m.ret.authorizer)}</div>
          <div class="text-xs text-slate-600 dark:text-slate-300">${S().esc(m.ret.alasan)}${m.ret.restoredQty > 0 ? ` &bull; <b class="text-emerald-700 dark:text-emerald-300">+${m.ret.restoredQty} qty FEFO</b>` : ''}</div>
        </div>
      </div>
      <div class="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div class="font-mono-num text-sm font-extrabold ${m.isFull ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-300'}">-${S().rp(m.retVal)}</div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0" onclick="event.stopPropagation()">
          <button type="button" onclick="window.openPosDetailItemsModal('${m.safeInvJs}')" class="ons-btn ons-btn-ghost text-xs px-2.5 py-1.5 rounded-lg font-semibold border border-slate-200 dark:border-slate-700">Bukti Retur</button>
          <button type="button" onclick="window.openPosReprintModal('${m.safeInvJs}')" class="ons-btn ons-btn-primary text-xs px-3 py-1.5 rounded-lg font-bold">${m.isFull ? 'Nota Void' : 'Struk'}</button>
        </div>
      </div>
    </article>`).join('') : `<div class="ons-card p-6 text-center space-y-2.5">
      <div class="text-sm font-bold text-slate-900 dark:text-slate-100">Data Retur Tidak Ditemukan</div>
      <div class="text-xs text-slate-500 dark:text-slate-400">Tidak ada data retur pada filter atau rentang tanggal ini.</div>
      <button type="button" onclick="window.resetPosReturFilters()" class="ons-btn ons-btn-primary text-xs font-bold">Reset Filter</button>
    </div>`;

    return { summaryHtml, rowsHtml, mobileCardsHtml, totalReturNominal, fullCount, partialCount };
  }

  function _syncPosReturDomOnly(syncInputVal) {
    const tbody = document.getElementById('posReturTableBody');
    if (!tbody) {
      global.renderActiveView();
      return;
    }
    const st = S().AppState;
    const { filtered } = _getFilteredPosReturRows(st);
    const { summaryHtml, rowsHtml, mobileCardsHtml, totalReturNominal } = _renderPosReturSummaryAndRowsHtml(st, filtered);
    tbody.innerHTML = rowsHtml;
    const mobBody = document.getElementById('posReturMobileBody');
    if (mobBody) mobBody.innerHTML = mobileCardsHtml;
    const sumEl = document.getElementById('posReturSummaryLine');
    if (sumEl) sumEl.innerHTML = summaryHtml;
    const kpiNom = document.getElementById('posReturKpiNominal');
    if (kpiNom) kpiNom.textContent = '-' + S().rp(totalReturNominal);
    const kpiCnt = document.getElementById('posReturKpiCount');
    if (kpiCnt) kpiCnt.innerHTML = `${filtered.length} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">transaksi</span>`;
    const rekapNom = document.getElementById('posReturRekapNominal');
    if (rekapNom) rekapNom.textContent = S().rp(totalReturNominal);
    const rekapCnt = document.getElementById('posReturRekapCount');
    if (rekapCnt) rekapCnt.textContent = `${filtered.length}x`;
    const rekapRange = document.getElementById('posReturRekapRange');
    if (rekapRange) {
      rekapRange.textContent = `Rekap dari ${_formatIndoRangeCaption(filtered, posReturStart, posReturEnd, posReturPeriod, (p) => _extractPosReturInfo(p, st.mutasiStok).tglRetur || p.tanggal)}`;
    }
    const hasFilter = Boolean(posReturStart || posReturEnd || posReturPeriod !== 'ALL' || posReturQ.trim());
    const resetBtn = document.getElementById('posReturResetBtn');
    if (resetBtn) resetBtn.classList.toggle('hidden', !hasFilter);
    const clrBtn = document.getElementById('posReturClearBtn');
    if (clrBtn) clrBtn.classList.toggle('hidden', !posReturQ.trim());
    if (syncInputVal) {
      const inpEl = document.getElementById('posReturSearchInp');
      if (inpEl && inpEl.value !== posReturQ) inpEl.value = posReturQ;
    }
  }

  function renderPosReturView(st, subTabHeader) {
    const seeCost = S().canSeeFinancialCost ? S().canSeeFinancialCost() : false;
    const { filtered } = _getFilteredPosReturRows(st);
    const { summaryHtml, rowsHtml, mobileCardsHtml, totalReturNominal } = _renderPosReturSummaryAndRowsHtml(st, filtered);
    const rekapRangeTxt = _formatIndoRangeCaption(filtered, posReturStart, posReturEnd, posReturPeriod, (p) => _extractPosReturInfo(p, st.mutasiStok).tglRetur || p.tanggal);
    const hasActiveReturFilter = Boolean(posReturStart || posReturEnd || posReturPeriod !== 'ALL' || posReturQ.trim());

    return `<div class="space-y-4 ons-view-enter">
      ${subTabHeader}

      <!-- Executive Sub-Hero Banner -->
      <div class="ons-subhero-banner is-retur">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3.5">
            <div class="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 border border-rose-500/20 flex items-center justify-center shrink-0 shadow-sm">
              <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
            </div>
            <div>
              <h2 class="text-lg sm:text-xl font-extrabold" style="color:var(--ons-text-main)">Retur Penjualan &amp; Otorisasi Void</h2>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="window.openPosPickInvoiceForReturnModal()" class="ons-btn ons-btn-danger text-xs px-4 py-2 font-bold rounded-xl shadow-sm">+ Proses Retur Nota</button>
          </div>
        </div>
      </div>

      <!-- 2 Glance Asset Tiles -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div class="ons-glance-tile">
          <span class="text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Total Dana Retur</span>
          <div id="posReturKpiNominal" class="text-2xl font-black font-mono-num mt-2 tracking-tight text-rose-600 dark:text-rose-400">-${S().rp(totalReturNominal)}</div>
        </div>
        <div class="ons-glance-tile">
          <span class="text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Frekuensi Retur Nota</span>
          <div id="posReturKpiCount" class="text-2xl font-black font-mono-num mt-2 tracking-tight text-blue-700 dark:text-sky-400">${filtered.length} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">transaksi</span></div>
        </div>
      </div>

      <div class="ons-card p-4 sm:p-5 space-y-3.5 rounded-2xl shadow-sm">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div class="w-full sm:flex-1 sm:max-w-sm">
            <label class="text-xs font-bold block mb-1" style="color:var(--ons-text-soft)">Cari Data Retur</label>
            <div class="relative">
              <svg class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <input id="posReturSearchInp" class="ons-input text-xs min-h-[40px] pl-9 pr-8 rounded-xl w-full" placeholder="Cari No. Retur, No. Faktur Asal, Pelanggan, Obat..." value="${S().esc(posReturQ)}" oninput="window.setPosReturQ(this.value)"/>
              <button id="posReturClearBtn" type="button" onclick="window.setPosReturQ('', true)" aria-label="Bersihkan pencarian retur" class="${posReturQ.trim() ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-base leading-none px-1 font-bold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">&times;</button>
            </div>
          </div>
          <div class="flex flex-wrap items-end gap-2 w-full lg:w-auto">
            <div class="w-full sm:w-auto">
              <label class="text-xs font-bold block mb-1" style="color:var(--ons-text-soft)">Rentang Tanggal</label>
              <div class="flex items-center gap-1.5 w-full sm:w-auto">
                <input id="posReturDateStart" type="date" value="${S().esc(posReturStart)}" onchange="window.setPosReturDateRange(this.value, document.getElementById('posReturDateEnd')?.value)" class="ons-input text-xs min-h-[40px] flex-1 sm:w-36 font-mono-num rounded-xl"/>
                <span class="text-xs text-slate-400">&ndash;</span>
                <input id="posReturDateEnd" type="date" value="${S().esc(posReturEnd)}" onchange="window.setPosReturDateRange(document.getElementById('posReturDateStart')?.value, this.value)" class="ons-input text-xs min-h-[40px] flex-1 sm:w-36 font-mono-num rounded-xl"/>
              </div>
            </div>
            ${seeCost ? `<button type="button" onclick="window.exportPosHistoryExcel('xlsx', { filterStatus: 'RETUR' })" class="ons-btn ons-btn-emerald text-xs min-h-[40px] px-3.5 rounded-xl font-semibold">Export Excel</button>` : ''}
            <button type="button" onclick="bootLoadState(true)" class="ons-btn ons-btn-ghost text-xs min-h-[40px] px-3.5 rounded-xl border" style="border-color:var(--ons-border-strong)">Segarkan</button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 pt-2.5 border-t" style="border-color:var(--ons-border)">
          ${[
            { id: 'ALL', lbl: 'Semua Waktu' },
            { id: 'TODAY', lbl: 'Hari Ini' },
            { id: '7D', lbl: '7 Hari' },
            { id: '30D', lbl: '30 Hari' }
          ].map((pr) => `<button type="button" onclick="window.setPosReturPeriod('${pr.id}')" class="ons-pos-chip ${!posReturStart && !posReturEnd && posReturPeriod === pr.id ? 'is-active' : ''}">${pr.lbl}</button>`).join('')}
          <button id="posReturResetBtn" type="button" onclick="window.resetPosReturFilters()" class="${hasActiveReturFilter ? '' : 'hidden '}ons-pos-chip text-rose-600 dark:text-rose-400 border-rose-300 dark:border-rose-700">Reset Filter</button>
        </div>

        <div id="posReturSummaryLine">${summaryHtml}</div>

        <div class="ons-pos-hist-desktop-wrap ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
          <table class="ons-table ons-table-sticky-col">
            <thead><tr><th>No.</th><th>Tanggal Retur</th><th>No. Retur</th><th>No. Faktur Asal</th><th>Pelanggan</th><th>Produk</th><th>Nilai Retur</th><th>Aksi</th></tr></thead>
            <tbody id="posReturTableBody">${rowsHtml}</tbody>
          </table>
        </div>
        <div id="posReturMobileBody" class="ons-pos-hist-mobile-wrap">${mobileCardsHtml}</div>
      </div>

      <div class="ons-pos-rekap-foot text-xs rounded-2xl shadow-sm">
        <div id="posReturRekapRange" class="font-extrabold text-sm mb-2.5" style="color:var(--ons-primary)">Rekap dari ${S().esc(rekapRangeTxt)}</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t" style="border-color:var(--ons-border)">
          <div class="ons-pos-hist-rekap-tile">
            <span style="color:var(--ons-text-soft)">Total Retur Penjualan</span>
            <span id="posReturRekapNominal" class="font-mono-num font-extrabold text-sm text-rose-600 dark:text-rose-400">${S().rp(totalReturNominal)}</span>
          </div>
          <div class="ons-pos-hist-rekap-tile">
            <span style="color:var(--ons-text-soft)">Jumlah Transaksi Retur</span>
            <span id="posReturRekapCount" class="font-mono-num font-extrabold text-sm">${filtered.length}x</span>
          </div>
        </div>
      </div>
    </div>`;
  }

  function _getFilteredPosTertolakRows(allLost) {
    const q = posTertolakQ.trim().toLowerCase();
    return (allLost || []).filter((ls) => {
      if (!q) return true;
      return `${ls.nama_obat || ''} ${ls.alasan || ''} ${ls.tanggal || ''} ${ls.cabang_id || ''}`.toLowerCase().includes(q);
    });
  }

  function _renderPosTertolakRowsHtml(allLost, filtered, isAllMode, defBr, canDeleteLost) {
    const totalEstNilai = filtered.reduce((s, ls) => s + (Number(ls.qty || 1) * Number(ls.est_harga || 0)), 0);
    const rowsHtml = filtered.length ? filtered.slice().reverse().map((ls, rIdx) => {
      const origIdx = allLost.indexOf(ls);
      const estVal = Number(ls.qty || 1) * Number(ls.est_harga || 0);
      const rowCab = String((ls && ls.cabang_id) || defBr).trim() || defBr;
      return `<tr>
        <td class="text-xs font-mono-num">${rIdx + 1}</td>
        <td class="text-xs font-mono-num whitespace-nowrap">${S().esc(ls.tanggal || '-')}</td>
        <td class="text-xs font-bold">${isAllMode ? `<span class="badge-bpom bpom-bebas text-[10px] mr-1">${S().esc(rowCab)}</span>` : ''}${S().esc(ls.nama_obat || '-')}</td>
        <td class="text-xs font-mono-num font-bold">${Number(ls.qty || 1)}</td>
        <td class="text-xs font-mono-num">${estVal > 0 ? S().rp(estVal) : '-'}</td>
        <td class="text-xs"><span class="badge-bpom bpom-prekursor">${S().esc(ls.alasan || 'Stok habis')}</span></td>
        <td class="text-xs">
          <div class="flex gap-1.5">
            ${S().canAccessView('faktur') ? `<button type="button" onclick="navigateView('faktur','defecta')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5 rounded-lg border">Ajukan Defecta</button>` : ''}
            ${canDeleteLost ? `<button type="button" onclick="window.deletePosLostSale(${origIdx})" class="ons-btn ons-btn-danger text-xs py-1 px-2.5 rounded-lg">Hapus</button>` : ''}
          </div>
        </td>
      </tr>`;
    }).join('') : `<tr><td colspan="7" class="text-center py-8 text-xs" style="color:var(--ons-text-soft)">${posTertolakQ.trim() ? 'Tidak ada catatan penjualan tertolak yang cocok dengan pencarian.' : 'Belum ada catatan penjualan tertolak.'}</td></tr>`;
    return { rowsHtml, totalEstNilai };
  }

  function _syncPosTertolakDomOnly(syncInputVal) {
    const tbody = document.getElementById('posTertolakTableBody');
    if (!tbody) {
      global.renderActiveView();
      return;
    }
    const st = S().AppState;
    const allLost = _getDashLostSales();
    const isAllMode = Boolean(st && String(st.cabangId || '').trim().toUpperCase() === 'ALL');
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const roleNow = (S() && typeof S().getRole === 'function') ? S().getRole() : ((st && st.user && st.user.role) || '');
    const canDeleteLost = Boolean(
      (S() && typeof S().canSeeFinancialCost === 'function')
        ? S().canSeeFinancialCost()
        : ['Pemilik', 'APJ'].includes(roleNow)
    );
    const filtered = _getFilteredPosTertolakRows(allLost);
    const { rowsHtml, totalEstNilai } = _renderPosTertolakRowsHtml(allLost, filtered, isAllMode, defBr, canDeleteLost);
    tbody.innerHTML = rowsHtml;
    const cntEl = document.getElementById('posTertolakKpiCount');
    if (cntEl) cntEl.innerHTML = `${filtered.length} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">kejadian</span>`;
    const estEl = document.getElementById('posTertolakKpiEst');
    if (estEl) estEl.textContent = totalEstNilai > 0 ? S().rp(totalEstNilai) : 'Rp 0';
    const clrBtn = document.getElementById('posTertolakClearBtn');
    if (clrBtn) clrBtn.classList.toggle('hidden', !posTertolakQ.trim());
    if (syncInputVal) {
      const inpEl = document.getElementById('posTertolakSearch');
      if (inpEl && inpEl.value !== posTertolakQ) inpEl.value = posTertolakQ;
    }
  }

  function renderPosTertolakView(st, subTabHeader) {
    const allLost = _getDashLostSales();
    const isAllMode = Boolean(st && String(st.cabangId || '').trim().toUpperCase() === 'ALL');
    const branchOpts = isAllMode ? _getActiveNonAllBranchesPos(st) : [];
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const roleNow = (S() && typeof S().getRole === 'function') ? S().getRole() : ((st && st.user && st.user.role) || '');
    const canDeleteLost = Boolean(
      (S() && typeof S().canSeeFinancialCost === 'function')
        ? S().canSeeFinancialCost()
        : ['Pemilik', 'APJ'].includes(roleNow)
    );
    const filtered = _getFilteredPosTertolakRows(allLost);
    const { rowsHtml, totalEstNilai } = _renderPosTertolakRowsHtml(allLost, filtered, isAllMode, defBr, canDeleteLost);

    return `<div class="space-y-4 ons-view-enter">
      ${subTabHeader}

      <!-- Executive Sub-Hero Banner -->
      <div class="ons-subhero-banner is-tertolak">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3.5">
            <div class="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 border border-amber-500/20 flex items-center justify-center shrink-0 shadow-sm">
              <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 10 4 4m0-4-4 4"/></svg>
            </div>
            <div>
              <h2 class="text-lg sm:text-xl font-extrabold" style="color:var(--ons-text-main)">Penjualan Tertolak (Lost Sales)</h2>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            ${S().canAccessView('faktur') ? `<button type="button" onclick="navigateView('faktur','defecta')" class="ons-btn ons-btn-primary text-xs px-4 py-2 font-bold rounded-xl shadow-sm">Buka Buku Defecta</button>` : ''}
          </div>
        </div>
      </div>

      <!-- 2 Glance Asset Tiles -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div class="ons-glance-tile">
          <span class="text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Total Permintaan Tertolak</span>
          <div id="posTertolakKpiCount" class="text-2xl font-black font-mono-num mt-2 tracking-tight text-amber-600">${filtered.length} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">kejadian</span></div>
        </div>
        <div class="ons-glance-tile">
          <span class="text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Estimasi Peluang Omzet Hilang</span>
          <div id="posTertolakKpiEst" class="text-2xl font-black font-mono-num mt-2 tracking-tight text-rose-600">${totalEstNilai > 0 ? S().rp(totalEstNilai) : 'Rp 0'}</div>
        </div>
      </div>

      <div class="ons-card p-4 sm:p-5 space-y-4 rounded-2xl shadow-sm">
        <div class="p-4 rounded-2xl border space-y-2.5" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
          <div class="text-xs font-extrabold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 5v14M5 12h14"/></svg> <span>Form Cepat Catat Penjualan Tertolak</span>
          </div>
          ${isAllMode ? `<div class="mb-2.5">
            <label class="text-xs font-bold block mb-1">Cabang Target *</label>
            <select id="posTertolakCabang" class="ons-select w-full text-xs min-h-[40px] rounded-xl">
              <option value="">-- Pilih Cabang Target --</option>
              ${branchOpts.map((b) => `<option value="${S().esc(b)}">${S().esc(b)}</option>`).join('')}
            </select>
          </div>` : ''}
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div class="sm:col-span-4">
              <label class="text-xs font-bold block mb-1">Nama Obat / Produk yg Dicari *</label>
              <input id="posTertolakNama" class="ons-input text-xs min-h-[40px] rounded-xl" placeholder="Cth: Salbutamol Nebules 2.5mg"/>
            </div>
            <div class="sm:col-span-2">
              <label class="text-xs font-bold block mb-1">Qty Diminta</label>
              <input id="posTertolakQty" type="number" min="1" value="1" class="ons-input text-xs min-h-[40px] font-mono-num rounded-xl"/>
            </div>
            <div class="sm:col-span-2">
              <label class="text-xs font-bold block mb-1">Est. Harga (Rp)</label>
              <input id="posTertolakHarga" type="number" min="0" value="0" class="ons-input text-xs min-h-[40px] font-mono-num rounded-xl" placeholder="Opsional"/>
            </div>
            <div class="sm:col-span-2">
              <label class="text-xs font-bold block mb-1">Alasan Tertolak</label>
              <select id="posTertolakAlasan" class="ons-select w-full text-xs min-h-[40px] rounded-xl">
                <option value="Stok habis sementara">Stok habis sementara</option>
                <option value="Produk belum ada di katalog">Belum ada di katalog</option>
                <option value="Harga tidak sesuai">Harga tidak sesuai</option>
                <option value="Resep kadaluarsa / butuh konfirmasi">Konfirmasi resep</option>
              </select>
            </div>
            <div class="sm:col-span-2">
              <button type="button" onclick="window.submitPosLostSaleInline()" class="ons-btn ons-btn-primary w-full min-h-[40px] text-xs font-bold rounded-xl shadow-sm">+ Catat Tertolak</button>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="relative w-full sm:max-w-xs">
            <svg class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input id="posTertolakSearch" class="ons-input text-xs min-h-[40px] pl-9 pr-8 w-full rounded-xl" placeholder="Cari produk tertolak atau alasan..." value="${S().esc(posTertolakQ)}" oninput="window.setPosTertolakQ(this.value)"/>
            <button id="posTertolakClearBtn" type="button" onclick="window.setPosTertolakQ('', true)" aria-label="Bersihkan pencarian tertolak" class="${posTertolakQ.trim() ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-base leading-none px-1 font-bold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">&times;</button>
          </div>
          <span class="text-xs" style="color:var(--ons-text-soft)">Terhubung langsung dengan metrik Penjualan Tertolak di Dashboard &amp; Defecta.</span>
        </div>

        <div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
          <table class="ons-table ons-table-sticky-col">
            <thead><tr><th>No.</th><th>Tanggal</th><th>Nama Produk</th><th>Qty</th><th>Est. Nilai Hilang</th><th>Alasan</th><th>Aksi</th></tr></thead>
            <tbody id="posTertolakTableBody">${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    </div>`;
  }

  function renderPosCartPanelHtml(st, cart, member, totals, isBelowHppCart, estHppCart, seeCost) {
    const posCfg = S().getStoreSettings ? S().getStoreSettings() : {};
    const canManageDokter = _canManageDokterPos();
    const masterSales = (typeof global.getOnsSalesStaffList === 'function' ? global.getOnsSalesStaffList() : [])
      .map((x) => x && x.nama_sales)
      .filter(Boolean);
    const staffOpts = Array.from(new Set(
      [(st.user && st.user.nama_lengkap) || 'Kasir']
        .concat(masterSales)
        .concat((st.staffDirectory || st.daftarUser || st.pegawai || []).filter((u) => String(u.status_aktif || 'AKTIF').toUpperCase() === 'AKTIF').map((u) => u.nama_lengkap || u.nama || '').filter(Boolean))
    ));
    const dokterList = st.masterDokter || [];

    return `<div class="space-y-3">
      <!-- Panel Kanan 1: Rincian Sub-total, Diskon, Biaya & Tombol Bayar/Tunda -->
      <div class="ons-pos-fee-panel ons-pos-ticket space-y-2.5 text-xs rounded-2xl shadow-sm p-4">
        <div class="w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl bg-slate-900 text-white border border-slate-700">
          <span class="text-xs font-extrabold uppercase tracking-wider text-sky-200">TOTAL TAGIHAN</span>
          <span id="posRightTotalDisplay" class="font-mono-num text-xl sm:text-2xl font-black text-white">${S().rp(totals.grandTotal)}</span>
        </div>

        <div class="ons-pos-fee-row">
          <span class="font-semibold" style="color:var(--ons-text-soft)">Sub-total</span>
          <input id="posRightSubTotalInp" readonly class="ons-input font-mono-num text-right text-xs h-8 py-1 font-bold rounded-xl" style="background:var(--ons-bg-subtle)" value="${totals.subtotal}"/>
        </div>

        ${posCfg.pos_show_diskon_faktur !== false ? `<div class="ons-pos-fee-row">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="font-semibold whitespace-nowrap">Diskon</span>
            <div class="ons-pos-disc-toggle rounded-lg overflow-hidden border shrink-0">
              <button type="button" onclick="window.setCartDiscMode('PCT')" class="${cart.diskon_mode === 'PCT' ? 'is-active' : ''}">%</button>
              <button type="button" onclick="window.setCartDiscMode('RP')" class="${cart.diskon_mode !== 'PCT' ? 'is-active' : ''}">Rp</button>
            </div>
          </div>
          <div class="relative w-full">
            <input id="posRightDiscInp" type="number" min="0" max="${cart.diskon_mode === 'PCT' ? 100 : totals.subAfterItemDisc}" value="${cart.diskon_input || 0}" oninput="window.onPosFeeChange('diskon_input', this.value)" class="ons-input font-mono-num text-right text-xs h-8 py-1 pr-8 rounded-xl w-full"/>
            <span class="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold pointer-events-none select-none" style="color:var(--ons-text-soft)">${cart.diskon_mode === 'PCT' ? '%' : 'Rp'}</span>
          </div>
        </div>` : ''}

        ${(cart.items.length && posCfg.pos_show_voucher !== false && posCfg.pos_show_diskon_faktur !== false) ? `<div class="flex flex-wrap gap-1 justify-end">
          <button type="button" onclick="window.applyPosDiscPreset('PCT', 0)" class="ons-quick-denom text-xs py-0.5 px-2 rounded-lg">Reset</button>
          <button type="button" onclick="window.applyPosDiscPreset('PCT', 5)" class="ons-quick-denom text-xs py-0.5 px-2 rounded-lg font-bold text-emerald-600 bg-emerald-500/10">Member 5%</button>
          <button type="button" onclick="window.applyPosDiscPreset('PCT', 10)" class="ons-quick-denom text-xs py-0.5 px-2 rounded-lg font-bold text-indigo-600 bg-indigo-500/10">Lansia 10%</button>
          <button type="button" onclick="window.applyPosDiscPreset('RP', 5000)" class="ons-quick-denom text-xs py-0.5 px-2 rounded-lg font-bold text-amber-600 bg-amber-500/10">-5rb</button>
          <button type="button" onclick="window.applyPosDiscPreset('RP', 10000)" class="ons-quick-denom text-xs py-0.5 px-2 rounded-lg font-bold text-rose-600 bg-rose-500/10">-10rb</button>
        </div>` : ''}

        ${totals.itemDiscTotal > 0 ? `<div class="flex justify-between text-xs text-emerald-600 font-semibold p-2 rounded-xl bg-emerald-500/5">
          <span>Promo Near-ED Item</span>
          <span class="font-mono-num">-${S().rp(totals.itemDiscTotal)}</span>
        </div>` : ''}

        ${posCfg.pos_show_tuslah !== false ? `<div class="ons-pos-fee-row">
          <span class="font-semibold" style="color:var(--ons-text-soft)">Biaya Servis</span>
          <input id="posBiayaServisInp" type="number" min="0" value="${Number(cart.biaya_servis || 0)}" oninput="window.onPosFeeChange('biaya_servis', this.value)" class="ons-input font-mono-num text-right text-xs h-8 py-1 rounded-xl"/>
        </div>` : ''}
        ${posCfg.pos_show_embalase !== false ? `<div class="ons-pos-fee-row">
          <span class="font-semibold" style="color:var(--ons-text-soft)">Biaya Embalase</span>
          <input id="posBiayaEmbalaseInp" type="number" min="0" value="${Number(cart.biaya_embalase || 0)}" oninput="window.onPosFeeChange('biaya_embalase', this.value)" class="ons-input font-mono-num text-right text-xs h-8 py-1 rounded-xl"/>
        </div>` : ''}
        ${posCfg.pos_show_ongkir !== false ? `<div class="ons-pos-fee-row">
          <span class="font-semibold" style="color:var(--ons-text-soft)">Ongkos Kirim</span>
          <input id="posOngkosKirimInp" type="number" min="0" value="${Number(cart.ongkos_kirim || 0)}" oninput="window.onPosFeeChange('ongkos_kirim', this.value)" class="ons-input font-mono-num text-right text-xs h-8 py-1 rounded-xl"/>
        </div>` : ''}
        ${posCfg.pos_show_biaya_lain !== false ? `<div class="ons-pos-fee-row">
          <span class="font-semibold" style="color:var(--ons-text-soft)">Biaya Lainnya</span>
          <input id="posBiayaLainnyaInp" type="number" min="0" value="${Number(cart.biaya_lainnya || 0)}" oninput="window.onPosFeeChange('biaya_lainnya', this.value)" class="ons-input font-mono-num text-right text-xs h-8 py-1 rounded-xl"/>
        </div>` : ''}

        <div id="posPembulatanRow" class="ons-pos-fee-row font-semibold ${totals.pembulatan === 0 ? 'hidden' : ''}" style="color:#0050CA;">
          <span class="flex items-center gap-1.5">
            <span>Pembulatan Kasir</span>
            <span class="text-xs px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200 font-normal">Auto</span>
          </span>
          <span id="posPembulatanVal" class="font-mono-num text-right text-xs font-bold">${totals.pembulatan > 0 ? '+' : ''}${S().rp(totals.pembulatan)}</span>
        </div>

        ${seeCost && cart.items.length ? (() => {
          const prevNetRev = _calcPosCartProductNetRev(cart, totals);
          const prevLaba = prevNetRev - estHppCart;
          return `<div class="flex justify-between text-xs font-mono-num pt-1.5 border-t" style="border-color:var(--ons-border);color:var(--ons-text-soft)">
          <span>Est. Laba Kotor (HPP ${S().rp(estHppCart)})</span>
          <span id="posRightLabaSpan" class="${prevLaba >= 0 ? 'text-emerald-600 font-bold' : 'text-red-600 font-bold'}">${S().rp(prevLaba)}</span>
        </div>`;
        })() : ''}

        <!-- CTA Utama: Bayar & Tunda -->
        <div class="grid grid-cols-2 gap-2 pt-2">
          <button id="posBayarPrimaryBtn" type="button" onclick="window.posQuickCheckoutShortcut('TUNAI')" class="ons-btn ons-btn-primary min-h-[42px] py-2.5 text-xs font-extrabold shadow-sm justify-center rounded-xl">
            <span>Bayar</span>
            <span class="ons-kbd-desktop px-1.5 py-0.5 rounded text-[10px] bg-white/20 font-mono-num">F2</span>
          </button>
          <button id="posTundaPrimaryBtn" type="button" onclick="window.openHoldCartModal()" class="ons-btn ons-btn-ghost min-h-[42px] py-2.5 text-xs font-bold border justify-center rounded-xl" style="border-color:var(--ons-border-strong)" title="Tahan transaksi sementara (F4)">
            <span>Tunda</span>
            <span class="ons-kbd-desktop px-1.5 py-0.5 rounded text-[10px] bg-slate-200 dark:bg-slate-700 font-mono-num">F4</span>
          </button>
        </div>

        <!-- Pilihan Metode Bayar Cepat -->
        <div class="ons-pos-pay-methods pt-1">
          <button type="button" onclick="window.posQuickCheckoutShortcut('TUNAI')" class="ons-pos-chip text-xs font-semibold justify-center py-1.5 h-9 rounded-xl">Tunai</button>
          <button type="button" onclick="window.posQuickCheckoutShortcut('QRIS')" class="ons-pos-chip text-xs font-semibold justify-center py-1.5 h-9 rounded-xl" title="Shortcut [F8]">QRIS BI</button>
          <button type="button" onclick="window.posQuickCheckoutShortcut('TRANSFER')" class="ons-pos-chip text-xs font-semibold justify-center py-1.5 h-9 rounded-xl">Transfer</button>
          ${posCfg.allow_split_payment !== false ? `<button type="button" onclick="window.posQuickCheckoutShortcut('SPLIT')" class="ons-pos-chip text-xs font-semibold justify-center py-1.5 h-9 rounded-xl">Split</button>` : ''}
          ${posCfg.pos_show_piutang !== false ? `<button type="button" onclick="window.posQuickCheckoutShortcut('PIUTANG')" class="ons-pos-chip text-xs font-semibold justify-center py-1.5 h-9 text-amber-700 dark:text-amber-300 rounded-xl">Tempo</button>` : ''}
        </div>
      </div>

      <!-- Panel Kanan 2: Pelanggan [+] & Dokter [+] -->
      <div class="ons-pos-fee-panel ons-pos-ticket space-y-2.5 text-xs rounded-2xl shadow-sm p-4">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="font-bold">Pelanggan</span>
            <span class="ons-kbd-desktop px-1.5 py-0.5 rounded text-[10px] font-mono-num bg-blue-600 text-white font-bold">F7</span>
          </div>
          <div class="flex items-center gap-1 flex-1 min-w-[140px]">
            <select aria-label="Pilih Pelanggan" onchange="window.onPosMemberChange(this.value)" class="ons-select text-xs h-8 py-1 flex-1 rounded-xl">
              <option value="UMUM" ${cart.id_member === 'UMUM' ? 'selected' : ''}>Pasien Umum</option>
              ${st.members.map((m) => `<option value="${S().esc(m.id_member)}" ${cart.id_member === m.id_member ? 'selected' : ''}>${S().esc(m.nama_pasien)}</option>`).join('')}
            </select>
            ${posCfg.pos_show_add_pelanggan !== false ? `<button type="button" aria-label="Tambah Pelanggan Baru" onclick="window.openPosQuickAddCustomerModal()" class="ons-btn ons-btn-ghost ons-btn-icon w-10 h-10 min-h-[40px] p-0 text-sm font-extrabold rounded-xl border shrink-0" style="border-color:var(--ons-border-strong)" title="Tambah Pelanggan Baru">+</button>` : ''}
          </div>
        </div>
        ${posCfg.pos_show_add_dokter !== false ? `<div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="font-bold">Dokter</span>
            ${canManageDokter ? `<span class="ons-kbd-desktop px-1.5 py-0.5 rounded text-[10px] font-mono-num bg-blue-600 text-white font-bold">F6</span>` : ''}
          </div>
          <div class="flex items-center gap-1 flex-1 min-w-[140px]">
            <select aria-label="Pilih Dokter" onchange="window.onPosDoctorChange(this.value)" class="ons-select text-xs h-8 py-1 flex-1 rounded-xl">
              <option value="" ${!cart.dokter_nama ? 'selected' : ''}>Tanpa Dokter / OTC</option>
              ${dokterList.map((d) => {
                const nm = d.nama_dokter || d.nama || '';
                return `<option value="${S().esc(nm)}" ${cart.dokter_nama === nm ? 'selected' : ''}>${S().esc(nm)}${d.spesialisasi ? ` (${S().esc(d.spesialisasi)})` : ''}</option>`;
              }).join('')}
              ${cart.dokter_nama && !dokterList.some((d) => (d.nama_dokter || d.nama) === cart.dokter_nama) ? `<option value="${S().esc(cart.dokter_nama)}" selected>${S().esc(cart.dokter_nama)}</option>` : ''}
            </select>
            ${canManageDokter ? `<button type="button" aria-label="Tambah Dokter Resep" onclick="window.openPosQuickAddDoctorModal()" class="ons-btn ons-btn-ghost ons-btn-icon w-10 h-10 min-h-[40px] p-0 text-sm font-extrabold rounded-xl border shrink-0" style="border-color:var(--ons-border-strong)" title="Input / Tambah Dokter Resep">+</button>` : ''}
          </div>
        </div>` : ''}
      </div>

      <!-- Panel Kanan 3: Sales, Kanal Penjualan, Kode Eksternal, Catatan -->
      <div class="ons-pos-fee-panel space-y-2 text-xs rounded-2xl shadow-sm p-4">
        ${posCfg.pos_show_sales !== false ? `<div class="ons-pos-fee-row">
          <span class="font-semibold">Sales/Pelayan</span>
          <select aria-label="Sales atau Pelayan" onchange="window.onPosCartMetaChange('sales_nama', this.value)" class="ons-select w-full text-xs h-8 py-1 rounded-xl">
            <option value="">Pilih Sales</option>
            ${staffOpts.map((nm) => `<option value="${S().esc(nm)}" ${(cart.sales_nama || '') === nm ? 'selected' : ''}>${S().esc(nm)}</option>`).join('')}
          </select>
        </div>` : ''}
        ${posCfg.pos_show_kanal_jual !== false ? `<div class="ons-pos-fee-row">
          <span class="font-semibold">Kanal Penjualan</span>
          <select aria-label="Kanal Penjualan" onchange="window.onPosCartMetaChange('channel', this.value)" class="ons-select w-full text-xs h-8 py-1 rounded-xl">
            ${['Toko Fisik / Langsung', 'Resep Dokter', 'Pasien Rutin', 'Lainnya'].map((ch) => {
              const activeCh = (!cart.channel || cart.channel === 'Offline' || cart.channel === 'Toko Fisik') ? 'Toko Fisik / Langsung' : cart.channel;
              return `<option value="${ch}" ${activeCh === ch ? 'selected' : ''}>${ch}</option>`;
            }).join('')}
          </select>
        </div>` : ''}
        <div class="ons-pos-fee-row">
          <span class="font-semibold">Kode Eksternal</span>
          <input class="ons-input text-xs h-8 py-1 font-mono-num rounded-xl" placeholder="No. Resep / Ojol" value="${S().esc(cart.kode_eksternal || '')}" oninput="window.onPosCartMetaChange('kode_eksternal', this.value)"/>
        </div>
        <div class="ons-pos-fee-row">
          <span class="font-semibold">Catatan</span>
          <input class="ons-input text-xs h-8 py-1 rounded-xl" placeholder="Catatan kasir..." value="${S().esc(cart.catatan || '')}" oninput="window.onPosCartMetaChange('catatan', this.value)"/>
        </div>
      </div>
    </div>`;
  }

  function renderPosView() {
    const st = S().AppState;
    const canPosTab = (tab) => (!S().canAccessSubTab || S().canAccessSubTab('pos', tab));
    const allowedPosTabs = ['kasir', 'riwayat', 'retur', 'tertolak', 'tutup-shift'].filter(canPosTab);
    posSubTab = (st.subTabs && st.subTabs.pos) || posSubTab || 'kasir';
    if (posSubTab === 'online') posSubTab = 'kasir';
    if (!canPosTab(posSubTab)) {
      if (!allowedPosTabs.length) {
        return `<div class="ons-card p-6 text-center space-y-2 text-xs">
          <div class="font-bold text-sm text-amber-700 dark:text-amber-300">Akses Modul POS Dibatasi</div>
          <p style="color:var(--ons-text-soft)">Peran akun Anda belum memiliki izin untuk membuka sub-menu Kasir POS ini.</p>
        </div>`;
      }
      posSubTab = allowedPosTabs[0];
    }
    if (st.subTabs) st.subTabs.pos = posSubTab;
    if (typeof global.posRestoreCarts === 'function') global.posRestoreCarts(st._forcePosCartRestore ? { force: true } : undefined);
    const cart = getPosActiveCart();
    if (!cart.diskon_mode) cart.diskon_mode = 'RP';
    if (cart.diskon_input === undefined) cart.diskon_input = Number(cart.diskon_global || 0);
    if (!cart.channel || cart.channel === 'Offline') cart.channel = 'Toko Fisik / Langsung';
    const member = st.members.find((m) => m.id_member === cart.id_member);
    const cdss = S().checkCartCdss(cart);
    const fGol = st.posFilterGol || '';
    const prof = S().getStoreProfile ? S().getStoreProfile() : {};
    const cfg = S().getStoreSettings ? S().getStoreSettings() : {};
    const isPkpPos = typeof S().resolveEffectiveStatusPkp === 'function'
      ? (S().resolveEffectiveStatusPkp(prof, cfg) === 'PKP')
      : (() => {
          const pkpRawPos = String(prof.status_pkp || '').trim().toUpperCase();
          return pkpRawPos.indexOf('PKP') === 0 && pkpRawPos.indexOf('NON') !== 0
            ? true
            : (!pkpRawPos && Boolean(cfg && cfg.pembukuan_pkp));
        })();
    const branchLabel = (S().getBranchLabel && S().getBranchLabel(st.cabangId || 'ONS-01')) || (st.cabangId || 'Gudang Utama');
    const todayYmd = S().witaYmd ? S().witaYmd() : toLocalYmd_(new Date());

    const branchSalesPos = (st.penjualan || []).filter((p) => p && sameCabang_(p, st.cabangId));
    const returCountPos = branchSalesPos.filter((p) => _extractPosReturInfo(p, st.mutasiStok).hasReturHistory).length;
    const lostCountPos = _getDashLostSales().length;
    const subTabHeader = `
      <div class="ons-dash-tab-nav ons-view-enter" role="tablist" aria-label="Sub-Menu Penjualan">
        <div class="flex flex-wrap items-center gap-1.5">
          ${canPosTab('kasir') ? `
          <button type="button" onclick="window.setPosSubTab('kasir')" class="ons-dash-tab-btn ${posSubTab === 'kasir' ? 'is-active' : ''}">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h8M6 12h12M6 16h6"/></svg>
            <span>Kasir POS (FEFO)</span>
            ${cart.items.length ? `<span class="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${posSubTab === 'kasir' ? 'bg-white/25 text-white' : 'bg-blue-600/15 text-blue-600'}">${cart.items.length}</span>` : ''}
          </button>` : ''}
          ${canPosTab('riwayat') ? `
          <button type="button" onclick="window.setPosSubTab('riwayat')" class="ons-dash-tab-btn ${posSubTab === 'riwayat' ? 'is-active' : ''}">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
            <span>Daftar Penjualan</span>
            <span class="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${posSubTab === 'riwayat' ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'} font-mono-num">${branchSalesPos.length}</span>
          </button>` : ''}
          ${canPosTab('retur') ? `
          <button type="button" onclick="window.setPosSubTab('retur')" class="ons-dash-tab-btn ${posSubTab === 'retur' ? 'is-active' : ''}">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
            <span>Retur Penjualan</span>
            ${returCountPos > 0 ? `<span class="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${posSubTab === 'retur' ? 'bg-white/25 text-white' : 'bg-red-500/15 text-red-600 dark:text-red-300'} font-mono-num">${returCountPos}</span>` : ''}
          </button>` : ''}
          ${canPosTab('tertolak') ? `
          <button type="button" onclick="window.setPosSubTab('tertolak')" class="ons-dash-tab-btn ${posSubTab === 'tertolak' ? 'is-active' : ''}">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 10 4 4m0-4-4 4"/></svg>
            <span>Penjualan Tertolak</span>
            ${lostCountPos > 0 ? `<span class="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${posSubTab === 'tertolak' ? 'bg-white/25 text-white' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'} font-mono-num">${lostCountPos}</span>` : ''}
          </button>` : ''}
          ${canPosTab('tutup-shift') ? `
          <button type="button" onclick="window.setPosSubTab('tutup-shift')" class="ons-dash-tab-btn ${posSubTab === 'tutup-shift' ? 'is-active' : ''}">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            <span>Tutup Shift Kasir</span>
            ${_getActiveBranchShift(st) ? `<span class="ml-1 inline-block w-2 h-2 rounded-full ${posSubTab === 'tutup-shift' ? 'bg-emerald-300' : 'bg-emerald-500'}"></span>` : ''}
          </button>` : ''}
        </div>
        <div class="hidden md:flex items-center gap-2 text-xs shrink-0" style="color:var(--ons-text-soft)">
          <button type="button" onclick="window.togglePosBeepSetting()" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5 rounded-xl border flex items-center gap-1.5 shadow-2xs font-semibold" title="Klik untuk mengaktifkan / menonaktifkan suara bip & getar kasir" aria-label="${posBeepEnabled ? 'Matikan suara kasir' : 'Aktifkan suara kasir'}">
            ${posBeepEnabled
              ? '<svg class="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>'
              : '<svg class="w-3.5 h-3.5 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'}
            <span class="hidden md:inline">${posBeepEnabled ? 'Suara Kasir' : 'Senyap'}</span>
          </button>
          <button type="button" onclick="window.showShortcutCheatSheet && window.showShortcutCheatSheet()" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5 rounded-xl border flex items-center gap-1.5 shadow-2xs font-semibold" title="Lihat Pintasan Tombol POS & Kasir [?]" aria-label="Lihat pintasan keyboard POS">
            <svg class="w-3.5 h-3.5 shrink-0 text-slate-600 dark:text-slate-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/></svg>
            <span class="hidden md:inline">Pintasan [?]</span>
          </button>
          <span class="hidden xl:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>${S().esc(branchLabel)} &bull; Kasir Aktif</span>
          </span>
        </div>
      </div>`;

    if (posSubTab === 'riwayat') {
      return renderPosHistoryView(st, subTabHeader);
    }
    if (posSubTab === 'retur') {
      return renderPosReturView(st, subTabHeader);
    }
    if (posSubTab === 'tertolak') {
      return renderPosTertolakView(st, subTabHeader);
    }
    if (posSubTab === 'tutup-shift' && global.ONSViewsClinicalFinanceAdmin && typeof global.ONSViewsClinicalFinanceAdmin.renderTutupShiftView === 'function') {
      return global.ONSViewsClinicalFinanceAdmin.renderTutupShiftView({ embeddedInPos: true, subTabHeader });
    }

    const hasSearchQuery = Boolean(String(st.posSearchQ || '').trim());
    const catalog = hasSearchQuery ? getFilteredPosCatalog() : [];
    const posObatMap = new Map((st.masterObat || []).map((o) => [o.id_obat, o]));
    const totals = computePosCartTotals(cart);
    const grandTotal = totals.grandTotal;
    const seeCost = S().canSeeFinancialCost ? S().canSeeFinancialCost() : false;
    const canOverridePrice = _canOverridePosPricePos();
    const cfgPosCart = S().getStoreSettings ? S().getStoreSettings() : {};
    const cegahRugiCart = cfgPosCart.cegah_penjualan_rugi !== false;
    const estHppCart = _estimateCartFefoHpp(cart);
    const netRevCart = _calcPosCartProductNetRev(cart, totals);
    const isBelowHppCart = cegahRugiCart && estHppCart > 0 && netRevCart < estHppCart;
    const offQueue = API().getOfflineQueue();
    const dailyStats = buildPosDailySummaryStats(st.penjualan, seeCost);
    const crossSell = pickSmartCrossSellCandidate(cart, st.masterObat);

    return `<div class="space-y-3.5 ons-view-enter">
      ${subTabHeader}

      <!-- Shift & Multi-Cart Antrean Bar -->
      <div class="ons-pos-bar px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs rounded-2xl shadow-sm">
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
          ${(() => {
            const activeShiftPos = _getActiveBranchShift(st);
            return activeShiftPos ? `
            <div class="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300">
              <span class="ons-pos-live-dot"></span>
              <span class="font-extrabold uppercase tracking-wide text-[10px]">SHIFT AKTIF</span>
              <span class="font-mono-num font-extrabold">${S().esc(activeShiftPos.id_shift)}</span>
              <span class="hidden sm:inline opacity-75 font-mono-num">&bull; ${dailyStats.countToday} trx (${S().rp(dailyStats.omzetToday)})</span>
            </div>
          ` : `
            <button type="button" onclick="window.openBukaShiftModal()" class="ons-btn ons-btn-primary text-xs py-1.5 px-3 rounded-xl shadow-sm">+ Buka Shift Kasir</button>
          `;
          })()}
          <span class="hidden sm:inline mx-1 opacity-25">|</span>
          ${st.carts.map((c, idx) => {
            const tabTot = (c.items || []).reduce((s, it) => {
              const g = Math.max(0, Number(it.harga_jual || 0) * Number(it.qty || 0));
              const d = Math.min(g, Math.max(0, Number(it.diskon_item || 0)));
              return s + Math.max(0, g - d);
            }, 0);
            return `<div class="inline-flex items-center rounded-xl overflow-hidden border transition-all" style="border-color:${idx === st.activeCartIdx ? '#0066FE' : 'var(--ons-border)'}">
              <button type="button" onclick="window.switchPosCart(${idx})" class="ons-btn rounded-none border-0 text-xs py-1.5 px-3 ${idx === st.activeCartIdx ? 'ons-btn-primary font-bold shadow-sm' : 'ons-btn-ghost'}">
                <span>${S().esc(c.label)}</span>
                <span class="font-mono-num opacity-90 text-xs">(${c.items.length})${tabTot > 0 ? ` &bull; ${S().rp(tabTot)}` : ''}</span>
              </button>
              ${st.carts.length > 1 ? `<button type="button" onclick="window.closePosCartTab(${idx})" title="Tutup antrean" aria-label="Tutup antrean ${S().esc(c.label)}" class="ons-btn-icon w-9 h-9 inline-flex items-center justify-center hover:bg-red-500/20 text-red-500 font-bold shrink-0"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>` : ''}
            </div>`;
          }).join('')}
          <button type="button" onclick="window.openHoldCartModal()" class="ons-btn ons-btn-ghost text-xs py-1.5 px-3 rounded-xl border" style="border-color:var(--ons-border-strong)" title="Tahan transaksi pelanggan saat ini">+ Hold Antrean</button>
          <button type="button" onclick="window.openDaftarAntreanTertahanModal()" class="ons-btn ${st.carts.length > 1 ? 'ons-btn-primary font-bold shadow-sm' : 'ons-btn-ghost'} text-xs py-1.5 px-3 rounded-xl inline-flex items-center gap-1.5" title="Lihat semua antrean pelanggan tertahan"><svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg><span>Antrean (${st.carts.length})</span></button>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          ${offQueue.length ? `<button type="button" onclick="window.syncPosOfflineNow()" class="ons-btn ons-btn-amber text-xs py-1 px-2.5 rounded-xl font-bold">Sinkron ${offQueue.length}</button><button type="button" onclick="window.openOfflineQueueModal()" class="ons-btn ons-btn-ghost text-xs py-1 px-2 rounded-xl font-semibold ${offQueue.some((q) => q.sync_error) ? 'text-red-600' : ''}" title="Lihat antrean offline">${offQueue.some((q) => q.sync_error) ? 'Ada nota ditolak' : 'Lihat'}</button>` : ''}
          ${(() => {
            const isFocus = typeof document !== 'undefined' && document.body && document.body.classList && typeof document.body.classList.contains === 'function' && document.body.classList.contains('ons-pos-focus-mode');
            return `<button type="button" onclick="window.togglePosFocusMode()" class="ons-btn ${isFocus ? 'ons-btn-primary font-bold shadow-sm' : 'ons-btn-ghost'} text-xs py-1.5 px-3 rounded-xl font-semibold hidden md:inline-flex items-center gap-1.5" title="Sembunyikan sidebar sementara agar layar kasir lebih lega">${isFocus ? '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg><span>Keluar Fokus</span>' : '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg><span>Mode Fokus</span>'}</button>`;
          })()}
          <div class="ons-dd-wrap inline-block">
            <button type="button" onclick="window.toggleOnsDropdown(this, event)" class="ons-btn ${S().ThermalPrinter && S().ThermalPrinter.characteristic ? 'ons-btn-emerald font-bold' : 'ons-btn-ghost'} text-xs py-1.5 px-3 rounded-xl font-semibold border inline-flex items-center gap-1.5" style="border-color:var(--ons-border-strong)" title="Laci Kas, Printer Bluetooth &amp; Shift">
              <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
              <span>Kas &amp; Printer${S().ThermalPrinter && S().ThermalPrinter.characteristic ? ' (BT Aktif)' : ''} &#9662;</span>
            </button>
            <div class="ons-dd-items hidden">
              <div class="ons-float-hdr">Operasional Laci &amp; Perangkat</div>
              <button type="button" onclick="window.openKasMasukModal()" class="ons-float-item"><svg class="w-3.5 h-3.5 shrink-0 text-emerald-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span>Kas Masuk Laci</span></button>
              <button type="button" onclick="window.openKasKeluarModal()" class="ons-float-item"><svg class="w-3.5 h-3.5 shrink-0 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="5" y1="12" x2="19" y2="12"/></svg><span>Kas Keluar Laci</span></button>
              <button type="button" onclick="window.handlePosPrinterBtClick()" class="ons-float-item"><svg class="w-3.5 h-3.5 shrink-0 text-sky-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg><span>${S().ThermalPrinter && S().ThermalPrinter.characteristic ? 'Printer BT Terhubung (Uji/Ganti)' : 'Hubungkan Printer Thermal BT'}</span></button>
              ${(S().canAccessSubTab && S().canAccessSubTab('pos', 'tutup-shift')) ? `<div class="ons-float-sep"></div><button type="button" onclick="navigateView('pos','tutup-shift')" class="ons-float-item"><svg class="w-3.5 h-3.5 shrink-0 text-rose-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg><span>Tutup Shift &amp; Rekap Kas</span></button>` : ''}
            </div>
          </div>
        </div>
      </div>

      <!-- Hero Search & Total Bar (Apotek Digital Style) -->
      <div class="ons-pos-hero-strip p-3.5 sm:p-4 rounded-2xl shadow-sm">
        <div class="ons-pos-dropdown w-full lg:flex-1 lg:min-w-[260px]">
          <div class="ons-pos-search-pill rounded-xl">
            <svg class="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input id="posSearchInput" placeholder="${(global.innerWidth || 1024) < 640 ? 'Cari obat / barcode…' : '[F1] Cari nama obat, kode, zat aktif, atau scan barcode...'}" value="${S().esc(st.posSearchQ)}" oninput="window.onPosSearch(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();window.posAddFirstMatch();}"/>
            <button id="posSearchClearBtn" type="button" aria-label="Bersihkan pencarian" onclick="window.clearPosSearchInput()" class="${String(st.posSearchQ || '').trim() ? '' : 'hidden'} px-2 py-0.5 rounded text-sm font-bold text-red-500 hover:bg-red-500/10" title="Bersihkan pencarian">&times;</button>
            <button type="button" aria-label="Scan Barcode Kamera" onclick="window.startPosCameraScan()" class="ons-btn ons-btn-primary text-xs py-1.5 px-3 rounded-lg font-bold shadow-sm shrink-0 inline-flex items-center gap-1.5" title="Scan Barcode Kamera">
              <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/></svg>
              <span class="hidden sm:inline">Scan</span>
            </button>
          </div>
          <div id="posSearchDropdown" class="ons-pos-search-menu ${String(st.posSearchQ || '').trim() ? '' : 'hidden'}">${String(st.posSearchQ || '').trim() ? renderPosSearchDropdownHtml(catalog) : ''}</div>
        </div>
        <div class="flex flex-wrap items-center gap-2.5 w-full lg:w-auto lg:ml-auto">
          <div class="grid grid-cols-3 sm:flex items-center gap-1.5 w-full sm:w-auto">
            ${((S().getStoreSettings && S().getStoreSettings().pos_show_resep) !== false) ? `<button type="button" onclick="window.openRacikanModalFromPos && window.openRacikanModalFromPos()" class="ons-pos-bar-tool font-bold rounded-xl justify-center text-center inline-flex items-center gap-1 whitespace-nowrap" title="Resep Dokter &amp; Obat Racikan (F9)"><svg class="w-3.5 h-3.5 shrink-0 text-blue-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg><span>Racikan</span></button>` : ''}
            <button type="button" onclick="window._callGroupAction ? window._callGroupAction('clinical','openDosageCalculatorModal',[]) : (window.openDosageCalculatorModal && window.openDosageCalculatorModal())" class="ons-pos-bar-tool font-bold rounded-xl justify-center text-center inline-flex items-center gap-1 whitespace-nowrap" title="Kalkulator Dosis &amp; Aturan Pakai"><svg class="w-3.5 h-3.5 shrink-0 text-teal-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="10" y2="10"/><line x1="14" y1="10" x2="16" y2="10"/><line x1="8" y1="14" x2="10" y2="14"/><line x1="14" y1="14" x2="16" y2="14"/></svg><span class="sm:hidden">Dosis</span><span class="hidden sm:inline">Hitung Dosis</span></button>
            <button type="button" onclick="window.openClearPosCartModal()" class="ons-pos-bar-tool font-bold rounded-xl text-red-600 dark:text-red-400 justify-center text-center inline-flex items-center gap-1 whitespace-nowrap" title="Kosongkan Keranjang"><svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg><span>Bersihkan</span></button>
          </div>
          <div class="inline-flex items-center justify-between sm:justify-end gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold w-full sm:w-auto" style="background:var(--ons-bg-subtle);border-color:var(--ons-border);color:var(--ons-text-soft)">
            <span>Total:</span>
            <span id="posHeroTotalDisplay" aria-live="polite" aria-atomic="true" class="font-mono-num font-extrabold text-sm text-slate-900 dark:text-white">${S().rp(grandTotal)}</span>
          </div>
        </div>
      </div>

      <!-- Area Kerja Kasir 12 Kolom (Ramping: Pencarian Fokus -> Konfirmasi Satuan & Diskon -> Keranjang) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <!-- Kiri (8 Kolom): Keranjang Transaksi Modern -->
        <div class="lg:col-span-8 space-y-4">
          ${member ? `<div class="p-3.5 rounded-2xl border text-sm flex flex-wrap items-center justify-between gap-2 shadow-sm" style="background:var(--ons-primary-tint);border-color:var(--ons-primary);">
            <div class="min-w-0 flex-1"><b>Pasien:</b> ${S().esc(member.nama_pasien)} &bull; <b>Alergi:</b> <span class="text-red-600 font-bold">${S().esc(member.alergi_list || 'Tidak Ada')}</span> &bull; <b>Kondisi:</b> ${S().esc(member.penyakit_kronis || '-')}</div>
            <div class="flex items-center gap-2 shrink-0">
              <button type="button" onclick="window._callGroupAction ? window._callGroupAction('clinical','openMemberProfileDrawer',['${S().escJs(member.id_member)}']) : (window.openMemberProfileDrawer && window.openMemberProfileDrawer('${S().escJs(member.id_member)}'))" class="ons-btn ons-btn-ghost text-xs py-1.5 px-3 rounded-lg font-bold">Lihat Profil</button>
            </div>
          </div>` : ''}

          ${cdss.alerts.length ? `<div class="space-y-2">
            ${cdss.alerts.map((al) => `<div class="p-3.5 rounded-2xl text-xs font-semibold border shadow-sm ${al.level === 'DANGER' ? 'bg-red-500/15 border-red-500 text-red-700 dark:text-red-300' : 'bg-amber-500/15 border-amber-500 text-amber-800 dark:text-amber-300'}">${S().esc(al.msg)}</div>`).join('')}
          </div>` : ''}

          <div id="posAntiRugiBannerSlot" class="${isBelowHppCart ? '' : 'hidden'}">${_buildPosAntiRugiBannerHtml(isBelowHppCart, netRevCart, estHppCart, seeCost)}</div>

          <!-- Tabel Daftar Keranjang Modern & Rapi -->
          <div class="ons-card p-4 sm:p-5 space-y-3.5 rounded-2xl shadow-sm">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b" style="border-color:var(--ons-border)">
              <div class="flex items-center gap-2.5">
                <div class="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"/></svg>
                </div>
                <div>
                  <h3 class="font-extrabold text-sm sm:text-base" style="color:var(--ons-text-main)">Keranjang Transaksi Kasir</h3>
                  <div class="text-xs" style="color:var(--ons-text-soft)">${(() => {
                    const totalQtyItems = (cart.items || []).reduce((acc, row) => acc + Math.max(1, Number((row && row.qty) || 1)), 0);
                    return cart.items.length ? `${cart.items.length} jenis produk &bull; Total ${totalQtyItems} item` : 'Cari obat di kolom pencarian untuk memilih satuan &amp; diskon';
                  })()}</div>
                </div>
              </div>
              ${cart.items.length ? `<span class="badge-bpom bpom-terbatas font-mono-num text-xs">${S().esc(cart.tier_harga || 'UMUM')}</span>` : ''}
            </div>
            ${cart.items.length ? `<div class="ons-table-wrap overflow-x-auto rounded-xl border min-h-[240px]" style="border-color:var(--ons-border)">
              <table class="ons-table ons-table-sticky-col ons-pos-cart-table">
                <thead>
                  <tr>
                    <th>Produk &amp; Signa</th>
                    <th>Qty</th>
                    <th>Satuan</th>
                    <th class="text-right">Harga</th>
                    <th class="text-right">Sub Total</th>
                  </tr>
                </thead>
                <tbody>
                  ${cart.items.map((it, idx) => {
                    const ob = it.id_obat ? (posObatMap ? posObatMap.get(it.id_obat) : st.masterObat.find((o) => o.id_obat === it.id_obat)) : null;
                    const nearEdDaysPos = Math.max(1, Number((S().getStoreSettings && S().getStoreSettings().min_ed_jual_bulan) || 3)) * 30;
                    const nearIt = S().getNearEdBatchInfo ? S().getNearEdBatchInfo(it.id_obat, nearEdDaysPos) : { hasNearEd: false };
                    const grossLine = Math.max(0, Number(it.harga_jual || 0) * Number(it.qty || 1));
                    const discLine = Math.min(grossLine, Math.max(0, Number(it.diskon_item || 0)));
                    const netLine = Math.max(0, grossLine - discLine);
                    const hppLine = Number((ob && ob.hpp_avg) || 0) * Number(it.qty || 1) * Math.max(1, Number(it.faktor_konversi || 1));
                    const itemBelowHpp = hppLine > 0 && netLine < hppLine;
                    return `<tr class="hover:bg-blue-500/5 transition-colors">
                      <td class="align-top min-w-[140px]">
                        <div class="font-bold text-sm leading-snug" style="color:var(--ons-text-main)"><span class="font-mono-num mr-1" style="color:var(--ons-text-soft)">${idx + 1}.</span>${S().esc(it.nama_dagang)}</div>
                        ${it.racikan_nama ? `<div class="mt-1"><span class="px-2 py-0.5 rounded-md text-xs font-bold bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700 inline-flex items-center gap-1">Racikan: ${S().esc(it.racikan_nama)}</span></div>` : ''}
                        <div class="flex flex-wrap items-center gap-1.5 mt-1.5">
                          <select aria-label="Aturan Pakai" onchange="window.posSetAturanPakai(${idx}, this.value);renderActiveView();" class="ons-select w-auto text-xs py-1 px-2 max-w-[140px] rounded-xl" style="height:auto;min-height:34px;">
                            ${['', '3 x 1 Sesudah Makan', '3 x 1 Sebelum Makan', '2 x 1 Sesudah Makan', '1 x 1 Malam Hari', '1 x 1 Pagi Hari', 'Oles Tipis 2x Sehari (Obat Luar)'].map((opt) => `<option value="${S().esc(opt)}" ${(it.aturan_pakai || '') === opt ? 'selected' : ''}>${opt || 'Signa...'}</option>`).join('')}
                          </select>
                          <button type="button" onclick="window.openCartEtiketModal(${idx})" class="ons-pos-signa-chip text-xs px-2.5 py-1">Etiket</button>
                          ${nearIt.hasNearEd ? `<button type="button" onclick="window.applyNearEdDiscountToItem(${idx})" class="ons-pos-signa-chip text-xs px-2.5 py-1 text-amber-700 border-amber-400">Promo ED -${nearIt.suggestedDiscPct}%</button>` : ''}
                          ${itemBelowHpp ? `<span class="text-xs text-red-600 font-bold">${seeCost ? 'Di bawah HPP' : 'Butuh PIN APJ'}</span>` : ''}
                        </div>
                      </td>
                      <td class="align-top">
                        <div class="ons-pos-stepper rounded-xl overflow-hidden border">
                          <button type="button" onclick="window.posStepQty(${idx}, -1)" title="Kurangi qty" aria-label="Kurangi qty">&minus;</button>
                          <input type="number" min="1" step="1" aria-label="Jumlah qty" value="${it.qty}" onchange="window.posUpdateQty(${idx}, this.value)"/>
                          <button type="button" onclick="window.posStepQty(${idx}, 1)" title="Tambah qty" aria-label="Tambah qty">+</button>
                        </div>
                      </td>
                      <td class="align-top min-w-[115px]">
                        <select aria-label="Satuan Jual" onchange="window.posChangeUnit(${idx}, this.value)" class="ons-select w-full text-xs font-bold py-1.5 px-2 bg-blue-50/70 dark:bg-slate-800 border-blue-300 dark:border-blue-700 text-blue-900 dark:text-blue-100 shadow-sm cursor-pointer rounded-xl" style="height:auto;min-height:36px;max-width:140px;white-space:nowrap;" title="Ubah satuan jual">
                          ${(it.unitOptions || []).map((u) => `<option value="${S().esc(u.label)}" ${u.label === it.satuan ? 'selected' : ''}>${S().esc(u.label)}${Number(u.harga || 0) > 0 ? ' • ' + S().esc(S().rp(u.harga)) : ''}</option>`).join('')}
                        </select>
                        ${Number(it.faktor_konversi || 1) > 1 ? `<div class="text-xs text-blue-600 dark:text-blue-400 font-semibold mt-1.5 leading-tight font-mono-num whitespace-nowrap">1 ${S().esc(it.satuan)} = ${it.faktor_konversi} ${ob ? S().esc(ob.satuan_1 || ob.satuan_dasar || 'unit') : 'unit'}</div>` : ''}
                      </td>
                      <td class="text-right font-mono-num align-top space-y-1 whitespace-nowrap">
                        <div class="text-sm font-semibold flex items-center justify-end gap-1" style="color:var(--ons-text-main)">
                          ${canOverridePrice
                            ? `<button type="button" onclick="window.openPosEditItemModal(${idx})" class="hover:text-blue-600 underline font-mono-num font-bold" style="text-decoration-style:dotted;text-underline-offset:2px" title="Ubah harga jual, satuan, atau diskon item">${S().rp(it.harga_jual)}</button>`
                            : `<span title="Ubah harga jual dikunci untuk non-admin">${S().rp(it.harga_jual)}</span>`}
                        </div>
                        ${it.harga_manual ? `<div class="text-xs font-bold text-amber-600 dark:text-amber-400">Harga Kustom</div>` : ''}
                        <button type="button" onclick="window.openPosEditItemModal(${idx})" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold border transition whitespace-nowrap ${discLine > 0 ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' : 'text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-blue-400 hover:text-blue-600'}" title="${canOverridePrice ? 'Atur harga jual, diskon &amp; satuan item' : 'Atur diskon &amp; satuan item'}">
                          ${discLine > 0 ? `-${S().rp(discLine)}` : (canOverridePrice ? 'Ubah / Diskon' : '+ Diskon')}
                        </button>
                      </td>
                      <td class="text-right align-top whitespace-nowrap">
                        <div class="flex items-center justify-end gap-1.5">
                          <span class="font-mono-num font-extrabold text-sm text-blue-600 dark:text-sky-400">${S().rp(netLine)}</span>
                          <button type="button" onclick="window.posRemoveItem(${idx})" class="ons-btn ons-btn-danger ons-btn-icon w-9 h-9 p-0 inline-flex items-center justify-center rounded-lg shrink-0" title="Hapus item" aria-label="Hapus item ${S().esc(it.nama_dagang || '')}"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                        </div>
                      </td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>` : `<div class="rounded-2xl border border-dashed py-12 px-5 text-center text-sm" style="border-color:var(--ons-border-strong);background:var(--ons-bg-subtle);color:var(--ons-text-soft)">
              <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-500/10 text-blue-600 mb-3.5 shadow-sm">
                <svg class="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"/></svg>
              </div>
              <div class="font-extrabold text-base sm:text-lg mb-1.5" style="color:var(--ons-text-main)">Keranjang Transaksi Kosong</div>
              <div class="text-xs sm:text-sm max-w-md mx-auto mb-5 leading-relaxed">Ketik nama obat atau barcode di kolom pencarian<span class="ons-kbd-desktop"> (<span class="ons-shortcut-kbd">F1</span>)</span>, lalu konfirmasi <b>satuan, jumlah, dan diskon</b> pada pop-up item.</div>
              <div class="flex flex-wrap items-center justify-center gap-2.5">
                <button type="button" onclick="document.getElementById('posSearchInput')?.focus()" class="ons-btn ons-btn-primary text-xs sm:text-sm py-2 px-4 rounded-xl shadow-sm">Cari Obat Sekarang <span class="ons-kbd-desktop opacity-85">(F1)</span></button>
                <button type="button" onclick="window.startPosCameraScan()" class="ons-btn ons-btn-ghost text-xs sm:text-sm py-2 px-4 rounded-xl">Scan Barcode</button>
              </div>
            </div>`}

            ${crossSell ? `<div class="p-3.5 rounded-2xl border text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2 shadow-sm" style="border-color:var(--ons-border);background:rgba(16,185,129,0.06)">
              <div class="min-w-0">
                <span class="font-bold text-emerald-700 dark:text-emerald-300">Saran Pendamping Apoteker:</span>
                <b>${S().esc(crossSell.nama_dagang)}</b> &bull; <span class="font-mono-num">${S().rp(crossSell.harga_umum)}/${S().esc(crossSell.satuan_dasar)}</span>
              </div>
              <button type="button" onclick="window.posSelectProduct('${S().escJs(crossSell.id_obat)}')" class="ons-btn ons-btn-emerald text-xs py-1.5 px-3.5 shrink-0 rounded-xl font-bold shadow-sm">+ Pilih &amp; Atur</button>
            </div>` : ''}
          </div>
        </div>

        <!-- Kanan (4 Kolom): Panel Biaya, Bayar/Tunda, Pelanggan/Dokter, Kanal -->
        <div class="lg:col-span-4">
          ${renderPosCartPanelHtml(st, cart, member, totals, isBelowHppCart, estHppCart, seeCost)}
        </div>
      </div>

      <!-- Bottom Action & Status Strip -->
      <div class="ons-pos-bottom-bar rounded-2xl p-3 shadow-sm">
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" onclick="window.openCartEtiketModal(0)" class="ons-pos-bar-tool font-semibold rounded-xl inline-flex items-center gap-1.5" title="Cetak Etiket Obat Putih/Biru"><svg class="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-sky-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg><span>Cetak Etiket</span></button>
          <button type="button" onclick="window.openCopyResepFromPosModal()" class="ons-pos-bar-tool font-semibold rounded-xl inline-flex items-center gap-1.5" title="Salinan Resep p.c.c"><svg class="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg><span>Copy Resep</span></button>
          <button type="button" onclick="window.openKasMasukModal()" class="ons-pos-bar-tool font-semibold rounded-xl inline-flex items-center gap-1" title="Catat Kas Masuk Laci (Modal Tambahan / Tukar Receh)"><svg class="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span>Kas Masuk</span></button>
          <button type="button" onclick="window.openKasKeluarModal()" class="ons-pos-bar-tool font-semibold rounded-xl inline-flex items-center gap-1" title="Catat Kas Keluar Laci (Petty Cash Operasional / Beli Plastik)"><svg class="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="5" y1="12" x2="19" y2="12"/></svg><span>Kas Keluar</span></button>
          ${canPosTab('riwayat') ? `<button type="button" onclick="window.setPosSubTab('riwayat')" class="ons-pos-bar-tool font-semibold rounded-xl inline-flex items-center gap-1.5" title="Daftar Penjualan &amp; Draft"><svg class="w-3.5 h-3.5 shrink-0 text-slate-600 dark:text-slate-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg><span>Riwayat Penjualan</span></button>` : ''}
          ${canPosTab('tertolak') ? `<button type="button" onclick="window.setPosSubTab('tertolak')" class="ons-pos-bar-tool font-semibold rounded-xl text-amber-700 dark:text-amber-300 inline-flex items-center gap-1.5" title="Catat Penjualan Tertolak / Lost Sales"><svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg><span>Obat Kosong</span></button>` : ''}
        </div>
        <div class="flex flex-wrap items-center gap-2 ml-auto pt-1 sm:pt-0">
          ${seeCost ? `<label class="flex items-center gap-1.5 text-xs font-semibold" style="color:var(--ons-text-soft)">
            <span>Tgl. Transaksi:</span>
            <input type="date" value="${S().esc(cart.tgl_transaksi || todayYmd)}" onchange="window.onPosCartMetaChange('tgl_transaksi', this.value)" class="ons-input text-xs font-mono-num py-1 px-2.5 h-8 w-36 rounded-xl"/>
          </label>` : ''}
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold select-none" style="background:transparent;border:1px dashed var(--ons-border-strong);color:var(--ons-text-soft)" title="Status Pajak Apotek"><span class="w-1.5 h-1.5 rounded-full ${isPkpPos ? 'bg-emerald-500' : 'bg-slate-400'}"></span>${isPkpPos ? 'PKP' : 'Non-PKP'}</span>
          <span class="px-3 py-1 rounded-xl font-bold text-xs border select-none" style="background:var(--ons-bg-subtle);border-color:var(--ons-border);color:var(--ons-text-main)">${S().esc(branchLabel)}</span>
        </div>
      </div>
      <!-- Mobile Floating Quick-Checkout Dock (Hanya tampil saat ada item di keranjang agar tidak menutupi empty state) -->
      <aside aria-label="Ringkasan Cepat Kasir Mobile" class="ons-pos-mobile-checkout-dock ${cart.items.length ? '' : 'hidden'} lg:hidden fixed z-30 inset-x-2 p-2.5 rounded-2xl flex items-center justify-between gap-2 shadow-2xl bg-slate-900 text-white border border-slate-700" style="bottom: calc(4.1rem + env(safe-area-inset-bottom, 0px) + 0.5rem)">
        <div class="min-w-0 flex-1 pl-1">
          <div id="posMobileDockMeta" class="text-xs uppercase tracking-wider font-extrabold text-blue-300 truncate">${cart.items.length ? `${cart.items.length} ITEM &bull; ${totals.pembulatan !== 0 ? 'PEMBULATAN AKTIF' : 'FEFO'}` : 'KASIR CEPAT FEFO'}</div>
          <div id="posMobileDockTotal" class="text-base font-black text-white font-mono-num leading-tight truncate">${S().rp(grandTotal)}</div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          ${cart.items.length
            ? `<button type="button" onclick="window.openHoldCartModal()" class="ons-btn px-2.5 py-1.5 text-xs font-bold rounded-xl border border-white/20 text-white bg-white/10 hover:bg-white/20" title="Tunda Transaksi">Tunda</button>
               <button type="button" onclick="window.posQuickCheckoutShortcut('TUNAI')" class="ons-btn px-3.5 py-1.5 text-xs font-black rounded-xl text-white bg-blue-600 shadow-lg flex items-center gap-1">
                 <span>Bayar</span>
                 <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
               </button>`
            : `<button type="button" onclick="document.getElementById('posSearchInput')?.focus();window.scrollTo({top:0,behavior:'smooth'});" class="ons-btn px-3 py-1.5 text-xs font-bold rounded-xl border border-white/20 text-white bg-white/10 hover:bg-white/20">Cari Obat</button>
               <button type="button" onclick="window.posQuickCheckoutShortcut('TUNAI')" class="ons-btn px-3.5 py-1.5 text-xs font-black rounded-xl text-white bg-blue-600 shadow-lg">Bayar</button>`}
        </div>
      </aside>
    </div>`;
  }
  global.toggleDashAuditCheck = async (itemId, isChecked) => {
    if (_isPreviewReadOnlyPos()) {
      if (typeof global.renderActiveView === 'function') global.renderActiveView();
      return false;
    }
    const roleAudit = S().getRole ? S().getRole() : ((S().AppState.user && S().AppState.user.role) || 'Kasir');
    const canToggle = roleAudit === 'Pemilik' || roleAudit === 'APJ' || Boolean(S().canAccessSubTab && S().canAccessSubTab('settings', 'audit'));
    if (!canToggle) {
      global.toast('Anda tidak memiliki izin memperbarui checklist audit CDOB.', 'warn');
      global.renderActiveView();
      return false;
    }
    const cur = S().getAuditSystem();
    let prevAudit = null;
    try { prevAudit = JSON.parse(JSON.stringify(cur)); } catch (_) { prevAudit = Object.assign({}, cur); }
    const nextItems = (cur.items || []).map((it) => it.id === itemId ? Object.assign({}, it, { checked: !!isChecked }) : it);
    const nextSys = S().setAuditSystem(Object.assign({}, cur, { items: nextItems }));
    global.renderActiveView();
    try {
      const res = await API().callApi('audit.saveChecklist', Object.assign({}, nextSys, { sync_staff_accounts: false }), { isWrite: true });
      if (res && res.audit_system) S().setAuditSystem(res.audit_system);
      global.toast('Checklist audit CDOB diperbarui.', 'ok');
      return true;
    } catch (e) {
      S().setAuditSystem(prevAudit);
      global.renderActiveView();
      global.toast(e.message || 'Gagal menyimpan checklist audit.', 'err');
      return false;
    }
  };

  global.setPosSubTab = (t) => {
    let next = (t && t !== 'online') ? t : 'kasir';
    if (S().canAccessSubTab && !S().canAccessSubTab('pos', next)) {
      const allowed = ['kasir', 'riwayat', 'retur', 'tertolak', 'tutup-shift'].find((tab) => S().canAccessSubTab('pos', tab));
      if (!allowed) {
        if (typeof global.toast === 'function') global.toast('Anda tidak memiliki izin untuk mengakses sub-menu POS tersebut.', 'warn');
        return;
      }
      if (t && next !== allowed && typeof global.toast === 'function') {
        global.toast('Akses ke sub-menu POS tersebut dibatasi oleh hak akses.', 'warn');
      }
      next = allowed;
    }
    posSubTab = next;
    if (S().AppState.subTabs) S().AppState.subTabs.pos = posSubTab;
    global.renderActiveView();
    if (typeof global.syncNavHighlight === 'function') global.syncNavHighlight();
  };
  global.setPosHistQ = (v, syncInputVal) => { posHistQ = v || ''; _syncPosHistoryDomOnly(Boolean(syncInputVal)); };
  global.setPosHistFilter = (v) => {
    posHistFilter = String(v || 'SEMUA').toUpperCase();
    global.renderActiveView();
  };
  global.setPosHistMethod = (m) => { posHistMethod = m || 'SEMUA'; global.renderActiveView(); };
  global.setPosHistPeriod = (p) => { posHistPeriod = p || 'ALL'; posHistStart = ''; posHistEnd = ''; global.renderActiveView(); };
  global.setPosHistDateRange = (s, e) => {
    posHistStart = String(s || '').trim();
    posHistEnd = String(e || '').trim();
    if (posHistStart && posHistEnd && posHistStart > posHistEnd) {
      const tmp = posHistStart;
      posHistStart = posHistEnd;
      posHistEnd = tmp;
    }
    global.renderActiveView();
  };
  global.resetPosHistFilters = () => {
    posHistQ = '';
    posHistFilter = 'SEMUA';
    posHistMethod = 'SEMUA';
    posHistPeriod = 'ALL';
    posHistStart = '';
    posHistEnd = '';
    global.renderActiveView();
  };
  global.togglePosRekapFoot = () => { posRekapExpanded = !posRekapExpanded; global.renderActiveView(); };
  global.togglePosCatalogPanel = () => { posCatalogExpanded = !posCatalogExpanded; global.renderActiveView(); };
  global.setPosReturQ = (v, syncInputVal) => { posReturQ = v || ''; _syncPosReturDomOnly(Boolean(syncInputVal)); };
  global.setPosReturPeriod = (p) => { posReturPeriod = p || 'ALL'; posReturStart = ''; posReturEnd = ''; global.renderActiveView(); };
  global.setPosReturDateRange = (s, e) => {
    posReturStart = String(s || '').trim();
    posReturEnd = String(e || '').trim();
    if (posReturStart && posReturEnd && posReturStart > posReturEnd) {
      const tmp = posReturStart;
      posReturStart = posReturEnd;
      posReturEnd = tmp;
    }
    global.renderActiveView();
  };
  global.resetPosReturFilters = () => {
    posReturQ = '';
    posReturPeriod = 'ALL';
    posReturStart = '';
    posReturEnd = '';
    global.renderActiveView();
  };
  global.setPosTertolakQ = (v, syncInputVal) => { posTertolakQ = v || ''; _syncPosTertolakDomOnly(Boolean(syncInputVal)); };

  global.submitPosLostSaleInline = (targetCabang) => {
    if (_isPreviewReadOnlyPos()) return false;
    const st = S() && S().AppState;
    const nama = ((document.getElementById('posTertolakNama') || {}).value || '').trim();
    const qty = Math.max(1, Number((document.getElementById('posTertolakQty') || {}).value || 1));
    const estHarga = Math.max(0, Number((document.getElementById('posTertolakHarga') || {}).value || 0));
    const alasan = ((document.getElementById('posTertolakAlasan') || {}).value || 'Stok habis sementara').trim();
    if (!nama) {
      global.toast('Tulis nama produk yang ditanyakan pasien.', 'warn');
      return false;
    }
    const resolved = _resolveLostSaleTargetBranch(st, targetCabang, 'posTertolakCabang');
    if (!resolved.ok) {
      global.toast('Mode Semua Cabang (ALL): pilih cabang target terlebih dahulu sebelum mencatat penjualan tertolak.', 'warn');
      return false;
    }
    const arr = _getDashLostSales();
    const lsItem = { tanggal: toLocalYmd_(new Date()), nama_obat: nama, qty, est_harga: estHarga, alasan, cabang_id: resolved.cabangId };
    arr.push(lsItem);
    _saveDashLostSales(arr, 100);
    if (typeof global.onsSyncSharedList === 'function') global.onsSyncSharedList('lost_sales', lsItem, 'append', { cabang_id: resolved.cabangId });
    global.toast('Penjualan tertolak berhasil dicatat!', 'ok');
    global.renderActiveView();
    return true;
  };

  global.deletePosLostSale = async (idx) => {
    if (_isPreviewReadOnlyPos()) return false;
    const st = S() && S().AppState;
    const role = (S() && typeof S().getRole === 'function') ? S().getRole() : ((st && st.user && st.user.role) || '');
    const canDelete = Boolean(
      (S() && typeof S().canSeeFinancialCost === 'function')
        ? S().canSeeFinancialCost()
        : ['Pemilik', 'APJ'].includes(role)
    );
    if (!canDelete) {
      if (typeof global.toast === 'function') {
        global.toast('Hanya Pemilik atau APJ yang dapat menghapus catatan penjualan tertolak.', 'warn');
      }
      return false;
    }
    const arr = _getDashLostSales();
    if (idx < 0 || idx >= arr.length) return false;
    const targetItem = arr[idx];
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const isAllMode = Boolean(st && String(st.cabangId || '').trim().toUpperCase() === 'ALL');
    const rawItemCab = String((targetItem && targetItem.cabang_id) || '').trim();
    const targetCab = isAllMode
      ? ((rawItemCab && rawItemCab.toUpperCase() !== 'ALL') ? rawItemCab : defBr)
      : (String((st && st.cabangId) || defBr).trim() || defBr);
    const prevSnapshot = arr.slice();
    const nextArr = arr.slice();
    nextArr.splice(idx, 1);
    const remainingForTargetBranch = isAllMode
      ? nextArr.filter((it) => {
          if (!it || typeof it !== 'object') return false;
          const c = String(it.cabang_id || defBr).trim() || defBr;
          return (c.toUpperCase() === 'ALL' ? defBr : c) === targetCab;
        })
      : nextArr;
    const hadPrevShared = Boolean(st && st.sharedSync && Object.prototype.hasOwnProperty.call(st.sharedSync, 'lost_sales'));
    const prevSharedVal = hadPrevShared && Array.isArray(st.sharedSync.lost_sales) ? st.sharedSync.lost_sales.slice() : undefined;
    _saveDashLostSales(nextArr, 0);
    if (typeof global.renderActiveView === 'function') global.renderActiveView();
    if (typeof global.onsSyncSharedList === 'function') {
      try {
        await global.onsSyncSharedList('lost_sales', remainingForTargetBranch, 'replace', { cabang_id: targetCab, throwOnError: true, toastOnError: true });
      } catch (err) {
        _saveDashLostSales(prevSnapshot, 0);
        if (st && st.sharedSync && typeof st.sharedSync === 'object') {
          if (hadPrevShared && prevSharedVal !== undefined) st.sharedSync.lost_sales = prevSharedVal;
          else if (!hadPrevShared) delete st.sharedSync.lost_sales;
        }
        if (typeof global.renderActiveView === 'function') global.renderActiveView();
        return false;
      }
    }
    global.toast('Catatan penjualan tertolak dihapus.', 'info');
    return true;
  };

  global.quickRecordLostSale = (drugName, targetCabang) => {
    if (_isPreviewReadOnlyPos()) return false;
    const st = S() && S().AppState;
    const clean = String(drugName || '').trim();
    if (!clean) return false;
    const resolved = _resolveLostSaleTargetBranch(st, targetCabang, null);
    if (!resolved.ok) {
      global.toast('Mode Semua Cabang (ALL): pilih cabang spesifik terlebih dahulu sebelum mencatat penjualan tertolak.', 'warn');
      return false;
    }
    const arr = _getDashLostSales();
    const lsItem = {
      tanggal: toLocalYmd_(new Date()),
      nama_obat: clean,
      qty: 1,
      est_harga: 0,
      alasan: 'Pasien menanyakan produk tapi stok apotek kosong',
      cabang_id: resolved.cabangId
    };
    arr.push(lsItem);
    _saveDashLostSales(arr, 100);
    if (typeof global.onsSyncSharedList === 'function') global.onsSyncSharedList('lost_sales', lsItem, 'append', { cabang_id: resolved.cabangId });
    global.toast('Obat kosong "' + clean + '" dicatat ke Penjualan Tertolak & Defecta!', 'ok');
    global.renderActiveView();
    return true;
  };

  const CASH_DRAWER_TX_KEY = 'ons_cash_drawer_tx_v1';
  let _cdtIdSeq = 0;
  function _resolveCashDrawerBranchScope() {
    const st = S() && S().AppState;
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const role = String((st && st.user && st.user.role) || '').trim();
    const userCab = String((st && st.user && st.user.cabang_id) || '').trim();
    const stCab = String((st && st.cabangId) || '').trim();
    if (st && !st._isLocalBackupPreview && role && role !== 'Pemilik' && userCab && userCab.toUpperCase() !== 'ALL') {
      return userCab;
    }
    return stCab || (userCab && userCab.toUpperCase() !== 'ALL' ? userCab : '') || defBr;
  }
  function _getCashDrawerTx() {
    try {
      const st = S() && S().AppState;
      const scopeBr = _resolveCashDrawerBranchScope();
      const isAll = scopeBr.toUpperCase() === 'ALL';
      const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
      if (!isAll) {
        const rawBr = _readPosLsOrPreview(CASH_DRAWER_TX_KEY + '__' + scopeBr);
        if (rawBr !== null) {
          const parsedBr = JSON.parse(rawBr);
          if (Array.isArray(parsedBr)) return parsedBr.filter((tx) => tx && sameCabang_(tx, scopeBr));
        }
        const rawLeg = _readPosLsOrPreview(CASH_DRAWER_TX_KEY);
        if (rawLeg !== null) {
          const parsedLeg = JSON.parse(rawLeg);
          if (Array.isArray(parsedLeg)) return parsedLeg.filter((tx) => tx && sameCabang_(tx, scopeBr));
        }
        if (st && st._isLocalBackupPreview && st.sharedSync && Array.isArray(st.sharedSync.cash_drawer_tx)) {
          return st.sharedSync.cash_drawer_tx.filter((tx) => tx && sameCabang_(tx, scopeBr));
        }
        return [];
      }
      // Pemilik mode 'ALL': merge per-branch LS keys + legacy/all key cleanly while preferring explicit/branch-scoped cabang_id
      const merged = [];
      const seen = new Map();
      const pushTx = (tx, brHint) => {
        if (!tx || typeof tx !== 'object') return;
        const explicitCab = (tx.cabang_id && String(tx.cabang_id).toUpperCase() !== 'ALL')
          ? String(tx.cabang_id).trim()
          : '';
        const hintCab = (brHint && String(brHint).toUpperCase() !== 'ALL')
          ? String(brHint).trim()
          : '';
        const resolvedCab = explicitCab || hintCab || defBr;
        const isStrong = Boolean(explicitCab || hintCab);
        const normalized = (tx.cabang_id === resolvedCab)
          ? tx
          : Object.assign({}, tx, { cabang_id: resolvedCab });
        const key = normalized.id ? String(normalized.id) : JSON.stringify(normalized);
        if (seen.has(key)) {
          const prevMeta = seen.get(key);
          if (!prevMeta.isStrong && isStrong) {
            merged[prevMeta.idx] = normalized;
            prevMeta.isStrong = true;
            prevMeta.cab = resolvedCab;
            return;
          }
          if (!isStrong || prevMeta.cab === resolvedCab) {
            return;
          }
          const branchKey = resolvedCab + '::' + key;
          if (seen.has(branchKey)) return;
          seen.set(branchKey, { idx: merged.length, isStrong, cab: resolvedCab });
          merged.push(normalized);
          return;
        }
        seen.set(key, { idx: merged.length, isStrong, cab: resolvedCab });
        merged.push(normalized);
      };
      if (st && st._isLocalBackupPreview) {
        const prevMap = st._previewBackupStorage;
        if (prevMap && typeof prevMap === 'object') {
          const pfx = CASH_DRAWER_TX_KEY + '__';
          Object.keys(prevMap).forEach((k) => {
            if (k.indexOf(pfx) === 0 && prevMap[k] !== null && prevMap[k] !== undefined) {
              try {
                const arrBr = JSON.parse(String(prevMap[k]));
                const brName = k.slice(pfx.length);
                if (Array.isArray(arrBr)) arrBr.forEach((tx) => pushTx(tx, brName));
              } catch (_) {}
            }
          });
        }
      } else if (typeof localStorage !== 'undefined' && typeof localStorage.length === 'number' && typeof localStorage.key === 'function') {
        const pfx = CASH_DRAWER_TX_KEY + '__';
        const brKeys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && String(k).indexOf(pfx) === 0) brKeys.push(String(k));
        }
        brKeys.forEach((k) => {
          try {
            const rawK = localStorage.getItem(k);
            const arrK = rawK ? JSON.parse(rawK) : [];
            const brName = k.slice(pfx.length);
            if (Array.isArray(arrK)) arrK.forEach((tx) => pushTx(tx, brName));
          } catch (_) {}
        });
      }
      const rawAll = _readPosLsOrPreview(CASH_DRAWER_TX_KEY);
      if (rawAll !== null) {
        const parsedAll = JSON.parse(rawAll);
        if (Array.isArray(parsedAll)) parsedAll.forEach((tx) => pushTx(tx, ''));
      }
      if (st && st._isLocalBackupPreview && !merged.length && st.sharedSync && Array.isArray(st.sharedSync.cash_drawer_tx)) {
        st.sharedSync.cash_drawer_tx.forEach((tx) => pushTx(tx, ''));
      }
      return merged;
    } catch (e) { return []; }
  }
  function _sortCashDrawerTxByTgl(arr) {
    if (!Array.isArray(arr)) return [];
    return arr
      .map((tx, idx) => {
        const rawTgl = tx && (tx.tgl || tx.tanggal || tx.created_at || tx.timestamp);
        const ms = rawTgl ? Date.parse(String(rawTgl)) : 0;
        return { tx, idx, ts: Number.isFinite(ms) ? ms : 0 };
      })
      .sort((a, b) => (a.ts !== b.ts ? a.ts - b.ts : a.idx - b.idx))
      .map((w) => w.tx);
  }
  function _groupAndTrimCashDrawerTxByBranch(arr, defaultBr) {
    const defBr = String(defaultBr || 'ONS-01').trim() || 'ONS-01';
    const byBr = new Map();
    (Array.isArray(arr) ? arr : []).forEach((tx) => {
      if (!tx || typeof tx !== 'object') return;
      const b = String(tx.cabang_id || defBr).trim() || defBr;
      const finalBr = b.toUpperCase() === 'ALL' ? defBr : b;
      const normTx = tx.cabang_id === finalBr ? tx : Object.assign({}, tx, { cabang_id: finalBr });
      if (!byBr.has(finalBr)) byBr.set(finalBr, []);
      byBr.get(finalBr).push(normTx);
    });
    const combinedRaw = [];
    byBr.forEach((arrBr, brKey) => {
      const trimmedBr = _sortCashDrawerTxByTgl(arrBr).slice(-200);
      byBr.set(brKey, trimmedBr);
      trimmedBr.forEach((it) => combinedRaw.push(it));
    });
    return { byBr, combined: _sortCashDrawerTxByTgl(combinedRaw) };
  }
  function _saveCashDrawerTx(list) {
    const st = S() && S().AppState;
    if (st && st._isLocalBackupPreview) return false;
    try {
      const scopeBr = _resolveCashDrawerBranchScope();
      const isAll = scopeBr.toUpperCase() === 'ALL';
      const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
      const role = String((st && st.user && st.user.role) || '').trim();
      const rawArr = Array.isArray(list) ? list : [];
      if (!isAll) {
        const tagged = _sortCashDrawerTxByTgl(rawArr
          .filter((tx) => tx && typeof tx === 'object')
          .map((tx) => {
            const txCab = String(tx.cabang_id || scopeBr).trim() || scopeBr;
            return (tx.cabang_id === txCab && txCab.toUpperCase() !== 'ALL')
              ? tx
              : Object.assign({}, tx, { cabang_id: txCab.toUpperCase() === 'ALL' ? scopeBr : txCab });
          })
          .filter((tx) => sameCabang_(tx, scopeBr)))
          .slice(-200);
        localStorage.setItem(CASH_DRAWER_TX_KEY + '__' + scopeBr, JSON.stringify(tagged));
        if (role && role !== 'Pemilik') {
          localStorage.setItem(CASH_DRAWER_TX_KEY, JSON.stringify(tagged));
        } else {
          let existingOther = [];
          try {
            const rawEx = localStorage.getItem(CASH_DRAWER_TX_KEY);
            const pEx = rawEx ? JSON.parse(rawEx) : [];
            if (Array.isArray(pEx)) {
              existingOther = pEx.filter((x) => x && typeof x === 'object' && x.cabang_id && String(x.cabang_id).trim() !== scopeBr);
            }
          } catch (_) {}
          const groupedSingle = _groupAndTrimCashDrawerTxByBranch(existingOther.concat(tagged), defBr);
          localStorage.setItem(CASH_DRAWER_TX_KEY, JSON.stringify(groupedSingle.combined));
        }
        return true;
      }
      const taggedAll = rawArr
        .filter((tx) => tx && typeof tx === 'object')
        .map((tx) => {
          const c = String(tx.cabang_id || '').trim();
          if (c && c.toUpperCase() !== 'ALL') return tx;
          return Object.assign({}, tx, { cabang_id: defBr });
        });
      const groupedAll = _groupAndTrimCashDrawerTxByBranch(taggedAll, defBr);
      const byBr = groupedAll.byBr;
      localStorage.setItem(CASH_DRAWER_TX_KEY, JSON.stringify(groupedAll.combined));
      if (typeof localStorage !== 'undefined' && typeof localStorage.length === 'number' && typeof localStorage.key === 'function') {
        const pfxSave = CASH_DRAWER_TX_KEY + '__';
        const staleBrKeys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && String(k).indexOf(pfxSave) === 0 && !byBr.has(String(k).slice(pfxSave.length))) {
            staleBrKeys.push(String(k));
          }
        }
        staleBrKeys.forEach((sk) => {
          try { localStorage.removeItem(sk); } catch (_) {}
        });
      }
      byBr.forEach((arrBr, brKey) => {
        localStorage.setItem(CASH_DRAWER_TX_KEY + '__' + brKey, JSON.stringify(arrBr));
      });
      return true;
    } catch (e) {
      return false;
    }
  }
  global._getCashDrawerTx = _getCashDrawerTx;

  global.handlePosPrinterBtClick = async () => {
    const tp = S().ThermalPrinter;
    if (!tp) return;
    try {
      if (tp.characteristic) {
        const devName = tp.deviceName || 'Thermal Printer';
        const ans = typeof window.onsConfirmAction === 'function'
          ? await window.onsConfirmAction({
            tone: 'primary',
            title: `Printer Bluetooth Terhubung (${devName})`,
            message: `Perangkat <b>${S().esc(devName)}</b> sudah aktif.<br/>Pilih <b>Cetak Tes Struk</b> untuk menguji cetak, atau <b>Hubungkan Ulang</b> untuk mengganti printer.`,
            plainText: `Printer Bluetooth (${devName}) sudah aktif & terhubung. Klik Ya untuk cetak tes struk.`,
            confirmText: 'Cetak Tes Struk',
            cancelText: 'Hubungkan Ulang'
          })
          : false;
        if (ans) {
          const dummyTpl = `[C][B]${(S().getStoreProfile && S().getStoreProfile().nama_usaha) || 'APOTEK ONS FARMA'}[/B]\n[C]Tes Koneksi Bluetooth Printer OK!\n[C]Status: TERHUBUNG & SIAP POS\n[LR]Tanggal||${_witaFormatDateId(new Date())}\n[C]================================\n[C]Terima kasih\n[CUT]`;
          const bytes = global.StrukEngine ? global.StrukEngine.buildEscPosBytes(dummyTpl, {}, 58) : new TextEncoder().encode('TEST BT PRINTER OK\n\n\n');
          await tp.printRawBytes(bytes);
        } else {
          await tp.connect();
        }
      } else {
        await tp.connect();
      }
    } catch (e) {
      if (typeof global.toast === 'function') {
        global.toast('Gagal terhubung atau mencetak ke printer Bluetooth: ' + ((e && e.message) || e || 'Perangkat terputus'), 'err');
      }
    } finally {
      if (typeof global.renderActiveView === 'function') global.renderActiveView();
    }
  };

  global.openKasMasukModal = () => {
    S().openModal(`<div class="p-6 space-y-4 text-xs">
      <div class="flex items-center justify-between border-b pb-2.5" style="border-color:var(--ons-border)">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          </div>
          <div>
            <h3 class="font-extrabold text-sm text-slate-900 dark:text-white">Catat Kas Masuk Laci (Cash In)</h3>
          </div>
        </div>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl font-bold text-slate-400 hover:text-slate-600">&times;</button>
      </div>
      <div class="space-y-3">
        <div>
          <label class="font-bold block mb-1">Nominal Kas Masuk (Rp) *</label>
          <input id="kasMasukNominal" type="number" min="1000" step="1000" class="ons-input text-base font-bold font-mono-num text-emerald-600" placeholder="Cth: 100000" autofocus/>
          <div class="flex flex-wrap gap-1.5 mt-2">
            ${[20000, 50000, 100000, 200000, 500000].map(n => `<button type="button" onclick="document.getElementById('kasMasukNominal').value=${n}" class="ons-quick-denom text-[10px] py-1 px-2.5 font-mono-num font-bold">${S().rp(n)}</button>`).join('')}
          </div>
        </div>
        <div>
          <label class="font-bold block mb-1">Keterangan / Sumber Dana *</label>
          <input id="kasMasukKet" class="ons-input text-xs" placeholder="Cth: Tambah uang receh kembalian / Modal awal shift"/>
        </div>
      </div>
      <div class="flex justify-end gap-2 pt-2.5 border-t" style="border-color:var(--ons-border)">
        <button type="button" onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Batal</button>
        <button type="button" onclick="window.submitKasDrawerTx('IN')" class="ons-btn ons-btn-emerald text-xs font-bold px-4">+ Simpan Kas Masuk</button>
      </div>
    </div>`, '460px');
  };

  global.openKasKeluarModal = () => {
    S().openModal(`<div class="p-6 space-y-4 text-xs">
      <div class="flex items-center justify-between border-b pb-2.5" style="border-color:var(--ons-border)">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
          </div>
          <div>
            <h3 class="font-extrabold text-sm text-slate-900 dark:text-white">Catat Kas Keluar Laci (Petty Cash Out)</h3>
          </div>
        </div>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl font-bold text-slate-400 hover:text-slate-600">&times;</button>
      </div>
      <div class="space-y-3">
        <div>
          <label class="font-bold block mb-1">Nominal Pengeluaran (Rp) *</label>
          <input id="kasKeluarNominal" type="number" min="500" step="500" class="ons-input text-base font-bold font-mono-num text-rose-600" placeholder="Cth: 15000" autofocus/>
          <div class="flex flex-wrap gap-1.5 mt-2">
            ${[5000, 10000, 15000, 20000, 50000].map(n => `<button type="button" onclick="document.getElementById('kasKeluarNominal').value=${n}" class="ons-quick-denom text-[10px] py-1 px-2.5 font-mono-num font-bold">${S().rp(n)}</button>`).join('')}
          </div>
        </div>
        <div>
          <label class="font-bold block mb-1">Keperluan / Keterangan Pengeluaran *</label>
          <input id="kasKeluarKet" class="ons-input text-xs" placeholder="Cth: Beli kantong kresek / Beli air galon / Uang sampah"/>
        </div>
      </div>
      <div class="flex justify-end gap-2 pt-2.5 border-t" style="border-color:var(--ons-border)">
        <button type="button" onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Batal</button>
        <button type="button" onclick="window.submitKasDrawerTx('OUT')" class="ons-btn ons-btn-danger text-xs font-bold px-4">- Simpan Kas Keluar</button>
      </div>
    </div>`, '460px');
  };

  global.submitKasDrawerTx = (tipe) => {
    if (_isPreviewReadOnlyPos()) return;
    const isOut = tipe === 'OUT';
    const nomEl = document.getElementById(isOut ? 'kasKeluarNominal' : 'kasMasukNominal');
    const ketEl = document.getElementById(isOut ? 'kasKeluarKet' : 'kasMasukKet');
    const nominal = Math.max(0, Number((nomEl && nomEl.value) || 0));
    const ket = String((ketEl && ketEl.value) || '').trim();
    if (nominal <= 0) return global.toast('Nominal harus lebih dari Rp 0', 'warn');
    if (!ket) return global.toast('Keterangan kas wajib diisi', 'warn');

    const st = S().AppState;
    const defBrTx = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const roleTx = String((st.user && st.user.role) || '').trim();
    const userCabTx = String((st.user && st.user.cabang_id) || '').trim();
    const stCabTx = String(st.cabangId || '').trim();
    const curCab = (roleTx && roleTx !== 'Pemilik' && userCabTx && userCabTx.toUpperCase() !== 'ALL')
      ? userCabTx
      : String((stCabTx && stCabTx.toUpperCase() !== 'ALL' ? stCabTx : '') || (userCabTx && userCabTx.toUpperCase() !== 'ALL' ? userCabTx : '') || defBrTx);
    const actShiftTx = _getActiveBranchShift(st);
    const txList = _getCashDrawerTx();
    const newTx = {
      id: 'CDT-' + Date.now().toString(36) + '-' + (++_cdtIdSeq).toString(36) + Math.random().toString(36).slice(2, 5),
      tgl: S().witaIsoNow ? S().witaIsoNow() : new Date().toISOString(),
      tipe: isOut ? 'OUT' : 'IN',
      nominal: nominal,
      keterangan: ket,
      kasir: (st.user && st.user.nama_lengkap) || 'Kasir',
      cabang_id: curCab,
      shift_id: (actShiftTx && actShiftTx.id_shift) || 'SHF-AKTIF'
    };
    txList.push(newTx);
    _saveCashDrawerTx(txList);
    if (typeof global.onsSyncSharedList === 'function') global.onsSyncSharedList('cash_drawer_tx', newTx, 'append');
    S().closeModal();
    global.toast((isOut ? 'Kas keluar Rp ' : 'Kas masuk Rp ') + nominal.toLocaleString('id-ID') + ' tersimpan di laci kasir.', 'ok');
    global.renderActiveView();
  };

  global.openPosDraftModal = () => {
    const st = S().AppState;
    const drafts = (st.carts || []).map((c, idx) => ({ c, idx })).filter((x) => (x.c.items && x.c.items.length > 0) || x.c.held_at);
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Daftar Draft / Antrean Tertunda (${drafts.length})</h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      <p style="color:var(--ons-text-soft)">Pilih draft keranjang yang ditunda untuk melanjutkan transaksi di Kasir.</p>
      <div class="space-y-2 max-h-72 overflow-y-auto">
        ${drafts.length ? drafts.map(({ c, idx }) => {
          const tots = computePosCartTotals(c);
          return `<div class="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
            <div>
              <div class="font-bold text-sm">${S().esc(c.label || ('Antrean #' + (idx + 1)))} ${c.held_at ? `<span class="text-[10px] font-mono-num text-amber-600">[${S().esc(c.held_at)}]</span>` : ''}</div>
              <div class="text-[11px]" style="color:var(--ons-text-soft)">${c.items.length} item &bull; Total: <b class="font-mono-num text-blue-600">${S().rp(tots.grandTotal)}</b>${c.held_note ? ` &bull; ${S().esc(c.held_note)}` : ''}</div>
            </div>
            <div class="flex gap-1.5">
              <button type="button" onclick="window.switchPosCart(${idx});window.setPosSubTab('kasir');ONSStore.closeModal();" class="ons-btn ons-btn-primary text-[11px] py-1 px-3">Lanjutkan di Kasir</button>
              ${st.carts.length > 1 ? `<button type="button" onclick="(async()=>{if(await window.closePosCartTab(${idx}))window.openPosDraftModal();})()" class="ons-btn ons-btn-danger text-[11px] py-1 px-2">Hapus</button>` : ''}
            </div>
          </div>`;
        }).join('') : '<div class="text-center py-6" style="color:var(--ons-text-soft)">Belum ada draft antrean yang ditunda.</div>'}
      </div>
    </div>`, '520px');
  };

  global.openPosPickInvoiceForReturnModal = () => {
    const st = S().AppState;
    const candidates = (st.penjualan || []).filter((p) => p && sameCabang_(p, st.cabangId) && !_isCancelledPosTrxStatus(p.status_trx || p.status)).slice(0, 25);
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Pilih Nota Penjualan untuk Diretur</h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      <div class="space-y-2 max-h-72 overflow-y-auto">
        ${candidates.length ? candidates.map((p) => {
          const mem = (st.members || []).find((m) => m.id_member === p.id_member);
          return `<div class="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
            <div>
              <div class="font-mono-num font-bold text-blue-600">${S().esc(p.no_invoice)}</div>
              <div class="text-[11px]" style="color:var(--ons-text-soft)">${S().formatTgl(p.tanggal, true)} &bull; ${S().esc(mem ? mem.nama_pasien : (p.pelanggan_nama || 'Pasien Umum'))} &bull; <b class="font-mono-num">${S().rp(p.grand_total)}</b></div>
            </div>
            <button type="button" onclick="window.openPosVoidReturnModal('${S().escJs(p.no_invoice)}', ${Number(p.grand_total || 0)})" class="ons-btn ons-btn-danger text-[11px] py-1 px-3">Proses Retur</button>
          </div>`;
        }).join('') : '<div class="text-center py-6" style="color:var(--ons-text-soft)">Tidak ada nota aktif yang tersedia untuk diretur.</div>'}
      </div>
    </div>`, '540px');
  };

  global.setCartDiscMode = (mode) => {
    const cart = getPosActiveCart();
    if (!cart) return;
    _markPosCartMutated(cart);
    cart.diskon_mode = mode === 'PCT' ? 'PCT' : 'RP';
    cart.diskon_input = 0;
    cart.diskon_global = 0;
    _savePosCartsSafe();
    global.renderActiveView();
  };

  function _buildPosAntiRugiBannerHtml(isBelowHpp, netRev, estHpp, seeCost) {
    if (!isBelowHpp) return '';
    return `<div class="p-3.5 rounded-2xl text-xs font-bold border bg-red-500/15 border-red-500 text-red-700 dark:text-red-300 shadow-sm">
            &#9888;&#65039; PERINGATAN ANTI-RUGI: Total jual bersih (${S().rp(netRev)})${seeCost ? ` di bawah modal HPP (${S().rp(estHpp)})` : ' di bawah batas modal minimum'}. Checkout mewajibkan PIN APJ.
          </div>`;
  }

  function _clampPosGlobalDiscInput(cart, rawVal) {
    const rawNum = Number(rawVal || 0);
    const nonNeg = Number.isFinite(rawNum) ? Math.max(0, rawNum) : 0;
    if (cart && cart.diskon_mode === 'PCT') {
      return { clamped: Math.min(100, nonNeg), maxVal: 100, wasClamped: !Number.isFinite(rawNum) || rawNum < 0 || rawNum > 100 };
    }
    const preTots = computePosCartTotals(cart, 0);
    const maxRp = Math.max(0, Number(preTots.subAfterItemDisc || 0));
    return { clamped: Math.min(maxRp, nonNeg), maxVal: maxRp, wasClamped: !Number.isFinite(rawNum) || rawNum < 0 || rawNum > maxRp };
  }

  function _syncPosCartDiscBounds(cart) {
    if (!cart) return;
    if (!Array.isArray(cart.items) || cart.items.length === 0) {
      cart.diskon_input = 0;
      cart.diskon_global = 0;
      return;
    }
    const tots = computePosCartTotals(cart, 0);
    if (cart.diskon_mode === 'PCT') {
      const pct = Number(cart.diskon_input || 0);
      cart.diskon_input = Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0;
      cart.diskon_global = Math.round(tots.subAfterItemDisc * (cart.diskon_input / 100));
    } else {
      const rawRp = Number(cart.diskon_input || 0);
      const clampedRp = Number.isFinite(rawRp) ? Math.min(tots.subAfterItemDisc, Math.max(0, rawRp)) : 0;
      cart.diskon_input = clampedRp;
      cart.diskon_global = clampedRp;
    }
  }

  global.onPosFeeChange = (field, rawVal) => {
    const cart = getPosActiveCart();
    if (!cart) return;
    _markPosCartMutated(cart);
    let nextVal = Number(rawVal || 0);
    nextVal = Number.isFinite(nextVal) ? Math.max(0, nextVal) : 0;
    if (field === 'diskon_input') {
      const clampRes = _clampPosGlobalDiscInput(cart, rawVal);
      nextVal = clampRes.clamped;
      const discInp = document.getElementById('posRightDiscInp');
      if (discInp) {
        discInp.max = String(clampRes.maxVal);
        if (clampRes.wasClamped) discInp.value = String(nextVal);
      }
    }
    cart[field] = nextVal;
    _savePosCartsSafe();
    const tots = computePosCartTotals(cart);
    const hero = document.getElementById('posHeroTotalDisplay');
    if (hero) hero.textContent = S().rp(tots.grandTotal);
    const rightTot = document.getElementById('posRightTotalDisplay');
    if (rightTot) rightTot.textContent = S().rp(tots.grandTotal);
    const subInp = document.getElementById('posRightSubTotalInp');
    if (subInp) subInp.value = tots.subtotal;
    const pembRow = document.getElementById('posPembulatanRow');
    const pembVal = document.getElementById('posPembulatanVal');
    if (pembRow) pembRow.classList.toggle('hidden', tots.pembulatan === 0);
    if (pembVal) pembVal.textContent = (tots.pembulatan > 0 ? '+' : '') + S().rp(tots.pembulatan);
    const mobTotal = document.getElementById('posMobileDockTotal');
    if (mobTotal) mobTotal.textContent = S().rp(tots.grandTotal);
    const mobMeta = document.getElementById('posMobileDockMeta');
    if (mobMeta) mobMeta.textContent = (cart.items && cart.items.length) ? (cart.items.length + ' ITEM • ' + (tots.pembulatan !== 0 ? 'PEMBULATAN AKTIF' : 'FEFO')) : 'KASIR CEPAT FEFO';
    const estHppCart = _estimateCartFefoHpp(cart);
    const prevNetRev = _calcPosCartProductNetRev(cart, tots);
    const seeCostFee = S().canSeeFinancialCost ? S().canSeeFinancialCost() : false;
    const cfgFee = S().getStoreSettings ? S().getStoreSettings() : {};
    const cegahRugiFee = cfgFee.cegah_penjualan_rugi !== false;
    const isBelowHppNow = cegahRugiFee && estHppCart > 0 && prevNetRev < estHppCart;
    const bannerSlot = document.getElementById('posAntiRugiBannerSlot');
    if (bannerSlot) {
      bannerSlot.innerHTML = _buildPosAntiRugiBannerHtml(isBelowHppNow, prevNetRev, estHppCart, seeCostFee);
      if (bannerSlot.classList && typeof bannerSlot.classList.toggle === 'function') {
        bannerSlot.classList.toggle('hidden', !isBelowHppNow);
      }
    }
    const labaEl = document.getElementById('posRightLabaSpan');
    if (labaEl) {
      const prevLaba = prevNetRev - estHppCart;
      labaEl.textContent = S().rp(prevLaba);
      labaEl.className = prevLaba >= 0 ? 'text-emerald-600 font-bold' : 'text-red-600 font-bold';
    }
  };

  global.posChangeItemTier = (idx, tierMode) => {
    if (!_canOverridePosPricePos()) {
      global.toast('Akses dibatasi: Ubah harga/tier jual oleh non-admin dinonaktifkan oleh pengaturan apotek.', 'warn');
      return false;
    }
    const cart = getPosActiveCart();
    const it = cart && cart.items[idx];
    if (!it) return false;
    _markPosCartMutated(cart);
    it.harga_manual = false;
    delete it.harga_override;
    const ob = (S().AppState.masterObat || []).find((o) => o.id_obat === it.id_obat);
    _repriceCartItem(ob, it, String(tierMode || 'UMUM').toUpperCase());
    _syncPosCartDiscBounds(cart);
    _savePosCartsSafe();
    global.renderActiveView();
    return true;
  };

  global.onPosCartMetaChange = (field, rawVal) => {
    const cart = getPosActiveCart();
    if (!cart) return;
    const allowed = new Set(['sales_nama', 'channel', 'kode_eksternal', 'catatan', 'tgl_transaksi']);
    if (!allowed.has(field)) return;
    _markPosCartMutated(cart);
    if (field === 'channel') {
      cart.channel = String(rawVal || 'Toko Fisik').trim() || 'Toko Fisik';
    } else if (field === 'tgl_transaksi' || field === 'sales_nama') {
      cart[field] = String(rawVal || '').trim();
    } else {
      cart[field] = String(rawVal !== undefined && rawVal !== null ? rawVal : '');
    }
    _savePosCartsSafe();
  };

  global.posUpdateItemPrice = (idx, rawPrice) => {
    if (!_canOverridePosPricePos()) {
      global.toast('Akses dibatasi: Perubahan harga jual oleh non-admin dinonaktifkan oleh pengaturan apotek.', 'warn');
      global.renderActiveView();
      return false;
    }
    const cart = getPosActiveCart();
    const it = cart && cart.items && cart.items[idx];
    if (!it) return false;
    const nextPrice = Math.max(0, Math.round(Number(rawPrice || 0)));
    if (!Number.isFinite(nextPrice)) return false;
    _markPosCartMutated(cart);
    it.harga_manual = true;
    it.harga_manual_satuan = it.satuan;
    it.harga_override = nextPrice;
    it.harga_jual = nextPrice;
    const maxLineGross = Math.max(0, nextPrice * Number(it.qty || 0));
    if (Number(it.diskon_item || 0) > maxLineGross) it.diskon_item = maxLineGross;
    _syncPosCartDiscBounds(cart);
    _savePosCartsSafe();
    global.toast('Harga ' + it.nama_dagang + ' diubah ke ' + S().rp(nextPrice), 'ok');
    global.renderActiveView();
    return true;
  };

  global.onPosDoctorChange = (nama) => {
    const cart = getPosActiveCart();
    if (!cart) return;
    cart.dokter_nama = String(nama || '').trim();
    _savePosCartsSafe();
  };

  global.openPosQuickAddCustomerModal = () => {
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Tambah Pelanggan Cepat (POS)</h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      <div><label class="font-semibold block mb-1">Nama Pasien / Pelanggan *</label><input id="posQuickCustNama" class="ons-input" placeholder="Cth: Ibu Siti Aminah"/></div>
      <div><label class="font-semibold block mb-1">No. HP / WhatsApp</label><input id="posQuickCustWa" type="tel" class="ons-input font-mono-num" placeholder="0812xxxx"/></div>
      <div><label class="font-semibold block mb-1">Riwayat Alergi Obat</label><input id="posQuickCustAlergi" class="ons-input" placeholder="Opsional: Amoksisilin / Tidak Ada"/></div>
      <button type="button" onclick="window.submitPosQuickAddCustomer()" class="ons-btn ons-btn-primary w-full py-2.5 text-xs font-bold">Simpan &amp; Pilih Pelanggan Ini</button>
    </div>`, '440px');
  };

  global.submitPosQuickAddCustomer = async () => {
    const nama = ((document.getElementById('posQuickCustNama') || {}).value || '').trim();
    const wa = ((document.getElementById('posQuickCustWa') || {}).value || '').trim();
    const alergi = ((document.getElementById('posQuickCustAlergi') || {}).value || 'Tidak Ada').trim();
    if (!nama) return global.toast('Nama pelanggan wajib diisi.', 'warn');
    if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction('Konfirmasi: Daftarkan pelanggan baru "' + nama + '"?'))) return;
    try {
      const res = await API().callApi('member.save', {
        nama_pasien: nama,
        no_hp: wa,
        alergi_list: alergi,
        program_prb: 'Reguler'
      }, { isWrite: true });
      const newId = (res && res.item && res.item.id_member) || (res && res.member && res.member.id_member) || (res && res.id_member) || '';
      S().closeModal();
      await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
      const cart = getPosActiveCart();
      if (cart) {
        cart.pelanggan_nama = nama;
        cart.no_wa = wa;
        if (newId && typeof global.onPosMemberChange === 'function') {
          global.onPosMemberChange(newId);
          _savePosCartsSafe();
          global.toast('Pelanggan baru ditambahkan & aktif di kasir!', 'ok');
          return;
        }
        if (newId) cart.id_member = newId;
        _savePosCartsSafe();
      }
      global.toast('Pelanggan baru ditambahkan & aktif di kasir!', 'ok');
      global.renderActiveView();
    } catch (e) {
      global.toast(e.message || 'Gagal menyimpan pelanggan.', 'err');
    }
  };

  function _canManageDokterPos() {
    if (typeof S().canEditMasterDokter === 'function') return S().canEditMasterDokter();
    const role = S().getRole ? S().getRole() : '';
    if (['Pemilik', 'APJ'].includes(role)) return true;
    const perms = (typeof S().getUserPermissions === 'function') ? S().getUserPermissions() : [];
    return perms.includes('obat') || perms.includes('obat:dokter') || perms.includes('kontak:dokter');
  }

  global.openPosQuickAddDoctorModal = () => {
    if (!_canManageDokterPos()) {
      return global.toast('Menambah Dokter Mitra hanya dapat dilakukan oleh APJ / Pemilik atau staf dengan izin Master Dokter.', 'warn');
    }
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Tambah / Pilih Dokter Penulis Resep</h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      <div><label class="font-semibold block mb-1">Nama Dokter *</label><input id="posQuickDokNama" class="ons-input" placeholder="dr. Budi Santoso, Sp.PD"/></div>
      <div><label class="font-semibold block mb-1">SIP / Faskes / Spesialisasi</label><input id="posQuickDokSpec" class="ons-input" placeholder="Penyakit Dalam / Klinik Pratama"/></div>
      <button type="button" onclick="window.submitPosQuickAddDoctor()" class="ons-btn ons-btn-primary w-full py-2.5 text-xs font-bold">Simpan &amp; Terapkan ke Kasir</button>
    </div>`, '440px');
  };

  global.submitPosQuickAddDoctor = async () => {
    if (!_canManageDokterPos()) {
      return global.toast('Anda tidak memiliki izin menambah data Dokter Mitra.', 'warn');
    }
    const nama = ((document.getElementById('posQuickDokNama') || {}).value || '').trim();
    const spec = ((document.getElementById('posQuickDokSpec') || {}).value || '').trim();
    if (!nama) return global.toast('Nama dokter wajib diisi.', 'warn');
    if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction('Konfirmasi: Daftarkan dokter baru "' + nama + '"?'))) return;
    try {
      const res = await API().callApi('dokter.save', { nama_dokter: nama, spesialisasi: spec }, { isWrite: true });
      const st = S().AppState;
      const savedDoc = (res && res.item) || { id_dokter: (res && res.id_dokter) || ('DR-' + Date.now().toString().slice(-4)), nama_dokter: nama, spesialisasi: spec };
      if (Array.isArray(st.masterDokter) && !st.masterDokter.some((d) => (d.nama_dokter || d.nama) === nama)) {
        st.masterDokter.push(savedDoc);
      }
      const cart = getPosActiveCart();
      if (cart) {
        cart.dokter_nama = savedDoc.nama_dokter || nama;
        _savePosCartsSafe();
      }
      S().closeModal();
      global.toast('Dokter diterapkan pada transaksi kasir.', 'ok');
      await (global.syncAfterWrite ? global.syncAfterWrite() : Promise.resolve(global.renderActiveView()));
    } catch (e) {
      global.toast(e && e.message ? e.message : 'Gagal menyimpan data dokter ke server.', 'err');
    }
  };

  global.exportPosHistoryExcel = (fmt, opts) => {
    const st = S().AppState;
    const seeCost = S().canSeeFinancialCost ? S().canSeeFinancialCost() : false;
    const isPkpExp = typeof S().resolveEffectiveStatusPkp === 'function'
      ? (S().resolveEffectiveStatusPkp() === 'PKP')
      : false;
    const overrideFilter = opts && opts.filterStatus ? String(opts.filterStatus).toUpperCase() : '';
    const isReturExport = overrideFilter === 'RETUR';
    const rawList = isReturExport
      ? (typeof _getFilteredPosReturRows === 'function' ? _getFilteredPosReturRows(st).filtered.slice() : [])
      : (() => {
          const baseList = (typeof _getFilteredPosHistoryRows === 'function' ? _getFilteredPosHistoryRows(st).filtered : (st.penjualan || [])).slice();
          return overrideFilter
            ? baseList.filter((p) => {
                const stUp = String(p.status_trx || 'LUNAS').trim().toUpperCase();
                if (overrideFilter === 'BELUM_LUNAS') return _isPosCreditUnpaidStatus(stUp);
                return stUp === overrideFilter;
              })
            : baseList;
        })();
    let fullReturCnt = 0;
    let partialReturCnt = 0;
    const rows = rawList.map((p, idx) => {
      const mem = (st.members || []).find((m) => String(m.id_member) === String(p.id_member));
      const staff = (st.staffDirectory || []).find((u) => String(u.id_user) === String(p.kasir_id) || String(u.username || '').toLowerCase() === String(p.kasir_id || '').toLowerCase());
      const ret = _extractPosReturInfo(p, st.mutasiStok);
      const isFullVoid = ret.isFullRetur || _isCancelledPosTrxStatus(p && p.status_trx);
      const isPartialRet = !isFullVoid && (ret.isPartialRetur || (isReturExport && ret.hasReturHistory));
      if (isFullVoid) fullReturCnt++;
      else if (isPartialRet) partialReturCnt++;
      const nilaiRetur = (isFullVoid || isPartialRet || ret.hasReturHistory) ? _calcPosTrxReturNominal(st, p) : 0;
      const returKet = ret.hasReturHistory
        ? `${isFullVoid ? 'VOID PENUH (Nilai awal ' + S().rp(p.grand_total || 0) + ') ' : 'RETUR SEBAGIAN '}(${ret.authorizer || 'APJ'}${ret.restoredQty > 0 ? ', +' + ret.restoredQty + ' stok pulih' : ''}): ${ret.alasan || '-'}`
        : '-';
      return {
        no: idx + 1,
        no_invoice: p.no_invoice || '-',
        tanggal: S().formatTgl(isReturExport ? (ret.tglRetur || p.tanggal) : p.tanggal, true),
        kasir: (staff && staff.nama_lengkap) ? staff.nama_lengkap : (p.kasir_id || '-'),
        pasien: p.pelanggan_nama || (mem ? mem.nama_pasien : (p.id_member || 'UMUM')),
        channel: p.channel || 'Toko Fisik',
        metode_bayar: p.metode_bayar || 'TUNAI',
        subtotal: isFullVoid ? 0 : Number(p.subtotal || 0),
        diskon_total: isFullVoid ? 0 : Number(p.diskon_total || 0),
        grand_total: isFullVoid ? 0 : Number(p.grand_total || 0),
        nilai_retur: nilaiRetur,
        laba_trx: (seeCost && !isFullVoid) ? _calcPosTrxLaba(st, p, isPkpExp) : 0,
        status_trx: isFullVoid ? 'VOID PENUH' : (isPartialRet ? 'RETUR SEBAGIAN' : (p.status_trx || 'LUNAS')),
        retur_ket: returKet
      };
    });
    const prof = typeof S().getStoreProfile === 'function' ? S().getStoreProfile() : {};
    const apotekName = prof.nama_usaha || 'Apotek ONS Farma';
    const dStamp = toLocalYmd_(new Date());
    const mode = (!fmt || fmt === 'excel') ? 'xlsx' : fmt;
    const returSubTxt = `${fullReturCnt} void penuh, ${partialReturCnt} retur sebagian`;
    if (S().exportDataset) {
      S().exportDataset(
        mode,
        `${isReturExport ? 'Retur Penjualan' : 'Riwayat Transaksi POS'} - ${apotekName}`,
        `${isReturExport ? 'retur-penjualan' : 'riwayat-transaksi'}-${dStamp}`,
        [
          { key: 'no', label: 'No', type: 'int', width: 6 },
          { key: 'no_invoice', label: 'No Invoice', type: 'text', width: 22 },
          { key: 'tanggal', label: isReturExport ? 'Tanggal Retur' : 'Tanggal & Waktu', type: 'text', width: 19 },
          { key: 'kasir', label: 'Kasir', type: 'text', width: 14 },
          { key: 'pasien', label: 'Pasien / Member', type: 'wrap', width: 22 },
          { key: 'channel', label: 'Channel', type: 'text', width: 14 },
          { key: 'metode_bayar', label: 'Metode', type: 'text', width: 13 },
          { key: 'subtotal', label: 'Subtotal (Rp)', type: 'currency', sum: true, width: 16 },
          { key: 'diskon_total', label: 'Diskon (Rp)', type: 'currency', sum: true, width: 15 },
          { key: 'grand_total', label: 'Grand Total (Rp)', type: 'currency', sum: true, width: 17 },
          ...(isReturExport ? [{ key: 'nilai_retur', label: 'Nilai Retur (Rp)', type: 'currency', sum: true, width: 17 }] : []),
          ...(seeCost ? [{ key: 'laba_trx', label: 'Laba (Rp)', type: 'currency', sum: true, width: 16 }] : []),
          { key: 'status_trx', label: 'Status', type: 'status', width: 16 },
          { key: 'retur_ket', label: 'Keterangan Retur / Void', type: 'wrap', width: 32 }
        ],
        rows,
        {
          sheetName: isReturExport ? 'Retur_Penjualan' : 'Riwayat_Transaksi',
          subtitle: `Dicetak ${S().formatTgl(new Date().toISOString(), true)} | ${rows.length} transaksi (${returSubTxt})`,
          emptyMessage: isReturExport
            ? 'Belum ada data retur penjualan pada filter ini.'
            : 'Belum ada transaksi penjualan POS yang tercatat.'
        }
      );
    }
  };

  global.togglePosBeepSetting = () => {
    posBeepEnabled = !posBeepEnabled;
    try { localStorage.setItem('ons_pos_beep', posBeepEnabled ? '1' : '0'); } catch (e) {}
    if (S().Feedback) S().Feedback.setSoundEnabled(posBeepEnabled);
    if (posBeepEnabled) playPosBeep('add');
    global.toast('Suara & getar POS ' + (posBeepEnabled ? 'diaktifkan' : 'dimatikan') + '.', 'info');
    global.renderActiveView();
  };

  global.togglePosCatalogViewMode = () => {
    posCatalogView = posCatalogView === 'LIST' ? 'GRID' : 'LIST';
    try { localStorage.setItem('ons_pos_view', posCatalogView); } catch (e) {}
    syncPosCatalogDomOnly();
    global.renderActiveView();
  };

  global.setPosStockFilter = (f) => {
    posStockFilter = f || 'ALL';
    global.renderActiveView();
  };

  global.refreshPosCatalogView = () => {
    global.renderActiveView();
  };

  global.resetPosCatalogFilters = () => {
    posCatalogLimit = 36;
    S().AppState.posSearchQ = '';
    S().AppState.posFilterGol = '';
    posStockFilter = 'ALL';
    global.renderActiveView();
    const inp = document.getElementById('posSearchInput');
    if (inp) inp.focus();
  };

  global.toggleCartDiscMode = () => {
    const cart = S().AppState.carts[S().AppState.activeCartIdx];
    if (!cart) return;
    _markPosCartMutated(cart);
    cart.diskon_mode = cart.diskon_mode === 'PCT' ? 'RP' : 'PCT';
    cart.diskon_input = 0;
    cart.diskon_global = 0;
    _savePosCartsSafe();
    global.renderActiveView();
  };

  global.applyCartDiscInput = (v) => {
    const cart = S().AppState.carts[S().AppState.activeCartIdx];
    if (!cart) return;
    const { clamped, maxVal } = _clampPosGlobalDiscInput(cart, v);
    const inp = document.getElementById('posRightDiscInp');
    if (inp) {
      inp.max = String(maxVal);
      if (String(inp.value) !== String(clamped)) inp.value = String(clamped);
    }
    if (typeof global.onPosFeeChange === 'function') {
      global.onPosFeeChange('diskon_input', clamped);
    } else {
      _markPosCartMutated(cart);
      cart.diskon_input = clamped;
    }
  };

  global.applyPosDiscPreset = (mode, val) => {
    const cart = S().AppState.carts[S().AppState.activeCartIdx];
    if (!cart) return;
    _markPosCartMutated(cart);
    cart.diskon_mode = mode === 'PCT' ? 'PCT' : 'RP';
    cart.diskon_input = _clampPosGlobalDiscInput(cart, val).clamped;
    _savePosCartsSafe();
    global.renderActiveView();
  };

  global.openPosDetailItemsModal = async (noInvoice) => {
    try {
      const st = S().AppState;
      let trx = (st.penjualan || []).find((p) => p && p.no_invoice === noInvoice) || {};
      let items = _getPosItemsForTrx(st, trx);
      if (!items.length && Array.isArray(st.detailPenjualan)) {
        items = st.detailPenjualan.filter((d) => d && d.no_invoice === noInvoice);
      }
      if (!items.length && !(trx && trx._offlinePendingSync) && API() && typeof API().callApi === 'function') {
        try {
          const detReq = {};
          if (trx && trx.id_transaksi) detReq.id_transaksi = trx.id_transaksi;
          if (noInvoice) detReq.no_invoice = noInvoice;
          const res = await API().callApi('pos.details', detReq);
          if (res && res.penjualan && (!trx || !trx.id_transaksi)) {
            trx = Object.assign({}, trx, res.penjualan);
          }
          const fetchedItems = Array.isArray(res && res.items) ? res.items : [];
          if (fetchedItems.length) {
            items = fetchedItems;
            if (!Array.isArray(st.detailPenjualan)) st.detailPenjualan = [];
            const seenDet = new Set(st.detailPenjualan.map((d) => String((d && d.id_detail) || '')).filter(Boolean));
            fetchedItems.forEach((fi) => {
              if (!fi || typeof fi !== 'object') return;
              const enriched = Object.assign({
                id_transaksi: (trx && trx.id_transaksi) || fi.id_transaksi || '',
                no_invoice: (trx && trx.no_invoice) || fi.no_invoice || noInvoice || ''
              }, fi);
              const did = String(enriched.id_detail || '').trim();
              if (did && seenDet.has(did)) return;
              if (did) seenDet.add(did);
              st.detailPenjualan.push(enriched);
            });
          }
        } catch (err) {}
      }
      const mem = (st.members || []).find((m) => m.id_member === trx.id_member);
      const ret = _extractPosReturInfo(trx, st.mutasiStok);
      const statusUp = String(trx.status_trx || 'LUNAS').trim().toUpperCase();
      const isCreditUnpaid = _isPosCreditUnpaidStatus(statusUp);
      const payExtra = _formatPosPayExtraNote(trx);
      const ppnLabel = _getPosPpnLabel(trx);
      const statusBadge = ret.isFullRetur
        ? '<span class="ons-retur-stamp">&#8617; TRANSAKSI DIRETUR / VOID</span>'
        : (ret.isPartialRetur
          ? '<span class="badge-bpom bpom-prekursor">&#8617; RETUR SEBAGIAN</span>'
          : `<span class="badge-bpom ${isCreditUnpaid ? 'bpom-prekursor' : 'bpom-bebas'}">${S().esc(statusUp)}</span>`);

      S().openModal(`<div class="p-6 space-y-4 text-xs">
        <div class="flex justify-between items-start gap-2">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="font-bold text-base">Rincian Transaksi ${S().esc(noInvoice)}</h3>
              ${statusBadge}
            </div>
            <div class="mt-0.5" style="color:var(--ons-text-soft)">${S().formatTgl(trx.tanggal, true)} &bull; Pasien: <b>${S().esc(mem ? mem.nama_pasien : (trx.pelanggan_nama || (trx.id_member && trx.id_member !== 'UMUM' ? trx.id_member : 'Pasien Umum')))}</b> &bull; Kasir: ${S().esc(trx.kasir_id || '-')} &bull; ${S().esc(trx.metode_bayar || '-')}</div>
          </div>
          <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl px-1">&times;</button>
        </div>
        ${ret.hasReturHistory ? `<div class="p-3.5 rounded-xl border ${ret.isFullRetur ? 'border-red-500/40 bg-red-500/10' : 'border-amber-500/40 bg-amber-500/10'} space-y-1">
          <div class="font-extrabold ${ret.isFullRetur ? 'text-red-700 dark:text-red-300' : 'text-amber-700 dark:text-amber-300'}">&#8617; PENANDA KHUSUS: ${ret.isFullRetur ? 'TRANSAKSI INI TELAH DIRETUR / VOID PENUH' : 'TRANSAKSI INI MEMILIKI RIWAYAT RETUR SEBAGIAN'}</div>
          <div><b>Diotorisasi Oleh (PIN APJ/Pemilik):</b> ${S().esc(ret.authorizer)}${ret.tglRetur ? ` &bull; <span class="font-mono-num">${S().formatTgl(ret.tglRetur, true)}</span>` : ''}</div>
          <div><b>Alasan Retur:</b> ${S().esc(ret.alasan)}</div>
          <div><b>Status Pemulihan Stok:</b> <span class="font-semibold text-emerald-700 dark:text-emerald-300">${ret.restoredQty > 0 ? `+${ret.restoredQty} qty dari ${ret.restoredItemsCount} baris batch dikembalikan ke stok FEFO` : 'Batch stok dikembalikan & jurnal pembalik tercatat'}</span></div>
        </div>` : ''}
        <div class="ons-table-wrap">
          <table class="ons-table">
            <thead><tr><th>Nama Obat</th><th>Batch &amp; ED</th><th>Qty Aktif</th><th>Harga</th><th>Subtotal</th></tr></thead>
            <tbody>
              ${items.length ? items.map((it) => {
                const qtyOrig = Number(it.qty || 0);
                const qtyRet = Number(it.qty_retur || 0);
                const qtySisa = Math.max(0, qtyOrig - qtyRet);
                const rawSub = (it.subtotal_item !== undefined && it.subtotal_item !== null && it.subtotal_item !== '')
                  ? Number(it.subtotal_item)
                  : Math.max(0, (qtyOrig * Number(it.harga_jual || 0)) - Number(it.diskon_item || 0));
                const subAktif = qtyOrig > 0 ? Math.round((qtySisa / qtyOrig) * rawSub) : 0;
                return `<tr>
                  <td><div class="font-semibold">${S().esc(it.nama_dagang || it.id_obat)}</div>${it.aturan_pakai ? `<div class="text-[10px] text-emerald-600">${S().esc(it.aturan_pakai)}</div>` : ''}</td>
                  <td class="font-mono-num"><b>${S().esc(it.no_batch || it.id_batch || '-')}</b>${it.tgl_kadaluarsa ? `<div class="text-[10px]" style="color:var(--ons-text-soft)">ED ${S().esc(S().formatEd(it.tgl_kadaluarsa))}</div>` : ''}</td>
                  <td class="font-mono-num">${qtyRet > 0 ? `<b>${qtySisa}</b> <span class="text-[10px] text-amber-600">(Awal ${qtyOrig}, Retur ${qtyRet})</span>` : `${qtyOrig}`} ${S().esc(it.satuan || '')}</td>
                  <td class="font-mono-num">${S().rp(it.harga_jual)}</td>
                  <td class="font-mono-num font-bold">${S().rp(subAktif)}</td>
                </tr>`;
              }).join('') : '<tr><td colspan="5" class="text-center py-4">Detail baris item belum tersedia pada log lokal.</td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="p-3 rounded-xl border space-y-1.5" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
          <div class="flex justify-between gap-2">
            <span style="color:var(--ons-text-soft)">Subtotal</span>
            <span class="font-mono-num font-semibold">${S().rp((trx.subtotal !== undefined && trx.subtotal !== null && trx.subtotal !== '') ? trx.subtotal : (trx.grand_total || 0))}</span>
          </div>
          ${Number(trx.diskon_total || 0) > 0 ? `<div class="flex justify-between gap-2 text-emerald-700 dark:text-emerald-400">
            <span>Diskon Nota</span>
            <span class="font-mono-num font-semibold">-${S().rp(trx.diskon_total)}</span>
          </div>` : ''}
          ${Number(trx.biaya_servis || 0) > 0 ? `<div class="flex justify-between gap-2">
            <span style="color:var(--ons-text-soft)">Tuslah / Jasa Racik</span>
            <span class="font-mono-num">${S().rp(trx.biaya_servis)}</span>
          </div>` : ''}
          ${Number(trx.biaya_embalase || 0) > 0 ? `<div class="flex justify-between gap-2">
            <span style="color:var(--ons-text-soft)">Embalase</span>
            <span class="font-mono-num">${S().rp(trx.biaya_embalase)}</span>
          </div>` : ''}
          ${Number(trx.ongkos_kirim || 0) > 0 ? `<div class="flex justify-between gap-2">
            <span style="color:var(--ons-text-soft)">Ongkos Kirim</span>
            <span class="font-mono-num">${S().rp(trx.ongkos_kirim)}</span>
          </div>` : ''}
          ${Number(trx.biaya_lainnya || 0) > 0 ? `<div class="flex justify-between gap-2">
            <span style="color:var(--ons-text-soft)">Biaya Lainnya</span>
            <span class="font-mono-num">${S().rp(trx.biaya_lainnya)}</span>
          </div>` : ''}
          ${Number(trx.pajak_ppn || 0) > 0 ? `<div class="flex justify-between gap-2">
            <span style="color:var(--ons-text-soft)">${S().esc(ppnLabel)}</span>
            <span class="font-mono-num">${S().rp(trx.pajak_ppn)}</span>
          </div>` : ''}
          ${Number(trx.pembulatan || 0) !== 0 ? `<div class="flex justify-between gap-2">
            <span style="color:var(--ons-text-soft)">Pembulatan</span>
            <span class="font-mono-num">${Number(trx.pembulatan) > 0 ? '+' : ''}${S().rp(trx.pembulatan)}</span>
          </div>` : ''}
          <div class="flex flex-wrap justify-between items-center gap-2 pt-2 border-t font-bold" style="border-color:var(--ons-border)">
            <span>Total Nota (${S().esc(trx.status_trx || 'LUNAS')})</span>
            <span class="text-base font-mono-num ${ret.isFullRetur ? 'line-through text-rose-600 dark:text-rose-400' : 'text-blue-700 dark:text-sky-400'}">${S().rp(trx.grand_total || 0)}</span>
          </div>
          ${payExtra ? `<div class="flex justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Rincian Pembayaran</span>
            <span class="font-mono-num">${S().esc(payExtra)}</span>
          </div>` : ''}
        </div>
        <div class="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/5 space-y-2">
          <div class="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            <span>Kirim Struk ke WhatsApp Pembeli (Tanpa Simpan Kontak)</span>
          </div>
          <div class="flex flex-wrap gap-2">
            <input id="riwayatWaPhoneInp" type="tel" class="ons-input font-mono-num text-xs flex-1 min-w-[170px]" value="${S().esc(trx.no_wa || (mem && mem.no_hp) || '')}" placeholder="Ketik No. WA Pembeli (cth: 081234567890)"/>
            <button type="button" onclick="window.sendRiwayatStrukWa('${S().escJs(noInvoice)}')" class="ons-btn ons-btn-emerald text-xs font-bold shrink-0">Kirim Struk WA</button>
          </div>
        </div>
        <div class="flex flex-wrap gap-2 pt-1">
          <button type="button" onclick="window.openPosReprintModal('${S().escJs(noInvoice)}')" class="ons-btn ons-btn-primary flex-1 text-xs">${ret.isFullRetur ? 'Cetak Nota Void' : 'Struk Thermal'}</button>
          <button type="button" onclick="window.printFakturPenjualanA4('${S().escJs(noInvoice)}')" class="ons-btn ons-btn-ghost flex-1 text-xs inline-flex items-center justify-center gap-1.5"><svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg><span>Cetak Faktur A4</span></button>
          ${!ret.isFullRetur ? `<button type="button" onclick="window.openPosVoidReturnModal('${S().escJs(noInvoice)}', ${Number(trx.grand_total || 0)})" class="ons-btn ons-btn-danger flex-1 text-xs">Proses Retur / Void PIN</button>` : ''}
        </div>
      </div>`, '660px');
    } catch (e) { global.toast(e.message, 'err'); }
  };

  global.openCartEtiketModal = (itemIdx) => {
    const cart = S().AppState.carts[S().AppState.activeCartIdx];
    const items = (cart && cart.items) || [];
    if (!items.length) return global.toast('Keranjang masih kosong.', 'warn');
    const it = items[Number(itemIdx) || 0] || items[0];
    const member = S().AppState.members.find((m) => m.id_member === cart.id_member);
    const pasienName = (member && member.nama_pasien) || cart.pelanggan_nama || 'Pasien Umum';
    const defAturan = (it && it.aturan_pakai) || '3 x 1 Sehari (Sesudah Makan)';
    const defBiru = /luar|oles|tetes|salep|krim|injeksi/i.test(defAturan);

    const nowDt = new Date();
    const budDate = new Date(nowDt.getTime() + 30 * 86400000);
    const defBudYmd = toLocalYmd_(budDate);

    S().openModal(`<div class="p-6 space-y-4 text-xs">
      <div class="flex justify-between items-center border-b pb-2" style="border-color:var(--ons-border)">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
          </div>
          <div>
            <h3 class="font-extrabold text-base text-slate-900 dark:text-white">Cetak Etiket Aturan Pakai Obat</h3>
          </div>
        </div>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl font-bold text-slate-400 hover:text-slate-600">&times;</button>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="font-semibold block mb-1">Pilih Item Keranjang</label>
          <select id="etItemSel" class="ons-select w-full text-xs font-semibold" onchange="window.refreshCartEtiketBox()">
            ${items.map((x, idx) => `<option value="${S().esc(x.nama_dagang)} (${x.qty} ${S().esc(x.satuan)})" ${idx === Number(itemIdx || 0) ? 'selected' : ''}>${S().esc(x.nama_dagang)} (${x.qty} ${S().esc(x.satuan)})</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="font-semibold block mb-1">Kategori Etiket</label>
          <select id="etJenisSel" class="ons-select w-full text-xs font-bold" onchange="window.refreshCartEtiketBox()">
            <option value="putih" ${!defBiru ? 'selected' : ''}>Etiket PUTIH: Obat Dalam / Diminum</option>
            <option value="biru" ${defBiru ? 'selected' : ''}>Etiket BIRU: Obat Luar / Topikal (Tidak Ditelan)</option>
          </select>
        </div>
        <div><label class="font-semibold block mb-1">Nama Pasien</label><input id="etPasienInp" class="ons-input text-xs font-bold" value="${S().esc(pasienName)}" oninput="window.refreshCartEtiketBox()"/></div>
        <div><label class="font-semibold block mb-1">Aturan Pakai (Signa)</label><input id="etAturanInp" class="ons-input text-xs font-bold" value="${S().esc(defAturan)}" oninput="window.refreshCartEtiketBox()"/></div>
        <div class="sm:col-span-2">
          <div class="flex flex-wrap items-center justify-between gap-1 mb-1">
            <label class="font-semibold block">Batas Kadaluarsa / Beyond Use Date (BUD) *</label>
            <div class="flex flex-wrap gap-1 text-[10px]">
              <button type="button" onclick="window.setEtiketBudPreset(7)" class="ons-quick-denom py-0.5 px-2">+7 Hari (Sirup Kering)</button>
              <button type="button" onclick="window.setEtiketBudPreset(14)" class="ons-quick-denom py-0.5 px-2">+14 Hari (Krim/Salep)</button>
              <button type="button" onclick="window.setEtiketBudPreset(30)" class="ons-quick-denom py-0.5 px-2 font-bold text-blue-600">+30 Hari (Puyer/Kapsul)</button>
            </div>
          </div>
          <input id="etBudInp" type="date" class="ons-input text-xs font-mono-num font-bold" value="${defBudYmd}" onchange="window.refreshCartEtiketBox()"/>
        </div>
      </div>
      <div id="etPreviewZone" class="ons-etiket-box ${defBiru ? 'biru' : 'putih'} space-y-1.5 text-center p-3 rounded-xl border">
        ${(() => {
          const prof = S().getStoreProfile ? S().getStoreProfile() : {};
          return `<div class="font-black text-sm tracking-wide uppercase">${S().esc(prof.nama_usaha || 'APOTEK ONS FARMA')}</div>
            <div class="text-[10px] text-slate-700">${S().esc(prof.nama_pemilik || 'Apoteker Penanggung Jawab')} &bull; SIPA: ${S().esc(prof.sipa_pemilik || '-')}</div>`;
        })()}
        <div class="border-y border-slate-700/60 my-1 py-1 font-bold text-xs flex justify-between px-2" id="etPrevSub">
          <span>Pasien: <b>${S().esc(pasienName)}</b></span>
          <span class="font-mono-num">${_witaFormatDateId(new Date())}</span>
        </div>
        <div class="font-bold text-sm" id="etPrevObat">${S().esc(it.nama_dagang)} (${it.qty} ${S().esc(it.satuan)})</div>
        <div class="font-extrabold text-sm underline text-blue-900 py-0.5" id="etPrevAturan">${S().esc(defAturan)}</div>
        <div class="text-[10.5px] font-mono-num font-bold text-slate-800" id="etPrevBud">
          Batas Waktu Penggunaan (BUD): <span class="underline font-black text-rose-700">${_witaFormatDateId(budDate)}</span>
        </div>
        <div class="text-[10px] pt-1 font-extrabold tracking-wider" id="etPrevFooter">${defBiru ? 'PERHATIAN: OBAT LUAR • TIDAK UNTUK DITELAN' : 'OBAT DALAM • SEMOGA LEKAS SEMBUH'}</div>
      </div>
      <div class="flex gap-2">
        <button type="button" onclick="ONSStore.printHtmlZone('etPreviewZone', 'Etiket Obat ONS Farma')" class="ons-btn ons-btn-primary flex-1 text-xs font-bold py-2 inline-flex items-center justify-center gap-1.5"><svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg><span>Cetak Etiket Ini</span></button>
      </div>
    </div>`, '560px');
  };

  global.setEtiketBudPreset = (days) => {
    const ymd = (S() && S().witaYmd)
      ? S().witaYmd(Number(days || 30))
      : toLocalYmd_(new Date(Date.now() + Number(days || 30) * 86400000));
    const inp = document.getElementById('etBudInp');
    if (inp) {
      inp.value = ymd;
      global.refreshCartEtiketBox();
    }
  };

  global.refreshCartEtiketBox = () => {
    const j = (document.getElementById('etJenisSel') || {}).value || 'putih';
    const box = document.getElementById('etPreviewZone');
    if (box) { box.className = 'ons-etiket-box ' + j + ' space-y-1.5 text-center p-3 rounded-xl border'; }
    const p = (document.getElementById('etPasienInp') || {}).value || 'Pasien Umum';
    const ob = (document.getElementById('etItemSel') || {}).value || '';
    const at = (document.getElementById('etAturanInp') || {}).value || '';
    const budVal = (document.getElementById('etBudInp') || {}).value || '';
    let budFmt = '-';
    if (budVal) {
      try {
        budFmt = new Date(budVal + 'T00:00:00+08:00').toLocaleDateString('id-ID', { timeZone: 'Asia/Makassar' });
      } catch (e) { budFmt = budVal; }
    }
    const todayId = _witaFormatDateId(new Date());
    if (document.getElementById('etPrevSub')) document.getElementById('etPrevSub').innerHTML = `<span>Pasien: <b>${S().esc(p)}</b></span><span class="font-mono-num">${todayId}</span>`;
    if (document.getElementById('etPrevObat')) document.getElementById('etPrevObat').textContent = ob;
    if (document.getElementById('etPrevAturan')) document.getElementById('etPrevAturan').textContent = at;
    if (document.getElementById('etPrevBud')) document.getElementById('etPrevBud').innerHTML = `Batas Waktu Penggunaan (BUD): <span class="underline font-black text-rose-700">${budFmt}</span>`;
    if (document.getElementById('etPrevFooter')) document.getElementById('etPrevFooter').textContent = j === 'biru' ? 'PERHATIAN: OBAT LUAR • TIDAK UNTUK DITELAN' : 'OBAT DALAM • SEMOGA LEKAS SEMBUH';
  };
  global.addPosItemById = (idObat) => {
    posSubTab = 'kasir';
    if (S().AppState.subTabs) S().AppState.subTabs.pos = 'kasir';
    if (typeof global.renderActiveView === 'function') global.renderActiveView();
    if (typeof global.syncNavHighlight === 'function') global.syncNavHighlight();
    global.posSelectProduct(idObat);
  };

  let _posSearchDebounceTimer = null;
  global.onPosSearch = (v) => {
    S().AppState.posSearchQ = v;
    const clrBtn = document.getElementById('posSearchClearBtn');
    if (clrBtn) clrBtn.classList.toggle('hidden', !String(v || '').trim());
    if (_posSearchDebounceTimer) clearTimeout(_posSearchDebounceTimer);
    _posSearchDebounceTimer = setTimeout(() => {
      syncPosCatalogDomOnly();
    }, 70);
  };

  global.clearPosSearchInput = () => {
    if (_posSearchDebounceTimer) clearTimeout(_posSearchDebounceTimer);
    S().AppState.posSearchQ = '';
    posCatalogLimit = 36;
    const inp = document.getElementById('posSearchInput');
    if (inp) { inp.value = ''; inp.focus(); }
    syncPosCatalogDomOnly();
  };

  global.posAddFirstMatch = () => {
    if (_posSearchDebounceTimer) {
      clearTimeout(_posSearchDebounceTimer);
      _posSearchDebounceTimer = null;
    }
    const inpLive = document.getElementById('posSearchInput');
    const rawQ = String(S().AppState.posSearchQ || (inpLive && inpLive.value) || '').trim();
    if (!rawQ) return;
    const q = rawQ.toLowerCase();
    let targetOb = null;
    if (global.ONSBarcode && typeof global.ONSBarcode.matchProductByBarcode === 'function') {
      const barHit = global.ONSBarcode.matchProductByBarcode(rawQ, S().AppState.masterObat, S().AppState.stokBatch);
      if (barHit && barHit.obat) targetOb = barHit.obat;
    }
    if (!targetOb) {
      targetOb = S().AppState.masterObat.find((o) =>
        String(o.kode_kfa || '').toLowerCase() === q ||
        String(o.id_obat || '').toLowerCase() === q ||
        String(o.nama_dagang || '').toLowerCase() === q
      );
    }
    if (!targetOb) {
      const list = getFilteredPosCatalog();
      targetOb = list.find((o) => S().getSellableStok(o.id_obat) > 0) || list[0];
    }
    if (targetOb) {
      S().AppState.posSearchQ = '';
      const inp = document.getElementById('posSearchInput');
      if (inp) inp.value = '';
      syncPosCatalogDomOnly();
      global.posSelectProduct(targetOb.id_obat);
    } else {
      playPosBeep('err');
      global.toast('Obat/barcode "' + rawQ + '" tidak ditemukan.', 'warn');
    }
  };

  const POS_CARTS_LS_PREFIX = 'ONS_POS_CARTS_V1';
  let _posCartActiveScope = '';

  function _getPosCartScopeKey() {
    const st = S() && S().AppState;
    if (!st || !st.user) return '';
    const uid = String(st.user.id_user || st.user.username || '').trim();
    if (!uid) return '';
    const cab = String(st.cabangId || 'ONS-01').trim() || 'ONS-01';
    return `${POS_CARTS_LS_PREFIX}::${uid}::${cab}`;
  }

  function _canOverridePosPricePos() {
    if (S() && typeof S().canOverridePosPrice === 'function') return S().canOverridePosPrice();
    const r = (S() && typeof S().getRole === 'function') ? S().getRole() : ((S() && S().AppState && S().AppState.user && S().AppState.user.role) || '');
    if (r === 'Pemilik' || r === 'APJ') return true;
    const cfg = (S() && typeof S().getStoreSettings === 'function') ? S().getStoreSettings() : {};
    return Boolean(cfg && cfg.cegah_ubah_harga_non_admin === false);
  }

  function _isDefaultPosChannel(ch) {
    const val = String(ch || '').trim();
    return val === '' || val === 'Toko Fisik' || val === 'Offline' || val === 'Toko Fisik / Langsung';
  }

  function _createDefaultPosCart(num, customLabel, heldNote) {
    const nowTime = _witaHmPos(new Date());
    return {
      id: 'K' + (num || 1),
      label: customLabel || ('Pelanggan #' + (num || 1)),
      channel: 'Toko Fisik',
      sales_nama: '',
      kode_eksternal: '',
      catatan: '',
      tgl_transaksi: '',
      id_member: 'UMUM',
      tier_harga: 'UMUM',
      pelanggan_nama: '',
      items: [],
      diskon_global: 0,
      held_note: heldNote || '',
      held_at: customLabel ? nowTime : ''
    };
  }

  function _isDefaultEmptyPosCartList(carts) {
    if (!Array.isArray(carts) || !carts.length) return true;
    if (carts.length > 1) return false;
    const c = carts[0] || {};
    return (!Array.isArray(c.items) || c.items.length === 0)
      && !c.held_at
      && !c.held_note
      && (!c.id_member || c.id_member === 'UMUM')
      && (!c.diskon_mode || c.diskon_mode === 'RP')
      && !Number(c.diskon_global || 0)
      && !Number(c.diskon_input || 0)
      && !Number(c.biaya_servis || 0)
      && !Number(c.biaya_embalase || 0)
      && !Number(c.ongkos_kirim || 0)
      && !Number(c.biaya_lainnya || 0)
      && !c.dokter_nama
      && !c.pelanggan_nama
      && !String(c.sales_nama || '').trim()
      && _isDefaultPosChannel(c.channel)
      && !String(c.kode_eksternal || '').trim()
      && !String(c.catatan || '').trim()
      && !String(c.tgl_transaksi || '').trim();
  }

  function _savePosCartsSafe() {
    if (typeof global.posSaveCarts === 'function') return global.posSaveCarts();
    return false;
  }

  global.posSaveCarts = () => {
    const st = S() && S().AppState;
    if (st && st._isLocalBackupPreview) return false;
    const key = _getPosCartScopeKey();
    if (!key || !st || typeof localStorage === 'undefined') return false;
    try {
      _posCartActiveScope = key;
      const carts = Array.isArray(st.carts) && st.carts.length ? st.carts : [_createDefaultPosCart(1)];
      if (_isDefaultEmptyPosCartList(carts)) {
        localStorage.removeItem(key);
        return true;
      }
      const activeIdx = Math.max(0, Math.min(Number.isInteger(st.activeCartIdx) ? st.activeCartIdx : 0, carts.length - 1));
      localStorage.setItem(key, JSON.stringify({
        version: 1,
        saved_at: new Date().toISOString(),
        user_id: String((st.user && (st.user.id_user || st.user.username)) || '').trim(),
        cabang_id: String(st.cabangId || 'ONS-01').trim() || 'ONS-01',
        activeCartIdx: activeIdx,
        carts
      }));
      return true;
    } catch (_) {
      return false;
    }
  };

  global.posRestoreCarts = (opts) => {
    const key = _getPosCartScopeKey();
    const st = S() && S().AppState;
    if (!key || !st) return false;
    const isPreview = Boolean(st._isLocalBackupPreview);
    const hasPreviewStorage = Boolean(isPreview && st._previewBackupStorage && typeof st._previewBackupStorage === 'object');
    if (!isPreview && typeof localStorage === 'undefined') return false;
    const force = Boolean((opts && opts.force) || st._forcePosCartRestore);
    if (st._forcePosCartRestore) st._forcePosCartRestore = false;
    if (!force && !_isDefaultEmptyPosCartList(st.carts)) {
      _posCartActiveScope = key;
      return false;
    }
    try {
      const raw = isPreview
        ? ((hasPreviewStorage && Object.prototype.hasOwnProperty.call(st._previewBackupStorage, key) && st._previewBackupStorage[key] !== null && st._previewBackupStorage[key] !== undefined)
            ? String(st._previewBackupStorage[key])
            : null)
        : localStorage.getItem(key);
      _posCartActiveScope = key;
      if (!raw) {
        if (force) {
          st.carts = [_createDefaultPosCart(1)];
          st.activeCartIdx = 0;
        }
        return false;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.carts) || !parsed.carts.length) {
        if (force) {
          st.carts = [_createDefaultPosCart(1)];
          st.activeCartIdx = 0;
        }
        return false;
      }
      const expectedUid = String((st.user && (st.user.id_user || st.user.username)) || '').trim();
      const expectedCab = String(st.cabangId || 'ONS-01').trim() || 'ONS-01';
      if (String(parsed.user_id || '').trim() !== expectedUid || String(parsed.cabang_id || 'ONS-01').trim() !== expectedCab) {
        if (force) {
          st.carts = [_createDefaultPosCart(1)];
          st.activeCartIdx = 0;
        }
        return false;
      }
      const cleanCarts = parsed.carts.map((c, idx) => {
        const normCart = Object.assign(_createDefaultPosCart(idx + 1), c || {}, {
          items: Array.isArray(c && c.items) ? c.items : []
        });
        _syncPosCartDiscBounds(normCart);
        return normCart;
      });
      st.carts = cleanCarts;
      st.activeCartIdx = Math.max(0, Math.min(Number(parsed.activeCartIdx || 0), cleanCarts.length - 1));
      return true;
    } catch (_) {
      if (force) {
        st.carts = [_createDefaultPosCart(1)];
        st.activeCartIdx = 0;
      }
      return false;
    }
  };

  function _reservedOtherCartsBaseQty(activeCart, idObat) {
    if (!idObat) return 0;
    const st = S() && S().AppState;
    const carts = (st && Array.isArray(st.carts)) ? st.carts : [];
    const idx = activeCart ? carts.indexOf(activeCart) : (st && Number.isFinite(Number(st.activeCartIdx)) ? Number(st.activeCartIdx) : 0);
    if (S() && typeof S().getReservedOtherCartsQty === 'function') {
      return S().getReservedOtherCartsQty(idObat, idx >= 0 ? idx : activeCart);
    }
    return carts.reduce((sum, c) => {
      if (!c || c === activeCart) return sum;
      return sum + (c.items || []).reduce((cs, it) => {
        if (!it || it.id_obat !== idObat) return cs;
        return cs + Number(it.qty || 0) * Math.max(1, Number(it.faktor_konversi || 1));
      }, 0);
    }, 0);
  }

  function _getPosAvailableSellableStok(idObat, activeCart) {
    const st = S() && S().AppState;
    const carts = (st && Array.isArray(st.carts)) ? st.carts : [];
    const refCart = activeCart || getPosActiveCart();
    if (S() && typeof S().getAvailableSellableStokForCart === 'function') {
      const idx = refCart ? carts.indexOf(refCart) : (st && Number.isFinite(Number(st.activeCartIdx)) ? Number(st.activeCartIdx) : 0);
      return S().getAvailableSellableStokForCart(idObat, idx >= 0 ? idx : refCart);
    }
    const rawSell = S().getSellableStok(idObat);
    const otherBase = _reservedOtherCartsBaseQty(refCart, idObat);
    return Math.max(0, rawSell - otherBase);
  }

  function _cartBaseQtyForObat(cart, idObat, skipIdx, opts) {
    const ownBase = ((cart && cart.items) || []).reduce((sum, it, i) => {
      if (i === skipIdx || !it || it.id_obat !== idObat) return sum;
      return sum + Number(it.qty || 0) * Math.max(1, Number(it.faktor_konversi || 1));
    }, 0);
    const includeAllCarts = !opts || opts.includeAllCarts !== false;
    return ownBase + (includeAllCarts ? _reservedOtherCartsBaseQty(cart, idObat) : 0);
  }

  function _repriceCartItem(obat, it, tierMode) {
    if (!obat || !it) return;
    const baseSat = String(obat.satuan_1 || obat.satuan_dasar || 'Unit').trim();
    const satSed = String(obat.satuan_2 !== undefined ? obat.satuan_2 : (obat.satuan_sedang || '')).trim();
    const satBes = String(obat.satuan_3 !== undefined ? obat.satuan_3 : (obat.satuan_besar || '')).trim();
    const rSed = satSed ? Math.max(1, Number(obat.rasio_2 !== undefined ? obat.rasio_2 : (obat.rasio_sedang || 1))) : 1;
    const rBes = satBes ? Math.max(1, Number(obat.rasio_3 !== undefined ? obat.rasio_3 : (obat.rasio_besar || 1))) : 1;

    const reqTier = String(tierMode || 'UMUM').toUpperCase();
    const umumBase = Number(obat.harga_jual_1 !== undefined && obat.harga_jual_1 !== '' ? obat.harga_jual_1 : (obat.harga_umum || 0));
    const curSelSat = String(it.satuan || baseSat).trim().toLowerCase();
    const curFactor = (satBes && curSelSat === satBes.toLowerCase() && rBes > 1) ? rBes : ((satSed && curSelSat === satSed.toLowerCase() && rSed > 1) ? rSed : 1);
    const curBaseQty = Math.max(1, Number(it.qty || 1)) * curFactor;

    let appliedTier = 'UMUM';
    let effBase = umumBase;
    let isGrosirAuto = false;
    if (reqTier === 'FASKES' && Number(obat.harga_faskes || 0) > 0) {
      effBase = Number(obat.harga_faskes);
      appliedTier = 'FASKES';
    } else if (reqTier === 'GROSIR' && Number(obat.harga_grosir || 0) > 0 && curBaseQty >= Math.max(1, Number(obat.min_qty_grosir || 1))) {
      effBase = Number(obat.harga_grosir);
      appliedTier = 'GROSIR';
      isGrosirAuto = true;
    } else if (reqTier === 'MEMBER' && Number(obat.harga_member || 0) > 0) {
      effBase = Number(obat.harga_member);
      appliedTier = 'MEMBER';
    }

    const hrg1 = effBase;
    const defHrgSed = (satSed && rSed > 1) ? Math.round(hrg1 * rSed) : 0;
    const defHrgBes = (satBes && rBes > 1) ? Math.round(hrg1 * rBes) : 0;
    const stdHrg2 = satSed ? Number(obat.harga_jual_2 !== undefined && obat.harga_jual_2 !== '' ? obat.harga_jual_2 : (obat.harga_sedang !== undefined && obat.harga_sedang !== '' ? obat.harga_sedang : (obat.harga_strip || 0))) : 0;
    const stdHrg3 = satBes ? Number(obat.harga_jual_3 !== undefined && obat.harga_jual_3 !== '' ? obat.harga_jual_3 : (obat.harga_besar !== undefined && obat.harga_besar !== '' ? obat.harga_besar : (obat.harga_box || 0))) : 0;
    const hrg2 = appliedTier === 'UMUM' ? (stdHrg2 > 0 ? stdHrg2 : defHrgSed) : (stdHrg2 > 0 ? Math.min(stdHrg2, defHrgSed) : defHrgSed);
    const hrg3 = appliedTier === 'UMUM' ? (stdHrg3 > 0 ? stdHrg3 : defHrgBes) : (stdHrg3 > 0 ? Math.min(stdHrg3, defHrgBes) : defHrgBes);

    const uOpts = [];
    uOpts.push({
      label: baseSat,
      faktor: 1,
      harga: hrg1,
      displayText: `Satuan 1: ${baseSat} (${S().rp(hrg1)})`
    });

    if (satSed && satSed.toLowerCase() !== baseSat.toLowerCase() && rSed > 1) {
      uOpts.push({
        label: satSed,
        faktor: rSed,
        harga: hrg2,
        displayText: `Satuan 2: ${satSed} (${rSed} ${baseSat} • ${S().rp(hrg2)})`
      });
    }

    if (satBes && satBes.toLowerCase() !== baseSat.toLowerCase() && satBes.toLowerCase() !== satSed.toLowerCase() && rBes > 1) {
      uOpts.push({
        label: satBes,
        faktor: rBes,
        harga: hrg3,
        displayText: `Satuan 3: ${satBes} (${rBes} ${baseSat} • ${S().rp(hrg3)})`
      });
    }

    it.unitOptions = uOpts;

    // Reprice current selected unit
    const curSat = String(it.satuan || baseSat).trim();
    let chosen = uOpts.find((u) => u.label.toLowerCase() === curSat.toLowerCase());
    if (!chosen) {
      chosen = uOpts[0];
      it.satuan = chosen.label;
    }
    it.satuan = chosen.label;
    it.faktor_konversi = chosen.faktor;
    it.harga_katalog = chosen.harga;
    const keepManualPrice = Boolean(
      it.harga_manual &&
      Number.isFinite(Number(it.harga_override)) &&
      _canOverridePosPricePos() &&
      String(it.harga_manual_satuan || chosen.label).toLowerCase() === chosen.label.toLowerCase()
    );
    if (keepManualPrice) {
      it.harga_jual = Math.max(0, Number(it.harga_override));
    } else {
      if (!_canOverridePosPricePos() && it.harga_manual) {
        it.harga_manual = false;
        delete it.harga_override;
        delete it.harga_manual_satuan;
      }
      it.harga_jual = chosen.harga;
    }
    it.tier_applied = appliedTier;
    if (it.diskon_item !== undefined) {
      const maxLineGross = Math.max(0, Number(it.harga_jual || 0) * Number(it.qty || 0));
      it.diskon_item = Math.min(maxLineGross, Math.max(0, Number(it.diskon_item || 0)));
    }

    return { harga: it.harga_jual, tierApplied: appliedTier, isGrosirAuto };
  }
  window._repriceCartItem = _repriceCartItem;

  global.onPosMemberChange = (memberId) => {
    const cart = S().AppState.carts[S().AppState.activeCartIdx];
    if (!cart) return;
    _markPosCartMutated(cart);
    cart.id_member = memberId || 'UMUM';
    if (cart.tier_harga !== 'GROSIR' && cart.tier_harga !== 'FASKES') {
      cart.tier_harga = cart.id_member !== 'UMUM' ? 'MEMBER' : 'UMUM';
    }
    const mode = cart.tier_harga || 'UMUM';
    cart.items.forEach((it) => {
      const ob = S().AppState.masterObat.find((o) => o.id_obat === it.id_obat);
      _repriceCartItem(ob, it, mode);
    });
    _syncPosCartDiscBounds(cart);
    _savePosCartsSafe();
    global.renderActiveView();
  };

  global.setPosPriceTier = (tierMode) => {
    if (!_canOverridePosPricePos()) {
      global.toast('Akses dibatasi: Ubah tier/harga jual oleh non-admin dinonaktifkan oleh pengaturan apotek.', 'warn');
      return false;
    }
    const cart = S().AppState.carts[S().AppState.activeCartIdx];
    if (!cart) return false;
    _markPosCartMutated(cart);
    cart.tier_harga = String(tierMode || 'UMUM').toUpperCase();
    cart.items.forEach((it) => {
      it.harga_manual = false;
      delete it.harga_override;
      delete it.harga_manual_satuan;
      const ob = S().AppState.masterObat.find((o) => o.id_obat === it.id_obat);
      _repriceCartItem(ob, it, cart.tier_harga);
    });
    _syncPosCartDiscBounds(cart);
    _savePosCartsSafe();
    global.toast('Tier harga keranjang diubah ke: ' + cart.tier_harga, 'info');
    global.renderActiveView();
    return true;
  };

  global.applyNearEdDiscountToItem = (idx) => {
    const cart = S().AppState.carts[S().AppState.activeCartIdx];
    const it = cart && cart.items[idx];
    if (!it) return;
    _markPosCartMutated(cart);
    const info = S().getNearEdBatchInfo ? S().getNearEdBatchInfo(it.id_obat, 90) : { hasNearEd: false, suggestedDiscPct: 10 };
    const pct = info.suggestedDiscPct || 10;
    const gross = Number(it.harga_jual || 0) * Number(it.qty || 1);
    it.diskon_item = Math.round((gross * pct) / 100);
    _syncPosCartDiscBounds(cart);
    _savePosCartsSafe();
    global.toast('Promo Near-ED ' + pct + '% diterapkan untuk ' + it.nama_dagang + ' (-' + S().rp(it.diskon_item) + ')', 'ok');
    global.renderActiveView();
  };

  global.posQuickCheckoutShortcut = (metode) => {
    const cart = S().AppState.carts[S().AppState.activeCartIdx];
    if (!cart || !cart.items.length) {
      global.toast('Keranjang POS masih kosong.', 'warn');
      return;
    }
    const tots = computePosCartTotals(cart);
    global.openPosCheckoutModal(metode || 'TUNAI', tots.grandTotal);
  };

  global.openBranchCompareDrawer = (idObat) => {
    const st = S().AppState;
    const sId = String(idObat != null ? idObat : '').trim();
    const obat = (st.masterObat || []).find((o) => String(o.id_obat).trim() === sId);
    if (!obat) return;
    const multiOn = S().isMultiBranchEnabled ? S().isMultiBranchEnabled() : false;
    const cmp = (st.branchStockCompare && st.branchStockCompare.items) || [];
    const entry = cmp.find((x) => String(x.id_obat).trim() === sId);
    const branches = (S().getActiveBranches && S().getActiveBranches()) || ['ONS-01'];
    const perCb = (entry && entry.stok_per_cabang) || {};
    if (!entry) perCb[st.cabangId || 'ONS-01'] = S().getSellableStok(sId);
    S().openDrawer(`<div class="p-5 space-y-4 text-xs">
      <div class="flex items-start justify-between gap-2 border-b pb-3" style="border-color:var(--ons-border)">
        <div>
          <span class="badge-bpom bpom-terbatas">${multiOn ? 'MULTI-CABANG' : 'STOK OUTLET AKTIF'}</span>
          <h3 class="font-extrabold text-base mt-1">${S().esc(obat.nama_dagang)}</h3>
          <div style="color:var(--ons-text-soft)">${S().esc(obat.zat_aktif)} &bull; Rak ${S().esc(obat.rak_lokasi || '-')}</div>
        </div>
        <button type="button" onclick="ONSStore.closeDrawer()" aria-label="Tutup panel" class="text-2xl px-1">&times;</button>
      </div>
      <div class="space-y-2">
        ${branches.map((br) => {
          const qty = br === (st.cabangId || 'ONS-01') ? S().getSellableStok(idObat) : Number(perCb[br] || 0);
          return `<div class="p-3 rounded-xl border flex items-center justify-between" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
            <div>
              <div class="font-bold">${S().esc(S().getBranchLabel ? S().getBranchLabel(br) : br)} <span class="font-mono-num text-[10px]" style="color:var(--ons-text-soft)">(${S().esc(br)})</span> ${br === (st.cabangId || 'ONS-01') ? '<span class="badge-bpom bpom-bebas text-[9px] ml-1">AKTIF</span>' : ''}</div>
              <div class="text-[11px]" style="color:var(--ons-text-soft)">Stok siap jual (FEFO non-ED)</div>
            </div>
            <div class="text-base font-extrabold font-mono-num ${qty > 0 ? 'text-emerald-600' : 'text-red-500'}">${qty} ${S().esc(obat.satuan_dasar)}</div>
          </div>`;
        }).join('')}
      </div>
      <div class="flex gap-2 pt-2">
        ${multiOn
          ? `<button onclick="ONSStore.closeDrawer();navigateView('gudang','transfer');" class="ons-btn ons-btn-primary flex-1 text-xs">Buat Mutasi Antar-Cabang</button>`
          : `<button onclick="ONSStore.closeDrawer();navigateView('gudang','batch');" class="ons-btn ons-btn-primary flex-1 text-xs">Cek Stok Batch &amp; Faktur PBF</button>`}
        <button onclick="ONSStore.closeDrawer()" class="ons-btn ons-btn-ghost text-xs">Tutup</button>
      </div>
    </div>`, '460px');
  };

  let _posConfirmDraft = null;

  global.posSelectProduct = (idObat, presetOpts) => {
    S().AppState.posSearchQ = '';
    const inp = document.getElementById('posSearchInput');
    if (inp) inp.value = '';
    syncPosCatalogDomOnly();
    global.openPosConfirmAddItemModal(idObat, presetOpts);
  };

  function _openPosItemFormModal(mode, payload) {
    const st = S().AppState;
    const isEdit = mode === 'edit';
    const cart = getPosActiveCart();
    if (!cart) return;
    const editIdx = isEdit ? Number(payload.idx) : -1;
    const existingItem = isEdit ? cart.items[editIdx] : null;
    const idObat = isEdit ? (existingItem && existingItem.id_obat) : payload.idObat;
    const obat = st.masterObat.find((o) => o.id_obat === idObat);
    if (!obat) return;

    const allowNeg = Boolean(S().getStoreSettings && S().getStoreSettings().allow_negative_stock);
    const sellStok = S().getSellableStok(idObat);
    const baseSat = String(obat.satuan_1 || obat.satuan_dasar || 'Tablet').trim();
    if (!isEdit && !allowNeg && sellStok <= 0) {
      playPosBeep('err');
      global.toast('Stok layak jual ' + obat.nama_dagang + ' habis atau kadaluarsa (diblokir FEFO).', 'err');
      return;
    }
    const otherBase = _cartBaseQtyForObat(cart, idObat, isEdit ? editIdx : -1);
    const remBase = Math.max(0, sellStok - otherBase);
    if (!allowNeg && remBase <= 0) {
      playPosBeep('err');
      global.toast(sellStok <= 0
        ? ('Stok layak jual ' + obat.nama_dagang + ' habis atau kadaluarsa (diblokir FEFO).')
        : ('Seluruh stok layak jual ' + obat.nama_dagang + ' (' + sellStok + ' ' + baseSat + ') sudah berada di keranjang.'), 'warn');
      return;
    }

    const tierMode = cart.tier_harga || (cart.id_member !== 'UMUM' ? 'MEMBER' : 'UMUM');
    const dummy = {
      satuan: isEdit ? existingItem.satuan : ((payload && payload.satuan) || baseSat),
      qty: isEdit ? Number(existingItem.qty || 1) : Number((payload && payload.qty) || 1)
    };
    _repriceCartItem(obat, dummy, tierMode);
    const unitOptions = dummy.unitOptions && dummy.unitOptions.length
      ? dummy.unitOptions
      : [{ label: baseSat, faktor: 1, harga: Number(obat.harga_umum || 0), displayText: `Satuan 1: ${baseSat} (${S().rp(obat.harga_umum || 0)})` }];

    const nearest = S().getNearestSellableBatch(idObat);
    const nearEdDaysPos = Math.max(1, Number((S().getStoreSettings && S().getStoreSettings().min_ed_jual_bulan) || 3)) * 30;
    const nearInfo = S().getNearEdBatchInfo ? S().getNearEdBatchInfo(idObat, nearEdDaysPos) : { hasNearEd: false };
    const seeCost = S().canSeeFinancialCost ? S().canSeeFinancialCost() : false;
    const canOverridePrice = _canOverridePosPricePos();
    const hppBase = Number((nearest && nearest.hpp_beli) || obat.hpp_avg || obat.hpp_terakhir || 0);

    let initOpt = unitOptions.find((u) => u.label.toLowerCase() === String(dummy.satuan || '').toLowerCase()) || unitOptions[0];
    if (!isEdit && !allowNeg && initOpt.faktor > remBase) {
      initOpt = unitOptions.find((u) => u.faktor <= remBase) || unitOptions[0];
    }

    const reqInitQty = Math.max(1, Number((payload && payload.qty) || 1));
    const hasExistingManual = Boolean(isEdit && existingItem && existingItem.harga_manual && canOverridePrice && existingItem.harga_jual !== undefined);
    _posConfirmDraft = {
      mode,
      editIdx,
      idObat,
      obat,
      tierMode,
      unitOptions,
      selectedLabel: initOpt.label,
      qty: isEdit ? Number(existingItem.qty || 1) : (allowNeg ? reqInitQty : Math.max(1, Math.min(Math.max(1, Math.floor(remBase / initOpt.faktor)), reqInitQty))),
      customPrice: hasExistingManual ? Number(existingItem.harga_jual) : null,
      canOverridePrice,
      discMode: 'RP',
      discVal: isEdit ? Number(existingItem.diskon_item || 0) : 0,
      aturanPakai: isEdit ? String(existingItem.aturan_pakai || '') : String((payload && payload.aturan_pakai) || ''),
      remBase,
      sellStok,
      baseSat,
      hppBase,
      seeCost,
      allowNeg
    };

    S().openModal(`<form onsubmit="event.preventDefault();window.confirmPosAddItemModal();" class="p-4 sm:p-5 space-y-3">
      <div class="pb-2.5 border-b" style="border-color:var(--ons-border)">
        <div class="min-w-0 space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="badge-bpom bpom-terbatas text-xs">${isEdit ? 'UBAH ITEM KERANJANG' : 'KONFIRMASI ITEM KASIR'}</span>
            ${S().bpomBadge(obat.golongan_bpom)}
          </div>
          <h3 class="font-extrabold text-base sm:text-lg leading-snug" style="color:var(--ons-text-main)">${S().esc(obat.nama_dagang)}</h3>
          <div class="text-xs flex flex-wrap items-center gap-x-2.5 gap-y-0.5" style="color:var(--ons-text-soft)">
            <span>Zat Aktif: <b>${S().esc(obat.zat_aktif || '-')}</b></span>
            <span>&bull; Rak: <b>${S().esc(obat.rak_lokasi || '-')}</b></span>
            ${nearest ? `<span>&bull; Batch FEFO: <b class="font-mono-num">${S().esc(nearest.no_batch)}</b> (ED ${S().formatEd(nearest.tgl_kadaluarsa)})</span>` : ''}
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
        <span>Stok Siap Jual Tersisa: <b class="font-mono-num text-emerald-600 dark:text-emerald-400 text-sm">${remBase} ${S().esc(baseSat)}</b></span>
        ${otherBase > 0 ? `<span style="color:var(--ons-text-soft)">Sudah di keranjang: <b class="font-mono-num">${otherBase} ${S().esc(baseSat)}</b></span>` : ''}
      </div>

      <!-- 1. Pilih Satuan Pembelian -->
      <div class="space-y-1.5">
        <label class="ons-form-label">1. Pilih Satuan Pembelian</label>
        <div id="posModalUnitCards" class="grid grid-cols-1 ${unitOptions.length > 1 ? 'sm:grid-cols-2' : ''} gap-2">
          ${unitOptions.map((u) => {
            const availUnitQty = Math.floor(remBase / u.faktor);
            const isActive = u.label === _posConfirmDraft.selectedLabel;
            const disabledUnit = !allowNeg && availUnitQty < 1;
            return `<button type="button" data-unit-label="${S().esc(u.label)}" onclick="window._posModalSelectUnit('${S().escJs(u.label)}')" ${disabledUnit ? 'disabled' : ''} class="text-left p-2.5 rounded-xl border-2 transition-all flex items-center justify-between gap-2 ${isActive ? 'border-blue-600 bg-blue-500/10 ring-2 ring-blue-500/20' : 'border-slate-200 dark:border-slate-700 hover:border-blue-400'} ${disabledUnit ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'}">
              <div class="min-w-0">
                <div class="font-extrabold text-sm" style="color:var(--ons-text-main)">${S().esc(u.label)}</div>
                <div class="text-xs" style="color:var(--ons-text-soft)">${u.faktor > 1 ? `1 ${S().esc(u.label)} = ${u.faktor} ${S().esc(baseSat)}` : 'Satuan dasar'} &bull; ${allowNeg ? `Tersedia: ${Math.max(0, availUnitQty)} (Minus OK)` : `Maks: ${Math.max(0, availUnitQty)}`}</div>
              </div>
              <div data-unit-price="${S().esc(u.label)}" class="text-right shrink-0 font-mono-num font-extrabold text-sm text-blue-600 dark:text-sky-400">${S().rp(u.harga)}</div>
            </button>`;
          }).join('')}
        </div>
      </div>

      <!-- 2. Jumlah & Aturan Pakai -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="space-y-1">
          <label class="ons-form-label" for="posConfirmQtyInp">2. Jumlah Pembelian</label>
          <div class="flex items-center gap-2">
            <button type="button" onclick="window._posModalStepQty(-1)" class="ons-btn ons-btn-ghost px-3.5 font-extrabold text-base" aria-label="Kurangi jumlah">&minus;</button>
            <input id="posConfirmQtyInp" type="number" min="1" step="1" class="ons-input text-center font-mono-num text-base font-extrabold" value="${_posConfirmDraft.qty}" oninput="window._posModalSetQty(this.value)"/>
            <button type="button" onclick="window._posModalStepQty(1)" class="ons-btn ons-btn-ghost px-3.5 font-extrabold text-base" aria-label="Tambah jumlah">+</button>
          </div>
        </div>
        <div class="space-y-1">
          <label class="ons-form-label" for="posConfirmSignaSel">Aturan Pakai / Signa (Opsional)</label>
          <select id="posConfirmSignaSel" class="ons-select text-xs sm:text-sm" onchange="window._posModalSetSigna(this.value)">
            ${['', '3 x 1 Sesudah Makan', '3 x 1 Sebelum Makan', '2 x 1 Sesudah Makan', '1 x 1 Malam Hari', '1 x 1 Pagi Hari', 'Oles Tipis 2x Sehari (Obat Luar)'].map((opt) => `<option value="${S().esc(opt)}" ${_posConfirmDraft.aturanPakai === opt ? 'selected' : ''}>${opt || '-- Pilih Aturan Pakai --'}</option>`).join('')}
          </select>
        </div>
      </div>

      <!-- 3. Harga Jual & Diskon Item -->
      <div class="p-3 rounded-2xl border space-y-2.5" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style="border-color:var(--ons-border)">
          <div>
            <label class="ons-form-label mb-0" for="posConfirmPriceInp">Harga Jual / Satuan</label>
            <div class="text-[11px]" style="color:var(--ons-text-soft)">${_posConfirmDraft.canOverridePrice ? 'Pemilik / APJ dapat menyesuaikan harga jual satuan di sini.' : 'Dikunci oleh kebijakan toko (cegah_ubah_harga_non_admin).'}</div>
          </div>
          <input id="posConfirmPriceInp" type="number" min="0" step="100" value="${_posConfirmDraft.customPrice !== null ? _posConfirmDraft.customPrice : Number(initOpt.harga || 0)}" ${_posConfirmDraft.canOverridePrice ? '' : 'disabled readonly'} oninput="window._posModalSetPrice(this.value)" class="ons-input font-mono-num text-right text-sm font-bold w-36 ${_posConfirmDraft.canOverridePrice ? '' : 'opacity-65 cursor-not-allowed'}"/>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <label class="ons-form-label mb-0" for="posConfirmDiscInp">3. Diskon Per Item (Opsional)</label>
          <div class="inline-flex rounded-xl p-0.5 border bg-white dark:bg-slate-900" style="border-color:var(--ons-border)">
            <button type="button" id="posDiscModeRpBtn" onclick="window._posModalSetDiscMode('RP')" class="px-3 py-1 rounded-lg text-xs font-bold transition bg-blue-600 text-white">Nominal (Rp)</button>
            <button type="button" id="posDiscModePctBtn" onclick="window._posModalSetDiscMode('PCT')" class="px-3 py-1 rounded-lg text-xs font-bold transition text-slate-600 dark:text-slate-300">Persentase (%)</button>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div class="relative flex-1 min-w-[160px]">
            <input id="posConfirmDiscInp" type="number" min="0" step="any" class="ons-input font-mono-num text-sm font-bold" value="${_posConfirmDraft.discVal || ''}" placeholder="0 (tanpa diskon)" oninput="window._posModalSetDiscVal(this.value)"/>
          </div>
          ${nearInfo.hasNearEd ? `<button type="button" onclick="window._posModalApplyNearEd(${Number(nearInfo.suggestedDiscPct || 10)})" class="ons-btn ons-btn-amber text-xs py-1.5 px-3 font-bold">Promo Near-ED ${Number(nearInfo.suggestedDiscPct || 10)}%</button>` : ''}
        </div>
      </div>

      <!-- Ringkasan Harga Real-time -->
      <div id="posModalPriceSummary" class="p-3 rounded-2xl border space-y-1" style="border-color:var(--ons-primary);background:var(--ons-primary-tint)"></div>

      <div class="flex flex-wrap items-center justify-end gap-2.5 pt-1">
        <button type="button" onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost px-5">Batal</button>
        <button type="submit" class="ons-btn ons-btn-primary px-6 font-extrabold shadow-md">${isEdit ? 'Simpan Perubahan' : '+ Tambahkan ke Keranjang'}</button>
      </div>
    </form>`, '560px');

    _refreshPosConfirmModalUi();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        const qInp = document.getElementById('posConfirmQtyInp');
        if (qInp && typeof qInp.focus === 'function') {
          qInp.focus();
          if (typeof qInp.select === 'function') qInp.select();
        }
      });
    }
  }

  function _refreshPosConfirmModalUi() {
    const d = _posConfirmDraft;
    if (!d) return;
    let opt = d.unitOptions.find((u) => u.label === d.selectedLabel) || d.unitOptions[0];
    const allowNeg = Boolean((S().getStoreSettings && S().getStoreSettings().allow_negative_stock) || d.allowNeg);
    if (!allowNeg) {
      const maxQ = Math.max(1, Math.floor(d.remBase / opt.faktor));
      if (d.qty > maxQ) d.qty = maxQ;
    }
    if (d.qty < 1) d.qty = 1;
    const qEl = document.getElementById('posConfirmQtyInp');
    if (qEl && Number(qEl.value) !== d.qty) qEl.value = d.qty;

    if (d.obat) {
      const repriceProxy = { satuan: d.selectedLabel, qty: d.qty };
      _repriceCartItem(d.obat, repriceProxy, d.tierMode || 'UMUM');
      if (Array.isArray(repriceProxy.unitOptions) && repriceProxy.unitOptions.length) {
        d.unitOptions = repriceProxy.unitOptions;
        opt = d.unitOptions.find((u) => u.label === d.selectedLabel) || d.unitOptions[0];
      }
    }
    const catalogPrice = Number(opt.harga || 0);
    const unitPrice = (d.canOverridePrice && d.customPrice !== null && d.customPrice !== undefined && Number.isFinite(Number(d.customPrice)))
      ? Math.max(0, Number(d.customPrice))
      : catalogPrice;
    const priceEl = document.getElementById('posConfirmPriceInp');
    if (priceEl && document.activeElement !== priceEl && Number(priceEl.value) !== unitPrice) {
      priceEl.value = unitPrice;
    }

    const gross = unitPrice * d.qty;
    let discRp = d.discMode === 'PCT'
      ? Math.round((gross * Math.min(100, Math.max(0, Number(d.discVal || 0)))) / 100)
      : Math.max(0, Number(d.discVal || 0));
    if (discRp > gross) discRp = gross;
    const netTotal = Math.max(0, gross - discRp);
    const hppTotal = d.hppBase * d.qty * opt.faktor;
    const belowHpp = hppTotal > 0 && netTotal < hppTotal;

    const wrap = document.getElementById('posModalUnitCards');
    if (wrap) {
      Array.prototype.forEach.call(wrap.querySelectorAll('[data-unit-price]'), (prEl) => {
        const uLabel = prEl.getAttribute('data-unit-price');
        const matchedU = d.unitOptions.find((u) => u.label === uLabel);
        if (matchedU) prEl.textContent = S().rp(matchedU.harga);
      });
      Array.prototype.forEach.call(wrap.querySelectorAll('[data-unit-label]'), (btn) => {
        const isSel = btn.getAttribute('data-unit-label') === opt.label;
        btn.classList.toggle('border-blue-600', isSel);
        btn.classList.toggle('bg-blue-500/10', isSel);
        btn.classList.toggle('ring-2', isSel);
        btn.classList.toggle('ring-blue-500/20', isSel);
        btn.classList.toggle('border-slate-200', !isSel);
      });
    }
    const rpBtn = document.getElementById('posDiscModeRpBtn');
    const pctBtn = document.getElementById('posDiscModePctBtn');
    if (rpBtn && pctBtn) {
      rpBtn.className = 'px-3 py-1 rounded-lg text-xs font-bold transition ' + (d.discMode === 'RP' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300');
      pctBtn.className = 'px-3 py-1 rounded-lg text-xs font-bold transition ' + (d.discMode === 'PCT' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300');
    }

    const sumEl = document.getElementById('posModalPriceSummary');
    if (sumEl) {
      sumEl.innerHTML = `
        <div class="flex items-center justify-between text-xs" style="color:var(--ons-text-muted)">
          <span>Subtotal (${d.qty} ${S().esc(opt.label)} &times; ${S().rp(unitPrice)})</span>
          <span class="font-mono-num font-bold">${S().rp(gross)}</span>
        </div>
        <div class="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
          <span>Potongan Diskon Item</span>
          <span class="font-mono-num font-bold">-${S().rp(discRp)}</span>
        </div>
        <div class="flex items-center justify-between pt-2 border-t" style="border-color:rgba(37,99,235,0.2)">
          <span class="font-extrabold text-sm" style="color:var(--ons-text-main)">Total Bersih Item</span>
          <span class="font-mono-num text-xl font-black text-blue-600 dark:text-sky-400">${S().rp(netTotal)}</span>
        </div>
        ${belowHpp ? `<div class="text-xs font-bold text-rose-600 dark:text-rose-400 pt-1">&#9888; Harga jual akhir di bawah modal HPP (${d.seeCost ? S().rp(hppTotal) : 'minimum'}). Checkout memerlukan PIN APJ.</div>` : ''}
      `;
    }
  }

  global._posModalSelectUnit = (label) => {
    if (!_posConfirmDraft) return;
    _posConfirmDraft.selectedLabel = label;
    _posConfirmDraft.customPrice = null;
    _refreshPosConfirmModalUi();
  };
  global._posModalSetPrice = (val) => {
    if (!_posConfirmDraft) return;
    const opt = _posConfirmDraft.unitOptions.find((u) => u.label === _posConfirmDraft.selectedLabel) || _posConfirmDraft.unitOptions[0];
    const catalogPrice = Number((opt && opt.harga) || 0);
    if (!_canOverridePosPricePos()) {
      global.toast('Akses dibatasi: Ubah harga jual oleh non-admin dinonaktifkan oleh pengaturan apotek.', 'warn');
      _posConfirmDraft.customPrice = null;
      const priceEl = document.getElementById('posConfirmPriceInp');
      if (priceEl) priceEl.value = catalogPrice;
      _refreshPosConfirmModalUi();
      return false;
    }
    const parsed = Math.max(0, Math.round(Number(val || 0)));
    _posConfirmDraft.customPrice = Number.isFinite(parsed) ? parsed : catalogPrice;
    _refreshPosConfirmModalUi();
    return true;
  };
  global._posModalStepQty = (delta) => {
    if (!_posConfirmDraft) return;
    _posConfirmDraft.qty = Math.max(1, Number(_posConfirmDraft.qty || 1) + Number(delta || 0));
    _refreshPosConfirmModalUi();
  };
  global._posModalSetQty = (val) => {
    if (!_posConfirmDraft) return;
    _posConfirmDraft.qty = Math.max(1, parseInt(val, 10) || 1);
    _refreshPosConfirmModalUi();
  };
  global._posModalSetSigna = (val) => {
    if (_posConfirmDraft) _posConfirmDraft.aturanPakai = String(val || '').trim();
  };
  global._posModalSetDiscMode = (m) => {
    if (!_posConfirmDraft) return;
    _posConfirmDraft.discMode = m === 'PCT' ? 'PCT' : 'RP';
    _posConfirmDraft.discVal = 0;
    const dEl = document.getElementById('posConfirmDiscInp');
    if (dEl) dEl.value = '';
    _refreshPosConfirmModalUi();
  };
  global._posModalSetDiscVal = (val) => {
    if (!_posConfirmDraft) return;
    _posConfirmDraft.discVal = Math.max(0, Number(val || 0));
    _refreshPosConfirmModalUi();
  };
  global._posModalApplyNearEd = (pct) => {
    if (!_posConfirmDraft) return;
    _posConfirmDraft.discMode = 'PCT';
    _posConfirmDraft.discVal = Math.max(1, Number(pct || 10));
    const dEl = document.getElementById('posConfirmDiscInp');
    if (dEl) dEl.value = _posConfirmDraft.discVal;
    _refreshPosConfirmModalUi();
  };

  global.openPosConfirmAddItemModal = (idObat, presetOpts) => {
    _openPosItemFormModal('add', Object.assign({ idObat }, presetOpts || {}));
  };

  global.openPosEditItemModal = (idx) => {
    _openPosItemFormModal('edit', { idx });
  };

  global.confirmPosAddItemModal = () => {
    const d = _posConfirmDraft;
    if (!d) return;
    const opt = d.unitOptions.find((u) => u.label === d.selectedLabel) || d.unitOptions[0];
    const qty = Math.max(1, Math.floor(Number(d.qty) || 1));
    const catalogPrice = Number(opt.harga || 0);
    const hasCustomPrice = d.customPrice !== null && d.customPrice !== undefined && Math.abs(Number(d.customPrice) - catalogPrice) > 0;
    if (hasCustomPrice && !_canOverridePosPricePos()) {
      global.toast('Akses dibatasi: Perubahan harga jual oleh non-admin dinonaktifkan.', 'warn');
      return false;
    }
    const effectivePrice = (hasCustomPrice && _canOverridePosPricePos()) ? Math.max(0, Math.round(Number(d.customPrice))) : catalogPrice;
    const gross = effectivePrice * qty;
    let discRp = d.discMode === 'PCT'
      ? Math.round((gross * Math.min(100, Math.max(0, Number(d.discVal || 0)))) / 100)
      : Math.max(0, Number(d.discVal || 0));
    if (discRp > gross) discRp = gross;

    if (d.mode === 'edit') {
      const cart = getPosActiveCart();
      const it = cart && cart.items[d.editIdx];
      if (it) {
        const allowNeg = Boolean(S().getStoreSettings && S().getStoreSettings().allow_negative_stock);
        const sellStokNow = S().getSellableStok(d.idObat);
        const otherBaseNow = _cartBaseQtyForObat(cart, d.idObat, d.editIdx);
        const needBaseNow = qty * Math.max(1, Number(opt.faktor || 1));
        if (!allowNeg && (otherBaseNow + needBaseNow) > sellStokNow) {
          global.toast('Stok layak jual ' + d.obat.nama_dagang + ' tidak mencukupi (tersedia ' + Math.max(0, sellStokNow - otherBaseNow) + ' ' + d.baseSat + ').', 'err');
          return;
        }
        _markPosCartMutated(cart);
        it.satuan = opt.label;
        it.faktor_konversi = opt.faktor;
        it.qty = qty;
        it.diskon_item = discRp;
        if (hasCustomPrice) {
          it.harga_manual = true;
          it.harga_manual_satuan = opt.label;
          it.harga_override = effectivePrice;
        } else {
          it.harga_manual = false;
          delete it.harga_override;
          delete it.harga_manual_satuan;
        }
        if (d.aturanPakai !== undefined) it.aturan_pakai = String(d.aturanPakai || '').trim();
        const tierMode = cart.tier_harga || (cart.id_member !== 'UMUM' ? 'MEMBER' : 'UMUM');
        _repriceCartItem(d.obat, it, tierMode);
        _syncPosCartDiscBounds(cart);
      }
      _posConfirmDraft = null;
      S().closeModal();
      _savePosCartsSafe();
      global.toast('Detail item diperbarui.', 'ok');
      global.renderActiveView();
      return;
    }

    _posConfirmDraft = null;
    S().closeModal();
    global.posAddToCart(d.idObat, {
      satuan: opt.label,
      faktor_konversi: opt.faktor,
      qty: qty,
      diskon_item: discRp,
      aturan_pakai: d.aturanPakai,
      ...(hasCustomPrice ? { harga_jual: effectivePrice, harga_manual: true } : {})
    });
  };

  global.posAddToCart = (idObat, confirmOpts) => {
    const st = S().AppState;
    const obat = (st.masterObat || []).find((o) => o.id_obat === idObat);
    if (!obat) return false;
    let opts = {};
    if (confirmOpts !== undefined && confirmOpts !== null) {
      if (typeof confirmOpts === 'object') {
        opts = confirmOpts;
      } else if (typeof confirmOpts === 'number' || typeof confirmOpts === 'string') {
        const numArg = Number(confirmOpts);
        if (!Number.isFinite(numArg) || Math.floor(numArg) <= 0) return false;
        opts = { qty: Math.floor(numArg) };
      } else {
        return false;
      }
    }
    const cfgPos = (typeof S().getStoreSettings === 'function' ? S().getStoreSettings() : {}) || {};
    const allowNeg = (opts && opts.allowNegative !== undefined) ? Boolean(opts.allowNegative) : Boolean(cfgPos.allow_negative_stock);
    const sellStok = S().getSellableStok(idObat);
    const baseSat = String(obat.satuan_1 || obat.satuan_dasar || 'Tablet').trim();
    if (!allowNeg && sellStok <= 0) {
      playPosBeep('err');
      global.toast('Stok layak jual ' + obat.nama_dagang + ' habis atau kadaluarsa (diblokir FEFO).', 'err');
      return false;
    }
    let reqQty = 1;
    if (opts.qty !== undefined && opts.qty !== null && opts.qty !== '') {
      const parsedQty = Number(opts.qty);
      if (!Number.isFinite(parsedQty) || Math.floor(parsedQty) <= 0) return false;
      reqQty = Math.floor(parsedQty);
    }
    const reqSat = String(opts.satuan || baseSat).trim();
    const reqDisc = Math.max(0, Number(opts.diskon_item || 0));
    const reqSigna = String(opts.aturan_pakai || '').trim();
    const tmp = { satuan: reqSat, qty: reqQty };
    const cart = (st.carts && st.carts[st.activeCartIdx]) || (typeof getPosActiveCart === 'function' ? getPosActiveCart() : null);
    if (!cart || !Array.isArray(cart.items)) return false;
    const tierMode = cart.tier_harga || (cart.id_member !== 'UMUM' ? 'MEMBER' : 'UMUM');
    _repriceCartItem(obat, tmp, tierMode);
    const chosenFaktor = Math.max(1, Number(tmp.faktor_konversi || opts.faktor_konversi || 1));

    const usedBase = _cartBaseQtyForObat(cart, idObat, -1);
    if (!allowNeg && usedBase + (reqQty * chosenFaktor) > sellStok) {
      playPosBeep('err');
      const otherHeld = _reservedOtherCartsBaseQty(cart, idObat);
      const msgHeld = otherHeld > 0 ? ` (${otherHeld} ${baseSat} tertahan di antrean lain)` : '';
      global.toast('Qty keranjang melebihi stok layak jual (' + sellStok + ' ' + baseSat + msgHeld + ').', 'warn');
      return false;
    }
    _markPosCartMutated(cart);
    const hasOverridePrice = opts.harga_jual !== undefined && opts.harga_jual !== null && String(opts.harga_jual).trim() !== '' && Math.abs(Number(opts.harga_jual) - Number(tmp.harga_jual || 0)) > 0;
    const canApplyCustomPrice = hasOverridePrice && _canOverridePosPricePos();
    if (hasOverridePrice && !canApplyCustomPrice) {
      global.toast('Akses dibatasi: Ubah harga jual oleh non-admin dinonaktifkan, menggunakan harga master.', 'warn');
    }
    const existing = cart.items.find((i) => !i.racikan_nama && i.id_obat === idObat && Number(i.faktor_konversi || 1) === chosenFaktor);
    if (existing) {
      existing.qty = Number(existing.qty || 0) + reqQty;
      if (reqDisc > 0) existing.diskon_item = Number(existing.diskon_item || 0) + reqDisc;
      if (reqSigna) existing.aturan_pakai = reqSigna;
      if (canApplyCustomPrice) {
        existing.harga_manual = true;
        existing.harga_manual_satuan = tmp.satuan;
        existing.harga_override = Math.max(0, Math.round(Number(opts.harga_jual)));
      }
      _repriceCartItem(obat, existing, tierMode);
      const maxLineGross = Math.max(0, Number(existing.harga_jual || 0) * Number(existing.qty || 0));
      existing.diskon_item = Math.min(maxLineGross, Math.max(0, Number(existing.diskon_item || 0)));
    } else {
      const itemObj = {
        id_obat: obat.id_obat,
        nama_dagang: obat.nama_dagang,
        satuan: tmp.satuan,
        faktor_konversi: chosenFaktor,
        harga_jual: tmp.harga_jual,
        tier_applied: tmp.tier_applied || 'UMUM',
        diskon_item: reqDisc,
        qty: reqQty,
        aturan_pakai: reqSigna,
        unitOptions: tmp.unitOptions || [],
        ...(canApplyCustomPrice ? { harga_manual: true, harga_manual_satuan: tmp.satuan, harga_override: Math.max(0, Math.round(Number(opts.harga_jual))) } : {})
      };
      _repriceCartItem(obat, itemObj, tierMode);
      const maxLineGross = Math.max(0, Number(itemObj.harga_jual || 0) * Number(itemObj.qty || 0));
      itemObj.diskon_item = Math.min(maxLineGross, Math.max(0, Number(itemObj.diskon_item || 0)));
      cart.items.push(itemObj);
    }
    _syncPosCartDiscBounds(cart);
    playPosBeep('add');
    if (typeof global.posSaveCarts === 'function') global.posSaveCarts();
    global.renderActiveView();
    return true;
  };

  global.posStepQty = (idx, delta) => {
    const cart = getPosActiveCart();
    const it = cart && cart.items[idx];
    if (!it) return;
    const nextQ = Math.max(1, Number(it.qty || 1) + Number(delta || 0));
    global.posUpdateQty(idx, nextQ);
  };

  global.openClearPosCartModal = () => {
    const cart = getPosActiveCart();
    if (!cart || !cart.items.length) return;
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base text-red-600">Kosongkan Keranjang Antrean?</h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      <p style="color:var(--ons-text-soft)">Seluruh <b>${cart.items.length} item</b> pada antrean <b>${S().esc(cart.label)}</b> akan dihapus. Jika ingin melayani pasien lain sementara, gunakan fitur <b>Hold Antrean</b>.</p>
      <div class="flex gap-2 pt-1">
        <button type="button" onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost flex-1">Batal</button>
        <button type="button" onclick="window.confirmClearPosCart()" class="ons-btn ons-btn-danger flex-1">Ya, Kosongkan</button>
      </div>
    </div>`, '420px');
  };

  global.confirmClearPosCart = () => {
    const cart = getPosActiveCart();
    if (cart) {
      _markPosCartMutated(cart);
      cart.items = [];
      cart.diskon_mode = 'RP';
      cart.diskon_global = 0;
      cart.diskon_input = 0;
      cart.biaya_servis = 0;
      cart.biaya_embalase = 0;
      cart.ongkos_kirim = 0;
      cart.biaya_lainnya = 0;
      cart.pajak_ppn = 0;
      cart.id_member = 'UMUM';
      cart.tier_harga = 'UMUM';
      cart.pelanggan_nama = '';
      cart.no_wa = '';
      cart.id_order = '';
      cart.delivery_info = null;
      cart.tgl_transaksi = '';
      cart.dokter_nama = '';
      cart.sales_nama = '';
      cart.channel = 'Toko Fisik';
      cart.kode_eksternal = '';
      cart.catatan = '';
      cart.held_note = '';
      cart.held_at = '';
    }
    S().closeModal();
    _savePosCartsSafe();
    global.toast('Keranjang antrean dikosongkan.', 'info');
    global.renderActiveView();
  };

  global.posSetAturanPakai = (idx, val) => {
    const cart = S().AppState.carts[S().AppState.activeCartIdx];
    if (cart && cart.items[idx]) {
      cart.items[idx].aturan_pakai = String(val || '').trim();
      _savePosCartsSafe();
    }
  };

  global.posChangeUnit = (idx, label) => {
    const cart = S().AppState.carts[S().AppState.activeCartIdx];
    const it = cart && cart.items && cart.items[idx];
    if (!it) return;
    const opt = (it.unitOptions || []).find((u) => u.label === label);
    if (opt) {
      const allowNeg = Boolean(S().getStoreSettings && S().getStoreSettings().allow_negative_stock);
      const sellStok = S().getSellableStok(it.id_obat);
      const otherBase = _cartBaseQtyForObat(cart, it.id_obat, idx);
      const nextFaktor = Math.max(1, Number(opt.faktor || 1));
      const ob = S().AppState.masterObat.find((o) => o.id_obat === it.id_obat);
      const baseSat = ob ? String(ob.satuan_1 || ob.satuan_dasar || 'unit').trim() : 'unit';
      if (!allowNeg && otherBase + (Number(it.qty || 1) * nextFaktor) > sellStok) {
        global.toast('Satuan ' + opt.label + ' melebihi stok layak jual tersedia (' + sellStok + ' ' + baseSat + ').', 'warn');
        global.renderActiveView();
        return;
      }
      _markPosCartMutated(cart);
      it.satuan = opt.label;
      it.faktor_konversi = nextFaktor;
      it.harga_manual = false;
      delete it.harga_override;
      delete it.harga_manual_satuan;
      const tierMode = cart.tier_harga || (cart.id_member !== 'UMUM' ? 'MEMBER' : 'UMUM');
      _repriceCartItem(ob, it, tierMode);
      _syncPosCartDiscBounds(cart);
      _savePosCartsSafe();
      global.toast('Satuan ' + it.nama_dagang + ' diubah: ' + opt.label + (nextFaktor > 1 ? ' (isi ' + nextFaktor + ' ' + baseSat + ')' : '') + ' • ' + S().rp(it.harga_jual), 'info');
      global.renderActiveView();
    }
  };

  global.posUpdateQty = (idx, q) => {
    const cart = S().AppState.carts[S().AppState.activeCartIdx];
    const it = cart.items[idx];
    if (!it) return;
    const reqQty = Math.max(1, Math.floor(Number(q) || 1));
    _markPosCartMutated(cart);
    const allowNeg = Boolean(S().getStoreSettings && S().getStoreSettings().allow_negative_stock);
    const sellStok = S().getSellableStok(it.id_obat);
    const otherBase = _cartBaseQtyForObat(cart, it.id_obat, idx);
    const faktor = Math.max(1, Number(it.faktor_konversi || 1));
    const ob = S().AppState.masterObat.find((o) => o.id_obat === it.id_obat);
    const baseSat = ob ? String(ob.satuan_1 || ob.satuan_dasar || 'satuan dasar').trim() : 'satuan dasar';
    const remBase = Math.max(0, sellStok - otherBase);
    const maxItemQty = Math.floor(remBase / faktor);
    if (!allowNeg && (otherBase + reqQty * faktor) > sellStok) {
      global.toast('Stok layak jual ' + it.nama_dagang + ' tidak mencukupi (sisa ' + remBase + ' ' + baseSat + ').', 'warn');
      if (maxItemQty >= 1) {
        it.qty = maxItemQty;
      } else if (remBase >= 1 && faktor > 1) {
        it.satuan = baseSat;
        it.faktor_konversi = 1;
        it.qty = remBase;
      } else {
        cart.items.splice(idx, 1);
      }
    } else {
      it.qty = reqQty;
    }
    const tierMode = cart.tier_harga || (cart.id_member !== 'UMUM' ? 'MEMBER' : 'UMUM');
    _repriceCartItem(ob, it, tierMode);
    const maxLineGross = Math.max(0, Number(it.harga_jual || 0) * Number(it.qty || 0));
    if (Number(it.diskon_item || 0) > maxLineGross) it.diskon_item = maxLineGross;
    _syncPosCartDiscBounds(cart);
    _savePosCartsSafe();
    global.renderActiveView();
  };

  global.posRemoveItem = (idx) => {
    const st = S().AppState;
    const cart = st.carts[st.activeCartIdx];
    if (!cart || !cart.items || !cart.items[idx]) return;
    const item = cart.items[idx];
    const nama = item.nama_dagang || item.id_obat || 'item';
    const prevDiscMode = cart.diskon_mode || 'RP';
    const prevDiscInput = Number(cart.diskon_input || 0);
    const prevDiscGlobal = Number(cart.diskon_global || 0);
    cart.items.splice(idx, 1);
    _syncPosCartDiscBounds(cart);
    const postRemoveDiscInput = Number(cart.diskon_input || 0);
    _markPosCartMutated(cart);
    _savePosCartsSafe();
    const expectedCart = cart;
    const expectedCartEpoch = Number(cart._cartEpoch || 0);
    const expectedGlobalEpoch = _posCartMutationEpoch;
    const expectedUid = (st.user && (st.user.id_user || st.user.username)) || '';
    global.renderActiveView();
    if (typeof global.toast === 'function') {
      global.toast('"' + nama + '" dihapus dari keranjang', 'info', 5000, {
        undoLabel: 'Urungkan',
        onUndo: () => {
          const stNow = S().AppState;
          const curUid = (stNow.user && (stNow.user.id_user || stNow.user.username)) || '';
          if (!stNow.carts || stNow.carts.indexOf(expectedCart) === -1 || curUid !== expectedUid) return;
          if (Number(expectedCart._cartEpoch || 0) !== expectedCartEpoch || _posCartMutationEpoch !== expectedGlobalEpoch) {
            global.toast('Keranjang telah berubah; penghapusan tidak dapat diurungkan.', 'info');
            return;
          }
          _markPosCartMutated(expectedCart);
          expectedCart.items.splice(Math.min(idx, expectedCart.items.length), 0, item);
          if ((expectedCart.diskon_mode || 'RP') === prevDiscMode && Number(expectedCart.diskon_input || 0) === postRemoveDiscInput && prevDiscInput > postRemoveDiscInput) {
            expectedCart.diskon_input = prevDiscInput;
            expectedCart.diskon_global = prevDiscGlobal;
          }
          _syncPosCartDiscBounds(expectedCart);
          _savePosCartsSafe();
          global.renderActiveView();
        }
      });
    }
  };

  global.switchPosCart = (idx) => {
    S().AppState.activeCartIdx = idx;
    _savePosCartsSafe();
    global.renderActiveView();
  };

  global.addPosCartTab = (customLabel, heldNote) => {
    const st = S().AppState;
    const nowTime = _witaHmPos(new Date());
    st.carts.push({
      id: 'K' + Date.now().toString().slice(-4),
      label: customLabel || ('Pelanggan #' + (st.carts.length + 1)),
      channel: 'Toko Fisik',
      id_member: 'UMUM',
      tier_harga: 'UMUM',
      pelanggan_nama: '',
      no_wa: '',
      id_order: '',
      items: [],
      diskon_mode: 'RP',
      diskon_global: 0,
      diskon_input: 0,
      biaya_servis: 0,
      biaya_embalase: 0,
      ongkos_kirim: 0,
      biaya_lainnya: 0,
      pajak_ppn: 0,
      dokter_nama: '',
      sales_nama: '',
      kode_eksternal: '',
      catatan: '',
      tgl_transaksi: '',
      delivery_info: null,
      held_note: heldNote || '',
      held_at: customLabel ? nowTime : ''
    });
    st.activeCartIdx = st.carts.length - 1;
    _savePosCartsSafe();
    global.renderActiveView();
  };

  global.openHoldCartModal = () => {
    const st = S().AppState;
    const cur = st.carts[st.activeCartIdx];
    const suggest = (cur && cur.pelanggan_nama) ? ('Parkir: ' + cur.pelanggan_nama) : ('Antrean #' + (st.carts.length + 1));
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Hold / Tahan Antrean Pelanggan</h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      <p style="color:var(--ons-text-soft)">Keranjang saat ini tetap tersimpan pada tab-nya. Buat tab antrean baru atau beri nama label pada antrean agar kasir mudah melayani pasien lain terlebih dahulu.</p>
      <div><label class="font-semibold block mb-1">Label Nama Antrean *</label><input id="holdCartLabelInp" class="ons-input" value="${S().esc(suggest)}" placeholder="Cth: Ibu Rina (Tunggu Racikan)"/></div>
      <div><label class="font-semibold block mb-1">Catatan Singkat</label><input id="holdCartNoteInp" class="ons-input" placeholder="Opsional: pasien cek tensi dulu / tunggu konfirmasi dokter"/></div>
      <div class="flex gap-2">
        <button onclick="window.submitHoldCurrentNameOnly()" class="ons-btn ons-btn-ghost flex-1">Tandai Antrean Aktif Ini</button>
        <button onclick="window.submitHoldNewTab()" class="ons-btn ons-btn-primary flex-1">+ Simpan &amp; Buka Antrean Baru</button>
      </div>
    </div>`, '460px');
  };

  global.submitHoldCurrentNameOnly = () => {
    const st = S().AppState;
    const cur = st.carts[st.activeCartIdx];
    const lbl = (document.getElementById('holdCartLabelInp') || {}).value || '';
    const note = (document.getElementById('holdCartNoteInp') || {}).value || '';
    if (cur && lbl.trim()) {
      cur.label = lbl.trim();
      cur.held_note = note.trim();
      cur.held_at = _witaHmPos(new Date());
    }
    S().closeModal();
    _savePosCartsSafe();
    global.toast('Antrean aktif ditandai: ' + (lbl || 'Hold'), 'ok');
    global.renderActiveView();
  };

  global.submitHoldNewTab = () => {
    const st = S().AppState;
    const cur = st.carts[st.activeCartIdx];
    const lbl = ((document.getElementById('holdCartLabelInp') || {}).value || '').trim();
    const note = ((document.getElementById('holdCartNoteInp') || {}).value || '').trim();
    if (cur) {
      cur.label = lbl || cur.label || ('Antrean #' + (st.activeCartIdx + 1));
      cur.held_note = note;
      cur.held_at = _witaHmPos(new Date());
    }
    S().closeModal();
    global.addPosCartTab('', '');
    global.toast('Tab antrean baru dibuka! Antrean sebelumnya tetap aman tersimpan.', 'ok');
  };

  global.closePosCartTab = async (idx) => {
    const st = S().AppState;
    if (st.carts.length <= 1) return false;
    const c = st.carts[idx];
    if (c && c.items && c.items.length) {
      const ok = await window.onsConfirmDelete({
        title: 'Tutup Tab Antrean Kasir',
        itemName: c.label,
        message: `Hapus tab antrean <b>"${S().esc(c.label)}"</b> beserta <b>${c.items.length} item</b> di dalamnya?`,
        confirmText: 'Ya, Tutup Tab',
        cancelText: 'Tidak'
      });
      if (!ok) return false;
      _markPosCartMutated(c);
      st.carts.splice(idx, 1);
      if (st.activeCartIdx >= st.carts.length) st.activeCartIdx = Math.max(0, st.carts.length - 1);
      _savePosCartsSafe();
      global.renderActiveView();
      return true;
    }
    _markPosCartMutated(c);
    st.carts.splice(idx, 1);
    if (st.activeCartIdx >= st.carts.length) st.activeCartIdx = Math.max(0, st.carts.length - 1);
    _savePosCartsSafe();
    global.renderActiveView();
    return true;
  };

  global.recordLostSaleQuick = (namaObat, idObat, estHarga, targetCabang) => {
    if (_isPreviewReadOnlyPos()) return false;
    const st = S() && S().AppState;
    const resolved = _resolveLostSaleTargetBranch(st, targetCabang, 'posSubLostCabang');
    if (!resolved.ok) {
      global.toast('Mode Semua Cabang (ALL): pilih cabang spesifik terlebih dahulu sebelum mencatat penjualan tertolak.', 'warn');
      return false;
    }
    const arr = _getDashLostSales();
    const clean = String(namaObat || 'Obat').trim();
    const lsItem = {
      tanggal: toLocalYmd_(new Date()),
      id_obat: idObat || '',
      nama_obat: clean,
      qty: 1,
      est_harga: Number(estHarga || 0),
      alasan: 'Stok kosong di apotek (Pasien tolak alternatif)',
      cabang_id: resolved.cabangId
    };
    arr.push(lsItem);
    _saveDashLostSales(arr, 100);
    if (typeof global.onsSyncSharedList === 'function') global.onsSyncSharedList('lost_sales', lsItem, 'append', { cabang_id: resolved.cabangId });
    S().closeModal();
    global.toast('Permintaan "' + clean + '" dicatat ke Penjualan Tertolak & Defecta!', 'ok');
    global.renderActiveView();
    return true;
  };

  global.openSubstitusiModal = (idObat) => {
    const st = S().AppState;
    const sId = String(idObat != null ? idObat : '').trim();
    const o = (st.masterObat || []).find((x) => String(x.id_obat).trim() === sId);
    if (!o) return global.toast('Data obat tidak ditemukan.', 'warn');

    const subIds = String(o.substitusi_ids || '').split(',').map((s) => s.trim()).filter(Boolean);
    const explicitSubs = (st.masterObat || []).filter((x) => subIds.some((sid) => String(sid).trim() === String(x.id_obat).trim()));

    // Dynamic search: Active ingredient (zat_aktif)
    const zatClean = String(o.zat_aktif || '').trim().toLowerCase();
    const dynamicZat = zatClean ? (st.masterObat || []).filter((x) => {
      if (String(x.id_obat).trim() === sId || subIds.some((sid) => String(sid).trim() === String(x.id_obat).trim())) return false;
      const xz = String(x.zat_aktif || '').trim().toLowerCase();
      return xz && (xz.includes(zatClean) || zatClean.includes(xz));
    }) : [];

    // Dynamic search: Therapeutic class / category
    const katClean = String(o.kategori || '').trim().toLowerCase();
    const dynamicKat = katClean ? (st.masterObat || []).filter((x) => {
      if (x.id_obat === idObat || subIds.includes(x.id_obat) || dynamicZat.some((d) => d.id_obat === x.id_obat)) return false;
      return String(x.kategori || '').trim().toLowerCase() === katClean;
    }) : [];

    const allSubs = [
      ...explicitSubs.map((s) => ({ ...s, matchType: 'Eksplisit Terdaftar', matchScore: 3 })),
      ...dynamicZat.map((s) => ({ ...s, matchType: 'Zat Aktif Ekuivalen', matchScore: 2 })),
      ...dynamicKat.map((s) => ({ ...s, matchType: 'Kategori / Terapi Serupa', matchScore: 1 }))
    ].sort((a, b) => {
      const sa = S().getSellableStok(a.id_obat) > 0 ? 1 : 0;
      const sb = S().getSellableStok(b.id_obat) > 0 ? 1 : 0;
      if (sa !== sb) return sb - sa;
      return b.matchScore - a.matchScore;
    });

    const sellStokO = S().getSellableStok(o.id_obat);

    S().openModal(`<div class="p-5 sm:p-6 space-y-4">
      <div class="flex items-center justify-between border-b pb-3" style="border-color:var(--ons-border)">
        <div>
          <h3 class="font-extrabold text-base flex items-center gap-2">
            <svg class="w-4 h-4 text-blue-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
            <span>Rekomendasi Substitusi Generik &amp; Terapeutik</span>
          </h3>
          <p class="text-xs" style="color:var(--ons-text-soft)">
            Obat dicari: <b>${S().esc(o.nama_dagang)}</b> &bull; Zat Aktif: <span class="font-semibold text-blue-600">${S().esc(o.zat_aktif || '-')}</span> &bull; Stok Apotek: <b class="${sellStokO > 0 ? 'text-emerald-600' : 'text-red-600'}">${sellStokO} ${S().esc(o.satuan_dasar || 'Unit')}</b>
          </p>
        </div>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl font-bold">&times;</button>
      </div>

      <div class="space-y-2.5 max-h-[55vh] overflow-y-auto">
        ${allSubs.length ? allSubs.map((s) => {
          const sStok = S().getSellableStok(s.id_obat);
          const hasStok = sStok > 0;
          return `<div class="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 transition-all ${hasStok ? 'hover:border-blue-400 bg-white dark:bg-slate-900 shadow-xs' : 'opacity-65 bg-slate-50 dark:bg-slate-800/50'}" style="border-color:var(--ons-border)">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-bold text-sm text-slate-900 dark:text-white">${S().esc(s.nama_dagang)}</span>
                ${S().bpomBadge(s.golongan_bpom)}
                <span class="badge-bpom ${s.matchScore === 2 ? 'bpom-bebas' : (s.matchScore === 3 ? 'bpom-terbatas' : 'bpom-prekursor')} text-[10px]">${s.matchType}</span>
                ${s.pabrik ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${S().esc(s.pabrik)}</span>` : ''}
              </div>
              <div class="text-xs mt-1" style="color:var(--ons-text-soft)">
                Zat Aktif: <b>${S().esc(s.zat_aktif || '-')}</b> &bull; Rak: <b>${S().esc(s.rak_lokasi || '-')}</b> &bull; Kategori: ${S().esc(s.kategori || '-')}
              </div>
            </div>
            <div class="flex items-center gap-3 shrink-0">
              <div class="text-right">
                <div class="text-xs font-mono-num font-bold text-blue-600">${S().rp(s.harga_umum)} <span class="text-[10px] font-normal" style="color:var(--ons-text-soft)">/${S().esc(s.satuan_dasar || 'Unit')}</span></div>
                <div class="text-[11px] font-mono-num ${hasStok ? 'text-emerald-600 font-bold' : 'text-red-500 font-semibold'}">
                  ${hasStok ? `Stok Jual: ${sStok} ${S().esc(s.satuan_dasar || 'Unit')}` : 'Stok Kosong'}
                </div>
              </div>
              <button type="button" onclick="ONSStore.closeModal();window.posSelectProduct('${S().escJs(s.id_obat)}');" ${hasStok ? '' : 'disabled'} class="ons-btn ${hasStok ? 'ons-btn-primary font-bold shadow-sm' : 'ons-btn-ghost opacity-50 cursor-not-allowed'} text-xs py-1.5 px-3">
                ${hasStok ? '+ Pilih Obat Ini' : 'Stok Habis'}
              </button>
            </div>
          </div>`;
        }).join('') : `
          <div class="p-6 rounded-xl border text-center space-y-2" style="border-color:var(--ons-border)">
            <div class="inline-flex w-10 h-10 rounded-xl bg-slate-500/10 text-slate-500 items-center justify-center mx-auto">
              <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            </div>
            <div class="font-bold text-sm">Belum ada alternatif substitusi di katalog apotek.</div>
            <div class="text-xs" style="color:var(--ons-text-soft)">Tidak ditemukan produk lain dengan kandungan zat aktif <i>"${S().esc(o.zat_aktif || '-')}"</i> atau kategori <i>"${S().esc(o.kategori || '-')}"</i>.</div>
          </div>
        `}
      </div>

      <div class="p-3 rounded-xl border bg-amber-500/10 border-amber-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div class="space-y-0.5">
          <div class="font-bold text-amber-900 dark:text-amber-200">Pasien tidak menginginkan obat pengganti?</div>
          <div class="text-[11px] text-amber-800/80 dark:text-amber-300/80">Catat sebagai Penjualan Tertolak agar otomatis tersinkron ke Rencana Pembelian (Defecta).</div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          ${String((st && st.cabangId) || '').trim().toUpperCase() === 'ALL' ? `<select id="posSubLostCabang" class="ons-select text-xs py-1 px-2">
            <option value="">-- Pilih Cabang --</option>
            ${_getActiveNonAllBranchesPos(st).map((b) => `<option value="${S().esc(b)}">${S().esc(b)}</option>`).join('')}
          </select>` : ''}
          <button type="button" onclick="window.recordLostSaleQuick('${S().escJs(o.nama_dagang)}', '${S().escJs(o.id_obat)}', ${Number(o.harga_umum || 0)})" class="ons-btn ons-btn-amber text-xs py-1.5 px-3 font-bold shadow-sm">Catat Penjualan Tertolak</button>
        </div>
      </div>
    </div>`, '640px');
  };

  global.openDaftarAntreanTertahanModal = () => {
    const st = S().AppState;
    S().openModal(`<div class="p-5 sm:p-6 space-y-4">
      <div class="flex items-center justify-between border-b pb-3" style="border-color:var(--ons-border)">
        <div>
          <h3 class="font-extrabold text-base flex items-center gap-2">
            <svg class="w-4 h-4 text-blue-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>
            <span>Daftar Antrean / Transaksi Tertahan</span>
            <span class="ons-badge ons-badge-blue text-xs">${st.carts.length} Antrean</span>
          </h3>
        </div>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl font-bold">&times;</button>
      </div>

      <div class="space-y-2.5 max-h-[60vh] overflow-y-auto">
        ${st.carts.map((c, idx) => {
          const isAct = idx === st.activeCartIdx;
          const itemsCount = (c.items || []).length;
          const tot = computePosCartTotals(c).grandTotal;
          return `<div class="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 transition-all ${isAct ? 'bg-blue-500/10 border-blue-500 shadow-sm' : 'hover:border-blue-300'}" style="border-color:${isAct ? '#0066FE' : 'var(--ons-border)'}">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-bold text-sm text-slate-800 dark:text-slate-100">${S().esc(c.label || ('Antrean #' + (idx + 1)))}</span>
                ${isAct ? '<span class="badge-bpom bpom-bebas text-[10px]">SEDANG DILAYANI</span>' : '<span class="badge-bpom bpom-prekursor text-[10px]">TERTAHAN</span>'}
                ${c.held_at ? `<span class="text-[11px] font-mono-num text-slate-400">Jam: ${S().esc(c.held_at)}</span>` : ''}
              </div>
              <div class="text-xs mt-1" style="color:var(--ons-text-soft)">
                <b>${itemsCount} item</b> ${c.pelanggan_nama ? `&bull; Pasien: <b>${S().esc(c.pelanggan_nama)}</b>` : ''} ${c.held_note ? `&bull; Catatan: <i>${S().esc(c.held_note)}</i>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-3 shrink-0">
              <div class="text-right">
                <div class="text-[10px] uppercase tracking-wider" style="color:var(--ons-text-soft)">Total Tagihan</div>
                <div class="font-mono-num font-extrabold text-sm text-blue-600">${S().rp(tot)}</div>
              </div>
              <div class="flex items-center gap-1.5">
                ${isAct ? `
                  <button type="button" onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs py-1.5 px-3">Tutup Dialog</button>
                ` : `
                  <button type="button" onclick="window.switchPosCart(${idx}); ONSStore.closeModal();" class="ons-btn ons-btn-primary text-xs py-1.5 px-3 font-bold shadow-sm">Buka Transaksi Ini</button>
                `}
                ${st.carts.length > 1 ? `
                  <button type="button" onclick="(async()=>{if(await window.closePosCartTab(${idx}))window.openDaftarAntreanTertahanModal();})()" class="ons-btn ons-btn-danger text-xs py-1.5 px-2" title="Hapus antrean ini" aria-label="Hapus antrean ini">&times;</button>
                ` : ''}
              </div>
            </div>
          </div>`;
        }).join('')}
      </div>

      <div class="flex items-center justify-between pt-3 border-t gap-2" style="border-color:var(--ons-border)">
        <button type="button" onclick="ONSStore.closeModal(); window.openHoldCartModal();" class="ons-btn ons-btn-ghost text-xs py-1.5 px-3">+ Beri Nama / Tahan Aktif</button>
        <button type="button" onclick="ONSStore.closeModal(); window.addPosCartTab('Antrean #' + (ONSStore.AppState.carts.length + 1));" class="ons-btn ons-btn-primary text-xs py-1.5 px-4 font-bold shadow-sm">+ Buat Antrean Baru</button>
      </div>
    </div>`, '580px');
  };

  /**
   * Voice Cashier (Web Speech API Bahasa Indonesia) & Live Camera Scanner
   */
  global.startPosVoiceCashier = () => {
    const SR = global.SpeechRecognition || global.webkitSpeechRecognition;
    if (!SR) {
      global.toast('Browser ini belum mendukung Web Speech Recognition. Gunakan Chrome/Edge Android/Desktop.', 'warn');
      return;
    }
    const rec = new SR();
    rec.lang = 'id-ID';
    rec.interimResults = false;
    global.toast('Mendengarkan perintah suara kasir... Ucapkan nama obat (contoh: "Amoxicillin").', 'info');
    rec.onresult = (ev) => {
      const transcript = (ev.results[0] && ev.results[0][0].transcript) || '';
      global.toast('Suara terdeteksi: "' + transcript + '"', 'ok');
      const cleaned = transcript.toLowerCase().replace(/\b(?:jual|tambah|beli|obat)\b/g, '').trim();
      if (!cleaned) {
        global.toast('Sebutkan nama obat setelah perintah (contoh: "Amoxicillin").', 'warn');
        return;
      }
      const match = (S().AppState.masterObat || []).find((o) =>
        String(o.nama_dagang || '').toLowerCase().includes(cleaned)
        || String(o.zat_aktif || '').toLowerCase().includes(cleaned)
      );
      if (match) {
        global.posSelectProduct(match.id_obat);
      } else {
        S().AppState.posSearchQ = cleaned;
        global.renderActiveView();
      }
    };
    rec.onerror = (e) => global.toast('Voice Kasir error: ' + e.error, 'err');
    rec.start();
  };

  global.startPosCameraScan = () => {
    if (!global.ONSBarcode || typeof global.ONSBarcode.openScannerModal !== 'function') {
      if (typeof global.ensureErpGroup === 'function') {
        global.toast('Menyiapkan modul kamera barcode...', 'info');
        global.ensureErpGroup('scanners').then(() => {
          if (global.ONSBarcode && typeof global.ONSBarcode.openScannerModal === 'function') {
            global.startPosCameraScan();
          } else {
            global.toast('Modul scanner barcode belum termuat.', 'warn');
          }
        }).catch(() => global.toast('Gagal memuat modul scanner barcode.', 'err'));
        return;
      }
      global.toast('Modul scanner barcode belum termuat.', 'warn');
      return;
    }
    global.ONSBarcode.openScannerModal({
      title: 'Scan Barcode / QR Kemasan Obat (POS Kasir)',
      hint: 'Arahkan kamera ke barcode EAN-13 / QR NIE / label rak KFA untuk langsung masuk ke keranjang POS.',
      onDetect: (code) => {
        const hit = global.ONSBarcode.matchProductByBarcode(code, S().AppState.masterObat, S().AppState.stokBatch);
        const obHit = hit && hit.obat;
        if (obHit) {
          S().closeModal();
          global.posSelectProduct(obHit.id_obat);
        } else {
          S().AppState.posSearchQ = code;
          global.renderActiveView();
          global.toast('Kode "' + code + '" tidak cocok persis, ditampilkan di pencarian POS.', 'warn');
        }
      }
    });
  };

  global.stopPosCameraScan = () => {
    S().closeModal();
  };

  /**
   * Bangun URL QR struk digital publik: sertakan &sig HMAC bila online/terverifikasi,
   * atau &offline=1 saat mode offline / belum memiliki tanda tangan agar halaman publik
   * menampilkan informasi offline alih-alih menolak verifikasi.
   */
  function _buildDigitalStrukQrUrl(notaNo, sig, total, isOffline) {
    if (!global.location) return '';
    const cleanSig = String(sig || '').trim();
    const useOffline = Boolean(isOffline) || !cleanSig;
    const suffix = useOffline ? '&offline=1' : ('&sig=' + encodeURIComponent(cleanSig));
    return global.location.origin + global.location.pathname
      + '?nota=' + encodeURIComponent(notaNo || '')
      + suffix
      + '&tot=' + encodeURIComponent(String(total || 0));
  }

  function buildAndShowStrukModal(strukData, lebarMm, waTarget, itemsForEtiket) {
    const st = S().AppState;
    const tpls = st.strukTemplates || [];
    const targetMm = Number(lebarMm) === 80 ? 80 : 58;
    const activeTpl = tpls.find((t) => Number(t.lebar_mm || 58) === targetMm) || tpls[0];
    const tplText = (activeTpl && activeTpl.template_teks) || (targetMm === 80 && global.StrukEngine && global.StrukEngine.PRESET_TEMPLATE_80MM) || (global.StrukEngine && global.StrukEngine.DEFAULT_STRUK_TEMPLATE) || '';
    const normData = (global.StrukEngine && typeof global.StrukEngine.enrichStrukData === 'function')
      ? global.StrukEngine.enrichStrukData(strukData)
      : strukData;

    // Pastikan QR_URL dan Link Struk Digital publik selalu terisi (sertakan HMAC sig bila tersedia, atau &offline=1 saat mode offline/tanpa sig)
    const isOfflineStruk = Boolean(normData._offlinePendingSync || normData.IS_OFFLINE || normData.is_offline);
    const sigStr = String(normData.STRUK_SIG || '').trim();
    const digitalStrukUrl = normData.QR_URL || _buildDigitalStrukQrUrl(normData.NOTA, sigStr, normData.TOTAL, isOfflineStruk);
    normData.QR_URL = digitalStrukUrl;
    if (!normData.URL_VERIFIKASI) normData.URL_VERIFIKASI = digitalStrukUrl;

    // Simpan struk sementara di sessionStorage (otomatis terhapus saat browser kasir ditutup, tidak menetap di localStorage)
    try {
      if (global.sessionStorage && normData && normData.NOTA) {
        global.sessionStorage.setItem('ons_pub_receipt_' + normData.NOTA, JSON.stringify(normData));
      }
    } catch (_) {}

    const htmlPaper = global.StrukEngine ? global.StrukEngine.renderHtml(tplText, normData, targetMm) : '<pre>Struk OK</pre>';
    const plainTxt = global.StrukEngine ? global.StrukEngine.formatPlainText(tplText, normData, targetMm) : '';
    const waText = S().formatStrukWaMessage ? S().formatStrukWaMessage(normData) : plainTxt;
    const cleanWa = String(waTarget || '').trim();
    const waHref = S().buildWaUrl ? S().buildWaUrl(cleanWa, waText) : ('https://wa.me/?text=' + encodeURIComponent(waText));
    const btConnected = !!(S().ThermalPrinter && S().ThermalPrinter.characteristic);
    const btLabel = btConnected ? ('Terhubung: ' + (S().ThermalPrinter.deviceName || 'Bluetooth')) : 'Bluetooth';
    global._lastStrukPayload = { tplText, strukData: normData, lebarMm: targetMm, plainTxt, waText, waTarget: cleanWa, itemsForEtiket: itemsForEtiket || [] };

    S().openModal(`<div class="p-4 sm:p-5 space-y-3.5">
      <!-- Header Nota Sukses -->
      <div class="flex items-center justify-between pb-2.5 border-b" style="border-color:var(--ons-border)">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center font-extrabold text-lg border border-emerald-500/30"><svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg></div>
          <div>
            <div class="font-extrabold text-sm sm:text-base ${String(normData.STATUS || 'LUNAS').toUpperCase().indexOf('RETUR') !== -1 ? 'text-rose-600' : (String(normData.STATUS || 'LUNAS').toUpperCase() === 'LUNAS' ? 'text-emerald-600' : 'text-amber-600')}">Transaksi Kasir &bull; ${S().esc(normData.STATUS || 'LUNAS')}</div>
            <div class="text-[11px] font-mono-num" style="color:var(--ons-text-soft)">
              Nota: <b class="text-slate-800 dark:text-slate-200">${S().esc(normData.NOTA)}</b> &bull; Total: <b class="text-emerald-600">${S().rp(normData.TOTAL)}</b> (${S().esc(normData.METODE || 'TUNAI')})
            </div>
          </div>
        </div>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-slate-600 font-bold text-lg">&times;</button>
      </div>

      <!-- HERO CARD: 1-KLIK KIRIM STRUK KE WHATSAPP PASIEN (RAMAH LINGKUNGAN & HEMAT KERTAS) -->
      <div class="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 space-y-3">
        <div>
          <div class="flex items-center gap-1.5 font-bold text-sm text-emerald-700 dark:text-emerald-300">
            <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            <span>Kirim Struk Digital ke WhatsApp Pasien</span>
            <span class="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700">1-Klik Resmi</span>
          </div>
          <p class="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            <b>Hemat kertas thermal &amp; ramah lingkungan.</b> Pasien langsung menerima rincian belanja digital resmi dan tautan struk interaktif tanpa risiko struk pudar atau hilang.
          </p>
        </div>

        <div class="space-y-2 pt-0.5">
          <div>
            <label class="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Nomor WhatsApp Pasien / Pembeli:</label>
            <div class="flex items-center rounded-xl border border-slate-300 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 focus-within:ring-2 focus-within:ring-emerald-500">
              <span class="px-3 py-2 text-xs font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 border-r border-slate-300 dark:border-slate-700 flex items-center gap-1 select-none">
                ID +62
              </span>
              <input id="strukWaTargetInput" type="tel" class="w-full px-3 py-2 text-xs font-mono-num font-bold bg-transparent outline-none placeholder:text-slate-400" value="${S().esc(cleanWa)}" oninput="window.syncStrukWaHref(this.value)" placeholder="Contoh: 081234567890 (atau 812...)" />
              ${cleanWa ? `<button type="button" onclick="document.getElementById('strukWaTargetInput').value='';window.syncStrukWaHref('');document.getElementById('strukWaTargetInput').focus();" class="px-2.5 py-1 text-slate-400 hover:text-slate-600 text-xs" title="Hapus nomor" aria-label="Hapus nomor">&times;</button>` : ''}
            </div>
          </div>

          <!-- Tombol Utama 1-Klik Hijau WhatsApp -->
          <button id="strukWaManualBtn" type="button" onclick="window.sendStrukToWhatsAppPatient()" class="ons-btn w-full py-3 px-4 rounded-xl font-bold text-white text-xs sm:text-sm shadow-md hover:shadow-lg flex items-center justify-center gap-2 transition duration-150" style="background: linear-gradient(135deg, #25D366 0%, #128C7E 100%);">
            <svg class="w-5 h-5 fill-current shrink-0" viewBox="0 0 24 24"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 6.46 17.5 2 12.04 2M12.05 3.67C16.58 3.67 20.28 7.37 20.28 11.91C20.28 16.45 16.58 20.16 12.05 20.16C10.53 20.16 9.07 19.74 7.82 18.96L7.49 18.76L4.37 19.58L5.2 16.54L4.98 16.19C4.13 14.85 3.68 13.4 3.68 11.91C3.68 7.37 7.38 3.67 12.05 3.67M9.25 7.15C9.07 7.15 8.78 7.22 8.53 7.49C8.28 7.76 7.56 8.43 7.56 9.8C7.56 11.17 8.56 12.49 8.7 12.67C8.84 12.85 10.74 15.78 13.64 17.03C14.33 17.33 14.86 17.51 15.28 17.64C15.97 17.86 16.6 17.83 17.1 17.76C17.65 17.68 18.8 17.06 19.04 16.38C19.28 15.7 19.28 15.12 19.21 15C19.14 14.88 18.95 14.81 18.66 14.67C18.37 14.53 17 13.85 16.74 13.76C16.48 13.67 16.3 13.62 16.12 13.9C15.94 14.18 15.42 14.8 15.26 14.98C15.1 15.16 14.94 15.18 14.65 15.04C14.36 14.9 13.14 14.49 11.7 13.21C10.58 12.21 9.82 10.98 9.6 10.61C9.38 10.24 9.58 10.04 9.72 9.9C9.85 9.77 10.01 9.56 10.15 9.39C10.29 9.22 10.34 9.09 10.43 8.91C10.52 8.73 10.48 8.57 10.41 8.43C10.34 8.29 9.79 6.94 9.56 6.39C9.34 5.86 9.12 5.93 8.95 5.92L8.53 5.91L9.25 7.15Z"/></svg>
            <span>Kirim Struk ke WhatsApp Pasien (1-Klik)</span>
          </button>
        </div>

        <!-- Tombol Aksi Salin & Share -->
        <div class="grid grid-cols-3 gap-1.5 pt-0.5 text-center">
          <button type="button" onclick="window.copyStrukDigitalLink()" class="ons-btn ons-btn-ghost text-[11px] py-1.5 px-2 flex items-center justify-center gap-1.5 font-semibold border" style="border-color:var(--ons-border)" title="Salin URL struk online">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg> <span>Salin Link</span>
          </button>
          <button type="button" onclick="window.copyStrukWaText()" class="ons-btn ons-btn-ghost text-[11px] py-1.5 px-2 flex items-center justify-center gap-1.5 font-semibold border" style="border-color:var(--ons-border)" title="Salin pesan WA lengkap">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> <span>Salin Pesan</span>
          </button>
          <button type="button" onclick="window.shareStrukDigital()" class="ons-btn ons-btn-ghost text-[11px] py-1.5 px-2 flex items-center justify-center gap-1.5 font-semibold border" style="border-color:var(--ons-border)" title="Bagikan ke WhatsApp/Telegram">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg> <span>Bagikan</span>
          </button>
        </div>

        <details class="text-[11px] pt-1">
          <summary class="cursor-pointer text-slate-500 font-semibold hover:text-emerald-600 transition flex items-center gap-1.5">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg> <span>Lihat Pratinjau Teks Pesan WhatsApp</span>
          </summary>
          <pre class="mt-2 p-2.5 rounded-xl border font-mono-num whitespace-pre-wrap text-[11px] max-h-36 overflow-auto" style="background:var(--ons-bg-card);border-color:var(--ons-border)">${S().esc(waText)}</pre>
        </details>
      </div>

      <!-- CETAK KERTAS THERMAL (OPSIONAL) -->
      <div class="p-3.5 rounded-2xl border space-y-2 text-xs" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <svg class="w-4 h-4 text-slate-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
            <span class="font-bold text-slate-700 dark:text-slate-300">Cetak Kertas Thermal (Bila Pasien Membutuhkan Kertas)</span>
          </div>
          <div class="flex items-center gap-1">
            <button onclick="window.switchStrukPreviewWidth(58)" class="ons-btn ${targetMm !== 80 ? 'ons-btn-primary' : 'ons-btn-ghost'} text-[10px] py-0.5 px-2">58mm</button>
            <button onclick="window.switchStrukPreviewWidth(80)" class="ons-btn ${targetMm === 80 ? 'ons-btn-primary' : 'ons-btn-ghost'} text-[10px] py-0.5 px-2">80mm</button>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs">
          <button onclick="window.printStrukWebBt()" class="ons-btn ons-btn-primary py-1.5 text-[11px]" title="Cetak langsung via Web Bluetooth ESC/POS">${S().esc(btLabel)}</button>
          <button onclick="window.printStrukRawBt()" class="ons-btn ons-btn-ghost py-1.5 text-[11px]">RawBT HP</button>
          <button onclick="window.printStrukBrowser()" class="ons-btn ons-btn-ghost py-1.5 text-[11px]">Print / PDF</button>
          <button onclick="window.downloadStrukPngNow()" class="ons-btn ons-btn-ghost py-1.5 text-[11px]">Unduh PNG</button>
        </div>

        ${(itemsForEtiket && itemsForEtiket.length) ? `
        <div class="pt-0.5">
          <button onclick="window.printAllEtiketObat()" class="ons-btn ons-btn-ghost w-full py-1.5 text-[11px] flex items-center justify-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg> <span>Cetak Etiket Obat (${itemsForEtiket.length} item)</span>
          </button>
        </div>` : ''}

        <details class="text-[11px] pt-1">
          <summary class="cursor-pointer text-slate-500 font-medium hover:text-slate-700">Lihat Pratinjau Kertas Thermal (${targetMm} mm)</summary>
          <div class="ons-struk-paper-tray max-h-[30vh] overflow-y-auto mt-2 p-2 border rounded-xl bg-white shadow-inner">${htmlPaper}</div>
        </details>
      </div>

      <!-- FOOTER: TRANSAKSI BARU -->
      <button id="btnNewTrxAfterStruk" onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost w-full py-2.5 text-xs font-bold flex items-center justify-center gap-2 border border-slate-300 dark:border-slate-700 hover:border-emerald-500">
        <svg class="w-4 h-4 text-emerald-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 5v14M5 12h14"/></svg>
        <span>Tutup &amp; Siap Transaksi Baru</span>
      </button>
    </div>`, '580px');
  }

  global.sendStrukToWhatsAppPatient = () => {
    const p = global._lastStrukPayload;
    if (!p) return;
    const inp = document.getElementById('strukWaTargetInput');
    const rawVal = inp ? inp.value.trim() : (p.waTarget || '');
    p.waTarget = rawVal;

    let digits = rawVal.replace(/[^0-9]/g, '');
    if (!digits || digits.length < 7) {
      global.toast('Mohon masukkan nomor WhatsApp pasien yang valid (contoh: 081234567890)', 'warn');
      if (inp) inp.focus();
      return;
    }
    if (digits.startsWith('0')) digits = '62' + digits.slice(1);
    else if (digits.startsWith('8')) digits = '62' + digits;

    const waUrl = 'https://wa.me/' + digits + '?text=' + encodeURIComponent(p.waText || '');
    const win = (typeof global.open === 'function') ? global.open(waUrl, '_blank') : null;
    if (win) {
      try { win.opener = null; } catch (_) {}
      const btn = document.getElementById('strukWaManualBtn');
      if (btn) {
        btn.innerHTML = `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg> <span>Struk Terkirim ke WhatsApp (+${digits})</span>`;
        btn.style.background = 'linear-gradient(135deg, #059669 0%, #047857 100%)';
      }
      global.toast('Struk digital resmi berhasil dibuka di WhatsApp pasien.', 'ok');
    } else {
      global.toast('Popup WhatsApp diblokir browser. Izinkan popup atau klik "Salin Pesan".', 'warn');
    }
  };

  global.copyStrukDigitalLink = () => {
    const p = global._lastStrukPayload;
    const link = (p && p.strukData && (p.strukData.QR_URL || _buildDigitalStrukQrUrl(p.strukData.NOTA, p.strukData.STRUK_SIG, p.strukData.TOTAL, p.strukData._offlinePendingSync || p.strukData.IS_OFFLINE || p.strukData.is_offline))) || '';
    if (!link) {
      global.toast('Tautan struk digital tidak tersedia.', 'warn');
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(() => {
        global.toast('Link struk digital disalin! Siap dibagikan ke pasien.', 'ok');
      }).catch(() => {
        global.toast('Link: ' + link, 'ok');
      });
    } else {
      global.toast('Link: ' + link, 'ok');
    }
  };

  global.shareStrukDigital = async () => {
    const p = global._lastStrukPayload;
    if (!p) return;
    const link = (p.strukData && (p.strukData.QR_URL || _buildDigitalStrukQrUrl(p.strukData.NOTA, p.strukData.STRUK_SIG, p.strukData.TOTAL, p.strukData._offlinePendingSync || p.strukData.IS_OFFLINE || p.strukData.is_offline))) || '';
    const title = 'Struk Belanja Digital - ' + (p.strukData.NAMA_TOKO || 'Apotek ONS Farma');
    const text = 'Berikut rincian struk belanja digital resmi untuk Nota ' + (p.strukData.NOTA || '') + ' di ' + (p.strukData.NAMA_TOKO || 'Apotek ONS Farma');
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url: link });
        global.toast('Struk berhasil dibagikan!', 'ok');
      } catch (err) {
        if (err.name !== 'AbortError') global.copyStrukDigitalLink();
      }
    } else {
      global.copyStrukDigitalLink();
    }
  };

  global.syncStrukWaHref = (rawPhone) => {
    const p = global._lastStrukPayload;
    if (!p) return;
    p.waTarget = String(rawPhone || '').trim();
    const btn = document.getElementById('strukWaManualBtn');
    if (btn && S().buildWaUrl) {
      btn.setAttribute('data-target-phone', p.waTarget);
    }
  };
  global.launchStrukWaManual = () => {
    global.sendStrukToWhatsAppPatient();
    return true;
  };
  global.copyStrukWaText = () => {
    const p = global._lastStrukPayload;
    const txt = (p && p.waText) || (p && p.plainTxt) || '';
    if (!txt) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).catch(() => {});
    }
    global.toast('Teks struk berhasil disalin! Tempel (Paste) langsung ke WhatsApp.', 'ok');
  };
  global.switchStrukPreviewWidth = (mm) => {
    const p = global._lastStrukPayload;
    if (p) buildAndShowStrukModal(p.strukData, mm, p.waTarget || '', p.itemsForEtiket);
  };
  global.printStrukWebBt = async () => {
    const p = global._lastStrukPayload;
    if (!p) return;
    try {
      if (global.StrukEngine && S().ThermalPrinter && typeof S().ThermalPrinter.printRawBytes === 'function') {
        const bytes = global.StrukEngine.buildEscPosBytes(p.tplText, p.strukData, p.lebarMm);
        await S().ThermalPrinter.printRawBytes(bytes);
      } else if (S().ThermalPrinter) {
        await S().ThermalPrinter.printReceiptText(p.plainTxt);
      }
    } catch (err) {
      global.toast('Gagal mencetak ke printer Bluetooth: ' + ((err && err.message) || 'periksa sambungan printer.'), 'err');
    }
  };
  global.printStrukRawBt = () => {
    const p = global._lastStrukPayload;
    if (p && global.StrukEngine) global.StrukEngine.openRawBtAndroid(p.tplText, p.strukData, p.lebarMm);
  };
  let _printingThermalTimer = null;
  let _printingThermalFocusTimer = null;
  let _printingThermalCleanupFn = null;
  global.printStrukBrowser = () => {
    const p = global._lastStrukPayload;
    if (p && global.StrukEngine) {
      if (typeof _printingThermalCleanupFn === 'function') {
        try { _printingThermalCleanupFn(); } catch (_) {}
      }
      document.body.classList.add('printing-thermal');
      let done = false;
      const onVis = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') cleanup();
      };
      const cleanup = () => {
        if (done) return;
        done = true;
        if (_printingThermalTimer) {
          clearTimeout(_printingThermalTimer);
          _printingThermalTimer = null;
        }
        if (_printingThermalFocusTimer) {
          clearTimeout(_printingThermalFocusTimer);
          _printingThermalFocusTimer = null;
        }
        if (typeof global.removeEventListener === 'function') {
          global.removeEventListener('afterprint', cleanup);
          global.removeEventListener('focus', cleanup);
        }
        if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
          document.removeEventListener('visibilitychange', onVis);
        }
        if (_printingThermalCleanupFn === cleanup) _printingThermalCleanupFn = null;
        document.body.classList.remove('printing-thermal');
      };
      _printingThermalCleanupFn = cleanup;
      if (typeof global.addEventListener === 'function') {
        global.addEventListener('afterprint', cleanup, { once: true });
      }
      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', onVis);
      }
      S().printHtmlZone(global.StrukEngine.renderHtml(p.tplText, p.strukData, p.lebarMm), { widthMm: p.lebarMm });
      if (typeof global.addEventListener === 'function') {
        _printingThermalFocusTimer = setTimeout(() => {
          _printingThermalFocusTimer = null;
          if (!done && typeof global.addEventListener === 'function') {
            global.addEventListener('focus', cleanup, { once: true });
          }
        }, 300);
        if (_printingThermalFocusTimer && typeof _printingThermalFocusTimer.unref === 'function') _printingThermalFocusTimer.unref();
      }
      _printingThermalTimer = setTimeout(cleanup, 15200);
      if (_printingThermalTimer && typeof _printingThermalTimer.unref === 'function') _printingThermalTimer.unref();
    }
  };
  global.downloadStrukPngNow = () => {
    const p = global._lastStrukPayload;
    if (p && global.StrukEngine) global.StrukEngine.downloadStrukPng(p.tplText, p.strukData, p.lebarMm);
  };
  global.printAllEtiketObat = () => {
    const p = global._lastStrukPayload;
    if (!p || !global.StrukEngine) return;
    const apjInfo = [p.strukData.APJ_NAMA, (p.strukData.APJ_SIPA && p.strukData.APJ_SIPA !== '-') ? ('SIPA: ' + p.strukData.APJ_SIPA) : ''].filter(Boolean).join(' • ');
    const htmlList = p.itemsForEtiket.map((it) => `<div style="margin-bottom:14px;">${global.StrukEngine.buildEtiketHtml(it, p.strukData.PELANGGAN, it.ATURAN_PAKAI || it.aturan_pakai || 'Sesuai Anjuran Apoteker', apjInfo || p.strukData.APJ_SIPA)}</div>`).join('');
    S().printHtmlZone(htmlList);
  };

  
  global.printFakturPenjualanA4 = async (noInvoice) => {
    try {
      const st = S().AppState;
      let trx = (st.penjualan || []).find((p) => p && p.no_invoice === noInvoice) || {};
      let items = _getPosItemsForTrx(st, trx);
      if (!items.length && Array.isArray(st.detailPenjualan)) {
        items = st.detailPenjualan.filter((d) => d && d.no_invoice === noInvoice);
      }
      if (!items.length && !(trx && trx._offlinePendingSync) && API() && typeof API().callApi === 'function') {
        try {
          const detReq = {};
          if (trx && trx.id_transaksi) detReq.id_transaksi = trx.id_transaksi;
          if (noInvoice) detReq.no_invoice = noInvoice;
          const res = await API().callApi('pos.details', detReq);
          if (res && res.penjualan && (!trx || !trx.id_transaksi)) {
            trx = Object.assign({}, trx, res.penjualan);
          }
          const fetchedItems = Array.isArray(res && res.items) ? res.items : [];
          if (fetchedItems.length) {
            items = fetchedItems;
            if (!Array.isArray(st.detailPenjualan)) st.detailPenjualan = [];
            const seenDet = new Set(st.detailPenjualan.map((d) => String((d && d.id_detail) || '')).filter(Boolean));
            fetchedItems.forEach((fi) => {
              if (!fi || typeof fi !== 'object') return;
              const enriched = Object.assign({
                id_transaksi: (trx && trx.id_transaksi) || fi.id_transaksi || '',
                no_invoice: (trx && trx.no_invoice) || fi.no_invoice || noInvoice || ''
              }, fi);
              const did = String(enriched.id_detail || '').trim();
              if (did && seenDet.has(did)) return;
              if (did) seenDet.add(did);
              st.detailPenjualan.push(enriched);
            });
          }
        } catch (_) {}
      }
      const mem = (st.members || []).find((m) => m.id_member === trx.id_member);
      const prof = typeof S().getStoreProfile === 'function' ? S().getStoreProfile() : {};
      const apotekName = prof.nama_usaha || 'APOTEK ONS FARMA';
      const apotekAlamat = [prof.alamat_usaha, prof.kota].filter(Boolean).join(', ') || 'Jl. Perintis Kemerdekaan No. 10';
      const siaNo = prof.no_sia || '-';
      const sipaApj = prof.sipa_pemilik || prof.no_sipa || '-';
      const apjNama = prof.nama_pemilik || prof.nama_apj || 'Apoteker Penanggung Jawab';
      const customerName = mem ? mem.nama_pasien : (trx.pelanggan_nama || (trx.id_member && trx.id_member !== 'UMUM' ? trx.id_member : 'Pasien Umum'));
      const statusBayar = String(trx.status_trx || 'LUNAS').toUpperCase();
      const retA4 = _extractPosReturInfo(trx, st.mutasiStok);
      const isFullVoidA4 = retA4.isFullRetur || _isCancelledPosTrxStatus(statusBayar);
      const ppnLabelA4 = _getPosPpnLabel(trx);
      const payExtraA4 = _formatPosPayExtraNote(trx);

      const docHtml = `
        <div style="font-family:'Inter',Arial,sans-serif;max-width:800px;margin:0 auto;padding:24px;color:#0f172a;line-height:1.4;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2.5px solid #0f172a;padding-bottom:12px;margin-bottom:16px;">
            <div>
              <div style="font-size:20px;font-weight:900;color:#0050CA;letter-spacing:0.5px;">${S().esc(apotekName.toUpperCase())}</div>
              <div style="font-size:11px;color:#475569;margin-top:2px;">${S().esc(apotekAlamat)} &bull; Telp/WA: ${S().esc(prof.wa_usaha || prof.telepon_usaha || '0811-0000-990')}</div>
              <div style="font-size:10px;color:#64748b;margin-top:2px;">No. SIA: ${S().esc(siaNo)} &bull; SIPA APJ: ${S().esc(sipaApj)} (${S().esc(apjNama)})</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:16px;font-weight:900;color:#0f172a;">FAKTUR PENJUALAN RESMI</div>
              <div style="font-size:12px;font-family:monospace;font-weight:bold;color:#0050CA;margin-top:2px;">No: ${S().esc(noInvoice)}</div>
              <div style="font-size:10px;color:#64748b;margin-top:2px;">Tgl: ${S().formatTgl(trx.tanggal, true)}</div>
            </div>
          </div>

          <div style="display:flex;justify-content:space-between;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-bottom:16px;font-size:11px;">
            <div style="width:48%;">
              <div style="color:#64748b;font-size:10px;text-transform:uppercase;font-weight:bold;margin-bottom:2px;">Informasi Pasien / Pembeli</div>
              <div style="font-size:13px;font-weight:bold;color:#0f172a;">${S().esc(customerName)}</div>
              <div style="color:#475569;margin-top:2px;">${mem ? ('ID: ' + S().esc(mem.id_member) + (mem.no_hp ? ' &bull; HP: ' + S().esc(mem.no_hp) : '')) : 'Pelanggan Walk-In / Umum'}</div>
              ${trx.dokter_nama ? `<div style="color:#0369a1;margin-top:2px;">Dokter: <b>dr. ${S().esc(trx.dokter_nama)}</b></div>` : ''}
            </div>
            <div style="width:48%;text-align:right;">
              <div style="color:#64748b;font-size:10px;text-transform:uppercase;font-weight:bold;margin-bottom:2px;">Informasi Transaksi</div>
              <div>Metode Pembayaran: <b style="color:#0050CA;">${S().esc(trx.metode_bayar || 'TUNAI')}</b></div>
              <div>Kanal Penjualan: <b>${S().esc(trx.channel || 'Toko Fisik')}</b></div>
              <div>Kasir: <b>${S().esc(trx.kasir_id || '-')}</b></div>
              <div style="margin-top:3px;"><span style="display:inline-block;padding:2px 8px;border-radius:4px;font-weight:bold;font-size:10px;${statusBayar === 'LUNAS' || statusBayar === 'SELESAI' ? 'background:#dcfce7;color:#166534;' : (statusBayar === 'VOID' || statusBayar === 'BATAL_RETUR' || statusBayar.indexOf('RETUR') !== -1 ? 'background:#ffe4e6;color:#9f1239;' : 'background:#fef3c7;color:#92400e;')}">${statusBayar === 'LUNAS' || statusBayar === 'SELESAI' ? 'LUNAS' : (statusBayar === 'VOID' ? 'VOID / DIBATALKAN' : (statusBayar === 'BATAL_RETUR' ? 'BATAL / RETUR' : (statusBayar === 'RETUR' ? 'DIRETUR' : (statusBayar === 'RETUR_SEBAGIAN' ? 'RETUR SEBAGIAN' : (statusBayar === 'SEBAGIAN' ? 'SEBAGIAN / DP' : 'TEMPO / PIUTANG')))))}</span></div>
            </div>
          </div>

          <table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:11px;">
            <thead>
              <tr style="background:#f1f5f9;border-bottom:2px solid #cbd5e1;text-align:left;">
                <th style="padding:8px 6px;width:30px;">No</th>
                <th style="padding:8px 6px;">Nama Produk Obat &amp; Kekuatan</th>
                <th style="padding:8px 6px;text-align:center;">Batch &amp; ED</th>
                <th style="padding:8px 6px;text-align:center;">Qty</th>
                <th style="padding:8px 6px;text-align:right;">Harga Satuan</th>
                <th style="padding:8px 6px;text-align:right;">Diskon</th>
                <th style="padding:8px 6px;text-align:right;">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${(() => {
                const isPartialA4 = String(trx.status_trx || '').toUpperCase() === 'RETUR_SEBAGIAN';
                const activeA4 = (items || []).map((it) => {
                  const qtyOrig = Number(it.qty || 1);
                  const qtyRet = Number(it.qty_retur || 0);
                  const qtyAktif = isPartialA4 ? Math.max(0, qtyOrig - qtyRet) : qtyOrig;
                  if (isPartialA4 && qtyOrig > 0 && qtyAktif <= 0) return null;
                  const harga = Number(it.harga_jual || 0);
                  const disc = Number(it.diskon_item || 0);
                  const rawSub = Number(it.subtotal_item !== undefined && it.subtotal_item !== null && it.subtotal_item !== '' ? it.subtotal_item : Math.max(0, qtyOrig * harga - disc));
                  const sub = (isPartialA4 && qtyOrig > 0) ? Math.round((qtyAktif / qtyOrig) * rawSub) : rawSub;
                  const discAktif = (isPartialA4 && qtyOrig > 0) ? Math.round((qtyAktif / qtyOrig) * disc) : disc;
                  return { it, qtyAktif, harga, discAktif, sub };
                }).filter(Boolean);
                return activeA4.length ? activeA4.map(({ it, qtyAktif, harga, discAktif, sub }, idx) => `
                  <tr style="border-bottom:1px solid #e2e8f0;">
                    <td style="padding:8px 6px;color:#64748b;">${idx + 1}</td>
                    <td style="padding:8px 6px;">
                      <div style="font-weight:bold;color:#0f172a;">${S().esc(it.nama_dagang || it.id_obat)}</div>
                      ${it.aturan_pakai ? `<div style="font-size:10px;color:#0284c7;font-style:italic;">Signa: ${S().esc(it.aturan_pakai)}</div>` : ''}
                    </td>
                    <td style="padding:8px 6px;text-align:center;font-family:monospace;font-size:10px;">
                      <div>${S().esc(it.no_batch || it.id_batch || '-')}</div>
                      ${it.tgl_kadaluarsa ? `<div style="color:#64748b;">ED: ${S().esc(S().formatEd(it.tgl_kadaluarsa))}</div>` : ''}
                    </td>
                    <td style="padding:8px 6px;text-align:center;font-weight:bold;">${qtyAktif} ${S().esc(it.satuan || '')}</td>
                    <td style="padding:8px 6px;text-align:right;font-family:monospace;">${S().rp(harga)}</td>
                    <td style="padding:8px 6px;text-align:right;font-family:monospace;color:#10b981;">${discAktif > 0 ? '-' + S().rp(discAktif) : '-'}</td>
                    <td style="padding:8px 6px;text-align:right;font-family:monospace;font-weight:bold;color:#0f172a;">${S().rp(sub)}</td>
                  </tr>
                `).join('') : `<tr><td colspan="7" style="text-align:center;padding:16px;color:#64748b;">Rincian transaksi POS ${S().esc(noInvoice)}</td></tr>`;
              })()}
            </tbody>
          </table>

          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:24px;">
            <div style="width:55%;font-size:11px;color:#475569;">
              <div style="font-weight:bold;color:#0f172a;margin-bottom:3px;">Keterangan &amp; Ketentuan:</div>
              <div>1. Periksa kembali nama obat, kuantitas, nomor batch, dan tanggal kadaluarsa saat serah terima.</div>
              <div>2. Obat keras &amp; antibiotik hanya diserahkan berdasarkan resep dokter resmi.</div>
              <div>3. Simpan obat di tempat sejuk (&lt; 25&deg;C) dan terhindar dari paparan sinar matahari langsung.</div>
            </div>
            <div style="width:40%;font-size:11px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px;">
              <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
                <span style="color:#64748b;">Subtotal:</span>
                <span style="font-family:monospace;font-weight:bold;">${S().rp(trx.subtotal || trx.grand_total || 0)}</span>
              </div>
              ${Number(trx.diskon_total || 0) > 0 ? `
                <div style="display:flex;justify-content:space-between;margin-bottom:4px;color:#10b981;">
                  <span>Diskon Nota:</span>
                  <span style="font-family:monospace;font-weight:bold;">-${S().rp(trx.diskon_total)}</span>
                </div>
              ` : ''}
              ${Number(trx.biaya_servis || 0) > 0 ? `
                <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
                  <span>Tuslah / Jasa Racik:</span>
                  <span style="font-family:monospace;">${S().rp(trx.biaya_servis)}</span>
                </div>
              ` : ''}
              ${Number(trx.biaya_embalase || 0) > 0 ? `
                <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
                  <span>Embalase:</span>
                  <span style="font-family:monospace;">${S().rp(trx.biaya_embalase)}</span>
                </div>
              ` : ''}
              ${Number(trx.ongkos_kirim || 0) > 0 ? `
                <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
                  <span>Ongkos Kirim:</span>
                  <span style="font-family:monospace;">${S().rp(trx.ongkos_kirim)}</span>
                </div>
              ` : ''}
              ${Number(trx.biaya_lainnya || 0) > 0 ? `
                <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
                  <span>Biaya Lainnya:</span>
                  <span style="font-family:monospace;">${S().rp(trx.biaya_lainnya)}</span>
                </div>
              ` : ''}
              ${isFullVoidA4 ? `<div style="margin-bottom:8px;padding:8px 10px;border:1px solid #fecdd3;background:#fff1f2;border-radius:6px;color:#9f1239;font-size:10.5px;"><b>TRANSAKSI VOID / DIRETUR PENUH</b><br/>Otorisasi PIN: ${S().esc(retA4.authorizer)}${retA4.tglRetur ? ' &bull; ' + S().formatTgl(retA4.tglRetur, true) : ''}<br/>Alasan: ${S().esc(retA4.alasan)}</div>` : ''}
              ${Number(trx.pajak_ppn || 0) > 0 ? `
                <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
                  <span>${S().esc(ppnLabelA4)}:</span>
                  <span style="font-family:monospace;">${S().rp(trx.pajak_ppn)}</span>
                </div>
              ` : ''}
              ${Number(trx.pembulatan || 0) !== 0 ? `
                <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
                  <span>Pembulatan:</span>
                  <span style="font-family:monospace;">${Number(trx.pembulatan) > 0 ? '+' : ''}${S().rp(trx.pembulatan)}</span>
                </div>
              ` : ''}
              <div style="display:flex;justify-content:space-between;border-top:2px solid #cbd5e1;padding-top:6px;margin-top:4px;font-size:13px;font-weight:900;">
                <span style="color:#0f172a;">TOTAL TAGIHAN:</span>
                <span style="font-family:monospace;${isFullVoidA4 ? 'text-decoration:line-through;color:#dc2626;' : 'color:#0050CA;'}">${S().rp(trx.grand_total || 0)}</span>
              </div>
              ${payExtraA4 ? `<div style="margin-top:4px;font-size:10px;color:#475569;text-align:right;font-family:monospace;">${S().esc(payExtraA4)}</div>` : ''}
            </div>
          </div>

          <div style="display:flex;justify-content:space-between;font-size:11px;margin-top:36px;">
            <div style="text-align:center;width:220px;">
              <div>Penerima / Pasien,</div>
              <div style="height:55px;"></div>
              <div style="font-weight:bold;border-top:1px dotted #64748b;padding-top:4px;">(${S().esc(customerName)})</div>
            </div>
            <div style="text-align:center;width:220px;">
              <div>Petugas Kasir / Farmasi,</div>
              <div style="height:55px;"></div>
              <div style="font-weight:bold;border-top:1px dotted #64748b;padding-top:4px;">(${S().esc(trx.kasir_id || (st.user && (st.user.nama_lengkap || st.user.nama)) || 'Kasir Apotek')})</div>
            </div>
          </div>
        </div>
      `;

      return S().printHtmlZone(docHtml, 'Faktur Penjualan - ' + noInvoice);
    } catch (e) { global.toast(e.message, 'err'); }
  };

  global.openPosReprintModal = async (noInvoice) => {
    try {
      const st = S().AppState;
      const localTrx = (st.penjualan || []).find((p) => p && p.no_invoice === noInvoice) || null;
      let res;
      if (localTrx && localTrx._offlinePendingSync) {
        res = { penjualan: localTrx, items: _getPosItemsForTrx(st, localTrx) };
      } else {
        try {
          const detReq = {};
          if (localTrx && localTrx.id_transaksi) detReq.id_transaksi = localTrx.id_transaksi;
          if (noInvoice) detReq.no_invoice = noInvoice;
          res = await API().callApi('pos.details', detReq);
        } catch (_) {
          if (!localTrx) throw new Error('Data nota tidak ditemukan secara lokal saat offline.');
          res = { penjualan: localTrx, items: _getPosItemsForTrx(st, localTrx) };
        }
      }
      const trx = (res && res.penjualan) || localTrx || {};
      const isTrxOffline = Boolean(trx._offlinePendingSync || (localTrx && localTrx._offlinePendingSync));
      const trxSig = isTrxOffline ? '' : String(trx.struk_sig || (res && res.struk_sig) || '').trim();
      const isPartialRe = String(trx.status_trx || '').toUpperCase() === 'RETUR_SEBAGIAN';
      const rawItemsRe = (res && Array.isArray(res.items) && res.items.length) ? res.items : _getPosItemsForTrx(st, trx);
      const items = rawItemsRe.map((it) => {
        const qtyOrig = Number(it.qty || 1);
        const qtyRet = Number(it.qty_retur || 0);
        const q = isPartialRe ? Math.max(0, qtyOrig - qtyRet) : qtyOrig;
        if (isPartialRe && qtyOrig > 0 && q <= 0) return null;
        const h = Number(it.harga_jual || 0);
        const dItem = Number(it.diskon_item || 0);
        const rawSub = Number(it.subtotal_item !== undefined && it.subtotal_item !== null && it.subtotal_item !== '' ? it.subtotal_item : Math.max(0, qtyOrig * h - dItem));
        const subAktif = (isPartialRe && qtyOrig > 0) ? Math.round((q / qtyOrig) * rawSub) : rawSub;
        return {
          NAMA: it.nama_dagang || it.id_obat, QTY: q, SATUAN: it.satuan || 'Tab',
          HARGA: h, SUBTOTAL: subAktif,
          ATURAN_PAKAI: it.aturan_pakai || '',
          nama: it.nama_dagang || it.id_obat, qty: q, satuan: it.satuan, aturan_pakai: it.aturan_pakai || ''
        };
      }).filter(Boolean);
      const prof = S().getStoreProfile ? S().getStoreProfile() : {};
      const mem = (S().AppState.members || []).find((m) => m.id_member === trx.id_member);
      const stTrxUp = String(trx.status_trx || 'LUNAS').trim().toUpperCase();
      const metReUp = String(trx.metode_bayar || 'TUNAI').trim().toUpperCase();
      const grandRe = Number(trx.grand_total || 0);
      const rawDibayarRe = (trx.tunai_diterima !== undefined && trx.tunai_diterima !== '' && trx.tunai_diterima !== null) ? Number(trx.tunai_diterima) : grandRe;
      const dibayarRe = ((metReUp === 'PIUTANG' || metReUp === 'TEMPO') && (stTrxUp === 'LUNAS' || stTrxUp === 'SELESAI') && rawDibayarRe < grandRe) ? grandRe : rawDibayarRe;
      const strukStatusRe = stTrxUp === 'VOID'
        ? 'VOID / DIBATALKAN'
        : (stTrxUp === 'BATAL_RETUR'
          ? 'BATAL / RETUR'
          : (stTrxUp === 'RETUR'
            ? 'RETUR'
            : (stTrxUp === 'RETUR_SEBAGIAN'
              ? 'RETUR SEBAGIAN'
              : (stTrxUp === 'SEBAGIAN'
                ? 'SEBAGIAN / DP'
                : (stTrxUp === 'BELUM_LUNAS' || stTrxUp === 'TEMPO' ? 'TEMPO / PIUTANG' : 'LUNAS')))));
      const strukData = {
        NAMA_TOKO: (prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase(),
        ALAMAT_TOKO: [prof.alamat_usaha, prof.kota].filter(Boolean).join(', ') || ('Outlet ' + (trx.cabang_id || S().AppState.cabangId)),
        SIA_TOKO: prof.no_sia || '',
        WA_TOKO: prof.wa_usaha || prof.telepon_usaha || '0811-0000-990',
        APJ_NAMA: prof.nama_pemilik || 'Apoteker Penanggung Jawab',
        APJ_SIPA: prof.sipa_pemilik || '-',
        LOGO_URL: prof.logo_usaha_url || prof.logo_url || '',
        NOTA: trx.no_invoice,
        TANGGAL: S().formatTgl(trx.tanggal, true),
        KASIR: trx.kasir_id || 'Kasir',
        PELANGGAN: mem ? mem.nama_pasien : (trx.id_member && trx.id_member !== 'UMUM' ? trx.id_member : (trx.pelanggan_nama || 'Pasien Umum')),
        METODE: (trx.metode_bayar || 'TUNAI') + (trx.detail_split ? (' (' + trx.detail_split + ')') : ''),
        CHANNEL: trx.channel || 'Toko Fisik',
        STATUS: strukStatusRe,
        ITEM: items.length ? items : [{ NAMA: 'Transaksi POS', QTY: 1, SATUAN: 'Paket', HARGA: trx.grand_total, SUBTOTAL: trx.grand_total }],
        SUBTOTAL: trx.subtotal || trx.grand_total,
        DISKON: trx.diskon_total || 0,
        TUSLAH: Number(trx.biaya_servis || 0),
        EMBALASE: Number(trx.biaya_embalase || 0),
        ONGKIR: Number(trx.ongkos_kirim || 0),
        BIAYA_LAIN: Number(trx.biaya_lainnya || 0),
        PEMBULATAN: Number(trx.pembulatan || 0),
        PPN: trx.pajak_ppn || 0,
        TOTAL: trx.grand_total,
        DIBAYAR: dibayarRe,
        KEMBALI: Number(trx.kembalian || 0),
        POIN: Number(trx.poin_didapat || 0),
        CATATAN: (stTrxUp === 'VOID' || stTrxUp === 'BATAL_RETUR' || stTrxUp === 'RETUR')
          ? ('STATUS: ' + strukStatusRe)
          : (stTrxUp === 'RETUR_SEBAGIAN'
            ? 'STATUS: RETUR SEBAGIAN'
            : (stTrxUp === 'SEBAGIAN'
              ? 'STATUS: PEMBAYARAN SEBAGIAN (PIUTANG / DP)'
              : (trx.catatan || (isTrxOffline ? 'Dicetak Offline (QR verifikasi terbit setelah sinkron)' : 'Terima kasih!')))),
        IS_OFFLINE: isTrxOffline,
        STRUK_SIG: trxSig,
        QR_URL: _buildDigitalStrukQrUrl(trx.no_invoice || noInvoice, trxSig, trx.grand_total, isTrxOffline)
      };
      buildAndShowStrukModal(strukData, 58, (mem && mem.no_hp) || '', items);
    } catch (e) { global.toast(e.message, 'err'); }
  };

  let activeVoidItems = [];
  let activeVoidGrandTotal = 0;

  let _posVoidSubmitting = false;
  let _activeVoidRequestId = '';
  let _activeVoidRequestFp = '';

  global.recalcVoidPartialRefund = () => {
    const modeEl = document.querySelector('input[name="voidMode"]:checked');
    const mode = modeEl ? modeEl.value : 'PARTIAL';
    const box = document.getElementById('voidPartialBox');
    const estEl = document.getElementById('voidEstimatedRefund');
    if (box) box.style.display = mode === 'PARTIAL' ? 'block' : 'none';
    if (!estEl) return;
    if (mode === 'FULL') {
      estEl.textContent = S().rp(activeVoidGrandTotal);
      return;
    }
    let activeOrigSub = 0;
    let selectedSub = 0;
    activeVoidItems.forEach((it, idx) => {
      const qtyOrig = Number(it.qty || 0);
      const qtySisa = Math.max(0, qtyOrig - Number(it.qty_retur || 0));
      if (qtySisa <= 0) return;
      const lineSub = (it.subtotal_item !== undefined && it.subtotal_item !== null && it.subtotal_item !== '')
        ? Number(it.subtotal_item)
        : (qtyOrig * Number(it.harga_jual || 0));
      const unitNet = qtyOrig > 0 ? (lineSub / qtyOrig) : Number(it.harga_jual || 0);
      activeOrigSub += unitNet * qtySisa;
      const domKey = it.id_detail || ('row_' + idx);
      const inp = document.getElementById(`voidQty_${domKey}`);
      const qSel = Math.max(0, Math.min(qtySisa, Math.floor(Number(inp ? inp.value : 0))));
      selectedSub += unitNet * qSel;
    });
    const est = activeOrigSub > 0 ? Math.round((selectedSub / activeOrigSub) * activeVoidGrandTotal) : 0;
    estEl.textContent = S().rp(est);
  };

  global.openPosVoidReturnModal = async (noInvoice, nominal) => {
    if (_posVoidSubmitting) return;
    _activeVoidRequestId = 'VOID-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    _activeVoidRequestFp = '';
    const st = S().AppState;
    const trx = (st.penjualan || []).find((p) => p.no_invoice === noInvoice) || { no_invoice: noInvoice, grand_total: nominal };
    activeVoidGrandTotal = Number(trx.grand_total != null ? trx.grand_total : nominal || 0);
    let items = _getPosItemsForTrx(st, trx);
    if (!items.length) {
      try {
        const res = await API().callApi('pos.details', { no_invoice: noInvoice });
        items = res.items || [];
      } catch (e) {}
    }
    activeVoidItems = items.filter((it) => Math.max(0, Number(it.qty || 0) - Number(it.qty_retur || 0)) > 0);
    const hasItemBreakdown = activeVoidItems.length > 0;
    const defaultMode = hasItemBreakdown ? 'PARTIAL' : 'FULL';

    const alasanPresets = [
      'Kesalahan input item / qty kasir',
      'Penyesuaian resep dokter / alergi pasien',
      'Pasien batal / tukar varian obat',
      'Salah metode pembayaran (Tunai / QRIS)'
    ];
    S().openModal(`<div class="p-6 space-y-3.5 text-xs">
      <div class="flex justify-between items-center"><h3 class="font-bold text-base text-red-600">&#8617; Proses Retur / Void Transaksi ${S().esc(noInvoice)}</h3><button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl px-1">&times;</button></div>
      <div class="p-3.5 rounded-xl border border-red-500/35 bg-red-500/10 space-y-1">
        <div class="flex flex-wrap justify-between items-center gap-2">
          <span class="font-bold text-red-700 dark:text-red-300">Sisa Nilai Aktif Nota: <span class="font-mono-num">${S().rp(activeVoidGrandTotal)}</span></span>
          <span class="font-bold text-red-700 dark:text-red-300">Estimasi Refund/Koreksi: <span id="voidEstimatedRefund" class="font-mono-num text-sm">${S().rp(defaultMode === 'FULL' ? activeVoidGrandTotal : 0)}</span></span>
        </div>
        <div style="color:var(--ons-text-soft)">Stok batch FEFO otomatis kembali ke gudang &amp; jurnal pembalik tercatat. Retur sebagian menandai nota sebagai <b>RETUR SEBAGIAN</b> dan mempertahankan item tersisa.</div>
      </div>
      ${hasItemBreakdown ? `<div>
        <label class="font-semibold block mb-1.5">Mode Retur</label>
        <div class="grid grid-cols-2 gap-2">
          <label class="flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
            <input type="radio" name="voidMode" value="PARTIAL" checked onchange="window.recalcVoidPartialRefund()"/>
            <div><div class="font-bold">Retur Sebagian Item</div><div class="text-[10px]" style="color:var(--ons-text-soft)">Pilih item &amp; qty tertentu saja</div></div>
          </label>
          <label class="flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
            <input type="radio" name="voidMode" value="FULL" onchange="window.recalcVoidPartialRefund()"/>
            <div><div class="font-bold text-red-600">Void Seluruh Sisa Nota</div><div class="text-[10px]" style="color:var(--ons-text-soft)">Batalkan 100% sisa nota</div></div>
          </label>
        </div>
      </div>
      <div id="voidPartialBox" class="ons-table-wrap max-h-48 overflow-y-auto">
        <table class="ons-table">
          <thead><tr><th>Obat &amp; Batch</th><th class="text-right">Sisa Aktif</th><th class="text-right">Qty Retur</th></tr></thead>
          <tbody>
            ${activeVoidItems.map((it, idx) => {
              const sisaAktif = Math.max(0, Number(it.qty || 0) - Number(it.qty_retur || 0));
              const domKey = it.id_detail || ('row_' + idx);
              return `<tr>
                <td><div class="font-semibold">${S().esc(it.nama_dagang || it.id_obat)}</div><div class="text-[10px] font-mono-num" style="color:var(--ons-text-soft)">Batch: ${S().esc(it.no_batch || it.id_batch || '-')} &bull; ${S().rp(it.harga_jual)}</div></td>
                <td class="text-right font-mono-num font-bold">${sisaAktif} ${S().esc(it.satuan || '')}</td>
                <td class="text-right"><input id="voidQty_${S().esc(domKey)}" type="number" min="0" max="${sisaAktif}" step="1" value="0" oninput="window.recalcVoidPartialRefund()" class="ons-input font-mono-num text-xs w-20 text-right py-1"/></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>` : `<input type="radio" name="voidMode" value="FULL" checked class="hidden"/>`}
      <div>
        <label class="font-semibold block mb-1.5">Pilih Alasan Cepat atau Ketik Manual *</label>
        <div class="flex flex-wrap gap-1.5 mb-2">
          ${alasanPresets.map((pr) => `<button type="button" onclick="var el=document.getElementById('voidAlasanInp');if(el)el.value=this.textContent;" class="ons-pos-chip text-[11px]">${S().esc(pr)}</button>`).join('')}
        </div>
        <input id="voidAlasanInp" class="ons-input" value="Kesalahan input item / penyesuaian resep dokter"/>
      </div>
      <div><label class="font-semibold block mb-1">PIN Otorisasi APJ / Pemilik${API().isDemoMode() ? ' (Demo: 123456)' : ''} *</label><input id="voidPinInp" type="password" maxlength="6" autocomplete="off" class="ons-input font-mono-num font-bold tracking-widest" placeholder="Masukkan 6 digit PIN"/></div>
      <button id="posVoidSubmitBtn" type="button" onclick="window.submitPosVoidReturn('${S().escJs(noInvoice)}')" class="ons-btn ons-btn-danger w-full py-2.5 font-bold">Otorisasi PIN &amp; Sah-kan Retur</button>
    </div>`, '580px');
  };

  global.submitPosVoidReturn = async (noInvoice) => {
    if (_posVoidSubmitting) return;
    _posVoidSubmitting = true;
    const voidBtn = document.getElementById('posVoidSubmitBtn');
    const origVoidBtnText = voidBtn ? voidBtn.textContent : '';
    if (voidBtn) {
      voidBtn.disabled = true;
      voidBtn.textContent = 'Memproses Retur...';
    }
    try {
      const modeEl = document.querySelector('input[name="voidMode"]:checked');
      const mode = modeEl ? modeEl.value : 'FULL';
      const payload = {
        no_invoice: noInvoice,
        alasan: (document.getElementById('voidAlasanInp') || {}).value || 'Retur PIN',
        pin_override: (document.getElementById('voidPinInp') || {}).value || ''
      };
      if (mode === 'PARTIAL' && activeVoidItems.length) {
        const returItems = [];
        activeVoidItems.forEach((it, idx) => {
          const sisaAktif = Math.max(0, Number(it.qty || 0) - Number(it.qty_retur || 0));
          const domKey = it.id_detail || ('row_' + idx);
          const inp = document.getElementById(`voidQty_${domKey}`);
          const qSel = Math.max(0, Math.min(sisaAktif, Math.floor(Number(inp ? inp.value : 0))));
          if (qSel > 0) returItems.push({ id_detail: it.id_detail, id_obat: it.id_obat, qty: qSel });
        });
        if (!returItems.length) {
          global.toast('Pilih minimal 1 item dengan Qty Retur > 0, atau pilih mode Void Seluruh Sisa Nota.', 'warn');
          return;
        }
        payload.retur_items = returItems;
      }
      const promptMode = mode === 'PARTIAL' ? 'Retur Sebagian' : 'Void / Retur Penuh';
      if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction({ tone: 'danger', title: 'Konfirmasi Otorisasi Retur', message: 'Sah-kan <b>' + S().esc(promptMode) + '</b> untuk nota <b>' + S().esc(noInvoice) + '</b>?', plainText: 'Konfirmasi: Sah-kan ' + promptMode + ' untuk nota ' + noInvoice + '?', confirmText: 'Ya, Sah-kan Retur' }))) return;
      const voidFp = JSON.stringify({ no_invoice: noInvoice, mode, alasan: payload.alasan, retur_items: payload.retur_items || null });
      if (!_activeVoidRequestId || (_activeVoidRequestFp && _activeVoidRequestFp !== voidFp)) {
        _activeVoidRequestId = 'VOID-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      }
      _activeVoidRequestFp = voidFp;
      const res = await API().callApi('pos.voidReturn', payload, { isWrite: true, requestId: _activeVoidRequestId });
      _activeVoidRequestId = '';
      _activeVoidRequestFp = '';
      try {
        if (global.sessionStorage && res && res.no_invoice) {
          global.sessionStorage.removeItem('ons_pub_receipt_' + res.no_invoice);
        }
      } catch (_) {}
      S().closeModal();
      const labelMode = res.is_partial ? 'Retur Sebagian' : 'Retur Penuh / Void';
      global.toast(`${labelMode} ${res.no_invoice} disahkan (${res.restored_qty || res.restored_items} unit stok kembali).`, 'ok');
      await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
    } catch (e) {
      global.toast(e.message, 'err');
    } finally {
      _posVoidSubmitting = false;
      const b = document.getElementById('posVoidSubmitBtn');
      if (b) {
        b.disabled = false;
        if (origVoidBtnText) b.textContent = origVoidBtnText;
      }
    }
  };

  // Fitur pengantaran/delivery dinonaktifkan sesuai kebijakan apotek
  global.openPosDeliveryModal = () => {};

  function _renderPosQrisModalBodyHtml(amount, inv) {
    const qrisPayload = (S().buildQrisEmvcoPayload ? S().buildQrisEmvcoPayload(amount, inv || 'INV-POS') : '') || '';
    if (!qrisPayload) {
      return `<div class="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300 space-y-1 text-left">
        <div class="font-bold">NMID / QRIS Apotek Belum Diatur</div>
        <div>NMID / QRIS Apotek belum diatur di <b>Pengaturan &rarr; Profil Bisnis</b>. Gunakan mesin QRIS/EDC kasir fisik atau lengkapi NMID terlebih dahulu.</div>
      </div>`;
    }
    const mc = S().getQrisMerchantConfig ? S().getQrisMerchantConfig() : null;
    const rawNmid = mc ? String(mc.nmid || '').trim() : String(((S().getStoreProfile ? S().getStoreProfile() : {}) || {}).qris_nmid || '').trim();
    const isValidNmid = Boolean(rawNmid && rawNmid !== 'ID1020000000001' && !/^0+$/.test(rawNmid));
    const nmidBadge = isValidNmid ? `NMID: ${S().esc(rawNmid)}` : 'QRIS Terkonfigurasi';
    let qrSvgHtml = '';
    let qrErrMsg = '';
    try {
      qrSvgHtml = S().renderSvgQr ? S().renderSvgQr(qrisPayload, 175) : '';
    } catch (qrErr) {
      qrErrMsg = (qrErr && qrErr.message) ? String(qrErr.message) : 'Data QRIS melebihi kapasitas maksimum QR Code.';
    }
    if (!qrSvgHtml || qrErrMsg) {
      return `<div class="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-xs text-red-700 dark:text-red-300 space-y-1 text-left">
        <div class="font-bold">Gagal Membuat QR Code QRIS</div>
        <div>${S().esc(qrErrMsg || 'Data QRIS melebihi kapasitas maksimum QR Code.')} Periksa <b>Payload QRIS Statis</b> di Pengaturan &rarr; Profil Bisnis atau gunakan mesin QRIS/EDC fisik.</div>
      </div>`;
    }
    const netAmt = Math.max(0, Math.round(Number(amount || 0)));
    const qrisLabel = netAmt >= 1
      ? `QRIS Dinamis EMVCo BI: Nominal Tepat <span id="posQrisAmtSpan" class="font-mono-num">${S().rp(netAmt)}</span>`
      : `QRIS Statis Merchant: Tagihan <span id="posQrisAmtSpan" class="font-mono-num">${S().rp(0)}</span>`;
    return `
      <div class="flex justify-center">${qrSvgHtml}</div>
      <div class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-mono-num font-bold">${nmidBadge}</div>
      <div class="text-xs font-bold text-emerald-600">${qrisLabel}</div>
      <div class="text-[11px]" style="color:var(--ons-text-soft)">Minta pasien scan QR di atas melalui m-Banking / e-Wallet, lalu konfirmasi pembayaran masuk.</div>
    `;
  }

  function _calcPosMaxRedeemInfo(cart, member) {
    const tots = computePosCartTotals(cart, 0);
    const maxRedeemRp = Math.max(
      0,
      Number(tots.subAfterItemDisc || 0) - Number(tots.diskonGlobal || 0) + Number(tots.totalBiayaTambahan || 0)
    );
    const cartMaxPoin = Math.floor(maxRedeemRp / 100);
    const memberPoin = member ? Math.max(0, Math.floor(Number(member.poin_loyalitas || 0))) : 0;
    const maxRedeemPoin = member ? Math.min(memberPoin, cartMaxPoin) : 0;
    return { tots, maxRedeemRp, cartMaxPoin, memberPoin, maxRedeemPoin };
  }

  global.openPosCheckoutModal = (metode, total, forceSupervisorPin) => {
    const stOpen = S().AppState;
    if (!stOpen.cabangId || String(stOpen.cabangId).toUpperCase() === 'ALL') {
      global.toast('Pilih cabang spesifik sebelum transaksi kasir.', 'warn');
      return;
    }
    const cfgOpen = S().getStoreSettings ? S().getStoreSettings() : {};
    const isOnlineOpen = (typeof navigator === 'undefined' || navigator.onLine !== false) && !(API().isDemoMode && API().isDemoMode());
    const activeShiftOpen = _getActiveBranchShift(stOpen);
    if (isOnlineOpen && !activeShiftOpen && cfgOpen.wajib_buka_shift !== false && cfgOpen.require_open_shift !== false) {
      global.toast('Buka Shift Kasir terlebih dahulu sebelum melakukan transaksi.', 'warn');
      if (typeof global.openBukaShiftModal === 'function') global.openBukaShiftModal();
      return;
    }
    const cart = stOpen.carts[stOpen.activeCartIdx];
    if (!cart || !cart.items.length) { global.toast('Keranjang masih kosong!', 'warn'); return; }
    if (total === undefined || total === null || !Number.isFinite(Number(total))) {
      total = computePosCartTotals(cart).grandTotal;
    }
    const allowNeg = Boolean(cfgOpen && cfgOpen.allow_negative_stock);
    if (!allowNeg) {
      for (const it of cart.items) {
        const needBase = _cartBaseQtyForObat(cart, it.id_obat, -1);
        const sellStok = S().getSellableStok(it.id_obat);
        if (needBase > sellStok) {
          const otherHeld = _reservedOtherCartsBaseQty(cart, it.id_obat);
          const msgHeld = otherHeld > 0 ? `, tertahan di antrean lain ${otherHeld}` : '';
          global.toast(`Stok layak jual ${it.nama_dagang} tidak mencukupi (tersedia ${sellStok}${msgHeld}, butuh ${needBase}).`, 'err');
          return;
        }
      }
    }
    const seeCost = S().canSeeFinancialCost ? S().canSeeFinancialCost() : false;
    const cdss = S().checkCartCdss(cart);
    const estHppCart = _estimateCartFefoHpp(cart);
    const modalCartTots = computePosCartTotals(cart, 0);
    const netRevModal = _calcPosCartProductNetRev(cart, modalCartTots);
    const cfgPos = S().getStoreSettings ? S().getStoreSettings() : {};
    const cegahRugi = cfgPos.cegah_penjualan_rugi !== false;
    const isBelowHpp = cegahRugi && ((estHppCart > 0 && netRevModal < estHppCart) || Boolean(forceSupervisorPin));
    const maxKasirDiscPct = Number(cfgPos.max_kasir_discount_pct !== undefined ? cfgPos.max_kasir_discount_pct : 10);
    const brutoCart = cart.items.reduce((s, it) => s + (Number(it.harga_jual || 0) * Number(it.qty || 0)), 0);
    const totalDiscCart = Number(cart.diskon_global || 0) + cart.items.reduce((s, it) => {
      const lg = Math.max(0, Number(it.harga_jual || 0) * Number(it.qty || 0));
      return s + Math.min(lg, Math.max(0, Number(it.diskon_item || 0)));
    }, 0);
    const discPctCartRaw = brutoCart > 0 ? (totalDiscCart / brutoCart) * 100 : 0;
    const discPctCart = Math.round(discPctCartRaw * 10) / 10;
    const isOverKasirDisc = !seeCost && maxKasirDiscPct >= 0 && discPctCartRaw > maxKasirDiscPct;
    const hasLowerCustomPrice = !seeCost && (cart.items || []).some((it) => it && it.harga_katalog !== undefined && Number(it.harga_jual || 0) < Number(it.harga_katalog || 0) - 1);
    const todayIsoDebt = S().witaYmd ? S().witaYmd() : toLocalYmd_(new Date());
    const hasOverdueDebt = metode === 'PIUTANG' && Boolean(cfgPos.cegah_jual_piutang_macet) && (S().AppState.piutangPelanggan || []).some((p) => {
      if (String(p.status_piutang || '').toUpperCase() === 'LUNAS' || Number(p.sisa_piutang || 0) <= 0) return false;
      const matchMem = (cart.id_member && cart.id_member !== 'UMUM')
        ? String(p.id_member) === String(cart.id_member)
        : (cart.pelanggan_nama && String(p.nama_pelanggan || '').trim().toLowerCase() === String(cart.pelanggan_nama).trim().toLowerCase());
      return matchMem && p.tgl_jatuh_tempo && String(p.tgl_jatuh_tempo).slice(0, 10) < todayIsoDebt;
    });
    const requiresApjAuth = Boolean(cdss.needsApjPin || isBelowHpp || isOverKasirDisc || hasLowerCustomPrice || hasOverdueDebt || forceSupervisorPin);
    const member = S().AppState.members.find((m) => m.id_member === cart.id_member);
    const maxRedeemInfo = _calcPosMaxRedeemInfo(cart, member);
    const maxRedeemPoin = maxRedeemInfo.maxRedeemPoin;
    const invPreview = 'INV-' + (S().witaYmd ? S().witaYmd() : toLocalYmd_(new Date())).replace(/-/g, '') + '-POS';
    global._posModalInvPreview = invPreview;
    const totalQty = cart.items.reduce((s, it) => s + Number(it.qty || 0), 0);
    function _computeSmartCashDenominations(tot) {
      const t = Math.max(0, Number(tot || 0));
      if (t <= 0) return [];
      const roundUp = (step, v) => Math.ceil(v / step) * step;
      const candidates = new Set();
      if (t < 100000 && t % 5000 !== 0) candidates.add(roundUp(5000, t));
      if (t < 100000 && t % 10000 !== 0) candidates.add(roundUp(10000, t));
      if (t >= 50000 && t % 50000 !== 0) candidates.add(roundUp(50000, t));
      if (t >= 100000 && t % 100000 !== 0) candidates.add(roundUp(100000, t));
      [10000, 20000, 50000, 100000, 200000, 500000].forEach((bn) => {
        if (bn > t && bn <= Math.max(100000, t * 2.2)) candidates.add(bn);
      });
      return Array.from(candidates).filter((v) => v > t).sort((a, b) => a - b).slice(0, 4);
    }
    const smartDenoms = _computeSmartCashDenominations(total);

    S().openModal(`<div class="p-6 space-y-4">
      <div class="flex justify-between items-start gap-2">
        <div>
          <h3 class="font-bold text-lg">Konfirmasi Pembayaran POS (${S().esc(metode)})</h3>
          <div class="text-xs" style="color:var(--ons-text-soft)">${cart.items.length} item (${totalQty} qty) &bull; ${S().esc(member ? member.nama_pasien : (cart.pelanggan_nama || 'Pasien Umum'))} &bull; ${S().esc(cart.channel || 'Toko Fisik')}</div>
        </div>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl px-1">&times;</button>
      </div>
      <div class="p-4 rounded-xl text-center border" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
        <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Total Tagihan Akhir</div>
        <div id="posModalTotalDisplay" class="text-3xl font-extrabold font-mono-num text-blue-600 mt-0.5">${S().rp(total)}</div>
        ${(() => {
          const tots = computePosCartTotals(cart);
          if (tots.totalBiayaTambahan <= 0) return '';
          const parts = [];
          if (tots.biayaServis > 0) parts.push('Servis ' + S().rp(tots.biayaServis));
          if (tots.biayaEmbalase > 0) parts.push('Embalase ' + S().rp(tots.biayaEmbalase));
          if (tots.ongkosKirim > 0) parts.push('Ongkir ' + S().rp(tots.ongkosKirim));
          if (tots.biayaLainnya > 0) parts.push('Lainnya ' + S().rp(tots.biayaLainnya));
          return `<div class="text-[11px] font-mono-num mt-1" style="color:var(--ons-text-soft)">Termasuk ${S().esc(parts.join(' • '))}</div>`;
        })()}
      </div>

      <div id="posBelowHppAlertBox" data-est-hpp="${estHppCart}" data-ppn="${Number(cart.pajak_ppn || 0)}" data-cegah-rugi="${cegahRugi ? '1' : '0'}" data-see-cost="${seeCost ? '1' : '0'}" class="p-3 rounded-xl border border-red-500 bg-red-500/15 text-xs space-y-1 text-red-700 dark:text-red-300 ${isBelowHpp ? '' : 'hidden'}">
        <div class="font-extrabold">&#9888;&#65039; GUARD ANTI-RUGI: HARGA JUAL DI BAWAH HPP MODAL!</div>
        <div id="posBelowHppAlertDetail">Total Jual Bersih: <b class="font-mono-num">${S().rp(netRevModal)}</b>${seeCost ? ` &bull; Modal HPP: <b class="font-mono-num">${S().rp(estHppCart)}</b> (Selisih Rugi: <b class="font-mono-num">${S().rp(Math.max(0, estHppCart - netRevModal))}</b>)` : ' &bull; Di bawah batas minimum modal'}. Wajib otorisasi PIN APJ/Pemilik.</div>
      </div>

      ${isOverKasirDisc ? `<div class="p-3 rounded-xl border border-amber-500 bg-amber-500/15 text-xs space-y-1 text-amber-800 dark:text-amber-200">
        <div class="font-extrabold">GUARD BATAS DISKON KASIR (${discPctCart}% &gt; Maks ${maxKasirDiscPct}%)</div>
        <div>Total diskon <b class="font-mono-num">${S().rp(totalDiscCart)}</b> (${discPctCart}%) melebihi batas maksimal diskon kasir (${maxKasirDiscPct}%). Wajib otorisasi PIN Pemilik/APJ.</div>
      </div>` : ''}

      ${maxRedeemPoin > 0 ? `<div class="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-1.5 text-xs">
        <div class="flex items-center justify-between gap-2">
          <label for="posRedeemPoinInp" class="font-bold text-emerald-700 dark:text-emerald-300">Tukar Poin Loyalitas Member (1 Poin = Rp 100)</label>
          <span class="font-mono-num text-[11px]" style="color:var(--ons-text-soft)">Saldo: <b>${Number(member.poin_loyalitas || 0)}</b> pts (Maks ${maxRedeemPoin})</span>
        </div>
        <div class="flex items-center gap-2">
          <input id="posRedeemPoinInp" type="number" min="0" max="${maxRedeemPoin}" value="0" oninput="window.onPosModalRedeemChange(${total})" onblur="window.onPosModalRedeemChange(${total}, true)" class="ons-input font-mono-num text-xs flex-1 py-1.5"/>
          <button type="button" onclick="const el=document.getElementById('posRedeemPoinInp');if(el){el.value=${maxRedeemPoin};window.onPosModalRedeemChange(${total});}" class="ons-btn ons-btn-ghost text-[11px] py-1 px-2.5">Pakai Maks</button>
        </div>
        <div id="posRedeemDiscInfo" class="text-[11px] font-mono-num text-emerald-600">Potongan poin: Rp 0</div>
      </div>` : ''}

      ${metode === 'QRIS' ? `<div id="posQrisSvgBox" class="text-center space-y-2 p-3 rounded-xl border" style="border-color:var(--ons-border)">${_renderPosQrisModalBodyHtml(total, invPreview)}</div>` : ''}

      ${metode === 'TRANSFER' ? `<div class="p-3.5 rounded-xl border space-y-2.5 text-xs" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
        <div class="font-bold">Detail Transfer Bank / Mesin EDC</div>
        <div class="flex flex-wrap gap-1.5">
          ${['Transfer BCA', 'Transfer BRI', 'Transfer Mandiri', 'Transfer BNI', 'Mesin EDC Debit/Kredit'].map((ch, i) => `
            <button type="button" onclick="document.getElementById('posTransferBank').value='${S().escJs(ch)}';document.querySelectorAll('.ons-trf-chip').forEach((b)=>b.classList.remove('is-active'));this.classList.add('is-active');" class="ons-pos-chip ons-trf-chip ${i === 0 ? 'is-active' : ''}">${ch}</button>
          `).join('')}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div><label class="font-semibold block mb-1">Kanal Bank / EDC</label><input id="posTransferBank" class="ons-input text-xs" value="Transfer BCA"/></div>
          <div><label class="font-semibold block mb-1">No. Referensi / Approval Code</label><input id="posTransferRef" class="ons-input font-mono-num text-xs" placeholder="Opsional: 6 digit ref / trace"/></div>
        </div>
      </div>` : ''}

      ${metode === 'SPLIT' ? `<div class="p-3.5 rounded-xl border space-y-2.5 text-xs" style="border-color:var(--ons-border)">
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold">Kalkulator Pembayaran Split (Tunai + Non-Tunai)</span>
          <div class="flex items-center gap-1.5">
            <select id="posSplitNonTunaiMode" class="ons-select w-auto py-1 px-2 text-[11px] font-semibold" style="min-height:30px">
              <option value="QRIS">QRIS</option>
              <option value="TRANSFER">Transfer / EDC</option>
            </select>
            <button type="button" onclick="window.setPosSplitHalf(${total})" class="ons-quick-denom text-[11px]">Bagi 50:50</button>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-semibold block mb-1">Tunai (Rp)</label><input id="posSplitTunai" type="text" inputmode="numeric" value="${S().formatDots(Math.floor(total / 2))}" oninput="window.syncSplitOther(${total});" class="ons-input ons-currency-input font-mono-num"/></div>
          <div><label class="font-semibold block mb-1">Nominal Non-Tunai (Rp)</label><input id="posSplitNonTunai" type="text" inputmode="numeric" value="${S().formatDots(total - Math.floor(total / 2))}" oninput="window.updateSplitCheck(${total});" class="ons-input ons-currency-input font-mono-num"/></div>
        </div>
        <div id="posSplitStatusSpan" class="text-[11px] font-bold text-emerald-600">Total Split seimbang (${S().rp(total)})</div>
      </div>` : ''}

      ${metode === 'TUNAI' ? `<div class="space-y-3">
        <!-- Hero Button: Uang Pas -->
        <button type="button" onclick="window.setPosTunaiExact(${total})" class="ons-pos-cash-hero-btn w-full min-h-[46px] p-2.5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-between shadow-md transition-all active:scale-[0.98]">
          <span class="flex items-center gap-2">
            <span class="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shadow-inner"><svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/></svg></span>
            <span>Uang Pas (Tanpa Kembalian)</span>
          </span>
          <span class="font-mono-num font-black text-xs sm:text-sm px-2.5 py-1 rounded-lg bg-white/25 tracking-wide">${S().rp(total)}</span>
        </button>

        <!-- Input Nominal Tunai -->
        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="text-xs font-bold text-slate-700 dark:text-slate-300">Uang Tunai Diterima (Rp)</label>
            <span class="text-[11px]" style="color:var(--ons-text-soft)">Tekan Enter untuk cetak struk</span>
          </div>
          <input id="posTunaiBayar" type="text" inputmode="numeric" class="ons-input ons-currency-input font-mono-num text-xl font-black py-2.5 rounded-xl text-blue-600 dark:text-blue-400" value="${S().formatDots(total)}" oninput="window.updatePosTunaiChange(${total});" onkeydown="if(event.key==='Enter'){event.preventDefault();var _cb=document.getElementById('posModalConfirmBtn');if(_cb&&!_cb.disabled)_cb.click();}"/>
        </div>

        <!-- Pecahan Uang Kertas Cepat dengan Estimasi Kembalian -->
        ${smartDenoms.length ? `
        <div class="space-y-1">
          <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Pecahan Uang Kertas Cepat:</div>
          <div class="grid grid-cols-2 sm:grid-cols-${Math.min(4, smartDenoms.length)} gap-1.5">
            ${smartDenoms.map((d) => {
              const change = d - total;
              return `
              <button type="button" onclick="window.setPosTunaiVal(${d}, ${total})" class="ons-pos-denom-card p-2 rounded-xl border flex flex-col items-center justify-center text-center transition-all hover:border-blue-500 hover:bg-blue-500/5 active:scale-[0.97]" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
                <span class="font-black text-xs font-mono-num" style="color:var(--ons-text-main)">${S().rp(d)}</span>
                <span class="text-[9.5px] font-bold text-emerald-600 dark:text-emerald-400 font-mono-num">Kembali ${S().rp(change)}</span>
              </button>`;
            }).join('')}
          </div>
        </div>` : ''}

        <!-- Bar Tambah Lembaran & Numpad Touch Toggle -->
        <div class="flex items-center justify-between gap-1.5 pt-0.5 text-xs">
          <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 shrink-0">+ Lembaran:</span>
          <div class="flex items-center gap-1 flex-wrap justify-end">
            <button type="button" onclick="window.addPosTunaiBill(10000, ${total})" class="ons-quick-denom text-[10.5px] font-bold py-1 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-500">+10rb</button>
            <button type="button" onclick="window.addPosTunaiBill(20000, ${total})" class="ons-quick-denom text-[10.5px] font-bold py-1 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-500">+20rb</button>
            <button type="button" onclick="window.addPosTunaiBill(50000, ${total})" class="ons-quick-denom text-[10.5px] font-bold py-1 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-500">+50rb</button>
            <button type="button" onclick="window.addPosTunaiBill(100000, ${total})" class="ons-quick-denom text-[10.5px] font-bold py-1 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-500">+100rb</button>
            <button type="button" onclick="window.clearPosTunaiInput(${total})" class="ons-quick-denom text-[10.5px] font-bold py-1 px-2 rounded-lg text-red-500 border border-red-500/30 hover:bg-red-500/10" title="Bersihkan input">C</button>
            <button type="button" onclick="window.togglePosTunaiNumpad()" class="ons-quick-denom text-[10.5px] font-bold py-1 px-2 rounded-lg text-blue-600 dark:text-blue-400 border border-blue-500/30 hover:bg-blue-500/10 inline-flex items-center gap-1" title="Buka/Tutup Papan Angka Layar Sentuh"><svg class="w-3 h-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>Touch</button>
          </div>
        </div>

        <!-- Papan Angka Layar Sentuh (Virtual Numpad) -->
        <div id="posTunaiNumpadBox" class="hidden pt-1">
          <div class="grid grid-cols-3 gap-1.5 max-w-[280px] mx-auto p-2 rounded-2xl border shadow-sm" style="background:var(--ons-bg-card);border-color:var(--ons-border)">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9, '000', 0, '⌫'].map((k) => `
              <button type="button" onclick="window.handlePosNumpadKey('${S().escJs(k)}', ${total})" class="ons-btn font-mono-num font-bold text-sm py-2 rounded-xl border flex items-center justify-center active:scale-[0.96] transition-all" style="background:var(--ons-bg-subtle);border-color:var(--ons-border);color:var(--ons-text-main)">${k}</button>
            `).join('')}
          </div>
        </div>

        <!-- Kembalian Box -->
        <div id="posKembalianBox" class="p-3.5 rounded-xl flex justify-between items-center font-bold border transition-all" style="background:var(--ons-bg-subtle);border-color:rgba(16, 185, 129, 0.4)">
          <div class="flex items-center gap-2">
            <span id="posKembalianIcon" class="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-black"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg></span>
            <span class="text-xs" id="posKembalianLabel">Kembalian Pelanggan:</span>
          </div>
          <span id="posKembalianSpan" class="text-xl font-mono-num text-emerald-600 font-black">Rp 0</span>
        </div>
      </div>` : ''}

      ${metode === 'PIUTANG' ? `<div class="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/5 space-y-2.5 text-xs">
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold text-amber-700 dark:text-amber-300">Pencatatan Piutang / Tempo Pelanggan &amp; Mitra</span>
          <div class="flex gap-1">
            ${[7, 14, 30].map((dHari) => `<button type="button" onclick="document.getElementById('posPiutangJt').value=(ONSStore.witaYmd?ONSStore.witaYmd(${dHari}):ONSStore.localYmd(${dHari}))" class="ons-quick-denom text-[10px]">+${dHari}h</button>`).join('')}
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div><label class="font-semibold block mb-1">Nama Penanggung Jawab *</label><input id="posPiutangNama" class="ons-input text-xs" value="${S().esc(cart.pelanggan_nama || (member && member.nama_pasien) || '')}" placeholder="Nama pasien / klinik mitra"/></div>
          <div><label class="font-semibold block mb-1">Tgl Jatuh Tempo *</label><input id="posPiutangJt" type="date" class="ons-input font-mono-num text-xs" value="${S().witaYmd ? S().witaYmd(14) : (S().localYmd ? S().localYmd(14) : toLocalYmd_(new Date(Date.now() + 14 * 86400000)))}"/></div>
          <div><label class="font-semibold block mb-1">DP / Uang Muka Sekarang (Rp)</label><input id="posPiutangDp" type="text" inputmode="numeric" value="${S().formatDots(0)}" oninput="window.updatePosPiutangSisa(${total});" class="ons-input ons-currency-input font-mono-num text-xs"/></div>
          <div><label class="font-semibold block mb-1">Metode DP</label><select id="posPiutangMetodeDp" aria-label="Metode DP" class="ons-select text-xs"><option value="TUNAI">Tunai (Laci Kasir)</option><option value="QRIS">QRIS</option><option value="TRANSFER_BANK">Transfer Bank</option></select></div>
          <div><label class="font-semibold block mb-1">Batas Plafon Kredit (Rp)</label><input id="posPiutangPlafon" type="text" inputmode="numeric" class="ons-input ons-currency-input font-mono-num text-xs ${seeCost ? '' : 'opacity-70 cursor-not-allowed'}" value="${S().formatDots(Number(cfgPos.default_plafon_kredit || 2000000))}" ${seeCost ? '' : 'readonly disabled title="Hanya Pemilik/APJ yang dapat mengubah batas plafon kredit"'}/></div>
          <div><label class="font-semibold block mb-1">Catatan Tempo</label><input id="posPiutangNote" class="ons-input text-xs" placeholder="Tagihan akhir bulan / resep kronis"/></div>
        </div>
        <div class="flex justify-between items-center font-bold pt-1">
          <span style="color:var(--ons-text-soft)">Sisa Piutang Dicatat (BELUM_LUNAS):</span>
          <span id="posPiutangSisaSpan" class="font-mono-num text-amber-600 text-sm">${S().rp(total)}</span>
        </div>
      </div>` : ''}

      ${(() => {
        const baseApjReq = Boolean(cdss.needsApjPin || isOverKasirDisc || hasLowerCustomPrice || hasOverdueDebt || forceSupervisorPin);
        const baseApjReason = hasOverdueDebt
          ? 'Piutang Jatuh Tempo Belum Lunas'
          : (isOverKasirDisc
              ? `Diskon ${discPctCart}% > Batas Kasir ${maxKasirDiscPct}%`
              : (hasLowerCustomPrice ? 'Harga Jual Diturunkan di Bawah Harga Katalog' : 'Obat Keras / Narkotika / Peringatan CDSS'));
        const initApjReason = hasOverdueDebt
          ? 'Piutang Jatuh Tempo Belum Lunas'
          : (isBelowHpp ? 'Guard Anti-Rugi Jual < HPP' : baseApjReason);
        return `<div id="posApjAuthSection" data-base-req="${baseApjReq ? '1' : '0'}" data-base-reason="${S().esc(baseApjReason)}" class="p-3 rounded-xl border border-red-500/40 bg-red-500/10 space-y-2 ${requiresApjAuth ? '' : 'hidden'}">
          <div class="text-xs font-bold text-red-600">&#128274; OTORISASI PIN PEMILIK / APJ DIPERLUKAN (<span id="posApjAuthReason">${S().esc(initApjReason)}</span>)</div>
          <input id="posApjPinInput" type="password" maxlength="6" autocomplete="off" class="ons-input font-mono-num" placeholder="Masukkan 6 Digit PIN Pemilik / APJ${API().isDemoMode() ? ' (Demo: 123456)' : ''}" onkeydown="if(event.key==='Enter'){event.preventDefault();var _cb=document.getElementById('posModalConfirmBtn');if(_cb&&!_cb.disabled)_cb.click();}"/>
        </div>`;
      })()}

      <div>
        <label class="text-xs font-semibold block mb-1">Nomor WA Pembeli (Opsional, untuk Kirim Struk Gratis)</label>
        <input id="posWaStrukTarget" type="tel" class="ons-input font-mono-num text-xs" value="${S().esc(cart.no_wa || (member && member.no_hp) || '')}" placeholder="0812xxxx / 62812xxxx (atau isi setelah nota terbit)"/>
      </div>

      <button id="posModalConfirmBtn" onclick="window.executePosCheckout('${S().escJs(metode)}', ${total}, ${requiresApjAuth})" class="ons-btn ons-btn-emerald w-full py-3 font-bold">${metode === 'PIUTANG' ? 'Catat Piutang Tempo, Potong FEFO &amp; Terbitkan Nota' : 'Proses Transaksi, Potong FEFO &amp; Cetak Struk'}</button>
    </div>`, '540px');
  };

  function _getEffectiveModalRedeemCap(cart, inp) {
    const attrMax = (inp && inp.max !== undefined && inp.max !== '')
      ? Math.max(0, Math.floor(Number(inp.max) || 0))
      : Infinity;
    if (!cart || !Array.isArray(cart.items) || !cart.items.length) {
      return attrMax;
    }
    const stNow = S() && S().AppState;
    const member = (stNow && Array.isArray(stNow.members))
      ? stNow.members.find((m) => m.id_member === cart.id_member)
      : null;
    const info = _calcPosMaxRedeemInfo(cart, member);
    const cartCeiling = member ? info.maxRedeemPoin : info.cartMaxPoin;
    return Math.min(cartCeiling, attrMax);
  }

  function _getModalNetTotal(baseTotal) {
    const inp = document.getElementById('posRedeemPoinInp');
    const rawPts = Math.max(0, Math.floor(Number((inp && inp.value) || 0)));
    const cart = typeof getPosActiveCart === 'function' ? getPosActiveCart() : null;
    const capPts = _getEffectiveModalRedeemCap(cart, inp);
    const pts = Math.min(rawPts, capPts);
    if (cart && Array.isArray(cart.items) && cart.items.length && pts > 0) {
      return computePosCartTotals(cart, pts * 100).grandTotal;
    }
    if (baseTotal !== undefined && baseTotal !== null && Number.isFinite(Number(baseTotal))) {
      return Math.max(0, Number(baseTotal) - pts * 100);
    }
    return cart ? computePosCartTotals(cart, 0).grandTotal : 0;
  }

  global.onPosModalRedeemChange = (baseTotal, normalizeEmpty) => {
    const inp = document.getElementById('posRedeemPoinInp');
    if (inp) {
      const rawStr = String(inp.value == null ? '' : inp.value);
      const trimmed = rawStr.trim();
      const cart = typeof getPosActiveCart === 'function' ? getPosActiveCart() : null;
      const capPts = _getEffectiveModalRedeemCap(cart, inp);
      if (cart && Array.isArray(cart.items) && cart.items.length && Number.isFinite(capPts)) {
        inp.max = String(capPts);
      }
      let pts = 0;
      if (trimmed === '') {
        pts = 0;
        if (normalizeEmpty === true) inp.value = '0';
      } else {
        const parsed = Number(trimmed);
        pts = Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
        if (Number.isFinite(capPts) && pts > capPts) { pts = capPts; }
        if (rawStr !== String(pts) && (normalizeEmpty === true || !Number.isFinite(parsed) || parsed < 0 || (Number.isFinite(capPts) && parsed > capPts) || parsed !== pts)) {
          inp.value = String(pts);
        }
      }
      const info = document.getElementById('posRedeemDiscInfo');
      if (info) info.textContent = 'Potongan poin: ' + S().rp(pts * 100);
    }
    if (typeof global.recalcPosModalNetTotal === 'function') {
      global.recalcPosModalNetTotal(baseTotal, global._posModalInvPreview || 'INV-POS');
    }
  };

  global.updatePosTunaiChange = (baseTotal) => {
    const net = _getModalNetTotal(baseTotal);
    const inp = document.getElementById('posTunaiBayar');
    const lbl = document.getElementById('posKembalianLabel');
    const sp = document.getElementById('posKembalianSpan');
    const ico = document.getElementById('posKembalianIcon');
    const box = document.getElementById('posKembalianBox');
    const confirmBtn = document.getElementById('posModalConfirmBtn');
    if (!inp || !sp) return;
    const paid = window.parseNumber ? window.parseNumber(inp.value || 0) : Number(inp.value || 0);
    const diff = paid - net;
    if (diff < 0) {
      if (lbl) lbl.textContent = 'Uang Kurang:';
      if (ico) {
        ico.textContent = '!';
        ico.className = 'w-6 h-6 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center text-xs font-black';
      }
      if (box) box.style.borderColor = 'rgba(239, 68, 68, 0.4)';
      sp.textContent = S().rp(Math.abs(diff));
      sp.className = 'text-xl font-mono-num text-red-600 font-extrabold';
      if (confirmBtn) {
        confirmBtn.disabled = true;
        confirmBtn.classList.add('opacity-50', 'cursor-not-allowed');
      }
    } else {
      if (lbl) lbl.textContent = diff === 0 ? 'Uang Pas (Tanpa Kembalian):' : 'Kembalian Pelanggan:';
      if (ico) {
        ico.innerHTML = '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
        ico.className = 'w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-black';
      }
      if (box) box.style.borderColor = 'rgba(16, 185, 129, 0.4)';
      sp.textContent = S().rp(diff);
      sp.className = 'text-xl font-mono-num text-emerald-600 font-extrabold';
      if (confirmBtn) {
        confirmBtn.disabled = false;
        confirmBtn.classList.remove('opacity-50', 'cursor-not-allowed');
      }
    }
  };

  global.setPosTunaiExact = (baseTotal) => {
    const net = _getModalNetTotal(baseTotal);
    const inp = document.getElementById('posTunaiBayar');
    if (inp) { inp.value = S().formatDots(net); global.updatePosTunaiChange(baseTotal); }
  };

  global.setPosTunaiVal = (val, baseTotal) => {
    const inp = document.getElementById('posTunaiBayar');
    if (inp) { inp.value = S().formatDots(val); global.updatePosTunaiChange(baseTotal); }
  };

  global.addPosTunaiBill = (billVal, baseTotal) => {
    const inp = document.getElementById('posTunaiBayar');
    if (!inp) return;
    const currentVal = window.parseNumber ? window.parseNumber(inp.value || 0) : Number(inp.value || 0);
    const nextVal = currentVal + Number(billVal || 0);
    inp.value = S().formatDots(nextVal);
    global.updatePosTunaiChange(baseTotal);
  };

  global.clearPosTunaiInput = (baseTotal) => {
    const inp = document.getElementById('posTunaiBayar');
    if (inp) {
      inp.value = '0';
      global.updatePosTunaiChange(baseTotal);
      inp.focus();
      inp.select && inp.select();
    }
  };

  global.handlePosNumpadKey = (key, baseTotal) => {
    const inp = document.getElementById('posTunaiBayar');
    if (!inp) return;
    let raw = String(window.parseNumber ? window.parseNumber(inp.value || 0) : 0);
    if (key === '⌫') {
      raw = raw.length > 1 ? raw.slice(0, -1) : '0';
    } else if (key === '000') {
      raw = raw === '0' ? '0' : (raw + '000');
    } else {
      raw = raw === '0' ? String(key) : (raw + String(key));
    }
    inp.value = S().formatDots(Number(raw));
    global.updatePosTunaiChange(baseTotal);
    if (S().playFeedback) S().playFeedback('key');
  };

  global.togglePosTunaiNumpad = () => {
    const np = document.getElementById('posTunaiNumpadBox');
    if (np) np.classList.toggle('hidden');
  };

  global.updatePosPiutangSisa = (baseTotal) => {
    const net = _getModalNetTotal(baseTotal);
    const dp = Math.min(net, Math.max(0, window.parseNumber ? window.parseNumber((document.getElementById('posPiutangDp') || {}).value || 0) : Number((document.getElementById('posPiutangDp') || {}).value || 0)));
    const sp = document.getElementById('posPiutangSisaSpan');
    if (sp) sp.textContent = S().rp(Math.max(0, net - dp));
  };

  global.setPosSplitHalf = (baseTotal) => {
    const net = _getModalNetTotal(baseTotal);
    const tInp = document.getElementById('posSplitTunai');
    const ntInp = document.getElementById('posSplitNonTunai');
    if (tInp) tInp.value = S().formatDots(Math.floor(net / 2));
    if (ntInp) ntInp.value = S().formatDots(net - Math.floor(net / 2));
    global.updateSplitCheck(baseTotal);
  };

  global.updateSplitCheck = (baseTotal) => {
    const net = _getModalNetTotal(baseTotal);
    const sT = Math.max(0, window.parseNumber ? window.parseNumber((document.getElementById('posSplitTunai') || {}).value || 0) : Number((document.getElementById('posSplitTunai') || {}).value || 0));
    const sN = Math.max(0, window.parseNumber ? window.parseNumber((document.getElementById('posSplitNonTunai') || {}).value || 0) : Number((document.getElementById('posSplitNonTunai') || {}).value || 0));
    const sp = document.getElementById('posSplitStatusSpan');
    if (!sp) return;
    const sum = sT + sN;
    if (sum === net) {
      sp.textContent = 'Total Split seimbang (' + S().rp(net) + ')';
      sp.className = 'text-[11px] font-bold text-emerald-600';
    } else if (sum < net) {
      sp.textContent = 'Kurang ' + S().rp(net - sum) + ' dari tagihan ' + S().rp(net);
      sp.className = 'text-[11px] font-bold text-red-600';
    } else {
      sp.textContent = 'Kelebihan bayar ' + S().rp(sum - net);
      sp.className = 'text-[11px] font-bold text-amber-600';
    }
  };

  global.recalcPosModalNetTotal = (baseTotal, invPreview) => {
    const net = _getModalNetTotal(baseTotal);
    const disp = document.getElementById('posModalTotalDisplay');
    if (disp) disp.textContent = S().rp(net);
    const qrisSpan = document.getElementById('posQrisAmtSpan');
    if (qrisSpan) qrisSpan.textContent = S().rp(net);
    const qrisBox = document.getElementById('posQrisSvgBox');
    if (qrisBox && S().buildQrisEmvcoPayload && S().renderSvgQr) {
      qrisBox.innerHTML = _renderPosQrisModalBodyHtml(net, invPreview || 'INV-POS');
    }
    const hppBox = document.getElementById('posBelowHppAlertBox');
    const authSec = document.getElementById('posApjAuthSection');
    if (hppBox) {
      const estHpp = Number(hppBox.getAttribute('data-est-hpp') || 0);
      const ppnModal = Number(hppBox.getAttribute('data-ppn') || 0);
      const cegahRugi = hppBox.getAttribute('data-cegah-rugi') !== '0';
      const seeCost = hppBox.getAttribute('data-see-cost') === '1';
      const cartModal = typeof getPosActiveCart === 'function' ? getPosActiveCart() : null;
      const redeemInpModal = document.getElementById('posRedeemPoinInp');
      const rawPtsModal = Math.max(0, Math.floor(Number((redeemInpModal || {}).value || 0)));
      const capPtsModal = _getEffectiveModalRedeemCap(cartModal, redeemInpModal);
      const ptsModal = Math.min(rawPtsModal, capPtsModal);
      let netRevModal;
      if (cartModal && Array.isArray(cartModal.items) && cartModal.items.length) {
        const modalTots = computePosCartTotals(cartModal, ptsModal * 100);
        if (ppnModal > 0 && Number(modalTots.pajakPpn || 0) === 0) modalTots.ppnAmt = ppnModal;
        netRevModal = _calcPosCartProductNetRev(cartModal, modalTots);
      } else {
        netRevModal = _calcPosCartProductNetRev({}, { subAfterItemDisc: net, diskonGlobal: 0, poinDiskonRp: 0, ppnAmt: ppnModal });
      }
      const isNowBelowHpp = cegahRugi && estHpp > 0 && netRevModal < estHpp;
      hppBox.classList.toggle('hidden', !isNowBelowHpp);
      const detEl = document.getElementById('posBelowHppAlertDetail');
      if (detEl && isNowBelowHpp) {
        detEl.innerHTML = `Total Jual Bersih: <b class="font-mono-num">${S().rp(netRevModal)}</b>${seeCost ? ` &bull; Modal HPP: <b class="font-mono-num">${S().rp(estHpp)}</b> (Selisih Rugi: <b class="font-mono-num">${S().rp(Math.max(0, estHpp - netRevModal))}</b>)` : ' &bull; Di bawah batas minimum modal'}. Wajib otorisasi PIN APJ/Pemilik.`;
      }
      if (authSec) {
        const baseReq = authSec.getAttribute('data-base-req') === '1';
        authSec.classList.toggle('hidden', !(baseReq || isNowBelowHpp));
        const reasonEl = document.getElementById('posApjAuthReason');
        if (reasonEl) {
          reasonEl.textContent = isNowBelowHpp ? 'Guard Anti-Rugi Jual < HPP (Setelah Poin)' : (authSec.getAttribute('data-base-reason') || 'Otorisasi');
        }
      }
    }
    global.updatePosTunaiChange(baseTotal);
    global.updatePosPiutangSisa(baseTotal);
    if (document.getElementById('posSplitTunai')) global.syncSplitOther(baseTotal);
  };

  global.syncSplitOther = (baseTotal) => {
    const net = _getModalNetTotal(baseTotal);
    const tInp = document.getElementById('posSplitTunai');
    const ntInp = document.getElementById('posSplitNonTunai');
    let t = Math.max(0, window.parseNumber ? window.parseNumber((tInp || {}).value || 0) : Number((tInp || {}).value || 0));
    if (t > net) {
      t = net;
      if (tInp) tInp.value = S().formatDots(t);
    }
    if (ntInp) ntInp.value = S().formatDots(Math.max(0, net - t));
    global.updateSplitCheck(baseTotal);
  };

  let _posCheckoutSubmitting = false;

  global.executePosCheckout = async (metode, baseGrandTotal, needsPin) => {
    if (_posCheckoutSubmitting) return;
    const st = S().AppState;
    if (!st.cabangId || String(st.cabangId).toUpperCase() === 'ALL') {
      global.toast('Pilih cabang spesifik sebelum transaksi kasir.', 'warn');
      return;
    }
    const cfgShiftChk = S().getStoreSettings ? S().getStoreSettings() : {};
    const isOnlineShiftChk = (typeof navigator === 'undefined' || navigator.onLine !== false) && !(API().isDemoMode && API().isDemoMode());
    const activeShiftChk = _getActiveBranchShift(st);
    if (isOnlineShiftChk && !activeShiftChk && cfgShiftChk.wajib_buka_shift !== false && cfgShiftChk.require_open_shift !== false) {
      global.toast('Buka Shift Kasir terlebih dahulu sebelum melakukan transaksi.', 'warn');
      if (typeof global.openBukaShiftModal === 'function') global.openBukaShiftModal();
      return;
    }
    const cart = st.carts[st.activeCartIdx];
    if (!cart || !Array.isArray(cart.items) || !cart.items.length) {
      global.toast('Keranjang masih kosong!', 'warn');
      return;
    }
    _posCheckoutSubmitting = true;
    if (typeof S().setModalLock === 'function') S().setModalLock(true);
    const _chkBtn = document.getElementById('posModalConfirmBtn');
    const _origChkHtml = _chkBtn ? _chkBtn.innerHTML : '';
    if (_chkBtn) {
      _chkBtn.disabled = true;
      _chkBtn.textContent = 'Memproses Transaksi...';
    }
    try {
    const member = st.members.find((m) => m.id_member === cart.id_member);
    let apjOverride = '';
    let verifiedSupervisorPin = '';

    const maxRedeemInfoChk = _calcPosMaxRedeemInfo(cart, member);
    const maxAllowedPoin = maxRedeemInfoChk.maxRedeemPoin;
    const redeemInpEl = document.getElementById('posRedeemPoinInp');
    const reqRedeemPoinRaw = Math.max(0, Math.floor(Number((redeemInpEl || {}).value || 0)));
    const redeemPoin = Math.min(maxAllowedPoin, reqRedeemPoinRaw);
    if (redeemInpEl && reqRedeemPoinRaw > maxAllowedPoin) {
      redeemInpEl.value = String(redeemPoin);
      const discInfoEl = document.getElementById('posRedeemDiscInfo');
      if (discInfoEl) discInfoEl.textContent = 'Potongan poin: ' + S().rp(redeemPoin * 100);
    }
    const poinDiskonRp = redeemPoin * 100;
    const tots = computePosCartTotals(cart, poinDiskonRp);
    const grandTotal = poinDiskonRp > 0
      ? tots.grandTotal
      : Number((baseGrandTotal !== undefined && baseGrandTotal !== null && Number.isFinite(Number(baseGrandTotal))) ? baseGrandTotal : tots.grandTotal);
    const waTarget = ((document.getElementById('posWaStrukTarget') || {}).value || (member && member.no_hp) || '').trim();

    const seeCostChk = S().canSeeFinancialCost ? S().canSeeFinancialCost() : false;
    const cfgChk = S().getStoreSettings ? S().getStoreSettings() : {};
    const maxDiscChk = Number(cfgChk.max_kasir_discount_pct !== undefined ? cfgChk.max_kasir_discount_pct : 10);
    const cegahRugiChk = cfgChk.cegah_penjualan_rugi !== false;
    const estHppChk = _estimateCartFefoHpp(cart);
    const netRevChk = _calcPosCartProductNetRev(cart, tots);
    const isBelowHppPostPoin = cegahRugiChk && estHppChk > 0 && netRevChk < estHppChk;
    const brutoChk = (cart.items || []).reduce((s, it) => s + (Number(it.harga_jual || 0) * Number(it.qty || 0)), 0);
    const totDiscChk = Number(cart.diskon_global || 0) + tots.itemDiscTotal;
    const discPctChkRaw = brutoChk > 0 ? (totDiscChk / brutoChk) * 100 : 0;
    const mustVerifyPin = Boolean(needsPin || isBelowHppPostPoin || (!seeCostChk && maxDiscChk >= 0 && discPctChkRaw > maxDiscChk) || (!seeCostChk && (cart.items || []).some((it) => it && it.harga_katalog !== undefined && Number(it.harga_jual || 0) < Number(it.harga_katalog || 0) - 1)));

    let detailSplit = '';
    if (metode === 'SPLIT') {
      const tEl = document.getElementById('posSplitTunai');
      const ntEl = document.getElementById('posSplitNonTunai');
      const mEl = document.getElementById('posSplitNonTunaiMode');
      const sT = Math.max(0, window.parseNumber ? window.parseNumber((tEl || {}).value || 0) : Number((tEl || {}).value || 0));
      const sN = Math.max(0, window.parseNumber ? window.parseNumber((ntEl || {}).value || 0) : Number((ntEl || {}).value || 0));
      if (tEl && ntEl && (sT + sN) !== grandTotal) {
        global.toast('Total pembayaran Split harus sama persis dengan tagihan (' + S().rp(grandTotal) + ').', 'err');
        return;
      }
      const ntLabel = (mEl && mEl.value === 'TRANSFER') ? 'Transfer/EDC' : 'QRIS';
      detailSplit = `Tunai ${S().rp(sT)} + ${ntLabel} ${S().rp(sN)}`;
    } else if (metode === 'TRANSFER') {
      const bank = ((document.getElementById('posTransferBank') || {}).value || '').trim();
      const ref = ((document.getElementById('posTransferRef') || {}).value || '').trim();
      detailSplit = [bank, ref ? ('Ref: ' + ref) : ''].filter(Boolean).join(' • ');
    }

    const tunaiEl = document.getElementById('posTunaiBayar');
    const tunaiBayar = metode === 'TUNAI' ? (tunaiEl ? (window.parseNumber ? window.parseNumber(tunaiEl.value) : Number(tunaiEl.value)) : grandTotal) : (metode === 'PIUTANG' ? 0 : grandTotal);
    if (metode === 'TUNAI' && tunaiEl && tunaiBayar < grandTotal) {
      playPosBeep('err');
      global.toast('Uang tunai diterima kurang dari total tagihan!', 'err');
      return;
    }
    const kembaliRp = metode === 'TUNAI' ? Math.max(0, tunaiBayar - grandTotal) : 0;
    const piutangNama = ((document.getElementById('posPiutangNama') || {}).value || '').trim();
    const piutangJt = ((document.getElementById('posPiutangJt') || {}).value || '').trim();
    const piutangDp = Math.min(grandTotal, Math.max(0, window.parseNumber ? window.parseNumber((document.getElementById('posPiutangDp') || {}).value || 0) : Number((document.getElementById('posPiutangDp') || {}).value || 0)));
    const piutangMetodeDp = metode === 'PIUTANG'
      ? (String((document.getElementById('posPiutangMetodeDp') || {}).value || 'TUNAI').trim().toUpperCase() || 'TUNAI')
      : '';
    const defaultPlafon = Math.max(0, Number(cfgChk.default_plafon_kredit || 2000000));
    const piutangPlafon = seeCostChk
      ? (window.parseNumber ? window.parseNumber((document.getElementById('posPiutangPlafon') || {}).value || defaultPlafon) : Number((document.getElementById('posPiutangPlafon') || {}).value || defaultPlafon))
      : defaultPlafon;
    const piutangNote = ((document.getElementById('posPiutangNote') || {}).value || '').trim();

    if (metode === 'PIUTANG' && (!cart.id_member || cart.id_member === 'UMUM') && !piutangNama) {
      global.toast('Pembayaran Piutang/Tempo wajib memilih Member/Mitra atau mengisi Nama Penanggung Jawab!', 'err');
      return;
    }

    const hppBoxEl = document.getElementById('posBelowHppAlertBox');
    const hppAlertVisible = Boolean(hppBoxEl && (!hppBoxEl.classList || !hppBoxEl.classList.contains('hidden')));
    let belowHppConfirmed = false;
    if (typeof window.onsConfirmAction === 'function') {
      const belowWarnHtml = isBelowHppPostPoin
        ? '<br><span style="color:#dc2626;font-weight:700;">&#9888;&#65039; PERINGATAN ANTI-RUGI: Nilai jual bersih di bawah estimasi HPP FEFO!</span>'
        : '';
      const belowWarnText = isBelowHppPostPoin ? '\nPERINGATAN ANTI-RUGI: Nilai jual bersih di bawah estimasi HPP FEFO!' : '';
      const okConfirm = await window.onsConfirmAction({
        tone: isBelowHppPostPoin ? 'danger' : 'primary',
        title: isBelowHppPostPoin ? 'Konfirmasi Penjualan Di Bawah HPP' : 'Konfirmasi Pembayaran Kasir',
        message: 'Selesaikan transaksi kasir (<b>' + S().esc(metode) + '</b>) sebesar <b>' + S().rp(grandTotal) + '</b>?' + belowWarnHtml,
        plainText: 'Konfirmasi Pembayaran:\nSelesaikan transaksi kasir (' + metode + ') sebesar ' + S().rp(grandTotal) + '?' + belowWarnText,
        confirmText: isBelowHppPostPoin ? 'Ya, Saya Sadar & Lanjutkan' : 'Ya, Bayar & Cetak Struk'
      });
      if (!okConfirm) return;
      if (isBelowHppPostPoin) belowHppConfirmed = true;
    } else if (isBelowHppPostPoin && hppAlertVisible && seeCostChk) {
      belowHppConfirmed = true;
    }

    let requiresSupervisorReauth = false;
    if (mustVerifyPin) {
      const pinVal = String((document.getElementById('posApjPinInput') || {}).value || '').trim();
      if (!navigator.onLine && !API().isDemoMode()) {
        if (!/^\d{6}$/.test(pinVal)) {
          global.toast('Mode Offline: Masukkan 6 digit PIN Otorisasi APJ/Pemilik untuk verifikasi saat sinkronisasi!', 'warn');
          return;
        }
        apjOverride = 'Menunggu Verifikasi PIN Offline';
        verifiedSupervisorPin = '';
        requiresSupervisorReauth = true;
      } else {
        try {
          const ver = await API().callApi('auth.verifyPin', { pin: pinVal }, { isWrite: true });
          apjOverride = ver.supervisor_nama;
          verifiedSupervisorPin = pinVal;
        } catch (e) {
          global.toast(e.message, 'err');
          return;
        }
      }
    }

    const itemDiscTotal = tots.itemDiscTotal;
    const feeParts = [];
    if (tots.biayaServis > 0) feeParts.push('Servis ' + S().rp(tots.biayaServis));
    if (tots.biayaEmbalase > 0) feeParts.push('Embalase ' + S().rp(tots.biayaEmbalase));
    if (tots.ongkosKirim > 0) feeParts.push('Ongkir ' + S().rp(tots.ongkosKirim));
    if (tots.biayaLainnya > 0) feeParts.push('Lainnya ' + S().rp(tots.biayaLainnya));
    const catatanGabung = [
      cart.dokter_nama ? ('Dr. ' + cart.dokter_nama) : '',
      feeParts.length ? ('Biaya: ' + feeParts.join(', ')) : '',
      cart.catatan || ''
    ].filter(Boolean).join(' • ');

    const payload = {
      cabang_id: st.cabangId,
      shift_id: (activeShiftChk && activeShiftChk.id_shift) || 'SHF-AKTIF',
      channel: cart.channel,
      delivery_info: cart.delivery_info || null,
      id_member: cart.id_member,
      tier_harga: cart.tier_harga || (cart.id_member !== 'UMUM' ? 'MEMBER' : 'UMUM'),
      tgl_transaksi: seeCostChk ? (cart.tgl_transaksi || '') : '',
      pelanggan_nama: piutangNama || cart.pelanggan_nama || (member && member.nama_pasien) || 'Pasien Umum',
      dokter_nama: cart.dokter_nama || '',
      sales_nama: cart.sales_nama || '',
      kode_eksternal: cart.kode_eksternal || '',
      catatan: catatanGabung,
      biaya_servis: tots.biayaServis,
      biaya_embalase: tots.biayaEmbalase,
      ongkos_kirim: tots.ongkosKirim,
      biaya_lainnya: tots.biayaLainnya,
      pembulatan: tots.pembulatan || 0,
      pajak_ppn: Number(cart.pajak_ppn || 0),
      id_order: cart.id_order || '',
      metode_bayar: metode,
      ...(metode === 'PIUTANG' ? { metode_dp: piutangMetodeDp } : {}),
      detail_split: detailSplit,
      redeem_poin: redeemPoin,
      subtotal: cart.items.reduce((s, it) => s + it.harga_jual * it.qty, 0),
      diskon_total: Number(cart.diskon_global || 0) + itemDiscTotal + Number(tots.poinDiskonRp || 0),
      grand_total: grandTotal,
      tunai_diterima: metode === 'PIUTANG' ? piutangDp : tunaiBayar,
      kembalian: kembaliRp,
      apj_override_id: apjOverride,
      supervisor_pin: verifiedSupervisorPin,
      allow_below_hpp: Boolean((verifiedSupervisorPin && !requiresSupervisorReauth) || (isBelowHppPostPoin && seeCostChk && belowHppConfirmed)),
      send_wa_to: waTarget,
      tgl_jatuh_tempo: piutangJt,
      dp_bayar: metode === 'PIUTANG' ? piutangDp : 0,
      plafon_kredit: piutangPlafon,
      catatan_piutang: piutangNote,
      items: cart.items.map((it) => {
        const lg = Math.max(0, Number(it.harga_jual || 0) * Number(it.qty || 0));
        return Object.assign({}, it, {
          diskon_item: Math.min(lg, Math.max(0, Number(it.diskon_item || 0)))
        });
      })
    };

    // Idempotency: Pin ID checkout ke fingerprint isi keranjang & pembayaran yang stabil.
    // Jika retry karena timeout dengan isi sama, ID sama dikirim agar server menolak duplikasi;
    // jika isi keranjang/diskon/biaya/metode/member berubah, ID otomatis diperbarui!
    const checkoutFp = _computePosCheckoutFingerprint(payload);
    if (!cart._activeCheckoutId || cart._activeCheckoutFp !== checkoutFp) {
      cart._activeCheckoutId = 'POS-TX-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      cart._activeCheckoutFp = checkoutFp;
    }
    payload.offline_sync_id = cart._activeCheckoutId;
    payload.client_tx_id = cart._activeCheckoutId;

    // Tangkap snapshot lengkap SEBELUM await agar struk & reset keranjang tidak terpengaruh mutasi di tengah request
    const checkoutCartFp = _computeCartSnapshotFingerprint(cart);
    const itemsCopy = payload.items.map((it) => {
      const q = Number(it.qty || 1);
      const h = Number(it.harga_jual || 0);
      const dItem = Number(it.diskon_item || 0);
      return {
        NAMA: it.nama_dagang, QTY: q, SATUAN: it.satuan,
        HARGA: h, SUBTOTAL: Math.max(0, (q * h) - dItem),
        ATURAN_PAKAI: it.aturan_pakai || '',
        nama: it.nama_dagang, qty: q, satuan: it.satuan, aturan_pakai: it.aturan_pakai || ''
      };
    });
    const snapTglTransaksi = payload.tgl_transaksi || '';
    const snapChannel = payload.channel || 'Toko Fisik';
    const snapCatatanGabung = catatanGabung;
    const snapPelangganNama = payload.pelanggan_nama;
    const snapSubtotal = payload.subtotal;
    const snapDiskonTotal = payload.diskon_total;
    const snapPajakPpn = payload.pajak_ppn;
    const snapTots = Object.assign({}, tots);
    const snapApjOverride = apjOverride;

    try {
      let res;
      let queuedOffline = false;
      if (!navigator.onLine && !API().isDemoMode() && !st._isLocalBackupPreview) {
        const offYmd = S().witaYmd ? S().witaYmd() : toLocalYmd_(new Date());
        const offIso = S().witaIsoNow ? S().witaIsoNow() : new Date().toISOString();
        payload.tgl_transaksi = payload.tgl_transaksi || offYmd;
        const offlineInvNo = 'INV-' + offYmd.replace(/-/g, '') + '-O' + String(Date.now()).slice(-4) + Math.random().toString(36).slice(2, 4).toUpperCase();
        payload.no_invoice = offlineInvNo;
        if (mustVerifyPin || requiresSupervisorReauth) {
          payload.requires_supervisor_reauth = true;
          payload.allow_below_hpp = Boolean(isBelowHppPostPoin && seeCostChk && hppAlertVisible && belowHppConfirmed);
          if (!seeCostChk) payload.apj_override_id = 'Menunggu Verifikasi PIN Offline';
        }
        delete payload.supervisor_pin;
        const queued = API().pushOfflineQueue(payload);
        // Kurangi stok lokal (FEFO) & poin member secara optimistik agar tidak terpakai berulang selama offline.
        global.applyOfflineLocalStockDeduction(payload.items, st.cabangId);
        if (member && redeemPoin > 0) {
          member.poin_loyalitas = Math.max(0, Number(member.poin_loyalitas || 0) - redeemPoin);
        }
        const offTrxRow = Object.assign({}, payload, {
          id_transaksi: queued.offline_sync_id,
          no_invoice: offlineInvNo,
          tanggal: payload.tgl_transaksi || offIso,
          kasir_id: (st.user && (st.user.id_user || st.user.username)) || 'Kasir',
          total_hpp: estHppChk,
          estimasi_margin: netRevChk - estHppChk,
          poin_didapat: Math.floor(grandTotal / 10000),
          status_trx: (metode === 'PIUTANG' && piutangDp < grandTotal) ? (piutangDp > 0 ? 'SEBAGIAN' : 'BELUM_LUNAS') : 'LUNAS',
          _offlinePendingSync: true
        });
        if (!Array.isArray(st.penjualan)) st.penjualan = [];
        st.penjualan.unshift(offTrxRow);
        if (!Array.isArray(st.detailPenjualan)) st.detailPenjualan = [];
        (payload.items || []).forEach((it, dIdx) => {
          const obDet = (st.masterObat || []).find((m) => m && String(m.id_obat) === String(it.id_obat));
          const baseUnitName = (obDet && (obDet.satuan_1 || obDet.satuan_dasar)) || it.satuan_dasar || it.satuan || 'Unit';
          const fak = Math.max(1, Number(it.faktor_konversi || 1));
          st.detailPenjualan.push({
            id_detail: queued.offline_sync_id + '-D' + dIdx,
            id_transaksi: queued.offline_sync_id,
            no_invoice: offlineInvNo,
            id_obat: it.id_obat,
            nama_dagang: it.nama_dagang,
            qty: Number(it.qty || 1) * fak,
            satuan: baseUnitName,
            harga_jual: Number(it.harga_jual || 0) / fak,
            diskon_item: Number(it.diskon_item || 0),
            subtotal_item: Math.max(0, (Number(it.qty || 1) * Number(it.harga_jual || 0)) - Number(it.diskon_item || 0)),
            aturan_pakai: it.aturan_pakai || ''
          });
        });
        queuedOffline = true;
        global.toast('Mode Offline Aktif: Transaksi tersimpan di Antrean Darurat (' + offlineInvNo + ').', 'warn');
        res = { no_invoice: offlineInvNo, penjualan: offTrxRow };
      } else {
        res = await API().callApi('pos.checkout', payload, { isWrite: true, requestId: cart._activeCheckoutId });
      }
      playPosBeep('success');
      if (typeof S().setModalLock === 'function') S().setModalLock(false);
      S().closeModal({ force: true });
      const notaNo = res.no_invoice || (res.penjualan && res.penjualan.no_invoice) || ('INV-' + Date.now());

      const prof = S().getStoreProfile ? S().getStoreProfile() : {};
      const srvGrand = (res && res.penjualan && res.penjualan.grand_total !== undefined && res.penjualan.grand_total !== null)
        ? Number(res.penjualan.grand_total)
        : grandTotal;
      const dibayarVal = metode === 'PIUTANG'
        ? piutangDp
        : (metode === 'TUNAI' ? tunaiBayar : srvGrand);
      const kembaliVal = metode === 'TUNAI' ? Math.max(0, tunaiBayar - srvGrand) : 0;
      const statusStrukVal = (metode === 'PIUTANG' && dibayarVal < srvGrand)
        ? (dibayarVal > 0 ? 'DP / TEMPO' : 'BELUM LUNAS')
        : 'LUNAS';
      const resSig = queuedOffline ? '' : ((res && (res.struk_sig || (res.penjualan && res.penjualan.struk_sig))) || '');
      const offlineNote = queuedOffline ? 'Dicetak Offline (QR verifikasi terbit setelah sinkron)' : '';
      const _witaNowIso = S().witaIsoNow ? S().witaIsoNow() : new Date().toISOString();
      const _recIso = snapTglTransaksi ? (snapTglTransaksi + 'T' + _witaNowIso.slice(11, 19) + '+08:00') : _witaNowIso;
      let _recTglDisplay = '';
      try {
        _recTglDisplay = new Date(_recIso).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' });
      } catch (_) {
        _recTglDisplay = _recIso.slice(0, 19).replace('T', ' ') + ' WITA';
      }
      const srvSale = (!queuedOffline && res && res.penjualan) ? res.penjualan : null;
      const pickSrvNum = (field, fallbackVal) => (srvSale && srvSale[field] !== undefined && srvSale[field] !== null && srvSale[field] !== '' && Number.isFinite(Number(srvSale[field])))
        ? Number(srvSale[field])
        : fallbackVal;
      buildAndShowStrukModal({
        NAMA_TOKO: (prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase(),
        ALAMAT_TOKO: [prof.alamat_usaha, prof.kota].filter(Boolean).join(', ') || 'Jl. Kesehatan Raya No. 88',
        SIA_TOKO: prof.no_sia || '',
        WA_TOKO: prof.wa_usaha || prof.telepon_usaha || '0811-0000-990',
        APJ_NAMA: prof.nama_pemilik || 'Apoteker Penanggung Jawab',
        APJ_SIPA: prof.sipa_pemilik || '-',
        LOGO_URL: prof.logo_usaha_url || prof.logo_url || '',
        NOTA: notaNo,
        TANGGAL: _recTglDisplay,
        KASIR: (st.user && (st.user.nama_lengkap || st.user.nama)) || 'Kasir',
        PELANGGAN: snapPelangganNama,
        METODE: metode + (detailSplit ? (' (' + detailSplit + ')') : ''),
        CHANNEL: snapChannel,
        STATUS: statusStrukVal,
        ITEM: itemsCopy,
        SUBTOTAL: pickSrvNum('subtotal', snapSubtotal),
        DISKON: pickSrvNum('diskon_total', snapDiskonTotal),
        TUSLAH: snapTots.biayaServis,
        EMBALASE: snapTots.biayaEmbalase,
        ONGKIR: snapTots.ongkosKirim,
        BIAYA_LAIN: snapTots.biayaLainnya,
        PEMBULATAN: pickSrvNum('pembulatan', snapTots.pembulatan),
        PPN: pickSrvNum('pajak_ppn', Number(snapPajakPpn || 0)),
        TOTAL: srvGrand,
        DIBAYAR: dibayarVal,
        KEMBALI: kembaliVal,
        POIN: Number((res && res.penjualan && res.penjualan.poin_didapat) || 0),
        CATATAN: [snapApjOverride ? ('Diverifikasi APJ: ' + snapApjOverride) : '', offlineNote, snapCatatanGabung || 'Konsultasi obat GRATIS bersama Apoteker kami.'].filter(Boolean).join(' • '),
        IS_OFFLINE: queuedOffline,
        STRUK_SIG: resSig,
        QR_URL: _buildDigitalStrukQrUrl(notaNo, resSig, srvGrand, queuedOffline)
      }, 58, waTarget, itemsCopy);

      if (_computeCartSnapshotFingerprint(cart) === checkoutCartFp) {
        _markPosCartMutated(cart);
        cart.items = [];
        cart.diskon_mode = 'RP';
        cart.diskon_global = 0;
        cart.diskon_input = 0;
        cart.biaya_servis = 0;
        cart.biaya_embalase = 0;
        cart.ongkos_kirim = 0;
        cart.biaya_lainnya = 0;
        cart.pajak_ppn = 0;
        cart.id_member = 'UMUM';
        cart.tier_harga = 'UMUM';
        cart.dokter_nama = '';
        cart.sales_nama = '';
        cart.channel = 'Toko Fisik';
        cart.kode_eksternal = '';
        cart.catatan = '';
        cart.id_order = '';
        cart.delivery_info = null;
        cart.pelanggan_nama = '';
        cart.no_wa = '';
        cart.held_note = '';
        cart.held_at = '';
        cart.tgl_transaksi = '';
        _savePosCartsSafe();
      } else {
        cart._activeCheckoutId = null;
        cart._activeCheckoutFp = '';
      }
      if (queuedOffline) {
        // Offline: jangan paksa tarik data dari server (tidak terjangkau); cukup segarkan tampilan dari stok lokal.
        global.renderActiveView();
      } else {
        await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
      }
    } catch (e) {
      playPosBeep('err');
      const errMsg = (e && e.message) ? String(e.message) : 'Checkout gagal.';
      const authSec = document.getElementById('posApjAuthSection');
      const pinInp = document.getElementById('posApjPinInput');
      if (/GUARD ANTI-RUGI|BATAS DISKON|OTORISASI|PIN APJ|PIN PEMILIK/i.test(errMsg) && (!pinInp || (authSec && authSec.classList.contains('hidden')))) {
        global.toast(errMsg + '. Minta APJ/Pemilik memasukkan 6 digit PIN otorisasi.', 'warn');
        const confirmBtn = document.getElementById('posModalConfirmBtn');
        const retryTotal = Number(baseGrandTotal !== undefined ? baseGrandTotal : (typeof grandTotal !== 'undefined' ? grandTotal : 0));
        if (authSec && pinInp) {
          authSec.classList.remove('hidden');
          if (typeof authSec.setAttribute === 'function') {
            authSec.setAttribute('data-base-req', '1');
            authSec.setAttribute('data-base-reason', errMsg);
          }
          const reasonEl = document.getElementById('posApjAuthReason');
          if (reasonEl) reasonEl.textContent = errMsg;
          if (confirmBtn) {
            if (typeof confirmBtn.setAttribute === 'function') {
              confirmBtn.setAttribute('onclick', `window.executePosCheckout('${S().escJs(metode)}', ${retryTotal}, true)`);
            }
            confirmBtn.onclick = () => window.executePosCheckout(metode, retryTotal, true);
          }
          if (typeof pinInp.focus === 'function') pinInp.focus();
          setTimeout(() => document.getElementById('posApjPinInput')?.focus(), 40);
          return;
        }
        if (confirmBtn && confirmBtn.parentElement) {
          const pinBox = document.createElement('div');
          pinBox.id = 'posApjAuthSection';
          pinBox.className = 'p-3 rounded-xl border border-red-500/40 bg-red-500/10 space-y-2';
          pinBox.innerHTML = `<div class="text-xs font-bold text-red-600">&#128274; OTORISASI PIN PEMILIK / APJ DIPERLUKAN (<span id="posApjAuthReason">${S().esc(errMsg)}</span>)</div>
            <input id="posApjPinInput" type="password" maxlength="6" autocomplete="off" class="ons-input font-mono-num" placeholder="Masukkan 6 Digit PIN Pemilik / APJ${API().isDemoMode() ? ' (Demo: 123456)' : ''}" onkeydown="if(event.key==='Enter'){event.preventDefault();var _cb=document.getElementById('posModalConfirmBtn');if(_cb&&!_cb.disabled)_cb.click();}"/>`;
          confirmBtn.parentElement.insertBefore(pinBox, confirmBtn);
          if (typeof confirmBtn.setAttribute === 'function') {
            confirmBtn.setAttribute('onclick', `window.executePosCheckout('${S().escJs(metode)}', ${retryTotal}, true)`);
          }
          confirmBtn.onclick = () => window.executePosCheckout(metode, retryTotal, true);
          setTimeout(() => document.getElementById('posApjPinInput')?.focus(), 40);
          return;
        }
        window.openPosCheckoutModal(metode, retryTotal, true);
        setTimeout(() => document.getElementById('posApjPinInput')?.focus(), 50);
        return;
      }
      global.toast(errMsg, 'err');
    }
    } finally {
      _posCheckoutSubmitting = false;
      if (typeof S().setModalLock === 'function') S().setModalLock(false);
      const _b = document.getElementById('posModalConfirmBtn');
      if (_b) {
        _b.disabled = false;
        if (_origChkHtml) _b.innerHTML = _origChkHtml;
      }
    }
  };

  /**
   * Kurangi stok batch lokal (FEFO, batch aktif belum kadaluarsa) untuk transaksi yang diantrikan saat offline.
   * Server tetap otoritatif: setelah sinkron, boot.getState menimpa angka lokal ini.
   */
  global.applyOfflineLocalStockDeduction = (cartItems, targetCabId) => {
    const st = S().AppState;
    if (!st || !Array.isArray(st.stokBatch)) return [];
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim();
    const cab = String(targetCabId || st.cabangId || defBr).trim();
    const isAllCab = !cab || cab.toUpperCase() === 'ALL';
    const isDefCab = !isAllCab && cab === defBr;
    const excluded = new Set(['KARANTINA', 'KARANTINA_ED', 'KARANTINA_RECALL', 'EXPIRED', 'MUSNAH', 'RETUR_PBF', 'RETUR_KONSINYASI', 'DITRANSFER', 'HABIS', 'DIBATALKAN']);
    const normIso = typeof S().normalizeDateIso === 'function' ? S().normalizeDateIso : ((v) => String(v || '').slice(0, 10));
    const todayIso = S().witaYmd ? S().witaYmd() : toLocalYmd_(new Date());
    const touched = [];
    (cartItems || []).forEach((it) => {
      if (!it || !it.id_obat) return;
      let need = Math.max(0, Number(it.qty || 0)) * Math.max(1, Number(it.faktor_konversi || 1));
      if (need <= 0) return;
      const hasAnyBatchHere = st.stokBatch.some((b) => b && String(b.id_obat) === String(it.id_obat) && (isAllCab || !b.cabang_id || String(b.cabang_id) === cab));
      if (isDefCab && !hasAnyBatchHere) {
        const obSyn = (st.masterObat || []).find((o) => o && String(o.id_obat) === String(it.id_obat));
        const rawMStok = obSyn ? ((obSyn.stok !== undefined && obSyn.stok !== '') ? obSyn.stok : ((obSyn.stok_akhir !== undefined && obSyn.stok_akhir !== '') ? obSyn.stok_akhir : (obSyn.stok_total || 0))) : 0;
        const mStok = Math.max(0, Number(rawMStok || 0));
        if (obSyn && mStok > 0) {
          const rawEd = normIso(obSyn.tgl_kadaluarsa);
          const defEd = (rawEd && rawEd >= todayIso) ? rawEd : (S().witaYmd ? S().witaYmd(730) : toLocalYmd_(new Date(Date.now() + 730 * 86400000)));
          st.stokBatch.push({
            id_batch: 'BT-INIT-' + obSyn.id_obat,
            id_obat: obSyn.id_obat,
            cabang_id: cab || 'ONS-01',
            no_batch: obSyn.no_batch || 'BATCH-AWAL',
            tgl_kadaluarsa: defEd,
            qty_sisa: mStok,
            qty_awal: mStok,
            qty_karantina: 0,
            status_batch: 'AKTIF',
            hpp_beli: Number(obSyn.hpp_avg || obSyn.hpp_terakhir || 0)
          });
        }
      }
      const pool = st.stokBatch.filter((b) => {
        if (!b || String(b.id_obat) !== String(it.id_obat)) return false;
        if (b.cabang_id && !isAllCab && String(b.cabang_id) !== cab) return false;
        if (Number(b.qty_sisa || 0) <= 0) return false;
        if (excluded.has(String(b.status_batch || 'AKTIF').toUpperCase())) return false;
        const ed = normIso(b.tgl_kadaluarsa);
        return !ed || ed >= todayIso;
      }).sort((a, b) => (normIso(a.tgl_kadaluarsa) || '9999-12-31').localeCompare(normIso(b.tgl_kadaluarsa) || '9999-12-31'));
      pool.forEach((b) => {
        if (need <= 0) return;
        const cut = Math.min(need, Number(b.qty_sisa || 0));
        b.qty_sisa = Number(b.qty_sisa || 0) - cut;
        need -= cut;
        if (b.qty_sisa === 0 && String(b.status_batch || 'AKTIF').toUpperCase() === 'AKTIF') b.status_batch = 'HABIS';
      });
      touched.push(it.id_obat);
    });
    if (typeof S().invalidateStockIndex === 'function') S().invalidateStockIndex();
    if (typeof global._syncUiMasterObatFromBatches === 'function') global._syncUiMasterObatFromBatches(touched);
    return touched;
  };

  /**
   * Pulihkan stok lokal ketika nota pada antrean offline dibatalkan/dihapus manual oleh kasir.
   */
  global.restoreOfflineLocalStockDeduction = (cartItems, targetCabId) => {
    const st = S().AppState;
    if (!st || !Array.isArray(st.stokBatch)) return [];
    const cab = String(targetCabId || st.cabangId || '');
    const isAllCab = !cab || cab.toUpperCase() === 'ALL';
    const excluded = new Set(['KARANTINA', 'KARANTINA_ED', 'KARANTINA_RECALL', 'EXPIRED', 'MUSNAH', 'RETUR_PBF', 'RETUR_KONSINYASI', 'DITRANSFER', 'DIBATALKAN']);
    const normIso = typeof S().normalizeDateIso === 'function' ? S().normalizeDateIso : ((v) => String(v || '').slice(0, 10));
    const todayIso = S().witaYmd ? S().witaYmd() : toLocalYmd_(new Date());
    const touched = [];
    (cartItems || []).forEach((it) => {
      if (!it || !it.id_obat) return;
      const qtyBack = Math.max(0, Number(it.qty || 0)) * Math.max(1, Number(it.faktor_konversi || 1));
      if (qtyBack <= 0) return;
      const pool = st.stokBatch.filter((b) => {
        if (!b || String(b.id_obat) !== String(it.id_obat)) return false;
        if (b.cabang_id && !isAllCab && String(b.cabang_id) !== cab) return false;
        if (excluded.has(String(b.status_batch || 'AKTIF').toUpperCase())) return false;
        const ed = normIso(b.tgl_kadaluarsa);
        return !ed || ed >= todayIso;
      }).sort((a, b) => (normIso(a.tgl_kadaluarsa) || '9999-12-31').localeCompare(normIso(b.tgl_kadaluarsa) || '9999-12-31'));
      if (pool.length) {
        const b = pool[0];
        b.qty_sisa = Number(b.qty_sisa || 0) + qtyBack;
        if (b.qty_sisa > 0 && String(b.status_batch || 'AKTIF').toUpperCase() === 'HABIS') b.status_batch = 'AKTIF';
      }
      touched.push(it.id_obat);
    });
    if (typeof S().invalidateStockIndex === 'function') S().invalidateStockIndex();
    if (typeof global._syncUiMasterObatFromBatches === 'function') global._syncUiMasterObatFromBatches(touched);
    return touched;
  };

  global.openOfflineQueueModal = () => {
    const q = API().getOfflineQueue();
    const isPreview = _isPreviewReadOnlyPos(false);
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Antrean Transaksi Offline (${q.length})</h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      ${isPreview ? '<div class="p-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-900/20 dark:border-amber-700 dark:text-amber-200 font-semibold">Mode Pratinjau Backup Lokal (Read-Only): penghapusan dan sinkronisasi antrean offline dinonaktifkan.</div>' : ''}
      <p style="color:var(--ons-text-soft)">Nota di bawah belum tercatat di server. Nota bertanda merah <b>ditolak server</b> (mis. stok kurang) dan tidak otomatis dihapus. Periksa lalu coba sinkron ulang, atau hapus bila memang batal.</p>
      <div class="ons-table-wrap"><table class="ons-table is-compact"><thead><tr><th>ID Antrean</th><th>Total</th><th>Status</th><th></th></tr></thead><tbody>
        ${q.length ? q.map((it) => `<tr>
          <td class="font-mono-num">${S().esc(it.offline_sync_id)}</td>
          <td class="font-mono-num">${S().rp(it.grand_total || 0)}</td>
          <td>${it.sync_error ? `<span class="text-red-600 font-semibold">${S().esc(it.sync_error)}</span>` : '<span class="font-semibold">Menunggu sinkron</span>'}</td>
          <td class="text-right"><button type="button" onclick="window.discardOfflineQueueRow('${S().escJs(it.offline_sync_id)}')" ${isPreview ? 'disabled title="Nonaktif saat Pratinjau Backup Lokal"' : ''} class="ons-btn ons-btn-ghost text-[11px] py-1 px-2 text-red-600 ${isPreview ? 'opacity-50 cursor-not-allowed' : ''}">Hapus</button></td>
        </tr>`).join('') : '<tr><td colspan="4" class="text-center py-6">Antrean kosong.</td></tr>'}
      </tbody></table></div>
      <div class="flex justify-end gap-2 pt-1">
        <button type="button" onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Tutup</button>
        <button type="button" onclick="ONSStore.closeModal();window.syncPosOfflineNow()" ${isPreview ? 'disabled title="Nonaktif saat Pratinjau Backup Lokal"' : ''} class="ons-btn ons-btn-primary text-xs font-bold ${isPreview ? 'opacity-50 cursor-not-allowed' : ''}">Sinkron Ulang</button>
      </div>
    </div>`, '640px');
  };

  global.discardOfflineQueueRow = async (offlineSyncId) => {
    if (_isPreviewReadOnlyPos()) return false;
    const qList = API().getOfflineQueue() || [];
    const qItem = qList.find((x) => x && String(x.offline_sync_id) === String(offlineSyncId));
    if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction('Hapus nota offline ' + offlineSyncId + ' dari antrean? Nota ini TIDAK akan tercatat di server dan stok/poin lokal akan dipulihkan.'))) return;
    const removed = API().discardOfflineQueueItem(offlineSyncId);
    if (!removed) {
      global.openOfflineQueueModal();
      global.renderActiveView();
      return false;
    }
    const st = S().AppState;
    if (qItem && Array.isArray(qItem.items)) {
      const qBr = qItem.cabang_id || qItem._queued_branch || (st && st.cabangId);
      global.restoreOfflineLocalStockDeduction(qItem.items, qBr);
    }
    if (st && qItem && qItem.id_member && Number(qItem.redeem_poin || 0) > 0 && Array.isArray(st.members)) {
      const mb = st.members.find((m) => m && String(m.id_member) === String(qItem.id_member));
      if (mb) mb.poin_loyalitas = Number(mb.poin_loyalitas || 0) + Number(qItem.redeem_poin || 0);
    }
    if (st && Array.isArray(st.penjualan)) {
      st.penjualan = st.penjualan.filter((p) => !(p && p._offlinePendingSync && String(p.id_transaksi) === String(offlineSyncId)));
    }
    if (st && Array.isArray(st.detailPenjualan)) {
      st.detailPenjualan = st.detailPenjualan.filter((dt) => !(dt && String(dt.id_transaksi) === String(offlineSyncId)));
    }
    global.openOfflineQueueModal();
    global.renderActiveView();
  };

  global.syncPosOfflineNow = async () => {
    if (_isPreviewReadOnlyPos()) return false;
    const qNow = API().getOfflineQueue ? (API().getOfflineQueue(false) || []) : [];
    const needsPinReauth = qNow.some((it) => it && it.requires_supervisor_reauth);
    let ephemeralPin = '';
    if (needsPinReauth && navigator.onLine) {
      ephemeralPin = await new Promise((resolve) => {
        S().openModal(`<div class="p-6 space-y-3 text-xs">
          <div class="flex justify-between items-center">
            <h3 class="font-bold text-base">Verifikasi Ulang PIN Supervisor (Antrean Offline)</h3>
            <button type="button" onclick="window.__onsResolveOffPin && window.__onsResolveOffPin('')" aria-label="Tutup dialog" class="text-xl">&times;</button>
          </div>
          <p style="color:var(--ons-text-soft)">Ada transaksi offline yang memerlukan otorisasi APJ/Pemilik (diskon melebihi batas atau jual di bawah HPP). Masukkan PIN Supervisor 6 digit untuk sinkronisasi langsung tanpa menyimpan PIN di perangkat.</p>
          <input id="posOffSyncPinInp" type="password" inputmode="numeric" maxlength="6" autocomplete="one-time-code" class="ons-input font-mono-num text-center text-base tracking-widest" placeholder="&bull;&bull;&bull;&bull;&bull;&bull;"/>
          <div class="flex justify-end gap-2 pt-1">
            <button type="button" onclick="window.__onsResolveOffPin && window.__onsResolveOffPin('')" class="ons-btn ons-btn-ghost text-xs">Batal</button>
            <button type="button" onclick="window.__onsResolveOffPin && window.__onsResolveOffPin((document.getElementById('posOffSyncPinInp')||{}).value||'')" class="ons-btn ons-btn-primary text-xs font-bold">Verifikasi &amp; Sinkronkan</button>
          </div>
        </div>`, '440px');
        global.__onsResolveOffPin = (val) => {
          delete global.__onsResolveOffPin;
          S().closeModal();
          resolve(String(val || '').trim());
        };
        if (typeof S().onModalClose === 'function') {
          S().onModalClose(() => {
            if (typeof global.__onsResolveOffPin === 'function') global.__onsResolveOffPin('');
          });
        }
      });
      if (!/^\d{6}$/.test(ephemeralPin)) {
        global.toast('Sinkronisasi dibatalkan: PIN Supervisor 6 digit diperlukan.', 'warn');
        return;
      }
    }
    const res = await API().flushOfflineQueue(ephemeralPin ? { supervisorPin: ephemeralPin, manual: true } : { manual: true });
    ephemeralPin = '';
    if (res && res.error) {
      global.toast('Gagal menyinkronkan antrean offline: ' + String(res.error), 'err');
      return;
    }
    if (res.failed > 0) {
      global.toast(res.failed + ' transaksi ditolak server dan tetap disimpan di antrean: ' + String((res.errors && res.errors[0] && res.errors[0].error) || ''), 'warn');
    } else {
      global.toast(res.synced ? (res.synced + ' transaksi tersinkronkan!') : 'Tidak ada antrean / masih offline.', 'info');
    }
    await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
    if (res.failed > 0) global.openOfflineQueueModal();
  };

  /**
   * Buka Shift Kasir (Catat Modal Awal Laci)
   */
  global.openBukaShiftModal = () => {
    const st = S().AppState;
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Buka Shift Kasir (Modal Laci Awal)</h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      <div class="p-3 rounded-xl" style="background:var(--ons-bg-subtle)">
        Kasir Bertugas: <b>${S().esc((st.user && st.user.nama_lengkap) || 'Kasir')}</b> (${S().esc(S().getRole())})
      </div>
      <div>
        <label class="font-semibold block mb-1">Modal Awal Uang Laci (Rp) *</label>
        <input id="openShiftModalInp" type="number" min="0" class="ons-input font-mono-num text-base font-bold" value="300000"/>
        <div class="flex flex-wrap gap-1.5 mt-2">
          ${[200000, 300000, 500000, 1000000].map((v) => `<button type="button" onclick="document.getElementById('openShiftModalInp').value=${v}" class="ons-quick-denom">${S().rp(v)}</button>`).join('')}
        </div>
      </div>
      <div><label class="font-semibold block mb-1">Catatan Pembukaan Shift</label><input id="openShiftNoteInp" class="ons-input" value="Modal uang receh pembukaan shift pagi"/></div>
      <button onclick="window.submitBukaShift()" class="ons-btn ons-btn-emerald w-full py-2.5 text-xs">Konfirmasi Buka Shift Kasir</button>
    </div>`, '440px');
  };

  global.submitBukaShift = async () => {
    try {
      const modalAwal = Math.max(0, Number((document.getElementById('openShiftModalInp') || {}).value || 0));
      const catatan = ((document.getElementById('openShiftNoteInp') || {}).value || '').trim();
      const res = await API().callApi('shift.open', { modal_awal: modalAwal, catatan }, { isWrite: true });
      S().closeModal();
      global.toast(res.already_open ? ('Shift aktif ditemukan: ' + res.shift.id_shift) : ('Shift dibuka: ' + res.shift.id_shift), 'ok');
      await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
    } catch (e) { global.toast(e.message, 'err'); }
  };

  /**
   * Tebus Sebagian & Cetak Salinan Resep (Apograph / p.c.c) - PMK 73/2016
   */
  global.openCopyResepFromPosModal = () => {
    const st = S().AppState;
    const canCopyResep = (S().canSeeFinancialCost && S().canSeeFinancialCost())
      || (S().canAccessView && S().canAccessView('klinis'));
    if (!canCopyResep) {
      global.toast('Hanya Apoteker Penanggung Jawab (APJ) / Pemilik yang berwenang menerbitkan Salinan Resep (p.c.c).', 'warn');
      return;
    }
    const cart = st.carts[st.activeCartIdx];
    if (!cart || !cart.items.length) {
      global.toast('Masukkan item obat resep ke keranjang POS terlebih dahulu!', 'warn');
      return;
    }
    const member = st.members.find((m) => m.id_member === cart.id_member);
    const pasienDef = cart.pelanggan_nama || (member && member.nama_pasien) || '';
    const todayIso = toLocalYmd_(new Date());
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Tebus Sebagian &amp; Salinan Resep (p.c.c)</h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      <p style="color:var(--ons-text-soft)">Atur jumlah resep dokter vs jumlah yang ditebus sekarang. Sistem otomatis mencatat <i>det</i> / <i>nedet</i> &amp; memperbarui qty keranjang POS.</p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div><label class="font-semibold block mb-1">Nama Pasien *</label><input id="crPasien" class="ons-input" value="${S().esc(pasienDef)}" placeholder="Nama lengkap pasien"/></div>
        <div><label class="font-semibold block mb-1">Umur / BB</label><input id="crUmur" class="ons-input" value="-" placeholder="Cth: 45 th"/></div>
        <div><label class="font-semibold block mb-1">Nama Dokter Penulis *</label><input id="crDokter" list="onsDokterDatalist" class="ons-input" value="${S().esc(cart.dokter_nama || '')}" placeholder="Nama dokter penulis resep"/></div>
        ${S().renderDokterDatalistHtml ? S().renderDokterDatalistHtml('onsDokterDatalist') : ''}
        <div><label class="font-semibold block mb-1">No. Resep Asal &amp; Tgl</label><input id="crNoResep" class="ons-input font-mono-num" value="R/${todayIso.replace(/-/g, '')}/01"/></div>
        <div class="sm:col-span-2">
          <label class="font-semibold block mb-1" for="crPosIter">Tanda Iterasi Resep</label>
          <select id="crPosIter" class="ons-select w-full text-xs">
            <option value="-">Tanpa Iterasi (Biasa)</option>
            <option value="iter 1x">iter 1x (Boleh Ditebus 2 Kali Total)</option>
            <option value="iter 2x">iter 2x (Boleh Ditebus 3 Kali Total)</option>
            <option value="iter 3x">iter 3x (Boleh Ditebus 4 Kali Total)</option>
          </select>
        </div>
      </div>
      <div class="space-y-2 max-h-60 overflow-y-auto">
        ${cart.items.map((it, idx) => {
          const defResep = Number(it.qty || 1);
          const defAmbil = Math.max(1, Math.floor(defResep / 2) || defResep);
          const sisa = Math.max(0, defResep - defAmbil);
          const stTxt = defAmbil <= 0 ? `nedet orig (${defResep})` : (sisa === 0 ? `det (${defAmbil})` : `det ${defAmbil} / nedet ${sisa}`);
          return `<div class="p-2.5 rounded-xl border grid grid-cols-12 gap-2 items-center" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
            <div class="col-span-6">
              <div class="font-bold truncate">${S().esc(it.nama_dagang)}</div>
              <div class="text-[11px]" style="color:var(--ons-text-soft)">Signa: ${S().esc(it.aturan_pakai || 'Sesuai aturan pakai')}</div>
              <div id="crRowPreview_${idx}" class="text-[11px] font-mono-num font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">${S().esc(stTxt)}</div>
            </div>
            <div class="col-span-3">
              <label class="text-[10px] block">Qty Resep</label>
              <input id="crQtyResep_${idx}" type="number" min="1" value="${defResep}" oninput="window.updateCopyResepRowPreview(${idx})" class="ons-input font-mono-num py-1 min-h-0 h-7"/>
            </div>
            <div class="col-span-3">
              <label class="text-[10px] block">Ditebus Skrg</label>
              <input id="crQtyAmbil_${idx}" type="number" min="0" max="${defResep}" value="${defAmbil}" oninput="window.updateCopyResepRowPreview(${idx})" class="ons-input font-mono-num py-1 min-h-0 h-7"/>
            </div>
          </div>`;
        }).join('')}
      </div>
      <div class="flex items-center gap-2">
        <input type="checkbox" id="crSyncCartChk" checked/>
        <label for="crSyncCartChk">Sesuaikan otomatis Qty Keranjang POS mengikuti jumlah <b>Ditebus Sekarang</b></label>
      </div>
      <button onclick="window.submitCopyResepFromPos()" class="ons-btn ons-btn-primary w-full py-2.5 text-xs">Simpan Arsip Salinan Resep &amp; Cetak Apograph (p.c.c)</button>
    </div>`, '620px');
  };

  global.updateCopyResepRowPreview = (idx) => {
    const rEl = document.getElementById('crQtyResep_' + idx);
    const aEl = document.getElementById('crQtyAmbil_' + idx);
    const pEl = document.getElementById('crRowPreview_' + idx);
    if (!rEl || !aEl) return;
    const resep = Math.max(1, parseInt(rEl.value || 1, 10) || 1);
    aEl.max = String(resep);
    let ambil = Math.max(0, parseInt(aEl.value || 0, 10) || 0);
    if (ambil > resep) {
      ambil = resep;
      aEl.value = String(ambil);
    }
    const sisa = Math.max(0, resep - ambil);
    if (pEl) {
      pEl.textContent = ambil <= 0
        ? ('nedet orig (' + resep + ')')
        : (sisa === 0 ? ('det (' + ambil + ')') : ('det ' + ambil + ' / nedet ' + sisa));
    }
  };

  global.submitCopyResepFromPos = async () => {
    try {
      const st = S().AppState;
      const canCopyResep = (S().canSeeFinancialCost && S().canSeeFinancialCost())
        || (S().canAccessView && S().canAccessView('klinis'));
      if (!canCopyResep) {
        global.toast('Hanya Apoteker Penanggung Jawab (APJ) / Pemilik yang berwenang menerbitkan Salinan Resep (p.c.c).', 'warn');
        return;
      }
      const cart = st.carts[st.activeCartIdx];
      const namaPasien = ((document.getElementById('crPasien') || {}).value || '').trim();
      if (!namaPasien) throw new Error('Nama pasien wajib diisi!');
      const dokter = ((document.getElementById('crDokter') || {}).value || 'Dokter').trim();
      const umur = ((document.getElementById('crUmur') || {}).value || '-').trim();
      const noResep = ((document.getElementById('crNoResep') || {}).value || '').trim();
      const tandaIterasi = String((document.getElementById('crPosIter') || {}).value || '-').trim() || '-';
      const syncCart = !!(document.getElementById('crSyncCartChk') || {}).checked;

      const copyItems = cart.items.map((it, idx) => {
        const qResep = Math.max(1, Number((document.getElementById('crQtyResep_' + idx) || {}).value || it.qty || 1));
        const qAmbil = Math.min(qResep, Math.max(0, Number((document.getElementById('crQtyAmbil_' + idx) || {}).value || 0)));
        const qSisa = Math.max(0, qResep - qAmbil);
        const flag = qAmbil === 0 ? 'nedet' : (qSisa === 0 ? 'det orig' : ('det ' + qAmbil + ' (sisa ' + qSisa + ')'));
        return {
          id_obat: it.id_obat,
          nama_dagang: it.nama_dagang,
          satuan: it.satuan || 'Tab',
          qty_resep: qResep,
          qty_ambil: qAmbil,
          qty_sisa: qSisa,
          signa: it.aturan_pakai || 'Sesuai aturan pakai',
          flag
        };
      });
      const res = await API().callApi('resep.copySave', {
        cabang_id: st.cabangId,
        no_resep_asal: noResep,
        nama_dokter: dokter,
        id_member: cart.id_member || 'UMUM',
        nama_pasien: namaPasien,
        umur_pasien: umur,
        items: copyItems,
        status_serah: copyItems.every((i) => i.qty_sisa === 0) ? 'DET_ORIG' : 'DET_SEBAGIAN',
        tanda_iterasi: tandaIterasi
      }, { isWrite: true });

      if (syncCart) {
        const allowNeg = Boolean(S().getStoreSettings && S().getStoreSettings().allow_negative_stock);
        const tierMode = cart.tier_harga || (cart.id_member !== 'UMUM' ? 'MEMBER' : 'UMUM');
        const nextItems = [];
        const usedBaseByObat = Object.create(null);
        (S().AppState.carts || []).forEach((oc) => {
          if (!oc || oc === cart) return;
          (oc.items || []).forEach((oit) => {
            if (oit && oit.id_obat) {
              usedBaseByObat[oit.id_obat] = (usedBaseByObat[oit.id_obat] || 0) + (Math.max(1, Number(oit.qty || 1)) * Math.max(1, Number(oit.faktor_konversi || 1)));
            }
          });
        });
        cart.items.forEach((it, idx) => {
          const ci = copyItems[idx];
          if (!ci || ci.qty_ambil > 0) {
            if (ci && ci.qty_ambil > 0) {
              const oldQty = Math.max(1, Number(it.qty || 1));
              const prevDisc = Math.max(0, Number(it.diskon_item || 0));
              const ob = (S().AppState.masterObat || []).find((o) => o.id_obat === it.id_obat);
              const fKonv = Math.max(1, Number(it.faktor_konversi || 1));
              const availBase = (!allowNeg && it.id_obat) ? Math.max(0, S().getSellableStok(it.id_obat) - (usedBaseByObat[it.id_obat] || 0)) : Infinity;
              const maxUnits = isFinite(availBase) ? Math.floor(availBase / fKonv) : Number(ci.qty_ambil);
              const targetQty = Math.max(0, Math.min(Number(ci.qty_ambil), maxUnits));
              if (targetQty <= 0) return;
              it.qty = targetQty;
              if (ob) _repriceCartItem(ob, it, tierMode);
              const maxLineTotal = Math.max(0, Number(it.harga_jual || 0) * targetQty);
              it.diskon_item = Math.min(maxLineTotal, Math.round(prevDisc * (targetQty / oldQty)));
              if (it.id_obat) usedBaseByObat[it.id_obat] = (usedBaseByObat[it.id_obat] || 0) + (targetQty * fKonv);
            } else if (it.id_obat) {
              usedBaseByObat[it.id_obat] = (usedBaseByObat[it.id_obat] || 0) + (Math.max(1, Number(it.qty || 1)) * Math.max(1, Number(it.faktor_konversi || 1)));
            }
            nextItems.push(it);
          }
        });
        cart.items = nextItems;
        cart.pelanggan_nama = namaPasien;
        if (dokter) cart.dokter_nama = dokter;
        _syncPosCartDiscBounds(cart);
        _savePosCartsSafe();
      }

      S().closeModal();
      global.toast('Salinan Resep (p.c.c) ' + res.item.no_salinan + ' tersimpan!', 'ok');
      await (global.syncAfterWrite ? global.syncAfterWrite() : global.bootLoadState(true));
      global.printCopyResepDocument(Object.assign({ tanda_iterasi: tandaIterasi }, res.item || {}));
    } catch (e) { global.toast(e.message, 'err'); }
  };

  global.printCopyResepDocument = (crObj) => {
    if (!crObj) return;
    const prof = S().getStoreProfile ? S().getStoreProfile() : {};
    let items = [];
    try { items = typeof crObj.items_json === 'string' ? JSON.parse(crObj.items_json) : (crObj.items_json || []); } catch (e) {}
    const rowsHtml = items.map((it, idx) => `
      <div style="border-bottom:1px dashed #94A3B8;padding:8px 0;">
        <div style="display:flex;justify-content:space-between;font-weight:700;">
          <span>R/ ${idx + 1}. ${S().esc(it.nama_dagang)}</span>
          <span>No. ${it.qty_resep} (${S().esc(it.flag || ('det ' + it.qty_ambil))})</span>
        </div>
        <div style="font-size:12px;margin-top:2px;">S. ${S().esc(it.signa || '-')}</div>
      </div>`).join('');
    const iterStr = String(crObj.tanda_iterasi || '').trim();
    const hasIter = Boolean(iterStr && iterStr !== '-');
    const html = `<div style="max-width:620px;margin:0 auto;font-family:Arial,sans-serif;color:#0F172A;padding:18px;border:2px solid #0F172A;">
      <div style="text-align:center;border-bottom:2px solid #0F172A;padding-bottom:10px;margin-bottom:12px;">
        <div style="font-size:16px;font-weight:800;">${S().esc((prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase())}</div>
        <div style="font-size:11px;">${S().esc(prof.alamat_usaha || '')} ${S().esc(prof.kota || '')} &bull; SIA: ${S().esc(prof.no_sia || '-')}</div>
        <div style="font-size:11px;">Apoteker: ${S().esc(crObj.apoteker_nama || prof.nama_pemilik || '-')} &bull; SIPA: ${S().esc(crObj.no_sipa || prof.sipa_pemilik || '-')}</div>
      </div>
      <div style="text-align:center;font-weight:800;font-size:14px;text-decoration:underline;margin-bottom:12px;">SALINAN RESEP (APOGRAPH)</div>
      <table style="width:100%;font-size:12px;margin-bottom:10px;">
        <tr><td><b>No. Salinan</b>: ${S().esc(crObj.no_salinan)}</td><td><b>Tanggal</b>: ${S().esc(crObj.tanggal)}</td></tr>
        <tr><td><b>Dari Dokter</b>: ${S().esc(crObj.nama_dokter)}</td><td><b>No. R/ Asal</b>: ${S().esc(crObj.no_resep_asal)}</td></tr>
        <tr><td><b>Untuk Pasien</b>: ${S().esc(crObj.nama_pasien)}</td><td><b>Umur</b>: ${S().esc(crObj.umur_pasien || '-')}</td></tr>
        ${hasIter ? `<tr><td colspan="2" style="padding-top:4px;"><span style="display:inline-block;padding:2px 8px;border:1px solid #0F172A;border-radius:4px;font-weight:800;font-size:11px;text-transform:uppercase;">Tanda Iterasi: ${S().esc(iterStr)}</span></td></tr>` : ''}
      </table>
      ${rowsHtml}
      <div style="margin-top:18px;display:flex;justify-content:space-between;align-items:flex-end;font-size:12px;">
        <div><b>p.c.c</b> (<i>Pro Copia Conform</i>)<br/><span style="font-size:11px;color:#475569;">Sesuai dengan resep asli (PMK 73/2016)</span></div>
        <div style="text-align:center;">
          <div>${S().esc(prof.kota || 'Makassar')}, ${S().esc(crObj.tanggal)}</div>
          <div style="height:36px;"></div>
          <div style="font-weight:700;text-decoration:underline;">${S().esc(crObj.apoteker_nama || prof.nama_pemilik)}</div>
          <div style="font-size:11px;">SIPA: ${S().esc(crObj.no_sipa || prof.sipa_pemilik)}</div>
        </div>
      </div>
    </div>`;
    S().printHtmlZone(html);
  };

  /**
   * Modal Kirim Rekap Harian Pemilik ke WhatsApp (100% Gratis via wa.me)
   */
  global.openOwnerDailyDigestModal = (shiftObj) => {
    const prof = S().getStoreProfile ? S().getStoreProfile() : {};
    const defaultWa = prof.wa_pemilik || prof.wa_usaha || '';
    const msg = S().buildOwnerDailyDigestText ? S().buildOwnerDailyDigestText(undefined, shiftObj || null) : '';
    const waHref = S().buildWaUrl ? S().buildWaUrl(defaultWa, msg) : ('https://wa.me/?text=' + encodeURIComponent(msg));
    global._lastOwnerDigestMsg = msg;
    S().openModal(`<div class="p-6 space-y-3 text-xs">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base flex items-center gap-2"><svg class="w-4 h-4 text-emerald-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span>Rekap Harian ke WhatsApp Pemilik (1-Klik)</span></h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl">&times;</button>
      </div>
      <p style="color:var(--ons-text-soft)">Berisi ringkasan <b>Omzet &amp; Total Laba</b>, rincian metode bayar, <b>Selisih Kas Laci Shift</b>, daftar obat habis/menipis, serta faktur PBF jatuh tempo minggu ini.</p>
      <div>
        <label class="font-semibold block mb-1">Nomor WA Pemilik Tujuan</label>
        <input id="ownerDigestWaInp" type="tel" class="ons-input font-mono-num" value="${S().esc(defaultWa)}" oninput="window.syncOwnerDigestHref(this.value)" placeholder="0811xxxx / 62811xxxx"/>
      </div>
      <pre class="p-3 rounded-xl border font-mono-num whitespace-pre-wrap text-[11px] max-h-64 overflow-auto" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">${S().esc(msg)}</pre>
      <div class="flex flex-wrap gap-2">
        <button type="button" onclick="window.copyOwnerDigestNow()" class="ons-btn ons-btn-ghost flex-1 text-xs">Salin Teks Laporan</button>
        <a id="ownerDigestWaBtn" target="_blank" rel="noopener" href="${S().esc(waHref)}" class="ons-btn ons-btn-emerald flex-1 text-xs font-bold">Kirim Sekarang via WhatsApp</a>
      </div>
    </div>`, '560px');
  };

  global.syncOwnerDigestHref = (rawPhone) => {
    const btn = document.getElementById('ownerDigestWaBtn');
    if (btn && S().buildWaUrl) {
      btn.href = S().buildWaUrl(rawPhone, global._lastOwnerDigestMsg || '');
    }
  };
  global.copyOwnerDigestNow = () => {
    const txt = global._lastOwnerDigestMsg || '';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).catch(() => {});
    }
    global.toast('Teks Rekap Harian Pemilik berhasil disalin ke clipboard!', 'ok');
  };

  /**
   * #2 Backup Data 1-Klik ke File JSON (dapat di-restore di Pengaturan -> Brankas)
   */
  global.runQuickBackupNow = () => {
    if (_isPreviewReadOnlyPos()) return;
    try {
      if (!S().downloadFullBackupJson) return global.toast('Modul backup belum tersedia.', 'warn');
      const res = S().downloadFullBackupJson();
      global.toast(`Backup sukses diunduh: ${res.filename} (${res.counts.masterObat || 0} obat, ${res.counts.penjualan || 0} transaksi)`, 'ok');
      global.renderActiveView();
    } catch (e) {
      global.toast('Gagal membuat backup: ' + e.message, 'err');
    }
  };

  /**
   * #5 Radar Anti-Kebocoran Pemilik (Filter Periode & Modal Drill-Down)
   */
  global.setLeakageRadarDays = (days) => {
    global._onsLeakageDays = Number(days) === 7 ? 7 : 1;
    global.renderActiveView();
  };

  global.openAntiKebocoranDetailModal = (type) => {
    if (!S().canSeeFinancialCost()) return;
    const winDays = Number(global._onsLeakageDays || 1);
    const rad = S().getOwnerLeakageRadar ? S().getOwnerLeakageRadar(winDays) : null;
    if (!rad) return;
    const periodLbl = winDays === 1 ? 'Hari Ini' : `${winDays} Hari Terakhir`;
    let title = 'Detail Radar Anti-Kebocoran';
    let bodyHtml = '';

    if (type === 'diskonRugi') {
      title = `Diskon Besar (>=15%) / Jual Rugi (${periodLbl})`;
      bodyHtml = rad.diskonRugi.length ? `<div class="ons-table-wrap"><table class="ons-table">
        <thead><tr><th>No. Struk</th><th>Tanggal</th><th>Kasir</th><th class="text-right">Total</th><th class="text-right">Laba</th><th>Peringatan</th></tr></thead>
        <tbody>${rad.diskonRugi.map((x) => `<tr>
          <td class="font-mono-num font-bold text-xs"><button type="button" onclick="ONSStore.closeModal();window.openPosInvoiceDetail('${S().escJs(x.no_invoice)}')" class="text-blue-600 underline">${S().esc(x.no_invoice)}</button></td>
          <td class="font-mono-num text-xs">${S().formatTgl(x.tanggal, true)}</td>
          <td class="text-xs">${S().esc(x.kasir)}</td>
          <td class="text-right font-mono-num text-xs">${S().rp(x.nominal)}</td>
          <td class="text-right font-mono-num text-xs font-bold ${x.laba < 0 ? 'text-red-600' : 'text-amber-600'}">${S().rp(x.laba)}</td>
          <td><span class="badge-bpom bpom-keras text-[10px]">${S().esc(x.reason)}</span></td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="text-center py-6 text-emerald-600 font-bold">Tidak ada transaksi diskon besar atau jual rugi.</p>';
    } else if (type === 'returVoid') {
      title = `Retur & Pembatalan Kasir (${periodLbl})`;
      bodyHtml = rad.returVoid.length ? `<div class="ons-table-wrap"><table class="ons-table">
        <thead><tr><th>No. Struk</th><th>Tanggal</th><th>Kasir</th><th class="text-right">Nominal</th><th>Alasan</th></tr></thead>
        <tbody>${rad.returVoid.map((x) => `<tr>
          <td class="font-mono-num font-bold text-xs"><button type="button" onclick="ONSStore.closeModal();window.openPosInvoiceDetail('${S().escJs(x.no_invoice)}')" class="text-blue-600 underline">${S().esc(x.no_invoice)}</button></td>
          <td class="font-mono-num text-xs">${S().formatTgl(x.tanggal, true)}</td>
          <td class="text-xs">${S().esc(x.kasir)}</td>
          <td class="text-right font-mono-num text-xs font-bold text-amber-600">${S().rp(x.nominal)}</td>
          <td class="text-xs">${S().esc(x.alasan)}</td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="text-center py-6 text-emerald-600 font-bold">Tidak ada retur atau pembatalan kasir.</p>';
    } else if (type === 'stokKurangManual') {
      title = `Pengurangan Stok Manual / Selisih Opname (-) (${periodLbl})`;
      bodyHtml = rad.stokKurangManual.length ? `<div class="ons-table-wrap"><table class="ons-table">
        <thead><tr><th>Waktu</th><th>Produk &amp; Batch</th><th>Jenis</th><th class="text-right">Qty (-)</th><th class="text-right">Nilai HPP</th><th>Petugas &amp; Catatan</th></tr></thead>
        <tbody>${rad.stokKurangManual.map((x) => `<tr>
          <td class="font-mono-num text-xs whitespace-nowrap">${S().formatTgl(x.timestamp, true)}</td>
          <td class="text-xs"><b>${S().esc(x.nama_dagang)}</b><div class="text-[10px] font-mono-num" style="color:var(--ons-text-soft)">Batch: ${S().esc(x.no_batch)}</div></td>
          <td><span class="badge-bpom bpom-prekursor text-[10px]">${S().esc(x.jenis)}</span></td>
          <td class="text-right font-mono-num font-bold text-red-600">-${x.qty_kurang}</td>
          <td class="text-right font-mono-num text-xs">${S().rp(x.nilai_hpp)}</td>
          <td class="text-xs"><b>${S().esc(x.user)}</b><div class="text-[10px]" style="color:var(--ons-text-soft)">${S().esc(x.catatan)}</div></td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="text-center py-6 text-emerald-600 font-bold">Tidak ada pengurangan stok manual / selisih opname negatif.</p>';
    } else {
      title = `Selisih Uang Laci Tutup Shift (${periodLbl})`;
      bodyHtml = rad.selisihShift.length ? `<div class="ons-table-wrap"><table class="ons-table">
        <thead><tr><th>ID Shift</th><th>Waktu Tutup</th><th>Kasir</th><th class="text-right">Selisih Laci</th><th>Catatan</th></tr></thead>
        <tbody>${rad.selisihShift.map((x) => `<tr>
          <td class="font-mono-num font-bold text-xs">${S().esc(x.id_shift)}</td>
          <td class="font-mono-num text-xs">${S().formatTgl(x.tgl_tutup, true)}</td>
          <td class="text-xs">${S().esc(x.kasir)}</td>
          <td class="text-right font-mono-num font-bold text-xs ${x.selisih < 0 ? 'text-red-600' : 'text-amber-600'}">${x.selisih > 0 ? '+' : ''}${S().rp(x.selisih)}</td>
          <td class="text-xs">${S().esc(x.catatan)}</td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="text-center py-6 text-emerald-600 font-bold">Semua shift tutup dengan kas laci PAS (Rp 0).</p>';
    }

    S().openModal(`<div class="p-6 space-y-4 text-xs">
      <div class="flex items-center justify-between pb-2 border-b" style="border-color:var(--ons-border)">
        <h3 class="font-extrabold text-base flex items-center gap-2"><svg class="w-4 h-4 text-blue-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg><span>${S().esc(title)}</span></h3>
        <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-xl px-1">&times;</button>
      </div>
      ${bodyHtml}
      <div class="flex justify-end gap-2 pt-2 border-t" style="border-color:var(--ons-border)">
        <button type="button" onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Tutup</button>
      </div>
    </div>`, '720px');
  };

  /**
   * #6 Kirim Struk ke WhatsApp Pembeli langsung dari Riwayat Kasir (Tanpa Simpan Kontak)
   */
  global.sendRiwayatStrukWa = async (noInvoice) => {
    try {
      const inp = document.getElementById('riwayatWaPhoneInp');
      const rawPhone = inp ? inp.value.trim() : '';
      let digits = rawPhone.replace(/[^0-9]/g, '');
      if (!digits || digits.length < 7) {
        global.toast('Masukkan nomor WhatsApp pembeli yang valid (cth: 081234567890).', 'warn');
        if (inp) inp.focus();
        return;
      }
      if (digits.startsWith('0')) digits = '62' + digits.slice(1);
      else if (digits.startsWith('8')) digits = '62' + digits;

      const st = S().AppState;
      let trx = (st.penjualan || []).find((p) => p && p.no_invoice === noInvoice) || {};
      let items = _getPosItemsForTrx(st, trx);
      let fetchedSigWa = '';
      if (!items.length && !(trx && trx._offlinePendingSync) && API() && typeof API().callApi === 'function') {
        try {
          const detReq = {};
          if (trx && trx.id_transaksi) detReq.id_transaksi = trx.id_transaksi;
          if (noInvoice) detReq.no_invoice = noInvoice;
          const res = await API().callApi('pos.details', detReq);
          if (res && res.penjualan && (!trx || !trx.id_transaksi)) trx = Object.assign({}, trx, res.penjualan);
          if (res) fetchedSigWa = String(res.struk_sig || (res.penjualan && res.penjualan.struk_sig) || '').trim();
          if (res && Array.isArray(res.items) && res.items.length) items = res.items;
        } catch (_) {}
      }
      if (!items.length) items = _getPosItemsForTrx(st, trx);
      const statusUpWa = String(trx.status_trx || 'LUNAS').trim().toUpperCase();
      const isPartialWa = statusUpWa === 'RETUR_SEBAGIAN';
      const waItemLines = items.map((it) => {
        const qtyOrig = Number(it.qty || 0);
        const qtyRet = Number(it.qty_retur || 0);
        const qtyAktif = isPartialWa ? Math.max(0, qtyOrig - qtyRet) : qtyOrig;
        if (isPartialWa && qtyOrig > 0 && qtyAktif <= 0) return null;
        const harga = Number(it.harga_jual || 0);
        const disc = Number(it.diskon_item || 0);
        const rawSub = (it.subtotal_item !== undefined && it.subtotal_item !== null && it.subtotal_item !== '')
          ? Number(it.subtotal_item)
          : Math.max(0, (qtyOrig * harga) - disc);
        const subAktif = (isPartialWa && qtyOrig > 0) ? Math.round((qtyAktif / qtyOrig) * rawSub) : rawSub;
        return `• ${it.nama_dagang || it.id_obat} (${qtyAktif} ${it.satuan || 'unit'}) = ${S().rp(subAktif)}`;
      }).filter(Boolean);
      const summaryExtras = [];
      if (Number(trx.diskon_total || 0) > 0) summaryExtras.push('Diskon      : -' + S().rp(trx.diskon_total));
      if (Number(trx.biaya_servis || 0) > 0) summaryExtras.push('Tuslah/Racik: ' + S().rp(trx.biaya_servis));
      if (Number(trx.biaya_embalase || 0) > 0) summaryExtras.push('Embalase    : ' + S().rp(trx.biaya_embalase));
      if (Number(trx.ongkos_kirim || 0) > 0) summaryExtras.push('Ongkir      : ' + S().rp(trx.ongkos_kirim));
      if (Number(trx.biaya_lainnya || 0) > 0) summaryExtras.push('Biaya Lain  : ' + S().rp(trx.biaya_lainnya));
      if (Number(trx.pajak_ppn || 0) > 0) summaryExtras.push(`${_getPosPpnLabel(trx)} : ${S().rp(trx.pajak_ppn)}`);
      if (Number(trx.pembulatan || 0) !== 0) summaryExtras.push('Pembulatan  : ' + (Number(trx.pembulatan) > 0 ? '+' : '') + S().rp(trx.pembulatan));
      const waSummaryBlock = summaryExtras.length > 0
        ? [
            ...(trx.subtotal !== undefined && trx.subtotal !== null && trx.subtotal !== '' ? ['Subtotal    : ' + S().rp(trx.subtotal)] : []),
            ...summaryExtras
          ]
        : [];
      const prof = S().getStoreProfile ? S().getStoreProfile() : {};
      const trxSigWa = !(trx && trx._offlinePendingSync)
        ? String((trx && (trx.struk_sig || trx.STRUK_SIG || trx.sig)) || fetchedSigWa || '').trim()
        : '';
      const digitalStrukWaUrl = trxSigWa
        ? _buildDigitalStrukQrUrl(noInvoice, trxSigWa, trx.grand_total || 0, false)
        : '';
      const lines = [
        '*STRUK DIGITAL - ' + String(prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase() + '*',
        'No. Nota : ' + (noInvoice || '-'),
        'Tanggal  : ' + S().formatTgl(trx.tanggal || new Date().toISOString(), true),
        'Metode   : ' + (trx.metode_bayar || 'TUNAI'),
        '--------------------------------',
        ...(waItemLines.length
          ? waItemLines
          : ['• Rincian item tercatat pada nota resmi apotek']),
        '--------------------------------',
        ...waSummaryBlock,
        'TOTAL BAYAR : *' + S().rp(trx.grand_total || 0) + '*',
        'Status      : ' + (trx.status_trx || 'LUNAS'),
        ...(digitalStrukWaUrl ? ['Link Struk  : ' + digitalStrukWaUrl] : []),
        '--------------------------------',
        '_Terima kasih telah berbelanja di ' + (prof.nama_usaha || 'Apotek ONS Farma') + '. Semoga lekas sembuh._'
      ];
      const waUrl = 'https://wa.me/' + digits + '?text=' + encodeURIComponent(lines.join('\n'));
      const win = (typeof global.open === 'function') ? global.open(waUrl, '_blank') : null;
      if (win) {
        try { win.opener = null; } catch (_) {}
        global.toast('Struk digital dibuka di WhatsApp (+' + digits + ')!', 'ok');
      } else {
        global.toast('Popup WhatsApp diblokir browser. Izinkan popup untuk membuka WhatsApp.', 'warn');
      }
    } catch (e) {
      global.toast(e.message, 'err');
    }
  };

  
  // ==========================================================================
  // ONS FARMA COMPOUND & PRESCRIPTION ENGINE (APOTEK DIGITAL STANDARD V18.5)
  // ==========================================================================
  let posModalRacikanState = {
    noResep: '',
    tglResep: '',
    dokterNama: '',
    pasienNama: '',
    namaRacikan: 'Racikan Batuk Flu / Demam Anak',
    bentukSediaan: 'Bungkus', // Bungkus, Kapsul, Botol, Pot, Salep
    jumlahBungkus: 10,
    aturanPakai: '3 x 1 Bungkus Sesudah Makan',
    jasaRacik: 5000,
    embalase: 2500,
    ingredients: []
  };

  global.openRacikanModalFromPos = () => {
    const st = S().AppState;
    const cart = st.carts[st.activeCartIdx] || st.carts[0];
    const member = st.members.find((m) => m.id_member === cart.id_member);

    const cfgRac = (S().getStoreSettings ? S().getStoreSettings() : {}) || {};
    const showTuslah = cfgRac.pos_show_tuslah !== false;
    const showEmbalase = cfgRac.pos_show_embalase !== false;
    const defJasaRacik = showTuslah
      ? (cfgRac.default_jasa_racik !== undefined ? Math.max(0, Number(cfgRac.default_jasa_racik || 0))
        : (cfgRac.jasa_racik_default !== undefined ? Math.max(0, Number(cfgRac.jasa_racik_default || 0)) : 5000))
      : 0;
    const defEmbalase = showEmbalase
      ? (cfgRac.default_embalase !== undefined ? Math.max(0, Number(cfgRac.default_embalase || 0))
        : (cfgRac.embalase_default !== undefined ? Math.max(0, Number(cfgRac.embalase_default || 0)) : 2500))
      : 0;

    if (!posModalRacikanState.ingredients.length) {
      const todayNum = toLocalYmd_(new Date()).slice(2).replace(/-/g, '');
      posModalRacikanState.noResep = 'R/' + todayNum + '-' + String(Math.floor(100 + Math.random() * 900));
      posModalRacikanState.jasaRacik = defJasaRacik;
      posModalRacikanState.embalase = defEmbalase;
    } else if (!posModalRacikanState.noResep) {
      const todayNum = toLocalYmd_(new Date()).slice(2).replace(/-/g, '');
      posModalRacikanState.noResep = 'R/' + todayNum + '-' + String(Math.floor(100 + Math.random() * 900));
    }
    if (!showTuslah) posModalRacikanState.jasaRacik = 0;
    if (!showEmbalase) posModalRacikanState.embalase = 0;
    posModalRacikanState.tglResep = toLocalYmd_(new Date());
    posModalRacikanState.pasienNama = cart.pelanggan_nama || (member ? member.nama_pasien : '') || 'Pasien Umum';
    posModalRacikanState.dokterNama = cart.dokter_nama || '';

    if (!posModalRacikanState.ingredients.length && st.masterObat.length) {
      const o1 = st.masterObat.find((o) => (o.nama_dagang || '').toLowerCase().includes('paracetamol') || (o.nama_dagang || '').toLowerCase().includes('sanmol')) || st.masterObat[0];
      const o2 = st.masterObat.find((o) => (o.nama_dagang || '').toLowerCase().includes('cetirizine') || (o.nama_dagang || '').toLowerCase().includes('ctm')) || (st.masterObat[1] || st.masterObat[0]);
      posModalRacikanState.ingredients = [
        { id_obat: o1.id_obat, dosis_mg: 250, kekuatan_mg: 500, satuan_pakai: 'Tablet' },
        { id_obat: o2.id_obat, dosis_mg: 2, kekuatan_mg: 4, satuan_pakai: 'Tablet' }
      ];
    }

    renderPosModalRacikanDialog();
  };

  function _calcRacikanModalMetrics() {
    const st = S().AppState;
    const s = posModalRacikanState;
    const cart = (st.carts && st.carts[st.activeCartIdx]) || (st.carts && st.carts[0]) || {};
    const tierMode = cart.tier_harga || (cart.id_member && cart.id_member !== 'UMUM' ? 'MEMBER' : 'UMUM');
    let totalBahanRp = 0;
    const calculatedIngs = s.ingredients.map((ing, idx) => {
      const ob = st.masterObat.find((o) => o.id_obat === ing.id_obat) || {};
      const dosis = Math.max(0.1, Number(ing.dosis_mg || 1));
      const kekuatan = Math.max(0.1, Number(ing.kekuatan_mg || 1));
      const exactNeed = (Number(s.jumlahBungkus || 1) * dosis) / kekuatan;
      const roundedQty = Math.max(1, Math.ceil(exactNeed));
      const sat1 = String(ob.satuan_1 || ob.satuan_dasar || 'Tablet').trim();
      const baseP = Number(ob.harga_jual_1 !== undefined && ob.harga_jual_1 !== '' ? ob.harga_jual_1 : (ob.harga_umum || 0));
      const probeIt = { satuan: sat1, qty: roundedQty, faktor_konversi: 1, harga_jual: baseP };
      if (ob.id_obat) _repriceCartItem(ob, probeIt, tierMode);
      const hargaSatuan = Number(probeIt.harga_jual || baseP);
      const subHarga = roundedQty * hargaSatuan;
      totalBahanRp += subHarga;
      return {
        idx,
        id_obat: ing.id_obat,
        nama_dagang: ob.nama_dagang || 'Obat',
        satuan_dasar: sat1,
        dosis_mg: dosis,
        kekuatan_mg: kekuatan,
        exactNeed,
        roundedQty,
        hargaSatuan,
        subHarga,
        stokAda: S().getSellableStok(ing.id_obat)
      };
    });
    const cfgRacM = (S().getStoreSettings ? S().getStoreSettings() : {}) || {};
    const effTuslah = cfgRacM.pos_show_tuslah !== false ? Math.max(0, Number(s.jasaRacik || 0)) : 0;
    const effEmbalase = cfgRacM.pos_show_embalase !== false ? Math.max(0, Number(s.embalase || 0)) : 0;
    const totalJasaEmbalase = effTuslah + effEmbalase;
    const totalGrandRacikan = totalBahanRp + totalJasaEmbalase;
    const estPerBungkus = Math.round(totalGrandRacikan / Math.max(1, Number(s.jumlahBungkus || 1)));
    return { tierMode, calculatedIngs, totalBahanRp, totalGrandRacikan, estPerBungkus };
  }

  function _updateRacikanSummaryDom() {
    const s = posModalRacikanState;
    const m = _calcRacikanModalMetrics();
    m.calculatedIngs.forEach((ing) => {
      const needEl = document.getElementById('posRacikanNeed_' + ing.idx);
      if (needEl) needEl.innerHTML = `${ing.exactNeed.toFixed(2)} &rarr; <b>${ing.roundedQty} ${S().esc(ing.satuan_dasar)}</b>`;
      const subEl = document.getElementById('posRacikanSub_' + ing.idx);
      if (subEl) subEl.textContent = S().rp(ing.subHarga);
    });
    const totEl = document.getElementById('posRacikanTotalRp');
    if (totEl) totEl.textContent = S().rp(m.totalGrandRacikan);
    const perEl = document.getElementById('posRacikanPerUnitRp');
    if (perEl) perEl.textContent = `(${S().rp(m.estPerBungkus)} / ${s.bentukSediaan})`;
    const embNoteEl = document.getElementById('posRacikanEmbalaseNote');
    if (embNoteEl) embNoteEl.textContent = `Bahan kemasan (${s.bentukSediaan}, kapsul/kertas)`;
  }

  function renderPosModalRacikanDialog() {
    const st = S().AppState;
    const s = posModalRacikanState;
    const cfgRacDlg = (S().getStoreSettings ? S().getStoreSettings() : {}) || {};
    const showTuslah = cfgRacDlg.pos_show_tuslah !== false;
    const showEmbalase = cfgRacDlg.pos_show_embalase !== false;
    const { tierMode, calculatedIngs, totalGrandRacikan, estPerBungkus } = _calcRacikanModalMetrics();

    const bodyHtml = `
      <div id="onsRacikanModalWrap" class="p-5 space-y-4 text-xs">
        <div class="flex items-start justify-between gap-2 border-b pb-3" style="border-color:var(--ons-border)">
          <div>
            <div class="flex items-center gap-2">
              <span class="badge-bpom bpom-keras">PELAYANAN APOTEK</span>
              <span class="text-xs font-mono font-bold text-blue-600">${S().esc(s.noResep)}</span>
            </div>
            <h3 class="text-base font-extrabold mt-1 text-slate-800 dark:text-slate-100">Penebusan Resep Racikan (Compound Engine)</h3>
            <p class="text-[11px]" style="color:var(--ons-text-soft)">Multi-bahan sediaan, konversi dosis presisi, tuslah/embalase farmasi, &amp; pemotongan stok atomik FEFO.</p>
          </div>
          <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup dialog" class="text-2xl px-1 text-slate-400 hover:text-slate-700">&times;</button>
        </div>

        <!-- Header Resep & Identitas Pasien / Dokter -->
        <div class="p-3.5 rounded-xl border grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
          <div>
            <label class="font-bold block mb-1">No. Resep Dokter *</label>
            <input type="text" class="ons-input font-mono text-xs" value="${S().esc(s.noResep)}" onchange="posModalRacikanState.noResep=this.value"/>
          </div>
          <div>
            <label class="font-bold block mb-1">Tgl Resep</label>
            <input type="date" class="ons-input font-mono text-xs" value="${S().esc(s.tglResep)}" onchange="posModalRacikanState.tglResep=this.value"/>
          </div>
          <div>
            <label class="font-bold block mb-1">Dokter Penulis Resep</label>
            <input type="text" class="ons-input text-xs" placeholder="dr. Spesialis / Umum" value="${S().esc(s.dokterNama)}" onchange="posModalRacikanState.dokterNama=this.value"/>
          </div>
          <div>
            <label class="font-bold block mb-1">Nama Pasien *</label>
            <input type="text" class="ons-input text-xs" placeholder="Nama Pasien" value="${S().esc(s.pasienNama)}" onchange="posModalRacikanState.pasienNama=this.value"/>
          </div>
        </div>

        <!-- Spesifikasi Racikan -->
        <div class="p-3.5 rounded-xl border grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5" style="border-color:var(--ons-border)">
          <div class="sm:col-span-2">
            <label class="font-bold block mb-1">Nama Racikan / Formula *</label>
            <input type="text" class="ons-input text-xs font-semibold" value="${S().esc(s.namaRacikan)}" onchange="posModalRacikanState.namaRacikan=this.value"/>
          </div>
          <div>
            <label class="font-bold block mb-1">Bentuk Sediaan</label>
            <select class="ons-select w-full text-xs font-bold" onchange="posModalRacikanState.bentukSediaan=this.value;renderPosModalRacikanDialog();">
              ${['Bungkus', 'Kapsul', 'Botol Sirup', 'Pot Salep', 'Sachet'].map((b) => `<option value="${b}" ${s.bentukSediaan === b ? 'selected' : ''}>${b}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="font-bold block mb-1">Jumlah Jadi (${S().esc(s.bentukSediaan)}) *</label>
            <input type="number" min="1" max="100" class="ons-input font-mono-num text-xs font-extrabold text-blue-600" value="${s.jumlahBungkus}" oninput="posModalRacikanState.jumlahBungkus=Math.max(1, Number(this.value||1));" onchange="posModalRacikanState.jumlahBungkus=Math.max(1, Number(this.value||1));renderPosModalRacikanDialog();"/>
          </div>
          <div class="sm:col-span-4">
            <label class="font-bold block mb-1">Signa / Aturan Pakai</label>
            <div class="flex gap-2">
              <input type="text" class="ons-input text-xs flex-1" value="${S().esc(s.aturanPakai)}" onchange="posModalRacikanState.aturanPakai=this.value"/>
              <select class="ons-select w-auto text-xs max-w-[200px]" onchange="if(this.value){posModalRacikanState.aturanPakai=this.value;renderPosModalRacikanDialog();}">
                <option value="">-- Preset Signa --</option>
                <option value="3 x 1 Bungkus Sesudah Makan">3 x 1 Sesudah Makan</option>
                <option value="3 x 1 Bungkus Sebelum Makan">3 x 1 Sebelum Makan</option>
                <option value="2 x 1 Bungkus Sesudah Makan">2 x 1 Sesudah Makan</option>
                <option value="1 x 1 Bungkus Malam Hari">1 x 1 Malam Hari</option>
                <option value="P.R.N (Bila Demam / Sakit)">P.R.N (Bila Demam)</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Komposisi Bahan Racikan (Multi-Ingredient) -->
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <div class="font-extrabold text-xs flex items-center gap-1.5 text-slate-800 dark:text-slate-100">
              <span>Komposisi Bahan Aktif (${calculatedIngs.length} Bahan)</span>
              <span class="text-[10px] text-slate-500 font-normal">&bull; Potong otomatis FEFO saat bayar</span>
            </div>
            <button type="button" onclick="window.addPosModalRacikanIng()" class="ons-btn ons-btn-ghost text-xs text-blue-600 font-bold">+ Tambah Bahan</button>
          </div>

          <div class="space-y-2">
            ${calculatedIngs.map((ing) => `
              <div class="p-3 rounded-xl border space-y-2" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
                <div class="flex items-center gap-2">
                  <select class="ons-select text-xs font-semibold flex-1 min-w-[220px]" onchange="window.updatePosModalRacikanIng(${ing.idx}, 'id_obat', this.value)">
                    ${st.masterObat.map((o) => {
                      const _s1 = String(o.satuan_1 || o.satuan_dasar || 'Tablet').trim();
                      const _p0 = Number(o.harga_jual_1 !== undefined && o.harga_jual_1 !== '' ? o.harga_jual_1 : (o.harga_umum || 0));
                      const _tmp = { satuan: _s1, qty: 1, faktor_konversi: 1, harga_jual: _p0 };
                      _repriceCartItem(o, _tmp, tierMode);
                      return `<option value="${S().esc(o.id_obat)}" ${o.id_obat === ing.id_obat ? 'selected' : ''}>${S().esc(o.nama_dagang)} (${S().rp(_tmp.harga_jual || _p0)}/${S().esc(_s1)}) - Stok: ${S().getSellableStok(o.id_obat)}</option>`;
                    }).join('')}
                  </select>
                  <button type="button" onclick="window.removePosModalRacikanIng(${ing.idx})" ${calculatedIngs.length <= 1 ? 'disabled' : ''} class="ons-btn ons-btn-danger text-xs px-2 py-1 min-h-0 h-7" title="Hapus bahan" aria-label="Hapus bahan">&times;</button>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                  <div>
                    <label class="text-[10px] font-semibold block text-slate-500">Dosis / ${S().esc(s.bentukSediaan)} (mg)</label>
                    <input type="number" min="0.1" step="any" class="ons-input font-mono-num text-xs py-1" value="${ing.dosis_mg}" oninput="window.updatePosModalRacikanIng(${ing.idx}, 'dosis_mg', this.value, true)"/>
                  </div>
                  <div>
                    <label class="text-[10px] font-semibold block text-slate-500">Kekuatan Sediaan (mg)</label>
                    <input type="number" min="0.1" step="any" class="ons-input font-mono-num text-xs py-1" value="${ing.kekuatan_mg}" oninput="window.updatePosModalRacikanIng(${ing.idx}, 'kekuatan_mg', this.value, true)"/>
                  </div>
                  <div>
                    <label class="text-[10px] font-semibold block text-slate-500">Kebutuhan Bahan</label>
                    <div id="posRacikanNeed_${ing.idx}" class="font-mono-num font-bold text-blue-700 dark:text-blue-300 text-xs mt-1">
                      ${ing.exactNeed.toFixed(2)} &rarr; <b>${ing.roundedQty} ${S().esc(ing.satuan_dasar)}</b>
                    </div>
                  </div>
                  <div class="text-right sm:text-right">
                    <label class="text-[10px] font-semibold block text-slate-500">Subtotal Bahan</label>
                    <div id="posRacikanSub_${ing.idx}" class="font-mono-num font-extrabold text-xs text-slate-800 dark:text-slate-100 mt-1">${S().rp(ing.subHarga)}</div>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Biaya Layanan Farmasi (Tuslah & Embalase) -->
        <div class="p-3.5 rounded-xl border grid grid-cols-1 ${showTuslah && showEmbalase ? 'sm:grid-cols-3' : ((showTuslah || showEmbalase) ? 'sm:grid-cols-2' : '')} gap-3" style="border-color:var(--ons-border)">
          ${showTuslah ? `<div>
            <label class="font-bold block mb-1">Jasa Racik / Tuslah (Rp)</label>
            <input id="posRacikanJasaInp" type="number" min="0" step="500" class="ons-input font-mono-num text-xs" value="${s.jasaRacik}" oninput="posModalRacikanState.jasaRacik=Math.max(0, Number(this.value||0));window._updateRacikanSummaryDom && window._updateRacikanSummaryDom();"/>
            <div class="text-[10px] text-slate-500 mt-0.5">Jasa keahlian peracikan farmasi</div>
          </div>` : ''}
          ${showEmbalase ? `<div>
            <label class="font-bold block mb-1">Embalase / Kemasan (Rp)</label>
            <input id="posRacikanEmbalaseInp" type="number" min="0" step="500" class="ons-input font-mono-num text-xs" value="${s.embalase}" oninput="posModalRacikanState.embalase=Math.max(0, Number(this.value||0));window._updateRacikanSummaryDom && window._updateRacikanSummaryDom();"/>
            <div id="posRacikanEmbalaseNote" class="text-[10px] text-slate-500 mt-0.5">Bahan kemasan (${S().esc(s.bentukSediaan)}, kapsul/kertas)</div>
          </div>` : ''}
          <div class="bg-blue-50/60 dark:bg-slate-800/60 p-2.5 rounded-lg border border-blue-200 dark:border-blue-800 flex flex-col justify-center">
            <div class="text-[11px] text-slate-600 dark:text-slate-300">Estimasi Total Resep Racikan:</div>
            <div id="posRacikanTotalRp" class="text-lg font-extrabold font-mono-num text-emerald-600 mt-0.5">${S().rp(totalGrandRacikan)}</div>
            <div id="posRacikanPerUnitRp" class="text-[10px] font-mono-num text-slate-500">(${S().rp(estPerBungkus)} / ${S().esc(s.bentukSediaan)})</div>
          </div>
        </div>

        <!-- Tombol Aksi Eksekusi -->
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style="border-color:var(--ons-border)">
          <div class="flex items-center gap-2">
            <button type="button" onclick="window.printRacikanEtiketDirect('PUTIH')" class="ons-btn ons-btn-ghost text-xs">Cetak Etiket Putih</button>
            <button type="button" onclick="window.printRacikanEtiketDirect('BIRU')" class="ons-btn ons-btn-ghost text-xs text-blue-600">Cetak Etiket Biru</button>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Batal</button>
            <button type="button" onclick="window.submitRacikanToPosCart()" class="ons-btn ons-btn-emerald text-xs font-bold py-2.5 px-4 shadow-sm">
              Masukkan ke Keranjang Kasir (${calculatedIngs.length} Bahan)
            </button>
          </div>
        </div>
      </div>
    `;

    const existingWrap = (typeof document !== 'undefined') ? document.getElementById('onsRacikanModalWrap') : null;
    if (existingWrap && existingWrap.parentElement) {
      const tmpBox = document.createElement('div');
      tmpBox.innerHTML = bodyHtml;
      const freshWrap = tmpBox.firstElementChild;
      if (freshWrap) existingWrap.replaceWith(freshWrap);
    } else {
      S().openModal(bodyHtml, '680px');
    }
  }
  global._updateRacikanSummaryDom = _updateRacikanSummaryDom;

  global.addPosModalRacikanIng = () => {
    const st = S().AppState;
    const ob = st.masterObat[0] || {};
    posModalRacikanState.ingredients.push({
      id_obat: ob.id_obat || '',
      dosis_mg: 100,
      kekuatan_mg: 500,
      satuan_pakai: 'Tablet'
    });
    renderPosModalRacikanDialog();
  };

  global.removePosModalRacikanIng = (idx) => {
    if (posModalRacikanState.ingredients.length > 1) {
      posModalRacikanState.ingredients.splice(idx, 1);
      renderPosModalRacikanDialog();
    }
  };

  global.updatePosModalRacikanIng = (idx, field, val, inPlace) => {
    const ing = posModalRacikanState.ingredients[idx];
    if (ing) {
      if (field === 'id_obat') {
        ing.id_obat = val;
        const ob = (S().AppState.masterObat || []).find((o) => o.id_obat === val);
        const kekNum = ob ? parseFloat(String(ob.kekuatan || ob.nama_dagang || '').replace(',', '.').match(/\d+(\.\d+)?/)?.[0] || '') : NaN;
        if (isFinite(kekNum) && kekNum > 0) ing.kekuatan_mg = kekNum;
        if (ob) ing.satuan_pakai = String(ob.satuan_1 || ob.satuan_dasar || 'Tablet').trim();
      } else {
        if ((field === 'dosis_mg' || field === 'kekuatan_mg') && inPlace && (val === '' || val === undefined)) {
          return;
        }
        ing[field] = (field === 'dosis_mg' || field === 'kekuatan_mg') ? Math.max(0.1, Number(val || 1)) : val;
      }
      if (inPlace) {
        _updateRacikanSummaryDom();
      } else {
        renderPosModalRacikanDialog();
      }
    }
  };

  global.submitRacikanToPosCart = () => {
    const st = S().AppState;
    const cart = st.carts[st.activeCartIdx] || st.carts[0];
    const s = posModalRacikanState;

    if (!s.ingredients.length) {
      global.toast('Komposisi bahan racikan belum ada!', 'warn');
      return;
    }

    const allowNeg = Boolean(S().getStoreSettings && S().getStoreSettings().allow_negative_stock);
    const racikanLabel = s.namaRacikan + ' (' + s.jumlahBungkus + ' ' + s.bentukSediaan + ')';
    const pendingAdd = [];
    const addedByObat = Object.create(null);
    for (let idxIng = 0; idxIng < s.ingredients.length; idxIng++) {
      const ing = s.ingredients[idxIng];
      const ob = st.masterObat.find((o) => o.id_obat === ing.id_obat);
      if (!ob) continue;
      const dosis = Math.max(0.1, Number(ing.dosis_mg || 1));
      const kekuatan = Math.max(0.1, Number(ing.kekuatan_mg || 1));
      const qtyButir = Math.max(1, Math.ceil((Number(s.jumlahBungkus || 1) * dosis) / kekuatan));
      const sellStok = S().getSellableStok(ing.id_obat);
      const alreadyBase = _cartBaseQtyForObat(cart, ing.id_obat, -1);
      addedByObat[ing.id_obat] = (addedByObat[ing.id_obat] || 0) + qtyButir;
      if (!allowNeg && (alreadyBase + addedByObat[ing.id_obat]) > sellStok) {
        global.toast('Stok layak jual "' + ob.nama_dagang + '" tidak mencukupi untuk racikan (butuh ' + (alreadyBase + addedByObat[ing.id_obat]) + ', tersedia ' + sellStok + ').', 'warn');
        return;
      }
      pendingAdd.push({ ing, ob, qtyButir });
    }
    if (!pendingAdd.length) {
      global.toast('Bahan racikan valid tidak ditemukan!', 'warn');
      return;
    }

    const tierMode = cart.tier_harga || (cart.id_member !== 'UMUM' ? 'MEMBER' : 'UMUM');
    let addedCount = 0;
    pendingAdd.forEach(({ ing, ob, qtyButir }) => {
      const existing = cart.items.find((it) => it.id_obat === ing.id_obat && it.racikan_nama === racikanLabel);
      if (existing) {
        existing.qty = Number(existing.qty || 0) + qtyButir;
        _repriceCartItem(ob, existing, tierMode);
      } else {
        const sat1 = String(ob.satuan_1 || ob.satuan_dasar || 'Tablet').trim();
        const itemRc = {
          id_obat: ing.id_obat,
          nama_dagang: ob.nama_dagang,
          satuan: sat1,
          qty: qtyButir,
          faktor_konversi: 1,
          harga_jual: Number(ob.harga_jual_1 !== undefined && ob.harga_jual_1 !== '' ? ob.harga_jual_1 : (ob.harga_umum || 0)),
          tier_applied: tierMode,
          diskon_item: 0,
          aturan_pakai: s.aturanPakai,
          racikan_nama: racikanLabel,
          golongan_bpom: ob.golongan_bpom || 'BEBAS'
        };
        _repriceCartItem(ob, itemRc, tierMode);
        cart.items.push(itemRc);
      }
      addedCount++;
    });

    // Pasang Tuslah, Embalase, Dokter & Identitas ke Keranjang (reset state racikan setelah submit agar tidak terduplikasi)
    const cfgRacSubmit = (S().getStoreSettings ? S().getStoreSettings() : {}) || {};
    const showTuslah = cfgRacSubmit.pos_show_tuslah !== false;
    const showEmbalase = cfgRacSubmit.pos_show_embalase !== false;
    const addTuslah = showTuslah ? Math.max(0, Number(s.jasaRacik || 0)) : 0;
    const addEmbalase = showEmbalase ? Math.max(0, Number(s.embalase || 0)) : 0;
    _markPosCartMutated(cart);
    cart.biaya_servis = showTuslah ? (Math.max(0, Number(cart.biaya_servis || 0)) + addTuslah) : 0;
    cart.biaya_embalase = showEmbalase ? (Math.max(0, Number(cart.biaya_embalase || 0)) + addEmbalase) : 0;
    if (s.dokterNama) cart.dokter_nama = s.dokterNama;
    if (s.pasienNama && (!cart.pelanggan_nama || cart.pelanggan_nama === 'Pasien Umum')) cart.pelanggan_nama = s.pasienNama;
    if (s.noResep) cart.kode_eksternal = s.noResep;
    s.noResep = '';
    s.namaRacikan = 'Racikan Puyer';
    s.jumlahBungkus = 10;
    s.ingredients = [];
    s.jasaRacik = 0;
    s.embalase = 0;

    _savePosCartsSafe();
    ONSStore.closeModal();
    const feeLabelParts = [];
    if (showTuslah && addTuslah > 0) feeLabelParts.push('Tuslah');
    if (showEmbalase && addEmbalase > 0) feeLabelParts.push('Embalase');
    const feeSuffix = feeLabelParts.length ? (', ' + feeLabelParts.join(' & ')) : '';
    global.toast('Racikan ' + racikanLabel + ' berhasil dimasukkan ke Keranjang Kasir (+ ' + addedCount + ' bahan FEFO' + feeSuffix + ')!', 'ok');
    global.renderActiveView();
  };

  global.printRacikanEtiketDirect = (jenis) => {
    const s = posModalRacikanState;
    const bg = jenis === 'BIRU' ? '#E0F2FE' : '#FFFFFF';
    const prof = S().getStoreProfile ? S().getStoreProfile() : {};
    const budDate = _witaFormatDateId(new Date(Date.now() + 30 * 86400000));

    // Rangkum komposisi bahan
    const bahanList = s.ingredients.map((ing) => {
      const ob = S().AppState.masterObat.find((o) => o.id_obat === ing.id_obat);
      return (ob ? ob.nama_dagang : ing.id_obat) + ' ' + ing.dosis_mg + 'mg';
    }).join(', ');

    S().printHtmlZone(`<div style="width:60mm;border:2px solid #000;background:${bg};padding:8px;font-family:Arial,sans-serif;font-size:10px;line-height:1.3;">
      <div style="text-align:center;border-bottom:1.5px solid #000;padding-bottom:4px;font-weight:bold;">
        ${S().esc((prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase())}<br/>
        <span style="font-size:8px;font-weight:normal;">SIA: ${S().esc(prof.no_sia || prof.sia_toko || '-')} &bull; SIPA: ${S().esc(prof.sipa_pemilik || '-')}</span><br/>
        <span style="font-size:8px;font-weight:normal;">${S().esc(prof.alamat_usaha || 'Jl. Raya Apotek No. 10')}</span>
      </div>
      <div style="margin:5px 0;display:flex;justify-content:space-between;border-bottom:1px dashed #000;padding-bottom:3px;font-size:9px;">
        <span>No: <b>${S().esc(s.noResep)}</b></span>
        <span>Tgl: ${_witaFormatDateId(new Date())}</span>
      </div>
      <div style="margin:4px 0;font-size:10px;">
        <div><b>Pasien:</b> ${S().esc(s.pasienNama)}</div>
        ${s.dokterNama ? `<div><b>Dokter:</b> ${S().esc(s.dokterNama)}</div>` : ''}
        <div><b>Obat:</b> ${S().esc(s.namaRacikan)} (${s.jumlahBungkus} ${S().esc(s.bentukSediaan)})</div>
        <div style="font-size:8.5px;color:#333;margin-top:2px;"><b>Komposisi:</b> ${S().esc(bahanList)}</div>
      </div>
      <div style="border:1.5px solid #000;border-radius:4px;padding:6px;font-weight:bold;text-align:center;font-size:11.5px;margin:6px 0;background:#F8FAFC;">
        ${S().esc(s.aturanPakai)}
      </div>
      <div style="font-size:8.5px;text-align:center;margin-top:3px;font-weight:bold;">
        BUD (Beyond Use Date): ${budDate} (30 Hari)
      </div>
      <div style="text-align:center;font-size:8px;margin-top:4px;border-top:1px dashed #000;padding-top:3px;">
        ${jenis === 'BIRU' ? '*** OBAT LUAR / TIDAK UNTUK DITELAN ***' : 'Semoga Lekas Sembuh &bull; Simpan di Tempat Kering &amp; Sejuk'}
      </div>
    </div>`);
  };

  
  // Inisialisasi Shortcut Keyboard Kasir POS Standar Apotek Digital
  if (typeof window !== 'undefined' && !window._posShortcutsAttached) {
    window._posShortcutsAttached = true;
    window.addEventListener('keydown', (e) => {
      if (window._isScreenLocked || document.getElementById('onsPinLockOverlay')) return;
      if (typeof document !== 'undefined' && typeof document.querySelector === 'function' && document.querySelector('.ons-confirm-overlay:not([data-closing="1"])')) return;
      // Abaikan jika fokus di modal atau drawer terbuka (kecuali Escape)
      const activeModal = document.querySelector('.ons-modal-box, .ons-ws-modal, .ons-context-drawer-panel, .ons-context-drawer-backdrop, .ons-drawer-panel');
      const drawerRootEl = typeof document.getElementById === 'function' ? document.getElementById('onsDrawerRoot') : null;
      const drawerBodyEl = typeof document.getElementById === 'function' ? document.getElementById('onsDrawerBody') : null;
      const mobileDrawerEl = typeof document.getElementById === 'function' ? document.getElementById('mobileNavDrawer') : null;
      const isDrawerElOpen = (el) => Boolean(
        el
        && !el.inert
        && !(el.getAttribute && el.getAttribute('data-locked-hidden') === '1')
        && !(el.classList && el.classList.contains('hidden'))
        && (!el.style || (el.style.display !== 'none' && el.style.visibility !== 'hidden'))
        && (
          (el.children && el.children.length > 0)
          || (typeof el.innerHTML === 'string' && el.innerHTML.trim().length > 0)
          || (el.classList && (el.classList.contains('ons-context-drawer-backdrop') || el.classList.contains('ons-drawer-backdrop')))
        )
      );
      const isDrawerOpen = Boolean(
        isDrawerElOpen(drawerRootEl)
        || (drawerBodyEl && !drawerBodyEl.inert && !(drawerRootEl && (drawerRootEl.inert || (drawerRootEl.getAttribute && drawerRootEl.getAttribute('data-locked-hidden') === '1'))))
        || isDrawerElOpen(mobileDrawerEl)
      );
      if ((activeModal || isDrawerOpen) && e.key !== 'Escape') return;
      const targetTag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
      const targetId = (e.target && e.target.id) || '';
      const isEditingNonSearch = (targetTag === 'TEXTAREA' || targetTag === 'SELECT' || (e.target && e.target.isContentEditable) || (targetTag === 'INPUT' && targetId !== 'posSearchInput'));

      if (e.key === 'F1') {
        const inp = document.getElementById('posSearchInput');
        if (inp) { e.preventDefault(); inp.focus(); inp.select(); }
      } else if (e.shiftKey && e.key === 'Enter') {
        if (!isEditingNonSearch) {
          const inp = document.getElementById('posSearchInput');
          if (inp) { e.preventDefault(); inp.focus(); inp.select(); }
        }
      } else if (e.key === 'F2') {
        if (S().AppState && S().AppState.activeView === 'pos' && !isEditingNonSearch) {
          e.preventDefault();
          if (posSubTab !== 'kasir') {
            if (typeof window.setPosSubTab === 'function') window.setPosSubTab('kasir');
            setTimeout(() => document.getElementById('posSearchInput')?.focus(), 40);
            return;
          }
          const bayarBtn = document.getElementById('posBayarPrimaryBtn');
          if (bayarBtn) bayarBtn.click();
          else if (window.posQuickCheckoutShortcut) window.posQuickCheckoutShortcut('TUNAI');
        }
      } else if (e.key === 'F4') {
        if (S().AppState && S().AppState.activeView === 'pos' && posSubTab === 'kasir' && !isEditingNonSearch) {
          e.preventDefault();
          const tundaBtn = document.getElementById('posTundaPrimaryBtn');
          if (tundaBtn) tundaBtn.click();
          else if (window.openHoldCartModal) window.openHoldCartModal();
        }
      } else if (e.key === 'F6') {
        if (S().AppState && S().AppState.activeView === 'pos' && posSubTab === 'kasir' && !isEditingNonSearch) {
          e.preventDefault();
          if (window.openPosQuickAddDoctorModal) window.openPosQuickAddDoctorModal();
        }
      } else if (e.key === 'F7') {
        if (S().AppState && S().AppState.activeView === 'pos' && posSubTab === 'kasir' && !isEditingNonSearch) {
          const cfgKbd = S().getStoreSettings ? S().getStoreSettings() : {};
          if (cfgKbd.pos_show_add_pelanggan === false) return;
          e.preventDefault();
          if (window.openPosQuickAddCustomerModal) window.openPosQuickAddCustomerModal();
        }
      } else if (e.key === 'F8') {
        if (S().AppState && S().AppState.activeView === 'pos' && posSubTab === 'kasir' && !isEditingNonSearch) {
          e.preventDefault();
          if (window.posQuickCheckoutShortcut) window.posQuickCheckoutShortcut('QRIS');
        }
      } else if (e.key === 'F9') {
        if (S().AppState && S().AppState.activeView === 'pos' && posSubTab === 'kasir' && !isEditingNonSearch) {
          const cfgKbd = S().getStoreSettings ? S().getStoreSettings() : {};
          if (cfgKbd.pos_show_resep === false) return;
          e.preventDefault();
          if (window.openRacikanModalFromPos) window.openRacikanModalFromPos();
        }
      }
    });
  }

  
  // Public Store catalog fallback declarations
  if (typeof global.filterPublicCatalog !== 'function') global.filterPublicCatalog = (q) => { if (typeof global.renderPublicCatalogGrid === 'function') global.renderPublicCatalogGrid(q); };
  if (typeof global.clearPublicSearch !== 'function') global.clearPublicSearch = () => { const inp = document.getElementById('pubKatSearch'); if (inp) { inp.value = ''; global.filterPublicCatalog(''); } };
  if (typeof global.openPublicTrackModal !== 'function') global.openPublicTrackModal = () => {};
  if (typeof global.togglePublicDarkMode !== 'function') global.togglePublicDarkMode = () => { if (typeof S().toggleDarkMode === 'function') S().toggleDarkMode(); };
  if (typeof global.copyPublicStoreUrl !== 'function') global.copyPublicStoreUrl = () => {};
  if (typeof global.setPublicCatalogFilter !== 'function') global.setPublicCatalogFilter = () => {};
  if (typeof global.setPublicSortMode !== 'function') global.setPublicSortMode = () => {};
  if (typeof global.clearPublicCart !== 'function') global.clearPublicCart = () => {};
  if (typeof global.submitPublicStoreOrder !== 'function') global.submitPublicStoreOrder = () => {};
  if (typeof global.scrollToPublicCart !== 'function') global.scrollToPublicCart = () => {};
  if (typeof global.setPublicCategoryPill !== 'function') global.setPublicCategoryPill = () => {};
  if (typeof global.openPublicProductModal !== 'function') global.openPublicProductModal = () => {};
  if (typeof global.stepPublicCartQty !== 'function') global.stepPublicCartQty = () => {};
  if (typeof global.addToPublicCart !== 'function') global.addToPublicCart = () => {};
  if (typeof global.runPublicTrackOrder !== 'function') global.runPublicTrackOrder = () => {};

  // Expose racikan dialog and active cart helper to window
  global.getPosActiveCart = getPosActiveCart;
  global.computePosCartTotals = computePosCartTotals;
  global._calcPosCartProductNetRev = _calcPosCartProductNetRev;
  global.posModalRacikanState = posModalRacikanState;
  global.renderPosModalRacikanDialog = renderPosModalRacikanDialog;

  function _resetPosModuleDrafts() {
    _posConfirmDraft = null;
    const stReset = S() && S().AppState;
    if ((!stReset || !stReset.user) && !(stReset && stReset._isLocalBackupPreview) && _posCartActiveScope && typeof localStorage !== 'undefined') {
      try { localStorage.removeItem(_posCartActiveScope); } catch (_) {}
    }
    _posCartActiveScope = '';
    Object.assign(posModalRacikanState, {
      noResep: '',
      tglResep: '',
      dokterNama: '',
      pasienNama: '',
      namaRacikan: 'Racikan Batuk Flu / Demam Anak',
      bentukSediaan: 'Bungkus',
      jumlahBungkus: 10,
      aturanPakai: '3 x 1 Bungkus Sesudah Makan',
      jasaRacik: 5000,
      embalase: 2500,
      ingredients: []
    });
  }
  function _snapshotPosModuleDrafts() {
    const snapScope = _posCartActiveScope;
    let snapConfirm = null;
    try { snapConfirm = _posConfirmDraft ? JSON.parse(JSON.stringify(_posConfirmDraft)) : null; } catch (_) { snapConfirm = _posConfirmDraft; }
    let snapRacikan = null;
    try { snapRacikan = JSON.parse(JSON.stringify(posModalRacikanState)); } catch (_) { snapRacikan = Object.assign({}, posModalRacikanState, { ingredients: (posModalRacikanState.ingredients || []).slice() }); }
    return () => {
      _posCartActiveScope = snapScope;
      _posConfirmDraft = snapConfirm;
      Object.assign(posModalRacikanState, snapRacikan);
    };
  }
  if (typeof global._onsRegisterDraftReset === 'function') {
    global._onsRegisterDraftReset(_resetPosModuleDrafts, _snapshotPosModuleDrafts);
  } else {
    global._onsPendingDraftResets = global._onsPendingDraftResets || [];
    global._onsPendingDraftResets.push([_resetPosModuleDrafts, _snapshotPosModuleDrafts]);
  }

  // Expose invoice detail for anti-kebocoran links
  global.openPosInvoiceDetail = (noInvoice) => {
    if (typeof global.openPosDetailItemsModal === 'function') {
      return global.openPosDetailItemsModal(noInvoice);
    }
  };

  // Safe global S accessor
  if (!global.S) {
    global.S = () => global.ONSStore || {};
  }

  global.ONSViewsAuthDashPos = { renderPublicStandaloneIfApplicable, renderLoginView, renderDashboardView, renderPosView };
})(window);
