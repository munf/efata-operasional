// CATAT (satu pintu): pilih jenis catatan → pilih proyek → isi.
// Sama dengan viewCatat / viewPick / viewEntry di app/js/app.js. Simpan selalu langsung
// (masuk antrean di HP), terkirim otomatis saat ada sinyal.
import 'package:flutter/material.dart';

import '../../config.dart';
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
import 'detail.dart';
import 'docs.dart';
import 'materials.dart';
import 'photos.dart';
import 'purchase.dart';
import 'survey.dart';

Widget _viewerOnly(BuildContext context, {bool back = true}) => AppPage(back: back, children: [
      EmptyState(
        icon: Icons.edit_outlined,
        title: 'Peran Keluarga hanya melihat',
        body: 'Pencatatan dilakukan admin dan mandor.',
        action: Btn('Ke beranda', onPressed: () => Nav.go(context, 'beranda')),
      ),
    ]);

// =====================================================================================
// MENU CATAT
// =====================================================================================
class CatatScreen extends StatelessWidget {
  const CatatScreen({super.key});

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Store.I,
        builder: (context, _) {
          final s = Store.I;
          if (!s.canAddField) return _viewerOnly(context, back: false);
          void pick(String kind) => push(context, PickProjectScreen(kind: kind));
          return AppPage(back: false, children: [
            const H1('Catat apa?'),
            if (s.canSurvey)
              Tile(
                big: true,
                accent: true,
                icon: Icons.place_outlined,
                title: 'Survei lokasi baru',
                sub: 'Titik GPS, klien, ukuran, foto awal',
                onTap: () => push(context, const SurveyScreen()),
              ),
            Tile(
              big: true,
              icon: Icons.photo_camera_outlined,
              title: 'Foto dokumentasi',
              sub: 'Per STA dan tahap 0–100%, dicek kelengkapannya',
              onTap: () => pick('dokumentasi'),
            ),
            if (s.canAddPurchase)
              Tile(
                big: true,
                icon: Icons.payments_outlined,
                title: 'Pembelian',
                sub: 'Foto struk, rincian barang, harga',
                onTap: () => push(context, const PurchaseScreen()),
              ),
            Tile(
              big: true,
              icon: Icons.inventory_2_outlined,
              title: s.canEditProject ? 'Material' : 'Material tiba',
              sub: s.canEditProject ? 'Kebutuhan, pengingat, tandai tiba' : 'Tandai material yang sudah sampai di lokasi',
              onTap: () => pick('material'),
            ),
            Tile(
              big: true,
              icon: Icons.description_outlined,
              title: 'Laporan harian',
              sub: 'Progres, jumlah pekerja, kendala',
              onTap: () => pick('laporan'),
            ),
            Tile(
              big: true,
              danger: true,
              icon: Icons.flag_outlined,
              title: 'Komplain klien',
              sub: 'Keluhan dan rencana perbaikan',
              onTap: () => pick('komplain'),
            ),
            Tile(
              big: true,
              icon: Icons.image_outlined,
              title: 'Foto lain',
              sub: 'Foto bebas di luar dokumentasi wajib',
              onTap: () => pick('foto'),
            ),
            const Note('Tanpa sinyal tetap bisa dicatat. Data terkirim otomatis saat ada sinyal.', icon: Icons.cloud_off),
          ]);
        },
      );
}

// =====================================================================================
// PILIH PROYEK
// =====================================================================================
const _pickTitle = {
  'laporan': 'Laporan harian',
  'foto': 'Foto lain',
  'komplain': 'Komplain klien',
  'dokumentasi': 'Foto dokumentasi',
  'material': 'Material',
};

class PickProjectScreen extends StatefulWidget {
  const PickProjectScreen({super.key, required this.kind});
  final String kind;
  @override
  State<PickProjectScreen> createState() => _PickProjectScreenState();
}

class _PickProjectScreenState extends State<PickProjectScreen> {
  final _q = TextEditingController();
  late final Listenable _changes = Listenable.merge([Store.I, _q]);

  @override
  void dispose() {
    _q.dispose();
    super.dispose();
  }

