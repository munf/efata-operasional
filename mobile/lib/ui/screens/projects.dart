// PROYEK: daftar atau peta, cari, saring keadaan, saring jenis pekerjaan (kategori).
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../../config.dart';
import '../../data/store.dart';
import '../../logic/format.dart';
import '../../logic/rules.dart';
import '../app.dart';
import '../theme.dart';
import '../widgets.dart';
import 'detail.dart';
import 'survey.dart';

final _filters = <(String, String, bool Function(Rec))>[
  ('aktif', 'Aktif', isActive),
  ('masalah', 'Perlu perhatian', (p) => isActive(p) && Store.I.cond(p).key != 'ok'),
  ('selesai', 'Selesai', (p) => p['status'] == 'selesai'),
  ('semua', 'Semua', (p) => true),
];

class ProjectsScreen extends StatefulWidget {
  const ProjectsScreen({super.key});
  @override
  State<ProjectsScreen> createState() => _ProjectsScreenState();
}

class _ProjectsScreenState extends State<ProjectsScreen> {
  final _q = TextEditingController();
  String _cat = '';
  bool _map = false;

  @override
  void dispose() {
    _q.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Listenable.merge([Store.I, Nav.projectFilter]),
        builder: (context, _) => _build(context),
      );

  Widget _build(BuildContext context) {
    final s = Store.I, p = context.pal;
    final list = s.projects;
    final f = _filters.firstWhere((x) => x.$1 == Nav.projectFilter.value, orElse: () => _filters.first);
    final q = _q.text.trim().toLowerCase();
    final base = list
        .where(f.$3)
        .where((x) => q.isEmpty || ['name', 'client_name', 'address', 'code', 'work_type'].any((k) => txt(x[k]).toLowerCase().contains(q)))
        .toList();
    // tombol kategori: hanya kategori yang punya proyek, jumlah mengikuti saringan lain
    final present = list.map(categoryOf).toSet();
    final cats = categories.where((c) => present.contains(c.key)).toList();
    final n = <String, int>{};
    for (final x in base) {
      n[categoryOf(x)] = (n[categoryOf(x)] ?? 0) + 1;
    }
    if (_cat.isNotEmpty && !cats.any((c) => c.key == _cat)) _cat = '';
    final rows = base.where((x) => _cat.isEmpty || categoryOf(x) == _cat).toList()..sort(s.byUrgency);

    return AppPage(
      back: false,
      onRefresh: () => s.refreshAll(),
      children: [
        RowBetween(
          Text('Proyek', style: ts(context, 24, b: true)),
          s.canSurvey ? Btn('Survei baru', icon: Icons.add, kind: BtnKind.soft, small: true, onPressed: () => push(context, const SurveyScreen())) : null,
        ),
        const OfflineNote(),
        Seg<bool>(options: const [(false, 'Daftar'), (true, 'Peta')], value: _map, onChanged: (v) => setState(() => _map = v)),
        TextField(
          controller: _q,
          onChanged: (_) => setState(() {}),
          style: ts(context, 16),
          decoration: InputDecoration(
            hintText: 'Cari nama, klien, alamat',
            prefixIcon: const Icon(Icons.search),
            suffixIcon: _q.text.isEmpty ? null : IconButton(onPressed: () => setState(_q.clear), icon: const Icon(Icons.close), tooltip: 'Hapus'),
          ),
        ),
        ChoiceRow(children: [
          for (final (k, l, _) in _filters) Choice(l, selected: f.$1 == k, onTap: () => Nav.projectFilter.value = k),
        ]),
        if (cats.length > 1)
          ChoiceRow(children: [
            Choice('Semua jenis', selected: _cat.isEmpty, count: base.length, onTap: () => setState(() => _cat = '')),
            for (final c in cats) Choice(c.label, selected: _cat == c.key, count: n[c.key] ?? 0, onTap: () => setState(() => _cat = c.key)),
          ]),
        if (_map) ...[
          ProjectsMap(rows),
          Wrap(spacing: 16, runSpacing: 4, children: [
            for (final (k, t) in [('bad', 'Bermasalah'), ('warn', 'Perhatian'), ('ok', 'Lancar / selesai')])
              Row(mainAxisSize: MainAxisSize.min, children: [ShapeIcon(k), const SizedBox(width: 6), Text(t, style: ts(context, 14, s: true, color: p.status(k).$2))]),
          ]),
          if (rows.any((x) => !hasCoord(x)))
            Text('${rows.where((x) => !hasCoord(x)).length} proyek belum punya titik lokasi, jadi tidak tampil di peta.', style: ts(context, 14, color: p.text2)),
        ] else if (rows.isEmpty)
          EmptyState(
            icon: Icons.list_alt,
            title: q.isNotEmpty ? 'Tidak ada yang cocok' : 'Belum ada proyek di sini',
            body: q.isNotEmpty ? 'Coba kata lain.' : null,
            action: s.canSurvey && q.isEmpty ? Btn('Catat survei pertama', onPressed: () => push(context, const SurveyScreen())) : null,
          )
        else
          for (final x in rows) ProjectCard(x),
      ],
    );
  }
}

