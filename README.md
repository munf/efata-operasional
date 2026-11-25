# Operasional Proyek — Efata Group

Aplikasi web untuk mencatat survei lokasi, foto, laporan lapangan, komplain, dan keuangan
proyek. Bisa dipasang di HP seperti aplikasi biasa dan **tetap bisa dipakai tanpa sinyal**.

## Isi folder

| Folder / file | Isi |
|---|---|
| `app/` | Aplikasi HP |
| `app/js/config.js` | **Tempat mengisi kunci Supabase** (Project URL + kunci publik). Dipakai aplikasi HP **dan** dashboard |
| `dashboard/` | Dashboard laptop untuk Admin dan Keluarga. Memakai lapisan data `app/js/store.js` yang sama |
| `supabase/schema.sql` | Struktur database + aturan hak akses. Dijalankan sekali di Supabase |
| `serve.ps1` | Untuk mencoba aplikasi HP dan dashboard di laptop |
| `siapkan-upload.ps1` | Menggabungkan `app` + `dashboard` jadi satu folder `upload` untuk hosting |
| `vercel.json` | Pengaturan Vercel: menyusun `app` + `dashboard` jadi satu situs saat deploy |

## Tampilan

Aplikasi ini **khusus tampilan HP**: satu kolom dengan 4 menu bawah (**Beranda · Proyek · Catat · Akun**).
Di laptop pun tetap tampil selebar HP di tengah layar. Untuk layar lebar ada **dashboard laptop** terpisah (lihat bagian *Dashboard laptop*).

Aturan desain mengikuti referensi *Synt Eel App Redesign*:
- Satu font (Plus Jakarta Sans) dengan 5 ukuran huruf.
- Tombol utama setinggi 56px.
- Status selalu ditulis sebagai bentuk + kata: ● Lancar · ■ Perhatian · ▲ Bermasalah.
- Warna aksen oranye Efata.

- **Beranda**: satu kartu "Perlu ditangani hari ini", ringkasan kondisi proyek, paling banyak 2 proyek mendesak, sisa tagihan, dan laporan terbaru.
- **Proyek**: daftar atau peta, pencarian, dan saringan (Aktif / Perlu perhatian / Selesai / Semua).
- **Catat**: satu pintu untuk Survei lokasi baru (3 langkah), Laporan harian, Foto progres, dan Komplain klien.
- **Akun → Tampilan**: pilihan **Terang** (bawaan, paling jelas di bawah sinar matahari), **Gelap**, atau **Ikuti HP**. Pilihan disimpan di masing-masing HP.
- **Detail proyek**: progres, satu tombol utama, foto terbaru, dan laporan terakhir. Bagian "Klien dan lokasi" dan "Keuangan" bisa dibuka-tutup. Pilihan lain (WhatsApp, navigasi, ubah tahap, ubah data, hapus) ada di menu ⋯.

## Fitur

- **Survei lokasi**: ambil GPS dengan akurasi, geser titik di peta, atau tempel link Google Maps / link lokasi WhatsApp / format derajat.
- **Foto berstempel** (format mengikuti contoh lapangan):
  - **Kanan bawah**: teks putih rata kanan berisi tanggal dan jam (`5 Okt 2026 16.15.03`), alamat (jalan, desa, kecamatan, kabupaten, provinsi), nama lokasi proyek (dusun/desa), lalu `STA 0+025 · 50%` untuk foto dokumentasi. Foto lain menampilkan tahap atau keterangannya, dan foto struk menampilkan nama toko.
  - **Kiri bawah**: peta kecil OpenStreetMap dengan pin merah.
  - Koordinat GPS tidak dicetak, tetapi tetap tersimpan di data foto.
  - **Pratinjau sebelum simpan**: begitu foto diambil, gambar kecilnya langsung menampilkan cap dan bisa diketuk untuk dilihat besar. Bila STA, tahap, keterangan, proyek, atau toko diganti, cap ikut diperbarui. Foto yang tersimpan sama persis dengan pratinjau. Titik GPS diambil saat foto masuk, bukan saat tombol Simpan ditekan. Juga berlaku untuk foto awal di langkah survei.
  - Alamat dicari dari titik GPS lewat OpenStreetMap (Nominatim) dan disimpan di HP per titik. Tanpa sinyal, aplikasi memakai alamat proyek dan peta kecil tidak dicetak.
  - Saat survei, alamat dan nama lokasi terisi otomatis dari titik GPS bila kolomnya masih kosong.
  - **Foto cepat dibuka**: setiap foto juga disimpan dalam versi kecil (`<nama>_t.jpg`, sekitar 25 KB). Daftar foto memakai versi kecil, foto penuh baru diunduh saat diketuk. Foto yang pernah dibuka disimpan di HP (maksimal 800 file) sehingga tampil seketika dan tetap bisa dilihat tanpa sinyal; simpanan ini dihapus saat keluar akun. Foto lama tanpa versi kecil dibuatkan otomatis di latar belakang saat admin atau mandor membuka daftarnya.
  - Untuk beralih ke Google Maps nanti, perlu kunci Google Maps Platform (Maps Static API dan Geocoding API).
  - Foto dikelompokkan Sebelum / Progres / Sesudah.
