import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nocodb_manager/app.dart';
import 'package:nocodb_manager/core/models.dart';
import 'package:nocodb_manager/data/preferences.dart';
import 'package:nocodb_manager/state/app_controller.dart';
import 'support.dart';

void main() {
  testWidgets(
    'avvio minimale senza server Manager e navigazione impostazioni',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final app = AppController(
        PreferencesRepository(MemoryStore()),
        transport: FakeNoco(),
      );
      addTearDown(app.dispose);
      await tester.pumpWidget(NocoManagerApp(controller: app));
      await tester.pumpAndSettle();
      expect(find.text('Collega NocoDB'), findsOneWidget);
      expect(find.text('Aggiungi connessione'), findsOneWidget);
      await tester.tap(find.text('Impostazioni'));
      await tester.pumpAndSettle();
      expect(find.text('Database sul tuo server'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets('consenso HTTP obbligatorio nel form', (tester) async {
    tester.view.physicalSize = const Size(390, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final app = AppController(
      PreferencesRepository(MemoryStore()),
      transport: FakeNoco(),
    );
    addTearDown(app.dispose);
    await tester.pumpWidget(NocoManagerApp(controller: app));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Aggiungi connessione'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).at(0), 'Casa');
    await tester.enterText(
      find.byType(TextField).at(1),
      'http://192.168.1.100:8080',
    );
    await tester.enterText(find.byType(TextField).at(2), 'test-only-token');
    await tester.ensureVisible(find.text('Salva connessione'));
    await tester.tap(find.text('Salva connessione'));
    await tester.pumpAndSettle();
    expect(
      find.textContaining('Questa connessione utilizza HTTP'),
      findsOneWidget,
    );
    expect(app.prefs.profiles, isEmpty);
    expect(tester.takeException(), isNull);
  });
  testWidgets('connessione, basi, tabella e salvataggio record', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final app = AppController(
      PreferencesRepository(MemoryStore()),
      transport: FakeNoco(),
    );
    addTearDown(app.dispose);
    await app.initialize();
    await app.saveProfile(demoProfile);
    await tester.pumpWidget(NocoManagerApp(controller: app, initialize: false));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Connetti'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, 'Opera');
    await tester.tap(find.text('Operazioni'));
    await tester.pumpAndSettle();
    expect(
      tester
          .widget<EditableText>(
            find.descendant(
              of: find.byType(TextField).first,
              matching: find.byType(EditableText),
            ),
          )
          .controller
          .text,
      isEmpty,
    );
    await tester.tap(find.text('Progetti'));
    await tester.pumpAndSettle();
    expect(find.text('Alfa'), findsOneWidget);
    await tester.tap(find.text('Alfa'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('field-ctitle')),
      'Alfa aggiornata',
    );
    await tester.tap(find.text('Salva'));
    await tester.pumpAndSettle();
    expect(find.text('Alfa aggiornata'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets('avviso HTTP compatto persistente anche nelle impostazioni', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final app = AppController(
      PreferencesRepository(MemoryStore()),
      transport: FakeNoco(),
    );
    addTearDown(app.dispose);
    final p = Profile.fromSecureJson({
      ...demoProfile.toSecureJson(),
      'url': 'http://192.168.1.100:8080',
      'allowHttp': true,
    });
    await app.initialize();
    await app.saveProfile(p);
    await app.connect(p);
    await tester.pumpWidget(NocoManagerApp(controller: app, initialize: false));
    await tester.pumpAndSettle();
    expect(find.textContaining('HTTP non cifrata'), findsOneWidget);
    await tester.tap(find.text('Impostazioni'));
    await tester.pumpAndSettle();
    expect(find.textContaining('HTTP non cifrata'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
