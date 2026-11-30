// Komponen tampilan bersama. Aturan: kartu sudut 24, tombol 16, tombol utama tinggi 56,
// yang bisa diketuk minimal 44, status selalu bentuk + kata.
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../data/remote.dart';
import '../data/store.dart';
import '../logic/format.dart';
import '../logic/rules.dart';
import 'theme.dart';

// ------------------------------------------------------------ bentuk status
class ShapeIcon extends StatelessWidget {
  const ShapeIcon(this.kind, {super.key, this.size = 12, this.color});
  final String kind; // ok ● · warn ■ · bad ▲ · off ○
  final double size;
  final Color? color;
  @override
  Widget build(BuildContext context) {
    final c = color ?? context.pal.status(kind).$3;
    return CustomPaint(size: Size.square(size), painter: _ShapePainter(kind, c));
  }
}

class _ShapePainter extends CustomPainter {
  _ShapePainter(this.kind, this.color);
  final String kind;
  final Color color;
  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width, paint = Paint()..color = color;
    switch (kind) {
      case 'warn':
        canvas.drawRect(Rect.fromLTWH(s * 0.08, s * 0.08, s * 0.84, s * 0.84), paint);
        break;
      case 'bad':
        final path = Path()
          ..moveTo(s / 2, s * 0.06)
          ..lineTo(s * 0.97, s * 0.92)
          ..lineTo(s * 0.03, s * 0.92)
          ..close();
        canvas.drawPath(path, paint);
        break;
      case 'off':
        canvas.drawCircle(Offset(s / 2, s / 2), s * 0.34, paint..style = PaintingStyle.stroke..strokeWidth = s * 0.17);
        break;
      default:
        canvas.drawCircle(Offset(s / 2, s / 2), s * 0.42, paint);
    }
  }

  @override
  bool shouldRepaint(_ShapePainter o) => o.kind != kind || o.color != color;
}

/// Label status: bentuk + kata (tinggi 32).
class Pill extends StatelessWidget {
  const Pill(this.kind, this.word, {super.key});
  Pill.cond(Cond c, {super.key, bool short = false})
      : kind = c.key,
        word = short ? c.label : c.word;
  Pill.mat(MatAlert a, {super.key})
      : kind = a.key,
        word = a.word;
  final String kind, word;
  @override
  Widget build(BuildContext context) {
    final (bg, fg, _) = context.pal.status(kind);
    return Container(
      constraints: const BoxConstraints(minHeight: 32, maxWidth: 220),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        ShapeIcon(kind),
        const SizedBox(width: 6),
        Flexible(child: Text(word, style: ts(context, 14, s: true, color: fg), overflow: TextOverflow.ellipsis)),
      ]),
    );
  }
}

// ------------------------------------------------------------ kerangka halaman
/// Halaman biasa: judul + isi bergulir. Lebar isi dibatasi seperti HP.
class AppPage extends StatelessWidget {
  const AppPage({super.key, required this.children, this.title, this.back = true, this.actions, this.onRefresh, this.bottom});
  final List<Widget> children;
  final String? title; // judul di bilah atas (kecil)
  final bool back;
  final List<Widget>? actions;
  final Future<void> Function()? onRefresh;
  final Widget? bottom;

  @override
  Widget build(BuildContext context) {
    Widget body = ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
      children: [for (final w in children) Padding(padding: const EdgeInsets.only(bottom: 16), child: w)],
    );
    if (onRefresh != null) body = RefreshIndicator(onRefresh: onRefresh!, child: body);
    return Scaffold(
      appBar: back || title != null || actions != null
          ? AppBar(
              automaticallyImplyLeading: back,
              title: title == null ? null : Text(title!, style: ts(context, 16, s: true), overflow: TextOverflow.ellipsis),
              actions: actions,
            )
          : null,
      body: SafeArea(top: !(back || title != null || actions != null), child: body),
      bottomNavigationBar: bottom,
    );
  }
}

