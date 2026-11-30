import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Timeline } from './Timeline';
import type { TimelineChartModel } from './types';

vi.mock('@/lib/useElementWidth', () => ({
  useElementWidth: () => [{ current: null }, 360] as const,
}));

const model: TimelineChartModel = {
  kind: 'timeline',
  axis: { from: 0, to: 100, now: 10 },
  nowLabel: 'Now',
  ticks: [],
  bands: [],
  bandLabel: 'Downtime',
  lanes: [
    {
      key: 'pops',
      label: 'Shared moon pops',
      detail: '2 ready',
      color: 'sharedMoonPop',
      rows: 2,
      marks: [
        { key: 'wide', atMs: 60, startMs: 0, label: 'Ichoriya - Athanor', row: 0 },
        { key: 'thin', atMs: 3, startMs: 0, label: 'Efa V - Athanor', row: 1 },
      ],
    },
  ],
  summary: 'Two pops.',
};

describe('Timeline in a narrow card', () => {
  it('puts the lane name and note on a line of its own above the bars', () => {
    const { container } = render(<Timeline model={model} />);
    expect(container.querySelector('[data-layout="stacked"]')).not.toBeNull();
    const lane = container.querySelector<HTMLElement>('[data-lane]');
    expect(lane?.textContent).toContain('Shared moon pops');
    expect(lane?.textContent).toContain(' · 2 ready');
    expect(lane?.style.height).toBe('3.75rem');
  });

  it('names a wide bar and leaves a sliver unnamed', () => {
    const { container } = render(<Timeline model={model} />);
    const bars = [...container.querySelectorAll('[data-mark="bar"]')].map((bar) => bar.textContent);
    expect(bars).toEqual(['Ichoriya - Athanor', '']);
  });
});
