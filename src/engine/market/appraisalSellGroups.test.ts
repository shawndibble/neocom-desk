import { describe, expect, it } from 'vitest';
import { buildAppraisal, type AppraisalItem } from './appraisal';
import {
  appraisalRowTurnIn,
  appraisalSellGroups,
  daysToClear,
  type AppraisalSellPlanOptions,
  type AppraisalTurnInLookup,
} from './appraisalSellGroups';
import { tradesOnFewDays, type ItemSales } from './haulingMarket';
import { ZERO_STANDINGS } from './standings';
import type { TurnInOffer } from './turnIn';

function item(overrides: Partial<AppraisalItem> & { typeId: number }): AppraisalItem {
  return { name: `Item ${overrides.typeId}`, quantity: 10, buy: 100, sell: 200, ...overrides };
}

const FEES = { accountingLevel: 0, brokerRelationsLevel: 0, standing: ZERO_STANDINGS };

function plan(items: AppraisalItem[], options: Partial<AppraisalSellPlanOptions> = {}) {
  return appraisalSellGroups(buildAppraisal(items, 100), {
    refineBasis: 'buy',
    fees: FEES,
    pricePercent: 100,
    ...options,
  });
}

function groups(items: AppraisalItem[], turnIn?: AppraisalTurnInLookup) {
  const g = plan(items, { turnIn });
  return {
    sellNow: g.sellNow.map((i) => i.typeId),
    list: g.list.map((i) => i.typeId),
    refine: g.refine.map((i) => i.typeId),
    turnIn: g.turnIn.map((i) => i.typeId),
  };
}

function sold(perDay: number, overrides: Partial<ItemSales> = {}): ItemSales {
  return { perDay, daysWithTrades: 30, days: 30, ...overrides };
}

function ids(items: readonly AppraisalItem[]) {
  return items.map((i) => i.typeId);
}

function bulk(overrides: Partial<AppraisalItem> & { typeId: number }): AppraisalItem {
  return item({ quantity: 1000, ...overrides });
}

function offer(overrides: Partial<TurnInOffer> = {}): TurnInOffer {
  return {
    objectiveId: 'obj-1',
    campaignId: 'camp-1',
    typeId: 1,
    iskPerItem: 60,
    iskPerInterval: 60,
    iskInterval: 1,
    lpPerItem: 0,
    lpPerBlock: 0,
    lpBlockSize: null,
    lpCorporationId: null,
    lpValue: null,
    lpIskPerItem: null,
    totalPerItem: 60,
    traderTypeId: 900,
    traderName: 'Secure Strength Trader',
    systemId: 30045324,
    progress: 0,
    targetProgress: 1_000_000,
    filled: 0,
    remaining: 1_000_000,
    maxPerParticipant: null,
    ...overrides,
  };
}

function lookup(
  offers: TurnInOffer[],
  contributed?: Record<string, number>
): AppraisalTurnInLookup {
  return {
    offerFor: (typeId) => offers.find((o) => o.typeId === typeId) ?? null,
    contributedTo: contributed ? (objectiveId) => contributed[objectiveId] ?? null : undefined,
  };
}

