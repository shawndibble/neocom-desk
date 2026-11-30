import { formatIskCompact } from '@/lib/isk';
import {
  blank,
  corpUnreadable,
  count,
  joinNotes,
  sizeLadder,
  statusOf,
  tableBeside,
  type Builder,
} from './builderKit';
import { placeBars, placeStack, placeTreemap, rankPlaces, type PlaceValue } from './placeCharts';
import { countShortTypes, type CorpAssetsSummary } from './corpAssetsSummary';
import { targetsForCorp } from '@/features/corp/stockTargets';
import type { DeadlineSeverity } from '@/engine/character/severity';
import { corpReads, flagPartlyFailed, oldestRead } from './corpAcrossKit';
import type { KindView, TableRowModel } from './types';
import type { WidgetStateInput } from '../state';
import type { Translate } from '@/lib/translate';

const K = 'overview.widgets.corpAssets';
const ASSETS = '/corp/assets';

function pricedValue(value: number | null): number | null {
  return value !== null && value > 0 ? value : null;
}

interface Line {
  key: 'safety' | 'impounded' | 'deliveries' | 'belowTarget';
  count: number;
  value: number | null;
  tone: DeadlineSeverity;
  to: string;
}

function linesFor(summary: CorpAssetsSummary, below: number): Line[] {
  return [
    {
      key: 'safety',
      count: summary.assetSafety.stacks,
      value: pricedValue(summary.assetSafety.value),
      tone: 'critical',
      to: `${ASSETS}/safety`,
    },
    {
      key: 'impounded',
      count: summary.impounded.stacks,
      value: pricedValue(summary.impounded.value),
      tone: 'critical',
      to: `${ASSETS}/impounded`,
    },
    {
      key: 'deliveries',
      count: summary.deliveries.stacks,
      value: null,
      tone: 'warning',
      to: `${ASSETS}/deliveries`,
    },
    { key: 'belowTarget', count: below, value: null, tone: 'warning', to: `${ASSETS}?below=1` },
  ];
}

function sumLines(perCorporation: readonly Line[][]): Line[] {
  return perCorporation[0]!.map((line, i) => {
    const values = perCorporation.flatMap((lines) => {
      const value = lines[i]!.value;
      return value === null ? [] : [value];
    });
    return {
      ...line,
      count: perCorporation.reduce((sum, lines) => sum + lines[i]!.count, 0),
      value: values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0),
    };
  });
}

interface AssetsRead {
  fetchedAt: Date | null;
  fromCache: boolean;
  truncated: boolean;
  nothingHeld: boolean;
  places: readonly PlaceValue[];
}

const PLACES = 'overview.widgets.chart.places';

function placeCharts(
  t: Translate,
  places: readonly PlaceValue[],
  truncated: boolean
): Partial<KindView> {
  if (places.length < 2) return {};
  const partial = truncated ? t(`${PLACES}.partial`) : undefined;
  const treemap = placeTreemap(t, places, joinNotes(t(`${PLACES}.note`), partial));
  return {
    charts: sizeLadder({
      S: placeStack(t, places, partial),
      M: placeBars(t, places, partial),
      L: treemap,
      F: treemap,
    }),
  };
}

function onePlaceNote(t: Translate, places: readonly PlaceValue[]): string | undefined {
  const [only] = places;
  if (!only || places.length !== 1) return undefined;
  return t(`${PLACES}.onePlace`, { place: only.label, value: formatIskCompact(only.value) });
}

