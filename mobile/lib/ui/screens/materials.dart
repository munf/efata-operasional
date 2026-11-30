// MATERIAL: kebutuhan material per proyek, pengingat, tandai dipesan / tiba,
// perkiraan otomatis dari ukuran proyek, dan kartu "Siapkan material" di Beranda.
// Sama dengan viewMaterials / openMaterialForm / openEstimate / homeMaterials di app/js/app.js.
import 'package:flutter/material.dart';

import '../../config.dart';
import '../../data/remote.dart';
import '../../data/store.dart';
import '../../logic/format.dart';
import '../../logic/rules.dart';
import '../app.dart';
import '../theme.dart';
import '../widgets.dart';
import 'survey.dart';

// ------------------------------------------------------------ bantuan kecil
/// Tanggal dibutuhkan untuk pengurutan (kosong = paling akhir).
String _nd(Rec m) {
  final d = txt(m['needed_date']);
  return d.isEmpty ? '9' : d;
}

/// Angka untuk isian (tanpa pemisah ribuan, supaya bisa dibaca ulang).
String _plain(dynamic v) {
  final n = numOf(v);
  if (n == null) return '';
  if (n == n.roundToDouble()) return n.round().toString();
  return n.toString();
}

String _qtyUnit(Rec m) => '${numStr(m['qty'])} ${txt(m['unit'])}'.trim();

List<(String, String)> _unitItems(String cur) => [
      for (final u in [...units, if (cur.isNotEmpty && !units.contains(cur)) cur]) (u, u),
    ];

final List<String> _catalogNames = catalog.map((c) => c[0]).toSet().toList();

const _decimal = TextInputType.numberWithOptions(decimal: true);

// ------------------------------------------------------------ kartu Beranda
class _HomeItem {
  final Rec p, m;
  final MatAlert a;
  _HomeItem(this.p, this.m, this.a);
}

List<_HomeItem> _homeItems() {
  final s = Store.I;
  final out = <_HomeItem>[];
  for (final p in s.projects.where(isActive)) {
    for (final x in s.matOf(p).alerts) {
      if (x.a.level > 0) out.add(_HomeItem(p, x.m, x.a));
    }
  }
  out.sort((a, b) {
    final r = b.a.level.compareTo(a.a.level);
    return r != 0 ? r : _nd(a.m).compareTo(_nd(b.m));
  });
  return out;
}

/// Kartu Beranda: material yang perlu disiapkan di semua proyek aktif (paling banyak 3).
class HomeMaterialsCard extends StatelessWidget {
  const HomeMaterialsCard({super.key});

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Store.I,
        builder: (context, _) {
          final items = _homeItems();
          if (items.isEmpty) return const SizedBox.shrink();
          final anyBad = items.any((x) => x.a.level == 2 && x.a.key == 'bad');
          return ListCard(
            title: 'Siapkan material',
            trailing: Pill(anyBad ? 'bad' : 'warn', '${items.length} barang'),
            rows: [
              for (final x in items.take(3)) _homeRow(context, x),
              if (items.length > 3)
                ListRow(
                  title: '${items.length - 3} material lain',
                  trailing: Icon(Icons.chevron_right, color: context.pal.text2),
                  onTap: () => _openAll(context),
                ),
            ],
          );
        },
      );

  Widget _homeRow(BuildContext context, _HomeItem x, {BuildContext? sheet}) => ListRow(
        title: '${txt(x.m['name'])} · ${_qtyUnit(x.m)}',
        sub: txt(x.p['name']),
        trailing: Pill.mat(x.a),
        onTap: () {
          if (sheet != null) Navigator.pop(sheet);
          push(context, MaterialsScreen(id: txt(x.p['id'])));
        },
      );

  void _openAll(BuildContext context) {
    openSheet<void>(
      context,
      'Siapkan material',
      (c) => ListenableBuilder(
        listenable: Store.I,
        builder: (c2, _) {
          final items = _homeItems();
          if (items.isEmpty) {
            return Text('Semua material sudah siap.', style: ts(c2, 16, color: c2.pal.text2));
          }
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [for (final x in items) _homeRow(context, x, sheet: c)],
          );
        },
      ),
    );
  }
}

