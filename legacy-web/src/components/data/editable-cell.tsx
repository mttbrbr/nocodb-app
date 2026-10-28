'use client';
import { useState } from 'react';
import { Check, X, Copy, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { copyText } from '@/lib/client';
import { display } from '@/lib/utils';
import type { Column, Row } from '@/lib/nocodb/types';
import { FieldEditor, normalizeInput } from '../field-editor';
export function EditableCell({
  column,
  row,
  disabled,
  onSave,
  open,
}: {
  column: Column;
  row: Row;
  disabled: boolean;
  onSave: (v: unknown) => Promise<void>;
  open: () => void;
}) {
  const [editing, setEditing] = useState(false),
    [value, setValue] = useState(row.fields[column.title]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const special = [
    'Attachment',
    'Links',
    'LinkToAnotherRecord',
    'User',
    'Geometry',
    'Button',
  ].includes(column.type);
  if (!editing)
    return (
      <div
        className="cell-content"
        onDoubleClick={() => {
          if (!disabled && !column.readOnly && !special) setEditing(true);
        }}
      >
        <button
          className={column.type === 'SingleSelect' ? 'select-value' : 'cell-value'}
          title={display(value)}
          onClick={() => (special ? open() : !disabled && !column.readOnly && setEditing(true))}
        >
          {column.type === 'Checkbox'
            ? value
              ? '☑'
              : '☐'
            : display(value) || <span className="cell-empty">—</span>}
        </button>
        <button
          className="cell-copy"
          aria-label={`Copia ${column.title}`}
          onClick={() =>
            copyText(display(value))
              .then(() => toast.success('Valore copiato.'))
              .catch(() => toast.error('Copia non disponibile nel browser.'))
          }
        >
          <Copy size={12} />
        </button>
      </div>
    );
  return (
    <div
      className="inline-editor"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' && !busy) {
          setEditing(false);
          setValue(row.fields[column.title]);
        }
      }}
    >
      <FieldEditor column={column} value={value} onChange={setValue} disabled={busy} autoFocus />
      <div className="inline-actions">
        <button
          aria-label="Salva cella"
          disabled={busy}
          onClick={async () => {
            try {
              setBusy(true);
              setError('');
              await onSave(normalizeInput(column, value));
              setEditing(false);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? <LoaderCircle className="animate-spin" size={14} /> : <Check size={14} />}
        </button>
        <button
          aria-label="Annulla modifica"
          disabled={busy}
          onClick={() => {
            setValue(row.fields[column.title]);
            setEditing(false);
          }}
        >
          <X size={14} />
        </button>
      </div>
      {error && (
        <span role="alert" className="cell-error">
          {error}
        </span>
      )}
    </div>
  );
}
