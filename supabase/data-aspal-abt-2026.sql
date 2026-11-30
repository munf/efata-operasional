-- =====================================================================
-- Data proyek: Daftar Pekerjaan Aspal ABT 2026 (+ catatan ukuran lapangan)
-- Jalankan SEKALI di Supabase → SQL Editor → New query → Run.
-- Aman dijalankan ulang: proyek dengan nama yang sama tidak dibuat dua kali.
--
-- Semua proyek masuk tahap "Survei" (lokasi sudah diukur), tanpa titik peta
-- (link peta menyusul) dan tanpa nilai kontrak. Perusahaan pelaksana belum
-- diisi. Ubah lewat dashboard → Proyek → buka proyek → Ubah.
-- Setiap catatan diawali "ABT 2026" supaya mudah dicari.
-- =====================================================================

with v (name, work_type, client_name, address, location_name, length_m, width_m, area_m2, sta_enabled, notes) as (values
  -- Margomulyo -------------------------------------------------------
  ('Aspal Kamal Kulon, Margomulyo', 'Pengaspalan hotmix', 'Kalurahan Margomulyo', 'Kamal Kulon, Kalurahan Margomulyo, Sleman', 'Kamal Kulon',
     null::numeric, null::numeric, null::numeric, false,
     E'ABT 2026 · No 1. Jalan lingkungan.\nUkuran belum ada.'),

  -- Banyurejo --------------------------------------------------------
  ('Aspal Barongan, Banyurejo', 'Pengaspalan hotmix', 'Kalurahan Banyurejo', 'Padukuhan Barongan, Kalurahan Banyurejo, Sleman', 'Barongan',
     143, 3, 429, true,
     E'ABT 2026 · No 2. Jalan lingkungan.\nP 143 m, L 3 m.'),
  ('Aspal Gondang, Banyurejo', 'Pengaspalan hotmix', 'Kalurahan Banyurejo', 'Padukuhan Gondang, Kalurahan Banyurejo, Sleman', 'Gondang',
     null, null, null, false,
     E'ABT 2026 · No 3. Jalan lingkungan.\nBaris ini ditandai MERAH di daftar.\nUkuran belum ada.'),
  ('Aspal Jambean, Banyurejo', 'Pengaspalan hotmix', 'Kalurahan Banyurejo', 'Jambean, Kalurahan Banyurejo, Sleman', 'Jambean',
     257, 3, 771, true,
     E'ABT 2026 · No 4. Jalan kalurahan.\nP 257 m, L 3 m.\nDitambah tambalan 8 m.'),
  ('Aspal Kemusuh, Banyurejo', 'Pengaspalan hotmix', 'Kalurahan Banyurejo', 'Kemusuh, Kalurahan Banyurejo, Sleman', 'Kemusuh',
     208.8, null, 745.2, true,
     E'ABT 2026 · No 5. Jalan kalurahan.\nP 180 + 28.8 m, L 3.5 + 4 m.\nLuas dihitung 180 × 3.5 + 28.8 × 4 = 745.2 m² (cek lagi).'),

  -- Sumberejo --------------------------------------------------------
  ('Aspal Tanjung Mlesen, Sumberejo', 'Pengaspalan hotmix', 'Kalurahan Sumberejo', 'Dusun Tanjung RT 4/2, Padukuhan Mlesen, Kalurahan Sumberejo, Sleman', 'Mlesen',
     null, null, null, false,
     E'ABT 2026 · No 6. Jalan lingkungan.\nUkuran belum ada.'),

  -- Caturharjo -------------------------------------------------------
  ('Aspal Bejen, Caturharjo', 'Pengaspalan hotmix', 'Kalurahan Caturharjo', 'Bejen, Kalurahan Caturharjo, Sleman', 'Bejen',
     100, 2.1, 210, true,
     E'ABT 2026 · No 7. Jalan lingkungan.\nP 100 m, L 2.1 m.'),
  ('Aspal Dalangan, Caturharjo', 'Pengaspalan hotmix', 'Kalurahan Caturharjo', 'Dalangan, Kalurahan Caturharjo, Sleman', 'Dalangan',
     122, 2.2, 268.4, true,
     E'ABT 2026 · No 8. Jalan lingkungan.\nP 122 m, L 2.2 m.'),
  ('Aspal Ngemplak, Caturharjo', 'Pengaspalan hotmix', 'Kalurahan Caturharjo', 'Ngemplak, Kalurahan Caturharjo, Sleman', 'Ngemplak',
     100, 3, 300, true,
     E'ABT 2026 · No 9. Jalan lingkungan.\nP 100 m, L 3 m.'),
  ('Aspal Sidorejo RT 1, Caturharjo', 'Pengaspalan hotmix', 'Kalurahan Caturharjo', 'Sidorejo RT 1, Kalurahan Caturharjo, Sleman', 'Sidorejo',
     130, 1.7, 221, true,
     E'ABT 2026 · No 10. Jalan lingkungan.\nP 130 m, L 1.7 m (lebar tidak rata).'),
  ('Aspal Sidorejo RT 05, Caturharjo', 'Pengaspalan hotmix', 'Kalurahan Caturharjo', 'Sidorejo RT 05, Kalurahan Caturharjo, Sleman', 'Sidorejo',
     140, 2.5, 353.9, true,
     E'ABT 2026 · No 11. Jalan lingkungan.\nP 140 m, L 2.5 m; sepanjang 13 m lebarnya 2.8 m.\nLuas dihitung 127 × 2.5 + 13 × 2.8 = 353.9 m² (cek lagi).'),

  -- Mororejo ---------------------------------------------------------
  ('Aspal Rebobong Lor, Mororejo', 'Pengaspalan hotmix', 'Kalurahan Mororejo', 'Rebobong Lor, Kalurahan Mororejo, Sleman', 'Rebobong Lor',
     113, 2.8, 316.4, true,
     E'ABT 2026 · No 12. Jalan lingkungan.\nP 90 + sisa 23 m, L 2.8 m.\nPanjang dihitung total 113 m (cek lagi).'),
  ('Aspal Rebobong Kidul, Mororejo', 'Pengaspalan hotmix', 'Kalurahan Mororejo', 'Rebobong Kidul, Kalurahan Mororejo, Sleman', 'Rebobong Kidul',
     184, 4, 736, true,
     E'ABT 2026 · No 13. Jalan lingkungan.\nP 135 + 49 m, L 4 m.\nPanjang dihitung total 184 m (cek lagi).'),
  ('Aspal Karanggawang, Mororejo', 'Pengaspalan hotmix', 'Kalurahan Mororejo', 'Karanggawang, Kalurahan Mororejo, Sleman', 'Karanggawang',
     null, null, null, false,
     E'ABT 2026 · No 14. Jalan lingkungan.\nBaris ini ditandai KUNING di daftar.\nUkuran belum ada.'),
  ('Saluran Jetis, Mororejo', 'Drainase', 'Kalurahan Mororejo', 'Jetis, Kalurahan Mororejo, Sleman', 'Jetis',
     null, null, null, false,
     E'ABT 2026 · Di luar daftar aspal.\nPasangan dengan lantai.\nLebar 45 cm, tinggi/kedalaman 70 cm.\nPanjang belum pasti.'),

  -- Pondokrejo -------------------------------------------------------
  ('Aspal Glagahombo, Pondokrejo', 'Pengaspalan hotmix', 'Kalurahan Pondokrejo', 'RT 02-03 Padukuhan Glagahombo, Kalurahan Pondokrejo, Sleman', 'Glagahombo',
     null, null, null, false,
     E'ABT 2026 · No 15. Jalan lingkungan.\nUkuran belum ada.'),

  -- Merdikorejo ------------------------------------------------------
  ('Aspal Bangunrejo, Merdikorejo', 'Pengaspalan hotmix', 'Kalurahan Merdikorejo', 'Bangunrejo RT 003/27, Kalurahan Merdikorejo, Sleman', 'Bangunrejo',
     120, 3.6, 432, true,
     E'ABT 2026 · No 16. Jalan lingkungan.\nP 120 m, L 3.6 m.'),
  ('Aspal Donojayan, Merdikorejo', 'Pengaspalan hotmix', 'Kalurahan Merdikorejo', 'Donojayan RT 001/025, Kalurahan Merdikorejo, Sleman', 'Donojayan',
     202, 3, 606, true,
     E'ABT 2026 · No 17. Jalan lingkungan.\nP 200 m, L 3 m.\nPanjang ditambah 2 m supaya volume tidak kurang (total 202 m).'),

  -- Donokerto --------------------------------------------------------
  ('Aspal Kenaruhan RT 04, Donokerto', 'Pengaspalan hotmix', 'Kalurahan Donokerto', 'RT 04 Kenaruhan, Kalurahan Donokerto, Sleman', 'Kenaruhan',
     null, null, null, false,
     E'ABT 2026 · No 18. Jalan lingkungan.\nUkuran belum ada.'),
  ('Aspal Ngemplak RT 04, Donokerto', 'Pengaspalan hotmix', 'Kalurahan Donokerto', 'RT 04 Ngemplak, Kalurahan Donokerto, Sleman', 'Ngemplak',
     null, null, null, false,
     E'ABT 2026 · No 19. Jalan lingkungan.\nUkuran belum ada.'),
  ('Aspal Jomboran RT 02, Donokerto', 'Pengaspalan hotmix', 'Kalurahan Donokerto', 'RT 02 Jomboran, Kalurahan Donokerto, Sleman', 'Jomboran',
     null, null, null, false,
     E'ABT 2026 · No 19. Jalan lingkungan.\nUkuran belum ada.'),

  -- Sinduharjo (No 20) -----------------------------------------------
  ('Aspal Taraman, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Taraman, Kalurahan Sinduharjo, Sleman', 'Taraman',
     48, 2.8, 134.4, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 48 m, L 2.8 m.\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Banteng, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Banteng, Kalurahan Sinduharjo, Sleman', 'Banteng',
     39.5, null, 147.5, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 18.5 + 21 m, L 4 + 3.5 m.\nLuas dihitung 18.5 × 4 + 21 × 3.5 = 147.5 m² (cek lagi).\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Dayu, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Dayu, Kalurahan Sinduharjo, Sleman', 'Dayu',
     44, 3.3, 145.2, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 44 m, L 3.3 m.\nRencana swadaya tambahan 50 m.\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Dukuh, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Dukuh, Kalurahan Sinduharjo, Sleman', 'Dukuh',
     52, 2.8, 145.6, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 52 m, L 2.8 m.\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Gadingan, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Gadingan, Kalurahan Sinduharjo, Sleman', 'Gadingan',
     45, 3.3, 148.5, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 45 m + 15 m swadaya, L 3.3 + 3.4 m.\nUkuran di sini hanya bagian 45 m × 3.3 m (cek lagi).\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Gentan, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Gentan, Kalurahan Sinduharjo, Sleman', 'Gentan',
     41, 3, 123, true,
     E'ABT 2026 · No 20. Jalan lingkungan (tanpa R).\nP 41 m, L 3 m; R = 24 m².\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Lojajar, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Lojajar, Kalurahan Sinduharjo, Sleman', 'Lojajar',
     73, 2, 146, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 73 m, L 2 m.\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Ngabean Kulon, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Ngabean Kulon, Kalurahan Sinduharjo, Sleman', 'Ngabean Kulon',
     49, 3, 147, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 49 m, L 3 m.\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Ngabean Wetan, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Ngabean Wetan, Kalurahan Sinduharjo, Sleman', 'Ngabean Wetan',
     59, 2.5, 147.5, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 59 m, L 2.5 m.\nRencana swadaya 10 m.\nTambahan 10 cm untuk polisi tidur.\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Ngemplak Sakran, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Ngemplak Sakran, Kalurahan Sinduharjo, Sleman', 'Ngemplak Sakran',
     58, 2.5, 145, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 58 m, L 2.5 m.\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Ngentak, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Ngentak, Kalurahan Sinduharjo, Sleman', 'Ngentak',
     47, 3, 141, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 47 m, L 3 m.\nAda R sedikit.\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Nglaban, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Nglaban, Kalurahan Sinduharjo, Sleman', 'Nglaban',
     48, 3, 144, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 48 m (bisa kurang karena dikurangi R), L 3 m.\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Palgading, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Palgading, Kalurahan Sinduharjo, Sleman', 'Palgading',
     58, 2.5, 145, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 58 m, L 2.5 m.\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Pedak, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Pedak, Kalurahan Sinduharjo, Sleman', 'Pedak',
     50, 3, 150, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 42 + 8 = 50 m, L 3 m.\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),
  ('Aspal Tambakan, Sinduharjo', 'Pengaspalan hotmix', 'Kalurahan Sinduharjo', 'Tambakan, Kalurahan Sinduharjo, Sleman', 'Tambakan',
     49, 3, 147, true,
     E'ABT 2026 · No 20. Jalan lingkungan.\nP 49 m, L 3 m.\nRencana swadaya 22 m.\nAnggaran Sinduharjo: 24.400 (400 untuk prasasti dan papan nama).'),

  -- Nogotirto (di luar daftar ABT) ----------------------------------
  ('Paving Kramatan, Nogotirto', 'Paving jalan', 'Kalurahan Nogotirto', 'Kramatan RT 10 RW 13, Kalurahan Nogotirto, Sleman', 'Kramatan',
     158, null, 305, false,
     E'ABT 2026 · Di luar daftar aspal.\n305 m² yang bisa dipaving, panjang total 158 m.'),
  ('Aspal Ngemplak Ponowaren, Nogotirto', 'Pengaspalan hotmix', 'Kalurahan Nogotirto', 'Ngemplak Ponowaren, Kalurahan Nogotirto, Sleman', 'Ngemplak Ponowaren',
     71, 4, 284, true,
     E'ABT 2026 · Di luar daftar aspal.\nHRS. P 71 m, L 4 m.'),
  ('Aspal Sawahan, Nogotirto', 'Pengaspalan hotmix', 'Kalurahan Nogotirto', 'Sawahan, Kalurahan Nogotirto, Sleman', 'Sawahan',
     180, 3.2, 576, true,
     E'ABT 2026 · Di luar daftar aspal.\nHRS. P 180 m, L 3.2 m.\nPermintaan tambah 41 m.'),
  ('Aspal Mlangi, Nogotirto', 'Pengaspalan hotmix', 'Kalurahan Nogotirto', 'Mlangi, Kalurahan Nogotirto, Sleman', 'Mlangi',
     118, 3, 354, true,
     E'ABT 2026 · Di luar daftar aspal.\nSandsheet. P 118 m, L 3 m.'),

  -- Kalurahan belum diketahui ---------------------------------------
  ('Talut Karanganyar', 'Talud', null, 'Karanganyar, Sleman', 'Karanganyar',
     29, null, null, true,
     E'ABT 2026 · Di luar daftar aspal. Kalurahan belum diisi.\nDigabung jadi satu dengan pekerjaan aspal.\nPanjang talut 25 m + 2 + 2 m untuk sisi jembatan (total 29 m).\nLebar 2 m dari sisi utara.\nTinggi ditambah 50 cm sepanjang 13 m.\nSisi selatan cor tebal 30 cm, panjang 30 m.\nR di sisi dekat jalan raya 1,8 × 5 m : 2.'),
  ('Drainase Ndomban', 'Drainase', null, 'Ndomban, Sleman', 'Ndomban',
     null, null, null, false,
     E'ABT 2026 · Di luar daftar aspal. Kalurahan belum diisi.\nLebar saluran 40 cm, tinggi 40 cm, lebar tutup 40 cm.\nTebal dinding 10 cm + 10 cm.\nSatu gril besi di ujung utara (titik akhir), ukuran 2 m × 20 cm.\nPanjang belum ada.\nCatatan WA juga menyebut "jambon": cek apakah ukuran ini juga untuk Jambon.')
)
insert into public.projects
  (name, work_type, client_name, address, location_name, length_m, width_m, area_m2, sta_enabled, notes, status)
select v.name, v.work_type, v.client_name, v.address, v.location_name, v.length_m, v.width_m, v.area_m2, v.sta_enabled, v.notes, 'survei'
from v
where not exists (select 1 from public.projects p where p.name = v.name);

-- Cek hasil: harus 42 baris.
select code, name, length_m, width_m, area_m2
from public.projects
where notes like 'ABT 2026%'
order by code;

-- Untuk MENGHAPUS semua data uji ini nanti (jangan dijalankan sekarang):
-- delete from public.projects where notes like 'ABT 2026%';
