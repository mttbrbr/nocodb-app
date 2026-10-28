import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import '../core/models.dart';

class RequestScope {
  bool _cancelled = false;
  final Set<HttpClient> _clients = {};
  bool get isCancelled => _cancelled;
  void attach(HttpClient client) {
    if (_cancelled) {
      client.close(force: true);
      throw const Cancelled();
    }
    _clients.add(client);
  }

  void detach(HttpClient client) => _clients.remove(client);
  void cancel() {
    _cancelled = true;
    for (final c in _clients) {
      c.close(force: true);
    }
    _clients.clear();
  }

  void check() {
    if (_cancelled) throw const Cancelled();
  }
}

abstract interface class Transport {
  Future<Object?> call(
    Profile profile,
    String path, {
    String method = 'GET',
    Object? body,
    RequestScope? scope,
  });
}

class HttpTransport implements Transport {
  const HttpTransport();
  @override
  Future<Object?> call(
    Profile profile,
    String path, {
    String method = 'GET',
    Object? body,
    RequestScope? scope,
  }) async {
    final bytes = await bytesRequest(
      profile,
      path,
      method: method,
      body: body,
      scope: scope,
    );
    if (bytes.isEmpty) return null;
    try {
      return jsonDecode(utf8.decode(bytes));
    } catch (_) {
      throw const AppFailure(
        'La risposta non è JSON valido. Verifica l’URL dell’istanza e la versione API.',
      );
    }
  }

  Future<Uint8List> bytesRequest(
    Profile profile,
    String path, {
    String method = 'GET',
    Object? body,
    RequestScope? scope,
  }) async {
    profile.validate();
    if (profile.readOnly && method != 'GET') {
      throw const AppFailure(
        'Questa connessione è in modalità sola lettura.',
        status: 403,
      );
    }
    if (!path.startsWith('/') ||
        path.startsWith('//') ||
        Uri.parse(
          path,
        ).pathSegments.any((part) => part == '.' || part == '..')) {
      throw const AppFailure('Percorso API non valido.');
    }
    final base = profile.uri;
    final target = base.replace(
      path: base.path.replaceFirst(RegExp(r'/$'), '') + Uri.parse(path).path,
      query: Uri.parse(path).hasQuery ? Uri.parse(path).query : null,
    );
    if (target.origin != base.origin) {
      throw const AppFailure('Destinazione non autorizzata.');
    }
    for (var attempt = 0; ; attempt++) {
      scope?.check();
      final client = HttpClient()
        ..connectionTimeout = Duration(seconds: profile.timeoutSeconds);
      scope?.attach(client);
      try {
        return await _exchange(
          client,
          profile,
          target,
          method,
          body,
        ).timeout(Duration(seconds: profile.timeoutSeconds));
      } catch (error) {
        if (scope?.isCancelled ?? false) throw const Cancelled();
        final failure = error is AppFailure
            ? error
            : error is TimeoutException
            ? AppFailure(
                method == 'GET'
                    ? 'La connessione è scaduta. Riprova.'
                    : 'Operazione scaduta: verifica i dati su NocoDB prima di riprovare.',
                status: 504,
                uncertainWrite: method != 'GET',
              )
            : error is HandshakeException
            ? const AppFailure(
                'Certificato TLS non attendibile o connessione HTTPS non valida.',
              )
            : AppFailure(
                method == 'GET'
                    ? 'Server non raggiungibile. Verifica indirizzo, rete o VPN.'
                    : 'Connessione interrotta: verifica l’esito su NocoDB prima di riprovare.',
                status: 502,
                uncertainWrite: method != 'GET',
              );
        if (method == 'GET' &&
            attempt < profile.retries &&
            [429, 502, 503, 504].contains(failure.status)) {
          await Future<void>.delayed(
            Duration(milliseconds: 250 * (1 << attempt)),
          );
          scope?.check();
          continue;
        }
        throw failure;
      } finally {
        scope?.detach(client);
        client.close(force: true);
      }
    }
  }

  Future<Uint8List> _exchange(
    HttpClient client,
    Profile profile,
    Uri uri,
    String method,
    Object? body,
  ) async {
    final req = await client.openUrl(method, uri);
    req.followRedirects = false;
    req.headers.set('xc-token', profile.token);
    req.headers.set(HttpHeaders.acceptHeader, 'application/json');
    if (body != null) {
      req.headers.contentType = ContentType.json;
      req.write(jsonEncode(body));
    }
    final response = await req.close();
    if (response.statusCode >= 300 && response.statusCode < 400) {
      throw const AppFailure(
        'Redirect bloccato. Usa l’URL finale dell’istanza NocoDB.',
        status: 403,
      );
    }
    if (response.statusCode >= 400) throw statusFailure(response.statusCode);
    final data = BytesBuilder(copy: false);
    await for (final part in response) {
      if (data.length + part.length > 25 * 1024 * 1024) {
        throw const AppFailure(
          'Risposta troppo grande. Riduci il numero di record per pagina.',
        );
      }
      data.add(part);
    }
    return data.takeBytes();
  }
}

AppFailure statusFailure(int status) => AppFailure(switch (status) {
  401 => 'Token API non valido o scaduto.',
  403 => 'Permessi insufficienti o funzione non inclusa nella licenza NocoDB.',
  404 => 'Risorsa non trovata o API non disponibile.',
  409 => 'Il record è stato modificato da un altro client. Ricarica i dati.',
  422 => 'Valori non validi per i campi o operazione non compatibile.',
  429 => 'Troppe richieste a NocoDB. Attendi e riprova.',
  _ when status >= 500 => 'NocoDB è temporaneamente indisponibile.',
  _ => 'NocoDB ha rifiutato la richiesta.',
}, status: status);
