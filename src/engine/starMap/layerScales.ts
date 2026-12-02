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
export const SOV_HOLDER_LIMIT: number = SOV_HUES.length;

export const FW_COLORS = {
  caldari: '#4e9cf5',
  gallente: '#5fd584',
  amarr: '#f5b94a',
  minmatar: '#e57ab8',
} as const;

export type IncursionRole = 'staging' | 'vanguard' | 'assault' | 'headquarters';
export const INCURSION_ROLES: readonly IncursionRole[] = [
  'staging',
  'vanguard',
  'assault',
  'headquarters',
];
export const INCURSION_COLORS: Record<IncursionRole, string> = {
  staging: '#e6e9ef',
  vanguard: '#3fd5e0',
  assault: '#f5b94a',
  headquarters: '#e05fd0',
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
  return Math.min(4, Math.max(0, Math.ceil(fraction * 4 - 1e-9))) as 0 | 1 | 2 | 3 | 4;
}

export function incursionRoles(
  incursion: { staging: number; infested: readonly number[] },
  gatesOf: (systemId: number) => readonly number[]
): Map<number, IncursionRole> {
  const infested = new Set(incursion.infested);
  const distance = new Map<number, number>([[incursion.staging, 0]]);
  const queue = [incursion.staging];
  for (const id of queue) {
    for (const next of gatesOf(id)) {
      if (!infested.has(next) || distance.has(next)) continue;
      distance.set(next, distance.get(id)! + 1);
      queue.push(next);
    }
  }
  const others = incursion.infested.filter((id) => id !== incursion.staging);
  const reached = others.filter((id) => distance.has(id));
  const hq = reached.reduce<number | null>(
    (best, id) =>
      best === null ||
      distance.get(id)! > distance.get(best)! ||
      (distance.get(id) === distance.get(best) && id < best)
        ? id
        : best,
    null
  );
  const roles = new Map<number, IncursionRole>([[incursion.staging, 'staging']]);
  const hqDistance = hq === null ? 0 : distance.get(hq)!;
  for (const id of others) {
    if (id === hq) roles.set(id, 'headquarters');
    else
      roles.set(
        id,
        distance.has(id) && distance.get(id)! < hqDistance / 2 + 0.5 ? 'vanguard' : 'assault'
      );
  }
  return roles;
}
