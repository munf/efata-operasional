// Pusat data aplikasi, prinsip "data HP dulu":
//  1. Layar selalu langsung menampilkan data yang tersimpan di HP (SQLite).
//  2. Pembaruan dari server diambil di belakang layar, dengan batas tunggu.
//  3. Data baru masuk antrean di HP dan tombol Simpan langsung selesai;
//     pengiriman berjalan sendiri saat ada sinyal (juga saat aplikasi ditutup).
import 'dart:async';
import 'dart:convert';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:uuid/uuid.dart';

import '../config.dart';
import '../logic/format.dart';
import '../logic/rules.dart';
import 'local_db.dart';
import 'remote.dart';
import 'sync.dart';

const _uuid = Uuid();
String newId() => _uuid.v4();

class Store extends ChangeNotifier {
  Store._(this.db, this.remote);
  final LocalDb db;
  final Remote remote;

  static late Store I;

  static Future<Store> init() async {
    final db = await LocalDb.open();
    PhotoStore.instance = PhotoStore(db.photoDir);
    I = Store._(db, Remote(Supabase.instance.client));
    return I;
  }

  // ---------------------------------------------------------- sesi
  Rec? user; // profil: id, email, full_name, role
  String? ns;
  String get realRole => txt(user?['role']);

  /// Admin bisa melihat aplikasi persis seperti mandor (untuk memeriksa tampilan).
  /// Data yang dicatat selama pratinjau tetap tersimpan atas nama akun admin.
  bool previewMandor = false;
  void setPreviewMandor(bool v) {
    previewMandor = v && realRole == 'admin';
    notifyListeners();
  }

  String get role => previewMandor && realRole == 'admin' ? 'mandor' : realRole;
  bool get isAdmin => role == 'admin';
  bool get canSurvey => isAdmin;
  bool get canEditProject => isAdmin;
  bool get canAddField => role == 'admin' || role == 'mandor';
  bool get canSeeFinance => role == 'admin' || role == 'viewer';
  bool get canAddPurchase => role == 'admin' || role == 'mandor';
  bool get canManageTeam => isAdmin;

  // ---------------------------------------------------------- keadaan
  bool online = true;
  bool refreshing = false;
  DateTime? lastRefresh; // kapan data terakhir berhasil diperbarui dari server
  bool get fresh => lastRefresh != null && online;

  List<Rec> _projects = [];
  List<Rec> _photoIndex = [];
  List<Rec> _materials = [];
  List<Rec> _profiles = [];
  List<Rec> _recent = [];
  List<Rec> _events = [];
  Map<String, List<Rec>> _finance = {'finance': [], 'payments': [], 'expenses': []};
  final Map<String, List<Rec>> _photos = {};
  final Map<String, List<Rec>> _reports = {};
  final Map<String, DateTime> _projLoaded = {};
  List<Op> _ops = [];

  Timer? _timer;
  StreamSubscription? _conn;

  // ---------------------------------------------------------- mulai & masuk
  /// Dipanggil saat aplikasi dibuka. Tanpa menunggu internet.
  Future<void> boot() async {
    final prefs = await SharedPreferences.getInstance();
    reporterName = prefs.getString('efata_reporter');
    final u = remote.currentUser;
    if (u == null) return;
    final cached = prefs.getString('me');
    if (cached != null) {
      final m = Map<String, dynamic>.from(jsonDecode(cached) as Map);
      if (m['id'] == u.id) user = m;
    }
    user ??= {'id': u.id, 'email': u.email, 'full_name': '', 'role': null};
    ns = 'supabase:${u.id}';
    await _loadLocal();
    notifyListeners();
    _startLoops();
    unawaited(refreshAll());
  }

  Future<void> signIn(String email, String password) async {
    final u = await remote.signIn(email, password);
    ns = 'supabase:${u.id}';
    final prof = await remote.profile(u.id);
    user = prof ?? {'id': u.id, 'email': u.email, 'full_name': '', 'role': null};
    await _saveMe();
    await _loadLocal();
    online = true;
    notifyListeners();
    _startLoops();
    unawaited(refreshAll());
  }

