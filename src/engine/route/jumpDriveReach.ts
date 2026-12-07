import { isUntargetable, lightYearDistance, type JumpSystem } from './jumpDrive';
import { hullJumpDrive, type HullJumpDrive } from './jumpLegs';

export const JUMP_DRIVE_CALIBRATION_SKILL_ID = 21611;
export const JUMP_FUEL_CONSERVATION_SKILL_ID = 21610;

export interface JumpDriveClass {
  id: string;
  groupIds: readonly number[];
}

export const JUMP_DRIVE_CLASSES = [
  { id: 'jumpFreighter', groupIds: [902] },
  { id: 'capital', groupIds: [547, 485, 1538, 4594, 5120] },
  { id: 'blackOps', groupIds: [898] },
  { id: 'superCapital', groupIds: [659, 30] },
] as const satisfies readonly JumpDriveClass[];

export type JumpDriveClassId = (typeof JUMP_DRIVE_CLASSES)[number]['id'];

export function jumpDriveClassRangeLy(
  shipClass: JumpDriveClass,
  hulls: readonly { groupId: number; drive: HullJumpDrive | null }[],
  calibrationLevel = 5
): number | null {
  let best: number | null = null;
  for (const hull of hulls) {
    if (!hull.drive || !shipClass.groupIds.includes(hull.groupId)) continue;
    best = Math.max(best ?? 0, hullJumpDrive(hull.groupId, hull.drive, calibrationLevel).rangeLy);
  }
  return best;
}

export function jumpDriveReach(
  systems: readonly JumpSystem[],
  originId: number,
  rangeLy: number
): Set<number> {
  const reach = new Set<number>();
  const origin = systems.find((s) => s.id === originId);
  if (!origin || !(rangeLy > 0)) return reach;
  for (const s of systems) {
    if (s.id !== originId && !isUntargetable(s) && lightYearDistance(origin, s) <= rangeLy)
      reach.add(s.id);
  }
  return reach;
}
