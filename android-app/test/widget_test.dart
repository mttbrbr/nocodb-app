import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nocodb_manager/app.dart';
import 'package:nocodb_manager/core/models.dart';
import 'package:nocodb_manager/data/preferences.dart';
import 'package:nocodb_manager/state/app_controller.dart';
import 'support.dart';

void main() {
  testWidgets(
    'minimal start without a Manager server and settings navigation',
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
      expect(find.text('Connect NocoDB'), findsOneWidget);
      expect(find.text('Add connection'), findsOneWidget);
      await tester.tap(find.text('Settings'));
      await tester.pumpAndSettle();
      expect(find.text('Databases on your server'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets('HTTP consent is required in the form', (tester) async {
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
    await tester.tap(find.text('Add connection'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).at(0), 'Casa');
    await tester.enterText(
      find.byType(TextField).at(1),
      'http://192.168.1.100:8080',
    );
    await tester.enterText(find.byType(TextField).at(2), 'test-only-token');
    await tester.ensureVisible(find.text('Save connection'));
    await tester.tap(find.text('Save connection'));
    await tester.pumpAndSettle();
    expect(find.textContaining('This connection uses HTTP'), findsOneWidget);
    expect(app.prefs.profiles, isEmpty);
    expect(tester.takeException(), isNull);
  });
  testWidgets('connection, bases, table and saving a record', (tester) async {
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
    await tester.tap(find.text('Connect'));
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
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(find.text('Alfa aggiornata'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets('compact HTTP warning also persists in settings', (tester) async {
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
    expect(find.textContaining('Unencrypted HTTP'), findsOneWidget);
    await tester.tap(find.text('Settings'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Unencrypted HTTP'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
