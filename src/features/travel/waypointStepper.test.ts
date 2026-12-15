import { beforeEach, describe, expect, it, vi } from 'vitest';

const send = vi.hoisted(() => vi.fn());
vi.mock('./sendWaypoints', () => ({ setWaypointsInGame: send }));

import { sendNextPart } from './waypointStepper';

const trip = {
  key: 'k',
  parts: [
    [2, 3],
    [2, 1],
  ],
  next: 0,
  cutOff: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  send.mockResolvedValue({ ok: true, set: 2 });
});

describe('sendNextPart', () => {
  it('walks the parts, then is done', async () => {
    const first = await sendNextPart(91, trip);
    const second = await sendNextPart(91, first.pending!);
    expect(send.mock.calls).toEqual([
      [91, [2, 3]],
      [91, [2, 1]],
    ]);
    expect(second.pending).toBeNull();
  });

  it('forgets a plan whose first part failed, and keeps one that failed later', async () => {
    send.mockResolvedValue({ ok: false, set: 0, message: null });
    expect((await sendNextPart(91, trip)).pending).toBeNull();
    expect((await sendNextPart(91, { ...trip, next: 1 })).pending?.next).toBe(1);
  });
});
