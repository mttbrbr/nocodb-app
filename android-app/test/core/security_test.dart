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
  group('Consent and URL', () {
    test(
      'HTTPS accepted without consent',
      () => expect(profile().validate, returnsNormally),
    );
    for (final url in [
      'http://localhost:8080',
      'http://192.168.1.100:8080',
      'http://nocodb:8080',
      'http://server-lan:8080',
    ]) {
      test(
        'HTTP blocked without consent: $url',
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
      test('allowed HTTP is actually stored: $url', () {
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
        'invalid URL: $url',
        () => expect(
          () => profile(url: url).validate(),
          throwsA(isA<AppFailure>()),
        ),
      );
    }
    test('token excluded from public serialization and logs', () {
      final p = profile();
      expect(p.toPublicJson(), isNot(contains('token')));
      expect(p.toString(), isNot(contains(p.token)));
    });
  });
  group('Local storage', () {
    test(
      'saves profiles in the encrypted store and restores preferences',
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
      'storage error does not fall back to plain-text persistence',
      () async {
        final store = MemoryStore()..fail = true;
        await expectLater(
          PreferencesRepository(store).save(Preferences(profiles: [profile()])),
          throwsA(isA<AppFailure>()),
        );
        expect(store.value, isNull);
      },
    );
    test('corrupted local data is not deleted', () async {
      final store = MemoryStore()..value = 'invalid json';
      await expectLater(
        PreferencesRepository(store).load(),
        throwsA(isA<AppFailure>()),
      );
      expect(store.value, 'invalid json');
    });
    test('serialized writes do not lose the last value', () async {
      final store = MemoryStore(), repo = PreferencesRepository(store);
      await Future.wait([
        repo.save(const Preferences(pageSize: 10)),
        repo.save(const Preferences(pageSize: 100)),
      ]);
      expect((await repo.load()).pageSize, 100);
    });
  });
  group('Fields and queries', () {
    test('computed fields and readonly flag are respected', () {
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
    test('number and JSON are validated', () {
      const n = Field('n', 'Importo', type: 'Decimal'),
          j = Field('j', 'Data', type: 'JSON');
      expect(n.parse('12,50'), 12.5);
      expect(() => n.parse('no'), throwsA(isA<AppFailure>()));
      expect(j.parse('{"a":1}'), {'a': 1});
      expect(() => j.parse('{bad}'), throwsA(isA<AppFailure>()));
    });
    test('nonexistent date is rejected', () {
      const date = Field('d', 'Data', type: 'Date');
      expect(() => date.parse('2026-02-31'), throwsA(isA<AppFailure>()));
      expect(date.parse('2026-02-28'), '2026-02-28');
    });
    test(
      'AND filters and quoted v3 filters',
      () => expect(
        buildWhere([
          const FilterRule('c1', 'eq', 'a,b'),
          const FilterRule('c2', 'gt', '2'),
        ], ApiVersion.v3),
        '(c1,eq,"a,b")~and(c2,gt,"2")',
      ),
    );
    test(
      'special characters in v2 filters are rejected',
      () => expect(
        () => buildWhere([
          const FilterRule('Titolo', 'eq', 'a,b'),
        ], ApiVersion.v2),
        throwsA(isA<AppFailure>()),
      ),
    );
  });
}
