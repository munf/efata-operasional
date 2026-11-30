// Komunikasi dengan Supabase. Setiap permintaan punya batas tunggu (config.netTimeout);
// lewat dari itu dianggap tanpa sinyal, dan aplikasi tetap memakai data di HP.
import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:supabase_flutter/supabase_flutter.dart';

import '../config.dart';
import '../logic/format.dart';
import 'local_db.dart';

const photoBucket = 'project-photos';
const receiptBucket = 'receipts';
String thumbPath(String path) => '${path.replaceAll(RegExp(r'\.jpg$', caseSensitive: false), '')}_t.jpg';

class NetworkError implements Exception {
  final String message;
  NetworkError([this.message = 'Tidak ada koneksi internet']);
  @override
  String toString() => message;
}

final _netMsg = RegExp(
    r'SocketException|Failed host lookup|Connection (refused|reset|closed|timed out|abort)|Network is unreachable|'
    r'ClientException|HandshakeException|TimeoutException|timed out|No address associated|Software caused connection abort|'
    r'failed to fetch|network',
    caseSensitive: false);

bool isNetworkError(Object? e) {
  if (e == null) return false;
  if (e is NetworkError || e is SocketException || e is TimeoutException || e is HttpException) return true;
  if (e is AuthRetryableFetchException) return true;
  return _netMsg.hasMatch(e.toString());
}

bool _dup(Object e) {
  if (e is PostgrestException) return e.code == '23505' || RegExp('already exists|duplicate', caseSensitive: false).hasMatch(e.message);
  if (e is StorageException) {
    return e.statusCode == '409' || RegExp('already exists|duplicate', caseSensitive: false).hasMatch(e.message);
  }
  return false;
}

/// Pesan yang mudah dipahami untuk ditampilkan.
String errMsg(Object? e) {
  if (isNetworkError(e)) return 'Butuh sinyal internet untuk ini. Coba lagi saat ada sinyal.';
  if (e is PostgrestException) {
    if (e.code == '42501') return 'Akun ini tidak punya izin untuk itu.';
    return e.message;
  }
  if (e is StorageException) return e.message;
  if (e is AuthException) return e.message;
  final s = e?.toString() ?? 'Terjadi kesalahan';
  return s.replaceFirst('Exception: ', '');
}

class Remote {
  Remote(this.sb);
  final SupabaseClient sb;

  Future<T> _net<T>(Future<T> f, [Duration t = netTimeout]) async {
    try {
      return await f.timeout(t);
    } catch (e) {
      if (isNetworkError(e)) throw NetworkError();
      rethrow;
    }
  }

  Future<List<Rec>> _rows(Future<List<Map<String, dynamic>>> f) async => (await _net(f)).map((e) => Map<String, dynamic>.from(e)).toList();

  // ---------------------------------------------------------- akun
  User? get currentUser => sb.auth.currentUser;

  Future<User> signIn(String email, String password) async {
    try {
      final r = await sb.auth.signInWithPassword(email: email, password: password).timeout(const Duration(seconds: 20));
      if (r.user == null) throw Exception('Gagal masuk');
      return r.user!;
    } on AuthException catch (e) {
      if (isNetworkError(e)) throw NetworkError();
      if (RegExp('invalid', caseSensitive: false).hasMatch(e.message)) throw Exception('Email atau kata sandi salah');
      throw Exception(e.message);
    } catch (e) {
      if (isNetworkError(e)) throw NetworkError();
      rethrow;
    }
  }

  Future<void> signOut() async {
    try {
      await sb.auth.signOut().timeout(const Duration(seconds: 6));
    } catch (_) {
      // Tanpa sinyal: sesi di HP tetap dihapus
      try {
        await sb.auth.signOut(scope: SignOutScope.local);
      } catch (_) {}
    }
  }

  Future<Rec?> profile(String id) async {
    final r = await _net(sb.from('profiles').select().eq('id', id).maybeSingle());
    return r == null ? null : Map<String, dynamic>.from(r);
  }

  Future<List<Rec>> profiles() => _rows(sb.from('profiles').select().order('created_at'));
  Future<void> updateProfile(String id, Rec patch) => _net(sb.from('profiles').update(patch).eq('id', id));

  // ---------------------------------------------------------- baca
  Future<List<Rec>> projects() => _rows(sb.from('projects').select().order('created_at', ascending: false));

  Future<Map<String, List<Rec>>> finance() async {
    final r = await Future.wait([
      _rows(sb.from('project_finance').select()),
      _rows(sb.from('payments').select().order('paid_at', ascending: false)),
      _rows(sb.from('expenses').select().order('spent_at', ascending: false)),
    ]);
    return {'finance': r[0], 'payments': r[1], 'expenses': r[2]};
  }

  Future<List<Rec>> photos(String pid) =>
      _rows(sb.from('project_photos').select().eq('project_id', pid).order('taken_at', ascending: false));
  Future<List<Rec>> photoIndex() =>
      _rows(sb.from('project_photos').select('id,project_id,phase,sta_m,milestone,source,lat,lng,taken_at'));
  Future<List<Rec>> materials() => _rows(sb.from('project_materials').select().order('created_at'));
  Future<List<Rec>> reports(String pid) => _rows(sb
      .from('daily_reports')
      .select()
      .eq('project_id', pid)
      .order('report_date', ascending: false)
      .order('created_at', ascending: false));
  Future<List<Rec>> recentReports(int n) =>
      _rows(sb.from('daily_reports').select().order('created_at', ascending: false).limit(n));

