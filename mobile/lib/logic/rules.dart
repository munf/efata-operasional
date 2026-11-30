// Aturan bisnis yang sama dengan aplikasi web (app/js/app.js):
// kategori pekerjaan, kondisi proyek, dokumentasi foto per STA, pengingat material,
// perkiraan material. Ubah di sini dan di app.js bersamaan.
import 'dart:math' as math;

import '../config.dart';
import 'format.dart';

// ------------------------------------------------------------ status (bentuk + kata)
class Cond {
  final String key; // ok · warn · bad · off
  final String word;
  final String why;
  final String? short;
  final double rank;
  const Cond(this.key, this.word, {this.why = '', this.short, this.rank = 5});
  String get label => short ?? word;
}

// ------------------------------------------------------------ kategori pekerjaan
class Category {
  final String key, label;
  final RegExp re;
  const Category(this.key, this.label, this.re);
}

final categories = [
  Category('aspal', 'Aspal', RegExp(r'aspal|hotmix|penetrasi|lapen|patching|overlay|pemeliharaan jalan')),
  Category('corblok', 'Cor blok & paving', RegExp(r'cor ?blok|rabat|paving')),
  Category('talut', 'Talut', RegExp(r'talud|talut')),
  Category('air', 'Irigasi & drainase', RegExp(r'irigasi|drainase|saluran|selokan|gorong')),
  Category('bangunan', 'Bangunan', RegExp(r'rumah|gedung|bangunan|pagar|truss|baja ringan|atap|plafon|renovasi')),
  Category('alat', 'Sewa alat', RegExp(r'sewa|alat berat')),
  Category('lain', 'Lainnya', RegExp(r'$^')),
];

String categoryOf(Rec p) {
  final w = txt(p['work_type']).toLowerCase();
  for (final c in categories) {
    if (c.re.hasMatch(w)) return c.key;
  }
  return 'lain';
}

bool isActive(Rec p) => !['selesai', 'batal'].contains(p['status']);

// ------------------------------------------------------------ dokumentasi foto per STA
List<int> milestonesOf(Rec p) {
  final m = p['photo_milestones'];
  final list = m is List ? m.map((e) => intOf(e)).whereType<int>().toList() : List<int>.from(defaultMilestones);
  list.sort();
  return list;
}

/// Titik STA proyek. Proyek tanpa STA dianggap satu titik (null = seluruh proyek).
List<double?> staPoints(Rec p) {
  final len = dbl(p['length_m']) ?? 0;
  final step = (dbl(p['sta_interval_m']) ?? 0) > 0 ? dbl(p['sta_interval_m'])! : 25.0;
  if (!isTrue(p['sta_enabled']) || !(len > 0)) return [null];
  final s = dbl(p['sta_start_m']) ?? 0;
  final pts = <double?>[];
  for (double x = 0; x < len && pts.length < 400; x += step) {
    pts.add(((s + x) * 100).round() / 100);
  }
  if (pts.last != s + len) pts.add(s + len);
  return pts;
}

String cellKey(double? pt, int m) => '${pt == null ? 'x' : (pt * 100).round()}|$m';

/// Tahap foto m wajib ada bila pekerjaan sudah mencapai m%
bool isDue(Rec p, int m) =>
    p['status'] == 'selesai' || p['status'] == 'komplain' || (p['status'] == 'berjalan' && prog(p) >= m);

class DocCell {
  final double? pt;
  final int m;
  final bool due;
  final List<Rec> photos = [];
  DocCell(this.pt, this.m, this.due);
}

class DocStatus {
  final List<double?> pts;
  final List<int> ms;
  final Map<String, DocCell> cells;
  final int total, have, missing;
  final Map<String, List<String>> flags;
  final DocCell? next;
  final int pct;
  DocStatus(this.pts, this.ms, this.cells, this.total, this.have, this.missing, this.flags, this.next, this.pct);
  int get flagged => flags.length;
  bool get isSta => pts.isNotEmpty && pts.first != null;
}

