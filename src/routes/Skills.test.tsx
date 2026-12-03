import { DAY_MS } from '@/lib/age';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { sdeTypeHandlers, sdeRecordHandler, sdeRecordJson } from '@/test/sdeType';
import { mswServer, sdeRecords } from '@/test/msw';
import '@/i18n';
import { db } from '@/db';
import { STALE_FETCHED_AT } from '@/esi/cacheFixtures';
import { ACTIVE_CHARACTER_KEY, useActiveCharacter } from '@/stores/activeCharacter';
import { usePublicInfo } from '@/stores/publicInfo';
import { renderSkillsRoutes } from '@/test/skillsRoutes';
import { configureClipboard } from '@/lib/clipboard';
import type { SkillType } from '@/sde/types';

vi.mock('@/app/loginFlow', () => ({ beginEveLogin: vi.fn().mockResolvedValue(undefined) }));

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: vi.fn(),
  }),
}));

const FIXTURE_SKILLS: SkillType[] = [
  {
    typeID: 1,
    name: 'Small Hybrid Turret',
    description: '',
    groupID: 10,
    groupName: 'Gunnery',
    rank: 1,
    primaryAttr: 'perception',
    secondaryAttr: 'willpower',
    prereqs: [],
  },
  {
    typeID: 2,
    name: 'Frigate',
    description: 'Pilots a <b>Frigate</b>-class starship.',
    groupID: 20,
    groupName: 'Spaceship Command',
    rank: 1,
    primaryAttr: 'perception',
    secondaryAttr: 'willpower',
    prereqs: [{ skillTypeID: 1, level: 3 }],
  },
  {
    typeID: 3,
    name: 'Sharpshooter',
    description: '',
    groupID: 10,
    groupName: 'Gunnery',
    rank: 2,
    primaryAttr: 'perception',
    secondaryAttr: 'willpower',
    prereqs: [{ skillTypeID: 1, level: 1 }],
  },
];

vi.mock('@/sde/loadSde', () => ({
  loadSkills: vi.fn(async () => FIXTURE_SKILLS),
  loadTypes: vi.fn(async () => ({})),
  loadBlueprints: vi.fn(async () => ({})),
  loadMarketWideTrees: vi.fn(async () => ({})),
  loadPlanetSystems: vi.fn(async () => ({})),
  loadStargateSystems: vi.fn(async () => ({})),
}));

vi.mock('@/sde/loadTypeInfo', () => ({ loadTypeInfo: vi.fn(async () => null) }));

const CHAR_ID = 91;

const skillsPayload = {
  skills: [
    { skill_id: 1, trained_skill_level: 5, active_skill_level: 5, skillpoints_in_skill: 256000 },
    { skill_id: 2, trained_skill_level: 3, active_skill_level: 3, skillpoints_in_skill: 8000 },
  ],
  total_sp: 264000,
  unallocated_sp: 1500,
};

const attributesPayload = {
  charisma: 19,
  intelligence: 20,
  memory: 21,
  perception: 22,
  willpower: 23,
};

