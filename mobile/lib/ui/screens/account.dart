// AKUN: profil, pengiriman data, tim dan peran, tampilan, keluar.
// Sama dengan viewAccount / viewTeam / viewSync di app/js/app.js (tanpa mode demo).
import 'package:flutter/material.dart';

import '../../config.dart';
import '../../data/local_db.dart';
import '../../data/store.dart';
import '../../logic/format.dart';
import '../app.dart';
import '../theme.dart';
import '../widgets.dart';

const _themes = [
  ('terang', 'Terang', Icons.wb_sunny_outlined),
  ('gelap', 'Gelap', Icons.dark_mode_outlined),
  ('hp', 'Ikuti HP', Icons.smartphone_outlined),
];

String _displayName(Rec? u) {
  final n = txt(u?['full_name']).trim();
  return n.isNotEmpty ? n : txt(u?['email']);
}

// ------------------------------------------------------------ akun
class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Listenable.merge([Store.I, ThemeCtl.I]),
        builder: (context, _) => _build(context),
      );

  Widget _build(BuildContext context) {
    final s = Store.I, pal = context.pal;
    final u = s.user;
    final email = txt(u?['email']);
    final failed = s.failedCount, pending = s.pendingCount;
    final syncPill = failed > 0
        ? Pill('bad', '$failed gagal')
        : pending > 0
            ? Pill('warn', '$pending menunggu')
            : const Pill('ok', 'Terkirim');
    return AppPage(
      back: false,
      children: [
        const H1('Akun'),
        AppCard(children: [
          Row(children: [
            Avatar(s.isSharedMandor ? (s.reporterName ?? 'Mandor') : _displayName(u)),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(s.isSharedMandor ? (s.reporterName ?? 'Mandor') : _displayName(u), style: ts(context, 18, b: true)),
                Text('${roles[s.role] ?? 'Tanpa peran'}${email.isNotEmpty ? ' · $email' : ''}', style: ts(context, 14, color: pal.text2)),
              ]),
            ),
          ]),
        ]),
        ListCard(rows: [
          ListRow(
            leading: Icon(Icons.cloud_outlined, color: pal.accent),
            title: 'Pengiriman data',
            trailing: syncPill,
            onTap: () => push(context, const SyncScreen()),
          ),
          if (s.canManageTeam)
            ListRow(
              leading: Icon(Icons.group_outlined, color: pal.accent),
              title: 'Tim dan peran',
              trailing: Icon(Icons.chevron_right, color: pal.text2),
              onTap: () => push(context, const TeamScreen()),
            ),
          if (s.realRole == 'admin')
            ListRow(
              leading: Icon(Icons.visibility_outlined, color: pal.accent),
              title: 'Lihat sebagai Mandor',
              sub: s.previewMandor ? 'Sedang aktif' : 'Pratinjau tampilan HP mandor',
              trailing: Switch(value: s.previewMandor, onChanged: (v) => _preview(context, v)),
              onTap: () => _preview(context, !s.previewMandor),
            ),
        ]),
        AppCard(children: [
          Text('Tampilan', style: ts(context, 18, b: true)),
          Row(children: [
            for (var i = 0; i < _themes.length; i++) ...[
              if (i > 0) const SizedBox(width: 8),
              Expanded(child: _ThemeTile(_themes[i].$1, _themes[i].$2, _themes[i].$3)),
            ],
          ]),
          Text(
            'Terang paling jelas dibaca di bawah sinar matahari. Ikuti HP memakai pengaturan terang atau gelap di HP.',
            style: ts(context, 14, color: pal.text2),
          ),
        ]),
        if (s.isSharedMandor) ...[
          Btn('Ganti nama di HP ini', icon: Icons.badge_outlined, kind: BtnKind.outline, onPressed: () => Store.I.setReporterName('')),
          Btn('Masuk sebagai admin', icon: Icons.admin_panel_settings_outlined, kind: BtnKind.ghost, onPressed: () => _logout(context, toAdmin: true)),
        ] else
          Btn('Keluar', icon: Icons.logout, kind: BtnKind.danger, onPressed: () => _logout(context)),
        Text('Versi aplikasi native 2.0', style: ts(context, 14, color: pal.text2), textAlign: TextAlign.center),
      ],
    );
  }

  void _preview(BuildContext context, bool on) {
    Store.I.setPreviewMandor(on);
    Nav.go(context, 'beranda');
    toast(context, on ? 'Tampilan Mandor. Data yang dicatat tetap atas nama Anda.' : 'Kembali ke tampilan Admin');
  }

  Future<void> _logout(BuildContext context, {bool toAdmin = false}) async {
    final n = Store.I.ops.length;
    if (n > 0) {
      final ok = await confirm(
        context,
        'Masih ada $n data belum terkirim. Keluar sekarang akan membuang data itu dari HP ini.',
        yes: 'Keluar',
        danger: true,
      );
      if (!ok) return;
    }
    try {
      await Store.I.signOut(toAdminLogin: toAdmin);
    } catch (e) {
      if (context.mounted) errorToast(context, e);
    }
  }
}

