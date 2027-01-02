/**
 * ONS FARMA DIGITAL ENTERPRISE v16.3
 * Modul Menu & Sub-Menu Pemeriksaan Kesehatan Pasien (POCT Clinical Workstation):
 * - Pemeriksaan Tensi (TD Sistol/Diastol, MAP, Tekanan Nadi & Nadi)
 * - Pemeriksaan Gula Darah (GDS / GDP / GD2PP)
 * - Pemeriksaan Kolesterol Total
 * - Pemeriksaan Asam Urat (Menyesuaikan Gender L/P)
 * - Antropometri Opsional (BB, TB & IMT/BMI), Triage Risiko Klinis & Red-Flag Rujukan
 * - Grafik Tren Longitudinal SVG & Perbandingan Delta vs Kunjungan Sebelumnya
 * - Cetak Kartu Hasil Pasien, Cetak Rekap A4, Export Excel (.xlsx), Integrasi SOAP & Member PRB, serta Kirim WA
 */
(function (global) {
  'use strict';

  const S = () => global.ONSStore;
  const API = () => global.ONSApi;

  const _pemInflightLocks = Object.create(null);
  function withPemLock(key, fn) {
    const k = String(key || 'pem');
    if (_pemInflightLocks[k]) return Promise.resolve();
    _pemInflightLocks[k] = true;
    try {
      return Promise.resolve(fn()).finally(() => { _pemInflightLocks[k] = false; });
    } catch (e) {
      _pemInflightLocks[k] = false;
      return Promise.reject(e);
    }
  }
  function _setPemBtnsBusy(matchSubstr, busy) {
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

  let searchQ = '';
  let filterMode = 'SEMUA'; // SEMUA | KRISIS | WASPADA | HARI_INI | KONTROL_DEKAT | BELUM_WA
  let modalFocusOnly = false;
  let modalFocusParam = 'semua';
  let waModalMode = 'HASIL'; // HASIL | REMINDER
  let showClinicalMatrix = true;

  function _hasValidBpPem(rec) {
    return Boolean(rec && Number(rec.tensi_sistol || 0) > 0 && Number(rec.tensi_diastol || 0) > 0);
  }

  /**
   * Acuan Nilai Normal Klinis Terpadu (v16.8)
   * Sumber: Kemenkes RI P2PTM, PERKI / INA-SH (Hipertensi & Lipid),
   * PERKENI (DM / Prediabetes), IRA (Hiperurisemia), & AHA/ESC 2024.
   */
  const CLINICAL_NORMS = {
    tensi: {
      normalL: '< 120 / < 80 mmHg',
      normalP: '< 120 / < 80 mmHg',
      elevated: '120–129 / < 80 (Normal-Tinggi)',
      stage1: '130–139 / 80–89 (Pra-HT / Thp 1 AHA)',
      stage2: '≥ 140 / ≥ 90 (Hipertensi Klinik INA-SH)',
      krisis: '≥ 180 / ≥ 120 (Krisis -> IGD) | Rendah < 90/60',
      noteGender: 'Standar klinis dewasa L & P sama (<120/80 mmHg).'
    },
    nadi: {
      normalL: '60 – 100 bpm (istirahat)',
      normalP: '60 – 100 bpm (istirahat)',
      low: '< 60 bpm (Bradikardia; atlet terlatih bisa 40–60)',
      high: '> 100 bpm (Takikardia); Kritis <45 atau ≥130 bpm',
      noteGender: 'Ambang sehat dewasa L & P sama (60–100 bpm); rata-rata wanita sedikit lebih cepat.'
    },
    gula: {
      gdpNormal: '70 – 99 mg/dL (<100)',
      gdpWarn: '100 – 125 mg/dL (Prediabetes/GDPT)',
      gdpHigh: '≥ 126 mg/dL (Suspek DM)',
      gdsNormal: '70 – 139 mg/dL (<140)',
      gd2ppNormal: '70 – 139 mg/dL (<140)',
      postWarn: '140 – 199 mg/dL (Waspada / TGT)',
      postHigh: '≥ 200 mg/dL (Suspek DM)',
      hypo: '< 70 mg/dL (Hipoglikemia, Berat <54) | Kritis ≥300 mg/dL',
      noteGender: 'Dewasa non-hamil L & P sama (hamil/gestasional memakai target Sp.OG).'
    },
    kolesterol: {
      normalAdultL: '< 200 mg/dL (≥ 20 th)',
      normalAdultP: '< 200 mg/dL (≥ 20 th)',
      normalYouth: '< 170 mg/dL (Anak/Remaja < 20 th)',
      warnAdult: '200 – 239 mg/dL (Remaja 170–199)',
      highAdult: '≥ 240 mg/dL (Remaja ≥ 200)',
      lipidNote: 'Profil Lipid lengkap: LDL <100, TG <150 | HDL Baik: L ≥40 mg/dL, P ≥50 mg/dL.'
    },
    asam_urat: {
      normalL: '3.4 – 7.0 mg/dL',
      normalP: '2.4 – 6.0 mg/dL',
      highL: '> 7.0 mg/dL (Hiperurisemia L)',
      highP: '> 6.0 mg/dL (Hiperurisemia P)',
      targetGout: 'Target terapi Gout (IRA): < 6.0 mg/dL (< 5.0 bila tofus). Pascamenopause wanita dapat mendekati batas L.'
    },
    imt: {
      normalL: '18.5 – 25.0 kg/m² (Kemenkes) · Asia-Pasifik 18.5–22.9',
      normalP: '18.5 – 25.0 kg/m² (Kemenkes) · Asia-Pasifik 18.5–22.9',
      kurus: '< 18.5 (Kurus Berat <17.0 | Ringan 17.0–18.4)',
      overweight: '25.1 – 27.0 (Gemuk Ringan Kemenkes)',
      obesitas: '> 27.0 (Gemuk Berat / Obesitas Kemenkes)',
      perutL: '< 90 cm',
      perutP: '< 80 cm'
    }
  };

  function getGulaRefLabel(gulaJenis) {
    const gj = String(gulaJenis || 'GDS').toUpperCase();
    if (gj === 'GDP') return 'GDP Puasa 70–99 mg/dL';
    if (gj === 'GD2PP') return '2 Jam PP < 140 mg/dL';
    return 'GDS Sewaktu < 140 mg/dL';
  }

  function _witaClockPem(dt) {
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
    const w = new Date(d.getTime() + 8 * 3600000);
    const p = (n) => String(n).padStart(2, '0');
    const yr = String(w.getUTCFullYear());
    const mo = p(w.getUTCMonth() + 1);
    const dy = p(w.getUTCDate());
    const hh = p(w.getUTCHours());
    const mm = p(w.getUTCMinutes());
    const ss = p(w.getUTCSeconds());
    return { year: yr, month: mo, day: dy, hour: hh, minute: mm, second: ss, ymd: `${yr}-${mo}-${dy}`, hm: `${hh}:${mm}`, hms: `${hh}:${mm}:${ss}` };
  }

  function _todayIso() {
    if (S() && S().witaYmd) return S().witaYmd(0);
    if (S() && S().localYmd) return S().localYmd(0);
    const c = _witaClockPem(new Date());
    return c ? c.ymd : '';
  }

  function _toLocalYmd(val) {
    if (!val) return '';
    if (val instanceof Date) {
      const c = _witaClockPem(val);
      return c ? c.ymd : '';
    }
    const raw = String(val).trim();
    if (!raw) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(raw) && !raw.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(raw)) {
      return raw.slice(0, 10);
    }
    if (S() && typeof S().witaYmdFromIso === 'function') {
      const w = S().witaYmdFromIso(raw);
      if (w) return w;
    }
    const c = _witaClockPem(raw);
    if (c) return c.ymd;
    return raw.slice(0, 10);
  }

  function _toLocalDateTime(val) {
    if (!val) return '';
    if (val instanceof Date) {
      const c = _witaClockPem(val);
      return c ? `${c.ymd} ${c.hm}` : '';
    }
    const raw = String(val).trim();
    if (!raw) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(raw) && !raw.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(raw)) {
      return raw.slice(0, 16).replace('T', ' ');
    }
    const c = _witaClockPem(raw);
    if (c) return `${c.ymd} ${c.hm}`;
    return raw.slice(0, 16).replace('T', ' ');
  }

  function _addDaysIso(days) {
    const off = Number(days || 0);
    if (S() && S().witaYmd) return S().witaYmd(off);
    if (S() && S().localYmd) return S().localYmd(off);
    const c = _witaClockPem(new Date(Date.now() + off * 86400000));
    return c ? c.ymd : '';
  }

  function _calcDiffDays(fromIso, toIso) {
    if (!fromIso || !toIso) return null;
    const ymd1 = _toLocalYmd(fromIso);
    const ymd2 = _toLocalYmd(toIso);
    const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd1);
    const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd2);
    if (!m1 || !m2) return null;
    const t1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
    const t2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
    return Math.round((t2 - t1) / 86400000);
  }

  function _parsePemTsMs(val) {
    if (val instanceof Date) {
      const t = val.getTime();
      return Number.isFinite(t) ? t : 0;
    }
    if (typeof val === 'number') {
      return (Number.isFinite(val) && val > 0) ? val : 0;
    }
    const v = String(val || '').trim();
    if (!v || v === '-') return 0;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      const ms = Date.parse(v + 'T00:00:00+08:00');
      return Number.isFinite(ms) ? ms : 0;
    }
    let iso = v.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/, '$1T$2');
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(iso)) iso += ':00+08:00';
    else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(iso)) iso += '+08:00';
    const ms = Date.parse(iso);
    if (Number.isFinite(ms)) return ms;
    const ymd = _toLocalYmd(v);
    if (ymd && /^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
      const yMs = Date.parse(ymd + 'T00:00:00+08:00');
      if (Number.isFinite(yMs)) return yMs;
    }
    return 0;
  }

  function _normGenderPem(raw) {
    const jkRaw = String(raw || '').trim().toUpperCase();
    if (jkRaw === 'P' || jkRaw === 'PEREMPUAN' || jkRaw === 'F' || jkRaw === 'FEMALE' || jkRaw === 'WANITA') return 'P';
    if (jkRaw === 'L' || jkRaw === 'LAKI-LAKI' || jkRaw === 'LAKI' || jkRaw === 'M' || jkRaw === 'MALE' || jkRaw === 'PRIA') return 'L';
    return '';
  }

  function evalPemeriksaanStatus(d) {
    const rec = d || {};
    const jk = _normGenderPem(rec.jenis_kelamin) === 'P' ? 'P' : 'L';
    const usia = Number(rec.usia_tahun || 0);
    const isYouth = usia > 0 && usia < 20;

    const sistol = Number(rec.tensi_sistol || 0);
    const diastol = Number(rec.tensi_diastol || 0);
    const hasCrossedBp = sistol > 0 && diastol > 0 && sistol <= diastol;
    let statusTensi = '';
    if (sistol > 0 && diastol > 0 && !hasCrossedBp) {
      if (sistol >= 180 || diastol >= 120) statusTensi = 'KRISIS_HIPERTENSI';
      else if (sistol >= 140 || diastol >= 90) statusTensi = 'HIPERTENSI_2';
      else if (sistol >= 130 || diastol >= 80) statusTensi = 'HIPERTENSI_1';
      else if (sistol < 90 || diastol < 60) statusTensi = 'HIPOTENSI';
      else if (sistol >= 120 && diastol < 80) statusTensi = 'MENINGKAT';
      else statusTensi = 'NORMAL';
    }
    const mapMmhg = (sistol > 0 && diastol > 0 && !hasCrossedBp) ? Math.round((sistol + 2 * diastol) / 3) : '';
    const pulsePressure = (sistol > 0 && diastol > 0 && !hasCrossedBp) ? (sistol - diastol) : '';

    const nadi = Number(rec.nadi_bpm || 0);
    let statusNadi = '';
    if (nadi > 0) {
      if (nadi < 60) statusNadi = 'BRADIKARDIA';
      else if (nadi > 100) statusNadi = 'TAKIKARDIA';
      else statusNadi = 'NORMAL';
    }

    const gulaJenisRaw = String(rec.gula_jenis || 'GDS').toUpperCase();
    const gulaJenis = (gulaJenisRaw === 'GDP' || gulaJenisRaw === 'GD2PP') ? gulaJenisRaw : 'GDS';
    const gulaVal = Number(rec.gula_darah || 0);
    let statusGula = '';
    if (gulaVal > 0) {
      if (gulaVal < 70) statusGula = 'HIPOGLIKEMIA';
      else if (gulaJenis === 'GDP') {
        statusGula = gulaVal >= 126 ? 'TINGGI' : (gulaVal >= 100 ? 'WASPADA' : 'NORMAL');
      } else {
        // GDS & GD2PP (2 Jam Post-Prandial / TTGO): PERKENI <140 Normal, 140-199 TGT/Waspada, >=200 Suspek DM
        statusGula = gulaVal >= 200 ? 'TINGGI' : (gulaVal >= 140 ? 'WASPADA' : 'NORMAL');
      }
    }

    const kolVal = Number(rec.kolesterol_total || 0);
    let statusKolesterol = '';
    if (kolVal > 0) {
      const kolWarn = isYouth ? 170 : 200;
      const kolHigh = isYouth ? 200 : 240;
      statusKolesterol = kolVal >= kolHigh ? 'TINGGI' : (kolVal >= kolWarn ? 'BATAS_TINGGI' : 'NORMAL');
    }

    const auVal = Number(rec.asam_urat || 0);
    let statusAsamUrat = '';
    if (auVal > 0) {
      const hi = jk === 'P' ? 6.0 : 7.0;
      const lo = jk === 'P' ? 2.4 : 3.4;
      statusAsamUrat = auVal > hi ? 'TINGGI' : (auVal < lo ? 'RENDAH' : 'NORMAL');
    }

    const bb = Number(rec.berat_badan || 0);
    const tb = Number(rec.tinggi_badan || 0);
    const imtBmi = (bb > 0 && tb >= 50)
      ? Math.round((bb / Math.pow(tb / 100, 2)) * 10) / 10
      : (Number(rec.imt_bmi || 0) > 0 ? Number(rec.imt_bmi) : '');
    let statusBmi = '';
    if (imtBmi) {
      if (usia > 0 && usia < 18) {
        statusBmi = 'PERLU_KURVA_ANAK';
      } else if (imtBmi < 18.5) statusBmi = 'KURUS';
      else if (imtBmi <= 25.0) statusBmi = 'NORMAL';
      else if (imtBmi <= 27.0) statusBmi = 'OVERWEIGHT';
      else statusBmi = 'OBESITAS';
    }

    const redFlagReasons = [];
    if (!hasCrossedBp && (statusTensi === 'KRISIS_HIPERTENSI' || sistol >= 180 || diastol >= 120)) {
      redFlagReasons.push('Tekanan darah >=180/120 mmHg (Krisis Hipertensi). Rujuk segera ke dokter/IGD.');
    }
    if (!hasCrossedBp && sistol > 0 && diastol > 0 && (sistol < 80 || diastol < 50) && !(sistol >= 130 || diastol >= 80)) {
      redFlagReasons.push('Hipotensi berat (<80/50 mmHg). Evaluasi kondisi klinis/IGD segera.');
    }
    if (nadi > 0 && nadi < 45) {
      redFlagReasons.push('Bradikardia berat (Nadi <45 bpm). Evaluasi EKG/dokter segera.');
    }
    if (nadi >= 130) {
      redFlagReasons.push('Takikardia berat saat istirahat (Nadi >=130 bpm). Evaluasi dokter segera.');
    }
    if (statusGula === 'HIPOGLIKEMIA') {
      const beratTxt = gulaVal < 54 ? ' Hipoglikemia Berat (<54 mg/dL)!' : '';
      redFlagReasons.push('Gula darah <70 mg/dL (Hipoglikemia).' + beratTxt + ' Tangani asupan glukosa & evaluasi terapi insulin/OAD.');
    }
    if (gulaVal >= 300) {
      redFlagReasons.push('Gula darah >=300 mg/dL (Hiperglikemia berat). Perlu evaluasi dokter segera.');
    }

    const activeStatuses = [statusTensi, statusGula, statusKolesterol, statusAsamUrat].filter(Boolean);
    const abnCoreCount = activeStatuses.filter((s) => s !== 'NORMAL').length;
    const abnNadi = (statusNadi && statusNadi !== 'NORMAL') ? 1 : 0;
    const abnCount = abnCoreCount + abnNadi;
    let tingkatRisiko = 'NORMAL';
    if (redFlagReasons.length > 0) {
      tingkatRisiko = 'KRISIS_RUJUK';
    } else if (
      statusTensi === 'HIPERTENSI_2' ||
      statusGula === 'TINGGI' ||
      statusKolesterol === 'TINGGI' ||
      statusAsamUrat === 'TINGGI' ||
      abnCount >= 2
    ) {
      tingkatRisiko = 'TINGGI_KONTROL';
    } else if (abnCount >= 1) {
      tingkatRisiko = 'PANTAU';
    }

    return {
      jenis_kelamin: jk,
      usia_tahun: usia || '',
      is_youth_lipid: isYouth,
      gula_jenis: gulaJenis,
      status_tensi: statusTensi,
      status_nadi: statusNadi,
      status_gula: statusGula,
      status_kolesterol: statusKolesterol,
      status_asam_urat: statusAsamUrat,
      map_mmhg: mapMmhg,
      pulse_pressure: pulsePressure,
      imt_bmi: imtBmi,
      status_bmi: statusBmi,
      bmi_asia_warn: !(usia > 0 && usia < 18) && !!(imtBmi && imtBmi >= 23.0 && imtBmi <= 25.0),
      tingkat_risiko: tingkatRisiko,
      red_flag_reasons: redFlagReasons
    };
  }

  function metaStatusBadge(code) {
    const c = String(code || '').toUpperCase();
    const map = {
      NORMAL: { label: 'Normal', tone: 'bpom-bebas', hex: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
      MENINGKAT: { label: 'Meningkat (Normal-Tinggi)', tone: 'bpom-terbatas', hex: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
      WASPADA: { label: 'Waspada / Prediabetes', tone: 'bpom-terbatas', hex: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
      BATAS_TINGGI: { label: 'Ambang Batas Tinggi', tone: 'bpom-terbatas', hex: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
      HIPERTENSI_1: { label: 'Pra-HT / Hipertensi Thp 1', tone: 'bpom-terbatas', hex: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
      HIPERTENSI_2: { label: 'Hipertensi Klinik (≥140/90)', tone: 'bpom-keras', hex: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30' },
      KRISIS_HIPERTENSI: { label: 'Krisis Hipertensi!', tone: 'bpom-narko', hex: 'bg-red-600/20 text-red-700 dark:text-red-300 border-red-500/50' },
      HIPOTENSI: { label: 'Tensi Rendah (<90/60)', tone: 'bpom-terbatas', hex: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
      BRADIKARDIA: { label: 'Nadi Lambat (<60 bpm)', tone: 'bpom-terbatas', hex: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
      TAKIKARDIA: { label: 'Nadi Cepat (>100 bpm)', tone: 'bpom-terbatas', hex: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
      HIPOGLIKEMIA: { label: 'Hipoglikemia (<70)!', tone: 'bpom-keras', hex: 'bg-red-600/20 text-red-700 dark:text-red-300 border-red-500/50' },
      TINGGI: { label: 'Tinggi / Perlu Kontrol', tone: 'bpom-keras', hex: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30' },
      RENDAH: { label: 'Di Bawah Normal', tone: 'bpom-terbatas', hex: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
      KURUS: { label: 'BB Kurang (Kurus)', tone: 'bpom-terbatas', hex: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
      OVERWEIGHT: { label: 'Gemuk Ringan (25.1–27)', tone: 'bpom-terbatas', hex: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
      OBESITAS: { label: 'Obesitas (>27.0)', tone: 'bpom-keras', hex: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30' },
      PERLU_KURVA_ANAK: { label: 'Evaluasi Kurva IMT/U (<18 th)', tone: 'bpom-terbatas', hex: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' }
    };
    return map[c] || { label: c || '-', tone: 'bpom-bebas', hex: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25' };
  }

  function metaRiskBadge(riskCode) {
    const c = String(riskCode || 'NORMAL').toUpperCase();
    const map = {
      KRISIS_RUJUK: { label: 'URGENT / RUJUK DOKTER', cls: 'bg-red-600 text-white border-red-700' },
      TINGGI_KONTROL: { label: 'Perlu Kontrol Terapi', cls: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30' },
      PANTAU: { label: 'Pantau Gaya Hidup', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
      NORMAL: { label: 'Kondisi Stabil', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' }
    };
    return map[c] || map.NORMAL;
  }

  function isAbnormalRow(r) {
    const ev = evalPemeriksaanStatus(r);
    const s = [r.status_tensi || ev.status_tensi, ev.status_nadi, r.status_gula || ev.status_gula, r.status_kolesterol || ev.status_kolesterol, r.status_asam_urat || ev.status_asam_urat].filter(Boolean);
    return s.some((x) => x !== 'NORMAL');
  }

  function getPatientKey(r) {
    if (!r) return '';
    if (r.id_member && String(r.id_member).trim()) return 'MBR:' + String(r.id_member).trim().toUpperCase();
    const wa = S().normalizeWa62 ? S().normalizeWa62(r.no_wa) : '';
    const nm = String(r.nama_pasien || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (wa) return nm ? ('WA:' + wa + '|NM:' + nm) : ('WA:' + wa);
    return nm ? ('NM:' + nm) : '';
  }

  function _comparePemDesc(a, b) {
    const ta = _parsePemTsMs((a && (a.tanggal || a.created_at)) || '');
    const tb = _parsePemTsMs((b && (b.tanggal || b.created_at)) || '');
    if (tb !== ta) return tb - ta;
    const ca = _parsePemTsMs((a && a.created_at) || '');
    const cb = _parsePemTsMs((b && b.created_at) || '');
    if (cb !== ca) return cb - ca;
    return 0;
  }

  function getPatientHistory(recOrKey) {
    const all = (S().AppState && S().AppState.pemeriksaanPasien) || [];
    const targetKey = typeof recOrKey === 'string' && /^(MBR|WA|NM):/.test(recOrKey)
      ? recOrKey
      : getPatientKey(typeof recOrKey === 'string' ? all.find((x) => x.id_periksa === recOrKey) : recOrKey);
    if (!targetKey) return [];
    return all.filter((x) => getPatientKey(x) === targetKey)
      .slice()
      .sort(_comparePemDesc);
  }

  function getPreviousCheckup(rec) {
    if (!rec) return null;
    const hist = getPatientHistory(rec);
    if (hist.length < 2) return null;
    if (rec.id_periksa) {
      const idx = hist.findIndex((x) => x.id_periksa === rec.id_periksa);
      if (idx >= 0) return hist[idx + 1] || null;
    }
    const curMs = _parsePemTsMs(rec.tanggal || rec.created_at);
    return (curMs > 0 ? hist.find((x) => _parsePemTsMs(x.tanggal || x.created_at) < curMs) : null) || null;
  }

  function _deltaItem(curVal, prevVal, precision, ceilingForImprovement) {
    const c = Number(curVal || 0);
    const p = Number(prevVal || 0);
    if (!(c > 0 && p > 0)) return null;
    const diff = Number((c - p).toFixed(precision || 0));
    const sign = diff > 0 ? '+' : '';
    let tone = 'flat';
    if (diff !== 0) {
      const loweredFromHigh = diff < 0 && p >= ceilingForImprovement;
      const roseIntoHigh = diff > 0 && c >= ceilingForImprovement;
      tone = loweredFromHigh ? 'good' : (roseIntoHigh ? 'bad' : (diff < 0 ? 'down' : 'up'));
    }
    return { diff, text: sign + diff.toFixed(precision || 0), tone, prev: p };
  }

  function computeAllDeltas(cur, prev) {
    if (!cur || !prev) return {};
    const out = {};
    if (_hasValidBpPem(cur) && _hasValidBpPem(prev)) {
      const ds = Number(cur.tensi_sistol) - Number(prev.tensi_sistol);
      const dd = Number(cur.tensi_diastol) - Number(prev.tensi_diastol);
      const loweredFromHigh = ds < 0 && Number(prev.tensi_sistol) >= 130;
      const roseIntoHigh = ds > 0 && Number(cur.tensi_sistol) >= 130;
      out.tensi = {
        ds, dd,
        text: (ds > 0 ? '+' + ds : ds) + '/' + (dd > 0 ? '+' + dd : dd),
        prevText: prev.tensi_sistol + '/' + prev.tensi_diastol,
        tone: ds === 0 && dd === 0 ? 'flat' : (loweredFromHigh ? 'good' : (roseIntoHigh ? 'bad' : 'info'))
      };
    }
    const normGulaJenis = (raw) => {
      const u = String(raw || 'GDS').trim().toUpperCase();
      return (u === 'GDP' || u === 'GD2PP') ? u : 'GDS';
    };
    const curGJ = normGulaJenis(cur.gula_jenis);
    const prevGJ = normGulaJenis(prev.gula_jenis);
    if (curGJ === prevGJ) {
      const gCeil = curGJ === 'GDP' ? 100 : 140;
      const dg = _deltaItem(cur.gula_darah, prev.gula_darah, 0, gCeil);
      if (dg) out.gula = dg;
    }
    const curUsia = Number(cur.usia_tahun || 0);
    const isYouthCur = curUsia > 0 && curUsia < 20;
    const dk = _deltaItem(cur.kolesterol_total, prev.kolesterol_total, 0, isYouthCur ? 170 : 200);
    if (dk) out.kolesterol = dk;
    const auCeil = _normGenderPem(cur.jenis_kelamin) === 'P' ? 6.0 : 7.0;
    const dau = _deltaItem(cur.asam_urat, prev.asam_urat, 1, auCeil);
    if (dau) out.asam_urat = dau;
    return out;
  }

  function renderDeltaChip(deltaObj, unit) {
    if (!deltaObj) return '';
    const clsMap = {
      good: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      bad: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30',
      flat: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
      down: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
      up: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
      info: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
    };
    const arrow = deltaObj.tone === 'good' || deltaObj.tone === 'down' || (deltaObj.diff < 0 || deltaObj.ds < 0)
      ? '↓' : ((deltaObj.diff > 0 || deltaObj.ds > 0) ? '↑' : '•');
    const lbl = deltaObj.tone === 'good' ? 'Membaik' : (deltaObj.tone === 'bad' ? 'Meningkat' : 'vs lalu');
    return `<span class="px-1.5 py-0.5 rounded border text-xs font-mono-num font-semibold w-fit ${clsMap[deltaObj.tone] || clsMap.info}" title="Cek sebelumnya: ${S().esc(String(deltaObj.prevText || deltaObj.prev || '-'))}">${arrow} ${S().esc(deltaObj.text)}${unit ? (' ' + S().esc(unit)) : ''} (${lbl})</span>`;
  }

  function renderClinicalGaugeBar(value, normalMax, warnMax, capMax) {
    const v = Number(value || 0);
    if (!(v > 0) || !capMax) return '';
    const normPct = Math.min(85, Math.max(15, Math.round((normalMax / capMax) * 100)));
    const warnPct = Math.min(95 - normPct, Math.max(8, Math.round(((warnMax - normalMax) / capMax) * 100)));
    const redPct = Math.max(5, 100 - normPct - warnPct);
    const markerPct = Math.min(98, Math.max(2, Math.round((v / capMax) * 100)));
    return `<div class="relative pt-1 pb-0.5">
      <div class="h-1.5 w-full rounded-full overflow-hidden flex opacity-85">
        <div class="bg-emerald-500" style="width:${normPct}%"></div>
        <div class="bg-amber-500" style="width:${warnPct}%"></div>
        <div class="bg-red-500" style="width:${redPct}%"></div>
      </div>
      <div class="w-2.5 h-2.5 rounded-full border-2 border-white bg-slate-900 dark:bg-white dark:border-slate-900 shadow absolute top-0.5" style="left:calc(${markerPct}% - 5px)"></div>
    </div>`;
  }

  function buildPemeriksaanWaText(r) {
    const rec = r || {};
    const prof = (S().getStoreProfile && S().getStoreProfile()) || {};
    const stEval = evalPemeriksaanStatus(rec);
    const stTensi = rec.status_tensi || stEval.status_tensi;
    const stGula = rec.status_gula || stEval.status_gula;
    const stKol = rec.status_kolesterol || stEval.status_kolesterol;
    const stAu = rec.status_asam_urat || stEval.status_asam_urat;
    const prev = getPreviousCheckup(rec);
    const deltas = prev ? computeAllDeltas(rec, prev) : {};

    const lines = [
      '*HASIL PEMERIKSAAN KESEHATAN PASIEN*',
      '*' + String(prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase() + '*',
      [prof.alamat_usaha, prof.kota].filter(Boolean).join(', '),
      prof.no_sia ? ('SIA: ' + prof.no_sia) : '',
      '--------------------------------',
      'No. Cek   : *' + (rec.id_periksa || '-') + '*',
      'Tanggal   : ' + (S().formatTgl ? S().formatTgl(rec.tanggal) : String(rec.tanggal || '').slice(0, 16)),
      'Pasien    : *' + (rec.nama_pasien || '-') + '* (' + (_normGenderPem(rec.jenis_kelamin) === 'P' ? 'Perempuan' : 'Laki-laki') + (rec.usia_tahun ? ', ' + rec.usia_tahun + ' th' : '') + ')',
      stEval.imt_bmi ? ('BB / TB   : ' + (rec.berat_badan ? rec.berat_badan + ' kg' : '-') + ' / ' + (rec.tinggi_badan ? rec.tinggi_badan + ' cm' : '-') + ' (IMT ' + stEval.imt_bmi + ' - ' + metaStatusBadge(stEval.status_bmi).label + ')') : '',
      '--------------------------------'
    ].filter(Boolean);

    let idxNum = 1;
    if (_hasValidBpPem(rec)) {
      const tdDelta = deltas.tensi ? (' _(vs lalu ' + deltas.tensi.prevText + ': ' + deltas.tensi.text + ')_') : '';
      const nadiVal = Number(rec.nadi_bpm || 0);
      const nadiStTxt = (stEval.status_nadi && stEval.status_nadi !== 'NORMAL') ? (' [' + metaStatusBadge(stEval.status_nadi).label + ']') : '';
      lines.push('*' + (idxNum++) + '. Tekanan Darah (Tensi)*');
      lines.push('   Hasil  : *' + rec.tensi_sistol + '/' + rec.tensi_diastol + ' mmHg*' + (nadiVal > 0 ? (' | Nadi: ' + nadiVal + ' bpm' + nadiStTxt) : '') + (stEval.map_mmhg ? (' | MAP: ' + stEval.map_mmhg) : '') + tdDelta);
      lines.push('   Status : ' + metaStatusBadge(stTensi).label + ' _(Normal L/P <120/80 mmHg | Nadi 60-100 bpm)_');
    } else if (Number(rec.nadi_bpm || 0) > 0) {
      lines.push('*' + (idxNum++) + '. Denyut Nadi Istirahat*');
      lines.push('   Hasil  : *' + rec.nadi_bpm + ' bpm*');
      lines.push('   Status : ' + metaStatusBadge(stEval.status_nadi || 'NORMAL').label + ' _(Normal L/P 60-100 bpm)_');
    }

    if (Number(rec.gula_darah || 0) > 0) {
      const gj = stEval.gula_jenis || 'GDS';
      const refGula = 'Normal ' + getGulaRefLabel(gj);
      const gDelta = deltas.gula ? (' _(vs lalu ' + deltas.gula.prev + ': ' + deltas.gula.text + ')_') : '';
      lines.push('*' + (idxNum++) + '. Gula Darah (' + gj + ')*');
      lines.push('   Hasil  : *' + rec.gula_darah + ' mg/dL*' + gDelta);
      lines.push('   Status : ' + metaStatusBadge(stGula).label + ' _(' + refGula + ')_');
    }

    if (Number(rec.kolesterol_total || 0) > 0) {
      const kDelta = deltas.kolesterol ? (' _(vs lalu ' + deltas.kolesterol.prev + ': ' + deltas.kolesterol.text + ')_') : '';
      const refKol = stEval.is_youth_lipid ? 'Optimal Usia <20th <170 mg/dL' : 'Normal L/P <200 mg/dL';
      lines.push('*' + (idxNum++) + '. Kolesterol Total*');
      lines.push('   Hasil  : *' + rec.kolesterol_total + ' mg/dL*' + kDelta);
      lines.push('   Status : ' + metaStatusBadge(stKol).label + ' _(' + refKol + ')_');
    }

    if (Number(rec.asam_urat || 0) > 0) {
      const refAu = stEval.jenis_kelamin === 'P' ? 'Wanita Normal 2.4-6.0 mg/dL' : 'Pria Normal 3.4-7.0 mg/dL';
      const auDelta = deltas.asam_urat ? (' _(vs lalu ' + deltas.asam_urat.prev + ': ' + deltas.asam_urat.text + ')_') : '';
      lines.push('*' + (idxNum++) + '. Asam Urat*');
      lines.push('   Hasil  : *' + rec.asam_urat + ' mg/dL*' + auDelta);
      lines.push('   Status : ' + metaStatusBadge(stAu).label + ' _(' + refAu + ')_');
    }

    if ((rec.tingkat_risiko || stEval.tingkat_risiko) === 'KRISIS_RUJUK') {
      lines.push('--------------------------------');
      lines.push('*PERINGATAN MEDIS PENTING:* Hasil memerlukan konsultasi / pemeriksaan dokter segera.');
      if (stEval.red_flag_reasons && stEval.red_flag_reasons.length) {
        lines.push('Alasan: ' + stEval.red_flag_reasons.join(' '));
      }
    }
    if (rec.riwayat_terapi) {
      lines.push('Terapi Saat Ini : ' + rec.riwayat_terapi);
    }
    if (rec.keluhan_catatan) {
      lines.push('--------------------------------');
      lines.push('Catatan   : ' + rec.keluhan_catatan);
    }
    if (rec.saran_apoteker) {
      lines.push('Saran Apoteker : _' + rec.saran_apoteker + '_');
    }
    if (rec.tgl_kontrol) {
      lines.push('*Jadwal Kontrol Ulang : ' + rec.tgl_kontrol + '*');
    }
    lines.push('--------------------------------');
    lines.push('Petugas   : ' + (rec.petugas || 'Apoteker / Tim Farmasi'));
    lines.push('_Simpan pesan ini sebagai arsip riwayat kesehatan Anda. Konsultasi obat GRATIS bersama Apoteker kami._');
    lines.push('_*Catatan Resmi (Permenkes No. 73/2016):* Skrining kesehatan POCT & pemantauan kepatuhan terapi obat di apotek, bukan diagnosa medis mutlak pengganti dokter._');
    return lines.join('\n');
  }

  function buildKontrolReminderWaText(r) {
    const rec = r || {};
    const prof = (S().getStoreProfile && S().getStoreProfile()) || {};
    const tglK = rec.tgl_kontrol || _todayIso();
    return [
      '*PENGINGAT JADWAL KONTROL KESEHATAN*',
      '*' + String(prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase() + '*',
      'Halo Bpk/Ibu *' + (rec.nama_pasien || 'Pasien') + '*,',
      'Mengingatkan jadwal kontrol ulang pemeriksaan kesehatan Anda pada *' + tglK + '*.',
      '',
      'Pemeriksaan sebelumnya (' + (_toLocalYmd(rec.tanggal) || String(rec.tanggal || '').slice(0, 10)) + '):',
      (_hasValidBpPem(rec) ? ('- Tensi: ' + rec.tensi_sistol + '/' + rec.tensi_diastol + ' mmHg') : ''),
      (rec.gula_darah ? ('- Gula Darah (' + (rec.gula_jenis || 'GDS') + '): ' + rec.gula_darah + ' mg/dL') : ''),
      (rec.kolesterol_total ? ('- Kolesterol Total: ' + rec.kolesterol_total + ' mg/dL') : ''),
      (rec.asam_urat ? ('- Asam Urat: ' + rec.asam_urat + ' mg/dL') : ''),
      '',
      'Silakan berkunjung kembali agar Apoteker kami dapat memantau perkembangan kesehatan Anda.',
      prof.wa_usaha ? ('Info & reservasi: WA ' + prof.wa_usaha) : ''
    ].filter((l) => l !== '').join('\n');
  }

  function buildAutoAdvice(rec) {
    const ev = evalPemeriksaanStatus(rec);
    const tips = [];
    if (ev.tingkat_risiko === 'KRISIS_RUJUK') {
      tips.push('[PRIORITAS RUJUK DOKTER] ' + ev.red_flag_reasons.join(' '));
    }
    const sistolNum = Number(rec.tensi_sistol || 0);
    const diastolNum = Number(rec.tensi_diastol || 0);
    if (ev.status_tensi && ev.status_tensi !== 'NORMAL') {
      if (ev.status_tensi === 'HIPOTENSI') {
        tips.push('Tensi rendah: cukupi cairan/air putih, istirahat cukup, hindari berdiri mendadak.');
      } else if (ev.status_tensi !== 'KRISIS_HIPERTENSI') {
        tips.push('Tensi di atas normal: kurangi garam (<1 sdt/hari) & gorengan, kelola stres, ukur ulang rutin & patuhi obat antihipertensi.');
      }
    }
    if (sistolNum >= 130 && diastolNum > 0 && diastolNum < 60) {
      tips.push('Tekanan nadi lebar (sistolik tinggi dengan diastolik <60 mmHg): hindari menurunkan tekanan darah secara mandiri tanpa evaluasi perfusi oleh dokter.');
    }
    if (ev.status_nadi && ev.status_nadi !== 'NORMAL') {
      if (ev.status_nadi === 'BRADIKARDIA' && Number(rec.nadi_bpm || 0) >= 45) {
        tips.push('Nadi <60 bpm: tanyakan apakah rutin olahraga berat atau konsumsi obat jantung (beta-blocker); evaluasi bila pusing/lemas.');
      } else if (ev.status_nadi === 'TAKIKARDIA' && Number(rec.nadi_bpm || 0) < 130) {
        tips.push('Nadi >100 bpm: istirahat 10 menit, hindari kafein berlebih & ukur ulang; konsultasikan bila menetap.');
      }
    }
    if (ev.status_gula && ev.status_gula !== 'NORMAL') {
      if (ev.status_gula === 'HIPOGLIKEMIA') {
        tips.push('Segera berikan asupan manis aman (15g karbohidrat cepat serap: air gula/permen) bila pasien sadar, cek ulang 15 menit & tinjau ulang dosis obat diabetes bersama dokter.');
      } else {
        tips.push('Gula darah meningkat (' + ev.gula_jenis + '): batasi gula/minuman manis & karbohidrat sederhana, perbanyak serat sayur & aktivitas fisik 150 menit/minggu' + (ev.status_gula === 'WASPADA' ? ', konfirmasi GDP/HbA1c.' : '.'));
      }
    }
    if (ev.status_kolesterol && ev.status_kolesterol !== 'NORMAL') {
      tips.push('Kolesterol tinggi: hindari santan kental, gorengan berulang, jeroan & daging berlemak; perbanyak serat larut & olahraga 30 menit/hari.');
    }
    if (ev.status_asam_urat && ev.status_asam_urat !== 'NORMAL') {
      if (ev.status_asam_urat === 'RENDAH') {
        tips.push('Asam urat di bawah rentang normal (' + (ev.jenis_kelamin === 'P' ? 'P: 2.4-6.0' : 'L: 3.4-7.0') + ' mg/dL): evaluasi asupan nutrisi & riwayat obat penurun urat.');
      } else {
        tips.push('Asam urat di atas normal (' + (ev.jenis_kelamin === 'P' ? 'P >6.0' : 'L >7.0') + ' mg/dL): batasi jeroan, emping/melinjo, alkohol & seafood; minum air putih min. 2L/hari (target terapi gout <6.0).');
      }
    }
    if (ev.status_bmi === 'OVERWEIGHT' || ev.status_bmi === 'OBESITAS') {
      tips.push('IMT ' + ev.imt_bmi + ' (' + metaStatusBadge(ev.status_bmi).label + ' Kemenkes RI): atur defisit kalori bertahap, jaga lingkar perut (' + (ev.jenis_kelamin === 'P' ? 'P <80 cm' : 'L <90 cm') + ') & aktivitas aerobik.');
    } else if (ev.bmi_asia_warn) {
      tips.push('IMT ' + ev.imt_bmi + ' normal Kemenkes (18.5-25.0), namun memasuki ambang waspada Asia-Pasifik (>=23.0): jaga porsi makan & lingkar perut.');
    } else if (ev.status_bmi === 'KURUS') {
      tips.push('IMT ' + ev.imt_bmi + ' (<18.5 BB Kurang): tingkatkan asupan protein & gizi seimbang.');
    }
    if (!tips.length) {
      return 'Seluruh parameter yang diperiksa berada dalam rentang normal (' + (ev.jenis_kelamin === 'P' ? 'Perempuan' : 'Laki-laki') + '). Pertahankan pola makan seimbang, hidrasi cukup & cek rutin berkala.';
    }
    return tips.join(' ');
  }

  global.togglePemeriksaanClinicalMatrix = () => {
    showClinicalMatrix = !showClinicalMatrix;
    global.renderActiveView();
  };

  global.setPemeriksaanTab = (t) => {
    S().AppState.subTabs.pemeriksaan = t || 'semua';
    S().AppState.activeSubTab = S().AppState.subTabs.pemeriksaan;
    if (typeof global.syncNavHighlight === 'function') global.syncNavHighlight();
    global.renderActiveView();
  };

  let _pemSearchTimer = null;
  global.setPemeriksaanSearch = (val) => {
    searchQ = String(val || '');
    if (_pemSearchTimer) clearTimeout(_pemSearchTimer);
    _pemSearchTimer = setTimeout(() => {
      _pemSearchTimer = null;
      const el = document.activeElement;
      const wasSearch = el && el.id === 'pemSearchInput';
      const selStart = wasSearch ? el.selectionStart : null;
      global.renderActiveView();
      if (wasSearch) {
        const nextEl = document.getElementById('pemSearchInput');
        if (nextEl) {
          nextEl.focus();
          if (selStart !== null) {
            try { nextEl.setSelectionRange(selStart, selStart); } catch (_) {}
          }
        }
      }
    }, 200);
  };

  global.setPemeriksaanFilter = (mode) => {
    filterMode = mode || 'SEMUA';
    global.renderActiveView();
  };

  global.resetPemeriksaanFilter = () => {
    searchQ = '';
    filterMode = 'SEMUA';
    global.renderActiveView();
  };

  function getFilteredRecords(subTab) {
    const all = (S().AppState.pemeriksaanPasien || []).slice().sort(_comparePemDesc);
    const q = searchQ.trim().toLowerCase();
    const todayIso = _todayIso();

    return all.filter((r) => {
      if (subTab === 'tensi' && !_hasValidBpPem(r)) return false;
      if (subTab === 'gula' && !(Number(r.gula_darah || 0) > 0)) return false;
      if (subTab === 'kolesterol' && !(Number(r.kolesterol_total || 0) > 0)) return false;
      if (subTab === 'asam_urat' && !(Number(r.asam_urat || 0) > 0)) return false;

      if (q) {
        const hay = [r.id_periksa, r.id_member, r.nama_pasien, r.no_wa, r.riwayat_terapi, r.keluhan_catatan, r.saran_apoteker, r.petugas].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (filterMode === 'KRISIS') {
        const ev = evalPemeriksaanStatus(r);
        if ((r.tingkat_risiko || ev.tingkat_risiko) !== 'KRISIS_RUJUK') return false;
      } else if (filterMode === 'WASPADA' && !isAbnormalRow(r)) {
        return false;
      } else if (filterMode === 'HARI_INI' && _toLocalYmd(r.tanggal) !== todayIso) {
        return false;
      } else if (filterMode === 'KONTROL_DEKAT') {
        if (!r.tgl_kontrol) return false;
        const diff = _calcDiffDays(todayIso, r.tgl_kontrol);
        if (diff === null || diff > 7) return false;
      } else if (filterMode === 'BELUM_WA' && (String(r.wa_terkirim || 'BELUM').indexOf('TERKIRIM') === 0 || String(r.wa_terkirim || '').indexOf('ANTRIAN') === 0)) {
        return false;
      } else if (filterMode === 'TERKIRIM_WA' && String(r.wa_terkirim || '').indexOf('TERKIRIM') !== 0 && String(r.wa_terkirim || '').indexOf('ANTRIAN') !== 0) {
        return false;
      }
      return true;
    });
  }

  function renderSpecializedKpiStrip(allRows, subTab) {
    const todayIso = _todayIso();
    const todayCount = allRows.filter((r) => _toLocalYmd(r.tanggal) === todayIso).length;
    const waSentCount = allRows.filter((r) => String(r.wa_terkirim || '').indexOf('TERKIRIM') === 0 || String(r.wa_terkirim || '').indexOf('ANTRIAN') === 0).length;
    const krisisCount = allRows.filter((r) => (r.tingkat_risiko || evalPemeriksaanStatus(r).tingkat_risiko) === 'KRISIS_RUJUK').length;
    const kontrolDue = allRows.filter((r) => {
      if (!r.tgl_kontrol) return false;
      const d = _calcDiffDays(todayIso, r.tgl_kontrol);
      return d !== null && d <= 7;
    }).length;

    if (subTab === 'semua') {
      const tensiHigh = allRows.filter((r) => Number(r.tensi_sistol || 0) >= 130 || Number(r.tensi_diastol || 0) >= 80).length;
      const gulaHigh = allRows.filter((r) => {
        const sg = r.status_gula || evalPemeriksaanStatus(r).status_gula;
        return sg && sg !== 'NORMAL';
      }).length;
      const lipidAuHigh = allRows.filter((r) => {
        const ev = (r.status_kolesterol && r.status_asam_urat) ? r : evalPemeriksaanStatus(r);
        const sk = r.status_kolesterol || ev.status_kolesterol;
        const sa = r.status_asam_urat || ev.status_asam_urat;
        return (sk && sk !== 'NORMAL') || (sa && sa !== 'NORMAL');
      }).length;
      return `<div class="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <div class="ons-glance-tile min-w-0">
          <span class="block text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Total Pemeriksaan</span>
          <div class="ons-cockpit-val text-base sm:text-xl font-extrabold font-mono-num mt-1.5 tracking-tight break-words text-blue-700 dark:text-sky-400">${allRows.length} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">pasien</span></div>
        </div>
        <div class="ons-glance-tile min-w-0 cursor-pointer" onclick="window.setPemeriksaanFilter('KRISIS')" title="Filter pasien kritis rujukan dokter">
          <span class="block text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Kritis / Rujuk</span>
          <div class="ons-cockpit-val text-base sm:text-xl font-extrabold font-mono-num mt-1.5 tracking-tight break-words ${krisisCount > 0 ? 'text-red-600' : 'text-emerald-600'}">${krisisCount} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">pasien</span></div>
        </div>
        <div class="ons-glance-tile min-w-0 cursor-pointer" onclick="window.setPemeriksaanTab('tensi')" title="Buka sub-tab Cek Tensi Darah">
          <span class="block text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Tensi Waspada</span>
          <div class="ons-cockpit-val text-base sm:text-xl font-extrabold font-mono-num mt-1.5 tracking-tight break-words text-amber-600">${tensiHigh} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">pasien</span></div>
        </div>
        <div class="ons-glance-tile min-w-0 cursor-pointer" onclick="window.setPemeriksaanTab('gula')" title="Buka sub-tab Cek Gula Darah">
          <span class="block text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Metabolik Pantau</span>
          <div class="ons-cockpit-val text-base sm:text-xl font-extrabold font-mono-num mt-1.5 tracking-tight break-words text-slate-900 dark:text-white">${gulaHigh} <span class="text-xs font-normal opacity-75">/ ${lipidAuHigh} AU</span></div>
        </div>
        <div class="ons-glance-tile min-w-0 cursor-pointer" onclick="window.setPemeriksaanFilter('KONTROL_DEKAT')" title="Filter pasien jadwal kontrol dekat">
          <span class="block text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Kontrol &le;7 Hari</span>
          <div class="ons-cockpit-val text-base sm:text-xl font-extrabold font-mono-num mt-1.5 tracking-tight break-words text-blue-700 dark:text-sky-400">${kontrolDue} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">pasien</span></div>
        </div>
        <div class="ons-glance-tile min-w-0 cursor-pointer" onclick="window.setPemeriksaanFilter('TERKIRIM_WA')" title="Filter pasien yang sudah menerima hasil WA">
          <span class="block text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Terkirim ke WA</span>
          <div class="ons-cockpit-val text-base sm:text-xl font-extrabold font-mono-num mt-1.5 tracking-tight break-words text-emerald-600">${waSentCount} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">pasien</span></div>
        </div>
      </div>`;
    }

    const metricConfig = {
      tensi: {
        title: 'Tensi Darah',
        rows: allRows.filter(_hasValidBpPem),
        avgFn: (arr) => arr.length ? (Math.round(arr.reduce((s, r) => s + Number(r.tensi_sistol), 0) / arr.length) + '/' + Math.round(arr.reduce((s, r) => s + Number(r.tensi_diastol), 0) / arr.length) + ' mmHg') : '-',
        normFn: (r) => (r.status_tensi || evalPemeriksaanStatus(r).status_tensi) === 'NORMAL',
        highFn: (r) => ['HIPERTENSI_1', 'HIPERTENSI_2', 'KRISIS_HIPERTENSI'].includes(r.status_tensi || evalPemeriksaanStatus(r).status_tensi),
        maxFn: (arr) => {
          if (!arr.length) return '-';
          const top = arr.slice().sort((a, b) => Number(b.tensi_sistol) - Number(a.tensi_sistol))[0];
          return top.tensi_sistol + '/' + top.tensi_diastol;
        },
        deltaKey: 'tensi'
      },
      gula: {
        title: 'Gula Darah',
        rows: allRows.filter((r) => Number(r.gula_darah || 0) > 0),
        avgFn: (arr) => arr.length ? (Math.round(arr.reduce((s, r) => s + Number(r.gula_darah), 0) / arr.length) + ' mg/dL') : '-',
        normFn: (r) => (r.status_gula || evalPemeriksaanStatus(r).status_gula) === 'NORMAL',
        highFn: (r) => ['WASPADA', 'TINGGI', 'HIPOGLIKEMIA'].includes(r.status_gula || evalPemeriksaanStatus(r).status_gula),
        maxFn: (arr) => arr.length ? (Math.max(...arr.map((r) => Number(r.gula_darah || 0))) + ' mg/dL') : '-',
        deltaKey: 'gula'
      },
      kolesterol: {
        title: 'Kolesterol Total',
        rows: allRows.filter((r) => Number(r.kolesterol_total || 0) > 0),
        avgFn: (arr) => arr.length ? (Math.round(arr.reduce((s, r) => s + Number(r.kolesterol_total), 0) / arr.length) + ' mg/dL') : '-',
        normFn: (r) => (r.status_kolesterol || evalPemeriksaanStatus(r).status_kolesterol) === 'NORMAL',
        highFn: (r) => ['BATAS_TINGGI', 'TINGGI'].includes(r.status_kolesterol || evalPemeriksaanStatus(r).status_kolesterol),
        maxFn: (arr) => arr.length ? (Math.max(...arr.map((r) => Number(r.kolesterol_total || 0))) + ' mg/dL') : '-',
        deltaKey: 'kolesterol'
      },
      asam_urat: {
        title: 'Asam Urat',
        rows: allRows.filter((r) => Number(r.asam_urat || 0) > 0),
        avgFn: (arr) => arr.length ? ((arr.reduce((s, r) => s + Number(r.asam_urat), 0) / arr.length).toFixed(1) + ' mg/dL') : '-',
        normFn: (r) => (r.status_asam_urat || evalPemeriksaanStatus(r).status_asam_urat) === 'NORMAL',
        highFn: (r) => (r.status_asam_urat || evalPemeriksaanStatus(r).status_asam_urat) === 'TINGGI',
        maxFn: (arr) => arr.length ? (Math.max(...arr.map((r) => Number(r.asam_urat || 0))).toFixed(1) + ' mg/dL') : '-',
        deltaKey: 'asam_urat'
      }
    };

    const cfg = metricConfig[subTab] || metricConfig.tensi;
    const subRows = cfg.rows;
    const normalCnt = subRows.filter(cfg.normFn).length;
    const pctNormal = subRows.length ? Math.round((normalCnt / subRows.length) * 100) : 0;
    const highCnt = subRows.filter(cfg.highFn).length;
    const membaikCnt = subRows.filter((r) => {
      const p = getPreviousCheckup(r);
      const d = p ? computeAllDeltas(r, p)[cfg.deltaKey] : null;
      return d && d.tone === 'good';
    }).length;

    return `<div class="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
      <div class="ons-glance-tile min-w-0">
        <span class="block text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Total Cek ${cfg.title}</span>
        <div class="ons-cockpit-val text-base sm:text-xl font-extrabold font-mono-num mt-1.5 tracking-tight break-words text-blue-700 dark:text-sky-400">${subRows.length} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">rekam</span></div>
      </div>
      <div class="ons-glance-tile min-w-0">
        <span class="block text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Rata-Rata Terukur</span>
        <div class="ons-cockpit-val text-base sm:text-xl font-extrabold font-mono-num mt-1.5 tracking-tight break-words text-slate-900 dark:text-white">${cfg.avgFn(subRows)}</div>
      </div>
      <div class="ons-glance-tile min-w-0">
        <span class="block text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Target Normal</span>
        <div class="ons-cockpit-val text-base sm:text-xl font-extrabold font-mono-num mt-1.5 tracking-tight break-words text-emerald-600">${pctNormal}%</div>
      </div>
      <div class="ons-glance-tile min-w-0 cursor-pointer" onclick="window.setPemeriksaanFilter('WASPADA')" title="Filter data yang perlu pantau atau tinggi">
        <span class="block text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Perlu Pantau / Tinggi</span>
        <div class="ons-cockpit-val text-base sm:text-xl font-extrabold font-mono-num mt-1.5 tracking-tight break-words text-red-600">${highCnt} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">pasien</span></div>
      </div>
      <div class="ons-glance-tile min-w-0">
        <span class="block text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Membaik vs Cek Lalu</span>
        <div class="ons-cockpit-val text-base sm:text-xl font-extrabold font-mono-num mt-1.5 tracking-tight break-words text-emerald-600">${membaikCnt} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">pasien</span></div>
      </div>
      <div class="ons-glance-tile min-w-0 cursor-pointer" onclick="window.setPemeriksaanFilter('KONTROL_DEKAT')" title="Filter jadwal kontrol <= 7 hari">
        <span class="block text-xs font-bold uppercase tracking-wider" style="color:var(--ons-text-soft)">Jadwal Kontrol &le;7H</span>
        <div class="ons-cockpit-val text-base sm:text-xl font-extrabold font-mono-num mt-1.5 tracking-tight break-words text-amber-600">${kontrolDue} <span class="text-xs font-semibold" style="color:var(--ons-text-soft)">pasien</span></div>
      </div>
    </div>`;
  }

  function renderGuidanceBanner(subTab) {
    if (subTab === 'semua') {
      const matrixRows = [
        { param: 'Tekanan Darah (PERKI / INA-SH)', male: '< 120 / < 80 mmHg', female: '< 120 / < 80 mmHg (sama)', diff: false, warn: 'Normal-Tinggi 120–129/<80 • HT Thp 1: 130–139/80–89 • HT Klinik: ≥140/90 • Krisis IGD: ≥180/120 | Rendah: <90/60' },
        { param: 'Denyut Nadi Istirahat (AHA)', male: '60 – 100 bpm', female: '60 – 100 bpm (sama)', diff: false, warn: 'Bradikardia <60 bpm (atlet bugar bisa 40–60) • Takikardia >100 bpm • Kritis <45 atau ≥130 bpm' },
        { param: 'Gula Darah Puasa (GDP ≥8 jam)', male: '70 – 99 mg/dL', female: '70 – 99 mg/dL (sama)', diff: false, warn: 'Prediabetes (GDPT): 100–125 • Diabetes: ≥126 • Hipoglikemia: <70 (Berat <54) • Kritis: ≥300 mg/dL' },
        { param: 'Gula Sewaktu (GDS) & 2 Jam PP', male: '< 140 mg/dL (70–139)', female: '< 140 mg/dL (sama*)', diff: false, warn: 'Waspada / Prediabetes (TGT): 140–199 • Suspek DM: ≥200 • *Hamil ikut target khusus dokter Sp.OG' },
        { param: 'Kolesterol Total & Profil Lipid', male: '< 200 mg/dL | HDL ≥ 40', female: '< 200 mg/dL | HDL ≥ 50', diff: true, warn: 'Batas Tinggi: 200–239 • Tinggi: ≥240 (<20 th: Optimal <170) • LDL <100, TG <150 (Pascamenopause perlu rutin)' },
        { param: 'Asam Urat Darah (Kemenkes / IRA)', male: '3.4 – 7.0 mg/dL', female: '2.4 – 6.0 mg/dL', diff: true, warn: 'Hiperurisemia: Pria >7.0 | Wanita >6.0 mg/dL • Target terapi pasien Gout (IRA): <6.0 mg/dL (<5.0 bila tofus)' },
        { param: 'IMT & Lingkar Perut (Kemenkes RI)', male: 'IMT 18.5–25.0 | LP < 90 cm', female: 'IMT 18.5–25.0 | LP < 80 cm', diff: true, warn: 'Kurus <18.5 • Gemuk Ringan 25.1–27.0 • Obesitas >27.0 (Asia-Pasifik waspada ≥23.0, obesitas ≥25.0)' }
      ];
      return `<div class="ons-card p-4 sm:p-5 text-xs space-y-3 rounded-2xl shadow-sm border" style="border-color:var(--ons-border)">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-extrabold text-sm" style="color:var(--ons-text-main)">Ambang Rujukan Laboratorium POCT</span>
            ${S().infoTooltip('Standar nilai rujukan Kemenkes RI P2PTM, PERKI, PERKENI, & IRA (Laki-laki vs Perempuan).')}
          </div>
          <button type="button" onclick="window.togglePemeriksaanClinicalMatrix()" class="ons-btn ons-btn-ghost text-xs py-1 px-3 rounded-xl border">${showClinicalMatrix ? 'Sembunyikan Tabel Acuan' : 'Tampilkan Tabel Acuan L/P'}</button>
        </div>
        ${showClinicalMatrix ? `<div class="ons-table-wrap rounded-xl border" style="border-color:var(--ons-border)">
          <table class="ons-table text-xs">
            <thead>
              <tr>
                <th>Pemeriksaan / Pedoman</th>
                <th>Normal Laki-laki (L)</th>
                <th>Normal Perempuan (P)</th>
                <th>Batas Waspada, Tinggi &amp; Rujukan Klinis</th>
              </tr>
            </thead>
            <tbody>
              ${matrixRows.map((row) => `<tr>
                <td class="font-bold">${S().esc(row.param)} ${row.diff ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 text-xs font-bold">Beda L/P</span>' : ''}</td>
                <td class="font-mono-num font-bold text-emerald-700 dark:text-emerald-300">${S().esc(row.male)}</td>
                <td class="font-mono-num font-bold text-emerald-700 dark:text-emerald-300">${S().esc(row.female)}</td>
                <td style="color:var(--ons-text-soft)">${S().esc(row.warn)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>` : ''}
      </div>`;
    }

    const info = {
      tensi: {
        title: 'Ambang Rujukan Tekanan Darah & Nadi (PERKI / AHA)',
        items: [
          { lbl: 'Normal / Optimal (L & P)', rng: '< 120 / < 80 mmHg', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
          { lbl: 'Meningkat (Elevated)', rng: '120–129 / < 80 mmHg', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
          { lbl: 'Pra-HT / Thp 1 (AHA)', rng: '130–139 / 80–89 mmHg', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
          { lbl: 'Hipertensi Klinik (INA-SH)', rng: '≥ 140 / ≥ 90 mmHg', cls: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30' },
          { lbl: 'Nadi Normal (L & P)', rng: '60 – 100 bpm', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
          { lbl: 'KRISIS (IGD) / Hipotensi', rng: '≥180/120 | Rendah <90/60', cls: 'bg-red-600 text-white border-red-700' }
        ]
      },
      gula: {
        title: 'Ambang Rujukan Gula Darah (PERKENI / Kemenkes)',
        items: [
          { lbl: 'GDP Normal (Puasa ≥8j)', rng: '70 – 99 mg/dL', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
          { lbl: 'GDS & 2 Jam PP Normal', rng: '70 – 139 mg/dL (<140)', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
          { lbl: 'Prediabetes (GDPT / TGT)', rng: 'GDP 100–125 | GDS/2JPP 140–199', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
          { lbl: 'Suspek DM / Tinggi', rng: 'GDP ≥ 126 | GDS/2JPP ≥ 200', cls: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30' },
          { lbl: 'Hipoglikemia / Kritis ≥300', rng: '< 70 mg/dL (Berat <54)', cls: 'bg-red-600 text-white border-red-700' }
        ]
      },
      kolesterol: {
        title: 'Ambang Rujukan Kolesterol & Profil Lipid (Kemenkes / PERKI)',
        items: [
          { lbl: 'Normal Dewasa L & P (≥20th)', rng: '< 200 mg/dL', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
          { lbl: 'Optimal Anak/Remaja (<20th)', rng: '< 170 mg/dL', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
          { lbl: 'Ambang Batas Tinggi', rng: '200 – 239 mg/dL (Remaja 170–199)', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
          { lbl: 'Tinggi (Hiperkolesterolemia)', rng: '≥ 240 mg/dL (Remaja ≥200)', cls: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30' },
          { lbl: 'HDL Baik (Beda L/P) & LDL/TG', rng: 'HDL: L ≥40 | P ≥50 · LDL <100 · TG <150', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' }
        ]
      },
      asam_urat: {
        title: 'Ambang Rujukan Asam Urat Darah (Kemenkes / IRA)',
        items: [
          { lbl: 'Normal Laki-laki (L)', rng: '3.4 – 7.0 mg/dL', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
          { lbl: 'Normal Perempuan (P)', rng: '2.4 – 6.0 mg/dL', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
          { lbl: 'Hiperurisemia (Tinggi)', rng: 'L > 7.0 | P > 6.0 mg/dL', cls: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30' },
          { lbl: 'Di Bawah Normal', rng: 'L < 3.4 | P < 2.4 mg/dL', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
          { lbl: 'Target Terapi Gout (IRA)', rng: '< 6.0 mg/dL (< 5.0 bila tofus)', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' }
        ]
      }
    };
    const cfg = info[subTab];
    if (!cfg) return '';
    return `<div class="ons-card p-4 text-xs rounded-2xl shadow-sm border" style="border-color:var(--ons-border)">
      <div class="font-bold mb-2.5 text-sm" style="color:var(--ons-text-main)">${S().esc(cfg.title)}</div>
      <div class="flex flex-wrap gap-2">
        ${cfg.items.map((it) => `<div class="px-3 py-1.5 rounded-xl border font-medium ${it.cls}"><b>${S().esc(it.lbl)}:</b> <span class="font-mono-num">${S().esc(it.rng)}</span></div>`).join('')}
      </div>
    </div>`;
  }

  function renderParamChip(valText, statusCode, deltaObj, unit) {
    if (!valText) return `<span class="text-xs opacity-40">-</span>`;
    const m = metaStatusBadge(statusCode);
    return `<div class="inline-flex flex-col gap-0.5">
      <span class="font-mono-num font-bold text-xs">${S().esc(valText)}</span>
      <span class="px-1.5 py-0.5 rounded border text-xs font-bold w-fit ${m.hex}">${S().esc(m.label)}</span>
      ${deltaObj ? renderDeltaChip(deltaObj, unit) : ''}
    </div>`;
  }

  function _isPemUserClinicalMasked() {
    const st = (S() && S().AppState) || {};
    const role = S().getRole ? S().getRole() : '';
    if (role === 'Pemilik' || role === 'APJ') return false;
    if (st.pemeriksaanClinicallyMasked === true) return true;
    if (S().canSeeFinancialCost && S().canSeeFinancialCost()) return false;
    if (S().canAccessView) return !S().canAccessView('klinis');
    return true;
  }

  function _isPemRecEditBlocked(rec) {
    if (!rec || !_isPemUserClinicalMasked()) return false;
    const st = (S() && S().AppState) || {};
    return Boolean(
      rec._clinical_masked
      || st.pemeriksaanClinicallyMasked === true
      || String(rec.saran_apoteker || '').trim()
      || String(rec.riwayat_terapi || '').trim()
      || String(rec.keluhan_catatan || '').trim()
    );
  }

  function _isPemEditingMaskedClinicalFields() {
    if (!_isPemUserClinicalMasked()) return false;
    const idEl = typeof document !== 'undefined' ? document.getElementById('chkIdPeriksa') : null;
    const idVal = idEl ? String(idEl.value || '').trim() : '';
    return Boolean(idVal && !idVal.startsWith('CHK-DRAFT'));
  }

  function renderPemeriksaanView() {
    const st = S().AppState;
    const subTab = st.subTabs.pemeriksaan || 'semua';
    const allRows = st.pemeriksaanPasien || [];
    const list = getFilteredRecords(subTab);
    const todayIso = _todayIso();
    const isSupv = S().canSeeFinancialCost();
    const canClinicalSoap = S().canAccessView ? S().canAccessView('klinis') : isSupv;
    const canRegisterMemberPem = S().canAccessView ? (S().canAccessView('klinis') || S().canAccessView('pemeriksaan') || S().canAccessView('obat')) : true;

    const focusLabels = {
      semua: 'Paket Lengkap 4-in-1',
      tensi: 'Cek Tensi Darah',
      gula: 'Cek Gula Darah',
      kolesterol: 'Cek Kolesterol',
      asam_urat: 'Cek Asam Urat'
    };

    const visitCountMap = {};
    allRows.forEach((row) => {
      const k = getPatientKey(row);
      if (k) visitCountMap[k] = (visitCountMap[k] || 0) + 1;
    });

    const hasActiveFilter = !!(searchQ.trim() || filterMode !== 'SEMUA');

    const tensiCount = allRows.filter(_hasValidBpPem).length;
    const gulaCount = allRows.filter((r) => Number(r.gula_darah || 0) > 0).length;
    const kolesterolCount = allRows.filter((r) => Number(r.kolesterol_total || 0) > 0).length;
    const asamUratCount = allRows.filter((r) => Number(r.asam_urat || 0) > 0).length;

    // 1. Executive Sub-Menu Header Navigation (Cockpit Bar)
    const subTabHeader = `
      <div class="ons-dash-tab-nav ons-view-enter" role="tablist" aria-label="Sub-Menu Pelayanan Klinik">
        <div class="ons-dash-tab-nav-inner flex flex-wrap items-center gap-1.5">
          <button type="button" onclick="window.setPemeriksaanTab('semua')" class="ons-dash-tab-btn ${subTab === 'semua' ? 'is-active' : ''}">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
            <span>Semua Pemeriksaan</span>
            <span class="ml-1 px-1.5 py-0.5 rounded-full text-xs font-bold ${subTab === 'semua' ? 'bg-white/25 text-white' : 'bg-blue-600/15 text-blue-600'} font-mono-num">${allRows.length}</span>
          </button>
          <button type="button" onclick="window.setPemeriksaanTab('tensi')" class="ons-dash-tab-btn ${subTab === 'tensi' ? 'is-active' : ''}">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
            <span>Cek Tensi Darah</span>
            <span class="ml-1 px-1.5 py-0.5 rounded-full text-xs font-bold ${subTab === 'tensi' ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'} font-mono-num">${tensiCount}</span>
          </button>
          <button type="button" onclick="window.setPemeriksaanTab('gula')" class="ons-dash-tab-btn ${subTab === 'gula' ? 'is-active' : ''}">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>
            <span>Cek Gula Darah</span>
            <span class="ml-1 px-1.5 py-0.5 rounded-full text-xs font-bold ${subTab === 'gula' ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'} font-mono-num">${gulaCount}</span>
          </button>
          <button type="button" onclick="window.setPemeriksaanTab('kolesterol')" class="ons-dash-tab-btn ${subTab === 'kolesterol' ? 'is-active' : ''}">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg>
            <span>Cek Kolesterol</span>
            <span class="ml-1 px-1.5 py-0.5 rounded-full text-xs font-bold ${subTab === 'kolesterol' ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'} font-mono-num">${kolesterolCount}</span>
          </button>
          <button type="button" onclick="window.setPemeriksaanTab('asam_urat')" class="ons-dash-tab-btn ${subTab === 'asam_urat' ? 'is-active' : ''}">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>
            <span>Cek Asam Urat</span>
            <span class="ml-1 px-1.5 py-0.5 rounded-full text-xs font-bold ${subTab === 'asam_urat' ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'} font-mono-num">${asamUratCount}</span>
          </button>
        </div>
      </div>`;

    // 2. Executive Sub-Hero Banner (Contextual per Sub-Menu)
    const pemTooltipText = subTab === 'tensi'
      ? 'Pencatatan Tensi Darah, MAP, Pulse Pressure, & Nadi sesuai panduan PERKI/INA-SH dengan kirim hasil WA otomatis.'
      : (subTab === 'gula'
        ? 'Pencatatan Glukosa Darah (GDS/GDP/GD2PP) sesuai standar PERKENI dengan deteksi risiko & reminder kontrol WA.'
        : (subTab === 'kolesterol'
          ? 'Pencatatan Kolesterol Total POCT dengan evaluasi batas normal & tindak lanjut konseling apoteker.'
          : (subTab === 'asam_urat'
            ? 'Pencatatan Asam Urat (Uric Acid) sesuai batas normal L/P dengan notifikasi WhatsApp pasien.'
            : 'Layanan Point-of-Care Testing (POCT) apotek: Tensi, Gula Darah, Kolesterol, Asam Urat, IMT, serta riwayat tren & WA pasien.')));
    const subHeroBanner = `
      <div class="ons-subhero-banner is-pemeriksaan">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3.5 min-w-0">
            <div class="w-12 h-12 rounded-2xl bg-cyan-600/10 text-cyan-600 border border-cyan-600/20 flex items-center justify-center shrink-0 shadow-sm">
              ${subTab === 'tensi' ? `<svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>` :
                (subTab === 'gula' ? `<svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>` :
                (subTab === 'kolesterol' ? `<svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="4.93" y1="4.93" x2="9.17" y2="9.17"/><line x1="14.83" y1="14.83" x2="19.07" y2="19.07"/></svg>` :
                (subTab === 'asam_urat' ? `<svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><polyline points="9 11 12 14 22 4"/></svg>` :
                `<svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`)))}
            </div>
            <div class="min-w-0">
              <h2 class="text-lg sm:text-xl font-extrabold" style="color:var(--ons-text-main)"><span class="inline-flex items-center gap-2 flex-wrap"><span>${
                  subTab === 'tensi' ? 'Pemeriksaan Tekanan Darah (Tensi &amp; MAP)' :
                  (subTab === 'gula' ? 'Pemeriksaan Glukosa Darah (POCT)' :
                  (subTab === 'kolesterol' ? 'Pemeriksaan Kolesterol Total' :
                  (subTab === 'asam_urat' ? 'Pemeriksaan Asam Urat (Uric Acid)' :
                  'Pelayanan Klinik &amp; Pemeriksaan Pasien (POCT)')))
                }</span>${S().infoTooltip(pemTooltipText)}</span></h2>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="window.openCatatPemeriksaanModal ? window.openCatatPemeriksaanModal('${subTab}') : (window.catatPemeriksaan ? window.catatPemeriksaan('${subTab}') : null)" class="ons-btn ons-btn-primary text-xs font-bold shadow-sm">${
              subTab === 'tensi' ? '+ Catat Tensi Darah' :
              (subTab === 'gula' ? '+ Catat Gula Darah' :
              (subTab === 'kolesterol' ? '+ Catat Kolesterol' :
              (subTab === 'asam_urat' ? '+ Catat Asam Urat' :
              '+ Catat Pemeriksaan')))
            }</button>
            ${subTab !== 'semua' ? `<button type="button" onclick="window.openPemeriksaanModal('','semua')" class="ons-btn ons-btn-emerald text-xs px-3.5 py-1.5 rounded-xl font-bold shadow-sm" title="Mulai Pemeriksaan Paket Lengkap">+ Paket 4-in-1</button>` : ''}
            <div class="ons-dd-wrap">
              <button type="button" class="ons-btn ons-btn-ghost text-xs min-h-[40px] px-3 py-1.5 rounded-xl border font-semibold inline-flex items-center gap-1.5" style="border-color:var(--ons-border-strong)" aria-label="Menu Cetak, Ekspor, dan Sinkronisasi" onclick="window.toggleOnsDropdown(this, event)">
                <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>
                <span>Lainnya</span>
              </button>
              <div class="ons-dd-items hidden" role="menu">
                <button type="button" class="ons-float-item" role="menuitem" onclick="window.printRekapPemeriksaanA4()"><span>Cetak Rekap A4</span></button>
                <button type="button" class="ons-float-item" role="menuitem" onclick="window.exportPemeriksaanXlsx()"><span>Export Excel</span></button>
                <button type="button" class="ons-float-item" role="menuitem" onclick="window.bootLoadState(true)"><span>Sinkron Server</span></button>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    return `<div class="space-y-4 ons-view-enter">
      ${subTabHeader}
      ${subHeroBanner}
      ${renderSpecializedKpiStrip(allRows, subTab)}
      ${renderGuidanceBanner(subTab)}

      <!-- Toolbar Pencarian & Filter + Tabel Riwayat -->
      <div class="ons-card p-4 sm:p-5 space-y-3.5 rounded-2xl shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-2 w-full sm:flex-1 sm:min-w-0">
            <input id="pemSearchInput" type="text" value="${S().esc(searchQ)}" oninput="window.setPemeriksaanSearch(this.value)" class="ons-input w-full sm:w-64 text-xs rounded-xl" placeholder="Cari pasien, No. WA, terapi, atau kode cek..."/>
            <select onchange="window.setPemeriksaanFilter(this.value)" class="ons-select w-full sm:w-56 text-xs rounded-xl">
              <option value="SEMUA" ${filterMode === 'SEMUA' ? 'selected' : ''}>Semua Status Pemeriksaan</option>
              <option value="KRISIS" ${filterMode === 'KRISIS' ? 'selected' : ''}>Prioritas Kritis / Rujuk Dokter</option>
              <option value="WASPADA" ${filterMode === 'WASPADA' ? 'selected' : ''}>Perlu Perhatian / Tinggi</option>
              <option value="HARI_INI" ${filterMode === 'HARI_INI' ? 'selected' : ''}>Pemeriksaan Hari Ini</option>
              <option value="KONTROL_DEKAT" ${filterMode === 'KONTROL_DEKAT' ? 'selected' : ''}>Jadwal Kontrol &le; 7 Hari / Lewat</option>
              <option value="TERKIRIM_WA" ${filterMode === 'TERKIRIM_WA' ? 'selected' : ''}>Sudah Dikirim ke WA</option>
              <option value="BELUM_WA" ${filterMode === 'BELUM_WA' ? 'selected' : ''}>Belum Dikirim ke WA</option>
            </select>
            ${hasActiveFilter ? `<button onclick="window.resetPemeriksaanFilter()" class="ons-btn ons-btn-ghost text-xs min-h-[40px] py-1.5 px-3 rounded-xl border">Reset</button>` : ''}
          </div>
          <div class="text-xs" style="color:var(--ons-text-soft)">Menampilkan <b class="font-mono-num text-blue-600">${list.length}</b> catatan pemeriksaan tersimpan</div>
        </div>

        ${list.length === 0 ? `<div class="p-8 text-center rounded-2xl border border-dashed space-y-3" style="border-color:var(--ons-border);background:var(--ons-bg-subtle)">
          <div class="font-bold text-sm">Belum ada catatan pemeriksaan pada kategori / filter ini</div>
          <div class="text-xs" style="color:var(--ons-text-soft)">Klik tombol di bawah untuk mencatat hasil cek Tensi, Gula Darah, Kolesterol, atau Asam Urat pasien dan kirimkan salinannya ke WhatsApp mereka.</div>
          <div class="flex flex-wrap justify-center gap-2">
            ${hasActiveFilter ? `<button onclick="window.resetPemeriksaanFilter()" class="ons-btn ons-btn-ghost text-xs">Tampilkan Semua</button>` : ''}
            <button onclick="window.openPemeriksaanModal('','${S().escJs(subTab)}')" class="ons-btn ons-btn-primary text-xs">+ Mulai Pemeriksaan Pasien</button>
          </div>
        </div>` : (() => {
          const pemItemsMeta = list.map((r) => {
            const stEv = evalPemeriksaanStatus(r);
            const risk = metaRiskBadge(r.tingkat_risiko || stEv.tingkat_risiko);
            const prev = getPreviousCheckup(r);
            const deltas = prev ? computeAllDeltas(r, prev) : {};
            const pKey = getPatientKey(r);
            const visitCnt = pKey ? (visitCountMap[pKey] || 1) : 1;
            const hasWa = !!(S().normalizeWa62 && S().normalizeWa62(r.no_wa));
            const waSent = String(r.wa_terkirim || '').indexOf('TERKIRIM') === 0 || String(r.wa_terkirim || '').indexOf('ANTRIAN') === 0;
            const tensiTxt = _hasValidBpPem(r)
              ? (r.tensi_sistol + '/' + r.tensi_diastol + ' mmHg' + (Number(r.nadi_bpm || 0) > 0 ? ' · ' + r.nadi_bpm + ' bpm' : '')) : '';
            const gulaTxt = Number(r.gula_darah || 0) > 0 ? ((r.gula_jenis || 'GDS') + ': ' + r.gula_darah + ' mg/dL') : '';
            const kolTxt = Number(r.kolesterol_total || 0) > 0 ? (r.kolesterol_total + ' mg/dL') : '';
            const auTxt = Number(r.asam_urat || 0) > 0 ? (r.asam_urat + ' mg/dL') : '';
            const kontrolDays = r.tgl_kontrol ? _calcDiffDays(todayIso, r.tgl_kontrol) : null;
            const kontrolSoon = kontrolDays !== null && kontrolDays <= 7;
            const isKrisisRujuk = (r.tingkat_risiko || stEv.tingkat_risiko) === 'KRISIS_RUJUK' || stEv.tingkat_risiko === 'KRISIS_RUJUK' || stEv.status_tensi === 'KRISIS_HIPERTENSI' || stEv.status_gula === 'HIPOGLIKEMIA';
            const idJs = S().escJs(r.id_periksa);
            const actionControlsHtml = `<div class="inline-flex items-center justify-end gap-1.5">
              ${isKrisisRujuk
                ? `<button type="button" onclick="window.printSuratRujukanDokter('${idJs}')" aria-label="Cetak Surat Rujukan Dokter IGD" class="ons-btn text-xs py-1.5 px-2.5 font-bold text-white bg-red-600 hover:bg-red-700" title="Cetak Surat Pengantar Rujukan Dokter / IGD">Rujukan!</button>`
                : `<button type="button" onclick="window.kirimWaLangsungPemeriksaan('${idJs}')" class="ons-btn ons-btn-emerald text-xs py-1.5 px-2.5" ${!hasWa ? 'title="Lengkapi No. WA di Pratinjau"' : 'title="Kirim laporan langsung ke WhatsApp pasien"'}>Kirim WA</button>`}
              <button type="button" onclick="window.openPatientTrendDrawer('${idJs}')" class="ons-btn ons-btn-ghost text-xs py-1.5 px-2.5" title="Grafik Tren &amp; Riwayat Pasien">Tren</button>
              <div class="ons-dd-wrap">
                <button type="button" class="ons-btn ons-btn-ghost ons-btn-icon rounded-lg border border-slate-200 dark:border-slate-700" aria-label="Aksi lainnya untuk ${S().esc(r.nama_pasien)}" title="Aksi Lainnya" onclick="window.toggleOnsDropdown(this, event)">
                  <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>
                </button>
                <div class="ons-dd-items hidden" role="menu">
                  ${isKrisisRujuk ? `<button type="button" class="ons-float-item" role="menuitem" onclick="window.kirimWaLangsungPemeriksaan('${idJs}')"><span>Kirim WA</span></button>` : ''}
                  <button type="button" class="ons-float-item" role="menuitem" onclick="window.openWaPemeriksaanModal('${idJs}')"><span>Pratinjau WA</span></button>
                  <button type="button" class="ons-float-item" role="menuitem" onclick="window.printPemeriksaanCard('${idJs}')"><span>Cetak Kartu</span></button>
                  <button type="button" class="ons-float-item" role="menuitem" onclick="window.printSuratRujukanDokter('${idJs}')"><span>Surat Rujukan</span></button>
                  ${canClinicalSoap ? `<button type="button" class="ons-float-item" role="menuitem" onclick="window.catatSoapDariPemeriksaan('${idJs}')"><span>Catat SOAP</span></button>` : ''}
                  ${!_isPemRecEditBlocked(r) ? `<button type="button" class="ons-float-item" role="menuitem" onclick="window.openPemeriksaanModal('${idJs}','${S().escJs(subTab)}')"><span>Ubah</span></button>` : ''}
                  ${isSupv ? `<div class="ons-float-sep"></div><button type="button" class="ons-float-item is-danger" role="menuitem" onclick="window.deletePemeriksaanRecord('${idJs}')"><span>Hapus</span></button>` : ''}
                </div>
              </div>
            </div>`;
            return { r, stEv, risk, deltas, visitCnt, waSent, tensiTxt, gulaTxt, kolTxt, auTxt, kontrolSoon, idJs, actionControlsHtml };
          });
          return `<div class="ons-desktop-table-wrap hidden md:block">
            <div class="ons-table-wrap ons-table-sticky-col rounded-xl border" style="border-color:var(--ons-border)">
              <table class="ons-table">
                <thead>
                  <tr>
                    <th>Waktu, Pasien &amp; Triage</th>
                    ${(subTab === 'semua' || subTab === 'tensi') ? '<th>Tensi, MAP &amp; Nadi</th>' : ''}
                    ${(subTab === 'semua' || subTab === 'gula') ? '<th>Gula Darah</th>' : ''}
                    ${(subTab === 'semua' || subTab === 'kolesterol') ? '<th>Kolesterol</th>' : ''}
                    ${(subTab === 'semua' || subTab === 'asam_urat') ? '<th>Asam Urat</th>' : ''}
                    <th>Saran, Kontrol &amp; Status WA</th>
                    <th class="text-right">Aksi Klinis &amp; WA</th>
                  </tr>
                </thead>
                <tbody>
                  ${pemItemsMeta.map(({ r, stEv, risk, deltas, visitCnt, waSent, tensiTxt, gulaTxt, kolTxt, auTxt, kontrolSoon, idJs, actionControlsHtml }) => `<tr>
                    <td>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="font-bold text-xs">${S().esc(r.nama_pasien)}</span>
                        ${visitCnt > 1 ? `<button type="button" onclick="window.openPatientTrendDrawer('${idJs}')" class="inline-flex items-center min-h-[40px] px-3 py-1.5 rounded-lg bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-xs font-bold hover:opacity-80" title="Lihat grafik &amp; riwayat kunjungan">${visitCnt}x Cek</button>` : ''}
                      </div>
                      <div class="text-xs" style="color:var(--ons-text-soft)">${_normGenderPem(r.jenis_kelamin) === 'P' ? 'P' : 'L'}${r.usia_tahun ? (' · ' + S().esc(r.usia_tahun) + ' th') : ''}${stEv.imt_bmi ? (' · IMT ' + S().esc(stEv.imt_bmi)) : ''} &bull; <span class="font-mono-num">${S().esc(r.no_wa || 'No. WA belum diisi')}</span></div>
                      <div class="text-xs font-mono-num opacity-75">${S().formatTgl(r.tanggal)} &bull; ${S().esc(r.id_periksa)}${r.id_member ? (' &bull; Member ' + S().esc(r.id_member)) : ''}</div>
                      <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span class="inline-flex items-center px-2 py-1 rounded-md border text-xs font-bold ${risk.cls}">${S().esc(risk.label)}</span>
                        ${(!r.id_member && canRegisterMemberPem) ? `<button type="button" onclick="window.daftarkanMemberDariPemeriksaan('${idJs}')" class="inline-flex items-center min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-semibold hover:bg-blue-500/10" style="border-color:var(--ons-border)">+ Member</button>` : ''}
                      </div>
                    </td>
                    ${(subTab === 'semua' || subTab === 'tensi') ? `<td>${renderParamChip(tensiTxt, r.status_tensi || stEv.status_tensi, deltas.tensi, 'mmHg')}${stEv.map_mmhg ? `<div class="text-xs font-mono-num opacity-70 mt-0.5">MAP ${S().esc(stEv.map_mmhg)} · PP ${S().esc(stEv.pulse_pressure || '-')}</div>` : ''}${(stEv.status_nadi && stEv.status_nadi !== 'NORMAL') ? `<div class="mt-0.5"><span class="px-1.5 py-0.5 rounded border text-xs font-bold ${metaStatusBadge(stEv.status_nadi).hex}">${S().esc(metaStatusBadge(stEv.status_nadi).label)}</span></div>` : ''}</td>` : ''}
                    ${(subTab === 'semua' || subTab === 'gula') ? `<td>${renderParamChip(gulaTxt, r.status_gula || stEv.status_gula, deltas.gula, '')}</td>` : ''}
                    ${(subTab === 'semua' || subTab === 'kolesterol') ? `<td>${renderParamChip(kolTxt, r.status_kolesterol || stEv.status_kolesterol, deltas.kolesterol, '')}</td>` : ''}
                    ${(subTab === 'semua' || subTab === 'asam_urat') ? `<td>${renderParamChip(auTxt, r.status_asam_urat || stEv.status_asam_urat, deltas.asam_urat, '')}</td>` : ''}
                    <td class="max-w-xs">
                      ${r.riwayat_terapi ? `<div class="text-xs font-semibold text-sky-700 dark:text-sky-300 truncate">Terapi: ${S().esc(r.riwayat_terapi)}</div>` : ''}
                      <div class="text-xs line-clamp-2">${S().esc(r.saran_apoteker || r.keluhan_catatan || '-')}</div>
                      <div class="mt-1 flex flex-wrap gap-1 items-center">
                        <span class="px-1.5 py-0.5 rounded border text-xs font-bold ${waSent ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20'}">${waSent ? S().esc(r.wa_terkirim) : 'Belum dikirim WA'}</span>
                        ${r.tgl_kontrol ? `<span class="px-1.5 py-0.5 rounded border text-xs font-mono-num font-bold ${kontrolSoon ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'}">Kontrol: ${S().esc(r.tgl_kontrol)}</span>` : ''}
                        ${Number(r.biaya_cek || 0) > 0 ? `<span class="font-mono-num text-xs font-bold text-blue-600 dark:text-blue-400">${S().rp(r.biaya_cek)}</span>` : ''}
                      </div>
                    </td>
                    <td class="text-right whitespace-nowrap">${actionControlsHtml}</td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
          <div class="ons-mobile-card-wrap md:hidden space-y-2.5">
            ${pemItemsMeta.map(({ r, stEv, risk, deltas, visitCnt, waSent, tensiTxt, gulaTxt, kolTxt, auTxt, kontrolSoon, idJs, actionControlsHtml }) => `<article class="ons-mobile-card p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-bold text-sm text-slate-900 dark:text-slate-100">${S().esc(r.nama_pasien)}</span>
                    ${visitCnt > 1 ? `<button type="button" onclick="window.openPatientTrendDrawer('${idJs}')" class="px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-xs font-bold">${visitCnt}x</button>` : ''}
                  </div>
                  <div class="text-xs font-mono-num mt-0.5" style="color:var(--ons-text-soft)">${S().formatTgl(r.tanggal)} &bull; ${S().esc(r.no_wa || 'No. WA belum diisi')}</div>
                </div>
                <span class="inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-bold shrink-0 ${risk.cls}">${S().esc(risk.label)}</span>
              </div>
              <div class="flex flex-wrap gap-2">
                ${tensiTxt ? `<div class="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">${renderParamChip(tensiTxt, r.status_tensi || stEv.status_tensi, deltas.tensi, 'mmHg')}</div>` : ''}
                ${gulaTxt ? `<div class="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">${renderParamChip(gulaTxt, r.status_gula || stEv.status_gula, deltas.gula, '')}</div>` : ''}
                ${kolTxt ? `<div class="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">${renderParamChip(kolTxt, r.status_kolesterol || stEv.status_kolesterol, deltas.kolesterol, '')}</div>` : ''}
                ${auTxt ? `<div class="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">${renderParamChip(auTxt, r.status_asam_urat || stEv.status_asam_urat, deltas.asam_urat, '')}</div>` : ''}
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="px-1.5 py-0.5 rounded border text-xs font-bold ${waSent ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20'}">${waSent ? S().esc(r.wa_terkirim) : 'Belum dikirim WA'}</span>
                ${r.tgl_kontrol ? `<span class="px-1.5 py-0.5 rounded border text-xs font-mono-num font-bold ${kontrolSoon ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'}">Kontrol: ${S().esc(r.tgl_kontrol)}</span>` : ''}
              </div>
              <div class="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-1.5">${actionControlsHtml}</div>
            </article>`).join('')}
          </div>`;
        })()}
      </div>
    </div>`;
  }

  function buildSvgTrendChart(historyAsc, mode) {
    if (!historyAsc || !historyAsc.length) {
      return `<div class="text-[11px] opacity-60 py-4 text-center">Belum ada titik data pada parameter ini.</div>`;
    }
    const w = 460;
    const h = 114;
    const padX = 28;
    const padY = 18;
    const usableW = w - padX * 2;
    const usableH = h - padY * 2;

    let allNums = [];
    let targetVal = 0;
    let targetLabel = '';
    const lastRec = historyAsc[historyAsc.length - 1] || {};
    const jkLast = _normGenderPem(lastRec.jenis_kelamin) === 'P' ? 'P' : 'L';
    const isYouthLast = Number(lastRec.usia_tahun || 0) > 0 && Number(lastRec.usia_tahun || 0) < 20;
    if (mode === 'tensi') {
      allNums = historyAsc.flatMap((x) => [Number(x.tensi_sistol || 0), Number(x.tensi_diastol || 0)]).filter((n) => n > 0);
      targetVal = 120;
      targetLabel = 'Normal Sistol <120';
    } else if (mode === 'gula') {
      allNums = historyAsc.map((x) => Number(x.gula_darah || 0)).filter((n) => n > 0);
      const gMode = String(lastRec.gula_jenis || 'GDS').toUpperCase();
      targetVal = gMode === 'GDP' ? 100 : 140;
      targetLabel = gMode === 'GDP' ? 'Batas GDP <100' : (gMode === 'GD2PP' ? 'Batas 2JPP <140' : 'Batas GDS <140');
    } else if (mode === 'kolesterol') {
      allNums = historyAsc.map((x) => Number(x.kolesterol_total || 0)).filter((n) => n > 0);
      targetVal = isYouthLast ? 170 : 200;
      targetLabel = isYouthLast ? 'Optimal <20th <170' : 'Normal <200';
    } else {
      allNums = historyAsc.map((x) => Number(x.asam_urat || 0)).filter((n) => n > 0);
      targetVal = jkLast === 'P' ? 6.0 : 7.0;
      targetLabel = jkLast === 'P' ? 'Batas Normal P <=6.0' : 'Batas Normal L <=7.0';
    }
    if (!allNums.length) {
      return `<div class="text-[11px] opacity-60 py-4 text-center">Belum ada pengukuran tercatat.</div>`;
    }

    const minV = Math.min(...allNums, targetVal) * 0.85;
    const maxV = Math.max(...allNums, targetVal) * 1.1;
    const span = Math.max(1, maxV - minV);
    const yOf = (val) => Math.round((padY + usableH - ((val - minV) / span) * usableH) * 10) / 10;
    const xOf = (idx) => historyAsc.length === 1
      ? Math.round(w / 2)
      : Math.round((padX + (idx / (historyAsc.length - 1)) * usableW) * 10) / 10;

    const refY = yOf(targetVal);
    let paths = '';
    let dots = '';

    if (mode === 'tensi') {
      const ptsSis = [];
      const ptsDia = [];
      historyAsc.forEach((item, i) => {
        const x = xOf(i);
        const sVal = Number(item.tensi_sistol || 0);
        const dVal = Number(item.tensi_diastol || 0);
        if (sVal > 0) {
          const ys = yOf(sVal);
          ptsSis.push(`${x},${ys}`);
          dots += `<circle cx="${x}" cy="${ys}" r="4" fill="#2563EB"/><text x="${x}" y="${ys - 7}" font-size="10" text-anchor="middle" fill="currentColor" font-weight="bold">${sVal}</text>`;
        }
        if (dVal > 0) {
          const yd = yOf(dVal);
          ptsDia.push(`${x},${yd}`);
          dots += `<circle cx="${x}" cy="${yd}" r="3.5" fill="#0EA5E9"/><text x="${x}" y="${yd + 12}" font-size="9" text-anchor="middle" fill="currentColor">${dVal}</text>`;
        }
        dots += `<text x="${x}" y="${h - 2}" font-size="9" text-anchor="middle" fill="currentColor" opacity="0.65">${String((item.tanggal && S().normalizeDateIso ? S().normalizeDateIso(item.tanggal) : item.tanggal) || '').slice(5, 10)}</text>`;
      });
      if (ptsSis.length > 1) paths += `<polyline fill="none" stroke="#2563EB" stroke-width="2.2" points="${ptsSis.join(' ')}"/>`;
      if (ptsDia.length > 1) paths += `<polyline fill="none" stroke="#0EA5E9" stroke-width="1.8" stroke-dasharray="4,2" points="${ptsDia.join(' ')}"/>`;
    } else {
      const field = mode === 'gula' ? 'gula_darah' : (mode === 'kolesterol' ? 'kolesterol_total' : 'asam_urat');
      const color = mode === 'gula' ? '#D97706' : (mode === 'kolesterol' ? '#DC2626' : '#2563EB');
      const pts = [];
      historyAsc.forEach((item, i) => {
        const val = Number(item[field] || 0);
        const x = xOf(i);
        if (val > 0) {
          const y = yOf(val);
          pts.push(`${x},${y}`);
          dots += `<circle cx="${x}" cy="${y}" r="4" fill="${color}"/><text x="${x}" y="${y - 7}" font-size="10" text-anchor="middle" fill="currentColor" font-weight="bold">${val}</text>`;
        }
        dots += `<text x="${x}" y="${h - 2}" font-size="9" text-anchor="middle" fill="currentColor" opacity="0.65">${String((item.tanggal && S().normalizeDateIso ? S().normalizeDateIso(item.tanggal) : item.tanggal) || '').slice(5, 10)}</text>`;
      });
      if (pts.length > 1) paths += `<polyline fill="none" stroke="${color}" stroke-width="2.2" points="${pts.join(' ')}"/>`;
    }

    return `<svg viewBox="0 0 ${w} ${h}" class="w-full h-28 overflow-visible" style="color:var(--ons-text)">
      <line x1="${padX}" y1="${refY}" x2="${w - padX}" y2="${refY}" stroke="#10B981" stroke-width="1.2" stroke-dasharray="5,4"/>
      <text x="${w - padX}" y="${Math.max(10, refY - 4)}" font-size="9" text-anchor="end" fill="#10B981">${S().esc(targetLabel)}</text>
      ${paths}
      ${dots}
    </svg>`;
  }

  global.openPatientTrendDrawer = (idOrKey) => {
    const histDesc = getPatientHistory(idOrKey);
    if (!histDesc.length) {
      global.toast('Riwayat pemeriksaan pasien tidak ditemukan.', 'warn');
      return;
    }
    const latest = histDesc[0];
    const oldest = histDesc[histDesc.length - 1];
    const histAsc = histDesc.slice().reverse();
    const ev = evalPemeriksaanStatus(latest);
    const risk = metaRiskBadge(latest.tingkat_risiko || ev.tingkat_risiko);
    const overallDeltas = histDesc.length > 1 ? computeAllDeltas(latest, histDesc[1]) : {};

    const tensiAsc = histAsc.filter(_hasValidBpPem);
    const gulaAsc = histAsc.filter((x) => Number(x.gula_darah || 0) > 0);
    const kolAsc = histAsc.filter((x) => Number(x.kolesterol_total || 0) > 0);
    const auAsc = histAsc.filter((x) => Number(x.asam_urat || 0) > 0);

    S().openDrawer(`<div class="p-5 space-y-4 text-xs">
      <div class="flex items-start justify-between gap-2 pb-3 border-b" style="border-color:var(--ons-border)">
        <div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded border text-[10px] font-bold ${risk.cls}">${S().esc(risk.label)}</span>
            <span class="badge-bpom bpom-bebas">${histDesc.length} Kunjungan</span>
            ${latest.id_member ? `<span class="badge-bpom bpom-terbatas">Member ${S().esc(latest.id_member)}</span>` : ''}
          </div>
          <h3 class="text-base font-extrabold mt-1">${S().esc(latest.nama_pasien)}</h3>
          <div class="font-mono-num text-[11px]" style="color:var(--ons-text-soft)">${_normGenderPem(latest.jenis_kelamin) === 'P' ? 'Perempuan' : 'Laki-laki'}${latest.usia_tahun ? (' · ' + S().esc(latest.usia_tahun) + ' th') : ''} &bull; WA: ${S().esc(latest.no_wa || '-')}</div>
        </div>
        <button onclick="ONSStore.closeDrawer()" class="text-xl px-2">&times;</button>
      </div>

      ${histDesc.length > 1 ? `<div class="p-3 rounded-xl border space-y-1.5" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
        <div class="font-bold text-[11px] uppercase tracking-wide opacity-80">Perbandingan Kunjungan Terakhir vs Sebelumnya (${String((histDesc[1].tanggal && S().normalizeDateIso ? S().normalizeDateIso(histDesc[1].tanggal) : histDesc[1].tanggal) || '').slice(0, 10)})</div>
        <div class="flex flex-wrap gap-2">
          ${overallDeltas.tensi ? renderDeltaChip(overallDeltas.tensi, 'mmHg Tensi') : ''}
          ${overallDeltas.gula ? renderDeltaChip(overallDeltas.gula, 'mg/dL Gula') : ''}
          ${overallDeltas.kolesterol ? renderDeltaChip(overallDeltas.kolesterol, 'mg/dL Kol') : ''}
          ${overallDeltas.asam_urat ? renderDeltaChip(overallDeltas.asam_urat, 'mg/dL AU') : ''}
        </div>
        <div class="text-[11px]" style="color:var(--ons-text-soft)">Rentang pantauan: ${S().formatTgl(oldest.tanggal)} &rarr; ${S().formatTgl(latest.tanggal)}</div>
      </div>` : ''}

      <div class="space-y-3">
        ${tensiAsc.length ? `<div class="ons-card p-3">
          <div class="flex justify-between font-bold mb-1"><span>Tren Tensi Sistol / Diastol (mmHg)</span><span class="font-mono-num text-blue-600">${_hasValidBpPem(latest) ? (S().esc(latest.tensi_sistol) + '/' + S().esc(latest.tensi_diastol)) : '-'}</span></div>
          ${buildSvgTrendChart(tensiAsc, 'tensi')}
        </div>` : ''}
        ${gulaAsc.length ? `<div class="ons-card p-3">
          <div class="flex justify-between font-bold mb-1"><span>Tren Gula Darah (mg/dL)</span><span class="font-mono-num text-amber-600">${S().esc(latest.gula_darah || '-')}</span></div>
          ${buildSvgTrendChart(gulaAsc, 'gula')}
        </div>` : ''}
        ${kolAsc.length ? `<div class="ons-card p-3">
          <div class="flex justify-between font-bold mb-1"><span>Tren Kolesterol Total (mg/dL)</span><span class="font-mono-num text-red-600">${S().esc(latest.kolesterol_total || '-')}</span></div>
          ${buildSvgTrendChart(kolAsc, 'kolesterol')}
        </div>` : ''}
        ${auAsc.length ? `<div class="ons-card p-3">
          <div class="flex justify-between font-bold mb-1"><span>Tren Asam Urat (mg/dL)</span><span class="font-mono-num text-blue-600">${S().esc(latest.asam_urat || '-')}</span></div>
          ${buildSvgTrendChart(auAsc, 'asam_urat')}
        </div>` : ''}
      </div>

      <div>
        <div class="font-bold mb-2">Timeline Riwayat Pemeriksaan (${histDesc.length})</div>
        <div class="space-y-2 max-h-56 overflow-y-auto pr-1">
          ${histDesc.map((h) => `<div class="p-2.5 rounded-lg border space-y-1" style="border-color:var(--ons-border);background:var(--ons-bg-card)">
            <div class="flex justify-between font-semibold">
              <span class="font-mono-num">${S().formatTgl(h.tanggal)}</span>
              <span class="font-mono-num text-[10px] opacity-75">${S().esc(h.id_periksa)}</span>
            </div>
            <div class="flex flex-wrap gap-2 font-mono-num text-[11px]">
              ${_hasValidBpPem(h) ? `<span>TD: <b>${S().esc(h.tensi_sistol)}/${S().esc(h.tensi_diastol)}</b></span>` : ''}
              ${h.gula_darah ? `<span>${S().esc(h.gula_jenis || 'GDS')}: <b>${S().esc(h.gula_darah)}</b></span>` : ''}
              ${h.kolesterol_total ? `<span>Kol: <b>${S().esc(h.kolesterol_total)}</b></span>` : ''}
              ${h.asam_urat ? `<span>AU: <b>${S().esc(h.asam_urat)}</b></span>` : ''}
            </div>
            ${h.saran_apoteker ? `<div class="text-[11px]" style="color:var(--ons-text-soft)">${S().esc(h.saran_apoteker)}</div>` : ''}
          </div>`).join('')}
        </div>
      </div>

      <div class="flex flex-wrap gap-2 pt-2 border-t" style="border-color:var(--ons-border)">
        <button onclick="ONSStore.closeDrawer();window.openPemeriksaanModal('','semua','${S().escJs(latest.id_periksa)}');" class="ons-btn ons-btn-primary flex-1 text-xs">+ Cek Ulang Pasien Ini</button>
        <button onclick="window.printPemeriksaanCard('${S().escJs(latest.id_periksa)}')" class="ons-btn ons-btn-ghost text-xs">Cetak Terakhir</button>
        <button onclick="ONSStore.closeDrawer();window.openWaPemeriksaanModal('${S().escJs(latest.id_periksa)}')" class="ons-btn ons-btn-emerald text-xs">Kirim WA</button>
      </div>
    </div>`, '540px');
  };

  function _readModalDraft() {
    const val = (id) => {
      const el = document.getElementById(id);
      return el ? String(el.value || '').trim() : '';
    };
    const numOrBlank = (id, allowZero) => {
      const raw = val(id);
      if (!raw) return '';
      const n = Number(raw.replace(',', '.'));
      return Number.isFinite(n) && (allowZero ? n >= 0 : n > 0) ? n : '';
    };
    const editId = val('chkIdPeriksa');
    const existingRec = editId && S().AppState && Array.isArray(S().AppState.pemeriksaanPasien)
      ? S().AppState.pemeriksaanPasien.find((x) => String(x.id_periksa) === String(editId))
      : null;
    const draft = {
      id_periksa: editId,
      id_member: val('chkMemberId'),
      nama_pasien: val('chkNamaPasien'),
      no_wa: val('chkNoWa'),
      jenis_kelamin: _normGenderPem(val('chkJk')) || 'L',
      usia_tahun: numOrBlank('chkUsia', true),
      berat_badan: numOrBlank('chkBb'),
      tinggi_badan: numOrBlank('chkTb'),
      tensi_sistol: numOrBlank('chkSistol'),
      tensi_diastol: numOrBlank('chkDiastol'),
      nadi_bpm: numOrBlank('chkNadi'),
      gula_jenis: val('chkGulaJenis') || 'GDS',
      gula_darah: numOrBlank('chkGulaVal'),
      kolesterol_total: numOrBlank('chkKolVal'),
      asam_urat: numOrBlank('chkAuVal'),
      riwayat_terapi: val('chkTerapi'),
      keluhan_catatan: val('chkKeluhan'),
      saran_apoteker: val('chkSaran'),
      tgl_kontrol: val('chkTglKontrol'),
      biaya_cek: Number(val('chkBiaya') || 0),
      petugas: val('chkPetugas') || (S().AppState.user && S().AppState.user.nama_lengkap) || 'Apoteker Penanggung Jawab',
      informed_consent: document.getElementById('chkInformedConsent') ? document.getElementById('chkInformedConsent').checked : true,
      tanggal: (existingRec && existingRec.tanggal) || (S().witaIsoNow ? S().witaIsoNow() : (() => { const c = _witaClockPem(new Date()); return c ? `${c.ymd}T${c.hms}+08:00` : ''; })())
    };
    const ev = evalPemeriksaanStatus(draft);
    draft.imt_bmi = ev.imt_bmi;
    draft.tingkat_risiko = ev.tingkat_risiko;
    return draft;
  }

  function _findReturningBaselineBanner(draft) {
    if (!draft.nama_pasien && !draft.id_member && !draft.no_wa) return '';
    const tempRec = Object.assign({}, draft, { tanggal: '9999-12-31' });
    const hist = getPatientHistory(tempRec).filter((x) => !draft.id_periksa || x.id_periksa !== draft.id_periksa);
    if (!hist.length) return '';
    const prev = hist[0];
    return `<div class="p-2.5 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
      <div>
        <span class="font-bold text-blue-600 dark:text-blue-400">Pasien Kunjungan Ulang (${hist.length}x tercatat):</span>
        <span>Terakhir ${String((prev.tanggal && S().normalizeDateIso ? S().normalizeDateIso(prev.tanggal) : prev.tanggal) || '').slice(0, 10)}:</span>
        <span class="font-mono-num font-semibold">
          ${_hasValidBpPem(prev) ? ('TD ' + S().esc(prev.tensi_sistol) + '/' + S().esc(prev.tensi_diastol)) : ''}
          ${prev.gula_darah ? (' · Gula ' + S().esc(prev.gula_darah)) : ''}
          ${prev.kolesterol_total ? (' · Kol ' + S().esc(prev.kolesterol_total)) : ''}
          ${prev.asam_urat ? (' · AU ' + S().esc(prev.asam_urat)) : ''}
        </span>
      </div>
      <button type="button" onclick="window.openPatientTrendDrawer('${S().escJs(prev.id_periksa)}')" class="ons-btn ons-btn-ghost text-[10px] py-1 px-2">Lihat Grafik Tren</button>
    </div>`;
  }

  global.updatePemeriksaanPreview = () => {
    const d = _readModalDraft();
    const ev = evalPemeriksaanStatus(d);

    const setBadge = (elId, code, defaultText) => {
      const el = document.getElementById(elId);
      if (!el) return;
      if (!code) {
        el.className = 'px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-500/10 text-slate-500';
        el.textContent = defaultText;
        return;
      }
      const m = metaStatusBadge(code);
      el.className = 'px-2 py-0.5 rounded-full text-[11px] font-bold border ' + m.hex;
      el.textContent = m.label;
    };

    setBadge('chkBadgeTensi', ev.status_tensi || ev.status_nadi, 'Belum diisi');
    setBadge('chkBadgeGula', ev.status_gula, 'Belum diisi');
    setBadge('chkBadgeKol', ev.status_kolesterol, 'Belum diisi');
    setBadge('chkBadgeAu', ev.status_asam_urat, 'Belum diisi');

    const mapEl = document.getElementById('chkTensiCalcInfo');
    if (mapEl) {
      const nadiTxt = ev.status_nadi && ev.status_nadi !== 'NORMAL'
        ? ` &bull; <span class="text-amber-600 dark:text-amber-300 font-bold">${S().esc(metaStatusBadge(ev.status_nadi).label)}</span>`
        : (Number(d.nadi_bpm || 0) > 0 ? ' &bull; Nadi Normal (60–100 bpm)' : '');
      mapEl.innerHTML = ev.map_mmhg
        ? `MAP: <b class="font-mono-num">${ev.map_mmhg} mmHg</b> &bull; PP: <b class="font-mono-num">${ev.pulse_pressure || '-'} mmHg</b>${nadiTxt} <span class="opacity-75">(L/P Normal &lt;120/80)</span>`
        : 'Normal L &amp; P sama: <b>&lt;120/80 mmHg</b> &bull; Nadi: <b>60–100 bpm</b>.';
    }

    const gulaRefEl = document.getElementById('chkGulaRefInfo');
    if (gulaRefEl) {
      const gj = ev.gula_jenis || 'GDS';
      if (gj === 'GDP') {
        gulaRefEl.innerHTML = 'Acuan <b>GDP (Puasa ≥8j)</b> L/P: Normal <b>70–99</b> &bull; Pra-DM 100–125 &bull; DM ≥126 &bull; Hipo &lt;70 mg/dL.';
      } else if (gj === 'GD2PP') {
        gulaRefEl.innerHTML = 'Acuan <b>2 Jam PP</b> L/P: Normal <b>&lt;140</b> &bull; Pra-DM (TGT) 140–199 &bull; DM ≥200 &bull; Hipo &lt;70 mg/dL.';
      } else {
        gulaRefEl.innerHTML = 'Acuan <b>GDS Sewaktu</b> L/P: Normal <b>&lt;140</b> &bull; Waspada 140–199 &bull; Suspek DM ≥200 &bull; Hipo &lt;70 mg/dL.';
      }
    }

    const kolRefEl = document.getElementById('chkKolRefInfo');
    if (kolRefEl) {
      kolRefEl.innerHTML = ev.is_youth_lipid
        ? 'Usia <b>&lt;20 th</b>: Optimal <b>&lt;170</b> &bull; Batas 170–199 &bull; Tinggi ≥200 mg/dL.'
        : 'Dewasa <b>L &amp; P sama</b>: Optimal <b>&lt;200</b> &bull; Waspada 200–239 &bull; Tinggi ≥240 | HDL L≥40 / P≥50.';
    }

    const auRefEl = document.getElementById('chkAuRefInfo');
    if (auRefEl) {
      auRefEl.innerHTML = ev.jenis_kelamin === 'P'
        ? '<span class="font-bold text-blue-700 dark:text-blue-300">Acuan Perempuan (P): Normal 2.4 – 6.0 mg/dL</span> (Tinggi &gt;6.0) &bull; Pria: 3.4–7.0'
        : '<span class="font-bold text-blue-700 dark:text-blue-300">Acuan Laki-laki (L): Normal 3.4 – 7.0 mg/dL</span> (Tinggi &gt;7.0) &bull; Wanita: 2.4–6.0';
    }

    const gT = document.getElementById('chkGaugeTensi');
    if (gT) gT.innerHTML = renderClinicalGaugeBar(d.tensi_sistol, 119, 139, 200);
    const gG = document.getElementById('chkGaugeGula');
    if (gG) {
      const isGdp = d.gula_jenis === 'GDP';
      gG.innerHTML = renderClinicalGaugeBar(d.gula_darah, isGdp ? 99 : 139, isGdp ? 125 : 199, 300);
    }
    const gK = document.getElementById('chkGaugeKol');
    if (gK) gK.innerHTML = renderClinicalGaugeBar(d.kolesterol_total, ev.is_youth_lipid ? 169 : 199, ev.is_youth_lipid ? 199 : 239, 340);
    const gA = document.getElementById('chkGaugeAu');
    if (gA) {
      const auNorm = ev.jenis_kelamin === 'P' ? 6.0 : 7.0;
      gA.innerHTML = renderClinicalGaugeBar(d.asam_urat, auNorm, auNorm + 1.5, 12);
    }

    const bmiEl = document.getElementById('chkBmiLive');
    if (bmiEl) {
      const asiaNote = ev.bmi_asia_warn ? ' · Asia-Pasifik ≥23' : '';
      bmiEl.innerHTML = ev.imt_bmi
        ? `IMT: <b class="font-mono-num">${ev.imt_bmi}</b> (${S().esc(metaStatusBadge(ev.status_bmi).label)}${asiaNote})`
        : `Normal 18.5–25.0 &bull; LP ${ev.jenis_kelamin === 'P' ? 'P &lt;80' : 'L &lt;90'} cm`;
    }

    const triageBox = document.getElementById('chkTriageLiveBox');
    if (triageBox) {
      if (ev.tingkat_risiko === 'KRISIS_RUJUK') {
        triageBox.className = 'p-3 rounded-xl border bg-red-600/15 border-red-500 text-red-700 dark:text-red-300 text-xs font-bold';
        triageBox.innerHTML = 'PERINGATAN KRITIS (RUJUK DOKTER/IGD): ' + S().esc(ev.red_flag_reasons.join(' '));
      } else if (ev.tingkat_risiko === 'TINGGI_KONTROL') {
        triageBox.className = 'p-2.5 rounded-xl border bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300 text-xs font-semibold';
        triageBox.textContent = 'Kategori Triage: Perlu Evaluasi Dokter / Kontrol Terapi. Disarankan jadwalkan kontrol ulang.';
      } else if (ev.tingkat_risiko === 'PANTAU') {
        triageBox.className = 'p-2.5 rounded-xl border bg-sky-500/10 border-sky-500/30 text-sky-800 dark:text-sky-300 text-xs font-semibold';
        triageBox.textContent = 'Kategori Triage: Pantau Gaya Hidup. Terdapat parameter di luar rentang normal ideal.';
      } else {
        triageBox.className = 'hidden';
        triageBox.textContent = '';
      }
    }

    const baseSlot = document.getElementById('chkBaselineLiveSlot');
    if (baseSlot) baseSlot.innerHTML = _findReturningBaselineBanner(d);

    const filledStatuses = [ev.status_tensi, ev.status_gula, ev.status_kolesterol, ev.status_asam_urat].filter(Boolean);
    const filledCount = filledStatuses.length;
    const riskMeta = metaRiskBadge(ev.tingkat_risiko);

    const countPill = document.getElementById('chkFilledCountPill');
    if (countPill) countPill.textContent = filledCount + '/4 Cek Terisi';

    const hdrRiskPill = document.getElementById('chkHeaderRiskPill');
    if (hdrRiskPill) {
      const hasAnyRiskEval = Boolean(filledCount || ev.status_nadi);
      hdrRiskPill.className = 'px-2.5 py-0.5 rounded-full border text-[11px] font-bold ' + (hasAnyRiskEval ? riskMeta.cls : 'bg-slate-500/10 text-slate-500 border-slate-500/20');
      hdrRiskPill.textContent = hasAnyRiskEval ? riskMeta.label : 'Menunggu Input';
    }

    const summaryBox = document.getElementById('chkClinicalSummaryBox');
    if (summaryBox) {
      const allEvalList = filledStatuses.concat(ev.status_nadi ? [ev.status_nadi] : []);
      const warnCount = allEvalList.filter((st) => st !== 'NORMAL').length;
      const normCount = allEvalList.length - warnCount;
      const genderBadge = ev.jenis_kelamin === 'P'
        ? '<span class="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 text-[10px] font-bold">Perempuan (P) · AU 2.4–6.0</span>'
        : '<span class="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-[10px] font-bold">Laki-laki (L) · AU 3.4–7.0</span>';
      summaryBox.innerHTML = `
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <span class="font-bold text-xs uppercase tracking-wide" style="color:var(--ons-text-muted)">Ringkasan Klinis Live</span>
          <span class="px-2 py-0.5 rounded-full border text-[10px] font-bold ${(filledCount || ev.status_nadi) ? riskMeta.cls : 'bg-slate-500/10 text-slate-500 border-slate-500/20'}">${(filledCount || ev.status_nadi) ? S().esc(riskMeta.label) : 'Belum Ada Angka'}</span>
        </div>
        <div class="mb-2">${genderBadge}</div>
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="p-2 rounded-lg border" style="background:var(--ons-bg-card);border-color:var(--ons-border)">
            <div class="text-[10px]" style="color:var(--ons-text-soft)">Parameter</div>
            <div class="font-mono-num font-extrabold text-sm text-blue-600">${filledCount}/4</div>
          </div>
          <div class="p-2 rounded-lg border" style="background:var(--ons-bg-card);border-color:var(--ons-border)">
            <div class="text-[10px]" style="color:var(--ons-text-soft)">Normal</div>
            <div class="font-mono-num font-extrabold text-sm text-emerald-600">${normCount}</div>
          </div>
          <div class="p-2 rounded-lg border" style="background:var(--ons-bg-card);border-color:var(--ons-border)">
            <div class="text-[10px]" style="color:var(--ons-text-soft)">Perhatian</div>
            <div class="font-mono-num font-extrabold text-sm ${warnCount ? 'text-amber-600' : 'text-slate-500'}">${warnCount}</div>
          </div>
        </div>
        ${(ev.imt_bmi || ev.map_mmhg || (ev.status_nadi && ev.status_nadi !== 'NORMAL')) ? `<div class="mt-2 pt-2 border-t flex flex-wrap gap-2 text-[11px]" style="border-color:var(--ons-border);color:var(--ons-text-soft)">
          ${ev.imt_bmi ? `<span>IMT: <b class="font-mono-num" style="color:var(--ons-text-main)">${ev.imt_bmi}</b> (${S().esc(metaStatusBadge(ev.status_bmi).label)})</span>` : ''}
          ${ev.map_mmhg ? `<span>MAP: <b class="font-mono-num" style="color:var(--ons-text-main)">${ev.map_mmhg} mmHg</b></span>` : ''}
          ${(ev.status_nadi && ev.status_nadi !== 'NORMAL') ? `<span class="text-amber-600 font-bold">Nadi: ${S().esc(metaStatusBadge(ev.status_nadi).label)}</span>` : ''}
        </div>` : ''}`;
    }

    const footSum = document.getElementById('chkFootSummary');
    if (footSum) {
      const waReady = S().normalizeWa62(d.no_wa);
      footSum.innerHTML = `
        <span class="font-bold">${d.nama_pasien ? S().esc(d.nama_pasien) : '<span class="text-amber-600">Nama pasien belum diisi</span>'}</span>
        <span class="opacity-40">&bull;</span>
        <span class="font-mono-num font-semibold">${filledCount}/4 Cek</span>
        <span class="opacity-40">&bull;</span>
        <span>Biaya: <b class="font-mono-num text-blue-600 dark:text-blue-400">${S().rp(d.biaya_cek || 0)}</b></span>
        <span class="opacity-40 hidden sm:inline">&bull;</span>
        <span class="hidden sm:inline ${waReady ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : ''}" style="${waReady ? '' : 'color:var(--ons-text-soft)'}">${waReady ? ('WA Siap: ' + S().esc(d.no_wa)) : 'No. WA opsional'}</span>`;
    }

    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('[data-tarif-amt]').forEach((btn) => {
        const amt = Number(btn.getAttribute('data-tarif-amt') || 0);
        const active = amt === Number(d.biaya_cek || 0);
        btn.className = 'px-2.5 py-1 rounded-lg border text-[11px] font-mono-num font-semibold transition-colors ' + (active ? 'bg-blue-600 text-white border-blue-600' : 'hover:bg-blue-500/10');
        btn.style.borderColor = active ? '' : 'var(--ons-border)';
      });
    }

    const prevBox = document.getElementById('chkWaLivePreview');
    if (prevBox) {
      prevBox.textContent = buildPemeriksaanWaText(Object.assign({}, d, ev));
    }
  };

  global.resetPemeriksaanDraft = () => {
    const clearIds = ['chkIdPeriksa', 'chkMemberId', 'chkNamaPasien', 'chkNoWa', 'chkUsia', 'chkBb', 'chkTb', 'chkTerapi', 'chkSistol', 'chkDiastol', 'chkNadi', 'chkGulaVal', 'chkKolVal', 'chkAuVal', 'chkKeluhan', 'chkSaran', 'chkTglKontrol'];
    clearIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const biayaEl = document.getElementById('chkBiaya');
    if (biayaEl) biayaEl.value = '0';
    const jkEl = document.getElementById('chkJk');
    if (jkEl) jkEl.value = 'L';
    const gulaEl = document.getElementById('chkGulaJenis');
    if (gulaEl) gulaEl.value = 'GDS';
    const recallEl = document.getElementById('chkRecallSelect');
    if (recallEl) recallEl.value = '';
    const fonnteEl = document.getElementById('chkQueueFonnte');
    if (fonnteEl) fonnteEl.checked = false;
    const soapEl = document.getElementById('chkSimpanSoap');
    if (soapEl) soapEl.checked = false;
    global.updatePemeriksaanPreview();
    const namaEl = document.getElementById('chkNamaPasien');
    if (namaEl && namaEl.focus) namaEl.focus();
  };

  global.clearParamCardPemeriksaan = (key) => {
    const fieldMap = {
      tensi: ['chkSistol', 'chkDiastol', 'chkNadi'],
      gula: ['chkGulaVal'],
      kolesterol: ['chkKolVal'],
      asam_urat: ['chkAuVal']
    };
    (fieldMap[key] || []).forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    global.updatePemeriksaanPreview();
  };

  global.setKeluhanQuickPemeriksaan = (text) => {
    if (_isPemEditingMaskedClinicalFields()) {
      global.toast('Catatan klinis POCT terkunci untuk peran Anda.', 'warn');
      return;
    }
    const el = document.getElementById('chkKeluhan');
    if (!el) return;
    const cur = String(el.value || '').trim();
    if (!cur) el.value = text;
    else if (!cur.toLowerCase().includes(text.toLowerCase())) el.value = cur + ', ' + text;
    global.updatePemeriksaanPreview();
  };

  global.setTarifQuickPemeriksaan = (amt) => {
    const el = document.getElementById('chkBiaya');
    if (el) el.value = String(Number(amt || 0));
    global.updatePemeriksaanPreview();
  };

  global.copyLiveWaPreviewPemeriksaan = async () => {
    const txt = (document.getElementById('chkWaLivePreview') || {}).textContent || '';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
        global.toast('Pratinjau pesan WA disalin!', 'ok');
      } else {
        global.toast('Sorot dan salin teks dari pratinjau WA di kanan.', 'info');
      }
    } catch (_) {
      global.toast('Salin manual dari kotak pratinjau WA.', 'info');
    }
  };

  function _fillPatientIdentity(obj) {
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setV('chkMemberId', obj.id_member || '');
    setV('chkNamaPasien', obj.nama_pasien || '');
    setV('chkNoWa', obj.no_wa || obj.no_hp || '');
    setV('chkJk', _normGenderPem(obj.jenis_kelamin) || 'L');
    setV('chkUsia', obj.usia_tahun ? String(obj.usia_tahun) : '');
    if (obj.usia_tahun === 0 || obj.usia_tahun === '0') setV('chkUsia', '0');
    setV('chkBb', obj.berat_badan ? String(obj.berat_badan) : '');
    setV('chkTb', obj.tinggi_badan ? String(obj.tinggi_badan) : '');
    setV('chkTerapi', obj.riwayat_terapi || '');
    if (obj.keluhan !== undefined) setV('chkKeluhan', obj.keluhan || '');
  }

  function _calcMemberAgeYearsPem(tglLahir) {
    if (!tglLahir) return '';
    let age = (S() && typeof S().yearsOld === 'function') ? S().yearsOld(tglLahir) : null;
    if (age === null && /^\d{4}-\d{2}-\d{2}/.test(String(tglLahir))) {
      const todayYmd = _todayIso();
      const [ty, tm, td] = todayYmd.split('-').map(Number);
      const [by, bm, bd] = String(tglLahir).slice(0, 10).split('-').map(Number);
      if (ty && by) {
        age = ty - by;
        if (tm < bm || (tm === bm && td < bd)) age--;
        age = Math.max(0, age);
      }
    }
    return (age !== null && Number.isFinite(age) && age >= 0 && age < 120) ? age : '';
  }

  function _buildMemberPrefillIdentity(mbr, pastRec) {
    if (!mbr) return null;
    const kronis = String(mbr.penyakit_kronis || '').trim();
    const hasKronis = Boolean(kronis && kronis !== '-');
    const prog = String(mbr.program_prb || '').trim();
    const hasProg = Boolean(prog && prog !== '-' && prog.toUpperCase() !== 'UMUM');
    const terapiParts = [];
    if (hasKronis) terapiParts.push('Terapi Rutin: ' + kronis);
    if (hasProg) terapiParts.push(prog);
    const memTerapi = terapiParts.join(' | ');
    const memKeluhan = hasKronis ? ('Kontrol rutin: ' + kronis) : '';
    const memAge = _calcMemberAgeYearsPem(mbr.tgl_lahir);
    const pastAge = (pastRec && pastRec.usia_tahun !== undefined && pastRec.usia_tahun !== null && pastRec.usia_tahun !== '') ? pastRec.usia_tahun : '';
    return {
      id_member: mbr.id_member,
      nama_pasien: mbr.nama_pasien || (pastRec && pastRec.nama_pasien) || '',
      no_hp: mbr.no_hp || (pastRec && (pastRec.no_wa || pastRec.no_hp)) || '',
      no_wa: mbr.no_hp || (pastRec && (pastRec.no_wa || pastRec.no_hp)) || '',
      jenis_kelamin: _normGenderPem(mbr.jenis_kelamin) || _normGenderPem(pastRec && pastRec.jenis_kelamin) || 'L',
      usia_tahun: memAge !== '' ? memAge : pastAge,
      berat_badan: (pastRec && pastRec.berat_badan) || '',
      tinggi_badan: (pastRec && pastRec.tinggi_badan) || '',
      riwayat_terapi: (pastRec && pastRec.riwayat_terapi) || memTerapi,
      keluhan: memKeluhan
    };
  }

  global.onSelectMemberPemeriksaan = (val) => {
    if (!val) {
      _fillPatientIdentity({ id_member: '', nama_pasien: '', no_wa: '', jenis_kelamin: 'L', usia_tahun: '', berat_badan: '', tinggi_badan: '', riwayat_terapi: '', keluhan: '' });
      global.updatePemeriksaanPreview();
      return;
    }
    if (val.startsWith('HIST:')) {
      const idChk = val.slice(5);
      const prev = (S().AppState.pemeriksaanPasien || []).find((x) => x.id_periksa === idChk);
      if (prev) _fillPatientIdentity(Object.assign({ keluhan: '' }, prev));
      global.updatePemeriksaanPreview();
      return;
    }
    const cleanId = val.startsWith('MBR:') ? val.slice(4) : val;
    const mbr = (S().AppState.members || []).find((m) => m.id_member === cleanId);
    if (!mbr) return;
    const past = getPatientHistory('MBR:' + mbr.id_member)[0] || null;
    _fillPatientIdentity(_buildMemberPrefillIdentity(mbr, past));
    global.updatePemeriksaanPreview();
  };

  global.applyAutoAdvicePemeriksaan = () => {
    if (_isPemEditingMaskedClinicalFields()) {
      global.toast('Saran klinis POCT terkunci untuk peran Anda saat mengubah data.', 'warn');
      return;
    }
    const d = _readModalDraft();
    const saranEl = document.getElementById('chkSaran');
    if (saranEl) saranEl.value = buildAutoAdvice(d);
    global.updatePemeriksaanPreview();
    global.toast('Saran klinis & status triage otomatis diisi sesuai angka pemeriksaan.', 'ok');
  };

  global.quickSetKontrolDays = (days) => {
    const el = document.getElementById('chkTglKontrol');
    if (el) {
      el.value = _addDaysIso(days);
      global.updatePemeriksaanPreview();
    }
  };

  global.togglePemeriksaanFocusOnly = (focusOnlyFlag) => {
    modalFocusOnly = !!focusOnlyFlag;
    const panels = ['tensi', 'gula', 'kolesterol', 'asam_urat'];
    panels.forEach((p) => {
      const card = document.getElementById('chkCard_' + p);
      if (card) {
        const hide = modalFocusOnly && modalFocusParam !== 'semua' && modalFocusParam !== p;
        card.style.display = hide ? 'none' : '';
      }
    });
    const b1 = document.getElementById('chkModeFocusBtn');
    const b2 = document.getElementById('chkModeAllBtn');
    if (b1) b1.className = 'ons-btn text-[11px] py-1 px-2.5 ' + (modalFocusOnly ? 'ons-btn-primary' : 'ons-btn-ghost');
    if (b2) b2.className = 'ons-btn text-[11px] py-1 px-2.5 ' + (!modalFocusOnly ? 'ons-btn-primary' : 'ons-btn-ghost');
  };

  function _renderParamCardHtml(key, rec, focus) {
    const ringCls = (p) => (focus === p ? 'ring-2 ring-blue-500 border-blue-400' : '');
    const clearBtn = (k) => `<button type="button" onclick="window.clearParamCardPemeriksaan('${k}')" title="Kosongkan parameter ini" class="text-[10px] font-semibold px-1.5 py-0.5 rounded hover:bg-slate-500/15" style="color:var(--ons-text-muted)">Reset</button>`;
    if (key === 'tensi') {
      return `<div id="chkCard_tensi" class="ons-card p-3.5 space-y-2 ${ringCls('tensi')}">
        <div class="flex items-center justify-between gap-2">
          <div class="font-bold text-sm">A. Tensi Darah</div>
          <div class="flex items-center gap-1.5">${clearBtn('tensi')}<span id="chkBadgeTensi" class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-500/10 text-slate-500">Belum diisi</span></div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <label class="font-semibold block mb-1 text-[11px]">Sistol (Atas)</label>
            <input id="chkSistol" type="number" min="50" max="300" oninput="window.updatePemeriksaanPreview()" class="ons-input font-mono-num font-bold" value="${S().esc((rec && rec.tensi_sistol) || '')}" placeholder="120"/>
          </div>
          <div>
            <label class="font-semibold block mb-1 text-[11px]">Diastol (Bawah)</label>
            <input id="chkDiastol" type="number" min="30" max="200" oninput="window.updatePemeriksaanPreview()" class="ons-input font-mono-num font-bold" value="${S().esc((rec && rec.tensi_diastol) || '')}" placeholder="80"/>
          </div>
          <div>
            <label class="font-semibold block mb-1 text-[11px]">Nadi (bpm)</label>
            <input id="chkNadi" type="number" min="30" max="220" oninput="window.updatePemeriksaanPreview()" class="ons-input font-mono-num font-bold" value="${S().esc((rec && rec.nadi_bpm) || '')}" placeholder="76"/>
          </div>
        </div>
        <div id="chkGaugeTensi"></div>
        <div id="chkTensiCalcInfo" class="text-[11px]" style="color:var(--ons-text-soft)">Normal L &amp; P sama: &lt;120/80 mmHg &bull; Nadi: 60–100 bpm.</div>
        <div class="text-[10.5px] p-1.5 rounded bg-blue-500/10 text-blue-800 dark:text-blue-300 border border-blue-500/20"><b>SOP Tensi (Permenkes):</b> Pasien istirahat duduk rileks min. 5 menit, manset sejajar jantung, tanpa bicara/gerak.</div>
      </div>`;
    }
    if (key === 'gula') {
      return `<div id="chkCard_gula" class="ons-card p-3.5 space-y-2 ${ringCls('gula')}">
        <div class="flex items-center justify-between gap-2">
          <div class="font-bold text-sm">B. Gula Darah</div>
          <div class="flex items-center gap-1.5">${clearBtn('gula')}<span id="chkBadgeGula" class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-500/10 text-slate-500">Belum diisi</span></div>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="font-semibold block mb-1 text-[11px]">Metode / Waktu Cek</label>
            <select id="chkGulaJenis" onchange="window.updatePemeriksaanPreview()" class="ons-select w-full">
              <option value="GDS" ${(!rec || rec.gula_jenis === 'GDS') ? 'selected' : ''}>Gula Sewaktu (GDS)</option>
              <option value="GDP" ${(rec && rec.gula_jenis === 'GDP') ? 'selected' : ''}>Gula Puasa (GDP)</option>
              <option value="GD2PP" ${(rec && rec.gula_jenis === 'GD2PP') ? 'selected' : ''}>Gula 2 Jam PP</option>
            </select>
          </div>
          <div>
            <label class="font-semibold block mb-1 text-[11px]">Nilai (mg/dL)</label>
            <input id="chkGulaVal" type="number" min="20" max="800" oninput="window.updatePemeriksaanPreview()" class="ons-input font-mono-num font-bold" value="${S().esc((rec && rec.gula_darah) || '')}" placeholder="cth. 115"/>
          </div>
        </div>
        <div id="chkGaugeGula"></div>
        <div id="chkGulaRefInfo" class="text-[11px]" style="color:var(--ons-text-soft)">Normal L/P: GDS &amp; 2JPP &lt;140 &bull; GDP Puasa 70–99 &bull; Hipo &lt;70 mg/dL.</div>
        <div class="text-[10.5px] p-1.5 rounded bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20"><b>SOP POCT Gula:</b> Alkohol swab 70% kering, lancet steril 1x pakai, seka tetes darah ke-1, gunakan tetes ke-2.</div>
      </div>`;
    }
    if (key === 'kolesterol') {
      return `<div id="chkCard_kolesterol" class="ons-card p-3.5 space-y-2 ${ringCls('kolesterol')}">
        <div class="flex items-center justify-between gap-2">
          <div class="font-bold text-sm">C. Kolesterol Total</div>
          <div class="flex items-center gap-1.5">${clearBtn('kolesterol')}<span id="chkBadgeKol" class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-500/10 text-slate-500">Belum diisi</span></div>
        </div>
        <div>
          <label class="font-semibold block mb-1 text-[11px]">Kolesterol Total (mg/dL)</label>
          <input id="chkKolVal" type="number" min="50" max="600" oninput="window.updatePemeriksaanPreview()" class="ons-input font-mono-num font-bold" value="${S().esc((rec && rec.kolesterol_total) || '')}" placeholder="cth. 185"/>
        </div>
        <div id="chkGaugeKol"></div>
        <div id="chkKolRefInfo" class="text-[11px]" style="color:var(--ons-text-soft)">Dewasa L/P: Optimal &lt;200 &bull; Waspada 200–239 &bull; Tinggi ≥240 mg/dL.</div>
        <div class="text-[10.5px] p-1.5 rounded bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20"><b>SOP Kolesterol:</b> Disarankan puasa 9–12 jam (hanya air putih). Pastikan volume tetes darah memenuhi strip POCT.</div>
      </div>`;
    }
    return `<div id="chkCard_asam_urat" class="ons-card p-3.5 space-y-2 ${ringCls('asam_urat')}">
      <div class="flex items-center justify-between gap-2">
        <div class="font-bold text-sm">D. Asam Urat</div>
        <div class="flex items-center gap-1.5">${clearBtn('asam_urat')}<span id="chkBadgeAu" class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-500/10 text-slate-500">Belum diisi</span></div>
      </div>
      <div>
        <label class="font-semibold block mb-1 text-[11px]">Kadar Asam Urat (mg/dL)</label>
        <input id="chkAuVal" type="number" step="0.1" min="1" max="25" oninput="window.updatePemeriksaanPreview()" class="ons-input font-mono-num font-bold" value="${S().esc((rec && rec.asam_urat) || '')}" placeholder="cth. 6.2"/>
      </div>
      <div id="chkGaugeAu"></div>
      <div id="chkAuRefInfo" class="text-[11px]" style="color:var(--ons-text-soft)">Normal menyesuaikan gender: L 3.4–7.0 &bull; P 2.4–6.0 mg/dL.</div>
      <div class="text-[10.5px] p-1.5 rounded bg-indigo-500/10 text-indigo-800 dark:text-indigo-300 border border-indigo-500/20"><b>SOP Asam Urat:</b> Cocokkan chip kode kalibrasi POCT. Hindari asupan tinggi purin mendadak sebelum pemeriksaan.</div>
    </div>`;
  }

  global.openPemeriksaanModal = (idPeriksa, focusParam, prefillFromId) => {
    const allExams = S().AppState.pemeriksaanPasien || [];
    const members = S().AppState.members || [];
    const rec = idPeriksa ? allExams.find((x) => x.id_periksa === idPeriksa) : null;
    if (rec && _isPemRecEditBlocked(rec)) {
      global.toast('Akses dibatasi: catatan klinis POCT hanya dapat diubah oleh APJ/Pemilik atau staf berizin klinis.', 'warn');
      return;
    }
    const lockClinicalEdit = Boolean(rec && _isPemUserClinicalMasked());
    const prefillCandidate = !rec ? (prefillFromId || idPeriksa || '') : '';
    const prefillRecById = prefillCandidate ? allExams.find((x) => x.id_periksa === prefillCandidate) : null;
    const prefillMem = prefillCandidate
      ? (members.find((m) => String(m.id_member) === String(prefillCandidate))
        || (prefillRecById && prefillRecById.id_member ? members.find((m) => String(m.id_member) === String(prefillRecById.id_member)) : null))
      : null;
    const prefillRec = prefillRecById
      || (prefillMem ? getPatientHistory('MBR:' + prefillMem.id_member)[0] || null : null)
      || (prefillCandidate ? allExams.find((x) => String(x.id_member || '') === String(prefillCandidate)) : null);
    const seedIdentity = rec || (prefillMem ? Object.assign({}, prefillRec || {}, _buildMemberPrefillIdentity(prefillMem, prefillRec)) : prefillRec) || null;
    const focus = focusParam || 'semua';
    const canSoap = S().canAccessView ? S().canAccessView('klinis') : ['Pemilik', 'APJ'].includes(S().getRole ? S().getRole() : '');
    modalFocusParam = focus;
    modalFocusOnly = false;

    const seenWalkin = new Set();
    const walkinPatients = [];
    allExams.forEach((x) => {
      if (x.id_member) return;
      const k = getPatientKey(x);
      if (k && !seenWalkin.has(k)) {
        seenWalkin.add(k);
        walkinPatients.push(x);
      }
    });

    const baseOrder = ['tensi', 'gula', 'kolesterol', 'asam_urat'];
    const orderedKeys = focus !== 'semua' && baseOrder.includes(focus)
      ? [focus, ...baseOrder.filter((k) => k !== focus)]
      : baseOrder;

    const focusReadable = { tensi: 'Tensi', gula: 'Gula Darah', kolesterol: 'Kolesterol', asam_urat: 'Asam Urat' };
    const quickKeluhanList = ['Kontrol Rutin', 'Pusing / Tengkuk Berat', 'Lemas / Kesemutan', 'Nyeri Sendi'];
    const quickTarifList = [0, 10000, 15000, 25000, 35000, 45000];

    S().openModal(`<div class="ons-ws-modal" data-ws-custom="1">
      <div class="ons-ws-topbar">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-11 h-11 rounded-xl bg-blue-600 text-white font-extrabold flex items-center justify-center shrink-0 shadow-sm" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="font-extrabold text-base truncate">${rec ? 'Perbarui Data Pemeriksaan Pasien' : 'Studio Pemeriksaan Kesehatan Pasien (4-in-1)'}</h3>
              <span id="chkFilledCountPill" class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400">0/4 Cek Terisi</span>
              <span id="chkHeaderRiskPill" class="px-2.5 py-0.5 rounded-full border text-[11px] font-bold bg-slate-500/10 text-slate-500 border-slate-500/20">Menunggu Input</span>
            </div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          ${!rec ? `<button type="button" onclick="window.resetPemeriksaanDraft()" class="ons-btn ons-btn-ghost text-xs">Kosongkan</button>` : ''}
          <button type="button" onclick="window.submitPemeriksaanModal(false)" class="ons-btn ons-btn-primary text-xs">Simpan</button>
          <button type="button" onclick="window.submitPemeriksaanModal(true)" class="ons-btn ons-btn-emerald text-xs">Simpan &amp; WA</button>
          <button type="button" onclick="ONSStore.closeModal()" aria-label="Tutup Studio Pemeriksaan" class="ons-ws-close-btn" title="Tutup (Esc)">&times;</button>
        </div>
      </div>

      <div class="ons-ws-split">
        <div class="ons-ws-pane space-y-3.5 text-xs">
          <input type="hidden" id="chkIdPeriksa" value="${S().esc((rec && rec.id_periksa) || '')}"/>
          <input type="hidden" id="chkMemberId" value="${S().esc((seedIdentity && seedIdentity.id_member) || '')}"/>

          <!-- 1. Identitas Pasien & Antropometri -->
          <div class="ons-card p-3.5 sm:p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-bold text-sm text-blue-600 dark:text-blue-400">1. Identitas, WhatsApp &amp; Antropometri Pasien</div>
              ${(members.length || walkinPatients.length) ? `<select id="chkRecallSelect" onchange="window.onSelectMemberPemeriksaan(this.value)" class="ons-select w-full sm:w-72 text-xs">
                <option value="">-- Recall Member / Pasien Terdahulu --</option>
                ${members.length ? `<optgroup label="Member &amp; Pasien Terdaftar">
                  ${members.map((m) => `<option value="MBR:${S().esc(m.id_member)}" ${seedIdentity && seedIdentity.id_member === m.id_member ? 'selected' : ''}>${S().esc(m.nama_pasien)} (${S().esc(m.id_member)})</option>`).join('')}
                </optgroup>` : ''}
                ${walkinPatients.length ? `<optgroup label="Pasien Kunjungan Sebelumnya">
                  ${walkinPatients.map((p) => `<option value="HIST:${S().esc(p.id_periksa)}" ${seedIdentity && !seedIdentity.id_member && seedIdentity.nama_pasien === p.nama_pasien ? 'selected' : ''}>${S().esc(p.nama_pasien)} (${S().esc(p.no_wa || 'Non-WA')})</option>`).join('')}
                </optgroup>` : ''}
              </select>` : ''}
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-2.5">
              <div class="md:col-span-5">
                <label class="font-semibold block mb-1">Nama Lengkap Pasien *</label>
                <input id="chkNamaPasien" oninput="window.updatePemeriksaanPreview()" class="ons-input" value="${S().esc((seedIdentity && seedIdentity.nama_pasien) || '')}" placeholder="cth. Ny. Siti Aminah / Tn. Budi"/>
              </div>
              <div class="md:col-span-3">
                <label class="font-semibold block mb-1">No. WhatsApp (Kirim Hasil)</label>
                <input id="chkNoWa" oninput="window.updatePemeriksaanPreview()" class="ons-input font-mono-num" value="${S().esc((seedIdentity && seedIdentity.no_wa) || '')}" placeholder="0812xxxxxxxx"/>
              </div>
              <div class="md:col-span-2">
                <label class="font-semibold block mb-1">Gender</label>
                <select id="chkJk" onchange="window.updatePemeriksaanPreview()" class="ons-select w-full">
                  <option value="L" ${(!seedIdentity || _normGenderPem(seedIdentity.jenis_kelamin) !== 'P') ? 'selected' : ''}>Laki-laki (L)</option>
                  <option value="P" ${(seedIdentity && _normGenderPem(seedIdentity.jenis_kelamin) === 'P') ? 'selected' : ''}>Perempuan (P)</option>
                </select>
              </div>
              <div class="md:col-span-2">
                <label class="font-semibold block mb-1">Usia (Th)</label>
                <input id="chkUsia" type="number" min="0" max="120" oninput="window.updatePemeriksaanPreview()" class="ons-input font-mono-num" value="${S().esc((seedIdentity && seedIdentity.usia_tahun !== undefined && seedIdentity.usia_tahun !== null && seedIdentity.usia_tahun !== '') ? seedIdentity.usia_tahun : '')}" placeholder="cth. 45"/>
              </div>
            </div>
            <div class="grid grid-cols-2 md:grid-cols-12 gap-2.5 pt-0.5">
              <div class="md:col-span-2">
                <label class="font-semibold block mb-1 text-[11px]">Berat (kg)</label>
                <input id="chkBb" type="number" step="0.5" min="10" max="300" oninput="window.updatePemeriksaanPreview()" class="ons-input font-mono-num" value="${S().esc((seedIdentity && seedIdentity.berat_badan) || '')}" placeholder="65"/>
              </div>
              <div class="md:col-span-2">
                <label class="font-semibold block mb-1 text-[11px]">Tinggi (cm)</label>
                <input id="chkTb" type="number" min="50" max="240" oninput="window.updatePemeriksaanPreview()" class="ons-input font-mono-num" value="${S().esc((seedIdentity && seedIdentity.tinggi_badan) || '')}" placeholder="165"/>
              </div>
              <div class="col-span-2 md:col-span-3 flex items-end">
                <div class="w-full min-h-[42px] px-2.5 py-2 rounded-lg border flex items-center text-[11px]" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)">
                  <span id="chkBmiLive" style="color:var(--ons-text-soft)">IMT otomatis</span>
                </div>
              </div>
              <div class="col-span-2 md:col-span-5">
                <label class="font-semibold block mb-1 text-[11px]">Obat / Terapi Rutin Saat Ini (Opsional)</label>
                <input id="chkTerapi" oninput="window.updatePemeriksaanPreview()" class="ons-input${lockClinicalEdit ? ' opacity-60 cursor-not-allowed' : ''}" ${lockClinicalEdit ? 'disabled readonly' : ''} value="${S().esc((seedIdentity && seedIdentity.riwayat_terapi) || '')}" placeholder="cth. Amlodipine 10mg, Metformin 500mg"/>
              </div>
            </div>
            <!-- Informed Consent Standar Permenkes RI No. 73/2016 -->
            <div class="p-2.5 rounded-lg border text-[11px] flex items-start gap-2 bg-emerald-500/10 border-emerald-500/25 text-emerald-900 dark:text-emerald-200">
              <input id="chkInformedConsent" type="checkbox" checked class="accent-emerald-600 mt-0.5"/>
              <label for="chkInformedConsent" class="cursor-pointer leading-relaxed">
                <b>Informed Consent (Permenkes 73/2016):</b> Pasien / keluarga telah diberi penjelasan tentang tujuan &amp; prosedur skrining POCT mandiri serta menyetujui tindakan dan edukasi kefarmasian.
              </label>
            </div>
            <div id="chkBaselineLiveSlot"></div>
          </div>

          ${focus !== 'semua' ? `<div class="flex flex-wrap items-center justify-between gap-2 px-1">
            <div class="text-xs font-semibold" style="color:var(--ons-text-soft)">Mode Input: Parameter <b>${S().esc(focusReadable[focus] || focus)}</b> ditempatkan paling atas.</div>
            <div class="flex gap-1.5">
              <button id="chkModeFocusBtn" type="button" onclick="window.togglePemeriksaanFocusOnly(true)" class="ons-btn ons-btn-ghost text-[11px] py-1 px-2.5">Fokus ${S().esc(focusReadable[focus] || focus)} Saja</button>
              <button id="chkModeAllBtn" type="button" onclick="window.togglePemeriksaanFocusOnly(false)" class="ons-btn ons-btn-primary text-[11px] py-1 px-2.5">Tampilkan Semua 4 Parameter</button>
            </div>
          </div>` : ''}

          <div id="chkTriageLiveBox" class="hidden"></div>

          <!-- 4 Panel Pemeriksaan (Dinamis sesuai sub-tab fokus) -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${orderedKeys.map((k) => _renderParamCardHtml(k, rec, focus)).join('')}
          </div>

          <!-- 2. Keluhan, Saran Apoteker, Jadwal Kontrol & Biaya -->
          <div class="ons-card p-3.5 sm:p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-bold text-sm">2. Keluhan, Edukasi Apoteker, Jadwal Kontrol &amp; Tarif</div>
              ${!lockClinicalEdit ? `<button type="button" onclick="window.applyAutoAdvicePemeriksaan()" class="ons-btn ons-btn-ghost text-xs py-1 px-2.5">Isi Saran Klinis Otomatis</button>` : ''}
            </div>
            ${lockClinicalEdit ? `<div class="p-2.5 rounded-lg border text-xs font-medium bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300">Catatan keluhan, riwayat terapi, dan edukasi apoteker dilindungi dan tidak akan ditimpa saat memperbarui angka vital.</div>` : ''}
            <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div class="md:col-span-7 space-y-2.5">
                <div>
                  <div class="flex flex-wrap items-center justify-between gap-1 mb-1">
                    <label class="font-semibold">Keluhan / Catatan Pasien</label>
                    ${!lockClinicalEdit ? `<div class="flex flex-wrap gap-1.5">
                      ${quickKeluhanList.map((kl) => `<button type="button" onclick="window.setKeluhanQuickPemeriksaan('${S().escJs(kl)}')" class="inline-flex items-center min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold hover:bg-blue-500/10" style="border-color:var(--ons-border)">+ ${S().esc(kl)}</button>`).join('')}
                    </div>` : ''}
                  </div>
                  <input id="chkKeluhan" oninput="window.updatePemeriksaanPreview()" class="ons-input${lockClinicalEdit ? ' opacity-60 cursor-not-allowed' : ''}" ${lockClinicalEdit ? 'disabled readonly' : ''} value="${S().esc((rec && rec.keluhan_catatan) || (seedIdentity && seedIdentity.keluhan) || '')}" placeholder="cth. Pusing ringan sejak pagi / cek kontrol bulanan"/>
                </div>
                <div>
                  <label class="font-semibold block mb-1">Saran &amp; Edukasi Apoteker (Otomatis jika dikosongkan)</label>
                  <textarea id="chkSaran" rows="3" oninput="window.updatePemeriksaanPreview()" class="ons-textarea${lockClinicalEdit ? ' opacity-60 cursor-not-allowed' : ''}" ${lockClinicalEdit ? 'disabled readonly' : ''} placeholder="Kosongkan untuk saran klinis otomatis saat simpan, atau tulis edukasi obat khusus...">${S().esc((rec && rec.saran_apoteker) || '')}</textarea>
                </div>
              </div>
              <div class="md:col-span-5 space-y-2.5">
                <div>
                  <label class="font-semibold block mb-1">Jadwal Kontrol Ulang (Opsional)</label>
                  <div class="flex gap-1.5 items-center">
                    <input id="chkTglKontrol" type="date" onchange="window.updatePemeriksaanPreview()" class="ons-input font-mono-num flex-1" value="${S().esc((rec && rec.tgl_kontrol) || '')}"/>
                  </div>
                  <div class="flex flex-wrap gap-1.5 mt-1.5">
                    ${[3, 7, 14, 30].map((d) => `<button type="button" onclick="window.quickSetKontrolDays(${d})" class="inline-flex items-center min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold hover:bg-blue-500/10" style="border-color:var(--ons-border)">+${d} Hari</button>`).join('')}
                  </div>
                </div>
                <div>
                  <label class="font-semibold block mb-1">Biaya Layanan Cek (Rp)</label>
                  <input id="chkBiaya" type="number" min="0" oninput="window.updatePemeriksaanPreview()" class="ons-input font-mono-num font-bold" value="${S().esc(rec && rec.biaya_cek !== undefined ? rec.biaya_cek : 0)}"/>
                  <div class="flex flex-wrap gap-1.5 mt-1.5">
                    ${quickTarifList.map((amt) => `<button type="button" data-tarif-amt="${amt}" onclick="window.setTarifQuickPemeriksaan(${amt})" class="inline-flex items-center min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-mono-num font-semibold hover:bg-blue-500/10" style="border-color:var(--ons-border)">${amt === 0 ? 'Gratis' : ('Rp ' + (amt / 1000) + 'rb')}</button>`).join('')}
                  </div>
                  <div class="text-[10px] mt-1" style="color:var(--ons-text-soft)">Jika &gt; Rp 0 pada cek baru, masuk otomatis ke Jurnal Kas Layanan Klinis.</div>
                </div>
                <div>
                  <label class="font-semibold block mb-1">Apoteker / Petugas Pemeriksa (Sesuai SIPA)</label>
                  <input id="chkPetugas" oninput="window.updatePemeriksaanPreview()" class="ons-input" value="${S().esc((rec && rec.petugas) || (S().AppState.user && S().AppState.user.nama_lengkap) || 'Apoteker Penanggung Jawab')}" placeholder="Nama Apoteker / SIPA"/>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Panel Kanan: Cockpit Klinis & Live Preview WA -->
        <div class="ons-ws-side space-y-3 text-xs">
          <div id="chkClinicalSummaryBox" class="p-3 rounded-xl border" style="background:var(--ons-bg-card);border-color:var(--ons-border)"></div>

          <div class="p-3 rounded-xl border space-y-2" style="background:var(--ons-bg-card);border-color:var(--ons-border)">
            <div class="flex items-center justify-between gap-2">
              <div class="font-bold text-sm">Pratinjau WhatsApp Pasien</div>
              <button type="button" onclick="window.copyLiveWaPreviewPemeriksaan()" class="ons-btn ons-btn-ghost text-[11px] py-1 px-2">Salin Teks</button>
            </div>
            <pre id="chkWaLivePreview" class="p-3 rounded-xl border whitespace-pre-wrap font-mono-num text-[11px] leading-relaxed overflow-auto max-h-[38vh]" style="background:var(--ons-bg-subtle);border-color:var(--ons-border)"></pre>
          </div>

          <div class="space-y-2">
            <label class="flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer" style="border-color:var(--ons-border);background:var(--ons-bg-card)">
              <input id="chkQueueFonnte" type="checkbox" class="accent-blue-600 mt-0.5"/>
              <span>Antrekan otomatis ke <b>Fonnte WA Gateway</b> server.</span>
            </label>
            ${canSoap ? `<label class="flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer" style="border-color:var(--ons-border);background:var(--ons-bg-card)">
              <input id="chkSimpanSoap" type="checkbox" class="accent-blue-600 mt-0.5"/>
              <span>Catat sekaligus ke <b>Rekam Konseling SOAP Klinis</b> apotek.</span>
            </label>` : `<div class="p-2.5 rounded-lg border text-[11px]" style="border-color:var(--ons-border);color:var(--ons-text-soft);background:var(--ons-bg-subtle)">Catatan <b>SOAP Klinis</b> otomatis terbuka untuk peran APJ / Pemilik.</div>`}
          </div>
        </div>
      </div>

      <div class="ons-ws-foot">
        <div id="chkFootSummary" class="text-xs flex flex-wrap items-center gap-1.5" style="color:var(--ons-text-main)">Siap menyimpan pemeriksaan pasien.</div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Batal</button>
          ${!rec ? `<button type="button" onclick="window.submitPemeriksaanModal('next')" class="ons-btn ons-btn-ghost text-xs">Simpan &amp; Pasien Berikutnya</button>` : ''}
          <button type="button" onclick="window.submitPemeriksaanModal('print')" class="ons-btn ons-btn-ghost text-xs">Simpan &amp; Cetak Kartu</button>
          <button type="button" onclick="window.submitPemeriksaanModal(false)" class="ons-btn ons-btn-primary text-xs">Simpan Hasil Pemeriksaan</button>
          <button type="button" onclick="window.submitPemeriksaanModal(true)" class="ons-btn ons-btn-emerald text-xs">Simpan &amp; Kirim ke WA Pasien</button>
        </div>
      </div>
    </div>`, 'full');

    setTimeout(() => {
      global.updatePemeriksaanPreview();
      const focusMap = { tensi: 'chkSistol', gula: 'chkGulaVal', kolesterol: 'chkKolVal', asam_urat: 'chkAuVal' };
      const targetId = focusMap[focus] || 'chkNamaPasien';
      const el = document.getElementById(targetId);
      if (el && !rec && el.focus) el.focus();
    }, 30);
  };

  global.submitPemeriksaanModal = (actionMode) => withPemLock('submitPemeriksaanModal', async () => {
    const draft = _readModalDraft();
    if (!draft.nama_pasien) {
      global.toast('Nama pasien wajib diisi.', 'err');
      const namaEl = document.getElementById('chkNamaPasien');
      if (namaEl && namaEl.focus) namaEl.focus();
      return;
    }
    const sistolVal = Number(draft.tensi_sistol || 0);
    const diastolVal = Number(draft.tensi_diastol || 0);
    if ((sistolVal > 0) !== (diastolVal > 0)) {
      global.toast('Tekanan darah tidak lengkap: isi kedua nilai Sistolik dan Diastolik (mmHg).', 'err');
      const bpFocus = document.getElementById(sistolVal > 0 ? 'chkDiastol' : 'chkSistol');
      if (bpFocus && bpFocus.focus) bpFocus.focus();
      return;
    }
    const hasAny = (sistolVal > 0 && diastolVal > 0) ||
      Number(draft.nadi_bpm || 0) > 0 ||
      Number(draft.gula_darah || 0) > 0 || Number(draft.kolesterol_total || 0) > 0 || Number(draft.asam_urat || 0) > 0;
    if (!hasAny) {
      global.toast('Isi minimal satu hasil pemeriksaan (Tensi, Nadi, Gula Darah, Kolesterol, atau Asam Urat).', 'err');
      return;
    }

    const isEdit = Boolean(draft.id_periksa && !String(draft.id_periksa).startsWith('CHK-DRAFT'));
    const existingRec = isEdit ? ((S().AppState.pemeriksaanPasien || []).find((x) => String(x.id_periksa) === String(draft.id_periksa)) || null) : null;
    const isClinicalMaskedUser = _isPemUserClinicalMasked();
    if (isEdit && isClinicalMaskedUser && _isPemRecEditBlocked(existingRec)) {
      global.toast('Akses ditolak: catatan klinis POCT hanya dapat diubah oleh APJ/Pemilik atau staf berizin klinis.', 'err');
      return;
    }

    if (!draft.saran_apoteker && !(isEdit && isClinicalMaskedUser)) {
      draft.saran_apoteker = buildAutoAdvice(draft);
    }

    const queueFonnte = !!document.getElementById('chkQueueFonnte')?.checked;
    const alsoSoap = !!document.getElementById('chkSimpanSoap')?.checked;
    const payload = Object.assign({}, draft, {
      queue_wa: queueFonnte,
      wa_pesan: queueFonnte ? buildPemeriksaanWaText(draft) : ''
    });
    if (isEdit && isClinicalMaskedUser) {
      // Jangan timpa catatan klinis tersembunyi (server mempertahankan field undefined).
      delete payload.keluhan_catatan;
      delete payload.riwayat_terapi;
      delete payload.saran_apoteker;
    }
    const confirmPeriksaMsg = isEdit
      ? ('Konfirmasi: Simpan perubahan hasil pemeriksaan pasien "' + draft.nama_pasien + '"?')
      : ('Konfirmasi: Simpan data rekam pemeriksaan kesehatan pasien "' + draft.nama_pasien + '"?');
    if (typeof window.onsConfirmAction === 'function' && !(await window.onsConfirmAction(confirmPeriksaMsg))) return;

    _setPemBtnsBusy('submitPemeriksaanModal', true);
    try {
      const res = await API().callApi('pemeriksaan.save', payload, { isWrite: true });
      const saved = (res && res.item) || payload;
      const localActionItem = !isEdit
        ? Object.assign({}, saved, {
            keluhan_catatan: draft.keluhan_catatan,
            riwayat_terapi: draft.riwayat_terapi,
            saran_apoteker: draft.saran_apoteker
          })
        : saved;
      const arr = S().AppState.pemeriksaanPasien || [];
      const idx = arr.findIndex((x) => x.id_periksa === saved.id_periksa);
      if (idx >= 0) arr[idx] = saved;
      else arr.unshift(saved);
      S().AppState.pemeriksaanPasien = arr;
      if (res && res.jurnal_entry && Array.isArray(S().AppState.jurnalKeuangan)) {
        const jId = res.jurnal_entry.id_jurnal;
        if (!jId || !S().AppState.jurnalKeuangan.some((j) => j && j.id_jurnal === jId)) {
          S().AppState.jurnalKeuangan.unshift(res.jurnal_entry);
        }
      }
      _syncMemberSkriningLocalPem(saved, res);

      let soapRes = null;
      if (alsoSoap) {
        soapRes = await global.catatSoapDariPemeriksaan(saved.id_periksa, true);
      }
      const hasSoapErr = Boolean(alsoSoap && soapRes && !soapRes.ok);
      const soapWarnText = hasSoapErr
        ? ('POCT tersimpan, namun catatan SOAP gagal disinkronkan: ' + (soapRes.error || 'Gagal mencatat SOAP klinis.'))
        : '';

      const syncPostSave = async () => {
        if (!(S().AppState && S().AppState._isLocalBackupPreview) && typeof global.syncAfterWrite === 'function') {
          await global.syncAfterWrite();
        } else if (typeof global.renderActiveView === 'function') {
          global.renderActiveView();
        }
      };

      if (actionMode === 'next') {
        await syncPostSave();
        global.resetPemeriksaanDraft();
        if (hasSoapErr) {
          global.toast(soapWarnText, 'warn');
        } else {
          global.toast('Hasil ' + saved.nama_pasien + ' tersimpan! Siap lanjut pasien berikutnya.', 'ok');
        }
        return;
      }

      S().closeModal();
      if (hasSoapErr) {
        global.toast(soapWarnText, 'warn');
      } else {
        global.toast('Hasil pemeriksaan ' + saved.nama_pasien + ' berhasil disimpan!', 'ok');
      }
      await syncPostSave();

      if (actionMode === true || actionMode === 'wa') {
        await global.kirimWaLangsungPemeriksaan(saved.id_periksa, localActionItem);
      } else if (actionMode === 'print') {
        global.printPemeriksaanCard(saved.id_periksa, localActionItem);
      }
    } catch (e) {
      global.toast(e.message || 'Gagal menyimpan hasil pemeriksaan.', 'err');
    } finally {
      _setPemBtnsBusy('submitPemeriksaanModal', false);
    }
  });

  function _syncMemberSkriningLocalPem(savedRec, res) {
    const membersArr = S() && S().AppState && S().AppState.members;
    if (!Array.isArray(membersArr)) return;
    const updatedMember = res && (res.updated_member || res.member);
    if (updatedMember && updatedMember.id_member) {
      _upsertPemArrByIds(membersArr, updatedMember, ['id_member'], false);
      return;
    }
    if (!savedRec || !savedRec.id_member) return;
    const targetMbrId = String(savedRec.id_member).trim();
    const recCab = String(savedRec.cabang_id || '').trim().toUpperCase();
    const matchedMembers = membersArr.filter((m) => {
      if (!m || String(m.id_member || '').trim() !== targetMbrId) return false;
      const mCab = String(m.cabang_id || '').trim().toUpperCase();
      return !recCab || !mCab || recCab === 'ALL' || mCab === recCab;
    });
    if (!matchedMembers.length) return;
    const rawTgl = String(savedRec.tanggal || '').trim();
    const snapTgl = /^\d{4}-\d{2}-\d{2}T/.test(rawTgl)
      ? ((S() && S().localYmd) ? S().localYmd(rawTgl) : rawTgl.slice(0, 10))
      : (rawTgl ? rawTgl.slice(0, 10) : ((S() && S().localYmd) ? S().localYmd(0) : ((_witaClockPem(new Date()) || {}).ymd || '')));
    const hasTd = Boolean(Number(savedRec.tensi_sistol || 0) > 0 && Number(savedRec.tensi_diastol || 0) > 0);
    const snap = {
      tgl: snapTgl,
      td: hasTd ? (savedRec.tensi_sistol + '/' + savedRec.tensi_diastol) : '',
      gds: savedRec.gula_darah || '',
      kolesterol: savedRec.kolesterol_total || '',
      asam_urat: savedRec.asam_urat || '',
      bmi: savedRec.imt_bmi || '',
      risiko: savedRec.tingkat_risiko || '',
      tgl_kontrol: savedRec.tgl_kontrol || '',
      id_periksa: savedRec.id_periksa || ''
    };
    matchedMembers.forEach((m) => {
      let arr = [];
      try {
        const parsed = typeof m.riwayat_skrining_json === 'string'
          ? JSON.parse(m.riwayat_skrining_json || '[]')
          : m.riwayat_skrining_json;
        if (Array.isArray(parsed)) arr = parsed.slice();
      } catch (_) { arr = []; }
      const existIdx = snap.id_periksa ? arr.findIndex((s) => s && s.id_periksa === snap.id_periksa) : -1;
      if (existIdx >= 0) arr[existIdx] = snap;
      else arr.push(snap);
      m.riwayat_skrining_json = JSON.stringify(arr.slice(-20));
      if (savedRec.tgl_kontrol && !m.tgl_reminder_berikut) {
        m.tgl_reminder_berikut = savedRec.tgl_kontrol;
      }
    });
  }

  function _upsertPemArrByIds(arr, item, keys, prepend) {
    if (!Array.isArray(arr) || !item) return;
    const keyList = Array.isArray(keys) ? keys : [keys];
    const idx = arr.findIndex((x) => {
      if (!x) return false;
      if (x === item) return true;
      return keyList.some((k) => {
        const iv = item[k] != null ? String(item[k]).trim() : '';
        const xv = x[k] != null ? String(x[k]).trim() : '';
        return Boolean(iv && xv && xv === iv);
      });
    });
    if (idx >= 0) {
      arr[idx] = Object.assign({}, arr[idx], item);
    } else if (prepend) {
      arr.unshift(item);
    } else {
      arr.push(item);
    }
  }

  function _resolveWriteBranchPem(rec) {
    const st = (S() && S().AppState) || {};
    const defBrPem = String((global.ONS_CONFIG && global.ONS_CONFIG.DEFAULT_BRANCH) || 'ONS-01').trim() || 'ONS-01';
    const _cleanCabPem = (v) => {
      const s = String(v || '').trim();
      return (s && s.toUpperCase() !== 'ALL') ? s : '';
    };
    return _cleanCabPem(rec && rec.cabang_id) || _cleanCabPem(st.cabangId) || _cleanCabPem(st.user && st.user.cabang_id) || defBrPem;
  }

  global.catatSoapDariPemeriksaan = async (idPeriksa, silentMode) => {
    const canSoap = S().canAccessView ? S().canAccessView('klinis') : ['Pemilik', 'APJ'].includes(S().getRole ? S().getRole() : '');
    if (!canSoap) {
      if (!silentMode) global.toast('Akses ditolak: diperlukan izin Layanan Klinis (klinis) untuk mencatat SOAP.', 'warn');
      return { ok: false, skipped: true, error: 'Izin Layanan Klinis diperlukan.' };
    }
    const rec = (S().AppState.pemeriksaanPasien || []).find((x) => x.id_periksa === idPeriksa);
    if (!rec) return { ok: false, error: 'Data pemeriksaan tidak ditemukan.' };
    const recCab = _resolveWriteBranchPem(rec);
    const ev = evalPemeriksaanStatus(rec);
    const objMetrics = [
      _hasValidBpPem(rec) ? ('TD ' + rec.tensi_sistol + '/' + rec.tensi_diastol + ' mmHg') : '',
      rec.gula_darah ? ((rec.gula_jenis || 'GDS') + ' ' + rec.gula_darah + ' mg/dL') : '',
      rec.kolesterol_total ? ('Kolesterol ' + rec.kolesterol_total + ' mg/dL') : '',
      rec.asam_urat ? ('Asam Urat ' + rec.asam_urat + ' mg/dL') : '',
      ev.imt_bmi ? ('IMT ' + ev.imt_bmi) : ''
    ].filter(Boolean).join(', ');

    try {
      const res = await API().callApi('klinis.save', {
        cabang_id: recCab,
        pasien_id: rec.id_member || rec.id_periksa,
        nama_pasien: rec.nama_pasien,
        no_wa_pasien: rec.no_wa || '',
        dokter_asal: 'Skrining POCT Apotek',
        layanan_jenis: 'KONSELING_POCT',
        cdss_warning: ev.tingkat_risiko === 'KRISIS_RUJUK' ? ev.red_flag_reasons.join('; ') : ('Risiko: ' + metaRiskBadge(ev.tingkat_risiko).label),
        soap_notes: 'S: ' + (rec.keluhan_catatan || 'Cek kesehatan rutin') + ' | O: ' + objMetrics + (rec.riwayat_terapi ? (' (Terapi: ' + rec.riwayat_terapi + ')') : '') + ' | A: ' + metaRiskBadge(ev.tingkat_risiko).label + ' | P: ' + (rec.saran_apoteker || '-') + (rec.tgl_kontrol ? (' | Kontrol: ' + rec.tgl_kontrol) : '')
      }, { isWrite: true, cabang_id: recCab });
      if (res && res.item && Array.isArray(S().AppState.rekamKlinis)) {
        _upsertPemArrByIds(S().AppState.rekamKlinis, res.item, ['id_klinis', 'id_rekam'], true);
      }
      if (!silentMode) {
        global.toast('Catatan SOAP konseling dari POCT ' + rec.nama_pasien + ' tersimpan di Pelayanan Klinis!', 'ok');
      }
      return { ok: true, item: res && res.item };
    } catch (e) {
      const errMsg = (e && e.message) || 'Gagal mencatat SOAP klinis.';
      if (!silentMode) global.toast(errMsg, 'err');
      return { ok: false, error: errMsg };
    }
  };

  global.daftarkanMemberDariPemeriksaan = (idPeriksa) => withPemLock('daftarkanMember:' + idPeriksa, async () => {
    const canRegMember = S().canAccessView ? (S().canAccessView('klinis') || S().canAccessView('pemeriksaan') || S().canAccessView('obat')) : true;
    if (!canRegMember) {
      return global.toast('Akses dibatasi: diperlukan izin Pemeriksaan, Klinis, atau Obat untuk mendaftarkan Member.', 'warn');
    }
    const rec = (S().AppState.pemeriksaanPasien || []).find((x) => x.id_periksa === idPeriksa);
    if (!rec) return;
    if (rec.id_member) {
      global.toast('Pasien sudah terdaftar sebagai Member (' + rec.id_member + ').', 'info');
      return;
    }
    const notes = [];
    if (rec.status_tensi && rec.status_tensi !== 'NORMAL') notes.push('Hipertensi/Tensi');
    if (rec.status_gula && rec.status_gula !== 'NORMAL') notes.push('Pantau Gula/DM');
    if (rec.status_kolesterol && rec.status_kolesterol !== 'NORMAL') notes.push('Dislipidemia');
    if (rec.status_asam_urat && rec.status_asam_urat !== 'NORMAL') notes.push('Asam Urat');

    _setPemBtnsBusy("daftarkanMemberDariPemeriksaan('" + idPeriksa + "'", true);
    const recCab = _resolveWriteBranchPem(rec);
    try {
      const mRes = await API().callApi('member.save', {
        cabang_id: recCab,
        nama_pasien: rec.nama_pasien,
        no_hp: rec.no_wa || '',
        penyakit_kronis: notes.join(', ') || '-',
        program_prb: notes.length ? 'MEMBER_RUTIN' : 'UMUM',
        tgl_reminder_berikut: rec.tgl_kontrol || '',
        poin_loyalitas: 0
      }, { isWrite: true, cabang_id: recCab });
      const mbr = mRes && (mRes.item || mRes.member);
      if (mbr && mbr.id_member) {
        if (Array.isArray(S().AppState.members)) {
          _upsertPemArrByIds(S().AppState.members, mbr, ['id_member'], true);
        }
        const updRes = await API().callApi('pemeriksaan.save', Object.assign({}, rec, { id_member: mbr.id_member, cabang_id: recCab, skip_jurnal: true }), { isWrite: true, cabang_id: recCab });
        if (updRes && updRes.item) Object.assign(rec, updRes.item);
        if (!rec.id_member) rec.id_member = mbr.id_member;
        _syncMemberSkriningLocalPem(rec, updRes);
        global.toast(rec.nama_pasien + ' didaftarkan sebagai Member (' + mbr.id_member + ') & ditautkan!', 'ok');
        global.renderActiveView();
      }
    } catch (e) {
      global.toast(e.message || 'Gagal mendaftarkan member.', 'err');
    } finally {
      _setPemBtnsBusy("daftarkanMemberDariPemeriksaan('" + idPeriksa + "'", false);
    }
  });

  let _waModalOverride = null;

  function _resolvePemActionRec(idPeriksa, itemOverride) {
    const storeRec = (S().AppState.pemeriksaanPasien || []).find((x) => x.id_periksa === idPeriksa) || null;
    const ov = itemOverride || (_waModalOverride && _waModalOverride.id_periksa === idPeriksa ? _waModalOverride.item : null);
    const rec = ov ? Object.assign({}, storeRec || {}, ov) : storeRec;
    return { storeRec, rec, override: ov };
  }

  global.kirimWaLangsungPemeriksaan = async (idPeriksa, itemOverride) => {
    const { storeRec, rec, override } = _resolvePemActionRec(idPeriksa, itemOverride);
    if (!rec) return;
    const wa62 = S().normalizeWa62(rec.no_wa);
    if (!wa62) {
      global.openWaPemeriksaanModal(idPeriksa, override || rec);
      global.toast('Nomor WhatsApp pasien belum terisi. Lengkapi nomor pada pratinjau berikut.', 'warn');
      return;
    }
    const text = buildPemeriksaanWaText(rec);
    const url = S().buildWaUrl(wa62, text);
    if (typeof window !== 'undefined' && window.open) {
      window.open(url, '_blank', 'noopener');
    }
    const _witaNowPem1 = _witaClockPem(new Date());
    const localStamp = (S() && S().localDateTime) ? S().localDateTime() : (_witaNowPem1 ? (_witaNowPem1.ymd + ' ' + _witaNowPem1.hm) : '');
    try {
      const res = await API().callApi('pemeriksaan.markWaSent', { id_periksa: idPeriksa, via: 'WA_ME' }, { isWrite: true });
      const sentStamp = (res && res.wa_terkirim) || ('TERKIRIM_WA (' + localStamp + ')');
      rec.wa_terkirim = sentStamp;
      if (storeRec && storeRec !== rec) storeRec.wa_terkirim = sentStamp;
      global.renderActiveView();
      global.toast('WhatsApp pasien dibuka & status pengiriman ditandai TERKIRIM.', 'ok');
    } catch (e) {
      global.toast('WhatsApp dibuka.', 'info');
    }
  };

  global.switchWaPemeriksaanMode = (idPeriksa, mode) => {
    const { rec } = _resolvePemActionRec(idPeriksa);
    if (!rec) return;
    waModalMode = mode === 'REMINDER' ? 'REMINDER' : 'HASIL';
    const box = document.getElementById('waModalText');
    if (box) box.value = waModalMode === 'REMINDER' ? buildKontrolReminderWaText(rec) : buildPemeriksaanWaText(rec);
    const b1 = document.getElementById('waModeHasilBtn');
    const b2 = document.getElementById('waModeReminderBtn');
    if (b1) b1.className = 'ons-btn text-[11px] py-1 px-2.5 ' + (waModalMode === 'HASIL' ? 'ons-btn-primary' : 'ons-btn-ghost');
    if (b2) b2.className = 'ons-btn text-[11px] py-1 px-2.5 ' + (waModalMode === 'REMINDER' ? 'ons-btn-primary' : 'ons-btn-ghost');
  };

  global.openWaPemeriksaanModal = (idPeriksa, itemOverride) => {
    _waModalOverride = itemOverride ? { id_periksa: idPeriksa, item: itemOverride } : null;
    const { rec } = _resolvePemActionRec(idPeriksa, itemOverride);
    if (!rec) return;
    if (typeof S().closeDrawer === 'function') S().closeDrawer();
    waModalMode = 'HASIL';
    const msg = buildPemeriksaanWaText(rec);
    const wa62 = S().normalizeWa62(rec.no_wa);

    S().openModal(`<div class="ons-ws-modal" data-ws-custom="1">
      <div class="ons-ws-topbar">
        <div>
          <h3 class="font-extrabold text-base">Kirim Hasil &amp; Pengingat ke WhatsApp Pasien</h3>
          <div class="text-xs" style="color:var(--ons-text-soft)">${S().esc(rec.nama_pasien)} &bull; ${S().formatTgl(rec.tanggal)}${rec.tgl_kontrol ? (' &bull; Kontrol: ' + S().esc(rec.tgl_kontrol)) : ''}</div>
        </div>
        <button type="button" aria-label="Tutup modal" onclick="ONSStore.closeModal()" class="ons-btn ons-btn-ghost text-xs">Tutup &times;</button>
      </div>
      <div class="ons-ws-pane space-y-3 text-xs">
        <div class="flex flex-wrap gap-2 items-center justify-between">
          <div class="flex gap-1.5">
            <button id="waModeHasilBtn" onclick="window.switchWaPemeriksaanMode('${S().escJs(rec.id_periksa)}','HASIL')" class="ons-btn ons-btn-primary text-[11px] py-1 px-2.5">Laporan Hasil Lengkap</button>
            <button id="waModeReminderBtn" onclick="window.switchWaPemeriksaanMode('${S().escJs(rec.id_periksa)}','REMINDER')" class="ons-btn ons-btn-ghost text-[11px] py-1 px-2.5">Pengingat Kontrol Ulang</button>
          </div>
          <div class="flex gap-1.5">
            <button onclick="window.copyWaPemeriksaanText()" class="ons-btn ons-btn-ghost text-[11px] py-1 px-2.5">Salin Teks</button>
            <button onclick="window.printPemeriksaanCard('${S().escJs(rec.id_periksa)}')" class="ons-btn ons-btn-ghost text-[11px] py-1 px-2.5">Cetak Kartu</button>
          </div>
        </div>
        <div>
          <label class="font-semibold block mb-1">Nomor WhatsApp Tujuan Pasien</label>
          <input id="waModalPhone" class="ons-input font-mono-num max-w-sm" value="${S().esc(wa62 || rec.no_wa || '')}" placeholder="0812xxxxxxxx / 62812..."/>
        </div>
        <div>
          <label class="font-semibold block mb-1">Isi Pesan WhatsApp (Dapat disesuaikan sebelum kirim)</label>
          <textarea id="waModalText" rows="14" class="ons-textarea font-mono-num text-[11px]">${S().esc(msg)}</textarea>
        </div>
      </div>
      <div class="ons-ws-foot">
        <div class="text-xs" style="color:var(--ons-text-soft)">Status saat ini: <b>${S().esc(rec.wa_terkirim || 'BELUM')}</b></div>
        <div class="flex flex-wrap gap-2">
          <button onclick="window.sendPemeriksaanViaFonnte('${S().escJs(rec.id_periksa)}')" class="ons-btn ons-btn-primary text-xs">Kirim via Antrean Fonnte</button>
          <button onclick="window.openWaFromModal('${S().escJs(rec.id_periksa)}')" class="ons-btn ons-btn-emerald text-xs">Buka WhatsApp Pasien (wa.me)</button>
        </div>
      </div>
    </div>`, 'full');
  };

  global.copyWaPemeriksaanText = async () => {
    const txt = (document.getElementById('waModalText') || {}).value || '';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
        global.toast('Teks laporan pemeriksaan berhasil disalin!', 'ok');
      } else {
        global.toast('Blok dan salin teks langsung dari kotak pesan di atas.', 'info');
      }
    } catch (e) {
      global.toast('Salin manual dari kotak pesan di atas.', 'info');
    }
  };

  global.openWaFromModal = async (idPeriksa) => {
    const phone = (document.getElementById('waModalPhone') || {}).value || '';
    const txt = (document.getElementById('waModalText') || {}).value || '';
    const wa62 = S().normalizeWa62(phone);
    if (!wa62) {
      global.toast('Masukkan nomor WhatsApp pasien yang valid (min. 8 digit).', 'err');
      return;
    }
    window.open(S().buildWaUrl(wa62, txt), '_blank', 'noopener');
    try {
      const res = await API().callApi('pemeriksaan.markWaSent', { id_periksa: idPeriksa, via: 'WA_ME', no_wa: wa62 }, { isWrite: true });
      const rec = (S().AppState.pemeriksaanPasien || []).find((x) => x.id_periksa === idPeriksa);
      if (rec) {
        rec.no_wa = wa62;
        const _witaNowPem2 = _witaClockPem(new Date());
        const localStamp = (S() && S().localDateTime) ? S().localDateTime() : (_witaNowPem2 ? (_witaNowPem2.ymd + ' ' + _witaNowPem2.hm) : '');
        rec.wa_terkirim = (res && res.wa_terkirim) || ('TERKIRIM_WA (' + localStamp + ')');
      }
      _waModalOverride = null;
      S().closeModal();
      global.renderActiveView();
      global.toast('WhatsApp pasien dibuka & riwayat pengiriman dicatat.', 'ok');
    } catch (e) {
      _waModalOverride = null;
      S().closeModal();
    }
  };

  global.sendPemeriksaanViaFonnte = async (idPeriksa) => {
    const phone = (document.getElementById('waModalPhone') || {}).value || '';
    const txt = (document.getElementById('waModalText') || {}).value || '';
    const wa62 = S().normalizeWa62(phone);
    if (!wa62) {
      global.toast('Masukkan nomor WhatsApp pasien yang valid.', 'err');
      return;
    }
    try {
      const res = await API().callApi('pemeriksaan.markWaSent', {
        id_periksa: idPeriksa, via: 'FONNTE', no_wa: wa62, wa_pesan: txt
      }, { isWrite: true });
      const rec = (S().AppState.pemeriksaanPasien || []).find((x) => x.id_periksa === idPeriksa);
      if (rec) {
        rec.wa_terkirim = (res && res.wa_terkirim) || 'ANTRIAN_FONNTE';
        rec.no_wa = (res && res.no_wa) || wa62;
      }
      _waModalOverride = null;
      S().closeModal();
      if (typeof global.syncAfterWrite === 'function') await global.syncAfterWrite();
      else global.renderActiveView();
      global.toast('Laporan pemeriksaan masuk antrean kirim Fonnte WA Gateway!', 'ok');
    } catch (e) {
      global.toast(e.message || 'Gagal mengantrekan WA Fonnte.', 'err');
    }
  };

  global.printPemeriksaanCard = (idPeriksa, itemOverride) => {
    const { rec } = _resolvePemActionRec(idPeriksa, itemOverride);
    if (!rec) return;
    const prof = (S().getStoreProfile && S().getStoreProfile()) || {};
    const stEv = evalPemeriksaanStatus(rec);
    const prev = getPreviousCheckup(rec);
    const deltas = prev ? computeAllDeltas(rec, prev) : {};
    const rows = [];
    if (_hasValidBpPem(rec)) {
      const nadiVal = Number(rec.nadi_bpm || 0);
      const nadiSt = (stEv.status_nadi && stEv.status_nadi !== 'NORMAL') ? (' [' + metaStatusBadge(stEv.status_nadi).label + ']') : '';
      rows.push({
        nama: 'Tekanan Darah (Tensi)' + (nadiVal > 0 ? ' & Nadi' : ''),
        hasil: rec.tensi_sistol + '/' + rec.tensi_diastol + ' mmHg' + (nadiVal > 0 ? (' · Nadi ' + nadiVal + ' bpm' + nadiSt) : '') + (stEv.map_mmhg ? (' (MAP ' + stEv.map_mmhg + ')') : ''),
        delta: deltas.tensi ? (deltas.tensi.text + ' vs ' + deltas.tensi.prevText) : '-',
        rujukan: 'TD <120/80 mmHg · Nadi 60–100 bpm (L & P)',
        status: metaStatusBadge(rec.status_tensi || stEv.status_tensi).label
      });
    } else if (Number(rec.nadi_bpm || 0) > 0) {
      rows.push({
        nama: 'Denyut Nadi Istirahat',
        hasil: rec.nadi_bpm + ' bpm',
        delta: '-',
        rujukan: '60 – 100 bpm (L & P)',
        status: metaStatusBadge(stEv.status_nadi || 'NORMAL').label
      });
    }
    if (Number(rec.gula_darah || 0) > 0) {
      const gjPrint = stEv.gula_jenis || 'GDS';
      rows.push({
        nama: 'Gula Darah (' + gjPrint + ')',
        hasil: rec.gula_darah + ' mg/dL',
        delta: deltas.gula ? (deltas.gula.text + ' vs ' + deltas.gula.prev) : '-',
        rujukan: getGulaRefLabel(gjPrint) + ' (L & P)',
        status: metaStatusBadge(rec.status_gula || stEv.status_gula).label
      });
    }
    if (Number(rec.kolesterol_total || 0) > 0) {
      rows.push({
        nama: 'Kolesterol Total',
        hasil: rec.kolesterol_total + ' mg/dL',
        delta: deltas.kolesterol ? (deltas.kolesterol.text + ' vs ' + deltas.kolesterol.prev) : '-',
        rujukan: stEv.is_youth_lipid ? '< 170 mg/dL (<20 th)' : '< 200 mg/dL (L & P · HDL L≥40/P≥50)',
        status: metaStatusBadge(rec.status_kolesterol || stEv.status_kolesterol).label
      });
    }
    if (Number(rec.asam_urat || 0) > 0) {
      rows.push({
        nama: 'Asam Urat',
        hasil: rec.asam_urat + ' mg/dL',
        delta: deltas.asam_urat ? (deltas.asam_urat.text + ' vs ' + deltas.asam_urat.prev) : '-',
        rujukan: stEv.jenis_kelamin === 'P' ? '2.4 – 6.0 mg/dL (Wanita)' : '3.4 – 7.0 mg/dL (Pria)',
        status: metaStatusBadge(rec.status_asam_urat || stEv.status_asam_urat).label
      });
    }
    const riskLbl = metaRiskBadge(rec.tingkat_risiko || stEv.tingkat_risiko).label;

    const html = `<div style="max-width:720px;margin:0 auto;font-family:Arial,sans-serif;color:#0F172A;border:1px solid #CBD5E1;border-radius:12px;padding:24px;background:#FFFFFF;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1D4ED8;padding-bottom:12px;margin-bottom:14px;">
        <div>
          <div style="font-size:18px;font-weight:800;color:#1E3A8A;">${S().esc((prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase())}</div>
          <div style="font-size:11px;color:#475569;">${S().esc([prof.alamat_usaha, prof.kota].filter(Boolean).join(', '))}</div>
          <div style="font-size:11px;color:#475569;">No. SIA: ${S().esc(prof.no_sia || '-')} &bull; WA: ${S().esc(prof.wa_usaha || '-')}</div>
        </div>
        <div style="text-align:right;font-size:11px;">
          <div style="font-weight:700;font-size:13px;color:#1D4ED8;">KARTU HASIL CEK KESEHATAN</div>
          <div>No: <b>${S().esc(rec.id_periksa)}</b></div>
          <div>${S().formatTgl(rec.tanggal)}</div>
          <div style="margin-top:4px;font-weight:700;color:#0F172A;">Triage: ${S().esc(riskLbl)}</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12px;background:#F8FAFC;padding:10px 12px;border-radius:8px;margin-bottom:14px;border:1px solid #E2E8F0;">
        <div><b>Nama Pasien:</b> ${S().esc(rec.nama_pasien)}</div>
        <div><b>Gender / Usia:</b> ${_normGenderPem(rec.jenis_kelamin) === 'P' ? 'Perempuan' : 'Laki-laki'}${rec.usia_tahun ? (' / ' + S().esc(rec.usia_tahun) + ' tahun') : ''}${stEv.imt_bmi ? (' · IMT ' + S().esc(stEv.imt_bmi)) : ''}</div>
        <div><b>No. WhatsApp:</b> ${S().esc(rec.no_wa || '-')}</div>
        <div><b>Petugas Pemeriksa:</b> ${S().esc(rec.petugas || '-')}</div>
        ${rec.riwayat_terapi ? `<div style="grid-column:span 2;"><b>Terapi Saat Ini:</b> ${S().esc(rec.riwayat_terapi)}</div>` : ''}
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;">
        <thead>
          <tr style="background:#EFF6FF;color:#1E3A8A;text-align:left;">
            <th style="padding:8px;border:1px solid #CBD5E1;">Parameter</th>
            <th style="padding:8px;border:1px solid #CBD5E1;">Hasil Pengukuran</th>
            <th style="padding:8px;border:1px solid #CBD5E1;">vs Cek Lalu</th>
            <th style="padding:8px;border:1px solid #CBD5E1;">Rujukan Normal</th>
            <th style="padding:8px;border:1px solid #CBD5E1;">Interpretasi</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((row) => `<tr>
            <td style="padding:8px;border:1px solid #CBD5E1;font-weight:600;">${S().esc(row.nama)}</td>
            <td style="padding:8px;border:1px solid #CBD5E1;font-weight:700;font-family:monospace;">${S().esc(row.hasil)}</td>
            <td style="padding:8px;border:1px solid #CBD5E1;font-family:monospace;color:#334155;">${S().esc(row.delta)}</td>
            <td style="padding:8px;border:1px solid #CBD5E1;color:#475569;">${S().esc(row.rujukan)}</td>
            <td style="padding:8px;border:1px solid #CBD5E1;font-weight:700;">${S().esc(row.status)}</td>
          </tr>`).join('')}
        </tbody>
      </table>

      ${rec.keluhan_catatan ? `<div style="font-size:12px;margin-bottom:8px;"><b>Keluhan / Catatan:</b> ${S().esc(rec.keluhan_catatan)}</div>` : ''}
      ${rec.saran_apoteker ? `<div style="font-size:12px;background:#ECFDF5;border:1px solid #A7F3D0;padding:10px;border-radius:8px;margin-bottom:10px;"><b>Saran &amp; Edukasi Apoteker:</b><br/>${S().esc(rec.saran_apoteker)}</div>` : ''}
      ${rec.tgl_kontrol ? `<div style="font-size:12px;background:#EFF6FF;border:1px solid #BFDBFE;padding:8px 10px;border-radius:8px;margin-bottom:12px;"><b>Jadwal Kontrol Berikutnya:</b> ${S().esc(rec.tgl_kontrol)}</div>` : ''}

      <!-- Pengesahan Klinis Permenkes RI No. 73/2016 -->
      <div style="display:flex;justify-content:space-between;margin-top:16px;padding-top:10px;font-size:11px;">
        <div style="text-align:center;width:200px;">
          <div>Pasien / Yang Mewakili,</div>
          <div style="height:45px;"></div>
          <div style="border-top:1px solid #94A3B8;padding-top:3px;font-weight:700;">${S().esc(rec.nama_pasien)}</div>
          <div style="color:#64748B;font-size:9.5px;">Penerima KIE / Informed Consent</div>
        </div>
        <div style="text-align:center;width:230px;">
          <div>${S().esc(prof.kota || 'Makassar')}, ${S().formatTgl(rec.tanggal || new Date().toISOString())}</div>
          <div style="font-weight:600;">Apoteker Pemeriksa / APJ,</div>
          <div style="height:45px;"></div>
          <div style="border-top:1px solid #94A3B8;padding-top:3px;font-weight:700;">${S().esc(rec.petugas || prof.nama_pemilik || prof.nama_apoteker || 'Apoteker Penanggung Jawab')}</div>
          <div style="color:#64748B;font-size:9.5px;">SIPA / SIPTTK: ${S().esc(prof.sipa_pemilik || prof.sipa_apoteker || prof.no_sipa || '-')}</div>
        </div>
      </div>

      <div style="font-size:9.5px;color:#64748B;text-align:center;border-top:1px dashed #CBD5E1;padding-top:8px;margin-top:12px;line-height:1.5;">
        <b>KETENTUAN MEDIS &amp; HUKUM (PERMENKES RI NO. 73 TAHUN 2016):</b><br/>
        Pemeriksaan Point of Care Testing (POCT) di apotek diselenggarakan sebagai skrining awal risiko kesehatan &amp; pemantauan terapi mandiri (Pelayanan Farmasi Klinik). Hasil pemeriksaan ini <u>bukan diagnosa medis definitif</u> pengganti dokter. Apabila terdapat keluhan fisik berlanjut atau hasil di luar rentang normal, silakan berkonsultasi lebih lanjut dengan Dokter.
      </div>
    </div>`;

    S().printHtmlZone(html, true);
  };

  /**
   * SURAT PENGANTAR RUJUKAN PEMERIKSAAN KESEHATAN APOTEK
   * Standar Pelayanan Farmasi Klinik (Permenkes RI No. 73 Tahun 2016)
   */
  global.printSuratRujukanDokter = (idPeriksa) => {
    const rec = (S().AppState.pemeriksaanPasien || []).find((x) => x.id_periksa === idPeriksa);
    if (!rec) {
      if (window.onsShowWarning) window.onsShowWarning('Data pemeriksaan tidak ditemukan.');
      return;
    }
    const prof = (S().getStoreProfile && S().getStoreProfile()) || {};
    const stEv = evalPemeriksaanStatus(rec);

    const redReasons = (stEv.red_flag_reasons && stEv.red_flag_reasons.length)
      ? stEv.red_flag_reasons
      : ['Hasil pemeriksaan POCT berada di luar rentang aman dan memerlukan pemeriksaan diagnostik / penanganan dokter segera.'];

    const noSurat = 'RUJUK/' + (rec.id_periksa || '000') + '/' + (_todayIso().slice(0, 4) || new Date().getFullYear());
    const tglSurat = (() => {
      try {
        return new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Makassar' });
      } catch (_) {
        const c = _witaClockPem(new Date());
        return c ? c.ymd : new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
      }
    })();

    const html = `<div style="max-width:760px;margin:0 auto;font-family:'Times New Roman',Times,serif;color:#0F172A;padding:24px 30px;background:#FFFFFF;line-height:1.6;">
      <!-- KOP RESMI APOTEK -->
      <div style="text-align:center;border-bottom:3px double #0F172A;padding-bottom:10px;margin-bottom:14px;">
        <div style="font-size:18px;font-weight:900;letter-spacing:1px;color:#1E3A8A;">${S().esc((prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase())}</div>
        <div style="font-size:11.5px;color:#334155;">${S().esc([prof.alamat_usaha, prof.kota].filter(Boolean).join(', '))} &bull; Telp/WA: ${S().esc(prof.wa_usaha || '-')}</div>
        <div style="font-size:11px;color:#475569;">No. SIA: ${S().esc(prof.no_sia || '-')} &bull; SIPA APJ: ${S().esc(prof.sipa_pemilik || prof.sipa_apoteker || prof.no_sipa || '-')}</div>
      </div>

      <!-- JUDUL SURAT -->
      <div style="text-align:center;margin-bottom:16px;">
        <div style="font-size:14.5px;font-weight:800;text-decoration:underline;letter-spacing:0.5px;">SURAT PENGANTAR RUJUKAN PEMERIKSAAN KESEHATAN</div>
        <div style="font-size:11.5px;color:#475569;">Nomor: ${S().esc(noSurat)}</div>
      </div>

      <!-- KEPADA -->
      <div style="margin-bottom:12px;font-size:12.5px;">
        <div>Kepada Yth.</div>
        <div style="font-weight:700;">Teman Sejawat Dokter / Dokter Spesialis / Dokter Faskes Terdekat</div>
        <div>Di Tempat</div>
      </div>

      <div style="font-size:12.5px;margin-bottom:10px;text-align:justify;">
        Dengan hormat,<br/>
        Bersama ini kami menghadapkan pasien dari fasilitas pelayanan kefarmasian kami (${S().esc(prof.nama_usaha || 'Apotek ONS Farma')}) untuk mendapatkan evaluasi klinis dan penatalaksanaan medis lebih lanjut:
      </div>

      <!-- DATA PASIEN -->
      <table style="width:100%;font-size:12px;margin-bottom:12px;border-collapse:collapse;">
        <tr><td style="width:150px;padding:2px 0;vertical-align:top;"><b>Nama Pasien</b></td><td style="width:10px;">:</td><td><b>${S().esc(rec.nama_pasien)}</b></td></tr>
        <tr><td style="padding:2px 0;vertical-align:top;">Jenis Kelamin / Usia</td><td>:</td><td>${_normGenderPem(rec.jenis_kelamin) === 'P' ? 'Perempuan' : 'Laki-laki'} / ${rec.usia_tahun ? (S().esc(rec.usia_tahun) + ' Tahun') : '-'}</td></tr>
        <tr><td style="padding:2px 0;vertical-align:top;">Antropometri</td><td>:</td><td>${rec.berat_badan ? ('BB ' + S().esc(rec.berat_badan) + ' kg') : '-'}, ${rec.tinggi_badan ? ('TB ' + S().esc(rec.tinggi_badan) + ' cm') : '-'} ${stEv.imt_bmi ? ('(IMT ' + S().esc(stEv.imt_bmi) + ' kg/m² - ' + S().esc(stEv.status_bmi || 'Normal') + ')') : ''}</td></tr>
        <tr><td style="padding:2px 0;vertical-align:top;">No. Kontak / WA</td><td>:</td><td>${S().esc(rec.no_wa || '-')}</td></tr>
        <tr><td style="padding:2px 0;vertical-align:top;">Keluhan Utama</td><td>:</td><td>${S().esc(rec.keluhan_catatan || 'Pemeriksaan / Skrining Kesehatan Mandiri')}</td></tr>
        <tr><td style="padding:2px 0;vertical-align:top;">Riwayat Terapi Obat</td><td>:</td><td>${S().esc(rec.riwayat_terapi || 'Tidak ada riwayat obat yang dilaporkan')}</td></tr>
      </table>

      <!-- HASIL SKRINING POCT -->
      <div style="font-size:12.5px;font-weight:700;margin-bottom:5px;">Hasil Skrining Point of Care Testing (POCT) Apotek:</div>
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:12px;">
        <thead>
          <tr style="background:#F1F5F9;text-align:left;">
            <th style="padding:5px 8px;border:1px solid #94A3B8;">Pemeriksaan</th>
            <th style="padding:5px 8px;border:1px solid #94A3B8;">Hasil</th>
            <th style="padding:5px 8px;border:1px solid #94A3B8;">Rujukan Normal</th>
            <th style="padding:5px 8px;border:1px solid #94A3B8;">Status / Keterangan</th>
          </tr>
        </thead>
        <tbody>
          ${_hasValidBpPem(rec) ? `<tr>
            <td style="padding:5px 8px;border:1px solid #94A3B8;">Tekanan Darah (Tensi)</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;font-weight:700;">${S().esc(rec.tensi_sistol)}/${S().esc(rec.tensi_diastol)} mmHg ${rec.nadi_bpm ? ('(Nadi: ' + S().esc(rec.nadi_bpm) + ' bpm)') : ''}</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;">&lt; 120/80 mmHg${rec.nadi_bpm ? ' (Nadi 60 - 100 bpm)' : ''}</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;font-weight:700;color:${stEv.status_tensi === 'KRISIS_HIPERTENSI' ? '#DC2626' : '#0F172A'};">${S().esc(metaStatusBadge(rec.status_tensi || stEv.status_tensi).label)}</td>
          </tr>` : ''}
          ${(Number(rec.nadi_bpm || 0) > 0 && !_hasValidBpPem(rec)) ? `<tr>
            <td style="padding:5px 8px;border:1px solid #94A3B8;">Denyut Nadi</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;font-weight:700;">${S().esc(rec.nadi_bpm)} bpm</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;">60 - 100 bpm</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;font-weight:700;color:${Number(rec.nadi_bpm) > 100 || Number(rec.nadi_bpm) < 60 ? '#D97706' : '#0F172A'};">${Number(rec.nadi_bpm) > 100 ? 'Takikardia' : (Number(rec.nadi_bpm) < 60 ? 'Bradikardia' : 'Normal')}</td>
          </tr>` : ''}
          ${Number(rec.gula_darah || 0) > 0 ? `<tr>
            <td style="padding:5px 8px;border:1px solid #94A3B8;">Gula Darah (${S().esc(stEv.gula_jenis || 'GDS')})</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;font-weight:700;">${S().esc(rec.gula_darah)} mg/dL</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;">${S().esc(getGulaRefLabel(stEv.gula_jenis))}</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;font-weight:700;color:${rec.gula_darah >= 300 || rec.gula_darah < 70 ? '#DC2626' : '#0F172A'};">${S().esc(metaStatusBadge(rec.status_gula || stEv.status_gula).label)}</td>
          </tr>` : ''}
          ${Number(rec.kolesterol_total || 0) > 0 ? `<tr>
            <td style="padding:5px 8px;border:1px solid #94A3B8;">Kolesterol Total</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;font-weight:700;">${S().esc(rec.kolesterol_total)} mg/dL</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;">${stEv.is_youth_lipid ? '&lt; 170 mg/dL (Usia &lt;20 th)' : '&lt; 200 mg/dL'}</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;font-weight:700;">${S().esc(metaStatusBadge(rec.status_kolesterol || stEv.status_kolesterol).label)}</td>
          </tr>` : ''}
          ${Number(rec.asam_urat || 0) > 0 ? `<tr>
            <td style="padding:5px 8px;border:1px solid #94A3B8;">Asam Urat</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;font-weight:700;">${S().esc(rec.asam_urat)} mg/dL</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;">${stEv.jenis_kelamin === 'P' ? '2.4 – 6.0 mg/dL' : '3.4 – 7.0 mg/dL'}</td>
            <td style="padding:5px 8px;border:1px solid #94A3B8;font-weight:700;">${S().esc(metaStatusBadge(rec.status_asam_urat || stEv.status_asam_urat).label)}</td>
          </tr>` : ''}
        </tbody>
      </table>

      <!-- INDIKASI RUJUKAN -->
      <div style="background:#FEF2F2;border:1px solid #F87171;border-radius:6px;padding:8px 12px;margin-bottom:12px;font-size:11.5px;">
        <div style="font-weight:700;color:#991B1B;margin-bottom:2px;">Temuan Klinis Kritis / Indikasi Rujukan:</div>
        <ul style="margin:0;padding-left:18px;color:#7F1D1D;">
          ${redReasons.map((r) => `<li>${S().esc(r)}</li>`).join('')}
        </ul>
      </div>

      <!-- TINDAKAN / KIE AWAL -->
      <div style="font-size:12px;margin-bottom:12px;">
        <b>Tindakan Awal &amp; KIE di Apotek:</b><br/>
        ${S().esc(rec.saran_apoteker || 'Pasien telah diistirahatkan, diberikan edukasi gaya hidup & disarankan segera memeriksakan diri ke dokter.')}
      </div>

      <div style="font-size:12px;margin-bottom:16px;text-align:justify;">
        Demikian surat pengantar rujukan ini kami sampaikan sesuai Standar Pelayanan Farmasi Klinik (Permenkes RI No. 73 Tahun 2016). Mohon tatalaksana dan penanganan medis lebih lanjut. Atas perhatian dan kerjasama Teman Sejawat Dokter, kami ucapkan terima kasih.
      </div>

      <!-- TANDA TANGAN -->
      <div style="display:flex;justify-content:flex-end;margin-top:20px;">
        <div style="text-align:center;width:240px;font-size:12px;">
          <div>${S().esc(prof.kota || 'Makassar')}, ${tglSurat}</div>
          <div style="font-weight:700;margin-top:2px;">Apoteker Penanggung Jawab (APJ),</div>
          <div style="height:55px;"></div>
          <div style="border-top:1px solid #0F172A;padding-top:3px;font-weight:700;">( ${S().esc(rec.petugas || prof.nama_pemilik || prof.nama_apoteker || 'apt. Apoteker Penanggung Jawab')} )</div>
          <div style="font-size:11px;color:#475569;">SIPA: ${S().esc(prof.sipa_pemilik || prof.sipa_apoteker || prof.no_sipa || '-')}</div>
        </div>
      </div>
    </div>`;

    S().printHtmlZone(html, true);
  };

  global.printRekapPemeriksaanA4 = () => {
    const subTab = (S().AppState.subTabs && S().AppState.subTabs.pemeriksaan) || 'semua';
    const list = getFilteredRecords(subTab);
    const prof = (S().getStoreProfile && S().getStoreProfile()) || {};
    const html = `<div style="width:210mm;min-height:297mm;padding:14mm;margin:0 auto;font-family:Arial,sans-serif;color:#0F172A;background:#FFFFFF;font-size:11px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0F172A;padding-bottom:10px;margin-bottom:12px;">
        <div>
          <div style="font-size:16px;font-weight:800;">REKAP LOGBOOK PEMERIKSAAN KESEHATAN PASIEN (POCT)</div>
          <div style="font-size:12px;font-weight:700;color:#1E3A8A;">${S().esc((prof.nama_usaha || 'APOTEK ONS FARMA').toUpperCase())}</div>
          <div style="font-size:10px;color:#475569;">${S().esc([prof.alamat_usaha, prof.kota].filter(Boolean).join(', '))} &bull; SIA: ${S().esc(prof.no_sia || '-')}</div>
        </div>
        <div style="text-align:right;font-size:10px;">
          <div>Kategori: <b>${S().esc(subTab.toUpperCase())}</b></div>
          <div>Dicetak: ${S().esc((() => { try { return new Date().toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }) + ' WITA'; } catch (_) { const c = _witaClockPem(new Date()); return c ? `${c.day}/${c.month}/${c.year} ${c.hms} WITA` : new Date().toLocaleString('id-ID'); } })())}</div>
          <div>Total Baris: <b>${list.length} Pemeriksaan</b></div>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:10px;">
        <thead>
          <tr style="background:#F1F5F9;text-align:left;">
            <th style="padding:6px;border:1px solid #CBD5E1;">Tanggal &amp; Kode</th>
            <th style="padding:6px;border:1px solid #CBD5E1;">Pasien (L/P)</th>
            <th style="padding:6px;border:1px solid #CBD5E1;">TD / Nadi</th>
            <th style="padding:6px;border:1px solid #CBD5E1;">Gula Darah</th>
            <th style="padding:6px;border:1px solid #CBD5E1;">Kolesterol</th>
            <th style="padding:6px;border:1px solid #CBD5E1;">Asam Urat</th>
            <th style="padding:6px;border:1px solid #CBD5E1;">Triage &amp; Kontrol</th>
          </tr>
        </thead>
        <tbody>
          ${list.map((r) => {
            const ev = evalPemeriksaanStatus(r);
            return `<tr>
              <td style="padding:5px;border:1px solid #CBD5E1;font-family:monospace;">${S().formatTgl(r.tanggal)}<br/>${S().esc(r.id_periksa)}</td>
              <td style="padding:5px;border:1px solid #CBD5E1;"><b>${S().esc(r.nama_pasien)}</b> (${_normGenderPem(r.jenis_kelamin) === 'P' ? 'P' : 'L'}${r.usia_tahun ? ('/' + S().esc(r.usia_tahun) + 'th') : ''})<br/>WA: ${S().esc(r.no_wa || '-')}</td>
              <td style="padding:5px;border:1px solid #CBD5E1;font-family:monospace;">${(() => {
                const hasBp = _hasValidBpPem(r);
                const hasNadi = Number(r.nadi_bpm || 0) > 0;
                if (hasBp && hasNadi) return `${S().esc(r.tensi_sistol)}/${S().esc(r.tensi_diastol)} mmHg<br/>Nadi ${S().esc(r.nadi_bpm)} bpm`;
                if (hasBp) return `${S().esc(r.tensi_sistol)}/${S().esc(r.tensi_diastol)} mmHg`;
                if (hasNadi) return `Nadi ${S().esc(r.nadi_bpm)} bpm`;
                return '-';
              })()}</td>
              <td style="padding:5px;border:1px solid #CBD5E1;font-family:monospace;">${r.gula_darah ? (S().esc(r.gula_jenis || 'GDS') + ' ' + S().esc(r.gula_darah)) : '-'}</td>
              <td style="padding:5px;border:1px solid #CBD5E1;font-family:monospace;">${r.kolesterol_total ? (S().esc(r.kolesterol_total) + ' mg/dL') : '-'}</td>
              <td style="padding:5px;border:1px solid #CBD5E1;font-family:monospace;">${r.asam_urat ? (S().esc(r.asam_urat) + ' mg/dL') : '-'}</td>
              <td style="padding:5px;border:1px solid #CBD5E1;"><b>${S().esc(metaRiskBadge(r.tingkat_risiko || ev.tingkat_risiko).label)}</b>${r.tgl_kontrol ? ('<br/>Kontrol: ' + S().esc(r.tgl_kontrol)) : ''}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
    S().printHtmlZone(html, true);
  };

  global.exportPemeriksaanXlsx = (fmt) => {
    const subTab = (S().AppState.subTabs && S().AppState.subTabs.pemeriksaan) || 'semua';
    const list = getFilteredRecords(subTab);
    if (!list.length) {
      global.toast('Tidak ada data pemeriksaan untuk diekspor.', 'warn');
      return;
    }
    const headers = [
      { key: 'id_periksa', label: 'ID Pemeriksaan', type: 'text', width: 18 },
      { key: 'tanggal', label: 'Tanggal Cek', type: 'text', width: 18 },
      { key: 'nama_pasien', label: 'Nama Pasien', type: 'wrap', width: 24 },
      { key: 'no_wa', label: 'No. WhatsApp', type: 'text', width: 16 },
      { key: 'gender_usia', label: 'Gender / Usia', type: 'text', width: 15 },
      { key: 'imt_bmi', label: 'IMT (BMI)', type: 'text', width: 12 },
      { key: 'tensi', label: 'Tekanan Darah (mmHg)', type: 'text', width: 18 },
      { key: 'status_tensi', label: 'Status Tensi', type: 'status', width: 16 },
      { key: 'gula', label: 'Gula Darah (mg/dL)', type: 'text', width: 18 },
      { key: 'status_gula', label: 'Status Gula', type: 'status', width: 16 },
      { key: 'kolesterol_total', label: 'Kolesterol Total', type: 'int', width: 16 },
      { key: 'status_kolesterol', label: 'Status Kolesterol', type: 'status', width: 16 },
      { key: 'asam_urat', label: 'Asam Urat (mg/dL)', type: 'text', width: 16 },
      { key: 'status_asam_urat', label: 'Status Asam Urat', type: 'status', width: 16 },
      { key: 'tingkat_risiko', label: 'Triage Risiko', type: 'status', width: 15 },
      { key: 'tgl_kontrol', label: 'Jadwal Kontrol', type: 'date', width: 14 },
      { key: 'biaya_cek', label: 'Biaya Cek (Rp)', type: 'currency', sum: true, width: 16 },
      { key: 'saran_apoteker', label: 'Saran Apoteker', type: 'wrap', width: 34 }
    ];
    const rows = list.map((r) => {
      const ev = evalPemeriksaanStatus(r);
      const jkNorm = _normGenderPem(r.jenis_kelamin) || '-';
      return {
        id_periksa: r.id_periksa || '',
        tanggal: _toLocalDateTime(r.tanggal),
        nama_pasien: r.nama_pasien || '',
        no_wa: r.no_wa || '',
        gender_usia: jkNorm + (r.usia_tahun ? (' / ' + r.usia_tahun + ' th') : ''),
        imt_bmi: ev.imt_bmi || '',
        tensi: _hasValidBpPem(r) ? (r.tensi_sistol + '/' + r.tensi_diastol) : '',
        status_tensi: r.status_tensi || ev.status_tensi || '',
        gula: r.gula_darah ? ((r.gula_jenis || 'GDS') + ': ' + r.gula_darah) : '',
        status_gula: r.status_gula || ev.status_gula || '',
        kolesterol_total: Number(r.kolesterol_total || 0) || '',
        status_kolesterol: r.status_kolesterol || ev.status_kolesterol || '',
        asam_urat: Number(r.asam_urat || 0) || '',
        status_asam_urat: r.status_asam_urat || ev.status_asam_urat || '',
        tingkat_risiko: r.tingkat_risiko || ev.tingkat_risiko || 'NORMAL',
        tgl_kontrol: r.tgl_kontrol || '',
        biaya_cek: Number(r.biaya_cek || 0),
        saran_apoteker: r.saran_apoteker || ''
      };
    });
    const prof = typeof S().getStoreProfile === 'function' ? S().getStoreProfile() : {};
    const apotekName = prof.nama_usaha || 'Apotek ONS Farma';
    const dStamp = _todayIso();
    S().exportDataset(fmt || 'xlsx', `Rekap Pemeriksaan Kesehatan (POCT) - ${apotekName}`, `Rekap_Pemeriksaan_POCT_${subTab}_${dStamp}`, headers, rows, {
      sheetName: 'Rekap_POCT',
      subtitle: `Filter: ${subTab.toUpperCase()} • ${rows.length} pasien | Dicetak ${S().formatTgl(new Date().toISOString(), true)}`
    });
  };

  global.deletePemeriksaanRecord = (idPeriksa) => withPemLock('deletePemeriksaan:' + idPeriksa, async () => {
    const ok = await window.onsConfirmDelete({
      title: 'Hapus Rekam Pemeriksaan',
      itemName: idPeriksa,
      message: `Apakah Anda yakin ingin menghapus data pemeriksaan <b>${S().esc(idPeriksa)}</b> dari riwayat?`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Tidak'
    });
    if (!ok) return;
    const targetRec = (S().AppState.pemeriksaanPasien || []).find((x) => x.id_periksa === idPeriksa) || null;
    const recCab = targetRec ? _resolveWriteBranchPem(targetRec) : '';
    _setPemBtnsBusy("deletePemeriksaanRecord('" + idPeriksa + "'", true);
    try {
      const res = await API().callApi(
        'pemeriksaan.delete',
        { id_periksa: idPeriksa },
        recCab ? { isWrite: true, cabang_id: recCab } : { isWrite: true }
      );
      S().AppState.pemeriksaanPasien = (S().AppState.pemeriksaanPasien || []).filter((x) => x.id_periksa !== idPeriksa);
      const revRows = res && res.reversal_jurnal
        ? (Array.isArray(res.reversal_jurnal) ? res.reversal_jurnal : [res.reversal_jurnal])
        : [];
      if (revRows.length && Array.isArray(S().AppState.jurnalKeuangan)) {
        revRows.forEach((rj) => {
          if (rj && typeof rj === 'object') {
            _upsertPemArrByIds(S().AppState.jurnalKeuangan, rj, ['id_jurnal'], true);
          }
        });
      }
      const updatedMember = res && (res.member || res.updated_member);
      if (updatedMember && updatedMember.id_member && Array.isArray(S().AppState.members)) {
        _upsertPemArrByIds(S().AppState.members, updatedMember, ['id_member'], false);
      } else if (Array.isArray(S().AppState.members)) {
        S().AppState.members.forEach((m) => {
          if (!m || !m.riwayat_skrining_json) return;
          const matchesId = targetRec && targetRec.id_member && m.id_member === targetRec.id_member;
          if (!matchesId && String(m.riwayat_skrining_json).indexOf(idPeriksa) === -1) return;
          try {
            const parsedHist = typeof m.riwayat_skrining_json === 'string'
              ? JSON.parse(m.riwayat_skrining_json)
              : m.riwayat_skrining_json;
            if (Array.isArray(parsedHist)) {
              const filtered = parsedHist.filter((entry) => !entry || entry.id_periksa !== idPeriksa);
              m.riwayat_skrining_json = JSON.stringify(filtered);
            }
          } catch (_) {}
        });
      }
      global.toast('Data pemeriksaan dihapus.', 'ok');
      if (!(S().AppState && S().AppState._isLocalBackupPreview) && typeof global.syncAfterWrite === 'function') {
        await global.syncAfterWrite();
      } else if (typeof global.renderActiveView === 'function') {
        global.renderActiveView();
      }
    } catch (e) {
      global.toast(e.message || 'Gagal menghapus data pemeriksaan.', 'err');
    } finally {
      _setPemBtnsBusy("deletePemeriksaanRecord('" + idPeriksa + "'", false);
    }
  });


  global.openCatatPemeriksaanModal = (focus) => {
    if (typeof global.openPemeriksaanModal === 'function') {
      global.openPemeriksaanModal(null, focus || 'semua');
    }
  };
  global.catatPemeriksaan = global.openCatatPemeriksaanModal;

  global.ONSViewsPemeriksaan = {
    renderPemeriksaanView,
    evalPemeriksaanStatus,
    buildPemeriksaanWaText,
    buildKontrolReminderWaText,
    buildAutoAdvice,
    getPatientHistory,
    getPreviousCheckup,
    getFilteredRecords,
    _parsePemTsMs,
    computeAllDeltas,
    printSuratRujukanDokter: (idPeriksa) => (typeof global.printSuratRujukanDokter === 'function' ? global.printSuratRujukanDokter(idPeriksa) : null)
  };

  function _resetPemModuleDrafts() {
    if (_pemSearchTimer) {
      clearTimeout(_pemSearchTimer);
      _pemSearchTimer = null;
    }
    searchQ = '';
    filterMode = 'SEMUA';
    modalFocusOnly = false;
    modalFocusParam = 'semua';
    waModalMode = 'HASIL';
    showClinicalMatrix = true;
  }

  function _snapshotPemModuleDrafts() {
    const prevSearchQ = searchQ;
    const prevFilterMode = filterMode;
    const prevModalFocusOnly = modalFocusOnly;
    const prevModalFocusParam = modalFocusParam;
    const prevWaModalMode = waModalMode;
    const prevShowClinicalMatrix = showClinicalMatrix;
    return () => {
      if (_pemSearchTimer) {
        clearTimeout(_pemSearchTimer);
        _pemSearchTimer = null;
      }
      searchQ = prevSearchQ;
      filterMode = prevFilterMode;
      modalFocusOnly = prevModalFocusOnly;
      modalFocusParam = prevModalFocusParam;
      waModalMode = prevWaModalMode;
      showClinicalMatrix = prevShowClinicalMatrix;
    };
  }

  if (typeof global._onsRegisterDraftReset === 'function') {
    global._onsRegisterDraftReset(_resetPemModuleDrafts, _snapshotPemModuleDrafts);
  } else {
    global._onsPendingDraftResets = global._onsPendingDraftResets || [];
    global._onsPendingDraftResets.push([_resetPemModuleDrafts, _snapshotPemModuleDrafts]);
  }
})(window);
