-- =====================================================================
--  Skema database aplikasi operasional kontraktor
--  Jalankan seluruh file ini SEKALI di Supabase: menu "SQL Editor" -> New query
--  -> tempel isi file ini -> Run.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. Profil pengguna & peran
--    admin  : pemilik / surveyor. Bisa semua.
--    mandor : lihat proyek, tambah foto & laporan harian. Tidak lihat keuangan.
--    viewer : keluarga / pemilik. Lihat semua termasuk keuangan, tidak bisa ubah.
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  full_name   text not null default '',
  role        text not null default 'mandor' check (role in ('admin','mandor','viewer')),
  created_at  timestamptz not null default now()
);

create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- Setiap user baru otomatis dapat profil (peran Mandor). User PERTAMA otomatis jadi admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    case when exists (select 1 from public.profiles) then 'mandor' else 'admin' end
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 2. Proyek
-- ---------------------------------------------------------------------
create sequence if not exists public.project_code_seq;

create table if not exists public.projects (
  id              uuid primary key default gen_random_uuid(),
  code            text unique,
  name            text not null,
  company         text,
  work_type       text,
  client_name     text,
  client_phone    text,
  address         text,
  location_name   text,                 -- nama lokasi/dusun/desa, dicetak di cap foto (mis. "Balerante")
  lat             double precision,
  lng             double precision,
  gps_accuracy    double precision,
  length_m        numeric,
  width_m         numeric,
  area_m2         numeric,
  notes           text,
  status          text not null default 'survei'
                  check (status in ('survei','penawaran','berjalan','selesai','komplain','batal')),
  progress        int not null default 0 check (progress between 0 and 100),
  start_date      date,
  target_date     date,
  -- Dokumentasi foto: pekerjaan memanjang memakai titik STA
  -- (mis. tiap 25 m dari STA awal sepanjang length_m), masing-masing wajib
  -- punya foto pada tahap progres di photo_milestones.
  sta_enabled       boolean not null default false,
  sta_start_m       numeric not null default 0 check (sta_start_m >= 0),
  sta_interval_m    numeric not null default 25 check (sta_interval_m > 0),
  photo_milestones  int[] not null default '{0,25,50,100}',
  created_by      uuid references auth.users(id) default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Kode proyek otomatis: PRJ-2026-0001
create or replace function public.set_project_code() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.code is null or new.code = '' then
    new.code := 'PRJ-' || to_char(now(), 'YYYY') || '-' ||
                lpad(nextval('public.project_code_seq')::text, 4, '0');
  end if;
  return new;
end $$;

drop trigger if exists projects_code on public.projects;
create trigger projects_code before insert on public.projects
  for each row execute function public.set_project_code();

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists projects_touch on public.projects;
create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- 3. Foto proyek (file disimpan di Storage bucket "project-photos")
-- ---------------------------------------------------------------------
create table if not exists public.project_photos (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects(id) on delete cascade,
  storage_path  text not null,
  phase         text not null default 'progres' check (phase in ('sebelum','progres','sesudah')),
  caption       text,
  lat           double precision,
  lng           double precision,
  sta_m         numeric,                                  -- posisi STA dalam meter (null = foto bukan per STA)
  milestone     int check (milestone between 0 and 100),  -- tahap dokumentasi 0/25/50/75/100 (null = foto bebas)
  source        text not null default 'kamera' check (source in ('kamera','galeri')),
  taken_at      timestamptz not null default now(),
  created_by    uuid references auth.users(id) default auth.uid(),
  created_at    timestamptz not null default now()
);
create index if not exists project_photos_project_idx on public.project_photos(project_id);

-- ---------------------------------------------------------------------
-- 4. Laporan harian & catatan komplain
--    kind = 'harian'   : laporan harian mandor
--    kind = 'komplain' : keluhan klien setelah/selama pekerjaan
-- ---------------------------------------------------------------------
create table if not exists public.daily_reports (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects(id) on delete cascade,
  kind         text not null default 'harian' check (kind in ('harian','komplain')),
  report_date  date not null default current_date,
  progress     int check (progress between 0 and 100),
  workers      int,
  work_done    text,
  issues       text,
  created_by   uuid references auth.users(id) default auth.uid(),
  created_at   timestamptz not null default now()
);
create index if not exists daily_reports_project_idx on public.daily_reports(project_id);

-- Laporan harian otomatis memperbarui progres proyek
create or replace function public.apply_report_progress() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'harian' and new.progress is not null then
    update public.projects set progress = new.progress where id = new.project_id;
  end if;
  return new;
end $$;

drop trigger if exists daily_reports_progress on public.daily_reports;
create trigger daily_reports_progress after insert on public.daily_reports
  for each row execute function public.apply_report_progress();

-- ---------------------------------------------------------------------
-- 5. Keuangan: nilai kontrak, pembayaran klien & pengeluaran
--    Disimpan terpisah dari tabel projects supaya mandor tidak bisa
--    membaca nilai kontrak sama sekali (dikunci di level database).
-- ---------------------------------------------------------------------
create table if not exists public.project_finance (
  project_id      uuid primary key references public.projects(id) on delete cascade,
  contract_value  numeric not null default 0 check (contract_value >= 0),
  updated_at      timestamptz not null default now()
);

drop trigger if exists project_finance_touch on public.project_finance;
create trigger project_finance_touch before update on public.project_finance
  for each row execute function public.touch_updated_at();

create table if not exists public.payments (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  kind        text not null default 'termin' check (kind in ('dp','termin','pelunasan','lainnya')),
  amount      numeric not null check (amount >= 0),
  paid_at     date not null default current_date,
  notes       text,
  created_by  uuid references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists payments_project_idx on public.payments(project_id);

-- Pengeluaran / pembelian. project_id kosong = pembelian umum / kantor.
create table if not exists public.expenses (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid references public.projects(id) on delete cascade,
  category        text not null default 'material'
                  check (category in ('material','alat','bbm','upah','konsumsi','transport','lainnya')),
  supplier        text,
  items           jsonb not null default '[]',   -- [{name, qty, unit, price}]
  description     text,
  amount          numeric not null check (amount >= 0),
  payment_method  text check (payment_method in ('tunai','transfer')),
  fund_source     text check (fund_source in ('kas','pribadi','kasbon')),
  receipt_path    text,                          -- foto struk di bucket "receipts"
  notes           text,
  spent_at        date not null default current_date,
  created_by   uuid references auth.users(id) default auth.uid(),
  created_at   timestamptz not null default now()
);
create index if not exists expenses_project_idx on public.expenses(project_id);

-- ---------------------------------------------------------------------
-- 5b. Kebutuhan material per proyek + pengingat persiapan
--     Pengingat muncul berdasarkan tanggal dibutuhkan (needed_date, lead_days
--     hari sebelumnya) dan/atau tahap progres (needed_stage: 0 = sebelum mulai).
--     Tidak ada harga di sini, jadi mandor boleh melihat.
-- ---------------------------------------------------------------------
create table if not exists public.project_materials (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects(id) on delete cascade,
  name          text not null,
  qty           numeric not null default 0 check (qty >= 0),
  unit          text,
  needed_date   date,
  needed_stage  int check (needed_stage between 0 and 100),
  lead_days     int not null default 3 check (lead_days between 0 and 60),
  status        text not null default 'belum' check (status in ('belum','dipesan','tiba')),
  supplier      text,
  notes         text,
  estimated     boolean not null default false,   -- hasil perkiraan otomatis dari ukuran proyek
  arrived_at    timestamptz,
  arrived_by    uuid references auth.users(id),
  created_by    uuid references auth.users(id) default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists project_materials_project_idx on public.project_materials(project_id);

drop trigger if exists project_materials_touch on public.project_materials;
create trigger project_materials_touch before update on public.project_materials
  for each row execute function public.touch_updated_at();

-- Mandor hanya boleh mengubah status (dipesan / tiba), bukan isi kebutuhannya
create or replace function public.guard_material_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.app_role() = 'mandor' and
     (new.project_id, new.name, new.qty, new.unit, new.needed_date, new.needed_stage, new.lead_days, new.supplier, new.estimated)
     is distinct from
     (old.project_id, old.name, old.qty, old.unit, old.needed_date, old.needed_stage, old.lead_days, old.supplier, old.estimated) then
    raise exception 'Mandor hanya boleh mengubah status material';
  end if;
  return new;
end $$;

drop trigger if exists project_materials_guard on public.project_materials;
create trigger project_materials_guard before update on public.project_materials
  for each row execute function public.guard_material_update();

-- ---------------------------------------------------------------------
-- 6. Hak akses (Row Level Security)
-- ---------------------------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.projects       enable row level security;
alter table public.project_photos enable row level security;
alter table public.daily_reports  enable row level security;
alter table public.project_finance enable row level security;
alter table public.payments       enable row level security;
alter table public.expenses       enable row level security;
alter table public.project_materials enable row level security;

-- project_materials: semua anggota melihat, admin menambah/menghapus,
-- admin & mandor mengubah (mandor hanya status, dijaga trigger di atas)
drop policy if exists "materials read"   on public.project_materials;
drop policy if exists "materials insert" on public.project_materials;
drop policy if exists "materials update" on public.project_materials;
drop policy if exists "materials delete" on public.project_materials;
create policy "materials read"   on public.project_materials for select to authenticated
  using (public.app_role() is not null);
create policy "materials insert" on public.project_materials for insert to authenticated
  with check (public.app_role() = 'admin');
create policy "materials update" on public.project_materials for update to authenticated
  using (public.app_role() in ('admin','mandor')) with check (public.app_role() in ('admin','mandor'));
create policy "materials delete" on public.project_materials for delete to authenticated
  using (public.app_role() = 'admin');

-- profiles
drop policy if exists "profiles read"  on public.profiles;
drop policy if exists "profiles admin" on public.profiles;
create policy "profiles read"  on public.profiles for select to authenticated
  using (public.app_role() is not null);
create policy "profiles admin" on public.profiles for update to authenticated
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');

-- projects
drop policy if exists "projects read"   on public.projects;
drop policy if exists "projects insert" on public.projects;
drop policy if exists "projects update" on public.projects;
drop policy if exists "projects delete" on public.projects;
create policy "projects read"   on public.projects for select to authenticated
  using (public.app_role() is not null);
create policy "projects insert" on public.projects for insert to authenticated
  with check (public.app_role() = 'admin');
create policy "projects update" on public.projects for update to authenticated
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');
create policy "projects delete" on public.projects for delete to authenticated
  using (public.app_role() = 'admin');

-- project_photos
drop policy if exists "photos read"   on public.project_photos;
drop policy if exists "photos insert" on public.project_photos;
drop policy if exists "photos delete" on public.project_photos;
create policy "photos read"   on public.project_photos for select to authenticated
  using (public.app_role() is not null);
create policy "photos insert" on public.project_photos for insert to authenticated
  with check (public.app_role() in ('admin','mandor'));
create policy "photos delete" on public.project_photos for delete to authenticated
  using (public.app_role() = 'admin');

-- daily_reports
drop policy if exists "reports read"   on public.daily_reports;
drop policy if exists "reports insert" on public.daily_reports;
drop policy if exists "reports delete" on public.daily_reports;
create policy "reports read"   on public.daily_reports for select to authenticated
  using (public.app_role() is not null);
create policy "reports insert" on public.daily_reports for insert to authenticated
  with check (public.app_role() in ('admin','mandor'));
create policy "reports delete" on public.daily_reports for delete to authenticated
  using (public.app_role() = 'admin');

-- project_finance & payments: admin tulis, admin + viewer baca,
-- mandor TIDAK bisa membaca sama sekali.
drop policy if exists "finance read"  on public.project_finance;
drop policy if exists "finance write" on public.project_finance;
create policy "finance read"  on public.project_finance for select to authenticated
  using (public.app_role() in ('admin','viewer'));
create policy "finance write" on public.project_finance for all to authenticated
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');

drop policy if exists "payments read"  on public.payments;
drop policy if exists "payments write" on public.payments;
create policy "payments read"  on public.payments for select to authenticated
  using (public.app_role() in ('admin','viewer'));
create policy "payments write" on public.payments for all to authenticated
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');

-- expenses (pembelian): admin & mandor boleh mencatat. Mandor hanya melihat
-- pembelian yang dicatatnya sendiri dan tidak bisa mengubah atau menghapus.
drop policy if exists "expenses read"   on public.expenses;
drop policy if exists "expenses write"  on public.expenses;
drop policy if exists "expenses insert" on public.expenses;
drop policy if exists "expenses update" on public.expenses;
drop policy if exists "expenses delete" on public.expenses;
create policy "expenses read"  on public.expenses for select to authenticated
  using (public.app_role() in ('admin','viewer')
         or (public.app_role() = 'mandor' and created_by = auth.uid()));
create policy "expenses insert" on public.expenses for insert to authenticated
  with check (public.app_role() = 'admin'
              or (public.app_role() = 'mandor' and created_by = auth.uid()));
create policy "expenses update" on public.expenses for update to authenticated
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');
create policy "expenses delete" on public.expenses for delete to authenticated
  using (public.app_role() = 'admin');

-- Izin dasar untuk pengguna yang login. Project Supabase baru bisa dibuat
-- tanpa izin otomatis untuk tabel baru; baris ini memastikannya. Siapa boleh
-- melihat/mengubah baris yang mana tetap diatur Row Level Security di atas.
-- Pengguna yang belum login (anon) tidak diberi izin apa pun.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.app_role() to authenticated;
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------
-- 7. Storage foto (bucket privat; foto hanya bisa dilihat user yang login)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('project-photos', 'project-photos', false)
on conflict (id) do nothing;

drop policy if exists "project photos read"   on storage.objects;
drop policy if exists "project photos upload" on storage.objects;
drop policy if exists "project photos delete" on storage.objects;
create policy "project photos read" on storage.objects for select to authenticated
  using (bucket_id = 'project-photos' and public.app_role() is not null);
create policy "project photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'project-photos' and public.app_role() in ('admin','mandor'));
create policy "project photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'project-photos' and public.app_role() = 'admin');

-- Foto struk pembelian: bucket terpisah, hanya admin & keluarga yang bisa melihat.
-- Mandor boleh mengunggah struk saat mencatat pembelian, tetapi tidak membukanya lagi.
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

drop policy if exists "receipts read"   on storage.objects;
drop policy if exists "receipts upload" on storage.objects;
drop policy if exists "receipts delete" on storage.objects;
create policy "receipts read" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.app_role() in ('admin','viewer'));
create policy "receipts upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.app_role() in ('admin','mandor'));
create policy "receipts delete" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and public.app_role() = 'admin');

-- ---------------------------------------------------------------------
-- 8. Tambahan dashboard kendali penuh (sama dengan supabase/tambahan-dashboard.sql)
-- ---------------------------------------------------------------------
-- 8a. Foto boleh berasal dari laptop (diunggah lewat dashboard)
alter table public.project_photos drop constraint if exists project_photos_source_check;
alter table public.project_photos add constraint project_photos_source_check
  check (source in ('kamera','galeri','laptop'));

-- 8b. Admin boleh mengubah laporan dan data foto (STA, tahap, keterangan, waktu)
drop policy if exists "photos update" on public.project_photos;
create policy "photos update" on public.project_photos for update to authenticated
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');
drop policy if exists "reports update" on public.daily_reports;
create policy "reports update" on public.daily_reports for update to authenticated
  using (public.app_role() = 'admin') with check (public.app_role() = 'admin');

-- 8c. Progres proyek = progres laporan harian TERBARU (menurut tanggal laporan).
--     Dihitung ulang saat laporan ditambah, diubah, atau dihapus.
create or replace function public.apply_report_progress() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  pid uuid := coalesce(new.project_id, old.project_id);
  latest int;
begin
  select r.progress into latest from public.daily_reports r
   where r.project_id = pid and r.kind = 'harian' and r.progress is not null
   order by r.report_date desc, r.created_at desc limit 1;
  if latest is not null then
    update public.projects set progress = latest where id = pid and progress is distinct from latest;
  end if;
  return null;
end $$;

drop trigger if exists daily_reports_progress on public.daily_reports;
create trigger daily_reports_progress after insert or update or delete on public.daily_reports
  for each row execute function public.apply_report_progress();

-- 8d. Riwayat perubahan tahap proyek (untuk linimasa dan laporan)
create table if not exists public.project_events (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  kind        text not null default 'tahap',
  from_status text,
  to_status   text,
  at          timestamptz not null default now(),
  by          uuid references auth.users(id) default auth.uid()
);
create index if not exists project_events_project_idx on public.project_events(project_id);

create or replace function public.log_project_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    insert into public.project_events (project_id, kind, from_status, to_status, by)
    values (new.id, 'tahap', old.status, new.status, auth.uid());
  end if;
  return new;
end $$;

drop trigger if exists projects_stage_log on public.projects;
create trigger projects_stage_log after update on public.projects
  for each row execute function public.log_project_stage();

alter table public.project_events enable row level security;
drop policy if exists "events read" on public.project_events;
create policy "events read" on public.project_events for select to authenticated
  using (public.app_role() is not null);
grant select on public.project_events to authenticated;
revoke all on public.project_events from anon;

-- 9. Akun mandor bersama: nama pemegang HP ikut tercatat (sama dengan supabase/mandor-bersama.sql)
alter table public.daily_reports  add column if not exists reporter_name text;
alter table public.project_photos add column if not exists reporter_name text;
alter table public.expenses       add column if not exists reporter_name text;
