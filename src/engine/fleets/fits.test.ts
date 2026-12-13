import { describe, expect, it } from 'vitest';
import { defaultRole, fitMatch, fitsNeedingRole, roleFor } from './fits';
import type { FleetFit } from './types';

const snapshot = (hullTypeId: number, modules: number[], rigs: number[] = []) => ({
  hullTypeId,
  name: 'x',
  modules,
  rigs,
});

const fit = (patch: Partial<FleetFit>): FleetFit => ({
  id: 'a',
  name: 'A',
  shipTypeId: 10,
  role: 'logistics',
  wanted: null,
  eft: '',
  ...patch,
});

describe('fitMatch', () => {
  const allowed = [{ id: 'a', snapshot: snapshot(10, [1, 2], [3]) }];

  it('is full when every module and rig matches', () => {
    expect(fitMatch(snapshot(10, [1, 2], [3]), allowed)).toEqual({ state: 'full', fitId: 'a' });
  });

  it('is partial with the difference when the hull matches', () => {
    expect(fitMatch(snapshot(10, [1, 4]), allowed)).toEqual({
      state: 'partial',
      fitId: 'a',
      missing: [2, 3],
      extra: [4],
    });
  });

  it('is none for a hull the op has no fit for', () => {
    expect(fitMatch(snapshot(11, [1]), allowed)).toEqual({ state: 'none' });
  });
});

describe('roleFor', () => {
  it('takes the role of the chosen fit, then of a fit on the same hull', () => {
    const fits = [fit({ id: 'a' }), fit({ id: 'b', shipTypeId: 20, role: 'tackle' })];
    expect(roleFor(fits, 'combat', 10, 'b')).toBe('tackle');
    expect(roleFor(fits, 'combat', 20, null)).toBe('tackle');
  });

  it('falls back to the first role of the op type', () => {
    expect(roleFor([], 'mining', 10, null)).toBe('miner');
  });

  it('guesses from the hull when no fit names a role', () => {
    expect(roleFor([], 'combat', 10, null, 832)).toBe('logistics');
  });
});

describe('defaultRole', () => {
  const hull = (groupId: number, typeId = 1) => ({ groupId, typeId });

  it('reads the role off the hull', () => {
    expect(defaultRole(hull(832), 'combat')).toBe('logistics');
    expect(defaultRole(hull(831), 'combat')).toBe('tackle');
    expect(defaultRole(hull(540), 'combat')).toBe('boosts');
    expect(defaultRole(hull(1534), 'combat')).toBe('boosts');
    expect(defaultRole(hull(543), 'mining')).toBe('miner');
    expect(defaultRole(hull(513), 'hauling')).toBe('hauler');
    expect(defaultRole(hull(419), 'combat')).toBe('dps');
  });

  it('uses defence, not the main job, for a hull the op type has no role for', () => {
    expect(defaultRole(hull(419), 'mining')).toBe('defence');
    expect(defaultRole(hull(832), 'hauling')).toBe('defence');
  });

  it('takes the first role of the op type for an unknown hull', () => {
    expect(defaultRole(undefined, 'mining')).toBe('miner');
  });
});

describe('fitsNeedingRole', () => {
  it('lists ticked fits whose role the op type does not have', () => {
    const fits = [fit({ id: 'a' }), fit({ id: 'b', role: 'boosts' }), fit({ id: 'c' })];
    expect(fitsNeedingRole(fits, new Set(['a', 'b']), 'mining')).toEqual(['a']);
    expect(fitsNeedingRole(fits, new Set(['a', 'b']), 'combat')).toEqual([]);
  });
});
