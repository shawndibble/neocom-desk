import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  DeleteDataWithAttendance,
  FleetFaqEntry,
  FleetPermissionRows,
} from './fleetAppSettingsParts';
import { FLEET_SHELL } from './fleetOpsShell';

const meta = {
  title: 'mockups/FleetAppSettings',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    shell: { path: '/settings/permissions', scopes: FLEET_SHELL.scopes },
    docs: {
      description: {
        component:
          'New components in this mockup: FleetReadPermissionRow, FleetInvitePermissionRow, FleetOpStoreGroup, AttendanceDeleteChoice.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const PHONE = { globals: { viewport: { value: 'phone390', isRotated: false } } } as const;

export const Permissions: Story = {
  parameters: { docs: { description: { story: '@summary Two Permissions for fleet ops.' } } },
  render: () => <FleetPermissionRows />,
};
export const PermissionsPhone: Story = { ...Permissions, ...PHONE };

export const Faq: Story = {
  parameters: {
    shell: { path: '/settings/faq', scopes: FLEET_SHELL.scopes },
    docs: { description: { story: '@summary What fleet ops store, in the FAQ.' } },
  },
  render: () => <FleetFaqEntry />,
};
export const FaqPhone: Story = { ...Faq, ...PHONE };

export const DeleteData: Story = {
  parameters: {
    docs: { description: { story: '@summary Delete all data asks what to do with attendance.' } },
  },
  render: () => <DeleteDataWithAttendance />,
};
export const DeleteDataPhone: Story = { ...DeleteData, ...PHONE };
