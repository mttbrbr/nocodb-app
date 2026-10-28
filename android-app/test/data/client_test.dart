import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:nocodb_manager/core/models.dart';
import 'package:nocodb_manager/data/nocodb_client.dart';
import 'package:nocodb_manager/data/transport.dart';

void main() {
  late HttpServer server;
  late String url;
  final calls = <String>[];
  final writes = <Object?>[];
  var v2Only = false, status = 0, delay = 0;
  var rows = <Json>[];
  var id = 4;
  setUp(() async {
    calls.clear();
    writes.clear();
    v2Only = false;
    status = 0;
    delay = 0;
    id = 4;
    rows = [
      for (var n = 1; n <= 3; n++)
        {
          'id': n,
          'fields': {'Titolo': 'Riga $n', 'Numero': n},
        },
    ];
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    url = 'http://127.0.0.1:${server.port}';
    server.listen((req) async {
      calls.add('${req.method} ${req.uri}');
      final text = await utf8.decoder.bind(req).join();
      final body = text.isEmpty ? null : jsonDecode(text);
      if (delay > 0) await Future<void>.delayed(Duration(milliseconds: delay));
      void send(int code, Object? value) {
        req.response.statusCode = code;
        req.response.headers.contentType = ContentType.json;
        req.response.write(jsonEncode(value));
        unawaited(req.response.close());
      }

      if (status != 0) {
        send(status, {});
        return;
      }
      if (req.headers.value('xc-token') != 'test-only-token') {
        send(401, {});
        return;
      }
      final path = req.uri.path, v3 = path.startsWith('/api/v3');
      if (v2Only && v3) {
        send(404, {});
        return;
      }
      if (path == '/redirect') {
        req.response.statusCode = 302;
        req.response.headers.set('location', 'http://evil.invalid/steal');
        await req.response.close();
        return;
      }
      if (path.endsWith('/workspaces')) {
        send(200, {
          'list': [
            {'id': 'w1', 'title': 'Workspace'},
          ],
        });
        return;
      }
      if (path.contains('/bases') &&
          (path.endsWith('/bases') || path.endsWith('/bases/'))) {
        send(200, {
          'list': [
            {'id': 'b1', 'title': 'Base'},
          ],
        });
        return;
      }
      if (path.endsWith('/tables')) {
        send(200, {
          'list': [
            {'id': 't1', 'title': 'Tabella'},
          ],
        });
        return;
      }
      if (path.contains('/meta/') && path.endsWith('/t1')) {
        final fields = [
          {'id': 'cid', 'title': 'Id', 'type': 'ID', 'uidt': 'ID', 'pk': true},
          {
            'id': 'ctitle',
            'title': 'Titolo',
            'type': 'SingleLineText',
            'uidt': 'SingleLineText',
          },
          {
            'id': 'cnumber',
            'title': 'Numero',
            'type': 'Number',
            'uidt': 'Number',
          },
        ];
        send(200, {
          'id': 't1',
          'title': 'Tabella',
          if (v3) 'fields': fields else 'columns': fields,
        });
        return;
      }
      if (path.endsWith('/views')) {
        send(403, {});
        return;
      }
      if (path.contains('/records')) {
        if (req.method == 'GET') {
          final last = path.split('/').last;
          if (last != 'records') {
            final r = rows.where((r) => '${r['id']}' == last).firstOrNull;
            if (r == null) {
              send(404, {});
              return;
            }
            send(200, v3 ? r : {'Id': r['id'], ...asJson(r['fields'])});
            return;
          }
          final page = int.parse(req.uri.queryParameters['page'] ?? '1'),
              size = 2,
              offset = v3
                  ? (page - 1) * size
                  : int.parse(req.uri.queryParameters['offset'] ?? '0');
          final result = rows.skip(offset).take(size).toList();
          send(
            200,
            v3
                ? {
                    'records': result,
                    'next': offset + size < rows.length
                        ? 'http://evil.example/ignored?page=${page + 1}&pageSize=$size'
                        : null,
                  }
                : {
                    'list': result
                        .map((r) => {'Id': r['id'], ...asJson(r['fields'])})
                        .toList(),
                    'pageInfo': {
                      'totalRows': rows.length,
                      'pageSize': size,
                      'isLastPage': offset + size >= rows.length,
                    },
                  },
          );
          return;
        }
        writes.add(body);
        final result = <Json>[];
        for (final input in body as List) {
          final b = asJson(input);
          if (req.method == 'POST') {
            final r = {'id': id++, 'fields': v3 ? b['fields'] : b};
            rows.add(r);
            result.add(r);
          } else {
            final rid = v3 ? b['id'] : b['Id'],
                index = rows.indexWhere((r) => r['id'] == rid);
            if (index < 0) {
              send(404, {});
              return;
            }
            if (req.method == 'DELETE') {
              rows.removeAt(index);
            } else {
              final fields = v3 ? asJson(b['fields']) : ({...b}..remove('Id'));
              rows[index] = {
                'id': rid,
                'fields': {...asJson(rows[index]['fields']), ...fields},
              };
              result.add(rows[index]);
            }
          }
        }
        send(
          200,
          v3
              ? {'records': result}
              : result.map((r) => {'Id': r['id']}).toList(),
        );
        return;
      }
      send(404, {});
    });
  });
  tearDown(() async {
    await server.close(force: true);
  });
  Profile profile({
    ApiVersion version = ApiVersion.auto,
    bool allowHttp = true,
    bool readOnly = false,
    int retries = 0,
    int timeout = 2,
  }) => Profile(
    id: 'p',
    name: 'Test',
    url: url,
    token: 'test-only-token',
    version: version,
    allowHttp: allowHttp,
    readOnly: readOnly,
    retries: retries,
    timeoutSeconds: timeout,
  );
  test('HTTP senza consenso non apre socket', () async {
    await expectLater(
      NocoClient(profile(allowHttp: false)).test(),
      throwsA(isA<AppFailure>()),
    );
    expect(calls, isEmpty);
  });
  test('HTTP autorizzato, rilevamento e discovery v3', () async {
    final c = NocoClient(profile());
    expect(await c.test(), ApiVersion.v3);
    expect((await c.bases()).single.id, 'b1');
    expect((await c.tables('b1')).single.id, 't1');
    expect((await c.table('b1', 't1')).fields.length, 3);
  });
  test('fallback v2 esclusivamente su endpoint non supportato', () async {
    v2Only = true;
    final c = NocoClient(profile());
    expect(await c.test(), ApiVersion.v2);
    expect(calls.any((p) => p.contains('/api/v2/')), isTrue);
  });
  for (final code in [401, 403]) {
    test('nessun fallback v2 su $code', () async {
      status = code;
      await expectLater(
        NocoClient(profile()).test(),
        throwsA(isA<AppFailure>().having((e) => e.status, 'status', code)),
      );
      expect(calls.every((p) => p.contains('/api/v3/')), isTrue);
    });
  }
  for (final version in [ApiVersion.v2, ApiVersion.v3]) {
    test('CRUD e paginazione ${version.name}', () async {
      final c = NocoClient(profile(version: version)),
          meta = await c.table('b1', 't1');
      final first = await c.records('b1', meta, pageSize: 100);
      expect(first.rows.length, 2);
      expect(first.hasNext, isTrue);
      final second = await c.records(
        'b1',
        meta,
        page: 2,
        pageSize: first.pageSize,
        offset: first.nextOffset,
      );
      expect(second.rows.single.id, 3);
      expect(second.hasNext, isFalse);
      expect((await c.allRecords('b1', meta).toList()).length, 3);
      expect(calls.every((c) => !c.contains('evil.example')), isTrue);
      final raw = await c.write('b1', meta, 'POST', [
        const DataRow('', {'Titolo': 'Nuova', 'Numero': 7}),
      ]);
      final rid = version == ApiVersion.v3
          ? asJson(asList(raw).single)['id']
          : asJson((raw as List).single)['Id'];
      await c.write(
        'b1',
        meta,
        'PATCH',
        [
          DataRow(rid, {'Numero': 8}),
        ],
        original: {'Numero': 7},
      );
      expect((await c.record('b1', meta, rid)).fields['Numero'], 8);
      await expectLater(
        c.write(
          'b1',
          meta,
          'PATCH',
          [
            DataRow(rid, {'Numero': 9}),
          ],
          original: {'Numero': 7},
        ),
        throwsA(isA<AppFailure>().having((e) => e.status, 'status', 409)),
      );
      await c.write('b1', meta, 'DELETE', [DataRow(rid, {})]);
      await expectLater(
        c.record('b1', meta, rid),
        throwsA(isA<AppFailure>().having((e) => e.status, 'status', 404)),
      );
    });
  }
  test('sola lettura realmente applicata prima della scrittura', () async {
    final c = NocoClient(profile(readOnly: true)),
        meta = await c.table('b1', 't1');
    await expectLater(
      c.write('b1', meta, 'POST', [
        const DataRow('', {'Titolo': 'NO'}),
      ]),
      throwsA(isA<AppFailure>()),
    );
    expect(writes, isEmpty);
  });
  test('rifiuta sistema e tipi errati', () async {
    final c = NocoClient(profile()), meta = await c.table('b1', 't1');
    for (final fields in [
      {'Id': 99},
      {'Numero': 'bad'},
    ]) {
      await expectLater(
        c.write('b1', meta, 'PATCH', [DataRow(1, fields)]),
        throwsA(isA<AppFailure>()),
      );
    }
    expect(writes, isEmpty);
  });
  test('ritenta solo letture', () async {
    final p = profile(version: ApiVersion.v3, retries: 1);
    status = 503;
    await expectLater(
      const HttpTransport().call(p, '/api/v3/meta/workspaces'),
      throwsA(isA<AppFailure>()),
    );
    expect(calls.length, 2);
    calls.clear();
    await expectLater(
      const HttpTransport().call(
        p,
        '/api/v3/data/b1/t1/records',
        method: 'POST',
        body: [],
      ),
      throwsA(isA<AppFailure>()),
    );
    expect(calls.length, 1);
  });
  test('timeout comprensibile e senza retry di scrittura', () async {
    delay = 1200;
    final p = profile(version: ApiVersion.v3, timeout: 1);
    await expectLater(
      const HttpTransport().call(p, '/write', method: 'POST', body: {}),
      throwsA(
        isA<AppFailure>().having(
          (e) => e.uncertainWrite,
          'uncertainWrite',
          true,
        ),
      ),
    );
    expect(calls.length, 1);
  });
  test('cancella le richieste obsolete', () async {
    delay = 500;
    final scope = RequestScope(),
        future = const HttpTransport().call(profile(), '/slow', scope: scope);
    await Future<void>.delayed(const Duration(milliseconds: 30));
    scope.cancel();
    await expectLater(future, throwsA(isA<Cancelled>()));
  });
  test('redirect bloccato senza inoltrare il token', () async {
    await expectLater(
      const HttpTransport().call(profile(), '/redirect'),
      throwsA(isA<AppFailure>().having((e) => e.status, 'status', 403)),
    );
    expect(calls.length, 1);
  });
  test(
    'punti nella query non sono trattati come traversal del percorso',
    () async {
      final c = NocoClient(profile()), meta = await c.table('b1', 't1');
      await c.records('b1', meta, where: '(Titolo,eq,"v1..v2")');
      expect(
        Uri.parse(calls.last.substring(4)).queryParameters['where'],
        '(Titolo,eq,"v1..v2")',
      );
    },
  );
  test('viste native non supportate restituite come capability', () async {
    final result = await NocoClient(profile()).views('b1', 't1');
    expect(result.available, isFalse);
    expect(result.reason, contains('Permessi'));
  });
}
