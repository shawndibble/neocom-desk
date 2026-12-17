import { jumpDistancesFrom, type JumpGraph } from '@/engine/route/jumpRoute';

export const AREA_RADII = [1, 2, 3, 4, 5] as const;
export const DEFAULT_AREA_RADIUS = 2;
export const MAX_AREA_RADIUS = AREA_RADII[AREA_RADII.length - 1];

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
