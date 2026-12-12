import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { planMove } from '@/engine/assets/movePlan';
import { MovePlanTab } from './MovePlanTab';

vi.mock('@/engine/assets/movePlan', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/engine/assets/movePlan')>();
  return { ...actual, planMove: vi.fn(actual.planMove) };
});

const asset = (item_id: number, type_id: number, location_id: number, quantity = 1000) => ({
  item_id,
  type_id,
  quantity,
  location_id,
  location_type: 'station',
  location_flag: 'Hangar',
  is_singleton: false,
});

const JITA = 60003760;
const AMARR = 60008494;

const skippedCharacters = vi.hoisted(() => ({
  list: [] as { characterId: number; name: string }[],
  noEntries: false,
  fail: false,
}));
vi.mock('@/features/assets/assets', () => ({
  loadOtherCharactersAssetsDetailed: () =>
    skippedCharacters.fail
      ? Promise.reject(new Error('assets down'))
      : Promise.resolve({
          entries: skippedCharacters.noEntries
            ? []
            : [
                {
                  characterId: 1,
                  name: 'Alice',
                  assets: [asset(1, 34, JITA), asset(2, 34, AMARR), asset(3, 35, AMARR, 5)],
                },
              ],
          skipped: skippedCharacters.list,
        }),
}));
const failing = vi.hoisted(() => ({ name: false, system: false }));
vi.mock('@/features/character/stations', () => ({
  loadStationName: (id: number) =>
    failing.name
      ? Promise.reject(new Error('name down'))
      : Promise.resolve(id === 60003760 ? 'Jita 4-4' : 'Amarr VIII'),
  loadStationSystemId: (id: number) =>
    failing.system
      ? Promise.reject(new Error('system down'))
      : Promise.resolve(id === 60003760 ? 30000142 : 30002187),
}));
const sde = vi.hoisted(() => ({ down: false }));
vi.mock('@/sde/solarSystems', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/sde/solarSystems')>()),
  loadSolarSystemsById: () =>
    Promise.resolve(
      sde.down
        ? null
        : new Map([
            [30000142, { id: 30000142, name: 'Jita', security: 0.946 }],
            [30002187, { id: 30002187, name: 'Amarr', security: 0.3 }],
          ])
    ),
}));
const lawlessNow = vi.hoisted(() => ({ ids: new Set<number>() }));
vi.mock('@/features/travel/useLawlessSystems', () => ({
  useLawlessSystems: () => lawlessNow.ids,
}));
vi.mock('@/features/character/structures', () => ({
  loadStructureName: () => Promise.resolve(null),
  loadStructureSystemId: () => Promise.resolve(null),
}));
vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: () =>
    Promise.resolve(
      new Map([
        [34, 'Tritanium'],
        [35, 'Pyerite'],
      ])
    ),
  loadTypePackagedVolumes: () => Promise.resolve(new Map([[34, 0.01]])),
}));
vi.mock('@/sde/loadSde', () => ({
  loadTypes: () => Promise.resolve({}),
  loadGroupCategories: () => Promise.resolve({}),
}));
const hullData = vi.hoisted(() => ({ catalogueFailed: false, skillsKnown: true }));
vi.mock('@/features/fittings/useFittingCatalogue', () => ({
  useFittingCatalogue: () => null,
  useFittingCatalogueFailed: () => hullData.catalogueFailed,
}));
vi.mock('@/features/fittings/fittingPilotProfile', () => ({
  usePilotProfile: () => ({
    profile: null,
    failed: false,
    skillsKnown: hullData.skillsKnown,
    retry: () => {},
  }),
}));
vi.mock('@/features/route/SolarSystemPicker', () => ({
  SolarSystemPicker: ({
    onChange,
    ariaLabel,
  }: {
    onChange: (id: number) => void;
    ariaLabel: string;
  }) => (
    <button type="button" onClick={() => onChange(30000142)}>
      {ariaLabel}
    </button>
  ),
}));

async function open() {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <MovePlanTab characterIds={[1]} activeCharacterId={1} />
    </MemoryRouter>
  );
  await screen.findByText('Alice');
  return user;
}

const corpInputs = [
  {
    itemId: 9000,
    typeId: 27,
    quantity: 1,
    locationId: AMARR,
    locationType: 'station' as const,
    locationFlag: 'OfficeFolder',
  },
  {
    itemId: 1,
    typeId: 34,
    quantity: 1000,
    locationId: 9000,
    locationType: 'item' as const,
    locationFlag: 'CorpSAG2',
    isSingleton: false,
  },
  {
    itemId: 2,
    typeId: 35,
    quantity: 5,
    locationId: JITA,
    locationType: 'station' as const,
    locationFlag: 'Impounded',
    isSingleton: false,
  },
];

