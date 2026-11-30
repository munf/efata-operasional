// Cap foto (sama dengan aplikasi web): teks putih rata kanan di kanan bawah
// (tanggal-jam, alamat jalan s.d. provinsi, nama lokasi, baris terakhir mis. "STA 0+025 · 50%"),
// dan peta kecil OpenStreetMap dengan pin merah di kiri bawah. Tanpa koordinat.
// Hasil: foto JPEG (sisi panjang maks 1600) + versi kecil 480 untuk daftar foto.
import 'dart:async';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart' show compute;
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:image/image.dart' as img;

import '../config.dart';
import '../logic/format.dart';
import 'geocode.dart';

const _bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
String stampTime(DateTime d) {
  String p(int n) => n.toString().padLeft(2, '0');
  return '${d.day} ${_bulan[d.month - 1]} ${d.year} ${p(d.hour)}.${p(d.minute)}.${p(d.second)}';
}

class StampData {
  final List<String> lines;
  final LatLngAcc? at;
  final bool showMap;
  const StampData(this.lines, this.at, {this.showMap = true});
}

class StampedPhoto {
  final Uint8List jpg, thumb;
  final LatLngAcc? pos; // titik GPS saat foto diambil (null = tidak dapat)
  final DateTime when;
  final String source; // kamera · galeri
  const StampedPhoto(this.jpg, this.thumb, this.pos, this.when, this.source);
}

/// Isi cap: baris teks + titik untuk peta kecil.
Future<StampData> buildStamp(Rec? project, LatLngAcc? pos, DateTime when, String? lastLine) async {
  final at = pos ?? (project != null && hasCoord(project) ? LatLngAcc(dbl(project['lat'])!, dbl(project['lng'])!) : null);
  final addr = at == null ? null : await reverseGeocode(at.lat, at.lng);
  var addrLines = addr?.lines ?? <String>[];
  final address = txt(project?['address']);
  if (addrLines.isEmpty && address.isNotEmpty) {
    addrLines = address.split(',').map((s) => s.trim()).where((s) => s.isNotEmpty).take(5).toList();
  }
  final lines = [stampTime(when)];
  for (final l in addrLines) {
    if (!lines.contains(l)) lines.add(l);
  }
  final loc = txt(project?['location_name']);
  if (loc.isNotEmpty && !lines.contains(loc)) lines.add(loc);
  if (lastLine != null && lastLine.isNotEmpty) lines.add(lastLine);
  return StampData(lines, at);
}

/// Baris terakhir cap: STA + tahap untuk dokumentasi, selain itu tahap/keterangan foto.
String stampLastLine(String phase, String caption, {num? staM, int? milestone}) {
  if (milestone != null) return '${staM != null ? 'STA ${fmtSta(staM)} · ' : ''}$milestone%';
  final ph = phases[phase] ?? phase;
  final s = '$ph${caption.isNotEmpty ? ' · $caption' : ''}';
  return s.length > 60 ? s.substring(0, 60) : s;
}

