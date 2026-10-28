import 'dart:convert';
import '../core/models.dart';
import 'transport.dart';

class NativeViews {
  const NativeViews(this.items, {this.reason});
  final List<Entity> items;
  final String? reason;
  bool get available => reason == null;
}

class NocoClient {
  NocoClient(this.profile, {Transport? transport})
    : transport = transport ?? const HttpTransport();
  final Profile profile;
  final Transport transport;
  ApiVersion? _version;
  ApiVersion get version => _version ?? profile.version;
  Future<Object?> _call(
    String path, {
    String method = 'GET',
    Object? body,
    RequestScope? scope,
  }) => transport.call(profile, path, method: method, body: body, scope: scope);
  String _id(String id) => Uri.encodeComponent(id);
  Future<ApiVersion> detect({RequestScope? scope}) async {
    profile.validate();
    if (_version != null) return _version!;
    if (profile.version != ApiVersion.auto) {
      _version = profile.version;
      return _version!;
    }
    try {
      await _call(
        profile.baseId.isNotEmpty
            ? '/api/v3/meta/bases/${_id(profile.baseId)}/tables'
            : '/api/v3/meta/workspaces',
        scope: scope,
      );
      _version = ApiVersion.v3;
    } on AppFailure catch (e) {
      if (![404, 405, 501].contains(e.status)) rethrow;
      await _call(
        profile.baseId.isNotEmpty
            ? '/api/v2/meta/bases/${_id(profile.baseId)}/tables'
            : '/api/v2/meta/bases/',
        scope: scope,
      );
      _version = ApiVersion.v2;
    }
    return _version!;
  }

  Future<ApiVersion> test({RequestScope? scope}) async {
    final v = await detect(scope: scope);
    if (profile.version != ApiVersion.auto) {
      await _call(
        profile.baseId.isNotEmpty
            ? _tablesPath(profile.baseId)
            : v == ApiVersion.v3
            ? '/api/v3/meta/workspaces'
            : '/api/v2/meta/bases/',
        scope: scope,
      );
    }
    return v;
  }

  Future<List<Entity>> bases({RequestScope? scope}) async {
    final v = await detect(scope: scope);
    if (profile.baseId.isNotEmpty) {
      await tables(profile.baseId, scope: scope);
      return [Entity(profile.baseId, profile.baseId)];
    }
    if (v == ApiVersion.v2) return _metaPages('/api/v2/meta/bases/', scope);
    final workspaces = asList(
      await _call('/api/v3/meta/workspaces', scope: scope),
    ).map(Entity.fromJson);
    final result = <String, Entity>{};
    for (final w in workspaces) {
      for (final b in await _metaPages(
        '/api/v3/meta/workspaces/${_id(w.id)}/bases',
        scope,
      )) {
        result[b.id] = b;
      }
    }
    return result.values.toList();
  }

  Future<List<Entity>> _metaPages(String path, RequestScope? scope) async {
    final items = <Entity>[];
    var offset = 0;
    for (;;) {
      scope?.check();
      final j = asJson(
        await _call('$path?limit=1000&offset=$offset', scope: scope),
      );
      final list = asList(j).map(Entity.fromJson).toList();
      items.addAll(list);
      final info = j['pageInfo'];
      if (info is! Map || list.isEmpty || info['isLastPage'] == true) break;
      offset += (info['pageSize'] as num?)?.toInt() ?? list.length;
      final total = info['totalRows'];
      if (total is num && offset >= total) break;
      final effectiveSize = (info['pageSize'] as num?)?.toInt() ?? 1000;
      if (total == null &&
          info['isLastPage'] != false &&
          list.length < effectiveSize) {
        break;
      }
    }
    return items;
  }

  String _tablesPath(String base) => version == ApiVersion.v3
      ? '/api/v3/meta/bases/${_id(base)}/tables'
      : '/api/v2/meta/bases/${_id(base)}/tables';
  String _tablePath(String base, String table) => version == ApiVersion.v3
      ? '${_tablesPath(base)}/${_id(table)}'
      : '/api/v2/meta/tables/${_id(table)}';
  Future<List<Entity>> tables(String base, {RequestScope? scope}) async {
    await detect(scope: scope);
    return asList(
      await _call(_tablesPath(base), scope: scope),
    ).map(Entity.fromJson).toList();
  }

