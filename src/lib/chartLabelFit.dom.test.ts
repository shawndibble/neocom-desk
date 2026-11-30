import { afterEach, describe, expect, it } from 'vitest';
import { chartLabelFits, chartLabelWidthPx } from './chartLabelFit';

afterEach(() => {
  document.documentElement.style.fontSize = '';
});

describe('chartLabelWidthPx', () => {
  it('estimates wider labels for longer text and for capitals and digits', () => {
    expect(chartLabelWidthPx('Kassigainen')).toBeGreaterThan(chartLabelWidthPx('Jita'));
    expect(chartLabelWidthPx('Y-MPWL')).toBeGreaterThan(chartLabelWidthPx('Yamaha'));
  });

  it('grows with the text-size setting, like the rem text it measures', () => {
    const base = chartLabelWidthPx('+1.40B');
    document.documentElement.style.fontSize = '125%';
    expect(chartLabelWidthPx('+1.40B')).toBeCloseTo(base * 1.25);
  });
});

describe('chartLabelFits', () => {
  it('fits a label in a slot at least its width, and anything in a slot not yet measured', () => {
    const width = chartLabelWidthPx('Taxes');
    expect(chartLabelFits('Taxes', width)).toBe(true);
    expect(chartLabelFits('Taxes', width - 1)).toBe(false);
    expect(chartLabelFits('Taxes', 0)).toBe(true);
  });

  it('stops fitting at a larger text size in the same slot', () => {
    const width = chartLabelWidthPx('Taxes');
    document.documentElement.style.fontSize = '125%';
    expect(chartLabelFits('Taxes', width)).toBe(false);
  });
});
