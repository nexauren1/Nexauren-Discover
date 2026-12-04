import 'package:material_ui/material_ui.dart';

import 'core/theme/app_theme.dart';
import 'core/services/discover_api.dart';
import 'features/shell/discover_shell.dart';

class NexaurenDiscoverApp extends StatefulWidget {
  const NexaurenDiscoverApp({super.key, this.discoverApi, this.firebaseReady = false});

  final DiscoverApi? discoverApi;
  final bool firebaseReady;

  @override
  State<NexaurenDiscoverApp> createState() => _NexaurenDiscoverAppState();
}

class _NexaurenDiscoverAppState extends State<NexaurenDiscoverApp> {
  ThemeMode _themeMode = ThemeMode.light;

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
        api: widget.discoverApi,
        isDark: _themeMode == ThemeMode.dark,
        onToggleTheme: _toggleTheme,
      ),
    );
  }
}
