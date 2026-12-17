import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { guarded } from '@/app/routeChunks';
import { useTranslation } from 'react-i18next';
import {
  Button,
  CachedNotice,
  ColumnPickerMenu,
  DataAgeBadge,
  DataTable,
  EmptyState,
  IconButton,
  IskAmount,
  IskDelta,
  LiveStatus,
  LoadFailedState,
  NeedsConnection,
  PageHeader,
  Panel,
  Spinner,
  TabPanel,
  type DataTableColumn,
} from '@/components/ui';
import { onReconnect } from '@/stores/network';
import { useRefiningSetup } from '@/features/refining/useRefiningSetup';
import * as Icon from '@/components/ui/icons';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { useTableExport } from '@/components/ui/useTableExport';
import { beginGrant } from '@/app/grantAction';
import { useNow } from '@/lib/useNow';
import { useRouteSnapshot } from '@/lib/useRouteSnapshot';
import { formatVolume } from '@/features/market/format';
import { useHubFor } from '@/features/market/hub';
import { usePricePercentFor } from '@/features/market/pagePricePercents';
import { useSeededOnce } from '@/features/market/pageHubSeed';
import { RefineBreakdownModal } from '@/features/market/RefineBreakdownModal';
import { PageSettingsButton } from '@/features/settings/PageSettingsModal';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import type { RefineBasis } from '@/engine/market/appraisal';
import { CharacterFilterControl } from '@/features/character/CharacterFilterControl';
import { ImplantsAssumedNote } from '@/features/character/ImplantsAssumedNote';
import { useResolvedCharacterFilter } from '@/features/character/characterFilterValue';
import { characterFilterParam } from '@/features/character/characterFilterUrlParam';
import { useUrlParam, useUrlSort } from '@/lib/useUrlState';
import { loadMiningYieldSnapshot, type MiningYieldSnapshot } from './yieldSnapshot';
import { iskPerMinedDay } from '@/engine/miningTax/yieldRate';
import { daysCovered, eveToday, rangeDates, rangeStartDate } from '@/engine/miningTax/yieldRange';
import { useMiningYieldRange } from './yieldRangePref';
import { useMiningShowRefining } from './showRefiningPref';
import { useMiningChartMetric } from './chartMetricPref';
import {
  migrateOverviewPricePrefs,
  useMiningPricesFrom,
  useMiningValueOn,
} from './overviewPricePrefs';
import {
  dailyVolumePoints,
  dailyCountPoints,
  typeVolumeComparison,
  typeCountComparison,
} from './chartAggregation';
import {
  availableOverviewColumns,
  DEFAULT_VISIBLE_OVERVIEW_COLUMNS,
  useVisibleOverviewColumns,
  visibleAvailableColumns,
  type OverviewColumnId,
} from './overviewColumns';
import { readCompressedOre, useRefreshOnOreFormChange } from './oreForm';
import {
  ChartMetricControl,
  HubReadout,
  OverviewSettingsBody,
  RangeControl,
  ValueOnControl,
} from './OverviewSettings';
import { valueOnWord } from './basisLabel';
import type { ValueBasis } from './overviewView';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { useIsXlUp } from '@/lib/useIsXlUp';
import { YieldDetailModal } from './YieldDetailModal';
import { yieldOverviewCsvColumns } from './yieldCsv';
import { volumeDisplayMode } from './volume';
import { systemLabel } from './names';
import type { DailyRatePoint, TypeComparisonPoint } from './MiningYieldCharts';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { Well } from '@/components/ui/Well';
import { TableScroll } from '@/components/ui/TableScroll';
import { COL_DATE } from '@/components/ui/dataTableWidths';
import {
  bestValueByDate,
  rowRefineAppraisal,
  viewRow,
  widerRangeWithData,
  type MiningYieldViewRow,
} from './overviewView';
import { entryVolume, overviewColumnsById } from './overviewTableColumns';

const LazyMiningYieldCharts = lazy(() => guarded(() => import('./MiningYieldCharts')));

const EMPTY_NAMES: ReadonlyMap<number, string> = new Map();

const OVERVIEW_CHARACTER_FILTER_PARAM = characterFilterParam('all');
const OVERVIEW_DEFAULT_SORT = { columnId: 'date', direction: 'desc' as const };

function rowKey(row: Pick<MiningYieldViewRow, 'characterId' | 'entry'>): string {
  return `${row.characterId}:${row.entry.date}:${row.entry.solarSystemId}`;
}

