import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { ROUTE_SHIP_KEY, useRouteShipMass, useRouteShipTypeId } from './routeShip';

const sde = vi.hoisted(() => ({ ships: vi.fn(), holes: vi.fn() }));
vi.mock('@/sde/loadSde', () => ({ loadShipMass: sde.ships, loadWormholeMass: sde.holes }));

describe('useRouteShipMass', () => {
  beforeEach(async () => {
    await db.settings.put({ key: ROUTE_SHIP_KEY, value: 587 });
    useRouteShipTypeId.setState({ hydrated: false });
    sde.holes.mockResolvedValue({});
  });

  it('turns ready when the mass tables fail, and Retry brings the saved ship back', async () => {
    sde.ships.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useRouteShipMass());
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.ready).toBe(true);
    expect(result.current.ship).toBeNull();
    expect(result.current.retrying).toBe(false);

    sde.ships.mockResolvedValueOnce({ 587: ['Rifter', 25, 1_067_000] });
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.ship?.name).toBe('Rifter'));
    expect(result.current.failed).toBe(false);
    expect(result.current.ready).toBe(true);
  });
});
