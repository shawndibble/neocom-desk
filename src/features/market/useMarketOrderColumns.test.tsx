import { render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TFunction } from 'i18next';
import type { RegionOrder } from '@/esi/endpoints';
import { useMarketOrderColumns, type UseMarketOrderColumnsArgs } from './useMarketOrderColumns';
import { useVisibleMarketOrderColumns } from './marketOrderColumns';
import { DEFAULT_TIME_FORMAT, useTimeFormat } from '@/lib/timeFormat';
import { formatDateOnly } from '@/lib/timestamp';

import type { OrderFeeContext } from '@/engine/market/orderFees';

const CTX: OrderFeeContext = {
  accountingLevel: 5,
  brokerRelationsLevel: 5,
  standing: { factionStanding: 0, corpStanding: 0 },
};
const t = ((key: string) => key) as unknown as TFunction;

function columnArgs(
  hideLocation: boolean,
  myOrderIds: ReadonlySet<number> = new Set(),
  feeContext: OrderFeeContext | null = CTX,
  dropRepriced = false,
  cards = false
): UseMarketOrderColumnsArgs {
  return {
    t,
    npcStationMap: new Map(),
    solarSystemMap: new Map(),
    myOrderIds,
    jumpRangeFilter: {
      status: 'ready',
      allowed: null,
      jumps: null,
      jumpsStatus: 'no-origin',
    },
    baitReference: null,
    cards,
    locationSqueezed: false,
    hideLocation,
    feeContext,
    dropRepriced,
  };
}

function columnsFor(...args: Parameters<typeof columnArgs>) {
  return renderHook(() => useMarketOrderColumns(columnArgs(...args))).result.current;
}

describe('useMarketOrderColumns hideLocation', () => {
  it('keeps Location in both tables for a multi-station book', () => {
    const columns = columnsFor(false);
    expect(columns.baseColumns.map((c) => c.id)).toContain('location');
    expect(columns.buyColumns.map((c) => c.id)).toContain('location');
    expect(columns.orderColumnsById.price.cardCorner).toBe(true);
  });

  it('drops Location from both tables for a single-station book, price taking the card title', () => {
    const columns = columnsFor(true);
    expect(columns.baseColumns.map((c) => c.id)).not.toContain('location');
    expect(columns.buyColumns.map((c) => c.id)).not.toContain('location');
    expect(columns.baseColumns.map((c) => c.id)).toEqual(
      expect.arrayContaining(['price', 'quantity', 'expiry'])
    );
    expect(columns.orderColumnsById.price.cardCorner).toBe(true);
    expect(columns.orderColumnsById.quantity.primary).toBe(false);
  });

  it('titles a single-station card with the units where the station name would be, price kept in the corner', () => {
    const columns = columnsFor(true, new Set(), CTX, false, true);
    expect(columns.orderColumnsById.price.cardCorner).toBe(true);
    expect(columns.orderColumnsById.price.align).toBe('right');
    expect(columns.orderColumnsById.quantity.primary).toBe(true);
    const units = vi.fn((key: string) => key);
    const titled = renderHook(() =>
      useMarketOrderColumns({
        ...columnArgs(true, new Set(), CTX, false, true),
        t: units as unknown as TFunction,
      })
    ).result.current;
    titled.orderColumnsById.quantity.render({ volume_remain: 1_500 } as RegionOrder);
    expect(units).toHaveBeenCalledWith('market.sideSummary.units', {
      count: 1_500,
      formatted: '1,500',
    });
  });

  it('leaves the station name titling the card in a multi-station book', () => {
    const columns = columnsFor(false, new Set(), CTX, false, true);
    expect(columns.orderColumnsById.quantity.primary).toBe(false);
    expect(columns.orderColumnsById.location.primary).toBe(true);
  });

  it('never writes the rule into the stored column choice', () => {
    columnsFor(true);
    expect(useVisibleMarketOrderColumns.getState().value).toContain('location');
  });
});

