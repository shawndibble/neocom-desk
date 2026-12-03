import { describe, expect, it } from 'vitest';
import { slideOverOverlapPx } from './slideOverRoom';

describe('slideOverOverlapPx', () => {
  const rem = 16;

  it('reserves only the part of the page the panel would cover', () => {
    expect(slideOverOverlapPx(1916, 2089, rem)).toBe(243);
  });

  it('reserves nothing when the page already ends left of the panel', () => {
    expect(slideOverOverlapPx(1500, 2560, rem)).toBe(0);
  });

  it('reserves nothing below 80rem, where the panel covers the page', () => {
    expect(slideOverOverlapPx(1200, 1279, rem)).toBe(0);
  });

  it('rounds a fractional overlap up so the page never sits under the panel', () => {
    expect(slideOverOverlapPx(1673.2, 2089, rem)).toBe(1);
  });
});
