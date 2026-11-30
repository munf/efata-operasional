// Titik GPS. Survei memakai pencarian berulang sampai akurat (≤ 8 m, maks 30 detik);
// foto memakai posisi cepat (maks 8 detik, atau posisi terakhir yang diketahui).
import 'dart:async';

import 'package:geolocator/geolocator.dart';

import '../logic/format.dart';

class Gps {
  /// null = boleh; selain itu pesan kenapa tidak bisa.
  static Future<String?> ensure() async {
    if (!await Geolocator.isLocationServiceEnabled()) return 'GPS di HP mati. Nyalakan Lokasi di pengaturan cepat HP.';
    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
    if (perm == LocationPermission.denied) return 'Izin lokasi ditolak.';
    if (perm == LocationPermission.deniedForever) return 'Izin lokasi ditolak permanen. Buka Pengaturan HP → Aplikasi → Efata Ops → Izin → Lokasi.';
    return null;
  }

  /// Posisi cepat untuk cap foto. Tidak pernah gagal (null bila tidak dapat).
  static Future<LatLngAcc?> quick() async {
    try {
      if (await ensure() != null) return null;
      final p = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 8)),
      );
      return LatLngAcc(p.latitude, p.longitude, p.accuracy);
    } catch (_) {
      try {
        final p = await Geolocator.getLastKnownPosition();
        if (p != null && DateTime.now().difference(p.timestamp) < const Duration(minutes: 5)) {
          return LatLngAcc(p.latitude, p.longitude, p.accuracy);
        }
      } catch (_) {}
      return null;
    }
  }
}

/// Pencarian titik akurat untuk survei. Memanggil [onUpdate] setiap ada titik lebih akurat.
class GpsWatch {
  GpsWatch(this.onUpdate);
  final void Function(LatLngAcc) onUpdate;
  LatLngAcc? best;
  StreamSubscription<Position>? _sub;
  Timer? _timer;
  final _done = Completer<LatLngAcc?>();

  Future<LatLngAcc?> start() async {
    final err = await Gps.ensure();
    if (err != null) throw Exception(err);
    _sub = Geolocator.getPositionStream(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.best, distanceFilter: 0),
    ).listen((p) {
      final c = LatLngAcc(p.latitude, p.longitude, p.accuracy);
      if (best == null || c.acc! < best!.acc!) {
        best = c;
        onUpdate(c);
      }
      if (c.acc! <= 8) stop();
    }, onError: (_) => stop());
    _timer = Timer(const Duration(seconds: 30), stop);
    final r = await _done.future;
    if (r == null) throw Exception('Lokasi belum ketemu. Pastikan GPS menyala, lalu coba lagi di tempat terbuka.');
    return r;
  }

  void stop() {
    _sub?.cancel();
    _timer?.cancel();
    if (!_done.isCompleted) _done.complete(best);
  }

  bool get running => !_done.isCompleted && _sub != null;
}
