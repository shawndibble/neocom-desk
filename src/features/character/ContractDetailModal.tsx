import { createNumberFormat } from '@/lib/numberLocale';
import { formatCount } from '@/lib/formatCount';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { cx } from '@/lib/cx';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataTable,
  EmptyState,
  Eyebrow,
  SlideOver,
  Spinner,
  StatChip,
  StatChips,
  TypeIcon,
  type DataTableColumn,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { useTableExport, type UseTableExport } from '@/components/ui/useTableExport';
import { DataGate } from '@/components/DataGate';
import { loadContractItemsDetailed } from './contractItems';
import { archivedContractItems, pastEsiWindow } from './contractArchive';
import { contractItemsCsvColumns } from './contractItemsCsv';
import { loadContractLocationName } from './contractLocationName';
import { loadTypeNames } from './typeNames';
import { ContractAbyssalValue } from '@/features/contracts/ContractAbyssalValue';
import { ContractDescriptionLinks } from '@/features/contracts/ContractDescriptionLinks';
import { ContractPriceCheck } from '@/features/contracts/ContractPriceCheck';
import { ContractTimeline } from '@/features/contracts/ContractTimeline';
import { CopyContractIdButton } from '@/features/contracts/CopyContractIdButton';
import { OpenAsFittingLink } from '@/features/contracts/OpenAsFittingLink';
import { OpenInEveButton } from '@/features/openInEve/OpenInEveButton';
import {
  CONTRACT_AVAILABILITY_KEY,
  CONTRACT_STATUS_KEY,
  CONTRACT_TYPE_KEY,
} from './contractLabels';
import { ItemInfoLink } from '@/features/entities';
import { BuildPlanContextMenu } from '@/features/industry/BuildPlanContextMenu';
import { useHubFor } from '@/features/market/hub';
import { useMutaplasmidLookup } from '@/features/abyssal/mutaplasmidData';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import { CharacterLink, CorporationLink, PlaceLink, SystemLink } from '@/features/entities';
import { resolvePlaceSystemId } from '@/features/route/placeSystem';
import { loadSystemName } from './systemSecurity';
import { StandingTag } from './StandingTag';
import { ContractReceiverLink } from './ContractReceiverLink';
import { contractIssuer, type ContractReceiver } from './contractCounterparty';
import type { EffectiveStanding } from './contactStandings';
import { useOwnContractPriceCheck } from './useOwnContractPriceCheck';
import { formatContractIsk, formatIsk } from '@/lib/isk';
import { Link } from 'react-router-dom';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { priceDiffers } from '@/engine/communities/buybackContracts';
import { useBuybackLinks } from '@/features/communities/buybackLinks';
import { communityRequestPath } from '@/features/communities/communityStore';
import { formatDuration } from '@/lib/duration';
import { formatTimestamp } from '@/lib/timestamp';
import { useNow } from '@/lib/useNow';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { contractStatusTone, isActiveContractStatus } from '@/engine/contracts/contractStatus';
import { contractTimeline } from '@/engine/contracts/contractTimeline';
import { courierDeliveryDeadlineMs } from '@/engine/contracts/courierDeadline';
import { useTimeZone } from '@/lib/timeFormat';
import type { Contract, ContractItem } from '@/esi/endpoints';
import { TableScroll } from '@/components/ui/TableScroll';

const formatDecimal = createNumberFormat({ maximumFractionDigits: 3 });

export interface ContractDetailModalProps {
  characterId: number;
  corporationId?: number;
  contract: Contract;
  issuerName: string;
  issuerStanding?: EffectiveStanding | null;
  receiver?: ContractReceiver | null;
  receiverName?: string;
  receiverStanding?: EffectiveStanding | null;
  onClose: () => void;
}

interface LocationState {
  start: string | null;
  end: string | null;
}

interface SystemRef {
  id: number;
  name: string;
}

interface SystemsState {
  start: SystemRef | null;
  end: SystemRef | null;
}

async function loadLocationSystem(
  characterId: number,
  locationId: number | undefined,
  locationName: string | null
): Promise<SystemRef | null> {
  if (!locationId || locationName === null) return null;
  const id = await resolvePlaceSystemId(locationId, characterId).catch(() => null);
  if (id === null) return null;
  const name = await loadSystemName(id).catch(() => null);
  return name === null ? null : { id, name };
}

