import type { Meta, StoryObj } from '@storybook/react-vite';
import type { WidgetSize } from '../kinds';
import { Chart } from './Chart';
import type { TreemapChartModel } from './types';

const meta = {
  title: 'overview/charts/Treemap',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const STATIONS: TreemapChartModel = {
  kind: 'treemap',
  items: [
    { key: 'efa', label: 'Efa VII - Sotiyo', value: 4.2e9, text: '4.20B', color: 'accent' },
    { key: 'amarr', label: 'Amarr VIII', value: 2.6e9, text: '2.60B', color: 'accent' },
    { key: 'jita', label: 'Jita IV - Moon 4', value: 1.5e9, text: '1.50B', color: 'accent' },
    { key: 'stain', label: 'Stain staging', value: 0.8e9, text: '800M', color: 'accent' },
    { key: 'kador', label: 'Kador III', value: 0.31e9, text: '310M', color: 'accent' },
    { key: 'hek', label: 'Hek VIII', value: 0.12e9, text: '120M', color: 'accent' },
    { key: 'rens', label: 'Rens VI', value: 0.09e9, text: '90M', color: 'accent' },
    { key: 'dodixie', label: 'Dodixie IX', value: 0.05e9, text: '50M', color: 'accent' },
    { key: 'oursulaert', label: 'Oursulaert III', value: 0.03e9, text: '30M', color: 'accent' },
    { key: 'tash', label: 'Tash-Murkon', value: 0.02e9, text: '20M', color: 'accent' },
  ],
  more: 'Other (3)',
  note: 'Assets by station',
  summary: 'Efa VII - Sotiyo holds 4.20B of 9.72B in assets; Amarr VIII 2.60B; Jita 1.50B.',
};

const ORES: TreemapChartModel = {
  kind: 'treemap',
  items: [
    { key: 'hemorphite', label: 'Hemorphite', value: 312, text: '312M', color: 's3' },
    { key: 'kernite', label: 'Kernite', value: 271, text: '271M', color: 's3' },
    { key: 'jaspet', label: 'Jaspet', value: 188, text: '188M', color: 's3' },
    { key: 'omber', label: 'Omber', value: 129, text: '129M', color: 's3' },
    { key: 'pyroxeres', label: 'Pyroxeres', value: 61, text: '61M', color: 's3' },
    { key: 'plagioclase', label: 'Plagioclase', value: 38, text: '38M', color: 's3' },
  ],
  note: 'ISK value by ore, last 30 days',
  summary:
    'Hemorphite 312M, Kernite 271M, Jaspet 188M, Omber 129M, Pyroxeres 61M, Plagioclase 38M.',
};

function Frame({
  width,
  size,
  model,
}: {
  width?: number;
  size: WidgetSize;
  model: TreemapChartModel;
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

function Gallery({ model }: { model: TreemapChartModel }) {
  return (
    <div className="grid gap-4 bg-bg p-4">
      <Frame width={300} size="M" model={model} />
      <Frame width={440} size="L" model={model} />
      <Frame size="F" model={model} />
    </div>
  );
}

export const AssetsByStation: Story = { render: () => <Gallery model={STATIONS} /> };

export const IskByOre: Story = { render: () => <Gallery model={ORES} /> };
