import { describe, expect, it } from 'vitest';
import { fitMatch, roleFor } from './fits';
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
});