  // ---------------------------------------------------------- akun mandor bersama
  /// Nama orang yang memakai HP ini (akun mandor bersama). Ikut tercatat di laporan, foto, pembelian.
  String? reporterName;
  bool get isSharedMandor => sharedMandor && txt(user?['email']).toLowerCase() == mandorEmail.toLowerCase();
  bool get needsName => isSharedMandor && (reporterName ?? '').trim().isEmpty;

  Future<void> setReporterName(String name) async {
    reporterName = name.trim();
    final sp = await SharedPreferences.getInstance();
    await sp.setString('efata_reporter', reporterName!);
    notifyListeners();
  }

  Future<void> signInMandor() => signIn(mandorEmail, mandorPassword);

  /// Nama pencatat sebuah baris: nama yang diketik di HP (akun bersama) atau nama akun.
  String byName(Rec r) => txt(r['reporter_name']).isNotEmpty ? txt(r['reporter_name']) : nameOf(str(r['created_by']));

  Rec _who(Rec data) => isSharedMandor && (reporterName ?? '').isNotEmpty ? {...data, 'reporter_name': reporterName} : data;

  /// true: setelah keluar tampilkan formulir masuk admin (bukan masuk otomatis mandor).
  bool wantAdminLogin = false;
  void showAdminLogin(bool v) {
    wantAdminLogin = v;
    notifyListeners();
  }

  Future<void> signOut({bool toAdminLogin = false}) async {
    wantAdminLogin = toAdminLogin;
    previewMandor = false;
    await remote.signOut();
    _timer?.cancel();
    await _conn?.cancel();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('me');
    await prefs.remove('ns');
    await db.clearCache();
    await PhotoStore.instance?.clear();
    user = null;
    ns = null;
    _projects = [];
    _photoIndex = [];
    _materials = [];
    _profiles = [];
    _recent = [];
    _events = [];
    _finance = {'finance': [], 'payments': [], 'expenses': []};
    _photos.clear();
    _reports.clear();
    _projLoaded.clear();
    _ops = [];
    notifyListeners();
  }

  Future<void> _saveMe() async {
    final prefs = await SharedPreferences.getInstance();
    if (user != null) await prefs.setString('me', jsonEncode(user));
    if (ns != null) await prefs.setString('ns', ns!); // dipakai pengiriman di latar belakang
  }

  String _k(String k) => '$ns:$k';

  List<Rec> _list(dynamic v) => v is List ? v.map((e) => Map<String, dynamic>.from(e as Map)).toList() : <Rec>[];

  Future<void> _loadLocal() async {
    _projects = _list(await db.get(_k('projects')));
    _photoIndex = _list(await db.get(_k('photo-index')));
    _materials = _list(await db.get(_k('materials')));
    _profiles = _list(await db.get(_k('profiles')));
    _recent = _list(await db.get(_k('recent-reports')));
    _events = _list(await db.get(_k('events')));
    final f = await db.get(_k('finance'));
    if (f is Map) {
      _finance = {for (final k in ['finance', 'payments', 'expenses']) k: _list(f[k])};
    }
    final at = await db.get(_k('last-refresh'));
    lastRefresh = at is String ? DateTime.tryParse(at) : null;
    _ops = await db.ops(ns!);
    await _loadPins();
    _invalidate();
  }

  void _startLoops() {
    _timer?.cancel();
    // Kirim antrean & perbarui data tiap 60 detik selama aplikasi terbuka
    _timer = Timer.periodic(const Duration(seconds: 60), (_) {
      unawaited(flush());
      if (lastRefresh == null || DateTime.now().difference(lastRefresh!) > const Duration(minutes: 2)) unawaited(refreshAll());
    });
    _conn?.cancel();
    _conn = Connectivity().onConnectivityChanged.listen((r) {
      final has = r.any((x) => x != ConnectivityResult.none);
      if (has) {
        unawaited(flush());
        unawaited(refreshAll());
      } else {
        _setOnline(false);
      }
    });
  }

  /// Aplikasi kembali dibuka dari latar belakang.
  void onResume() {
    if (ns == null) return;
    unawaited(flush());
    unawaited(refreshAll());
  }

  void _setOnline(bool v) {
    if (online != v) {
      online = v;
      notifyListeners();
    }
  }

