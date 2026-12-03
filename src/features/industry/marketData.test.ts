import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { http, HttpResponse, delay } from 'msw';
import { db } from '@/db';
import { mswServer } from '@/test/msw';
import { fallbackSourcesDown } from '@/test/fallbackSourcesDown';
import { ESI_BASE_URL } from '@/esi/client';
import { FUZZWORK_AGGREGATES_URL } from '@/market/fuzzwork';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import {
  loadMarketSnapshot,
  loadMarketSnapshots,
  clearCostIndexCache,
  loadSystemCostIndexFeed,
  loadSystemCostIndices,
} from './marketData';

const { systemRegions } = vi.hoisted(() => ({ systemRegions: new Map<number, number>() }));
vi.mock('@/sde/solarSystems', () => ({
  lookupSolarSystem: async (id: number) => {
    const regionId = systemRegions.get(id);
    return regionId === undefined ? undefined : { id, name: 'X', security: 0.9, regionId };
  },
}));

const server = mswServer();

beforeEach(() => server.use(...fallbackSourcesDown));
afterEach(() => {
  clearCostIndexCache();
  systemRegions.clear();
});

function fuzzworkHandler() {
  return http.get(FUZZWORK_AGGREGATES_URL, ({ request }) => {
    const types = new URL(request.url).searchParams.get('types')?.split(',') ?? [];
    const body: Record<string, unknown> = {};
    for (const t of types) {
      if (t === '34') {
        body[t] = {
          sell: { min: '5.5', volume: '100', orderCount: '2' },
          buy: { max: '4.8', volume: '80', orderCount: '3' },
        };
      } else {
        body[t] = { sell: { orderCount: '0' }, buy: { orderCount: '0' } };
      }
    }
    return HttpResponse.json(body);
  });
}

function adjustedPricesHandler() {
  return http.get(`${ESI_BASE_URL}/markets/prices`, () =>
    HttpResponse.json([{ type_id: 34, adjusted_price: 4.2, average_price: 4.5 }])
  );
}

const BUILD_SYSTEM_ID = 30003888;

function costIndexHandler() {
  return http.get(`${ESI_BASE_URL}/industry/systems`, () =>
    HttpResponse.json([
      {
        solar_system_id: DEFAULT_TRADE_HUB.systemId,
        cost_indices: [{ activity: 'manufacturing', cost_index: 0.0464 }],
      },
      {
        solar_system_id: BUILD_SYSTEM_ID,
        cost_indices: [
          { activity: 'manufacturing', cost_index: 0.0272 },
          { activity: 'copying', cost_index: 0.011 },
          { activity: 'invention', cost_index: 0.033 },
        ],
      },
    ])
  );
}

function countingCostIndexHandler(hits: { count: number }) {
  return http.get(`${ESI_BASE_URL}/industry/systems`, async () => {
    hits.count += 1;
    await delay(20);
    return HttpResponse.json([
      {
        solar_system_id: DEFAULT_TRADE_HUB.systemId,
        cost_indices: [{ activity: 'manufacturing', cost_index: 0.0464 }],
      },
    ]);
  });
}

