import { DAY_MS } from '@/lib/age';

export const LOGIN_HISTORY_DAYS = 30;

export interface CorpLoginRecord {
  corporationId: number;
  characterId: number;
  logonMs: number;
  seenAt: number;
}

export interface CorpLoginHistory {
  corporationId: number;
  since: number;
  logons: number[];
}

export const loginKey = ({
  corporationId,
  characterId,
  logonMs,
}: Pick<CorpLoginRecord, 'corporationId' | 'characterId' | 'logonMs'>): string =>
  `${corporationId}:${characterId}:${logonMs}`;

export const pruneBefore = (nowMs: number): number => nowMs - LOGIN_HISTORY_DAYS * DAY_MS;

export function loginsToRecord(
  corporationId: number,
  members: readonly { characterId: number; logonMs: number | null }[],
  nowMs: number,
  held: ReadonlySet<string>
): CorpLoginRecord[] {
  const cutoff = pruneBefore(nowMs);
  const seen = new Set(held);
  const fresh: CorpLoginRecord[] = [];
  for (const { characterId, logonMs } of members) {
    if (logonMs === null || logonMs < cutoff || logonMs > nowMs) continue;
    const row = { corporationId, characterId, logonMs, seenAt: nowMs };
    const key = loginKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    fresh.push(row);
  }
  return fresh;
}

export function summariseLogins(
  corporationId: number,
  records: readonly CorpLoginRecord[],
  nowMs: number
): CorpLoginHistory | null {
  if (records.length === 0) return null;
  const since = Math.max(pruneBefore(nowMs), Math.min(...records.map((row) => row.seenAt)));
  const logons = records
    .map((row) => row.logonMs)
    .filter((logonMs) => logonMs >= since && logonMs <= nowMs)
    .sort((a, b) => a - b);
  return { corporationId, since, logons };
}

export function pooledLoginHistory(
  histories: readonly CorpLoginHistory[]
): { since: number; logons: number[] } | null {
  if (histories.length === 0) return null;
  const since = Math.max(...histories.map((history) => history.since));
  return {
    since,
    logons: histories.flatMap((history) => history.logons.filter((logonMs) => logonMs >= since)),
  };
}
