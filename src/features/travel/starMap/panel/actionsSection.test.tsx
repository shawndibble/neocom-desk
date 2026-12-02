import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import '@/i18n';
import { db } from '@/db';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { useAvoidedSystems } from '@/features/route/avoidedSystems';
import { useAvoidedSystemsEnabled } from '@/features/route/routeRules';
import securityLayer from '../layers/securityLayer';
import { mapTrip } from '../starMapContext';
import { useTripParams } from '../../useTripRoute';
import ActionsSection from './actionsSection';

const JITA = 30000142;
const AMARR = 30002187;
const RENS = 30002510;

const system = (id: number, name: string): MapSystem => ({
  id,
  name,
  security: 0.9,
  x: 0,
  y: 0,
  regionId: 1,
  constellationId: 1,
});

function Search() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function Panel({ target }: { target: MapSystem }) {
  const trip = useTripParams();
  return (
    <ActionsSection
      system={target}
      model={{} as StarMapModel}
      layer={securityLayer}
      data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
      trip={mapTrip(trip, { kind: 'incomplete' })}
    />
  );
}

function renderAt(query: string, target: MapSystem) {
  return render(
    <MemoryRouter initialEntries={[`/travel/map${query}`]}>
      <Panel target={target} />
      <Search />
    </MemoryRouter>
  );
}

const param = (key: string) =>
  new URLSearchParams(screen.getByTestId('search').textContent ?? '').get(key);

beforeEach(async () => {
  await db.settings.clear();
  useAvoidedSystems.setState({ value: [], hydrated: false });
  useAvoidedSystemsEnabled.setState({ value: false, hydrated: false });
});

describe('Star Map panel action tiles', () => {
  it('adds a stop, then removes it, keeping the trip in the link', async () => {
    renderAt(`?from=${JITA}&stops=${AMARR}`, system(RENS, 'Rens'));
    fireEvent.click(screen.getByRole('button', { name: 'Add Rens as a stop' }));
    await waitFor(() => expect(param('stops')).toBe(`${AMARR},${RENS}`));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Rens from your stops' }));
    await waitFor(() => expect(param('stops')).toBe(`${AMARR}`));
  });

  it('sets the start, taking the system off the stops', async () => {
    renderAt(`?from=${JITA}&stops=${AMARR},${RENS}`, system(RENS, 'Rens'));
    fireEvent.click(screen.getByRole('button', { name: 'Start your trip in Rens' }));
    await waitFor(() => expect(param('from')).toBe(`${RENS}`));
    expect(param('stops')).toBe(`${AMARR}`);
  });

  it('cannot add the start as a stop or avoid it', () => {
    renderAt(`?from=${JITA}`, system(JITA, 'Jita'));
    expect(screen.getByRole('button', { name: 'Add Jita as a stop' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(screen.getByRole('button', { name: 'Avoid Jita' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('toggles Avoid, turning the avoid list on', async () => {
    renderAt(`?from=${JITA}`, system(RENS, 'Rens'));
    const avoid = screen.getByRole('button', { name: 'Avoid Rens' });
    expect(avoid).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(avoid);
    await waitFor(() => expect(avoid).toHaveAttribute('aria-pressed', 'true'));
    expect(avoid).toHaveTextContent('Avoided');
    expect(useAvoidedSystems.getState().value).toEqual([RENS]);
    expect(useAvoidedSystemsEnabled.getState().value).toBe(true);
    fireEvent.click(avoid);
    await waitFor(() => expect(avoid).toHaveAttribute('aria-pressed', 'false'));
    expect(useAvoidedSystems.getState().value).toEqual([]);
  });

  it('says why Waypoint is unavailable without a Character', () => {
    renderAt('', system(RENS, 'Rens'));
    const waypoint = screen.getByRole('button', { name: 'Set destination in game: Rens' });
    expect(waypoint).toHaveAttribute('aria-disabled', 'true');
    expect(waypoint).toHaveAccessibleDescription(/.+/);
  });
});
