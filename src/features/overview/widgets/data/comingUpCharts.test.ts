import { describe, expect, it } from 'vitest';
import {
  buildCharacterBoard,
  type BoardClockSource,
  type CharacterBoardItem,
  type CharacterBoardSources,
} from '@/engine/character/board';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { CalendarBoardData } from '@/features/character/calendarBoardData';
import type { SharedPopEntry } from '@/features/character/calendarSharedPops';
import type { SharedPopView } from '@/sync/sharedPops';
import type { TimelineChartModel } from '../charts/types';
import type { BuildContext } from './types';
import { comingUp } from './characterBuilders';
import { comingUpCharts } from './comingUpCharts';
import { settingsContext } from './viewSettings';

const NOW = Date.parse('2026-11-30T12:00:00Z');
const t = (key: string) => key;

const clock = (id: string, hours: number, over: Partial<BoardClockSource> = {}) => ({
  id,
  subject: id,
  detail: '',
  deadlineMs: NOW + hours * HOUR_MS,
  ...over,
});

const range = (from: number, to: number) => ({
  range: { startMs: NOW + from * HOUR_MS, endMs: NOW + to * HOUR_MS },
});

function charts(
  sources: Omit<CharacterBoardSources, 'nowMs'>,
  translate: (key: string, options?: Record<string, unknown>) => string = t,
  days?: number
) {
  const items: CharacterBoardItem[] = buildCharacterBoard({ nowMs: NOW, ...sources });
  const next = items.find((item) => item.deadlineMs > NOW) ?? items[0]!;
  const built = comingUpCharts({
    t: translate,
    now: NOW,
    zone: 'UTC',
    items,
    next,
    countdown: () => '',
    days,
  });
  const timeline = (size: 'L' | 'F') => built[size] as TimelineChartModel;
  return { built, L: timeline('L'), F: timeline('F') };
}

