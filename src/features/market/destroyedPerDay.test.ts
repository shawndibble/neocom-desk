import { describe, expect, it } from 'vitest';
import { destroyedShardUrl, parseDestroyed } from './destroyedPerDay';

const STATE = { date: '2026-12-02' };

describe('parseDestroyed', () => {
  it('reads the type, drops non-positive counts and carries the as-of day', () => {
    const shard = {
      types: { '34': { '2026-12-01': 3, '2026-12-02': 0 }, '99': { '2026-12-01': 1 } },
    };
    const series = parseDestroyed(shard, STATE, 34);
    expect(series?.asOf).toBe('2026-12-02');
    expect(series?.from).toBe('2026-12-01');
    expect([...series!.counts]).toEqual([['2026-12-01', 3]]);
  });

  it('is null when the type has no losses or an object is malformed', () => {
    expect(parseDestroyed({ types: {} }, STATE, 34)).toBeNull();
    expect(parseDestroyed(null, STATE, 34)).toBeNull();
    expect(parseDestroyed({ types: { '34': { '2026-12-01': 3 } } }, null, 34)).toBeNull();
  });
});

describe('destroyedShardUrl', () => {
  it('matches the writer key', () => {
    expect(destroyedShardUrl(1024 + 7)).toMatch(/\/destroyed-per-day\/shards\/7\.json$/);
  });
});
