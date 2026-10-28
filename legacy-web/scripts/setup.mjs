import { randomBytes } from 'node:crypto';
import { hash } from 'bcryptjs';
import { writeFile, access, mkdir } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
try {
  await access('.env');
  console.error(
    '.env esiste già. Mantieni i segreti esistenti o rinomina il file prima del setup.',
  );
  process.exit(1);
} catch {}
const rl = createInterface({ input: process.stdin, output: process.stdout });
const password =
  process.env.SETUP_ADMIN_PASSWORD ??
  (await rl.question('Password amministratore (minimo 12 caratteri): '));
rl.close();
if (password.length < 12) {
  console.error('Usa almeno 12 caratteri.');
  process.exit(1);
}
const text = `DATABASE_URL="file:../data/manager.db"\nENCRYPTION_KEY=${randomBytes(32).toString('hex')}\nSESSION_SECRET=${randomBytes(32).toString('hex')}\nADMIN_USERNAME=admin\nADMIN_PASSWORD_HASH='${await hash(password, 12)}'\nAPP_ORIGIN=http://localhost:3000\nCOOKIE_SECURE=false\nPORT=3000\nNOCODB_ALLOWED_HOSTS=localhost:8080,nocodb:8080\nNOCODB_PRIVATE_HOSTS=localhost:8080,nocodb:8080\nLOG_LEVEL=error\n`;
await mkdir('data', { recursive: true });
await writeFile('.env', text, { mode: 0o600 });
console.log('Creato .env con segreti casuali. Personalizza allowlist e APP_ORIGIN.');
