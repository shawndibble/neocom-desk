import { describe, expect, it } from 'vitest';
import { hubStockShardUrl, parseHubStock } from './hubStock';

const JITA = 60003760;
const AMARR = 60008494;

const SHARD = {
  band: 0.1,
  days: {
    [JITA]: { '2026-12-11': 1425, '2026-12-12': 1425 },
    [AMARR]: { '2026-12-12': 1425 },
  },
  types: {
    '34': { [JITA]: { '2026-12-12': 500 }, [AMARR]: { '2026-12-12': 30 } },
  },
};

describe('parseHubStock', () => {
  it("reads one station's recorded days for one type", () => {
    expect(parseHubStock(SHARD, JITA, 34)).toEqual({
      band: 0.1,
      from: '2026-12-11',
      readings: [
        { date: '2026-12-11', units: 0 },
        { date: '2026-12-12', units: 500 },
      ],
    });
  });

  it('reads a type the shard never listed as an empty shelf on the recorded days', () => {
    expect(parseHubStock(SHARD, AMARR, 1058)?.readings).toEqual([{ date: '2026-12-12', units: 0 }]);
  });

  it('has nothing for a station with no recorded day', () => {
    expect(parseHubStock(SHARD, 60011866, 34)).toBeNull();
    expect(parseHubStock({ ...SHARD, days: { [JITA]: {} } }, JITA, 34)).toBeNull();
  });

  it('has nothing for a shard of the wrong shape', () => {
    expect(parseHubStock(null, JITA, 34)).toBeNull();
    expect(parseHubStock({ days: SHARD.days, types: SHARD.types }, JITA, 34)).toBeNull();
    expect(parseHubStock({ ...SHARD, types: [] }, JITA, 34)).toBeNull();
  });

  it('drops units that are not a number', () => {
    const shard = { ...SHARD, types: { '34': { [JITA]: { '2026-12-12': 'many' } } } };
    expect(parseHubStock(shard, JITA, 34)?.readings[1]).toEqual({ date: '2026-12-12', units: 0 });
  });
});

describe('hubStockShardUrl', () => {
  it('points at the shard holding the type', () => {
    expect(hubStockShardUrl(34 + 1024)).toBe(
      'https://data.neocomdesk.com/hub-stock/shards/34.json'
    );
  });
});
