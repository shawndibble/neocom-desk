import { describe, expect, it } from 'vitest';
import type { WalletJournalEntry } from '@/esi/endpoints';
import type { FleetShare } from './fleetPayouts';
import { autoTickShareIds, receivedShareEntry, sentShareEntries } from './fleetShareWallet';

const CREATED = Date.parse('2026-11-20T12:00:00Z');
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
  first_party_id: 1,
  second_party_id: 11,
  ...over,
});

describe('sentShareEntries', () => {
  it('links an outgoing donation of the exact ISK to the pilot', () => {
    const sent = sentShareEntries(CREATED, [share({})], [entry({ id: 7 })]);
    expect(sent.get('0')).toEqual({ journalEntryId: 7, date: '2026-11-20T13:00:00Z' });
  });

  it('ignores another amount, pilot, ref type, direction, or a donation before the payout', () => {
    const sent = sentShareEntries(
      CREATED,
      [share({})],
      [
        entry({ id: 1, amount: -300_001 }),
        entry({ id: 2, second_party_id: 12 }),
        entry({ id: 3, ref_type: 'contract_price' }),
        entry({ id: 4, amount: 300_000 }),
        entry({ id: 5, date: '2026-11-20T11:00:00Z' }),
      ]
    );
    expect(sent.size).toBe(0);
  });

  it('allows a few minutes of clock slack before the payout', () => {
    const sent = sentShareEntries(CREATED, [share({})], [entry({ date: '2026-11-20T11:55:00Z' })]);
    expect(sent.has('0')).toBe(true);
  });

  it('never links a typed-name share', () => {
    const sent = sentShareEntries(CREATED, [share({ characterId: null })], [entry({})]);
    expect(sent.size).toBe(0);
  });

  it('links each journal entry to one share, earliest first', () => {
    const sent = sentShareEntries(
      CREATED,
      [share({ id: 'a' }), share({ id: 'b' }), share({ id: 'c' })],
      [entry({ id: 9, date: '2026-11-21T00:00:00Z' }), entry({ id: 8 })]
    );
    expect(sent.get('a')?.journalEntryId).toBe(8);
    expect(sent.get('b')?.journalEntryId).toBe(9);
    expect(sent.has('c')).toBe(false);
  });
});

describe('receivedShareEntry', () => {
  const incoming = (over: Partial<WalletJournalEntry>) =>
    entry({ amount: 300_000, first_party_id: 1, second_party_id: 11, ...over });

  it('links an incoming donation of the exact ISK from the boss', () => {
    expect(receivedShareEntry(CREATED, 1, share({}), [incoming({ id: 4 })])).toEqual({
      journalEntryId: 4,
      date: '2026-11-20T13:00:00Z',
    });
  });

  it('ignores another sender, amount, direction, ref type or an earlier donation', () => {
    expect(
      receivedShareEntry(CREATED, 1, share({}), [
        incoming({ first_party_id: 2 }),
        incoming({ amount: 299_999 }),
        incoming({ amount: -300_000 }),
        incoming({ ref_type: 'bounty_prizes' }),
        incoming({ date: '2026-11-19T00:00:00Z' }),
      ])
    ).toBeNull();
  });

  it('needs a known boss', () => {
    expect(receivedShareEntry(CREATED, null, share({}), [incoming({})])).toBeNull();
  });
});

describe('autoTickShareIds', () => {
  it('ticks unpaid linked shares not auto-ticked before', () => {
    const shares = [
      share({ id: 'a' }),
      share({ id: 'b', paid: true }),
      share({ id: 'c' }),
      share({ id: 'd' }),
    ];
    const sent = new Map([
      ['a', { journalEntryId: 1, date: '' }],
      ['b', { journalEntryId: 2, date: '' }],
      ['c', { journalEntryId: 3, date: '' }],
    ]);
    expect(autoTickShareIds('p1', shares, sent, new Set(['p1:c']))).toEqual(['a']);
  });
});
