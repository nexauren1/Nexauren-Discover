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
    final scheme =
        ColorScheme.fromSeed(
          seedColor: violet,
          brightness: Brightness.light,
        ).copyWith(
          primary: const Color(0xFF7040E8),
          secondary: const Color(0xFF087FAD),
          surface: const Color(0xFFF5F4FC),
        );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      colorScheme: scheme,
      scaffoldBackgroundColor: const Color(0xFFF7F7FC),
      appBarTheme: const AppBarTheme(
        backgroundColor: Color(0xFFF7F7FC),
        foregroundColor: Color(0xFF15152B),
        elevation: 0,
        centerTitle: false,
      ),
      navigationBarTheme: const NavigationBarThemeData(
        backgroundColor: Color(0xFFFFFFFF),
        indicatorColor: Color(0xFFE9E2FF),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.black.withValues(alpha: 0.035),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(18),
          borderSide: BorderSide.none,
        ),
      ),
    );
  }
}
