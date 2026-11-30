// Palet "lapangan" (sama dengan app/css/style.css): kontras tinggi supaya terbaca
// di bawah sinar matahari. Huruf 5 ukuran: 40 · 24 · 18 · 16 · 14. Berat 400 / 600 / 800.
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

@immutable
class Pal extends ThemeExtension<Pal> {
  final Color bg, card, cardLine, text, text2, placeholder, line, lineStrong, tint;
  final Color accent, accentSoft, accentSoftInk, onAccent;
  final Color hero, heroSub, heroText;
  final Color demoBg, demoInk, warnBg, warnInk, badBg, badInk, okBg, okInk, offBg, offInk;
  final Color okFill, warnFill, badFill, offStroke;
  final bool dark;

  const Pal({
    required this.bg, required this.card, required this.cardLine, required this.text, required this.text2,
    required this.placeholder, required this.line, required this.lineStrong, required this.tint,
    required this.accent, required this.accentSoft, required this.accentSoftInk, required this.onAccent,
    required this.hero, required this.heroSub, required this.heroText,
    required this.demoBg, required this.demoInk, required this.warnBg, required this.warnInk,
    required this.badBg, required this.badInk, required this.okBg, required this.okInk, required this.offBg, required this.offInk,
    required this.okFill, required this.warnFill, required this.badFill, required this.offStroke, required this.dark,
  });

  static const light = Pal(
    bg: Color(0xFFEEF1F5), card: Color(0xFFFFFFFF), cardLine: Color(0xFF7D8B9E), text: Color(0xFF0B1220),
    text2: Color(0xFF2F3B4C), placeholder: Color(0xFF4B5563), line: Color(0xFFD5DCE5), lineStrong: Color(0xFF4B5563),
    tint: Color(0xFFDCE3EC), accent: Color(0xFF0A47A8), accentSoft: Color(0xFFDCE8FA), accentSoftInk: Color(0xFF08337A),
    onAccent: Color(0xFFFFFFFF), hero: Color(0xFF0F1B2D), heroSub: Color(0xFFC3CEDD), heroText: Color(0xFFF2F5F9),
    demoBg: Color(0xFFE2E8F0), demoInk: Color(0xFF1E2B3C), warnBg: Color(0xFFFDECC8), warnInk: Color(0xFF6B3E00),
    badBg: Color(0xFFFDDCDC), badInk: Color(0xFF8E1515), okBg: Color(0xFFD7F0E2), okInk: Color(0xFF0B5A35),
    offBg: Color(0xFFE2E8F0), offInk: Color(0xFF2F3B4C),
    okFill: Color(0xFF157347), warnFill: Color(0xFF9A5B00), badFill: Color(0xFFC81E1E), offStroke: Color(0xFF4B5563), dark: false,
  );

  static const darkPal = Pal(
    bg: Color(0xFF101010), card: Color(0xFF1C1C1E), cardLine: Color(0xFF626268), text: Color(0xFFF5F5F5),
    text2: Color(0xFFB3B3B8), placeholder: Color(0xFF8E8E93), line: Color(0xFF2C2C2E), lineStrong: Color(0xFFA1A1A8),
    tint: Color(0xFF2C2C2E), accent: Color(0xFF8AB4F8), accentSoft: Color(0xFF16263F), accentSoftInk: Color(0xFFBFD6FF),
    onAccent: Color(0xFF1C1C1E), hero: Color(0xFF2A2A2C), heroSub: Color(0xFFB3B3B8), heroText: Color(0xFFF5F5F5),
    demoBg: Color(0xFF1F2733), demoInk: Color(0xFFC9D6E8), warnBg: Color(0xFF3A2A10), warnInk: Color(0xFFFBD38D),
    badBg: Color(0xFF3A1A16), badInk: Color(0xFFF7B4AA), okBg: Color(0xFF13301F), okInk: Color(0xFF8FD4B3),
    offBg: Color(0xFF2C2C2E), offInk: Color(0xFFB3B3B8),
    okFill: Color(0xFF3FB37A), warnFill: Color(0xFFE0A030), badFill: Color(0xFFF26B5B), offStroke: Color(0xFFA1A1A8), dark: true,
  );

