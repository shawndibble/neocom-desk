import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import JumpDriveRangeOverlay from '../overlays/jumpDriveRangeOverlay';
import JumpDriveSection from '../panel/jumpDriveSection';
import { StarMapContext, type StarMapApi } from '../starMapContext';
import { useJumpDriveRange } from './jumpDriveStore';

vi.mock('@/sde/loadMarketSde', () => ({
  loadSystemPositions: () => Promise.resolve([1, 0, 0, 0, 2, 5, 0, 0, 3, 9, 0, 0, 4, 1, 0, 0]),
}));
vi.mock('@/features/route/routeShip', () => ({
  useRouteShipMass: () => ({
    ship: null,
    holeTable: {},
    hulls: [
      { typeId: 1, name: 'Rhea', groupId: 902, massKg: 1, drive: [5, 16274, 8000] },
      { typeId: 2, name: 'Thanatos', groupId: 547, massKg: 1, drive: [3.5, 16274, 3000] },
    ],
  }),
}));

const systems: MapSystem[] = [
  [1, 'Tama', 0.3],
  [2, 'Nourvukaiken', 0.2],
  [3, 'Far', 0.1],
  [4, 'Perimeter', 0.9],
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

const register = vi.fn<(frame: unknown) => () => void>(() => () => {});
const api = { model, selectedId: 1, overlays: [], select: vi.fn(), flyTo: vi.fn(), register };

beforeEach(() => {
  useJumpDriveRange.setState({ originId: null, shipClass: 'jumpFreighter' });
  register.mockClear();
});

function renderMap() {
  render(
    <StarMapContext.Provider value={api as unknown as StarMapApi}>
      <JumpDriveRangeOverlay />
      <JumpDriveSection system={systems[0]} model={model} />
    </StarMapContext.Provider>
  );
}

describe('Jump Drive Range', () => {
  it('draws the range from the system when toggled, and Clear range turns it off', async () => {
    const user = userEvent.setup();
    renderMap();
    const box = screen.getByRole('checkbox', { name: 'Jump Drive Range from here' });
    expect(screen.queryByText('Jump Drive Range from Tama')).toBeNull();

    await user.click(box);
    expect(box).toBeChecked();
    expect(screen.getByText('Jump Drive Range from Tama')).toBeInTheDocument();
    expect(await screen.findByText('JDC V · 10.0 LY · 2 systems')).toBeInTheDocument();
    const frame = register.mock.calls.at(-1)![0] as { focusIds: Set<number> };
    expect([...frame.focusIds].sort()).toEqual([1, 2, 3]);

    await user.click(screen.getByRole('button', { name: 'Clear range' }));
    expect(box).not.toBeChecked();
    expect(screen.queryByText('Jump Drive Range from Tama')).toBeNull();
  });

  it('unticking the row clears the range', async () => {
    const user = userEvent.setup();
    renderMap();
    const box = screen.getByRole('checkbox', { name: 'Jump Drive Range from here' });
    await user.click(box);
    await user.click(box);
    expect(screen.queryByText('Jump Drive Range from Tama')).toBeNull();
  });
});
