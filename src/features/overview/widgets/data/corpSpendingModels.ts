import { SPENDING_WINDOW_DAYS } from '@/engine/corp/spendingBySource';
import { spendingKindLabel } from '@/features/corp/spendingLabel';
import { formatIskCompact } from '@/lib/isk';
import { formatSignedPercent } from '@/lib/formatSignedPercent';
import { shareText } from '@/lib/share';
import { besideTable } from '../tableModel';
import { blank, corpUnreadable, statusOf, UNKNOWN, type Builder } from './builderKit';
import { shareCell } from './cellKit';
import { hbarsFromRows } from './chartBuilders';
import type { TableCell, TableModel } from './types';

const TO = '/corp/wallet';
const K = 'overview.widgets.corpSpending';

const iskCell = (value: number): TableCell => ({ text: formatIskCompact(value), iskAmount: value });

export const corpSpending: Builder = (feeds, { t }) => {
  const feed = feeds.corpSpending;
  const data = feed?.data ?? null;
  if (!data) return blank(TO, statusOf(feed));
  if (!data.readable) return corpUnreadable(TO, feed, data.needsReauth, t);
  const age = { fetchedAt: data.fetchedAt, fromCache: data.fromCache };
  if (data.rows === null) {
    return {
      ...blank(TO, statusOf(feed)),
      number: { value: UNKNOWN, tone: 'clear', notes: [t(`${K}.unavailable`)] },
      summary: t(`${K}.unavailable`),
      ...age,
    };
  }
  const rows = data.rows.map((row) => ({ ...row, label: spendingKindLabel(t, row.kind) }));
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  const top = rows[0];
  const hasChange = rows.some((row) => row.previous !== null);
  const changeCell = (amount: number, previous: number | null): TableCell => {
    if (previous === null || previous <= 0) return UNKNOWN;
    const percent = (amount / previous - 1) * 100;
    return Math.round(percent * 10) === 0 ? UNKNOWN : formatSignedPercent(percent);
  };
  const table: TableModel = {
    fitWidth: true,
    columns: [
      { key: 'source', label: t(`${K}.col.source`), priority: 0, minWidth: 112 },
      { key: 'amount', label: t(`${K}.col.amount`), align: 'end', priority: 1, minWidth: 72 },
      { key: 'share', label: t(`${K}.col.share`), align: 'end', priority: 2, minWidth: 64 },
      { key: 'change', label: t(`${K}.col.change`), align: 'end', priority: 3, minWidth: 72 },
    ],
    rows: rows.map((row) => ({
      key: row.kind,
      cells: [
        row.label,
        iskCell(row.amount),
        shareCell(row.amount, total, UNKNOWN),
        changeCell(row.amount, row.previous),
      ],
    })),
  };
  const shown = hasChange ? table : besideTable(table, { omit: ['change'] });
  const beside = besideTable(shown, { omit: ['amount', 'share'], fitWidth: true });
  return {
    ...blank(TO, statusOf(feed, { isEmpty: rows.length === 0 })),
    ...age,
    number: {
      value: formatIskCompact(total),
      iskAmount: total,
      unit: t(`${K}.unit`),
      tone: 'clear',
      secondary: top
        ? {
            text: t(`${K}.top`, {
              name: top.label,
              share: Math.round((top.amount / total) * 100),
            }),
          }
        : undefined,
    },
    table: shown,
    besideTables: { L: beside, F: beside },
    summary: t(`${K}.summary`, {
      isk: formatIskCompact(total),
      days: SPENDING_WINDOW_DAYS,
      count: rows.length,
    }),
    chart:
      hbarsFromRows(
        t,
        rows.map((row) => ({
          key: row.kind,
          label: row.label,
          value: row.amount,
          share: row.share,
          text: shareText(row.amount, total),
        })),
        t(`${K}.chartNote`)
      ) ?? undefined,
  };
};