  // ---------------------------------------------------------- ambil dari server (latar belakang)
  Future<bool> _fetch(String key, Future<dynamic> Function() fn, void Function(dynamic) apply) async {
    try {
      final v = await fn();
      apply(v);
      await db.set(_k(key), v);
      return true;
    } catch (e) {
      if (isNetworkError(e)) rethrow;
      debugPrint('Gagal memuat $key: $e');
      return false;
    }
  }

  Future<void>? _refreshing;

  /// Memperbarui semua daftar dari server. Gagal karena sinyal = tetap pakai data di HP.
  Future<void> refreshAll() {
    if (ns == null) return Future.value();
    return _refreshing ??= _doRefresh().whenComplete(() => _refreshing = null);
  }

  Future<void> _doRefresh() async {
    refreshing = true;
    notifyListeners();
    try {
      // Profil sendiri dulu (peran bisa berubah)
      final me = await remote.profile(txt(user!['id']));
      if (me != null) {
        user = me;
        await _saveMe();
      }
      await Future.wait([
        _fetch('projects', remote.projects, (v) => _projects = _list(v)),
        _fetch('photo-index', remote.photoIndex, (v) => _photoIndex = _list(v)),
        _fetch('materials', remote.materials, (v) => _materials = _list(v)),
        _fetch('profiles', remote.profiles, (v) => _profiles = _list(v)),
        _fetch('recent-reports', () => remote.recentReports(20), (v) => _recent = _list(v)),
        _fetch('events', remote.events, (v) => _events = _list(v)),
        _fetch('finance', remote.finance, (v) => _finance = {for (final k in ['finance', 'payments', 'expenses']) k: _list((v as Map)[k])}),
      ]);
      lastRefresh = DateTime.now();
      await db.set(_k('last-refresh'), lastRefresh!.toIso8601String());
      online = true;
      // Proyek yang sedang dibuka ikut diperbarui
      for (final pid in _projLoaded.keys.toList()) {
        unawaited(refreshProject(pid, force: true));
      }
    } catch (e) {
      if (isNetworkError(e)) {
        online = false;
      } else {
        debugPrint('Gagal memperbarui: $e');
      }
    } finally {
      refreshing = false;
      _invalidate();
      notifyListeners();
    }
  }

  /// Foto & laporan satu proyek: tampilkan simpanan HP, lalu perbarui di belakang.
  Future<void> openProject(String pid) async {
    if (!_photos.containsKey(pid)) {
      _photos[pid] = _list(await db.get(_k('photos:$pid')));
      _reports[pid] = _list(await db.get(_k('reports:$pid')));
      notifyListeners();
    }
    unawaited(refreshProject(pid));
  }

  Future<void> refreshProject(String pid, {bool force = false}) async {
    final last = _projLoaded[pid];
    if (!force && last != null && DateTime.now().difference(last) < const Duration(seconds: 30)) return;
    _projLoaded[pid] = DateTime.now();
    try {
      await Future.wait([
        _fetch('photos:$pid', () => remote.photos(pid), (v) => _photos[pid] = _list(v)),
        _fetch('reports:$pid', () => remote.reports(pid), (v) => _reports[pid] = _list(v)),
      ]);
      _setOnline(true);
    } catch (e) {
      if (isNetworkError(e)) _setOnline(false);
    }
    notifyListeners();
  }

  // ---------------------------------------------------------- proyek disematkan (akses cepat di Beranda, per HP)
  List<String> _pins = [];

  Future<void> _loadPins() async {
    final sp = await SharedPreferences.getInstance();
    _pins = sp.getStringList('efata_pins:$ns') ?? [];
  }

  bool isPinned(String id) => _pins.contains(id);

  /// Proyek disematkan, urut sesuai waktu disematkan (terbaru di atas).
  List<Rec> get pinned => _pins.reversed.map(project).whereType<Rec>().toList();

  Future<void> togglePin(String id) async {
    _pins = isPinned(id) ? (_pins.where((x) => x != id).toList()) : [..._pins, id];
    notifyListeners();
    final sp = await SharedPreferences.getInstance();
    await sp.setStringList('efata_pins:$ns', _pins);
  }

