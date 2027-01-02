/**
 * ONS FARMA DIGITAL ENTERPRISE v11.0
 * Modul Omnichannel Delivery Hub & WhatsApp CRM Broadcast (/gas-notifikasi-wa-crm)
 */
(function (global) {
  'use strict';

  const S = () => global.ONSStore;
  const API = () => global.ONSApi;
  const _PREVIEW_READONLY_MSG_OMNI = 'Mode Pratinjau Backup Lokal hanya dapat dibaca (read-only). Klik "Keluar Pratinjau & Muat Data Live" untuk menyimpan data.';
  function _isPreviewReadOnlyOmni(toastOnBlock) {
    const st = S() && S().AppState;
    if (!st || !st._isLocalBackupPreview) return false;
    if (toastOnBlock !== false && typeof global.toast === 'function') {
      global.toast(_PREVIEW_READONLY_MSG_OMNI, 'warning');
    }
    return true;
  }

  const _omniLocks = Object.create(null);
  function withOmniLock(key, fn) {
    const k = String(key || 'omni');
    if (_omniLocks[k]) return Promise.resolve();
    _omniLocks[k] = true;
    try {
      return Promise.resolve(fn()).finally(() => { _omniLocks[k] = false; });
    } catch (e) {
      _omniLocks[k] = false;
      return Promise.reject(e);
    }
  }
  function _setOmniBtnsBusy(matchSubstr, busy) {
    try {
      if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
      const btns = document.querySelectorAll('button[onclick]');
      if (!btns || !btns.length) return;
      btns.forEach((btn) => {
        const oc = btn.getAttribute ? (btn.getAttribute('onclick') || '') : '';
        if (!oc.includes(matchSubstr)) return;
        btn.disabled = Boolean(busy);
        if (busy) btn.setAttribute && btn.setAttribute('aria-busy', 'true');
        else btn.removeAttribute && btn.removeAttribute('aria-busy');
      });
    } catch (_) {}
  }

  const OMNI_STATUS_FLOW = {
    BARU: { badge: 'bpom-terbatas', label: 'BARU' },
    DIRACIK_APJ: { badge: 'bpom-prekursor', label: 'DIRACIK APJ' },
    SIAP_DIAMBIL: { badge: 'bpom-bebas', label: 'SIAP DIAMBIL' },
    SIAP_KIRIM: { badge: 'bpom-bebas', label: 'SIAP KIRIM' },
    DIKIRIM_KURIR: { badge: 'bpom-prekursor', label: 'DIKIRIM KURIR' },
    SELESAI: { badge: 'bpom-bebas', label: 'SELESAI' },
    BATAL: { badge: 'bpom-keras', label: 'BATAL' }
  };

  const OMNI_STATUS_ALIASES = {
    DIPROSES: 'DIRACIK_APJ',
    SIAP_AMBIL: 'SIAP_DIAMBIL',
    DIKIRIM: 'DIKIRIM_KURIR'
  };

  function _normalizeOmniStatus(rawStatus) {
    const up = String(rawStatus || 'BARU').trim().toUpperCase().replace(/[\s-]+/g, '_');
    return OMNI_STATUS_ALIASES[up] || up || 'BARU';
  }

  function _normCrmSegPrimary(s) {
    const rs = String(s || '').trim().toUpperCase();
    if (!rs) return 'UMUM';
    const tokens = rs.split(/[,;|]+/).map((t) => t.trim()).filter(Boolean);
    if (rs.includes('PRB') || rs.includes('KRONIS') || tokens.includes('TERAPI_RUTIN')) return 'TERAPI_RUTIN';
    if (tokens.includes('OMNICHANNEL') || tokens.includes('ONLINE') || rs === 'OMNICHANNEL' || rs.includes('ONLINE')) return 'ONLINE';
    return tokens[0] || rs;
  }

  function _matchCrmSegmenClient(rowSeg, reqSeg) {
    const req = String(reqSeg || 'SEMUA').trim().toUpperCase();
    if (!req || req === 'SEMUA') return true;
    const rs = String(rowSeg || '').trim().toUpperCase();
    if (!rs) return false;
    if (rs === req) return true;
    const tokens = rs.split(/[,;|]+/).map((t) => t.trim()).filter(Boolean);
    if (tokens.includes(req)) return true;
    if (req === 'TERAPI_RUTIN' && (rs === 'TERAPI_RUTIN' || rs.includes('PRB') || rs.includes('KRONIS'))) return true;
    if ((req === 'PRB_KRONIS' || req === 'PRB' || req === 'KRONIS') && (rs.includes('PRB') || rs.includes('KRONIS') || rs === 'TERAPI_RUTIN')) return true;
    if ((req === 'ONLINE' || req === 'OMNICHANNEL') && (rs === 'OMNICHANNEL' || rs.includes('ONLINE') || tokens.includes('OMNICHANNEL') || tokens.includes('ONLINE'))) return true;
    return false;
  }

  function _resolveOmniCrmTargetBranch(selectElId) {
    const st = (S() && S().AppState) || {};
    const activeBranch = String(st.cabangId || '').trim();
    if (activeBranch.toUpperCase() !== 'ALL') {
      return activeBranch || String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    }
    const role = (S() && typeof S().getRole === 'function')
      ? S().getRole()
      : String((st.user && st.user.role) || '');
    if (role === 'Pemilik' && selectElId && typeof document !== 'undefined' && typeof document.getElementById === 'function') {
      const selEl = document.getElementById(selectElId);
      const picked = selEl ? String(selEl.value || '').trim() : '';
      if (picked && picked.toUpperCase() !== 'ALL') return picked;
    }
    return '';
  }

  function _renderAllBranchPickHtml(selectId, labelText) {
    const st = (S() && S().AppState) || {};
    if (String(st.cabangId || '').trim().toUpperCase() !== 'ALL') return '';
    const role = (S() && typeof S().getRole === 'function')
      ? S().getRole()
      : String((st.user && st.user.role) || '');
    if (role !== 'Pemilik') {
      return `<div class="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300">Mode Semua Cabang (ALL) bersifat baca-saja. Pilih cabang spesifik terlebih dahulu.</div>`;
    }
    const rawBranches = (S() && typeof S().getActiveBranches === 'function')
      ? (S().getActiveBranches() || [])
      : (Array.isArray(st.branchesList) ? st.branchesList : []);
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const branches = rawBranches.map((b) => String(b || '').trim()).filter((b) => b && b.toUpperCase() !== 'ALL');
    const finalBranches = branches.length ? branches : [defBr];
    return `<div>
      <label class="text-xs font-bold block mb-1">${S().esc(labelText || 'Cabang Tujuan *')}</label>
      <select id="${S().esc(selectId)}" class="ons-select w-full">
        <option value="">-- Pilih Cabang Tujuan --</option>
        ${finalBranches.map((b) => `<option value="${S().esc(b)}">${S().esc(b)}</option>`).join('')}
      </select>
    </div>`;
  }

  let omniFilterStatus = 'SEMUA';
  let omniSearchQ = '';
  let crmTab = 'kontak';
  let crmFilterSeg = 'SEMUA';
  let crmSearchQ = '';
  let _blastContinuationState = null;

  function _isPickupKurir(k) {
    const s = String(k || '').trim();
    return !s || /^(PICKUP|PICK[\s_-]*UP|AMBIL(?:\s+.*)?|-)$/i.test(s);
  }

  function parseItemsJson(raw) {
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw;
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function waHref(phone, text) {
    if (S().buildWaUrl) return S().buildWaUrl(phone, text);
    const clean = String(phone || '').replace(/[^0-9]/g, '');
    const p62 = clean.startsWith('0') ? ('62' + clean.slice(1)) : (clean.startsWith('62') ? clean : (clean ? ('62' + clean) : ''));
    const q = text ? ('?text=' + encodeURIComponent(text)) : '';
    return p62 ? ('https://wa.me/' + p62 + q) : ('https://wa.me/' + q);
  }

  async function refreshOmniOrders(silentOnErr) {
    const stBefore = S() && S().AppState;
    if (stBefore && stBefore._isLocalBackupPreview) {
      if (!silentOnErr && global.toast) {
        global.toast('Mode pratinjau backup lokal aktif. Keluar dari pratinjau untuk menyegarkan order live.', 'info');
      }
      return;
    }
    const reqCab = String((stBefore && stBefore.cabangId) || '');
    try {
      const res = await API().callApi('omni.list', {});
      const stAfter = S() && S().AppState;
      if (!stAfter || stAfter._isLocalBackupPreview || String(stAfter.cabangId || '') !== reqCab) {
        if (silentOnErr) renderOmnichannelView._autoFetched = false;
        return;
      }
      stAfter.omnichannelOrders = res.items || [];
      if ((!silentOnErr || stAfter.activeView === 'omnichannel') && typeof global.renderActiveView === 'function') {
        global.renderActiveView();
      }
    } catch (e) {
      const stErr = S() && S().AppState;
      if (stErr && (stErr._isLocalBackupPreview || String(stErr.cabangId || '') !== reqCab)) {
        if (silentOnErr) renderOmnichannelView._autoFetched = false;
        return;
      }
      if (silentOnErr) {
        renderOmnichannelView._autoFetched = false;
      } else {
        global.toast(e.message, 'err');
      }
    }
  }

  function loadOmniOrderToPos(idOrder) {
    const st = S().AppState;
    const ord = (st.omnichannelOrders || []).find((x) => x.id_order === idOrder);
    if (!ord) return;
    const activeBranch = String(st.cabangId || '').trim();
    if (activeBranch.toUpperCase() === 'ALL') {
      return global.toast('Silakan pilih cabang spesifik terlebih dahulu sebelum memuat pesanan Omnichannel ke Kasir POS.', 'warning');
    }
    if (ord.cabang_id && activeBranch && String(ord.cabang_id).trim() !== activeBranch) {
      return global.toast(`Pesanan ini milik cabang ${ord.cabang_id} (bukan cabang aktif ${activeBranch}). Silakan pilih cabang yang sesuai terlebih dahulu.`, 'warning');
    }
    const cleanPhone = String(ord.no_wa || '').replace(/[^0-9]/g, '');
    const tailPhone = cleanPhone.length >= 6 ? cleanPhone.slice(-8) : '';
    const matchedMember = (st.members || []).find((m) =>
      (ord.id_member && String(m.id_member) === String(ord.id_member)) ||
      (tailPhone && String(m.no_hp || '').replace(/[^0-9]/g, '').endsWith(tailPhone))
    );
    const targetMemberId = matchedMember ? matchedMember.id_member : 'UMUM';
    const targetTier = matchedMember ? 'MEMBER' : 'UMUM';
    const parsedItems = parseItemsJson(ord.items_json);
    const skippedItems = [];
    const lowStockItems = [];
    const cfg = (typeof S().getStoreSettings === 'function' ? S().getStoreSettings() : {}) || {};
    const allowNeg = Boolean(cfg.allow_negative_stock);
    const currentCart = st.carts[st.activeCartIdx];
    const emptyIdx = st.carts.findIndex((c) => !c.items || c.items.length === 0);
    let targetCartIdx = (st.carts && st.carts[st.activeCartIdx]) ? st.activeCartIdx : 0;
    if (currentCart && currentCart.items && currentCart.items.length > 0) {
      if (emptyIdx >= 0) targetCartIdx = emptyIdx;
      else if (st.carts.length < 4) targetCartIdx = st.carts.length;
    }
    const _getReservedOtherCartsQtyOmni = (obatId, exIdx) => {
      if (!obatId) return 0;
      if (typeof S().getReservedOtherCartsQty === 'function') {
        return Math.max(0, Number(S().getReservedOtherCartsQty(obatId, exIdx) || 0));
      }
      const cartsArr = (st && Array.isArray(st.carts)) ? st.carts : [];
      return cartsArr.reduce((sum, c, idx) => {
        if (!c || idx === exIdx) return sum;
        return sum + (c.items || []).reduce((cs, item) => {
          if (!item || String(item.id_obat || '') !== String(obatId)) return cs;
          return cs + Math.max(0, Number(item.qty || 0)) * Math.max(1, Number(item.faktor_konversi || 1));
        }, 0);
      }, 0);
    };
    const availByObat = Object.create(null);
    for (const it of parsedItems) {
      if (!it || typeof it !== 'object') continue;
      const rawItQty = (it.qty === undefined || it.qty === null || it.qty === '') ? 1 : Number(it.qty);
      if (!Number.isFinite(rawItQty) || rawItQty < 1 || !Number.isInteger(rawItQty)) {
        global.toast('Qty produk harus bilangan bulat (>= 1).', 'err');
        return false;
      }
    }
    const cartItems = parsedItems.map((it) => {
      const obat = st.masterObat.find((o) => o.id_obat === it.id_obat) || {};
      const resolvedId = it.id_obat || obat.id_obat || '';
      if (!resolvedId) {
        skippedItems.push(it);
        return null;
      }
      let itemQty = (it.qty === undefined || it.qty === null || it.qty === '') ? 1 : Number(it.qty);
      const faktor = Math.max(1, Number(it.faktor_konversi || 1));
      if (!allowNeg && typeof S().getSellableStok === 'function') {
        const reservedOther = _getReservedOtherCartsQtyOmni(resolvedId, targetCartIdx);
        const availStart = Math.max(0, Number(S().getSellableStok(resolvedId) || 0) - reservedOther);
        const prevRemBase = availByObat[resolvedId] !== undefined ? availByObat[resolvedId] : availStart;
        const maxUnits = Math.floor(Math.max(0, prevRemBase) / faktor);
        if (maxUnits <= 0) {
          lowStockItems.push(it.nama || obat.nama_dagang || resolvedId);
          return null;
        }
        if (itemQty > maxUnits) {
          lowStockItems.push(`${it.nama || obat.nama_dagang || resolvedId} (disesuaikan ${itemQty} -> ${maxUnits})`);
          itemQty = maxUnits;
        }
        availByObat[resolvedId] = prevRemBase - (itemQty * faktor);
      }
      const h1 = Number(obat.harga_jual_1 !== undefined && obat.harga_jual_1 !== '' ? obat.harga_jual_1 : (obat.harga_umum || 0));
      const s1 = String(obat.satuan_1 || obat.satuan_dasar || 'Unit').trim();
      const harga = Number(it.harga || it.harga_jual || h1 || 0);
      const itemObj = {
        id_obat: resolvedId,
        nama_dagang: it.nama || obat.nama_dagang || 'Produk E-Apotek',
        qty: itemQty,
        satuan: it.satuan || s1,
        faktor_konversi: faktor,
        harga_asli: harga,
        harga_jual: harga,
        diskon_item: 0,
        golongan_bpom: obat.golongan_bpom || 'BEBAS'
      };
      if (obat.id_obat && typeof global._repriceCartItem === 'function') {
        global._repriceCartItem(obat, itemObj, targetTier);
      }
      return itemObj;
    }).filter(Boolean);
    if (!cartItems.length && lowStockItems.length && !skippedItems.length) {
      return global.toast('Stok seluruh produk order ' + (ord.no_order || idOrder) + ' sedang kosong/tidak mencukupi (' + lowStockItems.join(', ') + ').', 'warning');
    }
    const skippedNote = skippedItems.length
      ? ('[Item Racikan/Kustom Non-Katalog]: ' + skippedItems.map((x) => `${x.nama || 'Item'} x${Math.max(1, Number(x.qty || 1))}`).join(', '))
      : '';
    const mergedNotes = [ord.catatan || '', skippedNote].filter(Boolean).join('\n');
    const notifyOrderLoaded = () => {
      if (lowStockItems.length) {
        global.toast(`Perhatian stok order ${ord.no_order || idOrder}: ${lowStockItems.join(', ')}`, 'warning');
      }
      if (skippedItems.length) {
        global.toast(`Order ${ord.no_order || idOrder} dimuat ke POS, tetapi ${skippedItems.length} item racikan/kustom tanpa ID produk tidak dapat dimasukkan otomatis (lihat catatan kasir).`, 'warning');
      } else {
        global.toast('Order ' + (ord.no_order || idOrder) + ' dimuat ke Kasir POS. Lanjutkan verifikasi & pembayaran.', 'ok');
      }
    };

    const resolvedDeliveryInfo = ord.delivery_info && typeof ord.delivery_info === 'object'
      ? ord.delivery_info
      : (!_isPickupKurir(ord.kurir)
        ? { kurir: String(ord.kurir || '').trim(), alamat_kirim: String(ord.alamat_kirim || '').trim() }
        : null);
    const applyToCart = (targetCart) => {
      targetCart.label = 'Online #' + String(ord.no_order || '').slice(-4);
      targetCart.channel = ord.channel || 'E-Apotek Web';
      targetCart.id_member = targetMemberId;
      targetCart.tier_harga = targetTier;
      targetCart.id_order = ord.id_order || '';
      targetCart.kode_eksternal = ord.no_order || ord.id_order || '';
      targetCart.pelanggan_nama = ord.nama_pelanggan;
      targetCart.no_wa = ord.no_wa;
      targetCart.items = cartItems;
      targetCart.diskon_global = 0;
      targetCart.diskon_input = 0;
      targetCart.diskon_mode = 'RP';
      targetCart.biaya_servis = 0;
      targetCart.biaya_embalase = 0;
      targetCart.ongkos_kirim = Number(ord.ongkir || ord.biaya_kirim || 0);
      targetCart.biaya_lainnya = 0;
      targetCart.pajak_ppn = 0;
      targetCart.tgl_transaksi = '';
      targetCart.delivery_info = resolvedDeliveryInfo;
      targetCart.dokter_nama = '';
      targetCart.sales_nama = '';
      targetCart.catatan = mergedNotes;
      targetCart.held_note = '';
      targetCart.held_at = '';
      targetCart._cartEpoch = (Number(targetCart._cartEpoch) || 0) + 1;
      targetCart._activeCheckoutId = null;
      targetCart._activeCheckoutFp = '';
      if (typeof global.posSaveCarts === 'function') global.posSaveCarts();
      notifyOrderLoaded();
      if (typeof global.navigateView === 'function') global.navigateView('pos', 'kasir');
    };

    if (currentCart && currentCart.items && currentCart.items.length > 0 && emptyIdx >= 0) {
      st.activeCartIdx = emptyIdx;
      return applyToCart(st.carts[emptyIdx]);
    }
    if (currentCart && currentCart.items.length > 0 && st.carts.length < 4) {
      const newCart = { id: 'K' + (st.carts.length + 1), items: [] };
      st.carts.push(newCart);
      st.activeCartIdx = st.carts.length - 1;
      return applyToCart(newCart);
    }
    if (currentCart && currentCart.items.length > 0) {
      if (typeof window.onsConfirmAction !== 'function') {
        if (global.toast) global.toast('Semua 4 keranjang kasir sedang terisi dan dialog konfirmasi tidak tersedia. Kosongkan salah satu keranjang terlebih dahulu.', 'err');
        return;
      }
      return window.onsConfirmAction({
        tone: 'warning',
        title: 'Ganti Isi Keranjang Aktif?',
        plainText: 'Semua 4 keranjang kasir sedang terisi item. Timpa keranjang aktif dengan Order #' + (ord.no_order || ord.id_order) + '?',
        confirmText: 'Ya, Timpa Keranjang'
      }).then((ok) => { if (ok) applyToCart(currentCart); });
    }
    if (currentCart) applyToCart(currentCart);
  }

  function openNewOmniOrderModal() {
    const obatOpts = S().AppState.masterObat.map((o) => {
      const h1 = Number(o.harga_jual_1 !== undefined && o.harga_jual_1 !== '' ? o.harga_jual_1 : (o.harga_umum || 0));
      const s1 = String(o.satuan_1 || o.satuan_dasar || 'Unit').trim();
      return `<option value="${S().esc(o.id_obat)}">${S().esc(o.nama_dagang)} (${S().rp(h1)}/${S().esc(s1)})</option>`;
    }).join('');
    S().openModal(`<div class="p-6 space-y-4 text-sm">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Catat Pesanan Masuk (Ambil di Apotek)</h3>
        <button type="button" aria-label="Tutup modal" onclick="ONSStore.closeModal()" class="text-xl">&times;</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div><label class="text-xs font-bold block mb-1">Nama Pelanggan *</label><input id="omNama" class="ons-input" placeholder="Ny. Rina Marlina"/></div>
        <div><label class="text-xs font-bold block mb-1">No WhatsApp *</label><input id="omWa" class="ons-input" placeholder="081234567890"/></div>
      </div>
      ${_renderAllBranchPickHtml('omCabangPick', 'Cabang Tujuan Pesanan *')}
      <div>
        <label class="text-xs font-bold block mb-1">Kanal Pesanan</label>
        <select id="omChannel" class="ons-select w-full">
          <option value="WhatsApp Apotek">WhatsApp Apotek</option>
          <option value="E-Apotek Web">E-Apotek Web (Ambil di Apotek)</option>
          <option value="Telepon Apotek">Telepon Apotek</option>
          <option value="Resep Dokter Langsung">Resep Dokter Langsung</option>
        </select>
      </div>
      <div class="p-3 rounded-xl border space-y-2" style="background:var(--ons-bg-subtle)">
        <div class="text-xs font-bold">Item Obat Utama</div>
        <div class="flex gap-2">
          <select id="omObatPick" class="ons-select flex-1 text-xs">${obatOpts}</select>
          <input id="omQtyPick" type="number" class="ons-input w-20 font-mono-num" value="1" min="1" step="1"/>
        </div>
      </div>
      <div><label class="text-xs font-bold block mb-1">Catatan Resep / Instruksi Pengambilan</label><input id="omCatatan" class="ons-input" placeholder="Cth: Ambil sore hari / bawa resep fisik"/></div>
      <div class="flex justify-end gap-2 pt-2">
        <button onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Batal</button>
        <button onclick="ONSViewsOmniCrm.submitNewOmni()" class="ons-btn ons-btn-primary text-xs">Simpan Pesanan &amp; Masuk Antrean</button>
      </div>
    </div>`, '580px');
  }

  let _omniSubmitting = false;
  async function submitNewOmni() {
    if (_isPreviewReadOnlyOmni()) return false;
    const targetBranch = _resolveOmniCrmTargetBranch('omCabangPick');
    if (!targetBranch) {
      global.toast('Mode Semua Cabang (ALL): pilih cabang spesifik terlebih dahulu sebelum mencatat pesanan Omnichannel.', 'warning');
      return false;
    }
    if (_omniSubmitting) return false;
    const nama = (document.getElementById('omNama')?.value || '').trim();
    const wa = (document.getElementById('omWa')?.value || '').trim();
    if (!nama || !wa) { global.toast('Nama & nomor WA wajib diisi.', 'warning'); return false; }
    const waDigits = wa.replace(/[^0-9]/g, '');
    if (waDigits.length < 8 || waDigits.length > 16) {
      global.toast('Nomor WhatsApp tidak valid (harus berisi 8–16 digit angka).', 'err');
      return false;
    }
    const idObat = document.getElementById('omObatPick')?.value || '';
    const qtyEl = document.getElementById('omQtyPick');
    const rawQtyStr = qtyEl ? String(qtyEl.value ?? '').trim() : '1';
    const qty = rawQtyStr === '' ? NaN : Number(rawQtyStr);
    if (!Number.isFinite(qty) || qty < 1 || !Number.isInteger(qty)) {
      global.toast('Qty produk harus bilangan bulat (>= 1).', 'err');
      return false;
    }
    const obat = S().AppState.masterObat.find((o) => o.id_obat === idObat);
    const h1 = obat ? Number(obat.harga_jual_1 !== undefined && obat.harga_jual_1 !== '' ? obat.harga_jual_1 : (obat.harga_umum || 0)) : 0;
    const s1 = obat ? String(obat.satuan_1 || obat.satuan_dasar || 'Unit').trim() : 'Unit';
    const itemArr = obat ? [{ id_obat: obat.id_obat, nama: obat.nama_dagang, qty, satuan: s1, harga: h1 }] : [];
    const estTotal = obat ? (qty * h1) : 0;
    _omniSubmitting = true;
    try {
      const res = await API().callApi('omni.save', {
        cabang_id: targetBranch,
        nama_pelanggan: nama,
        no_wa: wa,
        channel: document.getElementById('omChannel')?.value || 'WhatsApp Apotek',
        alamat: 'Ambil Langsung di Apotek',
        alamat_kirim: 'Ambil Langsung di Apotek',
        ongkir: 0,
        total_estimasi: estTotal,
        catatan: document.getElementById('omCatatan')?.value || '',
        items_json: JSON.stringify(itemArr)
      }, { isWrite: true });
      if (res && res.item) {
        if (!Array.isArray(S().AppState.omnichannelOrders)) S().AppState.omnichannelOrders = [];
        const ordersArr = S().AppState.omnichannelOrders;
        const ordId = String(res.item.id_order || '').trim();
        const existingIdx = ordId
          ? ordersArr.findIndex((x) => x && String(x.id_order || '').trim() === ordId)
          : ordersArr.indexOf(res.item);
        if (existingIdx >= 0) ordersArr[existingIdx] = Object.assign({}, ordersArr[existingIdx], res.item);
        else ordersArr.unshift(res.item);
      }
      S().closeModal();
      global.toast('Order Omnichannel ' + ((res.item && res.item.no_order) || '') + ' dicatat!', 'ok');
      if (typeof global.syncAfterWrite === 'function') {
        await global.syncAfterWrite();
      } else if (typeof global.renderActiveView === 'function') {
        global.renderActiveView();
      }
    } catch (e) { global.toast(e.message, 'err'); }
    finally { _omniSubmitting = false; }
  }

  function openUpdateOmniModal(idOrder) {
    const ord = (S().AppState.omnichannelOrders || []).find((x) => x.id_order === idOrder);
    if (!ord) return;
    const isPickup = _isPickupKurir(ord.kurir);
    const flowOrder = isPickup
      ? ['BARU', 'DIRACIK_APJ', 'SIAP_DIAMBIL', 'SELESAI', 'BATAL']
      : ['BARU', 'DIRACIK_APJ', 'SIAP_KIRIM', 'DIKIRIM_KURIR', 'SELESAI', 'BATAL'];
    const normCurStatus = _normalizeOmniStatus(ord.status_order);
    if (normCurStatus && !flowOrder.includes(normCurStatus) && OMNI_STATUS_FLOW[normCurStatus]) {
      flowOrder.unshift(normCurStatus);
    }
    const curIdx = flowOrder.indexOf(normCurStatus);
    const selesaiIdx = flowOrder.indexOf('SELESAI');
    const nextSuggested = (curIdx >= 0 && curIdx < selesaiIdx) ? flowOrder[curIdx + 1] : (normCurStatus || flowOrder[0]);
    const isTerminalCur = normCurStatus === 'SELESAI' || normCurStatus === 'BATAL';
    const curRoleOmni = (S() && typeof S().getRole === 'function')
      ? S().getRole()
      : String(((S() && S().AppState && S().AppState.user) || {}).role || '');
    const isSupOmni = curRoleOmni === 'Pemilik' || curRoleOmni === 'APJ';
    const metodeLabel = !_isPickupKurir(ord.kurir) ? ('Kirim (' + S().esc(ord.kurir) + ')') : 'Ambil di Apotek';
    S().openModal(`<div class="p-6 space-y-4 text-sm">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Perbarui Status Pesanan: ${S().esc(ord.no_order)}</h3>
        <button type="button" aria-label="Tutup modal" onclick="ONSStore.closeModal()" class="text-xl">&times;</button>
      </div>
      <div class="p-3 rounded-lg text-xs" style="background:var(--ons-bg-subtle)">
        Pelanggan: <strong>${S().esc(ord.nama_pelanggan)}</strong> (${S().esc(ord.no_wa)})<br/>
        Total Tagihan: <strong>${S().rp(Number(ord.total_estimasi || 0))}</strong> &bull; Metode: <strong>${metodeLabel}</strong>
      </div>
      <div>
        <label class="text-xs font-bold block mb-1">Status Baru</label>
        <select id="updOmStatus" class="ons-select w-full" data-cur-status="${S().esc(normCurStatus)}" ${isTerminalCur && !isSupOmni ? 'disabled' : ''}>
          ${flowOrder.map((st) => `<option value="${st}" ${st === nextSuggested ? 'selected' : ''}>${st.replace(/_/g, ' ')}</option>`).join('')}
        </select>
      </div>
      ${isTerminalCur ? (isSupOmni ? `<div>
        <label class="text-xs font-bold block mb-1 text-amber-700 dark:text-amber-300">Alasan Membuka / Mengubah Status ${S().esc(normCurStatus)} *</label>
        <textarea id="updOmAlasan" rows="2" class="ons-textarea w-full text-xs" placeholder="Wajib diisi jika status diubah dari ${S().esc(normCurStatus)} (audit Pemilik/APJ)..."></textarea>
      </div>` : `<div class="p-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">Status pesanan sudah final (<b>${S().esc(normCurStatus)}</b>). Hanya Pemilik atau APJ yang berwenang membuka kembali pesanan ini.</div>`) : ''}
      <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
        <input id="updOmSendWa" type="checkbox" checked class="w-4 h-4"/> Antrikan Notifikasi Update Status ke WhatsApp Pelanggan
      </label>
      <div class="flex justify-end gap-2 pt-2">
        <button onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Batal</button>
        <button onclick="ONSViewsOmniCrm.submitUpdateOmni('${S().escJs(ord.id_order)}')" ${isTerminalCur && !isSupOmni ? 'disabled' : ''} class="ons-btn ons-btn-emerald text-xs ${isTerminalCur && !isSupOmni ? 'opacity-50 cursor-not-allowed' : ''}">Simpan Status</button>
      </div>
    </div>`, '500px');
  }

  function submitUpdateOmni(idOrder) {
    if (_isPreviewReadOnlyOmni()) return Promise.resolve(false);
    return withOmniLock('submitUpdateOmni:' + idOrder, async () => {
      _setOmniBtnsBusy('submitUpdateOmni', true);
      try {
        const ord = (S().AppState.omnichannelOrders || []).find((x) => x.id_order === idOrder);
        const curSt = _normalizeOmniStatus((ord && ord.status_order) || ((document.getElementById('updOmStatus') || {}).getAttribute && document.getElementById('updOmStatus').getAttribute('data-cur-status')) || '');
        const stBaru = (document.getElementById('updOmStatus') || {}).value || '';
        const normNext = _normalizeOmniStatus(stBaru);
        const alasanEl = document.getElementById('updOmAlasan');
        const alasan = String((alasanEl && alasanEl.value) || '').trim();
        const isReopeningTerminal = (curSt === 'SELESAI' || curSt === 'BATAL') && normNext !== curSt;
        if (isReopeningTerminal) {
          const curRoleOmni = (S() && typeof S().getRole === 'function')
            ? S().getRole()
            : String(((S() && S().AppState && S().AppState.user) || {}).role || '');
          if (curRoleOmni !== 'Pemilik' && curRoleOmni !== 'APJ') {
            global.toast('Akses ditolak: hanya Pemilik/APJ yang dapat mengubah status pesanan ' + curSt + '.', 'err');
            return;
          }
          if (!alasan) {
            global.toast('Alasan wajib diisi untuk mengubah status pesanan yang sudah ' + curSt + '.', 'err');
            if (alasanEl && typeof alasanEl.focus === 'function') alasanEl.focus();
            return;
          }
        }
        if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction('Konfirmasi: Perbarui status pesanan menjadi "' + stBaru + '"?'))) return;
        const payload = {
          id_order: idOrder,
          status_order: document.getElementById('updOmStatus')?.value || stBaru,
          kirim_wa: Boolean(document.getElementById('updOmSendWa')?.checked)
        };
        if (alasan) payload.alasan = alasan;
        const res = await API().callApi('omni.updateStatus', payload, { isWrite: true });
        const arr = S().AppState.omnichannelOrders || [];
        const idx = arr.findIndex((x) => x.id_order === idOrder);
        if (idx >= 0 && res && res.item) arr[idx] = res.item;
        S().closeModal();
        global.toast('Status pesanan diperbarui.', 'ok');
        if (typeof global.syncAfterWrite === 'function') {
          await global.syncAfterWrite();
        } else if (typeof global.renderActiveView === 'function') {
          global.renderActiveView();
        }
      } catch (e) { global.toast(e.message, 'err'); }
      finally { _setOmniBtnsBusy('submitUpdateOmni', false); }
    });
  }

  function copyKatalogLink() {
    const url = new URL('./index.html?katalog=1', global.location.href).href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    global.toast('Link Etalase Publik disalin: ' + url, 'ok');
  }

  function renderOmnichannelView() {
    const canAccessOmni = S().canAccessView ? S().canAccessView('omnichannel') : true;
    if (!canAccessOmni) {
      return `<div class="ons-card p-6 text-center text-sm">Akses Modul Order Online &amp; Delivery Hub dibatasi. Minta Pemilik mengaktifkan izin <code>omnichannel</code> pada peran Anda.</div>`;
    }
    const st = S().AppState;
    if (!(st.omnichannelOrders || []).length && !renderOmnichannelView._autoFetched && !st._isLocalBackupPreview) {
      renderOmnichannelView._autoFetched = true;
      setTimeout(() => refreshOmniOrders(true), 20);
    }
    omniFilterStatus = (st.subTabs && st.subTabs.omnichannel) || omniFilterStatus || 'SEMUA';
    if (omniFilterStatus !== 'SEMUA') omniFilterStatus = _normalizeOmniStatus(omniFilterStatus);
    const orders = st.omnichannelOrders || [];
    const cntBaru = orders.filter((x) => _normalizeOmniStatus(x && x.status_order) === 'BARU').length;
    const cntRacik = orders.filter((x) => _normalizeOmniStatus(x && x.status_order) === 'DIRACIK_APJ').length;
    const cntSiap = orders.filter((x) => {
      const ns = _normalizeOmniStatus(x && x.status_order);
      return ns === 'SIAP_DIAMBIL' || ns === 'SIAP_KIRIM' || ns === 'DIKIRIM_KURIR';
    }).length;
    const cntSelesai = orders.filter((x) => _normalizeOmniStatus(x && x.status_order) === 'SELESAI').length;

    const filtered = orders.filter((o) => {
      const normStat = _normalizeOmniStatus(o && o.status_order);
      const okStat = omniFilterStatus === 'SEMUA' || normStat === omniFilterStatus;
      const q = omniSearchQ.toLowerCase();
      const okQ = !q || [o.no_order, o.nama_pelanggan, o.no_wa, o.channel].some((v) => String(v || '').toLowerCase().includes(q));
      return okStat && okQ;
    });

    return `<div class="space-y-5 ons-view-enter">
      <!-- SUBHERO BANNER: OMNICHANNEL / ORDER ONLINE -->
      <div class="ons-subhero-banner is-crm mb-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3.5">
            <div class="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-sm">
              <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            </div>
            <div>
              <h1 class="text-lg sm:text-xl font-extrabold tracking-tight" style="color:var(--ons-text-main)">Pesanan Masuk Online &amp; WhatsApp (Ambil di Apotek)</h1>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <a href="./index.html?katalog=1" target="_blank" rel="noopener noreferrer" class="ons-btn ons-btn-ghost text-xs">Etalase Publik (?katalog=1)</a>
            <button onclick="ONSViewsOmniCrm.copyKatalogLink()" class="ons-btn ons-btn-ghost text-xs">Salin Link Order</button>
            <button onclick="ONSViewsOmniCrm.openNewOmniOrderModal()" class="ons-btn ons-btn-primary text-xs">+ Catat Pesanan Masuk</button>
          </div>
        </div>
      </div>

      <div class="ons-cockpit-strip mb-4">
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Pesanan Baru Masuk</span>
            <span class="ons-cockpit-badge text-blue-600 bg-blue-500/10 font-mono-num">${cntBaru}</span>
          </div>
          <div class="ons-cockpit-val text-blue-600">${cntBaru} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Order</span></div>
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Sedang Disiapkan APJ</span>
            <span class="ons-cockpit-badge text-amber-600 bg-amber-500/10 font-mono-num">${cntRacik}</span>
          </div>
          <div class="ons-cockpit-val text-amber-600">${cntRacik} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Order</span></div>
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Siap Diambil di Apotek</span>
            <span class="ons-cockpit-badge text-blue-600 bg-blue-500/10 font-mono-num">${cntSiap}</span>
          </div>
          <div class="ons-cockpit-val text-blue-600">${cntSiap} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Order</span></div>
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Selesai &amp; Lunas POS</span>
            <span class="ons-cockpit-badge text-emerald-600 bg-emerald-500/10 font-mono-num">${cntSelesai}</span>
          </div>
          <div class="ons-cockpit-val text-emerald-600">${cntSelesai} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Order</span></div>
        </div>
      </div>

      <div class="ons-card p-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="ons-dash-tab-nav" role="tablist" aria-label="Filter Status Pesanan">
            <div class="ons-dash-tab-nav-inner flex flex-wrap items-center gap-1.5">
              ${['SEMUA', 'BARU', 'DIRACIK_APJ', 'SIAP_DIAMBIL', 'SIAP_KIRIM', 'DIKIRIM_KURIR', 'SELESAI', 'BATAL'].map((st) =>
                `<button type="button" role="tab" aria-selected="${omniFilterStatus === st ? 'true' : 'false'}" onclick="ONSViewsOmniCrm.setOmniFilter('${st}')" class="ons-dash-tab-btn ${omniFilterStatus === st ? 'is-active' : ''}">${st.replace(/_/g, ' ')}</button>`
              ).join('')}
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <input id="omniSearchInput" class="ons-input w-full sm:w-56 text-xs" value="${S().esc(omniSearchQ)}" oninput="ONSViewsOmniCrm.setOmniSearch(this.value)" placeholder="Cari no order / pasien / WA..."/>
            <button onclick="ONSViewsOmniCrm.refreshOmniOrders()" class="ons-btn ons-btn-ghost text-xs shrink-0">Refresh</button>
          </div>
        </div>

        <div class="space-y-2.5">
          ${filtered.length === 0 ? `<div class="text-center py-8 text-xs" style="color:var(--ons-text-soft)">Belum ada pesanan masuk pada filter ini.</div>` : filtered.map((o) => {
            const items = parseItemsJson(o.items_json);
            const normOrderStatus = _normalizeOmniStatus(o && o.status_order);
            const flow = OMNI_STATUS_FLOW[normOrderStatus] || OMNI_STATUS_FLOW.BARU;
            const grandEst = Number(o.total_estimasi || 0);
            const metodeHtml = !_isPickupKurir(o.kurir)
              ? `<b>Kirim Kurir (${S().esc(o.kurir)})</b>${o.alamat_kirim ? ` &bull; ${S().esc(o.alamat_kirim)}` : ''}`
              : '<b>Ambil Langsung di Apotek (Pick Up)</b>';
            const storeProfileOmni = (typeof S().getStoreProfile === 'function' ? S().getStoreProfile() : {}) || {};
            const apotekNameOmni = storeProfileOmni.nama_usaha || 'Apotek ONS Farma';
            const waOrderMsg = _isPickupKurir(o.kurir)
              ? ('Halo Kak ' + (o.nama_pelanggan || '') + ', pesanan ' + (o.no_order || '') + ' di ' + apotekNameOmni + ' siap diambil di apotek.')
              : ('Halo Kak ' + (o.nama_pelanggan || '') + ', pesanan ' + (o.no_order || '') + ' di ' + apotekNameOmni + ' sedang disiapkan untuk pengiriman (' + (o.kurir || 'Kurir') + ').');
            return `<div class="p-3.5 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div class="space-y-1 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-mono-num font-extrabold text-xs">${S().esc(o.no_order)}</span>
                  <span class="badge-bpom ${flow.badge}">${S().esc((flow.label || normOrderStatus || '').replace(/_/g, ' '))}</span>
                  <span class="text-xs font-semibold px-2 py-0.5 rounded bg-slate-500/10">${S().esc(o.channel || 'WhatsApp')}</span>
                  <span class="text-xs" style="color:var(--ons-text-soft)">${S().formatTgl(o.tanggal, true)}</span>
                </div>
                <div class="text-sm font-bold">${S().esc(o.nama_pelanggan)} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">&bull; ${S().esc(o.no_wa)}</span></div>
                <div class="text-xs" style="color:var(--ons-text-soft)">Metode: ${metodeHtml}</div>
                <div class="text-xs">
                  Item: ${items.map((it) => `${S().esc(it.nama || it.id_obat)} x${S().esc(it.qty)}`).join(', ') || 'Lihat catatan resep'}
                  ${o.no_invoice_pos ? ` &bull; Nota POS: <span class="font-mono-num text-emerald-600 font-bold">${S().esc(o.no_invoice_pos)}</span>` : ''}
                </div>
              </div>
              <div class="flex flex-wrap lg:flex-col items-end justify-between gap-2 shrink-0">
                <div class="text-right">
                  <div class="text-xs" style="color:var(--ons-text-soft)">Total Tagihan</div>
                  <div class="text-base font-extrabold text-emerald-600">${S().rp(grandEst)}</div>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <a href="${S().esc(waHref(o.no_wa, waOrderMsg))}" target="_blank" rel="noopener" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5">Chat WA</a>
                  ${normOrderStatus !== 'SELESAI' && normOrderStatus !== 'BATAL' ? `
                    <button onclick="ONSViewsOmniCrm.openUpdateOmniModal('${S().escJs(o.id_order)}')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5">Update Status</button>
                    <button onclick="ONSViewsOmniCrm.loadOmniOrderToPos('${S().escJs(o.id_order)}')" class="ons-btn ons-btn-primary text-xs py-1 px-3">Muat ke POS</button>
                  ` : ''}
                </div>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>`;
  }

  let _crmLastLoadedTs = 0;
  global._resetCrmCooldown = () => {
    _crmLastLoadedTs = 0;
    renderCrmWaView._autoFetched = false;
    renderOmnichannelView._autoFetched = false;
  };
  async function loadCrmAndQueue(forceManual) {
    const stBefore = S() && S().AppState;
    if (stBefore && stBefore._isLocalBackupPreview) {
      if (forceManual && global.toast) {
        global.toast('Mode pratinjau backup lokal aktif. Keluar dari pratinjau untuk menyegarkan data CRM live.', 'info');
      }
      return;
    }
    if (!forceManual && _crmLastLoadedTs && (Date.now() - _crmLastLoadedTs) < 45000) return;
    const reqCab = String((stBefore && stBefore.cabangId) || '');
    const call = (API() && (API().callBatched || API().callApi)).bind(API());
    try {
      const [cRes, qRes] = await Promise.all([
        call('crm.list', {}),
        call('notif.list', {})
      ]);
      const stAfter = S() && S().AppState;
      if (!stAfter || stAfter._isLocalBackupPreview || String(stAfter.cabangId || '') !== reqCab) {
        renderCrmWaView._autoFetched = false;
        return;
      }
      _crmLastLoadedTs = Date.now();
      stAfter.crmKontak = cRes.items || [];
      stAfter.antrianNotif = qRes.items || [];
      if (stAfter.activeView === 'crm-wa' && typeof global.renderActiveView === 'function') {
        let savedBlastSnap = null;
        if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
          const blastElBefore = document.getElementById('blastPesanTxt');
          if (blastElBefore) {
            const curVal = String(blastElBefore.value || '');
            const defaultVal = String(blastElBefore.defaultValue || '');
            const isFocused = Boolean(document.activeElement && document.activeElement === blastElBefore);
            if (isFocused || curVal !== defaultVal) {
              savedBlastSnap = {
                value: curVal,
                isFocused,
                selectionStart: typeof blastElBefore.selectionStart === 'number' ? blastElBefore.selectionStart : null,
                selectionEnd: typeof blastElBefore.selectionEnd === 'number' ? blastElBefore.selectionEnd : null,
                selectionDirection: blastElBefore.selectionDirection || undefined,
                scrollTop: typeof blastElBefore.scrollTop === 'number' ? blastElBefore.scrollTop : 0,
                scrollLeft: typeof blastElBefore.scrollLeft === 'number' ? blastElBefore.scrollLeft : 0
              };
            }
          }
        }
        global.renderActiveView();
        if (savedBlastSnap && typeof document !== 'undefined' && typeof document.getElementById === 'function') {
          const blastElAfter = document.getElementById('blastPesanTxt');
          if (blastElAfter) {
            blastElAfter.value = savedBlastSnap.value;
            if (typeof blastElAfter.scrollTop === 'number') blastElAfter.scrollTop = savedBlastSnap.scrollTop;
            if (typeof blastElAfter.scrollLeft === 'number') blastElAfter.scrollLeft = savedBlastSnap.scrollLeft;
            if (savedBlastSnap.isFocused && typeof blastElAfter.focus === 'function') {
              try { blastElAfter.focus(); } catch (_) {}
            }
            if (savedBlastSnap.selectionStart !== null && savedBlastSnap.selectionEnd !== null && typeof blastElAfter.setSelectionRange === 'function') {
              try {
                if (savedBlastSnap.selectionDirection) {
                  blastElAfter.setSelectionRange(savedBlastSnap.selectionStart, savedBlastSnap.selectionEnd, savedBlastSnap.selectionDirection);
                } else {
                  blastElAfter.setSelectionRange(savedBlastSnap.selectionStart, savedBlastSnap.selectionEnd);
                }
              } catch (_) {}
            }
            if (global.ONSViewsOmniCrm && typeof global.ONSViewsOmniCrm.refreshBlastManualList === 'function') {
              global.ONSViewsOmniCrm.refreshBlastManualList();
            }
          }
        }
      }
    } catch (e) {
      renderCrmWaView._autoFetched = false;
      const stErr = S() && S().AppState;
      if (stErr && (stErr._isLocalBackupPreview || String(stErr.cabangId || '') !== reqCab)) return;
      if (forceManual && typeof global.toast === 'function') {
        global.toast('Gagal menyegarkan data CRM & antrean: ' + ((e && e.message) || 'Kesalahan jaringan'), 'err');
      }
    }
  }

  function syncCrmNow() {
    if (_isPreviewReadOnlyOmni()) return Promise.resolve(false);
    return withOmniLock('syncCrmNow', async () => {
      _setOmniBtnsBusy('syncCrmNow', true);
      try {
        const res = await API().callApi('crm.sync', {}, { isWrite: true });
        await loadCrmAndQueue(true);
        global.toast(`Sinkronisasi selesai: ${res.synced || 0} kontak baru (total ${res.total || 0}).`, 'ok');
      } catch (e) { global.toast(e.message, 'err'); }
      finally { _setOmniBtnsBusy('syncCrmNow', false); }
    });
  }

  function openAddCrmModal() {
    S().openModal(`<div class="p-6 space-y-4 text-sm">
      <div class="flex justify-between items-center">
        <h3 class="font-bold text-base">Tambah Kontak CRM Pasien</h3>
        <button type="button" aria-label="Tutup modal" onclick="ONSStore.closeModal()" class="text-xl">&times;</button>
      </div>
      <div><label class="text-xs font-bold block mb-1">Nama Lengkap *</label><input id="crmAddNama" class="ons-input"/></div>
      <div><label class="text-xs font-bold block mb-1">Nomor WA (08xx / 628xx) *</label><input id="crmAddWa" class="ons-input font-mono-num" placeholder="081234567890"/></div>
      ${_renderAllBranchPickHtml('crmAddCabang', 'Cabang Kontak CRM *')}
      <div><label class="text-xs font-bold block mb-1">Segmen</label><select id="crmAddSeg" class="ons-select w-full"><option value="UMUM">UMUM</option><option value="TERAPI_RUTIN">TERAPI_RUTIN</option><option value="ONLINE">ONLINE</option></select></div>
      <div><label class="text-xs font-bold block mb-1">Catatan Medis / Alergi</label><input id="crmAddCat" class="ons-input"/></div>
      <div class="flex justify-end gap-2 pt-2">
        <button onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Batal</button>
        <button onclick="ONSViewsOmniCrm.submitAddCrm()" class="ons-btn ons-btn-primary text-xs">Simpan Kontak</button>
      </div>
    </div>`, '480px');
  }

  function submitAddCrm() {
    if (_isPreviewReadOnlyOmni()) return Promise.resolve(false);
    const targetBranch = _resolveOmniCrmTargetBranch('crmAddCabang');
    if (!targetBranch) {
      global.toast('Mode Semua Cabang (ALL): pilih cabang spesifik terlebih dahulu sebelum menambah kontak CRM.', 'warning');
      return Promise.resolve(false);
    }
    const nama = ((document.getElementById('crmAddNama') || {}).value || '').trim();
    const waRaw = ((document.getElementById('crmAddWa') || {}).value || '').trim();
    if (!nama || !waRaw) {
      global.toast('Nama & nomor WA wajib diisi.', 'warning');
      return Promise.resolve(false);
    }
    const waDigits = waRaw.replace(/[^0-9]/g, '');
    if (waDigits.length < 8 || waDigits.length > 16) {
      global.toast('Nomor WhatsApp tidak valid (harus berisi 8–16 digit angka).', 'err');
      return Promise.resolve(false);
    }
    return withOmniLock('submitAddCrm', async () => {
      _setOmniBtnsBusy('submitAddCrm', true);
      try {
        if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction('Konfirmasi: Daftarkan kontak CRM baru "' + nama + '"?'))) return false;
        await API().callApi('crm.save', {
          cabang_id: targetBranch,
          nama,
          no_wa: waRaw,
          segmen: document.getElementById('crmAddSeg')?.value || '',
          catatan_medis: document.getElementById('crmAddCat')?.value || ''
        }, { isWrite: true });
        S().closeModal();
        global.toast('Kontak CRM disimpan & dinormalisasi (62/08).', 'ok');
        await loadCrmAndQueue(true);
      } catch (e) { global.toast(e.message, 'err'); }
      finally { _setOmniBtnsBusy('submitAddCrm', false); }
    });
  }

  function toggleOptOut(idKontak) {
    if (_isPreviewReadOnlyOmni()) return Promise.resolve(false);
    return withOmniLock('toggleOptOut:' + idKontak, async () => {
      const btnKey = "toggleOptOut('" + S().escJs(idKontak) + "'";
      _setOmniBtnsBusy(btnKey, true);
      try {
        await API().callApi('crm.toggleOptOut', { id_kontak: idKontak }, { isWrite: true });
        await loadCrmAndQueue(true);
      } catch (e) { global.toast(e.message, 'err'); }
      finally { _setOmniBtnsBusy(btnKey, false); }
    });
  }

  function sendBlastNow(opts) {
    if (_isPreviewReadOnlyOmni()) return Promise.resolve(false);
    return withOmniLock('sendBlastNow', async () => {
      const isContinuation = Boolean(opts && typeof opts === 'object' && opts.continueBatch);
      const reqAfterId = isContinuation ? String(opts.after_id || '').trim() : '';
      const reqOffset = (isContinuation && !reqAfterId) ? Math.max(0, Math.floor(Number(opts.offset || 0))) : 0;
      const queuedSoFar = isContinuation ? Math.max(0, Number(opts.queued_total || (_blastContinuationState && _blastContinuationState.queued_total) || reqOffset || 0)) : 0;
      const pesan = isContinuation ? String(opts.pesan || '').trim() : (document.getElementById('blastPesanTxt')?.value || '').trim();
      const seg = isContinuation ? (opts.segmen || 'SEMUA') : (document.getElementById('blastSegmen')?.value || 'SEMUA');
      if (!pesan) { global.toast('Tulis isi pesan broadcast terlebih dahulu.', 'warning'); return; }
      const allContacts = (S().AppState && Array.isArray(S().AppState.crmKontak)) ? S().AppState.crmKontak : [];
      const matchingTargets = allContacts.filter((c) => _matchCrmSegmenClient(c && c.segmen, seg) && c.status_aktif !== 'OPT_OUT');
      const targetCount = matchingTargets.length;
      const batchWarnHtml = targetCount > 100
        ? `<br/><span style="color:#d97706;font-weight:700">Peringatan Batas Batch: Terdapat ${targetCount} kontak aktif, namun sistem memproses maks. 100 pesan per batch (sisa ${targetCount - 100} penerima memerlukan siaran batch berikutnya).</span>`
        : '';
      const batchWarnPlain = targetCount > 100
        ? `\nPeringatan: Terdapat ${targetCount} kontak aktif, namun batas 100 pesan per batch akan memproses 100 penerima pertama (sisa ${targetCount - 100} butuh batch lanjutan).`
        : '';
      if (isContinuation) {
        const contDetailHtml = reqAfterId
          ? `setelah ID <code>${S().esc(reqAfterId)}</code>${queuedSoFar > 0 ? `, mulai penerima ke-${queuedSoFar + 1}` : ''}`
          : `mulai penerima ke-${reqOffset + 1}`;
        const contDetailPlain = reqAfterId
          ? `setelah ID ${reqAfterId}${queuedSoFar > 0 ? `, mulai penerima ke-${queuedSoFar + 1}` : ''}`
          : `mulai penerima ke-${reqOffset + 1}`;
        if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction({ tone: 'warning', title: 'Lanjutkan Batch Broadcast WhatsApp', message: 'Kirim batch lanjutan ke segmen <b>' + S().esc(seg) + '</b> (' + contDetailHtml + ')?', plainText: 'Lanjutkan Broadcast WhatsApp segmen "' + seg + '" (' + contDetailPlain + ')?', confirmText: 'Ya, Lanjutkan Batch' }))) return;
      } else {
        if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction({ tone: 'warning', title: 'Konfirmasi Broadcast WhatsApp', message: 'Kirim pesan siaran massal ke seluruh kontak segmen <b>' + S().esc(seg) + '</b>?' + batchWarnHtml, plainText: 'Konfirmasi Broadcast WhatsApp:\nKirim pesan siaran massal ke seluruh kontak segmen "' + seg + '"?' + batchWarnPlain, confirmText: 'Ya, Antrikan Broadcast' }))) return;
      }
      _setOmniBtnsBusy('sendBlastNow', true);
      _setOmniBtnsBusy('sendBlastNextBatch', true);
      try {
        const blastPayload = { segmen: seg, pesan };
        if (reqAfterId) blastPayload.after_id = reqAfterId;
        else if (reqOffset > 0) blastPayload.offset = reqOffset;
        const res = await API().callApi('crm.blastWa', blastPayload, { isWrite: true });
        crmTab = 'antrean';
        if (S().AppState && S().AppState.subTabs) S().AppState.subTabs['crm-wa'] = 'antrean';
        if (S().AppState) S().AppState.activeSubTab = 'antrean';
        const remTrunc = Math.max(0, Number((res && res.truncated_remaining) || 0));
        const queuedCnt = Math.max(0, Number((res && res.queued) || 0));
        const cap = Math.max(1, Number((res && res.queue_cap) || 100));
        if (remTrunc > 0) {
          const nextAfterId = String((res && (res.next_after_id || res.last_id_kontak)) || '').trim();
          const hasNextOffset = res && res.next_offset !== undefined && res.next_offset !== null && Number.isFinite(Number(res.next_offset)) && Number(res.next_offset) > 0;
          const prevQueuedTotal = (isContinuation && _blastContinuationState) ? Number(_blastContinuationState.queued_total || 0) : 0;
          const totalQueuedNow = prevQueuedTotal + queuedCnt;
          const nextOffset = nextAfterId
            ? 0
            : (hasNextOffset ? Math.max(0, Math.floor(Number(res.next_offset))) : (reqOffset + (queuedCnt || cap)));
          _blastContinuationState = {
            segmen: seg,
            pesan: pesan,
            after_id: nextAfterId,
            next_after_id: nextAfterId,
            offset: nextOffset,
            next_offset: nextOffset,
            truncated_remaining: remTrunc,
            total_matched: Number((res && res.total_matched) || (totalQueuedNow + remTrunc)),
            queued_total: totalQueuedNow,
            blast_id: (res && res.blast_id) || ''
          };
          const resumeHint = nextAfterId
            ? `setelah ID ${nextAfterId}, klik "Lanjutkan Batch Berikutnya"`
            : `klik "Lanjutkan Batch Berikutnya" untuk offset ${nextOffset}`;
          global.toast(`Berhasil mengantrikan ${queuedCnt} pesan WhatsApp ke ANTRIAN_NOTIF (masih ada ${remTrunc} penerima tersisa, ${resumeHint}).`, 'warning');
        } else {
          _blastContinuationState = null;
          global.toast(`Berhasil mengantrikan ${queuedCnt} pesan WhatsApp ke ANTRIAN_NOTIF!`, 'ok');
        }
        await loadCrmAndQueue(true);
        if (S().AppState && S().AppState.activeView === 'crm-wa' && typeof global.renderActiveView === 'function') {
          global.renderActiveView();
        }
      } catch (e) { global.toast(e.message, 'err'); }
      finally {
        _setOmniBtnsBusy('sendBlastNow', false);
        _setOmniBtnsBusy('sendBlastNextBatch', false);
      }
    });
  }

  function sendBlastNextBatch() {
    if (_isPreviewReadOnlyOmni()) return Promise.resolve(false);
    if (!_blastContinuationState || !(_blastContinuationState.truncated_remaining > 0)) {
      global.toast('Tidak ada batch siaran lanjutan yang tertunda.', 'info');
      return Promise.resolve(false);
    }
    return sendBlastNow({
      continueBatch: true,
      segmen: _blastContinuationState.segmen,
      pesan: _blastContinuationState.pesan,
      after_id: _blastContinuationState.next_after_id || _blastContinuationState.after_id || '',
      offset: _blastContinuationState.next_offset,
      queued_total: _blastContinuationState.queued_total
    });
  }

  function dismissBlastContinuation() {
    _blastContinuationState = null;
    if (S().AppState && S().AppState.activeView === 'crm-wa' && typeof global.renderActiveView === 'function') {
      global.renderActiveView();
    }
  }

  function _renderBlastContinuationBanner() {
    if (!_blastContinuationState || !(_blastContinuationState.truncated_remaining > 0)) return '';
    const stB = _blastContinuationState;
    const cursorHtml = stB.next_after_id
      ? `cursor setelah ID: <span class="font-mono-num">${S().esc(stB.next_after_id)}</span>`
      : `offset berikutnya: <span class="font-mono-num">${stB.next_offset}</span>`;
    return `
      <div id="blastContinuationBanner" class="ons-card p-3.5 border border-amber-500/30 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3 mb-4">
        <div class="text-xs text-amber-700 dark:text-amber-300 space-y-0.5">
          <div class="font-bold">Siaran WhatsApp Terpotong Batas Batch (Segmen: ${S().esc(stB.segmen)})</div>
          <div>Sudah masuk antrean: <b class="font-mono-num">${stB.queued_total}</b> &bull; Sisa belum terantri: <b class="font-mono-num">${stB.truncated_remaining}</b> (${cursorHtml})</div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" id="btnContinueBlastBatch" onclick="ONSViewsOmniCrm.sendBlastNextBatch()" class="ons-btn ons-btn-primary text-xs font-bold py-1.5 px-3">Lanjutkan Batch Berikutnya (${stB.truncated_remaining} Sisa)</button>
          <button type="button" onclick="ONSViewsOmniCrm.dismissBlastContinuation()" class="ons-btn ons-btn-ghost text-xs py-1.5 px-2.5">Tutup</button>
        </div>
      </div>
    `;
  }

  function processQueueNow() {
    if (_isPreviewReadOnlyOmni()) return Promise.resolve(false);
    return withOmniLock('processQueueNow', async () => {
      _setOmniBtnsBusy('processQueueNow', true);
      try {
        const res = await API().callApi('notif.processQueue', {}, { isWrite: true });
        const sentCnt = Number((res && (res.terkirim !== undefined ? res.terkirim : res.sent)) || 0);
        const failCnt = Number((res && res.gagal) || 0);
        const procCnt = Number((res && res.processed) || 0);
        const cancelledOptOut = Number((res && res.cancelled_opt_out) || 0);
        const mode = String((res && res.mode) || 'LIVE').trim();
        const note = String((res && res.note) || '').trim();
        if (res && res.ok === false) {
          global.toast(res.error || res.message || 'Gagal memproses antrean notifikasi.', 'err');
        } else if (/lock\s*sibuk/i.test(note)) {
          global.toast(`Antrean belum diproses: ${note} Coba beberapa saat lagi.`, 'warning');
        } else if (mode === 'SIMULASI_NO_TOKEN') {
          const msgSim = procCnt > 0
            ? `Mode Simulasi (FONNTE_TOKEN belum diisi): ${procCnt} pesan ditunda, ${sentCnt} terkirim, ${failCnt} gagal.`
            : (note ? `Mode Simulasi (FONNTE_TOKEN belum diisi): ${note}` : 'Mode Simulasi: FONNTE_TOKEN belum diatur di Script Properties.');
          global.toast(msgSim, 'warning');
        } else if (failCnt > 0 && sentCnt === 0) {
          global.toast(`Pengiriman gagal: 0 terkirim, ${failCnt} gagal (${mode}).`, 'err');
        } else if (failCnt > 0 || (res && res.lock_save_failed)) {
          global.toast(`Batch selesai dengan catatan: ${sentCnt} terkirim, ${failCnt} gagal (${mode}).`, 'warning');
        } else if (/antrean kosong/i.test(note) || (procCnt === 0 && sentCnt === 0 && failCnt === 0 && cancelledOptOut === 0)) {
          global.toast(note || 'Tidak ada pesan menunggu di antrean notifikasi.', 'info');
        } else {
          const optInfo = cancelledOptOut > 0 ? `, ${cancelledOptOut} dibatalkan (Opt-Out)` : '';
          global.toast(`Batch selesai: ${sentCnt} terkirim, ${failCnt} gagal${optInfo} (${mode}).`, 'ok');
        }
        await loadCrmAndQueue(true);
      } catch (e) { global.toast(e.message, 'err'); }
      finally { _setOmniBtnsBusy('processQueueNow', false); }
    });
  }

  // =========================================================================
  // CRM & NOTIFIKASI WA - EXECUTIVE WORKSTATION COCKPIT REVAMP (v18.37.14)
  // 4 SUB-MENUS: kontak, blast, antrean, tele-refill
  // =========================================================================

  function _renderCrmKontakSubTab(st, contacts, activeOptIn, optOutCount, queue, pendingQ, sentQ, failedQ, normSeg, filteredContacts, filteredTargets) {
    const terapiRutinCount = contacts.filter((c) => _matchCrmSegmenClient(c && c.segmen, 'TERAPI_RUTIN')).length;
    return `
      <!-- SUBHERO BANNER: KONTAK & OPT-OUT -->
      <div class="ons-subhero-banner is-crm mb-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3.5">
            <div class="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-sm">
              <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            </div>
            <div>
              <h2 class="text-lg sm:text-xl font-extrabold" style="color:var(--ons-text-main)">Manajemen Kontak Pasien CRM &amp; Privasi WhatsApp</h2>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">Database CRM Tersinkronisasi</span>
            <button type="button" onclick="ONSViewsOmniCrm.syncCrmNow()" class="ons-btn ons-btn-primary text-xs shadow-sm flex items-center gap-1.5" title="Tarik member &amp; pembeli online">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
              <span>Sinkronkan Member &amp; Online</span>
            </button>
            <button type="button" onclick="ONSViewsOmniCrm.openAddCrmModal()" class="ons-btn ons-btn-ghost text-xs flex items-center gap-1.5">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              <span>Tambah Kontak</span>
            </button>
            <button type="button" onclick="ONSViewsOmniCrm.loadCrmAndQueue(true)" class="ons-btn ons-btn-ghost text-xs flex items-center gap-1.5" title="Segarkan Data Server">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
              <span>Segarkan</span>
            </button>
          </div>
        </div>
      </div>

      <!-- COCKPIT STRIP: 4 KPI CARDS -->
      <div class="ons-cockpit-strip mb-4">
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Total Kontak Pasien</span>
            <span class="ons-cockpit-badge font-mono-num">${contacts.length}</span>
          </div>
          <div class="ons-cockpit-val">${contacts.length} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Kontak</span></div>
          
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Pasien Opt-In (Aktif WA)</span>
            <span class="ons-cockpit-badge text-emerald-600 bg-emerald-500/10 font-mono-num">${activeOptIn.length}</span>
          </div>
          <div class="ons-cockpit-val text-emerald-600">${activeOptIn.length} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Pasien</span></div>
          
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Pasien Opt-Out</span>
            <span class="ons-cockpit-badge text-rose-600 bg-rose-500/10 font-mono-num">${optOutCount}</span>
          </div>
          <div class="ons-cockpit-val ${optOutCount > 0 ? 'text-rose-600' : ''}">${optOutCount} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Pasien</span></div>
          
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Segmen Terapi Rutin / PRB</span>
            <span class="ons-cockpit-badge text-teal-600 bg-teal-500/10 font-mono-num">${terapiRutinCount}</span>
          </div>
          <div class="ons-cockpit-val text-teal-600">${terapiRutinCount} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Pasien</span></div>
          
        </div>
      </div>

      <!-- WORKSTATION CARD: KONTAK & OPT-OUT -->
      <div class="ons-card p-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b" style="border-color:var(--ons-border)">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-xs font-bold mr-1" style="color:var(--ons-text-soft)">Filter Segmen:</span>
            ${[
              { id: 'SEMUA', label: 'Semua Kontak', count: contacts.length },
              { id: 'TERAPI_RUTIN', label: '<span class="w-2 h-2 rounded-full bg-rose-500 inline-block"></span><span>Terapi Rutin / PRB</span>', count: terapiRutinCount },
              { id: 'ONLINE', label: '<span class="w-2 h-2 rounded-full bg-sky-500 inline-block"></span><span>Resep Online / WA</span>', count: contacts.filter(c => _matchCrmSegmenClient(c && c.segmen, 'ONLINE')).length },
              { id: 'UMUM', label: '<span class="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span><span>Pelanggan Umum</span>', count: contacts.filter(c => _matchCrmSegmenClient(c && c.segmen, 'UMUM')).length }
            ].map((sg) => `
              <button type="button" onclick="ONSViewsOmniCrm.setCrmSeg('${sg.id}')" class="ons-btn ${crmFilterSeg === sg.id ? 'ons-btn-primary' : 'ons-btn-ghost'} text-xs py-1.5 px-3 flex items-center gap-1.5">
                ${sg.label}
                <span class="px-1.5 py-0.5 rounded-full text-xs ${crmFilterSeg === sg.id ? 'bg-white/20' : 'bg-slate-500/10'} font-mono-num">${sg.count}</span>
              </button>
            `).join('')}
          </div>
          <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <input id="crmSearchInput" class="ons-input w-full sm:w-64 text-xs" value="${S().esc(crmSearchQ)}" oninput="ONSViewsOmniCrm.setCrmSearch(this.value)" placeholder="Cari nama pasien / nomor 08 / 62..."/>
          </div>
        </div>

        <div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
          <table class="ons-table ons-table-sticky-col">
            <thead>
              <tr>
                <th>Pasien</th>
                <th>Nomor WhatsApp</th>
                <th>Segmen Pasien</th>
                <th>Catatan Klinis / Alergi</th>
                <th>Status Privasi</th>
                <th class="text-right">Aksi Cepat</th>
              </tr>
            </thead>
            <tbody>
              ${filteredContacts.length === 0 ? `
                <tr>
                  <td colspan="6" class="text-center py-10">
                    <div class="flex flex-col items-center justify-center space-y-2">
                      <div class="w-12 h-12 rounded-full flex items-center justify-center bg-slate-500/10 text-slate-400">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="23" y1="11" x2="17" y2="11"/></svg>
                      </div>
                      <div class="text-sm font-semibold text-slate-600 dark:text-slate-300">Tidak ada kontak ditemukan</div>
                      <div class="text-xs text-slate-400 max-w-sm text-center">Klik tombol "Sinkronkan Member &amp; Online" di atas untuk memuat kontak pasien dari database.</div>
                      <button type="button" onclick="ONSViewsOmniCrm.syncCrmNow()" class="ons-btn ons-btn-primary text-xs mt-2">Sinkronkan Sekarang</button>
                    </div>
                  </td>
                </tr>
              ` : filteredContacts.map((c) => {
                const isOptOut = c.status_aktif === 'OPT_OUT';
                const storeProf = (typeof S().getStoreProfile === 'function' ? S().getStoreProfile() : {}) || {};
                const namaUsaha = storeProf.nama_usaha || 'Apotek ONS Farma';
                const chatGreeting = 'Halo Kak ' + c.nama + ', salam sehat dari ' + namaUsaha + '. Ada yang bisa kami bantu terkait kebutuhan obat atau konsultasi kesehatan Anda hari ini?';
                const directWaLink = waHref(c.no_wa_62 || c.no_wa_08, chatGreeting);

                return `
                  <tr>
                    <td>
                      <div class="font-bold text-xs text-slate-900 dark:text-slate-100">${S().esc(c.nama)}</div>
                      <div class="text-xs text-slate-400 font-mono-num">ID: ${S().esc(c.id_kontak || '-')}</div>
                    </td>
                    <td>
                      <div class="font-mono-num text-xs font-semibold text-slate-800 dark:text-slate-200">${S().esc(c.no_wa_08)}</div>
                      <div class="text-xs font-mono-num text-slate-400">Format Intl: ${S().esc(c.no_wa_62 || '-')}</div>
                    </td>
                    <td>
                      <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                        normSeg(c.segmen) === 'TERAPI_RUTIN' ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20' :
                        normSeg(c.segmen) === 'ONLINE' ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20' :
                        'bg-slate-500/10 text-slate-600 dark:text-slate-400'
                      }">
                        ${normSeg(c.segmen) === 'TERAPI_RUTIN'
                          ? '<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/></svg>'
                          : normSeg(c.segmen) === 'ONLINE'
                            ? '<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'
                            : '<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/></svg>'}${S().esc(normSeg(c.segmen))}
                      </span>
                    </td>
                    <td>
                      <div class="text-xs text-slate-600 dark:text-slate-400 max-w-xs truncate" title="${S().esc(c.catatan_medis || '-')}">
                        ${S().esc(c.catatan_medis || '-')}
                      </div>
                    </td>
                    <td>
                      <span class="badge-bpom ${isOptOut ? 'bpom-keras' : 'bpom-bebas'}">${isOptOut ? 'OPT-OUT' : 'AKTIF WA'}</span>
                    </td>
                    <td class="text-right">
                      <div class="flex items-center justify-end gap-1.5">
                        <a href="${S().esc(directWaLink)}" target="_blank" rel="noopener" class="ons-btn ons-btn-emerald text-xs py-1 px-2.5 flex items-center gap-1 shadow-sm" title="Buka WhatsApp Langsung">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                          <span>Chat WA</span>
                        </a>
                        <button type="button" onclick="ONSViewsOmniCrm.toggleOptOut('${S().escJs(c.id_kontak)}')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5" title="${isOptOut ? 'Aktifkan kembali agar bisa menerima broadcast' : 'Kecualikan dari broadcast massal'}">
                          ${isOptOut ? 'Aktifkan' : 'Opt-Out'}
                        </button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="flex flex-wrap items-center justify-between text-xs pt-2 border-t" style="border-color:var(--ons-border); color:var(--ons-text-soft)">
          <div>Menampilkan <b>${filteredContacts.length}</b> dari total <b>${contacts.length}</b> kontak pasien terdaftar.</div>
          <div class="flex items-center gap-3">
            <span>Opt-In: <b class="text-emerald-600">${activeOptIn.length}</b></span>
            <span>&bull;</span>
            <span>Opt-Out: <b class="text-rose-600">${optOutCount}</b></span>
          </div>
        </div>
      </div>
    `;
  }

  function _renderCrmBlastSubTab(st, contacts, activeOptIn, optOutCount, queue, pendingQ, sentQ, failedQ, normSeg, filteredContacts, filteredTargets) {
    const storeProf = (typeof S().getStoreProfile === 'function' ? S().getStoreProfile() : {}) || {};
    const namaUsaha = storeProf.nama_usaha || 'Apotek ONS Farma';
    const namaUsahaAttr = S().esc(S().escJs(namaUsaha));

    return `
      <!-- SUBHERO BANNER: BROADCAST WA -->
      <div class="ons-subhero-banner is-crm mb-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3.5">
            <div class="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-sm">
              <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>
            </div>
            <div>
              <h2 class="text-lg sm:text-xl font-extrabold" style="color:var(--ons-text-main)">Pusat Siaran WhatsApp Edukasi &amp; Pengingat Terapi</h2>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="ONSViewsOmniCrm.sendBlastNow()" class="ons-btn ons-btn-primary text-xs shadow-sm flex items-center gap-1.5 font-bold">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
              <span>Kirim Siaran Massal</span>
            </button>
            <button type="button" onclick="ONSViewsOmniCrm.setCrmTab('antrean')" class="ons-btn ons-btn-ghost text-xs flex items-center gap-1.5">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>
              <span>Antrean Notif (${pendingQ.length})</span>
            </button>
            <button type="button" onclick="ONSViewsOmniCrm.setCrmTab('tele-refill')" class="ons-btn ons-btn-ghost text-xs flex items-center gap-1.5">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
              <span>Pantau Tele-Refill</span>
            </button>
          </div>
        </div>
      </div>

      <!-- COCKPIT STRIP: 4 KPI CARDS -->
      ${_renderBlastContinuationBanner()}
      <div class="ons-cockpit-strip mb-4">
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Target Kontak Penerima</span>
            <span class="ons-cockpit-badge bg-emerald-500/10 text-emerald-600 font-mono-num">${filteredTargets.length}</span>
          </div>
          <div class="ons-cockpit-val text-emerald-600">${filteredTargets.length} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Pasien</span></div>
          
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Segmen Siaran Terpilih</span>
            <span class="ons-cockpit-badge text-teal-600 bg-teal-500/10">${S().esc(crmFilterSeg)}</span>
          </div>
          <div class="ons-cockpit-val text-teal-600">${S().esc(crmFilterSeg)}</div>
          
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Status Gateway Cloud</span>
            <span class="ons-cockpit-badge text-blue-600 bg-blue-500/10">Fonnte API</span>
          </div>
          <div class="ons-cockpit-val text-blue-600">Siap Kirim</div>
          
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Personalisasi Nama</span>
            <span class="ons-cockpit-badge text-teal-600 bg-teal-500/10">Aktif</span>
          </div>
          <div class="ons-cockpit-val text-teal-600 font-mono text-base">{nama}</div>
          
        </div>
      </div>

      <!-- WORKSTATION LAYOUT: 2 KOLOM FORM & PREVIEW -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <!-- KOLOM KIRI: FORMULIR BROADCAST (7 cols) -->
        <div class="lg:col-span-7 space-y-4">
          <div class="ons-card p-4 space-y-3.5">
            <div class="flex items-center justify-between pb-2 border-b" style="border-color:var(--ons-border)">
              <h3 class="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                <span>Formulir Siaran WhatsApp</span>
              </h3>
              <span class="text-xs text-emerald-600 font-semibold font-mono-num">${filteredTargets.length} Penerima Terpilih</span>
            </div>

            <div>
              <label class="text-xs font-bold block mb-1">Target Segmen Pasien *</label>
              <select id="blastSegmen" onchange="ONSViewsOmniCrm.setCrmSeg(this.value)" class="ons-select w-full text-xs font-semibold">
                <option value="SEMUA" ${crmFilterSeg === 'SEMUA' ? 'selected' : ''}>SEMUA PASIEN AKTIF (${contacts.filter(c => c.status_aktif !== 'OPT_OUT').length} Pasien)</option>
                <option value="TERAPI_RUTIN" ${crmFilterSeg === 'TERAPI_RUTIN' ? 'selected' : ''}>PASIEN TERAPI RUTIN / KRONIS (${contacts.filter(c => _matchCrmSegmenClient(c && c.segmen, 'TERAPI_RUTIN') && c.status_aktif !== 'OPT_OUT').length} Pasien)</option>
                <option value="ONLINE" ${crmFilterSeg === 'ONLINE' ? 'selected' : ''}>PELANGGAN RESEP WA / KONSULTASI (${contacts.filter(c => _matchCrmSegmenClient(c && c.segmen, 'ONLINE') && c.status_aktif !== 'OPT_OUT').length} Pasien)</option>
                <option value="UMUM" ${crmFilterSeg === 'UMUM' ? 'selected' : ''}>PELANGGAN UMUM (${contacts.filter(c => _matchCrmSegmenClient(c && c.segmen, 'UMUM') && c.status_aktif !== 'OPT_OUT').length} Pasien)</option>
              </select>
            </div>

            <div>
              <label class="text-xs font-bold block mb-1.5" style="color:var(--ons-text-soft)">Template Cepat Siaran (1-Klik Isi):</label>
              <div class="flex flex-wrap gap-1.5">
                <button type="button" onclick="ONSViewsOmniCrm.fillBlastTpl('Halo Kak {nama}, salam sehat dari ${namaUsahaAttr}! Apotek mengingatkan jadwal kontrol dan tebus ulang obat rutin Anda agar kondisi kesehatan tetap terjaga. Silakan balas pesan ini atau kunjungi apotek kami ya!')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5 inline-flex items-center gap-1.5">
                  <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span><span>Reminder Kontrol Rutin</span>
                </button>
                <button type="button" onclick="ONSViewsOmniCrm.fillBlastTpl('Salam sehat Kak {nama}! Apoteker ${namaUsahaAttr} siap melayani konsultasi penggunaan obat dan penyiapan resep dokter Anda secara langsung maupun via WhatsApp. Jangan ragu hubungi kami jika ada pertanyaan seputar obat.')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5 inline-flex items-center gap-1.5">
                  <span class="w-1.5 h-1.5 rounded-full bg-blue-500"></span><span>Info Konsultasi Apoteker</span>
                </button>
                <button type="button" onclick="ONSViewsOmniCrm.fillBlastTpl('Halo Kak {nama}, tips sehat hari ini dari ${namaUsahaAttr}: Pastikan meminum obat hipertensi &amp; gula darah secara teratur di jam yang sama setiap hari untuk hasil terapi optimal. Salam sehat selalu!')" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5 inline-flex items-center gap-1.5">
                  <span class="w-1.5 h-1.5 rounded-full bg-teal-500"></span><span>Edukasi Kepatuhan Obat</span>
                </button>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="text-xs font-bold">Isi Pesan WhatsApp *</label>
                <span class="text-xs text-slate-400">Gunakan tag <code>{nama}</code> untuk nama pasien</span>
              </div>
              <textarea id="blastPesanTxt" oninput="ONSViewsOmniCrm.refreshBlastManualList()" class="ons-textarea text-xs leading-relaxed" rows="6" placeholder="Tulis pesan edukasi kesehatan, pengingat minum obat, atau informasi apotek di sini..."></textarea>
            </div>

            <div class="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20 text-xs text-blue-700 dark:text-blue-300 space-y-1">
              <div class="font-bold flex items-center gap-1.5">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                <span>Arsitektur Antrean Non-Blocking (/gas-notifikasi-wa-crm)</span>
              </div>
              <div class="text-xs text-blue-600 dark:text-blue-300">
                Pesan akan dimasukkan ke tabel <code>ANTRIAN_NOTIF</code> di server dan dikirimkan oleh background job dengan jeda aman per pesan agar terhindar dari pemblokiran WhatsApp. Pasien yang telah Opt-Out otomatis dikecualikan.
              </div>
            </div>

            <div class="pt-2 border-t flex flex-wrap items-center justify-between gap-2" style="border-color:var(--ons-border)">
              ${filteredTargets.length > 100
                ? `<div class="text-xs text-amber-600 dark:text-amber-400 font-semibold">Total <b>${filteredTargets.length}</b> pasien terpilih &bull; Peringatan: batas <b>100 pesan per batch</b> (sisa <b>${filteredTargets.length - 100}</b> perlu batch berikutnya).</div>`
                : `<div class="text-xs text-slate-400">Total <b>${filteredTargets.length}</b> pasien akan menerima siaran ini.</div>`}
              <button type="button" onclick="ONSViewsOmniCrm.sendBlastNow()" class="ons-btn ons-btn-primary text-xs font-bold py-2 px-4 shadow-sm flex items-center gap-2">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                <span>Antrikan Siaran ke Server</span>
              </button>
            </div>
          </div>
        </div>

        <!-- KOLOM KANAN: PRATINJAU PENERIMA & DIRECT SEND (5 cols) -->
        <div class="lg:col-span-5 space-y-4">
          <div class="ons-card p-4 space-y-3">
            <div class="flex items-center justify-between pb-2 border-b" style="border-color:var(--ons-border)">
              <h3 class="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                <span>Pratinjau Penerima &amp; Kirim Manual</span>
              </h3>
              <span class="text-xs font-mono-num font-bold text-emerald-600">${filteredTargets.length}${filteredTargets.length > 40 ? ' <span class="text-xs font-normal text-slate-400">(menampilkan 40 teratas)</span>' : ''}</span>
            </div>
            <div class="text-xs text-slate-500">
              Anda juga dapat mengirimkan pesan langsung ke pasien satu per satu melalui tombol WhatsApp di bawah:
            </div>

            <div id="blastManualListWrap" class="space-y-2 max-h-[460px] overflow-y-auto pr-1">
              ${filteredTargets.length === 0 ? `
                <div class="text-center py-8 text-xs text-slate-400">Tidak ada target pasien pada filter segmen ini.</div>
              ` : filteredTargets.slice(0, 40).map((c) => {
                const defaultMsg = 'Halo Kak ' + c.nama + ', salam sehat dari ' + namaUsaha + '. ';
                return `
                  <div class="flex items-center justify-between p-2.5 rounded-lg border text-xs bg-slate-500/5 hover:bg-slate-500/10 transition-colors" style="border-color:var(--ons-border)">
                    <div class="min-w-0 pr-2">
                      <div class="font-bold truncate text-slate-800 dark:text-slate-200">${S().esc(c.nama)}</div>
                      <div class="text-xs font-mono-num text-slate-400">${S().esc(c.no_wa_08)} &bull; <span class="text-teal-600">${S().esc(normSeg(c.segmen))}</span></div>
                    </div>
                    <a data-wa-phone="${S().esc(c.no_wa_62 || c.no_wa_08)}" data-wa-name="${S().esc(c.nama)}" href="${S().esc(waHref(c.no_wa_62 || c.no_wa_08, defaultMsg))}" target="_blank" rel="noopener" class="ons-btn ons-btn-emerald text-xs py-1 px-2.5 shrink-0 flex items-center gap-1 shadow-sm">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                      <span>Kirim WA</span>
                    </a>
                  </div>
                `;
              }).join('')}
              ${filteredTargets.length > 40 ? `<div class="text-center text-xs py-2 text-slate-400">... dan ${filteredTargets.length - 40} kontak lainnya dalam antrean siaran massal.</div>` : ''}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function _renderCrmAntreanSubTab(st, contacts, activeOptIn, optOutCount, queue, pendingQ, sentQ, failedQ, normSeg, filteredContacts, filteredTargets) {
    return `
      <!-- SUBHERO BANNER: ANTREAN NOTIFIKASI -->
      <div class="ons-subhero-banner is-crm mb-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3.5">
            <div class="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-sm">
              <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>
            </div>
            <div>
              <h2 class="text-lg sm:text-xl font-extrabold" style="color:var(--ons-text-main)">Monitor Antrean Notifikasi &amp; Riwayat Pengiriman WA</h2>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="ONSViewsOmniCrm.processQueueNow()" class="ons-btn ons-btn-primary text-xs shadow-sm flex items-center gap-1.5 font-bold" title="Kirim batch antrean sekarang">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
              <span>Proses Antrean Sekarang (${pendingQ.length})</span>
            </button>
            <button type="button" onclick="ONSViewsOmniCrm.loadCrmAndQueue(true)" class="ons-btn ons-btn-ghost text-xs flex items-center gap-1.5" title="Segarkan Data Antrean">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
              <span>Segarkan Status</span>
            </button>
            <button type="button" onclick="ONSViewsOmniCrm.setCrmTab('kontak')" class="ons-btn ons-btn-ghost text-xs flex items-center gap-1.5">
              <span>Daftar Kontak</span>
            </button>
          </div>
        </div>
      </div>

      <!-- COCKPIT STRIP: 4 KPI CARDS -->
      ${_renderBlastContinuationBanner()}
      <div class="ons-cockpit-strip mb-4">
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Menunggu Pengiriman</span>
            <span class="ons-cockpit-badge ${pendingQ.length > 0 ? 'bg-amber-500/10 text-amber-600 font-bold' : ''} font-mono-num">${pendingQ.length}</span>
          </div>
          <div class="ons-cockpit-val ${pendingQ.length > 0 ? 'text-amber-600' : ''}">${pendingQ.length} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Pesan</span></div>
          
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Berhasil Terkirim</span>
            <span class="ons-cockpit-badge text-emerald-600 bg-emerald-500/10 font-mono-num">${sentQ.length}</span>
          </div>
          <div class="ons-cockpit-val text-emerald-600">${sentQ.length} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Pesan</span></div>
          
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Gagal / Butuh Retry</span>
            <span class="ons-cockpit-badge ${failedQ.length > 0 ? 'bg-rose-500/10 text-rose-600' : ''} font-mono-num">${failedQ.length}</span>
          </div>
          <div class="ons-cockpit-val ${failedQ.length > 0 ? 'text-rose-600' : ''}">${failedQ.length} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Pesan</span></div>
          
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Total Riwayat Notifikasi</span>
            <span class="ons-cockpit-badge text-blue-600 bg-blue-500/10 font-mono-num">${queue.length}</span>
          </div>
          <div class="ons-cockpit-val text-blue-600">${queue.length} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Log</span></div>
          
        </div>
      </div>

      <!-- WORKSTATION CARD: ANTREAN NOTIFIKASI -->
      <div class="ons-card p-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style="border-color:var(--ons-border)">
          <div class="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Menampilkan <b>${Math.min(queue.length, 100)}</b> log antrean notifikasi WhatsApp terbaru (Maks. 100 entri terbaru).
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="ONSViewsOmniCrm.processQueueNow()" class="ons-btn ons-btn-primary text-xs font-bold py-1.5 px-3 flex items-center gap-1.5">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
              <span>Proses Antrean (${pendingQ.length} Antri)</span>
            </button>
            <button type="button" onclick="ONSViewsOmniCrm.loadCrmAndQueue(true)" class="ons-btn ons-btn-ghost text-xs py-1.5 px-3">Segarkan</button>
          </div>
        </div>

        <div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
          <table class="ons-table ons-table-sticky-col">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Tujuan WA</th>
                <th>Nama Pasien</th>
                <th>Jenis Notifikasi</th>
                <th>Status</th>
                <th>Isi Pesan / Log</th>
                <th class="text-right">Fallback Manual</th>
              </tr>
            </thead>
            <tbody>
              ${queue.length === 0 ? `
                <tr>
                  <td colspan="7" class="text-center py-10">
                    <div class="flex flex-col items-center justify-center space-y-2">
                      <div class="w-12 h-12 rounded-full flex items-center justify-center bg-slate-500/10 text-slate-400">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>
                      </div>
                      <div class="text-sm font-semibold text-slate-600 dark:text-slate-300">Antrean Notifikasi Kosong</div>
                      <div class="text-xs text-slate-400">Semua notifikasi transaksi dan pengingat telah selesai diproses.</div>
                    </div>
                  </td>
                </tr>
              ` : queue.slice(0, 100).map((q) => {
                const stUp = String(q.status || 'ANTRI').trim().toUpperCase();
                const isSent = stUp === 'TERKIRIM' || stUp === 'SENT';
                const isFailed = stUp === 'GAGAL' || stUp === 'TUNDA_TOKEN_KOSONG' || stUp === 'FAILED' || stUp === 'ERROR';
                const isCancelled = stUp === 'BATAL_OPT_OUT' || stUp === 'DIBATALKAN' || stUp === 'BATAL' || stUp === 'CANCELLED';
                const isPending = stUp === 'ANTRI' || stUp === 'PROSES' || stUp === 'PENDING';
                const statusBadgeCls = isSent
                  ? 'bpom-bebas'
                  : (isCancelled
                    ? (stUp === 'BATAL_OPT_OUT'
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200')
                    : (isFailed ? 'bpom-keras' : 'bpom-terbatas'));
                const statusLabel = stUp === 'TUNDA_TOKEN_KOSONG'
                  ? 'TUNDA (TOKEN KOSONG)'
                  : (stUp === 'BATAL_OPT_OUT' ? 'BATAL (OPT-OUT)' : (stUp === 'DIBATALKAN' ? 'DIBATALKAN' : (stUp || 'ANTRI')));
                return `
                  <tr>
                    <td class="text-xs font-mono-num whitespace-nowrap text-slate-600 dark:text-slate-400">
                      ${S().formatTgl ? S().formatTgl(q.created_at, true) : (q.created_at || '-')}
                    </td>
                    <td class="font-mono-num text-xs font-semibold text-slate-800 dark:text-slate-200">
                      ${S().esc(q.tujuan)}
                    </td>
                    <td class="text-xs font-bold text-slate-900 dark:text-slate-100">
                      ${S().esc(q.nama_penerima || '-')}
                    </td>
                    <td>
                      <span class="text-xs font-semibold px-2 py-0.5 rounded bg-slate-500/10 text-slate-700 dark:text-slate-300 font-mono">
                        ${S().esc(q.jenis_event || 'NOTIF')}
                      </span>
                    </td>
                    <td>
                      <span class="badge-bpom ${statusBadgeCls}">${S().esc(statusLabel)}</span>
                    </td>
                    <td class="text-xs max-w-xs truncate text-slate-600 dark:text-slate-400" title="${S().esc(q.pesan || q.catatan_error || '')}">
                      ${S().esc((q.pesan || q.catatan_error || '-').slice(0, 65))}
                    </td>
                    <td class="text-right">
                      ${isCancelled
                        ? `<span class="text-xs italic text-slate-400">${stUp === 'BATAL_OPT_OUT' ? 'Opt-Out (Diblokir)' : 'Dibatalkan'}</span>`
                        : `<a href="${S().esc(waHref(q.tujuan, q.pesan))}" target="_blank" rel="noopener noreferrer" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5 inline-flex items-center gap-1" title="Buka WhatsApp jika pengiriman otomatis terkendala">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                        <span>Buka WA</span>
                      </a>`}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="flex flex-wrap items-center justify-between text-xs pt-2 border-t" style="border-color:var(--ons-border); color:var(--ons-text-soft)">
          <div>Status antrean: <b>${pendingQ.length}</b> menunggu, <b>${sentQ.length}</b> berhasil, <b>${failedQ.length}</b> gagal.</div>
          <button type="button" onclick="ONSViewsOmniCrm.loadCrmAndQueue(true)" class="hover:underline">Muat ulang data server</button>
        </div>
      </div>
    `;
  }

  const TELE_REFILL_KEY = 'ons_farma_tele_refill_patients_v2';

  function _getTeleRefillSeed() {
    const _ymd = (off) => toWitaYmdCrm_(off);
    const dMinus1 = _ymd(-1);
    const dPlus2 = _ymd(2);
    const dPlus8 = _ymd(8);

    return [
      { id: 'TRF-001', nama_pasien: 'Ny. Ratna Juwita', no_wa: '08129876543', nama_obat: 'Amlodipine 10mg', aturan_pakai: '1x1 Pagi', tgl_tebus: '2026-10-18', tgl_habis: dPlus2, status_prb: 'Hipertensi', hari_sisa: 2 },
      { id: 'TRF-002', nama_pasien: 'Tn. Hendra Gunawan', no_wa: '08134455667', nama_obat: 'Metformin 500mg & Glimepiride 2mg', aturan_pakai: '2x1 Sesudah Makan', tgl_tebus: '2026-10-16', tgl_habis: _ymd(0), status_prb: 'Diabetes Melitus', hari_sisa: 0 },
      { id: 'TRF-003', nama_pasien: 'Ibu Siti Aisyah', no_wa: '08198877665', nama_obat: 'Candesartan 8mg', aturan_pakai: '1x1 Malam', tgl_tebus: '2026-10-28', tgl_habis: dPlus8, status_prb: 'Hipertensi', hari_sisa: 8 },
      { id: 'TRF-004', nama_pasien: 'Bpk. Bambang Wijaya', no_wa: '08213344556', nama_obat: 'Atorvastatin 20mg', aturan_pakai: '1x1 Malam', tgl_tebus: '2026-10-14', tgl_habis: dMinus1, status_prb: 'Dislipidemia / Kolesterol', hari_sisa: -1 }
    ];
  }

  function toWitaYmdCrm_(off) {
    let ymd = '';
    try {
      if (typeof S === 'function' && S() && typeof S().witaYmd === 'function') {
        const cand = S().witaYmd(off);
        if (cand && /^\d{4}-\d{2}-\d{2}$/.test(String(cand))) return String(cand);
      }
    } catch (_) {}
    try {
      const parts = {};
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit'
      }).formatToParts(new Date()).forEach((p) => { parts[p.type] = p.value; });
      if (parts.year && parts.month && parts.day) ymd = `${parts.year}-${parts.month}-${parts.day}`;
    } catch (_) {}
    if (!ymd) {
      ymd = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    }
    const offsetDays = Number(off || 0);
    if (!offsetDays) return ymd;
    const [yy, mm, dd] = ymd.split('-').map(Number);
    return new Date(Date.UTC(yy, mm - 1, dd) + (offsetDays * 86400000)).toISOString().slice(0, 10);
  }

  function toLocalYmdCrm_(off) {
    return toWitaYmdCrm_(off);
  }

  function _witaYmdFromValCrm(val) {
    if (!val) return toWitaYmdCrm_(0);
    const raw = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(raw) && !raw.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(raw)) {
      return raw.slice(0, 10);
    }
    const dt = new Date(raw);
    if (isNaN(dt.getTime())) return raw.slice(0, 10);
    try {
      const parts = {};
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit'
      }).formatToParts(dt).forEach((p) => { parts[p.type] = p.value; });
      if (parts.year && parts.month && parts.day) return `${parts.year}-${parts.month}-${parts.day}`;
    } catch (_) {}
    const w = new Date(dt.getTime() + 8 * 3600000);
    return `${w.getUTCFullYear()}-${String(w.getUTCMonth() + 1).padStart(2, '0')}-${String(w.getUTCDate()).padStart(2, '0')}`;
  }

  function _parseWitaDateMsCrm(raw) {
    const ymd = raw ? _witaYmdFromValCrm(raw) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return NaN;
    const [yy, mm, dd] = ymd.split('-').map(Number);
    const check = new Date(Date.UTC(yy, mm - 1, dd));
    if (check.getUTCFullYear() !== yy || (check.getUTCMonth() + 1) !== mm || check.getUTCDate() !== dd) return NaN;
    return Date.parse(ymd + 'T00:00:00+08:00');
  }

  function _isDemoCleanResetActiveCrm_(st) {
    if (st && st._factoryResetClean === true) return true;
    try {
      if (global.ONSDemoEngine && typeof global.ONSDemoEngine.getDb === 'function') {
        const db = global.ONSDemoEngine.getDb();
        if (db && db._factory_reset_clean === true) return true;
      }
      if (global.ONS_DEMO_ENGINE && typeof global.ONS_DEMO_ENGINE._getRawDb === 'function') {
        const dbLegacy = global.ONS_DEMO_ENGINE._getRawDb();
        if (dbLegacy && dbLegacy._factory_reset_clean === true) return true;
      }
    } catch (_) {}
    return false;
  }

  const _teleRefillLastSyncByBranch = Object.create(null);

  function _getTeleRefillRawBranchId() {
    const br = String((S() && S().AppState && S().AppState.cabangId) || '').trim();
    const def = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    return br || def;
  }

  function _isTeleRefillAllMode() {
    return _getTeleRefillRawBranchId().toUpperCase() === 'ALL';
  }

  function _getTeleRefillBranchId() {
    const raw = _getTeleRefillRawBranchId();
    const def = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    if (!raw || raw.toUpperCase() === 'ALL') return def;
    return raw;
  }

  function _getTeleRefillStorageKey() {
    return TELE_REFILL_KEY + '__' + _getTeleRefillBranchId();
  }

  function _readTeleRefillKey(k) {
    const st = S() && S().AppState;
    if (st && st._isLocalBackupPreview && st._previewBackupStorage && typeof st._previewBackupStorage === 'object') {
      const map = st._previewBackupStorage;
      return (Object.prototype.hasOwnProperty.call(map, k) && map[k] !== null && map[k] !== undefined)
        ? String(map[k])
        : null;
    }
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null;
    } catch (_) {
      return null;
    }
  }

  function _collectTeleRefillAllModeUnion() {
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const keys = [];
    const addKey = (k) => {
      if (k && keys.indexOf(k) === -1) keys.push(k);
    };
    const st = S() && S().AppState;
    const isPreviewStorage = Boolean(st && st._isLocalBackupPreview && st._previewBackupStorage && typeof st._previewBackupStorage === 'object');
    try {
      if (isPreviewStorage) {
        Object.keys(st._previewBackupStorage).forEach((lk) => {
          if (lk && lk.indexOf(TELE_REFILL_KEY + '__') === 0) addKey(lk);
        });
        const brList = (st && Array.isArray(st.branchesList) && st.branchesList.length) ? st.branchesList : [defBr, 'ONS-02'];
        brList.forEach((b) => { if (b) addKey(TELE_REFILL_KEY + '__' + String(b).trim()); });
        if (_readTeleRefillKey(TELE_REFILL_KEY + '__' + defBr) === null && _readTeleRefillKey(TELE_REFILL_KEY) !== null) {
          addKey(TELE_REFILL_KEY);
        }
      } else if (typeof localStorage !== 'undefined') {
        if (typeof localStorage.length === 'number' && typeof localStorage.key === 'function') {
          for (let i = 0; i < localStorage.length; i++) {
            const lk = localStorage.key(i);
            if (lk && lk.indexOf(TELE_REFILL_KEY + '__') === 0) addKey(lk);
          }
        }
        try {
          Object.keys(localStorage).forEach((lk) => {
            if (lk && lk.indexOf(TELE_REFILL_KEY + '__') === 0) addKey(lk);
          });
        } catch (_) {}
        const brList = (st && Array.isArray(st.branchesList) && st.branchesList.length) ? st.branchesList : [defBr, 'ONS-02'];
        brList.forEach((b) => { if (b) addKey(TELE_REFILL_KEY + '__' + String(b).trim()); });
        if (localStorage.getItem(TELE_REFILL_KEY + '__' + defBr) === null && localStorage.getItem(TELE_REFILL_KEY) !== null) {
          addKey(TELE_REFILL_KEY);
        }
      }
    } catch (_) {}
    const seen = new Set();
    const union = [];
    keys.forEach((k) => {
      try {
        const raw = _readTeleRefillKey(k);
        if (!raw) return;
        const arr = JSON.parse(raw);
        if (!Array.isArray(arr)) return;
        arr.forEach((item) => {
          if (!item || typeof item !== 'object') return;
          const dedup = item.id ? ('ID:' + String(item.id)) : ('JS:' + JSON.stringify(item));
          if (!seen.has(dedup)) {
            seen.add(dedup);
            union.push(Object.assign({}, item));
          }
        });
      } catch (_) {}
    });
    return union;
  }

  function _getTeleRefillList() {
    const st = S() && S().AppState;
    const isPreview = Boolean(st && st._isLocalBackupPreview);
    const isDemo = (typeof API === 'function' && API() && typeof API().isDemoMode === 'function' && API().isDemoMode());
    const isCleanReset = _isDemoCleanResetActiveCrm_(st);
    if (_isTeleRefillAllMode()) {
      const sharedArrAll = st && st.sharedSync && Array.isArray(st.sharedSync.tele_refill) ? st.sharedSync.tele_refill : null;
      if (sharedArrAll) return sharedArrAll.map((x) => Object.assign({}, x));
      const union = _collectTeleRefillAllModeUnion();
      if (union.length || !isDemo || isCleanReset) return union;
      return _getTeleRefillSeed();
    }
    const br = _getTeleRefillBranchId();
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const branchKey = _getTeleRefillStorageKey();
    const sharedArr = st && st.sharedSync && Array.isArray(st.sharedSync.tele_refill) ? st.sharedSync.tele_refill : null;
    if (sharedArr && _teleRefillLastSyncByBranch[br] !== sharedArr) {
      _teleRefillLastSyncByBranch[br] = sharedArr;
      if (!isPreview) {
        try {
          localStorage.setItem(branchKey, JSON.stringify(sharedArr));
          if (br === defBr) localStorage.removeItem(TELE_REFILL_KEY);
        } catch (_) {}
      }
      return sharedArr.map((x) => Object.assign({}, x));
    }
    try {
      const raw = _readTeleRefillKey(branchKey);
      if (raw !== null) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
      if (br === defBr) {
        const rawLegacy = _readTeleRefillKey(TELE_REFILL_KEY);
        if (rawLegacy !== null) {
          const legArr = JSON.parse(rawLegacy);
          if (Array.isArray(legArr)) {
            if (!isPreview) {
              localStorage.setItem(branchKey, JSON.stringify(legArr));
              try { localStorage.removeItem(TELE_REFILL_KEY); } catch (_) {}
            }
            return legArr;
          }
        }
      }
    } catch (e) {
      renderCrmWaView._autoFetched = false;
    }
    if (sharedArr) return sharedArr.map((x) => Object.assign({}, x));
    if (!isDemo || isCleanReset) return [];
    const seed = _getTeleRefillSeed();
    if (!isPreview) _saveTeleRefillList(seed, true);
    return seed;
  }

  function _saveTeleRefillList(list, skipSync) {
    if (_isPreviewReadOnlyOmni(false)) {
      const prevErr = new Error(_PREVIEW_READONLY_MSG_OMNI);
      prevErr.statusCode = 403;
      prevErr.code = 403;
      prevErr.isPreviewBlocked = true;
      return Promise.reject(prevErr);
    }
    if (_isTeleRefillAllMode()) {
      return Promise.reject(new Error('Pilih cabang spesifik terlebih dahulu sebelum mengubah data Tele-Refill.'));
    }
    const cleanList = Array.isArray(list) ? list : [];
    const br = _getTeleRefillBranchId();
    const defBr = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const branchKey = _getTeleRefillStorageKey();
    try {
      localStorage.setItem(branchKey, JSON.stringify(cleanList));
      if (br === defBr) {
        try { localStorage.removeItem(TELE_REFILL_KEY); } catch (_) {}
      }
      const st = S() && S().AppState;
      if (st) {
        if (!st.sharedSync || typeof st.sharedSync !== 'object') st.sharedSync = {};
        const copy = cleanList.map((x) => Object.assign({}, x));
        st.sharedSync.tele_refill = copy;
        _teleRefillLastSyncByBranch[br] = copy;
      }
      if (!skipSync && typeof global.onsSyncSharedList === 'function') {
        return Promise.resolve(global.onsSyncSharedList('tele_refill', cleanList, 'replace'));
      }
    } catch (e) {
      renderCrmWaView._autoFetched = false;
      return Promise.reject(e);
    }
    return Promise.resolve({ ok: true });
  }

  async function _saveTeleRefillWithRollback(nextList, prevList) {
    if (_isPreviewReadOnlyOmni(false)) {
      return { ok: false, blockedPreview: true, error: _PREVIEW_READONLY_MSG_OMNI };
    }
    const br = _getTeleRefillBranchId();
    const branchKey = _getTeleRefillStorageKey();
    try {
      const res = await _saveTeleRefillList(nextList, false);
      if (res && res.ok === false) {
        throw new Error(res.error || 'Sinkronisasi Tele-Refill ke server ditolak.');
      }
      return { ok: true };
    } catch (e) {
      if (!_isPreviewReadOnlyOmni(false)) {
        const rollback = Array.isArray(prevList) ? prevList : [];
        try {
          localStorage.setItem(branchKey, JSON.stringify(rollback));
          const st = S() && S().AppState;
          if (st) {
            if (!st.sharedSync || typeof st.sharedSync !== 'object') st.sharedSync = {};
            const copy = rollback.map((x) => Object.assign({}, x));
            st.sharedSync.tele_refill = copy;
            _teleRefillLastSyncByBranch[br] = copy;
          }
        } catch (_) {}
      }
      return { ok: false, error: (e && e.message) || String(e || 'Gagal menyinkronkan ke server.') };
    }
  }

  let teleRefillSearchQ = '';
  let teleRefillFilterStatus = 'SEMUA';

  function _renderTeleRefillSubTab() {
    const isAllBranchMode = _isTeleRefillAllMode();
    const isPreviewMode = _isPreviewReadOnlyOmni(false);
    const isReadOnlyTrf = isAllBranchMode || isPreviewMode;
    const allList = _getTeleRefillList();
    const _normWaDigits = (raw) => {
      const d = String(raw || '').replace(/[^0-9]/g, '');
      if (!d) return '';
      if (d.startsWith('62')) return d;
      if (d.startsWith('0')) return '62' + d.slice(1);
      return '62' + d;
    };
    const optOutWaSet = new Set();
    (((S() && S().AppState && S().AppState.crmKontak) || [])).forEach((c) => {
      if (!c || String(c.status_aktif || '').trim().toUpperCase() !== 'OPT_OUT') return;
      const d62 = _normWaDigits(c.no_wa_62 || c.no_wa_08 || c.no_wa);
      if (d62) optOutWaSet.add(d62);
    });
    const today = toWitaYmdCrm_(0);
    const todayMs = _parseWitaDateMsCrm(today);

    // Recalculate countdown days
    const computed = allList.map((p) => {
      const rawH = String(p.tgl_habis || '').trim();
      const hMs = rawH ? _parseWitaDateMsCrm(rawH) : NaN;
      const diffDays = Number.isFinite(hMs) ? Math.round((hMs - todayMs) / 86400000) : NaN;
      let statusGroup = 'AMAN';
      if (!Number.isFinite(diffDays)) statusGroup = 'INVALID';
      else if (diffDays < 0) statusGroup = 'OVERDUE';
      else if (diffDays === 0) statusGroup = 'H0';
      else if (diffDays <= 3) statusGroup = 'H3';
      return Object.assign({}, p, { sisaHari: diffDays, statusGroup });
    });

    const urgentCount = computed.filter((p) => p.statusGroup === 'H3' || p.statusGroup === 'H0').length;
    const overdueCount = computed.filter((p) => p.statusGroup === 'OVERDUE').length;
    const safeCount = computed.filter((p) => p.statusGroup === 'AMAN').length;
    const totalCount = computed.length;
    const compliancePct = totalCount ? Math.round(((totalCount - overdueCount) / totalCount) * 100) : 100;

    const q = teleRefillSearchQ.trim().toLowerCase();
    const filtered = computed.filter((p) => {
      if (teleRefillFilterStatus !== 'SEMUA' && p.statusGroup !== teleRefillFilterStatus) return false;
      if (q) {
        const hay = `${p.nama_pasien} ${p.no_wa} ${p.nama_obat} ${p.status_prb}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const prof = (typeof S().getStoreProfile === 'function' ? S().getStoreProfile() : {}) || {};
    const usahaNama = prof.nama_usaha || 'Apotek ONS Farma';

    return `
      <!-- SUBHERO BANNER: TELE-REFILL H-3 -->
      <div class="ons-subhero-banner is-crm mb-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3.5">
            <div class="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-sm">
              <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
            </div>
            <div>
              <h2 class="text-lg sm:text-xl font-extrabold" style="color:var(--ons-text-main)">Radar Tele-Refill Pasien Kronis &amp; Pengingat Obat Rutin (H-3)</h2>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">Tele-Refill Guardian Aktif</span>
            <button type="button" onclick="ONSViewsOmniCrm.openAddTeleRefillModal()" ${isReadOnlyTrf ? 'disabled' : ''} class="ons-btn ons-btn-primary text-xs shadow-sm flex items-center gap-1.5 font-bold ${isReadOnlyTrf ? 'opacity-50 cursor-not-allowed' : ''}" title="${isPreviewMode ? 'Nonaktif saat Pratinjau Backup Lokal' : (isAllBranchMode ? 'Pilih cabang spesifik terlebih dahulu' : 'Daftarkan Pasien Terapi Rutin')}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              <span>Pasien Terapi Rutin</span>
            </button>
            <button type="button" onclick="ONSViewsOmniCrm.printTeleRefillReportA4()" class="ons-btn ons-btn-ghost text-xs flex items-center gap-1.5" title="Cetak Rekap A4">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
              <span>Cetak Rekap A4</span>
            </button>
            <button type="button" onclick="ONSViewsOmniCrm.setCrmTab('blast')" class="ons-btn ons-btn-ghost text-xs flex items-center gap-1.5">
              <span>Broadcast Pengingat</span>
            </button>
          </div>
        </div>
      </div>

      <!-- COCKPIT STRIP: 4 KPI CARDS -->
      <div class="ons-cockpit-strip mb-4">
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Total Pasien Terapi Rutin</span>
            <span class="ons-cockpit-badge text-teal-600 bg-teal-500/10 font-mono-num">${totalCount}</span>
          </div>
          <div class="ons-cockpit-val text-teal-600">${totalCount} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Pasien</span></div>
          
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Prioritas Refill (H-3 s.d H-0)</span>
            <span class="ons-cockpit-badge ${urgentCount > 0 ? 'bg-amber-500/10 text-amber-600 font-bold' : ''} font-mono-num">${urgentCount}</span>
          </div>
          <div class="ons-cockpit-val ${urgentCount > 0 ? 'text-amber-600' : ''}">${urgentCount} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Pasien</span></div>
          
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Terlewat Jadwal (Overdue)</span>
            <span class="ons-cockpit-badge ${overdueCount > 0 ? 'bg-rose-500/10 text-rose-600 font-bold' : ''} font-mono-num">${overdueCount}</span>
          </div>
          <div class="ons-cockpit-val ${overdueCount > 0 ? 'text-rose-600' : ''}">${overdueCount} <span class="text-xs font-normal" style="color:var(--ons-text-soft)">Pasien</span></div>
          
        </div>
        <div class="ons-cockpit-card">
          <div class="ons-cockpit-label">
            <span>Tingkat Kepatuhan Terapi</span>
            <span class="ons-cockpit-badge text-emerald-600 bg-emerald-500/10 font-mono-num">${compliancePct}%</span>
          </div>
          <div class="ons-cockpit-val text-emerald-600">${compliancePct}%</div>
          
        </div>
      </div>

      <!-- WORKSTATION CARD: TABEL PANTAUAN TERAPI RUTIN -->
      <div class="ons-card p-4 space-y-4">
        ${isAllBranchMode ? `<div class="p-3 rounded-xl border bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
          <b>Mode Semua Cabang (ALL), Hanya Baca:</b> Menampilkan gabungan pasien terapi rutin lintas cabang. Pilih cabang spesifik (mis. <code>ONS-01</code> / <code>ONS-02</code>) di bilah atas untuk menambah, memperbarui, atau menghapus jadwal refill.
        </div>` : (isPreviewMode ? `<div class="p-3 rounded-xl border bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
          <b>Mode Pratinjau Backup Lokal, Hanya Baca:</b> Penambahan, pembaruan jadwal (+30 hari), dan penghapusan pasien Tele-Refill dinonaktifkan.
        </div>` : '')}
        <div class="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b" style="border-color:var(--ons-border)">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-xs font-bold mr-1" style="color:var(--ons-text-soft)">Filter Countdown:</span>
            ${[
              { id: 'SEMUA', lbl: 'Semua (' + totalCount + ')', dot: 'bg-slate-400' },
              { id: 'H3', lbl: 'Segera Habis H-3 (' + computed.filter(p => p.statusGroup === 'H3').length + ')', dot: 'bg-amber-500' },
              { id: 'H0', lbl: 'Habis Hari Ini (' + computed.filter(p => p.statusGroup === 'H0').length + ')', dot: 'bg-rose-500' },
              { id: 'OVERDUE', lbl: 'Terlewat (' + overdueCount + ')', dot: 'bg-red-600' },
              { id: 'AMAN', lbl: 'Aman (' + safeCount + ')', dot: 'bg-emerald-500' },
              { id: 'INVALID', lbl: 'Jadwal Invalid (' + computed.filter(p => p.statusGroup === 'INVALID').length + ')', dot: 'bg-slate-400' }
            ].map(f => `
              <button type="button" onclick="ONSViewsOmniCrm.setTeleRefillFilter('${f.id}')" class="ons-btn ${teleRefillFilterStatus === f.id ? 'ons-btn-primary' : 'ons-btn-ghost'} text-xs py-1.5 px-3 inline-flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full ${teleRefillFilterStatus === f.id ? 'bg-white' : f.dot} shrink-0"></span>
                <span>${S().esc(f.lbl)}</span>
              </button>
            `).join('')}
          </div>
          <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <input id="teleRefillSearchInput" class="ons-input w-full sm:w-56 text-xs" value="${S().esc(teleRefillSearchQ)}" oninput="ONSViewsOmniCrm.setTeleRefillSearch(this.value)" placeholder="Cari pasien / no WA / obat..."/>
          </div>
        </div>

        <div class="ons-table-wrap overflow-x-auto rounded-xl border" style="border-color:var(--ons-border)">
          <table class="ons-table ons-table-sticky-col">
            <thead>
              <tr>
                <th>Pasien &amp; Kontak</th>
                <th>Obat Rutin Terapi</th>
                <th>Tgl Tebus Terakhir</th>
                <th>Perkiraan Habis</th>
                <th>Status Countdown</th>
                <th class="text-right">Aksi WhatsApp Pengingat Refill</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length === 0 ? `
                <tr>
                  <td colspan="6" class="text-center py-10">
                    <div class="flex flex-col items-center justify-center space-y-2">
                      <div class="w-12 h-12 rounded-full flex items-center justify-center bg-slate-500/10 text-slate-400">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
                      </div>
                      <div class="text-sm font-semibold text-slate-600 dark:text-slate-300">Tidak ada pasien terapi rutin pada filter ini</div>
                      <div class="text-xs text-slate-400">Gunakan tombol "+ Pasien Terapi Rutin" untuk mendaftarkan jadwal tebus obat pasien.</div>
                    </div>
                  </td>
                </tr>
              ` : filtered.map((p) => {
                let badgeCls = 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-700/50';
                let dotCls = 'bg-emerald-500';
                let badgeText = Number.isFinite(p.sisaHari) ? ('Aman (' + p.sisaHari + ' hari)') : 'Jadwal Invalid';
                if (p.statusGroup === 'INVALID') {
                  badgeCls = 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
                  dotCls = 'bg-slate-400';
                  badgeText = 'Jadwal Invalid';
                } else if (p.statusGroup === 'H3') {
                  badgeCls = 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-700/50 font-bold';
                  dotCls = 'bg-amber-500';
                  badgeText = 'Sisa ' + p.sisaHari + ' hari (Segera Habis)';
                } else if (p.statusGroup === 'H0') {
                  badgeCls = 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-700/50 font-extrabold';
                  dotCls = 'bg-rose-500';
                  badgeText = 'HABIS HARI INI';
                } else if (p.statusGroup === 'OVERDUE') {
                  badgeCls = 'bg-red-100 text-red-900 border-red-300 dark:bg-red-950/40 dark:text-red-300 dark:border-red-700/50 font-bold';
                  dotCls = 'bg-red-600';
                  badgeText = 'Terlewat ' + Math.abs(p.sisaHari) + ' hari';
                }

                const timingText = !Number.isFinite(p.sisaHari)
                  ? 'segera habis (mohon cek jadwal refill)'
                  : (p.sisaHari === 0 ? 'hari ini' : (p.sisaHari < 0 ? 'beberapa hari lalu' : ('dalam ' + p.sisaHari + ' hari lagi (tgl ' + p.tgl_habis + ')')));
                const reminderMsg = 'Halo Ibu/Bpk ' + p.nama_pasien + ', salam sehat dari ' + usahaNama + '. Berdasarkan pemantauan apotek kami, persediaan obat rutin Anda (' + p.nama_obat + ' - ' + p.aturan_pakai + ') diperkirakan habis ' + timingText + '. Mohon jangan lewatkan jadwal kontrol dan penyiapan obat kembali agar kondisi kesehatan tetap optimal. Kami siap membantu penyiapan obat Anda langsung di apotek. Terima kasih.';
                const waUrl = waHref(p.no_wa, reminderMsg);
                const pWaDigits = _normWaDigits(p.no_wa);
                const isOptOutTrf = Boolean(pWaDigits && optOutWaSet.has(pWaDigits));

                return `
                  <tr>
                    <td>
                      <div class="font-bold text-xs text-slate-900 dark:text-slate-100">${S().esc(p.nama_pasien)}${isOptOutTrf ? ' <span class="ml-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 text-xs font-bold">OPT-OUT</span>' : ''}</div>
                      <div class="text-xs font-mono-num text-slate-500">${S().esc(p.no_wa)} &bull; <span class="text-teal-700 dark:text-teal-300 font-semibold">${S().esc(p.status_prb || 'Rutin')}</span></div>
                    </td>
                    <td>
                      <div class="font-semibold text-xs text-slate-800 dark:text-slate-200">${S().esc(p.nama_obat)}</div>
                      <div class="text-xs text-slate-500">Signa: ${S().esc(p.aturan_pakai || 'Sesuai Anjuran')}</div>
                    </td>
                    <td class="font-mono-num text-xs whitespace-nowrap text-slate-600 dark:text-slate-400">${S().esc(p.tgl_tebus)}</td>
                    <td class="font-mono-num text-xs font-bold whitespace-nowrap text-blue-700 dark:text-blue-300">${S().esc(p.tgl_habis)}</td>
                    <td>
                      <span class="px-2.5 py-1 rounded-full text-xs border inline-flex items-center gap-1.5 ${badgeCls}"><span class="w-1.5 h-1.5 rounded-full ${dotCls} shrink-0"></span>${badgeText}</span>
                    </td>
                    <td class="text-right">
                      <div class="flex items-center justify-end gap-1.5">
                        ${isOptOutTrf
                          ? `<button type="button" disabled class="ons-btn ons-btn-ghost text-xs py-1 px-2.5 opacity-50 cursor-not-allowed inline-flex items-center gap-1" title="Pasien telah memilih Opt-Out dari pesan WhatsApp"><span>Opt-Out WA</span></button>`
                          : `<a href="${S().esc(waUrl)}" target="_blank" rel="noopener noreferrer" class="ons-btn ons-btn-emerald text-xs py-1 px-2.5 shadow-sm inline-flex items-center gap-1" title="Kirim Pesan WhatsApp Personal">
                          <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                          <span>Kirim WA H-3</span>
                        </a>`}
                        <button type="button" onclick="ONSViewsOmniCrm.renewTeleRefill('${S().escJs(p.id)}')" ${isReadOnlyTrf ? 'disabled' : ''} class="ons-btn ons-btn-ghost text-xs py-1 px-2 ${isReadOnlyTrf ? 'opacity-50 cursor-not-allowed' : ''}" title="${isPreviewMode ? 'Nonaktif saat Pratinjau Backup Lokal' : 'Catat Penebusan Baru (+30 Hari)'}">+30 Hari</button>
                        <button type="button" onclick="ONSViewsOmniCrm.deleteTeleRefill('${S().escJs(p.id)}')" ${isReadOnlyTrf ? 'disabled' : ''} aria-label="Hapus Pasien Terapi Rutin" class="ons-btn ons-btn-danger text-xs py-1 px-2 ${isReadOnlyTrf ? 'opacity-50 cursor-not-allowed' : ''}" title="${isPreviewMode ? 'Nonaktif saat Pratinjau Backup Lokal' : 'Hapus'}">&times;</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="flex flex-wrap items-center justify-between text-xs pt-2 border-t" style="border-color:var(--ons-border); color:var(--ons-text-soft)">
          <div>Menampilkan <b>${filtered.length}</b> dari total <b>${totalCount}</b> pasien terapi rutin terpantau.</div>
          <div class="flex items-center gap-3">
            <span>Prioritas Segera: <b class="text-amber-600">${urgentCount}</b></span>
            <span>&bull;</span>
            <span>Terlewat: <b class="text-rose-600">${overdueCount}</b></span>
            <span>&bull;</span>
            <span>Aman: <b class="text-emerald-600">${safeCount}</b></span>
          </div>
        </div>
      </div>
    `;
  }

  function renderCrmWaView() {
    const canAccessCrm = S().canAccessView ? S().canAccessView('crm-wa') : (S().canSeeFinancialCost ? S().canSeeFinancialCost() : false);
    if (!canAccessCrm) {
      return `<div class="ons-card p-6 text-center text-sm">Akses Pusat CRM WhatsApp &amp; Broadcast dibatasi. Minta Pemilik mengaktifkan izin <code>crm-wa</code> pada peran Anda.</div>`;
    }
    const st = S().AppState;
    const allCrmTabs = ['kontak', 'blast', 'antrean', 'tele-refill'];
    const canCrmTab = (tid) => !S().canAccessSubTab || S().canAccessSubTab('crm-wa', tid);
    const allowedCrmTabs = allCrmTabs.filter(canCrmTab);
    const firstCrmTab = allowedCrmTabs[0] || 'kontak';
    crmTab = (st.subTabs && st.subTabs['crm-wa']) || crmTab || firstCrmTab;
    if (!allCrmTabs.includes(crmTab) || (allowedCrmTabs.length && !canCrmTab(crmTab))) {
      crmTab = firstCrmTab;
      if (st.subTabs) st.subTabs['crm-wa'] = crmTab;
    }

    if (!(st.crmKontak || []).length && !renderCrmWaView._autoFetched && !st._isLocalBackupPreview) {
      renderCrmWaView._autoFetched = true;
      setTimeout(() => loadCrmAndQueue(), 20);
    }

    const contacts = st.crmKontak || [];
    const queue = st.antrianNotif || [];
    const activeOptIn = contacts.filter((c) => c.status_aktif !== 'OPT_OUT');
    const optOutCount = contacts.length - activeOptIn.length;
    const _normQSt = (q) => String((q && q.status) || 'ANTRI').trim().toUpperCase();
    const pendingQ = queue.filter((q) => ['ANTRI', 'PROSES', 'PENDING'].includes(_normQSt(q)));
    const sentQ = queue.filter((q) => ['TERKIRIM', 'SENT'].includes(_normQSt(q)));
    const failedQ = queue.filter((q) => ['GAGAL', 'TUNDA_TOKEN_KOSONG', 'FAILED', 'ERROR'].includes(_normQSt(q)));

    const normSeg = _normCrmSegPrimary;

    const filteredContacts = contacts.filter((c) => {
      const okSeg = _matchCrmSegmenClient(c && c.segmen, crmFilterSeg);
      const q = crmSearchQ.toLowerCase();
      const okQ = !q || [c.nama, c.no_wa_08, c.no_wa_62, c.catatan_medis].some((v) => String(v || '').toLowerCase().includes(q));
      return okSeg && okQ;
    });

    const filteredTargets = contacts.filter((c) => _matchCrmSegmenClient(c && c.segmen, crmFilterSeg) && c.status_aktif !== 'OPT_OUT');

    const teleList = _getTeleRefillList();
    const today = toWitaYmdCrm_(0);
    const todayMs = _parseWitaDateMsCrm(today);
    const teleUrgent = teleList.filter((p) => {
      const rawH = String(p.tgl_habis || '').trim();
      if (!rawH) return false;
      const hMs = _parseWitaDateMsCrm(rawH);
      const diff = Number.isFinite(hMs) ? Math.round((hMs - todayMs) / 86400000) : NaN;
      return Number.isFinite(diff) && diff <= 3;
    }).length;

    let subTabHtml = '';
    if (crmTab === 'kontak') {
      subTabHtml = _renderCrmKontakSubTab(st, contacts, activeOptIn, optOutCount, queue, pendingQ, sentQ, failedQ, normSeg, filteredContacts, filteredTargets);
    } else if (crmTab === 'blast') {
      subTabHtml = _renderCrmBlastSubTab(st, contacts, activeOptIn, optOutCount, queue, pendingQ, sentQ, failedQ, normSeg, filteredContacts, filteredTargets);
    } else if (crmTab === 'antrean') {
      subTabHtml = _renderCrmAntreanSubTab(st, contacts, activeOptIn, optOutCount, queue, pendingQ, sentQ, failedQ, normSeg, filteredContacts, filteredTargets);
    } else if (crmTab === 'tele-refill') {
      subTabHtml = _renderTeleRefillSubTab();
    }

    return `
      <div class="space-y-4 ons-view-enter">
        <!-- TOP EXECUTIVE TAB BAR NAVIGATION -->
        <div class="ons-dash-tab-nav mb-4">
          <div class="ons-dash-tab-nav-inner">
          ${canCrmTab('kontak') ? `<button type="button" onclick="ONSViewsOmniCrm.setCrmTab('kontak')" class="ons-dash-tab-btn ${crmTab === 'kontak' ? 'is-active' : ''}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            <span>Kontak &amp; Opt-Out</span>
            <span class="ons-dash-tab-badge font-mono-num">${contacts.length}</span>
          </button>` : ''}
          ${canCrmTab('blast') ? `<button type="button" onclick="ONSViewsOmniCrm.setCrmTab('blast')" class="ons-dash-tab-btn ${crmTab === 'blast' ? 'is-active' : ''}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>
            <span>Broadcast WhatsApp</span>
            <span class="ons-dash-tab-badge font-mono-num">${filteredTargets.length}</span>
          </button>` : ''}
          ${canCrmTab('antrean') ? `<button type="button" onclick="ONSViewsOmniCrm.setCrmTab('antrean')" class="ons-dash-tab-btn ${crmTab === 'antrean' ? 'is-active' : ''}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>
            <span>Antrean Notifikasi</span>
            <span class="ons-dash-tab-badge font-mono-num ${pendingQ.length > 0 ? 'bg-amber-500 text-white font-bold' : ''}">${pendingQ.length}</span>
          </button>` : ''}
          ${canCrmTab('tele-refill') ? `<button type="button" onclick="ONSViewsOmniCrm.setCrmTab('tele-refill')" class="ons-dash-tab-btn ${crmTab === 'tele-refill' ? 'is-active' : ''}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
            <span>Pantauan Obat Rutin (Tele-Refill H-3)</span>
            <span class="ons-dash-tab-badge font-mono-num ${teleUrgent > 0 ? 'bg-rose-500 text-white font-bold' : ''}">${teleUrgent || teleList.length}</span>
          </button>` : ''}
          </div>
        </div>

        ${subTabHtml}
      </div>
    `;
  }

  global.setCrmTab = (t) => { if (global.ONSViewsOmniCrm && typeof global.ONSViewsOmniCrm.setCrmTab === "function") global.ONSViewsOmniCrm.setCrmTab(t); };
  global.ONSViewsOmniCrm = {
    renderOmnichannelView,
    renderCrmWaView,
    loadOmniOrderToPos,
    openNewOmniOrderModal,
    submitNewOmni,
    openUpdateOmniModal,
    submitUpdateOmni,
    refreshOmniOrders,
    copyKatalogLink,
    setOmniFilter: (s) => {
      omniFilterStatus = s || 'SEMUA';
      if (S().AppState.subTabs) S().AppState.subTabs.omnichannel = omniFilterStatus;
      if (typeof global.renderActiveView === 'function') global.renderActiveView();
      if (typeof global.syncNavHighlight === 'function') global.syncNavHighlight();
    },
    setOmniSearch: (q) => { omniSearchQ = q; if (typeof global.renderActiveViewDebounced === 'function') global.renderActiveViewDebounced(90); else if (typeof global.renderActiveView === 'function') global.renderActiveView(); },
    setTeleRefillSearch: (q) => { teleRefillSearchQ = q || ''; if (typeof global.renderActiveViewDebounced === 'function') global.renderActiveViewDebounced(90); else if (typeof global.renderActiveView === 'function') global.renderActiveView(); },
    setTeleRefillFilter: (st) => { teleRefillFilterStatus = st || 'SEMUA'; if (typeof global.renderActiveView === 'function') global.renderActiveView(); },
    renewTeleRefill: (id) => {
      if (_isPreviewReadOnlyOmni()) return Promise.resolve(false);
      if (_isTeleRefillAllMode()) {
        global.toast('Mode Semua Cabang (ALL) bersifat baca-saja untuk Tele-Refill. Pilih cabang spesifik terlebih dahulu.', 'warning');
        return Promise.resolve();
      }
      return withOmniLock('renewTeleRefill:' + id, async () => {
        const prevList = _getTeleRefillList();
        const nextList = prevList.map((x) => Object.assign({}, x));
        const item = nextList.find((x) => x.id === id);
        if (!item) return;
        const today = toLocalYmdCrm_(0);
        const nextHabis = toLocalYmdCrm_(30);
        item.tgl_tebus = today;
        item.tgl_habis = nextHabis;
        const btnKey = "renewTeleRefill('" + S().escJs(id) + "'";
        _setOmniBtnsBusy(btnKey, true);
        try {
          const syncRes = await _saveTeleRefillWithRollback(nextList, prevList);
          if (!syncRes.ok) {
            global.toast('Gagal memperbarui jadwal refill: ' + syncRes.error, 'err');
            if (typeof global.renderActiveView === 'function') global.renderActiveView();
            return;
          }
          global.toast('Jadwal refill ' + item.nama_pasien + ' diperbarui +30 hari!', 'ok');
          if (typeof global.renderActiveView === 'function') global.renderActiveView();
        } finally {
          _setOmniBtnsBusy(btnKey, false);
        }
      });
    },
    deleteTeleRefill: (id) => {
      if (_isPreviewReadOnlyOmni()) return Promise.resolve(false);
      if (_isTeleRefillAllMode()) {
        global.toast('Mode Semua Cabang (ALL) bersifat baca-saja untuk Tele-Refill. Pilih cabang spesifik terlebih dahulu.', 'warning');
        return Promise.resolve();
      }
      return withOmniLock('deleteTeleRefill:' + id, async () => {
        const prevList = _getTeleRefillList();
        const target = prevList.find((x) => x.id === id);
        const nameLbl = target ? target.nama_pasien : id;
        if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction({ tone: 'danger', title: 'Hapus Pantauan Terapi Rutin', plainText: 'Hapus pasien "' + nameLbl + '" dari pantauan terapi rutin?', confirmText: 'Ya, Hapus' }))) return;
        const nextList = prevList.filter((x) => x.id !== id);
        const btnKey = "deleteTeleRefill('" + S().escJs(id) + "'";
        _setOmniBtnsBusy(btnKey, true);
        try {
          const syncRes = await _saveTeleRefillWithRollback(nextList, prevList);
          if (!syncRes.ok) {
            global.toast('Gagal menghapus pasien terapi rutin: ' + syncRes.error, 'err');
            if (typeof global.renderActiveView === 'function') global.renderActiveView();
            return;
          }
          global.toast('Pasien dihapus dari pantauan terapi rutin.', 'ok');
          if (typeof global.renderActiveView === 'function') global.renderActiveView();
        } finally {
          _setOmniBtnsBusy(btnKey, false);
        }
      });
    },
    openAddTeleRefillModal: () => {
      if (_isPreviewReadOnlyOmni()) return false;
      if (_isTeleRefillAllMode()) {
        global.toast('Mode Semua Cabang (ALL) bersifat baca-saja untuk Tele-Refill. Pilih cabang spesifik terlebih dahulu.', 'warning');
        return;
      }
      const today = toLocalYmdCrm_(0);
      const nextHabis = toLocalYmdCrm_(30);
      const members = S().AppState.members || [];
      const drugs = S().AppState.masterObat || [];

      S().openModal(`<div class="p-6 space-y-3.5 text-xs">
        <div class="flex justify-between items-center pb-2 border-b" style="border-color:var(--ons-border)">
          <h3 class="font-bold text-base">Tambah Pasien Terapi Rutin (Tele-Refill Tracker)</h3>
          <button type="button" aria-label="Tutup modal" onclick="ONSStore.closeModal()" class="text-xl">&times;</button>
        </div>
        <div class="space-y-3">
          <div>
            <label class="font-semibold block mb-1">Nama Pasien *</label>
            <input id="trfNama" list="trfMemberList" class="ons-input" placeholder="Ketik nama pasien atau pilih member"/>
            <datalist id="trfMemberList">
              ${members.map(m => `<option value="${S().esc(m.nama_pasien)}">${S().esc(m.no_hp || '')}</option>`).join('')}
            </datalist>
          </div>
          <div>
            <label class="font-semibold block mb-1">Nomor WhatsApp Aktif *</label>
            <input id="trfWa" class="ons-input font-mono-num" placeholder="08xxxxxxxxxx atau 628xxxxxxxx"/>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="font-semibold block mb-1">Nama Obat Rutin *</label>
              <input id="trfObat" list="trfDrugList" class="ons-input" placeholder="Contoh: Amlodipine 10mg"/>
              <datalist id="trfDrugList">
                ${drugs.map(o => `<option value="${S().esc(o.nama_dagang)}">`).join('')}
              </datalist>
            </div>
            <div>
              <label class="font-semibold block mb-1">Aturan Pakai / Dosis *</label>
              <input id="trfSigna" class="ons-input" value="1x1 Pagi Hari" placeholder="Contoh: 1x1 Pagi"/>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="font-semibold block mb-1">Tanggal Tebus Terakhir *</label>
              <input id="trfTglTebus" type="date" value="${today}" class="ons-input font-mono-num"/>
            </div>
            <div>
              <label class="font-semibold block mb-1">Perkiraan Obat Habis *</label>
              <input id="trfTglHabis" type="date" value="${nextHabis}" class="ons-input font-mono-num"/>
            </div>
          </div>
          <div>
            <label class="font-semibold block mb-1">Diagnosa / Program Terapi</label>
            <select id="trfProg" class="ons-select w-full">
              <option value="Hipertensi">Hipertensi (Tekanan Darah Tinggi)</option>
              <option value="Diabetes Melitus">Diabetes Melitus (Gula Darah)</option>
              <option value="Jantung / Kardiovaskular">Jantung / Kardiovaskular</option>
              <option value="Dislipidemia / Kolesterol">Dislipidemia / Kolesterol</option>
              <option value="Asma / PPOK">Asma / PPOK</option>
              <option value="PRB Lainnya">Program Rujuk Balik (PRB) Lainnya</option>
            </select>
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-2 border-t" style="border-color:var(--ons-border)">
          <button type="button" onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Batal</button>
          <button type="button" onclick="ONSViewsOmniCrm.submitAddTeleRefill()" class="ons-btn ons-btn-primary text-xs font-bold">Simpan Pasien</button>
        </div>
      </div>`, '540px');
    },
    submitAddTeleRefill: () => {
      if (_isPreviewReadOnlyOmni()) return Promise.resolve(false);
      if (_isTeleRefillAllMode()) {
        global.toast('Mode Semua Cabang (ALL) bersifat baca-saja untuk Tele-Refill. Pilih cabang spesifik terlebih dahulu.', 'warning');
        return Promise.resolve();
      }
      const nama = ((document.getElementById('trfNama') || {}).value || '').trim();
      const wa = ((document.getElementById('trfWa') || {}).value || '').trim();
      const obat = ((document.getElementById('trfObat') || {}).value || '').trim();
      const signa = ((document.getElementById('trfSigna') || {}).value || '').trim();
      const tglTebus = (document.getElementById('trfTglTebus') || {}).value || '';
      const tglHabis = (document.getElementById('trfTglHabis') || {}).value || '';
      const prog = (document.getElementById('trfProg') || {}).value || 'Hipertensi';

      if (!nama || !wa || !obat) {
        global.toast('Nama pasien, nomor WA, dan obat wajib diisi!', 'warning');
        return Promise.resolve();
      }
      const waDigits = wa.replace(/[^0-9]/g, '');
      if (waDigits.length < 8 || waDigits.length > 16) {
        global.toast('Format nomor WhatsApp tidak valid (gunakan 8–16 digit angka, misal 08xxx atau 628xxx).', 'warning');
        return Promise.resolve();
      }
      const tebMs = tglTebus ? _parseWitaDateMsCrm(tglTebus) : NaN;
      const habMs = tglHabis ? _parseWitaDateMsCrm(tglHabis) : NaN;
      if (!Number.isFinite(tebMs) || !Number.isFinite(habMs) || tebMs > habMs) {
        global.toast('Tanggal habis harus valid dan tidak boleh lebih awal dari tanggal tebus terakhir!', 'warning');
        return Promise.resolve();
      }

      return withOmniLock('submitAddTeleRefill', async () => {
        const prevList = _getTeleRefillList();
        const nextList = prevList.map((x) => Object.assign({}, x));
        const newId = 'TRF-' + Date.now().toString(36).toUpperCase();
        nextList.push({
          id: newId,
          nama_pasien: nama,
          no_wa: wa,
          nama_obat: obat,
          aturan_pakai: signa || '1x1 Sehari',
          tgl_tebus: tglTebus,
          tgl_habis: tglHabis,
          status_prb: prog
        });
        _setOmniBtnsBusy('submitAddTeleRefill', true);
        try {
          const syncRes = await _saveTeleRefillWithRollback(nextList, prevList);
          if (!syncRes.ok) {
            global.toast('Gagal menyimpan pasien terapi rutin ke server: ' + syncRes.error, 'err');
            return;
          }
          S().closeModal();
          global.toast('Pasien ' + nama + ' berhasil ditambahkan ke Tele-Refill Tracker!', 'ok');
          if (typeof global.renderActiveView === 'function') global.renderActiveView();
        } finally {
          _setOmniBtnsBusy('submitAddTeleRefill', false);
        }
      });
    },
    printTeleRefillReportA4: () => {
      const list = _getTeleRefillList();
      const dateTag = toLocalYmdCrm_(0);
      const headers = [
        { key: 'no', label: 'No.', type: 'int', width: 6 },
        { key: 'nama_pasien', label: 'Nama Pasien', width: 24 },
        { key: 'no_wa', label: 'No. WhatsApp', width: 16 },
        { key: 'nama_obat', label: 'Obat Rutin', width: 26 },
        { key: 'aturan_pakai', label: 'Signa', width: 18 },
        { key: 'tgl_tebus', label: 'Tgl Tebus', width: 14 },
        { key: 'tgl_habis', label: 'Est. Habis', width: 14 },
        { key: 'status_prb', label: 'Diagnosa / Terapi', width: 18 }
      ];
      const rows = list.map((p, i) => ({
        no: i + 1,
        nama_pasien: p.nama_pasien,
        no_wa: p.no_wa,
        nama_obat: p.nama_obat,
        aturan_pakai: p.aturan_pakai,
        tgl_tebus: p.tgl_tebus,
        tgl_habis: p.tgl_habis,
        status_prb: p.status_prb
      }));
      return S().exportDataset('pdf', 'Laporan Pantauan Pasien Terapi Rutin & Tele-Refill', 'Laporan_Tele_Refill_ONS_' + dateTag, headers, rows, { sheetName: 'TeleRefill' });
    },
    setCrmTab: (t) => {
      crmTab = t || 'kontak';
      if (S().AppState.subTabs) S().AppState.subTabs['crm-wa'] = crmTab;
      if (typeof global.renderActiveView === 'function') global.renderActiveView();
      if (typeof global.syncNavHighlight === 'function') global.syncNavHighlight();
    },
    setCrmSeg: (s) => {
      const draftEl = document.getElementById('blastPesanTxt');
      const savedDraft = draftEl ? draftEl.value : null;
      const prevSeg = crmFilterSeg;
      crmFilterSeg = s;
      if (_blastContinuationState && String(_blastContinuationState.segmen || '') !== String(s || '')) {
        const staleRem = Number(_blastContinuationState.truncated_remaining || 0);
        const staleSeg = _blastContinuationState.segmen || prevSeg;
        _blastContinuationState = null;
        if (staleRem > 0 && typeof global.toast === 'function') {
          global.toast(`Batch lanjutan siaran segmen "${staleSeg}" (${staleRem} sisa) dibersihkan karena filter segmen berubah ke "${s}".`, 'info');
        }
      }
      if (typeof global.renderActiveView === 'function') global.renderActiveView();
      if (savedDraft !== null) {
        const nextEl = document.getElementById('blastPesanTxt');
        if (nextEl) nextEl.value = savedDraft;
        if (global.ONSViewsOmniCrm && typeof global.ONSViewsOmniCrm.refreshBlastManualList === 'function') {
          global.ONSViewsOmniCrm.refreshBlastManualList();
        }
      }
    },
    setCrmSearch: (q) => { crmSearchQ = q; if (typeof global.renderActiveViewDebounced === 'function') global.renderActiveViewDebounced(90); else if (typeof global.renderActiveView === 'function') global.renderActiveView(); },
    fillBlastTpl: (txt) => {
      const el = document.getElementById('blastPesanTxt');
      if (el) el.value = txt;
      if (global.ONSViewsOmniCrm && typeof global.ONSViewsOmniCrm.refreshBlastManualList === 'function') {
        global.ONSViewsOmniCrm.refreshBlastManualList();
      }
    },
    refreshBlastManualList: () => {
      const txtEl = document.getElementById('blastPesanTxt');
      const rawTpl = (txtEl && txtEl.value.trim()) || 'Halo Kak {nama}, salam sehat dari Apotek kami.';
      document.querySelectorAll('#blastManualListWrap a[data-wa-phone]').forEach((a) => {
        const nama = a.getAttribute('data-wa-name') || 'Pasien';
        const phone = a.getAttribute('data-wa-phone') || '';
        const msg = rawTpl.replace(/\{nama\}/gi, () => nama);
        a.href = waHref(phone, msg);
      });
    },
    loadCrmAndQueue,
    syncCrmNow,
    openAddCrmModal,
    submitAddCrm,
    toggleOptOut,
    sendBlastNow,
    sendBlastNextBatch,
    dismissBlastContinuation,
    _getBlastContinuationState: () => (_blastContinuationState ? Object.assign({}, _blastContinuationState) : null),
    processQueueNow
  };

  function _resetOmniCrmDrafts() {
    _crmLastLoadedTs = 0;
    renderCrmWaView._autoFetched = false;
    renderOmnichannelView._autoFetched = false;
    Object.keys(_teleRefillLastSyncByBranch).forEach((k) => { delete _teleRefillLastSyncByBranch[k]; });
    omniSearchQ = '';
    crmSearchQ = '';
    _blastContinuationState = null;
    teleRefillSearchQ = '';
    teleRefillFilterStatus = 'SEMUA';
    const st = S() && S().AppState;
    if (st) {
      st.crmKontak = [];
      st.antrianNotif = [];
      if (st.sharedSync && Object.prototype.hasOwnProperty.call(st.sharedSync, 'tele_refill')) {
        delete st.sharedSync.tele_refill;
      }
    }
  }

  function _snapshotOmniCrmDrafts() {
    const prevTs = _crmLastLoadedTs;
    const prevCrmAuto = renderCrmWaView._autoFetched;
    const prevOmniAuto = renderOmnichannelView._autoFetched;
    const prevSyncMap = Object.assign({}, _teleRefillLastSyncByBranch);
    const prevOmniQ = omniSearchQ;
    const prevCrmQ = crmSearchQ;
    const prevBlastCont = _blastContinuationState ? Object.assign({}, _blastContinuationState) : null;
    const prevTrfQ = teleRefillSearchQ;
    const prevTrfF = teleRefillFilterStatus;
    const st = S() && S().AppState;
    const prevKontak = st ? st.crmKontak : undefined;
    const prevQueue = st ? st.antrianNotif : undefined;
    const hasPrevTrfSync = Boolean(st && st.sharedSync && Object.prototype.hasOwnProperty.call(st.sharedSync, 'tele_refill'));
    const prevTrfSync = hasPrevTrfSync ? st.sharedSync.tele_refill : undefined;
    return () => {
      _crmLastLoadedTs = prevTs;
      renderCrmWaView._autoFetched = prevCrmAuto;
      renderOmnichannelView._autoFetched = prevOmniAuto;
      Object.keys(_teleRefillLastSyncByBranch).forEach((k) => { delete _teleRefillLastSyncByBranch[k]; });
      Object.assign(_teleRefillLastSyncByBranch, prevSyncMap);
      omniSearchQ = prevOmniQ;
      crmSearchQ = prevCrmQ;
      _blastContinuationState = prevBlastCont;
      teleRefillSearchQ = prevTrfQ;
      teleRefillFilterStatus = prevTrfF;
      const curSt = S() && S().AppState;
      if (curSt) {
        if (prevKontak !== undefined) curSt.crmKontak = prevKontak;
        if (prevQueue !== undefined) curSt.antrianNotif = prevQueue;
        if (curSt.sharedSync) {
          if (hasPrevTrfSync) curSt.sharedSync.tele_refill = prevTrfSync;
          else delete curSt.sharedSync.tele_refill;
        }
      }
    };
  }

  if (typeof global._onsRegisterDraftReset === 'function') {
    global._onsRegisterDraftReset(_resetOmniCrmDrafts, _snapshotOmniCrmDrafts);
  } else {
    global._onsPendingDraftResets = global._onsPendingDraftResets || [];
    global._onsPendingDraftResets.push([_resetOmniCrmDrafts, _snapshotOmniCrmDrafts]);
  }
})(window);
