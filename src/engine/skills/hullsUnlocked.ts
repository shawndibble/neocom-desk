import type { ShipTreeShip } from '@/sde/types';

export function hullsUnlockedBy(
  ships: readonly ShipTreeShip[],
  skillId: number,
  level: number,
  trained: ReadonlyMap<number, number>
): string[] {
  return ships
    .filter(
      (hull) =>
        hull.required.some((req) => req.skillTypeID === skillId && req.level === level) &&
        hull.required.every(
          (req) => req.skillTypeID === skillId || (trained.get(req.skillTypeID) ?? 0) >= req.level
        )
    )
    .map((hull) => hull.name)
    .sort((a, b) => a.localeCompare(b));
}
