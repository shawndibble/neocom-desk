import { describe, expect, it } from 'vitest';
import type { JumpSystem } from './jumpDrive';
import { JUMP_DRIVE_CLASSES, jumpDriveClassRangeLy, jumpDriveReach } from './jumpDriveReach';

const sys = (id: number, x: number, security = 0.2, regionId = 1): JumpSystem => ({
  id,
  x,
  y: 0,
  z: 0,
  security,
  regionId,
});

describe('jumpDriveReach', () => {
  const origin = sys(30000001, 0, 0.9);
  const systems = [
    origin,
    sys(30000002, 3),
    sys(30000003, 5),
    sys(30000004, 5.01),
    sys(30000005, 1, 0.5),
    sys(30000006, 1, 0.2, 10000070),
    sys(30100000, 1, -1),
    sys(31000001, 1, -1),
  ];

  it('lights every landable system within range, the edge included, from any origin', () => {
    expect([...jumpDriveReach(systems, origin.id, 5)].sort()).toEqual([30000002, 30000003]);
  });

  it('is empty for an unknown origin or no range', () => {
    expect(jumpDriveReach(systems, 1, 5).size).toBe(0);
    expect(jumpDriveReach(systems, origin.id, 0).size).toBe(0);
  });
});

describe('jumpDriveClassRangeLy', () => {
  const hulls = [
    { groupId: 902, drive: [5, 16274, 8000] as const },
    { groupId: 485, drive: [3.5, 16274, 3000] as const },
    { groupId: 30, drive: [3, 16274, 9000] as const },
    { groupId: 26, drive: null },
  ];
  const range = (id: string, jdcLevel?: number) =>
    jumpDriveClassRangeLy(
      JUMP_DRIVE_CLASSES.find((c) => c.id === id)!,
      hulls,
      jdcLevel
    );

  it('reads the class range from the hull data at Jump Drive Calibration V', () => {
    expect(range('jumpFreighter')).toBe(10);
    expect(range('capital')).toBe(7);
    expect(range('superCapital')).toBe(6);
  });

  it("scales the range by the pilot's Jump Drive Calibration level", () => {
    expect(range('jumpFreighter', 0)).toBe(5);
    expect(range('capital', 3)).toBeCloseTo(5.6);
  });

  it('is null when no hull of the class is loaded', () => {
    expect(range('blackOps')).toBeNull();
  });
});
