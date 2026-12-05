import { describe, expect, it } from 'vitest';
import type { PayeeRecord } from '@/db';
import type { DatedUnitPrices } from '@/features/miningTax/pricing';
import { allMembers } from '../groupRows';
import { bookDonationLinks, donationLinkBooks } from './bookDonationLinks';
import { buildCorpBookView } from './corpBookView';
import { buildDisplayRows } from './corpRows';
import type { LoadedCorpBook } from './corpBookStore';

const ME = 90000001;
const ZEO = 45490;
const CORP = 98000001;

const prices: DatedUnitPrices = {
  byHubAndDate: new Map([['jita', new Map([['2026-10-17', new Map([[ZEO, 148]])]])]]),
  unpricedByHub: new Map(),
  sellFallbackByHubAndDate: new Map(),
  unpriced: new Set(),
  sourcesByHubAndDate: new Map([
    ['jita', new Map([['2026-10-17', new Map([[ZEO, 'saved' as const]])]])],
  ]),
};

const loaded = (over: Partial<LoadedCorpBook> = {}): LoadedCorpBook => ({
  corporationId: CORP,
  startDate: '2026-10-01',
  graceHours: 6,
  hubId: 'jita',
  oreForm: 'compressed',
  divisions: [1],
  rates: [{ scope: 'corp', pct: 15, effectiveFrom: '2026-10-01' }],
  lastSyncedAt: '2026-10-18T12:00:00.000Z',
  observed: [
    {
      characterId: ME,
      recordedCorporationId: CORP,
      structureId: 1000,
      date: '2026-10-17',
      solarSystemId: 30003838,
      oreLines: [{ typeId: ZEO, quantity: 1000 }],
    },
  ],
  payments: [],
  held: [],
  claimable: [],
  dismissals: [],
  notices: [],
  miners: [],
  characterIds: [ME],
  memberCharacterIds: [ME],
  ...over,
});

const input = (over = {}) => ({
  rows: [
    {
      characterId: ME,
      characterName: 'Kestrel Vane',
      entry: {
        characterId: ME,
        date: '2026-10-17',
        solarSystemId: 30003838,
        oreLines: [{ typeId: ZEO, quantity: 1000 }],
      },
      assignments: [],
      unassignedOreLines: [{ typeId: ZEO, quantity: 1000 }],
    },
  ],
  loaded: [loaded()],
  pricesByCorp: new Map([[CORP, prices]]),
  corpNames: new Map([[CORP, 'Brass Meridian Logistics']]),
  payees: [],
  made: [],
  characterNames: new Map([[ME, 'Kestrel Vane']]),
  now: '2026-10-18T14:00:00Z',
  ...over,
});

const payeeName = (corp: string) => `${corp}`;

