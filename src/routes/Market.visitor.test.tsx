import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { isVisitorPath } from '@/app/visitorMode';
import { resetHubStores } from '@/test/hubStores';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { Market } from './Market';
import type { MarketGroupNode, MarketTypeEntry } from '@/sde/marketTypes';

const GROUPS: MarketGroupNode[] = [{ id: 18, name: 'Minerals', parentId: null, hasTypes: true }];
const TYPES: MarketTypeEntry[] = [{ typeId: 34, name: 'Tritanium', marketGroupId: 18, volume: 1 }];

vi.mock('@/sde/loadSde', () => ({
  loadBlueprints: vi.fn(async () => ({})),
  loadTypes: vi.fn(async () => ({})),
  loadSkills: vi.fn(async () => []),
  loadPi: vi.fn(async () => ({ schematics: {}, raw: [] })),
}));

vi.mock('@/sde/loadMarketSde', () => ({
  loadMarketGroups: vi.fn(async () => GROUPS),
  loadMarketTypes: vi.fn(async () => TYPES),
  loadNpcStations: vi.fn(async () => []),
  loadSolarSystems: vi.fn(async () => []),
  loadMarketRegions: vi.fn(async () => []),
  loadGlobalMarkets: vi.fn(async () => []),
  loadVariations: vi.fn(async () => ({ types: {}, metaGroups: {} })),
  loadAttributeDictionary: vi.fn(async () => ({})),
}));

const requests: Request[] = [];
const server = setupServer(
  http.all('*', ({ request }) => {
    requests.push(request.clone());
    return HttpResponse.json([], { headers: { 'X-Pages': '1' } });
  })
);

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterAll(() => server.close());
afterEach(() => server.resetHandlers());
beforeEach(async () => {
  requests.length = 0;
  await db.settings.clear();
  await db.characters.clear();
  resetHubStores();
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
});

function renderAt(entry: string) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Market />
    </MemoryRouter>
  );
}

function authedRequests() {
  return requests.filter(
    (request) =>
      request.headers.has('authorization') || /\/characters\/|\/corporations\//.test(request.url)
  );
}

describe('Market in Visitor mode', () => {
  it('is a visitor route on every tab', () => {
    for (const path of ['/market', '/market/appraisal', '/market/hauling', '/market/orders']) {
      expect(isVisitorPath(path)).toBe(true);
    }
  });

  it.each([
    ['orders', /open orders/i],
    ['history', /wallet transactions/i],
    ['stock', /stock targets/i],
  ])('shows the sign-in card on the %s tab', async (tab, text) => {
    renderAt(`/market/${tab}`);
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /log in/i })).toBeInTheDocument();
    expect(authedRequests()).toEqual([]);
  });

  it('shows the new-pilot fees note on Hauling', async () => {
    renderAt('/market/hauling');
    expect(await screen.findByText(/fees and order slots of a new pilot/i)).toBeInTheDocument();
    expect(authedRequests()).toEqual([]);
  });

  it('opens the Browser and Appraisal with no authed request', async () => {
    renderAt('/market');
    expect(await screen.findByRole('tab', { name: 'Market' })).toBeInTheDocument();
    expect(authedRequests()).toEqual([]);
  });

  it('opens Appraisal with no authed request', async () => {
    renderAt('/market/appraisal');
    expect(await screen.findByRole('button', { name: /Trade Hub/i })).toBeInTheDocument();
    expect(authedRequests()).toEqual([]);
  });
});
