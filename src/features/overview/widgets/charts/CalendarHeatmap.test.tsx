import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Chart } from './Chart';
import type { CalendarHeatmapChartModel } from './types';

const day = (offset: number, value: number | null) => {
  const d = new Date(2026, 10, 2 + offset);
  return { key: `d${offset}`, dayMs: d.getTime(), value };
};

const model = (over: Partial<CalendarHeatmapChartModel> = {}): CalendarHeatmapChartModel => ({
  kind: 'calendar',
  days: [day(0, 100), day(1, -40), day(2, 0), day(3, null), day(4, 10)],
  weekStartsOn: 1,
  weekdayLabels: [
    { row: 0, label: 'Mon' },
    { row: 2, label: 'Wed' },
  ],
  monthLabels: [{ col: 0, label: 'Nov' }],
  diverging: true,
  legend: { less: 'Less', more: 'More' },
  summary: 'Net positive on 3 of 4 days.',
  ...over,
});

const cells = (container: HTMLElement) => [...container.querySelectorAll('[data-step]')];

describe('CalendarHeatmap', () => {
  it('steps gains against the largest gain and losses against the largest loss', () => {
    const { container } = render(<Chart model={model()} size="L" />);
    expect(cells(container).map((c) => c.getAttribute('data-step'))).toEqual(['4', '4', '0', '1']);
  });

  it('marks losses with the negative sign when diverging', () => {
    const { container } = render(<Chart model={model()} size="L" />);
    expect(cells(container).map((c) => c.getAttribute('data-sign'))).toEqual([
      null,
      'neg',
      null,
      null,
    ]);
  });

  it('uses one tone and no sign when not diverging', () => {
    const { container } = render(
      <Chart model={model({ diverging: false, color: 'accent' })} size="L" />
    );
    expect(container.querySelectorAll('[data-sign]')).toHaveLength(0);
  });

  it('draws a missing day as an empty outline', () => {
    const { container } = render(<Chart model={model()} size="L" />);
    expect(container.querySelectorAll('[data-empty]')).toHaveLength(1);
  });

  it('places days on weekday rows and week columns', () => {
    const { container } = render(<Chart model={model()} size="L" />);
    const loss = container.querySelector('[data-sign="neg"]') as HTMLElement;
    expect(loss.style.gridColumn).toMatch(/^2\b/);
    expect(loss.style.gridRow).toMatch(/^3\b/);
  });

  it('shows labels and the legend, hides the drawing, keeps the summary as text', () => {
    const { container, getByText } = render(<Chart model={model()} size="L" />);
    expect(getByText('Nov')).toBeTruthy();
    expect(getByText('Wed')).toBeTruthy();
    expect(getByText('Less')).toBeTruthy();
    expect(container.querySelector('[aria-hidden="true"]')).toBeTruthy();
    expect(getByText('Net positive on 3 of 4 days.').className).toContain('sr-only');
  });
});
