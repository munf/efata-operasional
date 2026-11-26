/* =====================================================================
   Dashboard laptop — Efata Group
   - Pusat kendali & dasar laporan: semua yang bisa dicatat di aplikasi HP
     juga bisa ditambah, diubah, dan dihapus di sini, plus halaman proyek
     lengkap (dokumentasi STA, linimasa, laporan, material, keuangan),
     laporan proyek siap cetak/PDF, laporan keuangan per periode, dan tim.
   - Lapisan data dipakai bersama aplikasi HP (../js/store.js): Supabase atau
     mode demo, dengan aturan akses yang sama (Admin penuh; Mandor mencatat
     laporan, foto, pembelian, dan status material; Keluarga hanya melihat).
   - Mandor: nilai kontrak & pembayaran tidak pernah diambil (RLS menolak);
     pembelian yang terlihat hanya yang dicatatnya sendiri.
   Catatan: kondisi(), SHAPES, financeIndex(), fungsi dokumentasi foto
   (milestonesOf … docStatus), materialAlert()/materialStatus(), ESTIMATES,
   dan cap foto (buildStamp/stampPhoto) disalin dari app/js/app.js.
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
  const LINEAR_TYPES = ['Pengaspalan hotmix', 'Aspal penetrasi', 'Corblok / rabat beton', 'Patching & overlay', 'Pemeliharaan jalan', 'Talud', 'Irigasi', 'Drainase'];
  const STAGE_HINT = {
    survei: 'Lokasi sudah diukur', penawaran: 'Harga sudah diajukan ke klien', berjalan: 'Pekerjaan sedang dikerjakan',
    selesai: 'Pekerjaan sudah diserahkan', komplain: 'Klien mengeluhkan hasil pekerjaan', batal: 'Proyek tidak jadi dikerjakan',
  };
  const MS_CHOICES = [0, 25, 50, 75, 100];
  const UNITS = ['m³', 'rit', 'sak', 'kg', 'ton', 'liter', 'drum', 'batang', 'lembar', 'buah', 'unit', 'hari', 'jam', 'ls'];
  const MAT_STAGES = [[0, 'Sebelum mulai'], [25, 'Sebelum 25%'], [50, 'Sebelum 50%'], [75, 'Sebelum 75%']];
  const SOURCES = { kamera: 'Kamera HP', galeri: 'Galeri HP', laptop: 'Laptop' };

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
    back: '<path d="m15 5-7 7 7 7"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-8h16v8h-3M7 14h10v7H7z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
    stages: '<path d="M4 6h10M4 12h16M4 18h7"/><circle cx="17" cy="6" r="2"/><circle cx="14" cy="18" r="2"/>',
    cart: '<path d="M3 4h2l2.4 11h11L21 8H7"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>',
    upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
    calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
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
  const fmtDateTime = d => d ? new Date(d).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–';
  const fmtTime = d => d ? new Date(d).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
  const fmtDayLong = d => asDate(d).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const coordStr = (lat, lng) => `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}`;
  const digits = s => Number(String(s || '').replace(/[^\d]/g, '')) || 0;
  const fmtThousands = n => n ? Number(n).toLocaleString('id-ID') : '';
  const toNum = v => { if (v === '' || v == null) return null; const n = Number(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
  const parseSta = s => {
    s = String(s == null ? '' : s).trim();
    if (!s) return null;
    const mm = s.match(/^(\d+)\s*\+\s*(\d{1,3})$/);
    if (mm) return Number(mm[1]) * 1000 + Number(mm[2]);
    return toNum(s);
  };
  // Tanggal-jam lokal untuk <input type="datetime-local"> dan sebaliknya
  const toLocalInput = d => { const t = new Date(d); t.setMinutes(t.getMinutes() - t.getTimezoneOffset()); return t.toISOString().slice(0, 16); };
  const fromLocalInput = s => s ? new Date(s).toISOString() : null;
  const dayOf = iso => { const t = new Date(iso); t.setMinutes(t.getMinutes() - t.getTimezoneOffset()); return t.toISOString().slice(0, 10); };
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

  // Perkiraan kebutuhan material dari ukuran proyek (disalin dari app/js/app.js)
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
    if (!t) return { error: 'Belum ada rumus perkiraan untuk jenis pekerjaan ini. Isi kebutuhan material satu per satu.' };
    if (t.basis === 'luas' && !(areaOf(p) > 0)) return { error: 'Isi luas atau panjang × lebar proyek dulu (Ubah data proyek) supaya kebutuhan bisa dihitung.' };
    if (t.basis === 'panjang' && !(Number(p.length_m) > 0)) return { error: 'Isi panjang pekerjaan dulu (Ubah data proyek) supaya kebutuhan bisa dihitung.' };
    return { t };
  }

  // ------------------------------------------------------------ cap foto (disalin dari app/js/app.js)
  // Teks putih rata kanan di kanan bawah (tanggal-jam, alamat, nama lokasi, STA + tahap)
  // dan peta kecil OpenStreetMap di kiri bawah. Foto dari laptop tidak punya GPS lapangan,
  // jadi alamat & peta memakai titik proyek dan waktunya dari file / isian.
  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const stampTime = iso => {
    const d = new Date(iso), p = n => String(n).padStart(2, '0');
    return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`;
  };
  let geoChain = Promise.resolve(), geoLast = 0;
  function addrParts(a, displayName) {
    const pre = (v, word, alts) => !v ? '' : (new RegExp('^(' + alts + ')\\b', 'i').test(v) ? v : `${word} ${v}`);
    const road = a.road ? (/^(jalan|jl\.?|gang|gg\.?)(\s|$)/i.test(a.road) ? a.road : 'Jalan ' + a.road) : '';
    const desa = a.village || a.hamlet || a.suburb || a.neighbourhood || a.quarter || '';
    let kec = a.city_district || a.municipality || a.district || a.town || (a.suburb && a.suburb !== desa ? a.suburb : '') || '';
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
    const px = size / 2, py = size / 2, r = size * 0.06;
    ctx.fillStyle = '#E53935'; ctx.strokeStyle = '#8E1515'; ctx.lineWidth = Math.max(1, r * 0.18);
    ctx.beginPath(); ctx.arc(px, py - r * 1.7, r, Math.PI * 0.82, Math.PI * 2.18); ctx.lineTo(px, py); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8E1515'; ctx.beginPath(); ctx.arc(px, py - r * 1.7, r * 0.38, 0, Math.PI * 2); ctx.fill();
    const fs = Math.max(9, Math.round(size * 0.055));
    ctx.font = `600 ${fs}px sans-serif`; ctx.textBaseline = 'middle';
    const txt = '© OpenStreetMap', tw = ctx.measureText(txt).width;
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(size - tw - fs, size - fs * 1.6, tw + fs, fs * 1.6);
    ctx.fillStyle = '#333'; ctx.fillText(txt, size - tw - fs * 0.5, size - fs * 0.8);
    try { ctx.getImageData(0, 0, 1, 1); } catch (e) { return null; }
    return c;
  }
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
  // stamp = null: foto hanya diperkecil tanpa cap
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
      if (stamp) {
        const mapSize = Math.round(Math.min(w, h) * 0.3);
        const map = stamp.at ? await miniMap(stamp.at.lat, stamp.at.lng, mapSize) : null;
        if (map) ctx.drawImage(map, 0, h - mapSize);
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
      }
      return await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Gagal memproses foto')), 'image/jpeg', D.mode === 'demo' ? 0.7 : 0.82));
    } finally { URL.revokeObjectURL(url); }
  }
  function stampLastLine(phase, caption, extra) {
    if (extra && extra.milestone != null) return `${extra.sta_m != null ? 'STA ' + fmtSta(extra.sta_m) + ' · ' : ''}${extra.milestone}%`;
    return `${PHASES[phase] || phase || ''}${caption ? ' · ' + caption : ''}`.slice(0, 60);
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
    sorts: {}, q: '', stage: '', cond: '', cat: '', view: 'tabel', repKind: '',
    maps: [], page: null, routeKey: null, docIdx: {}, matIdx: {}, materials: [], events: [],
    pd: null,          // data proyek yang sedang dibuka: { id, photos, reports }
    txPeriod: 'bulan', txFrom: '', txTo: '', txKind: '', txProject: '',
  };
  const role = () => state.user && state.user.role;
  // Hak akses sama dengan aplikasi HP; database (RLS) tetap penjaga terakhir
  const can = {
    seeFinance: () => ['admin', 'viewer'].includes(role()),
    editPayments: () => role() === 'admin',
    editProject: () => role() === 'admin',
    addField: () => ['admin', 'mandor'].includes(role()),        // laporan, komplain, foto
    addPurchase: () => ['admin', 'mandor'].includes(role()),
    editData: () => role() === 'admin',                            // ubah & hapus catatan
    markMaterial: () => ['admin', 'mandor'].includes(role()),     // status dipesan / tiba
    manageTeam: () => role() === 'admin',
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
    const finOk = can.seeFinance() || can.addPurchase();
    const [pr, fin, rep, profiles, phIdx, mats, ev] = await Promise.all([
      D.projects(),
      // Mandor: hanya pembelian yang dicatatnya sendiri (nilai kontrak & pembayaran ditolak database)
      finOk ? D.finance() : Promise.resolve(null),
      D.recentReports(200),
      D.profiles().catch(() => []),
      D.photoIndex().catch(() => ({ list: [] })),     // data foto tanpa file, untuk status "Foto kurang"
      D.materials().catch(() => ({ list: [] })),      // material tanpa harga: boleh dilihat semua peran
      D.events().catch(() => ({ list: [] })),         // riwayat perubahan tahap
    ]);
    state.events = ev.list || [];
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
      $('#app').innerHTML = `<div class="login"><div class="note warn">${icon('info')}<p>Akun ini belum diberi peran. Minta Admin mengatur peran di dashboard (menu Tim) atau aplikasi HP (Akun → Tim).</p></div><button class="btn outline" data-out>${icon('logout', 20)}Keluar</button></div>`;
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
    state.user = null; state.page = null; state.routeKey = null; state.pd = null; closeModal();
    history.replaceState(null, '', location.pathname);
    renderLogin();
  }

  // ------------------------------------------------------------ masuk
  function renderLogin() {
    cleanupMaps();
    const demo = D.mode === 'demo';
    const roleText = { admin: 'Kendali penuh: menambah, mengubah, menghapus', viewer: 'Semua menu termasuk keuangan, hanya melihat', mandor: 'Laporan, foto, pembelian, dan material; tanpa nilai kontrak' };
    $('#app').innerHTML = `
      <div class="login">
        <img class="login-logo" src="../assets/logo-efata.png" alt="CV Efata Jaya Truss">
        <h1 class="t24 b">Dashboard Efata Group</h1>
        <p class="sec">Kendali semua proyek: dokumentasi per STA, linimasa, laporan, material, keuangan, dan laporan siap cetak.</p>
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
    { key: 'tim', label: 'Tim', ic: 'users', team: true },
  ];
  function renderShell() {
    const u = state.user;
    $('#app').innerHTML = `
      <div class="shell">
        <aside class="side" aria-label="Menu">
          <div class="brand"><img src="../assets/logo-efata.png" alt=""><div class="grow"><span class="t16 b">Efata Group</span><span class="t14 sec">Dashboard</span></div></div>
          <nav class="rows" style="gap:4px" aria-label="Halaman">
            ${PAGES.filter(p => (!p.fin || can.seeFinance()) && (!p.team || can.manageTeam())).map(p => `<a class="nav" href="#/${p.key}" data-nav="${p.key}">${icon(p.ic, 20)}${p.label}</a>`).join('')}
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
  // #/                         Ringkasan
  // #/proyek                   daftar proyek
  // #/proyek/<id>/<tab>        halaman proyek (tab: ringkasan, dokumentasi, linimasa, laporan, material, keuangan)
  // #/keuangan  #/lapangan  #/tim
  // #/cetak/<id>               laporan proyek siap cetak / PDF
  // #/cetak/keuangan?dari=&sampai=   laporan keuangan per periode
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, query] = h.split('?');
    const parts = path.split('/').map(decodeURIComponent);
    const qs = new URLSearchParams(query || '');
    return { page: parts[0] || '', id: parts[1] || null, tab: parts[2] || '', qs, legacy: qs.get('p') };
  }
  const projHash = (id, tab) => `#/proyek/${encodeURIComponent(id)}${tab ? '/' + tab : ''}`;

  function route() {
    if (!state.user || !$('#view')) return;
    let { page, id, legacy } = parseHash();
    // Alamat lama (#/proyek?p=<id>) dari panel samping: arahkan ke halaman proyek
    if (legacy) { history.replaceState(null, '', projHash(legacy)); ({ page, id } = parseHash()); }
    if (!PAGES.some(p => p.key === page) && page !== 'cetak') { page = ''; history.replaceState(null, '', '#/'); }
    if (page === 'keuangan' && !can.seeFinance()) {
      toast('Menu Keuangan hanya untuk Admin dan Keluarga');
      history.replaceState(null, '', '#/');
      page = '';
    }
    if (page === 'tim' && !can.manageTeam()) { history.replaceState(null, '', '#/'); page = ''; }
    const key = location.hash;
    if (key === state.routeKey && state.page === page) return;
    state.routeKey = key;
    state.page = page;
    renderPage();
  }
  function renderPage() {
    cleanupMaps();
    closeModal();
    const { page, id, tab, qs } = parseHash();
    const nav = page === 'cetak' ? (id === 'keuangan' ? 'keuangan' : 'proyek') : page;
    $$('[data-nav]').forEach(a => { if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.body.classList.toggle('print-mode', page === 'cetak');
    const v = $('#view');
    v.innerHTML = '';
    if (page === 'proyek' && id) pageProject(v, id, tab);
    else if (page === 'cetak' && id === 'keuangan') pagePrintFinance(v, qs);
    else if (page === 'cetak' && id) pagePrintProject(v, id);
    else ({ '': pageRingkasan, proyek: pageProyek, keuangan: pageKeuangan, lapangan: pageLapangan, tim: pageTim }[page] || pageRingkasan)(v);
    window.scrollTo(0, 0);
    const t = PAGES.find(p => p.key === page);
    if (!(page === 'proyek' && id) && page !== 'cetak') document.title = (t ? t.label + ' · ' : '') + 'Dashboard Efata';
  }
  const openProject = id => { location.hash = projHash(id); };

  // Ambil ulang semua data lalu gambar ulang halaman yang sedang terbuka
  async function refresh(silent) {
    try {
      await loadData();
      state.pd = null;
      state.routeKey = null;
      route();
      if (!silent) toast(state.fresh ? 'Data diperbarui' : 'Tidak ada koneksi. Menampilkan data terakhir.');
    } catch (e) { if (!silent) toast(errMsg(e)); }
  }
  // Setelah menyimpan: pesan singkat lalu data diperbarui
  async function saved(msg) {
    toast(D.online ? msg : 'Tersimpan di laptop. Terkirim otomatis saat ada internet.');
    await refresh(true);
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
        <tbody>${rows.map(r => `<tr data-id="${esc(r.id)}" tabindex="0">${o.cols.map(c => `<td class="${c.r ? 'r num' : ''} ${c.cls || ''}">${c.html(r)}</td>`).join('')}</tr>`).join('')}</tbody>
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
        // Tombol, pilihan, dan tautan di dalam baris punya aksinya sendiri
        const own = e => e.target.closest('select, button, a, input, textarea');
        tr.addEventListener('click', e => { if (!own(e)) onRow(tr.dataset.id); });
        tr.addEventListener('keydown', e => { if (!own(e) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onRow(tr.dataset.id); } });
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
      ${topBar('Proyek', `<button class="btn outline" data-csv>${icon('download', 20)}Unduh untuk Excel</button>${can.editProject() ? `<button class="btn primary sm" data-proj-new>${icon('plus', 20)}Proyek baru</button>` : ''}`)}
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
        <div class="seg cats" role="group" aria-label="Jenis pekerjaan" data-cats></div>
        <p class="t14 sec" data-count></p>
        <div id="out"></div>
      </section>
    </div>`;
    bindTop(v);

    const filtered = () => base().filter(p => !state.cat || categoryOf(p) === state.cat);
    const base = () => {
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
      const all = scoped(), b = base();
      const { n, cats } = categoryCounts(all, b);
      if (state.cat && !cats.some(c => c[0] === state.cat)) state.cat = '';
      const catBtn = (k, l, c) => `<button type="button" data-cat="${k}" aria-pressed="${state.cat === k}">${esc(l)} <span class="cnt">${c}</span></button>`;
      const cw = $('[data-cats]', v);
      cw.innerHTML = cats.length > 1 ? catBtn('', 'Semua jenis', b.length) + cats.map(([k, l]) => catBtn(k, l, n[k] || 0)).join('') : '';
      cw.hidden = cats.length < 2;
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
    $('[data-cats]', v).addEventListener('click', e => {
      const b = e.target.closest('[data-cat]');
      if (!b) return;
      state.cat = b.dataset.cat;
      draw();
    });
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
      ${topBar('Keuangan', can.editPayments() ? `<button class="btn outline" data-exp-new>${icon('cart', 20)}Catat pembelian</button><button class="btn outline" data-pay-new="">${icon('plus', 20)}Catat pembayaran klien</button>` : '')}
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
      ${txSection()}
      <section class="card"><h2 class="t18 b">Pengeluaran per kategori (semua waktu)</h2>
        ${cats.length ? `<div class="hbars">${cats.map(([k, n]) => `<div class="hbar" title="${esc(EXP_CAT[k])}: ${esc(rupiah(n))}"><span>${esc(EXP_CAT[k])}</span><div class="bar"><i style="width:${n / catMax * 100}%"></i></div><span class="v">${esc(rupiahShort(n))}</span></div>`).join('')}</div>` : '<p class="empty">Belum ada pengeluaran.</p>'}
      </section>
    </div>`;
    bindTop(v);
    bindTx(v);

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
      const show = ph.slice(0, 24);
      host.innerHTML = show.length ? `<div class="photos">${show.map((x, i) => photoTile(x, i, null, x._p.name)).join('')}</div>` : '<p class="empty">Belum ada foto.</p>';
      $$('[data-ph-i]', host).forEach(b => b.addEventListener('click', () => { const x = show[+b.dataset.phI]; openPhotoModal(x._p, x, null); }));
    }).catch(e => { const host = $('#photos', v); if (host) host.innerHTML = `<p class="empty">${esc(errMsg(e))}</p>`; });
  }

  // Aplikasi HP mengambil foto per proyek; di sini digabung untuk semua proyek.
  async function loadAllPhotos(list) {
    const res = await Promise.all(list.map(p => D.photos(p.id).then(r => r.list.map(x => Object.assign({ _p: p }, x))).catch(() => [])));
    return res.flat().sort((a, b) => String(b.taken_at).localeCompare(String(a.taken_at)));
  }

  // ------------------------------------------------------------ jendela isian (modal)
  const modalMaps = [];
  function closeModal() {
    modalMaps.splice(0).forEach(m => { try { m.remove(); } catch (e) { /* abaikan */ } });
    $$('.modal-scrim').forEach(x => x.remove());
    if (!$('.lb-scrim')) document.body.classList.remove('noscroll');
  }
  // o: { title, body, submit, wide, noFocus, onSubmit(form, fail, setLabel) → false = tetap terbuka,
  //      del: { label, confirm, run }, mount(form) }
  function modal(o) {
    closeModal();
    const box = document.createElement('div');
    box.className = 'modal-scrim';
    const foot = o.onSubmit || o.del;
    box.innerHTML = `<form class="modal card ${o.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="m-title" novalidate>
      <div class="card-h"><h2 class="t24 b grow" id="m-title">${esc(o.title)}</h2><button type="button" class="icon-btn" data-mclose aria-label="Tutup">${icon('x')}</button></div>
      <div class="m-body">${o.body}</div>
      ${foot ? `<p class="err" data-merr role="alert"></p>
      <div class="m-foot">
        ${o.del ? `<button type="button" class="btn ghost danger" data-mdel>${icon('trash', 20)}${esc(o.del.label || 'Hapus')}</button>` : ''}
        <span style="flex:1"></span>
        <button type="button" class="btn outline" data-mclose>${o.onSubmit ? 'Batal' : 'Tutup'}</button>
        ${o.onSubmit ? `<button class="btn primary" type="submit" data-msub>${esc(o.submit || 'Simpan')}</button>` : ''}
      </div>` : ''}
    </form>`;
    document.body.appendChild(box);
    document.body.classList.add('noscroll');
    const f = $('form', box), err = $('[data-merr]', box), sub = $('[data-msub]', box);
    const fail = msg => { if (err) err.textContent = msg; return false; };
    $$('[data-mclose]', box).forEach(b => b.addEventListener('click', closeModal));
    f.addEventListener('input', () => { if (err) err.textContent = ''; });
    // Uang: angka diberi titik ribuan saat diketik
    $$('[data-money]', box).forEach(i => i.addEventListener('input', () => { const n = digits(i.value); i.value = n ? fmtThousands(n) : ''; }));
    // Pilihan bersebelahan (seg): satu yang aktif per kelompok
    $$('[data-seg]', box).forEach(b => b.addEventListener('click', () => {
      $$(`[data-seg="${b.dataset.seg}"]`, box).forEach(x => { x.setAttribute('aria-pressed', String(x === b)); x.setAttribute('aria-checked', String(x === b)); });
      f.dispatchEvent(new Event('seg-change'));
    }));
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (!o.onSubmit || !sub || sub.disabled) return;
      if (err) err.textContent = '';
      const label = sub.textContent;
      sub.disabled = true; sub.textContent = 'Menyimpan…';
      try {
        const r = await o.onSubmit(f, fail, t => { sub.textContent = t; });
        if (r === false) { sub.disabled = false; sub.textContent = label; return; }
        closeModal();
      } catch (ex) { fail(errMsg(ex)); sub.disabled = false; sub.textContent = label; }
    });
    const del = $('[data-mdel]', box);
    if (del) del.addEventListener('click', async () => {
      if (!confirm(o.del.confirm)) return;
      del.disabled = true;
      try { await o.del.run(); closeModal(); }
      catch (ex) { fail(D.isNetworkError(ex) ? 'Menghapus butuh internet. Coba lagi saat ada sinyal.' : errMsg(ex)); del.disabled = false; }
    });
    if (o.mount) o.mount(f);
    if (!o.noFocus) {
      const first = $('.m-body input:not([type=hidden]):not([type=checkbox]):not([type=file]), .m-body select, .m-body textarea', box);
      if (first) first.focus();
    }
    return { box, form: f, fail };
  }
  // Potongan isian
  const kv = (k, val) => val ? `<div class="kv"><span class="sec">${esc(k)}</span><b>${val}</b></div>` : '';
  const fld = (id, label, input, hint) => `<div class="field"><label for="${id}">${label}</label>${input}${hint ? `<span class="t14 sec hint">${hint}</span>` : ''}</div>`;
  const inp = (id, v, attrs) => `<input id="${id}" type="text" value="${esc(v == null ? '' : v)}" ${attrs || ''}>`;
  const txt = (id, v, rows, attrs) => `<textarea id="${id}" rows="${rows || 3}" ${attrs || ''}>${esc(v || '')}</textarea>`;
  const sel = (id, opts, cur, attrs) => `<select id="${id}" ${attrs || ''}>${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur == null ? '' : cur) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const moneyInp = (id, v) => `<div class="prefix"><span>Rp</span><input id="${id}" inputmode="numeric" autocomplete="off" placeholder="0" value="${fmtThousands(v)}" data-money></div>`;
  const segPick = (name, opts, cur, label) => `<div class="seg" role="radiogroup" ${label ? `aria-label="${esc(label)}"` : ''}>${opts.map(([v, l]) => `<button type="button" role="radio" data-seg="${name}" data-v="${esc(v)}" aria-checked="${String(v) === String(cur)}" aria-pressed="${String(v) === String(cur)}">${esc(l)}</button>`).join('')}</div>`;
  const segVal = (f, name) => { const b = $(`[data-seg="${name}"][aria-pressed="true"]`, f); return b ? b.dataset.v : ''; };
  const fv = (f, id) => { const e = $('#' + id, f); return e ? e.value.trim() : ''; };
  const nearestPt = (pts, v) => pts.reduce((best, cur) => Math.abs(cur - v) < Math.abs(best - v) ? cur : best, pts[0]);
  const delFail = e => D.isNetworkError(e) ? 'Menghapus butuh internet. Coba lagi saat ada sinyal.' : errMsg(e);

  // ------------------------------------------------------------ foto besar
  function lightbox(url) {
    const box = document.createElement('div');
    box.className = 'lb-scrim';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Foto');
    const img = document.createElement('img');
    img.src = url; img.alt = 'Foto';
    box.appendChild(img);
    box.addEventListener('click', () => box.remove());
    document.body.appendChild(box);
  }

  // ------------------------------------------------------------ foto: lihat, ubah, hapus, unggah
  const photoLabel = x => x.milestone != null
    ? `${x.sta_m != null ? 'STA ' + fmtSta(x.sta_m) + ' · ' : ''}${x.milestone}%`
    : `${PHASES[x.phase] || 'Foto'}${x.caption ? ' · ' + x.caption : ''}`;
  const phaseFor = m => Number(m) === 0 ? 'sebelum' : Number(m) === 100 ? 'sesudah' : 'progres';
  const pdPhotos = () => (state.pd && state.pd.photos) || [];

  function photoTile(x, i, flags, projectName) {
    return `<button type="button" class="photo" data-ph-i="${i}" aria-label="Buka foto ${esc(photoLabel(x))} ${esc(fmtDateTime(x.taken_at))}">
      ${x.url ? `<img src="${esc(x.thumb || x.url)}" alt="" loading="lazy">` : '<span class="ph-off">Foto tampil saat ada sinyal</span>'}
      ${projectName ? `<span class="t14 s clamp1">${esc(projectName)}</span>` : ''}
      <span class="t14 ${projectName ? '' : 's '}clamp1">${esc(photoLabel(x))}</span>
      <span class="t14 sec clamp1">${esc(fmtDateTime(x.taken_at))}${x.source === 'laptop' ? ' · laptop' : ''}${x._pending ? ' · belum terkirim' : ''}</span>
      ${flags && flags.length ? `<span class="t14 wait-txt">${shapeSvg('warn')} Perlu dicek</span>` : ''}
    </button>`;
  }
  function bindPhotoTiles(root, p, list, flags) {
    $$('[data-ph-i]', root).forEach(b => b.addEventListener('click', () => {
      const x = list[+b.dataset.phI];
      openPhotoModal(p, x, flags ? flags[x.id] : null);
    }));
  }

  function openPhotoModal(p, x, flags) {
    const pts = staPoints(p), ms = milestonesOf(p);
    const editable = can.editData() && !x._pending;
    const staOpts = pts[0] == null ? null : [['', 'Tanpa titik STA']].concat(pts.map(pt => [String(pt), 'STA ' + fmtSta(pt)]));
    const msAll = Array.from(new Set(MS_CHOICES.concat(ms).concat(x.milestone != null ? [Number(x.milestone)] : []))).sort((a, b) => a - b);
    const msOpts = [['', 'Bukan foto dokumentasi']].concat(msAll.map(m => [String(m), m + '%']));
    modal({
      title: photoLabel(x), wide: true, noFocus: true,
      body: `<div class="ph-view">
        <div class="ph-big">${x.url ? `<img src="${esc(x.thumb || x.url)}" alt="Foto ${esc(photoLabel(x))}" data-full>` : '<div class="map-off">Foto tampil saat ada sinyal</div>'}</div>
        <div class="ph-side">
          ${flags && flags.length ? `<div class="note warn">${icon('alert', 20)}<div>${flags.map(t => `<p>${esc(t)}</p>`).join('')}</div></div>` : ''}
          <div>
            ${kv('Waktu foto', esc(fmtDateTime(x.taken_at)))}
            ${kv('Asal foto', esc(SOURCES[x.source] || x.source || ''))}
            ${kv('Dicatat oleh', esc(nameOf(x.created_by)))}
            ${hasCoord(x) ? kv('Lokasi foto', `<a class="or" href="${esc(gmaps(x.lat, x.lng))}" target="_blank" rel="noopener">${esc(coordStr(x.lat, x.lng))} ↗</a>`) : ''}
            ${x._pending ? kv('Status', 'Belum terkirim') : ''}
            ${!editable && x.caption ? kv('Keterangan', esc(x.caption)) : ''}
          </div>
          ${editable ? `<h3 class="t16 b">Ubah data foto</h3>
            <div class="grid g2 tight">
              ${staOpts ? fld('ph-sta', 'Titik STA', sel('ph-sta', staOpts, x.sta_m == null ? '' : nearestPt(pts, Number(x.sta_m)))) : ''}
              ${fld('ph-ms', 'Tahap dokumentasi', sel('ph-ms', msOpts, x.milestone == null ? '' : x.milestone))}
            </div>
            <div class="grid g2 tight">
              ${fld('ph-phase', 'Jenis foto', sel('ph-phase', Object.entries(PHASES), x.phase))}
              ${fld('ph-at', 'Waktu foto', `<input id="ph-at" type="datetime-local" value="${esc(toLocalInput(x.taken_at))}">`)}
            </div>
            ${fld('ph-cap', 'Keterangan', inp('ph-cap', x.caption, 'maxlength="80" placeholder="Boleh kosong"'))}
            <p class="t14 sec">Cap yang sudah tercetak di foto tidak ikut berubah.</p>` : ''}
          ${x.url && !x._pending ? `<a class="btn outline" href="${esc(x.url)}" target="_blank" rel="noopener" download>${icon('download', 20)}Buka / unduh foto asli</a>` : ''}
        </div></div>`,
      submit: 'Simpan perubahan',
      onSubmit: editable ? async (f, fail) => {
        const msv = $('#ph-ms', f).value;
        const patch = {
          milestone: msv === '' ? null : Number(msv),
          phase: $('#ph-phase', f).value,
          caption: fv(f, 'ph-cap') || null,
          taken_at: fromLocalInput($('#ph-at', f).value) || x.taken_at,
        };
        if (staOpts) { const s = $('#ph-sta', f).value; patch.sta_m = s === '' ? null : Number(s); }
        if (staOpts && patch.milestone != null && patch.sta_m == null) return fail('Foto dokumentasi di proyek ber-STA perlu titik STA.');
        await D.updateRow('project_photos', x.id, patch);
        await saved('Data foto diperbarui');
      } : null,
      del: can.editData() && !x._pending ? { label: 'Hapus foto', confirm: 'Hapus foto ini secara permanen? Tidak bisa dibatalkan.', run: async () => { await D.deletePhoto(x); await saved('Foto dihapus'); } } : null,
      mount: f => {
        const big = $('[data-full]', f);
        if (big && x.thumb && x.thumb !== x.url) { const pre = new Image(); pre.onload = () => { big.src = x.url; }; pre.src = x.url; }
        if (big) big.addEventListener('click', () => lightbox(x.url));
      },
    });
  }

  // Semua foto satu kotak dokumentasi (titik STA × tahap)
  function openCell(p, c, doc) {
    const label = `${c.pt == null ? 'Seluruh proyek' : 'STA ' + fmtSta(c.pt)} · ${c.m}%`;
    const list = c.photos.map(x => pdPhotos().find(y => y.id === x.id) || x).sort((a, b) => String(b.taken_at).localeCompare(String(a.taken_at)));
    modal({
      title: label, wide: true, noFocus: true,
      body: `${list.length ? `<div class="photos lg">${list.map((x, i) => photoTile(x, i, doc.flags[x.id])).join('')}</div>`
        : `<div class="note ${c.due ? 'bad' : 'demo'}">${icon(c.due ? 'alert' : 'info', 20)}<p>${c.due ? `Belum ada foto, padahal progres sudah mencapai ${c.m}%.` : 'Belum ada foto. Belum wajib karena progres belum sampai tahap ini.'}</p></div>`}
        ${can.addField() ? `<div><button type="button" class="btn outline" data-up>${icon('upload', 20)}Unggah foto ke ${esc(label)}</button></div>` : ''}`,
      mount: f => {
        bindPhotoTiles(f, p, list, doc.flags);
        const up = $('[data-up]', f);
        if (up) up.addEventListener('click', () => openUpload(p, { kind: 'doc', sta_m: c.pt, milestone: c.m }));
      },
    });
  }

  // Unggah foto dari laptop (mis. kiriman WhatsApp dari lapangan). Ditandai "laptop";
  // cap memakai titik & alamat proyek dan waktu dari file (atau diisi sendiri).
  function openUpload(p, preset) {
    preset = preset || {};
    const pts = staPoints(p), ms = milestonesOf(p), isSta = pts[0] != null;
    let kind = preset.kind || (ms.length ? 'doc' : 'lain');
    const defPhase = ['survei', 'penawaran'].includes(p.status) ? 'sebelum' : p.status === 'selesai' ? 'sesudah' : 'progres';
    let files = [];
    const jobs = new Map();   // file → { key, promise }
    modal({
      title: 'Unggah foto dari laptop', wide: true, submit: 'Simpan foto', noFocus: true,
      body: `
        <label class="drop" data-drop>
          <input type="file" id="up-f" accept="image/*" multiple class="sr-only">
          ${icon('upload')}<span class="t16 s">Pilih foto atau tarik ke sini</span><span class="t14 sec">JPG atau PNG, bisa beberapa sekaligus (maksimal 30)</span>
        </label>
        ${ms.length ? `<div class="field"><span class="lbl">Jenis foto</span>${segPick('kind', [['doc', isSta ? 'Dokumentasi per STA' : 'Dokumentasi tahap'], ['lain', 'Foto lain']], kind, 'Jenis foto')}</div>` : ''}
        <div class="grid g2 tight" data-doc>
          ${isSta ? fld('up-sta', 'Titik STA', sel('up-sta', pts.map(pt => [String(pt), 'STA ' + fmtSta(pt)]), preset.sta_m != null ? preset.sta_m : pts[0])) : ''}
          ${ms.length ? fld('up-ms', 'Tahap progres', sel('up-ms', ms.map(m => [String(m), m + '%']), preset.milestone != null ? preset.milestone : ms[0])) : ''}
        </div>
        <div class="grid g2 tight" data-lain>
          ${fld('up-phase', 'Tahap foto', sel('up-phase', Object.entries(PHASES), defPhase))}
          ${fld('up-cap', 'Keterangan', inp('up-cap', '', 'maxlength="80" placeholder="Boleh kosong"'))}
        </div>
        <div class="grid g2 tight">
          <div class="field"><span class="lbl">Waktu foto</span>${segPick('when', [['file', 'Dari file'], ['atur', 'Atur sendiri']], 'file', 'Waktu foto')}</div>
          ${fld('up-at', 'Tanggal & jam', `<input id="up-at" type="datetime-local" value="${esc(toLocalInput(new Date()))}">`)}
        </div>
        <label class="check"><input type="checkbox" id="up-stamp" checked><span class="grow"><span class="t16 s">Beri cap tanggal, alamat proyek, dan peta kecil</span><span class="t14 sec">Sama seperti foto dari HP, tetapi lokasinya titik proyek karena laptop tidak punya GPS lapangan.</span></span></label>
        <div class="thumbs" data-prev></div>
        <p class="t14 sec">Foto dari laptop ditandai "Diunggah dari laptop" di tabel dokumentasi supaya bisa dibedakan dari foto kamera HP.</p>`,
      onSubmit: async (f, fail, setLabel) => {
        if (!files.length) return fail('Pilih fotonya dulu.');
        const c = ctx(f);
        if (c.kind === 'doc' && c.milestone == null) return fail('Pilih tahap progres foto.');
        for (let i = 0; i < files.length; i++) {
          setLabel(`Memproses foto ${i + 1} dari ${files.length}…`);
          const file = files[i];
          const blob = await stamped(file, c);
          await D.addPhoto({
            project_id: p.id, source: 'laptop', lat: null, lng: null, taken_at: whenOf(file, c),
            phase: c.kind === 'doc' ? phaseFor(c.milestone) : c.phase,
            caption: c.kind === 'doc' ? null : c.caption || null,
            sta_m: c.kind === 'doc' ? c.sta_m : null,
            milestone: c.kind === 'doc' ? c.milestone : null,
          }, blob);
        }
        await saved(`${files.length} foto tersimpan`);
      },
      mount: f => {
        const show = () => {
          kind = segVal(f, 'kind') || kind;
          $('[data-doc]', f).hidden = kind !== 'doc';
          $('[data-lain]', f).hidden = kind === 'doc';
          $('#up-at', f).closest('.field').hidden = segVal(f, 'when') !== 'atur';
        };
        show();
        let tmr;
        const refreshPrev = () => { clearTimeout(tmr); tmr = setTimeout(() => drawPrev(f), 350); };
        f.addEventListener('seg-change', () => { show(); refreshPrev(); });
        f.addEventListener('input', e => { if (e.target.id !== 'up-f') refreshPrev(); });
        f.addEventListener('change', e => { if (e.target.id !== 'up-f') refreshPrev(); });
        const fi = $('#up-f', f);
        const take = list => {
          const imgs = Array.from(list || []).filter(x => /^image\//.test(x.type));
          files = files.concat(imgs).slice(0, 30);
          drawPrev(f);
        };
        fi.addEventListener('change', () => { take(fi.files); fi.value = ''; });
        const dz = $('[data-drop]', f);
        ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('on'); }));
        ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('on'); }));
        dz.addEventListener('drop', e => take(e.dataTransfer && e.dataTransfer.files));
      },
    });

    function ctx(f) {
      const k = ms.length ? (segVal(f, 'kind') || kind) : 'lain';
      const msv = $('#up-ms', f) ? $('#up-ms', f).value : '';
      const c = {
        kind: k, stamp: $('#up-stamp', f).checked,
        manual: segVal(f, 'when') === 'atur' ? fromLocalInput($('#up-at', f).value) : null,
        sta_m: isSta && $('#up-sta', f) ? Number($('#up-sta', f).value) : null,
        milestone: msv === '' ? null : Number(msv),
        phase: $('#up-phase', f).value, caption: fv(f, 'up-cap'),
      };
      c.lastLine = c.kind === 'doc' ? stampLastLine('', '', { sta_m: c.sta_m, milestone: c.milestone }) : stampLastLine(c.phase, c.caption);
      return c;
    }
    function whenOf(file, c) { return c.manual || new Date(file.lastModified || Date.now()).toISOString(); }
    // Foto bercap per file; hasil disimpan supaya pratinjau = foto yang tersimpan
    function stamped(file, c) {
      const when = whenOf(file, c);
      const key = [c.stamp, when, c.lastLine].join('|');
      const j = jobs.get(file);
      if (j && j.key === key) return j.promise;
      const promise = (c.stamp ? buildStamp(p, null, when, c.lastLine) : Promise.resolve(null)).then(s => stampPhoto(file, s));
      jobs.set(file, { key, promise });
      promise.catch(() => { if (jobs.get(file) && jobs.get(file).key === key) jobs.delete(file); });
      return promise;
    }
    function drawPrev(f) {
      const host = $('[data-prev]', f);
      if (!host) return;
      const c = ctx(f);
      host.innerHTML = files.map((file, i) => `<div class="thumb busy" data-t="${i}"><img alt="Pratinjau foto ${i + 1}"><span class="t14 sec clamp1">${esc(file.name)}</span><button type="button" class="icon-btn sm" data-rm="${i}" aria-label="Buang foto ${i + 1}">${icon('x', 18)}</button></div>`).join('');
      $$('[data-rm]', host).forEach(b => b.addEventListener('click', () => { files.splice(+b.dataset.rm, 1); drawPrev(f); }));
      files.forEach((file, i) => {
        stamped(file, c).then(blob => {
          const t = $(`[data-t="${i}"]`, host);
          if (!t || files[i] !== file) return;
          const img = $('img', t);
          if (img.dataset.u) URL.revokeObjectURL(img.dataset.u);
          img.dataset.u = URL.createObjectURL(blob); img.src = img.dataset.u;
          t.classList.remove('busy');
        }).catch(e => { const t = $(`[data-t="${i}"]`, host); if (t) { t.classList.remove('busy'); $('span', t).textContent = errMsg(e); } });
      });
    }
  }

  // ------------------------------------------------------------ kurva progres
  // Satu ukuran (0–100%): progres nyata dari laporan harian (garis biru) dan
  // rencana garis lurus dari tanggal mulai ke target (abu-abu putus-putus).
  function progressSeries(p, reports) {
    const byDay = new Map();
    reports.filter(r => r.kind === 'harian' && r.progress != null)
      .sort((a, b) => (a.report_date + (a.created_at || '')).localeCompare(b.report_date + (b.created_at || '')))
      .forEach(r => byDay.set(r.report_date, { d: r.report_date, v: Number(r.progress), r }));
    const series = Array.from(byDay.values());
    const start = p.start_date || (series[0] && series[0].d) || null;
    if (p.start_date && (!series.length || series[0].d > p.start_date)) series.unshift({ d: p.start_date, v: 0, start: true });
    return { series, start, target: p.target_date || null };
  }
  const planAt = (start, target, d) => {
    if (!start || !target) return null;
    const span = dayDiff(target, start);
    if (span <= 0) return 100;
    return Math.max(0, Math.min(100, Math.round(dayDiff(d, start) / span * 100)));
  };
  function progressChart(p, reports, o) {
    o = o || {};
    const { series, start, target } = progressSeries(p, reports);
    if (!start) return { html: `<p class="empty">Kurva muncul setelah tanggal mulai diisi atau ada laporan harian dengan progres.</p>`, bind: () => {} };
    const lastD = series.length ? series[series.length - 1].d : start;
    const live = ['berjalan', 'komplain'].includes(p.status);
    let end = [target, lastD, live ? today() : null].filter(Boolean).sort().pop();
    if (dayDiff(end, start) < 7) { const t = asDate(start); t.setDate(t.getDate() + 7); end = dayOf(t.toISOString()); }
    const W = o.w || 760, H = o.h || 280, m = { l: 48, r: 20, t: 20, b: 36 };
    const span = Math.max(1, dayDiff(end, start));
    const x = d => m.l + dayDiff(d, start) / span * (W - m.l - m.r);
    const y = v => m.t + (1 - v / 100) * (H - m.t - m.b);
    const ticksX = [];
    const nT = Math.min(6, span);
    for (let i = 0; i <= nT; i++) { const t = asDate(start); t.setDate(t.getDate() + Math.round(span * i / nT)); ticksX.push(dayOf(t.toISOString())); }
    const grid = [0, 25, 50, 75, 100].map(v => `<line class="ch-grid" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text class="ch-lbl" x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('');
    const xl = ticksX.map(d => `<text class="ch-lbl" x="${x(d)}" y="${H - 12}" text-anchor="middle">${esc(fmtShort(d))}</text>`).join('');
    const plan = target ? `<line class="ch-plan" x1="${x(start)}" y1="${y(0)}" x2="${x(target)}" y2="${y(100)}"/>` + (end > target ? `<line class="ch-plan" x1="${x(target)}" y1="${y(100)}" x2="${x(end)}" y2="${y(100)}"/>` : '') : '';
    const td = today();
    const todayLine = live && td >= start && td <= end ? `<line class="ch-today" x1="${x(td)}" x2="${x(td)}" y1="${m.t}" y2="${H - m.b}"/><text class="ch-lbl" x="${x(td) + 4}" y="${m.t + 10}">Hari ini</text>` : '';
    const path = series.map((s, i) => `${i ? 'L' : 'M'}${x(s.d).toFixed(1)},${y(s.v).toFixed(1)}`).join(' ');
    const dots = series.map(s => `<circle class="ch-dot" cx="${x(s.d).toFixed(1)}" cy="${y(s.v).toFixed(1)}" r="4"/>`).join('');
    const last = series[series.length - 1];
    const lastLbl = last && !last.start ? `<text class="ch-val" x="${Math.min(x(last.d) + 8, W - m.r - 30)}" y="${y(last.v) - 10}">${last.v}%</text>` : '';
    const desc = `Kurva progres ${p.name}: ${last ? `terakhir ${last.v}% pada ${fmtDate(last.d)}` : 'belum ada laporan'}${target ? `, target selesai ${fmtDate(target)}` : ''}.`;
    const html = `<div class="chart" data-chart>
        <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(desc)}" preserveAspectRatio="xMidYMid meet">
          ${grid}${xl}${plan}${todayLine}
          ${path ? `<path class="ch-act" d="${path}"/>` : ''}${dots}${lastLbl}
          <line class="ch-cross" data-cross x1="0" x2="0" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/>
          <rect class="ch-hit" data-hit x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/>
        </svg>
        <div class="ch-tip" data-tip hidden></div>
      </div>
      <div class="legend ch-legend"><span><i class="sw act"></i>Progres nyata (laporan harian)</span>${target ? '<span><i class="sw plan"></i>Rencana (garis lurus mulai → target)</span>' : ''}</div>
      ${o.print ? '' : `<details class="ch-table"><summary class="t14 s">Lihat angka</summary>
        ${series.filter(s => !s.start).length ? `<table class="tbl plain"><thead><tr><th>Tanggal</th><th class="r">Progres</th>${target ? '<th class="r">Rencana</th>' : ''}<th class="r">Pekerja</th></tr></thead><tbody>${series.filter(s => !s.start).map(s => `<tr><td>${esc(fmtDate(s.d))}</td><td class="r num">${s.v}%</td>${target ? `<td class="r num">${planAt(start, target, s.d)}%</td>` : ''}<td class="r num">${s.r && s.r.workers != null ? s.r.workers : '–'}</td></tr>`).join('')}</tbody></table>` : '<p class="t14 sec">Belum ada laporan harian dengan progres.</p>'}
      </details>`}`;
    const bind = root => {
      const box = $('[data-chart]', root);
      if (!box || o.print) return;
      const svg = $('svg', box), tip = $('[data-tip]', box), cross = $('[data-cross]', box), hit = $('[data-hit]', box);
      const pts = series.filter(s => !s.start);
      hit.addEventListener('mousemove', e => {
        if (!pts.length) return;
        const r = svg.getBoundingClientRect();
        const sx = (e.clientX - r.left) / r.width * W;
        const s = pts.reduce((b, c) => Math.abs(x(c.d) - sx) < Math.abs(x(b.d) - sx) ? c : b, pts[0]);
        cross.setAttribute('x1', x(s.d)); cross.setAttribute('x2', x(s.d)); cross.setAttribute('visibility', 'visible');
        const pl = planAt(start, target, s.d);
        tip.innerHTML = `<b>${esc(fmtDate(s.d))}</b><span>Progres ${s.v}%${pl != null ? ` · rencana ${pl}%` : ''}</span>${s.r && s.r.workers != null ? `<span>${s.r.workers} pekerja</span>` : ''}${s.r && s.r.work_done ? `<span class="clamp2">${esc(s.r.work_done)}</span>` : ''}`;
        tip.hidden = false;
        const px = x(s.d) / W * r.width, py = y(s.v) / H * r.height;
        tip.style.left = Math.min(Math.max(8, px + 12), r.width - 228) + 'px';
        tip.style.top = Math.max(0, py - 20) + 'px';
      });
      hit.addEventListener('mouseleave', () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
    };
    return { html, bind };
  }

  // ------------------------------------------------------------ halaman proyek
  const TABS = [['', 'Ringkasan'], ['dokumentasi', 'Dokumentasi STA'], ['linimasa', 'Linimasa'], ['laporan', 'Laporan'], ['material', 'Material'], ['keuangan', 'Keuangan']];
  async function loadProjectData(id) {
    if (state.pd && state.pd.id === id) return state.pd;
    const [ph, rep] = await Promise.all([D.photos(id), D.reports(id)]);
    state.pd = { id, photos: ph.list, reports: rep.list, fresh: ph.fresh && rep.fresh };
    return state.pd;
  }

  async function pageProject(v, id, tab) {
    const p = projById(id);
    if (!p) { v.innerHTML = `<div class="wrap"><a class="back" href="#/proyek">${icon('back', 20)}Semua proyek</a><p class="empty">Proyek tidak ditemukan. Mungkin sudah dihapus.</p></div>`; return; }
    document.title = p.name + ' · Dashboard Efata';
    const tabs = TABS.filter(([k]) => k !== 'keuangan' || can.seeFinance() || can.addPurchase())
      .map(([k, l]) => [k, k === 'keuangan' && !can.seeFinance() ? 'Pembelian' : l]);
    if (!tabs.some(([k]) => k === tab)) tab = '';
    const c = kondisi(p), d = state.docIdx[p.id], mt = state.matIdx[p.id];
    const badge = k => k === 'dokumentasi' && d && d.total ? `<span class="tab-n ${d.missing ? 'warn' : ''}">${d.have}/${d.total}</span>`
      : k === 'material' && mt && mt.list.length ? `<span class="tab-n ${mt.late ? 'bad' : mt.soon ? 'warn' : ''}">${mt.arrived}/${mt.list.length}</span>` : '';
    const sub = [p.code || 'Belum terkirim', p.company, p.work_type].filter(Boolean).join(' · ');
    const quick = [
      can.addField() && ['berjalan', 'komplain'].includes(p.status) ? `<button class="btn outline sm" data-q="laporan">${icon('report', 18)}Laporan harian</button>` : '',
      can.addField() && ['berjalan', 'selesai', 'komplain'].includes(p.status) ? `<button class="btn outline sm" data-q="komplain">${icon('flag', 18)}Komplain</button>` : '',
      can.addField() ? `<button class="btn outline sm" data-q="foto">${icon('upload', 18)}Unggah foto</button>` : '',
      can.addPurchase() ? `<button class="btn outline sm" data-q="beli">${icon('cart', 18)}Pembelian</button>` : '',
      can.editPayments() && p.status !== 'batal' ? `<button class="btn outline sm" data-q="bayar">${icon('money', 18)}Pembayaran klien</button>` : '',
      can.editProject() ? `<button class="btn outline sm" data-q="material">${icon('box', 18)}Material</button>` : '',
    ].filter(Boolean).join('');
    v.innerHTML = `<div class="wrap">
      <div class="p-head">
        <a class="back" href="#/proyek">${icon('back', 20)}Semua proyek</a>
        <div class="p-title">
          <div class="grow" style="gap:8px">
            <span class="t14 sec">${esc(sub)}</span>
            <h1 class="t24 b">${esc(p.name)}</h1>
            <div class="chips-row">${pill(c)}<span class="tag">Tahap: ${esc(STAGES[p.status] || p.status)}</span>${DEAL.includes(p.status) || p.progress ? `<span class="tag">Progres ${p.progress || 0}%</span>` : ''}${p._pending ? '<span class="tag">Belum terkirim</span>' : ''}${c.why ? `<span class="t14 sec">${esc(c.why)}</span>` : ''}</div>
          </div>
          <div class="p-actions">
            ${can.editProject() ? `<button class="btn outline" data-act="stage">${icon('stages', 20)}Ubah tahap</button><button class="btn outline" data-act="edit">${icon('pen', 20)}Ubah data</button>` : ''}
            <a class="btn outline" href="#/cetak/${encodeURIComponent(p.id)}">${icon('print', 20)}Cetak laporan</a>
            ${can.editProject() ? `<button class="icon-btn danger" data-act="del" title="Hapus proyek" aria-label="Hapus proyek">${icon('trash')}</button>` : ''}
          </div>
        </div>
        ${quick ? `<div class="quick"><span class="t14 s sec">Catat:</span>${quick}</div>` : ''}
      </div>
      <nav class="tabs" aria-label="Bagian proyek">${tabs.map(([k, l]) => `<a href="${projHash(p.id, k)}" ${k === tab ? 'aria-current="page"' : ''}>${esc(l)}${badge(k)}</a>`).join('')}</nav>
      ${state.fresh ? '' : `<div class="note warn">${icon('cloudOff')}<p>Tidak ada koneksi internet. Yang tampil adalah data terakhir yang tersimpan di laptop ini.</p></div>`}
      <div id="tab"><div class="loading"><span class="spinner"></span>Memuat data proyek…</div></div>
    </div>`;
    const on = (sel, fn) => { const b = $(sel, v); if (b) b.addEventListener('click', fn); };
    on('[data-act=stage]', () => stageForm(p));
    on('[data-act=edit]', () => projectForm(p));
    on('[data-act=del]', () => deleteProject(p));
    on('[data-q=laporan]', () => reportForm(p, null, 'harian'));
    on('[data-q=komplain]', () => reportForm(p, null, 'komplain'));
    on('[data-q=foto]', () => openUpload(p));
    on('[data-q=beli]', () => expenseForm(p.id, null));
    on('[data-q=bayar]', () => paymentForm(p.id, null));
    on('[data-q=material]', () => materialForm(p, null));

    const key = state.routeKey;
    try { await loadProjectData(id); }
    catch (e) { if (state.routeKey === key) $('#tab', v).innerHTML = `<p class="empty">${esc(errMsg(e))}</p>`; return; }
    if (state.routeKey !== key || !$('#tab', v)) return;
    const host = $('#tab', v);
    host.innerHTML = '';
    ({ '': tabRingkasan, dokumentasi: tabDok, linimasa: tabLinimasa, laporan: tabLaporan, material: tabMaterial, keuangan: tabKeuangan }[tab])(host, p);
  }

  // ---------- tab Ringkasan
  function tabRingkasan(host, p) {
    const d = state.docIdx[p.id] || docStatus(p, []), mt = state.matIdx[p.id] || materialStatus(p, []);
    const reps = state.pd.reports, ph = state.pd.photos;
    const harian = reps.filter(r => r.kind === 'harian');
    const workerDays = harian.reduce((a, r) => a + (Number(r.workers) || 0), 0);
    let tgt = '';
    if (p.target_date) {
      const left = dayDiff(p.target_date, today());
      tgt = p.status === 'berjalan' ? (left >= 0 ? `Target ${fmtDate(p.target_date)} · sisa ${left} hari` : `<span class="bad-txt">Target ${fmtDate(p.target_date)} · lewat ${-left} hari</span>`) : `Target ${fmtDate(p.target_date)}`;
    }
    const plan = planAt(p.start_date, p.target_date, today());
    const f = fOf(p.id);
    const k4 = can.seeFinance()
      ? kpi('Sisa tagihan klien', moneyBig(DEAL.includes(p.status) ? Math.max(0, f.contract - f.paid) : 0), f.contract ? `Diterima ${esc(rupiahShort(f.paid))} dari ${esc(rupiahShort(f.contract))} (${pct(f.paid, f.contract)}%)` : 'Nilai kontrak belum diisi')
      : kpi('Laporan harian', countBig(harian.length), `${workerDays} hari-orang${harian[0] ? ` · terakhir ${esc(relDay(harian[0].report_date))}` : ''}`);
    const chart = progressChart(p, reps);
    const kvs = [
      kv('Klien', esc(p.client_name || '')),
      p.client_phone ? kv('Telepon', `<a class="or" href="${esc(telHref(p.client_phone))}">${esc(p.client_phone)}</a> · <a class="or" href="${esc(waHref(p.client_phone))}" target="_blank" rel="noopener">WhatsApp</a>`) : '',
      kv('Alamat', esc(p.address || '')),
      kv('Nama lokasi', esc(p.location_name || '')),
      hasCoord(p) ? kv('Titik lokasi', `<a class="or" href="${esc(gmaps(p.lat, p.lng))}" target="_blank" rel="noopener">${esc(coordStr(p.lat, p.lng))} ↗</a>`) : kv('Titik lokasi', '<span class="wait-txt">Belum ada</span>'),
      kv('Ukuran', esc([[p.length_m ? `${num(p.length_m)} m` : '', p.width_m ? `${num(p.width_m)} m` : ''].filter(Boolean).join(' × '), p.area_m2 ? `${num(p.area_m2)} m²` : ''].filter(Boolean).join(' · '))),
      kv('Dokumentasi', esc(p.sta_enabled ? `Per STA ${fmtSta(p.sta_start_m || 0)}, tiap ${num(p.sta_interval_m || 25)} m · tahap ${milestonesOf(p).join('/')}%` : milestonesOf(p).length ? `Seluruh proyek · tahap ${milestonesOf(p).join('/')}%` : 'Tanpa foto wajib')),
      kv('Mulai', p.start_date ? esc(fmtDate(p.start_date)) : ''),
      kv('Target selesai', p.target_date ? esc(fmtDate(p.target_date)) : ''),
      kv('Dicatat', esc(`${fmtDate(p.created_at)}${nameOf(p.created_by) ? ' oleh ' + nameOf(p.created_by) : ''}`)),
      kv('Catatan', esc(p.notes || '')),
    ].join('');
    // Perlu perhatian di proyek ini
    const todo = [];
    if (['bad', 'warn'].includes(kondisi(p).key)) todo.push([kondisi(p).key, kondisi(p).word, kondisi(p).why]);
    Object.values(d.cells || {}).filter(x => x.due && !x.photos.length).slice(0, 6).forEach(x => todo.push(['bad', 'Foto kurang', `${x.pt == null ? 'Seluruh proyek' : 'STA ' + fmtSta(x.pt)} · ${x.m}%`]));
    if (d.missing > 6) todo.push(['bad', 'Foto kurang', `dan ${d.missing - 6} kotak lainnya`]);
    if (d.flagged) todo.push(['warn', 'Perlu dicek', `${d.flagged} foto dari galeri/laptop, tanpa GPS, atau lokasinya janggal`]);
    mt.alerts.filter(x => x.a.level >= 1).forEach(x => todo.push([x.a.key, x.a.word, `${x.m.name} ${num(x.m.qty)} ${x.m.unit || ''} · ${x.a.why}`]));
    const openK = reps.filter(r => r.kind === 'komplain').slice(0, 2);
    if (p.status === 'komplain') openK.forEach(r => todo.push(['bad', 'Komplain', `${fmtShort(r.report_date)} · ${r.work_done || ''}`]));
    const items = timelineItems(p).slice(0, 8);

    host.innerHTML = `<div class="stack-24">
      <div class="grid g4">
        ${kpi('Progres', `<span class="t40">${p.progress || 0}</span><span class="t18">%</span>`, `<div class="bar lg" style="margin:4px 0 8px"><i style="width:${Math.min(100, p.progress || 0)}%"></i></div>${tgt || 'Target belum diisi'}${plan != null && p.status === 'berjalan' ? ` · rencana hari ini ${plan}%` : ''}`)}
        ${kpi('Dokumentasi foto', d.total ? `<span class="t40">${d.have}</span><span class="t18">/ ${d.total} kotak</span>` : countBig(ph.length), d.total ? (d.missing ? `<span class="bad-txt">${shapeSvg('bad')} ${d.missing} wajib belum ada</span>` : `<span class="ok-txt">${shapeSvg('ok')} Lengkap sampai progres sekarang</span>`) + ` · ${ph.length} foto` : 'foto tersimpan')}
        ${kpi('Material', mt.list.length ? `<span class="t40">${mt.arrived}</span><span class="t18">/ ${mt.list.length} tiba</span>` : countBig(0), mt.late ? `<span class="bad-txt">${shapeSvg('bad')} ${mt.late} terlambat</span>` : mt.soon ? `<span class="wait-txt">${shapeSvg('warn')} ${mt.soon} perlu disiapkan</span>` : mt.list.length ? 'Tidak ada yang mendesak' : 'Belum ada daftar material')}
        ${k4}
      </div>
      <div class="grid g-map">
        <section class="card"><div class="card-h"><h2 class="t18 b">Kurva progres</h2></div>${chart.html}</section>
        <section class="card"><div class="card-h"><h2 class="t18 b">Data proyek</h2>${can.editProject() ? `<button class="btn ghost sm" data-edit>${icon('pen', 18)}Ubah</button>` : ''}</div><div>${kvs}</div></section>
      </div>
      <div class="grid g2">
        <section class="card"><div class="card-h"><h2 class="t18 b">Perlu perhatian</h2><span class="t14 sec">${todo.length}</span></div>
          ${todo.length ? `<div class="rows">${todo.map(([k, w, why]) => `<div class="row"><span>${pill({ key: k, word: w })}</span><span class="t14 grow" style="align-self:center">${esc(why)}</span></div>`).join('')}</div>` : `<p class="empty">${shapeSvg('ok', 14)} Tidak ada yang perlu ditangani.</p>`}
        </section>
        <section class="card"><div class="card-h"><h2 class="t18 b">Kejadian terbaru</h2><a class="t14 s or" href="${projHash(p.id, 'linimasa')}">Lihat linimasa</a></div>
          ${items.length ? `<ol class="tl compact">${items.map(it => tlItem(it, true)).join('')}</ol>` : '<p class="empty">Belum ada kejadian.</p>'}
        </section>
      </div>
      <section class="card"><div class="card-h"><h2 class="t18 b">Peta lokasi & titik foto</h2><span class="t14 sec">Titik biru: lokasi foto ber-GPS</span></div><div class="map" id="pmap"></div></section>
    </div>`;
    chart.bind(host);
    const e = $('[data-edit]', host); if (e) e.addEventListener('click', () => projectForm(p));
    bindTimeline(host, p, items);
    const map = makeMap($('#pmap', host));
    if (map) {
      const pts = [];
      if (hasCoord(p)) { L.marker([p.lat, p.lng], { icon: markerIcon(kondisi(p).key), title: p.name }).addTo(map).bindPopup(esc(p.name)); pts.push([p.lat, p.lng]); }
      ph.filter(hasCoord).forEach(x => {
        L.circleMarker([x.lat, x.lng], { radius: 6, color: '#fff', weight: 2, fillColor: '#0A47A8', fillOpacity: 1 }).addTo(map)
          .bindTooltip(`${photoLabel(x)} · ${fmtDateTime(x.taken_at)}`).on('click', () => openPhotoModal(p, x, (docStatus(p, ph).flags || {})[x.id]));
        pts.push([x.lat, x.lng]);
      });
      if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 17 }); else map.setView(SLEMAN, 11);
    }
  }

  // ---------- tab Dokumentasi STA (titik STA × tahap progres, foto kecil di tiap kotak)
  const CELL_WORD = { ok: 'Ada', warn: 'Perlu dicek', bad: 'Kurang', off: 'Belum waktunya' };
  function cellInfo(c, doc) {
    const list = c.photos.map(x => pdPhotos().find(y => y.id === x.id) || x).sort((a, b) => String(b.taken_at).localeCompare(String(a.taken_at)));
    const flagged = list.some(x => doc.flags[x.id]);
    const st = list.length ? (flagged ? 'warn' : 'ok') : (c.due ? 'bad' : 'off');
    return { list, st, latest: list[0] || null };
  }
  const staLabel = pt => pt == null ? 'Seluruh proyek' : 'STA ' + fmtSta(pt);
  function docLegend() {
    return `<div class="legend"><span>${shapeSvg('ok')}Ada</span><span>${shapeSvg('warn')}Perlu dicek</span><span>${shapeSvg('bad')}Kurang (sudah wajib)</span><span>${shapeSvg('off')}Belum waktunya</span></div>`;
  }
  function tabDok(host, p) {
    const ph = pdPhotos();
    const doc = docStatus(p, ph);
    const others = ph.filter(x => x.milestone == null);
    let phaseF = '';
    const grid = doc.ms.length ? `<div class="tbl-wrap"><table class="sta-grid">
        <thead><tr><th scope="col">${doc.pts[0] == null ? '' : 'Titik'}</th>${doc.ms.map(m => `<th scope="col">${m}%</th>`).join('')}<th scope="col" class="r">Lengkap</th></tr></thead>
        <tbody>${doc.pts.map(pt => {
          const cells = doc.ms.map(m => doc.cells[cellKey(pt, m)]);
          const have = cells.filter(c => c.photos.length).length;
          return `<tr><th scope="row">${esc(staLabel(pt))}</th>${cells.map(c => {
            const ci = cellInfo(c, doc);
            const lbl = `${staLabel(pt)} ${c.m}%: ${ci.list.length ? ci.list.length + ' foto' : CELL_WORD[ci.st]}`;
            return `<td><button type="button" class="cell ${ci.st}" data-cell="${cellKey(pt, c.m)}" aria-label="${esc(lbl)}">
              ${ci.latest && ci.latest.url ? `<img src="${esc(ci.latest.thumb || ci.latest.url)}" alt="" loading="lazy">` : `<span class="cell-empty">${shapeSvg(ci.st, 18)}</span>`}
              <span class="cell-foot">${shapeSvg(ci.st)}<span>${ci.list.length ? `${ci.list.length} foto · ${esc(fmtShort(ci.latest.taken_at))}` : CELL_WORD[ci.st]}</span></span>
            </button></td>`;
          }).join('')}<td class="r num s">${have}/${cells.length}</td></tr>`;
        }).join('')}</tbody></table></div>`
      : `<div class="note demo">${icon('info', 20)}<p>Proyek ini belum memakai foto wajib per tahap progres. Atur lewat Ubah data → Dokumentasi foto.</p></div>`;
    host.innerHTML = `<div class="stack-24">
      <section class="card">
        <div class="card-h"><h2 class="t18 b">Dokumentasi per ${doc.pts[0] == null ? 'tahap progres' : 'titik STA dan tahap progres'}</h2>
          ${can.addField() ? `<button class="btn outline" data-up>${icon('upload', 20)}Unggah foto</button>` : ''}</div>
        ${doc.ms.length ? `<div class="doc-sum">
          <span class="t24 b num">${doc.have}/${doc.total}</span><span class="t14 sec">kotak terisi${doc.pts[0] == null ? '' : ` · ${doc.pts.length} titik STA × ${doc.ms.length} tahap`}</span>
          <div class="bar lg" style="flex:1;min-width:160px"><i style="width:${doc.pct}%"></i></div>
          ${doc.missing ? `<span class="t14 bad-txt s">${shapeSvg('bad')} ${doc.missing} wajib belum ada</span>` : `<span class="t14 ok-txt s">${shapeSvg('ok')} Lengkap sampai progres ${p.progress || 0}%</span>`}
          ${doc.flagged ? `<span class="t14 wait-txt s">${shapeSvg('warn')} ${doc.flagged} perlu dicek</span>` : ''}
        </div>${docLegend()}` : ''}
        ${grid}
        ${doc.ms.length ? '<p class="t14 sec">Klik kotak untuk melihat semua fotonya, mengubah data foto, atau mengunggah foto ke kotak itu.</p>' : ''}
      </section>
      <section class="card">
        <div class="card-h"><h2 class="t18 b">Foto lain</h2><span class="t14 sec">${others.length} foto di luar dokumentasi wajib</span>
          <div class="seg" role="group" aria-label="Saring tahap foto">${[['', 'Semua'], ...Object.entries(PHASES)].map(([k, l]) => `<button type="button" data-pf="${k}" aria-pressed="${k === ''}">${l}</button>`).join('')}</div></div>
        <div data-others></div>
      </section>
    </div>`;
    $$('[data-cell]', host).forEach(b => b.addEventListener('click', () => openCell(p, doc.cells[b.dataset.cell], doc)));
    const up = $('[data-up]', host); if (up) up.addEventListener('click', () => openUpload(p));
    const drawOthers = () => {
      const list = others.filter(x => !phaseF || x.phase === phaseF);
      const box = $('[data-others]', host);
      box.innerHTML = list.length ? `<div class="photos">${list.map((x, i) => photoTile(x, i, null)).join('')}</div>` : '<p class="empty">Belum ada foto.</p>';
      bindPhotoTiles(box, p, list, doc.flags);
    };
    $$('[data-pf]', host).forEach(b => b.addEventListener('click', () => { phaseF = b.dataset.pf; $$('[data-pf]', host).forEach(x => x.setAttribute('aria-pressed', String(x === b))); drawOthers(); }));
    drawOthers();
  }

  // ---------- linimasa: semua kejadian proyek berurutan waktu
  const TL_TYPES = { tahap: ['Tahap', 'stages'], foto: ['Foto', 'image'], laporan: ['Laporan', 'report'], komplain: ['Komplain', 'flag'], material: ['Material', 'box'], uang: ['Keuangan', 'money'] };
  const atOf = d => String(d).length === 10 ? d + 'T12:00:00' : d;
  const dayKey = d => String(d).length === 10 ? d : dayOf(d);
  function timelineItems(p) {
    const items = [];
    const push = o => items.push(Object.assign({ sort: new Date(atOf(o.at)).getTime(), day: dayKey(o.at) }, o));
    push({ at: p.created_at, type: 'tahap', title: 'Proyek dicatat', sub: nameOf(p.created_by) ? 'oleh ' + nameOf(p.created_by) : '' });
    state.events.filter(e => e.project_id === p.id).forEach(e => push({
      at: e.at, type: 'tahap', title: `Tahap ${e.from_status ? STAGES[e.from_status] + ' → ' : ''}${STAGES[e.to_status] || e.to_status}`,
      sub: [nameOf(e.by) ? 'oleh ' + nameOf(e.by) : '', e._pending ? 'belum terkirim' : ''].filter(Boolean).join(' · '),
    }));
    // Foto dikelompokkan per hari + tahap supaya linimasa tetap ringkas; titik STA-nya disebutkan
    const groups = new Map();
    pdPhotos().forEach(x => {
      const k = dayOf(x.taken_at) + '|' + (x.milestone != null ? 'm' + x.milestone : 'p' + x.phase);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(x);
    });
    groups.forEach(list => {
      list.sort((a, b) => (Number(a.sta_m) || 0) - (Number(b.sta_m) || 0) || String(b.taken_at).localeCompare(String(a.taken_at)));
      const x0 = list[0];
      const stas = Array.from(new Set(list.filter(x => x.sta_m != null).map(x => Number(x.sta_m))));
      const staTxt = stas.length ? ' · STA ' + stas.slice(0, 4).map(fmtSta).join(', ') + (stas.length > 4 ? ` +${stas.length - 4} titik` : '') : '';
      const title = x0.milestone != null ? `${list.length} foto dokumentasi ${x0.milestone}%${staTxt}` : `${list.length} foto ${(PHASES[x0.phase] || '').toLowerCase()}${list.length === 1 && x0.caption ? ' · ' + x0.caption : ''}`;
      push({ at: list.reduce((a, x) => String(x.taken_at) > a ? String(x.taken_at) : a, ''), type: 'foto', title, photos: list, stas,
        sub: Array.from(new Set(list.map(x => nameOf(x.created_by)).filter(Boolean))).join(', ') + (list.some(x => x.source === 'laptop') ? ' · ada dari laptop' : '') });
    });
    (state.pd ? state.pd.reports : []).forEach(r => {
      const at = r.created_at && dayOf(r.created_at) === r.report_date ? r.created_at : r.report_date;
      push({ at, type: r.kind === 'komplain' ? 'komplain' : 'laporan', rep: r,
        title: r.kind === 'komplain' ? 'Komplain klien' : `Laporan harian${r.progress != null ? ` · progres ${r.progress}%` : ''}${r.workers != null ? ` · ${r.workers} pekerja` : ''}`,
        sub: [nameOf(r.created_by) ? 'oleh ' + nameOf(r.created_by) : '', r._pending ? 'belum terkirim' : ''].filter(Boolean).join(' · '),
        body: [r.work_done, r.issues ? `${r.kind === 'komplain' ? 'Rencana' : 'Kendala'}: ${r.issues}` : ''].filter(Boolean) });
    });
    (state.materials || []).filter(m => m.project_id === p.id && m.status === 'tiba' && m.arrived_at).forEach(m => push({
      at: m.arrived_at, type: 'material', title: `Material tiba: ${m.name} ${num(m.qty)} ${m.unit || ''}`, sub: nameOf(m.arrived_by) ? 'ditandai ' + nameOf(m.arrived_by) : '', mat: m,
    }));
    if (state.fin) {
      if (can.seeFinance()) state.fin.payments.filter(x => x.project_id === p.id).forEach(x => push({
        at: x.paid_at, type: 'uang', pay: x, title: `Pembayaran ${PAY_KIND[x.kind] || x.kind} diterima`, amount: '+' + rupiahShort(x.amount), sub: x.notes || '',
      }));
      state.fin.expenses.filter(x => x.project_id === p.id).forEach(x => push({
        at: x.spent_at, type: 'uang', exp: x, title: `Pembelian: ${x.description || EXP_CAT[x.category] || ''}`, amount: '−' + rupiahShort(x.amount),
        sub: [EXP_CAT[x.category], x.supplier, nameOf(x.created_by) ? 'oleh ' + nameOf(x.created_by) : ''].filter(Boolean).join(' · '),
      }));
    }
    return items.sort((a, b) => b.sort - a.sort);
  }
  function tlItem(it, compact) {
    const [, ic] = TL_TYPES[it.type];
    const time = String(it.at).length > 10 && !String(it.at).endsWith('T12:00:00') ? fmtTime(it.at) : '';
    const edit = (it.rep && can.editData()) || (it.pay && can.editPayments()) || (it.exp && can.editData());
    return `<li class="tl-it t-${it.type}" data-tl="${esc(it.id || '')}">
      <span class="tl-ic">${icon(ic, 18)}</span>
      <div class="grow" style="gap:4px">
        <div class="tl-top"><span class="t16 s">${esc(it.title)}</span>${it.amount ? `<span class="t16 s num">${esc(it.amount)}</span>` : ''}</div>
        <span class="t14 sec">${compact ? esc(relDay(it.day)) + (time ? ' ' + time : '') : time}${it.sub ? (compact || time ? ' · ' : '') + esc(it.sub) : ''}</span>
        ${!compact && it.body ? it.body.map(b => `<span class="t14">${esc(b)}</span>`).join('') : ''}
        ${it.photos ? `<div class="tl-ph">${it.photos.slice(0, compact ? 4 : 8).map((x, i) => `<button type="button" data-tlp="${i}" aria-label="Buka foto ${i + 1}">${x.url ? `<img src="${esc(x.thumb || x.url)}" alt="" loading="lazy">` : ''}</button>`).join('')}${it.photos.length > (compact ? 4 : 8) ? `<span class="t14 sec">+${it.photos.length - (compact ? 4 : 8)}</span>` : ''}</div>` : ''}
      </div>
      ${edit && !compact ? `<button type="button" class="icon-btn sm" data-tle aria-label="Ubah">${icon('pen', 18)}</button>` : ''}
    </li>`;
  }
  function bindTimeline(root, p, items) {
    $$('.tl-it', root).forEach((li, i) => {
      const it = items[i];
      if (!it) return;
      $$('[data-tlp]', li).forEach(b => b.addEventListener('click', () => {
        const x = it.photos[+b.dataset.tlp];
        openPhotoModal(p, x, docStatus(p, pdPhotos()).flags[x.id]);
      }));
      const e = $('[data-tle]', li);
      if (e) e.addEventListener('click', () => {
        if (it.rep) reportForm(p, it.rep);
        else if (it.pay) paymentForm(p.id, it.pay);
        else if (it.exp) expenseForm(p.id, it.exp);
      });
    });
  }
  function tabLinimasa(host, p) {
    const all = timelineItems(p);
    const pts = staPoints(p);
    const types = Object.entries(TL_TYPES).filter(([k]) => all.some(it => it.type === k));
    const f = { type: '', sta: '', from: '', to: '' };
    host.innerHTML = `<section class="card">
      <div class="filters">
        <div class="seg" role="group" aria-label="Jenis kejadian">${[['', 'Semua'], ...types.map(([k, [l]]) => [k, l])].map(([k, l]) => `<button type="button" data-tt="${k}" aria-pressed="${k === ''}">${l} <span class="sec">${k ? all.filter(it => it.type === k).length : all.length}</span></button>`).join('')}</div>
        ${pts[0] != null ? `<label class="sr-only" for="tl-sta">Titik STA</label><select id="tl-sta"><option value="">Semua titik STA</option>${pts.map(pt => `<option value="${pt}">Foto STA ${fmtSta(pt)}</option>`).join('')}</select>` : ''}
        <span class="range"><label class="t14 s sec" for="tl-from">Dari</label><input id="tl-from" type="date"><label class="t14 s sec" for="tl-to">sampai</label><input id="tl-to" type="date"></span>
      </div>
      <div data-tl-out></div>
    </section>`;
    const draw = () => {
      const list = all.filter(it => (!f.type || it.type === f.type)
        && (!f.sta || (it.type === 'foto' && it.stas.some(s => nearestPt(pts, s) === Number(f.sta))))
        && (!f.from || it.day >= f.from) && (!f.to || it.day <= f.to));
      const out = $('[data-tl-out]', host);
      if (!list.length) { out.innerHTML = '<p class="empty">Tidak ada kejadian yang cocok dengan saringan.</p>'; return; }
      const days = [];
      list.forEach(it => { const last = days[days.length - 1]; if (last && last.day === it.day) last.items.push(it); else days.push({ day: it.day, items: [it] }); });
      out.innerHTML = days.map(dd => `<section class="tl-day"><h3 class="t16 b">${esc(fmtDayLong(dd.day))}</h3><ol class="tl">${dd.items.map(it => tlItem(it, false)).join('')}</ol></section>`).join('');
      $$('.tl', out).forEach((ol, i) => bindTimeline(ol, p, days[i].items));
    };
    $$('[data-tt]', host).forEach(b => b.addEventListener('click', () => { f.type = b.dataset.tt; $$('[data-tt]', host).forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw(); }));
    const s = $('#tl-sta', host); if (s) s.addEventListener('change', () => { f.sta = s.value; if (f.sta) { f.type = 'foto'; $$('[data-tt]', host).forEach(x => x.setAttribute('aria-pressed', String(x.dataset.tt === 'foto'))); } draw(); });
    $('#tl-from', host).addEventListener('change', e => { f.from = e.target.value; draw(); });
    $('#tl-to', host).addEventListener('change', e => { f.to = e.target.value; draw(); });
    draw();
  }

  // ---------- tab Laporan (harian & komplain)
  function tabLaporan(host, p) {
    const reps = state.pd.reports;
    const harian = reps.filter(r => r.kind === 'harian');
    const wd = harian.reduce((a, r) => a + (Number(r.workers) || 0), 0);
    let kind = '';
    host.innerHTML = `<div class="stack-24">
      <div class="grid g4">
        ${kpi('Laporan harian', countBig(harian.length), harian[0] ? `Terakhir ${esc(relDay(harian[0].report_date))}` : 'Belum ada')}
        ${kpi('Hari-orang kerja', countBig(wd), harian.length ? `Rata-rata ${Math.round(wd / harian.length * 10) / 10} pekerja per laporan` : '')}
        ${kpi('Komplain', countBig(reps.filter(r => r.kind === 'komplain').length), p.status === 'komplain' ? '<span class="bad-txt">Proyek di tahap komplain</span>' : 'Catatan keluhan klien')}
        ${kpi('Progres sekarang', `<span class="t40">${p.progress || 0}</span><span class="t18">%</span>`, 'Mengikuti laporan harian terbaru')}
      </div>
      <section class="card">
        <div class="card-h"><h2 class="t18 b">Semua laporan</h2>
          <div class="seg" role="group" aria-label="Jenis laporan">${[['', 'Semua'], ['harian', 'Harian'], ['komplain', 'Komplain']].map(([k, l]) => `<button type="button" data-rk="${k}" aria-pressed="${k === ''}">${l}</button>`).join('')}</div>
          ${can.addField() ? `<button class="btn outline" data-new="harian">${icon('plus', 20)}Laporan harian</button><button class="btn outline" data-new="komplain">${icon('plus', 20)}Komplain</button>` : ''}
        </div>
        <div data-rt></div>
        ${can.editData() ? '<p class="t14 sec">Klik baris untuk mengubah atau menghapus laporan.</p>' : ''}
      </section>
    </div>`;
    const draw = () => {
      const rows = reps.filter(r => !kind || r.kind === kind);
      sortableTable($('[data-rt]', host), {
        id: 'p-rep', rows, defaultSort: { key: 'date', dir: -1 }, empty: 'Belum ada laporan.',
        rowTitle: can.editData() ? 'Ubah laporan' : 'Lihat laporan',
        onRow: rid => { const r = reps.find(x => x.id === rid); if (r) reportForm(p, r); },
        cols: [
          { key: 'date', label: 'Tanggal', cls: 'nw', val: r => r.report_date + (r.created_at || ''), html: r => esc(fmtDate(r.report_date)) },
          { key: 'kind', label: 'Jenis', cls: 'nw', val: r => r.kind, html: r => r.kind === 'komplain' ? pill({ key: 'bad', word: 'Komplain' }) : 'Harian' },
          { key: 'prog', label: 'Progres', r: true, desc: true, val: r => r.progress, html: r => r.progress != null ? r.progress + '%' : '–' },
          { key: 'w', label: 'Pekerja', r: true, desc: true, val: r => r.workers, html: r => r.workers != null ? r.workers : '–' },
          { key: 'done', label: 'Pekerjaan / keluhan', cls: 'wide', val: r => r.work_done || '', html: r => `<span class="clamp2">${esc(r.work_done || '')}</span>` },
          { key: 'iss', label: 'Kendala / rencana', cls: 'wide', val: r => r.issues || '', html: r => `<span class="clamp2">${esc(r.issues || '')}</span>` },
          { key: 'by', label: 'Oleh', cls: 'nw', val: r => nameOf(r.created_by), html: r => esc(nameOf(r.created_by)) + (r._pending ? ' <span class="sec">· belum terkirim</span>' : '') },
        ],
      });
    };
    $$('[data-rk]', host).forEach(b => b.addEventListener('click', () => { kind = b.dataset.rk; $$('[data-rk]', host).forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw(); }));
    $$('[data-new]', host).forEach(b => b.addEventListener('click', () => reportForm(p, null, b.dataset.new)));
    draw();
  }

  function reportForm(p, r, kind) {
    const k = (r ? r.kind : kind) === 'komplain';
    const editable = !r || (can.editData() && !r._pending);
    const ro = editable ? '' : 'disabled';
    modal({
      title: r ? (k ? 'Komplain klien' : 'Laporan harian') + ' · ' + fmtDate(r.report_date) : (k ? 'Catat komplain klien' : 'Catat laporan harian'),
      submit: r ? 'Simpan perubahan' : (k ? 'Simpan komplain' : 'Simpan laporan'),
      body: `<p class="t14 sec">${esc(p.name)}${r && nameOf(r.created_by) ? ' · dicatat ' + esc(nameOf(r.created_by)) : ''}</p>
        <div class="grid g3 tight">
          ${fld('r-d', 'Tanggal', `<input id="r-d" type="date" value="${esc(r ? r.report_date : today())}" max="${today()}" ${ro}>`)}
          ${k ? '' : fld('r-p', 'Progres keseluruhan (%)', `<input id="r-p" type="number" min="0" max="100" step="1" value="${r ? (r.progress != null ? r.progress : '') : (p.progress || 0)}" ${ro}>`, r ? '' : `Sebelumnya ${p.progress || 0}%`)}
          ${k ? '' : fld('r-w', 'Jumlah pekerja', `<input id="r-w" type="number" min="0" max="500" step="1" value="${r ? (r.workers != null ? r.workers : '') : ''}" ${ro}>`)}
        </div>
        ${fld('r-t', k ? 'Keluhan klien' : 'Pekerjaan hari itu', txt('r-t', r ? r.work_done : '', 3, `${ro} placeholder="${k ? 'Genangan air di depan rumah no. 14 setelah hujan' : 'Pasangan batu sisi timur 20 m'}"`))}
        ${fld('r-i', k ? 'Rencana perbaikan (boleh kosong)' : 'Kendala atau kebutuhan (boleh kosong)', txt('r-i', r ? r.issues : '', 2, ro))}
        ${!r && k && can.editProject() && p.status !== 'komplain' ? `<label class="check"><input type="checkbox" id="r-setk" checked><span>Ubah tahap proyek menjadi Komplain</span></label>` : ''}
        ${!r ? '<p class="t14 sec">Foto bisa ditambahkan lewat Unggah foto.</p>' : ''}
        ${!editable ? '<p class="t14 sec">Hanya Admin yang bisa mengubah laporan yang sudah tersimpan.</p>' : ''}`,
      onSubmit: editable ? async (f, fail) => {
        const text = fv(f, 'r-t');
        if (!text) return fail(k ? 'Tulis keluhan klien dulu.' : 'Tulis pekerjaannya dulu.');
        const d = fv(f, 'r-d') || today();
        const prog = k ? null : toNum(fv(f, 'r-p'));
        if (prog != null && (prog < 0 || prog > 100)) return fail('Progres harus 0 sampai 100.');
        const w = k ? null : toNum(fv(f, 'r-w'));
        const data = { report_date: d, work_done: text, issues: fv(f, 'r-i') || null };
        if (!k) Object.assign(data, { progress: prog == null ? null : Math.round(prog), workers: w == null ? null : Math.round(w) });
        if (r) await D.updateRow('daily_reports', r.id, data);
        else {
          await D.addReport(Object.assign({ project_id: p.id, kind: k ? 'komplain' : 'harian', progress: null, workers: null }, data));
          const sk = $('#r-setk', f);
          if (sk && sk.checked) await D.updateProject(p.id, { status: 'komplain' });
        }
        await saved(r ? 'Laporan diperbarui' : (k ? 'Komplain tersimpan' : 'Laporan tersimpan'));
      } : null,
      del: r && can.editData() && !r._pending ? { label: 'Hapus laporan', confirm: `Hapus ${k ? 'komplain' : 'laporan'} tanggal ${fmtDate(r.report_date)}? Tidak bisa dibatalkan.`, run: async () => { await D.deleteRow('daily_reports', r.id); await saved('Laporan dihapus'); } } : null,
    });
  }

  // ---------- material
  const matSchedule = m => [m.needed_date ? `dibutuhkan ${fmtShort(m.needed_date)}` : '', m.needed_stage != null && m.needed_stage !== '' ? stageText(m.needed_stage) : ''].filter(Boolean).join(' · ') || 'Belum ada jadwal';
  function matRow(m, a, p) {
    const meta = [a.why || matSchedule(m), m.status !== 'tiba' ? MAT_STATUS[m.status] : '', m.supplier ? `pemasok ${m.supplier}` : ''].filter(Boolean);
    const inner = `<span class="grow" style="gap:4px">
        <span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${pill(a)}<span class="t16 s">${esc(m.name)}</span><span class="t16 num">${esc(num(m.qty))} ${esc(m.unit || '')}</span>${m.estimated ? '<span class="tag" title="Jumlah dihitung otomatis dari ukuran proyek">perkiraan</span>' : ''}</span>
        ${p ? `<span class="t14 s clamp1">${esc(p.name)}</span>` : ''}
        <span class="t14 sec">${esc(meta.join(' · '))}</span>
        ${m.notes ? `<span class="t14">${esc(m.notes)}</span>` : ''}
      </span>`;
    return p ? `<a class="row" href="${projHash(p.id, 'material')}">${inner}${icon('next', 20)}</a>` : `<div class="row">${inner}</div>`;
  }
  // Lintas proyek: material yang terlambat (level 2) lalu yang perlu disiapkan (level 1)
  function matPrepCard(list) {
    const items = [];
    list.forEach(p => { const ms = state.matIdx[p.id]; if (ms) ms.alerts.forEach(x => { if (x.a.level >= 1) items.push({ p, ...x }); }); });
    items.sort((x, y) => y.a.level - x.a.level || byUrgency(x.p, y.p) || String(x.m.needed_date || '9').localeCompare(String(y.m.needed_date || '9')));
    const late = items.filter(x => x.a.level === 2).length;
    return `<section class="card"><div class="card-h"><h2 class="t18 b">Siapkan material</h2><span class="t14 sec">${late ? `${late} terlambat · ` : ''}${items.length - late} perlu disiapkan</span></div>
      ${items.length ? `<div class="rows">${items.map(x => matRow(x.m, x.a, x.p)).join('')}</div>` : `<p class="empty">${shapeSvg('ok', 14)} Tidak ada material yang perlu disiapkan saat ini.</p>`}
    </section>`;
  }
  function tabMaterial(host, p) {
    const ms = state.matIdx[p.id] || materialStatus(p, []);
    host.innerHTML = `<section class="card">
      <div class="card-h"><h2 class="t18 b">Kebutuhan material</h2>
        <span class="t14 sec">${ms.list.length ? `${ms.arrived} dari ${ms.list.length} tiba${ms.late ? ` · ${ms.late} terlambat` : ''}${ms.soon ? ` · ${ms.soon} perlu disiapkan` : ''}` : ''}</span>
        ${ms.list.length ? `<button class="btn ghost" data-wa>${icon('chat', 20)}Kirim daftar ke WhatsApp</button>` : ''}
        ${can.editProject() ? `<button class="btn outline" data-est>${icon('calc', 20)}Hitung perkiraan</button><button class="btn outline" data-add>${icon('plus', 20)}Tambah material</button>` : ''}
      </div>
      <div data-mt></div>
      <p class="t14 sec">${can.markMaterial() ? 'Ubah status langsung di kolom Status. ' : ''}${can.editProject() ? 'Klik nama material untuk mengubah atau menghapus. ' : ''}Pembelian dengan nama barang yang sama otomatis menandai material "Dipesan".</p>
    </section>`;
    sortableTable($('[data-mt]', host), {
      id: 'p-mat', rows: ms.alerts.map(x => Object.assign({ id: x.m.id }, x)), defaultSort: { key: 'alert', dir: -1 }, empty: 'Belum ada daftar material.',
      onRow: mid => { if (!can.editProject()) return; const m = ms.list.find(x => x.id === mid); if (m) materialForm(p, m); },
      rowTitle: can.editProject() ? 'Ubah material' : '',
      cols: [
        { key: 'name', label: 'Material', cls: 'name', val: x => x.m.name, html: x => `<div class="grow"><span class="s">${esc(x.m.name)}</span>${x.m.estimated ? '<span class="t14 sec">perkiraan otomatis</span>' : ''}</div>` },
        { key: 'qty', label: 'Jumlah', r: true, val: x => Number(x.m.qty) || 0, html: x => `${esc(num(x.m.qty))} ${esc(x.m.unit || '')}` },
        { key: 'need', label: 'Dibutuhkan', cls: 'nw', val: x => x.m.needed_date || (x.m.needed_stage != null ? 'z' + String(x.m.needed_stage).padStart(3, '0') : null), html: x => esc(matSchedule(x.m)) },
        { key: 'alert', label: 'Pengingat', cls: 'nw', val: x => x.a.level, html: x => pill(x.a) },
        { key: 'status', label: 'Status', cls: 'nw', val: x => ['belum', 'dipesan', 'tiba'].indexOf(x.m.status),
          html: x => can.markMaterial() && !x.m._pending ? `<select class="sm" data-ms="${esc(x.m.id)}" aria-label="Status ${esc(x.m.name)}">${Object.entries(MAT_STATUS).map(([k, l]) => `<option value="${k}" ${x.m.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>` : esc(MAT_STATUS[x.m.status] || x.m.status) },
        { key: 'sup', label: 'Pemasok', val: x => x.m.supplier || '', html: x => esc(x.m.supplier || '') },
        { key: 'note', label: 'Catatan', cls: 'wide', val: x => x.m.notes || '', html: x => `<span class="clamp2">${esc(x.m.notes || (x.m.status === 'tiba' ? x.a.why : ''))}</span>` },
      ],
    });
    // Status langsung dari tabel (tidak membuka formulir)
    host.addEventListener('change', async e => {
      const s = e.target.closest('[data-ms]');
      if (!s) return;
      const patch = { status: s.value };
      if (s.value === 'tiba') Object.assign(patch, { arrived_at: nowIsoD(), arrived_by: state.user.id });
      else Object.assign(patch, { arrived_at: null, arrived_by: null });
      s.disabled = true;
      try { await D.updateMaterial(s.dataset.ms, patch); await saved(`Status: ${MAT_STATUS[s.value]}`); }
      catch (ex) { toast(errMsg(ex)); s.disabled = false; }
    });
    const on = (q, fn) => { const b = $(q, host); if (b) b.addEventListener('click', fn); };
    on('[data-add]', () => materialForm(p, null));
    on('[data-est]', () => openEstimate(p, ms.list));
    on('[data-wa]', () => shareMaterials(p, ms.list));
  }
  const nowIsoD = () => new Date().toISOString();
  function shareMaterials(p, list) {
    const lines = [`*Kebutuhan material — ${p.name}*`, p.address ? `Alamat: ${p.address}` : '', hasCoord(p) ? `Lokasi: ${gmaps(p.lat, p.lng)}` : '', '',
      ...list.map(m => `- ${m.name}: ${num(m.qty)} ${m.unit || ''} (${MAT_STATUS[m.status]})${m.needed_date ? `, dibutuhkan ${fmtDate(m.needed_date)}` : ''}`)].filter((l, i) => l !== '' || i === 3);
    window.open('https://wa.me/?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
  }
  function materialForm(p, m) {
    modal({
      title: m ? 'Ubah material' : 'Tambah material', submit: m ? 'Simpan perubahan' : 'Tambah',
      body: `<p class="t14 sec">${esc(p.name)}</p>
        ${fld('m-n', 'Nama barang', inp('m-n', m ? m.name : '', 'maxlength="80" list="m-cat" placeholder="Semen 50 kg"') + `<datalist id="m-cat">${['Aspal hotmix', 'Aspal emulsi (tack coat)', 'Aspal drum', 'Batu split', 'Batu kali', 'Pasir', 'Sirtu', 'Semen 50 kg', 'Besi beton', 'Paving block', 'Baja ringan C75', 'Reng baja ringan', 'Solar'].map(x => `<option value="${esc(x)}">`).join('')}</datalist>`)}
        <div class="grid g2 tight">
          ${fld('m-q', 'Jumlah', inp('m-q', m ? m.qty : '', 'inputmode="decimal"'))}
          ${fld('m-u', 'Satuan', sel('m-u', UNITS.map(u => [u, u]).concat(m && m.unit && !UNITS.includes(m.unit) ? [[m.unit, m.unit]] : []), m ? m.unit : 'sak'))}
        </div>
        <div class="grid g3 tight">
          ${fld('m-d', 'Dibutuhkan tanggal', `<input id="m-d" type="date" value="${esc(m && m.needed_date ? m.needed_date : '')}">`)}
          ${fld('m-s', 'Atau pada tahap', sel('m-s', [['', 'Tidak ditentukan']].concat(MAT_STAGES.map(([s, l]) => [String(s), l])), m && m.needed_stage != null ? m.needed_stage : ''))}
          ${fld('m-l', 'Ingatkan (hari sebelumnya)', `<input id="m-l" type="number" min="0" max="60" value="${m && m.lead_days != null ? m.lead_days : 3}">`)}
        </div>
        <div class="grid g2 tight">
          ${fld('m-st', 'Status', sel('m-st', Object.entries(MAT_STATUS), m ? m.status : 'belum'))}
          ${fld('m-sup', 'Pemasok (boleh kosong)', inp('m-sup', m ? m.supplier : '', 'maxlength="80"'))}
        </div>
        ${fld('m-nt', 'Catatan (boleh kosong)', inp('m-nt', m ? m.notes : '', 'maxlength="200"'))}`,
      onSubmit: async (f, fail) => {
        const name = fv(f, 'm-n'), qty = toNum(fv(f, 'm-q'));
        if (!name) return fail('Isi nama barangnya.');
        if (!(qty > 0)) return fail('Isi jumlah lebih dari 0.');
        const st = $('#m-st', f).value, stg = $('#m-s', f).value;
        const data = {
          name, qty, unit: $('#m-u', f).value, needed_date: fv(f, 'm-d') || null, needed_stage: stg === '' ? null : Number(stg),
          lead_days: Math.max(0, Math.min(60, Math.round(toNum(fv(f, 'm-l')) || 0))), status: st, supplier: fv(f, 'm-sup') || null, notes: fv(f, 'm-nt') || null,
        };
        if (st === 'tiba' && (!m || m.status !== 'tiba')) Object.assign(data, { arrived_at: nowIsoD(), arrived_by: state.user.id });
        if (st !== 'tiba' && m && m.status === 'tiba') Object.assign(data, { arrived_at: null, arrived_by: null });
        if (m) await D.updateMaterial(m.id, data);
        else await D.addMaterial(Object.assign({ project_id: p.id, estimated: false }, data));
        await saved(m ? 'Material diperbarui' : 'Material ditambahkan');
      },
      del: m && can.editData() && !m._pending ? { label: 'Hapus material', confirm: `Hapus ${m.name} dari daftar?`, run: async () => { await D.deleteRow('project_materials', m.id); await saved('Material dihapus'); } } : null,
    });
  }
  function openEstimate(p, existing) {
    const r = estimateFor(p);
    if (r.error) { modal({ title: 'Hitung perkiraan', body: `<div class="note warn">${icon('alert', 20)}<p>${esc(r.error)}</p></div>` }); return; }
    const t = r.t;
    const basis = t.basis === 'luas' ? `Luas ${num(areaOf(p))} m²` : `Panjang ${num(p.length_m)} m${p.width_m ? ` · lebar ${num(p.width_m)} m` : ''}`;
    const have = new Set(existing.map(m => String(m.name).toLowerCase()));
    let items = [];
    modal({
      title: 'Hitung perkiraan material', submit: 'Tambahkan ke daftar',
      body: `<p class="t16">${esc(p.work_type)} · ${esc(basis)}</p>
        ${t.params.length ? `<div class="grid g2 tight">${t.params.map(([k, l, d, u]) => fld('ep-' + k, `${esc(l)} (${esc(u)})`, `<input id="ep-${k}" data-ep="${k}" inputmode="decimal" value="${d}">`)).join('')}</div>` : ''}
        <div class="rows" data-res></div>
        <div class="grid g2 tight">
          ${fld('e-s', 'Dibutuhkan pada tahap', sel('e-s', MAT_STAGES.map(([s, l]) => [String(s), l]), 0))}
          ${fld('e-d', 'Dibutuhkan tanggal (boleh kosong)', `<input id="e-d" type="date" value="${esc(p.start_date || '')}">`)}
        </div>
        <div class="note demo">${icon('info', 20)}<p>Angka perkiraan dengan cadangan 5%. Jumlah bisa diubah lagi setelah disimpan.</p></div>`,
      mount: f => {
        const calc = () => {
          const v = {};
          t.params.forEach(([k, , d]) => { const n = toNum($(`[data-ep="${k}"]`, f).value); v[k] = n > 0 ? n : d; });
          items = t.calc(p, v).map(([name, q, unit]) => ({ name, unit, qty: roundQty(q, unit), dup: have.has(name.toLowerCase()) }));
          $('[data-res]', f).innerHTML = items.map((it, i) => `<label class="row check"><input type="checkbox" data-ei="${i}" ${it.dup ? '' : 'checked'}>
            <span class="grow"><span class="t16 s">${esc(it.name)}</span><span class="t14 sec">${it.dup ? 'Sudah ada di daftar' : 'Perkiraan'}</span></span><b class="t16 num">${esc(num(it.qty, 1))} ${esc(it.unit)}</b></label>`).join('');
        };
        calc();
        $$('[data-ep]', f).forEach(i => i.addEventListener('input', calc));
      },
      onSubmit: async (f, fail) => {
        const chosen = items.filter((it, i) => $(`[data-ei="${i}"]`, f).checked && it.qty > 0);
        if (!chosen.length) return fail('Pilih minimal satu barang.');
        for (const it of chosen) {
          await D.addMaterial({ project_id: p.id, name: it.name, qty: it.qty, unit: it.unit, needed_stage: Number($('#e-s', f).value), needed_date: fv(f, 'e-d') || null, lead_days: 3, status: 'belum', estimated: true });
        }
        await saved(`${chosen.length} material ditambahkan`);
      },
    });
  }

  // ---------- tab Keuangan proyek (Admin & Keluarga); Mandor: pembelian yang dicatatnya sendiri
  function tabKeuangan(host, p) {
    const fin = state.fin || { payments: [], expenses: [] };
    const pays = fin.payments.filter(x => x.project_id === p.id);
    const exps = fin.expenses.filter(x => x.project_id === p.id);
    if (!can.seeFinance()) {
      host.innerHTML = `<section class="card"><div class="card-h"><h2 class="t18 b">Pembelian yang Anda catat</h2><button class="btn outline" data-ex-new>${icon('plus', 20)}Catat pembelian</button></div><div data-et></div></section>`;
      expTable($('[data-et]', host), exps, p);
      $('[data-ex-new]', host).addEventListener('click', () => expenseForm(p.id, null));
      return;
    }
    const f = fOf(p.id), deal = DEAL.includes(p.status), due = Math.max(0, f.contract - f.paid);
    const cat = {};
    exps.forEach(x => { cat[x.category] = (cat[x.category] || 0) + (Number(x.amount) || 0); });
    const cats = Object.keys(EXP_CAT).map(k => [k, cat[k] || 0]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    const catMax = Math.max(1, ...cats.map(x => x[1]));
    host.innerHTML = `<div class="stack-24">
      <div class="grid g3">
        ${kpi('Nilai kontrak (anggaran total)', moneyBig(f.contract), can.editPayments() ? `<button class="btn ghost sm" data-ct>${icon('pen', 18)}Ubah nilai kontrak</button>` : (f.contract ? '' : 'Belum diisi'))}
        ${kpi('Sudah diterima', moneyBig(f.paid), f.contract ? `${pct(f.paid, f.contract)}% dari nilai kontrak` : '')}
        ${kpi('Sisa tagihan', moneyBig(deal ? due : 0), deal ? (due ? 'Belum lunas' : 'Lunas') : 'Proyek belum deal')}
        ${kpi('Pengeluaran', moneyBig(f.spent), `${exps.length} catatan pembelian`)}
        ${kpi('Perkiraan laba', moneyBig(f.contract - f.spent), f.contract ? `Margin ${pct(f.contract - f.spent, f.contract)}% · kontrak − pengeluaran` : 'Isi nilai kontrak dulu')}
        ${kpi('Arus kas', moneyBig(f.paid - f.spent), 'Uang diterima − pengeluaran')}
      </div>
      <section class="card"><div class="card-h"><h2 class="t18 b">Pembayaran klien</h2>${can.editPayments() ? `<button class="btn outline" data-pay-new="${esc(p.id)}">${icon('plus', 20)}Catat pembayaran</button>` : ''}</div><div data-pt></div></section>
      <div class="grid g-map">
        <section class="card"><div class="card-h"><h2 class="t18 b">Pengeluaran / pembelian</h2>${can.addPurchase() ? `<button class="btn outline" data-ex-new>${icon('plus', 20)}Catat pembelian</button>` : ''}</div><div data-et></div></section>
        <section class="card"><h2 class="t18 b">Per kategori</h2>${cats.length ? `<div class="hbars">${cats.map(([k, n]) => `<div class="hbar" title="${esc(EXP_CAT[k])}: ${esc(rupiah(n))}"><span>${esc(EXP_CAT[k])}</span><div class="bar"><i style="width:${n / catMax * 100}%"></i></div><span class="v">${esc(rupiahShort(n))}</span></div>`).join('')}</div>` : '<p class="empty">Belum ada pengeluaran.</p>'}</section>
      </div>
    </div>`;
    sortableTable($('[data-pt]', host), {
      id: 'p-pay', rows: pays, defaultSort: { key: 'date', dir: -1 }, empty: 'Belum ada pembayaran tercatat.',
      onRow: id => paymentForm(p.id, pays.find(x => x.id === id)), rowTitle: can.editPayments() ? 'Ubah pembayaran' : '',
      foot: pays.length ? { amount: esc(rupiah(f.paid)) } : null,
      cols: [
        { key: 'date', label: 'Tanggal', cls: 'nw', val: x => x.paid_at, html: x => esc(fmtDate(x.paid_at)) },
        { key: 'kind', label: 'Jenis', val: x => x.kind, html: x => esc(PAY_KIND[x.kind] || x.kind) },
        { key: 'notes', label: 'Catatan', cls: 'wide', val: x => x.notes || '', html: x => esc(x.notes || '') + (x._pending ? ' <span class="sec">· belum terkirim</span>' : '') },
        { key: 'amount', label: 'Jumlah', r: true, desc: true, val: x => Number(x.amount), html: x => `<span class="ok-txt s">+${esc(rupiah(x.amount))}</span>` },
      ],
    });
    expTable($('[data-et]', host), exps, p);
    const ct = $('[data-ct]', host); if (ct) ct.addEventListener('click', () => contractForm(p));
    const en = $('[data-ex-new]', host); if (en) en.addEventListener('click', () => expenseForm(p.id, null));
  }
  function expTable(el, exps, p) {
    sortableTable(el, {
      id: 'p-exp', rows: exps, defaultSort: { key: 'date', dir: -1 }, empty: 'Belum ada pembelian tercatat.',
      onRow: id => expenseForm(p ? p.id : null, exps.find(x => x.id === id)), rowTitle: can.editData() ? 'Ubah pembelian' : 'Lihat pembelian',
      foot: exps.length ? { amount: esc(rupiah(exps.reduce((a, x) => a + (Number(x.amount) || 0), 0))) } : null,
      cols: [
        { key: 'date', label: 'Tanggal', cls: 'nw', val: x => x.spent_at, html: x => esc(fmtDate(x.spent_at)) },
        { key: 'desc', label: 'Uraian', cls: 'wide', val: x => x.description || '', html: x => `<div class="grow"><span class="s clamp1">${esc(x.description || EXP_CAT[x.category] || '')}</span><span class="t14 sec clamp1">${esc([x.supplier, nameOf(x.created_by)].filter(Boolean).join(' · '))}${x._pending ? ' · belum terkirim' : ''}</span></div>` },
        { key: 'cat', label: 'Kategori', val: x => x.category, html: x => esc(EXP_CAT[x.category] || x.category) },
        { key: 'pm', label: 'Bayar', cls: 'nw', val: x => x.payment_method || '', html: x => esc([PAY_METHOD[x.payment_method], FUND[x.fund_source]].filter(Boolean).join(' · ')) },
        { key: 'rc', label: 'Struk', val: x => x.receipt_path || x._receiptUrl ? 1 : 0, html: x => x.receipt_path || x._receiptUrl ? (can.seeFinance() ? `<button type="button" class="btn ghost sm" data-rc="${esc(x.id)}">${icon('image', 18)}Lihat</button>` : 'Ada') : '<span class="sec">–</span>' },
        { key: 'amount', label: 'Jumlah', r: true, desc: true, val: x => Number(x.amount), html: x => `−${esc(rupiah(x.amount))}` },
      ],
    });
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-rc]');
      if (!b) return;
      const x = exps.find(y => y.id === b.dataset.rc);
      try { const u = await D.receiptUrl(x); if (u) lightbox(u); else toast('Struk belum bisa dibuka. Coba lagi saat ada internet.'); }
      catch (ex) { toast(errMsg(ex)); }
    }, true);
  }

  function contractForm(p) {
    const f0 = fOf(p.id);
    modal({
      title: 'Nilai kontrak', submit: 'Simpan',
      body: `<p class="t14 sec">${esc(p.name)}</p>${fld('ct-v', 'Nilai kontrak (anggaran total proyek)', moneyInp('ct-v', f0.contract), 'Tidak terlihat oleh mandor.')}`,
      onSubmit: async f => { await D.updateProject(p.id, {}, { contract_value: digits($('#ct-v', f).value) }); await saved('Nilai kontrak tersimpan'); },
    });
  }

  // ---------- pembayaran klien (Admin): catat, ubah, hapus
  function paymentForm(presetPid, x) {
    if (!can.editPayments()) { if (x) modal({ title: 'Pembayaran', body: `${kv('Jenis', esc(PAY_KIND[x.kind] || x.kind))}${kv('Jumlah', esc(rupiah(x.amount)))}${kv('Tanggal', esc(fmtDate(x.paid_at)))}${kv('Catatan', esc(x.notes || ''))}` }); return; }
    const opts = state.projects.filter(p => p.status !== 'batal' || (x && p.id === x.project_id))
      .sort((a, b) => (DEAL.includes(b.status) - DEAL.includes(a.status)) || a.name.localeCompare(b.name, 'id'));
    const dueOf = p => Math.max(0, fOf(p.id).contract - fOf(p.id).paid);
    const pid0 = x ? x.project_id : presetPid;
    modal({
      title: x ? 'Ubah pembayaran klien' : 'Catat pembayaran klien', submit: x ? 'Simpan perubahan' : 'Simpan pembayaran',
      body: `${fld('pf-p', 'Proyek', sel('pf-p', [['', 'Pilih proyek']].concat(opts.map(p => [p.id, p.name + (fOf(p.id).contract ? ` · sisa ${rupiahShort(dueOf(p))}` : '')])), pid0))}
        <span class="t14 sec" data-pf-info></span>
        <div class="field"><span class="lbl">Jenis</span>${segPick('pk', Object.entries(PAY_KIND), x ? x.kind : 'termin', 'Jenis pembayaran')}</div>
        <div class="grid g2 tight">
          ${fld('pf-a', 'Jumlah', moneyInp('pf-a', x ? x.amount : ''))}
          ${fld('pf-d', 'Tanggal diterima', `<input id="pf-d" type="date" value="${esc(x ? x.paid_at : today())}" max="${today()}">`)}
        </div>
        ${fld('pf-n', 'Catatan', inp('pf-n', x ? x.notes : '', 'maxlength="200" placeholder="Transfer BCA, termin ke-2"'))}`,
      mount: f => {
        const sel = $('#pf-p', f), amt = $('#pf-a', f), info = $('[data-pf-info]', f);
        const show = () => {
          const p = projById(sel.value);
          if (!p) { info.textContent = ''; return; }
          const fx = fOf(p.id);
          info.textContent = fx.contract ? `Nilai kontrak ${rupiah(fx.contract)} · sudah diterima ${rupiah(fx.paid)} · sisa ${rupiah(dueOf(p))}` : 'Nilai kontrak proyek ini belum diisi.';
          if (!x && fx.contract && dueOf(p) > 0 && segVal(f, 'pk') === 'pelunasan' && !digits(amt.value)) amt.value = fmtThousands(dueOf(p));
        };
        sel.addEventListener('change', () => { delete f.dataset.over; show(); });
        amt.addEventListener('input', () => { delete f.dataset.over; });
        f.addEventListener('seg-change', show);
        show();
      },
      onSubmit: async (f, fail) => {
        const p = projById($('#pf-p', f).value), amount = digits($('#pf-a', f).value), date = fv(f, 'pf-d');
        if (!p) return fail('Pilih proyeknya dulu.');
        if (!amount) return fail('Isi jumlah pembayaran.');
        if (!date) return fail('Isi tanggal pembayaran diterima.');
        const due = dueOf(p) + (x && x.project_id === p.id ? Number(x.amount) || 0 : 0);
        if (fOf(p.id).contract && amount > due && !f.dataset.over) {
          f.dataset.over = '1';
          return fail(`Jumlah ini melebihi sisa tagihan (${rupiah(due)}). Tekan Simpan sekali lagi bila memang benar.`);
        }
        const data = { project_id: p.id, kind: segVal(f, 'pk') || 'termin', amount, paid_at: date, notes: fv(f, 'pf-n') || null };
        if (x) await D.updateRow('payments', x.id, data); else await D.addPayment(data);
        await saved(`Pembayaran ${rupiahShort(amount)} tersimpan`);
      },
      del: x && !x._pending ? { label: 'Hapus pembayaran', confirm: `Hapus pembayaran ${PAY_KIND[x.kind] || x.kind} ${rupiah(x.amount)} (${fmtDate(x.paid_at)})? Tidak bisa dibatalkan.`, run: async () => { await D.deleteRow('payments', x.id); await saved('Pembayaran dihapus'); } } : null,
    });
  }

  // ---------- pembelian / pengeluaran: Admin & Mandor mencatat; Admin mengubah & menghapus
  function expenseForm(presetPid, x) {
    const editable = !x || (can.editData() && !x._pending);
    if (!editable) {
      modal({ title: 'Pembelian', body: `${kv('Uraian', esc(x.description || ''))}${kv('Proyek', esc(x.project_id ? (projById(x.project_id) || {}).name || '' : 'Umum / kantor'))}${kv('Kategori', esc(EXP_CAT[x.category] || x.category))}${kv('Toko', esc(x.supplier || ''))}${kv('Tanggal', esc(fmtDate(x.spent_at)))}${kv('Jumlah', esc(rupiah(x.amount)))}${(x.items || []).map(it => kv(it.name, esc(`${num(it.qty)} ${it.unit || ''} × ${rupiah(it.price)}`))).join('')}` });
      return;
    }
    const opts = state.projects.filter(p => !['batal'].includes(p.status) || (x && p.id === x.project_id)).sort((a, b) => a.name.localeCompare(b.name, 'id'));
    const items0 = x && Array.isArray(x.items) && x.items.length ? x.items : [];
    let receipt = null;
    const rowHtml = (it, n) => `<div class="it-row" data-row>
      <input type="text" data-in placeholder="Nama barang" value="${esc(it ? it.name : '')}" list="ex-cat" aria-label="Nama barang ${n}">
      <input type="text" data-iq inputmode="decimal" placeholder="Jumlah" value="${esc(it ? it.qty : '')}" aria-label="Jumlah ${n}">
      <select data-iu aria-label="Satuan ${n}">${UNITS.map(u => `<option ${it && it.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select>
      <div class="prefix sm"><span>Rp</span><input data-ip inputmode="numeric" placeholder="Harga satuan" value="${it ? fmtThousands(it.price) : ''}" data-money aria-label="Harga satuan ${n}"></div>
      <span class="t14 s num" data-isub></span>
      <button type="button" class="icon-btn sm" data-irm aria-label="Hapus baris ${n}">${icon('x', 18)}</button></div>`;
    modal({
      title: x ? 'Ubah pembelian' : 'Catat pembelian', wide: true, submit: x ? 'Simpan perubahan' : 'Simpan pembelian',
      body: `<div class="grid g3 tight">
          ${fld('ex-p', 'Proyek', sel('ex-p', [['', 'Umum / kantor (tanpa proyek)']].concat(opts.map(p => [p.id, p.name])), x ? x.project_id || '' : presetPid || ''))}
          ${fld('ex-d', 'Tanggal', `<input id="ex-d" type="date" value="${esc(x ? x.spent_at : today())}" max="${today()}">`)}
          ${fld('ex-s', 'Toko / pemasok', inp('ex-s', x ? x.supplier : '', 'maxlength="80" placeholder="TB Sumber Rejeki"'))}
        </div>
        <div class="field"><span class="lbl">Kategori</span>${segPick('cat', Object.entries(EXP_CAT), x ? x.category : 'material', 'Kategori')}</div>
        <div class="field"><span class="lbl">Rincian barang (boleh kosong bila hanya total)</span>
          <datalist id="ex-cat">${['Pasir', 'Batu split', 'Batu kali', 'Sirtu', 'Semen 50 kg', 'Aspal hotmix', 'Aspal drum', 'Besi beton', 'Paving block', 'Baja ringan C75', 'Solar', 'Bensin', 'Sewa excavator', 'Sewa stamper', 'Sewa roller', 'Konsumsi pekerja'].map(n => `<option value="${esc(n)}">`).join('')}</datalist>
          <div class="it-rows" data-rows>${(items0.length ? items0 : [null]).map((it, i) => rowHtml(it, i + 1)).join('')}</div>
          <div><button type="button" class="btn ghost sm" data-iadd>${icon('plus', 18)}Tambah baris</button></div></div>
        <div class="grid g3 tight">
          ${fld('ex-t', 'Total', moneyInp('ex-t', x ? x.amount : ''), 'Terisi otomatis dari rincian')}
          <div class="field"><span class="lbl">Cara bayar</span>${segPick('pm', Object.entries(PAY_METHOD), x ? x.payment_method || 'tunai' : 'tunai', 'Cara bayar')}</div>
          <div class="field"><span class="lbl">Sumber dana</span>${segPick('fs', Object.entries(FUND), x ? x.fund_source || 'kas' : 'kas', 'Sumber dana')}</div>
        </div>
        ${fld('ex-n', 'Catatan (boleh kosong)', inp('ex-n', x ? x.notes : '', 'maxlength="200"'))}
        ${x ? (x.receipt_path ? '<p class="t14 sec">Foto struk tersimpan. Lihat dari tabel pengeluaran.</p>' : '') : `<label class="drop sm" data-drop><input type="file" id="ex-r" accept="image/*" class="sr-only">${icon('camera')}<span class="t16 s" data-rlbl>Foto struk (boleh kosong)</span><span class="t14 sec">Diberi cap tanggal dan nama toko</span></label>`}`,
      mount: f => {
        const rows = $('[data-rows]', f), tot = $('#ex-t', f);
        let n = rows.children.length;
        const recalc = () => {
          let sum = 0, any = false;
          $$('[data-row]', rows).forEach(r => {
            const q = toNum($('[data-iq]', r).value), pr = digits($('[data-ip]', r).value);
            const s = q > 0 && pr > 0 ? q * pr : 0;
            $('[data-isub]', r).textContent = s ? rupiahShort(s) : '';
            if (s) { sum += s; any = true; }
          });
          if (any) { tot.value = fmtThousands(Math.round(sum)); tot.readOnly = true; } else tot.readOnly = false;
        };
        const wire = r => {
          $$('input', r).forEach(i => i.addEventListener('input', recalc));
          const ip = $('[data-ip]', r); ip.addEventListener('input', () => { const v = digits(ip.value); ip.value = v ? fmtThousands(v) : ''; recalc(); });
          $('[data-irm]', r).addEventListener('click', () => { if ($$('[data-row]', rows).length > 1) r.remove(); else $$('input', r).forEach(i => { i.value = ''; }); recalc(); });
        };
        $$('[data-row]', rows).forEach(wire);
        $('[data-iadd]', f).addEventListener('click', () => { n += 1; rows.insertAdjacentHTML('beforeend', rowHtml(null, n)); wire(rows.lastElementChild); $('[data-in]', rows.lastElementChild).focus(); });
        recalc();
        const ri = $('#ex-r', f);
        if (ri) ri.addEventListener('change', () => { receipt = ri.files[0] || null; $('[data-rlbl]', f).textContent = receipt ? `Struk: ${receipt.name}` : 'Foto struk (boleh kosong)'; });
      },
      onSubmit: async (f, fail, setLabel) => {
        const items = [];
        for (const [i, r] of $$('[data-row]', f).entries()) {
          const it = { name: $('[data-in]', r).value.trim(), qty: toNum($('[data-iq]', r).value) || 0, unit: $('[data-iu]', r).value, price: digits($('[data-ip]', r).value) };
          if (!it.name && !it.qty && !it.price) continue;
          if (!it.name || !(it.qty > 0) || !(it.price > 0)) return fail(`Lengkapi nama, jumlah, dan harga barang ${i + 1}, atau kosongkan barisnya.`);
          items.push(it);
        }
        const total = items.length ? Math.round(items.reduce((a, it) => a + it.qty * it.price, 0)) : digits($('#ex-t', f).value);
        if (!(total > 0)) return fail('Isi rincian barang atau total belanja.');
        const pid = $('#ex-p', f).value || null, cat = segVal(f, 'cat') || 'material', supplier = fv(f, 'ex-s') || null;
        const data = {
          project_id: pid, category: cat, supplier, items, amount: total,
          description: (items.length ? items.map(i => i.name).join(', ') : supplier || EXP_CAT[cat]).slice(0, 120),
          payment_method: segVal(f, 'pm') || 'tunai', fund_source: segVal(f, 'fs') || 'kas', notes: fv(f, 'ex-n') || null, spent_at: fv(f, 'ex-d') || today(),
        };
        if (x) { await D.updateRow('expenses', x.id, data); await saved('Pembelian diperbarui'); return; }
        let blob = null;
        if (receipt) {
          setLabel('Memproses foto struk…');
          const proj = pid ? projById(pid) : null;
          blob = await stampPhoto(receipt, await buildStamp(proj, null, new Date().toISOString(), `Struk${supplier ? ' · ' + supplier : ''}`));
          setLabel('Menyimpan…');
        }
        await D.addExpense(data, blob);
        // Material proyek ini dengan nama barang yang sama otomatis ditandai "Dipesan"
        let marked = 0;
        if (pid && items.length) {
          const names = new Set(items.map(i => i.name.toLowerCase()));
          const mats = state.materials.filter(m => m.project_id === pid && m.status === 'belum' && names.has(String(m.name).toLowerCase()));
          for (const m of mats) { await D.updateMaterial(m.id, can.editProject() ? { status: 'dipesan', supplier: m.supplier || supplier } : { status: 'dipesan' }); marked += 1; }
        }
        await saved(`Pembelian ${rupiahShort(total)} tersimpan${marked ? ` · ${marked} material ditandai dipesan` : ''}`);
      },
      del: x && can.editData() && !x._pending ? { label: 'Hapus pembelian', confirm: `Hapus pembelian ${x.description || ''} ${rupiah(x.amount)}? Foto struknya ikut terhapus. Tidak bisa dibatalkan.`, run: async () => { await D.deleteExpense(x); await saved('Pembelian dihapus'); } } : null,
    });
  }

  // ------------------------------------------------------------ proyek: buat, ubah, tahap, hapus (Admin)
  function projectForm(p) {
    if (!can.editProject()) return;
    const isNew = !p;
    p = p || { company: COMPANIES[0], status: 'survei', sta_enabled: false, sta_start_m: 0, sta_interval_m: 25, photo_milestones: [0, 25, 50, 100] };
    const ms0 = Array.isArray(p.photo_milestones) ? p.photo_milestones.map(Number) : DEFAULT_MS;
    let pos = hasCoord(p) ? { lat: Number(p.lat), lng: Number(p.lng), acc: p.gps_accuracy } : null;
    let staTouched = !isNew, areaTouched = !isNew && p.area_m2 != null && toNum(p.length_m) * toNum(p.width_m) !== Number(p.area_m2);
    modal({
      title: isNew ? 'Proyek baru' : 'Ubah data proyek', wide: true, submit: isNew ? 'Simpan proyek' : 'Simpan perubahan',
      body: `<div class="form-cols">
        <div class="stack-16">
          <h3 class="t16 b">Proyek dan klien</h3>
          ${fld('pj-name', 'Nama proyek', inp('pj-name', p.name, 'maxlength="120" placeholder="Talud saluran irigasi Sumberadi"'))}
          <div class="grid g2 tight">
            ${fld('pj-wt', 'Jenis pekerjaan', inp('pj-wt', p.work_type, 'list="pj-wtl" placeholder="Pilih atau ketik"') + `<datalist id="pj-wtl">${WORK_TYPES.map(w => `<option value="${esc(w)}">`).join('')}</datalist>`)}
            ${fld('pj-co', 'Perusahaan pelaksana', sel('pj-co', COMPANIES.map(c => [c, c]), p.company))}
          </div>
          <div class="grid g2 tight">
            ${fld('pj-cn', 'Nama klien', inp('pj-cn', p.client_name, 'maxlength="120"'))}
            ${fld('pj-cp', 'No. HP klien', inp('pj-cp', p.client_phone, 'inputmode="tel" maxlength="30"'))}
          </div>
          ${fld('pj-ad', 'Alamat', txt('pj-ad', p.address, 2))}
          ${fld('pj-ln', 'Nama lokasi (dusun/desa)', inp('pj-ln', p.location_name, 'maxlength="80" placeholder="Balerante"'), 'Dicetak di cap foto. Terisi otomatis dari titik peta bila kosong.')}
          <div class="grid g3 tight">
            ${fld('pj-l', 'Panjang (m)', inp('pj-l', p.length_m, 'inputmode="decimal"'))}
            ${fld('pj-w', 'Lebar (m)', inp('pj-w', p.width_m, 'inputmode="decimal"'))}
            ${fld('pj-a', 'Luas (m²)', inp('pj-a', p.area_m2, 'inputmode="decimal"'))}
          </div>
          <h3 class="t16 b">Jadwal${can.editPayments() ? ' dan anggaran' : ''}</h3>
          <div class="grid g2 tight">
            ${fld('pj-sd', 'Tanggal mulai', `<input id="pj-sd" type="date" value="${esc(p.start_date || '')}">`)}
            ${fld('pj-td', 'Target selesai', `<input id="pj-td" type="date" value="${esc(p.target_date || '')}">`)}
          </div>
          ${isNew ? fld('pj-st', 'Tahap awal', sel('pj-st', STAGE_ORDER.filter(s => s !== 'batal').map(s => [s, STAGES[s]]), 'survei')) : ''}
          ${can.editPayments() ? fld('pj-ct', 'Nilai kontrak (anggaran total)', moneyInp('pj-ct', fOf(p.id).contract || ''), 'Tidak terlihat oleh mandor.') : ''}
          ${fld('pj-nt', 'Catatan', txt('pj-nt', p.notes, 3, 'placeholder="Kondisi lahan, akses alat berat, permintaan khusus klien"'))}
        </div>
        <div class="stack-16">
          <h3 class="t16 b">Lokasi</h3>
          <div class="map md" id="pj-map"></div>
          ${fld('pj-xy', 'Titik lokasi', inp('pj-xy', pos ? coordStr(pos.lat, pos.lng) : '', 'autocomplete="off" placeholder="-7.716512, 110.355210"'), 'Klik peta, geser penanda, atau tempel koordinat / link Google Maps.')}
          <h3 class="t16 b">Dokumentasi foto</h3>
          <label class="check"><input type="checkbox" id="pj-sta" ${p.sta_enabled ? 'checked' : ''}><span class="grow"><span class="t16 s">Foto per titik STA</span><span class="t14 sec">Untuk pekerjaan memanjang: jalan, talud, saluran</span></span></label>
          <div class="grid g2 tight" data-sta-only>
            ${fld('pj-ss', 'STA awal', inp('pj-ss', fmtSta(p.sta_start_m || 0), 'placeholder="0+000"'))}
            ${fld('pj-si', 'Jarak titik (m)', inp('pj-si', p.sta_interval_m || 25, 'inputmode="decimal"'))}
          </div>
          <span class="t14 sec" data-sta-sum></span>
          <div class="field"><span class="lbl">Foto wajib di tahap progres</span>
            <div class="chips">${MS_CHOICES.map(m => `<button type="button" class="chip" data-msc="${m}" aria-pressed="${ms0.includes(m)}">${icon('check', 16)}${m}%</button>`).join('')}</div>
            <span class="t14 sec">Kosongkan semua bila proyek ini tidak butuh dokumentasi wajib.</span></div>
        </div>
      </div>`,
      mount: f => {
        // Luas otomatis dari panjang × lebar (kecuali diisi sendiri)
        const L_ = $('#pj-l', f), W_ = $('#pj-w', f), A_ = $('#pj-a', f);
        A_.addEventListener('input', () => { areaTouched = A_.value !== ''; });
        const calcA = () => { const l = toNum(L_.value), w = toNum(W_.value); if (!areaTouched && l != null && w != null) A_.value = String(Math.round(l * w * 100) / 100); };
        L_.addEventListener('input', calcA); W_.addEventListener('input', calcA);
        // STA
        const cb = $('#pj-sta', f), wt = $('#pj-wt', f);
        const sum = () => {
          $('[data-sta-only]', f).hidden = !cb.checked;
          const el = $('[data-sta-sum]', f);
          if (!cb.checked) { el.textContent = 'Foto wajib dicatat untuk seluruh proyek, tanpa titik STA.'; return; }
          const s = parseSta($('#pj-ss', f).value) || 0, step = toNum($('#pj-si', f).value) || 25, Lm = toNum(L_.value);
          if (!(Lm > 0)) { el.textContent = 'Isi panjang pekerjaan supaya titik STA bisa dibuat.'; return; }
          const pts = staPoints({ sta_enabled: true, sta_start_m: s, sta_interval_m: step, length_m: Lm });
          el.textContent = `${pts.length} titik: STA ${fmtSta(pts[0])} s.d. ${fmtSta(pts[pts.length - 1])}, tiap ${num(step)} m.`;
        };
        cb.addEventListener('change', () => { staTouched = true; sum(); });
        wt.addEventListener('change', () => { if (!staTouched) { cb.checked = LINEAR_TYPES.includes(wt.value.trim()); sum(); } });
        ['#pj-ss', '#pj-si', '#pj-l'].forEach(s => $(s, f).addEventListener('input', sum));
        $$('[data-msc]', f).forEach(b => b.addEventListener('click', () => b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'))));
        sum();
        // Peta: klik / geser penanda; alamat & nama lokasi terisi otomatis bila kosong
        const xy = $('#pj-xy', f);
        let marker = null, geoT = null;
        const map = window.L ? L.map($('#pj-map', f), { scrollWheelZoom: true }) : null;
        if (map) {
          modalMaps.push(map);
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
          setTimeout(() => map.invalidateSize(), 80);
        } else $('#pj-map', f).innerHTML = `<div class="map-off">${icon('cloudOff')}<span>Peta butuh sinyal internet. Titik tetap bisa diisi dengan koordinat.</span></div>`;
        const autofill = c => {
          clearTimeout(geoT);
          geoT = setTimeout(async () => {
            const ad = $('#pj-ad', f), ln = $('#pj-ln', f);
            if (!ad || (ad.value.trim() && ln.value.trim())) return;
            const a = await reverseGeocode(c.lat, c.lng);
            if (!a || !ad.isConnected) return;
            if (!ad.value.trim()) ad.value = [a.road, a.desa, a.kecamatan, a.kabupaten].filter(Boolean).join(', ');
            if (!ln.value.trim() && a.desa) ln.value = a.desa;
          }, 1200);
        };
        const place = (c, fly, fromInput) => {
          pos = c;
          if (!fromInput) xy.value = coordStr(c.lat, c.lng);
          if (map) {
            if (!marker) { marker = L.marker([c.lat, c.lng], { draggable: true }).addTo(map); marker.on('dragend', () => { const ll = marker.getLatLng(); place({ lat: ll.lat, lng: ll.lng, acc: null }, false); }); }
            else marker.setLatLng([c.lat, c.lng]);
            if (fly) map.setView([c.lat, c.lng], Math.max(map.getZoom() || 0, 16));
          }
          autofill(c);
        };
        if (map) {
          if (pos) { map.setView([pos.lat, pos.lng], 16); marker = L.marker([pos.lat, pos.lng], { draggable: true }).addTo(map); marker.on('dragend', () => { const ll = marker.getLatLng(); place({ lat: ll.lat, lng: ll.lng, acc: null }, false); }); }
          else map.setView(SLEMAN, 11);
          map.on('click', e => place({ lat: e.latlng.lat, lng: e.latlng.lng, acc: null }, false));
        }
        xy.addEventListener('change', () => {
          if (!xy.value.trim()) { pos = null; if (marker && map) { map.removeLayer(marker); marker = null; } return; }
          const c = parseCoords(xy.value);
          if (c) place(Object.assign(c, { acc: null }), true, true);
        });
      },
      onSubmit: async (f, fail) => {
        const name = fv(f, 'pj-name');
        if (!name) return fail('Isi nama proyek dulu.');
        if (fv(f, 'pj-xy') && !parseCoords(fv(f, 'pj-xy'))) return fail('Titik lokasi belum benar. Contoh: -7.716512, 110.355210');
        const c = fv(f, 'pj-xy') ? (pos || parseCoords(fv(f, 'pj-xy'))) : null;
        const en = $('#pj-sta', f).checked, step = toNum(fv(f, 'pj-si')), start = parseSta(fv(f, 'pj-ss'));
        if (en && !(step > 0)) return fail('Jarak titik STA harus lebih dari 0 m.');
        if (en && start == null) return fail('STA awal belum benar. Contoh: 0+000.');
        if (en && !(toNum(fv(f, 'pj-l')) > 0)) return fail('Isi panjang pekerjaan untuk membuat titik STA.');
        const sd = fv(f, 'pj-sd') || null, td = fv(f, 'pj-td') || null;
        if (sd && td && td < sd) return fail('Target selesai tidak boleh sebelum tanggal mulai.');
        const d = {
          name, work_type: fv(f, 'pj-wt') || null, company: $('#pj-co', f).value,
          client_name: fv(f, 'pj-cn') || null, client_phone: fv(f, 'pj-cp') || null,
          address: fv(f, 'pj-ad') || null, location_name: fv(f, 'pj-ln') || null,
          length_m: toNum(fv(f, 'pj-l')), width_m: toNum(fv(f, 'pj-w')), area_m2: toNum(fv(f, 'pj-a')), notes: fv(f, 'pj-nt') || null,
          lat: c ? c.lat : null, lng: c ? c.lng : null,
          gps_accuracy: c && c.acc != null ? Math.round(c.acc * 10) / 10 : null,
          start_date: sd, target_date: td,
          sta_enabled: en, sta_start_m: start || 0, sta_interval_m: step || 25,
          photo_milestones: $$('[data-msc]', f).filter(b => b.getAttribute('aria-pressed') === 'true').map(b => Number(b.dataset.msc)),
        };
        const fin = can.editPayments() ? { contract_value: digits(fv(f, 'pj-ct')) } : null;
        if (isNew) {
          d.status = $('#pj-st', f).value;
          const nid = await D.createProject(d, fin);
          await saved('Proyek tersimpan');
          if (nid) location.hash = projHash(nid);
        } else {
          await D.updateProject(p.id, d, fin);
          await saved('Perubahan tersimpan');
        }
      },
    });
  }
  function stageForm(p) {
    modal({
      title: 'Ubah tahap proyek', submit: 'Simpan tahap',
      body: `<p class="t14 sec">${esc(p.name)} · sekarang ${esc(STAGES[p.status])}</p>
        <div class="rows stage-pick">${STAGE_ORDER.map(s => `<label class="row check"><input type="radio" name="stg" value="${s}" ${s === p.status ? 'checked' : ''}><span class="grow"><span class="t16 s">${STAGES[s]}</span><span class="t14 sec">${STAGE_HINT[s]}</span></span></label>`).join('')}</div>
        <p class="t14 sec">Tahap Selesai otomatis membuat progres 100%. Setiap perubahan tahap tercatat di linimasa.</p>`,
      onSubmit: async (f, fail) => {
        const k = ($('input[name=stg]:checked', f) || {}).value;
        if (!k) return fail('Pilih tahapnya.');
        if (k === p.status) return true;
        const patch = { status: k };
        if (k === 'selesai' && (p.progress || 0) < 100) patch.progress = 100;
        await D.updateProject(p.id, patch);
        await saved(`Tahap ${STAGES[k]}`);
      },
    });
  }
  async function deleteProject(p) {
    if (!confirm(`Hapus proyek "${p.name}" beserta semua foto, laporan, material, dan catatan keuangannya?\nTindakan ini tidak bisa dibatalkan.`)) return;
    try { await D.deleteProject(p.id); location.hash = '#/proyek'; await saved('Proyek dihapus'); }
    catch (e) { toast(delFail(e)); }
  }

  // ------------------------------------------------------------ TIM (Admin)
  function pageTim(v) {
    const since = daysAgo(30);
    const act = id => state.reports.filter(r => r.created_by === id && r.report_date >= since).length;
    v.innerHTML = `<div class="wrap">
      <div class="top"><h1 class="t24 b">Tim</h1><button class="btn outline" data-refresh>${icon('refresh', 20)}Perbarui</button></div>
      <div class="note demo">${icon('info')}<div><p class="b">Menambah anggota baru</p><p>Akun dibuat di Supabase: Authentication → Users → Add user (centang Auto Confirm User). Setelah itu atur nama dan perannya di sini. Pendaftaran sendiri dimatikan supaya orang luar tidak bisa masuk.</p></div></div>
      <section class="card"><div class="card-h"><h2 class="t18 b">Anggota</h2><span class="t14 sec">${state.profiles.length} akun</span></div>
        <div class="tbl-wrap"><table class="tbl plain">
          <thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th class="r">Laporan 30 hari</th><th>Bergabung</th><th></th></tr></thead>
          <tbody>${state.profiles.map(u => `<tr data-u="${esc(u.id)}">
            <td><input type="text" data-un value="${esc(u.full_name || '')}" maxlength="80" aria-label="Nama ${esc(u.email || '')}"></td>
            <td>${esc(u.email || '')}${u.id === state.user.id ? ' <span class="tag">Anda</span>' : ''}</td>
            <td><select data-ur aria-label="Peran ${esc(u.email || '')}">${[['', 'Belum diberi peran'], ...Object.entries(ROLES)].map(([k, l]) => `<option value="${k}" ${(u.role || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
            <td class="r num">${act(u.id)}</td>
            <td class="nw">${esc(fmtDate(u.created_at))}</td>
            <td><button class="btn outline sm" data-us>Simpan</button></td>
          </tr>`).join('')}</tbody></table></div>
        <div class="legend t14"><span><b>Admin</b>: kendali penuh</span><span><b>Mandor</b>: laporan, foto, pembelian, status material; tanpa nilai kontrak</span><span><b>Keluarga</b>: melihat semua termasuk keuangan</span></div>
        ${D.mode === 'demo' ? '<p class="t14 sec">Mode demo: perubahan tim tidak bisa disimpan.</p>' : ''}
      </section>
    </div>`;
    $('[data-refresh]', v).addEventListener('click', () => refresh(false));
    $$('[data-us]', v).forEach(b => b.addEventListener('click', async () => {
      const tr = b.closest('tr'), id = tr.dataset.u;
      const patch = { full_name: $('[data-un]', tr).value.trim(), role: $('[data-ur]', tr).value || null };
      if (id === state.user.id && patch.role !== 'admin' && !confirm('Anda akan melepas peran Admin dari akun sendiri dan tidak bisa mengubah tim lagi. Lanjutkan?')) return;
      b.disabled = true; b.textContent = 'Menyimpan…';
      try { await D.updateProfile(id, patch); await saved('Anggota diperbarui'); }
      catch (e) { toast(errMsg(e)); b.disabled = false; b.textContent = 'Simpan'; }
    }));
  }

  // ------------------------------------------------------------ laporan siap cetak / PDF
  const PRINT_KEY = 'efata_print_secs';
  const PROJ_SECS = [
    ['data', 'Data proyek'], ['ringkas', 'Ringkasan & kurva progres'], ['dok', 'Tabel dokumentasi STA'], ['foto', 'Lampiran foto dokumentasi'],
    ['tahap', 'Riwayat tahap'], ['laporan', 'Laporan harian'], ['komplain', 'Komplain'], ['material', 'Material'], ['uang', 'Keuangan'], ['ttd', 'Kolom tanda tangan'],
  ];
  function printPrefs() { try { return JSON.parse(localStorage.getItem(PRINT_KEY)) || {}; } catch (e) { return {}; } }
  function printBar(back, secs) {
    const pref = printPrefs();
    return `<div class="print-bar no-print">
      <a class="btn outline" href="${back}">${icon('back', 20)}Kembali</a>
      ${secs ? `<div class="print-secs"><span class="t14 s sec">Isi laporan:</span>${secs.map(([k, l]) => `<label class="chk"><input type="checkbox" data-sec="${k}" ${pref[k] === false ? '' : 'checked'}>${esc(l)}</label>`).join('')}</div>` : '<span style="flex:1"></span>'}
      <button class="btn primary" data-print>${icon('print', 20)}Cetak / Simpan PDF</button>
    </div>`;
  }
  function bindPrint(v) {
    const apply = () => {
      const pref = printPrefs();
      $$('[data-sec]', v).forEach(c => { pref[c.dataset.sec] = c.checked; $$(`[data-rs="${c.dataset.sec}"]`, v).forEach(s => { s.hidden = !c.checked; }); });
      try { localStorage.setItem(PRINT_KEY, JSON.stringify(pref)); } catch (e) { /* abaikan */ }
    };
    $$('[data-sec]', v).forEach(c => c.addEventListener('change', apply));
    apply();
    $('[data-print]', v).addEventListener('click', async () => {
      const b = $('[data-print]', v);
      b.disabled = true; b.textContent = 'Menyiapkan foto…';
      // Tunggu semua foto selesai dimuat supaya tidak kosong di PDF
      const imgs = $$('.report img', v).filter(i => !i.closest('[hidden]'));
      imgs.forEach(i => { i.loading = 'eager'; });
      await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 15000); })));
      b.disabled = false; b.innerHTML = `${icon('print', 20)}Cetak / Simpan PDF`;
      window.print();
    });
  }
  const repHead = (title, sub) => `<header class="rp-head">
      <img src="../assets/logo-efata.png" alt="">
      <div class="grow"><span class="rp-kicker">${esc(title)}</span><h1>${esc(sub)}</h1></div>
      <div class="rp-meta"><span>Dicetak ${esc(fmtDateTime(new Date().toISOString()))}</span><span>oleh ${esc(state.user.full_name || state.user.email || '')}</span><span class="rp-internal">Internal — bukan untuk klien</span></div>
    </header>`;
  const repSign = () => `<section class="rp-sec rp-sign" data-rs="ttd">
      ${['Dibuat oleh', 'Diperiksa oleh', 'Mengetahui'].map(t => `<div><span>${t}</span><i></i><span>(..............................)</span></div>`).join('')}
    </section>`;
  const tbl = (head, rows, cls) => `<table class="rp-tbl ${cls || ''}"><thead><tr>${head.map(h => `<th class="${h[1] || ''}">${esc(h[0])}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.join('') : `<tr><td colspan="${head.length}" class="rp-empty">Tidak ada data.</td></tr>`}</tbody></table>`;

  async function pagePrintProject(v, id) {
    const p = projById(id);
    if (!p) { v.innerHTML = `<div class="wrap"><a class="back" href="#/proyek">${icon('back', 20)}Semua proyek</a><p class="empty">Proyek tidak ditemukan.</p></div>`; return; }
    document.title = `Laporan ${p.name}`;
    const secs = PROJ_SECS.filter(([k]) => k !== 'uang' || can.seeFinance());
    v.innerHTML = `${printBar(projHash(p.id), secs)}<div class="report-wrap"><div class="loading"><span class="spinner"></span>Menyiapkan laporan…</div></div>`;
    const key = state.routeKey;
    try { await loadProjectData(id); } catch (e) { $('.report-wrap', v).innerHTML = `<p class="empty">${esc(errMsg(e))}</p>`; return; }
    if (state.routeKey !== key) return;
    const ph = pdPhotos(), reps = state.pd.reports;
    const doc = docStatus(p, ph), mt = state.matIdx[p.id] || materialStatus(p, []), c = kondisi(p);
    const harian = reps.filter(r => r.kind === 'harian').sort((a, b) => a.report_date.localeCompare(b.report_date));
    const komplain = reps.filter(r => r.kind === 'komplain').sort((a, b) => a.report_date.localeCompare(b.report_date));
    const chart = progressChart(p, reps, { print: true, w: 720, h: 240 });
    const ev = state.events.filter(e => e.project_id === p.id).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const size = [[p.length_m ? `${num(p.length_m)} m` : '', p.width_m ? `${num(p.width_m)} m` : ''].filter(Boolean).join(' × '), p.area_m2 ? `${num(p.area_m2)} m²` : ''].filter(Boolean).join(' · ');
    const dl = rows => `<dl class="rp-dl">${rows.filter(r => r[1]).map(([k, val]) => `<dt>${esc(k)}</dt><dd>${val}</dd>`).join('')}</dl>`;
    // Lampiran foto: urut titik STA lalu tahap; foto lain di akhir
    const docPhotos = [];
    doc.pts.forEach(pt => doc.ms.forEach(m => { const cl = doc.cells[cellKey(pt, m)]; cellInfo(cl, doc).list.slice().reverse().forEach(x => docPhotos.push(x)); }));
    const otherPhotos = ph.filter(x => x.milestone == null).sort((a, b) => String(a.taken_at).localeCompare(String(b.taken_at)));
    const figure = x => `<figure>${x.url ? `<img src="${esc(x.thumb || x.url)}" alt="">` : '<div class="rp-noimg">Foto belum terkirim</div>'}<figcaption><b>${esc(photoLabel(x))}</b><span>${esc(fmtDateTime(x.taken_at))}${nameOf(x.created_by) ? ' · ' + esc(nameOf(x.created_by)) : ''}${x.source === 'laptop' ? ' · dari laptop' : ''}${doc.flags[x.id] ? ' · perlu dicek' : ''}</span></figcaption></figure>`;
    let money = '';
    if (can.seeFinance()) {
      const f = fOf(p.id), pays = (state.fin ? state.fin.payments : []).filter(x => x.project_id === p.id).sort((a, b) => a.paid_at.localeCompare(b.paid_at));
      const exps = (state.fin ? state.fin.expenses : []).filter(x => x.project_id === p.id).sort((a, b) => a.spent_at.localeCompare(b.spent_at));
      money = `<section class="rp-sec" data-rs="uang"><h2>Keuangan</h2>
        <div class="rp-kpis">
          <div><span>Nilai kontrak</span><b>${esc(rupiah(f.contract))}</b></div><div><span>Sudah diterima</span><b>${esc(rupiah(f.paid))}</b></div>
          <div><span>Sisa tagihan</span><b>${esc(rupiah(DEAL.includes(p.status) ? Math.max(0, f.contract - f.paid) : 0))}</b></div><div><span>Pengeluaran</span><b>${esc(rupiah(f.spent))}</b></div>
          <div><span>Perkiraan laba</span><b>${esc(rupiah(f.contract - f.spent))}${f.contract ? ` (${pct(f.contract - f.spent, f.contract)}%)` : ''}</b></div><div><span>Arus kas</span><b>${esc(rupiah(f.paid - f.spent))}</b></div>
        </div>
        <h3>Pembayaran klien</h3>
        ${tbl([['Tanggal'], ['Jenis'], ['Catatan'], ['Jumlah', 'r']], pays.map(x => `<tr><td>${esc(fmtDate(x.paid_at))}</td><td>${esc(PAY_KIND[x.kind] || x.kind)}</td><td>${esc(x.notes || '')}</td><td class="r">${esc(rupiah(x.amount))}</td></tr>`).concat(pays.length ? [`<tr class="tot"><td colspan="3">Total</td><td class="r">${esc(rupiah(f.paid))}</td></tr>`] : []))}
        <h3>Pengeluaran</h3>
        ${tbl([['Tanggal'], ['Uraian'], ['Kategori'], ['Toko'], ['Bayar'], ['Jumlah', 'r']], exps.map(x => `<tr><td>${esc(fmtDate(x.spent_at))}</td><td>${esc(x.description || '')}${(x.items || []).length ? `<small>${esc(x.items.map(it => `${it.name} ${num(it.qty)} ${it.unit || ''} × ${rupiah(it.price)}`).join('; '))}</small>` : ''}</td><td>${esc(EXP_CAT[x.category] || x.category)}</td><td>${esc(x.supplier || '')}</td><td>${esc([PAY_METHOD[x.payment_method], FUND[x.fund_source]].filter(Boolean).join(' · '))}</td><td class="r">${esc(rupiah(x.amount))}</td></tr>`).concat(exps.length ? [`<tr class="tot"><td colspan="5">Total</td><td class="r">${esc(rupiah(f.spent))}</td></tr>`] : []))}
      </section>`;
    }
    $('.report-wrap', v).innerHTML = `<article class="report">
      ${repHead('Laporan proyek · ' + (p.company || 'Efata Group'), p.name)}
      <section class="rp-sec" data-rs="data"><h2>Data proyek</h2>${dl([
        ['Kode', esc(p.code || '–')], ['Perusahaan', esc(p.company || '')], ['Jenis pekerjaan', esc(p.work_type || '')], ['Klien', esc([p.client_name, p.client_phone].filter(Boolean).join(' · '))],
        ['Alamat', esc(p.address || '')], ['Nama lokasi', esc(p.location_name || '')], ['Titik lokasi', hasCoord(p) ? esc(coordStr(p.lat, p.lng)) : ''], ['Ukuran', esc(size)],
        ['Mulai', p.start_date ? esc(fmtDate(p.start_date)) : ''], ['Target selesai', p.target_date ? esc(fmtDate(p.target_date)) : ''], ['Catatan', esc(p.notes || '')],
      ])}</section>
      <section class="rp-sec" data-rs="ringkas"><h2>Ringkasan</h2>
        <div class="rp-kpis">
          <div><span>Tahap</span><b>${esc(STAGES[p.status])}</b></div>
          <div><span>Kondisi</span><b>${shapeSvg(c.key)} ${esc(c.word)}</b>${c.why ? `<small>${esc(c.why)}</small>` : ''}</div>
          <div><span>Progres</span><b>${p.progress || 0}%</b>${p.target_date ? `<small>Rencana hari ini ${planAt(p.start_date, p.target_date, today()) ?? '–'}%</small>` : ''}</div>
          <div><span>Dokumentasi</span><b>${doc.have}/${doc.total} kotak</b><small>${doc.missing ? `${doc.missing} wajib belum ada` : 'Lengkap sampai progres sekarang'}${doc.flagged ? ` · ${doc.flagged} perlu dicek` : ''}</small></div>
          <div><span>Material</span><b>${mt.arrived}/${mt.list.length} tiba</b>${mt.late ? `<small>${mt.late} terlambat</small>` : ''}</div>
          <div><span>Laporan harian</span><b>${harian.length}</b><small>${harian.reduce((a, r) => a + (Number(r.workers) || 0), 0)} hari-orang</small></div>
        </div>
        <h3>Kurva progres</h3>${chart.html}
      </section>
      <section class="rp-sec" data-rs="dok"><h2>Dokumentasi per ${doc.pts[0] == null ? 'tahap' : 'titik STA'}</h2>
        ${doc.ms.length ? `<table class="rp-tbl rp-grid"><thead><tr><th>${doc.pts[0] == null ? '' : 'Titik'}</th>${doc.ms.map(m => `<th>${m}%</th>`).join('')}</tr></thead><tbody>
          ${doc.pts.map(pt => `<tr><th>${esc(staLabel(pt))}</th>${doc.ms.map(m => { const ci = cellInfo(doc.cells[cellKey(pt, m)], doc); return `<td class="st-${ci.st}">${ci.latest && ci.latest.url ? `<img src="${esc(ci.latest.thumb || ci.latest.url)}" alt="">` : ''}<span>${shapeSvg(ci.st)} ${ci.list.length ? `${ci.list.length} foto · ${esc(fmtShort(ci.latest.taken_at))}` : CELL_WORD[ci.st]}</span></td>`; }).join('')}</tr>`).join('')}
        </tbody></table><p class="rp-note">${shapeSvg('ok')} Ada · ${shapeSvg('warn')} Perlu dicek · ${shapeSvg('bad')} Kurang (sudah wajib) · ${shapeSvg('off')} Belum waktunya</p>` : '<p class="rp-note">Proyek ini tidak memakai foto wajib per tahap.</p>'}
      </section>
      <section class="rp-sec" data-rs="foto"><h2>Lampiran foto</h2>
        ${docPhotos.length ? `<h3>Dokumentasi${doc.pts[0] == null ? '' : ' per titik STA'}</h3><div class="rp-photos">${docPhotos.map(figure).join('')}</div>` : ''}
        ${otherPhotos.length ? `<h3>Foto lain</h3><div class="rp-photos">${otherPhotos.map(figure).join('')}</div>` : ''}
        ${!docPhotos.length && !otherPhotos.length ? '<p class="rp-note">Belum ada foto.</p>' : ''}
      </section>
      <section class="rp-sec" data-rs="tahap"><h2>Riwayat tahap</h2>
        ${tbl([['Tanggal'], ['Perubahan'], ['Oleh']], [`<tr><td>${esc(fmtDateTime(p.created_at))}</td><td>Proyek dicatat</td><td>${esc(nameOf(p.created_by))}</td></tr>`].concat(ev.map(e => `<tr><td>${esc(fmtDateTime(e.at))}</td><td>${e.from_status ? esc(STAGES[e.from_status]) + ' → ' : ''}${esc(STAGES[e.to_status] || e.to_status)}</td><td>${esc(nameOf(e.by))}</td></tr>`)))}
      </section>
      <section class="rp-sec" data-rs="laporan"><h2>Laporan harian</h2>
        ${tbl([['Tanggal'], ['Progres', 'r'], ['Pekerja', 'r'], ['Pekerjaan'], ['Kendala'], ['Oleh']], harian.map(r => `<tr><td class="nw">${esc(fmtDate(r.report_date))}</td><td class="r">${r.progress != null ? r.progress + '%' : '–'}</td><td class="r">${r.workers != null ? r.workers : '–'}</td><td>${esc(r.work_done || '')}</td><td>${esc(r.issues || '')}</td><td>${esc(nameOf(r.created_by))}</td></tr>`))}
      </section>
      <section class="rp-sec" data-rs="komplain"><h2>Komplain klien</h2>
        ${tbl([['Tanggal'], ['Keluhan'], ['Rencana perbaikan'], ['Dicatat oleh']], komplain.map(r => `<tr><td class="nw">${esc(fmtDate(r.report_date))}</td><td>${esc(r.work_done || '')}</td><td>${esc(r.issues || '')}</td><td>${esc(nameOf(r.created_by))}</td></tr>`))}
      </section>
      <section class="rp-sec" data-rs="material"><h2>Material</h2>
        ${tbl([['Material'], ['Jumlah', 'r'], ['Dibutuhkan'], ['Status'], ['Pemasok'], ['Catatan']], mt.list.map(m => `<tr><td>${esc(m.name)}${m.estimated ? ' <small>(perkiraan)</small>' : ''}</td><td class="r nw">${esc(num(m.qty))} ${esc(m.unit || '')}</td><td>${esc(matSchedule(m))}</td><td>${esc(MAT_STATUS[m.status])}${m.arrived_at ? ' ' + esc(fmtShort(m.arrived_at)) : ''}</td><td>${esc(m.supplier || '')}</td><td>${esc(m.notes || '')}</td></tr>`))}
      </section>
      ${money}
      ${repSign()}
    </article>`;
    bindPrint(v);
  }

  // ------------------------------------------------------------ keuangan per periode
  function periodRange(k, from, to) {
    const d = new Date(), y = d.getFullYear(), m = d.getMonth();
    const iso = t => { t.setMinutes(t.getMinutes() - t.getTimezoneOffset()); return t.toISOString().slice(0, 10); };
    if (k === 'bulan') return { from: iso(new Date(y, m, 1)), to: today(), label: d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) };
    if (k === 'bulanlalu') { const a = new Date(y, m - 1, 1); return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)), label: a.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) }; }
    if (k === '3bulan') return { from: iso(new Date(y, m - 2, 1)), to: today(), label: '3 bulan terakhir' };
    if (k === 'tahun') return { from: `${y}-01-01`, to: today(), label: `Tahun ${y}` };
    if (k === 'pilih') return { from: from || '', to: to || '', label: `${from ? fmtDate(from) : 'awal'} – ${to ? fmtDate(to) : 'sekarang'}` };
    return { from: '', to: '', label: 'Semua waktu' };
  }
  // Semua uang masuk & keluar (pembayaran klien + pembelian) dengan saringan
  function txRows(o) {
    const fin = state.fin || { payments: [], expenses: [] };
    const co = o.company;
    const inCo = pid => !co || (pid && (projById(pid) || {}).company === co);
    const inRange = d => (!o.from || d >= o.from) && (!o.to || d <= o.to);
    const okP = pid => !o.project || (o.project === 'umum' ? !pid : pid === o.project);
    const rows = [];
    if (o.kind !== 'keluar') fin.payments.filter(x => inCo(x.project_id) && inRange(x.paid_at) && okP(x.project_id)).forEach(x => rows.push({ id: 'pay:' + x.id, x, k: 'masuk', date: x.paid_at, pid: x.project_id, desc: `${PAY_KIND[x.kind] || x.kind}${x.notes ? ' · ' + x.notes : ''}`, cat: 'Pembayaran klien', how: '', amount: Number(x.amount) || 0 }));
    if (o.kind !== 'masuk') fin.expenses.filter(x => (co ? inCo(x.project_id) : true) && inRange(x.spent_at) && okP(x.project_id)).forEach(x => rows.push({ id: 'exp:' + x.id, x, k: 'keluar', date: x.spent_at, pid: x.project_id, desc: `${x.description || ''}${x.supplier ? ' · ' + x.supplier : ''}`, cat: EXP_CAT[x.category] || x.category, how: [PAY_METHOD[x.payment_method], FUND[x.fund_source]].filter(Boolean).join(' · '), amount: Number(x.amount) || 0 }));
    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }
  const txTotals = rows => rows.reduce((a, r) => { a[r.k] += r.amount; return a; }, { masuk: 0, keluar: 0 });
  function txSection() {
    const opts = [['bulan', 'Bulan ini'], ['bulanlalu', 'Bulan lalu'], ['3bulan', '3 bulan'], ['tahun', 'Tahun ini'], ['semua', 'Semua'], ['pilih', 'Pilih tanggal']];
    return `<section class="card" id="tx"><div class="card-h"><h2 class="t18 b">Uang masuk & keluar per periode</h2>
        <button class="btn outline" data-tx-csv>${icon('download', 20)}Unduh untuk Excel</button><button class="btn outline" data-tx-print>${icon('print', 20)}Cetak laporan periode</button></div>
      <div class="filters">
        <div class="seg" role="group" aria-label="Periode">${opts.map(([k, l]) => `<button type="button" data-txp="${k}" aria-pressed="${state.txPeriod === k}">${l}</button>`).join('')}</div>
        <span data-txr ${state.txPeriod === 'pilih' ? '' : 'hidden'}><label class="sr-only" for="tx-f">Dari</label><input id="tx-f" type="date" value="${esc(state.txFrom)}"> – <label class="sr-only" for="tx-t">Sampai</label><input id="tx-t" type="date" value="${esc(state.txTo)}"></span>
        <select id="tx-k" aria-label="Jenis"><option value="">Masuk & keluar</option><option value="masuk" ${state.txKind === 'masuk' ? 'selected' : ''}>Uang masuk</option><option value="keluar" ${state.txKind === 'keluar' ? 'selected' : ''}>Uang keluar</option></select>
        <select id="tx-p" aria-label="Proyek"><option value="">Semua proyek</option><option value="umum" ${state.txProject === 'umum' ? 'selected' : ''}>Umum / kantor</option>${scoped().slice().sort((a, b) => a.name.localeCompare(b.name, 'id')).map(p => `<option value="${esc(p.id)}" ${state.txProject === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      </div>
      <div class="grid g3" data-txk></div>
      <div data-txt></div>
    </section>`;
  }
  function bindTx(v) {
    const opt = () => Object.assign(periodRange(state.txPeriod, state.txFrom, state.txTo), { kind: state.txKind, project: state.txProject, company: state.company });
    const draw = () => {
      const o = opt(), rows = txRows(o), t = txTotals(rows);
      $('[data-txk]', v).innerHTML = kpi(`Uang masuk · ${o.label}`, moneyBig(t.masuk), `${rows.filter(r => r.k === 'masuk').length} pembayaran klien`)
        + kpi('Uang keluar', moneyBig(t.keluar), `${rows.filter(r => r.k === 'keluar').length} pembelian`)
        + kpi('Selisih', moneyBig(t.masuk - t.keluar), 'Masuk − keluar dalam periode ini');
      sortableTable($('[data-txt]', v), {
        id: 'tx', rows, defaultSort: { key: 'date', dir: -1 }, empty: 'Tidak ada transaksi pada periode ini.',
        rowTitle: can.editData() ? 'Ubah transaksi' : 'Lihat transaksi',
        onRow: rid => { const r = rows.find(x => x.id === rid); if (!r) return; if (r.k === 'masuk') paymentForm(r.pid, r.x); else expenseForm(r.pid, r.x); },
        foot: rows.length ? { amount: `<span class="${t.masuk - t.keluar < 0 ? 'bad-txt' : ''}">${esc(rupiah(t.masuk - t.keluar))}</span>` } : null,
        cols: [
          { key: 'date', label: 'Tanggal', cls: 'nw', val: r => r.date, html: r => esc(fmtDate(r.date)) },
          { key: 'k', label: 'Jenis', cls: 'nw', val: r => r.k, html: r => r.k === 'masuk' ? '<span class="ok-txt s">Masuk</span>' : 'Keluar' },
          { key: 'proj', label: 'Proyek', cls: 'name', val: r => r.pid ? (projById(r.pid) || {}).name || '' : 'Umum', html: r => `<span class="clamp1">${esc(r.pid ? (projById(r.pid) || {}).name || '' : 'Umum / kantor')}</span>` },
          { key: 'desc', label: 'Uraian', cls: 'wide', val: r => r.desc, html: r => `<span class="clamp2">${esc(r.desc)}</span>` },
          { key: 'cat', label: 'Kategori', val: r => r.cat, html: r => esc(r.cat) },
          { key: 'how', label: 'Bayar', cls: 'nw', val: r => r.how, html: r => esc(r.how) },
          { key: 'amount', label: 'Jumlah', r: true, desc: true, val: r => r.k === 'masuk' ? r.amount : -r.amount, html: r => r.k === 'masuk' ? `<span class="ok-txt s">+${esc(rupiah(r.amount))}</span>` : `−${esc(rupiah(r.amount))}` },
        ],
      });
    };
    $$('[data-txp]', v).forEach(b => b.addEventListener('click', () => {
      state.txPeriod = b.dataset.txp;
      $$('[data-txp]', v).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      $('[data-txr]', v).hidden = state.txPeriod !== 'pilih';
      draw();
    }));
    $('#tx-f', v).addEventListener('change', e => { state.txFrom = e.target.value; draw(); });
    $('#tx-t', v).addEventListener('change', e => { state.txTo = e.target.value; draw(); });
    $('#tx-k', v).addEventListener('change', e => { state.txKind = e.target.value; draw(); });
    $('#tx-p', v).addEventListener('change', e => { state.txProject = e.target.value; draw(); });
    $('[data-tx-csv]', v).addEventListener('click', () => {
      const o = opt(), rows = txRows(o);
      const cell = x => { const s = x == null ? '' : String(x); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const lines = [['Tanggal', 'Jenis', 'Proyek', 'Perusahaan', 'Uraian', 'Kategori', 'Cara bayar / sumber dana', 'Masuk', 'Keluar'].join(';')]
        .concat(rows.map(r => { const p = r.pid ? projById(r.pid) : null; return [r.date, r.k === 'masuk' ? 'Masuk' : 'Keluar', p ? p.name : 'Umum / kantor', p ? p.company : '', r.desc, r.cat, r.how, r.k === 'masuk' ? r.amount : '', r.k === 'keluar' ? r.amount : ''].map(cell).join(';'); }));
      const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `keuangan-efata-${o.from || 'awal'}-sd-${o.to || today()}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    $('[data-tx-print]', v).addEventListener('click', () => {
      const o = opt(), q = new URLSearchParams();
      if (o.from) q.set('dari', o.from); if (o.to) q.set('sampai', o.to);
      if (o.kind) q.set('jenis', o.kind); if (o.project) q.set('proyek', o.project);
      q.set('label', o.label);
      location.hash = '#/cetak/keuangan?' + q.toString();
    });
    draw();
  }

  function pagePrintFinance(v, qs) {
    if (!can.seeFinance()) { v.innerHTML = '<p class="empty">Laporan keuangan hanya untuk Admin dan Keluarga.</p>'; return; }
    const o = { from: qs.get('dari') || '', to: qs.get('sampai') || '', kind: qs.get('jenis') || '', project: qs.get('proyek') || '', company: state.company };
    const label = qs.get('label') || periodRange('pilih', o.from, o.to).label;
    document.title = `Laporan keuangan ${label}`;
    const rows = txRows(o).slice().sort((a, b) => a.date.localeCompare(b.date)), t = txTotals(rows);
    // Per proyek
    const byP = new Map();
    rows.forEach(r => { const k = r.pid || 'umum'; const e = byP.get(k) || { masuk: 0, keluar: 0 }; e[r.k] += r.amount; byP.set(k, e); });
    const pRows = Array.from(byP.entries()).map(([k, e]) => ({ name: k === 'umum' ? 'Umum / kantor' : (projById(k) || {}).name || '–', co: k === 'umum' ? '' : (projById(k) || {}).company || '', ...e })).sort((a, b) => (b.masuk + b.keluar) - (a.masuk + a.keluar));
    const cat = {};
    rows.filter(r => r.k === 'keluar').forEach(r => { cat[r.cat] = (cat[r.cat] || 0) + r.amount; });
    const proj = o.project ? (o.project === 'umum' ? 'Umum / kantor' : (projById(o.project) || {}).name) : '';
    v.innerHTML = `${printBar('#/keuangan', null)}<div class="report-wrap"><article class="report">
      ${repHead('Laporan keuangan · ' + (state.company || 'Semua perusahaan'), label)}
      <section class="rp-sec">${proj || o.kind ? `<p class="rp-note">Saringan: ${esc([proj, o.kind === 'masuk' ? 'uang masuk saja' : o.kind === 'keluar' ? 'uang keluar saja' : ''].filter(Boolean).join(' · '))}</p>` : ''}
        <div class="rp-kpis"><div><span>Uang masuk</span><b>${esc(rupiah(t.masuk))}</b></div><div><span>Uang keluar</span><b>${esc(rupiah(t.keluar))}</b></div><div><span>Selisih</span><b>${esc(rupiah(t.masuk - t.keluar))}</b></div></div>
      </section>
      <section class="rp-sec"><h2>Per proyek</h2>
        ${tbl([['Proyek'], ['Perusahaan'], ['Masuk', 'r'], ['Keluar', 'r'], ['Selisih', 'r']], pRows.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.co)}</td><td class="r">${esc(rupiah(r.masuk))}</td><td class="r">${esc(rupiah(r.keluar))}</td><td class="r">${esc(rupiah(r.masuk - r.keluar))}</td></tr>`).concat(pRows.length ? [`<tr class="tot"><td colspan="2">Total</td><td class="r">${esc(rupiah(t.masuk))}</td><td class="r">${esc(rupiah(t.keluar))}</td><td class="r">${esc(rupiah(t.masuk - t.keluar))}</td></tr>`] : []))}
      </section>
      ${Object.keys(cat).length ? `<section class="rp-sec"><h2>Pengeluaran per kategori</h2>${tbl([['Kategori'], ['Jumlah', 'r'], ['Bagian', 'r']], Object.entries(cat).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<tr><td>${esc(k)}</td><td class="r">${esc(rupiah(n))}</td><td class="r">${pct(n, t.keluar)}%</td></tr>`))}</section>` : ''}
      <section class="rp-sec"><h2>Rincian transaksi</h2>
        ${tbl([['Tanggal'], ['Jenis'], ['Proyek'], ['Uraian'], ['Kategori'], ['Masuk', 'r'], ['Keluar', 'r']], rows.map(r => `<tr><td class="nw">${esc(fmtDate(r.date))}</td><td>${r.k === 'masuk' ? 'Masuk' : 'Keluar'}</td><td>${esc(r.pid ? (projById(r.pid) || {}).name || '' : 'Umum / kantor')}</td><td>${esc(r.desc)}</td><td>${esc(r.cat)}</td><td class="r">${r.k === 'masuk' ? esc(rupiah(r.amount)) : ''}</td><td class="r">${r.k === 'keluar' ? esc(rupiah(r.amount)) : ''}</td></tr>`).concat(rows.length ? [`<tr class="tot"><td colspan="5">Total</td><td class="r">${esc(rupiah(t.masuk))}</td><td class="r">${esc(rupiah(t.keluar))}</td></tr>`] : []))}
      </section>
      ${repSign().replace('data-rs="ttd"', '')}
    </article></div>`;
    bindPrint(v);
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
    const lb = $$('.lb-scrim').pop();
    if (lb) { lb.remove(); return; }
    if ($('.modal-scrim')) closeModal();
  });
  window.addEventListener('hashchange', route);
  // Data diambil ulang saat jendela dibuka lagi setelah 1 menit (bukan saat formulir terbuka atau mencetak)
  window.addEventListener('focus', () => { if (state.user && !$('.modal-scrim') && state.page !== 'cetak' && Date.now() - state.loadedAt > 60000) refresh(true); });
  document.addEventListener('click', e => {
    const tp = e.target.closest('[data-theme-pick]');
    if (tp) { setTheme(tp.dataset.themePick); return; }
    const pn = e.target.closest('[data-pay-new]');
    if (pn) { paymentForm(pn.dataset.payNew || null, null); return; }
    const en = e.target.closest('[data-exp-new]');
    if (en) { expenseForm(null, null); return; }
    const nw = e.target.closest('[data-proj-new]');
    if (nw) projectForm(null);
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
