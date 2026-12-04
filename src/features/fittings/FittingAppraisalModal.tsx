import { formatCount } from '@/lib/formatCount';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DataTable,
  entityLinkClassName,
  Modal,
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
  useAppraisalOwnedPref,
} from '@/features/market/appraisalOwnedPref';
import { useHubFor } from '@/features/market/hub';
import { MarketItemLink } from '@/features/market/MarketItemLink';
import { writeToClipboard } from '@/lib/clipboard';
import { formatIsk } from '@/lib/isk';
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
  const ownedPref = useAppraisalOwnedPref((state) => state.value);
  useHydratedStore(useAppraisalOwnedPref);
  const lacksAssets = useCharacterLacksEndpoints(characterId, ASSETS_ENDPOINTS);
  const canShowOwned = characterId !== null && !lacksAssets;
  const ownedStationId = ownedPref.stationId ?? getTradeHub(appraisalHubId)?.stationId ?? 0;
  const { owned, placeNames } = useOwnedAtStation(
    open && canShowOwned,
    ownedPref.everywhere ? OWNED_EVERYWHERE : ownedStationId
  );
  const scopeName = ownedPref.everywhere
    ? t('market.appraisal.minusOwnedEverywhere')
    : (TRADE_HUBS.find((tradeHub) => tradeHub.stationId === ownedStationId)?.systemName ??
      placeNames.get(ownedStationId) ??
      t('market.appraisal.minusOwnedUnknownStructure', { id: ownedStationId }));

  const rows: OwnedRow[] = useMemo(() => {
    if (!owned) return price.rows;
    return subtractOwnedNeedFirst(price.rows, owned);
  }, [price.rows, owned]);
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
      render: (row) => formatCount(row.quantity),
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
            render: (row: OwnedRow) => formatCount(row.owned ?? 0),
          },
          {
            id: 'need',
            header: t('fittings.appraisal.need'),
            align: 'right' as const,
            className: 'tabular-nums',
            sortValue: (row: OwnedRow) => row.need ?? 0,
            render: (row: OwnedRow) => (
              <>
                {formatCount(row.need ?? 0)}
                <span className="block text-[0.6875rem] text-text-dim sm:hidden">
                  {t('market.appraisal.ownedBeneath', { qty: formatCount(row.owned ?? 0) })}
                </span>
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

  async function copyMultibuy() {
    try {
      await writeToClipboard(multibuyText(price.rows));
      setNotice(t('fittings.export.copied.multibuy'));
    } catch {
      setNotice(t('fittings.export.copyFailed'));
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={t('fittings.appraisal.title')} placement="detail">
      <div className="space-y-3">
        {hub && (
          <p className="text-xs text-text-dim">
            {t('fittings.appraisal.basis', { hub: hub.systemName })}
          </p>
        )}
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
        <p className="text-xs text-text-dim">
          {owned
            ? t('fittings.appraisal.ownedScope', { scope: scopeName })
            : t(
                canShowOwned
                  ? 'fittings.appraisal.ownedLoading'
                  : 'fittings.appraisal.ownedUnavailable'
              )}
        </p>
        {unpriced > 0 && (
          <p className="text-xs text-warning">
            {t('fittings.stats.priceUnpriced', { count: unpriced })}
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          <span role="status" className="text-xs text-text-dim">
            {notice}
          </span>
          <Button variant="primary" onClick={() => void copyMultibuy()}>
            {t('fittings.appraisal.copyMultibuy')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
