import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import '@/i18n';
import { RowActionsMenu } from '@/components/ui';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useWaypointDestination } from '@/stores/waypointDestination';

const postAutopilotWaypointMock = vi.hoisted(() => vi.fn());
vi.mock('@/esi/endpoints', () => ({ postAutopilotWaypoint: postAutopilotWaypointMock }));

const planMock = vi.hoisted(() => vi.fn());
vi.mock('./everyStep', () => ({
  LOCATION_ENDPOINTS: ['getCharacterLocation'],
  planEveryStep: planMock,
}));

import { SetWaypointMenuItem } from './SetWaypointMenuItem';

const ONE = 91;
const JITA_4_4 = 60003760;
const PLACE = 'Jita IV - Moon 4 - Caldari Navy Assembly Plant';
const WAYPOINT_SCOPE = 'esi-ui.write_waypoint.v1';

async function seed(scopes: string[]) {
  await db.characters.put({ characterId: ONE, name: 'Pilot One', ownerHash: 'oh', addedAt: 1 });
  await db.tokens.put({
    characterId: ONE,
    accessToken: 'a',
    refreshToken: 'r',
    expiresAt: Date.now() + 3_600_000,
    scopes,
  });
}

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname + location.search}</p>;
}

function openMenu(locationId = JITA_4_4) {
  render(
    <MemoryRouter>
      <RowActionsMenu
        name="row"
        items={<SetWaypointMenuItem locationId={locationId} placeName={PLACE} />}
      >
        <div>row</div>
      </RowActionsMenu>
      <Where />
    </MemoryRouter>
  );
  fireEvent.contextMenu(screen.getByText('row'));
}

async function chooseDestinationOnly() {
  await userEvent.click(screen.getByRole('menuitem', { name: /Set waypoint in game|Replace/ }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Destination only' }));
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'onLine');
});

beforeEach(async () => {
  vi.clearAllMocks();
  useWaypointDestination.setState({ markedAt: {} });
  postAutopilotWaypointMock.mockResolvedValue({ data: null });
  await db.characters.clear();
  await db.tokens.clear();
  useActiveCharacter.setState({ activeCharacterId: ONE, hydrated: true });
});

