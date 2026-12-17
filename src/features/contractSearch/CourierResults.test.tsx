import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { CourierResults } from '@/features/contractSearch/CourierResults';
import type { CourierEndpoint, CourierRouteRow } from '@/engine/contracts/courierSearch';
import { NARROW_QUERY } from '@/lib/useIsNarrow';
import { stubViewport } from '@/test/viewport';
import { PHONE_QUERY } from '@/lib/useIsPhone';
import { localJumpCountsForRoutes, localJumpDistances } from '@/features/route/localRoute';
import {
  DEFAULT_VISIBLE_COURIER_COLUMNS,
  useVisibleCourierColumns,
} from '@/features/contractSearch/courierColumns';
import {
  useCourierFilterPref,
  DEFAULT_COURIER_FILTER,
} from '@/features/contractSearch/courierFilterPref';

vi.mock('@/features/route/localRoute', () => ({
  localJumpCountsForRoutes: vi.fn(async () => ({ kind: 'unknown' })),
  localJumpDistances: vi.fn(async () => ({ kind: 'unknown' })),
}));

const NO_LOCATION = { systemId: null, source: null, loaded: true };

const CHARACTER_ID = 42;
const THE_FORGE = 10000002;
const DOMAIN = 10000043;

function endpoint(regionId: number, name: string): CourierEndpoint {
  return {
    locationId: 60003760,
    name,
    systemName: 'Jita',
    systemId: 30000142,
    regionId,
    security: 0.9459,
    space: 'highsec',
    resolution: 'station',
    hasStargates: true,
  };
}

const ROWS: readonly CourierRouteRow[] = [
  {
    contractId: 1,
    regionId: THE_FORGE,
    originLocationId: 60003760,
    destinationLocationId: 60008494,
    reward: 5_000_000,
    collateral: 20_000_000,
    volume: 1_000,
    dateExpired: Date.now() + 86_400_000,
    origin: endpoint(THE_FORGE, 'Jita IV - Moon 4'),
    destination: endpoint(DOMAIN, 'Amarr VIII'),
  },
];

const REGION_NAMES = new Map([
  [THE_FORGE, 'The Forge'],
  [DOMAIN, 'Domain'],
]);

async function openFilters(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /^Filters/ }));
}

function renderBoard(
  characterId = CHARACTER_ID,
  initialEntries: string[] = ['/'],
  currentSystem: {
    systemId: number | null;
    source: 'game' | 'picked' | null;
    loaded: boolean;
  } = NO_LOCATION
) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <CourierResults
        rows={ROWS}
        regionNames={REGION_NAMES}
        characterId={characterId}
        currentSystem={currentSystem}
      />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.mocked(localJumpCountsForRoutes).mockResolvedValue({ kind: 'unknown' });
  vi.mocked(localJumpDistances).mockReset();
  vi.mocked(localJumpDistances).mockResolvedValue({ kind: 'unknown' });
  useVisibleCourierColumns.setState({ value: DEFAULT_VISIBLE_COURIER_COLUMNS, hydrated: true });
  useCourierFilterPref.setState({ value: DEFAULT_COURIER_FILTER, hydrated: true });
});

describe('CourierResults column picker', () => {
  it('shows every column but To pickup by default, so shipping the picker changes nothing on its own', async () => {
    knownJumps();
    renderBoard();
    const table = await screen.findByRole('table', { name: 'Courier Contract Search' });
    for (const name of [
      'Route',
      'Reward',
      'Collateral',
      'Jumps',
      'ISK/jump',
      'ISK/m³',
      'Expires',
    ]) {
      expect(await within(table).findByRole('columnheader', { name })).toBeInTheDocument();
    }
    expect(within(table).queryByRole('columnheader', { name: /To pickup/ })).toBeNull();
  });

  it('can hide and re-show a column via the column picker, leaving Route (the identity column) untouched', async () => {
    knownJumps();
    const user = userEvent.setup();
    renderBoard();
    const table = await screen.findByRole('table', { name: 'Courier Contract Search' });
    await screen.findByRole('columnheader', { name: 'Collateral' });

    await user.click(screen.getByRole('button', { name: 'Columns' }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Collateral' }));
    await user.keyboard('{Escape}');

    expect(
      within(table).queryByRole('columnheader', { name: 'Collateral' })
    ).not.toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Route' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Jumps' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Columns' }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Collateral' }));
    await user.keyboard('{Escape}');

    expect(within(table).getByRole('columnheader', { name: 'Collateral' })).toBeInTheDocument();
  });
});

