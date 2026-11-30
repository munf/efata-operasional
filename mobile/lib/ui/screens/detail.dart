// DETAIL PROYEK
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../../config.dart';
import '../../data/store.dart';
import '../../logic/format.dart';
import '../../logic/rules.dart';
import '../app.dart';
import '../camera.dart';
import '../theme.dart';
import '../widgets.dart';
import 'catat.dart';
import 'docs.dart';
import 'materials.dart';
import 'photos.dart';
import 'projects.dart';
import 'purchase.dart';
import 'reports.dart';
import 'survey.dart';

class ProjectDetailScreen extends StatefulWidget {
  const ProjectDetailScreen({super.key, required this.id});
  final String id;
  @override
  State<ProjectDetailScreen> createState() => _ProjectDetailScreenState();
}

class _ProjectDetailScreenState extends State<ProjectDetailScreen> {
  @override
  void initState() {
    super.initState();
    Store.I.openProject(widget.id);
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: Store.I, builder: (context, _) => _build(context));

  Widget _build(BuildContext context) {
    final s = Store.I, pal = context.pal;
    final p = s.project(widget.id);
    if (p == null) {
      return AppPage(children: [
        EmptyState(
          icon: Icons.list_alt,
          title: 'Proyek tidak ditemukan',
          body: 'Mungkin sudah dihapus atau belum terkirim.',
          action: Btn('Ke daftar proyek', onPressed: () => Nav.go(context, 'proyek')),
        ),
      ]);
    }
    final id = widget.id;
    final doc = s.docOf(p);
    final mat = s.matOf(p);
    final c = kondisi(p, doc: doc, mat: mat);
    final photos = s.photosOf(id), reports = s.reportsOf(id);
    final lastReport = reports.where((r) => r['kind'] == 'harian').firstOrNull ?? reports.firstOrNull;
    final pr = prog(p);
    final status = txt(p['status']);
    var progSub = '';
    final td = str(p['target_date']);
    if (status == 'berjalan' && td != null && td.isNotEmpty) {
      final left = dayDiff(td, today());
      progSub = left >= 0 ? 'Target ${fmtDate(td)} · sisa $left hari' : 'Target ${fmtDate(td)} · lewat ${-left} hari';
    } else if (td != null && td.isNotEmpty) {
      progSub = 'Target ${fmtDate(td)}';
    }

    // tombol utama sesuai keadaan
    final buttons = <Widget>[];
    if (s.canAddField && ['berjalan', 'komplain'].contains(status)) {
      buttons.add(Btn('Catat laporan hari ini', icon: Icons.assignment_outlined, onPressed: () => push(context, EntryScreen(kind: 'laporan', id: id))));
      buttons.add(Btn('Tambah foto', icon: Icons.photo_camera_outlined, kind: BtnKind.outline, onPressed: () => openCamera(context, p)));
    } else if (s.canEditProject && status != 'batal') {
      final next = {'survei': 'penawaran', 'penawaran': 'berjalan'}[status];
      if (next != null) {
        buttons.add(Btn('Lanjut ke tahap ${stages[next]}', trailing: Icons.arrow_forward, onPressed: () => _setStage(context, p, next)));
      }
      buttons.add(Btn('Tambah foto', icon: Icons.photo_camera_outlined, kind: BtnKind.outline, onPressed: () => openCamera(context, p)));
    } else if (s.canAddField) {
      buttons.add(Btn('Tambah foto', icon: Icons.photo_camera_outlined, kind: BtnKind.outline, onPressed: () => openCamera(context, p)));
    }
    // Mandor tidak punya kartu anggaran, jadi tombol pembelian berdiri sendiri
    if (!s.canSeeFinance && s.canAddPurchase && status != 'batal') {
      buttons.add(Btn('Catat pembelian', icon: Icons.payments_outlined, kind: BtnKind.outline, onPressed: () => push(context, PurchaseScreen(projectId: id))));
    }

    final matNext = (mat.alerts.where((x) => x.m['status'] != 'tiba').toList()..sort((a, b) => b.a.level.compareTo(a.a.level))).firstOrNull;
    final budget = s.contractOf(id);

    return AppPage(
      title: p['code'] != null ? txt(p['code']) : 'Proyek',
      onRefresh: () => s.refreshProject(id, force: true),
      actions: [
        IconButton(
          onPressed: () {
            final was = s.isPinned(id);
            s.togglePin(id);
            toast(context, was ? 'Dilepas dari Beranda' : 'Disematkan di Beranda');
          },
          icon: Icon(s.isPinned(id) ? Icons.push_pin : Icons.push_pin_outlined, color: s.isPinned(id) ? pal.accent : null),
          tooltip: s.isPinned(id) ? 'Lepas dari Beranda' : 'Sematkan di Beranda',
        ),
        IconButton(onPressed: () => _more(context, p), icon: const Icon(Icons.more_vert), tooltip: 'Pilihan lain'),
      ],
      children: [
        const OfflineNote(),
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('${p['code'] ?? 'Belum terkirim'} · ${stages[status] ?? status}', style: ts(context, 14, color: pal.text2)),
          const SizedBox(height: 4),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(child: Text(txt(p['name']), style: ts(context, 24, b: true))),
            const SizedBox(width: 12),
            Pill.cond(c),
          ]),
          if (c.why.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(c.why, style: ts(context, 16, color: pal.status(c.key).$2))),
          if (p['_pending'] == true) Padding(padding: const EdgeInsets.only(top: 8), child: Text('Ada perubahan yang belum terkirim', style: ts(context, 14, s: true, color: pal.warnInk))),
        ]),
        if (deal.contains(status))
          AppCard(children: [
            RowBetween(Text('Progres', style: ts(context, 14, s: true, color: pal.text2)), Text('$pr%', style: ts(context, 24, b: true))),
            ProgressLine(pr),
            if (progSub.isNotEmpty) Text(progSub, style: ts(context, 14, color: pal.text2)),
          ]),
        if (buttons.isNotEmpty) Column(children: [for (var i = 0; i < buttons.length; i++) Padding(padding: EdgeInsets.only(top: i == 0 ? 0 : 12), child: SizedBox(width: double.infinity, child: buttons[i]))]),
        // material
        if ((mat.list.isNotEmpty || s.canEditProject) && status != 'batal')
          AppCard(onTap: () => push(context, MaterialsScreen(id: id)), children: [
            TitleSub(
              'Material',
              sub: mat.list.isNotEmpty ? '${mat.list.length} barang · ${mat.arrived} sudah tiba' : 'Belum ada kebutuhan material',
              trailing: mat.late > 0
                  ? Pill('bad', '${mat.late} terlambat')
                  : mat.soon > 0
                      ? Pill('warn', '${mat.soon} siapkan')
                      : mat.list.isNotEmpty
                          ? (mat.arrived == mat.list.length ? const Pill('ok', 'Semua tiba') : const Pill('off', 'Sesuai jadwal'))
                          : null,
            ),
            if (matNext != null && matNext.a.level > 0)
              Text('${txt(matNext.m['name'])} ${numStr(matNext.m['qty'])} ${txt(matNext.m['unit'])}: ${matNext.a.why}', style: ts(context, 16, color: pal.status(matNext.a.key).$2)),
            _link(context, mat.list.isNotEmpty ? 'Buka daftar material' : 'Isi kebutuhan material'),
          ]),
        // anggaran (admin & keluarga)
        if (s.canSeeFinance)
          AppCard(children: [
            RowBetween(
              Text('Anggaran total proyek (nilai kontrak)', style: ts(context, 14, s: true, color: pal.text2)),
              s.canEditProject
                  ? InkWell(onTap: () => push(context, EditProjectScreen(id: id)), child: Padding(padding: const EdgeInsets.all(4), child: Text(budget > 0 ? 'Ubah' : 'Isi', style: ts(context, 14, b: true, color: pal.accent))))
                  : null,
            ),
            budget > 0 ? Text(rupiah(budget), style: ts(context, 24, b: true)) : Text('Belum diisi', style: ts(context, 24, b: true, color: pal.text2)),
            if (s.canAddPurchase) Btn('Catat pembelian', icon: Icons.payments_outlined, kind: BtnKind.soft, onPressed: () => push(context, PurchaseScreen(projectId: id))),
            Text('Rincian tagihan dan keuangan ada di dashboard laptop.', style: ts(context, 14, color: pal.text2)),
          ]),
        // dokumentasi
        if (doc.total > 0)
          AppCard(onTap: () => push(context, DocsScreen(id: id)), children: [
            TitleSub(
              'Dokumentasi foto',
              sub: '${doc.isSta ? '${doc.pts.length} titik STA · ${fmtSta(doc.pts.first)} s.d. ${fmtSta(doc.pts.last)}' : 'Seluruh proyek'} · tahap ${doc.ms.join(' / ')}%',
              trailing: doc.missing > 0 ? Pill('bad', '${doc.missing} kurang') : Pill('ok', doc.have == doc.total ? 'Lengkap' : 'Sesuai jadwal'),
            ),
            ProgressLine(doc.pct),
            Text('${doc.have} dari ${doc.total} foto wajib sudah ada', style: ts(context, 14, color: pal.text2)),
            if (doc.flagged > 0)
              Row(children: [const ShapeIcon('warn'), const SizedBox(width: 6), Text('${doc.flagged} foto perlu dicek', style: ts(context, 14, s: true, color: pal.warnInk))]),
            _link(context, 'Buka tabel dokumentasi'),
          ]),
        // foto
        AppCard(children: [
          RowBetween(
            Text('Foto', style: ts(context, 18, b: true)),
            photos.isNotEmpty
                ? InkWell(onTap: () => push(context, PhotosScreen(id: id)), child: Padding(padding: const EdgeInsets.all(4), child: Text('Lihat semua ${photos.length}', style: ts(context, 14, b: true, color: pal.accent))))
                : null,
          ),
          if (photos.isEmpty)
            Text(s.projectLoaded(id) || !s.online ? 'Belum ada foto.' : 'Memuat foto…', style: ts(context, 14, color: pal.text2))
          else
            Row(children: [
              for (var i = 0; i < 3; i++) ...[
                if (i > 0) const SizedBox(width: 8),
                Expanded(
                  child: i < photos.length
                      ? GestureDetector(
                          onTap: () => push(context, PhotosScreen(id: id)),
                          child: AspectRatio(
                            aspectRatio: 1,
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(12),
                              child: Stack(fit: StackFit.expand, children: [
                                PhotoView(photos[i]),
                                Positioned(
                                  left: 0,
                                  right: 0,
                                  bottom: 0,
                                  child: Container(
                                    color: const Color(0x99000000),
                                    padding: const EdgeInsets.symmetric(vertical: 2, horizontal: 6),
                                    child: Text(phases[photos[i]['phase']] ?? '', style: const TextStyle(color: Colors.white, fontSize: 12)),
                                  ),
                                ),
                              ]),
                            ),
                          ),
                        )
                      : const SizedBox.shrink(),
                ),
              ],
            ]),
        ]),
        // laporan terakhir
        AppCard(children: [
          RowBetween(
            Text('Laporan terakhir', style: ts(context, 18, b: true)),
            reports.isNotEmpty
                ? InkWell(onTap: () => push(context, ReportsScreen(id: id)), child: Padding(padding: const EdgeInsets.all(4), child: Text('Semua ${reports.length}', style: ts(context, 14, b: true, color: pal.accent))))
                : null,
          ),
          if (lastReport == null)
            Text('Belum ada laporan.', style: ts(context, 14, color: pal.text2))
          else ...[
            Text(
              [
                relDay(lastReport['report_date']),
                s.nameOf(str(lastReport['created_by'])),
                if (lastReport['kind'] == 'harian' && lastReport['workers'] != null) '${lastReport['workers']} pekerja',
                if (lastReport['_pending'] == true) 'belum terkirim',
              ].where((e) => e.isNotEmpty).join(' · '),
              style: ts(context, 14, color: pal.text2),
            ),
            Text.rich(TextSpan(children: [
              if (lastReport['kind'] == 'komplain') TextSpan(text: 'Komplain: ', style: ts(context, 16, b: true, color: pal.dark ? pal.badInk : pal.badFill)),
              TextSpan(text: txt(lastReport['work_done']), style: ts(context, 16)),
            ])),
            if (txt(lastReport['issues']).isNotEmpty) Note(txt(lastReport['issues']), kind: 'warn'),
          ],
        ]),
        // klien & lokasi
        _ClientFold(p: p, cond: c),
      ],
    );
  }

  Widget _link(BuildContext context, String t) => Row(children: [
        Text(t, style: ts(context, 16, b: true, color: context.pal.accent)),
        Icon(Icons.chevron_right, size: 20, color: context.pal.accent),
      ]);

  Future<void> _setStage(BuildContext context, Rec p, String k) async {
    final patch = <String, dynamic>{'status': k};
    if (k == 'selesai' && prog(p) < 100) patch['progress'] = 100;
    try {
      await Store.I.updateProject(txt(p['id']), patch);
      if (context.mounted) savedToast(context, 'Tahap ${stages[k]}');
    } catch (e) {
      if (context.mounted) errorToast(context, e);
    }
  }

  void _more(BuildContext context, Rec p) {
    final s = Store.I;
    openSheet(context, 'Pilihan', (c) => Column(children: [
          Tile(icon: Icons.chat_outlined, title: 'Bagikan ke WhatsApp', onTap: () {
            Navigator.pop(c);
            _share(context, p);
          }),
          if (hasCoord(p)) ...[
            const SizedBox(height: 8),
            Tile(icon: Icons.navigation_outlined, title: 'Navigasi ke lokasi', onTap: () {
              Navigator.pop(c);
              openUrl(context, gnav(p['lat'], p['lng']));
            }),
          ],
          if (s.canEditProject) ...[
            const SizedBox(height: 8),
            Tile(icon: Icons.linear_scale, title: 'Ubah tahap', sub: 'Sekarang: ${stages[p['status']]}', onTap: () {
              Navigator.pop(c);
              _stageSheet(context, p);
            }),
            const SizedBox(height: 8),
            Tile(icon: Icons.edit_outlined, title: 'Ubah data proyek', onTap: () {
              Navigator.pop(c);
              push(context, EditProjectScreen(id: txt(p['id'])));
            }),
            const SizedBox(height: 8),
            Tile(icon: Icons.delete_outline, title: 'Hapus proyek', danger: true, onTap: () async {
              Navigator.pop(c);
              final ok = await confirm(context, 'Hapus proyek "${p['name']}" beserta semua foto, laporan, dan catatan keuangannya? Tidak bisa dibatalkan.', yes: 'Hapus', danger: true);
              if (!ok || !context.mounted) return;
              try {
                await s.deleteProject(txt(p['id']));
                if (context.mounted) {
                  toast(context, 'Proyek dihapus');
                  Navigator.pop(context);
                }
              } catch (e) {
                if (context.mounted) errorToast(context, e);
              }
            }),
          ],
        ]));
  }

  void _stageSheet(BuildContext context, Rec p) {
    var pick = txt(p['status']);
    openSheet(context, 'Ubah tahap', (c) => StatefulBuilder(
          builder: (c, set) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (final k in stages.keys) ...[
              Material(
                color: pick == k ? c.pal.accentSoft : c.pal.card,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: pick == k ? c.pal.accent : c.pal.cardLine, width: pick == k ? 2 : 1)),
                child: InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: () => set(() => pick = k),
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Row(children: [
                      Icon(pick == k ? Icons.radio_button_checked : Icons.radio_button_off, color: pick == k ? c.pal.accent : c.pal.text2),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(stages[k]!, style: ts(c, 16, b: true)),
                          Text(stageHint[k]!, style: ts(c, 14, color: c.pal.text2)),
                        ]),
                      ),
                    ]),
                  ),
                ),
              ),
              const SizedBox(height: 8),
            ],
            const SizedBox(height: 8),
            Btn('Simpan tahap', onPressed: () {
              Navigator.pop(c);
              if (pick != p['status']) _setStage(context, p, pick);
            }),
          ]),
        ));
  }

  void _share(BuildContext context, Rec p) {
    final lines = [
      '*${p['code'] != null ? '${p['code']} — ' : ''}${p['name']}*',
      'Tahap: ${stages[p['status']]}${deal.contains(p['status']) ? ' (${prog(p)}%)' : ''}',
      if (txt(p['work_type']).isNotEmpty) 'Pekerjaan: ${p['work_type']}',
      if (txt(p['client_name']).isNotEmpty) 'Klien: ${p['client_name']}${txt(p['client_phone']).isNotEmpty ? ' · ${p['client_phone']}' : ''}',
      if (txt(p['address']).isNotEmpty) 'Alamat: ${p['address']}',
      if ((dbl(p['area_m2']) ?? 0) > 0) 'Ukuran: ${p['length_m'] != null && p['width_m'] != null ? '${numStr(p['length_m'])} × ${numStr(p['width_m'])} m = ' : ''}${numStr(p['area_m2'])} m²',
      if (hasCoord(p)) 'Titik lokasi: ${gmaps(p['lat'], p['lng'])}',
      if (txt(p['target_date']).isNotEmpty) 'Target selesai: ${fmtDate(p['target_date'])}',
      if (txt(p['notes']).isNotEmpty) 'Catatan: ${p['notes']}',
    ];
    shareWhatsApp(context, lines.join('\n'));
  }
}

