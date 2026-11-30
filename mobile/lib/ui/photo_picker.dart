// Pilih foto dari kamera atau galeri, dengan pratinjau cap sebelum disimpan.
// Waktu & titik GPS diambil sekali saat foto dipilih; foto yang terlihat di pratinjau
// sama persis dengan yang tersimpan.
import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../data/store.dart';
import '../logic/format.dart';
import '../services/gps.dart';
import '../services/stamp.dart';
import 'camera.dart';
import 'theme.dart';
import 'widgets.dart';

/// Isi cap saat ini. [pos] diisi bila titik cap ditentukan (mis. titik survei);
/// bila null dipakai titik GPS saat foto diambil.
class StampCtx {
  final Rec? project;
  final String lastLine;
  final LatLngAcc? pos;
  final bool fixedPos;
  const StampCtx(this.project, this.lastLine, {this.pos, this.fixedPos = false});
}

class PickedPhoto {
  PickedPhoto(XFile this.file, this.source, this.when)
      : pos = Gps.quick(),
        fixed = false;
  /// Foto dari Kamera Efata: capnya sudah final (diatur di kamera), tidak dibuat ulang.
  PickedPhoto.fixed(StampedPhoto s)
      : file = null,
        source = s.source,
        when = s.when,
        pos = Future.value(s.pos),
        fixed = true,
        ready = s;
  final XFile? file;
  final bool fixed;
  final String source; // kamera · galeri
  final DateTime when;
  final Future<LatLngAcc?> pos;
  Uint8List? raw;
  String? _key;
  Future<StampedPhoto>? _job;
  StampedPhoto? ready;
  bool failed = false;
}

String _xy(LatLngAcc? q) => q == null ? '' : '${q.lat.toStringAsFixed(5)},${q.lng.toStringAsFixed(5)}';
String _pxy(Rec? p) => p == null || !hasCoord(p) ? '' : '${dbl(p['lat'])!.toStringAsFixed(5)},${dbl(p['lng'])!.toStringAsFixed(5)}';

class PhotoPickerController extends ChangeNotifier {
  PhotoPickerController({required this.stamp, this.single = false});
  final StampCtx Function() stamp;
  final bool single;
  final items = <PickedPhoto>[];
  final _picker = ImagePicker();
  Timer? _debounce;

  bool get isEmpty => items.isEmpty;

  Future<void> pickCamera(BuildContext context) async {
    final ctx = stamp();
    final shots = await takeWithCamera(
        context, CamConfig(project: ctx.project, fixedLast: ctx.lastLine, fixedPos: ctx.fixedPos ? ctx.pos : null, single: single));
    if (shots.isEmpty) return;
    if (single) items.clear();
    items.addAll(shots.map(PickedPhoto.fixed).take(single ? 1 : shots.length));
    notifyListeners();
  }

  Future<void> pickGallery() async {
    final list = single
        ? [await _picker.pickImage(source: ImageSource.gallery, maxWidth: 1600, maxHeight: 1600, imageQuality: 92)].whereType<XFile>().toList()
        : await _picker.pickMultiImage(maxWidth: 1600, maxHeight: 1600, imageQuality: 92);
    if (list.isEmpty) return;
    final out = <PickedPhoto>[];
    for (final f in list) {
      // Waktu foto galeri: waktu file bila masih dalam 7 hari terakhir
      var when = DateTime.now();
      try {
        final m = await f.lastModified();
        if (DateTime.now().difference(m) < const Duration(days: 7)) when = m;
      } catch (_) {}
      out.add(PickedPhoto(f, 'galeri', when));
    }
    _add(out);
  }

  void _add(List<PickedPhoto> list) {
    if (single) items.clear();
    items.addAll(single ? list.take(1) : list);
    notifyListeners();
    for (final p in list) {
      _render(p);
    }
  }

  void remove(PickedPhoto p) {
    items.remove(p);
    notifyListeners();
  }

  /// Isi cap berubah (STA, tahap, toko, ...): buat ulang pratinjau.
  void refresh() {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      for (final p in items) {
        _render(p);
      }
    });
  }

  Future<StampedPhoto> stamped(PickedPhoto p) async {
    if (p.fixed) return p.ready!;
    final ctx = stamp();
    final pos = ctx.fixedPos ? ctx.pos : await p.pos;
    final pr = ctx.project;
    final key = [ctx.lastLine, _xy(pos), pr == null ? '' : '${_pxy(pr)}~${txt(pr['address'])}~${txt(pr['location_name'])}'].join('|');
    if (p._job == null || p._key != key) {
      p._key = key;
      p._job = () async {
        p.raw ??= await p.file!.readAsBytes();
        final s = await buildStamp(pr, pos, p.when, ctx.lastLine);
        final (jpg, thumb) = await stampPhoto(p.raw!, s);
        return StampedPhoto(jpg, thumb, pos, p.when, p.source);
      }();
    }
    return p._job!;
  }

  void _render(PickedPhoto p) {
    if (p.fixed) return;
    p.ready = null;
    p.failed = false;
    notifyListeners();
    final job = stamped(p);
    job.then((r) {
      if (!items.contains(p) || p._job != job) return;
      p.ready = r;
      notifyListeners();
    }).catchError((_) {
      if (p._job != job) return;
      p.failed = true;
      notifyListeners();
    });
  }

  /// Semua foto dengan cap terbaru (dipakai saat menyimpan).
  Future<List<StampedPhoto>> finalize({void Function(int i, int n)? onProgress}) async {
    final out = <StampedPhoto>[];
    for (var i = 0; i < items.length; i++) {
      onProgress?.call(i + 1, items.length);
      out.add(await stamped(items[i]));
    }
    return out;
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }
}

