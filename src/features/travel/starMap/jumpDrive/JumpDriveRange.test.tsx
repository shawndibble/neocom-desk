import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { useRouteShipTypeId } from '@/features/route/routeShip';
import { loadCorrectedSkills, type CorrectedSkills } from '@/features/skills/correctedSkills';
import { loadShipMass } from '@/sde/loadSde';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { DropdownMenu, DropdownMenuContent } from '@/components/ui/DropdownMenu';
import { MenuKindContext } from '@/components/ui/rowActionsContext';
import JumpDriveRangeOverlay from '../overlays/jumpDriveRangeOverlay';
import { NO_TRIP, StarMapContext, type MapTrip, type StarMapApi } from '../starMapContext';
import { useSystemActions } from '../systemActions';
import { JumpRangeMenuItem } from '../systemMenuItems';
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
  '3': ['Bane', 4594, 1, [4, 16274, 3000]],
  '4': ['Gaia', 5120, 1, [3.75, 16274, 3000]],
  '5': ['Rifter', 25, 1],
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
  useJumpDriveRange.getState().clear();
  useJumpDriveRange.setState({ shipClass: null });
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
      <DropdownMenu open modal={false}>
        <DropdownMenuContent>
          <MenuKindContext.Provider value="dropdown">
            <JumpRangeMenuItem systemId={systems[0].id} />
          </MenuKindContext.Provider>
        </DropdownMenuContent>
      </DropdownMenu>
    </StarMapContext.Provider>
  );
  return screen.getByRole('menuitemcheckbox', { name: 'Jump Drive Range from here' });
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

  it.each([
    [2, 'Thanatos', '7.0 LY · 1 system'],
    [3, 'Bane', '8.0 LY · 1 system'],
    [4, 'Gaia', '7.5 LY · 1 system'],
  ])("uses Route Safety's ship's own jump drive (%i, %s)", async (typeId, name, range) => {
    useRouteShipTypeId.setState({ value: typeId, hydrated: true });
    const user = userEvent.setup();
    await user.click(renderMap());
    expect(await screen.findByText(`JDC V assumed · ${range}`)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Ship class' })).toHaveTextContent(`Your ${name}`);
  });

  it("a picked class overrides Route Safety's ship", async () => {
    useRouteShipTypeId.setState({ value: 3, hydrated: true });
    useJumpDriveRange.setState({ shipClass: 'capital' });
    const user = userEvent.setup();
    await user.click(renderMap());
    expect(await screen.findByText('JDC V assumed · 8.0 LY · 1 system')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Ship class' })).toHaveTextContent(
      'Carrier, dread, FAX, Lancer'
    );
  });

  it('falls back to the class default when the ship has no jump drive', async () => {
    useRouteShipTypeId.setState({ value: 5, hydrated: true });
    const user = userEvent.setup();
    await user.click(renderMap());
    expect(await screen.findByText('JDC V assumed · 10.0 LY · 2 systems')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Ship class' })).toHaveTextContent(
      'Jump freighter'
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

function JumpHere({ system }: { system: MapSystem }) {
  const { jump } = useSystemActions(system, NO_TRIP);
  return (
    jump && (
      <button disabled={jump.disabled} onClick={jump.onClick}>
        {jump.name}
      </button>
    )
  );
}

describe('chained hops', () => {
  const setJumpPlan = vi.fn();
  const trip = { ...NO_TRIP, setJumpPlan } as MapTrip;

  function renderChain() {
    render(
      <StarMapContext.Provider value={{ ...api, trip } as unknown as StarMapApi}>
        <JumpDriveRangeOverlay />
        {systems.map((s) => (
          <JumpHere key={s.id} system={s} />
        ))}
      </StarMapContext.Provider>
    );
  }

  beforeEach(() => setJumpPlan.mockClear());

  it('jumps only to lit systems, moves the origin, lists each hop, and undoes', async () => {
    const user = userEvent.setup();
    useJumpDriveRange.getState().toggle(1);
    renderChain();
    expect(await screen.findByText('JDC V assumed · 10.0 LY · 2 systems')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Jump to Perimeter' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Jump to Nourvukaiken' }));
    expect(useJumpDriveRange.getState().originId).toBe(2);
    expect(await screen.findByText('Jump Drive Range from Nourvukaiken')).toBeInTheDocument();
    expect(screen.getByText('Tama → Nourvukaiken')).toBeInTheDocument();
    expect(screen.getByText(/^5\.0 LY · wait 0m · fatigue/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo last hop' }));
    expect(useJumpDriveRange.getState()).toMatchObject({ originId: 1, hops: [] });
    expect(screen.queryByRole('list', { name: 'Jump plan' })).toBeNull();
  });

  it('sends the hops to Route Safety with your ship, then clears the range', async () => {
    const user = userEvent.setup();
    useRouteShipTypeId.setState({ value: 2, hydrated: true });
    useJumpDriveRange.getState().toggle(1);
    renderChain();
    await screen.findByText('JDC V assumed · 7.0 LY · 1 system');
    await user.click(screen.getByRole('button', { name: 'Jump to Nourvukaiken' }));
    const send = await screen.findByRole('button', { name: 'Send to Route Safety' });
    expect(screen.getByText(/isotopes?$/)).toBeInTheDocument();
    await user.click(send);
    expect(setJumpPlan).toHaveBeenCalledWith(1, [2]);
    expect(useJumpDriveRange.getState().originId).toBeNull();
  });

  it('cannot send while a ship class is picked instead of your ship', async () => {
    const user = userEvent.setup();
    useRouteShipTypeId.setState({ value: 2, hydrated: true });
    useJumpDriveRange.setState({ shipClass: 'capital' });
    useJumpDriveRange.getState().toggle(1);
    renderChain();
    await screen.findByText('JDC V assumed · 8.0 LY · 1 system');
    await user.click(screen.getByRole('button', { name: 'Jump to Nourvukaiken' }));
    expect(await screen.findByRole('button', { name: 'Send to Route Safety' })).toBeDisabled();
    expect(screen.queryByText(/isotopes?$/)).toBeNull();
  });
});
