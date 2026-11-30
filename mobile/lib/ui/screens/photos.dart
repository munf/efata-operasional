// SEMUA FOTO satu proyek + penampil foto.
import 'package:flutter/material.dart';

import '../../config.dart';
import '../../data/store.dart';
import '../../logic/format.dart';
import '../app.dart';
import '../theme.dart';
import '../widgets.dart';
import 'catat.dart';

class PhotosScreen extends StatefulWidget {
  const PhotosScreen({super.key, required this.id});
  final String id;
  @override
  State<PhotosScreen> createState() => _PhotosScreenState();
}

class _PhotosScreenState extends State<PhotosScreen> {
  String _phase = 'semua';

  @override
  void initState() {
    super.initState();
    Store.I.openProject(widget.id);
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: Store.I, builder: (context, _) => _build(context));

  Widget _build(BuildContext context) {
    final s = Store.I;
    final p = s.project(widget.id);
    if (p == null) return const AppPage(children: [EmptyState(icon: Icons.image_outlined, title: 'Proyek tidak ditemukan')]);
    final list = s.photosOf(widget.id);
    final rows = list.where((x) => _phase == 'semua' || x['phase'] == _phase).toList();
    return AppPage(
      title: txt(p['name']),
      onRefresh: () => s.refreshProject(widget.id, force: true),
      children: [
        RowBetween(
          Text('Foto', style: ts(context, 24, b: true)),
          s.canAddField ? Btn('Tambah', icon: Icons.photo_camera_outlined, kind: BtnKind.soft, small: true, onPressed: () => push(context, EntryScreen(kind: 'foto', id: widget.id))) : null,
        ),
        ChoiceRow(children: [
          Choice('Semua', count: list.length, selected: _phase == 'semua', onTap: () => setState(() => _phase = 'semua')),
          for (final e in phases.entries)
            Choice(e.value, count: list.where((x) => x['phase'] == e.key).length, selected: _phase == e.key, onTap: () => setState(() => _phase = e.key)),
        ]),
        if (rows.isEmpty)
          EmptyState(
            icon: Icons.image_outlined,
            title: 'Belum ada foto',
            body: 'Foto sebelum, selama, dan sesudah pekerjaan tersusun di sini.',
            action: s.canAddField ? Btn('Ambil foto', onPressed: () => push(context, EntryScreen(kind: 'foto', id: widget.id))) : null,
          )
        else
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            children: [for (final x in rows) PhotoTile(x, onTap: () => openPhoto(context, x))],
          ),
      ],
    );
  }
}

/// Kotak foto dengan keterangan di bawah.
class PhotoTile extends StatelessWidget {
  const PhotoTile(this.x, {super.key, this.onTap, this.caption, this.flagged = false});
  final Rec x;
  final VoidCallback? onTap;
  final String? caption;
  final bool flagged;
  @override
  Widget build(BuildContext context) {
    final cap = caption ?? '${phases[x['phase']] ?? ''} · ${fmtShort(x['taken_at'])}${x['_pending'] == true ? ' · belum terkirim' : ''}';
    return GestureDetector(
      onTap: onTap,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: Stack(fit: StackFit.expand, children: [
          PhotoView(x),
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: Container(
              color: const Color(0xB3000000),
              padding: const EdgeInsets.symmetric(vertical: 4, horizontal: 8),
              child: Text(cap, style: const TextStyle(color: Colors.white, fontSize: 13), maxLines: 1, overflow: TextOverflow.ellipsis),
            ),
          ),
          if (flagged) const Positioned(right: 6, top: 6, child: ShapeIcon('warn', size: 16)),
        ]),
      ),
    );
  }
}

/// Penampil foto: foto penuh (versi kecil tampil dulu), keterangan, tanda perlu dicek, hapus (admin).
Future<void> openPhoto(BuildContext context, Rec x, {List<String>? flags}) {
  final s = Store.I;
  final title = x['milestone'] != null
      ? '${x['sta_m'] != null ? 'STA ${fmtSta(x['sta_m'])}' : 'Dokumentasi'} · ${x['milestone']}%'
      : '${phases[x['phase']] ?? 'Foto'} · ${fmtShort(x['taken_at'])}';
  return openSheet(context, title, (c) {
    final pal = c.pal;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      ClipRRect(
        borderRadius: BorderRadius.circular(16),
        child: InteractiveViewer(maxScale: 5, child: AspectRatio(aspectRatio: 3 / 4, child: Container(color: Colors.black, child: PhotoView(x, full: true, fit: BoxFit.contain)))),
      ),
      const SizedBox(height: 12),
      if (flags != null && flags.isNotEmpty)
        Note('', kind: 'warn', title: 'Perlu dicek', child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [for (final f in flags) Text(f, style: ts(c, 14, color: pal.warnInk))])),
      if (['galeri', 'laptop'].contains(x['source']) && (flags == null || flags.isEmpty)) KV('Asal foto', x['source'] == 'laptop' ? 'Laptop' : 'Galeri'),
      if (txt(x['caption']).isNotEmpty) KV('Keterangan', txt(x['caption'])),
      KV('Waktu', fmtDateTime(x['taken_at'])),
      if (hasCoord(x))
        KV('Lokasi foto', null,
            child: InkWell(
              onTap: () => openUrl(c, gmaps(x['lat'], x['lng'])),
              child: Text(coordStr(x['lat'], x['lng']), textAlign: TextAlign.right, style: ts(c, 14, b: true, color: pal.accent).copyWith(fontFamily: 'monospace')),
            )),
      if (s.nameOf(str(x['created_by'])).isNotEmpty) KV('Oleh', s.nameOf(str(x['created_by']))),
      if (x['_pending'] == true) Padding(padding: const EdgeInsets.only(top: 8), child: Text('Belum terkirim. Terkirim otomatis saat ada sinyal.', style: ts(c, 14, s: true, color: pal.warnInk))),
      if (s.canEditProject && x['_pending'] != true) ...[
        const SizedBox(height: 16),
        Btn('Hapus foto', icon: Icons.delete_outline, kind: BtnKind.danger, onPressed: () async {
          final ok = await confirm(c, 'Hapus foto ini secara permanen?', yes: 'Hapus', danger: true);
          if (!ok) return;
          try {
            await s.deletePhoto(x);
            if (c.mounted) Navigator.pop(c);
            if (context.mounted) toast(context, 'Foto dihapus');
          } catch (e) {
            if (c.mounted) errorToast(c, e);
          }
        }),
      ],
    ]);
  });
}
