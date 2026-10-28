'use client';
import { useState } from 'react';
import { Upload, ArrowRight, CheckCircle2, LoaderCircle, Download } from 'lucide-react';
import { api } from '@/lib/client';
import type { Column } from '@/lib/nocodb/types';
import { normalizeInput } from './field-editor';
import { Dialog } from './ui/dialog';
import { Button } from './ui/button';
type Preview = { rows: Record<string, unknown>[]; columns: string[]; total: number };
export function ImportDialog({
  root,
  columns,
  onClose,
  onDone,
}: {
  root: string;
  columns: Column[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [preview, setPreview] = useState<Preview>(),
    [mapping, setMapping] = useState<Record<string, string>>({}),
    [step, setStep] = useState(1),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [report, setReport] = useState<{ row: number; error: string }[]>([]),
    [progress, setProgress] = useState(0);
  const editable = columns.filter(
    (c) =>
      !c.readOnly &&
      !['Links', 'LinkToAnotherRecord', 'Attachment', 'User', 'Button', 'Geometry'].includes(
        c.type,
      ),
  );
  function normalized(row: Record<string, unknown>) {
    const result: Record<string, unknown> = {};
    for (const [source, target] of Object.entries(mapping)) {
      if (!target) continue;
      const c = editable.find((c) => c.title === target)!;
      const raw = row[source];
      result[target] =
        c.type === 'Checkbox'
          ? raw === true || raw === 'true' || raw === '1' || raw === 1
          : normalizeInput(c, raw);
    }
    return result;
  }
  function validate() {
    if (!preview || !Object.values(mapping).some(Boolean))
      throw new Error('Mappa almeno una colonna.');
    const targets = Object.values(mapping).filter(Boolean);
    if (new Set(targets).size !== targets.length)
      throw new Error('Ogni campo può essere mappato una sola volta.');
    preview.rows.forEach((r, i) => {
      try {
        normalized(r);
      } catch (e) {
        throw new Error(`Riga ${i + 2}: ${(e as Error).message}`);
      }
    });
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
      title="Importa dati"
      description={`Passaggio ${step} di 4 · selezione, mappatura, conferma e report.`}
      wide
    >
      {step === 1 ? (
        <label className="upload-zone">
          <Upload size={28} />
          {busy ? 'Lettura del file…' : 'Seleziona un file CSV, JSON o Excel'}
          <small>Massimo 5.000 record · 10 MB</small>
          <input
            type="file"
            accept=".csv,.json,.xlsx"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setBusy(true);
              setError('');
              try {
                const f = new FormData();
                f.append('file', file);
                const p = await api<Preview>('import-preview', 'POST', f);
                setPreview(p);
                setMapping(
                  Object.fromEntries(
                    p.columns.map((k) => [k, editable.some((c) => c.title === k) ? k : '']),
                  ),
                );
                setStep(2);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
      ) : step === 2 && preview ? (
        <>
          <p className="text-sm text-muted mb-4">
            {preview.total} righe lette. Associa le colonne ai campi NocoDB.
          </p>
          <div className="import-mapping">
            {preview.columns.map((source) => (
              <label key={source}>
                <span>{source}</span>
                <ArrowRight size={14} />
                <select
                  aria-label={`Mappa ${source}`}
                  value={mapping[source]}
                  onChange={(e) => setMapping((m) => ({ ...m, [source]: e.target.value }))}
                >
                  <option value="">Non importare</option>
                  {editable.map((c) => (
                    <option key={c.id} value={c.title}>
                      {c.title} · {c.type}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="import-preview">
            <table>
              <thead>
                <tr>
                  {preview.columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.rows.slice(0, 5).map((r, i) => (
                  <tr key={i}>
                    {preview.columns.map((c) => (
                      <td key={c}>{String(r[c] ?? '')}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="dialog-actions">
            <Button
              onClick={() => {
                try {
                  setError('');
                  validate();
                  setStep(3);
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Valida e continua
              <ArrowRight size={15} />
            </Button>
          </div>
        </>
      ) : step === 3 ? (
        <>
          <div className="info-strip">
            <CheckCircle2 size={20} />
            Pronto a creare {preview?.total} record in lotti da 10.
          </div>
          <p className="text-sm text-muted my-5">
            I dati esistenti rimangono invariati. Le righe non valide saranno riportate nel report.
            Le scritture non vengono ritentate automaticamente.
          </p>
          <Button
            disabled={busy}
            onClick={async () => {
              if (!preview) return;
              setBusy(true);
              const errors: { row: number; error: string }[] = [];
              try {
                for (let offset = 0; offset < preview.total; offset += 10) {
                  const batch = preview.rows.slice(offset, offset + 10);
                  try {
                    await api(root + '/records', 'POST', {
                      records: batch.map((r) => ({ id: '', fields: normalized(r) })),
                    });
                  } catch (e) {
                    batch.forEach((_, i) =>
                      errors.push({
                        row: offset + i + 2,
                        error:
                          (e as Error).message +
                          ' Verifica su NocoDB prima di riprovare: il lotto potrebbe essere stato applicato parzialmente.',
                      }),
                    );
                  }
                  setProgress(Math.min(offset + 10, preview.total));
                }
                setReport(errors);
                setStep(4);
                onDone();
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />}
            Conferma importazione
          </Button>
          {busy && (
            <p className="text-sm text-muted mt-3">
              Elaborati {progress} / {preview?.total}
            </p>
          )}
        </>
      ) : (
        <>
          <h3 className="text-lg font-semibold">Importazione terminata</h3>
          <p className="text-sm text-muted my-4">
            {progress} righe elaborate · {report.length} righe con esito da verificare.
          </p>
          {report.length > 0 && (
            <>
              <div className="import-errors">
                {report.map((r) => (
                  <p key={r.row}>
                    Riga {r.row}: {r.error}
                  </p>
                ))}
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(report, null, 2)], {
                      type: 'application/json',
                    }),
                    url = URL.createObjectURL(blob),
                    a = document.createElement('a');
                  a.href = url;
                  a.download = 'report-importazione.json';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                <Download size={15} />
                Scarica report
              </Button>
            </>
          )}
          <div className="dialog-actions">
            <Button onClick={onClose}>Chiudi</Button>
          </div>
        </>
      )}
      {error && (
        <p className="error-box mt-4" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
