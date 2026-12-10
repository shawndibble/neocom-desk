import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { encodeFittingShare } from '@/engine/fittings/fittingShare';
import { fittingToShareInput } from '@/engine/fittings/shareMapper';
import {
  addModule,
  droneGroups,
  removeModule,
  setDroneCounts,
} from '@/engine/fittings/fittingEdit';
import type { LoadedFitting } from '@/engine/fittings/load';
import type { Fitting, FittingStats } from '@/engine/fittings/types';
import { CONTRACT_FITTING_ORIGIN, readFittingOrigin } from './fittingRoutes';
import { useFittingWorkspace } from './useFittingWorkspace';

const TYPES: Record<string, { name: string; groupID: number; volume: number }> = {
  '587': { name: 'Rifter', groupID: 25, volume: 0 },
  '2454': { name: 'Hobgoblin I', groupID: 87, volume: 5 },
};
vi.mock('@/sde/loadSde', () => ({
  loadTypes: async () => TYPES,
  typeName: async (typeId: number) => TYPES[String(typeId)]?.name ?? `Type ${typeId}`,
  loadSkills: async () => [],
  loadFittingSlots: async () => ({ '2454': 'drone' }),
}));
vi.mock('@/sync', () => ({ scheduleSync: vi.fn(), markFittingDeleted: vi.fn() }));
vi.mock('./fittingPrice', () => ({ loadFittingPrice: async () => null }));
const statsGate = vi.hoisted(() => ({ wait: Promise.resolve() as Promise<void> }));
vi.mock('./dogmaFittingEngine', () => ({
  readyDogmaEngine: () => null,
  subscribeDogmaEngine: () => () => {},
  computeFittingStats: async (fitting: Fitting) => {
    await statsGate.wait;
    return {
      droneBandwidthTotal: 20,
      maxActiveDrones: 5,
      droneBandwidthByType: { 2454: 5 },
      modules: fitting.modules.map(() => ({
        state: 'online',
        maxState: 'online',
        chargeGroupIds: [],
      })),
    } as unknown as FittingStats;
  },
}));

const RIFTER: Fitting = {
  name: 'Rifter',
  shipTypeId: 587,
  modules: [{ slot: 'high', slotIndex: 0, typeId: 2889, state: 'active' }],
  drones: [{ typeId: 2454, quantity: 1, state: 'online' }],
  cargo: [],
};

async function renderAt(fitting: Fitting, state?: unknown) {
  const encoded = await encodeFittingShare(fittingToShareInput(fitting));
  if (!encoded.ok) throw new Error('encode failed');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter
      initialEntries={[{ pathname: '/ships/fittings', search: `?f=${encoded.payload}`, state }]}
    >
      {children}
    </MemoryRouter>
  );
  const view = renderHook(
    () => ({
      workspace: useFittingWorkspace(),
      location: useLocation(),
      navigationType: useNavigationType(),
      navigate: useNavigate(),
    }),
    { wrapper }
  );
  await waitFor(() => expect(view.result.current.workspace.fitting).not.toBeNull());
  return view;
}

