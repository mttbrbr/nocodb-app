'use client';
import type { Dispatch, SetStateAction } from 'react';
import type { Table, SortingState } from '@tanstack/react-table';
import { Plus, X, Pin, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Row, Column } from '@/lib/nocodb/types';
import type { Filter as FilterRule } from '@/lib/filters';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
type Setter<T> = Dispatch<SetStateAction<T>>;
export function TableViewDialogs({
  filterOpen,
  setFilterOpen,
  mode,
  setMode,
  filters,
  setFilters,
  columns,
  setPage,
  setSorting,
  setSearch,
  columnsOpen,
  setColumnsOpen,
  table,
  order,
  setOrder,
}: {
  filterOpen: boolean;
  setFilterOpen: Setter<boolean>;
  mode: 'and' | 'or';
  setMode: Setter<'and' | 'or'>;
  filters: FilterRule[];
  setFilters: Setter<FilterRule[]>;
  columns: Column[];
  setPage: Setter<number>;
  setSorting: Setter<SortingState>;
  setSearch: Setter<string>;
  columnsOpen: boolean;
  setColumnsOpen: Setter<boolean>;
  table: Table<Row>;
  order: string[];
  setOrder: Setter<string[]>;
}) {
  return (
    <>
      {' '}
      <Dialog open={filterOpen} onOpenChange={setFilterOpen} title="Filtri avanzati" wide>
        <div className="flex gap-3 items-center mb-4 text-sm">
          Combina condizioni con
          <select
            className="w-auto"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as 'and' | 'or');
              setPage(1);
            }}
          >
            <option value="and">AND · tutte</option>
            <option value="or">OR · almeno una</option>
          </select>
        </div>
        {filters.map((f, i) => (
          <div className="filter-row" key={i}>
            <select
              aria-label="Campo filtro"
              value={f.field}
              onChange={(e) => {
                setFilters((a) => a.map((x, n) => (n === i ? { ...x, field: e.target.value } : x)));
                setPage(1);
              }}
            >
              {columns.map((c) => (
                <option key={c.id}>{c.title}</option>
              ))}
            </select>
            <select
              aria-label="Operatore"
              value={f.operator}
              onChange={(e) => {
                setFilters((a) =>
                  a.map((x, n) =>
                    n === i ? { ...x, operator: e.target.value as FilterRule['operator'] } : x,
                  ),
                );
                setPage(1);
              }}
            >
              {Object.entries({
                eq: 'Uguale',
                neq: 'Diverso',
                like: 'Contiene',
                gt: 'Maggiore',
                lt: 'Minore',
                ge: 'Maggiore o uguale',
                le: 'Minore o uguale',
                blank: 'Vuoto',
                notblank: 'Non vuoto',
              }).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input
              aria-label="Valore filtro"
              placeholder="Valore"
              disabled={f.operator.includes('blank')}
              value={f.value}
              onChange={(e) => {
                setFilters((a) => a.map((x, n) => (n === i ? { ...x, value: e.target.value } : x)));
                setPage(1);
              }}
            />
            <button
              aria-label="Rimuovi filtro"
              onClick={() => {
                setFilters((a) => a.filter((_, n) => n !== i));
                setPage(1);
              }}
            >
              <X size={16} />
            </button>
          </div>
        ))}
        <Button
          variant="outline"
          size="sm"
          disabled={!columns.length}
          onClick={() =>
            setFilters((a) => [...a, { field: columns[0].title, operator: 'eq', value: '' }])
          }
        >
          <Plus size={14} />
          Aggiungi condizione
        </Button>
        <div className="dialog-actions">
          <Button
            variant="ghost"
            onClick={() => {
              setFilters([]);
              setSorting([]);
              setSearch('');
              setPage(1);
            }}
          >
            Ripristina
          </Button>
          <Button onClick={() => setFilterOpen(false)}>Applica filtri</Button>
        </div>
      </Dialog>
      <Dialog
        open={columnsOpen}
        onOpenChange={setColumnsOpen}
        title="Personalizza colonne"
        description="Mostra, nascondi, riordina e blocca i campi della griglia."
      >
        <div className="column-settings">
          {table
            .getAllLeafColumns()
            .filter((c) => !c.id.startsWith('_'))
            .sort((a, b) => (order.length ? order.indexOf(a.id) - order.indexOf(b.id) : 0))
            .map((c, i, all) => (
              <div key={c.id}>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={c.getIsVisible()}
                    onChange={c.getToggleVisibilityHandler()}
                  />
                  {c.id}
                </label>
                <button
                  title="Sposta a sinistra"
                  disabled={i === 0}
                  onClick={() => {
                    const ids = all.map((c) => c.id);
                    [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
                    setOrder(['_select', ...ids, '_actions']);
                  }}
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  title="Sposta a destra"
                  disabled={i === all.length - 1}
                  onClick={() => {
                    const ids = all.map((c) => c.id);
                    [ids[i], ids[i + 1]] = [ids[i + 1], ids[i]];
                    setOrder(['_select', ...ids, '_actions']);
                  }}
                >
                  <ChevronRight size={15} />
                </button>
                <button
                  title={c.getIsPinned() ? 'Sblocca colonna' : 'Blocca colonna'}
                  className={c.getIsPinned() ? 'text-teal-600' : ''}
                  onClick={() => c.pin(c.getIsPinned() ? false : 'left')}
                >
                  <Pin size={15} />
                </button>
              </div>
            ))}
        </div>
      </Dialog>
    </>
  );
}
