import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { hash } from 'bcryptjs';
const name = 'ncm-smoke-' + randomBytes(5).toString('hex'),
  volume = name + '-data',
  dir = await mkdtemp(join(tmpdir(), 'ncm-docker-'));
const docker = (...args) =>
  execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const file = join(dir, 'test.env');
  await writeFile(
    file,
    `ENCRYPTION_KEY=${randomBytes(32).toString('hex')}\nSESSION_SECRET=${randomBytes(32).toString('hex')}\nADMIN_USERNAME=admin\nADMIN_PASSWORD_HASH=${await hash('docker-test-only-password', 4)}\nAPP_ORIGIN=http://localhost:3000\nCOOKIE_SECURE=false\nLOG_LEVEL=silent\n`,
    { mode: 0o600 },
  );
  docker('volume', 'create', volume);
  docker(
    'run',
    '-d',
    '--name',
    name,
    '--health-interval=2s',
    '--health-start-period=3s',
    '--health-timeout=3s',
    '-p',
    '127.0.0.1::3000',
    '--env-file',
    file,
    '--mount',
    `type=volume,source=${volume},target=/app/data`,
    process.env.DOCKER_TEST_IMAGE ?? 'nocodb-manager:verify',
  );
  let base = 'http://' + docker('port', name, '3000/tcp');
  async function healthy() {
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(base + '/api/health');
        if (r.ok) return;
      } catch {}
      await pause(500);
    }
    throw new Error('Container non pronto: ' + docker('logs', name));
  }
  await healthy();
  assert.equal((await fetch(base + '/api/connections')).status, 401);
  const response = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'docker-test-only-password' }),
  });
  assert.equal(response.status, 200);
  const cookie = response.headers.get('set-cookie').split(';')[0];
  const saved = await fetch(base + '/api/settings', {
    method: 'PUT',
    headers: { origin: 'http://localhost:3000', 'content-type': 'application/json', cookie },
    body: JSON.stringify({ key: 'dockerSmoke', value: 'persistito' }),
  });
  assert.equal(saved.status, 200);
  docker('restart', name);
  base = 'http://' + docker('port', name, '3000/tcp');
  await healthy();
  const data = await (await fetch(base + '/api/settings', { headers: { cookie } })).json();
  assert.equal(data.preferences.dockerSmoke, 'persistito');
  assert.equal(docker('inspect', '--format', '{{.Config.User}}', name), 'nextjs');
  for (let i = 0; i < 15; i++) {
    if (docker('inspect', '--format', '{{.State.Health.Status}}', name) === 'healthy') break;
    await pause(500);
  }
  assert.equal(docker('inspect', '--format', '{{.State.Health.Status}}', name), 'healthy');
  console.log(
    'Docker smoke: healthcheck, autenticazione, API protette, utente non root e persistenza SQLite dopo restart OK.',
  );
} finally {
  try {
    docker('rm', '-f', name);
  } catch {}
  try {
    docker('volume', 'rm', volume);
  } catch {}
  await rm(dir, { recursive: true, force: true });
}
