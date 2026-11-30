# Serah terima Efata Ops ke pemilik baru

Pemilik baru menjalankan sistem di **akunnya sendiri**: repo GitHub dipindah ke pemilik baru,
sedangkan Supabase, Vercel, dan kunci tanda tangan APK dibuat baru. Data dan foto lama disalin ke Supabase baru
pada **hari pindah**.

Istilah:
- **Pemilik lama**: yang menyerahkan sistem.
- **Pemilik baru**: partner yang menerima.
- Langkah bertanda 👤 dikerjakan manusia (klik di situs, mengetik kata sandi). Agen AI memandu dan memeriksa hasilnya.
- Centang `[x]` setiap langkah yang selesai.

Selama tahap 1 dan 2, sistem lama tetap dipakai tim seperti biasa.

---

## Akibat kunci APK baru (baca dulu)

APK dengan kunci tanda tangan baru **tidak bisa menimpa** aplikasi Efata Ops yang sudah terpasang.
Pada hari pindah, setiap HP harus:
1. mengirim semua data yang tertunda;
2. **uninstall** aplikasi lama;
3. memasang APK baru.

Data yang belum terkirim akan hilang saat uninstall. Karena itu langkah 3.1 wajib dikerjakan dulu.

---

## Tahap 1. Pindah repo GitHub

- [ ] 👤 Pemilik baru membuat akun GitHub bila belum punya, lalu memberi tahu nama penggunanya.
- [ ] 👤 Pemilik lama membuka `github.com/munf/efata-operasional` → **Settings → General → Danger Zone →
  Transfer ownership**, mengisi nama pengguna pemilik baru, lalu mengonfirmasi. Pemilik baru menerima lewat email atau notifikasi.
- [ ] Di laptop pemilik baru: clone repo, buka foldernya dengan Claude Code (agen membaca `CLAUDE.md` otomatis),
  lalu atur identitas git pemilik baru di repo ini (`git config user.name` dan `user.email`).

Setelah repo pindah, situs lama di Vercel pemilik lama tetap tayang (versi terakhir) sampai hari pindah.

## Tahap 2. Siapkan akun baru (sistem lama masih jalan)

### 2.1 Supabase baru

- [ ] 👤 Daftar di https://supabase.com → **New project**. Pilih region **Southeast Asia (Singapore)**, lalu simpan kata sandi database di tempat aman.
- [ ] 👤 **SQL Editor → New query**: tempel seluruh isi `supabase/schema.sql` → **Run**.
  File ini sudah memuat semua tambahan (dashboard, tanpa Keluarga, `reporter_name`).
  **Jangan** jalankan `data-aspal-abt-2026.sql` / `lokasi-aspal-abt-2026.sql`, karena proyek itu ikut tersalin di tahap 3.
- [ ] 👤 **Authentication → Sign In / Providers**: matikan **Allow new users to sign up**.
- [ ] 👤 **Authentication → Users → Add user → Create new user**, centang *Auto Confirm User*:
  1. **Akun admin pemilik baru dulu.** Akun pertama otomatis menjadi Admin.
  2. **Akun mandor bersama** (mis. `mandor@<domain>`), dengan kata sandi buatan pemilik baru.
  3. Akun lain yang dibutuhkan. Bila emailnya sama dengan akun di sistem lama, catatan lama orang itu otomatis tersambung ke akunnya.
- [ ] Catat **Project URL** dan **Publishable key** (Project Settings → API Keys). Keduanya publik dan boleh masuk kode.
  **Jangan** memakai Secret key / service_role.
- [ ] Opsional: pasang **konektor Supabase** di Claude untuk akun pemilik baru, supaya agen bisa menjalankan SQL.

### 2.2 Kunci tanda tangan APK baru

Dibuat di laptop pemilik baru. Kata sandinya diketik sendiri oleh pemilik baru, jangan diberikan ke agen.

- [ ] Pasang Java (sekali saja): `winget install EclipseAdoptium.Temurin.17.JDK`, lalu buka PowerShell baru.
- [ ] 👤 Buat keystore **di luar folder repo**, mis. di folder Dokumen:
  ```powershell
  cd $HOME\Documents
  keytool -genkeypair -v -keystore efata-ops.keystore -alias efata-ops -keyalg RSA -keysize 2048 -validity 10000
  ```
  Isi kata sandi (minimal 6 karakter, catat!) dan nama/organisasi bila ditanya.
- [ ] 👤 **Simpan file `efata-ops.keystore` dan kata sandinya di dua tempat aman**, mis. password manager dan flashdisk.
  Bila hilang, semua HP harus uninstall lagi saat pembaruan berikutnya.
- [ ] 👤 Di GitHub repo → **Settings → Secrets and variables → Actions**, isi atau timpa 6 secret:

  | Secret | Isi |
  |---|---|
  | `ANDROID_KEYSTORE_BASE64` | Jalankan `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Documents\efata-ops.keystore")) \| Set-Clipboard`, lalu tempel |
  | `ANDROID_KEYSTORE_PASSWORD` | Kata sandi keystore |
  | `ANDROID_KEY_ALIAS` | `efata-ops` |
  | `ANDROID_KEY_PASSWORD` | Kata sandi yang sama |
  | `MANDOR_EMAIL` | Email akun mandor bersama di Supabase **baru** |
  | `MANDOR_PASSWORD` | Kata sandinya |

  Secret lama milik pemilik lama, bila ikut pindah, harus ditimpa semua.