describe('the Coming up timeline', () => {
  it('draws a shared pop as a bar over its range, and overlapping pops on separate rows', () => {
    const { L, built } = charts({
      sharedMoonPops: [
        clock('a', 2, range(2, 50)),
        clock('b', 20, range(20, 68)),
        clock('c', 80, range(80, 128)),
      ],
    });
    const lane = L.lanes.find((l) => l.key === 'sharedMoonPop')!;
    expect(lane.marks.map((m) => [m.key, m.startMs, m.atMs, m.row])).toEqual([
      ['sharedMoonPop:a', NOW + 2 * HOUR_MS, NOW + 50 * HOUR_MS, 0],
      ['sharedMoonPop:b', NOW + 20 * HOUR_MS, NOW + 68 * HOUR_MS, 1],
      ['sharedMoonPop:c', NOW + 80 * HOUR_MS, NOW + 128 * HOUR_MS, 0],
    ]);
    expect(lane.rows).toBe(2);
    const agenda = built.M?.kind === 'agenda' ? built.M : null;
    expect(agenda?.days.flatMap((d) => d.rows.map((r) => r.key))).toEqual([
      'sharedMoonPop:a',
      'sharedMoonPop:b',
      'sharedMoonPop:c',
    ]);
  });

  it('orders lanes by the time each clock lists, so a pop ranks by its Pop Time, not its bar end', () => {
    const { L } = charts({
      calendarEvents: [{ ...clock('e', 20), response: 'accepted', important: false }],
      sharedMoonPops: [clock('p', 6, range(6, 57))],
    });
    expect(L.lanes.map((lane) => lane.key)).toEqual(['sharedMoonPop', 'calendarEvent']);
  });

  it('folds the muted expiry row into its pop bar, but keeps one whose pop has no range', () => {
    const { L } = charts({
      sharedMoonPops: [
        clock('a', -1, range(-1, 47)),
        clock('a:expires', 47, { muted: true, detailId: 'a' }),
        clock('b', -1),
        clock('b:expires', 30, { muted: true, detailId: 'b' }),
      ],
    });
    const keys = L.lanes.flatMap((l) => l.marks.map((m) => m.key));
    expect(keys).toEqual(
      expect.arrayContaining(['sharedMoonPop:a', 'sharedMoonPop:b', 'sharedMoonPop:b:expires'])
    );
    expect(keys).not.toContain('sharedMoonPop:a:expires');
  });

  it('draws an own moon chunk from arrival to natural decay', () => {
    const { L } = charts({ moonChunks: [clock('m', 4, range(4, 7))] });
    expect(L.lanes[0]?.marks[0]).toMatchObject({
      startMs: NOW + 4 * HOUR_MS,
      atMs: NOW + 7 * HOUR_MS,
    });
  });

  it('keeps 48 hours at Large and 7 days at Full when the clocks end sooner', () => {
    const { L, F } = charts({ industryJobs: [clock('j', 5)] });
    expect(L.axis).toMatchObject({ from: NOW - 2 * HOUR_MS, to: NOW + 2 * DAY_MS });
    expect(F.axis).toMatchObject({ from: NOW - 6 * HOUR_MS, to: NOW + 7 * DAY_MS });
  });

  it('extends to the end of the day of the latest clock, a range counted by its end', () => {
    const { L, F } = charts({
      industryJobs: [clock('j', 5)],
      structureFuel: [clock('far', 21 * 24)],
      sharedMoonPops: [clock('p', 3 * 24, range(3 * 24, 22 * 24 + 6))],
    });
    const endOfDay = Date.parse('2026-12-23T00:00:00Z');
    expect(L.axis.to).toBe(endOfDay);
    expect(F.axis.to).toBe(endOfDay);
    expect(F.lanes.flatMap((l) => l.marks.map((m) => m.key))).toContain('structureFuel:far');
  });

  it('runs only as far as the lanes it draws: a type past the lane cap does not stretch it', () => {
    const near = (kind: string, hours: number) => [clock(kind, hours)];
    const { L, F } = charts({
      calendarEvents: [{ ...clock('e', 1), response: 'accepted', important: false }],
      skillTraining: near('s', 2),
      industryJobs: near('j', 3),
      planetExtractions: near('p', 4),
      mercenaryDens: near('d', 5),
      structureTimers: near('t', 6),
      moonChunks: near('m', 7),
      structureFuel: [clock('far', 21 * 24)],
    });
    expect(L.axis.to).toBe(NOW + 2 * DAY_MS);
    expect(L.moreLanes).toBe('widgetCharts.comingUp.timeline.moreLanes');
    expect(F.axis.to).toBe(Date.parse('2026-12-22T00:00:00Z'));
  });

  it('leaves out a clock that ended before the lead, and its type with it', () => {
    const { L } = charts({
      structureTimers: [clock('old', -5)],
      industryJobs: [clock('j', 5)],
    });
    expect(L.lanes.map((lane) => lane.key)).toEqual(['industryJob']);
    expect(L).not.toHaveProperty('moreLanes');
  });

  it('thins the day ticks over a long span and stops shading downtime past two weeks', () => {
    const { L, F } = charts({ structureFuel: [clock('far', 21 * 24)] });
    const gaps = (model: TimelineChartModel) =>
      model.ticks.slice(1).map((tick, i) => (tick.atMs - model.ticks[i]!.atMs) / DAY_MS);
    expect(L.ticks.length).toBeLessThanOrEqual(7);
    expect(new Set(gaps(L))).toEqual(new Set([7]));
    expect(F.ticks.length).toBeLessThanOrEqual(14);
    expect(new Set(gaps(F))).toEqual(new Set([2]));
    expect(F.ticks.at(-1)?.label).not.toContain('overview.');
    expect(F.bands).toEqual([]);
    expect(F).toMatchObject({
      bandsHidden: true,
      bandLabel: 'widgetCharts.common.timeline.downtimeHidden',
    });
  });

  it('keeps one tick a day and the downtime bands over a short span', () => {
    const { F } = charts({ structureFuel: [clock('f', 30)] });
    expect(F.ticks).toHaveLength(7);
    expect(F.bands.length).toBeGreaterThan(0);
    expect(F).not.toHaveProperty('bandsHidden');
  });
});

const iso = (hours: number) => new Date(NOW + hours * HOUR_MS).toISOString();

const pop = (id: string, popHours: number, expiresHours: number): SharedPopEntry => ({
  pop: {
    id,
    structureId: Number(id.replace(/\D/g, '')),
    refineryName: id,
    popTime: 'ready',
    popAt: iso(popHours),
    readyAt: iso(popHours),
    autoFractureAt: iso(popHours + 3),
    fractured: false,
    startedAt: iso(-200),
    expiresAt: iso(expiresHours),
  } as SharedPopView,
  moonName: null,
  corporation: { id: 1, name: 'Tax Corp', ticker: 'TAX' },
  ore: null,
});

