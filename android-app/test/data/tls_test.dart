import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:nocodb_manager/core/models.dart';
import 'package:nocodb_manager/data/transport.dart';

void main() {
  test(
    'HTTPS rifiuta un certificato non attendibile senza aggirare TLS',
    () async {
      final dir = await Directory.systemTemp.createTemp('ncm-native-tls-');
      HttpServer? server;
      try {
        final result = await Process.run('openssl', [
          'req',
          '-x509',
          '-newkey',
          'rsa:2048',
          '-nodes',
          '-keyout',
          '${dir.path}/key.pem',
          '-out',
          '${dir.path}/cert.pem',
          '-days',
          '1',
          '-subj',
          '/CN=localhost',
        ]);
        expect(result.exitCode, 0);
        final context = SecurityContext()
          ..useCertificateChain('${dir.path}/cert.pem')
          ..usePrivateKey('${dir.path}/key.pem');
        server = await HttpServer.bindSecure(
          InternetAddress.loopbackIPv4,
          0,
          context,
        );
        var contacted = false;
        server.listen((req) {
          contacted = true;
          req.response.close();
        }, onError: (Object _) {});
        final p = Profile(
          id: 'tls',
          name: 'TLS test',
          url: 'https://127.0.0.1:${server.port}',
          token: 'test-only-token',
          timeoutSeconds: 2,
          retries: 0,
        );
        await expectLater(
          const HttpTransport().call(p, '/api/v3/meta/workspaces'),
          throwsA(
            isA<AppFailure>().having(
              (e) => e.message,
              'message',
              contains('Certificato TLS'),
            ),
          ),
        );
        expect(contacted, isFalse);
      } finally {
        await server?.close(force: true);
        await dir.delete(recursive: true);
      }
    },
  );
}
