'use client';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import type { Column, Row } from '@/lib/nocodb/types';
import { display } from '@/lib/utils';
import { Button } from './ui/button';
export function LocalViews({
  mode,
  records,
  columns,
  open,
  readOnly,
  onUpdate,
}: {
  mode: string;
  records: Row[];
  columns: Column[];
  open: (r: Row) => void;
  readOnly: boolean;
  onUpdate: (r: Row) => Promise<void>;
}) {
  const choices = columns.filter((c) => c.type === 'SingleSelect' || c.type === 'Checkbox'),
    dates = columns.filter((c) => ['Date', 'DateTime'].includes(c.type));
  const [group, setGroup] = useState(''),
    [date, setDate] = useState(''),
    [month, setMonth] = useState(new Date());
  const groupColumn = choices.find((c) => c.title === group) ?? choices[0],
    dateColumn = dates.find((c) => c.title === date) ?? dates[0],
    title =
      columns.find((c) => !c.readOnly && c.type === 'SingleLineText')?.title ?? columns[0]?.title;
  function card(r: Row) {
    return (
      <button className="record-card" key={r.id} onClick={() => open(r)}>
        <small>#{r.id}</small>
        <h3>{display(r.fields[title]) || 'Senza titolo'}</h3>
        {columns
          .filter((c) => c.title !== title)
          .slice(0, 4)
          .map((c) => (
            <div key={c.id}>
              <span>{c.title}</span>
              <strong>{display(r.fields[c.title]) || '—'}</strong>
            </div>
          ))}
      </button>
    );
  }
  if (mode === 'gallery') return <div className="gallery-grid">{records.map(card)}</div>;
  if (mode === 'kanban') {
    if (!groupColumn)
      return (
        <div className="empty-state">
          <h2>Nessun campo per raggruppare</h2>
          <p>Il Kanban richiede un campo select o checkbox.</p>
        </div>
      );
    const options = groupColumn.type === 'Checkbox' ? ['Sì', 'No'] : groupColumn.options;
    const groups = ['', ...options];
    return (
      <>
        <label className="view-selector">
          Raggruppa per
          <select value={groupColumn.title} onChange={(e) => setGroup(e.target.value)}>
            {choices.map((c) => (
              <option key={c.id}>{c.title}</option>
            ))}
          </select>
        </label>
        <div className="kanban-board">
          {groups.map((value) => (
            <section
              className="kanban-column"
              key={value}
              onDragOver={(e) => e.preventDefault()}
              onDrop={async (e) => {
                e.preventDefault();
                if (readOnly) return;
                const r = records.find(
                  (r) => String(r.id) === e.dataTransfer.getData('text/plain'),
                );
                if (r)
                  await onUpdate({
                    id: r.id,
                    fields: {
                      [groupColumn.title]:
                        groupColumn.type === 'Checkbox' ? value === 'Sì' : value || null,
                    },
                  });
              }}
            >
              <h3>
                <span className="kanban-dot" />
                {value || 'Senza valore'}
                <small>
                  {records.filter((r) => display(r.fields[groupColumn.title]) === value).length}
                </small>
              </h3>
              {records
                .filter((r) => display(r.fields[groupColumn.title]) === value)
                .map((r) => (
                  <div
                    key={r.id}
                    draggable={!readOnly}
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', String(r.id))}
                  >
                    {card(r)}
                  </div>
                ))}
            </section>
          ))}
        </div>
      </>
    );
  }
  if (!dateColumn)
    return (
      <div className="empty-state">
        <CalendarDays size={30} />
        <h2>Nessun campo data</h2>
        <p>Il calendario richiede un campo Data o Data e ora.</p>
      </div>
    );
  const start = new Date(month.getFullYear(), month.getMonth(), 1),
    offset = (start.getDay() + 6) % 7,
    days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return (
    <>
      <div className="calendar-toolbar">
        <label className="view-selector">
          Campo data
          <select value={dateColumn.title} onChange={(e) => setDate(e.target.value)}>
            {dates.map((c) => (
              <option key={c.id}>{c.title}</option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            aria-label="Mese precedente"
            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          >
            <ChevronLeft size={15} />
          </Button>
          <strong>{month.toLocaleString('it-IT', { month: 'long', year: 'numeric' })}</strong>
          <Button
            variant="outline"
            size="icon"
            aria-label="Mese successivo"
            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          >
            <ChevronRight size={15} />
          </Button>
        </div>
      </div>
      <div className="calendar-grid">
        {['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'].map((d) => (
          <div className="calendar-day-name" key={d}>
            {d}
          </div>
        ))}
        {Array.from({ length: offset + days }, (_, i) => {
          const day = i - offset + 1;
          return (
            <div className={'calendar-day ' + (day < 1 ? 'calendar-blank' : '')} key={i}>
              {day > 0 && (
                <>
                  <span>{day}</span>
                  {records
                    .filter((r) => {
                      const value = r.fields[dateColumn.title];
                      if (!value) return false;
                      const d = new Date(String(value));
                      return (
                        d.getFullYear() === month.getFullYear() &&
                        d.getMonth() === month.getMonth() &&
                        d.getDate() === day
                      );
                    })
                    .map((r) => (
                      <button key={r.id} onClick={() => open(r)}>
                        {display(r.fields[title]) || '#' + r.id}
                      </button>
                    ))}
                </>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
