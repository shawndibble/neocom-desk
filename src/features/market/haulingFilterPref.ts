import { createLocalSetting } from '@/lib/useLocalSetting';
import { DAILY_JOB_HUBS, type TradeHub } from '@/market/hubs';
import { DEFAULT_HAULING_CATEGORY_ID, isHaulingCategoryId } from './haulingCategories';
import { HAUL_SHAPES, type HaulShape } from './haulingData';

export const HAULING_FILTER_SETTING_KEY = 'haulingFilter';

export type HaulingDemandFilter = 'steady' | 'any';

export const LOOP_HUB_IDS = DAILY_JOB_HUBS.map((hub) => hub.id);

export interface HaulingRowFilter {
  days: number;
  margin: number;
  demand: HaulingDemandFilter;
  maxprice: number | null;
  cat: number;
}

export interface StoredHaulingFilter extends HaulingRowFilter {
  shape: HaulShape;
  hubs: readonly TradeHub['id'][];
}

export const DEFAULT_HAULING_FILTER: StoredHaulingFilter = {
  days: 14,
  margin: 3,
  demand: 'steady',
  maxprice: null,
  cat: DEFAULT_HAULING_CATEGORY_ID,
  shape: 'one',
  hubs: LOOP_HUB_IDS,
};

function parseHubs(raw: unknown): StoredHaulingFilter['hubs'] {
  const known: readonly unknown[] = LOOP_HUB_IDS;
  return Array.isArray(raw) && raw.every((id) => known.includes(id))
    ? (raw as TradeHub['id'][])
    : DEFAULT_HAULING_FILTER.hubs;
}

export function parseStoredHaulingFilter(raw: unknown): StoredHaulingFilter | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const days = record.days;
  const margin = record.margin;
  const demand = record.demand;
  if (typeof days !== 'number' || typeof margin !== 'number') return null;
  if (demand !== 'steady' && demand !== 'any') return null;
  const maxprice =
    Number.isSafeInteger(record.maxprice) && (record.maxprice as number) > 0
      ? (record.maxprice as number)
      : null;
  const cat =
    typeof record.cat === 'number' && isHaulingCategoryId(record.cat)
      ? record.cat
      : DEFAULT_HAULING_CATEGORY_ID;
  const shape = HAUL_SHAPES.find((s) => s === record.shape) ?? DEFAULT_HAULING_FILTER.shape;
  const hubs = parseHubs(record.hubs);
  return { days, margin, demand, maxprice, cat, shape, hubs };
}

export const useHaulingFilterPref = createLocalSetting<StoredHaulingFilter>({
  key: HAULING_FILTER_SETTING_KEY,
  defaultValue: DEFAULT_HAULING_FILTER,
  parse: parseStoredHaulingFilter,
  internal: true,
});
