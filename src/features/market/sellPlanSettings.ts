import type { MinListGain } from '@/engine/market/appraisalSellGroups';
import { isFiniteNumber, isRecord } from '@/engine/guards';
import { createLocalSetting } from '@/lib/useLocalSetting';

export const DEFAULT_MIN_LIST_GAIN: MinListGain = { unit: 'isk', value: 0 };

export function parseMinListGain(raw: unknown): MinListGain | null {
  if (!isRecord(raw)) return null;
  const { unit, value } = raw;
  if (unit !== 'isk' && unit !== 'pct') return null;
  if (!isFiniteNumber(value) || value < 0) return null;
  return { unit, value };
}

export const useMinListGain = createLocalSetting<MinListGain>({
  key: 'appraisalMinListGain',
  defaultValue: DEFAULT_MIN_LIST_GAIN,
  parse: parseMinListGain,
});
