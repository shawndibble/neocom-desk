import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/lib/age';
import { afterEach, describe, expect, it } from 'vitest';
import type { BoardExtractionSource, BoardStructureSource } from '@/engine/corp/board';
import type { CorporationIndustryJob } from '@/esi/endpoints';
import type { MoonChunksBoardData, StructuresBoardData } from '../../data/boardData';
import type {
  CorpDeadlinesAllFeed,
  CorpDeadlinesSlice,
  CorpJobsFeed,
  CorpSovereigntyFeed,
  CorpStarbasesFeed,
} from './corpFeeds';
import { chartLayout } from '../charts/sizing';
import { corpDeadlines, corpJobs } from './corpClockModels';
import type { BuildContext, FeedState, Feeds } from './types';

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

const ok = <T>(data: T): FeedState<T> => ({ data, error: false, loading: false });
const loading = <T>(): FeedState<T> => ({ data: null, error: false, loading: true });

function structure(over: Partial<BoardStructureSource> = {}): BoardStructureSource {
  return {
    structureId: 1,
    name: 'Efa - Helios Prime',
    fuelExpiresMs: NOW + 20 * DAY_MS,
    state: 'shield_vulnerable',
    stateTimerEndMs: null,
    unanchorsAtMs: null,
    services: [],
    ...over,
  };
}

const structuresFeed = (list: BoardStructureSource[] | null, needsReauth = false) =>
  ok<StructuresBoardData>({
    structures: list,
    structureCount: list?.length ?? 0,
    needsReauth,
    fetchedAt: new Date(NOW - HOUR_MS),
  });

const moonFeed = (extractions: BoardExtractionSource[] | null, needsReauth = false) =>
  ok<MoonChunksBoardData>({
    chunks: extractions === null ? null : [],
    extractions: extractions ?? undefined,
    needsReauth,
    fetchedAt: new Date(NOW - HOUR_MS),
    loadedAt: NOW,
  });

function job(over: Partial<CorporationIndustryJob> = {}): CorporationIndustryJob {
  return {
    job_id: 1,
    installer_id: 77,
    activity_id: 1,
    blueprint_id: 1,
    blueprint_type_id: 500,
    blueprint_location_id: 1,
    output_location_id: 1,
    facility_id: 1,
    location_id: 1,
    runs: 2,
    start_date: new Date(NOW - 2 * HOUR_MS).toISOString(),
    end_date: new Date(NOW + 2 * HOUR_MS).toISOString(),
    status: 'active',
    product_type_id: 600,
    ...over,
  };
}

const jobsFeed = (jobs: CorporationIndustryJob[], over: Partial<CorpJobsFeed> = {}) =>
  ok<CorpJobsFeed>({
    readable: true,
    needsReauth: false,
    fetchedAt: new Date(NOW - HOUR_MS),
    fromCache: true,
    jobs,
    typeNames: new Map([
      [600, 'Rifter'],
      [601, 'Merlin'],
      [500, 'Rifter Blueprint'],
    ]),
    installerNames: new Map([[77, 'Ada Pilot']]),
    ...over,
  });

const unreadableJobs = (needsReauth = false) =>
  ok<CorpJobsFeed>({
    readable: false,
    needsReauth,
    fetchedAt: null,
    fromCache: false,
    jobs: [],
    typeNames: new Map(),
    installerNames: new Map(),
  });

