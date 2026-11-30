import { DAY_MS } from '@/lib/age';
import { describe, expect, it } from 'vitest';
import type { ObservedRow } from '@/engine/corpTaxBook/types';
import type { MemberActivity } from '@/engine/corp/members';
import type { WidgetRange } from '../layout';
import { corpInactive, corpMembers, corpMining } from './corpPeopleModels';
import { CORP_DEFS } from './corpModels';
import type { CorpMembersFeed, CorpMiningFeed, CorpMiningPricesFeed } from './corpFeeds';
import type { BuildContext, FeedState, Feeds } from './types';

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;
const NOW = Date.parse('2026-10-20T12:00:00Z');

const ctx = (range: WidgetRange = 30): BuildContext =>
  ({
    t,
    now: NOW,
    range,
    activeCharacterId: 1,
    scopeAll: false,
    notTrainingAlert: false,
  }) as BuildContext;

const ok = <T>(data: T): FeedState<T> => ({ data, error: false, loading: false });

const member = (id: number, over: Partial<MemberActivity> = {}): MemberActivity => ({
  characterId: id,
  logonMs: null,
  logoffMs: null,
  startMs: null,
  shipTypeId: null,
  locationId: null,
  ...over,
});

const membersFeed = (over: Partial<CorpMembersFeed> = {}): Feeds =>
  ({
    corpMembers: ok<CorpMembersFeed>({
      readable: true,
      needsReauth: false,
      fetchedAt: new Date(NOW),
      fromCache: false,
      members: [],
      diff: { joined: [], left: [] },
      names: new Map(),
      darkAfterDays: 30,
      loadedAt: NOW,
      ...over,
    }),
  }) as Feeds;

describe('corpMembers', () => {
  it('is blank while the feed is missing, and unreadable keeps its own message', () => {
    expect(corpMembers({} as Feeds, ctx()).status.loading).toBe(true);
    const view = corpMembers(membersFeed({ readable: false, needsReauth: true }), ctx());
    expect(view.status.needsPermission).toBe(true);
    expect(view.emptyMessage).toBe('overview.board.corpUnreadable');
  });

  it('counts members and says who joined and left', () => {
    const view = corpMembers(
      membersFeed({
        members: [member(1), member(2)],
        diff: { joined: [2], left: [9] },
        names: new Map([[2, 'Bea']]),
      }),
      ctx()
    );
    expect(view.number.value).toBe('2');
    expect(view.number.secondary?.text).toBe(
      'overview.widgets.corpMembers.secondary{"joined":1,"left":1}'
    );
    expect(view.table?.rows.map((r) => r.cells[0])).toEqual(['Bea', '#9']);
    expect(view.table?.rows.map((r) => r.to)).toEqual([
      '/corp/members/roster?highlight=2',
      undefined,
    ]);
    expect(view.table?.footer).toBeUndefined();
    expect(view.to).toBe('/corp/members');
  });

  it('prints no secondary for an empty diff and says so for an unknown one', () => {
    const empty = corpMembers(membersFeed({ members: [member(1)] }), ctx());
    expect(empty.number.secondary).toBeUndefined();
    expect(empty.table?.footer).toBe('overview.widgets.corpMembers.noChange');
    const unknown = corpMembers(membersFeed({ members: [member(1)], diff: null }), ctx());
    expect(unknown.number.secondary).toBeUndefined();
    expect(unknown.table?.rows).toEqual([]);
    expect(unknown.table?.footer).toBe('overview.widgets.corpMembers.unknownDiff');
  });

  it('is empty with no members', () => {
    expect(corpMembers(membersFeed(), ctx()).status.isEmpty).toBe(true);
  });

  it('charts joins by month over the last 12, only with join dates in the window', () => {
    const none = corpMembers(
      membersFeed({ members: [member(1), member(2, { startMs: NOW - 800 * DAY_MS })] }),
      ctx()
    );
    expect(none.chart).toBeUndefined();
    const view = corpMembers(
      membersFeed({
        members: [
          member(1, { startMs: NOW - 2 * DAY_MS }),
          member(2, { startMs: NOW - 5 * DAY_MS }),
          member(3, { startMs: Date.parse('2025-11-15T00:00:00Z') }),
          member(4, { startMs: Date.parse('2025-10-15T00:00:00Z') }),
        ],
      }),
      ctx()
    );
    expect(view.chart?.kind).toBe('bars');
    if (view.chart?.kind !== 'bars') return;
    expect(view.chart.values).toHaveLength(12);
    expect(view.chart.values[11]).toBe(2);
    expect(view.chart.values[0]).toBe(1);
    expect(view.chart.values.reduce((a, b) => a + b, 0)).toBe(3);
  });
});

