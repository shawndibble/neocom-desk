import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Chart } from './Chart';
import { dotFraction, MIN_DOT, punchcardMax } from './punchcardGeometry';
import type { PunchcardChartModel } from './types';

const hours = (cells: Record<number, number>) =>
  Array.from({ length: 24 }, (_, hour) => cells[hour] ?? 0);

const model = (over: Partial<PunchcardChartModel> = {}): PunchcardChartModel => ({
  kind: 'punchcard',
  rows: [
    { key: 'mon', label: 'Mon' },
    { key: 'sat', label: 'Sat' },
  ],
  values: [hours({ 19: 1 }), hours({ 20: 4, 21: 16 })],
  color: 'accent',
  hourLabels: [
    { hour: 0, label: '00' },
    { hour: 12, label: '12' },
  ],
  downtimeHour: 11,
  downtimeLabel: 'Downtime',
  summary: 'Most kills on Saturday 21:00 EVE.',
  ...over,
});

const dots = (container: HTMLElement, row: string) =>
  [...container.querySelectorAll(`[data-row="${row}"] [data-dot]`)].map((dot) =>
    Number(dot.getAttribute('data-dot'))
  );

describe('punchcard sizing', () => {
  it('scales dot area with the value, so the diameter follows the square root', () => {
    expect(dotFraction(16, 16)).toBe(1);
    expect(dotFraction(4, 16)).toBe(0.5);
  });

  it('draws no dot for a zero or empty grid, and keeps a lone kill visible', () => {
    expect(dotFraction(0, 16)).toBe(0);
    expect(dotFraction(3, 0)).toBe(0);
    expect(dotFraction(1, 10_000)).toBe(MIN_DOT);
  });

  it('takes the grid maximum unless a max is given, and clamps values above it', () => {
    expect(punchcardMax([[1, 5], [3]])).toBe(5);
    expect(punchcardMax([[1, 5]], 20)).toBe(20);
    expect(punchcardMax([[0, 0]])).toBe(0);
    expect(dotFraction(30, 20)).toBe(1);
  });
});

describe('Punchcard', () => {
  it('sizes every row against one shared max', () => {
    const { container } = render(<Chart model={model()} size="L" />);
    expect(dots(container, 'sat')).toEqual([0.5, 1]);
    expect(dots(container, 'mon')).toEqual([0.25]);
  });

  it('leaves zero cells as empty grid points', () => {
    const { container } = render(<Chart model={model()} size="L" />);
    expect(container.querySelectorAll('[data-dot]')).toHaveLength(3);
    expect(container.querySelectorAll('[data-empty]')).toHaveLength(45);
  });

  it('shades the downtime column on every row and names it in the legend', () => {
    const { container, getByText } = render(<Chart model={model()} size="L" />);
    const shaded = container.querySelectorAll('[data-downtime]');
    expect(shaded).toHaveLength(2);
    shaded.forEach((cell) => expect(cell.getAttribute('data-cell')).toBe('11'));
    expect(getByText('Downtime')).toBeTruthy();
  });

  it('has no downtime shading or legend when no downtime hour is given', () => {
    const { container, queryByText } = render(
      <Chart model={model({ downtimeHour: undefined })} size="L" />
    );
    expect(container.querySelectorAll('[data-downtime]')).toHaveLength(0);
    expect(queryByText('Downtime')).toBeNull();
  });

  it('hides the drawing from assistive tech and keeps the summary as text', () => {
    const { container, getByText } = render(<Chart model={model()} size="L" />);
    expect(container.querySelector('[aria-hidden="true"]')).toBeTruthy();
    expect(getByText('Most kills on Saturday 21:00 EVE.').className).toContain('sr-only');
  });
});
