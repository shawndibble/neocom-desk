import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { MarkedAreaPanel } from './MarkedAreaPanel';

const localJumpDistances = vi.fn();
const loadSystemActivity = vi.fn();

vi.mock('@/features/route/jumpBasis', () => ({
  useJumpBasis: () => ({ rules: {}, network: {}, key: 'b1', hydrated: true }),
}));
vi.mock('@/features/route/localRoute', () => ({
  localJumpDistances: (...args: unknown[]) => localJumpDistances(...args),
}));
vi.mock('@/features/route/routeSafetyData', () => ({
  loadSystemActivity: () => loadSystemActivity(),
}));

const systems: MapSystem[] = [
  [1, 'Centre', 0.9],
  [2, 'Busy', 0.7],
  [3, 'Quiet', 0.5],
  [4, 'Edge', 0.4],
  [5, 'Beyond', 0.3],
].map(([id, name, security]) => ({
  id: id as number,
  name: name as string,
  security: security as number,
  x: 0,
  y: 0,
  regionId: 10,
  constellationId: 1,
}));

const model = {
  systems,
  byId: new Map(systems.map((s) => [s.id, s])),
  neighbours: new Map<number, number[]>([
    [1, [2, 3]],
    [2, [1, 4]],
    [3, [1]],
    [4, [2, 5]],
    [5, [4]],
  ]),
  regionName: () => 'Domain',
} as unknown as StarMapModel;

function Search() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function renderPanel(search: string, onPick = vi.fn()) {
  render(
    <MemoryRouter initialEntries={[`/travel/map${search}`]}>
      <MarkedAreaPanel model={model} currentId={5} selectedId={null} onPick={onPick} />
      <Search />
    </MemoryRouter>
  );
  return onPick;
}

describe('MarkedAreaPanel', () => {
  it('shows nothing without a marked area', () => {
    renderPanel('');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('lists the area quietest first with activity and jumps from the pilot', async () => {
    loadSystemActivity.mockResolvedValue({
      kills: new Map([
        [1, { shipKills: 0, podKills: 0, npcKills: 30 }],
        [2, { shipKills: 2, podKills: 1, npcKills: 90 }],
      ]),
      jumps: new Map([[2, 40]]),
      fetchedAt: new Date(),
    });
    localJumpDistances.mockResolvedValue({
      kind: 'known',
      jumps: new Map([
        [1, 3],
        [2, 2],
        [3, 4],
        [4, 1],
      ]),
    });
    const onPick = renderPanel('?area=1');

    expect(screen.getByRole('heading', { name: 'Area around Centre' })).toBeInTheDocument();
    expect(screen.getByText('4 systems')).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Systems in the area around Centre' });
    await within(table).findByText('90');
    const names = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[0].textContent);
    expect(names).toEqual(['Quiet 0.5', 'Edge 0.4', 'Centre 0.9', 'Busy 0.7']);
    expect(localJumpDistances).toHaveBeenCalledWith(5, {}, {});

    await userEvent.click(within(table).getByText('Edge'));
    expect(onPick).toHaveBeenCalledWith(4);
  });

  it('changes the radius and clears the area through the link', async () => {
    loadSystemActivity.mockResolvedValue({ kills: null, jumps: null, fetchedAt: null });
    localJumpDistances.mockResolvedValue({ kind: 'unknown' });
    renderPanel('?area=1');

    await userEvent.click(screen.getByRole('combobox', { name: 'Area radius' }));
    await userEvent.click(screen.getByRole('option', { name: '3 jumps' }));
    expect(screen.getByTestId('search').textContent).toBe('?area=1&areaJumps=3');
    expect(screen.getByText('5 systems')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Clear area' }));
    expect(screen.getByTestId('search').textContent).toBe('');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