describe('corpMembers per-size charts', () => {
  const HOUR = 3_600_000;
  const seen = (id: number, ago: number) => member(id, { logonMs: NOW - ago, logoffMs: null });
  const roster = [
    seen(1, 2 * HOUR),
    seen(2, 3 * DAY_MS),
    seen(3, 10 * DAY_MS),
    seen(4, 45 * DAY_MS),
    member(5),
  ];
  const charts = (members: MemberActivity[] = roster) =>
    corpMembers(membersFeed({ members }), ctx()).charts!;

  it('rings the members who logged in within 7 days out of every member at Small', () => {
    const ring = charts().S;
    if (ring?.kind !== 'ring') throw new Error('ring');
    expect(ring.fraction).toBeCloseTo(2 / 5);
    expect(ring.centre).toBe('40%');
    expect(ring.lines[1]).toContain('"active":2,"total":5');
    expect(ring.lines[2]).toContain('ring.unknown{"count":1}');
    expect(ring.summary).toContain('"percent":40');
  });

  it('buckets last logins on one scale at Medium, unknown apart from old', () => {
    const bars = charts().M;
    if (bars?.kind !== 'hbars') throw new Error('hbars');
    expect(bars.rows.map((r) => [r.key, r.text])).toEqual([
      ['day', '1'],
      ['week', '1'],
      ['month', '1'],
      ['older', '1'],
      ['unknown', '1'],
    ]);
    expect(bars.rows.every((r) => r.share === 1)).toBe(true);
    expect(bars.rows.find((r) => r.key === 'older')?.color).toBe('warning');
  });

  it('drops the unknown bucket when every member has a login', () => {
    const bars = charts([seen(1, HOUR), seen(2, HOUR)]).M;
    if (bars?.kind !== 'hbars') throw new Error('hbars');
    expect(bars.rows.map((r) => r.key)).toEqual(['day', 'week', 'month', 'older']);
  });

  it('counts last logins in the last 30 days by EVE hour at Large and Full', () => {
    const all = charts();
    const hours = all.L;
    if (hours?.kind !== 'bars') throw new Error('bars');
    expect(all.F).toBe(hours);
    expect(hours.values).toHaveLength(24);
    expect(hours.values.reduce((a, b) => a + b, 0)).toBe(3);
    expect(hours.values[10]).toBe(1);
    expect(hours.tips).toHaveLength(24);
    expect(hours.summary).toContain('"count":3');
  });

  describe('with logins recorded in this browser', () => {
    const recorded = (days: number, logons: number[]) =>
      corpMembers(
        membersFeed({
          members: roster,
          logins: [{ corporationId: 7, since: NOW - days * DAY_MS, logons }],
        }),
        ctx()
      ).charts!;

    it('draws a weekday by EVE hour punchcard at Large and Full once a week is recorded', () => {
      const all = recorded(10, [NOW - HOUR, NOW - DAY_MS - HOUR, NOW - 8 * DAY_MS]);
      const card = all.L;
      if (card?.kind !== 'punchcard') throw new Error('punchcard');
      expect(all.F).toBe(card);
      expect(card.values.flat().reduce((a, b) => a + b, 0)).toBe(3);
      expect(card.values[0]![11]).toBe(1);
      expect(card.downtime?.hour).toBe(11);
      expect(card.note).toMatch(/punchcard\.note\{"date":".+"\}/);
      expect(card.summary).toContain('"count":3');
      expect(all.M?.kind).toBe('hbars');
    });

    it('keeps the hourly bars under a week, saying the punchcard fills in as history builds', () => {
      const all = recorded(3, [NOW - HOUR]);
      const hours = all.L;
      if (hours?.kind !== 'bars') throw new Error('bars');
      expect(hours.note).toContain('punchcard.filling{"count":3,"needed":7');
      expect(hours.summary).toContain('punchcard.filling');
    });

    it('pools corporations from the latest start', () => {
      const all = corpMembers(
        membersFeed({
          members: roster,
          logins: [
            { corporationId: 7, since: NOW - 20 * DAY_MS, logons: [NOW - HOUR] },
            { corporationId: 8, since: NOW - 2 * DAY_MS, logons: [NOW - HOUR] },
          ],
        }),
        ctx()
      ).charts!;
      expect(all.L?.kind).toBe('bars');
    });
  });

  it('places a member by the hour they logged in, not the hour they logged off', () => {
    const hours = charts([member(1, { logonMs: NOW - 5 * HOUR, logoffMs: NOW - HOUR })]).L;
    if (hours?.kind !== 'bars') throw new Error('bars');
    expect(hours.values[7]).toBe(1);
    expect(hours.values[11]).toBe(0);
  });

  it('keeps the buckets at Large when nobody logged in within 30 days', () => {
    const all = charts([seen(1, 60 * DAY_MS), member(2)]);
    expect(all.L?.kind).toBe('hbars');
    expect(all.F).toBe(all.L);
  });

  it('draws no login charts without login data, falling back to joins by month', () => {
    const view = corpMembers(
      membersFeed({ members: [member(1, { startMs: NOW - DAY_MS }), member(2)] }),
      ctx()
    );
    expect(view.charts).toBeUndefined();
    expect(view.chart?.kind).toBe('bars');
  });

  it('makes sense for a one-Character corporation: a whole ring, one filled bucket, no names', () => {
    const all = charts([seen(1, HOUR)]);
    if (all.S?.kind !== 'ring') throw new Error('ring');
    expect(all.S.fraction).toBe(1);
    expect(all.S.lines).toHaveLength(2);
    if (all.M?.kind !== 'hbars') throw new Error('hbars');
    expect(all.M.rows.map((r) => r.text)).toEqual(['1', '0', '0', '0']);
    expect(JSON.stringify(all)).not.toContain('#1');
  });

  it('draws the same charts on All my corporations with one corporation', () => {
    const feed = membersFeed({ members: roster }).corpMembers!;
    const one = CORP_DEFS.corpMembers!.build({ corpMembers: feed } as Feeds, ctx());
    const all = CORP_DEFS.corpMembers!.build(
      {
        corpMembersAll: {
          ...feed,
          data: { ...feed.data!, corporations: new Map([[7, { ticker: 'A', name: 'A' }]]) },
        },
      } as Feeds,
      { ...ctx(), scopeAll: true }
    );
    expect(all.charts).toEqual(one.charts);
  });
});

