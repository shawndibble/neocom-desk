import { describe, expect, it } from 'vitest';
import { busyBlueprintEnds } from './busyBlueprints';

const job = (blueprint_id: number | undefined, end_date: string, status = 'active') => ({
  blueprint_id,
  end_date,
  status: status as 'active',
});

describe('busyBlueprintEnds', () => {
  it('maps an open job to its blueprint item id and end time', () => {
    const ends = busyBlueprintEnds([job(7, '2026-12-05T10:00:00Z')]);
    expect(ends.get(7)).toBe(Date.parse('2026-12-05T10:00:00Z'));
  });

  it('keeps the latest end when jobs share a blueprint', () => {
    const ends = busyBlueprintEnds([
      job(7, '2026-12-05T10:00:00Z'),
      job(7, '2026-12-06T10:00:00Z'),
    ]);
    expect(ends.get(7)).toBe(Date.parse('2026-12-06T10:00:00Z'));
  });

  it('counts paused and ready jobs as busy', () => {
    const ends = busyBlueprintEnds([
      job(1, '2026-12-05T10:00:00Z', 'paused'),
      job(2, '2026-12-05T10:00:00Z', 'ready'),
    ]);
    expect([...ends.keys()]).toEqual([1, 2]);
  });

  it('skips finished jobs and jobs without a blueprint id', () => {
    const ends = busyBlueprintEnds([
      job(1, '2026-12-05T10:00:00Z', 'delivered'),
      job(2, '2026-12-05T10:00:00Z', 'cancelled'),
      job(undefined, '2026-12-05T10:00:00Z'),
    ]);
    expect(ends.size).toBe(0);
  });
});
