import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  CommunityOpsTab,
  FleetPayoutFromOpDialog,
  PayoutDetailFromOp,
} from './fleetAppCommunityParts';
import { FLEET_SHELL } from './fleetOpsShell';

const meta = {
  title: 'mockups/FleetAppCommunity',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    shell: { path: '/communities', scopes: FLEET_SHELL.scopes },
    docs: {
      description: {
        component:
          'New components in this mockup: CommunityFleetOpsTab, PayoutPilotSource, WeightByMinutes, PayoutFromOpLine.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const PHONE = { globals: { viewport: { value: 'phone390', isRotated: false } } } as const;

export const OpsTab: Story = {
  parameters: { docs: { description: { story: '@summary Fleet ops tab of a Community.' } } },
  render: () => <CommunityOpsTab />,
};
export const OpsTabPhone: Story = { ...OpsTab, ...PHONE };
export const OpsTabEmpty: Story = {
  parameters: { docs: { description: { story: '@summary Community with no fleet op yet.' } } },
  render: () => <CommunityOpsTab empty />,
};

export const PayoutFromOp: Story = {
  parameters: {
    docs: {
      description: { story: '@summary Fleet Payout with pilots and minutes taken from an op.' },
    },
  },
  render: () => <FleetPayoutFromOpDialog />,
};
export const PayoutFromOpPhone: Story = { ...PayoutFromOp, ...PHONE };
export const PayoutImportFromFleet: Story = {
  parameters: {
    docs: {
      description: { story: '@summary Fleet Payout with pilots read from the current fleet.' },
    },
  },
  render: () => <FleetPayoutFromOpDialog initialSource="fleet" />,
};

export const PayoutDetail: Story = {
  parameters: { docs: { description: { story: '@summary A payout that links back to its op.' } } },
  render: () => <PayoutDetailFromOp />,
};
export const PayoutDetailPhone: Story = { ...PayoutDetail, ...PHONE };
