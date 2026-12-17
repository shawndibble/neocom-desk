import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataAgeBadge,
  DataTable,
  EmptyState,
  LoadFailedState,
  Panel,
  Spinner,
  type DataTableColumn,
} from '@/components/ui';
import {
  SPENDING_WINDOW_DAYS,
  changePercent,
  type SpendingRowWithPrevious,
} from '@/engine/corp/spendingBySource';
import { formatIsk } from '@/lib/isk';
import { formatSignedPercent } from '@/lib/formatSignedPercent';
import { createNumberFormat } from '@/lib/numberLocale';
import { useCorpSnapshot } from './useCorpSnapshot';
import { loadCorpSpending, type CorpSpending } from './walletSpending';
import { spendingKindLabel } from './spendingLabel';

const formatShare = createNumberFormat({ minimumFractionDigits: 1, maximumFractionDigits: 1 });

interface Props {
  characterId: number | null;
  corporationId: number | null;
  division: number;
  divisionQualifier: string | undefined;
  loading: boolean;
}

export function SpendingBySourcePanel({
  characterId,
  corporationId,
  division,
  divisionQualifier,
  loading,
}: Props) {
  const { t } = useTranslation();
  const key =
    characterId !== null && corporationId !== null
      ? `${characterId}:${corporationId}:${division}`
      : null;
  const snapshot = useCorpSnapshot<CorpSpending | null>(
    key,
    async () =>
      characterId === null || corporationId === null
        ? null
        : loadCorpSpending(characterId, corporationId, division),
    { name: 'corp-wallet:spending', characterId }
  );
  const columns = useMemo<DataTableColumn<SpendingRowWithPrevious>[]>(
    () => [
      {
        id: 'source',
        header: t('corp.wallet.spending.col.source'),
        render: (r) => spendingKindLabel(t, r.kind),
        sortValue: (r) => spendingKindLabel(t, r.kind),
      },
      {
        id: 'amount',
        header: t('corp.wallet.spending.col.amount'),
        align: 'right',
        render: (r) => formatIsk(r.amount, 0),
        sortValue: (r) => r.amount,
      },
      {
        id: 'share',
        header: t('corp.wallet.spending.col.share'),
        align: 'right',
        render: (r) => `${formatShare(r.share * 100)}%`,
        sortValue: (r) => r.share,
      },
      {
        id: 'change',
        header: t('corp.wallet.spending.col.change'),
        align: 'right',
        render: (r) => {
          const pct = changePercent(r);
          return pct === null || Math.round(pct * 10) === 0
            ? t('corp.wallet.spending.noChange')
            : formatSignedPercent(pct);
        },
        sortValue: (r) => changePercent(r) ?? Number.NEGATIVE_INFINITY,
      },
    ],
    [t]
  );
  const data = snapshot.data;
  const title = t('corp.wallet.spending.title');
  return (
    <Panel
      padded={false}
      title={divisionQualifier ? `${title} · ${divisionQualifier}` : title}
      actions={
        data?.fetchedAt ? (
          <span className="flex items-center gap-2 text-xs text-text-dim">
            {t('corp.wallet.spending.days', { count: SPENDING_WINDOW_DAYS })}
            <DataAgeBadge date={data.fetchedAt} />
          </span>
        ) : undefined
      }
    >
      {loading || (snapshot.loading && data === null) ? (
        <Spinner block="panel" label={t('common.loading')} />
      ) : data === null || data.fetchedAt === null ? (
        <LoadFailedState
          title={t('corp.wallet.spending.failed')}
          onRetry={snapshot.refresh}
          className="py-8"
        />
      ) : data.rows.length === 0 ? (
        <EmptyState
          title={t('corp.wallet.spending.empty', { count: SPENDING_WINDOW_DAYS })}
          className="py-8"
        />
      ) : (
        <DataTable
          columns={columns}
          rows={data.rows}
          rowKey={(r) => r.kind}
          label={title}
          defaultSort={{ columnId: 'amount', direction: 'desc' }}
        />
      )}
    </Panel>
  );
}