- **Tahapan**: Survei → Penawaran → Berjalan → Selesai → Komplain (plus Batal) dan progres %.
- **Laporan harian** dari mandor (progres, jumlah pekerja, kendala, foto). Progres proyek ikut diperbarui otomatis.
- **Catatan komplain** klien beserta rencana penanganan.
- **Dokumentasi foto per STA**: pekerjaan memanjang (aspal, overlay, corblok, talud, irigasi, drainase) dibagi per titik STA, bawaan tiap 25 m. Setiap titik wajib punya foto di tahap progres yang dipilih, bawaannya 0 / 25 / 50 / 100%.
  - Tabel kelengkapan per STA × tahap.
  - Peringatan bila progres proyek sudah melewati suatu tahap tetapi fotonya belum ada.
  - Foto dari galeri, tanpa GPS, atau yang lokasinya janggal ditandai "perlu dicek".
- **Pembelian dengan foto struk** (Admin dan Mandor): foto struk wajib, pemasok, rincian barang (jumlah × harga satuan, total otomatis), kategori, tunai/transfer, dan sumber dana (kas, uang pribadi, kasbon). Ada peringatan bila harga naik lebih dari 15% dari pembelian terakhir (bagi Mandor, dibandingkan dengan pembeliannya sendiri).
- **Anggaran total proyek**: di aplikasi HP hanya anggaran total per proyek yang diisi dan dilihat. Rincian tagihan, pembayaran, dan pengeluaran ada di dashboard laptop.
- **Material dan pengingat persiapan**: daftar kebutuhan material per proyek (barang, jumlah, satuan, pemasok).
  - **Pengingat** berdasarkan tanggal dibutuhkan (bawaan H-3, bisa diubah) dan/atau tahap progres. Contoh: material "sebelum 50%" mulai diingatkan saat progres 35%, dan berstatus ▲ Terlambat bila progres sudah 50% tetapi barangnya belum tiba.
  - Pengingat tampil di Beranda ("Siapkan material"), di kartu proyek, dan di status proyek.
  - **Hitung otomatis** dari ukuran proyek untuk pengaspalan, overlay, pemeliharaan jalan, lapen, corblok, talud, drainase, irigasi, paving, dan baja ringan. Asumsinya (tebal, tinggi, dan lainnya) bisa diubah, dan hasilnya selalu ditandai "perkiraan" dengan cadangan 5%.
  - **Status** Belum dipesan → Dipesan → Tiba di lokasi. Admin mengatur daftarnya; Admin dan Mandor bisa menandai "Tiba". Mencatat pembelian dengan nama barang yang sama otomatis menandai material proyek itu "Dipesan".
  - **Kirim daftar ke pemasok** lewat WhatsApp dengan satu tombol.
- **Bagikan ke WhatsApp**: ringkasan proyek + link lokasi Google Maps.
- **Ekspor ke Excel** (CSV).
- **Mode offline**: tanpa sinyal, data dan foto disimpan di HP lalu terkirim otomatis saat koneksi kembali.

