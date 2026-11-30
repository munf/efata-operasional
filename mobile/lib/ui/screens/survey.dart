// SURVEI (3 langkah) dan UBAH PROYEK (admin). Sama dengan viewSurvey / viewEdit di app/js/app.js.
// Blok lokasi (peta, GPS, tempel koordinat) dan isian proyek dipakai bersama oleh kedua layar.
import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart' show LatLng;

import '../../config.dart';
import '../../data/remote.dart';
import '../../data/store.dart';
import '../../logic/format.dart';
import '../../logic/rules.dart';
import '../../services/geocode.dart';
import '../../services/gps.dart';
import '../../services/stamp.dart';
import '../app.dart';
import '../photo_picker.dart';
import '../theme.dart';
import '../widgets.dart';
import 'detail.dart';

const _osmUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const _satUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const _coordFormatErr =
    'Format belum dikenali. Contoh: -7.716512, 110.355210. Link pendek maps.app.goo.gl dibuka dulu di Google Maps, lalu salin koordinatnya.';

/// Angka untuk isian: 120 (bukan 120.0), 12.5.
String _numTxt(dynamic v) {
  final n = numOf(v);
  if (n == null || n.isNaN || n.isInfinite) return '';
  if (n == n.roundToDouble()) return n.round().toString();
  return n.toString();
}

Widget _gapCol(List<Widget> children, {double gap = 16}) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [for (var i = 0; i < children.length; i++) ...[if (i > 0) SizedBox(height: gap), children[i]]],
    );

// =====================================================================================
// LOKASI
// =====================================================================================

/// Data blok lokasi. Dimiliki layar (bukan widget), supaya titik tidak hilang saat
/// peta keluar dari layar atau pindah langkah.
class LocationController extends ChangeNotifier {
  LocationController({LatLngAcc? initial, this.address, this.locationName}) : cur = initial {
    if (initial != null) coord.text = coordStr(initial.lat, initial.lng);
  }

  /// Isian alamat & nama lokasi yang diisi otomatis dari titik (hanya bila masih kosong).
  final TextEditingController? address, locationName;
  final coord = TextEditingController();
  LatLngAcc? cur;
  String? error;
  GpsWatch? _gps;
  LatLngAcc? _best;
  bool _usedGps = false;
  Timer? _geo;
  bool _disposed = false;
  void Function(LatLngAcc)? _fly;

  String get raw => coord.text.trim();
  bool get searching => _gps != null;

  /// Titik yang berlaku sekarang (memperhitungkan isian koordinat yang belum dikonfirmasi).
  LatLngAcc? get point {
    final t = raw;
    if (t.isEmpty) return null;
    final c = cur;
    if (c != null && t == coordStr(c.lat, c.lng)) return c;
    final q = parseCoords(t);
    if (q == null) return null;
    if (c != null && (q.lat - c.lat).abs() < 1e-9 && (q.lng - c.lng).abs() < 1e-9) return c;
    return LatLngAcc(q.lat, q.lng);
  }

  void _set(LatLngAcc c, {bool fly = false, bool writeText = true}) {
    if (_disposed) return;
    cur = c;
    error = null;
    if (writeText) coord.text = coordStr(c.lat, c.lng);
    if (fly) _fly?.call(c);
    _autofill(c);
    _notify();
  }

  /// Ketuk peta: titik diisi manual.
  void tap(double lat, double lng) => _set(LatLngAcc(lat, lng));

  /// Isian koordinat diketik / ditempel.
  void typed(String v) {
    final t = v.trim();
    if (t.isEmpty) {
      cur = null;
      error = null;
      _notify();
      return;
    }
    final c = parseCoords(t);
    if (c != null) {
      _set(LatLngAcc(c.lat, c.lng), fly: true, writeText: false);
    } else if (error != null) {
      error = null;
      _notify();
    }
  }

  /// Isian koordinat selesai (keluar dari isian / tekan selesai).
  void commit() {
    if (_disposed) return;
    final t = raw;
    if (t.isEmpty) {
      if (cur != null || error != null) {
        cur = null;
        error = null;
        _notify();
      }
      return;
    }
    final c0 = cur;
    if (c0 != null && t == coordStr(c0.lat, c0.lng)) return;
    final c = parseCoords(t);
    if (c != null) {
      _set(LatLngAcc(c.lat, c.lng), fly: true);
    } else {
      error = _coordFormatErr;
      _notify();
    }
  }

