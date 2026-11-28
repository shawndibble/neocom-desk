import { describe, it, expect } from 'vitest';
import { isEnterCommit } from '@/lib/isEnterCommit';

const key = (k: string, isComposing: boolean, keyCode?: number) => ({
  key: k,
  nativeEvent: { isComposing, keyCode },
});

describe('isEnterCommit', () => {
  it('is true for a plain Enter', () => {
    expect(isEnterCommit(key('Enter', false))).toBe(true);
  });

  it('is false for Enter that confirms an IME composition', () => {
    expect(isEnterCommit(key('Enter', true))).toBe(false);
  });

  it('is false for the Enter Safari reports after compositionend (keyCode 229)', () => {
    expect(isEnterCommit(key('Enter', false, 229))).toBe(false);
  });

  it('is false for any other key', () => {
    expect(isEnterCommit(key('a', false))).toBe(false);
    expect(isEnterCommit(key('Escape', false))).toBe(false);
  });
});
