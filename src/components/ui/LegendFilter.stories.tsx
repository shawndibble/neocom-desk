import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { LegendFilterActions, LegendToggle, type LegendFilter } from './LegendFilter';

const ENTRIES = [
  { key: 'average', label: 'Average Price' },
  { key: 'volume', label: 'Volume' },
  { key: 'orderCount', label: 'Orders' },
];

const meta = {
  title: 'ui/LegendFilter',
  component: LegendToggle,
  tags: ['autodocs'],
  args: {
    filterKey: 'volume',
    filter: { hidden: new Set<string>(), onHiddenChange: () => {} },
    children: 'Volume',
  },
  render: function Render(args) {
    const [hidden, setHidden] = useState<ReadonlySet<string>>(args.filter.hidden);
    const filter: LegendFilter = { hidden, onHiddenChange: setHidden };
    return (
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[0.6875rem] text-text-dim">
        {ENTRIES.map(({ key, label }) => (
          <LegendToggle key={key} filterKey={key} filter={filter}>
            {label}
          </LegendToggle>
        ))}
        <LegendFilterActions keys={ENTRIES.map((e) => e.key)} filter={filter} className="ml-auto" />
      </div>
    );
  },
} satisfies Meta<typeof LegendToggle>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary Every entry shown; Show all is disabled. */
export const AllShown: Story = {};

/** @summary A hidden entry stays in the legend at half opacity, one click back. */
export const OneHidden: Story = {
  args: { filter: { hidden: new Set(['volume']), onHiddenChange: () => {} } },
};
