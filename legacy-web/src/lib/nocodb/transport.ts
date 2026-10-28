import { Readable } from 'node:stream';
import { Agent, request, FormData as UndiciFormData } from 'undici';
import { authorizeDestination } from '../security/network';
import { decrypt } from '../security/crypto';
import { AppError, upstreamError } from '../errors';
import type { Profile } from './types';
export type Call = (path: string, method?: string, body?: unknown) => Promise<unknown>;
export async function send(
  profile: Profile,
  path: string,
  method = 'GET',
  body?: unknown,
  binary = false,
) {
  const base = new URL(profile.url.endsWith('/') ? profile.url : profile.url + '/');
  const url = new URL(base.pathname.replace(/\/$/, '') + path, base.origin);
  if (url.origin !== base.origin) throw new AppError(403, 'Destinazione non autorizzata.');
  for (let attempt = 0; ; attempt++) {
    let agent: Agent | undefined;
    try {
      const addresses = await authorizeDestination(url, profile.allowHttp);
      // Pin the verified address in the socket lookup. TLS still validates the original hostname.
      agent = new Agent({
        connect: {
          lookup: (_hostname, options, callback) => {
            const a = addresses[0];
            if (options.all) callback(null, addresses);
            else callback(null, a.address, a.family);
          },
        },
      });
      const headers: Record<string, string> = {
        'xc-token': decrypt(profile.encryptedToken),
        accept: binary ? '*/*' : 'application/json',
      };
      const data =
        body instanceof FormData
          ? (() => {
              const form = new UndiciFormData();
              for (const [k, v] of body.entries()) form.append(k, v);
              return form;
            })()
          : body === undefined
            ? undefined
            : JSON.stringify(body);
      if (data && !(body instanceof FormData)) headers['content-type'] = 'application/json';
      const response = await request(url, {
        method: method as 'GET',
        headers,
        body: data,
        dispatcher: agent,
        signal: AbortSignal.timeout(profile.timeout),
        headersTimeout: profile.timeout,
        bodyTimeout: profile.timeout,
      });
      if (response.statusCode >= 300 && response.statusCode < 400) {
        await response.body.dump();
        throw new AppError(
          403,
          'Redirect NocoDB bloccato. Configura direttamente la destinazione autorizzata.',
        );
      }
      if (response.statusCode >= 400) {
        await response.body.dump();
        throw upstreamError(response.statusCode);
      }
      if (binary) {
        const currentAgent = agent;
        const stream = Readable.toWeb(response.body, {
          strategy: { highWaterMark: 65536, size: (chunk: Uint8Array) => chunk.byteLength },
        }) as ReadableStream<Uint8Array>;
        response.body.once('close', () => {
          void currentAgent.close();
        });
        agent = undefined;
        return {
          stream,
          contentType: String(response.headers['content-type'] ?? 'application/octet-stream'),
        };
      }
      const raw = await response.body.text();
      if (!raw) return null;
      try {
        return JSON.parse(raw) as unknown;
      } catch {
        throw new AppError(502, 'Risposta NocoDB non valida. Verifica URL e versione API.');
      }
    } catch (error) {
      const e =
        error instanceof AppError
          ? error
          : new AppError(
              502,
              (error as Error).name === 'TimeoutError'
                ? 'Timeout della connessione NocoDB.'
                : 'Server non raggiungibile, DNS non valido o errore TLS/rete.',
            );
      if (
        method === 'GET' &&
        attempt < profile.retries &&
        [429, 502, 503, 504].includes(e.status)
      ) {
        await new Promise((r) => setTimeout(r, Math.min(250 * 2 ** attempt, 2000)));
        continue;
      }
      throw e;
    } finally {
      await agent?.close();
    }
  }
}
export function transport(profile: Profile): Call {
  return (path, method, body) => send(profile, path, method, body);
}
