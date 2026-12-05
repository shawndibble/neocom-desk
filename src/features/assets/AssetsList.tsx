import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { cx } from '@/lib/cx';
import { useMemo, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Button,
  EmptyState,
  LoadFailedState,
  IconButton,
  IskAmount,
  Panel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  CachedNotice,
  IncompleteNotice,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { GrantBanner, GrantNote } from '@/app/GrantNote';
import { ReauthCachedNote } from '@/app/ReauthCachedNote';
import type { RoutePreferenceKind } from '@/engine/route/jumpRoute';
import { ROUTE_PREFERENCE_LABEL_KEYS, ROUTE_PREFERENCES } from '@/features/route/routePreferences';
import { useIsPhone } from '@/lib/useIsPhone';
import type { CharacterAsset } from '@/esi/endpoints';
import {
  abyssalItemRefs,
  summarizeAbyssal,
  type AbyssalSummary,
} from '@/engine/market/abyssalValuation';
import { summarizeAskEstimates } from '@/engine/contracts/askEstimate';
import { AbyssalValueNote } from '@/features/abyssal/AbyssalValueNote';
import { formatIsk, formatIskCompact } from '@/lib/isk';
import { formatCubicMetres } from '@/lib/volume';
import { matchTotals } from './assetSelection';
import { collectItemIds, collectStationItemIds, type StationSortField } from '@/engine/assetTree';
import { assetNodeSegment } from '@/engine/assetPath';
import { ItemColumnLabels, JumpsAwayText, SecurityValue } from '@/features/assets/assetBrowserRows';
import { BrowseRowView } from '@/features/assets/AssetBrowseRows';
import { StationHeading } from '@/features/assets/StationHeading';
import {
  AssetItemActionsContext,
  assetHref,
  isUnresolvedParent,
} from '@/features/assets/assetBrowseModel';
import { assetShipEditLocation } from '@/features/fittings/assetShipLocation';
import { useOpenInFittings } from '@/features/fittings/useOpenInFittings';
import { LOCATION_ENDPOINTS } from './useAssetsData';
import type { AssetsData } from './useAssetsData';
import type { AssetsRows } from './useAssetsRows';

export function AssetsList({
  assetsData,
  assetsRows,
  query,
}: {
  assetsData: AssetsData;
  assetsRows: AssetsRows;
  query: string;
}) {
  const {
    data,
    error,
    loading,
    activeCharacterId,
    refresh,
    setSearch,
    searchActive,
    activeFilterCount,
    resetFilters,
    flatModeActive,
    assetsResult,
    assetsTruncated,
    assetsNeedsReauth,
    mergedAssets,
    abyssal,
    askEstimateByTypeId,
    itemValueByItemId,
    priceByTypeId,
    pricesReady,
    volumeByTypeId,
    mergedTypeNames,
    mergedLocationNames,
    characterBadges,
    assetsByItemId,
    assetNames,
    placeNicknames,
    assetItemActions,
    pinStateFor,
    handleTogglePin,
  } = assetsData;
  const {
    pathStationId,
    pathSegments,
    scrollParentRef,
    rowVirtualizer,
    selectMode,
    selectedIds,
    routeOverride,
    setRouteOverride,
    routePreference,
    stationSortField,
    setStationSortField,
    jumpsAwayOf,
    stationLabelFor,
    sortedTree,
    totalValue,
    showTotalValueChip,
    totalValueFiltered,
    resolved,
    flatMatches,
    rows,
    showItemColumns,
    levelSort,
    toggleLevelSort,
    levelHeadingRef,
    searchRef,
    toggleNodeSelection,
    nodeLabel,
    trailFor,
    nodePathFor,
    rootStationIdFor,
    securityForStation,
  } = assetsRows;
  const isPhone = useIsPhone();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const openInFittings = useOpenInFittings();
  const deepest = resolved.trail[resolved.trail.length - 1] ?? resolved.station;
  const scope: readonly CharacterAsset[] = useMemo(() => {
    if (flatModeActive) return flatMatches.map((match) => match.asset);
    if (pathStationId === null) return mergedAssets;
    if (!deepest) return [];
    const ids = 'kind' in deepest ? collectItemIds(deepest) : collectStationItemIds(deepest);
    return ids.flatMap((id) => assetsByItemId.get(id) ?? []);
  }, [flatModeActive, flatMatches, pathStationId, mergedAssets, deepest, assetsByItemId]);
  const scopeTotals = useMemo(
    () =>
      flatModeActive || pathStationId !== null
        ? matchTotals(scope, priceByTypeId, itemValueByItemId, volumeByTypeId)
        : null,
    [flatModeActive, pathStationId, scope, priceByTypeId, itemValueByItemId, volumeByTypeId]
  );
  if (activeCharacterId === null) return null;
  const crumbs =
    resolved.station === null
      ? []
      : [
          {
            label: placeNicknames[resolved.station.locationId] ?? stationLabelFor(resolved.station),
            title:
              placeNicknames[resolved.station.locationId] !== undefined
                ? stationLabelFor(resolved.station)
                : undefined,
            href: assetHref(pathStationId, [], query),
          },
          ...resolved.trail.map((node, index) => ({
            label: nodeLabel(node),
            title: undefined,
            href: assetHref(
              pathStationId,
              resolved.trail.slice(0, index + 1).map(assetNodeSegment),
              query
            ),
          })),
        ];
  const stationHeading =
    resolved.station !== null &&
    resolved.trail.length === 0 &&
    !isUnresolvedParent(resolved.station, mergedLocationNames)
      ? { locationId: resolved.station.locationId, name: stationLabelFor(resolved.station) }
      : null;
  const nothingOwned =
    resolved.station === null &&
    activeFilterCount === 0 &&
    !assetsResult?.fromCache &&
    !assetsTruncated;
  const emptyCopy = flatModeActive
    ? { title: t('assets.noResults') }
    : nothingOwned
      ? { title: t('assets.emptyRootTitle'), hint: t('assets.emptyRootHint') }
      : { title: t('assets.emptyLocation') };
  const headingClassName =
    'min-w-0 truncate text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
  const parentHref =
    crumbs.length > 1 ? crumbs[crumbs.length - 2].href : assetHref(null, [], query);
  const currentTotals =
    deepest && (!('kind' in deepest) || deepest.kind !== 'item') ? deepest : null;
  const itemsSuffix = currentTotals && (
    <span className="sr-only">
      {t('assets.levelHeading.itemsSuffix', {
        items: t('assets.itemCount', { count: currentTotals.itemCount }),
      })}
    </span>
  );

  const abyssalSummary: AbyssalSummary | null = abyssal.isAbyssalType
    ? summarizeAbyssal(
        abyssalItemRefs(scope, abyssal.isAbyssalType).map((item) => item.itemId),
        abyssal.values,
        abyssal.estimates
      )
    : null;
  const askSummary = summarizeAskEstimates(scope, askEstimateByTypeId, itemValueByItemId);

  const phoneFacts = (() => {
    if (!isPhone || pathStationId === null || !resolved.station) return null;
    const { station } = resolved;
    const resolvedStation = !isUnresolvedParent(station, mergedLocationNames);
    const facts: { key: string; node: ReactNode }[] = [];
    const security = resolvedStation ? securityForStation(station.locationId) : null;
    if (security !== null && security !== undefined) {
      facts.push({ key: 'security', node: <SecurityValue security={security} /> });
    }
    if (currentTotals) {
      facts.push({
        key: 'isk',
        node: (
          <span className="text-isk-pos">
            <IskAmount value={currentTotals.estimatedValue} decimals={0} />
          </span>
        ),
      });
    }
    if (scopeTotals) {
      facts.push({
        key: 'volume',
        node: t('assets.select.totalVolume', { volume: formatCubicMetres(scopeTotals.volume) }),
      });
    }
    const jumps = resolvedStation ? jumpsAwayOf(station.locationId) : undefined;
    if (jumps) {
      facts.push({
        key: 'jumps',
        node: (
          <JumpsAwayText
            result={jumps}
            t={t}
            locationId={station.locationId}
            preference={routeOverride}
            linkClassName="inline-flex min-h-9 items-center"
          />
        ),
      });
    }
    return facts.length > 0 ? facts : null;
  })();

  return loading && !data ? (
    <Spinner block="page" label={t('common.loading')} />
  ) : assetsNeedsReauth && !assetsResult ? (
    <GrantBanner characterId={activeCharacterId} endpoints={['getCharacterAssets']} />
  ) : error ? (
    <LoadFailedState title={t('common.loadFailed.assets')} onRetry={refresh} />
  ) : !assetsResult ? (
    <EmptyState title={t('assets.emptyTitle')} hint={t('assets.emptyHint')} />
  ) : (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {assetsNeedsReauth && (
        <ReauthCachedNote characterId={activeCharacterId} endpoints={['getCharacterAssets']} />
      )}
      {assetsResult.fromCache && <CachedNotice fetchedAt={assetsResult.fetchedAt} />}
      {assetsTruncated && (
        <IncompleteNotice
          hint={t('assets.fetchTruncatedNotice', { shown: assetsResult.data.length })}
          action={
            <Button size="sm" loading={loading} onClick={refresh}>
              {t('assets.fetchTruncatedRetry')}
            </Button>
          }
        />
      )}

      <AssetItemActionsContext.Provider value={assetItemActions}>
        <Panel padded={false} fill className="flex min-h-0 flex-1 flex-col">
          {flatModeActive ? (
            <div className="flex h-9 shrink-0 flex-wrap items-center gap-2 border-b border-line bg-panel-2 px-3">
              <span className={eyebrowClassName}>
                {t('assets.search.resultCount', { count: flatMatches.length })}
              </span>
              {scopeTotals && flatMatches.length > 0 && (
                <span
                  data-testid="assets-match-totals"
                  className="text-[0.6875rem] text-text-dim tabular-nums"
                >
                  {pricesReady && (
                    <>
                      <span className="text-sm font-semibold text-isk-pos">
                        {formatIsk(scopeTotals.isk)}
                      </span>
                      {' · '}
                    </>
                  )}
                  {t('assets.select.totalVolume', {
                    volume: formatCubicMetres(scopeTotals.volume),
                  })}
                  {scopeTotals.units !== null &&
                    ` · ${t('assets.match.units', { count: scopeTotals.units })}`}
                  {pricesReady &&
                    scopeTotals.unpriced > 0 &&
                    ` · ${t('assets.select.unpriced', { count: scopeTotals.unpriced })}`}
                </span>
              )}
              <div className="ml-auto flex items-center gap-2">
                {searchActive && (
                  <IconButton
                    icon={<Icon.Close />}
                    label={t('assets.search.clear')}
                    variant="plain"
                    size="sm"
                    onClick={() => {
                      setSearch('');
                      searchRef.current?.focus();
                    }}
                  />
                )}
              </div>
            </div>
          ) : pathStationId !== null ? (
            <div className="flex shrink-0 items-center gap-2 border-b border-line bg-panel-2 py-1.5 pr-3 pl-1">
              <IconButton
                icon={<Icon.Back size={Icon.ICON_SIZE.lg} />}
                label={t('assets.breadcrumb.back')}
                variant="plain"
                onClick={() => void navigate(parentHref)}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                {stationHeading ? (
                  <StationHeading
                    key={stationHeading.locationId}
                    locationId={stationHeading.locationId}
                    name={stationHeading.name}
                    nickname={placeNicknames[stationHeading.locationId]}
                    headingRef={levelHeadingRef}
                    headingClassName={headingClassName}
                  >
                    {itemsSuffix}
                  </StationHeading>
                ) : (
                  <h2 ref={levelHeadingRef} tabIndex={-1} className={headingClassName}>
                    {crumbs.length > 0 ? crumbs[crumbs.length - 1].label : ''}
                    {itemsSuffix}
                  </h2>
                )}
                {phoneFacts && (
                  <span className="flex flex-wrap items-center gap-x-1 text-[0.6875rem] text-text-dim tabular-nums">
                    {phoneFacts.map((fact, index) => (
                      <span key={fact.key} className="flex items-center gap-1">
                        {index > 0 && <span aria-hidden="true">·</span>}
                        {fact.node}
                      </span>
                    ))}
                  </span>
                )}
                {crumbs.length > 1 && (
                  <span className="flex min-w-0 items-center gap-1 truncate text-[0.6875rem] text-text-dim">
                    {crumbs.slice(0, -1).map((crumb, index) => (
                      <span key={crumb.href} className="flex min-w-0 items-center gap-1">
                        {index > 0 && <span aria-hidden="true">›</span>}
                        <Link
                          to={crumb.href}
                          title={crumb.title}
                          aria-label={crumb.title ? `${crumb.label} (${crumb.title})` : undefined}
                          className="truncate hover:text-accent"
                        >
                          {crumb.label}
                        </Link>
                      </span>
                    ))}
                  </span>
                )}
              </div>
              {!phoneFacts &&
                resolved.station &&
                !isUnresolvedParent(resolved.station, mergedLocationNames) && (
                  <span className="hidden shrink-0 items-center gap-2 text-[0.6875rem] text-text-dim sm:flex">
                    <SecurityValue security={securityForStation(resolved.station.locationId)} />
                    <JumpsAwayText
                      result={jumpsAwayOf(resolved.station.locationId)}
                      t={t}
                      locationId={resolved.station.locationId}
                      preference={routeOverride}
                    />
                  </span>
                )}
              {currentTotals && !phoneFacts && (
                <span className="shrink-0 text-[0.6875rem] text-text-dim tabular-nums">
                  <span className="hidden sm:inline">
                    {t('assets.itemCount', { count: currentTotals.itemCount })} ·{' '}
                  </span>
                  <span className="text-sm font-semibold text-isk-pos">
                    <IskAmount value={currentTotals.estimatedValue} decimals={0} />
                  </span>
                  {scopeTotals && (
                    <span className="hidden sm:inline">
                      {' · '}
                      {t('assets.select.totalVolume', {
                        volume: formatCubicMetres(scopeTotals.volume),
                      })}
                    </span>
                  )}
                </span>
              )}
              {deepest && 'kind' in deepest && deepest.kind === 'ship' && (
                <IconButton
                  icon={<Icon.Ships size={Icon.ICON_SIZE.lg} />}
                  label={t('assets.openInFittings')}
                  variant="plain"
                  className="shrink-0"
                  busy={openInFittings.pending}
                  onClick={() =>
                    openInFittings.open(() => assetShipEditLocation(deepest, nodeLabel(deepest)))
                  }
                />
              )}
            </div>
          ) : (
            <>
              <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-panel-2 px-3 py-1.5">
                <h2
                  ref={levelHeadingRef}
                  tabIndex={-1}
                  className={cx(
                    eyebrowClassName,
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
                  )}
                >
                  {t('assets.section.locationCount', { count: sortedTree.length })}
                  {showTotalValueChip && ' · '}
                  {showTotalValueChip && (
                    <span
                      data-testid="assets-total-value"
                      className="text-sm font-semibold tracking-normal text-isk-pos normal-case tabular-nums"
                    >
                      {totalValueFiltered
                        ? t('assets.section.totalValueFiltered', {
                            value: formatIsk(totalValue),
                          })
                        : t('assets.section.totalValue', { value: formatIsk(totalValue) })}
                    </span>
                  )}
                </h2>
                <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                  {stationSortField === 'jumpsAway' && (
                    <Select
                      value={routePreference}
                      onValueChange={(value) => setRouteOverride(value as RoutePreferenceKind)}
                    >
                      <SelectTrigger
                        aria-label={t('assets.jumpsAway.routePreference.label')}
                        className="w-40"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ROUTE_PREFERENCES.map((preference) => (
                          <SelectItem key={preference} value={preference}>
                            {t(ROUTE_PREFERENCE_LABEL_KEYS[preference])}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Select
                    value={stationSortField}
                    onValueChange={(value) => void setStationSortField(value as StationSortField)}
                  >
                    <SelectTrigger
                      aria-label={t('assets.stationSort.label')}
                      className="w-36 max-sm:w-auto"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="name">{t('assets.stationSort.name')}</SelectItem>
                      <SelectItem value="value">{t('assets.stationSort.value')}</SelectItem>
                      <SelectItem value="itemCount">{t('assets.stationSort.itemCount')}</SelectItem>
                      <SelectItem value="jumpsAway">{t('assets.stationSort.jumpsAway')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <GrantNote
                className="shrink-0 border-b border-line px-3"
                characterId={activeCharacterId}
                endpoints={LOCATION_ENDPOINTS}
                title={t('assets.jumpsAway.locationNotGrantedTitle')}
              />
            </>
          )}

          {askSummary.stacks > 0 && (
            <p
              data-testid="ask-estimate-note"
              className="shrink-0 border-b border-line px-3 py-1.5 text-[0.6875rem] text-text-dim"
            >
              {t('assets.askEstimate.note', {
                count: askSummary.stacks,
                value: formatIskCompact(askSummary.value),
              })}
            </p>
          )}

          {abyssalSummary && (
            <AbyssalValueNote
              summary={abyssalSummary}
              className="shrink-0 border-b border-line px-3 py-1.5"
            />
          )}

          {resolved.unresolved.length > 0 ? (
            <EmptyState
              title={t('assets.staleLink.title')}
              hint={t('assets.staleLink.hint')}
              className="py-8"
              action={
                <Button size="sm" onClick={() => void navigate(assetHref(null, [], query))}>
                  {t('assets.staleLink.action')}
                </Button>
              }
            />
          ) : rows.length === 0 ? (
            <EmptyState
              title={emptyCopy.title}
              hint={emptyCopy.hint}
              className="py-8"
              action={
                activeFilterCount > 0 ? (
                  <Button size="sm" onClick={resetFilters}>
                    {t('common.resetFilters')}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div
              ref={scrollParentRef}
              data-virtual-scroll-root
              role="region"
              aria-label={t('assets.treeLabel')}
              className="min-h-0 flex-1 overflow-y-auto"
            >
              {showItemColumns && (
                <ItemColumnLabels
                  showCost={assetItemActions.stockCostByTypeId !== null}
                  sort={levelSort}
                  onSort={toggleLevelSort}
                  t={t}
                />
              )}
              <div
                role="presentation"
                style={{ height: rowVirtualizer.getTotalSize(), position: 'relative' }}
              >
                {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                  const row = rows[virtualRow.index];
                  return (
                    <div
                      key={virtualRow.key}
                      data-index={virtualRow.index}
                      ref={rowVirtualizer.measureElement}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                    >
                      <BrowseRowView
                        row={row}
                        t={t}
                        typeNames={mergedTypeNames}
                        assetNames={assetNames}
                        characterBadges={characterBadges}
                        selectMode={selectMode}
                        selectedIds={selectedIds}
                        onToggleSelection={toggleNodeSelection}
                        stationLabelFor={stationLabelFor}
                        placeNicknames={placeNicknames}
                        nodeLabel={nodeLabel}
                        locationNames={mergedLocationNames}
                        securityForStation={securityForStation}
                        jumpsAwayFor={jumpsAwayOf}
                        pinStateFor={pinStateFor}
                        onTogglePin={(locationId) => void handleTogglePin(locationId)}
                        pathStationId={pathStationId}
                        pathSegments={pathSegments}
                        trailFor={trailFor}
                        nodePathFor={nodePathFor}
                        rootStationIdFor={rootStationIdFor}
                        query={query}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Panel>
      </AssetItemActionsContext.Provider>
    </div>
  );
}
