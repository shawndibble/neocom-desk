import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { LEGACY_SYNCED_OVERVIEW_LAYOUT_KEY } from './layoutKeys';
import { OVERVIEW_LAYOUT_KEY, parseLayout, seedLayout, useOverviewLayout } from './layoutStore';
import { MAX_WIDGETS } from './layout';

const good = (over: Record<string, unknown> = {}) => ({
  id: 'a',
  kind: 'orders',
  size: 'M',
  view: 'chart',
  scope: 'header',
  ...over,
});
const wrap = (...widgets: unknown[]) => ({ version: 1, widgets });

describe('parseLayout', () => {
  it('uses a device-local key', () => {
    expect(OVERVIEW_LAYOUT_KEY).toBe('overviewLayout');
  });

  it('round-trips a valid layout unchanged', () => {
    const raw = wrap(good(), good({ id: 'b', kind: 'wallet', range: 7, title: 'Mine' }));
    expect(parseLayout(raw)).toEqual(raw);
  });

  it("keeps a Market Trend widget's picks and a year, and strips them from other kinds", () => {
    const picks = { trendItems: [34, 35], trendHubs: ['jita', 'amarr'] };
    const [trend, wallet] = parseLayout(
      wrap(
        good({ id: 'a', kind: 'marketTrend', range: 365, ...picks }),
        good({ id: 'b', kind: 'wallet', range: 365, ...picks })
      )
    )!.widgets;
    expect(trend).toMatchObject({ range: 365, ...picks });
    expect(wallet.range).toBe(30);
    expect(wallet).not.toHaveProperty('trendItems');
    expect(wallet).not.toHaveProperty('trendHubs');
  });

  it('keeps a widget’s picked columns, deduped, and drops junk or an empty list', () => {
    const [picked, junk, empty] = parseLayout(
      wrap(
        good({ id: 'a', columns: ['price', 'qty', 'price'] }),
        good({ id: 'b', columns: [3, 'bad key!'] }),
        good({ id: 'c', columns: [] })
      )
    )!.widgets;
    expect(picked.columns).toEqual(['price', 'qty']);
    expect(junk).not.toHaveProperty('columns');
    expect(empty).not.toHaveProperty('columns');
  });

  it('drops a Market Trend pick that is not a known id', () => {
    const [trend] = parseLayout(
      wrap(good({ id: 'a', kind: 'marketTrend', trendItems: ['x'], trendHubs: ['nowhere'] }))
    )!.widgets;
    expect(trend).not.toHaveProperty('trendItems');
    expect(trend).not.toHaveProperty('trendHubs');
  });

  it('returns null for garbage', () => {
    for (const raw of [null, undefined, 'x', 3, [], {}, { version: 1 }, { widgets: 'no' }]) {
      expect(parseLayout(raw)).toBeNull();
    }
  });

  it('accepts an empty widget list (the pilot removed everything)', () => {
    expect(parseLayout(wrap())).toEqual(wrap());
  });

  it('drops entries that are not widgets', () => {
    const out = parseLayout(
      wrap(good(), 3, null, { kind: 'orders' }, { id: 'x' }, { id: 5, kind: 'a' })
    );
    expect(out!.widgets.map((w) => w.id)).toEqual(['a']);
  });

  it('keeps a kind this build does not know, untouched, with its extra fields', () => {
    const future = { id: 'f', kind: 'quantumMail', size: 'XL', view: 'hologram', extra: { a: 1 } };
    const out = parseLayout(wrap(good(), future));
    expect(out!.widgets[1]).toEqual(future);
  });

  it('keeps unknown extra fields on a known widget', () => {
    const out = parseLayout(wrap(good({ pinColor: 'red' })));
    expect(out!.widgets[0]).toMatchObject({ pinColor: 'red' });
  });

  it('keeps unknown top-level fields', () => {
    const out = parseLayout({ version: 1, widgets: [], futureThing: 7 });
    expect((out as unknown as Record<string, unknown>).futureThing).toBe(7);
  });

  it('repairs an invalid size or view to the kind default', () => {
    const out = parseLayout(wrap(good({ size: 'XXL', view: 'hologram' })));
    expect(out!.widgets[0]).toMatchObject({ size: 'L', view: 'table' });
  });

  it('repairs a view the kind does not have', () => {
    const out = parseLayout(wrap(good({ kind: 'sp', size: 'S', view: 'chart' })));
    expect(out!.widgets[0].view).toBe('number');
  });

  it('reads a stored list view as the table it was renamed to', () => {
    const out = parseLayout(wrap(good({ view: 'list' })));
    expect(out!.widgets[0].view).toBe('table');
  });

  it('keeps a stored view even when the kind now defaults to another', () => {
    const out = parseLayout(wrap(good({ view: 'number' })));
    expect(out!.widgets[0].view).toBe('number');
  });

  it('keeps a corporation scope and repairs a malformed one', () => {
    expect(parseLayout(wrap(good({ scope: 'corp:98000001' })))!.widgets[0].scope).toBe(
      'corp:98000001'
    );
    for (const scope of ['corp:', 'corp:abc', 'corp:0', 'corp:-5', 'corp:1.5']) {
      expect(parseLayout(wrap(good({ scope })))!.widgets[0].scope).toBe('header');
    }
  });

  it('repairs scope, range and title', () => {
    const out = parseLayout(wrap(good({ kind: 'wallet', scope: 'everyone', range: 12, title: 4 })));
    const w = out!.widgets[0];
    expect(w.scope).toBe('header');
    expect(w.range).toBe(30);
    expect('title' in w).toBe(false);
  });

  it('drops a stored showOnPhone flag', () => {
    const w = parseLayout(wrap(good({ showOnPhone: false })))!.widgets[0];
    expect('showOnPhone' in w).toBe(false);
  });

  it('reads a stored Coming up widget with no range as 7 days, and keeps All', () => {
    const [old, all, junk] = parseLayout(
      wrap(
        good({ id: 'a', kind: 'comingUp' }),
        good({ id: 'b', kind: 'comingUp', range: 'all' }),
        good({ id: 'c', kind: 'comingUp', range: 90 })
      )
    )!.widgets;
    expect(old.range).toBe(7);
    expect(all.range).toBe('all');
    expect(junk.range).toBe(7);
  });

  it('never gives a kind other than Coming up the All range', () => {
    expect(parseLayout(wrap(good({ kind: 'wallet', range: 'all' })))!.widgets[0].range).toBe(30);
  });

  it('drops a range from a kind that has none', () => {
    const out = parseLayout(wrap(good({ kind: 'orders', range: 12 })));
    expect('range' in out!.widgets[0]).toBe(false);
  });

  it('keeps a valid Omega plan and drops one that is not, or on a kind with no plan', () => {
    const plan = (over: Record<string, unknown>) =>
      parseLayout(wrap(good({ kind: 'omega', view: 'chart', ...over })))!.widgets[0];
    expect(plan({ plexPer30Days: 1200 }).plexPer30Days).toBe(1200);
    expect('plexPer30Days' in plan({ plexPer30Days: -3 })).toBe(false);
    expect('plexPer30Days' in plan({ plexPer30Days: '500' })).toBe(false);
    expect('plexPer30Days' in parseLayout(wrap(good({ plexPer30Days: 600 })))!.widgets[0]).toBe(
      false
    );
  });

  it("keeps the Calendar widget's known hidden kinds, and drops them on another kind", () => {
    const cal = (over: Record<string, unknown>) =>
      parseLayout(wrap(good({ kind: 'comingUp', view: 'table', ...over })))!.widgets[0];
    expect(cal({ hiddenKinds: ['industryJob', 'gone'] }).hiddenKinds).toEqual(['industryJob']);
    expect('hiddenKinds' in cal({ hiddenKinds: ['gone'] })).toBe(false);
    expect(
      'hiddenKinds' in parseLayout(wrap(good({ hiddenKinds: ['industryJob'] })))!.widgets[0]
    ).toBe(false);
  });

  it('keeps the Skyhook raids Where and radius, drops bad ones and other kinds', () => {
    const raids = (over: Record<string, unknown>) =>
      parseLayout(wrap(good({ kind: 'sovRaids', ...over })))!.widgets[0];
    const kept = raids({ raidsWhere: 'near', raidsRadius: 15 });
    expect(kept.raidsWhere).toBe('near');
    expect(kept.raidsRadius).toBe(15);
    expect('raidsWhere' in raids({ raidsWhere: 'everywhere' })).toBe(false);
    expect('raidsRadius' in raids({ raidsRadius: 7 })).toBe(false);
    expect('raidsRadius' in raids({ raidsRadius: 8 })).toBe(false);
    const old = raids({});
    expect('raidsWhere' in old || 'raidsRadius' in old).toBe(false);
    expect('raidsWhere' in parseLayout(wrap(good({ raidsWhere: 'near' })))!.widgets[0]).toBe(false);
  });

  it("keeps Structures' Problems only and drops a bad value or one on another kind", () => {
    const structures = (over: Record<string, unknown>) =>
      parseLayout(wrap(good({ kind: 'structures', ...over })))!.widgets[0];
    expect(structures({ show: 'problems' }).show).toBe('problems');
    expect('show' in structures({ show: 'all' })).toBe(false);
    expect('show' in structures({ show: 'broken' })).toBe(false);
    expect('show' in parseLayout(wrap(good({ show: 'problems' })))!.widgets[0]).toBe(false);
    const old = structures({ structuresShow: 'problems' });
    expect(old.show).toBe('problems');
    expect(old).not.toHaveProperty('structuresShow');
  });

  it('reads a retired Offline services widget as Structures on Problems only, in place', () => {
    const out = parseLayout(
      wrap(
        good({ id: 'a', kind: 'wallet', view: 'number' }),
        good({ id: 's', kind: 'corpServices', size: 'L', view: 'number', title: 'Down' }),
        good({ id: 'c', kind: 'corpMembers', view: 'table' })
      )
    )!;
    expect(out.widgets.map((w) => w.id)).toEqual(['a', 's', 'c']);
    expect(out.widgets[1]).toMatchObject({
      id: 's',
      kind: 'structures',
      size: 'L',
      view: 'number',
      title: 'Down',
      show: 'problems',
    });
  });

  it('reads a retired Trading profit widget as Profit on Trading, and an old Profit as Builds', () => {
    const [trading, builds, both, wallet] = parseLayout(
      wrap(
        good({ id: 'a', kind: 'tradingProfit', view: 'number', range: 7 }),
        good({ id: 'b', kind: 'profit', range: 90 }),
        good({ id: 'c', kind: 'profit', profitSource: 'both' }),
        good({ id: 'd', kind: 'wallet', profitSource: 'trading' })
      )
    )!.widgets;
    expect(trading).toMatchObject({ kind: 'profit', profitSource: 'trading', range: 7 });
    expect(trading.view).toBe('number');
    expect(builds).toMatchObject({ profitSource: 'builds', range: 90 });
    expect(both.profitSource).toBe('both');
    expect(wallet).not.toHaveProperty('profitSource');
  });

  it('keeps a Military Campaigns faction, and drops All, an unknown one and one on another kind', () => {
    const faction = (kind: string, value: unknown) =>
      parseLayout(wrap(good({ kind, campaignFaction: value })))!.widgets[0];
    expect(faction('militaryCampaigns', 'gallente').campaignFaction).toBe('gallente');
    expect(faction('militaryCampaigns', 'all')).not.toHaveProperty('campaignFaction');
    expect(faction('militaryCampaigns', 'jove')).not.toHaveProperty('campaignFaction');
    expect(faction('wallet', 'amarr')).not.toHaveProperty('campaignFaction');
  });

  it('keeps a valid Show, and drops the default, an unknown one and one on another kind', () => {
    const show = (kind: string, value: unknown) =>
      parseLayout(wrap(good({ kind, show: value })))!.widgets[0];
    expect(show('wallet', 'flow').show).toBe('flow');
    expect(show('corpWallet', 'sources').show).toBe('sources');
    expect('show' in show('wallet', 'balance')).toBe(false);
    expect('show' in show('wallet', 'sources')).toBe(false);
    expect('show' in show('orders', 'flow')).toBe(false);
  });

  it('folds the retired wallet kinds into their Show, keeping place, size, view and range', () => {
    const out = parseLayout(
      wrap(
        good({ id: 'a', kind: 'walletFlow', size: 'L', view: 'table', range: 90, title: 'In/out' }),
        good({ id: 'b', kind: 'corpCashFlow', size: 'M', view: 'chart', range: 7 }),
        good({ id: 'c', kind: 'corpIncome', size: 'S', view: 'number', range: 30 }),
        good({ id: 'd', kind: 'orders' })
      )
    )!;
    expect(out.widgets).toEqual([
      good({
        id: 'a',
        kind: 'wallet',
        show: 'flow',
        size: 'L',
        view: 'table',
        range: 90,
        title: 'In/out',
      }),
      good({ id: 'b', kind: 'corpWallet', show: 'flow', size: 'M', view: 'chart', range: 7 }),
      good({ id: 'c', kind: 'corpWallet', show: 'sources', size: 'S', view: 'number', range: 30 }),
      good({ id: 'd' }),
    ]);
  });

  it('keeps a valid rowsPerPage and drops one that is not offered', () => {
    expect(parseLayout(wrap(good({ rowsPerPage: 25 })))!.widgets[0].rowsPerPage).toBe(25);
    expect('rowsPerPage' in parseLayout(wrap(good({ rowsPerPage: 7 })))!.widgets[0]).toBe(false);
    expect('rowsPerPage' in parseLayout(wrap(good({ rowsPerPage: '10' })))!.widgets[0]).toBe(false);
  });

  it('dedupes ids, keeping the first', () => {
    const out = parseLayout(wrap(good({ id: 'a' }), good({ id: 'a', kind: 'wallet' })));
    expect(out!.widgets).toHaveLength(1);
    expect(out!.widgets[0].kind).toBe('orders');
  });

  it('keeps a synced layout longer than the soft limit; only adding is capped', () => {
    const many = Array.from({ length: MAX_WIDGETS + 8 }, (_, i) => good({ id: `i${i}` }));
    expect(parseLayout(wrap(...many))!.widgets).toHaveLength(MAX_WIDGETS + 8);
  });
});