describe('corpDeadlines', () => {
  it('counts what is due in 24h across all three feeds and names the next one', () => {
    const feeds: Feeds = {
      structures: structuresFeed([
        structure({ fuelExpiresMs: NOW + 5 * HOUR_MS }),
        structure({ structureId: 2, name: 'Efa - Second', fuelExpiresMs: NOW + 10 * DAY_MS }),
      ]),
      moonChunks: moonFeed([
        {
          structureId: 3,
          subject: 'Efa - Moon Drill',
          chunkArrivalMs: NOW + 8 * HOUR_MS,
          naturalDecayMs: NOW + 11 * HOUR_MS,
        },
      ]),
      corpJobs: jobsFeed([
        job({ status: 'ready', end_date: new Date(NOW - HOUR_MS).toISOString() }),
      ]),
    };
    const view = corpDeadlines(feeds, ctx);
    expect(view.number.value).toBe('2');
    expect(view.number.unit).toBe('corp.standing.dueSoon');
    expect(view.number.secondary?.text).toContain('Helios');
    expect(view.number.notes).toEqual(['corp.standing.dueSoonNoneLate']);
    expect(view.table?.rows).toHaveLength(3);
    expect(view.table?.rows[0]?.cells[0]).toContain('Helios');
    expect(view.status.isEmpty).toBe(false);
    expect(view.to).toBeNull();
  });

  it('names the soonest future item as Next, and leaves a decayed chunk out', () => {
    const view = corpDeadlines(
      {
        structures: structuresFeed([
          structure({ name: 'Dry - Athanor', fuelExpiresMs: null }),
          structure({ structureId: 2, name: 'Efa - Second', fuelExpiresMs: NOW + 5 * HOUR_MS }),
        ]),
        moonChunks: moonFeed([
          {
            structureId: 3,
            subject: 'Efa - Moon 2',
            chunkArrivalMs: NOW - 4 * DAY_MS,
            naturalDecayMs: NOW - 3 * DAY_MS,
          },
        ]),
        corpJobs: jobsFeed([]),
      },
      ctx
    );
    expect(view.number.secondary?.text).toContain('Second');
    expect(view.table?.rows.map((row) => row.cells[0])).not.toContain('Moon 2');
  });

  it('adds the starbase fuel and reinforcement clocks, and waits for them while they load', () => {
    const towers = ok<CorpStarbasesFeed>({
      readable: true,
      needsReauth: false,
      fetchedAt: new Date(NOW),
      fromCache: false,
      starbases: [
        {
          starbaseId: 9,
          systemId: 100,
          typeId: 12235,
          state: 'online',
          reinforcedUntilMs: null,
          unanchorsAtMs: null,
          bay: { fuelBlocks: 240, strontium: 400 },
          bayReadAtMs: NOW,
        },
      ],
      typeNames: new Map([[12235, 'Caldari Control Tower']]),
      systemNames: new Map([[100, 'Efa']]),
    });
    const base: Feeds = {
      structures: structuresFeed([]),
      moonChunks: moonFeed([]),
      corpJobs: jobsFeed([]),
    };
    const view = corpDeadlines({ ...base, corpStarbases: towers }, ctx);
    expect(view.number.value).toBe('1');
    expect(view.table?.rows[0]?.cells[0]).toBe('Caldari Control Tower (Efa)');
    expect(view.table?.rows[0]?.cells[1]).toBe('corp.board.detail.fuel');

    const waiting = corpDeadlines({ ...base, corpStarbases: loading<CorpStarbasesFeed>() }, ctx);
    expect(waiting.status.loading).toBe(true);
  });

  it('surfaces a failed starbase read like any other failed feed', () => {
    const base: Feeds = {
      structures: structuresFeed([structure({ fuelExpiresMs: NOW + 5 * HOUR_MS })]),
      moonChunks: moonFeed([]),
      corpJobs: jobsFeed([]),
    };
    const failedTowers: FeedState<CorpStarbasesFeed> = { data: null, error: true, loading: false };
    const partial = corpDeadlines({ ...base, corpStarbases: failedTowers }, ctx);
    expect(partial.number.value).toBe('1');
    expect(partial.status.error).toBe(true);
    const none = corpDeadlines(
      {
        structures: ok({ ...structuresFeed([]).data!, structures: null }),
        moonChunks: ok({ ...moonFeed([]).data!, chunks: null }),
        corpJobs: ok({ ...jobsFeed([]).data!, readable: false }),
        corpStarbases: failedTowers,
      },
      ctx
    );
    expect(none.status.error).toBe(true);
  });

  it('flags any failed feed the same way while still drawing the rest', () => {
    const failed = { data: null, error: true, loading: false };
    const view = corpDeadlines(
      {
        structures: failed as Feeds['structures'],
        moonChunks: moonFeed([
          {
            structureId: 3,
            subject: 'Efa - Moon Drill',
            chunkArrivalMs: NOW + 3 * HOUR_MS,
            naturalDecayMs: NOW + 6 * HOUR_MS,
          },
        ]),
        corpJobs: jobsFeed([]),
      },
      ctx
    );
    expect(view.number.value).toBe('1');
    expect(view.status.error).toBe(true);
  });

  it('carries skyhook raid windows as sovRaid rows with severity from time remaining', () => {
    const hook = (key: string, startMs: number, endMs: number, planetName: string) => ({
      key,
      kind: 'skyhook' as const,
      structureId: 1,
      systemId: 1,
      planetName,
      windowStartMs: startMs,
      windowEndMs: endMs,
      reagents: null,
      state: null,
      hubBay: null,
    });
    const raids = ok<CorpSovereigntyFeed>({
      readable: true,
      needsReauth: false,
      fetchedAt: new Date(NOW),
      fromCache: false,
      rows: [
        hook('skyhook:1', NOW + 2 * HOUR_MS, NOW + 4 * HOUR_MS, 'X-7OMU IV'),
        hook('skyhook:2', NOW + 5 * DAY_MS, NOW + 5 * DAY_MS + HOUR_MS, 'Efa VI'),
      ],
      systemNames: new Map(),
      typeNames: new Map(),
      prices: new Map(),
      jumps: new Map(),
    });
    const view = corpDeadlines(
      {
        structures: structuresFeed([]),
        moonChunks: moonFeed([]),
        corpJobs: jobsFeed([]),
        corpSovereignty: raids,
      },
      ctx
    );
    expect(view.rows.map((r) => [r.title, r.detail, r.tone])).toEqual([
      ['X-7OMU IV', 'corp.board.detail.sovRaid.skyhook.upcoming', 'critical'],
      ['Efa VI', 'corp.board.detail.sovRaid.skyhook.upcoming', 'watch'],
    ]);
    const agenda = view.charts?.M;
    if (agenda?.kind !== 'agenda') throw new Error('expected the agenda');
    expect(agenda.days.flatMap((day) => day.rows.map((row) => row.clock))).toEqual([
      'skyhookRaid',
      'skyhookRaid',
    ]);
  });

  it('is not blocked by a starbase read this Character may not make', () => {
    const feeds: Feeds = {
      structures: structuresFeed([structure({ fuelExpiresMs: NOW + 5 * HOUR_MS })]),
      moonChunks: moonFeed([]),
      corpJobs: jobsFeed([]),
      corpStarbases: ok<CorpStarbasesFeed>({
        readable: false,
        needsReauth: false,
        fetchedAt: null,
        fromCache: false,
        starbases: [],
        typeNames: new Map(),
        systemNames: new Map(),
      }),
    };
    expect(corpDeadlines(feeds, ctx).number.value).toBe('1');
  });

  it('never prints a countdown shorter than the one-hour cache window', () => {
    const feeds: Feeds = {
      structures: structuresFeed([structure({ stateTimerEndMs: NOW + 20 * MINUTE_MS })]),
      moonChunks: moonFeed([]),
      corpJobs: jobsFeed([]),
    };
    const view = corpDeadlines(feeds, ctx);
    const timer = view.table?.rows.find((row) => row.key === 'state:1');
    expect(timer?.cells[2]).toBe('corp.board.underCacheWindow');
    expect(view.number.secondary?.text).toContain('corp.board.underCacheWindow');
  });

  it('draws a ring, an agenda, then a timeline with each clock’s EVE time below it', () => {
    const feeds: Feeds = {
      structures: structuresFeed([
        structure({ fuelExpiresMs: NOW + 5 * HOUR_MS, stateTimerEndMs: NOW + 30 * HOUR_MS }),
      ]),
      moonChunks: moonFeed([]),
      corpJobs: jobsFeed([]),
    };
    const view = corpDeadlines(feeds, { ...ctx, zone: 'UTC' });
    expect([view.charts?.S?.kind, view.charts?.M?.kind, view.charts?.L?.kind]).toEqual([
      'ring',
      'agenda',
      'timeline',
    ]);
    expect(view.besideTables).toBeUndefined();
    const layout = chartLayout(view, 'L', false);
    expect(layout?.placement).toBe('below');
    expect(layout?.table?.columns.map((c) => c.key)).toEqual(['subject', 'what', 'eve', 'when']);
    expect(layout?.table?.rows[0]?.cells[2]).toMatch(/17:00/);
  });

  describe('on the Time format clock', () => {
    const originalTz = process.env.TZ;
    afterEach(() => {
      process.env.TZ = originalTz;
    });

    const feeds = (): Feeds => ({
      structures: structuresFeed([structure({ fuelExpiresMs: NOW + 17 * HOUR_MS })]),
      moonChunks: moonFeed([]),
      corpJobs: jobsFeed([]),
    });
    const days = (zone: 'UTC' | undefined) => {
      const chart = corpDeadlines(feeds(), { ...ctx, zone }).charts?.M;
      if (chart?.kind !== 'agenda') throw new Error('expected the agenda');
      return chart.days.map((day) => day.label);
    };

    it('groups the agenda on the pilot local days by default', () => {
      process.env.TZ = 'America/Los_Angeles';
      expect(days(undefined)).toEqual(['overview.widgets.chart.timeline.today']);
    });

    it('groups the agenda on EVE days when the setting is eve', () => {
      process.env.TZ = 'America/Los_Angeles';
      expect(days('UTC')).toEqual(['overview.widgets.chart.timeline.tomorrow']);
    });
  });

  it('draws what it could read when one feed is unreadable', () => {
    const feeds: Feeds = {
      structures: structuresFeed([structure({ fuelExpiresMs: NOW + 5 * HOUR_MS })]),
      moonChunks: moonFeed(null),
      corpJobs: unreadableJobs(),
    };
    const view = corpDeadlines(feeds, ctx);
    expect(view.number.value).toBe('1');
    expect(view.status.needsPermission).toBe(false);
  });

  it('is loading while a feed loads', () => {
    const feeds: Feeds = {
      structures: structuresFeed([]),
      moonChunks: loading(),
      corpJobs: jobsFeed([]),
    };
    expect(corpDeadlines(feeds, ctx).status).toMatchObject({ loading: true, hasData: false });
  });

  it('asks for a grant when every feed is unreadable and one lapsed', () => {
    const feeds: Feeds = {
      structures: structuresFeed(null, true),
      moonChunks: moonFeed(null),
      corpJobs: unreadableJobs(),
    };
    const view = corpDeadlines(feeds, ctx);
    expect(view.status.needsPermission).toBe(true);
    expect(view.emptyMessage).toBe('overview.board.corpUnreadable');
  });

  it('is empty with the unreadable message when no role covers any feed', () => {
    const feeds: Feeds = {
      structures: structuresFeed(null),
      moonChunks: moonFeed(null),
      corpJobs: unreadableJobs(),
    };
    const view = corpDeadlines(feeds, ctx);
    expect(view.status).toMatchObject({ needsPermission: false, isEmpty: true });
    expect(view.emptyMessage).toBe('overview.board.corpUnreadable');
  });

  it('is empty when everything read fine and nothing has a clock', () => {
    const feeds: Feeds = {
      structures: structuresFeed([]),
      moonChunks: moonFeed([]),
      corpJobs: jobsFeed([]),
    };
    expect(corpDeadlines(feeds, ctx).status.isEmpty).toBe(true);
  });
});

