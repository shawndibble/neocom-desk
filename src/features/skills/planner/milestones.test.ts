import { describe, expect, it } from 'vitest';
import {
  addMilestone,
  MAX_MILESTONE_NAME_LENGTH,
  normalizeMilestones,
  reanchorFitGoals,
  removeMilestone,
  renameMilestone,
  upsertFitGoal,
  withGoalMilestone,
} from './milestones';
import type { PlanMilestone } from '@/engine/types';

function milestone(overrides: Partial<PlanMilestone> = {}): PlanMilestone {
  return { id: 'm1', name: 'Fly Loki', skillTypeID: 100, level: 4, ...overrides };
}

describe('normalizeMilestones', () => {
  it('passes a well-formed milestone through unchanged', () => {
    expect(normalizeMilestones([milestone()])).toEqual([milestone()]);
  });

  it('defaults an absent list to empty', () => {
    expect(normalizeMilestones(undefined)).toEqual([]);
  });

  it('trims the name and caps its length', () => {
    const long = 'x'.repeat(MAX_MILESTONE_NAME_LENGTH + 20);
    const [result] = normalizeMilestones([milestone({ name: `  ${long}  ` })]);
    expect(result.name).toBe(long.slice(0, MAX_MILESTONE_NAME_LENGTH));
  });

  it('drops a row whose name is blank after trimming', () => {
    expect(normalizeMilestones([milestone({ name: '   ' })])).toEqual([]);
  });

  it('drops malformed rows rather than throwing', () => {
    const malformed = [
      { id: 'a' },
      { id: 'b', name: 'ok', skillTypeID: 1, level: 99 },
      { id: 'c', name: 'ok', skillTypeID: '1', level: 1 },
    ] as unknown as PlanMilestone[];
    expect(normalizeMilestones(malformed)).toEqual([]);
  });

  it('collapses two milestones sharing an anchor to the first, keeping it', () => {
    const first = milestone({ id: 'm1', name: 'Fly Loki' });
    const second = milestone({ id: 'm2', name: 'Fly Something Else' });
    expect(normalizeMilestones([first, second])).toEqual([first]);
  });
});

describe('addMilestone', () => {
  it('appends a new milestone anchored to the given skill/level', () => {
    const result = addMilestone(undefined, { skillTypeID: 100, level: 4 }, 'Fly Loki');
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ name: 'Fly Loki', skillTypeID: 100, level: 4 });
    expect(result[0].id).toBeTruthy();
  });

  it('keeps existing milestones and normalizes them', () => {
    const result = addMilestone([milestone()], { skillTypeID: 200, level: 1 }, 'T2 guns');
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual(milestone());
  });

  it('does not add a blank-named milestone', () => {
    expect(addMilestone(undefined, { skillTypeID: 100, level: 4 }, '   ')).toEqual([]);
  });

  it('replaces, rather than duplicates, an existing milestone at the same anchor', () => {
    const existing = milestone({ id: 'm1', name: 'Fly Loki', skillTypeID: 100, level: 4 });
    const result = addMilestone([existing], { skillTypeID: 100, level: 4 }, 'Fly Something Else');
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      name: 'Fly Something Else',
      skillTypeID: 100,
      level: 4,
    });
    expect(result[0].id).not.toBe('m1');
  });
});

describe('renameMilestone', () => {
  it('renames the matching milestone, leaving others untouched', () => {
    const other = milestone({ id: 'm2', skillTypeID: 200, level: 1, name: 'T2 guns' });
    const result = renameMilestone([milestone(), other], 'm1', 'Command Ships');
    expect(result.find((m) => m.id === 'm1')?.name).toBe('Command Ships');
    expect(result.find((m) => m.id === 'm2')).toEqual(other);
  });

  it('ignores a blank rename, leaving the old name in place', () => {
    const result = renameMilestone([milestone()], 'm1', '   ');
    expect(result[0].name).toBe('Fly Loki');
  });
});

