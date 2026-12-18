import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter, MemoryRouter, useLocation } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { NO_CORP_CAPABILITIES } from '@/engine/corpRoles';
import type { MarketTypeEntry } from '@/sde/marketTypes';
import { CommandPaletteHost } from './CommandPaletteHost';
import { createMarketItemCatalogue, type MarketItemCatalogue } from './marketItems';
import { useCommandPalette } from './store';
import { useRecentNav } from '@/app/navPreferences';
import { GLOBAL_CACHE_CHARACTER_ID, writeCached } from '@/esi/cache';
import { usePublicInfoModalStore } from '@/stores/publicInfoModal';
import { SHIP_TREE } from '@/features/fittings/shipTree/__fixtures__/shipTreeFixture';
import { stubViewport } from '@/test/viewport';
import { loadPaletteContacts } from './contactsProvider';

const catalogueHolder = vi.hoisted(() => ({ current: null as MarketItemCatalogue | null }));
vi.mock('./marketItems', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./marketItems')>();
  return {
    ...actual,
    marketItemCatalogue: {
      load: () => catalogueHolder.current!.load(),
      peek: () => catalogueHolder.current!.peek(),
    },
  };
});
const CATALOGUE: MarketTypeEntry[] = [
  { typeId: 34, name: 'Tritanium', marketGroupId: 1, volume: 1 },
  { typeId: 35, name: 'Pyerite', marketGroupId: 1, volume: 1 },
  { typeId: 587, name: 'Rifter', marketGroupId: 2, volume: 1 },
];
function installCatalogue(load: () => Promise<MarketTypeEntry[]>) {
  catalogueHolder.current = createMarketItemCatalogue(load);
}
function lateCatalogue() {
  let resolve!: (catalogue: MarketTypeEntry[]) => void;
  const load = vi.fn(() => new Promise<MarketTypeEntry[]>((res) => (resolve = res)));
  installCatalogue(load);
  return { load, resolve: (catalogue: MarketTypeEntry[]) => resolve(catalogue) };
}

const LOCKED = new Set(['/assets']);
const pilotSearchGranted = vi.hoisted(() => ({ value: false }));
vi.mock('@/app/useGrantedScopes', () => ({
  useGrantedScopes: () => undefined,
  useLockedRoutes: () => LOCKED,
  useCharacterLacksEndpoints: () => false,
  useEndpointsGranted: () => pilotSearchGranted.value,
}));
vi.mock('@/features/corp/useCorpNavVisible', () => ({ useCorpNavVisible: () => false }));
vi.mock('@/features/corp/useCorpAccess', () => ({
  useCorpAccess: () => ({ state: 'none', capabilities: NO_CORP_CAPABILITIES }),
}));
const loadLpCorporations = vi.hoisted(() => vi.fn());
const loadSolarSystems = vi.hoisted(() => vi.fn());
const setWaypointsInGame = vi.hoisted(() => vi.fn());
vi.mock('@/features/travel/sendWaypoints', () => ({ setWaypointsInGame }));
vi.mock('@/sde/loadMarketSde', () => ({
  loadLpCorporations,
  loadSolarSystems,
  loadNpcStations: () => Promise.resolve([]),
}));
const loadShipTree = vi.hoisted(() => vi.fn());
vi.mock('@/sde/loadSde', () => ({ loadShipTree }));
const beginAddCharacterLogin = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock('@/app/loginFlow', () => ({ beginAddCharacterLogin }));
const searchPilots = vi.hoisted(() => vi.fn());
vi.mock('@/features/travel/pilotLookup', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/travel/pilotLookup')>()),
  searchPilots,
}));

function Where() {
  const { pathname, search } = useLocation();
  return (
    <>
      <p data-testid="where">{pathname}</p>
      <p data-testid="search">{search}</p>
    </>
  );
}

function renderShell() {
  return render(
    <MemoryRouter initialEntries={['/overview']}>
      <label>
        Page search
        <input />
      </label>
      <CommandPaletteHost />
      <Where />
    </MemoryRouter>
  );
}