describe('corpDeadlines across corporations (All scope)', () => {
  const allCtx: BuildContext = { ...ctx, scopeAll: true };
  const LABELS = new Map([
    [500, { ticker: 'MAIN', name: 'Main Corporation' }],
    [600, { ticker: 'HOLD', name: 'Holding Corporation' }],
  ]);

  function slice(
    corporationId: number,
    over: Partial<CorpDeadlinesSlice> = {}
  ): CorpDeadlinesSlice {
    return {
      corporationId,
      structures: null,
      moonChunks: null,
      jobs: null,
      starbases: null,
      sovereignty: null,
      failed: false,
      ...over,
    };
  }

  const allFeed = (corporations: CorpDeadlinesSlice[]): Feeds => ({
    corpDeadlinesAll: ok<CorpDeadlinesAllFeed>({ corporations, labels: LABELS }),
  });

  it("ranks both corporations' deadlines together and names each row's corporation", () => {
    const view = corpDeadlines(
      allFeed([
        slice(500, {
          structures: structuresFeed([structure({ fuelExpiresMs: NOW + 9 * HOUR_MS })]).data,
        }),
        slice(600, {
          structures: structuresFeed([
            structure({ structureId: 2, name: 'Amarr - Vault', fuelExpiresMs: NOW + 3 * HOUR_MS }),
          ]).data,
        }),
      ]),
      allCtx
    );
    expect(view.number.value).toBe('2');
    expect(view.table?.columns.map((column) => column.key)).toEqual([
      'subject',
      'corp',
      'what',
      'when',
    ]);
    expect(view.table?.rows.map((row) => row.cells.slice(0, 2))).toEqual([
      ['Vault', { text: 'HOLD', hint: 'Holding Corporation' }],
      ['Helios Prime', { text: 'MAIN', hint: 'Main Corporation' }],
    ]);
    expect(view.rows[0]?.detail).toContain('HOLD');
  });

  it('reads each source only where that corporation can: one with jobs only still lists them', () => {
    const view = corpDeadlines(
      allFeed([
        slice(500, { structures: structuresFeed([structure()]).data }),
        slice(600, {
          moonChunks: moonFeed([
            {
              structureId: 7,
              subject: 'Amarr - Drill',
              chunkArrivalMs: NOW + 2 * HOUR_MS,
              naturalDecayMs: NOW + 5 * HOUR_MS,
            },
          ]).data,
        }),
      ]),
      allCtx
    );
    expect(view.table?.rows[0]?.cells[1]).toEqual({ text: 'HOLD', hint: 'Holding Corporation' });
  });

  it("keeps the other corporation's rows when one corporation's read failed, flagged", () => {
    const view = corpDeadlines(
      allFeed([
        slice(500, { structures: structuresFeed([structure()]).data }),
        slice(600, { failed: true }),
      ]),
      allCtx
    );
    expect(view.table?.rows).toHaveLength(1);
    expect(view.status.error).toBe(true);
    expect(view.table?.columns.map((column) => column.key)).not.toContain('corp');
  });

  it('never reads the header feeds when scoped to All, nor the All feed otherwise', () => {
    const header: Feeds = {
      structures: structuresFeed([structure()]),
      moonChunks: moonFeed([]),
      corpJobs: jobsFeed([]),
    };
    expect(corpDeadlines(header, allCtx).table).toBeUndefined();
    expect(corpDeadlines(allFeed([slice(500)]), ctx).table).toBeUndefined();
  });

  it('offers Retry, not "unreadable", when the only reads that could answer failed', () => {
    const view = corpDeadlines(allFeed([slice(500, { failed: true })]), allCtx);
    expect(view.status.error).toBe(true);
    expect(view.emptyMessage).toBeUndefined();
  });

  it('is loading until the All read lands, and unreadable when no corporation can be read', () => {
    expect(corpDeadlines({ corpDeadlinesAll: loading() }, allCtx).status.loading).toBe(true);
    expect(corpDeadlines(allFeed([]), allCtx).emptyMessage).toBe('overview.board.corpUnreadable');
  });
});

