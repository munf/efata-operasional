// DOKUMENTASI FOTO: tabel STA × tahap, dan formulir foto dokumentasi.
// Sama dengan viewDocs / viewDocEntry di app/js/app.js.
import 'dart:async';

import 'package:flutter/material.dart';

import '../../data/remote.dart';
import '../../data/store.dart';
import '../../logic/format.dart';
import '../../logic/rules.dart';
import '../../services/stamp.dart';
import '../app.dart';
import '../camera.dart';
import '../photo_picker.dart';
import '../theme.dart';
import '../widgets.dart';
import 'photos.dart';
import 'survey.dart';

Widget _notFound(BuildContext context) => AppPage(children: [
      EmptyState(
        icon: Icons.image_outlined,
        title: 'Proyek tidak ditemukan',
        action: Btn('Ke daftar proyek', onPressed: () => Nav.go(context, 'proyek')),
      ),
    ]);

Widget _noDocs(BuildContext context, String id) => AppPage(children: [
      EmptyState(
        icon: Icons.image_outlined,
        title: 'Dokumentasi tidak diwajibkan',
        body: 'Proyek ini belum punya tahap foto wajib.',
        action: Store.I.canEditProject ? Btn('Atur di data proyek', onPressed: () => push(context, EditProjectScreen(id: id))) : null,
      ),
    ]);

// =====================================================================================
// TABEL DOKUMENTASI
// =====================================================================================
class DocsScreen extends StatefulWidget {
  const DocsScreen({super.key, required this.id});
  final String id;
  @override
  State<DocsScreen> createState() => _DocsScreenState();
}

class _DocsScreenState extends State<DocsScreen> {
  @override
  void initState() {
    super.initState();
    unawaited(Store.I.openProject(widget.id));
  }

  void _openEntry(DocCell c) {
    final p = Store.I.project(widget.id);
    if (p != null) openCamera(context, p, sta: c.pt, milestone: c.m);
  }

