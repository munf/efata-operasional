// BERANDA: ringkas, tanpa kalimat penjelasan. Kartu utama berisi angka + maks 3 proyek.
import 'package:flutter/material.dart';

import '../../config.dart';
import '../../data/store.dart';
import '../../logic/format.dart';
import '../../logic/rules.dart';
import '../app.dart';
import '../theme.dart';
import '../widgets.dart';
import 'detail.dart';
import 'materials.dart';
import 'reports.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Store.I,
        builder: (context, _) => _build(context),
      );

  Widget _build(BuildContext context) {
    final s = Store.I, p = context.pal;
    final list = s.projects;
    final active = list.where(isActive).toList();
    final cond = [for (final x in active) (x, s.cond(x))];
    int byRank((Rec, Cond) a, (Rec, Cond) b) => a.$2.rank.compareTo(b.$2.rank);
    final bad = cond.where((x) => x.$2.key == 'bad').toList()..sort(byRank);
    final warn = cond.where((x) => x.$2.key == 'warn').toList()..sort(byRank);
    final ok = cond.where((x) => x.$2.key == 'ok').toList();
    final urgent = active.where((x) => s.cond(x).key != 'ok').toList()..sort(s.byUrgency);
    final running = active.where((x) => x['status'] == 'berjalan').length;
    final byId = {for (final x in list) txt(x['id']): x};
    final first = txt(s.user?['full_name']).split(' ').first;

    // kartu utama
    String label, big, unit, btn;
    Cond heroCond;
    List<(Rec, Cond)> rows = [];
    VoidCallback onBtn;
    if (bad.isNotEmpty) {
      label = 'Perlu ditangani hari ini';
      big = '${bad.length}';
      unit = 'proyek bermasalah';
      heroCond = const Cond('bad', 'Bermasalah');
      rows = bad.take(3).toList();
      btn = bad.length > 3 ? 'Lihat ${bad.length} proyek bermasalah' : 'Lihat yang bermasalah';
      onBtn = () => Nav.go(context, 'proyek', filter: 'masalah');
    } else if (warn.isNotEmpty) {
      label = 'Perlu diperhatikan';
      big = '${warn.length}';
      unit = 'proyek';
      heroCond = const Cond('warn', 'Perhatian');
      rows = warn.take(3).toList();
      btn = 'Lihat proyeknya';
      onBtn = () => Nav.go(context, 'proyek', filter: 'masalah');
    } else {
      label = 'Hari ini';
      big = '$running';
      unit = 'proyek berjalan';
      heroCond = const Cond('ok', 'Semua lancar');
      btn = s.canAddField ? 'Catat hari ini' : 'Lihat proyek';
      onBtn = () => Nav.go(context, s.canAddField ? 'catat' : 'proyek');
    }
    final inHero = rows.map((x) => x.$1['id']).toSet();
    final rest = urgent.where((x) => !inHero.contains(x['id'])).toList();
    final cols = [('bad', bad.length), ('warn', warn.length), ('ok', ok.length)].where((x) => x.$2 > 0).toList();
    final rec = s.recentReports(3);

    return AppPage(
      back: false,
      onRefresh: () => s.refreshAll(),
      children: [
        // sapaan
        InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: () => Nav.go(context, 'akun'),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(children: [
              Avatar(txt(s.user?['full_name']).isNotEmpty ? txt(s.user?['full_name']) : txt(s.user?['email'])),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${greeting()}, ${first.isEmpty ? 'Tim' : first}', style: ts(context, 18, b: true)),
                  Row(children: [
                    Text('Akun dan pengaturan', style: ts(context, 14, s: true, color: p.accent)),
                    Icon(Icons.chevron_right, size: 18, color: p.accent),
                  ]),
                ]),
              ),
              if (s.refreshing) SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: p.text2)),
            ]),
          ),
        ),
        const OfflineNote(),
        // proyek disematkan: akses cepat
        if (s.pinned.isNotEmpty)
          ListCard(
            title: 'Disematkan',
            trailing: Icon(Icons.push_pin, size: 20, color: p.accent),
            rows: [
              for (final x in s.pinned)
                ListRow(
                  title: txt(x['name']),
                  sub: [stages[x['status']] ?? '', if (deal.contains(x['status'])) '${prog(x)}%'].where((e) => e.isNotEmpty).join(' · '),
                  trailing: Pill.cond(s.cond(x), short: true),
                  onTap: () => push(context, ProjectDetailScreen(id: txt(x['id']))),
                ),
            ],
          ),
        // kartu utama gelap
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(color: p.hero, borderRadius: BorderRadius.circular(24)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            RowBetween(Text(label, style: ts(context, 14, s: true, color: p.heroSub)), Pill.cond(heroCond)),
            const SizedBox(height: 8),
            Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
              Text(big, style: ts(context, 40, b: true, color: p.heroText)),
              const SizedBox(width: 8),
              Text(unit, style: ts(context, 16, color: p.heroText)),
            ]),
            for (final (x, c) in rows)
              InkWell(
                onTap: () => push(context, ProjectDetailScreen(id: txt(x['id']))),
                child: Container(
                  constraints: const BoxConstraints(minHeight: 52),
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  decoration: BoxDecoration(border: Border(top: BorderSide(color: p.heroSub.withValues(alpha: 0.3)))),
                  child: Row(children: [
                    Expanded(child: Text(txt(x['name']), style: ts(context, 16, b: true, color: p.heroText), maxLines: 2, overflow: TextOverflow.ellipsis)),
                    const SizedBox(width: 8),
                    Pill.cond(c, short: true),
                  ]),
                ),
              ),
            const SizedBox(height: 12),
            Btn(btn, kind: BtnKind.light, trailing: Icons.arrow_forward, onPressed: onBtn),
          ]),
        ),
        // ringkasan
        AppCard(onTap: () => Nav.go(context, 'proyek'), children: [
          RowBetween(Text('${active.length} proyek aktif', style: ts(context, 18, b: true)), Text('$running berjalan', style: ts(context, 14, color: p.text2))),
          if (cols.isNotEmpty)
            ClipRRect(
              borderRadius: BorderRadius.circular(999),
              child: SizedBox(
                height: 12,
                child: Row(children: [
                  for (var i = 0; i < cols.length; i++) ...[
                    if (i > 0) const SizedBox(width: 2),
                    Expanded(flex: cols[i].$2, child: Container(color: p.status(cols[i].$1).$3)),
                  ],
                ]),
              ),
            ),
          Wrap(spacing: 16, runSpacing: 4, children: [
            _legend(context, 'bad', '${bad.length} Bermasalah'),
            _legend(context, 'warn', '${warn.length} Perhatian'),
            _legend(context, 'ok', '${ok.length} Lancar'),
          ]),
        ]),
        if (rest.isNotEmpty)
          ListCard(title: 'Perlu perhatian', rows: [
            for (final x in rest.take(4))
              ListRow(
                title: txt(x['name']),
                sub: [stages[x['status']] ?? '', if (deal.contains(x['status'])) '${prog(x)}%'].where((e) => e.isNotEmpty).join(' · '),
                trailing: Pill.cond(s.cond(x), short: true),
                onTap: () => push(context, ProjectDetailScreen(id: txt(x['id']))),
              ),
          ]),
        Btn('Lihat semua ${list.length} proyek', kind: BtnKind.outline, trailing: Icons.arrow_forward, onPressed: () => Nav.go(context, 'proyek', filter: 'semua')),
        const HomeMaterialsCard(),
        ListCard(title: 'Laporan terbaru', rows: [
          if (rec.isEmpty)
            Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 16), child: Text('Belum ada laporan dari lapangan.', style: ts(context, 14, color: p.text2))),
          for (final r in rec)
            ListRow(
              title: txt(byId[txt(r['project_id'])]?['name']).isEmpty ? 'Proyek' : txt(byId[txt(r['project_id'])]?['name']),
              sub: '${r['kind'] == 'komplain' ? 'Komplain: ' : ''}${txt(r['work_done'])}',
              subColor: r['kind'] == 'komplain' ? (p.dark ? p.badInk : p.badFill) : null,
              trailing: Text(r['_pending'] == true ? 'Belum terkirim' : relDay(r['report_date']), style: ts(context, 14, color: r['_pending'] == true ? p.warnInk : p.text2)),
              onTap: () => push(context, ReportsScreen(id: txt(r['project_id']))),
            ),
        ]),
      ],
    );
  }

  Widget _legend(BuildContext context, String k, String t) => Row(mainAxisSize: MainAxisSize.min, children: [
        ShapeIcon(k),
        const SizedBox(width: 6),
        Text(t, style: ts(context, 14, s: true, color: context.pal.status(k).$2)),
      ]);
}
