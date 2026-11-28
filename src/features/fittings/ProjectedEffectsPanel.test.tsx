import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';

const outgoing = vi.hoisted(() => {
  const result = {
    projection: {
      buffs: [{ id: 10, value: -25.9 }],
      effects: [{ typeId: 26913, effectId: -86, attributes: { [-45]: 42.5 } }],
    },
    support: [
      {
        kind: 'remoteShield',
        typeId: 3608,
        count: 1,
        amount: 42.5,
        optimal: 30000,
        falloff: 0,
        effects: [],
      },
    ],
  };
  return { result, computeOutgoing: vi.fn(async () => result) };
});
const inGame = vi.hoisted(() => ({ data: [] as unknown[] }));
vi.mock('./useLibraryFittings', () => ({
  useInGameFittings: () => ({ result: { data: inGame.data } }),
}));
vi.mock('@/engine/fittings/esiFittingMapper', () => ({
  esiFittingToFitting: () => ({
    fitting: { hullTypeId: 621, modules: [], drones: [], fighters: [], cargo: [], implantSet: [] },
  }),
}));
vi.mock('./dogmaFittingEngine', () => ({ computeOutgoing: outgoing.computeOutgoing }));
vi.mock('@/sde/loadSde', () => ({ loadSkills: async () => [{ typeID: 3300 }] }));
vi.mock('@/engine/fittings/fittingShare', () => ({
  decodeFittingShare: async () => ({
    ok: true,
    value: {
      hullTypeId: 621,
      modules: { high: [], mid: [], low: [], rig: [], subsystem: [] },
      drones: [],
      fighters: [],
      cargo: [],
    },
  }),
}));

const { ProjectedEffectsPanel } = await import('./ProjectedEffectsPanel');
const { NOTHING_PROJECTED, useProjectedSources, useStatsConditions } =
  await import('./statsConditions');
const { useEffectGroups } = await import('./effectGroupsSetting');

const typeName = (typeId: number) => (typeId === 3608 ? 'Large Remote Shield Booster II' : '?');

beforeEach(async () => {
  await db.fittings.clear();
  await db.settings.clear();
  useEffectGroups.setState({ value: [], hydrated: false });
  await db.fittings.put({
    id: 'logi',
    characterId: 7,
    name: 'Logi Caracal',
    code: 'x',
    updatedAt: 1,
  });
  useActiveCharacter.setState({ activeCharacterId: 7, hydrated: true });
});

afterEach(() => {
  inGame.data = [];
  useProjectedSources.setState(NOTHING_PROJECTED);
  useActiveCharacter.setState({ activeCharacterId: null });
});

function Conditions() {
  const conditions = useStatsConditions();
  const projected = conditions.projected;
  return (
    <output>
      {projected
        ? `${projected.effects.length} ${projected.buffs.map((b) => `${b.id}:${b.value}`).join(',')}`
        : 'none'}
    </output>
  );
}