  Future<void> toggleGps(BuildContext context) async {
    final running = _gps;
    if (running != null) {
      running.stop();
      return;
    }
    final w = GpsWatch((c) {
      _best = c;
      _set(c, fly: true);
    });
    _gps = w;
    _best = null;
    _notify();
    try {
      final c = await w.start();
      if (c != null) {
        _set(c, fly: true);
        if (context.mounted && !_disposed) toast(context, 'Titik terkunci, akurasi ±${(c.acc ?? 0).round()} m');
      }
    } catch (e) {
      if (context.mounted && !_disposed) toast(context, errMsg(e), kind: 'bad');
    }
    _gps = null;
    _usedGps = true;
    _notify();
  }

  void stop() => _gps?.stop();

  // Alamat & nama lokasi terisi otomatis dari titik (bila kolomnya masih kosong dan ada sinyal)
  void _autofill(LatLngAcc c) {
    _geo?.cancel();
    _geo = Timer(const Duration(milliseconds: 1500), () async {
      final a = address, l = locationName;
      if (a == null || l == null || _disposed) return;
      if (a.text.trim().isNotEmpty && l.text.trim().isNotEmpty) return;
      final r = await reverseGeocode(c.lat, c.lng);
      if (r == null || _disposed) return;
      if (a.text.trim().isEmpty) a.text = [r.road, r.desa, r.kecamatan, r.kabupaten].where((s) => s.isNotEmpty).join(', ');
      if (l.text.trim().isEmpty && r.desa.isNotEmpty) l.text = r.desa;
      _notify();
    });
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _gps?.stop();
    _geo?.cancel();
    _fly = null;
    coord.dispose();
    super.dispose();
  }
}

/// Peta (ketuk untuk memindah titik), tombol GPS, akurasi, dan isian tempel koordinat.
class LocationBlock extends StatefulWidget {
  const LocationBlock({super.key, required this.controller});
  final LocationController controller;
  @override
  State<LocationBlock> createState() => _LocationBlockState();
}

