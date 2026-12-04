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
      tax: 8_000_000,
    },
    {
      id: 'r-1130',
      corporationId: CORP,
      characterId: ME,
      date: '2026-11-30',
      minerId: 'm1',
      tax: 1,
    },
    { id: 'r-1202', corporationId: CORP, characterId: ME, date: '2026-12-02', tax: 8_000_938 },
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
      { href: hrefOf('r-1129'), date: '2026-11-29', taxOwed: 8_000_000 },
      { href: hrefOf('r-1202'), date: '2026-12-02', taxOwed: 8_000_938 },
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
});
