import { formatCompactNumber } from '@/lib/compactNumber';
import { formatIskCompact } from '@/lib/isk';
import type { AreaChartModel, ChartModel, SparkChartModel, SparkRow } from '../charts/types';
import type { WidgetSize } from '../kinds';
import type { Translate } from '@/lib/translate';
import { UNKNOWN } from './builderKit';
import { dayTitle, signTone } from './chartTips';

const C = 'overview.widgets.chart.marketTrend';
const TILES: Record<Exclude<WidgetSize, 'S'>, number> = { M: 4, L: 8, F: 12 };

export function trendText(change: number | null): string {
  if (change === null) return UNKNOWN;
  const pct = change * 100;
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

export interface TrendTile {
  key: string;
  label: string;
  prices: readonly (number | null)[];
  change: number | null;
  volumes: ReadonlyMap<string, number>;
}

interface TrendChartsInput {
  tiles: readonly TrendTile[];
  dates: readonly string[];
  days: number;
  notes: readonly string[];
}

interface Drawn {
  tile: TrendTile;
  days: { date: string; price: number }[];
  low: string;
  high: string;
}

function drawn(tile: TrendTile, dates: readonly string[]): Drawn | null {
  const days = dates.flatMap((date, i) => {
    const price = tile.prices[i];
    return price !== null && price !== undefined && price > 0 ? [{ date, price }] : [];
  });
  if (days.length < 2) return null;
  const values = days.map((day) => day.price);
  return {
    tile,
    days,
    low: formatIskCompact(Math.min(...values)),
    high: formatIskCompact(Math.max(...values)),
  };
}

const lineText = (t: Translate, line: Drawn, days: number): string =>
  t(`${C}.tileSummary`, {
    item: line.tile.label,
    change: trendText(line.tile.change),
    days,
    low: line.low,
    high: line.high,
  });

const noteOf = (parts: readonly string[]) => (parts.length > 0 ? { note: parts.join(' ') } : {});

function single(t: Translate, line: Drawn, { days, notes }: TrendChartsInput): AreaChartModel {
  const first = line.days[0]!.price;
  return {
    kind: 'area',
    values: line.days.map((day) => day.price),
    low: t('overview.widgets.chart.low', { value: line.low }),
    high: t('overview.widgets.chart.high', { value: line.high }),
    rangeLabel: t(`${C}.tileRange`, { days, change: trendText(line.tile.change) }),
    tips: line.days.map(({ date, price }) => ({
      title: dayTitle(date),
      rows: [
        {
          label: line.tile.label,
          value: t(`${C}.tip`, {
            change: trendText(price / first - 1),
            price: formatIskCompact(price),
            volume: formatCompactNumber(line.tile.volumes.get(date) ?? 0),
          }),
          tone: signTone(price / first - 1),
        },
      ],
    })),
    ...noteOf(notes),
    summary: lineText(t, line, days),
  };
}

function tiles(t: Translate, lines: readonly Drawn[], { days, notes }: TrendChartsInput) {
  const rows = lines.map((line): SparkRow => ({
    key: line.tile.key,
    label: line.tile.label,
    values: line.days.map((day) => day.price),
    text: t(`${C}.tileText`, {
      low: line.low,
      high: line.high,
      change: trendText(line.tile.change),
    }),
    color: line.tile.change === null ? 'neutral' : line.tile.change >= 0 ? 'iskPos' : 'iskNeg',
  }));
  return {
    kind: 'spark',
    rows,
    ...noteOf([t(`${C}.tilesNote`, { days }), ...notes]),
    summary: [
      t(`${C}.tilesSummary`, { count: lines.length, days }),
      ...lines.map((line) => lineText(t, line, days)),
    ].join(' '),
  } satisfies SparkChartModel;
}

export function marketTrendCharts(
  t: Translate,
  input: TrendChartsInput
): Partial<Record<WidgetSize, ChartModel>> {
  const lines = input.tiles.flatMap((tile) => drawn(tile, input.dates) ?? []);
  const [first] = lines;
  if (first === undefined) return {};
  return {
    S: single(t, first, input),
    M: tiles(t, lines.slice(0, TILES.M), input),
    L: tiles(t, lines.slice(0, TILES.L), input),
    F: tiles(t, lines.slice(0, TILES.F), input),
  };
}