  Future<TableMeta> table(
    String base,
    String table, {
    RequestScope? scope,
  }) async {
    await detect(scope: scope);
    return TableMeta.fromJson(
      await _call(_tablePath(base, table), scope: scope),
    );
  }

  Future<NativeViews> views(
    String base,
    String table, {
    RequestScope? scope,
  }) async {
    await detect(scope: scope);
    try {
      return NativeViews(
        asList(
          await _call('${_tablePath(base, table)}/views', scope: scope),
        ).map(Entity.fromJson).toList(),
      );
    } on AppFailure catch (e) {
      if ([403, 404, 405, 501].contains(e.status)) {
        return NativeViews([], reason: e.message);
      }
      rethrow;
    }
  }

  String recordsPath(String base, String table) => version == ApiVersion.v3
      ? '/api/v3/data/${_id(base)}/${_id(table)}/records'
      : '/api/v2/tables/${_id(table)}/records';
  Future<RecordPage> records(
    String base,
    TableMeta table, {
    int page = 1,
    int pageSize = 25,
    int? offset,
    String where = '',
    List<SortRule> sort = const [],
    String? view,
    RequestScope? scope,
  }) async {
    await detect(scope: scope);
    if (page < 1 || pageSize < 1 || pageSize > 200) {
      throw const AppFailure('Parametri di paginazione non validi.');
    }
    final params = <String, String>{
      if (version == ApiVersion.v3) ...{
        'page': '$page',
        'pageSize': '$pageSize',
      } else ...{
        'offset': '${offset ?? (page - 1) * pageSize}',
        'limit': '$pageSize',
      },
      if (where.isNotEmpty) 'where': where,
      if (sort.isNotEmpty)
        'sort': version == ApiVersion.v3
            ? jsonEncode(sort.map((s) => s.toJson()).toList())
            : sort.map((s) => '${s.descending ? '-' : ''}${s.field}').join(','),
      if (view != null && view.isNotEmpty) 'viewId': view,
    };
    final j = asJson(
      await _call(
        '${recordsPath(base, table.id)}?${Uri(queryParameters: params).query}',
        scope: scope,
      ),
    );
    final rows = asList(j)
        .map(
          (v) => DataRow.fromJson(
            v,
            version,
            primary: table.keys.firstOrNull?.title ?? 'Id',
          ),
        )
        .toList();
    if (version == ApiVersion.v3) {
      final next = j['next'] is String
          ? Uri.tryParse(j['next'] as String)
          : null;
      return RecordPage(
        rows,
        hasNext: next != null,
        page: page,
        pageSize:
            int.tryParse(next?.queryParameters['pageSize'] ?? '') ?? pageSize,
        nextPage: next == null
            ? null
            : int.tryParse(next.queryParameters['page'] ?? '') ?? page + 1,
      );
    }
    final info = asJson(j['pageInfo'] ?? <String, dynamic>{});
    final size = (info['pageSize'] as num?)?.toInt() ?? pageSize;
    return RecordPage(
      rows,
      hasNext: info['isLastPage'] is bool
          ? !info['isLastPage']
          : rows.length == size,
      page: page,
      pageSize: size,
      nextOffset: (offset ?? (page - 1) * pageSize) + size,
      total: (info['totalRows'] as num?)?.toInt(),
    );
  }

  Future<DataRow> record(
    String base,
    TableMeta table,
    Object id, {
    RequestScope? scope,
  }) async {
    await detect(scope: scope);
    return DataRow.fromJson(
      await _call('${recordsPath(base, table.id)}/${_id('$id')}', scope: scope),
      version,
      primary: table.keys.firstOrNull?.title ?? 'Id',
    );
  }

