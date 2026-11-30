import type { OrderProblem } from '@/engine/market/orderProblems';
import type { OpenOrderRow } from '@/features/market/openOrdersModel';
import type {
  BulletChartModel,
  ChartColor,
  DonutChartModel,
  StackRowsChartModel,
} from '../charts/types';
import { joinNotes, sizeLadder } from './builderKit';
import { ratioBullets } from './chartBuilders';
import { shortStation, signedPercent } from './ordersModels';
import type { Translate } from '@/lib/translate';
import { besideTable } from '../tableModel';
import type { KindView, TableModel } from './types';

const C = 'overview.widgets.chart.orders';
const S = 'overview.widgets.chart.ordersStates';
const BULLET_ROWS = 6;
const STATION_ROWS = 6;

type Bucket =
  'undercut' | 'outbid' | 'notChecked' | 'belowFloor' | 'expiring' | 'turnIn' | 'healthy';

const BUCKETS: readonly { key: Bucket; color: ChartColor }[] = [
  { key: 'undercut', color: 'warning' },
  { key: 'outbid', color: 's1' },
  { key: 'belowFloor', color: 's4' },
  { key: 'expiring', color: 's2' },
  { key: 'turnIn', color: 's3' },
  { key: 'notChecked', color: 'neutral' },
  { key: 'healthy', color: 'accent' },
];

const BY_PROBLEM: Readonly<Record<OrderProblem, Bucket>> = {
  undercutStation: 'undercut',
  undercutSystem: 'undercut',
  undercutRegion: 'undercut',
  outbid: 'outbid',
  belowFloor: 'belowFloor',
  expiringOrStale: 'expiring',
  turnInPays: 'turnIn',
  healthy: 'healthy',
};

function bucketOf(row: OpenOrderRow): Bucket {
  if (row.competitionUnchecked === true && row.problem === 'healthy') return 'notChecked';
  return BY_PROBLEM[row.problem];
}

function countBuckets(rows: readonly OpenOrderRow[]): Map<Bucket, number> {
  const counts = new Map<Bucket, number>();
  for (const row of rows) {
    const bucket = bucketOf(row);
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }
  return counts;
}

function partsText(t: Translate, counts: ReadonlyMap<Bucket, number>): string {
  return BUCKETS.filter((b) => (counts.get(b.key) ?? 0) > 0)
    .map((b) => `${t(`${S}.${b.key}`)} ${counts.get(b.key)}`)
    .join(', ');
}

function donut(t: Translate, rows: readonly OpenOrderRow[]): DonutChartModel {
  const counts = countBuckets(rows);
  return {
    kind: 'donut',
    parts: BUCKETS.filter((b) => (counts.get(b.key) ?? 0) > 0).map((b) => ({
      key: b.key,
      label: t(`${S}.${b.key}`),
      value: counts.get(b.key)!,
      color: b.color,
    })),
    centre: String(rows.length),
    centreNote: t(`${C}.open`),
    summary: t(`${C}.donutSummary`, { open: rows.length, parts: partsText(t, counts) }),
  };
}

const priced = (row: OpenOrderRow): row is OpenOrderRow & { station: { bestPrice: number } } =>
  row.station.bestPrice !== null && row.price > 0;

const gapText = (t: Translate, row: OpenOrderRow): string =>
  row.station.beatsMe ? signedPercent(row) : t(`${C}.best`);

function bullet(t: Translate, rows: readonly OpenOrderRow[]): BulletChartModel | null {
  const ranked = rows
    .filter(priced)
    .sort(
      (a, b) =>
        Number(b.station.beatsMe) - Number(a.station.beatsMe) ||
        (b.station.beatsMe ? b.station.gapPct - a.station.gapPct : 0) ||
        b.iskTiedUp - a.iskTiedUp ||
        a.orderId - b.orderId
    );
  if (ranked.length === 0) return null;
  const shown = ranked.slice(0, BULLET_ROWS);
  const bullets = ratioBullets(t, {
    rows: shown.map((row) => ({
      key: String(row.orderId),
      label: row.isBuyOrder ? t(`${C}.buyLabel`, { item: row.typeName }) : row.typeName,
      value: row.station.bestPrice / row.price,
      color: !row.station.beatsMe ? 'accent' : row.isBuyOrder ? 's1' : 'warning',
      text: gapText(t, row),
    })),
    listed: rows.length,
    noteKey: `${C}.bulletNote`,
  });
  return {
    ...bullets,
    summary: t(`${C}.bulletSummary`, {
      count: shown.length,
      rows: bullets.rows.map((row) => `${row.label} ${row.text}`).join(', '),
    }),
  };
}

function byStation(t: Translate, rows: readonly OpenOrderRow[]): StackRowsChartModel | null {
  const groups = new Map<number, OpenOrderRow[]>();
  for (const row of rows) groups.set(row.locationId, [...(groups.get(row.locationId) ?? []), row]);
  if (groups.size < 2) return null;
  const stations = [...groups.values()]
    .map((orders) => ({
      orders,
      label: shortStation(t, orders[0]!.stationName),
      counts: countBuckets(orders),
    }))
    .sort((a, b) => b.orders.length - a.orders.length || a.label.localeCompare(b.label));
  const shown = stations.slice(0, STATION_ROWS);
  const more = stations.length - shown.length;
  const totals = countBuckets(rows);
  return {
    kind: 'stackRows',
    rows: shown.map((station) => ({
      key: String(station.orders[0]!.locationId),
      label: station.label,
      parts: BUCKETS.map((b) => ({
        key: b.key,
        value: station.counts.get(b.key) ?? 0,
        color: b.color,
      })),
      text: t(`${C}.stationOrders`, { count: station.orders.length }),
    })),
    legend: BUCKETS.filter((b) => (totals.get(b.key) ?? 0) > 0).map((b) => ({
      key: b.key,
      label: t(`${S}.${b.key}`),
      value: totals.get(b.key)!,
      text: String(totals.get(b.key)),
      color: b.color,
    })),
    note: joinNotes(t(`${C}.stationsNote`), more > 0 && t(`${C}.moreStations`, { count: more })),
    summary: t(`${C}.stationsSummary`, {
      count: stations.length,
      stations: stations
        .map((s) => `${s.label}: ${s.orders.length} (${partsText(t, s.counts)})`)
        .join('; '),
    }),
  };
}

export function ordersCharts(
  t: Translate,
  rows: readonly OpenOrderRow[],
  table: TableModel
): Pick<KindView, 'chart' | 'charts' | 'besideTables'> {
  if (rows.length === 0) return {};
  const shares = donut(t, rows);
  const stations = byStation(t, rows);
  const beside = besideTable(table, { omit: ['vsBest', 'side', 'station'], fitWidth: true });
  return {
    chart: bullet(t, rows) ?? shares,
    charts: sizeLadder({ S: shares, F: stations }),
    besideTables: { L: beside, F: stations ? table : beside },
  };
}