describe('useFittingWorkspace editing', () => {
  it('applies an edit at once and pushes the new code, so Back returns to the previous Fitting', async () => {
    const view = await renderAt(RIFTER);
    const before = view.result.current.location.search;

    act(() => view.result.current.workspace.edit((f) => addModule(f, 'medium', 0, 438)));
    expect(view.result.current.workspace.fitting?.modules).toHaveLength(2);
    await waitFor(() => expect(view.result.current.location.search).not.toBe(before));
    expect(view.result.current.navigationType).toBe('PUSH');

    act(() => view.result.current.navigate(-1));
    await waitFor(() => expect(view.result.current.location.search).toBe(before));
    await waitFor(() => expect(view.result.current.workspace.fitting?.modules).toHaveLength(1));
  });

  it("keeps the Fitting's origin across its own edits and drops it for another Fitting", async () => {
    const view = await renderAt(RIFTER, CONTRACT_FITTING_ORIGIN);
    const before = view.result.current.location.search;

    act(() => view.result.current.workspace.edit((f) => addModule(f, 'medium', 0, 438)));
    await waitFor(() => expect(view.result.current.location.search).not.toBe(before));
    expect(readFittingOrigin(view.result.current.location.state)).toBe('contract');

    const edited = view.result.current.location.search;
    await act(() =>
      view.result.current.workspace.openFitting({ ...RIFTER, name: 'Another', modules: [] })
    );
    await waitFor(() => expect(view.result.current.location.search).not.toBe(edited));
    expect(readFittingOrigin(view.result.current.location.state)).toBeNull();
  });

  it('applies two fast edits on top of each other, not both on the rendered Fitting', async () => {
    const view = await renderAt(RIFTER);

    act(() => {
      view.result.current.workspace.edit((f) => addModule(f, 'medium', 0, 438));
      view.result.current.workspace.edit((f) => removeModule(f, 'high', 0));
    });

    await waitFor(() => expect(view.result.current.navigationType).toBe('PUSH'));
    expect(view.result.current.workspace.fitting?.modules).toEqual([
      { slot: 'medium', slotIndex: 0, typeId: 438, state: 'active' },
    ]);
  });

  it('coalesces repeats of one control into a single history entry', async () => {
    const view = await renderAt(RIFTER);
    const counts = [2, 3, 4];

    for (const inBay of counts) {
      const before = view.result.current.location.search;
      act(() =>
        view.result.current.workspace.edit(
          (f) => setDroneCounts(f, 2454, { inSpace: 0, inBay }),
          'drone-bay-2454'
        )
      );
      await waitFor(() => expect(view.result.current.location.search).not.toBe(before));
    }
    expect(view.result.current.navigationType).toBe('REPLACE');

    act(() => view.result.current.navigate(-1));
    await waitFor(() =>
      expect(view.result.current.workspace.fitting?.drones).toEqual(RIFTER.drones)
    );
  });

  it('still pushes when a run of one control starts faster than its first write lands', async () => {
    const view = await renderAt(RIFTER);
    const before = view.result.current.location.search;

    act(() => {
      for (const inBay of [2, 3])
        view.result.current.workspace.edit(
          (f) => setDroneCounts(f, 2454, { inSpace: 0, inBay }),
          'drone-bay-2454'
        );
    });
    await waitFor(() => expect(view.result.current.location.search).not.toBe(before));
    expect(view.result.current.navigationType).toBe('PUSH');

    act(() => view.result.current.navigate(-1));
    await waitFor(() => expect(view.result.current.location.search).toBe(before));
  });
});

describe('useFittingWorkspace — the editor has its own path', () => {
  function renderAtStart() {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={['/ships/fittings']}>{children}</MemoryRouter>
    );
    return renderHook(
      () => ({
        workspace: useFittingWorkspace(),
        location: useLocation(),
        navigationType: useNavigationType(),
        navigate: useNavigate(),
      }),
      { wrapper }
    );
  }
  const NAKED: Fitting = { ...RIFTER, drones: [] };
  const inGame: LoadedFitting = {
    kind: 'fitting',
    source: 'in-game',
    fitting: NAKED,
    unresolved: [],
  };

  it('opening a Fitting from the Start screen pushes /ships/fittings/edit, so Back returns to the library', async () => {
    const view = renderAtStart();
    expect(view.result.current.workspace.fitting).toBeNull();

    await act(() => view.result.current.workspace.openLoaded(inGame));
    await waitFor(() => expect(view.result.current.workspace.fitting).not.toBeNull());
    expect(view.result.current.location.pathname).toBe('/ships/fittings/edit');
    expect(view.result.current.location.search).toMatch(/^\?f=/);
    expect(view.result.current.navigationType).toBe('PUSH');

    act(() => view.result.current.navigate(-1));
    await waitFor(() => expect(view.result.current.location.pathname).toBe('/ships/fittings'));
    await waitFor(() => expect(view.result.current.workspace.fitting).toBeNull());
  });

  it('a Load that replaces its entry overwrites the landing, so one Back leaves Fittings', async () => {
    const view = renderAtStart();
    await act(() =>
      view.result.current.workspace.loadFromInput('[Rifter, Pasted]', { replaceEntry: true })
    );
    await waitFor(() => expect(view.result.current.location.pathname).toBe('/ships/fittings/edit'));
    expect(view.result.current.navigationType).toBe('REPLACE');
  });

  it('opening a saved Fitting lands on /ships/fittings/edit too', async () => {
    const encoded = await encodeFittingShare(fittingToShareInput(NAKED));
    if (!encoded.ok) throw new Error('encode failed');
    const view = renderAtStart();
    act(() =>
      view.result.current.workspace.openSaved({ id: 'r1', name: 'Kite', code: encoded.payload })
    );
    await waitFor(() => expect(view.result.current.location.pathname).toBe('/ships/fittings/edit'));
    expect(view.result.current.navigationType).toBe('PUSH');
  });

  it('re-opening the Fitting already open adds no history entry', async () => {
    const view = renderAtStart();
    await act(() => view.result.current.workspace.openLoaded(inGame));
    await waitFor(() => expect(view.result.current.workspace.fitting).not.toBeNull());
    const url = view.result.current.location.search;

    await act(() => view.result.current.workspace.openLoaded(inGame));
    expect(view.result.current.location.search).toBe(url);
    act(() => view.result.current.navigate(-1));
    await waitFor(() => expect(view.result.current.location.pathname).toBe('/ships/fittings'));
  });
});

