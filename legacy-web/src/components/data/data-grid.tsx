'use client';
import { flexRender, type Table } from '@tanstack/react-table';
import { ArrowUp, ArrowDown } from 'lucide-react';
import type { Row } from '@/lib/nocodb/types';
export function DataGrid({
  table,
  setPage,
  title,
}: {
  table: Table<Row>;
  setPage: (page: number) => void;
  title: string;
}) {
  return (
    <div className="data-grid-wrap">
      <table className="data-grid" style={{ width: table.getTotalSize() }} aria-label={title}>
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id}>
              {hg.headers.map((h) => (
                <th
                  key={h.id}
                  style={{
                    width: h.getSize(),
                    position: h.column.getIsPinned() ? 'sticky' : undefined,
                    left: h.column.getIsPinned() === 'left' ? h.column.getStart('left') : undefined,
                    right:
                      h.column.getIsPinned() === 'right' ? h.column.getAfter('right') : undefined,
                    zIndex: h.column.getIsPinned() ? 3 : 1,
                  }}
                >
                  {h.column.getCanSort() ? (
                    <button
                      className="column-header"
                      onClick={(e) => {
                        h.column.toggleSorting(undefined, e.shiftKey);
                        setPage(1);
                      }}
                    >
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {h.column.getIsSorted() === 'asc' ? (
                        <ArrowUp size={12} />
                      ) : h.column.getIsSorted() === 'desc' ? (
                        <ArrowDown size={12} />
                      ) : null}
                    </button>
                  ) : (
                    <div className="column-header">
                      {flexRender(h.column.columnDef.header, h.getContext())}
                    </div>
                  )}
                  {h.column.getCanResize() && (
                    <div
                      className="column-resizer"
                      onMouseDown={h.getResizeHandler()}
                      onTouchStart={h.getResizeHandler()}
                    />
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((r) => (
            <tr key={r.id} className={r.getIsSelected() ? 'row-selected' : ''}>
              {r.getVisibleCells().map((cell) => (
                <td
                  key={cell.id}
                  tabIndex={0}
                  style={{
                    width: cell.column.getSize(),
                    position: cell.column.getIsPinned() ? 'sticky' : undefined,
                    left:
                      cell.column.getIsPinned() === 'left'
                        ? cell.column.getStart('left')
                        : undefined,
                    right:
                      cell.column.getIsPinned() === 'right'
                        ? cell.column.getAfter('right')
                        : undefined,
                  }}
                  onKeyDown={(e) => {
                    if ((e.target as HTMLElement).tagName !== 'TD') return;
                    const target = e.currentTarget;
                    if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      (target.nextElementSibling as HTMLElement)?.focus();
                    }
                    if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      (target.previousElementSibling as HTMLElement)?.focus();
                    }
                    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                      e.preventDefault();
                      const next =
                        e.key === 'ArrowDown'
                          ? target.parentElement?.nextElementSibling
                          : target.parentElement?.previousElementSibling;
                      const index = Array.from(target.parentElement!.children).indexOf(target);
                      (next?.children[index] as HTMLElement)?.focus();
                    }
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      target.querySelector('button')?.click();
                    }
                  }}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