describe('buildCorpBookView', () => {
  it('is null until a book has its prices (the tab stays as it was)', () => {
    expect(buildCorpBookView(input({ pricesByCorp: new Map() }), payeeName)).toBeNull();
    expect(buildCorpBookView(input({ loaded: [] }), payeeName)).toBeNull();
  });

  it('bills the closed day at the book price and rate, owed to the virtual Payee', () => {
    const view = buildCorpBookView(input(), payeeName)!;
    expect(view.overlay.rows).toHaveLength(1);
    expect(view.overlay.rows[0]).toMatchObject({ state: 'billed', taxPct: 15 });
    expect(view.overlay.rows[0].taxOwed).toBeCloseTo(1000 * 148 * 0.15, 4);
    expect(view.payees).toHaveLength(1);
    expect(view.payees[0]).toMatchObject({
      name: 'Brass Meridian Logistics',
      hubId: 'jita',
    });
    expect(view.books[0]).toMatchObject({ corpName: 'Brass Meridian Logistics', left: false });
  });

  it('connects a stored Payee verified as the corporation, or named exactly as it with no link, and no other', () => {
    const payee = (id: string, over: Partial<PayeeRecord>): PayeeRecord => ({
      id,
      characterId: ME,
      name: 'Brass Meridian Logistics',
      defaultTaxPct: 10,
      updatedAt: 1,
      ...over,
    });
    const cases = [
      payee('verified', { entityId: CORP, entityKind: 'corporation' }),
      payee('label', {}),
      payee('character', { entityId: CORP, entityKind: 'character' }),
      payee('other', { entityId: CORP + 1, entityKind: 'corporation' }),
    ];
    const seen: string[][] = [];
    for (const c of cases) {
      const row = input().rows[0];
      const view = buildCorpBookView(
        input({
          payees: [c],
          rows: [
            {
              ...row,
              unassignedOreLines: [],
              assignments: [
                {
                  id: 'a',
                  characterId: ME,
                  date: row.entry.date,
                  solarSystemId: row.entry.solarSystemId,
                  payeeId: c.id,
                  oreLines: row.entry.oreLines,
                  taxPct: 10,
                  estimatedValue: 0,
                  taxOwed: 0,
                  status: 'outstanding',
                  updatedAt: 1,
                },
              ],
            },
          ],
        }),
        payeeName
      )!;
      seen.push([...view.overlay.absorbed.values()].flatMap((s) => [...s]));
    }
    expect(seen).toEqual([['a'], ['a'], [], []]);
  });

  it('marks a book none of the tracked Characters is in any more as left', () => {
    const view = buildCorpBookView(
      input({ loaded: [loaded({ memberCharacterIds: [] })] }),
      payeeName
    )!;
    expect(view.books[0].left).toBe(true);
  });

  it('counts a donation in the wallet the book does not hold yet as paid', () => {
    const view = buildCorpBookView(
      input({
        made: [
          {
            key: 'journal:1',
            kind: 'journal',
            refId: 1,
            characterId: ME,
            date: '2026-10-18T13:10:00Z',
            amount: 148_000 * 0.15,
            method: 'donation',
            counterpartyId: CORP,
            label: '',
          },
        ],
      }),
      payeeName
    )!;
    expect(view.overlay.rows[0].state).toBe('paid');
  });

  it('never counts a donation a link holds: it pays the personal Payee it is linked to (M6)', () => {
    const donation = {
      key: 'journal:1',
      kind: 'journal' as const,
      refId: 1,
      characterId: ME,
      date: '2026-10-18T13:10:00Z',
      amount: 148_000 * 0.15,
      method: 'donation' as const,
      counterpartyId: CORP,
      label: '',
    };
    const view = buildCorpBookView(
      input({ made: [donation], linked: new Set(['journal:1']) }),
      payeeName
    )!;
    expect(view.overlay.rows[0].state).toBe('billed');
  });

  it("lists the member's own Unmatched donations to claim", () => {
    const view = buildCorpBookView(
      input({
        loaded: [
          loaded({
            claimable: [{ id: 'j1_9', characterId: ME, amount: 5, at: '2026-10-18T00:00:00Z' }],
          }),
        ],
      }),
      payeeName
    )!;
    expect(view.claims).toEqual([
      {
        corporationId: CORP,
        corpName: 'Brass Meridian Logistics',
        characterName: 'Kestrel Vane',
        payment: { id: 'j1_9', characterId: ME, amount: 5, at: '2026-10-18T00:00:00Z' },
      },
    ]);
  });
});