// ------------------------------------------------------------ halaman material proyek
class MaterialsScreen extends StatelessWidget {
  const MaterialsScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Store.I,
        builder: (context, _) => _build(context),
      );

  Widget _build(BuildContext context) {
    final s = Store.I;
    final p = s.project(id);
    if (p == null) {
      return AppPage(children: [
        EmptyState(
          icon: Icons.list_alt,
          title: 'Proyek tidak ditemukan',
          action: Btn('Ke daftar proyek', onPressed: () => Nav.go(context, 'proyek')),
        ),
      ]);
    }
    final ms = s.matOf(p);
    final admin = s.canEditProject, field = s.canAddField;
    int order(MatItem x) => x.a.level == 2
        ? 0
        : x.a.level == 1
            ? 1
            : x.m['status'] == 'tiba'
                ? 3
                : 2;
    final rows = [...ms.alerts]..sort((a, b) {
        final r = order(a).compareTo(order(b));
        return r != 0 ? r : _nd(a.m).compareTo(_nd(b.m));
      });
    final open = ms.list.where((m) => m['status'] != 'tiba').toList();
    final est = estimateFor(p);

    return AppPage(
      title: txt(p['name']),
      onRefresh: s.refreshAll,
      children: [
        H1(
          'Material',
          sub: '${ms.list.isNotEmpty ? '${ms.list.length} barang · ${ms.arrived} sudah tiba' : 'Belum ada kebutuhan material'} · progres proyek ${prog(p)}%',
        ),
        if (!s.online) const OfflineNote(),
        if (ms.late > 0) Note('${ms.late} material sudah dibutuhkan tetapi belum tiba.', kind: 'bad'),
        if (ms.late == 0 && ms.soon > 0) Note('${ms.soon} material perlu segera disiapkan.', kind: 'warn'),
        if (admin)
          Duo(
            Btn('Hitung otomatis', icon: Icons.calculate_outlined, kind: BtnKind.soft, onPressed: () => _openEstimate(context, p, ms.list)),
            Btn('Tambah', icon: Icons.add, kind: BtnKind.outline, onPressed: () => _openMaterialForm(context, p, null)),
          ),
        if (rows.isNotEmpty)
          ...[for (final x in rows) _itemCard(context, p, x, admin: admin, field: field)]
        else
          EmptyState(
            icon: Icons.list_alt,
            title: 'Belum ada kebutuhan material',
            body: admin
                ? (est.error != null ? 'Tambah material yang perlu disiapkan untuk proyek ini.' : 'Hitung perkiraan dari ukuran proyek, atau tambah manual.')
                : 'Admin belum mengisi kebutuhan material.',
          ),
        if (admin && open.isNotEmpty)
          Btn(
            'Kirim daftar ke pemasok (WhatsApp)',
            icon: Icons.chat_outlined,
            kind: BtnKind.outline,
            onPressed: () => shareWhatsApp(context, _materialsText(p, open)),
          ),
      ],
    );
  }

  Widget _itemCard(BuildContext context, Rec p, MatItem x, {required bool admin, required bool field}) {
    final pal = context.pal;
    final m = x.m, a = x.a;
    final name = txt(m['name']);
    final supplier = txt(m['supplier']);
    final why = [if (a.why.isNotEmpty) a.why, if (supplier.isNotEmpty) supplier].join(' · ');
    final estimated = isTrue(m['estimated']);
    final pending = m['_pending'] == true;
    final arrived = m['status'] == 'tiba';
    return AppCard(children: [
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(name, style: ts(context, 16, b: true)),
            Text(_qtyUnit(m), style: ts(context, 18, b: true)),
          ]),
        ),
        const SizedBox(width: 12),
        Pill.mat(a),
      ]),
      if (why.isNotEmpty) Text(why, style: ts(context, 14, color: pal.text2)),
      if (estimated || pending)
        Text.rich(
          TextSpan(children: [
            if (estimated) const TextSpan(text: 'Jumlah perkiraan'),
            if (estimated && pending) const TextSpan(text: ' · '),
            if (pending) TextSpan(text: 'Belum terkirim', style: ts(context, 14, s: true, color: pal.text2)),
          ]),
          style: ts(context, 14, color: pal.text2),
        ),
      if (!arrived && (field || admin))
        Row(children: [
          Expanded(
            child: admin && m['status'] == 'belum'
                ? Btn('Tandai dipesan', kind: BtnKind.outline, small: true, onPressed: () => _setStatus(context, m, {'status': 'dipesan'}, '$name dipesan'))
                : const SizedBox.shrink(),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: field
                ? Btn(
                    'Tandai tiba',
                    icon: Icons.check,
                    small: true,
                    onPressed: () => _setStatus(
                      context,
                      m,
                      {'status': 'tiba', 'arrived_at': nowIso(), 'arrived_by': Store.I.user?['id']},
                      '$name tiba',
                    ),
                  )
                : const SizedBox.shrink(),
          ),
        ]),
      if (admin && !pending)
        Row(children: [
          Btn('Ubah', icon: Icons.edit_outlined, kind: BtnKind.ghost, small: true, onPressed: () => _openMaterialForm(context, p, m)),
          const Spacer(),
          if (arrived)
            Btn('Batalkan tiba', kind: BtnKind.ghost, small: true, onPressed: () async {
              if (!await confirm(context, 'Batalkan tanda tiba untuk $name?')) return;
              if (!context.mounted) return;
              await _setStatus(context, m, {'status': 'dipesan', 'arrived_at': null, 'arrived_by': null}, 'Status material');
            }),
        ]),
    ]);
  }

  Future<void> _setStatus(BuildContext context, Rec m, Rec patch, String what) async {
    try {
      await Store.I.updateMaterial(txt(m['id']), patch);
      if (context.mounted) savedToast(context, what);
    } catch (e) {
      if (context.mounted) errorToast(context, e);
    }
  }
}

