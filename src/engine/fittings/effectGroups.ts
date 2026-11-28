import { isFiniteNumber, isRecord } from '../guards';
import { burstBuff, isSeenPercent, type SeenBurst } from './commandBursts';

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
export const MAX_EFFECT_GROUP_NAME = 80;

function parseFitting(raw: unknown): EffectGroupFitting | null {
  if (!isRecord(raw)) return null;
  const { id, name, count } = raw;
  if (typeof id !== 'string' || typeof name !== 'string' || !isFiniteNumber(count)) return null;
  if (!Number.isInteger(count) || count < 1 || count > MAX_PROJECTED_SHIPS) return null;
  return { id, name, count };
}

function parseSeen(raw: unknown): SeenBurst | null {
  if (!isRecord(raw)) return null;
  const { buffId, percent } = raw;
  if (!isFiniteNumber(buffId) || !burstBuff(buffId) || !isFiniteNumber(percent)) return null;
  return isSeenPercent(percent) ? { buffId, percent } : null;
}

function firstOfEach<T, K>(list: T[], key: (item: T) => K): T[] {
  const seen = new Set<K>();
  return list.filter((item) => !seen.has(key(item)) && seen.add(key(item)));
}

export function parseEffectGroups(raw: unknown): EffectGroup[] | null {
  if (!Array.isArray(raw)) return null;
  const groups = raw.flatMap((entry): EffectGroup[] => {
    if (!isRecord(entry)) return [];
    const { id, name, fittings, seen } = entry;
    if (typeof id !== 'string' || typeof name !== 'string') return [];
    if (name.trim() === '' || name.length > MAX_EFFECT_GROUP_NAME) return [];
    if (!Array.isArray(fittings) || !Array.isArray(seen)) return [];
    return [
      {
        id,
        name,
        fittings: firstOfEach(
          fittings.flatMap((f) => parseFitting(f) ?? []),
          (f) => f.id
        ),
        seen: firstOfEach(
          seen.flatMap((s) => parseSeen(s) ?? []),
          (s) => s.buffId
        ),
      },
    ];
  });
  return firstOfEach(groups, (group) => group.id);
}

export function matchesEffectGroup(
  group: EffectGroup,
  fittings: readonly Pick<EffectGroupFitting, 'id' | 'count'>[],
  seen: readonly SeenBurst[]
): boolean {
  const fitKey = (list: readonly Pick<EffectGroupFitting, 'id' | 'count'>[]) =>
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