describe('corpInactive', () => {
  it('lists dark members longest-absent first, never-seen counted from their join date', () => {
    const view = corpInactive(
      membersFeed({
        members: [
          member(1, { logoffMs: NOW - 40 * DAY_MS, logonMs: NOW - 45 * DAY_MS }),
          member(2, { logonMs: NOW - 5 * DAY_MS }),
          member(3, { startMs: NOW - 90 * DAY_MS }),
          member(4, { logoffMs: NOW - 31 * DAY_MS, logonMs: NOW - 2 * DAY_MS }),
        ],
        names: new Map([[1, 'Ann']]),
      }),
      ctx()
    );
    expect(view.number.value).toBe('2');
    expect(view.number.tone).toBe('warning');
    expect(view.number.secondary?.text).toBe('overview.widgets.corpInactive.threshold{"days":30}');
    expect(view.table?.rows.map((r) => r.cells)).toEqual([
      ['#3', 'corp.members.never'],
      ['Ann', 'common.age.days{"count":40}'],
    ]);
    expect(view.table?.pageable).toBe(true);
    expect(view.table?.rows.map((r) => r.to)).toEqual([
      '/corp/members?dark=1&highlight=3',
      '/corp/members?dark=1&highlight=1',
    ]);
    expect(view.to).toBe('/corp/members?dark=1');
  });

  it('honours the pilot threshold and is empty with nobody dark', () => {
    const members = [member(1, { logonMs: NOW - 10 * DAY_MS })];
    expect(corpInactive(membersFeed({ members, darkAfterDays: 7 }), ctx()).number.value).toBe('1');
    const view = corpInactive(membersFeed({ members }), ctx());
    expect(view.status.isEmpty).toBe(true);
    expect(view.emptyHealthy).toBe(true);
    expect(view.number.tone).toBe('clear');
  });
});

