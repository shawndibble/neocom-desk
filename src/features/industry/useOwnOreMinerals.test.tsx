import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MaterialTableRow } from './subBuildPlan';

const sourced = vi.hoisted(() => ({
  seen: [] as Record<number, number>[],
  coverage: [{ typeId: 36, own: 400 }],
}));
vi.mock('./mineralSourcing/useMineralSourcing', () => ({
  useMineralSourcing: ({ needs }: { needs: Record<number, number> }) => {
    sourced.seen.push(needs);
    return { sourcing: { coverage: sourced.coverage } };
  },
}));

import { oreMineralNeeds, useOwnOreMinerals } from './useOwnOreMinerals';

const row = (typeID: number, quantity: number, built = false) =>
  ({ typeID, quantity, subBuilds: built ? [{}] : [] }) as unknown as MaterialTableRow;
const rows = [row(36, 1000), row(34, 500), row(35, 100, true), row(1234, 9)];
const plan = { hubId: 'jita', countOwnedOre: true } as never;
const corp = { available: false } as never;

describe('oreMineralNeeds', () => {
  it('needs only the minerals not already held, skipping built rows and non-minerals', () => {
    expect(oreMineralNeeds(rows, (id) => (id === 34 ? 500 : 100))).toEqual({ 36: 900 });
  });
});

describe('useOwnOreMinerals', () => {
  it('reports the minerals the own ore covers', () => {
    sourced.seen = [];
    const { result } = renderHook(() => useOwnOreMinerals(plan, rows, () => 0, corp));
    expect(result.current(36)).toBe(400);
    expect(result.current(34)).toBe(0);
    expect(sourced.seen.at(-1)).toEqual({ 36: 1000, 34: 500 });
  });

  it('does nothing while the plan option is off', () => {
    sourced.seen = [];
    const { result } = renderHook(() =>
      useOwnOreMinerals({ hubId: 'jita' } as never, rows, () => 0, corp)
    );
    expect(result.current(36)).toBe(0);
    expect(sourced.seen.at(-1)).toEqual({});
  });
});