## Hak akses

| Peran | Bisa apa |
|---|---|
| Admin | Semua: survei, ubah proyek, keuangan, kelola tim |
| Mandor | Lihat proyek, tambah foto dan laporan harian / komplain, dan **catat pembelian dengan foto struk**. Mandor hanya melihat pembelian yang dicatatnya sendiri dan tidak bisa mengubah atau menghapusnya. **Tidak bisa melihat nilai kontrak dan keuangan.** Ini dikunci di database, bukan hanya disembunyikan di layar. |
| Keluarga | Lihat semua termasuk keuangan, tanpa bisa mengubah |

## Dashboard laptop

Halaman lebar untuk memantau semua proyek dari laptop. Pada dasarnya **hanya melihat**: pencatatan dan perubahan
tetap lewat aplikasi HP, supaya data tidak diisi di dua tempat. Ada tombol *Buka di aplikasi HP* di setiap proyek.

**Satu pengecualian: pembayaran klien (khusus Admin).** Pembayaran DP / termin / pelunasan / lainnya dicatat
di dashboard lewat tombol **Catat pembayaran klien** (menu Keuangan) atau **Catat pembayaran** (panel detail proyek).
Isiannya: proyek, jenis, jumlah, tanggal diterima, dan catatan. Ada peringatan bila jumlahnya melebihi sisa tagihan.
Simpanan masuk antrean seperti di aplikasi HP, jadi tetap aman saat internet putus dan terkirim otomatis begitu tersambung.
Pembayaran yang salah bisa dihapus Admin dari panel detail proyek (butuh internet, tidak bisa dibatalkan).
Mandor dan Keluarga tidak melihat formulir ini, dan database juga hanya mengizinkan Admin menulis.

*Nilai kontrak (anggaran total)* di dashboard adalah angka yang sama dengan *Anggaran total proyek (nilai kontrak)*
di aplikasi HP, yaitu nilai yang dibayar klien. Sisa tagihan = nilai kontrak − pembayaran yang sudah diterima.

| Menu | Isi |
|---|---|
| **Ringkasan** | Proyek aktif (▲ ■ ●), nilai kontrak, sudah diterima, sisa tagihan, peta semua proyek, daftar *Perlu ditangani*, tabel proyek aktif, keuangan per perusahaan, laporan lapangan terbaru |
| **Proyek** | Tabel lengkap yang bisa diurutkan per kolom, pencarian, saringan tahap dan kondisi, tampilan tabel atau peta, unduh untuk Excel. Klik satu baris untuk panel detail: progres, kelengkapan dokumentasi foto per STA, daftar material (jumlah, jadwal, status, pemasok, tanda *perkiraan*), klien dan lokasi, keuangan dan pembayaran klien, foto, laporan |
| **Keuangan** | Nilai kontrak, diterima, sisa tagihan, pengeluaran proyek; perkiraan laba (kontrak − pengeluaran) dan arus kas (diterima − pengeluaran); penawaran terbuka; perbandingan per perusahaan; tabel per proyek; pengeluaran per kategori (termasuk pembelian umum / kantor tanpa proyek); pembayaran dan pengeluaran terbaru; tombol *Catat pembayaran klien* untuk Admin |
| **Lapangan** | Laporan 7 hari terakhir, jumlah pekerja, komplain terbuka, proyek berjalan yang belum lapor ≥ 3 hari, daftar *Siapkan material* lintas proyek (yang terlambat lebih dulu), daftar laporan terbaru, foto terbaru |

Kondisi proyek (● Lancar / ■ Perhatian / ▲ Bermasalah) dihitung dengan aturan yang sama dengan aplikasi HP,
termasuk ■ *Material terlambat*, ■ *Foto kurang* bila foto dokumentasi wajib per STA belum lengkap, dan ■ *Siapkan material*.
Material hanya dilihat di dashboard; pencatatan dan penandaan tiba tetap lewat aplikasi HP. Karena tidak berisi harga, Mandor juga melihatnya.

