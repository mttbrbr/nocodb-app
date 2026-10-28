'use client';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useQuery, useQueryClient } from '@tanstack/react-query';
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch('/api/' + path, {
    method,
    headers:
      body instanceof FormData
        ? {}
        : body === undefined
          ? {}
          : { 'content-type': 'application/json' },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 && data.code !== 'UPSTREAM' && !path.startsWith('auth/'))
      window.dispatchEvent(new Event('session-expired'));
    if (res.status === 403) window.dispatchEvent(new Event('capabilities-changed'));
    throw new Error(data.error ?? 'Richiesta non riuscita.');
  }
  return data as T;
}
export type Connection = {
  id: string;
  name: string;
  url: string;
  apiVersion: 'auto' | 'v2' | 'v3';
  detectedVersion?: string;
  hasToken: boolean;
  allowHttp: boolean;
  readOnly: boolean;
  timeout: number;
  retries: number;
  baseId: string;
  color: string;
  icon: 'database' | 'server' | 'cloud';
};
type UIState = {
  activeId: string;
  section: 'dashboard' | 'connections' | 'data' | 'settings';
  baseId: string;
  tableId: string;
  nativeViewId: string;
  openRecordId: string;
  theme: 'light' | 'dark';
  collapsed: boolean;
  set: (state: Partial<Omit<UIState, 'set'>>) => void;
};
export const useUI = create<UIState>()(
  persist(
    (set) => ({
      activeId: '',
      section: 'dashboard',
      baseId: '',
      tableId: '',
      nativeViewId: '',
      openRecordId: '',
      theme: 'light',
      collapsed: false,
      set: (state) => set(state),
    }),
    {
      name: 'ncm-ui',
      partialize: (s) => ({
        activeId: s.activeId,
        theme: s.theme,
        baseId: s.baseId,
        tableId: s.tableId,
      }),
    },
  ),
);
export type Settings = {
  preferences: Record<string, unknown>;
  security: {
    encryptionConfigured: boolean;
    secureCookie: boolean;
    allowedHosts: string[];
    privateHosts: string[];
    logLevel: string;
  };
  version: string;
};
export function useSettings(enabled = true) {
  const qc = useQueryClient();
  const result = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<Settings>('settings'),
    enabled,
  });
  return {
    ...result,
    save: async (key: string, value: unknown) => {
      await api('settings', 'PUT', { key, value });
      qc.setQueryData<Settings>(['settings'], (old) =>
        old ? { ...old, preferences: { ...old.preferences, [key]: value } } : old,
      );
    },
  };
}
export async function copyText(value: string) {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const input = document.createElement('textarea');
  input.value = value;
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  try {
    if (!document.execCommand('copy')) throw new Error('Copia non disponibile.');
  } finally {
    input.remove();
  }
}
