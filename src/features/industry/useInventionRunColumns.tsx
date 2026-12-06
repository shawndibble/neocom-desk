import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { DataTableColumn } from '@/components/ui';
import type { ProductionRunRecord } from '@/db';
import { useTypeNames } from '@/features/character/useTypeNames';
import { formatIsk } from '@/lib/isk';
import { useTimeZone } from '@/lib/timeFormat';
import { useIsPhone } from '@/lib/useIsPhone';
import { loggedAtColumn } from './productionRunColumns';

export interface InventionRunRow {
  run: ProductionRunRecord;
}

function wentText(t: TFunction, run: ProductionRunRecord): string {
  const invention = run.invention;
  if (!invention?.went) return '—';
  if (invention.went !== 'sold') return t(`industry.inventionRuns.went.${invention.went}`);
  const sold = invention.soldCount ?? 0;
  const kept = run.quantity - sold;
  const text = t('industry.inventionRuns.wentSold', {
    count: sold,
    price: formatIsk(invention.soldPrice ?? 0),
  });
  return kept > 0 ? t('industry.inventionRuns.wentSoldKept', { text, count: kept }) : text;
}

export function useInventionRunColumns<Row extends InventionRunRow>(
  runs: readonly ProductionRunRecord[]
): DataTableColumn<Row>[] {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const isPhone = useIsPhone();
  const decryptorIds = useMemo(
    () =>
      runs.flatMap((run) =>
        typeof run.invention?.decryptorTypeID === 'number' ? [run.invention.decryptorTypeID] : []
      ),
    [runs]
  );
  const names = useTypeNames(decryptorIds);
  const columns: DataTableColumn<Row>[] = [
    loggedAtColumn(t, timeZone),
    {
      id: 'decryptor',
      header: t('industry.inventionRuns.decryptor'),
      render: (r) => {
        const id = r.run.invention?.decryptorTypeID;
        if (typeof id !== 'number') return t('industry.invention.noDecryptor');
        return names.get(id) ?? '…';
      },
    },
    {
      id: 'result',
      header: t('industry.inventionRuns.result'),
      cardCorner: true,
      align: 'right',
      className: 'tabular-nums whitespace-nowrap',
      sortValue: (r) => r.run.quantity,
      render: (r) =>
        t('industry.inventionRuns.resultValue', {
          succeeded: r.run.quantity,
          attempts: r.run.invention?.attempts ?? 0,
        }),
    },
    {
      id: 'copies',
      header: t('industry.inventionRuns.copiesColumn'),
      align: 'right',
      className: 'tabular-nums whitespace-nowrap',
      render: (r) =>
        t('industry.inventionRuns.copiesValue', {
          count: r.run.quantity,
          runs: t('industry.inventionPage.runsCount', { count: r.run.invention?.runsPerCopy ?? 0 }),
        }),
    },
    {
      id: 'spent',
      header: t('industry.inventionRuns.spent'),
      align: 'right',
      className: 'tabular-nums',
      stackEdge: 'below',
      sortValue: (r) => r.run.totalCost,
      render: (r) =>
        isPhone ? (
          <span className="flex items-baseline justify-between gap-2 text-[0.6875rem]">
            <span>
              {t('industry.inventionRuns.spentValue', { isk: formatIsk(r.run.totalCost) })}
              {r.run.quantity > 0 &&
                ` · ${t('industry.inventionRuns.perCopyValue', {
                  isk: formatIsk(r.run.totalCost / r.run.quantity),
                })}`}
            </span>
            <span className="truncate text-text-dim">{wentText(t, r.run)}</span>
          </span>
        ) : (
          formatIsk(r.run.totalCost)
        ),
    },
    {
      id: 'perCopy',
      header: t('industry.inventionRuns.perCopy'),
      align: 'right',
      className: 'tabular-nums',
      sortValue: (r) => (r.run.quantity > 0 ? r.run.totalCost / r.run.quantity : undefined),
      render: (r) => (r.run.quantity > 0 ? formatIsk(r.run.totalCost / r.run.quantity) : '—'),
    },
    {
      id: 'wentTo',
      header: t('industry.inventionRuns.wentTo'),
      render: (r) => wentText(t, r.run),
    },
  ];
  return isPhone
    ? columns.filter((column) => column.id !== 'perCopy' && column.id !== 'wentTo')
    : columns;
}
