import { describe, it, expect } from 'vitest';
import type { BuildPlanRecord } from '@/db';
import type { BuildGroupMember } from '@/engine/industry/groupRollup';
import type { GroupRecipeSources } from './autoBuildGroup';
import { buildablePlanIds, groupBuildHerePatches } from './groupBuildHere';

const plan = (id: string, buildHere?: number[]) => ({ id, buildHere }) as BuildPlanRecord;

describe('groupBuildHerePatches', () => {
  it('makes every plan that uses the material match, and remembers what each had', () => {
    const plans = [plan('a'), plan('b', [7]), plan('c')];

    const { next, previous } = groupBuildHerePatches(plans, new Set(['a', 'b']), 7, true);

    expect([...next]).toEqual([['a', { buildHere: [7], buildStrategy: 'custom' }]]);
    expect([...previous.keys()]).toEqual(['a']);
  });

  it('buys instead by dropping the material from each plan that builds it', () => {
    const { next } = groupBuildHerePatches([plan('a', [7, 8])], new Set(['a']), 7, false);

    expect(next.get('a')?.buildHere).toEqual([8]);
  });
});

describe('buildablePlanIds', () => {
  const member = (planId: string, bought?: boolean) =>
    ({ planId, bought, tableMaterials: [{ typeID: 7 }] }) as unknown as BuildGroupMember;
  const sources = {
    catalog: { byBlueprintTypeID: new Map(), byProductTypeID: new Map() },
    pi: null,
    ownedBlueprints: [],
    assumedMe: 0,
  } as unknown as GroupRecipeSources;

  it('offers nothing to a bought member or for a material with no recipe', () => {
    const ids = buildablePlanIds(
      [member('a', true), member('b')],
      [plan('a'), plan('b')],
      sources,
      7
    );

    expect([...ids]).toEqual([]);
  });
});
