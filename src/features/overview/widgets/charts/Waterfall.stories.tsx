import type { Meta, StoryObj } from '@storybook/react-vite';
import type { WidgetSize } from '../kinds';
import { Chart } from './Chart';
import type { WaterfallChartModel } from './types';

const meta = {
  title: 'overview/charts/Waterfall',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const WALLET: WaterfallChartModel = {
  kind: 'waterfall',
  start: { label: 'Start', value: 2.1e9, text: '2.10B' },
  steps: [
    { key: 'bounty', label: 'Bounties', delta: 1.4e9, text: '+1.40B' },
    { key: 'sales', label: 'Market sales', delta: 0.62e9, text: '+620M' },
    { key: 'contracts', label: 'Contracts', delta: 0.09e9, text: '+90M' },
    { key: 'buys', label: 'Market buys', delta: -0.88e9, text: '-880M' },
    { key: 'skills', label: 'Skills & implants', delta: -0.31e9, text: '-310M' },
    { key: 'taxes', label: 'Taxes', delta: -0.045e9, text: '-45M' },
  ],
  end: { label: 'End', value: 2.975e9, text: '2.98B' },
  note: 'Wallet, last 30 days',
  summary:
    'Wallet went from 2.10B to 2.98B: bounties +1.40B, market sales +620M, contracts +90M, market buys -880M, skills and implants -310M, taxes -45M.',
};

const OVERDRAWN: WaterfallChartModel = {
  kind: 'waterfall',
  start: { label: 'Start', value: 0.4e9, text: '400M' },
  steps: [
    { key: 'income', label: 'Moon tax', delta: 0.25e9, text: '+250M' },
    { key: 'fuel', label: 'Fuel', delta: -0.9e9, text: '-900M' },
    { key: 'srp', label: 'SRP', delta: -0.3e9, text: '-300M' },
  ],
  end: { label: 'End', value: -0.55e9, text: '-550M' },
  note: 'Corp wallet, last 30 days',
  summary: 'Corp wallet went from 400M to -550M.',
};

function Frame({
  width,
  size,
  model,
}: {
  width?: number;
  size: WidgetSize;
  model: WaterfallChartModel;
}) {
  return (
    <div
      className="rounded-md border border-line bg-panel p-3"
      style={width ? { width: `min(${width}px, 100%)` } : undefined}
    >
      <Chart model={model} size={size} />
    </div>
  );
}

function Gallery({ model }: { model: WaterfallChartModel }) {
  return (
    <div className="grid gap-4 bg-bg p-4">
      <Frame width={300} size="M" model={model} />
      <Frame width={440} size="L" model={model} />
      <Frame size="F" model={model} />
    </div>
  );
}

export const WalletThirtyDays: Story = { render: () => <Gallery model={WALLET} /> };

export const BelowZero: Story = { render: () => <Gallery model={OVERDRAWN} /> };
