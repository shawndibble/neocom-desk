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
  scale: { kind: 'diverging', gain: 'Gain', loss: 'Loss' },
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
      <Chart model={model({ scale: { kind: 'single', color: 'accent' } })} size="L" />
    );
    expect(container.querySelectorAll('[data-sign]')).toHaveLength(0);
  });

  it('marks a loss day with a diagonal stroke, so it differs from a gain by more than hue', () => {
    const { container } = render(<Chart model={model()} size="L" />);
    const [gain, loss] = cells(container) as HTMLElement[];
    expect(loss!.style.backgroundImage).toContain('linear-gradient');
    expect(gain!.style.backgroundImage).toBe('');
  });

  it('names both gain and loss in the legend, the loss swatch carrying the same stroke', () => {
    const { container, getByText } = render(<Chart model={model()} size="L" />);
    expect(getByText('Gain')).toBeTruthy();
    expect(getByText('Loss')).toBeTruthy();
    const swatch = container.querySelector<HTMLElement>('[data-swatch="loss"]');
    expect(swatch?.style.backgroundImage).toContain('linear-gradient');
  });

  it('has no gain or loss legend and no stroke on a single-tone calendar', () => {
    const { container, queryByText } = render(
      <Chart model={model({ scale: { kind: 'single', color: 'accent' } })} size="L" />
    );
    expect(queryByText('Loss')).toBeNull();
    expect(container.querySelector('[data-swatch="loss"]')).toBeNull();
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

  it('grows its square cells with the card width up to 2rem, so a month fills its space', () => {
    const { container } = render(<Chart model={model()} size="F" />);
    const grid = container.querySelector<HTMLElement>('[style*="--cell"]')!;
    expect(grid.style.getPropertyValue('--cell')).toBe(
      'min(2rem, calc((100cqw - 1.75rem - 0.1875rem) / 1))'
    );
    expect(grid.style.gridTemplateColumns).toBe('1.75rem repeat(1, var(--cell))');
    expect(grid.style.gridTemplateRows).toBe('auto repeat(7, var(--cell))');
  });
});
