/* =====================================================================
   Dashboard laptop — Efata Group
   - Hanya melihat. Pencatatan tetap lewat aplikasi HP (satu tempat input).
     Satu pengecualian: pembayaran klien (catat & hapus), khusus Admin,
     lewat Data.addPayment / Data.deleteRow('payments').
   - Lapisan data dipakai bersama aplikasi HP (../js/store.js): Supabase atau
     mode demo, dengan aturan akses yang sama.
   - Mandor: menu Keuangan dan semua angka uang tidak ditampilkan, dan data
     keuangan memang tidak pernah diambil (di Supabase juga ditolak RLS).
   Catatan: kondisi(), SHAPES, financeIndex(), dan fungsi dokumentasi foto
   (milestonesOf … docStatus), serta materialAlert() dan materialStatus()
   disalin dari app/js/app.js.
   Bila aturan di sana berubah, samakan di sini.
   ===================================================================== */
(function () {
  'use strict';
  const cfg = window.APP_CONFIG || {};
  const D = window.Data;

  // ------------------------------------------------------------ konstanta
  const COMPANIES = cfg.COMPANIES || ['CV Efata Jaya Truss', 'PT Reswara Jaya Semesta'];
  const STAGES = { survei: 'Survei', penawaran: 'Penawaran', berjalan: 'Berjalan', selesai: 'Selesai', komplain: 'Komplain', batal: 'Batal' };
  const STAGE_ORDER = ['survei', 'penawaran', 'berjalan', 'komplain', 'selesai', 'batal'];
  const PHASES = { sebelum: 'Sebelum', progres: 'Progres', sesudah: 'Sesudah' };
  const PAY_KIND = { dp: 'DP', termin: 'Termin', pelunasan: 'Pelunasan', lainnya: 'Lainnya' };
  const EXP_CAT = { material: 'Material', alat: 'Alat', bbm: 'BBM', upah: 'Upah', konsumsi: 'Konsumsi', transport: 'Transport', lainnya: 'Lainnya' };
  const PAY_METHOD = { tunai: 'Tunai', transfer: 'Transfer' };
  const FUND = { kas: 'Kas', pribadi: 'Uang pribadi', kasbon: 'Kasbon' };
  const ROLES = { admin: 'Admin', mandor: 'Mandor', viewer: 'Keluarga' };
  const DEAL = ['berjalan', 'selesai', 'komplain'];
  const SLEMAN = [-7.7156, 110.3555];
  const CO_KEY = 'efata_dash_company';

  const SHAPES = {
    ok: { d: 'M6 1a5 5 0 1 0 0 10A5 5 0 0 0 6 1z', fill: '#157347' },
    warn: { d: 'M1 1h10v10H1z', fill: '#9A5B00' },
    bad: { d: 'M5.13 1.5a1 1 0 0 1 1.74 0l4.5 8a1 1 0 0 1-.87 1.5H1.5a1 1 0 0 1-.87-1.5z', fill: '#C81E1E' },
    off: { d: 'M6 2a4 4 0 1 0 0 8A4 4 0 0 0 6 2z', fill: 'none', stroke: '#4B5563' },
  };

  const ICONS = {
    grid: '<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
    report: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    phoneApp: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
    logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    next: '<path d="m9 5 7 7-7 7"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    chat: '<path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5z"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    cloudOff: '<path d="M7 18a5 5 0 0 1-1.5-9.8M10 6.3A6 6 0 0 1 19 10a4 4 0 0 1 1.5 7.4M3 3l18 18"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
  };
  const icon = (n, size) => `<svg class="ic" width="${size || 22}" height="${size || 22}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
  const shapeSvg = (k, size) => {
    const s = SHAPES[k] || SHAPES.ok;
    return `<svg width="${size || 12}" height="${size || 12}" viewBox="0 0 12 12" aria-hidden="true"><path d="${s.d}" fill="${s.fill}" ${s.stroke ? `stroke="${s.stroke}" stroke-width="2"` : ''}/></svg>`;
  };
  const pill = c => `<span class="pill ${c.key}">${shapeSvg(c.key)}${esc(c.word)}</span>`;

  // ------------------------------------------------------------ helper
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rupiah = n => 'Rp ' + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(Number(n) || 0));
  const rupiahShort = n => {
    n = Number(n) || 0; const a = Math.abs(n);
    if (a >= 1e9) return 'Rp ' + (n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' M';
    if (a >= 1e6) return 'Rp ' + (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
    return rupiah(n);
  };
  // Angka besar: "Rp" & satuan kecil, angkanya besar
  function moneyBig(n) {
    n = Number(n) || 0; const a = Math.abs(n);
    let v, u = '';
    if (a >= 1e9) { v = (n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 }); u = 'M'; }
    else if (a >= 1e6) { v = (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }); u = 'jt'; }
    else v = Math.round(n).toLocaleString('id-ID');
    return `<span class="t18">Rp</span><span class="t40">${esc(v)}</span>${u ? `<span class="t18">${u}</span>` : ''}`;
  }
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const asDate = d => new Date(String(d).length === 10 ? d + 'T00:00:00' : d);
  const fmtDate = d => d ? asDate(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';
  const fmtShort = d => d ? asDate(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : '–';
  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const dayDiff = (a, b) => Math.round((asDate(a) - asDate(b)) / 864e5);
  const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const relDay = d => { const n = dayDiff(today(), d); return n === 0 ? 'Hari ini' : n === 1 ? 'Kemarin' : n > 1 && n < 7 ? `${n} hari lalu` : fmtShort(d); };
  const hasCoord = p => p && p.lat != null && p.lng != null && p.lat !== '' && p.lng !== '';
  const gmaps = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  const telHref = p => 'tel:' + String(p || '').replace(/[^\d+]/g, '');
  const waHref = p => { let d = String(p || '').replace(/[^\d]/g, ''); if (d.startsWith('0')) d = '62' + d.slice(1); return 'https://wa.me/' + d; };
  const initial = s => esc(String(s || '?').trim().slice(0, 1).toUpperCase());
  const coShort = s => String(s || '–').split(' ').slice(0, 2).join(' ');
  const num = (n, d) => (n == null || n === '' || isNaN(n)) ? '–' : Number(n).toLocaleString('id-ID', { maximumFractionDigits: d == null ? 2 : d });
  const errMsg = e => (D.isNetworkError(e) ? 'Tidak ada koneksi internet.' : (e && e.message) || String(e));

  // Tampilan Terang / Gelap / Ikuti HP — kunci & aturan sama dengan aplikasi HP
  const THEMES = [['terang', 'Terang'], ['gelap', 'Gelap'], ['hp', 'Ikuti HP']];
  const darkQuery = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function getTheme() { try { return localStorage.getItem('efata_theme') || 'terang'; } catch (e) { return 'terang'; } }
  function applyTheme() {
    const t = getTheme();
    const dark = t === 'gelap' || (t === 'hp' && !!darkQuery && darkQuery.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const meta = $('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', dark ? '#101010' : '#EEF1F5');
    $$('[data-theme-pick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themePick === t)));
  }
  function setTheme(t) { try { localStorage.setItem('efata_theme', t); } catch (e) { /* abaikan */ } applyTheme(); }
  if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener('change', () => { if (getTheme() === 'hp') applyTheme(); });
  const themePicker = () => `<div class="seg theme-seg" role="group" aria-label="Tampilan">${THEMES.map(([k, l]) => `<button type="button" data-theme-pick="${k}" aria-pressed="${getTheme() === k}">${l}</button>`).join('')}</div>`;

  // ------------------------------------------------------------ dokumentasi foto per STA
  // Disalin dari app/js/app.js (milestonesOf, staPoints, cellKey, isDue, distM,
  // photoFlags, docStatus). Bila aturan di sana berubah, samakan di sini.
  const DEFAULT_MS = [0, 25, 50, 100];
  const fmtSta = m => { m = Math.round(Number(m) || 0); return `${Math.floor(m / 1000)}+${String(m % 1000).padStart(3, '0')}`; };
  function milestonesOf(p) {
    const m = Array.isArray(p.photo_milestones) ? p.photo_milestones : DEFAULT_MS;
    return m.map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);
  }
  // Titik STA proyek. Proyek tanpa STA dianggap satu titik (null = seluruh proyek).
  function staPoints(p) {
    const L = Number(p.length_m), step = Number(p.sta_interval_m) || 25;
    if (!p.sta_enabled || !(L > 0)) return [null];
    const s = Number(p.sta_start_m) || 0, pts = [];
    for (let x = 0; x < L && pts.length < 400; x += step) pts.push(Math.round((s + x) * 100) / 100);
    if (pts[pts.length - 1] !== s + L) pts.push(s + L);
    return pts;
  }
  const cellKey = (pt, m) => `${pt == null ? 'x' : Math.round(pt * 100)}|${m}`;
  // Tahap foto m wajib ada bila pekerjaan sudah mencapai m%
  const isDue = (p, m) => p.status === 'selesai' || p.status === 'komplain' || (p.status === 'berjalan' && (p.progress || 0) >= m);
  function distM(a, b) {
    const R = 6371000, r = x => x * Math.PI / 180;
    const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // Tanda foto yang perlu dicek: dari galeri, tanpa GPS, atau lokasinya janggal
  function photoFlags(p, photos) {
    const flags = {};
    const add = (id, why) => { (flags[id] = flags[id] || []).push(why); };
    const docs = photos.filter(x => x.milestone != null);
    const byPt = {};
    docs.forEach(x => {
      if (x.source === 'galeri') add(x.id, 'Diambil dari galeri, bukan kamera langsung');
      if (!hasCoord(x)) { add(x.id, 'Tanpa titik GPS'); return; }
      if (p.sta_enabled && x.sta_m != null && hasCoord(p)) {
        const expect = Math.abs(Number(x.sta_m) - (Number(p.sta_start_m) || 0));
        if (distM(p, x) > expect + 100) add(x.id, `Lokasi ${Math.round(distM(p, x))} m dari titik awal, padahal STA ini ${Math.round(expect)} m`);
      }
      const k = x.sta_m == null ? 'x' : String(Math.round(x.sta_m * 100));
      (byPt[k] = byPt[k] || []).push(x);
    });
    if (p.sta_enabled) {
      Object.values(byPt).forEach(list => {
        const sorted = list.slice().sort((a, b) => String(a.taken_at).localeCompare(String(b.taken_at)));
        const ref = sorted[0];
        sorted.slice(1).forEach(x => { const d = distM(ref, x); if (d > 75) add(x.id, `Lokasi beda ${Math.round(d)} m dari foto lain di STA ini`); });
      });
    }
    return flags;
  }
  // Ringkasan kelengkapan dokumentasi satu proyek
  function docStatus(p, photos) {
    const pts = staPoints(p), ms = milestonesOf(p);
    const mine = photos.filter(x => x.project_id === p.id && x.milestone != null);
    const cells = {};
    pts.forEach(pt => ms.forEach(m => { cells[cellKey(pt, m)] = { pt, m, photos: [], due: isDue(p, m) }; }));
    mine.forEach(x => {
      let pt = null;
      if (pts[0] != null) {
        if (x.sta_m == null) return;
        pt = pts.reduce((best, cur) => Math.abs(cur - x.sta_m) < Math.abs(best - x.sta_m) ? cur : best, pts[0]);
      }
      const c = cells[cellKey(pt, Number(x.milestone))];
      if (c) c.photos.push(x);
    });
    const all = Object.values(cells);
    const have = all.filter(c => c.photos.length).length;
    const missing = all.filter(c => c.due && !c.photos.length);
    const flags = photoFlags(p, mine);
    const next = missing[0] || all.find(c => !c.photos.length) || null;
    return { pts, ms, cells, total: all.length, have, missing: missing.length, flagged: Object.keys(flags).length, flags, next, pct: all.length ? Math.round(have / all.length * 100) : 100 };
  }

  // ------------------------------------------------------------ material: pengingat
  // Disalin dari app/js/app.js (MAT_STATUS, STAGE_EARLY, stageText, materialAlert,
  // materialStatus). Bila aturan di sana berubah, samakan di sini.
  const MAT_STATUS = { belum: 'Belum dipesan', dipesan: 'Dipesan', tiba: 'Tiba di lokasi' };
  const STAGE_EARLY = 15; // mulai diingatkan saat progres 15% sebelum tahap yang dibutuhkan
  const stageText = s => Number(s) === 0 ? 'sebelum mulai' : `sebelum progres ${s}%`;
  // Pengingat satu material: level 2 = terlambat, 1 = segera siapkan, 0 = belum waktunya, -1 = tiba
  function materialAlert(m, p) {
    if (m.status === 'tiba') return { key: 'ok', word: 'Tiba', why: m.arrived_at ? `Tiba ${fmtShort(m.arrived_at)}${nameOf(m.arrived_by) ? ' · ' + nameOf(m.arrived_by) : ''}` : 'Sudah di lokasi', level: -1 };
    if (!p || p.status === 'batal' || p.status === 'selesai') return { key: 'off', word: MAT_STATUS[m.status], why: '', level: 0 };
    let level = 0;
    const why = [];
    const lead = m.lead_days == null ? 3 : Number(m.lead_days);
    const running = ['berjalan', 'komplain'].includes(p.status);
    if (m.needed_date) {
      const left = dayDiff(m.needed_date, today());
      if (left < 0) { level = 2; why.push(`dibutuhkan ${fmtShort(m.needed_date)}, lewat ${-left} hari`); }
      else if (left <= lead) { level = Math.max(level, 1); why.push(left === 0 ? 'dibutuhkan hari ini' : `dibutuhkan ${fmtShort(m.needed_date)}, ${left} hari lagi`); }
      else why.push(`dibutuhkan ${fmtShort(m.needed_date)}`);
    }
    if (m.needed_stage != null && m.needed_stage !== '') {
      const s = Number(m.needed_stage), prog = p.progress || 0;
      if (s === 0) {
        if (running) { level = 2; why.push('dibutuhkan sebelum mulai, pekerjaan sudah berjalan'); }
        else if (p.start_date && dayDiff(p.start_date, today()) <= lead) { level = Math.max(level, 1); why.push(`sebelum mulai (${fmtShort(p.start_date)})`); }
        else why.push('sebelum mulai');
      } else if (running && prog >= s) { level = 2; why.push(`${stageText(s)}, progres sudah ${prog}%`); }
      else if (running && prog >= s - STAGE_EARLY) { level = Math.max(level, 1); why.push(`${stageText(s)}, progres ${prog}%`); }
      else why.push(stageText(s));
    }
    const ordered = m.status === 'dipesan';
    if (level === 2) return { key: ordered ? 'warn' : 'bad', word: ordered ? 'Belum tiba' : 'Terlambat', why: why.join(' · '), level };
    if (level === 1) return { key: 'warn', word: ordered ? 'Tunggu tiba' : 'Siapkan', why: why.join(' · '), level };
    return { key: 'off', word: MAT_STATUS[m.status], why: why.join(' · ') || 'Belum ada jadwal', level };
  }
  // Ringkasan material satu proyek
  function materialStatus(p, list) {
    const mine = list.filter(m => m.project_id === p.id);
    const alerts = mine.map(m => ({ m, a: materialAlert(m, p) }));
    return {
      list: mine, alerts,
      late: alerts.filter(x => x.a.level === 2).length,
      soon: alerts.filter(x => x.a.level === 1).length,
      arrived: mine.filter(m => m.status === 'tiba').length,
    };
  }

  // Kondisi proyek (sama dengan aplikasi HP)
  function kondisi(p) {
    const prog = p.progress || 0;
    if (p.status === 'batal') return { key: 'off', word: 'Batal', why: 'Proyek dibatalkan', rank: 9 };
    if (p.status === 'selesai') return { key: 'ok', word: 'Selesai', why: '', rank: 8 };
    if (p.status === 'komplain') return { key: 'bad', word: 'Komplain', why: 'Ada keluhan klien yang belum selesai ditangani', rank: 0 };
    if (p.status === 'berjalan' && p.target_date && p.target_date < today()) {
      const n = dayDiff(today(), p.target_date);
      return { key: 'bad', word: 'Lewat target', why: `Lewat target ${n} hari, progres baru ${prog}%`, rank: 1 };
    }
    if (p.status === 'berjalan' && p.target_date) {
      const left = dayDiff(p.target_date, today());
      if (left <= 7 && prog < 90) return { key: 'warn', word: 'Mepet target', why: `Sisa ${left} hari, progres baru ${prog}%`, rank: 2 };
    }
    const mat = state.matIdx[p.id];
    if (mat && mat.late > 0) return { key: 'warn', word: 'Material terlambat', why: `${mat.late} material belum tiba padahal sudah dibutuhkan`, rank: 2.2 };
    const doc = state.docIdx[p.id];
    if (doc && doc.missing > 0) return { key: 'warn', word: 'Foto kurang', why: `${doc.missing} foto dokumentasi belum ada`, rank: 2.5 };
    if (mat && mat.soon > 0) return { key: 'warn', word: 'Siapkan material', why: `${mat.soon} material perlu disiapkan`, rank: 2.7 };
    if ((p.status === 'survei' || p.status === 'penawaran') && !hasCoord(p)) return { key: 'warn', word: 'Titik belum ada', why: 'Titik lokasi belum dicatat', rank: 3 };
    return { key: 'ok', word: 'Lancar', why: '', rank: 5 };
  }
  const byUrgency = (a, b) => kondisi(a).rank - kondisi(b).rank || String(a.target_date || '9').localeCompare(String(b.target_date || '9'));
  const isActive = p => !['selesai', 'batal'].includes(p.status);

  function financeIndex(fin) {
    const idx = {};
    const get = id => (idx[id] = idx[id] || { contract: 0, paid: 0, spent: 0 });
    if (!fin) return idx;
    fin.finance.forEach(f => { get(f.project_id).contract = Number(f.contract_value) || 0; });
    fin.payments.forEach(p => { get(p.project_id).paid += Number(p.amount) || 0; });
    fin.expenses.forEach(x => { if (x.project_id) get(x.project_id).spent += Number(x.amount) || 0; });   // pembelian umum tidak masuk proyek mana pun
    return idx;
  }
  const ZERO = { contract: 0, paid: 0, spent: 0 };

  // ------------------------------------------------------------ state
  const state = {
    user: null, profiles: [], projects: [], fin: null, fx: {}, reports: [], fresh: true, loadedAt: 0,
    company: (() => { try { return localStorage.getItem(CO_KEY) || ''; } catch (e) { return ''; } })(),
    sorts: {}, q: '', stage: '', cond: '', view: 'tabel', repKind: '',
    maps: [], page: null, drawerId: null, docIdx: {}, matIdx: {}, materials: [],
  };
  const can = {
    seeFinance: () => !!state.user && ['admin', 'viewer'].includes(state.user.role),
    // Satu-satunya isian di dashboard: pembayaran klien, khusus Admin (database juga membatasi)
    editPayments: () => !!state.user && state.user.role === 'admin',
  };
  const nameOf = id => { const p = state.profiles.find(x => x.id === id); return p ? (p.full_name || p.email) : ''; };
  const scoped = () => state.company ? state.projects.filter(p => p.company === state.company) : state.projects;
  const projById = id => state.projects.find(p => p.id === id);
  const fOf = id => state.fx[id] || ZERO;

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }

  // ------------------------------------------------------------ data
  async function loadData() {
    const finOk = can.seeFinance();
    const [pr, fin, rep, profiles, phIdx, mats] = await Promise.all([
      D.projects(),
      finOk ? D.finance() : Promise.resolve(null),   // Mandor: keuangan tidak diambil sama sekali
      D.recentReports(100),
      D.profiles().catch(() => []),
      D.photoIndex().catch(() => ({ list: [] })),     // data foto tanpa file, untuk status "Foto kurang"
      D.materials().catch(() => ({ list: [] })),      // material tanpa harga: boleh dilihat semua peran
    ]);
    state.projects = pr.list;
    state.photoIdx = phIdx.list || [];
    state.materials = mats.list || [];
    state.profiles = profiles;   // dipakai materialAlert (nama yang menandai tiba)
    state.docIdx = {}; state.matIdx = {};
    pr.list.forEach(p => { state.docIdx[p.id] = docStatus(p, state.photoIdx); state.matIdx[p.id] = materialStatus(p, state.materials); });
    state.fin = fin;
    state.fx = financeIndex(fin);
    state.reports = rep.list;
    state.profiles = profiles;
    state.fresh = pr.fresh && rep.fresh && (!fin || fin.fresh);
    state.loadedAt = Date.now();
  }

  // ------------------------------------------------------------ mulai
  async function boot() {
    try {
      state.user = await D.boot();
      if (!state.user) return renderLogin();
      await afterLogin();
    } catch (e) {
      $('#app').innerHTML = `<div class="login"><div class="note bad">${icon('alert')}<div><p class="b">Gagal memuat</p><p>${esc(errMsg(e))}</p></div></div><button class="btn outline" onclick="location.reload()">Muat ulang</button></div>`;
    }
  }

  async function afterLogin() {
    if (!state.user.role) {
      $('#app').innerHTML = `<div class="login"><div class="note warn">${icon('info')}<p>Akun ini belum diberi peran. Minta Admin mengatur peran lewat aplikasi HP (menu Akun → Tim).</p></div><button class="btn outline" data-out>${icon('logout', 20)}Keluar</button></div>`;
      $('[data-out]').addEventListener('click', signOut);
      return;
    }
    $('#app').innerHTML = '<div class="loading full"><span class="spinner"></span>Memuat data…</div>';
    await loadData();
    renderShell();
    route();
  }

  async function signOut() {
    try { await D.signOut(); } catch (e) { toast(errMsg(e)); return; }
    state.user = null; state.page = null; closeDrawer(true);
    history.replaceState(null, '', location.pathname);
    renderLogin();
  }

  // ------------------------------------------------------------ masuk
  function renderLogin() {
    cleanupMaps();
    const demo = D.mode === 'demo';
    const roleText = { admin: 'Semua menu termasuk keuangan', viewer: 'Semua menu termasuk keuangan, hanya melihat', mandor: 'Proyek dan laporan lapangan, tanpa keuangan' };
    $('#app').innerHTML = `
      <div class="login">
        <img class="login-logo" src="../assets/logo-efata.png" alt="CV Efata Jaya Truss">
        <h1 class="t24 b">Dashboard Efata Group</h1>
        <p class="sec">Ringkasan semua proyek, peta, keuangan, dan laporan lapangan. Pencatatan tetap lewat aplikasi HP.</p>
        ${demo ? `
          <div class="note demo">${icon('info')}<p>Mode demo. Data contohnya sama dengan aplikasi HP di browser ini.</p></div>
          <p class="t14 s sec">Masuk sebagai</p>
          <div class="rows" style="gap:12px">${D.remote.profilesList.map(p => `
            <button class="tile" data-demo="${esc(p.id)}"><span class="tile-ic">${icon(p.role === 'admin' ? 'user' : p.role === 'mandor' ? 'pen' : 'users')}</span>
              <span class="grow"><span class="t16 b">${esc(ROLES[p.role])}</span><span class="t14 sec">${roleText[p.role]}</span></span>${icon('next', 20)}</button>`).join('')}
          </div>` : `
          <form class="rows" style="gap:16px" data-login>
            <div class="field"><label for="em">Email</label><input id="em" type="email" autocomplete="username" required placeholder="nama@efatagroup.id"></div>
            <div class="field"><label for="pw">Kata sandi</label><input id="pw" type="password" autocomplete="current-password" required></div>
            <p class="err" data-err></p>
            <button class="btn primary" type="submit">Masuk</button>
          </form>`}
      </div>`;
    $$('[data-demo]').forEach(b => b.addEventListener('click', async () => {
      try { state.user = await D.signInDemo(b.dataset.demo); await afterLogin(); } catch (e) { toast(errMsg(e)); }
    }));
    const f = $('[data-login]');
    if (f) f.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('button[type=submit]', f), err = $('[data-err]', f);
      btn.disabled = true; btn.textContent = 'Memeriksa…'; err.textContent = '';
      try { state.user = await D.signIn($('#em').value.trim(), $('#pw').value); await afterLogin(); }
      catch (ex) { err.textContent = errMsg(ex); btn.disabled = false; btn.textContent = 'Masuk'; }
    });
  }

  // ------------------------------------------------------------ kerangka
  const PAGES = [
    { key: '', label: 'Ringkasan', ic: 'grid' },
    { key: 'proyek', label: 'Proyek', ic: 'list' },
    { key: 'keuangan', label: 'Keuangan', ic: 'money', fin: true },
    { key: 'lapangan', label: 'Lapangan', ic: 'report' },
  ];
  function renderShell() {
    const u = state.user;
    $('#app').innerHTML = `
      <div class="shell">
        <aside class="side" aria-label="Menu">
          <div class="brand"><img src="../assets/logo-efata.png" alt=""><div class="grow"><span class="t16 b">Efata Group</span><span class="t14 sec">Dashboard</span></div></div>
          <nav class="rows" style="gap:4px" aria-label="Halaman">
            ${PAGES.filter(p => !p.fin || can.seeFinance()).map(p => `<a class="nav" href="#/${p.key}" data-nav="${p.key}">${icon(p.ic, 20)}${p.label}</a>`).join('')}
          </nav>
          <div class="side-foot">
            <div class="who"><span class="avatar">${initial(u.full_name || u.email)}</span><span class="grow"><span class="t14 s clamp1">${esc(u.full_name || u.email)}</span><span class="t14 sec">${esc(ROLES[u.role])}${D.mode === 'demo' ? ' · mode demo' : ''}</span></span></div>
            <span class="t14 s sec" style="padding:0 8px">Tampilan</span>
            ${themePicker()}
            <a class="btn ghost block" href="../index.html" target="_blank" rel="noopener">${icon('phoneApp', 20)}Aplikasi HP</a>
            <button class="btn ghost block" data-out>${icon('logout', 20)}${D.mode === 'demo' ? 'Ganti peran' : 'Keluar'}</button>
          </div>
        </aside>
        <main class="main" id="view"></main>
      </div>`;
    $('[data-out]').addEventListener('click', signOut);
  }

  function cleanupMaps() { state.maps.forEach(m => { try { m.remove(); } catch (e) { /* abaikan */ } }); state.maps = []; }

  // ------------------------------------------------------------ rute
  // Alamat: #/<halaman>  atau  #/<halaman>?p=<id proyek>  (panel detail di atas halaman)
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, query] = h.split('?');
    const p = new URLSearchParams(query || '').get('p');
    return { page: path.split('/')[0] || '', pid: p };
  }
  function pageHash(page, pid) { return '#/' + page + (pid ? '?p=' + encodeURIComponent(pid) : ''); }

  function route() {
    if (!state.user || !$('#view')) return;
    let { page, pid } = parseHash();
    if (!PAGES.some(p => p.key === page)) page = '';
    if (page === 'keuangan' && !can.seeFinance()) {
      toast('Menu Keuangan hanya untuk Admin dan Keluarga');
      history.replaceState(null, '', '#/');
      page = '';
    }
    if (page !== state.page) {
      state.page = page;
      renderPage();
    }
    if (pid && pid !== state.drawerId) openDrawer(pid);
    else if (!pid && state.drawerId) closeDrawer(true);
  }
  function renderPage() {
    cleanupMaps();
    $$('[data-nav]').forEach(a => { if (a.dataset.nav === state.page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const fn = { '': pageRingkasan, proyek: pageProyek, keuangan: pageKeuangan, lapangan: pageLapangan }[state.page];
    const v = $('#view');
    v.innerHTML = '';
    fn(v);
    window.scrollTo(0, 0);
    const t = PAGES.find(p => p.key === state.page);
    document.title = (t ? t.label + ' · ' : '') + 'Dashboard Efata';
  }
  const openProject = id => { location.hash = pageHash(state.page, id); };

  async function refresh(silent) {
    try {
      await loadData();
      state.page = null;
      closeDrawer(true);
      route();   // halaman digambar ulang; panel detail dibuka lagi bila ada di alamat
      if (!silent) toast(state.fresh ? 'Data diperbarui' : 'Tidak ada koneksi. Menampilkan data terakhir.');
    } catch (e) { if (!silent) toast(errMsg(e)); }
  }

  // ------------------------------------------------------------ potongan umum
  function topBar(title, extra) {
    return `<div class="top">
      <h1 class="t24 b">${esc(title)}</h1>
      <label class="sr-only" for="co">Perusahaan</label>
      <select id="co" data-company>
        <option value="">Semua perusahaan</option>
        ${COMPANIES.map(c => `<option ${c === state.company ? 'selected' : ''}>${esc(c)}</option>`).join('')}
      </select>
      ${extra || ''}
      <button class="btn outline" data-refresh title="Ambil data terbaru">${icon('refresh', 20)}Perbarui</button>
    </div>
    ${state.fresh ? '' : `<div class="note warn">${icon('cloudOff')}<p>Tidak ada koneksi internet. Yang tampil adalah data terakhir yang tersimpan di laptop ini.</p></div>`}`;
  }
  function bindTop(root) {
    const co = $('[data-company]', root);
    co.addEventListener('change', () => {
      state.company = co.value;
      try { localStorage.setItem(CO_KEY, co.value); } catch (e) { /* abaikan */ }
      state.page = null; route();
    });
    $('[data-refresh]', root).addEventListener('click', () => refresh(false));
  }
  const legend = () => `<div class="legend"><span>${shapeSvg('bad')}Bermasalah</span><span>${shapeSvg('warn')}Perhatian</span><span>${shapeSvg('ok')}Lancar / selesai</span></div>`;
  function kpi(label, valueHtml, sub) {
    return `<section class="card kpi"><span class="t14 sec">${esc(label)}</span><div class="val">${valueHtml}</div>${sub ? `<div class="t14 sec">${sub}</div>` : ''}</section>`;
  }
  const countBig = n => `<span class="t40">${n}</span>`;
  function progCell(p) {
    const v = Math.max(0, Math.min(100, p.progress || 0));
    return `<div class="prog"><div class="bar" role="img" aria-label="Progres ${v} persen"><i style="width:${v}%"></i></div><span class="t14 num" style="min-width:40px;text-align:right">${v}%</span></div>`;
  }
  function targetCell(p) {
    if (!p.target_date) return '<span class="sec">–</span>';
    let sub = '';
    if (p.status === 'berjalan') {
      const left = dayDiff(p.target_date, today());
      sub = left >= 0 ? `sisa ${left} hari` : `<span class="bad-txt">lewat ${-left} hari</span>`;
    }
    return `<div class="grow"><span>${fmtShort(p.target_date)}</span>${sub ? `<span class="t14 sec">${sub}</span>` : ''}</div>`;
  }
  const nameCell = p => `<div class="grow"><span class="s">${esc(p.name)}</span><span class="t14 sec">${esc([p.code, p.work_type].filter(Boolean).join(' · '))}</span></div>`;

  // Tabel yang bisa diurutkan. Urutan diingat per tabel.
  function sortableTable(host, o) {
    const sort = state.sorts[o.id] = state.sorts[o.id] || Object.assign({}, o.defaultSort);
    function draw() {
      if (!o.rows.length) { host.innerHTML = `<p class="empty">${esc(o.empty || 'Belum ada data.')}</p>`; return; }
      const col = o.cols.find(c => c.key === sort.key) || o.cols[0];
      const rows = o.rows.slice().sort((a, b) => {
        const x = col.val(a), y = col.val(b);
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        return (typeof x === 'string' ? x.localeCompare(y, 'id') : x - y) * sort.dir;
      });
      host.innerHTML = `<div class="tbl-wrap"><table class="tbl">
        <thead><tr>${o.cols.map(c => {
          const on = c.key === sort.key;
          return `<th scope="col" class="${c.r ? 'r' : ''}" ${on ? `aria-sort="${sort.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-k="${c.key}">${esc(c.label)}${on ? icon(sort.dir > 0 ? 'up' : 'down', 16) : ''}</button></th>`;
        }).join('')}</tr></thead>
        <tbody>${rows.map(r => `<tr data-id="${esc(r.id)}" tabindex="0" ${r.id === state.drawerId ? 'aria-selected="true"' : ''}>${o.cols.map(c => `<td class="${c.r ? 'r num' : ''} ${c.cls || ''}">${c.html(r)}</td>`).join('')}</tr>`).join('')}</tbody>
        ${o.foot ? `<tfoot><tr>${o.cols.map((c, i) => `<td class="${c.r ? 'r num' : ''}">${i === 0 ? 'Total' : (o.foot[c.key] || '')}</td>`).join('')}</tr></tfoot>` : ''}
      </table></div>`;
      $$('th button', host).forEach(b => b.addEventListener('click', () => {
        const c = o.cols.find(x => x.key === b.dataset.k);
        if (sort.key === c.key) sort.dir *= -1; else { sort.key = c.key; sort.dir = c.desc ? -1 : 1; }
        draw();
      }));
      const onRow = o.onRow || openProject;
      $$('tbody tr', host).forEach(tr => {
        if (o.rowTitle) tr.title = o.rowTitle;
        tr.addEventListener('click', () => onRow(tr.dataset.id));
        tr.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRow(tr.dataset.id); } });
      });
    }
    draw();
  }

  // Kolom tabel proyek
  function projectCols(withMoney, compact) {
    const cols = [
      { key: 'name', label: 'Proyek', cls: 'name', val: p => p.name, html: nameCell },
      { key: 'company', label: 'Perusahaan', cls: 'nw', val: p => p.company || '', html: p => `<span title="${esc(p.company)}">${esc(coShort(p.company))}</span>` },
      { key: 'status', label: 'Tahap', val: p => STAGE_ORDER.indexOf(p.status), html: p => esc(STAGES[p.status] || p.status) },
      { key: 'kondisi', label: 'Kondisi', cls: 'nw', val: p => kondisi(p).rank * 1e4 + (p.target_date ? dayDiff(p.target_date, '2000-01-01') : 9999), html: p => pill(kondisi(p)) },
      { key: 'progress', label: 'Progres', desc: true, val: p => p.progress || 0, html: progCell },
      { key: 'target', label: 'Target', cls: 'nw', val: p => p.target_date || null, html: targetCell },
    ];
    if (withMoney) cols.push(
      { key: 'contract', label: 'Kontrak', r: true, desc: true, val: p => fOf(p.id).contract || null, html: p => fOf(p.id).contract ? esc(rupiahShort(fOf(p.id).contract)) : '<span class="sec">–</span>' },
      ...(compact ? [] : [{ key: 'paid', label: 'Diterima', r: true, desc: true, val: p => fOf(p.id).paid, html: p => esc(rupiahShort(fOf(p.id).paid)) }]),
      { key: 'due', label: 'Sisa tagihan', r: true, desc: true, val: p => DEAL.includes(p.status) ? Math.max(0, fOf(p.id).contract - fOf(p.id).paid) : null, html: p => DEAL.includes(p.status) ? `<span class="${Math.max(0, fOf(p.id).contract - fOf(p.id).paid) ? 'or s' : ''}">${esc(rupiahShort(Math.max(0, fOf(p.id).contract - fOf(p.id).paid)))}</span>` : '<span class="sec">–</span>' },
    );
    return cols;
  }

  // Ringkasan uang untuk sekumpulan proyek (hanya yang sudah deal)
  function moneyTotals(list) {
    return list.filter(p => DEAL.includes(p.status)).reduce((a, p) => {
      const f = fOf(p.id);
      a.contract += f.contract; a.paid += f.paid; a.spent += f.spent;
      const due = Math.max(0, f.contract - f.paid); a.due += due; if (due > 0) a.dueN++;
      a.n++; return a;
    }, { contract: 0, paid: 0, spent: 0, due: 0, dueN: 0, n: 0 });
  }

  // ------------------------------------------------------------ peta
  function makeMap(el) {
    if (!window.L) { el.innerHTML = `<div class="map-off">${icon('cloudOff')}<span>Peta butuh sinyal internet.</span></div>`; return null; }
    const map = L.map(el, { zoomControl: true, scrollWheelZoom: false });
    const street = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' });
    const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Citra &copy; Esri' });
    street.addTo(map);
    L.control.layers({ Peta: street, Satelit: sat }, null, { position: 'topright' }).addTo(map);
    map.on('click', () => map.scrollWheelZoom.enable());
    state.maps.push(map);
    setTimeout(() => map.invalidateSize(), 60);
    return map;
  }
  const markerIcon = k => L.divIcon({
    className: 'mk', iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -12],
    html: `<svg width="28" height="28" viewBox="-1 -1 14 14" aria-hidden="true"><path d="${SHAPES[k].d}" fill="${SHAPES[k].fill === 'none' ? '#fff' : SHAPES[k].fill}" stroke="#fff" stroke-width="1.6"/></svg>`,
  });
  function plotProjects(map, list) {
    if (!map) return;
    const pts = [];
    list.filter(hasCoord).forEach(p => {
      const c = kondisi(p);
      const m = L.marker([p.lat, p.lng], { icon: markerIcon(c.key), title: p.name, zIndexOffset: c.key === 'bad' ? 1000 : c.key === 'warn' ? 500 : 0 }).addTo(map);
      const pop = document.createElement('div');
      pop.className = 'popup';
      pop.innerHTML = '<b></b><span></span><a role="button" tabindex="0">Buka detail</a>';
      $('b', pop).textContent = p.name;
      $('span', pop).textContent = `${STAGES[p.status]} · ${c.word}${p.progress && DEAL.includes(p.status) ? ` · ${p.progress}%` : ''}`;
      $('a', pop).addEventListener('click', () => openProject(p.id));
      m.bindPopup(pop);
      pts.push([p.lat, p.lng]);
    });
    if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 15 });
    else map.setView(SLEMAN, 11);
  }

  // ------------------------------------------------------------ RINGKASAN
  function pageRingkasan(v) {
    const list = scoped();
    const active = list.filter(isActive);
    const ks = active.map(kondisi);
    const nBad = ks.filter(k => k.key === 'bad').length, nWarn = ks.filter(k => k.key === 'warn').length, nOk = ks.filter(k => k.key === 'ok').length;
    const shapes = `<div class="shapes"><span class="bad-txt">${shapeSvg('bad')}${nBad} Bermasalah</span><span class="wait-txt">${shapeSvg('warn')}${nWarn} Perhatian</span><span class="ok-txt">${shapeSvg('ok')}${nOk} Lancar</span></div>`;
    const ids = new Set(list.map(p => p.id));
    const reps = state.reports.filter(r => ids.has(r.project_id));

    let kpis;
    if (can.seeFinance()) {
      const t = moneyTotals(list);
      kpis = kpi('Proyek aktif', countBig(active.length), shapes)
        + kpi('Nilai kontrak (anggaran total)', moneyBig(t.contract), `${t.n} proyek berjalan, selesai, atau komplain`)
        + kpi('Sudah diterima', moneyBig(t.paid), `${pct(t.paid, t.contract)}% dari nilai kontrak`)
        + kpi('Sisa tagihan ke klien', moneyBig(t.due), t.dueN ? `${t.dueN} proyek belum lunas` : 'Semua sudah lunas');
    } else {
      const run = list.filter(p => p.status === 'berjalan');
      const avg = run.length ? Math.round(run.reduce((a, p) => a + (p.progress || 0), 0) / run.length) : 0;
      const wk = reps.filter(r => r.report_date >= daysAgo(7)).length;
      const comp = list.filter(p => p.status === 'komplain').length;
      kpis = kpi('Proyek aktif', countBig(active.length), shapes)
        + kpi('Sedang berjalan', countBig(run.length), run.length ? `Rata-rata progres ${avg}%` : 'Belum ada proyek berjalan')
        + kpi('Laporan 7 hari terakhir', countBig(wk), 'Laporan harian dan komplain')
        + kpi('Komplain terbuka', countBig(comp), comp ? 'Perlu ditangani' : 'Tidak ada komplain');
    }

    const urgent = active.filter(p => ['bad', 'warn'].includes(kondisi(p).key)).sort(byUrgency);
    const urgentHtml = urgent.length ? `<div class="rows">${urgent.map(p => {
      const c = kondisi(p);
      return `<button class="row" data-open="${esc(p.id)}"><span class="grow"><span>${pill(c)}</span><span class="t16 s" style="margin-top:8px">${esc(p.name)}</span><span class="t14 sec">${esc(c.why)}</span></span>${icon('next', 20)}</button>`;
    }).join('')}</div>` : `<p class="empty">${shapeSvg('ok', 14)} Tidak ada komplain atau proyek yang lewat target.</p>`;

    let money = '';
    if (can.seeFinance()) {
      money = `<section class="card"><div class="card-h"><h2 class="t18 b">Keuangan per perusahaan</h2><a class="t14 s or" href="#/keuangan">Lihat keuangan</a></div>
        <div class="rows">${COMPANIES.filter(c => !state.company || c === state.company).map(c => {
          const pl = state.projects.filter(p => p.company === c);
          const t = moneyTotals(pl);
          const offer = pl.filter(p => p.status === 'penawaran').reduce((a, p) => a + fOf(p.id).contract, 0);
          return `<div class="row" style="flex-direction:column;gap:8px">
            <div style="display:flex;width:100%;gap:12px;align-items:baseline"><span class="t16 b grow">${esc(c)}</span><span class="t14 sec">${t.n} proyek deal</span></div>
            <div class="bar lg" style="width:100%" role="img" aria-label="Diterima ${pct(t.paid, t.contract)} persen dari kontrak" title="Diterima ${esc(rupiah(t.paid))} dari ${esc(rupiah(t.contract))}"><i style="width:${Math.min(100, pct(t.paid, t.contract))}%"></i></div>
            <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;width:100%" class="t14">
              <span class="grow"><span class="sec">Kontrak</span><span class="s">${esc(rupiahShort(t.contract))}</span></span>
              <span class="grow"><span class="sec">Diterima</span><span class="s">${esc(rupiahShort(t.paid))}</span></span>
              <span class="grow"><span class="sec">Sisa tagihan</span><span class="s ${t.due ? 'or' : ''}">${esc(rupiahShort(t.due))}</span></span>
              <span class="grow"><span class="sec">Perkiraan laba</span><span class="s ${t.contract - t.spent < 0 ? 'bad-txt' : ''}">${t.contract ? esc(rupiahShort(t.contract - t.spent)) : '–'}</span></span>
            </div>
            ${offer ? `<span class="t14 sec">Penawaran terbuka ${esc(rupiahShort(offer))}</span>` : ''}
          </div>`;
        }).join('')}</div>
        <p class="t14 sec">Perkiraan laba = nilai kontrak − pengeluaran tercatat.</p></section>`;
    } else {
      const counts = STAGE_ORDER.map(s => [s, list.filter(p => p.status === s).length]).filter(x => x[1]);
      const max = Math.max(1, ...counts.map(x => x[1]));
      money = `<section class="card"><h2 class="t18 b">Proyek per tahap</h2>
        <div class="hbars">${counts.map(([s, n]) => `<div class="hbar" title="${esc(STAGES[s])}: ${n} proyek"><span>${esc(STAGES[s])}</span><div class="bar"><i style="width:${n / max * 100}%"></i></div><span class="v">${n} proyek</span></div>`).join('')}</div></section>`;
    }

    v.innerHTML = `<div class="wrap">
      ${topBar('Ringkasan semua proyek')}
      <div class="grid g4">${kpis}</div>
      <div class="grid g-map">
        <section class="card"><div class="card-h"><h2 class="t18 b">Peta proyek</h2>${legend()}</div><div class="map" id="map"></div></section>
        <section class="card"><div class="card-h"><h2 class="t18 b">Perlu ditangani</h2><span class="t14 sec">${urgent.length} proyek</span></div>${urgentHtml}</section>
      </div>
      <section class="card"><div class="card-h"><h2 class="t18 b">Proyek aktif</h2><span class="t14 sec">Klik judul kolom untuk mengurutkan</span><a class="t14 s or" href="#/proyek">Semua proyek</a></div><div id="tbl"></div></section>
      <div class="grid g2">
        ${money}
        <section class="card"><div class="card-h"><h2 class="t18 b">Laporan lapangan terbaru</h2><a class="t14 s or" href="#/lapangan">Lihat semua</a></div>${reportRows(reps.slice(0, 5), true)}</section>
      </div>
    </div>`;
    bindTop(v);
    plotProjects(makeMap($('#map', v)), list.filter(p => p.status !== 'batal'));
    sortableTable($('#tbl', v), { id: 'ringkasan', rows: active, cols: projectCols(can.seeFinance(), true), defaultSort: { key: 'kondisi', dir: 1 }, empty: 'Belum ada proyek aktif.' });
  }

  function reportRows(list, withProject) {
    if (!list.length) return '<p class="empty">Belum ada laporan.</p>';
    return `<div class="rows">${list.map(r => {
      const p = projById(r.project_id);
      const meta = [relDay(r.report_date), nameOf(r.created_by), r.workers != null ? `${r.workers} pekerja` : '', r.progress != null ? `progres ${r.progress}%` : ''].filter(Boolean).join(' · ');
      return `<${withProject ? `button class="row" data-open="${esc(r.project_id)}"` : 'div class="row"'}>
        <span class="grow" style="gap:4px">
          <span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${r.kind === 'komplain' ? pill({ key: 'bad', word: 'Komplain' }) : ''}${withProject ? `<span class="t16 s clamp1">${esc(p ? p.name : 'Proyek')}</span>` : ''}</span>
          <span class="t14 sec">${esc(meta)}${r._pending ? ' · belum terkirim' : ''}</span>
          ${r.work_done ? `<span class="t14">${esc(r.work_done)}</span>` : ''}
          ${r.issues ? `<span class="t14"><span class="wait-txt s">${r.kind === 'komplain' ? 'Rencana' : 'Kendala'}:</span> ${esc(r.issues)}</span>` : ''}
        </span>
      </${withProject ? 'button' : 'div'}>`;
    }).join('')}</div>`;
  }

  // ------------------------------------------------------------ PROYEK
  function pageProyek(v) {
    const money = can.seeFinance();
    v.innerHTML = `<div class="wrap">
      ${topBar('Proyek', `<button class="btn outline" data-csv>${icon('download', 20)}Unduh untuk Excel</button>`)}
      <section class="card">
        <div class="filters">
          <label class="sr-only" for="q">Cari proyek</label>
          <input id="q" type="search" placeholder="Cari nama, klien, kode, alamat" value="${esc(state.q)}">
          <label class="sr-only" for="stg">Tahap</label>
          <select id="stg"><option value="">Semua tahap</option><option value="aktif" ${state.stage === 'aktif' ? 'selected' : ''}>Aktif saja</option>${STAGE_ORDER.map(s => `<option value="${s}" ${state.stage === s ? 'selected' : ''}>${STAGES[s]}</option>`).join('')}</select>
          <div class="seg" role="group" aria-label="Kondisi">
            ${[['', 'Semua'], ['bad', 'Bermasalah'], ['warn', 'Perhatian'], ['ok', 'Lancar']].map(([k, l]) => `<button type="button" data-cond="${k}" aria-pressed="${state.cond === k}">${k ? shapeSvg(k) + ' ' : ''}${l}</button>`).join('')}
          </div>
          <span style="flex:1"></span>
          <div class="seg" role="group" aria-label="Tampilan">
            <button type="button" data-view="tabel" aria-pressed="${state.view === 'tabel'}">${icon('list', 16)} Tabel</button>
            <button type="button" data-view="peta" aria-pressed="${state.view === 'peta'}">${icon('map', 16)} Peta</button>
          </div>
        </div>
        <p class="t14 sec" data-count></p>
        <div id="out"></div>
      </section>
    </div>`;
    bindTop(v);

    const filtered = () => {
      const q = state.q.trim().toLowerCase();
      return scoped().filter(p => {
        if (state.stage === 'aktif' && !isActive(p)) return false;
        if (state.stage && state.stage !== 'aktif' && p.status !== state.stage) return false;
        if (state.cond && kondisi(p).key !== state.cond) return false;
        if (q && ![p.name, p.client_name, p.code, p.address, p.work_type].some(x => String(x || '').toLowerCase().includes(q))) return false;
        return true;
      });
    };
    const draw = () => {
      cleanupMaps();
      const list = filtered();
      $('[data-count]', v).textContent = `${list.length} dari ${scoped().length} proyek`;
      const out = $('#out', v);
      if (state.view === 'peta') {
        out.innerHTML = `<div class="card-h" style="margin-bottom:12px">${legend()}</div><div class="map tall" id="pmap"></div>`;
        plotProjects(makeMap($('#pmap', out)), list);
        const noPt = list.filter(p => !hasCoord(p)).length;
        if (noPt) out.insertAdjacentHTML('beforeend', `<p class="t14 sec" style="margin-top:12px">${noPt} proyek belum punya titik lokasi.</p>`);
      } else {
        let foot = null;
        if (money) {
          const s = list.reduce((a, p) => { const f = fOf(p.id); a.c += f.contract; a.p += f.paid; if (DEAL.includes(p.status)) a.d += Math.max(0, f.contract - f.paid); return a; }, { c: 0, p: 0, d: 0 });
          foot = { contract: esc(rupiahShort(s.c)), paid: esc(rupiahShort(s.p)), due: esc(rupiahShort(s.d)) };
        }
        sortableTable(out, { id: 'proyek', rows: list, cols: projectCols(money), defaultSort: { key: 'kondisi', dir: 1 }, foot, empty: 'Tidak ada proyek yang cocok dengan saringan.' });
      }
    };
    let tmr;
    $('#q', v).addEventListener('input', e => { clearTimeout(tmr); tmr = setTimeout(() => { state.q = e.target.value; draw(); }, 150); });
    $('#stg', v).addEventListener('change', e => { state.stage = e.target.value; draw(); });
    $$('[data-cond]', v).forEach(b => b.addEventListener('click', () => {
      state.cond = b.dataset.cond;
      $$('[data-cond]', v).forEach(x => x.setAttribute('aria-pressed', x === b));
      draw();
    }));
    $$('[data-view]', v).forEach(b => b.addEventListener('click', () => {
      state.view = b.dataset.view;
      $$('[data-view]', v).forEach(x => x.setAttribute('aria-pressed', x === b));
      draw();
    }));
    $('[data-csv]', v).addEventListener('click', () => exportCsv(filtered()));
    draw();
  }

  function exportCsv(list) {
    const money = can.seeFinance();
    const head = ['Kode', 'Nama proyek', 'Perusahaan', 'Jenis pekerjaan', 'Klien', 'No. HP', 'Alamat', 'Latitude', 'Longitude', 'Link lokasi',
      'Panjang (m)', 'Lebar (m)', 'Luas (m2)', 'Tahap', 'Kondisi', 'Progres (%)', 'Mulai', 'Target selesai', 'Catatan'];
    if (money) head.push('Nilai kontrak (anggaran total)', 'Sudah diterima', 'Sisa tagihan', 'Pengeluaran');
    const cell = v => { const s = v == null ? '' : String(v); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = list.map(p => {
      const r = [p.code, p.name, p.company, p.work_type, p.client_name, p.client_phone, p.address, p.lat, p.lng,
        hasCoord(p) ? gmaps(p.lat, p.lng) : '', p.length_m, p.width_m, p.area_m2, STAGES[p.status], kondisi(p).word, p.progress,
        p.start_date, p.target_date, p.notes];
      if (money) { const f = fOf(p.id); r.push(f.contract, f.paid, Math.max(0, f.contract - f.paid), f.spent); }
      return r.map(cell).join(';');
    });
    const blob = new Blob(['﻿' + [head.join(';'), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `proyek-efata-${today()}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ------------------------------------------------------------ KEUANGAN (Admin & Keluarga)
  function pageKeuangan(v) {
    if (!can.seeFinance()) { v.innerHTML = ''; return; }   // penjagaan ganda; rute sudah menolak
    const list = scoped();
    const deal = list.filter(p => DEAL.includes(p.status));
    const t = moneyTotals(list);
    const offers = list.filter(p => p.status === 'penawaran');
    const offerSum = offers.reduce((a, p) => a + fOf(p.id).contract, 0);
    const margin = t.contract - t.spent, cash = t.paid - t.spent;
    const ids = new Set(list.map(p => p.id));
    const pays = state.fin.payments.filter(x => ids.has(x.project_id)).slice().sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at)));
    // Pembelian tanpa proyek (umum / kantor) tidak punya perusahaan, jadi hanya
    // ikut di daftar & kategori saat "Semua perusahaan". Laba & arus kas tetap per proyek.
    const general = state.company ? [] : state.fin.expenses.filter(x => !x.project_id);
    const genSum = general.reduce((a, x) => a + (Number(x.amount) || 0), 0);
    const exps = state.fin.expenses.filter(x => ids.has(x.project_id)).concat(general).sort((a, b) => String(b.spent_at).localeCompare(String(a.spent_at)));
    const cat = {};
    exps.forEach(x => { cat[x.category] = (cat[x.category] || 0) + (Number(x.amount) || 0); });
    const cats = Object.keys(EXP_CAT).map(k => [k, cat[k] || 0]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    const catMax = Math.max(1, ...cats.map(x => x[1]));

    const coRows = COMPANIES.filter(c => !state.company || c === state.company).map(c => {
      const pl = state.projects.filter(p => p.company === c);
      const m = moneyTotals(pl);
      return { id: c, name: c, ...m, offer: pl.filter(p => p.status === 'penawaran').reduce((a, p) => a + fOf(p.id).contract, 0), margin: m.contract - m.spent, cash: m.paid - m.spent };
    });
    const signed = n => `<span class="${n < 0 ? 'bad-txt' : ''}">${esc(rupiahShort(n))}</span>`;

    v.innerHTML = `<div class="wrap">
      ${topBar('Keuangan', can.editPayments() ? `<button class="btn outline" data-pay-new="">${icon('plus', 20)}Catat pembayaran klien</button>` : '')}
      <div class="grid g4">
        ${kpi('Nilai kontrak (anggaran total)', moneyBig(t.contract), `${t.n} proyek berjalan, selesai, atau komplain`)}
        ${kpi('Sudah diterima', moneyBig(t.paid), `${pct(t.paid, t.contract)}% dari nilai kontrak`)}
        ${kpi('Sisa tagihan ke klien', moneyBig(t.due), t.dueN ? `${t.dueN} proyek belum lunas` : 'Semua sudah lunas')}
        ${kpi('Pengeluaran proyek', moneyBig(t.spent), `${exps.length - general.length} catatan${genSum ? ` · ditambah ${esc(rupiahShort(genSum))} pembelian umum tanpa proyek` : ''}`)}
      </div>
      <div class="grid g3">
        ${kpi('Perkiraan laba', moneyBig(margin), `Nilai kontrak − pengeluaran proyek${t.contract ? ` · margin ${pct(margin, t.contract)}%` : ''}`)}
        ${kpi('Arus kas proyek', moneyBig(cash), 'Uang diterima − pengeluaran proyek. Bisa minus saat material dibeli sebelum termin masuk.')}
        ${kpi('Penawaran terbuka', moneyBig(offerSum), `${offers.length} proyek tahap penawaran, belum dihitung di atas`)}
      </div>
      <section class="card"><div class="card-h"><h2 class="t18 b">Per perusahaan</h2></div><div id="tco"></div></section>
      <section class="card"><div class="card-h"><h2 class="t18 b">Per proyek</h2><span class="t14 sec">Proyek berjalan, selesai, dan komplain</span></div><div id="tpr"></div></section>
      <div class="grid g3">
        <section class="card"><h2 class="t18 b">Pengeluaran per kategori</h2>
          ${cats.length ? `<div class="hbars">${cats.map(([k, n]) => `<div class="hbar" title="${esc(EXP_CAT[k])}: ${esc(rupiah(n))}"><span>${esc(EXP_CAT[k])}</span><div class="bar"><i style="width:${n / catMax * 100}%"></i></div><span class="v">${esc(rupiahShort(n))}</span></div>`).join('')}</div>` : '<p class="empty">Belum ada pengeluaran.</p>'}
        </section>
        <section class="card"><h2 class="t18 b">Pembayaran masuk terbaru</h2>${moneyRows(pays.slice(0, 8), 'pay')}</section>
        <section class="card"><h2 class="t18 b">Pengeluaran terbaru</h2>${moneyRows(exps.slice(0, 8), 'exp')}</section>
      </div>
    </div>`;
    bindTop(v);

    const coCols = [
      { key: 'name', label: 'Perusahaan', val: r => r.name, html: r => `<span class="s">${esc(r.name)}</span>` },
      { key: 'n', label: 'Proyek deal', r: true, desc: true, val: r => r.n, html: r => r.n },
      { key: 'contract', label: 'Kontrak', r: true, desc: true, val: r => r.contract, html: r => esc(rupiahShort(r.contract)) },
      { key: 'paid', label: 'Diterima', r: true, desc: true, val: r => r.paid, html: r => esc(rupiahShort(r.paid)) },
      { key: 'due', label: 'Sisa tagihan', r: true, desc: true, val: r => r.due, html: r => `<span class="${r.due ? 'or s' : ''}">${esc(rupiahShort(r.due))}</span>` },
      { key: 'spent', label: 'Pengeluaran', r: true, desc: true, val: r => r.spent, html: r => esc(rupiahShort(r.spent)) },
      { key: 'margin', label: 'Perkiraan laba', r: true, desc: true, val: r => r.margin, html: r => signed(r.margin) },
      { key: 'cash', label: 'Arus kas', r: true, desc: true, val: r => r.cash, html: r => signed(r.cash) },
      { key: 'offer', label: 'Penawaran', r: true, desc: true, val: r => r.offer, html: r => r.offer ? esc(rupiahShort(r.offer)) : '<span class="sec">–</span>' },
    ];
    const tco = $('#tco', v);
    const sumCo = k => coRows.reduce((a, r) => a + r[k], 0);
    sortableTable(tco, {
      id: 'keu-co', rows: coRows, cols: coCols, defaultSort: { key: 'contract', dir: -1 },
      foot: coRows.length > 1 ? { n: sumCo('n'), contract: esc(rupiahShort(sumCo('contract'))), paid: esc(rupiahShort(sumCo('paid'))), due: esc(rupiahShort(sumCo('due'))), spent: esc(rupiahShort(sumCo('spent'))), margin: signed(sumCo('margin')), cash: signed(sumCo('cash')), offer: esc(rupiahShort(sumCo('offer'))) } : null,
      // Baris perusahaan: klik membuka daftar proyek perusahaan itu
      rowTitle: 'Lihat proyek perusahaan ini',
      onRow: c => { state.company = c; try { localStorage.setItem(CO_KEY, c); } catch (e) { /* abaikan */ } location.hash = '#/proyek'; },
    });

    const prCols = [
      { key: 'name', label: 'Proyek', cls: 'name', val: p => p.name, html: nameCell },
      { key: 'company', label: 'Perusahaan', cls: 'nw', val: p => p.company || '', html: p => `<span title="${esc(p.company)}">${esc(coShort(p.company))}</span>` },
      { key: 'kondisi', label: 'Kondisi', cls: 'nw', val: p => kondisi(p).rank, html: p => pill(kondisi(p)) },
      { key: 'contract', label: 'Kontrak', r: true, desc: true, val: p => fOf(p.id).contract, html: p => fOf(p.id).contract ? esc(rupiahShort(fOf(p.id).contract)) : '<span class="bad-txt">Belum diisi</span>' },
      { key: 'paid', label: 'Diterima', r: true, desc: true, val: p => fOf(p.id).paid, html: p => `${esc(rupiahShort(fOf(p.id).paid))} <span class="sec">(${pct(fOf(p.id).paid, fOf(p.id).contract)}%)</span>` },
      { key: 'due', label: 'Sisa tagihan', r: true, desc: true, val: p => Math.max(0, fOf(p.id).contract - fOf(p.id).paid), html: p => { const d = Math.max(0, fOf(p.id).contract - fOf(p.id).paid); return `<span class="${d ? 'or s' : ''}">${esc(rupiahShort(d))}</span>`; } },
      { key: 'spent', label: 'Pengeluaran', r: true, desc: true, val: p => fOf(p.id).spent, html: p => esc(rupiahShort(fOf(p.id).spent)) },
      { key: 'margin', label: 'Perkiraan laba', r: true, desc: true, val: p => fOf(p.id).contract - fOf(p.id).spent, html: p => { const f = fOf(p.id); return f.contract ? `${signed(f.contract - f.spent)} <span class="sec">(${pct(f.contract - f.spent, f.contract)}%)</span>` : '<span class="sec">–</span>'; } },
    ];
    sortableTable($('#tpr', v), {
      id: 'keu-pr', rows: deal, cols: prCols, defaultSort: { key: 'due', dir: -1 }, empty: 'Belum ada proyek yang deal.',
      foot: { contract: esc(rupiahShort(t.contract)), paid: esc(rupiahShort(t.paid)), due: esc(rupiahShort(t.due)), spent: esc(rupiahShort(t.spent)), margin: signed(margin) },
    });
  }

  function moneyRows(list, kind) {
    if (!list.length) return `<p class="empty">${kind === 'pay' ? 'Belum ada pembayaran.' : 'Belum ada pengeluaran.'}</p>`;
    return `<div class="rows">${list.map(x => {
      const p = x.project_id ? projById(x.project_id) : null;
      const where = p ? p.name : (x.project_id ? '' : 'Umum / kantor');
      const title = kind === 'pay' ? (PAY_KIND[x.kind] || x.kind) : (x.description || x.supplier || EXP_CAT[x.category] || x.category);
      const sub = [where, kind === 'exp' ? EXP_CAT[x.category] || x.category : (x.notes || ''), kind === 'exp' ? x.supplier : '', fmtDate(kind === 'pay' ? x.paid_at : x.spent_at)].filter(Boolean).join(' · ');
      const inner = `<span class="grow"><span class="t16 s clamp1">${esc(title)}</span><span class="t14 sec clamp1">${esc(sub)}${x._pending ? ' · belum terkirim' : ''}</span></span><span class="t16 s num ${kind === 'pay' ? 'ok-txt' : ''}">${kind === 'pay' ? '+' : '−'}${esc(rupiahShort(x.amount))}</span>`;
      // Pembelian umum tidak punya proyek untuk dibuka
      return p ? `<button class="row" data-open="${esc(x.project_id)}">${inner}</button>` : `<div class="row">${inner}</div>`;
    }).join('')}</div>`;
  }

  // ------------------------------------------------------------ LAPANGAN
  function pageLapangan(v) {
    const list = scoped();
    const ids = new Set(list.map(p => p.id));
    const reps = state.reports.filter(r => ids.has(r.project_id));
    const wk = reps.filter(r => r.report_date >= daysAgo(7));
    const workers = reps.filter(r => r.kind === 'harian' && r.report_date >= daysAgo(1)).reduce((a, r) => a + (Number(r.workers) || 0), 0);
    const complaints = list.filter(p => p.status === 'komplain');
    const lastHarian = id => reps.find(r => r.project_id === id && r.kind === 'harian');
    const quiet = list.filter(p => p.status === 'berjalan').map(p => ({ p, r: lastHarian(p.id) }))
      .filter(x => !x.r || dayDiff(today(), x.r.report_date) >= 3);

    v.innerHTML = `<div class="wrap">
      ${topBar('Laporan lapangan')}
      <div class="grid g4">
        ${kpi('Laporan 7 hari terakhir', countBig(wk.length), `${wk.filter(r => r.kind === 'komplain').length} di antaranya komplain`)}
        ${kpi('Pekerja di lapangan', countBig(workers), 'Dari laporan harian hari ini dan kemarin')}
        ${kpi('Komplain terbuka', countBig(complaints.length), complaints.length ? 'Proyek di tahap komplain' : 'Tidak ada komplain')}
        ${kpi('Belum lapor ≥ 3 hari', countBig(quiet.length), quiet.length ? 'Proyek berjalan tanpa laporan baru' : 'Semua proyek berjalan rutin melapor')}
      </div>
      <div class="grid g2">
        <section class="card"><div class="card-h"><h2 class="t18 b">Komplain terbuka</h2></div>
          ${complaints.length ? `<div class="rows">${complaints.map(p => {
            const r = reps.find(x => x.project_id === p.id && x.kind === 'komplain');
            return `<button class="row" data-open="${esc(p.id)}"><span class="grow" style="gap:4px"><span>${pill(kondisi(p))}</span><span class="t16 s">${esc(p.name)}</span>
              ${r ? `<span class="t14">${esc(r.work_done || '')}</span>${r.issues ? `<span class="t14"><span class="wait-txt s">Rencana:</span> ${esc(r.issues)}</span>` : ''}<span class="t14 sec">Dicatat ${esc(relDay(r.report_date))}${nameOf(r.created_by) ? ' oleh ' + esc(nameOf(r.created_by)) : ''}</span>` : '<span class="t14 sec">Belum ada catatan komplain.</span>'}
            </span>${icon('next', 20)}</button>`;
          }).join('')}</div>` : `<p class="empty">${shapeSvg('ok', 14)} Tidak ada komplain terbuka.</p>`}
        </section>
        <section class="card"><div class="card-h"><h2 class="t18 b">Proyek berjalan yang belum lapor</h2></div>
          ${quiet.length ? `<div class="rows">${quiet.map(({ p, r }) => `<button class="row" data-open="${esc(p.id)}"><span class="grow"><span>${pill({ key: 'warn', word: r ? `${dayDiff(today(), r.report_date)} hari tanpa laporan` : 'Belum pernah lapor' })}</span><span class="t16 s" style="margin-top:8px">${esc(p.name)}</span><span class="t14 sec">Progres terakhir ${p.progress || 0}%</span></span>${icon('next', 20)}</button>`).join('')}</div>`
            : `<p class="empty">${shapeSvg('ok', 14)} Semua proyek berjalan melapor dalam 3 hari terakhir.</p>`}
        </section>
      </div>
      ${matPrepCard(list)}
      <section class="card"><div class="card-h"><h2 class="t18 b">Laporan terbaru</h2>
        <div class="seg" role="group" aria-label="Jenis laporan">${[['', 'Semua'], ['harian', 'Harian'], ['komplain', 'Komplain']].map(([k, l]) => `<button type="button" data-kind="${k}" aria-pressed="${state.repKind === k}">${l}</button>`).join('')}</div>
      </div><div id="reps"></div></section>
      <section class="card"><div class="card-h"><h2 class="t18 b">Foto terbaru</h2><span class="t14 sec" data-phc></span></div><div id="photos"><div class="loading"><span class="spinner"></span>Memuat foto…</div></div></section>
    </div>`;
    bindTop(v);
    const drawReps = () => { $('#reps', v).innerHTML = reportRows(reps.filter(r => !state.repKind || r.kind === state.repKind).slice(0, 30), true); };
    $$('[data-kind]', v).forEach(b => b.addEventListener('click', () => {
      state.repKind = b.dataset.kind;
      $$('[data-kind]', v).forEach(x => x.setAttribute('aria-pressed', x === b));
      drawReps();
    }));
    drawReps();
    loadAllPhotos(list.filter(p => p.status !== 'batal')).then(ph => {
      const host = $('#photos', v);
      if (!host || !host.isConnected) return;
      $('[data-phc]', v).textContent = ph.length ? `${Math.min(24, ph.length)} dari ${ph.length} foto` : '';
      host.innerHTML = photoGrid(ph.slice(0, 24), true);
    }).catch(e => { const host = $('#photos', v); if (host) host.innerHTML = `<p class="empty">${esc(errMsg(e))}</p>`; });
  }

  // Aplikasi HP mengambil foto per proyek; di sini digabung untuk semua proyek.
  async function loadAllPhotos(list) {
    const res = await Promise.all(list.map(p => D.photos(p.id).then(r => r.list.map(x => Object.assign({ _p: p }, x))).catch(() => [])));
    return res.flat().sort((a, b) => String(b.taken_at).localeCompare(String(a.taken_at)));
  }
  function photoGrid(list, withProject) {
    if (!list.length) return '<p class="empty">Belum ada foto. Foto diambil mandor lewat aplikasi HP.</p>';
    return `<div class="photos">${list.map(ph => `<div class="photo">
      ${ph.url ? `<button type="button" data-lightbox="${esc(ph.url)}" style="all:unset;cursor:zoom-in" aria-label="Perbesar foto"><img src="${esc(ph.thumb || ph.url)}" alt="${esc(ph.caption || 'Foto proyek')}" loading="lazy"></button>` : '<img alt="">'}
      <span class="t14 s clamp1">${esc(PHASES[ph.phase] || ph.phase || '')}${ph.caption ? ' · ' + esc(ph.caption) : ''}</span>
      <span class="t14 sec clamp1">${withProject && ph._p ? esc(ph._p.name) + ' · ' : ''}${esc(relDay(String(ph.taken_at).slice(0, 10)))}</span>
    </div>`).join('')}</div>`;
  }

  // ------------------------------------------------------------ panel detail proyek
  function closeDrawer(silent) {
    $$('.scrim, .drawer').forEach(x => x.remove());
    document.body.classList.remove('noscroll');
    state.drawerId = null;
    $$('.tbl tbody tr[aria-selected]').forEach(tr => tr.removeAttribute('aria-selected'));
    if (!silent && parseHash().pid) location.hash = pageHash(state.page);
  }

  async function openDrawer(id) {
    closeDrawer(true);
    const p = projById(id);
    if (!p) { toast('Proyek tidak ditemukan'); history.replaceState(null, '', pageHash(state.page)); return; }
    state.drawerId = id;
    $$('.tbl tbody tr').forEach(tr => { if (tr.dataset.id === id) tr.setAttribute('aria-selected', 'true'); });
    const c = kondisi(p);
    const scrim = document.createElement('div'); scrim.className = 'scrim';
    const dr = document.createElement('aside'); dr.className = 'drawer'; dr.setAttribute('role', 'dialog'); dr.setAttribute('aria-modal', 'true'); dr.setAttribute('aria-labelledby', 'dr-title');
    const deal = DEAL.includes(p.status);
    let progSub = '';
    if (p.target_date) {
      const left = dayDiff(p.target_date, today());
      progSub = p.status === 'berjalan' ? (left >= 0 ? `Target ${fmtDate(p.target_date)} · sisa ${left} hari` : `Target ${fmtDate(p.target_date)} · lewat ${-left} hari`) : `Target ${fmtDate(p.target_date)}`;
    }
    const kv = (k, val) => val ? `<div class="kv"><span class="sec">${esc(k)}</span><b>${val}</b></div>` : '';
    const size = [p.length_m ? `${num(p.length_m)} m` : '', p.width_m ? `${num(p.width_m)} m` : ''].filter(Boolean).join(' × ');

    let money = '';
    if (can.seeFinance()) {
      const f = fOf(p.id), due = Math.max(0, f.contract - f.paid);
      const pays = state.fin.payments.filter(x => x.project_id === p.id);
      const exps = state.fin.expenses.filter(x => x.project_id === p.id);
      money = `<section class="card"><h3 class="t18 b">Keuangan</h3><div>
        ${kv('Nilai kontrak (anggaran total)', f.contract ? esc(rupiah(f.contract)) : '<span class="sec">Belum diisi</span>')}
        ${kv('Sudah diterima', `${esc(rupiah(f.paid))}${f.contract ? ` <span class="sec">(${pct(f.paid, f.contract)}%)</span>` : ''}`)}
        ${deal ? kv('Sisa tagihan', `<span class="${due ? 'or' : ''}">${esc(rupiah(due))}</span>`) : ''}
        ${kv('Pengeluaran', esc(rupiah(f.spent)))}
        ${f.contract ? kv('Perkiraan laba', `<span class="${f.contract - f.spent < 0 ? 'bad-txt' : ''}">${esc(rupiah(f.contract - f.spent))}</span> <span class="sec">(${pct(f.contract - f.spent, f.contract)}%)</span>`) : ''}
        ${kv('Arus kas', `<span class="${f.paid - f.spent < 0 ? 'bad-txt' : ''}">${esc(rupiah(f.paid - f.spent))}</span>`)}
      </div>
      <div class="card-h"><h4 class="t14 s sec grow" style="margin:0">Pembayaran klien</h4>${can.editPayments() ? `<button class="btn outline" data-pay-new="${esc(p.id)}">${icon('plus', 20)}Catat pembayaran</button>` : ''}</div>
      ${pays.length ? moneyRowsPlain(pays, 'pay') : '<p class="t14 sec">Belum ada pembayaran tercatat.</p>'}
      ${exps.length ? `<h4 class="t14 s sec" style="margin:0">Pengeluaran</h4>${moneyRowsPlain(exps, 'exp')}` : ''}
      </section>`;
    }

    dr.innerHTML = `
      <div class="drawer-h">
        <div class="grow" style="gap:8px"><span class="t14 sec">${esc(p.code || 'Belum terkirim')} · ${esc(STAGES[p.status])} · ${esc(p.company || '')}</span><h2 class="t24 b" id="dr-title">${esc(p.name)}</h2><span>${pill(c)}</span>${c.why ? `<span class="t14 sec">${esc(c.why)}</span>` : ''}</div>
        <button class="icon-btn" data-close aria-label="Tutup">${icon('x')}</button>
      </div>
      <div class="drawer-b">
        ${deal || p.progress ? `<section class="card"><div class="card-h"><h3 class="t18 b">Progres</h3><span class="t24 b num">${p.progress || 0}%</span></div><div class="bar lg"><i style="width:${Math.max(0, Math.min(100, p.progress || 0))}%"></i></div>${progSub ? `<span class="t14 sec">${esc(progSub)}</span>` : ''}</section>` : ''}
        ${docCard(p)}
        ${matCard(p)}
        <section class="card"><h3 class="t18 b">Klien dan lokasi</h3><div>
          ${kv('Klien', esc(p.client_name || ''))}
          ${p.client_phone ? kv('Telepon', `<a class="or" href="${esc(telHref(p.client_phone))}">${esc(p.client_phone)}</a> · <a class="or" href="${esc(waHref(p.client_phone))}" target="_blank" rel="noopener">WhatsApp</a>`) : ''}
          ${kv('Alamat', esc(p.address || ''))}
          ${hasCoord(p) ? kv('Titik lokasi', `<a class="or" href="${esc(gmaps(p.lat, p.lng))}" target="_blank" rel="noopener">${Number(p.lat).toFixed(5)}, ${Number(p.lng).toFixed(5)} ↗</a>`) : kv('Titik lokasi', '<span class="wait-txt">Belum dicatat</span>')}
          ${kv('Jenis pekerjaan', esc(p.work_type || ''))}
          ${kv('Ukuran', esc([size, p.area_m2 ? `${num(p.area_m2)} m²` : ''].filter(Boolean).join(' · ')))}
          ${kv('Mulai', p.start_date ? esc(fmtDate(p.start_date)) : '')}
          ${kv('Catatan', esc(p.notes || ''))}
        </div></section>
        ${money}
        <section class="card"><h3 class="t18 b">Foto</h3><div data-ph><div class="loading"><span class="spinner"></span>Memuat foto…</div></div></section>
        <section class="card"><h3 class="t18 b">Laporan dan komplain</h3><div data-rep><div class="loading"><span class="spinner"></span>Memuat laporan…</div></div></section>
        <a class="btn outline" href="../index.html#/proyek/${encodeURIComponent(p.id)}" target="_blank" rel="noopener">${icon('phoneApp', 20)}Buka di aplikasi HP untuk mencatat atau mengubah</a>
      </div>`;
    document.body.append(scrim, dr);
    document.body.classList.add('noscroll');
    scrim.addEventListener('click', () => closeDrawer());
    $('[data-close]', dr).addEventListener('click', () => closeDrawer());
    $('[data-close]', dr).focus();

    try {
      const [ph, rep] = await Promise.all([D.photos(p.id), D.reports(p.id)]);
      if (state.drawerId !== id) return;
      $('[data-ph]', dr).innerHTML = photoGrid(ph.list, false);
      $('[data-rep]', dr).innerHTML = reportRows(rep.list, false);
    } catch (e) {
      if (state.drawerId !== id) return;
      $('[data-ph]', dr).innerHTML = `<p class="empty">${esc(errMsg(e))}</p>`;
      $('[data-rep]', dr).innerHTML = '';
    }
  }
  function moneyRowsPlain(list, kind) {
    const canDel = kind === 'pay' && can.editPayments();
    return `<div class="rows">${list.map(x => `<div class="row" style="align-items:center"><span class="grow"><span class="t14 s">${esc(kind === 'pay' ? (PAY_KIND[x.kind] || x.kind) : (x.description || EXP_CAT[x.category]))}</span><span class="t14 sec">${esc((kind === 'exp'
      ? [EXP_CAT[x.category] || x.category, x.supplier, PAY_METHOD[x.payment_method], FUND[x.fund_source], fmtDate(x.spent_at)]
      : [x.notes, fmtDate(x.paid_at)]).filter(Boolean).join(' · '))}${x._pending ? ' · belum terkirim' : ''}</span></span><span class="t14 s num ${kind === 'pay' ? 'ok-txt' : ''}">${esc(rupiah(x.amount))}</span>${canDel && !x._pending ? `<button class="icon-btn" data-pay-del="${esc(x.id)}" aria-label="Hapus pembayaran ${esc(PAY_KIND[x.kind] || '')} ${esc(rupiah(x.amount))}" title="Hapus pembayaran">${icon('trash', 20)}</button>` : ''}</div>`).join('')}</div>`;
  }

  // ------------------------------------------------------------ material (hanya dilihat; dicatat & ditandai tiba di aplikasi HP)
  const matSchedule = m => [m.needed_date ? `dibutuhkan ${fmtShort(m.needed_date)}` : '', m.needed_stage != null && m.needed_stage !== '' ? stageText(m.needed_stage) : ''].filter(Boolean).join(' · ') || 'Belum ada jadwal';
  function matRow(m, a, p) {
    const meta = [a.why || matSchedule(m), m.status !== 'tiba' ? MAT_STATUS[m.status] : '', m.supplier ? `pemasok ${m.supplier}` : ''].filter(Boolean);
    const inner = `<span class="grow" style="gap:4px">
        <span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${pill(a)}<span class="t16 s">${esc(m.name)}</span><span class="t16 num">${esc(num(m.qty))} ${esc(m.unit || '')}</span>${m.estimated ? '<span class="tag" title="Jumlah dihitung otomatis dari ukuran proyek">perkiraan</span>' : ''}</span>
        ${p ? `<span class="t14 s clamp1">${esc(p.name)}</span>` : ''}
        <span class="t14 sec">${esc(meta.join(' · '))}</span>
        ${m.notes ? `<span class="t14">${esc(m.notes)}</span>` : ''}
      </span>`;
    return p ? `<button class="row" data-open="${esc(p.id)}">${inner}${icon('next', 20)}</button>` : `<div class="row">${inner}</div>`;
  }
  // Lintas proyek: material yang terlambat (level 2) lalu yang perlu disiapkan (level 1)
  function matPrepCard(list) {
    const items = [];
    list.forEach(p => { const ms = state.matIdx[p.id]; if (ms) ms.alerts.forEach(x => { if (x.a.level >= 1) items.push({ p, ...x }); }); });
    items.sort((x, y) => y.a.level - x.a.level || byUrgency(x.p, y.p) || String(x.m.needed_date || '9').localeCompare(String(y.m.needed_date || '9')));
    const late = items.filter(x => x.a.level === 2).length;
    return `<section class="card"><div class="card-h"><h2 class="t18 b">Siapkan material</h2><span class="t14 sec">${late ? `${late} terlambat · ` : ''}${items.length - late} perlu disiapkan</span></div>
      ${items.length ? `<div class="rows">${items.map(x => matRow(x.m, x.a, x.p)).join('')}</div>` : `<p class="empty">${shapeSvg('ok', 14)} Tidak ada material yang perlu disiapkan saat ini.</p>`}
      <p class="t14 sec">Material dicatat dan ditandai tiba lewat aplikasi HP.</p>
    </section>`;
  }
  // Panel detail: semua material proyek, yang perlu perhatian lebih dulu
  function matCard(p) {
    const ms = state.matIdx[p.id];
    if (!ms || !ms.list.length) return `<section class="card"><h3 class="t18 b">Material</h3><p class="t14 sec">Belum ada daftar material. Dicatat lewat aplikasi HP.</p></section>`;
    const rows = ms.alerts.slice().sort((x, y) => y.a.level - x.a.level);
    return `<section class="card"><div class="card-h"><h3 class="t18 b">Material</h3><span class="t14 sec">${ms.arrived} dari ${ms.list.length} tiba</span></div>
      <div class="rows">${rows.map(x => matRow(x.m, x.a, null)).join('')}</div>
    </section>`;
  }

  // Kelengkapan dokumentasi foto (STA × tahap progres), ringkas seperti di aplikasi HP
  function docCard(p) {
    const d = state.docIdx[p.id];
    if (!d || !d.total) return '';
    const label = pt => pt == null ? 'Seluruh proyek' : 'STA ' + fmtSta(pt);
    const miss = Object.values(d.cells).filter(c => c.due && !c.photos.length).slice(0, 6);
    return `<section class="card"><div class="card-h"><h3 class="t18 b">Dokumentasi foto</h3><span class="t18 b num">${d.have}/${d.total}</span></div>
      <div class="bar lg" role="img" aria-label="Dokumentasi ${d.pct} persen lengkap"><i style="width:${d.pct}%"></i></div>
      <span class="t14 sec">${d.pts[0] == null ? 'Satu titik' : `${d.pts.length} titik STA`} × tahap ${d.ms.join(' / ')}%</span>
      ${d.missing ? `<span class="t14"><span class="wait-txt">${shapeSvg('warn')} ${d.missing} foto wajib belum ada</span>${miss.length ? ': ' + esc(miss.map(c => `${label(c.pt)} ${c.m}%`).join(', ')) + (d.missing > miss.length ? ', …' : '') : ''}</span>` : `<span class="t14 ok-txt">${shapeSvg('ok')} Foto wajib sampai progres sekarang sudah lengkap</span>`}
      ${d.flagged ? `<span class="t14"><span class="wait-txt">${d.flagged} foto perlu dicek</span> (dari galeri, tanpa GPS, atau lokasinya janggal)</span>` : ''}
    </section>`;
  }

  // ------------------------------------------------------------ catat pembayaran klien (khusus Admin)
  // Satu-satunya isian di dashboard. Simpan lewat antrean store.js, jadi aman tanpa sinyal.
  function closeModal() { $$('.modal-scrim').forEach(x => x.remove()); }
  function paymentForm(presetPid) {
    if (!can.editPayments()) return;
    closeModal();
    const opts = state.projects.filter(p => p.status !== 'batal')
      .sort((a, b) => (DEAL.includes(b.status) - DEAL.includes(a.status)) || a.name.localeCompare(b.name, 'id'));
    const dueOf = p => Math.max(0, fOf(p.id).contract - fOf(p.id).paid);
    const box = document.createElement('div');
    box.className = 'modal-scrim';
    box.innerHTML = `
      <form class="modal card" role="dialog" aria-modal="true" aria-labelledby="pay-title" novalidate>
        <div class="card-h"><h2 class="t24 b" id="pay-title">Catat pembayaran klien</h2><button type="button" class="icon-btn" data-mclose aria-label="Tutup">${icon('x')}</button></div>
        <div class="field"><label for="pf-p">Proyek</label>
          <select id="pf-p" required><option value="">Pilih proyek</option>${opts.map(p => `<option value="${esc(p.id)}" ${p.id === presetPid ? 'selected' : ''}>${esc(p.name)}${fOf(p.id).contract ? ` · sisa ${esc(rupiahShort(dueOf(p)))}` : ''}</option>`).join('')}</select>
          <span class="t14 sec" data-pf-info></span></div>
        <div class="field"><span id="pf-k-l">Jenis</span>
          <div class="seg" role="group" aria-labelledby="pf-k-l">${Object.entries(PAY_KIND).map(([k, l], i) => `<button type="button" data-pf-kind="${k}" aria-pressed="${i === 1}">${l}</button>`).join('')}</div></div>
        <div class="grid g2" style="gap:16px">
          <div class="field"><label for="pf-a">Jumlah</label><div class="prefix"><span>Rp</span><input id="pf-a" inputmode="numeric" autocomplete="off" placeholder="0"></div></div>
          <div class="field"><label for="pf-d">Tanggal diterima</label><input id="pf-d" type="date" value="${today()}" max="${today()}"></div>
        </div>
        <div class="field"><label for="pf-n">Catatan</label><input id="pf-n" type="text" maxlength="200" placeholder="Transfer BCA, termin ke-2"></div>
        <p class="err" data-pf-err role="alert"></p>
        <button class="btn primary" type="submit">Simpan pembayaran</button>
      </form>`;
    document.body.appendChild(box);
    const f = $('form', box), sel = $('#pf-p', box), amt = $('#pf-a', box), err = $('[data-pf-err]', box), info = $('[data-pf-info]', box);
    let kind = 'termin';
    const digits = s => Number(String(s || '').replace(/[^\d]/g, '')) || 0;
    const showInfo = () => {
      const p = projById(sel.value);
      if (!p) { info.textContent = ''; return; }
      const fx = fOf(p.id);
      info.textContent = fx.contract ? `Nilai kontrak ${rupiah(fx.contract)} · sudah diterima ${rupiah(fx.paid)} · sisa ${rupiah(dueOf(p))}` : 'Nilai kontrak proyek ini belum diisi di aplikasi HP.';
      if (fx.contract && dueOf(p) > 0 && kind === 'pelunasan' && !digits(amt.value)) amt.value = dueOf(p).toLocaleString('id-ID');
    };
    sel.addEventListener('change', () => { err.textContent = ''; showInfo(); });
    $$('[data-pf-kind]', box).forEach(b => b.addEventListener('click', () => {
      kind = b.dataset.pfKind;
      $$('[data-pf-kind]', box).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      showInfo();
    }));
    amt.addEventListener('input', () => { err.textContent = ''; const n = digits(amt.value); amt.value = n ? n.toLocaleString('id-ID') : ''; });
    $('[data-mclose]', box).addEventListener('click', closeModal);
    box.addEventListener('mousedown', e => { if (e.target === box) closeModal(); });
    showInfo();
    (presetPid ? amt : sel).focus();

    f.addEventListener('submit', async e => {
      e.preventDefault();
      const p = projById(sel.value), amount = digits(amt.value), date = $('#pf-d', box).value;
      if (!p) { err.textContent = 'Pilih proyeknya dulu.'; sel.focus(); return; }
      if (!amount) { err.textContent = 'Isi jumlah pembayaran.'; amt.focus(); return; }
      if (!date) { err.textContent = 'Isi tanggal pembayaran diterima.'; $('#pf-d', box).focus(); return; }
      const due = dueOf(p);
      if (fOf(p.id).contract && amount > due && !f.dataset.over) {
        f.dataset.over = '1';
        err.textContent = `Jumlah ini melebihi sisa tagihan (${rupiah(due)}). Tekan Simpan sekali lagi bila memang benar.`;
        return;
      }
      const btn = $('button[type=submit]', f);
      btn.disabled = true; btn.textContent = 'Menyimpan…';
      try {
        await D.addPayment({ project_id: p.id, kind, amount, paid_at: date, notes: $('#pf-n', box).value.trim() || null });
        closeModal();
        toast(D.online ? `Pembayaran ${rupiahShort(amount)} tersimpan` : 'Tersimpan di laptop. Terkirim otomatis saat ada internet.');
        await refresh(true);
      } catch (ex) {
        err.textContent = errMsg(ex); btn.disabled = false; btn.textContent = 'Simpan pembayaran';
      }
    });
    f.querySelector('#pf-a').addEventListener('input', () => { delete f.dataset.over; });
    sel.addEventListener('change', () => { delete f.dataset.over; });
  }

  async function deletePayment(id) {
    if (!can.editPayments()) return;
    const x = state.fin && state.fin.payments.find(y => y.id === id);
    if (!x) return;
    const p = projById(x.project_id);
    if (!confirm(`Hapus pembayaran ${PAY_KIND[x.kind] || x.kind} ${rupiah(x.amount)} (${fmtDate(x.paid_at)})${p ? ' untuk ' + p.name : ''}?\nTindakan ini tidak bisa dibatalkan.`)) return;
    try {
      await D.deleteRow('payments', id);
      toast('Pembayaran dihapus');
      await refresh(true);
    } catch (e) { toast(D.isNetworkError(e) ? 'Menghapus butuh internet. Coba lagi saat ada sinyal.' : errMsg(e)); }
  }

  // ------------------------------------------------------------ foto besar
  function lightbox(url) {
    const box = document.createElement('div');
    box.className = 'scrim';
    box.style.cssText = 'z-index:3000;display:grid;place-items:center;padding:40px;cursor:zoom-out;background:rgba(0,0,0,.8)';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Foto');
    const img = document.createElement('img');
    img.src = url; img.alt = 'Foto proyek';
    img.style.cssText = 'max-width:100%;max-height:100%;border-radius:12px';
    box.appendChild(img);
    box.addEventListener('click', () => box.remove());
    document.body.appendChild(box);
  }

  // ------------------------------------------------------------ event global
  document.addEventListener('click', e => {
    const lb = e.target.closest('[data-lightbox]');
    if (lb) { e.preventDefault(); lightbox(lb.dataset.lightbox); return; }
    const op = e.target.closest('[data-open]');
    if (op) { e.preventDefault(); openProject(op.dataset.open); }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const lb = $$('.scrim').find(x => x.style.zIndex === '3000');
    if (lb) { lb.remove(); return; }
    if ($('.modal-scrim')) { closeModal(); return; }
    if (state.drawerId) closeDrawer();
  });
  window.addEventListener('hashchange', route);
  // Data diambil ulang saat jendela dibuka lagi setelah 1 menit (bukan saat formulir terbuka)
  window.addEventListener('focus', () => { if (state.user && !$('.modal-scrim') && Date.now() - state.loadedAt > 60000) refresh(true); });
  document.addEventListener('click', e => {
    const tp = e.target.closest('[data-theme-pick]');
    if (tp) { setTheme(tp.dataset.themePick); return; }
    const pn = e.target.closest('[data-pay-new]');
    if (pn) { paymentForm(pn.dataset.payNew || null); return; }
    const pd = e.target.closest('[data-pay-del]');
    if (pd) deletePayment(pd.dataset.payDel);
  });
  // Mode demo: bila aplikasi HP di tab lain mengubah data contoh, muat ulang
  window.addEventListener('storage', e => {
    // Pilihan tampilan diubah di tab lain (mis. aplikasi HP): ikut tanpa muat ulang
    if (e.key === 'efata_theme') { applyTheme(); return; }
    if (D.mode === 'demo' && (/^efata_demo_db_/.test(e.key || '') || e.key === 'efata_demo_user' || e.key === null)) location.reload();
  });

  // Service worker aplikasi HP (satu untuk seluruh situs): foto yang pernah dibuka
  // disimpan di perangkat sehingga tampil seketika saat dibuka lagi.
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {}));
  }
  boot();
})();
