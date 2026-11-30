import { DAY_MS, HOUR_MS } from '@/lib/age';
import { describe, expect, it } from 'vitest';
import type { OpenOrderRow } from '@/features/market/openOrdersModel';
import { chartFor } from '../charts/sizing';
import { ordersCharts } from './ordersCharts';
import { ordersListed, ordersTable } from './ordersModels';

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;
const NOW = Date.parse('2026-10-11T12:00:00Z');

function order(over: Partial<OpenOrderRow> & { orderId: number }): OpenOrderRow {
  return {
    characterId: 1,
    characterName: 'A',
    typeId: 34,
    typeName: 'Tritanium',
    isBuyOrder: false,
    price: 100,
    volumeRemain: 1_200,
    volumeTotal: 2_000,
    locationId: 60003760,
    regionId: 10000002,
    stationName: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant',
    issued: '2026-10-01T00:00:00Z',
    durationDays: 90,
    expiry: { expiresAt: NOW + 3 * DAY_MS, daysLeft: 3, expired: false },
    floor: null,
    costBasis: null,
    station: { bestPrice: 100, beatsMe: false, gapIsk: 0, gapPct: 0 },
    deepUndercut: null,
    worstScope: null,
    problem: 'healthy',
    problems: ['healthy'],
    iskTiedUp: 120_000,
    belowFloor: false,
    frequentlyUndercut: false,
    ...over,
  } as OpenOrderRow;
}

const healthy = order({ orderId: 1 });
const undercut = order({
  orderId: 2,
  typeName: 'Nocxium',
  price: 1_000,
  problem: 'undercutStation',
  problems: ['undercutStation'],
  station: { bestPrice: 950, beatsMe: true, gapIsk: 50, gapPct: 5 },
  iskTiedUp: 1_200_000,
});
const outbid = order({
  orderId: 3,
  typeName: 'Pyerite',
  isBuyOrder: true,
  price: 10,
  problem: 'outbid',
  problems: ['outbid'],
  station: { bestPrice: 11, beatsMe: true, gapIsk: 1, gapPct: 10 },
  iskTiedUp: 12_000,
});
const floor = order({ orderId: 4, typeName: 'Mexallon', problem: 'belowFloor', belowFloor: true });
const expiring = order({
  orderId: 5,
  typeName: 'Isogen',
  problem: 'expiringOrStale',
  expiry: { expiresAt: NOW + 5 * HOUR_MS, daysLeft: 0, expired: false },
  station: { bestPrice: null, beatsMe: false, gapIsk: 0, gapPct: 0 },
});

describe('ordersListed', () => {
  it('sums only the sell side: a buy order is ISK in escrow, not listed', () => {
    expect(ordersListed([healthy, undercut, outbid])).toBe(120_000 + 1_200_000);
  });
});

const chartsOf = (rows: OpenOrderRow[]) => ordersCharts(t, rows, ordersTable(t, rows, NOW, null));

