import { execFileSync } from 'node:child_process';
process.env.DATABASE_URL = 'file:/tmp/ncm-unit-test.db';
process.env.ENCRYPTION_KEY = '1'.repeat(64);
process.env.SESSION_SECRET = 'test-only-session-secret-'.repeat(3);
process.env.ADMIN_USERNAME = 'admin';
process.env.LOG_LEVEL = 'silent';
execFileSync('node', ['node_modules/prisma/build/index.js', 'db', 'push', '--skip-generate'], {
  env: process.env,
  stdio: 'pipe',
});
