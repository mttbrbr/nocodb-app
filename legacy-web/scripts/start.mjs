import { cp, access } from 'node:fs/promises';
import { resolve, isAbsolute } from 'node:path';
import { spawn } from 'node:child_process';
try {
  process.loadEnvFile('.env');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
try {
  await access('.next/standalone/server.js');
} catch {
  console.error('Esegui npm run build prima di npm start.');
  process.exit(1);
}
await cp('.next/static', '.next/standalone/.next/static', { recursive: true });
await cp('public', '.next/standalone/public', { recursive: true });
if (process.env.DATABASE_URL?.startsWith('file:')) {
  const file = process.env.DATABASE_URL.slice(5);
  if (!isAbsolute(file)) process.env.DATABASE_URL = 'file:' + resolve('prisma', file);
}
const child = spawn(process.execPath, ['.next/standalone/server.js'], {
  stdio: 'inherit',
  env: { ...process.env, HOSTNAME: '0.0.0.0' },
});
process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
child.on('exit', (code) => process.exit(code ?? 0));