describe('CourierResults destination space key filter', () => {
  it('sits in the row with no pill, and is not repeated in the open box', async () => {
    const user = userEvent.setup();
    renderBoard();
    expect(await screen.findByRole('group', { name: 'Destination space' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Change filter: Destination space/ })).toBeNull();
    await openFilters(user);
    expect(screen.getAllByRole('group', { name: 'Destination space' })).toHaveLength(1);
  });

  it('moves into the sheet when narrow', async () => {
    const restore = stubViewport(NARROW_QUERY);
    try {
      const user = userEvent.setup();
      renderBoard();
      await screen.findByRole('table', { name: 'Courier Contract Search' });
      expect(screen.queryByRole('group', { name: 'Destination space' })).toBeNull();
      await openFilters(user);
      expect(await screen.findByRole('group', { name: 'Destination space' })).toBeInTheDocument();
    } finally {
      restore();
    }
  });
});

const AMARR_SYSTEM = 30002187;

function amarr(): CourierEndpoint {
  return {
    ...endpoint(DOMAIN, 'Amarr VIII'),
    systemName: 'Amarr',
    systemId: AMARR_SYSTEM,
    locationId: 60008494,
    security: 1,
  };
}

function laneRow(contractId: number, reward: number, volume: number): CourierRouteRow {
  return {
    contractId,
    regionId: THE_FORGE,
    originLocationId: 60003760,
    destinationLocationId: 60008494,
    reward,
    volume,
    dateExpired: Date.now() + 86_400_000,
    origin: endpoint(THE_FORGE, 'Jita IV - Moon 4'),
    destination: amarr(),
  };
}

const ORDINARY_LANE = Array.from({ length: 20 }, (_, index) =>
  laneRow(100 + index, 10_000_000 + index * 100_000, 10_000)
);
const BAIT = laneRow(999, 60_000_000, 500);
const RETURN_LANE: CourierRouteRow[] = [200, 201].map((contractId) => ({
  ...laneRow(contractId, 4_000_000, 10_000),
  origin: amarr(),
  destination: endpoint(THE_FORGE, 'Jita IV - Moon 4'),
}));
const LANE_ROWS = [...ORDINARY_LANE, BAIT, ...RETURN_LANE];

function knownJumps() {
  vi.mocked(localJumpCountsForRoutes).mockImplementation(async (routes) => ({
    kind: 'known',
    counts: routes.map(() => 9),
  }));
}

function renderLanes() {
  return render(
    <MemoryRouter>
      <CourierResults
        rows={LANE_ROWS}
        regionNames={REGION_NAMES}
        characterId={CHARACTER_ID}
        currentSystem={NO_LOCATION}
      />
    </MemoryRouter>
  );
}