function builtTimeline(sharedPops: SharedPopEntry[], range: Partial<BuildContext> = {}) {
  const data = {
    sharedMoonPops: [],
    sharedPops,
    corporations: [],
    readableRefineries: [],
    sharingCorporations: [],
    skyhookRaidDetails: [],
    readableKinds: ['sharedMoonPop'],
    reauthKinds: [],
    oldestFetchedAt: new Date(NOW),
    fromCache: false,
    events: [],
    loadedAtMs: NOW,
  } as CalendarBoardData;
  const view = comingUp({ calendar: { data, error: false, loading: false } }, {
    t,
    now: NOW,
    zone: 'UTC',
    ...range,
  } as BuildContext);
  return { view, L: view.charts?.L as TimelineChartModel };
}

describe('a Shared Pop that popped before today', () => {
  it('still draws as one bar spanning now, with no lone expiry diamond', () => {
    const { L, view } = builtTimeline([pop('p1', -26, 20)]);
    const marks = L.lanes.flatMap((lane) => lane.marks);
    expect(marks).toEqual([
      expect.objectContaining({
        key: 'sharedMoonPop:p1',
        startMs: NOW - 26 * HOUR_MS,
        atMs: NOW + 20 * HOUR_MS,
      }),
    ]);
    expect(view.rows?.map((row) => row.key)).toEqual(['sharedMoonPop:p1:expires']);
  });

  it('stacks on its own row beside a pop that popped today', () => {
    const { L } = builtTimeline([pop('p1', -26, 20), pop('p2', -2, 46)]);
    const lane = L.lanes.find((l) => l.key === 'sharedMoonPop')!;
    expect(lane.marks.map((m) => [m.key, m.row])).toEqual([
      ['sharedMoonPop:p1', 0],
      ['sharedMoonPop:p2', 1],
    ]);
  });
});

describe('the header deadline', () => {
  it('is the soonest Shared Pop, linked to it', () => {
    const { view } = builtTimeline([pop('p1', 30, 80), pop('p2', 5, 60)]);
    expect(view.deadlines).toEqual([
      expect.objectContaining({ at: NOW + 5 * HOUR_MS, to: expect.stringContaining('2') }),
    ]);
  });

  it('skips the expiry row of a pop that has already popped', () => {
    const { view } = builtTimeline([pop('p1', -2, 40)]);
    expect(view.deadlines).toEqual([]);
  });
});

describe('the span the Coming up timeline states', () => {
  it('names the last day it runs through', () => {
    const withDate = (key: string, options?: Record<string, unknown>) =>
      `${key} ${String(options?.date)}`;
    const { L, F } = charts({ industryJobs: [clock('j', 5)] }, withDate);
    expect(L.note).toBe('widgetCharts.comingUp.timeline.note Dec 2');
    expect(F.note).toBe('widgetCharts.comingUp.timeline.note Dec 7');
  });

  it('keeps a 300-day fuel clock in the window but says the near term is crowded at Large', () => {
    const { L, F } = charts({
      industryJobs: [clock('j', 5)],
      structureFuel: [clock('far', 300 * 24)],
    });
    expect(L.axis.to).toBe(Date.parse('2027-09-27T00:00:00Z'));
    expect(L.note).toBe('widgetCharts.comingUp.timeline.noteCrowded');
    expect(F.note).toBe('widgetCharts.comingUp.timeline.noteCrowded');
    expect(L.lanes.flatMap((l) => l.marks.map((m) => m.key))).toContain('industryJob:j');
  });

  it('says nothing is crowded under 60 days at Large', () => {
    const { L } = charts({ structureFuel: [clock('far', 50 * 24)] });
    expect(L.note).toBe('widgetCharts.comingUp.timeline.note');
  });
});