/// Tanda foto yang perlu dicek: dari galeri, tanpa GPS, atau lokasinya janggal
Map<String, List<String>> photoFlags(Rec p, List<Rec> photos) {
  final flags = <String, List<String>>{};
  void add(String id, String why) => (flags[id] ??= []).add(why);
  final docs = photos.where((x) => x['milestone'] != null);
  final byPt = <String, List<Rec>>{};
  final staOn = isTrue(p['sta_enabled']);
  for (final x in docs) {
    final id = txt(x['id']);
    if (x['source'] == 'galeri') add(id, 'Diambil dari galeri, bukan kamera langsung');
    if (x['source'] == 'laptop') {
      add(id, 'Diunggah dari laptop, bukan kamera langsung');
      continue;
    }
    if (!hasCoord(x)) {
      add(id, 'Tanpa titik GPS');
      continue;
    }
    if (staOn && x['sta_m'] != null && hasCoord(p)) {
      final expect = ((dbl(x['sta_m']) ?? 0) - (dbl(p['sta_start_m']) ?? 0)).abs();
      final d = distM(dbl(p['lat'])!, dbl(p['lng'])!, dbl(x['lat'])!, dbl(x['lng'])!);
      if (d > expect + 100) add(id, 'Lokasi ${d.round()} m dari titik awal, padahal STA ini ${expect.round()} m');
    }
    final k = x['sta_m'] == null ? 'x' : ((dbl(x['sta_m'])! * 100).round()).toString();
    (byPt[k] ??= []).add(x);
  }
  if (staOn) {
    for (final list in byPt.values) {
      final sorted = [...list]..sort((a, b) => txt(a['taken_at']).compareTo(txt(b['taken_at'])));
      final ref = sorted.first;
      for (final x in sorted.skip(1)) {
        final d = distM(dbl(ref['lat'])!, dbl(ref['lng'])!, dbl(x['lat'])!, dbl(x['lng'])!);
        if (d > 75) add(txt(x['id']), 'Lokasi beda ${d.round()} m dari foto lain di STA ini');
      }
    }
  }
  return flags;
}

/// Ringkasan kelengkapan dokumentasi satu proyek
DocStatus docStatus(Rec p, List<Rec> photos) {
  final pts = staPoints(p), ms = milestonesOf(p);
  final mine = photos.where((x) => x['project_id'] == p['id'] && x['milestone'] != null).toList();
  final cells = <String, DocCell>{};
  for (final pt in pts) {
    for (final m in ms) {
      cells[cellKey(pt, m)] = DocCell(pt, m, isDue(p, m));
    }
  }
  for (final x in mine) {
    double? pt;
    if (pts.first != null) {
      final s = dbl(x['sta_m']);
      if (s == null) continue;
      pt = pts.reduce((best, cur) => (cur! - s).abs() < (best! - s).abs() ? cur : best);
    }
    final c = cells[cellKey(pt, intOf(x['milestone']) ?? -1)];
    c?.photos.add(x);
  }
  final all = cells.values.toList();
  final have = all.where((c) => c.photos.isNotEmpty).length;
  final missing = all.where((c) => c.due && c.photos.isEmpty).toList();
  final flags = photoFlags(p, mine);
  DocCell? next = missing.isNotEmpty ? missing.first : null;
  next ??= all.where((c) => c.photos.isEmpty).firstOrNull;
  return DocStatus(pts, ms, cells, all.length, have, missing.length, flags, next,
      all.isEmpty ? 100 : (have / all.length * 100).round());
}

// ------------------------------------------------------------ material: pengingat
const matStatusLabel = {'belum': 'Belum dipesan', 'dipesan': 'Dipesan', 'tiba': 'Tiba di lokasi'};
const matStages = [[0, 'Sebelum mulai'], [25, 'Sebelum 25%'], [50, 'Sebelum 50%'], [75, 'Sebelum 75%']];
const stageEarly = 15; // mulai diingatkan saat progres 15% sebelum tahap yang dibutuhkan
String stageText(num s) => s == 0 ? 'sebelum mulai' : 'sebelum progres $s%';

