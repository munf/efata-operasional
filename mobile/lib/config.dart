// Pengaturan aplikasi. Kunci di bawah adalah kunci PUBLIK (Publishable key),
// sama dengan app/js/config.js. Keamanan data dijaga Row Level Security di database.
// JANGAN PERNAH menaruh kunci rahasia (service_role / sb_secret_...) di sini.

const supabaseUrl = 'https://qcsvgzhdqyclmajynszo.supabase.co';
const supabaseKey = 'sb_publishable_C7_n3e1dx0u9e3_61dl7LQ_7w_-TeF7';

// Akun mandor bersama: APK masuk otomatis sebagai mandor tanpa login.
// Diisi saat build dari secret GitHub MANDOR_EMAIL & MANDOR_PASSWORD (tidak pernah ada di kode).
const mandorEmail = String.fromEnvironment('MANDOR_EMAIL');
const mandorPassword = String.fromEnvironment('MANDOR_PASSWORD');
const sharedMandor = mandorEmail != '' && mandorPassword != '';

// Identitas aplikasi untuk layanan peta OpenStreetMap (wajib menurut aturan layanan)
const appUserAgent = 'EfataOps/2.0 (com.efatagroup.ops)';

// Batas tunggu internet. Lewat dari ini, aplikasi memakai data di HP.
const netTimeout = Duration(seconds: 8);
const uploadTimeout = Duration(seconds: 90);

const companies = ['CV Efata Jaya Truss', 'PT Reswara Jaya Semesta'];

const workTypes = [
  'Pengaspalan hotmix', 'Aspal penetrasi', 'Corblok / rabat beton', 'Patching & overlay',
  'Pemeliharaan jalan', 'Talud', 'Irigasi', 'Drainase', 'Rumah / gedung', 'Paving parkir',
  'Pagar', 'Truss baja ringan', 'Penutup atap', 'Plafon PVC', 'Sewa alat berat', 'Lainnya',
];

// Jenis pekerjaan memanjang: dokumentasi foto per STA otomatis aktif
const linearTypes = [
  'Pengaspalan hotmix', 'Aspal penetrasi', 'Corblok / rabat beton', 'Patching & overlay',
  'Pemeliharaan jalan', 'Talud', 'Irigasi', 'Drainase',
];

const units = ['m³', 'rit', 'sak', 'kg', 'ton', 'liter', 'drum', 'batang', 'lembar', 'buah', 'unit', 'hari', 'jam', 'ls'];

// Katalog barang yang sering dibeli: [nama, satuan, kategori]
const catalog = [
  ['Pasir', 'rit', 'material'], ['Pasir', 'm³', 'material'], ['Batu split', 'm³', 'material'], ['Batu kali', 'm³', 'material'],
  ['Sirtu', 'm³', 'material'], ['Semen 50 kg', 'sak', 'material'], ['Aspal hotmix', 'ton', 'material'], ['Aspal drum', 'drum', 'material'],
  ['Besi beton', 'batang', 'material'], ['Paving block', 'buah', 'material'], ['Baja ringan C75', 'batang', 'material'],
  ['Solar', 'liter', 'bbm'], ['Bensin', 'liter', 'bbm'], ['Sewa excavator', 'jam', 'alat'], ['Sewa stamper', 'hari', 'alat'],
  ['Sewa roller', 'hari', 'alat'], ['Konsumsi pekerja', 'ls', 'konsumsi'],
];

const stages = {
  'survei': 'Survei', 'penawaran': 'Penawaran', 'berjalan': 'Berjalan',
  'selesai': 'Selesai', 'komplain': 'Komplain', 'batal': 'Batal',
};
const stageHint = {
  'survei': 'Lokasi sudah diukur', 'penawaran': 'Harga sudah diajukan ke klien',
  'berjalan': 'Pekerjaan sedang dikerjakan', 'selesai': 'Pekerjaan sudah diserahkan',
  'komplain': 'Klien mengeluhkan hasil pekerjaan', 'batal': 'Proyek tidak jadi dikerjakan',
};
const phases = {'sebelum': 'Sebelum', 'progres': 'Progres', 'sesudah': 'Sesudah'};
const expCat = {
  'material': 'Material', 'alat': 'Alat', 'bbm': 'BBM', 'upah': 'Upah',
  'konsumsi': 'Konsumsi', 'transport': 'Transport', 'lainnya': 'Lainnya',
};
const fundSource = {'kas': 'Kas', 'pribadi': 'Uang pribadi', 'kasbon': 'Kasbon'};
const payMethod = {'tunai': 'Tunai', 'transfer': 'Transfer'};
const roles = {'admin': 'Admin', 'mandor': 'Mandor'};
const roleHint = {
  'admin': 'Survei, ubah proyek, keuangan, tim',
  'mandor': 'Foto dan laporan. Tidak melihat nilai kontrak dan keuangan.',
};
const deal = ['berjalan', 'selesai', 'komplain'];
const defaultMilestones = [0, 25, 50, 100];
const milestoneChoices = [0, 25, 50, 75, 100];
const priceWarn = 0.15; // peringatan bila harga naik >15% dari pembelian terakhir
const slemanLat = -7.7156, slemanLng = 110.3555;
