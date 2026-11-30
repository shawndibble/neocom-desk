import { formatIskCompact } from '@/lib/isk';
import { formatTimestamp } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import { placeLabel } from '@/features/assets/placeLabel';
import type { DonutChartModel, StackPart, TreemapChartModel, TreemapTile } from '../charts/types';
import { TREEMAP_TILES } from '../charts/sizing';
import type { NetWorthCharacter } from './kindLoaders';
import { shareCell } from './cellKit';
import { foldTail, joinNotes } from './builderKit';
import type { TableModel } from './types';

const C = 'overview.widgets.chart';
const N = 'overview.widgets.netWorth';
const ELSEWHERE = 'elsewhere';

function wholePercents(values: readonly number[]): number[] {
  const sum = values.reduce((acc, value) => acc + Math.max(0, value), 0);
  if (sum <= 0) return values.map(() => 0);
  const exact = values.map((value) => (Math.max(0, value) / sum) * 100);
  const floors = exact.map(Math.floor);
  const short = 100 - floors.reduce((acc, value) => acc + value, 0);
  const byRemainder = exact
    .map((value, i) => ({ i, rest: value - floors[i]! }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of byRemainder.slice(0, short)) floors[i] = floors[i]! + 1;
  return floors;
}

export function layerDonut(
  t: Translate,
  parts: readonly StackPart[],
  total: number,
  summary: string
): DonutChartModel | null {
  const percents = wholePercents(parts.map((part) => part.value));
  if (percents.every((value) => value === 0)) return null;
  const underOne = parts.filter((part, i) => part.value > 0 && percents[i] === 0);
  return {
    kind: 'donut',
    parts: parts.flatMap((part, i) =>
      percents[i]! > 0
        ? [{ key: part.key, label: part.label, value: percents[i]!, color: part.color }]
        : []
    ),
    centre: formatIskCompact(total),
    centreNote: t('overview.isk'),
    note: joinNotes(
      t(`${N}.chart.donutNote`),
      underOne.length > 0 &&
        t(`${N}.chart.underOne`, { layers: underOne.map((part) => part.label).join(', ') })
    ),
    summary,
  };
}

interface StationValue {
  key: string;
  label: string;
  value: number;
}

function stationValues(
  t: Translate,
  characters: readonly NetWorthCharacter[]
): StationValue[] | null {
  const byKey = new Map<string, StationValue>();
  for (const character of characters) {
    if (!character.locations) {
      if (character.layers.assets > 0) return null;
      continue;
    }
    for (const place of character.locations) {
      const docked = place.kind === 'station' || place.kind === 'structure';
      const key = docked ? `${place.kind}:${place.id}` : ELSEWHERE;
      const held = byKey.get(key);
      if (held) {
        held.value += place.value;
        if (docked && place.name && held.label !== place.name) held.label = place.name;
        continue;
      }
      byKey.set(key, {
        key,
        label: docked
          ? placeLabel(place.kind === 'station' ? 'station' : 'other', place.id, place.name, t)
          : t(`${N}.chart.elsewhere`),
        value: place.value,
      });
    }
  }
  const ranked = [...byKey.values()]
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  return ranked.length > 0 ? ranked : null;
}

function locationsAsOf(t: Translate, characters: readonly NetWorthCharacter[]): string | null {
  const times = characters.flatMap((c) => (c.locationsAt === undefined ? [] : [c.locationsAt]));
  if (times.length === 0) return null;
  return t(`${N}.chart.locationsAsOf`, { time: formatTimestamp(new Date(Math.min(...times))) });
}

export interface AssetsByStation {
  treemap: TreemapChartModel;
  table: TableModel;
}

export function assetsByStation(
  t: Translate,
  characters: readonly NetWorthCharacter[],
  asOf: string
): AssetsByStation | null {
  const stations = stationValues(t, characters);
  if (!stations) return null;
  const total = stations.reduce((sum, row) => sum + row.value, 0);
  const splitAsOf = locationsAsOf(t, characters);
  const tiles = stations.map((row): TreemapTile => ({
    key: row.key,
    label: row.label,
    value: row.value,
    text: formatIskCompact(row.value),
    color: 's1',
  }));
  return {
    treemap: {
      kind: 'treemap',
      items: foldTail(tiles, TREEMAP_TILES, (rest) => {
        const value = rest.reduce((sum, tile) => sum + tile.value, 0);
        return {
          key: 'other',
          label: t(`${C}.otherSteps`, { count: rest.length }),
          value,
          text: formatIskCompact(value),
          color: 'neutral',
        };
      }),
      note: joinNotes(t(`${N}.chart.byStation`), splitAsOf ?? asOf, t(`${N}.chart.historyAtLarge`)),
      summary: t(`${N}.chart.treemapSummary`, {
        stations: stations.map((row) => `${row.label} ${formatIskCompact(row.value)}`).join(', '),
      }),
    },
    table: {
      columns: [
        { key: 'station', label: t(`${N}.col.station`), priority: 0 },
        { key: 'value', label: t(`${N}.col.value`), align: 'end', priority: 1 },
        { key: 'share', label: t(`${N}.col.share`), align: 'end', priority: 2 },
      ],
      rows: stations.map((row) => ({
        key: row.key,
        cells: [
          row.label,
          { text: formatIskCompact(row.value), iskAmount: row.value },
          shareCell(row.value, total),
        ],
      })),
      ...(splitAsOf && { footer: splitAsOf }),
    },
  };
}
