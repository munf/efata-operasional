// SEMUA LAPORAN satu proyek (laporan harian & komplain).
import 'package:flutter/material.dart';

import '../../data/store.dart';
import '../../logic/format.dart';
import '../app.dart';
import '../theme.dart';
import '../widgets.dart';
import 'catat.dart';

class ReportsScreen extends StatefulWidget {
  const ReportsScreen({super.key, required this.id});
  final String id;
  @override
  State<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends State<ReportsScreen> {
  @override
  void initState() {
    super.initState();
    Store.I.openProject(widget.id);
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: Store.I, builder: (context, _) => _build(context));

  Widget _build(BuildContext context) {
    final s = Store.I, pal = context.pal;
    final p = s.project(widget.id);
    if (p == null) return const AppPage(children: [EmptyState(icon: Icons.assignment_outlined, title: 'Proyek tidak ditemukan')]);
    final list = s.reportsOf(widget.id);
    return AppPage(
      title: txt(p['name']),
      onRefresh: () => s.refreshProject(widget.id, force: true),
      children: [
        Text('Laporan', style: ts(context, 24, b: true)),
        if (s.canAddField)
          Duo(
            Btn('Laporan harian', icon: Icons.assignment_outlined, kind: BtnKind.soft, onPressed: () => push(context, EntryScreen(kind: 'laporan', id: widget.id))),
            Btn('Komplain', icon: Icons.flag_outlined, kind: BtnKind.outline, onPressed: () => push(context, EntryScreen(kind: 'komplain', id: widget.id))),
          ),
        if (list.isEmpty)
          const EmptyState(icon: Icons.assignment_outlined, title: 'Belum ada laporan', body: 'Laporan harian dan catatan komplain tampil di sini.')
        else
          for (final r in list)
            AppCard(children: [
              TitleSub(
                r['kind'] == 'komplain' ? 'Komplain' : 'Laporan harian',
                size: 16,
                sub: [relDay(r['report_date']), s.nameOf(str(r['created_by']))].where((e) => e.isNotEmpty).join(' · '),
                trailing: r['kind'] == 'komplain'
                    ? const Pill('bad', 'Komplain')
                    : r['progress'] != null
                        ? Text('${r['progress']}%', style: ts(context, 18, b: true))
                        : null,
              ),
              if (txt(r['work_done']).isNotEmpty) Text(txt(r['work_done']), style: ts(context, 16)),
              if (r['kind'] == 'harian' && r['workers'] != null) Text('${r['workers']} pekerja', style: ts(context, 14, color: pal.text2)),
              if (txt(r['issues']).isNotEmpty) Note(txt(r['issues']), kind: r['kind'] == 'komplain' ? 'bad' : 'warn'),
              if (r['_pending'] == true) Text('Belum terkirim', style: ts(context, 14, s: true, color: pal.warnInk)),
              if (s.canEditProject && r['_pending'] != true)
                Align(
                  alignment: Alignment.centerLeft,
                  child: Btn('Hapus', icon: Icons.delete_outline, kind: BtnKind.danger, small: true, onPressed: () async {
                    if (!await confirm(context, 'Hapus laporan ini?', yes: 'Hapus', danger: true)) return;
                    try {
                      await s.deleteReport(r);
                      if (context.mounted) toast(context, 'Laporan dihapus');
                    } catch (e) {
                      if (context.mounted) errorToast(context, e);
                    }
                  }),
                ),
            ]),
      ],
    );
  }
}
