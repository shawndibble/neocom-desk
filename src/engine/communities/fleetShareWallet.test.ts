import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { WalletJournalEntry } from '@/esi/endpoints';
import type { FleetShare } from './fleetPayouts';
import {
  autoTickShareIds,
  linkWindow,
  receivedShareEntry,
  sentShareLinks,
  type LinkWindow,
} from './fleetShareWallet';

const CREATED = Date.parse('2026-11-20T12:00:00Z');
const WINDOW: LinkWindow = { from: CREATED, until: CREATED + 30 * DAY_MS };
const BOSS = 1;
const share = (over: Partial<FleetShare>): FleetShare => ({
  id: '0',
  pilotName: 'Aria Voss',
  characterId: 11,
  memberUid: null,
  weight: 1,
  isk: 300_000,
  paid: false,
  paidAt: 0,
  ...over,
});
const entry = (over: Partial<WalletJournalEntry>): WalletJournalEntry => ({
  id: 1,
  date: '2026-11-20T13:00:00Z',
  ref_type: 'player_donation',
  description: '',
  amount: -300_000,
  first_party_id: BOSS,
  second_party_id: 11,
  ...over,
});
const payoutAt = (id: string, createdAt: number, ownerUid = 'char:1') => ({
  id,
  ownerUid,
  createdAt,
  expiresAt: createdAt + 30 * DAY_MS,
});

describe('linkWindow', () => {
  it('runs to the same owner’s next payout, else to expiry', () => {
    const a = payoutAt('a', CREATED);
    const b = payoutAt('b', CREATED + DAY_MS);
    const other = payoutAt('x', CREATED + HOUR_MS, 'char:9');
    const all = [b, other, a];
    expect(linkWindow(a, all)).toEqual({ from: CREATED, until: CREATED + DAY_MS });
    expect(linkWindow(b, all)).toEqual({ from: CREATED + DAY_MS, until: b.expiresAt });
  });
});

describe('sentShareLinks', () => {
  it('links an outgoing donation of the exact ISK to the pilot', () => {
    const sent = sentShareLinks(WINDOW, BOSS, [share({})], [entry({ id: 7 })]);
    expect(sent.get('0')).toEqual({
      kind: 'journal',
      journalEntryId: 7,
      date: '2026-11-20T13:00:00Z',
    });
  });

  it('ignores another amount, pilot, ref type, direction, or a donation outside the window', () => {
    const sent = sentShareLinks(
      { from: CREATED, until: Date.parse('2026-11-21T00:00:00Z') },
      BOSS,
      [share({})],
      [
        entry({ id: 1, amount: -300_001 }),
        entry({ id: 2, second_party_id: 12 }),
        entry({ id: 3, ref_type: 'contract_price' }),
        entry({ id: 4, amount: 300_000 }),
        entry({ id: 5, date: '2026-11-20T11:00:00Z' }),
        entry({ id: 6, date: '2026-11-21T00:00:00Z' }),
      ]
    );
    expect(sent.size).toBe(0);
  });

  it('allows a few minutes of clock slack before the payout', () => {
    const sent = sentShareLinks(
      WINDOW,
      BOSS,
      [share({})],
      [entry({ date: '2026-11-20T11:55:00Z' })]
    );
    expect(sent.has('0')).toBe(true);
  });

  it('never links a typed-name share', () => {
    const sent = sentShareLinks(WINDOW, BOSS, [share({ characterId: null })], [entry({})]);
    expect(sent.size).toBe(0);
  });

  it('links each journal entry to one share, earliest first', () => {
    const sent = sentShareLinks(
      WINDOW,
      BOSS,
      [share({ id: 'a' }), share({ id: 'b' }), share({ id: 'c' })],
      [entry({ id: 9, date: '2026-11-21T00:00:00Z' }), entry({ id: 8 })]
    );
    expect(sent.get('a')).toMatchObject({ journalEntryId: 8 });
    expect(sent.get('b')).toMatchObject({ journalEntryId: 9 });
    expect(sent.has('c')).toBe(false);
  });

  it('a later payout to the same pilot for the same ISK claims its own donation', () => {
    const a = payoutAt('a', CREATED);
    const b = payoutAt('b', CREATED + DAY_MS);
    const journal = [entry({ id: 20, date: new Date(CREATED + DAY_MS + HOUR_MS).toISOString() })];
    expect(sentShareLinks(linkWindow(a, [a, b]), BOSS, [share({})], journal).size).toBe(0);
    expect(
      sentShareLinks(linkWindow(b, [a, b]), BOSS, [share({})], journal).get('0')
    ).toMatchObject({ journalEntryId: 20 });
  });

  it('marks the boss’s own share as kept, with no journal entry', () => {
    const sent = sentShareLinks(WINDOW, BOSS, [share({ id: 'me', characterId: BOSS })], []);
    expect(sent.get('me')).toEqual({ kind: 'kept' });
  });
});

describe('receivedShareEntry', () => {
  const incoming = (over: Partial<WalletJournalEntry>) =>
    entry({ amount: 300_000, first_party_id: BOSS, second_party_id: 11, ...over });

  it('links an incoming donation of the exact ISK from the boss', () => {
    expect(receivedShareEntry(WINDOW, BOSS, share({}), [incoming({ id: 4 })])).toEqual({
      journalEntryId: 4,
      date: '2026-11-20T13:00:00Z',
    });
  });

  it('ignores another sender, amount, direction, ref type or a donation outside the window', () => {
    expect(
      receivedShareEntry({ from: CREATED, until: CREATED + DAY_MS }, BOSS, share({}), [
        incoming({ first_party_id: 2 }),
        incoming({ amount: 299_999 }),
        incoming({ amount: -300_000 }),
        incoming({ ref_type: 'bounty_prizes' }),
        incoming({ date: '2026-11-19T00:00:00Z' }),
        incoming({ date: '2026-11-22T00:00:00Z' }),
      ])
    ).toBeNull();
  });

  it('a later payout’s donation does not read as the earlier payout received', () => {
    const a = payoutAt('a', CREATED);
    const b = payoutAt('b', CREATED + DAY_MS);
    const journal = [incoming({ id: 30, date: new Date(CREATED + 2 * DAY_MS).toISOString() })];
    expect(receivedShareEntry(linkWindow(a, [a, b]), BOSS, share({}), journal)).toBeNull();
    expect(receivedShareEntry(linkWindow(b, [a, b]), BOSS, share({}), journal)).toMatchObject({
      journalEntryId: 30,
    });
  });

  it('needs a known boss', () => {
    expect(receivedShareEntry(WINDOW, null, share({}), [incoming({})])).toBeNull();
  });
});

describe('autoTickShareIds', () => {
  it('ticks unpaid linked or kept shares not touched before', () => {
    const shares = [
      share({ id: 'a' }),
      share({ id: 'b', paid: true }),
      share({ id: 'c' }),
      share({ id: 'd' }),
      share({ id: 'e', characterId: BOSS }),
    ];
    const links = new Map([
      ['a', { kind: 'journal' as const, journalEntryId: 1, date: '' }],
      ['b', { kind: 'journal' as const, journalEntryId: 2, date: '' }],
      ['c', { kind: 'journal' as const, journalEntryId: 3, date: '' }],
      ['e', { kind: 'kept' as const }],
    ]);
    expect(autoTickShareIds('p1', shares, links, new Set(['p1:c']))).toEqual(['a', 'e']);
  });
});