describe('removeMilestone', () => {
  it('drops the matching milestone by id', () => {
    const other = milestone({ id: 'm2', skillTypeID: 200, level: 1 });
    expect(removeMilestone([milestone(), other], 'm1')).toEqual([other]);
  });

  it('is a no-op when the id is not found', () => {
    expect(removeMilestone([milestone()], 'missing')).toEqual([milestone()]);
  });
});

describe('fit goals', () => {
  const fit = { id: 'fit-1', name: 'Loki PvP' };

  it('upsertFitGoal adds one, then moves it rather than adding a second', () => {
    const first = upsertFitGoal([], fit, { skillTypeID: 100, level: 3 });
    expect(first).toEqual([
      expect.objectContaining({ name: 'Loki PvP', fittingId: 'fit-1', skillTypeID: 100, level: 3 }),
    ]);
    const second = upsertFitGoal(first, fit, { skillTypeID: 200, level: 4 });
    expect(second).toHaveLength(1);
    expect(second[0]).toMatchObject({ id: first[0].id, skillTypeID: 200, level: 4 });
  });

  it('lets two fit goals share an anchor', () => {
    const a = upsertFitGoal([], fit, { skillTypeID: 100, level: 3 });
    const b = upsertFitGoal(a, { id: 'fit-2', name: 'Other' }, { skillTypeID: 100, level: 3 });
    expect(normalizeMilestones(b)).toHaveLength(2);
  });

  it('reanchorFitGoals follows the Fitting and the plan order, and returns the same list when nothing moved', () => {
    const goals = upsertFitGoal([], fit, { skillTypeID: 100, level: 3 });
    const fits = new Map([
      [
        'fit-1',
        {
          name: 'Loki PvP',
          needed: [
            { skillTypeID: 100, targetLevel: 3 },
            { skillTypeID: 200, targetLevel: 4 },
          ],
        },
      ],
    ]);
    const steps = [
      { skillTypeID: 100, level: 3 },
      { skillTypeID: 200, level: 4 },
    ];
    const moved = reanchorFitGoals(goals, fits, new Map(), steps);
    expect(moved?.[0]).toMatchObject({ skillTypeID: 200, level: 4 });
    expect(reanchorFitGoals(moved, fits, new Map(), steps)).toBe(moved);
  });

  it('reanchorFitGoals renames after the Fitting and leaves a deleted Fitting alone', () => {
    const goals = upsertFitGoal([], fit, { skillTypeID: 100, level: 3 });
    const renamed = reanchorFitGoals(
      goals,
      new Map([['fit-1', { name: 'Loki Solo', needed: [{ skillTypeID: 100, targetLevel: 3 }] }]]),
      new Map(),
      [{ skillTypeID: 100, level: 3 }]
    );
    expect(renamed?.[0].name).toBe('Loki Solo');
    expect(reanchorFitGoals(goals, new Map(), new Map(), [])).toBe(goals);
  });
});

describe('withGoalMilestone', () => {
  it('writes a plain milestone, or the fit goal when a fit id is given', () => {
    const anchor = { skillTypeID: 5, level: 2 };
    expect(withGoalMilestone(undefined, { name: 'Loki' }, anchor)).toEqual([
      expect.objectContaining({ name: 'Loki', skillTypeID: 5, level: 2 }),
    ]);
    expect(withGoalMilestone(undefined, { name: 'Loki', fittingId: 'f' }, anchor)).toEqual([
      expect.objectContaining({ fittingId: 'f' }),
    ]);
  });

  it('keeps a milestone the pilot already put on that anchor', () => {
    const mine: PlanMilestone = { id: 'm', name: 'Mine', skillTypeID: 5, level: 2 };
    expect(withGoalMilestone([mine], { name: 'Loki' }, { skillTypeID: 5, level: 2 })).toEqual([
      mine,
    ]);
  });
});
