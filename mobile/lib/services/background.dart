// Pengiriman data saat aplikasi ditutup (Android WorkManager).
// Android menjalankan tugas ini begitu ada sinyal, walaupun aplikasi tidak dibuka.
import 'dart:ui';

import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:workmanager/workmanager.dart';

import '../config.dart';
import '../data/local_db.dart';
import '../data/remote.dart';
import '../data/sync.dart';

const _taskName = 'kirim-antrean';
bool _bgReady = false;

@pragma('vm:entry-point')
void callbackDispatcher() {
  Workmanager().executeTask((task, input) async {
    try {
      WidgetsFlutterBinding.ensureInitialized();
      DartPluginRegistrant.ensureInitialized();
      final prefs = await SharedPreferences.getInstance();
      final ns = prefs.getString('ns');
      if (ns == null) return true;
      if (!_bgReady) {
        await Supabase.initialize(url: supabaseUrl, anonKey: supabaseKey);
        _bgReady = true;
      }
      final client = Supabase.instance.client;
      if (client.auth.currentUser == null) return true;
      final db = await LocalDb.open();
      PhotoStore.instance ??= PhotoStore(db.photoDir);
      final res = await flushOutbox(db, Remote(client), ns);
      // Masih ada yang tertunda karena sinyal: minta Android mencoba lagi nanti
      return !res.networkDown;
    } catch (_) {
      return false;
    }
  });
}

class Background {
  static Future<void> init() async {
    try {
      await Workmanager().initialize(callbackDispatcher);
      // Cadangan: periksa antrean tiap ±15 menit saat ada sinyal
      await Workmanager().registerPeriodicTask(
        'efata-sync-berkala',
        _taskName,
        frequency: const Duration(minutes: 15),
        constraints: Constraints(networkType: NetworkType.connected),
      );
    } catch (e) {
      debugPrint('WorkManager tidak aktif: $e');
    }
  }

  /// Dipanggil saat aplikasi ditinggalkan dengan data yang belum terkirim:
  /// Android mengirimnya begitu sinyal ada, tanpa perlu membuka aplikasi.
  static Future<void> sendWhenOnline() async {
    try {
      await Workmanager().registerOneOffTask(
        'efata-sync-segera',
        _taskName,
        constraints: Constraints(networkType: NetworkType.connected),
        existingWorkPolicy: ExistingWorkPolicy.replace,
        backoffPolicy: BackoffPolicy.exponential,
        backoffPolicyDelay: const Duration(seconds: 30),
      );
    } catch (e) {
      debugPrint('Gagal menjadwalkan pengiriman: $e');
    }
  }
}