/// Bagian "Klien dan lokasi" (terlipat). Peta dibuat saat dibuka.
class _ClientFold extends StatefulWidget {
  const _ClientFold({required this.p, required this.cond});
  final Rec p;
  final Cond cond;
  @override
  State<_ClientFold> createState() => _ClientFoldState();
}

class _ClientFoldState extends State<_ClientFold> {
  bool _open = false, _sat = false;

  @override
  Widget build(BuildContext context) {
    final p = widget.p, pal = context.pal, s = Store.I;
    final client = [txt(p['client_name']), txt(p['address'])].where((e) => e.isNotEmpty).join(' · ');
    final size = (dbl(p['area_m2']) ?? 0) > 0
        ? '${p['length_m'] != null && p['width_m'] != null ? '${numStr(p['length_m'])} × ${numStr(p['width_m'])} m = ' : ''}${numStr(p['area_m2'])} m²'
        : '–';
    return AppCard(padding: EdgeInsets.zero, gap: 0, children: [
      InkWell(
        onTap: () => setState(() => _open = !_open),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: TitleSub('Klien dan lokasi', sub: client.isEmpty ? 'Belum diisi' : client, trailing: Icon(_open ? Icons.expand_less : Icons.expand_more, color: pal.text2)),
        ),
      ),
      if (_open)
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (hasCoord(p))
              ClipRRect(
                borderRadius: BorderRadius.circular(16),
                child: SizedBox(
                  height: 220,
                  child: Stack(children: [
                    FlutterMap(
                      options: MapOptions(initialCenter: LatLng(dbl(p['lat'])!, dbl(p['lng'])!), initialZoom: 17),
                      children: [
                        mapTiles(_sat),
                        MarkerLayer(markers: [
                          Marker(
                            point: LatLng(dbl(p['lat'])!, dbl(p['lng'])!),
                            width: 30,
                            height: 30,
                            child: Stack(alignment: Alignment.center, children: [
                              ShapeIcon(widget.cond.key, size: 30, color: Colors.white),
                              ShapeIcon(widget.cond.key, size: 22, color: widget.cond.key == 'off' ? const Color(0xFF4B5563) : Pal.light.status(widget.cond.key).$3),
                            ]),
                          ),
                        ]),
                      ],
                    ),
                    Positioned(right: 8, top: 8, child: MapTypeToggle(sat: _sat, onChanged: (v) => setState(() => _sat = v))),
                  ]),
                ),
              )
            else
              Note(
                'Titik lokasi belum dicatat.',
                kind: 'warn',
                icon: Icons.place_outlined,
                child: s.canEditProject
                    ? InkWell(onTap: () => push(context, EditProjectScreen(id: txt(p['id']))), child: Text('Isi sekarang', style: ts(context, 16, b: true, color: pal.warnInk).copyWith(decoration: TextDecoration.underline)))
                    : null,
              ),
            const SizedBox(height: 8),
            KV('Klien', txt(p['client_name'])),
            if (txt(p['client_phone']).isNotEmpty)
              KV('No. HP', null,
                  child: Wrap(alignment: WrapAlignment.end, spacing: 8, children: [
                    Btn('Telepon', icon: Icons.phone_outlined, kind: BtnKind.soft, small: true, onPressed: () => openUrl(context, telHref(str(p['client_phone'])))),
                    Btn('WA', icon: Icons.chat_outlined, kind: BtnKind.soft, small: true, onPressed: () => openUrl(context, waHref(str(p['client_phone'])))),
                  ])),
            KV('Alamat', txt(p['address'])),
            KV('Nama lokasi', txt(p['location_name'])),
            KV('Pekerjaan', txt(p['work_type'])),
            KV('Perusahaan', txt(p['company'])),
            KV('Ukuran', size),
            if (hasCoord(p))
              KV('Titik', null,
                  child: Row(mainAxisAlignment: MainAxisAlignment.end, children: [
                    Flexible(child: Text(coordStr(p['lat'], p['lng']), style: ts(context, 14).copyWith(fontFamily: 'monospace'))),
                    IconButton(
                      tooltip: 'Salin koordinat',
                      icon: const Icon(Icons.copy, size: 20),
                      onPressed: () async {
                        await Clipboard.setData(ClipboardData(text: coordStr(p['lat'], p['lng'])));
                        if (context.mounted) toast(context, 'Koordinat disalin');
                      },
                    ),
                  ])),
            if (txt(p['start_date']).isNotEmpty) KV('Mulai', fmtDate(p['start_date'])),
            if (txt(p['notes']).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Note(txt(p['notes']))),
            const SizedBox(height: 8),
            Text('Dicatat ${fmtDateTime(p['created_at'])}${s.nameOf(str(p['created_by'])).isNotEmpty ? ' oleh ${s.nameOf(str(p['created_by']))}' : ''}',
                style: ts(context, 14, color: pal.text2)),
          ]),
        ),
    ]);
  }
}
