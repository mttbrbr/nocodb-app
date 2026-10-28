import 'package:nocodb_manager/core/models.dart';
import 'package:nocodb_manager/data/preferences.dart';
import 'package:nocodb_manager/data/transport.dart';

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

const demoProfile = Profile(
  id: 'native-test',
  name: 'Server test',
  url: 'https://test.invalid',
  token: 'synthetic-token-only',
  version: ApiVersion.v3,
);

class FakeNoco implements Transport {
  final calls = <String>[];
  bool failWrite = false;
  int id = 3;
  final rows = <Json>[
    {
      'id': 1,
      'fields': {'Id': 1, 'Titolo': 'Alfa', 'Numero': 12},
    },
    {
      'id': 2,
      'fields': {'Id': 2, 'Titolo': 'Beta', 'Numero': 20},
    },
  ];
  final pending = <String, Future<Object?> Function()>{};
  @override
  Future<Object?> call(
    Profile p,
    String path, {
    String method = 'GET',
    Object? body,
    RequestScope? scope,
  }) async {
    calls.add('$method $path');
    if (pending[path] != null) return pending[path]!();
    final uri = Uri.parse(path), route = uri.path;
    if (route.endsWith('/workspaces')) {
      return {
        'list': [
          {'id': 'w1', 'title': 'Workspace'},
        ],
      };
    }
    if (route.endsWith('/bases')) {
      return {
        'list': [
          {'id': 'b1', 'title': 'Operazioni'},
        ],
      };
    }
    if (route.endsWith('/tables')) {
      return {
        'list': [
          {'id': 't1', 'title': 'Progetti'},
          {'id': 't2', 'title': 'Archivio'},
        ],
      };
    }
    if (route.contains('/meta/') &&
        (route.endsWith('/t1') || route.endsWith('/t2'))) {
      return {
        'id': route.split('/').last,
        'title': route.endsWith('/t1') ? 'Progetti' : 'Archivio',
        'fields': [
          {'id': 'cid', 'title': 'Id', 'type': 'ID'},
          {'id': 'ctitle', 'title': 'Titolo', 'type': 'SingleLineText'},
          {'id': 'cnumber', 'title': 'Numero', 'type': 'Number'},
        ],
      };
    }
    if (route.endsWith('/views')) return {'list': []};
    if (route.contains('/records')) {
      if (method == 'GET') {
        if (!route.endsWith('/records')) {
          return rows.firstWhere((r) => '${r['id']}' == route.split('/').last);
        }
        return {'records': List<Json>.from(rows), 'next': null};
      }
      if (failWrite) {
        throw const AppFailure('Scrittura rifiutata dal mock.', status: 403);
      }
      for (final value in body as List) {
        final r = asJson(value);
        if (method == 'POST') {
          rows.add({'id': id++, 'fields': r['fields']});
        } else if (method == 'DELETE') {
          rows.removeWhere((v) => v['id'] == r['id']);
        } else {
          final index = rows.indexWhere((v) => v['id'] == r['id']);
          rows[index] = {
            'id': r['id'],
            'fields': {
              ...asJson(rows[index]['fields']),
              ...asJson(r['fields']),
            },
          };
        }
      }
      return {'records': rows};
    }
    throw AppFailure('Mock non implementato: $path');
  }
}
