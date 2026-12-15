import type { Meta, StoryObj } from '@storybook/react-vite';
import { FleetPalette } from './fleetShellPaletteParts';

const meta = {
  title: 'mockups/FleetShellPalette',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    docs: { description: { component: 'New components in this mockup: FleetOpsPaletteGroup.' } },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const SearchFleet: Story = {
  parameters: {
    docs: {
      description: {
        story:
          '@summary Typing fleet lists the pages, both new commands and live then planned ops.',
      },
    },
  },
  render: () => <FleetPalette initialQuery="fleet" />,
};

export const SearchByTitle: Story = {
  parameters: {
    docs: { description: { story: '@summary An op is found by words from its title.' } },
  },
  render: () => <FleetPalette initialQuery="roam" />,
};

export const SearchFleetPhone: Story = {
  ...SearchFleet,
  globals: { viewport: { value: 'phone390', isRotated: false } },
};
