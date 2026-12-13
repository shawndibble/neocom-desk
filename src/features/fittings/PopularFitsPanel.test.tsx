import { DAY_MS } from '@/lib/age';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import type { EngineSkill, TrainedSkill } from '@/engine/types';
import { gameItemLookup } from '@/engine/fittings/fitCurrency';
import { loadText } from '@/engine/fittings/load';
import type { PopularFit } from '@/engine/fittings/popularFits';
import { useMarketHub } from '@/features/market/hub';
import { useCloneStates } from '@/features/skills/cloneState';
import { useActiveCharacter } from '@/stores/activeCharacter';
import type { PopularFitsResult } from './popularFits';
import { PopularFitsPanel, type PopularFitsSources } from './PopularFitsPanel';
import type { WorkbenchFit, WorkbenchFitsResult } from './workbenchFits';
import { resetWorkbenchCheckCache } from './workbenchHullRows';
import { deferred } from '@/test/deferred';

const planData = vi.hoisted(() => ({
  catalog: null as { engineSkills: ReadonlyMap<number, EngineSkill> } | null,
  trained: new Map() as ReadonlyMap<number, TrainedSkill>,
}));
vi.mock('@/features/skills/planner/usePlanEditorData', () => {
  const attributes = { intelligence: 20, memory: 20, perception: 20, willpower: 20, charisma: 19 };
  const implants = {};
  return {
    usePlanEditorData: () => ({
      catalog: planData.catalog,
      trainedSkills: planData.trained,
      trainedSkillsKnown: true,
      attributes,
      implants,
    }),
  };
});
vi.mock('@/features/skills/useTargetPlan', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTargetPlan: () => ({
    plans: [],
    targetPlanId: null,
    setTargetPlanId: vi.fn(),
    addEntries: vi.fn(),
    removeEntries: vi.fn(),
  }),
}));

const TYPE_BY_NAME = new Map([
  ['vexor', { typeID: 626 }],
  ['heavy neutron blaster ii', { typeID: 3001 }],
]);
const SLOT_BY_TYPE_ID = { 3001: 'high' } as const;

const NAMES: Record<number, string> = {
  100: 'Heavy Neutron Blaster II',
  200: 'Warp Scrambler II',
  300: 'Damage Control II',
  3001: 'Heavy Neutron Blaster II',
};

const never = <T,>() => new Promise<T>(() => {});

const { loadKillmailFitMock } = vi.hoisted(() => ({
  loadKillmailFitMock: vi.fn((): Promise<unknown> => new Promise(() => {})),
}));
vi.mock('@/market/prices', () => ({ getHubPrices: () => Promise.resolve(new Map()) }));
vi.mock('@/features/character/names', () => ({
  resolveNames: () =>
    Promise.resolve(
      new Map([
        [1, 'Victim Vera'],
        [2, 'Vera Corp'],
        [3, 'Vera Alliance'],
        [4, 'Second Sam'],
        [5, 'Top Tara'],
        [30000142, 'Jita'],
      ])
    ),
}));
vi.mock('@/sde/solarSystems', () => ({
  lookupSolarSystem: () => Promise.resolve({ name: 'Jita', security: 0.9, regionId: 10000002 }),
}));
vi.mock('@/sde/loadMarketSde', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/sde/loadMarketSde')>()),
  loadMarketRegions: () => Promise.resolve([{ id: 10000002, name: 'The Forge' }]),
}));
vi.mock('@/features/abyssal/mutaplasmidData', () => ({ useMutaplasmidLookup: () => null }));
vi.mock('@/features/travel/pilotKillmailFit', () => ({ loadKillmailFit: loadKillmailFitMock }));

const CRUISERS = 3335;
const GUNNERY = 3300;
const DRONES = 3436;
const REQUIREMENTS = new Map([
  [626, [{ skillTypeID: CRUISERS, level: 1 }]],
  [100, [{ skillTypeID: GUNNERY, level: 5 }]],
  [500, [{ skillTypeID: DRONES, level: 1 }]],
  [900, []],
  [3001, [{ skillTypeID: GUNNERY, level: 5 }]],
]);
const ALL_TRAINED = new Map([
  [CRUISERS, 1],
  [GUNNERY, 5],
  [DRONES, 1],
]);

const engineSkill = (typeID: number, name: string): EngineSkill => ({
  typeID,
  name,
  rank: 1,
  primary: 'perception',
  secondary: 'willpower',
  prereqs: [],
  alphaMaxLevel: 4,
});
const SKILL_CATALOG = {
  engineSkills: new Map([
    [CRUISERS, engineSkill(CRUISERS, 'Gallente Cruiser')],
    [GUNNERY, engineSkill(GUNNERY, 'Gunnery')],
    [DRONES, engineSkill(DRONES, 'Drones')],
  ]),
};

function sources(overrides: Partial<PopularFitsSources> = {}): PopularFitsSources {
  return {
    workbenchFits: () => Promise.resolve({ ok: true, fits: [] }),
    gameData: () =>
      Promise.resolve({
        typeByName: TYPE_BY_NAME,
        slotByTypeId: SLOT_BY_TYPE_ID,
        hullSlots: (typeId) => (typeId === 626 ? { high: 1, medium: 4, low: 5, rig: 3 } : null),
        isGameItem: gameItemLookup(['Vexor', 'Heavy Neutron Blaster II', 'Fierce Exotic Filament']),
      }),
    hubPrices: () => Promise.resolve(new Map()),
    popularFits: () => Promise.resolve({ ok: true, fits: [] }),
    loadText: (eft) =>
      loadText(eft, {
        catalog: () => Promise.resolve({ typeByName: TYPE_BY_NAME, slotByTypeId: SLOT_BY_TYPE_ID }),
        hullName: () => Promise.resolve('Vexor'),
        killmailHash: never,
        killmailVictim: never,
        eveWorkbenchEft: never,
      }),
    typeName: (typeId) => Promise.resolve(NAMES[typeId] ?? `Type ${typeId}`),
    skillLevels: () => Promise.resolve(ALL_TRAINED),
    requirements: () => Promise.resolve(REQUIREMENTS),
    skills: () =>
      Promise.resolve(
        new Map([
          [CRUISERS, { alphaMaxLevel: 4, name: 'Gallente Cruiser' }],
          [GUNNERY, { alphaMaxLevel: 4, name: 'Gunnery' }],
          [DRONES, { alphaMaxLevel: 4, name: 'Drones' }],
        ])
      ),
    ...overrides,
  };
}

