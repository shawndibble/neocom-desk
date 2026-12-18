import { isPlainRecord } from './guards.js';
import { DAY_MS } from './timeConstants.js';

export const OFFICER_NOTIFY_RECENT_DAYS = 30;
export const OFFICER_NOTIFY_MAX = 25;

const RECENT_MS = OFFICER_NOTIFY_RECENT_DAYS * DAY_MS;

export function recentEditorIds(officers: readonly unknown[], now: number): number[] {
  return officers
    .flatMap((raw) => {
      if (!isPlainRecord(raw) || raw.canEdit !== true) return [];
      const { characterId, checkedAt } = raw;
      if (typeof characterId !== 'number' || !Number.isSafeInteger(characterId)) return [];
      if (typeof checkedAt !== 'number' || now - checkedAt >= RECENT_MS) return [];
      return [{ characterId, checkedAt }];
    })
    .sort((a, b) => b.checkedAt - a.checkedAt || a.characterId - b.characterId)
    .map((entry) => entry.characterId);
}

export async function finishedWithin(task: Promise<void>, budgetMs: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), budgetMs);
  });
  try {
    return await Promise.race([task.then(() => true as const), timedOut]);
  } finally {
    clearTimeout(timer);
  }
}
