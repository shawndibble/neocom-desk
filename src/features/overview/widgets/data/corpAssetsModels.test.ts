import { describe, expect, it } from 'vitest';
import type { CorpAssetsFeed } from './corpFeeds';
import type { CorpAssetsSummary } from './corpAssetsSummary';
import type { CorpStockTargets } from '@/features/corp/stockTargets';
import { corpAssets } from './corpAssetsModels';
import type { BuildContext, FeedState, Feeds } from './types';

const t = (key: string, options?: Record<string, unknown>) =>
  options && Object.keys(options).length ? `${key}${JSON.stringify(options)}` : key;
const ctx = { t, now: 0, activeCharacterId: 1, range: 30 } as unknown as BuildContext;
const ok = <T>(data: T): FeedState<T> => ({ data, error: false, loading: false });

const summary = (over: Partial<CorpAssetsSummary> = {}): CorpAssetsSummary => ({
  assetSafety: { stacks: 0, value: 0 },
  impounded: { stacks: 0, value: 0 },
  deliveries: { stacks: 0 },
  totalStacks: 10,
  usableByType: new Map([[34, 100]]),
  ...over,
});

const feeds = (
  s: CorpAssetsSummary | null,
  targets: CorpStockTargets = {},
  over: Partial<CorpAssetsFeed> = {}
): Feeds => ({
  corpAssets: ok<CorpAssetsFeed>({
    readable: s !== null,
    needsReauth: false,
    fetchedAt: new Date(0),
    fromCache: false,
    corporationId: 98000001,
    summary: s,
    truncated: false,
    ...over,
  }),
  corpStockTargets: ok(targets),
});

describe('corpAssets', () => {
  it('is blank while loading, and unreadable keeps its own message and state', () => {
    expect(corpAssets({}, ctx).status.hasData).toBe(false);
    const view = corpAssets(feeds(null, {}, { needsReauth: true, corporationId: null }), ctx);
    expect(view.status.needsPermission).toBe(true);
    expect(view.emptyMessage).toBe('overview.board.corpUnreadable');
    expect(corpAssets(feeds(null), ctx).status.needsPermission).toBe(false);
  });

  it('shows only non-zero lines, with danger and warning tones and their links', () => {
    const view = corpAssets(
      feeds(
        summary({
          assetSafety: { stacks: 4, value: 2_000_000 },
          deliveries: { stacks: 2 },
        }),
        { '98000001': { '34': 500, '35': 1 } }
      ),
      ctx
    );
    expect(view.rows.map((r) => [r.key, r.tone, r.to])).toEqual([
      ['safety', 'critical', '/corp/assets/safety'],
      ['deliveries', 'warning', '/corp/assets/deliveries'],
      ['belowTarget', 'warning', '/corp/assets?below=1'],
    ]);
    expect(view.table?.rows.map((r) => r.key)).toEqual(['safety', 'deliveries', 'belowTarget']);
    expect(view.number.value).toBe('3');
    expect(view.number.tone).toBe('critical');
    expect(view.status.isEmpty).toBe(false);
  });

  it('counts below target from this corporation only', () => {
    const view = corpAssets(
      feeds(summary(), { '1': { '34': 999 }, '98000001': { '34': 100 } }),
      ctx
    );
    expect(view.rows).toEqual([]);
  });

  it('is an all-clear when everything is zero, distinct from a corp with nothing', () => {
    const clear = corpAssets(feeds(summary()), ctx);
    expect(clear.status.isEmpty).toBe(true);
    expect(clear.emptyMessage).toBe('overview.widgets.corpAssets.allClear');
    expect(clear.number).toMatchObject({ value: '0', tone: 'clear' });
    const nothing = corpAssets(feeds(summary({ totalStacks: 0, usableByType: new Map() })), ctx);
    expect(nothing.emptyMessage).toBe('overview.widgets.corpAssets.empty');
  });

  it('stays loading until the targets are hydrated, never claiming all-clear', () => {
    const f: Feeds = {
      ...feeds(summary()),
      corpStockTargets: { data: null, error: false, loading: true },
    };
    const view = corpAssets(f, ctx);
    expect(view.status.loading).toBe(true);
    expect(view.status.hasData).toBe(false);
    expect(view.emptyMessage).toBeUndefined();
    expect(corpAssets({ corpAssets: f.corpAssets }, ctx).status.loading).toBe(true);
  });

  it('omits a value it cannot price, and notes that a cut-short list may be incomplete', () => {
    const view = corpAssets(
      feeds(summary({ assetSafety: { stacks: 1, value: null } }), {}, { truncated: true }),
      ctx
    );
    expect(view.table?.rows[0]?.cells[2]).toBe('');
    expect(view.rows[0]?.detail).toBeUndefined();
    expect(view.number.secondary?.text).toBe('overview.widgets.corpAssets.truncated');
  });

  it('treats a zero value as unpriced rather than printing 0 ISK', () => {
    const view = corpAssets(feeds(summary({ impounded: { stacks: 1, value: 0 } })), ctx);
    expect(view.table?.rows[0]?.cells[2]).toBe('');
    expect(view.rows[0]?.detail).toBeUndefined();
  });

  it('summarises with plural-aware counts and no zero parts', () => {
    const view = corpAssets(feeds(summary({ assetSafety: { stacks: 1, value: 5 } })), ctx);
    expect(view.summary).toContain('corpAssets.safetyCount');
    expect(view.summary).not.toContain('impounded');
    expect(view.summary).not.toContain('belowTarget');
  });

  it('warns only when just deliveries or targets need attention', () => {
    const view = corpAssets(feeds(summary({ deliveries: { stacks: 1 } })), ctx);
    expect(view.number.tone).toBe('warning');
  });
});

