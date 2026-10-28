import { AppError } from '../errors';
import { transport } from './transport';
import { V2Adapter } from './v2';
import { V3Adapter } from './v3';
import type { Profile } from './types';
export async function adapter(profile: Profile) {
  const call = transport(profile);
  if (
    profile.apiVersion === 'v2' ||
    (profile.detectedVersion === 'v2' && profile.apiVersion === 'auto')
  )
    return new V2Adapter(call);
  if (
    profile.apiVersion === 'v3' ||
    (profile.detectedVersion === 'v3' && profile.apiVersion === 'auto')
  )
    return new V3Adapter(call);
  const v3 = new V3Adapter(call);
  try {
    await v3.probe(profile.baseId);
    return v3;
  } catch (e) {
    if (!(e instanceof AppError) || ![404, 405, 501].includes(e.status)) throw e;
  }
  const v2 = new V2Adapter(call);
  await v2.probe(profile.baseId);
  return v2;
}
