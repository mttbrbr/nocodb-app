import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
export type MockOptions = { version?: 'v2' | 'v3'; cap?: number };
export async function startMock(options: MockOptions = {}, port = 0) {
  const requests: { path: string; method: string; body: unknown; token: string | undefined }[] = [];
  const records = [
    {
      id: 1,
      fields: {
        Titolo: 'Alfa',
        Numero: 12,
        Stato: 'Attivo',
        Data: '2026-10-28',
        File: [] as unknown[],
      },
    },
    {
      id: 2,
      fields: {
        Titolo: 'Beta',
        Numero: 20,
        Stato: 'In attesa',
        Data: '2026-10-29',
        File: [] as unknown[],
      },
    },
    {
      id: 3,
      fields: {
        Titolo: 'Gamma',
        Numero: 30,
        Stato: 'Attivo',
        Data: '2026-10-30',
        File: [] as unknown[],
      },
    },
  ];
  let nextId = 4;
  let failStatus = 0,
    delay = 0;
  const fields = [
    { id: 'cid', title: 'Id', type: 'ID', uidt: 'ID', pk: true },
    { id: 'ctitle', title: 'Titolo', type: 'SingleLineText', uidt: 'SingleLineText' },
    { id: 'cnumber', title: 'Numero', type: 'Number', uidt: 'Number' },
    {
      id: 'cstatus',
      title: 'Stato',
      type: 'SingleSelect',
      uidt: 'SingleSelect',
      options: { choices: [{ title: 'Attivo' }, { title: 'In attesa' }] },
      colOptions: { options: [{ title: 'Attivo' }, { title: 'In attesa' }] },
    },
    { id: 'cdate', title: 'Data', type: 'Date', uidt: 'Date' },
    { id: 'cfiles', title: 'File', type: 'Attachment', uidt: 'Attachment' },
    {
      id: 'crel',
      title: 'Collegati',
      type: 'Links',
      uidt: 'Links',
      options: { related_table_id: 'mtable' },
      colOptions: { fk_related_model_id: 'mtable' },
    },
  ];
  const links = new Map<string, (string | number)[]>();
  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url!, 'http://localhost'),
      path = url.pathname,
      method = req.method!;
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(Buffer.from(c));
    const raw = Buffer.concat(chunks).toString();
    let body: unknown;
    try {
      body = raw ? JSON.parse(raw) : undefined;
    } catch {
      body = raw;
    }
    requests.push({
      path: req.url!,
      method,
      body,
      token: req.headers['xc-token'] as string | undefined,
    });
    function send(status: number, value: unknown) {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(value));
    }
    if (delay) await new Promise((r) => setTimeout(r, delay));
    if (failStatus) {
      send(failStatus, { error: 'mock' });
      return;
    }
    if (req.headers['xc-token'] === 'bad') {
      send(401, { error: 'invalid token' });
      return;
    }
    if (req.headers['xc-token'] === 'forbidden') {
      send(403, { error: 'forbidden' });
      return;
    }
    if (req.headers['xc-token'] === 'redirect') {
      res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' });
      res.end();
      return;
    }
    if (options.version === 'v2' && path.startsWith('/api/v3')) {
      send(404, {});
      return;
    }
    const v3 = path.startsWith('/api/v3');
    if (path === '/api/v3/meta/workspaces') {
      send(200, { list: [{ id: 'wwork', title: 'Workspace' }] });
      return;
    }
    if (path.endsWith('/bases') || path.endsWith('/bases/')) {
      send(200, { list: [{ id: 'pbase', title: 'Operazioni' }] });
      return;
    }
    if (path.includes('/meta/') && path.endsWith('/views')) {
      send(200, { list: [{ id: 'vgrid', title: 'Tutti i record' }] });
      return;
    }
    if (path.includes('/meta/') && path.endsWith('/tables') && method === 'GET') {
      send(200, { list: [{ id: 'mtable', title: 'Progetti' }] });
      return;
    }
    if (
      path.includes('/meta/') &&
      (path.endsWith('/mtable') || path.includes('/schema')) &&
      method === 'GET'
    ) {
      send(200, {
        id: 'mtable',
        title: 'Progetti',
        table_name: 'projects',
        ...(v3 ? { fields } : { columns: fields.map((f) => ({ ...f, type: undefined })) }),
      });
      return;
    }
    if (path.endsWith('/upload')) {
      if (v3) {
        const parts = path.split('/'),
          rid = parts[8];
        void rid;
        const r = records[0];
        r.fields.File.push({
          title: (body as { filename: string }).filename,
          size: 10,
          mimetype: 'text/plain',
          url: '/download/test.txt',
        });
        send(200, { records: [r] });
      } else
        send(200, [
          { title: 'test.txt', size: 10, mimetype: 'text/plain', url: '/download/test.txt' },
        ]);
      return;
    }
    if (path === '/download/test.txt') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('allegato di test');
      return;
    }
    if (path.includes('/links/')) {
      const key = path.split('/').pop()!;
      const ids = links.get(key) ?? [];
      if (method === 'POST') {
        for (const b of body as { id?: number; Id?: number }[]) ids.push(b.id ?? b.Id!);
        links.set(key, ids);
        send(200, true);
      } else if (method === 'DELETE') {
        const remove = (body as { id?: number; Id?: number }[]).map((b) => b.id ?? b.Id);
        links.set(
          key,
          ids.filter((id) => !remove.includes(Number(id))),
        );
        send(200, true);
      } else {
        const rows = records.filter((r) => ids.includes(r.id));
        send(
          200,
          v3
            ? { records: rows, next: null }
            : {
                list: rows.map((r) => ({ Id: r.id, ...r.fields })),
                pageInfo: { isLastPage: true },
              },
        );
      }
      return;
    }
    if (path.includes('/records')) {
      if (method === 'GET') {
        const last = path.split('/').pop();
        if (last !== 'records') {
          const row = records.find((r) => String(r.id) === last);
          if (!row) {
            send(404, {});
            return;
          }
          send(200, v3 ? row : { Id: row.id, ...row.fields });
          return;
        }
        let result = records;
        const where = url.searchParams.get('where');
        if (where?.includes('Alfa')) result = result.filter((r) => r.fields.Titolo === 'Alfa');
        const size = Math.min(
            Number(url.searchParams.get(v3 ? 'pageSize' : 'limit') ?? 25),
            options.cap ?? 200,
          ),
          page = Number(url.searchParams.get('page') ?? 1),
          offset = v3 ? (page - 1) * size : Number(url.searchParams.get('offset') ?? 0);
        const rows = result.slice(offset, offset + size);
        send(
          200,
          v3
            ? {
                records: rows,
                next:
                  offset + size < result.length
                    ? `http://localhost/api/v3/data/pbase/mtable/records?page=${page + 1}&pageSize=${size}`
                    : null,
                prev: page > 1 ? `?page=${page - 1}` : null,
              }
            : {
                list: rows.map((r) => ({ Id: r.id, ...r.fields })),
                pageInfo: {
                  totalRows: result.length,
                  pageSize: size,
                  isLastPage: offset + size >= result.length,
                },
              },
        );
        return;
      }
      const entries = Array.isArray(body) ? body : [body];
      const output = [];
      for (const b of entries as Record<string, unknown>[]) {
        if (method === 'POST') {
          const row = {
            id: nextId++,
            fields: (v3 ? b.fields : b) as (typeof records)[0]['fields'],
          };
          records.push(row);
          output.push(row);
        } else {
          const id = v3 ? b.id : b.Id,
            index = records.findIndex((r) => r.id === id);
          if (index < 0) {
            send(404, {});
            return;
          }
          if (method === 'DELETE') {
            records.splice(index, 1);
          } else {
            const values = v3 ? b.fields : { ...b };
            if (!v3) delete (values as Record<string, unknown>).Id;
            records[index].fields = { ...records[index].fields, ...(values as object) };
            output.push(records[index]);
          }
        }
      }
      send(200, v3 ? { records: output } : output.map((r) => ({ Id: r.id, ...r.fields })));
      return;
    }
    if (
      !v3 &&
      path === '/api/v2/meta/tables/mtable' &&
      method === 'PATCH' &&
      !(body as Record<string, unknown>).table_name
    ) {
      send(400, { error: 'Missing table_name' });
      return;
    }
    if (path.includes('/meta/') && method !== 'GET') {
      send(200, { ok: true });
      return;
    }
    send(404, { error: 'endpoint not mocked' });
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  return {
    server,
    url: `http://127.0.0.1:${address.port}`,
    requests,
    fail: (status: number) => {
      failStatus = status;
    },
    delay: (ms: number) => {
      delay = ms;
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((e) => (e ? reject(e) : resolve()));
      }),
  };
}
