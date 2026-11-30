// KAMERA EFATA: kamera di dalam aplikasi (selalu kamera belakang) dengan cap yang tampil
// langsung di layar, seperti aplikasi Timestamp Camera.
// - Pilihan STA ◀ ▶ dan tahap % di atas tombol jepret; bisa memotret beruntun sambil ganti STA.
// - Ketuk cap untuk mengubah alamat, nama lokasi, baris keterangan, dan tampil/sembunyi peta kecil
//   (disimpan per proyek di HP ini).
// - Mode simpan: tiap foto langsung masuk antrean. Mode ambil: foto dikembalikan ke formulir.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../config.dart';
import '../data/store.dart';
import '../logic/format.dart';
import '../logic/rules.dart';
import '../services/geocode.dart';
import '../services/gps.dart';
import '../services/stamp.dart';
import 'photo_picker.dart';
import 'theme.dart';
import 'widgets.dart';

class CamConfig {
  const CamConfig({this.project, this.save = false, this.fixedLast, this.fixedPos, this.sta, this.milestone, this.single = false, this.title});
  final Rec? project; // boleh draft (survei) atau null (pembelian umum)
  final bool save; // true: tiap foto langsung disimpan ke antrean proyek
  final String? fixedLast; // baris terakhir tetap (struk, laporan, survei): tanpa pilihan STA/%
  final LatLngAcc? fixedPos; // titik cap tetap (titik survei)
  final double? sta;
  final int? milestone;
  final bool single; // satu foto lalu kembali (struk)
  final String? title;
}

/// Buka kamera dan simpan setiap foto langsung ke proyek (Tambah foto, Foto dokumentasi).
Future<void> openCamera(BuildContext context, Rec project, {double? sta, int? milestone}) => Navigator.of(context).push(
    MaterialPageRoute(builder: (_) => StampCamera(CamConfig(project: project, save: true, sta: sta, milestone: milestone))));

/// Buka kamera dan kembalikan foto bercap ke formulir (laporan, komplain, struk, survei).
Future<List<StampedPhoto>> takeWithCamera(BuildContext context, CamConfig cfg) async {
  final r = await Navigator.of(context).push<List<StampedPhoto>>(MaterialPageRoute(builder: (_) => StampCamera(cfg)));
  return r ?? const [];
}

/// Pengaturan cap per proyek (disimpan di HP).
class _StampPrefs {
  List<String>? addr; // null = otomatis dari GPS
  String? loc; // null = nama lokasi proyek
  String extra = '';
  bool map = true;

  Map<String, dynamic> toJson() => {'addr': addr, 'loc': loc, 'extra': extra, 'map': map};
  static _StampPrefs fromJson(Map m) => _StampPrefs()
    ..addr = (m['addr'] as List?)?.map((e) => '$e').toList()
    ..loc = m['loc'] as String?
    ..extra = '${m['extra'] ?? ''}'
    ..map = m['map'] != false;
}

class StampCamera extends StatefulWidget {
  const StampCamera(this.cfg, {super.key});
  final CamConfig cfg;
  @override
  State<StampCamera> createState() => _StampCameraState();
}

class _StampCameraState extends State<StampCamera> with WidgetsBindingObserver {
  CameraController? _cam;
  String? _camErr;
  FlashMode _flash = FlashMode.off;

  LatLngAcc? _pos;
  StreamSubscription<Position>? _gps;
  Addr? _addr;
  LatLngAcc? _addrAt;
  ui.Image? _mapImg;
  LatLngAcc? _mapAt;

  _StampPrefs _prefs = _StampPrefs();
  bool _land = false; // foto mendatar (diingat di HP)

  Future<void> _loadLand() async {
    final sp = await SharedPreferences.getInstance();
    if (sp.getBool('efata_cam_land') == true && mounted) _setLand(true, save: false);
  }

  /// Tegak / Mendatar: layar & hasil foto dikunci ke arah itu (tidak bergantung putar-otomatis HP).
  Future<void> _setLand(bool v, {bool save = true}) async {
    setState(() => _land = v);
    await SystemChrome.setPreferredOrientations([v ? DeviceOrientation.landscapeLeft : DeviceOrientation.portraitUp]);
    try {
      await _cam?.lockCaptureOrientation(v ? DeviceOrientation.landscapeLeft : DeviceOrientation.portraitUp);
    } catch (_) {}
    if (save) {
      final sp = await SharedPreferences.getInstance();
      await sp.setBool('efata_cam_land', v);
    }
  }
  double? _sta;
  int? _m;

