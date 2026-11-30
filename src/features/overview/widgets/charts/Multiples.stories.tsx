import type { Meta, StoryObj } from '@storybook/react-vite';
import { Chart } from './Chart';
import type { BulletRow, MultiplesChartModel, MultiplesPanel } from './types';

const meta = {
  title: 'overview/charts/Multiples',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const AXIS_HOURS = 72;

const panel = (key: string, title: string, hoursLeft: number, fill: number): MultiplesPanel => {
  const program: BulletRow = {
    key: 'program',
    label: 'Extractor',
    value: hoursLeft,
    max: AXIS_HOURS,
    color: hoursLeft < 12 ? 'warning' : 'planetExtraction',
    text: `${hoursLeft}h`,
  };
  const storage: BulletRow = {
    key: 'storage',
    label: 'Storage',
    value: fill,
    max: 1,
    target: 0.9,
    color: fill >= 0.9 ? 'warning' : 'neutral',
    text: `${Math.floor(fill * 100)}%`,
  };
  return { key, title, rows: [program, storage] };
};

const COLONIES: MultiplesChartModel = {
  kind: 'multiples',
  panels: [
    panel('efa4', 'Efa IV', 3, 0.41),
    panel('efa7', 'Efa VII', 22, 0.7),
    panel('efa2', 'Efa II', 31, 0.22),
    panel('kador3', 'Kador III', 49, 0.92),
    panel('efa9', 'Efa IX', 6, 0.98),
    panel('hek1', 'Hek I', 60, 0.5),
  ],
  note: 'Extractor bars share one scale: time left, up to 3 days. Storage fills against its capacity; the tick marks 90%.',
  summary: '6 colonies. Kador III and Efa IX storage over 90%.',
};

export const ColonyPanels: Story = {
  render: () => (
    <div className="grid gap-4 bg-bg p-4">
      {['100%', '24rem'].map((width) => (
        <section
          key={width}
          className="grid min-w-0 max-w-full gap-2 rounded border border-line bg-panel p-3"
          style={{ width }}
        >
          <Chart model={COLONIES} size="F" />
        </section>
      ))}
    </div>
  ),
};
