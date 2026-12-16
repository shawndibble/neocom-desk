import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import '@/i18n';
import { hullCountsFor, layoutShipTree } from '@/engine/shipTree/layout';
import { classNeedsOmega } from '@/engine/shipTree/rules';
import { CALDARI_FACTION_ID, treeFor } from '@/engine/shipTree/templates';
import { loadMasteries, loadShipTree } from '@/sde/loadSde';
import type { TargetPlan } from '@/features/skills/useTargetPlan';
import { useActiveCharacter } from '@/stores/activeCharacter';
import {
  CATALOG,
  CROW,
  HOOKBILL,
  IBIS,
  MERLIN,
  SHIP_TREE,
  TENGU,
  WORM,
} from './__fixtures__/shipTreeFixture';
import { clearShipTreeCatalogCache } from './shipTreeCatalogs';
import { ShipTreeTab } from './ShipTreeTab';
import { useShipTreeViewPreference } from './shipTreeViewPreference';
import { LocationProbe } from '@/test/LocationProbe';

vi.mock('@/sde/loadSde', async (importOriginal) => {
  const f = await import('./__fixtures__/shipTreeFixture');
  return {
    ...(await importOriginal<object>()),
    loadShipTree: vi.fn(async () => f.SHIP_TREE),
    loadMasteries: vi.fn(async () => f.MASTERIES),
  };
});
vi.mock('@/features/skills/skillMap', async (importOriginal) => {
  const f = await import('./__fixtures__/shipTreeFixture');
  return {
    ...(await importOriginal<object>()),
    loadSkillCatalog: vi.fn(async () => f.CATALOG),
  };
});
const ATTRIBUTES = { intelligence: 20, memory: 20, perception: 20, willpower: 20, charisma: 19 };
const NO_TRAINED = new Map();
const skills = vi.hoisted(() => ({ known: true }));
vi.mock('@/features/skills/planner/usePlanEditorData', async () => {
  const f = await import('./__fixtures__/shipTreeFixture');
  return {
    usePlanEditorData: (characterId: number | null) => ({
      catalog: characterId === null || !skills.known ? null : f.CATALOG,
      trainedSkills: characterId === null || !skills.known ? NO_TRAINED : f.TRAINED,
      trainedSkillsKnown: characterId !== null && skills.known,
      attributes: ATTRIBUTES,
      implants: {},
    }),
  };
});
const target: TargetPlan = {
  plans: [],
  targetPlanId: null,
  setTargetPlanId: vi.fn(),
  addEntries: vi.fn(async (entries) => ({ planId: 'p', planName: 'Crow', added: [...entries] })),
  removeEntries: vi.fn(async () => {}),
};
vi.mock('@/features/skills/useTargetPlan', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTargetPlan: () => target,
}));

