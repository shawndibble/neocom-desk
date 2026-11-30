import { DAY_MS, HOUR_MS } from '@/lib/age';
import { describe, expect, it } from 'vitest';
import type { CorpStarbaseRow, CorpStarbasesFeed } from './corpFeeds';
import { corpStarbases, toBoardStarbases, toStructureSources } from './corpStarbaseModels';
import type { BuildContext, FeedState } from './types';

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;
const NOW = Date.parse('2026-10-11T12:00:00Z');
const ctx: BuildContext = {
  t,
  now: NOW,
  activeCharacterId: 1,
  scopeAll: false,
  notTrainingAlert: false,
  range: 30,
};

const LARGE = 12235;
const SMALL = 20060;

function tower(over: Partial<CorpStarbaseRow> = {}): CorpStarbaseRow {
  return {
    starbaseId: 1,
    systemId: 100,
    typeId: LARGE,
    state: 'online',
    reinforcedUntilMs: null,
    unanchorsAtMs: null,
    bay: { fuelBlocks: 40 * 100, strontium: 400 },
    bayReadAtMs: NOW,
    ...over,
  };
}

const feedOf = (
  starbases: CorpStarbaseRow[],
  over: Partial<CorpStarbasesFeed> = {}
): CorpStarbasesFeed => ({
  readable: true,
  needsReauth: false,
  fetchedAt: new Date(NOW),
  fromCache: false,
  starbases,
  typeNames: new Map([
    [LARGE, 'Caldari Control Tower'],
    [SMALL, 'Caldari Control Tower Small'],
  ]),
  systemNames: new Map([
    [100, 'Efa'],
    [200, 'Jita'],
  ]),
  ...over,
});

const ok = <T>(data: T): FeedState<T> => ({ data, error: false, loading: false });
const build = (feed: FeedState<CorpStarbasesFeed> | undefined) =>
  corpStarbases({ corpStarbases: feed }, ctx);

describe('corpStarbases', () => {
  it('is loading until the feed answers', () => {
    expect(build(undefined).status.loading).toBe(true);
  });

  it('says so when this Character may not read towers', () => {
    const view = build(ok(feedOf([], { readable: false })));
    expect(view.emptyMessage).toBe('overview.board.corpUnreadable');
  });

  it('is empty for a corporation with no towers', () => {
    const view = build(ok(feedOf([])));
    expect(view.status.isEmpty).toBe(true);
    expect(view.number.value).toBe('0');
  });

  it('counts towers and names the one that runs dry first', () => {
    const view = build(
      ok(
        feedOf([
          tower({ starbaseId: 1, systemId: 100, bay: { fuelBlocks: 40 * 200, strontium: 0 } }),
          tower({ starbaseId: 2, systemId: 200, bay: { fuelBlocks: 40 * 100, strontium: 0 } }),
        ])
      )
    );
    expect(view.number.value).toBe('2');
    expect(view.number.secondary?.text).toBe(
      'overview.widgets.corpStarbases.lowest{"name":"Jita","duration":"4d 4h"}'
    );
    expect(view.table?.rows.map((row) => row.key)).toEqual(['2', '1']);
    expect(view.number.tone).toBe('clear');
  });

  it('warns when a tower has under 48 hours of fuel', () => {
    const view = build(ok(feedOf([tower({ bay: { fuelBlocks: 40 * 47, strontium: 0 } })])));
    expect(view.number.tone).toBe('warning');
    expect(view.table?.rows[0]?.tone).toBe('warning');
  });

  it('does not warn at exactly 48 hours', () => {
    const view = build(ok(feedOf([tower({ bay: { fuelBlocks: 40 * 48, strontium: 0 } })])));
    expect(view.number.tone).toBe('clear');
  });

  it('marks an empty bay critical and out of fuel', () => {
    const view = build(ok(feedOf([tower({ bay: { fuelBlocks: 0, strontium: 0 } })])));
    expect(view.table?.rows[0]?.tone).toBe('critical');
    expect(view.table?.rows[0]?.cells[3]).toContain('corp.board.dry');
  });

  it('never prints a countdown shorter than the cache window', () => {
    const view = build(ok(feedOf([tower({ bay: { fuelBlocks: 20, strontium: 0 } })])));
    expect(view.table?.rows[0]?.cells[3]).toContain('corp.board.underCacheWindow');
  });

  it('counts the countdown from when the bay was read, not from now', () => {
    const view = build(
      ok(
        feedOf(
          [tower({ bay: { fuelBlocks: 40 * 10, strontium: 0 }, bayReadAtMs: NOW - 5 * HOUR_MS })],
          {
            fetchedAt: new Date(NOW - 5 * HOUR_MS),
          }
        )
      )
    );
    expect(view.table?.rows[0]?.cells[3]).toContain('"duration":"5h 0m"');
  });

  it('shows quantities only for a tower type with no known burn rate', () => {
    const view = build(ok(feedOf([tower({ typeId: 1, bay: { fuelBlocks: 1200, strontium: 5 } })])));
    expect(view.table?.rows[0]?.cells[3]).toBe('1,200');
    expect(view.number.secondary).toBeUndefined();
    expect(view.number.tone).toBe('clear');
  });

  it('shows the unknown dash where no bay was read, never a zero', () => {
    const view = build(ok(feedOf([tower({ state: 'offline', bay: null })])));
    const cells = view.table?.rows[0]?.cells;
    expect(cells?.[3]).toBe('—');
    expect(cells?.[4]).toBe('—');
  });

  it('shows a reinforced tower with its timer and a warning tone', () => {
    const view = build(
      ok(feedOf([tower({ state: 'reinforced', bay: null, reinforcedUntilMs: NOW + 3 * DAY_MS })]))
    );
    const row = view.table?.rows[0];
    expect(row?.cells[2]).toBe('overview.widgets.corpStarbases.state.reinforced');
    expect(row?.cells[5]).toBe('3d 0h');
    expect(row?.tone).toBe('warning');
  });
});

