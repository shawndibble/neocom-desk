import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { LegendFilterActions, LegendToggle, type LegendFilter } from './LegendFilter';

const ENTRIES = [
  { key: 'average', label: 'Average Price', color: 'var(--color-accent)' },
  { key: 'volume', label: 'Volume', color: 'var(--color-line-bright)' },
  { key: 'orderCount', label: 'Orders', color: 'var(--color-series-order-count)' },
];

function Legend({ initiallyHidden }: { initiallyHidden: readonly string[] }) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set(initiallyHidden));
  const filter: LegendFilter = { hidden, onHiddenChange: setHidden };
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[0.6875rem] text-text-dim">
      {ENTRIES.map(({ key, label, color }) => (
        <LegendToggle key={key} filterKey={key} filter={filter}>
          <span
            aria-hidden
            className="inline-block size-2.5"
            style={hidden.has(key) ? { border: `2px solid ${color}` } : { background: color }}
          />
          {label}
        </LegendToggle>
      ))}
      <LegendFilterActions keys={ENTRIES.map((e) => e.key)} filter={filter} className="ml-auto" />
    </div>
  );
}

const meta = {
  title: 'ui/LegendFilter',
  component: Legend,
  tags: ['autodocs'],
  args: { initiallyHidden: [] },
} satisfies Meta<typeof Legend>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary Every entry shown: `LegendToggle` per entry, Show all disabled. */
export const AllShown: Story = {};

/** @summary A hidden entry stays at half opacity with its swatch hollowed, one click back. */
export const OneHidden: Story = { args: { initiallyHidden: ['volume'] } };