class H1 extends StatelessWidget {
  const H1(this.text, {super.key, this.sub});
  final String text;
  final String? sub;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(text, style: ts(context, 24, b: true)),
        if (sub != null && sub!.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text(sub!, style: ts(context, 14, color: context.pal.text2))),
      ]);
}

/// Kartu dengan garis tepi (supaya tidak hilang saat silau).
class AppCard extends StatelessWidget {
  const AppCard({super.key, required this.children, this.onTap, this.padding = const EdgeInsets.all(20), this.color, this.gap = 12});
  final List<Widget> children;
  final VoidCallback? onTap;
  final EdgeInsets padding;
  final Color? color;
  final double gap;
  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final content = Padding(
      padding: padding,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
        for (var i = 0; i < children.length; i++) ...[if (i > 0) SizedBox(height: gap), children[i]],
      ]),
    );
    return Material(
      color: color ?? p.card,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24), side: BorderSide(color: p.cardLine, width: 1)),
      clipBehavior: Clip.antiAlias,
      child: onTap == null ? content : InkWell(onTap: onTap, child: content),
    );
  }
}

/// Baris judul + teks kecil di kanan.
class RowBetween extends StatelessWidget {
  const RowBetween(this.left, this.right, {super.key});
  final Widget left;
  final Widget? right;
  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
        Expanded(child: left),
        if (right != null) ...[const SizedBox(width: 12), right!],
      ]);
}

/// Judul dua baris (tebal + keterangan) dengan label/aksi di kanan.
class TitleSub extends StatelessWidget {
  const TitleSub(this.title, {super.key, this.sub, this.size = 18, this.trailing, this.maxLines = 2});
  final String title;
  final String? sub;
  final double size;
  final Widget? trailing;
  final int maxLines;
  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: ts(context, size, b: true), maxLines: maxLines, overflow: TextOverflow.ellipsis),
            if (sub != null && sub!.isNotEmpty)
              Padding(padding: const EdgeInsets.only(top: 2), child: Text(sub!, style: ts(context, 14, color: context.pal.text2))),
          ]),
        ),
        if (trailing != null) ...[const SizedBox(width: 12), trailing!],
      ]);
}

class ProgressLine extends StatelessWidget {
  const ProgressLine(this.pct, {super.key});
  final int pct;
  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(999),
        child: LinearProgressIndicator(value: pct.clamp(0, 100) / 100, minHeight: 10, backgroundColor: context.pal.tint, color: context.pal.accent),
      );
}

/// Catatan berwarna: info (abu-biru), warn, bad.
class Note extends StatelessWidget {
  const Note(this.text, {super.key, this.kind = 'info', this.icon, this.title, this.child});
  final String text;
  final String kind;
  final IconData? icon;
  final String? title;
  final Widget? child;
  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final (bg, fg) = kind == 'bad' ? (p.badBg, p.badInk) : kind == 'warn' ? (p.warnBg, p.warnInk) : (p.demoBg, p.demoInk);
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(16)),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(icon ?? (kind == 'info' ? Icons.info_outline : Icons.warning_amber_rounded), color: fg, size: 22),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (title != null) Text(title!, style: ts(context, 16, b: true, color: fg)),
            if (text.isNotEmpty) Text(text, style: ts(context, 16, color: fg)),
            if (child != null) child!,
          ]),
        ),
      ]),
    );
  }
}

/// Muncul bila data yang tampil bukan yang terbaru dari server.
class OfflineNote extends StatelessWidget {
  const OfflineNote({super.key});
  @override
  Widget build(BuildContext context) {
    final s = Store.I;
    if (s.online) return const SizedBox.shrink();
    final at = s.lastRefresh;
    return Note(
      at == null ? 'Tanpa sinyal. Data dari server belum pernah diambil di HP ini.' : 'Tanpa sinyal. Menampilkan data di HP (diperbarui ${relDay(isoDay(at)).toLowerCase()} ${at.hour.toString().padLeft(2, '0')}.${at.minute.toString().padLeft(2, '0')}).',
      icon: Icons.cloud_off,
    );
  }
}

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.icon, required this.title, this.body, this.action});
  final IconData icon;
  final String title;
  final String? body;
  final Widget? action;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 32, horizontal: 8),
        child: Column(children: [
          Container(
            width: 64,
            height: 64,
            decoration: BoxDecoration(color: context.pal.tint, shape: BoxShape.circle),
            child: Icon(icon, size: 32, color: context.pal.text2),
          ),
          const SizedBox(height: 12),
          Text(title, style: ts(context, 18, b: true), textAlign: TextAlign.center),
          if (body != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(body!, style: ts(context, 16, color: context.pal.text2), textAlign: TextAlign.center)),
          if (action != null) Padding(padding: const EdgeInsets.only(top: 16), child: action!),
        ]),
      );
}

