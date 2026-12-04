import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { db } from '@/db';
import { GLOBAL_CACHE_CHARACTER_ID, writeCached } from '@/esi/cache';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { seedCharacter } from '@/test/seed';
import { stubViewport } from '@/test/viewport';
import { BELOW_DESKTOP_QUERY } from '@/lib/useIsBelowDesktop';
import { layerById } from '../layers/registry';
import type { MapTrip } from '../starMapContext';
import { yoursHereIsEmpty } from '@/engine/starMap/yoursHere';
import YoursHereSection from './yoursHereSection';
import { readYoursHere } from './yoursHereData';

const loaders = vi.hoisted(() => ({
  assets: vi.fn(),
  clones: vi.fn(),
  jobs: vi.fn(),
  orders: vi.fn(),
  planets: vi.fn(),
  prices: vi.fn(),
}));
vi.mock('@/features/assets/assets', async (actual) => ({
  ...(await actual<object>()),
  loadCharacterAssets: loaders.assets,
}));
vi.mock('@/features/character/clones', async (actual) => ({
  ...(await actual<object>()),
  loadCharacterClones: loaders.clones,
}));
vi.mock('@/features/industry/jobs', async (actual) => ({
  ...(await actual<object>()),
  loadCharacterIndustryJobs: loaders.jobs,
}));
vi.mock('@/features/character/orders', async (actual) => ({
  ...(await actual<object>()),
  loadOrders: loaders.orders,
}));
vi.mock('@/features/pi/data', async (actual) => ({
  ...(await actual<object>()),
  loadCharacterPlanets: loaders.planets,
}));
vi.mock('@/market/prices', async (actual) => ({
  ...(await actual<object>()),
  getAveragePriceByType: loaders.prices,
  getAdjustedPrices: loaders.prices,
  readCachedAveragePriceByType: async () => new Map([[587, 1_000_000]]),
}));
vi.mock('@/features/places', async (actual) => ({
  ...(await actual<object>()),
  loadSystemStations: async () =>
    new Map([[30000142, [{ id: JITA_44, name: 'Jita IV - Moon 4', services: [] }]]]),
}));

const nearest = vi.hoisted(() => vi.fn());
vi.mock('./nearestPilotData', () => ({ loadNearestPilot: nearest }));
vi.mock('@/features/route/jumpBasis', () => ({
  useSharedJumpBasis: () => ({ rules: {}, network: {}, key: 'shortest', hydrated: true }),
}));

const JITA_44 = 60003760;
const FORTIZAR = 1035466617946;
const AT = Date.parse('2026-12-03T10:00:00Z');
const system = { id: 30000142, name: 'Jita', security: 0.9 } as MapSystem;
const props = {
  system,
  model: {} as StarMapModel,
  layer: layerById('security'),
  data: { values: new Map(), fetchedAt: null, status: 'loading' as const },
  trip: {} as MapTrip,
};

function asset(item_id: number, location_id: number, location_type: string, type_id = 587) {
  return { item_id, type_id, quantity: 1, location_id, location_type, location_flag: 'Hangar' };
}

async function seedAll() {
  await seedCharacter(1, 'Pilot A');
  await seedCharacter(2, 'Pilot B');
  await writeCached(
    GLOBAL_CACHE_CHARACTER_ID,
    `structure:${FORTIZAR}`,
    { name: 'Jita - Fort', solar_system_id: 30000142 },
    AT
  );
  await writeCached(
    1,
    'assets',
    [asset(10, JITA_44, 'station'), asset(11, 60008494, 'station')],
    AT
  );
  await writeCached(2, 'assets', [asset(20, FORTIZAR, 'item')], AT);
  await writeCached(
    1,
    'clones',
    { jump_clones: [{ jump_clone_id: 1, location_id: FORTIZAR, location_type: 'structure' }] },
    AT
  );
  await writeCached(
    2,
    'industryJobs',
    [{ facility_id: JITA_44, status: 'active', end_date: '2099-01-01T00:00:00Z' }],
    AT
  );
  await writeCached(1, 'planets', [{ solar_system_id: 30000142, planet_type: 'lava' }], AT);
  await writeCached(2, 'planets', [{ solar_system_id: 30000142, planet_type: 'barren' }], AT);
}

function renderSection() {
  return render(
    <MemoryRouter>
      <YoursHereSection {...props} />
    </MemoryRouter>
  );
}

let restoreViewport: () => void = () => {};

beforeEach(async () => {
  await Promise.all([db.characters.clear(), db.esiCache.clear(), db.esiCacheMeta.clear()]);
  Object.values(loaders).forEach((fn) => fn.mockReset());
  nearest.mockReset().mockResolvedValue(null);
});
afterEach(() => restoreViewport());

