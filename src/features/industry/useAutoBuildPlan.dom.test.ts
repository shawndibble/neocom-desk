import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { BuildPlanRecord } from '@/db';
import { autoBuildHere } from '@/engine/industry/autoMakeOrBuy';
import type { IndustryBlueprint } from '@/engine/industry/types';
import { NO_CHARACTER_MODIFIERS } from '@/engine/industry/characterModifiers';
import { useAutoBuildPlan } from './useAutoBuildPlan';

vi.mock('@/engine/industry/autoMakeOrBuy', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/engine/industry/autoMakeOrBuy')>();
  return {
    ...actual,
    autoBuildHere: vi.fn(() => new Set([7, 8])),
    maxAutoBuildDepth: vi.fn(() => 3),
  };
});

const blueprint: IndustryBlueprint = {
  name: 'Product',
  time: 1,
  materials: [],
  products: [{ typeID: 1, quantity: 1 }],
};

function plan(overrides: Partial<BuildPlanRecord> = {}): BuildPlanRecord {
  return {
    id: 'p1',
    characterId: 1,
    name: 'Plan',
    blueprintTypeID: 100,
    runs: 1,
    me: 0,
    te: 0,
    facility: 'npcStation',
    security: 'highsec',
    hubId: 'jita',
    updatedAt: 0,
    ...overrides,
  };
}

function setup(record: BuildPlanRecord) {
  const update = vi.fn();
  const { result } = renderHook(() =>
    useAutoBuildPlan({
      plan: record,
      blueprint,
      resolvedMe: 0,
      modifiers: NO_CHARACTER_MODIFIERS,
      recipeFor: () => null,
      facilityContext: {} as never,
      reactionPlanFacilityContext: null,
      craftScopeList: ['manufacturing'],
      makeOrBuyContext: {} as never,
      accountSkills: new Map(),
      update,
    })
  );
  return { result, update };
}

describe('useAutoBuildPlan', () => {
  beforeEach(() => {
    vi.mocked(autoBuildHere).mockClear();
  });

  it('applies a strategy to the whole plan and saves it, replacing a Custom marker', () => {
    const { result, update } = setup(plan({ buildHere: [1], buildStrategy: 'custom' }));

    act(() => result.current.applyAutoBuild({ strategy: 'build' }));

    expect(vi.mocked(autoBuildHere).mock.calls[0]?.[2]).toMatchObject({ strategy: 'build' });
    expect(update).toHaveBeenCalledWith({ buildHere: [7, 8], buildStrategy: 'build' });
  });

  it('reports the saved strategy, defaulting to Cost-effective, and Custom as it is', () => {
    expect(setup(plan()).result.current.strategy).toBe('cost-effective');
    expect(setup(plan({ buildStrategy: 'buy' })).result.current.strategy).toBe('buy');
    expect(setup(plan({ buildStrategy: 'custom' })).result.current.strategy).toBe('custom');
  });

  it('reads a plan with a build set and no saved strategy as Custom, since nothing says it follows one', () => {
    expect(setup(plan({ buildHere: [3] })).result.current.strategy).toBe('custom');
    expect(setup(plan({ buildHere: [] })).result.current.strategy).toBe('cost-effective');
  });

  it('remembers what a strategy replaced, so one undo restores all of it', () => {
    const { result } = setup(plan({ buildHere: [1], buildStrategy: 'custom' }));

    act(() => result.current.applyAutoBuild({ strategy: 'build' }));

    expect(result.current.strategyUndo).toEqual({
      previous: { buildHere: [1], buildStrategy: 'custom' },
      built: 2,
    });
  });
});