  List<Rec> _pool(Store s) {
    final kind = widget.kind;
    DocStatus? docOf(Rec p) => s.docIdx[txt(p['id'])];
    int docTotal(Rec p) => docOf(p)?.total ?? 0;
    int docMissing(Rec p) => docOf(p)?.missing ?? 0;
    int matScore(Rec p) {
      final mo = s.matOf(p);
      return mo.late * 100 + mo.soon;
    }

    final list = s.projects.where((p) {
      final st = txt(p['status']);
      switch (kind) {
        case 'laporan':
          return st == 'berjalan' || st == 'komplain';
        case 'komplain':
          return st == 'berjalan' || st == 'selesai' || st == 'komplain';
        case 'dokumentasi':
          return st != 'batal' && docTotal(p) > 0;
        case 'material':
          return isActive(p) && (s.canEditProject || s.matOf(p).list.any((m) => m['status'] != 'tiba'));
        default:
          return st != 'batal';
      }
    }).toList();
    if (kind == 'dokumentasi') {
      list.sort((a, b) {
        final d = docMissing(b) - docMissing(a);
        return d != 0 ? d : s.byUrgency(a, b);
      });
    } else if (kind == 'material') {
      list.sort((a, b) {
        final d = matScore(b) - matScore(a);
        return d != 0 ? d : s.byUrgency(a, b);
      });
    } else {
      list.sort(s.byUrgency);
    }
    return list;
  }

  Widget _pill(Store s, Rec p) {
    if (widget.kind == 'material') {
      final mo = s.matOf(p);
      final left = mo.list.where((m) => m['status'] != 'tiba').length;
      if (mo.late > 0) return Pill('bad', '${mo.late} terlambat');
      if (mo.soon > 0) return Pill('warn', '${mo.soon} siapkan');
      if (left > 0) return Pill('off', '$left belum tiba');
      return Pill('ok', mo.list.isNotEmpty ? 'Semua tiba' : 'Belum diisi');
    }
    if (widget.kind == 'dokumentasi') {
      final d = s.docIdx[txt(p['id'])];
      final missing = d?.missing ?? 0;
      return missing > 0 ? Pill('bad', '$missing kurang') : Pill('ok', '${d?.pct ?? 100}%');
    }
    return Pill.cond(s.cond(p));
  }

  void _open(String id) {
    switch (widget.kind) {
      case 'material':
        push(context, MaterialsScreen(id: id));
        break;
      case 'dokumentasi':
      case 'foto':
        {
          final p = Store.I.project(id);
          if (p != null) openCamera(context, p);
          break;
        }
      default:
        push(context, EntryScreen(kind: widget.kind, id: id));
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: _changes,
        builder: (context, _) {
          final s = Store.I, pal = context.pal;
          if (!s.canAddField) return _viewerOnly(context);
          final q = _q.text.trim().toLowerCase();
          final rows = _pool(s)
              .where((p) => q.isEmpty || [p['name'], p['client_name'], p['address']].any((v) => txt(v).toLowerCase().contains(q)))
              .toList();
          return AppPage(children: [
            H1(_pickTitle[widget.kind] ?? 'Catat', sub: 'Pilih proyeknya.'),
            TextField(
              controller: _q,
              style: ts(context, 16),
              textInputAction: TextInputAction.search,
              decoration: const InputDecoration(hintText: 'Cari nama proyek', prefixIcon: Icon(Icons.search)),
            ),
            ListCard(rows: [
              if (rows.isEmpty)
                Padding(
                  padding: const EdgeInsets.all(20),
                  child: Text(widget.kind == 'laporan' ? 'Belum ada proyek berjalan.' : 'Tidak ada proyek yang cocok.',
                      style: ts(context, 14, color: pal.text2)),
                ),
              for (final p in rows)
                ListRow(
                  title: txt(p['name']),
                  sub: '${stages[txt(p['status'])] ?? txt(p['status'])}${txt(p['client_name']).isNotEmpty ? ' · ${txt(p['client_name'])}' : ''}',
                  trailing: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 170), child: _pill(s, p)),
                  onTap: () => _open(txt(p['id'])),
                ),
            ]),
          ]);
        },
      );
}

// =====================================================================================
// ISI: FOTO LAIN · LAPORAN HARIAN · KOMPLAIN
// =====================================================================================
class EntryScreen extends StatefulWidget {
  const EntryScreen({super.key, required this.kind, required this.id});
  final String kind; // foto · laporan · komplain
  final String id;
  @override
  State<EntryScreen> createState() => _EntryScreenState();
}