describe('useFittingWorkspace Undo and Redo', () => {
  type View = Awaited<ReturnType<typeof renderAt>>;
  const moduleCount = (view: View) => view.result.current.workspace.fitting?.modules.length;

  async function editAndLand(view: View, slotIndex: number) {
    const before = view.result.current.location.search;
    act(() => view.result.current.workspace.edit((f) => addModule(f, 'medium', slotIndex, 438)));
    await waitFor(() => expect(view.result.current.location.search).not.toBe(before));
  }

  it('offers neither on a freshly opened Fitting, and Undo there stays in the editor', async () => {
    const view = await renderAt(RIFTER);
    const before = view.result.current.location;
    expect(view.result.current.workspace.canUndo).toBe(false);
    expect(view.result.current.workspace.canRedo).toBe(false);

    act(() => view.result.current.workspace.undo());
    act(() => view.result.current.workspace.redo());
    expect(view.result.current.location.pathname).toBe(before.pathname);
    expect(view.result.current.location.search).toBe(before.search);
  });

  it('Undo twice returns two module changes to the start, and Redo twice restores both', async () => {
    const view = await renderAt(RIFTER);
    await editAndLand(view, 0);
    await editAndLand(view, 1);
    expect(moduleCount(view)).toBe(3);
    expect(view.result.current.workspace.canUndo).toBe(true);
    expect(view.result.current.workspace.canRedo).toBe(false);

    act(() => view.result.current.workspace.undo());
    await waitFor(() => expect(moduleCount(view)).toBe(2));
    expect(view.result.current.workspace.canRedo).toBe(true);
    act(() => view.result.current.workspace.undo());
    await waitFor(() => expect(moduleCount(view)).toBe(1));
    expect(view.result.current.workspace.fitting?.modules).toEqual(RIFTER.modules);
    expect(view.result.current.workspace.canUndo).toBe(false);

    act(() => view.result.current.workspace.redo());
    await waitFor(() => expect(moduleCount(view)).toBe(2));
    act(() => view.result.current.workspace.redo());
    await waitFor(() => expect(moduleCount(view)).toBe(3));
    expect(view.result.current.workspace.canRedo).toBe(false);
    expect(view.result.current.workspace.canUndo).toBe(true);
  });

  it('a fit edit made after an Undo drops the Redo steps', async () => {
    const view = await renderAt(RIFTER);
    await editAndLand(view, 0);
    act(() => view.result.current.workspace.undo());
    await waitFor(() => expect(view.result.current.workspace.canRedo).toBe(true));

    await editAndLand(view, 1);
    expect(view.result.current.workspace.canRedo).toBe(false);
    expect(view.result.current.workspace.canUndo).toBe(true);
  });

  it("stays in step with the browser's Back and Forward", async () => {
    const view = await renderAt(RIFTER);
    await editAndLand(view, 0);

    act(() => view.result.current.navigate(-1));
    await waitFor(() => expect(moduleCount(view)).toBe(1));
    expect(view.result.current.workspace.canUndo).toBe(false);
    expect(view.result.current.workspace.canRedo).toBe(true);

    act(() => view.result.current.navigate(1));
    await waitFor(() => expect(moduleCount(view)).toBe(2));
    expect(view.result.current.workspace.canUndo).toBe(true);
    expect(view.result.current.workspace.canRedo).toBe(false);
  });

  it('a newly opened Fitting starts its own history: Undo never steps back into the last one', async () => {
    const view = await renderAt(RIFTER);
    await editAndLand(view, 0);
    await act(() => view.result.current.workspace.openFitting({ ...RIFTER, modules: [] }));
    await waitFor(() => expect(moduleCount(view)).toBe(0));
    expect(view.result.current.workspace.canUndo).toBe(false);
    expect(view.result.current.workspace.canRedo).toBe(false);
  });

  it('leaves the name alone, since renaming is not a fit edit', async () => {
    const view = await renderAt(RIFTER);
    await editAndLand(view, 0);
    act(() => view.result.current.workspace.rename('Brawler'));

    act(() => view.result.current.workspace.undo());
    await waitFor(() => expect(moduleCount(view)).toBe(1));
    expect(view.result.current.workspace.fitting?.name).toBe('Brawler');
  });

  it('keeps the saved record across an Undo, so Save still updates it', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    await db.fittings.clear();
    const view = await renderAt(RIFTER);
    await act(() => view.result.current.workspace.save());
    const savedId = view.result.current.workspace.savedId;
    expect(savedId).not.toBeNull();
    await editAndLand(view, 0);

    act(() => view.result.current.workspace.undo());
    await waitFor(() => expect(moduleCount(view)).toBe(1));
    expect(view.result.current.workspace.savedId).toBe(savedId);
  });

  it('steps over an entry that shows the same fit (an opened dialog), so one Undo changes the fit', async () => {
    const view = await renderAt(RIFTER);
    await editAndLand(view, 0);
    const { pathname, search, state } = view.result.current.location;
    act(() => view.result.current.navigate(`${pathname}${search}&implants=1`, { state }));
    await waitFor(() => expect(view.result.current.location.search).toContain('implants=1'));
    expect(view.result.current.workspace.canUndo).toBe(true);

    act(() => view.result.current.workspace.undo());
    await waitFor(() => expect(moduleCount(view)).toBe(1));
    expect(view.result.current.workspace.canUndo).toBe(false);
  });
});