function renderTab(path = '/ships/tree') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="*"
          element={
            <>
              <ShipTreeTab />
              <LocationProbe />
              <Link to="/ships/tree">Tree link</Link>
            </>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

async function flyGroup(user: ReturnType<typeof userEvent.setup>) {
  if (!screen.queryByRole('group', { name: 'Can you fly it?' }))
    await user.click(screen.getByRole('button', { name: /^Filters/ }));
  return screen.getByRole('group', { name: 'Can you fly it?' });
}

const tile = (container: HTMLElement, typeID: number) =>
  container.querySelector<HTMLElement>(`[data-ship="${typeID}"]`)!;

beforeEach(async () => {
  localStorage.clear();
  clearShipTreeCatalogCache();
  skills.known = true;
  useActiveCharacter.setState({ activeCharacterId: 1, hydrated: true });
  await useShipTreeViewPreference.getState().setValue(null);
});

describe('ShipTreeTab — map', () => {
  it('opens on the Caldari map by default, with every faction in the bar', async () => {
    renderTab();
    const map = await screen.findByRole('region', { name: 'Caldari State ship tree' });
    expect(map).toBeVisible();
    expect(screen.getByTestId('ship-tree-map')).toHaveAttribute('data-zoom', '1.00');
    const bar = within(map).getByRole('group', { name: 'Factions' });
    expect(
      within(within(map).getByTestId('ship-tree-legend')).getByText('Mastery V')
    ).toBeVisible();
    expect(within(bar).getByRole('button', { name: /Caldari State/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(within(bar).getByRole('button', { name: /Guristas Pirates/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Merlin — Can fly' })).toBeInTheDocument();
    expect(screen.getByText('4 / 5 hulls flyable')).toBeInTheDocument();
  });

  it('sets the artwork credit in a readable colour, not the decorative faint one', async () => {
    renderTab();
    await screen.findByRole('region', { name: 'Caldari State ship tree' });
    const credit = screen.getByText(/EVE Online artwork/);
    expect(credit).toHaveClass('text-text-dim');
    expect(credit).not.toHaveClass('text-text-faint');
  });

  it('marks each tile with its tone and tech corner', async () => {
    const { container } = renderTab();
    await screen.findByRole('region', { name: 'Caldari State ship tree' });
    expect(tile(container, MERLIN).dataset.tone).toBe('elite');
    expect(tile(container, IBIS).dataset.tone).toBe('canFly');
    expect(tile(container, CROW).dataset.tone).toBe('locked');
    expect(tile(container, CROW).querySelector('[data-tech]')?.textContent).toBe('II');
    expect(tile(container, TENGU).querySelector('[data-tech]')?.textContent).toBe('III');
    expect(tile(container, HOOKBILL).querySelector('[data-tech]')?.textContent).toBe('◇');
    expect(tile(container, IBIS).querySelector('[data-tech]')).toBeNull();
    expect(tile(container, MERLIN).querySelector('.ring')?.textContent).toBe('V');
    expect(tile(container, IBIS).querySelector('.ring')?.textContent).toBe('');
  });

  it('draws one Ω, before the Interceptor, and dims the locked class', async () => {
    const { container } = renderTab();
    await screen.findByRole('region', { name: 'Caldari State ship tree' });
    expect(container.querySelectorAll('[data-omega]')).toHaveLength(1);
    expect(container.querySelector('[data-class="10"]')).toHaveAttribute('data-unlocked', 'false');
    expect(container.querySelector('[data-class="8"]')).toHaveAttribute('data-unlocked', 'true');
  });

  it('shows the hover card with the bonuses grouped as in game', async () => {
    renderTab();
    fireEvent.mouseEnter(await screen.findByRole('button', { name: 'Merlin — Can fly' }));
    const card = screen.getByTestId('ship-tree-hover-card');
    expect(within(card).getByText('Caldari Frigate bonuses (per skill level):')).toBeVisible();
    expect(within(card).getByText('Role bonus:')).toBeVisible();
    expect(within(card).getByText('5%')).toBeVisible();
  });

  it('keeps the hover card open while the pointer crosses onto it, closes on leaving it', async () => {
    renderTab();
    const merlin = await screen.findByRole('button', { name: 'Merlin — Can fly' });
    vi.useFakeTimers();
    fireEvent.mouseEnter(merlin);
    fireEvent.mouseLeave(merlin);
    const card = screen.getByTestId('ship-tree-hover-card');
    fireEvent.mouseEnter(card);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    vi.useRealTimers();
    expect(screen.getByTestId('ship-tree-hover-card')).toBeInTheDocument();
    fireEvent.mouseLeave(card);
    expect(screen.queryByTestId('ship-tree-hover-card')).not.toBeInTheDocument();
  });

  it('closes the hover card after a beat once the pointer leaves the tile', async () => {
    renderTab();
    const merlin = await screen.findByRole('button', { name: 'Merlin — Can fly' });
    fireEvent.mouseEnter(merlin);
    fireEvent.mouseLeave(merlin);
    expect(screen.getByTestId('ship-tree-hover-card')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByTestId('ship-tree-hover-card')).not.toBeInTheDocument()
    );
  });

  it('dismisses the hover card with Escape, leaving focus on the tile', async () => {
    renderTab();
    const tile = await screen.findByRole('button', { name: 'Merlin — Can fly' });
    tile.focus();
    fireEvent.mouseEnter(tile);
    expect(screen.getByTestId('ship-tree-hover-card')).toBeVisible();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByTestId('ship-tree-hover-card')).not.toBeInTheDocument();
    expect(tile).toHaveFocus();
  });

  it('labels the zoom percentage for screen readers', async () => {
    renderTab();
    const label = await screen.findByText(/zoom level/i, { selector: 'span.sr-only' });
    expect(label.parentElement).toHaveTextContent('Zoom level: 100%');
    expect(label.parentElement).not.toHaveAttribute('aria-label');
  });

  it('announces the search result count, and says so when nothing matches', async () => {
    const user = userEvent.setup();
    renderTab();
    const search = await screen.findByRole('searchbox', { name: 'Search hulls in every faction' });
    await user.type(search, 'wor');
    await waitFor(() =>
      expect(screen.getAllByRole('status')[0]).toHaveTextContent(/\d+ hulls? match/)
    );
    await user.clear(search);
    await user.type(search, 'zzzz');
    await waitFor(() =>
      expect(screen.getAllByRole('status')[0]).toHaveTextContent('No hulls match')
    );
    await user.clear(search);
    await waitFor(() => expect(screen.getAllByRole('status')[0]).toBeEmptyDOMElement());
  });

  it('names a search result with its fly status', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.type(
      await screen.findByRole('searchbox', { name: 'Search hulls in every faction' }),
      'merlin'
    );
    const results = screen.getByRole('list', { name: 'Matching hulls' });
    expect(within(results).getByRole('button', { name: /Can fly\s*Merlin/ })).toBeInTheDocument();
  });

  it('resets to 100% on a faction switch, even after the reader zoomed', async () => {
    const user = userEvent.setup();
    renderTab();
    const map = await screen.findByTestId('ship-tree-map');
    fireEvent.wheel(map, { deltaY: -300 });
    expect(map).not.toHaveAttribute('data-zoom', '1.00');
    await user.click(await screen.findByRole('button', { name: /Guristas Pirates/ }));
    expect(await screen.findByRole('region', { name: 'Guristas Pirates ship tree' })).toBeVisible();
    expect(screen.getByTestId('ship-tree-map')).toHaveAttribute('data-zoom', '1.00');
  });

  it('switches faction from the bar and keeps it in the URL', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByRole('button', { name: /Guristas Pirates/ }));
    expect(await screen.findByRole('region', { name: 'Guristas Pirates ship tree' })).toBeVisible();
    expect(screen.getByTestId('location')).toHaveTextContent('/ships/tree?faction=500010');
    expect(screen.getByRole('button', { name: 'Switch to Caldari State' })).toBeInTheDocument();
  });

  it('reads the faction from the URL and falls back to Caldari for one it lacks', async () => {
    const { unmount } = renderTab('/ships/tree?faction=500010');
    expect(await screen.findByRole('region', { name: 'Guristas Pirates ship tree' })).toBeVisible();
    unmount();
    renderTab('/ships/tree?faction=123');
    expect(await screen.findByRole('region', { name: 'Caldari State ship tree' })).toBeVisible();
  });

  it("searches every faction: picking another faction's hull switches to it and opens it", async () => {
    const user = userEvent.setup();
    renderTab();
    const search = await screen.findByRole('searchbox', { name: 'Search hulls in every faction' });
    await user.type(search, 'wor{Enter}');
    expect(await screen.findByRole('region', { name: 'Guristas Pirates ship tree' })).toBeVisible();
    expect(await screen.findByRole('dialog', { name: 'Worm' })).toBeVisible();
  });
});

describe('ShipTreeTab — loading', () => {
  it("says so when the tree can't be loaded, rather than spinning forever", async () => {
    vi.mocked(loadShipTree).mockRejectedValueOnce(new Error('offline'));
    renderTab();
    expect(await screen.findByText("Couldn't load the ship tree")).toBeVisible();
    expect(screen.queryByText('Loading the ship tree…')).not.toBeInTheDocument();
  });

  it('offers Retry on a failed tree load, and the offline copy when there is no connection', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    try {
      vi.mocked(loadShipTree).mockRejectedValueOnce(new TypeError('Failed to fetch'));
      renderTab();
      expect(await screen.findByText(/isn't downloaded on this device yet/)).toBeVisible();
      expect(screen.queryByText(/reload the page/)).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByRole('region', { name: 'Caldari State ship tree' })).toBeVisible();
    } finally {
      Reflect.deleteProperty(navigator, 'onLine');
    }
  });

  it('keeps the tree when only the Mastery data is missing, and says so with a Retry', async () => {
    vi.mocked(loadMasteries).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderTab();
    await screen.findByRole('region', { name: 'Caldari State ship tree' });
    expect(await screen.findByText(/Mastery badges need data/)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText(/Mastery badges need data/)).toBeNull());
  });

  it("marks nothing flyable until the Character's skills have been read", async () => {
    skills.known = false;
    const { container } = renderTab();
    await screen.findByRole('region', { name: 'Caldari State ship tree' });
    for (const id of [MERLIN, IBIS, CROW]) expect(tile(container, id).dataset.tone).toBe('locked');
    expect(screen.queryByRole('button', { name: /Can fly|to fly/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Merlin' })).toBeInTheDocument();
    expect(screen.getByText('0 / 5 hulls flyable')).toBeVisible();
  });
});

describe('ShipTreeTab — view switch', () => {
  it('switches to the ladder and back, remembering the choice', async () => {
    const user = userEvent.setup();
    const { container } = renderTab();
    const views = await screen.findByRole('group', { name: 'Ship tree view' });
    await user.click(within(views).getByRole('button', { name: 'Ladder' }));
    expect(screen.queryByRole('region', { name: /ship tree$/ })).not.toBeInTheDocument();
    expect(container.querySelector('details[data-class="8"]')).toBeInTheDocument();
    expect(useShipTreeViewPreference.getState().value).toBe('ladder');

    await user.click(
      within(screen.getByRole('group', { name: 'Ship tree view' })).getByRole('button', {
        name: 'Map',
      })
    );
    expect(screen.getByRole('region', { name: 'Caldari State ship tree' })).toBeVisible();
    expect(useShipTreeViewPreference.getState().value).toBe('map');
  });
});

describe('ShipTreeTab — ladder', () => {
  beforeEach(async () => {
    await useShipTreeViewPreference.getState().setValue('ladder');
  });

  it('carries the map marks: class counts, Ω chip, tech corners, tone and badge', async () => {
    const { container } = renderTab();
    await screen.findByRole('button', { name: /Merlin/ });
    const frigate = container.querySelector<HTMLElement>('details[data-class="8"]')!;
    expect(within(frigate.querySelector('summary')!).getByText('1/1 flyable')).toBeVisible();
    const interceptor = container.querySelector<HTMLElement>('details[data-class="10"]')!;
    expect(interceptor.querySelector('[data-omega]')).not.toBeNull();
    expect(container.querySelectorAll('[data-omega]')).toHaveLength(1);
    expect(interceptor).toHaveAttribute('data-unlocked', 'false');

    const crow = container.querySelector<HTMLElement>(`button[data-ship="${CROW}"]`)!;
    expect(crow.querySelector('[data-tech]')?.textContent).toBe('II');
    expect(crow.querySelector('[data-tone]')).toHaveAttribute('data-tone', 'locked');
    expect(crow).toHaveTextContent(/to fly/);
    const merlin = container.querySelector<HTMLElement>(`button[data-ship="${MERLIN}"]`)!;
    expect(merlin.querySelector('[data-tone]')).toHaveAttribute('data-tone', 'elite');
    expect(merlin.querySelector('.ring')?.textContent).toBe('V');
    expect(merlin).toHaveTextContent('Mastery V');
    const ibis = container.querySelector<HTMLElement>(`button[data-ship="${IBIS}"]`)!;
    expect(ibis).toHaveTextContent('Can fly');
  });

  it("chips exactly the classes the map's layout puts an Ω before", async () => {
    const { container } = renderTab();
    await screen.findByRole('button', { name: /Merlin/ });
    const chips = [...container.querySelectorAll('[data-omega]')].map((el) =>
      Number(el.closest<HTMLElement>('details')!.dataset.class)
    );
    const factionID = CALDARI_FACTION_ID;
    const counts = hullCountsFor(SHIP_TREE, factionID);
    const alphaMax = (id: number) => CATALOG.engineSkills.get(id)?.alphaMaxLevel ?? 0;
    const layout = layoutShipTree({
      factionID,
      defs: treeFor(factionID, new Set(counts.keys())),
      hullCounts: counts,
      needsOmega: (id) => classNeedsOmega(SHIP_TREE.groups[String(id)], factionID, alphaMax),
      parentEmpires: () => [],
    });
    expect(layout.omegas.length).toBeGreaterThan(0);
    expect(chips.sort()).toEqual(layout.omegas.map((o) => o.classId).sort());
  });

  it("searches every faction's hulls; a pick goes to the hull and opens its window", async () => {
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    const user = userEvent.setup();
    const { container } = renderTab();
    await user.type(
      await screen.findByRole('searchbox', { name: 'Search hulls in every faction' }),
      'worm'
    );
    await user.click(
      within(screen.getByRole('list', { name: 'Matching hulls' })).getByRole('button', {
        name: /Worm/,
      })
    );
    expect(screen.getByTestId('location')).toHaveTextContent('faction=500010');
    expect(await screen.findByRole('dialog', { name: 'Worm' })).toBeVisible();
    const row = container.querySelector<HTMLElement>(`button[data-ship="${WORM}"]`)!;
    expect(row).toHaveAttribute('aria-current', 'true');
    await waitFor(() => expect(scrolled).toHaveBeenCalled());
    expect(scrolled.mock.contexts.at(-1)).toBe(row);
  });

  it('keeps the open hull in the list even when the filters would hide it', async () => {
    const user = userEvent.setup();
    const { container } = renderTab('/ships/tree?fly=cantFly');
    await screen.findByRole('button', { name: /Crow/ });
    expect(container.querySelector(`button[data-ship="${MERLIN}"]`)).toBeNull();
    await user.type(
      screen.getByRole('searchbox', { name: 'Search hulls in every faction' }),
      'merlin'
    );
    await user.click(
      within(screen.getByRole('list', { name: 'Matching hulls' })).getByRole('button', {
        name: /Merlin/,
      })
    );
    expect(await screen.findByRole('dialog', { name: 'Merlin' })).toBeVisible();
    expect(container.querySelector(`button[data-ship="${MERLIN}"]`)).toHaveAttribute(
      'aria-current',
      'true'
    );
  });

  it("opens a picked hull's section when it's in this faction", async () => {
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    const user = userEvent.setup();
    const { container } = renderTab();
    await screen.findByRole('button', { name: /Merlin/ });
    const interceptor = container.querySelector<HTMLDetailsElement>('details[data-class="10"]')!;
    expect(interceptor.open).toBe(false);
    await user.type(
      screen.getByRole('searchbox', { name: 'Search hulls in every faction' }),
      'crow'
    );
    await user.click(
      within(screen.getByRole('list', { name: 'Matching hulls' })).getByRole('button', {
        name: /Crow/,
      })
    );
    expect(await screen.findByRole('dialog', { name: 'Crow' })).toBeVisible();
    expect(interceptor.open).toBe(true);
    await waitFor(() =>
      expect(scrolled.mock.contexts.at(-1)).toBe(
        container.querySelector(`button[data-ship="${CROW}"]`)
      )
    );
  });

  it('puts the faction bar under the toolbar, whose filters change its counts', async () => {
    renderTab();
    const search = await screen.findByRole('searchbox', { name: 'Search hulls in every faction' });
    const factions = screen.getByRole('group', { name: 'Factions' });
    expect(
      search.compareDocumentPosition(factions) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    const funnel = screen.getByRole('button', { name: /^Filters/ });
    expect(
      funnel.compareDocumentPosition(screen.getByRole('button', { name: 'Expand all' })) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('nests specialised classes under their parent', async () => {
    const { container } = renderTab();
    await screen.findByRole('button', { name: /Merlin/ });
    const frigate = container.querySelector('details[data-class="8"]')!;
    expect(frigate.querySelector('details[data-class="9"]')).not.toBeNull();
    expect(frigate.querySelector('details[data-class="10"]')).not.toBeNull();
  });

  it('splits the faction by fly state, counting each tab, and keeps it in the URL', async () => {
    const user = userEvent.setup();
    const { container } = renderTab();
    await screen.findByRole('button', { name: /Crow/ });
    const tabs = await flyGroup(user);
    expect(within(tabs).getByRole('button', { name: 'All 5' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();

    await user.click(within(tabs).getByRole('button', { name: "Can't fly 1" }));
    expect(screen.getByTestId('location')).toHaveTextContent('fly=cantFly');
    expect(screen.getByRole('button', { name: /Crow/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Merlin/ })).not.toBeInTheDocument();
    const interceptor = container.querySelector('details[data-class="10"] summary')!;
    expect(interceptor).toHaveTextContent('1 of 1');

    await user.click(within(tabs).getByRole('button', { name: 'Can fly 4' }));
    expect(screen.queryByRole('button', { name: /Crow/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Merlin/ })).toBeVisible();
  });

  it("narrows to picked Mastery tiers, off under Can't fly", async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole('button', { name: /Merlin/ });
    await waitFor(() => expect(screen.queryByText(/Mastery badges need data/)).toBeNull());
    await user.click(screen.getByRole('button', { name: /^Filters/ }));
    const tiers = screen.getByRole('group', { name: 'Mastery' });
    await user.click(within(tiers).getByRole('button', { name: /^V/ }));
    expect(screen.getByTestId('location')).toHaveTextContent('mastery=5');
    expect(screen.getByRole('button', { name: /Merlin/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Ibis/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Filters \(1/ })).toBeInTheDocument();

    await user.click(
      within(await flyGroup(user)).getByRole('button', {
        name: "Can't fly 1",
      })
    );
    for (const chip of within(tiers).getAllByRole('button'))
      expect(chip).toHaveAttribute('aria-disabled', 'true');
  });

  it('opens every section on a filter change; Expand all and Collapse all drive them', async () => {
    const user = userEvent.setup();
    const { container } = renderTab();
    await screen.findByRole('button', { name: /Merlin/ });
    const interceptor = container.querySelector<HTMLDetailsElement>('details[data-class="10"]')!;
    expect(interceptor.open).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(interceptor.open).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(interceptor.open).toBe(false);
    expect(container.querySelector<HTMLDetailsElement>('details[data-class="8"]')!.open).toBe(
      false
    );

    await user.click(
      within(await flyGroup(user)).getByRole('button', {
        name: "Can't fly 1",
      })
    );
    await waitFor(() =>
      expect(container.querySelector<HTMLDetailsElement>('details[data-class="10"]')!.open).toBe(
        true
      )
    );
  });

  it('reopens every section when the filter changes from the URL (Back)', async () => {
    const user = userEvent.setup();
    const { container } = renderTab('/ships/tree?fly=cantFly');
    await screen.findByRole('button', { name: /Crow/ });
    await user.click(screen.getByRole('button', { name: 'Collapse all' }));
    const interceptor = () =>
      container.querySelector<HTMLDetailsElement>('details[data-class="10"]')!;
    expect(interceptor().open).toBe(false);
    await user.click(
      within(await flyGroup(user)).getByRole('button', {
        name: 'All 5',
      })
    );
    await user.click(
      within(await flyGroup(user)).getByRole('button', {
        name: "Can't fly 1",
      })
    );
    await waitFor(() => expect(interceptor().open).toBe(true));
  });

  it('sets a Mastery pick aside while the Mastery data is missing', async () => {
    vi.mocked(loadMasteries).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const user = userEvent.setup();
    renderTab('/ships/tree?mastery=4');
    expect(await screen.findByText(/Mastery badges need data/)).toBeVisible();
    expect(screen.getByRole('button', { name: /Merlin/ })).toBeVisible();
    expect(screen.getByTestId('location')).toHaveTextContent('mastery=4');
    await user.click(screen.getByRole('button', { name: /^Filters/ }));
    for (const chip of within(screen.getByRole('group', { name: 'Mastery' })).getAllByRole(
      'button'
    ))
      expect(chip).toHaveAttribute('aria-disabled', 'true');
  });

  it('shows the legend in a popover', async () => {
    const user = userEvent.setup();
    renderTab();
    await screen.findByRole('button', { name: /Merlin/ });
    expect(screen.queryByText('needs Omega')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Legend' }));
    expect(await screen.findByText('needs Omega')).toBeVisible();
  });

  it('counts matches per faction and points to the ones that have some', async () => {
    const user = userEvent.setup();
    renderTab('/ships/tree?faction=500010&fly=cantFly');
    expect(await screen.findByText('No Guristas Pirates hulls match these filters')).toBeVisible();
    const factions = screen.getByRole('group', { name: 'Factions' });
    expect(
      within(factions).getByRole('button', { name: /^Caldari State\s*1 matching hull$/ })
    ).toBeVisible();
    expect(within(factions).getByRole('button', { name: /Gallente/ })).toHaveClass('opacity-50');
    expect(within(factions).getByRole('button', { name: /Guristas/ })).not.toHaveClass(
      'opacity-50'
    );
    const suggestion = screen
      .getAllByRole('button', { name: /^Caldari State\s*1 matching hull$/ })
      .find((b) => !factions.contains(b))!;
    await user.click(suggestion);
    expect(screen.getByTestId('location')).not.toHaveTextContent('faction=');
    expect(screen.getByTestId('location')).toHaveTextContent('fly=cantFly');
    expect(await screen.findByRole('button', { name: /Crow/ })).toBeVisible();
  });

  it('clears the filters from the empty state, leaving a clean URL', async () => {
    const user = userEvent.setup();
    renderTab('/ships/tree?mastery=4');
    await user.click(await screen.findByRole('button', { name: 'Reset filters' }));
    expect(screen.getByTestId('location')).not.toHaveTextContent(/mastery|fly=/);
    expect(await screen.findByRole('button', { name: /Merlin/ })).toBeVisible();
  });

  it("links a pirate class to its parent empires' trees", async () => {
    const user = userEvent.setup();
    renderTab('/ships/tree?faction=500010');
    expect(await screen.findByText('Needs:')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Switch to Gallente Federation' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('faction=500004'));
  });

  it('opens the Ship Info window on a tap', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByRole('button', { name: /Merlin/ }));
    expect(await screen.findByRole('dialog', { name: 'Merlin' })).toBeVisible();
  });
});

describe('ShipTreeTab — where the reader left off', () => {
  const guristas = () => screen.findByRole('button', { name: /Guristas Pirates/ });

  it('reopens on the last faction, unless the link names one', async () => {
    const user = userEvent.setup();
    const first = renderTab();
    await user.click(await guristas());
    await screen.findByRole('region', { name: 'Guristas Pirates ship tree' });
    first.unmount();

    const second = renderTab();
    expect(await screen.findByRole('region', { name: 'Guristas Pirates ship tree' })).toBeVisible();
    second.unmount();

    renderTab('/ships/tree?faction=500004');
    expect(
      await screen.findByRole('region', { name: 'Gallente Federation ship tree' })
    ).toBeVisible();
  });

  it('lets the reader go back to Caldari and stay there', async () => {
    const user = userEvent.setup();
    const first = renderTab('/ships/tree?faction=500010');
    await user.click(await screen.findByRole('button', { name: 'Switch to Caldari State' }));
    await screen.findByRole('region', { name: 'Caldari State ship tree' });
    first.unmount();

    renderTab();
    expect(await screen.findByRole('region', { name: 'Caldari State ship tree' })).toBeVisible();
  });

  it('reopens the map at the zoom and position it was left at', async () => {
    const first = renderTab();
    const map = await screen.findByTestId('ship-tree-map');
    fireEvent.wheel(map, { deltaY: -300 });
    const zoom = map.getAttribute('data-zoom');
    const position = map.style.backgroundPosition.split(' ').map(parseFloat);
    expect(zoom).not.toBe('1.00');
    first.unmount();

    renderTab();
    const reopened = await screen.findByTestId('ship-tree-map');
    expect(reopened).toHaveAttribute('data-zoom', zoom);
    const restored = reopened.style.backgroundPosition.split(' ').map(parseFloat);
    expect(restored[0]).toBeCloseTo(position[0]!);
    expect(restored[1]).toBeCloseTo(position[1]!);
  });

  it('keeps the faction when the reader clicks the Ship Tree link again', async () => {
    const user = userEvent.setup();
    renderTab('/ships/tree?faction=500010');
    await screen.findByRole('region', { name: 'Guristas Pirates ship tree' });
    await user.click(screen.getByRole('link', { name: 'Tree link' }));
    expect(screen.getByTestId('location')).not.toHaveTextContent('faction=');
    expect(screen.getByRole('region', { name: 'Guristas Pirates ship tree' })).toBeVisible();
  });

  it("opens a linked hull on its own faction, and doesn't reopen it later", async () => {
    localStorage.setItem('shipTreeFaction', '500010');
    const first = renderTab(`/ships/tree?ship=${CROW}`);
    await screen.findByRole('dialog', { name: 'Crow' });
    expect(
      await screen.findByRole('region', { name: 'Caldari State ship tree', hidden: true })
    ).toBeInTheDocument();
    first.unmount();

    renderTab();
    await screen.findByRole('region', { name: 'Caldari State ship tree' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ignores a damaged saved position', async () => {
    localStorage.setItem('shipTreeCamera', '{nope');
    renderTab();
    expect(await screen.findByTestId('ship-tree-map')).toHaveAttribute('data-zoom', '1.00');
  });
});

describe('ShipTreeTab — no character', () => {
  beforeEach(() => {
    useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
  });

  it('renders the whole tree dim without crashing, and says why', async () => {
    const { container } = renderTab();
    await screen.findByRole('region', { name: 'Caldari State ship tree' });
    expect(screen.getByText(/Sign in to see which of these ships you can fly/)).toBeVisible();
    for (const id of [MERLIN, HOOKBILL, CROW, TENGU]) {
      expect(tile(container, id).dataset.tone).toBe('locked');
    }
    expect(tile(container, IBIS).dataset.tone).toBe('canFly');
    expect(screen.queryByText(/hulls flyable/)).toBeNull();
    expect(container.querySelectorAll('[data-omega]')).toHaveLength(1);
    expect(container.querySelector('[data-lit="true"]')).toBeNull();
    expect(tile(container, WORM)).toBeNull();
  });

  it('opens a hull with nothing to add to a plan', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByRole('button', { name: /^Crow/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Crow' });
    await user.click(within(dialog).getByRole('tab', { name: 'Skills & Mastery' }));
    expect(within(dialog).getAllByText('Interceptors').length).toBeGreaterThan(0);
    expect(within(dialog).queryByRole('button', { name: /Add/ })).not.toBeInTheDocument();
  });
});

describe('ShipTreeTab — ?ship= window', () => {
  const location = () => screen.getByTestId('location').textContent;

  it('arrives with the hull window open on the hull faction', async () => {
    renderTab(`/ships/tree?ship=${WORM}`);
    await screen.findByRole('dialog', { name: 'Worm' });
    await waitFor(() => expect(location()).toContain('faction=500010'));
    expect(await screen.findByRole('region', { name: 'Guristas Pirates ship tree' })).toBeVisible();
  });

  it('ignores an unknown id and strips it', async () => {
    renderTab('/ships/tree?ship=999999');
    await screen.findByRole('region', { name: 'Caldari State ship tree' });
    await waitFor(() => expect(location()).toBe('/ships/tree'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('writes the param on a click and clears it on close', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByRole('button', { name: /^Crow/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Crow' });
    expect(location()).toContain(`ship=${CROW}`);
    await user.click(within(dialog).getByRole('button', { name: /close/i }));
    await waitFor(() => expect(location()).not.toContain('ship='));
    expect(screen.queryByRole('dialog', { name: 'Crow' })).not.toBeInTheDocument();
  });

  it('closes a hull picked from another faction in place, not back to the old faction', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.type(
      await screen.findByRole('searchbox', { name: 'Search hulls in every faction' }),
      'worm'
    );
    await user.click(
      within(screen.getByRole('list', { name: 'Matching hulls' })).getByRole('button', {
        name: /Worm/,
      })
    );
    const dialog = await screen.findByRole('dialog', { name: 'Worm' });
    expect(location()).toContain('faction=500010');
    await user.click(within(dialog).getByRole('button', { name: /close/i }));
    await waitFor(() => expect(location()).not.toContain('ship='));
    expect(location()).toContain('faction=500010');
  });

  it('closing keeps a faction picked while the window was open, rather than going Back past it', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByRole('button', { name: /^Crow/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Crow' });
    const bar = screen.getByRole('group', { name: 'Factions' });
    await user.click(within(bar).getByRole('button', { name: /Guristas/ }));
    await waitFor(() => expect(location()).toContain('faction=500010'));
    await user.click(within(dialog).getByRole('button', { name: /close/i }));
    await waitFor(() => expect(location()).not.toContain('ship='));
    expect(location()).toContain('faction=500010');
  });

  it('keeps the last opened hull marked on the map after the window closes', async () => {
    const user = userEvent.setup();
    renderTab();
    const crow = await screen.findByRole('button', { name: /^Crow/ });
    await user.click(crow);
    const dialog = await screen.findByRole('dialog', { name: 'Crow' });
    await user.click(within(dialog).getByRole('button', { name: /close/i }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Crow' })).toBeNull());
    expect(screen.getByRole('button', { name: /^Crow/ })).toHaveClass('selected');
  });
});
