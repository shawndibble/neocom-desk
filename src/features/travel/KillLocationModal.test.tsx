import '@/i18n';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecentKillLocation, RecentKillView } from '@/engine/route/recentKills';
import { registerEntityInfoNavigator } from '@/stores/entityInfoNavigator';
import { KillLocationModal } from './KillLocationModal';

const { resolveNames, loadGroupNames } = vi.hoisted(() => ({
  resolveNames: vi.fn(),
  loadGroupNames: vi.fn(),
}));
vi.mock('@/features/character/names', () => ({ resolveNames }));
vi.mock('@/features/market/groupNames', () => ({ loadGroupNames }));
vi.mock('@/sde/loadSde', () => ({
  loadTypes: () =>
    Promise.resolve({
      '648': { name: 'Badger' },
      '670': { name: 'Capsule' },
      '4306': { name: 'Tornado' },
      '22456': { name: 'Sabre' },
      '2921': { name: '800mm Repeating Cannon' },
    }),
}));

const NOW = Date.parse('2026-09-30T05:30:00Z');

function kill(id: number, minutesAgo: number, extra: Partial<RecentKillView> = {}): RecentKillView {
  return {
    killmailId: id,
    time: NOW - minutesAgo * 60_000,
    locationId: 1,
    attackers: [],
    bubble: false,
    smartbomb: false,
    victim: { characterId: 100 + id, corporationId: 200, allianceId: null, shipTypeId: 648 },
    value: 412_000_000,
    ...extra,
  };
}

function location(
  name: string | null,
  kills: RecentKillView[],
  onPath = false
): RecentKillLocation {
  return {
    key: name ?? 'other',
    kind: name === null ? 'other' : 'stargate',
    name,
    onPath,
    count: kills.length,
    minutesSinceLast: 4,
    kills,
    hulls: [{ groupId: 1201, kills: kills.length }],
    bubble: false,
    smartbomb: false,
  };
}

const openInfo = vi.fn();
let release = () => {};

describe('KillLocationModal', () => {
  afterEach(() => release());

  beforeEach(() => {
    openInfo.mockReset();
    release = registerEntityInfoNavigator({
      open: openInfo,
      close: vi.fn(),
      back: vi.fn(),
      setTab: vi.fn(),
    });
    vi.useRealTimers();
    resolveNames.mockReset();
    loadGroupNames.mockReset();
    resolveNames.mockImplementation((ids: number[]) =>
      Promise.resolve(new Map(ids.map((id) => [id, `Name ${id}`])))
    );
    loadGroupNames.mockResolvedValue(new Map([[1201, 'Battlecruiser']]));
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
  });

  it('lists one location: victims by name, hull summary counting kills, newest first', async () => {
    render(
      <KillLocationModal
        open
        onClose={() => undefined}
        title="Stargate (Nourvukaiken) · Tama"
        zkillSystemId={30002813}
        hulls={[{ groupId: 1201, kills: 3 }]}
        locations={[
          location('Stargate (Nourvukaiken)', [
            kill(1, 4, { bubble: true }),
            kill(2, 19),
            kill(3, 32, { smartbomb: true }),
          ]),
        ]}
      />
    );
    expect(await screen.findByText('Name 101')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: /Stargate \(Nourvukaiken\) · Tama/ })).toBeVisible();
    expect(await screen.findByText('Battlecruiser on 3 of 3 kills')).toBeInTheDocument();
    expect(screen.getAllByText('Interdictor or HIC on the mail')).toHaveLength(2);
    expect(screen.getAllByText('Smartbombs involved')).toHaveLength(2);
    expect(resolveNames).toHaveBeenCalledTimes(1);
    const rows = screen.getAllByRole('button', { name: /Name 10/ });
    expect(rows[0]).toHaveAccessibleName(/Name 101/);
  });

  it('shows a kill older than an hour as hours and minutes', async () => {
    render(
      <KillLocationModal
        open
        onClose={() => undefined}
        title="Tama, last 24 hours"
        zkillSystemId={30002813}
        hulls={[{ groupId: 1201, kills: 2 }]}
        locations={[location('Stargate (Sivala)', [kill(1, 90), kill(2, 45)])]}
      />
    );
    expect(await screen.findByText(/^1h 30m ago/)).toBeInTheDocument();
    expect(screen.getByText(/^45m ago/)).toBeInTheDocument();
  });

  it('shows a section per location for the system, on-path gates first', async () => {
    render(
      <KillLocationModal
        open
        onClose={() => undefined}
        title="Tama, last hour"
        zkillSystemId={30002813}
        hulls={[{ groupId: 1201, kills: 3 }]}
        locations={[
          location('Stargate (Sivala)', [kill(5, 11)]),
          location('Stargate (Nourvukaiken)', [kill(1, 4), kill(2, 19)], true),
        ]}
      />
    );
    const headings = await screen.findAllByRole('heading', { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual([
      expect.stringContaining('Stargate (Nourvukaiken)'),
      expect.stringContaining('Stargate (Sivala)'),
    ]);
    expect(screen.getByText('3 kills at 2 places')).toBeInTheDocument();
  });

  it('opens a kill on its killmail', async () => {
    const user = userEvent.setup({ delay: null });
    render(
      <KillLocationModal
        open
        onClose={() => undefined}
        title="Stargate (X) · Tama"
        zkillSystemId={1}
        hulls={[]}
        locations={[location('Stargate (X)', [kill(1, 4)])]}
      />
    );
    await user.click(await screen.findByRole('button', { name: /Name 101/ }));
    expect(openInfo).toHaveBeenCalledWith({ kind: 'killmail', id: 1, hash: undefined });
  });

  it("lists a pilot's pod under the ship, each opening its own killmail", async () => {
    const user = userEvent.setup({ delay: null });
    const victim = { characterId: 101, corporationId: 200, allianceId: null };
    render(
      <KillLocationModal
        open
        onClose={() => undefined}
        title="Stargate (X) · Tama"
        zkillSystemId={1}
        hulls={[]}
        locations={[
          location('Stargate (X)', [
            kill(2, 7, { victim: { ...victim, shipTypeId: 670 }, value: 10_000 }),
            kill(1, 13, { victim: { ...victim, shipTypeId: 648 }, value: 3_000_000 }),
          ]),
        ]}
      />
    );
    const ship = await screen.findByRole('button', { name: /Name 101/ });
    const pod = screen.getByRole('button', { name: /Capsule/ });
    expect(ship).toHaveTextContent('Badger');
    expect(ship).toHaveTextContent('3M ISK');
    expect(ship.parentElement).toContainElement(pod);
    expect(pod).toHaveTextContent('10K ISK');
    await user.click(pod);
    expect(openInfo).toHaveBeenCalledWith({ kind: 'killmail', id: 2, hash: undefined });
  });

  it('leaves out a name that never resolved and invents nothing', async () => {
    resolveNames.mockResolvedValue(new Map());
    loadGroupNames.mockResolvedValue(new Map());
    render(
      <KillLocationModal
        open
        onClose={() => undefined}
        title="Stargate (X) · Tama"
        zkillSystemId={1}
        hulls={[{ groupId: 1201, kills: 1 }]}
        locations={[location('Stargate (X)', [kill(1, 4)])]}
      />
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Badger')).toBeInTheDocument();
    expect(within(dialog).queryByText(/Unknown/)).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/Battlecruiser/)).not.toBeInTheDocument();
    expect(within(dialog).getByText('1 kill')).toBeInTheDocument();
  });
});
