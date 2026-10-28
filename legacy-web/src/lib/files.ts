import { AppError } from './errors';
export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const FILE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
];
export function validateFile(file: File) {
  if (!file.size || file.size > MAX_FILE_SIZE)
    throw new AppError(400, 'Il file deve essere compreso tra 1 byte e 10 MB.');
  if (!FILE_TYPES.includes(file.type)) throw new AppError(400, 'Tipo di file non consentito.');
}
export function csvCell(value: unknown) {
  let s = typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
  if (typeof value === 'string' && /^[=+@\-\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
