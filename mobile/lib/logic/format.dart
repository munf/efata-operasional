import 'dart:math' as math;

import 'package:intl/intl.dart';

/// Satu baris data dari database (bentuknya sama dengan kolom tabel Supabase).
typedef Rec = Map<String, dynamic>;

// ------------------------------------------------------------ pembacaan nilai
String? str(dynamic v) => v == null ? null : (v is String ? v : v.toString());
String txt(dynamic v) => v == null ? '' : v.toString();
num? numOf(dynamic v) {
  if (v == null || v == '') return null;
  if (v is num) return v;
  return num.tryParse(v.toString().replaceAll(',', '.'));
}
double? dbl(dynamic v) => numOf(v)?.toDouble();
int? intOf(dynamic v) => numOf(v)?.round();
int prog(Rec p) => intOf(p['progress']) ?? 0;
bool isTrue(dynamic v) => v == true || v == 'true' || v == 1;

/// Mengubah isian angka ("12,5" atau "12.5") menjadi angka; kosong = null.
num? toNum(String? v) {
  if (v == null || v.trim().isEmpty) return null;
  return num.tryParse(v.trim().replaceAll(',', '.'));
}

/// Hanya angka (untuk isian rupiah "1.250.000").
int digits(String? s) => int.tryParse((s ?? '').replaceAll(RegExp(r'[^\d]'), '')) ?? 0;

// ------------------------------------------------------------ angka & uang
final _thousands = NumberFormat.decimalPattern('id');
String fmtThousands(num? n) => (n == null || n == 0) ? '' : _thousands.format(n);
String rupiah(num? n) => 'Rp ${_thousands.format((n ?? 0).round())}';
String rupiahShort(num? n) {
  final v = (n ?? 0).toDouble(), a = v.abs();
  if (a >= 1e9) return 'Rp ${numStr(v / 1e9, 2)} M';
  if (a >= 1e6) return 'Rp ${numStr(v / 1e6, 1)} jt';
  return rupiah(v);
}

String numStr(dynamic n, [int d = 2]) {
  final v = numOf(n);
  if (v == null || v.isNaN) return '–';
  final f = NumberFormat.decimalPattern('id')..maximumFractionDigits = d;
  return f.format(v);
}

// ------------------------------------------------------------ tanggal
DateTime asDate(String d) {
  if (d.length == 10) {
    final p = d.split('-').map(int.parse).toList();
    return DateTime(p[0], p[1], p[2]);
  }
  return DateTime.parse(d).toLocal();
}

DateTime? tryDate(dynamic d) {
  if (d == null || d.toString().isEmpty) return null;
  try {
    return asDate(d.toString());
  } catch (_) {
    return null;
  }
}

String fmtDate(dynamic d) {
  final t = tryDate(d);
  return t == null ? '–' : DateFormat('d MMM y', 'id').format(t);
}

String fmtShort(dynamic d) {
  final t = tryDate(d);
  return t == null ? '–' : DateFormat('d MMM', 'id').format(t);
}

String fmtDateTime(dynamic d) {
  final t = tryDate(d);
  return t == null ? '–' : DateFormat('d MMM y HH.mm', 'id').format(t);
}

String isoDay(DateTime t) => DateFormat('yyyy-MM-dd').format(t);
String today() => isoDay(DateTime.now());
String nowIso() => DateTime.now().toUtc().toIso8601String();

/// Selisih hari a − b (keduanya tanggal "yyyy-mm-dd" atau waktu lengkap).
int dayDiff(String a, String b) {
  final x = asDate(a), y = asDate(b);
  final dx = DateTime(x.year, x.month, x.day), dy = DateTime(y.year, y.month, y.day);
  return (dx.difference(dy).inHours / 24).round();
}

String relDay(dynamic d) {
  if (d == null) return '–';
  final n = dayDiff(today(), d.toString());
  if (n == 0) return 'Hari ini';
  if (n == 1) return 'Kemarin';
  if (n > 1 && n < 7) return '$n hari lalu';
  return fmtShort(d);
}

String greeting() {
  final h = DateTime.now().hour;
  return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
}