describe('buildCorpBookView: what the miner reads beyond their lines (#4622)', () => {
  const OWNER = 98000077;
  const owned = loaded().observed.map((o) => ({ ...o, sourceCorporationId: OWNER }));

  it("holds back a day the moon owner's ledger was not read well after", () => {
    const view = buildCorpBookView(
      input({
        loaded: [
          loaded({
            observed: owned,
            feeders: [
              {
                corporationId: OWNER,
                coveragePeriods: [{ from: '2026-10-01' }],
                lastReadWellAt: '2026-10-17T20:00:00.000Z',
              },
            ],
          }),
        ],
      }),
      payeeName
    );
    expect(view?.overlay.rows).toEqual([]);
  });

  it("bills nothing outside the moon owner's coverage", () => {
    const view = buildCorpBookView(
      input({
        loaded: [
          loaded({
            observed: owned,
            feeders: [{ corporationId: OWNER, coveragePeriods: [{ from: '2026-10-18' }] }],
          }),
        ],
      }),
      payeeName
    );
    expect(view?.overlay.rows).toEqual([]);
  });

  it('labels the line with the refinery name', () => {
    const view = buildCorpBookView(
      input({ loaded: [loaded({ structureNames: { 1000: 'Ikao - Moon Drill' } })] }),
      payeeName
    );
    expect(view?.overlay.rows[0].refineryLabel).toBe('Ikao - Moon Drill');
  });

  it("shows the corporation's correction of the day", () => {
    const view = buildCorpBookView(
      input({
        loaded: [
          loaded({
            adjustments: [
              {
                id: 'a1',
                minerId: `solo:${ME}`,
                date: '2026-10-17',
                amount: 100,
                reason: 'Missed ore',
                by: 1,
                at: '2026-10-18T13:00:00Z',
              },
            ],
          }),
        ],
      }),
      payeeName
    );
    expect(view?.overlay.rows[0].correction?.reasons).toEqual(['Missed ore']);
  });

  it("links the payer's journal donation to a book day the tax page opens", () => {
    const book = loaded({
      miners: [{ id: 'm1', characterIds: [ME], mainCharacterId: ME }],
      payments: [
        {
          id: 'j1_555',
          minerId: 'm1',
          characterId: ME,
          amount: 22_200,
          at: '2026-10-18T10:00:00Z',
          source: 'donation',
        },
      ],
    });
    const view = buildCorpBookView(input({ loaded: [book] }), payeeName)!;
    const links = bookDonationLinks(
      donationLinkBooks(view),
      [
        {
          id: 777,
          characterId: ME,
          ref_type: 'player_donation',
          amount: -22_200,
          date: '2026-10-18T09:58:00Z',
          second_party_id: CORP,
        },
      ],
      (id) => id
    ).get(777);
    expect(links).toHaveLength(1);
    const rows = buildDisplayRows(input().rows, view.overlay, () => 'Kestrel Vane');
    expect(rows.some((dr) => allMembers(dr).some((m) => m.assignment.id === links![0].href))).toBe(
      true
    );
  });
  it('splits a donation across the book days it paid, oldest first, one link per day', () => {
    const ALT = 90000002;
    const mined = (characterId: number, date: string) => ({
      characterId,
      recordedCorporationId: CORP,
      structureId: 1000,
      date,
      solarSystemId: 30003838,
      oreLines: [{ typeId: ZEO, quantity: 1000 }],
    });
    const donated = (id: number, amount: number, at: string) => ({
      id: `j1_${id}`,
      minerId: 'm1',
      characterId: ME,
      amount,
      at,
      source: 'donation' as const,
    });
    const dated = new Map([
      ['2026-10-16', new Map([[ZEO, 148]])],
      ['2026-10-17', new Map([[ZEO, 148]])],
    ]);
    const twoDays: DatedUnitPrices = {
      ...prices,
      byHubAndDate: new Map([['jita', dated]]),
      sourcesByHubAndDate: new Map([
        [
          'jita',
          new Map([...dated.keys()].map((d) => [d, new Map([[ZEO, 'saved' as const]])] as const)),
        ],
      ]),
    };
    const book = loaded({
      characterIds: [ME, ALT],
      memberCharacterIds: [ME, ALT],
      observed: [
        mined(ME, '2026-10-16'),
        mined(ALT, '2026-10-16'),
        mined(ME, '2026-10-17'),
        mined(ALT, '2026-10-17'),
      ],
      miners: [{ id: 'm1', characterIds: [ME, ALT], mainCharacterId: ME }],
      payments: [
        donated(1, 30_000, '2026-10-18T10:00:00Z'),
        donated(2, 60_000, '2026-10-18T11:00:00Z'),
      ],
    });
    const view = buildCorpBookView(
      input({ loaded: [book], pricesByCorp: new Map([[CORP, twoDays]]) }),
      payeeName
    )!;
    const journal = (id: number, amount: number, date: string) => ({
      id,
      characterId: ME,
      ref_type: 'player_donation',
      amount: -amount,
      date,
      second_party_id: CORP,
    });
    const links = bookDonationLinks(
      donationLinkBooks(view),
      [journal(1, 30_000, '2026-10-18T09:58:00Z'), journal(2, 60_000, '2026-10-18T10:58:00Z')],
      (id) => id
    );
    const shares = (id: number) =>
      links.get(id)?.map((l) => ({ date: l.date, amount: l.amount, dayTotal: l.dayTotal }));
    expect(shares(1)).toEqual([{ date: '2026-10-16', amount: 30_000, dayTotal: 44_400 }]);
    expect(shares(2)).toEqual([
      { date: '2026-10-16', amount: 14_400, dayTotal: 44_400 },
      { date: '2026-10-17', amount: 44_400, dayTotal: undefined },
    ]);
  });
});