class _LocationBlockState extends State<LocationBlock> with AutomaticKeepAliveClientMixin<LocationBlock> {
  final _map = MapController();
  final _focus = FocusNode();
  bool _ready = false, _sat = false;

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    widget.controller._fly = _flyTo;
    _focus.addListener(_onFocus);
  }

  @override
  void didUpdateWidget(LocationBlock old) {
    super.didUpdateWidget(old);
    if (old.controller != widget.controller) {
      if (old.controller._fly == _flyTo) old.controller._fly = null;
      widget.controller._fly = _flyTo;
    }
  }

  @override
  void dispose() {
    if (widget.controller._fly == _flyTo) widget.controller._fly = null;
    _focus.removeListener(_onFocus);
    _focus.dispose();
    _map.dispose();
    super.dispose();
  }

  void _onFocus() {
    if (!_focus.hasFocus) widget.controller.commit();
  }

  void _flyTo(LatLngAcc c) {
    if (!_ready || !mounted) return;
    try {
      _map.move(LatLng(c.lat, c.lng), math.max(_map.camera.zoom, 17));
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return ListenableBuilder(listenable: widget.controller, builder: (context, _) => _content(context));
  }

  Widget _content(BuildContext context) {
    final ctl = widget.controller, p = context.pal;
    final c = ctl.cur;
    final best = ctl._best;
    final String label;
    final IconData ic;
    if (ctl.searching) {
      label = best == null ? 'Mencari sinyal GPS…' : 'Pakai titik ini (±${(best.acc ?? 0).round()} m)';
      ic = best == null ? Icons.gps_fixed : Icons.check;
    } else {
      label = ctl._usedGps ? 'Ambil ulang lokasi GPS' : 'Ambil lokasi GPS';
      ic = Icons.my_location;
    }
    return _gapCol(gap: 12, [
      SizedBox(
        height: 260,
        child: ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: Stack(children: [
            Positioned.fill(
              child: FlutterMap(
                mapController: _map,
                options: MapOptions(
                  initialCenter: c != null ? LatLng(c.lat, c.lng) : LatLng(slemanLat, slemanLng),
                  initialZoom: c != null ? 17 : 11,
                  maxZoom: 19,
                  interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
                  onMapReady: () => _ready = true,
                  onTap: (tapPosition, ll) => ctl.tap(ll.latitude, ll.longitude),
                ),
                children: [
                  TileLayer(urlTemplate: _sat ? _satUrl : _osmUrl, userAgentPackageName: 'com.efatagroup.ops', maxNativeZoom: 19),
                  if (c != null)
                    MarkerLayer(markers: [
                      Marker(
                        point: LatLng(c.lat, c.lng),
                        width: 40,
                        height: 40,
                        alignment: Alignment.topCenter,
                        child: const Icon(Icons.location_on, size: 40, color: Color(0xFFE53935)),
                      ),
                    ]),
                ],
              ),
            ),
            Positioned(
              top: 8,
              right: 8,
              child: Material(
                color: p.card,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: p.lineStrong)),
                child: InkWell(
                  borderRadius: BorderRadius.circular(12),
                  onTap: () => setState(() => _sat = !_sat),
                  child: Container(
                    constraints: const BoxConstraints(minHeight: 40),
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      Icon(_sat ? Icons.map_outlined : Icons.satellite_alt_outlined, size: 18, color: p.text),
                      const SizedBox(width: 6),
                      Text(_sat ? 'Peta' : 'Satelit', style: ts(context, 14, s: true)),
                    ]),
                  ),
                ),
              ),
            ),
            Positioned(
              right: 0,
              bottom: 0,
              child: Container(
                color: const Color(0xD9FFFFFF),
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                child: Text(_sat ? '© Esri' : '© OpenStreetMap', style: const TextStyle(fontSize: 11, color: Color(0xFF333333))),
              ),
            ),
          ]),
        ),
      ),
      Btn(label, icon: ic, onPressed: () => ctl.toggleGps(context)),
      _status(context, ctl),
      Field(
        'Atau tempel koordinat / link Google Maps',
        hint: 'Titik juga bisa dipindah dengan mengetuk peta.',
        child: TextField(
          controller: ctl.coord,
          focusNode: _focus,
          autocorrect: false,
          enableSuggestions: false,
          style: ts(context, 16),
          onChanged: ctl.typed,
          onSubmitted: (_) => ctl.commit(),
          decoration: const InputDecoration(hintText: '-7.716512, 110.355210'),
        ),
      ),
    ]);
  }

  Widget _status(BuildContext context, LocationController ctl) {
    final p = context.pal;
    final err = ctl.error;
    if (err != null) return Text(err, style: ts(context, 14, s: true, color: p.dark ? p.badInk : p.badFill));
    final c = ctl.cur;
    if (c == null) return Text('Titik lokasi belum ada.', style: ts(context, 16, color: p.text2));
    final acc = c.acc?.round();
    final k = acc == null || acc <= 10 ? 'ok' : acc <= 30 ? 'warn' : 'bad';
    final word = acc == null
        ? 'Diisi manual'
        : acc <= 10
            ? 'Akurat ±$acc m'
            : acc <= 30
                ? 'Cukup ±$acc m'
                : 'Kurang akurat ±$acc m';
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Wrap(spacing: 10, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
        Text(coordStr(c.lat, c.lng), style: ts(context, 16, b: true).copyWith(fontFamily: 'monospace')),
        Pill(k, word),
      ]),
      if (acc != null && acc > 30)
        Padding(
          padding: const EdgeInsets.only(top: 4),
          child: Text('Tunggu sebentar atau pindah ke tempat terbuka.', style: ts(context, 14, color: p.text2)),
        ),
    ]);
  }
}

// =====================================================================================
// ISIAN PROYEK & DOKUMENTASI
// =====================================================================================

