import { describe, expect, it } from 'vitest';
import { chainHops, classDistanceFactor, hopFigures } from './jumpChain';
import { jumpWayFacts } from './jumpLegs';
import { JUMP_DRIVE_CLASSES } from './jumpDriveReach';

const at = new Map([
  [1, { x: 0, y: 0, z: 0 }],
  [2, { x: 3, y: 4, z: 0 }],
  [3, { x: 3, y: 4, z: 12 }],
]);

describe('chainHops', () => {
  it('chains each landing from the one before, with light years between them', () => {
    expect(chainHops(1, [2, 3], at)).toEqual([
      { kind: 'jump', from: 1, to: 2, distanceLy: 5 },
      { kind: 'jump', from: 2, to: 3, distanceLy: 12 },
    ]);
  });

  it('feeds jumpWayFacts', () => {
    const facts = jumpWayFacts(chainHops(1, [2, 3], at), { fuelPerLy: 0, distanceFactor: 1 });
    expect(facts.jumps).toBe(2);
    expect(facts.totalLy).toBe(17);
  });
});

describe('classDistanceFactor', () => {
  it('is the fatigue factor of the class', () => {
    expect(classDistanceFactor('blackOps')).toBe(0.25);
    expect(classDistanceFactor('jumpFreighter')).toBe(0.1);
    expect(classDistanceFactor('capital')).toBe(1);
  });
});

describe('capital class', () => {
  it('covers Lancer dreadnoughts and command carriers', () => {
    const capital = JUMP_DRIVE_CLASSES.find((c) => c.id === 'capital')!;
    expect(capital.groupIds).toEqual(expect.arrayContaining([4594, 5120]));
  });
});

describe('hopFigures', () => {
  const drive = { fuelPerLy: 100, distanceFactor: 1 };
  const start = { fatigueMinutes: 60, cooldownMinutes: 4 };

  it('splits the jumpWayFacts totals over each hop', () => {
    const hops = chainHops(1, [2, 3], at);
    const rows = hopFigures(hops, drive, start);
    const facts = jumpWayFacts(hops, drive, start);
    expect(rows).toHaveLength(2);
    expect(rows.reduce((n, r) => n + r.fuel, 0)).toBeCloseTo(facts.fuel);
    expect(rows.reduce((n, r) => n + r.waitMinutes, 0)).toBeCloseTo(facts.arriveMinutes);
    expect(rows.at(-1)!.fatigueMinutes).toBeCloseTo(facts.fatigueMinutes);
    expect(rows[0].waitMinutes).toBe(4);
    expect(rows[1].waitMinutes).toBeGreaterThan(0);
  });
});
