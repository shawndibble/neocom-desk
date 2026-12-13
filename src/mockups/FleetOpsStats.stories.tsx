import type { Meta, StoryObj } from '@storybook/react-vite';
import { FLEET_SHELL } from './fleetOpsShell';
import { FleetOpsStats } from './fleetOpsStatsParts';

const meta = {
  title: 'mockups/FleetOpsStats',
  tags: ['!manifest'],
  parameters: {
    layout: 'fullscreen',
    shell: FLEET_SHELL,
    docs: { description: { component: 'New components in this mockup: RoleCoverage.' } },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Stats: Story = {
  render: () => <FleetOpsStats />,
  parameters: { docs: { description: { story: 'Regulars, gone quiet, FCs and role coverage.' } } },
};

export const StatsPhone: Story = {
  ...Stats,
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
