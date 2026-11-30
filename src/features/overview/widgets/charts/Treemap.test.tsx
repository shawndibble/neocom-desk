import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Chart } from './Chart';
import type { TreemapChartModel } from './types';

const STATIONS: TreemapChartModel = {
  kind: 'treemap',
  items: [
    { key: 'jita', label: 'Jita 4-4', value: 1.5e9, text: '1.50B', color: 'accent' },
    { key: 'efa', label: 'Efa VII', value: 4.2e9, text: '4.20B', color: 'accent' },
    { key: 'amarr', label: 'Amarr VIII', value: 2.6e9, text: '2.60B', color: 'accent' },
    { key: 'empty', label: 'Empty', value: 0, text: '0', color: 'accent' },
  ],
  note: 'Assets by station',
  summary: 'Efa VII holds 4.20B of 8.30B.',
};

const tiles = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[data-tile]')].map((el) => el.dataset.tile);

describe('Treemap', () => {
  it('draws one tile per positive item, biggest first, with the summary for screen readers', () => {
    const { container, getByText } = render(<Chart model={STATIONS} size="M" />);
    expect(tiles(container)).toEqual(['efa', 'amarr', 'jita']);
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(getByText('Efa VII holds 4.20B of 8.30B.').className).toContain('sr-only');
    expect(getByText('Assets by station')).toBeTruthy();
  });

  it('labels a big tile with its name and figure so colour is never the only signal', () => {
    const { getByText } = render(<Chart model={STATIONS} size="L" />);
    expect(getByText('Efa VII')).toBeTruthy();
    expect(getByText('4.20B')).toBeTruthy();
  });

  it('leaves a tile too small for text as a bare fill', () => {
    const model: TreemapChartModel = {
      ...STATIONS,
      items: [
        { key: 'big', label: 'Big', value: 1000, text: '1000', color: 'accent' },
        { key: 'tiny', label: 'Tiny', value: 1, text: '1', color: 'accent' },
      ],
    };
    const { container, getByText, queryByText } = render(<Chart model={model} size="M" />);
    expect(tiles(container)).toEqual(['big', 'tiny']);
    expect(getByText('Big')).toBeTruthy();
    expect(queryByText('Tiny')).toBeNull();
  });

  it('folds past eight items into one tile the caller names', () => {
    const items = Array.from({ length: 11 }, (_, i) => ({
      key: `s${i}`,
      label: `Station ${i}`,
      value: 100 - i,
      text: String(100 - i),
      color: 'accent' as const,
    }));
    const { container } = render(
      <Chart model={{ ...STATIONS, items, more: 'Other (4)' }} size="F" />
    );
    expect(tiles(container).sort()).toEqual(['more', 's0', 's1', 's2', 's3', 's4', 's5', 's6']);
    expect(container.textContent).toContain('Other (4)');
  });

  it('tints the biggest tile strongest and the rest weaker, with the fold kept neutral', () => {
    const items = Array.from({ length: 9 }, (_, i) => ({
      key: `s${i}`,
      label: `S${i}`,
      value: 100 - i,
      text: '',
      color: 'accent' as const,
    }));
    const { container } = render(<Chart model={{ ...STATIONS, items, more: 'Other' }} size="L" />);
    const fill = (key: string) =>
      (container.querySelector(`[data-tile="${key}"] > div`) as HTMLElement).style.backgroundColor;
    expect(fill('s0')).toContain('45%');
    expect(fill('s6')).toContain('18%');
    expect(fill('more')).toContain('var(--color-text-dim)');
  });

  it('keeps the top eight when no name for the rest is given', () => {
    const items = Array.from({ length: 10 }, (_, i) => ({
      key: `s${i}`,
      label: `S${i}`,
      value: 10 - i,
      text: '',
      color: 'accent' as const,
    }));
    const { container } = render(<Chart model={{ ...STATIONS, items }} size="M" />);
    expect(tiles(container)).toHaveLength(8);
  });

  it('draws taller at Large than at Medium', () => {
    const medium = render(<Chart model={STATIONS} size="M" />).container;
    const large = render(<Chart model={STATIONS} size="L" />).container;
    expect(medium.querySelector('.h-28')).not.toBeNull();
    expect(large.querySelector('.h-36')).not.toBeNull();
  });
});
