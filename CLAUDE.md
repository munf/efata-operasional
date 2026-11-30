# Panduan agen: Efata Ops

File ini dibaca otomatis oleh Claude Code di awal setiap sesi. Isinya semua yang perlu diketahui agen
untuk mengurus sistem ini dari nol. Ditulis 30 Nov 2026 saat sistem diserahkan ke pemilik baru.

**Sesi pertama pemilik baru:** bila serah terima belum selesai, buka [docs/SERAH-TERIMA.md](docs/SERAH-TERIMA.md)
dan pandu pemilik langkah demi langkah. Centang langkah yang sudah selesai di file itu.
Pemilik baru memakai **Supabase, Vercel, dan kunci APK miliknya sendiri** (dibuat baru); data lama disalin
pada hari pindah. Alamat dan ref Supabase di bawah adalah milik sistem lama sampai langkah 3.6 serah terima selesai.
Setelah itu, perbarui tabel di bawah dan hapus catatan ini.

---

## 1. Sistem ini apa

Aplikasi operasional untuk **Efata Group**, kontraktor aspal dan infrastruktur di Sleman, Yogyakarta.
Ada dua badan usaha: **CV Efata Jaya Truss** dan **PT Reswara Jaya Semesta**.
Aplikasi menggantikan kebiasaan lama mengirim koordinat dan foto lewat WhatsApp.
Isinya: survei lokasi, foto berstempel per titik STA, laporan harian, komplain, material, pembelian dengan struk, dan keuangan proyek.

Hanya dipakai tim internal (tidak disebar ke publik). Sinyal di lapangan sering lemah, jadi **semua bagian harus tetap jalan tanpa sinyal**.

| Bagian | Folder | Dipakai oleh | Alamat / hasil |
|---|---|---|---|
| Aplikasi Android native (Flutter) | `mobile/` | Mandor di lapangan (utama) | APK di GitHub Releases `apk-<nomor>` |
| Aplikasi HP versi web (PWA) | `app/` | Cadangan / admin di HP | https://efata-operasional.vercel.app |
| Dashboard laptop | `dashboard/` | Admin: pusat kendali + laporan cetak | https://efata-operasional.vercel.app/dashboard/ |
| Database, login, penyimpanan foto | `supabase/` (SQL) | Semua | Supabase project (lama: `qcsvgzhdqyclmajynszo`, Singapura) |
| Build APK otomatis | `.github/workflows/android.yml` | GitHub Actions | Rilis di halaman Releases |

Bahasa: **pemilik dan semua teks aplikasi memakai bahasa Indonesia.** Jawab pemilik dalam bahasa Indonesia.

## 2. Aturan kerja (wajib)

1. **Diskusikan dulu sebelum membangun hal besar.** Fitur baru, alur baru, atau perubahan tampilan besar: usulkan
   daftar fitur, peran yang terlibat, dan gambaran tampilannya, lalu tunggu persetujuan. Perbaikan kecil boleh langsung.
2. **Push hanya dengan izin pemilik.** Push ke `main` langsung tayang (Vercel) dan membuat APK baru.
3. **Kunci rahasia tidak boleh masuk kode, git, atau chat.** Yang boleh di kode hanya Project URL dan
   kunci publik Supabase (`sb_publishable_…`). Dilarang: `service_role` / `sb_secret_…`, kata sandi database,
   kata sandi akun, file keystore (`*.keystore`, `*.jks`), `signing-key-info.txt`. `.gitignore` sudah menolak file keystore.
   `app/js/store.js` sengaja menolak berjalan bila kunci rahasia terpasang.
4. **Mandor tidak boleh melihat uang**: nilai kontrak, pembayaran klien, dan pembelian orang lain. Ini dikunci di
   database (RLS), bukan hanya disembunyikan di layar. Setiap tabel atau kolom baru yang berisi uang harus ikut dikunci.
5. **Offline dulu.** Simpanan baru masuk antrean (outbox) lalu dikirim saat ada sinyal. Mengubah dan menghapus
   boleh butuh internet. Jangan membuat layar yang macet menunggu jaringan; data dari cache harus tampil seketika.
