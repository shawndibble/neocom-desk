import { formatIskCompact } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import { TREEMAP_TILES } from '../charts/sizing';
import type { AreaChartModel, ChartModel, TreemapChartModel, TreemapTile } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { foldTail } from './builderKit';
import { hbarsFromRows } from './chartBuilders';
import { dayTitle } from './chartTips';

const C = 'overview.widgets.chart';
const M = 'overview.widgets.miningYield.chart';
const OTHER_TILE = 'other';

export interface OreValue {
  key: string;
  name: string;
  isk: number;
}

interface MiningChartInput {
  t: Translate;
  dates: readonly string[];
  values: readonly number[];
  ores: readonly OreValue[];
  note: string;
  summary: string;
}

function dailyArea({ t, dates, values, note, summary }: MiningChartInput): AreaChartModel | null {
  if (values.length < 2 || values.every((v) => v === 0)) return null;
  return {
    kind: 'area',
    values: [...values],
    low: t(`${C}.low`, { value: formatIskCompact(Math.min(...values)) }),
    high: t(`${C}.high`, { value: formatIskCompact(Math.max(...values)) }),
    rangeLabel: t(`${C}.span`, { count: values.length }),
    tips: values.map((value, i) => ({
      title: dayTitle(dates[i] ?? ''),
      rows: [{ label: t(`${C}.tip.mined`), value: formatIskCompact(value) }],
    })),
    note,
    summary,
  };
}

const pctOf = (isk: number, total: number) => Math.round((isk / total) * 100);

function oreBars({ t, ores }: MiningChartInput) {
  const total = ores.reduce((sum, ore) => sum + ore.isk, 0);
  if (total <= 0) return null;
  return hbarsFromRows(
    t,
    ores.map((ore) => ({
      key: ore.key,
      label: ore.name,
      value: ore.isk,
      text: `${pctOf(ore.isk, total)}%`,
    })),
    t(`${M}.byOreShare`)
  );
}

function oreTreemap({ t, ores }: MiningChartInput): TreemapChartModel | null {
  const priced = ores.filter((ore) => ore.isk > 0).sort((a, b) => b.isk - a.isk);
  if (priced.length === 0) return null;
  const tiles = priced.map((ore): TreemapTile => ({
    key: ore.key,
    label: ore.name,
    value: ore.isk,
    text: formatIskCompact(ore.isk),
    color: 's3',
  }));
  return {
    kind: 'treemap',
    items: foldTail(tiles, TREEMAP_TILES, (rest) => {
      const value = rest.reduce((sum, tile) => sum + tile.value, 0);
      return {
        key: OTHER_TILE,
        label: t(`${C}.otherSteps`, { count: rest.length }),
        value,
        text: formatIskCompact(value),
        color: 'neutral',
      };
    }),
    note: t(`${M}.byOreValue`),
    summary: t(`${M}.treemapSummary`, {
      ores: priced.map((ore) => `${ore.name} ${formatIskCompact(ore.isk)}`).join(', '),
    }),
  };
}

export function miningCharts(input: MiningChartInput): Partial<Record<WidgetSize, ChartModel>> {
  const small = dailyArea(input);
  const medium = oreBars(input);
  const large = oreTreemap(input);
  return {
    ...(small ? { S: small } : {}),
    ...(medium ? { M: medium } : {}),
    ...(large ? { L: large, F: large } : {}),
  };
}