beforeEach(async () => {
  installCatalogue(async () => CATALOGUE);
  await db.characters.clear();
  await db.characters.bulkPut([
    { characterId: 1, name: 'Alpha Pilot', ownerHash: 'a', addedAt: 1 },
    { characterId: 2, name: 'Beta Pilot', ownerHash: 'b', addedAt: 2 },
  ] as never);
  await useActiveCharacter.getState().setActiveCharacter(1);
  await db.esiCache.clear();
  loadShipTree.mockResolvedValue(SHIP_TREE);
  searchPilots.mockResolvedValue([]);
  loadSolarSystems.mockResolvedValue([
    { id: 30000142, name: 'Jita', security: 0.9, regionId: 10000002 },
  ]);
  setWaypointsInGame.mockResolvedValue({ ok: true, set: 1 });
  loadLpCorporations.mockResolvedValue([
    { id: 1000130, name: 'Sisters of EVE' },
    { id: 1000125, name: 'CONCORD' },
  ]);
});

afterEach(() => {
  act(() => useCommandPalette.getState().hide());
  vi.restoreAllMocks();
});

describe('CommandPalette', () => {
  it('opens on Ctrl+K from inside a text field', async () => {
    const user = userEvent.setup();
    renderShell();
    const pageSearch = screen.getByRole('textbox', { name: 'Page search' });
    await user.click(pageSearch);

    await user.keyboard('{Control>}k{/Control}');
    const input = await screen.findByRole('combobox', {
      name: 'Search pages, commands, characters, assets, items and pilots',
    });
    expect(input).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(pageSearch).toHaveFocus();
  });

  it('does not stack over another open dialog', async () => {
    const user = userEvent.setup();
    renderShell();
    const other = document.createElement('dialog');
    document.body.append(other);
    other.showModal();
    try {
      await user.keyboard('{Control>}k{/Control}');
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    } finally {
      other.close();
      other.remove();
    }
  });

  describe('empty query', () => {
    function matchDesktop(matches: boolean) {
      stubViewport(() => matches);
    }
    const HINT = /paste a fit, item list, Local list or D-Scan/;

    it('shows the hint and Recent, not a Pages list, on a desktop layout', async () => {
      matchDesktop(true);
      useRecentNav.setState({ value: ['/overview', '/industry', '/assets'], hydrated: true });
      const user = userEvent.setup();
      renderShell();
      await user.keyboard('{Control>}k{/Control}');
      await screen.findByRole('combobox');
      expect(screen.getByText(HINT)).toBeInTheDocument();
      const recent = screen.getByRole('region', { name: 'Recent' });
      expect(
        within(recent)
          .getAllByRole('link')
          .map((link) => link.textContent)
      ).toEqual(['Industry', 'Assets']);
      expect(screen.queryByRole('group', { name: 'Pages' })).not.toBeInTheDocument();
    });

    it('a Recent button closes the palette and navigates', async () => {
      matchDesktop(true);
      useRecentNav.setState({ value: ['/industry'], hydrated: true });
      const user = userEvent.setup();
      renderShell();
      await user.keyboard('{Control>}k{/Control}');
      await user.click(await screen.findByRole('link', { name: 'Industry' }));
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      expect(screen.getByTestId('where')).toHaveTextContent('/industry');
    });

    it('shows only the hint on a phone layout', async () => {
      matchDesktop(false);
      useRecentNav.setState({ value: ['/industry'], hydrated: true });
      const user = userEvent.setup();
      renderShell();
      await user.keyboard('{Control>}k{/Control}');
      await screen.findByRole('combobox');
      expect(screen.getByText(HINT)).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Recent' })).not.toBeInTheDocument();
    });

    it('shows no Recent heading before there is a recent view', async () => {
      matchDesktop(true);
      useRecentNav.setState({ value: [], hydrated: true });
      const user = userEvent.setup();
      renderShell();
      await user.keyboard('{Control>}k{/Control}');
      await screen.findByRole('combobox');
      expect(screen.getByText(HINT)).toBeInTheDocument();
      expect(screen.queryByText('Recent')).not.toBeInTheDocument();
    });

    it('drops the hint and Recent once a query is typed, and finds pages again', async () => {
      matchDesktop(true);
      useRecentNav.setState({ value: ['/industry'], hydrated: true });
      const user = userEvent.setup();
      renderShell();
      await user.keyboard('{Control>}k{/Control}');
      await user.type(await screen.findByRole('combobox'), 'overview');
      expect(screen.queryByText(HINT)).not.toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Recent' })).not.toBeInTheDocument();
      const pages = screen.getByRole('group', { name: 'Pages' });
      expect(within(pages).getByRole('option', { name: 'Overview' })).toBeInTheDocument();
    });
  });

  it('keeps the decoration-only text-faint token out of the list', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'settings');
    const list = await screen.findByRole('listbox');
    expect(list.querySelectorAll('.text-text-faint')).toHaveLength(0);
  });

  it('finds Industry › Opportunities for "opp" and Enter navigates there', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'opp');

    const pages = screen.getByRole('group', { name: 'Pages' });
    const option = within(pages).getByRole('option', { name: 'Industry › Opportunities' });
    expect(option).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-activedescendant', option.id);

    await user.keyboard('{Enter}');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/industry/opportunities');
  });

  it('finds a solar system: Enter opens its route, Shift+Enter sets the waypoint and stays open', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'jita');

    const places = await screen.findByRole('group', { name: 'Places' });
    expect(within(places).getByRole('option', { name: /Jita/ })).toHaveAttribute(
      'aria-selected',
      'true'
    );

    await user.keyboard('{Shift>}{Enter}{/Shift}');
    expect(setWaypointsInGame).toHaveBeenCalledWith(1, [30000142]);
    expect(await screen.findByText('Destination set to Jita')).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/travel/route');
    expect(screen.getByTestId('search')).toHaveTextContent('stops=30000142');
  });

  it('replaces its history entry when a result navigates, so Back returns to the page under it', async () => {
    window.history.replaceState(null, '', '/overview');
    const user = userEvent.setup();
    render(
      <BrowserRouter>
        <CommandPaletteHost />
        <Where />
      </BrowserRouter>
    );
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'opp');
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('where')).toHaveTextContent('/industry/opportunities');
    expect(window.history.state).not.toHaveProperty('__neocomOverlay');

    act(() => window.history.back());
    await vi.waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/overview'));
    expect(window.history.state).not.toHaveProperty('__neocomOverlay');
  });

  it('keeps groups in a fixed order, hides empty ones, and arrows across the boundary', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'settings');
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Pilots' })).toBeNull());

    const groups = screen
      .getAllByRole('group')
      .map((group) => group.getAttribute('aria-labelledby'));
    const names = groups.map((id) => document.getElementById(id!)!.textContent);
    expect(names).toEqual(['Pages', 'Commands']);

    const pagesGroup = () => within(screen.getByRole('group', { name: 'Pages' }));
    expect(pagesGroup().getAllByRole('option')).toHaveLength(3);
    for (let i = 0; i < 3; i++) await user.keyboard('{ArrowDown}');
    const pageOptions = pagesGroup().getAllByRole('option');
    expect(pageOptions.length).toBeGreaterThan(3);
    expect(pageOptions[3]).toHaveAttribute('aria-selected', 'true');
    for (let i = 3; i < pageOptions.length; i++) await user.keyboard('{ArrowDown}');
    const command = within(screen.getByRole('group', { name: 'Commands' })).getAllByRole(
      'option'
    )[0];
    expect(command).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{End}{ArrowDown}');
    expect(pageOptions[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('moves the highlight with Tab and Shift+Tab, and Enter then opens it', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    const input = await screen.findByRole('combobox');
    await user.type(input, 'settings');
    const options = screen.getAllByRole('option');
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    await user.tab();
    expect(input).toHaveFocus();
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    await user.tab({ shift: true });
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('marks a locked page and still navigates to it', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'assets');
    const assets = screen.getByRole('option', { name: 'Assets, Needs a new login' });
    await user.click(assets);
    expect(screen.getByTestId('where')).toHaveTextContent('/assets');
  });

  it('switches the active Character', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'beta');
    const characters = await screen.findByRole('group', { name: 'Characters' });
    await user.click(within(characters).getByRole('option', { name: 'Beta Pilot' }));
    await vi.waitFor(() => expect(useActiveCharacter.getState().activeCharacterId).toBe(2));
  });

  it('starts loading the item catalogue on open and fills Market Items in for the latest query', async () => {
    const catalogue = lateCatalogue();
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    const input = await screen.findByRole('combobox');
    expect(catalogue.load).toHaveBeenCalledTimes(1);

    await user.type(input, 'rif');
    expect(input).toHaveValue('rif');
    const marketItems = () => screen.getByRole('group', { name: 'Market items' });
    expect(within(marketItems()).getByText('Searching…')).toBeInTheDocument();
    await user.type(input, 't');
    expect(input).toHaveValue('rift');

    await act(async () => catalogue.resolve(CATALOGUE));
    const items = await screen.findByRole('group', { name: 'Market items' });
    expect(
      within(items)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Rifter']);
    expect(within(items).queryByText('Searching…')).not.toBeInTheDocument();
    expect(catalogue.load).toHaveBeenCalledTimes(1);
  });

  it('shows a catalogue failure inside Market Items only (online: the generic copy); the other groups keep working', async () => {
    installCatalogue(() => Promise.reject(new Error('offline')));
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'settings');

    const items = await screen.findByRole('group', { name: 'Market items' });
    expect(await within(items).findByText("Couldn't load these results.")).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    expect(within(items).queryByRole('option')).not.toBeInTheDocument();
    const pages = screen.getByRole('group', { name: 'Pages' });
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        /^\d+ results?\..*Couldn't load these results\.$/
      )
    );
    expect(within(pages).getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('where')).toHaveTextContent('/settings');
  });

  it('names the one-time download when the catalogue fails offline', async () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    installCatalogue(() => Promise.reject(new TypeError('Failed to fetch')));
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'settings');
    const items = await screen.findByRole('group', { name: 'Market items' });
    expect(
      await within(items).findByText(
        'Item search needs a one-time download. Connect once to get it.'
      )
    ).toBeInTheDocument();
  });

  it('shows a count in each section header and no footer note, and announces results', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'settings');

    expect(screen.queryByText(/keep typing to narrow/i)).not.toBeInTheDocument();
    const heading = document.getElementById(
      screen.getByRole('group', { name: 'Pages' }).getAttribute('aria-labelledby')!
    )!;
    expect(heading.parentElement).toHaveTextContent(/^Pages\d+\+?$/);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/\d+ results?/));
  });

  it('keeps the search field outside the scrolling results', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    const input = await screen.findByRole('combobox');
    await user.type(input, 'settings');
    const list = screen.getByRole('listbox');
    expect(list).toHaveClass('overflow-y-auto');
    expect(list).not.toContainElement(input);
  });

  it('opens the Market Browser on a picked item', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'rifter');
    const items = await screen.findByRole('group', { name: 'Market items' });
    await user.click(within(items).getByRole('option', { name: 'Rifter' }));

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/market/browser');
    expect(screen.getByTestId('search')).toHaveTextContent('type=587');
  });

  it('runs the Add character command through the login flow', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'add char');
    await user.keyboard('{Enter}');
    expect(beginAddCharacterLogin).toHaveBeenCalledTimes(1);
  });

  describe('Contacts group', () => {
    const fetchSpy = vi.fn();

    beforeEach(async () => {
      vi.stubGlobal('fetch', fetchSpy);
      fetchSpy.mockReset();
      usePublicInfoModalStore.getState().close();
      await Promise.all([db.tokens.clear(), db.esiCache.clear()]);
      await writeCached(
        1,
        'contacts',
        [{ contact_id: 90, contact_type: 'corporation', standing: -10 }],
        Date.now()
      );
      await writeCached(GLOBAL_CACHE_CHARACTER_ID, 'name:90', 'Pirate Holdings', Date.now());
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    async function grantContacts(scopes: string[]) {
      await db.tokens.put({
        characterId: 1,
        accessToken: 'x',
        refreshToken: 'y',
        expiresAt: Date.now() + 60_000,
        scopes,
      });
    }

    it('lists a matching contact with its standing, opens Public Info, and never fetches', async () => {
      await grantContacts(['esi-characters.read_contacts.v1']);
      const user = userEvent.setup();
      renderShell();
      await user.keyboard('{Control>}k{/Control}');
      await user.type(await screen.findByRole('combobox'), 'pirate');

      const option = await screen.findByRole('option', { name: /Pirate Holdings/ });
      expect(screen.getByRole('group', { name: 'Contacts' })).toContainElement(option);
      expect(option).toHaveTextContent('Corp · -10 Alpha Pilot');
      await user.keyboard('{Enter}');
      expect(usePublicInfoModalStore.getState().request).toEqual({ kind: 'corporation', id: 90 });
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('never shows the group without the contacts scope', async () => {
      await grantContacts([]);
      const user = userEvent.setup();
      renderShell();
      await user.keyboard('{Control>}k{/Control}');
      await user.type(await screen.findByRole('combobox'), 'pirate');
      await act(async () => {
        await loadPaletteContacts();
      });
      expect(screen.queryByRole('group', { name: 'Contacts' })).not.toBeInTheDocument();
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe('Ships', () => {
    it('finds a hull by name and Enter opens the Ship Tree on it', async () => {
      const user = userEvent.setup();
      renderShell();
      await user.keyboard('{Control>}k{/Control}');
      await user.type(await screen.findByRole('combobox'), 'tengu');
      const ships = await screen.findByRole('group', { name: 'Ships' });
      expect(await within(ships).findByRole('option', { name: /Tengu/ })).toBeVisible();
      await user.keyboard('{Enter}');
      expect(screen.getByTestId('where')).toHaveTextContent('/ships/tree');
      expect(screen.getByTestId('search')).toHaveTextContent('?ship=29984');
    });
  });

  describe('LP Stores', () => {
    it('finds "Sisters of EVE" for "sisters" and Enter opens its store', async () => {
      const user = userEvent.setup();
      renderShell();
      await user.keyboard('{Control>}k{/Control}');
      await user.type(await screen.findByRole('combobox'), 'sisters');
      const stores = await screen.findByRole('group', { name: 'LP Stores' });
      const option = await within(stores).findByRole('option', { name: 'Sisters of EVE' });
      expect(option).toHaveAttribute('aria-selected', 'true');
      await user.keyboard('{Enter}');
      expect(screen.getByTestId('where')).toHaveTextContent('/wallet/lp-store/1000130');
    });

    it('shows the balance only for a corp the active Character holds LP with', async () => {
      await writeCached(1, 'loyalty', [{ corporation_id: 1000130, loyalty_points: 12500 }], 1);
      const user = userEvent.setup();
      renderShell();
      await user.keyboard('{Control>}k{/Control}');
      await user.type(await screen.findByRole('combobox'), 'co');
      const stores = await screen.findByRole('group', { name: 'LP Stores' });
      expect(await within(stores).findByRole('option', { name: 'CONCORD' })).not.toHaveTextContent(
        'LP'
      );

      await user.clear(screen.getByRole('combobox'));
      await user.type(screen.getByRole('combobox'), 'sisters');
      const sisters = await within(
        await screen.findByRole('group', { name: 'LP Stores' })
      ).findByRole('option', { name: /Sisters of EVE/ });
      expect(sisters).toHaveTextContent((12500).toLocaleString() + ' LP');
    });

    it('never blocks typing or the other groups while the corporation list loads', async () => {
      loadLpCorporations.mockReturnValue(new Promise(() => {}));
      const user = userEvent.setup();
      renderShell();
      await user.keyboard('{Control>}k{/Control}');
      const input = await screen.findByRole('combobox');
      await user.type(input, 'opp');
      expect(input).toHaveValue('opp');
      const pages = screen.getByRole('group', { name: 'Pages' });
      expect(
        within(pages).getByRole('option', { name: 'Industry › Opportunities' })
      ).toHaveAttribute('aria-selected', 'true');
      expect(
        within(screen.getByRole('group', { name: 'LP Stores' })).getByText('Searching…')
      ).toBeInTheDocument();
    });
  });
});

describe('CommandPalette pilots and the empty state', () => {
  it('lists a pilot the typed name finds, and Enter opens that pilot in Pilot Lookup', async () => {
    searchPilots.mockResolvedValue([{ characterId: 42, name: 'Mero Otichoda' }]);
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'Mero Otichoda');
    expect(await screen.findByRole('option', { name: /Mero Otichoda/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Pilots' })).toBeInTheDocument();
    expect(searchPilots).toHaveBeenLastCalledWith('Mero Otichoda', expect.any(AbortSignal), null);
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('where')).toHaveTextContent('/travel/pilot');
    expect(screen.getByTestId('search')).toHaveTextContent('?pilot=42');
  });

  it('searches partial names as the active character once its grant covers the pilot search', async () => {
    pilotSearchGranted.value = true;
    try {
      const user = userEvent.setup();
      renderShell();
      await user.keyboard('{Control>}k{/Control}');
      await user.type(await screen.findByRole('combobox'), 'mero oti');
      await waitFor(() =>
        expect(searchPilots).toHaveBeenLastCalledWith('mero oti', expect.any(AbortSignal), 1)
      );
    } finally {
      pilotSearchGranted.value = false;
    }
  });

  it('asks a visitor with no results to log in with EVE Online', async () => {
    beginAddCharacterLogin.mockClear();
    await db.characters.clear();
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'zzzzqq');
    expect(await screen.findByText(/No results found/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /log in with eve online/i }));
    expect(beginAddCharacterLogin).toHaveBeenCalledOnce();
  });

  it('only says nothing matches to someone who is already logged in', async () => {
    const user = userEvent.setup();
    renderShell();
    await user.keyboard('{Control>}k{/Control}');
    await user.type(await screen.findByRole('combobox'), 'zzzzqq');
    expect(await screen.findByText('Nothing matches.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /log in with eve online/i })).toBeNull();
  });
});
