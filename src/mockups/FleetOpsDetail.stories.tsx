import type { Meta, StoryObj } from '@storybook/react-vite';
import { FLEET_SHELL } from './fleetOpsShell';
import { fireEvent, within } from 'storybook/test';
import { FleetOpDetail } from './fleetOpsDetailParts';

const summary = (story: string) => ({ docs: { description: { story } } });

const meta = {
  title: 'mockups/FleetOpsDetail',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    shell: FLEET_SHELL,
    docs: {
      description: {
        component:
          'New components in this mockup: TrackingStatusChip, AttendanceTimeline, WaitlistBoard, PublicCheckCard.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const phone = { globals: { viewport: { value: 'mobile1', isRotated: false } } } as const;

export const Overview: Story = {
  render: () => <FleetOpDetail />,
  parameters: summary('Live op, boss view, tracking running.'),
};

export const OverviewPhone: Story = { ...Overview, ...phone };

export const SignUps: Story = {
  render: () => <FleetOpDetail initialTab="signups" />,
  parameters: summary('Who said they will come.'),
};

export const SignUpsPhone: Story = { ...SignUps, ...phone };

export const RosterMenu: Story = {
  render: () => <FleetOpDetail initialTab="signups" />,
  parameters: summary('Right-click menu on a sign-up row.'),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const cell = await body.findByRole('cell', { name: 'Logistics' });
    const box = cell.getBoundingClientRect();
    fireEvent.contextMenu(cell, { clientX: box.left + 16, clientY: box.bottom - 4 });
  },
};

export const Waitlist: Story = {
  render: () => <FleetOpDetail initialTab="waitlist" />,
  parameters: summary('FC waitlist board with Invite.'),
};

export const WaitlistPhone: Story = { ...Waitlist, ...phone };

export const PublicCheck: Story = {
  render: () => <FleetOpDetail initialTab="waitlist" waitlist="checks" />,
  parameters: summary('Public checks popover open on a flagged pilot.'),
};

export const PublicCheckPhone: Story = { ...PublicCheck, ...phone };

export const InvitePermission: Story = {
  render: () => <FleetOpDetail initialTab="waitlist" waitlist="needs-invite" />,
  parameters: summary('Invite needs the write Permission; the mark asks for it.'),
};

export const AttendanceLive: Story = {
  render: () => <FleetOpDetail initialTab="attendance" />,
  parameters: summary('Attendance while the fleet is running.'),
};

export const AttendanceEnded: Story = {
  render: () => <FleetOpDetail initialTab="attendance" ended />,
  parameters: summary('Attendance after the op ended.'),
};

export const AttendancePhone: Story = { ...AttendanceEnded, ...phone };

export const Report: Story = {
  render: () => <FleetOpDetail initialTab="report" ended />,
  parameters: summary('After-action report.'),
};

export const ReportPhone: Story = { ...Report, ...phone };

export const Linked: Story = {
  render: () => <FleetOpDetail initialTab="linked" ended />,
  parameters: summary('Fleet payouts and SRP claims attached to the op.'),
};

export const TrackingOnServer: Story = {
  render: () => <FleetOpDetail tracking="server" />,
  parameters: summary('Tracking runs on our server; the tab can be closed.'),
};

export const TrackingPausedTabClosed: Story = {
  render: () => <FleetOpDetail tracking="paused-tab" />,
  parameters: summary('Tracking paused because the tab was closed.'),
};

export const TrackingPausedBossChanged: Story = {
  render: () => <FleetOpDetail tracking="paused-boss" />,
  parameters: summary('Tracking paused because fleet boss changed.'),
};

export const NotFleetBoss: Story = {
  render: () => <FleetOpDetail notBoss />,
  parameters: summary('The viewer is not fleet boss, so membership cannot be read.'),
};

export const NotFleetBossPhone: Story = { ...NotFleetBoss, ...phone };

export const ReadPermission: Story = {
  render: () => <FleetOpDetail needsRead />,
  parameters: summary('Prompt for the Permission to read the fleet.'),
};

export const ReadPermissionPhone: Story = { ...ReadPermission, ...phone };