describe('ordersTable', () => {
  const table = ordersTable(t, [healthy, expiring, outbid, undercut, floor], NOW, null);

  it('opens each order on the Market orders page, with its modal', () => {
    expect(table.rows.map((r) => [r.key, r.to])).toContainEqual(['2', '/market/orders?open=2']);
    expect(table.rows.every((r) => r.detail === undefined)).toBe(true);
  });

  it('is real columns, with the item first and the key figure kept longest', () => {
    expect(table.columns.map((c) => c.key)).toEqual([
      'item',
      'side',
      'price',
      'vsBest',
      'expires',
      'tiedUp',
      'station',
    ]);
    const byPriority = [...table.columns].sort((a, b) => a.priority! - b.priority!);
    expect(byPriority[0]!.key).toBe('item');
    expect(byPriority[1]!.key).toBe('vsBest');
  });

  it('drops the side and station on a narrow widget so the item name keeps its width', () => {
    expect(table.columns.filter((c) => c.hideNarrow).map((c) => c.key)).toEqual([
      'side',
      'tiedUp',
      'station',
    ]);
    expect(table.columns.filter((c) => c.nameFloor).map((c) => c.key)).toEqual(['item']);
  });

  it('sorts the worst problem first, then by ISK tied up', () => {
    expect(table.rows.map((r) => r.key)).toEqual(['4', '2', '5', '3', '1']);
  });

  it('puts the quantity after the item and tones each row by its problem', () => {
    const row = table.rows.find((r) => r.key === '2')!;
    expect(row.cells[0]).toBe('Nocxium ×1.2K');
    expect(row.tone).toBe('warning');
    expect(table.rows.find((r) => r.key === '4')!.tone).toBe('critical');
    expect(table.rows.find((r) => r.key === '5')!.tone).toBe('watch');
    expect(table.rows.find((r) => r.key === '1')!.tone).toBe('clear');
  });

  it('writes vs best from the row gap, signed by which side of the best price it sits, and a dash with no rival price', () => {
    const cell = (key: string) => table.rows.find((r) => r.key === key)!.cells[3];
    expect(cell('2')).toEqual({ text: '+5.0%', tone: 'bad' });
    expect(cell('3')).toEqual({ text: '−10.0%', tone: 'bad' });
    expect(cell('1')).toBe('0.0%');
    expect(cell('5')).toBe('—');
  });

  it('reddens vs best only when a rival beats the order, whichever way the sign points', () => {
    const ahead = order({
      orderId: 8,
      price: 100,
      station: { bestPrice: 95, beatsMe: false, gapIsk: 5, gapPct: 5 },
    });
    const cell = ordersTable(t, [ahead], NOW, null).rows[0]!.cells[3];
    expect(cell).toBe('+5.0%');
  });

  it('counts down to expiry and calls a lapsed order expired', () => {
    const lapsed = order({
      orderId: 6,
      expiry: { expiresAt: NOW - HOUR_MS, daysLeft: 0, expired: true },
    });
    const withLapsed = ordersTable(t, [expiring, healthy, lapsed], NOW, null);
    const expires = (key: string) => withLapsed.rows.find((r) => r.key === key)!.cells[4];
    expect(expires('5')).toBe('5h 0m');
    expect(expires('1')).toBe('3d 0h');
    expect(expires('6')).toBe('overview.widgets.orders.expired');
  });

  it('shows the station by its short name, the side as a word, and the price as an ISK cell', () => {
    const row = table.rows.find((r) => r.key === '3')!;
    expect(row.cells[1]).toBe('overview.widgets.orders.sideBuy');
    expect(row.cells[2]).toEqual({ text: '10', iskAmount: 10 });
    expect(row.cells[6]).toBe('Jita IV');
    const unnamed = ordersTable(t, [order({ orderId: 9, stationName: null })], NOW, null);
    expect(unnamed.rows[0]!.cells[6]).toBe('overview.widgets.orders.stationUnknown');
  });

  it('opts every column into sorting and sorts on the real value, not the compact text', () => {
    expect(table.columns.every((c) => c.sortable)).toBe(true);
    const sortOf = (key: string) => table.rows.find((r) => r.key === key)!.sort!;
    const [item, side, price, vsBest, expires, tiedUp, station] = sortOf('2');
    expect(item).toBe('Nocxium');
    expect(side).toBe('overview.widgets.orders.sideSell');
    expect(price).toBe(1_000);
    expect(vsBest).toBe(5);
    expect(expires).toBe(NOW + 3 * DAY_MS);
    expect(table.rows.find((r) => r.key === '2')!.cells[5]).toMatchObject({ iskAmount: tiedUp });
    expect(tiedUp).toBeGreaterThan(0);
    expect(station).toBe('Jita IV');
    expect(sortOf('3')[3]).toBe(-10);
  });

  it('leaves a sort key undefined where the cell has nothing to order by', () => {
    const noRival = order({
      orderId: 9,
      stationName: null,
      expiry: null,
      station: { bestPrice: null, beatsMe: false, gapIsk: 0, gapPct: 0 },
    });
    const sort = ordersTable(t, [noRival], NOW, null).rows[0]!.sort!;
    expect(sort[3]).toBeUndefined();
    expect(sort[4]).toBeUndefined();
    expect(sort[6]).toBeUndefined();
  });

  it('carries the slots used as the footer only when the cap is known', () => {
    expect(table.footer).toBeUndefined();
    const withSlots = ordersTable(t, [healthy], NOW, { used: 38, total: 49 });
    expect(withSlots.footer).toBe('overview.widgets.orders.slots{"used":38,"total":49}');
  });
});

