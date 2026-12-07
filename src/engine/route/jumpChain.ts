import { lightYearDistance, type SystemPosition } from './jumpDrive';
import { JUMP_DRIVE_CLASSES, type JumpDriveClassId } from './jumpDriveReach';
import {
  distanceFactorOf,
  jumpWayFacts,
  type JumpHop,
  type JumpStart,
  type JumpWayFacts,
} from './jumpLegs';

export function chainHops(
  startId: number,
  landingIds: readonly number[],
  positions: ReadonlyMap<number, SystemPosition>
): JumpHop[] {
  const hops: JumpHop[] = [];
  let from = startId;
  for (const to of landingIds) {
    const a = positions.get(from);
    const b = positions.get(to);
    if (a && b) hops.push({ kind: 'jump', from, to, distanceLy: lightYearDistance(a, b) });
    from = to;
  }
  return hops;
}

export function classDistanceFactor(id: JumpDriveClassId): number {
  const shipClass = JUMP_DRIVE_CLASSES.find((c) => c.id === id);
  return shipClass ? distanceFactorOf(shipClass.groupIds[0]) : 1;
}

export interface HopFigures {
  from: number;
  to: number;
  distanceLy: number;
  fuel: number;
  waitMinutes: number;
  fatigueMinutes: number;
}

export function hopFigures(
  hops: readonly JumpHop[],
  drive: Parameters<typeof jumpWayFacts>[1],
  start?: JumpStart
): HopFigures[] {
  let before: JumpWayFacts = jumpWayFacts([], drive, start);
  return hops.flatMap((hop) => {
    if (hop.kind !== 'jump') return [];
    const prefix = hops.slice(0, hops.indexOf(hop) + 1);
    const after = jumpWayFacts(prefix, drive, start);
    const figures = {
      from: hop.from,
      to: hop.to,
      distanceLy: hop.distanceLy,
      fuel: after.fuel - before.fuel,
      waitMinutes: after.arriveMinutes - before.arriveMinutes,
      fatigueMinutes: after.fatigueMinutes,
    };
    before = after;
    return [figures];
  });
}