// ------------------------------------------------------------ tombol
enum BtnKind { primary, soft, outline, ghost, danger, light }

class Btn extends StatelessWidget {
  const Btn(this.label, {super.key, this.onPressed, this.icon, this.kind = BtnKind.primary, this.small = false, this.busy = false, this.trailing});
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final IconData? trailing;
  final BtnKind kind;
  final bool small;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final (bg, fg, side) = switch (kind) {
      BtnKind.primary => (p.accent, p.onAccent, BorderSide.none),
      BtnKind.soft => (p.accentSoft, p.accentSoftInk, BorderSide.none),
      BtnKind.outline => (p.card, p.text, BorderSide(color: p.lineStrong, width: 2)),
      BtnKind.ghost => (Colors.transparent, p.accent, BorderSide.none),
      BtnKind.danger => (Colors.transparent, p.dark ? p.badInk : p.badFill, BorderSide.none),
      BtnKind.light => (p.heroText, p.hero, BorderSide.none),
    };
    final h = small ? 44.0 : 56.0;
    return SizedBox(
      height: h,
      child: TextButton(
        onPressed: busy ? null : onPressed,
        style: TextButton.styleFrom(
          backgroundColor: bg,
          foregroundColor: fg,
          disabledForegroundColor: fg.withValues(alpha: 0.6),
          disabledBackgroundColor: bg == Colors.transparent ? bg : bg.withValues(alpha: 0.7),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: side),
          padding: EdgeInsets.symmetric(horizontal: small ? 14 : 20),
          textStyle: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
        ),
        child: Row(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
          if (busy) ...[SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.5, color: fg)), const SizedBox(width: 10)],
          if (!busy && icon != null) ...[Icon(icon, size: small ? 20 : 22), const SizedBox(width: 8)],
          Flexible(child: Text(label, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center)),
          if (trailing != null) ...[const SizedBox(width: 8), Icon(trailing, size: 20)],
        ]),
      ),
    );
  }
}

/// Dua tombol berdampingan.
class Duo extends StatelessWidget {
  const Duo(this.a, this.b, {super.key});
  final Widget a, b;
  @override
  Widget build(BuildContext context) => Row(children: [Expanded(child: a), const SizedBox(width: 12), Expanded(child: b)]);
}

/// Tombol pilihan (chip) dengan tanda centang saat aktif.
class Choice extends StatelessWidget {
  const Choice(this.label, {super.key, required this.selected, required this.onTap, this.count});
  final String label;
  final bool selected;
  final VoidCallback onTap;
  final int? count;
  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Material(
      color: selected ? p.accent : p.card,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999), side: BorderSide(color: selected ? p.accent : p.lineStrong, width: 2)),
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 44),
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            if (selected) ...[Icon(Icons.check, size: 18, color: p.onAccent), const SizedBox(width: 4)],
            Text(label, style: ts(context, 16, s: true, color: selected ? p.onAccent : p.text)),
            if (count != null) Text(' $count', style: ts(context, 16, color: selected ? p.onAccent : p.text2)),
          ]),
        ),
      ),
    );
  }
}

/// Baris pilihan yang bisa digeser ke samping.
class ChoiceRow extends StatelessWidget {
  const ChoiceRow({super.key, required this.children, this.wrap = false});
  final List<Widget> children;
  final bool wrap;
  @override
  Widget build(BuildContext context) => wrap
      ? Wrap(spacing: 8, runSpacing: 8, children: children)
      : SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(children: [for (var i = 0; i < children.length; i++) ...[if (i > 0) const SizedBox(width: 8), children[i]]]),
        );
}

