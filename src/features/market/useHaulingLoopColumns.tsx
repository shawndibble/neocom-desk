import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui';
import { touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import type { DataTableColumn, DataTableSort } from '@/components/ui/dataTableTypes';
import { IskDelta } from '@/components/ui/IskDelta';
import type { CarryLine } from '@/engine/market/haulingCarry';
import { postsOrder, sellPriceFor, type TripOverride } from '@/engine/market/haulingPlan';
import { createColumnVisibilitySetting, useColumnVisibility } from '@/lib/columnVisibility';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { formatTripM3, formatVolume } from './format';
import { BringInput } from './HaulingFilterFields';
import { HaulingDaysCell, HaulingItemCell, ProfitWithMargin } from './HaulingCells';
import type { HaulingViewRow } from './haulingView';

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
type ColumnId = 'select' | 'item' | 'bring' | LoopColumnId;

export type LoopSection = 'buy' | 'sell' | 'stays';

const HEADER_KEYS: Record<Exclude<ColumnId, 'select'>, string> = {
  item: 'market.hauling.columns.item',
  bring: 'market.hauling.columns.bring',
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
    columns: ['select', 'item', 'payAtMost', 'sellAt', 'days', 'm3', 'cost', 'profit', 'bring'],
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
  key: 'haulingLoopTableColumns',
  ids: LOOP_COLUMN_IDS,
});

const ALWAYS_SHOWN: readonly ColumnId[] = ['select', 'item', 'bring'];
const hideable = (id: ColumnId): id is LoopColumnId => !ALWAYS_SHOWN.includes(id);

export type LineEdit = (lines: readonly CarryLine[], override: TripOverride | null) => void;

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
  cards: boolean,
  tagSellNow: boolean,
  onEdit: LineEdit
): Record<LoopSection, DataTableColumn<CarryLine>[]> {
  const { t } = useTranslation();
  const { isVisible } = useColumnVisibility(useLoopColumnStore, LOOP_COLUMN_IDS);
  const hub = (id: string) => nameOf(id).toLowerCase();
  const all: Record<ColumnId, Omit<DataTableColumn<CarryLine>, 'id' | 'header'>> = {
    select: {
      width: '6ch',
      stackEdge: 'start',
      render: (line) => (
        <label className={touchCheckboxLabelClassName}>
          <Checkbox
            aria-label={t('market.hauling.selectRow', { item: line.name })}
            checked={line.selected}
            onChange={(event) => onEdit([line], event.target.checked ? null : { selected: false })}
          />
        </label>
      ),
    },
    bring: {
      headerClassName: 'whitespace-nowrap',
      width: '13ch',
      align: 'right',
      className: 'whitespace-nowrap',
      stackEdge: 'end',
      render: (line) => (
        <BringInput
          card={cards}
          label={t('market.hauling.bringRow', { item: line.name })}
          value={line.selected ? formatVolume(line.quantity) : ''}
          onCommit={(quantity) =>
            onEdit([line], quantity === 0 ? { selected: false } : { quantity })
          }
        />
      ),
    },
    item: {
      primary: true,
      sortValue: (line) => line.name.toLowerCase(),
      render: (line) => (
        <HaulingItemCell
          typeId={line.typeId}
          name={line.name}
          flags={rowOf(line)?.flags ?? []}
          cards={cards}
          note={
            tagSellNow && !postsOrder(line.candidate) ? t('market.hauling.modes.instant') : null
          }
        />
      ),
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
      headerClassName: 'whitespace-nowrap',
      width: '8ch',
      className: 'tabular-nums whitespace-nowrap',
      stackAffix: { after: t('market.hauling.daysShort') },
      sortValue: (line) => {
        const row = rowOf(line);
        return row?.mode === 'list' ? row.sale.daysToSell : undefined;
      },
      render: (line) => {
        const row = rowOf(line);
        return row && <HaulingDaysCell row={row} demandShown={false} />;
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
        const profit = <IskDelta amount={line.profit} decimals={0} />;
        if (cards || line.cost <= 0) return <span className="font-semibold">{profit}</span>;
        return <ProfitWithMargin profit={profit} marginPct={(line.profit / line.cost) * 100} />;
      },
    },
  };
  const columnsOf = (section: LoopSection) =>
    SECTIONS[section].columns
      .filter((id) => !hideable(id) || isVisible(id))
      .map((id) => ({
        ...all[id],
        id,
        ...(section === 'stays' && id === 'sellAt'
          ? { render: (line: CarryLine) => nameOf(line.sellAt) }
          : {}),
        header: id === 'select' ? '' : t(HEADER_KEYS[id]),
        cardCorner: id === SECTIONS[section].corner,
      }));
  return { buy: columnsOf('buy'), sell: columnsOf('sell'), stays: columnsOf('stays') };
}
