import { describe, expect, it } from 'vitest';
import type { CharacterBoardItem, CharacterBoardItemKind } from './board';
import { boardTimelineLanes, clockProgress, downtimeWindows } from './boardTimeline';
import { HOUR_MS as HOUR } from '@/lib/age';

const NOW = Date.UTC(2026, 10, 29, 8, 0, 0);

function item(
  id: string,
  kind: CharacterBoardItemKind,
  deadlineMs: number,
  startMs?: number
): CharacterBoardItem {
  return {
    id: `${kind}:${id}`,
    sourceId: id,
    kind,
    subject: id,
    detail: '',
    deadlineMs,
    startMs,
    remainingMs: deadlineMs - NOW,
    response: null,
    important: false,
  };
}

describe('boardTimelineLanes', () => {
  const window = { fromMs: NOW - 2 * HOUR, toMs: NOW + 48 * HOUR };

  it('puts one lane per kind, the lane with the soonest clock first', () => {
    const lanes = boardTimelineLanes(
      [
        item('fleet', 'calendarEvent', NOW + 20 * HOUR),
        item('job', 'industryJob', NOW + 5 * HOUR, NOW - 6 * HOUR),
        item('job2', 'industryJob', NOW + 30 * HOUR, NOW + 2 * HOUR),
      ],
      window
    );
    expect(lanes.map((lane) => lane.kind)).toEqual(['industryJob', 'calendarEvent']);
    expect(lanes[0]!.marks.map((mark) => mark.key)).toEqual([
      'industryJob:job',
      'industryJob:job2',
    ]);
  });

  it('keeps a start only when it is before the deadline', () => {
    const [lane] = boardTimelineLanes(
      [item('bad', 'skillTraining', NOW + HOUR, NOW + 2 * HOUR)],
      window
    );
    expect(lane!.marks[0]!.startMs).toBeUndefined();
  });

  it('drops clocks that end before the window or start after it', () => {
    const lanes = boardTimelineLanes(
      [
        item('gone', 'calendarEvent', NOW - 5 * HOUR),
        item('later', 'calendarEvent', NOW + 60 * HOUR),
        item('running', 'skillTraining', NOW + 70 * HOUR, NOW - 10 * HOUR),
      ],
      window
    );
    expect(lanes.map((lane) => lane.marks.map((mark) => mark.key))).toEqual([
      ['skillTraining:running'],
    ]);
  });

  it('stacks clocks that overlap in time onto separate rows of their lane', () => {
    const [lane] = boardTimelineLanes(
      [
        item('a', 'industryJob', NOW + 10 * HOUR, NOW - 4 * HOUR),
        item('b', 'industryJob', NOW + 20 * HOUR, NOW + 2 * HOUR),
        item('c', 'industryJob', NOW + 30 * HOUR, NOW + 12 * HOUR),
      ],
      window
    );
    expect(lane!.marks.map((mark) => [mark.key, mark.row])).toEqual([
      ['industryJob:a', 0],
      ['industryJob:b', 1],
      ['industryJob:c', 0],
    ]);
    expect(lane!.rows).toBe(2);
  });

  it('gives a deadline with no start a little room so two at once do not cover each other', () => {
    const [lane] = boardTimelineLanes(
      [item('a', 'calendarEvent', NOW + 10 * HOUR), item('b', 'calendarEvent', NOW + 10.2 * HOUR)],
      window
    );
    expect(lane!.marks.map((mark) => mark.row)).toEqual([0, 1]);
  });

  it('drops what does not fit in the row cap and says how many', () => {
    const [lane] = boardTimelineLanes(
      [1, 2, 3, 4].map((n) => item(`j${n}`, 'industryJob', NOW + 20 * HOUR, NOW - n * HOUR)),
      window,
      Infinity,
      3
    );
    expect(lane!.rows).toBe(3);
    expect(lane!.marks).toHaveLength(3);
    expect(lane!.hidden).toBe(1);
  });

  it('keeps only the first lanes when a cap is given', () => {
    const lanes = boardTimelineLanes(
      [
        item('a', 'calendarEvent', NOW + 3 * HOUR),
        item('b', 'industryJob', NOW + 1 * HOUR),
        item('c', 'orderExpiry', NOW + 2 * HOUR),
      ],
      window,
      2
    );
    expect(lanes.map((lane) => lane.kind)).toEqual(['industryJob', 'orderExpiry']);
  });
});

describe('downtimeWindows', () => {
  it('marks 11:00 to 11:15 EVE time each day the window touches', () => {
    expect(downtimeWindows(NOW, NOW + 30 * HOUR)).toEqual([
      { fromMs: Date.UTC(2026, 10, 29, 11), toMs: Date.UTC(2026, 10, 29, 11, 15) },
      { fromMs: Date.UTC(2026, 10, 30, 11), toMs: Date.UTC(2026, 10, 30, 11, 15) },
    ]);
  });

  it('includes a downtime already under way at the start', () => {
    const start = Date.UTC(2026, 10, 29, 11, 5);
    expect(downtimeWindows(start, start + HOUR)).toEqual([
      { fromMs: Date.UTC(2026, 10, 29, 11), toMs: Date.UTC(2026, 10, 29, 11, 15) },
    ]);
  });
});

describe('clockProgress', () => {
  it('is the elapsed share of a clock with a start', () => {
    expect(clockProgress(item('j', 'industryJob', NOW + 2 * HOUR, NOW - 6 * HOUR), NOW)).toEqual({
      fraction: 0.75,
      basis: 'elapsed',
    });
  });

  it('is the share of the next 24 hours already passed for a bare deadline', () => {
    expect(clockProgress(item('e', 'calendarEvent', NOW + 6 * HOUR), NOW)).toEqual({
      fraction: 0.75,
      basis: 'day',
    });
  });

  it('stays between 0 and 1', () => {
    expect(clockProgress(item('far', 'calendarEvent', NOW + 90 * HOUR), NOW).fraction).toBe(0);
    expect(clockProgress(item('past', 'calendarEvent', NOW - HOUR), NOW).fraction).toBe(1);
  });
});
