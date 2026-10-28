import 'package:flutter_test/flutter_test.dart';
import 'package:nocodb_manager/core/models.dart';
import 'package:nocodb_manager/data/preferences.dart';

Profile profile({
  String url = 'https://noco.example',
  bool allowHttp = false,
  bool readOnly = false,
}) => Profile(
  id: 'p1',
  name: 'Istanza',
  url: url,
  token: 'secret-for-test-only',
  allowHttp: allowHttp,
  readOnly: readOnly,
);

class MemoryStore implements SecureStore {
  String? value;
  bool fail = false;
  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String next) async {
    if (fail) throw StateError('storage failed');
    value = next;
  }
}

void main() {
  group('Consenso e URL', () {
    test(
      'HTTPS accettato senza consenso',
      () => expect(profile().validate, returnsNormally),
    );
    for (final url in [
      'http://localhost:8080',
      'http://192.168.1.100:8080',
      'http://nocodb:8080',
      'http://server-lan:8080',
    ]) {
      test(
        'HTTP bloccato senza consenso: $url',
        () => expect(
          () => profile(url: url).validate(),
          throwsA(
            isA<AppFailure>().having(
              (e) => e.message,
              'message',
              httpConsentError,
            ),
          ),
        ),
      );
      test('HTTP autorizzato realmente conservato: $url', () {
        final p = profile(url: url, allowHttp: true);
        p.validate();
        expect(p.uri.scheme, 'http');
      });
    }
    for (final url in [
      'ftp://server',
      'https://user:password@host',
      'https://host?token=x',
      'https://host#token',
      'example.com',
    ]) {
      test(
        'URL non valido: $url',
        () => expect(
          () => profile(url: url).validate(),
          throwsA(isA<AppFailure>()),
        ),
      );
    }
    test('token escluso dalla serializzazione pubblica e dai log', () {
      final p = profile();
      expect(p.toPublicJson(), isNot(contains('token')));
      expect(p.toString(), isNot(contains(p.token)));
    });
  });
  group('Memoria locale', () {
    test(
      'salva profili tramite store cifrato e ripristina preferenze',
      () async {
        final store = MemoryStore(), repo = PreferencesRepository(store);
        await repo.save(
          Preferences(profiles: [profile()], theme: 'dark', pageSize: 50),
        );
        final loaded = await repo.load();
        expect(loaded.profiles.single.token, profile().token);
        expect(loaded.pageSize, 50);
        expect(loaded.theme, 'dark');
      },
    );
    test(
      'errore storage non viene sostituito con persistenza in chiaro',
      () async {
        final store = MemoryStore()..fail = true;
        await expectLater(
          PreferencesRepository(store).save(Preferences(profiles: [profile()])),
          throwsA(isA<AppFailure>()),
        );
        expect(store.value, isNull);
      },
    );
    test('dati locali corrotti non cancellati', () async {
      final store = MemoryStore()..value = 'invalid json';
      await expectLater(
        PreferencesRepository(store).load(),
        throwsA(isA<AppFailure>()),
      );
      expect(store.value, 'invalid json');
    });
    test('scritture serializzate senza perdere l’ultimo valore', () async {
      final store = MemoryStore(), repo = PreferencesRepository(store);
      await Future.wait([
        repo.save(const Preferences(pageSize: 10)),
        repo.save(const Preferences(pageSize: 100)),
      ]);
      expect((await repo.load()).pageSize, 100);
    });
  });
  group('Campi e query', () {
    test('campi calcolati e flag readonly rispettati', () {
      for (final type in [
        'ID',
        'Formula',
        'Lookup',
        'Rollup',
        'CreatedTime',
        'LastModifiedBy',
      ]) {
        expect(
          Field.fromJson({'id': 'c', 'title': 'Campo', 'type': type}).readOnly,
          isTrue,
        );
      }
      expect(
        Field.fromJson({
          'id': 'c',
          'title': 'Campo',
          'uidt': 'SingleLineText',
          'readonly': true,
        }).editable,
        isFalse,
      );
    });
    test('numero e JSON validati', () {
      const n = Field('n', 'Importo', type: 'Decimal'),
          j = Field('j', 'Dati', type: 'JSON');
      expect(n.parse('12,50'), 12.5);
      expect(() => n.parse('no'), throwsA(isA<AppFailure>()));
      expect(j.parse('{"a":1}'), {'a': 1});
      expect(() => j.parse('{bad}'), throwsA(isA<AppFailure>()));
    });
    test('data non esistente rifiutata', () {
      const date = Field('d', 'Data', type: 'Date');
      expect(() => date.parse('2026-02-31'), throwsA(isA<AppFailure>()));
      expect(date.parse('2026-02-28'), '2026-02-28');
    });
    test(
      'filtri AND e v3 quotati',
      () => expect(
        buildWhere([
          const FilterRule('c1', 'eq', 'a,b'),
          const FilterRule('c2', 'gt', '2'),
        ], ApiVersion.v3),
        '(c1,eq,"a,b")~and(c2,gt,"2")',
      ),
    );
    test(
      'filtri v2 speciali rifiutati',
      () => expect(
        () => buildWhere([
          const FilterRule('Titolo', 'eq', 'a,b'),
        ], ApiVersion.v2),
        throwsA(isA<AppFailure>()),
      ),
    );
  });
}
