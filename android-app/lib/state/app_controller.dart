import 'dart:async';
import 'package:flutter/foundation.dart';
import '../core/models.dart';
import '../data/nocodb_client.dart';
import '../data/preferences.dart';
import '../data/transport.dart';

class AppController extends ChangeNotifier {
  AppController(this.repository, {this.transport = const HttpTransport()});
  final PreferencesRepository repository;
  final Transport transport;
  Preferences prefs = const Preferences();
  bool initialized = false, loading = false, writing = false;
  String? error, writeBlocked;
  Profile? active;
  NocoClient? client;
  List<Entity> bases = [], tables = [];
  Entity? base;
  TableMeta? table;
  NativeViews? nativeViews;
  RecordPage? recordPage;
  int page = 1;
  String search = '', viewId = '';
  List<FilterRule> filters = [];
  List<SortRule> sort = [];
  bool matchAll = true;
  RequestScope? _scope;
  int _epoch = 0;
  Timer? _debounce;
  bool _disposed = false;
  final Map<int, int> _offsets = {1: 0};
  final Map<String, TableMeta> _metadata = {};
  final Map<String, RecordPage> _pages = {};
  Future<void> _preferencesTail = Future.value();
  bool get canWrite =>
      active != null &&
      !active!.readOnly &&
      writeBlocked == null &&
      (client?.version != ApiVersion.v2 || table?.keys.length == 1);
  String? get writeReason => active?.readOnly == true
      ? 'Connessione in sola lettura.'
      : writeBlocked ??
            (client?.version == ApiVersion.v2 &&
                    table != null &&
                    table!.keys.length != 1
                ? 'La scrittura v2 richiede una singola chiave primaria.'
                : null);
  @override
  void notifyListeners() {
    if (!_disposed) super.notifyListeners();
  }

  Future<void> initialize() async {
    try {
      prefs = await repository.load();
      initialized = true;
      error = null;
      notifyListeners();
      final preferred = prefs.profiles
          .where((p) => p.id == prefs.defaultId)
          .firstOrNull;
      if (preferred != null) await connect(preferred);
    } catch (e) {
      error = '$e';
      initialized = true;
      notifyListeners();
    }
  }

  Future<void> _persist(Preferences Function(Preferences) change) {
    final result = _preferencesTail.then((_) async {
      final next = change(prefs);
      await repository.save(next);
      prefs = next;
      notifyListeners();
    });
    _preferencesTail = result.catchError((Object _) {});
    return result;
  }

  Future<void> saveProfile(Profile p) async {
    p.validate();
    await _persist(
      (old) => old.copyWith(
        profiles: [...old.profiles.where((v) => v.id != p.id), p],
      ),
    );
    if (active?.id == p.id) disconnect();
  }

  Future<void> deleteProfile(String id) async {
    if (writing) {
      throw const AppFailure('Attendi il completamento del salvataggio.');
    }
    await _persist(
      (old) => old.copyWith(
        profiles: old.profiles.where((p) => p.id != id).toList(),
        defaultId: old.defaultId == id ? '' : old.defaultId,
        recent: old.recent.where((r) => r['profile'] != id).toList(),
        favorites: old.favorites
            .where((key) => !key.startsWith('$id/'))
            .toSet(),
      ),
    );
    if (active?.id == id) disconnect();
  }

  Future<void> duplicateProfile(Profile p) async {
    final j = {
      ...p.toSecureJson(),
      'id': DateTime.now().microsecondsSinceEpoch.toString(),
      'name': '${p.name} (copia)',
    };
    await saveProfile(Profile.fromSecureJson(j));
  }

  Future<void> settings({
    String? theme,
    int? pageSize,
    String? defaultId,
  }) async {
    await _persist(
      (p) => p.copyWith(theme: theme, pageSize: pageSize, defaultId: defaultId),
    );
    if (pageSize != null) {
      page = 1;
      _offsets
        ..clear()
        ..[1] = 0;
      await loadRecords();
    }
  }

  String get tableKey => '${active?.id}/${base?.id}/${table?.id}';
  bool get favorite => prefs.favorites.contains(tableKey);
  Future<void> toggleFavorite() => _persist((p) {
    final next = {...p.favorites};
    if (!next.remove(tableKey)) next.add(tableKey);
    return p.copyWith(favorites: next);
  });
  RequestScope _begin() {
    _scope?.cancel();
    _scope = RequestScope();
    _epoch++;
    error = null;
    loading = true;
    notifyListeners();
    return _scope!;
  }

