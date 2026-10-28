import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'state/app_controller.dart';
import 'ui/connections_page.dart';
import 'ui/data_page.dart';
import 'ui/settings_page.dart';
import 'ui/shared.dart';

class NocoManagerApp extends StatefulWidget {
  const NocoManagerApp({
    required this.controller,
    this.initialize = true,
    super.key,
  });
  final AppController controller;
  final bool initialize;
  @override
  State<NocoManagerApp> createState() => _NocoManagerAppState();
}

class _NocoManagerAppState extends State<NocoManagerApp> {
  @override
  void initState() {
    super.initState();
    if (widget.initialize) widget.controller.initialize();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.controller,
    builder: (context, _) => MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'NocoDB Manager',
      locale: const Locale('it'),
      supportedLocales: const [Locale('it')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      theme: appTheme(Brightness.light),
      darkTheme: appTheme(Brightness.dark),
      themeMode: switch (widget.controller.prefs.theme) {
        'dark' => ThemeMode.dark,
        'light' => ThemeMode.light,
        _ => ThemeMode.system,
      },
      home: AppShell(widget.controller),
    ),
  );
}

ThemeData appTheme(Brightness brightness) {
  final colors = ColorScheme.fromSeed(
    seedColor: const Color(0xff0f766e),
    brightness: brightness,
  );
  return ThemeData(
    useMaterial3: true,
    colorScheme: colors,
    scaffoldBackgroundColor: colors.surface,
    appBarTheme: AppBarTheme(
      backgroundColor: colors.surface,
      surfaceTintColor: Colors.transparent,
      centerTitle: false,
      titleTextStyle: TextStyle(
        fontSize: 21,
        fontWeight: FontWeight.w600,
        color: colors.onSurface,
      ),
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      color: colors.surface,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: BorderSide(color: colors.outlineVariant.withValues(alpha: .6)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(0, 46),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(0, 46),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    ),
    navigationBarTheme: const NavigationBarThemeData(height: 70),
  );
}

class AppShell extends StatefulWidget {
  const AppShell(this.app, {super.key});
  final AppController app;
  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int section = 0;
  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    if (!app.initialized) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    final pages = [
      ConnectionsPage(app: app, onConnected: () => setState(() => section = 1)),
      DataPage(app: app, onConnections: () => setState(() => section = 0)),
      SettingsPage(app),
    ];
    final wide = MediaQuery.sizeOf(context).width >= 700;
    return PopScope(
      canPop: section != 1 || app.base == null,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !app.writing) app.back();
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(['Connessioni', 'Dati', 'Impostazioni'][section]),
          actions: [
            if (section == 0)
              IconButton(
                onPressed: () => showAboutDialog(
                  context: context,
                  applicationName: 'NocoDB Manager',
                  applicationVersion: '0.1.0',
                  children: [
                    const Text(
                      'Client Android autonomo per NocoDB self-hosted. Nessun server Manager richiesto.',
                    ),
                  ],
                ),
                icon: const Icon(Icons.info_outline),
                tooltip: 'Informazioni',
              ),
          ],
        ),
        body: SafeArea(
          bottom: false,
          child: Row(
            children: [
              if (wide) ...[
                NavigationRail(
                  selectedIndex: section,
                  onDestinationSelected: app.writing
                      ? null
                      : (i) => setState(() => section = i),
                  labelType: NavigationRailLabelType.all,
                  destinations: const [
                    NavigationRailDestination(
                      icon: Icon(Icons.link),
                      label: Text('Connessioni'),
                    ),
                    NavigationRailDestination(
                      icon: Icon(Icons.table_chart_outlined),
                      label: Text('Dati'),
                    ),
                    NavigationRailDestination(
                      icon: Icon(Icons.settings_outlined),
                      label: Text('Impostazioni'),
                    ),
                  ],
                ),
                const VerticalDivider(width: 1),
              ],
              Expanded(
                child: Column(
                  children: [
                    HttpNotice(app.active),
                    Expanded(
                      child: app.prefs.profiles.isEmpty && app.error != null
                          ? Column(
                              children: [
                                Notice(app.error!, onRetry: app.initialize),
                                Expanded(child: pages[section]),
                              ],
                            )
                          : IndexedStack(index: section, children: pages),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        bottomNavigationBar: wide
            ? null
            : NavigationBar(
                selectedIndex: section,
                onDestinationSelected: app.writing
                    ? null
                    : (i) => setState(() => section = i),
                destinations: const [
                  NavigationDestination(
                    icon: Icon(Icons.link),
                    label: 'Connessioni',
                  ),
                  NavigationDestination(
                    icon: Icon(Icons.table_chart_outlined),
                    label: 'Dati',
                  ),
                  NavigationDestination(
                    icon: Icon(Icons.settings_outlined),
                    label: 'Impostazioni',
                  ),
                ],
              ),
      ),
    );
  }
}
