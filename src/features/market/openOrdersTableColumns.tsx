import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { IskAmount, TypeIcon, type DataTableColumn } from '@/components/ui';
import { COL_ISK } from '@/components/ui/dataTableWidths';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { DEFAULT_PROBLEM_THRESHOLDS } from '@/engine/market/orderProblems';
import { formatMarketIsk } from '@/lib/isk';
import { CharacterBadge } from '@/features/assets/assetBrowserRows';
import { TurnInGlyph } from '@/features/campaigns/TurnInDetail';
import { type OpenOrderRow } from './openOrdersModel';
import { OPEN_ORDER_COLUMN_IDS, type OpenOrderColumnId } from './openOrdersColumns';
import { OrderProblemBadge } from './OrderProblemBadge';
import { badgeSortValue } from './orderBadgeKind';
import { rowFixCall } from './orderDoThis';
import { OrderDoThisText } from './OrderDoThisText';
import { orderTurnInGlyph } from './orderTurnIn';
import { formatOrderFloorPrice, formatOrderRemaining } from './orderRowFormat';
import { WorkThroughTableSlot } from './WorkThroughControls';

const EXPIRES_SOON_DAYS = DEFAULT_PROBLEM_THRESHOLDS.expiringWithinDays;

const dash = <span className="text-text-dim">—</span>;

const figure = {
  align: 'right',
  headerClassName: 'whitespace-nowrap',
  className: 'tabular-nums whitespace-nowrap',
} as const;

export interface OpenOrderTableColumns {
  columns: DataTableColumn<OpenOrderRow>[];
  optional: Record<OpenOrderColumnId, DataTableColumn<OpenOrderRow>>;
}

function turnInGlyph(row: OpenOrderRow, onOpenTurnIn?: (row: OpenOrderRow) => void) {
  return (
    orderTurnInGlyph(row) &&
    onOpenTurnIn && <TurnInGlyph name={row.typeName} onClick={() => onOpenTurnIn(row)} />
  );
}

