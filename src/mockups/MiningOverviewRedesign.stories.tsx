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

export const Settings: Story = {
  render: () => <ProposedMiningOverview />,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await body.findByRole('button', { name: /mining settings/i }));
  },
};

export const RefineBreakdown: Story = {
  render: () => <ProposedMiningOverview initialRefineRow={ROWS[0].key} />,
};

export const RefineBreakdownPhone: Story = { ...RefineBreakdown, ...phone };
