import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hash } from 'bcryptjs';
import { startMock } from '../mock-nocodb';
async function main() {
  const dir = await mkdtemp(join(tmpdir(), 'ncm-e2e-'));
  const mock = await startMock({ cap: 2 }, 48771);
  const env = {
    ...process.env,
    DATABASE_URL: `file:${dir}/test.db`,
    ENCRYPTION_KEY: '2'.repeat(64),
    SESSION_SECRET: 'e2e-session-secret-'.repeat(3),
    ADMIN_USERNAME: 'admin',
    ADMIN_PASSWORD_HASH: await hash('e2e-password-only', 4),
    APP_ORIGIN: 'http://localhost:3100',
    COOKIE_SECURE: 'false',
    NOCODB_ALLOWED_HOSTS: '127.0.0.1:48771',
    NOCODB_PRIVATE_HOSTS: '127.0.0.1:48771',
    LOG_LEVEL: 'silent',
    PORT: '3100',
  };
  execFileSync('node', ['node_modules/prisma/build/index.js', 'db', 'push', '--skip-generate'], {
    env,
    stdio: 'pipe',
  });
  const child = spawn('node', ['scripts/start.mjs'], { env, stdio: 'inherit' });
  let stopping = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    child.kill('SIGTERM');
    await mock.close();
    await rm(dir, { recursive: true, force: true });
  }
  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());
  child.on('exit', () => {
    void stop().then(() => process.exit());
  });
}
void main();
