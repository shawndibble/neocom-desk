import { useTranslation } from 'react-i18next';
import { DataTableDenseCell, TypeIcon } from '@/components/ui';
import type { DataTableColumn, DataTableSort } from '@/components/ui/dataTableTypes';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { IskDelta } from '@/components/ui/IskDelta';
import type { CarryLine } from '@/engine/market/haulingCarry';
import { sellPriceFor } from '@/engine/market/haulingPlan';
import { createColumnVisibilitySetting, useColumnVisibility } from '@/lib/columnVisibility';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { DemandMark } from './DemandMark';
import { HaulingFlagWord } from './HaulingFlagWord';
import { formatSignedPct, formatTripM3 } from './format';
import { formatDaysToSell, type HaulingViewRow } from './haulingView';

const LOOP_COLUMN_IDS = [
  'units',
  'payAtMost',
  'boughtAt',
  'sellAt',
  'sellPrice',
  'days',
  'm3',
  'cost',
  'profit',
] as const;
type LoopColumnId = (typeof LOOP_COLUMN_IDS)[number];
type ColumnId = 'item' | LoopColumnId;

export type LoopSection = 'buy' | 'sell' | 'stays';

const HEADER_KEYS: Record<ColumnId, string> = {
  item: 'market.hauling.columns.item',
  units: 'market.hauling.loop.columns.units',
  payAtMost: 'market.hauling.itemDetail.payAtMost',
  boughtAt: 'market.hauling.loop.columns.boughtAt',
  sellAt: 'market.hauling.loop.columns.sellAt',
  sellPrice: 'market.hauling.loop.columns.sellPrice',
  days: 'market.hauling.columns.days',
  m3: 'market.hauling.columns.m3',
  cost: 'market.hauling.loop.columns.cost',
  profit: 'market.hauling.columns.profit',
};

const SECTIONS: Record<
  LoopSection,
  { columns: readonly ColumnId[]; corner: ColumnId; sort: DataTableSort }
> = {
  buy: {
    columns: ['item', 'units', 'payAtMost', 'sellAt', 'days', 'm3', 'cost', 'profit'],
    corner: 'profit',
    sort: { columnId: 'profit', direction: 'desc' },
  },
  sell: {
    columns: ['item', 'units', 'boughtAt', 'sellPrice', 'm3'],
    corner: 'sellPrice',
    sort: { columnId: 'sellPrice', direction: 'desc' },
  },
  stays: {
    columns: ['item', 'units', 'boughtAt', 'sellAt', 'm3'],
    corner: 'sellAt',
    sort: { columnId: 'sellAt', direction: 'asc' },
  },
};

export const loopDefaultSort = (section: LoopSection) => SECTIONS[section].sort;

const useLoopColumnStore = createColumnVisibilitySetting<LoopColumnId>({
  key: 'haulingLoopColumns',
  ids: LOOP_COLUMN_IDS,
});

export const lineSellPrice = (line: CarryLine) => sellPriceFor(line.candidate, line.quantity);

export function useLoopColumnPicker() {
  const { t } = useTranslation();
  const visibility = useColumnVisibility(useLoopColumnStore, LOOP_COLUMN_IDS);
  const columnsById = {} as Record<LoopColumnId, { header: string }>;
  for (const id of LOOP_COLUMN_IDS) columnsById[id] = { header: t(HEADER_KEYS[id]) };
  return { visibility, columnsById, available: LOOP_COLUMN_IDS };
}

