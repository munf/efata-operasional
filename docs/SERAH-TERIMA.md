# Serah terima Efata Ops ke pemilik baru

Daftar langkah untuk memindahkan seluruh sistem ke pemilik baru. Langkah bertanda 👤 dikerjakan manusia
(klik di situs, mengetik kata sandi). Agen AI cukup memandu dan memeriksa hasilnya.
Centang `[x]` setiap langkah yang sudah selesai.

Istilah: **pemilik lama** = yang menyerahkan, **pemilik baru** = partner yang menerima.

---

## A. Barang yang tidak ada di repo (diserahkan langsung)

Serahkan lewat cara yang aman: flashdisk, password manager bersama, atau langsung di depan orangnya.
Jangan lewat chat grup, email biasa, atau GitHub.

- [ ] 👤 **Kunci tanda tangan APK.** Isi folder `Efata-APK\paket\` di laptop pemilik lama:
  - file keystore (`signing.keystore`);
  - `signing-key-info.txt` (kata sandi keystore dan alias).

  Tanpa kunci ini, APK baru tidak bisa menimpa aplikasi yang sudah terpasang di HP tim. Semua HP harus uninstall dulu,
  dan data yang belum terkirim di HP itu hilang. Simpan minimal di dua tempat.
- [ ] 👤 **Email dan kata sandi akun mandor bersama** (akun yang dipakai APK untuk masuk otomatis).
- [ ] 👤 **Kata sandi database Supabase**, bila pernah dicatat. Bila tidak, pemilik baru bisa membuat ulang
  di Supabase → Project Settings → Database → Reset database password. Aplikasi tidak memakai kata sandi ini.

## B. GitHub (kode dan build APK)

Repo sekarang: `github.com/munf/efata-operasional` (private).

- [ ] 👤 Pemilik baru membuat akun GitHub bila belum punya, lalu memberi tahu nama penggunanya.
- [ ] 👤 Pemilik lama membuka repo → **Settings → General → Danger Zone → Transfer ownership**,
  mengisi nama pengguna pemilik baru, lalu mengonfirmasi.
- [ ] 👤 Pemilik baru menerima transfer (lewat email atau notifikasi GitHub).
- [ ] 👤 Pemilik baru membuka repo → **Settings → Secrets and variables → Actions** dan memastikan ada 6 secret:
  - `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`;
  - `MANDOR_EMAIL`, `MANDOR_PASSWORD`.

  Bila ada yang hilang, isi ulang:
  - `ANDROID_KEYSTORE_BASE64`: isi file keystore dalam bentuk base64. Di PowerShell:
    `[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\signing.keystore")) | Set-Clipboard`, lalu tempel.
  - Kata sandi dan alias: dari `signing-key-info.txt`.
  - `MANDOR_EMAIL` dan `MANDOR_PASSWORD`: akun mandor bersama.
- [ ] Di laptop pemilik baru: clone repo dan buka foldernya dengan Claude Code. Agen membaca `CLAUDE.md` otomatis.
  Bila memakai laptop pemilik lama, arahkan git ke alamat baru:
  `git remote set-url origin https://github.com/<pengguna-baru>/efata-operasional.git`.
- [ ] Atur identitas git pemilik baru di repo ini (`git config user.name` dan `git config user.email`).
  Agen membantu menjalankan perintahnya; nilainya dipilih pemilik baru.
- [ ] Uji: jalankan workflow **Actions → APK Android → Run workflow**. Pastikan hasilnya rilis baru dengan nama berakhiran `-rilis.apk`, bukan `-debug.apk`.

## C. Supabase (database, login, foto)

Project ref: `qcsvgzhdqyclmajynszo` (Singapura). Bila project dipindahkan (bukan dibuat ulang),
alamat dan kunci publiknya tetap sama, jadi kode tidak perlu diubah.

- [ ] 👤 Pemilik baru membuat akun Supabase dan sebuah organisasi.
- [ ] 👤 Pindahkan project, pilih salah satu cara:
  - **Pindah project:** pemilik lama membuka project → **Project Settings → General → Transfer project**,
    lalu memilih organisasi pemilik baru. Pemilik lama perlu ikut menjadi anggota organisasi tujuan selama proses ini.
  - **Pindah organisasi:** pemilik lama membuka **Organization → Team → Invite**, mengundang pemilik baru sebagai
    **Owner**, lalu keluar dari organisasi setelah pemilik baru masuk.
- [ ] 👤 Pemilik baru membuat **akun admin sendiri** untuk aplikasi:
  1. Authentication → Users → Add user → Create new user, centang Auto Confirm.
  2. Akun baru otomatis berperan Mandor. Ubah jadi Admin lewat dashboard Efata → **Tim** memakai akun admin lama,
     atau agen menjalankan:
     `update public.profiles set role = 'admin' where email = '<email admin baru>';`
- [ ] 👤 Setelah akun admin baru berfungsi, hapus atau turunkan akun admin pemilik lama
  (Authentication → Users, atau ubah perannya di menu Tim).
- [ ] Opsional: pasang **konektor Supabase** di Claude supaya agen bisa menjalankan SQL langsung.
- [ ] Opsional, disarankan: ganti kata sandi akun mandor bersama. Setelah itu:
  1. Perbarui secret `MANDOR_PASSWORD` di GitHub.
  2. Jalankan workflow APK.
  3. Pasang APK baru di semua HP mandor.

  APK lama tidak bisa masuk otomatis lagi setelah kata sandi diganti.

## D. Vercel (alamat web dan dashboard)

Alamat sekarang: https://efata-operasional.vercel.app (dashboard di `/dashboard/`).

- [ ] 👤 Pemilik baru membuat akun Vercel (masuk dengan akun GitHub-nya).
- [ ] 👤 Pindahkan project, pilih salah satu cara:
  - **Transfer project:** pemilik lama membuka project di Vercel → **Settings → General → Transfer Project**
    ke akun atau tim pemilik baru (bila pilihan ini tersedia untuk jenis akunnya).
  - **Import ulang:** pemilik baru membuka **Add New → Project → Import** repo `efata-operasional`, membiarkan
    pengaturan apa adanya (Framework: Other), lalu Deploy. Supaya alamatnya tetap `efata-operasional.vercel.app`,
    pemilik lama menghapus project lamanya dulu, lalu pemilik baru memberi nama project yang sama.
    Bila alamat berubah, beri tahu tim alamat barunya.
- [ ] Setelah repo GitHub pindah, cek Vercel → project → **Settings → Git**. Bila repo terputus, sambungkan ulang ke repo baru.
- [ ] Uji: ubah hal kecil, naikkan `VERSION` di `app/sw.js`, push ke `main`, lalu pastikan
  `https://<alamat>/sw.js` menampilkan versi baru.

## E. Hal lain

- [ ] Referensi desain lama ("Synt Eel App Redesign") ada di akun Claude pemilik lama dan tidak ikut pindah.
  Aturan pentingnya sudah ditulis di `CLAUDE.md` bagian 3.
- [ ] Rilis APK lama (`apk-3` sampai `apk-10`) ikut pindah bersama repo. Tautan unduhannya berubah ke alamat repo baru.
- [ ] Beri tahu tim lapangan:
  - siapa admin yang baru;
  - dari mana APK berikutnya diunduh;
  - alamat web, bila berubah.
- [ ] Setelah semua di atas selesai, hapus akses pemilik lama di GitHub, Supabase, dan Vercel bila tidak diperlukan lagi.

## Status

| Bagian | Selesai |
|---|---|
| A. Barang di luar repo | belum |
| B. GitHub | belum |
| C. Supabase | belum |
| D. Vercel | belum |
| E. Hal lain | belum |
