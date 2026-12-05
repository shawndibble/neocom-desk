import type { Meta, StoryObj } from '@storybook/react-vite';
import { userEvent, within } from 'storybook/test';
import { ProposedMiningOverview } from './miningOverviewRedesignParts';
import { ROWS } from './miningOverviewRedesignFixtures';

const meta = {
  title: 'mockups/MiningOverviewRedesign',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen', shell: { path: '/mining/overview' } },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const phone = { globals: { viewport: { value: 'mobile1', isRotated: false } } } as const;

export const Proposed: Story = {
  render: () => <ProposedMiningOverview />,
};

export const ProposedPhone: Story = { ...Proposed, ...phone };

const openSettings: Story['play'] = async ({ canvasElement }) => {
  const body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await body.findByRole('button', { name: /mining settings/i }));
};

export const Settings: Story = { ...Proposed, play: openSettings };

export const SettingsPhone: Story = { ...Settings, ...phone };

export const RefineBreakdown: Story = {
  render: () => <ProposedMiningOverview initialRefineRow={ROWS[0].key} />,
};

export const RowDetailPhone: Story = {
  render: () => <ProposedMiningOverview initialDetailRow={ROWS[0].key} />,
  ...phone,
};

export const Empty: Story = {
  render: () => <ProposedMiningOverview empty />,
};
