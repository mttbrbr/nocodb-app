'use client';
import { useEffect, useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Database,
  LayoutDashboard,
  PlugZap,
  Settings,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Plus,
  Search,
  Sun,
  Moon,
  LogOut,
  ShieldAlert,
  PanelLeft,
  Command,
  Table2,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { api, useUI, useSettings, type Connection } from '@/lib/client';
import type { Entity } from '@/lib/nocodb/types';
import { HTTP_WARNING } from '@/lib/validations/connection';
import { Connections } from './connections';
import { Dashboard } from './dashboard';
import { DataBrowser } from './data-browser';
import { SettingsPage } from './settings';
import { Login } from './login';
import { Button } from './ui/button';
export function Manager() {
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null),
    [mobile, setMobile] = useState(false);
  const ui = useUI(),
    qc = useQueryClient();
  useEffect(() => {
    api('auth/session')
      .then(() => setLoggedIn(true))
      .catch(() => setLoggedIn(false));
    const expired = () => {
      setLoggedIn(false);
      qc.clear();
    };
    window.addEventListener('session-expired', expired);
    return () => window.removeEventListener('session-expired', expired);
  }, [qc]);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', ui.theme === 'dark');
  }, [ui.theme]);
  const connections = useQuery({
    queryKey: ['connections'],
    queryFn: () => api<Connection[]>('connections'),
    enabled: loggedIn === true,
  });
  const active = connections.data?.find((c) => c.id === ui.activeId);
  const settings = useSettings(loggedIn === true),
    defaultApplied = useRef(false);
  useEffect(() => {
    if (loggedIn && connections.isSuccess && settings.isSuccess && !defaultApplied.current) {
      defaultApplied.current = true;
      const id = String(settings.data.preferences.defaultConnection ?? '');
      if (!useUI.getState().activeId && connections.data.some((c) => c.id === id))
        ui.set({ activeId: id, baseId: '', tableId: '' });
    }
  }, [loggedIn, connections.isSuccess, connections.data, settings.isSuccess, settings.data, ui]);
  if (loggedIn === null)
    return (
      <div className="boot-screen">
        <Database className="animate-pulse" size={38} />
        <span>Caricamento workspace…</span>
      </div>
    );
  if (!loggedIn) return <Login onLogin={() => setLoggedIn(true)} />;
  return (
    <div
      className={
        'app-shell ' + (ui.collapsed ? 'sidebar-small ' : '') + (mobile ? 'sidebar-open' : '')
      }
    >
      <aside className="sidebar">
        <button className="brand" onClick={() => ui.set({ section: 'dashboard' })}>
          <span className="brand-icon">
            <Database size={23} />
          </span>
          {!ui.collapsed && (
            <span>
              NocoDB <small>MANAGER</small>
            </span>
          )}
        </button>
        <div className="workspace-selector">
          <span className="workspace-avatar">P</span>
          {!ui.collapsed && (
            <>
              <span>
                Workspace personale<small>Self-hosted</small>
              </span>
              <ChevronDown size={15} />
            </>
          )}
        </div>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="main-nav">
          <Nav
            icon={<LayoutDashboard size={18} />}
            text="Panoramica"
            selected={ui.section === 'dashboard'}
            onClick={() => {
              ui.set({ section: 'dashboard' });
              setMobile(false);
            }}
          />
          <Nav
            icon={<PlugZap size={18} />}
            text="Connessioni"
            count={connections.data?.length}
            selected={ui.section === 'connections'}
            onClick={() => {
              ui.set({ section: 'connections' });
              setMobile(false);
            }}
          />
          <Nav
            icon={<Table2 size={18} />}
            text="Esplora dati"
            selected={ui.section === 'data'}
            onClick={() => {
              ui.set({ section: 'data' });
              setMobile(false);
            }}
          />
        </nav>
        {!ui.collapsed && (
          <>
            <div className="sidebar-label flex justify-between">
              LE TUE BASI
              <button
                aria-label="Gestisci connessioni"
                onClick={() => ui.set({ section: 'connections' })}
              >
                <Plus size={14} />
              </button>
            </div>
            <div className="sidebar-tree">
              {active ? (
                <BaseTree connection={active} close={() => setMobile(false)} />
              ) : (
                <p className="px-4 text-xs text-muted leading-5">
                  Connetti un’istanza per esplorare le tue basi.
                </p>
              )}
            </div>
          </>
        )}
        <div className="sidebar-bottom">
          <Nav
            icon={<Settings size={18} />}
            text="Impostazioni"
            selected={ui.section === 'settings'}
            onClick={() => {
              ui.set({ section: 'settings' });
              setMobile(false);
            }}
          />
          <div className="sidebar-profile">
            <span className="user-avatar">A</span>
            {!ui.collapsed && (
              <span>
                Amministratore<small>Sessione locale</small>
              </span>
            )}
            <button
              title="Comprimi sidebar"
              aria-label="Comprimi sidebar"
              onClick={() => ui.set({ collapsed: !ui.collapsed })}
            >
              {ui.collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
            </button>
          </div>
        </div>
      </aside>
      {mobile && (
        <button
          className="mobile-scrim"
          aria-label="Chiudi navigazione"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="main-shell">
        <header className="topbar">
          <div className="flex items-center gap-3">
            <button
              className="mobile-menu"
              aria-label="Apri navigazione"
              onClick={() => setMobile(true)}
            >
              <PanelLeft size={20} />
            </button>
            <span className="breadcrumb">
              Workspace <ChevronRight size={13} />{' '}
              <strong>
                {
                  {
                    dashboard: 'Panoramica',
                    connections: 'Connessioni',
                    data: 'Esplora dati',
                    settings: 'Impostazioni',
                  }[ui.section]
                }
              </strong>
            </span>
          </div>
          <div className="topbar-right">
            {active && (
              <span className="active-indicator">
                <i style={{ background: active.color }} />
                {active.name}
              </span>
            )}
            <button
              aria-label="Cambia tema"
              title="Cambia tema"
              onClick={() => ui.set({ theme: ui.theme === 'light' ? 'dark' : 'light' })}
            >
              {ui.theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            <button
              aria-label="Esci"
              title="Esci"
              onClick={async () => {
                await api('auth/session', 'DELETE');
                qc.clear();
                setLoggedIn(false);
              }}
            >
              <LogOut size={18} />
            </button>
            <span className="user-avatar small">A</span>
          </div>
        </header>
        {active?.url.startsWith('http:') && (
          <div className="http-banner" role="status">
            <ShieldAlert size={17} />
            <span>
              <strong>Connessione non cifrata · {active.name}.</strong> {HTTP_WARNING}
            </span>
          </div>
        )}
        <main className="page-content">
          {connections.isError ? (
            <div className="error-box">
              {connections.error.message}
              <Button variant="outline" onClick={() => connections.refetch()}>
                Riprova
              </Button>
            </div>
          ) : connections.isLoading ? (
            <div className="skeleton h-48" />
          ) : ui.section === 'connections' ? (
            <Connections connections={connections.data ?? []} />
          ) : ui.section === 'settings' ? (
            <SettingsPage connections={connections.data ?? []} />
          ) : ui.section === 'data' ? (
            <DataBrowser connection={active} />
          ) : (
            <Dashboard connections={connections.data ?? []} active={active} />
          )}
        </main>
        <footer className="app-footer">
          <span>
            <i />
            NocoDB Manager · Self-hosted
          </span>
          <span>I tuoi dati, la tua infrastruttura.</span>
        </footer>
      </div>
    </div>
  );
}
function Nav({
  icon,
  text,
  selected,
  onClick,
  count,
}: {
  icon: React.ReactNode;
  text: string;
  selected: boolean;
  onClick: () => void;
  count?: number;
}) {
  return (
    <button
      aria-label={text}
      title={text}
      className={'nav-item ' + (selected ? 'selected' : '')}
      onClick={onClick}
    >
      {icon}
      <span>{text}</span>
      {count !== undefined && <small>{count}</small>}
    </button>
  );
}
function BaseTree({ connection, close }: { connection: Connection; close: () => void }) {
  const ui = useUI();
  const [search, setSearch] = useState('');
  const bases = useQuery({
    queryKey: ['bases', connection.id],
    queryFn: () => api<Entity[]>(`connections/${connection.id}/bases`),
  });
  return (
    <>
      <div className="tree-search">
        <Search size={13} />
        <input
          aria-label="Cerca tabelle"
          placeholder="Cerca una tabella…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Command size={12} />
      </div>
      <select
        aria-label="Connessione attiva"
        className="sidebar-connection-select"
        value={connection.id}
        onChange={(e) => ui.set({ activeId: e.target.value, baseId: '', tableId: '' })}
      >
        <ConnectionOptions />
      </select>
      {bases.isLoading ? (
        <div className="skeleton h-20 mx-4" />
      ) : bases.isError ? (
        <p className="field-error px-4">
          {bases.error.message}
          <button onClick={() => bases.refetch()} aria-label="Riprova basi">
            <RefreshCw size={14} />
          </button>
        </p>
      ) : (
        bases.data?.map((b) => (
          <TreeBase key={b.id} base={b} connection={connection} search={search} close={close} />
        ))
      )}
      {bases.data?.length === 0 && (
        <p className="text-xs text-muted px-4">Nessuna base accessibile.</p>
      )}
    </>
  );
}
function ConnectionOptions() {
  const q = useQuery({
    queryKey: ['connections'],
    queryFn: () => api<Connection[]>('connections'),
  });
  return q.data?.map((c) => (
    <option key={c.id} value={c.id}>
      {c.name}
    </option>
  ));
}
function TreeBase({
  base,
  connection,
  search,
  close,
}: {
  base: Entity;
  connection: Connection;
  search: string;
  close: () => void;
}) {
  const ui = useUI();
  const [open, setOpen] = useState(ui.baseId === base.id);
  const tables = useQuery({
    queryKey: ['tables', connection.id, base.id],
    queryFn: () => api<Entity[]>(`connections/${connection.id}/bases/${base.id}/tables`),
    enabled: open || !!search,
  });
  return (
    <div className="tree-base">
      <button className="tree-base-label" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <Layers size={15} />
        <span>{base.title}</span>
      </button>
      {(open || search) && (
        <div className="tree-tables">
          {tables.isLoading ? (
            <span className="text-xs text-muted px-3">Caricamento…</span>
          ) : tables.isError ? (
            <span className="field-error">{tables.error.message}</span>
          ) : (
            tables.data
              ?.filter((t) => t.title.toLowerCase().includes(search.toLowerCase()))
              .map((t) => (
                <TreeTable key={t.id} table={t} base={base} connection={connection} close={close} />
              ))
          )}
        </div>
      )}
    </div>
  );
}
export type Recent = Entity & { baseId: string; connectionId: string };

function TreeTable({
  table,
  base,
  connection,
  close,
}: {
  table: Entity;
  base: Entity;
  connection: Connection;
  close: () => void;
}) {
  const ui = useUI(),
    settings = useSettings(),
    [open, setOpen] = useState(false);
  const views = useQuery({
    queryKey: ['views', `connections/${connection.id}/bases/${base.id}/tables/${table.id}`],
    queryFn: () =>
      api<{ views: Entity[]; available: boolean; reason?: string }>(
        `connections/${connection.id}/bases/${base.id}/tables/${table.id}/views`,
      ),
    enabled: open,
  });
  function navigate(view = '') {
    ui.set({
      baseId: base.id,
      tableId: table.id,
      nativeViewId: view,
      openRecordId: '',
      section: 'data',
    });
    const old = (settings.data?.preferences.recent ?? []) as Recent[];
    void settings.save(
      'recent',
      [
        { connectionId: connection.id, baseId: base.id, ...table },
        ...old.filter((r) => !(r.id === table.id && r.connectionId === connection.id)),
      ].slice(0, 10),
    );
    close();
  }
  return (
    <>
      <div className="tree-table-row">
        <button
          className={ui.tableId === table.id && ui.baseId === base.id ? 'active' : ''}
          onClick={() => navigate()}
        >
          <Table2 size={14} />
          {table.title}
        </button>
        <button aria-label={`Viste di ${table.title}`} onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>
      </div>
      {open && (
        <div className="tree-views">
          {views.isLoading ? (
            <span className="text-xs text-muted">Caricamento…</span>
          ) : views.data?.available ? (
            views.data.views.map((v) => (
              <button key={v.id} onClick={() => navigate(v.id)}>
                <Table2 size={11} />
                {v.title}
              </button>
            ))
          ) : (
            <span className="text-xs text-muted" title={views.data?.reason ?? views.error?.message}>
              Viste non disponibili
            </span>
          )}
        </div>
      )}
    </>
  );
}
