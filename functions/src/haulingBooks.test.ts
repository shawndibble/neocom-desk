import { describe, expect, it } from 'vitest';
import { BOOK_LEVELS, BOOK_PRICE_BAND, HaulingBookFold } from './haulingBooks.js';

const JITA = 60003760;
const AMARR = 60008494;

describe('HaulingBookFold', () => {
  it("folds a station's orders into price levels, sell cheapest first and buy dearest first", () => {
    const fold = new HaulingBookFold([JITA]);
    fold.add(JITA, 34, false, 6.1, 10);
    fold.add(JITA, 34, false, 6.0, 5);
    fold.add(JITA, 34, false, 6.0, 7);
    fold.add(JITA, 34, true, 5.5, 3);
    fold.add(JITA, 34, true, 5.6, 4);
    const books = fold.toObject(JITA, { lastSyncedAt: 1, asOf: 2 });
    expect(books.types[34]).toEqual([
      [
        [6.0, 12, 2],
        [6.1, 10, 1],
      ],
      [
        [5.6, 4, 1],
        [5.5, 3, 1],
      ],
    ]);
    expect(books).toMatchObject({ stationId: JITA, lastSyncedAt: 1, asOf: 2 });
  });

  it('ignores orders at other stations and empty orders', () => {
    const fold = new HaulingBookFold([JITA]);
    fold.add(AMARR, 34, false, 1, 10);
    fold.add(JITA, 35, false, 1, 0);
    expect(fold.typeCount(JITA)).toBe(0);
    expect(fold.toObject(JITA, { lastSyncedAt: 1, asOf: 2 }).types).toEqual({});
  });

  it('keeps only the best levels of each side', () => {
    const fold = new HaulingBookFold([JITA]);
    for (let i = 1; i <= BOOK_LEVELS + 5; i += 1) {
      fold.add(JITA, 34, false, 100 + i, 1);
      fold.add(JITA, 34, true, 1000 - i, 1);
    }
    const [sell, buy] = fold.toObject(JITA, { lastSyncedAt: 1, asOf: 2 }).types[34];
    expect(sell).toHaveLength(BOOK_LEVELS);
    expect(sell[0][0]).toBe(101);
    expect(buy).toHaveLength(BOOK_LEVELS);
    expect(buy[0][0]).toBe(999);
  });

  it('drops levels priced past the band from the best price on each side', () => {
    const fold = new HaulingBookFold([JITA]);
    fold.add(JITA, 34, false, 10, 1);
    fold.add(JITA, 34, false, 10 * BOOK_PRICE_BAND, 1);
    fold.add(JITA, 34, false, 10 * BOOK_PRICE_BAND + 0.01, 1);
    fold.add(JITA, 34, true, 9, 1);
    fold.add(JITA, 34, true, 9 / BOOK_PRICE_BAND, 1);
    fold.add(JITA, 34, true, 9 / BOOK_PRICE_BAND - 0.01, 1);
    const [sell, buy] = fold.toObject(JITA, { lastSyncedAt: 1, asOf: 2 }).types[34];
    expect(sell.map(([price]) => price)).toEqual([10, 10 * BOOK_PRICE_BAND]);
    expect(buy.map(([price]) => price)).toEqual([9, 9 / BOOK_PRICE_BAND]);
  });

  it('measures the band from the price holding real volume, so a 1-unit outlier at the top keeps the book', () => {
    const fold = new HaulingBookFold([JITA]);
    fold.add(JITA, 34, true, 1000, 1);
    fold.add(JITA, 34, true, 100, 500);
    fold.add(JITA, 34, true, 90, 500);
    fold.add(JITA, 34, false, 1, 1);
    fold.add(JITA, 34, false, 110, 500);
    fold.add(JITA, 34, false, 120, 500);
    const [sell, buy] = fold.toObject(JITA, { lastSyncedAt: 1, asOf: 2 }).types[34];
    expect(buy.map(([price]) => price)).toEqual([1000, 100, 90]);
    expect(sell.map(([price]) => price)).toEqual([1, 110, 120]);
  });

  it('leaves out a type with orders on neither side', () => {
    const fold = new HaulingBookFold([JITA]);
    fold.add(JITA, 34, true, 5, 0);
    expect(fold.typeCount(JITA)).toBe(0);
  });
});