interface ItemsState {
  list: ContractItem[];
  typeNames: Map<number, string>;
  notKept?: boolean;
}

const HAS_ITEMS = new Set<Contract['type']>(['item_exchange', 'auction']);

export function ContractDetailModal({
  characterId,
  corporationId,
  contract,
  issuerName,
  issuerStanding = null,
  receiver = null,
  receiverName = '',
  receiverStanding = null,
  onClose,
}: ContractDetailModalProps) {
  const { t } = useTranslation();
  const issuer = contractIssuer(contract);
  const buyback = useBuybackLinks(characterId).get(contract.contract_id);
  const timeZone = useTimeZone();
  const now = useNow();
  const deliverByMs = courierDeliveryDeadlineMs(contract);
  const { hubId } = useHubFor('contracts');
  const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
  const isAbyssalType = useMutaplasmidLookup()?.isAbyssalType;
  const startLocationId = contract.start_location_id;
  const endLocationId = contract.end_location_id;
  const loadLocation = useCallback(async (): Promise<LocationState> => {
    const [start, end] = await Promise.all([
      startLocationId ? loadContractLocationName(characterId, startLocationId) : null,
      endLocationId ? loadContractLocationName(characterId, endLocationId) : null,
    ]);
    return { start, end };
  }, [characterId, startLocationId, endLocationId]);
  const locationKey = `${characterId}:${startLocationId ?? ''}:${endLocationId ?? ''}`;
  const location = useKeyedLoad(locationKey, loadLocation).data;

  const isCourier = contract.type === 'courier';
  const loadSystems = useCallback(async (): Promise<SystemsState> => {
    const [start, end] = await Promise.all([
      loadLocationSystem(characterId, startLocationId, location?.start ?? null),
      isCourier ? loadLocationSystem(characterId, endLocationId, location?.end ?? null) : null,
    ]);
    return { start, end };
  }, [characterId, startLocationId, endLocationId, isCourier, location]);
  const systems = useKeyedLoad(
    location === undefined ? null : `${locationKey}:${isCourier}`,
    loadSystems
  ).data;

  const pastEsi = pastEsiWindow(contract);
  const contractId = contract.contract_id;
  const loadItems = useCallback(async (): Promise<ItemsState> => {
    const outcome = await loadContractItemsDetailed(characterId, contractId, corporationId);
    if (outcome.result !== null) {
      const list = outcome.result.data;
      return { list, typeNames: await loadTypeNames(list.map((item) => item.type_id)) };
    }
    const kept =
      corporationId === undefined ? await archivedContractItems(characterId, contractId) : null;
    if (kept) {
      return { list: kept, typeNames: await loadTypeNames(kept.map((item) => item.type_id)) };
    }
    if (outcome.failureStatus !== 404) throw new Error('contract items unavailable');
    return {
      list: [],
      typeNames: new Map(),
      notKept: corporationId === undefined && pastEsi,
    };
  }, [characterId, corporationId, contractId, pastEsi]);
  const itemsLoad = useKeyedLoad(
    HAS_ITEMS.has(contract.type) ? `${characterId}:${corporationId ?? ''}:${contractId}` : null,
    loadItems
  );
  const items = itemsLoad.data;
  const itemsFailed = itemsLoad.status === 'failed';
  const itemsNotKept = items?.notKept === true;

  const priceCheck = useOwnContractPriceCheck({
    contract,
    items: HAS_ITEMS.has(contract.type) ? items?.list : undefined,
    hub,
    isAbyssalType,
  });

  const abyssalCount = items?.list.filter((item) => isAbyssalType?.(item.type_id)).length ?? 0;
  const isRoute =
    !!contract.end_location_id && contract.end_location_id !== contract.start_location_id;
  const title = t(CONTRACT_TYPE_KEY[contract.type]);

  const included = items?.list.filter((item) => item.is_included) ?? [];
  const requested = items?.list.filter((item) => !item.is_included) ?? [];
  const itemColumns: DataTableColumn<ContractItem>[] | undefined = items && [
    {
      id: 'name',
      stickyStart: true,
      header: t('contracts.detailItemName'),
      sortValue: (item) => items.typeNames.get(item.type_id) ?? `#${item.type_id}`,
      render: (item) => (
        <ItemInfoLink typeId={item.type_id}>
          <span className="flex items-center gap-1.5">
            <TypeIcon
              typeId={item.type_id}
              size={32}
              width={20}
              height={20}
              className="shrink-0 rounded-xs border border-line"
            />
            {items.typeNames.get(item.type_id) ?? `#${item.type_id}`}
          </span>
        </ItemInfoLink>
      ),
    },
    {
      id: 'quantity',
      header: t('contracts.detailQuantity'),
      align: 'right',
      className: 'tabular-nums',
      sortValue: (item) => item.quantity,
      render: (item) => formatCount(item.quantity),
    },
  ];

  const iskFigures = [
    { key: 'price', label: t('contracts.detailPrice'), value: contract.price },
    { key: 'reward', label: t('contracts.detailReward'), value: contract.reward },
    { key: 'collateral', label: t('contracts.detailCollateral'), value: contract.collateral },
    { key: 'buyout', label: t('contracts.detailBuyout'), value: contract.buyout },
  ].filter((figure): figure is typeof figure & { value: number } => (figure.value ?? 0) > 0);
  const itemForItem = items !== undefined && iskFigures.length === 0 && requested.length > 0;
  const finishedAt = contract.date_completed;
  const timeline = contractTimeline(contract, now);
  const timelineEnd = timeline[timeline.length - 1]!.key;
  const hasItemLines = items !== undefined && items.list.length > 0;
  const volumeText =
    contract.volume !== undefined && contract.volume > 0
      ? `${formatDecimal(contract.volume)} m³`
      : null;
  const msLeft = new Date(contract.date_expired).getTime() - now;
  const countdown =
    isActiveContractStatus(contract.status) && msLeft > 0 ? formatDuration(msLeft / 1000) : null;

  return (
    <SlideOver
      open
      onClose={onClose}
      contentKey={contract.contract_id}
      maxWidthClassName="max-w-[28rem]"
      title={
        <span className="flex flex-wrap items-center gap-2">
          {title}
          <Pill tone={contractStatusTone(contract.status)}>
            {t(CONTRACT_STATUS_KEY[contract.status])}
          </Pill>
        </span>
      }
      subtitle={
        <span className="flex flex-wrap items-center gap-x-1 gap-y-1">
          <span className="tabular-nums">{contract.contract_id}</span>
          <CopyContractIdButton contractId={contract.contract_id} />
          <OpenInEveButton
            kind="contract"
            id={contract.contract_id}
            name={t('contractDetail.openInEveName', { id: contract.contract_id })}
          />
          <OpenAsFittingLink contractId={contract.contract_id} lines={items?.list} />
        </span>
      }
    >
      <div className="space-y-5 text-xs">
        {buyback && (
          <p className="space-y-1">
            <Link
              to={communityRequestPath(buyback.communityId, buyback.requestId)}
              className={`${inlineLinkClassName} inline-flex min-h-9 items-center md:min-h-0`}
            >
              {t('contractDetail.buyback', {
                title: buyback.requestTitle,
                community: buyback.communityName,
              })}
            </Link>
            {contract.price !== undefined && priceDiffers(contract.price, buyback.quotedTotal) && (
              <span className="block text-warning">
                {t('contractDetail.buybackDiffers', { quoted: formatIsk(buyback.quotedTotal) })}
              </span>
            )}
          </p>
        )}
        <StatChips>
          {iskFigures.map((figure, index) => (
            <StatChip
              key={figure.key}
              emphasis={index === 0}
              label={figure.label}
              value={formatContractIsk(figure.value)}
            />
          ))}
          {itemForItem && (
            <StatChip
              emphasis
              label={t('contractDetail.headlineTermsLabel')}
              value={t('contractDetail.headlineItemForItem')}
            />
          )}
          {hasItemLines && (
            <StatChip
              label={t('contractDetail.headlineItemsLabel')}
              value={`${t('contractDetail.headlineItems', { count: items.list.length })}${volumeText ? ` · ${volumeText}` : ''}`}
            />
          )}
          {!hasItemLines && volumeText && (
            <StatChip label={t('contracts.detailVolume')} value={volumeText} />
          )}
          {contract.days_to_complete !== undefined && contract.days_to_complete > 0 && (
            <StatChip
              label={t('contracts.detailDaysToComplete')}
              value={String(contract.days_to_complete)}
            />
          )}
          {deliverByMs !== null && (
            <StatChip
              label={t('contracts.detailDeliverBy')}
              value={formatTimestamp(new Date(deliverByMs), timeZone)}
            />
          )}
          {finishedAt ? (
            <StatChip
              label={t('contractDetail.timelineCompleted')}
              value={formatTimestamp(new Date(finishedAt), timeZone)}
            />
          ) : timelineEnd === 'expires' ? (
            countdown !== null ? (
              <StatChip label={t('contractDetail.headlineExpiresIn')} value={countdown} />
            ) : (
              <StatChip
                label={t('contractDetail.timelineExpires')}
                value={formatTimestamp(new Date(contract.date_expired), timeZone)}
              />
            )
          ) : timelineEnd === 'expired' ? (
            <StatChip
              label={t('contractDetail.timelineExpired')}
              value={formatTimestamp(new Date(contract.date_expired), timeZone)}
            />
          ) : null}
        </StatChips>

        {contract.title && (
          <div className="min-w-0 space-y-1.5">
            <Eyebrow>{t('contracts.detailDescription')}</Eyebrow>
            <p className="break-words">{contract.title}</p>
            <ContractDescriptionLinks description={contract.title} />
          </div>
        )}

        {HAS_ITEMS.has(contract.type) && (
          <DataGate
            status={itemsFailed ? 'failed' : items === undefined ? 'busy' : 'ok'}
            title={t('common.couldntLoad')}
            hint={t('contracts.detailItemsFailedHint')}
            onRetry={itemsLoad.retry}
            resetKey={contract.contract_id}
            busy={
              <div className="flex justify-center py-4">
                <Spinner size="sm" label={t('common.loading')} />
              </div>
            }
          >
            {items !== undefined &&
              (items.list.length === 0 ? (
                <EmptyState
                  title={
                    itemsNotKept ? t('contracts.detailItemsNotKept') : t('contracts.detailNoItems')
                  }
                  className="py-4"
                />
              ) : (
                itemColumns && (
                  <ContractItems
                    contractId={contract.contract_id}
                    columns={itemColumns}
                    included={included}
                    requested={requested}
                    allItems={items.list}
                    typeNames={items.typeNames}
                  />
                )
              ))}
          </DataGate>
        )}

        {priceCheck && <ContractPriceCheck {...priceCheck} />}
        {abyssalCount > 0 && (
          <ContractAbyssalValue value={{ estimated: 0, priced: 0, unpriced: abyssalCount }} />
        )}

        <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
          <div>
            <Eyebrow>{t('contracts.detailIssuedBy')}</Eyebrow>
            <p className="flex flex-wrap items-center gap-1.5">
              {issuer.kind === 'corporation' ? (
                <CorporationLink id={issuer.id}>{issuerName}</CorporationLink>
              ) : (
                <CharacterLink id={issuer.id}>{issuerName}</CharacterLink>
              )}
              <StandingTag standing={issuerStanding} />
            </p>
          </div>
          {receiver && (
            <div>
              <Eyebrow>{t('contracts.detailReceivedBy')}</Eyebrow>
              <p>
                <ContractReceiverLink
                  receiver={receiver}
                  name={receiverName}
                  standing={receiverStanding}
                />
              </p>
            </div>
          )}
          {contract.start_location_id && (
            <PlaceBlock
              label={t('contracts.detailLocation')}
              from={{
                id: contract.start_location_id,
                name: location?.start,
                system: systems?.start ?? null,
              }}
              to={
                isRoute && contract.end_location_id
                  ? {
                      id: contract.end_location_id,
                      name: location?.end,
                      system: systems?.end ?? null,
                    }
                  : null
              }
            />
          )}
        </div>

        <ContractTimeline steps={timeline} />

        <p className="border-t border-line pt-3 text-text-dim">
          {title} · {t(CONTRACT_AVAILABILITY_KEY[contract.availability])}
        </p>
      </div>
    </SlideOver>
  );
}

