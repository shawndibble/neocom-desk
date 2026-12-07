import { createSyncedSetting } from '@/lib/useSyncedSetting';
import { isPlainRecord } from '@/engine/guards';
import { DAY_HOURS, type PlayHours } from '@/engine/activityHours';

export const PLAY_HOURS_KEY = 'sync.playHours';

function isHour(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < DAY_HOURS;
}

export function parsePlayHours(raw: unknown): PlayHours | null {
  if (!isPlainRecord(raw)) return null;
  const { start, end } = raw;
  if (!isHour(start) || !isHour(end) || start === end) return null;
  return { start, end };
}

export const usePlayHours = createSyncedSetting<PlayHours | null>({
  key: PLAY_HOURS_KEY,
  defaultValue: null,
  parse: (raw) => (raw === null ? null : parsePlayHours(raw)),
});