function fit(key: string, count: number, extra: Partial<PopularFit> = {}): PopularFit {
  return {
    key,
    count,
    lastSeen: null,
    killmails: [{ killmailId: 1, hash: 'h1' }],
    parts: {
      hullTypeId: 626,
      modules: [{ slot: 'high', slotIndex: 0, typeId: 100, state: 'active', chargeTypeId: 900 }],
      drones: [{ typeId: 500, quantity: 5, state: 'online' }],
      cargo: [],
      unresolved: [],
    },
    ...extra,
  };
}

function renderPanel(result: PopularFitsResult | null, onOpen = vi.fn()) {
  const popularFits = () =>
    result === null ? never<PopularFitsResult>() : Promise.resolve(result);
  render(
    <MemoryRouter>
      <PopularFitsPanel
        shipTypeId={626}
        hullName="Vexor"
        onOpen={onOpen}
        sources={sources({ popularFits })}
      />
    </MemoryRouter>
  );
  return onOpen;
}

const cardOf = (row: HTMLElement) => row.firstElementChild!.firstElementChild!;

const priceBeside = (
  scope: ReturnType<typeof within> | typeof screen,
  figure: string,
  lead: string
) => {
  const parent = scope.getByText(figure).parentElement!;
  expect(parent.textContent).toContain(lead + figure);
  expect(parent.textContent?.endsWith(' ISK')).toBe(true);
};

