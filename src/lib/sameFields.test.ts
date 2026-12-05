import { describe, expect, it } from 'vitest';
import { sameFields } from './sameFields';

describe('sameFields', () => {
  it('is true for the same keys with identical values, in any order', () => {
    expect(sameFields({ a: 1, b: 'x' }, { b: 'x', a: 1 })).toBe(true);
  });

  it('is false when a value differs or a key is added or missing', () => {
    expect(sameFields({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameFields({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameFields({ a: 1, b: 2 }, { a: 1 })).toBe(false);
  });

  it('compares nested values by reference only', () => {
    expect(sameFields({ a: [1] }, { a: [1] })).toBe(false);
  });
});