describe('the Coming up Range', () => {
  const counted = (key: string, options?: Record<string, unknown>) =>
    options?.count === undefined ? key : `${key} ${String(options.count)}`;
  const sources = {
    industryJobs: [clock('soon', 5)],
    structureFuel: [clock('week2', 10 * 24), clock('month2', 45 * 24)],
  };
  const keysOf = (chart: TimelineChartModel) =>
    chart.lanes.flatMap((lane) => lane.marks.map((mark) => mark.key));

  it('caps the timeline at 7 days out on 7d, from the usual lead before now', () => {
    const { L, F } = charts({ ...sources, structureFuel: [clock('day6', 6 * 24 + 20)] }, t, 7);
    expect(L.axis.to).toBe(NOW + 7 * DAY_MS);
    expect(F.axis.to).toBe(NOW + 7 * DAY_MS);
    expect(L.axis.from).toBe(NOW - 2 * HOUR_MS);
  });

  it('caps but never pads: a short week ends on its last clock’s day, never under the size minimum', () => {
    const { L, F } = charts(sources, t, 30);
    const endOfWeek2 = Date.parse('2026-12-11T00:00:00Z');
    expect(L.axis.to).toBe(endOfWeek2);
    expect(F.axis.to).toBe(endOfWeek2);
    expect(keysOf(F)).toEqual(['industryJob:soon', 'structureFuel:week2']);
    const short = charts({ industryJobs: [clock('soon', 5)] }, t, 30);
    expect(short.L.axis.to).toBe(NOW + 2 * DAY_MS);
    expect(short.F.axis.to).toBe(NOW + 7 * DAY_MS);
  });

  it('shows a clock already started inside the window at every size, though it ends past it', () => {
    const running = { sharedMoonPops: [clock('p', 6 * 24, range(6 * 24, 9 * 24))] };
    const { L, built } = charts(running, counted, 7);
    expect(keysOf(L)).toEqual(['sharedMoonPop:p']);
    expect(L.axis.to).toBe(NOW + 7 * DAY_MS);
    expect(L.note).toBe('widgetCharts.comingUp.timeline.note');
    expect(built.M?.note).toBeUndefined();
    expect(built.S?.kind).toBe('ring');
    const notYet = charts(
      { sharedMoonPops: [clock('p', 8 * 24, range(8 * 24, 9 * 24))] },
      counted,
      7
    );
    expect(notYet.built.M?.note).toBe(
      'widgetCharts.comingUp.agenda.none widgetCharts.comingUp.later 1'
    );
  });

  it('counts the clocks past the window in the note', () => {
    const { L, built } = charts(sources, counted, 7);
    expect(L.note).toBe('widgetCharts.comingUp.timeline.note widgetCharts.comingUp.later 2');
    expect(built.M?.note).toBe('widgetCharts.comingUp.later 2');
    const agenda = built.M?.kind === 'agenda' ? built.M : null;
    expect(agenda?.days.flatMap((day) => day.rows.map((row) => row.key))).toEqual([
      'industryJob:soon',
    ]);
  });

  it('runs to the last entry on All, with no later note', () => {
    const { L, built } = charts(sources, counted);
    expect(L.axis.to).toBe(Date.parse('2027-01-15T00:00:00Z'));
    expect(L.note).toBe('widgetCharts.comingUp.timeline.note');
    expect(built.M?.note).toBeUndefined();
    expect(built.S?.kind).toBe('ring');
  });

  it('says nothing is in the window when every clock is later, at every size', () => {
    const { built } = charts({ structureFuel: [clock('month2', 45 * 24)] }, counted, 7);
    for (const size of ['S', 'M', 'L', 'F'] as const) {
      expect(built[size]).toMatchObject({
        kind: 'agenda',
        days: [],
        note: 'widgetCharts.comingUp.agenda.none widgetCharts.comingUp.later 1',
      });
    }
  });
});

describe('the Coming up widget on a Range', () => {
  const pops = [pop('near', 5, 50), pop('far', 20 * 24, 22 * 24)];

  it('cuts the chart to the range but keeps every clock in the Table view and the Number', () => {
    const week = builtTimeline(pops, settingsContext('comingUp', { range: 7 }));
    expect(week.L.axis.to).toBe(Date.parse('2026-12-03T00:00:00Z'));
    expect(week.L.lanes.flatMap((lane) => lane.marks.map((mark) => mark.key))).toEqual([
      'sharedMoonPop:near',
    ]);
    expect(week.L.note).toContain('widgetCharts.comingUp.later');
    const all = builtTimeline(pops, settingsContext('comingUp', { range: 'all' }));
    expect(all.L.axis.to).toBe(Date.parse('2026-12-23T00:00:00Z'));
    expect(week.view.table).toEqual(all.view.table);
    expect(week.view.number).toEqual(all.view.number);
  });

  it('runs a stored All to the last entry with no later note', () => {
    const { L, view } = builtTimeline(pops, settingsContext('comingUp', { range: 'all' }));
    expect(L.lanes.flatMap((lane) => lane.marks.map((mark) => mark.key))).toEqual([
      'sharedMoonPop:near',
      'sharedMoonPop:far',
    ]);
    expect(L.note).not.toContain('widgetCharts.comingUp.later');
    expect(view.charts?.M?.note).toBeUndefined();
  });
});
