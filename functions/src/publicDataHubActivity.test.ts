import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { HUB_STOCK_SHARD_COUNT, hubStockShardKey } from './hubStock.js';
import { HubOrderFold, type HubOrder } from './hubOrderActivity.js';
import { SNAPSHOT_HUBS } from './marketOpenPrices.js';
import {
  hubActivityDayKey,
  hubActivityStateKey,
  MAX_PAIR_SPAN_MS,
  publishHubActivity,
} from './publicDataHubActivity.js';
import { MINUTE_MS } from './timeConstants.js';

const JITA = SNAPSHOT_HUBS[0].stationId;
const T0 = Date.parse('2026-12-02T21:15:06Z');
const T1 = T0 + 30 * MINUTE_MS;

function fakeR2() {
  const objects = new Map<string, string>();
  return {
    objects,
    get: async (key: string) => {
      const body = objects.get(key);
      return body === undefined ? null : JSON.parse(body);
    },
    put: async (key: string, body: Buffer | string) => {
      objects.set(key, typeof body === 'string' ? body : gunzipSync(body).toString());
    },
  };
}

function order(remain: number): HubOrder {
  return {
    orderId: 1,
    typeId: 34,
    isBuy: false,
    price: 10,
    remain,
    total: 100,
    issuedMs: T0 - MINUTE_MS,
    durationDays: 90,
  };
}

function snapshot(remain: number): HubOrderFold {
  const fold = new HubOrderFold(SNAPSHOT_HUBS.map((hub) => hub.stationId));
  for (const hub of SNAPSHOT_HUBS) fold.add(hub.stationId, order(remain));
  return fold;
}

function read(r2: ReturnType<typeof fakeR2>, key: string) {
  const body = r2.objects.get(key);
  return body === undefined ? undefined : JSON.parse(body);
}

