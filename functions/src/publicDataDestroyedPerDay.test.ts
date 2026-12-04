import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { DESTROYED_STATE_R2_KEY, publishDestroyedPerDay } from './publicDataDestroyedPerDay.js';

const NOW = Date.UTC(2026, 11, 3, 1, 30);
type Put = (key: string, body: Buffer | string, headers: Record<string, string>) => Promise<void>;

function setup(killmails: number, store: Record<string, unknown> = {}) {
  const put = vi.fn<Put>(async () => {});
  const foldUrlImpl = vi.fn(async () => ({ tally: new Map([[34, 7]]), killmails }));
  return {
    put,
    foldUrlImpl,
    d: { get: async (key: string) => store[key] ?? null, put, now: () => NOW, foldUrlImpl },
  };
}

describe('publishDestroyedPerDay', () => {
  it("writes the type's shard, then the state", async () => {
    const { d, put } = setup(12_000);
    expect(await publishDestroyedPerDay(d)).toBe(true);
    const [shardKey, body] = put.mock.calls[0];
    expect(shardKey).toBe('destroyed-per-day/shards/34.json');
    expect(JSON.parse(gunzipSync(body as Buffer).toString())).toEqual({
      types: { '34': { '2026-12-02': 7 } },
    });
    expect(put.mock.calls[1][0]).toBe(DESTROYED_STATE_R2_KEY);
    expect(put.mock.calls[1][1]).toBe(JSON.stringify({ date: '2026-12-02' }));
  });

  it('exits early once the day is published', async () => {
    const { d, put, foldUrlImpl } = setup(12_000, {
      [DESTROYED_STATE_R2_KEY]: { date: '2026-12-02' },
    });
    expect(await publishDestroyedPerDay(d)).toBe(false);
    expect(foldUrlImpl).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('publishes nothing from an implausibly small archive', async () => {
    const { d, put } = setup(3);
    await expect(publishDestroyedPerDay(d)).rejects.toThrow(/nothing published/);
    expect(put).not.toHaveBeenCalled();
  });
});
