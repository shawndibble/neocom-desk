import { describe, expect, it } from 'vitest';
import type { MarketHistoryPoint } from '@/engine/market/priceHistory';
import { marketTrendCharts, trendText } from './marketTrendCharts';
import { marketTrend } from './marketTrendModel';
import type { MarketTrendFeed, MarketTrendSeries } from './marketTrendLoader';
import type { BuildContext, FeedState, TableCell } from './types';

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;
const ctx = (
  range: 7 | 30 | 90 | 365 = 30,
  picks: Pick<BuildContext, 'trendItems' | 'trendHubs'> = {}
): BuildContext => ({
  t,
  now: Date.parse('2026-10-24T12:00:00Z'),
  activeCharacterId: 91,
  scopeAll: false,
  notTrainingAlert: false,
  range,
  ...picks,
});
const ok = <T>(data: T): FeedState<T> => ({ data, error: false, loading: false });

const day = (n: number) => new Date(Date.UTC(2026, 9, n)).toISOString().slice(0, 10);
const pt = (date: string, average: number): MarketHistoryPoint => ({
  date,
  average,
  highest: average,
  lowest: average,
  volume: 1,
  orderCount: 1,
});
const line = (
  typeId: number,
  name: string,
  averages: number[],
  hubId: string | null = 'jita'
): MarketTrendSeries => ({
  key: `${typeId}@${hubId ?? 'global'}`,
  typeId,
  hubId,
  name,
  points: averages.map((a, i) => pt(day(24 - averages.length + 1 + i), a)),
  to: `/market/browser?type=${typeId}&hub=${hubId}`,
  fromCache: false,
  failed: false,
});
const data = (
  lines: MarketTrendSeries[],
  patch: Partial<MarketTrendFeed> = {},
  quickbar = lines.map(({ typeId, name }) => ({ typeId, name }))
) => ({
  marketTrend: ok<MarketTrendFeed>({
    quickbar,
    defaultHubId: 'jita',
    globalTypeIds: [44992],
    series: Object.fromEntries(lines.map((l) => [l.key, l])),
    fetchedAt: new Date('2026-10-24T11:00:00Z'),
    ...patch,
  }),
});

describe('trendText', () => {
  it('signs a change with a real minus and keeps unknown as a dash', () => {
    expect(trendText(0.1234)).toBe('+12.3%');
    expect(trendText(-0.03)).toBe('−3.0%');
    expect(trendText(0)).toBe('0.0%');
    expect(trendText(null)).toBe('—');
  });
});

