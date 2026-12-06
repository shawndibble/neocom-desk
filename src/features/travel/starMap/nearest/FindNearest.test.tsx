import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { FindNearest } from './FindNearest';

const localJumpDistances = vi.fn();
const BASIS = { rules: {}, network: {}, key: 'b1', hydrated: true };
const loadIncursions = vi.fn();
const loadAgentAccessMarks = vi.fn();
const loadReprocessingTaxMarks = vi.fn();
const loadFwStats = vi.fn();
const loadFwSystems = vi.fn();

vi.mock('@/features/route/jumpBasis', () => ({
  useJumpBasis: () => BASIS,
}));
vi.mock('@/features/travel/incursionsData', () => ({
  loadIncursions: () => loadIncursions(),
}));
vi.mock('@/features/route/localRoute', () => ({
  localJumpDistances: (...args: unknown[]) => localJumpDistances(...args),
}));
vi.mock('@/features/standings/agentStandings', () => ({
  loadAgentAccessMarks: (...args: unknown[]) => loadAgentAccessMarks(...args),
}));
vi.mock('@/features/standings/reprocessingTaxMarks', () => ({
  loadReprocessingTaxMarks: (...args: unknown[]) => loadReprocessingTaxMarks(...args),
}));
vi.mock('@/features/character/factionWarfare', () => ({
  loadFwStats: (...args: unknown[]) => loadFwStats(...args),
}));
vi.mock('@/features/travel/starMap/fwData', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/travel/starMap/fwData')>()),
  loadFwSystems: () => loadFwSystems(),
}));
vi.mock('@/sde/agents', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/sde/agents')>();
  const index = actual.buildAgentIndex({
    divisions: { 22: 'Distribution', 23: 'Mining', 24: 'Security' },
    agents: [
      [3001, 'Ishi Taka', 4, 24, 1000035, 60000002, 0],
      [3002, 'Kaito Ota', 4, 24, 1000035, 60000001, 0],
      [3003, 'Miner Moe', 4, 23, 1000035, 60000001, 0],
      [3004, 'Low Lu', 3, 24, 1000035, 60000001, 0],
    ],
  } as never);
  return { ...actual, loadAgents: async () => index };
});
vi.mock('@/sde/loadMarketSde', () => ({
  loadNpcStations: async () => [
    { id: 60000001, name: 'Jita IV - Moon 4', systemId: 30000142 },
    { id: 60000002, name: 'Perimeter II', systemId: 30000144 },
  ],
  loadStationServices: async () => ({
    services: ['clone', 'reprocessing'],
    stations: [60000001, 30000142, 3, 60000002, 30000144, 2],
  }),
}));
vi.mock('@/sde/npcCorporations', () => ({
  loadNpcCorporations: async () => ({ corporationById: () => ({ name: 'Caldari Navy' }) }),
}));

afterEach(() => useActiveCharacter.setState({ activeCharacterId: null }));

const JITA = 30000142;
const PERIMETER = 30000144;
const NIYABAINEN = 30000143;
const AHBAZON = 30005196;

const systems: MapSystem[] = [
  [JITA, 'Jita', 0.946],
  [PERIMETER, 'Perimeter', 0.95],
  [NIYABAINEN, 'Niyabainen', 0.95],
  [AHBAZON, 'Ahbazon', 0.4],
].map(([id, name, security]) => ({
  id: id as number,
  name: name as string,
  security: security as number,
  x: 0,
  y: 0,
  regionId: 1,
  constellationId: 1,
}));

const model = {
  systems,
  byId: new Map(systems.map((s) => [s.id, s])),
} as unknown as StarMapModel;