describe('seedLayout', () => {
  const old = {
    version: 1,
    widgets: [good({ id: 'a' }), good({ id: 'b', showOnPhone: false }), good({ id: 'c' })],
  };

  it('keeps every widget on a desktop, dropping the retired flag', () => {
    const seeded = seedLayout(old, false)!;
    expect(seeded.widgets.map((w) => w.id)).toEqual(['a', 'b', 'c']);
    expect(seeded.widgets.some((w) => 'showOnPhone' in w)).toBe(false);
  });

  it('leaves out the widgets a phone had hidden', () => {
    expect(seedLayout(old, true)!.widgets.map((w) => w.id)).toEqual(['a', 'c']);
  });

  it('seeds nothing from something that is not a layout', () => {
    expect(seedLayout('x', true)).toBeNull();
    expect(seedLayout({ widgets: 3 }, false)).toBeNull();
  });
});

describe('useOverviewLayout', () => {
  beforeEach(async () => {
    await db.settings.clear();
    useOverviewLayout.setState({ value: null, hydrated: false });
  });

  it('seeds the device layout once from the old synced one and leaves that one alone', async () => {
    const legacy = {
      version: 1,
      widgets: [good({ id: 'a' }), good({ id: 'b', showOnPhone: false })],
    };
    await db.settings.put({ key: LEGACY_SYNCED_OVERVIEW_LAYOUT_KEY, value: legacy });

    await useOverviewLayout.getState().hydrate();

    expect(useOverviewLayout.getState().value?.widgets.map((w) => w.id)).toEqual(['a', 'b']);
    expect((await db.settings.get(OVERVIEW_LAYOUT_KEY))?.value).toMatchObject({ version: 1 });
    expect((await db.settings.get(LEGACY_SYNCED_OVERVIEW_LAYOUT_KEY))?.value).toEqual(legacy);
  });

  it('starts empty on a device with no earlier layout', async () => {
    await useOverviewLayout.getState().hydrate();
    expect(useOverviewLayout.getState().value).toBeNull();
  });

  it('writes a change to the device only, with no synced write', async () => {
    const sync = await import('@/sync');
    const spy = vi.spyOn(sync, 'setSyncedSetting');
    await useOverviewLayout
      .getState()
      .setValue({ version: 1, widgets: [good({ id: 'z' })] } as never);
    expect((await db.settings.get(OVERVIEW_LAYOUT_KEY))?.value).toMatchObject({ version: 1 });
    expect(await db.settings.get(LEGACY_SYNCED_OVERVIEW_LAYOUT_KEY)).toBeUndefined();
    expect(spy).not.toHaveBeenCalled();
  });

  it('never overwrites a layout chosen while the seed was being read', async () => {
    await db.settings.put({
      key: LEGACY_SYNCED_OVERVIEW_LAYOUT_KEY,
      value: { version: 1, widgets: [good({ id: 'old' })] },
    });
    const chosen = { version: 1, widgets: [good({ id: 'picked' })] };
    const get = db.settings.get.bind(db.settings);
    let calls = 0;
    vi.spyOn(db.settings, 'get').mockImplementation(((key: string) => {
      calls += 1;
      const result = get(key);
      if (calls === 2)
        return result.then(async (row) => {
          await db.settings.put({ key: OVERVIEW_LAYOUT_KEY, value: chosen });
          return row;
        });
      return result;
    }) as never);
    await useOverviewLayout.getState().hydrate();
    vi.restoreAllMocks();
    expect((await db.settings.get(OVERVIEW_LAYOUT_KEY))?.value).toEqual(chosen);
  });

  it('prefers its own layout over the old synced one', async () => {
    await db.settings.bulkPut([
      { key: OVERVIEW_LAYOUT_KEY, value: { version: 1, widgets: [good({ id: 'own' })] } },
      {
        key: LEGACY_SYNCED_OVERVIEW_LAYOUT_KEY,
        value: { version: 1, widgets: [good({ id: 'old' })] },
      },
    ]);
    await useOverviewLayout.getState().hydrate();
    expect(useOverviewLayout.getState().value?.widgets.map((w) => w.id)).toEqual(['own']);
  });
});