/// Teks daftar pesanan untuk pemasok (WhatsApp).
String _materialsText(Rec p, List<Rec> list) {
  final lines = <String>[
    '*Pesanan material — ${txt(p['name'])}*',
    txt(p['address']).isNotEmpty ? 'Alamat: ${txt(p['address'])}' : '',
    hasCoord(p) ? 'Lokasi: ${gmaps(p['lat'], p['lng'])}' : '',
    '',
    for (final m in list)
      '- ${txt(m['name'])}: ${numStr(m['qty'])} ${txt(m['unit'])}${txt(m['needed_date']).isNotEmpty ? ' (dibutuhkan ${fmtDate(m['needed_date'])})' : ''}',
  ];
  final out = <String>[];
  for (var i = 0; i < lines.length; i++) {
    if (lines[i] != '' || i == 3) out.add(lines[i]);
  }
  return out.join('\n');
}

// ------------------------------------------------------------ formulir material
void _openMaterialForm(BuildContext context, Rec p, Rec? m) {
  openSheet<void>(context, m != null ? 'Ubah material' : 'Tambah material', (c) => _MaterialForm(p: p, m: m));
}

class _MaterialForm extends StatefulWidget {
  const _MaterialForm({required this.p, this.m});
  final Rec p;
  final Rec? m;
  @override
  State<_MaterialForm> createState() => _MaterialFormState();
}

