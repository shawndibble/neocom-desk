import { describe, expect, it } from 'vitest';
import { capLanes, type EntityLane } from './timelineFrame';

const lane = (key: string, group?: string): EntityLane => ({
  key,
  label: key,
  spans: [],
  ...(group === undefined ? {} : { group }),
});

describe('capLanes', () => {
  it('cuts single lanes at the cap and counts each one dropped', () => {
    const { shown, groups, dropped } = capLanes([lane('a'), lane('b'), lane('c')], 2);
    expect(shown.map((l) => l.key)).toEqual(['a', 'b']);
    expect([groups, dropped]).toEqual([2, 1]);
  });

  it('never splits a group: a group the cap would cut is dropped whole and counted once', () => {
    const lanes = [lane('a1', 'a'), lane('a2', 'a'), lane('b1', 'b'), lane('b2', 'b'), lane('c')];
    const { shown, groups, dropped } = capLanes(lanes, 3);
    expect(shown.map((l) => l.key)).toEqual(['a1', 'a2']);
    expect([groups, dropped]).toEqual([1, 2]);
  });

  it('keeps the cut lanes when the first group alone is over the cap', () => {
    const lanes = [lane('a1', 'a'), lane('a2', 'a'), lane('a3', 'a')];
    expect(capLanes(lanes, 2).shown).toHaveLength(2);
  });
});
