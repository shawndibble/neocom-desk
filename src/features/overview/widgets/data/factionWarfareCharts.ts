import type { FwWidgetRow } from '@/features/character/factionWarfare';
import { formatNumber } from '@/lib/numberLocale';
import type { Translate } from '@/lib/translate';
import type {
  BulletRow,
  ChartModel,
  HBarRow,
  HBarsChartModel,
  MultiplesChartModel,
  MultiplesPanel,
} from '../charts/types';
import type { WidgetSize } from '../kinds';
import { sizeLadder } from './builderKit';

const C = 'widgetCharts.factionWarfare';

interface Metric {
  key: 'victoryPoints' | 'kills';
  color: 'accent' | 'warning';
}

const METRICS: readonly Metric[] = [
  { key: 'victoryPoints', color: 'accent' },
  { key: 'kills', color: 'warning' },
];

const share = (value: number, max: number) => (max > 0 ? value / max : 0);

function comparison(t: Translate, rows: readonly FwWidgetRow[]): HBarsChartModel {
  const sum = (pick: 'yesterday' | 'lastWeek') =>
    rows.reduce((total, row) => total + row.victoryPoints[pick], 0);
  const yesterday = sum('yesterday');
  const lastWeek = sum('lastWeek');
  const max = Math.max(yesterday, lastWeek);
  const line = (key: string, label: string, value: number): HBarRow => ({
    key,
    label,
    share: share(value, max),
    text: formatNumber(value),
    color: 'accent',
  });
  return {
    kind: 'hbars',
    rows: [
      line('yesterday', t(`${C}.yesterday`), yesterday),
      line('lastWeek', t(`${C}.lastWeek`), lastWeek),
    ],
    note: t(`${C}.comparison.note`),
    summary: t(`${C}.comparison.summary`, {
      yesterday: formatNumber(yesterday),
      lastWeek: formatNumber(lastWeek),
    }),
  };
}

function perCharacter(
  t: Translate,
  rows: readonly FwWidgetRow[],
  showCharacter: boolean
): HBarsChartModel {
  if (!showCharacter) return comparison(t, rows);
  const max = Math.max(...rows.map((row) => row.victoryPoints.lastWeek));
  return {
    kind: 'hbars',
    rows: rows.map((row) => ({
      key: row.key,
      label: row.characterName,
      share: share(row.victoryPoints.lastWeek, max),
      text: formatNumber(row.victoryPoints.lastWeek),
      color: 'accent',
    })),
    note: t(`${C}.perCharacter.note`),
    summary: t(`${C}.perCharacter.summary`, {
      list: rows
        .map((row) => `${row.characterName} ${formatNumber(row.victoryPoints.lastWeek)}`)
        .join(', '),
    }),
  };
}

function panel(
  t: Translate,
  rows: readonly FwWidgetRow[],
  metric: Metric,
  showCharacter: boolean
): MultiplesPanel {
  const max = Math.max(
    ...rows.flatMap((row) => [row[metric.key].yesterday, row[metric.key].lastWeek])
  );
  const bullet = (row: FwWidgetRow, pick: 'yesterday' | 'lastWeek'): BulletRow => {
    const when = t(`${C}.${pick}`);
    return {
      key: `${row.key}:${pick}`,
      label: showCharacter ? `${row.characterName} · ${when}` : when,
      value: row[metric.key][pick],
      max,
      color: metric.color,
      text: formatNumber(row[metric.key][pick]),
    };
  };
  return {
    key: metric.key,
    title: t(`${C}.metric.${metric.key}`),
    rows: rows.flatMap((row) => [bullet(row, 'lastWeek'), bullet(row, 'yesterday')]),
  };
}

function grouped(t: Translate, rows: readonly FwWidgetRow[], showCharacter: boolean) {
  const model: MultiplesChartModel = {
    kind: 'multiples',
    panels: METRICS.map((metric) => panel(t, rows, metric, showCharacter)),
    note: t(`${C}.grouped.note`),
    summary: t(`${C}.grouped.summary`, {
      list: rows
        .map((row) =>
          t(`${C}.grouped.line`, {
            name: row.characterName,
            vpWeek: formatNumber(row.victoryPoints.lastWeek),
            vpDay: formatNumber(row.victoryPoints.yesterday),
            killsWeek: formatNumber(row.kills.lastWeek),
            killsDay: formatNumber(row.kills.yesterday),
          })
        )
        .join('; '),
    }),
  };
  return model;
}

export function factionWarfareCharts(
  t: Translate,
  rows: readonly FwWidgetRow[],
  showCharacter: boolean
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  if (rows.length === 0) return undefined;
  const wide = grouped(t, rows, showCharacter);
  return sizeLadder({
    S: comparison(t, rows),
    M: perCharacter(t, rows, showCharacter),
    L: wide,
    F: wide,
  });
}
