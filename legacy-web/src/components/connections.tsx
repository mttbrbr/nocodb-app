'use client';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Database,
  Server,
  Cloud,
  ShieldCheck,
  ShieldAlert,
  Ellipsis,
  Copy,
  Pencil,
  Trash2,
  PlugZap,
  Unplug,
  LoaderCircle,
  ArrowUpRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, useUI, type Connection } from '@/lib/client';
import { connectionSchema, HTTP_WARNING } from '@/lib/validations/connection';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
export function Connections({ connections }: { connections: Connection[] }) {
  const [editing, setEditing] = useState<Connection | null | undefined>(undefined),
    [busy, setBusy] = useState('');
  const { activeId, set } = useUI(),
    qc = useQueryClient();
  async function run(id: string, action: string) {
    setBusy(id);
    try {
      if (action === 'connect' || action === 'test') {
        const result = await api<{ version: string }>(`connections/${id}/test`, 'POST');
        toast.success(`Connessione riuscita · API ${result.version}`);
        if (action === 'connect')
          set({ activeId: id, baseId: '', tableId: '', section: 'dashboard' });
      } else if (action === 'delete') {
        await api(`connections/${id}`, 'DELETE');
        if (activeId === id) set({ activeId: '', tableId: '', baseId: '' });
        toast.success('Connessione eliminata.');
      } else await api(`connections/${id}/duplicate`, 'POST');
      await qc.invalidateQueries({ queryKey: ['connections'] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy('');
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">IL TUO WORKSPACE</span>
          <h1>Connessioni</h1>
          <p>Le tue istanze NocoDB, in un unico posto.</p>
        </div>
        <Button onClick={() => setEditing(null)}>
          <Plus size={17} />
          Nuova connessione
        </Button>
      </div>
      <div className="info-strip">
        <ShieldCheck size={18} />
        <span>
          I token sono cifrati sul server. Ogni richiesta passa attraverso il backend applicativo.
        </span>
      </div>
      {!connections.length ? (
        <div className="empty-state">
          <span className="empty-icon">
            <PlugZap size={32} />
          </span>
          <h2>Collega la tua prima istanza</h2>
          <p>Dal server locale al cloud privato: porta qui i tuoi dati.</p>
          <Button onClick={() => setEditing(null)}>
            <Plus size={16} />
            Aggiungi connessione
          </Button>
        </div>
      ) : (
        <div className="connection-grid">
          {connections.map((c) => {
            const Icon = { database: Database, server: Server, cloud: Cloud }[c.icon] ?? Database;
            return (
              <article
                className={'connection-card ' + (activeId === c.id ? 'is-active' : '')}
                key={c.id}
              >
                <div className="flex items-start justify-between">
                  <span
                    className="connection-icon"
                    style={{ color: c.color, background: c.color + '15' }}
                  >
                    <Icon size={25} />
                  </span>
                  <div className="flex items-center gap-2">
                    {activeId === c.id && (
                      <span className="badge badge-green">
                        <i />
                        Attiva
                      </span>
                    )}
                    <details className="dropdown">
                      <summary aria-label={`Azioni ${c.name}`}>
                        <Ellipsis size={20} />
                      </summary>
                      <div className="dropdown-menu">
                        <button onClick={() => setEditing(c)}>
                          <Pencil size={15} />
                          Modifica
                        </button>
                        <button onClick={() => run(c.id, 'duplicate')}>
                          <Copy size={15} />
                          Duplica
                        </button>
                        <button
                          onClick={() => {
                            if (
                              confirm(
                                `Eliminare il profilo «${c.name}»? I dati NocoDB rimangono sul server.`,
                              )
                            )
                              run(c.id, 'delete');
                          }}
                        >
                          <Trash2 size={15} />
                          Elimina profilo
                        </button>
                      </div>
                    </details>
                  </div>
                </div>
                <h2>{c.name}</h2>
                <p className="connection-url">{c.url}</p>
                <div className="flex gap-2 flex-wrap mt-5">
                  <span
                    className={
                      'badge ' + (c.url.startsWith('https:') ? 'badge-green' : 'badge-amber')
                    }
                  >
                    {c.url.startsWith('https:') ? (
                      <ShieldCheck size={12} />
                    ) : (
                      <ShieldAlert size={12} />
                    )}
                    Connessione {c.url.startsWith('https:') ? 'cifrata' : 'non cifrata'}
                  </span>
                  <span className="badge">
                    API {c.detectedVersion ?? (c.apiVersion === 'auto' ? 'Auto' : c.apiVersion)}
                  </span>
                  {c.readOnly && <span className="badge">Sola lettura</span>}
                </div>
                <div className="connection-actions">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy === c.id}
                    onClick={() => run(c.id, 'test')}
                  >
                    {busy === c.id ? (
                      <LoaderCircle className="animate-spin" size={14} />
                    ) : (
                      <PlugZap size={14} />
                    )}
                    Testa
                  </Button>
                  {activeId === c.id ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => set({ activeId: '', tableId: '', baseId: '' })}
                    >
                      <Unplug size={14} />
                      Disconnetti
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!!busy}
                      onClick={() => run(c.id, 'connect')}
                    >
                      Connetti
                      <ArrowUpRight size={14} />
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
          <button className="add-connection" onClick={() => setEditing(null)}>
            <Plus size={25} />
            <strong>Nuova connessione</strong>
            <span>Collega un’altra istanza NocoDB</span>
          </button>
        </div>
      )}
      <div className="subtle-note">
        <Server size={15} />
        Supporta istanze HTTPS, reti LAN e container Docker.
      </div>
      <Dialog
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined);
        }}
        title={editing ? 'Modifica connessione' : 'Nuova connessione'}
        description="Configura l’istanza. Il token viene conservato esclusivamente sul server."
      >
        {editing !== undefined && (
          <ConnectionForm connection={editing} onSaved={() => setEditing(undefined)} />
        )}
      </Dialog>
    </>
  );
}
function ConnectionForm({
  connection,
  onSaved,
}: {
  connection: Connection | null;
  onSaved: () => void;
}) {
  const qc = useQueryClient();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof connectionSchema>, unknown, z.output<typeof connectionSchema>>({
    resolver: zodResolver(connectionSchema),
    defaultValues: connection
      ? { ...connection, token: '' }
      : {
          name: '',
          url: '',
          token: '',
          apiVersion: 'auto',
          allowHttp: false,
          readOnly: false,
          timeout: 15000,
          retries: 2,
          baseId: '',
          color: '#0d9488',
          icon: 'database',
        },
  });
  const allow = watch('allowHttp'),
    url = watch('url');
  const [serverError, setServerError] = useState('');
  const [testing, setTesting] = useState(false);
  return (
    <form
      onSubmit={handleSubmit(async (data) => {
        try {
          setServerError('');
          await api(
            connection ? 'connections/' + connection.id : 'connections',
            connection ? 'PUT' : 'POST',
            data,
          );
          await qc.invalidateQueries({ queryKey: ['connections'] });
          toast.success('Connessione salvata.');
          onSaved();
        } catch (e) {
          setServerError((e as Error).message);
        }
      })}
      className="space-y-4"
    >
      <label>
        Nome connessione
        <input placeholder="Es. Produzione · Europa" {...register('name')} />
        {errors.name && <small className="field-error">{errors.name.message}</small>}
      </label>
      <label>
        URL dell’istanza
        <input placeholder="https://nocodb.example.com" {...register('url')} />
        {errors.url && <small className="field-error">{errors.url.message}</small>}
      </label>
      <label>
        API Token
        <input
          type="password"
          autoComplete="new-password"
          placeholder={
            connection ? 'Lascia vuoto per mantenere il token' : 'Inserisci il token NocoDB'
          }
          {...register('token')}
        />
      </label>
      <label className="check-label">
        <input type="checkbox" {...register('allowHttp')} />
        Consenti connessioni HTTP non sicure
      </label>
      {errors.allowHttp && (
        <p className="error-box" role="alert">
          {errors.allowHttp.message}
        </p>
      )}
      {allow && <p className="warning-box">{HTTP_WARNING}</p>}
      {url?.startsWith('http') && (
        <span className={'badge ' + (url.startsWith('https:') ? 'badge-green' : 'badge-amber')}>
          {url.startsWith('https:')
            ? 'HTTPS: Connessione cifrata'
            : 'HTTP: Connessione non cifrata'}
        </span>
      )}
      <div className="form-grid">
        <label>
          Versione API
          <select {...register('apiVersion')}>
            <option value="auto">Rilevamento automatico</option>
            <option value="v2">v2</option>
            <option value="v3">v3</option>
          </select>
        </label>
        <label>
          Base ID preferita
          <input placeholder="Opzionale · p…" {...register('baseId')} />
        </label>
        <label>
          Timeout (ms)
          <input type="number" min={1000} max={120000} {...register('timeout')} />
          {errors.timeout && <small className="field-error">{errors.timeout.message}</small>}
        </label>
        <label>
          Tentativi aggiuntivi (lettura)
          <input type="number" min={0} max={4} {...register('retries')} />
        </label>
        <label>
          Colore
          <input type="color" {...register('color')} />
        </label>
        <label>
          Icona
          <select {...register('icon')}>
            <option value="database">Database</option>
            <option value="server">Server</option>
            <option value="cloud">Cloud</option>
          </select>
        </label>
      </div>
      <label className="check-label">
        <input type="checkbox" {...register('readOnly')} />
        Modalità di sola lettura
      </label>
      {Object.entries(errors)
        .filter(([k]) => !['allowHttp', 'name', 'url', 'timeout'].includes(k))
        .map(([k, e]) => (
          <p key={k} className="field-error">
            {k}: {e.message}
          </p>
        ))}
      {serverError && (
        <p className="error-box" role="alert">
          {serverError}
        </p>
      )}
      <div className="dialog-actions">
        <Button
          type="button"
          variant="outline"
          disabled={testing || isSubmitting}
          onClick={handleSubmit(async (data) => {
            setTesting(true);
            setServerError('');
            try {
              const result = await api<{ version: string }>('connections/test', 'POST', {
                ...data,
                existingId: connection?.id,
              });
              toast.success(`Connessione riuscita · API ${result.version}`);
            } catch (e) {
              setServerError((e as Error).message);
            } finally {
              setTesting(false);
            }
          })}
        >
          {testing ? <LoaderCircle size={15} className="animate-spin" /> : <PlugZap size={15} />}
          Testa connessione
        </Button>
        <Button type="button" variant="outline" onClick={onSaved}>
          Annulla
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <LoaderCircle size={16} className="animate-spin" />}Salva connessione
        </Button>
      </div>
    </form>
  );
}
