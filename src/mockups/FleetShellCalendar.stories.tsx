import type { Meta, StoryObj } from '@storybook/react-vite';
import { FleetCalendar } from './fleetShellCalendarParts';

const meta = {
  title: 'mockups/FleetShellCalendar',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: { component: 'New components in this mockup: FleetOpKind, FleetOpRailRow.' },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Month: Story = {
  parameters: {
    docs: {
      description: {
        story:
          '@summary Fleet ops on the month map and Coming Up rail. An op linked to an in-game event is one row with both glyphs and the RSVP state; the event has no row of its own and follows the Fleet op filter. Corp town hall is an unlinked event.',
      },
    },
  },
  render: () => <FleetCalendar />,
};

export const KindFilter: Story = {
  parameters: {
    docs: { description: { story: '@summary The kind filter menu with a Fleet op row.' } },
  },
  render: () => <FleetCalendar filterOpen />,
};

export const DayTickerPhone: Story = {
  globals: { viewport: { value: 'phone390', isRotated: false } },
  parameters: {
    docs: { description: { story: '@summary Fleet ops in the phone day ticker and rail.' } },
  },
  render: () => <FleetCalendar phone />,
};
