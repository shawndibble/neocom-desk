import { describe, it, expect } from 'vitest';
import type { BuildPlanRecord } from '@/db';
import { groupBuildHerePatches } from './groupBuildHere';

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
