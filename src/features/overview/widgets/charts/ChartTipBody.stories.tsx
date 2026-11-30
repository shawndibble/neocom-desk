import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { ChartTipCard } from './ChartTipBody';
import { CHART_COLOR } from './palette';
import {
  agendaTip,
  partTip,
  punchcardTip,
  ringTip,
  timelineTip,
  waterfallTips,
} from './tipContent';
import type { ChartTip } from './types';

const meta = {
  title: 'overview/charts/ChartTipBody',
  parameters: { layout: 'padded' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 11, 3, 14, 5);
const PLACE = { lane: 'Industry', notes: ['Pilot One'], swatch: CHART_COLOR.s2 };

function Gallery() {
  const { t } = useTranslation();
  const grid = Array.from({ length: 7 }, (_, d) =>
    Array.from({ length: 24 }, (_, h) => (d + h) % 5)
  );
  const tips: ChartTip[] = [
    timelineTip(
      { label: 'Rifter x10', startMs: NOW - 2 * HOUR_MS, atMs: NOW + 6 * HOUR_MS },
      PLACE,
      NOW,
      t
    ),
    timelineTip(
      { label: 'Fuel runs out', atMs: NOW + 2 * DAY_MS + 3 * HOUR_MS },
      { lane: 'Structures', notes: [], swatch: CHART_COLOR.warning },
      NOW,
      t
    ),
    ringTip(
      {
        kind: 'ring',
        fraction: 0.62,
        color: 'moonChunk',
        centre: '2d',
        lines: [],
        summary: '',
        time: {
          subject: 'Pilot Corp · Efa VII Athanor',
          kind: 'Extracting',
          startMs: NOW - 5 * DAY_MS,
          atMs: NOW + 3 * DAY_MS,
        },
      },
      CHART_COLOR.s3,
      NOW,
      t
    ),
    agendaTip(
      {
        key: 'fuel',
        label: 'Efa VII - Sotiyo · Fuel runs out',
        when: '1d 4h',
        clock: 'structureFuel',
        tone: 'watch',
        atMs: NOW + DAY_MS + 4 * HOUR_MS,
      },
      NOW,
      t
    ),
    partTip(
      { label: 'Efa VII - Sotiyo', value: 4.2e9, text: '4.20B' },
      9.72e9,
      CHART_COLOR.accent,
      t
    ),
    waterfallTips(
      {
        kind: 'waterfall',
        start: { label: 'Start', value: 1.2e9, text: '1.20B' },
        steps: [{ key: 'b', label: 'Bounties', delta: 340e6, text: '+340M' }],
        end: { label: 'Now', value: 1.54e9, text: '1.54B' },
        summary: '',
      },
      t
    )[1]!,
    punchcardTip(grid, 2, 19, NOW, t),
    {
      title: 'Today',
      when: { fromMs: NOW - DAY_MS, atMs: NOW },
      rows: [
        { label: t('widgetCharts.common.tip.income'), value: '412M', tone: 'good' },
        { label: t('widgetCharts.common.tip.spending'), value: '96M', tone: 'bad' },
        { label: t('widgetCharts.common.tip.net'), value: '+316M', tone: 'good' },
      ],
      footer: 'Journal read 5 minutes ago',
    },
  ];
  return (
    <div className="flex flex-wrap items-start gap-4">
      {tips.map((tip) => (
        <ChartTipCard key={tip.title} tip={tip} />
      ))}
    </div>
  );
}

export const Kinds: Story = { render: () => <Gallery /> };
