import type { Meta, StoryObj } from '@storybook/react-vite';
import { CommunityOpsTab, SplitPayoutDialog, PayoutDetailFromOp } from './fleetAppCommunityParts';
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
          'New components in this mockup: CommunityFleetOpsTab, SplitPayoutFromOp, PayoutFromOpLine.',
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

export const SplitPayout: Story = {
  parameters: {
    docs: {
      description: { story: '@summary One press from the op summary; only the ISK is typed.' },
    },
  },
  render: () => <SplitPayoutDialog />,
};
export const SplitPayoutPhone: Story = { ...SplitPayout, ...PHONE };

export const PayoutDetail: Story = {
  parameters: { docs: { description: { story: '@summary A payout that links back to its op.' } } },
  render: () => <PayoutDetailFromOp />,
};
export const PayoutDetailPhone: Story = { ...PayoutDetail, ...PHONE };
