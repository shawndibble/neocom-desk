import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS, MINUTE_MS } from './timeConstants.js';
import {
  addPairToDay,
  decodeHubOrders,
  parseHubActivityDay,
  diffHubOrders,
  encodeHubOrders,
  HubOrderFold,
  type HubOrder,
} from './hubOrderActivity.js';

const T0 = Date.parse('2026-12-02T21:15:06Z');
const T1 = T0 + 30 * MINUTE_MS;
const ISSUED = Date.parse('2026-11-30T10:00:00Z');

function order(over: Partial<HubOrder> = {}): HubOrder {
  return {
    orderId: 1,
    typeId: 34,
    isBuy: false,
    price: 10,
    remain: 100,
    total: 100,
    issuedMs: ISSUED,
    durationDays: 90,
    ...over,
  };
}

function book(...orders: HubOrder[]): Map<number, HubOrder> {
  return new Map(orders.map((o) => [o.orderId, o]));
}

const SELL = 0;
const BUY = 1;

describe('diffHubOrders', () => {
  it('counts a partial fill on a resting order at its price, on its side', () => {
    const diff = diffHubOrders(book(order()), book(order({ remain: 60 })), T0, T1);
    expect(diff.get(34)?.[SELL]).toEqual({
      fillUnits: 40,
      fillIsk: 400,
      fills: 1,
      reprices: 0,
      opened: 0,
      expired: 0,
      vanished: 0,
      vanishedUnits: 0,
    });
    expect(diff.get(34)?.[BUY].fills).toBe(0);
  });

  it('keeps buy-side fills apart from sell-side fills', () => {
    const diff = diffHubOrders(
      book(order({ orderId: 2, isBuy: true, price: 9, remain: 50, total: 50 })),
      book(order({ orderId: 2, isBuy: true, price: 9, remain: 20, total: 50 })),
      T0,
      T1
    );
    expect(diff.get(34)?.[BUY]).toMatchObject({ fillUnits: 30, fillIsk: 270, fills: 1 });
    expect(diff.get(34)?.[SELL].fillUnits).toBe(0);
  });

  it('counts a price change as a re-price, and prices a fill in the same interval at the old price', () => {
    const diff = diffHubOrders(
      book(order()),
      book(order({ price: 9.5, remain: 90, issuedMs: T0 + 10 * MINUTE_MS })),
      T0,
      T1
    );
    expect(diff.get(34)?.[SELL]).toMatchObject({
      reprices: 1,
      fillUnits: 10,
      fillIsk: 100,
      fills: 1,
    });
  });

  it('counts a moved issued time alone as a re-price', () => {
    const diff = diffHubOrders(
      book(order()),
      book(order({ issuedMs: T0 + 5 * MINUTE_MS })),
      T0,
      T1
    );
    expect(diff.get(34)?.[SELL]).toMatchObject({ reprices: 1, fills: 0 });
  });

  it('counts a new order, and what of it already filled before it was seen', () => {
    const diff = diffHubOrders(
      book(),
      book(order({ orderId: 3, remain: 70, total: 100, issuedMs: T0 + MINUTE_MS })),
      T0,
      T1
    );
    expect(diff.get(34)?.[SELL]).toMatchObject({
      opened: 1,
      fillUnits: 30,
      fillIsk: 300,
      fills: 1,
    });
  });

  it('counts an old order that reappears as opened, without its lifetime of fills', () => {
    const diff = diffHubOrders(book(), book(order({ remain: 10, total: 1000 })), T0, T1);
    expect(diff.get(34)?.[SELL]).toMatchObject({ opened: 1, fillUnits: 0, fills: 0 });
  });

  it('books no fill for an old order that goes missing and reappears modified, since its id predates the earlier snapshot', () => {
    const resting = order({ orderId: 50 });
    const old = order({ orderId: 10, remain: 20, total: 1000 });
    const missed = diffHubOrders(book(resting, old), book(resting), T0 - 30 * MINUTE_MS, T0);
    expect(missed.get(34)?.[SELL]).toMatchObject({ vanished: 1, vanishedUnits: 20, fills: 0 });
    const back = diffHubOrders(
      book(resting),
      book(resting, { ...old, remain: 10, issuedMs: T0 + MINUTE_MS }),
      T0,
      T1
    );
    expect(back.get(34)?.[SELL]).toMatchObject({ opened: 1, fillUnits: 0, fills: 0 });
  });

  it('books the opening fill of a new order whose id is below one issued during the earlier crawl', () => {
    const resting = order({ orderId: 50 });
    const crawled = order({ orderId: 70, issuedMs: T0 - MINUTE_MS });
    const diff = diffHubOrders(
      book(resting, crawled),
      book(resting, crawled, order({ orderId: 60, remain: 70, issuedMs: T0 - 2 * MINUTE_MS })),
      T0,
      T1
    );
    expect(diff.get(34)?.[SELL]).toMatchObject({ opened: 1, fillUnits: 30, fills: 1 });
  });

  it('counts an order gone at or after its expiry as expired, never as a fill', () => {
    const expiring = order({ issuedMs: T1 - 90 * DAY_MS });
    const diff = diffHubOrders(book(expiring), book(), T0, T1);
    expect(diff.get(34)?.[SELL]).toMatchObject({
      expired: 1,
      vanished: 0,
      fillUnits: 0,
    });
  });

  it('counts an order gone before its expiry as vanished, with its units, never as a fill', () => {
    const diff = diffHubOrders(book(order({ remain: 25 })), book(), T0, T1);
    expect(diff.get(34)?.[SELL]).toMatchObject({
      vanished: 1,
      vanishedUnits: 25,
      expired: 0,
      fillUnits: 0,
      fills: 0,
    });
  });

  it('reports nothing for a type whose orders did not change', () => {
    expect(diffHubOrders(book(order()), book(order()), T0, T1).size).toBe(0);
  });
});