describe('ordersCharts', () => {
  const pick = (charts: ReturnType<typeof ordersCharts>, size: 'S' | 'M' | 'L' | 'F') =>
    chartFor(charts, size, false);
  const amarr = (over: Partial<OpenOrderRow> & { orderId: number }) =>
    order({
      locationId: 60008494,
      stationName: 'Amarr VIII (Oris) - Emperor Family Academy',
      ...over,
    });

  it('draws nothing with no orders', () => {
    expect(ordersCharts(t, [], ordersTable(t, [], NOW, null))).toEqual({});
  });

  it('S is a donut of the open orders by worst Order Problem, the open count in the centre', () => {
    const unchecked = order({ orderId: 8, competitionUnchecked: true });
    const model = pick(chartsOf([healthy, undercut, outbid, floor, unchecked]), 'S');
    expect(model?.kind).toBe('donut');
    if (model?.kind !== 'donut') return;
    expect(model.centre).toBe('5');
    expect(model.parts.map((p) => [p.key, p.value])).toEqual([
      ['undercut', 1],
      ['outbid', 1],
      ['belowFloor', 1],
      ['notChecked', 1],
      ['healthy', 1],
    ]);
    expect(model.parts.reduce((sum, p) => sum + p.value, 0)).toBe(5);
    expect(model.parts.map((p) => p.color)).not.toContain('iskNeg');
  });

  it('M and L are one bullet per priced order, beaten first by the widest gap', () => {
    const deep = order({
      orderId: 6,
      typeName: 'Zydrine',
      price: 200,
      problem: 'undercutStation',
      station: { bestPrice: 180, beatsMe: true, gapIsk: 20, gapPct: 10 },
    });
    const charts = chartsOf([healthy, undercut, expiring, deep, outbid]);
    const model = pick(charts, 'M');
    expect(pick(charts, 'L')).toBe(model);
    expect(model?.kind).toBe('bullet');
    if (model?.kind !== 'bullet') return;
    expect(model.rows.map((r) => [r.key, r.text, r.color])).toEqual([
      ['6', '+10.0%', 'warning'],
      ['3', '−10.0%', 's1'],
      ['2', '+5.0%', 'warning'],
      ['1', 'overview.widgets.chart.orders.best', 'accent'],
    ]);
    const nocxium = model.rows[2]!;
    expect(nocxium.value).toBeCloseTo(0.95);
    expect(nocxium.target).toBe(1);
    expect(model.rows.every((r) => r.max === model.rows[0]!.max)).toBe(true);
    expect(model.rows[1]!.label).toContain('buyLabel');
    expect(model.note).toContain('moreInTable');
    expect(model.summary).toContain('Nocxium +5.0%');
  });

  it('F splits the orders of every Character by station, one share scale, at two or more', () => {
    const alt = order({ orderId: 11, characterId: 2, characterName: 'B' });
    const model = pick(
      chartsOf([healthy, undercut, alt, amarr({ orderId: 9 }), amarr({ orderId: 10 })]),
      'F'
    );
    expect(model?.kind).toBe('stackRows');
    if (model?.kind !== 'stackRows') return;
    expect(model.rows.map((r) => r.label)).toEqual(['Jita IV', 'Amarr VIII (Oris)']);
    expect(model.rows[0]!.parts.find((p) => p.key === 'undercut')!.value).toBe(1);
    expect(model.legend.map((p) => [p.key, p.text])).toEqual([
      ['undercut', '1'],
      ['healthy', '4'],
    ]);
    expect(model.summary).toContain('Jita IV: 3');
  });

  it('lists each order beside the station split, and only what the bullets do not draw beside them', () => {
    const alt = order({ orderId: 11, characterId: 2, characterName: 'B' });
    const split = chartsOf([healthy, undercut, alt, amarr({ orderId: 9 })]).besideTables;
    expect(split?.F?.columns.map((c) => c.key)).toContain('vsBest');
    expect(split?.L?.columns.map((c) => c.key)).not.toContain('vsBest');
    const one = chartsOf([healthy, undercut]).besideTables;
    expect(one?.F).toBe(one?.L);
  });

  it('one Character at one station: no per-Character grouping, Full keeps the bullets', () => {
    const charts = chartsOf([healthy, undercut]);
    expect(charts.charts?.F).toBeUndefined();
    expect(pick(charts, 'F')?.kind).toBe('bullet');
    expect(JSON.stringify(charts)).not.toContain('characterName');
  });

  it('falls back to the donut when no order has a station price', () => {
    const charts = chartsOf([expiring]);
    expect(pick(charts, 'M')?.kind).toBe('donut');
  });
});
