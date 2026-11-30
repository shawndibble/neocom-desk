import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '@/i18n';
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

  it('draws every tile it is given, folding none of them', () => {
    const items = Array.from({ length: 11 }, (_, i) => ({
      key: `s${i}`,
      label: `Station ${i}`,
      value: 100 - i,
      text: String(100 - i),
      color: 'accent' as const,
    }));
    const { container } = render(<Chart model={{ ...STATIONS, items }} size="F" />);
    expect(tiles(container)).toHaveLength(11);
  });

  it('tints the biggest tile strongest and the rest weaker, with a neutral rest tile faintest', () => {
    const items = [
      ...Array.from({ length: 7 }, (_, i) => ({
        key: `s${i}`,
        label: `S${i}`,
        value: 100 - i,
        text: '',
        color: 'accent' as const,
      })),
      { key: 'other', label: 'Other (3)', value: 150, text: '', color: 'neutral' as const },
    ];
    const { container } = render(<Chart model={{ ...STATIONS, items }} size="L" />);
    const fill = (key: string) =>
      (container.querySelector(`[data-tile="${key}"] > div`) as HTMLElement).style.backgroundColor;
    expect(fill('s0')).toContain('45%');
    expect(fill('s6')).toContain('18%');
    expect(fill('other')).toContain('var(--color-text-dim) 18%');
  });

  it('draws taller at Large than at Medium', () => {
    const medium = render(<Chart model={STATIONS} size="M" />).container;
    const large = render(<Chart model={STATIONS} size="L" />).container;
    expect(medium.querySelector('.h-28')).not.toBeNull();
    expect(large.querySelector('.h-36')).not.toBeNull();
  });
});

describe('Treemap tooltip', () => {
  it('reads a tile on hover: its name, figure and share of the whole', () => {
    const { container } = render(<Chart model={STATIONS} size="M" />);
    const tile = container.querySelector<HTMLElement>('[data-tile="amarr"]')!;
    fireEvent.pointerEnter(tile, { pointerType: 'mouse' });
    const tip = document.body.querySelector<HTMLElement>('[data-chart-tip]')!;
    expect(tip.textContent).toBe('Amarr VIIIValue2.60BShare31%');
  });
});
