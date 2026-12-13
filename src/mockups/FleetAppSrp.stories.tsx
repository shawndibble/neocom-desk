import type { Meta, StoryObj } from '@storybook/react-vite';
import { ClaimDetailWithOp, ClaimFileForm, OfficerQueueWithFlag } from './fleetAppSrpParts';
import { FLEET_SHELL } from './fleetOpsShell';

const meta = {
  title: 'mockups/FleetAppSrp',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    shell: { path: '/srp', scopes: FLEET_SHELL.scopes },
    docs: {
      description: {
        component:
          'New components in this mockup: SrpOpPicker, NotOnTrackedOpFlag, ClaimFleetOpRow.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const PHONE = { globals: { viewport: { value: 'phone390', isRotated: false } } } as const;
const OFFICER = { parameters: { shell: { path: '/corp/srp/queue', scopes: FLEET_SHELL.scopes } } };

export const FileOnOp: Story = {
  parameters: {
    docs: { description: { story: '@summary Filing a claim for a loss inside a tracked op.' } },
  },
  render: () => <ClaimFileForm onOp />,
};
export const FileOnOpPhone: Story = { ...FileOnOp, ...PHONE };
export const FileNotTracked: Story = {
  parameters: {
    docs: { description: { story: '@summary Filing a claim that no tracked op matches.' } },
  },
  render: () => <ClaimFileForm onOp={false} />,
};
export const FileNotTrackedPhone: Story = { ...FileNotTracked, ...PHONE };

export const Queue: Story = {
  parameters: {
    ...OFFICER.parameters,
    docs: {
      description: { story: '@summary Officer queue. The Fleet or FC column links the op.' },
    },
  },
  render: () => <OfficerQueueWithFlag />,
};
export const QueuePhone: Story = { ...Queue, ...PHONE };

export const DetailNotTracked: Story = {
  parameters: {
    ...OFFICER.parameters,
    docs: { description: { story: '@summary Claim detail with no matching op.' } },
  },
  render: () => <ClaimDetailWithOp onOp={false} />,
};
export const DetailNotTrackedPhone: Story = { ...DetailNotTracked, ...PHONE };
export const DetailOnOp: Story = {
  parameters: {
    ...OFFICER.parameters,
    docs: { description: { story: '@summary Claim detail with the op and the time in fleet.' } },
  },
  render: () => <ClaimDetailWithOp onOp />,
};
