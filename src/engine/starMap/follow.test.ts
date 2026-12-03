import { describe, expect, it } from 'vitest';
import { followProgress } from './follow';

const rows = (...ids: number[]) => ids.map((systemId) => ({ systemId }));

describe('followProgress', () => {
  const trip = rows(1, 2, 3, 4, 5, 6, 7);
  const stopIndexes = [3, 6];

  it('counts the stop being flown to and the jumps left', () => {
    expect(followProgress(trip, stopIndexes, 2)).toEqual({
      index: 1,
      stop: 1,
      stops: 2,
      jumpsLeft: 5,
      next: [3, 4, 5],
    });
  });

  it('is at a stop when standing on it, then heads for the next', () => {
    expect(followProgress(trip, stopIndexes, 4)).toMatchObject({ stop: 1, jumpsLeft: 3 });
    expect(followProgress(trip, stopIndexes, 5)).toMatchObject({ stop: 2, jumpsLeft: 2 });
  });

  it('lists fewer than three next systems near the end', () => {
    expect(followProgress(trip, stopIndexes, 6)).toMatchObject({ jumpsLeft: 1, next: [7] });
    expect(followProgress(trip, stopIndexes, 7)).toMatchObject({ stop: 2, jumpsLeft: 0, next: [] });
  });

  it('is null off the route', () => {
    expect(followProgress(trip, stopIndexes, 99)).toBeNull();
  });

  it('prefers the match at or after the last one on a round trip', () => {
    const round = rows(1, 2, 3, 2, 1);
    expect(followProgress(round, [2, 4], 1)).toMatchObject({ index: 0, jumpsLeft: 4 });
    expect(followProgress(round, [2, 4], 2, 2)).toMatchObject({ index: 3, stop: 2 });
    expect(followProgress(round, [2, 4], 1, 3)).toMatchObject({ index: 4, jumpsLeft: 0 });
  });

  it('falls back to the first match when the pilot turned back', () => {
    expect(followProgress(trip, stopIndexes, 2, 4)).toMatchObject({ index: 1 });
  });
});