describe('FindNearest', () => {
  it('finds the nearest of the picked kind from the selected system and flies to a pick', async () => {
    localJumpDistances.mockResolvedValue({
      kind: 'known',
      jumps: new Map([
        [AHBAZON, 1],
        [NIYABAINEN, 1],
        [PERIMETER, 1],
        [JITA, 2],
      ]),
    });
    const onPick = vi.fn();
    render(<FindNearest model={model} selectedId={AHBAZON} currentId={JITA} onPick={onPick} />);

    await userEvent.click(screen.getByRole('button', { name: 'Find nearest' }));
    const popover = screen.getByRole('dialog', { name: 'Find nearest' });
    expect(within(popover).getByText(/From Ahbazon, the selected system/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('combobox', { name: 'What to find' }));
    await userEvent.click(screen.getByRole('option', { name: 'High-sec system' }));

    const list = await screen.findByRole('list', { name: 'Nearest' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['Niyabainen 1.01 jump', 'Perimeter 1.01 jump', 'Jita 0.92 jumps']);
    expect(localJumpDistances).toHaveBeenLastCalledWith(AHBAZON, {}, {});
    expect(localJumpDistances).toHaveBeenCalledTimes(2);

    await userEvent.click(within(list).getByRole('button', { name: /Perimeter/ }));
    expect(onPick).toHaveBeenCalledWith(PERIMETER);
    expect(screen.queryByRole('dialog', { name: 'Find nearest' })).not.toBeInTheDocument();
  });

  it('says the search failed, not that none were found, when Incursions cannot load', async () => {
    localJumpDistances.mockResolvedValue({ kind: 'known', jumps: new Map([[JITA, 0]]) });
    loadIncursions.mockResolvedValue(null);
    render(<FindNearest model={model} selectedId={null} currentId={JITA} onPick={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Find nearest' }));
    expect(screen.getByText(/From Jita, your Current System/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('combobox', { name: 'What to find' }));
    await userEvent.click(screen.getByRole('option', { name: 'Incursion' }));

    expect(await screen.findByText('This search could not load.')).toBeInTheDocument();
    expect(screen.queryByText(/None reachable/)).not.toBeInTheDocument();
  });

  it('lists the nearest agents of the picked division and level, one row each, with access marks', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    localJumpDistances.mockResolvedValue({
      kind: 'known',
      jumps: new Map([
        [JITA, 0],
        [PERIMETER, 1],
      ]),
    });
    loadAgentAccessMarks.mockResolvedValue(
      new Map([
        [3002, { open: true, needs: 5 }],
        [3001, { open: false, needs: 5 }],
      ])
    );
    render(<FindNearest model={model} selectedId={null} currentId={JITA} onPick={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Find nearest' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'What to find' }));
    await userEvent.click(screen.getByRole('option', { name: 'Mission agent' }));
    expect(screen.getByRole('combobox', { name: 'Division' })).toHaveTextContent('Security');
    expect(screen.getByRole('combobox', { name: 'Level' })).toHaveTextContent('Level 4');

    const list = await screen.findByRole('list', { name: 'Nearest' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual([
      'Jita 0.9Kaito Ota · Caldari Navy — Jita IV - Moon 4HereOpen',
      'Perimeter 1.0Ishi Taka · Caldari Navy — Perimeter II1 jumpNeeds 5.0',
    ]);
    expect(loadAgentAccessMarks).toHaveBeenCalledWith(7, [3002, 3001]);
  });

  it('offers level 5 only for Security, and marks nothing with no active Character', async () => {
    loadAgentAccessMarks.mockClear();
    localJumpDistances.mockResolvedValue({ kind: 'known', jumps: new Map([[JITA, 0]]) });
    render(<FindNearest model={model} selectedId={null} currentId={JITA} onPick={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Find nearest' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'What to find' }));
    await userEvent.click(screen.getByRole('option', { name: 'Mission agent' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'Level' }));
    await userEvent.click(screen.getByRole('option', { name: 'Level 5' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'Division' }));
    await userEvent.click(screen.getByRole('option', { name: 'Mining' }));
    expect(screen.getByRole('combobox', { name: 'Level' })).toHaveTextContent('Level 4');
    await userEvent.click(screen.getByRole('combobox', { name: 'Level' }));
    expect(screen.queryByRole('option', { name: 'Level 5' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    const list = await screen.findByRole('list', { name: 'Nearest' });
    expect(within(list).getByRole('button')).toHaveTextContent('Miner Moe');
    expect(within(list).queryByText(/Open|Needs/)).not.toBeInTheDocument();
    expect(loadAgentAccessMarks).not.toHaveBeenCalled();
  });

  it('shows each Reprocessing station the tax at your standing, keeping jump order', async () => {
    useActiveCharacter.setState({ activeCharacterId: 7 });
    localJumpDistances.mockResolvedValue({
      kind: 'known',
      jumps: new Map([
        [JITA, 0],
        [PERIMETER, 1],
      ]),
    });
    loadReprocessingTaxMarks.mockResolvedValue(
      new Map([
        [60000001, 2.125],
        [60000002, 0],
      ])
    );
    render(<FindNearest model={model} selectedId={null} currentId={JITA} onPick={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Find nearest' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'What to find' }));
    await userEvent.click(screen.getByRole('option', { name: 'NPC station with a service' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'Service' }));
    await userEvent.click(screen.getByRole('option', { name: 'Reprocessing' }));

    const list = await screen.findByRole('list', { name: 'Nearest' });
    await within(list).findByText('~2.1% tax');
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['Jita 0.9Jita IV - Moon 4Here~2.1% tax', 'Perimeter 1.0Perimeter II1 jump~0% tax']);
    expect(loadReprocessingTaxMarks).toHaveBeenCalledWith(7, [60000001, 60000002]);

    loadReprocessingTaxMarks.mockClear();
    await userEvent.click(screen.getByRole('combobox', { name: 'Service' }));
    await userEvent.click(screen.getByRole('option', { name: 'Clone bay' }));
    await within(await screen.findByRole('list', { name: 'Nearest' })).findByText('Here');
    expect(screen.queryByText(/% tax/)).not.toBeInTheDocument();
    expect(loadReprocessingTaxMarks).not.toHaveBeenCalled();
  });

  it('lists Reprocessing stations in the same order with no tax and no read when no Character is active', async () => {
    loadReprocessingTaxMarks.mockClear();
    localJumpDistances.mockResolvedValue({
      kind: 'known',
      jumps: new Map([
        [JITA, 0],
        [PERIMETER, 1],
      ]),
    });
    render(<FindNearest model={model} selectedId={null} currentId={JITA} onPick={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Find nearest' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'What to find' }));
    await userEvent.click(screen.getByRole('option', { name: 'NPC station with a service' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'Service' }));
    await userEvent.click(screen.getByRole('option', { name: 'Reprocessing' }));

    const list = await screen.findByRole('list', { name: 'Nearest' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['Jita 0.9Jita IV - Moon 4Here', 'Perimeter 1.0Perimeter II1 jump']);
    expect(loadReprocessingTaxMarks).not.toHaveBeenCalled();
  });

  describe('faction warfare', () => {
    const openFw = async () => {
      localJumpDistances.mockResolvedValue({
        kind: 'known',
        jumps: new Map([
          [JITA, 0],
          [PERIMETER, 1],
          [NIYABAINEN, 2],
          [AHBAZON, 3],
        ]),
      });
      loadFwSystems.mockResolvedValue({
        fetchedAt: new Date(),
        values: new Map([
          [JITA, { faction: 'caldari', contested: 30, vulnerable: false }],
          [PERIMETER, { faction: 'gallente', contested: 100, vulnerable: true }],
          [NIYABAINEN, { faction: 'gallente', contested: 10, vulnerable: false }],
        ]),
      });
      render(<FindNearest model={model} selectedId={null} currentId={JITA} onPick={vi.fn()} />);
      await userEvent.click(screen.getByRole('button', { name: 'Find nearest' }));
      await userEvent.click(screen.getByRole('combobox', { name: 'What to find' }));
      await userEvent.click(screen.getByRole('option', { name: 'Faction warfare system' }));
    };
    const rows = async () =>
      within(await screen.findByRole('list', { name: 'Nearest' }))
        .getAllByRole('button')
        .map((b) => b.textContent);

    it('finds enemy-held systems for an enlisted pilot, then their own side, then vulnerable only', async () => {
      useActiveCharacter.setState({ activeCharacterId: 7 });
      loadFwStats.mockResolvedValue({ factionId: 500001 });
      await openFw();

      const side = await screen.findByRole('combobox', { name: 'Held by' });
      expect(side).toHaveTextContent('Held by the enemy');
      expect(await rows()).toEqual([
        'Perimeter 1.0Gallente · 100% contested · Vulnerable1 jump',
        'Niyabainen 1.0Gallente · 10% contested2 jumps',
      ]);
      expect(loadFwStats).toHaveBeenCalledWith(7);

      await userEvent.click(side);
      await userEvent.click(screen.getByRole('option', { name: 'Held by Caldari' }));
      expect(await rows()).toEqual(['Jita 0.9Caldari · 30% contestedHere']);

      await userEvent.click(side);
      await userEvent.click(screen.getByRole('option', { name: 'Either side' }));
      await userEvent.click(screen.getByRole('checkbox', { name: 'Vulnerable only' }));
      expect(await rows()).toEqual(['Perimeter 1.0Gallente · 100% contested · Vulnerable1 jump']);
    });

    it('lists nothing until the enlistment is read, so rows never flash unfiltered', async () => {
      useActiveCharacter.setState({ activeCharacterId: 7 });
      loadFwSystems.mockClear();
      let enlist: (stats: unknown) => void = () => {};
      loadFwStats.mockReturnValue(new Promise((resolve) => (enlist = resolve)));
      await openFw();

      expect(loadFwSystems).not.toHaveBeenCalled();
      enlist({ factionId: 500001 });
      expect(await rows()).toHaveLength(2);
    });

    it('offers no side filter without an enlisted Character and filters on contested share', async () => {
      loadFwStats.mockClear();
      await openFw();

      expect(await rows()).toHaveLength(3);
      expect(screen.queryByRole('combobox', { name: 'Held by' })).not.toBeInTheDocument();
      expect(loadFwStats).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole('combobox', { name: 'Contested share' }));
      await userEvent.click(screen.getByRole('option', { name: '25% contested or more' }));
      expect(await rows()).toEqual([
        'Jita 0.9Caldari · 30% contestedHere',
        'Perimeter 1.0Gallente · 100% contested · Vulnerable1 jump',
      ]);
    });
  });

  it('asks for a system when there is no Current System and nothing is selected', async () => {
    render(<FindNearest model={model} selectedId={null} currentId={null} onPick={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Find nearest' }));
    expect(screen.getByText(/Select a system on the map/)).toBeInTheDocument();
  });
});