/// Isian data proyek (projectFields) + pengaturan dokumentasi foto (docFields).
class ProjectFormController extends ChangeNotifier {
  ProjectFormController(Rec p, {bool staTouched = false})
      : name = TextEditingController(text: txt(p['name'])),
        workType = TextEditingController(text: txt(p['work_type'])),
        clientName = TextEditingController(text: txt(p['client_name'])),
        clientPhone = TextEditingController(text: txt(p['client_phone'])),
        address = TextEditingController(text: txt(p['address'])),
        locationName = TextEditingController(text: txt(p['location_name'])),
        length = TextEditingController(text: _numTxt(p['length_m'])),
        width = TextEditingController(text: _numTxt(p['width_m'])),
        area = TextEditingController(text: _numTxt(p['area_m2'])),
        notes = TextEditingController(text: txt(p['notes'])),
        staStart = TextEditingController(text: fmtSta(p['sta_start_m'])),
        staInterval = TextEditingController(text: _numTxt((dbl(p['sta_interval_m']) ?? 0) != 0 ? dbl(p['sta_interval_m']) : 25)),
        milestones = {...milestonesOf(p)},
        company = companies.contains(p['company']) ? txt(p['company']) : companies.first,
        staEnabled = isTrue(p['sta_enabled']),
        _staTouched = staTouched,
        _areaTouched = p['area_m2'] != null && (dbl(p['length_m']) ?? 0) * (dbl(p['width_m']) ?? 0) != dbl(p['area_m2']);

  final TextEditingController name, workType, clientName, clientPhone, address, locationName, length, width, area, notes;
  final TextEditingController staStart, staInterval;
  final Set<int> milestones;
  String company;
  bool staEnabled;
  bool _staTouched, _areaTouched;

  void setCompany(String v) {
    company = v;
    notifyListeners();
  }

  /// Jenis pekerjaan memanjang: foto per STA otomatis aktif (sampai kotaknya disentuh).
  void onWorkType(String v) {
    if (_staTouched) return;
    final en = linearTypes.contains(v.trim());
    if (en != staEnabled) {
      staEnabled = en;
      notifyListeners();
    }
  }

  void setSta(bool v) {
    _staTouched = true;
    staEnabled = v;
    notifyListeners();
  }

  /// Panjang / lebar berubah: luas dihitung otomatis bila belum diisi sendiri.
  void onSize() {
    final l = toNum(length.text), w = toNum(width.text);
    if (!_areaTouched && l != null && w != null) area.text = _numTxt((l * w * 100).round() / 100);
    notifyListeners();
  }

  void onArea(String v) => _areaTouched = v != '';

  void toggleMilestone(int m) {
    if (!milestones.remove(m)) milestones.add(m);
    notifyListeners();
  }

  void changed() => notifyListeners();

  String docSummary() {
    if (!staEnabled) return 'Foto wajib dicatat untuk seluruh proyek, tanpa titik STA.';
    final s = parseSta(staStart.text) ?? 0;
    final st = toNum(staInterval.text);
    final step = (st == null || st == 0) ? 25 : st;
    final len = toNum(length.text);
    if (!(len != null && len > 0)) return 'Isi panjang pekerjaan supaya titik STA bisa dibuat.';
    final pts = staPoints({'sta_enabled': true, 'sta_start_m': s, 'sta_interval_m': step, 'length_m': len});
    return '${pts.length} titik: STA ${fmtSta(pts.first)} s.d. ${fmtSta(pts.last)}, tiap ${numStr(step)} m.';
  }

  Rec readProject() {
    String? opt(TextEditingController c) {
      final t = c.text.trim();
      return t.isEmpty ? null : t;
    }

    return {
      'name': name.text.trim(),
      'work_type': opt(workType),
      'company': company,
      'client_name': opt(clientName),
      'client_phone': opt(clientPhone),
      'address': opt(address),
      'location_name': opt(locationName),
      'length_m': toNum(length.text),
      'width_m': toNum(width.text),
      'area_m2': toNum(area.text),
      'notes': opt(notes),
    };
  }

  ({Rec? data, String? error}) readDoc() {
    final en = staEnabled;
    final step = toNum(staInterval.text);
    final start = parseSta(staStart.text);
    final len = toNum(length.text);
    if (en && !(step != null && step > 0)) return (data: null, error: 'Jarak titik STA harus lebih dari 0 m.');
    if (en && start == null) return (data: null, error: 'STA awal belum benar. Contoh: 0+000.');
    if (en && !(len != null && len > 0)) return (data: null, error: 'Isi panjang pekerjaan untuk membuat titik STA.');
    return (
      data: <String, dynamic>{
        'sta_enabled': en,
        'sta_start_m': start ?? 0,
        'sta_interval_m': (step == null || step == 0) ? 25 : step,
        'photo_milestones': [for (final m in milestoneChoices) if (milestones.contains(m)) m],
      },
      error: null,
    );
  }

