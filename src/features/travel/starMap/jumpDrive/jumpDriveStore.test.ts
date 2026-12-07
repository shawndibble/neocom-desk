import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_STOPS } from '@/engine/route/tripPlan';
import { useJumpDriveRange } from './jumpDriveStore';

const store = () => useJumpDriveRange.getState();

beforeEach(() => store().clear());

describe('jump drive chain', () => {
  it('starts at the toggled system with no hops', () => {
    store().toggle(1);
    expect(store()).toMatchObject({ startId: 1, originId: 1, hops: [] });
  });

  it('moves the origin to each landing', () => {
    store().toggle(1);
    store().jumpTo(2);
    store().jumpTo(3);
    expect(store()).toMatchObject({ startId: 1, originId: 3, hops: [2, 3] });
  });

  it('ignores a hop with no range, or onto the origin', () => {
    store().jumpTo(2);
    expect(store().hops).toEqual([]);
    store().toggle(1);
    store().jumpTo(1);
    expect(store().hops).toEqual([]);
  });

  it('undoes the last hop, back to the start', () => {
    store().toggle(1);
    store().jumpTo(2);
    store().jumpTo(3);
    store().undoHop();
    expect(store()).toMatchObject({ originId: 2, hops: [2] });
    store().undoHop();
    expect(store()).toMatchObject({ originId: 1, hops: [] });
    store().undoHop();
    expect(store()).toMatchObject({ originId: 1, hops: [] });
  });

  it('caps the chain at the stop limit', () => {
    store().toggle(1);
    for (let id = 2; id < MAX_STOPS + 5; id += 1) store().jumpTo(id);
    expect(store().hops).toHaveLength(MAX_STOPS);
  });

  it('clear and untick drop the whole chain', () => {
    store().toggle(1);
    store().jumpTo(2);
    store().toggle(2);
    expect(store()).toMatchObject({ startId: null, originId: null, hops: [] });
    store().toggle(1);
    store().jumpTo(2);
    store().clear();
    expect(store().hops).toEqual([]);
  });
});
