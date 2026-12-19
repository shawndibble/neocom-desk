import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { BuildPlanRecord } from '@/db';
import { usePlanEdits } from './usePlanEdits';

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

function edits(record: BuildPlanRecord) {
  const onChange = vi.fn();
  const { result } = renderHook(() => usePlanEdits(record, 'manufacturing', onChange));
  return { edits: result.current, onChange };
}

describe('usePlanEdits build choices', () => {
  it('marks the plan Custom when a bought material is built', () => {
    const { edits: e, onChange } = edits(plan({ buildHere: [10], buildStrategy: 'buy' }));

    e.toggleBuildHere(20);

    expect(onChange).toHaveBeenCalledWith({
      kind: 'edit',
      patch: { buildHere: [10, 20], buildStrategy: 'custom' },
    });
  });

  it('marks the plan Custom when a built material is bought', () => {
    const { edits: e, onChange } = edits(plan({ buildHere: [10, 20] }));

    e.toggleBuildHere(20);

    expect(onChange).toHaveBeenCalledWith({
      kind: 'edit',
      patch: { buildHere: [10], buildStrategy: 'custom' },
    });
  });

  it('puts the strategy back when a toggle is undone, so the select stops reading Custom', () => {
    const onChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ record }) => usePlanEdits(record, 'manufacturing', onChange),
      { initialProps: { record: plan({ buildHere: [10], buildStrategy: 'build' }) } }
    );

    result.current.toggleBuildHere(20);
    rerender({ record: plan({ buildHere: [10, 20], buildStrategy: 'custom' }) });
    result.current.toggleBuildHere(20, true);

    expect(onChange).toHaveBeenLastCalledWith({
      kind: 'edit',
      patch: { buildHere: [10], buildStrategy: 'build' },
    });
  });

  it('ignores an undo once a strategy has replaced the hand pick', () => {
    const onChange = vi.fn();
    const { result, rerender } = renderHook(
      ({ record }) => usePlanEdits(record, 'manufacturing', onChange),
      { initialProps: { record: plan({ buildHere: [10], buildStrategy: 'build' }) } }
    );

    result.current.toggleBuildHere(20);
    onChange.mockClear();
    rerender({ record: plan({ buildHere: [], buildStrategy: 'buy' }) });
    result.current.toggleBuildHere(20, true);

    expect(onChange).not.toHaveBeenCalled();
  });

  it('marks the plan Custom when Build all adds materials', () => {
    const { edits: e, onChange } = edits(plan({ buildHere: [10] }));

    e.buildHereAll([10, 20, 30]);

    expect(onChange).toHaveBeenCalledWith({
      kind: 'edit',
      patch: { buildHere: [10, 20, 30], buildStrategy: 'custom' },
    });
  });
});
