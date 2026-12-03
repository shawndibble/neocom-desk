import { describe, expect, it } from 'vitest';
import type { RegionOrder } from '@/esi/endpoints';
import {
  DEFAULT_VISIBLE_MARKET_ORDER_COLUMNS,
  SELL_ORDER_COLUMN_IDS,
  BUY_ORDER_COLUMN_IDS,
  ORDER_BOOK_LOCATION_CLASS,
  ORDER_BOOK_LOCATION_REM,
  orderBookFigureChars,
  orderBookWidthsRem,
} from './marketOrderColumns';

const SHORT = { priceChars: 4, quantityChars: 1, baitFlag: false, myOrder: false };

describe('orderBookWidthsRem', () => {
  it('sizes a book of short figures by its headers alone', () => {
    const widths = orderBookWidthsRem(DEFAULT_VISIBLE_MARKET_ORDER_COLUMNS, SHORT);
    expect(widths.cards).toBeCloseTo(43.375);
    expect(widths.roomy).toBeCloseTo(50.375);
  });

  it('widens Price and Quantity only as far as the longest figure on screen', () => {
    const short = orderBookWidthsRem(DEFAULT_VISIBLE_MARKET_ORDER_COLUMNS, SHORT);
    const long = orderBookWidthsRem(DEFAULT_VISIBLE_MARKET_ORDER_COLUMNS, {
      priceChars: 13,
      quantityChars: 10,
      baitFlag: false,
      myOrder: false,
    });
    expect(long.cards - short.cards).toBeCloseTo(4.405);
  });

  it("adds the bait flag's icon beside a price that already fills its column", () => {
    const figures = { priceChars: 13, quantityChars: 1 };
    const plain = orderBookWidthsRem(['price'], { ...figures, baitFlag: false, myOrder: false });
    const flagged = orderBookWidthsRem(['price'], { ...figures, baitFlag: true, myOrder: false });
    expect(flagged.cards - plain.cards).toBeCloseTo(1.25);
  });

  it('adds the own-order glyph, and again when a bait flag sits beside it', () => {
    const figures = { priceChars: 13, quantityChars: 1 };
    const plain = orderBookWidthsRem(['price'], { ...figures, baitFlag: false, myOrder: false });
    const mine = orderBookWidthsRem(['price'], { ...figures, baitFlag: false, myOrder: true });
    const both = orderBookWidthsRem(['price'], { ...figures, baitFlag: true, myOrder: true });
    expect(mine.cards - plain.cards).toBeCloseTo(1.25);
    expect(both.cards - plain.cards).toBeCloseTo(2.5);
  });

  it('lets a table with fewer columns hold on at a narrower width', () => {
    const all = orderBookWidthsRem(DEFAULT_VISIBLE_MARKET_ORDER_COLUMNS, SHORT);
    const fewer = orderBookWidthsRem(['price', 'quantity', 'location', 'expiry'], SHORT);
    expect(fewer.cards).toBeCloseTo(all.cards - 5.125 - 4 - 5.25);
  });

  it('has nothing to squeeze without a Location column', () => {
    const widths = orderBookWidthsRem(['price', 'quantity', 'expiry'], SHORT);
    expect(widths.roomy).toBe(widths.cards);
  });

  it('budgets Min. Volume once a pilot ticks it', () => {
    expect(orderBookWidthsRem(['price', 'minVolume'], SHORT).cards).toBeCloseTo(
      orderBookWidthsRem(['price'], SHORT).cards + 6.25
    );
  });

  it('keeps Re-priced out of the card breakpoints and drops it first', () => {
    const plain = orderBookWidthsRem(['price', 'location'], SHORT);
    const ticked = orderBookWidthsRem(['price', 'location', 'repriced'], SHORT);
    expect(ticked.roomy).toBe(plain.roomy);
    expect(ticked.cards).toBe(plain.cards);
    expect(ticked.roomyWithRepriced).toBeCloseTo(plain.roomy + 6);
    expect(plain.roomyWithRepriced).toBe(plain.roomy);
  });

  it('leaves Re-priced off by default, after Expiry on both tables', () => {
    expect(DEFAULT_VISIBLE_MARKET_ORDER_COLUMNS).not.toContain('repriced');
    for (const ids of [SELL_ORDER_COLUMN_IDS, BUY_ORDER_COLUMN_IDS]) {
      expect(ids.indexOf('repriced')).toBe(ids.indexOf('expiry') + 1);
    }
  });

  it('leaves Min. Volume off by default', () => {
    expect(DEFAULT_VISIBLE_MARKET_ORDER_COLUMNS).not.toContain('minVolume');
  });

  it("caps Location's cell at the widths the budget assumes", () => {
    for (const size of ['roomy', 'squeezed'] as const) {
      expect(ORDER_BOOK_LOCATION_CLASS[size]).toContain(
        `max-w-[${ORDER_BOOK_LOCATION_REM[size]}rem]`
      );
    }
  });
});

describe('orderBookFigureChars', () => {
  const order = (fields: Partial<RegionOrder>): RegionOrder =>
    ({ price: 5.5, volume_remain: 1, is_buy_order: false, ...fields }) as RegionOrder;

  it('measures the longest Price and Quantity as the table prints them', () => {
    expect(
      orderBookFigureChars(
        [
          order({ price: 8_880_000, volume_remain: 19 }),
          order({ price: 5.5, volume_remain: 12_345 }),
        ],
        null
      )
    ).toEqual({
      priceChars: '8,880,000'.length,
      quantityChars: '12,345'.length,
      baitFlag: false,
      myOrder: false,
    });
  });

  it('notes a bait-priced sell order, whose flag sits beside its price', () => {
    expect(orderBookFigureChars([order({ price: 100 })], 1).baitFlag).toBe(true);
    expect(orderBookFigureChars([order({ price: 100, is_buy_order: true })], 1).baitFlag).toBe(
      false
    );
  });

  it("notes the pilot's own order, whose glyph sits beside its price", () => {
    const rows = [order({ order_id: 7 }), order({ order_id: 8 })];
    expect(orderBookFigureChars(rows, null, new Set([8])).myOrder).toBe(true);
    expect(orderBookFigureChars(rows, null, new Set([9])).myOrder).toBe(false);
    expect(orderBookFigureChars(rows, null).myOrder).toBe(false);
  });

  it('has nothing to measure in an empty book', () => {
    expect(orderBookFigureChars([], null)).toEqual({
      priceChars: 0,
      quantityChars: 0,
      baitFlag: false,
      myOrder: false,
    });
  });
});

describe('fee columns', () => {
  it('are offered on both tables but off until ticked', () => {
    for (const id of ['fees', 'finalPrice'] as const) {
      expect(SELL_ORDER_COLUMN_IDS).toContain(id);
      expect(BUY_ORDER_COLUMN_IDS).toContain(id);
      expect(DEFAULT_VISIBLE_MARKET_ORDER_COLUMNS).not.toContain(id);
    }
  });
});
