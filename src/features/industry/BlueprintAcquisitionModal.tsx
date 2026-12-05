import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  ColumnPickerMenu,
  DataTable,
  EmptyState,
  Eyebrow,
  Modal,
  Spinner,
  useOpenAfterMenu,
} from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { TableScroll } from '@/components/ui/TableScroll';
import { Well } from '@/components/ui/Well';
import type { MaterialSourcing } from '@/engine/industry/types';
import { blueprintLpRate } from '@/engine/loyalty/marketLpValue';
import { DEFAULT_JUMP_RANGE } from '@/engine/route/jumpRange';
import { loadContractLocationInfo } from '@/features/bpcContracts/blueprintLocation';
import { loadRegionName } from '@/features/bpcContracts/regionNames';
import { loadPublicBpcContracts } from '@/features/bpcContracts/syncedContracts';
import { useLpValue } from '@/features/loyalty/lpValue';
import type { ItemMenuFor } from '@/features/market/ItemContextMenu';
import { findLpOfferMatches, type LpOfferMatch } from '@/features/market/appraisalLpAcquisition';
import {
  loadGlobalMarketOverrides,
  loadOrderBookView,
  orderBookLocationFor,
  type OrderBookView,
} from '@/features/market/orderBookView';
import {
  useCurrentSystem,
  useJumpRangeFilter,
  type JumpsCellValue,
} from '@/features/route/currentSystem';
import { LpValueField } from '@/features/settings/LpValueSettingsForm';
import { useColumnVisibility } from '@/lib/columnVisibility';
import { idSetKey } from '@/lib/idSetKey';
import { formatIsk } from '@/lib/isk';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { DEFAULT_TRADE_HUB, getTradeHub, type TradeHub } from '@/market/hubs';
import { AcquisitionFilterBar, type AcquisitionPickerFilters } from './AcquisitionFilterBar';
import { AcquisitionInventionFacts } from './AcquisitionInventionFacts';
import { AcquisitionManualForm } from './AcquisitionManualForm';
import { AcquisitionQuickPicks } from './AcquisitionQuickPicks';
import { AcquisitionRowMenu } from './AcquisitionRowMenu';
import { OriginalSpreadField } from './OriginalSpreadField';
import { BpcContractModal } from '@/features/bpcContracts/BpcContractModal';
import { AskToCopyDialog } from '@/features/communities/AskToCopyDialog';
import {
  ACQUISITION_SOURCE_GROUPS,
  acquisitionRows,
  autoPickRow,
  currentPickRow,
  filterAcquisitionRows,
  quickPicks,
  sourceGroupOf,
  type AcquisitionRow,
  type AcquisitionSourceGroup,
  type PlanRuns,
  type ResolvedTier,
} from './blueprintAcquisitionRows';
import {
  contractOfferRows,
  groupContractOffers,
  groupMarketSells,
  inventTierRows,
  lpOfferRows,
  marketSellRows,
  overridePatchFor,
  withSpreadJobs,
  ownedTierRows,
  runsForPickedRow,
  type AcquisitionOwnedCopy,
  type CommunityTierRow,
  type InventTierRow,
  type InventionPlanTierRow,
} from './blueprintAcquisitionSources';
import { loadLpTurnInPricer } from './blueprintPurchaseOffers';
import type { InventionQuoteResult } from './inventionSources';
import {
  ACQUISITION_DEFAULT_COLUMNS,
  ACQUISITION_OPTIONAL_COLUMNS,
  useAcquisitionColumns,
  useAcquisitionColumnSetting,
} from './useAcquisitionColumns';

export type { AcquisitionOwnedCopy } from './blueprintAcquisitionSources';

type Load<T> =
  | { status: 'loading'; retry: () => void }
  | { status: 'unavailable'; retry: () => void }
  | { status: 'ready'; data: T; retry: () => void };
const LOADING_SPINNER_DELAY_MS = 200;

const NO_COMMUNITY: readonly CommunityTierRow[] = [];

