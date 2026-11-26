/* =====================================================================
   Aplikasi Operasional Proyek — Efata Group
   Prinsip tampilan: satu kolom, satu fokus per layar, 4 menu, status selalu
   berupa bentuk + kata, angka selalu dengan konteks.
   ===================================================================== */
(function () {
  'use strict';
  const cfg = window.APP_CONFIG || {};
  const D = window.Data;

  // ------------------------------------------------------------ konstanta
  const COMPANIES = cfg.COMPANIES || ['CV Efata Jaya Truss', 'PT Reswara Jaya Semesta'];
  const WORK_TYPES = cfg.WORK_TYPES || [
    'Pengaspalan hotmix', 'Aspal penetrasi', 'Corblok / rabat beton', 'Patching & overlay',
    'Pemeliharaan jalan', 'Talud', 'Irigasi', 'Drainase', 'Rumah / gedung', 'Paving parkir',
    'Pagar', 'Truss baja ringan', 'Penutup atap', 'Plafon PVC', 'Sewa alat berat', 'Lainnya',
  ];
  // Kategori pekerjaan (kelompok besar) untuk menyaring menu Proyek. Urutan = urutan tombol.
  const CATEGORIES = [
    ['aspal', 'Aspal', /aspal|hotmix|penetrasi|lapen|patching|overlay|pemeliharaan jalan/],
    ['corblok', 'Cor blok & paving', /cor ?blok|rabat|paving/],
    ['talut', 'Talut', /talud|talut/],
    ['air', 'Irigasi & drainase', /irigasi|drainase|saluran|selokan|gorong/],
    ['bangunan', 'Bangunan', /rumah|gedung|bangunan|pagar|truss|baja ringan|atap|plafon|renovasi/],
    ['alat', 'Sewa alat', /sewa|alat berat/],
    ['lain', 'Lainnya', /$^/],
  ];
  const categoryOf = p => {
    const w = String(p.work_type || '').toLowerCase();
    return (CATEGORIES.find(c => c[2].test(w)) || CATEGORIES[CATEGORIES.length - 1])[0];
  };
  // Tombol kategori: "Semua" + kategori yang punya proyek (jumlah mengikuti saringan lain).
  const categoryCounts = (all, shown) => {
    const n = {};
    shown.forEach(p => { const k = categoryOf(p); n[k] = (n[k] || 0) + 1; });
    const present = new Set(all.map(categoryOf));
    return { n, cats: CATEGORIES.filter(c => present.has(c[0])) };
  };
  const STAGES = { survei: 'Survei', penawaran: 'Penawaran', berjalan: 'Berjalan', selesai: 'Selesai', komplain: 'Komplain', batal: 'Batal' };
  const STAGE_HINT = {
    survei: 'Lokasi sudah diukur', penawaran: 'Harga sudah diajukan ke klien', berjalan: 'Pekerjaan sedang dikerjakan',
    selesai: 'Pekerjaan sudah diserahkan', komplain: 'Klien mengeluhkan hasil pekerjaan', batal: 'Proyek tidak jadi dikerjakan',
  };
  const PHASES = { sebelum: 'Sebelum', progres: 'Progres', sesudah: 'Sesudah' };
  const PAY_KIND = { dp: 'DP', termin: 'Termin', pelunasan: 'Pelunasan', lainnya: 'Lainnya' };
  const EXP_CAT = { material: 'Material', alat: 'Alat', bbm: 'BBM', upah: 'Upah', konsumsi: 'Konsumsi', transport: 'Transport', lainnya: 'Lainnya' };
  const FUND = { kas: 'Kas perusahaan', pribadi: 'Uang pribadi', kasbon: 'Kasbon' };
  const PAY_METHOD = { tunai: 'Tunai', transfer: 'Transfer' };
  const UNITS = ['m³', 'rit', 'sak', 'kg', 'ton', 'liter', 'drum', 'batang', 'lembar', 'buah', 'unit', 'hari', 'jam', 'ls'];
  // Katalog barang yang sering dibeli: [nama, satuan, kategori]
  const CATALOG = cfg.CATALOG || [
    ['Pasir', 'rit', 'material'], ['Pasir', 'm³', 'material'], ['Batu split', 'm³', 'material'], ['Batu kali', 'm³', 'material'],
    ['Sirtu', 'm³', 'material'], ['Semen 50 kg', 'sak', 'material'], ['Aspal hotmix', 'ton', 'material'], ['Aspal drum', 'drum', 'material'],
    ['Besi beton', 'batang', 'material'], ['Paving block', 'buah', 'material'], ['Baja ringan C75', 'batang', 'material'],
    ['Solar', 'liter', 'bbm'], ['Bensin', 'liter', 'bbm'], ['Sewa excavator', 'jam', 'alat'], ['Sewa stamper', 'hari', 'alat'],
    ['Sewa roller', 'hari', 'alat'], ['Konsumsi pekerja', 'ls', 'konsumsi'],
  ];
  // Jenis pekerjaan memanjang: dokumentasi foto per STA otomatis aktif
  const LINEAR_TYPES = ['Pengaspalan hotmix', 'Aspal penetrasi', 'Corblok / rabat beton', 'Patching & overlay', 'Pemeliharaan jalan', 'Talud', 'Irigasi', 'Drainase'];
  const DEFAULT_MS = [0, 25, 50, 100];
  const MS_CHOICES = [0, 25, 50, 75, 100];
  const PRICE_WARN = 0.15; // peringatan bila harga naik lebih dari 15% dari pembelian terakhir
  const ROLES = { admin: 'Admin', mandor: 'Mandor', viewer: 'Keluarga' };
  const DEAL = ['berjalan', 'selesai', 'komplain'];
  const SLEMAN = [-7.7156, 110.3555];

  // Bentuk status (tidak pernah warna saja)
  const SHAPES = {
    ok: { d: 'M6 1a5 5 0 1 0 0 10A5 5 0 0 0 6 1z', fill: '#157347', fg: '#0B5A35', bg: '#D7F0E2' },
    warn: { d: 'M1 1h10v10H1z', fill: '#9A5B00', fg: '#6B3E00', bg: '#FDECC8' },
    bad: { d: 'M5.13 1.5a1 1 0 0 1 1.74 0l4.5 8a1 1 0 0 1-.87 1.5H1.5a1 1 0 0 1-.87-1.5z', fill: '#C81E1E', fg: '#8E1515', bg: '#FDDCDC' },
    off: { d: 'M6 2a4 4 0 1 0 0 8A4 4 0 0 0 6 2z', fill: 'none', stroke: '#4B5563', fg: '#2F3B4C', bg: '#E2E8F0' },
  };

  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    gps: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    report: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>',
    flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    chat: '<path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5z"/>',
    nav: '<path d="m3 11 18-8-8 18-2-8z"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    stages: '<path d="M4 6h10M4 12h16M4 18h7"/><circle cx="17" cy="6" r="2"/><circle cx="14" cy="18" r="2"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="m9 5 7 7-7 7"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    down: '<path d="m5 9 7 7 7-7"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    cloud: '<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 10a4 4 0 0 1-1 8z"/>',
    cloudOff: '<path d="M7 18a5 5 0 0 1-1.5-9.8M10 6.3A6 6 0 0 1 19 10a4 4 0 0 1 1.5 7.4M3 3l18 18"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
    logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    device: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
  };
  const icon = (n, size) => `<svg class="ic" width="${size || 22}" height="${size || 22}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
  const shapeSvg = (k, size) => {
    const s = SHAPES[k] || SHAPES.ok;
    return `<svg width="${size || 12}" height="${size || 12}" viewBox="0 0 12 12" aria-hidden="true"><path d="${s.d}" fill="${s.fill}" ${s.stroke ? `stroke="${s.stroke}" stroke-width="2"` : ''}/></svg>`;
  };
  const pill = c => `<span class="pill" style="background:${SHAPES[c.key].bg};color:${SHAPES[c.key].fg}">${shapeSvg(c.key)}${esc(c.word)}</span>`;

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
  const num = (n, d) => (n == null || n === '' || isNaN(n)) ? '–' : Number(n).toLocaleString('id-ID', { maximumFractionDigits: d == null ? 2 : d });
  const asDate = d => new Date(String(d).length === 10 ? d + 'T00:00:00' : d);
  const fmtDate = d => d ? asDate(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';
  const fmtShort = d => d ? asDate(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : '–';
  const fmtDateTime = d => d ? new Date(d).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–';
  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const dayDiff = (a, b) => Math.round((asDate(a) - asDate(b)) / 864e5);
  const relDay = d => { const n = dayDiff(today(), d); return n === 0 ? 'Hari ini' : n === 1 ? 'Kemarin' : n > 1 && n < 7 ? `${n} hari lalu` : fmtShort(d); };
  const hasCoord = p => p && p.lat != null && p.lng != null && p.lat !== '' && p.lng !== '';
  const coordStr = (lat, lng) => `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}`;
  const gmaps = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  const gnav = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  const digits = s => Number(String(s || '').replace(/[^\d]/g, '')) || 0;
  const fmtThousands = n => n ? Number(n).toLocaleString('id-ID') : '';
  const toNum = v => { if (v === '' || v == null) return null; const n = Number(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
  const telHref = p => 'tel:' + String(p || '').replace(/[^\d+]/g, '');
  const waHref = p => { let d = String(p || '').replace(/[^\d]/g, ''); if (d.startsWith('0')) d = '62' + d.slice(1); return 'https://wa.me/' + d; };
  const initial = s => esc(String(s || '?').trim().slice(0, 1).toUpperCase());

  // ------------------------------------------------------------ tampilan terang / gelap
  // Disimpan per HP. Bawaan: Terang (paling jelas di bawah sinar matahari).
  const THEMES = [['terang', 'Terang', 'sun'], ['gelap', 'Gelap', 'moon'], ['hp', 'Ikuti HP', 'device']];
  const darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function getTheme() { try { return localStorage.getItem('efata_theme') || 'terang'; } catch (e) { return 'terang'; } }
  function applyTheme() {
    const t = getTheme();
    const dark = t === 'gelap' || (t === 'hp' && !!darkQuery && darkQuery.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const meta = $('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', dark ? '#101010' : '#EEF1F5');
  }
  function setTheme(t) { try { localStorage.setItem('efata_theme', t); } catch (e) { /* abaikan */ } applyTheme(); }
  if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener('change', () => { if (getTheme() === 'hp') applyTheme(); });
  applyTheme();

  // ------------------------------------------------------------ dokumentasi foto per STA
  const fmtSta = m => { m = Math.round(Number(m) || 0); return `${Math.floor(m / 1000)}+${String(m % 1000).padStart(3, '0')}`; };
  const parseSta = s => {
    s = String(s == null ? '' : s).trim();
    if (!s) return null;
    const mm = s.match(/^(\d+)\s*\+\s*(\d{1,3})$/);
    if (mm) return Number(mm[1]) * 1000 + Number(mm[2]);
    return toNum(s);
  };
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
  const staLabel = pt => pt == null ? 'Seluruh proyek' : 'STA ' + fmtSta(pt);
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
      if (x.source === 'laptop') { add(x.id, 'Diunggah dari laptop, bukan kamera langsung'); return; }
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

  // ------------------------------------------------------------ material: pengingat & perkiraan
  const MAT_STATUS = { belum: 'Belum dipesan', dipesan: 'Dipesan', tiba: 'Tiba di lokasi' };
  const MAT_STAGES = [[0, 'Sebelum mulai'], [25, 'Sebelum 25%'], [50, 'Sebelum 50%'], [75, 'Sebelum 75%']];
  const STAGE_EARLY = 15; // mulai diingatkan saat progres 15% sebelum tahap yang dibutuhkan
  const stageText = s => Number(s) === 0 ? 'sebelum mulai' : `sebelum progres ${s}%`;
  // Pengingat satu material: level 2 = terlambat, 1 = segera siapkan, 0 = belum waktunya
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

  // Perkiraan kebutuhan material dari ukuran proyek. Angka perkiraan, sudah termasuk cadangan.
  const areaOf = p => Number(p.area_m2) || (Number(p.length_m) * Number(p.width_m)) || 0;
  const asphalt = (label, def) => ({
    basis: 'luas', params: [['tebal', label, def, 'cm']],
    calc: (p, v) => { const A = areaOf(p); return [['Aspal hotmix', A * v.tebal / 100 * 2.3 * 1.05, 'ton'], ['Aspal emulsi (tack coat)', A * 0.25 * 1.05, 'liter']]; },
  });
  const masonry = (V, out) => out.concat([['Batu kali', V * 1.2, 'm³'], ['Semen 50 kg', V * 163 / 50, 'sak'], ['Pasir', V * 0.52, 'm³']]);
  const ESTIMATES = {
    'Pengaspalan hotmix': asphalt('Tebal hotmix', 4),
    'Patching & overlay': asphalt('Tebal overlay', 3),
    'Pemeliharaan jalan': asphalt('Tebal tambalan', 3),
    'Aspal penetrasi': {
      basis: 'luas', params: [],
      calc: p => { const A = areaOf(p); return [['Batu split', A * 0.07 * 1.05, 'm³'], ['Aspal drum', A * 5.5 / 155 * 1.05, 'drum']]; },
    },
    'Corblok / rabat beton': {
      basis: 'luas', params: [['tebal', 'Tebal beton', 12, 'cm']],
      calc: (p, v) => { const V = areaOf(p) * v.tebal / 100 * 1.05; return [['Semen 50 kg', V * 371 / 50, 'sak'], ['Pasir', V * 0.5, 'm³'], ['Batu split', V * 0.78, 'm³']]; },
    },
    'Talud': {
      basis: 'panjang', params: [['tinggi', 'Tinggi talud', 1.5, 'm'], ['tebal', 'Tebal rata-rata', 0.4, 'm']],
      calc: (p, v) => masonry(Number(p.length_m) * v.tinggi * v.tebal * 1.05, []),
    },
    'Drainase': {
      basis: 'panjang', params: [['tinggi', 'Tinggi dinding', 0.6, 'm'], ['tebal', 'Tebal dinding', 0.3, 'm']],
      calc: (p, v) => masonry((2 * Number(p.length_m) * v.tinggi * v.tebal + Number(p.length_m) * (Number(p.width_m) || 0.6) * 0.1) * 1.05, []),
    },
    'Paving parkir': {
      basis: 'luas', params: [['per', 'Paving per m²', 50, 'buah']],
      calc: (p, v) => { const A = areaOf(p); return [['Paving block', A * v.per * 1.05, 'buah'], ['Pasir', A * 0.05 * 1.05, 'm³']]; },
    },
    'Truss baja ringan': {
      basis: 'luas', params: [['miring', 'Faktor kemiringan atap', 1.3, '×']],
      calc: (p, v) => { const R = areaOf(p) * v.miring; return [['Baja ringan C75', R * 0.6, 'batang'], ['Reng baja ringan', R * 0.5, 'batang'], ['Sekrup baja ringan', R * 15, 'buah']]; },
    },
  };
  ESTIMATES['Irigasi'] = ESTIMATES['Drainase'];
  const roundQty = (q, unit) => ['ton', 'm³'].includes(unit) ? Math.ceil(q * 10) / 10 : Math.ceil(q);
  function estimateFor(p) {
    const t = ESTIMATES[String(p.work_type || '').trim()];
    if (!t) return { error: 'Belum ada rumus perkiraan untuk jenis pekerjaan ini. Isi kebutuhan material secara manual.' };
    if (t.basis === 'luas' && !(areaOf(p) > 0)) return { error: 'Isi luas atau panjang × lebar proyek dulu supaya kebutuhan bisa dihitung.' };
    if (t.basis === 'panjang' && !(Number(p.length_m) > 0)) return { error: 'Isi panjang pekerjaan dulu supaya kebutuhan bisa dihitung.' };
    return { t };
  }

  // Kondisi proyek: dasar untuk bentuk status
  function kondisi(p) {
    const prog = p.progress || 0;
    if (p.status === 'batal') return { key: 'off', word: 'Batal', why: 'Proyek dibatalkan', short: 'Batal', rank: 9 };
    if (p.status === 'selesai') return { key: 'ok', word: 'Selesai', why: '', rank: 8 };
    if (p.status === 'komplain') return { key: 'bad', word: 'Komplain', why: 'Ada keluhan klien yang belum selesai ditangani', short: 'Komplain', rank: 0 };
    if (p.status === 'berjalan' && p.target_date && p.target_date < today()) {
      const n = dayDiff(today(), p.target_date);
      return { key: 'bad', word: 'Lewat target', why: `Lewat target ${n} hari, progres baru ${prog}%`, short: `Lewat ${n} hari`, rank: 1 };
    }
    if (p.status === 'berjalan' && p.target_date) {
      const left = dayDiff(p.target_date, today());
      if (left <= 7 && prog < 90) return { key: 'warn', word: 'Mepet target', why: `Sisa ${left} hari, progres baru ${prog}%`, short: `Sisa ${left} hari`, rank: 2 };
    }
    const mat = state.matIdx[p.id];
    if (mat && mat.late > 0) return { key: 'warn', word: 'Material terlambat', why: `${mat.late} material belum tiba padahal sudah dibutuhkan`, short: `${mat.late} material telat`, rank: 2.2 };
    const doc = state.docIdx[p.id];
    if (doc && doc.missing > 0) return { key: 'warn', word: 'Foto kurang', why: `${doc.missing} foto dokumentasi belum ada`, short: `${doc.missing} foto kurang`, rank: 2.5 };
    if (mat && mat.soon > 0) return { key: 'warn', word: 'Siapkan material', why: `${mat.soon} material perlu disiapkan`, short: 'Siapkan material', rank: 2.7 };
    if ((p.status === 'survei' || p.status === 'penawaran') && !hasCoord(p)) return { key: 'warn', word: 'Titik belum ada', why: 'Titik lokasi belum dicatat', short: 'Titik belum ada', rank: 3 };
    return { key: 'ok', word: 'Lancar', why: '', rank: 5 };
  }
  const byUrgency = (a, b) => kondisi(a).rank - kondisi(b).rank || String(a.target_date || '9').localeCompare(String(b.target_date || '9'));
  const isActive = p => !['selesai', 'batal'].includes(p.status);

  const state = { user: null, profiles: [], maps: [], listFilter: 'aktif', listQuery: '', listCat: '', listView: 'daftar', docIdx: {}, matIdx: {}, materials: [] };
  const can = {
    survey: () => state.user && state.user.role === 'admin',
    editProject: () => state.user && state.user.role === 'admin',
    addField: () => state.user && ['admin', 'mandor'].includes(state.user.role),
    seeFinance: () => state.user && ['admin', 'viewer'].includes(state.user.role),
    editFinance: () => state.user && state.user.role === 'admin',
    // Pembelian (struk) dicatat admin & mandor; mandor hanya melihat catatannya sendiri
    addPurchase: () => state.user && ['admin', 'mandor'].includes(state.user.role),
    manageTeam: () => state.user && state.user.role === 'admin',
  };
  const nameOf = id => { const p = state.profiles.find(x => x.id === id); return p ? (p.full_name || p.email) : ''; };

  // ------------------------------------------------------------ UI dasar
  const view = () => $('#view');
  let routeToken = 0;
  const guard = () => { const t = routeToken; return () => t === routeToken; };
  function cleanupMaps() { state.maps.forEach(m => { try { m.remove(); } catch (e) { /* abaikan */ } }); state.maps = []; }
  function setView(html) { cleanupMaps(); view().innerHTML = html; }
  const loading = () => '<div class="loading"><span class="spinner"></span>Memuat…</div>';
  const emptyState = (ic, title, body, action) => `<div class="empty"><span class="empty-ic">${icon(ic, 32)}</span><p class="t18 b">${esc(title)}</p>${body ? `<p class="sec">${esc(body)}</p>` : ''}${action || ''}</div>`;
  const backLink = (href, label) => `<a class="back" href="${href}">${icon('back', 20)}${esc(label)}</a>`;

  function toast(msg, type) {
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.setAttribute('role', 'status');
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 3400);
    setTimeout(() => el.remove(), 3800);
  }
  const savedToast = what => toast(D.online ? `${what} tersimpan` : `${what} tersimpan di HP. Terkirim otomatis saat ada sinyal.`, D.online ? 'ok' : 'warn');
  function errMsg(e) {
    if (D.isNetworkError(e)) return 'Butuh sinyal internet untuk ini. Coba lagi saat ada sinyal.';
    return (e && e.message) || 'Terjadi kesalahan';
  }

  function openSheet(title, bodyHtml, onMount) {
    const m = $('#modal');
    m.innerHTML = `<div class="sheet-backdrop" data-close></div>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet-head"><h2 class="t18 b">${esc(title)}</h2><button class="icon-btn" data-close aria-label="Tutup">${icon('x')}</button></div>
        <div class="sheet-body">${bodyHtml}</div>
      </div>`;
    m.classList.add('open');
    document.body.classList.add('noscroll');
    $$('[data-close]', m).forEach(b => b.addEventListener('click', closeSheet));
    if (onMount) onMount($('.sheet', m));
  }
  function closeSheet() {
    const m = $('#modal');
    m.classList.remove('open'); m.innerHTML = '';
    document.body.classList.remove('noscroll');
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').classList.contains('open')) closeSheet(); });

  async function loadProfiles() {
    try { state.profiles = await D.profiles(); } catch (e) { /* abaikan */ }
    return state.profiles;
  }
  // Daftar proyek + kelengkapan dokumentasi foto setiap proyek
  async function loadProjects() {
    const [r, idx, mats] = await Promise.all([D.projects(), D.photoIndex(), D.materials()]);
    const docIdx = {}, matIdx = {};
    r.list.forEach(p => { docIdx[p.id] = docStatus(p, idx.list); matIdx[p.id] = materialStatus(p, mats.list); });
    state.docIdx = docIdx;
    state.matIdx = matIdx;
    state.materials = mats.list;
    return r;
  }

  // ------------------------------------------------------------ peta
  function makeMap(el) {
    if (!window.L) { el.innerHTML = `<div class="map-off">${icon('cloudOff')}<span>Peta butuh sinyal internet. Titik lokasi tetap tercatat.</span></div>`; return null; }
    const map = L.map(el, { zoomControl: true });
    const street = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' });
    const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Citra &copy; Esri' });
    street.addTo(map);
    L.control.layers({ Peta: street, Satelit: sat }, null, { position: 'topright' }).addTo(map);
    state.maps.push(map);
    setTimeout(() => map.invalidateSize(), 60);
    return map;
  }
  const markerIcon = k => window.L && L.divIcon({
    className: 'mk', iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -12],
    html: `<svg width="26" height="26" viewBox="-1 -1 14 14" aria-hidden="true"><path d="${SHAPES[k].d}" fill="${SHAPES[k].fill === 'none' ? '#fff' : SHAPES[k].fill}" stroke="#fff" stroke-width="1.6"/></svg>`,
  });
  const pickIcon = () => window.L && L.divIcon({ className: 'mk-pick', iconSize: [36, 36], iconAnchor: [18, 34], html: `<span>${icon('pin', 36)}</span>` });

  function plotProjects(map, list) {
    if (!map) return;
    const pts = [];
    list.filter(hasCoord).forEach(p => {
      const c = kondisi(p);
      const m = L.marker([p.lat, p.lng], { icon: markerIcon(c.key), title: p.name }).addTo(map);
      const pop = document.createElement('div');
      pop.className = 'popup';
      pop.innerHTML = '<b></b><span></span><a>Buka proyek</a>';
      pop.querySelector('b').textContent = p.name;
      pop.querySelector('span').textContent = `${STAGES[p.status]} · ${c.word}`;
      pop.querySelector('a').href = '#/proyek/' + p.id;
      m.bindPopup(pop);
      pts.push([p.lat, p.lng]);
    });
    if (pts.length) map.fitBounds(pts, { padding: [36, 36], maxZoom: 15 });
    else map.setView(SLEMAN, 11);
  }

  // ------------------------------------------------------------ GPS
  function watchGps(onUpdate) {
    let best = null, wid = null, timer = null, finished = false, resolveFn, rejectFn;
    const promise = new Promise((res, rej) => { resolveFn = res; rejectFn = rej; });
    const done = err => {
      if (finished) return; finished = true;
      if (wid != null) navigator.geolocation.clearWatch(wid);
      clearTimeout(timer);
      if (best) resolveFn(best); else rejectFn(err || new Error('Lokasi belum ketemu. Pastikan GPS menyala, lalu coba lagi di tempat terbuka.'));
    };
    if (!('geolocation' in navigator)) { finished = true; rejectFn(new Error('HP ini tidak mendukung GPS')); }
    else {
      wid = navigator.geolocation.watchPosition(pos => {
        const c = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy };
        if (!best || c.acc < best.acc) { best = c; if (onUpdate) onUpdate(c); }
        if (c.acc <= 8) done();
      }, err => {
        if (err.code === 1) { best = null; done(new Error('Izin lokasi ditolak. Buka pengaturan browser, izinkan lokasi untuk aplikasi ini.')); }
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
      timer = setTimeout(() => done(), 30000);
    }
    return { promise, stop: () => done() };
  }
  function quickPosition() {
    return new Promise(res => {
      if (!('geolocation' in navigator)) return res(null);
      navigator.geolocation.getCurrentPosition(
        p => res({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
        () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
    });
  }
  function parseCoords(t) {
    if (!t) return null;
    t = String(t).trim();
    const dms = t.match(/(\d{1,3})°\s*(\d{1,2})['′]\s*([\d.]+)["″]?\s*([NS])[\s,]+(\d{1,3})°\s*(\d{1,2})['′]\s*([\d.]+)["″]?\s*([EW])/i);
    if (dms) {
      return {
        lat: (+dms[1] + dms[2] / 60 + dms[3] / 3600) * (/s/i.test(dms[4]) ? -1 : 1),
        lng: (+dms[5] + dms[6] / 60 + dms[7] / 3600) * (/w/i.test(dms[8]) ? -1 : 1),
      };
    }
    const m = t.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/) ||
      t.match(/[?&](?:q|query|ll|destination|center)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i) ||
      t.match(/(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)/);
    if (!m) return null;
    const lat = +m[1], lng = +m[2];
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
  }
  function gpsText(c) {
    if (!c) return '<span class="sec">Titik lokasi belum ada.</span>';
    const acc = c.acc != null ? Math.round(c.acc) : null;
    const k = acc == null ? 'ok' : acc <= 10 ? 'ok' : acc <= 30 ? 'warn' : 'bad';
    const word = acc == null ? 'Diisi manual' : acc <= 10 ? `Akurat ±${acc} m` : acc <= 30 ? `Cukup ±${acc} m` : `Kurang akurat ±${acc} m`;
    return `<span class="gps-line"><b class="mono">${coordStr(c.lat, c.lng)}</b>${pill({ key: k, word })}</span>${acc != null && acc > 30 ? '<span class="sec t14">Tunggu sebentar atau pindah ke tempat terbuka.</span>' : ''}`;
  }

  // ------------------------------------------------------------ foto berstempel
  // Format cap mengikuti contoh lapangan: teks putih rata kanan di kanan bawah
  // (tanggal-jam, alamat jalan s.d. provinsi, nama lokasi, STA + tahap),
  // dan peta kecil OpenStreetMap dengan pin merah di kiri bawah. Tanpa koordinat.
  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const stampTime = iso => {
    const d = new Date(iso), p = n => String(n).padStart(2, '0');
    return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`;
  };

  // Alamat dari titik GPS (OpenStreetMap Nominatim). Hasil disimpan di HP per titik ±10 m,
  // permintaan dijaga maksimal 1 per detik sesuai aturan layanan.
  let geoChain = Promise.resolve(), geoLast = 0;
  function addrParts(a, displayName) {
    const pre = (v, word, alts) => !v ? '' : (new RegExp('^(' + alts + ')\\b', 'i').test(v) ? v : `${word} ${v}`);
    const road = a.road ? (/^(jalan|jl\.?|gang|gg\.?)(\s|$)/i.test(a.road) ? a.road : 'Jalan ' + a.road) : '';
    const desa = a.village || a.hamlet || a.suburb || a.neighbourhood || a.quarter || '';
    let kec = a.city_district || a.municipality || a.district || a.town || (a.suburb && a.suburb !== desa ? a.suburb : '') || '';
    // Di Indonesia, OpenStreetMap sering tidak mengisi kolom kecamatan, padahal namanya ada di
    // alamat lengkap tepat sebelum kabupaten: "Girikerto, Turi, Sleman, ..." -> Turi
    if (!kec && displayName && (a.county || a.city)) {
      const parts = String(displayName).split(',').map(s => s.trim());
      const i = parts.indexOf(a.county || a.city);
      const cand = i > 0 ? parts[i - 1] : '';
      if (cand && cand !== desa && cand !== a.road && cand !== a.hamlet && !/^\d+$/.test(cand)) kec = cand;
    }
    const kab = a.county ? pre(a.county, 'Kabupaten', 'kabupaten|kab\\.?|kota') : a.city ? pre(a.city, 'Kota', 'kota|kabupaten') : '';
    return { road, desa, kecamatan: pre(kec, 'Kecamatan', 'kecamatan|kec\\.?|kapanewon|kemantren|distrik'), kabupaten: kab, provinsi: a.state || '' };
  }
  function reverseGeocode(lat, lng) {
    const key = `efata_geo_${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;
    try { const c = JSON.parse(localStorage.getItem(key)); if (c) return Promise.resolve(c); } catch (e) { /* abaikan */ }
    if (navigator.onLine === false) return Promise.resolve(null);
    const job = geoChain.then(async () => {
      const gap = 1100 - (Date.now() - geoLast);
      if (gap > 0) await new Promise(r => setTimeout(r, gap));
      geoLast = Date.now();
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 6000);
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=id&lat=${lat}&lon=${lng}`, { signal: ctl.signal });
        if (!res.ok) return null;
        const j = await res.json();
        const out = addrParts(j.address || {}, j.display_name);
        try { localStorage.setItem(key, JSON.stringify(out)); } catch (e) { /* abaikan */ }
        return out;
      } catch (e) { return null; } finally { clearTimeout(timer); }
    });
    geoChain = job.catch(() => null);
    return job;
  }

  // Peta kecil dari ubin OpenStreetMap (zoom 16) dengan pin merah di tengah
  const lon2x = (lng, z) => (Number(lng) + 180) / 360 * Math.pow(2, z);
  const lat2y = (lat, z) => { const r = Number(lat) * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z); };
  async function miniMap(lat, lng, size) {
    if (navigator.onLine === false) return null;
    const z = 16, T = 256, view = 320;
    const cx = lon2x(lng, z) * T, cy = lat2y(lat, z) * T, x0 = cx - view / 2, y0 = cy - view / 2, k = size / view;
    const jobs = [];
    for (let tx = Math.floor(x0 / T); tx <= Math.floor((x0 + view) / T); tx++) {
      for (let ty = Math.floor(y0 / T); ty <= Math.floor((y0 + view) / T); ty++) {
        jobs.push(new Promise(res => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          const timer = setTimeout(() => res(null), 6000);
          img.onload = () => { clearTimeout(timer); res({ img, tx, ty }); };
          img.onerror = () => { clearTimeout(timer); res(null); };
          img.src = `https://tile.openstreetmap.org/${z}/${tx}/${ty}.png`;
        }));
      }
    }
    const tiles = (await Promise.all(jobs)).filter(Boolean);
    if (!tiles.length) return null;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#EDEAE3'; ctx.fillRect(0, 0, size, size);
    tiles.forEach(t => ctx.drawImage(t.img, (t.tx * T - x0) * k, (t.ty * T - y0) * k, T * k + 1, T * k + 1));
    // pin merah
    const px = size / 2, py = size / 2, r = size * 0.06;
    ctx.fillStyle = '#E53935'; ctx.strokeStyle = '#8E1515'; ctx.lineWidth = Math.max(1, r * 0.18);
    ctx.beginPath(); ctx.arc(px, py - r * 1.7, r, Math.PI * 0.82, Math.PI * 2.18); ctx.lineTo(px, py); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8E1515'; ctx.beginPath(); ctx.arc(px, py - r * 1.7, r * 0.38, 0, Math.PI * 2); ctx.fill();
    // atribusi wajib
    const fs = Math.max(9, Math.round(size * 0.055));
    ctx.font = `600 ${fs}px sans-serif`; ctx.textBaseline = 'middle';
    const txt = '© OpenStreetMap', tw = ctx.measureText(txt).width;
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(size - tw - fs, size - fs * 1.6, tw + fs, fs * 1.6);
    ctx.fillStyle = '#333'; ctx.fillText(txt, size - tw - fs * 0.5, size - fs * 0.8);
    try { ctx.getImageData(0, 0, 1, 1); } catch (e) { return null; } // ubin tanpa izin CORS: lewati peta
    return c;
  }

  // Siapkan isi cap: baris teks + titik untuk peta.
  // lastLine: baris terakhir (mis. "STA 0+025 · 50%", "Sebelum", "Struk · TB Sumber Rejeki").
  async function buildStamp(project, pos, when, lastLine) {
    const at = pos || (project && hasCoord(project) ? { lat: Number(project.lat), lng: Number(project.lng) } : null);
    const addr = at ? await reverseGeocode(at.lat, at.lng) : null;
    let addrLines = addr ? [addr.road, addr.desa, addr.kecamatan, addr.kabupaten, addr.provinsi].filter(Boolean) : [];
    if (!addrLines.length && project && project.address) addrLines = String(project.address).split(',').map(s => s.trim()).filter(Boolean).slice(0, 5);
    const lines = [stampTime(when)];
    addrLines.forEach(l => { if (!lines.includes(l)) lines.push(l); });
    if (project && project.location_name && !lines.includes(project.location_name)) lines.push(project.location_name);
    if (lastLine) lines.push(lastLine);
    return { lines, at };
  }

  async function stampPhoto(file, stamp) {
    const max = D.mode === 'demo' ? 1024 : 1600;
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => rej(new Error('Foto tidak bisa dibaca. Coba format JPG atau PNG.'));
        i.src = url;
      });
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      // peta kecil di kiri bawah (±30% sisi pendek foto)
      const mapSize = Math.round(Math.min(w, h) * 0.3);
      const map = stamp.at ? await miniMap(stamp.at.lat, stamp.at.lng, mapSize) : null;
      if (map) ctx.drawImage(map, 0, h - mapSize);
      // teks putih rata kanan, bayangan gelap agar terbaca di latar terang
      const lines = stamp.lines;
      const fs = Math.max(14, Math.round(Math.min(w, h) / 27));
      const lh = Math.round(fs * 1.18), right = w - Math.round(fs * 0.4), bottom = h - Math.round(fs * 0.35);
      const maxW = w - (map ? mapSize : 0) - fs;
      ctx.font = `500 ${fs}px 'Plus Jakarta Sans', Roboto, Arial, sans-serif`;
      ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
      lines.forEach((l, i) => {
        const y = bottom - (lines.length - 1 - i) * lh;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = fs * 0.25; ctx.shadowOffsetX = 1; ctx.shadowOffsetY = 1;
        ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = Math.max(2, fs * 0.12);
        ctx.strokeText(l, right, y, maxW);
        ctx.restore();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(l, right, y, maxW);
      });
      return await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Gagal memproses foto')), 'image/jpeg', D.mode === 'demo' ? 0.7 : 0.82));
    } finally { URL.revokeObjectURL(url); }
  }

  // Baris terakhir cap: STA + tahap untuk dokumentasi, selain itu tahap/keterangan foto
  function stampLastLine(phase, caption, extra) {
    if (extra && extra.milestone != null) return `${extra.sta_m != null ? 'STA ' + fmtSta(extra.sta_m) + ' · ' : ''}${extra.milestone}%`;
    return `${PHASES[phase] || phase || ''}${caption ? ' · ' + caption : ''}`.slice(0, 60);
  }

  // Foto bercap per file. Waktu & titik GPS diambil sekali saat foto dipilih, dan hasil cap
  // disimpan, sehingga foto yang terlihat di pratinjau sama persis dengan yang tersimpan.
  const STAMP = new WeakMap();
  function stampMeta(f) {
    let m = STAMP.get(f);
    if (!m) {
      m = { when: new Date(f.lastModified && Date.now() - f.lastModified < 7 * 864e5 ? f.lastModified : Date.now()).toISOString() };
      STAMP.set(f, m);
    }
    return m;
  }
  function filePos(f) { const m = stampMeta(f); if (!m.posP) m.posP = quickPosition(); return m.posP; }
  async function stampedFile(f, project, lastLine, fixedPos) {
    const m = stampMeta(f);
    const pos = fixedPos !== undefined ? fixedPos : await filePos(f);
    // Kunci = semua isi yang tampil di cap (bukan id proyek), supaya pratinjau survei
    // sebelum proyek tersimpan tetap terpakai saat menyimpan.
    const xy = q => q && q.lat != null && q.lng != null ? `${Number(q.lat).toFixed(5)},${Number(q.lng).toFixed(5)}` : '';
    const key = [lastLine || '', xy(pos), project ? [xy(project), project.address || '', project.location_name || ''].join('~') : ''].join('|');
    if (!m.job || m.job.key !== key) {
      const job = { key };
      job.p = buildStamp(project, pos, m.when, lastLine).then(s => stampPhoto(f, s))
        .then(blob => ({ blob, pos, when: m.when, url: URL.createObjectURL(blob) }));
      job.p.catch(() => { if (m.job === job) m.job = null; });
      m.job = job;
    }
    return m.job.p;
  }

  async function uploadPhotos(project, files, phase, caption, onProgress, fixedPos, extra) {
    let i = 0;
    for (const f of files) {
      i += 1;
      if (onProgress) onProgress(i, files.length);
      const { blob, pos, when } = await stampedFile(f, project, stampLastLine(phase, caption, extra), fixedPos);
      const p = pos || (hasCoord(project) ? { lat: project.lat, lng: project.lng } : null);
      // Foto dokumentasi tanpa GPS tidak diberi titik proyek, supaya tanda "Tanpa titik GPS" tetap muncul
      const loc = extra && extra.milestone != null ? pos : p;
      await D.addPhoto(Object.assign({
        project_id: project.id, phase, caption: caption || null, lat: loc ? loc.lat : null, lng: loc ? loc.lng : null, taken_at: when,
        source: f.__src || 'kamera',
      }, extra ? { sta_m: extra.sta_m != null ? extra.sta_m : null, milestone: extra.milestone } : {}), blob);
    }
  }
  // Pilih foto dari kamera atau galeri. Setiap file ditandai asalnya (f.__src).
  // opts.stamp: () => ({ project, lastLine, pos? }) — bila ada, gambar kecil langsung menampilkan cap
  // (pratinjau sebelum simpan) dan bisa diketuk untuk dilihat besar. Panggil refresh() saat isi cap berubah.
  function photoPicker(root, opts) {
    const single = opts && opts.single;
    const stampCtx = opts && opts.stamp;
    const files = [];
    root.innerHTML = `
      <div class="pick-row">
        <label class="btn soft"><input type="file" accept="image/*" capture="environment" hidden data-cam>${icon('camera')}Kamera</label>
        <label class="btn outline"><input type="file" accept="image/*" ${single ? '' : 'multiple'} hidden data-gal>${icon('image')}Galeri</label>
      </div>
      ${stampCtx ? '<p class="t14 sec" data-stamp-hint hidden>Ketuk foto untuk memeriksa cap sebelum disimpan.</p>' : ''}
      <div class="thumbs ${single ? 'one' : ''} ${stampCtx ? 'stamped' : ''}" data-thumbs></div>`;
    const thumbs = $('[data-thumbs]', root);
    const hint = $('[data-stamp-hint]', root);
    const ready = new Map(); // file -> url foto bercap yang sedang tampil
    const openBig = f => {
      const url = ready.get(f);
      if (!url) { toast('Cap masih disiapkan'); return; }
      openSheet('Pratinjau foto', `<div class="lightbox"><img src="${esc(url)}" alt="Pratinjau foto bercap"></div>
        <p class="t14 sec">Foto ini yang akan tersimpan. Alamat atau STA salah? Ubah pilihan di formulir, cap ikut diperbarui.</p>`);
    };
    const gen = new Map(); // file -> nomor permintaan cap terakhir (abaikan hasil lama)
    const renderStamp = f => {
      const c = stampCtx && stampCtx();
      if (!c) return;
      const g = (gen.get(f) || 0) + 1; gen.set(f, g);
      stampedFile(f, c.project, c.lastLine, c.pos).then(r => {
        if (gen.get(f) !== g) return;
        const box = thumbs.querySelector(`[data-key="${files.indexOf(f)}"]`);
        if (!box || files.indexOf(f) < 0) return;
        ready.set(f, r.url);
        const img = $('img', box); img.src = r.url; img.alt = `Foto ${files.indexOf(f) + 1} dengan cap`;
        box.classList.remove('busy');
      }).catch(() => {
        if (gen.get(f) !== g) return;
        const box = thumbs.querySelector(`[data-key="${files.indexOf(f)}"]`);
        if (box) { box.classList.remove('busy'); const w = $('[data-wait]', box); if (w) w.textContent = 'Cap dibuat saat disimpan'; }
      });
    };
    const draw = () => {
      thumbs.innerHTML = files.map((f, i) => `<div class="thumb ${stampCtx && !ready.has(f) ? 'busy' : ''}" data-key="${i}">
        ${stampCtx ? `<button type="button" class="thumb-open" data-open="${i}" aria-label="Lihat besar foto ${i + 1}"><img alt="Foto ${i + 1}" data-i="${i}"></button><span class="thumb-wait" data-wait>Menyiapkan cap…</span>` : `<img alt="Foto ${i + 1}" data-i="${i}">`}
        ${f.__src === 'galeri' ? '<span class="thumb-tag">Galeri</span>' : ''}
        <button type="button" class="thumb-x" data-rm="${i}" aria-label="Buang foto ${i + 1}">${icon('x', 16)}</button></div>`).join('');
      $$('img', thumbs).forEach(img => {
        const f = files[+img.dataset.i];
        if (ready.has(f)) { img.src = ready.get(f); return; }
        const u = URL.createObjectURL(f); img.src = u; img.onload = () => URL.revokeObjectURL(u);
      });
      $$('[data-rm]', thumbs).forEach(b => b.addEventListener('click', () => { const f = files[+b.dataset.rm]; files.splice(+b.dataset.rm, 1); ready.delete(f); draw(); }));
      $$('[data-open]', thumbs).forEach(b => b.addEventListener('click', () => openBig(files[+b.dataset.open])));
      if (hint) hint.hidden = !files.length;
      if (stampCtx) files.forEach(renderStamp);
    };
    $$('input[type=file]', root).forEach(inp => inp.addEventListener('change', () => {
      const src = inp.hasAttribute('data-cam') ? 'kamera' : 'galeri';
      if (single) files.length = 0;
      Array.from(inp.files || []).forEach(f => {
        try { f.__src = src; } catch (e) { /* abaikan */ }
        if (stampCtx) filePos(f); // titik GPS diambil saat foto masuk, bukan saat disimpan
        files.push(f);
      });
      if (single && files.length > 1) files.length = 1;
      inp.value = '';
      draw();
    }));
    // Isi cap berubah (STA, tahap, toko, …): tandai ulang lalu buat cap baru
    let tm = null;
    const refresh = () => {
      if (!stampCtx || !files.length) return;
      clearTimeout(tm);
      tm = setTimeout(() => {
        ready.clear();
        $$('.thumb', thumbs).forEach(b => b.classList.add('busy'));
        files.forEach(renderStamp);
      }, 350);
    };
    return { files, refresh };
  }

  // ------------------------------------------------------------ shell
  function navItems() {
    const items = [
      { href: '#/', label: 'Beranda', ic: 'home', match: p => p === '/' },
      { href: '#/proyek', label: 'Proyek', ic: 'list', match: p => p.startsWith('/proyek') },
    ];
    if (can.addField()) items.push({ href: '#/catat', label: 'Catat', ic: 'pen', match: p => p.startsWith('/catat') });
    items.push({ href: '#/akun', label: 'Akun', ic: 'user', match: p => ['/akun', '/tim', '/sinkron'].includes(p) });
    return items;
  }
  function renderShell() {
    const items = navItems();
    const links = items.map(i => `<a href="${i.href}" data-nav="${i.href}"><span class="nav-ic">${icon(i.ic)}</span>${i.label}</a>`).join('');
    $('#app').innerHTML = `
      <div class="syncbar" data-syncbar hidden></div>
      <main id="view" class="main"></main>
      <nav class="bnav" aria-label="Menu utama" style="grid-template-columns:repeat(${items.length},minmax(0,1fr))">${links}</nav>`;
    updateSync();
  }
  function highlightNav(path) {
    const items = navItems();
    $$('[data-nav]').forEach(a => {
      const it = items.find(i => i.href === a.dataset.nav);
      const on = !!(it && it.match(path));
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  async function syncStatus() {
    let q = [];
    try { q = await D.queue(); } catch (e) { /* abaikan */ }
    const failed = q.filter(x => x.failed).length;
    return { failed, pending: q.length - failed };
  }
  async function updateSync() {
    const bar = $('[data-syncbar]');
    if (!bar) return;
    const { failed, pending } = await syncStatus();
    let html = '', cls = '';
    if (failed) { cls = 'bad'; html = `${icon('alert', 20)}<span>${failed} data gagal terkirim</span>`; }
    else if (pending) { cls = 'wait'; html = `${icon(D.online ? 'refresh' : 'cloudOff', 20)}<span>${pending} data belum terkirim${D.online ? ', sedang dikirim' : '. Terkirim otomatis saat ada sinyal'}</span>`; }
    else if (!D.online) { cls = 'wait'; html = `${icon('cloudOff', 20)}<span>Tanpa sinyal. Data baru tetap bisa dicatat.</span>`; }
    bar.hidden = !html;
    bar.className = 'syncbar ' + cls;
    bar.innerHTML = html ? `<a href="#/sinkron">${html}${icon('next', 18)}</a>` : '';
  }

  // ------------------------------------------------------------ router
  function parseHash() {
    const raw = location.hash.replace(/^#/, '') || '/';
    const [path, qs] = raw.split('?');
    return { path: path || '/', params: new URLSearchParams(qs || '') };
  }
  async function route() {
    routeToken += 1;
    if (!state.user) { renderLogin(); return; }
    const { path, params } = parseHash();
    highlightNav(path);
    closeSheet();
    window.scrollTo(0, 0);
    try {
      let m;
      if (path === '/' || path === '/login') return await viewHome();
      if (path === '/proyek') return await viewProjects(params);
      if ((m = path.match(/^\/proyek\/([\w-]+)$/))) return await viewDetail(m[1]);
      if ((m = path.match(/^\/proyek\/([\w-]+)\/foto$/))) return await viewPhotos(m[1]);
      if ((m = path.match(/^\/proyek\/([\w-]+)\/laporan$/))) return await viewReports(m[1]);
      if ((m = path.match(/^\/proyek\/([\w-]+)\/ubah$/))) return await viewEdit(m[1]);
      if ((m = path.match(/^\/proyek\/([\w-]+)\/dokumentasi$/))) return await viewDocs(m[1]);
      if ((m = path.match(/^\/proyek\/([\w-]+)\/material$/))) return await viewMaterials(m[1]);
      if (path === '/catat/material') return await viewPick('material');
      if ((m = path.match(/^\/catat\/material\/([\w-]+)$/))) { location.replace('#/proyek/' + m[1] + '/material'); return; }
      if (path === '/catat') return viewCatat();
      if (path === '/catat/survei') return viewSurvey();
      if (path === '/catat/dokumentasi') return await viewPick('dokumentasi');
      if ((m = path.match(/^\/catat\/dokumentasi\/([\w-]+)$/))) return await viewDocEntry(m[1], params);
      if (path === '/catat/pembelian') return await viewPurchase(params);
      if ((m = path.match(/^\/catat\/(laporan|foto|komplain)$/))) return await viewPick(m[1]);
      if ((m = path.match(/^\/catat\/(laporan|foto|komplain)\/([\w-]+)$/))) return await viewEntry(m[1], m[2]);
      if (path === '/akun') return await viewAccount();
      if (path === '/tim') return await viewTeam();
      if (path === '/sinkron') return await viewSync();
      setView(emptyState('alert', 'Halaman tidak ditemukan', '', '<a class="btn primary" href="#/">Ke beranda</a>'));
    } catch (e) {
      console.error(e);
      setView(`<div class="wrap narrow"><div class="note bad">${icon('alert')}<div><p class="b">Gagal memuat</p><p>${esc(errMsg(e))}</p></div></div><button class="btn outline block" onclick="location.reload()">Muat ulang</button></div>`);
    }
  }

  // ------------------------------------------------------------ masuk
  function renderLogin() {
    cleanupMaps();
    const demo = D.mode === 'demo';
    const roleText = { admin: 'Survei, ubah proyek, keuangan, tim', mandor: 'Foto dan laporan harian, tanpa keuangan', viewer: 'Lihat semua termasuk keuangan' };
    $('#app').innerHTML = `
      <div class="login">
        <img class="login-logo" src="assets/logo-efata.png" alt="CV Efata Jaya Truss">
        <h1 class="t24 b">Operasional proyek</h1>
        <p class="sec">Survei lokasi, foto, laporan lapangan, dan keuangan proyek Efata Group.</p>
        ${demo ? `
          <div class="note demo">${icon('info')}<p>Mode demo. Data hanya tersimpan di browser ini.</p></div>
          <p class="t14 s sec">Masuk sebagai</p>
          <div class="stack">${D.remote.profilesList.map(p => `
            <button class="tile" data-demo="${p.id}"><span class="tile-ic">${icon(p.role === 'admin' ? 'user' : p.role === 'mandor' ? 'pen' : 'users')}</span>
              <span class="grow"><span class="t16 b">${esc(ROLES[p.role])}</span><span class="t14 sec">${roleText[p.role]}</span></span>${icon('next', 20)}</button>`).join('')}
          </div>` : `
          <form class="stack" data-login>
            <div class="field"><label for="em">Email</label><input id="em" type="email" autocomplete="username" required placeholder="nama@efatagroup.id"></div>
            <div class="field"><label for="pw">Kata sandi</label><input id="pw" type="password" autocomplete="current-password" required></div>
            <p class="err" data-err></p>
            <button class="btn primary block" type="submit">Masuk</button>
          </form>`}
      </div>`;
    $$('[data-demo]').forEach(b => b.addEventListener('click', async () => {
      state.user = await D.signInDemo(b.dataset.demo);
      await afterLogin();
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
  async function afterLogin() {
    if (!state.user) return renderLogin();
    if (!state.user.role) {
      $('#app').innerHTML = `<div class="login"><h1 class="t24 b">Akun belum punya peran</h1><p class="sec">Minta admin mengatur peran akun ini di menu Akun → Tim.</p><button class="btn outline block" id="lo">Keluar</button></div>`;
      $('#lo').onclick = async () => { await D.signOut(); state.user = null; renderLogin(); };
      return;
    }
    await loadProfiles();
    renderShell();
    if (!location.hash || location.hash === '#/login') location.hash = '#/'; else route();
  }

  // ------------------------------------------------------------ keuangan (indeks)
  function financeIndex(fin) {
    const idx = {};
    const get = id => (idx[id] = idx[id] || { contract: 0, paid: 0, spent: 0 });
    if (!fin) return idx;
    fin.finance.forEach(f => { get(f.project_id).contract = Number(f.contract_value) || 0; });
    fin.payments.forEach(p => { get(p.project_id).paid += Number(p.amount) || 0; });
    fin.expenses.forEach(x => { get(x.project_id).spent += Number(x.amount) || 0; });
    return idx;
  }

  // ------------------------------------------------------------ kartu proyek
  function progressBar(p) {
    return `<div class="bar" role="img" aria-label="Progres ${p.progress || 0} persen"><i style="width:${Math.max(0, Math.min(100, p.progress || 0))}%"></i></div>`;
  }
  function projectCard(p, withNote) {
    const c = kondisi(p);
    const showProg = DEAL.includes(p.status);
    const tgt = p.target_date ? (p.status === 'berjalan' ? `target ${fmtShort(p.target_date)}` : '') : '';
    return `<a class="card pcard" href="#/proyek/${esc(p.id)}">
      <div class="card-top">
        <div class="grow"><span class="t18 b">${esc(p.name)}</span><span class="t14 sec">${esc([STAGES[p.status], p.work_type].filter(Boolean).join(' · '))}</span></div>
        ${pill(c)}
      </div>
      ${withNote && c.why ? `<p class="t16" style="color:${SHAPES[c.key].fg}">${esc(c.why)}</p>` : ''}
      ${showProg ? `<div class="prog">${progressBar(p)}<span class="t14 sec">${p.progress || 0}%${tgt ? ' · ' + tgt : ''}</span></div>` : ''}
      ${!showProg ? `<span class="t14 sec">${esc([p.client_name, p.address].filter(Boolean).join(' · ') || 'Data klien belum diisi')}</span>` : ''}
      ${p._pending ? '<span class="t14 wait-txt">Belum terkirim</span>' : ''}
    </a>`;
  }

  // ------------------------------------------------------------ BERANDA
  async function viewHome() {
    const alive = guard();
    setView(loading());
    const [{ list, fresh }, fin, rec] = await Promise.all([
      loadProjects(), Promise.resolve(null), D.recentReports(3), loadProfiles(),
    ]);
    if (!alive()) return;
    const active = list.filter(isActive);
    const cond = active.map(p => ({ p, c: kondisi(p) }));
    const bad = cond.filter(x => x.c.key === 'bad');
    const warn = cond.filter(x => x.c.key === 'warn');
    const ok = cond.filter(x => x.c.key === 'ok');
    const urgent = active.filter(p => kondisi(p).key !== 'ok').sort(byUrgency);
    const running = active.filter(p => p.status === 'berjalan').length;
    const projById = Object.fromEntries(list.map(p => [p.id, p]));
    const hour = new Date().getHours();
    const greet = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';
    const first = (state.user.full_name || '').split(' ')[0] || 'Tim';

    // kartu utama: angka + daftar singkat (nama proyek dan label pendek, tanpa kalimat)
    const byRank = (a, b) => a.c.rank - b.c.rank;
    let hero;
    if (bad.length) {
      hero = {
        label: 'Perlu ditangani hari ini', big: String(bad.length), unit: 'proyek bermasalah', c: { key: 'bad', word: 'Bermasalah' },
        rows: bad.slice().sort(byRank).slice(0, 3),
        href: '#/proyek?f=masalah', btn: bad.length > 3 ? `Lihat ${bad.length} proyek bermasalah` : 'Lihat yang bermasalah',
      };
    } else if (warn.length) {
      hero = {
        label: 'Perlu diperhatikan', big: String(warn.length), unit: 'proyek', c: { key: 'warn', word: 'Perhatian' },
        rows: warn.slice().sort(byRank).slice(0, 3),
        href: '#/proyek?f=masalah', btn: 'Lihat proyeknya',
      };
    } else {
      hero = {
        label: 'Hari ini', big: String(running), unit: 'proyek berjalan', c: { key: 'ok', word: 'Semua lancar' }, rows: [],
        href: can.addField() ? '#/catat' : '#/proyek', btn: can.addField() ? 'Catat hari ini' : 'Lihat proyek',
      };
    }
    // "Perlu perhatian" hanya berisi proyek yang belum tampil di kartu utama
    const inHero = new Set(hero.rows.map(x => x.p.id));
    const rest = urgent.filter(p => !inHero.has(p.id));
    const shortPill = c => pill({ key: c.key, word: c.short || c.word });
    const cols = [['bad', bad.length], ['warn', warn.length], ['ok', ok.length]].filter(x => x[1] > 0);

    setView(`<div class="wrap">
      ${D.mode === 'demo' ? `<div class="note demo">${icon('info')}<p>Mode demo. Data contoh, hanya tersimpan di browser ini.</p></div>` : ''}
      <a class="hello" href="#/akun">
        <span class="avatar">${initial(state.user.full_name || state.user.email)}</span>
        <span class="grow"><span class="t18 b">${greet}, ${esc(first)}</span><span class="t14 s link-txt">Akun dan pengaturan ${icon('next', 16)}</span></span>
      </a>
      ${fresh ? '' : `<div class="note demo">${icon('cloudOff')}<p>Menampilkan data terakhir yang tersimpan di HP ini.</p></div>`}
          <section class="hero">
            <div class="card-top"><span class="t14 s hero-sub">${esc(hero.label)}</span>${pill(hero.c)}</div>
            <div class="hero-num"><span class="t40 b">${esc(hero.big)}</span><span class="t16">${esc(hero.unit)}</span></div>
            ${hero.rows.length ? `<div class="hero-list">${hero.rows.map(x => `
              <a class="hero-row" href="#/proyek/${esc(x.p.id)}"><span class="grow"><span class="t16 b clamp2">${esc(x.p.name)}</span></span>${shortPill(x.c)}</a>`).join('')}
            </div>` : ''}
            <a class="btn light block" href="${hero.href}">${esc(hero.btn)}${icon('arrow', 20)}</a>
          </section>
          <a class="summary" href="#/proyek">
            <div class="row-between"><h2 class="t18 b">${active.length} proyek aktif</h2><span class="t14 sec">${running} berjalan</span></div>
            ${cols.length ? `<div class="sumbar" style="grid-template-columns:${cols.map(c => c[1] + 'fr').join(' ')}">${cols.map(c => `<span style="background:${SHAPES[c[0]].fill}"></span>`).join('')}</div>` : ''}
            <div class="legend">
              <span style="color:${SHAPES.bad.fg}">${shapeSvg('bad')}${bad.length} Bermasalah</span>
              <span style="color:${SHAPES.warn.fg}">${shapeSvg('warn')}${warn.length} Perhatian</span>
              <span style="color:${SHAPES.ok.fg}">${shapeSvg('ok')}${ok.length} Lancar</span>
            </div>
          </a>
          ${rest.length ? `<section class="card list">
            <h2 class="t18 b list-title">Perlu perhatian</h2>
            ${rest.slice(0, 4).map(p => { const c = kondisi(p); return `<a class="row" href="#/proyek/${esc(p.id)}">
              <span class="grow"><span class="t16 b clamp2">${esc(p.name)}</span><span class="t14 sec clamp1">${esc([STAGES[p.status], DEAL.includes(p.status) ? (p.progress || 0) + '%' : ''].filter(Boolean).join(' · '))}</span></span>
              ${shortPill(c)}</a>`; }).join('')}
          </section>` : ''}
          <a class="btn outline block between" href="#/proyek"><span class="t16 b grow">Lihat semua ${list.length} proyek</span>${icon('arrow', 20)}</a>
          ${homeMaterials(list)}
          <section class="card list">
            <h2 class="t18 b list-title">Laporan terbaru</h2>
            ${rec.list.length ? rec.list.map(r => {
              const p = projById[r.project_id];
              return `<a class="row" href="#/proyek/${esc(r.project_id)}/laporan">
                <span class="grow"><span class="t16 b clamp1">${esc(p ? p.name : 'Proyek')}</span>
                <span class="t14 ${r.kind === 'komplain' ? 'bad-txt' : 'sec'} clamp1">${r.kind === 'komplain' ? 'Komplain: ' : ''}${esc(r.work_done || '')}</span></span>
                <span class="t14 sec nowrap">${esc(relDay(r.report_date))}</span></a>`;
            }).join('') : `<p class="t14 sec pad-row">Belum ada laporan dari lapangan.</p>`}
          </section>
    </div>`);
  }

  // ------------------------------------------------------------ PROYEK (daftar / peta)
  const FILTERS = [
    ['aktif', 'Aktif', p => isActive(p)],
    ['masalah', 'Perlu perhatian', p => isActive(p) && kondisi(p).key !== 'ok'],
    ['selesai', 'Selesai', p => p.status === 'selesai'],
    ['semua', 'Semua', () => true],
  ];
  async function viewProjects(params) {
    const alive = guard();
    if (params.get('f')) state.listFilter = params.get('f');
    if (params.get('v')) state.listView = params.get('v');
    setView(loading());
    const [{ list, fresh }, fin] = await Promise.all([loadProjects(), can.seeFinance() ? D.finance() : Promise.resolve(null)]);
    if (!alive()) return;
    const isMap = state.listView === 'peta';
    setView(`<div class="wrap">
      <div class="row-between head">
        <h1 class="t24 b">Proyek</h1>
        ${can.survey() ? `<a class="btn soft sm" href="#/catat/survei">${icon('plus', 20)}Survei baru</a>` : ''}
      </div>
      ${fresh ? '' : `<div class="note demo">${icon('cloudOff')}<p>Menampilkan data terakhir yang tersimpan di HP ini.</p></div>`}
      <div class="seg" role="tablist" aria-label="Tampilan">
        <button role="tab" aria-selected="${!isMap}" data-v="daftar">${icon('list', 20)}Daftar</button>
        <button role="tab" aria-selected="${isMap}" data-v="peta">${icon('map', 20)}Peta</button>
      </div>
      <label class="search">${icon('search')}<span class="sr-only">Cari proyek</span><input type="search" placeholder="Cari nama, klien, alamat" value="${esc(state.listQuery)}" data-q></label>
      <div class="chips" role="group" aria-label="Saring">${FILTERS.map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${state.listFilter === k}">${icon('check', 18)}${l}</button>`).join('')}</div>
      <div class="chips" role="group" aria-label="Jenis pekerjaan" data-cats></div>
      <div data-out></div>
      ${can.seeFinance() ? `<button class="btn ghost block" data-csv>${icon('download', 20)}Unduh daftar untuk Excel</button>` : ''}
    </div>`);

    const out = $('[data-out]');
    const draw = () => {
      cleanupMaps();
      const f = FILTERS.find(x => x[0] === state.listFilter) || FILTERS[0];
      const q = state.listQuery.toLowerCase();
      const base = list.filter(f[2]).filter(p => !q || [p.name, p.client_name, p.address, p.code, p.work_type].some(v => String(v || '').toLowerCase().includes(q)));
      const { n, cats } = categoryCounts(list, base);
      if (state.listCat && !cats.some(c => c[0] === state.listCat)) state.listCat = '';
      const catBtn = (k, l, c) => `<button class="chip" data-cat="${k}" aria-pressed="${state.listCat === k}">${icon('check', 18)}${esc(l)} <span class="cnt">${c}</span></button>`;
      $('[data-cats]').innerHTML = cats.length > 1 ? catBtn('', 'Semua jenis', base.length) + cats.map(([k, l]) => catBtn(k, l, n[k] || 0)).join('') : '';
      const rows = base.filter(p => !state.listCat || categoryOf(p) === state.listCat).sort(byUrgency);
      if (state.listView === 'peta') {
        const noLoc = rows.filter(p => !hasCoord(p)).length;
        out.innerHTML = `<div class="card map-card"><div id="bigMap" class="map map-lg"></div></div>
          <div class="legend wide">
            <span style="color:${SHAPES.bad.fg}">${shapeSvg('bad')}Bermasalah</span><span style="color:${SHAPES.warn.fg}">${shapeSvg('warn')}Perhatian</span><span style="color:${SHAPES.ok.fg}">${shapeSvg('ok')}Lancar / selesai</span>
          </div>
          ${noLoc ? `<p class="t14 sec">${noLoc} proyek belum punya titik lokasi, jadi tidak tampil di peta.</p>` : ''}`;
        plotProjects(makeMap($('#bigMap')), rows);
        return;
      }
      out.innerHTML = rows.length ? `<div class="grid">${rows.map(p => projectCard(p, false)).join('')}</div>`
        : emptyState('list', q ? 'Tidak ada yang cocok' : 'Belum ada proyek di sini', q ? 'Coba kata lain.' : '', can.survey() && !q ? `<a class="btn primary" href="#/catat/survei">Catat survei pertama</a>` : '');
    };
    draw();
    $('[data-q]').addEventListener('input', e => { state.listQuery = e.target.value; draw(); });
    $('[data-cats]').addEventListener('click', e => {
      const b = e.target.closest('[data-cat]');
      if (!b) return;
      state.listCat = b.dataset.cat;
      draw();
    });
    $$('[data-f]').forEach(b => b.addEventListener('click', () => {
      state.listFilter = b.dataset.f;
      $$('[data-f]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      history.replaceState(null, '', '#/proyek');
      draw();
    }));
    $$('[data-v]').forEach(b => b.addEventListener('click', () => {
      state.listView = b.dataset.v;
      $$('[data-v]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
      draw();
    }));
    const csv = $('[data-csv]');
    if (csv) csv.addEventListener('click', () => exportCsv(list, fin));
  }

  function exportCsv(list, fin) {
    const fx = financeIndex(fin);
    const head = ['Kode', 'Nama proyek', 'Perusahaan', 'Jenis pekerjaan', 'Klien', 'No. HP', 'Alamat', 'Latitude', 'Longitude', 'Link lokasi',
      'Panjang (m)', 'Lebar (m)', 'Luas (m2)', 'Tahap', 'Kondisi', 'Progres (%)', 'Mulai', 'Target selesai', 'Catatan'];
    if (fin) head.push('Anggaran total proyek');
    const cell = v => { const s = v == null ? '' : String(v); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = list.map(p => {
      const r = [p.code, p.name, p.company, p.work_type, p.client_name, p.client_phone, p.address, p.lat, p.lng,
        hasCoord(p) ? gmaps(p.lat, p.lng) : '', p.length_m, p.width_m, p.area_m2, STAGES[p.status], kondisi(p).word, p.progress,
        p.start_date, p.target_date, p.notes];
      if (fin) { const f = fx[p.id] || { contract: 0 }; r.push(f.contract); }
      return r.map(cell).join(';');
    });
    const blob = new Blob(['﻿' + [head.join(';'), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `proyek-efata-${today()}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ------------------------------------------------------------ DETAIL PROYEK
  async function viewDetail(id) {
    const alive = guard();
    setView(loading());
    const [{ project: p, fresh }, ph, rp, fin, mats] = await Promise.all([
      D.project(id), D.photos(id), D.reports(id), can.seeFinance() ? D.finance() : Promise.resolve(null), D.materials(), loadProfiles(),
    ]);
    if (!alive()) return;
    if (!p) { setView(`<div class="wrap narrow">${emptyState('list', 'Proyek tidak ditemukan', 'Mungkin sudah dihapus atau belum terkirim.', '<a class="btn primary" href="#/proyek">Ke daftar proyek</a>')}</div>`); return; }
    const doc = docStatus(p, ph.list);
    state.docIdx[p.id] = doc;
    const mat = materialStatus(p, mats.list);
    state.matIdx[p.id] = mat;
    const c = kondisi(p);
    // Kartu material: barang paling mendesak
    const matNext = mat.alerts.filter(x => x.m.status !== 'tiba').sort((a, b) => b.a.level - a.a.level)[0];
    const matHtml = (mat.list.length || can.editProject()) && p.status !== 'batal' ? `<a class="card" href="#/proyek/${esc(p.id)}/material">
        <div class="card-top"><div class="grow"><h2 class="t18 b">Material</h2>
          <span class="t14 sec">${mat.list.length ? `${mat.list.length} barang · ${mat.arrived} sudah tiba` : 'Belum ada kebutuhan material'}</span></div>
          ${mat.late ? pill({ key: 'bad', word: `${mat.late} terlambat` }) : mat.soon ? pill({ key: 'warn', word: `${mat.soon} siapkan` }) : mat.list.length ? pill(mat.arrived === mat.list.length ? { key: 'ok', word: 'Semua tiba' } : { key: 'off', word: 'Sesuai jadwal' }) : ''}</div>
        ${matNext && matNext.a.level > 0 ? `<p class="t16" style="color:${SHAPES[matNext.a.key].fg}">${esc(matNext.m.name)} ${num(matNext.m.qty)} ${esc(matNext.m.unit || '')}: ${esc(matNext.a.why)}</p>` : ''}
        <span class="t16 b link-txt">${mat.list.length ? 'Buka daftar material' : 'Isi kebutuhan material'} ${icon('next', 18)}</span>
      </a>` : '';
    const photos = ph.list, reports = rp.list;
    const lastReport = reports.find(r => r.kind === 'harian') || reports[0];
    const prog = p.progress || 0;
    let progSub = '';
    if (p.status === 'berjalan' && p.target_date) {
      const left = dayDiff(p.target_date, today());
      progSub = left >= 0 ? `Target ${fmtDate(p.target_date)} · sisa ${left} hari` : `Target ${fmtDate(p.target_date)} · lewat ${-left} hari`;
    } else if (p.target_date) progSub = `Target ${fmtDate(p.target_date)}`;

    // tombol utama sesuai keadaan
    let primary = '', secondary = '';
    if (can.addField() && ['berjalan', 'komplain'].includes(p.status)) {
      primary = `<a class="btn primary block" href="#/catat/laporan/${esc(p.id)}">${icon('report')}Catat laporan hari ini</a>`;
      secondary = `<a class="btn outline block" href="#/catat/foto/${esc(p.id)}">${icon('camera')}Tambah foto</a>`;
    } else if (can.editProject() && p.status !== 'batal') {
      const nextStage = { survei: 'penawaran', penawaran: 'berjalan', selesai: null }[p.status];
      primary = nextStage ? `<button class="btn primary block" data-stage-next="${nextStage}">Lanjut ke tahap ${STAGES[nextStage]}${icon('arrow', 20)}</button>` : '';
      secondary = `<a class="btn outline block" href="#/catat/foto/${esc(p.id)}">${icon('camera')}Tambah foto</a>`;
    } else if (can.addField()) {
      secondary = `<a class="btn outline block" href="#/catat/foto/${esc(p.id)}">${icon('camera')}Tambah foto</a>`;
    }
    // Mandor tidak punya kartu anggaran, jadi tombol pembelian berdiri sendiri
    if (!fin && can.addPurchase() && p.status !== 'batal') {
      secondary += `<a class="btn outline block" href="#/catat/pembelian?p=${esc(p.id)}">${icon('money', 20)}Catat pembelian</a>`;
    }

    // Aplikasi HP hanya menampilkan anggaran total proyek.
    // Rincian tagihan dan keuangan ada di dashboard laptop.
    let finHtml = '';
    if (fin) {
      const f = fin.finance.find(x => x.project_id === p.id);
      const budget = f ? Number(f.contract_value) || 0 : 0;
      finHtml = `<section class="card">
        <div class="row-between"><span class="t14 s sec">Anggaran total proyek (nilai kontrak)</span>${can.editProject() ? `<a class="t14 b link-txt" href="#/proyek/${esc(p.id)}/ubah">${budget ? 'Ubah' : 'Isi'}</a>` : ''}</div>
        <span class="t24 b">${budget ? esc(rupiah(budget)) : '<span class="sec">Belum diisi</span>'}</span>
        ${can.addPurchase() ? `<a class="btn soft block" href="#/catat/pembelian?p=${esc(p.id)}">${icon('money', 20)}Catat pembelian</a>` : ''}
        <span class="t14 sec">Rincian tagihan dan keuangan ada di dashboard laptop.</span>
      </section>`;
    }

    setView(`<div class="wrap narrow">
      <div class="row-between">${backLink('#/proyek', 'Proyek')}<button class="icon-btn lg" data-more aria-label="Pilihan lain">${icon('more', 24)}</button></div>
      ${fresh ? '' : `<div class="note demo">${icon('cloudOff')}<p>Menampilkan data terakhir yang tersimpan di HP ini.</p></div>`}
      <header class="detail-head">
        <div class="card-top">
          <div class="grow"><span class="t14 sec">${esc(p.code || 'Belum terkirim')} · ${STAGES[p.status]}</span><h1 class="t24 b">${esc(p.name)}</h1></div>
          ${pill(c)}
        </div>
        ${c.why ? `<p class="t16" style="color:${SHAPES[c.key].fg}">${esc(c.why)}</p>` : ''}
      </header>
      ${DEAL.includes(p.status) ? `<section class="card">
        <div class="row-between"><span class="t14 s sec">Progres</span><span class="t24 b">${prog}%</span></div>
        ${progressBar(p)}
        ${progSub ? `<span class="t14 sec">${esc(progSub)}</span>` : ''}
      </section>` : ''}
      ${primary || secondary ? `<div class="stack">${primary}${secondary}</div>` : ''}
      ${matHtml}
      ${finHtml}
      ${doc.total ? `<a class="card" href="#/proyek/${esc(p.id)}/dokumentasi">
        <div class="card-top"><div class="grow"><h2 class="t18 b">Dokumentasi foto</h2>
          <span class="t14 sec">${doc.pts[0] != null ? `${doc.pts.length} titik STA · ${fmtSta(doc.pts[0])} s.d. ${fmtSta(doc.pts[doc.pts.length - 1])}` : 'Seluruh proyek'} · tahap ${doc.ms.join(' / ')}%</span></div>
          ${pill(doc.missing ? { key: 'bad', word: `${doc.missing} kurang` } : { key: 'ok', word: doc.have === doc.total ? 'Lengkap' : 'Sesuai jadwal' })}</div>
        <div class="prog">${progressBar({ progress: doc.pct })}<span class="t14 sec">${doc.have} dari ${doc.total} foto wajib sudah ada</span></div>
        ${doc.flagged ? `<span class="t14 wait-txt">${shapeSvg('warn')} ${doc.flagged} foto perlu dicek</span>` : ''}
        <span class="t16 b link-txt">Buka tabel dokumentasi ${icon('next', 18)}</span>
      </a>` : ''}
      <section class="card">
        <div class="row-between"><h2 class="t18 b">Foto</h2>${photos.length ? `<a class="t14 b link-txt" href="#/proyek/${esc(p.id)}/foto">Lihat semua ${photos.length}</a>` : ''}</div>
        ${photos.length ? `<div class="strip">${photos.slice(0, 3).map(x => `<a href="#/proyek/${esc(p.id)}/foto" class="strip-ph">${x.url ? `<img src="${esc(x.thumb || x.url)}" alt="${esc(PHASES[x.phase] || 'Foto')} ${esc(fmtShort(x.taken_at))}" loading="lazy">` : ''}<span>${esc(PHASES[x.phase] || '')}</span></a>`).join('')}</div>`
        : `<p class="t14 sec">Belum ada foto.</p>`}
      </section>
      <section class="card">
        <div class="row-between"><h2 class="t18 b">Laporan terakhir</h2>${reports.length ? `<a class="t14 b link-txt" href="#/proyek/${esc(p.id)}/laporan">Semua ${reports.length}</a>` : ''}</div>
        ${lastReport ? `<span class="t14 sec">${esc(relDay(lastReport.report_date))}${nameOf(lastReport.created_by) ? ' · ' + esc(nameOf(lastReport.created_by)) : ''}${lastReport.kind === 'harian' && lastReport.workers != null ? ` · ${lastReport.workers} pekerja` : ''}</span>
          <p class="t16">${lastReport.kind === 'komplain' ? '<b class="bad-txt">Komplain:</b> ' : ''}${esc(lastReport.work_done || '')}</p>
          ${lastReport.issues ? `<div class="note warn">${icon('alert', 20)}<p>${esc(lastReport.issues)}</p></div>` : ''}`
        : `<p class="t14 sec">Belum ada laporan.</p>`}
      </section>
      <details class="card fold">
        <summary><span class="grow"><span class="t18 b">Klien dan lokasi</span><span class="t14 sec">${esc([p.client_name, p.address].filter(Boolean).join(' · ') || 'Belum diisi')}</span></span>${icon('down', 22)}</summary>
        <div class="fold-body">
          ${hasCoord(p) ? `<div id="detMap" class="map map-md"></div>` : `<div class="note warn">${icon('pin', 20)}<p>Titik lokasi belum dicatat.${can.editProject() ? ` <a class="b link-txt" href="#/proyek/${esc(p.id)}/ubah">Isi sekarang</a>` : ''}</p></div>`}
          <div class="kv"><span class="sec">Klien</span><b>${esc(p.client_name || '–')}</b></div>
          ${p.client_phone ? `<div class="kv"><span class="sec">No. HP</span><span class="kv-actions"><a class="btn soft sm" href="${telHref(p.client_phone)}">${icon('phone', 18)}Telepon</a><a class="btn soft sm" href="${waHref(p.client_phone)}" target="_blank" rel="noopener">${icon('chat', 18)}WA</a></span></div>` : ''}
          <div class="kv"><span class="sec">Alamat</span><b class="right">${esc(p.address || '–')}</b></div>
          <div class="kv"><span class="sec">Nama lokasi</span><b class="right">${esc(p.location_name || '–')}</b></div>
          <div class="kv"><span class="sec">Pekerjaan</span><b class="right">${esc(p.work_type || '–')}</b></div>
          <div class="kv"><span class="sec">Perusahaan</span><b class="right">${esc(p.company || '–')}</b></div>
          <div class="kv"><span class="sec">Ukuran</span><b class="right">${p.area_m2 != null ? `${p.length_m != null && p.width_m != null ? `${num(p.length_m)} × ${num(p.width_m)} m = ` : ''}${num(p.area_m2)} m²` : '–'}</b></div>
          ${hasCoord(p) ? `<div class="kv"><span class="sec">Titik</span><span class="kv-actions"><span class="mono t14">${coordStr(p.lat, p.lng)}</span><button class="icon-btn" data-copy aria-label="Salin koordinat">${icon('copy', 20)}</button></span></div>` : ''}
          ${p.start_date ? `<div class="kv"><span class="sec">Mulai</span><b>${fmtDate(p.start_date)}</b></div>` : ''}
          ${p.notes ? `<div class="note demo">${icon('info', 20)}<p>${esc(p.notes)}</p></div>` : ''}
          <p class="t14 sec">Dicatat ${fmtDateTime(p.created_at)}${nameOf(p.created_by) ? ' oleh ' + esc(nameOf(p.created_by)) : ''}</p>
        </div>
      </details>
    </div>`);

    // peta dibuat saat bagian dibuka (agar ukurannya benar)
    const fold = $('#detMap') && $('#detMap').closest('details');
    if (fold) fold.addEventListener('toggle', () => {
      if (!fold.open || fold.dataset.mapped) return;
      fold.dataset.mapped = '1';
      const map = makeMap($('#detMap'));
      if (map) { L.marker([p.lat, p.lng], { icon: markerIcon(c.key) }).addTo(map); map.setView([p.lat, p.lng], 17); }
    });
    const cp = $('[data-copy]');
    if (cp) cp.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(coordStr(p.lat, p.lng)); toast('Koordinat disalin', 'ok'); }
      catch (e) { toast('Tidak bisa menyalin otomatis. Tekan lama koordinatnya untuk menyalin.', 'warn'); }
    });
    $('[data-more]').addEventListener('click', () => openMore(p));
    const nx = $('[data-stage-next]');
    if (nx) nx.addEventListener('click', () => setStage(p, nx.dataset.stageNext));
  }

  async function setStage(p, k) {
    const patch = { status: k };
    if (k === 'selesai' && (p.progress || 0) < 100) patch.progress = 100;
    try { await D.updateProject(p.id, patch); savedToast(`Tahap ${STAGES[k]}`); closeSheet(); route(); }
    catch (e) { toast(errMsg(e), 'bad'); }
  }

  function openMore(p) {
    const rows = [
      `<button class="tile" data-act="wa"><span class="tile-ic">${icon('chat')}</span><span class="grow t16 b">Bagikan ke WhatsApp</span></button>`,
      hasCoord(p) ? `<a class="tile" href="${gnav(p.lat, p.lng)}" target="_blank" rel="noopener"><span class="tile-ic">${icon('nav')}</span><span class="grow t16 b">Navigasi ke lokasi</span></a>` : '',
    ];
    if (can.editProject()) {
      rows.push(`<button class="tile" data-act="stage"><span class="tile-ic">${icon('stages')}</span><span class="grow"><span class="t16 b">Ubah tahap</span><span class="t14 sec">Sekarang: ${STAGES[p.status]}</span></span></button>`);
      rows.push(`<a class="tile" href="#/proyek/${esc(p.id)}/ubah"><span class="tile-ic">${icon('edit')}</span><span class="grow t16 b">Ubah data proyek</span></a>`);
      rows.push(`<button class="tile danger" data-act="del"><span class="tile-ic">${icon('trash')}</span><span class="grow t16 b">Hapus proyek</span></button>`);
    }
    openSheet('Pilihan', `<div class="stack">${rows.join('')}</div>`, sh => {
      $$('a.tile', sh).forEach(a => a.addEventListener('click', () => closeSheet()));
      const wa = $('[data-act=wa]', sh); if (wa) wa.addEventListener('click', () => { shareWhatsApp(p); closeSheet(); });
      const st = $('[data-act=stage]', sh); if (st) st.addEventListener('click', () => openStage(p));
      const del = $('[data-act=del]', sh); if (del) del.addEventListener('click', async () => {
        if (!confirm(`Hapus proyek "${p.name}" beserta semua foto, laporan, dan catatan keuangannya? Tidak bisa dibatalkan.`)) return;
        try { await D.deleteProject(p.id); closeSheet(); toast('Proyek dihapus', 'ok'); location.hash = '#/proyek'; }
        catch (e) { toast(errMsg(e), 'bad'); }
      });
    });
  }

  function openStage(p) {
    let pick = p.status;
    openSheet('Ubah tahap', `
      <div class="stack" role="radiogroup" aria-label="Tahap proyek">${Object.keys(STAGES).map(k => `
        <button class="choice" role="radio" aria-checked="${k === pick}" data-k="${k}"><span class="grow"><span class="t16 b">${STAGES[k]}</span><span class="t14">${STAGE_HINT[k]}</span></span></button>`).join('')}</div>
      <button class="btn primary block" data-save>Simpan tahap</button>`, sh => {
      $$('[data-k]', sh).forEach(b => b.addEventListener('click', () => {
        pick = b.dataset.k; $$('[data-k]', sh).forEach(x => x.setAttribute('aria-checked', String(x === b)));
      }));
      $('[data-save]', sh).addEventListener('click', () => { if (pick === p.status) { closeSheet(); return; } setStage(p, pick); });
    });
  }

  function shareWhatsApp(p) {
    const lines = [
      `*${p.code ? p.code + ' — ' : ''}${p.name}*`,
      `Tahap: ${STAGES[p.status]}${DEAL.includes(p.status) ? ` (${p.progress || 0}%)` : ''}`,
      p.work_type ? `Pekerjaan: ${p.work_type}` : '',
      p.client_name ? `Klien: ${p.client_name}${p.client_phone ? ' · ' + p.client_phone : ''}` : '',
      p.address ? `Alamat: ${p.address}` : '',
      p.area_m2 ? `Ukuran: ${p.length_m != null && p.width_m != null ? `${num(p.length_m)} × ${num(p.width_m)} m = ` : ''}${num(p.area_m2)} m²` : '',
      hasCoord(p) ? `Titik lokasi: ${gmaps(p.lat, p.lng)}` : '',
      p.target_date ? `Target selesai: ${fmtDate(p.target_date)}` : '',
      p.notes ? `Catatan: ${p.notes}` : '',
    ].filter(Boolean);
    window.open('https://wa.me/?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
  }

  // ------------------------------------------------------------ MATERIAL (kebutuhan & pengingat)
  // Kartu Beranda: material yang perlu disiapkan di semua proyek aktif (paling banyak 3)
  function homeMaterials(list) {
    const items = [];
    list.filter(isActive).forEach(p => {
      const mo = state.matIdx[p.id];
      if (mo) mo.alerts.forEach(x => { if (x.a.level > 0) items.push(Object.assign({ p }, x)); });
    });
    if (!items.length) return '';
    items.sort((a, b) => b.a.level - a.a.level || String(a.m.needed_date || '9').localeCompare(String(b.m.needed_date || '9')));
    return `<section class="card list">
      <div class="row-between list-title"><h2 class="t18 b">Siapkan material</h2>${pill(items.some(x => x.a.level === 2 && x.a.key === 'bad') ? { key: 'bad', word: `${items.length} barang` } : { key: 'warn', word: `${items.length} barang` })}</div>
      ${items.slice(0, 3).map(x => `<a class="row" href="#/proyek/${esc(x.p.id)}/material">
        <span class="grow"><span class="t16 b clamp1">${esc(x.m.name)} · ${num(x.m.qty)} ${esc(x.m.unit || '')}</span>
        <span class="t14 sec clamp1">${esc(x.p.name)}</span></span>
        ${pill(x.a)}</a>`).join('')}
      ${items.length > 3 ? `<a class="row" href="#/catat/material"><span class="grow t16 b link-txt">${items.length - 3} material lain ${icon('next', 18)}</span></a>` : ''}
    </section>`;
  }

  async function viewMaterials(id) {
    const alive = guard();
    setView(loading());
    const [{ project: p }, mats] = await Promise.all([D.project(id), D.materials(), loadProfiles()]);
    if (!alive()) return;
    if (!p) { setView(`<div class="wrap narrow">${emptyState('list', 'Proyek tidak ditemukan', '', '<a class="btn primary" href="#/proyek">Ke daftar proyek</a>')}</div>`); return; }
    const ms = materialStatus(p, mats.list);
    state.matIdx[p.id] = ms;
    const admin = can.editProject(), field = can.addField();
    const order = x => x.a.level === 2 ? 0 : x.a.level === 1 ? 1 : x.m.status === 'tiba' ? 3 : 2;
    const rows = ms.alerts.slice().sort((a, b) => order(a) - order(b) || String(a.m.needed_date || '9').localeCompare(String(b.m.needed_date || '9')));
    const open = ms.list.filter(m => m.status !== 'tiba');
    const est = estimateFor(p);
    setView(`<div class="wrap narrow">
      ${backLink('#/proyek/' + esc(id), p.name)}
      <div class="head"><h1 class="t24 b">Material</h1>
        <p class="t14 sec">${ms.list.length ? `${ms.list.length} barang · ${ms.arrived} sudah tiba` : 'Belum ada kebutuhan material'} · progres proyek ${p.progress || 0}%</p></div>
      ${ms.late ? `<div class="note bad">${icon('alert', 20)}<p>${ms.late} material sudah dibutuhkan tetapi belum tiba.</p></div>` : ''}
      ${!ms.late && ms.soon ? `<div class="note warn">${icon('alert', 20)}<p>${ms.soon} material perlu segera disiapkan.</p></div>` : ''}
      ${admin ? `<div class="pick-row">
          <button class="btn soft" data-est>${icon('refresh', 20)}Hitung otomatis</button>
          <button class="btn outline" data-addm>${icon('plus', 20)}Tambah</button>
        </div>` : ''}
      ${rows.length ? rows.map(({ m, a }) => `
        <article class="card" data-mid="${esc(m.id)}">
          <div class="card-top">
            <div class="grow"><span class="t16 b">${esc(m.name)}</span><span class="t18 b">${num(m.qty)} ${esc(m.unit || '')}</span></div>
            ${pill(a)}
          </div>
          <span class="t14 sec">${esc(a.why)}${m.supplier ? ' · ' + esc(m.supplier) : ''}</span>
          ${m.estimated || m._pending ? `<span class="t14 sec">${m.estimated ? 'Jumlah perkiraan' : ''}${m.estimated && m._pending ? ' · ' : ''}${m._pending ? '<span class="wait-txt">Belum terkirim</span>' : ''}</span>` : ''}
          ${m.status !== 'tiba' && (field || admin) ? `<div class="duo">
            ${admin && m.status === 'belum' ? `<button class="btn outline sm" data-ordered="${esc(m.id)}">Tandai dipesan</button>` : '<span></span>'}
            ${field ? `<button class="btn primary sm" data-arrived="${esc(m.id)}">${icon('check', 18)}Tandai tiba</button>` : ''}
          </div>` : ''}
          ${admin && !m._pending ? `<div class="row-between"><button class="link" data-editm="${esc(m.id)}">${icon('edit', 16)}Ubah</button>${m.status === 'tiba' ? `<button class="link" data-undo="${esc(m.id)}">Batalkan tiba</button>` : ''}</div>` : ''}
        </article>`).join('')
        : emptyState('list', 'Belum ada kebutuhan material', admin ? (est.error ? 'Tambah material yang perlu disiapkan untuk proyek ini.' : 'Hitung perkiraan dari ukuran proyek, atau tambah manual.') : 'Admin belum mengisi kebutuhan material.', '')}
      ${admin && open.length ? `<button class="btn outline block" data-wa>${icon('chat')}Kirim daftar ke pemasok (WhatsApp)</button>` : ''}
    </div>`);

    const find = mid => ms.list.find(m => m.id === mid);
    const setStatus = async (m, patch, what) => {
      try { await D.updateMaterial(m.id, patch); savedToast(what); route(); }
      catch (e) { toast(errMsg(e), 'bad'); }
    };
    $$('[data-arrived]').forEach(b => b.addEventListener('click', () => {
      const m = find(b.dataset.arrived);
      setStatus(m, { status: 'tiba', arrived_at: new Date().toISOString(), arrived_by: state.user.id }, `${m.name} tiba`);
    }));
    $$('[data-ordered]').forEach(b => b.addEventListener('click', () => { const m = find(b.dataset.ordered); setStatus(m, { status: 'dipesan' }, `${m.name} dipesan`); }));
    $$('[data-undo]').forEach(b => b.addEventListener('click', () => {
      const m = find(b.dataset.undo);
      if (confirm(`Batalkan tanda tiba untuk ${m.name}?`)) setStatus(m, { status: 'dipesan', arrived_at: null, arrived_by: null }, 'Status material');
    }));
    $$('[data-editm]').forEach(b => b.addEventListener('click', () => openMaterialForm(p, find(b.dataset.editm))));
    const add = $('[data-addm]'); if (add) add.addEventListener('click', () => openMaterialForm(p, null));
    const es = $('[data-est]'); if (es) es.addEventListener('click', () => openEstimate(p, ms.list));
    const wa = $('[data-wa]'); if (wa) wa.addEventListener('click', () => shareMaterials(p, open));
  }

  function materialFields(m, p) {
    const stage = m && m.needed_stage != null ? Number(m.needed_stage) : null;
    return `
      <div class="field"><label for="mn">Nama barang</label><input id="mn" list="mcat" placeholder="Semen 50 kg" value="${esc(m ? m.name : '')}" autocomplete="off">
        <datalist id="mcat">${[...new Set(CATALOG.map(c => c[0]))].map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>
      <div class="duo">
        <div class="field"><label for="mq">Jumlah</label><input id="mq" inputmode="decimal" value="${m ? esc(m.qty) : ''}" placeholder="0"></div>
        <div class="field"><label for="mu">Satuan</label><select id="mu">${UNITS.map(u => `<option ${m && m.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
      </div>
      <div class="field"><span class="lbl" id="mst-l">Dibutuhkan pada tahap</span>
        <div class="chips wrap-chips" role="radiogroup" aria-labelledby="mst-l">
          <button type="button" class="chip" role="radio" data-st="" aria-checked="${stage == null}" aria-pressed="${stage == null}">${icon('check', 18)}Tidak ditentukan</button>
          ${MAT_STAGES.map(([s, l]) => `<button type="button" class="chip" role="radio" data-st="${s}" aria-checked="${stage === s}" aria-pressed="${stage === s}">${icon('check', 18)}${l}</button>`).join('')}
        </div></div>
      <div class="field"><label for="md">Dibutuhkan tanggal (boleh kosong)</label><input id="md" type="date" value="${esc(m && m.needed_date ? m.needed_date : (!m && p.start_date ? p.start_date : ''))}"></div>
      <div class="field"><label for="ml">Ingatkan berapa hari sebelumnya</label><input id="ml" type="number" inputmode="numeric" min="0" max="60" value="${m && m.lead_days != null ? esc(m.lead_days) : 3}"></div>
      <div class="field"><label for="ms">Pemasok (boleh kosong)</label><input id="ms" placeholder="TB Sumber Rejeki" value="${esc(m && m.supplier ? m.supplier : '')}"></div>`;
  }
  function wireStageChips(root, initial) {
    let st = initial;
    $$('[data-st]', root).forEach(b => b.addEventListener('click', () => {
      st = b.dataset.st === '' ? null : Number(b.dataset.st);
      $$('[data-st]', root).forEach(x => { const on = x === b; x.setAttribute('aria-checked', String(on)); x.setAttribute('aria-pressed', String(on)); });
    }));
    return () => st;
  }
  function openMaterialForm(p, m) {
    openSheet(m ? 'Ubah material' : 'Tambah material', `
      <form class="stack" data-f novalidate>
        ${materialFields(m, p)}
        <p class="err" data-err></p>
        <button class="btn primary block" type="submit" data-save>${m ? 'Simpan perubahan' : 'Simpan material'}</button>
        ${m ? `<button type="button" class="btn ghost danger block" data-del>${icon('trash')}Hapus material</button>` : ''}
      </form>`, sh => {
      const getStage = wireStageChips(sh, m && m.needed_stage != null ? Number(m.needed_stage) : null);
      $('#mn', sh).addEventListener('change', e => {
        const c = CATALOG.find(x => x[0].toLowerCase() === e.target.value.trim().toLowerCase());
        if (c && !m) $('#mu', sh).value = c[1];
      });
      $('[data-f]', sh).addEventListener('submit', async e => {
        e.preventDefault();
        const err = $('[data-err]', sh);
        const name = $('#mn', sh).value.trim(), qty = toNum($('#mq', sh).value);
        const date = $('#md', sh).value || null, stage = getStage();
        if (!name) { err.textContent = 'Isi nama barang dulu.'; return; }
        if (!(qty > 0)) { err.textContent = 'Isi jumlah yang dibutuhkan.'; return; }
        if (!date && stage == null) { err.textContent = 'Isi tanggal dibutuhkan, tahapnya, atau keduanya, supaya pengingat bisa muncul.'; return; }
        const data = {
          name, qty, unit: $('#mu', sh).value, needed_date: date, needed_stage: stage,
          lead_days: Math.max(0, Math.min(60, Math.round(toNum($('#ml', sh).value) || 0))), supplier: $('#ms', sh).value.trim() || null,
        };
        const btn = $('[data-save]', sh); btn.disabled = true; btn.textContent = 'Menyimpan…';
        try {
          if (m) await D.updateMaterial(m.id, data);
          else await D.addMaterial(Object.assign({ project_id: p.id, status: 'belum', estimated: false }, data));
          closeSheet(); savedToast('Material'); route();
        } catch (ex) { err.textContent = errMsg(ex); btn.disabled = false; btn.textContent = m ? 'Simpan perubahan' : 'Simpan material'; }
      });
      const del = $('[data-del]', sh);
      if (del) del.addEventListener('click', async () => {
        if (!confirm(`Hapus ${m.name} dari daftar material?`)) return;
        try { await D.deleteRow('project_materials', m.id); closeSheet(); toast('Material dihapus', 'ok'); route(); }
        catch (e) { toast(errMsg(e), 'bad'); }
      });
    });
  }

  function openEstimate(p, existing) {
    const r = estimateFor(p);
    if (r.error) { openSheet('Hitung otomatis', `<div class="note warn">${icon('alert', 20)}<p>${esc(r.error)}</p></div><a class="btn outline block" href="#/proyek/${esc(p.id)}/ubah">Lengkapi data proyek</a>`, sh => $$('a', sh).forEach(a => a.addEventListener('click', closeSheet))); return; }
    const t = r.t;
    const basis = t.basis === 'luas' ? `Luas ${num(areaOf(p))} m²` : `Panjang ${num(p.length_m)} m${p.width_m ? ` · lebar ${num(p.width_m)} m` : ''}`;
    openSheet('Hitung otomatis', `
      <p class="t16">${esc(p.work_type)} · ${esc(basis)}</p>
      ${t.params.length ? `<div class="duo">${t.params.map(([k, l, d, u]) => `<div class="field"><label for="ep-${k}">${esc(l)} (${esc(u)})</label><input id="ep-${k}" data-ep="${k}" inputmode="decimal" value="${d}"></div>`).join('')}</div>` : ''}
      <div class="stack" data-res></div>
      <div class="field"><span class="lbl" id="est-l">Dibutuhkan pada tahap</span>
        <div class="chips wrap-chips" role="radiogroup" aria-labelledby="est-l">${MAT_STAGES.map(([s, l]) => `<button type="button" class="chip" role="radio" data-st="${s}" aria-checked="${s === 0}" aria-pressed="${s === 0}">${icon('check', 18)}${l}</button>`).join('')}</div></div>
      <div class="field"><label for="ed">Dibutuhkan tanggal (boleh kosong)</label><input id="ed" type="date" value="${esc(p.start_date || '')}"></div>
      <div class="note demo">${icon('info', 20)}<p>Angka perkiraan dengan cadangan 5%. Jumlah bisa diubah lagi setelah disimpan.</p></div>
      <p class="err" data-err></p>
      <button class="btn primary block" data-save>Simpan ke daftar material</button>`, sh => {
      const getStage = wireStageChips(sh, 0);
      const have = new Set(existing.map(m => String(m.name).toLowerCase()));
      let items = [];
      const calc = () => {
        const v = {};
        t.params.forEach(([k, , d]) => { const n = toNum($(`[data-ep="${k}"]`, sh).value); v[k] = n > 0 ? n : d; });
        items = t.calc(p, v).map(([name, q, unit]) => ({ name, unit, qty: roundQty(q, unit), dup: have.has(name.toLowerCase()) }));
        $('[data-res]', sh).innerHTML = items.map((it, i) => `
          <label class="check est-row"><input type="checkbox" data-ei="${i}" ${it.dup ? '' : 'checked'}>
            <span class="grow"><span class="t16 b">${esc(it.name)}</span><span class="t14 sec">${it.dup ? 'Sudah ada di daftar' : 'Perkiraan'}</span></span>
            <b class="t18 nowrap">${num(it.qty, 1)} ${esc(it.unit)}</b></label>`).join('');
      };
      calc();
      $$('[data-ep]', sh).forEach(i => i.addEventListener('input', calc));
      $('[data-save]', sh).addEventListener('click', async () => {
        const chosen = items.filter((it, i) => $(`[data-ei="${i}"]`, sh).checked && it.qty > 0);
        if (!chosen.length) { $('[data-err]', sh).textContent = 'Pilih minimal satu barang.'; return; }
        const btn = $('[data-save]', sh); btn.disabled = true; btn.textContent = 'Menyimpan…';
        try {
          for (const it of chosen) {
            await D.addMaterial({ project_id: p.id, name: it.name, qty: it.qty, unit: it.unit, needed_stage: getStage(), needed_date: $('#ed', sh).value || null, lead_days: 3, status: 'belum', estimated: true });
          }
          closeSheet(); savedToast(`${chosen.length} material`); route();
        } catch (ex) { $('[data-err]', sh).textContent = errMsg(ex); btn.disabled = false; btn.textContent = 'Simpan ke daftar material'; }
      });
    });
  }

  function shareMaterials(p, list) {
    const lines = [
      `*Pesanan material — ${p.name}*`,
      p.address ? `Alamat: ${p.address}` : '',
      hasCoord(p) ? `Lokasi: ${gmaps(p.lat, p.lng)}` : '',
      '',
      ...list.map(m => `- ${m.name}: ${num(m.qty)} ${m.unit || ''}${m.needed_date ? ` (dibutuhkan ${fmtDate(m.needed_date)})` : ''}`),
    ].filter((l, i) => l !== '' || i === 3);
    window.open('https://wa.me/?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
  }

  // ------------------------------------------------------------ DOKUMENTASI FOTO (tabel STA)
  async function viewDocs(id) {
    const alive = guard();
    setView(loading());
    const [{ project: p }, ph] = await Promise.all([D.project(id), D.photos(id), loadProfiles()]);
    if (!alive()) return;
    if (!p) { setView(`<div class="wrap narrow">${emptyState('image', 'Proyek tidak ditemukan', '', '<a class="btn primary" href="#/proyek">Ke daftar proyek</a>')}</div>`); return; }
    const doc = docStatus(p, ph.list);
    state.docIdx[p.id] = doc;
    const back = backLink('#/proyek/' + esc(id), p.name);
    if (!doc.total) {
      setView(`<div class="wrap narrow">${back}${emptyState('image', 'Dokumentasi tidak diwajibkan', 'Proyek ini belum punya tahap foto wajib.', can.editProject() ? `<a class="btn primary" href="#/proyek/${esc(id)}/ubah">Atur di data proyek</a>` : '')}</div>`);
      return;
    }
    const isSta = doc.pts[0] != null;
    const flagged = ph.list.filter(x => doc.flags[x.id]);
    const next = doc.next;
    const nextHref = next ? `#/catat/dokumentasi/${esc(id)}?${next.pt != null ? 'sta=' + next.pt + '&' : ''}m=${next.m}` : '';
    const cellBtn = c => {
      const lbl = `${staLabel(c.pt)}, tahap ${c.m}%`;
      const bad = c.photos.some(x => doc.flags[x.id]);
      if (c.photos.length) return `<button class="cell ok ${bad ? 'flag' : ''}" data-cell="${cellKey(c.pt, c.m)}" aria-label="${lbl}: ${c.photos.length} foto${bad ? ', perlu dicek' : ''}">${c.photos.length > 1 ? c.photos.length : shapeSvg('ok', 14)}</button>`;
      if (c.due) return `<button class="cell bad" data-cell="${cellKey(c.pt, c.m)}" aria-label="${lbl}: kurang">${shapeSvg('bad', 14)}</button>`;
      return `<button class="cell wait" data-cell="${cellKey(c.pt, c.m)}" aria-label="${lbl}: belum waktunya">${shapeSvg('off', 14)}</button>`;
    };
    setView(`<div class="wrap narrow">
      ${back}
      <div class="head"><h1 class="t24 b">Dokumentasi foto</h1>
        <p class="t14 sec">${isSta ? `STA ${fmtSta(doc.pts[0])} s.d. ${fmtSta(doc.pts[doc.pts.length - 1])} · tiap ${num(p.sta_interval_m || 25)} m · ` : ''}tahap ${doc.ms.join(' / ')}%</p></div>
      <section class="card">
        <div class="row-between"><span class="t14 s sec">Kelengkapan</span><span class="t24 b">${doc.pct}%</span></div>
        ${progressBar({ progress: doc.pct })}
        <span class="t14 sec">${doc.have} dari ${doc.total} foto wajib · progres proyek ${p.progress || 0}%</span>
        <div class="legend">
          <span style="color:${SHAPES.ok.fg}">${shapeSvg('ok')}Ada</span>
          <span style="color:${SHAPES.bad.fg}">${shapeSvg('bad')}Kurang</span>
          <span class="sec">${shapeSvg('off')}Belum waktunya</span>
        </div>
      </section>
      ${doc.missing ? `<div class="note bad">${icon('alert', 20)}<p>${doc.missing} foto wajib belum ada. Tahap foto wajib diisi begitu progres proyek mencapai tahap itu.</p></div>` : ''}
      ${flagged.length ? `<div class="note warn">${icon('alert', 20)}<div class="stack tight"><p class="b">${flagged.length} foto perlu dicek</p>${flagged.slice(0, 4).map(x => `<p class="t14">${esc(x.sta_m != null ? 'STA ' + fmtSta(x.sta_m) : 'Proyek')} · ${x.milestone}%: ${esc(doc.flags[x.id].join('; '))}</p>`).join('')}${flagged.length > 4 ? `<p class="t14">dan ${flagged.length - 4} lainnya</p>` : ''}</div></div>` : ''}
      ${can.addField() && next ? `<a class="btn primary block" href="${nextHref}">${icon('camera')}Foto ${esc(staLabel(next.pt))} · ${next.m}%</a>` : ''}
      <section class="card sta-card">
        <div class="sta-grid" style="grid-template-columns: 76px repeat(${doc.ms.length}, minmax(0, 1fr))">
          <span class="sta-h">${isSta ? 'STA' : ''}</span>${doc.ms.map(m => `<span class="sta-h c">${m}%</span>`).join('')}
          ${doc.pts.map(pt => `<span class="sta-name">${pt == null ? 'Proyek' : fmtSta(pt)}</span>${doc.ms.map(m => cellBtn(doc.cells[cellKey(pt, m)])).join('')}`).join('')}
        </div>
      </section>
    </div>`);
    $$('[data-cell]').forEach(b => b.addEventListener('click', () => {
      const c = doc.cells[b.dataset.cell];
      if (!c) return;
      const href = `#/catat/dokumentasi/${id}?${c.pt != null ? 'sta=' + c.pt + '&' : ''}m=${c.m}`;
      if (!c.photos.length) { if (can.addField()) location.hash = href; else toast(`${staLabel(c.pt)} · ${c.m}%: belum ada foto`, 'warn'); return; }
      const full = c.photos.map(x => ph.list.find(y => y.id === x.id) || x);
      if (full.length === 1) { openPhoto(full[0], doc.flags[full[0].id]); return; }
      openSheet(`${staLabel(c.pt)} · ${c.m}%`, `
        <div class="gallery">${full.map((x, i) => `<button class="gph" data-i="${i}" aria-label="Buka foto ${i + 1}">${x.url ? `<img src="${esc(x.thumb || x.url)}" alt="" loading="lazy">` : '<span class="gph-off">Foto tampil saat ada sinyal</span>'}<span class="gph-cap">${esc(fmtShort(x.taken_at))}${doc.flags[x.id] ? ' · perlu dicek' : ''}</span></button>`).join('')}</div>
        ${can.addField() ? `<a class="btn soft block" href="${href}">${icon('camera')}Tambah foto</a>` : ''}`, sh => {
        $$('[data-i]', sh).forEach(btn => btn.addEventListener('click', () => openPhoto(full[+btn.dataset.i], doc.flags[full[+btn.dataset.i].id])));
        $$('a', sh).forEach(a => a.addEventListener('click', () => closeSheet()));
      });
    }));
  }

  async function viewDocEntry(id, params) {
    const alive = guard();
    if (!can.addField()) { location.hash = '#/'; return; }
    setView(loading());
    const [{ project: p }, ph] = await Promise.all([D.project(id), D.photos(id)]);
    if (!alive()) return;
    if (!p) { setView(`<div class="wrap narrow">${emptyState('image', 'Proyek tidak ditemukan', '', '<a class="btn primary" href="#/catat">Kembali</a>')}</div>`); return; }
    const doc = docStatus(p, ph.list);
    const back = backLink('#/proyek/' + esc(id) + '/dokumentasi', 'Dokumentasi foto');
    if (!doc.total) { location.hash = '#/proyek/' + id + '/dokumentasi'; return; }
    const isSta = doc.pts[0] != null;
    const near = v => doc.pts.reduce((b, c) => Math.abs(c - v) < Math.abs(b - v) ? c : b, doc.pts[0]);
    let pt = isSta ? (params.has('sta') ? near(Number(params.get('sta'))) : (doc.next ? doc.next.pt : doc.pts[0])) : null;
    let m = params.has('m') && doc.ms.includes(Number(params.get('m'))) ? Number(params.get('m')) : (doc.next ? doc.next.m : doc.ms[0]);
    const cellWord = (q, mm) => { const c = doc.cells[cellKey(q, mm)]; return c.photos.length ? `${c.photos.length} foto` : c.due ? 'kurang' : 'belum waktunya'; };
    setView(`<div class="wrap narrow">
      ${back}
      <div class="head"><h1 class="t24 b">Foto dokumentasi</h1><p class="t16 sec">${esc(p.name)}</p></div>
      <form class="stack" data-f novalidate>
        ${isSta ? `<div class="field"><label for="sta">Titik STA</label>
          <select id="sta">${doc.pts.map(q => `<option value="${q}" ${q === pt ? 'selected' : ''}>STA ${fmtSta(q)}</option>`).join('')}</select></div>` : ''}
        <div class="field"><span class="lbl" id="ms-l">Tahap progres</span>
          <div class="seg" role="radiogroup" aria-labelledby="ms-l">${doc.ms.map(mm => `<button type="button" role="radio" aria-checked="${mm === m}" data-m="${mm}">${mm}%</button>`).join('')}</div></div>
        <div class="note demo" data-info></div>
        <div data-picker></div>
        <div class="field"><label for="cap">Keterangan (boleh kosong)</label><input id="cap" maxlength="60" placeholder="Pemadatan lapis pondasi"></div>
        <p class="t14 sec">Ambil langsung dengan tombol Kamera. Foto dari galeri tetap diterima, tetapi ditandai untuk dicek.</p>
        <p class="err" data-err></p>
        <button class="btn primary block" type="submit" data-sub>Simpan foto</button>
      </form></div>`);
    const info = () => {
      const c = doc.cells[cellKey(pt, m)];
      const where = `${staLabel(pt)} · ${m}%`;
      $('[data-info]').innerHTML = `${icon('info', 20)}<p>${c.photos.length ? `${esc(where)} sudah punya ${c.photos.length} foto. Foto baru akan ditambahkan.` : `${esc(where)} belum punya foto${c.due ? ' dan sudah wajib diisi' : ''}.`}</p>`;
      if (isSta) $$('#sta option').forEach(o => { o.textContent = `STA ${fmtSta(Number(o.value))} · ${cellWord(Number(o.value), m)}`; });
    };
    info();
    const sel = $('#sta');
    if (sel) sel.addEventListener('change', () => { pt = Number(sel.value); info(); picker.refresh(); });
    $$('[data-m]').forEach(b => b.addEventListener('click', () => { m = Number(b.dataset.m); $$('[data-m]').forEach(x => x.setAttribute('aria-checked', String(x === b))); info(); picker.refresh(); }));
    const picker = photoPicker($('[data-picker]'), { stamp: () => ({ project: p, lastLine: stampLastLine('', '', { sta_m: pt, milestone: m }) }) });
    $('[data-f]').addEventListener('submit', async e => {
      e.preventDefault();
      if (!picker.files.length) { $('[data-err]').textContent = 'Ambil foto dulu.'; return; }
      const btn = $('[data-sub]'); btn.disabled = true;
      try {
        const phase = m === 0 ? 'sebelum' : m === 100 ? 'sesudah' : 'progres';
        await uploadPhotos(p, picker.files, phase, $('#cap').value.trim(), (i, n) => { btn.textContent = `Memproses foto ${i} dari ${n}…`; }, undefined, { sta_m: pt, milestone: m });
        savedToast(`Foto ${staLabel(pt)} · ${m}%`);
        location.hash = '#/proyek/' + p.id + '/dokumentasi';
      } catch (ex) { $('[data-err]').textContent = errMsg(ex); btn.disabled = false; btn.textContent = 'Simpan foto'; }
    });
  }

  // ------------------------------------------------------------ PEMBELIAN (form & daftar)
  async function viewPurchase(params) {
    const alive = guard();
    if (!can.addPurchase()) { setView(`<div class="wrap narrow">${emptyState('money', 'Pembelian dicatat oleh admin dan mandor', '', '<a class="btn primary" href="#/">Ke beranda</a>')}</div>`); return; }
    setView(loading());
    const [{ list }, fin] = await Promise.all([D.projects(), D.finance()]);
    if (!alive()) return;
    const pre = params.get('p') || '';
    const projects = list.filter(p => p.status !== 'batal').sort((a, b) => (isActive(b) - isActive(a)) || a.name.localeCompare(b.name));
    // Riwayat harga & pemasok dari pembelian sebelumnya
    const suppliers = [...new Set(fin.expenses.map(x => x.supplier).filter(Boolean))].sort();
    const hist = {};
    fin.expenses.slice().sort((a, b) => String(a.spent_at).localeCompare(String(b.spent_at))).forEach(x => (Array.isArray(x.items) ? x.items : []).forEach(i => {
      if (i && i.name && Number(i.price) > 0) hist[`${String(i.name).toLowerCase().trim()}|${i.unit}`] = { name: i.name, unit: i.unit, price: Number(i.price), date: x.spent_at, cat: x.category };
    }));
    const names = [...new Set([...CATALOG.map(c => c[0]), ...Object.values(hist).map(h => h.name)])].sort((a, b) => a.localeCompare(b));
    const backHref = pre ? '#/proyek/' + esc(pre) : '#/catat';
    setView(`<div class="wrap narrow">
      ${backLink(backHref, pre ? 'Proyek' : 'Catat')}
      <h1 class="t24 b">Catat pembelian</h1>
      <form class="stack" data-f novalidate>
        <section class="card stack">
          <h2 class="t18 b">Foto struk / nota</h2>
          <div data-picker></div>
          <span class="t14 sec">Wajib. Foto otomatis diberi cap tanggal, jam, dan lokasi.</span>
        </section>
        <div class="field"><label for="pp">Untuk proyek</label><select id="pp">
          ${projects.map(p => `<option value="${esc(p.id)}" ${p.id === pre ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
          <option value="" ${pre ? '' : 'selected'}>Umum / kantor (bukan proyek)</option></select></div>
        <div class="field"><label for="sup">Toko / pemasok</label><input id="sup" list="sup-l" placeholder="TB Sumber Rejeki" autocomplete="off"><datalist id="sup-l">${suppliers.map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
        <div class="field"><span class="lbl">Kategori</span><div class="chips wrap-chips" role="radiogroup" aria-label="Kategori">${Object.entries(EXP_CAT).map(([k, l], i) => `<button type="button" class="chip" role="radio" data-cat="${k}" aria-checked="${i === 0}" aria-pressed="${i === 0}">${icon('check', 18)}${l}</button>`).join('')}</div></div>
        <section class="stack">
          <h2 class="t18 b">Rincian barang</h2>
          <datalist id="cat-l">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
          <div class="stack" data-rows></div>
          <button type="button" class="btn outline block" data-add>${icon('plus', 20)}Tambah barang</button>
        </section>
        <section class="card">
          <div class="row-between"><span class="t16 b">Total</span><span class="t24 b" data-total>Rp 0</span></div>
          <div class="field" data-manual><label for="tot">Total belanja (bila tanpa rincian)</label><div class="prefix"><span>Rp</span><input id="tot" inputmode="numeric" placeholder="0"></div></div>
        </section>
        <div class="field"><span class="lbl" id="pm-l">Pembayaran</span><div class="seg" role="radiogroup" aria-labelledby="pm-l">${Object.entries(PAY_METHOD).map(([k, l], i) => `<button type="button" role="radio" data-pm="${k}" aria-checked="${i === 0}">${l}</button>`).join('')}</div></div>
        <div class="field"><span class="lbl" id="fs-l">Sumber dana</span><div class="seg" role="radiogroup" aria-labelledby="fs-l">${Object.entries(FUND).map(([k, l], i) => `<button type="button" role="radio" data-fs="${k}" aria-checked="${i === 0}">${l.replace(' perusahaan', '')}</button>`).join('')}</div></div>
        <div class="field"><label for="dt">Tanggal</label><input id="dt" type="date" value="${today()}"></div>
        <div class="field"><label for="nt">Catatan (boleh kosong)</label><input id="nt" placeholder="Diantar ke lokasi"></div>
        <p class="err" data-err></p>
        <button class="btn primary block" type="submit" data-sub>Simpan pembelian</button>
      </form></div>`);

    // Cap struk: proyek terpilih + nama toko; pratinjau ikut berubah saat keduanya diganti
    const receiptCtx = () => {
      const pid = $('#pp').value || null;
      return { project: pid ? list.find(p => p.id === pid) : null, lastLine: `Struk · ${$('#sup').value.trim() || 'Pembelian'}`.slice(0, 60) };
    };
    const picker = photoPicker($('[data-picker]'), { single: true, stamp: receiptCtx });
    $('#pp').addEventListener('change', picker.refresh);
    $('#sup').addEventListener('input', picker.refresh);
    let cat = 'material', catTouched = false, pm = 'tunai', fs = 'kas', rowSeq = 0;
    const setChoice = (attr, val) => $$(`[data-${attr}]`).forEach(x => { const on = x.dataset[attr] === val; x.setAttribute('aria-checked', String(on)); if (x.classList.contains('chip')) x.setAttribute('aria-pressed', String(on)); });
    $$('[data-cat]').forEach(b => b.addEventListener('click', () => { cat = b.dataset.cat; catTouched = true; setChoice('cat', cat); }));
    $$('[data-pm]').forEach(b => b.addEventListener('click', () => { pm = b.dataset.pm; setChoice('pm', pm); }));
    $$('[data-fs]').forEach(b => b.addEventListener('click', () => { fs = b.dataset.fs; setChoice('fs', fs); }));
    const tot = $('#tot');
    tot.addEventListener('input', () => { const n = digits(tot.value); tot.value = n ? fmtThousands(n) : ''; recalc(); });

    const rowsBox = $('[data-rows]');
    const readRow = r => ({
      name: $('[data-name]', r).value.trim(), qty: toNum($('[data-qty]', r).value), unit: $('[data-unit]', r).value, price: digits($('[data-price]', r).value),
    });
    function recalc() {
      const rows = $$('[data-row]', rowsBox);
      let total = 0;
      rows.forEach((r, i) => {
        $('[data-no]', r).textContent = `Barang ${i + 1}`;
        const it = readRow(r);
        const sub = (it.qty || 0) * (it.price || 0);
        total += sub;
        $('[data-line]', r).textContent = sub ? rupiah(sub) : '';
        const h = it.name ? hist[`${it.name.toLowerCase()}|${it.unit}`] : null;
        const priceIn = $('[data-price]', r);
        priceIn.placeholder = h ? `terakhir ${fmtThousands(h.price)}` : '0';
        let warn = '';
        if (h && it.price) {
          const ch = (it.price - h.price) / h.price;
          if (ch > PRICE_WARN) warn = pill({ key: 'warn', word: `Naik ${Math.round(ch * 100)}% dari ${rupiahShort(h.price)}` });
          else if (ch < -PRICE_WARN) warn = pill({ key: 'ok', word: `Turun ${Math.round(-ch * 100)}%` });
        }
        $('[data-warn]', r).innerHTML = warn;
      });
      $('[data-manual]').hidden = rows.length > 0;
      if (!rows.length) total = digits(tot.value);
      $('[data-total]').textContent = rupiah(total);
      return total;
    }
    function addRow() {
      rowSeq += 1;
      const n = rowSeq;
      const r = document.createElement('div');
      r.className = 'card item-row';
      r.setAttribute('data-row', '');
      r.innerHTML = `
        <div class="row-between"><span class="t14 s sec" data-no></span><button type="button" class="icon-btn" data-rm aria-label="Hapus barang">${icon('trash', 20)}</button></div>
        <div class="field"><label for="in-${n}">Nama barang</label><input id="in-${n}" data-name list="cat-l" placeholder="Pasir" autocomplete="off"></div>
        <div class="duo">
          <div class="field"><label for="iq-${n}">Jumlah</label><input id="iq-${n}" data-qty inputmode="decimal" placeholder="0"></div>
          <div class="field"><label for="iu-${n}">Satuan</label><select id="iu-${n}" data-unit>${UNITS.map(u => `<option>${u}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label for="ip-${n}">Harga satuan</label><div class="prefix"><span>Rp</span><input id="ip-${n}" data-price inputmode="numeric" placeholder="0"></div></div>
        <div class="row-between"><span data-warn></span><b class="t16" data-line></b></div>`;
      rowsBox.appendChild(r);
      let unitTouched = false;
      $('[data-unit]', r).addEventListener('change', () => { unitTouched = true; recalc(); });
      $('[data-name]', r).addEventListener('change', e => {
        const v = e.target.value.trim().toLowerCase();
        const h = Object.values(hist).find(x => x.name.toLowerCase() === v);
        const c = CATALOG.find(x => x[0].toLowerCase() === v);
        if (!unitTouched && (h || c)) $('[data-unit]', r).value = h ? h.unit : c[1];
        if (!catTouched && $$('[data-row]', rowsBox)[0] === r && (c || h)) { cat = c ? c[2] : h.cat; setChoice('cat', cat); }
        recalc();
      });
      $('[data-price]', r).addEventListener('input', e => { const v = digits(e.target.value); e.target.value = v ? fmtThousands(v) : ''; recalc(); });
      $('[data-qty]', r).addEventListener('input', recalc);
      $('[data-name]', r).addEventListener('input', recalc);
      $('[data-rm]', r).addEventListener('click', () => { r.remove(); recalc(); });
      recalc();
      return r;
    }
    $('[data-add]').addEventListener('click', () => { const r = addRow(); $('[data-name]', r).focus(); });
    addRow();

    $('[data-f]').addEventListener('submit', async e => {
      e.preventDefault();
      const err = $('[data-err]'); err.textContent = '';
      if (!picker.files.length) { err.textContent = 'Foto struk wajib diisi.'; return; }
      const items = [];
      for (const [i, r] of $$('[data-row]', rowsBox).entries()) {
        const it = readRow(r);
        if (!it.name && !it.qty && !it.price) continue;
        if (!it.name || !(it.qty > 0) || !(it.price > 0)) { err.textContent = `Lengkapi nama, jumlah, dan harga barang ${i + 1}, atau hapus barisnya.`; return; }
        items.push(it);
      }
      const total = items.length ? items.reduce((a, it) => a + it.qty * it.price, 0) : digits(tot.value);
      if (!(total > 0)) { err.textContent = items.length ? 'Total belum terisi.' : 'Isi rincian barang atau total belanja.'; return; }
      const pid = $('#pp').value || null;
      const proj = pid ? list.find(p => p.id === pid) : null;
      const supplier = $('#sup').value.trim() || null;
      const btn = $('[data-sub]'); btn.disabled = true; btn.textContent = 'Memproses foto struk…';
      try {
        // Cap struk memakai format yang sama; baris terakhir menyebut toko. Hasil pratinjau dipakai ulang.
        const rc = receiptCtx();
        const { blob } = await stampedFile(picker.files[0], rc.project, rc.lastLine);
        btn.textContent = 'Menyimpan…';
        await D.addExpense({
          project_id: pid, category: cat, supplier, items, amount: Math.round(total),
          description: (items.length ? items.map(i => i.name).join(', ') : supplier || EXP_CAT[cat]).slice(0, 120),
          payment_method: pm, fund_source: fs, notes: $('#nt').value.trim() || null, spent_at: $('#dt').value || today(),
        }, blob);
        // Material proyek ini dengan nama barang yang sama otomatis ditandai "Dipesan"
        let marked = 0;
        if (pid && items.length) {
          const names = new Set(items.map(i => i.name.toLowerCase()));
          const mats = (await D.materials()).list.filter(m => m.project_id === pid && m.status === 'belum' && names.has(String(m.name).toLowerCase()));
          // Mandor hanya boleh mengubah status material (dijaga trigger database)
          for (const m of mats) { await D.updateMaterial(m.id, can.editProject() ? { status: 'dipesan', supplier: m.supplier || supplier } : { status: 'dipesan' }); marked += 1; }
        }
        if (marked) toast(`${marked} material ditandai dipesan`, 'ok');
        savedToast('Pembelian');
        location.hash = pid ? '#/proyek/' + pid : '#/catat';
      } catch (ex) { err.textContent = errMsg(ex); btn.disabled = false; btn.textContent = 'Simpan pembelian'; }
    });
  }

  // ------------------------------------------------------------ semua foto
  async function viewPhotos(id) {
    const alive = guard();
    setView(loading());
    const [{ project: p }, { list }] = await Promise.all([D.project(id), D.photos(id), loadProfiles()]);
    if (!alive()) return;
    if (!p) { setView(`<div class="wrap narrow">${emptyState('image', 'Proyek tidak ditemukan', '', '<a class="btn primary" href="#/proyek">Ke daftar proyek</a>')}</div>`); return; }
    let phase = 'semua';
    setView(`<div class="wrap">
      ${backLink('#/proyek/' + esc(id), p.name)}
      <div class="row-between head"><h1 class="t24 b">Foto</h1>${can.addField() ? `<a class="btn soft sm" href="#/catat/foto/${esc(id)}">${icon('camera', 20)}Tambah</a>` : ''}</div>
      <div class="chips" role="group" aria-label="Saring tahap foto">
        <button class="chip" data-ph="semua" aria-pressed="true">${icon('check', 18)}Semua ${list.length}</button>
        ${Object.entries(PHASES).map(([k, l]) => `<button class="chip" data-ph="${k}" aria-pressed="false">${icon('check', 18)}${l} ${list.filter(x => x.phase === k).length}</button>`).join('')}
      </div>
      <div data-grid></div>
    </div>`);
    const draw = () => {
      const rows = list.filter(x => phase === 'semua' || x.phase === phase);
      $('[data-grid]').innerHTML = rows.length ? `<div class="gallery">${rows.map(x => `
        <button class="gph" data-i="${list.indexOf(x)}" aria-label="Buka foto ${esc(PHASES[x.phase] || '')} ${esc(fmtShort(x.taken_at))}">
          ${x.url ? `<img src="${esc(x.thumb || x.url)}" alt="" loading="lazy">` : '<span class="gph-off">Foto tampil saat ada sinyal</span>'}
          <span class="gph-cap">${esc(PHASES[x.phase] || '')} · ${esc(fmtShort(x.taken_at))}${x._pending ? ' · belum terkirim' : ''}</span>
        </button>`).join('')}</div>`
        : emptyState('image', 'Belum ada foto', 'Foto sebelum, selama, dan sesudah pekerjaan tersusun di sini.', can.addField() ? `<a class="btn primary" href="#/catat/foto/${esc(id)}">Ambil foto</a>` : '');
      $$('[data-i]').forEach(b => b.addEventListener('click', () => openPhoto(list[+b.dataset.i])));
    };
    draw();
    $$('[data-ph]').forEach(b => b.addEventListener('click', () => {
      phase = b.dataset.ph; $$('[data-ph]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw();
    }));
  }
  function openPhoto(x, flags) {
    const title = x.milestone != null ? `${x.sta_m != null ? 'STA ' + fmtSta(x.sta_m) : 'Dokumentasi'} · ${x.milestone}%` : `${PHASES[x.phase] || 'Foto'} · ${fmtShort(x.taken_at)}`;
    openSheet(title, `
      <div class="lightbox">${x.url ? `<img src="${esc(x.thumb || x.url)}" alt="Foto ${esc(title)}" data-full>` : '<div class="map-off">Foto tampil saat ada sinyal</div>'}</div>
      ${flags && flags.length ? `<div class="note warn">${icon('alert', 20)}<div class="stack tight"><p class="b">Perlu dicek</p>${flags.map(f => `<p class="t14">${esc(f)}</p>`).join('')}</div></div>` : ''}
      ${['galeri', 'laptop'].includes(x.source) && !(flags && flags.length) ? `<div class="kv"><span class="sec">Asal foto</span><b>${x.source === 'laptop' ? 'Laptop' : 'Galeri'}</b></div>` : ''}
      ${x.caption ? `<div class="kv"><span class="sec">Keterangan</span><b class="right">${esc(x.caption)}</b></div>` : ''}
      <div class="kv"><span class="sec">Waktu</span><b>${fmtDateTime(x.taken_at)}</b></div>
      ${hasCoord(x) ? `<div class="kv"><span class="sec">Lokasi foto</span><a class="b link-txt mono t14" href="${gmaps(x.lat, x.lng)}" target="_blank" rel="noopener">${coordStr(x.lat, x.lng)}</a></div>` : ''}
      ${nameOf(x.created_by) ? `<div class="kv"><span class="sec">Oleh</span><b>${esc(nameOf(x.created_by))}</b></div>` : ''}
      <div class="stack top-gap">
        ${x.url && !x._pending ? `<a class="btn outline block" href="${esc(x.url)}" target="_blank" rel="noopener" download>${icon('download')}Unduh foto</a>` : ''}
        ${can.editProject() && !x._pending ? `<button class="btn ghost danger block" data-delph>${icon('trash')}Hapus foto</button>` : ''}
      </div>`, sh => {
      // Versi kecil tampil seketika; foto penuh menggantikannya setelah selesai diunduh
      const big = $('[data-full]', sh);
      if (big && x.thumb && x.thumb !== x.url) {
        const pre = new Image();
        pre.onload = () => { big.src = x.url; };
        pre.src = x.url;
      }
      const d = $('[data-delph]', sh);
      if (d) d.addEventListener('click', async () => {
        if (!confirm('Hapus foto ini secara permanen?')) return;
        try { await D.deletePhoto(x); closeSheet(); toast('Foto dihapus', 'ok'); route(); }
        catch (e) { toast(errMsg(e), 'bad'); }
      });
    });
  }

  // ------------------------------------------------------------ semua laporan
  async function viewReports(id) {
    const alive = guard();
    setView(loading());
    const [{ project: p }, { list }] = await Promise.all([D.project(id), D.reports(id), loadProfiles()]);
    if (!alive()) return;
    if (!p) { setView(`<div class="wrap narrow">${emptyState('report', 'Proyek tidak ditemukan', '', '<a class="btn primary" href="#/proyek">Ke daftar proyek</a>')}</div>`); return; }
    setView(`<div class="wrap narrow">
      ${backLink('#/proyek/' + esc(id), p.name)}
      <h1 class="t24 b head">Laporan</h1>
      ${can.addField() ? `<div class="pick-row"><a class="btn soft" href="#/catat/laporan/${esc(id)}">${icon('report', 20)}Laporan harian</a><a class="btn outline" href="#/catat/komplain/${esc(id)}">${icon('flag', 20)}Komplain</a></div>` : ''}
      ${list.length ? list.map(r => `
        <article class="card">
          <div class="card-top">
            <div class="grow"><span class="t16 b">${r.kind === 'komplain' ? 'Komplain' : 'Laporan harian'}</span><span class="t14 sec">${esc(relDay(r.report_date))}${nameOf(r.created_by) ? ' · ' + esc(nameOf(r.created_by)) : ''}</span></div>
            ${r.kind === 'komplain' ? pill({ key: 'bad', word: 'Komplain' }) : r.progress != null ? `<span class="t18 b">${r.progress}%</span>` : ''}
          </div>
          ${r.work_done ? `<p class="t16">${esc(r.work_done)}</p>` : ''}
          ${r.kind === 'harian' && r.workers != null ? `<span class="t14 sec">${r.workers} pekerja</span>` : ''}
          ${r.issues ? `<div class="note ${r.kind === 'komplain' ? 'bad' : 'warn'}">${icon('alert', 20)}<p>${esc(r.issues)}</p></div>` : ''}
          ${r._pending ? '<span class="t14 wait-txt">Belum terkirim</span>' : ''}
          ${can.editProject() && !r._pending ? `<button class="btn ghost danger sm self-start" data-delr="${esc(r.id)}">${icon('trash', 18)}Hapus</button>` : ''}
        </article>`).join('')
        : emptyState('report', 'Belum ada laporan', 'Laporan harian dan catatan komplain tampil di sini.', '')}
    </div>`);
    $$('[data-delr]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Hapus laporan ini?')) return;
      try { await D.deleteRow('daily_reports', b.dataset.delr); toast('Laporan dihapus', 'ok'); route(); }
      catch (e) { toast(errMsg(e), 'bad'); }
    }));
  }

  // ------------------------------------------------------------ CATAT (satu pintu)
  function viewCatat() {
    if (!can.addField()) { setView(`<div class="wrap narrow">${emptyState('pen', 'Peran Keluarga hanya melihat', 'Pencatatan dilakukan admin dan mandor.', '<a class="btn primary" href="#/">Ke beranda</a>')}</div>`); return; }
    const opts = [];
    if (can.survey()) opts.push(['#/catat/survei', 'pin', 'Survei lokasi baru', 'Titik GPS, klien, ukuran, foto awal', 'accent']);
    opts.push(['#/catat/dokumentasi', 'camera', 'Foto dokumentasi', 'Per STA dan tahap 0–100%, dicek kelengkapannya', '']);
    if (can.addPurchase()) opts.push(['#/catat/pembelian', 'money', 'Pembelian', 'Foto struk, rincian barang, harga', '']);
    opts.push(['#/catat/material', 'list', can.editProject() ? 'Material' : 'Material tiba', can.editProject() ? 'Kebutuhan, pengingat, tandai tiba' : 'Tandai material yang sudah sampai di lokasi', '']);
    opts.push(['#/catat/laporan', 'report', 'Laporan harian', 'Progres, jumlah pekerja, kendala', '']);
    opts.push(['#/catat/komplain', 'flag', 'Komplain klien', 'Keluhan dan rencana perbaikan', 'bad']);
    opts.push(['#/catat/foto', 'image', 'Foto lain', 'Foto bebas di luar dokumentasi wajib', '']);
    setView(`<div class="wrap narrow">
      <h1 class="t24 b head">Catat apa?</h1>
      <div class="stack">${opts.map(([h, ic, t, s, tone]) => `
        <a class="tile big ${tone}" href="${h}"><span class="tile-ic">${icon(ic, 24)}</span><span class="grow"><span class="t18 b">${t}</span><span class="t14 sec">${s}</span></span>${icon('next', 22)}</a>`).join('')}
      </div>
      <div class="note demo">${icon('cloudOff')}<p>Tanpa sinyal tetap bisa dicatat. Data terkirim otomatis saat ada sinyal.</p></div>
    </div>`);
  }

  async function viewPick(kind) {
    const alive = guard();
    if (!can.addField()) { location.hash = '#/'; return; }
    setView(loading());
    const { list } = await loadProjects();
    if (!alive()) return;
    const title = { laporan: 'Laporan harian', foto: 'Foto lain', komplain: 'Komplain klien', dokumentasi: 'Foto dokumentasi', material: 'Material' }[kind];
    const docOf = p => state.docIdx[p.id] || { total: 0, missing: 0 };
    const matOf = p => state.matIdx[p.id] || { list: [], late: 0, soon: 0, arrived: 0 };
    const matScore = p => matOf(p).late * 100 + matOf(p).soon;
    const pool = list.filter(p => kind === 'laporan' ? ['berjalan', 'komplain'].includes(p.status)
      : kind === 'komplain' ? ['berjalan', 'selesai', 'komplain'].includes(p.status)
        : kind === 'dokumentasi' ? p.status !== 'batal' && docOf(p).total > 0
          : kind === 'material' ? isActive(p) && (can.editProject() || matOf(p).list.some(m => m.status !== 'tiba'))
            : p.status !== 'batal')
      .sort(kind === 'dokumentasi' ? (a, b) => docOf(b).missing - docOf(a).missing || byUrgency(a, b)
        : kind === 'material' ? (a, b) => matScore(b) - matScore(a) || byUrgency(a, b) : byUrgency);
    const rowPill = p => {
      if (kind === 'material') {
        const mo = matOf(p), left = mo.list.filter(m => m.status !== 'tiba').length;
        return pill(mo.late ? { key: 'bad', word: `${mo.late} terlambat` } : mo.soon ? { key: 'warn', word: `${mo.soon} siapkan` } : { key: left ? 'off' : 'ok', word: left ? `${left} belum tiba` : mo.list.length ? 'Semua tiba' : 'Belum diisi' });
      }
      if (kind !== 'dokumentasi') return pill(kondisi(p));
      const d = docOf(p);
      return pill(d.missing ? { key: 'bad', word: `${d.missing} kurang` } : { key: 'ok', word: `${d.pct}%` });
    };
    setView(`<div class="wrap narrow">
      ${backLink('#/catat', 'Catat')}
      <h1 class="t24 b">${title}</h1>
      <p class="t16 sec">Pilih proyeknya.</p>
      <label class="search">${icon('search')}<span class="sr-only">Cari proyek</span><input type="search" placeholder="Cari nama proyek" data-q></label>
      <section class="card list" data-out></section>
    </div>`);
    const draw = q => {
      const rows = pool.filter(p => !q || [p.name, p.client_name, p.address].some(v => String(v || '').toLowerCase().includes(q)));
      $('[data-out]').innerHTML = rows.length ? rows.map(p => `
        <a class="row" href="${kind === 'material' ? `#/proyek/${esc(p.id)}/material` : `#/catat/${kind}/${esc(p.id)}`}"><span class="grow"><span class="t16 b clamp1">${esc(p.name)}</span><span class="t14 sec">${esc(STAGES[p.status])}${p.client_name ? ' · ' + esc(p.client_name) : ''}</span></span>${rowPill(p)}</a>`).join('')
        : `<p class="t14 sec pad-row">${kind === 'laporan' ? 'Belum ada proyek berjalan.' : 'Tidak ada proyek yang cocok.'}</p>`;
    };
    draw('');
    $('[data-q]').addEventListener('input', e => draw(e.target.value.toLowerCase()));
  }

  async function viewEntry(kind, id) {
    const alive = guard();
    if (!can.addField()) { location.hash = '#/'; return; }
    setView(loading());
    const { project: p } = await D.project(id);
    if (!alive()) return;
    if (!p) { setView(`<div class="wrap narrow">${emptyState('list', 'Proyek tidak ditemukan', '', '<a class="btn primary" href="#/catat">Kembali</a>')}</div>`); return; }
    const back = backLink('#/proyek/' + esc(p.id), p.name);
    const k = kind === 'komplain';

    if (kind === 'foto') {
      const defPhase = ['survei', 'penawaran'].includes(p.status) ? 'sebelum' : p.status === 'selesai' ? 'sesudah' : 'progres';
      setView(`<div class="wrap narrow">${back}
        <h1 class="t24 b">Foto progres</h1>
        <form class="stack" data-f novalidate>
          <div class="field"><span class="lbl">Tahap foto</span><div class="seg" role="radiogroup" aria-label="Tahap foto">${Object.entries(PHASES).map(([kk, l]) => `<button type="button" role="radio" aria-checked="${kk === defPhase}" data-ph="${kk}">${l}</button>`).join('')}</div></div>
          <div data-picker></div>
          <div class="field"><label for="cap">Keterangan (boleh kosong)</label><input id="cap" maxlength="80" placeholder="Pengecoran sisi timur"></div>
          <p class="t14 sec">Foto otomatis diberi cap tanggal, jam, alamat, dan peta kecil.</p>
          <p class="err" data-err></p>
          <button class="btn primary block" type="submit" data-sub>Simpan foto</button>
        </form></div>`);
      let phase = defPhase;
      $$('[data-ph]').forEach(b => b.addEventListener('click', () => { phase = b.dataset.ph; $$('[data-ph]').forEach(x => x.setAttribute('aria-checked', String(x === b))); picker.refresh(); }));
      const picker = photoPicker($('[data-picker]'), { stamp: () => ({ project: p, lastLine: stampLastLine(phase, $('#cap').value.trim()) }) });
      $('#cap').addEventListener('input', picker.refresh);
      $('[data-f]').addEventListener('submit', async e => {
        e.preventDefault();
        if (!picker.files.length) { $('[data-err]').textContent = 'Ambil atau pilih foto dulu.'; return; }
        const btn = $('[data-sub]'); btn.disabled = true;
        try {
          await uploadPhotos(p, picker.files, phase, $('#cap').value.trim(), (i, n) => { btn.textContent = `Memproses foto ${i} dari ${n}…`; });
          savedToast(picker.files.length > 1 ? `${picker.files.length} foto` : 'Foto');
          location.hash = '#/proyek/' + p.id + '/foto';
        } catch (ex) { $('[data-err]').textContent = errMsg(ex); btn.disabled = false; btn.textContent = 'Simpan foto'; }
      });
      return;
    }

    setView(`<div class="wrap narrow">${back}
      <h1 class="t24 b">${k ? 'Komplain klien' : 'Laporan harian'}</h1>
      <form class="stack" data-f novalidate>
        <div class="field"><label for="rd">Tanggal</label><input id="rd" type="date" value="${today()}"></div>
        ${k ? '' : `
        <div class="card flat">
          <div class="row-between"><label for="rp" class="t16 b">Progres keseluruhan</label><output class="t40 b" data-pv>${p.progress || 0}%</output></div>
          <input id="rp" type="range" min="0" max="100" step="5" value="${p.progress || 0}">
          <span class="t14 sec">Sebelumnya ${p.progress || 0}%</span>
        </div>
        <div class="field"><span class="lbl" id="wl">Jumlah pekerja hari ini</span>
          <div class="stepper" role="group" aria-labelledby="wl">
            <button type="button" class="btn outline" data-w="-1" aria-label="Kurangi">${icon('minus')}</button>
            <output class="t24 b" data-wv>0</output>
            <button type="button" class="btn outline" data-w="1" aria-label="Tambah">${icon('plus')}</button>
          </div></div>`}
        <div class="field"><label for="rt">${k ? 'Keluhan klien' : 'Pekerjaan hari ini'}</label><textarea id="rt" rows="3" placeholder="${k ? 'Genangan air di depan rumah no. 14 setelah hujan' : 'Pasangan batu sisi timur 20 m'}"></textarea></div>
        <div class="field"><label for="ri">${k ? 'Rencana perbaikan (boleh kosong)' : 'Kendala atau kebutuhan material (boleh kosong)'}</label><textarea id="ri" rows="2" placeholder="${k ? 'Cek kemiringan dan tambal ulang hari Senin' : 'Semen kurang 10 sak'}"></textarea></div>
        <div class="field"><span class="lbl">Foto (boleh kosong)</span><div data-picker></div></div>
        ${k && can.editProject() && p.status !== 'komplain' ? `<label class="check"><input type="checkbox" id="setk" checked><span>Ubah tahap proyek menjadi Komplain</span></label>` : ''}
        <p class="err" data-err></p>
        <button class="btn primary block" type="submit" data-sub>${k ? 'Simpan komplain' : 'Simpan laporan'}</button>
      </form></div>`);
    const picker = photoPicker($('[data-picker]'), { stamp: () => ({ project: p, lastLine: stampLastLine(k ? 'sesudah' : 'progres', k ? 'Komplain' : '') }) });
    const rp = $('#rp');
    if (rp) rp.addEventListener('input', () => { $('[data-pv]').textContent = rp.value + '%'; });
    let workers = 0;
    $$('[data-w]').forEach(b => b.addEventListener('click', () => { workers = Math.max(0, workers + Number(b.dataset.w)); $('[data-wv]').textContent = workers; }));
    $('[data-f]').addEventListener('submit', async e => {
      e.preventDefault();
      const text = $('#rt').value.trim();
      if (!text) { $('[data-err]').textContent = k ? 'Tulis keluhan klien dulu.' : 'Tulis pekerjaan hari ini dulu.'; $('#rt').focus(); return; }
      const btn = $('[data-sub]'); btn.disabled = true; btn.textContent = 'Menyimpan…';
      try {
        await D.addReport({
          project_id: p.id, kind: k ? 'komplain' : 'harian', report_date: $('#rd').value || today(),
          progress: rp ? Number(rp.value) : null, workers: k ? null : workers,
          work_done: text, issues: $('#ri').value.trim() || null,
        });
        const sk = $('#setk');
        if (sk && sk.checked) await D.updateProject(p.id, { status: 'komplain' });
        if (picker.files.length) await uploadPhotos(p, picker.files, k ? 'sesudah' : 'progres', k ? 'Komplain' : '', (i, n) => { btn.textContent = `Memproses foto ${i} dari ${n}…`; });
        savedToast(k ? 'Komplain' : 'Laporan');
        location.hash = '#/proyek/' + p.id;
      } catch (ex) { $('[data-err]').textContent = errMsg(ex); btn.disabled = false; btn.textContent = k ? 'Simpan komplain' : 'Simpan laporan'; }
    });
  }

  // ------------------------------------------------------------ SURVEI (3 langkah)
  function locationBlock() {
    return `
      <div id="formMap" class="map map-md"></div>
      <button type="button" class="btn primary block" data-gps>${icon('gps')}Ambil lokasi GPS</button>
      <div class="gps-status" data-gps-status aria-live="polite"></div>
      <div class="field"><label for="coord">Atau tempel koordinat / link Google Maps</label>
        <input id="coord" autocomplete="off" placeholder="-7.716512, 110.355210">
        <span class="t14 sec">Titik juga bisa dipindah dengan mengetuk peta atau menggeser penanda.</span></div>`;
  }
  function wireLocation(initial) {
    let cur = initial || null, marker = null, gps = null;
    const map = makeMap($('#formMap'));
    const place = (c, fly) => {
      if (!map) return;
      if (!marker) {
        marker = L.marker([c.lat, c.lng], { draggable: true, icon: pickIcon() }).addTo(map);
        marker.on('dragend', () => { const ll = marker.getLatLng(); set({ lat: ll.lat, lng: ll.lng, acc: null }, false); });
      } else marker.setLatLng([c.lat, c.lng]);
      if (fly) map.setView([c.lat, c.lng], Math.max(map.getZoom() || 0, 17));
    };
    // Alamat & nama lokasi terisi otomatis dari titik (bila kolomnya masih kosong dan ada sinyal)
    let geoTimer = null;
    const autofill = c => {
      clearTimeout(geoTimer);
      geoTimer = setTimeout(async () => {
        const addrEl = $('#address'), locEl = $('#location_name');
        if (!addrEl || !locEl || (addrEl.value.trim() && locEl.value.trim())) return;
        const a = await reverseGeocode(c.lat, c.lng);
        if (!a) return;
        if (!addrEl.value.trim()) addrEl.value = [a.road, a.desa, a.kecamatan, a.kabupaten].filter(Boolean).join(', ');
        if (!locEl.value.trim() && a.desa) locEl.value = a.desa;
      }, 1500);
    };
    const set = (c, fly) => {
      cur = c;
      $('#coord').value = coordStr(c.lat, c.lng);
      $('[data-gps-status]').innerHTML = gpsText(c);
      place(c, fly);
      autofill(c);
    };
    $('[data-gps-status]').innerHTML = gpsText(cur);
    if (cur) $('#coord').value = coordStr(cur.lat, cur.lng);
    if (map) {
      if (cur) { place(cur, false); map.setView([cur.lat, cur.lng], 17); } else map.setView(SLEMAN, 11);
      map.on('click', e => set({ lat: e.latlng.lat, lng: e.latlng.lng, acc: null }, false));
    }
    $('#coord').addEventListener('change', e => {
      if (!e.target.value.trim()) { cur = null; $('[data-gps-status]').innerHTML = gpsText(null); return; }
      const c = parseCoords(e.target.value);
      if (c) set(Object.assign(c, { acc: null }), true);
      else $('[data-gps-status]').innerHTML = '<span class="bad-txt t14">Format belum dikenali. Contoh: -7.716512, 110.355210. Link pendek maps.app.goo.gl dibuka dulu di Google Maps, lalu salin koordinatnya.</span>';
    });
    const btn = $('[data-gps]');
    btn.addEventListener('click', async () => {
      if (gps) { gps.stop(); return; }
      btn.innerHTML = `${icon('gps')}Mencari sinyal GPS…`;
      gps = watchGps(c => { set(c, true); btn.innerHTML = `${icon('check')}Pakai titik ini (±${Math.round(c.acc)} m)`; });
      try { const c = await gps.promise; set(c, true); toast(`Titik terkunci, akurasi ±${Math.round(c.acc)} m`, 'ok'); }
      catch (e) { toast(e.message, 'bad'); }
      gps = null;
      btn.innerHTML = `${icon('gps')}Ambil ulang lokasi GPS`;
    });
    return {
      get: () => cur,
      raw: () => $('#coord').value.trim(),
      stop: () => { if (gps) gps.stop(); },
      refresh: () => { if (map) setTimeout(() => map.invalidateSize(), 30); },
    };
  }
  function wireArea(initialTouched) {
    const L_ = $('#length_m'), W_ = $('#width_m'), A_ = $('#area_m2');
    let touched = !!initialTouched;
    A_.addEventListener('input', () => { touched = A_.value !== ''; });
    const calc = () => { const l = toNum(L_.value), w = toNum(W_.value); if (!touched && l != null && w != null) A_.value = String(Math.round(l * w * 100) / 100); };
    L_.addEventListener('input', calc); W_.addEventListener('input', calc);
  }
  const projectFields = p => `
    <div class="field"><label for="name">Nama proyek</label><input id="name" placeholder="Talud saluran irigasi Sumberadi" value="${esc(p.name || '')}"></div>
    <div class="field"><label for="work_type">Jenis pekerjaan</label><input id="work_type" list="wt" placeholder="Pilih atau ketik" value="${esc(p.work_type || '')}"><datalist id="wt">${WORK_TYPES.map(w => `<option value="${esc(w)}">`).join('')}</datalist></div>
    <div class="field"><label for="company">Perusahaan pelaksana</label><select id="company">${COMPANIES.map(c => `<option ${p.company === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
    <div class="field"><label for="client_name">Nama klien</label><input id="client_name" placeholder="Bp. Hartono" value="${esc(p.client_name || '')}"></div>
    <div class="field"><label for="client_phone">No. HP klien</label><input id="client_phone" type="tel" inputmode="tel" placeholder="0812 3456 7890" value="${esc(p.client_phone || '')}"></div>
    <div class="field"><label for="address">Alamat</label><textarea id="address" rows="2" placeholder="Jl. Kaliurang km 9, Ngaglik, Sleman">${esc(p.address || '')}</textarea></div>
    <div class="field"><label for="location_name">Nama lokasi (dusun/desa)</label><input id="location_name" placeholder="Balerante" value="${esc(p.location_name || '')}">
      <span class="t14 sec">Dicetak di cap foto. Terisi otomatis dari titik GPS bila ada sinyal.</span></div>
    <div class="trio">
      <div class="field"><label for="length_m">Panjang (m)</label><input id="length_m" inputmode="decimal" value="${p.length_m != null ? esc(p.length_m) : ''}"></div>
      <div class="field"><label for="width_m">Lebar (m)</label><input id="width_m" inputmode="decimal" value="${p.width_m != null ? esc(p.width_m) : ''}"></div>
      <div class="field"><label for="area_m2">Luas (m²)</label><input id="area_m2" inputmode="decimal" value="${p.area_m2 != null ? esc(p.area_m2) : ''}"></div>
    </div>
    <span class="t14 sec">Luas terisi otomatis dari panjang × lebar.</span>
    <div class="field"><label for="notes">Catatan survei (boleh kosong)</label><textarea id="notes" rows="3" placeholder="Kondisi lahan, akses alat berat, permintaan khusus klien">${esc(p.notes || '')}</textarea></div>`;
  const readProjectFields = () => ({
    name: $('#name').value.trim(), work_type: $('#work_type').value.trim() || null, company: $('#company').value,
    client_name: $('#client_name').value.trim() || null, client_phone: $('#client_phone').value.trim() || null,
    address: $('#address').value.trim() || null, location_name: $('#location_name').value.trim() || null, length_m: toNum($('#length_m').value), width_m: toNum($('#width_m').value),
    area_m2: toNum($('#area_m2').value), notes: $('#notes').value.trim() || null,
  });

  // Pengaturan dokumentasi foto: per STA (pekerjaan memanjang) dan tahap foto wajib
  const docFields = p => {
    const ms = Array.isArray(p.photo_milestones) ? p.photo_milestones.map(Number) : DEFAULT_MS;
    return `
      <label class="check"><input type="checkbox" id="sta_enabled" ${p.sta_enabled ? 'checked' : ''}>
        <span class="grow"><span class="t16 b">Foto per titik STA</span><span class="t14 sec">Untuk pekerjaan memanjang: jalan, talud, saluran</span></span></label>
      <div class="duo" data-sta-only>
        <div class="field"><label for="sta_start">STA awal</label><input id="sta_start" placeholder="0+000" value="${fmtSta(p.sta_start_m || 0)}"></div>
        <div class="field"><label for="sta_interval">Jarak titik (m)</label><input id="sta_interval" inputmode="decimal" value="${esc(p.sta_interval_m || 25)}"></div>
      </div>
      <span class="t14 sec" data-sta-sum></span>
      <div class="field"><span class="lbl" id="msc-l">Foto wajib di tahap progres</span>
        <div class="chips wrap-chips" role="group" aria-labelledby="msc-l">${MS_CHOICES.map(m => `<button type="button" class="chip" data-msc="${m}" aria-pressed="${ms.includes(m)}">${icon('check', 18)}${m}%</button>`).join('')}</div>
        <span class="t14 sec">Kosongkan semua bila proyek ini tidak butuh dokumentasi wajib.</span></div>`;
  };
  function wireDocFields(touched) {
    const cb = $('#sta_enabled'), wt = $('#work_type');
    let staTouched = !!touched;
    const sum = () => {
      $('[data-sta-only]').hidden = !cb.checked;
      const el = $('[data-sta-sum]');
      if (!cb.checked) { el.textContent = 'Foto wajib dicatat untuk seluruh proyek, tanpa titik STA.'; return; }
      const s = parseSta($('#sta_start').value) || 0, step = toNum($('#sta_interval').value) || 25, L = toNum($('#length_m').value);
      if (!(L > 0)) { el.textContent = 'Isi panjang pekerjaan supaya titik STA bisa dibuat.'; return; }
      const pts = staPoints({ sta_enabled: true, sta_start_m: s, sta_interval_m: step, length_m: L });
      el.textContent = `${pts.length} titik: STA ${fmtSta(pts[0])} s.d. ${fmtSta(pts[pts.length - 1])}, tiap ${num(step)} m.`;
    };
    cb.addEventListener('change', () => { staTouched = true; sum(); });
    wt.addEventListener('change', () => { if (!staTouched) { cb.checked = LINEAR_TYPES.includes(wt.value.trim()); sum(); } });
    $$('[data-msc]').forEach(b => b.addEventListener('click', () => b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'))));
    ['#sta_start', '#sta_interval', '#length_m'].forEach(s => $(s).addEventListener('input', sum));
    sum();
  }
  function readDocFields() {
    const en = $('#sta_enabled').checked;
    const step = toNum($('#sta_interval').value);
    const start = parseSta($('#sta_start').value);
    if (en && !(step > 0)) return { error: 'Jarak titik STA harus lebih dari 0 m.' };
    if (en && start == null) return { error: 'STA awal belum benar. Contoh: 0+000.' };
    if (en && !(toNum($('#length_m').value) > 0)) return { error: 'Isi panjang pekerjaan untuk membuat titik STA.' };
    return {
      sta_enabled: en, sta_start_m: start || 0, sta_interval_m: step || 25,
      photo_milestones: $$('[data-msc]').filter(b => b.getAttribute('aria-pressed') === 'true').map(b => Number(b.dataset.msc)),
    };
  }

  function viewSurvey() {
    if (!can.survey()) { setView(`<div class="wrap narrow">${emptyState('pin', 'Survei dicatat oleh admin', '', '<a class="btn primary" href="#/catat">Kembali</a>')}</div>`); return; }
    const steps = ['Lokasi', 'Proyek dan klien', 'Foto awal'];
    setView(`<div class="wrap narrow">
      ${backLink('#/catat', 'Catat')}
      <h1 class="t24 b">Survei lokasi baru</h1>
      <ol class="steps" aria-label="Langkah">${steps.map((s, i) => `<li data-si="${i}"><i></i><span>${i + 1}. ${s}</span></li>`).join('')}</ol>
      <form class="stack" data-f novalidate>
        <section class="stack" data-step="0">${locationBlock()}</section>
        <section class="stack" data-step="1" hidden>${projectFields({ company: COMPANIES[0] })}
          <section class="card stack"><h2 class="t18 b">Dokumentasi foto</h2>${docFields({ sta_enabled: false, photo_milestones: DEFAULT_MS })}</section>
        </section>
        <section class="stack" data-step="2" hidden>
          <p class="t16">Foto kondisi lahan sebelum pekerjaan. Foto otomatis diberi cap tanggal, jam, alamat, dan peta kecil.</p>
          <div data-picker></div>
        </section>
        <p class="err" data-err></p>
        <div class="stack">
          <button class="btn primary block" type="button" data-next>Lanjut${icon('arrow', 20)}</button>
          <button class="btn outline block" type="button" data-prev hidden>Kembali</button>
        </div>
      </form>
    </div>`);
    const loc = wireLocation(null);
    wireArea(false);
    wireDocFields(false);
    // Pratinjau cap foto awal: titik survei + alamat/nama lokasi dari langkah 2
    const surveyPoint = () => { const c = loc.get() || (loc.raw() ? parseCoords(loc.raw()) : null); return c ? { lat: c.lat, lng: c.lng } : null; };
    const picker = photoPicker($('[data-picker]'), {
      stamp: () => { const c = surveyPoint(); return { project: Object.assign(readProjectFields(), { lat: c ? c.lat : null, lng: c ? c.lng : null }), lastLine: stampLastLine('sebelum', ''), pos: c }; },
    });
    let step = 0;
    const show = () => {
      $$('[data-step]').forEach(s => { s.hidden = Number(s.dataset.step) !== step; });
      $$('[data-si]').forEach(li => { const i = Number(li.dataset.si); li.className = i < step ? 'done' : i === step ? 'cur' : ''; if (i === step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
      $('[data-prev]').hidden = step === 0;
      $('[data-next]').innerHTML = step === 2 ? 'Simpan survei' : `${step === 0 && !loc.get() ? 'Lanjut tanpa titik' : 'Lanjut'}${icon('arrow', 20)}`;
      $('[data-err]').textContent = '';
      if (step === 0) loc.refresh();
      if (step === 2) picker.refresh(); // alamat/nama lokasi mungkin diubah di langkah 2
      window.scrollTo(0, 0);
    };
    show();
    new MutationObserver(() => { if (step === 0) $('[data-next]').innerHTML = `${loc.get() ? 'Lanjut' : 'Lanjut tanpa titik'}${icon('arrow', 20)}`; }).observe($('[data-gps-status]'), { childList: true, subtree: true });
    $('[data-prev]').addEventListener('click', () => { step = Math.max(0, step - 1); show(); });
    $('[data-next]').addEventListener('click', async () => {
      const err = $('[data-err]');
      if (step === 0) {
        if (loc.raw() && !parseCoords(loc.raw())) { err.textContent = 'Koordinat belum benar. Perbaiki atau kosongkan.'; return; }
        loc.stop(); step = 1; show(); return;
      }
      if (step === 1) {
        if (!$('#name').value.trim()) { err.textContent = 'Isi nama proyek dulu.'; $('#name').focus(); return; }
        const dv = readDocFields();
        if (dv.error) { err.textContent = dv.error; return; }
        step = 2; show(); return;
      }
      const btn = $('[data-next]'); btn.disabled = true; btn.textContent = 'Menyimpan…';
      try {
        const c = loc.get() || (loc.raw() ? parseCoords(loc.raw()) : null);
        const data = Object.assign(readProjectFields(), readDocFields(), {
          lat: c ? c.lat : null, lng: c ? c.lng : null, gps_accuracy: c && c.acc != null ? Math.round(c.acc * 10) / 10 : null, status: 'survei',
        });
        const pid = await D.createProject(data, null);
        if (picker.files.length) {
          const saved = (await D.project(pid)).project;
          const proj = Object.assign({ id: pid, code: saved ? saved.code : null }, data);
          await uploadPhotos(proj, picker.files, 'sebelum', '', (i, n) => { btn.textContent = `Memproses foto ${i} dari ${n}…`; }, surveyPoint());
        }
        savedToast('Survei');
        location.hash = '#/proyek/' + pid;
      } catch (ex) { err.textContent = errMsg(ex); btn.disabled = false; btn.textContent = 'Simpan survei'; }
    });
  }

  // ------------------------------------------------------------ UBAH PROYEK (admin)
  async function viewEdit(id) {
    const alive = guard();
    if (!can.editProject()) { location.hash = '#/proyek/' + id; return; }
    setView(loading());
    const [{ project: p }, fin] = await Promise.all([D.project(id), D.finance()]);
    if (!alive()) return;
    if (!p) { setView(`<div class="wrap narrow">${emptyState('list', 'Proyek tidak ditemukan', '', '<a class="btn primary" href="#/proyek">Ke daftar proyek</a>')}</div>`); return; }
    const f = fin.finance.find(x => x.project_id === id);
    const contract = f ? Number(f.contract_value) || 0 : 0;
    const loc0 = hasCoord(p) ? { lat: Number(p.lat), lng: Number(p.lng), acc: p.gps_accuracy } : null;
    setView(`<div class="wrap narrow">
      ${backLink('#/proyek/' + esc(id), p.name)}
      <h1 class="t24 b">Ubah data proyek</h1>
      <form class="stack" data-f novalidate>
        <section class="card stack"><h2 class="t18 b">Lokasi</h2>${locationBlock()}</section>
        <section class="card stack"><h2 class="t18 b">Proyek dan klien</h2>${projectFields(p)}</section>
        <section class="card stack"><h2 class="t18 b">Dokumentasi foto</h2>${docFields(p)}</section>
        <section class="card stack" id="anggaran"><h2 class="t18 b">Anggaran dan jadwal</h2>
          <div class="field"><label for="contract">Anggaran total proyek</label><div class="prefix"><span>Rp</span><input id="contract" inputmode="numeric" placeholder="0" value="${fmtThousands(contract)}"></div><span class="t14 sec">Sama dengan nilai kontrak dari klien. Tidak terlihat oleh mandor.</span></div>
          <div class="field"><label for="start_date">Tanggal mulai</label><input id="start_date" type="date" value="${esc(p.start_date || '')}"></div>
          <div class="field"><label for="target_date">Target selesai</label><input id="target_date" type="date" value="${esc(p.target_date || '')}"></div>
        </section>
        <p class="err" data-err></p>
        <button class="btn primary block" type="submit" data-sub>Simpan perubahan</button>
        <a class="btn outline block" href="#/proyek/${esc(id)}">Batal</a>
      </form>
    </div>`);
    const loc = wireLocation(loc0);
    wireArea(p.area_m2 != null && toNum(p.length_m) * toNum(p.width_m) !== Number(p.area_m2));
    wireDocFields(true);
    const ct = $('#contract');
    ct.addEventListener('input', () => { const n = digits(ct.value); ct.value = n ? fmtThousands(n) : ''; });
    $('[data-f]').addEventListener('submit', async e => {
      e.preventDefault();
      loc.stop();
      const err = $('[data-err]'); err.textContent = '';
      const d = readProjectFields();
      if (!d.name) { err.textContent = 'Isi nama proyek dulu.'; $('#name').focus(); return; }
      if (loc.raw() && !parseCoords(loc.raw())) { err.textContent = 'Koordinat belum benar. Perbaiki atau kosongkan.'; return; }
      const dv = readDocFields();
      if (dv.error) { err.textContent = dv.error; return; }
      Object.assign(d, dv);
      const sd = $('#start_date').value || null, td = $('#target_date').value || null;
      if (sd && td && td < sd) { err.textContent = 'Target selesai tidak boleh sebelum tanggal mulai.'; return; }
      const c = loc.raw() ? (loc.get() || parseCoords(loc.raw())) : null;
      Object.assign(d, { lat: c ? c.lat : null, lng: c ? c.lng : null, gps_accuracy: c && c.acc != null ? Math.round(c.acc * 10) / 10 : null, start_date: sd, target_date: td });
      const btn = $('[data-sub]'); btn.disabled = true; btn.textContent = 'Menyimpan…';
      try { await D.updateProject(id, d, { contract_value: digits(ct.value) }); savedToast('Perubahan'); location.hash = '#/proyek/' + id; }
      catch (ex) { err.textContent = errMsg(ex); btn.disabled = false; btn.textContent = 'Simpan perubahan'; }
    });
  }

  // ------------------------------------------------------------ AKUN
  async function viewAccount() {
    const u = state.user;
    const { failed, pending } = await syncStatus();
    const demo = D.mode === 'demo';
    const syncWord = failed ? { key: 'bad', word: `${failed} gagal` } : pending ? { key: 'warn', word: `${pending} menunggu` } : { key: 'ok', word: 'Terkirim' };
    setView(`<div class="wrap narrow">
      <h1 class="t24 b head">Akun</h1>
      <section class="card">
        <div class="hello static"><span class="avatar">${initial(u.full_name || u.email)}</span>
          <span class="grow"><span class="t18 b">${esc(u.full_name || u.email)}</span><span class="t14 sec">${esc(ROLES[u.role] || 'Tanpa peran')}${u.email ? ' · ' + esc(u.email) : ''}</span></span></div>
      </section>
      <section class="card list">
        <a class="row" href="#/sinkron"><span class="row-ic">${icon('cloud')}</span><span class="grow t16 b">Pengiriman data</span>${pill(syncWord)}</a>
        ${can.manageTeam() ? `<a class="row" href="#/tim"><span class="row-ic">${icon('users')}</span><span class="grow t16 b">Tim dan peran</span>${icon('next', 20)}</a>` : ''}
      </section>
      <section class="card stack">
        <h2 class="t18 b" id="theme-label">Tampilan</h2>
        <div class="opt-tiles" role="radiogroup" aria-labelledby="theme-label">${THEMES.map(([k, l, ic]) => `
          <button type="button" role="radio" aria-checked="${getTheme() === k}" data-theme-opt="${k}">${icon(ic, 24)}${l}</button>`).join('')}
        </div>
        <span class="t14 sec">Terang paling jelas dibaca di bawah sinar matahari. Ikuti HP memakai pengaturan terang atau gelap di HP.</span>
      </section>
      ${demo ? `<section class="card stack">
        <h2 class="t18 b">Mode demo</h2>
        <span class="lbl">Masuk sebagai</span>
        <div class="seg" role="radiogroup" aria-label="Peran demo">${D.remote.profilesList.map(p => `<button type="button" role="radio" aria-checked="${p.id === u.id}" data-demo="${p.id}">${esc(ROLES[p.role])}</button>`).join('')}</div>
        <button class="btn outline block" data-reset>${icon('refresh', 20)}Kembalikan data contoh</button>
      </section>` : ''}
      <button class="btn ghost danger block" data-logout>${icon('logout')}Keluar</button>
    </div>`);
    $$('[data-theme-opt]').forEach(b => b.addEventListener('click', () => {
      setTheme(b.dataset.themeOpt);
      $$('[data-theme-opt]').forEach(x => x.setAttribute('aria-checked', String(x === b)));
    }));
    $$('[data-demo]').forEach(b => b.addEventListener('click', async () => {
      if (b.dataset.demo === u.id) return;
      state.user = await D.signInDemo(b.dataset.demo);
      await loadProfiles(); renderShell(); location.hash = '#/';
    }));
    const rs = $('[data-reset]');
    if (rs) rs.addEventListener('click', () => {
      if (!confirm('Kembalikan semua data demo ke data contoh awal? Data demo yang ditambahkan akan hilang.')) return;
      D.remote.reset(); toast('Data contoh dikembalikan', 'ok'); location.hash = '#/';
    });
    $('[data-logout]').addEventListener('click', async () => {
      try { await D.signOut(); } catch (e) { toast(errMsg(e), 'bad'); return; }
      state.user = null; renderLogin();
    });
  }

  async function viewTeam() {
    const alive = guard();
    if (!can.manageTeam()) { location.hash = '#/akun'; return; }
    setView(loading());
    const list = await loadProfiles();
    if (!alive()) return;
    const demo = D.mode === 'demo';
    setView(`<div class="wrap narrow">
      ${backLink('#/akun', 'Akun')}
      <h1 class="t24 b">Tim dan peran</h1>
      <section class="card list">
        <div class="row"><span class="grow"><span class="t16 b">Admin</span><span class="t14 sec">Survei, ubah proyek, keuangan, tim</span></span></div>
        <div class="row"><span class="grow"><span class="t16 b">Mandor</span><span class="t14 sec">Foto dan laporan. Tidak melihat nilai kontrak dan keuangan.</span></span></div>
        <div class="row"><span class="grow"><span class="t16 b">Keluarga</span><span class="t14 sec">Melihat semua termasuk keuangan, tanpa mengubah</span></span></div>
      </section>
      ${list.map(u => `<section class="card stack" data-u="${esc(u.id)}">
        <div class="hello static"><span class="avatar">${initial(u.full_name || u.email)}</span><span class="grow"><span class="t16 b">${esc(u.full_name || u.email)}${u.id === state.user.id ? ' (akun ini)' : ''}</span><span class="t14 sec">${esc(u.email || '')}</span></span></div>
        ${demo ? `<span class="t14 sec">Peran: ${esc(ROLES[u.role])}</span>` : `
          <div class="field"><label for="n-${esc(u.id)}">Nama</label><input id="n-${esc(u.id)}" data-name value="${esc(u.full_name || '')}"></div>
          <div class="seg" role="radiogroup" aria-label="Peran">${Object.entries(ROLES).map(([k, l]) => `<button type="button" role="radio" aria-checked="${u.role === k}" data-role="${k}" ${u.id === state.user.id ? 'disabled' : ''}>${l}</button>`).join('')}</div>
          <button class="btn soft block" data-save>Simpan</button>`}
      </section>`).join('')}
      <div class="note demo">${icon('info')}<p>${demo ? 'Di mode demo anggota tidak bisa ditambah.' : 'Anggota baru ditambahkan di dashboard Supabase: Authentication → Users → Add user, centang Auto Confirm. Anggota baru otomatis berperan Keluarga.'}</p></div>
    </div>`);
    $$('[data-u]').forEach(card => {
      let role = (list.find(x => x.id === card.dataset.u) || {}).role;
      $$('[data-role]', card).forEach(b => b.addEventListener('click', () => { role = b.dataset.role; $$('[data-role]', card).forEach(x => x.setAttribute('aria-checked', String(x === b))); }));
      const sv = $('[data-save]', card);
      if (sv) sv.addEventListener('click', async () => {
        const patch = { full_name: $('[data-name]', card).value.trim() };
        if (card.dataset.u !== state.user.id) patch.role = role;
        sv.disabled = true;
        try { await D.updateProfile(card.dataset.u, patch); toast('Tersimpan', 'ok'); await loadProfiles(); }
        catch (e) { toast(errMsg(e), 'bad'); }
        sv.disabled = false;
      });
    });
  }

  async function viewSync() {
    const alive = guard();
    const q = await D.queue();
    if (!alive()) return;
    setView(`<div class="wrap narrow">
      ${backLink('#/akun', 'Akun')}
      <h1 class="t24 b">Pengiriman data</h1>
      <p class="t16 sec">${D.online ? 'Ada sinyal internet.' : 'Tanpa sinyal. Data baru disimpan di HP dan terkirim otomatis saat ada sinyal.'}</p>
      ${q.length ? `<button class="btn primary block" data-flush>${icon('refresh')}Kirim sekarang</button>
        <section class="card list">${q.map(o => `<div class="row">
          <span class="grow"><span class="t16 b">${esc(o.label)}</span><span class="t14 ${o.failed ? 'bad-txt' : 'sec'}">${o.failed ? 'Gagal: ' + esc(o.error) : 'Menunggu dikirim'} · ${fmtDateTime(o.created_at)}</span>
          ${o.failed ? `<span class="row-actions"><button class="btn soft sm" data-retry="${o.seq}">Coba lagi</button><button class="btn ghost danger sm" data-discard="${o.seq}">Buang</button></span>` : ''}</span>
          ${pill(o.failed ? { key: 'bad', word: 'Gagal' } : { key: 'warn', word: 'Menunggu' })}
        </div>`).join('')}</section>`
        : emptyState('check', 'Semua data sudah terkirim', 'Tidak ada data yang menunggu di HP ini.', '<a class="btn primary" href="#/">Ke beranda</a>')}
    </div>`);
    const fl = $('[data-flush]');
    if (fl) fl.addEventListener('click', async () => {
      fl.disabled = true; await D.flush();
      const left = await D.queue();
      toast(left.length ? (D.online ? `${left.length} data belum terkirim` : 'Masih tanpa sinyal. Coba lagi nanti.') : 'Semua data terkirim', left.length ? 'warn' : 'ok');
      route();
    });
    $$('[data-retry]').forEach(b => b.addEventListener('click', async () => { await D.retry(+b.dataset.retry); route(); }));
    $$('[data-discard]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Buang data ini? Data tidak akan pernah terkirim.')) return;
      await D.discard(+b.dataset.discard); route();
    }));
  }

  // ------------------------------------------------------------ mulai
  let lastOnline = D.online;
  D.onChange(() => {
    updateSync();
    if (D.online && !lastOnline) toast('Sinyal kembali. Mengirim data…', 'ok');
    lastOnline = D.online;
  });
  window.addEventListener('hashchange', () => { if (state.user) route(); });

  async function start() {
    try { state.user = await D.boot(); } catch (e) { console.error(e); state.user = null; }
    if (state.user) await afterLogin(); else renderLogin();
  }
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  start();
})();
