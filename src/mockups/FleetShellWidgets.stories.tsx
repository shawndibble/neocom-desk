import type { Meta, StoryObj } from '@storybook/react-vite';
import { CorpFleetBoard, EmptyFleetBoard, OverviewFleetBoard } from './fleetShellWidgetsParts';

const meta = {
  title: 'mockups/FleetShellWidgets',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    docs: { description: { component: 'New components in this mockup: FleetOpsWidget.' } },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const PHONE = { viewport: { value: 'phone390', isRotated: false } } as const;

export const Overview: Story = {
  parameters: {
    docs: { description: { story: '@summary Overview widget for live and planned ops.' } },
  },
  render: () => <OverviewFleetBoard />,
};

export const OverviewPhone: Story = { ...Overview, globals: PHONE };

export const OverviewEmpty: Story = {
  parameters: {
    docs: { description: { story: '@summary Overview widget with no op the pilot can see.' } },
  },
  render: () => <EmptyFleetBoard />,
};

export const CorpBoard: Story = {
  parameters: {
    docs: {
      description: { story: '@summary Corp Board widgets for corp ops and live role coverage.' },
    },
  },
  render: () => <CorpFleetBoard />,
};

export const CorpBoardPhone: Story = { ...CorpBoard, globals: PHONE };
