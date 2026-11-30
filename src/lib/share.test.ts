import { describe, expect, it } from 'vitest';
import { fractionBar, shareText, signTone } from './share';

describe('signTone', () => {
  it('is good above zero, bad below, none at zero or unknown', () => {
    expect(signTone(5)).toBe('good');
    expect(signTone(-0.1)).toBe('bad');
    expect(signTone(0)).toBeUndefined();
    expect(signTone(Number.NaN)).toBeUndefined();
  });
});

describe('fractionBar', () => {
  it('is value over max, clamped to 0..1', () => {
    expect(fractionBar(15, 30)).toBe(0.5);
    expect(fractionBar(60, 30)).toBe(1);
    expect(fractionBar(-1, 30)).toBe(0);
  });
  it('is undefined without a real max or value', () => {
    expect(fractionBar(1, 0)).toBeUndefined();
    expect(fractionBar(Number.NaN, 10)).toBeUndefined();
    expect(fractionBar(1, Number.POSITIVE_INFINITY)).toBeUndefined();
  });
});

describe('shareText', () => {
  it('prints a whole percent of the whole, <1% for a sliver and 0% with nothing to share', () => {
    expect(shareText(2, 3)).toBe('67%');
    expect(shareText(1, 1000)).toBe('<1%');
    expect(shareText(0, 10)).toBe('0%');
    expect(shareText(5, 0)).toBe('0%');
  });
});
