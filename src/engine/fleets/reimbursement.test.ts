import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/lib/age';
import {
  claimFlags,
  decideLossClaim,
  suggestLossAmount,
  type LossClaim,
  type ReimbursementTerms,
} from './reimbursement';
import { opFixture } from './testOps';

const terms = (patch: Partial<ReimbursementTerms> = {}): ReimbursementTerms => ({
  name: 'Standard',
  percentage: 50,
  maxIsk: null,
  windowDays: 7,
  overrides: [],
  ...patch,
});

const loss = { shipTypeId: 587, classId: 25, valueIsk: 100_000_000 };

const override = (
  scope: 'hull' | 'class',
  id: number,
  kind: 'percent' | 'fixed' | 'not-covered',
  value = 0
) => ({ scope, id, name: `${scope} ${id}`, kind, value });

describe('suggestLossAmount', () => {
  it('pays the set percentage of the loss', () => {
    expect(suggestLossAmount(terms(), loss)).toEqual({
      kind: 'amount',
      isk: 50_000_000,
      capped: false,
    });
  });

  it('caps at the max per claim', () => {
    expect(suggestLossAmount(terms({ maxIsk: 20_000_000 }), loss)).toEqual({
      kind: 'amount',
      isk: 20_000_000,
      capped: true,
    });
  });

  it('lets a hull override beat its hull class', () => {
    const overrides = [override('class', 25, 'not-covered'), override('hull', 587, 'percent', 100)];
    expect(suggestLossAmount(terms({ overrides }), loss)).toEqual({
      kind: 'amount',
      isk: 100_000_000,
      capped: false,
    });
  });

  it('pays a fixed override even with no loss value', () => {
    const overrides = [override('class', 25, 'fixed', 5_000_000)];
    expect(suggestLossAmount(terms({ overrides }), { ...loss, valueIsk: null })).toEqual({
      kind: 'amount',
      isk: 5_000_000,
      capped: false,
    });
  });

  it('refuses a hull that is not covered and admits having no value', () => {
    const overrides = [override('hull', 587, 'not-covered')];
    expect(suggestLossAmount(terms({ overrides }), loss)).toEqual({ kind: 'not-covered' });
    expect(suggestLossAmount(terms(), { ...loss, valueIsk: null })).toEqual({ kind: 'no-value' });
  });
});

const T0 = Date.parse('2026-12-10T18:00:00Z');

const claim = (patch: Partial<LossClaim> = {}): LossClaim => ({
  characterId: 2,
  name: 'Pilot',
  killmailId: 10,
  killmailHash: 'a'.repeat(40),
  killedAt: T0 + 20 * MINUTE_MS,
  shipTypeId: 587,
  classId: 25,
  valueIsk: 100_000_000,
  filedAt: T0 + DAY_MS,
  state: 'pending',
  amountIsk: null,
  reason: null,
  decidedAt: null,
  paidAt: null,
  ...patch,
});

const tracked = () =>
  opFixture({
    startedAt: T0,
    endedAt: T0 + HOUR_MS,
    reimbursement: terms(),
    attendance: {
      lastReadAt: T0 + HOUR_MS,
      gaps: [],
      pilots: [
        {
          characterId: 2,
          spans: [{ from: T0, to: T0 + HOUR_MS, shipTypeId: 587, systemId: 30000142 }],
        },
      ],
    },
  });

describe('claimFlags', () => {
  it('raises nothing for a loss that fits the op', () => {
    expect(claimFlags(tracked(), claim(), T0 + DAY_MS)).toEqual([]);
  });

  it('flags a pilot nobody saw on the op', () => {
    expect(claimFlags(tracked(), claim({ characterId: 9 }), T0 + DAY_MS)).toEqual(['not-seen']);
  });

  it('flags a hull the pilot was not seen flying', () => {
    expect(claimFlags(tracked(), claim({ shipTypeId: 24698 }), T0 + DAY_MS)).toEqual([
      'other-hull',
    ]);
  });

  it('flags a claim filed past the window', () => {
    expect(claimFlags(tracked(), claim({ filedAt: T0 + 9 * DAY_MS }), T0 + 9 * DAY_MS)).toEqual([
      'outside-window',
    ]);
  });

  it('flags a loss from before or after the op', () => {
    expect(claimFlags(tracked(), claim({ killedAt: T0 - HOUR_MS }), T0 + DAY_MS)).toEqual([
      'outside-op',
    ]);
    expect(claimFlags(tracked(), claim({ killedAt: T0 + 3 * HOUR_MS }), T0 + DAY_MS)).toEqual([
      'outside-op',
    ]);
  });
});

describe('decideLossClaim', () => {
  const now = T0 + 2 * DAY_MS;

  it('approves with an amount and pays only what was approved', () => {
    const approved = decideLossClaim(claim(), { kind: 'approve', amountIsk: 4_000_000 }, now)!;
    expect(approved).toMatchObject({ state: 'approved', amountIsk: 4_000_000, decidedAt: now });
    const paid = decideLossClaim(approved, { kind: 'paid', paid: true }, now + 1)!;
    expect(paid).toMatchObject({ state: 'paid', paidAt: now + 1 });
    expect(decideLossClaim(paid, { kind: 'paid', paid: false }, now + 2)).toMatchObject({
      state: 'approved',
      paidAt: null,
    });
    expect(decideLossClaim(claim(), { kind: 'paid', paid: true }, now)).toBeNull();
  });

  it('rejects with a reason and may approve it after all', () => {
    const rejected = decideLossClaim(claim(), { kind: 'reject', reason: 'Not ours' }, now)!;
    expect(rejected).toMatchObject({ state: 'rejected', reason: 'Not ours', amountIsk: null });
    expect(decideLossClaim(rejected, { kind: 'approve', amountIsk: 1 }, now)).toMatchObject({
      state: 'approved',
      reason: null,
    });
  });

  it('leaves a paid claim alone until it is unpaid', () => {
    const paid = claim({ state: 'paid', amountIsk: 1, paidAt: now });
    expect(decideLossClaim(paid, { kind: 'reject', reason: 'x' }, now)).toBeNull();
    expect(decideLossClaim(paid, { kind: 'approve', amountIsk: 2 }, now)).toBeNull();
  });
});
