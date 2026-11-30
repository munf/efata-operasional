// Penyimpanan di HP (SQLite): salinan data terakhir + antrean data yang belum terkirim.
// File foto/struk yang belum terkirim disimpan sebagai file biasa di folder aplikasi.
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:sqflite/sqflite.dart';

import '../logic/format.dart';

/// Satu data yang menunggu dikirim ke server.
class Op {
  int? seq;
  final String ns; // pengguna pemilik data ("supabase:<id user>")
  final String type; // project.create · photo.add · report.add · ...
  final String id; // id baris baru / yang diubah
  final Rec? data;
  final Rec? finance;
  final String? blob; // path file foto / struk
  final String? thumb; // path file foto versi kecil
  final String createdAt;
  bool failed;
  String? error;

  Op({
    this.seq,
    required this.ns,
    required this.type,
    required this.id,
    this.data,
    this.finance,
    this.blob,
    this.thumb,
    String? createdAt,
    this.failed = false,
    this.error,
  }) : createdAt = createdAt ?? nowIso();

  Map<String, Object?> toDb() => {
        if (seq != null) 'seq': seq,
        'ns': ns,
        'type': type,
        'id': id,
        'data': data == null ? null : jsonEncode(data),
        'finance': finance == null ? null : jsonEncode(finance),
        'blob': blob,
        'thumb': thumb,
        'created_at': createdAt,
        'failed': failed ? 1 : 0,
        'error': error,
      };

  static Op fromDb(Map<String, Object?> r) => Op(
        seq: r['seq'] as int?,
        ns: r['ns'] as String,
        type: r['type'] as String,
        id: r['id'] as String,
        data: r['data'] == null ? null : Map<String, dynamic>.from(jsonDecode(r['data'] as String) as Map),
        finance: r['finance'] == null ? null : Map<String, dynamic>.from(jsonDecode(r['finance'] as String) as Map),
        blob: r['blob'] as String?,
        thumb: r['thumb'] as String?,
        createdAt: r['created_at'] as String?,
        failed: (r['failed'] as int? ?? 0) == 1,
        error: r['error'] as String?,
      );

  String get label {
    switch (type) {
      case 'project.create':
        return 'Proyek baru';
      case 'project.update':
        return 'Perubahan proyek';
      case 'photo.add':
        return 'Foto';
      case 'report.add':
        return data?['kind'] == 'komplain' ? 'Catatan komplain' : 'Laporan harian';
      case 'payment.add':
        return 'Pembayaran';
      case 'expense.add':
        return 'Pembelian';
      case 'material.add':
        return 'Kebutuhan material';
      case 'material.update':
        return 'Status material';
    }
    return type;
  }
}

class LocalDb {
  LocalDb._(this._db, this.dir);
  final Database _db;
  final String dir; // folder file aplikasi

  static LocalDb? _instance;

  static Future<LocalDb> open() async {
    if (_instance != null) return _instance!;
    final docs = await getApplicationDocumentsDirectory();
    final db = await openDatabase(
      p.join(await getDatabasesPath(), 'efata_ops.db'),
      version: 1,
      onCreate: (d, v) async {
        await d.execute('CREATE TABLE cache (k TEXT PRIMARY KEY, v TEXT NOT NULL, at TEXT NOT NULL)');
        await d.execute('CREATE TABLE outbox (seq INTEGER PRIMARY KEY AUTOINCREMENT, ns TEXT NOT NULL, type TEXT NOT NULL, '
            'id TEXT NOT NULL, data TEXT, finance TEXT, blob TEXT, thumb TEXT, created_at TEXT NOT NULL, failed INTEGER NOT NULL DEFAULT 0, error TEXT)');
      },
    );
    _instance = LocalDb._(db, docs.path);
    return _instance!;
  }

  // ---------------------------------------------------------- salinan data
  Future<dynamic> get(String key) async {
    final r = await _db.query('cache', columns: ['v'], where: 'k = ?', whereArgs: [key]);
    if (r.isEmpty) return null;
    try {
      return jsonDecode(r.first['v'] as String);
    } catch (_) {
      return null;
    }
  }

  Future<void> set(String key, dynamic value) async {
    await _db.insert('cache', {'k': key, 'v': jsonEncode(value), 'at': nowIso()}, conflictAlgorithm: ConflictAlgorithm.replace);
  }

  Future<void> clearCache() => _db.delete('cache');

  // ---------------------------------------------------------- antrean
  Future<int> addOp(Op op) async {
    final seq = await _db.insert('outbox', op.toDb()..remove('seq'));
    op.seq = seq;
    return seq;
  }

  Future<void> putOp(Op op) => _db.update('outbox', op.toDb(), where: 'seq = ?', whereArgs: [op.seq]);

  Future<void> delOp(Op op) async {
    await _db.delete('outbox', where: 'seq = ?', whereArgs: [op.seq]);
    for (final f in [op.blob, op.thumb]) {
      if (f == null) continue;
      try {
        await File(f).delete();
      } catch (_) {}
    }
  }

  Future<List<Op>> ops(String ns) async {
    final r = await _db.query('outbox', where: 'ns = ?', whereArgs: [ns], orderBy: 'seq');
    return r.map(Op.fromDb).toList();
  }

  // ---------------------------------------------------------- file
  /// Menyimpan foto/struk yang belum terkirim. Mengembalikan path file.
  Future<String> saveBlob(String name, Uint8List bytes) async {
    final d = Directory(p.join(dir, 'outbox'));
    if (!await d.exists()) await d.create(recursive: true);
    final f = File(p.join(d.path, name));
    await f.writeAsBytes(bytes, flush: true);
    return f.path;
  }

  /// Folder simpanan foto yang sudah diunduh (dipakai ulang tanpa sinyal).
  String get photoDir => p.join(dir, 'photos');
}
