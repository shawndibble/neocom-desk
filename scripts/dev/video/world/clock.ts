import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../../src/lib/age';
import { utcDay } from '../../../../src/engine/localDay';

export interface Span {
  days?: number;
  hours?: number;
  minutes?: number;
}

export const sceneClock = (startMs: number, wallNow: () => number = Date.now) => {
  const realStart = wallNow();
  const now = (): number => startMs + (wallNow() - realStart);
  const dayStart = Math.floor(startMs / DAY_MS) * DAY_MS;
  return {
    now,
    ago: ({ days = 0, hours = 0, minutes = 0 }: Span): number =>
      startMs - (days * DAY_MS + hours * HOUR_MS + minutes * MINUTE_MS),
    at: (hour: number, minute = 0, dayOffset = 0): number =>
      dayStart + dayOffset * DAY_MS + hour * HOUR_MS + minute * MINUTE_MS,
    day: (): string => utcDay(startMs),
  };
};

let worldClock: ReturnType<typeof sceneClock> | null = null;

export const setWorldNow = (startMs: number, wallNow: () => number = Date.now): void => {
  worldClock = sceneClock(startMs, wallNow);
};

export const resetWorldNow = (): void => {
  worldClock = null;
};

export const worldNow = (): number => (worldClock ? worldClock.now() : Date.now());