  @override
  void dispose() {
    for (final c in [name, workType, clientName, clientPhone, address, locationName, length, width, area, notes, staStart, staInterval]) {
      c.dispose();
    }
    super.dispose();
  }
}

/// Isian proyek dan klien.
class ProjectFieldsForm extends StatelessWidget {
  const ProjectFieldsForm(this.ctl, {super.key});
  final ProjectFormController ctl;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: ctl,
        builder: (context, _) {
          const dec = TextInputType.numberWithOptions(decimal: true);
          return _gapCol([
            Field('Nama proyek', child: Input(controller: ctl.name, hint: 'Talud saluran irigasi Sumberadi')),
            Field('Jenis pekerjaan',
                child: SuggestInput(controller: ctl.workType, options: workTypes, hint: 'Pilih atau ketik', onChanged: ctl.onWorkType)),
            Field('Perusahaan pelaksana',
                child: Select<String>(value: ctl.company, items: [for (final c in companies) (c, c)], onChanged: ctl.setCompany)),
            Field('Nama klien', child: Input(controller: ctl.clientName, hint: 'Bp. Hartono')),
            Field('No. HP klien', child: Input(controller: ctl.clientPhone, hint: '0812 3456 7890', keyboard: TextInputType.phone)),
            Field('Alamat', child: Input(controller: ctl.address, hint: 'Jl. Kaliurang km 9, Ngaglik, Sleman', lines: 2)),
            Field('Nama lokasi (dusun/desa)',
                hint: 'Dicetak di cap foto. Terisi otomatis dari titik GPS bila ada sinyal.',
                child: Input(controller: ctl.locationName, hint: 'Balerante')),
            Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Expanded(child: Field('Panjang (m)', child: Input(controller: ctl.length, keyboard: dec, onChanged: (_) => ctl.onSize()))),
                const SizedBox(width: 8),
                Expanded(child: Field('Lebar (m)', child: Input(controller: ctl.width, keyboard: dec, onChanged: (_) => ctl.onSize()))),
                const SizedBox(width: 8),
                Expanded(child: Field('Luas (m²)', child: Input(controller: ctl.area, keyboard: dec, onChanged: ctl.onArea))),
              ]),
              const SizedBox(height: 4),
              Text('Luas terisi otomatis dari panjang × lebar.', style: ts(context, 14, color: context.pal.text2)),
            ]),
            Field('Catatan survei (boleh kosong)',
                child: Input(controller: ctl.notes, hint: 'Kondisi lahan, akses alat berat, permintaan khusus klien', lines: 3)),
          ]);
        },
      );
}

/// Pengaturan dokumentasi foto: per STA (pekerjaan memanjang) dan tahap foto wajib.
class DocFieldsForm extends StatelessWidget {
  const DocFieldsForm(this.ctl, {super.key});
  final ProjectFormController ctl;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: ctl,
        builder: (context, _) {
          final p = context.pal;
          return _gapCol([
            InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: () => ctl.setSta(!ctl.staEnabled),
              child: Container(
                constraints: const BoxConstraints(minHeight: 56),
                child: Row(children: [
                  Checkbox(value: ctl.staEnabled, onChanged: (v) => ctl.setSta(v ?? false)),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('Foto per titik STA', style: ts(context, 16, b: true)),
                      Text('Untuk pekerjaan memanjang: jalan, talud, saluran', style: ts(context, 14, color: p.text2)),
                    ]),
                  ),
                ]),
              ),
            ),
            if (ctl.staEnabled)
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Expanded(child: Field('STA awal', child: Input(controller: ctl.staStart, hint: '0+000', onChanged: (_) => ctl.changed()))),
                const SizedBox(width: 12),
                Expanded(
                  child: Field('Jarak titik (m)',
                      child: Input(
                          controller: ctl.staInterval,
                          keyboard: const TextInputType.numberWithOptions(decimal: true),
                          onChanged: (_) => ctl.changed())),
                ),
              ]),
            Text(ctl.docSummary(), style: ts(context, 14, color: p.text2)),
            Field(
              'Foto wajib di tahap progres',
              hint: 'Kosongkan semua bila proyek ini tidak butuh dokumentasi wajib.',
              child: ChoiceRow(wrap: true, children: [
                for (final m in milestoneChoices) Choice('$m%', selected: ctl.milestones.contains(m), onTap: () => ctl.toggleMilestone(m)),
              ]),
            ),
          ]);
        },
      );
}

