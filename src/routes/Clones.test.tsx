import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NARROW_QUERY } from '@/lib/useIsNarrow';
import { stubViewport } from '@/test/viewport';
import { http, HttpResponse } from 'msw';
import { sdeRecordJson, sdeTypeHandlers, sdeRecordHandler } from '@/test/sdeType';
import { sdeStationHandlers } from '@/test/sdeStation';
import { mswServer, sdeRecords } from '@/test/msw';
import '@/i18n';
import { db } from '@/db';
import { ACTIVE_CHARACTER_KEY, useActiveCharacter } from '@/stores/activeCharacter';
import { usePublicInfo } from '@/stores/publicInfo';
import { Clones } from '@/routes/Clones';
import { renderPageRoute } from '@/test/renderPage';
import * as routeChunks from '@/app/routeChunks';
import { routeToHref } from '@/features/route/routeSafetyLink';
import { formatTimestamp } from '@/lib/timestamp';
import { useCloneNicknames } from '@/features/character/cloneNicknames';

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
  loadPlanetSystems: vi.fn(async () => ({})),
  loadStargateSystems: vi.fn(async () => ({})),
}));

const CHAR_ID = 91;
const ESI = 'https://esi.evetech.net';

const clonesPayload = {
  home_location: { location_id: 60003760, location_type: 'station' as const },
  last_station_change_date: '2025-06-01T00:00:00Z',
  jump_clones: [
    {
      jump_clone_id: 1,
      location_id: 60003760,
      location_type: 'station' as const,
      implants: [19540],
    },
    {
      jump_clone_id: 2,
      location_id: 1000000000002,
      location_type: 'structure' as const,
      implants: [],
    },
  ],
  last_clone_jump_date: new Date().toISOString(),
};

const skillsPayload = {
  skills: [
    {
      skill_id: 33399,
      trained_skill_level: 3,
      active_skill_level: 3,
      skillpoints_in_skill: 135_765,
    },
  ],
  total_sp: 135_765,
  unallocated_sp: 0,
};

const server = mswServer(
  http.get(`${ESI}/characters/${CHAR_ID}/clones`, () => HttpResponse.json(clonesPayload)),
  http.get(`${ESI}/characters/${CHAR_ID}/skills`, () => HttpResponse.json(skillsPayload)),
  http.get(`${ESI}/characters/${CHAR_ID}/location`, () =>
    HttpResponse.json({ solar_system_id: 30000142 })
  ),
  http.get(`${ESI}/characters/${CHAR_ID}/implants`, () => HttpResponse.json([19541])),
  sdeRecordJson('mapSolarSystems', 30000142, { name: { en: 'Jita' }, securityStatus: 0.9459 }),
  http.get('https://market.fuzzwork.co.uk/aggregates/', ({ request }) => {
    const types = new URL(request.url).searchParams.get('types')?.split(',') ?? [];
    const body: Record<string, unknown> = {};
    for (const id of types) {
      body[id] =
        id === '19541'
          ? { sell: { min: '2500000', volume: '1', orderCount: '1' } }
          : { sell: { orderCount: '0' } };
    }
    return HttpResponse.json(body);
  }),
  http.get(`${ESI}/characters/${CHAR_ID}/skillqueue`, () => HttpResponse.json([])),
  ...sdeStationHandlers(60003760, 'Jita IV - Moon 4 - Caldari Navy Assembly Plant', 30000142, 1531),
  http.get(`${ESI}/universe/structures/1000000000002`, () =>
    HttpResponse.json({ error: 'Forbidden' }, { status: 403 })
  ),
  http.get(`${ESI}/characters/${CHAR_ID}`, () =>
    HttpResponse.json({
      name: 'Pilot One',
      corporation_id: 1001,
      alliance_id: 2001,
      birthday: '2015-01-01T00:00:00Z',
      bloodline_id: 1,
      gender: 'female',
      race_id: 1,
    })
  ),
  http.get(`${ESI}/corporations/1001`, () =>
    HttpResponse.json({
      name: 'Test Corp',
      ticker: 'TC',
      ceo_id: 1,
      creator_id: 1,
      member_count: 5,
      tax_rate: 0.1,
    })
  ),
  http.get(`${ESI}/alliances/2001`, () =>
    HttpResponse.json({
      name: 'Test Alliance',
      ticker: 'TA',
      creator_corporation_id: 1,
      creator_id: 1,
      date_founded: '2016-01-01T00:00:00Z',
    })
  ),
  ...sdeTypeHandlers(19540, {
    type_id: 19540,
    name: 'High-grade Ascendancy Alpha',
    description: '+4 <b>Willpower</b> bonus',
    group_id: 300,
    published: true,
    dogma_attributes: [
      { attribute_id: 331, value: 4 },
      { attribute_id: 179, value: 4 },
    ],
  }),
  ...sdeTypeHandlers(19541, {
    type_id: 19541,
    name: 'Worn Implant',
    description: '',
    group_id: 300,
    published: true,
  }),
  http.post(`${ESI}/universe/names`, () =>
    HttpResponse.json([
      { id: 19540, name: 'High-grade Ascendancy Alpha', category: 'inventory_type' },
      { id: 19541, name: 'Worn Implant', category: 'inventory_type' },
    ])
  ),
  ...sdeRecords({})
);

