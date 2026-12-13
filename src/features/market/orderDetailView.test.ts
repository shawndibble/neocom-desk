import { describe, it, expect } from 'vitest';
import {
  assembleOrderDetailView,
  keepPerUnit,
  itemKey,
  type OrderDetailCacheContents,
  type OrderDetailSnapshot,
} from './orderDetailView';
import { openOrderRow } from './__fixtures__/openOrderRow';
import type { UndercutRival } from '@/engine/market/undercut';
import type { CharacterSkills } from './openOrdersModel';
import { characterModifiers, NO_CHARACTER_MODIFIERS } from '@/engine/industry/characterModifiers';
import { orderFloor } from '@/engine/market/orderFloor';
import { adviseOrder } from './orderAdvice';
import { doThisPrice, orderDoThis } from './orderDoThis';
import { orderExits } from './orderExits';

const JITA_SYSTEM = 30000142;
const AMARR_SYSTEM = 30002187;
const PERIMETER_SYSTEM = 30000144;

const REGION_RIVAL: UndercutRival = {
  scope: 'region',
  price: 490,
  gapIsk: 10,
  gapPct: 2,
  volumeRemain: 50,
  locationId: 60000001,
  systemId: PERIMETER_SYSTEM,
  ordersBeatingMe: 1,
  unitsBeatingMe: 50,
};

const SNAPSHOT: OrderDetailSnapshot = {
  npcStations: new Map([[60003760, { name: 'Jita IV - Moon 4', systemId: JITA_SYSTEM }]]),
  stationsLoaded: true,
  stationPrices: new Map(),
  skillsByCharacter: new Map(),
  openOrders: { entries: [], skipped: [] },
};

const NOTHING_LOADED: OrderDetailCacheContents = {
  regionBooks: new Map(),
  regionBooksLoading: new Set(),
  structureBooks: new Map(),
  jumps: new Map(),
  refine: new Map(),
  hubBids: new Map(),
  hubBidsFailed: new Set(),
  history: new Map(),
};

function caches(overrides: Partial<OrderDetailCacheContents> = {}): OrderDetailCacheContents {
  return { ...NOTHING_LOADED, ...overrides };
}

