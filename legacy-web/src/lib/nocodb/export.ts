import { PassThrough, Readable } from 'node:stream';
import { once } from 'node:events';
import ExcelJS from 'exceljs';
import { csvCell } from '../files';
import type { Query, TableMeta, Row } from './types';
import type { V2Adapter } from './v2';
import type { V3Adapter } from './v3';
type ExportOptions = {
  format: 'csv' | 'json' | 'xlsx';
  adapter: V2Adapter | V3Adapter;
  base: string;
  tableId: string;
  query: Query;
  meta: TableMeta;
  primary: string;
  signal: AbortSignal;
};
async function* records(options: ExportOptions): AsyncGenerator<Row> {
  let current: Query = { ...options.query, page: 1, offset: 0 };
  for (;;) {
    if (options.signal.aborted) return;
    const page = await options.adapter.records(
      options.base,
      options.tableId,
      current,
      options.primary,
    );
    for (const row of page.records) yield row;
    if (!page.hasNext) return;
    current = { ...current, page: page.nextPage ?? current.page + 1, offset: page.nextOffset };
  }
}
export function streamExport(options: ExportOptions): ReadableStream<Uint8Array> {
  if (options.format !== 'xlsx') {
    async function* chunks() {
      yield Buffer.from(
        options.format === 'json'
          ? '['
          : options.meta.columns.map((c) => csvCell(c.title)).join(',') + '\r\n',
      );
      let first = true;
      for await (const row of records(options)) {
        yield Buffer.from(
          options.format === 'json'
            ? (first ? '' : ',') + JSON.stringify(row.fields)
            : options.meta.columns.map((c) => csvCell(row.fields[c.title])).join(',') + '\r\n',
        );
        first = false;
      }
      if (options.format === 'json') yield Buffer.from(']');
    }
    return Readable.toWeb(Readable.from(chunks(), { objectMode: false, highWaterMark: 65536 }), {
      strategy: { highWaterMark: 65536, size: (chunk: Uint8Array) => chunk.byteLength },
    }) as ReadableStream<Uint8Array>;
  }
  const output = new PassThrough({ highWaterMark: 65536 });
  const stream = Readable.toWeb(output, {
    strategy: { highWaterMark: 65536, size: (chunk: Uint8Array) => chunk.byteLength },
  }) as ReadableStream<Uint8Array>;
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: output,
    useStyles: false,
    useSharedStrings: false,
  });
  const worksheet = workbook.addWorksheet('Record');
  worksheet.columns = options.meta.columns.map((c) => ({ header: c.title, key: c.title }));
  void (async () => {
    try {
      for await (const row of records(options)) {
        if (output.destroyed) return;
        worksheet
          .addRow(
            Object.fromEntries(
              Object.entries(row.fields).map(([k, v]) => [
                k,
                typeof v === 'object' ? JSON.stringify(v) : v,
              ]),
            ),
          )
          .commit();
        if (output.writableNeedDrain) await once(output, 'drain');
      }
      worksheet.commit();
      await workbook.commit();
    } catch (error) {
      output.destroy(error instanceof Error ? error : new Error('Esportazione non riuscita.'));
    }
  })();
  return stream;
}
