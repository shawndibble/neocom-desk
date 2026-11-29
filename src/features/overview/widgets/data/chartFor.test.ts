import { describe, expect, it } from 'vitest';
import type { ChartModel } from '../charts/types';
import { chartFor, type KindView } from './types';

const chart = (summary: string): ChartModel => ({
  kind: 'hbars',
  rows: [],
  summary,
});

const view = (over: Partial<KindView>) => over as KindView;

describe('chartFor', () => {
  it('takes the chart drawn for the size, falling back to the one chart', () => {
    const sized = view({ chart: chart('any'), charts: { S: chart('small'), F: chart('full') } });
    expect(chartFor(sized, 'S', false)?.summary).toBe('small');
    expect(chartFor(sized, 'M', false)?.summary).toBe('any');
    expect(chartFor(sized, 'F', false)?.summary).toBe('full');
  });

  it('draws the Large chart for a Full widget on a phone, which is no wider than Large', () => {
    const sized = view({ charts: { L: chart('large'), F: chart('full') } });
    expect(chartFor(sized, 'F', true)?.summary).toBe('large');
    expect(chartFor(sized, 'L', true)?.summary).toBe('large');
  });
});
