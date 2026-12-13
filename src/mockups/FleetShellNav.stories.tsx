import type { Meta, StoryObj } from '@storybook/react-vite';
import { MoreSheetWithFleets, RailWithFleets } from './fleetShellNavParts';

const meta = {
  title: 'mockups/FleetShellNav',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    docs: { description: { component: 'New components in this mockup: FleetsNavEntry.' } },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Rail: Story = {
  parameters: {
    docs: {
      description: {
        story:
          '@summary Fleets in the left rail, Social group after Calendar. Social has no corp role gate, so pilots without a corp see it.',
      },
    },
  },
  render: () => <RailWithFleets />,
};

export const MoreSheetPhone: Story = {
  globals: { viewport: { value: 'phone390', isRotated: false } },
  parameters: {
    docs: {
      description: {
        story:
          '@summary Fleets as a tile in the phone More sheet. Only the Fleets tile in the outlined Social section is new.',
      },
    },
  },
  render: () => <MoreSheetWithFleets />,
};