describe('useFittingWorkspace saving (My Fittings)', () => {
  beforeEach(async () => {
    await db.fittings.clear();
    useActiveCharacter.setState({ activeCharacterId: 7 });
  });

  it('never writes an unsaved edit to Dexie', async () => {
    const view = await renderAt(RIFTER);
    act(() => view.result.current.workspace.edit((f) => addModule(f, 'medium', 0, 438)));
    await waitFor(() => expect(view.result.current.navigationType).toBe('PUSH'));
    expect(await db.fittings.count()).toBe(0);
  });

  it('save stores the current code once, then updates the same record', async () => {
    const view = await renderAt(RIFTER);
    await act(() => view.result.current.workspace.save());
    expect(await db.fittings.count()).toBe(1);
    const first = (await db.fittings.toArray())[0]!;
    expect(first).toMatchObject({ characterId: 7, name: 'Rifter' });

    act(() => view.result.current.workspace.edit((f) => addModule(f, 'medium', 0, 438)));
    await act(() => view.result.current.workspace.save());
    const rows = await db.fittings.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe(first.id);
    expect(rows[0]!.code).not.toBe(first.code);
  });

  it('cannot save without a Character', async () => {
    useActiveCharacter.setState({ activeCharacterId: null });
    const view = await renderAt(RIFTER);
    expect(view.result.current.workspace.canSave).toBe(false);
  });

  it('opens a saved Fitting under its saved name and keeps its record for the next save', async () => {
    const view = await renderAt(RIFTER);
    const encoded = await encodeFittingShare(
      fittingToShareInput(addModule(RIFTER, 'medium', 0, 438))
    );
    if (!encoded.ok) throw new Error('encode failed');
    act(() =>
      view.result.current.workspace.openSaved({ id: 'r1', name: 'My kite', code: encoded.payload })
    );
    await waitFor(() => expect(view.result.current.workspace.fitting?.name).toBe('My kite'));
    expect(view.result.current.workspace.savedId).toBe('r1');
  });

  it('opens a bare share code from the library under its name, with no saved record', async () => {
    const view = await renderAt(RIFTER);
    const encoded = await encodeFittingShare(
      fittingToShareInput(addModule(RIFTER, 'medium', 0, 438))
    );
    if (!encoded.ok) throw new Error('encode failed');
    act(() =>
      view.result.current.workspace.openCode({ name: 'Bob’s kite', code: encoded.payload })
    );
    await waitFor(() => expect(view.result.current.workspace.fitting?.name).toBe('Bob’s kite'));
    expect(view.result.current.workspace.savedId).toBeNull();
  });

  it('opening an In-game Fitting clears the previous saved id, so Save creates a new record rather than overwriting it (issue #1539)', async () => {
    const view = await renderAt(RIFTER);
    const encoded = await encodeFittingShare(
      fittingToShareInput(addModule(RIFTER, 'medium', 0, 438))
    );
    if (!encoded.ok) throw new Error('encode failed');
    act(() =>
      view.result.current.workspace.openSaved({ id: 'r1', name: 'My kite', code: encoded.payload })
    );
    await waitFor(() => expect(view.result.current.workspace.savedId).toBe('r1'));

    await act(() =>
      view.result.current.workspace.openLoaded({
        kind: 'fitting',
        source: 'in-game',
        fitting: RIFTER,
        unresolved: [],
      })
    );
    await waitFor(() => expect(view.result.current.workspace.fitting?.name).toBe(RIFTER.name));
    expect(view.result.current.workspace.savedId).toBeNull();
  });

  it('saveAsNew stores a second record and leaves the one the Fitting was opened from untouched (#1747)', async () => {
    const view = await renderAt(RIFTER);
    await act(() => view.result.current.workspace.save());
    const [original] = await db.fittings.toArray();
    const originalCode = original!.code;

    act(() => view.result.current.workspace.edit((f) => addModule(f, 'medium', 0, 438)));
    await waitFor(() => expect(view.result.current.navigationType).toBe('PUSH'));

    await act(() => view.result.current.workspace.saveAsNew('Rifter copy'));

    const rows = await db.fittings.toArray();
    expect(rows).toHaveLength(2);
    const kept = rows.find((r) => r.id === original!.id)!;
    expect(kept.code).toBe(originalCode);
    const copy = rows.find((r) => r.id !== original!.id)!;
    expect(copy.name).toBe('Rifter copy');
    expect(copy.code).not.toBe(kept.code);
    expect(view.result.current.workspace.savedId).toBe(copy.id);
    expect(view.result.current.workspace.fitting?.name).toBe('Rifter copy');
  });

  it('cannot saveAsNew without a Character', async () => {
    useActiveCharacter.setState({ activeCharacterId: null });
    const view = await renderAt(RIFTER);
    await act(() => view.result.current.workspace.saveAsNew('Copy'));
    expect(await db.fittings.count()).toBe(0);
  });
});

