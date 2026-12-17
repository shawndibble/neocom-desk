import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataAgeBadge,
  DataTable,
  EmptyState,
  LoadFailedState,
  ProgressBar,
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
import { loadAllCorpSpending, loadCorpSpending, type CorpSpending } from './walletSpending';
import { spendingKindLabel } from './spendingLabel';

const formatShare = createNumberFormat({ minimumFractionDigits: 1, maximumFractionDigits: 1 });

export type SpendingScope = { division: number } | { divisions: readonly number[] };

interface Props {
  characterId: number | null;
  corporationId: number | null;
  scope: SpendingScope;
  scopeLabel: string;
  loading: boolean;
}

function changeText(row: SpendingRowWithPrevious): string | null {
  const pct = changePercent(row);
  return pct === null || Math.round(pct * 10) === 0 ? null : formatSignedPercent(pct);
}

export function SpendingSourceView({
  characterId,
  corporationId,
  scope,
  scopeLabel,
  loading,
}: Props) {
  const { t } = useTranslation();
  const scopeKey =
    'division' in scope ? String(scope.division) : `all:${scope.divisions.join(',')}`;
  const key =
    characterId !== null && corporationId !== null
      ? `${characterId}:${corporationId}:${scopeKey}`
      : null;
  const snapshot = useCorpSnapshot<CorpSpending | null>(
    key,
    async () =>
      characterId === null || corporationId === null
        ? null
        : 'division' in scope
          ? loadCorpSpending(characterId, corporationId, scope.division)
          : loadAllCorpSpending(characterId, corporationId, scope.divisions),
    { name: 'corp-wallet:spending', characterId }
  );
  const data = snapshot.data;
  const hasChange = data?.rows.some((row) => row.previous !== null) ?? false;
  const columns = useMemo<DataTableColumn<SpendingRowWithPrevious>[]>(
    () => [
      {
        id: 'source',
        header: t('corp.wallet.spending.col.source'),
        stickyStart: true,
        render: (r) => (
          <span className="block min-w-0">
            {spendingKindLabel(t, r.kind)}
            <span className="mt-1 flex items-center gap-2">
              <ProgressBar
                label={t('corp.wallet.spending.shareOf', { source: spendingKindLabel(t, r.kind) })}
                value={r.share}
                max={1}
                size="xs"
                className="min-w-0 flex-1"
              />
              <span className="w-11 shrink-0 text-right text-xs text-text-dim tabular-nums">
                {formatShare(r.share * 100)}%
              </span>
            </span>
          </span>
        ),
        sortValue: (r) => spendingKindLabel(t, r.kind),
      },
      {
        id: 'amount',
        header: t('corp.wallet.spending.col.amount'),
        align: 'right',
        className: 'tabular-nums',
        render: (r) => formatIsk(r.amount, 0),
        sortValue: (r) => r.amount,
      },
      ...(hasChange
        ? [
            {
              id: 'change',
              header: t('corp.wallet.spending.col.change'),
              align: 'right' as const,
              className: 'tabular-nums text-text-dim',
              render: (r: SpendingRowWithPrevious) => {
                const text = changeText(r);
                return text === null ? (
                  t('corp.wallet.spending.noChange')
                ) : (
                  <>
                    {text}
                    <span className="sm:hidden"> {t('corp.wallet.spending.col.change')}</span>
                  </>
                );
              },
              sortValue: (r: SpendingRowWithPrevious) =>
                changePercent(r) ?? Number.NEGATIVE_INFINITY,
            },
          ]
        : []),
    ],
    [t, hasChange]
  );
  const title = t('corp.wallet.spending.title');
  return (
    <section aria-label={title} className="space-y-2">
      <p className="flex items-center justify-between gap-2 text-xs text-text-dim">
        <span>
          {t('corp.wallet.spending.window', { count: SPENDING_WINDOW_DAYS, scope: scopeLabel })}
        </span>
        {data?.fetchedAt && (
          <span className="shrink-0 whitespace-nowrap">
            <DataAgeBadge date={data.fetchedAt} />
          </span>
        )}
      </p>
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
          density="compact"
          stackLayout="dense"
          defaultSort={{ columnId: 'amount', direction: 'desc' }}
        />
      )}
    </section>
  );
}
