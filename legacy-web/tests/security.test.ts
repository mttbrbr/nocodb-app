import { describe, it, expect, afterEach, vi } from 'vitest';
import { connectionSchema, HTTP_ERROR } from '../src/lib/validations/connection';
import { authorizeDestination } from '../src/lib/security/network';
import { encrypt, decrypt } from '../src/lib/security/crypto';
import { validateFields } from '../src/lib/validations/records';
import { checkOrigin } from '../src/lib/security/auth';
import { validateFile, csvCell } from '../src/lib/files';
import { column } from '../src/lib/nocodb/normalize';
import { buildWhere } from '../src/lib/filters';
const profile = { name: 'Test', token: 'secret', url: 'https://noco.example' };
afterEach(() => vi.unstubAllEnvs());
describe('Consenso HTTP', () => {
  it('accetta HTTPS senza consenso', () =>
    expect(connectionSchema.parse(profile).allowHttp).toBe(false));
  it.each([
    'http://localhost:8080',
    'http://192.168.1.100:8080',
    'http://nocodb:8080',
    'http://server-lan:8080',
  ])('blocca %s senza consenso', (url) => {
    const r = connectionSchema.safeParse({ ...profile, url });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe(HTTP_ERROR);
  });
  it('mantiene HTTP esattamente quando autorizzato', () =>
    expect(
      connectionSchema.parse({ ...profile, url: 'http://nocodb:8080', allowHttp: true }).url,
    ).toBe('http://nocodb:8080'));
  it.each([
    'ftp://example.com',
    'https://user:pass@example.com',
    'https://example.com?token=x',
    'https://example.com/#x',
  ])('rifiuta URL %s', (url) =>
    expect(connectionSchema.safeParse({ ...profile, url }).success).toBe(false),
  );
});
describe('SSRF e DNS', () => {
  it('richiede host e porta esatti', async () => {
    vi.stubEnv('NOCODB_ALLOWED_HOSTS', 'noco.example:443');
    await expect(authorizeDestination(new URL('https://other.example'), false)).rejects.toThrow(
      'non autorizzata',
    );
  });
  it('rifiuta HTTP senza consenso anche nel trasporto', async () => {
    await expect(authorizeDestination(new URL('http://localhost'), false)).rejects.toThrow(
      'HTTP non autorizzato',
    );
  });
  it('blocca indirizzi privati senza seconda allowlist', async () => {
    vi.stubEnv('NOCODB_ALLOWED_HOSTS', 'noco.example:443');
    vi.stubEnv('NOCODB_PRIVATE_HOSTS', '');
    await expect(
      authorizeDestination(new URL('https://noco.example'), false, async () => [
        { address: '127.0.0.1', family: 4 },
      ]),
    ).rejects.toThrow('LAN');
  });
  it('verifica tutti gli indirizzi e rileva DNS rebinding', async () => {
    vi.stubEnv('NOCODB_ALLOWED_HOSTS', 'noco.example:443');
    vi.stubEnv('NOCODB_PRIVATE_HOSTS', '');
    const resolve = vi
      .fn()
      .mockResolvedValueOnce([{ address: '8.8.8.8', family: 4 }])
      .mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }]);
    await expect(
      authorizeDestination(new URL('https://noco.example'), false, resolve),
    ).resolves.toHaveLength(1);
    await expect(
      authorizeDestination(new URL('https://noco.example'), false, resolve),
    ).rejects.toThrow();
  });
  it('consente loopback autorizzato', async () => {
    vi.stubEnv('NOCODB_ALLOWED_HOSTS', '127.0.0.1:8080');
    vi.stubEnv('NOCODB_PRIVATE_HOSTS', '127.0.0.1:8080');
    expect(await authorizeDestination(new URL('http://127.0.0.1:8080'), true)).toHaveLength(1);
  });
  it('blocca metadata cloud anche in allowlist', async () => {
    vi.stubEnv('NOCODB_ALLOWED_HOSTS', '169.254.169.254:80');
    vi.stubEnv('NOCODB_PRIVATE_HOSTS', '169.254.169.254:80');
    await expect(authorizeDestination(new URL('http://169.254.169.254'), true)).rejects.toThrow(
      'riservato',
    );
  });
  it.each(['http://100.100.100.200', 'http://[fd00:ec2::254]'])(
    'blocca altri metadata cloud: %s',
    async (url) => {
      const target = new URL(url);
      const allowed = target.hostname + ':80';
      vi.stubEnv('NOCODB_ALLOWED_HOSTS', allowed);
      vi.stubEnv('NOCODB_PRIVATE_HOSTS', allowed);
      await expect(authorizeDestination(target, true)).rejects.toThrow('riservato');
    },
  );
  it('blocca IPv4 mappato in IPv6 senza autorizzazione privata', async () => {
    vi.stubEnv('NOCODB_ALLOWED_HOSTS', '[::ffff:7f00:1]:80');
    vi.stubEnv('NOCODB_PRIVATE_HOSTS', '');
    await expect(authorizeDestination(new URL('http://[::ffff:127.0.0.1]'), true)).rejects.toThrow(
      'LAN',
    );
  });
});
describe('Token e richieste', () => {
  it('cifra con nonce casuale e verifica autenticità', () => {
    const a = encrypt('secret'),
      b = encrypt('secret');
    expect(a).not.toBe(b);
    expect(a).not.toContain('secret');
    expect(decrypt(a)).toBe('secret');
    const parts = a.split('.');
    parts[2] = Buffer.from('tampered').toString('base64');
    expect(() => decrypt(parts.join('.'))).toThrow();
  });
  it('impedisce salvataggio senza chiave', () => {
    vi.stubEnv('ENCRYPTION_KEY', '');
    expect(() => encrypt('secret')).toThrow('ENCRYPTION_KEY');
  });
  it('blocca CSRF', () => {
    expect(() =>
      checkOrigin(
        new Request('http://localhost/api/test', {
          method: 'POST',
          headers: { origin: 'https://evil.example' },
        }),
      ),
    ).toThrow('Origine');
  });
  it('valida upload', () => {
    expect(() => validateFile(new File(['ok'], 'test.txt', { type: 'text/plain' }))).not.toThrow();
    expect(() => validateFile(new File(['x'], 'bad.html', { type: 'text/html' }))).toThrow('Tipo');
    expect(() =>
      validateFile(
        new File([new Uint8Array(11 * 1024 * 1024)], 'big.pdf', { type: 'application/pdf' }),
      ),
    ).toThrow('10 MB');
  });
  it('neutralizza formule CSV', () => expect(csvCell('=CMD()')).toBe('"\'=CMD()"'));
  it('rifiuta scrittura campi calcolati', () =>
    expect(() =>
      validateFields({ Totale: 20 }, [
        {
          id: 'c',
          title: 'Totale',
          type: 'Formula',
          primary: false,
          required: false,
          options: [],
          readOnly: true,
        },
      ]),
    ).toThrow('sola lettura'));
  it('rispetta il flag readonly restituito dai metadati NocoDB', () => {
    const c = column({
      id: 'c-readonly',
      title: 'Riservato',
      uidt: 'SingleLineText',
      readonly: true,
    });
    expect(() => validateFields({ Riservato: 'modifica' }, [c])).toThrow('sola lettura');
  });
  it('serializza filtri v3 con valori quotati', () =>
    expect(
      buildWhere([{ field: 'Titolo', operator: 'eq', value: 'a,b' }], 'and', 'v3', [
        {
          id: 'c1',
          title: 'Titolo',
          type: 'SingleLineText',
          primary: false,
          required: false,
          options: [],
          readOnly: false,
        },
      ]),
    ).toBe('(c1,eq,"a,b")'));
});