describe('corpJobs', () => {
  const feeds = (): Feeds => ({
    corpJobs: jobsFeed([
      job({ job_id: 1, end_date: new Date(NOW + 5 * HOUR_MS).toISOString() }),
      job({
        job_id: 2,
        product_type_id: 601,
        end_date: new Date(NOW + HOUR_MS).toISOString(),
        start_date: new Date(NOW - HOUR_MS).toISOString(),
      }),
      job({ job_id: 3, status: 'ready', end_date: new Date(NOW - 3 * HOUR_MS).toISOString() }),
      job({ job_id: 4, status: 'delivered' }),
    ]),
  });

  it('never ticks a job down inside the one-hour cache window', () => {
    const view = corpJobs(
      { corpJobs: jobsFeed([job({ end_date: new Date(NOW + 20 * MINUTE_MS).toISOString() })]) },
      ctx
    );
    expect(view.table?.rows[0]?.cells[1]).toMatchObject({ text: 'corp.board.underCacheWindow' });
    expect(view.number.secondary?.text).toContain('corp.board.underCacheWindow');
  });

  it('counts running jobs and flags the ones ready to deliver', () => {
    const view = corpJobs(feeds(), ctx);
    expect(view.number.value).toBe('2');
    expect(view.number.secondary?.text).toBe('overview.widgets.corpJobs.ready{"count":1}');
    expect(view.number.tone).toBe('warning');
  });

  it('names the next job to finish when nothing waits', () => {
    const view = corpJobs(
      { corpJobs: jobsFeed([job({ end_date: new Date(NOW + HOUR_MS).toISOString() })]) },
      ctx
    );
    expect(view.number.secondary?.text).toContain('overview.widgets.corpJobs.next');
    expect(view.number.secondary?.text).toContain('Rifter');
  });

  it('sorts ready first, then soonest end, with product, installer and a progress bar', () => {
    const view = corpJobs(feeds(), ctx);
    expect(view.table?.rows.map((row) => row.key)).toEqual(['3', '2', '1']);
    const merlin = view.table!.rows[1]!;
    expect(merlin.cells[0]).toBe('overview.board.jobSubject{"name":"Merlin","count":2}');
    const ends = merlin.cells[1];
    expect(ends).toMatchObject({ bar: 0.5 });
    expect(view.table!.columns.map((c) => c.key)).toEqual([
      'product',
      'ends',
      'installer',
      'activity',
      'progress',
    ]);
    expect(merlin.cells[2]).toBe('Ada Pilot');
    expect(merlin.cells[4]).toBe('50%');
  });

  it('puts no table under a timeline, only beside a narrow chart, and never the time left it draws', () => {
    const view = corpJobs(feeds(), ctx);
    for (const size of ['L', 'F'] as const) {
      const layout = chartLayout(view, size, false);
      if (layout?.chart.kind === 'timeline') expect(layout.table).toBeNull();
      else
        expect(layout?.table?.columns.map((c) => c.key)).toEqual([
          'product',
          'installer',
          'activity',
          'progress',
        ]);
    }
  });

  it('charts the time left per job', () => {
    const chart = corpJobs(feeds(), ctx).chart;
    expect(chart?.kind).toBe('hbars');
    if (chart?.kind !== 'hbars') return;
    expect(chart.rows).toHaveLength(3);
  });

  it('is empty with no active or ready jobs, and unreadable apart from that', () => {
    expect(
      corpJobs({ corpJobs: jobsFeed([job({ status: 'delivered' })]) }, ctx).status.isEmpty
    ).toBe(true);
    const lapsed = corpJobs({ corpJobs: unreadableJobs(true) }, ctx);
    expect(lapsed.status.needsPermission).toBe(true);
    expect(lapsed.emptyMessage).toBe('overview.board.corpUnreadable');
    expect(corpJobs({ corpJobs: loading() }, ctx).status.loading).toBe(true);
  });
});