function ContractItems({
  contractId,
  columns,
  included,
  requested,
  allItems,
  typeNames,
}: {
  contractId: number;
  columns: DataTableColumn<ContractItem>[];
  included: ContractItem[];
  requested: ContractItem[];
  allItems: ContractItem[];
  typeNames: ReadonlyMap<number, string>;
}) {
  const { t } = useTranslation();
  const csvColumns = useMemo(() => contractItemsCsvColumns(t, typeNames), [t, typeNames]);
  const tableExport = useTableExport({
    surface: 'contract-items',
    rows: allItems,
    columns: csvColumns,
    qualifier: String(contractId),
    source: 'rows',
  });
  return (
    <>
      <div className="flex justify-end">
        <TableActionsMenu name={t('contracts.detailItemsAll')} tableExport={tableExport} />
      </div>
      <ItemSection
        title={t('contracts.detailItemsIncluded')}
        columns={columns}
        items={included}
        typeNames={typeNames}
        tableExport={tableExport}
      />
      <ItemSection
        title={t('contracts.detailItemsRequested')}
        columns={columns}
        items={requested}
        typeNames={typeNames}
        tableExport={tableExport}
      />
    </>
  );
}

function ItemSection({
  title,
  columns,
  items,
  typeNames,
  tableExport,
}: {
  title: string;
  columns: DataTableColumn<ContractItem>[];
  items: ContractItem[];
  typeNames: ReadonlyMap<number, string>;
  tableExport: UseTableExport<ContractItem>;
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 border-b border-line pb-1">
        <h3 className={cx(eyebrowClassName, 'flex items-center gap-1.5')}>{title}</h3>
      </div>
      <TableScroll>
        <DataTable
          {...tableExport.tableProps}
          label={title}
          columns={columns}
          rows={items}
          rowKey={(item) => item.record_id}
          density="compact"
          responsive="table"
          rowMoreActions
          rowContextMenu={(item, tr) => (
            <BuildPlanContextMenu
              typeId={item.type_id}
              itemName={typeNames.get(item.type_id)}
              trigger={tr}
            />
          )}
        />
      </TableScroll>
    </div>
  );
}

