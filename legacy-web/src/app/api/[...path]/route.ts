import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { failure, publicConnection } from '@/lib/api';
import { AppError } from '@/lib/errors';
import {
  checkOrigin,
  requireSession,
  rateLimit,
  login,
  sessionCookie,
  cookieToken,
} from '@/lib/security/auth';
import { limitedBytes, limitedForm } from '@/lib/security/body';
import { encrypt, sessionHash } from '@/lib/security/crypto';
import { authorizeDestination } from '@/lib/security/network';
import { connectionSchema } from '@/lib/validations/connection';
import { querySchema, rowSchema, validateFields } from '@/lib/validations/records';
import { featureCapability, rememberDenied, type Feature } from '@/lib/nocodb/capabilities';
import { streamExport } from '@/lib/nocodb/export';
import { adapter } from '@/lib/nocodb/service';
import { object } from '@/lib/nocodb/normalize';
import { send } from '@/lib/nocodb/transport';
import { validateFile } from '@/lib/files';
import type { Profile, Query, Row } from '@/lib/nocodb/types';
import ExcelJS from 'exceljs';
import Papa from 'papaparse';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const ident = z
  .string()
  .regex(/^[a-zA-Z0-9_-]+$/)
  .max(150);
async function json(req: Request) {
  const bytes = await limitedBytes(req, 2 * 1024 * 1024);
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new AppError(400, 'JSON non valido.');
  }
}
function query(url: URL): Query {
  const raw = Object.fromEntries(url.searchParams);
  return querySchema.parse({ ...raw, sort: raw.sort ? JSON.parse(raw.sort) : undefined });
}
async function dispatch(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  let profile: Profile | undefined;
  let observed: { scope: string; feature: Feature } | undefined;
  try {
    const path = (await params).path,
      method = req.method,
      url = new URL(req.url);
    if (path.join('/') === 'health' && method === 'GET') {
      await db.$queryRaw`SELECT 1`;
      return NextResponse.json({ status: 'ok' });
    }
    checkOrigin(req);
    if (path.join('/') === 'auth/login' && method === 'POST') {
      rateLimit('login-global', 20);
      const b = z
        .object({ username: z.string().max(100), password: z.string().max(200) })
        .parse(await json(req));
      const token = await login(b.username, b.password);
      return NextResponse.json({ ok: true }, { headers: { 'set-cookie': sessionCookie(token) } });
    }
    await requireSession(req);
    if (path.join('/') === 'auth/session') {
      if (method === 'DELETE') {
        const token = cookieToken(req);
        if (token) await db.session.deleteMany({ where: { id: sessionHash(token) } });
        return NextResponse.json({ ok: true }, { headers: { 'set-cookie': sessionCookie('', 0) } });
      }
      return NextResponse.json({ username: process.env.ADMIN_USERNAME ?? 'admin' });
    }
    if (path[0] === 'settings') {
      if (method === 'GET') {
        const prefs = await db.preference.findMany();
        return NextResponse.json({
          preferences: Object.fromEntries(prefs.map((p) => [p.key, JSON.parse(p.value)])),
          security: {
            encryptionConfigured: !!process.env.ENCRYPTION_KEY,
            secureCookie: process.env.COOKIE_SECURE === 'true',
            allowedHosts: (process.env.NOCODB_ALLOWED_HOSTS ?? '').split(',').filter(Boolean),
            privateHosts: (process.env.NOCODB_PRIVATE_HOSTS ?? '').split(',').filter(Boolean),
            logLevel: process.env.LOG_LEVEL ?? 'error',
          },
          version: '1.0.0',
        });
      }
      if (method === 'PUT') {
        const b = z
          .object({
            key: z
              .string()
              .regex(/^[\w:.-]+$/)
              .max(300),
            value: z.unknown(),
          })
          .parse(await json(req));
        const val = JSON.stringify(b.value);
        if (!val || val.length > 100000) throw new AppError(400, 'Preferenza troppo grande.');
        await db.preference.upsert({
          where: { key: b.key },
          create: { key: b.key, value: val },
          update: { value: val },
        });
        return NextResponse.json({ ok: true });
      }
    }
    if (path[0] === 'errors' && method === 'GET')
      return NextResponse.json(
        await db.syncError.findMany({ take: 20, orderBy: { createdAt: 'desc' } }),
      );
    if (path[0] === 'import-preview' && method === 'POST') {
      const f = await limitedForm(req),
        file = f.get('file');
      if (!(file instanceof File)) throw new AppError(400, 'Seleziona un file.');
      validateFile(file);
      let rows: Record<string, unknown>[] = [];
      if (file.name.endsWith('.csv')) {
        const parsed = Papa.parse<Record<string, unknown>>(await file.text(), {
          header: true,
          skipEmptyLines: true,
        });
        if (parsed.errors.length)
          throw new AppError(400, 'CSV non valido: ' + parsed.errors[0].message);
        rows = parsed.data;
      } else if (file.name.endsWith('.json')) {
        rows = z.array(z.record(z.string(), z.unknown())).parse(JSON.parse(await file.text()));
      } else if (file.name.endsWith('.xlsx')) {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(await file.arrayBuffer());
        const ws = wb.worksheets[0];
        if (!ws) throw new AppError(400, 'Cartella Excel vuota.');
        const headers: string[] = [];
        ws.getRow(1).eachCell((c, n) => (headers[n - 1] = c.text));
        ws.eachRow((r, n) => {
          if (n === 1) return;
          const obj: Record<string, unknown> = {};
          headers.forEach((h, i) => {
            obj[h] = r.getCell(i + 1).value;
          });
          rows.push(obj);
        });
      } else throw new AppError(400, 'Usa CSV, JSON o XLSX.');
      if (rows.length > 5000) throw new AppError(400, 'Importa al massimo 5.000 record per file.');
      return NextResponse.json({ rows, columns: Object.keys(rows[0] ?? {}), total: rows.length });
    }
    if (path[0] !== 'connections') throw new AppError(404, 'Risorsa non trovata.');
    if (path.length === 1) {
      if (method === 'GET')
        return NextResponse.json(
          (await db.connection.findMany({ orderBy: { createdAt: 'asc' } })).map(publicConnection),
        );
      if (method === 'POST') {
        const input = connectionSchema.parse(await json(req));
        if (!input.token) throw new AppError(400, 'Inserisci un API Token.');
        await authorizeDestination(new URL(input.url), input.allowHttp);
        const { token, ...data } = input;
        const result = await db.connection.create({
          data: { ...data, url: data.url.replace(/\/$/, ''), encryptedToken: encrypt(token) },
        });
        return NextResponse.json(publicConnection(result), { status: 201 });
      }
    }
    if (path[1] === 'test' && method === 'POST') {
      const raw = object(await json(req)),
        input = connectionSchema.parse(raw);
      await authorizeDestination(new URL(input.url), input.allowHttp);
      let encryptedToken = input.token ? encrypt(input.token) : '';
      if (!encryptedToken && raw.existingId) {
        const existing = await db.connection.findUnique({
          where: { id: ident.parse(raw.existingId) },
        });
        encryptedToken = existing?.encryptedToken ?? '';
      }
      if (!encryptedToken) throw new AppError(400, 'Inserisci un API Token.');
      const candidate: Profile = { ...input, id: 'transient', encryptedToken };
      const testAdapter = await adapter(candidate);
      await testAdapter.probe(input.baseId);
      return NextResponse.json({ ok: true, version: testAdapter.version });
    }
    const connectionId = ident.parse(path[1]);
    profile = (await db.connection.findUnique({ where: { id: connectionId } })) ?? undefined;
    if (!profile) throw new AppError(404, 'Connessione non trovata.');
    if (path.length === 2) {
      if (method === 'GET') return NextResponse.json(publicConnection(profile));
      if (method === 'DELETE') {
        await db.connection.delete({ where: { id: connectionId } });
        return NextResponse.json({ ok: true });
      }
      if (method === 'PUT') {
        const input = connectionSchema.parse(await json(req));
        await authorizeDestination(new URL(input.url), input.allowHttp);
        const { token, ...data } = input;
        const updated = await db.connection.update({
          where: { id: connectionId },
          data: {
            ...data,
            detectedVersion: null,
            ...(token ? { encryptedToken: encrypt(token) } : {}),
          },
        });
        return NextResponse.json(publicConnection(updated));
      }
    }
    if (path[2] === 'duplicate' && method === 'POST') {
      const original = await db.connection.findUniqueOrThrow({ where: { id: connectionId } });
      const { id: _id, createdAt: _created, updatedAt: _updated, ...data } = original;
      void _id;
      void _created;
      void _updated;
      return NextResponse.json(
        publicConnection(
          await db.connection.create({ data: { ...data, name: data.name + ' (copia)' } }),
        ),
        { status: 201 },
      );
    }
    const a = await adapter(profile);
    if (path[2] === 'test' && method === 'POST') {
      await a.probe(profile.baseId);
      await db.connection.update({
        where: { id: connectionId },
        data: { detectedVersion: a.version },
      });
      return NextResponse.json({ ok: true, version: a.version });
    }
    if (path[2] === 'bases' && path.length === 3 && method === 'GET') {
      if (profile.baseId) {
        const all = await a.tables(profile.baseId);
        void all;
        return NextResponse.json([{ id: profile.baseId, title: profile.baseId }]);
      }
      return NextResponse.json(await a.bases());
    }
    if (path[2] !== 'bases' || !path[3] || path[4] !== 'tables')
      throw new AppError(404, 'Operazione non disponibile.');
    const base = ident.parse(path[3]),
      tableId = path[5] ? ident.parse(path[5]) : '';
    const writing = !['GET', 'HEAD'].includes(method);
    const scope = `${connectionId}:${base}:${tableId}`;
    if (writing)
      observed = {
        scope,
        feature:
          path[6] === 'upload'
            ? 'attachments'
            : path[6] === 'links'
              ? 'relations'
              : path[6] === 'schema' || path.length <= 6
                ? 'schema'
                : 'write',
      };
    if (writing && profile.readOnly)
      throw new AppError(403, 'Questa connessione è in modalità sola lettura.');
    if (path.length === 5 && method === 'GET') return NextResponse.json(await a.tables(base));
    if (
      path[6] === 'schema' ||
      (path.length === 5 && method === 'POST') ||
      (path.length === 6 && ['PATCH', 'DELETE'].includes(method))
    ) {
      const b = method === 'DELETE' ? {} : object(await json(req));
      const kind = path[6] === 'schema' ? 'field' : 'table';
      const title = b.title ? z.string().min(1).max(100).parse(b.title) : undefined;
      const type = b.type
        ? z
            .enum([
              'SingleLineText',
              'LongText',
              'Number',
              'Decimal',
              'Currency',
              'Percent',
              'Date',
              'DateTime',
              'Email',
              'URL',
              'PhoneNumber',
              'Checkbox',
              'JSON',
            ])
            .parse(b.type)
        : 'SingleLineText';
      const payload =
        kind === 'table'
          ? method === 'POST'
            ? a.version === 'v3'
              ? { title, fields: [{ title: 'Titolo', type: 'SingleLineText' }] }
              : {
                  title,
                  table_name: title,
                  columns: [
                    {
                      title: 'Titolo',
                      column_name: 'Titolo',
                      uidt: 'SingleLineText',
                      dt: 'varchar',
                    },
                  ],
                }
            : { title }
          : a.version === 'v3'
            ? method === 'PATCH'
              ? { title }
              : { title, type }
            : method === 'PATCH'
              ? { title }
              : { title, uidt: type, column_name: title };
      const fieldId = path[7] ? ident.parse(path[7]) : undefined;
      if (kind === 'field' && method !== 'POST' && !fieldId)
        throw new AppError(400, 'Campo mancante.');
      return NextResponse.json(await a.schema(base, tableId, kind, method, payload, fieldId));
    }
    if (path.length === 6 && method === 'GET')
      return NextResponse.json({ ...(await a.table(base, tableId)), apiVersion: a.version });
    if (path[6] === 'views' && method === 'GET') {
      try {
        return NextResponse.json({ views: await a.views(base, tableId), available: true });
      } catch (e) {
        if (e instanceof AppError && [403, 404, 501].includes(e.status))
          return NextResponse.json({ views: [], available: false, reason: e.message });
        throw e;
      }
    }
    if (path[6] === 'capabilities' && method === 'GET') {
      let views = { available: true, reason: undefined as string | undefined };
      try {
        await a.views(base, tableId);
      } catch (e) {
        if (e instanceof AppError && [403, 404, 501].includes(e.status))
          views = { available: false, reason: e.message };
        else throw e;
      }
      return NextResponse.json({
        views,
        write: featureCapability(scope, 'write', profile.readOnly),
        schema: featureCapability(scope, 'schema', profile.readOnly),
        relations: featureCapability(scope, 'relations', profile.readOnly),
        attachments: featureCapability(scope, 'attachments', profile.readOnly),
      });
    }

    if (path[6] === 'links') {
      const field = ident.parse(path[7]),
        record = z.string().max(500).parse(path[8]);
      const body =
        method === 'GET'
          ? []
          : z
              .array(z.union([z.string(), z.number()]))
              .min(1)
              .max(100)
              .parse(await json(req));
      return NextResponse.json(
        await a.links(
          base,
          tableId,
          field,
          record,
          method,
          body,
          Number(url.searchParams.get('page') ?? 1),
        ),
      );
    }
    if (path[6] === 'upload' && method === 'POST') {
      const form = await limitedForm(req),
        file = form.get('file');
      if (!(file instanceof File)) throw new AppError(400, 'File mancante.');
      validateFile(file);
      const field = ident.parse(form.get('fieldId')),
        record = z.string().max(500).parse(form.get('recordId'));
      const meta = await a.table(base, tableId);
      if (!meta.columns.some((c) => c.id === field && c.type === 'Attachment'))
        throw new AppError(400, 'Campo allegato non valido.');
      if (a.version === 'v3') {
        const bytes = Buffer.from(await file.arrayBuffer());
        return NextResponse.json(
          await a.call(
            `${a.path(base, tableId)}/${encodeURIComponent(record)}/fields/${field}/upload`,
            'POST',
            { contentType: file.type, file: bytes.toString('base64'), filename: file.name },
          ),
        );
      }
      const data = new FormData();
      data.append('file', file);
      return NextResponse.json(await send(profile, '/api/v2/storage/upload', 'POST', data));
    }
    if (path[6] === 'attachment' && method === 'GET') {
      const record = z.string().max(500).parse(url.searchParams.get('record')),
        field = z.string().max(255).parse(url.searchParams.get('field')),
        index = z.coerce.number().int().min(0).parse(url.searchParams.get('index'));
      const raw = await a.call(`${a.path(base, tableId)}/${encodeURIComponent(record)}`);
      const o = object(raw),
        fields = a.version === 'v3' ? object(o.fields) : o;
      const attachments = z.array(z.record(z.string(), z.unknown())).parse(fields[field]);
      const file = attachments[index];
      if (!file) throw new AppError(404, 'Allegato non trovato.');
      const location = String(file.signedUrl ?? file.url ?? file.path ?? '');
      const target = new URL(location, profile.url);
      if (target.origin !== new URL(profile.url).origin)
        throw new AppError(
          403,
          'Allegato esterno: il proxy consente solo file sull’istanza NocoDB configurata.',
        );
      if (!/\/(download|dltemp|nc\/uploads)\//.test(target.pathname))
        throw new AppError(403, 'Percorso allegato non consentito.');
      const prefix = new URL(profile.url).pathname.replace(/\/$/, '');
      if (prefix && !target.pathname.startsWith(prefix + '/'))
        throw new AppError(403, 'Allegato fuori dal percorso dell’istanza.');
      const binary = (await send(
        profile,
        target.pathname.slice(prefix.length) + target.search,
        'GET',
        undefined,
        true,
      )) as { stream: ReadableStream<Uint8Array>; contentType: string };
      return new Response(binary.stream, {
        headers: {
          'content-type': binary.contentType,
          'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(String(file.title ?? 'allegato'))}`,
          'cache-control': 'private, no-store',
        },
      });
    }
    const meta = await a.table(base, tableId),
      pk = meta.columns.filter((c) => c.primary);
    if (a.version === 'v2' && pk.length !== 1 && writing)
      throw new AppError(
        422,
        'La scrittura v2 richiede una singola chiave primaria rilevata nei metadati.',
      );
    const primary = pk[0]?.title ?? 'Id';
    if (path[6] === 'export' && method === 'GET') {
      const format = z.enum(['csv', 'json', 'xlsx']).parse(url.searchParams.get('format') ?? 'csv'),
        q = query(url);
      const stream = streamExport({
        format,
        adapter: a,
        base,
        tableId,
        query: q,
        meta,
        primary,
        signal: req.signal,
      });
      return new Response(stream, {
        headers: {
          'content-type':
            format === 'csv'
              ? 'text/csv; charset=utf-8'
              : format === 'json'
                ? 'application/json'
                : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'content-disposition': `attachment; filename="export.${format}"`,
          'cache-control': 'no-store',
        },
      });
    }
    if (path[6] === 'records') {
      if (method === 'GET') {
        if (path[7]) {
          const raw = object(
            await a.call(`${a.path(base, tableId)}/${encodeURIComponent(path[7])}`),
          );
          return NextResponse.json(a.version === 'v3' ? raw : { id: raw[primary], fields: raw });
        }
        return NextResponse.json(await a.records(base, tableId, query(url), primary));
      }
      if (['POST', 'PATCH', 'DELETE'].includes(method)) {
        const b = z
          .object({
            records: z.array(rowSchema).min(1).max(10),
            original: z.record(z.string(), z.unknown()).optional(),
          })
          .parse(await json(req));
        if (method === 'PATCH' && b.original && b.records.length === 1) {
          const raw = object(
            await a.call(`${a.path(base, tableId)}/${encodeURIComponent(String(b.records[0].id))}`),
          );
          const fields = a.version === 'v3' ? object(raw.fields) : raw;
          for (const k of Object.keys(b.records[0].fields))
            if (JSON.stringify(fields[k] ?? null) !== JSON.stringify(b.original[k] ?? null))
              throw new AppError(
                409,
                'Il campo è stato modificato da un altro client. Ricarica il record.',
              );
        }
        const rows: Row[] = b.records.map((r) => {
          const fields =
            method === 'DELETE' ? {} : validateFields(r.fields, meta.columns, method === 'POST');
          if (a.version === 'v2')
            for (const c of meta.columns)
              if (c.type === 'MultiSelect' && Array.isArray(fields[c.title]))
                fields[c.title] = (fields[c.title] as string[]).join(',');
          return { ...r, fields };
        });
        return NextResponse.json(await a.write(base, tableId, method, rows, primary));
      }
    }
    throw new AppError(404, 'Operazione non disponibile.');
  } catch (error) {
    if (
      observed &&
      error instanceof AppError &&
      error.code === 'UPSTREAM' &&
      [403, 405, 501].includes(error.status)
    )
      rememberDenied(observed.scope, observed.feature, error.message);
    if (profile && error instanceof AppError && error.status >= 400) {
      await db.syncError
        .create({ data: { connectionId: profile.id, message: error.message } })
        .catch(() => {});
      await db.syncError
        .deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 7 * 86400000) } } })
        .catch(() => {});
    }
    return failure(error);
  }
}
export {
  dispatch as GET,
  dispatch as POST,
  dispatch as PUT,
  dispatch as PATCH,
  dispatch as DELETE,
};
