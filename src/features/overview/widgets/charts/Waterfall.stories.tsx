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
  steps: [
    { key: 'bounty', label: 'Bounties', delta: 1.4e9, text: '+1.40B' },
    { key: 'sales', label: 'Market sales', delta: 0.62e9, text: '+620M' },
    { key: 'contracts', label: 'Contracts', delta: 0.09e9, text: '+90M' },
    { key: 'buys', label: 'Market buys', delta: -0.88e9, text: '-880M' },
    { key: 'skills', label: 'Skills & implants', delta: -0.31e9, text: '-310M' },
    { key: 'taxes', label: 'Taxes', delta: -0.045e9, text: '-45M' },
  ],
  end: { label: 'Net', value: 0.875e9, text: '+875M' },
  note: 'Wallet, last 30 days',
  summary:
    'Wallet net +875M: bounties +1.40B, market sales +620M, contracts +90M, market buys -880M, skills and implants -310M, taxes -45M.',
};

const OVERDRAWN: WaterfallChartModel = {
  kind: 'waterfall',
  steps: [
    { key: 'income', label: 'Moon tax', delta: 0.25e9, text: '+250M' },
    { key: 'fuel', label: 'Fuel', delta: -0.9e9, text: '-900M' },
    { key: 'srp', label: 'SRP', delta: -0.3e9, text: '-300M' },
  ],
  end: { label: 'Net', value: -0.95e9, text: '-950M' },
  note: 'Corp wallet, last 30 days',
  summary: 'Corp wallet net -950M.',
};

const BRIDGE: WaterfallChartModel = {
  kind: 'waterfall',
  start: { label: 'Start', value: 2.8e9, text: '2.80B' },
  steps: [
    { key: 'bounties', label: 'Bounties', delta: 0.7e9, text: '+700M' },
    { key: 'contracts', label: 'Contracts', delta: 0.05e9, text: '+50M' },
    { key: 'market', label: 'Market', delta: -0.3e9, text: '-300M' },
    { key: 'fees', label: 'Fees', delta: -0.02e9, text: '-20M' },
  ],
  end: { label: 'Now', value: 3.23e9, text: '3.23B' },
  baseline: { value: 2.4e9, text: 'from 2.40B' },
  note: 'Wallet, last 30 days',
  summary:
    'Balance from 2.80B to 3.23B over the range: bounties +700M, contracts +50M, market -300M, fees -20M.',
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

export const BalanceBridge: Story = { render: () => <Gallery model={BRIDGE} /> };
