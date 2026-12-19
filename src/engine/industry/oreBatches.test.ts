import { describe, expect, it } from 'vitest';
import { shrinkBatches } from './oreBatches';

const got = (counts: ReadonlyMap<string, number>) =>
  10 * (counts.get('a') ?? 0) + 25 * (counts.get('b') ?? 0);

describe('shrinkBatches', () => {
  it('cuts each entry, in order, to the fewest batches that still cover', () => {
    const counts = new Map([
      ['a', 10],
      ['b', 4],
    ]);
    shrinkBatches(counts, ['a', 'b'], (trial) => got(trial) >= 100);
    expect([...counts]).toEqual([
      ['a', 0],
      ['b', 4],
    ]);
  });

  it('leaves batches that are all needed', () => {
    const counts = new Map([['a', 3]]);
    shrinkBatches(counts, ['a'], (trial) => got(trial) >= 30);
    expect(counts.get('a')).toBe(3);
  });
});