  void _tapCell(DocCell c, DocStatus doc, Map<String, Rec> byId) {
    final s = Store.I;
    if (c.photos.isEmpty) {
      if (s.canAddField) {
        _openEntry(c);
      } else {
        toast(context, '${staLabel(c.pt)} · ${c.m}%: belum ada foto', kind: 'warn');
      }
      return;
    }
    final full = [for (final x in c.photos) byId[txt(x['id'])] ?? x];
    if (full.length == 1) {
      openPhoto(context, full.first, flags: doc.flags[txt(full.first['id'])]);
      return;
    }
    openSheet<void>(context, '${staLabel(c.pt)} · ${c.m}%', (sc) {
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        GridView.count(
          crossAxisCount: 3,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 8,
          crossAxisSpacing: 8,
          children: [
            for (final x in full)
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: GestureDetector(
                  onTap: () => openPhoto(sc, x, flags: doc.flags[txt(x['id'])]),
                  child: Stack(fit: StackFit.expand, children: [
                    PhotoView(x),
                    Positioned(
                      left: 0,
                      right: 0,
                      bottom: 0,
                      child: Container(
                        color: const Color(0xB3000000),
                        padding: const EdgeInsets.symmetric(vertical: 4, horizontal: 6),
                        child: Text(
                          '${fmtShort(x['taken_at'])}${doc.flags.containsKey(txt(x['id'])) ? ' · perlu dicek' : ''}',
                          style: const TextStyle(color: Colors.white, fontSize: 12),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ),
                  ]),
                ),
              ),
          ],
        ),
        if (Store.I.canAddField) ...[
          const SizedBox(height: 16),
          Btn('Tambah foto', icon: Icons.photo_camera_outlined, kind: BtnKind.soft, onPressed: () {
            Navigator.pop(sc);
            _openEntry(c);
          }),
        ],
      ]);
    });
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Store.I,
        builder: (context, _) {
          final s = Store.I;
          final p = s.project(widget.id);
          if (p == null) return _notFound(context);
          final doc = s.docOf(p);
          if (doc.total == 0) return _noDocs(context, widget.id);
          return _content(context, p, doc);
        },
      );

  Widget _content(BuildContext context, Rec p, DocStatus doc) {
    final s = Store.I, pal = context.pal;
    final isSta = doc.isSta;
    // Foto lengkap (dengan alamat file) menurut id; foto di indeks dipakai bila belum dimuat
    final byId = <String, Rec>{};
    for (final c in doc.cells.values) {
      for (final x in c.photos) {
        byId[txt(x['id'])] = x;
      }
    }
    for (final x in s.photosOf(widget.id)) {
      if (x['milestone'] != null) byId[txt(x['id'])] = x;
    }
    final flagged = byId.values.where((x) => doc.flags.containsKey(txt(x['id']))).toList();
    final next = doc.next;
    final iv = dbl(p['sta_interval_m']);
    final sub = '${isSta ? 'STA ${fmtSta(doc.pts.first)} s.d. ${fmtSta(doc.pts.last)} · tiap ${numStr((iv == null || iv == 0) ? 25 : iv)} m · ' : ''}'
        'tahap ${doc.ms.join(' / ')}%';

    Widget legend(String kind, String word, Color color) => Row(mainAxisSize: MainAxisSize.min, children: [
          ShapeIcon(kind, size: 14),
          const SizedBox(width: 6),
          Text(word, style: ts(context, 14, s: true, color: color)),
        ]);

    return AppPage(title: txt(p['name']), children: [
      H1('Dokumentasi foto', sub: sub),
      AppCard(children: [
        RowBetween(
          Text('Kelengkapan', style: ts(context, 14, s: true, color: pal.text2)),
          Text('${doc.pct}%', style: ts(context, 24, b: true)),
        ),
        ProgressLine(doc.pct),
        Text('${doc.have} dari ${doc.total} foto wajib · progres proyek ${prog(p)}%', style: ts(context, 14, color: pal.text2)),
        Wrap(spacing: 16, runSpacing: 8, children: [
          legend('ok', 'Ada', pal.okInk),
          legend('bad', 'Kurang', pal.badInk),
          legend('off', 'Belum waktunya', pal.text2),
        ]),
      ]),
      if (doc.missing > 0)
        Note('${doc.missing} foto wajib belum ada. Tahap foto wajib diisi begitu progres proyek mencapai tahap itu.', kind: 'bad'),
      if (flagged.isNotEmpty)
        Note(
          '',
          kind: 'warn',
          title: '${flagged.length} foto perlu dicek',
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (final x in flagged.take(4))
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  '${x['sta_m'] != null ? 'STA ${fmtSta(x['sta_m'])}' : 'Proyek'} · ${txt(x['milestone'])}%: ${(doc.flags[txt(x['id'])] ?? const <String>[]).join('; ')}',
                  style: ts(context, 14, color: pal.warnInk),
                ),
              ),
            if (flagged.length > 4)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text('dan ${flagged.length - 4} lainnya', style: ts(context, 14, color: pal.warnInk)),
              ),
          ]),
        ),
      if (s.canAddField && next != null)
        Btn('Foto ${staLabel(next.pt)} · ${next.m}%', icon: Icons.photo_camera_outlined, onPressed: () => _openEntry(next)),
      AppCard(padding: const EdgeInsets.all(12), gap: 6, children: [
        Row(children: [
          SizedBox(width: 76, child: Text(isSta ? 'STA' : '', style: ts(context, 14, s: true, color: pal.text2))),
          for (final m in doc.ms)
            Expanded(child: Text('$m%', textAlign: TextAlign.center, style: ts(context, 14, s: true, color: pal.text2))),
        ]),
        for (final pt in doc.pts)
          Row(children: [
            SizedBox(width: 76, child: Text(pt == null ? 'Proyek' : fmtSta(pt), style: ts(context, 14, b: true))),
            for (final m in doc.ms)
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 3),
                  child: _cell(context, doc, doc.cells[cellKey(pt, m)], byId),
                ),
              ),
          ]),
      ]),
    ]);
  }

  Widget _cell(BuildContext context, DocStatus doc, DocCell? c, Map<String, Rec> byId) {
    final pal = context.pal;
    if (c == null) return const SizedBox(height: 44);
    final has = c.photos.isNotEmpty;
    final flag = has && c.photos.any((x) => doc.flags.containsKey(txt(x['id'])));
    final Color bg, fg;
    final BorderSide side;
    final Widget inner;
    final String label;
    final where = '${staLabel(c.pt)}, tahap ${c.m}%';
    if (has) {
      bg = pal.okBg;
      fg = pal.okInk;
      side = BorderSide(color: flag ? pal.warnFill : pal.okFill, width: flag ? 3 : 1.5);
      inner = c.photos.length > 1 ? Text('${c.photos.length}', style: ts(context, 16, b: true, color: fg)) : const ShapeIcon('ok', size: 14);
      label = '$where: ${c.photos.length} foto${flag ? ', perlu dicek' : ''}';
    } else if (c.due) {
      bg = pal.badBg;
      fg = pal.badInk;
      side = BorderSide(color: pal.badFill, width: 1.5);
      inner = const ShapeIcon('bad', size: 14);
      label = '$where: kurang';
    } else {
      bg = pal.tint;
      fg = pal.text2;
      side = BorderSide.none;
      inner = const ShapeIcon('off', size: 14);
      label = '$where: belum waktunya';
    }
    return Semantics(
      button: true,
      label: label,
      child: Material(
        color: bg,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: side),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: () => _tapCell(c, doc, byId),
          child: SizedBox(height: 44, child: Center(child: inner)),
        ),
      ),
    );
  }
}

