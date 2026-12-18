import { formatCount } from '@/lib/formatCount';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { MARKET_TABS } from '@/app/pageTabs';
import {
  Button,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  entityLinkClassName,
  Modal,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SplitButtonChevron,
  type DataTableColumn,
} from '@/components/ui';
import { useCharacterLacksEndpoints } from '@/app/useGrantedScopes';
import type { Appraisal } from '@/engine/market/appraisal';
import { subtractOwnedNeedFirst, type OwnedRow } from '@/engine/market/appraisalOwned';
import { multibuyText } from '@/engine/market/haulingPlan';
import { unpricedSellRows } from '@/features/fittings/fittingPrice';
import {
  ASSETS_ENDPOINTS,
  OWNED_EVERYWHERE,
  OWNED_MODES,
  ownedModeOf,
  useAppraisalOwnedPref,
  withOwnedMode,
  type OwnedMode,
} from '@/features/market/appraisalOwnedPref';
import { useHubFor } from '@/features/market/hub';
import { MarketItemLink } from '@/features/market/MarketItemLink';
import { writeToClipboard } from '@/lib/clipboard';
import { formatIsk } from '@/lib/isk';
import { tabPath } from '@/lib/pageTabs';
import type { MarketAppraiseState } from '@/lib/shortcuts';
import { TRADE_HUBS, getTradeHub } from '@/market/hubs';
import { useOwnedAtStation } from '@/features/market/useOwnedAtStation';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useTimedToast, NOTICE_MS } from '@/components/ui/useTimedToast';

interface Props {
  open: boolean;
  onClose: () => void;
  price: Appraisal;
}