  bool _current(int epoch) => !_disposed && epoch == _epoch;
  void _finish(int epoch) {
    if (_current(epoch)) {
      loading = false;
      notifyListeners();
    }
  }

  void _failure(Object e, int epoch) {
    if (_current(epoch) && e is! Cancelled) {
      error = '$e';
      notifyListeners();
    }
  }

  Future<void> connect(Profile p) async {
    if (writing) {
      throw const AppFailure('Attendi il completamento del salvataggio.');
    }
    final scope = _begin(), epoch = _epoch;
    active = null;
    client = null;
    table = null;
    base = null;
    tables = [];
    bases = [];
    recordPage = null;
    writeBlocked = null;
    final candidate = NocoClient(p, transport: transport);
    try {
      await candidate.test(scope: scope);
      final list = await candidate.bases(scope: scope);
      if (_current(epoch)) {
        active = p;
        client = candidate;
        bases = list;
        _pages.clear();
        _metadata.clear();
      }
    } catch (e) {
      _failure(e, epoch);
    } finally {
      _finish(epoch);
    }
  }

  void disconnect() {
    if (writing) {
      throw const AppFailure('Attendi il completamento del salvataggio.');
    }
    _scope?.cancel();
    _epoch++;
    _debounce?.cancel();
    active = null;
    client = null;
    base = null;
    table = null;
    tables = [];
    bases = [];
    recordPage = null;
    _pages.clear();
    _metadata.clear();
    error = null;
    loading = false;
    writeBlocked = null;
    notifyListeners();
  }

  Future<void> openBase(Entity selected) async {
    if (client == null) return;
    final scope = _begin(), epoch = _epoch;
    base = selected;
    table = null;
    recordPage = null;
    tables = [];
    try {
      final result = await client!.tables(selected.id, scope: scope);
      if (_current(epoch)) tables = result;
    } catch (e) {
      _failure(e, epoch);
    } finally {
      _finish(epoch);
    }
  }

  Future<void> openTable(Entity selected) async {
    if (client == null || base == null) return;
    final scope = _begin(), epoch = _epoch;
    recordPage = null;
    table = null;
    nativeViews = null;
    page = 1;
    search = '';
    viewId = '';
    filters = [];
    sort = [];
    _offsets
      ..clear()
      ..[1] = 0;
    final profileId = active!.id, baseId = base!.id;
    try {
      final key = '$profileId/$baseId/${selected.id}';
      final meta =
          _metadata[key] ??
          await client!.table(baseId, selected.id, scope: scope);
      if (!_current(epoch)) return;
      _metadata[key] = meta;
      table = meta;
      final result = await client!.records(
        baseId,
        meta,
        pageSize: prefs.pageSize,
        scope: scope,
      );
      if (!_current(epoch)) return;
      recordPage = result;
      _rememberPage(result);
      loading = false;
      notifyListeners();
      unawaited(_loadViews(epoch, scope));
      unawaited(
        _persist(
          (p) => p.copyWith(
            recent: [
              {
                'profile': profileId,
                'base': baseId,
                'table': meta.id,
                'title': meta.title,
              },
              ...p.recent.where(
                (r) => r['profile'] != profileId || r['table'] != meta.id,
              ),
            ].take(10).toList(),
          ),
        ).catchError((Object _) {}),
      );
    } catch (e) {
      _failure(e, epoch);
    } finally {
      _finish(epoch);
    }
  }

  Future<void> _loadViews(int epoch, RequestScope scope) async {
    final c = client, b = base, t = table;
    if (c == null || b == null || t == null) return;
    try {
      final result = await c.views(b.id, t.id, scope: scope);
      if (_current(epoch)) {
        nativeViews = result;
        notifyListeners();
      }
    } catch (e) {
      if (e is! Cancelled && _current(epoch)) {
        nativeViews = const NativeViews(
          [],
          reason: 'Viste native non disponibili.',
        );
        notifyListeners();
      }
    }
  }