/// Pilihan bersegmen (satu dari beberapa), selebar layar.
class Seg<T> extends StatelessWidget {
  const Seg({super.key, required this.options, required this.value, required this.onChanged});
  final List<(T, String)> options;
  final T value;
  final ValueChanged<T> onChanged;
  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(color: p.tint, borderRadius: BorderRadius.circular(16)),
      child: Row(children: [
        for (final (v, l) in options)
          Expanded(
            child: GestureDetector(
              onTap: () => onChanged(v),
              child: Container(
                constraints: const BoxConstraints(minHeight: 44),
                alignment: Alignment.center,
                padding: const EdgeInsets.symmetric(horizontal: 4),
                decoration: BoxDecoration(
                  color: v == value ? p.card : Colors.transparent,
                  borderRadius: BorderRadius.circular(12),
                  border: v == value ? Border.all(color: p.lineStrong, width: 2) : null,
                ),
                child: Text(l, style: ts(context, 16, b: v == value, color: v == value ? p.text : p.text2), textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis),
              ),
            ),
          ),
      ]),
    );
  }
}

// ------------------------------------------------------------ isian
class Field extends StatelessWidget {
  const Field(this.label, {super.key, required this.child, this.hint});
  final String label;
  final Widget child;
  final String? hint;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(label, style: ts(context, 16, s: true)),
        const SizedBox(height: 6),
        child,
        if (hint != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(hint!, style: ts(context, 14, color: context.pal.text2))),
      ]);
}

class Input extends StatelessWidget {
  const Input({super.key, required this.controller, this.hint, this.keyboard, this.lines = 1, this.onChanged, this.prefix, this.maxLength, this.autofocus = false, this.readOnly = false, this.onTap});
  final TextEditingController controller;
  final String? hint;
  final TextInputType? keyboard;
  final int lines;
  final ValueChanged<String>? onChanged;
  final String? prefix;
  final int? maxLength;
  final bool autofocus;
  final bool readOnly;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => TextField(
        controller: controller,
        keyboardType: keyboard ?? (lines > 1 ? TextInputType.multiline : TextInputType.text),
        minLines: lines,
        maxLines: lines == 1 ? 1 : lines + 3,
        maxLength: maxLength,
        autofocus: autofocus,
        readOnly: readOnly,
        onTap: onTap,
        onChanged: onChanged,
        textCapitalization: TextCapitalization.sentences,
        style: ts(context, 16),
        decoration: InputDecoration(hintText: hint, prefixText: prefix == null ? null : '$prefix ', counterText: ''),
      );
}

/// Isian dengan saran (ketik bebas atau pilih dari daftar).
class SuggestInput extends StatefulWidget {
  const SuggestInput({super.key, required this.controller, required this.options, this.hint, this.onSelected, this.onChanged});
  final TextEditingController controller;
  final List<String> options;
  final String? hint;
  final ValueChanged<String>? onSelected;
  final ValueChanged<String>? onChanged;
  @override
  State<SuggestInput> createState() => _SuggestInputState();
}

