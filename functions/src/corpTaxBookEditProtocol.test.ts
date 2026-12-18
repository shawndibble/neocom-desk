import { describe, expect, it, expectTypeOf } from 'vitest';
import {
  EDIT_ACTION_NAMES,
  LIVE_CHECK_ACTIONS,
  needsLiveCheck,
  type EditAction,
  type EditActionName,
} from './corpTaxBookEditProtocol.js';

const LIVE = [
  'dismiss',
  'dismissRecords',
  'dismissDispute',
  'reverseDismissal',
  'reverseAdjustment',
  'editAdjustment',
  'reverseWriteOff',
  'setToleranceExemption',
  'writeOff',
  'rebill',
  'markNotTax',
  'reassignPayment',
];

describe('the edit action names', () => {
  it('name each action once, and match the EditAction union', () => {
    expect(new Set(EDIT_ACTION_NAMES).size).toBe(EDIT_ACTION_NAMES.length);
    expectTypeOf<EditActionName>().toEqualTypeOf<EditAction['action']>();
    expectTypeOf<(typeof EDIT_ACTION_NAMES)[number]>().toEqualTypeOf<EditActionName>();
  });

  it('include every action that re-checks the role live', () => {
    expect([...LIVE_CHECK_ACTIONS].sort()).toEqual([...LIVE].sort());
    for (const name of LIVE_CHECK_ACTIONS) expect(EDIT_ACTION_NAMES).toContain(name);
  });
});

describe('needsLiveCheck', () => {
  it.each(EDIT_ACTION_NAMES.filter((name) => name !== 'closeAccount'))(
    'decides %s by its name alone',
    (name) => {
      expect(needsLiveCheck({ action: name })).toBe(LIVE.includes(name));
    }
  );

  it('lets a close refund ride on the role cache', () => {
    expect(needsLiveCheck({ action: 'closeAccount', credit: { kind: 'refund' } })).toBe(false);
  });

  it('re-checks the role live when a close forfeits, whatever the basis', () => {
    const consent: EditAction = {
      action: 'closeAccount',
      minerId: 'solo:50',
      reason: 'Left the area',
      credit: { kind: 'forfeit', basis: { kind: 'consent', note: 'agreed' } },
    };
    const silent: EditAction = {
      ...consent,
      credit: { kind: 'forfeit', basis: { kind: 'no-reply', askedAt: '2026-07-01' } },
    };
    expect(needsLiveCheck(consent)).toBe(true);
    expect(needsLiveCheck(silent)).toBe(true);
  });

  it('treats a close with no readable credit as no forfeit', () => {
    expect(needsLiveCheck({ action: 'closeAccount' })).toBe(false);
    expect(needsLiveCheck({ action: 'closeAccount', credit: null })).toBe(false);
    expect(needsLiveCheck({ action: 'closeAccount', credit: 'forfeit' })).toBe(false);
    expect(needsLiveCheck({ action: 'closeAccount', credit: {} })).toBe(false);
  });

  it('ignores a forfeit credit on any other action', () => {
    expect(needsLiveCheck({ action: 'assignPayment', credit: { kind: 'forfeit' } })).toBe(false);
  });

  it('lets an unknown action through without a live check', () => {
    expect(needsLiveCheck({ action: 'notAnAction' })).toBe(false);
  });
});