6. **Aturan bisnis disalin di tiga tempat dan harus tetap sama** (lihat bagian 6).
7. **Setiap mengubah file di `app/` atau `dashboard/`, naikkan `VERSION` di `app/sw.js`** (sekarang `efata-ops-v20`).
   Tanpa itu HP dan laptop tetap memakai versi lama dari cache.
8. **Perubahan database** ditulis sebagai file SQL baru di `supabase/` yang aman dijalankan ulang
   (`if not exists`, `create or replace`), lalu `supabase/schema.sql` ikut diperbarui supaya pemasangan baru langsung lengkap.
   Jalankan lewat konektor Supabase bila terpasang, atau minta pemilik menempelnya di Supabase → SQL Editor → Run.
9. Jangan membuat akun atau memasukkan kata sandi atas nama pemilik. Pemilik yang mengetik kata sandi dan secret.

## 3. Aturan tampilan

Disepakati dengan pemilik lama. Pertahankan kecuali pemilik baru meminta lain.

- **Fungsi di atas gaya. Harus terbaca di bawah sinar matahari.** Palet "lapangan" kontras tinggi:
  - Teks: utama `#0B1220`, kedua `#2F3B4C`.
  - Garis: input `#4B5563` tebal 2px, kartu `#7D8B9E`.
  - Tombol utama dan progres `#0A47A8`, kepala gelap `#0F1B2D`.
  - Status: baik `#157347`, perhatian `#9A5B00`, bermasalah `#C81E1E`.
  - Oranye Efata hanya di logo dan cap foto.
  - Tema Terang bawaan. Gelap dan Ikuti HP tersedia (kunci `efata_theme`).
- **Status selalu bentuk + kata**, tidak pernah warna saja: ● Lancar · ■ Perhatian · ▲ Bermasalah.
- Huruf Plus Jakarta Sans, ukuran 40/24/18/16/14, tebal 400/600/800. Kartu radius 24, tombol radius 16, tombol utama tinggi 56.
- Teks layar pendek. Beranda tanpa kalimat penjelasan: cukup nama + label singkat
  (mis. "Komplain", "Lewat 2 hari"). Hindari kata ganti seperti "Anda" di layar.
- Aplikasi HP (web maupun native) **khusus tampilan HP**, satu kolom, 4 tab bawah: **Beranda · Proyek · Catat · Akun**.
  Tampilan lebar hanya di dashboard laptop.

## 4. Peran dan akun

| Peran | Bisa |
|---|---|
| **Admin** | Semuanya: proyek, tahap, nilai kontrak, pembayaran, pembelian, laporan, foto, material, tim; ubah dan hapus |
| **Mandor** | Lihat proyek; catat laporan harian, komplain, foto, pembelian dengan struk; ubah status material. Hanya melihat pembelian yang dicatatnya sendiri. Tanpa angka uang |

- Peran **Keluarga (viewer) sudah dihapus** (30 Nov 2026). Akun baru otomatis Mandor; akun pertama di database baru otomatis Admin.
  Sisa kode `viewer` di beberapa tempat tidak dipakai lagi.
- **Akun mandor bersama:** APK masuk otomatis memakai satu akun mandor. Email dan kata sandinya ditanam saat build dari
  GitHub secret `MANDOR_EMAIL` / `MANDOR_PASSWORD` (`--dart-define`, dibaca di `mobile/lib/config.dart`).
  Saat pertama dibuka, aplikasi menanyakan nama pemegang HP sekali. Nama itu disimpan di HP dan dicatat
  di kolom `reporter_name` (tabel `daily_reports`, `project_photos`, `expenses`). Web dan dashboard menampilkan nama itu lewat `byName()`.
- Admin masuk di APK lewat tombol **Masuk sebagai admin**. Di menu Akun, admin punya pilihan **Lihat sebagai Mandor**
  untuk memeriksa tampilan mandor.
