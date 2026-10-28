import 'dart:async';
import 'package:flutter_test/flutter_test.dart';
import 'package:nocodb_manager/core/models.dart';
import 'package:nocodb_manager/data/preferences.dart';
import 'package:nocodb_manager/state/app_controller.dart';
import '../support.dart';

void main() {
  late AppController app;
  late FakeNoco fake;
  setUp(() {
    fake = FakeNoco();
    app = AppController(PreferencesRepository(MemoryStore()), transport: fake);
  });
  tearDown(() => app.dispose());
  Future<void> open() async {
    await app.initialize();
    await app.connect(demoProfile);
    await app.openBase(app.bases.first);
    await app.openTable(app.tables.first);
  }

  test('avvio senza dati locali crea solo impostazioni vuote', () async {
    await app.initialize();
    expect(app.prefs.profiles, isEmpty);
    expect(app.active, isNull);
    expect(fake.calls, isEmpty);
  });
  test(
    'discovery e lettura asincrona senza database locale dei record',
    () async {
      await open();
      expect(app.table!.id, 't1');
      expect(app.recordPage!.rows.length, 2);
      expect(app.loading, isFalse);
    },
  );
  test('cache di pagina evita richieste ripetute', () async {
    await open();
    final before = fake.calls.where((c) => c.contains('/records?')).length;
    await app.loadRecords();
    expect(fake.calls.where((c) => c.contains('/records?')).length, before);
    await app.loadRecords(refresh: true);
    expect(
      fake.calls.where((c) => c.contains('/records?')).length,
      greaterThan(before),
    );
  });
  test(
    'risposta lenta della tabella precedente non sostituisce la nuova',
    () async {
      await app.initialize();
      await app.connect(demoProfile);
      await app.openBase(app.bases.first);
      final response = Completer<Object?>();
      fake.pending['/api/v3/meta/bases/b1/tables/t1'] = () => response.future;
      final old = app.openTable(app.tables.first);
      await Future<void>.delayed(Duration.zero);
      await app.openTable(app.tables.last);
      response.complete({'id': 't1', 'title': 'Vecchia', 'fields': []});
      await old;
      expect(app.table!.id, 't2');
      expect(app.table!.title, 'Archivio');
    },
  );
  test(
    'disconnessione impedisce alla richiesta precedente di riaprire dati',
    () async {
      await open();
      final response = Completer<Object?>();
      fake.pending['/api/v3/meta/bases/b1/tables/t1'] = () => response.future;
      final old = app.refresh();
      await Future<void>.delayed(Duration.zero);
      app.disconnect();
      response.complete({'id': 't1', 'title': 'Vecchia', 'fields': []});
      await old;
      expect(app.active, isNull);
      expect(app.table, isNull);
      expect(app.loading, isFalse);
    },
  );
  test('errore di scrittura non elimina i dati visualizzati', () async {
    await open();
    fake.failWrite = true;
    await expectLater(
      app.write('PATCH', [
        const DataRow(1, {'Numero': 2}),
      ]),
      throwsA(isA<AppFailure>()),
    );
    expect(app.recordPage!.rows.first.fields['Numero'], 12);
    expect(app.writeBlocked, isNotNull);
    expect(app.writing, isFalse);
  });
  test(
    'salvataggi concorrenti delle preferenze non perdono modifiche',
    () async {
      await app.initialize();
      await Future.wait([
        app.settings(theme: 'dark'),
        app.settings(pageSize: 50),
      ]);
      expect(app.prefs.theme, 'dark');
      expect(app.prefs.pageSize, 50);
    },
  );
  test(
    'scopre tutte le basi anche quando il server riduce il limite richiesto',
    () async {
      fake.pending['/api/v3/meta/workspaces/w1/bases?limit=1000&offset=0'] =
          () async => {
            'list': [
              {'id': 'b1', 'title': 'Prima'},
              {'id': 'b2', 'title': 'Seconda'},
            ],
            'pageInfo': {'pageSize': 2, 'isLastPage': false},
          };
      fake.pending['/api/v3/meta/workspaces/w1/bases?limit=1000&offset=2'] =
          () async => {
            'list': [
              {'id': 'b3', 'title': 'Terza'},
            ],
            'pageInfo': {'pageSize': 2, 'isLastPage': true},
          };
      await app.connect(demoProfile);
      expect(app.bases.map((b) => b.id), ['b1', 'b2', 'b3']);
    },
  );
  test('scrittura aggiorna e invalida la cache', () async {
    await open();
    await app.write('PATCH', [
      const DataRow(1, {'Numero': 40}),
    ], original: app.recordPage!.rows.first.fields);
    expect(app.recordPage!.rows.first.fields['Numero'], 40);
  });
}
