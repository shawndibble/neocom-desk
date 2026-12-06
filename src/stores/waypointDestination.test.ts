import { beforeEach, describe, expect, it } from 'vitest';
import { useWaypointDestination } from './waypointDestination';

beforeEach(() => {
  useWaypointDestination.setState({ withDestination: new Set() });
});

describe('useWaypointDestination', () => {
  it('tracks characters independently', () => {
    useWaypointDestination.getState().mark(1);
    const { withDestination } = useWaypointDestination.getState();
    expect(withDestination.has(1)).toBe(true);
    expect(withDestination.has(2)).toBe(false);
  });

  it('forgets a character on clear and ignores one never marked', () => {
    useWaypointDestination.getState().mark(1);
    useWaypointDestination.getState().clear(2);
    expect(useWaypointDestination.getState().withDestination.has(1)).toBe(true);
    useWaypointDestination.getState().clear(1);
    expect(useWaypointDestination.getState().withDestination.has(1)).toBe(false);
  });
});