- Akun baru dibuat di Supabase → Authentication → Users → Add user (pendaftaran sendiri dimatikan), lalu peran diatur di menu **Tim**.
- Akun mandor bersama berbeda per project Supabase. Saat pindah ke Supabase baru, buat akun mandor baru di sana dan isi
  secret `MANDOR_EMAIL` / `MANDOR_PASSWORD` dengan akun itu.
- Bila kata sandi akun mandor bersama diganti, APK yang sudah terpasang tidak bisa masuk otomatis lagi.
  Perbarui secret `MANDOR_PASSWORD`, build ulang, lalu pasang APK baru di semua HP.

## 5. Peta kode

### Web: `app/` (aplikasi HP) dan `dashboard/` (laptop)

JavaScript biasa tanpa build, tanpa npm. Library dimuat dari CDN (supabase-js 2.45.4, Leaflet).

- `app/js/config.js`: Supabase URL + kunci publik + daftar perusahaan. **Dipakai juga oleh dashboard.**
  Alamat Supabase juga ada di `mobile/lib/config.dart` (`supabaseUrl`, `supabaseKey`). **Bila Supabase diganti, ubah keduanya.**
  Bila URL/kunci kosong, aplikasi jalan dalam **mode demo** (data contoh di browser).
- `app/js/store.js`: lapisan data bersama (`window.Data`). Remote berisi Supabase atau Demo, cache IndexedDB
  `efata-operasional`, dan outbox yang dikirim tiap 30 detik saat online.
- `app/js/app.js` (±2.500 baris): seluruh aplikasi HP, router berbasis hash.
- `dashboard/js/dashboard.js` (±2.900 baris): menu Ringkasan, Proyek, Keuangan, Lapangan, dan Tim.
  - Halaman proyek `#/proyek/<id>/<tab>`.
  - Laporan cetak `#/cetak/<id>` dan `#/cetak/keuangan?dari=&sampai=`.
- `app/sw.js`: service worker. Cache aplikasi mengikuti `VERSION`; foto di cache `efata-photos` (maks 800, bertahan antar versi).
- Hosting: `vercel.json` menyalin `app/` ke akar situs dan `dashboard/` ke `/dashboard/`. Vercel deploy otomatis dari `main`.

**Mencoba di laptop:** `powershell -ExecutionPolicy Bypass -File serve.ps1`.
- Aplikasi HP di http://localhost:8080, dashboard di http://localhost:8080/dashboard/.
- Folder `.claude/` tidak ikut git. Untuk panel pratinjau, buat `.claude/launch.json` berisi konfigurasi
  `powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 -Port 8080` (port 8080).
- Untuk menguji tanpa menyentuh data asli, kosongkan sementara URL/kunci di `config.js` supaya masuk mode demo,
  dan jangan sampai perubahan itu ikut di-commit.

### Android native: `mobile/` (Flutter 3.32.0, Dart 3.8)

**Flutter tidak terpasang di laptop.** Semua build, `flutter analyze`, dan `flutter test` berjalan di GitHub Actions.
Karena tidak bisa menjalankan aplikasi di laptop, tulis kode dengan hati-hati lalu baca hasil CI.

- Paket `ops`, applicationId **`com.efatagroup.ops`** (jangan diganti). APK hanya bisa menimpa versi terpasang bila ditandatangani dengan keystore yang sama.
  Keystore milik pemilik baru dibuat saat serah terima (alias `efata-ops`) dan disimpan di luar repo;
  isinya masuk lewat secret GitHub.
- Hanya `android/app/build.gradle.kts` dan `android/app/src/main/AndroidManifest.xml` yang disimpan di git.
  Berkas Android lain dibuat ulang oleh `flutter create` di CI. Bila perlu mengubah berkas Android lain, commit berkas itu.
- `lib/config.dart`: Supabase URL + kunci publik, timeout jaringan, daftar perusahaan, jenis pekerjaan, satuan, katalog,
  tahap, label, dan kredensial mandor bersama dari `--dart-define`.
- `lib/logic/format.dart` (format angka, tanggal, STA, koordinat) dan `lib/logic/rules.dart` (aturan bisnis).
  Tipe data baris bernama **`Rec`** (`Map<String,dynamic>`), bukan `Row` karena bentrok dengan widget Flutter.
