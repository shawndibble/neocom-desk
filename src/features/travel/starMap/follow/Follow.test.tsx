import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { StarMapModel } from '@/engine/starMap/model';
import type { CharacterRecord } from '@/db';
import { MINUTE_MS } from '@/lib/age';
import { StarMapContext, type MapTrip, type StarMapApi } from '../starMapContext';

const JITA = 30000142;
const PERIMETER = 30000144;
const NIYABAINEN = 30000145;
const UEDAMA = 30002768;
const SIVALA = 30002769;
const OTHER = 30009999;

const clock = vi.hoisted(() => ({ now: 0 }));
const readLocation = vi.hoisted(() => vi.fn());
const phone = vi.hoisted(() => ({ value: false }));

vi.mock('@/lib/ticker', () => ({ useTicker: () => clock.now }));
vi.mock('@/lib/useIsPhone', () => ({ useIsPhone: () => phone.value }));
vi.mock('@/features/character/location', () => ({
  loadCharacterSolarSystemRead: readLocation,
}));
vi.mock('../gateKills/useGateKills', () => ({
  useGateKills: () =>
    new Map([
      [NIYABAINEN, []],
      [
        UEDAMA,
        [
          {
            destinationId: SIVALA,
            destinationName: 'Sivala',
            kills: 3,
            newestAgeMs: 12 * MINUTE_MS,
          },
        ],
      ],
      [SIVALA, null],
    ]),
}));

const { FollowStrip, FollowSelect, FOLLOW_POLL_MS } = await import('./Follow');

const names: Record<number, string> = {
  [JITA]: 'Jita',
  [PERIMETER]: 'Perimeter',
  [NIYABAINEN]: 'Niyabainen',
  [UEDAMA]: 'Uedama',
  [SIVALA]: 'Sivala',
  [OTHER]: 'Elsewhere',
};
const model = {
  byId: new Map(Object.entries(names).map(([id, name]) => [Number(id), { id: Number(id), name }])),
} as unknown as StarMapModel;
const trip = {
  rows: [JITA, PERIMETER, NIYABAINEN, UEDAMA, SIVALA].map((systemId) => ({ systemId })),
  stopIndexes: [2, 4],
} as unknown as MapTrip;

const at = (systemId: number) => ({ systemId, fetchedAt: new Date(clock.now), fromCache: false });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  clock.now = 10 * MINUTE_MS;
  vi.setSystemTime(clock.now);
  readLocation.mockReset();
  phone.value = false;
});

afterEach(() => vi.useRealTimers());

function mount(mapTrip: MapTrip | null, paused = false, selectedId: number | null = null) {
  const flyTo = vi.fn();
  const onResume = vi.fn();
  const api = {
    model,
    selectedId,
    trip: mapTrip,
    overlays: [],
    select: () => {},
    flyTo,
    register: () => () => {},
    height: 0,
    setBottomCover: () => {},
  } satisfies StarMapApi;
  const ui = (isPaused: boolean) => (
    <StarMapContext.Provider value={api}>
      <FollowStrip
        character={{ characterId: 1, name: 'Pilot A' } as CharacterRecord}
        model={model}
        paused={isPaused}
        onResume={onResume}
      />
    </StarMapContext.Provider>
  );
  const { rerender } = render(ui(paused));
  return {
    flyTo,
    onResume,
    setPaused: (next: boolean) => rerender(ui(next)),
    advance: (ms: number) => {
      clock.now += ms;
      vi.setSystemTime(clock.now);
      rerender(ui(paused));
    },
  };
}

describe('FollowStrip', () => {
  it('rereads the location every 5 s and flies to each new system', async () => {
    readLocation.mockResolvedValueOnce(at(JITA)).mockResolvedValueOnce(at(PERIMETER));
    const map = mount(trip);
    await waitFor(() => expect(map.flyTo).toHaveBeenLastCalledWith(JITA));

    map.advance(FOLLOW_POLL_MS);
    await waitFor(() => expect(map.flyTo).toHaveBeenLastCalledWith(PERIMETER));
    expect(readLocation).toHaveBeenCalledTimes(2);
    expect(map.flyTo).toHaveBeenCalledTimes(2);
  });

  it('stops flying while paused and flies again on Resume', async () => {
    readLocation.mockResolvedValue(at(JITA));
    const map = mount(trip, true);
    await screen.findByText(/Stop 1 of 2/);
    expect(map.flyTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Resume following' }));
    expect(map.onResume).toHaveBeenCalled();
    map.setPaused(false);
    expect(map.flyTo).toHaveBeenCalledWith(JITA);
    expect(screen.queryByRole('button', { name: 'Resume following' })).toBeNull();
  });

  it('leaves the camera on a selected system', async () => {
    readLocation.mockResolvedValue(at(JITA));
    const map = mount(trip, false, PERIMETER);
    await screen.findByText(/Stop 1 of 2/);
    expect(map.flyTo).not.toHaveBeenCalled();
  });

  it('shows the stop, the jumps left and the next three systems with their gate kills', async () => {
    readLocation.mockResolvedValue(at(PERIMETER));
    mount(trip);
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Stop 1 of 2 · 3 jumps left')
    );
    const next = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(next).toEqual([
      'Niyabainen: no gate kills, last 30 min',
      'Uedama: 3 kills within 300 km of the Sivala gate, 12m ago',
      'Sivala: gate kills unknown',
    ]);
  });

  it('says so off the route', async () => {
    readLocation.mockResolvedValue(at(OTHER));
    mount(trip);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Not on your route'));
    expect(screen.queryByRole('listitem')).toBeNull();
  });

  it('says the location is unknown when the read fails', async () => {
    readLocation.mockRejectedValue(new Error('down'));
    mount(null);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Location unknown'));
  });

  it('adds the age when the position came from cache', async () => {
    readLocation.mockResolvedValue({
      systemId: OTHER,
      fetchedAt: new Date(clock.now - 7 * MINUTE_MS),
      fromCache: true,
    });
    mount(null);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Elsewhere · 7m ago'));
  });

  it('names the current system when there is no trip', async () => {
    readLocation.mockResolvedValue(at(OTHER));
    mount(null);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Elsewhere'));
  });
});

describe('FollowSelect', () => {
  it('is disabled when no Character allows location reads', () => {
    render(<FollowSelect characters={[]} signedIn value={null} onChange={() => {}} />);
    const trigger = screen.getByRole('combobox', { name: 'Follow' });
    expect(trigger).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(trigger);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('is one icon button on a phone, pressed while following, picking from a menu', async () => {
    vi.useRealTimers();
    phone.value = true;
    const onChange = vi.fn();
    const pilots = [{ characterId: 7, name: 'Ava' }] as CharacterRecord[];
    const { rerender } = render(
      <FollowSelect characters={pilots} signedIn value={null} onChange={onChange} />
    );
    const user = userEvent.setup();
    const button = screen.getByRole('button', { name: 'Follow: Off' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await user.click(button);
    await user.click(await screen.findByRole('menuitemradio', { name: 'Ava' }));
    expect(onChange).toHaveBeenCalledWith(7);

    rerender(<FollowSelect characters={pilots} signedIn value={7} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Follow: Ava' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('explains on a phone why it cannot follow anyone', () => {
    phone.value = true;
    render(<FollowSelect characters={[]} signedIn={false} value={null} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Follow' })).toHaveAttribute('aria-disabled', 'true');
  });
});