describe('assembleOrderDetailView', () => {
  describe('hub bids', () => {
    it('is undefined until the hub bids load', () => {
      const view = assembleOrderDetailView(openOrderRow(), SNAPSHOT, caches());
      expect(view.hubs).toBeUndefined();
      expect(view.hubsFailed).toBe(false);
    });

    it('lists every trade hub with its bid and the route from this order', () => {
      const view = assembleOrderDetailView(
        openOrderRow(),
        SNAPSHOT,
        caches({
          hubBids: new Map([[34, { jita: 5.1, amarr: 5.4, dodixie: null, rens: 4.9, hek: null }]]),
          jumps: new Map([[`${JITA_SYSTEM}:${AMARR_SYSTEM}`, { kind: 'known', jumps: 9 }]]),
        })
      );
      expect(view.hubs).toEqual([
        { hubId: 'jita', systemName: 'Jita', stationId: 60003760, buyMax: 5.1, jumps: undefined },
        {
          hubId: 'amarr',
          systemName: 'Amarr',
          stationId: 60008494,
          buyMax: 5.4,
          jumps: { kind: 'known', jumps: 9 },
        },
        {
          hubId: 'dodixie',
          systemName: 'Dodixie',
          stationId: 60011866,
          buyMax: null,
          jumps: undefined,
        },
        { hubId: 'rens', systemName: 'Rens', stationId: 60004588, buyMax: 4.9, jumps: undefined },
        { hubId: 'hek', systemName: 'Hek', stationId: 60005686, buyMax: null, jumps: undefined },
      ]);
    });

    it('leaves every distance blank when the order sits somewhere with no known system', () => {
      const view = assembleOrderDetailView(
        openOrderRow({ locationId: 1_000_000_000_001, stationName: null }),
        SNAPSHOT,
        caches({
          hubBids: new Map([[34, { jita: 5, amarr: 5, dodixie: 5, rens: 5, hek: 5 }]]),
          jumps: new Map([[`${JITA_SYSTEM}:${AMARR_SYSTEM}`, { kind: 'known', jumps: 9 }]]),
        })
      );
      expect(view.hubs?.map((hub) => hub.jumps)).toEqual([
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
      ]);
    });

    it('says the hub lookup failed', () => {
      const view = assembleOrderDetailView(
        openOrderRow(),
        SNAPSHOT,
        caches({ hubBidsFailed: new Set([34]) })
      );
      expect(view.hubsFailed).toBe(true);
    });
  });

  describe('region jumps', () => {
    const rivalRow = openOrderRow({
      deepUndercut: { worst: REGION_RIVAL, byScope: { region: REGION_RIVAL } },
    });
    const routes = caches({
      jumps: new Map([[`${JITA_SYSTEM}:${PERIMETER_SYSTEM}`, { kind: 'known', jumps: 1 }]]),
    });

    it("is the route from this order's system to the region rival's", () => {
      expect(assembleOrderDetailView(rivalRow, SNAPSHOT, routes).regionJumps).toEqual({
        kind: 'known',
        jumps: 1,
      });
    });

    it('is undefined with no region rival yet', () => {
      expect(assembleOrderDetailView(openOrderRow(), SNAPSHOT, routes).regionJumps).toBeUndefined();
    });

    it("is undefined when this order's own system is unknown", () => {
      const snapshot = { ...SNAPSHOT, npcStations: new Map() };
      expect(assembleOrderDetailView(rivalRow, snapshot, routes).regionJumps).toBeUndefined();
    });
  });

  describe('refine comparison', () => {
    const SKILLS: CharacterSkills = {
      accountingLevel: 5,
      brokerRelationsLevel: 5,
      advancedBrokerRelationsLevel: 5,
      modifiers: characterModifiers({ skills: {}, implantTypeIds: [27174] }),
    };
    const ENTRY = { portionSize: 100, materials: [{ typeID: 34, quantity: 400 }] };
    const withSkills = { ...SNAPSHOT, skillsByCharacter: new Map([[1, SKILLS]]) };

    it("pairs this station's material prices with the order owner's modifiers", () => {
      const view = assembleOrderDetailView(
        openOrderRow({ typeId: 1230 }),
        withSkills,
        caches({
          refine: new Map([['60003760:1230', { entry: ENTRY, materialPrices: { 34: 4 } }]]),
        })
      );
      expect(view.reprocessing).toEqual({
        entry: ENTRY,
        materialPrices: { 34: 4 },
        modifiers: SKILLS.modifiers,
      });
    });

    it('ignores the same item priced at another station', () => {
      const view = assembleOrderDetailView(
        openOrderRow({ typeId: 1230 }),
        withSkills,
        caches({
          refine: new Map([['60008494:1230', { entry: ENTRY, materialPrices: { 34: 4 } }]]),
        })
      );
      expect(view.reprocessing).toBeUndefined();
    });

    it("is undefined when the order owner's skills did not load", () => {
      const view = assembleOrderDetailView(
        openOrderRow({ typeId: 1230 }),
        {
          ...SNAPSHOT,
          skillsByCharacter: new Map([[2, { ...SKILLS, modifiers: NO_CHARACTER_MODIFIERS }]]),
        },
        caches({
          refine: new Map([['60003760:1230', { entry: ENTRY, materialPrices: { 34: 4 } }]]),
        })
      );
      expect(view.reprocessing).toBeUndefined();
    });
  });

  describe('relist fees', () => {
    function flooredRow(skills: CharacterSkills, unitCost: number, remainingQuantity: number) {
      const floor = orderFloor({
        unitCost,
        remainingQuantity,
        accountingLevel: skills.accountingLevel,
        brokerRelationsLevel: skills.brokerRelationsLevel,
        advancedBrokerRelationsLevel: skills.advancedBrokerRelationsLevel,
      });
      if (!floor) throw new Error('expected a floor for this fixture');
      return openOrderRow({
        floor,
        volumeRemain: remainingQuantity,
        costBasis: { unitCost, runId: 'run-1', runQuantity: 8, materialCost: 2500, jobFee: 1000 },
      });
    }
    const snapshotWith = (skills: CharacterSkills) => ({
      ...SNAPSHOT,
      skillsByCharacter: new Map([[1, skills]]),
    });

    it("reads sales tax off the relist price at the owner's Accounting level", () => {
      const skills: CharacterSkills = {
        accountingLevel: 5,
        brokerRelationsLevel: 5,
        advancedBrokerRelationsLevel: 5,
        modifiers: NO_CHARACTER_MODIFIERS,
      };
      const row = openOrderRow({
        floor: { relist: 1000, fill: 900 },
        costBasis: {
          unitCost: 950,
          runId: 'run-1',
          runQuantity: 8,
          materialCost: 2500,
          jobFee: 1000,
        },
      });
      const fees = assembleOrderDetailView(row, snapshotWith(skills), caches()).relistFees;
      expect(fees?.salesTax).toBeCloseTo(33.75, 6);
      expect(fees?.brokerFee).toBeCloseTo(16.25, 6);
    });

    it('sums cost per unit, sales tax and broker fee to exactly the relist floor', () => {
      const skills: CharacterSkills = {
        accountingLevel: 3,
        brokerRelationsLevel: 2,
        advancedBrokerRelationsLevel: 1,
        modifiers: NO_CHARACTER_MODIFIERS,
      };
      const row = flooredRow(skills, 437.5, 1);
      const fees = assembleOrderDetailView(row, snapshotWith(skills), caches()).relistFees;
      expect(fees).not.toBeNull();
      expect(437.5 + fees!.salesTax + fees!.brokerFee).toBeCloseTo(row.floor!.relist, 6);
    });

    it('spreads the broker fee minimum across a large remaining quantity, not re-applied per unit', () => {
      const skills: CharacterSkills = {
        accountingLevel: 5,
        brokerRelationsLevel: 5,
        advancedBrokerRelationsLevel: 5,
        modifiers: NO_CHARACTER_MODIFIERS,
      };
      const row = flooredRow(skills, 10, 10_000);
      const fees = assembleOrderDetailView(row, snapshotWith(skills), caches()).relistFees;
      expect(fees!.brokerFee).toBeLessThan(5);
      expect(10 + fees!.salesTax + fees!.brokerFee).toBeCloseTo(row.floor!.relist, 6);
    });

    it("is null without the owner's skills or without a floor", () => {
      const skills: CharacterSkills = {
        accountingLevel: 5,
        brokerRelationsLevel: 5,
        advancedBrokerRelationsLevel: 5,
        modifiers: NO_CHARACTER_MODIFIERS,
      };
      const row = flooredRow(skills, 437.5, 1);
      expect(assembleOrderDetailView(row, SNAPSHOT, caches()).relistFees).toBeNull();
      expect(
        assembleOrderDetailView({ ...row, floor: null }, snapshotWith(skills), caches()).relistFees
      ).toBeNull();
    });
  });

  describe('loaded books', () => {
    const BOOK = { competitors: [], fetchedAt: 1, truncated: false };
    const HISTORY = { points: [], fetchedAt: 1 };

    it("reads the region book and price history for this order's region and item only", () => {
      const view = assembleOrderDetailView(
        openOrderRow(),
        SNAPSHOT,
        caches({
          regionBooks: new Map([['10000002:35', BOOK]]),
          history: new Map([['10000043:34', HISTORY]]),
        })
      );
      expect(view.deep).toBeNull();
      expect(view.history).toBeNull();

      const loaded = assembleOrderDetailView(
        openOrderRow(),
        SNAPSHOT,
        caches({
          regionBooks: new Map([['10000002:34', BOOK]]),
          history: new Map([['10000002:34', HISTORY]]),
        })
      );
      expect(loaded.deep).toBe(BOOK);
      expect(loaded.history).toBe(HISTORY);
    });

    it('says the region book is loading while it is in flight', () => {
      const view = assembleOrderDetailView(
        openOrderRow(),
        SNAPSHOT,
        caches({ regionBooksLoading: new Set(['10000002:34']) })
      );
      expect(view.loadingDeep).toBe(true);
    });

    it("reads this structure's own book", () => {
      const row = openOrderRow({ locationId: 1_000_000_000_001, stationName: null });
      const view = assembleOrderDetailView(
        row,
        SNAPSHOT,
        caches({ structureBooks: new Map([[1_000_000_000_001, BOOK]]) })
      );
      expect(view.structureMarket).toBe(BOOK);
      expect(
        assembleOrderDetailView(openOrderRow(), SNAPSHOT, caches()).structureMarket
      ).toBeNull();
    });

    it('knows whether the station tier priced this item here, and whether the station lookup loaded', () => {
      const snapshot: OrderDetailSnapshot = {
        ...SNAPSHOT,
        stationsLoaded: false,
        stationPrices: new Map([
          ['60003760:34', { buyMax: 4, sellMin: 5, buyVolume: 1, sellVolume: 1 }],
        ]),
      };
      const view = assembleOrderDetailView(openOrderRow(), snapshot, caches());
      expect(view.stationChecked).toBe(true);
      expect(view.stationsLoaded).toBe(false);
      expect(assembleOrderDetailView(openOrderRow(), SNAPSHOT, caches()).stationChecked).toBe(
        false
      );
    });

    it('names NPC stations and returns null for anything else', () => {
      const view = assembleOrderDetailView(openOrderRow(), SNAPSHOT, caches());
      expect(view.stationNameFor(60003760)).toBe('Jita IV - Moon 4');
      expect(view.stationNameFor(1_000_000_000_001)).toBeNull();
    });
  });
});