  /// Riwayat tahap. Sebelum tambahan-dashboard.sql dijalankan tabelnya belum ada: dianggap kosong.
  Future<List<Rec>> events() async {
    try {
      return await _rows(sb.from('project_events').select().order('at'));
    } catch (e) {
      if (e is NetworkError) rethrow;
      return [];
    }
  }

  Future<Uint8List> download(String bucket, String path) => _net(sb.storage.from(bucket).download(path), const Duration(seconds: 30));

  // ---------------------------------------------------------- hapus (admin, butuh sinyal)
  Future<void> deleteProject(String id) async {
    final ph = await _rows(sb.from('project_photos').select('storage_path').eq('project_id', id));
    if (ph.isNotEmpty) {
      final paths = [for (final x in ph) txt(x['storage_path']), for (final x in ph) thumbPath(txt(x['storage_path']))];
      await _net(sb.storage.from(photoBucket).remove(paths));
    }
    await _net(sb.from('projects').delete().eq('id', id));
  }

  Future<void> deletePhoto(Rec ph) async {
    final path = txt(ph['storage_path']);
    await _net(sb.storage.from(photoBucket).remove([path, thumbPath(path)]));
    await _net(sb.from('project_photos').delete().eq('id', ph['id']));
  }

  Future<void> deleteRow(String table, String id) => _net(sb.from(table).delete().eq('id', id));

  // ---------------------------------------------------------- kirim antrean
  Future<void> _insert(String table, Rec row) async {
    try {
      await _net(sb.from(table).insert(row));
    } catch (e) {
      if (_dup(e)) return;
      // Kolom nama pencatat belum dibuat di database (SQL belum dijalankan): kirim tanpa kolom itu
      if (row.containsKey('reporter_name') && e is PostgrestException && (e.code == 'PGRST204' || e.message.contains('reporter_name'))) {
        return _insert(table, Map.of(row)..remove('reporter_name'));
      }
      rethrow;
    }
  }

  Future<void> _upload(String bucket, String path, Uint8List bytes) async {
    try {
      await _net(
          sb.storage.from(bucket).uploadBinary(path, bytes, fileOptions: const FileOptions(contentType: 'image/jpeg', upsert: false)),
          uploadTimeout);
    } catch (e) {
      if (!_dup(e)) rethrow;
    }
  }

  /// Mengirim satu data antrean. Aman diulang: id sama tidak tercatat dua kali.
  Future<void> exec(Op op) async {
    final data = Map<String, dynamic>.from(op.data ?? const {});
    switch (op.type) {
      case 'project.create':
        await _insert('projects', {'id': op.id, ...data});
        if (op.finance != null) await _net(sb.from('project_finance').upsert({'project_id': op.id, ...op.finance!}));
        return;
      case 'project.update':
        if (data.isNotEmpty) await _net(sb.from('projects').update(data).eq('id', op.id));
        if (op.finance != null) await _net(sb.from('project_finance').upsert({'project_id': op.id, ...op.finance!}));
        return;
      case 'photo.add':
        {
        final path = '${data['project_id']}/${op.id}.jpg';
        if (op.blob != null) {
          final bytes = await File(op.blob!).readAsBytes();
          await _upload(photoBucket, path, bytes);
          await PhotoStore.instance?.keep(photoBucket, path, bytes);
        }
        if (op.thumb != null) {
          try {
            final t = await File(op.thumb!).readAsBytes();
            await _upload(photoBucket, thumbPath(path), t);
            await PhotoStore.instance?.keep(photoBucket, thumbPath(path), t);
          } catch (e) {
            if (isNetworkError(e)) rethrow; // versi kecil gagal karena sinyal: ulangi nanti
          }
        }
        await _insert('project_photos', {'id': op.id, 'storage_path': path, ...data});
        return;
        }
      case 'report.add':
        return _insert('daily_reports', {'id': op.id, ...data});
      case 'material.add':
        return _insert('project_materials', {'id': op.id, ...data});
      case 'material.update':
        await _net(sb.from('project_materials').update(data).eq('id', op.id));
        return;
      case 'payment.add':
        return _insert('payments', {'id': op.id, ...data});
      case 'expense.add':
        {
          final row = <String, dynamic>{'id': op.id, ...data};
          if (op.blob != null) {
            final path = '${op.id}.jpg';
            await _upload(receiptBucket, path, await File(op.blob!).readAsBytes());
            row['receipt_path'] = path;
          }
          return _insert('expenses', row);
        }
    }
    throw Exception('Operasi tidak dikenal: ${op.type}');
  }
}

/// Simpanan foto di HP (per alamat file). Foto tidak pernah berubah, jadi sekali
/// diunduh bisa dibuka lagi tanpa sinyal.
class PhotoStore {
  PhotoStore(this.dir);
  final String dir;
  static PhotoStore? instance;

  File fileFor(String bucket, String path) => File('$dir/$bucket/$path');

  Future<void> keep(String bucket, String path, Uint8List bytes) async {
    try {
      final f = fileFor(bucket, path);
      await f.parent.create(recursive: true);
      await f.writeAsBytes(bytes, flush: true);
    } catch (_) {}
  }

  Future<void> clear() async {
    try {
      final d = Directory(dir);
      if (await d.exists()) await d.delete(recursive: true);
    } catch (_) {}
  }
}
