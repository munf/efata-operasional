/* =====================================================================
   Pengaturan aplikasi (dipakai aplikasi HP dan dashboard laptop)

   CARA MENGISI KUNCI SUPABASE
   1. Buka dashboard Supabase → pilih project → Project Settings → API Keys.
   2. Salin "Project URL"  → tempel ke SUPABASE_URL
      (bentuknya https://xxxxxxxx.supabase.co).
   3. Salin salah satu kunci PUBLIK → tempel ke SUPABASE_ANON_KEY:
        - "anon public" (diawali eyJ...), atau
        - "Publishable key" (diawali sb_publishable_...).
   4. Simpan file ini, lalu unggah ulang / deploy ulang aplikasi.

   JANGAN PERNAH menempel kunci RAHASIA di sini: "service_role" atau
   "Secret key" (sb_secret_...). Kunci itu bisa membuka seluruh data dan
   aplikasi akan menolak berjalan bila kunci rahasia terpasang.

   Kunci publik memang aman ditaruh di sini; keamanan data dijaga oleh
   aturan akses (Row Level Security) di database (supabase/schema.sql).

   Selama dua isian di bawah kosong, aplikasi berjalan dalam MODE DEMO
   (data contoh, hanya tersimpan di browser yang sedang dipakai).
   ===================================================================== */
window.APP_CONFIG = {
  SUPABASE_URL: 'https://qcsvgzhdqyclmajynszo.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_C7_n3e1dx0u9e3_61dl7LQ_7w_-TeF7',  // kunci publik (Publishable key)

  // Perusahaan pelaksana yang bisa dipilih di form proyek
  COMPANIES: ['CV Efata Jaya Truss', 'PT Reswara Jaya Semesta'],
};
