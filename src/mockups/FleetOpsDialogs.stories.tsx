import { MANY_FITS } from './fleetOpsFixtures';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FLEET_SHELL } from './fleetOpsShell';
import { FleetOpsList } from './fleetOpsListParts';
import { OpDialog, SignUpDialog, TrackDialog, XUpDialog } from './fleetOpsDialogParts';

const summary = (story: string) => ({ docs: { description: { story: `@summary ${story}` } } });

const meta = {
  title: 'mockups/FleetOpsDialogs',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    shell: FLEET_SHELL,
    docs: {
      description: {
        component:
          'New components in this mockup: AudiencePicker, TrackingWhereChoice, DualZoneTimeField, DoctrineFitPicker, FitPicker.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const phone = { globals: { viewport: { value: 'mobile1', isRotated: false } } } as const;

export const Create: Story = {
  render: () => (
    <>
      <FleetOpsList />
      <OpDialog />
    </>
  ),
  parameters: summary('New op: type, start time in either zone, allowed ships, pilot limit.'),
};

export const CreatePhone: Story = { ...Create, ...phone };

export const Edit: Story = {
  render: () => (
    <>
      <FleetOpsList initialTab="live" />
      <OpDialog edit />
    </>
  ),
  parameters: summary('Editing a live op.'),
};

export const SignUp: Story = {
  render: () => (
    <>
      <FleetOpsList />
      <SignUpDialog />
    </>
  ),
  parameters: summary('Pilot signs up before the op.'),
};

export const SignUpPhone: Story = { ...SignUp, ...phone };

export const CreateMining: Story = {
  render: () => (
    <>
      <FleetOpsList />
      <OpDialog type="mining" />
    </>
  ),
  parameters: summary('A mining op has mining roles.'),
};

export const XUp: Story = {
  render: () => (
    <>
      <FleetOpsList initialTab="live" />
      <XUpDialog />
    </>
  ),
  parameters: summary('Join the waitlist with a doctrine fit; see what you can fly.'),
};

export const XUpSaved: Story = {
  render: () => (
    <>
      <FleetOpsList initialTab="live" />
      <XUpDialog initialSource="saved" />
    </>
  ),
  parameters: summary('Joining the waitlist with a saved fitting.'),
};

export const XUpPaste: Story = {
  render: () => (
    <>
      <FleetOpsList initialTab="live" />
      <XUpDialog initialSource="paste" />
    </>
  ),
  parameters: summary('Joining the waitlist with a pasted fit.'),
};

export const XUpPhone: Story = { ...XUp, ...phone };

export const Track: Story = {
  render: () => (
    <>
      <FleetOpsList initialTab="live" />
      <TrackDialog />
    </>
  ),
  parameters: summary('Start tracking: in this tab (default) or on our server.'),
};

export const TrackPhone: Story = { ...Track, ...phone };

export const TrackServer: Story = {
  render: () => (
    <>
      <FleetOpsList initialTab="live" />
      <TrackDialog initialWhere="server" />
    </>
  ),
  parameters: summary('Server tracking asks for the fleet-read grant.'),
};

export const TrackUnplanned: Story = {
  render: () => (
    <>
      <FleetOpsList />
      <TrackDialog unplanned />
    </>
  ),
  parameters: summary('Start tracking with nothing planned: a Private op.'),
};

export const XUpFiftyFits: Story = {
  render: () => (
    <>
      <FleetOpsList />
      <XUpDialog fits={MANY_FITS} />
    </>
  ),
  parameters: summary('Fifty doctrine fits: search by ship, fit name or role.'),
};

export const CreateFiftyFits: Story = {
  render: () => (
    <>
      <FleetOpsList />
      <OpDialog fits={MANY_FITS} />
    </>
  ),
  parameters: summary('Picking from fifty doctrine fits while creating an op.'),
};