void _scrollTop(BuildContext context) {
  WidgetsBinding.instance.addPostFrameCallback((_) {
    if (!context.mounted) return;
    final sc = PrimaryScrollController.maybeOf(context);
    if (sc == null) return;
    for (final pos in sc.positions.toList()) {
      try {
        pos.jumpTo(0);
      } catch (_) {}
    }
  });
}

// =====================================================================================
// SURVEI LOKASI BARU
// =====================================================================================
class SurveyScreen extends StatefulWidget {
  const SurveyScreen({super.key});
  @override
  State<SurveyScreen> createState() => _SurveyScreenState();
}

class _SurveyScreenState extends State<SurveyScreen> {
  static const _steps = ['Lokasi', 'Proyek dan klien', 'Foto awal'];
  late final ProjectFormController _form;
  late final LocationController _loc;
  late final PhotoPickerController _ctl;
  int _step = 0;
  String? _err;
  bool _busy = false;
  String _busyText = 'Menyimpan…';

  @override
  void initState() {
    super.initState();
    _form = ProjectFormController({'company': companies.first, 'sta_enabled': false, 'photo_milestones': defaultMilestones});
    _loc = LocationController(address: _form.address, locationName: _form.locationName);
    // Pratinjau cap foto awal: titik survei + alamat/nama lokasi dari langkah 2
    _ctl = PhotoPickerController(stamp: () {
      final c = _loc.point;
      final draft = <String, dynamic>{..._form.readProject(), 'lat': c?.lat, 'lng': c?.lng};
      return StampCtx(draft, stampLastLine('sebelum', ''), pos: c == null ? null : LatLngAcc(c.lat, c.lng), fixedPos: true);
    });
  }

  @override
  void dispose() {
    _ctl.dispose();
    _loc.dispose();
    _form.dispose();
    super.dispose();
  }

  void _go(int step) {
    setState(() {
      _step = step;
      _err = null;
    });
    if (step == 2) _ctl.refresh(); // alamat/nama lokasi mungkin diubah di langkah 2
    _scrollTop(context);
  }

  Future<void> _next() async {
    FocusScope.of(context).unfocus();
    if (_step == 0) {
      _loc.commit();
      if (_loc.raw.isNotEmpty && parseCoords(_loc.raw) == null) {
        setState(() => _err = 'Koordinat belum benar. Perbaiki atau kosongkan.');
        return;
      }
      _loc.stop();
      _go(1);
      return;
    }
    if (_step == 1) {
      if (_form.name.text.trim().isEmpty) {
        setState(() => _err = 'Isi nama proyek dulu.');
        return;
      }
      final dv = _form.readDoc();
      if (dv.error != null) {
        setState(() => _err = dv.error);
        return;
      }
      _go(2);
      return;
    }
    await _save();
  }

