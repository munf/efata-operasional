// CATAT PEMBELIAN: foto struk (wajib, bercap), proyek, toko, kategori, rincian barang
// dengan peringatan harga, total, cara bayar, sumber dana. Sama dengan viewPurchase di app/js/app.js.
import 'package:flutter/material.dart';

import '../../config.dart';
import '../../data/remote.dart';
import '../../data/store.dart';
import '../../logic/format.dart';
import '../../logic/rules.dart';
import '../app.dart';
import '../photo_picker.dart';
import '../theme.dart';
import '../widgets.dart';

const _decimal = TextInputType.numberWithOptions(decimal: true);

/// Satu baris barang di formulir.
class _ItemRow {
  _ItemRow(this.seq);
  final int seq;
  final name = TextEditingController();
  final qty = TextEditingController();
  final price = TextEditingController();
  String unit = units.first;
  bool unitTouched = false;

  void dispose() {
    name.dispose();
    qty.dispose();
    price.dispose();
  }
}

/// Isian rupiah: hanya angka, ditampilkan dengan pemisah ribuan.
void _formatRupiah(TextEditingController c) {
  final n = digits(c.text);
  final t = n > 0 ? fmtThousands(n) : '';
  if (t != c.text) c.value = TextEditingValue(text: t, selection: TextSelection.collapsed(offset: t.length));
}

class PurchaseScreen extends StatefulWidget {
  const PurchaseScreen({super.key, this.projectId});
  final String? projectId;
  @override
  State<PurchaseScreen> createState() => _PurchaseScreenState();
}

class _PurchaseScreenState extends State<PurchaseScreen> {
  late final PhotoPickerController _picker;
  final _sup = TextEditingController();
  final _notes = TextEditingController();
  final _tot = TextEditingController();
  final List<_ItemRow> _rows = [];
  int _seq = 0;
  String _pid = ''; // '' = umum / kantor
  String _cat = 'material';
  bool _catTouched = false;
  String _pm = 'tunai';
  String _fs = 'kas';
  String _date = today();
  String? _err;
  bool _busy = false;
  String _busyText = 'Menyimpan…';

  @override
  void initState() {
    super.initState();
    _picker = PhotoPickerController(stamp: _stampCtx, single: true);
    final pre = widget.projectId;
    if (pre != null) {
      final p = Store.I.project(pre);
      if (p != null && p['status'] != 'batal') _pid = pre;
    }
    _addRow();
  }

  @override
  void dispose() {
    _picker.dispose();
    _sup.dispose();
    _notes.dispose();
    _tot.dispose();
    for (final r in _rows) {
      r.dispose();
    }
    super.dispose();
  }

  Rec? get _project => _pid.isEmpty ? null : Store.I.project(_pid);

  /// Cap struk: proyek terpilih + nama toko; pratinjau ikut berubah saat keduanya diganti.
  StampCtx _stampCtx() {
    final sup = _sup.text.trim();
    var line = 'Struk · ${sup.isEmpty ? 'Pembelian' : sup}';
    if (line.length > 60) line = line.substring(0, 60);
    return StampCtx(_project, line);
  }

  void _addRow() {
    _seq += 1;
    _rows.add(_ItemRow(_seq));
  }

  void _removeRow(_ItemRow r) {
    setState(() => _rows.remove(r));
    r.dispose();
  }

  Rec? _histByName(Map<String, Rec> hist, String lower) =>
      hist.values.where((h) => txt(h['name']).toLowerCase() == lower).firstOrNull;

  List<String>? _catalogByName(String lower) => catalog.where((c) => c[0].toLowerCase() == lower).firstOrNull;

  /// Nama barang berubah: satuan & kategori diisi otomatis (selama belum diubah sendiri).
  void _nameChanged(_ItemRow r, Map<String, Rec> hist) {
    final v = r.name.text.trim().toLowerCase();
    final h = _histByName(hist, v);
    final c = _catalogByName(v);
    setState(() {
      if (!r.unitTouched && (h != null || c != null)) {
        final u = h != null ? txt(h['unit']) : c![1];
        if (u.isNotEmpty) r.unit = u;
      }
      if (!_catTouched && _rows.isNotEmpty && identical(_rows.first, r) && (c != null || h != null)) {
        final k = c != null ? c[2] : txt(h!['cat']);
        if (expCat.containsKey(k)) _cat = k;
      }
    });
  }

