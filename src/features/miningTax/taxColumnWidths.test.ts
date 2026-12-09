import { describe, expect, it } from 'vitest';
import { dateColumnWidthClass, MAX_ORE_ICONS, oreColumnWidthClass } from './taxColumnWidths';

describe('oreColumnWidthClass', () => {
  it('fits the most ore icons any row shows, floored at the header', () => {
    expect(oreColumnWidthClass([])).toBe('sm:w-14');
    expect(oreColumnWidthClass([1, 1])).toBe('sm:w-14');
    expect(oreColumnWidthClass([1, 3])).toBe('sm:w-20');
    expect(oreColumnWidthClass([4])).toBe('sm:w-24');
  });

  it('is widest once a row shows the most icons a cell holds', () => {
    expect(oreColumnWidthClass([MAX_ORE_ICONS])).toBe('sm:w-28');
    expect(oreColumnWidthClass([MAX_ORE_ICONS + 3])).toBe('sm:w-28');
  });
});

describe('dateColumnWidthClass', () => {
  it('fits one date and the header, or widens for a combined date range', () => {
    expect(dateColumnWidthClass(false)).toBe('sm:w-28');
    expect(dateColumnWidthClass(true)).toBe('sm:w-36');
  });
});