function openCorp(entry = '/') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <MovePlanTab
        characterIds={[]}
        activeCharacterId={1}
        corp={{ pilotId: 1, name: 'Corporation hangars', inputs: corpInputs, version: '1' }}
      />
    </MemoryRouter>
  );
}

describe('MovePlanTab for a corporation', () => {
  it("offers only the corporation's hangar stock, at its office station, and says who flies", async () => {
    openCorp();
    expect(await screen.findByText('Corporation hangars')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: /select everything at amarr viii/i })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /jita 4-4/i })).toBeNull();
    expect(screen.getByText(/Your active Character|your active Character/)).toBeTruthy();
  });

  it('says why the picker is empty when the corporation has no office hangar stock', async () => {
    render(
      <MemoryRouter>
        <MovePlanTab
          characterIds={[]}
          activeCharacterId={1}
          corp={{ pilotId: 1, name: 'Corporation hangars', inputs: [corpInputs[2]!], version: '1' }}
        />
      </MemoryRouter>
    );
    expect(
      await screen.findByText(/No loose stock in the corporation's office hangars/)
    ).toBeTruthy();
  });

  it('plans the picked stock to a destination', async () => {
    const user = userEvent.setup();
    openCorp();
    await user.click(
      await screen.findByRole('checkbox', { name: /select everything at amarr viii/i })
    );
    await user.click(screen.getByRole('button', { name: 'Pick a system' }));
    await user.click(screen.getByRole('button', { name: 'Show plan' }));
    expect(await screen.findByRole('button', { name: 'Back' })).toBeTruthy();
  });

  it("does not rebuild a personal plan link on the corporation's tab", async () => {
    openCorp(`/?mv=${encodeURIComponent('1:60008494:34:loose')}&mvd=s30000142`);
    expect(await screen.findByRole('button', { name: 'Show plan' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('rebuilds a corporation plan link', async () => {
    openCorp(`/?mvc=1&mv=${encodeURIComponent('1:60008494:34:loose')}&mvd=s30000142`);
    expect(await screen.findByRole('button', { name: 'Back' })).toBeTruthy();
  });
});

describe('MovePlanTab', () => {
  beforeEach(() => {
    failing.name = false;
    failing.system = false;
    hullData.catalogueFailed = false;
    hullData.skillsKnown = true;
    skippedCharacters.list = [];
    skippedCharacters.noEntries = false;
    skippedCharacters.fail = false;
    lawlessNow.ids = new Set();
    sde.down = false;
  });

  it('shows the failed state with a Retry that reads the assets again', async () => {
    skippedCharacters.fail = true;
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <MovePlanTab characterIds={[1]} activeCharacterId={1} />
      </MemoryRouter>
    );
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not read assets.');
    skippedCharacters.fail = false;
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Alice')).toBeInTheDocument();
  });

  it("shows each pickup's security and tags a lawless system", async () => {
    lawlessNow.ids = new Set([30002187]);
    await open();
    const amarr = screen.getByRole('button', { name: /^Alice, Amarr VIII/ }).parentElement!;
    const jita = screen.getByRole('button', { name: /^Alice, Jita 4-4/ }).parentElement!;
    expect(within(amarr).getByText('0.3')).toBeInTheDocument();
    expect(within(amarr).getByText('Lawless')).toBeInTheDocument();
    expect(within(jita).getByText('0.9')).toBeInTheDocument();
    expect(within(jita).queryByText('Lawless')).toBeNull();
  });

  it('adds no lawless tag when the lawless list is unavailable', async () => {
    await open();
    expect(screen.getByText('0.3')).toBeInTheDocument();
    expect(screen.queryByText('Lawless')).toBeNull();
  });

  it('still offers the pickups, without security, when the system data is unavailable', async () => {
    sde.down = true;
    await open();
    expect(screen.getByRole('button', { name: /^Alice, Amarr VIII/ })).toBeInTheDocument();
    expect(screen.queryByText('0.3')).toBeNull();
  });

  it('shows no security for a pickup whose system is unknown', async () => {
    failing.system = true;
    lawlessNow.ids = new Set([30002187]);
    await open();
    expect(screen.queryByText('0.3')).toBeNull();
    expect(screen.queryByText('0.9')).toBeNull();
    expect(screen.queryByText('Lawless')).toBeNull();
  });

  it('hands the Characters whose assets did not load up to the header picker', async () => {
    skippedCharacters.list = [{ characterId: 2, name: 'Bob' }];
    const onSkippedChange = vi.fn();
    render(
      <MemoryRouter>
        <MovePlanTab
          characterIds={[1, 2]}
          activeCharacterId={1}
          onSkippedChange={onSkippedChange}
        />
      </MemoryRouter>
    );
    await screen.findByText('Alice');
    await waitFor(() => expect(onSkippedChange).toHaveBeenLastCalledWith(['Bob']));
    expect(screen.queryByText(/missing here/)).not.toBeInTheDocument();
  });

  it("does not say there is nothing to move when no Character's assets loaded", async () => {
    skippedCharacters.list = [{ characterId: 1, name: 'Alice' }];
    skippedCharacters.noEntries = true;
    render(
      <MemoryRouter>
        <MovePlanTab characterIds={[1]} activeCharacterId={1} />
      </MemoryRouter>
    );
    expect(await screen.findByText(/assets haven't loaded yet/)).toBeInTheDocument();
    expect(screen.queryByText('No loose stock or ships to move.')).not.toBeInTheDocument();
  });

  it('plans without a per-pickup Route Safety link when the name read fails', async () => {
    failing.name = true;
    const user = await open();
    await user.click(screen.getByRole('checkbox', { name: /select everything at 60008494/i }));
    await user.click(screen.getByRole('button', { name: 'Pick a system' }));
    await user.click(screen.getByRole('button', { name: 'Show plan' }));

    expect(await screen.findByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /^Route Safety/ })).toBeNull();
  });

  async function planAmarr() {
    const user = await open();
    await user.click(screen.getByRole('checkbox', { name: /select everything at amarr viii/i }));
    await user.click(screen.getByRole('button', { name: 'Pick a system' }));
    await user.click(screen.getByRole('button', { name: 'Show plan' }));
  }

  function openAt(entry: string) {
    render(
      <MemoryRouter initialEntries={[entry]}>
        <MovePlanTab characterIds={[1]} activeCharacterId={1} />
      </MemoryRouter>
    );
  }

  it('rebuilds the plan from a link that names it', async () => {
    openAt(`/?mv=${encodeURIComponent('1:60003760:34:loose')}&mvd=s30002187`);
    expect(await screen.findByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Jita 4-4/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show plan' })).toBeNull();
  });

  it.each([
    [
      'a stack this pilot does not hold',
      `mv=${encodeURIComponent('1:999:34:loose')}&mvd=s30002187`,
    ],
    ['an unreadable selection', 'mv=nonsense&mvd=s30002187'],
    ['no destination', `mv=${encodeURIComponent('1:60003760:34:loose')}`],
  ])('opens the empty planner for a link with %s', async (_, query) => {
    openAt(`/?${query}`);
    expect(await screen.findByRole('button', { name: 'Show plan' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('returns to the picker, ticks kept, when Back leaves the plan', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <MovePlanTab characterIds={[1]} activeCharacterId={1} />
      </MemoryRouter>
    );
    await screen.findByText('Alice');
    await user.click(screen.getByRole('checkbox', { name: /select everything at amarr viii/i }));
    await user.click(screen.getByRole('button', { name: 'Pick a system' }));
    await user.click(screen.getByRole('button', { name: 'Show plan' }));
    await user.click(await screen.findByRole('button', { name: 'Back' }));

    expect(await screen.findByRole('button', { name: 'Show plan' })).toBeTruthy();
    expect(screen.getByText(/^2 stacks · /)).toBeTruthy();
  });

  it('blames the missing hauler data, not the pilot, when the catalogue could not be loaded', async () => {
    hullData.catalogueFailed = true;
    await planAmarr();
    expect(await screen.findByText(/Couldn't pick a hauler/)).toBeTruthy();
    expect(screen.queryByText('None of the haulers you can fly can carry this load.')).toBeNull();
  });

  it('blames the missing data too when the pilot skills could not be read', async () => {
    hullData.skillsKnown = false;
    await planAmarr();
    expect(await screen.findByText(/Couldn't pick a hauler/)).toBeTruthy();
  });

  it('says the data is still loading, not "connect once", while the catalogue is merely loading', async () => {
    await planAmarr();
    expect(await screen.findByText(/Hauler data is still loading/)).toBeTruthy();
    expect(screen.queryByText(/Connect once/)).toBeNull();
  });

  it('keeps the pickup name when the system read fails', async () => {
    failing.system = true;
    const user = await open();
    await user.click(screen.getByRole('checkbox', { name: /select everything at amarr viii/i }));
    await user.click(screen.getByRole('button', { name: 'Pick a system' }));
    await user.click(screen.getByRole('button', { name: 'Show plan' }));

    expect(await screen.findByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Amarr VIII/ })).toBeTruthy();
  });

  it('plans a move from the picker to the destination system', async () => {
    const user = await open();
    await user.click(screen.getByRole('checkbox', { name: /select everything at amarr viii/i }));
    await user.click(screen.getByRole('button', { name: 'Pick a system' }));
    await user.click(screen.getByRole('button', { name: 'Show plan' }));

    expect(await screen.findByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.queryByText('Edit items or destination')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Back' })).toHaveLength(1);
    expect(screen.queryByRole('link', { name: /^Route Safety/ })).toBeNull();
    expect(screen.getByRole('heading', { name: /Amarr VIII/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
  });

  it('marks stacks at the destination, unticks them and keeps them out of the plan', async () => {
    const user = await open();
    await user.click(screen.getByRole('checkbox', { name: /select everything at jita 4-4/i }));
    expect(screen.getByText('1 stack · 10 m³')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Pick a system' }));
    const jita = screen.getByRole('checkbox', { name: /select everything at jita 4-4/i });
    expect((jita as HTMLInputElement).disabled).toBe(true);
    expect((jita as HTMLInputElement).checked).toBe(false);
    expect(screen.getAllByText('At destination').length).toBeGreaterThan(0);
    expect(screen.getByText('Nothing picked yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show plan' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('takes one of your stations as the destination from the chips', async () => {
    const user = await open();
    await user.click(screen.getByRole('checkbox', { name: /select everything at jita 4-4/i }));
    const group = screen.getByRole('group', { name: 'Or one of your stations' });
    const amarr = within(group).getByRole('button', { name: 'Amarr VIII' });
    await user.click(amarr);
    expect(amarr.getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Show plan' }));

    expect(await screen.findByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.getByText('Deliver everything here')).toBeTruthy();
  });

  it('folds a pickup group and keeps its picks, and selects a whole Character at once', async () => {
    const user = await open();
    await user.click(screen.getByRole('checkbox', { name: /select everything for alice/i }));
    expect(screen.getByText(/^3 stacks · /)).toBeTruthy();

    const amarr = screen.getByRole('button', { name: 'Alice, Amarr VIII, 2 of 2 stacks' });
    expect(amarr.getAttribute('aria-controls')).toBeTruthy();
    expect(amarr.getAttribute('aria-expanded')).toBe('true');
    await user.click(amarr);
    expect(amarr.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Pyerite')).toBeNull();
    expect(screen.getByText(/^3 stacks · /)).toBeTruthy();
  });

  it('keeps Show plan disabled until there is a destination and a pick away from it', async () => {
    const user = await open();
    const show = screen.getByRole('button', { name: 'Show plan' });
    expect(show).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('checkbox', { name: /select everything at jita 4-4/i }));
    expect(show).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('button', { name: 'Pick a system' }));
    expect(show).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('checkbox', { name: /select everything at amarr viii/i }));
    expect(show).not.toHaveAttribute('aria-disabled');
  });

  it('puts focus on the plan heading after Show plan, and back on Deliver to after Back', async () => {
    const user = await open();
    await user.click(screen.getByRole('checkbox', { name: /select everything at amarr viii/i }));
    await user.click(screen.getByRole('button', { name: 'Pick a system' }));
    await user.click(screen.getByRole('button', { name: 'Show plan' }));
    const plan = await screen.findByRole('heading', { name: 'Plan a move' });
    await waitFor(() => expect(document.activeElement).toBe(plan));

    await user.click(screen.getByRole('button', { name: 'Back' }));
    const deliver = await screen.findByRole('heading', { name: 'Deliver to' });
    await waitFor(() => expect(document.activeElement).toBe(deliver));
  });

  it('announces a plan that could not be worked out', async () => {
    const user = await open();
    await user.click(screen.getByRole('checkbox', { name: /select everything at amarr viii/i }));
    await user.click(screen.getByRole('button', { name: 'Pick a system' }));
    vi.mocked(planMove).mockImplementationOnce(() => {
      throw new Error('boom');
    });
    const status = screen.getAllByRole('status').find((el) => el.className.includes('sr-only'));
    expect(status).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show plan' }));
    await waitFor(() => expect(status!.textContent).toMatch(/could not work out the plan/i));
  });

  it('keeps focused rows clear of the sticky bars', async () => {
    await open();
    const scroller = screen.getByRole('region', { name: 'Plan a move' });
    expect(scroller.className).toContain('scroll-pb-');
    expect(scroller.className).toContain('max-sm:scroll-pt-');
  });
});
