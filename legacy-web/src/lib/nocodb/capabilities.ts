import type { Capability } from './types';
export type Feature = 'write' | 'schema' | 'relations' | 'attachments';
const denied = new Map<string, { until: number; reason: string }>();
export function rememberDenied(scope: string, feature: Feature, reason: string) {
  denied.set(scope + ':' + feature, { until: Date.now() + 300000, reason });
}
export function featureCapability(scope: string, feature: Feature, readOnly: boolean): Capability {
  if (readOnly) return { available: false, reason: 'Profilo in sola lettura.' };
  const item = denied.get(scope + ':' + feature);
  if (item && item.until > Date.now()) return { available: false, reason: item.reason };
  denied.delete(scope + ':' + feature);
  return {
    available: true,
    reason:
      'Endpoint disponibile nelle specifiche; permessi e licenza verificati da NocoDB a ogni operazione.',
  };
}
