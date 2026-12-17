import { jumpDistancesFrom, type JumpGraph } from '@/engine/route/jumpRoute';
import type { SystemKills } from '@/engine/route/routeSafety';

export const AREA_RADII = [1, 2, 3, 4, 5] as const;
export const DEFAULT_AREA_RADIUS = 2;
export const MAX_AREA_RADIUS = AREA_RADII[AREA_RADII.length - 1];

export interface AreaRow {
  systemId: number;
  fromCentre: number;
  npcKills: number | null;
  shipKills: number | null;
  jumps: number | null;
  fromYou: number | null;
}

export interface AreaFeeds {
  kills: ReadonlyMap<number, SystemKills> | null;
  jumps: ReadonlyMap<number, number> | null;
  fromYou: ReadonlyMap<number, number> | null;
}

export function areaSystems(
  graph: JumpGraph,
  centreId: number,
  radius: number
): ReadonlyMap<number, number> {
  const area = new Map<number, number>();
  for (const [systemId, jumps] of jumpDistancesFrom(graph, centreId)) {
    if (jumps <= radius) area.set(systemId, jumps);
  }
  return new Map([...area].sort((a, b) => a[1] - b[1] || a[0] - b[0]));
}

export function areaActivity(area: ReadonlyMap<number, number>, feeds: AreaFeeds): AreaRow[] {
  const { kills, jumps, fromYou } = feeds;
  return [...area].map(([systemId, fromCentre]) => {
    const k = kills?.get(systemId);
    return {
      systemId,
      fromCentre,
      npcKills: kills ? (k?.npcKills ?? 0) : null,
      shipKills: kills ? (k ? k.shipKills + k.podKills : 0) : null,
      jumps: jumps ? (jumps.get(systemId) ?? 0) : null,
      fromYou: fromYou?.get(systemId) ?? null,
    };
  });
}

const unknownLast = (a: number | null, b: number | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : a - b;

export function quietestFirst(rows: readonly AreaRow[]): AreaRow[] {
  return [...rows].sort(
    (a, b) =>
      unknownLast(a.npcKills, b.npcKills) ||
      unknownLast(a.shipKills, b.shipKills) ||
      unknownLast(a.jumps, b.jumps) ||
      a.systemId - b.systemId
  );
}
