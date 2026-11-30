import { createInstance } from 'i18next';
import { describe, expect, it } from 'vitest';
import en from '@/i18n/locales/en.json';
import { HOUR_MS, DAY_MS } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import {
  agendaTip,
  calendarTip,
  partTip,
  punchcardTip,
  ringTip,
  routeTips,
  stackRowTip,
  timelineTip,
  tipClock,
  waterfallTips,
  whenRows,
} from './tipContent';
import type { ChartTip, ChartTipRow, RingChartModel } from './types';

const i18n = createInstance();
void i18n.init({
  lng: 'en',
  resources: { en: { translation: en } },
  initAsync: false,
  interpolation: { escapeValue: false },
});
const t: Translate = (key, options) => i18n.t(key, options) as string;

const NOW = Date.UTC(2026, 11, 3, 14, 5);
const NEW_YORK = 'America/New_York';
const PLACE = { lane: 'Industry', notes: ['Pilot One'], swatch: '#fff' };
const values = (rows: ChartTipRow[]) =>
  Object.fromEntries(rows.map((row) => [row.label ?? '', row.value]));
const exact = (tip: ChartTip, zone: 'UTC' | 'local' = 'UTC') =>
  Object.fromEntries(
    whenRows(tip.when!, zone === 'UTC' ? 'UTC' : undefined, t, NEW_YORK).map((row) => [
      row.label,
      [row.value, row.sub],
    ])
  );

describe('tipClock', () => {
  it('leads with EVE time on a 24-hour clock and gives the local time under it', () => {
    const clock = tipClock(NOW, 'UTC', t, NEW_YORK);
    expect(clock.value).toMatch(/Dec 3, 2026.*14:05 EVE$/);
    expect(clock.sub).toMatch(/9:05\sAM local$/);
  });

  it('leads with the local clock when the pilot reads their own time', () => {
    const clock = tipClock(NOW, undefined, t, NEW_YORK);
    expect(clock.value).toMatch(/9:05\sAM local$/);
    expect(clock.sub).toMatch(/14:05 EVE$/);
  });

  it('gives one line when the local clock is UTC', () => {
    expect(tipClock(NOW, 'UTC', t, 'UTC')).toEqual({ value: expect.stringMatching(/14:05 EVE$/) });
  });
});

describe('timelineTip', () => {
  it('reads a running bar as its exact start and end, duration, share done and time left', () => {
    const tip = timelineTip(
      { label: 'Rifter x10', startMs: NOW - 2 * HOUR_MS, atMs: NOW + 6 * HOUR_MS },
      PLACE,
      NOW,
      t
    );
    expect(tip.title).toBe('Rifter x10');
    expect(tip.caption).toBe('Industry · Pilot One');
    expect(values(tip.rows)).toEqual({
      Duration: '8h 0m',
      Done: '25%',
      Remaining: '6h 0m',
    });
    const [start, end] = whenRows(tip.when!, 'UTC', t, NEW_YORK);
    expect(start).toMatchObject({ label: 'Start', value: expect.stringMatching(/12:05 EVE$/) });
    expect(start!.sub).toMatch(/7:05\sAM local$/);
    expect(end).toMatchObject({ label: 'End', value: expect.stringMatching(/20:05 EVE$/) });
    expect(end!.sub).toMatch(/3:05\sPM local$/);
  });

  it('says how long ago a finished bar ended, and when a future one starts', () => {
    const ended = timelineTip(
      { label: 'Done', startMs: NOW - 3 * HOUR_MS, atMs: NOW - HOUR_MS },
      PLACE,
      NOW,
      t
    );
    expect(values(ended.rows).Ended).toBe('1h 0m ago');
    const later = timelineTip(
      { label: 'Later', startMs: NOW + HOUR_MS, atMs: NOW + 2 * HOUR_MS },
      PLACE,
      NOW,
      t
    );
    expect(values(later.rows)['Starts in']).toBe('1h 0m');
  });

  it('reads a diamond as one exact time and its countdown', () => {
    const tip = timelineTip(
      { label: 'Fuel out', atMs: NOW + 2 * DAY_MS + 3 * HOUR_MS },
      PLACE,
      NOW,
      t
    );
    expect(tip.when).toEqual({ atMs: NOW + 2 * DAY_MS + 3 * HOUR_MS });
    expect(values(tip.rows)).toEqual({ In: '2d 3h' });
    expect(whenRows(tip.when!, undefined, t, NEW_YORK)[0]).toMatchObject({
      label: 'When',
      value: expect.stringMatching(/Dec 5, 2026.*12:05\sPM local$/),
      sub: expect.stringMatching(/17:05 EVE$/),
    });
  });
});

