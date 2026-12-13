import type { Meta, StoryObj } from '@storybook/react-vite';
import { FleetAlertFeed, FleetAlertSettings } from './fleetAppAlertsParts';
import { FLEET_SHELL } from './fleetOpsShell';

const meta = {
  title: 'mockups/FleetAppAlerts',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    shell: { path: '/alerts', scopes: FLEET_SHELL.scopes },
    docs: {
      description: {
        component: 'New components in this mockup: FleetOpAlertEvents, FleetOpAlertEntries.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const PHONE = { globals: { viewport: { value: 'phone390', isRotated: false } } } as const;

export const Settings: Story = {
  parameters: {
    shell: { path: '/settings/notifications', scopes: FLEET_SHELL.scopes },
    docs: { description: { story: '@summary Fleet ops topic in alert settings.' } },
  },
  render: () => <FleetAlertSettings />,
};
export const SettingsPhone: Story = { ...Settings, ...PHONE };

export const Feed: Story = {
  parameters: {
    docs: {
      description: {
        story:
          '@summary Fleet op entries in the alerts panel. The eyebrow reads In-game calendar because the mock borrows that event.',
      },
    },
  },
  render: () => <FleetAlertFeed />,
};
export const FeedPhone: Story = { ...Feed, ...PHONE };
