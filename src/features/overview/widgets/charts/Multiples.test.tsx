import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Chart } from './Chart';
import type { MultiplesChartModel } from './types';

const model: MultiplesChartModel = {
  kind: 'multiples',
  panels: [
    {
      key: 'efa',
      title: 'Efa IV',
      rows: [
        { key: 'program', label: 'Extractor', value: 3, max: 6, color: 'warning', text: '3h' },
        {
          key: 'storage',
          label: 'Storage',
          value: 0.25,
          max: 1,
          target: 0.9,
          color: 'neutral',
          text: '25%',
        },
      ],
    },
    { key: 'kador', title: 'Kador III', rows: [] },
  ],
  summary: 'Efa IV storage 25% full.',
};

describe('Multiples', () => {
  it('draws one panel per entry with each bar on its own 0..max scale and its text', () => {
    const { container } = render(<Chart model={model} size="F" />);
    const panels = container.querySelectorAll('[data-panel]');
    expect(panels).toHaveLength(2);
    const storage = panels[0].querySelector('[data-row="storage"]');
    expect(storage?.querySelector<HTMLElement>('[data-part="bar"]')?.style.width).toBe('25%');
    expect(storage?.querySelector<HTMLElement>('[data-part="target"]')?.style.left).toBe('90%');
    expect(storage?.textContent).toContain('25%');
    expect(panels[1].textContent).toBe('Kador III');
  });

  it('tells a screen reader the summary, not the drawing', () => {
    render(<Chart model={model} size="F" />);
    expect(screen.getByText('Efa IV storage 25% full.')).toHaveClass('sr-only');
  });
});
