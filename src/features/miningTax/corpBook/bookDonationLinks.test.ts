import { describe, expect, it } from 'vitest';
import {
  bookDonationLinks,
  type DonationLinkBook,
  type PayerJournalEntry,
} from './bookDonationLinks';

const ME = 90000001;
const CORP = 98000001;
const AT = '2026-12-04T11:54:00Z';

const book = (over: Partial<DonationLinkBook> = {}): DonationLinkBook => ({
  corporationId: CORP,
  miners: [{ id: 'm1', characterIds: [ME], mainCharacterId: ME }],
  accounts: [
    {
      minerId: 'm1',
      payments: [{ id: 'j1_555', characterId: ME, amount: 16_000_938, at: '2026-12-04T11:56:00Z' }],
      account: {
        applications: {
          payments: [
            {
              paymentId: 'j1_555',
              days: [
                { date: '2026-11-29', amount: 8_000_000 },
                { date: '2026-12-02', amount: 8_000_938 },
              ],
            },
          ],
        },
        byDay: new Map([
          ['2026-11-29', { tax: 8_000_000 }],
          ['2026-12-02', { tax: 8_000_938 }],
        ]),
      },
    },
  ],
  rows: [
    {
      id: 'r-1129',
      corporationId: CORP,
      characterId: ME,
      date: '2026-11-29',
      minerId: 'm1',
    },
    {
      id: 'r-1130',
      corporationId: CORP,
      characterId: ME,
      date: '2026-11-30',
      minerId: 'm1',
    },
    { id: 'r-1202', corporationId: CORP, characterId: ME, date: '2026-12-02' },
  ],
  ...over,
});

const donation = (over: Partial<PayerJournalEntry> = {}): PayerJournalEntry => ({
  id: 777,
  characterId: ME,
  ref_type: 'player_donation',
  amount: -16_000_938,
  date: AT,
  second_party_id: CORP,
  ...over,
});

const hrefOf = (id: string) => `/mining/tax?tax.entry=${id}`;

