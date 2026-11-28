import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SearchSelect } from './SearchSelect';

const REGIONS = [
  { id: 10000002, name: 'The Forge' },
  { id: 10000043, name: 'Domain' },
  { id: 10000032, name: 'Sinq Laison' },
  { id: 10000030, name: 'Heimatar' },
];

const meta = {
  title: 'ui/SearchSelect',
  component: SearchSelect,
  tags: ['autodocs'],
  args: {
    options: REGIONS,
    value: null,
    onChange: () => {},
    allLabel: 'All regions',
    searchPlaceholder: 'Search regions…',
    noResultsLabel: 'No matching regions',
    'aria-label': 'From region',
    className: 'w-44',
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return <SearchSelect {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof SearchSelect>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary A type-to-filter region picker with an "All regions" row on top. */
export const Default: Story = {};

/** @summary A pinned shortcut row above the list that resolves to one region (open the picker to see it). */
export const WithShortcut: Story = {
  args: { shortcut: { label: 'From my region', onSelect: () => 10000002 } },
};

/** @summary The shortcut disabled, with the reason drawn under it. */
export const ShortcutDisabledWithNote: Story = {
  args: {
    shortcut: {
      label: 'From my region',
      disabled: true,
      note: 'Your current location is unavailable',
      onSelect: () => null,
    },
  },
};

/** @summary Options with a `group` are headed by it, groups in the order given, names sorted within. */
export const Grouped: Story = {
  args: {
    options: [
      { id: 10000002, name: 'The Forge', group: 'Caldari' },
      { id: 10000016, name: 'Lonetrek', group: 'Caldari' },
      { id: 10000043, name: 'Domain', group: 'Amarr' },
      { id: 10000052, name: 'Kador', group: 'Amarr' },
    ],
    allLabel: undefined,
    placeholder: 'Pick a region…',
  },
};
