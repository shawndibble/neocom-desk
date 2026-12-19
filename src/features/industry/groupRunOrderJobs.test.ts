import { describe, it, expect } from 'vitest';
import type { BuildGroupMember } from '@/engine/industry/groupRollup';
import { groupRunStages } from './groupRunOrderJobs';

const line = (typeID: number, quantity: number) => ({
  typeID,
  baseQuantity: quantity,
  quantity,
  ownedQuantity: 0,
  remainingQuantity: quantity,
  unitPrice: 2,
  lineCost: quantity * 2,
  unpriced: false,
});

const part = (quantity: number) => ({
  ...line(10, quantity),
  subBuild: {
    method: 'manufacturing',
    producedQuantity: quantity,
    seconds: 60,
    inputs: [line(34, quantity * 3)],
    runs: quantity,
    jobRuns: [quantity],
    outputPerRun: 1,
    me: 0,
    unitsMade: quantity,
    needed: quantity,
    spare: 0,
    jobFee: { total: 0 },
    totalCost: 0,
    unitCost: 0,
  },
});

function member(planId: string, quantity: number, bought = false) {
  return {
    planId,
    planName: planId.toUpperCase(),
    bought,
    result: { materials: bought ? [] : [part(quantity)], seconds: 600 },
  } as unknown as BuildGroupMember;
}

describe('groupRunStages', () => {
  it('keeps a product behind a shared part that another plan builds one level deeper', () => {
    const shallow = member('a', 2);
    const deep = member('b', 2);
    const shared = (deep.result.materials[0] as { subBuild: { inputs: unknown[] } }).subBuild;
    shared.inputs = [{ ...part(3), typeID: 11 }];

    const stages = groupRunStages([shallow, deep]);

    expect(stages.map((stage) => stage.jobs.map((job) => job.key))).toEqual([
      ['part:11'],
      ['part:10'],
      ['plan:a', 'plan:b'],
    ]);
  });

  it('merges a part two products share into one job, ahead of both products', () => {
    const stages = groupRunStages([member('a', 2), member('b', 5), member('c', 1, true)]);

    expect(stages.map((stage) => stage.jobs.map((job) => job.key))).toEqual([
      ['part:10'],
      ['plan:a', 'plan:b'],
    ]);
    expect(stages[0]).toMatchObject({ seconds: 120, buyTotal: 42 });
    expect(stages[0]!.jobs[0]).toMatchObject({
      forProducts: 2,
      runs: 7,
      buy: [{ typeID: 34, quantity: 21, lineCost: 42 }],
    });
  });
});