describe('appraisalSellGroups', () => {
  it('turns in an item whose Turn-in Reward beats selling it now', () => {
    expect(groups([item({ typeId: 1, buy: 50, sell: 55 })], lookup([offer()]))).toEqual({
      sellNow: [],
      list: [],
      refine: [],
      turnIn: [1],
    });
  });

  it('sells an item whose Turn-in Reward does not beat Sell now', () => {
    const g = groups([item({ typeId: 1, buy: 60, sell: 100 })], lookup([offer()]));
    expect(g.turnIn).toEqual([]);
    expect(g.list).toEqual([1]);
  });

  it('turns in an item nobody is buying, and leaves items without an offer alone', () => {
    const g = groups(
      [item({ typeId: 1, buy: null, sell: null }), item({ typeId: 2 })],
      lookup([offer()])
    );
    expect(g).toEqual({ sellNow: [], list: [2], refine: [], turnIn: [1] });
  });

  it('puts an item in no turn-in group without turn-in data', () => {
    expect(groups([item({ typeId: 1, buy: 50 })]).turnIn).toEqual([]);
  });

  it('keeps a refine win over a smaller Turn-in Reward, and turns in over a smaller refine', () => {
    const refinable = item({
      typeId: 1,
      buy: 10,
      refine: { valueAtFullPrice: 5000, pricedAll: true, unitsLeftOver: 0 },
    });
    expect(groups([refinable], lookup([offer()])).refine).toEqual([1]);
    expect(groups([refinable], lookup([offer({ iskPerInterval: 600 })])).turnIn).toEqual([1]);
  });

  it('lists every item in exactly one group', () => {
    const g = groups(
      [
        item({ typeId: 1, buy: 50, sell: 55 }),
        item({ typeId: 2 }),
        item({ typeId: 3, sell: null }),
      ],
      lookup([offer()])
    );
    expect(g).toEqual({ sellNow: [3], list: [2], refine: [], turnIn: [1] });
  });

  it('lists an item whose undercut price beats the best buy order', () => {
    expect(groups([item({ typeId: 1 })])).toEqual({
      sellNow: [],
      list: [1],
      refine: [],
      turnIn: [],
    });
  });

  it('sells now when the undercut price is no better than the best buy order', () => {
    expect(groups([item({ typeId: 1, buy: 150, sell: 101 })])).toEqual({
      sellNow: [1],
      list: [],
      refine: [],
      turnIn: [],
    });
  });

  it('sells now when nobody is selling, so there is nothing to undercut', () => {
    expect(groups([item({ typeId: 1, sell: null })]).sellNow).toEqual([1]);
  });

  it('leaves out an item with neither a buy order nor a legal undercut', () => {
    expect(groups([item({ typeId: 1, buy: null, sell: null })])).toEqual({
      sellNow: [],
      list: [],
      refine: [],
      turnIn: [],
    });
  });

  it('lists an item nobody is buying, since listing needs no buyer', () => {
    expect(groups([item({ typeId: 1, buy: null })]).list).toEqual([1]);
  });

  it('refines an item when refining beats selling it as is, and not twice', () => {
    const refinable = item({
      typeId: 1,
      refine: { valueAtFullPrice: 5000, pricedAll: true, unitsLeftOver: 0 },
    });
    expect(groups([refinable])).toEqual({ sellNow: [], list: [], refine: [1], turnIn: [] });
  });

  it('sells a refinable item that refining does not beat', () => {
    const notWorth = item({
      typeId: 1,
      refine: { valueAtFullPrice: 10, pricedAll: true, unitsLeftOver: 0 },
    });
    expect(groups([notWorth]).list).toEqual([1]);
  });

  it('keeps each group in the pasted order and puts every item in at most one', () => {
    const g = groups([item({ typeId: 3 }), item({ typeId: 2, sell: null }), item({ typeId: 1 })]);
    expect(g).toEqual({ sellNow: [2], list: [3, 1], refine: [], turnIn: [] });
  });
});

