import type { Meta, StoryObj } from '@storybook/react-vite';
import { CHARACTER_SUBJECT } from './fleetShellShowInfoFixtures';
import { FleetShowInfo } from './fleetShellShowInfoParts';

const meta = {
  title: 'mockups/FleetShellShowInfo',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component: 'New components in this mockup: FleetInteractionKind, InviteToFleetAction.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Interactions: Story = {
  parameters: {
    docs: {
      description: {
        story:
          '@summary Fleet ops become one more kind in the Interactions tab. No new tab, no new buttons.',
      },
    },
  },
  render: () => <FleetShowInfo subject={CHARACTER_SUBJECT} initialTab="interactions" />,
};

export const InteractionsPhone: Story = {
  ...Interactions,
  globals: { viewport: { value: 'phone390', isRotated: false } },
};

export const WhileYouAreBoss: Story = {
  parameters: {
    docs: {
      description: {
        story: '@summary While you are fleet boss, one icon beside the title invites them.',
      },
    },
  },
  render: () => <FleetShowInfo subject={CHARACTER_SUBJECT} initialTab="character" boss />,
};
