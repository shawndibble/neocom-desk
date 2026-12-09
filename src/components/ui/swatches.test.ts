import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SWATCHES, SWATCH_HEX, SWATCH_TEXT_CLASS, SWATCH_TOKEN, parseSwatch } from './swatches';

const css = readFileSync('src/styles/index.css', 'utf8');

describe('swatches', () => {
  it('offers eight', () => {
    expect(SWATCHES).toHaveLength(8);
  });

  it('draws each from a Clock kind token with the same hex', () => {
    for (const swatch of SWATCHES) {
      const token = SWATCH_TOKEN[swatch];
      expect(css).toContain(`--color-kind-${token}: ${SWATCH_HEX[swatch]};`);
      expect(SWATCH_TEXT_CLASS[swatch]).toBe(`text-kind-${token}`);
    }
  });

  it('uses each token once', () => {
    expect(new Set(Object.values(SWATCH_TOKEN)).size).toBe(SWATCHES.length);
  });

  it('parses only known names', () => {
    expect(parseSwatch('teal')).toBe('teal');
    expect(parseSwatch('chartreuse')).toBeNull();
    expect(parseSwatch(3)).toBeNull();
    expect(parseSwatch(undefined)).toBeNull();
  });
});
