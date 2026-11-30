import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { WidgetSize } from '../kinds';
import { Chart } from './Chart';
import type { BulletChartModel, BulletRow } from './types';

const meta = {
  title: 'overview/charts/Bullet',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const FUEL_TARGET = 7;
const FUEL_MAX = 30;

const fuelRow = (key: string, label: string, days: number): BulletRow => ({
  key,
  label,
  value: days,
  max: FUEL_MAX,
  target: FUEL_TARGET,
  color: days < FUEL_TARGET ? 'warning' : 'neutral',
  text: `${days}d`,
});

const FUEL: BulletChartModel = {
  kind: 'bullet',
  rows: [
    fuelRow('athanor', 'Efa - Athanor', 1.7),
    fuelRow('raitaru', 'Efa VII - Raitaru Workshop', 5),
    fuelRow('astrahus', 'Kador Prime - Astrahus', 12),
    fuelRow('tatara', 'Efa IV - Tatara Refinery', 22),
    fuelRow('fortizar', 'Amarr VIII - Fortizar', 34),
    fuelRow('azbel', 'Sarum Prime - Azbel', 9),
  ],
  summary: 'Two of six structures are under 7 days of fuel; Efa - Athanor runs dry in 1.7 days.',
};

const FUEL_ONE: BulletChartModel = {
  kind: 'bullet',
  rows: [fuelRow('athanor', 'Efa - Athanor', 1.7)],
  summary: 'Efa - Athanor has 1.7 days of fuel, under the 7-day target.',
};

const orderRow = (key: string, label: string, mine: number, best: number): BulletRow => {
  const under = best < mine;
  return {
    key,
    label,
    value: Math.min(best, mine),
    max: mine * 1.1,
    target: mine,
    color: under ? 'warning' : 'accent',
    text: under ? `−${(((mine - best) / mine) * 100).toFixed(1)}%` : 'best',
  };
};

const ORDERS: BulletChartModel = {
  kind: 'bullet',
  rows: [
    orderRow('plex', 'PLEX', 4_420_000, 4_420_000),
    orderRow('lsi', 'Large Skill Injector', 812_000_000, 798_500_000),
    orderRow('nrp', 'Nanite Repair Paste', 13_400, 13_400),
    orderRow('hornet', 'Hornet EC-300', 7_050, 6_610),
    orderRow('depot', 'Mobile Depot', 940_000, 940_000),
    orderRow('extractor', 'Skill Extractor', 366_000_000, 366_000_000),
  ],
  summary: 'Two of six sell orders are undercut; Hornet EC-300 is 6.2% above the best rival.',
};

const WIDTHS: { size: WidgetSize; width: string }[] = [
  { size: 'S', width: '13.75rem' },
  { size: 'M', width: '18.75rem' },
  { size: 'L', width: '27.5rem' },
  { size: 'F', width: '100%' },
];

function Card({ title, width, children }: { title: string; width: string; children: ReactNode }) {
  return (
    <section
      className="grid min-w-0 max-w-full gap-2 rounded border border-line bg-panel p-3"
      style={{ width }}
    >
      <h3 className="text-xs font-semibold text-text">{title}</h3>
      {children}
    </section>
  );
}

function Sizes({
  title,
  small,
  model,
}: {
  title: string;
  small: BulletChartModel;
  model: BulletChartModel;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-4 bg-bg p-4">
      {WIDTHS.map(({ size, width }) => (
        <Card key={size} title={`${title} · ${size}`} width={width}>
          <Chart model={size === 'S' ? small : model} size={size} />
        </Card>
      ))}
    </div>
  );
}

export const StructureFuel: Story = {
  render: () => <Sizes title="Structures" small={FUEL_ONE} model={FUEL} />,
};

export const OrdersVsBest: Story = {
  render: () => <Sizes title="Orders" small={ORDERS} model={ORDERS} />,
};
