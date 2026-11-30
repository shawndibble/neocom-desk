import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { Chart } from './Chart';
import type { WaterfallChartModel } from './types';

const WALLET: WaterfallChartModel = {
  kind: 'waterfall',
  start: { label: 'Start', value: 2.1e9, text: '2.10B' },
  steps: [
    { key: 'bounty', label: 'Bounties', delta: 1.4e9, text: '+1.40B' },
    { key: 'buys', label: 'Market buys', delta: -0.88e9, text: '-880M' },
  ],
  end: { label: 'End', value: 2.62e9, text: '2.62B' },
  note: 'Wallet, last 30 days',
  summary: 'Wallet went from 2.10B to 2.62B.',
};

const bars = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[data-bar]')].map(
    (el) => `${el.dataset.bar}:${el.dataset.kind}`
  );

describe('Waterfall', () => {
  it('draws start, each step and end, with the summary for screen readers', () => {
    const { container, getByText } = render(<Chart model={WALLET} size="L" />);
    expect(bars(container)).toEqual(['start:total', 'bounty:up', 'buys:down', 'end:total']);
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(getByText('Wallet went from 2.10B to 2.62B.').className).toContain('sr-only');
    expect(getByText('Market buys')).toBeTruthy();
    expect(getByText('+1.40B')).toBeTruthy();
  });

  it('colours gains and losses with the ISK tokens and joins the bars', () => {
    const { container } = render(<Chart model={WALLET} size="L" />);
    const fill = (key: string) =>
      (container.querySelector(`[data-bar="${key}"] > i`) as HTMLElement).style.backgroundColor;
    expect(fill('bounty')).toBe('var(--color-isk-pos)');
    expect(fill('buys')).toBe('var(--color-isk-neg)');
    expect(fill('start')).toBe('var(--color-text-dim)');
    expect(container.querySelectorAll('[data-part="connector"]')).toHaveLength(3);
  });

  it('folds past eight steps into one step named for the rest', () => {
    const steps = Array.from({ length: 11 }, (_, i) => ({
      key: `s${i}`,
      label: `Source ${i}`,
      delta: (11 - i) * 1e6,
      text: '',
    }));
    const { container, getByText } = render(<Chart model={{ ...WALLET, steps }} size="F" />);
    expect(container.querySelectorAll('[data-bar]')).toHaveLength(10);
    expect(getByText('Other (4)')).toBeTruthy();
    expect(container.querySelector('[data-bar="s10"]')).toBeNull();
  });
});
