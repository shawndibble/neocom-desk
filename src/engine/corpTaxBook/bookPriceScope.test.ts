import { describe, expect, it } from 'vitest';
import { bookPriceScope, type PricedBook } from './bookPriceScope';

const ME = 1;
const SYSTEM = 30001;
const ZEO = 45490;
const SYL = 45491;
const NOW = '2026-12-05T12:00:00.000Z';

const book = (over: Partial<PricedBook> = {}): PricedBook => ({
  characterIds: [ME],
  startDate: '2026-12-01',
  graceHours: 0.5,
  lastSyncedAt: '2026-12-05T11:00:00.000Z',
  observed: [
    {
      characterId: 2,
      recordedCorporationId: 3,
      structureId: 10,
      date: '2026-12-03',
      solarSystemId: SYSTEM,
      oreLines: [{ typeId: SYL, quantity: 1 }],
    },
  ],
  ...over,
});

const mined = (date: string, over = {}) => ({
  characterId: ME,
  date,
  solarSystemId: SYSTEM,
  oreLines: [{ typeId: ZEO, quantity: 100 }],
  ...over,
});

describe('bookPriceScope', () => {
  it("prices the book's own recorded days and ore", () => {
    expect(bookPriceScope(book(), [], NOW)).toEqual({ typeIds: [SYL], dates: ['2026-12-03'] });
  });

  it("adds the pilot's open-day ore in a system the book has not recorded yet", () => {
    expect(bookPriceScope(book(), [mined('2026-12-05', { solarSystemId: 30002 })], NOW)).toEqual({
      typeIds: [ZEO, SYL],
      dates: ['2026-12-03', '2026-12-05'],
    });
  });

  it("adds the pilot's own ore and day while the book has that day open", () => {
    expect(bookPriceScope(book(), [mined('2026-12-05')], NOW)).toEqual({
      typeIds: [ZEO, SYL],
      dates: ['2026-12-03', '2026-12-05'],
    });
  });

  it('leaves out mining on a day the book has closed, before it started or by someone it does not cover', () => {
    const entries = [
      mined('2026-12-03'),
      mined('2026-11-30', { oreLines: [{ typeId: 7, quantity: 1 }] }),
      mined('2026-12-05', { characterId: 99 }),
    ];
    expect(bookPriceScope(book(), entries, NOW)).toEqual({ typeIds: [SYL], dates: ['2026-12-03'] });
  });
});

describe('bookPriceScope for a book that has never synced', () => {
  it('counts every day since the start as open, as its rows do', () => {
    const unsynced = book();
    delete unsynced.lastSyncedAt;
    expect(bookPriceScope(unsynced, [mined('2026-12-02')], NOW).dates).toEqual([
      '2026-12-02',
      '2026-12-03',
    ]);
  });
});