describe('loadMarketSnapshot', () => {
  it('assembles hub prices (unpriced types omitted), adjusted prices, and the hub system cost index', async () => {
    server.use(fuzzworkHandler(), adjustedPricesHandler(), costIndexHandler());

    const snapshot = await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34, 587]);

    expect(snapshot.hubPrices).toEqual({ 34: 5.5 });
    expect(snapshot.hubPrices[587]).toBeUndefined();
    expect(snapshot.hubBuyPrices).toEqual({ 34: 4.8 });
    expect(snapshot.hubBuyPrices[587]).toBeUndefined();
    expect(snapshot.adjustedPrices).toEqual({ 34: 4.2 });
    expect(snapshot.systemCostIndex).toBe(0.0464);
    expect(snapshot.hubPricesUnreachable).toBe(false);
  });

  it('prices at the Industry percent (issue #6531): hub sell, hub buy and the troll-cap average scale; volumes and EIV do not', async () => {
    server.use(fuzzworkHandler(), adjustedPricesHandler(), costIndexHandler());

    const [snapshot] = await Promise.all(
      loadMarketSnapshots([{ hub: DEFAULT_TRADE_HUB, typeIds: [34], pricePercent: 90 }])
    );

    expect(snapshot!.hubPrices[34]).toBeCloseTo(4.95);
    expect(snapshot!.hubBuyPrices[34]).toBeCloseTo(4.32);
    expect(snapshot!.averagePrices?.[34]).toBeCloseTo(4.05);
    expect(snapshot!.hubSellVolumes).toEqual({ 34: 100 });
    expect(snapshot!.adjustedPrices).toEqual({ 34: 4.2 });
  });

  it('flags hubPricesUnreachable when Fuzzwork cannot be reached, so "no price" is not read as "no orders"', async () => {
    server.use(
      http.get(FUZZWORK_AGGREGATES_URL, () => HttpResponse.error()),
      adjustedPricesHandler(),
      costIndexHandler()
    );

    const snapshot = await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34]);

    expect(snapshot.hubPrices).toEqual({});
    expect(snapshot.hubPricesUnreachable).toBe(true);
  });

  it('does not flag a hub that answered with no orders as unreachable', async () => {
    server.use(fuzzworkHandler(), adjustedPricesHandler(), costIndexHandler());

    const snapshot = await loadMarketSnapshot(DEFAULT_TRADE_HUB, [587]);

    expect(snapshot.hubPrices).toEqual({});
    expect(snapshot.hubPricesUnreachable).toBe(false);
  });

  it("carries the job system's region tax: Exordium 5, an empire region or an unknown region 0", async () => {
    server.use(fuzzworkHandler(), adjustedPricesHandler(), costIndexHandler());

    systemRegions.set(BUILD_SYSTEM_ID, 10001004);
    expect(
      (await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34], BUILD_SYSTEM_ID)).regionalTaxPct
    ).toBe(5);

    systemRegions.set(BUILD_SYSTEM_ID, 10000002);
    expect(
      (await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34], BUILD_SYSTEM_ID)).regionalTaxPct
    ).toBe(0);

    systemRegions.clear();
    expect(
      (await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34], BUILD_SYSTEM_ID)).regionalTaxPct
    ).toBe(0);
  });

  it("reads the cost index of the build system when one is named, not the hub's", async () => {
    server.use(fuzzworkHandler(), adjustedPricesHandler(), costIndexHandler());

    const snapshot = await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34], BUILD_SYSTEM_ID);

    expect(snapshot.hubPrices).toEqual({ 34: 5.5 });
    expect(snapshot.systemCostIndex).toBe(0.0272);
  });

  it('reads a build system ESI has no index for (J-Space) as 0, flagged missing', async () => {
    server.use(fuzzworkHandler(), adjustedPricesHandler(), costIndexHandler());

    const snapshot = await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34], 30000001);

    expect(snapshot.systemCostIndex).toBe(0);
    expect(snapshot.systemCostIndexMissing).toBe(true);
  });

  it("reads the build system's copying and invention indices off the same response", async () => {
    server.use(fuzzworkHandler(), adjustedPricesHandler(), costIndexHandler());

    const built = await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34], BUILD_SYSTEM_ID);
    expect(built.copyingCostIndex).toBe(0.011);
    expect(built.inventionCostIndex).toBe(0.033);

    const atHub = await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34]);
    expect(atHub.copyingCostIndex).toBe(0);
    expect(atHub.inventionCostIndex).toBe(0);
  });

  it('does not flag a system ESI does have an index for', async () => {
    server.use(fuzzworkHandler(), adjustedPricesHandler(), costIndexHandler());

    const snapshot = await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34], BUILD_SYSTEM_ID);

    expect(snapshot.systemCostIndexMissing).toBe(false);
  });

  it('reports adjustedPrices and systemCostIndex as null when the ESI calls fail (offline signal)', async () => {
    server.use(
      fuzzworkHandler(),
      http.get(`${ESI_BASE_URL}/markets/prices`, () => HttpResponse.error()),
      http.get(`${ESI_BASE_URL}/industry/systems`, () => HttpResponse.error())
    );

    const snapshot = await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34]);

    expect(snapshot.hubPrices).toEqual({ 34: 5.5 });
    expect(snapshot.adjustedPrices).toBeNull();
    expect(snapshot.systemCostIndex).toBeNull();
    expect(snapshot.systemCostIndexMissing).toBe(false);
    expect(snapshot.hubPricesUnreachable).toBe(false);
  });

  it('caches the cost index across calls within the TTL, refetching only after clearing', async () => {
    let hits = 0;
    server.use(
      fuzzworkHandler(),
      adjustedPricesHandler(),
      http.get(`${ESI_BASE_URL}/industry/systems`, () => {
        hits += 1;
        return HttpResponse.json([
          {
            solar_system_id: DEFAULT_TRADE_HUB.systemId,
            cost_indices: [{ activity: 'manufacturing', cost_index: 0.01 }],
          },
        ]);
      })
    );

    await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34]);
    await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34]);
    expect(hits).toBe(1);

    clearCostIndexCache();
    await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34]);
    expect(hits).toBe(2);
  });

  it('reads the reaction cost index instead of manufacturing when asked, from one shared fetch (issue #460)', async () => {
    let hits = 0;
    server.use(
      fuzzworkHandler(),
      adjustedPricesHandler(),
      http.get(`${ESI_BASE_URL}/industry/systems`, () => {
        hits += 1;
        return HttpResponse.json([
          {
            solar_system_id: DEFAULT_TRADE_HUB.systemId,
            cost_indices: [
              { activity: 'manufacturing', cost_index: 0.0464 },
              { activity: 'reaction', cost_index: 0.0055 },
            ],
          },
        ]);
      })
    );

    const manufacturing = await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34]);
    const reaction = await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34], undefined, 'reaction');

    expect(manufacturing.systemCostIndex).toBe(0.0464);
    expect(reaction.systemCostIndex).toBe(0.0055);
    expect(hits).toBe(1);
  });
});

