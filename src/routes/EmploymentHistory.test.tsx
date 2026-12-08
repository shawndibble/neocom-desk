import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NARROW_QUERY } from '@/lib/useIsNarrow';
import { stubViewport } from '@/test/viewport';
import { http, HttpResponse } from 'msw';
import { mswServer } from '@/test/msw';
import '@/i18n';
import { db } from '@/db';
import { STALE_FETCHED_AT } from '@/esi/cacheFixtures';
import { ACTIVE_CHARACTER_KEY, useActiveCharacter } from '@/stores/activeCharacter';
import { usePublicInfo } from '@/stores/publicInfo';
import { writeRouteSnapshot } from '@/lib/routeSnapshotCache';
import { EmploymentHistory } from '@/routes/EmploymentHistory';
import { renderPageRoute } from '@/test/renderPage';
import * as routeChunks from '@/app/routeChunks';

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: vi.fn(),
  }),
}));

vi.mock('@/sde/loadSde', () => ({
  loadSkills: vi.fn(async () => []),
  loadTypes: vi.fn(async () => ({})),
  loadBlueprints: vi.fn(async () => ({})),
  loadMarketWideTrees: vi.fn(async () => ({})),
}));

const CHAR_ID = 91;

const history = [
  { record_id: 2, corporation_id: 200, start_date: '2026-01-01T00:00:00Z' },
  { record_id: 1, corporation_id: 100, start_date: '2025-01-01T00:00:00Z' },
];

let skillCalls = 0;

const server = mswServer(
  http.get(`https://esi.evetech.net/characters/${CHAR_ID}/corporationhistory`, () =>
    HttpResponse.json(history)
  ),
  http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skills`, () => {
    skillCalls += 1;
    return HttpResponse.json({ skills: [], total_sp: 1_000, unallocated_sp: 0 });
  }),
  http.get(`https://esi.evetech.net/characters/${CHAR_ID}`, () =>
    HttpResponse.json({
      name: 'Pilot One',
      corporation_id: 200,
      birthday: '2015-01-01T00:00:00Z',
      bloodline_id: 1,
      gender: 'female',
      race_id: 1,
    })
  ),
  http.get('https://esi.evetech.net/corporations/200', () =>
    HttpResponse.json({
      name: 'Current Corp',
      ticker: 'CC',
      ceo_id: 1,
      creator_id: 1,
      member_count: 5,
      tax_rate: 0.1,
    })
  ),
  http.post('https://esi.evetech.net/universe/names', () =>
    HttpResponse.json([
      { id: 200, name: 'Current Corp', category: 'corporation' },
      { id: 100, name: 'Past Corp', category: 'corporation' },
    ])
  )
);

beforeEach(async () => {
  skillCalls = 0;
  await db.characters.clear();
  await db.tokens.clear();
  await db.settings.clear();
  await db.esiCache.clear();
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: false });
  usePublicInfo.setState({ byCharacterId: {} });

  await db.characters.put({
    characterId: CHAR_ID,
    name: 'Pilot One',
    ownerHash: 'oh',
    addedAt: 1,
    corporationId: 200,
  });
  await db.tokens.put({
    characterId: CHAR_ID,
    accessToken: 'access-token',
    refreshToken: 'refresh',
    expiresAt: Date.now() + 3_600_000,
    scopes: [],
  });
  await db.settings.put({ key: ACTIVE_CHARACTER_KEY, value: CHAR_ID });
  window.history.pushState({}, '', '/employment-history');
});

const stints = () =>
  within(screen.getByRole('list', { name: 'Employment' })).getAllByRole('listitem');

const renderEmploymentHistoryRoute = () =>
  renderPageRoute('/employment-history', <EmploymentHistory />);

beforeAll(async () => {
  await Promise.all([
    import('@/app/App'),
    routeChunks.loadLayout(),
    routeChunks.loadEmploymentHistory(),
  ]);
}, 30_000);

