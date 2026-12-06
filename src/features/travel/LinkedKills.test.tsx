import '@/i18n';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LinkedKillGroup } from '@/engine/route/linkedKills';
import { LinkedKillsLines, LinkedKillsMapLine } from './LinkedKills';

const NOW = Date.parse('2026-12-05T12:00:00Z');
const AMAMAKE = 30002537;
const OSOGGUR = 30002542;
const AUGA = 30002540;

const { useLinkedKills } = vi.hoisted(() => ({ useLinkedKills: vi.fn() }));
vi.mock('./useLinkedKills', () => ({ useLinkedKills }));
vi.mock('@/lib/useNow', () => ({ useNow: () => NOW }));
vi.mock('@/features/character/names', () => ({ resolveNames: () => Promise.resolve(new Map()) }));
vi.mock('@/features/market/groupNames', () => ({
  loadGroupNames: () => Promise.resolve(new Map()),
}));
vi.mock('@/sde/loadSde', () => ({
  loadTypes: () =>
    Promise.resolve({
      '22456': { name: 'Sabre' },
      '29990': { name: 'Loki' },
      '648': { name: 'Badger' },
    }),
}));
vi.mock('@/features/route/useSolarSystems', () => ({
  useSolarSystemIndex: () =>
    new Map([
      [AMAMAKE, { id: AMAMAKE, name: 'Amamake', security: 0.4, regionId: 1 }],
      [OSOGGUR, { id: OSOGGUR, name: 'Osoggur', security: 0.3, regionId: 1 }],
      [AUGA, { id: AUGA, name: 'Auga', security: 0.3, regionId: 1 }],
    ]),
}));

function kill(id: number, systemId: number, minutesAgo: number) {
  return {
    killmailId: id,
    systemId,
    time: NOW - minutesAgo * 60_000,
    locationId: null,
    attackers: [{ characterId: 1, shipTypeId: 22456 }],
    victim: { characterId: 500 + id, corporationId: null, allianceId: null, shipTypeId: 648 },
  };
}

const GROUP: LinkedKillGroup = {
  id: 4,
  pilots: 6,
  kills: [kill(4, AUGA, 7), kill(3, OSOGGUR, 12), kill(2, OSOGGUR, 15), kill(1, AMAMAKE, 20)],
  systems: 3,
  firstTime: NOW - 20 * 60_000,
  lastTime: NOW - 7 * 60_000,
  lastSystemId: AUGA,
  lastJumps: 2,
  ships: [
    { shipTypeId: 22456, pilots: 4 },
    { shipTypeId: 29990, pilots: 2 },
  ],
};

const LINE =
  'The same 6 pilots: 4 kills in 3 systems in the last 20 minutes. Last seen in Auga, 2 jumps from your route, 7 minutes ago.';

beforeEach(() => useLinkedKills.mockReset());

describe('LinkedKillsLines', () => {
  it('renders nothing when no group is near the route', () => {
    useLinkedKills.mockReturnValue([]);
    const { container } = render(<LinkedKillsLines routeIds={[AMAMAKE]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('states the group as one line with its ships', async () => {
    useLinkedKills.mockReturnValue([GROUP]);
    render(<LinkedKillsLines routeIds={[AMAMAKE]} />);
    expect(await screen.findByText(/Ships: Sabre, Loki\./)).toBeInTheDocument();
    expect(screen.getByText(/The same 6 pilots/).textContent).toContain(LINE);
  });

  it('uses singular forms and "on your route" at 0 jumps', () => {
    useLinkedKills.mockReturnValue([
      {
        ...GROUP,
        pilots: 1,
        lastJumps: 0,
        firstTime: NOW - 60_000,
        lastTime: NOW - 60_000,
        ships: [],
      },
    ]);
    render(<LinkedKillsLines routeIds={[AMAMAKE]} />);
    expect(screen.getByText(/The same pilot:/).textContent).toBe(
      'The same pilot: 4 kills in 3 systems in the last minute. Last seen in Auga, on your route, 1 minute ago.'
    );
  });

  it('shows at most three groups', () => {
    useLinkedKills.mockReturnValue(
      [1, 2, 3, 4].map((n) => ({
        ...GROUP,
        id: n,
        kills: GROUP.kills.map((k) => ({ ...k, killmailId: k.killmailId * 10 + n })),
      }))
    );
    render(<LinkedKillsLines routeIds={[AMAMAKE]} />);
    expect(screen.getAllByRole('button', { name: '4 kills' })).toHaveLength(3);
  });

  it('opens the kills by system from the kill count', async () => {
    useLinkedKills.mockReturnValue([GROUP]);
    render(<LinkedKillsLines routeIds={[AMAMAKE]} />);
    await userEvent.click(screen.getByRole('button', { name: '4 kills' }));
    const dialog = await screen.findByRole('dialog', { name: 'The same 6 pilots, last hour' });
    const headings = within(dialog).getAllByRole('heading', { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual([
      expect.stringContaining('Amamake'),
      expect.stringContaining('Auga'),
      expect.stringContaining('Osoggur'),
    ]);
    expect(headings[0]).toHaveTextContent('On your route');
    expect(headings[2]).toHaveTextContent('2 kills');
    expect(within(dialog).queryByText('System on zKillboard')).not.toBeInTheDocument();
  });

  it('keeps the opened kill list as it was while groups reload or age out', async () => {
    useLinkedKills.mockReturnValue([GROUP]);
    const { rerender } = render(<LinkedKillsLines routeIds={[AMAMAKE]} />);
    await userEvent.click(screen.getByRole('button', { name: '4 kills' }));
    const newer = { ...GROUP, id: 9, kills: [kill(9, AMAMAKE, 1), ...GROUP.kills] };
    useLinkedKills.mockReturnValue([newer]);
    rerender(<LinkedKillsLines routeIds={[AMAMAKE]} />);
    const dialog = screen.getByRole('dialog', { name: 'The same 6 pilots, last hour' });
    expect(within(dialog).getByText('4 kills at 3 places')).toBeInTheDocument();
    useLinkedKills.mockReturnValue([]);
    rerender(<LinkedKillsLines routeIds={[AMAMAKE]} />);
    expect(
      screen.getByRole('dialog', { name: 'The same 6 pilots, last hour' })
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /close/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('leaves out the jumps when the last system has no gate route to the trip', () => {
    useLinkedKills.mockReturnValue([{ ...GROUP, lastJumps: null }]);
    render(<LinkedKillsLines routeIds={[AMAMAKE]} />);
    expect(screen.getByText(/The same 6 pilots/).textContent).toBe(
      'The same 6 pilots: 4 kills in 3 systems in the last 20 minutes. Last seen in Auga, 7 minutes ago.'
    );
  });
});

describe('LinkedKillsMapLine', () => {
  it('states the newest group as plain text, with no control', () => {
    useLinkedKills.mockReturnValue([GROUP]);
    render(<LinkedKillsMapLine routeIds={[AMAMAKE]} />);
    expect(screen.getByText(/The same 6 pilots/).textContent).toBe(LINE);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders nothing without a group', () => {
    useLinkedKills.mockReturnValue([]);
    const { container } = render(<LinkedKillsMapLine routeIds={[AMAMAKE]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
