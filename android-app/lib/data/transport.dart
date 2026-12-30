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
        'The response is not valid JSON. Check the instance URL and the API version.',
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
        'This connection is in read-only mode.',
        status: 403,
      );
    }
    if (!path.startsWith('/') ||
        path.startsWith('//') ||
        Uri.parse(
          path,
        ).pathSegments.any((part) => part == '.' || part == '..')) {
      throw const AppFailure('Invalid API path.');
    }
    final base = profile.uri;
    final target = base.replace(
      path: base.path.replaceFirst(RegExp(r'/$'), '') + Uri.parse(path).path,
      query: Uri.parse(path).hasQuery ? Uri.parse(path).query : null,
    );
    if (target.origin != base.origin) {
      throw const AppFailure('Destination not allowed.');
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
                    ? 'The connection timed out. Try again.'
                    : 'Operation timed out: check the data on NocoDB before trying again.',
                status: 504,
                uncertainWrite: method != 'GET',
              )
            : error is HandshakeException
            ? const AppFailure(
                'Untrusted TLS certificate or invalid HTTPS connection.',
              )
            : AppFailure(
                method == 'GET'
                    ? 'Server unreachable. Check the address, network or VPN.'
                    : 'Connection lost: check the result on NocoDB before trying again.',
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
        'Redirect blocked. Use the final URL of the NocoDB instance.',
        status: 403,
      );
    }
    if (response.statusCode >= 400) throw statusFailure(response.statusCode);
    final data = BytesBuilder(copy: false);
    await for (final part in response) {
      if (data.length + part.length > 25 * 1024 * 1024) {
        throw const AppFailure(
          'Response too large. Reduce the number of records per page.',
        );
      }
      data.add(part);
    }
    return data.takeBytes();
  }
}

AppFailure statusFailure(int status) => AppFailure(switch (status) {
  401 => 'Invalid or expired API token.',
  403 =>
    'Insufficient permissions or feature not included in the NocoDB license.',
  404 => 'Resource not found or API not available.',
  409 => 'The record was changed by another client. Reload the data.',
  422 => 'Invalid field values or incompatible operation.',
  429 => 'Too many requests to NocoDB. Wait and try again.',
  _ when status >= 500 => 'NocoDB is temporarily unavailable.',
  _ => 'NocoDB rejected the request.',
}, status: status);