describe('EmploymentHistory', () => {
  it("shows each stint's date range once: under the name for a phone, in the gutter from md up", async () => {
    renderEmploymentHistoryRoute();
    await screen.findByRole('link', { name: 'Past Corp' });

    const past = stints()[1];
    const underName = within(past).getByText(/Jan 2025 – Jan 2026/);
    expect(underName).toHaveClass('md:hidden');
    expect(within(past).getByText('Jan 2025', { selector: 'span' })).toHaveClass('block');
    expect(past.querySelector('.hidden.md\\:block')).not.toBeNull();
  });

  it('lists corporations most-recent first, with resolved names, without any granted scope, at /employment-history inside the shell', async () => {
    const { App } = await import('@/app/App');
    render(<App />);
    expect(await screen.findByRole('link', { name: 'Past Corp' })).toBeInTheDocument();
    const rows = stints();
    expect(rows[0]).toHaveTextContent('Current Corp');
    expect(rows[1]).toHaveTextContent('Past Corp');
    expect(rows[1]).toHaveTextContent('1y');
    const rail = (await screen.findAllByRole('navigation'))[0];
    const links = await within(rail).findAllByRole('link', { name: 'Employment' });
    expect(links.some((link) => link.getAttribute('aria-current') === 'page')).toBe(true);
  });

  it('badges the ongoing row when it matches the character record', async () => {
    renderEmploymentHistoryRoute();

    await screen.findByRole('link', { name: 'Past Corp' });
    const rows = stints();
    expect(rows[0]).toHaveTextContent('Current Corp');
    expect(rows[0]).toHaveTextContent('Current');
    expect(within(rows[0]).getByRole('link', { name: 'Current Corp' })).toHaveAttribute(
      'href',
      expect.stringContaining('info=corporation-200')
    );
    expect(rows[1]).not.toHaveTextContent('Current');
  });

  it('does not badge the ongoing row when the character record has a different corp', async () => {
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}`, () =>
        HttpResponse.json({
          name: 'Pilot One',
          corporation_id: 999,
          birthday: '2015-01-01T00:00:00Z',
          bloodline_id: 1,
          gender: 'female',
          race_id: 1,
        })
      ),
      http.get('https://esi.evetech.net/corporations/999', () =>
        HttpResponse.json({
          name: 'Other Corp',
          ticker: 'OC',
          ceo_id: 1,
          creator_id: 1,
          member_count: 5,
          tax_rate: 0.1,
        })
      )
    );
    renderEmploymentHistoryRoute();

    await screen.findByRole('link', { name: 'Past Corp' });
    await screen.findByText('Other Corp');
    expect(screen.queryByText('Current')).toBeNull();
  });

  it('carries the same character header the Overview tab shows, without reaching for a scope', async () => {
    renderEmploymentHistoryRoute();

    expect(await screen.findByRole('heading', { level: 1, name: 'Pilot One' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Current Corp' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Employment' })).toBeNull();

    const header = screen.getByRole('heading', { level: 1, name: 'Pilot One' }).closest('header');
    expect(within(header!).getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
    expect(within(header!).getByRole('button', { name: 'Export Employment' })).toBeInTheDocument();
    const dataAge = await screen.findByText('Data updated');
    expect(header).not.toContainElement(dataAge);
    expect(screen.queryByRole('heading', { level: 2, name: 'Employment' })).toBeNull();

    expect(screen.queryByText('Total SP')).toBeNull();
    expect(screen.queryByText('Unallocated SP')).toBeNull();
    expect(skillCalls).toBe(0);
  });

  it('falls back to cached history offline', async () => {
    await db.esiCache.put({
      characterId: CHAR_ID,
      key: 'employment-history',
      value: history,
      fetchedAt: STALE_FETCHED_AT,
    });
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/corporationhistory`, () =>
        HttpResponse.error()
      )
    );
    renderEmploymentHistoryRoute();
    expect(await screen.findByText(/showing cached data/i)).toBeInTheDocument();
    expect(stints()[0]).toHaveTextContent(/#200|Current Corp/);
  });

  it("renders the previous visit's rows immediately, with no spinner, while it re-reads", async () => {
    writeRouteSnapshot('employment-history', CHAR_ID, {
      historyResult: {
        data: history,
        fetchedAt: new Date(STALE_FETCHED_AT),
        fromCache: false,
        truncated: false,
      },
      corpNames: new Map([
        [200, 'Current Corp'],
        [100, 'Past Corp'],
      ]),
      sp: { totalSp: null, unallocatedSp: null },
      loadedAt: Date.parse('2026-06-01T00:00:00Z'),
    });
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/corporationhistory`, async () => {
        await held;
        return HttpResponse.json(history);
      })
    );

    renderEmploymentHistoryRoute();

    expect(await screen.findByRole('link', { name: 'Past Corp' })).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Refresh' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );

    release();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Refresh' })).not.toHaveAttribute('aria-disabled')
    );
  });

  it('on a phone folds Refresh and the export into one More menu, and Refresh reloads', async () => {
    const restore = stubViewport(NARROW_QUERY);
    let requests = 0;
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/corporationhistory`, () => {
        requests += 1;
        return HttpResponse.json(history);
      })
    );
    const user = userEvent.setup();
    renderEmploymentHistoryRoute();
    await screen.findByRole('link', { name: 'Past Corp' });

    expect(screen.queryByRole('button', { name: 'Refresh' })).toBeNull();
    const before = requests;
    await user.click(screen.getByRole('button', { name: 'Employment actions' }));
    expect(screen.getByRole('menuitem', { name: /Export/ })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Refresh' }));
    await waitFor(() => expect(requests).toBeGreaterThan(before));
    restore();
  });

  it('shows the empty state when there is no data at all', async () => {
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/corporationhistory`, () =>
        HttpResponse.error()
      )
    );
    renderEmploymentHistoryRoute();
    expect(await screen.findByText(/no employment history yet/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
  });
});

describe('Employment History corporation names (issue #729)', () => {
  it('links every name to the corporation Show Info, with no ⋮ or row menu', async () => {
    renderEmploymentHistoryRoute();
    const row = (await screen.findByRole('link', { name: 'Past Corp' })).closest('li');
    if (!row) throw new Error('expected a Past Corp stint');

    expect(within(row).getByRole('link', { name: 'Past Corp' })).toHaveAttribute(
      'href',
      expect.stringContaining('info=corporation-100')
    );
    expect(within(row).queryByRole('button', { name: /More actions/ })).not.toBeInTheDocument();
    fireEvent.contextMenu(row);
    expect(screen.queryByRole('menuitem', { name: 'Show info' })).not.toBeInTheDocument();
  });

  it('falls back to #id as the link text when the row has no resolved name', async () => {
    server.use(
      http.post('https://esi.evetech.net/universe/names', () =>
        HttpResponse.json([{ id: 200, name: 'Current Corp', category: 'corporation' }])
      )
    );
    renderEmploymentHistoryRoute();

    expect(await screen.findByRole('link', { name: '#100' })).toHaveAttribute(
      'href',
      expect.stringContaining('info=corporation-100')
    );
  });
});