interface BlueprintAcquisitionModalProps {
  onClose: () => void;
  characterId: number;
  blueprintTypeID: number;
  blueprintName: string;
  ownedCopies: readonly AcquisitionOwnedCopy[];
  communityCopies?: readonly CommunityTierRow[];
  currentTier?: (ResolvedTier & { pool?: PlanRuns }) | null;
  sourcing: MaterialSourcing | undefined;
  onSourcingChange: (typeID: number, patch: MaterialSourcing) => void;
  onPickRuns?: (runs: number) => void;
  onSearchBpcSourcing: (blueprintTypeID: number) => void;
  planHubId: TradeHub['id'];
  invention?: { result: InventionQuoteResult; t1BlueprintName: string } | null;
  inventionPlanRow?: InventionPlanTierRow | null;
  onPlanInvention?: (row: InventTierRow, copies: number) => void;
  itemMenuFor?: ItemMenuFor;
  itemActionsFor?: (typeId: number) => ReactElement;
}

function useLoad<T>(load: () => Promise<T | null>, key: string): Load<T> {
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });
  const loader = useCallback(() => latest.current(), [key]); // eslint-disable-line react-hooks/exhaustive-deps -- see above
  const result = useKeyedLoad(key, loader);
  if (result.status === 'ready') {
    return result.data === null
      ? { status: 'unavailable', retry: result.retry }
      : { status: 'ready', data: result.data, retry: result.retry };
  }
  return result.status === 'failed'
    ? { status: 'unavailable', retry: result.retry }
    : { status: 'loading', retry: result.retry };
}

interface Place {
  name: string | null;
  systemId: number | null;
}

function useIdLookup<T>(
  ids: readonly number[],
  load: (id: number) => Promise<T>
): ReadonlyMap<number, T> | null {
  const key = idSetKey(ids);
  const loader = useCallback(async () => {
    const list = key === '' ? [] : key.split(',').map(Number);
    const entries = await Promise.all(
      list.map(async (id) => [id, await load(id).catch(() => null)] as const)
    );
    return new Map(
      entries.flatMap(([id, value]) => (value === null ? [] : [[id, value] as const]))
    );
  }, [key, load]);
  return useKeptLoad(useKeyedLoad(key, loader)).data ?? null;
}

const loadPlace = async (id: number): Promise<Place> => {
  const info = await loadContractLocationInfo(id);
  return { name: info.name, systemId: info.systemId ?? null };
};

function defaultFilters(hubId: TradeHub['id']): AcquisitionPickerFilters {
  return {
    sources: new Set(ACQUISITION_SOURCE_GROUPS),
    type: 'all',
    minMe: 0,
    minTe: 0,
    hideBlocked: false,
    range: DEFAULT_JUMP_RANGE,
    hubId,
    contractScope: 'hub',
  };
}

