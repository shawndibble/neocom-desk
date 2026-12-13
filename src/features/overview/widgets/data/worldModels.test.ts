import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/lib/age';
import { beforeAll, describe, expect, it } from 'vitest';
import type { BoardExtractionSource, BoardStructureSource } from '@/engine/corp/board';
import { toMoonChunkSources } from '@/features/character/calendarBoardSources';
import { visibleColumns } from '../tableModel';
import {
  buildView,
  feedsFor,
  feedsOf,
  kindHasAllFeeds,
  allKindIds,
  ensureBuilders,
} from './models';
import { elapsedShare } from './industryModels';
import { FUEL_BAR_HORIZON_MS } from './structureModels';
import { shortStructureName } from '@/features/corp/structures/structureRows';
import type { BuildContext, FeedState, Feeds, KindView, TableCell } from './types';

beforeAll(() => ensureBuilders(allKindIds()));

const NOW = Date.parse('2026-10-11T12:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;

const ctx = (patch: Partial<BuildContext> = {}): BuildContext => ({
  t,
  now: NOW,
  activeCharacterId: 91,
  scopeAll: false,
  notTrainingAlert: false,
  range: 30,
  ...patch,
});

const ok = <T>(data: T): FeedState<T> => ({ data, error: false, loading: false });
const text = (cell: TableCell | undefined) => (typeof cell === 'string' ? cell : cell?.text);
const column = (view: KindView, key: string) => view.table!.columns.findIndex((c) => c.key === key);

describe('elapsedShare', () => {
  it('is how far along a span the clock is, clamped, and null for a span that is not one', () => {
    expect(elapsedShare(0, 100, 25)).toBe(0.25);
    expect(elapsedShare(0, 100, 500)).toBe(1);
    expect(elapsedShare(0, 100, -5)).toBe(0);
    expect(elapsedShare(Number.NaN, 100, 5)).toBeNull();
    expect(elapsedShare(100, 100, 5)).toBeNull();
  });
});

describe('industry', () => {
  const job = (id: number, endOffset: number, durationH: number, over: object = {}) => ({
    job_id: id,
    activity_id: 1,
    runs: id,
    blueprint_type_id: 5,
    product_type_id: 6,
    station_id: 60003760,
    start_date: iso(NOW + endOffset - durationH * HOUR_MS),
    end_date: iso(NOW + endOffset),
    status: 'active',
    ...over,
  });
  const feeds = (jobs: object[], locationNames?: Map<number, string>): Feeds => ({
    industry: ok({
      jobs,
      productNames: new Map(
        jobs.map((j) => [
          (j as { job_id: number }).job_id,
          `Item ${(j as { job_id: number }).job_id}`,
        ])
      ),
      locationNames,
      needsReauth: false,
      fetchedAt: new Date(NOW),
    }) as never,
  });
  const jobs = () => [
    job(1, 4 * HOUR_MS, 8),
    job(2, -25 * MINUTE_MS, 10),
    job(3, -3 * HOUR_MS, 6),
    job(4, 90 * MINUTE_MS, 3),
  ];

  it('is a record per job: finished ones first (oldest first), then the soonest to finish', () => {
    const view = buildView('industry', feeds(jobs()), ctx());
    expect(view.table!.rows.map((r) => r.key)).toEqual(['3', '2', '4', '1']);
    expect(view.rows.map((r) => r.key)).toEqual(['3', '2', '4', '1']);
  });

  it('puts the job, then Ends in, then Done first so a Small tile keeps job and clock', () => {
    const view = buildView('industry', feeds(jobs()), ctx());
    const small = visibleColumns(view.table!.columns, 'S').map((c) => c.key);
    expect(small).toEqual(['job', 'ends']);
    const medium = visibleColumns(view.table!.columns, 'M').map((c) => c.key);
    expect(medium).toEqual(['job', 'ends', 'progress', 'activity']);
  });

  it('says Ready for a finished job and a share done for a running one', () => {
    const view = buildView('industry', feeds(jobs()), ctx());
    const [ready, , running] = view.table!.rows;
    expect(text(ready!.cells[column(view, 'ends')])).toBe('overview.board.ready');
    expect(text(ready!.cells[column(view, 'progress')])).toBe('100%');
    expect(ready!.tone).toBe('warning');
    expect(text(running!.cells[column(view, 'progress')])).toBe('50%');
  });

  it('adds a Location column only when a name resolved', () => {
    const without = buildView('industry', feeds(jobs()), ctx());
    expect(without.table!.columns.map((c) => c.key)).not.toContain('location');
    const withNames = buildView('industry', feeds(jobs(), new Map([[60003760, 'Jita IV']])), ctx());
    const at = column(withNames, 'location');
    expect(at).toBeGreaterThan(0);
    expect(text(withNames.table!.rows[0]!.cells[at])).toBe('Jita IV');
  });

  it('charts jobs on a time axis holding now, a finished one in the ready colour', () => {
    const view = buildView('industry', feeds(jobs()), ctx());
    if (view.chart?.kind !== 'gantt') throw new Error('gantt');
    expect(view.chart.rows.map((r) => r.key)).toEqual(['3', '2', '4', '1']);
    expect(view.chart.rows[0]).toMatchObject({ color: 'warning', text: 'overview.board.ready' });
    expect(view.chart.rows[2]).toMatchObject({ color: 'accent' });
    expect(view.chart.axis).toEqual({
      from: NOW - 10 * HOUR_MS - 25 * MINUTE_MS,
      to: NOW + 4 * HOUR_MS,
      now: NOW,
    });
    expect(view.chart.summary).toContain('widgetCharts.common.industry.ganttJob');
  });

  it('keeps one progress bar per job as the Small fallback', () => {
    const view = buildView('industry', feeds(jobs()), ctx());
    if (view.chart?.kind !== 'gantt') throw new Error('gantt');
    const { fallback } = view.chart;
    expect(fallback.rows.map((r) => r.key)).toEqual(['3', '2', '4', '1']);
    expect(fallback.rows[0]).toMatchObject({ share: 1, color: 'warning' });
    expect(fallback.rows[2]!.share).toBeCloseTo(0.5);
  });

  it('draws Done as a bar of the job elapsed share, the text stating the same percent', () => {
    const view = buildView('industry', feeds(jobs()), ctx());
    const col = column(view, 'progress');
    const byKey = Object.fromEntries(view.table!.rows.map((r) => [r.key, r.cells[col]]));
    expect(byKey['4']).toMatchObject({ text: '50%', bar: 0.5 });
    expect(byKey['3']).toMatchObject({ text: '100%', bar: 1 });
  });

  it('keeps the headline a count and the next clock as the fact it lacks', () => {
    const view = buildView('industry', feeds(jobs()), ctx());
    expect(view.number.value).toBe('2');
    expect(view.number.secondary?.text).toContain('overview.widgets.industry.next');
  });
});

describe('planetary', () => {
  const colony = (planetId: number, name: string, expiryMs: number | null, programCount = 2) => ({
    planetId,
    name,
    status: { idle: false, soonestExpiryMs: expiryMs },
    programCount,
  });
  const batch = (
    kind: 'running' | 'expired' | 'idle',
    severity: 'clear' | 'warning' | 'critical' | 'watch',
    colonies: ReturnType<typeof colony>[]
  ) => ({ kind, severity, expiryMs: colonies[0]?.status.soonestExpiryMs ?? null, colonies });
  const feeds = (batches: ReturnType<typeof batch>[]): Feeds => ({
    planetary: ok({
      batches,
      colonyCount: batches.reduce((n, b) => n + b.colonies.length, 0),
      programCount: 0,
      needsReauth: false,
      fetchedAt: new Date(NOW),
      loadedAt: NOW,
    }) as never,
  });
  const soon = NOW + 2 * HOUR_MS;
  const later = NOW + 30 * HOUR_MS;
  const base = () => [
    batch('running', 'warning', [colony(1, 'Efa I', soon), colony(2, 'Efa III', soon + MINUTE_MS)]),
    batch('running', 'clear', [colony(3, 'Efa IX', later)]),
    batch('idle', 'watch', [colony(4, 'Efa XI', null, 0)]),
  ];

  it('leads with the first expiry and says how many colonies end together', () => {
    const view = buildView('planetary', feeds(base()), ctx());
    expect(view.number.value).toBe('2h 0m');
    expect(view.number.unit).toBe('overview.widgets.planetary.untilNext');
    expect(view.number.secondary?.text).toContain('overview.widgets.planetary.together');
    expect(view.number.secondary?.text).toContain('"count":2');
    expect(view.number.secondary?.text).toContain('"total":4');
  });

  it('flattens the batches to a row per colony, soonest first, idle last', () => {
    const view = buildView('planetary', feeds(base()), ctx());
    expect(view.table!.rows.map((r) => r.key)).toEqual(['1', '2', '3', '4']);
    expect(text(view.table!.rows[0]!.cells[column(view, 'programs')])).toBe('2');
    expect(text(view.table!.rows[3]!.cells[column(view, 'ends')])).toBe('—');
    expect(visibleColumns(view.table!.columns, 'S').map((c) => c.key)).toEqual(['colony', 'ends']);
  });

  it('sends each colony row to its row on the Colonies tab', () => {
    const view = buildView('planetary', feeds(base()), ctx());
    expect(view.table!.rows.map((r) => r.to)).toEqual([
      '/planetary-industry/colonies?highlight=1',
      '/planetary-industry/colonies?highlight=2',
      '/planetary-industry/colonies?highlight=3',
      '/planetary-industry/colonies?highlight=4',
    ]);
  });

  it('charts each colony on its own bar, short-fused ones in warning colour, idle with an empty bar', () => {
    const view = buildView('planetary', feeds(base()), ctx());
    if (view.chart?.kind !== 'hbars') throw new Error('hbars');
    expect(view.chart.rows.map((r) => r.label)).toEqual(['Efa I', 'Efa III', 'Efa IX', 'Efa XI']);
    expect(view.chart.rows.map((r) => r.color)).toEqual([
      'warning',
      'warning',
      'accent',
      undefined,
    ]);
    expect(view.chart.rows[3]).toMatchObject({ share: 0 });
  });

  it('keeps the chart when every colony has stopped, as empty bars saying so', () => {
    const view = buildView(
      'planetary',
      feeds([batch('expired', 'critical', [colony(5, 'Efa V', NOW - HOUR_MS)])]),
      ctx()
    );
    if (view.chart?.kind !== 'hbars') throw new Error('hbars');
    expect(view.chart.rows).toEqual([
      expect.objectContaining({
        label: 'Efa V',
        share: 0,
        color: 'warning',
        text: 'overview.widgets.planetary.state.stopped',
      }),
    ]);
  });

  it('names what has stopped before anything else, and leads with the count when nothing runs', () => {
    const stopped = buildView(
      'planetary',
      feeds([batch('expired', 'critical', [colony(5, 'Efa V', NOW - HOUR_MS)]), ...base()]),
      ctx()
    );
    expect(stopped.number.secondary).toMatchObject({ tone: 'bad' });
    expect(stopped.number.secondary?.text).toContain('overview.widgets.planetary.stopped');
    const none = buildView(
      'planetary',
      feeds([batch('expired', 'critical', [colony(5, 'Efa V', NOW - HOUR_MS)])]),
      ctx()
    );
    expect(none.number.value).toBe('1');
    expect(none.number.unit).toBe('overview.widgets.planetary.stoppedUnit');
  });
});

describe('structures', () => {
  const source = (
    id: number,
    name: string,
    over: Partial<BoardStructureSource> = {}
  ): BoardStructureSource => ({
    structureId: id,
    name,
    fuelExpiresMs: NOW + 20 * DAY_MS,
    state: 'shield_vulnerable',
    stateTimerEndMs: null,
    unanchorsAtMs: null,
    services: [],
    ...over,
  });
  const feeds = (structures: BoardStructureSource[]): Feeds => ({
    structures: ok({
      structures,
      structureCount: structures.length,
      needsReauth: false,
      fetchedAt: new Date(NOW),
    }),
  });
  const fleet = () => [
    source(1, 'Efa - Helios Prime'),
    source(2, 'Efa - Lowfuel Keepstar', { fuelExpiresMs: NOW + 2 * DAY_MS }),
    source(3, 'Efa - Offline Athanor', { services: [{ name: 'Reprocessing', state: 'offline' }] }),
  ];

  it('reads the merged all-corporations feed when scoped to All characters, and only then', () => {
    const merged: Feeds = {
      structuresAll: ok({
        structures: fleet(),
        structureCount: 3,
        needsReauth: false,
        fetchedAt: new Date(NOW),
      }),
    };
    expect(buildView('structures', merged, ctx({ scopeAll: true })).table!.rows).toHaveLength(3);
    expect(buildView('structures', merged, ctx()).table).toBeUndefined();
    expect(kindHasAllFeeds('structures')).toBe(true);
    expect(kindHasAllFeeds('sp')).toBe(false);
    expect(feedsOf('structures')).toEqual(['structures', 'corpStarbases']);
    expect(feedsOf('structures', undefined, true)).toEqual(['structuresAll', 'corpStarbasesAll']);
    expect(feedsFor([{ kind: 'structures', scope: 'all' }])).toEqual([
      'structuresAll',
      'corpStarbasesAll',
    ]);
    expect(feedsFor([{ kind: 'structures', scope: 'header' }])).toEqual([
      'structures',
      'corpStarbases',
    ]);
    expect(feedsFor([{ kind: 'sp', scope: 'all' }]).sort()).toEqual([...feedsOf('sp')!].sort());
  });

  it("names each structure's corporation when the All read spans several, and not for one", () => {
    const [a, b] = fleet();
    const read = (corporations: Map<number, { ticker: string; name: string }>) =>
      buildView(
        'structures',
        {
          structuresAll: ok({
            structures: [
              { ...a!, corporationId: 500 },
              { ...b!, corporationId: 600 },
            ],
            structureCount: 2,
            needsReauth: false,
            fetchedAt: new Date(NOW),
            corporations,
          }),
        },
        ctx({ scopeAll: true })
      ).table!;
    const two = read(
      new Map([
        [500, { ticker: 'MAIN', name: 'Main Corporation' }],
        [600, { ticker: 'HOLD', name: 'Holding Corporation' }],
      ])
    );
    expect(two.columns.map((column) => column.key)).toContain('corp');
    expect(two.rows.map((row) => row.cells[1])).toEqual(
      expect.arrayContaining([
        { text: 'MAIN', hint: 'Main Corporation' },
        { text: 'HOLD', hint: 'Holding Corporation' },
      ])
    );
    const one = read(new Map([[500, { ticker: 'MAIN', name: 'Main Corporation' }]]));
    expect(one.columns.map((column) => column.key)).not.toContain('corp');
  });

  it('links its header and each row to the Structures page', () => {
    const view = buildView('structures', feeds(fleet()), ctx());
    expect(view.to).toBe('/corp/structures');
    expect(view.table!.rows.map((row) => row.to).sort()).toEqual([
      '/corp/structures?structure=1',
      '/corp/structures?structure=2',
      '/corp/structures?structure=3',
    ]);
  });

  it('shortens a structure name by the system prefix', () => {
    expect(shortStructureName('Efa - Helios Prime')).toBe('Helios Prime');
    expect(shortStructureName('Helios')).toBe('Helios');
    expect(shortStructureName('A - ')).toBe('A - ');
  });

  it('lists every structure, healthy ones too, the worst first', () => {
    const view = buildView('structures', feeds(fleet()), ctx());
    expect(view.table!.rows).toHaveLength(3);
    expect(view.table!.rows.map((r) => text(r.cells[0]))).toContain('Helios Prime');
    const states = Object.fromEntries(
      view.table!.rows.map((r) => [text(r.cells[0]), text(r.cells[column(view, 'state')])])
    );
    expect(states['Helios Prime']).toBe('overview.widgets.structures.state.ok');
    expect(states['Lowfuel Keepstar']).toBe('overview.widgets.structures.state.lowFuel');
    expect(states['Offline Athanor']).toBe('overview.widgets.structures.state.offline');
    expect(view.table!.rows.at(-1)!.key).toBe('1');
  });

  it('draws Fuel left as a bar against the 30-day horizon, and no bar for a dry or stale clock', () => {
    const view = buildView(
      'structures',
      feeds([
        source(1, 'Efa - Full', { fuelExpiresMs: NOW + 15 * DAY_MS }),
        source(2, 'Efa - Dry', { fuelExpiresMs: null }),
      ]),
      ctx()
    );
    const col = column(view, 'fuel');
    const byName = Object.fromEntries(
      view.table!.rows.map((r) => [text(r.cells[0]), r.cells[col]])
    );
    expect(byName['Full']).toMatchObject({ bar: 15 / 30 });
    expect(FUEL_BAR_HORIZON_MS).toBe(30 * DAY_MS);
    expect(typeof byName['Dry']).toBe('string');
  });

  it('charts fuel with short names', () => {
    const view = buildView('structures', feeds(fleet()), ctx());
    if (view.chart?.kind !== 'hbars') throw new Error('hbars');
    expect(view.chart.rows.map((r) => r.label)).toContain('Lowfuel Keepstar');
  });

  it('names the structure with the least fuel when no timer runs', () => {
    const view = buildView('structures', feeds(fleet()), ctx());
    expect(view.number.secondary?.text).toBe('Lowfuel Keepstar');
  });

  describe('Show: Problems only', () => {
    const problems = ctx({ show: 'problems' });
    const troubled = () => [
      ...fleet(),
      source(4, 'Efa - Reinforced Fortizar', { stateTimerEndMs: NOW + 2 * HOUR_MS }),
      source(5, 'Efa - Watch Raitaru', { fuelExpiresMs: NOW + 5 * DAY_MS }),
    ];

    it('lists only structures with a timer, low fuel or an offline service', () => {
      const view = buildView('structures', feeds(troubled()), problems);
      expect(view.table!.rows.map((r) => text(r.cells[0])).sort()).toEqual([
        'Lowfuel Keepstar',
        'Offline Athanor',
        'Reinforced Fortizar',
      ]);
      expect(view.rows.map((r) => r.title)).not.toContain('Efa - Watch Raitaru');
    });

    it('charts the fuel of those structures only', () => {
      const view = buildView('structures', feeds(troubled()), problems);
      if (view.chart?.kind !== 'hbars') throw new Error('hbars');
      expect(view.chart.rows.map((r) => r.label).sort()).toEqual([
        'Lowfuel Keepstar',
        'Offline Athanor',
        'Reinforced Fortizar',
      ]);
    });

    it('counts the structures that need attention and names the worst', () => {
      const view = buildView('structures', feeds(troubled()), problems);
      expect(view.number.value).toBe('3');
      expect(view.number.unit).toBe('overview.widgets.structures.needAttention{"count":3}');
      expect(view.number.secondary?.text).toBe('Reinforced Fortizar');
      expect(view.number.tone).toBe('critical');
    });

    it('reads as good news when nothing needs attention', () => {
      const view = buildView('structures', feeds([source(1, 'Efa - Helios Prime')]), problems);
      expect(view.status.isEmpty).toBe(true);
      expect(view.emptyHealthy).toBe(true);
      expect(view.emptyMessage).toBe('overview.widgets.structures.noProblems');
    });

    it('takes its deadline and summary from the structures it lists, not hidden ones', () => {
      const fleet = feeds([
        source(1, 'Efa - Watch Raitaru', {
          fuelExpiresMs: NOW + 5 * DAY_MS,
          unanchorsAtMs: NOW + 4 * DAY_MS,
        }),
        source(2, 'Efa - Offline Athanor', {
          services: [{ name: 'Reprocessing', state: 'offline' }],
        }),
      ]);
      const everything = buildView('structures', fleet, ctx());
      expect(everything.deadlines[0].note).toContain('Efa - Watch Raitaru');
      expect(everything.summary).toContain('structuresTimers');

      const view = buildView('structures', fleet, problems);
      expect(view.deadlines).toHaveLength(1);
      expect(view.deadlines[0].note).toContain('Efa - Offline Athanor');
      expect(view.summary).toBe('overview.board.structuresOffline{"count":1}');
    });

    it('lists every structure under the default', () => {
      const view = buildView('structures', feeds(troubled()), ctx({ show: 'all' }));
      expect(view.table!.rows).toHaveLength(5);
    });
  });
});

describe('moonChunks', () => {
  const drill = (structureId: number, arrivalMs: number): BoardExtractionSource => ({
    structureId,
    subject: 'Efa Moon Drill',
    chunkArrivalMs: arrivalMs,
    naturalDecayMs: arrivalMs + 3 * HOUR_MS,
  });
  const read = (extractions: BoardExtractionSource[]) => ({
    chunks: toMoonChunkSources(extractions, NOW),
    extractions,
    needsReauth: false,
    fetchedAt: new Date(NOW),
    loadedAt: NOW,
  });
  const feeds = (extractions: BoardExtractionSource[]): Feeds => ({
    moonChunks: ok(read(extractions)) as never,
  });
  const LAPSED = NOW - 4 * DAY_MS;

  it('tells two chunks on one refinery apart by event and clock', () => {
    const view = buildView(
      'moonChunks',
      feeds([drill(1, NOW + DAY_MS), drill(1, NOW + 3 * DAY_MS)]),
      ctx()
    );
    const inAt = column(view, 'in');
    expect(view.table!.rows.map((r) => text(r.cells[inAt]))).toEqual(['1d 0h', '3d 0h']);
    expect(visibleColumns(view.table!.columns, 'S').map((c) => c.key)).toEqual(['drill', 'in']);
  });

  it('shows the drill and the queue behind it as the fact the countdown lacks', () => {
    const view = buildView(
      'moonChunks',
      feeds([drill(1, NOW + DAY_MS), drill(2, NOW + 3 * DAY_MS)]),
      ctx()
    );
    expect(view.number.secondary?.text).toContain('overview.widgets.moonChunks.queued');
    expect(view.number.secondary?.text).toContain('"count":2');
  });

  it('drops a drill whose belt has expired so rows and Due soon agree', () => {
    const view = buildView('moonChunks', feeds([drill(1, LAPSED), drill(2, NOW + DAY_MS)]), ctx());
    expect(view.table!.rows).toHaveLength(1);
    expect(view.rows).toHaveLength(1);
    expect(view.number.secondary?.text).not.toContain('queued');
  });

  it('keeps no warning tone when every belt has expired and no row is left', () => {
    const view = buildView('moonChunks', feeds([drill(1, LAPSED)]), ctx());
    expect(view.table!.rows).toHaveLength(0);
    expect(view.number.tone).toBe('clear');
  });

  it('lists a belt minable past its auto-fracture until it expires, not until the auto-fracture', () => {
    const fractured = { ...drill(1, NOW - 20 * HOUR_MS), expiryHours: 24 };
    const mined = { ...drill(2, NOW - 20 * HOUR_MS), fullyMinedMs: NOW - HOUR_MS };
    const view = buildView('moonChunks', feeds([fractured, mined, drill(3, NOW - HOUR_MS)]), ctx());
    const inAt = column(view, 'in');
    const eventAt = column(view, 'event');
    expect(view.table!.rows.map((r) => [text(r.cells[inAt]), r.cells[eventAt], r.tone])).toEqual([
      ['7h 0m', 'overview.widgets.moonChunks.event.expires', 'clear'],
      ['2d 2h', 'overview.widgets.moonChunks.event.expires', 'warning'],
    ]);
    expect(view.number.value).toBe('2');
  });

  it('reads its headline, tone, Due soon and summary off the same belts as its rows', () => {
    const fractured = { ...drill(1, NOW - 20 * HOUR_MS), expiryHours: 24 };
    const view = buildView('moonChunks', feeds([fractured, drill(2, NOW + 3 * DAY_MS)]), ctx());
    expect(view.rows.map((row) => row.tone)).toEqual(['clear', 'clear']);
    expect(view.number).toMatchObject({
      value: '1',
      unit: 'overview.widgets.moonChunks.minable{"count":1}',
      tone: 'clear',
    });
    expect(view.deadlines).toEqual([
      expect.objectContaining({
        at: NOW + 7 * HOUR_MS,
        note: expect.stringContaining('overview.board.chunkDeadline.expires'),
        severity: 'clear',
      }),
    ]);
    expect(view.summary).toContain('overview.board.moonBeltsMinable');
  });

  it('counts down to the next chunk when no belt is minable, warning while one is Ready', () => {
    const later = buildView('moonChunks', feeds([drill(1, NOW + 3 * DAY_MS)]), ctx());
    expect(later.number).toMatchObject({ value: '3d 0h', tone: 'clear' });
    expect(later.summary).toContain('overview.board.moonChunksNext');
    const ready = buildView('moonChunks', feeds([drill(1, NOW - HOUR_MS)]), ctx());
    expect(ready.number).toMatchObject({ value: '1', tone: 'warning' });
    expect(ready.deadlines[0]).toMatchObject({ severity: 'warning' });
  });

  it('marks a drill its book shares, or whose moon owner opted out, and leaves the rest bare', () => {
    const view = buildView(
      'moonChunks',
      {
        moonChunks: ok({
          ...read([drill(1, NOW + DAY_MS), drill(2, NOW + 2 * DAY_MS), drill(3, NOW + 3 * DAY_MS)]),
          shareMarks: {
            '1': { kind: 'shared', audiences: [{ kind: 'corp' }] },
            '2': { kind: 'opted-out' },
          },
        }) as never,
      },
      ctx()
    );
    expect(view.table!.rows.map((r) => r.cells[0])).toEqual([
      {
        text: 'Efa Moon Drill',
        share: { label: expect.stringContaining('sharing.mark.shared'), off: false },
      },
      {
        text: 'Efa Moon Drill',
        share: { label: expect.stringContaining('sharing.ownerOptedOut'), off: true },
      },
      'Efa Moon Drill',
    ]);
  });
});

describe('incursions', () => {
  const row = (
    constellationId: number,
    stagingSystemId: number,
    jumps: number | null,
    over = {}
  ) => ({
    constellationId,
    stagingSystemId,
    state: 'established' as const,
    influence: 0.62,
    hasBoss: true,
    systemCount: 3,
    jumps,
    ...over,
  });
  const feeds = (rows: object[], jumpsStatus = 'ready'): Feeds => ({
    incursions: ok({
      status: 'ready',
      rows,
      jumpsStatus,
      systemNames: new Map([
        [100, 'Perimeter'],
        [200, 'Otela'],
      ]),
      constellationNames: new Map([[1, 'Kimotoro']]),
    }) as never,
  });

  it('leads with the jumps to the nearest and names it with the active count', () => {
    const view = buildView('incursions', feeds([row(1, 100, 1), row(2, 200, 6)]), ctx());
    expect(view.number.value).toBe('1');
    expect(view.number.unit).toContain('overview.widgets.incursions.jumpsAway');
    expect(view.number.secondary?.text).toContain('Perimeter');
    expect(view.number.secondary?.text).toContain('"count":2');
  });

  it('falls back to the active count with no origin to count from', () => {
    const view = buildView('incursions', feeds([row(1, 100, null)], 'no-origin'), ctx());
    expect(view.number.value).toBe('1');
    expect(view.number.unit).toBe('overview.widgets.incursions.unit');
    expect(view.number.secondary).toBeUndefined();
  });

  it('has system, jumps, state with a boss marker, and influence', () => {
    const view = buildView('incursions', feeds([row(1, 100, 1)]), ctx());
    const cells = view.table!.rows[0]!.cells.map(text);
    expect(cells[0]).toBe('Perimeter');
    expect(cells[column(view, 'influence')]).toBe('62%');
    expect(cells[column(view, 'state')]).toContain('withBoss');
    expect(visibleColumns(view.table!.columns, 'S').map((c) => c.key)).toEqual(['system', 'jumps']);
  });

  it('drops influence and constellation on a narrow box so the system name keeps its width', () => {
    const view = buildView('incursions', feeds([row(1, 100, 1)]), ctx());
    expect(view.table!.columns.filter((c) => c.hideNarrow).map((c) => c.key)).toEqual([
      'influence',
      'constellation',
    ]);
  });
});

describe('profit (world)', () => {
  const run = (id: string, ago: number, profit: number, productTypeID = 1, quantity = 4) => ({
    runId: id,
    productTypeID,
    quantity,
    loggedAt: NOW - ago,
    profit,
    status: 'closed' as const,
  });
  const feeds = (runs: ReturnType<typeof run>[]): Feeds => ({
    profit: ok({ runs, names: new Map([[1, 'Raven']]) }),
  });

  it('compares with the window before and says whether it is up or down', () => {
    const view = buildView(
      'profit',
      feeds([run('a', DAY_MS, 300), run('b', 40 * DAY_MS, 100)]),
      ctx({ range: 30 })
    );
    expect(view.number.secondary).toMatchObject({ direction: 'up', tone: 'good' });
    expect(view.number.secondary?.text).toContain('"count":30');
    const down = buildView(
      'profit',
      feeds([run('a', DAY_MS, 50), run('b', 40 * DAY_MS, 100)]),
      ctx({ range: 30 })
    );
    expect(down.number.secondary).toMatchObject({ direction: 'down', tone: 'bad' });
  });

  it('claims no change against a window with no runs', () => {
    const view = buildView('profit', feeds([run('a', DAY_MS, 300)]), ctx({ range: 30 }));
    expect(view.number.secondary).toBeUndefined();
  });

  it('has per-unit profit and draws a loss below the axis', () => {
    const view = buildView(
      'profit',
      feeds([run('a', DAY_MS, 400, 1, 4), run('b', 10 * DAY_MS, -100, 1, 1)]),
      ctx({ range: 30 })
    );
    const row = view.table!.rows[0]!;
    expect(row.cells[column(view, 'built')]).toBe('5');
    expect(text(row.cells[column(view, 'perUnit')])).toBe('+60');
    expect(row.cells[column(view, 'perUnit')]).toMatchObject({ tone: 'good' });
    const loss = buildView('profit', feeds([run('c', DAY_MS, -100, 1, 2)]), ctx({ range: 30 }));
    expect(loss.table!.rows[0]!.cells[column(loss, 'perUnit')]).toMatchObject({
      text: '-50',
      tone: 'bad',
    });
    if (view.chart?.kind !== 'bars') throw new Error('bars');
    expect(view.chart.values.some((v) => v < 0)).toBe(true);
  });
});

describe('miningYield (world)', () => {
  const data = (ores: { typeId: number; isk: number; units?: number }[]) =>
    ok({
      rows: [
        { characterId: 91, date: '2026-10-11', isk: ores.reduce((s, o) => s + o.isk, 0), ores },
      ],
      typeNames: new Map([
        [1, 'Veldspar'],
        [2, 'Scordite'],
      ]),
      characterNames: new Map(),
      trackedIds: [91],
      reauthIds: [],
      oldestSaved: '2026-10-01',
      fetchedAt: new Date(NOW),
    });

  it('draws the average as a reference line on the bars', () => {
    const view = buildView(
      'miningYield',
      { miningYield: data([{ typeId: 1, isk: 700 }]) },
      ctx({ range: 7 })
    );
    if (view.chart?.kind !== 'bars') throw new Error('bars');
    expect(view.chart.ref?.value).toBe(100);
  });

  it('has an ISK and share column, and Units only when the ledger carried them', () => {
    const without = buildView(
      'miningYield',
      { miningYield: data([{ typeId: 1, isk: 700 }]) },
      ctx({ range: 7 })
    );
    expect(without.table!.columns.map((c) => c.key)).toEqual(['ore', 'isk', 'share']);
    const withUnits = buildView(
      'miningYield',
      {
        miningYield: data([
          { typeId: 1, isk: 600, units: 12000 },
          { typeId: 2, isk: 200, units: 3000 },
        ]),
      },
      ctx({ range: 7 })
    );
    expect(withUnits.table!.columns.map((c) => c.key)).toEqual([
      'ore',
      'isk',
      'share',
      'units',
      'perUnit',
    ]);
    expect(text(withUnits.table!.rows[0]!.cells[2])).toBe('75%');
    expect(text(withUnits.table!.rows[0]!.cells[4])).toBe('0.05');
  });

  it('puts share, units and ISK/unit beside the ore treemap, never the ISK it draws', () => {
    const view = buildView(
      'miningYield',
      {
        miningYield: data([
          { typeId: 1, isk: 600, units: 12000 },
          { typeId: 2, isk: 200, units: 3000 },
        ]),
      },
      ctx({ range: 7 })
    );
    expect(view.charts?.L?.kind).toBe('treemap');
    const beside = view.besideTables?.L;
    expect(beside?.columns.map((c) => c.key)).toEqual(['ore', 'share', 'units', 'perUnit']);
    expect(beside?.fitWidth).toBe(true);
    expect(view.besideTables?.F).toBe(beside);
  });

  it('links an empty yield to the Mining page', () => {
    const empty = ok({
      rows: [],
      typeNames: new Map(),
      characterNames: new Map(),
      trackedIds: [91],
      reauthIds: [],
      oldestSaved: null,
      fetchedAt: new Date(NOW),
    });
    const view = buildView('miningYield', { miningYield: empty }, ctx({ range: 7 }));
    expect(view.status.isEmpty).toBe(true);
    expect(view.to).toBe('/mining/logs');
    expect(view.emptyLinkLabel).toBe('overview.widgets.miningYield.emptyLink');
  });
});

describe('industry job slots', () => {
  const skills = (massProduction: number) => ({
    massProduction,
    advancedMassProduction: 0,
    laboratoryOperation: 0,
    advancedLaboratoryOperation: 0,
    massReactions: 0,
    advancedMassReactions: 0,
  });
  const job = (id: number, endOffset: number) => ({
    job_id: id,
    activity_id: 1,
    runs: 1,
    blueprint_type_id: 5,
    product_type_id: 6,
    station_id: 60003760,
    start_date: iso(NOW + endOffset - HOUR_MS),
    end_date: iso(NOW + endOffset),
    status: 'active',
  });
  const own = [job(1, 2 * HOUR_MS)];
  const other = [job(2, -10 * MINUTE_MS)];
  const feeds = (): Feeds => ({
    industry: ok({
      jobs: own,
      allJobs: [...own, ...other],
      productNames: new Map([
        [1, 'Item 1'],
        [2, 'Item 2'],
      ]),
      slots: [
        {
          characterId: 91,
          characterName: 'Kestrel Vane',
          skills: skills(1),
          jobs: [{ activityId: 1, endMs: NOW + 2 * HOUR_MS }],
          jobIds: [1],
        },
        {
          characterId: 92,
          characterName: 'Orsa Tellemar',
          skills: skills(0),
          jobs: [{ activityId: 1, endMs: NOW - 10 * MINUTE_MS }],
          jobIds: [2],
        },
      ],
      needsReauth: false,
      fetchedAt: new Date(NOW),
    }) as never,
  });

  it('on All characters rings the share of job slots in use and counts Characters with no job running', () => {
    const ring = buildView('industry', feeds(), ctx({ scopeAll: true })).charts?.S;
    expect(ring).toMatchObject({
      kind: 'ring',
      fraction: 1 / 7,
      centre: '1/7',
      lines: ['widgetCharts.industry.ring.inUse', 'widgetCharts.industry.ring.noJobs{"count":1}'],
    });
  });

  it('on All characters draws a lane per Character, idle ones first, with jobs as bars and free slots', () => {
    const view = buildView('industry', feeds(), ctx({ scopeAll: true }));
    expect(view.charts?.M).toBeUndefined();
    const chart = view.charts?.L;
    if (chart?.kind !== 'timeline') throw new Error('expected a timeline');
    expect(
      chart.lanes.map((lane) => [lane.label, lane.detail, lane.marks.map((m) => m.key)])
    ).toEqual([
      ['Orsa Tellemar', 'widgetCharts.industry.lanes.freeNoJobs{"count":3}', ['2']],
      ['Kestrel Vane', 'widgetCharts.industry.lanes.free{"count":3}', ['1']],
    ]);
    expect(chart.lanes[1]!.marks[0]!.startMs).toBe(NOW + HOUR_MS);
    expect(view.charts?.F?.kind).toBe('timeline');
  });

  it('on All characters at Full draws a lane per Character and slot pool, coloured by pool', () => {
    const chart = buildView('industry', feeds(), ctx({ scopeAll: true })).charts?.F;
    if (chart?.kind !== 'timeline') throw new Error('expected a timeline');
    const L = 'widgetCharts.industry.lanes';
    const pool = (name: string, count: number) =>
      `${L}.poolFree{"pool":"overview.widgets.industry.col.${name}","count":${count}}`;
    expect(
      chart.lanes.flatMap((lane) => [
        [lane.label, lane.detail, lane.color, lane.marks.map((m) => m.key)],
        ...(lane.tracks ?? []).map((track) => [
          null,
          track.detail,
          track.color,
          track.marks.map((m) => m.key),
        ]),
      ])
    ).toEqual([
      ['Orsa Tellemar', `${L}.freeNoJobs{"count":3}`, 'industryJob', ['2']],
      ['Kestrel Vane', pool('manufacturing', 1), 'industryJob', ['1']],
      [null, pool('science', 1), 's2', []],
      [null, pool('reactions', 1), 's3', []],
    ]);
    expect(chart.note).toBe(`${L}.notePools`);
    expect(chart.summary).toContain(`${L}.characters{"count":2,"idle":1}`);
  });

  it('cuts whole Characters at the Full lane cap and counts them', () => {
    const data = feeds().industry!.data!;
    const busy = (n: number) => ({
      ...data.slots![0]!,
      characterId: 100 + n,
      characterName: `B${n}`,
    });
    const chart = buildView(
      'industry',
      { industry: ok({ ...data, slots: [1, 2, 3, 4, 5].map(busy) }) },
      ctx({ scopeAll: true })
    ).charts?.F;
    if (chart?.kind !== 'timeline') throw new Error('expected a timeline');
    expect(chart.lanes).toHaveLength(4);
    expect(chart.lanes.flatMap((lane) => [lane, ...(lane.tracks ?? [])])).toHaveLength(12);
    expect(chart.moreLanes).toBe('widgetCharts.industry.lanes.moreCharacters{"count":1}');
  });

  it('never cuts a Character with nothing running at the lane cap, and counts the rest', () => {
    const base = feeds();
    const data = base.industry!.data!;
    const busy = (id: number, mfg: number) => ({
      characterId: id,
      characterName: `Busy ${id}`,
      skills: skills(mfg),
      jobs: [{ activityId: 1, endMs: NOW + 2 * HOUR_MS }],
      jobIds: [1],
    });
    const slots = [
      ...[1, 2, 3, 4, 5, 6].map((n) => busy(100 + n, 1)),
      busy(200, 4),
      { ...data.slots![1]!, characterName: 'Idle last' },
    ];
    const chart = buildView(
      'industry',
      { industry: ok({ ...data, slots }) },
      ctx({ scopeAll: true })
    ).charts?.L;
    if (chart?.kind !== 'timeline') throw new Error('expected a timeline');
    expect(chart.lanes.slice(0, 2).map((lane) => lane.label)).toEqual(['Idle last', 'Busy 200']);
    expect(chart.lanes).toHaveLength(7);
    expect(chart.moreLanes).toBe('widgetCharts.industry.lanes.moreCharacters{"count":1}');
  });

  it('keeps a Character with nothing in the window as an empty lane', () => {
    const base = feeds();
    const data = base.industry!.data!;
    const chart = buildView(
      'industry',
      { industry: ok({ ...data, slots: data.slots!.map((row) => ({ ...row, jobIds: [] })) }) },
      ctx({ scopeAll: true })
    ).charts?.L;
    if (chart?.kind !== 'timeline') throw new Error('expected a timeline');
    expect(chart.lanes.map((lane) => lane.marks.length)).toEqual([0, 0]);
  });

  it('skips the lanes for slots cached before they listed their jobs', () => {
    const base = feeds();
    const data = base.industry!.data!;
    const slots = data.slots!.map((row) => ({ ...row, jobIds: undefined }));
    const view = buildView(
      'industry',
      { industry: ok({ ...data, slots }) },
      ctx({ scopeAll: true })
    );
    expect(view.charts).toBeUndefined();
  });

  it('with one Character on All characters shows its jobs, not a one-row slot view', () => {
    const base = feeds();
    const data = base.industry!.data!;
    const view = buildView(
      'industry',
      { industry: ok({ ...data, slots: data.slots!.slice(0, 1) }) },
      ctx({ scopeAll: true })
    );
    expect(view.table!.columns[0]!.key).toBe('job');
    expect(view.chart!.kind).toBe('gantt');
    expect(view.charts?.S?.kind).toBe('stack');
    expect(view.charts?.L?.kind).toBe('timeline');
  });

  it('draws the header Character’s slots, progress bars and slot-pool lanes per size', () => {
    const charts = buildView('industry', feeds(), ctx()).charts;
    expect(charts?.S).toMatchObject({
      kind: 'stack',
      parts: [
        { key: 'running', value: 1 },
        { key: 'free', value: 3 },
      ],
    });
    expect(charts?.M?.kind).toBe('hbars');
    const large = charts?.L;
    if (large?.kind !== 'timeline') throw new Error('timeline');
    expect(large.lanes.map((lane) => [lane.key, lane.marks.length, lane.detail])).toEqual([
      ['manufacturing', 1, 'widgetCharts.industry.lanes.free{"count":1}'],
      ['science', 0, 'widgetCharts.industry.lanes.free{"count":1}'],
      ['reaction', 0, 'widgetCharts.industry.lanes.free{"count":1}'],
    ]);
    const full = charts?.F;
    if (full?.kind !== 'timeline') throw new Error('timeline');
    expect(full.lanes.map((lane) => lane.label)).toEqual([
      'industry.activity.manufacturing{"id":1}',
    ]);
  });

  it('adds the header Character’s free slots to the Number view and keeps the jobs table', () => {
    const view = buildView('industry', feeds(), ctx());
    expect(view.number.notes).toEqual(['overview.widgets.industry.slotsFree{"count":3}']);
    expect(view.number.value).toBe('1');
    expect(view.number.unit).toBe('overview.widgets.industry.running');
    expect(view.table!.columns[0].key).toBe('job');
    expect(view.chart!.kind).toBe('gantt');
  });

  it('on All characters counts every Character’s jobs and free slots', () => {
    const view = buildView('industry', feeds(), ctx({ scopeAll: true }));
    expect(view.number.notes).toEqual(['overview.widgets.industry.slotsFree{"count":6}']);
    expect(view.number.value).toBe('1');
    expect(view.number.unit).toBe('overview.widgets.industry.ready');
  });

  it('on All characters tables free / max slots per Character and pool', () => {
    const view = buildView('industry', feeds(), ctx({ scopeAll: true }));
    const table = view.table!;
    expect(table.columns.map((c) => c.key)).toEqual(['character', 'mfg', 'sci', 'react']);
    expect(table.rows.map((row) => row.cells.map(text))).toEqual([
      ['Kestrel Vane', '1/2', '1/1', '1/1'],
      ['Orsa Tellemar', '1/1', '1/1', '1/1'],
    ]);
    expect(table.footer).toBe('overview.widgets.industry.slotsFooter');
  });

  it('on All characters charts free slots per Character as bars', () => {
    const chart = buildView('industry', feeds(), ctx({ scopeAll: true })).chart!;
    expect(chart.kind).toBe('hbars');
    if (chart.kind !== 'hbars') return;
    expect(chart.rows.map((row) => [row.label, row.text, row.share])).toEqual([
      ['Kestrel Vane', 'overview.widgets.industry.slotsOf{"free":3,"max":4}', 1],
      ['Orsa Tellemar', 'overview.widgets.industry.slotsOf{"free":3,"max":3}', 1],
    ]);
  });

  it('never counts an over-capacity pool as negative free slots', () => {
    const view = buildView(
      'industry',
      {
        industry: ok({
          jobs: [],
          productNames: new Map(),
          slots: [
            {
              characterId: 91,
              characterName: 'Kestrel Vane',
              skills: skills(0),
              jobs: [
                { activityId: 1, endMs: NOW + HOUR_MS },
                { activityId: 1, endMs: NOW + HOUR_MS },
              ],
            },
          ],
          needsReauth: false,
          fetchedAt: new Date(NOW),
        }) as never,
      },
      ctx()
    );
    expect(view.number.notes).toEqual(['overview.widgets.industry.slotsFree{"count":2}']);
  });

  it('says nothing about slots when no Character’s skills are known', () => {
    const view = buildView(
      'industry',
      {
        industry: ok({
          jobs: own,
          productNames: new Map([[1, 'Item 1']]),
          needsReauth: false,
          fetchedAt: new Date(NOW),
        }) as never,
      },
      ctx()
    );
    expect(view.number.notes).toBeUndefined();
  });
});