// ------------------------------------------------------------ lokasi
bool hasCoord(Rec? p) => p != null && dbl(p['lat']) != null && dbl(p['lng']) != null;
String coordStr(dynamic lat, dynamic lng) => '${dbl(lat)!.toStringAsFixed(6)}, ${dbl(lng)!.toStringAsFixed(6)}';
String gmaps(dynamic lat, dynamic lng) => 'https://www.google.com/maps/search/?api=1&query=$lat,$lng';
String gnav(dynamic lat, dynamic lng) => 'https://www.google.com/maps/dir/?api=1&destination=$lat,$lng';
String telHref(String? p) => 'tel:${(p ?? '').replaceAll(RegExp(r'[^\d+]'), '')}';
String waHref(String? p) {
  var d = (p ?? '').replaceAll(RegExp(r'[^\d]'), '');
  if (d.startsWith('0')) d = '62${d.substring(1)}';
  return 'https://wa.me/$d';
}

String initial(String? s) {
  final t = (s ?? '?').trim();
  return t.isEmpty ? '?' : t.substring(0, 1).toUpperCase();
}

double distM(double lat1, double lng1, double lat2, double lng2) {
  const r = 6371000.0;
  double rad(double x) => x * math.pi / 180;
  final dLat = rad(lat2 - lat1), dLng = rad(lng2 - lng1);
  final h = math.pow(math.sin(dLat / 2), 2) + math.cos(rad(lat1)) * math.cos(rad(lat2)) * math.pow(math.sin(dLng / 2), 2);
  return 2 * r * math.asin(math.sqrt(h));
}

class LatLngAcc {
  final double lat, lng;
  final double? acc; // null = diisi manual
  const LatLngAcc(this.lat, this.lng, [this.acc]);
}

/// Koordinat dari teks: "-7.71, 110.35", link Google Maps, atau format derajat (7°43'...).
LatLngAcc? parseCoords(String? t) {
  if (t == null) return null;
  t = t.trim();
  if (t.isEmpty) return null;
  final dms = RegExp(r"""(\d{1,3})°\s*(\d{1,2})['′]\s*([\d.]+)["″]?\s*([NS])[\s,]+(\d{1,3})°\s*(\d{1,2})['′]\s*([\d.]+)["″]?\s*([EW])""",
          caseSensitive: false)
      .firstMatch(t);
  if (dms != null) {
    double g(int i) => double.parse(dms.group(i)!);
    final lat = (g(1) + g(2) / 60 + g(3) / 3600) * (dms.group(4)!.toUpperCase() == 'S' ? -1 : 1);
    final lng = (g(5) + g(6) / 60 + g(7) / 3600) * (dms.group(8)!.toUpperCase() == 'W' ? -1 : 1);
    return LatLngAcc(lat, lng);
  }
  final m = RegExp(r'@(-?\d+\.\d+),\s*(-?\d+\.\d+)').firstMatch(t) ??
      RegExp(r'[?&](?:q|query|ll|destination|center)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)', caseSensitive: false).firstMatch(t) ??
      RegExp(r'(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)').firstMatch(t);
  if (m == null) return null;
  final lat = double.parse(m.group(1)!), lng = double.parse(m.group(2)!);
  if (lat.abs() > 90 || lng.abs() > 180) return null;
  return LatLngAcc(lat, lng);
}

// ------------------------------------------------------------ STA
String fmtSta(dynamic m) {
  final v = (numOf(m) ?? 0).round();
  return '${v ~/ 1000}+${(v % 1000).toString().padLeft(3, '0')}';
}

num? parseSta(String? s) {
  s = (s ?? '').trim();
  if (s.isEmpty) return null;
  final mm = RegExp(r'^(\d+)\s*\+\s*(\d{1,3})$').firstMatch(s);
  if (mm != null) return int.parse(mm.group(1)!) * 1000 + int.parse(mm.group(2)!);
  return toNum(s);
}

String staLabel(num? pt) => pt == null ? 'Seluruh proyek' : 'STA ${fmtSta(pt)}';
