import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { hash } from 'bcryptjs';
import { startMock } from './mock-nocodb';
import { adapter } from '../src/lib/nocodb/service';
import { transport } from '../src/lib/nocodb/transport';
import { encrypt, decrypt } from '../src/lib/security/crypto';
import { db } from '../src/lib/db';
import { GET, POST, PUT, PATCH, DELETE } from '../src/app/api/[...path]/route';
import type { Profile } from '../src/lib/nocodb/types';
import ExcelJS from 'exceljs';
let mock: Awaited<ReturnType<typeof startMock>>,
  v2: Awaited<ReturnType<typeof startMock>>,
  cookie = '';
let connectionId = '';
function profile(url: string, token = 'ok'): Profile {
  return {
    id: 'test',
    url,
    encryptedToken: encrypt(token),
    allowHttp: true,
    readOnly: false,
    timeout: 1000,
    retries: 0,
    apiVersion: 'auto',
    baseId: '',
  };
}
async function request(path: string, method = 'GET', body?: unknown, session = true) {
  const req = new Request('http://localhost:3000/api/' + path, {
    method,
    headers: {
      origin: 'http://localhost:3000',
      ...(session ? { cookie } : {}),
      ...(body instanceof FormData ? {} : body ? { 'content-type': 'application/json' } : {}),
    },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const methods = { GET, POST, PUT, PATCH, DELETE };
  return methods[method as keyof typeof methods](req, {
    params: Promise.resolve({ path: path.split('/') }),
  });
}
beforeAll(async () => {
  mock = await startMock({ cap: 2 });
  v2 = await startMock({ version: 'v2', cap: 2 });
  const destinations = [new URL(mock.url).host, new URL(v2.url).host].join(',');
  process.env.NOCODB_ALLOWED_HOSTS = destinations;
  process.env.NOCODB_PRIVATE_HOSTS = destinations;
  process.env.ADMIN_PASSWORD_HASH = await hash('test-password-only', 4);
  await db.session.deleteMany();
  await db.connection.deleteMany();
  const login = await request(
    'auth/login',
    'POST',
    { username: 'admin', password: 'test-password-only' },
    false,
  );
  expect(login.status).toBe(200);
  cookie = login.headers.get('set-cookie')!.split(';')[0];
});
afterAll(async () => {
  await Promise.all([mock.close(), v2.close()]);
  await db.$disconnect();
});
describe('Adapter ufficiali e rete reale mock', () => {
  it('rileva v3 e normalizza metadati', async () => {
    const a = await adapter(profile(mock.url));
    expect(a.version).toBe('v3');
    expect((await a.bases())[0].id).toBe('pbase');
    expect(
      (await a.table('pbase', 'mtable')).columns.find((c) => c.title === 'Stato')?.options,
    ).toEqual(['Attivo', 'In attesa']);
  });
  it('fallback v2 solo su 404, non 401/403', async () => {
    expect((await adapter(profile(v2.url))).version).toBe('v2');
    for (const token of ['bad', 'forbidden']) {
      const before = mock.requests.length;
      await expect(adapter(profile(mock.url, token))).rejects.toThrow(
        token === 'bad' ? 'Token' : 'Permessi',
      );
      expect(mock.requests.slice(before).every((r) => r.path.startsWith('/api/v3'))).toBe(true);
    }
  });
  it('segue paginazione v3 senza usare URL arbitrari', async () => {
    const a = await adapter(profile(mock.url));
    const first = await a.records('pbase', 'mtable', { page: 1, pageSize: 25 });
    expect(first.records).toHaveLength(2);
    expect(first.pageSize).toBe(2);
    expect(first.nextPage).toBe(2);
    const second = await a.records('pbase', 'mtable', {
      page: first.nextPage!,
      pageSize: first.pageSize,
    });
    expect(second.records[0].id).toBe(3);
    expect(second.hasNext).toBe(false);
  });
  it('rispetta limite effettivo nella paginazione v2', async () => {
    const a = await adapter(profile(v2.url));
    const first = await a.records('pbase', 'mtable', { page: 1, pageSize: 25 });
    expect(first.nextOffset).toBe(2);
    const second = await a.records('pbase', 'mtable', {
      page: 2,
      pageSize: 25,
      offset: first.nextOffset,
    });
    expect(second.records.map((r) => r.id)).toEqual([3]);
  });
  it('scrive CRUD v2 con la chiave primaria effettiva', async () => {
    const a = await adapter(profile(v2.url));
    const created = (await a.write(
      'pbase',
      'mtable',
      'POST',
      [{ id: '', fields: { Titolo: 'V2 test', Numero: 4 } }],
      'Id',
    )) as { Id: number }[];
    const id = created[0].Id;
    await a.write('pbase', 'mtable', 'PATCH', [{ id, fields: { Numero: 8 } }], 'Id');
    expect(
      ((await a.call(a.path('pbase', 'mtable') + '/' + id)) as { Numero: number }).Numero,
    ).toBe(8);
    await a.write('pbase', 'mtable', 'DELETE', [{ id, fields: {} }], 'Id');
    await expect(a.call(a.path('pbase', 'mtable') + '/' + id)).rejects.toThrow('non trovata');
  });
  it('rinomina il titolo v2 conservando il nome fisico richiesto da NocoDB', async () => {
    const a = await adapter(profile(v2.url));
    await expect(
      a.schema('pbase', 'mtable', 'table', 'PATCH', { title: 'Titolo aggiornato' }),
    ).resolves.toEqual({ ok: true });
    expect(v2.requests.at(-1)?.body).toEqual({
      title: 'Titolo aggiornato',
      table_name: 'projects',
    });
  });
  it('blocca redirect senza seguire metadata cloud', async () => {
    await expect(
      transport(profile(mock.url, 'redirect'))('/api/v3/meta/workspaces'),
    ).rejects.toThrow('Redirect');
  });
  it('ritenta letture ma non scritture', async () => {
    mock.fail(503);
    const p = { ...profile(mock.url), retries: 1 };
    let before = mock.requests.length;
    await expect(transport(p)('/read')).rejects.toThrow();
    expect(mock.requests.length - before).toBe(2);
    before = mock.requests.length;
    await expect(transport(p)('/write', 'POST', {})).rejects.toThrow();
    expect(mock.requests.length - before).toBe(1);
    mock.fail(0);
  });
  it('gestisce timeout senza esporre token', async () => {
    mock.delay(1200);
    await expect(transport(profile(mock.url))('/slow')).rejects.toThrow(/Timeout|raggiungibile/);
    mock.delay(0);
  });
});
describe('API applicativa autenticata + SQLite + mock NocoDB', () => {
  it('protegge API senza sessione', async () =>
    expect((await request('connections', 'GET', undefined, false)).status).toBe(401));
  it('rifiuta HTTP senza checkbox e salva autorizzazione esplicita', async () => {
    const data = { name: 'HTTP test', url: mock.url, token: 'ok' };
    const denied = await request('connections', 'POST', data);
    expect(denied.status).toBe(400);
    const saved = await request('connections', 'POST', { ...data, allowHttp: true });
    expect(saved.status).toBe(201);
    const body = await saved.json();
    connectionId = body.id;
    expect(body).not.toHaveProperty('encryptedToken');
    expect(body).not.toHaveProperty('token');
    expect(body.url).toBe(mock.url);
    const stored = (await db.connection.findUniqueOrThrow({ where: { id: body.id } }))
      .encryptedToken;
    expect(stored).not.toBe('ok');
    expect(decrypt(stored)).toBe('ok');
  });
  it('testa un profilo non salvato senza persistere il token', async () => {
    const before = await db.connection.count();
    const res = await request('connections/test', 'POST', {
      name: 'Transitorio',
      url: mock.url,
      token: 'transient-only',
      allowHttp: true,
    });
    expect(res.status).toBe(200);
    expect(await db.connection.count()).toBe(before);
    expect(JSON.stringify(await res.json())).not.toContain('transient-only');
  });
  it('testa connessione HTTP attraverso backend', async () => {
    const res = await request(`connections/${connectionId}/test`, 'POST');
    expect(res.status).toBe(200);
    expect((await res.json()).version).toBe('v3');
    expect(mock.requests.at(-1)?.token).toBe('ok');
  });
  it('naviga basi e tabelle', async () => {
    expect((await (await request(`connections/${connectionId}/bases`)).json())[0].id).toBe('pbase');
    expect(
      (await (await request(`connections/${connectionId}/bases/pbase/tables`)).json())[0].id,
    ).toBe('mtable');
  });
  it('crea, legge, aggiorna ed elimina un record', async () => {
    const root = `connections/${connectionId}/bases/pbase/tables/mtable/records`;
    let res = await request(root, 'POST', {
      records: [{ fields: { Titolo: 'Creato dal test', Numero: 7 } }],
    });
    expect(res.status).toBe(200);
    const id = (await res.json()).records[0].id;
    res = await request(root + '/' + id);
    expect((await res.json()).fields.Numero).toBe(7);
    res = await request(root, 'PATCH', {
      records: [{ id, fields: { Numero: 8 } }],
      original: { Numero: 7 },
    });
    expect(res.status).toBe(200);
    res = await request(root, 'PATCH', {
      records: [{ id, fields: { Numero: 9 } }],
      original: { Numero: 7 },
    });
    expect(res.status).toBe(409);
    res = await request(root, 'DELETE', { records: [{ id, fields: {} }] });
    expect(res.status).toBe(200);
    expect((await request(root + '/' + id)).status).toBe(404);
  });
  it('rifiuta campi read-only e tipi errati', async () => {
    const root = `connections/${connectionId}/bases/pbase/tables/mtable/records`;
    expect(
      (await request(root, 'PATCH', { records: [{ id: 1, fields: { Id: 100 } }] })).status,
    ).toBe(403);
    expect(
      (await request(root, 'POST', { records: [{ fields: { Numero: 'invalid' } }] })).status,
    ).toBe(400);
  });
  it('esporta tutti i record in CSV, JSON e XLSX con paginazione', async () => {
    const root = `connections/${connectionId}/bases/pbase/tables/mtable/export`;
    let res: Response;
    // Request helper separates the route path from query parameters below.
    const exportRequest = async (format: string) => {
      const url = `http://localhost:3000/api/${root}?format=${format}`;
      return GET(new Request(url, { headers: { cookie } }), {
        params: Promise.resolve({ path: root.split('/') }),
      });
    };
    res = await exportRequest('csv');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('Gamma');
    res = await exportRequest('json');
    expect(await res.json()).toHaveLength(3);
    res = await exportRequest('xlsx');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await res.arrayBuffer());
    expect(wb.worksheets[0].rowCount).toBe(4);
  });
  it('carica file e scarica tramite backend', async () => {
    const root = `connections/${connectionId}/bases/pbase/tables/mtable`,
      f = new FormData();
    f.append('file', new File(['test'], 'test.txt', { type: 'text/plain' }));
    f.append('fieldId', 'cfiles');
    f.append('recordId', '1');
    expect((await request(root + '/upload', 'POST', f)).status).toBe(200);
    const res = await GET(
      new Request(`http://localhost:3000/api/${root}/attachment?record=1&field=File&index=0`, {
        headers: { cookie },
      }),
      { params: Promise.resolve({ path: (root + '/attachment').split('/') }) },
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('allegato di test');
  });
  it('upload v2 multipart attraverso il backend', async () => {
    const saved = await request('connections', 'POST', {
      name: 'V2 upload',
      url: v2.url,
      token: 'ok',
      allowHttp: true,
      apiVersion: 'v2',
    });
    const id = (await saved.json()).id;
    const form = new FormData();
    form.append('file', new File(['test v2'], 'v2.txt', { type: 'text/plain' }));
    form.append('fieldId', 'cfiles');
    form.append('recordId', '1');
    const res = await request(`connections/${id}/bases/pbase/tables/mtable/upload`, 'POST', form);
    expect(res.status).toBe(200);
    expect((await res.json())[0].title).toBe('test.txt');
    expect(v2.requests.at(-1)?.path).toBe('/api/v2/storage/upload');
  });
  it('collega e scollega record', async () => {
    const root = `connections/${connectionId}/bases/pbase/tables/mtable/links/crel/1`;
    expect((await request(root, 'POST', [2])).status).toBe(200);
    expect((await (await request(root)).json()).records).toHaveLength(1);
    expect((await request(root, 'DELETE', [2])).status).toBe(200);
    expect((await (await request(root)).json()).records).toHaveLength(0);
  });
  it('applica sola lettura nel backend', async () => {
    await db.connection.update({ where: { id: connectionId }, data: { readOnly: true } });
    const root = `connections/${connectionId}/bases/pbase/tables/mtable`;
    for (const [path, method] of [
      [root + '/records', 'POST'],
      [root + '/records', 'PATCH'],
      [root + '/records', 'DELETE'],
      [root + '/upload', 'POST'],
      [root + '/schema', 'POST'],
      [root + '/links/crel/1', 'POST'],
    ])
      expect(
        (await request(path, method, { records: [{ fields: { Titolo: 'NO' } }] })).status,
      ).toBe(403);
    await db.connection.update({ where: { id: connectionId }, data: { readOnly: false } });
  });
  it('prepara anteprima CSV senza scrivere su NocoDB', async () => {
    const before = mock.requests.length,
      f = new FormData();
    f.append('file', new File(['Titolo,Numero\nImportato,5'], 'data.csv', { type: 'text/csv' }));
    const res = await request('import-preview', 'POST', f);
    expect(res.status).toBe(200);
    expect((await res.json()).total).toBe(1);
    expect(mock.requests).toHaveLength(before);
  });
  it('duplica un profilo senza restituire credenziali', async () => {
    const res = await request(`connections/${connectionId}/duplicate`, 'POST');
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.id).not.toBe(connectionId);
    expect(data.name).toContain('copia');
    expect(data).not.toHaveProperty('encryptedToken');
  });
});