/// Kartu proyek di daftar.
class ProjectCard extends StatelessWidget {
  const ProjectCard(this.p, {super.key, this.withNote = false});
  final Rec p;
  final bool withNote;
  @override
  Widget build(BuildContext context) {
    final s = Store.I, pal = context.pal, c = s.cond(p);
    final showProg = deal.contains(p['status']);
    final tgt = p['target_date'] != null && p['status'] == 'berjalan' ? 'target ${fmtShort(p['target_date'])}' : '';
    final client = [txt(p['client_name']), txt(p['address'])].where((e) => e.isNotEmpty).join(' · ');
    return AppCard(onTap: () => push(context, ProjectDetailScreen(id: txt(p['id']))), children: [
      TitleSub(
        txt(p['name']),
        sub: [stages[p['status']] ?? '', txt(p['work_type'])].where((e) => e.isNotEmpty).join(' · '),
        trailing: Pill.cond(c),
      ),
      if (withNote && c.why.isNotEmpty) Text(c.why, style: ts(context, 16, color: pal.status(c.key).$2)),
      if (showProg) ...[
        ProgressLine(prog(p)),
        Text('${prog(p)}%${tgt.isNotEmpty ? ' · $tgt' : ''}', style: ts(context, 14, color: pal.text2)),
      ] else
        Text(client.isEmpty ? 'Data klien belum diisi' : client, style: ts(context, 14, color: pal.text2), maxLines: 2, overflow: TextOverflow.ellipsis),
      if (p['_pending'] == true) Text('Belum terkirim', style: ts(context, 14, s: true, color: pal.warnInk)),
    ]);
  }
}

/// Peta semua proyek. Ketuk penanda untuk membuka proyek.
class ProjectsMap extends StatefulWidget {
  const ProjectsMap(this.rows, {super.key});
  final List<Rec> rows;
  @override
  State<ProjectsMap> createState() => _ProjectsMapState();
}

class _ProjectsMapState extends State<ProjectsMap> {
  final _ctl = MapController();
  bool _sat = false;

  @override
  Widget build(BuildContext context) {
    final pts = widget.rows.where(hasCoord).toList();
    final ll = [for (final x in pts) LatLng(dbl(x['lat'])!, dbl(x['lng'])!)];
    final fit = ll.isEmpty
        ? null
        : ll.length == 1
            ? null
            : CameraFit.coordinates(coordinates: ll, padding: const EdgeInsets.all(36), maxZoom: 15);
    return ClipRRect(
      borderRadius: BorderRadius.circular(24),
      child: SizedBox(
        height: 440,
        child: Stack(children: [
          FlutterMap(
            mapController: _ctl,
            options: MapOptions(
              initialCenter: ll.length == 1 ? ll.first : const LatLng(slemanLat, slemanLng),
              initialZoom: ll.length == 1 ? 15 : 11,
              initialCameraFit: fit,
            ),
            children: [
              mapTiles(_sat),
              MarkerLayer(markers: [
                for (final x in pts)
                  Marker(
                    point: LatLng(dbl(x['lat'])!, dbl(x['lng'])!),
                    width: 30,
                    height: 30,
                    child: GestureDetector(onTap: () => _popup(context, x), child: _MapMark(Store.I.cond(x).key)),
                  ),
              ]),
            ],
          ),
          Positioned(right: 8, top: 8, child: MapTypeToggle(sat: _sat, onChanged: (v) => setState(() => _sat = v))),
        ]),
      ),
    );
  }

  void _popup(BuildContext context, Rec x) {
    final c = Store.I.cond(x);
    showModalBottomSheet(
      context: context,
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            TitleSub(txt(x['name']), sub: '${stages[x['status']]} · ${c.word}', trailing: Pill.cond(c, short: true)),
            const SizedBox(height: 16),
            Btn('Buka proyek', trailing: Icons.arrow_forward, onPressed: () {
              Navigator.pop(ctx);
              push(context, ProjectDetailScreen(id: txt(x['id'])));
            }),
          ]),
        ),
      ),
    );
  }
}

class _MapMark extends StatelessWidget {
  const _MapMark(this.kind);
  final String kind;
  @override
  Widget build(BuildContext context) => Stack(alignment: Alignment.center, children: [
        ShapeIcon(kind, size: 30, color: Colors.white),
        ShapeIcon(kind, size: 22, color: kind == 'off' ? const Color(0xFF4B5563) : Pal.light.status(kind).$3),
      ]);
}

/// Lapisan peta: jalan (OpenStreetMap) atau citra satelit (Esri).
TileLayer mapTiles(bool sat) => TileLayer(
      urlTemplate: sat
          ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
          : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      userAgentPackageName: 'com.efatagroup.ops',
      maxZoom: 19,
    );

class MapTypeToggle extends StatelessWidget {
  const MapTypeToggle({super.key, required this.sat, required this.onChanged});
  final bool sat;
  final ValueChanged<bool> onChanged;
  @override
  Widget build(BuildContext context) => Material(
        color: context.pal.card,
        borderRadius: BorderRadius.circular(12),
        elevation: 2,
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: () => onChanged(!sat),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(sat ? Icons.map_outlined : Icons.satellite_alt_outlined, size: 18, color: context.pal.text),
              const SizedBox(width: 6),
              Text(sat ? 'Peta' : 'Satelit', style: ts(context, 14, s: true)),
            ]),
          ),
        ),
      );
}
