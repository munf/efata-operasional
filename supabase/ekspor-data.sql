-- =====================================================================
-- EKSPOR DATA untuk pindah ke project Supabase baru.
--
-- Jalankan di project Supabase LAMA (SQL Editor → Run). Hasilnya satu sel
-- berisi skrip impor lengkap. Salin seluruh isi sel itu ke file
-- (mis. impor-data.sql), lalu jalankan di project Supabase BARU yang sudah
-- dipasangi supabase/schema.sql. Skrip impor aman dijalankan ulang
-- (baris yang sudah ada dilewati).
--
-- Isi yang dipindah: proyek, nilai kontrak, foto (datanya saja; file foto
-- dipindah dengan supabase/pindah-foto.ps1), laporan harian/komplain,
-- pembayaran, pembelian, material, riwayat tahap.
-- Akun TIDAK ikut. Kolom "dibuat oleh" dicocokkan lewat email: bila akun
-- dengan email yang sama sudah dibuat di project baru, dipakai akun itu;
-- bila tidak, dikosongkan, dan nama pencatat lama disimpan di reporter_name.
--
-- Hasil skrip berisi data keuangan. Serahkan lewat jalur aman, jangan
-- di-commit ke git.
-- =====================================================================

select
'-- Skrip impor data Efata Ops, dibuat ' || to_char(now() at time zone 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') || ' WIB.
-- Jalankan di project Supabase BARU (yang sudah dipasangi schema.sql).

create temp table if not exists _akun_lama (id uuid primary key, email text, full_name text);
insert into _akun_lama select * from jsonb_to_recordset(' ||
  quote_literal((select coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email, 'full_name', full_name)), '[]'::jsonb) from public.profiles)::text) ||
  '::jsonb) as x(id uuid, email text, full_name text) on conflict do nothing;

create or replace function pg_temp.akun(old uuid) returns uuid language sql stable as $f$
  select p.id from _akun_lama a join public.profiles p on lower(p.email) = lower(a.email) where a.id = old limit 1
$f$;

create or replace function pg_temp.rapikan(j jsonb) returns jsonb language sql stable as $f$
  select j
    || case when j ? ''created_by'' then jsonb_build_object(''created_by'', pg_temp.akun((j->>''created_by'')::uuid)) else ''{}''::jsonb end
    || case when j ? ''arrived_by'' then jsonb_build_object(''arrived_by'', pg_temp.akun((j->>''arrived_by'')::uuid)) else ''{}''::jsonb end
    || case when j ? ''by''         then jsonb_build_object(''by'',         pg_temp.akun((j->>''by'')::uuid))         else ''{}''::jsonb end
    || jsonb_build_object(''reporter_name'', coalesce(nullif(j->>''reporter_name'', ''''),
         (select full_name from _akun_lama where id = (j->>''created_by'')::uuid)))
$f$;
' ||
string_agg(format(
'
-- %1$s (%2$s baris)
insert into public.%1$s
select (jsonb_populate_record(null::public.%1$s, pg_temp.rapikan(j))).*
from jsonb_array_elements(%3$s::jsonb) j
on conflict do nothing;
', t.name, t.n, quote_literal(t.rows::text)), '' order by t.ord) ||
'
-- Nomor kode proyek berikutnya melanjutkan yang terbesar
select setval(''public.project_code_seq'', greatest(
  (select last_value from public.project_code_seq),
  coalesce((select max(substring(code from ''(\d+)$'')::int) from public.projects where code ~ ''^PRJ-\d{4}-\d+$''), 1)));

-- Periksa jumlah baris
select ''projects'' tabel, count(*) from public.projects
union all select ''project_finance'', count(*) from public.project_finance
union all select ''project_photos'', count(*) from public.project_photos
union all select ''daily_reports'', count(*) from public.daily_reports
union all select ''payments'', count(*) from public.payments
union all select ''expenses'', count(*) from public.expenses
union all select ''project_materials'', count(*) from public.project_materials
union all select ''project_events'', count(*) from public.project_events;
' as skrip_impor
from (
  select 1 ord, 'projects' name, (select count(*) from public.projects) n, (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.projects x) rows
  union all select 2, 'project_finance', (select count(*) from public.project_finance), (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.project_finance x)
  union all select 3, 'project_photos', (select count(*) from public.project_photos), (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.project_photos x)
  union all select 4, 'daily_reports', (select count(*) from public.daily_reports), (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from public.daily_reports x)
  union all select 5, 'payments', (select count(*) from public.payments), (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.payments x)
  union all select 6, 'expenses', (select count(*) from public.expenses), (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.expenses x)
  union all select 7, 'project_materials', (select count(*) from public.project_materials), (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.project_materials x)
  union all select 8, 'project_events', (select count(*) from public.project_events), (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.project_events x)
) t;