describe('Order Detail copy price and keep per unit', () => {
  const figures = (row: ReturnType<typeof openOrderRow>, advice = adviseOrder(row)) => ({
    copyPrice: doThisPrice(orderDoThis(row, advice)),
    keepPerUnit: keepPerUnit(row, advice.verdict),
  });
  const call = (row: ReturnType<typeof openOrderRow>) => figures(row);
  const UNDERCUT = {
    problem: 'undercutStation' as const,
    problems: ['undercutStation' as const],
    worstScope: 'station' as const,
    station: { bestPrice: 450, beatsMe: true, gapIsk: 50, gapPct: 10 },
  };

  it('copies the undercut price and keeps the margin after undercutting when the call is to match them', () => {
    const row = openOrderRow({ ...UNDERCUT, floor: { relist: 400, fill: 390 } });
    const { copyPrice, keepPerUnit } = call(row);
    expect(copyPrice).toBe(449.9);
    expect(keepPerUnit).toBeCloseTo(49.9, 2);
    expect(keepPerUnit).toBeCloseTo(adviseOrder(row).verdict!.amount!, 6);
  });

  it('copies the rounded-up floor when the call is to put the price up, and keeps the loss the verdict states', () => {
    const row = openOrderRow({
      problem: 'belowFloor',
      problems: ['belowFloor'],
      belowFloor: true,
      floor: { relist: 520, fill: 510 },
    });
    expect(call(row)).toEqual({ copyPrice: 520, keepPerUnit: -10 });
    expect(call(row).keepPerUnit).toBe(-adviseOrder(row).verdict!.amount!);
    expect(call(row).keepPerUnit).toBe(
      orderExits({ row }).find((exit) => exit.kind === 'hold')!.netPerUnit
    );
  });

  it('copies nothing when the call is to hold: "let it go" and "leave it alone" keep your own price', () => {
    const letGo = openOrderRow({ ...UNDERCUT, floor: { relist: 480, fill: 470 } });
    expect(call(letGo)).toEqual({ copyPrice: null, keepPerUnit: 30 });
    const healthy = openOrderRow({ floor: { relist: 400, fill: 390 } });
    expect(call(healthy)).toEqual({ copyPrice: null, keepPerUnit: 110 });
  });

  it('copies the same one-tick undercut the row offers when there is no floor, and keeps nothing it cannot know', () => {
    const row = openOrderRow(UNDERCUT);
    expect(call(row)).toEqual({ copyPrice: 449.9, keepPerUnit: null });
  });

  it('copies one tick over the rival bid for an outbid buy order', () => {
    const row = openOrderRow({
      isBuyOrder: true,
      problem: 'outbid',
      problems: ['outbid'],
      worstScope: 'station',
      station: { bestPrice: 520, beatsMe: true, gapIsk: 20, gapPct: 4 },
    });
    expect(call(row)).toEqual({ copyPrice: 520.1, keepPerUnit: null });
  });

  it('copies nothing for a price-up verdict whose price is null, never a price its sentence lacks', () => {
    const row = openOrderRow({ ...UNDERCUT, floor: { relist: 400, fill: 390 } });
    const advice = {
      ...adviseOrder(row),
      verdict: { kind: 'raisePrice' as const, amount: 200, price: null },
    };
    expect(figures(row, advice).copyPrice).toBeNull();
  });
});