describe('waterfallTips', () => {
  it('gives each step its change and the running total, and the end its change from the start', () => {
    const tips = waterfallTips(
      {
        kind: 'waterfall',
        start: { label: 'Start', value: 100e6, text: '100M' },
        steps: [
          { key: 'a', label: 'Bounties', delta: 50e6, text: '+50M' },
          { key: 'b', label: 'Market', delta: -30e6, text: '−30M' },
        ],
        end: { label: 'Now', value: 120e6, text: '120M' },
        summary: '',
      },
      t
    );
    expect(tips.map((tip) => tip.title)).toEqual(['Start', 'Bounties', 'Market', 'Now']);
    expect(values(tips[2]!.rows)).toEqual({ Change: '−30M', 'Running total': '120M' });
    expect(tips[2]!.rows[0]!.tone).toBe('bad');
    expect(values(tips[3]!.rows)['vs start']).toMatch(/^\+20/);
  });
});

describe('punchcardTip', () => {
  it('names the EVE weekday and hour, gives its exact hour this week on both clocks, the count and share', () => {
    const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    grid[0]![14] = 3;
    grid[2]![1] = 9;
    const tip = punchcardTip(grid, 0, 14, NOW, t);
    expect(tip.title).toBe('Mon 14:00–15:00 EVE');
    expect(values(tip.rows)).toEqual({ Count: '3', 'Share of week': '25%' });
    expect(tip.when).toEqual({
      fromMs: Date.UTC(2026, 10, 30, 14),
      atMs: Date.UTC(2026, 10, 30, 15),
    });
    const { Start } = exact(tip);
    expect(Start![0]).toMatch(/Mon, Nov 30, 2026.*14:00 EVE$/);
    expect(Start![1]).toMatch(/9:00\sAM local$/);
  });
});

describe('ringTip', () => {
  const ring: RingChartModel = {
    kind: 'ring',
    fraction: 0.25,
    color: 'corpJob',
    centre: '6h',
    lines: ['Job', 'elapsed'],
    summary: '',
  };

  it('names what the ring counts down to and when, on both clocks, with progress and time left', () => {
    const tip = ringTip(
      {
        ...ring,
        time: {
          subject: 'Tatara',
          kind: 'Extracting',
          startMs: NOW - 2 * HOUR_MS,
          atMs: NOW + 6 * HOUR_MS,
        },
      },
      '#fff',
      NOW,
      t
    );
    expect(tip.title).toBe('Tatara');
    expect(tip.caption).toBe('Extracting');
    expect(values(tip.rows)).toEqual({ Progress: '25%', Duration: '8h 0m', Remaining: '6h 0m' });
    const { Start, End } = exact(tip);
    expect(Start).toEqual([
      expect.stringMatching(/Thu, Dec 3, 2026.*12:05 EVE$/),
      expect.stringMatching(/7:05\sAM local$/),
    ]);
    expect(End).toEqual([
      expect.stringMatching(/Thu, Dec 3, 2026.*20:05 EVE$/),
      expect.stringMatching(/3:05\sPM local$/),
    ]);
  });

  it('reads a ring with no start as one exact time', () => {
    const tip = ringTip(
      { ...ring, time: { subject: 'Efa', kind: 'Fuel', atMs: NOW + 3 * HOUR_MS } },
      '#fff',
      NOW,
      t
    );
    expect(tip.when).toEqual({ atMs: NOW + 3 * HOUR_MS });
    expect(values(tip.rows)).toEqual({ Progress: '25%', Remaining: '3h 0m' });
  });

  it('keeps a ratio ring as its lines and progress', () => {
    const tip = ringTip(ring, '#fff', NOW, t);
    expect(tip.title).toBe('Job');
    expect(tip.when).toBeUndefined();
    expect(tip.footer).toBe('elapsed');
  });
});

