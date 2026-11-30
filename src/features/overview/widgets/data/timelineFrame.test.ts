import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import {
  agendaByDay,
  capLanes,
  entityLanes,
  timelineWindow,
  type EntityLane,
  type FrameClock,
} from './timelineFrame';

const t: Translate = (key) => key;
const NOW = Date.UTC(2026, 10, 30, 8, 0);
const clock: FrameClock = { t, now: NOW, zone: 'UTC' };
const row = (key: string) => ({
  key,
  label: key,
  when: '',
  clock: 'contractExpiry' as const,
  tone: 'watch' as const,
});

const lane = (key: string, tracks = 0): EntityLane => ({
  key,
  label: key,
  spans: [],
  ...(tracks === 0
    ? {}
    : { tracks: Array.from({ length: tracks }, (_, i) => ({ key: `${key}${i}`, spans: [] })) }),
});

describe('capLanes', () => {
  it('cuts single lanes at the cap and counts each one dropped', () => {
    const { shown, dropped } = capLanes([lane('a'), lane('b'), lane('c')], 2);
    expect(shown.map((l) => l.key)).toEqual(['a', 'b']);
    expect(dropped).toBe(1);
  });

  it('never splits a grouped lane: one the cap would cut is dropped whole and counted once', () => {
    const { shown, dropped } = capLanes([lane('a', 1), lane('b', 1), lane('c')], 3);
    expect(shown.map((l) => l.key)).toEqual(['a']);
    expect(dropped).toBe(2);
  });

  it('keeps the first grouped lane, cut to the cap, when it alone is over the cap', () => {
    const { shown, dropped } = capLanes([lane('a', 2)], 2);
    expect(shown.map((l) => [l.key, l.tracks?.length])).toEqual([['a', 1]]);
    expect(dropped).toBe(0);
  });
});

describe('agendaByDay', () => {
  it('lists clocks by day in time order, with a past clock under today', () => {
    const agenda = agendaByDay(
      clock,
      [
        { atMs: NOW + 2 * DAY_MS, row: row('later') },
        { atMs: NOW + HOUR_MS, row: row('soon') },
        { atMs: NOW - DAY_MS, row: row('overdue') },
      ],
      'summary'
    );
    expect(agenda.days.map((day) => [day.label, day.rows.map((r) => r.key)])).toEqual([
      ['widgetCharts.common.timeline.today', ['overdue', 'soon']],
      [expect.any(String), ['later']],
    ]);
    expect(agenda.summary).toBe('summary');
  });

  it('carries each clock time onto its row for the tooltip, but not an untimed one', () => {
    const agenda = agendaByDay(
      clock,
      [
        { atMs: NOW + HOUR_MS, startMs: NOW - HOUR_MS, row: row('ranged') },
        { atMs: NOW, untimed: true, row: row('untimed') },
      ],
      'summary'
    );
    const rows = agenda.days.flatMap((day) => day.rows);
    expect(rows.find((r) => r.key === 'ranged')).toMatchObject({
      atMs: NOW + HOUR_MS,
      startMs: NOW - HOUR_MS,
    });
    expect(rows.find((r) => r.key === 'untimed')?.atMs).toBeUndefined();
  });
});

describe('timelineWindow', () => {
  const spans = [{ key: 'a', label: 'a', atMs: NOW + 30 * DAY_MS }];

  it('runs to the end of the last clock day, at least the minimum', () => {
    const window = timelineWindow(spans, clock, { leadMs: HOUR_MS, minMs: 2 * DAY_MS });
    expect(window).toEqual({ fromMs: NOW - HOUR_MS, toMs: Date.UTC(2026, 11, 31) });
  });

  it('stops at the cap when one is given', () => {
    const window = timelineWindow(spans, clock, {
      leadMs: HOUR_MS,
      minMs: 2 * DAY_MS,
      capMs: 7 * DAY_MS,
    });
    expect(window.toMs).toBe(NOW + 7 * DAY_MS);
  });
});

describe('entityLanes', () => {
  const window = { fromMs: NOW, toMs: NOW + 28 * DAY_MS };
  const lanes = ['a', 'b'].map((key) => ({
    key,
    label: key,
    spans: [{ key, label: key, atMs: NOW + DAY_MS }],
  }));
  const spec = {
    lanes,
    maxLanes: 1,
    maxRows: 1,
    color: 's1' as const,
    note: '',
    summary: () => '',
  };

  it('thins day ticks to maxTicks', () => {
    expect(entityLanes(clock, window, spec).ticks.length).toBeGreaterThan(7);
    expect(entityLanes(clock, window, { ...spec, maxTicks: 7 }).ticks.length).toBeLessThanOrEqual(
      7
    );
  });

  it('names dropped lanes only when given moreLanes', () => {
    expect(entityLanes(clock, window, spec).moreLanes).toBeUndefined();
    expect(entityLanes(clock, window, { ...spec, moreLanes: (n) => `+${n}` }).moreLanes).toBe('+1');
  });
});