export function FittingAppraisalModal({ open, onClose, price }: Props) {
  const { t } = useTranslation();
  const { hubId } = useHubFor('fittings');
  const hub = TRADE_HUBS.find((tradeHub) => tradeHub.id === hubId);
  const { hubId: appraisalHubId } = useHubFor('appraisal');
  const [notice, setNotice] = useState<string | null>(null);
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const navigate = useNavigate();
  const ownedPref = useAppraisalOwnedPref((state) => state.value);
  const setOwnedPref = useAppraisalOwnedPref((state) => state.setValue);
  const hydrated = useHydratedStore(useAppraisalOwnedPref);
  const lacksAssets = useCharacterLacksEndpoints(characterId, ASSETS_ENDPOINTS);
  const canShowOwned = characterId !== null && !lacksAssets;
  const mode = ownedModeOf(ownedPref);
  const counting = hydrated && canShowOwned && mode !== 'hide';
  const ownedStationId = ownedPref.stationId ?? getTradeHub(appraisalHubId)?.stationId ?? 0;
  const { owned, spare, placeNames, failed } = useOwnedAtStation(
    open && counting,
    ownedPref.everywhere ? OWNED_EVERYWHERE : ownedStationId,
    mode === 'ships'
  );
  const onShipsLine = (row: OwnedRow, className: string) =>
    (row.onShips ?? 0) > 0 && (
      <span className={className}>
        {t('fittings.appraisal.onShips', { qty: formatCount(row.onShips ?? 0) })}
      </span>
    );
  const scopeName = ownedPref.everywhere
    ? t('market.appraisal.minusOwnedEverywhere')
    : (TRADE_HUBS.find((tradeHub) => tradeHub.stationId === ownedStationId)?.systemName ??
      placeNames.get(ownedStationId) ??
      t('market.appraisal.minusOwnedUnknownStructure', { id: ownedStationId }));

  const rows: OwnedRow[] = useMemo(() => {
    if (!owned) return price.rows;
    return subtractOwnedNeedFirst(price.rows, owned, spare ?? owned);
  }, [price.rows, owned, spare]);
  const toBuy = owned
    ? rows.reduce((sum, row) => sum + (row.sellEach ?? 0) * (row.need ?? 0), 0)
    : null;

  useTimedToast(notice, () => setNotice(null), NOTICE_MS);

  const isk = (value: number | null) =>
    value === null ? '—' : t('fittings.stats.unit.isk', { value: formatIsk(value) });

  const columns: DataTableColumn<OwnedRow>[] = [
    {
      id: 'name',
      header: t('fittings.appraisal.item'),
      className: 'min-w-32 break-words',
      stickyStart: true,
      sortValue: (row) => row.name,
      render: (row) => (
        <MarketItemLink typeId={row.typeId} className={entityLinkClassName()}>
          {row.name}
        </MarketItemLink>
      ),
    },
    {
      id: 'quantity',
      header: t('fittings.appraisal.quantity'),
      align: 'right',
      className: 'tabular-nums',
      sortValue: (row) => row.quantity,
      render: (row) => (
        <>
          {formatCount(row.quantity)}
          {owned && (
            <span className="block text-[0.6875rem] text-text-dim sm:hidden">
              {t('market.appraisal.ownedBeneath', { qty: formatCount(row.owned ?? 0) })}
              {onShipsLine(row, 'block')}
            </span>
          )}
        </>
      ),
    },
    ...(owned
      ? [
          {
            id: 'owned',
            phoneHidden: true,
            header: t('fittings.appraisal.owned'),
            align: 'right' as const,
            className: 'tabular-nums',
            sortValue: (row: OwnedRow) => row.owned ?? 0,
            render: (row: OwnedRow) => (
              <>
                {formatCount(row.owned ?? 0)}
                {onShipsLine(row, 'block text-[0.6875rem] text-text-dim')}
              </>
            ),
          },
        ]
      : []),
    {
      id: 'unit',
      header: t('fittings.appraisal.unitPrice'),
      phoneHidden: true,
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      sortValue: (row) => row.sellEach ?? undefined,
      render: (row) => isk(row.sellEach),
    },
    {
      id: 'total',
      header: t('fittings.appraisal.lineTotal'),
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      sortValue: (row) => row.sellTotal ?? undefined,
      render: (row) => isk(row.sellTotal),
    },
  ];

  const unpriced = unpricedSellRows(price.rows).length;

  async function copyText(text: string, copied: string) {
    try {
      await writeToClipboard(text);
      setNotice(copied);
    } catch {
      setNotice(t('fittings.export.copyFailed'));
    }
  }

  function copyMissing() {
    const text = multibuyText(rows.map((row) => ({ name: row.name, quantity: row.need ?? 0 })));
    if (text === '') {
      setNotice(t('fittings.export.allOwned'));
      return;
    }
    void copyText(text, t('fittings.export.copied.multibuyMinusOwned', { station: scopeName }));
  }

  function openInAppraisal() {
    if (counting) void setOwnedPref(withOwnedMode(ownedPref, mode));
    navigate(tabPath(MARKET_TABS, 'appraisal'), {
      state: {
        appraiseText: multibuyText(price.rows),
        showOwnedControls: true,
      } satisfies MarketAppraiseState,
    });
  }

  const footer = (
    <div className="relative">
      <span role="status" className="mb-2 block text-right text-xs text-text-dim empty:absolute">
        {notice}
      </span>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Button onClick={openInAppraisal}>{t('fittings.appraisal.openInAppraisal')}</Button>
        <div className="flex">
          <Button
            variant="primary"
            className={owned ? 'grow rounded-r-none' : 'grow'}
            onClick={() =>
              void copyText(multibuyText(price.rows), t('fittings.export.copied.multibuy'))
            }
          >
            {t('fittings.appraisal.copyMultibuy')}
          </Button>
          {owned && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SplitButtonChevron label={t('fittings.appraisal.copyMore')} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={copyMissing}>
                  {t('fittings.appraisal.copyMissing')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('fittings.appraisal.title')}
      placement="detail"
      footer={footer}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-text-dim">
            {hub && t('fittings.appraisal.basis', { hub: hub.systemName })}
          </p>
          {hydrated && canShowOwned && (
            <Select
              value={mode}
              onValueChange={(next) =>
                void setOwnedPref(withOwnedMode(ownedPref, next as OwnedMode))
              }
            >
              <SelectTrigger
                size="sm"
                className="w-auto"
                aria-label={t('fittings.appraisal.ownedLabel')}
              >
                <span className="text-text-dim">{t('fittings.appraisal.ownedLabel')}:</span>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OWNED_MODES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`fittings.appraisal.ownedOption.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(row) => row.typeId}
          label={t('fittings.appraisal.tableLabel')}
          density="compact"
          responsive="table"
        />
        <div className="flex justify-between gap-2 border-t border-line pt-2 text-sm font-semibold">
          <span>{t('fittings.appraisal.total')}</span>
          <span className="tabular-nums">{isk(price.totals.sell)}</span>
        </div>
        {toBuy !== null && (
          <div className="flex justify-between gap-2 text-sm font-semibold">
            <span>
              {t(
                rows.some((row) => row.sellEach === null && (row.need ?? 0) > 0)
                  ? 'fittings.appraisal.toBuyPartial'
                  : 'fittings.appraisal.toBuy'
              )}
            </span>
            <span className="tabular-nums">{isk(toBuy)}</span>
          </div>
        )}
        {(!canShowOwned || counting) && (
          <p className="text-xs text-text-dim">
            {owned
              ? t('fittings.appraisal.ownedScope', { scope: scopeName })
              : t(
                  !canShowOwned
                    ? 'fittings.appraisal.ownedUnavailable'
                    : failed
                      ? 'fittings.appraisal.ownedFailed'
                      : 'fittings.appraisal.ownedLoading'
                )}
          </p>
        )}
        {unpriced > 0 && (
          <p className="text-xs text-warning">
            {t('fittings.stats.priceUnpriced', { count: unpriced })}
          </p>
        )}
      </div>
    </Modal>
  );
}