- `lib/data/`:
  - `local_db.dart`: SQLite, tabel `cache` dan `outbox`, foto antrean disimpan sebagai file.
  - `remote.dart`: panggilan Supabase. Timeout 8 detik untuk data, 90 detik untuk unggahan.
  - `sync.dart`: mengirim isi outbox.
  - `store.dart`: `Store.I` (ChangeNotifier), sumber kebenaran layar. Simpanan baru lewat `_enqueue`; hapus dan ubah tim hanya online.
- `lib/services/`:
  - `background.dart`: WorkManager mengirim antrean saat aplikasi ditutup.
  - `gps.dart` dan `geocode.dart`: alamat dari OpenStreetMap Nominatim, maks 1 permintaan/detik, disimpan di HP.
  - `stamp.dart`: menggambar cap foto.
- `lib/ui/camera.dart`: kamera dalam aplikasi ala Timestamp Camera. Fitur:
  - Selalu kamera belakang, cap tampil langsung, pilihan STA ◀ ▶ dan chip tahap %.
  - Ketuk cap untuk mengubah alamat, nama lokasi, baris keterangan, dan peta kecil (disimpan per proyek).
  - Pilihan Tegak/Mendatar.
  - Satu foto per sesi dengan halaman **Periksa foto** (Ulangi / Simpan).
  - Semua tombol foto memakai kamera ini.
- `lib/ui/screens/`: home, projects, detail, photos, reports, catat, survey, docs (tabel STA), materials, purchase,
  account (termasuk Tim dan Pengiriman data).

### Database: `supabase/`

- `schema.sql`: struktur lengkap untuk pemasangan baru. Isinya:
  - Tabel `profiles`, `projects`, `project_photos`, `daily_reports`, `project_finance`, `payments`, `expenses`, `project_materials`, `project_events`.
  - Trigger: kode proyek otomatis, progres dari laporan harian, riwayat tahap, dan penjaga status material.
  - RLS semua tabel dan bucket storage `project-photos` serta `receipts`.
- Untuk project Supabase baru cukup jalankan `schema.sql` (sudah memuat semua tambahan). Migrasi yang sudah dijalankan di database lama: `tambahan-dashboard.sql`, `tanpa-keluarga.sql`, `mandor-bersama.sql`.
- Data proyek **Aspal ABT 2026** (42 proyek, 26 sudah punya titik peta) sudah dimasukkan dari
  `data-aspal-abt-2026.sql` dan `lokasi-aspal-abt-2026.sql` (catatan proyeknya diawali "ABT 2026"). Jangan jalankan lagi
  di database yang datanya sudah disalin, karena proyeknya akan dobel.
- Pindah database: `ekspor-data.sql` (dijalankan di database lama) menghasilkan skrip impor untuk database baru, dan
  `pindah-foto.ps1` memindahkan file foto dan struk (masuk dengan akun admin, hanya memakai kunci publik). Ekspor-impor
  sudah diuji pada salinan sementara, sedangkan skrip foto belum pernah dijalankan dengan login sungguhan.
- Fungsi `app_role()` dipakai di semua aturan RLS.
- Nilai kontrak ada di tabel terpisah `project_finance` supaya mandor tidak bisa membacanya.
- Foto: file utama + versi kecil `<nama>_t.jpg` (±25 KB) untuk daftar. Foto diperkecil ke maks 1600 px.

## 6. Aturan bisnis yang disalin di tiga tempat

Fungsi berikut ada di **`app/js/app.js`**, **`dashboard/js/dashboard.js`**, dan **`mobile/lib/logic/rules.dart`**
(+ daftar di `mobile/lib/config.dart`). Bila salah satu diubah, ubah ketiganya:

- `kondisi()`: status proyek ● ■ ▲ dan urutan mendesak, termasuk "Material terlambat" dan "Siapkan material".
- Dokumentasi STA: `milestonesOf`, `staPoints`, `isDue`, `docStatus`. Titik STA bawaan tiap 25 m; tahap bawaan 0/25/50/100%.
  Foto dari galeri, tanpa GPS, atau dari laptop ditandai ■ perlu dicek.