function dateRangeLabel(dates: readonly string[]): string {
  if (dates.length === 0) return '—';
  const sorted = [...dates].sort();
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  return first === last ? first : `${first} – ${last}`;
}

interface LogsTabProps {
  tabBar: ReactNode;
  tabsId: string;
}

export function LogsTab({ tabBar, tabsId }: LogsTabProps) {
  const { t } = useTranslation();
  const showRefining = useMiningShowRefining((state) => state.value);
  const setShowRefining = useMiningShowRefining((state) => state.setValue);
  const refiningSetupState = useRefiningSetup();
  const { setup: refiningSetup } = refiningSetupState;
  const { stationRate, taxRate } = refiningSetup;
  const pageHub = useHubFor('mining');
  const hub = getTradeHub(pageHub.hubId) ?? DEFAULT_TRADE_HUB;
  const percent = usePricePercentFor('mining');
  const migrated = useSeededOnce(migrateOverviewPricePrefs);
  const ready = migrated && pageHub.hydrated;
  const loadSnapshot = useCallback(
    async (): Promise<MiningYieldSnapshot> =>
      loadMiningYieldSnapshot(
        showRefining,
        await readCompressedOre(),
        { stationRate, taxRate },
        hub
      ),
    [showRefining, stationRate, taxRate, hub]
  );
  const { data, error, loading, activeCharacterId, refresh } = useRouteSnapshot(
    loadSnapshot,
    undefined,
    { cacheKey: 'miningYieldOverview', skip: !ready }
  );
  useRefreshOnOreFormChange(refresh);
  const seenInputs = useRef<string | null>(null);
  useEffect(() => {
    if (!ready) return;
    const now = `${stationRate}/${taxRate}/${hub.id}`;
    if (seenInputs.current === null) seenInputs.current = now;
    if (seenInputs.current === now) return;
    seenInputs.current = now;
    refresh();
  }, [ready, stationRate, taxRate, hub.id, refresh]);

  const [characterFilter, setCharacterFilter] = useUrlParam(
    'overview.character',
    OVERVIEW_CHARACTER_FILTER_PARAM
  );
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [refineKey, setRefineKey] = useState<string | null>(null);
  const resolvedCharacterFilter = useResolvedCharacterFilter(characterFilter, activeCharacterId);
  const range = useMiningYieldRange((state) => state.value);
  const setRange = useMiningYieldRange((state) => state.setValue);
  const valueOn = useMiningValueOn((state) => state.value);
  const setValueOn = useMiningValueOn((state) => state.setValue);
  const pricesFrom = useMiningPricesFrom((state) => state.value);
  const setPricesFrom = useMiningPricesFrom((state) => state.setValue);
  const [refineBasis, setRefineBasis] = useState<RefineBasis>(valueOn);
  const visibleColumns = useVisibleOverviewColumns((state) => state.value);
  const setVisibleColumns = useVisibleOverviewColumns((state) => state.setValue);
  const chartMetric = useMiningChartMetric((state) => state.value);
  const setChartMetric = useMiningChartMetric((state) => state.setValue);
  useHydratedStore(
    useMiningYieldRange,
    useMiningValueOn,
    useMiningPricesFrom,
    useMiningShowRefining,
    useVisibleOverviewColumns,
    useMiningChartMetric
  );
  const handleShowRefiningChange = useCallback(
    (next: boolean) => {
      void setShowRefining(next);
      refresh();
    },
    [setShowRefining, refresh]
  );
  const nowMs = useNow();
  const today = eveToday(new Date(nowMs));
  const valueBasis: ValueBasis = useMemo(
    () => ({ hubName: hub.systemName, valueOn, pricesFrom, percent }),
    [hub.systemName, valueOn, pricesFrom, percent]
  );
  const sideWord = valueOnWord(t, valueOn);

  const characters = data?.characters ?? [];
  const characterIds = useMemo(() => (data?.characters ?? []).map((c) => c.characterId), [data]);
  const isWide = useIsXlUp();
  const isMid = useIsDesktop();
  const headerLayout: 'narrow' | 'mid' | 'wide' = isWide ? 'wide' : isMid ? 'mid' : 'narrow';
  const showCharacterColumn = characters.length > 1;
  const refiningUnavailable = showRefining && (data?.refiningUnavailable ?? false);
  const refining = showRefining && !refiningUnavailable;
  useEffect(
    () => (refiningUnavailable ? onReconnect(refresh) : undefined),
    [refiningUnavailable, refresh]
  );
  const availableColumnIds = availableOverviewColumns(refining, showCharacterColumn);
  const activeColumnIds = availableColumnIds.filter((id) => visibleColumns.includes(id));

  function handleToggleColumn(id: OverviewColumnId) {
    const next = visibleColumns.includes(id)
      ? visibleColumns.filter((existing) => existing !== id)
      : [...visibleColumns, id];
    if (visibleAvailableColumns(next, refining, showCharacterColumn).length === 0) return;
    void setVisibleColumns(next);
  }

  function handleResetColumns() {
    void setVisibleColumns(DEFAULT_VISIBLE_OVERVIEW_COLUMNS);
  }

  const characterRows = useMemo(
    () =>
      (data?.rows ?? []).filter(
        (row) => resolvedCharacterFilter === 'all' || resolvedCharacterFilter.has(row.characterId)
      ),
    [data, resolvedCharacterFilter]
  );
  const visibleRows = useMemo(() => {
    const start = rangeStartDate(range, today);
    return characterRows
      .filter((row) => row.entry.date >= start && row.entry.date <= today)
      .map((row) => viewRow(row, valueBasis));
  }, [characterRows, range, today, valueBasis]);
  const refiningCharacters = useMemo(() => {
    if (!refining) return [];
    const byId = new Map<number, string>();
    for (const row of visibleRows) byId.set(row.characterId, row.characterName);
    return [...byId].map(([characterId, characterName]) => ({ characterId, characterName }));
  }, [refining, visibleRows]);
  const coverage = useMemo(() => {
    let oldestSaved: string | null = null;
    for (const row of characterRows) {
      if (oldestSaved === null || row.entry.date < oldestSaved) oldestSaved = row.entry.date;
    }
    return daysCovered(
      visibleRows.map((row) => row.entry.date),
      range,
      today,
      oldestSaved
    );
  }, [characterRows, visibleRows, range, today]);
  const widerRange = useMemo(
    () => widerRangeWithData(range, characterRows, today),
    [characterRows, range, today]
  );

  const bestByDate = useMemo(() => bestValueByDate(visibleRows, refining), [visibleRows, refining]);

  const totals = useMemo(() => {
    const typeVolumes = data?.typeVolumes ?? new Map<number, number>();
    let rawValue = 0;
    let refineValue = 0;
    let volumeM3 = 0;
    const missingVolumeTypeIds = new Set<number>();
    const dates: string[] = [];
    for (const row of visibleRows) {
      rawValue += row.valuation.rawValue;
      refineValue += row.valuation.refineValue;
      dates.push(row.entry.date);
      const rowVolume = entryVolume(row, typeVolumes);
      volumeM3 += rowVolume.m3;
      for (const typeId of rowVolume.missingTypeIds) missingVolumeTypeIds.add(typeId);
    }
    let bestValue = 0;
    for (const value of bestByDate.values()) bestValue += value;
    return {
      rawValue,
      refineValue,
      pricedAll: visibleRows.every((row) => row.valuation.pricedAll),
      volume: { m3: volumeM3, missingTypeIds: [...missingVolumeTypeIds] },
      dates,
      iskPerDay: iskPerMinedDay(bestValue, dates),
    };
  }, [visibleRows, bestByDate, data]);

  const dailyRate: DailyRatePoint[] = useMemo(
    () => rangeDates(range, today).map((date) => ({ date, iskValue: bestByDate.get(date) ?? 0 })),
    [bestByDate, range, today]
  );

  const typeComparison: TypeComparisonPoint[] = useMemo(() => {
    const byType = new Map<number, { rawValue: number; refineValue: number }>();
    for (const row of visibleRows) {
      for (const line of row.valuation.lines) {
        const existing = byType.get(line.typeId) ?? { rawValue: 0, refineValue: 0 };
        existing.rawValue += line.rawValue;
        existing.refineValue += line.refineValue;
        byType.set(line.typeId, existing);
      }
    }
    return [...byType.entries()].map(([typeId, values]) => ({
      typeId,
      typeName: data?.typeNames.get(typeId) ?? `#${typeId}`,
      ...values,
    }));
  }, [visibleRows, data]);

  const dailyVolume = useMemo(
    () =>
      chartMetric === 'volume'
        ? dailyVolumePoints(visibleRows, rangeDates(range, today), data?.typeVolumes ?? new Map())
        : [],
    [chartMetric, visibleRows, range, today, data]
  );
  const dailyCount = useMemo(
    () => (chartMetric === 'count' ? dailyCountPoints(visibleRows, rangeDates(range, today)) : []),
    [chartMetric, visibleRows, range, today]
  );
  const typeVolumeComparisonPoints = useMemo(
    () =>
      chartMetric === 'volume'
        ? typeVolumeComparison(
            visibleRows,
            data?.typeNames ?? new Map(),
            data?.typeVolumes ?? new Map()
          )
        : [],
    [chartMetric, visibleRows, data]
  );
  const typeCountComparisonPoints = useMemo(
    () =>
      chartMetric === 'count' ? typeCountComparison(visibleRows, data?.typeNames ?? new Map()) : [],
    [chartMetric, visibleRows, data]
  );

  function systemName(row: Pick<MiningYieldViewRow, 'entry'>): string {
    return systemLabel(data?.systemNames ?? EMPTY_NAMES, row.entry.solarSystemId);
  }

  function openRefine(row: MiningYieldViewRow) {
    setRefineBasis(valueOn);
    setRefineKey(rowKey(row));
  }

  const columnsById = overviewColumnsById({
    t,
    valueOnWord: sideWord,
    systemName,
    systemSecurity: data?.systemSecurity ?? new Map(),
    typeNames: data?.typeNames ?? EMPTY_NAMES,
    typeVolumes: data?.typeVolumes ?? new Map(),
    refining,
    onOpenRefine: isMid ? openRefine : null,
  });

  const columns: DataTableColumn<MiningYieldViewRow>[] = [
    {
      id: 'date',
      header: t('miningTax.dateColumn'),
      headerTooltip: t('miningTax.dateEveHint'),
      width: COL_DATE,
      render: (row) => row.entry.date,
      cellClassName: () => 'text-accent',
      sortValue: (row) => row.entry.date,
      primary: true,
    },
    ...activeColumnIds.map((id) => columnsById[id]),
  ];

  const overviewSort = useUrlSort(
    'overview.sort',
    OVERVIEW_DEFAULT_SORT,
    columns.map((c) => c.id)
  );

  const csvColumns = useMemo(
    () =>
      yieldOverviewCsvColumns(t, {
        showRefining: refining,
        valueOnWord: sideWord,
        systemNames: data?.systemNames ?? new Map(),
        systemSecurity: data?.systemSecurity ?? new Map(),
        typeNames: data?.typeNames ?? new Map(),
        typeVolumes: data?.typeVolumes ?? new Map(),
      }),
    [t, refining, sideWord, data]
  );
  const overviewExport = useTableExport({
    surface: 'mining-logs',
    rows: visibleRows,
    columns: csvColumns,
  });

  const detailRow = detailKey ? visibleRows.find((row) => rowKey(row) === detailKey) : undefined;
  const refineRow =
    refining && refineKey ? visibleRows.find((row) => rowKey(row) === refineKey) : undefined;
  const refineAppraisal = useMemo(
    () =>
      refineRow
        ? rowRefineAppraisal(
            refineRow,
            valueBasis,
            (typeId) => data?.typeNames.get(typeId) ?? `#${typeId}`,
            taxRate
          )
        : null,
    [refineRow, valueBasis, data, taxRate]
  );

  const rangeControl = (fill?: boolean) => (
    <RangeControl value={range} onChange={(next) => void setRange(next)} fill={fill} />
  );
  const modeControls = (fill?: boolean) => (
    <>
      <ValueOnControl value={valueOn} onChange={(next) => void setValueOn(next)} fill={fill} />
      <ChartMetricControl
        value={chartMetric}
        onChange={(next) => void setChartMetric(next)}
        fill={fill}
      />
    </>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('miningTax.title')}
        meta={data?.fetchedAt ? <DataAgeBadge date={data.fetchedAt} /> : undefined}
        scope={
          characters.length > 0 && (
            <CharacterFilterControl
              activeCharacterId={activeCharacterId}
              value={characterFilter}
              onChange={setCharacterFilter}
              characterCount={characters.length}
              allCharacterIds={characterIds}
            />
          )
        }
        actions={
          <>
            {headerLayout === 'wide' ? (
              <>
                {rangeControl()}
                {modeControls()}
              </>
            ) : (
              headerLayout === 'mid' && rangeControl()
            )}
            <IconButton
              icon={<Icon.Refresh />}
              label={t('miningTax.refresh')}
              onClick={refresh}
              busy={loading}
            />
            <PageSettingsButton pageName={t('miningTax.title')} section="miningTax">
              <OverviewSettingsBody
                modeControls={
                  headerLayout !== 'wide' && (
                    <>
                      {headerLayout === 'narrow' && rangeControl(true)}
                      {modeControls(true)}
                    </>
                  )
                }
                pricesFrom={pricesFrom}
                onPricesFrom={(next) => void setPricesFrom(next)}
                showRefining={showRefining}
                onShowRefining={handleShowRefiningChange}
                refining={refiningSetupState}
              />
            </PageSettingsButton>
          </>
        }
      />
      {tabBar}
      <TabPanel tabsId={tabsId} tabId="overview" className="space-y-4">
        {(loading || !ready) && !data ? (
          <Spinner block="page" label={t('common.loading')} />
        ) : error ? (
          <LoadFailedState title={t('common.loadFailed.overview')} onRetry={refresh} />
        ) : (
          <>
            {data && data.fromCache && <CachedNotice withBadge fetchedAt={data.fetchedAt} />}

            {refiningUnavailable && (
              <p className="text-xs text-warning">{t('miningTax.overview.refiningUnavailable')}</p>
            )}
            <LiveStatus>
              {refiningUnavailable ? t('miningTax.overview.refiningUnavailable') : null}
            </LiveStatus>

            {data && data.reauthCharacters.length > 0 && (
              <Well tone="warning" role="alert" className="space-y-1 text-xs">
                <p className="font-semibold text-warning uppercase">{t('miningTax.reauthTitle')}</p>
                <ul className="space-y-1">
                  {data.reauthCharacters.map((c) => (
                    <li key={c.characterId} className="flex items-center justify-between gap-2">
                      <span>
                        {t('miningTax.reauthCharacterHint', { character: c.characterName })}
                      </span>
                      <NeedsConnection>
                        <Button
                          size="sm"
                          onClick={() => void beginGrant(c.characterId, ['getCharacterMining'])}
                        >
                          {t('miningTax.reauthAction')}
                        </Button>
                      </NeedsConnection>
                    </li>
                  ))}
                </ul>
              </Well>
            )}

            <div className="empty:hidden">
              {refiningCharacters.map((c) => (
                <ImplantsAssumedNote
                  key={c.characterId}
                  characterId={c.characterId}
                  hint={t('miningTax.overview.refineAssumesNoImplantsHint', {
                    character: c.characterName,
                  })}
                />
              ))}
            </div>

            <HubReadout
              basis={valueBasis}
              suffix={
                headerLayout === 'narrow' ? t(`miningTax.overview.range.${range}`) : undefined
              }
            />

            {visibleRows.length === 0 ? (
              widerRange ? (
                <EmptyState
                  title={t('miningTax.overview.emptyRangeTitle')}
                  hint={t('miningTax.overview.emptyRangeHint')}
                  action={
                    <Button variant="primary" onClick={() => void setRange(widerRange)}>
                      {t('miningTax.overview.emptyRangeAction', {
                        range: t(`miningTax.overview.range.${widerRange}`),
                      })}
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  title={t('miningTax.overview.emptyTitle')}
                  hint={t('miningTax.overview.emptyHint')}
                />
              )
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Panel>
                    <p className={eyebrowClassName}>
                      {t('miningTax.overview.oreValueStat', { side: sideWord })}
                    </p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                      <IskAmount value={totals.rawValue} decimals={0} />
                    </p>
                    {refining && (
                      <p className="text-[0.6875rem] text-text-dim">
                        {t('miningTax.overview.refinedSubtitle')}{' '}
                        <IskAmount value={totals.refineValue} decimals={0} />
                        {totals.pricedAll && (
                          <>
                            {' · '}
                            {t('miningTax.overview.refiningSubtitle')}{' '}
                            <IskDelta amount={totals.refineValue - totals.rawValue} decimals={0} />
                          </>
                        )}
                      </p>
                    )}
                  </Panel>
                  <Panel>
                    <p className={eyebrowClassName}>{t('miningTax.overview.iskPerDayStat')}</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                      {totals.iskPerDay !== null ? (
                        <IskAmount value={totals.iskPerDay} decimals={0} />
                      ) : (
                        '—'
                      )}
                    </p>
                    <p className="text-[0.6875rem] text-text-dim">
                      {t(
                        refining
                          ? 'miningTax.overview.iskPerDayBasisHint'
                          : 'miningTax.overview.iskPerDayOreOnlyHint'
                      )}
                    </p>
                  </Panel>
                  <Panel>
                    <p className={eyebrowClassName}>{t('miningTax.overview.volumeStat')}</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                      {volumeDisplayMode(totals.volume).kind === 'complete'
                        ? `${formatVolume(totals.volume.m3)} m³`
                        : volumeDisplayMode(totals.volume).kind === 'unknown'
                          ? '—'
                          : `≈ ${formatVolume(totals.volume.m3)} m³`}
                    </p>
                    {volumeDisplayMode(totals.volume).kind === 'partial' && (
                      <p className="text-[0.6875rem] text-warning">
                        {t('miningTax.overview.volumeStatWarning', {
                          count: totals.volume.missingTypeIds.length,
                        })}
                      </p>
                    )}
                  </Panel>
                  <Panel>
                    <p className={eyebrowClassName}>{t('miningTax.overview.daysMinedStat')}</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">
                      {t('miningTax.overview.daysCoveredValue', {
                        count: coverage.daysWithData,
                        total: coverage.rangeDays,
                      })}
                    </p>
                    {coverage.historyStartsInRange ? (
                      <p className="text-[0.6875rem] text-warning">
                        {t('miningTax.overview.historyStartsHint', {
                          date: coverage.historyStartsInRange,
                        })}
                      </p>
                    ) : (
                      <p className="text-[0.6875rem] text-text-dim">
                        {dateRangeLabel(totals.dates)}
                      </p>
                    )}
                  </Panel>
                </div>

                <Suspense
                  fallback={
                    <Panel padded>
                      <Spinner block="panel" label={t('common.loading')} />
                    </Panel>
                  }
                >
                  <LazyMiningYieldCharts
                    metric={chartMetric}
                    dailyRate={dailyRate}
                    dailyVolume={dailyVolume}
                    dailyCount={dailyCount}
                    typeComparison={typeComparison}
                    typeVolumeComparison={typeVolumeComparisonPoints}
                    typeCountComparison={typeCountComparisonPoints}
                    showRefining={refining}
                    valueSide={sideWord}
                  />
                </Suspense>

                <Panel
                  padded={false}
                  actions={
                    <>
                      <ColumnPickerMenu
                        rows={visibleRows}
                        size="sm"
                        available={availableColumnIds}
                        visible={activeColumnIds}
                        columnsById={columnsById}
                        onToggle={handleToggleColumn}
                        onReset={handleResetColumns}
                        buttonLabel={t('miningTax.overview.columnsButton')}
                        menuTitle={t('miningTax.overview.columnsMenuTitle')}
                        resetLabel={t('miningTax.overview.resetColumnsAction')}
                      />
                      <TableActionsMenu
                        name={t('miningTax.logsTab')}
                        tableExport={overviewExport}
                      />
                    </>
                  }
                >
                  <TableScroll>
                    <DataTable
                      hideEmptyColumns
                      {...overviewExport.tableProps}
                      columns={columns}
                      rows={visibleRows}
                      rowKey={rowKey}
                      virtualize="auto"
                      label={t('miningTax.logsTab')}
                      stackLayout="dense"
                      {...overviewSort}
                      onRowClick={(row) => setDetailKey(rowKey(row))}
                    />
                  </TableScroll>
                </Panel>
              </>
            )}
          </>
        )}

        {detailRow && (
          <YieldDetailModal
            open
            onClose={() => setDetailKey(null)}
            row={detailRow}
            systemName={systemName(detailRow)}
            systemSecurity={data?.systemSecurity.get(detailRow.entry.solarSystemId) ?? null}
            typeNames={data?.typeNames ?? new Map()}
            typeVolumes={data?.typeVolumes ?? new Map()}
            showRefining={refining}
            valueBasis={valueBasis}
            onOpenRefine={() => {
              setDetailKey(null);
              openRefine(detailRow);
            }}
            today={today}
          />
        )}
        {refineRow && refineAppraisal && (
          <RefineBreakdownModal
            open
            onClose={() => setRefineKey(null)}
            appraisal={refineAppraisal}
            pricePercent={percent}
            hubName={hub.systemName}
            setup={{ yieldRate: stationRate, taxRate }}
            mineralNames={data?.typeNames ?? EMPTY_NAMES}
            initialTypeId={null}
            basis={refineBasis}
            onBasisChange={setRefineBasis}
            editSetup={{
              onYield: (fraction) => void refiningSetupState.setYieldRate(fraction),
              onTax: (fraction) => void refiningSetupState.setTaxRate(fraction),
            }}
          />
        )}
      </TabPanel>
    </div>
  );
}