describe('publishHubActivity', () => {
  it('only stores each hub state on the first run', async () => {
    const r2 = fakeR2();
    await publishHubActivity(r2, snapshot(100), T0);
    expect(read(r2, hubActivityStateKey(JITA))).toMatchObject({ asOf: T0, ids: [1] });
    expect(read(r2, hubActivityDayKey(JITA, '2026-12-02'))).toBeUndefined();
  });

  it('diffs against the stored state and records the day', async () => {
    const r2 = fakeR2();
    await publishHubActivity(r2, snapshot(100), T0);
    await publishHubActivity(r2, snapshot(60), T1);
    const day = read(r2, hubActivityDayKey(JITA, '2026-12-02'));
    expect(day).toMatchObject({ stationId: JITA, pairs: 1, spanMinutes: 30, lastAsOf: T1 });
    expect(day.types[34][0][0]).toBe(40);
    expect(read(r2, hubActivityStateKey(JITA)).asOf).toBe(T1);
  });

  it('does not diff across a gap longer than the pair limit', async () => {
    const r2 = fakeR2();
    await publishHubActivity(r2, snapshot(100), T0);
    await publishHubActivity(r2, snapshot(60), T0 + MAX_PAIR_SPAN_MS + MINUTE_MS);
    expect(r2.objects.has(hubActivityDayKey(JITA, '2026-12-02'))).toBe(false);
    expect(read(r2, hubActivityStateKey(JITA)).asOf).toBe(T0 + MAX_PAIR_SPAN_MS + MINUTE_MS);
  });

  it('leaves a newer stored state alone', async () => {
    const r2 = fakeR2();
    await publishHubActivity(r2, snapshot(100), T1);
    await publishHubActivity(r2, snapshot(60), T0);
    expect(read(r2, hubActivityStateKey(JITA))).toMatchObject({ asOf: T1, remains: [100] });
  });

  it('fails without touching any state when the snapshot lacked the order columns', async () => {
    const r2 = fakeR2();
    const fold = snapshot(100);
    fold.markUnreadable(['issued']);
    await expect(publishHubActivity(r2, fold, T0)).rejects.toThrow(/issued/);
    expect(r2.objects.size).toBe(0);
  });

  it('saves the state before the day, so a failed day write undercounts rather than doubles', async () => {
    const r2 = fakeR2();
    await publishHubActivity(r2, snapshot(100), T0);
    const failing = {
      get: r2.get,
      put: async (key: string, body: Buffer | string) => {
        if (key.startsWith('hub-activity/')) throw new Error('R2 down');
        await r2.put(key, body);
      },
    };
    await expect(publishHubActivity(failing, snapshot(60), T1)).rejects.toThrow(/R2 down/);
    expect(read(r2, hubActivityStateKey(JITA)).asOf).toBe(T1);
    await publishHubActivity(r2, snapshot(60), T1 + 30 * MINUTE_MS);
    const day = read(r2, hubActivityDayKey(JITA, '2026-12-02'));
    expect(day.pairs).toBe(1);
    expect(day.types).toEqual({});
  });

  describe('hub stock', () => {
    const CLOSE = Date.parse('2026-12-02T23:45:06Z');
    const OPEN = CLOSE + 30 * MINUTE_MS;
    const stockKeys = (r2: ReturnType<typeof fakeR2>) =>
      [...r2.objects.keys()].filter((key) => key.startsWith('hub-stock/'));

    it('writes nothing while the day is still running', async () => {
      const r2 = fakeR2();
      await publishHubActivity(r2, snapshot(100), T0);
      await publishHubActivity(r2, snapshot(60), T1);
      expect(stockKeys(r2)).toEqual([]);
    });

    it("records the day's last snapshot once the next day's first one arrives", async () => {
      const r2 = fakeR2();
      await publishHubActivity(r2, snapshot(100), CLOSE);
      await publishHubActivity(r2, snapshot(60), OPEN);
      expect(stockKeys(r2)).toHaveLength(HUB_STOCK_SHARD_COUNT);
      const shard = read(r2, hubStockShardKey(34));
      expect(shard.types).toEqual({
        '34': Object.fromEntries(
          SNAPSHOT_HUBS.map((hub) => [hub.stationId, { '2026-12-02': 100 }])
        ),
      });
      expect(shard.days[JITA]).toEqual({ '2026-12-02': 1425 });
      expect(read(r2, hubStockShardKey(35))).toMatchObject({
        days: { [JITA]: { '2026-12-02': 1425 } },
        types: {},
      });
    });

    it('records no day whose last snapshot was hours before its close', async () => {
      const r2 = fakeR2();
      await publishHubActivity(r2, snapshot(100), T0);
      await publishHubActivity(r2, snapshot(60), OPEN);
      expect(stockKeys(r2)).toEqual([]);
    });

    it('still records the activity when the stock shards cannot be written', async () => {
      const r2 = fakeR2();
      await publishHubActivity(r2, snapshot(100), CLOSE);
      const failing = {
        get: r2.get,
        put: async (key: string, body: Buffer | string) => {
          if (key.startsWith('hub-stock/')) throw new Error('R2 down');
          await r2.put(key, body);
        },
      };
      await expect(publishHubActivity(failing, snapshot(60), OPEN)).rejects.toThrow(/R2 down/);
      expect(read(r2, hubActivityDayKey(JITA, '2026-12-03')).pairs).toBe(1);
    });

    it('still records the stock of the hubs that closed when another hub fails', async () => {
      const r2 = fakeR2();
      await publishHubActivity(r2, snapshot(100), CLOSE);
      const failing = {
        get: r2.get,
        put: async (key: string, body: Buffer | string) => {
          if (key === hubActivityStateKey(JITA)) throw new Error('R2 down');
          await r2.put(key, body);
        },
      };
      await expect(publishHubActivity(failing, snapshot(60), OPEN)).rejects.toThrow(/R2 down/);
      expect(Object.keys(read(r2, hubStockShardKey(34)).types['34'])).toHaveLength(
        SNAPSHOT_HUBS.length
      );
    });
  });
});
