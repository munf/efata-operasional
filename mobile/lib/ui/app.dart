// Kerangka aplikasi: masuk, 4 menu bawah (Beranda · Proyek · Catat · Akun), bilah pengiriman.
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import '../config.dart';
import '../data/remote.dart';
import '../data/store.dart';
import '../services/background.dart';
import 'screens/account.dart';
import 'screens/catat.dart';
import 'screens/home.dart';
import 'screens/projects.dart';
import 'theme.dart';
import 'widgets.dart';

/// Buka halaman baru di atas menu.
Future<T?> push<T>(BuildContext context, Widget page) => Navigator.of(context).push<T>(MaterialPageRoute(builder: (_) => page));

/// Ganti halaman sekarang (mis. setelah simpan, langsung ke detail proyek).
Future<T?> replace<T>(BuildContext context, Widget page) => Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => page));

/// Tutup semua halaman lalu buka [page] tepat di atas menu (setelah simpan: tidak ada halaman ganda).
void showFromShell(BuildContext context, Widget page) {
  final nav = Navigator.of(context);
  nav.popUntil((r) => r.isFirst);
  nav.push(MaterialPageRoute(builder: (_) => page));
}

/// Kembali ke menu utama (menutup semua halaman di atasnya).
void popToShell(BuildContext context) => Navigator.of(context).popUntil((r) => r.isFirst);

/// Menu bawah yang sedang aktif & saringan daftar proyek (bisa diatur dari halaman lain).
class Nav {
  static final tab = ValueNotifier<String>('beranda');
  static final projectFilter = ValueNotifier<String>('aktif');

  static void go(BuildContext context, String name, {String? filter}) {
    if (filter != null) projectFilter.value = filter;
    tab.value = name;
    popToShell(context);
  }
}

class EfataApp extends StatefulWidget {
  const EfataApp({super.key});
  @override
  State<EfataApp> createState() => _EfataAppState();
}

class _EfataAppState extends State<EfataApp> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s == AppLifecycleState.resumed) Store.I.onResume();
    // Ditinggalkan dengan data belum terkirim: Android mengirimnya saat ada sinyal
    if ((s == AppLifecycleState.paused || s == AppLifecycleState.detached) && Store.I.pendingCount > 0) {
      Background.sendWhenOnline();
    }
  }

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
        valueListenable: ThemeCtl.I,
        builder: (context, _, __) => MaterialApp(
          title: 'Efata Ops',
          debugShowCheckedModeBanner: false,
          theme: buildTheme(Pal.light),
          darkTheme: buildTheme(Pal.darkPal),
          themeMode: ThemeCtl.I.mode,
          locale: const Locale('id'),
          supportedLocales: const [Locale('id'), Locale('en')],
          localizationsDelegates: const [GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
          home: const Root(),
        ),
      );
}

class Root extends StatelessWidget {
  const Root({super.key});
  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Store.I,
        builder: (context, _) {
          final s = Store.I;
          if (s.user == null) return sharedMandor && !s.wantAdminLogin ? const MandorStartScreen() : const LoginScreen();
          if (s.role.isEmpty) return const NoRoleScreen();
          if (s.needsName) return const NameScreen();
          return const MainShell();
        },
      );
}

// ------------------------------------------------------------ masuk
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _email = TextEditingController(), _pw = TextEditingController();
  bool _busy = false, _hide = true;
  String? _err;

  Future<void> _submit() async {
    setState(() {
      _busy = true;
      _err = null;
    });
    try {
      await Store.I.signIn(_email.text.trim(), _pw.text);
    } catch (e) {
      setState(() => _err = errMsg(e));
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Scaffold(
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.fromLTRB(24, 48, 24, 24), children: [
          Align(
            alignment: Alignment.centerLeft,
            child: Container(
              padding: p.dark ? const EdgeInsets.all(8) : EdgeInsets.zero,
              decoration: BoxDecoration(color: p.dark ? Colors.white : null, borderRadius: BorderRadius.circular(12)),
              child: Image.asset('assets/logo-efata.png', height: 64),
            ),
          ),
          const SizedBox(height: 24),
          Text('Operasional proyek', style: ts(context, 24, b: true)),
          const SizedBox(height: 4),
          Text('Survei lokasi, foto, laporan lapangan, dan keuangan proyek Efata Group.', style: ts(context, 16, color: p.text2)),
          const SizedBox(height: 24),
          Field('Email', child: TextField(controller: _email, keyboardType: TextInputType.emailAddress, autofillHints: const [AutofillHints.username], style: ts(context, 16), decoration: const InputDecoration(hintText: 'nama@efatagroup.id'))),
          const SizedBox(height: 16),
          Field(
            'Kata sandi',
            child: TextField(
              controller: _pw,
              obscureText: _hide,
              autofillHints: const [AutofillHints.password],
              style: ts(context, 16),
              onSubmitted: (_) => _submit(),
              decoration: InputDecoration(
                suffixIcon: IconButton(onPressed: () => setState(() => _hide = !_hide), icon: Icon(_hide ? Icons.visibility_outlined : Icons.visibility_off_outlined), tooltip: _hide ? 'Tampilkan' : 'Sembunyikan'),
              ),
            ),
          ),
          const SizedBox(height: 12),
          ErrText(_err),
          const SizedBox(height: 12),
          Btn(_busy ? 'Memeriksa…' : 'Masuk', busy: _busy, onPressed: _submit),
          const SizedBox(height: 16),
          Text('Masuk pertama kali butuh sinyal. Setelah itu aplikasi tetap bisa dipakai tanpa sinyal.', style: ts(context, 14, color: p.text2)),
          if (sharedMandor) ...[
            const SizedBox(height: 16),
            Btn('Kembali ke mode mandor', kind: BtnKind.ghost, icon: Icons.arrow_back, onPressed: () => Store.I.showAdminLogin(false)),
          ],
        ]),
      ),
    );
  }
}

