import 'package:material_ui/material_ui.dart';

import 'core/data/discover_repository.dart';
import 'core/theme/app_theme.dart';
import 'features/shell/discover_shell.dart';

class NexaurenDiscoverApp extends StatefulWidget {
  const NexaurenDiscoverApp({super.key, this.repository});

  final DiscoverRepository? repository;

  @override
  State<NexaurenDiscoverApp> createState() => _NexaurenDiscoverAppState();
}

class _NexaurenDiscoverAppState extends State<NexaurenDiscoverApp> {
  ThemeMode _themeMode = ThemeMode.dark;

  void _toggleTheme() {
    setState(() {
      _themeMode = _themeMode == ThemeMode.dark
          ? ThemeMode.light
          : ThemeMode.dark;
    });
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Nexauren Discover',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light,
      darkTheme: AppTheme.dark,
      themeMode: _themeMode,
      home: DiscoverShell(
        repository: widget.repository,
        isDark: _themeMode == ThemeMode.dark,
        onToggleTheme: _toggleTheme,
      ),
    );
  }
}