describe('SetWaypointMenuItem', () => {
  it("sets the place as the client's destination and says so in the open menu", async () => {
    await seed([WAYPOINT_SCOPE]);
    openMenu();

    const item = await screen.findByRole('menuitem', { name: 'Set waypoint in game' });
    await waitFor(() => expect(item).not.toHaveAttribute('aria-disabled'));
    await chooseDestinationOnly();

    expect(await screen.findByRole('status')).toHaveTextContent(`Destination set to ${PLACE}`);
    expect(postAutopilotWaypointMock.mock.calls).toEqual([
      [ONE, JITA_4_4, { clearOtherWaypoints: true }],
    ]);
  });

  it('sends the route system by system from the submenu', async () => {
    await seed([WAYPOINT_SCOPE, 'esi-location.read_location.v1']);
    planMock.mockResolvedValue({ kind: 'route', waypoints: [30000144, JITA_4_4], cutOff: null });
    openMenu();

    await userEvent.click(await screen.findByRole('menuitem', { name: 'Set waypoint in game' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Every waypoint' }));

    await waitFor(() => expect(postAutopilotWaypointMock).toHaveBeenCalledTimes(2));
    expect(postAutopilotWaypointMock.mock.calls.map((call) => call[1])).toEqual([
      30000144,
      JITA_4_4,
    ]);
  });

  it('offers Add only once a destination is set, and renames Set to Replace', async () => {
    await seed([WAYPOINT_SCOPE]);
    render(
      <MemoryRouter>
        <RowActionsMenu
          name="row"
          items={
            <>
              <SetWaypointMenuItem locationId={JITA_4_4} placeName={PLACE} />
              <SetWaypointMenuItem locationId={JITA_4_4} placeName={PLACE} mode="add" />
            </>
          }
        >
          <div>row</div>
        </RowActionsMenu>
      </MemoryRouter>
    );
    fireEvent.contextMenu(screen.getByText('row'));

    expect(await screen.findByRole('menuitem', { name: 'Set waypoint in game' })).toBeVisible();
    expect(screen.queryByRole('menuitem', { name: 'Add waypoint in game' })).toBeNull();

    await chooseDestinationOnly();
    expect(await screen.findByRole('menuitem', { name: 'Add waypoint in game' })).toBeVisible();
  });

  it('adds the place as the next stop without clearing the route or offering View route', async () => {
    await seed([WAYPOINT_SCOPE]);
    useWaypointDestination.getState().mark(ONE);
    render(
      <MemoryRouter>
        <RowActionsMenu
          name="row"
          items={<SetWaypointMenuItem locationId={JITA_4_4} placeName={PLACE} mode="add" />}
        >
          <div>row</div>
        </RowActionsMenu>
      </MemoryRouter>
    );
    fireEvent.contextMenu(screen.getByText('row'));

    const item = await screen.findByRole('menuitem', { name: 'Add waypoint in game' });
    await waitFor(() => expect(item).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(item);

    expect(await screen.findByRole('status')).toHaveTextContent(`${PLACE} added to your route`);
    expect(postAutopilotWaypointMock.mock.calls).toEqual([
      [ONE, JITA_4_4, { clearOtherWaypoints: false }],
    ]);
    expect(screen.queryByRole('menuitem', { name: /view route/i })).toBeNull();
  });

  it('leaves View route out when the menu places it itself', async () => {
    await seed([WAYPOINT_SCOPE]);
    render(
      <MemoryRouter>
        <RowActionsMenu
          name="row"
          items={
            <SetWaypointMenuItem locationId={JITA_4_4} placeName={PLACE} withViewRoute={false} />
          }
        >
          <div>row</div>
        </RowActionsMenu>
      </MemoryRouter>
    );
    fireEvent.contextMenu(screen.getByText('row'));

    expect(await screen.findByRole('menuitem', { name: 'Set waypoint in game' })).toBeVisible();
    expect(screen.queryByRole('menuitem', { name: /view route/i })).toBeNull();
  });

  it('reports a refusal in the menu rather than failing silently', async () => {
    await seed([WAYPOINT_SCOPE]);
    const { EsiError } = await import('@/esi/errors');
    postAutopilotWaypointMock.mockRejectedValue(new EsiError(520, 'Character is not online'));
    openMenu();

    const item = await screen.findByRole('menuitem', { name: 'Set waypoint in game' });
    await waitFor(() => expect(item).not.toHaveAttribute('aria-disabled'));
    await chooseDestinationOnly();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Waypoints not set: Character is not online'
    );
  });

  it('says it is offline in the menu when the request never left the browser', async () => {
    await seed([WAYPOINT_SCOPE]);
    postAutopilotWaypointMock.mockRejectedValue(new TypeError('Failed to fetch'));
    openMenu();
    await screen.findByRole('menuitem', { name: 'Set waypoint in game' });
    await chooseDestinationOnly();

    expect(await screen.findByRole('alert')).toHaveTextContent("You're offline");
  });

  it('still shows the result when the connection drops mid-send', async () => {
    await seed([WAYPOINT_SCOPE]);
    let fail!: (err: unknown) => void;
    postAutopilotWaypointMock.mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = reject;
      })
    );
    openMenu();
    await screen.findByRole('menuitem', { name: 'Set waypoint in game' });
    await chooseDestinationOnly();
    expect(await screen.findByText('Setting waypoint…')).toBeInTheDocument();

    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByText('Setting waypoint…')).toBeInTheDocument();
    await act(async () => fail(new TypeError('Failed to fetch')));

    expect(await screen.findByRole('alert')).toHaveTextContent("You're offline");
  });

  it('stays inert while offline, without blaming the Character', async () => {
    await seed([WAYPOINT_SCOPE]);
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    openMenu();

    const item = await screen.findByRole('menuitem', { name: 'Set waypoint in game' });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(item);
    expect(postAutopilotWaypointMock).not.toHaveBeenCalled();
  });

  it('stays inert for a Character without the waypoint scope', async () => {
    await seed(['esi-location.read_location.v1']);
    openMenu();

    await waitFor(() =>
      expect(screen.getByRole('menuitem', { name: 'Set waypoint in game' })).toHaveAttribute(
        'aria-disabled',
        'true'
      )
    );
    await userEvent.click(screen.getByRole('menuitem', { name: 'Set waypoint in game' }));

    expect(postAutopilotWaypointMock).not.toHaveBeenCalled();
  });

  it('offers View route to the place, opening Route Safety with its system as the stop', async () => {
    const user = userEvent.setup();
    openMenu(30000142);

    await user.click(await screen.findByRole('menuitem', { name: 'View route' }));

    await waitFor(() =>
      expect(screen.getByTestId('where')).toHaveTextContent('/travel/route?stops=30000142')
    );
  });
});
