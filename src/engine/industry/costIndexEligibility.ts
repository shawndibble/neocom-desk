import { securityBand } from '@/engine/securityStatus';
import type { IndustryActivity } from './types';

export function costIndexEligibility(
  activity: IndustryActivity,
  npcIndustrySystems: ReadonlySet<number> | null
): (systemId: number, security: number | undefined) => boolean {
  return (systemId, security) =>
    activity === 'reaction'
      ? security === undefined || securityBand(security) !== 'highsec'
      : npcIndustrySystems === null || npcIndustrySystems.has(systemId);
}