### 2.3 Vercel baru

- [ ] 👤 Daftar di https://vercel.com dengan akun GitHub pemilik baru.
- [ ] 👤 **Add New → Project → Import** repo `efata-operasional`. Biarkan pengaturan apa adanya (Framework: *Other*) → **Deploy**.
  Untuk sementara alamatnya berbeda (mis. `efata-operasional-xxxx.vercel.app`) dan masih terhubung ke database lama.
  Ini normal sampai tahap 3.

## Tahap 3. Hari pindah

Pilih waktu sepi, mis. sore setelah jam kerja. Perkiraan 1–2 jam.

- [ ] 3.1 👤 **Semua HP tim lapangan:** buka Efata Ops lama di tempat bersinyal → **Akun → Pengiriman data**, pastikan
  antrean **0**. Setelah itu tidak ada yang mencatat lagi di aplikasi lama.
- [ ] 3.2 👤 Pemilik lama, di Supabase **lama** → **SQL Editor**: jalankan seluruh isi `supabase/ekspor-data.sql`.
  Hasilnya satu sel berisi skrip impor. Salin seluruh isinya ke file `impor-data.sql`, **di luar repo**.
  Cara lain: minta agen pemilik lama (yang punya konektor Supabase lama) membuatkan file itu.
  File ini berisi data keuangan, jadi serahkan lewat jalur aman dan jangan di-commit.
- [ ] 3.3 👤 Pemilik lama mengunduh file foto dan struk dengan akun **admin lama**:
  ```powershell
  powershell -ExecutionPolicy Bypass -File supabase\pindah-foto.ps1 -Arah Unduh -Url <URL lama> -Kunci <publishable key lama> -Email <email admin lama>
  ```
  Hasilnya ada di folder `Desktop\efata-foto`. Zip folder itu dan serahkan ke pemilik baru.
- [ ] 3.4 👤 Pemilik baru, di Supabase **baru** → **SQL Editor**: tempel isi `impor-data.sql` → **Run**.
  Di akhir tampil jumlah baris per tabel. Cocokkan dengan jumlah yang tertulis di komentar skrip.
- [ ] 3.5 👤 Pemilik baru mengekstrak zip ke `Desktop\efata-foto`, lalu mengunggahnya dengan akun **admin baru**:
  ```powershell
  powershell -ExecutionPolicy Bypass -File supabase\pindah-foto.ps1 -Arah Unggah -Url <URL baru> -Kunci <publishable key baru> -Email <email admin baru>
  ```
- [ ] 3.6 Agen pemilik baru mengganti alamat Supabase di **dua** tempat:
  - `app/js/config.js`: `SUPABASE_URL` dan `SUPABASE_ANON_KEY`;
  - `mobile/lib/config.dart`: `supabaseUrl` dan `supabaseKey`.

  Lalu agen menaikkan `VERSION` di `app/sw.js`, commit, dan push ke `main` (dengan izin pemilik baru).
  - Vercel baru menayangkan web dan dashboard yang tersambung ke database baru.
  - GitHub Actions membuat APK baru `Efata-Ops-2.1.<n>-rilis.apk` di halaman **Releases**.
    Pastikan akhiran namanya `-rilis`, bukan `-debug`.
- [ ] 3.7 👤 Pemilik lama menghapus project Vercel lama (Settings → General → Delete Project).
  Lalu pemilik baru membuka project Vercel-nya → **Settings → Domains** → tambahkan `efata-operasional.vercel.app`,
  supaya alamat yang sudah dikenal tim tetap sama. Bila nama itu tidak bisa dipakai, beri tahu tim alamat barunya.
- [ ] 3.8 👤 Pemilik lama menonaktifkan akun mandor bersama di Supabase **lama** (Authentication → Users → Delete user),
  supaya HP yang terlewat tidak mencatat ke database lama.
- [ ] 3.9 👤 **Setiap HP:**
  1. Uninstall Efata Ops lama.
  2. Unduh APK baru dari Releases repo pemilik baru, lalu pasang.
  3. Buka dengan sinyal: aplikasi masuk otomatis, lalu isi nama pemegang HP.

  Admin masuk lewat **Masuk sebagai admin**.
- [ ] 3.10 Cek bersama:
  - proyek, foto (termasuk foto lama), laporan, dan keuangan tampil di dashboard baru;
  - foto baru dari HP masuk;
  - mandor tidak melihat angka uang.

## Tahap 4. Setelah pindah

- [ ] Biarkan Supabase lama tetap ada ±2 minggu sebagai cadangan, lalu pemilik lama menghapusnya
  (Project Settings → General → Delete project).
- [ ] Hapus folder `efata-foto` dan file `impor-data.sql` dari laptop setelah semuanya dicek, atau simpan sebagai arsip di tempat aman.
- [ ] Kunci APK lama milik pemilik lama tidak dipakai lagi.
- [ ] Referensi desain lama ("Synt Eel App Redesign") ada di akun Claude pemilik lama dan tidak ikut pindah.
  Aturan pentingnya sudah ditulis di `CLAUDE.md` bagian 3.

## Status

| Tahap | Selesai |
|---|---|
| 1. Pindah repo | belum |
| 2.1 Supabase baru | belum |
| 2.2 Kunci APK baru | belum |
| 2.3 Vercel baru | belum |
| 3. Hari pindah | belum |
| 4. Setelah pindah | belum |
