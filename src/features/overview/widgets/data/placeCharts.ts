import { formatIskCompact } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import { placeLabel } from '@/features/assets/placeLabel';
import type {
  HBarsChartModel,
  StackChartModel,
  StackPart,
  TreemapChartModel,
  TreemapTile,
} from '../charts/types';
import { hbarRows, TREEMAP_TILES } from '../charts/sizing';
import type { NamedAssetLocation } from './assetLocationNames';
import { shareCell } from './cellKit';
import { foldTail, joinNotes } from './builderKit';
import { hbarsFromRows } from './chartBuilders';
import type { TableModel } from './types';

const C = 'overview.widgets.chart';
const P = `${C}.places`;
const ELSEWHERE = 'elsewhere';
const STACK_TOP = 3;

export interface PlaceValue {
  key: string;
  label: string;
  value: number;
}

export function rankPlaces(
  t: Translate,
  lists: readonly (readonly NamedAssetLocation[])[]
): PlaceValue[] {
  const byKey = new Map<string, PlaceValue>();
  for (const place of lists.flat()) {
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
        : t(`${P}.elsewhere`),
      value: place.value,
    });
  }
  return [...byKey.values()]
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

const totalOf = (places: readonly PlaceValue[]) => places.reduce((sum, row) => sum + row.value, 0);

const listed = (places: readonly PlaceValue[]) =>
  places.map((row) => `${row.label} ${formatIskCompact(row.value)}`).join(', ');

export function placeTreemap(
  t: Translate,
  places: readonly PlaceValue[],
  note: string
): TreemapChartModel {
  const tiles = places.map((row): TreemapTile => ({
    key: row.key,
    label: row.label,
    value: row.value,
    text: formatIskCompact(row.value),
    color: 's1',
  }));
  return {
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
    note,
    summary: t(`${P}.summary`, { stations: listed(places) }),
  };
}

export function placeTable(
  t: Translate,
  places: readonly PlaceValue[],
  footer?: string | null
): TableModel {
  const total = totalOf(places);
  return {
    columns: [
      { key: 'station', label: t(`${P}.col.station`), priority: 0 },
      { key: 'value', label: t(`${P}.col.value`), align: 'end', priority: 1 },
      { key: 'share', label: t(`${P}.col.share`), align: 'end', priority: 2 },
    ],
    rows: places.map((row) => ({
      key: row.key,
      cells: [
        row.label,
        { text: formatIskCompact(row.value), iskAmount: row.value },
        shareCell(row.value, total),
      ],
    })),
    ...(footer && { footer }),
  };
}

export function placeBars(
  t: Translate,
  places: readonly PlaceValue[],
  extra?: string
): HBarsChartModel | null {
  const shown = places.slice(0, hbarRows('M'));
  return hbarsFromRows(
    t,
    shown.map((row) => ({
      key: row.key,
      label: row.label,
      value: row.value,
      text: formatIskCompact(row.value),
    })),
    joinNotes(
      t(`${P}.note`),
      places.length > shown.length &&
        t(`${C}.moreInTable`, { shown: shown.length, count: places.length }),
      extra
    )
  );
}

export function placeStack(
  t: Translate,
  places: readonly PlaceValue[],
  extra?: string
): StackChartModel | null {
  const total = totalOf(places);
  const [top] = places;
  if (!top || total <= 0) return null;
  const pct = (value: number) => `${Math.round((value / total) * 100)}%`;
  const colors = ['s1', 'accent', 's2'] as const;
  const parts: StackPart[] = places.slice(0, STACK_TOP).map((row, i) => ({
    key: row.key,
    label: row.label,
    value: row.value,
    text: pct(row.value),
    color: colors[i]!,
  }));
  const rest = places.slice(STACK_TOP);
  const restValue = totalOf(rest);
  if (restValue > 0) {
    parts.push({
      key: 'rest',
      label: t(`${P}.rest`, { count: rest.length }),
      value: restValue,
      text: pct(restValue),
      color: 'neutral',
    });
  }
  const note = joinNotes(
    t(`${P}.topShare`, {
      place: top.label,
      share: Math.round((top.value / total) * 100),
    }),
    extra
  );
  return {
    kind: 'stack',
    parts,
    note,
    summary: t(`${C}.listSummary`, {
      note,
      items: parts.map((part) => `${part.label} ${part.text}`).join(', '),
    }),
  };
}
