import { createLocalSetting } from '@/lib/useLocalSetting';
import { SPACE_KINDS, isSpaceKind, type SpaceKind } from '@/engine/space';
import { OVER_RATE_FILTERS, type OverRateFilter } from './overRateFilter';

export const COURIER_FILTER_SETTING_KEY = 'contractSearchCourierFilter';

export interface StoredCourierFilter {
  fromSystemId: number | null;
  toSystemId: number | null;
  originRegionId: number | null;
  destinationRegionId: number | null;
  destinationSpace: readonly SpaceKind[];
  hideUncompletable: boolean;
  overRate: OverRateFilter;
  minReward: string;
  maxCollateral: string;
  maxVolume: string;
  minDays: string;
  maxPickupJumps: string;
}

export const DEFAULT_COURIER_FILTER: StoredCourierFilter = {
  fromSystemId: null,
  toSystemId: null,
  originRegionId: null,
  destinationRegionId: null,
  destinationSpace: SPACE_KINDS,
  hideUncompletable: false,
  overRate: 'all',
  minReward: '',
  maxCollateral: '',
  maxVolume: '',
  minDays: '',
  maxPickupJumps: '',
};

function isOverRateFilter(raw: unknown): raw is OverRateFilter {
  return typeof raw === 'string' && (OVER_RATE_FILTERS as readonly string[]).includes(raw);
}

export function parseStoredCourierFilter(raw: unknown): StoredCourierFilter | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.originRegionId !== null && typeof r.originRegionId !== 'number') return null;
  if (r.destinationRegionId !== null && typeof r.destinationRegionId !== 'number') return null;
  if (!Array.isArray(r.destinationSpace) || !r.destinationSpace.every(isSpaceKind)) return null;
  if (typeof r.hideUncompletable !== 'boolean') return null;
  if (!isOverRateFilter(r.overRate)) return null;
  if (typeof r.minReward !== 'string') return null;
  if (typeof r.maxCollateral !== 'string') return null;
  if (typeof r.maxVolume !== 'string') return null;
  if (typeof r.minDays !== 'string') return null;
  if (r.maxPickupJumps !== undefined && typeof r.maxPickupJumps !== 'string') return null;
  return {
    fromSystemId: typeof r.fromSystemId === 'number' ? r.fromSystemId : null,
    toSystemId: typeof r.toSystemId === 'number' ? r.toSystemId : null,
    originRegionId: r.originRegionId as number | null,
    destinationRegionId: r.destinationRegionId as number | null,
    destinationSpace: r.destinationSpace as SpaceKind[],
    hideUncompletable: r.hideUncompletable,
    overRate: r.overRate,
    minReward: r.minReward,
    maxCollateral: r.maxCollateral,
    maxVolume: r.maxVolume,
    minDays: r.minDays,
    maxPickupJumps: typeof r.maxPickupJumps === 'string' ? r.maxPickupJumps : '',
  };
}

export const useCourierFilterPref = createLocalSetting<StoredCourierFilter>({
  key: COURIER_FILTER_SETTING_KEY,
  defaultValue: DEFAULT_COURIER_FILTER,
  parse: parseStoredCourierFilter,
});
