import type { Call } from './transport';
import { entity, list, object, rowV3, table } from './normalize';
import type { Query, Row, Page, Entity } from './types';
const id = encodeURIComponent;
export class V3Adapter {
  readonly version = 'v3' as const;
  constructor(public call: Call) {}
  async probe(baseId?: string) {
    if (baseId) await this.tables(baseId);
    else await this.call('/api/v3/meta/workspaces');
  }
  async bases() {
    const workspaces = list(await this.call('/api/v3/meta/workspaces')).map(entity);
    const result: Entity[] = [];
    for (const w of workspaces) {
      const bases = list(await this.call(`/api/v3/meta/workspaces/${id(w.id)}/bases`)).map(entity);
      result.push(...bases);
    }
    return Array.from(new Map(result.map((b) => [b.id, b])).values());
  }
  async tables(base: string) {
    return list(await this.call(`/api/v3/meta/bases/${id(base)}/tables`)).map(entity);
  }
  async table(base: string, t: string) {
    return table(await this.call(`/api/v3/meta/bases/${id(base)}/tables/${id(t)}`));
  }
  async views(base: string, t: string) {
    return list(await this.call(`/api/v3/meta/bases/${id(base)}/tables/${id(t)}/views`)).map(
      entity,
    );
  }
  path(base: string, t: string) {
    return `/api/v3/data/${id(base)}/${id(t)}/records`;
  }
  async records(base: string, t: string, q: Query): Promise<Page> {
    const p = new URLSearchParams({ pageSize: String(q.pageSize), page: String(q.page) });
    if (q.where) p.set('where', q.where);
    if (q.sort?.length) p.set('sort', JSON.stringify(q.sort));
    if (q.viewId) p.set('viewId', q.viewId);
    const o = object(await this.call(`${this.path(base, t)}?${p}`));
    const next =
      typeof o.next === 'string' ? new URL(o.next, 'http://local').searchParams : undefined;
    return {
      records: list(o).map(rowV3),
      hasNext: !!o.next,
      nextPage: next ? Number(next.get('page') ?? q.page + 1) : undefined,
      page: q.page,
      pageSize: Number(next?.get('pageSize')) || q.pageSize,
    };
  }
  async write(base: string, t: string, method: string, rows: Row[]) {
    return this.call(
      this.path(base, t),
      method,
      rows.map((r) =>
        method === 'POST'
          ? { fields: r.fields }
          : method === 'DELETE'
            ? { id: r.id }
            : { id: r.id, fields: r.fields },
      ),
    );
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
      `/api/v3/data/${id(base)}/${id(t)}/links/${id(field)}/${id(record)}` +
        (method === 'GET' ? `?page=${page}&pageSize=25` : ''),
      method,
      method === 'GET' ? undefined : ids.map((id) => ({ id })),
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
    const root = `/api/v3/meta/bases/${id(base)}`;
    const path =
      kind === 'table'
        ? `${root}/tables${method === 'POST' ? '' : '/' + id(t)}`
        : method === 'POST'
          ? `${root}/tables/${id(t)}/fields`
          : `${root}/fields/${id(field!)}`;
    return this.call(path, method, payload);
  }
}
