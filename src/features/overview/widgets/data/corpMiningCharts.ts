import { besideTable } from '../tableModel';
import type { ObservedRow } from '@/engine/corpTaxBook/types';
import { formatIskCompact } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import type { ChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { joinNotes } from './builderKit';
import { miningCharts, oreTable, type OreRow } from './miningCharts';
import type { TableModel } from './types';

const G = 'overview.widgets.corpMining.chart';

interface CorpMiningChartInput {
  t: Translate;
  rows: readonly ObservedRow[];
  dates: readonly string[];
  prices: ReadonlyMap<number, number> | undefined;
  hub: string | undefined;
  oreName: (typeId: number) => string;
  minerName: (characterId: number) => string;
  coverage: string | undefined;
}

interface OreTotal {
  isk: number;
  units: number;
  byMiner: Map<number, number>;
}

export function corpMiningCharts(input: CorpMiningChartInput): {
  charts?: Partial<Record<WidgetSize, ChartModel>>;
  chartTables?: Partial<Record<WidgetSize, TableModel>>;
} {
  const { t, rows, dates, prices, oreName, minerName } = input;
  if (!prices) return {};
  const perDay = new Map<string, number>();
  const perOre = new Map<number, OreTotal>();
  const unpriced = new Set<number>();
  for (const row of rows) {
    const price = prices.get(row.typeId);
    if (price === undefined) {
      unpriced.add(row.typeId);
      continue;
    }
    const isk = row.quantity * price;
    perDay.set(row.date, (perDay.get(row.date) ?? 0) + isk);
    const ore = perOre.get(row.typeId) ?? { isk: 0, units: 0, byMiner: new Map() };
    ore.isk += isk;
    ore.units += row.quantity;
    ore.byMiner.set(row.characterId, (ore.byMiner.get(row.characterId) ?? 0) + isk);
    perOre.set(row.typeId, ore);
  }
  const values = dates.map((date) => perDay.get(date) ?? 0);
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return {};

  const ores = [...perOre]
    .sort((a, b) => b[1].isk - a[1].isk || a[0] - b[0])
    .map(([typeId, ore]): OreRow => {
      const [id, isk] = [...ore.byMiner].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]!;
      return {
        typeId,
        name: oreName(typeId),
        isk: ore.isk,
        units: ore.units,
        top: { name: minerName(id), isk },
      };
    });
  const since = joinNotes(
    input.hub && t(`${G}.priced`, { hub: input.hub }),
    unpriced.size > 0 && t(`${G}.unpriced`, { count: unpriced.size }),
    input.coverage
  );
  const miners = new Set(rows.filter((row) => prices.has(row.typeId)).map((r) => r.characterId));
  return {
    charts: miningCharts({
      t,
      dates,
      values,
      ores: ores.map((ore) => ({ key: String(ore.typeId), name: ore.name, isk: ore.isk })),
      note: joinNotes(t(`${G}.daily`, { count: dates.length }), since),
      since,
      summary: t(`${G}.summary`, {
        total: formatIskCompact(total),
        average: formatIskCompact(total / dates.length),
        count: dates.length,
      }),
    }),
    chartTables: {
      L: besideTable(oreTable(t, ores, false), { omit: ['isk'], fitWidth: true }),
      F: besideTable(oreTable(t, ores, miners.size > 1), { omit: ['isk'], fitWidth: true }),
    },
  };
}