const row = (characterId: number, typeId: number, daysAgo: number, quantity: number): ObservedRow =>
  ({
    structureId: 1,
    characterId,
    recordedCorporationId: 1,
    typeId,
    date: new Date(NOW - daysAgo * DAY_MS).toISOString().slice(0, 10),
    quantity,
    cachedAt: '',
  }) as ObservedRow;

const miningFeed = (over: Partial<CorpMiningFeed> = {}): Feeds =>
  ({
    corpMining: ok<CorpMiningFeed>({
      readable: true,
      needsReauth: false,
      fetchedAt: new Date(NOW),
      fromCache: true,
      rows: [],
      refineryCount: 1,
      truncated: false,
      typeNames: new Map([[10, 'Zeolites']]),
      minerNames: new Map([[1, 'Ann']]),
      ...over,
    }),
  }) as Feeds;

describe('corpMining', () => {
  it('aggregates per miner inside the range, with share and top ore', () => {
    const view = corpMining(
      miningFeed({
        rows: [row(1, 10, 1, 300), row(1, 11, 2, 100), row(2, 10, 3, 100), row(3, 10, 20, 9999)],
      }),
      ctx(7)
    );
    expect(view.number.value).toBe('500');
    expect(view.number.secondary?.text).toBe(
      'overview.widgets.corpMining.topMiner{"name":"Ann","share":"overview.widgets.corpMining.percent{\\"value\\":80}"}'
    );
    expect(view.table?.rows.map((r) => r.to)).toEqual(['/corp/moons/miners', '/corp/moons/miners']);
    expect(view.table?.rows[0]?.cells[0]).toBe('Ann');
    expect(view.table?.rows[0]?.cells[3]).toBe('Zeolites');
    expect(view.table?.rows[1]?.cells[0]).toBe('#2');
    expect(view.table?.rows[1]?.cells[3]).toBe('Zeolites');
    const share = view.table?.rows[0]?.cells[2];
    expect(typeof share === 'object' && 'bar' in share ? share.bar : null).toBeCloseTo(0.8);
    expect(view.chart?.kind).toBe('hbars');
    expect(view.table?.footer).toBeUndefined();
  });

  it('is empty with no refineries, and with nothing mined in range', () => {
    const none = corpMining(miningFeed({ refineryCount: 0 }), ctx());
    expect(none.status.isEmpty).toBe(true);
    expect(none.emptyMessage).toBe('overview.widgets.corpMining.noRefineries');
    expect(corpMining(miningFeed({ rows: [row(1, 10, 20, 5)] }), ctx(7)).status.isEmpty).toBe(true);
  });

  it('notes a truncated ledger and a range deeper than the ledger', () => {
    const view = corpMining(miningFeed({ rows: [row(1, 10, 10, 5)], truncated: true }), ctx(90));
    expect(view.table?.footer).toContain('overview.widgets.corpMining.truncated');
    expect(view.table?.footer).toContain(
      'overview.widgets.corpMining.covered{"count":90,"covered":11}'
    );
  });

  it('is unreadable without access', () => {
    const view = corpMining(miningFeed({ readable: false }), ctx());
    expect(view.emptyMessage).toBe('overview.board.corpUnreadable');
  });
});