/// Mode mandor: masuk otomatis memakai akun mandor bersama (tanpa email & kata sandi).
class MandorStartScreen extends StatefulWidget {
  const MandorStartScreen({super.key});
  @override
  State<MandorStartScreen> createState() => _MandorStartScreenState();
}

class _MandorStartScreenState extends State<MandorStartScreen> {
  String? _err;
  bool _busy = true;

  @override
  void initState() {
    super.initState();
    _go();
  }

  Future<void> _go() async {
    setState(() {
      _busy = true;
      _err = null;
    });
    try {
      await Store.I.signInMandor();
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _err = isNetworkError(e) ? 'Pembukaan pertama butuh sinyal internet sekali. Setelah itu aplikasi bisa dipakai tanpa sinyal.' : errMsg(e);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Scaffold(
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.fromLTRB(24, 64, 24, 24), children: [
          Align(
            alignment: Alignment.centerLeft,
            child: Container(
              padding: p.dark ? const EdgeInsets.all(8) : EdgeInsets.zero,
              decoration: BoxDecoration(color: p.dark ? Colors.white : null, borderRadius: BorderRadius.circular(12)),
              child: Image.asset('assets/logo-efata.png', height: 64),
            ),
          ),
          const SizedBox(height: 24),
          Text('Efata Ops', style: ts(context, 24, b: true)),
          const SizedBox(height: 24),
          if (_busy)
            Row(children: [
              SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: p.accent)),
              const SizedBox(width: 12),
              Text('Menyiapkan aplikasi…', style: ts(context, 16)),
            ])
          else ...[
            Note(_err ?? '', kind: 'warn', icon: Icons.cloud_off),
            const SizedBox(height: 16),
            Btn('Coba lagi', icon: Icons.refresh, onPressed: _go),
          ],
          const SizedBox(height: 32),
          Btn('Masuk sebagai admin', kind: BtnKind.ghost, onPressed: () => Store.I.showAdminLogin(true)),
        ]),
      ),
    );
  }
}

/// Akun mandor bersama: nama pemakai HP ditanya sekali, lalu ikut tercatat di setiap catatan.
class NameScreen extends StatefulWidget {
  const NameScreen({super.key});
  @override
  State<NameScreen> createState() => _NameScreenState();
}

class _NameScreenState extends State<NameScreen> {
  final _name = TextEditingController();
  String? _err;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  void _save() {
    final n = _name.text.trim();
    if (n.length < 2) {
      setState(() => _err = 'Tulis nama Anda dulu.');
      return;
    }
    Store.I.setReporterName(n);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        body: SafeArea(
          child: ListView(padding: const EdgeInsets.fromLTRB(24, 64, 24, 24), children: [
            Text('Nama Anda', style: ts(context, 24, b: true)),
            const SizedBox(height: 8),
            Text('Nama ini tercatat di setiap laporan, foto, dan pembelian dari HP ini.', style: ts(context, 16, color: context.pal.text2)),
            const SizedBox(height: 24),
            TextField(
              controller: _name,
              autofocus: true,
              textCapitalization: TextCapitalization.words,
              style: ts(context, 18),
              onSubmitted: (_) => _save(),
              decoration: const InputDecoration(hintText: 'Pak Budi'),
            ),
            const SizedBox(height: 12),
            ErrText(_err),
            const SizedBox(height: 12),
            Btn('Mulai', trailing: Icons.arrow_forward, onPressed: _save),
          ]),
        ),
      );
}