describe('bookDonationLinks', () => {
  it('links a donation to the book days its credited payment paid', () => {
    const links = bookDonationLinks([book()], [donation()], hrefOf);
    expect(links.get(777)).toEqual([
      { href: hrefOf('r-1129'), date: '2026-11-29', amount: 8_000_000 },
      { href: hrefOf('r-1202'), date: '2026-12-02', amount: 8_000_938 },
    ]);
  });

  it('skips a donation to another corporation', () => {
    expect(bookDonationLinks([book()], [donation({ second_party_id: 1 })], hrefOf).size).toBe(0);
  });

  it('skips incoming money and other ref types', () => {
    expect(
      bookDonationLinks(
        [book()],
        [donation({ amount: 16_000_938 }), donation({ id: 2, ref_type: 'bounty_prizes' })],
        hrefOf
      ).size
    ).toBe(0);
  });

  it('skips a donation the book has not credited yet', () => {
    expect(
      bookDonationLinks([book()], [donation({ date: '2026-12-04T13:00:00Z' })], hrefOf).size
    ).toBe(0);
  });

  it('skips a payment sent by another character', () => {
    expect(bookDonationLinks([book()], [donation({ characterId: 5 })], hrefOf).size).toBe(0);
  });

  it('gives each of two equal donations its own credited payment', () => {
    const twice = book({
      accounts: [
        {
          minerId: 'm1',
          payments: [
            { id: 'j1_555', characterId: ME, amount: 16_000_938, at: '2026-12-04T11:56:00Z' },
            { id: 'j1_556', characterId: ME, amount: 16_000_938, at: '2026-12-04T11:58:00Z' },
          ],
          account: {
            applications: {
              payments: [
                { paymentId: 'j1_555', days: [{ date: '2026-11-29', amount: 1 }] },
                { paymentId: 'j1_556', days: [{ date: '2026-11-30', amount: 1 }] },
              ],
            },
            byDay: new Map(),
          },
        },
      ],
    });
    const links = bookDonationLinks(
      [twice],
      [donation({ id: 2, date: '2026-12-04T11:57:00Z' }), donation()],
      hrefOf
    );
    expect(links.get(777)?.map((l) => l.date)).toEqual(['2026-11-29']);
    expect(links.get(2)?.map((l) => l.date)).toEqual(['2026-11-30']);
  });

  describe('a Miner with two characters paying across partly paid days', () => {
    const MAIN = 90000004;
    const ALT = 90000005;
    const CREDIT_LEFT = 121_706;
    const pay = (id: string, characterId: number, amount: number, at: string) => ({
      id,
      characterId,
      amount,
      at,
    });
    const row = (id: string, characterId: number, date: string) => ({
      id,
      corporationId: CORP,
      characterId,
      date,
    });
    const twoChars = book({
      miners: [{ id: 'm1', characterIds: [MAIN, ALT], mainCharacterId: MAIN }],
      accounts: [
        {
          minerId: 'm1',
          payments: [
            pay('p1', MAIN, 17_218_506, '2026-11-10T10:00:00Z'),
            pay('p2', ALT, 6_491_193, '2026-11-11T10:00:00Z'),
            pay('p3', MAIN, 16_062_707, '2026-11-15T10:00:00Z'),
          ],
          account: {
            applications: {
              payments: [
                { paymentId: 'p1', days: [{ date: '2026-11-06', amount: 17_218_506 }] },
                {
                  paymentId: 'p2',
                  days: [
                    { date: '2026-11-06', amount: 2_205_546 },
                    { date: '2026-11-07', amount: 3_720_727 },
                    { date: '2026-11-11', amount: 564_920 },
                  ],
                },
                {
                  paymentId: 'p3',
                  days: [
                    { date: '2026-11-11', amount: 15_000_000 },
                    { date: '2026-11-11', amount: 941_001 },
                  ],
                },
              ],
            },
            byDay: new Map([
              ['2026-11-06', { tax: 11_125_433 + 8_298_619 }],
              ['2026-11-07', { tax: 2_034_239 + 1_686_488 }],
              ['2026-11-11', { tax: 8_645_181 + 7_860_740 }],
            ]),
          },
        },
      ],
      rows: [
        row('main-1106', MAIN, '2026-11-06'),
        row('alt-1106', ALT, '2026-11-06'),
        row('main-1107', MAIN, '2026-11-07'),
        row('alt-1107', ALT, '2026-11-07'),
        row('alt-1111', ALT, '2026-11-11'),
        row('main-1111', MAIN, '2026-11-11'),
      ],
    });
    const sent = (id: number, characterId: number, amount: number, date: string) =>
      donation({ id, characterId, amount: -amount, date });
    const linksOf = (b: DonationLinkBook = twoChars) =>
      bookDonationLinks(
        [b],
        [
          sent(1, MAIN, 17_218_506, '2026-11-10T09:58:00Z'),
          sent(2, ALT, 6_491_193, '2026-11-11T09:58:00Z'),
          sent(3, MAIN, 16_062_707, '2026-11-15T09:58:00Z'),
        ],
        hrefOf
      );

    it('gives each day one link with what this payment applied, and the day total when partial', () => {
      expect(linksOf().get(2)).toEqual([
        {
          href: hrefOf('alt-1106'),
          date: '2026-11-06',
          amount: 2_205_546,
          dayTotal: 19_424_052,
        },
        { href: hrefOf('alt-1107'), date: '2026-11-07', amount: 3_720_727 },
        {
          href: hrefOf('alt-1111'),
          date: '2026-11-11',
          amount: 564_920,
          dayTotal: 16_505_921,
        },
      ]);
    });

    it("links the payer character's row", () => {
      const links = linksOf();
      expect(links.get(1)?.map((l) => l.href)).toEqual([hrefOf('main-1106')]);
      expect(links.get(3)?.map((l) => l.href)).toEqual([hrefOf('main-1111')]);
    });

    it('links the first row of the day by id when the payer mined nothing that day', () => {
      const altOnly = { ...twoChars, rows: twoChars.rows.filter((r) => r.characterId === ALT) };
      expect(
        linksOf(altOnly)
          .get(3)
          ?.map((l) => l.href)
      ).toEqual([hrefOf('alt-1111')]);
    });

    it("sums each payment's links to the payment less its credit", () => {
      const links = linksOf();
      const total = (id: number) => (links.get(id) ?? []).reduce((sum, l) => sum + l.amount, 0);
      expect(total(1)).toBe(17_218_506);
      expect(total(2)).toBe(6_491_193);
      expect(total(3)).toBe(16_062_707 - CREDIT_LEFT);
      expect(links.get(3)).toHaveLength(1);
    });
  });
});