Pilihan **perusahaan** di kanan atas (Semua / CV Efata Jaya Truss / PT Reswara Jaya Semesta) berlaku di semua menu.
Pilihan **Tampilan** (Terang / Gelap / Ikuti HP) ada di menu samping, sama dengan Akun → Tampilan di aplikasi HP.
Keduanya memakai simpanan yang sama, jadi di browser yang sama pilihannya otomatis ikut. Bawaannya Terang.

**Hak akses di dashboard**

| Peran | Yang terlihat |
|---|---|
| Admin | Semua menu termasuk Keuangan, ditambah mencatat dan menghapus pembayaran klien |
| Keluarga | Semua menu termasuk Keuangan, hanya melihat |
| Mandor | Ringkasan, Proyek, dan Lapangan **tanpa angka uang**. Menu Keuangan, kolom kontrak/tagihan, dan bagian keuangan di detail proyek tidak ada. Data keuangan juga tidak diambil sama sekali (di Supabase memang ditolak database) |

**Membuka dashboard**: jalankan `serve.ps1` seperti di langkah 1, lalu buka <http://localhost:8080/dashboard/>.
Karena satu alamat dengan aplikasi HP, data demo dan login di browser yang sama ikut sama.
Proyek yang dicatat di aplikasi HP langsung muncul di dashboard. Ganti peran di satu tempat berarti ganti peran di keduanya.

---

## 1. Mencoba di laptop (mode demo)

Selama `config.js` masih kosong, aplikasi berjalan dalam **mode demo** dengan data contoh
yang hanya tersimpan di browser.

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1
```

Lalu buka <http://localhost:8080> (aplikasi HP) atau <http://localhost:8080/dashboard/> (dashboard laptop)
dan pilih peran (Admin / Mandor / Keluarga). Bila port 8080 sudah terpakai, jalankan dengan `-Port 8090`.

## 2. Menyiapkan database (sekali saja, ±15 menit)

1. Daftar gratis di <https://supabase.com>, lalu **New project**. Pilih region **Southeast Asia (Singapore)**.
2. Buka **SQL Editor → New query**, tempel seluruh isi `supabase/schema.sql`, lalu klik **Run**.
3. Buka **Authentication → Sign In / Providers**, lalu matikan **Allow new users to sign up**
   (supaya hanya anggota yang Anda tambahkan yang bisa masuk).
4. Buka **Authentication → Users → Add user → Create new user**. Buat akun **Anda sendiri dulu**
   dan centang *Auto Confirm User*. **User pertama otomatis menjadi Admin.**
5. Buka **Project Settings → API Keys**, salin **Project URL** dan kunci publik
   (**anon public**, diawali `eyJ...`, atau **Publishable key**, diawali `sb_publishable_...`),
   lalu tempel ke `app/js/config.js`:

   ```js
   SUPABASE_URL: 'https://xxxxxxxx.supabase.co',
   SUPABASE_ANON_KEY: 'eyJhbGciOi...',
   ```

   Kunci publik memang aman dipasang di aplikasi; data dilindungi aturan akses di database.
   **Jangan** pernah memakai kunci *service_role* atau *Secret key* (`sb_secret_...`).
   Aplikasi menolak berjalan dan menampilkan peringatan bila kunci rahasia terpasang.
6. Deploy ulang (lihat bagian 3). Setelah itu mode demo hilang dan aplikasi meminta login.

## 3. Menayangkan aplikasi (gratis)

Aplikasi **harus dibuka lewat https** supaya GPS, kamera, dan mode offline berfungsi.
Boleh ditayangkan sebelum Supabase siap: tanpa kunci, aplikasi berjalan dalam mode demo,
jadi kamera dan GPS sudah bisa dicoba di HP.

### Pilihan A: Vercel lewat GitHub (disarankan, deploy otomatis)

Laptop tidak perlu Node. Vercel menyusun situs sendiri memakai `vercel.json`
(aplikasi HP di alamat utama, dashboard di `/dashboard/`).

1. Buat repository **Private** di GitHub, misalnya `efata-operasional`, lalu unggah isi folder ini
   (lewat `git push` atau tombol *uploading an existing file* di GitHub).
   Folder `upload/` dan `public/` tidak perlu ikut (sudah ada di `.gitignore`).
2. Masuk ke <https://vercel.com> memakai akun GitHub, lalu **Add New → Project → Import** repository tadi.
3. Biarkan semua pengaturan apa adanya (*Framework Preset: Other*), lalu klik **Deploy**.
4. Anda mendapat alamat seperti `https://efata-operasional.vercel.app`.
   Dashboard laptop ada di `https://efata-operasional.vercel.app/dashboard/`.