describe('loadMarketSnapshots', () => {
  function pricedFuzzworkHandler(record: { station: string; types: string[] }[]) {
    return http.get(FUZZWORK_AGGREGATES_URL, ({ request }) => {
      const params = new URL(request.url).searchParams;
      const types = params.get('types')?.split(',') ?? [];
      record.push({ station: params.get('station') ?? '', types });
      const body: Record<string, unknown> = {};
      for (const t of types) {
        body[t] = {
          sell: { min: t, volume: '100', orderCount: '2' },
          buy: { max: String(Number(t) / 2), volume: '80', orderCount: '3' },
        };
      }
      return HttpResponse.json(body);
    });
  }

  it('issues one hub-price fetch for every request sharing a hub, over the unioned type ids', async () => {
    const calls: { station: string; types: string[] }[] = [];
    server.use(pricedFuzzworkHandler(calls), adjustedPricesHandler(), costIndexHandler());

    const snapshots = await Promise.all(
      loadMarketSnapshots([
        { hub: DEFAULT_TRADE_HUB, typeIds: [34, 587] },
        { hub: DEFAULT_TRADE_HUB, typeIds: [34, 588] },
        { hub: DEFAULT_TRADE_HUB, typeIds: [34] },
      ])
    );

    expect(calls).toHaveLength(1);
    expect([...(calls[0]?.types ?? [])].sort()).toEqual(['34', '587', '588']);

    expect(snapshots[0]?.hubPrices).toEqual({ 34: 34, 587: 587 });
    expect(snapshots[1]?.hubPrices).toEqual({ 34: 34, 588: 588 });
    expect(snapshots[2]?.hubPrices).toEqual({ 34: 34 });
    expect(snapshots[2]?.hubBuyPrices).toEqual({ 34: 17 });
  });

  it('fetches once per distinct hub, not once per request', async () => {
    const calls: { station: string; types: string[] }[] = [];
    server.use(pricedFuzzworkHandler(calls), adjustedPricesHandler(), costIndexHandler());
    const amarr = getTradeHub('amarr');
    if (!amarr) throw new Error('amarr hub missing');

    await Promise.all(
      loadMarketSnapshots([
        { hub: DEFAULT_TRADE_HUB, typeIds: [34] },
        { hub: amarr, typeIds: [35] },
        { hub: DEFAULT_TRADE_HUB, typeIds: [36] },
        { hub: amarr, typeIds: [37] },
      ])
    );

    expect(calls).toHaveLength(2);
    const byStation = new Map(calls.map((c) => [c.station, [...c.types].sort()]));
    expect(byStation.get(String(DEFAULT_TRADE_HUB.stationId))).toEqual(['34', '36']);
    expect(byStation.get(String(amarr.stationId))).toEqual(['35', '37']);
  });

  it('fetches adjusted prices once for the whole batch', async () => {
    let hits = 0;
    server.use(
      pricedFuzzworkHandler([]),
      http.get(`${ESI_BASE_URL}/markets/prices`, () => {
        hits += 1;
        return HttpResponse.json([{ type_id: 34, adjusted_price: 4.2, average_price: 4.5 }]);
      }),
      costIndexHandler()
    );

    const snapshots = await Promise.all(
      loadMarketSnapshots(
        Array.from({ length: 5 }, () => ({ hub: DEFAULT_TRADE_HUB, typeIds: [34] }))
      )
    );

    expect(hits).toBe(1);
    expect(snapshots.every((s) => s.adjustedPrices?.[34] === 4.2)).toBe(true);
  });

  it('gives each request its own build system and activity from one shared cost-index fetch', async () => {
    let hits = 0;
    server.use(
      pricedFuzzworkHandler([]),
      adjustedPricesHandler(),
      http.get(`${ESI_BASE_URL}/industry/systems`, () => {
        hits += 1;
        return HttpResponse.json([
          {
            solar_system_id: DEFAULT_TRADE_HUB.systemId,
            cost_indices: [
              { activity: 'manufacturing', cost_index: 0.0464 },
              { activity: 'reaction', cost_index: 0.0055 },
            ],
          },
          {
            solar_system_id: BUILD_SYSTEM_ID,
            cost_indices: [{ activity: 'manufacturing', cost_index: 0.0272 }],
          },
        ]);
      })
    );

    const [hubIndex, buildSystem, reaction] = await Promise.all(
      loadMarketSnapshots([
        { hub: DEFAULT_TRADE_HUB, typeIds: [34] },
        { hub: DEFAULT_TRADE_HUB, typeIds: [34], costIndexSystemId: BUILD_SYSTEM_ID },
        { hub: DEFAULT_TRADE_HUB, typeIds: [34], activity: 'reaction' },
      ])
    );

    expect(hubIndex?.systemCostIndex).toBe(0.0464);
    expect(buildSystem?.systemCostIndex).toBe(0.0272);
    expect(reaction?.systemCostIndex).toBe(0.0055);
    expect(hits).toBe(1);
  });

  it('returns nothing and fetches nothing for an empty request list', async () => {
    expect(await Promise.all(loadMarketSnapshots([]))).toEqual([]);
  });
});