export function useLoopLineColumns(
  legTo: string,
  nameOf: (id: string) => string,
  rowOf: (line: CarryLine) => HaulingViewRow | undefined,
  cards: boolean
): Record<LoopSection, DataTableColumn<CarryLine>[]> {
  const { t } = useTranslation();
  const { isVisible } = useColumnVisibility(useLoopColumnStore, LOOP_COLUMN_IDS);
  const hub = (id: string) => nameOf(id).toLowerCase();
  const all: Record<ColumnId, Omit<DataTableColumn<CarryLine>, 'id' | 'header'>> = {
    item: {
      primary: true,
      sortValue: (line) => line.name.toLowerCase(),
      render: (line) => {
        const flags = rowOf(line)?.flags ?? [];
        const name = (
          <span className="flex min-w-0 flex-col">
            <span className={entityLinkClassName('min-w-0 font-medium leading-snug break-words')}>
              {line.name}
            </span>
            {flags.length > 0 && (
              <span className="flex flex-wrap gap-x-2 leading-tight">
                {flags.map((flag) => (
                  <HaulingFlagWord key={flag} flag={flag} />
                ))}
              </span>
            )}
          </span>
        );
        if (cards) return name;
        return (
          <span className="flex min-w-0 items-center gap-2">
            <TypeIcon typeId={line.typeId} size={32} className="size-6 shrink-0" />
            {name}
          </span>
        );
      },
    },
    units: {
      align: 'right',
      sortValue: (line) => line.quantity,
      render: (line) => formatCount(line.quantity),
    },
    payAtMost: {
      align: 'right',
      sortValue: (line) => line.maxBuyPrice ?? -1,
      render: (line) => (line.maxBuyPrice === null ? '—' : formatIsk(line.maxBuyPrice)),
    },
    boughtAt: {
      sortValue: (line) => hub(line.buyAt),
      render: (line) => nameOf(line.buyAt),
    },
    sellAt: {
      sortValue: (line) => hub(line.sellAt),
      render: (line) => (
        <>
          {nameOf(line.sellAt)}
          {line.sellAt !== legTo && (
            <span className="text-text-dim"> {t('market.hauling.loop.carryOnTag')}</span>
          )}
        </>
      ),
    },
    sellPrice: {
      align: 'right',
      sortValue: lineSellPrice,
      render: (line) => formatIsk(lineSellPrice(line)),
    },
    days: {
      headerTooltip: t('market.hauling.columns.daysTip'),
      className: 'tabular-nums whitespace-nowrap',
      stackAffix: { after: t('market.hauling.daysShort') },
      sortValue: (line) => {
        const row = rowOf(line);
        return row?.mode === 'list' ? row.sale.daysToSell : undefined;
      },
      render: (line) => {
        const row = rowOf(line);
        return (
          row?.mode === 'list' && (
            <DataTableDenseCell>
              <DemandMark demand={row.demand.demand} daysWithTrades={row.demand.daysWithTrades} />
              {formatDaysToSell(row.sale.daysToSell)}
              <span className="sr-only">· {t(`market.hauling.demand.${row.demand.demand}`)}</span>
            </DataTableDenseCell>
          )
        );
      },
    },
    m3: {
      align: 'right',
      sortValue: (line) => line.volumeM3,
      render: (line) => formatTripM3(line.volumeM3),
    },
    cost: {
      align: 'right',
      sortValue: (line) => line.cost,
      render: (line) => formatIsk(line.cost, 0),
    },
    profit: {
      align: 'right',
      sortValue: (line) => line.profit,
      render: (line) => {
        const margin = rowOf(line)?.marginPct;
        if (cards || margin === undefined)
          return <IskDelta amount={line.profit} decimals={0} className="font-semibold" />;
        return (
          <span className="flex flex-col items-end leading-tight">
            <IskDelta amount={line.profit} decimals={0} className="font-semibold" />
            <span className="text-[0.6875rem] text-text-dim">
              {t('market.hauling.itemDetail.margin', { pct: formatSignedPct(margin, 1) })}
            </span>
          </span>
        );
      },
    },
  };
  const columnsOf = (section: LoopSection) =>
    SECTIONS[section].columns
      .filter((id) => id === 'item' || isVisible(id))
      .map((id) => ({
        ...all[id],
        id,
        ...(section === 'stays' && id === 'sellAt'
          ? { render: (line: CarryLine) => nameOf(line.sellAt) }
          : {}),
        header: t(HEADER_KEYS[id]),
        cardCorner: id === SECTIONS[section].corner,
      }));
  return { buy: columnsOf('buy'), sell: columnsOf('sell'), stays: columnsOf('stays') };
}