class _MaterialFormState extends State<_MaterialForm> {
  late final TextEditingController _name, _qty, _lead, _supplier;
  late String _unit;
  int? _stage;
  String? _date;
  String? _err;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    final m = widget.m, p = widget.p;
    _name = TextEditingController(text: m == null ? '' : txt(m['name']));
    _qty = TextEditingController(text: m == null ? '' : _plain(m['qty']));
    _lead = TextEditingController(text: m != null && m['lead_days'] != null ? _plain(m['lead_days']) : '3');
    _supplier = TextEditingController(text: m == null ? '' : txt(m['supplier']));
    final mu = m == null ? '' : txt(m['unit']);
    _unit = mu.isNotEmpty ? mu : units.first;
    _stage = m == null ? null : intOf(m['needed_stage']);
    final d = m != null ? txt(m['needed_date']) : txt(p['start_date']);
    _date = d.isEmpty ? null : d;
  }

  @override
  void dispose() {
    _name.dispose();
    _qty.dispose();
    _lead.dispose();
    _supplier.dispose();
    super.dispose();
  }

  void _pickName(String v) {
    if (widget.m != null) return;
    final q = v.trim().toLowerCase();
    final c = catalog.where((x) => x[0].toLowerCase() == q).firstOrNull;
    if (c != null) setState(() => _unit = c[1]);
  }

  Future<void> _save() async {
    final name = _name.text.trim();
    final qty = toNum(_qty.text);
    final date = _date, stage = _stage;
    String? err;
    if (name.isEmpty) {
      err = 'Isi nama barang dulu.';
    } else if (qty == null || !(qty > 0)) {
      err = 'Isi jumlah yang dibutuhkan.';
    } else if (date == null && stage == null) {
      err = 'Isi tanggal dibutuhkan, tahapnya, atau keduanya, supaya pengingat bisa muncul.';
    }
    if (err != null || qty == null) {
      setState(() => _err = err);
      return;
    }
    final lead = ((toNum(_lead.text) ?? 0).round()).clamp(0, 60);
    final sup = _supplier.text.trim();
    final data = <String, dynamic>{
      'name': name,
      'qty': qty,
      'unit': _unit,
      'needed_date': date,
      'needed_stage': stage,
      'lead_days': lead,
      'supplier': sup.isEmpty ? null : sup,
    };
    setState(() {
      _busy = true;
      _err = null;
    });
    try {
      final m = widget.m;
      if (m != null) {
        await Store.I.updateMaterial(txt(m['id']), data);
      } else {
        await Store.I.addMaterial({'project_id': widget.p['id'], 'status': 'belum', 'estimated': false, ...data});
      }
      if (!mounted) return;
      savedToast(context, 'Material');
      Navigator.pop(context);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _err = errMsg(e);
        _busy = false;
      });
    }
  }

  Future<void> _delete() async {
    final m = widget.m;
    if (m == null) return;
    if (!await confirm(context, 'Hapus ${txt(m['name'])} dari daftar material?', yes: 'Hapus', danger: true)) return;
    try {
      await Store.I.deleteMaterial(txt(m['id']));
      if (!mounted) return;
      toast(context, 'Material dihapus');
      Navigator.pop(context);
    } catch (e) {
      if (mounted) errorToast(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final editing = widget.m != null;
    final label = editing ? 'Simpan perubahan' : 'Simpan material';
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Field('Nama barang', child: SuggestInput(controller: _name, options: _catalogNames, hint: 'Semen 50 kg', onSelected: _pickName)),
      const SizedBox(height: 16),
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(child: Field('Jumlah', child: Input(controller: _qty, hint: '0', keyboard: _decimal))),
        const SizedBox(width: 12),
        Expanded(
          child: Field('Satuan', child: Select<String>(value: _unit, items: _unitItems(_unit), onChanged: (v) => setState(() => _unit = v))),
        ),
      ]),
      const SizedBox(height: 16),
      Field(
        'Dibutuhkan pada tahap',
        child: ChoiceRow(wrap: true, children: [
          Choice('Tidak ditentukan', selected: _stage == null, onTap: () => setState(() => _stage = null)),
          for (final st in matStages)
            Choice(st[1] as String, selected: _stage == st[0], onTap: () => setState(() => _stage = st[0] as int)),
        ]),
      ),
      const SizedBox(height: 16),
      Field('Dibutuhkan tanggal (boleh kosong)', child: DateInput(value: _date, allowEmpty: true, onChanged: (v) => setState(() => _date = v))),
      const SizedBox(height: 16),
      Field('Ingatkan berapa hari sebelumnya', child: Input(controller: _lead, keyboard: TextInputType.number, maxLength: 2)),
      const SizedBox(height: 16),
      Field('Pemasok (boleh kosong)', child: Input(controller: _supplier, hint: 'TB Sumber Rejeki')),
      const SizedBox(height: 16),
      ErrText(_err),
      if (_err != null) const SizedBox(height: 12),
      Btn(_busy ? 'Menyimpan…' : label, busy: _busy, onPressed: _save),
      if (editing) ...[
        const SizedBox(height: 12),
        Btn('Hapus material', icon: Icons.delete_outline, kind: BtnKind.danger, onPressed: _busy ? null : _delete),
      ],
    ]);
  }
}

// ------------------------------------------------------------ hitung otomatis
void _openEstimate(BuildContext context, Rec p, List<Rec> existing) {
  final r = estimateFor(p);
  final t = r.t;
  if (t == null) {
    openSheet<void>(
      context,
      'Hitung otomatis',
      (c) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Note(r.error ?? '', kind: 'warn'),
        const SizedBox(height: 16),
        Btn('Lengkapi data proyek', kind: BtnKind.outline, onPressed: () {
          Navigator.pop(c);
          push(context, EditProjectScreen(id: txt(p['id'])));
        }),
      ]),
    );
    return;
  }
  openSheet<void>(context, 'Hitung otomatis', (c) => _EstimateForm(p: p, t: t, existing: existing));
}

class _EstItem {
  final String name, unit;
  final double qty;
  final bool dup;
  _EstItem(this.name, this.qty, this.unit, this.dup);
}

class _EstimateForm extends StatefulWidget {
  const _EstimateForm({required this.p, required this.t, required this.existing});
  final Rec p;
  final Estimate t;
  final List<Rec> existing;
  @override
  State<_EstimateForm> createState() => _EstimateFormState();
}