describe('CourierResults route cell', () => {
  it("prints each end's security right after its system name, not a space band", () => {
    render(
      <MemoryRouter>
        <CourierResults
          rows={[laneRow(1, 5_000_000, 1_000)]}
          regionNames={REGION_NAMES}
          characterId={CHARACTER_ID}
          currentSystem={NO_LOCATION}
        />
      </MemoryRouter>
    );
    const route = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[0];

    expect(route.textContent).toMatch(/Jita0\.9The Forge/);
    expect(route.textContent).toMatch(/Amarr1\.0Domain/);
    expect(route).not.toHaveTextContent('Highsec');
  });

  it('prints no security at all for an end nothing local places', () => {
    const unplaced: CourierRouteRow = {
      ...laneRow(1, 5_000_000, 1_000),
      destination: {
        ...amarr(),
        name: null,
        systemName: null,
        systemId: null,
        security: null,
        space: null,
        locationId: 1_039_000_000_001,
      },
    };
    render(
      <MemoryRouter>
        <CourierResults
          rows={[unplaced]}
          regionNames={REGION_NAMES}
          characterId={CHARACTER_ID}
          currentSystem={NO_LOCATION}
        />
      </MemoryRouter>
    );
    const route = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[0];

    expect(route.textContent).toMatch(/→ #1039000000001Domain$/);
    expect(route).not.toHaveTextContent('Unknown space');
  });
});

describe('CourierResults open detail', () => {
  it('follows its row when the structure it ends at is placed', async () => {
    const user = userEvent.setup();
    const structureEnd: CourierEndpoint = {
      ...amarr(),
      name: "Ainsan - Mav's Watering Hole",
      systemName: null,
      systemId: null,
      security: null,
      space: null,
      resolution: 'structure',
      hasStargates: null,
      locationId: 1_039_000_000_001,
    };
    const unplaced: CourierRouteRow = {
      ...laneRow(1, 5_000_000, 1_000),
      destination: structureEnd,
    };
    const board = (rows: readonly CourierRouteRow[]) => (
      <MemoryRouter>
        <CourierResults
          rows={rows}
          regionNames={REGION_NAMES}
          characterId={CHARACTER_ID}
          currentSystem={NO_LOCATION}
        />
      </MemoryRouter>
    );
    const { rerender } = render(board([unplaced]));
    await user.click(within(screen.getAllByRole('row')[1]).getAllByRole('cell')[0]);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('link', { name: 'Amarr' })).not.toBeInTheDocument();

    rerender(
      board([
        {
          ...unplaced,
          destination: {
            ...structureEnd,
            systemName: 'Amarr',
            systemId: AMARR_SYSTEM,
            security: 1,
          },
        },
      ])
    );

    expect(await within(dialog).findByRole('link', { name: 'Amarr' })).toBeInTheDocument();
  });
});

describe('CourierResults ISK/jump cell', () => {
  it('shows the going-rate multiple for an over-rate haul with a warning glyph, not a separate label', async () => {
    knownJumps();
    renderLanes();

    const baitRow = await waitFor(() => {
      const row = document.querySelector('tr[data-row-key="999"]');
      if (!row) throw new Error('expected the bait row');
      return row as HTMLElement;
    });
    const multiple = within(baitRow).getByText(/x going rate$/);
    expect(multiple.querySelector('svg')).not.toBeNull();
    expect(within(multiple).getByText('Over rate')).toHaveClass('sr-only');

    const ordinaryRow = document.querySelector('tr[data-row-key="100"]') as HTMLElement;
    const ordinary = within(ordinaryRow).getByText(/x going rate$/);
    expect(ordinary.querySelector('svg')).toBeNull();
    expect(within(ordinaryRow).queryByText('Over rate')).not.toBeInTheDocument();
  });

  it('keeps system names plain and makes the jump count the Route Safety link', async () => {
    knownJumps();
    renderLanes();

    const row = await waitFor(() => {
      const el = document.querySelector('tr[data-row-key="100"]');
      if (!el) throw new Error('expected row');
      return el as HTMLElement;
    });
    const links = await within(row).findAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName('9 jumps — open route safety');
  });
});