class _ThemeTile extends StatelessWidget {
  const _ThemeTile(this.value, this.label, this.icon);
  final String value, label;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final pal = context.pal;
    final on = ThemeCtl.I.value == value;
    return Semantics(
      selected: on,
      button: true,
      child: Material(
        color: on ? pal.accentSoft : pal.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: on ? pal.accent : pal.lineStrong, width: 2),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: () => ThemeCtl.I.set(value),
          child: Container(
            constraints: const BoxConstraints(minHeight: 76),
            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 10),
            child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
              Icon(icon, size: 24, color: on ? pal.accentSoftInk : pal.text),
              const SizedBox(height: 4),
              Text(label,
                  style: ts(context, 14, b: on, s: !on, color: on ? pal.accentSoftInk : pal.text),
                  textAlign: TextAlign.center,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis),
            ]),
          ),
        ),
      ),
    );
  }
}

// ------------------------------------------------------------ tim dan peran
class TeamScreen extends StatelessWidget {
  const TeamScreen({super.key});

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Store.I,
        builder: (context, _) {
          final s = Store.I, pal = context.pal;
          if (!s.canManageTeam) {
            return const AppPage(children: [
              EmptyState(icon: Icons.group_outlined, title: 'Tim diatur oleh admin'),
            ]);
          }
          return AppPage(
            title: 'Akun',
            onRefresh: s.refreshAll,
            children: [
              const H1('Tim dan peran'),
              AppCard(children: [
                for (final e in roles.entries)
                  Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(e.value, style: ts(context, 16, b: true)),
                    Text(roleHint[e.key] ?? '', style: ts(context, 14, color: pal.text2)),
                  ]),
              ]),
              for (final u in s.profiles) _ProfileCard(key: ValueKey('profile-${txt(u['id'])}'), profile: u),
              const Note(
                'Anggota baru ditambahkan di dashboard Supabase: Authentication → Users → Add user, centang Auto Confirm. Anggota baru otomatis berperan Mandor.',
              ),
            ],
          );
        },
      );
}

class _ProfileCard extends StatefulWidget {
  const _ProfileCard({super.key, required this.profile});
  final Rec profile;
  @override
  State<_ProfileCard> createState() => _ProfileCardState();
}

class _ProfileCardState extends State<_ProfileCard> {
  late final TextEditingController _name;
  late String _role;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _name = TextEditingController(text: txt(widget.profile['full_name']));
    _role = txt(widget.profile['role']);
  }

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  bool get _self => txt(widget.profile['id']) == txt(Store.I.user?['id']);

  Future<void> _save() async {
    final id = txt(widget.profile['id']);
    final patch = <String, dynamic>{'full_name': _name.text.trim()};
    if (!_self && _role.isNotEmpty) patch['role'] = _role;
    setState(() => _busy = true);
    try {
      await Store.I.updateProfile(id, patch);
      if (mounted) toast(context, 'Tersimpan');
    } catch (e) {
      if (mounted) errorToast(context, e);
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final u = widget.profile, pal = context.pal;
    final self = _self;
    final id = txt(u['id']);
    return AppCard(children: [
      Row(children: [
        Avatar(_displayName(u)),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${_displayName(u)}${self ? ' (akun ini)' : ''}', style: ts(context, 16, b: true)),
            if (txt(u['email']).isNotEmpty) Text(txt(u['email']), style: ts(context, 14, color: pal.text2)),
          ]),
        ),
      ]),
      Field('Nama', child: Input(key: ValueKey('name-$id'), controller: _name)),
      IgnorePointer(
        ignoring: self,
        child: Opacity(
          opacity: self ? 0.55 : 1,
          child: Seg<String>(
            options: [for (final e in roles.entries) (e.key, e.value)],
            value: _role,
            onChanged: (v) => setState(() => _role = v),
          ),
        ),
      ),
      Btn(_busy ? 'Menyimpan…' : 'Simpan', kind: BtnKind.soft, busy: _busy, onPressed: _save),
    ]);
  }
}

