import { describe, expect, it } from 'vitest';
import {
  continuesFitStep,
  fitHistoryAvailability,
  markForWrite,
  readFitHistoryMark,
  resolveFitHistoryTip,
  withFitHistoryMark,
} from './fittingHistory';

const at = (depth: number, session = 's1') => ({ session, depth });

describe('readFitHistoryMark / withFitHistoryMark', () => {
  it('round-trips a mark through location state and keeps the other state', () => {
    const state = withFitHistoryMark({ other: 1 }, at(2));
    expect(state).toMatchObject({ other: 1 });
    expect(readFitHistoryMark(state)).toEqual(at(2));
  });

  it('reads no mark from state that carries none or a malformed one', () => {
    expect(readFitHistoryMark(null)).toBeNull();
    expect(readFitHistoryMark('text')).toBeNull();
    expect(readFitHistoryMark({ other: 1 })).toBeNull();
    expect(readFitHistoryMark(withFitHistoryMark(null, { session: 's1', depth: -1 }))).toBeNull();
    expect(readFitHistoryMark(withFitHistoryMark(null, { session: '', depth: 1 }))).toBeNull();
    expect(readFitHistoryMark(withFitHistoryMark(null, { session: 's1', depth: 1.5 }))).toBeNull();
  });

  it('starts from an empty object when the state is not an object', () => {
    expect(readFitHistoryMark(withFitHistoryMark('text', at(0)))).toEqual(at(0));
  });
});

describe('markForWrite', () => {
  it('opening a Fitting starts a new session at depth 0', () => {
    expect(markForWrite(at(3), 'open', 's2')).toEqual(at(0, 's2'));
    expect(markForWrite(null, 'open', 's2')).toEqual(at(0, 's2'));
  });

  it('a fit edit steps one deeper in the same session', () => {
    expect(markForWrite(at(3), 'step', 's2')).toEqual(at(4));
  });

  it('a coalesced edit stays at the same depth', () => {
    expect(markForWrite(at(3), 'amend', 's2')).toEqual(at(3));
  });

  it('an edit from an unmarked entry starts a session, never guessing a depth', () => {
    expect(markForWrite(null, 'step', 's2')).toEqual(at(0, 's2'));
    expect(markForWrite(null, 'amend', 's2')).toEqual(at(0, 's2'));
  });
});

describe('resolveFitHistoryTip', () => {
  it('a pushed entry becomes the tip, dropping the Redo steps beyond it', () => {
    expect(resolveFitHistoryTip(at(4), at(2), 'PUSH')).toEqual(at(2));
    expect(resolveFitHistoryTip(at(4), null, 'PUSH')).toBeNull();
  });

  it('Back, Forward and a replaced entry leave the tip alone', () => {
    expect(resolveFitHistoryTip(at(4), at(2), 'POP')).toEqual(at(4));
    expect(resolveFitHistoryTip(at(4), at(2), 'REPLACE')).toEqual(at(4));
  });
});

describe('fitHistoryAvailability', () => {
  it('offers nothing on a freshly opened Fitting', () => {
    expect(fitHistoryAvailability(at(0), null)).toEqual({ canUndo: false, canRedo: false });
    expect(fitHistoryAvailability(at(0), at(0))).toEqual({ canUndo: false, canRedo: false });
  });

  it('offers nothing on an entry with no mark', () => {
    expect(fitHistoryAvailability(null, at(3))).toEqual({ canUndo: false, canRedo: false });
  });

  it('offers Undo past the first state and Redo below the tip', () => {
    expect(fitHistoryAvailability(at(2), at(2))).toEqual({ canUndo: true, canRedo: false });
    expect(fitHistoryAvailability(at(1), at(2))).toEqual({ canUndo: true, canRedo: true });
    expect(fitHistoryAvailability(at(0), at(2))).toEqual({ canUndo: false, canRedo: true });
  });

  it('never offers Redo into another session', () => {
    expect(fitHistoryAvailability(at(0), at(2, 's2')).canRedo).toBe(false);
  });
});

describe('continuesFitStep', () => {
  const landed = {
    navigationType: 'POP' as const,
    shareCode: 'A',
    canUndo: true,
    canRedo: true,
  };

  it('stops once the step lands on a different fit', () => {
    expect(continuesFitStep({ delta: -1, from: 'B' }, landed)).toBe(false);
  });

  it('steps again over an entry that shows the same fit', () => {
    expect(continuesFitStep({ delta: -1, from: 'A' }, landed)).toBe(true);
    expect(continuesFitStep({ delta: 1, from: 'A' }, landed)).toBe(true);
  });

  it('never steps past either end of the session', () => {
    expect(continuesFitStep({ delta: -1, from: 'A' }, { ...landed, canUndo: false })).toBe(false);
    expect(continuesFitStep({ delta: 1, from: 'A' }, { ...landed, canRedo: false })).toBe(false);
  });

  it('only follows its own Back or Forward', () => {
    expect(continuesFitStep(null, landed)).toBe(false);
    expect(continuesFitStep({ delta: -1, from: 'A' }, { ...landed, navigationType: 'PUSH' })).toBe(
      false
    );
  });
});
