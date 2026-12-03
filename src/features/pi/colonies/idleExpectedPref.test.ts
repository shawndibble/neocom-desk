import { describe, it, expect } from 'vitest';
import { parseIdleExpected } from './idleExpectedPref';

describe('parseIdleExpected', () => {
  it('keeps positive whole idle counts keyed by colony', () => {
    expect(parseIdleExpected({ '9:40009082': 2, '9:1': 0, '9:2': 1.5, '9:3': 'x' })).toEqual({
      '9:40009082': 2,
    });
  });

  it('rejects anything that is not a plain record', () => {
    expect(parseIdleExpected(null)).toBeNull();
    expect(parseIdleExpected([1])).toBeNull();
    expect(parseIdleExpected(3)).toBeNull();
  });
});
