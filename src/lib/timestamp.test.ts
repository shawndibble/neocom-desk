import { describe, expect, it } from 'vitest';
import {
  formatCalendarTimestamp,
  formatDateOnly,
  formatFullTimestamp,
  formatTimeOfDay,
  formatTimestamp,
  splitTimestamp,
} from './timestamp';

const SAMPLE = new Date('2026-09-06T14:30:45.000Z');

const SECONDS = /\d{1,2}:\d{2}:\d{2}/;

describe('formatTimestamp', () => {
  it('renders date and time without seconds', () => {
    expect(formatTimestamp(SAMPLE)).toBe(
      SAMPLE.toLocaleString(undefined, {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    );
  });

  it('never renders seconds, whatever the host locale', () => {
    expect(formatTimestamp(SAMPLE)).not.toMatch(SECONDS);
  });
});

describe('formatCalendarTimestamp', () => {
  it('renders month, day and time without year or seconds', () => {
    expect(formatCalendarTimestamp(SAMPLE)).toBe(
      SAMPLE.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    );
  });

  it('omits the year and the seconds, whatever the host locale', () => {
    expect(formatCalendarTimestamp(SAMPLE)).not.toMatch(/\d{4}/);
    expect(formatCalendarTimestamp(SAMPLE)).not.toMatch(SECONDS);
  });
});

describe('formatFullTimestamp', () => {
  it('renders weekday, date with year and time, without seconds', () => {
    const text = formatFullTimestamp(SAMPLE, 'UTC');
    expect(text).toMatch(/Sun/);
    expect(text).toMatch(/2026/);
    expect(text).toMatch(/\b14:30\b/);
    expect(text).not.toMatch(SECONDS);
  });

  it('follows the zone it is given', () => {
    expect(formatFullTimestamp(SAMPLE, 'America/New_York')).toMatch(/10:30/);
  });
});

describe('formatTimeOfDay', () => {
  it('renders hours and minutes only', () => {
    expect(formatTimeOfDay(SAMPLE)).toBe(
      SAMPLE.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    );
    expect(formatTimeOfDay(SAMPLE)).not.toMatch(SECONDS);
  });
});

describe('formatDateOnly', () => {
  it('renders the calendar date with no time at all', () => {
    expect(formatDateOnly(SAMPLE)).toBe(
      SAMPLE.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      })
    );
    expect(formatDateOnly(SAMPLE)).not.toMatch(/\d{1,2}:\d{2}/);
  });

  it('honours an explicit time zone, so a late-UTC instant can fall on another day', () => {
    const lateUtc = new Date('2026-09-06T23:30:00.000Z');
    expect(formatDateOnly(lateUtc, 'UTC')).not.toBe(formatDateOnly(lateUtc, 'Asia/Tokyo'));
  });
});

describe('EVE time is a 24-hour clock', () => {
  const afternoon = new Date('2026-09-06T13:28:00.000Z');
  const justAfterMidnight = new Date('2026-09-07T00:05:00.000Z');
  const NOT_12_HOUR = /\b(AM|PM)\b/i;

  it('renders UTC times as 13:28, never 01:28 PM, on every formatter', () => {
    expect(formatTimestamp(afternoon, 'UTC')).toMatch(/\b13:28\b/);
    expect(formatCalendarTimestamp(afternoon, 'UTC')).toMatch(/\b13:28\b/);
    expect(formatTimeOfDay(afternoon, 'UTC')).toBe('13:28');
    expect(splitTimestamp(afternoon, 'UTC').time).toBe('13:28');
    for (const text of [
      formatTimestamp(afternoon, 'UTC'),
      formatCalendarTimestamp(afternoon, 'UTC'),
      formatTimeOfDay(afternoon, 'UTC'),
    ]) {
      expect(text).not.toMatch(NOT_12_HOUR);
    }
  });

  it('reads the first minutes after midnight as 00:05, not 24:05', () => {
    expect(formatTimeOfDay(justAfterMidnight, 'UTC')).toBe('00:05');
    expect(formatTimestamp(justAfterMidnight, 'UTC')).not.toMatch(/\b24:/);
    const split = splitTimestamp(justAfterMidnight, 'UTC');
    expect(split.time).toMatch(/^0?0:05$/);
    expect(split.date + split.time).toBe(formatTimestamp(justAfterMidnight, 'UTC'));
  });

  it('leaves the viewer-locale clock alone when no zone is given', () => {
    expect(formatTimeOfDay(afternoon)).toBe(
      afternoon.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    );
  });
});

describe('formatters are reused without leaking between zones and clocks', () => {
  const afternoon = new Date('2026-09-06T13:28:00.000Z');
  const local = () =>
    afternoon.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  it('keeps the 24-hour EVE clock apart from the viewer clock', () => {
    expect(formatTimeOfDay(afternoon, 'UTC')).toBe('13:28');
    expect(formatTimeOfDay(afternoon)).toBe(local());
    expect(formatTimeOfDay(afternoon, 'UTC')).toBe('13:28');
  });

  it('answers each zone it is given, in any order', () => {
    const utc = formatFullTimestamp(afternoon, 'UTC');
    expect(formatFullTimestamp(afternoon, 'America/New_York')).toMatch(/9:28/);
    expect(formatFullTimestamp(afternoon, 'UTC')).toBe(utc);
  });

  it('follows a host time zone that changes while the app is open', () => {
    const before = formatTimestamp(afternoon);
    process.env.TZ = 'Asia/Tokyo';
    try {
      expect(formatTimestamp(afternoon)).not.toBe(before);
      expect(formatTimestamp(afternoon)).toBe(formatTimestamp(afternoon, 'Asia/Tokyo'));
    } finally {
      process.env.TZ = 'UTC';
    }
  });

  it('tells apart two host zones that share an offset on different dates', () => {
    const summer = new Date('2026-07-01T12:00:00.000Z');
    const winter = new Date('2026-01-01T12:00:00.000Z');
    try {
      process.env.TZ = 'Europe/London';
      formatTimestamp(summer);
      process.env.TZ = 'Europe/Berlin';
      expect(formatTimestamp(winter)).toBe(formatTimestamp(winter, 'Europe/Berlin'));
    } finally {
      process.env.TZ = 'UTC';
    }
  });

  it('answers an invalid date with text instead of throwing', () => {
    expect(formatTimestamp(new Date(Number.NaN))).toBe('Invalid Date');
  });
});
