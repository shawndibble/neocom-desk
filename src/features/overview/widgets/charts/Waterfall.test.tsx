import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Chart } from './Chart';
import type { WaterfallChartModel } from './types';

const WALLET: WaterfallChartModel = {
  kind: 'waterfall',
  steps: [
    { key: 'bounty', label: 'Bounties', delta: 1.4e9, text: '+1.40B' },
    { key: 'buys', label: 'Market buys', delta: -0.88e9, text: '-880M' },
  ],
  end: { label: 'Net', value: 0.52e9, text: '+520M' },
  note: 'Wallet, last 30 days',
  summary: 'Wallet net +520M.',
};

const bars = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[data-bar]')].map(
    (el) => `${el.dataset.bar}:${el.dataset.kind}`
  );

describe('Waterfall', () => {
  it('draws each step and the net, with the summary for screen readers', () => {
    const { container, getByText } = render(<Chart model={WALLET} size="L" />);
    expect(bars(container)).toEqual(['bounty:up', 'buys:down', 'end:total']);
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(getByText('Wallet net +520M.').className).toContain('sr-only');
    expect(getByText('Market buys')).toBeTruthy();
    expect(getByText('+1.40B')).toBeTruthy();
  });

  it('colours gains and losses with the ISK tokens and joins the bars', () => {
    const { container } = render(<Chart model={WALLET} size="L" />);
    const fill = (key: string) =>
      (container.querySelector(`[data-bar="${key}"] > i`) as HTMLElement).style.backgroundColor;
    expect(fill('bounty')).toBe('var(--color-isk-pos)');
    expect(fill('buys')).toBe('var(--color-isk-neg)');
    expect(fill('end')).toBe('var(--color-text-dim)');
    expect(container.querySelectorAll('[data-part="connector"]')).toHaveLength(2);
  });

  it('draws every step it is given, folding none of them', () => {
    const steps = Array.from({ length: 11 }, (_, i) => ({
      key: `s${i}`,
      label: `Source ${i}`,
      delta: (11 - i) * 1e6,
      text: '',
    }));
    const { container } = render(<Chart model={{ ...WALLET, steps }} size="F" />);
    expect(container.querySelectorAll('[data-bar]')).toHaveLength(12);
    expect(container.querySelector('[data-bar="s10"]')).not.toBeNull();
  });

  it('draws a balance bridge from a cut axis, marking the break and naming the baseline', () => {
    const bridge: WaterfallChartModel = {
      ...WALLET,
      start: { label: 'Start', value: 2.8e9, text: '2.80B' },
      end: { label: 'Now', value: 3.32e9, text: '3.32B' },
      baseline: { value: 2.4e9, text: 'from 2.40B' },
    };
    const { container, getByText } = render(<Chart model={bridge} size="L" />);
    expect(bars(container)).toEqual(['start:total', 'bounty:up', 'buys:down', 'end:total']);
    expect(getByText('from 2.40B').dataset.part).toBe('baseline');
    const breaks = [...container.querySelectorAll('[data-part="break"]')].map(
      (el) => (el.closest('[data-bar]') as HTMLElement).dataset.bar
    );
    expect(breaks).toEqual(['start', 'end']);
    expect(container.querySelectorAll('[data-part="connector"]')).toHaveLength(3);
  });

  it('marks no break and no baseline when the axis starts at zero', () => {
    const { container } = render(<Chart model={WALLET} size="L" />);
    expect(container.querySelector('[data-part="break"]')).toBeNull();
    expect(container.querySelector('[data-part="baseline"]')).toBeNull();
  });
});