beforeEach(async () => {
  await db.characters.clear();
  await db.tokens.clear();
  await db.settings.clear();
  await db.esiCache.clear();
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: false });
  useCloneNicknames.setState({ value: {}, hydrated: false });
  usePublicInfo.setState({ byCharacterId: {} });

  await db.characters.put({ characterId: CHAR_ID, name: 'Pilot One', ownerHash: 'oh', addedAt: 1 });
  await db.tokens.put({
    characterId: CHAR_ID,
    accessToken: 'access-token',
    refreshToken: 'refresh',
    expiresAt: Date.now() + 3_600_000,
    scopes: ['esi-clones.read_clones.v1', 'esi-skills.read_skills.v1'],
  });
  await db.settings.put({ key: ACTIVE_CHARACTER_KEY, value: CHAR_ID });
  window.history.pushState({}, '', '/clones');
});

const renderClonesRoute = () => renderPageRoute('/clones', <Clones />);

beforeAll(async () => {
  await Promise.all([import('@/app/App'), routeChunks.loadLayout(), routeChunks.loadClones()]);
}, 30_000);

describe('Clones', () => {
  it('lists jump clones with resolved location and implant names, and the cooldown, at /clones inside the shell', async () => {
    const { App } = await import('@/app/App');
    render(<App />);
    expect(
      await screen.findAllByText('Jita IV - Moon 4 - Caldari Navy Assembly Plant')
    ).not.toHaveLength(0);
    expect(screen.getByText('High-grade Ascendancy Alpha')).toBeInTheDocument();
    expect(screen.getByText('No implants')).toBeInTheDocument();
    expect(screen.getByText(/Until/)).toBeInTheDocument();
    const rail = (await screen.findAllByRole('navigation'))[0];
    const links = await within(rail).findAllByRole('link', { name: 'Clones' });
    expect(links.some((link) => link.getAttribute('aria-current') === 'page')).toBe(true);
  });

  it('links each implant name to its Show info, unlike the plain-text empty state', async () => {
    renderClonesRoute();
    expect(
      await screen.findByRole('link', { name: 'High-grade Ascendancy Alpha' })
    ).toHaveAttribute('href', '/clones?info=type-19540');
    expect(screen.getByText('No implants')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'No implants' })).not.toBeInTheDocument();
  });

  it('shows an implant description tooltip on hover, still linking to Show info', async () => {
    renderClonesRoute();
    const link = await screen.findByRole('link', { name: 'High-grade Ascendancy Alpha' });
    fireEvent.pointerMove(link);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('+4 Willpower bonus');
    expect(link).toHaveAttribute('href', '/clones?info=type-19540');
  });

  it('surfaces the home station and last jump-clone-change date', async () => {
    renderClonesRoute();
    await screen.findByText('High-grade Ascendancy Alpha');
    expect(
      screen.getAllByText('Jita IV - Moon 4 - Caldari Navy Assembly Plant').length
    ).toBeGreaterThan(1);
    expect(
      screen.getByText(formatTimestamp(new Date('2025-06-01T00:00:00Z')), { exact: false })
    ).toBeInTheDocument();
  });

  it('leaves implants on "Type #id" rather than fanning out when the names batch is rate-limited', async () => {
    let typeRequests = 0;
    server.use(
      http.post(
        `${ESI}/universe/names`,
        () => new HttpResponse(null, { status: 429, headers: { 'retry-after': '0' } })
      ),
      sdeRecordHandler('types', 19540, () => {
        typeRequests += 1;
        return HttpResponse.json({
          name: { en: 'High-grade Ascendancy Alpha' },
          description: { en: '' },
          groupID: 300,
          published: true,
        });
      })
    );

    renderClonesRoute();

    expect(await screen.findByText('Type #19540')).toBeInTheDocument();
    expect(screen.getByText('Type #19541')).toBeInTheDocument();
    expect(screen.queryByText('High-grade Ascendancy Alpha')).not.toBeInTheDocument();
    expect(typeRequests).toBe(1);
  });

  it('renders a clone in an inaccessible structure as an id fallback, without a re-auth banner', async () => {
    renderClonesRoute();
    await screen.findAllByText('Jita IV - Moon 4 - Caldari Navy Assembly Plant');
    expect(screen.getByText('Structure #1000000000002')).toBeInTheDocument();
    expect(screen.queryByText(/: log in again$/)).not.toBeInTheDocument();
  });

  it('heads a named clone with its name and an unnamed one with its place, never "Unnamed"', async () => {
    const station = { location_id: 60003760, location_type: 'station' as const, implants: [] };
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/clones`, () =>
        HttpResponse.json({
          jump_clones: [
            { ...station, jump_clone_id: 1, name: '  Alpha  ' },
            { ...station, jump_clone_id: 2, name: 'Beta' },
            { ...station, jump_clone_id: 3, name: '   ' },
            { ...station, jump_clone_id: 4 },
          ],
        })
      )
    );
    renderClonesRoute();
    const alpha = await screen.findByText('Alpha');
    expect(alpha.closest('li')).toHaveTextContent(/^Alpha\s*Jita IV - Moon 4 - Caldari Navy/);
    expect(screen.getByText('Beta')).toBeInTheDocument();
    expect(screen.queryByText('Unnamed')).not.toBeInTheDocument();
    const unnamed = screen.getAllByRole('heading', {
      name: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant',
      level: 3,
    });
    expect(unnamed).toHaveLength(2);
  });

  it('flashes the clone a ?highlight= link names, and leaves the others plain', async () => {
    const station = { location_id: 60003760, location_type: 'station' as const, implants: [] };
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/clones`, () =>
        HttpResponse.json({
          jump_clones: [
            { ...station, jump_clone_id: 1, name: 'Alpha' },
            { ...station, jump_clone_id: 2, name: 'Beta' },
          ],
        })
      )
    );
    window.history.pushState({}, '', '/clones?highlight=2');
    renderClonesRoute();
    const beta = (await screen.findByText('Beta')).closest('li') as HTMLElement;
    expect(beta).toHaveClass('row-pulse');
    expect(beta).toHaveAttribute('data-row-key', '2');
    expect(screen.getByText('Alpha').closest('li')).not.toHaveClass('row-pulse');
    await waitFor(() => expect(window.location.search).toBe(''));
  });

  it("names a clone in place, keeps the pilot's name over ESI's, and clears back to the place", async () => {
    renderClonesRoute();
    await screen.findByText('High-grade Ascendancy Alpha');
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Rename clone in Jita IV - Moon 4 - Caldari Navy Assembly Plant',
      })
    );
    const field = screen.getByRole('textbox', { name: 'Clone name' });
    fireEvent.change(field, { target: { value: '  Jita learning  ' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(await screen.findByRole('heading', { name: 'Jita learning', level: 3 })).toBeVisible();
    await waitFor(async () =>
      expect((await db.settings.get('sync.cloneNicknames'))?.value).toEqual({
        1: 'Jita learning',
      })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Rename clone Jita learning' }));
    const again = screen.getByRole('textbox', { name: 'Clone name' });
    fireEvent.change(again, { target: { value: '' } });
    fireEvent.keyDown(again, { key: 'Enter' });
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Jita learning' })).not.toBeInTheDocument()
    );
  });

  it('drops an edit on Escape', async () => {
    renderClonesRoute();
    await screen.findByText('High-grade Ascendancy Alpha');
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Rename clone in Jita IV - Moon 4 - Caldari Navy Assembly Plant',
      })
    );
    const field = screen.getByRole('textbox', { name: 'Clone name' });
    fireEvent.change(field, { target: { value: 'Not this' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Clone name' })).not.toBeInTheDocument()
    );
    expect(screen.queryByText('Not this')).not.toBeInTheDocument();
    expect(await db.settings.get('sync.cloneNicknames')).toBeUndefined();
  });

  it('says why no clone has a name until one is named', async () => {
    renderClonesRoute();
    expect(
      await screen.findByText(/EVE no longer shares the names you gave your clones/)
    ).toBeInTheDocument();
  });

  it('lists each implant with its slot and attribute bonus', async () => {
    renderClonesRoute();
    const link = await screen.findByRole('link', { name: 'High-grade Ascendancy Alpha' });
    const row = link.closest('li');
    await waitFor(() => expect(row).toHaveTextContent(/^Slot 4\s*High-grade Ascendancy Alpha/));
    expect(row).toHaveTextContent('+4 Willpower');
  });

  it('shows the empty state when there are no clones', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/clones`, () => HttpResponse.json({ jump_clones: [] }))
    );
    renderClonesRoute();
    expect(await screen.findByText('No jump clones')).toBeInTheDocument();
    expect(
      screen.getByText(
        'A jump clone is a spare body in another station or structure that you can switch into.'
      )
    ).toBeInTheDocument();
  });

  it('carries the same character header the Overview tab shows, not a page title', async () => {
    renderClonesRoute();

    expect(await screen.findByRole('heading', { level: 1, name: 'Pilot One' })).toBeInTheDocument();
    expect(await screen.findByText('Test Corp')).toBeInTheDocument();
    expect(screen.getByText('Test Alliance')).toBeInTheDocument();
    expect(await screen.findByText('135,765')).toBeInTheDocument();
    const tabs = screen.getByRole('navigation', { name: 'Overview' });
    const totalSp = screen.getByText('Total SP');
    expect(tabs.compareDocumentPosition(totalSp) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).closest('header')).not.toContainElement(
      totalSp
    );
    expect(screen.queryByRole('heading', { level: 1, name: 'Clones' })).not.toBeInTheDocument();
  });

  it("puts Refresh in the character header and Export in the Clones table's title bar", async () => {
    renderClonesRoute();
    await screen.findByRole('heading', { level: 1, name: 'Pilot One' });

    const header = screen.getByRole('heading', { level: 1, name: 'Pilot One' }).closest('header');
    expect(header?.contains(screen.getByRole('button', { name: 'Refresh' }))).toBe(true);
    expect(header?.contains(screen.getByRole('button', { name: /^Export/ }))).toBe(false);
    expect(await screen.findByText('just now')).toBeInTheDocument();
  });

  it('on a phone folds Refresh into the More actions menu, and Refresh reloads', async () => {
    const restore = stubViewport(NARROW_QUERY);
    let requests = 0;
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/clones`, () => {
        requests += 1;
        return HttpResponse.json(clonesPayload);
      })
    );
    const user = userEvent.setup();
    renderClonesRoute();
    await screen.findByRole('heading', { level: 1, name: 'Pilot One' });
    await screen.findByText('just now');

    expect(screen.queryByRole('button', { name: 'Refresh' })).toBeNull();
    const before = requests;
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Refresh' }));
    await waitFor(() => expect(requests).toBeGreaterThan(before));
    restore();
  });

  it('offers Refresh even when there is nothing to show', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/clones`, () => HttpResponse.json({ jump_clones: [] }))
    );
    renderClonesRoute();
    await screen.findByText('No jump clones');

    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
  });

  it('shows a re-login prompt when the clones scope itself was revoked', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/clones`, () =>
        HttpResponse.json({ error: 'missing scope' }, { status: 403 })
      )
    );
    renderClonesRoute();
    expect(await screen.findByText(/: log in again$/)).toBeInTheDocument();
  });

  it('keeps the saved clones on screen, with a small log-in note, when the clones grant lapsed over them', async () => {
    await db.esiCache.put({
      characterId: CHAR_ID,
      key: 'clones',
      value: clonesPayload,
      fetchedAt: 1,
    });
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/clones`, () =>
        HttpResponse.json({ error: 'missing scope' }, { status: 403 })
      )
    );
    renderClonesRoute();
    expect(await screen.findByText('Showing saved data.')).toBeInTheDocument();
    expect(screen.getByText(/: log in again$/)).toBeInTheDocument();
    expect(await screen.findAllByText('High-grade Ascendancy Alpha')).not.toHaveLength(0);
  });

  it('shows jumps away on the home clone and each clone, the count opening the route to that station', async () => {
    renderClonesRoute();
    const counts = await screen.findAllByRole('button', { name: '0 jumps' });
    expect(counts).toHaveLength(2);
    expect(screen.getByText('-')).toBeInTheDocument();
    fireEvent.click(counts[1]);
    await waitFor(() => expect(window.location.pathname).not.toBe('/clones'));
    expect(window.location.search).toContain('30000142');
  });

  it('shows the unknown text when the Character location is unavailable', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/location`, () =>
        HttpResponse.json({ error: 'missing scope' }, { status: 403 })
      )
    );
    renderClonesRoute();
    await screen.findByText('High-grade Ascendancy Alpha');
    await waitFor(() => expect(screen.getAllByText('-').length).toBeGreaterThanOrEqual(3));
    expect(screen.queryByRole('button', { name: /jump/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/: log in again$/)).not.toBeInTheDocument();
  });

  it('loads and caches the worn clone implants and the training queue', async () => {
    await db.tokens.update(CHAR_ID, {
      scopes: [
        'esi-clones.read_clones.v1',
        'esi-skills.read_skills.v1',
        'esi-skills.read_skillqueue.v1',
      ],
    });
    renderClonesRoute();
    await screen.findByText('High-grade Ascendancy Alpha');
    await waitFor(async () => {
      expect((await db.esiCache.get([CHAR_ID, 'implants']))?.value).toEqual([19541]);
      expect(await db.esiCache.get([CHAR_ID, 'skillqueue'])).toBeDefined();
    });
  });

  it('falls back to the cached worn implants offline, with no re-login prompt', async () => {
    await db.esiCache.put({ characterId: CHAR_ID, key: 'implants', value: [19540], fetchedAt: 1 });
    server.use(http.get(`${ESI}/characters/${CHAR_ID}/implants`, () => HttpResponse.error()));
    renderClonesRoute();
    expect(await screen.findAllByText('High-grade Ascendancy Alpha')).toHaveLength(2);
    expect(screen.queryByText(/: log in again$/)).not.toBeInTheDocument();
  });

  it('states the jump cooldown once, as shared by every clone', async () => {
    renderClonesRoute();
    expect(await screen.findByText(/Until/)).toBeInTheDocument();
    expect(screen.getAllByText(/shared by every clone/)).toHaveLength(1);
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(screen.queryByText('Jump Cooldown')).not.toBeInTheDocument();
    expect(screen.getByText(/Infomorph Synchronizing 3: 3h shorter/)).toBeInTheDocument();
  });

  it('renders no cooldown footnote when there is no last jump and no reduction', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/clones`, () =>
        HttpResponse.json({ ...clonesPayload, last_clone_jump_date: undefined })
      ),
      http.get(`${ESI}/characters/${CHAR_ID}/skills`, () =>
        HttpResponse.json({ skills: [], total_sp: 0 })
      )
    );
    renderClonesRoute();
    expect(await screen.findByText('Ready')).toBeInTheDocument();
    expect(screen.queryByText(/Last jump/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Infomorph Synchronizing/)).not.toBeInTheDocument();
    const section = screen.getByRole('region', { name: 'Jump Cooldown' });
    expect(section.querySelector('p.text-xs')).toBeNull();
  });

  it("links the respawn station and the worn clone's system, and leaves a Station #id fallback plain", async () => {
    renderClonesRoute();
    const station = await screen.findAllByRole('link', {
      name: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant',
    });
    expect(station.some((a) => a.getAttribute('href') === '/clones?info=place-60003760')).toBe(
      true
    );
    const system = await screen.findByRole('link', { name: 'Jita' });
    expect(system.getAttribute('href')).toBe(routeToHref(30000142));
  });

  it('links the place under a nicknamed jump clone, but not its unresolved structure fallback', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/clones`, () =>
        HttpResponse.json({
          jump_clones: [
            {
              jump_clone_id: 1,
              location_id: 60003760,
              location_type: 'station',
              implants: [],
              name: 'Alpha',
            },
            {
              jump_clone_id: 2,
              location_id: 1000000000002,
              location_type: 'structure',
              implants: [],
              name: 'Beta',
            },
          ],
        })
      )
    );
    renderClonesRoute();
    const alpha = (await screen.findByText('Alpha')).closest('li');
    expect(
      within(alpha as HTMLElement)
        .getByRole('link', { name: /Caldari Navy Assembly Plant/ })
        .getAttribute('href')
    ).toBe('/clones?info=place-60003760');
    const beta = screen.getByText('Beta').closest('li') as HTMLElement;
    expect(within(beta).getByText('Structure #1000000000002')).toBeInTheDocument();
    expect(within(beta).queryByRole('link', { name: /Structure #/ })).not.toBeInTheDocument();
  });

  it('leaves an unresolved respawn structure as plain text', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/clones`, () =>
        HttpResponse.json({
          home_location: { location_id: 1000000000002, location_type: 'structure' },
          jump_clones: [],
        })
      )
    );
    renderClonesRoute();
    expect(await screen.findByText('Structure #1000000000002')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Structure #/ })).not.toBeInTheDocument();
  });

  it('lists the clone being worn first, its implants linking to Show info, with count and value', async () => {
    renderClonesRoute();
    const worn = await screen.findByRole('link', { name: 'Worn Implant' });
    expect(worn).toHaveAttribute('href', '/clones?info=type-19541');
    const row = worn.closest('li')?.parentElement?.closest('li') ?? null;
    expect(row).toHaveTextContent('Wearing now');
    expect(row).toHaveTextContent('Jita');
    expect(row).toHaveTextContent('1 implant');
    expect(await screen.findAllByText(/at risk if podded/)).toHaveLength(1);
    await waitFor(() => expect(row).toHaveTextContent(/2\.5M/));
    const clone = screen
      .getByRole('link', { name: 'High-grade Ascendancy Alpha' })
      .closest('li')
      ?.parentElement?.closest('li');
    await waitFor(() => expect(clone).toHaveTextContent('1 unpriced'));
  });

  it('prompts a re-login for a missing read-implants grant without hiding the clones table', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/implants`, () =>
        HttpResponse.json({ error: 'missing scope' }, { status: 403 })
      )
    );
    renderClonesRoute();
    expect(await screen.findByText(/: grant Character details$/)).toBeInTheDocument();
    expect(screen.getByText('High-grade Ascendancy Alpha')).toBeInTheDocument();
    expect(screen.queryByText(/: log in again$/)).not.toBeInTheDocument();
  });
});
