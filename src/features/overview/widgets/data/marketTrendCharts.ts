import { TREND_MAX_SERIES } from '@/engine/market/trendSeries';
import { formatCompactNumber } from '@/lib/compactNumber';
import { formatSignedPercent } from '@/lib/formatSignedPercent';
import { formatIskCompact } from '@/lib/isk';
import type { AreaChartModel, ChartModel, SparkChartModel, SparkRow } from '../charts/types';
import type { WidgetSize } from '../kinds';
import type { Translate } from '@/lib/translate';
import { joinNotes, UNKNOWN } from './builderKit';
import { signTone } from '@/lib/share';
import { dayTitle } from './chartTips';

const C = 'widgetCharts.common.marketTrend';
export const TILES: Record<Exclude<WidgetSize, 'S'>, number> = {
  M: 4,
  L: TREND_MAX_SERIES,
  F: TREND_MAX_SERIES,
};

export const trendText = (change: number | null): string =>
  change === null ? UNKNOWN : formatSignedPercent(change * 100);

export interface TrendTile {
  key: string;
  label: string;
  prices: readonly (number | null)[];
  change: number | null;
  volumes: ReadonlyMap<string, number>;
  now?: number | null;
  to?: string;
}

interface TrendChartsInput {
  tiles: readonly TrendTile[];
  lead: string | undefined;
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

const noteOf = (parts: readonly string[]) => {
  const note = joinNotes(...parts);
  return note ? { note } : {};
};

function single(t: Translate, line: Drawn, { days, notes }: TrendChartsInput): AreaChartModel {
  const first = line.days[0]!.price;
  return {
    kind: 'area',
    values: line.days.map((day) => day.price),
    low: t('widgetCharts.common.low', { value: line.low }),
    high: t('widgetCharts.common.high', { value: line.high }),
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
    text: trendText(line.tile.change),
    cells: [
      line.tile.now == null ? UNKNOWN : formatIskCompact(line.tile.now),
      t(`${C}.tileLowHigh`, { low: line.low, high: line.high }),
    ],
    ...(line.tile.to !== undefined && { to: line.tile.to }),
    color: line.tile.change === null ? 'neutral' : line.tile.change >= 0 ? 'iskPos' : 'iskNeg',
  }));
  return {
    kind: 'spark',
    rows,
    ...noteOf([t(`${C}.tilesNote`, { days }), ...notes]),
    summary: joinNotes(
      t(`${C}.tilesSummary`, { count: lines.length, days }),
      ...lines.map((line) => lineText(t, line, days))
    ),
  } satisfies SparkChartModel;
}

export function marketTrendCharts(
  t: Translate,
  input: TrendChartsInput
): Partial<Record<WidgetSize, ChartModel>> {
  const lines = input.tiles.flatMap((tile) => drawn(tile, input.dates) ?? []);
  const [first] = lines;
  if (first === undefined) return {};
  const lead = lines.find((line) => line.tile.key === input.lead) ?? first;
  return {
    S: single(t, lead, input),
    M: tiles(t, lines.slice(0, TILES.M), input),
    L: tiles(t, lines.slice(0, TILES.L), input),
    F: tiles(t, lines.slice(0, TILES.F), input),
  };
}
