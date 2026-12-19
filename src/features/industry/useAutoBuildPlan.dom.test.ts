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

  it('applies a strategy with the player’s choices and saves the strategy on the plan', () => {
    const { result, update } = setup(plan({ buildHere: [1], buildChoices: { 5: false } }));

    act(() => result.current.applyAutoBuild({ strategy: 'build' }));

    expect(vi.mocked(autoBuildHere).mock.calls[0]?.[2]).toMatchObject({
      strategy: 'build',
      choices: { 5: false },
    });
    expect(update).toHaveBeenCalledWith({ buildHere: [7, 8], buildStrategy: 'build' });
  });

  it('reports the saved strategy, defaulting to Cost-effective, and counts the choices', () => {
    expect(setup(plan()).result.current.strategy).toBe('cost-effective');
    const saved = setup(plan({ buildStrategy: 'buy', buildChoices: { 5: false, 6: true } }));
    expect(saved.result.current.strategy).toBe('buy');
    expect(saved.result.current.choiceCount).toBe(2);
  });

  it('resets the choices by re-running the saved strategy without them', () => {
    const { result, update } = setup(
      plan({ buildHere: [1], buildStrategy: 'buy', buildChoices: { 5: true } })
    );

    act(() => result.current.resetChoices());

    expect(vi.mocked(autoBuildHere).mock.calls[0]?.[2]).toMatchObject({ strategy: 'buy' });
    expect(vi.mocked(autoBuildHere).mock.calls[0]?.[2]?.choices).toBeUndefined();
    expect(update).toHaveBeenCalledWith({
      buildHere: [7, 8],
      buildStrategy: 'buy',
      buildChoices: undefined,
    });
  });

  it('remembers what a strategy replaced, choices included, so one undo restores all of it', () => {
    const { result } = setup(
      plan({ buildHere: [1], buildStrategy: 'buy', buildChoices: { 5: true } })
    );

    act(() => result.current.resetChoices());

    expect(result.current.strategyUndo).toEqual({
      previous: { buildHere: [1], buildStrategy: 'buy', buildChoices: { 5: true } },
      built: 2,
    });
  });
});