describe('appraisalSellGroups after fees', () => {
  it('lists an item that pays more listed than refined, even when refining beats selling now', () => {
    const g = plan([
      bulk({
        typeId: 1,
        buy: 100,
        sell: 400,
        refine: { valueAtFullPrice: 150_000, pricedAll: true, unitsLeftOver: 0 },
      }),
    ]);
    expect(ids(g.list)).toEqual([1]);
    expect(g.refine).toEqual([]);
  });

  it('sells now when the undercut beats the buy order but loses once tax and broker fee are paid', () => {
    const g = plan([bulk({ typeId: 1, buy: 100, sell: 102 })]);
    expect(ids(g.sellNow)).toEqual([1]);
    expect(g.list).toEqual([]);
  });

  it('sells now when listing gains less ISK than the minimum', () => {
    const items = [bulk({ typeId: 1, buy: 100, sell: 120 })];
    expect(ids(plan(items, { minGain: { unit: 'isk', value: 20_000 } }).sellNow)).toEqual([1]);
    expect(ids(plan(items, { minGain: { unit: 'isk', value: 1_000 } }).list)).toEqual([1]);
  });

  it('sells now when listing gains less than the minimum percent over selling now', () => {
    const items = [bulk({ typeId: 1, buy: 100, sell: 120 })];
    expect(ids(plan(items, { minGain: { unit: 'pct', value: 20 } }).sellNow)).toEqual([1]);
    expect(ids(plan(items, { minGain: { unit: 'pct', value: 5 } }).list)).toEqual([1]);
  });

  it('fills the free order slots with the biggest gains and makes the rest wait', () => {
    const g = plan(
      [
        bulk({ typeId: 1, buy: 100, sell: 150 }),
        bulk({ typeId: 2, buy: 100, sell: 300 }),
        bulk({ typeId: 3, buy: 100, sell: 200 }),
      ],
      { freeSlots: 2 }
    );
    expect(ids(g.list)).toEqual([2, 3]);
    expect(ids(g.wait)).toEqual([1]);
    expect(g.sellNow).toEqual([]);
  });

  it('sells the overflow now on Clear out, refining what refines for more', () => {
    const g = plan(
      [
        bulk({ typeId: 1, buy: 100, sell: 300 }),
        bulk({ typeId: 2, buy: 100, sell: 200 }),
        bulk({
          typeId: 3,
          buy: 100,
          sell: 250,
          refine: { valueAtFullPrice: 150_000, pricedAll: true, unitsLeftOver: 0 },
        }),
      ],
      { freeSlots: 1, clearOut: true }
    );
    expect(ids(g.list)).toEqual([1]);
    expect(ids(g.sellNow)).toEqual([2]);
    expect(ids(g.refine)).toEqual([3]);
    expect(g.wait).toEqual([]);
    expect(ids([...g.cleared])).toEqual([2, 3]);
  });

  it('keeps an overflow item nobody buys waiting, even on Clear out', () => {
    const g = plan(
      [bulk({ typeId: 1, buy: 100, sell: 300 }), bulk({ typeId: 2, buy: null, sell: 200 })],
      { freeSlots: 1, clearOut: true }
    );
    expect(ids(g.list)).toEqual([2]);
    expect(
      ids(plan([bulk({ typeId: 2, buy: null })], { freeSlots: 0, clearOut: true }).wait)
    ).toEqual([2]);
  });

  it('gives slow sellers a slot only after every fast seller, and names them', () => {
    const items = [
      bulk({ typeId: 1, buy: 100, sell: 300 }),
      bulk({ typeId: 2, buy: 100, sell: 150 }),
    ];
    const sales = (typeId: number) => sold(typeId === 1 ? 10 : 10_000);
    const tight = plan(items, { freeSlots: 1, sales });
    expect(ids(tight.list)).toEqual([2]);
    expect(ids(tight.wait)).toEqual([1]);
    expect([...tight.slow]).toEqual([[items[0], 'volume']]);
    expect(ids(plan(items, { freeSlots: 2, sales }).list)).toEqual([1, 2]);
  });

  it('counts an item with no sales in the region as slow, and none when sales are unknown', () => {
    const items = [bulk({ typeId: 1, buy: 100, sell: 300 })];
    expect(
      ids([...plan(items, { sales: () => sold(0, { daysWithTrades: 0 }) }).slow.keys()])
    ).toEqual([1]);
    expect([...plan(items, { sales: () => null }).slow.keys()]).toEqual([]);
  });

  it('counts an item that trades on few days as slow, even when one sale would clear it', () => {
    const pants = item({ typeId: 1, quantity: 1, buy: 9_260_000, sell: 50_000_000 });
    const g = plan([pants], { sales: () => sold(8 / 30, { daysWithTrades: 6 }) });
    expect([...g.slow.values()]).toEqual(['fewDays']);
    expect([...plan([pants], { sales: () => sold(8 / 30) }).slow]).toEqual([]);
  });

  it('judges few trading days against the days the sales cover', () => {
    expect(tradesOnFewDays(sold(1, { daysWithTrades: 7 }))).toBe(true);
    expect(tradesOnFewDays(sold(1, { daysWithTrades: 8 }))).toBe(false);
    expect(tradesOnFewDays(sold(1, { daysWithTrades: 2, days: 5 }))).toBe(false);
    expect(tradesOnFewDays(sold(1, { daysWithTrades: 1, days: 5 }))).toBe(true);
  });

  it('prices each item on its chosen route and its gain over the next best', () => {
    const listed = bulk({ typeId: 1, buy: 100, sell: 200 });
    const g = plan([listed]);
    expect(g.figures.get(listed)?.net).toBeCloseTo(178_910.5, 1);
    expect(g.figures.get(listed)?.gain).toBeCloseTo(178_910.5 - 92_500, 1);
  });

  it('keeps what a sell order would add on an item that sells now, so the plan can say why', () => {
    const loses = bulk({ typeId: 1, buy: 100, sell: 102 });
    const small = bulk({ typeId: 2, buy: 100, sell: 120 });
    const unlisted = bulk({ typeId: 3, sell: null });
    const g = plan([loses, small, unlisted], { minGain: { unit: 'isk', value: 20_000 } });
    expect(ids(g.sellNow)).toEqual([1, 2, 3]);
    expect(g.figures.get(loses)).toMatchObject({ reason: 'listLess' });
    expect(g.figures.get(loses)?.gain).toBeLessThan(0);
    expect(g.figures.get(small)).toMatchObject({ reason: 'belowMin' });
    expect(g.figures.get(small)?.gain).toBeGreaterThan(0);
    expect(g.figures.get(unlisted)).toMatchObject({ gain: null, reason: 'noSellOrders' });
    const atBuy = bulk({ typeId: 5, buy: 200, sell: 200 });
    expect(plan([atBuy]).figures.get(atBuy)).toMatchObject({ reason: 'noRoomAboveBuy' });
    const cleared = plan([bulk({ typeId: 4, sell: 300 }), small], { freeSlots: 1, clearOut: true });
    expect(cleared.figures.get(small)).toMatchObject({ reason: 'noSlot' });
    expect(cleared.figures.get(small)?.gain).toBeGreaterThan(0);
  });
});