  // ---------------------------------------------------------- baca (+ data antrean)
  List<Op> get ops => List.unmodifiable(_ops);
  int get pendingCount => _ops.where((o) => !o.failed).length;
  int get failedCount => _ops.where((o) => o.failed).length;

  List<Rec>? _projCache;
  Map<String, DocStatus>? _docIdx;
  Map<String, MatStatus>? _matIdx;
  void _invalidate() {
    _projCache = null;
    _docIdx = null;
    _matIdx = null;
  }

  @override
  void notifyListeners() {
    _invalidate();
    super.notifyListeners();
  }

  List<Rec> get projects => _projCache ??= _buildProjects();

  List<Rec> _buildProjects() {
    final list = _projects.map((p) => Map<String, dynamic>.from(p)).toList();
    for (final op in _ops) {
      if (op.type == 'project.create' && !list.any((p) => p['id'] == op.id)) {
        list.insert(0, {
          'status': 'survei',
          'progress': 0,
          ...?op.data,
          'id': op.id,
          'code': null,
          'created_at': op.createdAt,
          'updated_at': op.createdAt,
          '_pending': true,
        });
      } else if (op.type == 'project.update') {
        final p = list.where((x) => x['id'] == op.id).firstOrNull;
        if (p != null) p.addAll({...?op.data, '_pending': true});
      } else if (op.type == 'report.add' && op.data?['kind'] == 'harian' && op.data?['progress'] != null) {
        final p = list.where((x) => x['id'] == op.data!['project_id']).firstOrNull;
        if (p != null) p['progress'] = op.data!['progress'];
      }
    }
    return list;
  }

  Rec? project(String id) => projects.where((p) => p['id'] == id).firstOrNull;

  List<Rec> get photoIndex {
    final list = [..._photoIndex];
    for (final op in _ops) {
      if (op.type == 'photo.add' && !list.any((p) => p['id'] == op.id)) list.add({'id': op.id, '_pending': true, ...?op.data});
    }
    return list;
  }

  List<Rec> get materials {
    final list = _materials.map((m) => Map<String, dynamic>.from(m)).toList();
    for (final op in _ops) {
      if (op.type == 'material.add' && !list.any((m) => m['id'] == op.id)) {
        list.add({'status': 'belum', 'lead_days': 3, ...?op.data, 'id': op.id, 'created_at': op.createdAt, '_pending': true});
      } else if (op.type == 'material.update') {
        final m = list.where((x) => x['id'] == op.id).firstOrNull;
        if (m != null) m.addAll({...?op.data, '_pending': true});
      }
    }
    return list;
  }

  Map<String, List<Rec>> get finance {
    final f = {for (final e in _finance.entries) e.key: e.value.map((x) => Map<String, dynamic>.from(x)).toList()};
    for (final op in _ops) {
      if ((op.type == 'project.create' || op.type == 'project.update') && op.finance != null) {
        final ex = f['finance']!.where((x) => x['project_id'] == op.id).firstOrNull;
        if (ex != null) {
          ex.addAll(op.finance!);
        } else {
          f['finance']!.add({'project_id': op.id, ...op.finance!});
        }
      }
      if (op.type == 'payment.add') f['payments']!.insert(0, {'id': op.id, '_pending': true, ...?op.data});
      if (op.type == 'expense.add') {
        f['expenses']!.insert(0, {'id': op.id, '_pending': true, 'receipt_path': null, '_local': op.blob, ...?op.data});
      }
    }
    return f;
  }

  double contractOf(String pid) =>
      dbl(finance['finance']!.where((x) => x['project_id'] == pid).firstOrNull?['contract_value']) ?? 0;

  /// Foto satu proyek (terbaru dulu). Foto yang belum terkirim punya '_local' (path file di HP).
  List<Rec> photosOf(String pid) {
    final list = [...?_photos[pid]];
    for (final op in _ops) {
      if (op.type == 'photo.add' && op.data?['project_id'] == pid && !list.any((p) => p['id'] == op.id)) {
        list.add({'id': op.id, '_pending': true, '_local': op.blob, '_localThumb': op.thumb, ...?op.data});
      }
    }
    list.sort((a, b) => txt(b['taken_at']).compareTo(txt(a['taken_at'])));
    return list;
  }

  bool projectLoaded(String pid) => _photos.containsKey(pid);

