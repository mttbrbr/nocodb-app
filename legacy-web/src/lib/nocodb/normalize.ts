import { AppError } from '../errors';
import type { Column, Entity, Row, TableMeta } from './types';
export type Obj = Record<string, unknown>;
export function object(value: unknown): Obj {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new AppError(502, 'Formato risposta NocoDB non riconosciuto.');
  return value as Obj;
}
export function list(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const o = object(value);
  for (const key of ['list', 'tables', 'bases', 'workspaces', 'fields', 'views', 'records'])
    if (Array.isArray(o[key])) return o[key] as unknown[];
  throw new AppError(502, 'Elenco NocoDB non riconosciuto.');
}
export function entity(value: unknown): Entity {
  const o = object(value);
  return {
    id: String(o.id),
    title: String(o.title ?? o.name ?? o.id),
    description: typeof o.description === 'string' ? o.description : undefined,
  };
}
export const computed = [
  'Formula',
  'Lookup',
  'Rollup',
  'AutoNumber',
  'CreatedTime',
  'LastModifiedTime',
  'CreatedBy',
  'LastModifiedBy',
  'CreatedAt',
  'UpdatedAt',
  'UpdatedBy',
  'Barcode',
  'QrCode',
  'Button',
  'ID',
];
export function column(value: unknown): Column {
  const o = object(value),
    opts = (o.options ?? o.colOptions ?? {}) as Obj;
  let options: unknown = opts.choices ?? opts.options ?? [];
  if (!Array.isArray(options)) options = [];
  return {
    ...entity(o),
    type: String(o.type ?? o.uidt ?? 'SingleLineText'),
    primary: Boolean(o.pk ?? o.primary_key) || o.type === 'ID',
    readOnly:
      Boolean(o.readonly ?? o.read_only) ||
      Boolean(o.ai ?? o.auto_increment) ||
      computed.includes(String(o.type ?? o.uidt)),
    required: Boolean(o.required ?? o.rqd),
    options: (options as unknown[]).map((v) =>
      typeof v === 'string' ? v : String((v as Obj).title ?? ''),
    ),
    relatedBaseId: typeof opts.related_base_id === 'string' ? opts.related_base_id : undefined,
    relatedTableId:
      typeof (opts.related_table_id ?? opts.fk_related_model_id) === 'string'
        ? String(opts.related_table_id ?? opts.fk_related_model_id)
        : undefined,
  };
}
export function table(value: unknown): TableMeta {
  const o = object(value);
  return { ...entity(o), columns: ((o.fields ?? o.columns ?? []) as unknown[]).map(column) };
}
export function rowV2(value: unknown, pk = 'Id'): Row {
  const o = object(value);
  return { id: (o[pk] ?? o.Id ?? o.id) as string | number, fields: o };
}
export function rowV3(value: unknown): Row {
  const o = object(value);
  return { id: o.id as string | number, fields: object(o.fields ?? {}) };
}
