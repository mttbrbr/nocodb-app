import { AppError } from '../errors';
export async function limitedBytes(req: Request, max: number) {
  if (Number(req.headers.get('content-length') ?? 0) > max)
    throw new AppError(413, 'Richiesta troppo grande.');
  const reader = req.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new AppError(413, 'Richiesta troppo grande.');
    }
    chunks.push(value);
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    result.set(c, offset);
    offset += c.byteLength;
  }
  return result;
}
export async function limitedForm(req: Request) {
  const contentType = req.headers.get('content-type') ?? '';
  if (!contentType.startsWith('multipart/form-data;'))
    throw new AppError(400, 'Usa un upload multipart.');
  const bytes = await limitedBytes(req, 11 * 1024 * 1024);
  return new Response(bytes, { headers: { 'content-type': contentType } }).formData();
}