class _EstimateFormState extends State<_EstimateForm> {
  late final Map<String, TextEditingController> _params;
  late final Set<String> _have;
  final Map<String, bool> _checked = {};
  int _stage = 0;
  String? _date;
  String? _err;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _params = {for (final e in widget.t.params) e.key: TextEditingController(text: _plain(e.def))};
    _have = widget.existing.map((m) => txt(m['name']).toLowerCase()).toSet();
    final sd = txt(widget.p['start_date']);
    _date = sd.isEmpty ? null : sd;
  }

  @override
  void dispose() {
    for (final c in _params.values) {
      c.dispose();
    }
    super.dispose();
  }

  List<_EstItem> _items() {
    final v = <String, double>{};
    for (final e in widget.t.params) {
      final n = toNum(_params[e.key]?.text);
      v[e.key] = n != null && n > 0 ? n.toDouble() : e.def;
    }
    return widget.t
        .calc(widget.p, v)
        .map((l) => _EstItem(l.name, roundQty(l.qty, l.unit), l.unit, _have.contains(l.name.toLowerCase())))
        .toList();
  }

  bool _isChecked(_EstItem it) => _checked[it.name] ?? !it.dup;

  Future<void> _save(List<_EstItem> items) async {
    final chosen = items.where((it) => _isChecked(it) && it.qty > 0).toList();
    if (chosen.isEmpty) {
      setState(() => _err = 'Pilih minimal satu barang.');
      return;
    }
    setState(() {
      _busy = true;
      _err = null;
    });
    try {
      for (final it in chosen) {
        await Store.I.addMaterial({
          'project_id': widget.p['id'],
          'name': it.name,
          'qty': it.qty,
          'unit': it.unit,
          'needed_stage': _stage,
          'needed_date': _date,
          'lead_days': 3,
          'status': 'belum',
          'estimated': true,
        });
      }
      if (!mounted) return;
      savedToast(context, '${chosen.length} material');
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
  Widget build(BuildContext context) {
    final p = widget.p, t = widget.t, pal = context.pal;
    final w = dbl(p['width_m']) ?? 0;
    final basis = t.basis == 'luas'
        ? 'Luas ${numStr(areaOf(p))} m²'
        : 'Panjang ${numStr(p['length_m'])} m${w != 0 ? ' · lebar ${numStr(w)} m' : ''}';
    final items = _items();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('${txt(p['work_type'])} · $basis', style: ts(context, 16)),
      if (t.params.isNotEmpty) ...[
        const SizedBox(height: 16),
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          for (var i = 0; i < t.params.length; i++) ...[
            if (i > 0) const SizedBox(width: 12),
            Expanded(
              child: Field(
                '${t.params[i].label} (${t.params[i].unit})',
                child: Input(controller: _params[t.params[i].key]!, keyboard: _decimal, onChanged: (_) => setState(() {})),
              ),
            ),
          ],
        ]),
      ],
      const SizedBox(height: 16),
      for (final it in items)
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Material(
            color: pal.card,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: pal.line, width: 1)),
            child: InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: () => setState(() => _checked[it.name] = !_isChecked(it)),
              child: Container(
                constraints: const BoxConstraints(minHeight: 56),
                padding: const EdgeInsets.fromLTRB(4, 8, 16, 8),
                child: Row(children: [
                  Checkbox(value: _isChecked(it), onChanged: (v) => setState(() => _checked[it.name] = v ?? false)),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(it.name, style: ts(context, 16, b: true)),
                      Text(it.dup ? 'Sudah ada di daftar' : 'Perkiraan', style: ts(context, 14, color: pal.text2)),
                    ]),
                  ),
                  const SizedBox(width: 12),
                  Text('${numStr(it.qty, 1)} ${it.unit}', style: ts(context, 18, b: true)),
                ]),
              ),
            ),
          ),
        ),
      const SizedBox(height: 8),
      Field(
        'Dibutuhkan pada tahap',
        child: ChoiceRow(wrap: true, children: [
          for (final st in matStages)
            Choice(st[1] as String, selected: _stage == st[0], onTap: () => setState(() => _stage = st[0] as int)),
        ]),
      ),
      const SizedBox(height: 16),
      Field('Dibutuhkan tanggal (boleh kosong)', child: DateInput(value: _date, allowEmpty: true, onChanged: (v) => setState(() => _date = v))),
      const SizedBox(height: 16),
      const Note('Angka perkiraan dengan cadangan 5%. Jumlah bisa diubah lagi setelah disimpan.'),
      const SizedBox(height: 16),
      ErrText(_err),
      if (_err != null) const SizedBox(height: 12),
      Btn(_busy ? 'Menyimpan…' : 'Simpan ke daftar material', busy: _busy, onPressed: () => _save(items)),
    ]);
  }
}
