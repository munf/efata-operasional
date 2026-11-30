-- =====================================================================
-- Peran "Keluarga" (viewer) tidak dipakai lagi: aplikasi hanya untuk tim internal.
--  - Akun baru otomatis berperan MANDOR (akun pertama tetap Admin).
--  - Akun yang masih berperan Keluarga diubah menjadi Mandor.
-- Jalankan sekali di Supabase → SQL Editor → Run. Aman dijalankan ulang.
-- =====================================================================

alter table public.profiles alter column role set default 'mandor';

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

update public.profiles set role = 'mandor' where role = 'viewer';

-- Cek: tidak boleh ada lagi yang berperan viewer
select email, full_name, role from public.profiles order by role, email;
