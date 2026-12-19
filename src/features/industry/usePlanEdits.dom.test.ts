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
  it('records a build as the player’s choice when a bought material is built', () => {
    const { edits: e, onChange } = edits(plan({ buildHere: [10] }));

    e.toggleBuildHere(20);

    expect(onChange).toHaveBeenCalledWith({
      kind: 'edit',
      patch: { buildHere: [10, 20], buildChoices: { 20: true } },
    });
  });

  it('records a buy as the player’s choice when a built material is bought, keeping other choices', () => {
    const { edits: e, onChange } = edits(plan({ buildHere: [10, 20], buildChoices: { 10: true } }));

    e.toggleBuildHere(20);

    expect(onChange).toHaveBeenCalledWith({
      kind: 'edit',
      patch: { buildHere: [10], buildChoices: { 10: true, 20: false } },
    });
  });

  it('records every material that Build all adds as a build choice', () => {
    const { edits: e, onChange } = edits(plan({ buildHere: [10], buildChoices: { 10: true } }));

    e.buildHereAll([10, 20, 30]);

    expect(onChange).toHaveBeenCalledWith({
      kind: 'edit',
      patch: { buildHere: [10, 20, 30], buildChoices: { 10: true, 20: true, 30: true } },
    });
  });
});
