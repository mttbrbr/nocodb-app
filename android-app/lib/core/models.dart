import 'dart:convert';

const httpConsentError =
    'Questa connessione utilizza HTTP e non protegge i dati durante il trasferimento. Per continuare devi autorizzare esplicitamente le connessioni HTTP non sicure.';
const httpWarning =
    'Attenzione: la connessione HTTP non utilizza cifratura TLS. API Token e dati potrebbero essere intercettati. Utilizzala esclusivamente su reti locali o ambienti attendibili.';
typedef Json = Map<String, dynamic>;

class AppFailure implements Exception {
  const AppFailure(this.message, {this.status, this.uncertainWrite = false});
  final String message;
  final int? status;
  final bool uncertainWrite;
  @override
  String toString() => message;
}

class Cancelled implements Exception {
  const Cancelled();
}

enum ApiVersion { auto, v2, v3 }

class Profile {
  const Profile({
    required this.id,
    required this.name,
    required this.url,
    required this.token,
    this.version = ApiVersion.auto,
    this.allowHttp = false,
    this.readOnly = false,
    this.timeoutSeconds = 15,
    this.retries = 2,
    this.baseId = '',
    this.color = 0xff0f766e,
  });
  final String id, name, url, token, baseId;
  final ApiVersion version;
  final bool allowHttp, readOnly;
  final int timeoutSeconds, retries, color;
  Uri get uri => Uri.parse(url.trim());
  bool get isHttp => uri.scheme == 'http';
  void validate() {
    final u = Uri.tryParse(url.trim());
    if (name.trim().isEmpty) {
      throw const AppFailure('Inserisci un nome per la connessione.');
    }
    if (u == null ||
        !['https', 'http'].contains(u.scheme) ||
        u.host.isEmpty ||
        u.userInfo.isNotEmpty ||
        u.hasQuery ||
        u.hasFragment) {
      throw const AppFailure(
        'Inserisci un URL HTTP o HTTPS completo, senza credenziali, query o frammenti.',
      );
    }
    if (u.scheme == 'http' && !allowHttp) {
      throw const AppFailure(httpConsentError);
    }
    if (token.trim().isEmpty) {
      throw const AppFailure('Inserisci il token API di NocoDB.');
    }
    if (timeoutSeconds < 1 ||
        timeoutSeconds > 120 ||
        retries < 0 ||
        retries > 4) {
      throw const AppFailure(
        'Timeout: 1–120 secondi. Tentativi aggiuntivi: 0–4.',
      );
    }
    if (!RegExp(r'^[\w-]*$').hasMatch(baseId)) {
      throw const AppFailure('Base ID non valido.');
    }
  }

  Json toPublicJson() => {
    'id': id,
    'name': name,
    'url': url,
    'version': version.name,
    'allowHttp': allowHttp,
    'readOnly': readOnly,
    'timeoutSeconds': timeoutSeconds,
    'retries': retries,
    'baseId': baseId,
    'color': color,
  };
  Json toSecureJson() => {...toPublicJson(), 'token': token};
  factory Profile.fromSecureJson(Json j) => Profile(
    id: j['id'] as String,
    name: j['name'] as String,
    url: j['url'] as String,
    token: j['token'] as String,
    version: ApiVersion.values.byName(j['version'] as String? ?? 'auto'),
    allowHttp: j['allowHttp'] as bool? ?? false,
    readOnly: j['readOnly'] as bool? ?? false,
    timeoutSeconds: j['timeoutSeconds'] as int? ?? 15,
    retries: j['retries'] as int? ?? 2,
    baseId: j['baseId'] as String? ?? '',
    color: j['color'] as int? ?? 0xff0f766e,
  );
  @override
  String toString() => 'Profile($id, $name)';
}

Json asJson(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return value.map((k, v) => MapEntry('$k', v));
  throw const AppFailure('Formato di risposta NocoDB non riconosciuto.');
}

List<dynamic> asList(Object? value) {
  if (value is List) return value;
  final j = asJson(value);
  for (final key in [
    'list',
    'records',
    'bases',
    'tables',
    'workspaces',
    'views',
    'fields',
  ]) {
    if (j[key] is List) return j[key] as List;
  }
  throw const AppFailure('Elenco NocoDB non riconosciuto.');
}

class Entity {
  const Entity(this.id, this.title, {this.description = ''});
  final String id, title, description;
  factory Entity.fromJson(Object? v) {
    final j = asJson(v);
    return Entity(
      '${j['id']}',
      '${j['title'] ?? j['name'] ?? j['id']}',
      description: '${j['description'] ?? ''}',
    );
  }
}