describe('ProjectedEffectsPanel', () => {
  it('projects a saved fitting onto the stats, as many ships of it as asked', async () => {
    const user = userEvent.setup();
    render(
      <>
        <ProjectedEffectsPanel typeName={typeName} />
        <Conditions />
      </>
    );
    expect(screen.getByRole('status')).toHaveTextContent('none');

    await user.click(await screen.findByRole('combobox', { name: 'Project a fitting' }));
    await user.click(await screen.findByRole('option', { name: 'Logi Caracal' }));
    expect(await screen.findByText('Logi Caracal')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 10:-25.9');

    await user.click(screen.getByRole('button', { name: 'One more Logi Caracal' }));
    expect(screen.getByText('2 ships')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('2 10:-25.9');

    await user.click(screen.getByRole('button', { name: 'Stop projecting Logi Caracal' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('none'));
  });

  it('projects an In-game fitting too', async () => {
    const user = userEvent.setup();
    inGame.data = [{ fitting_id: 9, name: 'Game Logi', ship_type_id: 621, items: [] }];
    render(<ProjectedEffectsPanel typeName={typeName} />);

    await user.click(await screen.findByRole('combobox', { name: 'Project a fitting' }));
    await user.click(await screen.findByRole('option', { name: 'Game Logi' }));
    expect(await screen.findByText('Game Logi')).toBeInTheDocument();
  });

  it('says a Character is needed when there are no saved fittings to project', () => {
    useActiveCharacter.setState({ activeCharacterId: null });
    render(<ProjectedEffectsPanel typeName={typeName} />);
    expect(
      screen.getByText(
        'Save fittings to My Fittings, or grant In-game Fittings access, to project them onto this one.'
      )
    ).toBeInTheDocument();
  });
  it('shows what each fitting lands, times its ships', async () => {
    const user = userEvent.setup();
    render(<ProjectedEffectsPanel typeName={typeName} />);
    await user.click(await screen.findByRole('combobox', { name: 'Project a fitting' }));
    await user.click(await screen.findByRole('option', { name: 'Logi Caracal' }));

    const rowElement = (await screen.findByText('Logi Caracal')).closest('li')!;
    const row = within(rowElement);
    expect(row.getByText('Shield Resistance Bonus')).toBeInTheDocument();
    expect(row.getByText('25.9%')).toBeInTheDocument();
    expect(row.getByText(/Large Remote Shield Booster II/)).toBeInTheDocument();
    expect(row.getByText('42.5 HP/s shield')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'One more Logi Caracal' }));
    expect(row.getByText('85.0 HP/s shield')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'What Logi Caracal projects' }));
    expect(row.queryByText('Shield Resistance Bonus')).not.toBeInTheDocument();
    expect(rowElement).toHaveTextContent(/1 burst buff.*2 modules/);
    await user.click(row.getByText('Logi Caracal'));
    expect(row.getByText('Shield Resistance Bonus')).toBeInTheDocument();
  });

  it('takes a burst typed from the game into the stats, and marks it when a stronger one lands', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <>
        <ProjectedEffectsPanel typeName={typeName} />
        <Conditions />
      </>
    );
    await user.click(screen.getByRole('combobox', { name: 'Burst' }));
    await user.type(screen.getByRole('combobox', { name: 'Search bursts…' }), 'speed');
    expect(screen.queryByRole('option', { name: 'Shield HP Bonus' })).not.toBeInTheDocument();
    await user.click(
      await screen.findByRole('option', { name: 'AB/MWD module speed increase bonus' })
    );
    const add = screen.getByRole('button', { name: 'Add' });
    expect(add).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: 'Strength, %' }), '22.4');
    await user.click(add);
    expect(screen.getByRole('status')).toHaveTextContent('22:22.4');

    rerender(
      <>
        <ProjectedEffectsPanel typeName={typeName} landedBuffs={[{ id: 22, value: 30 }]} />
        <Conditions />
      </>
    );
    expect(screen.getByText('Not used: a stronger 30.0% lands')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Remove AB/MWD module speed increase bonus' })
    );
    expect(screen.getByRole('status')).toHaveTextContent('none');
  });

  it('saves the set as an effect group, sees a change, and deletes it with Undo', async () => {
    const user = userEvent.setup();
    render(<ProjectedEffectsPanel typeName={typeName} />);
    await user.click(await screen.findByRole('combobox', { name: 'Project a fitting' }));
    await user.click(await screen.findByRole('option', { name: 'Logi Caracal' }));

    await user.click(await screen.findByRole('button', { name: 'Save as effect group' }));
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Logi wing');
    await user.click(save);
    expect(await screen.findByRole('combobox', { name: 'Effect group' })).toHaveTextContent(
      'Logi wing'
    );
    await waitFor(async () =>
      expect((await db.settings.get('fittings.effectGroups'))?.value).toHaveLength(1)
    );

    await user.click(screen.getByRole('button', { name: 'One more Logi Caracal' }));
    expect(screen.getByText('Changed since you saved it')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.queryByText('Changed since you saved it')).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'More actions for Effect group Logi wing' })
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    expect((await screen.findAllByText('Deleted "Logi wing".')).length).toBeGreaterThan(0);
    expect(screen.getByRole('combobox', { name: 'Effect group' })).toHaveTextContent('None');
    expect(screen.getByText('2 ships')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('combobox', { name: 'Effect group' })).toHaveTextContent('Logi wing');
  });

  it('loads a saved group, naming a fitting it cannot find', async () => {
    const user = userEvent.setup();
    useEffectGroups.setState({
      hydrated: true,
      value: [
        {
          id: 'g1',
          name: 'Home fleet',
          fittings: [
            { id: 'logi', name: 'Logi Caracal', count: 3 },
            { id: 'gone', name: 'Old Booster', count: 1 },
          ],
          seen: [{ buffId: 22, percent: 20 }],
        },
      ],
    });
    render(<ProjectedEffectsPanel typeName={typeName} />);
    await user.click(screen.getByRole('combobox', { name: 'Effect group' }));
    await user.click(await screen.findByRole('option', { name: 'Home fleet' }));

    expect(await screen.findByText('3 ships')).toBeInTheDocument();
    expect(screen.getByText('AB/MWD module speed increase bonus')).toBeInTheDocument();
    expect(
      screen.getByText("Couldn't load Old Booster from this effect group. Saving keeps them in it.")
    ).toBeInTheDocument();
    expect(screen.queryByText('Changed since you saved it')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'One more Logi Caracal' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(async () =>
      expect((await db.settings.get('fittings.effectGroups'))?.value).toEqual([
        expect.objectContaining({
          fittings: [
            { id: 'logi', name: 'Logi Caracal', count: 4 },
            { id: 'gone', name: 'Old Booster', count: 1 },
          ],
        }),
      ])
    );

    await user.click(
      screen.getByRole('button', { name: 'More actions for Effect group Home fleet' })
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Save as effect group' }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Fresh');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () =>
      expect((await db.settings.get('fittings.effectGroups'))?.value).toEqual([
        expect.objectContaining({
          name: 'Fresh',
          fittings: [{ id: 'logi', name: 'Logi Caracal', count: 4 }],
        }),
      ])
    );
  });
  it('drops a group load the pilot switched away from before it finished', async () => {
    const user = userEvent.setup();
    let finish = () => {};
    outgoing.computeOutgoing.mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve(outgoing.result)))
    );
    useEffectGroups.setState({
      hydrated: true,
      value: [
        {
          id: 'g1',
          name: 'Home fleet',
          fittings: [{ id: 'logi', name: 'Logi Caracal', count: 2 }],
          seen: [],
        },
      ],
    });
    render(<ProjectedEffectsPanel typeName={typeName} />);
    await user.click(screen.getByRole('combobox', { name: 'Effect group' }));
    await user.click(await screen.findByRole('option', { name: 'Home fleet' }));
    await waitFor(() => expect(outgoing.computeOutgoing).toHaveBeenCalled());

    useActiveCharacter.setState({ activeCharacterId: 8 });
    finish();
    await user.click(screen.getByRole('combobox', { name: 'Effect group' }));
    expect(useProjectedSources.getState()).toMatchObject({ sources: [], groupId: null });
  });
});
