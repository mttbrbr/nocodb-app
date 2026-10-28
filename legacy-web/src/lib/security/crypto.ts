import { createCipheriv, createDecipheriv, randomBytes, createHmac } from 'node:crypto';
import { AppError } from '../errors';
function key() {
  const s = process.env.ENCRYPTION_KEY;
  if (!s || !/^[a-f\d]{64}$/i.test(s))
    throw new AppError(
      503,
      'Configura ENCRYPTION_KEY con 64 caratteri esadecimali per salvare i token.',
    );
  return Buffer.from(s, 'hex');
}
export function encrypt(value: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((b) => b.toString('base64')).join('.');
}
export function decrypt(value: string) {
  const [iv, tag, data] = value.split('.').map((s) => Buffer.from(s, 'base64'));
  const decipher = createDecipheriv('aes-256-gcm', key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
export function sessionHash(value: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32)
    throw new AppError(503, 'Configura SESSION_SECRET con almeno 32 caratteri.');
  return createHmac('sha256', secret).update(value).digest('hex');
}
