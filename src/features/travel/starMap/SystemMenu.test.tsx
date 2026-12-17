import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import '@/i18n';
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/ContextMenu';
import { db } from '@/db';
import type { MapSystem } from '@/engine/starMap/model';
import { useAvoidedSystems } from '@/features/route/avoidedSystems';
import { useAvoidedSystemsEnabled } from '@/features/route/routeRules';
import { useTripParams } from '../useTripRoute';
import { useJumpDriveRange } from './jumpDrive/jumpDriveStore';
import { mapTrip } from './starMapContext';
import { SystemMenu } from './SystemMenu';

const JITA = 30000142;
const AMARR = 30002187;
const RENS = 30002510;

const rens: MapSystem = {
  id: RENS,
  name: 'Rens',
  security: 0.9,
  x: 0,
  y: 0,
  regionId: 1,
  constellationId: 1,
};

function Search() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function Map() {
  const trip = useTripParams();
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div data-testid="map" />
      </ContextMenuTrigger>
      <SystemMenu
        system={rens}
        anchorX={10}
        anchorY={10}
        trip={mapTrip(trip, { kind: 'incomplete' })}
      />
    </ContextMenu>
  );
}

function renderAt(query: string) {
  render(
    <MemoryRouter initialEntries={[`/travel/map${query}`]}>
      <Map />
      <Search />
    </MemoryRouter>
  );
}

const param = (key: string) =>
  new URLSearchParams(screen.getByTestId('search').textContent ?? '').get(key);

const openMenu = () => fireEvent.contextMenu(screen.getByTestId('map'));

beforeEach(async () => {
  await db.settings.clear();
  useAvoidedSystems.setState({ value: [], hydrated: false });
  useAvoidedSystemsEnabled.setState({ value: false, hydrated: false });
  useJumpDriveRange.setState({ originId: null });
});

describe('Star Map system menu', () => {
  it('lists the panel actions, each naming the system, in order', () => {
    renderAt(`?from=${JITA}`);
    openMenu();
    const items = [...screen.getByRole('menu').querySelectorAll('[role^="menuitem"]')];
    const names = items.map((item) => item.getAttribute('aria-label') ?? item.textContent);
    expect(names).toEqual([
      'Add Rens as a stop',
      'Start your trip in Rens',
      'Avoid Rens',
      'Add note',
      'Mark area›',
      'Jump Drive Range from here',
      'Set waypoint in game',
      'Place info',
      'Rens on zKillboard (opens in a new tab)',
      'Rens on DOTLAN (opens in a new tab)',
    ]);
  });

  it('marks an area around the system at a chosen radius, then turns it off', async () => {
    renderAt(`?from=${JITA}`);
    openMenu();
    const trigger = screen.getByRole('menuitem', { name: 'Mark area' });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'ArrowRight' });
    fireEvent.click(await screen.findByRole('menuitemradio', { name: '3 jumps' }));
    await waitFor(() => expect(param('area')).toBe(`${RENS}`));
    expect(param('areaJumps')).toBe('3');
    openMenu();
    const again = screen.getByRole('menuitem', { name: 'Mark area' });
    again.focus();
    fireEvent.keyDown(again, { key: 'ArrowRight' });
    expect(await screen.findByRole('menuitemradio', { name: '3 jumps' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Off' }));
    await waitFor(() => expect(param('area')).toBeNull());
  });

  it('adds the system as a stop, then removes it', async () => {
    renderAt(`?from=${JITA}&stops=${AMARR}`);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add Rens as a stop' }));
    await waitFor(() => expect(param('stops')).toBe(`${AMARR},${RENS}`));
    openMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove Rens from your stops' }));
    await waitFor(() => expect(param('stops')).toBe(`${AMARR}`));
  });

  it('avoids the system, then stops avoiding it', async () => {
    renderAt(`?from=${JITA}`);
    openMenu();
    const avoid = screen.getByRole('menuitemcheckbox', { name: 'Avoid Rens' });
    expect(avoid).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(avoid);
    await waitFor(() => expect(useAvoidedSystems.getState().value).toEqual([RENS]));
    expect(useAvoidedSystemsEnabled.getState().value).toBe(true);
    openMenu();
    const avoided = await screen.findByRole('menuitemcheckbox', { name: 'Avoid Rens' });
    expect(avoided).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(avoided);
    await waitFor(() => expect(useAvoidedSystems.getState().value).toEqual([]));
  });

  it('turns on Jump Drive Range from the system', () => {
    renderAt('');
    openMenu();
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Jump Drive Range from here' }));
    expect(useJumpDriveRange.getState().originId).toBe(RENS);
  });

  it('opens Place Info for the system', async () => {
    renderAt('');
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Place info' }));
    await waitFor(() => expect(param('info')).toContain(`${RENS}`));
  });

  it('opens the note editor after the menu closes', async () => {
    renderAt('');
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add note' }));
    expect(await screen.findByRole('dialog', { name: /Rens/ })).toBeInTheDocument();
  });
});
