import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Chart } from './Chart';
import { CALENDAR_PAIR_HEIGHT, pairColumns, pairHeight, pairOf } from './pair';
import type { CalendarHeatmapChartModel, WaterfallChartModel } from './types';

const day = (offset: number) => {
  const d = new Date(2026, 10, 2 + offset);
  return { key: `d${offset}`, dayMs: d.getTime(), value: offset % 3 === 0 ? -5 : 10 };
};

const calendar: CalendarHeatmapChartModel = {
  kind: 'calendar',
  days: Array.from({ length: 28 }, (_, i) => day(i)),
  weekStartsOn: 1,
  weekdayLabels: [{ row: 0, label: 'Mon' }],
  monthLabels: [{ col: 0, label: 'Nov' }],
  scale: { kind: 'diverging', gain: 'Gain', loss: 'Loss' },
  legend: { less: 'Less', more: 'More' },
  note: 'Daily net, last 28 days',
  summary: 'Up on 18 of 28 days.',
};

const waterfall: WaterfallChartModel = {
  kind: 'waterfall',
  steps: [{ key: 'bounties.in', label: 'Bounties', delta: 400, text: '+400' }],
  end: { label: 'Net', value: 400, text: '+400' },
  note: 'Last 28 days',
  summary: 'Net +400: Bounties +400.',
};

describe('pair', () => {
  it('joins both summaries into one', () => {
    expect(pairOf(calendar, waterfall).summary).toBe(
      'Up on 18 of 28 days. Net +400: Bounties +400.'
    );
  });

  it('sizes a calendar part to its weeks at the largest cell and gives the other part the rest', () => {
    expect(pairColumns(pairOf(calendar, waterfall))).toBe('minmax(0, 10.5rem) minmax(0, 1fr)');
    expect(pairColumns(pairOf(waterfall, waterfall))).toBe('minmax(0, 1fr) minmax(0, 1fr)');
  });

  it('draws both parts at a calendar’s height beside it, either side, and the size’s height otherwise', () => {
    expect(pairHeight(pairOf(waterfall, calendar), 120)).toBe(CALENDAR_PAIR_HEIGHT);
    expect(pairHeight(pairOf(calendar, waterfall), 120)).toBe(CALENDAR_PAIR_HEIGHT);
    expect(pairHeight(pairOf(waterfall, waterfall), 120)).toBe(120);
  });

  it('draws both charts with their own notes, hidden drawings and one combined summary', () => {
    const { container, getByText } = render(<Chart model={pairOf(calendar, waterfall)} size="F" />);
    const parts = [...container.querySelectorAll('[data-pair-part]')];
    expect(parts.map((p) => p.getAttribute('data-pair-part'))).toEqual(['calendar', 'waterfall']);
    expect(parts.every((p) => p.querySelector('[aria-hidden="true"]'))).toBe(true);
    expect(getByText('Daily net, last 28 days')).toBeTruthy();
    expect(getByText('Last 28 days')).toBeTruthy();
    const summaries = container.querySelectorAll('.sr-only');
    expect(summaries).toHaveLength(1);
    expect(summaries[0]!.textContent).toBe('Up on 18 of 28 days. Net +400: Bounties +400.');
  });

  it('sits side by side only when the card is wide enough, stacked otherwise', () => {
    const { container } = render(<Chart model={pairOf(calendar, waterfall)} size="F" />);
    const grid = container.querySelector<HTMLElement>('[data-pair]')!;
    expect(grid.className).toContain('@2xl:[grid-template-columns:var(--pair-columns)]');
    expect(grid.parentElement!.className).toContain('@container');
    expect(grid.style.getPropertyValue('--pair-columns')).toBe('minmax(0, 10.5rem) minmax(0, 1fr)');
  });
});
