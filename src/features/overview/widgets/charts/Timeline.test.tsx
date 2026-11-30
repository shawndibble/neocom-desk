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

it('leaves a moment that opens a bar on its row unlabelled, the bar’s name carrying it', () => {
  const lane = model.lanes[0]!;
  const opened: TimelineChartModel = {
    ...model,
    lanes: [
      {
        ...lane,
        marks: [
          { key: 'arrives', atMs: 20, label: 'Chunk arrives', row: 0 },
          { key: 'minable', atMs: 90, startMs: 20, label: 'Minable', row: 0 },
          { key: 'later', atMs: 50, label: 'Chunk arrives', row: 1 },
        ],
      },
    ],
  };
  const { container } = render(<Timeline model={opened} />);
  const moments = [...container.querySelectorAll('[data-mark="moment"]')].map(
    (mark) => mark.textContent
  );
  expect(moments).toEqual(['', 'Chunk arrives']);
});
