import 'package:flutter/material.dart';

/// Fourgo brand tokens — the same values as the web design system (tokens.json).
abstract final class FG {
  // Main: Atlas Navy · Accent: Sahara Orange · Support: Route Teal
  static const navy = Color(0xFF16255C);
  static const orange = Color(0xFFFF6B1A);
  static const orangeStrong = Color(0xFFF05A0A);
  static const orangeSoft = Color(0xFFFFF1E8);
  static const accentInk = Color(0xFFC2410C); // orange as text (4.7:1)
  static const teal = Color(0xFF0FB5A2);
  static const tealInk = Color(0xFF0B7D70); // teal as text (5.0:1)
  static const tealSoft = Color(0xFFE6F7F4);

  static const surface0 = Color(0xFFFFFFFF);
  static const surface1 = Color(0xFFF4F6FB);
  static const surface2 = Color(0xFFE9EDF5);
  static const border = Color(0xFFE2E7F0);
  static const text = Color(0xFF121B3A);
  static const text2 = Color(0xFF5E6B85);
  static const text3 = Color(0xFF8A94AB);

  static const warning = Color(0xFFB54708);
  static const warningSoft = Color(0xFFFEF3E2);
  static const danger = Color(0xFFB42318);
  static const dangerSoft = Color(0xFFFEECEB);
  static const info = Color(0xFF2B47A8);

  // dark theme
  static const dBg = Color(0xFF0B1226);
  static const dSurface = Color(0xFF131C33);
  static const dSurface2 = Color(0xFF1C2742);
  static const dBorder = Color(0xFF26324F);
  static const dOrange = Color(0xFFFF7A2E);
  static const dTeal = Color(0xFF2DD4BF);
  static const dText = Color(0xFFF3F5FA);
  static const dText2 = Color(0xFF97A2B8);

  static const radiusSm = 8.0;
  static const radiusMd = 12.0;
  static const radiusLg = 16.0;
  static const radiusSheet = 20.0;

  /// Driver touch targets are at least 56 px: used with gloves, in a moving van.
  static const tapTarget = 56.0;

  static const ease = Cubic(0.2, 0, 0, 1);
}

ThemeData fourgoTheme(Brightness b) {
  final dark = b == Brightness.dark;
  final scheme = ColorScheme(
    brightness: b,
    primary: dark ? FG.dOrange : FG.orange,
    onPrimary: FG.navy, // labels on orange are navy, never white (white is 2.9:1)
    secondary: dark ? FG.dTeal : FG.tealInk,
    onSecondary: dark ? FG.navy : Colors.white,
    tertiary: FG.navy,
    onTertiary: Colors.white,
    error: dark ? const Color(0xFFFF8A80) : FG.danger,
    onError: Colors.white,
    surface: dark ? FG.dBg : FG.surface0,
    onSurface: dark ? FG.dText : FG.text,
    surfaceContainerLowest: dark ? FG.dBg : FG.surface0,
    surfaceContainerLow: dark ? FG.dSurface : FG.surface1,
    surfaceContainer: dark ? FG.dSurface : FG.surface1,
    surfaceContainerHigh: dark ? FG.dSurface2 : FG.surface2,
    onSurfaceVariant: dark ? FG.dText2 : FG.text2,
    outline: dark ? FG.dBorder : FG.border,
    outlineVariant: dark ? FG.dBorder : FG.border,
  );
  final base = ThemeData(colorScheme: scheme, useMaterial3: true, fontFamily: 'Inter', fontFamilyFallback: const ['IBMPlexSansArabic']);
  final t = base.textTheme;
  return base.copyWith(
    scaffoldBackgroundColor: scheme.surface,
    textTheme: t.copyWith(
      displaySmall: t.displaySmall?.copyWith(fontSize: 34, height: 40 / 34, fontWeight: FontWeight.w700, letterSpacing: -0.7, fontFeatures: const [FontFeature.tabularFigures()]),
      headlineSmall: t.headlineSmall?.copyWith(fontSize: 24, height: 32 / 24, fontWeight: FontWeight.w700, letterSpacing: -0.36),
      titleLarge: t.titleLarge?.copyWith(fontSize: 20, height: 28 / 20, fontWeight: FontWeight.w600, letterSpacing: -0.2),
      titleMedium: t.titleMedium?.copyWith(fontSize: 17, height: 24 / 17, fontWeight: FontWeight.w600),
      bodyLarge: t.bodyLarge?.copyWith(fontSize: 17, height: 24 / 17),
      bodyMedium: t.bodyMedium?.copyWith(fontSize: 15, height: 22 / 15),
      labelLarge: t.labelLarge?.copyWith(fontSize: 15, fontWeight: FontWeight.w600),
      labelMedium: t.labelMedium?.copyWith(fontSize: 13, height: 18 / 13, fontWeight: FontWeight.w600),
      bodySmall: t.bodySmall?.copyWith(fontSize: 12, height: 16 / 12, fontWeight: FontWeight.w500),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size.fromHeight(FG.tapTarget),
        backgroundColor: scheme.primary,
        foregroundColor: FG.navy,
        textStyle: const TextStyle(fontFamily: 'Inter', fontSize: 16, fontWeight: FontWeight.w700),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(FG.radiusMd)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size.fromHeight(FG.tapTarget),
        foregroundColor: scheme.onSurface,
        side: BorderSide(color: scheme.outline),
        textStyle: const TextStyle(fontFamily: 'Inter', fontSize: 16, fontWeight: FontWeight.w600),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(FG.radiusMd)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: dark ? FG.dSurface : FG.surface1,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(FG.radiusSm), borderSide: BorderSide.none),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(FG.radiusSm), borderSide: BorderSide(color: scheme.primary, width: 2)),
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      color: scheme.surface,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(FG.radiusLg), side: BorderSide(color: scheme.outline)),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: scheme.surface,
      indicatorColor: dark ? const Color(0xFF3A2314) : FG.orangeSoft,
      labelTextStyle: WidgetStatePropertyAll(const TextStyle(fontFamily: 'Inter', fontSize: 12, fontWeight: FontWeight.w600)),
    ),
    snackBarTheme: SnackBarThemeData(behavior: SnackBarBehavior.floating, backgroundColor: FG.navy, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(FG.radiusMd))),
    pageTransitionsTheme: const PageTransitionsTheme(builders: {
      TargetPlatform.android: PredictiveBackPageTransitionsBuilder(),
      TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
    }),
  );
}