class _SuggestInputState extends State<SuggestInput> {
  final _focus = FocusNode();
  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, box) => RawAutocomplete<String>(
          textEditingController: widget.controller,
          focusNode: _focus,
          optionsBuilder: (v) {
            final q = v.text.trim().toLowerCase();
            final list = q.isEmpty ? widget.options : widget.options.where((o) => o.toLowerCase().contains(q)).toList();
            return list.take(30);
          },
          onSelected: (v) {
            widget.onSelected?.call(v);
            widget.onChanged?.call(v);
          },
          fieldViewBuilder: (context, ctl, focus, submit) => TextField(
            controller: ctl,
            focusNode: focus,
            onChanged: widget.onChanged,
            textCapitalization: TextCapitalization.sentences,
            style: ts(context, 16),
            decoration: InputDecoration(hintText: widget.hint, suffixIcon: const Icon(Icons.arrow_drop_down)),
          ),
          optionsViewBuilder: (context, select, opts) => Align(
            alignment: Alignment.topLeft,
            child: Material(
              elevation: 4,
              color: context.pal.card,
              borderRadius: BorderRadius.circular(16),
              child: ConstrainedBox(
                constraints: BoxConstraints(maxHeight: 260, maxWidth: box.maxWidth),
                child: ListView(
                  padding: EdgeInsets.zero,
                  shrinkWrap: true,
                  children: [
                    for (final o in opts)
                      InkWell(
                        onTap: () => select(o),
                        child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14), child: Text(o, style: ts(context, 16))),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
}

/// Pilihan dari daftar (dropdown) dengan gaya isian.
class Select<T> extends StatelessWidget {
  const Select({super.key, required this.value, required this.items, required this.onChanged});
  final T value;
  final List<(T, String)> items;
  final ValueChanged<T> onChanged;
  @override
  Widget build(BuildContext context) => DropdownButtonFormField<T>(
        value: items.any((e) => e.$1 == value) ? value : null,
        isExpanded: true,
        style: ts(context, 16),
        dropdownColor: context.pal.card,
        items: [for (final (v, l) in items) DropdownMenuItem<T>(value: v, child: Text(l, overflow: TextOverflow.ellipsis))],
        onChanged: (v) {
          if (v != null) onChanged(v);
        },
      );
}

/// Isian tanggal (yyyy-mm-dd). Kosong boleh bila [allowEmpty].
class DateInput extends StatelessWidget {
  const DateInput({super.key, required this.value, required this.onChanged, this.allowEmpty = false});
  final String? value;
  final ValueChanged<String?> onChanged;
  final bool allowEmpty;
  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return Material(
      color: p.card,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: p.lineStrong, width: 2)),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () async {
          final init = tryDate(value) ?? DateTime.now();
          final d = await showDatePicker(context: context, initialDate: init, firstDate: DateTime(2015), lastDate: DateTime(2040), locale: const Locale('id'));
          if (d != null) onChanged(isoDay(d));
        },
        child: Container(
          constraints: const BoxConstraints(minHeight: 56),
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Row(children: [
            Icon(Icons.calendar_today_outlined, size: 20, color: p.text2),
            const SizedBox(width: 12),
            Expanded(child: Text(value == null || value!.isEmpty ? 'Pilih tanggal' : fmtDate(value), style: ts(context, 16, color: value == null ? p.placeholder : p.text))),
            if (allowEmpty && value != null && value!.isNotEmpty)
              IconButton(onPressed: () => onChanged(null), icon: const Icon(Icons.close), tooltip: 'Kosongkan'),
          ]),
        ),
      ),
    );
  }
}

class ErrText extends StatelessWidget {
  const ErrText(this.text, {super.key});
  final String? text;
  @override
  Widget build(BuildContext context) =>
      text == null || text!.isEmpty ? const SizedBox.shrink() : Text(text!, style: ts(context, 16, s: true, color: context.pal.dark ? context.pal.badInk : context.pal.badFill));
}

/// Baris keterangan: label di kiri, isi di kanan.
class KV extends StatelessWidget {
  const KV(this.k, this.v, {super.key, this.child});
  final String k;
  final String? v;
  final Widget? child;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(width: 110, child: Text(k, style: ts(context, 16, color: context.pal.text2))),
          Expanded(child: child ?? Text(v == null || v!.isEmpty ? '–' : v!, style: ts(context, 16, s: true), textAlign: TextAlign.right)),
        ]),
      );
}

