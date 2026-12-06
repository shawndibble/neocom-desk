// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOUR_MS } from '@/lib/age';
import { DESTINATION_TTL_MS, hasDestination, useWaypointDestination } from './waypointDestination';

beforeEach(() => {
  localStorage.clear();
  useWaypointDestination.setState({ markedAt: {} });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useWaypointDestination', () => {
  it('tracks characters independently', () => {
    useWaypointDestination.getState().mark(1);
    const { markedAt } = useWaypointDestination.getState();
    expect(hasDestination(markedAt, 1)).toBe(true);
    expect(hasDestination(markedAt, 2)).toBe(false);
    expect(hasDestination(markedAt, null)).toBe(false);
  });

  it('forgets a character on clear and ignores one never marked', () => {
    useWaypointDestination.getState().mark(1);
    useWaypointDestination.getState().clear(2);
    expect(hasDestination(useWaypointDestination.getState().markedAt, 1)).toBe(true);
    useWaypointDestination.getState().clear(1);
    expect(hasDestination(useWaypointDestination.getState().markedAt, 1)).toBe(false);
  });

  it('stops counting a destination once it is older than the window', () => {
    vi.useFakeTimers();
    useWaypointDestination.getState().mark(1);
    vi.advanceTimersByTime(DESTINATION_TTL_MS - HOUR_MS);
    expect(hasDestination(useWaypointDestination.getState().markedAt, 1)).toBe(true);
    vi.advanceTimersByTime(2 * HOUR_MS);
    expect(hasDestination(useWaypointDestination.getState().markedAt, 1)).toBe(false);
  });

  it('survives a reload', async () => {
    useWaypointDestination.getState().mark(1);
    vi.resetModules();
    const reloaded = await import('./waypointDestination');
    expect(reloaded.hasDestination(reloaded.useWaypointDestination.getState().markedAt, 1)).toBe(
      true
    );
  });

  it('drops expired and implausible saved entries on load', async () => {
    const now = Date.now();
    localStorage.setItem(
      'waypointDestinations',
      JSON.stringify({
        1: now - DESTINATION_TTL_MS - 1,
        2: now + HOUR_MS,
        3: now - HOUR_MS,
      })
    );
    vi.resetModules();
    const reloaded = await import('./waypointDestination');
    expect(Object.keys(reloaded.useWaypointDestination.getState().markedAt)).toEqual(['3']);
  });

  it('keeps only well-formed entries from valid JSON of the wrong shape', async () => {
    const now = Date.now();
    for (const saved of ['null', '5', '[1]', JSON.stringify({ 1: 'x', 2: now })]) {
      localStorage.setItem('waypointDestinations', saved);
      vi.resetModules();
      const reloaded = await import('./waypointDestination');
      const keys = Object.keys(reloaded.useWaypointDestination.getState().markedAt);
      expect(keys).toEqual(saved.includes('"x"') ? ['2'] : []);
    }
  });

  it('picks up a change another tab made', () => {
    localStorage.setItem('waypointDestinations', JSON.stringify({ 4: Date.now() }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'waypointDestinations' }));
    expect(hasDestination(useWaypointDestination.getState().markedAt, 4)).toBe(true);
  });

  it('ignores a damaged saved value', async () => {
    localStorage.setItem('waypointDestinations', '{"1":"x","2":');
    vi.resetModules();
    const reloaded = await import('./waypointDestination');
    expect(reloaded.useWaypointDestination.getState().markedAt).toEqual({});
  });
});
