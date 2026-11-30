import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Bullet } from './Bullet';
import { Chart } from './Chart';
import type { BulletChartModel, BulletRow } from './types';

const row = (over: Partial<BulletRow> = {}): BulletRow => ({
  key: 'athanor',
  label: 'Efa - Athanor',
  value: 15,
  max: 30,
  target: 7.5,
  color: 'accent',
  text: '15d',
  ...over,
});

const model = (rows: BulletRow[]): BulletChartModel => ({
  kind: 'bullet',
  rows,
  summary: 'Athanor has 15 days of fuel.',
});

const part = (root: ParentNode, name: string) =>
  root.querySelector<HTMLElement>(`[data-part="${name}"]`);

describe('Bullet', () => {
  it('fills the bar to the value and places the target tick on the 0..max scale', () => {
    const { container } = render(<Bullet model={model([row()])} maxRows={6} />);
    expect(part(container, 'bar')?.style.width).toBe('50%');
    expect(part(container, 'target')?.style.left).toBe('25%');
  });

  it('clamps value and target into 0..max', () => {
    const { container } = render(
      <Bullet
        model={model([
          row({ key: 'over', value: 45, target: 40 }),
          row({ key: 'under', value: -3, target: -1 }),
        ])}
        maxRows={6}
      />
    );
    const over = container.querySelector('[data-row="over"]')!;
    const under = container.querySelector('[data-row="under"]')!;
    expect(part(over, 'bar')?.style.width).toBe('100%');
    expect(part(over, 'target')?.style.left).toBe('100%');
    expect(part(under, 'bar')?.style.width).toBe('0%');
    expect(part(under, 'target')?.style.left).toBe('0%');
  });

  it('draws no target tick without a target, and an empty bar for a zero max', () => {
    const { container } = render(
      <Bullet model={model([row({ target: undefined, max: 0 })])} maxRows={6} />
    );
    expect(part(container, 'target')).toBeNull();
    expect(part(container, 'bar')?.style.width).toBe('0%');
  });

  it('paints the bar in the row tone colour', () => {
    const { container } = render(<Bullet model={model([row({ color: 'warning' })])} maxRows={6} />);
    expect(part(container, 'bar')?.style.backgroundColor).toBe('var(--color-warning)');
  });

  it('lays one row out as label and text above the bar', () => {
    const { container, getByText } = render(<Bullet model={model([row()])} maxRows={6} />);
    expect(container.querySelector('[data-layout="single"]')).not.toBeNull();
    expect(getByText('Efa - Athanor')).toBeTruthy();
    expect(getByText('15d')).toBeTruthy();
  });

  it('lays several rows out as label, bar and text, capped at maxRows', () => {
    const rows = ['a', 'b', 'c', 'd'].map((key) => row({ key, label: key, text: `${key}d` }));
    const { container } = render(<Bullet model={model(rows)} maxRows={3} />);
    expect(container.querySelector('[data-layout="rows"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-row]')).toHaveLength(3);
  });

  it('renders through Chart with the drawing hidden and the summary as text', () => {
    const { container, getByText } = render(<Chart model={model([row()])} size="M" />);
    expect(container.querySelector('[data-layout]')?.getAttribute('aria-hidden')).toBe('true');
    expect(getByText('Athanor has 15 days of fuel.').className).toContain('sr-only');
  });
});
