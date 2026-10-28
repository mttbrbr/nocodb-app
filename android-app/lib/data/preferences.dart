import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../core/models.dart';

abstract interface class SecureStore {
  Future<String?> read();
  Future<void> write(String value);
}

class DeviceSecureStore implements SecureStore {
  const DeviceSecureStore();
  static const _storage = FlutterSecureStorage(aOptions: AndroidOptions());
  static const _key = 'nocodb_manager_state_v1';
  @override
  Future<String?> read() => _storage.read(key: _key);
  @override
  Future<void> write(String value) => _storage.write(key: _key, value: value);
}

class Preferences {
  const Preferences({
    this.profiles = const [],
    this.theme = 'system',
    this.pageSize = 25,
    this.defaultId = '',
    this.favorites = const {},
    this.recent = const [],
  });
  final List<Profile> profiles;
  final String theme, defaultId;
  final int pageSize;
  final Set<String> favorites;
  final List<Json> recent;
  Preferences copyWith({
    List<Profile>? profiles,
    String? theme,
    int? pageSize,
    String? defaultId,
    Set<String>? favorites,
    List<Json>? recent,
  }) => Preferences(
    profiles: profiles ?? this.profiles,
    theme: theme ?? this.theme,
    pageSize: pageSize ?? this.pageSize,
    defaultId: defaultId ?? this.defaultId,
    favorites: favorites ?? this.favorites,
    recent: recent ?? this.recent,
  );
  Json toJson() => {
    'schema': 1,
    'profiles': profiles.map((p) => p.toSecureJson()).toList(),
    'theme': theme,
    'pageSize': pageSize,
    'defaultId': defaultId,
    'favorites': favorites.toList(),
    'recent': recent,
  };
  factory Preferences.fromJson(Json j) {
    if (j['schema'] != 1) {
      throw const AppFailure(
        'Versione delle impostazioni locali non compatibile.',
      );
    }
    return Preferences(
      profiles: (j['profiles'] as List)
          .map((v) => Profile.fromSecureJson(asJson(v)))
          .toList(),
      theme: j['theme'] as String? ?? 'system',
      pageSize: j['pageSize'] as int? ?? 25,
      defaultId: j['defaultId'] as String? ?? '',
      favorites: Set<String>.from(j['favorites'] as List? ?? []),
      recent: (j['recent'] as List? ?? []).map(asJson).toList(),
    );
  }
}

class PreferencesRepository {
  PreferencesRepository(this.store);
  final SecureStore store;
  Future<void> _tail = Future.value();
  Future<Preferences> load() async {
    try {
      final raw = await store.read();
      return raw == null
          ? const Preferences()
          : Preferences.fromJson(asJson(jsonDecode(raw)));
    } on AppFailure {
      rethrow;
    } catch (_) {
      throw const AppFailure(
        'Impostazioni cifrate non leggibili. I dati non sono stati sovrascritti.',
      );
    }
  }

  Future<void> save(Preferences prefs) {
    final next = _tail.then((_) => (store.write(jsonEncode(prefs.toJson()))));
    _tail = next.catchError((Object _) {});
    return next.onError(
      (Object _, StackTrace _) => throw const AppFailure(
        'Non è stato possibile salvare le impostazioni nella memoria cifrata del dispositivo.',
      ),
    );
  }
}
