import type { Meta, StoryObj } from '@storybook/react-vite';
import { FLEET_SHELL } from './fleetOpsShell';
import { fireEvent, within } from 'storybook/test';
import { FleetOpDetail } from './fleetOpsDetailParts';

const summary = (story: string) => ({ docs: { description: { story: `@summary ${story}` } } });

const meta = {
  title: 'mockups/FleetOpsDetail',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    shell: FLEET_SHELL,
    docs: {
      description: {
        component:
          'New components in this mockup: TrackingStatusChip, ServerTrackingSwitch, AttendanceTimeline, WaitlistBoard, PublicCheckCard, DoctrineShipList, DoctrineMark, RosterFilters, StatCallouts.',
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

export const SignUpsNoWaitlist: Story = {
  render: () => <FleetOpDetail initialTab="signups" noWaitlist />,
  parameters: summary('Nobody waiting: no waitlist box, and the count is sign-ups only.'),
};

export const PublicCheck: Story = {
  render: () => <FleetOpDetail initialTab="signups" waitlist="checks" />,
  parameters: summary('Public checks popover open on a flagged pilot.'),
};

export const PublicCheckPhone: Story = { ...PublicCheck, ...phone };

export const InvitePermission: Story = {
  render: () => <FleetOpDetail initialTab="signups" waitlist="needs-invite" />,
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

export const Summary: Story = {
  render: () => <FleetOpDetail initialTab="summary" ended />,
  parameters: summary('After the op: figures, payout, SRP claims.'),
};

export const SummaryPhone: Story = { ...Summary, ...phone };

export const AttendanceMember: Story = {
  render: () => <FleetOpDetail initialTab="attendance" notBoss />,
  parameters: summary('A fleet member sees who is in the fleet.'),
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
  parameters: summary(
    'The viewer is not fleet boss. No warning box; the details list names the boss.'
  ),
};

export const NotFleetBossPhone: Story = { ...NotFleetBoss, ...phone };

export const ReadPermission: Story = {
  render: () => <FleetOpDetail needsRead />,
  parameters: summary('Prompt for the Permission to read the fleet.'),
};

export const ReadPermissionPhone: Story = { ...ReadPermission, ...phone };