const server = mswServer(
  http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skills`, () =>
    HttpResponse.json(skillsPayload)
  ),
  http.get(`https://esi.evetech.net/characters/${CHAR_ID}/attributes`, () =>
    HttpResponse.json(attributesPayload)
  ),
  http.get(`https://esi.evetech.net/characters/${CHAR_ID}/implants`, () =>
    HttpResponse.json([9899])
  ),
  http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skillqueue`, () => HttpResponse.json([])),
  ...sdeTypeHandlers(9899, {
    type_id: 9899,
    name: 'Ocular Filter - Basic',
    description: 'A basic <b>ocular filter</b> implant.',
    group_id: 300,
    published: true,
    dogma_attributes: [{ attribute_id: 178, value: 3.0 }],
  }),
  ...sdeRecords({})
);

beforeEach(async () => {
  await db.characters.clear();
  await db.tokens.clear();
  await db.settings.clear();
  await db.skillPlans.clear();
  await db.esiCache.clear();
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: false });
  usePublicInfo.setState({ byCharacterId: {} });

  await db.characters.put({ characterId: CHAR_ID, name: 'Pilot One', ownerHash: 'oh', addedAt: 1 });
  await db.tokens.put({
    characterId: CHAR_ID,
    accessToken: 'access-token',
    refreshToken: 'refresh',
    expiresAt: Date.now() + 3_600_000,
    scopes: ['esi-skills.read_skills.v1', 'esi-skills.read_skillqueue.v1'],
  });
  await db.settings.put({ key: ACTIVE_CHARACTER_KEY, value: CHAR_ID });
  window.history.pushState({}, '', '/skills/trained');
});

describe('Skills', () => {
  it('renders groups, trained levels, and SP from mocked ESI', async () => {
    renderSkillsRoutes();

    expect(await screen.findByText('Gunnery')).toBeInTheDocument();
    expect(await screen.findByText('Spaceship Command')).toBeInTheDocument();
    expect(screen.getByText('264,000')).toBeInTheDocument();
    expect(screen.getByText('1,500')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Gunnery/ }));
    fireEvent.click(screen.getByRole('button', { name: /Spaceship Command/ }));
    expect(screen.getByText('256,000 SP')).toBeInTheDocument();
    expect(screen.getByText('8,000 SP')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Level 5 of 5' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Level 3 of 5' })).toBeInTheDocument();
    const frigateTrigger = screen.getByText('Frigate').closest('a')!;
    fireEvent.focus(frigateTrigger);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Pilots a Frigate-class starship.');

    expect(await screen.findByText('22')).toBeInTheDocument();
    expect(
      screen.getByText('19 base + 3 implant = 22', { selector: '.sr-only' })
    ).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument();
    expect(screen.queryByText('Ocular Filter - Basic')).not.toBeInTheDocument();
  });

  it('opens the skill comparison drawer from the header, seeded with the active character', async () => {
    const user = userEvent.setup();
    renderSkillsRoutes();

    await user.click(await screen.findByRole('button', { name: 'Compare with' }));

    const drawer = await screen.findByRole('dialog', { name: 'Compare skills' });
    expect(
      await within(drawer).findByRole('button', { name: /Pilot One/, pressed: true })
    ).toBeInTheDocument();
  });

  it('opens the drawer on the selection a retired Compare link carried', async () => {
    const { App } = await import('@/app/App');
    window.history.pushState({}, '', `/skills/compare?ids=${CHAR_ID}`);
    render(<App />);

    expect(await screen.findByRole('dialog', { name: 'Compare skills' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/skills/trained');
  });

  it('marks a skill already in a Skill Plan on its level bar, regardless of which plan it is in', async () => {
    await db.skillPlans.put({
      id: 'plan-1',
      characterId: CHAR_ID,
      name: 'Frigate plan',
      entries: [{ skillTypeID: 2, targetLevel: 5 }],
      remapCount: 0,
      updatedAt: 1,
    });

    renderSkillsRoutes();

    expect(await screen.findByText('Spaceship Command')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Spaceship Command/ }));

    expect(
      await screen.findByRole('img', { name: 'Level 3 of 5, planned to 5' })
    ).toBeInTheDocument();
  });

  it('recovers an implant attribute bonus from a transient type lookup failure', async () => {
    let typeRequests = 0;
    server.use(
      sdeRecordHandler('types', 9899, () => {
        typeRequests += 1;
        if (typeRequests === 1) return HttpResponse.error();
        return HttpResponse.json({
          name: { en: 'Ocular Filter - Basic' },
          description: { en: 'A basic <b>ocular filter</b> implant.' },
          groupID: 300,
          published: true,
        });
      }),
      sdeRecordJson('typeDogma', 9899, { dogmaAttributes: [{ attributeID: 178, value: 3.0 }] })
    );

    renderSkillsRoutes();

    expect(
      await screen.findByText('19 base + 3 implant = 22', { selector: '.sr-only' })
    ).toBeInTheDocument();
  });

  it('detects a cerebral accelerator and shows it as a third term, separate from implants', async () => {
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/attributes`, () =>
        HttpResponse.json({
          charisma: 23,
          intelligence: 24,
          memory: 24,
          perception: 27,
          willpower: 24,
        })
      )
    );

    renderSkillsRoutes();

    expect(
      await screen.findByText('20 base + 3 implant + 4 booster = 27', { selector: '.sr-only' })
    ).toBeInTheDocument();
    expect(screen.getAllByText('20 base + 4 booster = 24', { selector: '.sr-only' })).toHaveLength(
      3
    );
  });

  it('shows the level from a finished queue entry that /skills has not caught up to', async () => {
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skillqueue`, () =>
        HttpResponse.json([
          {
            skill_id: 2,
            queue_position: 0,
            finished_level: 4,
            start_date: '2026-08-20T00:00:00Z',
            finish_date: '2026-08-25T00:00:00Z',
            level_end_sp: 45255,
          },
        ])
      )
    );

    renderSkillsRoutes();

    fireEvent.click(await screen.findByRole('button', { name: /Spaceship Command/ }));
    expect(screen.getByRole('img', { name: 'Level 4 of 5' })).toBeInTheDocument();
    expect(screen.getByText('45,255 SP')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Level 3 of 5' })).not.toBeInTheDocument();
    expect(screen.queryByText('8,000 SP')).not.toBeInTheDocument();
    expect(screen.getByText('301,255')).toBeInTheDocument();
    expect(screen.queryByText('264,000')).not.toBeInTheDocument();
  });

  it('marks only the in-progress skill with a "Training → level · time" chip', async () => {
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skillqueue`, () =>
        HttpResponse.json([
          {
            skill_id: 2,
            queue_position: 0,
            finished_level: 4,
            start_date: new Date(Date.now() - DAY_MS).toISOString(),
            finish_date: new Date(Date.now() + 4 * DAY_MS + 60_000).toISOString(),
          },
          {
            skill_id: 2,
            queue_position: 1,
            finished_level: 5,
            start_date: new Date(Date.now() + 4 * DAY_MS).toISOString(),
            finish_date: new Date(Date.now() + 9 * DAY_MS).toISOString(),
          },
        ])
      )
    );

    renderSkillsRoutes();

    fireEvent.click(await screen.findByRole('button', { name: 'Expand all' }));
    expect(await screen.findAllByText(/^Training → IV · 4d 0h$/)).toHaveLength(2);
    expect(screen.queryByText(/Training → V/)).not.toBeInTheDocument();
  });

  it('shows the training chip on the collapsed header of only the group holding it', async () => {
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skillqueue`, () =>
        HttpResponse.json([
          {
            skill_id: 2,
            queue_position: 0,
            finished_level: 4,
            start_date: new Date(Date.now() - DAY_MS).toISOString(),
            finish_date: new Date(Date.now() + 4 * DAY_MS + 60_000).toISOString(),
          },
        ])
      )
    );

    renderSkillsRoutes();

    const chips = await screen.findAllByText(/^Training → IV · 4d 0h$/);
    expect(chips).toHaveLength(1);
    const header = chips[0].closest('button');
    expect(header).toHaveAttribute('aria-expanded', 'false');
    for (const other of screen
      .getAllByRole('button', { expanded: false })
      .filter((button) => button !== header)) {
      expect(other).not.toHaveTextContent(/Training →/);
    }
  });

  it('credits the level but not the SP when ESI withheld level_end_sp', async () => {
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skillqueue`, () =>
        HttpResponse.json([
          {
            skill_id: 2,
            queue_position: 0,
            finished_level: 4,
            start_date: '2026-08-20T00:00:00Z',
            finish_date: '2026-08-25T00:00:00Z',
          },
        ])
      )
    );

    renderSkillsRoutes();

    fireEvent.click(await screen.findByRole('button', { name: /Spaceship Command/ }));
    expect(screen.getByRole('img', { name: 'Level 4 of 5' })).toBeInTheDocument();
    expect(screen.getByText('8,000 SP')).toBeInTheDocument();
    expect(screen.getByText('264,000')).toBeInTheDocument();
  });

  it('shows Unknown SP for a skill only the queue knows about', async () => {
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skillqueue`, () =>
        HttpResponse.json([
          {
            skill_id: 1337,
            queue_position: 0,
            finished_level: 1,
            start_date: '2026-08-20T00:00:00Z',
            finish_date: '2026-08-25T00:00:00Z',
          },
        ])
      )
    );

    renderSkillsRoutes();

    const unknownGroupButton = await screen.findByText('—');
    fireEvent.click(unknownGroupButton.closest('button')!);
    expect(await screen.findByText('#1337')).toBeInTheDocument();
    const row = screen.getByText('#1337').closest('li')!;
    expect(within(row).getByText('—')).toBeInTheDocument();
    expect(within(row).queryByText('0 SP')).not.toBeInTheDocument();
  });

  it('skips the queue read and shows no reauth notice when the character never granted the queue scope', async () => {
    await db.tokens.put({
      characterId: CHAR_ID,
      accessToken: 'access-token',
      refreshToken: 'refresh',
      expiresAt: Date.now() + 3_600_000,
      scopes: ['esi-skills.read_skills.v1'],
    });
    let queueRequests = 0;
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skillqueue`, () => {
        queueRequests += 1;
        return HttpResponse.json([], { status: 403 });
      })
    );

    renderSkillsRoutes();

    fireEvent.click(await screen.findByRole('button', { name: /Spaceship Command/ }));
    expect(screen.getByRole('img', { name: 'Level 3 of 5' })).toBeInTheDocument();
    expect(screen.getByText('8,000 SP')).toBeInTheDocument();
    expect(queueRequests).toBe(0);
    expect(screen.queryByText(/: (log in again|grant .+)$/)).not.toBeInTheDocument();
  });

  it('falls back to cached skills when ESI is unreachable', async () => {
    await db.esiCache.put({
      characterId: CHAR_ID,
      key: 'skills',
      value: skillsPayload,
      fetchedAt: STALE_FETCHED_AT,
    });
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skills`, () => HttpResponse.error())
    );

    renderSkillsRoutes();

    expect(await screen.findByText('Gunnery')).toBeInTheDocument();
    expect(screen.getByText(/showing cached data/i)).toBeInTheDocument();
  });

  it('shows the empty state when there is no data at all', async () => {
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skills`, () => HttpResponse.error())
    );

    renderSkillsRoutes();

    expect(await screen.findByText(/no skills loaded yet/i)).toBeInTheDocument();
  });

  it('shows a re-login banner (not a silent offline empty state) on a 401 (BUG #3)', async () => {
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skills`, () =>
        HttpResponse.json({ error: 'token invalid' }, { status: 401 })
      )
    );

    renderSkillsRoutes();

    expect(await screen.findByText('Pilot One: log in again')).toBeInTheDocument();
    expect(screen.queryByText(/no skills loaded yet/i)).not.toBeInTheDocument();
    const { beginEveLogin } = await import('@/app/loginFlow');
    screen.getByRole('button', { name: 'Log in' }).click();
    expect(beginEveLogin).toHaveBeenCalledWith(expect.objectContaining({ characterId: CHAR_ID }));
  });

  it('keeps the saved skills on screen, with a small log-in note, when the grant lapsed over them', async () => {
    await db.esiCache.put({
      characterId: CHAR_ID,
      key: 'skills',
      value: skillsPayload,
      fetchedAt: STALE_FETCHED_AT,
    });
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skills`, () =>
        HttpResponse.json({ error: 'token invalid' }, { status: 401 })
      )
    );

    renderSkillsRoutes();

    expect(await screen.findByText('Showing saved data.')).toBeInTheDocument();
    expect(screen.getByText('Pilot One: log in again')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /^Gunnery/ })).toBeInTheDocument();
  });

  it('exports what the list shows in the re-login state, the saved skills', async () => {
    await db.esiCache.put({
      characterId: CHAR_ID,
      key: 'skills',
      value: skillsPayload,
      fetchedAt: STALE_FETCHED_AT,
    });
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skills`, () =>
        HttpResponse.json({ error: 'token invalid' }, { status: 401 })
      )
    );

    renderSkillsRoutes();

    expect(await screen.findByText('Showing saved data.')).toBeInTheDocument();

    const copied: string[] = [];
    configureClipboard(async (text) => {
      copied.push(text);
    });
    try {
      const user = userEvent.setup();
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Export Skills' }), {
        button: 0,
        pointerType: 'mouse',
      });
      (await screen.findByRole('menuitem', { name: 'Copy for Google Sheets / Excel' })).focus();
      await user.keyboard('{Enter}');
      await waitFor(() => expect(copied).toHaveLength(1));
      expect(copied[0].trim().split('\n').length).toBeGreaterThan(1);
    } finally {
      configureClipboard(null);
    }
  });

  it('shows trained of total on each tile, counting skills the character has not trained', async () => {
    renderSkillsRoutes();

    const gunnery = await screen.findByRole('button', { name: /^Gunnery/ });
    expect(within(gunnery).getByText('1 / 2')).toBeInTheDocument();
    expect(
      within(screen.getByRole('button', { name: /^Spaceship Command/ })).getByText('1 / 1')
    ).toBeInTheDocument();
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
  });

  it('marks a skill ESI does not list as needing its book, with empty pips and no SP', async () => {
    renderSkillsRoutes();

    fireEvent.click(await screen.findByRole('button', { name: /^Gunnery/ }));
    const row = screen.getByRole('button', { name: 'Sharpshooter' });
    expect(within(row).getByText('Need book')).toBeInTheDocument();
    expect(within(row).getByRole('img', { name: 'Level 0 of 5' })).toBeInTheDocument();
    expect(within(row).queryByText(/SP$/)).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('button', { name: 'Small Hybrid Turret' })).queryByText('Need book')
    ).not.toBeInTheDocument();
  });

  it('opens the skill info modal from the skill name and from the rest of the row', async () => {
    const user = userEvent.setup();
    renderSkillsRoutes();

    fireEvent.click(await screen.findByRole('button', { name: /^Spaceship Command/ }));
    const link = screen.getByRole('link', { name: 'Frigate' });
    expect(link).toHaveAttribute('href', expect.stringContaining('info=skill-2'));

    await user.click(screen.getByRole('button', { name: 'Frigate' }));
    await waitFor(() => expect(window.location.search).toContain('info=skill-2'));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('shows the queued level beside the trained one, and queued pips', async () => {
    server.use(
      http.get(`https://esi.evetech.net/characters/${CHAR_ID}/skillqueue`, () =>
        HttpResponse.json([
          {
            skill_id: 2,
            queue_position: 0,
            finished_level: 4,
            start_date: new Date(Date.now() - DAY_MS).toISOString(),
            finish_date: new Date(Date.now() + 4 * DAY_MS).toISOString(),
          },
          {
            skill_id: 2,
            queue_position: 1,
            finished_level: 5,
            start_date: new Date(Date.now() + 4 * DAY_MS).toISOString(),
            finish_date: new Date(Date.now() + 9 * DAY_MS).toISOString(),
          },
        ])
      )
    );
    renderSkillsRoutes();

    fireEvent.click(await screen.findByRole('button', { name: /^Spaceship Command/ }));
    const row = screen.getByRole('button', { name: 'Frigate' });
    expect(within(row).getByText('3 → 5')).toBeInTheDocument();
    expect(
      within(row).getByRole('img', { name: 'Level 3 of 5, planned to 5' })
    ).toBeInTheDocument();
    expect(screen.getByText('In queue')).toBeInTheDocument();
  });

  it('finds a skill the character has not trained, and expands its group to show it', async () => {
    renderSkillsRoutes();

    await screen.findByRole('button', { name: /^Gunnery/ });
    fireEvent.change(screen.getByPlaceholderText('Search skills…'), {
      target: { value: 'sharpshooter' },
    });
    expect(await screen.findByText('Need book')).toBeInTheDocument();
    expect(
      within(screen.getByRole('button', { name: /^Gunnery/ })).getByText('1 match')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Spaceship Command/ })).not.toBeInTheDocument();
    const tile = screen.getByRole('button', { name: /^Gunnery/ });
    expect(tile).toHaveAttribute('aria-disabled', 'true');
    expect(tile).toBeEnabled();
  });

  it('announces the match count, and no matches, for a search', async () => {
    const statusTexts = () => screen.getAllByRole('status').map((el) => el.textContent ?? '');
    renderSkillsRoutes();
    await screen.findByRole('button', { name: /Spaceship Command/ });
    const search = screen.getByPlaceholderText('Search skills…');
    fireEvent.change(search, { target: { value: 'frigate' } });
    await waitFor(() =>
      expect(statusTexts()).toContainEqual(expect.stringMatching(/\d+ skills? match/i))
    );
    fireEvent.change(search, { target: { value: 'zzzqqq' } });
    await waitFor(() => expect(statusTexts()).toContain('No skills match your search.'));
  });

  it('exports only the skills a search leaves on screen', async () => {
    renderSkillsRoutes();
    await screen.findByRole('button', { name: /Spaceship Command/ });
    fireEvent.change(screen.getByPlaceholderText('Search skills…'), {
      target: { value: 'frigate' },
    });
    await screen.findByRole('button', { name: /^Frigate/ });

    const copied: string[] = [];
    configureClipboard(async (text) => {
      copied.push(text);
    });
    try {
      const user = userEvent.setup();
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Export Skills' }), {
        button: 0,
        pointerType: 'mouse',
      });
      (await screen.findByRole('menuitem', { name: 'Copy for Google Sheets / Excel' })).focus();
      await user.keyboard('{Enter}');
      await waitFor(() => expect(copied).toHaveLength(1));
      const dataLines = copied[0].trim().split('\n').slice(1);
      expect(dataLines.length).toBeGreaterThan(0);
      for (const line of dataLines) expect(line.toLowerCase()).toContain('frigate');
    } finally {
      configureClipboard(null);
    }
  });

  it("shows a selected skill's prerequisites, marking an already-trained one distinct", async () => {
    renderSkillsRoutes();

    fireEvent.click(await screen.findByRole('button', { name: /Spaceship Command/ }));
    const frigateRow = await screen.findByRole('button', { name: /^Frigate/ });
    fireEvent.click(frigateRow);

    const dialog = await screen.findByRole('dialog');
    const prereqsHeading = await within(dialog).findByText('Prerequisites');
    const prereqsSection = prereqsHeading.closest('section')!;
    expect(within(prereqsSection).getByText('Small Hybrid Turret')).toBeInTheDocument();
    expect(within(prereqsSection).getByText('Trained · Level 3')).toBeInTheDocument();
  });

  it('shows what a selected skill unlocks, derived from the reverse of prereqs', async () => {
    renderSkillsRoutes();

    fireEvent.click(await screen.findByRole('button', { name: /^Gunnery/ }));
    const turretRow = await screen.findByRole('button', { name: /^Small Hybrid Turret/ });
    fireEvent.click(turretRow);

    const dialog = await screen.findByRole('dialog');
    const unlocksHeading = await within(dialog).findByText('Unlocks');
    const unlocksSection = unlocksHeading.closest('section')!;
    expect(within(unlocksSection).getByText('Frigate')).toBeInTheDocument();
    expect(within(unlocksSection).getByRole('button', { name: /^Level 3/ })).toBeInTheDocument();
  });

  it('does not render a tooltip bubble for a skill row with no description', async () => {
    renderSkillsRoutes();

    fireEvent.click(await screen.findByRole('button', { name: /^Gunnery/ }));
    const turretRow = await screen.findByRole('button', { name: /^Small Hybrid Turret/ });
    expect(turretRow.closest('li')?.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('offers Add to Skill Plan in the skill info modal, not on the row', async () => {
    renderSkillsRoutes();

    fireEvent.click(await screen.findByRole('button', { name: /Spaceship Command/ }));
    expect(screen.queryByRole('button', { name: /More actions for/ })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: /^Frigate/ }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(
      await within(dialog).findByRole('button', { name: 'Create Skill Plan and add' })
    );
    expect(await within(dialog).findByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('starts every group collapsed, expands on header click, and collapses again on a second click', async () => {
    renderSkillsRoutes();

    await screen.findByText('Gunnery');
    expect(screen.queryByText('Frigate')).not.toBeInTheDocument();

    const spaceshipHeader = screen.getByRole('button', { name: /Spaceship Command/ });
    expect(spaceshipHeader).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(spaceshipHeader);
    expect(spaceshipHeader).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Frigate')).toBeInTheDocument();

    fireEvent.click(spaceshipHeader);
    expect(spaceshipHeader).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Frigate')).not.toBeInTheDocument();
  });

  it('"Expand all" opens every group; a separate control collapses them again', async () => {
    renderSkillsRoutes();

    await screen.findByText('Gunnery');
    expect(screen.queryByText('Frigate')).not.toBeInTheDocument();
    expect(screen.queryByText('Small Hybrid Turret')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(screen.getByText('Frigate')).toBeInTheDocument();
    expect(screen.getByText('Small Hybrid Turret')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(screen.queryByText('Frigate')).not.toBeInTheDocument();
    expect(screen.queryByText('Small Hybrid Turret')).not.toBeInTheDocument();
  });

  it('search hides non-matching groups, auto-expands a matching one, and restores prior state on clear', async () => {
    renderSkillsRoutes();

    await screen.findByText('Gunnery');
    fireEvent.click(screen.getByRole('button', { name: /^Gunnery/ }));
    expect(screen.getByText('Small Hybrid Turret')).toBeInTheDocument();

    const search = screen.getByPlaceholderText('Search skills…');
    fireEvent.change(search, { target: { value: 'fr' } });
    expect(screen.getByText('Small Hybrid Turret')).toBeInTheDocument();
    expect(screen.queryByText('Frigate')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'frigate' } });
    expect(await screen.findByText('Frigate')).toBeInTheDocument();
    expect(screen.queryByText('Gunnery')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: '' } });
    expect(await screen.findByText('Gunnery')).toBeInTheDocument();
    expect(screen.getByText('Small Hybrid Turret')).toBeInTheDocument();
    expect(screen.queryByText('Frigate')).not.toBeInTheDocument();
  });

  it('keeps the group search in the URL, and restores it on a fresh visit', async () => {
    const { unmount } = renderSkillsRoutes();
    await screen.findByText('Gunnery');

    const search = screen.getByPlaceholderText('Search skills…');
    fireEvent.change(search, { target: { value: 'frigate' } });
    await screen.findByText('Frigate');
    await waitFor(() => expect(window.location.search).toContain('groupSearch=frigate'));

    unmount();
    renderSkillsRoutes();
    expect(await screen.findByText('Frigate')).toBeInTheDocument();
    expect(screen.queryByText('Gunnery')).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search skills…')).toHaveValue('frigate');
  });

  it('shows an empty state when the search matches no skill', async () => {
    renderSkillsRoutes();

    await screen.findByText('Gunnery');
    fireEvent.change(screen.getByPlaceholderText('Search skills…'), {
      target: { value: 'nonexistent' },
    });
    expect(await screen.findByText('No skills match your search.')).toBeInTheDocument();
  });
});