class MatAlert {
  final String key, word, why;
  final int level; // 2 terlambat · 1 segera · 0 belum waktunya · -1 sudah tiba
  const MatAlert(this.key, this.word, this.why, this.level);
}

MatAlert materialAlert(Rec m, Rec? p, {String Function(String?)? nameOf}) {
  if (m['status'] == 'tiba') {
    final who = nameOf?.call(str(m['arrived_by'])) ?? '';
    return MatAlert('ok', 'Tiba', m['arrived_at'] != null ? 'Tiba ${fmtShort(m['arrived_at'])}${who.isNotEmpty ? ' · $who' : ''}' : 'Sudah di lokasi', -1);
  }
  final statusWord = matStatusLabel[m['status']] ?? txt(m['status']);
  if (p == null || p['status'] == 'batal' || p['status'] == 'selesai') return MatAlert('off', statusWord, '', 0);
  var level = 0;
  final why = <String>[];
  final lead = intOf(m['lead_days']) ?? 3;
  final running = ['berjalan', 'komplain'].contains(p['status']);
  final nd = str(m['needed_date']);
  if (nd != null && nd.isNotEmpty) {
    final left = dayDiff(nd, today());
    if (left < 0) {
      level = 2;
      why.add('dibutuhkan ${fmtShort(nd)}, lewat ${-left} hari');
    } else if (left <= lead) {
      level = math.max(level, 1);
      why.add(left == 0 ? 'dibutuhkan hari ini' : 'dibutuhkan ${fmtShort(nd)}, $left hari lagi');
    } else {
      why.add('dibutuhkan ${fmtShort(nd)}');
    }
  }
  final ns = intOf(m['needed_stage']);
  if (ns != null) {
    final pr = prog(p);
    if (ns == 0) {
      final sd = str(p['start_date']);
      if (running) {
        level = 2;
        why.add('dibutuhkan sebelum mulai, pekerjaan sudah berjalan');
      } else if (sd != null && sd.isNotEmpty && dayDiff(sd, today()) <= lead) {
        level = math.max(level, 1);
        why.add('sebelum mulai (${fmtShort(sd)})');
      } else {
        why.add('sebelum mulai');
      }
    } else if (running && pr >= ns) {
      level = 2;
      why.add('${stageText(ns)}, progres sudah $pr%');
    } else if (running && pr >= ns - stageEarly) {
      level = math.max(level, 1);
      why.add('${stageText(ns)}, progres $pr%');
    } else {
      why.add(stageText(ns));
    }
  }
  final ordered = m['status'] == 'dipesan';
  if (level == 2) return MatAlert(ordered ? 'warn' : 'bad', ordered ? 'Belum tiba' : 'Terlambat', why.join(' · '), 2);
  if (level == 1) return MatAlert('warn', ordered ? 'Tunggu tiba' : 'Siapkan', why.join(' · '), 1);
  return MatAlert('off', statusWord, why.isEmpty ? 'Belum ada jadwal' : why.join(' · '), 0);
}

class MatItem {
  final Rec m;
  final MatAlert a;
  MatItem(this.m, this.a);
}

class MatStatus {
  final List<Rec> list;
  final List<MatItem> alerts;
  MatStatus(this.list, this.alerts);
  int get late => alerts.where((x) => x.a.level == 2).length;
  int get soon => alerts.where((x) => x.a.level == 1).length;
  int get arrived => list.where((m) => m['status'] == 'tiba').length;
}

MatStatus materialStatus(Rec p, List<Rec> all, {String Function(String?)? nameOf}) {
  final mine = all.where((m) => m['project_id'] == p['id']).toList();
  return MatStatus(mine, mine.map((m) => MatItem(m, materialAlert(m, p, nameOf: nameOf))).toList());
}

