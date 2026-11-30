import { describe, expect, it } from 'vitest';
import { capLanes, type EntityLane } from './timelineFrame';

const lane = (key: string, tracks = 0): EntityLane => ({
  key,
  label: key,
  spans: [],
  ...(tracks === 0
    ? {}
    : { tracks: Array.from({ length: tracks }, (_, i) => ({ key: `${key}${i}`, spans: [] })) }),
});

describe('capLanes', () => {
  it('cuts single lanes at the cap and counts each one dropped', () => {
    const { shown, dropped } = capLanes([lane('a'), lane('b'), lane('c')], 2);
    expect(shown.map((l) => l.key)).toEqual(['a', 'b']);
    expect(dropped).toBe(1);
  });

  it('never splits a grouped lane: one the cap would cut is dropped whole and counted once', () => {
    const { shown, dropped } = capLanes([lane('a', 1), lane('b', 1), lane('c')], 3);
    expect(shown.map((l) => l.key)).toEqual(['a']);
    expect(dropped).toBe(2);
  });

  it('keeps the first grouped lane, cut to the cap, when it alone is over the cap', () => {
    const { shown, dropped } = capLanes([lane('a', 2)], 2);
    expect(shown.map((l) => [l.key, l.tracks?.length])).toEqual([['a', 1]]);
    expect(dropped).toBe(0);
  });
});
