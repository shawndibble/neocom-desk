import { openOrderProblemCounts, notCheckedCount } from '@/features/market/openOrdersModel';
import { corpOrderRows } from '@/features/market/corpOpenOrders';
import { formatIskCompact } from '@/lib/isk';
import {
  acrossCorporations,
  blank,
  corpUnreadable,
  count,
  statusOf,
  type Builder,
} from './builderKit';
import { ordersCharts } from './ordersCharts';
import { ordersChartTables, ordersListed, ordersTable } from './ordersModels';

const C = 'overview.widgets.corpOrders';
const TO = '/market/orders?scope=corp';

export const corpOrders: Builder = (feeds, { t, now, scopeAll }) => {
  const feed = scopeAll ? feeds.corpOrdersAll : feeds.corpOrders;
  const data = feed?.data ?? null;
  if (!data) return blank(TO, statusOf(feed));
  if (!data.readable) return corpUnreadable(TO, feed, data.needsReauth, t);

  const rows = corpOrderRows(data, now);
  const counts = openOrderProblemCounts(rows);
  const undercut = counts.undercutStation + counts.undercutSystem + counts.undercutRegion;
  const unchecked = notCheckedCount(rows);
  const escrow = data.orders.reduce((sum, order) => sum + (order.escrow ?? 0), 0);
  const listed = ordersListed(rows);
  const issuedBy = new Map(
    data.orders.map((order) => [order.order_id, data.issuerNames.get(order.issued_by ?? 0) ?? ''])
  );
  for (const [id, name] of issuedBy) if (name === '') issuedBy.delete(id);
  const table = ordersTable(t, rows, now, null, issuedBy, TO);
  const charts = ordersCharts(t, rows);

  return acrossCorporations(
    {
      ...blank(TO, statusOf(feed, { isEmpty: rows.length === 0 })),
      fetchedAt: data.fetchedAt,
      fromCache: data.fromCache,
      number: {
        value: count(rows.length),
        unit: t(`${C}.unit`, { count: rows.length }),
        secondary:
          escrow > 0
            ? { text: t(`${C}.escrow`, { isk: formatIskCompact(escrow) }) }
            : listed > 0
              ? { text: t(`${C}.listed`, { isk: formatIskCompact(listed) }) }
              : undefined,
        notes:
          unchecked > 0
            ? [t('overview.widgets.orders.notChecked', { count: unchecked })]
            : undefined,
        tone: undercut > 0 ? 'warning' : 'clear',
      },
      rows: [],
      table,
      summary: t(`${C}.summary`, { count: rows.length, undercut }),
      ...charts,
      chartTables: ordersChartTables(table, charts.charts),
    },
    data,
    t
  );
};
