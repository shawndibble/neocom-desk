import { isFiniteNumber, isRecord } from '../guards';
import { burstBuff, type SeenBurst } from './commandBursts';

export interface EffectGroupFitting {
  id: string;
  name: string;
  count: number;
}

export interface EffectGroup {
  id: string;
  name: string;
  fittings: EffectGroupFitting[];
  seen: SeenBurst[];
}

export const MAX_PROJECTED_SHIPS = 20;

function parseFitting(raw: unknown): EffectGroupFitting | null {
  if (!isRecord(raw)) return null;
  const { id, name, count } = raw;
  if (typeof id !== 'string' || typeof name !== 'string') return null;
  if (!Number.isInteger(count) || (count as number) < 1 || (count as number) > MAX_PROJECTED_SHIPS)
    return null;
  return { id, name, count: count as number };
}

function parseSeen(raw: unknown): SeenBurst | null {
  if (!isRecord(raw)) return null;
  const { buffId, percent } = raw;
  if (!isFiniteNumber(buffId) || !burstBuff(buffId) || !isFiniteNumber(percent) || percent <= 0)
    return null;
  return { buffId, percent };
}

export function parseEffectGroups(raw: unknown): EffectGroup[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.flatMap((entry) => {
    if (!isRecord(entry)) return [];
    const { id, name, fittings, seen } = entry;
    if (typeof id !== 'string' || typeof name !== 'string' || name.trim() === '') return [];
    if (!Array.isArray(fittings) || !Array.isArray(seen)) return [];
    return [
      {
        id,
        name,
        fittings: fittings.flatMap((f) => parseFitting(f) ?? []),
        seen: seen.flatMap((s) => parseSeen(s) ?? []),
      },
    ];
  });
}

export function matchesEffectGroup(
  group: EffectGroup,
  fittings: readonly { id: string; count: number }[],
  seen: readonly SeenBurst[]
): boolean {
  const fitKey = (list: readonly { id: string; count: number }[]) =>
    list
      .map((f) => `${f.id}×${f.count}`)
      .sort()
      .join('|');
  const seenKey = (list: readonly SeenBurst[]) =>
    list
      .map((s) => `${s.buffId}=${s.percent}`)
      .sort()
      .join('|');
  return fitKey(group.fittings) === fitKey(fittings) && seenKey(group.seen) === seenKey(seen);
}