describe('assembleOrderDetailView — room to raise (#7425)', () => {
  const row = openOrderRow({
    isBuyOrder: false,
    price: 100,
    volumeRemain: 1000,
    feeRates: { brokerPct: 1.5, taxPct: 3.375, advancedBrokerRelationsLevel: 5 },
  });
  const ask = {
    orderId: 999,
    price: 150,
    locationId: row.locationId,
    systemId: JITA_SYSTEM,
    volumeRemain: 5,
    isBuyOrder: false,
  };
  const view = (truncated: boolean, over: Partial<typeof row> = {}, snapshot = SNAPSHOT) =>
    assembleOrderDetailView(
      { ...row, ...over },
      snapshot,
      caches({
        regionBooks: new Map([
          [itemKey(row.regionId, row.typeId), { competitors: [ask], fetchedAt: 0, truncated }],
        ]),
      })
    );

  it('reads the next seller off the loaded region book', () => {
    expect(view(false).raise?.price).toBe(149.9);
  });

  it('stays silent without a whole book, for a buy order, or when the station price says beaten', () => {
    expect(assembleOrderDetailView(row, SNAPSHOT, NOTHING_LOADED).raise).toBeNull();
    expect(view(true).raise).toBeNull();
    expect(view(false, { isBuyOrder: true }).raise).toBeNull();
    expect(view(false, { stationName: null }).raise).toBeNull();
    expect(
      view(false, { station: { bestPrice: 90, beatsMe: true, gapIsk: 10, gapPct: 10 } }).raise
    ).toBeNull();
  });

  it("does not count another of the player's Characters as the next seller", () => {
    const snapshot: OrderDetailSnapshot = {
      ...SNAPSHOT,
      openOrders: {
        entries: [
          {
            characterId: 2,
            characterName: 'Beta',
            fetchedAt: 0,
            fromCache: false,
            needsReauth: false,
            orders: [{ order_id: ask.orderId } as never],
          },
        ],
        skipped: [],
      },
    };
    expect(view(false, {}, snapshot).raise).toBeNull();
  });
});
