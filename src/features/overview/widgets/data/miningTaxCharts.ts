import { MINING_TAX_WARNING_DAYS } from '../../data/boardSeverity';
import type { PayeeOwed } from '../../data/miningTaxPayees';
import { formatIskCompact } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import type { BulletChartModel, BulletRow, ChartModel } from '../charts/types';
import { BULLET_ROWS } from '../charts/sizing';
import type { WidgetSize } from '../kinds';
import { joinNotes, sizeLadder } from './builderKit';
import { richRowText } from './chartBuilders';

const C = 'overview.widgets.chart.miningTax';
const MAX_DAYS = MINING_TAX_WARNING_DAYS * 2;

function payeeRow(t: Translate, payee: PayeeOwed): BulletRow {
  const isk = formatIskCompact(payee.unpaidIsk);
  const days = payee.oldestDays;
  return {
    key: payee.payeeId || 'none',
    label: payee.name || t('overview.widgets.miningTax.noPayee'),
    value: Math.min(days ?? 0, MAX_DAYS),
    max: MAX_DAYS,
    target: MINING_TAX_WARNING_DAYS,
    color: days !== null && days >= MINING_TAX_WARNING_DAYS ? 'warning' : 'accent',
    text: days === null ? isk : t(`${C}.row`, { isk, count: days }),
    cells: [t(`${C}.entries`, { count: payee.entries })],
  };
}

function bullets(
  t: Translate,
  payees: readonly PayeeOwed[],
  only: boolean
): BulletChartModel | undefined {
  const rows = payees.slice(0, only ? 1 : BULLET_ROWS).map((payee) => {
    const row = payeeRow(t, payee);
    return only ? { ...row, cells: undefined } : row;
  });
  if (rows.length === 0) return undefined;
  const described = rows.map(richRowText).join(', ');
  return {
    kind: 'bullet',
    rows,
    note: joinNotes(
      t(`${C}.note`, { max: MAX_DAYS, target: MINING_TAX_WARNING_DAYS }),
      !only &&
        payees.length > rows.length &&
        t(`${C}.moreInTable`, { shown: rows.length, count: payees.length })
    ),
    summary: only
      ? t(`${C}.largest`, { payee: described })
      : t(`${C}.summary`, {
          count: payees.length,
          late: payees.filter((payee) => (payee.oldestDays ?? 0) >= MINING_TAX_WARNING_DAYS).length,
          target: MINING_TAX_WARNING_DAYS,
          payees: described,
        }),
  };
}

export function miningTaxCharts(
  t: Translate,
  payees: readonly PayeeOwed[]
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const owed = [...payees]
    .filter((payee) => payee.unpaidIsk > 0)
    .sort((a, b) => b.unpaidIsk - a.unpaidIsk);
  const every = bullets(t, owed, false);
  return sizeLadder({ S: bullets(t, owed, true), M: every, L: every, F: every });
}
