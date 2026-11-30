// Alamat dari titik GPS (OpenStreetMap Nominatim). Hasil disimpan di HP per titik ±10 m,
// permintaan dijaga maksimal 1 per detik sesuai aturan layanan. Tanpa sinyal: null.
import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../config.dart';

class Addr {
  final String road, desa, kecamatan, kabupaten, provinsi;
  const Addr({this.road = '', this.desa = '', this.kecamatan = '', this.kabupaten = '', this.provinsi = ''});
  Map<String, String> toJson() => {'road': road, 'desa': desa, 'kecamatan': kecamatan, 'kabupaten': kabupaten, 'provinsi': provinsi};
  static Addr fromJson(Map m) => Addr(
      road: '${m['road'] ?? ''}', desa: '${m['desa'] ?? ''}', kecamatan: '${m['kecamatan'] ?? ''}',
      kabupaten: '${m['kabupaten'] ?? ''}', provinsi: '${m['provinsi'] ?? ''}');
  List<String> get lines => [road, desa, kecamatan, kabupaten, provinsi].where((s) => s.isNotEmpty).toList();
}

String _pre(String v, String word, String alts) =>
    v.isEmpty ? '' : (RegExp('^($alts)\\b', caseSensitive: false).hasMatch(v) ? v : '$word $v');

Addr addrParts(Map a, String? displayName) {
  String g(String k) => '${a[k] ?? ''}';
  final road0 = g('road');
  final road = road0.isEmpty ? '' : (RegExp(r'^(jalan|jl\.?|gang|gg\.?)(\s|$)', caseSensitive: false).hasMatch(road0) ? road0 : 'Jalan $road0');
  final desa = [g('village'), g('hamlet'), g('suburb'), g('neighbourhood'), g('quarter')].firstWhere((s) => s.isNotEmpty, orElse: () => '');
  var kec = [g('city_district'), g('municipality'), g('district'), g('town')].firstWhere((s) => s.isNotEmpty, orElse: () => '');
  if (kec.isEmpty && g('suburb').isNotEmpty && g('suburb') != desa) kec = g('suburb');
  // OpenStreetMap sering tidak mengisi kecamatan, padahal namanya ada tepat sebelum kabupaten
  final county = g('county').isNotEmpty ? g('county') : g('city');
  if (kec.isEmpty && displayName != null && county.isNotEmpty) {
    final parts = displayName.split(',').map((s) => s.trim()).toList();
    final i = parts.indexOf(county);
    final cand = i > 0 ? parts[i - 1] : '';
    if (cand.isNotEmpty && cand != desa && cand != road0 && cand != g('hamlet') && !RegExp(r'^\d+$').hasMatch(cand)) kec = cand;
  }
  final kab = g('county').isNotEmpty
      ? _pre(g('county'), 'Kabupaten', r'kabupaten|kab\.?|kota')
      : g('city').isNotEmpty
          ? _pre(g('city'), 'Kota', 'kota|kabupaten')
          : '';
  return Addr(
    road: road,
    desa: desa,
    kecamatan: _pre(kec, 'Kecamatan', r'kecamatan|kec\.?|kapanewon|kemantren|distrik'),
    kabupaten: kab,
    provinsi: g('state'),
  );
}

Future<void> _chain = Future.value();
DateTime _last = DateTime.fromMillisecondsSinceEpoch(0);

Future<Addr?> reverseGeocode(double lat, double lng) async {
  final key = 'efata_geo_${lat.toStringAsFixed(4)},${lng.toStringAsFixed(4)}';
  final prefs = await SharedPreferences.getInstance();
  final c = prefs.getString(key);
  if (c != null) {
    try {
      return Addr.fromJson(jsonDecode(c) as Map);
    } catch (_) {}
  }
  final done = Completer<Addr?>();
  _chain = _chain.then((_) async {
    final gap = 1100 - DateTime.now().difference(_last).inMilliseconds;
    if (gap > 0) await Future.delayed(Duration(milliseconds: gap));
    _last = DateTime.now();
    try {
      final res = await http.get(
        Uri.parse('https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=id&lat=$lat&lon=$lng'),
        headers: {'User-Agent': appUserAgent},
      ).timeout(const Duration(seconds: 6));
      if (res.statusCode != 200) return done.complete(null);
      final j = jsonDecode(utf8.decode(res.bodyBytes)) as Map;
      final out = addrParts((j['address'] as Map?) ?? const {}, j['display_name'] as String?);
      await prefs.setString(key, jsonEncode(out.toJson()));
      done.complete(out);
    } catch (_) {
      done.complete(null);
    }
  });
  return done.future;
}