interface PlaceEnd {
  id: number;
  name: string | null | undefined;
  system: SystemRef | null;
}

function leadingSystem(name: string, system: string): { separator: string; rest: string } | null {
  if (!name.startsWith(system)) return null;
  const match = /^( - | )(.+)$/.exec(name.slice(system.length));
  return match ? { separator: match[1], rest: match[2] } : null;
}

function PlaceName({ id, name, system }: PlaceEnd) {
  const { t } = useTranslation();
  if (name === undefined) return <Spinner size="sm" label={t('common.loading')} />;
  if (name === null) return <>{`#${id}`}</>;
  const lead = system ? leadingSystem(name, system.name) : null;
  if (system && lead) {
    return (
      <>
        <SystemLink systemId={system.id}>{system.name}</SystemLink>
        {lead.separator}
        <PlaceLink id={id}>{lead.rest}</PlaceLink>
      </>
    );
  }
  return (
    <>
      <PlaceLink id={id}>{name}</PlaceLink>
      {system && !name.includes(system.name) && (
        <>
          {' · '}
          <SystemLink systemId={system.id}>{system.name}</SystemLink>
        </>
      )}
    </>
  );
}

function PlaceBlock({ label, from, to }: { label: string; from: PlaceEnd; to: PlaceEnd | null }) {
  const { t } = useTranslation();
  return (
    <div className="col-span-full">
      <Eyebrow>{label}</Eyebrow>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span>
          <PlaceName {...from} />
        </span>
        {to && (
          <>
            <span aria-label={t('contracts.detailRouteTo')} className="text-text-dim">
              →
            </span>
            <span>
              <PlaceName {...to} />
            </span>
          </>
        )}
      </p>
    </div>
  );
}
