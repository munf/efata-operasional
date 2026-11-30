-- =====================================================================
-- Akun mandor bersama (APK Efata Ops masuk otomatis tanpa login).
-- Nama orang yang memegang HP ditanya sekali di aplikasi, lalu disimpan di
-- kolom reporter_name pada laporan, foto, dan pembelian.
--
-- Urutan:
--   1. Jalankan supabase/tanpa-keluarga.sql (akun baru otomatis Mandor).
--   2. Jalankan file ini di Supabase → SQL Editor → Run. Aman dijalankan ulang.
--   3. Supabase → Authentication → Users → Add user → Create new user:
--      email mis. mandor@efatagroup.id, kata sandi buatan Anda, centang Auto Confirm.
--   4. GitHub repo → Settings → Secrets and variables → Actions → tambah
--      MANDOR_EMAIL dan MANDOR_PASSWORD dengan email & kata sandi akun itu.
-- =====================================================================

alter table public.daily_reports  add column if not exists reporter_name text;
alter table public.project_photos add column if not exists reporter_name text;
alter table public.expenses       add column if not exists reporter_name text;

-- Cek: akun mandor bersama harus berperan mandor
select email, full_name, role from public.profiles order by created_at;
