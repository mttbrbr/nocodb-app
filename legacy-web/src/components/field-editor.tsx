'use client';
import type { Column } from '@/lib/nocodb/types';
import { display } from '@/lib/utils';
import { LockKeyhole } from 'lucide-react';
export function inputValue(column: Column, text: string): unknown {
  if (!text) return null;
  if (
    ['Number', 'Decimal', 'Currency', 'Percent', 'Year', 'Rating', 'Duration'].includes(column.type)
  ) {
    const n = Number(text);
    if (!Number.isFinite(n)) throw new Error(`${column.title}: inserisci un numero valido.`);
    return n;
  }
  if (column.type === 'JSON') return JSON.parse(text);
  if (column.type === 'MultiSelect')
    return text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  if (column.type === 'DateTime') return new Date(text).toISOString();
  return text;
}
export function FieldEditor({
  column,
  value,
  onChange,
  disabled = false,
  autoFocus = false,
}: {
  column: Column;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const id = 'field-' + column.id;
  if (column.readOnly)
    return (
      <div className="readonly-field">
        <LockKeyhole size={13} />
        {display(value) || 'Calcolato automaticamente'}
      </div>
    );
  if (
    ['Links', 'LinkToAnotherRecord', 'Attachment', 'User', 'Geometry', 'Button'].includes(
      column.type,
    )
  )
    return (
      <div className="readonly-field">
        {display(value) ||
          (['Attachment', 'Links', 'LinkToAnotherRecord'].includes(column.type)
            ? 'Salva prima il record per usare l’editor dedicato.'
            : 'Editor non disponibile per questo tipo di campo.')}
      </div>
    );
  if (column.type === 'Checkbox')
    return (
      <label className="check-label">
        <input
          id={id}
          type="checkbox"
          checked={Boolean(value)}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        {value ? 'Sì' : 'No'}
      </label>
    );
  if (column.type === 'SingleSelect')
    return (
      <select
        id={id}
        value={String(value ?? '')}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">Nessuna opzione</option>
        {column.options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  if (column.type === 'MultiSelect')
    return (
      <select
        id={id}
        multiple
        disabled={disabled}
        value={Array.isArray(value) ? value.map(String) : String(value ?? '').split(',')}
        onChange={(e) => onChange(Array.from(e.target.selectedOptions).map((o) => o.value))}
      >
        {column.options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  if (['LongText', 'JSON'].includes(column.type))
    return (
      <textarea
        id={id}
        autoFocus={autoFocus}
        rows={3}
        disabled={disabled}
        value={
          typeof value === 'object' && value !== null
            ? JSON.stringify(value, null, 2)
            : String(value ?? '')
        }
        onChange={(e) => onChange(e.target.value)}
      />
    );
  const type =
    column.type === 'Date'
      ? 'date'
      : column.type === 'DateTime'
        ? 'datetime-local'
        : column.type === 'Email'
          ? 'email'
          : column.type === 'URL'
            ? 'url'
            : column.type === 'PhoneNumber'
              ? 'tel'
              : ['Number', 'Decimal', 'Currency', 'Percent', 'Year', 'Rating', 'Duration'].includes(
                    column.type,
                  )
                ? 'number'
                : 'text';
  return (
    <input
      id={id}
      type={type}
      step="any"
      required={column.required}
      autoFocus={autoFocus}
      disabled={disabled}
      value={
        type === 'datetime-local' && value
          ? String(value).replace(' ', 'T').slice(0, 16)
          : String(value ?? '')
      }
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
export function normalizeInput(column: Column, value: unknown) {
  if (typeof value === 'string' && column.type !== 'SingleSelect') return inputValue(column, value);
  return value;
}