describe('corpAssets per-size charts', () => {
  const JITA = 60003760;
  const places = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      id: JITA + i,
      kind: 'station' as const,
      value: (count - i) * 1000,
      name: `Station ${i + 1}`,
    }));

  it('draws the top three stations against the rest at S, bars at M, a treemap at L and Full', () => {
    const view = corpAssets(feeds(summary(), {}, { locations: places(9) }), ctx);
    const small = view.charts?.S;
    if (small?.kind !== 'stack') throw new Error('stack');
    expect(small.parts.map((p) => [p.label, p.text])).toEqual([
      ['Station 1', '20%'],
      ['Station 2', '18%'],
      ['Station 3', '16%'],
      ['overview.widgets.chart.places.rest{"count":6}', '47%'],
    ]);
    expect(small.note).toBe(
      'overview.widgets.chart.places.topShare{"place":"Station 1","share":20}'
    );
    const medium = view.charts?.M;
    if (medium?.kind !== 'hbars') throw new Error('hbars');
    expect(medium.rows).toHaveLength(6);
    expect(medium.note).toContain('overview.widgets.chart.moreInTable{"shown":6,"count":9}');
    const large = view.charts?.L;
    if (large?.kind !== 'treemap') throw new Error('treemap');
    expect(large.items).toHaveLength(8);
    expect(view.charts?.F).toBe(large);
    expect(view.besideTables).toEqual({ L: view.table, F: view.table });
    expect(view.table?.columns.map((c) => c.key)).toEqual(['line', 'count', 'value']);
  });

  it('names a station it could not name by its id and folds space into one entry', () => {
    const view = corpAssets(
      feeds(
        summary(),
        {},
        {
          locations: [
            { id: JITA, kind: 'station', value: 600, name: null },
            { id: 30000142, kind: 'space', value: 300, name: null },
            { id: 0, kind: 'other', value: 100, name: null },
          ],
        }
      ),
      ctx
    );
    const large = view.charts?.L;
    if (large?.kind !== 'treemap') throw new Error('treemap');
    expect(large.items.map((tile) => tile.label)).toEqual([
      `assets.stationLabel{"id":${JITA}}`,
      'overview.widgets.chart.places.elsewhere',
    ]);
  });

  it('draws no chart when no asset was priced or located', () => {
    expect(corpAssets(feeds(summary(), {}, { locations: [] }), ctx).charts).toBeUndefined();
    expect(corpAssets(feeds(summary()), ctx).charts).toBeUndefined();
  });

  it('names the one place as text instead of a one-part chart at every size', () => {
    const view = corpAssets(feeds(summary(), {}, { locations: places(1) }), ctx);
    expect(view.charts).toBeUndefined();
    expect(view.chart).toBeUndefined();
    expect(view.number.notes).toEqual([
      'overview.widgets.chart.places.onePlace{"place":"Station 1","value":"1K"}',
    ]);
  });

  it('says the split covers only the assets read when the read was cut short', () => {
    const view = corpAssets(feeds(summary(), {}, { locations: places(4), truncated: true }), ctx);
    const partial = 'overview.widgets.chart.places.partial';
    expect(view.charts?.S?.note).toContain(partial);
    expect(view.charts?.M?.note).toContain(partial);
    expect(view.charts?.L?.note).toContain(partial);
    const whole = corpAssets(feeds(summary(), {}, { locations: places(4) }), ctx);
    expect(whole.charts?.L?.note).not.toContain(partial);
  });

  it('keeps the Number on the lines to look at', () => {
    const view = corpAssets(
      feeds(summary({ impounded: { stacks: 1, value: 5 } }), {}, { locations: places(2) }),
      ctx
    );
    expect(view.number.value).toBe('1');
  });
});