Untuk memperbarui: ubah file (misalnya mengisi kunci di `app/js/config.js`), naikkan `VERSION`
di `app/sw.js`, lalu push ke GitHub. Vercel otomatis menayangkan versi baru dalam ±1 menit.

### Pilihan B: Netlify Drop (tanpa GitHub, seret folder)

1. Siapkan folder unggahan (aplikasi HP + dashboard jadi satu):

   ```powershell
   powershell -ExecutionPolicy Bypass -File siapkan-upload.ps1
   ```

2. Buka <https://app.netlify.com/drop> lalu masuk atau daftar.
3. Seret **folder `upload`** yang baru dibuat ke halaman itu.
4. Anda mendapat alamat seperti `https://efata-ops.netlify.app` (dashboard di `/dashboard/`).

Untuk memperbarui, jalankan lagi `siapkan-upload.ps1` lalu seret folder `upload` di menu *Deploys* situs tersebut.

### Setiap kali file aplikasi diubah

Naikkan `VERSION` di `app/sw.js` (misalnya `efata-ops-v14`) supaya HP mengambil versi terbaru.

## 4. Memasang di HP

- **Android (Chrome)**: buka alamat aplikasi, ketuk menu **⋮**, lalu pilih **Instal aplikasi** atau **Tambahkan ke layar utama**.
- **iPhone (Safari)**: buka alamat aplikasi, ketuk **Bagikan**, lalu pilih **Tambah ke Layar Utama**.

Saat pertama kali menekan **Ambil lokasi GPS**, izinkan akses lokasi.

## 5. Menambah anggota tim

1. Di Supabase: **Authentication → Users → Add user**. Isi email dan kata sandi, lalu centang *Auto Confirm User*.
2. Beri tahu anggota tersebut email dan kata sandinya.
3. Di aplikasi: menu **Akun → Tim dan peran**. Atur nama dan perannya (anggota baru otomatis berperan *Keluarga*).

## Catatan mode offline

- Tanpa sinyal, Anda tetap bisa membuat survei, mengambil foto, mengisi laporan, mengubah tahap, dan mencatat pembayaran.
  Pita kuning di atas layar menunjukkan jumlah data yang belum terkirim (pita ini hanya muncul bila ada).
- Data terkirim otomatis saat sinyal kembali, **selama aplikasi dibuka**.
  Buka aplikasi sebentar saat sudah ada sinyal supaya antrean terkirim.
- Kode proyek (PRJ-…) baru terbit setelah data sampai di server.
- Menghapus data dan mengatur tim membutuhkan internet.
- Peta latar (jalan/satelit) butuh internet. Titik lokasi tetap tercatat dari GPS walau peta tidak tampil.
- Jangan **Keluar** dari akun selama masih ada data yang belum terkirim. Aplikasi akan mencegahnya.
- Di halaman **Akun → Pengiriman data** (atau ketuk pita kuning di atas layar) ada tombol **Kirim sekarang**, serta pilihan
  coba lagi atau buang untuk data yang gagal dikirim.

## Batas paket gratis Supabase

Paket gratis memberi database 500 MB dan penyimpanan file 1 GB. Foto diperkecil otomatis
menjadi sekitar 200–400 KB, jadi muat kira-kira 3.000–5.000 foto. Project gratis yang tidak
dipakai selama 7 hari akan dijeda; cukup buka dashboard Supabase untuk mengaktifkannya lagi.
