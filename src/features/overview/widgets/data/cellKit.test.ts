import { describe, expect, it } from 'vitest';
import { shareCell, signedCell } from './cellKit';

describe('signedCell', () => {
  it('keeps the text and adds the tone only when there is a direction', () => {
    expect(signedCell('+1.2M', 1_200_000)).toEqual({ text: '+1.2M', tone: 'good' });
    expect(signedCell('-3K', -3000)).toEqual({ text: '-3K', tone: 'bad' });
    expect(signedCell('0', 0)).toBe('0');
  });
});

describe('shareCell', () => {
  it('is the text of the share cell', () => {
    expect(shareCell(1, 4)).toEqual({ text: '25%', bar: 0.25 });
  });
});