describe('per-tower read time', () => {
  it('anchors each fuel clock to its own detail read, not the oldest read', () => {
    const feed = feedOf(
      [
        tower({ starbaseId: 1, bayReadAtMs: NOW }),
        tower({ starbaseId: 2, bayReadAtMs: NOW - 2 * DAY_MS }),
      ],
      { fetchedAt: new Date(NOW - 2 * DAY_MS) }
    );
    const [fresh, stale] = toBoardStarbases(feed, NOW);
    expect(fresh?.fuelExpiresMs).toBe(NOW + 100 * HOUR_MS);
    expect(stale?.fuelExpiresMs).toBe(NOW - 2 * DAY_MS + 100 * HOUR_MS);
    const view = build(ok(feed));
    expect(view.table?.rows.find((r) => r.key === '1')?.tone).toBe('clear');
  });

  it('reads an ended reinforcement as ended, never as out of fuel', () => {
    const view = build(
      ok(feedOf([tower({ state: 'reinforced', bay: null, reinforcedUntilMs: NOW - HOUR_MS })]))
    );
    expect(view.table?.rows[0]?.cells[5]).toBe('overview.widgets.corpStarbases.reinforceEnded');
  });

  it('shows strontium for a reinforced tower whose bay was read', () => {
    const view = build(
      ok(
        feedOf([
          tower({
            state: 'reinforced',
            reinforcedUntilMs: NOW + DAY_MS,
            bay: { fuelBlocks: 0, strontium: 1234 },
          }),
        ])
      )
    );
    expect(view.table?.rows[0]?.cells[4]).toBe('1,234');
  });
});

describe('toBoardStarbases', () => {
  it('turns a bay into a fuel deadline from the read time and passes the timers through', () => {
    const [source] = toBoardStarbases(
      feedOf(
        [
          tower({
            bay: { fuelBlocks: 400, strontium: 0 },
            reinforcedUntilMs: NOW + DAY_MS,
            bayReadAtMs: NOW - HOUR_MS,
          }),
        ],
        {
          fetchedAt: new Date(NOW - HOUR_MS),
        }
      ),
      NOW
    );
    expect(source).toEqual({
      starbaseId: 1,
      name: 'Caldari Control Tower (Efa)',
      fuelExpiresMs: NOW - HOUR_MS + 10 * HOUR_MS,
      reinforcedUntilMs: NOW + DAY_MS,
      unanchorsAtMs: null,
    });
  });

  it('has no fuel clock for an unknown rate, an unread bay or a tower that is not online', () => {
    const sources = toBoardStarbases(
      feedOf([
        tower({ starbaseId: 1, typeId: 1 }),
        tower({ starbaseId: 2, bay: null }),
        tower({ starbaseId: 3, state: 'offline' }),
      ]),
      NOW
    );
    expect(sources.map((s) => s.fuelExpiresMs)).toEqual([null, null, null]);
  });
});

