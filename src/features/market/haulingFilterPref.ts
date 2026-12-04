import { createLocalSetting } from '@/lib/useLocalSetting';
import { DEFAULT_HAULING_CATEGORY_ID, isHaulingCategoryId } from './haulingCategories';

export const HAULING_FILTER_SETTING_KEY = 'haulingFilter';

export type HaulingDemandFilter = 'steady' | 'any';

export interface StoredHaulingFilter {
  days: number;
  margin: number;
  demand: HaulingDemandFilter;
  maxprice: number | null;
  cat: number;
}

export const DEFAULT_HAULING_FILTER: StoredHaulingFilter = {
  days: 14,
  margin: 3,
  demand: 'steady',
  maxprice: null,
  cat: DEFAULT_HAULING_CATEGORY_ID,
};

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
  return { days, margin, demand, maxprice, cat };
}

export const useHaulingFilterPref = createLocalSetting<StoredHaulingFilter>({
  key: HAULING_FILTER_SETTING_KEY,
  defaultValue: DEFAULT_HAULING_FILTER,
  parse: parseStoredHaulingFilter,
});
