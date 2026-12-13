import { describe, expect, it } from 'vitest';
import {
  claimsFor,
  parseAddFleetClaimInput,
  parseDecideClaimInput,
  parseFileFleetClaimInput,
} from './fleetClaims.js';
import type { LossClaim } from './fleetReimbursement.js';
import { parseTerms } from './fleetTerms.js';

const OP_ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

const terms = (over: Record<string, unknown> = {}) => ({
  name: 'Half',
  percentage: 50,
  maxIsk: null,
  windowDays: 7,
  overrides: [{ scope: 'class', id: 25, name: 'Frigate', kind: 'fixed', value: 1000 }],
  ...over,
});

describe('parseTerms', () => {
  it('keeps a bounded set and drops unknown fields', () => {
    expect(parseTerms({ ...terms(), id: 'set-1' })).toEqual(terms());
  });

  it('keeps appraisal, I-decide and doctrine rules', () => {
    const rich = terms({
      percentage: null,
      appraisalPct: 75,
      doctrine: { kind: 'percent', percent: 100 },
      overrides: [
        { scope: 'hull', id: 587, name: 'Rifter', kind: 'officer', value: 0 },
        { scope: 'class', id: 25, name: 'Frigate', kind: 'percent', value: 0 },
      ],
    });
    expect(parseTerms(rich)).toEqual(rich);
    expect(parseTerms(terms({ doctrine: { kind: 'only' } })).doctrine).toEqual({ kind: 'only' });
  });

  it('takes a hull rule’s own percent with decimals, like the other percents', () => {
    const own = terms({
      overrides: [{ scope: 'hull', id: 587, name: 'Rifter', kind: 'percent', value: 12.5 }],
    });
    expect(parseTerms(own)).toEqual(own);
  });

  it('rejects values outside their bounds', () => {
    const bad = [
      terms({ percentage: 0 }),
      terms({ percentage: 101 }),
      terms({ maxIsk: -1 }),
      terms({ windowDays: 31 }),
      terms({ appraisalPct: 101 }),
      terms({ percentage: '50' }),
      terms({ doctrine: { kind: 'percent', percent: 0 } }),
      terms({ doctrine: { kind: 'never' } }),
      terms({ name: 'x'.repeat(61) }),
      terms({ overrides: [{ scope: 'class', id: 25, name: 'x', kind: 'percent', value: 101 }] }),
      terms({ overrides: Array.from({ length: 51 }, () => terms().overrides[0]) }),
    ];
    for (const value of bad) expect(() => parseTerms(value)).toThrow();
  });
});

describe('claim inputs', () => {
  it('reads the same killmail links SRP reads', () => {
    expect(
      parseFileFleetClaimInput({ opId: OP_ID, killmail: 'https://zkillboard.com/kill/42/' })
    ).toEqual({ opId: OP_ID, ref: { killmailId: 42 } });
    expect(() => parseFileFleetClaimInput({ opId: OP_ID, killmail: 'nonsense' })).toThrow();
  });

  it('bounds a decision', () => {
    const decide = (decision: unknown) =>
      parseDecideClaimInput({ opId: OP_ID, killmailId: 42, decision }).decision;
    expect(decide({ kind: 'approve', amountIsk: 5 })).toEqual({ kind: 'approve', amountIsk: 5 });
    expect(decide({ kind: 'reject', reason: ' Off the op ' })).toEqual({
      kind: 'reject',
      reason: 'Off the op',
    });
    expect(decide({ kind: 'paid', paid: false })).toEqual({ kind: 'paid', paid: false });
    expect(() => decide({ kind: 'approve', amountIsk: 0 })).toThrow();
    expect(() => decide({ kind: 'reject', reason: '' })).toThrow();
    expect(() => decide({ kind: 'reject', reason: 'x'.repeat(501) })).toThrow();
    expect(() => decide({ kind: 'refund' })).toThrow();
  });
});

describe('parseAddFleetClaimInput', () => {
  it('reads an op and a killmail link and nothing about the pilot', () => {
    expect(
      parseAddFleetClaimInput({
        opId: OP_ID,
        killmail: 'https://zkillboard.com/kill/42/',
        characterId: 7,
      })
    ).toEqual({ opId: OP_ID, ref: { killmailId: 42 } });
  });
});

describe('claimsFor', () => {
  const claims = [{ characterId: 1 }, { characterId: 2 }] as LossClaim[];

  it('shows the creator every claim and anyone else only their own', () => {
    expect(claimsFor(claims, true, new Set([9]))).toEqual(claims);
    expect(claimsFor(claims, false, new Set([2]))).toEqual([{ characterId: 2 }]);
  });
});