class NoRoleScreen extends StatelessWidget {
  const NoRoleScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
        body: SafeArea(
          child: ListView(padding: const EdgeInsets.all(24), children: [
            const SizedBox(height: 48),
            Text('Akun belum punya peran', style: ts(context, 24, b: true)),
            const SizedBox(height: 8),
            Text('Minta admin mengatur peran akun ini di menu Akun → Tim.', style: ts(context, 16, color: context.pal.text2)),
            const SizedBox(height: 24),
            Btn('Muat ulang', kind: BtnKind.soft, icon: Icons.refresh, onPressed: () => Store.I.refreshAll()),
            const SizedBox(height: 12),
            Btn('Keluar', kind: BtnKind.outline, onPressed: () => Store.I.signOut()),
          ]),
        ),
      );
}

// ------------------------------------------------------------ menu utama
class MainShell extends StatelessWidget {
  const MainShell({super.key});

  @override
  Widget build(BuildContext context) {
    final s = Store.I;
    final tabs = <(String, String, IconData, IconData, Widget)>[
      ('beranda', 'Beranda', Icons.home_outlined, Icons.home, const HomeScreen()),
      ('proyek', 'Proyek', Icons.list_alt_outlined, Icons.list_alt, const ProjectsScreen()),
      if (s.canAddField) ('catat', 'Catat', Icons.edit_outlined, Icons.edit, const CatatScreen()),
      ('akun', 'Akun', Icons.person_outline, Icons.person, const AccountScreen()),
    ];
    return ValueListenableBuilder(
      valueListenable: Nav.tab,
      builder: (context, cur, _) {
        var i = tabs.indexWhere((t) => t.$1 == cur);
        if (i < 0) i = 0;
        return Scaffold(
          body: SafeArea(
            bottom: false,
            child: Column(children: [
              if (s.previewMandor)
                Material(
                  color: context.pal.accentSoft,
                  child: Container(
                    constraints: const BoxConstraints(minHeight: 44),
                    padding: const EdgeInsets.fromLTRB(20, 4, 8, 4),
                    child: Row(children: [
                      Icon(Icons.visibility_outlined, size: 20, color: context.pal.accentSoftInk),
                      const SizedBox(width: 10),
                      Expanded(child: Text('Pratinjau tampilan Mandor', style: ts(context, 14, b: true, color: context.pal.accentSoftInk))),
                      TextButton(
                        onPressed: () {
                          s.setPreviewMandor(false);
                          Nav.go(context, 'beranda');
                        },
                        child: Text('Kembali ke Admin', style: ts(context, 14, b: true, color: context.pal.accentSoftInk)),
                      ),
                    ]),
                  ),
                ),
              const SyncBar(),
              Expanded(child: IndexedStack(index: i, children: [for (final t in tabs) t.$5])),
            ]),
          ),
          bottomNavigationBar: NavigationBar(
            selectedIndex: i,
            height: 68,
            backgroundColor: context.pal.card,
            indicatorColor: context.pal.accentSoft,
            labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
            onDestinationSelected: (j) => Nav.tab.value = tabs[j].$1,
            destinations: [
              for (final t in tabs)
                NavigationDestination(icon: Icon(t.$3), selectedIcon: Icon(t.$4, color: context.pal.accentSoftInk), label: t.$2),
            ],
          ),
        );
      },
    );
  }
}

/// Bilah di atas: data gagal / belum terkirim / tanpa sinyal. Ketuk untuk melihat antrean.
class SyncBar extends StatelessWidget {
  const SyncBar({super.key});
  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Store.I,
        builder: (context, _) {
          final s = Store.I, p = context.pal;
          String? text;
          var kind = 'warn';
          IconData ic = Icons.cloud_off;
          if (s.failedCount > 0) {
            kind = 'bad';
            ic = Icons.error_outline;
            text = '${s.failedCount} data gagal terkirim';
          } else if (s.pendingCount > 0) {
            ic = s.online ? Icons.sync : Icons.cloud_off;
            text = '${s.pendingCount} data belum terkirim${s.online ? ', sedang dikirim' : '. Terkirim otomatis saat ada sinyal'}';
          } else if (!s.online) {
            text = 'Tanpa sinyal. Data baru tetap bisa dicatat.';
          }
          if (text == null) return const SizedBox.shrink();
          final (bg, fg) = kind == 'bad' ? (p.badBg, p.badInk) : (p.warnBg, p.warnInk);
          return Material(
            color: bg,
            child: InkWell(
              onTap: () => push(context, const SyncScreen()),
              child: Container(
                constraints: const BoxConstraints(minHeight: 44),
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
                child: Row(children: [
                  Icon(ic, size: 20, color: fg),
                  const SizedBox(width: 10),
                  Expanded(child: Text(text, style: ts(context, 14, s: true, color: fg))),
                  Icon(Icons.chevron_right, size: 20, color: fg),
                ]),
              ),
            ),
          );
        },
      );
}
