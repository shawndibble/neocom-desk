import type { EsiEndpointId } from '@/esi/registry';
import { createLocalSetting } from '@/lib/useLocalSetting';

export interface AppraisalOwnedPref {
  enabled: boolean | null;
  includeShips: boolean;
  stationId: number | null;
  everywhere: boolean;
}

export const DEFAULT_APPRAISAL_OWNED_PREF: AppraisalOwnedPref = {
  enabled: null,
  includeShips: false,
  stationId: null,
  everywhere: false,
};

export const OWNED_MODES = ['spare', 'ships', 'hide'] as const;

export type OwnedMode = (typeof OWNED_MODES)[number];

export function ownedModeOf(pref: AppraisalOwnedPref): OwnedMode {
  if (pref.enabled === false) return 'hide';
  return pref.includeShips ? 'ships' : 'spare';
}

export function withOwnedMode(pref: AppraisalOwnedPref, mode: OwnedMode): AppraisalOwnedPref {
  return mode === 'hide'
    ? { ...pref, enabled: false }
    : { ...pref, enabled: true, includeShips: mode === 'ships' };
}

export const useAppraisalOwnedPref = createLocalSetting<AppraisalOwnedPref>({
  key: 'appraisalMinusOwned',
  defaultValue: DEFAULT_APPRAISAL_OWNED_PREF,
  parse: (raw) => {
    if (raw === null || typeof raw !== 'object') return null;
    const { enabled, includeShips, stationId, everywhere } = raw as Record<string, unknown>;
    if (typeof enabled !== 'boolean' && enabled !== null) return null;
    return {
      enabled,
      includeShips: includeShips === true,
      stationId: typeof stationId === 'number' && Number.isFinite(stationId) ? stationId : null,
      everywhere: everywhere === true,
    };
  },
});

export const ASSETS_ENDPOINTS: readonly EsiEndpointId[] = ['getCharacterAssets'];

export const OWNED_EVERYWHERE = 'all' as const;
