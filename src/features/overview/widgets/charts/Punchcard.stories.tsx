import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { Chart } from './Chart';
import type { PunchcardChartModel } from './types';

const meta = {
  title: 'overview/charts/Punchcard',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKEND = new Set([5, 6]);
const DOWNTIME_HOUR = 11;

const evening = (hour: number) => (hour >= 18 && hour <= 23 ? 1 - Math.abs(hour - 21) / 4 : 0);
const daytime = (hour: number) => (hour >= 14 && hour < 18 ? 0.15 : 0);
const lateNight = (hour: number) => (hour <= 1 ? 0.3 : 0);

const kills = DAYS.map((_, day) =>
  Array.from({ length: 24 }, (_, hour) => {
    if (hour === DOWNTIME_HOUR) return 0;
    const weight = WEEKEND.has(day) ? 1 : 0.35;
    const shape = evening(hour) + daytime(hour) + lateNight(hour);
    const jitter = ((day * 7 + hour * 13) % 5) / 10;
    return Math.max(0, Math.round(shape * weight * 14 + (shape > 0 ? jitter : 0)));
  })
);

function useModel(): PunchcardChartModel {
  const { t } = useTranslation();
  return {
    kind: 'punchcard',
    rows: DAYS.map((label) => ({ key: label.toLowerCase(), label })),
    values: kills,
    color: 'accent',
    hourLabels: [0, 6, 12, 18].map((hour) => ({
      hour,
      label: String(hour).padStart(2, '0'),
    })),
    downtimeHour: DOWNTIME_HOUR,
    downtimeLabel: t('overview.widgets.chart.timeline.downtime'),
    note: 'Kills by weekday and EVE hour, last 90 days',
    summary: 'Most kills come between 18:00 and 23:00 EVE on Saturday and Sunday.',
  };
}

function Card({ width }: { width?: string }) {
  const model = useModel();
  return (
    <div
      className="rounded-md border border-line bg-panel p-3"
      style={width ? { width } : undefined}
    >
      <Chart model={model} size="L" />
    </div>
  );
}

export const Widths: Story = {
  render: () => (
    <div className="grid max-w-full gap-4 p-4">
      <Card width="min(100%, 300px)" />
      <Card width="min(100%, 440px)" />
      <Card />
    </div>
  ),
};
