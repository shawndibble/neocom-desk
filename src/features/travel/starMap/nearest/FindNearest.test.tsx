import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { FindNearest } from './FindNearest';

const localJumpDistances = vi.fn();
const BASIS = { rules: {}, network: {}, key: 'b1', hydrated: true };
const loadIncursions = vi.fn();

vi.mock('@/features/route/jumpBasis', () => ({
  useJumpBasis: () => BASIS,
}));
vi.mock('@/features/travel/incursionsData', () => ({
  loadIncursions: () => loadIncursions(),
}));
vi.mock('@/features/route/localRoute', () => ({
  localJumpDistances: (...args: unknown[]) => localJumpDistances(...args),
}));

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

  it('asks for a system when there is no Current System and nothing is selected', async () => {
    render(<FindNearest model={model} selectedId={null} currentId={null} onPick={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Find nearest' }));
    expect(screen.getByText(/Select a system on the map/)).toBeInTheDocument();
  });
});
