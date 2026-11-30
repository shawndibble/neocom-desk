import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Chart } from './Chart';
import { pairOf } from './pair';
import type {
  CalendarHeatmapChartModel,
  StackedAreaChartModel,
  TreemapChartModel,
  WaterfallChartModel,
} from './types';

const meta = {
  title: 'overview/charts/Pair',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const END = new Date(2026, 10, 28);

function calendar(days: number): CalendarHeatmapChartModel {
  const list = Array.from({ length: days }, (_, i) => {
    const date = new Date(END.getFullYear(), END.getMonth(), END.getDate() - (days - 1 - i));
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const value =
      i % 11 === 4 ? -420e6 : weekend ? ((i * 7) % 5) * 4e6 : (30 + ((i * 53) % 17) * 8) * 1e6;
    return { key: `d${i}`, dayMs: date.getTime(), value };
  });
  return {
    kind: 'calendar',
    days: list,
    weekStartsOn: 1,
    weekdayLabels: [
      { row: 0, label: 'Mon' },
      { row: 2, label: 'Wed' },
      { row: 4, label: 'Fri' },
    ],
    monthLabels: [{ col: 0, label: days > 31 ? 'Sep' : 'Oct' }],
    scale: { kind: 'diverging', gain: 'Gain', loss: 'Loss' },
    legend: { less: 'Less', more: 'More' },
    note: `Daily net, last ${days} days`,
    summary: `Daily net over ${days} days.`,
  };
}

const WATERFALL: WaterfallChartModel = {
  kind: 'waterfall',
  start: { label: 'Start', value: 2.1e9, text: '2.1B' },
  steps: [
    { key: 'market.in', label: 'Market', delta: 762e6, text: '+762M' },
    { key: 'bounties.in', label: 'Bounties', delta: 700e6, text: '+700M' },
    { key: 'contracts.in', label: 'Contracts', delta: 165e6, text: '+165M' },
    { key: 'market.out', label: 'Market', delta: -575e6, text: '-575M' },
    { key: 'skills.out', label: 'Skills', delta: -180e6, text: '-180M' },
    { key: 'industry.out', label: 'Industry', delta: -73e6, text: '-73M' },
    { key: 'other', label: 'Other', delta: -82e6, text: '-82M' },
  ],
  end: { label: 'Now', value: 2.75e9, text: '2.75B' },
  baseline: { value: 1e9, text: 'from 1B' },
  note: 'Last 30 days',
  summary: 'Balance from 2.1B to 2.75B.',
};

const DAYS = 30;
const AREA: StackedAreaChartModel = {
  kind: 'stackedArea',
  layers: [
    { key: 'assets', values: Array.from({ length: DAYS }, (_, i) => 9e9 + i * 3e7), color: 's1' },
    { key: 'orders', values: Array.from({ length: DAYS }, (_, i) => 1.6e9 - i * 1e7), color: 's4' },
    { key: 'isk', values: Array.from({ length: DAYS }, (_, i) => 2.4e9 + i * 1.4e7), color: 's3' },
  ],
  parts: [
    { key: 'assets', label: 'Assets', value: 9.9e9, text: '9.9B', color: 's1' },
    { key: 'orders', label: 'Sell orders', value: 1.3e9, text: '1.3B', color: 's4' },
    { key: 'isk', label: 'ISK', value: 2.8e9, text: '2.8B', color: 's3' },
  ],
  max: 'max 14B',
  xStart: '30 days ago',
  xEnd: 'today',
  note: 'As of 2026-11-28',
  summary: 'Net worth 14B.',
};

const TREEMAP: TreemapChartModel = {
  kind: 'treemap',
  items: [
    { key: 'jita', label: 'Jita IV - Moon 4', value: 4e9, text: '4B', color: 's1' },
    { key: 'k6', label: 'K-6K16 - Staging', value: 2.2e9, text: '2.2B', color: 's1' },
    { key: 'amarr', label: 'Amarr VIII', value: 1.1e9, text: '1.1B', color: 's1' },
    { key: 'dodixie', label: 'Dodixie IX', value: 0.5e9, text: '492M', color: 's1' },
    { key: 'other', label: 'Other (3)', value: 0.8e9, text: '800M', color: 'neutral' },
  ],
  note: 'Asset value by station.',
  summary: 'Most assets sit in Jita.',
};

function Card({ width, children }: { width?: string; children: ReactNode }) {
  return (
    <div
      className="rounded-md border border-line bg-panel p-3"
      style={width ? { width } : undefined}
    >
      {children}
    </div>
  );
}

export const CalendarBesideWaterfall: Story = {
  render: () => (
    <div className="grid max-w-full gap-4 p-4">
      <Card>
        <Chart model={pairOf(calendar(30), WATERFALL)} size="F" />
      </Card>
      <Card>
        <Chart model={pairOf(calendar(90), WATERFALL)} size="F" />
      </Card>
      <Card width="min(100%, 560px)">
        <Chart model={pairOf(calendar(90), WATERFALL)} size="F" />
      </Card>
    </div>
  ),
};

export const AreaBesideTreemap: Story = {
  render: () => (
    <div className="grid max-w-full gap-4 p-4">
      <Card>
        <Chart model={pairOf(AREA, TREEMAP)} size="F" />
      </Card>
      <Card width="min(100%, 560px)">
        <Chart model={pairOf(AREA, TREEMAP)} size="F" />
      </Card>
    </div>
  ),
};
