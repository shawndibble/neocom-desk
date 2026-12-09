import { describe, expect, it } from 'vitest';
import { characterColumnWidthClass } from './characterColumnWidth';

describe('characterColumnWidthClass', () => {
  it('floors at the header: short names are no narrower than "Character" and its sort arrow', () => {
    expect(characterColumnWidthClass(['Krish Mero'])).toBe('sm:w-28');
    expect(characterColumnWidthClass([])).toBe('sm:w-28');
  });

  it('fits a two-word name on one line', () => {
    expect(characterColumnWidthClass(['Krish Mero', 'Mero Otichoda'])).toBe('sm:w-32');
  });

  it('widens for the longest name shown, up to a cap the rest truncate under', () => {
    expect(characterColumnWidthClass(['Abcdefgh Ijklmnop'])).toBe('sm:w-40');
    expect(characterColumnWidthClass(['A'.repeat(37)])).toBe('sm:w-48');
  });
});