class PhotoPickerField extends StatelessWidget {
  const PhotoPickerField(this.ctl, {super.key, this.hint = true});
  final PhotoPickerController ctl;
  final bool hint;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: ctl,
      builder: (context, _) {
        final p = context.pal;
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Duo(
            Btn('Kamera', icon: Icons.photo_camera_outlined, kind: BtnKind.soft, onPressed: () => _guard(context, () => ctl.pickCamera(context))),
            Btn('Galeri', icon: Icons.photo_library_outlined, kind: BtnKind.outline, onPressed: () => _guard(context, ctl.pickGallery)),
          ),
          if (ctl.items.isNotEmpty && hint)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text('Ketuk foto untuk memeriksa cap sebelum disimpan.', style: ts(context, 14, color: p.text2)),
            ),
          if (ctl.items.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: GridView.count(
                crossAxisCount: ctl.single ? 1 : 3,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 8,
                crossAxisSpacing: 8,
                childAspectRatio: ctl.single ? 4 / 3 : 1,
                children: [for (final it in ctl.items) _thumb(context, it)],
              ),
            ),
        ]);
      },
    );
  }

  Future<void> _guard(BuildContext context, Future<void> Function() fn) async {
    try {
      await fn();
    } catch (e) {
      if (context.mounted) toast(context, 'Kamera atau galeri tidak bisa dibuka. Periksa izin aplikasi.', kind: 'bad');
    }
  }

  Widget _thumb(BuildContext context, PickedPhoto it) {
    final p = context.pal;
    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Stack(fit: StackFit.expand, children: [
        GestureDetector(
          onTap: () {
            if (it.ready == null) {
              toast(context, it.failed ? 'Cap dibuat saat disimpan' : 'Cap masih disiapkan', kind: 'warn');
              return;
            }
            showDialog(
              context: context,
              builder: (c) => Dialog(
                insetPadding: const EdgeInsets.all(12),
                backgroundColor: c.pal.card,
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  ClipRRect(borderRadius: const BorderRadius.vertical(top: Radius.circular(24)), child: InteractiveViewer(child: Image.memory(it.ready!.jpg))),
                  Padding(
                    padding: const EdgeInsets.all(16),
                    child: Text('Foto ini yang akan tersimpan. Alamat atau STA salah? Ubah pilihan di formulir, cap ikut diperbarui.', style: ts(c, 14, color: c.pal.text2)),
                  ),
                  Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 16), child: Btn('Tutup', kind: BtnKind.outline, onPressed: () => Navigator.pop(c))),
                ]),
              ),
            );
          },
          child: it.ready != null ? Image.memory(it.ready!.thumb, fit: BoxFit.cover, gaplessPlayback: true) : Image.file(File(it.file!.path), fit: BoxFit.cover, cacheWidth: 360),
        ),
        if (it.ready == null)
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: Container(
              color: const Color(0xB3000000),
              padding: const EdgeInsets.symmetric(vertical: 4, horizontal: 6),
              child: Text(it.failed ? 'Cap dibuat saat disimpan' : 'Menyiapkan cap…', style: const TextStyle(color: Colors.white, fontSize: 12)),
            ),
          ),
        if (it.source == 'galeri')
          Positioned(
            left: 6,
            top: 6,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
              decoration: BoxDecoration(color: p.warnBg, borderRadius: BorderRadius.circular(999)),
              child: Text('Galeri', style: ts(context, 12, s: true, color: p.warnInk)),
            ),
          ),
        Positioned(
          right: 4,
          top: 4,
          child: Material(
            color: const Color(0xB3000000),
            shape: const CircleBorder(),
            child: InkWell(
              customBorder: const CircleBorder(),
              onTap: () => ctl.remove(it),
              child: const Padding(padding: EdgeInsets.all(8), child: Icon(Icons.close, size: 18, color: Colors.white)),
            ),
          ),
        ),
      ]),
    );
  }
}

/// Menyimpan foto bercap ke antrean.
/// Foto dokumentasi tanpa GPS tidak diberi titik proyek, supaya tanda "Tanpa titik GPS" tetap muncul.
Future<void> savePhotos(Rec project, List<StampedPhoto> list, String phase, String caption, {num? staM, int? milestone}) async {
  for (final ph in list) {
    final fallback = hasCoord(project) ? LatLngAcc(dbl(project['lat'])!, dbl(project['lng'])!) : null;
    final loc = milestone != null ? ph.pos : (ph.pos ?? fallback);
    await Store.I.addPhoto({
      'project_id': project['id'],
      'phase': phase,
      'caption': caption.isEmpty ? null : caption,
      'lat': loc?.lat,
      'lng': loc?.lng,
      'taken_at': ph.when.toUtc().toIso8601String(),
      'source': ph.source,
      if (milestone != null) 'sta_m': staM,
      if (milestone != null) 'milestone': milestone,
    }, ph.jpg, ph.thumb);
  }
}
