import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/lib/age';
import {
  claimFlags,
  claimRefusal,
  claimWindowClosed,
  needsDoctrine,
  decideLossClaim,
  suggestLossAmount,
  type LossClaim,
  type ReimbursementOverrideKind,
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
  kind: ReimbursementOverrideKind,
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

describe('claimRefusal', () => {
  const at = T0 + 20 * MINUTE_MS;
  const refusal = (killedAt: number, characterId = 2, now = T0 + DAY_MS, op = tracked()) =>
    claimRefusal(op, terms(), { characterId, killedAt }, now);

  it('lets a seen pilot claim a loss during the op, with a little slack', () => {
    expect(refusal(at)).toBeNull();
    expect(refusal(T0 - 4 * MINUTE_MS)).toBeNull();
    expect(refusal(T0 + HOUR_MS + 4 * MINUTE_MS)).toBeNull();
  });

  it('refuses a pilot nobody saw on the op', () => {
    expect(refusal(at, 9)).toBe('not-seen');
  });

  it('refuses a loss from outside the op’s time or past the claim window', () => {
    expect(refusal(T0 - HOUR_MS)).toBe('outside-op');
    expect(refusal(T0 + 3 * HOUR_MS)).toBe('outside-op');
    expect(refusal(at, 2, at + 7 * DAY_MS + 1)).toBe('outside-window');
    expect(refusal(at, 2, T0, { ...tracked(), startedAt: null })).toBe('outside-op');
  });

  it('allows and flags a loss inside a tracking gap', () => {
    const op = tracked();
    const killedAt = T0 + HOUR_MS + 30 * MINUTE_MS;
    op.attendance.gaps = [{ from: T0 + HOUR_MS, to: T0 + 2 * HOUR_MS }];
    expect(refusal(killedAt, 2, T0 + DAY_MS, op)).toBeNull();
    expect(claimFlags(op, claim({ killedAt }), T0 + DAY_MS)).toEqual(['tracking-gap']);
  });

  it('counts the untracked tail of an op as a gap, bounds included', () => {
    const op = { ...tracked(), endedAt: T0 + 3 * HOUR_MS };
    const refusalAt = (killedAt: number) =>
      claimRefusal(op, terms(), { characterId: 9, killedAt }, T0 + DAY_MS);
    expect(refusalAt(T0 + HOUR_MS)).toBeNull();
    expect(refusalAt(T0 + 2 * HOUR_MS)).toBeNull();
    expect(refusalAt(T0 + 3 * HOUR_MS)).toBeNull();
  });

  it('judges the hull by what the pilot flew at the time of the loss', () => {
    const op = tracked();
    op.attendance.pilots[0]!.spans = [
      { from: T0, to: T0 + 30 * MINUTE_MS, shipTypeId: 587, systemId: 30000142 },
      { from: T0 + 40 * MINUTE_MS, to: T0 + HOUR_MS, shipTypeId: 24698, systemId: 30000142 },
    ];
    const late = claim({ killedAt: T0 + 50 * MINUTE_MS });
    expect(claimFlags(op, late, T0 + DAY_MS)).toEqual(['other-hull']);
  });

  it('allows and flags a pilot tracking never saw only for a loss inside a gap', () => {
    const op = tracked();
    const killedAt = T0 + HOUR_MS + 30 * MINUTE_MS;
    expect(refusal(killedAt, 9, T0 + DAY_MS, op)).toBe('not-seen');
    op.attendance.gaps = [{ from: T0 + HOUR_MS, to: T0 + 2 * HOUR_MS }];
    expect(refusal(killedAt, 9, T0 + DAY_MS, op)).toBeNull();
    expect(refusal(T0 + 10 * MINUTE_MS, 9, T0 + DAY_MS, op)).toBe('not-seen');
    expect(claimFlags(op, claim({ characterId: 9, killedAt }), T0 + DAY_MS)).toEqual([
      'not-seen',
      'tracking-gap',
    ]);
  });

  it('says when nobody can claim any more', () => {
    expect(claimWindowClosed(tracked(), 7, T0 + 7 * DAY_MS)).toBe(false);
    expect(claimWindowClosed(tracked(), 7, T0 + 9 * DAY_MS)).toBe(true);
    const running = tracked();
    running.endedAt = null;
    running.attendance.lastReadAt = T0 + 9 * DAY_MS - MINUTE_MS;
    expect(claimWindowClosed(running, 7, T0 + 9 * DAY_MS)).toBe(false);
  });

  it('flags an op that was never tracked rather than the pilot', () => {
    const op = { ...tracked(), startedAt: null };
    expect(claimFlags(op, claim({ characterId: 9 }), T0 + DAY_MS)).toEqual(['not-tracked']);
  });
});

describe('suggestLossAmount with richer terms', () => {
  const both = { ...loss, appraisalIsk: 80_000_000 };

  it('pays on the appraisal when the set has no killmail percentage', () => {
    expect(suggestLossAmount(terms({ percentage: null, appraisalPct: 50 }), both)).toEqual({
      kind: 'amount',
      isk: 40_000_000,
      capped: false,
    });
  });

  it('falls back to the appraisal when the loss has no killmail value', () => {
    expect(
      suggestLossAmount(terms({ appraisalPct: 25 }), { ...both, valueIsk: null })
    ).toMatchObject({ kind: 'amount', isk: 20_000_000 });
  });

  it('leaves an I-decide hull to the creator, with the percentage as a hint', () => {
    const overrides = [override('hull', 587, 'officer')];
    expect(suggestLossAmount(terms({ overrides, maxIsk: 20_000_000 }), loss)).toEqual({
      kind: 'decide',
      isk: 20_000_000,
    });
  });

  it('gives a percent rule without its own number the set’s percentage', () => {
    const overrides = [override('class', 25, 'percent', 0)];
    expect(suggestLossAmount(terms({ overrides }), loss)).toMatchObject({ isk: 50_000_000 });
  });

  it('pays only doctrine fits when the set says so', () => {
    const only = terms({ doctrine: { kind: 'only' } });
    expect(suggestLossAmount(only, loss, true)).toMatchObject({ isk: 50_000_000 });
    expect(suggestLossAmount(only, loss, false)).toEqual({
      kind: 'not-covered',
      offDoctrine: true,
    });
    expect(suggestLossAmount(only, loss, null)).toEqual({ kind: 'checking' });
  });

  it('pays a doctrine fit its own percentage, under any hull rule', () => {
    const own = terms({ doctrine: { kind: 'percent', percent: 100 } });
    expect(suggestLossAmount(own, loss, true)).toMatchObject({ isk: 100_000_000 });
    expect(suggestLossAmount(own, loss, false)).toMatchObject({ isk: 50_000_000 });
    const ruled = { ...own, overrides: [override('hull', 587, 'percent', 10)] };
    expect(suggestLossAmount(ruled, loss, null)).toMatchObject({ isk: 10_000_000 });
    expect(needsDoctrine(own, loss)).toBe(true);
    expect(needsDoctrine(ruled, loss)).toBe(false);
    expect(needsDoctrine(terms(), loss)).toBe(false);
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
