import { formatSignedPercent } from '@/lib/formatSignedPercent';
import { formatIskCompact } from '@/lib/isk';
import type { BulletChartModel, ChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { ratioBullets } from './chartBuilders';
import { byUrgency, NEAR_TARGET, type WatchedPrice } from './moneyModels';
import type { Translate } from '@/lib/translate';

const C = 'overview.widgets.chart.priceWatch';
const W = 'overview.widgets.priceWatch';
const MAX_ROWS = 6;

type Priced = WatchedPrice & { price: number };

const isPriced = (alert: WatchedPrice): alert is Priced =>
  alert.price !== null && alert.targetPrice > 0;

const ratioOf = (alert: Priced) => alert.price / alert.targetPrice;

function gapText(t: Translate, alert: Priced): string {
  const gap = formatSignedPercent((ratioOf(alert) - 1) * 100);
  return alert.crossed ? t(`${C}.hit`, { gap }) : gap;
}

function targetText(t: Translate, alert: WatchedPrice): string {
  return `${t(`${W}.target.${alert.direction}`)} ${formatIskCompact(alert.targetPrice)}`;
}

function bullet(
  t: Translate,
  alerts: readonly Priced[],
  listed: number,
  withTarget: boolean
): BulletChartModel {
  return {
    ...ratioBullets(t, {
      rows: alerts.map((alert) => ({
        key: `${alert.typeId}:${alert.direction}:${alert.targetPrice}`,
        label: withTarget ? `${alert.name} ${targetText(t, alert)}` : alert.name,
        value: ratioOf(alert),
        color: alert.crossed
          ? 'warning'
          : Math.abs(ratioOf(alert) - 1) <= NEAR_TARGET
            ? 'accent'
            : 'neutral',
        text: gapText(t, alert),
      })),
      listed,
      noteKey: `${C}.note`,
    }),
    summary: t(`${C}.summary`, {
      count: alerts.length,
      rows: alerts
        .map((alert) => `${alert.name} ${targetText(t, alert)}: ${gapText(t, alert)}`)
        .join(', '),
    }),
  };
}

export function priceWatchCharts(
  t: Translate,
  alerts: readonly WatchedPrice[]
): { chart?: ChartModel; charts?: Partial<Record<WidgetSize, ChartModel>> } {
  const ranked = byUrgency(alerts).filter(isPriced);
  if (ranked.length === 0) return {};
  return {
    chart: bullet(t, ranked.slice(0, MAX_ROWS), alerts.length, false),
    charts: { S: bullet(t, ranked.slice(0, 1), 1, true) },
  };
}