describe('agendaTip', () => {
  const row = {
    key: 'a',
    label: 'Tatara · Athanor',
    when: '1d 2h',
    clock: 'moonChunk' as const,
    tone: 'watch' as const,
  };

  it('gives an agenda row its kind, exact time on both clocks and countdown', () => {
    const tip = agendaTip({ ...row, atMs: NOW + DAY_MS + 2 * HOUR_MS }, NOW, t);
    expect(tip.title).toBe('Tatara · Athanor');
    expect(tip.caption).toBe('Moon chunks');
    expect(values(tip.rows)).toEqual({ In: '1d 2h' });
    expect(exact(tip, 'local').When).toEqual([
      expect.stringMatching(/Fri, Dec 4, 2026.*11:05\sAM local$/),
      expect.stringMatching(/16:05 EVE$/),
    ]);
  });

  it('reads an untimed row by its own when text', () => {
    const tip = agendaTip(row, NOW, t);
    expect(tip.when).toBeUndefined();
    expect(values(tip.rows)).toEqual({ When: '1d 2h' });
  });
});

describe('partTip and stackRowTip', () => {
  it('reads a donut or stack part as its value and share of the whole', () => {
    const tip = partTip({ label: 'Assets', value: 30, text: '12.3B' }, 120, '#fff', t);
    expect(tip.title).toBe('Assets');
    expect(values(tip.rows)).toEqual({ Value: '12.3B', Share: '25%' });
    expect(values(partTip({ label: 'Sell', value: 3 }, 4, '#fff', t).rows).Value).toBe('3');
  });

  it('reads a stacked row as its total and each part’s share, named by the legend', () => {
    const tip = stackRowTip(
      {
        key: 'r',
        label: 'Jita',
        text: '40',
        parts: [
          { key: 'ok', value: 30, color: 'accent' },
          { key: 'low', value: 10, color: 's4' },
          { key: 'out', value: 0, color: 'warning' },
        ],
      },
      [
        { key: 'ok', label: 'Stocked' },
        { key: 'low', label: 'Low' },
        { key: 'out', label: 'Out' },
      ],
      t
    );
    expect(values(tip.rows)).toEqual({ Total: '40', Stocked: '75%', Low: '25%' });
  });
});

describe('calendarTip', () => {
  it('names the EVE day and tones a losing day', () => {
    const tip = calendarTip(
      { dayMs: new Date(2026, 11, 1).getTime(), value: -2.5e6 },
      { kind: 'diverging', gain: 'g', loss: 'l' },
      t
    );
    expect(tip.title).toMatch(/Dec 1, 2026/);
    expect(tip.rows[0]).toMatchObject({ label: 'Net', tone: 'bad' });
  });
});

describe('routeTips', () => {
  it('names each stop by its place on the route, with security and kills', () => {
    const tips = routeTips(
      {
        kind: 'route',
        systems: [
          { key: 'a', name: 'Jita', security: 0.95, kills: 0 },
          { key: 'b', name: 'Niarja', security: 0.48, kills: 7, flag: 'Gank chokepoint' },
          { key: 'c', name: 'Amarr', security: 1 },
        ],
        showKills: true,
        labels: 'ends',
        summary: '',
      },
      t
    );
    expect(tips.map((tip) => tip.caption)).toEqual([
      'Start of route',
      'Jump 1 of 2',
      'Destination',
    ]);
    expect(values(tips[1]!.rows)).toEqual({ Security: '0.5', Kills: '7' });
    expect(tips[1]!.footer).toBe('Gank chokepoint');
  });
});