  String _where() {
    final version = client!.version;
    var result = buildWhere(filters, version, matchAll: matchAll);
    if (search.isNotEmpty) {
      final fields = table!.fields.where(
        (f) => {
          'SingleLineText',
          'LongText',
          'Email',
          'PhoneNumber',
        }.contains(f.type),
      );
      final query = buildWhere(
        fields
            .map(
              (f) => FilterRule(
                version == ApiVersion.v3 ? f.id : f.title,
                'like',
                search,
              ),
            )
            .toList(),
        version,
        matchAll: false,
      );
      if (query.isNotEmpty) {
        result = result.isEmpty ? query : '($result)~and($query)';
      }
    }
    return result;
  }

  String _pageKey() =>
      '$tableKey/$page/${prefs.pageSize}/$viewId/${_where()}/${sort.map((s) => '${s.field}:${s.descending}').join(',')}';
  void _rememberPage(RecordPage result) {
    if (result.nextOffset != null) _offsets[page + 1] = result.nextOffset!;
    _pages[_pageKey()] = result;
    while (_pages.length > 8) {
      _pages.remove(_pages.keys.first);
    }
  }

  Future<void> loadRecords({bool refresh = false}) async {
    if (client == null || base == null || table == null) return;
    final scope = _begin(), epoch = _epoch;
    try {
      if (refresh) {
        _pages.clear();
        writeBlocked = null;
      }
      final cached = _pages[_pageKey()];
      if (cached != null) {
        recordPage = cached;
        loading = false;
        notifyListeners();
        return;
      }
      final result = await client!.records(
        base!.id,
        table!,
        page: page,
        pageSize: prefs.pageSize,
        offset: _offsets[page],
        where: _where(),
        sort: sort,
        view: viewId,
        scope: scope,
      );
      if (_current(epoch)) {
        recordPage = result;
        _rememberPage(result);
      }
    } catch (e) {
      _failure(e, epoch);
    } finally {
      _finish(epoch);
    }
  }

  void setSearch(String value) {
    search = value;
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      page = 1;
      _offsets
        ..clear()
        ..[1] = 0;
      unawaited(loadRecords());
    });
  }

  Future<void> applyQuery({
    List<FilterRule>? newFilters,
    List<SortRule>? newSort,
    bool? all,
    String? view,
  }) async {
    if (newFilters != null) filters = newFilters;
    if (newSort != null) sort = newSort;
    if (all != null) matchAll = all;
    if (view != null) viewId = view;
    page = 1;
    _offsets
      ..clear()
      ..[1] = 0;
    await loadRecords();
  }

  Future<void> nextPage() async {
    if (recordPage?.hasNext != true || loading) return;
    page = recordPage?.nextPage ?? page + 1;
    await loadRecords();
  }

  Future<void> previousPage() async {
    if (page <= 1 || loading) return;
    page--;
    await loadRecords();
  }

  Future<void> refresh() async {
    if (client == null) return;
    if (table != null) {
      final scope = _begin(), epoch = _epoch;
      try {
        final meta = await client!.table(base!.id, table!.id, scope: scope);
        if (!_current(epoch)) return;
        table = meta;
        _metadata[tableKey] = meta;
      } catch (e) {
        _failure(e, epoch);
        _finish(epoch);
        return;
      }
      await loadRecords(refresh: true);
    } else if (base != null) {
      await openBase(base!);
    } else {
      await connect(active!);
    }
  }

  void back() {
    _debounce?.cancel();
    _scope?.cancel();
    _epoch++;
    error = null;
    loading = false;
    if (table != null) {
      table = null;
      recordPage = null;
    } else {
      base = null;
      tables = [];
    }
    notifyListeners();
  }

  Future<void> write(
    String method,
    List<DataRow> rows, {
    Json? original,
  }) async {
    if (writing) throw const AppFailure('Un salvataggio è già in corso.');
    if (!canWrite) {
      throw AppFailure(writeReason ?? 'Connessione non disponibile.');
    }
    final c = client!, b = base!, t = table!;
    writing = true;
    notifyListeners();
    try {
      await c.write(b.id, t, method, rows, original: original);
      _pages.clear();
      await loadRecords(refresh: true);
    } on AppFailure catch (e) {
      if (e.status == 403) writeBlocked = e.message;
      rethrow;
    } finally {
      writing = false;
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _disposed = true;
    _scope?.cancel();
    _debounce?.cancel();
    super.dispose();
  }
}
