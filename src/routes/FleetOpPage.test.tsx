import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db';
import { EMPTY_ATTENDANCE } from '@/engine/fleets/attendance';
import { opFixture, signUpFixture } from '@/engine/fleets/testOps';
import type { FleetOp } from '@/engine/fleets/types';
import { renderPageRoute } from '@/test/renderPage';
import { seedCharacter } from '@/test/seed';
import { FleetOpPage } from './FleetOpPage';

const show = async (patch: Partial<FleetOp>, search = '') => {
  await db.fleetOps.put(opFixture({ name: 'Home defence', ...patch }));
  window.history.pushState({}, '', `/fleets/op-1${search}`);
  renderPageRoute('/fleets/:opId', <FleetOpPage />);
  await screen.findByRole('heading', { name: 'Home defence' });
};

const seen = {
  ...EMPTY_ATTENDANCE,
  lastReadAt: 3_600_000,
  pilots: [{ characterId: 2, spans: [{ from: 0, to: 3_600_000, shipTypeId: 1, systemId: 1 }] }],
};

describe('FleetOpPage', () => {
  beforeEach(async () => {
    await db.fleetOps.clear();
    await seedCharacter(1, 'Creator');
  });

  it('gives the creator of a planned op tracking and edit controls', async () => {
    await show({});
    expect(screen.getByRole('button', { name: 'Start tracking' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More actions' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Attendance' })).not.toBeInTheDocument();
  });

  it('hides creator controls from everyone else and offers to sign up', async () => {
    await show({ characterId: 9, bossId: 9 });
    expect(screen.getByRole('button', { name: 'Sign up' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start tracking' })).not.toBeInTheDocument();
  });

  it('says a cancelled op is cancelled', async () => {
    await show({ cancelledAt: 1 });
    expect(screen.getByText('This op was cancelled. Nothing is tracked.')).toBeInTheDocument();
  });

  it('lists sign-ups with the waitlist under them', async () => {
    await show(
      { startedAt: 0, signUps: [signUpFixture(2)], waiting: [signUpFixture(3)] },
      '?tab=signups'
    );
    expect(screen.getByRole('table', { name: 'Sign-ups' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Waitlist' })).toBeInTheDocument();
  });

  it('shows attendance with walk-ins marked', async () => {
    await show({ startedAt: 0, endedAt: 3_600_000, attendance: seen }, '?tab=attendance');
    expect(screen.getByRole('table', { name: 'Attendance' })).toBeInTheDocument();
    expect(screen.getByText('No sign-up')).toBeInTheDocument();
  });

  it('sums up a finished op', async () => {
    await show({ startedAt: 0, endedAt: 3_600_000, attendance: seen }, '?tab=summary');
    expect(screen.getByRole('button', { name: 'Copy report' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Split payout' })).toBeInTheDocument();
  });
});