// ------------------------------------------------------------ peta kecil
double _lon2x(double lng, int z) => (lng + 180) / 360 * math.pow(2, z);
double _lat2y(double lat, int z) {
  final r = lat * math.pi / 180;
  return (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * math.pow(2, z);
}

final Map<String, Uint8List> _tileMem = {};

Future<ui.Image?> _tile(int z, int x, int y) async {
  final key = '$z/$x/$y';
  var bytes = _tileMem[key];
  if (bytes == null) {
    try {
      final r = await http.get(Uri.parse('https://tile.openstreetmap.org/$key.png'), headers: {'User-Agent': appUserAgent}).timeout(const Duration(seconds: 6));
      if (r.statusCode != 200) return null;
      bytes = r.bodyBytes;
      if (_tileMem.length > 60) _tileMem.remove(_tileMem.keys.first);
      _tileMem[key] = bytes;
    } catch (_) {
      return null;
    }
  }
  try {
    final codec = await ui.instantiateImageCodec(bytes);
    return (await codec.getNextFrame()).image;
  } catch (_) {
    return null;
  }
}

Future<ui.Image?> miniMap(double lat, double lng, int size) async {
  const z = 16, t = 256.0, view = 320.0;
  final cx = _lon2x(lng, z) * t, cy = _lat2y(lat, z) * t, x0 = cx - view / 2, y0 = cy - view / 2, k = size / view;
  final jobs = <Future<(ui.Image?, int, int)>>[];
  for (var tx = (x0 / t).floor(); tx <= ((x0 + view) / t).floor(); tx++) {
    for (var ty = (y0 / t).floor(); ty <= ((y0 + view) / t).floor(); ty++) {
      jobs.add(_tile(z, tx, ty).then((i) => (i, tx, ty)));
    }
  }
  final tiles = (await Future.wait(jobs)).where((e) => e.$1 != null).toList();
  if (tiles.isEmpty) return null;
  final rec = ui.PictureRecorder();
  final c = Canvas(rec);
  final s = size.toDouble();
  c.drawRect(Rect.fromLTWH(0, 0, s, s), Paint()..color = const Color(0xFFEDEAE3));
  for (final (im, tx, ty) in tiles) {
    final dst = Rect.fromLTWH((tx * t - x0) * k, (ty * t - y0) * k, t * k + 1, t * k + 1);
    c.drawImageRect(im!, Rect.fromLTWH(0, 0, t, t), dst, Paint()..filterQuality = FilterQuality.medium);
  }
  // pin merah
  final px = s / 2, py = s / 2, r = s * 0.06;
  final pin = Path()
    ..addArc(Rect.fromCircle(center: Offset(px, py - r * 1.7), radius: r), math.pi * 0.82, math.pi * 1.36)
    ..lineTo(px, py)
    ..close();
  c.drawPath(pin, Paint()..color = const Color(0xFFE53935));
  c.drawPath(pin, Paint()..color = const Color(0xFF8E1515)..style = PaintingStyle.stroke..strokeWidth = math.max(1.0, r * 0.18));
  c.drawCircle(Offset(px, py - r * 1.7), r * 0.38, Paint()..color = const Color(0xFF8E1515));
  // atribusi wajib
  final fs = math.max(9.0, (s * 0.055).roundToDouble());
  final tp = TextPainter(
    text: TextSpan(text: '© OpenStreetMap', style: TextStyle(fontSize: fs, fontWeight: FontWeight.w600, color: const Color(0xFF333333))),
    textDirection: TextDirection.ltr,
  )..layout();
  c.drawRect(Rect.fromLTWH(s - tp.width - fs, s - fs * 1.6, tp.width + fs, fs * 1.6), Paint()..color = const Color(0xD9FFFFFF));
  tp.paint(c, Offset(s - tp.width - fs * 0.5, s - fs * 0.8 - tp.height / 2));
  return rec.endRecording().toImage(size, size);
}

// ------------------------------------------------------------ cap
/// Memberi cap pada foto. [src] sebaiknya sudah diperkecil (image_picker maxWidth 1600).
Future<(Uint8List, Uint8List)> stampPhoto(Uint8List src, StampData stamp) async {
  final codec = await ui.instantiateImageCodec(src);
  final photo = (await codec.getNextFrame()).image;
  const max = 1600;
  final scale = math.min(1.0, max / math.max(photo.width, photo.height));
  final w = (photo.width * scale).round(), h = (photo.height * scale).round();
  final rec = ui.PictureRecorder();
  final c = Canvas(rec);
  c.drawImageRect(photo, Rect.fromLTWH(0, 0, photo.width.toDouble(), photo.height.toDouble()), Rect.fromLTWH(0, 0, w.toDouble(), h.toDouble()),
      Paint()..filterQuality = FilterQuality.high);
  // peta kecil kiri bawah (±30% sisi pendek)
  final mapSize = (math.min(w, h) * 0.3).round();
  final map = stamp.at == null || !stamp.showMap ? null : await miniMap(stamp.at!.lat, stamp.at!.lng, mapSize);
  if (map != null) c.drawImage(map, Offset(0, (h - mapSize).toDouble()), Paint());
  // teks putih rata kanan dengan bayangan gelap
  final fs = math.max(14.0, (math.min(w, h) / 27).roundToDouble());
  final lh = (fs * 1.18).roundToDouble();
  final right = w - (fs * 0.4).roundToDouble(), bottom = h - (fs * 0.35).roundToDouble();
  final maxW = w - (map != null ? mapSize : 0) - fs;
  final lines = stamp.lines;
  for (var i = 0; i < lines.length; i++) {
    final baseY = bottom - (lines.length - 1 - i) * lh;
    TextPainter painter(Paint? fg, List<Shadow>? shadows) => TextPainter(
          text: TextSpan(
            text: lines[i],
            style: TextStyle(fontSize: fs, fontWeight: FontWeight.w500, color: fg == null ? const Color(0xFFFFFFFF) : null, foreground: fg, shadows: shadows),
          ),
          textDirection: TextDirection.ltr,
          textAlign: TextAlign.right,
          maxLines: 1,
          ellipsis: '…',
        )..layout(maxWidth: maxW);
    final outline = painter(
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = math.max(2.0, fs * 0.12)
        ..strokeJoin = StrokeJoin.round
        ..color = const Color(0x8C000000),
      [Shadow(color: const Color(0xCC000000), blurRadius: fs * 0.25, offset: const Offset(1, 1))],
    );
    final fill = painter(null, null);
    final dy = baseY - fill.computeDistanceToActualBaseline(TextBaseline.alphabetic);
    outline.paint(c, Offset(right - outline.width, dy));
    fill.paint(c, Offset(right - fill.width, dy));
  }
  final out = await rec.endRecording().toImage(w, h);
  final data = await out.toByteData(format: ui.ImageByteFormat.rawRgba);
  photo.dispose();
  out.dispose();
  return compute(_encode, _EncodeArgs(data!.buffer.asUint8List(), w, h));
}

class _EncodeArgs {
  final Uint8List rgba;
  final int w, h;
  _EncodeArgs(this.rgba, this.w, this.h);
}

(Uint8List, Uint8List) _encode(_EncodeArgs a) {
  final im = img.Image.fromBytes(width: a.w, height: a.h, bytes: a.rgba.buffer, numChannels: 4, order: img.ChannelOrder.rgba);
  final jpg = img.encodeJpg(im, quality: 82);
  final k = math.min(1.0, 480 / math.max(a.w, a.h));
  final small = img.copyResize(im, width: math.max(1, (a.w * k).round()), height: math.max(1, (a.h * k).round()), interpolation: img.Interpolation.average);
  final thumb = img.encodeJpg(small, quality: 72);
  return (Uint8List.fromList(jpg), Uint8List.fromList(thumb));
}