// ------------------------------------------------------------ kondisi proyek
Cond kondisi(Rec p, {DocStatus? doc, MatStatus? mat}) {
  final pr = prog(p);
  final st = p['status'];
  if (st == 'batal') return const Cond('off', 'Batal', why: 'Proyek dibatalkan', short: 'Batal', rank: 9);
  if (st == 'selesai') return const Cond('ok', 'Selesai', rank: 8);
  if (st == 'komplain') {
    return const Cond('bad', 'Komplain', why: 'Ada keluhan klien yang belum selesai ditangani', short: 'Komplain', rank: 0);
  }
  final td = str(p['target_date']);
  if (st == 'berjalan' && td != null && td.isNotEmpty && td.compareTo(today()) < 0) {
    final n = dayDiff(today(), td);
    return Cond('bad', 'Lewat target', why: 'Lewat target $n hari, progres baru $pr%', short: 'Lewat $n hari', rank: 1);
  }
  if (st == 'berjalan' && td != null && td.isNotEmpty) {
    final left = dayDiff(td, today());
    if (left <= 7 && pr < 90) return Cond('warn', 'Mepet target', why: 'Sisa $left hari, progres baru $pr%', short: 'Sisa $left hari', rank: 2);
  }
  if (mat != null && mat.late > 0) {
    return Cond('warn', 'Material terlambat', why: '${mat.late} material belum tiba padahal sudah dibutuhkan', short: '${mat.late} material telat', rank: 2.2);
  }
  if (doc != null && doc.missing > 0) {
    return Cond('warn', 'Foto kurang', why: '${doc.missing} foto dokumentasi belum ada', short: '${doc.missing} foto kurang', rank: 2.5);
  }
  if (mat != null && mat.soon > 0) {
    return Cond('warn', 'Siapkan material', why: '${mat.soon} material perlu disiapkan', short: 'Siapkan material', rank: 2.7);
  }
  if ((st == 'survei' || st == 'penawaran') && !hasCoord(p)) {
    return const Cond('warn', 'Titik belum ada', why: 'Titik lokasi belum dicatat', short: 'Titik belum ada', rank: 3);
  }
  return const Cond('ok', 'Lancar', rank: 5);
}

// ------------------------------------------------------------ perkiraan material
double areaOf(Rec p) {
  final a = dbl(p['area_m2']) ?? 0;
  if (a > 0) return a;
  return (dbl(p['length_m']) ?? 0) * (dbl(p['width_m']) ?? 0);
}

class EstParam {
  final String key, label, unit;
  final double def;
  const EstParam(this.key, this.label, this.def, this.unit);
}

class EstLine {
  final String name, unit;
  final double qty;
  const EstLine(this.name, this.qty, this.unit);
}

class Estimate {
  final String basis; // luas · panjang
  final List<EstParam> params;
  final List<EstLine> Function(Rec p, Map<String, double> v) calc;
  const Estimate(this.basis, this.params, this.calc);
}

Estimate _asphalt(String label, double def) => Estimate('luas', [EstParam('tebal', label, def, 'cm')], (p, v) {
      final a = areaOf(p);
      return [EstLine('Aspal hotmix', a * v['tebal']! / 100 * 2.3 * 1.05, 'ton'), EstLine('Aspal emulsi (tack coat)', a * 0.25 * 1.05, 'liter')];
    });

List<EstLine> _masonry(double vol) =>
    [EstLine('Batu kali', vol * 1.2, 'm³'), EstLine('Semen 50 kg', vol * 163 / 50, 'sak'), EstLine('Pasir', vol * 0.52, 'm³')];

final _drainase = Estimate('panjang', const [EstParam('tinggi', 'Tinggi dinding', 0.6, 'm'), EstParam('tebal', 'Tebal dinding', 0.3, 'm')], (p, v) {
  final l = dbl(p['length_m']) ?? 0, w = (dbl(p['width_m']) ?? 0) > 0 ? dbl(p['width_m'])! : 0.6;
  return _masonry((2 * l * v['tinggi']! * v['tebal']! + l * w * 0.1) * 1.05);
});