  Json _validate(Json fields, TableMeta table, {required bool creating}) {
    final clean = <String, dynamic>{};
    for (final e in fields.entries) {
      final f = table.fields.where((f) => f.title == e.key).firstOrNull;
      if (f == null) throw AppFailure('Campo non riconosciuto: ${e.key}.');
      if (f.readOnly || f.primary && !creating) {
        throw AppFailure('${f.title} è in sola lettura.', status: 403);
      }
      if (f.relation) {
        throw const AppFailure(
          'Usa l’editor dei collegamenti per modificare una relazione.',
        );
      }
      if (e.value == null) {
        if (f.required) throw AppFailure('${f.title}: valore obbligatorio.');
        clean[e.key] = null;
        continue;
      }
      if (f.number && (e.value is! num || !(e.value as num).isFinite)) {
        throw AppFailure('${f.title}: inserisci un numero.');
      }
      if (f.type == 'Checkbox' && e.value is! bool) {
        throw AppFailure('${f.title}: valore checkbox non valido.');
      }
      if (f.type == 'SingleSelect' &&
          f.options.isNotEmpty &&
          !f.options.contains(e.value)) {
        throw AppFailure('${f.title}: opzione non valida.');
      }
      if (f.type == 'MultiSelect' &&
          version == ApiVersion.v2 &&
          e.value is List) {
        clean[e.key] = (e.value as List).join(',');
      } else {
        clean[e.key] = e.value;
      }
    }
    return clean;
  }

  Future<Object?> write(
    String base,
    TableMeta table,
    String method,
    List<DataRow> rows, {
    Json? original,
  }) async {
    await detect();
    if (profile.readOnly) {
      throw const AppFailure(
        'Questa connessione è in modalità sola lettura.',
        status: 403,
      );
    }
    if (!['POST', 'PATCH', 'DELETE'].contains(method) ||
        rows.isEmpty ||
        rows.length > 10) {
      throw const AppFailure(
        'Operazione non valida: massimo 10 record per lotto.',
      );
    }
    if (version == ApiVersion.v2 && table.keys.length != 1) {
      throw const AppFailure(
        'La scrittura v2 richiede una singola chiave primaria identificabile.',
      );
    }
    if (method == 'PATCH' && original != null && rows.length == 1) {
      final current = await record(base, table, rows.first.id);
      for (final key in rows.first.fields.keys) {
        if (jsonEncode(current.fields[key]) != jsonEncode(original[key])) {
          throw const AppFailure(
            'Il record è cambiato su NocoDB. Ricaricalo prima di salvare.',
            status: 409,
          );
        }
      }
    }
    final payload = rows.map((r) {
      final fields = method == 'DELETE'
          ? <String, dynamic>{}
          : _validate(r.fields, table, creating: method == 'POST');
      return version == ApiVersion.v3
          ? {
              if (method != 'POST') 'id': r.id,
              if (method != 'DELETE') 'fields': fields,
            }
          : {
              if (method != 'DELETE') ...fields,
              if (method != 'POST') table.keys.single.title: r.id,
            };
    }).toList();
    return _call(recordsPath(base, table.id), method: method, body: payload);
  }

  Future<Object?> links(
    String base,
    String table,
    String field,
    Object record, {
    String method = 'GET',
    List<Object> ids = const [],
    int page = 1,
    RequestScope? scope,
  }) async {
    await detect(scope: scope);
    final path = version == ApiVersion.v3
        ? '/api/v3/data/${_id(base)}/${_id(table)}/links/${_id(field)}/${_id('$record')}'
        : '/api/v2/tables/${_id(table)}/links/${_id(field)}/records/${_id('$record')}';
    return _call(
      '$path${method == 'GET' ? '?${version == ApiVersion.v3 ? 'page=$page&pageSize=25' : 'offset=${(page - 1) * 25}&limit=25'}' : ''}',
      method: method,
      body: method == 'GET'
          ? null
          : ids
                .map((id) => {version == ApiVersion.v3 ? 'id' : 'Id': id})
                .toList(),
      scope: scope,
    );
  }

  Stream<DataRow> allRecords(
    String base,
    TableMeta table, {
    String where = '',
    List<SortRule> sort = const [],
    RequestScope? scope,
  }) async* {
    var page = 1, offset = 0, size = 100;
    for (;;) {
      scope?.check();
      final result = await records(
        base,
        table,
        page: page,
        pageSize: size,
        offset: offset,
        where: where,
        sort: sort,
        scope: scope,
      );
      yield* Stream.fromIterable(result.rows);
      if (!result.hasNext) break;
      page = result.nextPage ?? page + 1;
      offset = result.nextOffset ?? offset + result.pageSize;
      size = result.pageSize;
    }
  }
}