- Material: `materialAlert`. Pengingat H-3 dari tanggal dibutuhkan, atau dari tahap (mulai 15% sebelum tahap; terlambat saat progres ≥ tahap).
- `ESTIMATES` / `estimates`: hitung otomatis material per jenis pekerjaan, selalu ditandai "perkiraan", cadangan 5%.
- `CATEGORIES` / `categoryOf`: kelompok pekerjaan dari teks `work_type`:
  Aspal · Cor blok & paving · Talut · Irigasi & drainase · Bangunan · Sewa alat · Lainnya.
- `financeIndex`, `ROLES`, dan `byName`.

Kamus istilah:
- Tahap proyek: Survei → Penawaran → Berjalan → Selesai → Komplain (+ Batal).
- "Anggaran total proyek" sama dengan nilai kontrak klien (`project_finance.contract_value`).
- Sisa tagihan = nilai kontrak − pembayaran diterima. Laba = nilai kontrak − pengeluaran. Arus kas = diterima − pengeluaran.
- Pembelian tanpa proyek ("Umum / kantor") hanya muncul di menu Keuangan dashboard, tidak masuk laba per proyek.

## 7. Rilis

- **Web dan dashboard:** commit ke `main`, naikkan `VERSION` di `app/sw.js`, lalu push dengan izin pemilik.
  Vercel tayang dalam ±1 menit. Cek dengan membuka `https://efata-operasional.vercel.app/sw.js` dan melihat `VERSION` baru.
- **APK:** setiap push yang mengubah `mobile/**` atau workflow di cabang `main`/`native` menjalankan workflow
  *APK Android*. Workflow juga bisa dijalankan manual (Actions → APK Android → Run workflow). Langkahnya:
  1. `flutter create`, lalu `pub get` dan ikon.
  2. `flutter analyze` dan `flutter test`.
  3. Tanda tangan, lalu build.
  4. Rilis `apk-<nomor run>` bernama `Efata-Ops-2.1.<run>-rilis.apk`.
  - Nomor versi: nama `2.1.<run>`, versionCode `100 + run`. Untuk naik ke 2.2, ubah workflow, bukan `pubspec.yaml`.
  - Akhiran `-debug` berarti secret tanda tangan tidak terbaca. APK debug tidak bisa menimpa aplikasi yang sudah terpasang.
  - Secret yang dipakai: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`,
    `MANDOR_EMAIL`, `MANDOR_PASSWORD`.
  - Memasang: unduh APK dari Releases di HP, lalu pasang di atas versi lama (tidak perlu uninstall).
- **Membaca hasil CI:** pakai GitHub CLI (`gh run list`, `gh run view --log-failed`) setelah pemilik memasangnya
  (`winget install GitHub.cli`) dan login sendiri (`gh auth login`). Tanpa `gh`, minta pemilik membuka tab Actions,
  atau pakai Claude in Chrome yang sudah login GitHub.
- Cabang `native` sama persis dengan `main` per 30 Nov 2026. Lanjutkan kerja di `main`, atau di cabang fitur lalu digabung.

## 8. Yang belum selesai / perlu dicek

- APK 2.1.10 belum diuji di HP. Yang perlu dicek:
  - Kamera mode **Mendatar**: arah pratinjau bisa berbeda antarmerek HP.
  - Pengiriman antrean lewat WorkManager saat aplikasi ditutup.
  - Masuk otomatis mandor bersama.
- `README.md` adalah panduan untuk manusia dan sebagian ditulis sebelum aplikasi native ada.
  Bila bertentangan dengan file ini, yang benar file ini.
- Pembuatan akun tim masih lewat dashboard Supabase. Untuk membuatnya dari dashboard Efata perlu Edge Function, dan ini belum dibuat.
- Peta dan alamat memakai OpenStreetMap. Pindah ke Google Maps butuh kunci Google Maps Platform (berbayar sesuai pemakaian).
- Batas paket gratis Supabase: database 500 MB, file 1 GB (±3.000–5.000 foto). Project dijeda bila 7 hari tidak dipakai.
