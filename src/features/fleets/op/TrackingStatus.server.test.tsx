import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { opFixture } from '@/engine/fleets/testOps';
import type { FleetOp } from '@/engine/fleets/types';
import { renderPageRoute } from '@/test/renderPage';
import { seedCharacter } from '@/test/seed';
import { FleetOpPage } from '@/routes/FleetOpPage';

const server = vi.hoisted(() => ({
  read: vi.fn<() => Promise<number | null>>(),
  begin: vi.fn(),
  stop: vi.fn(async () => undefined),
}));
vi.mock('../serverTracking', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../serverTracking')>()),
  readServerTracking: server.read,
  beginServerTracking: server.begin,
  stopServerTracking: server.stop,
  takePendingServerTracking: async () => false,
}));

const LIVE = Date.now() - 3_600_000;

const show = async (patch: Partial<FleetOp> = {}) => {
  await db.fleetOps.put(
    opFixture({
      name: 'Home defence',
      startedAt: LIVE,
      audience: { kind: 'link', id: null, name: '' },
      ...patch,
    })
  );
  window.history.pushState({}, '', '/fleets/op-1');
  renderPageRoute('/fleets/:opId', <FleetOpPage />);
  await screen.findByRole('heading', { name: 'Home defence' });
};

describe('server tracking on the op page', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await db.fleetOps.clear();
    await seedCharacter(1, 'Creator');
    server.read.mockResolvedValue(null);
  });

  it('offers the boss "Use server tracking" and explains the permission and the 12 hour limit', async () => {
    const user = userEvent.setup();
    await show();
    expect(await screen.findByRole('button', { name: 'Use server tracking' })).toBeInTheDocument();
    await user.hover(screen.getByRole('button', { name: 'What server tracking does' }));
    const tip = await screen.findByRole('tooltip');
    expect(tip).toHaveTextContent(/stops by itself after 12 hours/i);
    expect(tip).toHaveTextContent(/adds it to any permissions you already gave/i);
  });

  it('starts server tracking and switches the local tab to off, so two readers never fight', async () => {
    const user = userEvent.setup();
    server.begin.mockResolvedValue({ outcome: 'started', until: LIVE + 12 * 3_600_000 });
    await show({ trackStatus: 'tracking' });
    await user.click(await screen.findByRole('button', { name: 'Use server tracking' }));
    await waitFor(() => expect(server.begin).toHaveBeenCalledWith(1, 'op-1'));
    await waitFor(async () => expect((await db.fleetOps.get('op-1'))?.trackStatus).toBe('off'));
  });

  it('shows the time left and that it stops by itself, and stops it on request', async () => {
    const user = userEvent.setup();
    server.read.mockResolvedValue(Date.now() + 11 * 3_600_000 + 40 * 60_000);
    await show();
    expect(await screen.findByText('Tracking on server')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/stops by itself in 11h (39|40)m/);
    expect(screen.getByRole('status')).toHaveTextContent('12 hours');
    await user.click(screen.getByRole('button', { name: 'Stop tracking' }));
    await waitFor(() => expect(server.stop).toHaveBeenCalledWith(1, 'op-1'));
  });

  it('says so when it could not change, and offers nothing on a Private op or to a member', async () => {
    const user = userEvent.setup();
    server.begin.mockRejectedValue(new Error('offline'));
    await show();
    await user.click(await screen.findByRole('button', { name: 'Use server tracking' }));
    expect(await screen.findByText(/didn't change/i)).toBeInTheDocument();
  });

  it('is not offered on a Private op', async () => {
    await show({ audience: { kind: 'private', id: null, name: '' } });
    expect(screen.queryByRole('button', { name: 'Use server tracking' })).not.toBeInTheDocument();
  });

  it('is not offered to a member who is not the fleet boss', async () => {
    await show({ characterId: 9, bossId: 9, bossName: 'Kade' });
    expect(screen.queryByRole('button', { name: 'Use server tracking' })).not.toBeInTheDocument();
  });
});
