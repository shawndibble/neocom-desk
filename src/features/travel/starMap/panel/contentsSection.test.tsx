import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import type { SystemStation } from '@/features/places';
import { layerById } from '../layers/registry';
import type { LayerData } from '../layers/types';
import type { MapTrip } from '../starMapContext';
import ContentsSection from './contentsSection';

const SHORT = 30000001;
const LONG = 30000002;
const EMPTY = 30000003;

const station = (id: number, services: SystemStation['services']): SystemStation => ({
  id,
  name: `Station ${id}`,
  services,
});

const STATIONS = new Map<number, SystemStation[]>([
  [SHORT, [station(1, ['clone', 'repair']), station(2, ['repair'])]],
  [
    LONG,
    [
      station(11, ['clone', 'fitting']),
      station(12, ['repair', 'fitting']),
      station(13, ['fitting']),
      station(14, ['repair']),
      station(15, ['insurance']),
      station(16, ['clone']),
    ],
  ],
]);

const load = vi.hoisted(() => ({ fail: false }));

vi.mock('@/features/places', async (actual) => ({
  ...(await actual<object>()),
  loadSystemStations: async () => {
    if (load.fail) throw new Error('down');
    return STATIONS;
  },
}));
vi.mock('@/features/route/routeDocks', () => ({
  useDockPlaces: () => ({
    status: 'ready',
    data: {
      stamp: 1,
      places: [
        { kind: 'station', id: 1, name: 'Station 1', systemId: SHORT },
        {
          kind: 'structure',
          id: 1000000000001,
          name: 'Home Fortizar',
          systemId: EMPTY,
          typeId: 35833,
          source: 'corp',
        },
        {
          kind: 'structure',
          id: 1000000000001,
          name: 'Home Fortizar',
          systemId: EMPTY,
          typeId: 35833,
          source: 'seen',
        },
        {
          kind: 'structure',
          id: 1000000000002,
          name: 'Elsewhere',
          systemId: LONG,
          typeId: 35832,
          source: 'seen',
        },
      ],
    },
  }),
}));
vi.mock('../../incursionsData', () => ({ loadIncursions: async () => ({ entries: [] }) }));
vi.mock('@/lib/eveScout', async (actual) => ({
  ...(await actual<object>()),
  loadTheraConnections: async () => ({ kind: 'ok', connections: [] }),
}));

function renderFor(id: number) {
  const props = {
    system: { id, name: 'Here', security: 0.9 } as MapSystem,
    model: {} as StarMapModel,
    layer: layerById('security'),
    data: { values: new Map(), fetchedAt: null, status: 'ready' } as LayerData<unknown>,
    trip: {} as MapTrip,
  };
  return render(<ContentsSection {...props} />, { wrapper: MemoryRouter });
}

const header = () => screen.findByRole('button', { name: /^Stations/ });
const stationNames = () =>
  screen
    .getAllByRole('link', { name: /^Station / })
    .map((a) => a.textContent)
    .sort();

describe('Stations panel section', () => {
  it('shows an error with Retry when stations fail to load', async () => {
    load.fail = true;
    renderFor(SHORT);
    expect(await screen.findByText('Stations could not load.')).toBeInTheDocument();
    load.fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await header()).toBeInTheDocument();
  });

  it('opens a short list, summing up clone bays and repair in its header', async () => {
    renderFor(SHORT);
    const head = await header();
    expect(head).toHaveAttribute('aria-expanded', 'true');
    expect(head).toHaveTextContent('2 · 1 with a clone bay · 2 with repair');
    expect(stationNames()).toEqual(['Station 1', 'Station 2']);
  });

  it('folds a long list until its header is pressed', async () => {
    const user = userEvent.setup();
    renderFor(LONG);
    const head = await header();
    expect(head).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: /^Station / })).toBeNull();

    await user.click(head);
    expect(head).toHaveAttribute('aria-expanded', 'true');
    expect(stationNames()).toHaveLength(6);
  });

  it('filters by one service at a time, with a count per service present, and clears on a second press', async () => {
    const user = userEvent.setup();
    renderFor(SHORT);
    await header();
    const filters = screen.getByRole('group', { name: 'Filter stations by service' });
    expect(
      within(filters)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['Clone bay1', 'Repair2']);

    const clone = within(filters).getByRole('button', { name: /Clone bay/ });
    await user.click(clone);
    expect(clone).toHaveAttribute('aria-pressed', 'true');
    expect(stationNames()).toEqual(['Station 1']);

    await user.click(within(filters).getByRole('button', { name: /Repair/ }));
    expect(clone).toHaveAttribute('aria-pressed', 'false');
    expect(stationNames()).toEqual(['Station 1', 'Station 2']);

    await user.click(within(filters).getByRole('button', { name: /Repair/ }));
    expect(stationNames()).toEqual(['Station 1', 'Station 2']);
    await user.click(clone);
    await user.click(clone);
    expect(clone).toHaveAttribute('aria-pressed', 'false');
    expect(stationNames()).toEqual(['Station 1', 'Station 2']);
  });

  it('says a system has no NPC stations, with nothing to fold', async () => {
    renderFor(EMPTY);
    expect(await screen.findByText('No NPC stations.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Stations/ })).toBeNull();
  });

  it('lists the known structures in the system once each, with where the app knows them from', async () => {
    renderFor(EMPTY);
    const head = await screen.findByRole('button', { name: /^Known structures/ });
    expect(head).toHaveTextContent('1');
    const row = screen.getByRole('link', { name: 'Home Fortizar' }).closest('li')!;
    expect(row).toHaveTextContent("Your corporation's");
    expect(screen.queryByRole('link', { name: 'Elsewhere' })).toBeNull();
  });
});
