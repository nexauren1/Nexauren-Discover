import 'package:material_ui/material_ui.dart';

abstract final class AppTheme {
  static const Color midnight = Color(0xFF080A1B);
  static const Color midnightSoft = Color(0xFF10142B);
  static const Color violet = Color(0xFF8547FF);
  static const Color magenta = Color(0xFFE342E8);
  static const Color cyan = Color(0xFF18C8F5);
  static const Color muted = Color(0xFF9AA4C5);

  static ThemeData get dark {
    final scheme =
        ColorScheme.fromSeed(
          seedColor: violet,
          brightness: Brightness.dark,
        ).copyWith(
          primary: violet,
          secondary: cyan,
          surface: midnightSoft,
          onSurface: const Color(0xFFF4F5FF),
        );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: scheme,
      scaffoldBackgroundColor: midnight,
      dividerColor: Colors.white.withValues(alpha: 0.08),
      textTheme: ThemeData.dark().textTheme.apply(
        bodyColor: const Color(0xFFF4F5FF),
        displayColor: const Color(0xFFF4F5FF),
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: midnight,
        foregroundColor: Color(0xFFF4F5FF),
        elevation: 0,
        centerTitle: false,
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: const Color(0xFF0E1125),
        indicatorColor: violet.withValues(alpha: 0.24),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          return TextStyle(
            fontSize: 12,
            fontWeight: states.contains(WidgetState.selected)
                ? FontWeight.w700
                : FontWeight.w500,
          );
        }),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white.withValues(alpha: 0.045),
        hintStyle: const TextStyle(color: muted),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.1)),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.1)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: const BorderSide(color: cyan, width: 1.4),
        ),
      ),
    );
  }

  static ThemeData get light {
    const ink = Color(0xFF171A35);
    const violetPrimary = Color(0xFF6941E8);
    const cyanSecondary = Color(0xFF087FAF);
    const page = Color(0xFFF5F7FF);
    const outline = Color(0xFFE1E5F1);

    final scheme =
        ColorScheme.fromSeed(
          seedColor: violetPrimary,
          brightness: Brightness.light,
        ).copyWith(
          primary: violetPrimary,
          onPrimary: Colors.white,
          secondary: cyanSecondary,
          onSecondary: Colors.white,
          tertiary: magenta,
          surface: Colors.white,
          onSurface: ink,
          outline: outline,
          surfaceContainerLowest: Colors.white,
          surfaceContainerLow: const Color(0xFFF8F8FD),
          surfaceContainer: const Color(0xFFF0F2FA),
        );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      colorScheme: scheme,
      scaffoldBackgroundColor: page,
      dividerColor: outline,
      textTheme: ThemeData.light().textTheme.apply(
        bodyColor: const Color(0xFF33364D),
        displayColor: ink,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.white,
        foregroundColor: ink,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        centerTitle: false,
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        indicatorColor: const Color(0xFFE9E3FF),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          return TextStyle(
            color: states.contains(WidgetState.selected)
                ? violetPrimary
                : const Color(0xFF777B91),
            fontSize: 12,
            fontWeight: states.contains(WidgetState.selected)
                ? FontWeight.w800
                : FontWeight.w500,
          );
        }),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: violetPrimary,
          foregroundColor: Colors.white,
          minimumSize: const Size(0, 48),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 13),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(15),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: violetPrimary,
          minimumSize: const Size(0, 46),
          side: const BorderSide(color: Color(0xFFD8D1F4)),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(15),
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        hintStyle: const TextStyle(color: Color(0xFF969AAF)),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 17,
          vertical: 15,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(17),
          borderSide: const BorderSide(color: outline),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(17),
          borderSide: const BorderSide(color: outline),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(17),
          borderSide: const BorderSide(color: violetPrimary, width: 1.5),
        ),
      ),
    );
  }
}