  List<Rec> reportsOf(String pid) {
    final list = [...?_reports[pid]];
    for (final op in _ops) {
      if (op.type == 'report.add' && op.data?['project_id'] == pid && !list.any((r) => r['id'] == op.id)) {
        list.insert(0, {'id': op.id, 'created_at': op.createdAt, '_pending': true, ...?op.data});
      }
    }
    return list;
  }

  List<Rec> recentReports(int n) {
    final list = [..._recent];
    for (final op in _ops) {
      if (op.type == 'report.add' && !list.any((r) => r['id'] == op.id)) {
        list.insert(0, {'id': op.id, 'created_at': op.createdAt, '_pending': true, ...?op.data});
      }
    }
    list.sort((a, b) => txt(b['created_at']).compareTo(txt(a['created_at'])));
    return list.take(n).toList();
  }

  List<Rec> get events {
    final list = [..._events];
    for (final op in _ops) {
      if (op.type == 'project.update' && op.data?['status'] != null) {
        list.add({'id': 'op${op.seq}', 'project_id': op.id, 'kind': 'tahap', 'to_status': op.data!['status'], 'at': op.createdAt, '_pending': true});
      }
    }
    return list;
  }

  List<Rec> get profiles => _profiles;
  String nameOf(String? id) {
    if (id == null) return '';
    final p = _profiles.where((x) => x['id'] == id).firstOrNull;
    if (p == null) return '';
    final n = txt(p['full_name']);
    return n.isNotEmpty ? n : txt(p['email']);
  }

  // Indeks kelengkapan dokumentasi & material semua proyek (dihitung sekali per perubahan)
  Map<String, DocStatus> get docIdx {
    if (_docIdx != null) return _docIdx!;
    final idx = photoIndex;
    final byProj = <String, List<Rec>>{};
    for (final x in idx) {
      (byProj[txt(x['project_id'])] ??= []).add(x);
    }
    return _docIdx = {for (final p in projects) txt(p['id']): docStatus(p, byProj[txt(p['id'])] ?? const [])};
  }

  Map<String, MatStatus> get matIdx {
    if (_matIdx != null) return _matIdx!;
    final mats = materials;
    return _matIdx = {for (final p in projects) txt(p['id']): materialStatus(p, mats, nameOf: nameOf)};
  }

  /// Kelengkapan dokumentasi dengan daftar foto lengkap proyek (lebih teliti dari indeks).
  DocStatus docOf(Rec p) {
    final pid = txt(p['id']);
    return _photos.containsKey(pid) ? docStatus(p, photosOf(pid)) : (docIdx[pid] ?? docStatus(p, const []));
  }

  MatStatus matOf(Rec p) => matIdx[txt(p['id'])] ?? materialStatus(p, materials, nameOf: nameOf);
  Cond cond(Rec p) => kondisi(p, doc: docIdx[txt(p['id'])], mat: matIdx[txt(p['id'])]);

  int byUrgency(Rec a, Rec b) {
    final r = cond(a).rank.compareTo(cond(b).rank);
    if (r != 0) return r;
    return txt(a['target_date']).isEmpty
        ? (txt(b['target_date']).isEmpty ? 0 : 1)
        : txt(b['target_date']).isEmpty
            ? -1
            : txt(a['target_date']).compareTo(txt(b['target_date']));
  }

  // ---------------------------------------------------------- tulis (antrean, langsung selesai)
  Future<String> _enqueue(String type, String id, {Rec? data, Rec? finance, Uint8List? blob, Uint8List? thumb}) async {
    if (ns == null) throw Exception('Belum masuk');
    final op = Op(
      ns: ns!,
      type: type,
      id: id,
      data: data,
      finance: finance,
      blob: blob == null ? null : await db.saveBlob('$id.jpg', blob),
      thumb: thumb == null ? null : await db.saveBlob('${id}_t.jpg', thumb),
    );
    await db.addOp(op);
    _ops = [..._ops, op];
    notifyListeners();
    unawaited(flush());
    return id;
  }

