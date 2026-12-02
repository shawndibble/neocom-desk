import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { useRouteShipTypeId } from '@/features/route/routeShip';
import { loadCorrectedSkills, type CorrectedSkills } from '@/features/skills/correctedSkills';
import { loadShipMass } from '@/sde/loadSde';
import { useActiveCharacter } from '@/stores/activeCharacter';
import securityLayer from '../layers/securityLayer';
import JumpDriveRangeOverlay from '../overlays/jumpDriveRangeOverlay';
import LinksSection from '../panel/linksSection';
import { StarMapContext, type MapTrip, type StarMapApi } from '../starMapContext';
import { useJumpDriveRange } from './jumpDriveStore';

vi.mock('@/sde/loadMarketSde', () => ({
  loadSystemPositions: () => Promise.resolve([1, 0, 0, 0, 2, 5, 0, 0, 3, 9, 0, 0, 4, 1, 0, 0]),
}));
vi.mock('@/sde/loadSde', async (original) => ({
  ...(await original<typeof import('@/sde/loadSde')>()),
  loadShipMass: vi.fn(),
}));
vi.mock('@/features/skills/correctedSkills', () => ({ loadCorrectedSkills: vi.fn() }));

const SHIPS = {
  '1': ['Rhea', 902, 1, [5, 16274, 8000]],
  '2': ['Thanatos', 547, 1, [3.5, 16274, 3000]],
} as Awaited<ReturnType<typeof loadShipMass>>;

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

function skillsWithCalibration(level: number) {
  return {
    skillsResult: { data: { skills: [], total_sp: 0 } },
    trained: new Map([[21611, { level }]]),
  } as unknown as CorrectedSkills;
}

beforeEach(() => {
  useJumpDriveRange.setState({ originId: null, shipClass: null });
  useActiveCharacter.setState({ activeCharacterId: null });
  useRouteShipTypeId.setState({ value: null, hydrated: true });
  vi.mocked(loadShipMass).mockReset().mockResolvedValue(SHIPS);
  vi.mocked(loadCorrectedSkills).mockReset();
  register.mockClear();
});

function renderMap() {
  render(
    <StarMapContext.Provider value={api as unknown as StarMapApi}>
      <JumpDriveRangeOverlay />
      <LinksSection
        system={systems[0]}
        model={model}
        layer={securityLayer}
        data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
        trip={{} as MapTrip}
      />
    </StarMapContext.Provider>
  );
  return screen.getByRole('checkbox', { name: 'Jump Drive Range from here' });
}

describe('Jump Drive Range', () => {
  it('draws the range from the system when toggled, and Clear range turns it off', async () => {
    const user = userEvent.setup();
    const box = renderMap();
    expect(screen.queryByText('Jump Drive Range from Tama')).toBeNull();
    expect(loadShipMass).not.toHaveBeenCalled();

    await user.click(box);
    expect(box).toBeChecked();
    expect(screen.getByText('Jump Drive Range from Tama')).toBeInTheDocument();
    expect(await screen.findByText('JDC V assumed · 10.0 LY · 2 systems')).toBeInTheDocument();
    const frame = register.mock.calls.at(-1)![0] as {
      focusIds: Set<number>;
      zoomLabelIds: Set<number>;
    };
    expect([...frame.focusIds].sort()).toEqual([1, 2, 3]);
    expect([...frame.zoomLabelIds].sort()).toEqual([2, 3]);

    await user.click(screen.getByRole('button', { name: 'Clear range' }));
    expect(box).not.toBeChecked();
    expect(screen.queryByText('Jump Drive Range from Tama')).toBeNull();
  });

  it("uses the active Character's Jump Drive Calibration level", async () => {
    useActiveCharacter.setState({ activeCharacterId: 9 });
    vi.mocked(loadCorrectedSkills).mockResolvedValue(skillsWithCalibration(3));
    const user = userEvent.setup();
    await user.click(renderMap());
    expect(await screen.findByText('JDC III · 8.0 LY · 1 system')).toBeInTheDocument();
  });

  it('assumes level V when the skills are unknown', async () => {
    useActiveCharacter.setState({ activeCharacterId: 9 });
    vi.mocked(loadCorrectedSkills).mockResolvedValue({
      skillsResult: null,
      trained: new Map(),
    } as unknown as CorrectedSkills);
    const user = userEvent.setup();
    await user.click(renderMap());
    expect(await screen.findByText('JDC V assumed · 10.0 LY · 2 systems')).toBeInTheDocument();
  });

  it("defaults the ship class to Route Safety's ship", async () => {
    useRouteShipTypeId.setState({ value: 2, hydrated: true });
    const user = userEvent.setup();
    await user.click(renderMap());
    expect(await screen.findByText('JDC V assumed · 7.0 LY · 1 system')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Ship class' })).toHaveTextContent(
      'Carrier, dread, FAX'
    );
  });

  it('offers a retry when the hull data cannot load', async () => {
    vi.mocked(loadShipMass).mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    await user.click(renderMap());
    expect(await screen.findByText('The range could not load.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('JDC V assumed · 10.0 LY · 2 systems')).toBeInTheDocument();
  });

  it('unticking the row clears the range', async () => {
    const user = userEvent.setup();
    const box = renderMap();
    await user.click(box);
    await user.click(box);
    expect(screen.queryByText('Jump Drive Range from Tama')).toBeNull();
  });
});