export function BlueprintAcquisitionModal({
  onClose,
  characterId,
  blueprintTypeID,
  blueprintName,
  ownedCopies,
  communityCopies = NO_COMMUNITY,
  currentTier = null,
  sourcing,
  onSourcingChange,
  onPickRuns,
  onSearchBpcSourcing,
  planHubId,
  invention,
  inventionPlanRow = null,
  onPlanInvention,
  itemMenuFor,
  itemActionsFor,
}: BlueprintAcquisitionModalProps) {
  const { t } = useTranslation();
  const override = sourcing?.acquisitionTierOverride;
  const [manualTouched, setManualTouched] = useState(false);
  const planHub = getTradeHub(planHubId)?.id ?? DEFAULT_TRADE_HUB.id;
  const [filters, setFilters] = useState<AcquisitionPickerFilters>(() => defaultFilters(planHub));
  const { range, hubId, contractScope } = filters;
  const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
  const [openContractId, setOpenContractId] = useState<number | null>(null);
  const [askRow, setAskRow] = useState<CommunityTierRow | null>(null);
  const afterMenu = useOpenAfterMenu();

  const lpValue = useLpValue((state) => state.value);
  useHydratedStore(useLpValue);

  const contracts = useLoad(async () => {
    const cached = await loadPublicBpcContracts();
    return cached ? { copies: cached.data.rows, originals: cached.data.originals ?? [] } : null;
  }, String(characterId));
  const market = useLoad<OrderBookView>(
    async () =>
      loadOrderBookView(
        blueprintTypeID,
        orderBookLocationFor('region', null, hub, await loadGlobalMarketOverrides())
      ),
    `${hub.id}:${blueprintTypeID}`
  );
  const marketView = market.status === 'ready' ? market.data : null;
  const lp = useLoad<readonly LpOfferMatch[]>(
    async () =>
      (await findLpOfferMatches(characterId, [blueprintTypeID])).matchesByTypeId.get(
        blueprintTypeID
      ) ?? [],
    `${characterId}:${blueprintTypeID}`
  );
  const lpOffers = lp.status === 'ready' ? lp.data.map((m) => m.offer) : [];
  const turnIns = useLoad(
    () => loadLpTurnInPricer(hub, lpOffers, true),
    `${hub.id}:${lpOffers.map((o) => o.offer_id).join(',')}`
  );

  const planRuns = currentTier?.pool ?? null;

  const rows = useMemo(
    () =>
      acquisitionRows(
        {
          owned: ownedTierRows(ownedCopies),
          community: communityCopies,
          contracts:
            contracts.status === 'ready'
              ? groupContractOffers(
                  contractOfferRows({
                    ...contracts.data,
                    blueprintTypeID,
                    regionId: contractScope === 'all' ? null : hub.regionId,
                  })
                )
              : [],
          market:
            marketView && marketView.status !== 'failed'
              ? groupMarketSells(marketSellRows(marketView.sell, hub.stationId))
              : [],
          lp:
            lp.status === 'ready'
              ? lpOfferRows(
                  lp.data,
                  blueprintLpRate(lpValue),
                  turnIns.status === 'ready' ? turnIns.data : () => null
                )
              : [],
          invent: invention ? inventTierRows(invention.result.quote) : [],
          inventionPlan: inventionPlanRow ? [inventionPlanRow] : [],
        },
        planRuns
      ),
    [
      ownedCopies,
      communityCopies,
      contracts,
      blueprintTypeID,
      contractScope,
      hub.regionId,
      hub.stationId,
      marketView,
      lp,
      lpValue,
      turnIns,
      invention,
      inventionPlanRow,
      planRuns,
    ]
  );

  const places = useIdLookup(
    rows.flatMap((row) => (row.locationId === null ? [] : [row.locationId])),
    loadPlace
  );
  const contractListings = contracts.status === 'ready' ? contracts.data : null;
  const openListing = useMemo(
    () =>
      openContractId === null || contractListings === null
        ? null
        : ([...contractListings.copies, ...contractListings.originals].find(
            (row) => row.contractId === openContractId
          ) ?? null),
    [openContractId, contractListings]
  );
  const regionNames = useIdLookup(
    openListing ? [hub.regionId, openListing.regionId] : [hub.regionId],
    loadRegionName
  );
  const hubRegionName =
    regionNames?.get(hub.regionId) ?? t('industry.bpAcqHubRegion', { hub: hub.systemName });

  const currentSystem = useCurrentSystem();
  const jumpFilter = useJumpRangeFilter(currentSystem, range);
  const systemOf = useCallback(
    (row: AcquisitionRow) =>
      row.systemId ??
      (row.locationId === null ? null : (places?.get(row.locationId)?.systemId ?? null)),
    [places]
  );
  const jumpsCell = useCallback(
    (row: AcquisitionRow): JumpsCellValue => {
      if (row.locationId !== null && places === null) return { kind: 'loading' };
      const systemId = systemOf(row);
      if (systemId === null) return { kind: 'value', count: null };
      if (jumpFilter.jumpsStatus !== 'ready') return { kind: jumpFilter.jumpsStatus };
      return { kind: 'value', count: jumpFilter.jumps?.get(systemId) ?? null };
    },
    [places, systemOf, jumpFilter]
  );
  const jumpsOf = useCallback(
    (row: AcquisitionRow) => {
      const cell = jumpsCell(row);
      return cell.kind === 'value' ? cell.count : null;
    },
    [jumpsCell]
  );
  const placeOf = useCallback(
    (row: AcquisitionRow) =>
      row.row.kind === 'community'
        ? row.row.placeName
        : row.locationId === null
          ? null
          : (places?.get(row.locationId)?.name ?? null),
    [places]
  );

  const visible = useMemo(
    () =>
      filterAcquisitionRows(
        rows,
        filters,
        jumpFilter.allowed ? { allowed: jumpFilter.allowed, systemOf } : null
      ),
    [rows, filters, jumpFilter.allowed, systemOf]
  );
  const counts = useMemo(() => {
    const byGroup = new Map<AcquisitionSourceGroup, number>();
    for (const row of rows) {
      const group = sourceGroupOf(row.source);
      byGroup.set(group, (byGroup.get(group) ?? 0) + 1);
    }
    return byGroup;
  }, [rows]);
  const picks = useMemo(() => quickPicks(visible, jumpsOf), [visible, jumpsOf]);

  const current = override ? currentPickRow(rows, sourcing, currentTier) : null;
  const auto = !override && currentTier ? autoPickRow(rows, currentTier) : null;
  const usingRow = current ?? auto;

  const tierText = (row: { me: number; te: number }) =>
    t('industry.blueprintAcquisitionTier', { me: row.me, te: row.te });
  const describe = (row: AcquisitionRow) =>
    [
      t(`industry.bpAcqSource.${row.source}`),
      row.original ? t('industry.bpAcqBpo') : t('industry.bpAcqBpc'),
      tierText(row),
    ].join(' · ');
  const placeLine = (row: AcquisitionRow) => {
    const jumps = jumpsOf(row);
    const name = placeOf(row) ?? (row.row.kind === 'lp' ? row.row.corpName : null);
    return [jumps === null ? null : t('industry.bpAcqJumps', { count: jumps }), name]
      .filter(Boolean)
      .join(' · ');
  };
  const costText = (row: AcquisitionRow) =>
    row.planCost === null ? '' : ` · ${t('industry.bpAcqIsk', { isk: formatIsk(row.planCost) })}`;

  let usingText: string;
  if (current) usingText = describe(current) + costText(current);
  else if (override)
    usingText = t('industry.bpAcqUsingManual', {
      tier: tierText(override),
      price:
        sourcing?.overridePrice === undefined
          ? ''
          : ` · ${t('industry.bpAcqIsk', { isk: formatIsk(sourcing.overridePrice) })}`,
    });
  else if (auto)
    usingText = t('industry.bpAcqUsingAuto', { pick: describe(auto) + costText(auto) });
  else if (currentTier) usingText = t('industry.bpAcqUsingAuto', { pick: tierText(currentTier) });
  else usingText = t('industry.bpAcqUsingNothing');

  function pick(row: AcquisitionRow) {
    if (!row.pickable) {
      if (row.row.kind === 'contract') setOpenContractId(row.row.contractId);
      return;
    }
    const patch = overridePatchFor(row.row, override?.spreadJobs);
    onSourcingChange(blueprintTypeID, patch);
    const runs = runsForPickedRow(row.row);
    if (runs !== null) onPickRuns?.(runs);
    if (!patch.acquisitionTierOverride?.original) onClose();
  }

  const planInvention = useMemo(
    () =>
      onPlanInvention &&
      ((row: AcquisitionRow) => {
        if (row.row.kind !== 'invent') return;
        const copies = row.price && row.planCost ? Math.round(row.planCost / row.price) : 1;
        onPlanInvention(row.row, Math.max(1, copies));
      }),
    [onPlanInvention]
  );

  function setSpreadJobs(spreadJobs: number | undefined) {
    if (override) onSourcingChange(blueprintTypeID, withSpreadJobs(override, spreadJobs));
  }

  function useAutomatic() {
    onSourcingChange(blueprintTypeID, {
      acquisitionTierOverride: undefined,
      overridePrice: undefined,
    });
    onClose();
  }

  const columnVisibility = useColumnVisibility(
    useAcquisitionColumnSetting,
    ACQUISITION_DEFAULT_COLUMNS
  );
  const { columns, columnsById } = useAcquisitionColumns({
    isVisible: columnVisibility.isVisible,
    planRuns,
    placeOf,
    jumpsOf: jumpsCell,
    systemOf,
    usingKey: current?.key ?? null,
    autoKey: auto?.key ?? null,
    inventFrom: invention?.t1BlueprintName ?? null,
    onAskToCopy: setAskRow,
    onPick: pick,
    onPlanInvention: planInvention,
  });

  const loading = [
    contracts.status === 'loading' && t('industry.bpAcqContractsLoading'),
    market.status === 'loading' && t('industry.bpAcqMarketLoading'),
    lp.status === 'loading' && t('industry.bpAcqLpLoading'),
  ].filter((line): line is string => Boolean(line));
  const unavailable = [
    contracts.status === 'unavailable' && {
      text: t('industry.bpAcqContractsUnavailable'),
      retry: contracts.retry,
    },
    (market.status === 'unavailable' || marketView?.status === 'failed') && {
      text: t('industry.bpAcqMarketUnavailable'),
      retry: market.retry,
    },
    lp.status === 'unavailable' && { text: t('industry.bpAcqLpUnavailable'), retry: lp.retry },
    lp.status === 'ready' &&
      lpOffers.length > 0 &&
      turnIns.status === 'unavailable' && {
        text: t('industry.bpAcqLpTurnInsUnavailable'),
        retry: turnIns.retry,
      },
  ].filter((line): line is { text: string; retry: () => void } => Boolean(line));
  const hasLp = rows.some((row) => row.source === 'lp');

  return (
    <Modal
      open
      placement="wide"
      onClose={onClose}
      title={
        itemMenuFor
          ? itemMenuFor(
              blueprintTypeID,
              <span>{t('industry.blueprintAcquisitionModalTitle', { name: blueprintName })}</span>
            )
          : t('industry.blueprintAcquisitionModalTitle', { name: blueprintName })
      }
      titleActions={itemActionsFor?.(blueprintTypeID)}
      dirty={manualTouched}
      footer={
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <AcquisitionManualForm
            sourcing={sourcing}
            onTouched={() => setManualTouched(true)}
            onApply={(patch) => {
              onSourcingChange(blueprintTypeID, patch);
              onClose();
            }}
          />
          {override?.original && (
            <OriginalSpreadField
              spreadJobs={override.spreadJobs}
              price={sourcing?.overridePrice}
              onChange={setSpreadJobs}
            />
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-3 text-xs">
        <p className="text-text-dim">
          {planRuns === null
            ? t('industry.bpAcqHubHint')
            : `${t('industry.bpAcqPlanRuns', { count: planRuns.neededRuns })} · ${t('industry.bpAcqHubHint')}`}
        </p>
        <Well tone="accent" role="status" className="flex flex-wrap items-center gap-2">
          <Eyebrow as="span">{t('industry.bpAcqUsing')}</Eyebrow>
          <span className="min-w-0 flex-1">{usingText}</span>
          {override && (
            <Button size="sm" variant="ghost" onClick={useAutomatic}>
              {t('industry.bpAcqResetAutomatic')}
            </Button>
          )}
        </Well>

        <AcquisitionQuickPicks
          picks={picks}
          selectedKey={usingRow?.key ?? null}
          describe={describe}
          placeLine={placeLine}
          onPick={pick}
        />

        <AcquisitionFilterBar
          value={filters}
          onChange={setFilters}
          planHubId={planHub}
          hubRegionName={hubRegionName}
          counts={counts}
          canInvent={invention != null}
          rangeStatus={jumpFilter.status}
          currentSystem={currentSystem}
          resultCount={visible.length}
          onSeeAll={() => onSearchBpcSourcing(blueprintTypeID)}
          columnPicker={
            <ColumnPickerMenu
              available={ACQUISITION_OPTIONAL_COLUMNS}
              visible={columnVisibility.visible}
              columnsById={columnsById}
              onToggle={columnVisibility.toggle}
              onReset={columnVisibility.reset}
              buttonLabel={t('common.columnsButton')}
              menuTitle={t('common.columnsMenuTitle')}
              resetLabel={t('common.resetColumns')}
              size="sm"
            />
          }
        />

        {loading.length > 0 && (
          <p className="flex items-center gap-2 text-text-dim">
            <Spinner size="sm" delayMs={LOADING_SPINNER_DELAY_MS} label={loading.join(' ')} />
            {loading.join(' ')}
          </p>
        )}
        {unavailable.map((line) => (
          <div key={line.text} className="flex flex-wrap items-center gap-2">
            <InlineError>{line.text}</InlineError>
            <Button size="sm" variant="ghost" onClick={line.retry}>
              {t('common.retry')}
            </Button>
          </div>
        ))}
        {marketView?.region.override && (
          <p className="text-text-dim">
            {t('market.globalMarketNote', { regionName: marketView.region.override.regionName })}
          </p>
        )}

        {visible.length === 0 ? (
          loading.length === 0 &&
          (rows.length === 0 ? (
            unavailable.length === 0 && (
              <EmptyState variant="inline" title={t('industry.bpAcqNoSources')} />
            )
          ) : (
            <EmptyState
              title={t('industry.bpAcqNoMatches')}
              action={
                <Button size="sm" onClick={() => setFilters(defaultFilters(planHub))}>
                  {t('common.resetFilters')}
                </Button>
              }
            />
          ))
        ) : (
          <TableScroll className="min-w-0">
            <DataTable
              label={t('industry.bpAcqTableLabel')}
              columns={columns}
              rows={visible}
              rowKey={(row) => row.key}
              defaultSort={{ columnId: 'price', direction: 'asc' }}
              density="compact"
              stackLayout="dense"
              mobileSort
              selectedRowKey={usingRow?.key ?? null}
              onRowClick={pick}
              rowClickable={(row) =>
                row.pickable ? row.key !== current?.key : row.row.kind === 'contract'
              }
              rowMoreActions
              rowContextMenu={(row, tr) => (
                <AcquisitionRowMenu
                  row={row}
                  placeName={placeOf(row)}
                  systemId={systemOf(row)}
                  onViewContract={(id) => afterMenu.run(() => setOpenContractId(id))}
                  onPlanInvention={planInvention}
                  onCloseAutoFocus={afterMenu.onCloseAutoFocus}
                >
                  {tr}
                </AcquisitionRowMenu>
              )}
              rowClassName={(row) => (row.pickable ? undefined : 'opacity-75')}
              stickyHeader={false}
            />
          </TableScroll>
        )}

        {hasLp && <LpValueField id="bp-acq-lp-value" note={t('industry.bpAcqLpValueHint')} />}
        {invention && filters.sources.has('invent') && <AcquisitionInventionFacts {...invention} />}
      </div>
      {openListing && (
        <BpcContractModal
          row={openListing}
          comparables={contractListings?.copies ?? []}
          characterId={characterId}
          blueprintName={blueprintName}
          regionName={regionNames?.get(openListing.regionId) ?? `#${openListing.regionId}`}
          onClose={() => setOpenContractId(null)}
        />
      )}
      {askRow?.askable && (
        <AskToCopyDialog
          characterId={characterId}
          offer={askRow.askable}
          blueprintName={blueprintName}
          holderName={askRow.memberName}
          onClose={() => setAskRow(null)}
        />
      )}
    </Modal>
  );
}