  Future<String> createProject(Rec data, [Rec? finance]) => _enqueue('project.create', newId(), data: data, finance: finance);
  Future<String> updateProject(String id, Rec data, [Rec? finance]) => _enqueue('project.update', id, data: data, finance: finance);
  Future<String> addPhoto(Rec data, Uint8List blob, Uint8List? thumb) => _enqueue('photo.add', newId(), data: _who(data), blob: blob, thumb: thumb);
  Future<String> addReport(Rec data) => _enqueue('report.add', newId(), data: _who(data));
  Future<String> addExpense(Rec data, Uint8List? blob) => _enqueue('expense.add', newId(), data: _who(data), blob: blob);
  Future<String> addMaterial(Rec data) => _enqueue('material.add', newId(), data: data);
  Future<String> updateMaterial(String id, Rec data) => _enqueue('material.update', id, data: data);

  // Hapus & ubah tim: langsung ke server (butuh sinyal)
  Future<void> deleteProject(String id) async {
    await remote.deleteProject(id);
    _projects.removeWhere((p) => p['id'] == id);
    await db.set(_k('projects'), _projects);
    notifyListeners();
    unawaited(refreshAll());
  }

  Future<void> deletePhoto(Rec ph) async {
    await remote.deletePhoto(ph);
    final pid = txt(ph['project_id']);
    _photos[pid]?.removeWhere((x) => x['id'] == ph['id']);
    _photoIndex.removeWhere((x) => x['id'] == ph['id']);
    notifyListeners();
    unawaited(refreshProject(pid, force: true));
  }

  Future<void> deleteReport(Rec r) async {
    await remote.deleteRow('daily_reports', txt(r['id']));
    _reports[txt(r['project_id'])]?.removeWhere((x) => x['id'] == r['id']);
    _recent.removeWhere((x) => x['id'] == r['id']);
    notifyListeners();
    unawaited(refreshAll());
  }

  Future<void> deleteMaterial(String id) async {
    await remote.deleteRow('project_materials', id);
    _materials.removeWhere((x) => x['id'] == id);
    notifyListeners();
    unawaited(refreshAll());
  }

  Future<void> updateProfile(String id, Rec patch) async {
    await remote.updateProfile(id, patch);
    final p = _profiles.where((x) => x['id'] == id).firstOrNull;
    if (p != null) p.addAll(patch);
    notifyListeners();
    unawaited(refreshAll());
  }

  // ---------------------------------------------------------- kirim antrean
  Future<void>? _flushing;

  Future<void> flush() {
    if (ns == null) return Future.value();
    return _flushing ??= _doFlush().whenComplete(() => _flushing = null);
  }

  Future<void> _doFlush() async {
    final r = await flushOutbox(db, remote, ns!, onChange: () async {
      _ops = await db.ops(ns!);
      notifyListeners();
    });
    if (r.networkDown) _setOnline(false);
    if (r.sent > 0) {
      _setOnline(true);
      unawaited(refreshAll());
    }
  }

  Future<void> retry(Op op) async {
    op.failed = false;
    op.error = null;
    await db.putOp(op);
    _ops = await db.ops(ns!);
    notifyListeners();
    await flush();
  }

  Future<void> discard(Op op) async {
    await db.delOp(op);
    _ops = await db.ops(ns!);
    notifyListeners();
  }

  // ---------------------------------------------------------- riwayat harga (form pembelian)
  List<String> get suppliers {
    final s = finance['expenses']!.map((x) => txt(x['supplier'])).where((x) => x.isNotEmpty).toSet().toList()..sort();
    return s;
  }

  /// Harga terakhir per "nama|satuan" dari pembelian sebelumnya.
  Map<String, Rec> get priceHistory {
    final ex = [...finance['expenses']!]..sort((a, b) => txt(a['spent_at']).compareTo(txt(b['spent_at'])));
    final hist = <String, Rec>{};
    for (final x in ex) {
      final items = x['items'] is List ? x['items'] as List : const [];
      for (final i in items) {
        if (i is! Map) continue;
        final price = dbl(i['price']) ?? 0;
        if (txt(i['name']).isEmpty || price <= 0) continue;
        hist['${txt(i['name']).toLowerCase().trim()}|${txt(i['unit'])}'] = {
          'name': i['name'], 'unit': i['unit'], 'price': price, 'date': x['spent_at'], 'cat': x['category'],
        };
      }
    }
    return hist;
  }
}