describe('PopularFitsPanel', () => {
  afterEach(() => useMarketHub.setState({ value: 'jita' }));

  it('lists each fit with its count, last seen and price, and opens one', async () => {
    const lastSeen = new Date(Date.now() - 3 * 86_400_000).toISOString();
    const onOpen = renderPanel({
      ok: true,
      fits: [fit('a', 5, { lastSeen }), fit('b', 1)],
    });
    expect(await screen.findByText('5 losses')).toBeTruthy();
    expect(screen.getByText(/last seen 3d ago/)).toBeTruthy();
    expect(screen.getByText('1 loss')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '5 losses' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    const loaded = onOpen.mock.calls[0][0];
    expect(loaded.fitting).toMatchObject({
      name: 'Vexor popular fit 1',
      shipTypeId: 626,
      modules: [{ slot: 'high', typeId: 100, chargeTypeId: 900 }],
    });
  });

  it('prices a loss fit at the hub, hull, charges and drones included, as when opened', async () => {
    useMarketHub.setState({ value: 'amarr' });
    const hubPrices = vi.fn<PopularFitsSources['hubPrices']>().mockResolvedValue(
      new Map([
        [626, { sellMin: 200_000_000, buyMax: null }],
        [100, { sellMin: 40_000_000, buyMax: null }],
        [900, { sellMin: 1_000_000, buyMax: null }],
        [500, { sellMin: 2_000_000, buyMax: null }],
      ])
    );
    render(
      <PopularFitsPanel
        shipTypeId={626}
        hullName="Vexor"
        onOpen={vi.fn()}
        sources={sources({
          popularFits: () => Promise.resolve({ ok: true, fits: [fit('a', 5)] }),
          hubPrices,
        })}
      />
    );
    await screen.findByText('251M');
    priceBeside(screen, '251M', '');
    expect(hubPrices).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'amarr' }),
      [100, 500, 626, 900]
    );
  });

  it('heads the killmail with the row price, not the loss total that counts cargo', async () => {
    loadKillmailFitMock.mockResolvedValueOnce({
      ok: true,
      fitting: null,
      items: [],
      detail: {
        time: null,
        systemId: null,
        victim: {
          ship_type_id: 626,
          items: [{ item_type_id: 900, flag: 5, quantity_destroyed: 500 }],
        },
        victimParty: { characterId: null, corporationId: null, shipTypeId: null },
        finalBlow: null,
      },
    });
    const hubPrices = vi.fn<PopularFitsSources['hubPrices']>().mockResolvedValue(
      new Map([
        [626, { sellMin: 200_000_000, buyMax: null }],
        [100, { sellMin: 40_000_000, buyMax: null }],
        [900, { sellMin: 1_000_000, buyMax: null }],
        [500, { sellMin: 2_000_000, buyMax: null }],
      ])
    );
    render(
      <MemoryRouter>
        <PopularFitsPanel
          shipTypeId={626}
          hullName="Vexor"
          onOpen={vi.fn()}
          sources={sources({
            popularFits: () => Promise.resolve({ ok: true, fits: [fit('a', 1)] }),
            hubPrices,
          })}
        />
      </MemoryRouter>
    );
    await screen.findByText('251M');
    fireEvent.click(screen.getByRole('button', { name: 'Killmail' }));
    const dialog = within(screen.getByRole('dialog'));
    expect((await dialog.findByText('Fit price')).parentElement?.textContent).toMatch(
      /^Fit price251M /
    );
  });

  it('sorts loss fits by hub price under Cheapest, a partial total last', async () => {
    const user = userEvent.setup();
    const hubPrices: PopularFitsSources['hubPrices'] = () =>
      Promise.resolve(
        new Map(
          [
            [626, 1_000_000],
            [100, 9_000_000],
            [200, 2_000_000],
          ].map(([typeId, sellMin]) => [typeId, { sellMin, buyMax: null }])
        )
      );
    const only = (typeId: number) => ({
      ...fit('x', 1).parts,
      modules: [{ slot: 'high' as const, slotIndex: 0, typeId, state: 'active' as const }],
      drones: [],
    });
    render(
      <PopularFitsPanel
        shipTypeId={626}
        hullName="Vexor"
        onOpen={vi.fn()}
        sources={sources({
          popularFits: () =>
            Promise.resolve({
              ok: true,
              fits: [
                fit('dear', 3, { parts: only(100) }),
                fit('partial', 2, { parts: only(300) }),
                fit('cheap', 1, { parts: only(200) }),
              ],
            }),
          hubPrices,
        })}
      />
    );
    await screen.findByText('3M');
    await user.click(screen.getByRole('combobox', { name: 'Sort' }));
    await user.click(screen.getByRole('option', { name: 'Cheapest' }));
    const rows = screen.getAllByRole('listitem').map((row) => row.textContent);
    expect(rows.map((text) => /\d+ loss(es)?/.exec(text ?? '')?.[0])).toEqual([
      '1 loss',
      '3 losses',
      '2 losses',
    ]);
  });

  it("opens the newest loss's killmail without opening the fit, and steps to older ones", async () => {
    const user = userEvent.setup();
    const onOpen = renderPanel({
      ok: true,
      fits: [
        fit('a', 2, {
          killmails: [
            { killmailId: 22, hash: 'b' },
            { killmailId: 11, hash: 'a' },
          ],
        }),
      ],
    });
    await user.click(await screen.findByRole('button', { name: 'Killmail' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(onOpen).not.toHaveBeenCalled();
    expect(dialog.getByText('1 of 2')).toBeTruthy();
    const zkill = () => dialog.getByRole('link', { name: /zKillboard/ }).getAttribute('href');
    expect(zkill()).toBe('https://zkillboard.com/kill/22/');
    expect(loadKillmailFitMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ killmailId: 22, hash: 'b', side: 'loss' })
    );

    await user.click(dialog.getByRole('button', { name: 'Older loss' }));
    expect(dialog.getByText('2 of 2')).toBeTruthy();
    expect(zkill()).toBe('https://zkillboard.com/kill/11/');
    expect(loadKillmailFitMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ killmailId: 11 })
    );
  });

  it('prices the killmail at the fittings hub and opens its fit the way a row does', async () => {
    useMarketHub.setState({ value: 'amarr' });
    const fitting = { name: 'Vexor', shipTypeId: 626, modules: [], drones: [], cargo: [] };
    loadKillmailFitMock.mockResolvedValueOnce({
      ok: true,
      fitting: { ...fitting, drones: [{ typeId: 500, quantity: 1, state: 'online' }] },
      items: [],
      detail: {
        time: null,
        systemId: null,
        victim: { ship_type_id: 626, items: [] },
        victimParty: { characterId: null, corporationId: null, shipTypeId: null },
        finalBlow: null,
      },
    });
    const onOpen = renderPanel({ ok: true, fits: [fit('a', 1)] });
    fireEvent.click(await screen.findByRole('button', { name: 'Killmail' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(await dialog.findByText('What it cost, at Amarr buy-now prices')).toBeTruthy();

    fireEvent.click(dialog.getByRole('button', { name: 'Open in Fittings' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onOpen).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'fitting',
        fitting: expect.objectContaining({ shipTypeId: 626 }),
      })
    );
  });

  it('says who lost it, where, when and who did it, top damage first', async () => {
    loadKillmailFitMock.mockResolvedValueOnce({
      ok: true,
      fitting: null,
      items: [{ key: 'cargo', lines: [{ typeId: 626, quantity: 5, dropped: 3 }] }],
      detail: {
        time: '2026-10-01T10:30:00Z',
        systemId: 30000142,
        damageTaken: 900,
        victim: { ship_type_id: 626 },
        victimParty: { characterId: 1, corporationId: 2, allianceId: 3, shipTypeId: 626 },
        finalBlow: null,
        attackers: [
          { characterId: 4, shipTypeId: 626, damage: 300 },
          { characterId: 5, shipTypeId: 626, damage: 600, finalBlow: true },
        ],
      },
    });
    renderPanel({ ok: true, fits: [fit('a', 1)] });
    fireEvent.click(await screen.findByRole('button', { name: 'Killmail' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(await dialog.findByRole('link', { name: 'Victim Vera' })).toBeTruthy();
    expect(dialog.getByRole('link', { name: 'Vera Corp' })).toBeTruthy();
    expect(dialog.getByRole('link', { name: 'Vera Alliance' })).toBeTruthy();
    expect(dialog.getByRole('link', { name: 'Jita' })).toBeTruthy();
    expect(dialog.getByText('900 damage taken')).toBeTruthy();
    const attackers = within(dialog.getByRole('list', { name: 'Attackers' })).getAllByRole(
      'listitem'
    );
    expect(attackers[0].textContent).toContain('Top Tara');
    expect(attackers[0].textContent).toContain('Final blow');
    expect(attackers[0].textContent).toContain('67%');
    expect(attackers[1].textContent).toContain('Second Sam');
    expect(dialog.getByText('· The Forge')).toBeTruthy();
    expect(dialog.getByRole('group', { name: 'Cargo' }).textContent).toContain('x5 · 3 dropped');
  });

  it('never opens the previous kill while the next one is still loading', async () => {
    loadKillmailFitMock.mockResolvedValueOnce({
      ok: true,
      fitting: { name: 'Vexor', shipTypeId: 626, modules: [], drones: [], cargo: [] },
      items: [],
      detail: {
        time: null,
        systemId: null,
        victim: { ship_type_id: 626, items: [] },
        victimParty: { characterId: null, corporationId: null, shipTypeId: null },
        finalBlow: null,
      },
    });
    const onOpen = renderPanel({
      ok: true,
      fits: [
        fit('a', 2, {
          killmails: [
            { killmailId: 22, hash: 'b' },
            { killmailId: 11, hash: 'a' },
          ],
        }),
      ],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Killmail' }));
    const dialog = within(screen.getByRole('dialog'));
    await dialog.findByRole('button', { name: 'Open in Fittings' });

    fireEvent.click(dialog.getByRole('button', { name: 'Older loss' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Open in Fittings' }));
    expect(onOpen).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('shows no stepper for a single loss', async () => {
    renderPanel({ ok: true, fits: [fit('a', 1)] });
    fireEvent.click(await screen.findByRole('button', { name: 'Killmail' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByRole('button', { name: 'Older loss' })).toBeNull();
  });

  it('opens from a click anywhere on the card, a module icon included, with a mouse', async () => {
    const onOpen = renderPanel({ ok: true, fits: [fit('a', 5)] });
    const row = (await screen.findByText('5 losses')).closest('li')!;
    fireEvent.click(within(row).getAllByRole('img')[0]);
    expect(onOpen).toHaveBeenCalledTimes(1);
    fireEvent.click(cardOf(row));
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it('under a finger, a tap on a module icon names it instead of opening the card', async () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = (query: string) =>
      ({ ...matchMedia(query), matches: query === '(pointer: coarse)' }) as MediaQueryList;
    try {
      const onOpen = renderPanel({ ok: true, fits: [fit('a', 5)] });
      const row = (await screen.findByText('5 losses')).closest('li')!;
      fireEvent.click(within(row).getAllByRole('img')[0]);
      expect(onOpen).not.toHaveBeenCalled();
      fireEvent.click(cardOf(row));
      expect(onOpen).toHaveBeenCalledTimes(1);
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it('groups icons by rack and names each module', async () => {
    renderPanel({
      ok: true,
      fits: [
        fit('a', 2, {
          parts: {
            hullTypeId: 626,
            modules: [
              { slot: 'high', slotIndex: 0, typeId: 100, state: 'active' },
              { slot: 'high', slotIndex: 1, typeId: 100, state: 'active' },
              { slot: 'medium', slotIndex: 0, typeId: 200, state: 'active' },
              { slot: 'low', slotIndex: 0, typeId: 300, state: 'active' },
            ],
            drones: [],
            cargo: [],
            unresolved: [],
          },
        }),
      ],
    });
    const highs = await screen.findByRole('group', { name: 'High slots' });
    expect(
      await within(highs).findAllByRole('img', { name: 'Heavy Neutron Blaster II' })
    ).toHaveLength(2);
    expect(
      within(screen.getByRole('group', { name: 'Mid slots' })).getByRole('img', {
        name: 'Warp Scrambler II',
      })
    ).toBeTruthy();
    expect(
      within(screen.getByRole('group', { name: 'Low slots' })).getByRole('img', {
        name: 'Damage Control II',
      })
    ).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Rigs' })).toBeNull();
    const initial = highs.querySelector('[aria-hidden]:not(.absolute)')!;
    expect(initial.textContent).toBe('H');
  });

  it('says so, without blocking anything, when zKillboard fails', async () => {
    renderPanel({ ok: false, reason: 'http' });
    expect((await screen.findAllByText(/Couldn't load popular fits/)).length).toBeGreaterThan(0);
  });

  it('shows a spinner while loading', async () => {
    renderPanel(null);
    expect(
      await screen.findByRole('status', { name: 'Loading popular fits from zKillboard…' })
    ).toBeTruthy();
  });

  it('notes when there is nothing to show', async () => {
    renderPanel({ ok: true, fits: [] });
    expect(await screen.findByText('No recent losses of this hull with a full fit.')).toBeTruthy();
  });
});

describe('PopularFitsPanel EVE Workbench guides', () => {
  const getHubPricesMock = vi.fn<PopularFitsSources['hubPrices']>();
  const workbenchFitsMock = vi.fn<PopularFitsSources['workbenchFits']>();

  beforeEach(() => {
    resetWorkbenchCheckCache();
    workbenchFitsMock.mockReset();
    getHubPricesMock.mockReset().mockResolvedValue(new Map());
    useMarketHub.setState({ value: 'jita' });
  });

  const ADDED = Date.now() - 2.5 * 86_400_000;
  function wbFit(id: string, extra: Partial<WorkbenchFit> = {}): WorkbenchFit {
    return {
      id,
      name: `Fit ${id}`,
      authorId: 1,
      authorName: 'Saryna Dach',
      dateAdded: ADDED,
      eft: `[Vexor, Fit ${id}]`,
      ...extra,
    };
  }

  function workbenchSources(
    result: WorkbenchFitsResult | null,
    overrides: Partial<PopularFitsSources> = {}
  ) {
    workbenchFitsMock.mockImplementation(() =>
      result === null ? never<WorkbenchFitsResult>() : Promise.resolve(result)
    );
    return sources({ workbenchFits: workbenchFitsMock, hubPrices: getHubPricesMock, ...overrides });
  }

  function openWorkbench(
    result: WorkbenchFitsResult | null,
    onOpen = vi.fn(),
    overrides: Partial<PopularFitsSources> = {}
  ) {
    render(
      <PopularFitsPanel
        shipTypeId={626}
        hullName="Vexor"
        onOpen={onOpen}
        sources={workbenchSources(result, overrides)}
      />
    );
    return onOpen;
  }

  it('loads both sources at once into one list, and the source filter narrows it', async () => {
    openWorkbench({ ok: true, fits: [wbFit('a')] }, vi.fn(), {
      popularFits: () => Promise.resolve({ ok: true, fits: [fit('x', 5), fit('y', 1)] }),
    });
    expect(workbenchFitsMock).toHaveBeenCalledWith(626);
    const list = await screen.findByRole('list', { name: 'Popular fits' });
    await within(list).findByText('Fit a');
    expect(within(list).getByText('5 losses')).toBeTruthy();
    expect(within(list).getByText('1 loss')).toBeTruthy();
    expect(within(rowOf('Fit a')).getByText('Guide')).toBeTruthy();
    expect(within(rowOf('5 losses')).getByText('Loss')).toBeTruthy();

    const source = screen.getByRole('group', { name: 'Fit source' });
    const all = within(source).getByRole('button', { name: 'All 3' });
    expect(all.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(source).getByRole('button', { name: 'Guides 1' }));
    expect(screen.getByText('Fit a')).toBeTruthy();
    expect(screen.queryByText('5 losses')).toBeNull();
    fireEvent.click(within(source).getByRole('button', { name: 'Seen in losses 2' }));
    expect(screen.getByText('5 losses')).toBeTruthy();
    expect(screen.getByText('1 loss')).toBeTruthy();
    expect(screen.queryByText('Fit a')).toBeNull();
  });

  it("shows each source's status line only while the filter includes it", async () => {
    openWorkbench({ ok: true, fits: [] });
    expect(await screen.findByText('No recent losses of this hull with a full fit.')).toBeTruthy();
    expect(
      await screen.findByText('Nobody has published a fit for this hull on EVE Workbench yet.')
    ).toBeTruthy();
    const source = screen.getByRole('group', { name: 'Fit source' });
    fireEvent.click(within(source).getByRole('button', { name: 'Guides 0' }));
    expect(screen.queryByText('No recent losses of this hull with a full fit.')).toBeNull();
    expect(
      screen.getByText('Nobody has published a fit for this hull on EVE Workbench yet.')
    ).toBeTruthy();
    fireEvent.click(within(source).getByRole('button', { name: 'Seen in losses 0' }));
    expect(screen.getByText('No recent losses of this hull with a full fit.')).toBeTruthy();
    expect(
      screen.queryByText('Nobody has published a fit for this hull on EVE Workbench yet.')
    ).toBeNull();
  });

  it('lists the newest first across both sources, and Most seen by losses', async () => {
    openWorkbench(
      { ok: true, fits: [wbFit('a', { dateAdded: Date.now() - 2 * DAY_MS })] },
      vi.fn(),
      {
        popularFits: () =>
          Promise.resolve({
            ok: true,
            fits: [
              fit('many', 9, { lastSeen: new Date(Date.now() - 5 * DAY_MS).toISOString() }),
              fit('few', 2, { lastSeen: new Date(Date.now() - DAY_MS).toISOString() }),
            ],
          }),
      }
    );
    const list = await screen.findByRole('list', { name: 'Popular fits' });
    await within(list).findByText('Fit a');
    const titles = () =>
      within(list)
        .getAllByRole('listitem')
        .map((item) => within(item).getAllByRole('button')[0].textContent);
    expect(titles()).toEqual(['2 losses', 'Fit a', '9 losses']);
    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: 'Sort' }));
    await user.click(screen.getByRole('option', { name: 'Most seen' }));
    expect(titles()).toEqual(['9 losses', '2 losses', 'Fit a']);
  });

  it('lists fits with name and date created, no author, each name a Load button', async () => {
    openWorkbench({ ok: true, fits: [wbFit('a'), wbFit('b', { name: '', authorName: '' })] });
    expect(await screen.findByText('Fit a')).toBeTruthy();
    expect(screen.getAllByText(/created 2d ago/)).toHaveLength(2);
    expect(screen.queryByText(/Saryna Dach/)).toBeNull();
    expect(screen.getByText('Unnamed fit')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /^eveworkbench\.com/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Unnamed fit' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open' })).toBeNull();
  });

  it('Loads the picked fit from its stored EFT', async () => {
    const onOpen = openWorkbench({
      ok: true,
      fits: [wbFit('a'), wbFit('b', { eft: '[Vexor, Fit b]\nHeavy Neutron Blaster II' })],
    });
    await screen.findByText('Fit b');
    fireEvent.click(openFor('Fit b'));
    await waitFor(() => expect(onOpen).toHaveBeenCalledTimes(1));
    expect(onOpen.mock.calls[0][0]).toMatchObject({
      kind: 'fitting',
      fitting: { name: 'Fit b', shipTypeId: 626, modules: [{ slot: 'high', typeId: 3001 }] },
    });
  });

  it('says so when a fit will not Load', async () => {
    const onOpen = openWorkbench({ ok: true, fits: [wbFit('a', { eft: 'not a fit' })] });
    await screen.findByText('Fit a');
    fireEvent.click(openFor('Fit a'));
    expect((await screen.findByRole('alert')).textContent).toBe("Couldn't load this fit.");
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('tells loading, empty and unreachable apart', async () => {
    openWorkbench(null);
    expect(
      await screen.findByRole('status', { name: 'Loading fits from EVE Workbench…' })
    ).toBeTruthy();
    cleanup();
    openWorkbench({ ok: true, fits: [] });
    expect(
      await screen.findByText('Nobody has published a fit for this hull on EVE Workbench yet.')
    ).toBeTruthy();
    cleanup();
    openWorkbench({ ok: false });
    expect(await screen.findByText(/Couldn't reach the EVE Workbench fit list/)).toBeTruthy();
  });

  it('lists only current fits, never an out-of-date one', async () => {
    openWorkbench({
      ok: true,
      fits: [
        wbFit('a', { eft: '[Vexor, Fit a]\nOld Gun I' }),
        wbFit('b', {
          eft: '[Vexor, Fit b]\nHeavy Neutron Blaster II\nHeavy Neutron Blaster II',
        }),
        wbFit('c', { eft: '[Vexor, Fit c]\nHeavy Neutron Blaster II' }),
      ],
    });
    expect(screen.queryByText(/^Fit a/)).toBeNull();
    expect(await screen.findByText(/^Fit c/)).toBeTruthy();
    expect(screen.queryByText(/^Fit a/)).toBeNull();
    expect(screen.queryByText(/^Fit b/)).toBeNull();
    expect(screen.queryByText(/out-of-date/)).toBeNull();
  });

  it('never calls an item the game still has removed, though the loader cannot read it', async () => {
    openWorkbench({
      ok: true,
      fits: [
        wbFit('a', {
          eft: '[Vexor, Fit a]\nHeavy Neutron Blaster II\n\nFierce Exotic Filament x3',
        }),
      ],
    });
    expect(await screen.findByText(/^Fit a/)).toBeTruthy();
  });

  it("shows a fit's modules by rack, from the out-of-date check's own load", async () => {
    openWorkbench({
      ok: true,
      fits: [wbFit('a', { eft: '[Vexor, Fit a]\nHeavy Neutron Blaster II' }), wbFit('b')],
    });
    const row = (await screen.findByText(/^Fit a/)).closest('li');
    if (row === null) throw new Error('no row');
    const highs = within(row).getByRole('group', { name: 'High slots' });
    expect(
      await within(highs).findByRole('img', { name: 'Heavy Neutron Blaster II' })
    ).toBeTruthy();
    expect(within(row).queryByRole('group', { name: 'Mid slots' })).toBeNull();
    const bare = screen.getByText(/^Fit b/).closest('li');
    if (bare === null) throw new Error('no row');
    expect(within(bare).queryByRole('group')).toBeNull();
  });

  it('says so when every fit for the hull is out of date, rather than looking empty', async () => {
    openWorkbench({ ok: true, fits: [wbFit('a', { eft: '[Vexor, Fit a]\nOld Gun I' })] });
    expect(
      await screen.findByText(
        "This hull's only EVE Workbench fit is out of date with today's game."
      )
    ).toBeTruthy();
    expect(screen.queryByText(/^Fit a/)).toBeNull();
  });

  function sellPrices(entries: Record<number, number | null>) {
    return new Map(
      Object.entries(entries).map(([typeId, sellMin]) => [
        Number(typeId),
        { sellMin, buyMax: null, sellVolume: 0, buyVolume: 0 },
      ])
    );
  }

  function rowOf(name: string) {
    const row = screen.getByText(name).closest('li');
    if (row === null) throw new Error('no row');
    return row;
  }

  const openFor = (name: string) => within(rowOf(name)).getByRole('button', { name });

  const PRICED_FITS = [
    wbFit('a', { eft: '[Vexor, Fit a]\nHeavy Neutron Blaster II' }),
    wbFit('b', { eft: '[Vexor, Fit b]' }),
  ];

  it("prices each fit at the Default Trade Hub, with one price lookup for the hull's fits", async () => {
    getHubPricesMock.mockResolvedValue(sellPrices({ 626: 200_000_000, 3001: 45_000_000 }));
    openWorkbench({ ok: true, fits: PRICED_FITS });
    await screen.findByText('245M');
    priceBeside(within(rowOf('Fit a')), '245M', '');
    priceBeside(within(rowOf('Fit b')), '200M', '');
    expect(getHubPricesMock).toHaveBeenCalledTimes(1);
    expect(getHubPricesMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'jita' }),
      [626, 3001]
    );
  });

  it('marks a total partial when an item has no sell order, rather than pricing it at 0', async () => {
    getHubPricesMock.mockResolvedValue(sellPrices({ 626: 200_000_000, 3001: null }));
    openWorkbench({ ok: true, fits: PRICED_FITS });
    const row = await waitFor(() => rowOf('Fit a'));
    await within(row).findByText('200M');
    priceBeside(within(row), '200M', '≥ ');
    expect(within(row).getByText('1 item has no sell order at Jita')).toBeTruthy();
    expect(within(rowOf('Fit b')).getByText(/created 2d ago/)).toBeTruthy();
    priceBeside(within(rowOf('Fit b')), '200M', '');
  });

  it('shows no price, and no error, when prices cannot load', async () => {
    getHubPricesMock.mockRejectedValue(new Error('offline'));
    openWorkbench({ ok: true, fits: PRICED_FITS });
    await screen.findByText(/^Fit a/);
    await waitFor(() => expect(getHubPricesMock).toHaveBeenCalled());
    expect(screen.queryByText(/ISK/)).toBeNull();
    expect(screen.queryByText(/^Prices:/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows no price for a fit with nothing for sale at the hub', async () => {
    getHubPricesMock.mockResolvedValue(sellPrices({ 626: null, 3001: null }));
    openWorkbench({ ok: true, fits: PRICED_FITS });
    await screen.findByText(/^Fit a/);
    await waitFor(() => expect(getHubPricesMock).toHaveBeenCalled());
    expect(screen.queryByText(/ISK/)).toBeNull();
  });

  it('never prices an out-of-date fit, since it is never listed', async () => {
    getHubPricesMock.mockResolvedValue(sellPrices({ 3001: 45_000_000 }));
    openWorkbench({
      ok: true,
      fits: [wbFit('a', { eft: '[Vexor, Fit a]\nOld Gun I\nHeavy Neutron Blaster II' })],
    });
    await screen.findByText(/out of date with today's game/);
    expect(screen.queryByText(/Pricing fits|Prices:/)).toBeNull();
    expect(getHubPricesMock).not.toHaveBeenCalled();
  });

  it('never says prices are on their way when no fit loaded anything to price', async () => {
    openWorkbench({ ok: true, fits: [wbFit('a', { eft: '[Gone Hull, Fit a]' })] });
    await screen.findByText(/out of date with today's game/);
    expect(screen.queryByText(/Pricing fits/)).toBeNull();
    expect(getHubPricesMock).not.toHaveBeenCalled();
  });

  it('re-prices the rows when the Default Trade Hub changes', async () => {
    getHubPricesMock.mockImplementation((hub: { id: string }) =>
      Promise.resolve(
        hub.id === 'amarr'
          ? sellPrices({ 626: 250_000_000, 3001: 50_000_000 })
          : sellPrices({ 626: 200_000_000, 3001: 45_000_000 })
      )
    );
    openWorkbench({ ok: true, fits: PRICED_FITS });
    await screen.findByText('245M');
    priceBeside(screen, '245M', '');
    act(() => useMarketHub.setState({ value: 'amarr' }));
    await within(rowOf('Fit a')).findByText('300M');
    priceBeside(within(rowOf('Fit a')), '300M', '');
    expect(getHubPricesMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'amarr' }),
      [626, 3001]
    );
  });

  describe('Seen on zKillboard', () => {
    const SEEN: PopularFitsResult = {
      ok: true,
      fits: [
        fit('3001', 4, {
          parts: {
            hullTypeId: 626,
            modules: [{ slot: 'high', slotIndex: 0, typeId: 3001, state: 'active' }],
            drones: [],
            cargo: [],
            unresolved: [],
          },
        }),
      ],
    };
    const popularFits = () => Promise.resolve(SEEN);

    it('badges only the Workbench fits seen on zKillboard', async () => {
      openWorkbench(
        {
          ok: true,
          fits: [wbFit('a'), wbFit('b', { eft: '[Vexor, Fit b]\nHeavy Neutron Blaster II' })],
        },
        vi.fn(),
        { popularFits }
      );
      expect(
        await within(await waitFor(() => rowOf('Fit b'))).findByText(
          'Seen on zKillboard: 4 recent losses'
        )
      ).toBeTruthy();
      expect(rowOf('Fit a').textContent).not.toMatch(/Seen on zKillboard/);
    });

    it('still badges a fit carrying an item the game has but the loader cannot read (#2536)', async () => {
      openWorkbench(
        {
          ok: true,
          fits: [
            wbFit('a', {
              eft: '[Vexor, Fit a]\nHeavy Neutron Blaster II\n\n\nFierce Exotic Filament x3',
            }),
          ],
        },
        vi.fn(),
        { popularFits }
      );
      expect(
        await within(await waitFor(() => rowOf('Fit a'))).findByText(
          'Seen on zKillboard: 4 recent losses'
        )
      ).toBeTruthy();
    });

    it('badges nothing, and warns of nothing, when zKillboard is unreachable', async () => {
      const unreachable = vi.fn(() =>
        Promise.resolve<PopularFitsResult>({ ok: false, reason: 'http' })
      );
      openWorkbench(
        { ok: true, fits: [wbFit('a', { eft: '[Vexor, Fit a]\nHeavy Neutron Blaster II' })] },
        vi.fn(),
        { popularFits: unreachable }
      );
      await screen.findByText(/^Fit a/);
      await waitFor(() => expect(unreachable).toHaveBeenCalledWith(626));
      expect(screen.queryByText(/Seen on zKillboard/)).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });

  describe('a long list', () => {
    const MANY = Array.from({ length: 80 }, (_, i) => wbFit(String(i + 1)));
    const loadButtons = () => screen.queryAllByText(/^Fit \d+$/);

    it('mounts only the rows in view, each telling its place in the whole list', async () => {
      openWorkbench({ ok: true, fits: MANY });
      await screen.findByText('Fit 1');
      expect(loadButtons().length).toBeGreaterThan(0);
      expect(loadButtons().length).toBeLessThan(40);
      const first = rowOf('Fit 1');
      expect(first.getAttribute('aria-posinset')).toBe('1');
      expect(first.getAttribute('aria-setsize')).toBe('80');
      expect(first.parentElement).toBe(screen.getByRole('list', { name: 'Popular fits' }));
      expect(screen.queryByText('Fit 80')).toBeNull();
    });

    it('reaches the last fit by scrolling the capped box', async () => {
      openWorkbench({ ok: true, fits: MANY });
      await screen.findByText('Fit 1');
      const box = document.querySelector<HTMLElement>('[data-virtual-scroll-root]')!;
      box.scrollTop = 1_000_000;
      fireEvent.scroll(box);
      expect(await screen.findByText(/^Fit 80/)).toBeTruthy();
      expect(rowOf('Fit 80').getAttribute('aria-posinset')).toBe('80');
      expect(screen.queryByText('Fit 1')).toBeNull();
    });

    it('uncapped, windows against the host that scrolls it', async () => {
      render(
        <div data-virtual-scroll-root style={{ overflowY: 'auto' }}>
          <PopularFitsPanel
            shipTypeId={626}
            hullName="Vexor"
            onOpen={vi.fn()}
            capped={false}
            sources={workbenchSources({ ok: true, fits: MANY })}
          />
        </div>
      );
      await screen.findByText('Fit 1');
      expect(document.querySelectorAll('[data-virtual-scroll-root]')).toHaveLength(1);
      expect(loadButtons().length).toBeLessThan(40);
      const host = document.querySelector<HTMLElement>('[data-virtual-scroll-root]')!;
      host.scrollTop = 1_000_000;
      fireEvent.scroll(host);
      expect(await screen.findByText(/^Fit 80/)).toBeTruthy();
    });

    it('uncapped with nothing but the page to scroll, lists every fit', async () => {
      render(
        <PopularFitsPanel
          shipTypeId={626}
          hullName="Vexor"
          onOpen={vi.fn()}
          capped={false}
          sources={workbenchSources({ ok: true, fits: MANY })}
        />
      );
      await screen.findByText(/^Fit 80/);
      expect(loadButtons()).toHaveLength(80);
    });
  });
});

describe('Popular fits can-fly verdicts', () => {
  beforeEach(() => {
    resetWorkbenchCheckCache();
    useMarketHub.setState({ value: 'jita' });
  });
  afterEach(() => {
    useActiveCharacter.setState({ activeCharacterId: null });
    useCloneStates.setState({ value: {} });
    planData.catalog = null;
    planData.trained = new Map();
  });

  const renderInRouter = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

  const renderWith = (overrides: Partial<PopularFitsSources>, onOpen = vi.fn()) => {
    renderInRouter(
      <PopularFitsPanel
        shipTypeId={626}
        hullName="Vexor"
        onOpen={onOpen}
        sources={sources({
          popularFits: () => Promise.resolve({ ok: true, fits: [fit('a', 12)] }),
          ...overrides,
        })}
      />
    );
    return onOpen;
  };

  it('says where the fits come from', () => {
    renderWith({});
    expect(screen.getByRole('heading', { name: 'Start from a proven fit' })).toBeTruthy();
    expect(screen.getByText('Click a fit to open it in the editor.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Where these fits come from' })).toBeTruthy();
  });

  it('offers Can fly now only with a Character', async () => {
    renderWith({});
    await screen.findByText('12 losses');
    expect(screen.queryByRole('checkbox', { name: /Can fly now/ })).toBeNull();
  });

  it('offers no Least training sort with no Character', async () => {
    renderWith({});
    await screen.findByText('12 losses');
    await userEvent.click(screen.getByRole('combobox', { name: 'Sort' }));
    expect(screen.getAllByRole('option').map((o) => o.textContent?.replace('✓', ''))).not.toContain(
      'Least training'
    );
  });

  it('shows no verdict with no Character', async () => {
    renderWith({});
    await screen.findByText('12 losses');
    expect(screen.queryByTestId('popular-fit-verdict')).toBeNull();
  });

  it('ends a fit the Character can fly with Can fly', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    renderWith({});
    const row = (await screen.findByText('12 losses')).closest('li')!;
    expect((await within(row).findByTestId('popular-fit-verdict')).textContent).toBe('Can fly');
  });

  it('counts the missing skills across hull, modules and drones, Omega only for an Alpha', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    useCloneStates.setState({ value: { 7: 'alpha' } });
    renderWith({ skillLevels: () => Promise.resolve(new Map([[CRUISERS, 1]])) });
    const row = (await screen.findByText('12 losses')).closest('li')!;
    expect((await within(row).findByTestId('popular-fit-verdict')).textContent).toBe(
      'Missing 2 skills · Omega only'
    );
  });

  it('counts the missing skills and tints the modules the pilot cannot use', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    renderWith({ skillLevels: () => Promise.resolve(new Map([[CRUISERS, 1]])) });
    const row = (await screen.findByText('12 losses')).closest('li')!;
    expect((await within(row).findByTestId('popular-fit-verdict')).textContent).toBe(
      'Missing 2 skills'
    );
    const gun = within(row).getByRole('img', {
      name: 'Heavy Neutron Blaster II\nCan’t use: missing skills',
    });
    expect(gun.hasAttribute('data-cant-use')).toBe(true);
  });

  it('tints no module the pilot can use', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    renderWith({});
    const row = (await screen.findByText('12 losses')).closest('li')!;
    await within(row).findByTestId('popular-fit-verdict');
    expect(row.querySelector('[data-cant-use]')).toBeNull();
  });

  it("shows no verdict when the pilot's skills could not be read", async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    const skills = deferred<never>();
    renderWith({ skillLevels: () => skills.promise });
    await screen.findByText('12 losses');
    await act(async () => skills.reject(new Error('skills unknown')));
    expect(screen.queryByTestId('popular-fit-verdict')).toBeNull();
  });

  it('never reads a fit with an unreadable type as flyable', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    const partial = new Map(REQUIREMENTS);
    partial.delete(500);
    renderWith({ requirements: () => Promise.resolve(partial) });
    const row = (await screen.findByText('12 losses')).closest('li')!;
    expect((await within(row).findByTestId('popular-fit-verdict')).textContent).toBe(
      'Skills unknown'
    );
  });

  it('gives each EVE Workbench fit its verdict too', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    const workbenchFit: WorkbenchFit = {
      id: 'w',
      name: 'Rail Vexor',
      authorId: 1,
      authorName: 'Saryna Dach',
      dateAdded: Date.now(),
      eft: '[Vexor, Rail Vexor]\nHeavy Neutron Blaster II',
    };
    renderWith({
      workbenchFits: () => Promise.resolve({ ok: true, fits: [workbenchFit] }),
      skillLevels: () => Promise.resolve(new Map([[CRUISERS, 1]])),
    });
    const row = (await screen.findByText('Rail Vexor')).closest('li')!;
    expect((await within(row).findByTestId('popular-fit-verdict')).textContent).toBe(
      'Missing 1 skill'
    );
  });

  it('opens the missing skills under the row from the verdict, without opening the fit', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    planData.catalog = SKILL_CATALOG;
    planData.trained = new Map([[CRUISERS, { level: 1, sp: 250 }]]);
    const onOpen = renderWith({ skillLevels: () => Promise.resolve(new Map([[CRUISERS, 1]])) });
    const row = (await screen.findByText('12 losses')).closest('li')!;
    const verdict = await within(row).findByRole('button', { name: /^2 skills · / });
    expect(verdict.getAttribute('aria-expanded')).toBe('false');
    expect(within(row).queryByRole('link', { name: 'Gunnery' })).toBeNull();

    fireEvent.click(verdict);
    expect(onOpen).not.toHaveBeenCalled();
    expect(verdict.getAttribute('aria-expanded')).toBe('true');
    expect(within(row).getByRole('link', { name: 'Gunnery' })).toBeTruthy();
    expect(within(row).getByRole('link', { name: 'Drones' })).toBeTruthy();

    fireEvent.click(verdict);
    expect(verdict.getAttribute('aria-expanded')).toBe('false');
    expect(within(row).queryByRole('link', { name: 'Gunnery' })).toBeNull();
  });

  describe('Can fly now', () => {
    const FITS: PopularFitsResult = {
      ok: true,
      fits: [
        fit('a', 12),
        fit('b', 3, {
          parts: {
            hullTypeId: 626,
            modules: [{ slot: 'high', slotIndex: 0, typeId: 900, state: 'active' }],
            drones: [{ typeId: 500, quantity: 5, state: 'online' }],
            cargo: [],
            unresolved: [],
          },
        }),
      ],
    };

    it('keeps only the fits the Character can fly, with the count', async () => {
      useActiveCharacter.setState({ activeCharacterId: 7 });
      renderWith({
        popularFits: () => Promise.resolve(FITS),
        skillLevels: () =>
          Promise.resolve(
            new Map([
              [CRUISERS, 1],
              [DRONES, 1],
            ])
          ),
      });
      const flyNow = await screen.findByRole('checkbox', { name: /^Can fly now/ });
      await waitFor(() => expect(flyNow.closest('label')!.textContent).toBe('Can fly now1/2'));
      expect(screen.getByText('12 losses')).toBeTruthy();
      fireEvent.click(flyNow);
      expect(screen.getByText('3 losses')).toBeTruthy();
      expect(screen.queryByText('12 losses')).toBeNull();
    });

    it('says so when the Character can fly none, and Show all fits brings them back', async () => {
      useActiveCharacter.setState({ activeCharacterId: 7 });
      renderWith({
        popularFits: () => Promise.resolve(FITS),
        skillLevels: () => Promise.resolve(new Map([[CRUISERS, 1]])),
      });
      const flyNow = await screen.findByRole('checkbox', { name: /^Can fly now/ });
      await waitFor(() => expect(flyNow.closest('label')!.textContent).toBe('Can fly now0/2'));
      fireEvent.click(flyNow);
      expect(screen.getByText("You can't fly any of these 2 fits yet.")).toBeTruthy();
      expect(screen.queryByRole('list', { name: 'Popular fits' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Show the closest' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Show all fits' }));
      expect(screen.getByText('12 losses')).toBeTruthy();
      expect(screen.getByText('3 losses')).toBeTruthy();
      expect((flyNow as HTMLInputElement).checked).toBe(false);
    });

    it('names the closest fit, and Show the closest opens its missing skills', async () => {
      useActiveCharacter.setState({ activeCharacterId: 7 });
      planData.catalog = SKILL_CATALOG;
      planData.trained = new Map([[CRUISERS, { level: 1, sp: 250 }]]);
      renderWith({
        popularFits: () => Promise.resolve(FITS),
        skillLevels: () => Promise.resolve(new Map([[CRUISERS, 1]])),
      });
      const flyNow = await screen.findByRole('checkbox', { name: /^Can fly now/ });
      await waitFor(() => expect(flyNow.closest('label')!.textContent).toBe('Can fly now0/2'));
      fireEvent.click(flyNow);
      expect(screen.getByText(/^Closest: the fit seen in 3 losses, /)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Show the closest' }));
      expect(screen.getByRole('combobox', { name: 'Sort' }).textContent).toBe('Least training');
      const row = screen.getByText('3 losses').closest('li')!;
      expect(within(row).getByRole('button', { expanded: true })).toBeTruthy();
      expect(within(row).getByRole('link', { name: 'Drones' })).toBeTruthy();
    });
  });
});
