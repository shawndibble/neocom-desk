import { describe, expect, it } from 'vitest';
import { percentOf, repriceChoice } from './repriceChoice';

describe('percentOf', () => {
  it('reads a valid percent', () => {
    expect(percentOf(repriceChoice('jita', 90))).toBe(90);
  });
  it('falls back to 100 for text that is not a percent', () => {
    expect(percentOf({ hubId: 'jita', percentText: 'abc' })).toBe(100);
    expect(percentOf({ hubId: 'jita', percentText: '5000' })).toBe(100);
  });
});
