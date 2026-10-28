import { z } from 'zod';
import type { Column } from '../nocodb/types';
import { AppError } from '../errors';
export const rowSchema = z.object({
  id: z.union([z.string().max(500), z.number()]).default(''),
  fields: z.record(z.string().max(255), z.unknown()),
});
export const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  offset: z.coerce.number().int().min(0).optional(),
  where: z.string().max(10000).optional(),
  sort: z
    .array(z.object({ field: z.string().max(255), direction: z.enum(['asc', 'desc']) }))
    .max(10)
    .optional(),
  viewId: z
    .string()
    .regex(/^[\w-]+$/)
    .optional(),
});
export function validateFields(
  fields: Record<string, unknown>,
  columns: Column[],
  creating = false,
) {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    const c = columns.find((c) => c.title === key);
    if (!c) throw new AppError(400, `Campo sconosciuto: ${key}`);
    if (c.primary && !creating)
      throw new AppError(403, `La chiave primaria ${key} non è modificabile.`);
    if (c.readOnly) throw new AppError(403, `Il campo ${key} è in sola lettura.`);
    let schema: z.ZodType = z.unknown();
    if (['Number', 'Decimal', 'Currency', 'Percent', 'Rating', 'Year', 'Duration'].includes(c.type))
      schema = z.number().finite();
    else if (c.type === 'Checkbox') schema = z.boolean();
    else if (c.type === 'Email') schema = z.email();
    else if (c.type === 'URL') schema = z.url();
    else if (c.type === 'Date') schema = z.iso.date();
    else if (
      [
        'SingleLineText',
        'LongText',
        'PhoneNumber',
        'SingleSelect',
        'Date',
        'DateTime',
        'Time',
      ].includes(c.type)
    )
      schema = z.string().max(1000000);
    else if (c.type === 'MultiSelect') schema = z.union([z.array(z.string()), z.string()]);
    if (value === null) {
      if (c.required) throw new AppError(400, `${key}: valore obbligatorio.`);
      result[key] = null;
      continue;
    }
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw new AppError(400, `Valore non valido per ${key}.`);
    if (c.type === 'SingleSelect' && c.options.length && !c.options.includes(String(value)))
      throw new AppError(400, `Opzione non valida per ${key}.`);
    if (['Date', 'DateTime'].includes(c.type) && Number.isNaN(Date.parse(String(value))))
      throw new AppError(400, `Data non valida per ${key}.`);
    if (c.type === 'MultiSelect' && c.options.length) {
      const selected = Array.isArray(value) ? value : String(value).split(',');
      if (selected.some((v) => !c.options.includes(String(v))))
        throw new AppError(400, `Opzione non valida per ${key}.`);
    }
    if (['Links', 'LinkToAnotherRecord', 'Lookup', 'Rollup'].includes(c.type))
      throw new AppError(400, 'Usa l’editor delle relazioni per modificare i collegamenti.');
    result[key] = parsed.data;
  }
  if (creating)
    for (const c of columns)
      if (c.required && !c.readOnly && result[c.title] === null)
        throw new AppError(400, `${c.title}: valore obbligatorio.`);
  return result;
}