  Future<void> _save() async {
    final dv = _form.readDoc();
    if (dv.error != null || dv.data == null) {
      setState(() => _err = dv.error);
      return;
    }
    setState(() {
      _busy = true;
      _busyText = 'Menyimpan…';
      _err = null;
    });
    try {
      // Cap foto disiapkan dulu, supaya proyek tidak tercatat dua kali bila foto gagal diproses
      final photos = _ctl.isEmpty
          ? const <StampedPhoto>[]
          : await _ctl.finalize(onProgress: (i, n) {
              if (mounted) setState(() => _busyText = 'Memproses foto $i dari $n…');
            });
      final c = _loc.point;
      final acc = c?.acc;
      final data = <String, dynamic>{
        ..._form.readProject(),
        ...dv.data!,
        'lat': c?.lat,
        'lng': c?.lng,
        'gps_accuracy': acc != null ? (acc * 10).round() / 10 : null,
        'status': 'survei',
      };
      final pid = await Store.I.createProject(data);
      if (photos.isNotEmpty) await savePhotos({...data, 'id': pid}, photos, 'sebelum', '');
      if (!mounted) return;
      savedToast(context, 'Survei');
      showFromShell(context, ProjectDetailScreen(id: pid));
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _err = errMsg(e);
        _busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!Store.I.canSurvey) {
      return AppPage(children: [
        EmptyState(
          icon: Icons.place_outlined,
          title: 'Survei dicatat oleh admin',
          action: Btn('Kembali', onPressed: () => Navigator.pop(context)),
        ),
      ]);
    }
    return PopScope(
      canPop: _step == 0 && !_busy,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && _step > 0 && !_busy) _go(_step - 1);
      },
      child: ListenableBuilder(
        listenable: _loc,
        builder: (context, _) {
          final noPoint = _loc.point == null;
          final nextLabel = _busy
              ? _busyText
              : _step == 2
                  ? 'Simpan survei'
                  : (_step == 0 && noPoint ? 'Lanjut tanpa titik' : 'Lanjut');
          return AppPage(children: [
            const H1('Survei lokasi baru'),
            _StepBar(steps: _steps, current: _step),
            if (_step == 0) LocationBlock(controller: _loc),
            if (_step == 1) ...[
              ProjectFieldsForm(_form),
              AppCard(children: [Text('Dokumentasi foto', style: ts(context, 18, b: true)), DocFieldsForm(_form)]),
            ],
            if (_step == 2) ...[
              Text('Foto kondisi lahan sebelum pekerjaan. Foto otomatis diberi cap tanggal, jam, alamat, dan peta kecil.', style: ts(context, 16)),
              PhotoPickerField(_ctl),
            ],
            if (_err != null) ErrText(_err),
            _gapCol(gap: 12, [
              Btn(nextLabel, busy: _busy, trailing: _step == 2 || _busy ? null : Icons.arrow_forward, onPressed: _next),
              if (_step > 0) Btn('Kembali', kind: BtnKind.outline, onPressed: _busy ? null : () => _go(_step - 1)),
            ]),
          ]);
        },
      ),
    );
  }
}

/// Penanda langkah: 1. Lokasi · 2. Proyek dan klien · 3. Foto awal
class _StepBar extends StatelessWidget {
  const _StepBar({required this.steps, required this.current});
  final List<String> steps;
  final int current;
  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      for (var i = 0; i < steps.length; i++) ...[
        if (i > 0) const SizedBox(width: 8),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Container(
              height: 6,
              decoration: BoxDecoration(color: i <= current ? p.accent : p.tint, borderRadius: BorderRadius.circular(999)),
            ),
            const SizedBox(height: 6),
            Row(children: [
              if (i < current) ...[Icon(Icons.check, size: 16, color: p.accent), const SizedBox(width: 2)],
              Expanded(
                child: Text('${i + 1}. ${steps[i]}',
                    style: ts(context, 14, b: i == current, color: i == current ? p.text : p.text2), maxLines: 2, overflow: TextOverflow.ellipsis),
              ),
            ]),
          ]),
        ),
      ],
    ]);
  }
}

// =====================================================================================
// UBAH DATA PROYEK (admin)
// =====================================================================================
class EditProjectScreen extends StatefulWidget {
  const EditProjectScreen({super.key, required this.id});
  final String id;
  @override
  State<EditProjectScreen> createState() => _EditProjectScreenState();
}

class _EditProjectScreenState extends State<EditProjectScreen> {
  ProjectFormController? _form;
  LocationController? _loc;
  final _contract = TextEditingController();
  String? _start, _target;
  String? _err;
  bool _busy = false;

  /// Isian diisi sekali dari data proyek (perubahan data di belakang tidak menimpa ketikan).
  void _init(Rec p) {
    final form = ProjectFormController(p, staTouched: true);
    _form = form;
    final loc0 = hasCoord(p) ? LatLngAcc(dbl(p['lat'])!, dbl(p['lng'])!, dbl(p['gps_accuracy'])) : null;
    _loc = LocationController(initial: loc0, address: form.address, locationName: form.locationName);
    final contract = Store.I.contractOf(widget.id);
    _contract.text = fmtThousands(contract);
    final sd = txt(p['start_date']), td = txt(p['target_date']);
    _start = sd.isEmpty ? null : (sd.length > 10 ? sd.substring(0, 10) : sd);
    _target = td.isEmpty ? null : (td.length > 10 ? td.substring(0, 10) : td);
  }

