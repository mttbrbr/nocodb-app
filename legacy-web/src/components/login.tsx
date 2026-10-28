'use client';
import { useState } from 'react';
import { Database, ArrowRight, ShieldCheck, LoaderCircle } from 'lucide-react';
import { api } from '@/lib/client';
import { Button } from './ui/button';
export function Login({ onLogin }: { onLogin: () => void }) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <main className="login-page">
      <div className="login-brand">
        <span className="brand-icon">
          <Database size={24} />
        </span>{' '}
        NocoDB <span className="text-muted font-normal">Manager</span>
      </div>
      <div className="login-card">
        <span className="eyebrow">IL TUO WORKSPACE, SOTTO CONTROLLO</span>
        <h1>Bentornato.</h1>
        <p className="text-muted mb-7">Accedi per gestire le tue istanze NocoDB.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            const f = new FormData(e.currentTarget);
            try {
              await api('auth/login', 'POST', {
                username: f.get('username'),
                password: f.get('password'),
              });
              onLogin();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Nome utente
            <input name="username" autoComplete="username" defaultValue="admin" required />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          {error && (
            <p role="alert" className="error-box">
              {error}
            </p>
          )}
          <Button className="w-full mt-2" disabled={busy}>
            {busy ? <LoaderCircle className="animate-spin" size={16} /> : <ArrowRight size={16} />}
            Accedi al workspace
          </Button>
        </form>
        <div className="login-foot">
          <ShieldCheck size={16} /> Credenziali e dati restano sul tuo server.
        </div>
      </div>
      <p className="text-xs text-muted mt-8">Self-hosted. Indipendente. Il controllo è tuo.</p>
    </main>
  );
}