// =====================================================================================
// FOTO DOKUMENTASI (satu titik STA + tahap)
// =====================================================================================
class DocEntryScreen extends StatefulWidget {
  const DocEntryScreen({super.key, required this.id, this.sta, this.m, this.fromDocs = false});
  final String id;
  final double? sta;
  final int? m;

  /// Dibuka dari tabel dokumentasi: setelah simpan cukup kembali.
  final bool fromDocs;
  @override
  State<DocEntryScreen> createState() => _DocEntryScreenState();
}

class _DocEntryScreenState extends State<DocEntryScreen> {
  late final PhotoPickerController _ctl;
  final _cap = TextEditingController();
  bool _init = false;
  double? _pt;
  int? _m;
  String? _err;
  bool _busy = false;
  String _busyText = 'Simpan foto';

  @override
  void initState() {
    super.initState();
    unawaited(Store.I.openProject(widget.id));
    _ctl = PhotoPickerController(
      stamp: () => StampCtx(Store.I.project(widget.id), stampLastLine('', '', staM: _pt, milestone: _m)),
    );
  }

  @override
  void dispose() {
    _ctl.dispose();
    _cap.dispose();
    super.dispose();
  }

  double? _near(List<double?> pts, double v) {
    double? best = pts.first;
    for (final q in pts) {
      if (q == null) continue;
      if (best == null || (q - v).abs() < (best - v).abs()) best = q;
    }
    return best;
  }

  /// Pilihan awal (sekali) dan penyesuaian bila titik/tahap proyek berubah.
  void _settle(DocStatus doc) {
    final isSta = doc.isSta;
    if (!_init) {
      _init = true;
      final next = doc.next;
      final sta = widget.sta;
      _pt = isSta ? (sta != null ? _near(doc.pts, sta) : (next != null ? next.pt : doc.pts.first)) : null;
      final wm = widget.m;
      _m = wm != null && doc.ms.contains(wm) ? wm : (next != null ? next.m : doc.ms.first);
    }
    if (!isSta) {
      _pt = null;
    } else if (!doc.pts.contains(_pt)) {
      _pt = _near(doc.pts, _pt ?? doc.pts.first ?? 0.0);
    }
    if (!doc.ms.contains(_m)) _m = doc.ms.first;
  }

