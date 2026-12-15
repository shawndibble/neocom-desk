import { describe, expect, it } from 'vitest';
import type { ReimbursementRuleSet } from '@/engine/fleets/settings';
import { draftFromSet, draftProblem, setFromDraft } from './ruleSetForm';

const nameOf = (scope: string, id: number) => `${scope} ${id}`;

const saved: ReimbursementRuleSet = {
  id: 'set-1',
  name: 'Roam',
  percentage: 50,
  maxIsk: 150_000_000,
  windowDays: 7,
  overrides: [
    { scope: 'class', id: 832, name: 'Logistics', kind: 'percent', value: 100 },
    { scope: 'hull', id: 22456, name: 'Sabre', kind: 'fixed', value: 80_000_000 },
  ],
};

const rich: ReimbursementRuleSet = {
  ...saved,
  percentage: null,
  appraisalPct: 75,
  doctrine: { kind: 'percent', percent: 100 },
  overrides: [
    { scope: 'class', id: 25, name: 'class 25', kind: 'percent', value: 0 },
    { scope: 'hull', id: 587, name: 'hull 587', kind: 'officer', value: 0 },
    { scope: 'hull', id: 588, name: 'hull 588', kind: 'not-covered', value: 0 },
  ],
};

describe('rule set form', () => {
  it('writes back a set saved before appraisal and doctrine rules unchanged', () => {
    expect(setFromDraft(draftFromSet(saved), 'set-1', () => undefined)).toEqual(saved);
  });

  it('round-trips appraisal, doctrine and I-decide rules', () => {
    expect(setFromDraft(draftFromSet(rich), 'set-1', nameOf)).toEqual(rich);
  });

  it('names what stops a save', () => {
    const draft = draftFromSet(saved);
    expect(draftProblem(draft)).toBeNull();
    expect(draftProblem({ ...draft, name: ' ' })).toBe('name');
    expect(draftProblem({ ...draft, rules: { ...draft.rules, killmailPct: '101' } })).toBe(
      'percent'
    );
    expect(draftProblem({ ...draft, rules: { ...draft.rules, windowDays: '31' } })).toBe('window');
    expect(draftProblem({ ...draft, max: '-1' })).toBe('max');
    expect(draftProblem({ ...draft, doctrine: 'percent', doctrinePct: '' })).toBe('doctrine');
    expect(draftProblem({ ...draft, rules: { ...draft.rules, killmailPct: '' } })).toBeNull();
    const fixed = { kind: 'pay-fixed' as const, isk: '', doctrineIds: [] };
    expect(
      draftProblem({ ...draft, rules: { ...draft.rules, rules: { 'hull:587': fixed } } })
    ).toBe('override');
  });
});