describe('useFittingWorkspace — drones on Load', () => {
  it('launches a pasted fit’s drones once its stats say how many fit, replacing the Load’s own new entry', async () => {
    const view = await renderAt(RIFTER);
    const encoded = await encodeFittingShare(
      fittingToShareInput(addModule(RIFTER, 'medium', 0, 438))
    );
    if (!encoded.ok) throw new Error('encode failed');
    act(() => view.result.current.navigate(`/ships/fittings?f=${encoded.payload}`));
    await waitFor(() => expect(view.result.current.workspace.fitting?.modules).toHaveLength(2));
    const loadedOver = view.result.current.location.search;

    await act(() =>
      view.result.current.workspace.loadFromInput(
        ['[Rifter, Drones]', '', 'Hobgoblin I x6'].join('\n')
      )
    );
    await waitFor(() =>
      expect(droneGroups(view.result.current.workspace.fitting!)).toEqual([
        { typeId: 2454, inSpace: 4, inBay: 2 },
      ])
    );
    expect(view.result.current.navigationType).toBe('REPLACE');

    expect(view.result.current.location.search).not.toBe(loadedOver);
    act(() => view.result.current.navigate(-1));
    await waitFor(() => expect(view.result.current.location.search).toBe(loadedOver));
    await waitFor(() => expect(view.result.current.workspace.fitting?.modules).toHaveLength(2));
  });

  it('leaves the drones of a Fitting opened by link where the link put them', async () => {
    const view = await renderAt(RIFTER);
    await waitFor(() => expect(view.result.current.workspace.stats).not.toBeNull());
    expect(view.result.current.workspace.fitting?.drones).toEqual(RIFTER.drones);
  });
});

