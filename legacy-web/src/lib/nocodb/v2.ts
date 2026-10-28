import { AppError } from '../errors';
import type { Call } from './transport';
import { entity, list, object, rowV2, table } from './normalize';
import type { Query, Row, Page } from './types';
const id = encodeURIComponent;
export class V2Adapter {
  readonly version = 'v2' as const;
  constructor(public call: Call) {}
  async probe(baseId?: string) {
    if (baseId) await this.tables(baseId);
    else await this.call('/api/v2/meta/bases/');
  }
  async bases() {
    const result = [];
    let offset = 0;
    for (;;) {
      const raw = object(await this.call(`/api/v2/meta/bases/?limit=1000&offset=${offset}`));
      const items = list(raw).map(entity);
      result.push(...items);
      const info = raw.pageInfo ? object(raw.pageInfo) : undefined;
      offset += Number(info?.pageSize) || items.length;
      if (
        !info ||
        info.isLastPage === true ||
        !items.length ||
        (typeof info.totalRows === 'number' && offset >= info.totalRows)
      )
        break;
    }
    return result;
  }
  async tables(base: string) {
    return list(await this.call(`/api/v2/meta/bases/${id(base)}/tables`)).map(entity);
  }
  async table(base: string, t: string) {
    return table(await this.call(`/api/v2/meta/tables/${id(t)}`));
  }
  async views(base: string, t: string) {
    return list(await this.call(`/api/v2/meta/tables/${id(t)}/views`)).map(entity);
  }
  path(base: string, t: string) {
    return `/api/v2/tables/${id(t)}/records`;
  }
  async records(base: string, t: string, q: Query, pk = 'Id'): Promise<Page> {
    const p = new URLSearchParams({
      limit: String(q.pageSize),
      offset: String(q.offset ?? (q.page - 1) * q.pageSize),
    });
    if (q.where) p.set('where', q.where);
    if (q.sort?.length)
      p.set('sort', q.sort.map((s) => (s.direction === 'desc' ? '-' : '') + s.field).join(','));
    if (q.viewId) p.set('viewId', q.viewId);
    const o = object(await this.call(`${this.path(base, t)}?${p}`)),
      info = object(o.pageInfo ?? {});
    const records = list(o).map((v) => rowV2(v, pk));
    const size = Number(info.pageSize) || records.length || q.pageSize;
    return {
      records,
      hasNext: typeof info.isLastPage === 'boolean' ? !info.isLastPage : records.length === size,
      total: typeof info.totalRows === 'number' ? info.totalRows : undefined,
      page: q.page,
      pageSize: size,
      nextOffset: (q.offset ?? (q.page - 1) * q.pageSize) + size,
    };
  }
  async write(base: string, t: string, method: string, rows: Row[], pk = 'Id') {
    return this.call(
      this.path(base, t),
      method,
      rows.map((r) =>
        method === 'POST'
          ? r.fields
          : method === 'DELETE'
            ? { [pk]: r.id }
            : { ...r.fields, [pk]: r.id },
      ),
    );
  }
  linksPath(base: string, t: string, field: string, record: string) {
    return `/api/v2/tables/${id(t)}/links/${id(field)}/records/${id(record)}`;
  }
  async links(
    base: string,
    t: string,
    field: string,
    record: string,
    method = 'GET',
    ids: (string | number)[] = [],
    page = 1,
  ) {
    return this.call(
      this.linksPath(base, t, field, record) +
        (method === 'GET' ? `?limit=25&offset=${(page - 1) * 25}` : ''),
      method,
      method === 'GET' ? undefined : ids.map((Id) => ({ Id })),
    );
  }
  async schema(
    base: string,
    t: string,
    kind: 'table' | 'field',
    method: string,
    payload: Record<string, unknown>,
    field?: string,
  ) {
    const path =
      kind === 'table'
        ? method === 'POST'
          ? `/api/v2/meta/bases/${id(base)}/tables`
          : `/api/v2/meta/tables/${id(t)}`
        : method === 'POST'
          ? `/api/v2/meta/tables/${id(t)}/columns`
          : `/api/v2/meta/columns/${id(field!)}`;
    if (kind === 'table' && method === 'PATCH') {
      const current = object(await this.call(path));
      if (typeof current.table_name !== 'string')
        throw new AppError(422, 'Nome fisico della tabella non disponibile nei metadati v2.');
      payload = { ...payload, table_name: current.table_name };
    }
    return this.call(path, method, payload);
  }
}