describe('system cost indices: sharing and persistence', () => {
  it('concurrent snapshot loads share one cost-index request', async () => {
    const hits = { count: 0 };
    server.use(fuzzworkHandler(), adjustedPricesHandler(), countingCostIndexHandler(hits));

    const [a, b] = await Promise.all([
      loadMarketSnapshot(DEFAULT_TRADE_HUB, [34]),
      loadMarketSnapshot(DEFAULT_TRADE_HUB, [34], undefined, 'reaction'),
    ]);

    expect(hits.count).toBe(1);
    expect(a.systemCostIndex).toBe(0.0464);
    expect(b.systemCostIndex).toBe(0);
    expect(b.systemCostIndexMissing).toBe(true);
  });

  it('a reload inside the TTL reads the persisted indices instead of refetching', async () => {
    await db.esiCache.clear();
    const hits = { count: 0 };
    server.use(fuzzworkHandler(), adjustedPricesHandler(), countingCostIndexHandler(hits));

    vi.resetModules();
    await (await import('./marketData')).loadMarketSnapshot(DEFAULT_TRADE_HUB, [34]);
    expect(hits.count).toBe(1);

    await vi.waitFor(async () => {
      const keys = (await db.esiCache.toArray()).map((row) => row.key);
      expect(keys.some((key) => key.startsWith('industryCostIndices'))).toBe(true);
    });
    vi.resetModules();
    const snapshot = await (
      await import('./marketData')
    ).loadMarketSnapshot(DEFAULT_TRADE_HUB, [34]);

    expect(snapshot.systemCostIndex).toBe(0.0464);
    expect(hits.count).toBe(1);
  });
});