/// Baris daftar yang bisa diketuk (judul, keterangan, label kanan).
class ListRow extends StatelessWidget {
  const ListRow({super.key, required this.title, this.sub, this.trailing, this.onTap, this.leading, this.subColor});
  final String title;
  final String? sub;
  final Widget? trailing;
  final Widget? leading;
  final VoidCallback? onTap;
  final Color? subColor;
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 56),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
          decoration: BoxDecoration(border: Border(top: BorderSide(color: context.pal.line))),
          child: Row(children: [
            if (leading != null) ...[leading!, const SizedBox(width: 12)],
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: ts(context, 16, b: true), maxLines: 2, overflow: TextOverflow.ellipsis),
                if (sub != null && sub!.isNotEmpty) Text(sub!, style: ts(context, 14, color: subColor ?? context.pal.text2), maxLines: 1, overflow: TextOverflow.ellipsis),
              ]),
            ),
            if (trailing != null) ...[const SizedBox(width: 12), trailing!],
          ]),
        ),
      );
}

/// Kartu berisi daftar baris (judul di atas).
class ListCard extends StatelessWidget {
  const ListCard({super.key, this.title, this.trailing, required this.rows});
  final String? title;
  final Widget? trailing;
  final List<Widget> rows;
  @override
  Widget build(BuildContext context) => AppCard(padding: EdgeInsets.zero, gap: 0, children: [
        if (title != null)
          Padding(padding: const EdgeInsets.fromLTRB(20, 16, 20, 12), child: RowBetween(Text(title!, style: ts(context, 18, b: true)), trailing)),
        ...rows,
      ]);
}

class Avatar extends StatelessWidget {
  const Avatar(this.name, {super.key, this.size = 44});
  final String? name;
  final double size;
  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(color: context.pal.accentSoft, shape: BoxShape.circle),
        child: Text(initial(name), style: ts(context, size * 0.42, b: true, color: context.pal.accentSoftInk)),
      );
}

// ------------------------------------------------------------ pesan & dialog
void toast(BuildContext context, String msg, {String kind = 'ok'}) {
  final p = context.pal;
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Row(children: [
        ShapeIcon(kind, size: 14, color: kind == 'ok' ? const Color(0xFF8FD4B3) : kind == 'warn' ? const Color(0xFFFBD38D) : const Color(0xFFF7B4AA)),
        const SizedBox(width: 10),
        Expanded(child: Text(msg, style: TextStyle(color: p.heroText, fontSize: 16))),
      ]),
      duration: const Duration(seconds: 4),
    ));
}

/// "Laporan tersimpan" / "... tersimpan di HP. Terkirim otomatis saat ada sinyal."
void savedToast(BuildContext context, String what) {
  final s = Store.I;
  if (s.online && s.pendingCount == 0) {
    toast(context, '$what tersimpan');
  } else {
    toast(context, '$what tersimpan di HP. Terkirim otomatis saat ada sinyal.', kind: s.online ? 'ok' : 'warn');
  }
}

void errorToast(BuildContext context, Object e) => toast(context, errMsg(e), kind: 'bad');

Future<bool> confirm(BuildContext context, String msg, {String yes = 'Ya', bool danger = false}) async {
  final r = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      content: Text(msg, style: ts(c, 16)),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Batal')),
        TextButton(
          onPressed: () => Navigator.pop(c, true),
          child: Text(yes, style: TextStyle(fontWeight: FontWeight.w800, color: danger ? c.pal.badFill : c.pal.accent)),
        ),
      ],
    ),
  );
  return r == true;
}

/// Lembar dari bawah (pilihan, formulir kecil).
Future<T?> openSheet<T>(BuildContext context, String title, Widget Function(BuildContext) body) => showModalBottomSheet<T>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (c) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.of(c).viewInsets.bottom),
        child: DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.75,
          minChildSize: 0.4,
          maxChildSize: 0.95,
          builder: (c, scroll) => ListView(
            controller: scroll,
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 32),
            children: [
              Padding(padding: const EdgeInsets.only(bottom: 16), child: Text(title, style: ts(c, 18, b: true))),
              body(c),
            ],
          ),
        ),
      ),
    );

