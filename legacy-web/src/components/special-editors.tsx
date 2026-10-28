'use client';
import Image from 'next/image';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Upload, Trash2, Plus, Search, Link2, ArrowUpRight } from 'lucide-react';
import { toast } from 'sonner';
import { api, useUI } from '@/lib/client';
import type { Column, Row, Page, TableMeta } from '@/lib/nocodb/types';
import { buildWhere } from '@/lib/filters';
import { display } from '@/lib/utils';
import { Button } from './ui/button';
export function AttachmentEditor({
  column,
  record,
  root,
  readOnly,
  version,
  onRefresh,
}: {
  column: Column;
  record: Row;
  root: string;
  readOnly: boolean;
  version: string;
  onRefresh: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [files, setFiles] = useState<Record<string, unknown>[]>(
      Array.isArray(record.fields[column.title])
        ? (record.fields[column.title] as Record<string, unknown>[])
        : [],
    );
  async function upload(selected: FileList | File[]) {
    setBusy(true);
    setError('');
    let current = files;
    try {
      for (const file of Array.from(selected)) {
        const form = new FormData();
        form.append('file', file);
        form.append('fieldId', column.id);
        form.append('recordId', String(record.id));
        const result = await api<unknown>(root + '/upload', 'POST', form);
        if (version === 'v2') {
          const added = Array.isArray(result) ? (result as Record<string, unknown>[]) : [];
          if (!added.length) throw new Error('Risposta upload non riconosciuta.');
          current = [...current, ...added];
          await api(root + '/records', 'PATCH', {
            records: [{ id: record.id, fields: { [column.title]: current } }],
          });
          setFiles(current);
        } else {
          const latest = await api<Row>(root + '/records/' + encodeURIComponent(record.id));
          setFiles((latest.fields[column.title] ?? []) as Record<string, unknown>[]);
        }
      }
      toast.success('Allegati caricati.');
      onRefresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(index: number) {
    if (!confirm('Rimuovere l’allegato da questo record?')) return;
    setBusy(true);
    try {
      const next = files.filter((_, i) => i !== index);
      await api(root + '/records', 'PATCH', {
        records: [{ id: record.id, fields: { [column.title]: next } }],
      });
      setFiles(next);
      onRefresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="attachment-list">
        {files.map((f, i) => {
          const href =
            '/api/' +
            root +
            `/attachment?record=${encodeURIComponent(record.id)}&field=${encodeURIComponent(column.title)}&index=${i}`;
          return (
            <div key={i} className="attachment-item">
              {String(f.mimetype ?? '').startsWith('image/') && (
                <Image
                  unoptimized
                  src={href}
                  alt={String(f.title ?? 'Anteprima allegato')}
                  width={48}
                  height={48}
                />
              )}
              <span>
                {String(f.title ?? 'File')}
                <small>
                  {String(f.mimetype ?? '')} · {Math.round(Number(f.size ?? 0) / 1024)} KB
                </small>
              </span>
              <a href={href} aria-label="Scarica allegato">
                <Download size={15} />
              </a>
              {!readOnly && (
                <button
                  type="button"
                  aria-label="Rimuovi allegato"
                  disabled={busy}
                  onClick={() => remove(i)}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {!readOnly && (
        <label
          className="upload-zone"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!busy) upload(e.dataTransfer.files);
          }}
        >
          <Upload size={20} />
          {busy ? 'Caricamento in corso…' : 'Trascina file o seleziona dal dispositivo'}
          <small>Max 10 MB per file · immagini, PDF, CSV, JSON, XLSX, ZIP</small>
          <input
            type="file"
            multiple
            disabled={busy}
            onChange={(e) => {
              if (e.target.files) upload(e.target.files);
            }}
          />
        </label>
      )}
      {error && <p className="error-box">{error}</p>}
    </div>
  );
}
export function RelationEditor({
  column,
  record,
  root,
  readOnly,
}: {
  column: Column;
  record: Row;
  root: string;
  readOnly: boolean;
}) {
  const [search, setSearch] = useState(''),
    [page, setPage] = useState(1),
    [linkedPage, setLinkedPage] = useState(1),
    [error, setError] = useState('');
  const qc = useQueryClient(),
    ui = useUI();
  const relatedRoot = column.relatedTableId
    ? root.replace(
        /bases\/[^/]+\/tables\/[^/]+$/,
        'bases/' +
          (column.relatedBaseId ?? useUI.getState().baseId) +
          '/tables/' +
          column.relatedTableId,
      )
    : '';
  const meta = useQuery({
    queryKey: ['relation-meta', relatedRoot],
    queryFn: () => api<TableMeta>(relatedRoot),
    enabled: !!relatedRoot,
  });
  const field = meta.data?.columns.find((c) => c.type === 'SingleLineText');
  let relationWhere = '',
    relationFilterError = '';
  try {
    relationWhere = buildWhere(
      [],
      'and',
      meta.data?.apiVersion ?? 'v2',
      meta.data?.columns ?? [],
      search,
    );
  } catch (e) {
    relationFilterError = (e as Error).message;
  }
  const candidates = useQuery({
    queryKey: ['relation-candidates', relatedRoot, page, search],
    queryFn: () =>
      api<Page>(
        relatedRoot +
          '/records?' +
          new URLSearchParams({
            page: String(page),
            pageSize: '25',
            ...(relationWhere ? { where: relationWhere } : {}),
          }),
      ),
    enabled: !!relatedRoot && !relationFilterError,
  });
  const linked = useQuery({
    queryKey: ['links', root, column.id, record.id, linkedPage],
    queryFn: () =>
      api<{
        records?: Row[];
        list?: Record<string, unknown>[];
        next?: string | null;
        pageInfo?: { isLastPage?: boolean };
      }>(`${root}/links/${column.id}/${encodeURIComponent(record.id)}?page=${linkedPage}`),
  });
  const linkedRows =
    linked.data?.records ??
    linked.data?.list?.map((v) => ({
      id: v[meta.data?.columns.find((c) => c.primary)?.title ?? 'Id'] as string | number,
      fields: v,
    })) ??
    [];
  async function change(id: string | number, method: string) {
    try {
      setError('');
      await api(`${root}/links/${column.id}/${encodeURIComponent(record.id)}`, method, [id]);
      await qc.invalidateQueries({ queryKey: ['links', root, column.id, record.id] });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="relations-editor">
      {linked.isError && <p className="error-box">{linked.error.message}</p>}
      <div className="relation-linked">
        {linkedRows.map((r) => (
          <div key={r.id}>
            <Link2 size={14} />
            <span>
              #{r.id} · {display(Object.values(r.fields).find((v) => typeof v === 'string'))}
            </span>
            {relatedRoot && (
              <button
                type="button"
                title="Apri tabella correlata"
                onClick={() =>
                  ui.set({
                    tableId: column.relatedTableId,
                    baseId: column.relatedBaseId ?? ui.baseId,
                    openRecordId: String(r.id),
                    nativeViewId: '',
                  })
                }
              >
                <ArrowUpRight size={14} />
              </button>
            )}
            {!readOnly && (
              <button type="button" title="Scollega" onClick={() => change(r.id, 'DELETE')}>
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
      </div>
      {(linkedPage > 1 || linked.data?.next || linked.data?.pageInfo?.isLastPage === false) && (
        <div className="flex justify-between gap-2 my-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={linkedPage === 1}
            onClick={() => setLinkedPage(linkedPage - 1)}
          >
            Collegamenti precedenti
          </Button>
          <span className="text-xs text-muted">Pagina {linkedPage}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!linked.data?.next && linked.data?.pageInfo?.isLastPage !== false}
            onClick={() => setLinkedPage(linkedPage + 1)}
          >
            Altri collegamenti
          </Button>
        </div>
      )}
      {relationFilterError && <p className="error-box">{relationFilterError}</p>}
      {!relatedRoot ? (
        <p className="text-xs text-muted">Metadati della tabella correlata non disponibili.</p>
      ) : (
        !readOnly && (
          <>
            <div className="search-field">
              <Search size={14} />
              <input
                aria-label="Cerca record da collegare"
                placeholder="Cerca record da collegare…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            {candidates.isError && <p className="error-box">{candidates.error.message}</p>}
            <div className="relation-candidates">
              {candidates.data?.records.map((r) => (
                <button
                  type="button"
                  key={r.id}
                  disabled={linkedRows.some((x) => String(x.id) === String(r.id))}
                  onClick={() => change(r.id, 'POST')}
                >
                  <Plus size={13} />
                  <span>
                    #{r.id} · {display(field ? r.fields[field.title] : Object.values(r.fields)[0])}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex justify-between gap-2 mt-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Precedenti
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!candidates.data?.hasNext}
                onClick={() => setPage(page + 1)}
              >
                Successivi
              </Button>
            </div>
          </>
        )
      )}
      {error && <p className="error-box">{error}</p>}
    </div>
  );
}
