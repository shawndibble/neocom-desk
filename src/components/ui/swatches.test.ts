import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SWATCHES, SWATCH_BG_CLASS, SWATCH_HEX, SWATCH_TEXT_CLASS, parseSwatch } from './swatches';

const css = readFileSync('src/styles/index.css', 'utf8');

describe('swatches', () => {
  it('offers eight', () => {
    expect(SWATCHES).toHaveLength(8);
  });

  it('draws each from a Clock kind token with the same hex', () => {
    for (const swatch of SWATCHES) {
      const token = SWATCH_TEXT_CLASS[swatch].replace('text-kind-', '');
      expect(SWATCH_BG_CLASS[swatch]).toBe(`bg-kind-${token}`);
      expect(css).toContain(`--color-kind-${token}: ${SWATCH_HEX[swatch]};`);
    }
  });

  it('uses each hue once', () => {
    expect(new Set(Object.values(SWATCH_TEXT_CLASS)).size).toBe(SWATCHES.length);
  });

  it('parses only known names', () => {
    expect(parseSwatch('teal')).toBe('teal');
    expect(parseSwatch('chartreuse')).toBeNull();
    expect(parseSwatch(3)).toBeNull();
    expect(parseSwatch(undefined)).toBeNull();
  });
});