class _EntryScreenState extends State<EntryScreen> {
  late final PhotoPickerController _ctl;
  final _cap = TextEditingController();
  final _text = TextEditingController();
  final _issues = TextEditingController();
  String? _phase;
  String _date = today();
  double? _progress;
  int _workers = 0;
  bool _setKomplain = true;
  String? _err;
  bool _busy = false;
  String _busyText = 'Menyimpan…';

  bool get _isFoto => widget.kind == 'foto';
  bool get _k => widget.kind == 'komplain';

  static String _defPhase(Rec? p) {
    final st = txt(p?['status']);
    return st == 'survei' || st == 'penawaran'
        ? 'sebelum'
        : st == 'selesai'
            ? 'sesudah'
            : 'progres';
  }

  @override
  void initState() {
    super.initState();
    _ctl = PhotoPickerController(stamp: () {
      final p = Store.I.project(widget.id);
      final line = _isFoto
          ? stampLastLine(_phase ?? _defPhase(p), _cap.text.trim())
          : stampLastLine(_k ? 'sesudah' : 'progres', _k ? 'Komplain' : '');
      return StampCtx(p, line);
    });
  }

  @override
  void dispose() {
    _ctl.dispose();
    _cap.dispose();
    _text.dispose();
    _issues.dispose();
    super.dispose();
  }

  void _progressText(int i, int n) {
    if (mounted) setState(() => _busyText = 'Memproses foto $i dari $n…');
  }

  void _fail(Object e) {
    if (!mounted) return;
    setState(() {
      _err = errMsg(e);
      _busy = false;
    });
  }

  Future<void> _saveFoto(Rec p) async {
    if (_ctl.isEmpty) {
      setState(() => _err = 'Ambil atau pilih foto dulu.');
      return;
    }
    final phase = _phase ?? _defPhase(p);
    setState(() {
      _busy = true;
      _err = null;
      _busyText = 'Menyimpan…';
    });
    try {
      final list = await _ctl.finalize(onProgress: _progressText);
      await savePhotos(p, list, phase, _cap.text.trim());
      if (!mounted) return;
      savedToast(context, list.length > 1 ? '${list.length} foto' : 'Foto');
      showFromShell(context, PhotosScreen(id: widget.id));
    } catch (e) {
      _fail(e);
    }
  }

