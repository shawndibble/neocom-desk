import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PAYOUT_DEFAULTS,
  chosenTerms,
  parsePayoutDefaults,
  parseReimbursementSettings,
  removeRuleSet,
  saveRuleSet,
  termsOf,
  type ReimbursementRuleSet,
} from './settings';

const set = (id: string, name = id): ReimbursementRuleSet => ({
  id,
  name,
  percentage: 50,
  maxIsk: null,
  windowDays: 7,
  overrides: [],
});

describe('payout defaults', () => {
  it('reads saved values and falls back field by field', () => {
    expect(
      parsePayoutDefaults({ rule: 'equal', holdBackPct: 12, hubId: 'amarr', basis: 'sell' })
    ).toEqual({ rule: 'equal', holdBackPct: 12, hubId: 'amarr', basis: 'sell' });
    expect(parsePayoutDefaults({ rule: 'x', holdBackPct: 999, hubId: 3 })).toEqual(
      DEFAULT_PAYOUT_DEFAULTS
    );
    expect(parsePayoutDefaults(null)).toBeNull();
  });
});

describe('rule sets', () => {
  const held = { sets: [set('a'), set('b')], lastId: 'b' };

  it('drops a saved set that is not usable', () => {
    expect(
      parseReimbursementSettings({
        sets: [set('a'), { ...set('b'), percentage: 0 }, 'junk'],
        lastId: 'gone',
      })
    ).toEqual({ sets: [set('a')], lastId: null });
  });

  it('keeps a set with the richer rules and copies them onto the op', () => {
    const rich: ReimbursementRuleSet = {
      ...set('r'),
      percentage: null,
      appraisalPct: 80,
      doctrine: { kind: 'percent', percent: 100 },
    };
    expect(parseReimbursementSettings({ sets: [rich], lastId: 'r' })?.sets).toEqual([rich]);
    expect(termsOf(rich)).toMatchObject({
      percentage: null,
      appraisalPct: 80,
      doctrine: { kind: 'percent', percent: 100 },
    });
    expect(
      parseReimbursementSettings({ sets: [{ ...rich, appraisalPct: 500 }], lastId: null })?.sets
    ).toEqual([]);
  });

  it('adds, edits and deletes', () => {
    expect(saveRuleSet(held, set('c')).sets.map((s) => s.id)).toEqual(['a', 'b', 'c']);
    expect(saveRuleSet(held, set('a', 'Renamed')).sets[0].name).toBe('Renamed');
    expect(removeRuleSet(held, 'b')).toEqual({ sets: [set('a')], lastId: null });
  });

  it('copies terms without the id so later edits do not reach the op', () => {
    const original = set('a');
    const copy = termsOf(original);
    original.overrides.push({ scope: 'hull', id: 1, name: 'x', kind: 'not-covered', value: 0 });
    expect(copy).toEqual({
      name: 'a',
      percentage: 50,
      maxIsk: null,
      windowDays: 7,
      overrides: [],
    });
  });

  it('gives an op the picked set, its own copy, or nothing', () => {
    const own = termsOf(set('old'));
    expect(chosenTerms(held, 'b', own)).toEqual(termsOf(set('b')));
    expect(chosenTerms(held, 'keep', own)).toEqual(own);
    expect(chosenTerms(held, 'none', own)).toBeNull();
    expect(chosenTerms(held, 'gone', own)).toBeNull();
  });
});
