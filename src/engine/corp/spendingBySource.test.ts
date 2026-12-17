import { describe, expect, it } from 'vitest';
import {
  combineSpending,
  spendingBySource,
  withPrevious,
  type SpendingInput,
} from './spendingBySource';

const NOW = Date.parse('2026-12-17T12:00:00Z');
const iso = (daysAgo: number, hour = 10) =>
  new Date(Date.UTC(2026, 11, 17 - daysAgo, hour)).toISOString();

const groups = (typeId: number) =>
  ({
    1: { groupId: 1136, categoryId: 4 },
    2: { groupId: 18, categoryId: 4 },
    3: { groupId: 25, categoryId: 6 },
  })[typeId];

const buy = (id: number, typeId: number, isk: number, daysAgo = 1) => ({
  transaction_id: id,
  date: iso(daysAgo),
  location_id: 1,
  type_id: typeId,
  unit_price: isk,
  quantity: 1,
  client_id: 9,
  is_buy: true,
  journal_ref_id: id,
});

const input = (over: Partial<SpendingInput>): SpendingInput => ({
  journal: [],
  transactions: [],
  typeGroups: groups,
  paidSrpClaims: [],
  nowMs: NOW,
  ...over,
});

describe('spendingBySource', () => {
  it('splits buys by item group, job fees, and matches SRP donations', () => {
    const rows = spendingBySource(
      input({
        transactions: [buy(1, 1, 1.93e9), buy(2, 2, 6.2e9), { ...buy(3, 2, 5e9), is_buy: false }],
        journal: [
          { id: 10, date: iso(2), ref_type: 'industry_job_tax', amount: -0.8e9 },
          {
            id: 11,
            date: iso(3, 9),
            ref_type: 'player_donation',
            amount: -25e6,
            second_party_id: 77,
          },
          {
            id: 12,
            date: iso(4),
            ref_type: 'player_donation',
            amount: -10e6,
            second_party_id: 78,
          },
          { id: 13, date: iso(1), ref_type: 'market_transaction', amount: -1.93e9 },
          { id: 14, date: iso(1), ref_type: 'market_escrow', amount: -1.93e9 },
        ],
        paidSrpClaims: [{ characterId: 77, amount: 25e6, paidAt: Date.parse(iso(3, 15)) }],
      })
    );
    const byKind = Object.fromEntries(rows.map((r) => [r.kind, r.amount]));
    expect(byKind).toEqual({
      materials: 6.2e9,
      fuel: 1.93e9,
      job_fees: 0.8e9,
      srp: 25e6,
      donations: 10e6,
    });
    expect(rows[0]!.kind).toBe('materials');
    const total = 6.2e9 + 1.93e9 + 0.8e9 + 35e6;
    expect(rows[0]!.share).toBeCloseTo(6.2e9 / total);
  });

  it('does not match one claim to two donations, and ignores other days or amounts', () => {
    const claim = { characterId: 77, amount: 25e6, paidAt: Date.parse(iso(3)) };
    const donation = (id: number, daysAgo: number, amount: number) => ({
      id,
      date: iso(daysAgo),
      ref_type: 'player_donation',
      amount,
      second_party_id: 77,
    });
    const rows = spendingBySource(
      input({
        journal: [donation(1, 3, -25e6), donation(2, 3, -25e6), donation(3, 5, -25e6)],
        paidSrpClaims: [claim],
      })
    );
    expect(Object.fromEntries(rows.map((r) => [r.kind, r.amount]))).toEqual({
      srp: 25e6,
      donations: 50e6,
    });
  });

  it('groups fees, contracts, rent and others; ignores income and old rows', () => {
    const rows = spendingBySource(
      input({
        journal: [
          { id: 1, date: iso(1), ref_type: 'brokers_fee', amount: -1 },
          { id: 2, date: iso(1), ref_type: 'transaction_tax', amount: -2 },
          { id: 3, date: iso(1), ref_type: 'contract_price', amount: -4 },
          { id: 4, date: iso(1), ref_type: 'office_rental_fee', amount: -8 },
          { id: 5, date: iso(1), ref_type: 'bounty_prizes', amount: 100 },
          { id: 6, date: iso(40), ref_type: 'brokers_fee', amount: -1000 },
          { id: 7, date: iso(1), ref_type: 'planetary_import_tax', amount: -16 },
        ],
        transactions: [buy(1, 3, 32), buy(2, 99, 64)],
      })
    );
    expect(Object.fromEntries(rows.map((r) => [r.kind, r.amount]))).toEqual({
      fees: 3,
      contracts: 4,
      rent: 8,
      'ref:planetary_import_tax': 16,
      ships: 32,
      other_market: 64,
    });
  });
});

describe('withPrevious', () => {
  it('adds the previous window amount, or null when not covered', () => {
    const now = [{ kind: 'fuel', amount: 10, share: 1 }];
    expect(withPrevious(now, [{ kind: 'fuel', amount: 5, share: 1 }])).toEqual([
      { kind: 'fuel', amount: 10, share: 1, previous: 5 },
    ]);
    expect(withPrevious(now, null)[0]!.previous).toBeNull();
    expect(withPrevious(now, [])[0]!.previous).toBe(0);
  });
});

describe('combineSpending', () => {
  const row = (kind: string, amount: number) => ({ kind, amount, share: 0 });

  it('sums sources across divisions and recomputes shares and previous', () => {
    const rows = combineSpending([
      { current: [row('fuel', 300), row('srp', 100)], previous: [row('fuel', 200)] },
      { current: [row('fuel', 100)], previous: [row('fuel', 50), row('rent', 50)] },
    ]);
    expect(rows).toEqual([
      { kind: 'fuel', amount: 400, share: 0.8, previous: 250 },
      { kind: 'srp', amount: 100, share: 0.2, previous: 0 },
    ]);
  });

  it('drops the change when any division archive misses the previous window', () => {
    const rows = combineSpending([
      { current: [row('fuel', 100)], previous: [row('fuel', 50)] },
      { current: [], previous: null },
    ]);
    expect(rows).toEqual([{ kind: 'fuel', amount: 100, share: 1, previous: null }]);
  });

  it('is empty with no divisions', () => {
    expect(combineSpending([])).toEqual([]);
  });
});
