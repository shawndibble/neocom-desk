import { clamp } from '../math';

export const SOV_HUES = [
  '#4e9cf5',
  '#f5b94a',
  '#5fd584',
  '#b48cff',
  '#f28fb0',
  '#3fd5e0',
  '#c49a6c',
  '#c3e86b',
  '#e6e9ef',
  '#e05fd0',
] as const;
export const OTHER_ALLIANCE_COLOR = '#8a96a6';
export const SOV_HOLDER_LIMIT: number = SOV_HUES.length * 2;

export function sovMark(rank: number | null): { hue: string; hollow: boolean } {
  if (rank === null) return { hue: OTHER_ALLIANCE_COLOR, hollow: false };
  return { hue: SOV_HUES[rank % SOV_HUES.length], hollow: rank >= SOV_HUES.length };
}

export const FW_COLORS = {
  caldari: '#4e9cf5',
  gallente: '#5fd584',
  amarr: '#f5b94a',
  minmatar: '#e57ab8',
} as const;

export type IncursionRole = 'staging' | 'infested';
export const INCURSION_ROLES: readonly IncursionRole[] = ['staging', 'infested'];
export const INCURSION_COLORS: Record<IncursionRole, string> = {
  staging: '#e6e9ef',
  infested: '#f5b94a',
};

function countBy<K>(keys: readonly K[]): Map<K, number> {
  const counts = new Map<K, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}

function ranked<K extends number>(counts: ReadonlyMap<K, number>): K[] {
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([key]) => key);
}

export function topHolders(allianceIds: readonly number[], limit = SOV_HOLDER_LIMIT): number[] {
  return ranked(countBy(allianceIds)).slice(0, limit);
}

export function regionMainHolders(
  claims: readonly { regionId: number; allianceId: number }[]
): Map<number, number> {
  const perRegion = new Map<number, number[]>();
  for (const { regionId, allianceId } of claims) {
    const list = perRegion.get(regionId);
    if (list) list.push(allianceId);
    else perRegion.set(regionId, [allianceId]);
  }
  return new Map([...perRegion].map(([regionId, ids]) => [regionId, topHolders(ids, 1)[0]]));
}

export function contestedQuarters(fraction: number): 0 | 1 | 2 | 3 | 4 {
  return clamp(Math.ceil(fraction * 4 - 1e-9), 0, 4) as 0 | 1 | 2 | 3 | 4;
}

export function incursionRoles(incursion: {
  staging: number;
  infested: readonly number[];
}): Map<number, IncursionRole> {
  const roles = new Map<number, IncursionRole>(incursion.infested.map((id) => [id, 'infested']));
  roles.set(incursion.staging, 'staging');
  return roles;
}
