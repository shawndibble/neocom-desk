import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { securityStatusColor } from '@/engine/securityStatus';
import { Chart } from './Chart';
import { RouteChart } from './RouteChart';
import type { RouteChartModel, RouteSystem } from './types';

const sys = (name: string, security: number | null, over: Partial<RouteSystem> = {}) => ({
  key: name,
  name,
  security,
  ...over,
});

const ROUTE: RouteSystem[] = [
  sys('Amarr', 1),
  sys('Ashab', 0.6),
  sys('Tama', 0.3, { kills: 9, flag: 'Gate camp' }),
  sys('Kedama', 0.4, { kills: 3 }),
  sys('Unknown', null),
  sys('Jita', 0.9),
];

const model = (over: Partial<RouteChartModel> = {}): RouteChartModel => ({
  kind: 'route',
  systems: ROUTE,
  showKills: false,
  labels: 'ends',
  summary: 'Amarr to Jita, 5 jumps; gate camp in Tama.',
  ...over,
});

const hex = (color: string) => {
  const probe = document.createElement('i');
  probe.style.backgroundColor = color;
  return probe.style.backgroundColor;
};

describe('RouteChart', () => {
  it('draws one pip per system in the security colour, an unknown one as a plain line', () => {
    const { container } = render(<RouteChart model={model()} />);
    const pips = container.querySelectorAll<HTMLElement>('[data-pip]');
    expect(pips).toHaveLength(6);
    expect(pips[2].style.backgroundColor).toBe(hex(securityStatusColor(0.3)));
    expect(pips[4].style.backgroundColor).toBe('');
    expect(pips[4].className).toContain('bg-line');
  });

  it('names only the endpoints in ends mode', () => {
    const { container } = render(<RouteChart model={model()} />);
    const labels = [...container.querySelectorAll('[data-label]')].map((el) => el.textContent);
    expect(labels).toEqual(['Amarr', 'Jita']);
  });

  it('adds low-sec and flagged names in danger mode', () => {
    const { container } = render(<RouteChart model={model({ labels: 'danger' })} />);
    const labels = [...container.querySelectorAll('[data-label]')].map((el) => el.textContent);
    expect(labels).toEqual(['Amarr', 'Tama', 'Kedama', 'Jita']);
  });

  it('marks flagged systems above the strip and tints their name', () => {
    const { container } = render(<RouteChart model={model({ labels: 'danger' })} />);
    expect(container.querySelectorAll('[data-flag]')).toHaveLength(1);
    expect(container.querySelector('[data-label="2"]')?.className).toContain('text-warning');
  });

  it('draws kill bars only when asked, scaled on the shared max', () => {
    const hidden = render(<RouteChart model={model()} />);
    expect(hidden.container.querySelector('[data-kill]')).toBeNull();
    const { container } = render(
      <RouteChart model={model({ showKills: true, killsLabel: 'Kills, last hour' })} />
    );
    const bars = [...container.querySelectorAll<HTMLElement>('[data-kill]')];
    expect(bars.map((bar) => bar.style.height)).toEqual(['100%', `${(3 / 9) * 100}%`]);
    expect(container.textContent).toContain('Kills, last hour');
  });

  it('angles names in all mode on a long route, below the pips', () => {
    const long = Array.from({ length: 30 }, (_, i) => sys(`System ${i}`, 0.5));
    const { container } = render(<RouteChart model={model({ systems: long, labels: 'all' })} />);
    expect(container.querySelector('[data-orientation="angled"]')).not.toBeNull();
  });

  it('draws every name, both orientations and the kills caption at the one 12px label size', () => {
    const long = Array.from({ length: 30 }, (_, i) => sys(`System ${i}`, 0.5));
    for (const over of [
      { labels: 'danger' as const, showKills: true, killsLabel: 'Kills' },
      { systems: long, labels: 'all' as const },
    ]) {
      const { container } = render(<RouteChart model={model(over)} />);
      expect((container.firstChild as HTMLElement).className).toContain('text-xs');
      expect(container.innerHTML).not.toContain('0.6875rem');
    }
  });

  it('switches to a continuous bar on a route too long for separate pips', () => {
    const long = Array.from({ length: 200 }, (_, i) => sys(`S${i}`, -0.4));
    const { container } = render(<RouteChart model={model({ systems: long })} />);
    expect(container.querySelector('[data-continuous]')).not.toBeNull();
  });

  it('renders through Chart with the summary for screen readers and the drawing hidden', () => {
    const { container, getByText } = render(<Chart model={model()} size="M" />);
    expect(getByText('Amarr to Jita, 5 jumps; gate camp in Tama.').className).toContain('sr-only');
    expect(container.querySelector('[data-pip]')?.closest('[aria-hidden="true"]')).not.toBeNull();
  });
});
