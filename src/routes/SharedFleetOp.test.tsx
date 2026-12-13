import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db';
import '@/i18n';
import { opFixture, signUpFixture } from '@/engine/fleets/testOps';
import type { FleetAudience } from '@/engine/fleets/types';
import { SharedFleetOp } from './SharedFleetOp';

const fit = {
  id: 'f',
  name: 'Shield Drake',
  shipTypeId: 24698,
  role: 'dps' as const,
  wanted: 5,
  eft: '',
};

const show = async (audience: FleetAudience) => {
  await db.fleetOps.put(
    opFixture({ name: 'Home defence', audience, fits: [fit], signUps: [signUpFixture(2)] })
  );
  render(
    <MemoryRouter initialEntries={['/share/fleet/op-1']}>
      <Routes>
        <Route path="/share/fleet/:opId" element={<SharedFleetOp />} />
      </Routes>
    </MemoryRouter>
  );
};

describe('SharedFleetOp', () => {
  beforeEach(async () => {
    await db.fleetOps.clear();
  });

  it('shows the op without naming who signed up', async () => {
    await show({ kind: 'link', id: null, name: '' });
    expect(await screen.findByText('A fleet op run by Creator.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText(signUpFixture(2).name)).not.toBeInTheDocument();
  });

  it('shows the doctrine fits, what is wanted and the state', async () => {
    await show({ kind: 'link', id: null, name: '' });
    expect(await screen.findByText('Shield Drake')).toBeInTheDocument();
    expect(screen.getByText('DPS')).toBeInTheDocument();
    expect(screen.getByText('5 wanted')).toBeInTheDocument();
    expect(screen.getByText('Planned')).toBeInTheDocument();
    expect(screen.getByText(/EVE/, { selector: 'dd, dd *' })).toBeInTheDocument();
  });

  it('gives nothing away for an op that is not public', async () => {
    await show({ kind: 'private', id: null, name: '' });
    expect(await screen.findByText('Fleet op not available')).toBeInTheDocument();
    expect(screen.queryByText('Home defence')).not.toBeInTheDocument();
  });
});
