-- =====================================================================
-- Titik peta untuk proyek Aspal ABT 2026 (dari link Google Maps).
-- Jalankan SETELAH data-aspal-abt-2026.sql, di Supabase → SQL Editor → Run.
-- Aman dijalankan ulang.
--
-- Hanya titik yang pasti cocok yang diisi. Titik yang belum jelas
-- milik proyek mana tidak dimasukkan (lihat daftar di bawah file).
-- =====================================================================

with t (name, lat, lng) as (values
  -- Merdikorejo
  ('Aspal Bangunrejo, Merdikorejo',      -7.6356047::float8, 110.3401452::float8),
  ('Aspal Donojayan, Merdikorejo',       -7.6294733, 110.3456521),
  -- Banyurejo
  ('Aspal Kemusuh, Banyurejo',           -7.6996779, 110.2900620),
  ('Aspal Barongan, Banyurejo',          -7.7026734, 110.2867055),
  ('Aspal Jambean, Banyurejo',           -7.7003694, 110.2783109),
  -- Mororejo
  ('Aspal Rebobong Lor, Mororejo',       -7.6740637, 110.3088568),
  ('Aspal Rebobong Kidul, Mororejo',     -7.6772833, 110.3072610),
  ('Saluran Jetis, Mororejo',            -7.6738036, 110.3125595),
  -- Nogotirto
  ('Aspal Sawahan, Nogotirto',           -7.7649334, 110.3309673),
  ('Aspal Mlangi, Nogotirto',            -7.7619130, 110.3329333),
  -- Sinduharjo
  ('Aspal Taraman, Sinduharjo',          -7.7178901, 110.4158451),
  ('Aspal Ngemplak Sakran, Sinduharjo',  -7.7137765, 110.4129895),
  ('Aspal Pedak, Sinduharjo',            -7.7146756, 110.4114716),
  ('Aspal Gadingan, Sinduharjo',         -7.7170293, 110.4071515),
  ('Aspal Gentan, Sinduharjo',           -7.7195878, 110.4064940),
  ('Aspal Dukuh, Sinduharjo',            -7.7212846, 110.4095643),
  ('Aspal Palgading, Sinduharjo',        -7.7244620, 110.4120015),
  ('Aspal Nglaban, Sinduharjo',          -7.7249873, 110.4068221),
  ('Aspal Tambakan, Sinduharjo',         -7.7310619, 110.3984042),
  ('Aspal Ngabean Wetan, Sinduharjo',    -7.7437643, 110.3949982),
  ('Aspal Ngabean Kulon, Sinduharjo',    -7.7416775, 110.3923802),
  ('Aspal Banteng, Sinduharjo',          -7.7379531, 110.3877786),
  ('Aspal Dayu, Sinduharjo',             -7.7314382, 110.3937820),
  ('Aspal Ngentak, Sinduharjo',          -7.7229366, 110.3858464),
  ('Aspal Lojajar, Sinduharjo',          -7.7200966, 110.3877524)
)
update public.projects p
set lat = t.lat, lng = t.lng, gps_accuracy = null
from t
where p.name = t.name;

-- Banteng punya dua link (dua ruas, ±60 m). Titik kedua disimpan di catatan.
update public.projects
set notes = notes || E'\nTitik peta ruas kedua: -7.7376269, 110.3882628'
where name = 'Aspal Banteng, Sinduharjo'
  and notes not like '%ruas kedua%';

-- Cek hasil: 25 proyek harus sudah punya titik.
select name, lat, lng
from public.projects
where notes like 'ABT 2026%'
order by (lat is null), name;

-- ---------------------------------------------------------------------
-- BELUM DIISI (titik ada tapi belum jelas milik proyek mana):
--   -7.6187383, 110.3662189  → Blumbang, Wonokerto, Turi (tidak ada di daftar)
--   -7.696947,  110.3124665  → Caturharjo  ┐ 4 titik untuk 5 proyek
--   -7.6955549, 110.3179791  → Caturharjo  │ (Bejen, Dalangan, Ngemplak,
--   -7.6879483, 110.3203632  → Caturharjo  │  Sidorejo RT 1, Sidorejo RT 05)
--   -7.6992216, 110.3325073  → Caturharjo  ┘
--   -7.7658867, 110.3402392  → Trihanggo, dekat Jalan Jambon (Kramatan?
--                               Ngemplak Ponowaren? Jambon?)
-- ---------------------------------------------------------------------