describe('CourierResults on a phone', () => {
  let restore: () => void;
  beforeEach(() => {
    restore = stubViewport(PHONE_QUERY);
    knownJumps();
  });
  afterEach(() => restore());

  const laneToggle = () => screen.findByRole('button', { name: /^Jita.*→ Amarr/ });

  it('folds one lane behind a collapsed header naming its count and best ISK/jump', async () => {
    renderLanes();
    const toggle = await laneToggle();

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('21 hauls · The Forge → Domain');
    await waitFor(() => expect(toggle).toHaveTextContent(/6\.7M \/J best/));
    expect(document.querySelector('tr[data-row-key="999"]')).toBeNull();
  });

  it("keeps a member's over-rate warning on the collapsed header", async () => {
    renderLanes();
    const toggle = await laneToggle();

    await waitFor(() => expect(within(toggle).getByText('Over rate')).toBeInTheDocument());
    expect(within(toggle).getByText('Over rate').className).toMatch(/warning/);
    const back = screen.getByRole('button', { name: /^Amarr.*→ Jita/ });
    expect(within(back).queryByText('Over rate')).not.toBeInTheDocument();
  });

  it('expands a lane on tap', async () => {
    const user = userEvent.setup();
    renderLanes();
    await user.click(await laneToggle());

    expect(await laneToggle()).toHaveAttribute('aria-expanded', 'true');
    expect(document.querySelector('tr[data-row-key="999"]')).toHaveClass('dt-group-member');
  });

  it('counts hauls and lanes over every row the filters kept', async () => {
    const many = Array.from({ length: 60 }, (_, index) =>
      laneRow(1_000 + index, 10_000_000, 10_000)
    );
    render(
      <MemoryRouter>
        <CourierResults
          rows={[...many, ...RETURN_LANE]}
          regionNames={REGION_NAMES}
          characterId={CHARACTER_ID}
          currentSystem={NO_LOCATION}
        />
      </MemoryRouter>
    );

    expect(await screen.findByText('62 hauls · 2 lanes')).toBeInTheDocument();
  });

  it('groups over every row from the start, with no cap to lift', async () => {
    const many = Array.from({ length: 60 }, (_, index) =>
      laneRow(1_000 + index, 10_000_000, 10_000)
    );
    render(
      <MemoryRouter>
        <CourierResults
          rows={[...many, ...RETURN_LANE]}
          regionNames={REGION_NAMES}
          characterId={CHARACTER_ID}
          currentSystem={NO_LOCATION}
        />
      </MemoryRouter>
    );

    expect(await laneToggle()).toHaveTextContent('60 hauls');
    expect(screen.getByRole('button', { name: /^Amarr.*→ Jita/ })).toHaveTextContent('2 hauls');
    expect(screen.queryByRole('button', { name: /^Show all/ })).not.toBeInTheDocument();
  });
});

describe('CourierResults remembered filter (issue #1719)', () => {
  it('restores a remembered filter value when the URL carries none', async () => {
    useCourierFilterPref.setState({
      value: { ...DEFAULT_COURIER_FILTER, maxCollateral: '50000000' },
      hydrated: true,
    });
    const user = userEvent.setup();
    renderBoard(CHARACTER_ID, ['/']);

    await openFilters(user);
    expect(screen.getByLabelText('Max collateral')).toHaveValue('50,000,000');
  });

  it("lets a shared link's URL param win over a remembered filter value", async () => {
    useCourierFilterPref.setState({
      value: { ...DEFAULT_COURIER_FILTER, maxCollateral: '50000000' },
      hydrated: true,
    });
    const user = userEvent.setup();
    renderBoard(CHARACTER_ID, ['/?courier.maxCollateral=1000']);

    await openFilters(user);
    expect(screen.getByLabelText('Max collateral')).toHaveValue('1,000');
  });

  it('remembers a filter change for the next visit', async () => {
    const user = userEvent.setup();
    renderBoard();

    await openFilters(user);
    await user.type(screen.getByLabelText('Max collateral'), '50000000');

    await waitFor(() =>
      expect(useCourierFilterPref.getState().value.maxCollateral).toBe('50000000')
    );
  });

  it('never remembers the free-text route search', async () => {
    const user = userEvent.setup();
    renderBoard();

    await user.type(screen.getByPlaceholderText('Search pickup or drop-off…'), 'jita');
    await openFilters(user);
    await user.type(screen.getByLabelText('Max collateral'), '1');

    expect(useCourierFilterPref.getState().value).not.toHaveProperty('routeQuery');
    expect(useCourierFilterPref.getState().value).not.toHaveProperty('pref');
  });
});

