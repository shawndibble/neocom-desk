import { describe, expect, it } from 'vitest';
import type { HubOrder } from './hubOrderActivity.js';
import {
  HUB_STOCK_WINDOW_DAYS,
  NEAR_BEST_BAND,
  STOCK_CLOSE_WINDOW_MS,
  closingReading,
  hubStockShardKey,
  mergeStockShard,
  nearBestSellUnits,
  parseHubStockShard,
  type HubClose,
} from './hubStock.js';
import { addDays } from './marketOpenPrices.js';
import { MINUTE_MS } from './timeConstants.js';

let nextId = 1;

function order(typeId: number, price: number, remain: number, isBuy = false): HubOrder {
  nextId += 1;
  return {
    orderId: nextId,
    typeId,
    isBuy,
    price,
    remain,
    total: remain,
    issuedMs: 0,
    durationDays: 90,
  };
}

describe('nearBestSellUnits', () => {
  it('sums the sell units priced within the band above the best sell', () => {
    const units = nearBestSellUnits([order(34, 100, 5), order(34, 105, 7), order(34, 110, 11)]);
    expect(units.get(34)).toBe(23);
  });

  it('leaves out a listing priced outside the band', () => {
    const near = [order(34, 100, 5), order(34, 100 * (1 + NEAR_BEST_BAND), 7)];
    const withFar = [...near, order(34, 110.01, 1000), order(34, 1000, 1_000_000)];
    expect(nearBestSellUnits(withFar).get(34)).toBe(12);
    expect(nearBestSellUnits(withFar).get(34)).toBe(nearBestSellUnits(near).get(34));
  });

  it('ignores buy orders and empty orders', () => {
    const units = nearBestSellUnits([
      order(34, 100, 5),
      order(34, 101, 900, true),
      order(34, 90, 0),
      order(35, 4, 50, true),
    ]);
    expect(units.get(34)).toBe(5);
    expect(units.has(35)).toBe(false);
  });

  it('keeps each type apart', () => {
    const units = nearBestSellUnits([order(34, 100, 5), order(35, 4, 9), order(35, 4.2, 1)]);
    expect([...units]).toEqual([
      [34, 5],
      [35, 10],
    ]);
  });
});

describe('closingReading', () => {
  const lastSnapshot = Date.parse('2026-12-11T23:45:10Z');

  it('reads the day that ended between two snapshots', () => {
    expect(closingReading(lastSnapshot, lastSnapshot + 30 * MINUTE_MS)).toEqual({
      day: '2026-12-11',
      minute: 1425,
    });
  });

  it('reads nothing while the day is still running', () => {
    const noon = Date.parse('2026-12-11T12:15:00Z');
    expect(closingReading(noon, noon + 30 * MINUTE_MS)).toBeNull();
  });

  it('reads nothing when the last snapshot of the day was too early to stand for its close', () => {
    const early = Date.parse('2026-12-12T00:00:00Z') - STOCK_CLOSE_WINDOW_MS - MINUTE_MS;
    expect(closingReading(early, Date.parse('2026-12-12T00:15:00Z'))).toBeNull();
  });

  it('still reads the close when the next snapshot comes days later', () => {
    expect(closingReading(lastSnapshot, Date.parse('2026-12-14T09:15:00Z'))?.day).toBe(
      '2026-12-11'
    );
  });
});

describe('mergeStockShard', () => {
  const close = (stationId: number, day: string, units: [number, number][]): HubClose => ({
    stationId,
    day,
    minute: 1425,
    units: new Map(units),
  });

  it('records the day for the station and the units of the types in this shard', () => {
    const shard = mergeStockShard(null, 34, [
      close(60003760, '2026-12-11', [
        [34, 500],
        [35, 9],
        [34 + 1024, 7],
      ]),
    ]);
    expect(shard).toEqual({
      band: NEAR_BEST_BAND,
      days: { '60003760': { '2026-12-11': 1425 } },
      types: {
        '34': { '60003760': { '2026-12-11': 500 } },
        '1058': { '60003760': { '2026-12-11': 7 } },
      },
    });
  });

  it('records the day in a shard none of whose types were listed', () => {
    const shard = mergeStockShard(null, 34, [close(60003760, '2026-12-11', [[35, 9]])]);
    expect(shard.days).toEqual({ '60003760': { '2026-12-11': 1425 } });
    expect(shard.types).toEqual({});
  });

  it('adds a day beside the stored ones and writes the same day once', () => {
    const first = mergeStockShard(null, 34, [close(60003760, '2026-12-11', [[34, 500]])]);
    const second = mergeStockShard(first, 34, [
      close(60003760, '2026-12-12', [[34, 400]]),
      close(60008494, '2026-12-12', [[34, 30]]),
    ]);
    const again = mergeStockShard(second, 34, [close(60003760, '2026-12-12', [[34, 400]])]);
    expect(again).toEqual(second);
    expect(second.types['34']).toEqual({
      '60003760': { '2026-12-11': 500, '2026-12-12': 400 },
      '60008494': { '2026-12-12': 30 },
    });
    expect(second.days['60008494']).toEqual({ '2026-12-12': 1425 });
  });

  it('drops days older than the window, and types left with none', () => {
    const old = addDays('2026-12-11', -HUB_STOCK_WINDOW_DAYS);
    const stored = mergeStockShard(null, 34, [
      close(60003760, old, [
        [34, 1],
        [1058, 2],
      ]),
    ]);
    const shard = mergeStockShard(stored, 34, [close(60003760, '2026-12-11', [[34, 500]])]);
    expect(shard.days['60003760']).toEqual({ '2026-12-11': 1425 });
    expect(shard.types).toEqual({ '34': { '60003760': { '2026-12-11': 500 } } });
  });
});

describe('parseHubStockShard', () => {
  it('reads a stored shard back', () => {
    const shard = mergeStockShard(null, 34, [
      {
        stationId: 60003760,
        day: '2026-12-11',
        minute: 1425,
        units: new Map([[34, 500]]),
      },
    ]);
    expect(parseHubStockShard(JSON.parse(JSON.stringify(shard)))).toEqual(shard);
  });

  it('treats a shard with a value that is not a finite number as absent', () => {
    expect(parseHubStockShard(null)).toBeNull();
    expect(parseHubStockShard({ band: 0.1, days: {}, types: { '34': { '1': { d: 'x' } } } })).toBe(
      null
    );
    expect(parseHubStockShard({ band: 0.1, days: { '1': { d: null } }, types: {} })).toBeNull();
  });
});

describe('hubStockShardKey', () => {
  it('names the shard by index', () => {
    expect(hubStockShardKey(34)).toBe('hub-stock/shards/34.json');
  });
});
