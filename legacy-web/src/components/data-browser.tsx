'use client';
import { DataGrid } from './data/data-grid';
import { EditableCell } from './data/editable-cell';
import { SchemaDialog } from './data/schema-dialog';
import { TableViewDialogs } from './data/view-dialogs';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useReactTable,
  getCoreRowModel,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
  type ColumnPinningState,
} from '@tanstack/react-table';
import {
  Table2,
  GalleryHorizontalEnd,
  Columns3,
  CalendarDays,
  FileInput,
  Plus,
  Search,
  Filter,
  RefreshCw,
  Download,
  Upload,
  Star,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  Settings2,
  Trash2,
  Copy,
  PanelRightOpen,
  X,
  Save,
  KeyRound,
  LockKeyhole,
  Database,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, useUI, useSettings, type Connection } from '@/lib/client';
import type { Entity, TableMeta, Row, Page, Capabilities } from '@/lib/nocodb/types';
import { buildWhere, type Filter as FilterRule } from '@/lib/filters';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { normalizeInput } from './field-editor';
import { RecordPanel } from './record-panel';
import { ImportDialog } from './import-dialog';
import { LocalViews } from './local-views';
import type { Recent } from './manager';
type Pref = {
  filters: FilterRule[];
  mode: 'and' | 'or';
  sorting: SortingState;
  visibility: VisibilityState;
  order: string[];
  pinning: ColumnPinningState;
};
export function DataBrowser({ connection }: { connection?: Connection }) {
  const ui = useUI(),
    settings = useSettings();
  const bases = useQuery({
    queryKey: ['bases', connection?.id],
    queryFn: () => api<Entity[]>(`connections/${connection!.id}/bases`),
    enabled: !!connection,
  });
  const selectedBase = bases.data?.find((b) => b.id === ui.baseId);
  const tables = useQuery({
    queryKey: ['tables', connection?.id, ui.baseId],
    queryFn: () => api<Entity[]>(`connections/${connection!.id}/bases/${ui.baseId}/tables`),
    enabled: !!connection && !!selectedBase,
  });
  const [newTable, setNewTable] = useState(false),
    qc = useQueryClient();
  if (!connection)
    return (
      <div className="empty-state">
        <span className="empty-icon">
          <Database size={32} />
        </span>
        <h1>Un mondo di dati ti aspetta</h1>
        <p>Seleziona una connessione per esplorare basi e tabelle.</p>
        <Button onClick={() => ui.set({ section: 'connections' })}>Vai alle connessioni</Button>
      </div>
    );
  return (
    <>
      <div className="data-selectors">
        <label>
          Base
          <select
            value={selectedBase?.id ?? ''}
            onChange={(e) => ui.set({ baseId: e.target.value, tableId: '' })}
          >
            <option value="">Seleziona una base</option>
            {bases.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        </label>
        {selectedBase && (
          <label>
            Tabella
            <select
              value={tables.data?.some((t) => t.id === ui.tableId) ? ui.tableId : ''}
              onChange={(e) => {
                const t = tables.data?.find((t) => t.id === e.target.value);
                ui.set({ tableId: e.target.value, nativeViewId: '', openRecordId: '' });
                if (t) {
                  const old = (settings.data?.preferences.recent ?? []) as Recent[];
                  void settings.save(
                    'recent',
                    [
                      { ...t, connectionId: connection.id, baseId: ui.baseId },
                      ...old.filter((r) => !(r.id === t.id && r.connectionId === connection.id)),
                    ].slice(0, 10),
                  );
                }
              }}
            >
              <option value="">Seleziona una tabella</option>
              {tables.data?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {selectedBase && !connection.readOnly && (
          <Button variant="outline" size="sm" onClick={() => setNewTable(true)}>
            <Plus size={14} />
            Nuova tabella
          </Button>
        )}
      </div>
      {bases.isError && <p className="error-box">{bases.error.message}</p>}
      {tables.isError && <p className="error-box">{tables.error.message}</p>}
      {selectedBase && ui.tableId ? (
        <TableWorkspace
          key={connection.id + ui.baseId + ui.tableId + ui.nativeViewId + ui.openRecordId}
          connection={connection}
          base={selectedBase}
        />
      ) : (
        <div className="empty-state">
          <Table2 size={35} />
          <h2>{selectedBase ? 'Scegli una tabella' : 'Scegli una base'}</h2>
          <p>Usa la sidebar o i selettori per aprire i tuoi dati.</p>
        </div>
      )}
      <Dialog open={newTable} onOpenChange={setNewTable} title="Crea tabella">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const title = new FormData(e.currentTarget).get('title');
            try {
              await api(`connections/${connection.id}/bases/${ui.baseId}/tables`, 'POST', {
                title,
              });
              await qc.invalidateQueries({ queryKey: ['tables', connection.id, ui.baseId] });
              toast.success('Tabella creata.');
              setNewTable(false);
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        >
          <label>
            Nome tabella
            <input name="title" required maxLength={100} />
          </label>
          <div className="dialog-actions">
            <Button>Crea tabella</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
function TableWorkspace({ connection, base }: { connection: Connection; base: Entity }) {
  const ui = useUI(),
    qc = useQueryClient(),
    settings = useSettings();
  const root = `connections/${connection.id}/bases/${base.id}/tables/${ui.tableId}`,
    prefKey = `table:${connection.id}:${ui.tableId}`;
  const pref = settings.data?.preferences[prefKey] as Pref | undefined;
  const [page, setPage] = useState(1),
    [offsets, setOffsets] = useState<Record<number, number>>({ 1: 0 }),
    [pageSize, setPageSize] = useState(Number(settings.data?.preferences.pageSize ?? 25)),
    [sorting, setSorting] = useState<SortingState>(pref?.sorting ?? []),
    [visibility, setVisibility] = useState<VisibilityState>(pref?.visibility ?? {}),
    [order, setOrder] = useState<string[]>(pref?.order ?? []),
    [pinning, setPinning] = useState<ColumnPinningState>(pref?.pinning ?? {}),
    [selection, setSelection] = useState<Record<string, boolean>>({}),
    [filters, setFilters] = useState<FilterRule[]>(pref?.filters ?? []),
    [mode, setMode] = useState<'and' | 'or'>(pref?.mode ?? 'and'),
    [search, setSearch] = useState(''),
    [debounced, setDebounced] = useState(''),
    [view, setView] = useState('grid'),
    [nativeView, setNativeView] = useState(ui.nativeViewId),
    [filterOpen, setFilterOpen] = useState(false),
    [columnsOpen, setColumnsOpen] = useState(false),
    [schemaOpen, setSchemaOpen] = useState(false),
    [importOpen, setImportOpen] = useState(false),
    [record, setRecord] = useState<Row | null | undefined>(undefined),
    [bulkOpen, setBulkOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [operationError, setOperationError] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const meta = useQuery({ queryKey: ['meta', root], queryFn: () => api<TableMeta>(root) });
  const views = useQuery({
    queryKey: ['views', root],
    queryFn: () => api<{ views: Entity[]; available: boolean; reason?: string }>(root + '/views'),
  });
  const capabilities = useQuery({
    queryKey: ['capabilities', root],
    queryFn: () => api<Capabilities>(root + '/capabilities'),
  });
  const linkedRecord = useQuery({
    queryKey: ['linked-record', root, ui.openRecordId],
    queryFn: () => api<Row>(root + '/records/' + encodeURIComponent(ui.openRecordId)),
    enabled: !!ui.openRecordId,
  });
  useEffect(() => {
    if (linkedRecord.data) setRecord(linkedRecord.data);
  }, [linkedRecord.data]);
  const columns = meta.data?.columns ?? [],
    version = meta.data?.apiVersion ?? connection.detectedVersion ?? connection.apiVersion;
  let where = '',
    filterError = '';
  try {
    where = buildWhere(filters, mode, version, columns, debounced);
  } catch (e) {
    filterError = (e as Error).message;
  }
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    ...(offsets[page] !== undefined ? { offset: String(offsets[page]) } : {}),
    sort: JSON.stringify(sorting.map((s) => ({ field: s.id, direction: s.desc ? 'desc' : 'asc' }))),
    ...(where ? { where } : {}),
    ...(nativeView ? { viewId: nativeView } : {}),
  });
  const data = useQuery({
    queryKey: ['records', root, query.toString()],
    queryFn: () => api<Page>(root + '/records?' + query),
    enabled: meta.isSuccess && !filterError,
  });
  const rows = data.data?.records ?? [],
    readOnly = connection.readOnly || capabilities.data?.write.available === false;
  const favorites = (settings.data?.preferences.favorites ?? []) as Recent[],
    isFavorite = favorites.some((f) => f.connectionId === connection.id && f.id === ui.tableId);
  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => {
    const changed = () => {
      void qc.invalidateQueries({ queryKey: ['capabilities', root] });
    };
    window.addEventListener('capabilities-changed', changed);
    return () => window.removeEventListener('capabilities-changed', changed);
  }, [qc, root]);
  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['records', root] }),
      qc.invalidateQueries({ queryKey: ['meta', root] }),
      qc.invalidateQueries({ queryKey: ['capabilities', root] }),
    ]);
  }
  async function save(row: Row, original?: Record<string, unknown>, creating = false) {
    await api(root + '/records', creating ? 'POST' : 'PATCH', { records: [row], original });
    await qc.invalidateQueries({ queryKey: ['records', root] });
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const editing = ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName);
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (!editing && (e.ctrlKey || e.metaKey) && e.key === 'r') {
        e.preventDefault();
        void refresh();
      }
      if (!editing && e.altKey && e.key === 'n' && !readOnly) {
        e.preventDefault();
        setRecord(null);
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  async function destroy(selected: Row[]) {
    if (
      !confirm(
        `Eliminare definitivamente ${selected.length} record da NocoDB? Questa operazione non può essere annullata.`,
      )
    )
      return;
    setBusy(true);
    setOperationError('');
    let completed = 0;
    try {
      for (let i = 0; i < selected.length; i += 10) {
        await api(root + '/records', 'DELETE', {
          records: selected.slice(i, i + 10).map((r) => ({ id: r.id, fields: {} })),
        });
        completed += Math.min(10, selected.length - i);
      }
      setSelection({});
      toast.success(`${completed} record eliminati.`);
    } catch (e) {
      setOperationError(
        `${(e as Error).message} Record confermati eliminati: ${completed}. Ricarica prima di riprovare.`,
      );
    } finally {
      setBusy(false);
      await refresh();
    }
  }
  const tableColumns: ColumnDef<Row>[] = [
    {
      id: '_select',
      size: 44,
      enableResizing: false,
      header: ({ table }) => (
        <input
          aria-label="Seleziona pagina"
          type="checkbox"
          checked={table.getIsAllRowsSelected()}
          onChange={table.getToggleAllRowsSelectedHandler()}
        />
      ),
      cell: ({ row }) => (
        <input
          aria-label={`Seleziona record ${row.original.id}`}
          type="checkbox"
          checked={row.getIsSelected()}
          onChange={row.getToggleSelectedHandler()}
        />
      ),
    },
    ...columns.map((c) => ({
      id: c.title,
      accessorFn: (r: Row) => r.fields[c.title],
      size: 190,
      minSize: 90,
      header: () => (
        <span className="column-title">
          {c.primary ? (
            <KeyRound size={13} />
          ) : c.readOnly ? (
            <LockKeyhole size={12} />
          ) : (
            <span className="field-type-icon">
              {c.type === 'Checkbox' ? '☑' : c.type === 'Number' ? '#' : 'Aa'}
            </span>
          )}
          {c.title}
        </span>
      ),
      cell: ({ row }: { row: { original: Row } }) => (
        <EditableCell
          key={String(row.original.id) + JSON.stringify(row.original.fields[c.title])}
          column={c}
          row={row.original}
          disabled={readOnly || c.primary}
          onSave={(value) =>
            save({ id: row.original.id, fields: { [c.title]: value } }, row.original.fields)
          }
          open={() => setRecord(row.original)}
        />
      ),
    })),
    {
      id: '_actions',
      size: 105,
      enableResizing: false,
      header: '',
      cell: ({ row }) => (
        <div className="row-actions">
          <button
            aria-label={`Apri record ${row.original.id}`}
            onClick={() => setRecord(row.original)}
          >
            <PanelRightOpen size={14} />
          </button>
          <button
            aria-label={`Duplica record ${row.original.id}`}
            disabled={readOnly}
            onClick={async () => {
              try {
                const fields = Object.fromEntries(
                  columns
                    .filter(
                      (c) =>
                        !c.readOnly &&
                        !c.primary &&
                        ![
                          'Attachment',
                          'Links',
                          'LinkToAnotherRecord',
                          'User',
                          'Geometry',
                          'Button',
                        ].includes(c.type),
                    )
                    .map((c) => [c.title, row.original.fields[c.title]]),
                );
                await save({ id: '', fields }, undefined, true);
                toast.success('Record duplicato.');
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          >
            <Copy size={14} />
          </button>
          <button
            aria-label={`Elimina record ${row.original.id}`}
            disabled={readOnly || busy}
            onClick={() => destroy([row.original])}
          >
            <Trash2 size={14} />
          </button>
        </div>
      ),
    },
  ];
  const table = useReactTable({
    data: rows,
    columns: tableColumns,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    columnResizeMode: 'onChange',
    getRowId: (r) => String(r.id),
    state: {
      sorting,
      columnVisibility: visibility,
      columnOrder: order,
      columnPinning: pinning,
      rowSelection: selection,
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setVisibility,
    onColumnOrderChange: setOrder,
    onColumnPinningChange: setPinning,
    onRowSelectionChange: setSelection,
  });
  const selected = table.getSelectedRowModel().rows.map((r) => r.original);
  if (meta.isLoading) return <div className="skeleton h-96" />;
  if (meta.isError)
    return (
      <div className="error-box">
        {meta.error.message}
        <Button onClick={() => meta.refetch()}>Riprova</Button>
      </div>
    );
  return (
    <>
      <div className="table-heading">
        <div>
          <span className="eyebrow">{base.title}</span>
          <h1>
            <span className="table-title-icon">
              <Table2 size={25} />
            </span>
            {meta.data!.title}
            <button
              title="Aggiungi ai preferiti"
              aria-label="Aggiungi ai preferiti"
              className={isFavorite ? 'favorite' : ''}
              onClick={() =>
                settings
                  .save(
                    'favorites',
                    isFavorite
                      ? favorites.filter(
                          (f) => !(f.connectionId === connection.id && f.id === ui.tableId),
                        )
                      : [
                          ...favorites,
                          {
                            id: ui.tableId,
                            title: meta.data!.title,
                            baseId: base.id,
                            connectionId: connection.id,
                          },
                        ],
                  )
                  .catch((e) => toast.error(e.message))
              }
            >
              <Star size={20} fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
          </h1>
          <p>
            {meta.data!.description ||
              `${columns.length} campi · ${data.data?.total !== undefined ? data.data.total + ' record' : 'conteggio totale non disponibile'}`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setSchemaOpen(true)}>
            <Settings2 size={16} />
            Struttura
          </Button>
          <Button
            disabled={readOnly}
            title={readOnly ? 'Connessione in sola lettura' : 'Alt+N'}
            onClick={() => setRecord(null)}
          >
            <Plus size={17} />
            Nuovo record
          </Button>
        </div>
      </div>
      <div className="view-tabs">
        {[
          { id: 'grid', label: 'Tabella', icon: Table2 },
          { id: 'gallery', label: 'Gallery', icon: GalleryHorizontalEnd },
          { id: 'kanban', label: 'Kanban', icon: Columns3 },
          { id: 'calendar', label: 'Calendario', icon: CalendarDays },
          { id: 'form', label: 'Form', icon: FileInput },
        ].map((v) => (
          <button
            className={view === v.id ? 'active' : ''}
            key={v.id}
            onClick={() => setView(v.id)}
          >
            <v.icon size={16} />
            {v.label}
          </button>
        ))}
        <span className="local-view-label">
          {view === 'grid' ? 'Griglia dati' : 'Vista locale · pagina corrente'}
        </span>
      </div>
      <div className="table-toolbar">
        <div className="search-field">
          <Search size={16} />
          <input
            ref={searchRef}
            aria-label="Cerca nei record"
            placeholder="Cerca nei record…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <kbd>⌘ K</kbd>
        </div>
        <div className="toolbar-actions">
          <Button variant="ghost" size="sm" onClick={() => setFilterOpen(true)}>
            <Filter size={15} />
            Filtri{filters.length > 0 && <span className="count-pill">{filters.length}</span>}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setColumnsOpen(true)}>
            <Columns3 size={15} />
            Colonne
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Aggiorna dati"
            title="Ctrl/Cmd+R"
            onClick={() => refresh()}
          >
            <RefreshCw size={16} className={data.isFetching ? 'animate-spin' : ''} />
          </Button>
          <details className="dropdown">
            <summary className="btn btn-ghost btn-sm">
              <Download size={15} />
              Esporta
            </summary>
            <div className="dropdown-menu">
              {['csv', 'json', 'xlsx'].map((f) => (
                <a
                  key={f}
                  href={
                    '/api/' +
                    root +
                    '/export?' +
                    new URLSearchParams({ ...Object.fromEntries(query), format: f })
                  }
                  download
                >
                  Esporta {f.toUpperCase()}
                </a>
              ))}
            </div>
          </details>
          <Button variant="ghost" size="sm" disabled={readOnly} onClick={() => setImportOpen(true)}>
            <Upload size={15} />
            Importa
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                await settings.save(prefKey, {
                  filters,
                  mode,
                  sorting,
                  visibility,
                  order,
                  pinning,
                });
                toast.success('Preferenze della tabella salvate.');
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          >
            <Save size={14} />
            Salva vista
          </Button>
        </div>
      </div>
      {views.data?.available && views.data.views.length > 0 && (
        <label className="native-view-label">
          Vista NocoDB
          <select
            value={nativeView}
            onChange={(e) => {
              setNativeView(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tutti i record</option>
            {views.data.views.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {views.data?.available === false && (
        <p className="text-xs text-muted my-2" title={views.data.reason}>
          Viste native non disponibili con questi permessi, versione o licenza.
        </p>
      )}
      {capabilities.data &&
        Object.entries(capabilities.data)
          .filter(([key, c]) => key !== 'views' && !c.available)
          .map(([key, c]) => (
            <p key={key} className="text-xs text-muted my-2">
              {
                {
                  write: 'Modifica record',
                  schema: 'Modifica struttura',
                  relations: 'Modifica relazioni',
                  attachments: 'Upload allegati',
                }[key]
              }{' '}
              non disponibile: {c.reason}
            </p>
          ))}
      {filterError && <p className="error-box">{filterError}</p>}
      {operationError && (
        <p className="error-box" role="alert">
          {operationError}
        </p>
      )}
      {selected.length > 0 && (
        <div className="selection-bar">
          <strong>{selected.length} selezionati</strong>
          <Button
            variant="ghost"
            size="sm"
            disabled={readOnly || busy}
            onClick={() => setBulkOpen(true)}
          >
            Modifica selezionati
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={readOnly || busy}
            onClick={() => destroy(selected)}
          >
            <Trash2 size={14} />
            Elimina
          </Button>
          <button onClick={() => setSelection({})} aria-label="Annulla selezione">
            <X size={15} />
          </button>
        </div>
      )}
      {data.isError ? (
        <div className="error-box" role="alert">
          {data.error.message}
          <Button variant="outline" onClick={() => data.refetch()}>
            Riprova
          </Button>
        </div>
      ) : data.isLoading ? (
        <div className="skeleton h-80" />
      ) : view === 'form' ? (
        <div className="empty-state">
          <FileInput size={32} />
          <h2>Aggiungi un nuovo record</h2>
          <p>Form locale collegato a questa tabella NocoDB.</p>
          <Button disabled={readOnly} onClick={() => setRecord(null)}>
            Compila il form
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="empty-state">
          <Search size={30} />
          <h2>Nessun record trovato</h2>
          <p>
            {filters.length || search
              ? 'Modifica i filtri o la ricerca.'
              : 'La tabella è pronta per il primo record.'}
          </p>
          <Button disabled={readOnly} onClick={() => setRecord(null)}>
            <Plus size={16} />
            Crea record
          </Button>
        </div>
      ) : view !== 'grid' ? (
        <LocalViews
          mode={view}
          records={rows}
          columns={columns}
          open={setRecord}
          readOnly={readOnly}
          onUpdate={async (r) => {
            try {
              await save(r);
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        />
      ) : (
        <DataGrid table={table} setPage={setPage} title={meta.data!.title} />
      )}
      <div className="pagination">
        <span>
          {rows.length} record in questa pagina
          {data.data?.total !== undefined ? ` · ${data.data.total} totali` : ''}
        </span>
        <div className="pagination-controls">
          <label>
            Per pagina
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
                setOffsets({ 1: 0 });
                setSelection({});
              }}
            >
              {[10, 25, 50, 100, 200].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <Button
            variant="outline"
            size="icon"
            aria-label="Prima pagina"
            disabled={page === 1}
            onClick={() => {
              setPage(1);
              setSelection({});
            }}
          >
            <ChevronsLeft size={15} />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Pagina precedente"
            disabled={page === 1}
            onClick={() => {
              setPage(page - 1);
              setSelection({});
            }}
          >
            <ChevronLeft size={15} />
          </Button>
          <span>Pagina {page}</span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Pagina successiva"
            disabled={!data.data?.hasNext}
            onClick={() => {
              if (data.data?.nextOffset !== undefined)
                setOffsets((o) => ({ ...o, [page + 1]: data.data!.nextOffset! }));
              setPage(data.data?.nextPage ?? page + 1);
              setSelection({});
            }}
          >
            <ChevronRight size={15} />
          </Button>
        </div>
      </div>
      <p className="keyboard-help">
        Doppio clic per modificare una cella · Frecce per navigare · Shift + clic per ordinamento
        multiplo · Alt N per creare
      </p>
      <TableViewDialogs
        filterOpen={filterOpen}
        setFilterOpen={setFilterOpen}
        mode={mode}
        setMode={setMode}
        filters={filters}
        setFilters={setFilters}
        columns={columns}
        setPage={setPage}
        setSorting={setSorting}
        setSearch={setSearch}
        columnsOpen={columnsOpen}
        setColumnsOpen={setColumnsOpen}
        table={table}
        order={order}
        setOrder={setOrder}
      />
      {schemaOpen && (
        <SchemaDialog
          root={root}
          meta={meta.data!}
          readOnly={connection.readOnly || capabilities.data?.schema.available === false}
          onClose={() => setSchemaOpen(false)}
          onRefresh={refresh}
        />
      )}{' '}
      {record !== undefined && (
        <RecordPanel
          key={record?.id ?? 'new'}
          record={record}
          meta={meta.data!}
          root={root}
          version={version}
          readOnly={readOnly}
          capabilities={capabilities.data}
          onSave={(r, original) => save(r, original, record === null)}
          onClose={() => setRecord(undefined)}
          onRefresh={refresh}
        />
      )}{' '}
      {importOpen && (
        <ImportDialog
          root={root}
          columns={columns}
          onClose={() => setImportOpen(false)}
          onDone={refresh}
        />
      )}
      <Dialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        title={`Modifica ${selected.length} record`}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              column = columns.find((c) => c.id === f.get('field'))!;
            if (!confirm(`Applicare il nuovo valore a ${selected.length} record?`)) return;
            setBusy(true);
            let done = 0;
            try {
              const value =
                column.type === 'Checkbox'
                  ? f.get('value') === 'true'
                  : normalizeInput(column, f.get('value'));
              for (let i = 0; i < selected.length; i += 10) {
                await api(root + '/records', 'PATCH', {
                  records: selected
                    .slice(i, i + 10)
                    .map((r) => ({ id: r.id, fields: { [column.title]: value } })),
                });
                done += Math.min(10, selected.length - i);
              }
              toast.success('Record aggiornati.');
              setBulkOpen(false);
              setSelection({});
            } catch (e) {
              toast.error(`${(e as Error).message} Record confermati: ${done}.`);
            } finally {
              setBusy(false);
              await refresh();
            }
          }}
        >
          <label>
            Campo
            <select name="field">
              {columns
                .filter(
                  (c) =>
                    !c.readOnly &&
                    ![
                      'Attachment',
                      'Links',
                      'LinkToAnotherRecord',
                      'User',
                      'Geometry',
                      'Button',
                    ].includes(c.type),
                )
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Nuovo valore
            <input name="value" placeholder="Per checkbox: true o false" />
          </label>
          <div className="dialog-actions">
            <Button disabled={busy}>Applica modifica</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