  String _cellWord(DocStatus doc, double? q, int mm) {
    final c = doc.cells[cellKey(q, mm)];
    if (c == null) return '';
    return c.photos.isNotEmpty ? '${c.photos.length} foto' : c.due ? 'kurang' : 'belum waktunya';
  }

  Future<void> _save(Rec p) async {
    final m = _m;
    if (m == null) return;
    if (_ctl.isEmpty) {
      setState(() => _err = 'Ambil foto dulu.');
      return;
    }
    final pt = _pt;
    setState(() {
      _busy = true;
      _err = null;
      _busyText = 'Menyimpan…';
    });
    try {
      final list = await _ctl.finalize(onProgress: (i, n) {
        if (mounted) setState(() => _busyText = 'Memproses foto $i dari $n…');
      });
      final phase = m == 0 ? 'sebelum' : m == 100 ? 'sesudah' : 'progres';
      await savePhotos(p, list, phase, _cap.text.trim(), staM: pt, milestone: m);
      if (!mounted) return;
      savedToast(context, 'Foto ${staLabel(pt)} · $m%');
      if (widget.fromDocs) {
        Navigator.pop(context);
      } else {
        replace(context, DocsScreen(id: widget.id));
      }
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
          if (!s.canAddField) {
            return AppPage(children: [
              EmptyState(
                icon: Icons.edit_outlined,
                title: 'Peran Keluarga hanya melihat',
                body: 'Pencatatan dilakukan admin dan mandor.',
                action: Btn('Kembali', onPressed: () => Navigator.pop(context)),
              ),
            ]);
          }
          final p = s.project(widget.id);
          if (p == null) return _notFound(context);
          final doc = s.docOf(p);
          if (doc.total == 0) return _noDocs(context, widget.id);
          _settle(doc);
          return _content(context, p, doc);
        },
      );

  Widget _content(BuildContext context, Rec p, DocStatus doc) {
    final pal = context.pal;
    final isSta = doc.isSta;
    final m = _m ?? doc.ms.first;
    final pt = _pt;
    final c = doc.cells[cellKey(pt, m)];
    final where = '${staLabel(pt)} · $m%';
    final n = c?.photos.length ?? 0;
    final info = n > 0
        ? '$where sudah punya $n foto. Foto baru akan ditambahkan.'
        : '$where belum punya foto${c != null && c.due ? ' dan sudah wajib diisi' : ''}.';
    return AppPage(title: 'Dokumentasi foto', children: [
      H1('Foto dokumentasi', sub: txt(p['name'])),
      if (isSta && pt != null)
        Field(
          'Titik STA',
          child: Select<double>(
            value: pt,
            items: [
              for (final q in doc.pts)
                if (q != null) (q, 'STA ${fmtSta(q)} · ${_cellWord(doc, q, m)}'),
            ],
            onChanged: (v) {
              setState(() => _pt = v);
              _ctl.refresh();
            },
          ),
        ),
      Field(
        'Tahap progres',
        child: Seg<int>(
          options: [for (final mm in doc.ms) (mm, '$mm%')],
          value: m,
          onChanged: (v) {
            setState(() => _m = v);
            _ctl.refresh();
          },
        ),
      ),
      Note(info),
      PhotoPickerField(_ctl),
      Field('Keterangan (boleh kosong)', child: Input(controller: _cap, hint: 'Pemadatan lapis pondasi', maxLength: 60)),
      Text('Ambil langsung dengan tombol Kamera. Foto dari galeri tetap diterima, tetapi ditandai untuk dicek.',
          style: ts(context, 14, color: pal.text2)),
      if (_err != null) ErrText(_err),
      Btn(_busy ? _busyText : 'Simpan foto', busy: _busy, onPressed: () => _save(p)),
    ]);
  }
}