// ------------------------------------------------------------ pengiriman data
class SyncScreen extends StatefulWidget {
  const SyncScreen({super.key});
  @override
  State<SyncScreen> createState() => _SyncScreenState();
}

class _SyncScreenState extends State<SyncScreen> {
  bool _flushing = false;

  Future<void> _flush() async {
    setState(() => _flushing = true);
    try {
      await Store.I.flush();
    } catch (_) {}
    if (!mounted) return;
    setState(() => _flushing = false);
    final s = Store.I;
    final left = s.ops.length;
    toast(
      context,
      left > 0 ? (s.online ? '$left data belum terkirim' : 'Masih tanpa sinyal. Coba lagi nanti.') : 'Semua data terkirim',
      kind: left > 0 ? 'warn' : 'ok',
    );
  }

  Future<void> _retry(Op op) async {
    try {
      await Store.I.retry(op);
    } catch (e) {
      if (mounted) errorToast(context, e);
    }
  }

  Future<void> _discard(Op op) async {
    if (!await confirm(context, 'Buang data ini? Data tidak akan pernah terkirim.', yes: 'Buang', danger: true)) return;
    try {
      await Store.I.discard(op);
    } catch (e) {
      if (mounted) errorToast(context, e);
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Store.I,
        builder: (context, _) {
          final s = Store.I, pal = context.pal;
          final ops = s.ops;
          final at = s.lastRefresh;
          return AppPage(
            title: 'Akun',
            onRefresh: s.refreshAll,
            children: [
              const H1('Pengiriman data'),
              Text(
                s.online ? 'Ada sinyal internet.' : 'Tanpa sinyal. Data baru disimpan di HP dan terkirim otomatis saat ada sinyal.',
                style: ts(context, 16, color: pal.text2),
              ),
              AppCard(children: [
                Text(
                  at == null ? 'Data belum pernah diperbarui dari server di HP ini.' : 'Data terakhir diperbarui ${fmtDateTime(at.toUtc().toIso8601String())}',
                  style: ts(context, 16),
                ),
                Btn(
                  s.refreshing ? 'Memperbarui…' : 'Perbarui data',
                  icon: Icons.refresh,
                  kind: BtnKind.soft,
                  busy: s.refreshing,
                  onPressed: () => s.refreshAll(),
                ),
              ]),
              if (ops.isNotEmpty) ...[
                Btn(_flushing ? 'Mengirim…' : 'Kirim sekarang', icon: Icons.cloud_upload_outlined, busy: _flushing, onPressed: _flush),
                ListCard(rows: [for (final o in ops) _opRow(context, o)]),
              ] else
                EmptyState(
                  icon: Icons.check,
                  title: 'Semua data sudah terkirim',
                  body: 'Tidak ada data yang menunggu di HP ini.',
                  action: Btn('Ke beranda', onPressed: () => Nav.go(context, 'beranda')),
                ),
            ],
          );
        },
      );

  Widget _opRow(BuildContext context, Op o) {
    final pal = context.pal;
    final status = '${o.failed ? 'Gagal: ${o.error ?? ''}' : 'Menunggu dikirim'} · ${fmtDateTime(o.createdAt)}';
    return Container(
      constraints: const BoxConstraints(minHeight: 56),
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
      decoration: BoxDecoration(border: Border(top: BorderSide(color: pal.line))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(o.label, style: ts(context, 16, b: true)),
              Text(status, style: ts(context, 14, s: o.failed, color: o.failed ? (pal.dark ? pal.badInk : pal.badFill) : pal.text2)),
            ]),
          ),
          const SizedBox(width: 12),
          o.failed ? const Pill('bad', 'Gagal') : const Pill('warn', 'Menunggu'),
        ]),
        if (o.failed)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Row(children: [
              Btn('Coba lagi', kind: BtnKind.soft, small: true, onPressed: () => _retry(o)),
              const SizedBox(width: 8),
              Btn('Buang', kind: BtnKind.danger, small: true, onPressed: () => _discard(o)),
            ]),
          ),
      ]),
    );
  }
}