describe('corpStarbases row detail', () => {
  const detailOf = (row: CorpStarbaseRow) => build(ok(feedOf([row]))).table!.rows[0]!.detail!;

  it('opens a modal with the tower, its state, fuel, strontium and system', () => {
    const detail = detailOf(tower());
    const W = 'overview.widgets.corpStarbases';
    expect(detail.title).toBe('Caldari Control Tower');
    expect(detail.status).toMatchObject({ badge: `${W}.state.online` });
    expect(detail.facts.map((f) => f.label)).toEqual([
      `${W}.col.system`,
      `${W}.col.fuel`,
      `${W}.col.strontium`,
      `${W}.col.reinforced`,
    ]);
    expect(detail.facts[0]!.value).toBe('Efa');
    expect(detail.facts[2]!.value).toBe('400');
    expect(detail.place).toEqual({ systemId: 100, name: 'Efa' });
  });

  it('has no place for a system it cannot name', () => {
    expect(detailOf(tower({ systemId: 999 })).place).toBeUndefined();
  });
});

describe('toStructureSources', () => {
  it('lists a tower as a structure with its bay, burn rate, owner and timers', () => {
    const [source] = toStructureSources(
      feedOf([tower({ reinforcedUntilMs: NOW + DAY_MS })], {
        corporationOf: new Map([['1', 77]]),
      }),
      NOW
    );
    expect(source).toEqual({
      structureId: 1,
      name: 'Caldari Control Tower (Efa)',
      fuelExpiresMs: NOW + 100 * HOUR_MS,
      state: 'online',
      stateTimerEndMs: NOW + DAY_MS,
      unanchorsAtMs: null,
      services: [],
      corporationId: 77,
      systemId: 100,
      typeId: LARGE,
      tower: { blocks: 4000, perDay: 960 },
    });
  });

  it('keeps an unread bay and an unknown tower type unknown rather than empty', () => {
    const [unread, unknown] = toStructureSources(
      feedOf([tower({ starbaseId: 2, bay: null }), tower({ starbaseId: 3, typeId: 1 })]),
      NOW
    );
    expect(unread?.tower).toEqual({ blocks: null, perDay: 960 });
    expect(unread?.fuelExpiresMs).toBeNull();
    expect(unknown?.tower).toEqual({ blocks: 4000, perDay: null });
  });
});

describe('corpStarbases charts', () => {
  const blocksFor = (days: number) => ({ fuelBlocks: 40 * 24 * days, strontium: 400 });
  const charted = (starbases: CorpStarbaseRow[]) => build(ok(feedOf(starbases))).charts;

  it('draws no chart for a corporation with no towers', () => {
    expect(charted([])).toBeUndefined();
  });

  it('S is the lowest-fuel tower against 30 days, with the 7-day tick', () => {
    const s = charted([
      tower({ starbaseId: 1, bay: blocksFor(20) }),
      tower({ starbaseId: 2, systemId: 200, bay: blocksFor(3) }),
    ])?.S;
    if (s?.kind !== 'bullet') throw new Error('bullet');
    expect(s.rows).toEqual([
      expect.objectContaining({
        label: 'Jita · Caldari Control Tower',
        max: 30,
        target: 7,
        color: 'warning',
      }),
    ]);
    expect(s.summary).toContain('overview.widgets.chart.starbases.bullet.lowest');
  });

  it('M and L are a fuel bullet per tower; one tower stays one bullet', () => {
    const one = charted([tower({ bay: blocksFor(12) })]);
    if (one?.M?.kind !== 'bullet') throw new Error('bullet');
    expect(one.M.rows).toHaveLength(1);
    expect(one.M.rows[0]!.color).toBe('neutral');
    expect(one.L).toBe(one.M);
    expect(one.F).toBe(one.M);
  });

  it('Full is a timeline of reinforcement and fuel-out clocks when one falls in 7 days', () => {
    const full = charted([
      tower({
        starbaseId: 1,
        bay: blocksFor(20),
        state: 'reinforced',
        reinforcedUntilMs: NOW + 9 * HOUR_MS,
      }),
      tower({ starbaseId: 2, systemId: 200, bay: blocksFor(3) }),
    ])?.F;
    if (full?.kind !== 'timeline') throw new Error('timeline');
    expect(full.lanes.map((lane) => [lane.label, lane.color])).toEqual([
      ['Efa · Caldari Control Tower', 'structureTimer'],
      ['Jita · Caldari Control Tower', 'structureFuel'],
    ]);
    expect(full.summary).toContain('overview.widgets.chart.starbases.timeline.summary');
  });

  it('a tower whose bay could not be read draws no bullet', () => {
    expect(charted([tower({ bay: null })])).toBeUndefined();
  });
});