  Future<void> _submit() async {
    setState(() => _err = null);
    if (_picker.isEmpty) {
      setState(() => _err = 'Foto struk wajib diisi.');
      return;
    }
    final items = <Rec>[];
    for (var i = 0; i < _rows.length; i++) {
      final r = _rows[i];
      final name = r.name.text.trim();
      final qty = toNum(r.qty.text);
      final price = digits(r.price.text);
      if (name.isEmpty && (qty == null || qty == 0) && price == 0) continue;
      if (name.isEmpty || qty == null || !(qty > 0) || !(price > 0)) {
        setState(() => _err = 'Lengkapi nama, jumlah, dan harga barang ${i + 1}, atau hapus barisnya.');
        return;
      }
      items.add({'name': name, 'qty': qty, 'unit': r.unit, 'price': price});
    }
    final num total = items.isNotEmpty
        ? items.fold<num>(0, (a, it) => a + (it['qty'] as num) * (it['price'] as num))
        : digits(_tot.text);
    if (!(total > 0)) {
      setState(() => _err = items.isNotEmpty ? 'Total belum terisi.' : 'Isi rincian barang atau total belanja.');
      return;
    }
    final pid = _pid.isEmpty ? null : _pid;
    final supText = _sup.text.trim();
    final String? supplier = supText.isEmpty ? null : supText;
    setState(() {
      _busy = true;
      _busyText = 'Memproses foto struk…';
    });
    try {
      // Cap struk memakai format yang sama; baris terakhir menyebut toko. Hasil pratinjau dipakai ulang.
      final photos = await _picker.finalize();
      if (photos.isEmpty) throw Exception('Foto struk wajib diisi.');
      if (mounted) setState(() => _busyText = 'Menyimpan…');
      var desc = items.isNotEmpty ? items.map((i) => txt(i['name'])).join(', ') : (supplier ?? expCat[_cat] ?? '');
      if (desc.length > 120) desc = desc.substring(0, 120);
      await Store.I.addExpense({
        'project_id': pid,
        'category': _cat,
        'supplier': supplier,
        'items': items,
        'amount': total.round(),
        'description': desc,
        'payment_method': _pm,
        'fund_source': _fs,
        'notes': _notes.text.trim().isEmpty ? null : _notes.text.trim(),
        'spent_at': _date.isEmpty ? today() : _date,
      }, photos.first.jpg);
      // Material proyek ini dengan nama barang yang sama otomatis ditandai "Dipesan"
      var marked = 0;
      if (pid != null && items.isNotEmpty) {
        final names = items.map((i) => txt(i['name']).toLowerCase()).toSet();
        final admin = Store.I.canEditProject;
        final mats = Store.I.materials
            .where((m) => m['project_id'] == pid && m['status'] == 'belum' && names.contains(txt(m['name']).toLowerCase()))
            .toList();
        // Mandor hanya boleh mengubah status material (dijaga trigger database)
        for (final m in mats) {
          final own = txt(m['supplier']);
          await Store.I.updateMaterial(
            txt(m['id']),
            admin ? {'status': 'dipesan', 'supplier': own.isNotEmpty ? own : supplier} : {'status': 'dipesan'},
          );
          marked += 1;
        }
      }
      if (!mounted) return;
      if (marked > 0) toast(context, '$marked material ditandai dipesan');
      savedToast(context, 'Pembelian');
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
        builder: (context, _) => _build(context),
      );

  Widget _build(BuildContext context) {
    final s = Store.I, pal = context.pal;
    if (!s.canAddPurchase) {
      return AppPage(children: [
        EmptyState(
          icon: Icons.payments_outlined,
          title: 'Pembelian dicatat oleh admin dan mandor',
          action: Btn('Ke beranda', onPressed: () => Nav.go(context, 'beranda')),
        ),
      ]);
    }
    final projects = s.projects.where((p) => p['status'] != 'batal').toList()
      ..sort((a, b) {
        final r = (isActive(b) ? 1 : 0) - (isActive(a) ? 1 : 0);
        return r != 0 ? r : txt(a['name']).toLowerCase().compareTo(txt(b['name']).toLowerCase());
      });
    final hist = s.priceHistory;
    final names = {...catalog.map((c) => c[0]), ...hist.values.map((h) => txt(h['name']))}.where((n) => n.isNotEmpty).toList()
      ..sort((a, b) => a.toLowerCase().compareTo(b.toLowerCase()));

    // Hitung ulang subtotal & total
    num total = 0;
    final subs = <num>[];
    for (final r in _rows) {
      final sub = (toNum(r.qty.text) ?? 0) * digits(r.price.text);
      subs.add(sub);
      total += sub;
    }
    if (_rows.isEmpty) total = digits(_tot.text);

    return AppPage(
      children: [
        const H1('Catat pembelian'),
        AppCard(children: [
          Text('Foto struk / nota', style: ts(context, 18, b: true)),
          PhotoPickerField(_picker),
          Text('Wajib. Foto otomatis diberi cap tanggal, jam, dan lokasi.', style: ts(context, 14, color: pal.text2)),
        ]),
        Field(
          'Untuk proyek',
          child: Select<String>(
            value: _pid,
            items: [
              for (final p in projects) (txt(p['id']), txt(p['name'])),
              ('', 'Umum / kantor (bukan proyek)'),
            ],
            onChanged: (v) {
              setState(() => _pid = v);
              _picker.refresh();
            },
          ),
        ),
        Field(
          'Toko / pemasok',
          child: SuggestInput(
            controller: _sup,
            options: s.suppliers,
            hint: 'TB Sumber Rejeki',
            onChanged: (_) => _picker.refresh(),
          ),
        ),
        Field(
          'Kategori',
          child: ChoiceRow(wrap: true, children: [
            for (final e in expCat.entries)
              Choice(e.value, selected: _cat == e.key, onTap: () => setState(() {
                    _cat = e.key;
                    _catTouched = true;
                  })),
          ]),
        ),
        Text('Rincian barang', style: ts(context, 18, b: true)),
        for (var i = 0; i < _rows.length; i++) _rowCard(context, i, _rows[i], subs[i], hist, names),
        Btn('Tambah barang', icon: Icons.add, kind: BtnKind.outline, onPressed: () => setState(_addRow)),
        AppCard(children: [
          RowBetween(Text('Total', style: ts(context, 16, b: true)), Text(rupiah(total), style: ts(context, 24, b: true))),
          if (_rows.isEmpty)
            Field(
              'Total belanja (bila tanpa rincian)',
              child: Input(
                controller: _tot,
                prefix: 'Rp',
                hint: '0',
                keyboard: TextInputType.number,
                onChanged: (_) => setState(() => _formatRupiah(_tot)),
              ),
            ),
        ]),
        Field(
          'Pembayaran',
          child: Seg<String>(
            options: [for (final e in payMethod.entries) (e.key, e.value)],
            value: _pm,
            onChanged: (v) => setState(() => _pm = v),
          ),
        ),
        Field(
          'Sumber dana',
          child: Seg<String>(
            options: [for (final e in fundSource.entries) (e.key, e.value.replaceAll(' perusahaan', ''))],
            value: _fs,
            onChanged: (v) => setState(() => _fs = v),
          ),
        ),
        Field('Tanggal', child: DateInput(value: _date, onChanged: (v) => setState(() => _date = v ?? today()))),
        Field('Catatan (boleh kosong)', child: Input(controller: _notes, hint: 'Diantar ke lokasi')),
        if (_err != null) ErrText(_err),
        Btn(_busy ? _busyText : 'Simpan pembelian', busy: _busy, onPressed: _submit),
      ],
    );
  }

  Widget _rowCard(BuildContext context, int i, _ItemRow r, num sub, Map<String, Rec> hist, List<String> names) {
    final pal = context.pal;
    final name = r.name.text.trim();
    final h = name.isEmpty ? null : hist['${name.toLowerCase()}|${r.unit}'];
    final hp = h == null ? 0.0 : (dbl(h['price']) ?? 0);
    final price = digits(r.price.text);
    Widget? warn;
    if (h != null && hp > 0 && price > 0) {
      final ch = (price - hp) / hp;
      if (ch > priceWarn) {
        warn = Pill('warn', 'Naik ${(ch * 100).round()}% dari ${rupiahShort(hp)}');
      } else if (ch < -priceWarn) {
        warn = Pill('ok', 'Turun ${(-ch * 100).round()}%');
      }
    }
    return KeyedSubtree(
      key: ValueKey('item-${r.seq}'),
      child: AppCard(children: [
        RowBetween(
          Text('Barang ${i + 1}', style: ts(context, 14, s: true, color: pal.text2)),
          IconButton(
            onPressed: () => _removeRow(r),
            icon: Icon(Icons.delete_outline, color: pal.text2),
            tooltip: 'Hapus barang',
          ),
        ),
        Field(
          'Nama barang',
          child: SuggestInput(controller: r.name, options: names, hint: 'Pasir', onChanged: (_) => _nameChanged(r, hist)),
        ),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
            child: Field('Jumlah', child: Input(controller: r.qty, hint: '0', keyboard: _decimal, onChanged: (_) => setState(() {}))),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Field(
              'Satuan',
              child: Select<String>(
                value: r.unit,
                items: [for (final u in [...units, if (!units.contains(r.unit)) r.unit]) (u, u)],
                onChanged: (v) => setState(() {
                  r.unit = v;
                  r.unitTouched = true;
                }),
              ),
            ),
          ),
        ]),
        Field(
          'Harga satuan',
          child: Input(
            controller: r.price,
            prefix: 'Rp',
            hint: h != null ? 'terakhir ${fmtThousands(dbl(h['price']))}' : '0',
            keyboard: TextInputType.number,
            onChanged: (_) => setState(() => _formatRupiah(r.price)),
          ),
        ),
        if (warn != null || sub > 0)
          Row(children: [
            Expanded(child: Align(alignment: Alignment.centerLeft, child: warn ?? const SizedBox.shrink())),
            const SizedBox(width: 12),
            if (sub > 0) Text(rupiah(sub), style: ts(context, 16, b: true)),
          ]),
      ]),
    );
  }
}
