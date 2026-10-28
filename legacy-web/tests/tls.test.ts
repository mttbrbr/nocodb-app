import { it, expect } from 'vitest';
import { createServer } from 'node:https';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { send } from '../src/lib/nocodb/transport';
import { encrypt } from '../src/lib/security/crypto';
it('non ignora certificati TLS self-signed non attendibili', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ncm-tls-'));
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-keyout',
      join(dir, 'key.pem'),
      '-out',
      join(dir, 'cert.pem'),
      '-days',
      '1',
      '-subj',
      '/CN=localhost',
    ],
    { stdio: 'pipe' },
  );
  let contacted = false;
  const server = createServer(
    { key: await readFile(join(dir, 'key.pem')), cert: await readFile(join(dir, 'cert.pem')) },
    (_req, res) => {
      contacted = true;
      res.end('{}');
    },
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  const target = `127.0.0.1:${port}`;
  process.env.NOCODB_ALLOWED_HOSTS = target;
  process.env.NOCODB_PRIVATE_HOSTS = target;
  try {
    await expect(
      send(
        {
          id: 'tls-test',
          url: `https://${target}`,
          encryptedToken: encrypt('test-only'),
          allowHttp: false,
          readOnly: false,
          timeout: 1000,
          retries: 0,
          apiVersion: 'v3',
          baseId: '',
        },
        '/api/v3/meta/workspaces',
      ),
    ).rejects.toThrow('TLS');
    expect(contacted).toBe(false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(dir, { recursive: true, force: true });
  }
});