class Field extends Entity {
  const Field(
    super.id,
    super.title, {
    required this.type,
    this.primary = false,
    this.readOnly = false,
    this.required = false,
    this.options = const [],
    this.relatedTableId,
    this.relatedBaseId,
  });
  final String type;
  final bool primary, readOnly, required;
  final List<String> options;
  final String? relatedTableId, relatedBaseId;
  static const computed = {
    'ID',
    'AutoNumber',
    'Formula',
    'Lookup',
    'Rollup',
    'CreatedTime',
    'LastModifiedTime',
    'CreatedAt',
    'UpdatedAt',
    'CreatedBy',
    'LastModifiedBy',
    'UpdatedBy',
    'Barcode',
    'QrCode',
    'Button',
  };
  bool get relation => type == 'Links' || type == 'LinkToAnotherRecord';
  bool get number => const {
    'Number',
    'Decimal',
    'Currency',
    'Percent',
    'Year',
    'Rating',
    'Duration',
  }.contains(type);
  bool get editable =>
      !readOnly &&
      !relation &&
      !const {'Attachment', 'User', 'Geometry', 'Button'}.contains(type);
  factory Field.fromJson(Object? value) {
    final j = asJson(value),
        o = asJson(j['options'] ?? j['colOptions'] ?? <String, dynamic>{});
    final type = '${j['type'] ?? j['uidt'] ?? 'SingleLineText'}';
    final choices = o['choices'] ?? o['options'] ?? [];
    return Field(
      '${j['id']}',
      '${j['title'] ?? j['column_name'] ?? j['id']}',
      type: type,
      primary:
          j['pk'] == true ||
          j['pk'] == 1 ||
          j['primary_key'] == true ||
          type == 'ID',
      readOnly:
          j['readonly'] == true ||
          j['readonly'] == 1 ||
          j['read_only'] == true ||
          j['ai'] == true ||
          j['ai'] == 1 ||
          j['auto_increment'] == true ||
          computed.contains(type),
      required: j['required'] == true || j['rqd'] == true || j['rqd'] == 1,
      options: choices is List
          ? choices
                .map((v) => v is String ? v : '${asJson(v)['title']}')
                .toList()
          : [],
      relatedTableId:
          (o['related_table_id'] ?? o['fk_related_model_id']) as String?,
      relatedBaseId: o['related_base_id'] as String?,
    );
  }
  Object? parse(String input) {
    if (input.isEmpty) {
      if (required) throw AppFailure('$title: valore obbligatorio.');
      return null;
    }
    if (number) {
      final n = num.tryParse(input.replaceAll(',', '.'));
      if (n == null || !n.isFinite) {
        throw AppFailure('$title: inserisci un numero valido.');
      }
      return n;
    }
    if (type == 'JSON') {
      try {
        return jsonDecode(input);
      } catch (_) {
        throw AppFailure('$title: JSON non valido.');
      }
    }
    if (type == 'MultiSelect') {
      return input
          .split(',')
          .map((v) => v.trim())
          .where((v) => v.isNotEmpty)
          .toList();
    }
    if (type == 'Checkbox') return input == 'true';
    if (type == 'Email' &&
        !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(input)) {
      throw AppFailure('$title: email non valida.');
    }
    if (type == 'URL') {
      final u = Uri.tryParse(input);
      if (u == null || !u.hasScheme) {
        throw AppFailure('$title: URL non valido.');
      }
    }
    if (type == 'Date' || type == 'DateTime') {
      final d = DateTime.tryParse(input);
      if (d == null ||
          type == 'Date' && d.toIso8601String().substring(0, 10) != input) {
        throw AppFailure('$title: data non valida.');
      }
    }
    return input;
  }
}

class TableMeta extends Entity {
  const TableMeta(super.id, super.title, this.fields, {super.description});
  final List<Field> fields;
  List<Field> get keys => fields.where((c) => c.primary).toList();
  factory TableMeta.fromJson(Object? value) {
    final j = asJson(value);
    return TableMeta(
      '${j['id']}',
      '${j['title']}',
      ((j['fields'] ?? j['columns'] ?? []) as List)
          .map(Field.fromJson)
          .toList(),
      description: '${j['description'] ?? ''}',
    );
  }
}

class DataRow {
  const DataRow(this.id, this.fields);
  final Object id;
  final Json fields;
  factory DataRow.fromJson(
    Object? value,
    ApiVersion v, {
    String primary = 'Id',
  }) {
    final j = asJson(value);
    return v == ApiVersion.v3
        ? DataRow(j['id'] as Object, asJson(j['fields'] ?? <String, dynamic>{}))
        : DataRow(j[primary] ?? j['Id'] ?? j['id'] ?? '', j);
  }
}

class RecordPage {
  const RecordPage(
    this.rows, {
    required this.hasNext,
    required this.page,
    required this.pageSize,
    this.nextPage,
    this.nextOffset,
    this.total,
  });
  final List<DataRow> rows;
  final bool hasNext;
  final int page, pageSize;
  final int? nextPage, nextOffset, total;
}

class SortRule {
  const SortRule(this.field, {this.descending = false});
  final String field;
  final bool descending;
  Json toJson() => {'field': field, 'direction': descending ? 'desc' : 'asc'};
}

class FilterRule {
  const FilterRule(this.field, this.operator, this.value);
  final String field, operator, value;
}

String buildWhere(
  List<FilterRule> filters,
  ApiVersion version, {
  bool matchAll = true,
}) => filters
    .map((f) {
      if (!RegExp(r'^[\w -]+$').hasMatch(f.field)) {
        throw const AppFailure(
          'Il nome di questo campo non è compatibile con i filtri.',
        );
      }
      if (!{
        'eq',
        'neq',
        'like',
        'gt',
        'lt',
        'ge',
        'le',
        'blank',
        'notblank',
      }.contains(f.operator)) {
        throw const AppFailure('Operatore filtro non supportato.');
      }
      if (f.operator == 'blank' || f.operator == 'notblank') {
        return '(${f.field},${f.operator})';
      }
      if (version == ApiVersion.v2 && RegExp(r'[(),~]').hasMatch(f.value)) {
        throw const AppFailure(
          'Il filtro v2 non supporta virgole, parentesi o ~ nel valore.',
        );
      }
      final value = f.operator == 'like' ? '%${f.value}%' : f.value;
      return '(${f.field},${f.operator},${version == ApiVersion.v3 ? jsonEncode(value) : value})';
    })
    .join(matchAll ? '~and' : '~or');
String display(Object? value) {
  if (value == null) return '';
  if (value is bool) return value ? 'Sì' : 'No';
  if (value is Map || value is List) return jsonEncode(value);
  return '$value';
}
