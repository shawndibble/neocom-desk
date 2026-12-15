import { JUMP_RANGES, snapJumpRange, type JumpRange } from '@/engine/route/jumpRange';
import { createLocalSetting } from '@/lib/useLocalSetting';
import { SPACE_KINDS, isSpaceKind, type SpaceKind } from '@/engine/space';
import { OVER_RATE_FILTERS, type OverRateFilter } from './overRateFilter';

export const COURIER_FILTER_SETTING_KEY = 'contractSearchCourierFilter';

export type DeliveryRange = Exclude<JumpRange, 'any'>;

export const DELIVERY_RANGES: readonly DeliveryRange[] = JUMP_RANGES.filter(
  (range) => range !== 'any'
);

function toDeliveryRange(raw: string): DeliveryRange {
  const range = snapJumpRange(raw);
  return range === 'any' ? 'system' : range;
}

export interface StoredCourierFilter {
  fromSystemId: number | null;
  toSystemId: number | null;
  destinationSpace: readonly SpaceKind[];
  hideUncompletable: boolean;
  overRate: OverRateFilter;
  minReward: string;
  maxCollateral: string;
  maxVolume: string;
  minDays: string;
  maxPickupJumps: JumpRange;
  maxDeliveryJumps: DeliveryRange;
}

export const DEFAULT_COURIER_FILTER: StoredCourierFilter = {
  fromSystemId: null,
  toSystemId: null,
  destinationSpace: SPACE_KINDS,
  hideUncompletable: false,
  overRate: 'all',
  minReward: '',
  maxCollateral: '',
  maxVolume: '',
  minDays: '',
  maxPickupJumps: 'any',
  maxDeliveryJumps: 'system',
};

function isOverRateFilter(raw: unknown): raw is OverRateFilter {
  return typeof raw === 'string' && (OVER_RATE_FILTERS as readonly string[]).includes(raw);
}

export function parseStoredCourierFilter(raw: unknown): StoredCourierFilter | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.destinationSpace) || !r.destinationSpace.every(isSpaceKind)) return null;
  if (typeof r.hideUncompletable !== 'boolean') return null;
  if (!isOverRateFilter(r.overRate)) return null;
  if (typeof r.minReward !== 'string') return null;
  if (typeof r.maxCollateral !== 'string') return null;
  if (typeof r.maxVolume !== 'string') return null;
  if (typeof r.minDays !== 'string') return null;
  if (r.maxPickupJumps !== undefined && typeof r.maxPickupJumps !== 'string') return null;
  if (r.maxDeliveryJumps !== undefined && typeof r.maxDeliveryJumps !== 'string') return null;
  return {
    fromSystemId: typeof r.fromSystemId === 'number' ? r.fromSystemId : null,
    toSystemId: typeof r.toSystemId === 'number' ? r.toSystemId : null,
    destinationSpace: r.destinationSpace as SpaceKind[],
    hideUncompletable: r.hideUncompletable,
    overRate: r.overRate,
    minReward: r.minReward,
    maxCollateral: r.maxCollateral,
    maxVolume: r.maxVolume,
    minDays: r.minDays,
    maxPickupJumps: snapJumpRange(r.maxPickupJumps ?? ''),
    maxDeliveryJumps: toDeliveryRange(r.maxDeliveryJumps ?? ''),
  };
}

export const useCourierFilterPref = createLocalSetting<StoredCourierFilter>({
  key: COURIER_FILTER_SETTING_KEY,
  defaultValue: DEFAULT_COURIER_FILTER,
  parse: parseStoredCourierFilter,
  internal: true,
});
