import { NO_NAMES } from '@/lib/emptyCollections';
import { useMemo } from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import {
  DataAgeBadge,
  EmptyState,
  LoadFailedState,
  IconButton,
  Panel,
  Spinner,
  CachedNotice,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { MenuItem } from '@/components/ui/RowActions';
import { useIsNarrow } from '@/lib/useIsNarrow';
import {
  deriveEmploymentHistoryRows,
  deriveEmploymentSummary,
  loadEmploymentHistory,
} from '@/features/character/employmentHistory';
import {
  EmploymentSummaryChips,
  EmploymentTimeline,
} from '@/features/character/EmploymentTimeline';
import type { CachedResult } from '@/esi/cache';
import type { CorporationHistoryEntry } from '@/esi/endpoints';
import { resolveNames } from '@/features/character/names';
import { CharacterHeader } from '@/features/character/CharacterHeader';
import { OverviewSubNav } from '@/features/character/OverviewSubNav';
import { useRouteSnapshot, type RouteSnapshotSignal } from '@/lib/useRouteSnapshot';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { useTableExport } from '@/components/ui/useTableExport';
import { employmentHistoryCsvColumns } from '@/features/character/employmentHistoryCsv';

interface Snapshot {
  historyResult: CachedResult<CorporationHistoryEntry[]> | null;
  corpNames: Map<number, string>;
  loadedAt: number;
}

async function loadEmploymentHistorySnapshot(
  characterId: number,
  signal: RouteSnapshotSignal
): Promise<Snapshot> {
  const historyResult = await loadEmploymentHistory(characterId);
  const loadedAt = Date.now();
  const corporationIds = signal.cancelled
    ? []
    : (historyResult?.data ?? []).map((entry) => entry.corporation_id);
  const corpNames = await resolveNames(corporationIds);
  return { historyResult, corpNames, loadedAt };
}

export function EmploymentHistory() {
  const { t } = useTranslation();
  const narrow = useIsNarrow();
  const { data, error, loading, hydrated, activeCharacterId, refresh } = useRouteSnapshot(
    loadEmploymentHistorySnapshot,
    undefined,
    { cacheKey: 'employment-history' }
  );
  const character = useLiveQuery(
    () => (activeCharacterId === null ? undefined : db.characters.get(activeCharacterId)),
    [activeCharacterId]
  );

  const historyResult = data?.historyResult ?? null;
  const corpNames = data?.corpNames ?? NO_NAMES;

  const loadedAt = data?.loadedAt ?? 0;
  const rows = useMemo(
    () => deriveEmploymentHistoryRows(historyResult?.data ?? [], loadedAt),
    [historyResult, loadedAt]
  );

  const summary = useMemo(() => deriveEmploymentSummary(rows, loadedAt), [rows, loadedAt]);

  const csvColumns = useMemo(() => employmentHistoryCsvColumns(t, corpNames), [t, corpNames]);
  const historyExport = useTableExport({
    surface: 'employment-history',
    source: 'rows',
    rows,
    columns: csvColumns,
  });

  if (!hydrated) {
    return <Spinner block="page" label={t('common.loading')} />;
  }
  if (activeCharacterId === null) return <Navigate to="/characters" replace />;

  return (
    <div className="mx-auto max-w-page space-y-4">
      <CharacterHeader
        characterId={activeCharacterId}
        actions={
          narrow ? (
            <TableActionsMenu
              name={t('employmentHistory.title')}
              tableExport={historyExport}
              size="md"
            >
              <MenuItem onSelect={refresh}>
                <Icon.Refresh aria-hidden="true" />
                {t('employmentHistory.refresh')}
              </MenuItem>
            </TableActionsMenu>
          ) : (
            <>
              <TableActionsMenu
                name={t('employmentHistory.title')}
                tableExport={historyExport}
                size="md"
              />
              <IconButton
                icon={<Icon.Refresh />}
                label={t('employmentHistory.refresh')}
                onClick={refresh}
                busy={loading}
              />
            </>
          )
        }
      />
      <OverviewSubNav
        trailing={
          historyResult && (
            <span className="flex items-center gap-1 text-[0.6875rem] text-text-dim">
              <span className="max-md:hidden">{t('employmentHistory.updated')}</span>
              <DataAgeBadge
                date={historyResult.fetchedAt}
                expiresAt={historyResult.expiresAt}
                alwaysVisible
              />
            </span>
          )
        }
      />

      <Panel padded={false}>
        {loading && !data ? (
          <Spinner block="page" label={t('common.loading')} />
        ) : error ? (
          <LoadFailedState title={t('common.loadFailed.employment')} onRetry={refresh} />
        ) : !historyResult || rows.length === 0 ? (
          <EmptyState
            title={t('employmentHistory.emptyTitle')}
            hint={t('employmentHistory.emptyHint')}
          />
        ) : (
          <>
            {historyResult.fromCache && (
              <CachedNotice withBadge className="px-3 pt-2" fetchedAt={historyResult.fetchedAt} />
            )}
            <div className="space-y-4 p-3">
              <EmploymentSummaryChips summary={summary} names={corpNames} />
              <EmploymentTimeline
                rows={rows}
                names={corpNames}
                label={t('employmentHistory.title')}
                currentCorporationId={character?.corporationId}
              />
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
