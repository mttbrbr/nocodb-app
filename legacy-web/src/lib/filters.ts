import type { Column } from './nocodb/types';
export type Filter = {
  field: string;
  operator: 'eq' | 'neq' | 'like' | 'gt' | 'lt' | 'ge' | 'le' | 'blank' | 'notblank';
  value: string;
};
export function buildWhere(
  filters: Filter[],
  mode: 'and' | 'or',
  version: string,
  columns: Column[],
  search = '',
) {
  function clause(f: Filter) {
    const c = columns.find((c) => c.title === f.field);
    if (!c) return '';
    const field = version === 'v3' ? c.id : c.title;
    if (/[(),~]/.test(field))
      throw new Error('Il nome di questo campo non è compatibile con i filtri v2.');
    if (['blank', 'notblank'].includes(f.operator)) return `(${field},${f.operator})`;
    if (version !== 'v3' && /[(),~]/.test(f.value))
      throw new Error('Le API v2 non supportano virgole, parentesi e ~ in questo filtro.');
    const value = f.operator === 'like' ? `%${f.value}%` : f.value;
    return `(${field},${f.operator},${version === 'v3' ? JSON.stringify(value) : value})`;
  }
  let where = filters
    .map(clause)
    .filter(Boolean)
    .join('~' + mode);
  if (search) {
    const text = columns
      .filter((c) => ['SingleLineText', 'LongText', 'Email', 'PhoneNumber'].includes(c.type))
      .map((c) => clause({ field: c.title, operator: 'like', value: search }))
      .join('~or');
    if (text) where = where ? `(${where})~and(${text})` : text;
  }
  return where;
}
