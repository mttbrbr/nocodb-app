'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Save, LoaderCircle } from 'lucide-react';
import type { Row, TableMeta, Capabilities } from '@/lib/nocodb/types';
import { Dialog } from './ui/dialog';
import { Button } from './ui/button';
import { FieldEditor, normalizeInput } from './field-editor';
import { AttachmentEditor, RelationEditor } from './special-editors';
export function RecordPanel({
  record,
  meta,
  root,
  readOnly,
  version,
  capabilities,
  onSave,
  onClose,
  onRefresh,
}: {
  record: Row | null;
  meta: TableMeta;
  root: string;
  readOnly: boolean;
  version: string;
  capabilities?: Capabilities;
  onSave: (row: Row, original?: Record<string, unknown>) => Promise<void>;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [fields, setFields] = useState<Record<string, unknown>>(record?.fields ?? {}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const creating = !record;
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (
          !v &&
          (!Object.keys(fields).length ||
            readOnly ||
            confirm('Chiudere il pannello? Le modifiche non salvate andranno perse.'))
        )
          onClose();
      }}
      title={creating ? 'Nuovo record' : `Record #${record.id}`}
      description={
        creating
          ? 'Compila i campi e salva il nuovo record.'
          : 'Le modifiche vengono inviate solo quando salvi.'
      }
      wide
      side
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            const changes: Record<string, unknown> = {};
            for (const c of meta.columns) {
              if (
                c.readOnly ||
                (!creating && c.primary) ||
                [
                  'Links',
                  'LinkToAnotherRecord',
                  'Attachment',
                  'User',
                  'Geometry',
                  'Button',
                ].includes(c.type) ||
                fields[c.title] === undefined
              )
                continue;
              const value = normalizeInput(c, fields[c.title]);
              if (creating || JSON.stringify(value) !== JSON.stringify(record.fields[c.title]))
                changes[c.title] = value;
            }
            if (!creating && !Object.keys(changes).length) {
              onClose();
              return;
            }
            await onSave({ id: record?.id ?? '', fields: changes }, record?.fields);
            toast.success(creating ? 'Record creato.' : 'Modifiche salvate.');
            onClose();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
        className="record-form"
      >
        {meta.columns.map((c) => (
          <div className="record-field" key={c.id}>
            <label htmlFor={'field-' + c.id}>
              {c.title}
              {c.required && !c.readOnly && ' *'}
              <span>{c.type}</span>
            </label>
            {c.type === 'Attachment' && record ? (
              <AttachmentEditor
                column={c}
                record={record}
                root={root}
                readOnly={readOnly || capabilities?.attachments.available === false}
                version={version}
                onRefresh={onRefresh}
              />
            ) : ['Links', 'LinkToAnotherRecord'].includes(c.type) && record ? (
              <RelationEditor
                column={c}
                record={record}
                root={root}
                readOnly={readOnly || capabilities?.relations.available === false}
              />
            ) : (
              <FieldEditor
                column={{ ...c, readOnly: c.readOnly || (!creating && c.primary) }}
                value={fields[c.title]}
                disabled={readOnly || busy}
                onChange={(v) => setFields((f) => ({ ...f, [c.title]: v }))}
              />
            )}
          </div>
        ))}
        {error && (
          <p className="error-box" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions sticky-actions">
          <Button type="button" variant="outline" onClick={onClose}>
            {readOnly ? 'Chiudi' : 'Annulla'}
          </Button>
          {!readOnly && (
            <Button disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" size={16} /> : <Save size={16} />}Salva
              record
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
