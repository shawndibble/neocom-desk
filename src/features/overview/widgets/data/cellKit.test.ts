import { describe, expect, it } from 'vitest';
import { fractionBar, shareCell, shareText, signedCell, signedTone } from './cellKit';

describe('signedTone', () => {
  it('is good above zero, bad below, none at zero or unknown', () => {
    expect(signedTone(5)).toBe('good');
    expect(signedTone(-0.1)).toBe('bad');
    expect(signedTone(0)).toBeUndefined();
    expect(signedTone(Number.NaN)).toBeUndefined();
  });
});

describe('signedCell', () => {
  it('keeps the text and adds the tone only when there is a direction', () => {
    expect(signedCell('+1.2M', 1_200_000)).toEqual({ text: '+1.2M', tone: 'good' });
    expect(signedCell('-3K', -3000)).toEqual({ text: '-3K', tone: 'bad' });
    expect(signedCell('0', 0)).toBe('0');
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

  it('is the text of the share cell', () => {
    expect(shareCell(1, 4)).toEqual({ text: '25%', bar: 0.25 });
  });
});
