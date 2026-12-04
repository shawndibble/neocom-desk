import { afterEach, describe, expect, it } from 'vitest';
import { resetWorldNow, sceneClock, setWorldNow, worldNow } from './clock';

const START = Date.UTC(2026, 10, 28, 12, 0, 0);

describe('sceneClock', () => {
  it('starts at the scene time and advances with real time', () => {
    let real = 1_000;
    const clock = sceneClock(START, () => real);
    expect(clock.now()).toBe(START);
    real += 5_000;
    expect(clock.now()).toBe(START + 5_000);
  });

  it('ago counts back from the scene time', () => {
    const clock = sceneClock(START, () => 0);
    expect(clock.ago({ hours: 2, minutes: 30 })).toBe(START - 9_000_000);
    expect(clock.ago({ days: 1 })).toBe(START - 86_400_000);
  });

  it('at places a clock time on a day relative to the scene day', () => {
    const clock = sceneClock(START, () => 0);
    expect(clock.at(19, 30)).toBe(Date.UTC(2026, 10, 28, 19, 30));
    expect(clock.at(9, 0, 1)).toBe(Date.UTC(2026, 10, 29, 9, 0));
    expect(clock.at(22, 0, -1)).toBe(Date.UTC(2026, 10, 27, 22, 0));
  });

  it('day is the UTC calendar day of the scene', () => {
    expect(sceneClock(START, () => 0).day()).toBe('2026-11-28');
  });
});

describe('worldNow', () => {
  afterEach(() => resetWorldNow());

  it('follows the real clock until a scene sets one', () => {
    const before = Date.now();
    const value = worldNow();
    expect(value).toBeGreaterThanOrEqual(before);
    expect(value).toBeLessThan(before + 1_000);
  });

  it('starts at the scene time and advances with real time once set', () => {
    let real = 10_000;
    setWorldNow(START, () => real);
    expect(worldNow()).toBe(START);
    real += 2_500;
    expect(worldNow()).toBe(START + 2_500);
  });

  it('resetWorldNow goes back to the real clock', () => {
    setWorldNow(START, () => 0);
    resetWorldNow();
    expect(worldNow()).toBeGreaterThan(START);
  });
});
