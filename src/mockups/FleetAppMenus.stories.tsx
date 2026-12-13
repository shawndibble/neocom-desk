import type { Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';
import {
  CalendarEventFleetOp,
  CommunityMembersMenu,
  ContactsWithNotes,
  CorpMembersMenu,
  StandingNoteDialog,
} from './fleetAppMenusParts';
import { FLEET_SHELL } from './fleetOpsShell';

const meta = {
  title: 'mockups/FleetAppMenus',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    shell: { path: '/corp/members', scopes: FLEET_SHELL.scopes },
    docs: {
      description: {
        component:
          'New components in this mockup: FleetPilotMenuItems, CalendarEventFleetOp. Only rows that already have a menu gain items. Contacts and Pilot Lookup rows have no menu today and get none: Invite to fleet and Add to a fleet op are in the Show Info window (FleetShellShowInfo). Calendar rows get no menu: the row opens the event dialog, which carries both actions.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const PHONE = { globals: { viewport: { value: 'phone390', isRotated: false } } } as const;

const openMenu =
  (name: string): Story['play'] =>
  async ({ canvasElement }) => {
    const buttons = await within(canvasElement).findAllByRole(
      'button',
      { name: `More actions for ${name}` },
      { timeout: 8000 }
    );
    await userEvent.click(buttons[0]!);
  };

export const CorpMembers: Story = {
  parameters: {
    docs: { description: { story: '@summary Fleet items in the existing Members row menu.' } },
  },
  render: () => <CorpMembersMenu />,
  play: openMenu('Mira Teskanen'),
};
export const CorpMembersPhone: Story = { ...CorpMembers, ...PHONE };

export const CommunityMembers: Story = {
  parameters: {
    shell: { path: '/communities', scopes: FLEET_SHELL.scopes },
    docs: { description: { story: '@summary Fleet items in the admin row menu of a Community.' } },
  },
  render: () => <CommunityMembersMenu />,
  play: openMenu('Mira Teskanen'),
};
export const CommunityMembersPhone: Story = { ...CommunityMembers, ...PHONE };

export const CalendarEventDialog: Story = {
  parameters: {
    shell: { path: '/calendar', scopes: FLEET_SHELL.scopes },
    docs: {
      description: {
        story: '@summary The event dialog is where a calendar event becomes a fleet op.',
      },
    },
  },
  render: () => <CalendarEventFleetOp />,
};

export const StandingAndNote: Story = {
  parameters: {
    docs: {
      description: { story: '@summary Set a pilot standing and keep a note from any fleet row.' },
    },
  },
  render: () => <StandingNoteDialog />,
};

export const ContactNotes: Story = {
  parameters: {
    shell: { path: '/contacts', scopes: FLEET_SHELL.scopes },
    docs: { description: { story: '@summary The note shows on Contacts beside the standing.' } },
  },
  render: () => <ContactsWithNotes />,
};
export const ContactNotesPhone: Story = { ...ContactNotes, ...PHONE };