export function useOpenOrderTableColumns({
  showCharacter,
  systemNames,
  visible,
  onOpenTurnIn,
}: {
  showCharacter: boolean;
  systemNames: ReadonlyMap<number, string>;
  visible: readonly OpenOrderColumnId[];
  onOpenTurnIn?: (row: OpenOrderRow) => void;
}): OpenOrderTableColumns {
  const { t } = useTranslation();
  const priceShown = visible.includes('price');
  const defs = useMemo(() => {
    const fixed: DataTableColumn<OpenOrderRow>[] = [
      {
        id: 'item',
        header: t('orders.item'),
        primary: true,
        sortValue: (row) => row.typeName,
        render: (row) => (
          <span className="flex min-w-0 items-center gap-2">
            <TypeIcon typeId={row.typeId} size={32} className="size-6 shrink-0" />
            <span className="block min-w-0">
              <span className={entityLinkClassName('font-medium')}>{row.typeName}</span>
              {(row.isBuyOrder || showCharacter) && (
                <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-text-dim max-sm:hidden">
                  {row.isBuyOrder && (
                    <span className="whitespace-nowrap">{t('market.orders.fixList.buyOrder')}</span>
                  )}
                  {showCharacter && (
                    <span className="-ml-1.5">
                      <CharacterBadge characterName={row.characterName} />
                    </span>
                  )}
                </span>
              )}
            </span>
          </span>
        ),
      },
      {
        id: 'location',
        header: t('market.orders.fixList.colLocation'),
        width: '16ch',
        className: 'truncate whitespace-nowrap',
        phoneHidden: true,
        sortValue: (row) => (row.systemId === null ? undefined : systemNames.get(row.systemId)),
        render: (row) => (row.systemId !== null && systemNames.get(row.systemId)) || dash,
      },
      {
        id: 'problem',
        header: t('market.orders.fixList.colProblem'),
        width: '18ch',
        className: 'whitespace-nowrap',
        sortValue: badgeSortValue,
        sortFirst: 'desc',
        render: (row) => {
          const { badge } = rowFixCall(row).advice;
          return (
            badge && (
              <OrderProblemBadge kind={badge.kind} detail={badge.detail} interactive={false} />
            )
          );
        },
      },
      {
        id: 'doThis',
        header: t('market.orders.fixList.colDoThis'),
        minWidth: '24ch',
        className: 'font-semibold',
        render: (row) => (
          <WorkThroughTableSlot
            row={row}
            fallback={
              <>
                <OrderDoThisText row={row} onOpenTurnIn={onOpenTurnIn} />
                {!priceShown && turnInGlyph(row, onOpenTurnIn)}
              </>
            }
          />
        ),
      },
    ];

    const optional: Record<OpenOrderColumnId, DataTableColumn<OpenOrderRow>> = {
      price: {
        id: 'price',
        header: t('market.orders.fixList.colPrice'),
        ...figure,
        width: COL_ISK,
        sortValue: (row) => row.price,
        render: (row) => (
          <>
            {formatMarketIsk(row.price)}
            {turnInGlyph(row, onOpenTurnIn)}
          </>
        ),
      },
      stationCheapest: {
        id: 'stationCheapest',
        header: t('market.orders.fixList.colStationCheapest'),
        ...figure,
        width: COL_ISK,
        sortValue: (row) =>
          row.station.beatsMe ? (row.station.bestPrice ?? undefined) : undefined,
        render: (row) =>
          row.station.beatsMe && row.station.bestPrice !== null ? (
            <span>
              {formatMarketIsk(row.station.bestPrice)}
              {row.isBuyOrder && (
                <span className="text-text-dim"> {t('market.orders.fixList.bid')}</span>
              )}
            </span>
          ) : (
            dash
          ),
      },
      floor: {
        id: 'floor',
        header: t('market.orders.floorLabel'),
        ...figure,
        width: COL_ISK,
        sortValue: (row) => row.floor?.relist,
        render: (row) =>
          row.floor ? (
            <span className={row.price < row.floor.relist ? 'text-isk-neg' : undefined}>
              {formatOrderFloorPrice(row.floor)}
            </span>
          ) : (
            dash
          ),
      },
      remaining: {
        id: 'remaining',
        header: t('orders.remaining'),
        ...figure,
        width: '18ch',
        sortValue: (row) => (row.volumeTotal > 0 ? row.volumeRemain / row.volumeTotal : 0),
        render: (row) => formatOrderRemaining(row.volumeRemain, row.volumeTotal),
      },
      expires: {
        id: 'expires',
        header: t('orders.expires'),
        ...figure,
        width: '14ch',
        sortValue: (row) => row.expiry?.expiresAt,
        render: (row) =>
          row.expiry ? (
            <span className={row.expiry.daysLeft <= EXPIRES_SOON_DAYS ? 'text-warning' : undefined}>
              {t('market.orders.fixList.daysLeft', { count: row.expiry.daysLeft })}
            </span>
          ) : (
            dash
          ),
      },
    };

    const tiedUp: DataTableColumn<OpenOrderRow> = {
      id: 'iskTiedUp',
      header: t('market.orders.fixList.colIskTiedUp'),
      ...figure,
      width: '14ch',
      sortValue: (row) => row.iskTiedUp,
      render: (row) => <IskAmount value={row.iskTiedUp} />,
    };

    return { fixed, optional, tiedUp };
  }, [t, showCharacter, systemNames, priceShown, onOpenTurnIn]);

  return useMemo(
    () => ({
      optional: defs.optional,
      columns: [
        ...defs.fixed,
        ...OPEN_ORDER_COLUMN_IDS.filter((id) => visible.includes(id)).map(
          (id) => defs.optional[id]
        ),
        defs.tiedUp,
      ],
    }),
    [defs, visible]
  );
}