/// Baris pilihan besar (ikon + teks) untuk lembar pilihan dan menu Catat.
class Tile extends StatelessWidget {
  const Tile({super.key, required this.icon, required this.title, this.sub, this.onTap, this.danger = false, this.accent = false, this.big = false});
  final IconData icon;
  final String title;
  final String? sub;
  final VoidCallback? onTap;
  final bool danger, accent, big;
  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final fg = danger ? (p.dark ? p.badInk : p.badFill) : p.text;
    return Material(
      color: accent ? p.accentSoft : p.card,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: p.cardLine)),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Container(
          constraints: BoxConstraints(minHeight: big ? 76 : 60),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Row(children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(color: danger ? p.badBg : p.tint, borderRadius: BorderRadius.circular(12)),
              child: Icon(icon, color: danger ? (p.dark ? p.badInk : p.badFill) : p.accent),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: ts(context, big ? 18 : 16, b: true, color: fg)),
                if (sub != null) Text(sub!, style: ts(context, 14, color: p.text2)),
              ]),
            ),
            if (big) Icon(Icons.chevron_right, color: p.text2),
          ]),
        ),
      ),
    );
  }
}

// ------------------------------------------------------------ foto
/// Foto dari server atau dari HP. Versi kecil tampil dulu; tanpa sinyal memakai simpanan HP.
class PhotoView extends StatefulWidget {
  const PhotoView(this.photo, {super.key, this.full = false, this.fit = BoxFit.cover, this.bucket = photoBucket});
  final Rec photo;
  final bool full;
  final BoxFit fit;
  final String bucket;
  @override
  State<PhotoView> createState() => _PhotoViewState();
}

class _PhotoViewState extends State<PhotoView> {
  File? _file;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(PhotoView old) {
    super.didUpdateWidget(old);
    if (old.photo['id'] != widget.photo['id'] || old.full != widget.full) {
      _file = null;
      _failed = false;
      _load();
    }
  }

  void _set(File f) {
    if (mounted) setState(() => _file = f);
  }

  Future<void> _load() async {
    final x = widget.photo;
    final local = str(widget.full ? x['_local'] : (x['_localThumb'] ?? x['_local']));
    if (local != null && File(local).existsSync()) {
      setState(() => _file = File(local));
      return;
    }
    final path = str(x['storage_path']);
    if (path == null) {
      setState(() => _failed = true);
      return;
    }
    final store = PhotoStore.instance!;
    final thumb = thumbPath(path);
    final fFull = store.fileFor(widget.bucket, path), fThumb = store.fileFor(widget.bucket, thumb);
    List<String> want;
    if (widget.full) {
      if (fFull.existsSync()) return _set(fFull);
      if (fThumb.existsSync()) _set(fThumb); // versi kecil dulu sambil menunggu foto penuh
      want = [path];
    } else {
      if (fThumb.existsSync()) return _set(fThumb);
      if (fFull.existsSync()) return _set(fFull);
      want = [thumb, path]; // foto lama mungkin belum punya versi kecil
    }
    for (final pth in want) {
      try {
        final bytes = await Store.I.remote.download(widget.bucket, pth);
        await store.keep(widget.bucket, pth, bytes);
        return _set(store.fileFor(widget.bucket, pth));
      } catch (e) {
        if (isNetworkError(e)) break; // tanpa sinyal: tidak usah coba yang lain
      }
    }
    if (mounted && _file == null) setState(() => _failed = true);
  }

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    if (_file != null) return Image.file(_file!, fit: widget.fit, cacheWidth: widget.full ? null : 480, gaplessPlayback: true);
    return Container(
      color: p.tint,
      alignment: Alignment.center,
      padding: const EdgeInsets.all(8),
      child: _failed
          ? Text('Foto tampil saat ada sinyal', style: ts(context, 14, color: p.text2), textAlign: TextAlign.center)
          : SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: p.text2)),
    );
  }
}

// ------------------------------------------------------------ tautan luar
Future<void> openUrl(BuildContext context, String url) async {
  final ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  if (!ok && context.mounted) toast(context, 'Tidak bisa membuka tautan', kind: 'bad');
}

Future<void> shareWhatsApp(BuildContext context, String text) => openUrl(context, 'https://wa.me/?text=${Uri.encodeComponent(text)}');