final Map<String, Estimate> estimates = {
  'Pengaspalan hotmix': _asphalt('Tebal hotmix', 4),
  'Patching & overlay': _asphalt('Tebal overlay', 3),
  'Pemeliharaan jalan': _asphalt('Tebal tambalan', 3),
  'Aspal penetrasi': Estimate('luas', const [], (p, v) {
    final a = areaOf(p);
    return [EstLine('Batu split', a * 0.07 * 1.05, 'm³'), EstLine('Aspal drum', a * 5.5 / 155 * 1.05, 'drum')];
  }),
  'Corblok / rabat beton': Estimate('luas', const [EstParam('tebal', 'Tebal beton', 12, 'cm')], (p, v) {
    final vol = areaOf(p) * v['tebal']! / 100 * 1.05;
    return [EstLine('Semen 50 kg', vol * 371 / 50, 'sak'), EstLine('Pasir', vol * 0.5, 'm³'), EstLine('Batu split', vol * 0.78, 'm³')];
  }),
  'Talud': Estimate('panjang', const [EstParam('tinggi', 'Tinggi talud', 1.5, 'm'), EstParam('tebal', 'Tebal rata-rata', 0.4, 'm')],
      (p, v) => _masonry((dbl(p['length_m']) ?? 0) * v['tinggi']! * v['tebal']! * 1.05)),
  'Drainase': _drainase,
  'Irigasi': _drainase,
  'Paving parkir': Estimate('luas', const [EstParam('per', 'Paving per m²', 50, 'buah')], (p, v) {
    final a = areaOf(p);
    return [EstLine('Paving block', a * v['per']! * 1.05, 'buah'), EstLine('Pasir', a * 0.05 * 1.05, 'm³')];
  }),
  'Truss baja ringan': Estimate('luas', const [EstParam('miring', 'Faktor kemiringan atap', 1.3, '×')], (p, v) {
    final r = areaOf(p) * v['miring']!;
    return [EstLine('Baja ringan C75', r * 0.6, 'batang'), EstLine('Reng baja ringan', r * 0.5, 'batang'), EstLine('Sekrup baja ringan', r * 15, 'buah')];
  }),
};

double roundQty(double q, String unit) => ['ton', 'm³'].contains(unit) ? (q * 10).ceil() / 10 : q.ceilToDouble();

/// Rumus perkiraan untuk proyek ini, atau pesan kenapa belum bisa dihitung.
({Estimate? t, String? error}) estimateFor(Rec p) {
  final t = estimates[txt(p['work_type']).trim()];
  if (t == null) return (t: null, error: 'Belum ada rumus perkiraan untuk jenis pekerjaan ini. Isi kebutuhan material secara manual.');
  if (t.basis == 'luas' && !(areaOf(p) > 0)) return (t: null, error: 'Isi luas atau panjang × lebar proyek dulu supaya kebutuhan bisa dihitung.');
  if (t.basis == 'panjang' && !((dbl(p['length_m']) ?? 0) > 0)) return (t: null, error: 'Isi panjang pekerjaan dulu supaya kebutuhan bisa dihitung.');
  return (t: t, error: null);
}

// ------------------------------------------------------------ keuangan (indeks)
class FinIdx {
  double contract = 0, paid = 0, spent = 0;
}

Map<String, FinIdx> financeIndex(Map<String, List<Rec>>? fin) {
  final idx = <String, FinIdx>{};
  if (fin == null) return idx;
  FinIdx get(dynamic id) => idx[txt(id)] ??= FinIdx();
  for (final f in fin['finance'] ?? const <Rec>[]) {
    get(f['project_id']).contract = dbl(f['contract_value']) ?? 0;
  }
  for (final p in fin['payments'] ?? const <Rec>[]) {
    get(p['project_id']).paid += dbl(p['amount']) ?? 0;
  }
  for (final x in fin['expenses'] ?? const <Rec>[]) {
    get(x['project_id']).spent += dbl(x['amount']) ?? 0;
  }
  return idx;
}