describe('corpJobs row detail', () => {
  it('names the product, activity, installer and when it ends', () => {
    const view = corpJobs(
      { corpJobs: jobsFeed([job({ end_date: new Date(NOW + 5 * HOUR_MS).toISOString() })]) },
      ctx
    );
    const detail = view.table!.rows[0]!.detail!;
    const J = 'overview.widgets.corpJobs';
    expect(detail.title).toContain('Rifter');
    expect(detail.facts.map((f) => f.label)).toEqual([
      `${J}.col.activity`,
      `${J}.col.installer`,
      `${J}.col.ends`,
    ]);
    expect(detail.facts[1]!.value).toBe('Ada Pilot');
  });

  it('reads Ready for a finished job', () => {
    const view = corpJobs(
      {
        corpJobs: jobsFeed([
          job({ status: 'ready', end_date: new Date(NOW - HOUR_MS).toISOString() }),
        ]),
      },
      ctx
    );
    const detail = view.table!.rows[0]!.detail!;

    expect(detail.facts[2]!.value).toBe('overview.board.ready');
  });
});

describe('corpJobs per-size charts', () => {
  const at = (hours: number) => new Date(NOW + hours * HOUR_MS).toISOString();
  const zoned = { ...ctx, zone: 'UTC' as const };
  const twoInstallers = (): Feeds => ({
    corpJobs: jobsFeed(
      [
        job({ job_id: 1, installer_id: 77, end_date: at(5) }),
        job({ job_id: 2, installer_id: 77, activity_id: 4, end_date: at(30) }),
        job({ job_id: 3, installer_id: 88, status: 'ready', end_date: at(-3) }),
      ],
      {
        installerNames: new Map([
          [77, 'Ada Pilot'],
          [88, 'Bo Builder'],
        ]),
      }
    ),
  });

  it('stacks running against ready jobs at Small, a true part of the whole', () => {
    const small = corpJobs(twoInstallers(), zoned).charts?.S;
    if (small?.kind !== 'stack') throw new Error('stack');
    expect(small.parts.map((part) => [part.key, part.value, part.color])).toEqual([
      ['running', 2, 'accent'],
      ['ready', 1, 'warning'],
    ]);
    expect(small.summary).toContain('"count":3');
  });

  it('draws progress bars ready-first at Medium', () => {
    const medium = corpJobs(twoInstallers(), zoned).charts?.M;
    if (medium?.kind !== 'hbars') throw new Error('hbars');
    expect(medium.rows.map((row) => [row.key, row.share])).toEqual([
      ['3', 1],
      ['1', 2 / 7],
      ['2', 2 / 32],
    ]);
  });

  it('draws a lane per installer at Large, ready jobs first, counts beside each', () => {
    const large = corpJobs(twoInstallers(), zoned).charts?.L;
    if (large?.kind !== 'timeline') throw new Error('timeline');
    expect(large.lanes.map((lane) => [lane.label, lane.detail])).toEqual([
      ['Bo Builder', 'overview.widgets.corpJobs.chart.lanes.ready{"count":1}'],
      ['Ada Pilot', 'overview.widgets.corpJobs.chart.lanes.running{"count":2}'],
    ]);
    expect(large.note).toBe('overview.widgets.corpJobs.chart.lanes.note');
  });

  it('says how many of an installer’s jobs are ready when some still run', () => {
    const feeds = twoInstallers();
    const data = feeds.corpJobs!.data!;
    const mixed = {
      corpJobs: {
        ...feeds.corpJobs!,
        data: {
          ...data,
          jobs: [...data.jobs, job({ job_id: 9, installer_id: 77, end_date: at(-1) })],
        },
      },
    };
    const large = corpJobs(mixed, zoned).charts?.L;
    if (large?.kind !== 'timeline') throw new Error('timeline');
    expect(large.lanes.find((lane) => lane.label === 'Ada Pilot')?.detail).toBe(
      'overview.widgets.corpJobs.chart.lanes.readyOf{"ready":1,"count":3}'
    );
  });

  it('splits each running installer into its busy slot pools at Full', () => {
    const full = corpJobs(twoInstallers(), zoned).charts?.F;
    if (full?.kind !== 'timeline') throw new Error('timeline');
    const ada = full.lanes.find((lane) => lane.label === 'Ada Pilot')!;
    expect([ada.detail, ...(ada.tracks ?? []).map((track) => track.detail)]).toEqual([
      'overview.widgets.corpJobs.chart.lanes.pool{"pool":"overview.widgets.industry.col.manufacturing","count":1}',
      'overview.widgets.corpJobs.chart.lanes.pool{"pool":"overview.widgets.industry.col.science","count":1}',
    ]);
    const bo = full.lanes.find((lane) => lane.label === 'Bo Builder')!;
    expect(bo.tracks).toBeUndefined();
  });

  it('draws the jobs’ own pool and activity lanes with one installer, never a one-lane roster', () => {
    const view = corpJobs(
      { corpJobs: jobsFeed([job({ job_id: 1 }), job({ job_id: 2, activity_id: 4 })]) },
      zoned
    );
    const large = view.charts?.L;
    if (large?.kind !== 'timeline') throw new Error('timeline');
    expect(large.lanes.map((lane) => lane.key)).toEqual(['manufacturing', 'science']);
    expect(large.note).toBe('overview.widgets.industry.chart.pool.noteNoSlots');
    const full = view.charts?.F;
    if (full?.kind !== 'timeline') throw new Error('timeline');
    expect(full.lanes.map((lane) => lane.key)).toEqual(['activity:1', 'activity:4']);
  });

  it('draws no per-size charts with no jobs', () => {
    expect(corpJobs({ corpJobs: jobsFeed([]) }, zoned).charts).toBeUndefined();
  });
});
