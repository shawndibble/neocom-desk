import { formatIskCompact } from '@/lib/isk';
import { formatTimestamp } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import type { DonutChartModel, StackPart, TreemapChartModel } from '../charts/types';
import type { NetWorthCharacter } from './kindLoaders';
import { joinNotes } from './builderKit';
import { placeTable, placeTreemap, rankPlaces, type PlaceValue } from './placeCharts';
import type { TableModel } from './types';

const C = 'widgetCharts.common';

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
        ? [
            {
              key: part.key,
              label: part.label,
              value: percents[i]!,
              text: part.text,
              color: part.color,
            },
          ]
        : []
    ),
    centre: formatIskCompact(total),
    centreNote: t('overview.isk'),
    note: joinNotes(
      t('widgetCharts.netWorth.donutNote'),
      underOne.length > 0 &&
        t('widgetCharts.netWorth.underOne', {
          layers: underOne.map((part) => part.label).join(', '),
        })
    ),
    summary,
  };
}

function stationValues(
  t: Translate,
  characters: readonly NetWorthCharacter[]
): PlaceValue[] | null {
  if (characters.some((c) => !c.locations && c.layers.assets > 0)) return null;
  const ranked = rankPlaces(
    t,
    characters.map((c) => c.locations ?? [])
  );
  return ranked.length > 0 ? ranked : null;
}

function locationsAsOf(t: Translate, characters: readonly NetWorthCharacter[]): string | null {
  const times = characters.flatMap((c) => (c.locationsAt === undefined ? [] : [c.locationsAt]));
  if (times.length === 0) return null;
  return t('widgetCharts.netWorth.locationsAsOf', {
    time: formatTimestamp(new Date(Math.min(...times))),
  });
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
  const splitAsOf = locationsAsOf(t, characters);
  return {
    treemap: placeTreemap(t, stations, joinNotes(t(`${C}.places.note`), splitAsOf ?? asOf)),
    table: placeTable(t, stations, splitAsOf),
  };
}