  /// Warna label status: (latar, tulisan, bentuk)
  (Color, Color, Color) status(String key) {
    switch (key) {
      case 'bad':
        return (badBg, badInk, badFill);
      case 'warn':
        return (warnBg, warnInk, warnFill);
      case 'off':
        return (offBg, offInk, offStroke);
      default:
        return (okBg, okInk, okFill);
    }
  }

  @override
  Pal copyWith() => this;
  @override
  Pal lerp(ThemeExtension<Pal>? other, double t) => t < 0.5 ? this : (other as Pal? ?? this);
}

extension PalX on BuildContext {
  Pal get pal => Theme.of(this).extension<Pal>()!;
}

/// Gaya huruf: ukuran 40/24/18/16/14, tebal = 800 (b) / 600 (s) / 400.
TextStyle ts(BuildContext c, double size, {bool b = false, bool s = false, Color? color, double? height}) => TextStyle(
      fontSize: size,
      fontWeight: b ? FontWeight.w800 : s ? FontWeight.w600 : FontWeight.w400,
      color: color ?? c.pal.text,
      height: height ?? (size >= 24 ? 1.2 : 1.35),
    );

ThemeData buildTheme(Pal p) {
  final base = p.dark ? ThemeData.dark(useMaterial3: true) : ThemeData.light(useMaterial3: true);
  OutlineInputBorder border(Color c, [double w = 2]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: c, width: w));
  return base.copyWith(
    extensions: [p],
    scaffoldBackgroundColor: p.bg,
    colorScheme: base.colorScheme.copyWith(
      primary: p.accent, onPrimary: p.onAccent, surface: p.card, onSurface: p.text, error: p.badFill,
      secondary: p.accent, surfaceTint: Colors.transparent,
    ),
    textTheme: base.textTheme.apply(bodyColor: p.text, displayColor: p.text),
    appBarTheme: AppBarTheme(backgroundColor: p.bg, foregroundColor: p.text, elevation: 0, scrolledUnderElevation: 0),
    dividerColor: p.line,
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: p.card,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      border: border(p.lineStrong),
      enabledBorder: border(p.lineStrong),
      focusedBorder: border(p.accent, 3),
      errorBorder: border(p.badFill),
      hintStyle: TextStyle(color: p.placeholder, fontSize: 16),
      labelStyle: TextStyle(color: p.text2, fontSize: 16),
    ),
    snackBarTheme: SnackBarThemeData(behavior: SnackBarBehavior.floating, backgroundColor: p.hero, contentTextStyle: TextStyle(color: p.heroText, fontSize: 16)),
    bottomSheetTheme: BottomSheetThemeData(backgroundColor: p.card, showDragHandle: true),
    dialogTheme: DialogThemeData(backgroundColor: p.card),
    checkboxTheme: CheckboxThemeData(side: BorderSide(color: p.lineStrong, width: 2)),
    sliderTheme: SliderThemeData(activeTrackColor: p.accent, thumbColor: p.accent, inactiveTrackColor: p.tint, trackHeight: 8),
    progressIndicatorTheme: ProgressIndicatorThemeData(color: p.accent),
  );
}

/// Pilihan tampilan: Terang (bawaan, paling jelas di bawah matahari) · Gelap · Ikuti HP.
class ThemeCtl extends ValueNotifier<String> {
  ThemeCtl() : super('terang');
  static final I = ThemeCtl();

  Future<void> load() async {
    final p = await SharedPreferences.getInstance();
    value = p.getString('efata_theme') ?? 'terang';
  }

  Future<void> set(String v) async {
    value = v;
    final p = await SharedPreferences.getInstance();
    await p.setString('efata_theme', v);
  }

  ThemeMode get mode => value == 'gelap' ? ThemeMode.dark : value == 'hp' ? ThemeMode.system : ThemeMode.light;
}