  @override
  void dispose() {
    _loc?.dispose();
    _form?.dispose();
    _contract.dispose();
    super.dispose();
  }

  void _fmtContract(String v) {
    final n = digits(v);
    final t = n == 0 ? '' : fmtThousands(n);
    if (t != v) _contract.value = TextEditingValue(text: t, selection: TextSelection.collapsed(offset: t.length));
  }

  Future<void> _save() async {
    final form = _form, loc = _loc;
    if (form == null || loc == null) return;
    FocusScope.of(context).unfocus();
    loc.stop();
    setState(() => _err = null);
    final d = form.readProject();
    if (txt(d['name']).isEmpty) {
      setState(() => _err = 'Isi nama proyek dulu.');
      return;
    }
    if (loc.raw.isNotEmpty && parseCoords(loc.raw) == null) {
      setState(() => _err = 'Koordinat belum benar. Perbaiki atau kosongkan.');
      return;
    }
    final dv = form.readDoc();
    if (dv.error != null || dv.data == null) {
      setState(() => _err = dv.error);
      return;
    }
    d.addAll(dv.data!);
    final sd = _start, td = _target;
    if (sd != null && td != null && td.compareTo(sd) < 0) {
      setState(() => _err = 'Target selesai tidak boleh sebelum tanggal mulai.');
      return;
    }
    final c = loc.point;
    final acc = c?.acc;
    d.addAll({
      'lat': c?.lat,
      'lng': c?.lng,
      'gps_accuracy': acc != null ? (acc * 10).round() / 10 : null,
      'start_date': sd,
      'target_date': td,
    });
    setState(() => _busy = true);
    try {
      await Store.I.updateProject(widget.id, d, {'contract_value': digits(_contract.text)});
      if (!mounted) return;
      savedToast(context, 'Perubahan');
      Navigator.pop(context);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _err = errMsg(e);
        _busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Store.I,
        builder: (context, _) {
          final s = Store.I;
          final p = s.project(widget.id);
          if (!s.canEditProject) {
            return AppPage(children: [
              EmptyState(
                icon: Icons.lock_outline,
                title: 'Data proyek diubah oleh admin',
                action: Btn('Kembali', onPressed: () => Navigator.pop(context)),
              ),
            ]);
          }
          if (p == null && _form == null) {
            return AppPage(children: [
              EmptyState(
                icon: Icons.list_alt_outlined,
                title: 'Proyek tidak ditemukan',
                action: Btn('Ke daftar proyek', onPressed: () => Nav.go(context, 'proyek')),
              ),
            ]);
          }
          if (_form == null && p != null) _init(p);
          final form = _form!, loc = _loc!;
          return AppPage(title: txt(p?['name']), children: [
            const H1('Ubah data proyek'),
            AppCard(children: [Text('Lokasi', style: ts(context, 18, b: true)), LocationBlock(controller: loc)]),
            AppCard(children: [Text('Proyek dan klien', style: ts(context, 18, b: true)), ProjectFieldsForm(form)]),
            AppCard(children: [Text('Dokumentasi foto', style: ts(context, 18, b: true)), DocFieldsForm(form)]),
            AppCard(children: [
              Text('Anggaran dan jadwal', style: ts(context, 18, b: true)),
              Field(
                'Anggaran total proyek',
                hint: 'Sama dengan nilai kontrak dari klien. Tidak terlihat oleh mandor.',
                child: Input(controller: _contract, prefix: 'Rp', hint: '0', keyboard: TextInputType.number, onChanged: _fmtContract),
              ),
              Field('Tanggal mulai', child: DateInput(value: _start, allowEmpty: true, onChanged: (v) => setState(() => _start = v))),
              Field('Target selesai', child: DateInput(value: _target, allowEmpty: true, onChanged: (v) => setState(() => _target = v))),
            ]),
            if (_err != null) ErrText(_err),
            _gapCol(gap: 12, [
              Btn(_busy ? 'Menyimpan…' : 'Simpan perubahan', busy: _busy, onPressed: _save),
              Btn('Batal', kind: BtnKind.outline, onPressed: _busy ? null : () => Navigator.pop(context)),
            ]),
          ]);
        },
      );
}
