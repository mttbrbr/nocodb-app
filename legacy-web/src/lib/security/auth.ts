import { randomBytes, timingSafeEqual } from 'node:crypto';
import { compare } from 'bcryptjs';
import { db } from '../db';
import { AppError } from '../errors';
import { sessionHash } from './crypto';
const buckets = new Map<string, { count: number; until: number }>();
export function rateLimit(key: string, max = 200) {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.until < now) buckets.delete(k);
  const b = buckets.get(key) ?? { count: 0, until: now + 60000 };
  if (++b.count > max) throw new AppError(429, 'Troppe richieste. Riprova tra un minuto.');
  buckets.set(key, b);
}
export function checkOrigin(req: Request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
  const expected = process.env.APP_ORIGIN ?? new URL(req.url).origin;
  if (req.headers.get('origin') !== expected)
    throw new AppError(403, 'Origine della richiesta non autorizzata.');
  if (req.headers.get('sec-fetch-site') === 'cross-site')
    throw new AppError(403, 'Richiesta cross-site bloccata.');
}
export function cookieToken(req: Request) {
  return req.headers
    .get('cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith('ncm_session='))
    ?.slice(12);
}
export async function requireSession(req: Request) {
  const token = cookieToken(req);
  if (!token) throw new AppError(401, 'Accedi per continuare.');
  const session = await db.session.findUnique({ where: { id: sessionHash(token) } });
  if (!session || session.expiresAt.getTime() < Date.now())
    throw new AppError(401, 'Sessione scaduta. Accedi nuovamente.');
  rateLimit(session.id);
  return session;
}
export async function login(username: string, password: string) {
  const user = process.env.ADMIN_USERNAME ?? 'admin',
    hash = process.env.ADMIN_PASSWORD_HASH;
  if (!hash) throw new AppError(503, 'Configura ADMIN_PASSWORD_HASH usando npm run setup.');
  const a = Buffer.from(username),
    b = Buffer.from(user);
  if (a.length !== b.length || !timingSafeEqual(a, b) || !(await compare(password, hash)))
    throw new AppError(401, 'Nome utente o password non validi.');
  const token = randomBytes(32).toString('hex');
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.session.create({
    data: { id: sessionHash(token), expiresAt: new Date(Date.now() + 8 * 3600000) },
  });
  return token;
}
export function sessionCookie(token: string, maxAge = 28800) {
  return `ncm_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${process.env.COOKIE_SECURE === 'true' ? '; Secure' : ''}`;
}