  Future<void> _saveReport(Rec p, {required bool canSetK}) async {
    final k = _k;
    final text = _text.text.trim();
    if (text.isEmpty) {
      setState(() => _err = k ? 'Tulis keluhan klien dulu.' : 'Tulis pekerjaan hari ini dulu.');
      return;
    }
    setState(() {
      _busy = true;
      _err = null;
      _busyText = 'Menyimpan…';
    });
    try {
      // Cap foto disiapkan dulu, supaya laporan tidak tercatat dua kali bila foto gagal diproses
      final photos = _ctl.isEmpty ? const <StampedPhoto>[] : await _ctl.finalize(onProgress: _progressText);
      final issues = _issues.text.trim();
      await Store.I.addReport({
        'project_id': widget.id,
        'kind': k ? 'komplain' : 'harian',
        'report_date': _date.isEmpty ? today() : _date,
        'progress': k ? null : (_progress ?? prog(p).toDouble()).round(),
        'workers': k ? null : _workers,
        'work_done': text,
        'issues': issues.isEmpty ? null : issues,
      });
      if (k && canSetK && _setKomplain) await Store.I.updateProject(widget.id, {'status': 'komplain'});
      if (photos.isNotEmpty) await savePhotos(p, photos, k ? 'sesudah' : 'progres', k ? 'Komplain' : '');
      if (!mounted) return;
      savedToast(context, k ? 'Komplain' : 'Laporan');
      showFromShell(context, ProjectDetailScreen(id: widget.id));
    } catch (e) {
      _fail(e);
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Store.I,
        builder: (context, _) {
          final s = Store.I;
          if (!s.canAddField) return _viewerOnly(context);
          final p = s.project(widget.id);
          if (p == null) {
            return AppPage(children: [
              EmptyState(
                icon: Icons.list_alt_outlined,
                title: 'Proyek tidak ditemukan',
                action: Btn('Kembali', onPressed: () => Navigator.pop(context)),
              ),
            ]);
          }
          return _isFoto ? _foto(context, p) : _report(context, p);
        },
      );

  Widget _foto(BuildContext context, Rec p) {
    final phase = _phase ?? _defPhase(p);
    return AppPage(title: txt(p['name']), children: [
      const H1('Foto progres'),
      Field(
        'Tahap foto',
        child: Seg<String>(
          options: [for (final e in phases.entries) (e.key, e.value)],
          value: phase,
          onChanged: (v) {
            setState(() => _phase = v);
            _ctl.refresh();
          },
        ),
      ),
      PhotoPickerField(_ctl),
      Field(
        'Keterangan (boleh kosong)',
        child: Input(controller: _cap, hint: 'Pengecoran sisi timur', maxLength: 80, onChanged: (_) => _ctl.refresh()),
      ),
      Text('Foto otomatis diberi cap tanggal, jam, alamat, dan peta kecil.', style: ts(context, 14, color: context.pal.text2)),
      if (_err != null) ErrText(_err),
      Btn(_busy ? _busyText : 'Simpan foto', busy: _busy, onPressed: () => _saveFoto(p)),
    ]);
  }

  Widget _report(BuildContext context, Rec p) {
    final pal = context.pal, k = _k;
    final before = prog(p);
    final pr = (_progress ?? before.toDouble()).clamp(0, 100).toDouble();
    final canSetK = k && Store.I.canEditProject && p['status'] != 'komplain';
    return AppPage(title: txt(p['name']), children: [
      H1(k ? 'Komplain klien' : 'Laporan harian'),
      Field('Tanggal', child: DateInput(value: _date, onChanged: (v) => setState(() => _date = v ?? today()))),
      if (!k) ...[
        AppCard(children: [
          RowBetween(
            Text('Progres keseluruhan', style: ts(context, 16, b: true)),
            Text('${pr.round()}%', style: ts(context, 40, b: true)),
          ),
          Slider(
            value: pr,
            min: 0,
            max: 100,
            divisions: 20,
            label: '${pr.round()}%',
            onChanged: (v) => setState(() => _progress = v),
          ),
          Text('Sebelumnya $before%', style: ts(context, 14, color: pal.text2)),
        ]),
        Field(
          'Jumlah pekerja hari ini',
          child: Row(children: [
            _stepBtn(Icons.remove, 'Kurangi', () => setState(() => _workers = _workers > 0 ? _workers - 1 : 0)),
            Expanded(child: Text('$_workers', textAlign: TextAlign.center, style: ts(context, 24, b: true))),
            _stepBtn(Icons.add, 'Tambah', () => setState(() => _workers++)),
          ]),
        ),
      ],
      Field(
        k ? 'Keluhan klien' : 'Pekerjaan hari ini',
        child: Input(
          controller: _text,
          lines: 3,
          hint: k ? 'Genangan air di depan rumah no. 14 setelah hujan' : 'Pasangan batu sisi timur 20 m',
        ),
      ),
      Field(
        k ? 'Rencana perbaikan (boleh kosong)' : 'Kendala atau kebutuhan material (boleh kosong)',
        child: Input(controller: _issues, lines: 2, hint: k ? 'Cek kemiringan dan tambal ulang hari Senin' : 'Semen kurang 10 sak'),
      ),
      Field('Foto (boleh kosong)', child: PhotoPickerField(_ctl)),
      if (canSetK)
        InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: () => setState(() => _setKomplain = !_setKomplain),
          child: Container(
            constraints: const BoxConstraints(minHeight: 48),
            child: Row(children: [
              Checkbox(value: _setKomplain, onChanged: (v) => setState(() => _setKomplain = v ?? false)),
              const SizedBox(width: 8),
              Expanded(child: Text('Ubah tahap proyek menjadi Komplain', style: ts(context, 16, s: true))),
            ]),
          ),
        ),
      if (_err != null) ErrText(_err),
      Btn(
        _busy ? _busyText : (k ? 'Simpan komplain' : 'Simpan laporan'),
        busy: _busy,
        onPressed: () => _saveReport(p, canSetK: canSetK),
      ),
    ]);
  }

  Widget _stepBtn(IconData icon, String tip, VoidCallback onTap) => SizedBox(
        width: 56,
        height: 56,
        child: OutlinedButton(
          onPressed: onTap,
          style: OutlinedButton.styleFrom(
            padding: EdgeInsets.zero,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            side: BorderSide(color: context.pal.lineStrong, width: 2),
            foregroundColor: context.pal.text,
          ),
          child: Tooltip(message: tip, child: Icon(icon, size: 26)),
        ),
      );
}
