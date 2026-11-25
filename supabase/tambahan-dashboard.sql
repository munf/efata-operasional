-- =====================================================================
-- Tambahan untuk dashboard kendali penuh (25 Nov 2026)
-- Jalankan SEKALI di Supabase: SQL Editor → tempel seluruh isi file ini → Run.
-- Aman dijalankan ulang. Isinya juga sudah ada di schema.sql (bagian 8)
-- untuk pemasangan baru.
-- =====================================================================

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