describe('useMarketOrderColumns own-order mark', () => {
  const order = (id: number) =>
    ({ order_id: id, price: 5.5, is_buy_order: false, volume_remain: 1 }) as RegionOrder;

  it("shows a visible glyph in the price cell of the pilot's own order only", () => {
    const { orderColumnsById } = columnsFor(false, new Set([1]));
    render(<div>{orderColumnsById.price.render(order(1))}</div>);
    const mark = screen.getByRole('img', { name: 'market.myOrder' });
    expect(mark).not.toHaveClass('sr-only');
    expect(screen.getByText('5.50').parentElement).toContainElement(mark);
  });

  it("shows no glyph on another pilot's order", () => {
    const { orderColumnsById } = columnsFor(false, new Set([1]));
    render(<div>{orderColumnsById.price.render(order(2))}</div>);
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('useMarketOrderColumns fee columns', () => {
  it('leaves them unticked but in the row detail, for both tables', () => {
    const columns = columnsFor(false);
    expect(columns.baseColumns.map((c) => c.id)).not.toContain('fees');
    expect(columns.sellHiddenColumns).toEqual(expect.arrayContaining(['fees', 'finalPrice']));
    expect(columns.buyHiddenColumns).toEqual(expect.arrayContaining(['fees', 'finalPrice']));
  });

  it('keeps them out of the row detail while the Accounting level is unknown', () => {
    const columns = columnsFor(false, new Set(), null);
    expect(columns.sellHiddenColumns).not.toContain('fees');
    expect(columns.buyHiddenColumns).not.toContain('finalPrice');
  });

  it('prices a buy order net of sales tax and a sell order net of broker fee and tax', () => {
    const { orderColumnsById } = columnsFor(false);
    const base = { price: 1_000, volume_remain: 1 } as RegionOrder;
    const listed = orderColumnsById.finalPrice.sortValue?.({ ...base, is_buy_order: false });
    const net = orderColumnsById.finalPrice.sortValue?.({ ...base, is_buy_order: true });
    expect(net).toBeLessThan(1_000);
    expect(listed).toBeLessThan(net as number);
  });
});

describe('useMarketOrderColumns fee tooltips', () => {
  it('explains each table’s assumption on both fee headers once ticked', async () => {
    await useVisibleMarketOrderColumns.getState().setValue(['price', 'fees', 'finalPrice']);
    const columns = columnsFor(false);
    const tip = (table: typeof columns.baseColumns, id: string) =>
      table.find((c) => c.id === id)?.headerTooltip;
    expect(tip(columns.baseColumns, 'fees')).toBe('market.feesTooltip.sell');
    expect(tip(columns.baseColumns, 'finalPrice')).toBe('market.finalPriceTooltip.sell');
    expect(tip(columns.buyColumns, 'fees')).toBe('market.feesTooltip.buy');
    expect(tip(columns.buyColumns, 'finalPrice')).toBe('market.finalPriceTooltip.buy');
    await useVisibleMarketOrderColumns.getState().setValue([]);
  });
});

describe('useMarketOrderColumns expiry column', () => {
  const zone = process.env.TZ;
  afterEach(() => {
    process.env.TZ = zone;
    useTimeFormat.setState({ value: DEFAULT_TIME_FORMAT, hydrated: true });
  });

  it.each(['local', 'eve'] as const)('shows the %s day', (format) => {
    process.env.TZ = 'Pacific/Auckland';
    useTimeFormat.setState({ value: format, hydrated: true });
    const order = {
      order_id: 1,
      price: 1,
      is_buy_order: false,
      volume_remain: 1,
      duration: 90,
      issued: '2026-10-01T23:30:00Z',
    } as RegionOrder;
    const { orderColumnsById } = columnsFor(false);
    render(<div>{orderColumnsById.expiry.render(order)}</div>);
    const expires = new Date(Date.parse(order.issued) + 90 * 86_400_000);
    expect(
      screen.getByText(formatDateOnly(expires, format === 'eve' ? 'UTC' : undefined))
    ).toBeInTheDocument();
    expect(formatDateOnly(expires, 'UTC')).not.toBe(formatDateOnly(expires));
  });
});

describe('useMarketOrderColumns Re-priced column', () => {
  afterEach(async () => {
    await useVisibleMarketOrderColumns.getState().setValue([]);
  });

  it('never repeats the issued time in the row detail while it is off', () => {
    const columns = columnsFor(false);
    expect(columns.baseColumns.map((c) => c.id)).not.toContain('repriced');
    expect(columns.sellHiddenColumns).not.toContain('repriced');
    expect(columns.buyHiddenColumns).not.toContain('repriced');
  });

  it('shows on both tables once ticked, with the reset explained on its header', async () => {
    await useVisibleMarketOrderColumns.getState().setValue(['price', 'repriced']);
    const columns = columnsFor(false);
    for (const table of [columns.baseColumns, columns.buyColumns]) {
      expect(table.find((c) => c.id === 'repriced')?.headerTooltip).toBe('market.repricedTooltip');
    }
  });

  it('is dropped from the tables, not the picker, when the book is too narrow', async () => {
    await useVisibleMarketOrderColumns.getState().setValue(['price', 'repriced']);
    const columns = columnsFor(false, new Set(), CTX, true);
    expect(columns.baseColumns.map((c) => c.id)).not.toContain('repriced');
    expect(columns.buyColumns.map((c) => c.id)).not.toContain('repriced');
    expect(columns.visibleOrderColumns).toContain('repriced');
    expect(columns.sellHiddenColumns).not.toContain('repriced');
  });

  it('reads the time since the price was set and sorts newest first', () => {
    const { orderColumnsById } = columnsFor(false);
    const ago = (ms: number) =>
      ({ order_id: 1, issued: new Date(Date.now() - ms).toISOString() }) as RegionOrder;
    render(<div>{orderColumnsById.repriced.render(ago(3 * 3_600_000 + 60_000))}</div>);
    expect(screen.getByText('common.age.hours')).toBeInTheDocument();
    const fresh = orderColumnsById.repriced.sortValue?.(ago(60_000)) as number;
    const stale = orderColumnsById.repriced.sortValue?.(ago(86_400_000)) as number;
    expect(fresh).toBeLessThan(stale);
    expect(orderColumnsById.repriced.sortFirst).toBe('asc');
  });
});
