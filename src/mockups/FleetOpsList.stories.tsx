import type { Meta, StoryObj } from '@storybook/react-vite';
import { FLEET_SHELL } from './fleetOpsShell';
import { fireEvent, within } from 'storybook/test';
import { FleetOpsList, FleetPayoutsPage } from './fleetOpsListParts';

const summary = (story: string) => ({ docs: { description: { story: `@summary ${story}` } } });

const meta = {
  title: 'mockups/FleetOpsList',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen', shell: FLEET_SHELL },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const phone = { globals: { viewport: { value: 'mobile1', isRotated: false } } } as const;

export const Upcoming: Story = {
  render: () => <FleetOpsList />,
  parameters: summary('Upcoming ops with the audience filter.'),
};

export const UpcomingPhone: Story = { ...Upcoming, ...phone };

export const MoreMenuPhone: Story = {
  ...Upcoming,
  ...phone,
  parameters: summary('Payouts and Fleet stats live in the header menu on a phone.'),
  play: async ({ canvasElement }) => {
    const header = within(await within(canvasElement).findByRole('banner'));
    const buttons = header.getAllByRole('button', { name: /more/i });
    fireEvent.keyDown(buttons[0]!, { key: 'Enter' });
  },
};

export const Live: Story = {
  render: () => <FleetOpsList initialTab="live" />,
  parameters: summary('Ops running now.'),
};

export const Past: Story = {
  render: () => <FleetOpsList initialTab="past" />,
  parameters: summary('Finished and cancelled ops, counted by attendance.'),
};

export const Empty: Story = {
  render: () => <FleetOpsList empty />,
  parameters: summary('First visit: no ops at all.'),
};

export const EmptyPhone: Story = { ...Empty, ...phone };

export const FilteredToNothing: Story = {
  render: () => <FleetOpsList initialAudiences={['me']} />,
  parameters: summary('The audience filter hides every op.'),
};

export const RowMenu: Story = {
  render: () => <FleetOpsList />,
  parameters: summary('Right-click menu on an op row; the row click already opens the op.'),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const link = await body.findByRole('link', { name: 'Sunday moon mining' });
    const box = link.getBoundingClientRect();
    fireEvent.contextMenu(link.closest('td')!.nextElementSibling!, {
      clientX: box.right + 40,
      clientY: box.bottom,
    });
  },
};

export const Payouts: Story = {
  render: () => <FleetPayoutsPage />,
  parameters: summary('Every Fleet Payout you owe or are owed, from any op.'),
};

export const PayoutsPhone: Story = { ...Payouts, ...phone };