describe('appraisalSellGroups against every route', () => {
  it('lists rather than turns in when the sell order pays more than the Turn-in Reward', () => {
    const g = plan([bulk({ typeId: 1, buy: 50, sell: 400 })], {
      turnIn: lookup([offer({ iskPerInterval: 60 })]),
    });
    expect(ids(g.list)).toEqual([1]);
    expect(g.turnIn).toEqual([]);
  });

  it('never lists at or below the best buy order, even when buy orders take only part', () => {
    const g = plan([
      bulk({
        typeId: 1,
        buy: 100,
        sell: 100.01,
        buyWalk: { topBid: 100, topBidTakes: 10, filled: 10, unsold: 990, movedPrice: false },
      }),
    ]);
    expect(g.list).toEqual([]);
    expect(ids(g.sellNow)).toEqual([1]);
  });

  it('takes the broker fee off a refine priced on sell orders', () => {
    const refinable = bulk({
      typeId: 1,
      buy: 100,
      sell: 101,
      refine: {
        valueAtFullPrice: 90_000,
        pricedAll: true,
        unitsLeftOver: 0,
        sellValueAtFullPrice: 120_000,
        sellPricedAll: true,
      },
    });
    expect(plan([refinable], { refineBasis: 'sell' }).figures.get(refinable)?.net).toBeCloseTo(
      120_000 * (1 - 0.075 - 0.03),
      0
    );
  });
});

describe('daysToClear', () => {
  it('rounds up the days regional sales take to clear the pile', () => {
    expect(daysToClear(12_000, 480)).toBe(25);
    expect(daysToClear(10, 4)).toBe(3);
  });

  it('is null when nothing sells here', () => {
    expect(daysToClear(10, 0)).toBeNull();
  });
});

describe('appraisalRowTurnIn', () => {
  const rowOf = (i: AppraisalItem) => buildAppraisal([i], 100).rows[0]!;

  it('prices the pile turned in against Sell now for the same units', () => {
    const turnIn = appraisalRowTurnIn(
      rowOf(item({ typeId: 1, buy: 50 })),
      'buy',
      lookup([offer()])
    );
    expect(turnIn).toMatchObject({ sellNow: 500, over: 100, beats: true });
    expect(turnIn?.reward.total).toBe(600);
  });

  it('is null for an item with no Active offer, or one the objective takes no more of', () => {
    expect(appraisalRowTurnIn(rowOf(item({ typeId: 2 })), 'buy', lookup([offer()]))).toBeNull();
    expect(
      appraisalRowTurnIn(rowOf(item({ typeId: 1 })), 'buy', lookup([offer({ remaining: 0 })]))
    ).toBeNull();
  });

  it("counts only what the Character's cap still takes, and compares Sell now for those units", () => {
    const turnIn = appraisalRowTurnIn(
      rowOf(item({ typeId: 1, buy: 50 })),
      'buy',
      lookup([offer({ maxPerParticipant: 10 })], { 'obj-1': 6 })
    );
    expect(turnIn?.reward.quantity).toBe(4);
    expect(turnIn).toMatchObject({ sellNow: 200, over: 40, beats: true });
  });

  it('does not beat selling on a tie', () => {
    expect(
      appraisalRowTurnIn(rowOf(item({ typeId: 1, buy: 60 })), 'buy', lookup([offer()]))?.beats
    ).toBe(false);
  });
});
