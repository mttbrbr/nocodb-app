'use client';
import { useState } from 'react';
import { KeyRound, Trash2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api, useUI } from '@/lib/client';
import type { TableMeta } from '@/lib/nocodb/types';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
export function SchemaDialog({
  root,
  meta,
  readOnly,
  onClose,
  onRefresh,
}: {
  root: string;
  meta: TableMeta;
  readOnly: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function action(path: string, method: string, body?: unknown) {
    setBusy(true);
    setError('');
    try {
      await api(path, method, body);
      await onRefresh();
      toast.success('Struttura aggiornata.');
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
      title="Struttura della tabella"
      description="Le modifiche strutturali dipendono dai permessi del token e dalla licenza NocoDB."
      wide
    >
      <div className="flex gap-2 mb-5">
        <Button
          variant="outline"
          size="sm"
          disabled={readOnly || busy}
          onClick={async () => {
            const title = prompt('Nuovo nome della tabella', meta.title);
            if (title) await action(root, 'PATCH', { title });
          }}
        >
          Rinomina tabella
        </Button>
        <Button
          variant="destructive"
          size="sm"
          disabled={readOnly || busy}
          onClick={async () => {
            if (
              confirm(`Eliminare la tabella «${meta.title}» e tutti i suoi record?`) &&
              prompt(`Scrivi ${meta.title} per confermare`) == meta.title
            ) {
              if (await action(root, 'DELETE')) {
                useUI.getState().set({ tableId: '' });
                onClose();
              }
            }
          }}
        >
          Elimina tabella
        </Button>
      </div>
      <div className="schema-list">
        {meta.columns.map((c) => (
          <div key={c.id}>
            <span>
              {c.primary && <KeyRound size={13} />}
              <strong>{c.title}</strong>
              <small>
                {c.type}
                {c.readOnly ? ' · sola lettura' : ''}
                {c.required ? ' · obbligatorio' : ''}
                {c.relatedTableId ? ' · relazione ' + c.relatedTableId : ''}
              </small>
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={readOnly || busy || c.readOnly}
              onClick={async () => {
                const title = prompt('Nuovo nome del campo', c.title);
                if (title) await action(root + '/schema/' + c.id, 'PATCH', { title });
              }}
            >
              Rinomina
            </Button>
            <button
              disabled={readOnly || busy || c.primary}
              aria-label={`Elimina campo ${c.title}`}
              onClick={async () => {
                if (confirm(`Eliminare il campo «${c.title}»? Tutti i suoi valori andranno persi.`))
                  await action(root + '/schema/' + c.id, 'DELETE');
              }}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
      <form
        className="mt-5"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          await action(root + '/schema', 'POST', { title: f.get('title'), type: f.get('type') });
        }}
      >
        <div className="form-grid">
          <label>
            Nuovo campo
            <input name="title" required disabled={readOnly || busy} />
          </label>
          <label>
            Tipo
            <select name="type" disabled={readOnly || busy}>
              {[
                'SingleLineText',
                'LongText',
                'Number',
                'Decimal',
                'Currency',
                'Percent',
                'Date',
                'DateTime',
                'Email',
                'URL',
                'PhoneNumber',
                'Checkbox',
                'JSON',
              ].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>
        <Button className="mt-3" size="sm" disabled={readOnly || busy}>
          <Plus size={15} />
          Crea campo
        </Button>
      </form>
      {error && <p className="error-box mt-4">{error}</p>}
    </Dialog>
  );
}
