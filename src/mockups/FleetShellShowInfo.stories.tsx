import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ALLIANCE_SUBJECT,
  CHARACTER_SUBJECT,
  CORPORATION_SUBJECT,
  HIDDEN_SUBJECT,
} from './fleetShellShowInfoFixtures';
import { FleetShowInfo } from './fleetShellShowInfoParts';

const meta = {
  title: 'mockups/FleetShellShowInfo',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component: 'New components in this mockup: FleetOpsInfoTab, FleetPilotInfoActions.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Character: Story = {
  parameters: {
    docs: {
      description: {
        story:
          '@summary Ops the viewer and this pilot were both seen in. Invite to fleet and Add to a fleet op sit here because Contacts and Pilot Lookup rows have no menu.',
      },
    },
  },
  render: () => <FleetShowInfo subject={CHARACTER_SUBJECT} initialTab="fleets" />,
};

export const CharacterPhone: Story = {
  ...Character,
  globals: { viewport: { value: 'phone390', isRotated: false } },
};

export const Corporation: Story = {
  parameters: {
    docs: {
      description: {
        story: '@summary Ops open to a corporation, for a viewer in that audience. No pilot names.',
      },
    },
  },
  render: () => <FleetShowInfo subject={CORPORATION_SUBJECT} initialTab="fleets" />,
};

export const Alliance: Story = {
  parameters: {
    docs: { description: { story: '@summary Ops open to an alliance the viewer is in.' } },
  },
  render: () => <FleetShowInfo subject={ALLIANCE_SUBJECT} initialTab="fleets" />,
};

export const HiddenFromViewer: Story = {
  parameters: {
    docs: {
      description: {
        story:
          '@summary A viewer who shares no visible op gets no Fleet ops tab and no hint that one exists.',
      },
    },
  },
  render: () => <FleetShowInfo subject={HIDDEN_SUBJECT} initialTab="character" />,
};
