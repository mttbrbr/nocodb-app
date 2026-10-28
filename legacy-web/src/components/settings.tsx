'use client';
import { useState } from 'react';
import { ShieldCheck, Sun, Moon, Save, SlidersHorizontal, Database, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { api, useSettings, useUI, type Connection } from '@/lib/client';
import { Button } from './ui/button';
export function SettingsPage({ connections }: { connections: Connection[] }) {
  const settings = useSettings(),
    ui = useUI(),
    [busy, setBusy] = useState(false);
  if (settings.isLoading) return <div className="skeleton h-80" />;
  if (settings.isError) return <p className="error-box">{settings.error.message}</p>;
  const data = settings.data!;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">SU MISURA PER TE</span>
          <h1>Impostazioni</h1>
          <p>Personalizza il workspace e verifica la configurazione.</p>
        </div>
      </div>
      <div className="settings-layout">
        <section className="panel settings-panel">
          <h2>
            <SlidersHorizontal size={19} />
            Preferenze del workspace
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const f = new FormData(e.currentTarget);
              try {
                await settings.save('pageSize', Number(f.get('pageSize')));
                await settings.save('defaultConnection', String(f.get('defaultConnection')));
                toast.success('Preferenze salvate.');
              } catch (e) {
                toast.error((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Connessione predefinita
              <select
                name="defaultConnection"
                defaultValue={String(data.preferences.defaultConnection ?? '')}
              >
                <option value="">Nessuna</option>
                {connections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Record per pagina
              <select name="pageSize" defaultValue={String(data.preferences.pageSize ?? 25)}>
                {[10, 25, 50, 100, 200].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              Lingua
              <input value="Italiano" readOnly />
            </label>
            <label>Tema</label>
            <div className="theme-options">
              <Button
                type="button"
                variant={ui.theme === 'light' ? 'default' : 'outline'}
                onClick={() => ui.set({ theme: 'light' })}
              >
                <Sun size={17} />
                Chiaro
              </Button>
              <Button
                type="button"
                variant={ui.theme === 'dark' ? 'default' : 'outline'}
                onClick={() => ui.set({ theme: 'dark' })}
              >
                <Moon size={17} />
                Scuro
              </Button>
            </div>
            <p className="text-sm text-muted my-5">
              Timeout e tentativi si configurano per ogni connessione. Filtri, ordinamenti e colonne
              si salvano dalla tabella.
            </p>
            <Button disabled={busy}>
              <Save size={16} />
              Salva preferenze
            </Button>
          </form>
        </section>
        <div className="space-y-5">
          <section className="panel settings-panel">
            <h2>
              <ShieldCheck size={19} />
              Sicurezza del server
            </h2>
            <dl className="security-list">
              <dt>Cifratura token</dt>
              <dd>
                {data.security.encryptionConfigured
                  ? 'Configurata · AES-256-GCM'
                  : 'Chiave mancante'}
              </dd>
              <dt>Cookie Secure</dt>
              <dd>{data.security.secureCookie ? 'Attivo' : 'Disattivo · sviluppo HTTP'}</dd>
              <dt>Host autorizzati</dt>
              <dd>{data.security.allowedHosts.join(', ') || 'Nessuno'}</dd>
              <dt>Destinazioni private</dt>
              <dd>{data.security.privateHosts.join(', ') || 'Nessuna'}</dd>
              <dt>Livello log</dt>
              <dd>{data.security.logLevel}</dd>
              <dt>Durata sessione</dt>
              <dd>8 ore · HttpOnly · SameSite Strict</dd>
            </dl>
            <p className="text-xs text-muted mt-4">
              Allowlist, segreti e logging si configurano sul server tramite variabili d’ambiente.
            </p>
          </section>
          <section className="panel settings-panel">
            <h2>
              <Database size={19} />
              NocoDB Manager
            </h2>
            <p className="text-sm text-muted">Versione {data.version} · SQLite · API v2 / v3</p>
            <div className="flex gap-3 mt-5">
              <Button variant="outline" onClick={() => ui.set({ section: 'connections' })}>
                Gestisci connessioni
              </Button>
              <Button
                variant="ghost"
                onClick={async () => {
                  await api('auth/session', 'DELETE');
                  window.location.reload();
                }}
              >
                <LogOut size={15} />
                Esci
              </Button>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
