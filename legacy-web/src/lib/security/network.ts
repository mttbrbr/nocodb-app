import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
import { AppError } from '../errors';
export type Address = { address: string; family: number };
export type Resolve = (host: string) => Promise<Address[]>;
const resolve: Resolve = (host) => lookup(host, { all: true, verbatim: true });
function rules(name: string) {
  return (process.env[name] ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}
export function isPrivate(address: string) {
  try {
    const a = ipaddr.process(address);
    return a.range() !== 'unicast';
  } catch {
    return true;
  }
}
export async function authorizeDestination(
  url: URL,
  allowHttp: boolean,
  resolver: Resolve = resolve,
) {
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
    throw new AppError(400, 'Destinazione non valida.');
  if (url.protocol === 'http:' && !allowHttp)
    throw new AppError(400, 'HTTP non autorizzato per questo profilo.');
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase(),
    port = url.port || (url.protocol === 'https:' ? '443' : '80');
  const target = `${url.hostname.toLowerCase()}:${port}`;
  if (!rules('NOCODB_ALLOWED_HOSTS').includes(target))
    throw new AppError(403, `Destinazione ${target} non autorizzata in NOCODB_ALLOWED_HOSTS.`);
  const addresses = ipaddr.isValid(host)
    ? [{ address: host, family: ipaddr.parse(host).kind() === 'ipv6' ? 6 : 4 }]
    : await resolver(host);
  if (!addresses.length) throw new AppError(502, 'Il nome del server non può essere risolto.');
  for (const a of addresses) {
    const parsed = ipaddr.process(a.address);
    if (
      ['multicast', 'broadcast', 'unspecified', 'reserved', 'linkLocal'].includes(parsed.range()) ||
      ['169.254.169.254', '100.100.100.200', 'fd00:ec2::254'].includes(parsed.toString())
    )
      throw new AppError(403, 'Indirizzo di rete riservato non consentito.');
    if (isPrivate(a.address) && !rules('NOCODB_PRIVATE_HOSTS').includes(target))
      throw new AppError(
        403,
        'Destinazione LAN, localhost o Docker non autorizzata in NOCODB_PRIVATE_HOSTS.',
      );
  }
  return addresses;
}