describe('marketTrend builder', () => {
  const rising = line(
    34,
    'Tritanium',
    Array.from({ length: 31 }, (_, i) => 100 + i)
  );
  const short = line(44992, 'PLEX', [5_000_000, 5_100_000], null);

  it('is blank until the feed lands, and empty for an empty Quickbar', () => {
    expect(marketTrend({}, ctx()).status.hasData).toBe(false);
    const view = marketTrend(data([]), ctx());
    expect(view.status.isEmpty).toBe(true);
  });

  it('tabulates latest price with 7d and 30d change, unknown where history is short', () => {
    const view = marketTrend(data([rising, short]), ctx());
    const [tri, plex] = view.table!.rows;
    expect(tri!.to).toBe('/market/browser?type=34&hub=jita');
    expect(tri!.cells[2]).toEqual({ text: '+5.7%', tone: 'good' });
    expect(tri!.cells[3]).toEqual({ text: '+30.0%', tone: 'good' });
    expect(plex!.cells[2]).toBe('—');
    expect(plex!.cells[3]).toBe('—');
  });

  it('keeps the hub names for a mix of global and hub lines', () => {
    const view = marketTrend(data([rising, short]), ctx());
    expect(view.summary).toContain('whereHub');
  });

  it('puts the biggest 7 day mover in the Number view and flags the age-out', () => {
    const many = Array.from({ length: 8 }, (_, i) => line(100 + i, `Item ${i}`, [1, 2]));
    const view = marketTrend(data([rising, ...many]), ctx());
    expect(view.number.value).toBe('+5.7%');
    expect(view.number.notes).toEqual(['overview.widgets.data.marketTrend.omitted{"count":3}']);
  });

  describe('per-size charts', () => {
    const items = Array.from({ length: 6 }, (_, i) =>
      line(
        200 + i,
        `Item ${i}`,
        Array.from({ length: 10 }, (_, d) => 100 + d * (i + 1))
      )
    );
    const picks = { trendItems: items.map((i) => i.typeId) };
    const view = marketTrend(data(items), ctx(7, picks));

    it('replaces the one many-line chart with a chart per size', () => {
      expect(view.chart).toBeUndefined();
      expect(Object.keys(view.charts!)).toEqual(['S', 'M', 'L', 'F']);
    });

    it('S is the headline mover alone, its own low and high under it', () => {
      const s = view.charts!.S!;
      if (s.kind !== 'area') throw new Error('expected an area chart');
      expect(s.rangeLabel).toContain('"days":7');
      expect(s.rangeLabel).toContain(view.number.value);
      expect(view.number.unit).toContain('Item 5');
      expect(s.low).toContain('"value":"118"');
      expect(s.values).toHaveLength(7);
      expect(s.tips).toHaveLength(7);
    });

    it('M is four small multiples, biggest movers first; L and Full draw every line', () => {
      const rowsOf = (size: 'M' | 'L' | 'F') => {
        const chart = view.charts![size]!;
        if (chart.kind !== 'spark') throw new Error('expected sparklines');
        return chart.rows;
      };
      expect(rowsOf('M').map((r) => r.label)).toEqual(['Item 5', 'Item 4', 'Item 3', 'Item 2']);
      expect(rowsOf('L')).toHaveLength(6);
      expect(rowsOf('F')).toHaveLength(6);
    });

    it('stops at the six lines the feed reads on L and Full when more are drawn', () => {
      const dates = ['2026-10-01', '2026-10-02'];
      const tiles = Array.from({ length: 14 }, (_, i) => ({
        key: String(i),
        label: `Tile ${i}`,
        prices: [1, 2],
        change: 1,
        volumes: new Map<string, number>(),
      }));
      const charts = marketTrendCharts(t, { tiles, lead: undefined, dates, days: 7, notes: [] });
      const count = (size: 'M' | 'L' | 'F') => {
        const chart = charts[size]!;
        return chart.kind === 'spark' ? chart.rows.length : 0;
      };
      expect([count('M'), count('L'), count('F')]).toEqual([4, 6, 6]);
    });

    it('orders the tiles by the change they print, and S keeps the headline mover', () => {
      const jumpedLately = line(301, 'Jumped lately', [
        ...Array.from({ length: 24 }, () => 100),
        ...Array.from({ length: 7 }, (_, d) => 100 + (d + 1) * 5),
      ]);
      const fellEarly = line(302, 'Fell early', [
        ...Array.from({ length: 24 }, (_, d) => 300 - d * 8),
        ...Array.from({ length: 7 }, () => 108),
      ]);
      const both = marketTrend(
        data([jumpedLately, fellEarly]),
        ctx(30, { trendItems: [301, 302] })
      );
      expect(both.number.unit).toContain('Jumped lately');
      const tiles = both.charts!.M!;
      if (tiles.kind !== 'spark') throw new Error('expected sparklines');
      expect(tiles.rows.map((r) => r.label)).toEqual(['Fell early', 'Jumped lately']);
      const s = both.charts!.S!;
      if (s.kind !== 'area') throw new Error('expected an area chart');
      expect(s.summary).toContain('Jumped lately');
    });

    it('labels each tile with its own range and says the tiles do not share a scale', () => {
      const chart = view.charts!.M!;
      if (chart.kind !== 'spark') throw new Error('expected sparklines');
      expect(chart.rows[0]!.text).toMatch(/^\+/);
      expect(chart.rows[0]!.cells?.[1]).toContain('"low":"118","high":"154"');
      expect(chart.rows[0]!.color).toBe('iskPos');
      expect(chart.note).toContain('tilesNote');
      expect(chart.summary).toContain('Item 5');
    });

    it('prints Now and the range on each L tile and keeps no table beside it', () => {
      const chart = view.charts!.L!;
      if (chart.kind !== 'spark') throw new Error('expected sparklines');
      const [first] = chart.rows;
      expect(first!.cells).toHaveLength(2);
      const row = view.table!.rows.find((r) => r.key === first!.key)!;
      const now = row.cells[1] as TableCell;
      expect(first!.cells![0]).toBe(typeof now === 'string' ? now : now.text);
      expect(first!.to).toBe(row.to);
      expect(view.chartTables).toEqual({ L: null, F: null });
    });
  });

  it('keeps an item with no history in the table, off the chart, and says so on both', () => {
    const none = line(9, 'Nothing', []);
    const failed = { ...line(8, 'Broken', []), failed: true };
    const view = marketTrend(data([rising, none, failed]), ctx());
    expect(view.table!.rows[1]!.cells[1]).toBe('—');
    expect(view.table!.rows[2]!.cells[1]).toBe('overview.widgets.data.marketTrend.failedCell');
    const m = view.charts!.M!;
    if (m.kind !== 'spark') throw new Error('expected sparklines');
    expect(m.rows.map((r) => r.label)).toEqual(['Tritanium']);
    expect(m.note).toMatch(/noteNoHistory[^}]*Nothing/);
    expect(m.note).toMatch(/noteFailed[^}]*Broken/);
    expect(view.charts!.S!.note).toContain('Nothing');
  });

  it('never draws a zero-average day as a crash, nor an all-zero item at all', () => {
    const crashed = line(35, 'Pyroxeres', [10, 10, 10, 10, 10, 10, 10, 10, 0]);
    const dead = line(9, 'Dead', [0, 0, 0]);
    const view = marketTrend(data([crashed, rising, dead]), ctx(7));
    expect(view.number.value).toBe('+5.7%');
    const m = view.charts!.M!;
    if (m.kind !== 'spark') throw new Error('expected sparklines');
    expect(m.rows.map((r) => r.label)).toEqual(['Tritanium', 'Pyroxeres']);
    expect(m.rows[1]!.values.every((v) => v === 10)).toBe(true);
  });

  it('surfaces lines dropped by the cap on the chart too', () => {
    const many = Array.from({ length: 8 }, (_, i) => line(100 + i, `Item ${i}`, [1, 2]));
    const view = marketTrend(data([rising, ...many]), ctx());
    expect(view.charts!.L!.note).toContain('omitted{"count":3}');
  });

  it('draws no chart while no item has two priced days', () => {
    const view = marketTrend(data([line(9, 'Lone', [5])]), ctx(7));
    expect(view.charts ?? {}).toEqual({});
  });

  describe('a widget with its own picks', () => {
    const jitaTri = rising;
    const amarrTri = line(
      34,
      'Tritanium',
      Array.from({ length: 31 }, (_, i) => 90 + i * 2),
      'amarr'
    );
    const injector = line(40520, 'Large Skill Injector', [8e8, 9e8]);
    const all = data([jitaTri, amarrTri, injector, short], {}, [{ typeId: 34, name: 'Tritanium' }]);

    it('draws only the items it names, whatever the Quickbar holds', () => {
      const view = marketTrend(all, ctx(30, { trendItems: [40520] }));
      expect(view.table!.rows.map((r) => r.key)).toEqual(['40520@jita']);
    });

    it('draws one line per hub for an item, labelled by hub', () => {
      const view = marketTrend(all, ctx(30, { trendItems: [34], trendHubs: ['jita', 'amarr'] }));
      expect(view.table!.rows.map((r) => r.cells[0])).toEqual([
        'Tritanium · Jita',
        'Tritanium · Amarr',
      ]);
      expect(view.summary).toContain('Jita, Amarr');
      expect(view.table!.footer).toBeUndefined();
    });

    it('draws a global-market item once however many hubs', () => {
      const view = marketTrend(all, ctx(30, { trendItems: [44992], trendHubs: ['jita', 'amarr'] }));
      expect(view.table!.rows).toHaveLength(1);
      expect(view.table!.rows[0]!.cells[0]).toBe('PLEX');
    });

    it('spans a year', () => {
      const view = marketTrend(all, ctx(365, { trendItems: [34] }));
      const s = view.charts!.S!;
      if (s.kind !== 'area') throw new Error('expected an area chart');
      expect(s.values).toHaveLength(31);
    });

    it('waits, rather than draw part of the lines, for a pick the feed has not read', () => {
      const view = marketTrend(all, ctx(30, { trendItems: [34, 99] }));
      expect(view.status.loading).toBe(true);
      expect(view.table).toBeUndefined();
    });

    it('shows an error, not a spinner, when a reload failed before the new picks arrived', () => {
      const failed = { marketTrend: { ...all.marketTrend, error: true } };
      const view = marketTrend(failed, ctx(30, { trendItems: [34, 99] }));
      expect(view.status.error).toBe(true);
      expect(view.status.loading).toBe(false);
    });
  });
});