describe('system cost indices: an unreadable persisted tier', () => {
  it('is a miss, not the offline signal', async () => {
    server.use(fuzzworkHandler(), adjustedPricesHandler(), costIndexHandler());
    const bulkGet = vi
      .spyOn(db.esiCache, 'bulkGet')
      .mockRejectedValue(new Error('IndexedDB unavailable'));

    const snapshot = await loadMarketSnapshot(DEFAULT_TRADE_HUB, [34]);

    expect(snapshot.systemCostIndex).toBe(0.0464);
    expect(snapshot.adjustedPrices).toEqual({ 34: 4.2 });
    bulkGet.mockRestore();
  });
});

describe('loadSystemCostIndexFeed', () => {
  it('carries the real fetch time and shares the one fetch Build Plan already made', async () => {
    const hits = { count: 0 };
    server.use(countingCostIndexHandler(hits));
    const fetchedAt = Date.UTC(2026, 11, 3, 10);

    await loadSystemCostIndices('manufacturing', () => fetchedAt);
    const feed = await loadSystemCostIndexFeed('manufacturing', () => fetchedAt + 60_000);

    expect(hits.count).toBe(1);
    expect(feed?.fetchedAt).toEqual(new Date(fetchedAt));
    expect(feed?.values.get(DEFAULT_TRADE_HUB.systemId)).toBe(0.0464);
  });

  it('dates a reload inside the TTL from the persisted row, not from now', async () => {
    await db.esiCache.clear();
    const hits = { count: 0 };
    server.use(countingCostIndexHandler(hits));
    const fetchedAt = Date.now();

    vi.resetModules();
    await (await import('./marketData')).loadSystemCostIndices('manufacturing', () => fetchedAt);
    await vi.waitFor(async () => {
      const keys = (await db.esiCache.toArray()).map((row) => row.key);
      expect(keys.some((key) => key.startsWith('industryCostIndices'))).toBe(true);
    });
    vi.resetModules();
    const feed = await (
      await import('./marketData')
    ).loadSystemCostIndexFeed('manufacturing', () => fetchedAt + 60_000);

    expect(hits.count).toBe(1);
    expect(feed?.fetchedAt).toEqual(new Date(fetchedAt));
  });

  it('is null when ESI cannot be read', async () => {
    server.use(http.get(`${ESI_BASE_URL}/industry/systems`, () => HttpResponse.error()));
    expect(await loadSystemCostIndexFeed('reaction')).toBeNull();
  });
});
