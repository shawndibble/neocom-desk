import { createInstance } from 'i18next';
import { describe, expect, it } from 'vitest';
import en from '@/i18n/locales/en.json';
import { HOUR_MS, DAY_MS } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import {
  calendarTip,
  punchcardTip,
  routeTips,
  timelineTip,
  tipClock,
  waterfallTips,
  whenRows,
} from './tipContent';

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
const values = (rows: { label: string; value: string }[]) =>
  Object.fromEntries(rows.map((row) => [row.label, row.value]));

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
  it('names the weekday and hour on both clocks, the count and its share of the week', () => {
    const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    grid[0]![14] = 3;
    grid[2]![1] = 9;
    const tip = punchcardTip(grid, 0, 14, 'UTC', NOW, t, NEW_YORK);
    expect(tip.title).toBe('Mon 14:00–15:00 EVE');
    expect(values(tip.rows)).toMatchObject({ Count: '3', 'Share of week': '25%' });
    expect(values(tip.rows)['Your time']).toMatch(/^Mon 0?9:00\sAM–10:00\sAM local$/);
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