describe('corpMining per-size charts', () => {
  const prices = (over: Partial<CorpMiningPricesFeed> = {}) =>
    ok<CorpMiningPricesFeed>({
      readable: true,
      needsReauth: false,
      fetchedAt: new Date(NOW),
      fromCache: false,
      unitPrices: new Map([
        [10, 100],
        [11, 2000],
      ]),
      hub: 'Amarr',
      failed: false,
      ...over,
    });
  const priced = (
    over: Partial<CorpMiningFeed> = {},
    pricing: Feeds['corpMiningPrices'] = prices()
  ): Feeds => ({
    ...miningFeed({
      rows: [row(1, 10, 1, 100), row(2, 10, 2, 50), row(2, 11, 2, 10), row(1, 12, 0, 5)],
      typeNames: new Map([
        [10, 'Zeolites'],
        [11, 'Sylvite'],
        [12, 'Mystery'],
      ]),
      minerNames: new Map([
        [1, 'Ann'],
        [2, 'Bea'],
      ]),
      ...over,
    }),
    corpMiningPrices: pricing,
  });

  it('draws ISK mined per day at Small, oldest first, saying where it is priced', () => {
    const small = corpMining(priced(), ctx(7)).charts?.S;
    if (small?.kind !== 'area') throw new Error('area');
    expect(small.values).toEqual([0, 0, 0, 0, 25000, 10000, 0]);
    expect(small.note).toContain('overview.widgets.corpMining.chart.priced{"hub":"Amarr"}');
    expect(small.note).toContain('overview.widgets.corpMining.chart.unpriced{"count":1}');
  });

  it('draws ore share bars at Medium and a one-tone ISK treemap at Large and Full', () => {
    const view = corpMining(priced(), ctx(7));
    const medium = view.charts?.M;
    if (medium?.kind !== 'hbars') throw new Error('hbars');
    expect(medium.rows.map((r) => [r.label, r.text])).toEqual([
      ['Sylvite', '57%'],
      ['Zeolites', '43%'],
    ]);
    const large = view.charts?.L;
    if (large?.kind !== 'treemap') throw new Error('treemap');
    expect(large.items.map((tile) => [tile.label, tile.color])).toEqual([
      ['Sylvite', 's3'],
      ['Zeolites', 's3'],
    ]);
    expect(view.charts?.F).toBe(large);
  });

  it('adds a top-miner column to the Full Table with two or more miners, not at Large', () => {
    const view = corpMining(priced(), ctx(7));
    expect(view.besideTables?.L?.columns.map((c) => c.key)).toEqual([
      'ore',
      'share',
      'units',
      'perUnit',
    ]);
    expect(view.besideTables?.F?.columns.map((c) => c.key)).toEqual([
      'ore',
      'share',
      'units',
      'miner',
      'perUnit',
    ]);
    expect(view.besideTables?.F?.rows[1]?.cells[3]).toBe(
      'overview.widgets.miningYield.topMiner{"name":"Ann","pct":67}'
    );
  });

  it('names no top miner with one miner', () => {
    const view = corpMining(priced({ rows: [row(1, 10, 1, 100), row(1, 11, 2, 10)] }), ctx(7));
    expect(view.besideTables?.F?.columns.map((c) => c.key)).not.toContain('miner');
  });

  it('draws the units headline and Table while prices load, then the ISK charts', () => {
    const loading = corpMining(priced({}, { loading: true, error: false, data: null }), ctx(7));
    expect(loading.number.value).toBe('165');
    expect(loading.table?.rows).toHaveLength(2);
    expect(loading.charts).toBeUndefined();
    expect(loading.chart?.kind).toBe('hbars');
  });

  it('tells a failed price read from no prices', () => {
    const failed = corpMining(priced({}, prices({ unitPrices: null, failed: true })), ctx(7));
    expect(failed.charts).toBeUndefined();
    expect(failed.chart?.note).toContain('overview.widgets.corpMining.chart.pricesFailed');
    const none = corpMining(priced({}, prices({ unitPrices: null })), ctx(7));
    expect(none.chart?.note).not.toContain('pricesFailed');
  });

  it('draws no per-size charts without prices or with nothing mined', () => {
    expect(corpMining(priced({}, prices({ unitPrices: null })), ctx(7)).charts).toBeUndefined();
    expect(corpMining(priced({ rows: [] }), ctx(7)).charts).toBeUndefined();
  });
});
