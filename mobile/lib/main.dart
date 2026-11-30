import 'package:flutter/material.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:intl/intl.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'config.dart';
import 'data/store.dart';
import 'services/background.dart';
import 'ui/app.dart';
import 'ui/theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('id');
  Intl.defaultLocale = 'id';
  await ThemeCtl.I.load();
  try {
    // Sesi tersimpan di HP; tidak perlu sinyal untuk membuka aplikasi.
    await Supabase.initialize(url: supabaseUrl, anonKey: supabaseKey);
  } catch (e) {
    debugPrint('Supabase: $e');
  }
  final store = await Store.init();
  await store.boot();
  await Background.init();
  runApp(const EfataApp());
}
