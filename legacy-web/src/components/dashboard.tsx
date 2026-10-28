'use client';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  ArrowRight,
  Database,
  Layers,
  Table2,
  PlugZap,
  Plus,
  Star,
  Clock3,
  ShieldCheck,
  Activity,
  AlertCircle,
} from 'lucide-react';
import { api, useUI, useSettings, type Connection } from '@/lib/client';
import type { Entity } from '@/lib/nocodb/types';
import type { Recent } from './manager';
import { Button } from './ui/button';
export function Dashboard({
  connections,
  active,
}: {
  connections: Connection[];
  active?: Connection;
}) {
  const { set } = useUI(),
    settings = useSettings();
  const bases = useQuery({
    queryKey: ['bases', active?.id],
    queryFn: () => api<Entity[]>(`connections/${active!.id}/bases`),
    enabled: !!active,
  });
  const tables = useQueries({
    queries: (bases.data ?? []).map((b) => ({
      queryKey: ['tables', active!.id, b.id],
      queryFn: () => api<Entity[]>(`connections/${active!.id}/bases/${b.id}/tables`),
    })),
  });
  const errors = useQuery({
    queryKey: ['errors'],
    queryFn: () =>
      api<{ id: string; connectionId: string; message: string; createdAt: string }[]>('errors'),
  });
  const totalTables =
    tables.length && tables.every((t) => t.isSuccess)
      ? tables.reduce((a, t) => a + (t.data?.length ?? 0), 0)
      : undefined;
  const recent = (settings.data?.preferences.recent ?? []) as Recent[],
    favorites = (settings.data?.preferences.favorites ?? []) as Recent[];
  function open(r: Recent) {
    set({ section: 'data', activeId: r.connectionId, baseId: r.baseId, tableId: r.id });
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">UNO SGUARDO D’INSIEME</span>
          <h1>Il tuo workspace.</h1>
          <p>Connetti, esplora e lavora con i tuoi dati.</p>
        </div>
        <Button variant="outline" onClick={() => set({ section: 'connections' })}>
          <Plus size={16} />
          Aggiungi connessione
        </Button>
      </div>
      <div className="welcome-panel">
        <div>
          <span className="badge badge-green">
            <i />
            {active ? 'ISTANZA SELEZIONATA' : 'PRONTO PER INIZIARE'}
          </span>
          <h2>{active ? active.name : 'Tutti i tuoi dati. Un unico spazio.'}</h2>
          <p>
            {active
              ? active.url
              : 'Collega le tue istanze NocoDB e trasforma i dati in lavoro fatto.'}
          </p>
          <Button onClick={() => set({ section: active ? 'data' : 'connections' })}>
            {active ? 'Esplora le basi' : 'Collega la prima istanza'}
            <ArrowRight size={16} />
          </Button>
        </div>
        <div className="database-art" aria-hidden="true">
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />
          <div className="art-square square-one">
            <Table2 size={24} />
          </div>
          <div className="art-center">
            <Database size={58} strokeWidth={1.3} />
          </div>
          <div className="art-square square-two">
            <Layers size={25} />
          </div>
          <div className="art-dot" />
        </div>
      </div>
      <div className="stat-grid">
        <Stat
          icon={<PlugZap size={20} />}
          label="Connessioni configurate"
          value={connections.length}
          note="Istanze nel tuo workspace"
        />
        <Stat
          icon={<Layers size={20} />}
          label="Basi accessibili"
          value={bases.data?.length}
          note={active ? 'Nell’istanza selezionata' : 'Collega un’istanza per iniziare'}
        />
        <Stat
          icon={<Table2 size={20} />}
          label="Tabelle disponibili"
          value={totalTables}
          note={active ? 'Conteggio dai metadati' : 'Nessuna istanza selezionata'}
        />
        <Stat
          icon={<Activity size={20} />}
          label="Versione API"
          value={active?.detectedVersion?.toUpperCase()}
          note={active ? 'Ultima versione rilevata' : 'Rilevamento alla connessione'}
        />
      </div>
      {bases.isError && <p className="error-box">{bases.error.message}</p>}
      {tables.some((t) => t.isError) && (
        <p className="error-box">
          Alcuni metadati non sono accessibili. Il conteggio delle tabelle non è disponibile.
        </p>
      )}
      <div className="dashboard-columns">
        <section className="panel">
          <div className="panel-heading">
            <h2>
              <Clock3 size={17} />
              Tabelle recenti
            </h2>
            <span className="text-xs text-muted">Le ultime visitate</span>
          </div>
          {recent.length ? (
            <div className="recent-list">
              {recent.map((r) => (
                <button key={r.connectionId + r.id} onClick={() => open(r)}>
                  <span className="table-icon">
                    <Table2 size={18} />
                  </span>
                  <span>
                    {r.title}
                    <small>
                      {connections.find((c) => c.id === r.connectionId)?.name ?? 'Profilo rimosso'}{' '}
                      · {r.baseId}
                    </small>
                  </span>
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </div>
          ) : (
            <div className="small-empty">
              <Table2 size={28} />
              <h3>La prossima tabella ti aspetta</h3>
              <p>Le tabelle che apri compariranno qui.</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => set({ section: active ? 'data' : 'connections' })}
              >
                Esplora il workspace
                <ArrowRight size={14} />
              </Button>
            </div>
          )}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>
              <Star size={17} />
              Preferiti
            </h2>
            <span className="badge">{favorites.length}</span>
          </div>
          {favorites.length ? (
            <div className="recent-list">
              {favorites.map((r) => (
                <button key={r.connectionId + r.id} onClick={() => open(r)}>
                  <Star size={17} className="text-amber-500" />
                  <span>
                    {r.title}
                    <small>{r.baseId}</small>
                  </span>
                  <ChevronArrow />
                </button>
              ))}
            </div>
          ) : (
            <div className="small-empty">
              <Star size={28} />
              <h3>A portata di clic</h3>
              <p>Usa la stella in una tabella per salvarla qui.</p>
            </div>
          )}
        </section>
      </div>
      <div className="dashboard-columns lower">
        <section className="panel">
          <div className="panel-heading">
            <h2>
              <PlugZap size={17} />
              Le tue connessioni
            </h2>
            <button className="text-link" onClick={() => set({ section: 'connections' })}>
              Gestisci
              <ArrowUpRight size={14} />
            </button>
          </div>
          {connections.length ? (
            connections.slice(0, 4).map((c) => (
              <button
                key={c.id}
                className="instance-row"
                onClick={() => set({ activeId: c.id, baseId: '', tableId: '', section: 'data' })}
              >
                <span className="table-icon" style={{ color: c.color }}>
                  <Database size={19} />
                </span>
                <span>
                  {c.name}
                  <small>{c.url}</small>
                </span>
                <span className={'badge ' + (c.id === active?.id ? 'badge-green' : '')}>
                  {c.id === active?.id ? 'Selezionata' : 'Configurata'}
                </span>
              </button>
            ))
          ) : (
            <p className="px-6 py-8 text-sm text-muted">Nessuna connessione configurata.</p>
          )}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>
              <ShieldCheck size={17} />
              Attività e sicurezza
            </h2>
          </div>
          {errors.data?.length ? (
            <div className="error-list">
              {errors.data.slice(0, 3).map((e) => (
                <div key={e.id}>
                  <AlertCircle size={16} />
                  <span>
                    {e.message}
                    <small>{new Date(e.createdAt).toLocaleString('it-IT')}</small>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="security-content">
              <span className="security-icon">
                <ShieldCheck size={27} />
              </span>
              <h3>Nessun errore registrato</h3>
              <p>
                I token sono cifrati con AES-256-GCM.
                <br />
                Le richieste rispettano la tua allowlist.
              </p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
function ChevronArrow() {
  return <ArrowUpRight size={16} />;
}
function Stat({
  icon,
  label,
  value,
  note,
}: {
  icon: React.ReactNode;
  label: string;
  value?: string | number;
  note: string;
}) {
  return (
    <section className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <strong>{value ?? '—'}</strong>
      <small>{note}</small>
    </section>
  );
}