function assetsView(
  t: Translate,
  status: WidgetStateInput,
  all: readonly Line[],
  read: AssetsRead
): KindView {
  const lines = all.filter((line) => line.count > 0);
  const onePlace = onePlaceNote(t, read.places);
  const countText = (line: Line) => t(`${K}.${line.key}Count`, { count: line.count });
  const tone: DeadlineSeverity = lines.some((l) => l.tone === 'critical')
    ? 'critical'
    : lines.length > 0
      ? 'warning'
      : 'clear';
  const rows: TableRowModel[] = lines.map((line) => ({
    key: line.key,
    tone: line.tone,
    to: line.to,
    cells: [
      t(`${K}.line.${line.key}`),
      countText(line),
      line.value === null ? '' : { text: formatIskCompact(line.value), iskAmount: line.value },
    ],
  }));

  return {
    ...blank(ASSETS, { ...status, isEmpty: lines.length === 0 }),
    fetchedAt: read.fetchedAt,
    fromCache: read.fromCache,
    emptyMessage:
      lines.length === 0 ? t(read.nothingHeld ? `${K}.empty` : `${K}.allClear`) : undefined,
    number: {
      value: count(lines.length),
      unit: t(`${K}.unit`, { count: lines.length }),
      secondary: read.truncated ? { text: t(`${K}.truncated`) } : undefined,
      notes: onePlace ? [onePlace] : undefined,
      tone,
    },
    rows: lines.map((line) => ({
      key: line.key,
      title: t(`${K}.line.${line.key}`),
      detail: line.value === null ? undefined : formatIskCompact(line.value),
      value: countText(line),
      tone: line.tone,
      to: line.to,
    })),
    ...tableBeside({
      columns: [
        { key: 'line', label: t(`${K}.col.line`), priority: 0 },
        { key: 'count', label: t(`${K}.col.count`), align: 'end', priority: 1 },
        { key: 'value', label: t(`${K}.col.value`), align: 'end', priority: 2, hideNarrow: true },
      ],
      rows,
    }),
    summary:
      lines.length === 0
        ? t(`${K}.summaryClear`)
        : t(`${K}.summary`, {
            parts: lines
              .map((line) => `${t(`${K}.line.${line.key}`)}: ${countText(line)}`)
              .join(', '),
          }),
    ...placeCharts(t, read.places, read.truncated),
  };
}

export const corpAssets: Builder = (feeds, { t }) => {
  const feed = feeds.corpAssets;
  const data = feed?.data ?? null;
  if (!data) return blank(ASSETS, statusOf(feed));
  if (!data.readable || data.summary === null || data.corporationId === null) {
    return corpUnreadable(ASSETS, feed, data.needsReauth, t);
  }
  const targetFeed = feeds.corpStockTargets;
  if (!targetFeed?.data) return blank(ASSETS, statusOf(targetFeed));
  const { summary } = data;
  const targets = targetsForCorp(targetFeed.data, data.corporationId);
  const below = countShortTypes(targets, summary.usableByType);
  return assetsView(t, statusOf(feed), linesFor(summary, below), {
    fetchedAt: data.fetchedAt,
    fromCache: data.fromCache,
    truncated: data.truncated,
    nothingHeld: summary.totalStacks === 0 && targets.size === 0,
    places: rankPlaces(t, [data.locations ?? []]),
  });
};

export const corpAssetsAcross: Builder = (feeds, ctx) => {
  const { t } = ctx;
  const feed = feeds.corpAssetsAll;
  const targetFeed = feeds.corpStockTargets;
  const reads = corpReads(feed, ASSETS, t, (state) =>
    corpAssets({ ...feeds, corpAssets: state }, ctx)
  );
  if ('view' in reads) return reads.view;
  if (!targetFeed?.data) return blank(ASSETS, statusOf(targetFeed));
  const targetData = targetFeed.data;
  const held = reads.reads.flatMap(({ feed: read }) =>
    read.summary === null || read.corporationId === null
      ? []
      : [{ read, summary: read.summary, targets: targetsForCorp(targetData, read.corporationId) }]
  );
  if (held.length === 0) return corpUnreadable(ASSETS, feed, false, t);
  const lines = sumLines(
    held.map(({ summary, targets }) =>
      linesFor(summary, countShortTypes(targets, summary.usableByType))
    )
  );
  const { fetchedAt, fromCache } = oldestRead(reads.reads);
  return flagPartlyFailed(
    assetsView(t, statusOf(feed), lines, {
      fetchedAt,
      fromCache,
      truncated: held.some(({ read }) => read.truncated),
      nothingHeld: held.every(
        ({ summary, targets }) => summary.totalStacks === 0 && targets.size === 0
      ),
      places: rankPlaces(
        t,
        held.map(({ read }) => read.locations ?? [])
      ),
    }),
    reads.data.partlyFailed
  );
};