describe('Yours here panel section', () => {
  it('lists cached holdings in the system across Characters and never loads from ESI', async () => {
    await seedAll();
    renderSection();

    const assets = (await screen.findByRole('link', { name: 'Assets' })).closest('li')!;
    expect(assets).toHaveTextContent(/^Assets2M .* · 2 places/);
    expect(within(assets).getByRole('link', { name: 'Jita IV - Moon 4' })).toHaveAttribute(
      'href',
      `/assets/items/${JITA_44}`
    );
    expect(within(assets).getByRole('link', { name: 'Jita - Fort' })).toHaveAttribute(
      'href',
      `/assets/items/${FORTIZAR}`
    );
    expect(within(assets).getAllByText('1M')).toHaveLength(2);

    const clones = screen.getByRole('link', { name: 'Clones' }).closest('li')!;
    expect(within(clones).getByText('1 jump clone')).toBeInTheDocument();
    expect(
      within(clones).getByText('Not loaded yet for Pilot B: open Clones with them active.')
    ).toBeInTheDocument();
    const jobs = screen.getByRole('link', { name: 'Jobs' }).closest('li')!;
    expect(within(jobs).getAllByText(/^1 running · next done in/)).toHaveLength(2);
    const colonies = screen.getByRole('link', { name: 'Colonies' }).closest('li')!;
    expect(within(colonies).getByText('2 colonies')).toBeInTheDocument();
    expect(within(colonies).getByText('Lava')).toBeInTheDocument();
    expect(within(colonies).getByText('Barren')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Open Orders to load' })).toHaveAttribute(
      'href',
      '/market/orders'
    );
    Object.values(loaders).forEach((fn) => expect(fn).not.toHaveBeenCalled());
  });

  it('reads as empty when nothing is held in the system and every group was read', async () => {
    await seedCharacter(1, 'Pilot A');
    for (const key of ['assets', 'industryJobs', 'orders', 'planets'])
      await writeCached(1, key, [], AT);
    await writeCached(1, 'clones', { jump_clones: [] }, AT);
    const read = await readYoursHere(system.id);
    expect(read && yoursHereIsEmpty(read.groups)).toBe(true);
  });

  it('collapses each group to its summary on a phone until tapped', async () => {
    restoreViewport = stubViewport(BELOW_DESKTOP_QUERY);
    await seedAll();
    renderSection();

    const colonies = (await screen.findByRole('link', { name: 'Colonies' })).closest('li')!;
    expect(within(colonies).queryByText('Lava')).not.toBeInTheDocument();
    await userEvent.click(within(colonies).getByRole('button', { name: 'Colonies by Character' }));
    expect(within(colonies).getByText('Lava')).toBeInTheDocument();
  });

  it('opens at first, its header summing up what is here, and folds on a press', async () => {
    await seedAll();
    renderSection();
    await screen.findByRole('link', { name: 'Assets' });
    const header = screen.getByRole('button', { name: /^Yours here/ });
    expect(header).toHaveAttribute('aria-expanded', 'true');
    expect(header).toHaveTextContent(/^Yours here2M.* assets · 1 jump clone · 1 job · 2 colonies$/);

    await userEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Assets' })).toBeNull();
  });

  it('shows the nearest pilot under it, even with nothing held here', async () => {
    await seedCharacter(1, 'Pilot A');
    for (const key of ['assets', 'industryJobs', 'orders', 'planets'])
      await writeCached(1, key, [], AT);
    await writeCached(1, 'clones', { jump_clones: [] }, AT);
    nearest.mockResolvedValue({
      kind: 'character',
      characterId: 1,
      systemId: system.id,
      jumps: 0,
      systemName: null,
    });
    renderSection();

    expect(await screen.findByText('Nearest pilot')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Yours here/ })).toHaveTextContent('pilot here');
    expect(screen.queryByRole('link', { name: 'Assets' })).toBeNull();
  });

  it('says pilot here only for a Character in the system, not a jump clone here', async () => {
    await seedCharacter(1, 'Pilot A');
    for (const key of ['assets', 'industryJobs', 'orders', 'planets'])
      await writeCached(1, key, [], AT);
    await writeCached(1, 'clones', { jump_clones: [] }, AT);
    nearest.mockResolvedValue({
      kind: 'clone',
      characterId: 1,
      systemId: system.id,
      readyAt: null,
      jumps: 0,
      systemName: 'Jita',
    });
    renderSection();

    expect(await screen.findByText('Nearest pilot')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Yours here/ })).not.toHaveTextContent('pilot here');
  });

  it('shows no age stamps on its groups or rows', async () => {
    await seedAll();
    const { container } = renderSection();
    await screen.findByRole('link', { name: 'Assets' });
    expect(container.querySelector('time')).toBeNull();
  });
});
