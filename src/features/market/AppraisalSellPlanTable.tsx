import type { ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, GlyphMark, Tooltip, type DataTableColumn } from '@/components/ui';
import { focusRingClassName } from '@/components/ui/controlStyles';
import { GlyphSlash } from '@/components/ui/GlyphSlash';
import * as Icon from '@/components/ui/icons';
import type { IconProps } from '@/components/ui/icons';
import { Pill } from '@/components/ui/Pill';
import type { AppraisalItem } from '@/engine/market/appraisal';
import {
  daysToClear,
  type AppraisalSellGroups,
  type SellPlanReason,
  type SlowReason,
} from '@/engine/market/appraisalSellGroups';
import type { ItemSales } from '@/engine/market/haulingMarket';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { signedMarketIsk } from '@/lib/signedIsk';
import type { Translate } from '@/lib/translate';

type Sales = (typeId: number) => ItemSales | null;
type MarkedReason = Exclude<SellPlanReason, 'listed' | 'turnIn'>;

const REASON_MARK: Record<MarkedReason, { icon: ComponentType<IconProps>; off: boolean }> = {
  listLess: { icon: Icon.PaysLess, off: false },
  belowMin: { icon: Icon.Filter, off: false },
  noSlot: { icon: Icon.Orders, off: true },
  noSellOrders: { icon: Icon.Market, off: true },
  noRoomAboveBuy: { icon: Icon.Blocked, off: false },
};

const MARKED_ORDER = Object.keys(REASON_MARK) as MarkedReason[];

function isMarked(reason: SellPlanReason | undefined): reason is MarkedReason {
  return reason !== undefined && reason in REASON_MARK;
}

function slowHint(item: AppraisalItem, reason: SlowReason, sold: ItemSales | null, t: Translate) {
  if (sold === null || sold.daysWithTrades === 0) {
    return t('market.appraisal.sellPlan.slowHintNone');
  }
  if (reason === 'fewDays') {
    return t('market.appraisal.sellPlan.slowHintRarely', {
      count: sold.daysWithTrades,
      days: sold.days,
    });
  }
  return t('market.appraisal.sellPlan.slowHint', {
    perDay: formatCount(Math.round(sold.perDay)),
    quantity: formatCount(item.quantity),
    days: formatCount(daysToClear(item.quantity, sold.perDay) ?? 0),
  });
}

function SlowPill({
  item,
  reason,
  sales,
}: {
  item: AppraisalItem;
  reason: SlowReason;
  sales: Sales;
}) {
  const { t } = useTranslation();
  return (
    <Tooltip openOnTap content={slowHint(item, reason, sales(item.typeId), t)}>
      <span tabIndex={0} className={`inline-flex shrink-0 align-middle ${focusRingClassName}`}>
        <Pill outlined>{t('market.appraisal.sellPlan.slowPill')}</Pill>
      </span>
    </Tooltip>
  );
}

function ListingCell({ item, groups }: { item: AppraisalItem; groups: AppraisalSellGroups }) {
  const { t } = useTranslation();
  const figure = groups.figures.get(item);
  const gain = figure?.gain ?? null;
  const reason = figure?.reason;
  return (
    <span className="inline-flex items-center justify-end gap-1.5 tabular-nums">
      {isMarked(reason) && (
        <GlyphMark
          icon={REASON_MARK[reason].icon}
          off={REASON_MARK[reason].off}
          label={t(`market.appraisal.sellPlan.reason.${reason}`, {
            amount: gain === null ? null : formatIsk(Math.abs(gain)),
          })}
          className="text-text-dim"
        />
      )}
      {gain === null
        ? t('market.appraisal.sellPlan.noFigure')
        : t('market.appraisal.sellPlan.amount', { amount: signedMarketIsk(gain) })}
    </span>
  );
}

export function SellPlanLegend({
  items,
  groups,
}: {
  items: readonly AppraisalItem[];
  groups: AppraisalSellGroups;
}) {
  const { t } = useTranslation();
  const shown = new Set(items.map((item) => groups.figures.get(item)?.reason));
  const reasons = MARKED_ORDER.filter((reason) => shown.has(reason));
  if (reasons.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1">
      {reasons.map((reason) => {
        const { icon: Glyph, off } = REASON_MARK[reason];
        return (
          <li key={reason} className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="relative inline-flex">
              <Glyph size={Icon.ICON_SIZE.sm} />
              {off && <GlyphSlash />}
            </span>
            {t(`market.appraisal.sellPlan.legend.${reason}`)}
          </li>
        );
      })}
    </ul>
  );
}

export function SellPlanTable({
  items,
  groups,
  label,
  showListing,
  sales,
}: {
  items: readonly AppraisalItem[];
  groups: AppraisalSellGroups;
  label: string;
  showListing: boolean;
  sales: Sales;
}) {
  const { t } = useTranslation();
  const net = (item: AppraisalItem) => groups.figures.get(item)?.net ?? 0;
  const position = new Map(items.map((item, index) => [item, index]));
  const columns: DataTableColumn<AppraisalItem>[] = [
    {
      id: 'item',
      header: t('market.appraisal.sellPlan.columnItem'),
      primary: true,
      render: (item) => {
        const slow = groups.slow.get(item);
        return (
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>{item.name}</span>
            {slow && <SlowPill item={item} reason={slow} sales={sales} />}
          </span>
        );
      },
      sortValue: (item) => item.name,
    },
    {
      id: 'quantity',
      header: t('market.appraisal.sellPlan.columnQuantity'),
      align: 'right',
      width: '6rem',
      stackAffix: { before: t('market.appraisal.sellPlan.quantityAffix') },
      render: (item) => formatCount(item.quantity),
      sortValue: (item) => item.quantity,
    },
    ...(showListing
      ? [
          {
            id: 'listing',
            header: t('market.appraisal.sellPlan.columnListing'),
            headerTooltip: t('market.appraisal.sellPlan.columnListingHelp'),
            align: 'right' as const,
            width: '11rem',
            render: (item: AppraisalItem) => <ListingCell item={item} groups={groups} />,
            sortValue: (item: AppraisalItem) => groups.figures.get(item)?.gain ?? undefined,
            sortFirst: 'desc' as const,
          },
        ]
      : []),
    {
      id: 'value',
      header: t('market.appraisal.sellPlan.columnValue'),
      align: 'right',
      cardCorner: true,
      width: '10rem',
      render: (item) => t('market.appraisal.sellPlan.amount', { amount: formatIsk(net(item)) }),
      sortValue: net,
      sortFirst: 'desc',
    },
  ];
  return (
    <DataTable
      columns={columns}
      rows={items}
      rowKey={(item) => `${item.typeId}-${position.get(item)}`}
      label={label}
      defaultSort={{ columnId: 'item', direction: 'asc' }}
      density="compact"
      hugColumns
      stackLayout="dense"
      mobileSort={showListing}
      stickyHeader={false}
    />
  );
}