  final List<StampedPhoto> _shots = [];
  int _busy = 0;
  Future<void> _queue = Future.value();
  Timer? _tick;

  CamConfig get cfg => widget.cfg;
  Rec? get project => cfg.project;
  String get _prefKey => 'efata_stamp_${txt(project?['id']).isEmpty ? 'umum' : txt(project?['id'])}';
  bool get _stageUi => cfg.fixedLast == null && project != null;
  List<double?> get _pts => project == null ? const [null] : staPoints(project!);
  bool get _staOn => _stageUi && _pts.first != null;
  List<int> get _ms {
    final m = project == null ? <int>[] : milestonesOf(project!);
    return m.isEmpty ? List<int>.from(defaultMilestones) : m;
  }

  String get _defPhase {
    final st = txt(project?['status']);
    return ['survei', 'penawaran'].contains(st) ? 'sebelum' : st == 'selesai' ? 'sesudah' : 'progres';
  }

  String get _phase => _m == null ? _defPhase : _m == 0 ? 'sebelum' : _m == 100 ? 'sesudah' : 'progres';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
    _loadLand();
    if (_staOn) {
      final pts = _pts;
      _sta = cfg.sta == null ? pts.first : pts.reduce((b, c) => (c! - cfg.sta!).abs() < (b! - cfg.sta!).abs() ? c : b);
    }
    if (_stageUi) {
      _m = cfg.milestone ?? _nextMissing();
    }
    _loadPrefs();
    _initCam();
    _startGps();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  /// Tahap pertama yang belum ada fotonya di STA ini (supaya langsung siap difoto).
  int? _nextMissing() {
    final p = project;
    if (p == null || txt(p['id']).isEmpty) return null;
    final doc = Store.I.docOf(p);
    for (final m in _ms) {
      final c = doc.cells[cellKey(_sta, m)];
      if (c != null && c.photos.isEmpty) return m;
    }
    return null;
  }

  Future<void> _loadPrefs() async {
    try {
      final sp = await SharedPreferences.getInstance();
      final s = sp.getString(_prefKey);
      if (s != null && mounted) setState(() => _prefs = _StampPrefs.fromJson(jsonDecode(s) as Map));
    } catch (_) {}
  }

  Future<void> _savePrefs() async {
    final sp = await SharedPreferences.getInstance();
    await sp.setString(_prefKey, jsonEncode(_prefs.toJson()));
  }

  Future<void> _initCam() async {
    try {
      final cams = await availableCameras();
      if (cams.isEmpty) throw Exception('Kamera tidak ditemukan');
      final back = cams.firstWhere((c) => c.lensDirection == CameraLensDirection.back, orElse: () => cams.first);
      final c = CameraController(back, ResolutionPreset.veryHigh, enableAudio: false, imageFormatGroup: ImageFormatGroup.jpeg);
      await c.initialize();
      // Hasil foto mengikuti pilihan Tegak/Mendatar, bukan posisi HP
      try {
        await c.lockCaptureOrientation(_land ? DeviceOrientation.landscapeLeft : DeviceOrientation.portraitUp);
      } catch (_) {}
      await c.setFlashMode(_flash);
      if (!mounted) {
        await c.dispose();
        return;
      }
      setState(() {
        _cam = c;
        _camErr = null;
      });
    } on CameraException catch (e) {
      setState(() => _camErr = e.code.contains('Denied') ? 'Izin kamera ditolak. Buka Pengaturan HP → Aplikasi → Efata Ops → Izin → Kamera.' : 'Kamera tidak bisa dibuka (${e.description ?? e.code}).');
    } catch (e) {
      setState(() => _camErr = 'Kamera tidak bisa dibuka. $e');
    }
  }

