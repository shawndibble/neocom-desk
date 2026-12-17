import { formatCount } from '@/lib/formatCount';
import { useIsPhone } from '@/lib/useIsPhone';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { IskAmount, type DataTableColumn } from '@/components/ui';
import { COL_ISK } from '@/components/ui/dataTableWidths';
import { iskPerConcordLp, type ConcordRate } from '@/engine/loyalty/concordExchange';
import {
  LOYALTY_STORE_OFFERS_COLUMN_IDS,
  type LoyaltyStoreOffersColumnId,
} from '@/features/loyalty/loyaltyStoreColumns';
import type { LpBasis } from '@/features/loyalty/lpBasis';
import { LoyaltyOfferCost, LoyaltyOfferItemCell, PhoneUnit } from '@/features/loyalty/OfferDetail';
import {
  formatIskPerLp,
  costSortValue,
  formatSellsPerDay,
  isLowVolume,
  missingCount,
  stillNeeded,
  iskPerLpTone,
} from '@/features/loyalty/offerRowDisplay';
import type { LoyaltyOfferRow } from '@/features/loyalty/offerRows';

export const CURRENCY_COLUMN_ID = 'perCurrency';

export function useLoyaltyOfferColumns({
  lpBasis,
  concord,
  concordPending,
  isColumnVisible,
  playerLp = null,
  sortColumnId,
  currencyStore = false,
  lpOffers = true,
}: {
  lpBasis: LpBasis;
  concord: ConcordRate | null;
  concordPending: boolean;
  isColumnVisible: (id: LoyaltyStoreOffersColumnId) => boolean;
  playerLp?: number | null;
  sortColumnId?: string;
  currencyStore?: boolean;
  lpOffers?: boolean;
}) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const shownIskPerLp = useCallback(
    (row: LoyaltyOfferRow): number | null =>
      lpBasis === 'concord'
        ? concord
          ? iskPerConcordLp(row.profit.iskPerLp, concord.rate)
          : null
        : row.profit.iskPerLp,
    [lpBasis, concord]
  );
  const cornerId: LoyaltyStoreOffersColumnId =
    LOYALTY_STORE_OFFERS_COLUMN_IDS.find((id) => id === sortColumnId && isColumnVisible(id)) ??
    'iskPerLp';
  const optionalColumns = useMemo<
    Record<LoyaltyStoreOffersColumnId, DataTableColumn<LoyaltyOfferRow>>
  >(
    () => ({
      sellsPerDay: {
        id: 'sellsPerDay',
        header: t('loyaltyStore.colSellsPerDay'),
        align: 'right',
        width: '12ch',
        headerClassName: 'whitespace-nowrap',
        stackAffix: { after: t('loyaltyStore.perDayAffix') },
        cardCorner: cornerId === 'sellsPerDay',
        sortValue: (row) => row.sellsPerDay ?? undefined,
        cellClassName: (row) =>
          `tabular-nums${isPhone && cornerId !== 'sellsPerDay' && isLowVolume(row) ? ' text-warning!' : ''}`,
        render: (row) => {
          if (row.sellsPerDay === null) return '—';
          if (row.sellsPerDay === 0) return t('loyaltyStore.sellsNone');
          return (
            <>
              {isPhone && cornerId !== 'sellsPerDay' && isLowVolume(row) && (
                <span className="sr-only">{t('loyaltyStore.lowVolumeTag')}: </span>
              )}
              {formatSellsPerDay(row.sellsPerDay)}
              {cornerId === 'sellsPerDay' && <PhoneUnit>{t('loyaltyStore.perDayAffix')}</PhoneUnit>}
            </>
          );
        },
      },
      profit: {
        id: 'profit',
        header: t('loyaltyStore.colProfit'),
        align: 'right',
        width: COL_ISK,
        stackAffix: { after: t('loyaltyStore.profitAffix') },
        sortValue: (row) => row.profit.profit ?? undefined,
        cellClassName: (row) => iskPerLpTone(row.profit.profit),
        cardCorner: cornerId === 'profit',
        render: (row) =>
          row.profit.profit === null ? (
            '—'
          ) : (
            <>
              <IskAmount value={row.profit.profit} decimals={0} />
              {cornerId === 'profit' && (
                <PhoneUnit>{t('loyaltyStore.profitAffix').trim()}</PhoneUnit>
              )}
            </>
          ),
      },
      stillNeeded: {
        id: 'stillNeeded',
        header: t('loyaltyStore.colStillNeeded'),
        width: '18ch',
        sortValue: (row) => missingCount(row, playerLp),
        cellClassName: () => 'tabular-nums',
        render: (row) => stillNeeded(row, playerLp) ?? '—',
      },
      iskPerLp: {
        id: 'iskPerLp',
        header: t(
          lpBasis === 'concord' ? 'loyaltyStore.colIskPerConcordLp' : 'loyaltyStore.colIskPerLp'
        ),
        align: 'right',
        width: '14ch',
        headerClassName: 'whitespace-nowrap',
        stackAffix: { after: ` ${t('loyaltyStore.iskPerLpUnit')}` },
        cardCorner: cornerId === 'iskPerLp',
        sortValue: (row) => shownIskPerLp(row) ?? undefined,
        cellClassName: (row) => `font-semibold tabular-nums ${iskPerLpTone(shownIskPerLp(row))}`,
        render: (row) => {
          if (lpBasis === 'concord' && concordPending) return '—';
          if (lpBasis === 'concord' && !concord) {
            return (
              <>
                <span className="max-sm:hidden">{t('loyaltyStore.noConcordExchange')}</span>
                <span className="sm:hidden">—</span>
              </>
            );
          }
          const value = shownIskPerLp(row);
          if (value === null) return '—';
          return (
            <>
              {formatIskPerLp(value)}
              {cornerId === 'iskPerLp' && <PhoneUnit>{t('loyaltyStore.iskPerLpUnit')}</PhoneUnit>}
            </>
          );
        },
      },
    }),
    [t, lpBasis, concord, concordPending, shownIskPerLp, cornerId, isPhone, playerLp]
  );
  const phoneWarnsInSells = isPhone && isColumnVisible('sellsPerDay') && cornerId !== 'sellsPerDay';
  const itemColumn = useMemo<DataTableColumn<LoyaltyOfferRow>>(
    () => ({
      id: 'item',
      header: t('loyaltyStore.colItem'),
      primary: true,
      minWidth: '14rem',
      sortValue: (row) => row.itemName,
      render: (row) => (
        <LoyaltyOfferItemCell
          row={row}
          showCost={!isPhone && !currencyStore}
          lowVolumeTag={!phoneWarnsInSells}
        />
      ),
    }),
    [t, phoneWarnsInSells, isPhone, currencyStore]
  );
  const costColumn = useMemo<DataTableColumn<LoyaltyOfferRow>>(
    () => ({
      id: 'cost',
      header: t('loyaltyStore.colCost'),
      width: isPhone ? '14ch' : '10ch',
      align: isPhone ? undefined : 'right',
      sortValue: costSortValue,
      cellClassName: isPhone ? undefined : () => 'tabular-nums',
      headerTooltip: isPhone ? undefined : t('loyaltyStore.colCostHint'),
      render: (row) =>
        isPhone || !row.currency ? <LoyaltyOfferCost row={row} /> : formatCount(costSortValue(row)),
    }),
    [t, isPhone]
  );
  const currencyColumn = useMemo<DataTableColumn<LoyaltyOfferRow>>(
    () => ({
      id: CURRENCY_COLUMN_ID,
      header: t('loyaltyStore.colWorthPerItem'),
      headerTooltip: t('loyaltyStore.colWorthPerItemHint'),
      align: 'right',
      width: '15ch',
      cardCorner: !lpOffers,
      sortValue: (row) => row.currency?.worth ?? undefined,
      cellClassName: (row) =>
        `tabular-nums ${row.currency ? iskPerLpTone(row.currency.worth) : ''}`,
      render: (row) =>
        row.currency === null || row.currency.worth === null ? (
          '—'
        ) : (
          <span className="font-semibold">
            <IskAmount value={row.currency.worth} decimals={0} />
          </span>
        ),
    }),
    [t, lpOffers]
  );
  const columns = useMemo<DataTableColumn<LoyaltyOfferRow>[]>(
    () => [
      itemColumn,
      ...(isPhone || currencyStore ? [costColumn] : []),
      ...LOYALTY_STORE_OFFERS_COLUMN_IDS.filter(
        (id) => isColumnVisible(id) && (lpOffers || id !== 'iskPerLp')
      ).map((id) => optionalColumns[id]),
      ...(currencyStore ? [currencyColumn] : []),
    ],
    [
      itemColumn,
      costColumn,
      isPhone,
      optionalColumns,
      isColumnVisible,
      lpOffers,
      currencyStore,
      currencyColumn,
    ]
  );
  return { columns, optionalColumns };
}