describe('CourierResults ISK filters', () => {
  it('accepts shorthand in Min reward', async () => {
    const user = userEvent.setup();
    renderBoard();
    await openFilters(user);
    const field = screen.getByRole('textbox', { name: 'Min reward' });
    await user.type(field, '1b');
    expect(field).toHaveValue('1b');
  });

  it('filters on the shorthand value, and plain digits still work', async () => {
    const user = userEvent.setup();
    renderBoard();
    await openFilters(user);
    const field = screen.getByRole('textbox', { name: 'Min reward' });
    await user.type(field, '10m');
    expect(screen.queryAllByText(/Jita/)).toHaveLength(0);
    await user.clear(field);
    await user.type(field, '5000000');
    expect(field).toHaveValue('5,000,000');
    expect(screen.getAllByText(/Jita/).length).toBeGreaterThan(0);
  });

  it('shows no hint for an empty or unparseable field', async () => {
    const user = userEvent.setup();
    renderBoard();
    await openFilters(user);
    await user.type(screen.getByRole('textbox', { name: 'Max collateral' }), '1x');
    expect(screen.queryByText(/^= .* ISK$/)).not.toBeInTheDocument();
  });
});

describe('CourierResults To pickup column', () => {
  const HERE = 30000001;

  const IN_GAME = { systemId: HERE, source: 'game' as const, loaded: true };

  function renderPickup(
    currentSystem: { systemId: number | null; source: 'game' | 'picked' | null; loaded: boolean },
    url = '/'
  ) {
    useVisibleCourierColumns.setState({
      value: [...DEFAULT_VISIBLE_COURIER_COLUMNS, 'pickupJumps'],
      hydrated: true,
    });
    return render(
      <MemoryRouter initialEntries={[url]}>
        <CourierResults
          rows={LANE_ROWS}
          regionNames={REGION_NAMES}
          characterId={CHARACTER_ID}
          currentSystem={currentSystem}
        />
      </MemoryRouter>
    );
  }

  function pickupCell(contractId: number) {
    const row = document.querySelector(`tr[data-row-key="${contractId}"]`);
    if (!row) throw new Error(`expected row ${contractId}`);
    const headers = screen.getAllByRole('columnheader');
    const index = headers.findIndex((header) => /To pickup/.test(header.textContent ?? ''));
    return within(row as HTMLElement).getAllByRole('cell')[index];
  }

  it('can be turned on from the column picker', async () => {
    const user = userEvent.setup();
    vi.mocked(localJumpDistances).mockResolvedValue({
      kind: 'known',
      jumps: new Map([[30000142, 4]]),
    });
    renderBoard(CHARACTER_ID, ['/'], IN_GAME);
    await screen.findByRole('table', { name: 'Courier Contract Search' });
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: /To pickup/ }));
    await user.keyboard('{Escape}');
    expect(await screen.findByRole('columnheader', { name: /To pickup/ })).toBeInTheDocument();
  });

  it('counts jumps from the current system to each pickup from one local distance map', async () => {
    vi.mocked(localJumpDistances).mockResolvedValue({
      kind: 'known',
      jumps: new Map([
        [30000142, 4],
        [AMARR_SYSTEM, 11],
      ]),
    });
    renderPickup(IN_GAME);

    await waitFor(() => expect(pickupCell(100)).toHaveTextContent('4'));
    expect(pickupCell(200)).toHaveTextContent('11');
    expect(within(pickupCell(100)).getByRole('link')).toHaveAccessibleName(
      '4 jumps — open route safety'
    );
    const calls = vi.mocked(localJumpDistances).mock.calls;
    expect(calls.length).toBeLessThan(LANE_ROWS.length);
    expect(calls.every(([origin]) => origin === HERE)).toBe(true);
  });

  it("counts under the board's route preference", async () => {
    renderPickup(IN_GAME, '/?courier.pref=shortest');
    await waitFor(() => expect(localJumpDistances).toHaveBeenCalled());
    const calls = vi.mocked(localJumpDistances).mock.calls;
    expect(calls[calls.length - 1][1]?.preference).toBe('shortest');
  });

  it('hides the column and tags it in the picker when the location is unknown', async () => {
    const user = userEvent.setup();
    renderPickup(NO_LOCATION);
    await screen.findByRole('table', { name: 'Courier Contract Search' });

    expect(screen.queryByRole('columnheader', { name: /To pickup/ })).toBeNull();
    expect(localJumpDistances).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    expect(await screen.findByRole('menuitemcheckbox', { name: /To pickup/ })).toHaveTextContent(
      'No data'
    );
  });

  it('shows a dash for a pickup no stargate reaches', async () => {
    vi.mocked(localJumpDistances).mockResolvedValue({
      kind: 'known',
      jumps: new Map([[30000142, 4]]),
    });
    renderPickup(IN_GAME);
    await waitFor(() => expect(pickupCell(100)).toHaveTextContent('4'));
    expect(pickupCell(200)).toHaveTextContent('—');
  });

  it('keeps only hauls within the Pickup Range', async () => {
    vi.mocked(localJumpDistances).mockResolvedValue({
      kind: 'known',
      jumps: new Map([
        [30000142, 2],
        [AMARR_SYSTEM, 9],
      ]),
    });
    renderPickup(IN_GAME, '/?courier.maxPickup=3');
    await waitFor(() => expect(document.querySelector('tr[data-row-key="200"]')).toBeNull());
    expect(document.querySelector('tr[data-row-key="100"]')).not.toBeNull();
  });

  it('says in the header when the count starts from a system the pilot picked', async () => {
    const user = userEvent.setup();
    vi.mocked(localJumpDistances).mockResolvedValue({
      kind: 'known',
      jumps: new Map([[30000142, 4]]),
    });
    renderPickup({ ...IN_GAME, source: 'picked' });
    await user.hover(await screen.findByRole('button', { name: 'About To pickup' }));
    expect((await screen.findAllByText(/the Current System you picked/)).length).toBeGreaterThan(0);
  });

  it('keeps the hauls when a max jumps to pickup is saved but the location is unknown', async () => {
    renderPickup(NO_LOCATION, '/?courier.maxPickup=3');
    await waitFor(() => expect(document.querySelector('tr[data-row-key="100"]')).not.toBeNull());
    expect(screen.queryByText('No courier contracts match your filters.')).toBeNull();
  });

  it('leaves the reverse-lane count out of the max jumps to pickup', async () => {
    const user = userEvent.setup();
    vi.mocked(localJumpDistances).mockResolvedValue({
      kind: 'known',
      jumps: new Map([
        [30000142, 2],
        [AMARR_SYSTEM, 9],
      ]),
    });
    renderPickup(IN_GAME, '/?courier.maxPickup=3');
    await waitFor(() => expect(document.querySelector('tr[data-row-key="200"]')).toBeNull());
    const row = document.querySelector('tr[data-row-key="100"]') as HTMLElement;
    await user.click(within(row).getAllByRole('cell')[0]);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/2 hauls run the reverse lane/)).toBeInTheDocument();
  });

  it('counts the Pickup Range from the From system when one is picked', async () => {
    vi.mocked(localJumpDistances).mockResolvedValue({
      kind: 'known',
      jumps: new Map([
        [AMARR_SYSTEM, 0],
        [30000142, 9],
      ]),
    });
    renderPickup(IN_GAME, `/?courier.from=${AMARR_SYSTEM}&courier.maxPickup=system`);
    await waitFor(() => expect(document.querySelector('tr[data-row-key="100"]')).toBeNull());
    expect(document.querySelector('tr[data-row-key="200"]')).not.toBeNull();
    const calls = vi.mocked(localJumpDistances).mock.calls;
    expect(calls.every(([origin]) => origin === AMARR_SYSTEM)).toBe(true);
    await waitFor(() => expect(localJumpDistances).toHaveBeenCalled());
    expect(screen.queryByRole('columnheader', { name: /To pickup/ })).toBeNull();
  });

  it('keeps only hauls arriving in the To system', async () => {
    renderPickup(IN_GAME, `/?courier.to=${AMARR_SYSTEM}`);
    await waitFor(() => expect(document.querySelector('tr[data-row-key="100"]')).not.toBeNull());
    expect(document.querySelector('tr[data-row-key="200"]')).toBeNull();
  });

  it('keeps hauls arriving within the Delivery Range of the To system', async () => {
    vi.mocked(localJumpDistances).mockResolvedValue({
      kind: 'known',
      jumps: new Map([
        [AMARR_SYSTEM, 2],
        [30000142, 9],
      ]),
    });
    renderPickup(NO_LOCATION, `/?courier.to=${HERE}&courier.maxDelivery=3`);
    await waitFor(() => expect(document.querySelector('tr[data-row-key="100"]')).not.toBeNull());
    expect(document.querySelector('tr[data-row-key="200"]')).toBeNull();
    const calls = vi.mocked(localJumpDistances).mock.calls;
    expect(calls.every(([origin]) => origin === HERE)).toBe(true);
  });

  it('shows the Delivery Range only once a To system is picked', async () => {
    const user = userEvent.setup();
    renderBoard();
    await openFilters(user);
    expect(await screen.findByRole('combobox', { name: 'Pickup Range' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Delivery Range' })).toBeNull();
  });

  it('shows the Delivery Range when a To system is set', async () => {
    const user = userEvent.setup();
    renderPickup(IN_GAME, `/?courier.to=${AMARR_SYSTEM}`);
    await openFilters(user);
    await user.click(await screen.findByRole('combobox', { name: 'Delivery Range' }));
    expect(screen.getByRole('option', { name: 'This system only' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Any distance' })).toBeNull();
  });

  it('keeps the saved system filters after following a reverse lane', async () => {
    const user = userEvent.setup();
    const saved = {
      ...DEFAULT_COURIER_FILTER,
      toSystemId: AMARR_SYSTEM,
      maxPickupJumps: 'system' as const,
    };
    useCourierFilterPref.setState({ value: saved, hydrated: true });
    vi.mocked(localJumpDistances).mockResolvedValue({
      kind: 'known',
      jumps: new Map([
        [30000142, 0],
        [AMARR_SYSTEM, 9],
      ]),
    });
    renderPickup(IN_GAME);
    await waitFor(() => expect(document.querySelector('tr[data-row-key="200"]')).toBeNull());
    const row = document.querySelector('tr[data-row-key="100"]') as HTMLElement;
    await user.click(within(row).getAllByRole('cell')[0]);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /run the reverse lane/ }));
    await waitFor(() => expect(document.querySelector('tr[data-row-key="200"]')).not.toBeNull());
    expect(document.querySelector('tr[data-row-key="100"]')).toBeNull();
    expect(useCourierFilterPref.getState().value).toEqual(saved);
  });

  it('says which system is picked on the From system control', async () => {
    const user = userEvent.setup();
    renderPickup(IN_GAME, `/?courier.to=${AMARR_SYSTEM}`);
    await openFilters(user);
    expect(await screen.findByRole('button', { name: /^To system: / })).toBeInTheDocument();
  });

  it('drops the system filters when searching the reverse lane', async () => {
    const user = userEvent.setup();
    vi.mocked(localJumpDistances).mockResolvedValue({
      kind: 'known',
      jumps: new Map([
        [30000142, 0],
        [AMARR_SYSTEM, 9],
      ]),
    });
    renderPickup(IN_GAME, `/?courier.to=${AMARR_SYSTEM}&courier.maxPickup=system`);
    await waitFor(() => expect(document.querySelector('tr[data-row-key="100"]')).not.toBeNull());
    const row = document.querySelector('tr[data-row-key="100"]') as HTMLElement;
    await user.click(within(row).getAllByRole('cell')[0]);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /run the reverse lane/ }));
    await waitFor(() => expect(document.querySelector('tr[data-row-key="200"]')).not.toBeNull());
    expect(document.querySelector('tr[data-row-key="100"]')).toBeNull();
  });
});