  Future<void> _startGps() async {
    if (cfg.fixedPos != null) {
      _onPos(cfg.fixedPos!);
      return;
    }
    final err = await Gps.ensure();
    if (err != null) return;
    try {
      final last = await Geolocator.getLastKnownPosition();
      if (last != null && DateTime.now().difference(last.timestamp) < const Duration(minutes: 5)) {
        _onPos(LatLngAcc(last.latitude, last.longitude, last.accuracy));
      }
    } catch (_) {}
    _gps = Geolocator.getPositionStream(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, distanceFilter: 2)).listen(
      (p) => _onPos(LatLngAcc(p.latitude, p.longitude, p.accuracy)),
      onError: (_) {},
    );
  }

  void _onPos(LatLngAcc c) {
    if (!mounted) return;
    setState(() => _pos = c);
    // alamat diperbarui bila pindah > 25 m (hasil juga disimpan di HP)
    if (_addrAt == null || distM(_addrAt!.lat, _addrAt!.lng, c.lat, c.lng) > 25) {
      _addrAt = c;
      reverseGeocode(c.lat, c.lng).then((a) {
        if (a != null && mounted) setState(() => _addr = a);
      });
    }
    _refreshMap();
  }

  LatLngAcc? get _stampAt {
    if (cfg.fixedPos != null) return cfg.fixedPos;
    if (_pos != null) return _pos;
    final p = project;
    return p != null && hasCoord(p) ? LatLngAcc(dbl(p['lat'])!, dbl(p['lng'])!) : null;
  }

  Future<void> _refreshMap() async {
    final at = _stampAt;
    if (at == null || !_prefs.map) return;
    if (_mapAt != null && distM(_mapAt!.lat, _mapAt!.lng, at.lat, at.lng) < 15) return;
    _mapAt = at;
    final img = await miniMap(at.lat, at.lng, 240);
    if (img != null && mounted) setState(() => _mapImg = img);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    final c = _cam;
    if (c == null || !c.value.isInitialized) return;
    if (s == AppLifecycleState.inactive) {
      _cam = null;
      c.dispose();
      if (mounted) setState(() {});
    } else if (s == AppLifecycleState.resumed) {
      _initCam();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    SystemChrome.setPreferredOrientations([]);
    _tick?.cancel();
    _gps?.cancel();
    _cam?.dispose();
    super.dispose();
  }

  // ------------------------------------------------------------ isi cap
  String get _lastLine {
    if (cfg.fixedLast != null) return cfg.fixedLast!;
    if (_m != null) return stampLastLine('', '', staM: _staOn ? _sta : null, milestone: _m);
    final ph = phases[_defPhase] ?? '';
    return _staOn && _sta != null ? 'STA ${fmtSta(_sta)} · $ph' : ph;
  }

  List<String> get _addrLines {
    if (_prefs.addr != null) return _prefs.addr!;
    if (_addr != null && _addr!.lines.isNotEmpty) return _addr!.lines;
    final a = txt(project?['address']);
    return a.isEmpty ? const [] : a.split(',').map((s) => s.trim()).where((s) => s.isNotEmpty).take(5).toList();
  }

  String get _locName => _prefs.loc ?? txt(project?['location_name']);

  List<String> _lines(DateTime when) {
    final out = [stampTime(when)];
    for (final l in _addrLines) {
      if (l.isNotEmpty && !out.contains(l)) out.add(l);
    }
    if (_locName.isNotEmpty && !out.contains(_locName)) out.add(_locName);
    if (_prefs.extra.trim().isNotEmpty) out.add(_prefs.extra.trim());
    if (_lastLine.isNotEmpty) out.add(_lastLine);
    return out;
  }

  // ------------------------------------------------------------ memotret
  Future<void> _shoot() async {
    final c = _cam;
    if (c == null || !c.value.isInitialized || c.value.isTakingPicture) return;
    if (_busy > 0 || _confirm != null) return; // satu foto per sesi: tunggu konfirmasi
    HapticFeedback.mediumImpact();
    final when = DateTime.now();
    try {
      final f = await c.takePicture();
      _process(f, when, 'kamera');
    } catch (e) {
      if (mounted) toast(context, 'Gagal memotret. Coba lagi.', kind: 'bad');
    }
  }

  Future<void> _gallery() async {
    final picker = ImagePicker();
    if (_busy > 0 || _confirm != null) return;
    final list = [await picker.pickImage(source: ImageSource.gallery, maxWidth: 1600, maxHeight: 1600, imageQuality: 92)].whereType<XFile>().toList();
    for (final f in list) {
      var when = DateTime.now();
      try {
        final m = await f.lastModified();
        if (DateTime.now().difference(m) < const Duration(days: 7)) when = m;
      } catch (_) {}
      _process(f, when, 'galeri');
    }
  }

  /// Foto yang menunggu konfirmasi (Simpan / Ulangi) beserta isinya saat dipotret.
  ({StampedPhoto shot, String phase, String caption, double? staM, int? m, String label})? _confirm;
  bool _saving = false;

  /// Beri cap, lalu tampilkan halaman konfirmasi.
  void _process(XFile f, DateTime when, String source) {
    final lines = _lines(when);
    final at = _stampAt;
    final pos = cfg.fixedPos ?? _pos;
    final showMap = _prefs.map;
    final staM = _staOn ? _sta : null;
    final m = _stageUi ? _m : null;
    final phase = _phase;
    final caption = _prefs.extra.trim();
    final label = _lastLine;
    setState(() => _busy++);
    _queue = _queue.then((_) async {
      try {
        final raw = await f.readAsBytes();
        final (jpg, thumb) = await stampPhoto(raw, StampData(lines, at, showMap: showMap));
        final shot = StampedPhoto(jpg, thumb, pos, when, source);
        if (mounted) setState(() => _confirm = (shot: shot, phase: phase, caption: caption, staM: staM, m: m, label: label));
        if (source == 'kamera') {
          try {
            await File(f.path).delete();
          } catch (_) {}
        }
      } catch (e) {
        if (mounted) toast(context, 'Foto gagal diproses: $e', kind: 'bad');
      } finally {
        if (mounted) setState(() => _busy--);
      }
    });
  }

  /// Simpan foto yang dikonfirmasi lalu kembali ke halaman sebelumnya.
  Future<void> _accept() async {
    final c = _confirm;
    if (c == null || _saving) return;
    setState(() => _saving = true);
    try {
      if (cfg.save && project != null) {
        await savePhotos(project!, [c.shot], c.phase, c.caption, staM: c.staM, milestone: c.m);
        if (mounted) savedToast(context, 'Foto');
      }
      _shots.add(c.shot);
      if (mounted) Navigator.of(context).pop(List<StampedPhoto>.from(_shots));
    } catch (e) {
      if (mounted) {
        setState(() => _saving = false);
        errorToast(context, e);
      }
    }
  }

  Future<void> _close() async {
    if (_confirm != null) {
      setState(() => _confirm = null); // tombol kembali di halaman konfirmasi = ulangi
      return;
    }
    if (_busy > 0) await _queue;
    if (!mounted) return;
    Navigator.of(context).pop(List<StampedPhoto>.from(_shots));
  }

  /// Halaman konfirmasi: foto bercap persis seperti yang akan tersimpan.
  Widget _confirmView() {
    final c = _confirm!;
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
        child: Row(children: [
          Expanded(child: Text('Periksa foto', style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800))),
          if (c.label.isNotEmpty) Text(c.label, style: const TextStyle(color: Colors.white70, fontSize: 16, fontWeight: FontWeight.w600)),
        ]),
      ),
      Expanded(child: InteractiveViewer(maxScale: 5, child: Center(child: Image.memory(c.shot.jpg, fit: BoxFit.contain)))),
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
        child: Row(children: [
          Expanded(child: Btn('Ulangi', icon: Icons.replay, kind: BtnKind.outline, onPressed: _saving ? null : () => setState(() => _confirm = null))),
          const SizedBox(width: 12),
          Expanded(child: Btn('Simpan', icon: Icons.check, busy: _saving, onPressed: _accept)),
        ]),
      ),
    ]);
  }

  // ------------------------------------------------------------ ubah cap
  void _editStamp() {
    final addr = TextEditingController(text: _addrLines.join('\n'));
    final loc = TextEditingController(text: _locName);
    final extra = TextEditingController(text: _prefs.extra);
    var map = _prefs.map;
    openSheet(context, 'Ubah tulisan cap', (c) => StatefulBuilder(
          builder: (c, set) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Field('Alamat (satu baris per baris cap)',
                hint: _prefs.addr == null ? 'Terisi otomatis dari GPS.' : 'Sudah diubah manual untuk proyek ini.',
                child: Input(controller: addr, lines: 4, hint: 'Jalan Kaliurang\nSardonoharjo\nKecamatan Ngaglik')),
            const SizedBox(height: 16),
            Field('Nama lokasi (dusun/desa)', child: Input(controller: loc, hint: 'Balerante')),
            const SizedBox(height: 16),
            Field('Baris keterangan (boleh kosong)', hint: 'Tercetak di atas baris STA / tahap.', child: Input(controller: extra, hint: 'Lapis 2 · sisi timur', maxLength: 60)),
            const SizedBox(height: 8),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: map,
              onChanged: (v) => set(() => map = v),
              title: Text('Tampilkan peta kecil', style: ts(c, 16, s: true)),
            ),
            const SizedBox(height: 8),
            Btn('Simpan cap', onPressed: () {
              final lines = addr.text.split('\n').map((s) => s.trim()).where((s) => s.isNotEmpty).toList();
              final auto = _addr?.lines ?? const <String>[];
              setState(() {
                _prefs.addr = lines.join('|') == auto.join('|') ? null : lines;
                _prefs.loc = loc.text.trim() == txt(project?['location_name']) ? null : loc.text.trim();
                _prefs.extra = extra.text.trim();
                _prefs.map = map;
                if (map) {
                  _mapAt = null;
                  _refreshMap();
                }
              });
              _savePrefs();
              Navigator.pop(c);
            }),
            if (_prefs.addr != null || _prefs.loc != null) ...[
              const SizedBox(height: 8),
              Btn('Kembalikan alamat otomatis', kind: BtnKind.ghost, onPressed: () {
                setState(() {
                  _prefs.addr = null;
                  _prefs.loc = null;
                });
                _savePrefs();
                Navigator.pop(c);
              }),
            ],
          ]),
        ));
  }

  void _pickSta() {
    final pts = _pts;
    final doc = project != null && txt(project!['id']).isNotEmpty ? Store.I.docOf(project!) : null;
    openSheet(context, 'Pilih titik STA', (c) => Column(children: [
          for (final pt in pts)
            ListRow(
              title: 'STA ${fmtSta(pt)}',
              sub: _m == null || doc == null ? null : _cellWord(doc, pt, _m!),
              trailing: pt == _sta ? Icon(Icons.check, color: c.pal.accent) : null,
              onTap: () {
                setState(() => _sta = pt);
                Navigator.pop(c);
              },
            ),
        ]));
  }

  String _cellWord(DocStatus doc, double? pt, int m) {
    final cell = doc.cells[cellKey(pt, m)];
    if (cell == null) return '';
    return cell.photos.isNotEmpty ? '${cell.photos.length} foto' : cell.due ? 'kurang' : 'belum waktunya';
  }

  void _stepSta(int d) {
    final pts = _pts;
    final i = pts.indexOf(_sta);
    final j = (i + d).clamp(0, pts.length - 1);
    if (j != i) setState(() => _sta = pts[j]);
  }

  // ------------------------------------------------------------ tampilan
  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (did, _) {
        if (!did) _close();
      },
      child: Scaffold(
        backgroundColor: Colors.black,
        body: SafeArea(
          child: _confirm != null
              ? _confirmView()
              : _land
              // Mendatar: pratinjau di kiri, tombol di kanan
              ? Row(children: [
                  Expanded(child: Center(child: _preview(now))),
                  SizedBox(
                    width: 250,
                    child: Column(children: [
                      _topBar(),
                      Expanded(child: SingleChildScrollView(child: _controls())),
                    ]),
                  ),
                ])
              : Column(children: [
                  _topBar(),
                  Expanded(child: Center(child: _preview(now))),
                  _controls(),
                ]),
        ),
      ),
    );
  }

  Widget _topBar() {
    final acc = _pos?.acc;
    final gps = cfg.fixedPos != null
        ? 'Titik survei'
        : _pos == null
            ? 'Mencari GPS…'
            : 'GPS ±${acc?.round() ?? '-'} m';
    final gpsKind = cfg.fixedPos != null ? 'ok' : _pos == null ? 'warn' : (acc ?? 99) <= 15 ? 'ok' : (acc ?? 99) <= 40 ? 'warn' : 'bad';
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 4, 4, 4),
      child: Row(children: [
        IconButton(onPressed: _close, icon: const Icon(Icons.close, color: Colors.white), tooltip: 'Tutup'),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(cfg.title ?? txt(project?['name']), style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w700), maxLines: 1, overflow: TextOverflow.ellipsis),
            Row(children: [ShapeIcon(gpsKind, size: 10), const SizedBox(width: 4), Text(gps, style: const TextStyle(color: Colors.white70, fontSize: 13))]),
          ]),
        ),
        IconButton(
          tooltip: 'Lampu kilat',
          onPressed: () async {
            final next = _flash == FlashMode.off ? FlashMode.auto : _flash == FlashMode.auto ? FlashMode.always : FlashMode.off;
            try {
              await _cam?.setFlashMode(next);
              setState(() => _flash = next);
            } catch (_) {}
          },
          icon: Icon(_flash == FlashMode.off ? Icons.flash_off : _flash == FlashMode.auto ? Icons.flash_auto : Icons.flash_on, color: Colors.white),
        ),
        IconButton(
          onPressed: () => _setLand(!_land),
          icon: Icon(_land ? Icons.stay_current_portrait : Icons.stay_current_landscape, color: Colors.white),
          tooltip: _land ? 'Foto tegak' : 'Foto mendatar',
        ),
        IconButton(onPressed: _editStamp, icon: const Icon(Icons.edit_note, color: Colors.white), tooltip: 'Ubah tulisan cap'),
      ]),
    );
  }

  Widget _preview(DateTime now) {
    final c = _cam;
    if (_camErr != null) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Text(_camErr!, style: const TextStyle(color: Colors.white, fontSize: 16), textAlign: TextAlign.center),
          const SizedBox(height: 16),
          Btn('Coba lagi', kind: BtnKind.light, onPressed: _initCam),
          const SizedBox(height: 8),
          Btn('Buka pengaturan izin', kind: BtnKind.ghost, onPressed: () => Geolocator.openAppSettings()),
        ]),
      );
    }
    if (c == null || !c.value.isInitialized) return const CircularProgressIndicator(color: Colors.white);
    // Pratinjau tegak: rasio kamera dibalik
    final ratio = _land ? c.value.aspectRatio : 1 / c.value.aspectRatio;
    final lines = _lines(now);
    return AspectRatio(
      aspectRatio: ratio,
      child: LayoutBuilder(builder: (context, box) {
        final w = box.maxWidth, h = box.maxHeight;
        final short = w < h ? w : h;
        final fs = (short / 27).clamp(9.0, 40.0);
        final mapSize = short * 0.3;
        return Stack(fit: StackFit.expand, children: [
          GestureDetector(
            onTapUp: (d) {
              try {
                c.setFocusPoint(Offset(d.localPosition.dx / w, d.localPosition.dy / h)).catchError((_) {});
              } catch (_) {}
            },
            child: CameraPreview(c),
          ),
          if (_prefs.map && _mapImg != null)
            Positioned(left: 0, bottom: 0, width: mapSize, height: mapSize, child: RawImage(image: _mapImg, fit: BoxFit.cover)),
          Positioned(
            right: fs * 0.4,
            bottom: fs * 0.35,
            left: (_prefs.map && _mapImg != null ? mapSize : 0) + fs,
            child: GestureDetector(
              onTap: _editStamp,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                mainAxisSize: MainAxisSize.min,
                children: [
                  for (final l in lines)
                    Text(
                      l,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.right,
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: fs,
                        height: 1.18,
                        fontWeight: FontWeight.w500,
                        shadows: const [Shadow(color: Color(0xCC000000), blurRadius: 3, offset: Offset(1, 1)), Shadow(color: Color(0x99000000), blurRadius: 1)],
                      ),
                    ),
                ],
              ),
            ),
          ),
          if (_busy > 0)
            Positioned(
              top: 8,
              left: 8,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(color: const Color(0xB3000000), borderRadius: BorderRadius.circular(999)),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)),
                  const SizedBox(width: 8),
                  Text('Menyimpan $_busy foto…', style: const TextStyle(color: Colors.white, fontSize: 13)),
                ]),
              ),
            ),
        ]);
      }),
    );
  }

  Widget _controls() {
    final doc = _stageUi && txt(project?['id']).isNotEmpty ? Store.I.docOf(project!) : null;
    Widget chip(String label, bool sel, VoidCallback onTap, {bool done = false}) => Padding(
          padding: const EdgeInsets.only(right: 8),
          child: Material(
            color: sel ? Colors.white : const Color(0x33FFFFFF),
            borderRadius: BorderRadius.circular(999),
            child: InkWell(
              borderRadius: BorderRadius.circular(999),
              onTap: onTap,
              child: Container(
                constraints: const BoxConstraints(minHeight: 40, minWidth: 56),
                padding: const EdgeInsets.symmetric(horizontal: 14),
                alignment: Alignment.center,
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  if (done) ...[Icon(Icons.check_circle, size: 16, color: sel ? const Color(0xFF157347) : const Color(0xFF8FD4B3)), const SizedBox(width: 4)],
                  Text(label, style: TextStyle(color: sel ? Colors.black : Colors.white, fontSize: 16, fontWeight: FontWeight.w700)),
                ]),
              ),
            ),
          ),
        );
    final last = _shots.isEmpty ? null : _shots.last;
    return Container(
      color: Colors.black,
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        if (_staOn)
          Row(children: [
            IconButton(onPressed: () => _stepSta(-1), icon: const Icon(Icons.chevron_left, color: Colors.white, size: 32), tooltip: 'STA sebelumnya'),
            Expanded(
              child: InkWell(
                onTap: _pickSta,
                borderRadius: BorderRadius.circular(12),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Column(children: [
                    Text('STA ${fmtSta(_sta)}', style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800)),
                    Text('${_pts.indexOf(_sta) + 1} dari ${_pts.length} · ketuk untuk memilih', style: const TextStyle(color: Colors.white60, fontSize: 12)),
                  ]),
                ),
              ),
            ),
            IconButton(onPressed: () => _stepSta(1), icon: const Icon(Icons.chevron_right, color: Colors.white, size: 32), tooltip: 'STA berikutnya'),
          ]),
        if (_stageUi)
          SizedBox(
            height: 48,
            child: ListView(scrollDirection: Axis.horizontal, children: [
              for (final m in _ms)
                chip('$m%', _m == m, () => setState(() => _m = m), done: doc?.cells[cellKey(_staOn ? _sta : null, m)]?.photos.isNotEmpty ?? false),
              chip('Tanpa tahap', _m == null, () => setState(() => _m = null)),
            ]),
          ),
        const SizedBox(height: 8),
        Row(children: [
          // foto terakhir + jumlah; ketuk = selesai
          SizedBox(
            width: 72,
            child: last == null
                ? const SizedBox(height: 56)
                : GestureDetector(
                    onTap: _close,
                    child: Stack(clipBehavior: Clip.none, children: [
                      ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.memory(last.thumb, width: 56, height: 56, fit: BoxFit.cover)),
                      Positioned(
                        right: 6,
                        top: -6,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                          decoration: BoxDecoration(color: const Color(0xFF157347), borderRadius: BorderRadius.circular(999)),
                          child: Text('${_shots.length}', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800)),
                        ),
                      ),
                    ]),
                  ),
          ),
          Expanded(
            child: Center(
              child: GestureDetector(
                onTap: _shoot,
                child: Container(
                  width: 76,
                  height: 76,
                  decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 5)),
                  padding: const EdgeInsets.all(5),
                  child: Container(decoration: const BoxDecoration(shape: BoxShape.circle, color: Colors.white)),
                ),
              ),
            ),
          ),
          SizedBox(
            width: 72,
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              IconButton(onPressed: _gallery, icon: const Icon(Icons.photo_library_outlined, color: Colors.white, size: 28), tooltip: 'Galeri'),
              if (_shots.isNotEmpty && !cfg.single)
                TextButton(onPressed: _close, child: const Text('Selesai', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800))),
            ]),
          ),
        ]),
      ]),
    );
  }
}
