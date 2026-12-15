import { DAY_MS } from '@/lib/age';
import type { CorpBoardItem } from './board';

export const DUE_SOON_WINDOW_MS = DAY_MS;

export interface DueSoonCount {
  total: number;
  overdue: number;
}

export function dueSoon(
  items: readonly CorpBoardItem[],
  nowMs: number,
  windowMs: number = DUE_SOON_WINDOW_MS
): DueSoonCount {
  let total = 0;
  let overdue = 0;
  for (const item of items) {
    if (item.timing === 'untimed') continue;
    if (item.timing === 'passed') {
      total += 1;
      overdue += 1;
      continue;
    }
    if (item.deadlineMs === null) continue;
    if (item.deadlineMs - nowMs > windowMs) continue;
    total += 1;
    if (item.deadlineMs <= nowMs) overdue += 1;
  }
  return { total, overdue };
}