describe('useFittingWorkspace — drone launch edge cases', () => {
  const BAY_ONLY: Fitting = {
    name: 'Rifter',
    shipTypeId: 587,
    modules: [],
    drones: [{ typeId: 2454, quantity: 6, state: 'online' }],
    cargo: [],
  };
  const PASTE = ['[Rifter, Again]', '', 'Hobgoblin I x6'].join('\n');

  it('launches a Load identical to the Fitting already open, whose URL does not change', async () => {
    const view = await renderAt(BAY_ONLY);
    await waitFor(() => expect(view.result.current.workspace.stats).not.toBeNull());
    await act(() => view.result.current.workspace.loadFromInput(PASTE));
    await waitFor(() =>
      expect(droneGroups(view.result.current.workspace.fitting!)).toEqual([
        { typeId: 2454, inSpace: 4, inBay: 2 },
      ])
    );
  });

  it('does not launch after a Save made before the stats arrived, so the record matches the screen', async () => {
    useActiveCharacter.setState({ activeCharacterId: 90000001 });
    const view = await renderAt(RIFTER);
    let release = () => {};
    statsGate.wait = new Promise<void>((resolve) => (release = resolve));
    await act(() => view.result.current.workspace.loadFromInput(PASTE));
    await waitFor(() =>
      expect(view.result.current.workspace.fitting?.drones).toEqual(BAY_ONLY.drones)
    );
    await act(() => view.result.current.workspace.save());
    await act(async () => release());
    await waitFor(() => expect(view.result.current.workspace.stats).not.toBeNull());
    expect(view.result.current.workspace.fitting?.drones).toEqual(BAY_ONLY.drones);
    statsGate.wait = Promise.resolve();
    useActiveCharacter.setState({ activeCharacterId: null });
  });
});

describe('useFittingWorkspace — an oversized Fitting survives a reload (#2954)', () => {
  const OVERSIZED: Fitting = {
    ...RIFTER,
    drones: [],
    cargo: Array.from({ length: 501 }, (_, i) => ({ typeId: 1000 + i, quantity: 1 })),
  };
  const oversizedLoad: LoadedFitting = {
    kind: 'fitting',
    source: 'in-game',
    fitting: OVERSIZED,
    unresolved: [],
  };

  function renderAtPath(path: string) {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
    );
    return renderHook(() => ({ workspace: useFittingWorkspace(), location: useLocation() }), {
      wrapper,
    });
  }

  beforeEach(async () => {
    await db.settings.clear();
  });

  it('keeps a draft, leaves the URL clean, and a fresh editor with no ?f= restores it', async () => {
    const first = renderAtPath('/ships/fittings');
    await act(() => first.result.current.workspace.openLoaded(oversizedLoad));
    expect(first.result.current.workspace.tooLargeToShare).toBe(true);
    expect(first.result.current.location.search).toBe('');
    first.unmount();

    const reloaded = renderAtPath('/ships/fittings');
    await waitFor(() => expect(reloaded.result.current.workspace.fitting).toEqual(OVERSIZED));
    expect(reloaded.result.current.workspace.tooLargeToShare).toBe(true);
  });

  it('an edit past the link limit leaves the stale ?f= behind, so a reload restores the edit', async () => {
    const linked = await renderAt({ ...RIFTER, drones: [] });
    act(() => linked.result.current.workspace.edit(() => OVERSIZED));
    await waitFor(() => expect(linked.result.current.location.search).toBe(''));
    expect(linked.result.current.workspace.fitting).toEqual(OVERSIZED);
    expect(linked.result.current.workspace.tooLargeToShare).toBe(true);
    await waitFor(async () => expect(await db.settings.get('fittingDraft')).toBeDefined());
    linked.unmount();

    const reloaded = renderAtPath('/ships/fittings');
    await waitFor(() => expect(reloaded.result.current.workspace.fitting).toEqual(OVERSIZED));
  });

  it('never overrides an explicit ?f=, and drops the draft', async () => {
    const first = renderAtPath('/ships/fittings');
    await act(() => first.result.current.workspace.openLoaded(oversizedLoad));
    first.unmount();

    const encoded = await encodeFittingShare(fittingToShareInput({ ...RIFTER, drones: [] }));
    if (!encoded.ok) throw new Error('encode failed');
    const linked = renderAtPath(`/ships/fittings/edit?f=${encoded.payload}`);
    await waitFor(() => expect(linked.result.current.workspace.fitting?.cargo).toEqual([]));
    expect(linked.result.current.workspace.tooLargeToShare).toBe(false);
    await waitFor(async () => expect(await db.settings.get('fittingDraft')).toBeUndefined());
  });

  it('opening a link-sized Fitting clears the draft', async () => {
    const view = renderAtPath('/ships/fittings');
    await act(() => view.result.current.workspace.openLoaded(oversizedLoad));
    await waitFor(async () => expect(await db.settings.get('fittingDraft')).toBeDefined());

    await act(() => view.result.current.workspace.openFitting({ ...RIFTER, drones: [] }));
    await waitFor(async () => expect(await db.settings.get('fittingDraft')).toBeUndefined());
  });
});