describe('addPairToDay', () => {
  const diff = diffHubOrders(book(order()), book(order({ remain: 60 })), T0, T1);

  it('starts a day from the pair, keyed on the later snapshot', () => {
    const day = addPairToDay(null, 60003760, diff, T0, T1);
    expect(day).toMatchObject({
      stationId: 60003760,
      day: '2026-12-02',
      lastAsOf: T1,
      pairs: 1,
      spanMinutes: 30,
    });
    expect(day.types[34][SELL]).toEqual([40, 400, 1, 0, 0, 0, 0, 0]);
    expect(day.types[34][BUY]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('adds a later pair onto the same day', () => {
    const first = addPairToDay(null, 60003760, diff, T0, T1);
    const next = addPairToDay(first, 60003760, diff, T1, T1 + 30 * MINUTE_MS);
    expect(next.pairs).toBe(2);
    expect(next.spanMinutes).toBe(60);
    expect(next.types[34][SELL][0]).toBe(80);
  });

  it('ignores a pair it has already counted', () => {
    const first = addPairToDay(null, 60003760, diff, T0, T1);
    expect(addPairToDay(first, 60003760, diff, T0, T1)).toBe(first);
  });

  it('starts fresh when the stored day is another day', () => {
    const yesterday = addPairToDay(null, 60003760, diff, T0 - DAY_MS, T1 - DAY_MS);
    expect(addPairToDay(yesterday, 60003760, diff, T0, T1).pairs).toBe(1);
  });
});

describe('HubOrderFold', () => {
  it('keeps only orders at the hub stations it was given', () => {
    const fold = new HubOrderFold([60003760]);
    fold.add(60003760, order());
    fold.add(60008494, order({ orderId: 2 }));
    expect([...fold.orders(60003760).keys()]).toEqual([1]);
    expect(fold.orders(60008494).size).toBe(0);
  });

  it('drops an order with a field that did not parse', () => {
    const fold = new HubOrderFold([60003760]);
    fold.add(60003760, order({ issuedMs: Number.NaN }));
    fold.add(60003760, order({ orderId: 2, price: Number.NaN }));
    fold.add(60003760, order({ orderId: Number.NaN }));
    expect(fold.orders(60003760).size).toBe(0);
  });
});

describe('parseHubActivityDay', () => {
  it('rejects a day whose type entries are not two eight-number sides', () => {
    const day = addPairToDay(null, 60003760, new Map(), T0, T1);
    expect(parseHubActivityDay(JSON.parse(JSON.stringify(day)))).toEqual(day);
    expect(parseHubActivityDay({ ...day, types: { 34: [[1, 2], []] } })).toBeNull();
    expect(
      parseHubActivityDay({ ...day, types: { 34: [Array(8).fill(0), Array(8).fill(null)] } })
    ).toBeNull();
  });
});

describe('encodeHubOrders / decodeHubOrders', () => {
  it('round-trips a station state', () => {
    const orders = book(order(), order({ orderId: 2, isBuy: true, price: 9.01, remain: 7 }));
    const raw = JSON.parse(JSON.stringify(encodeHubOrders(60003760, T1, orders)));
    const decoded = decodeHubOrders(raw);
    expect(decoded?.asOf).toBe(T1);
    expect(decoded?.stationId).toBe(60003760);
    expect(decoded?.orders).toEqual(orders);
  });

  it('rejects a malformed state', () => {
    expect(decodeHubOrders(null)).toBeNull();
    expect(decodeHubOrders({ asOf: T1, stationId: 1, ids: [1] })).toBeNull();
    expect(
      decodeHubOrders({
        ...encodeHubOrders(60003760, T1, book(order())),
        prices: [],
      })
    ).toBeNull();
    expect(
      decodeHubOrders({
        ...encodeHubOrders(60003760, T1, book(order())),
        issued: [null],
      })
    ).toBeNull();
  });

  it('stores issued times to the second', () => {
    const state = encodeHubOrders(60003760, T1, book(order({ issuedMs: ISSUED + HOUR_MS })));
    expect(state.issued[0]).toBe((ISSUED + HOUR_MS) / 1000);
  });
});
