/* =====================================================================
   Lapisan data
   - Remote  : Supabase (produksi) atau Demo (localStorage, untuk mencoba)
   - Cache   : IndexedDB, supaya data terakhir tetap bisa dibuka tanpa sinyal
   - Outbox  : antrean simpanan. Semua simpanan masuk antrean dulu, lalu
               dikirim ke server. Tanpa sinyal, antrean menunggu dan
               terkirim otomatis saat koneksi kembali.
   ===================================================================== */
(function () {
  'use strict';
  const cfg = window.APP_CONFIG || {};
  cfg.SUPABASE_URL = String(cfg.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  cfg.SUPABASE_ANON_KEY = String(cfg.SUPABASE_ANON_KEY || '').trim();

  // Pengaman: kunci rahasia (service_role / sb_secret_) tidak boleh ada di aplikasi.
  // Bila terpasang, aplikasi berhenti dan menampilkan petunjuk, alih-alih memakainya.
  const secretKey = k => {
    if (/^sb_secret_/i.test(k)) return true;
    try {
      const part = k.split('.')[1];
      return !!part && JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role';
    } catch (e) { return false; }
  };
  const badConfig = secretKey(cfg.SUPABASE_ANON_KEY)
    ? 'Kunci RAHASIA Supabase (service_role / Secret key) terpasang di js/config.js. Hapus segera, ganti dengan kunci publik ("anon public" atau "Publishable key"), lalu buat kunci rahasia baru di Supabase karena kunci lama sudah terbuka.'
    : cfg.SUPABASE_URL && !/^https:\/\/[^/\s]+$/i.test(cfg.SUPABASE_URL)
      ? 'SUPABASE_URL di js/config.js belum benar. Bentuknya harus https://xxxxxxxx.supabase.co'
      : (cfg.SUPABASE_URL && !cfg.SUPABASE_ANON_KEY) || (!cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY)
        ? 'Pengaturan Supabase di js/config.js baru terisi sebagian. Isi SUPABASE_URL dan SUPABASE_ANON_KEY, atau kosongkan keduanya untuk mode demo.'
        : '';
  if (badConfig) {
    const show = () => { document.body.innerHTML = `<div style="max-width:430px;margin:40px auto;padding:24px;font:16px/1.5 system-ui,sans-serif;color:#0B1220;background:#fff;border:2px solid #C81E1E;border-radius:24px"><b style="color:#C81E1E">▲ Pengaturan perlu diperbaiki</b><p>${badConfig}</p></div>`; };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
    throw new Error(badConfig);
  }

  // ------------------------------------------------------------ utilitas
  function uuid() {
    try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* konteks tidak aman */ }
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  class NetworkError extends Error {
    constructor(msg) { super(msg || 'Tidak ada koneksi internet'); this.name = 'NetworkError'; }
  }
  function isNetworkError(e) {
    if (!e) return false;
    if (e instanceof NetworkError || e.name === 'NetworkError') return true;
    if (navigator.onLine === false) return true;
    const m = String(e.message || e);
    return /failed to fetch|networkerror|network request failed|load failed|timeout/i.test(m);
  }
  const clone = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const nowIso = () => new Date().toISOString();

  // ------------------------------------------------------------ Foto: versi kecil & simpanan di HP
  // Setiap foto proyek punya versi kecil "<nama>_t.jpg" untuk daftar foto; foto penuh
  // baru diunduh saat diketuk. File foto tidak pernah berubah, jadi service worker
  // (sw.js) menyimpannya di HP per alamat file (tanpa token) di simpanan PHOTO_CACHE.
  const PHOTO_CACHE = 'efata-photos';
  const thumbPath = path => String(path).replace(/\.jpg$/i, '') + '_t.jpg';
  const photoCacheKey = (bucket, path) => `${cfg.SUPABASE_URL}/storage/v1/object/${bucket}/${path}`;
  async function cachePhoto(bucket, path, blob) {
    try {
      if (!('caches' in window) || !cfg.SUPABASE_URL) return;
      const c = await caches.open(PHOTO_CACHE);
      await c.put(photoCacheKey(bucket, path), new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } }));
    } catch (e) { /* abaikan */ }
  }
  async function forgetPhotos(bucket, paths) {
    try {
      if (!('caches' in window) || !cfg.SUPABASE_URL) return;
      const c = await caches.open(PHOTO_CACHE);
      await Promise.all(paths.map(pth => c.delete(photoCacheKey(bucket, pth))));
    } catch (e) { /* abaikan */ }
  }
  async function makeThumb(blob, max = 480, quality = 0.72) {
    let src, w, h, done;
    if (window.createImageBitmap) {
      src = await createImageBitmap(blob); w = src.width; h = src.height; done = () => src.close && src.close();
    } else {
      const u = URL.createObjectURL(blob);
      src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Foto tidak bisa dibaca')); i.src = u; });
      w = src.naturalWidth; h = src.naturalHeight; done = () => URL.revokeObjectURL(u);
    }
    const k = Math.min(1, max / Math.max(w, h));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    const g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, cv.width, cv.height);
    done();
    return new Promise((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('Gagal membuat foto kecil'))), 'image/jpeg', quality));
  }

  // ------------------------------------------------------------ IndexedDB
  const IDB = (function () {
    const mem = { cache: new Map(), outbox: new Map(), seq: 0 };
    const hasIDB = typeof indexedDB !== 'undefined';
    let dbp = null;
    function open() {
      if (!dbp) {
        dbp = new Promise((res, rej) => {
          const r = indexedDB.open('efata-operasional', 1);
          r.onupgradeneeded = () => {
            const d = r.result;
            d.createObjectStore('cache');
            d.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
          };
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
      }
      return dbp;
    }
    async function run(store, mode, fn) {
      const d = await open();
      return new Promise((res, rej) => {
        const t = d.transaction(store, mode);
        const req = fn(t.objectStore(store));
        let out;
        if (req) req.onsuccess = () => { out = req.result; };
        t.oncomplete = () => res(out);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error || new Error('Penyimpanan di perangkat gagal'));
      });
    }
    if (!hasIDB) {
      return {
        get: async k => clone(mem.cache.get(k)),
        set: async (k, v) => { mem.cache.set(k, clone(v)); },
        clearCache: async () => mem.cache.clear(),
        addOp: async op => { op.seq = ++mem.seq; mem.outbox.set(op.seq, op); return op.seq; },
        putOp: async op => { mem.outbox.set(op.seq, op); },
        delOp: async seq => { mem.outbox.delete(seq); },
        ops: async () => Array.from(mem.outbox.values()).sort((a, b) => a.seq - b.seq),
      };
    }
    return {
      get: k => run('cache', 'readonly', s => s.get(k)),
      set: (k, v) => run('cache', 'readwrite', s => s.put(v, k)),
      clearCache: () => run('cache', 'readwrite', s => s.clear()),
      addOp: op => run('outbox', 'readwrite', s => s.add(op)),
      putOp: op => run('outbox', 'readwrite', s => s.put(op)),
      delOp: seq => run('outbox', 'readwrite', s => s.delete(seq)),
      ops: () => run('outbox', 'readonly', s => s.getAll()),
    };
  })();

  // ------------------------------------------------------------ Remote: Supabase
  function SupabaseRemote() {
    const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
    const BUCKET = 'project-photos';
    const raise = err => { throw isNetworkError(err) ? new NetworkError() : err; };
    const q = async p => {
      let r;
      try { r = await p; } catch (e) { raise(e); }
      if (r && r.error) raise(r.error);
      return r ? r.data : null;
    };
    const dup = e => e && (e.code === '23505' || /already exists|duplicate/i.test(e.message || ''));
    const insert = async (table, row) => {
      let r;
      try { r = await sb.from(table).insert(row); } catch (e) { raise(e); }
      if (r.error && !dup(r.error)) raise(r.error);
    };

    return {
      mode: 'supabase',
      async session() {
        const { data } = await sb.auth.getSession();
        const u = data && data.session && data.session.user;
        return u ? { id: u.id, email: u.email } : null;
      },
      async signIn(email, password) {
        let r;
        try { r = await sb.auth.signInWithPassword({ email, password }); } catch (e) { raise(e); }
        if (r.error) {
          if (isNetworkError(r.error)) throw new NetworkError();
          throw new Error(/invalid/i.test(r.error.message) ? 'Email atau kata sandi salah' : r.error.message);
        }
        return { id: r.data.user.id, email: r.data.user.email };
      },
      signOut: () => sb.auth.signOut(),
      profile: id => q(sb.from('profiles').select('*').eq('id', id).maybeSingle()),
      profiles: () => q(sb.from('profiles').select('*').order('created_at')),
      updateProfile: (id, patch) => q(sb.from('profiles').update(patch).eq('id', id)),
      projects: () => q(sb.from('projects').select('*').order('created_at', { ascending: false })),
      async finance() {
        const [finance, payments, expenses] = await Promise.all([
          q(sb.from('project_finance').select('*')),
          q(sb.from('payments').select('*').order('paid_at', { ascending: false })),
          q(sb.from('expenses').select('*').order('spent_at', { ascending: false })),
        ]);
        return { finance, payments, expenses };
      },
      // Alamat foto penuh (url) + versi kecil (thumb). Foto lama yang belum punya
      // versi kecil mendapat thumb = null; versi kecilnya dibuat menyusul (fillThumb).
      async photos(pid) {
        const rows = await q(sb.from('project_photos').select('*').eq('project_id', pid).order('taken_at', { ascending: false }));
        if (rows.length) {
          const paths = rows.map(x => x.storage_path);
          let r;
          try { r = await sb.storage.from(BUCKET).createSignedUrls(paths.concat(paths.map(thumbPath)), 60 * 60 * 24 * 7); } catch (e) { raise(e); }
          if (r.error) raise(r.error);
          const at = i => (r.data[i] && !r.data[i].error && r.data[i].signedUrl) || null;
          rows.forEach((x, i) => { x.url = at(i); x.thumb = at(i + rows.length); });
        }
        return rows;
      },
      // Membuat versi kecil untuk foto lama (sekali saja, oleh admin/mandor)
      async fillThumb(x) {
        let res;
        try { res = await fetch(x.url, { mode: 'cors', credentials: 'omit' }); } catch (e) { raise(e); }
        if (!res.ok) throw new Error('Foto tidak bisa diunduh');
        const t = await makeThumb(await res.blob());
        let up;
        try { up = await sb.storage.from(BUCKET).upload(thumbPath(x.storage_path), t, { contentType: 'image/jpeg', upsert: false }); } catch (e) { raise(e); }
        if (up.error && !dup(up.error)) raise(up.error);
        await cachePhoto(BUCKET, thumbPath(x.storage_path), t);
      },
      // Ringkasan semua foto (tanpa file) untuk menghitung kelengkapan dokumentasi
      photoIndex: () => q(sb.from('project_photos').select('id,project_id,phase,sta_m,milestone,source,lat,lng,taken_at')),
      materials: () => q(sb.from('project_materials').select('*').order('created_at')),
      async receiptUrl(path) {
        let r;
        try { r = await sb.storage.from('receipts').createSignedUrl(path, 60 * 60); } catch (e) { raise(e); }
        if (r.error) raise(r.error);
        return r.data.signedUrl;
      },
      async deleteExpense(x) {
        if (x.receipt_path) await q(sb.storage.from('receipts').remove([x.receipt_path]));
        await q(sb.from('expenses').delete().eq('id', x.id));
      },
      reports: pid => q(sb.from('daily_reports').select('*').eq('project_id', pid)
        .order('report_date', { ascending: false }).order('created_at', { ascending: false })),
      recentReports: n => q(sb.from('daily_reports').select('*').order('created_at', { ascending: false }).limit(n)),
      async deleteProject(id) {
        const ph = await q(sb.from('project_photos').select('storage_path').eq('project_id', id));
        if (ph.length) {
          const paths = ph.map(p => p.storage_path).concat(ph.map(p => thumbPath(p.storage_path)));
          await q(sb.storage.from(BUCKET).remove(paths));
          forgetPhotos(BUCKET, paths);
        }
        await q(sb.from('projects').delete().eq('id', id));
      },
      async deletePhoto(ph) {
        const paths = [ph.storage_path, thumbPath(ph.storage_path)];
        await q(sb.storage.from(BUCKET).remove(paths));
        await q(sb.from('project_photos').delete().eq('id', ph.id));
        forgetPhotos(BUCKET, paths);
      },
      deleteRow: (table, id) => q(sb.from(table).delete().eq('id', id)),
      updateRow: (table, id, patch) => q(sb.from(table).update(patch).eq('id', id)),
      // Riwayat perubahan tahap. Sebelum tambahan-dashboard.sql dijalankan tabelnya
      // belum ada: dianggap kosong supaya halaman lain tetap jalan.
      async events() {
        try { return await q(sb.from('project_events').select('*').order('at')); }
        catch (e) { if (isNetworkError(e)) throw e; return []; }
      },
      async exec(op) {
        switch (op.type) {
          case 'project.create':
            await insert('projects', Object.assign({ id: op.id }, op.data));
            if (op.finance) await q(sb.from('project_finance').upsert(Object.assign({ project_id: op.id }, op.finance)));
            return;
          case 'project.update':
            if (op.data && Object.keys(op.data).length) await q(sb.from('projects').update(op.data).eq('id', op.id));
            if (op.finance) await q(sb.from('project_finance').upsert(Object.assign({ project_id: op.id }, op.finance)));
            return;
          case 'photo.add': {
            const path = `${op.data.project_id}/${op.id}.jpg`;
            let up;
            try { up = await sb.storage.from(BUCKET).upload(path, op.blob, { contentType: 'image/jpeg', upsert: false }); } catch (e) { raise(e); }
            if (up.error && !dup(up.error)) raise(up.error);
            await cachePhoto(BUCKET, path, op.blob);
            // Versi kecil untuk daftar foto; bila gagal, foto tetap tersimpan (dibuat menyusul)
            try {
              const t = await makeThumb(op.blob);
              const ut = await sb.storage.from(BUCKET).upload(thumbPath(path), t, { contentType: 'image/jpeg', upsert: false });
              if (!ut.error || dup(ut.error)) await cachePhoto(BUCKET, thumbPath(path), t);
            } catch (e) { /* abaikan */ }
            await insert('project_photos', Object.assign({ id: op.id, storage_path: path }, op.data));
            return;
          }
          case 'report.add': return insert('daily_reports', Object.assign({ id: op.id }, op.data));
          case 'material.add': return insert('project_materials', Object.assign({ id: op.id }, op.data));
          case 'material.update': return q(sb.from('project_materials').update(op.data).eq('id', op.id));
          case 'payment.add': return insert('payments', Object.assign({ id: op.id }, op.data));
          case 'expense.add': {
            const row = Object.assign({ id: op.id }, op.data);
            if (op.blob) {
              const path = `${op.id}.jpg`;
              let up;
              try { up = await sb.storage.from('receipts').upload(path, op.blob, { contentType: 'image/jpeg', upsert: false }); } catch (e) { raise(e); }
              if (up.error && !dup(up.error)) raise(up.error);
              row.receipt_path = path;
            }
            return insert('expenses', row);
          }
        }
        throw new Error('Operasi tidak dikenal: ' + op.type);
      },
    };
  }

  // ------------------------------------------------------------ Remote: Demo
  function DemoRemote() {
    const KEY = 'efata_demo_db_v2', UKEY = 'efata_demo_user', PH = 'efata_demo_photo_', RC = 'efata_demo_receipt_';
    const PROFILES = [
      { id: 'demo-admin', email: 'admin@demo', full_name: 'Pemilik (Admin)', role: 'admin', created_at: '2026-01-01T00:00:00Z' },
      { id: 'demo-mandor', email: 'mandor@demo', full_name: 'Pak Mandor', role: 'mandor', created_at: '2026-01-02T00:00:00Z' },
      { id: 'demo-viewer', email: 'keluarga@demo', full_name: 'Keluarga', role: 'viewer', created_at: '2026-01-03T00:00:00Z' },
    ];
    let db = load();

    function seed() {
      const y = new Date().getFullYear();
      const at = days => { const t = new Date(); t.setDate(t.getDate() + days); return t.toISOString(); };
      const day = days => at(days).slice(0, 10);
      const P = (n, o) => Object.assign({
        id: uuid(), code: `PRJ-${y}-${String(n).padStart(4, '0')}`, company: 'CV Efata Jaya Truss',
        gps_accuracy: 6, notes: 'Data contoh — boleh dihapus.', progress: 0, start_date: null, target_date: null,
        sta_enabled: false, sta_start_m: 0, sta_interval_m: 25, photo_milestones: [0, 25, 50, 100],
        created_by: 'demo-admin', created_at: at(-60 + n * 8), updated_at: at(-60 + n * 8),
      }, o);
      const projects = [
        P(1, { name: 'Pengaspalan jalan dusun Ngaglik', work_type: 'Pengaspalan hotmix', client_name: 'Pemdus Ngaglik', client_phone: '081200000001', address: 'Ngaglik, Sleman', location_name: 'Sardonoharjo', lat: -7.7172, lng: 110.4086, length_m: 450, width_m: 4, area_m2: 1800, status: 'selesai', progress: 100, start_date: day(-50), target_date: day(-20), photo_milestones: [] }),
        P(2, { name: 'Talud saluran irigasi Sumberadi', work_type: 'Talud', client_name: 'Kelompok Tani Sumberadi', client_phone: '081200000002', address: 'Sumberadi, Mlati, Sleman', location_name: 'Sumberadi', lat: -7.7469, lng: 110.3381, length_m: 120, width_m: 1.5, area_m2: 180, status: 'berjalan', progress: 55, start_date: day(-14), target_date: day(21), sta_enabled: true }),
        P(3, { name: 'Rangka atap baja ringan rumah Bp. Hartono', work_type: 'Truss baja ringan', client_name: 'Hartono', client_phone: '081200000003', address: 'Jl. Kaliurang km 9, Sleman', location_name: 'Sardonoharjo', lat: -7.7186, lng: 110.3943, length_m: 12, width_m: 9, area_m2: 108, status: 'berjalan', progress: 80, start_date: day(-25), target_date: day(-2), company: 'CV Efata Jaya Truss', photo_milestones: [0, 50, 100] }),
        P(4, { name: 'Paving area parkir ruko Godean', work_type: 'Paving parkir', client_name: 'Ibu Sari', client_phone: '081200000004', address: 'Godean, Sleman', location_name: 'Sidoarum', lat: -7.7681, lng: 110.2937, length_m: 30, width_m: 18, area_m2: 540, status: 'penawaran', company: 'PT Reswara Jaya Semesta' }),
        P(5, { name: 'Drainase perumahan Griya Turi', work_type: 'Drainase', client_name: 'Pengembang Griya Turi', client_phone: '081200000005', address: 'Turi, Sleman', location_name: 'Wonokerto', lat: -7.6512, lng: 110.3768, length_m: 200, width_m: 0.6, area_m2: 120, status: 'survei', company: 'PT Reswara Jaya Semesta', sta_enabled: true }),
        P(6, { name: 'Overlay jalan lingkungan Depok', work_type: 'Patching & overlay', client_name: 'RW 05 Caturtunggal', client_phone: '081200000006', address: 'Caturtunggal, Depok, Sleman', location_name: 'Caturtunggal', lat: -7.7735, lng: 110.3931, length_m: 300, width_m: 3.5, area_m2: 1050, status: 'komplain', progress: 100, start_date: day(-45), target_date: day(-15), photo_milestones: [] }),
      ];
      const id = n => projects[n - 1].id;

      // Foto contoh dokumentasi STA untuk talud (titik 0+000 s.d. 0+120, progres 55%):
      // 0% dan 25% lengkap, 50% kurang di STA 0+025 dan 0+075, satu foto dari galeri,
      // satu foto yang lokasinya jauh dari jalur.
      const photos = [];
      const talud = projects[1];
      const addPhoto = (proj, sta, ms, days, extra) => {
        const pid = uuid();
        const when = at(days);
        const staTxt = sta == null ? '' : `STA ${Math.floor(sta / 1000)}+${String(Math.round(sta) % 1000).padStart(3, '0')} · `;
        const lat = proj.lat + ((extra && extra.dLat) || 0);
        const lng = proj.lng + (sta || 0) * 0.00000915;
        const url = demoImage([`${proj.code} · ${proj.name}`, `${staTxt}Progres ${ms}%`, `${new Date(when).toLocaleString('id-ID')} · ${lat.toFixed(6)}, ${lng.toFixed(6)}`], 20 + ms);
        if (url) { try { localStorage.setItem(PH + pid, url); } catch (e) { return; } }
        photos.push({
          id: pid, project_id: proj.id, storage_path: pid, phase: ms === 0 ? 'sebelum' : ms === 100 ? 'sesudah' : 'progres',
          caption: null, lat, lng, sta_m: sta, milestone: ms, source: (extra && extra.source) || 'kamera',
          taken_at: when, created_by: 'demo-mandor', created_at: when,
        });
      };
      [0, 25, 50, 75, 100, 120].forEach(s => {
        addPhoto(talud, s, 0, -14);
        addPhoto(talud, s, 25, -7, s === 100 ? { source: 'galeri' } : null);
        if (s !== 25 && s !== 75) addPhoto(talud, s, 50, -1, s === 50 ? { dLat: 0.004 } : null);
      });
      addPhoto(projects[2], null, 0, -25);
      return {
        seq: 6,
        projects,
        finance: [
          { project_id: id(1), contract_value: 420000000 },
          { project_id: id(2), contract_value: 165000000 },
          { project_id: id(3), contract_value: 38500000 },
          { project_id: id(4), contract_value: 97000000 },
          { project_id: id(6), contract_value: 210000000 },
        ],
        payments: [
          { id: uuid(), project_id: id(1), kind: 'dp', amount: 126000000, paid_at: day(-50), notes: '' },
          { id: uuid(), project_id: id(1), kind: 'pelunasan', amount: 294000000, paid_at: day(-15), notes: '' },
          { id: uuid(), project_id: id(2), kind: 'dp', amount: 50000000, paid_at: day(-14), notes: 'Transfer' },
          { id: uuid(), project_id: id(3), kind: 'dp', amount: 15000000, paid_at: day(-25), notes: '' },
          { id: uuid(), project_id: id(3), kind: 'termin', amount: 12000000, paid_at: day(-7), notes: '' },
          { id: uuid(), project_id: id(6), kind: 'dp', amount: 63000000, paid_at: day(-45), notes: '' },
          { id: uuid(), project_id: id(6), kind: 'termin', amount: 105000000, paid_at: day(-14), notes: '' },
        ],
        expenses: [
          { id: uuid(), project_id: id(1), category: 'material', supplier: 'AMP Sleman', items: [{ name: 'Aspal hotmix', qty: 230, unit: 'ton', price: 1078000 }], description: 'Aspal hotmix', amount: 247940000, payment_method: 'transfer', fund_source: 'kas', receipt_path: null, spent_at: day(-40) },
          { id: uuid(), project_id: id(1), category: 'upah', supplier: 'Tim pengaspalan', items: [], description: 'Upah tim', amount: 52000000, payment_method: 'tunai', fund_source: 'kas', receipt_path: null, spent_at: day(-20) },
          { id: uuid(), project_id: id(2), category: 'material', supplier: 'TB Sumber Rejeki', items: [{ name: 'Batu kali', qty: 40, unit: 'm³', price: 210000 }, { name: 'Semen 50 kg', qty: 300, unit: 'sak', price: 67000 }, { name: 'Pasir', qty: 6, unit: 'rit', price: 1200000 }], description: 'Batu kali, Semen 50 kg, Pasir', amount: 35700000, payment_method: 'transfer', fund_source: 'kas', receipt_path: null, spent_at: day(-12) },
          { id: uuid(), project_id: id(2), category: 'bbm', supplier: 'SPBU Mlati', items: [{ name: 'Solar', qty: 120, unit: 'liter', price: 6800 }], description: 'Solar', amount: 816000, payment_method: 'tunai', fund_source: 'kasbon', receipt_path: null, spent_at: day(-6) },
          { id: uuid(), project_id: id(3), category: 'material', supplier: 'Toko Baja Kaliurang', items: [{ name: 'Baja ringan C75', qty: 140, unit: 'batang', price: 125000 }], description: 'Baja ringan C75', amount: 17500000, payment_method: 'transfer', fund_source: 'kas', receipt_path: null, spent_at: day(-22) },
          { id: uuid(), project_id: id(6), category: 'material', supplier: 'AMP Sleman', items: [{ name: 'Aspal hotmix', qty: 110, unit: 'ton', price: 1100000 }], description: 'Aspal hotmix', amount: 121000000, payment_method: 'transfer', fund_source: 'kas', receipt_path: null, spent_at: day(-30) },
          { id: uuid(), project_id: null, category: 'alat', supplier: 'Bengkel Godean', items: [{ name: 'Servis stamper', qty: 1, unit: 'ls', price: 850000 }], description: 'Servis stamper', amount: 850000, payment_method: 'tunai', fund_source: 'pribadi', receipt_path: null, spent_at: day(-3) },
        ],
        reports: [
          { id: uuid(), project_id: id(2), kind: 'harian', report_date: day(-1), progress: 55, workers: 8, work_done: 'Pasangan batu sisi timur 60 m selesai.', issues: '', created_by: 'demo-mandor', created_at: at(-1) },
          { id: uuid(), project_id: id(3), kind: 'harian', report_date: day(-1), progress: 80, workers: 4, work_done: 'Pemasangan reng dan genteng metal 70%.', issues: 'Material genteng kurang 20 lembar.', created_by: 'demo-mandor', created_at: at(-1) },
          { id: uuid(), project_id: id(6), kind: 'komplain', report_date: day(-3), progress: null, workers: null, work_done: 'Klien melaporkan genangan di depan rumah no. 14 setelah hujan.', issues: 'Perlu cek kemiringan dan tambal ulang.', created_by: 'demo-admin', created_at: at(-3) },
        ],
        photos,
      };
    }
    // Gambar contoh sederhana untuk foto demo (bukan foto lapangan sungguhan)
    function demoImage(lines, hue) {
      try {
        const c = document.createElement('canvas'); c.width = 480; c.height = 360;
        const x = c.getContext('2d');
        const g = x.createLinearGradient(0, 0, 0, 360);
        g.addColorStop(0, `hsl(${hue},22%,66%)`); g.addColorStop(1, `hsl(${hue},28%,36%)`);
        x.fillStyle = g; x.fillRect(0, 0, 480, 360);
        x.fillStyle = 'rgba(40,30,20,.35)';
        x.beginPath(); x.moveTo(120, 290); x.lineTo(215, 120); x.lineTo(265, 120); x.lineTo(360, 290); x.fill();
        x.fillStyle = 'rgba(20,14,6,.62)'; x.fillRect(0, 290, 480, 70);
        x.fillStyle = '#D4740E'; x.fillRect(0, 290, 5, 70);
        x.fillStyle = '#fff';
        lines.forEach((l, i) => { x.font = `${i ? 500 : 700} 13px sans-serif`; x.fillText(l, 14, 309 + i * 19, 456); });
        return c.toDataURL('image/jpeg', 0.6);
      } catch (e) { return null; }
    }
    // Contoh kebutuhan material (ditambahkan juga ke data demo lama yang belum punya)
    function seedMaterials(projects) {
      const day = days => { const t = new Date(); t.setDate(t.getDate() + days); return t.toISOString().slice(0, 10); };
      const find = prefix => projects.find(p => String(p.name).startsWith(prefix));
      const out = [];
      const M = (p, o) => { if (p) out.push(Object.assign({ id: uuid(), project_id: p.id, status: 'belum', lead_days: 3, estimated: false, needed_date: null, needed_stage: null, supplier: null, notes: null, created_by: 'demo-admin', created_at: nowIso(), updated_at: nowIso() }, o)); };
      const talud = find('Talud'), paving = find('Paving'), atap = find('Rangka');
      M(talud, { name: 'Batu kali', qty: 78, unit: 'm³', needed_stage: 50, estimated: true, supplier: 'TB Sumber Rejeki' });
      M(talud, { name: 'Semen 50 kg', qty: 255, unit: 'sak', needed_date: day(2), status: 'dipesan', estimated: true, supplier: 'TB Sumber Rejeki' });
      M(talud, { name: 'Pasir', qty: 34, unit: 'm³', needed_stage: 75, estimated: true });
      M(paving, { name: 'Paving block', qty: 28350, unit: 'buah', needed_stage: 0, needed_date: day(10), estimated: true });
      M(paving, { name: 'Pasir', qty: 27, unit: 'm³', needed_stage: 0, estimated: true });
      M(atap, { name: 'Baja ringan C75', qty: 85, unit: 'batang', needed_stage: 0, status: 'tiba', arrived_at: new Date(Date.now() - 20 * 864e5).toISOString(), arrived_by: 'demo-mandor' });
      return out;
    }
    // Riwayat tahap contoh: survei → penawaran → berjalan → selesai (→ komplain)
    function seedEvents(projects) {
      const out = [];
      const plus = (iso, d) => new Date(new Date(iso).getTime() + d * 864e5).toISOString();
      projects.forEach(p => {
        const path = { penawaran: ['penawaran'], berjalan: ['penawaran', 'berjalan'], selesai: ['penawaran', 'berjalan', 'selesai'], komplain: ['penawaran', 'berjalan', 'selesai', 'komplain'] }[p.status] || [];
        let prev = 'survei';
        path.forEach(s => {
          const at = s === 'penawaran' ? plus(p.created_at, 3)
            : s === 'berjalan' ? (p.start_date ? p.start_date + 'T08:00:00.000Z' : plus(p.created_at, 7))
              : s === 'selesai' ? (p.target_date ? p.target_date + 'T16:00:00.000Z' : plus(p.created_at, 30))
                : plus(p.target_date ? p.target_date + 'T16:00:00.000Z' : p.created_at, 6);
          out.push({ id: uuid(), project_id: p.id, kind: 'tahap', from_status: prev, to_status: s, at, by: 'demo-admin' });
          prev = s;
        });
      });
      return out;
    }
    function load() {
      try {
        const s = localStorage.getItem(KEY);
        if (s) {
          const d = JSON.parse(s);
          let changed = false;
          if (!d.materials) { d.materials = seedMaterials(d.projects || []); changed = true; }
          if (!d.events) { d.events = seedEvents(d.projects || []); changed = true; }
          // Nama lokasi untuk proyek contoh lama yang belum punya
          const LOC = { 'Pengaspalan jalan dusun Ngaglik': 'Sardonoharjo', 'Talud saluran irigasi Sumberadi': 'Sumberadi', 'Rangka atap baja ringan rumah Bp. Hartono': 'Sardonoharjo', 'Paving area parkir ruko Godean': 'Sidoarum', 'Drainase perumahan Griya Turi': 'Wonokerto', 'Overlay jalan lingkungan Depok': 'Caturtunggal' };
          (d.projects || []).forEach(p => { if (p.location_name === undefined && LOC[p.name]) { p.location_name = LOC[p.name]; changed = true; } });
          if (changed) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* abaikan */ } }
          return d;
        }
      } catch (e) { /* abaikan */ }
      // Data demo versi lama (sebelum ada STA & pembelian) dibuang
      try {
        localStorage.removeItem('efata_demo_db_v1');
        Object.keys(localStorage).filter(k => k.startsWith(PH) || k.startsWith(RC)).forEach(k => localStorage.removeItem(k));
      } catch (e) { /* abaikan */ }
      const d = seed();
      d.materials = seedMaterials(d.projects);
      d.events = seedEvents(d.projects);
      try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* abaikan */ }
      return d;
    }
    function save() {
      try { localStorage.setItem(KEY, JSON.stringify(db)); }
      catch (e) { throw new Error('Penyimpanan demo di browser penuh. Hapus beberapa foto contoh.'); }
    }
    const me = () => { try { return localStorage.getItem(UKEY); } catch (e) { return null; } };
    const role = () => (PROFILES.find(p => p.id === me()) || {}).role;
    const call = async fn => {
      await new Promise(r => setTimeout(r, 80));
      if (navigator.onLine === false) throw new NetworkError();
      return clone(fn());
    };
    const deny = () => { throw new Error('Akses ditolak untuk peran ini'); };
    const finOk = () => ['admin', 'viewer'].includes(role());
    const TABLES = { daily_reports: 'reports', payments: 'payments', expenses: 'expenses', project_materials: 'materials', project_photos: 'photos' };
    // Progres proyek = progres laporan harian terbaru (sama dengan pemicu di database)
    function syncProgress(pid) {
      const last = db.reports.filter(x => x.project_id === pid && x.kind === 'harian' && x.progress != null)
        .sort((a, b) => (b.report_date + b.created_at).localeCompare(a.report_date + a.created_at))[0];
      const p = db.projects.find(x => x.id === pid);
      if (p && last) p.progress = last.progress;
    }

    return {
      mode: 'demo',
      profilesList: PROFILES,
      async session() {
        const id = me(); const p = PROFILES.find(x => x.id === id);
        return p ? { id: p.id, email: p.email } : null;
      },
      async signInDemo(id) { localStorage.setItem(UKEY, id); return this.session(); },
      async signOut() { localStorage.removeItem(UKEY); },
      profile: id => call(() => PROFILES.find(p => p.id === id) || null),
      profiles: () => call(() => PROFILES),
      updateProfile: () => call(() => deny()),
      projects: () => call(() => db.projects.slice().sort((a, b) => b.created_at.localeCompare(a.created_at))),
      // Mandor: tanpa nilai kontrak & pembayaran, hanya pembelian yang dicatatnya sendiri
      finance: () => call(() => finOk() ? { finance: db.finance, payments: db.payments, expenses: db.expenses }
        : { finance: [], payments: [], expenses: role() === 'mandor' ? db.expenses.filter(x => x.created_by === me()) : [] }),
      photos: pid => call(() => db.photos.filter(p => p.project_id === pid)
        .sort((a, b) => b.taken_at.localeCompare(a.taken_at))
        .map(p => { const url = localStorage.getItem(PH + p.id); return Object.assign({}, p, { url, thumb: url }); })),
      reports: pid => call(() => db.reports.filter(r => r.project_id === pid)
        .sort((a, b) => (b.report_date + b.created_at).localeCompare(a.report_date + a.created_at))),
      recentReports: n => call(() => db.reports.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, n)),
      materials: () => call(() => db.materials || []),
      photoIndex: () => call(() => db.photos.map(({ id, project_id, phase, sta_m, milestone, source, lat, lng, taken_at }) => ({ id, project_id, phase, sta_m, milestone, source, lat, lng, taken_at }))),
      receiptUrl: async path => { if (!finOk()) deny(); return localStorage.getItem(RC + path); },
      deleteExpense: x => call(() => {
        if (role() !== 'admin') deny();
        localStorage.removeItem(RC + x.id);
        db.expenses = db.expenses.filter(e => e.id !== x.id); save();
      }),
      deleteProject: id => call(() => {
        if (role() !== 'admin') deny();
        db.photos.filter(p => p.project_id === id).forEach(p => localStorage.removeItem(PH + p.id));
        ['photos', 'reports', 'payments', 'expenses'].forEach(t => { db[t] = db[t].filter(r => r.project_id !== id); });
        db.finance = db.finance.filter(f => f.project_id !== id);
        db.materials = (db.materials || []).filter(m => m.project_id !== id);
        db.projects = db.projects.filter(p => p.id !== id);
        save();
      }),
      deletePhoto: ph => call(() => {
        if (role() !== 'admin') deny();
        localStorage.removeItem(PH + ph.id); db.photos = db.photos.filter(p => p.id !== ph.id); save();
      }),
      deleteRow: (table, id) => call(() => {
        if (role() !== 'admin') deny();
        const t = TABLES[table];
        const row = (db[t] || []).find(r => r.id === id);
        db[t] = (db[t] || []).filter(r => r.id !== id);
        if (t === 'expenses') localStorage.removeItem(RC + id);
        if (t === 'reports' && row) syncProgress(row.project_id);
        save();
      }),
      // Mengubah satu baris (sama dengan aturan di database: Admin; material juga Mandor, status saja)
      updateRow: (table, id, patch) => call(() => {
        const t = TABLES[table], r = role();
        if (t === 'materials') {
          if (!['admin', 'mandor'].includes(r)) deny();
          if (r === 'mandor' && Object.keys(patch).some(k => !['status', 'arrived_at', 'arrived_by', 'notes'].includes(k))) throw new Error('Mandor hanya boleh mengubah status material');
        } else if (r !== 'admin') deny();
        const row = (db[t] || []).find(x => x.id === id);
        if (!row) throw new Error('Data tidak ditemukan');
        Object.assign(row, patch, t === 'materials' ? { updated_at: nowIso() } : {});
        if (t === 'reports') syncProgress(row.project_id);
        save();
      }),
      events: () => call(() => (db.events || []).slice().sort((a, b) => a.at.localeCompare(b.at))),
      async exec(op) {
        await new Promise(r => setTimeout(r, 120));
        if (navigator.onLine === false) throw new NetworkError();
        const r = role();
        const upsertFin = (pid, f) => {
          if (r !== 'admin') deny();
          const ex = db.finance.find(x => x.project_id === pid);
          if (ex) Object.assign(ex, f); else db.finance.push(Object.assign({ project_id: pid }, f));
        };
        switch (op.type) {
          case 'project.create': {
            if (r !== 'admin') deny();
            if (!db.projects.some(p => p.id === op.id)) {
              db.seq += 1;
              db.projects.push(Object.assign({ progress: 0, status: 'survei' }, op.data, {
                id: op.id, code: `PRJ-${new Date().getFullYear()}-${String(db.seq).padStart(4, '0')}`,
                created_by: me(), created_at: op.created_at || nowIso(), updated_at: nowIso(),
              }));
            }
            if (op.finance) upsertFin(op.id, op.finance);
            break;
          }
          case 'project.update': {
            if (r !== 'admin') deny();
            const p = db.projects.find(x => x.id === op.id);
            if (!p) throw new Error('Proyek tidak ditemukan');
            if (op.data && op.data.status && op.data.status !== p.status) {
              (db.events = db.events || []).push({ id: uuid(), project_id: p.id, kind: 'tahap', from_status: p.status, to_status: op.data.status, at: op.created_at || nowIso(), by: me() });
            }
            Object.assign(p, op.data || {}, { updated_at: nowIso() });
            if (op.finance) upsertFin(op.id, op.finance);
            break;
          }
          case 'photo.add': {
            if (!['admin', 'mandor'].includes(r)) deny();
            if (db.photos.some(p => p.id === op.id)) break;
            const url = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(op.blob); });
            try { localStorage.setItem(PH + op.id, url); }
            catch (e) { throw new Error('Penyimpanan demo di browser penuh. Hapus beberapa foto contoh.'); }
            db.photos.push(Object.assign({ id: op.id, storage_path: op.id, created_by: me(), created_at: nowIso() }, op.data));
            break;
          }
          case 'report.add': {
            if (!['admin', 'mandor'].includes(r)) deny();
            if (db.reports.some(x => x.id === op.id)) break;
            db.reports.push(Object.assign({ id: op.id, created_by: me(), created_at: op.created_at || nowIso() }, op.data));
            syncProgress(op.data.project_id);
            break;
          }
          case 'payment.add': {
            if (r !== 'admin') deny();
            if (!db.payments.some(x => x.id === op.id)) db.payments.push(Object.assign({ id: op.id }, op.data));
            break;
          }
          case 'material.add': {
            if (r !== 'admin') deny();
            db.materials = db.materials || [];
            if (!db.materials.some(x => x.id === op.id)) {
              db.materials.push(Object.assign({ status: 'belum', lead_days: 3, estimated: false }, op.data, { id: op.id, created_by: me(), created_at: op.created_at || nowIso(), updated_at: nowIso() }));
            }
            break;
          }
          case 'material.update': {
            if (!['admin', 'mandor'].includes(r)) deny();
            const allowed = ['status', 'arrived_at', 'arrived_by', 'notes'];
            if (r === 'mandor' && Object.keys(op.data || {}).some(k => !allowed.includes(k))) throw new Error('Mandor hanya boleh mengubah status material');
            const m = (db.materials || []).find(x => x.id === op.id);
            if (!m) throw new Error('Material tidak ditemukan');
            Object.assign(m, op.data, { updated_at: nowIso() });
            break;
          }
          case 'expense.add': {
            if (r !== 'admin' && r !== 'mandor') deny();
            if (db.expenses.some(x => x.id === op.id)) break;
            const row = Object.assign({ id: op.id, receipt_path: null }, op.data, { created_by: me(), created_at: op.created_at || nowIso() });
            if (op.blob) {
              const url = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(op.blob); });
              try { localStorage.setItem(RC + op.id, url); }
              catch (e) { throw new Error('Penyimpanan demo di browser penuh. Kembalikan data contoh di menu Akun.'); }
              row.receipt_path = op.id;
            }
            db.expenses.push(row);
            break;
          }
          default: throw new Error('Operasi tidak dikenal: ' + op.type);
        }
        save();
      },
      reset() {
        Object.keys(localStorage).filter(k => k.startsWith(PH) || k.startsWith(RC)).forEach(k => localStorage.removeItem(k));
        localStorage.removeItem(KEY);
        db = load();
      },
    };
  }

  // ------------------------------------------------------------ Repository
  const useSupabase = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
  const remote = useSupabase ? SupabaseRemote() : DemoRemote();
  const listeners = new Set();
  const ME_KEY = 'efata_me_' + remote.mode;
  let NS = null;            // namespace cache per pengguna
  let ROLE = null;          // peran pengguna yang sedang masuk
  let online = navigator.onLine !== false;
  let flushing = null;

  const emit = () => listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  function setOnline(v) { if (online !== v) { online = v; emit(); } }
  const key = k => `${NS}:${k}`;

  async function cached(k, fetcher) {
    try {
      const v = await fetcher();
      IDB.set(key(k), v).catch(() => {});
      setOnline(true);
      return { data: v, fresh: true };
    } catch (e) {
      if (!isNetworkError(e)) throw e;
      setOnline(false);
      let v = null;
      try { v = await IDB.get(key(k)); } catch (err) { /* abaikan */ }
      return { data: v == null ? null : v, fresh: false };
    }
  }

  // Foto lama tanpa versi kecil: dibuat satu per satu di latar belakang (admin/mandor saja,
  // karena hanya mereka yang boleh mengunggah). Tiap foto dicoba sekali per sesi.
  const thumbTried = new Set();
  let thumbRun = null;
  function fillThumbs(list) {
    if (!remote.fillThumb || !['admin', 'mandor'].includes(ROLE)) return;
    const todo = list.filter(x => x.url && !x.thumb && !x._pending && x.storage_path && !thumbTried.has(x.id));
    todo.forEach(x => thumbTried.add(x.id));
    if (!todo.length) return;
    thumbRun = (thumbRun || Promise.resolve()).then(async () => {
      for (const x of todo) {
        if (navigator.onLine === false) { thumbTried.delete(x.id); continue; }
        try { await remote.fillThumb(x); } catch (e) { if (isNetworkError(e)) thumbTried.delete(x.id); }
      }
    });
  }

  async function myOps() {
    if (!NS) return [];
    const all = await IDB.ops();
    return all.filter(o => o.ns === NS).sort((a, b) => a.seq - b.seq);
  }

  async function enqueue(op) {
    if (!NS) throw new Error('Belum masuk');
    op.ns = NS;
    op.id = op.id || uuid();
    op.created_at = op.created_at || nowIso();
    await IDB.addOp(op);
    emit();
    // Tunggu pengiriman maksimal 20 detik; selebihnya tetap di antrean.
    await Promise.race([flush(), new Promise(r => setTimeout(r, 20000))]);
    return op.id;
  }

  function flush() {
    if (flushing) return flushing;
    flushing = (async () => {
      try {
        for (let round = 0; round < 3; round++) {
          const ops = (await myOps()).filter(o => !o.failed);
          if (!ops.length) break;
          let stop = false;
          for (const op of ops) {
            try {
              await remote.exec(op);
              await IDB.delOp(op.seq);
              setOnline(true);
            } catch (e) {
              if (isNetworkError(e)) { setOnline(false); stop = true; break; }
              op.failed = true;
              op.error = (e && e.message) || String(e);
              await IDB.putOp(op);
            }
            emit();
          }
          if (stop) break;
        }
      } finally {
        flushing = null;
        emit();
      }
    })();
    return flushing;
  }

  function opLabel(op) {
    return {
      'project.create': 'Proyek baru', 'project.update': 'Perubahan proyek', 'photo.add': 'Foto',
      'report.add': op.data && op.data.kind === 'komplain' ? 'Catatan komplain' : 'Laporan harian',
      'payment.add': 'Pembayaran', 'expense.add': 'Pembelian', 'material.add': 'Kebutuhan material', 'material.update': 'Status material',
    }[op.type] || op.type;
  }

  const Data = {
    mode: remote.mode,
    remote,
    uuid,
    isNetworkError,
    get online() { return online; },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    // ---------- sesi
    async boot() {
      let s = null;
      try { s = await remote.session(); } catch (e) { if (!isNetworkError(e)) throw e; }
      if (!s) {
        // Tanpa sinyal: pakai profil terakhir supaya tetap bisa bekerja.
        if (navigator.onLine === false) {
          try { const m = JSON.parse(localStorage.getItem(ME_KEY)); if (m) { NS = `${remote.mode}:${m.id}`; ROLE = m.role; return m; } } catch (e) { /* abaikan */ }
        }
        return null;
      }
      NS = `${remote.mode}:${s.id}`;
      const { data } = await cached('me', () => remote.profile(s.id));
      if (!data) return { id: s.id, email: s.email, full_name: s.email, role: null };
      const me = Object.assign({ email: s.email }, data);
      ROLE = me.role;
      try { localStorage.setItem(ME_KEY, JSON.stringify(me)); } catch (e) { /* abaikan */ }
      flush();
      return me;
    },
    async signIn(email, password) { await remote.signIn(email, password); return Data.boot(); },
    async signInDemo(id) { await remote.signInDemo(id); return Data.boot(); },
    async signOut() {
      const pending = (await myOps()).length;
      if (pending) throw new Error(`Masih ada ${pending} data yang belum terkirim. Sambungkan internet dulu sebelum keluar.`);
      await remote.signOut();
      try { localStorage.removeItem(ME_KEY); await IDB.clearCache(); } catch (e) { /* abaikan */ }
      try { if ('caches' in window) await caches.delete(PHOTO_CACHE); } catch (e) { /* abaikan */ }
      ROLE = null;
      NS = null;
    },

    // ---------- baca
    async projects() {
      const { data, fresh } = await cached('projects', () => remote.projects());
      const list = (data || []).map(p => Object.assign({}, p));
      for (const op of await myOps()) {
        if (op.type === 'project.create' && !list.some(p => p.id === op.id)) {
          list.unshift(Object.assign({ status: 'survei', progress: 0 }, op.data, {
            id: op.id, code: null, created_at: op.created_at, updated_at: op.created_at, _pending: true,
          }));
        } else if (op.type === 'project.update') {
          const p = list.find(x => x.id === op.id);
          if (p) Object.assign(p, op.data || {}, { _pending: true });
        } else if (op.type === 'report.add' && op.data.kind === 'harian' && op.data.progress != null) {
          const p = list.find(x => x.id === op.data.project_id);
          if (p) p.progress = op.data.progress;
        }
      }
      return { list, fresh };
    },
    async project(id) {
      const { list, fresh } = await Data.projects();
      return { project: list.find(p => p.id === id) || null, fresh };
    },
    async finance() {
      const { data, fresh } = await cached('finance', () => remote.finance());
      const f = data ? clone(data) : { finance: [], payments: [], expenses: [] };
      for (const op of await myOps()) {
        if ((op.type === 'project.create' || op.type === 'project.update') && op.finance) {
          const ex = f.finance.find(x => x.project_id === op.id);
          if (ex) Object.assign(ex, op.finance); else f.finance.push(Object.assign({ project_id: op.id }, op.finance));
        }
        if (op.type === 'payment.add') f.payments.unshift(Object.assign({ id: op.id, _pending: true }, op.data));
        if (op.type === 'expense.add') {
          f.expenses.unshift(Object.assign({ id: op.id, _pending: true, receipt_path: null, _receiptUrl: op.blob ? URL.createObjectURL(op.blob) : null }, op.data));
        }
      }
      return Object.assign(f, { fresh });
    },
    // Ringkasan semua foto (tanpa file) untuk kelengkapan dokumentasi
    async photoIndex() {
      const { data, fresh } = await cached('photo-index', () => remote.photoIndex());
      const list = (data || []).slice();
      for (const op of await myOps()) {
        if (op.type === 'photo.add' && !list.some(p => p.id === op.id)) list.push(Object.assign({ id: op.id, _pending: true }, op.data));
      }
      return { list, fresh };
    },
    // Kebutuhan material semua proyek (+ yang belum terkirim)
    async materials() {
      const { data, fresh } = await cached('materials', () => remote.materials());
      const list = (data || []).map(m => Object.assign({}, m));
      for (const op of await myOps()) {
        if (op.type === 'material.add' && !list.some(m => m.id === op.id)) {
          list.push(Object.assign({ status: 'belum', lead_days: 3 }, op.data, { id: op.id, created_at: op.created_at, _pending: true }));
        } else if (op.type === 'material.update') {
          const m = list.find(x => x.id === op.id);
          if (m) Object.assign(m, op.data, { _pending: true });
        }
      }
      return { list, fresh };
    },
    // Alamat foto struk (sementara, untuk ditampilkan)
    async receiptUrl(x) {
      if (x._receiptUrl) return x._receiptUrl;
      if (!x.receipt_path) return null;
      try { return await remote.receiptUrl(x.receipt_path); }
      catch (e) { if (isNetworkError(e)) return null; throw e; }
    },
    async photos(pid) {
      const { data, fresh } = await cached('photos:' + pid, () => remote.photos(pid));
      const list = (data || []).slice();
      for (const op of await myOps()) {
        if (op.type === 'photo.add' && op.data.project_id === pid && !list.some(p => p.id === op.id)) {
          const url = URL.createObjectURL(op.blob);
          list.unshift(Object.assign({ id: op.id, url, thumb: url, _pending: true }, op.data));
        }
      }
      list.sort((a, b) => String(b.taken_at).localeCompare(String(a.taken_at)));
      if (fresh) fillThumbs(list);
      return { list, fresh };
    },
    async reports(pid) {
      const { data, fresh } = await cached('reports:' + pid, () => remote.reports(pid));
      const list = (data || []).slice();
      for (const op of await myOps()) {
        if (op.type === 'report.add' && op.data.project_id === pid && !list.some(r => r.id === op.id)) {
          list.unshift(Object.assign({ id: op.id, created_at: op.created_at, _pending: true }, op.data));
        }
      }
      return { list, fresh };
    },
    async recentReports(n) {
      const { data, fresh } = await cached('recent-reports', () => remote.recentReports(n));
      const list = (data || []).slice();
      for (const op of await myOps()) {
        if (op.type === 'report.add' && !list.some(r => r.id === op.id)) {
          list.unshift(Object.assign({ id: op.id, created_at: op.created_at, _pending: true }, op.data));
        }
      }
      return { list: list.slice(0, n), fresh };
    },
    async profiles() {
      const { data } = await cached('profiles', () => remote.profiles());
      return data || [];
    },
    // Riwayat perubahan tahap semua proyek (+ perubahan tahap yang belum terkirim)
    async events() {
      const { data, fresh } = await cached('events', () => remote.events());
      const list = (data || []).slice();
      for (const op of await myOps()) {
        if (op.type === 'project.update' && op.data && op.data.status) {
          list.push({ id: 'op' + op.seq, project_id: op.id, kind: 'tahap', from_status: null, to_status: op.data.status, at: op.created_at, _pending: true });
        }
      }
      return { list, fresh };
    },

    // ---------- tulis (lewat antrean, aman tanpa sinyal)
    // Mengembalikan id proyek baru (supaya halaman bisa langsung membukanya)
    createProject: async (data, finance) => { const id = uuid(); await enqueue({ type: 'project.create', id, data, finance: finance || null }); return id; },
    updateProject: (id, data, finance) => enqueue({ type: 'project.update', id, data, finance: finance || null }),
    addPhoto: (data, blob) => enqueue({ type: 'photo.add', id: uuid(), data, blob }),
    addReport: data => enqueue({ type: 'report.add', id: uuid(), data }),
    addPayment: data => enqueue({ type: 'payment.add', id: uuid(), data }),
    addExpense: (data, blob) => enqueue({ type: 'expense.add', id: uuid(), data, blob: blob || null }),
    addMaterial: data => enqueue({ type: 'material.add', id: uuid(), data }),
    updateMaterial: (id, data) => enqueue({ type: 'material.update', id, data }),

    // ---------- hapus & kelola tim (butuh internet)
    async deleteProject(id) { await remote.deleteProject(id); },
    async deleteExpense(x) { await remote.deleteExpense(x); },
    async deletePhoto(ph) { await remote.deletePhoto(ph); },
    async deleteRow(table, id) { await remote.deleteRow(table, id); },
    // Mengubah data yang sudah tersimpan (butuh internet, seperti menghapus)
    async updateRow(table, id, patch) { await remote.updateRow(table, id, patch); },
    async updateProfile(id, patch) { await remote.updateProfile(id, patch); },

    // ---------- status sinkronisasi
    flush,
    async queue() {
      return (await myOps()).map(o => ({ seq: o.seq, type: o.type, label: opLabel(o), created_at: o.created_at, failed: !!o.failed, error: o.error || '' }));
    },
    async retry(seq) {
      const op = (await myOps()).find(o => o.seq === seq);
      if (op) { delete op.failed; delete op.error; await IDB.putOp(op); emit(); await flush(); }
    },
    async discard(seq) { await IDB.delOp(seq); emit(); },
  };

  window.addEventListener('online', () => { setOnline(true); flush(); });
  window.addEventListener('offline', () => setOnline(false));
  setInterval(() => { if (NS && navigator.onLine !== false) flush(); }, 30000);

  window.Data = Data;
})();
