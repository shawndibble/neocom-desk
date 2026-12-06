import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import type { RouteSafetySummary } from '@/engine/route/routeSafety';
import type { AnsiblexGate } from '@/engine/route/ansiblex';
import { LegBody, TripJumpTotals } from './LegWays';
import { TripLegs } from './TripLegs';
import type { RouteSafetyLeg, RouteSafetyWay } from './useRouteSafety';

const summary = (jumps: number): RouteSafetySummary => ({
  jumps,
  highsec: jumps + 1,
  lowsec: 0,
  nullsec: 0,
  lowestSecurity: 0.5,
  shipKills: 0,
  podKills: 0,
  chokepoints: [],
});

const way = (overrides: Partial<RouteSafetyWay>): RouteSafetyWay => ({
  kind: 'gates',
  pin: null,
  summary: summary(10),
  holes: [],
  bridges: [],
  jump: null,
  inUse: false,
  ...overrides,
});

const JUMP = {
  jumps: 4,
  totalLy: 15.1,
  fuel: 1200,
  fatigueMinutes: 26,
  arriveMinutes: 7,
  waits: [],
};
const BRIDGE = { from: 1, to: 2, gate: { name: '' } as AnsiblexGate };

const legOf = (ways: RouteSafetyWay[], from = 1, to = 2): RouteSafetyLeg => ({
  from,
  to,
  rows: null,
  summary: summary(10),
  ways,
  pin: '',
  pinNote: null,
});

const NOTE = 'Assumes no current jump fatigue.';

const cost = (label: string) =>
  screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent;

function renderLeg(ways: RouteSafetyWay[]) {
  const leg = legOf(ways);
  render(
    <LegBody
      leg={leg}
      number={1}
      multiStop={false}
      nameOf={(id) => `S${id}`}
      now={0}
      holes="ready"
      bridges="off"
      onSetUpBridges={() => undefined}
      startNote={NOTE}
      onUse={() => undefined}
    >
      <p>table</p>
    </LegBody>
  );
}

describe('LegBody › how the route is flown', () => {
  it('states the in-use way’s costs and notes once, in its box', () => {
    renderLeg([way({ kind: 'jump', jump: JUMP, inUse: true }), way({ summary: summary(24) })]);

    const panel = within(screen.getByRole('region', { name: 'Ways to fly leg 1' }));
    const box = panel.getByText('In use').closest('li')!;
    expect(box).toHaveTextContent('By gate 6');
    expect(box).toHaveTextContent('Jump drive 4 · 15.1 ly');
    expect(box).toHaveTextContent('Fuel 1,200 isotopes');
    expect(box).toHaveTextContent('Arrive ~7m');
    expect(box).toHaveTextContent(NOTE);
    expect(screen.getAllByText(/cyno or beacon/)).toHaveLength(1);
  });

  it('keeps the jump notes off a jump way that is not in use, and labels its drive and fuel', () => {
    renderLeg([way({ inUse: true }), way({ kind: 'jump', jump: JUMP })]);
    expect(cost('Jump drive')).toBe('4 · 15.1 ly');
    expect(cost('Fuel')).toBe('1,200 isotopes');
    expect(screen.queryByText(/cyno or beacon/)).toBeNull();
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  it('keeps a lone jump way’s notes with its one-line costs', () => {
    renderLeg([way({ kind: 'jump', jump: JUMP, inUse: true })]);
    expect(screen.queryByRole('region', { name: 'Ways to fly leg 1' })).toBeNull();
    expect(screen.getByText(/cyno or beacon is lit at S2/)).toBeInTheDocument();
    expect(screen.getByText('Assumes no current jump fatigue.')).toBeInTheDocument();
  });

  it('puts the costs on one line when there is only one way', () => {
    renderLeg([way({ kind: 'ansiblex', bridges: [BRIDGE], inUse: true })]);

    expect(screen.queryByRole('region', { name: 'Ways to fly leg 1' })).toBeNull();
    expect(cost('By gate')).toBe('9');
    expect(cost('Ansiblex')).toBe('1');
  });

  it('adds no line for a gate-only route', () => {
    renderLeg([way({ inUse: true })]);
    expect(screen.queryByText('By gate')).toBeNull();
  });
});

describe('TripLegs › jump fatigue note', () => {
  it('gives the start note to leg 1 only, the one leg planned from it', async () => {
    const user = userEvent.setup();
    const jumping = () => [way({ kind: 'jump', jump: JUMP, inUse: true }), way({})];
    render(
      <MemoryRouter>
        <TripLegs
          legs={[legOf(jumping()), legOf(jumping(), 2, 3)]}
          nameOf={(id) => `S${id}`}
          killWindow={{
            day: false,
            onToggle: () => undefined,
            killsOf: () => ({ status: 'loading' }),
          }}
          avoidAction={() => null}
          ways={{
            now: 0,
            holes: 'ready',
            bridges: 'off',
            onSetUpBridges: () => undefined,
            startNote: NOTE,
          }}
          onUse={() => undefined}
        />
      </MemoryRouter>
    );
    await user.click(screen.getByRole('button', { name: /^Leg 2/ }));

    expect(screen.getAllByText(/cyno or beacon/)).toHaveLength(2);
    expect(screen.getAllByText(NOTE)).toHaveLength(1);
    const leg1 = within(screen.getByRole('region', { name: 'Ways to fly leg 1' }));
    expect(leg1.getByText(NOTE)).toBeInTheDocument();
  });
});

describe('TripLegs › wait before each jump', () => {
  const row = (systemId: number) => ({
    systemId,
    name: `S${systemId}`,
    security: -0.4,
    band: null,
    regionId: null,
    regionName: null,
    jumps: 0,
    shipKills: 0,
    podKills: 0,
    npcKills: 0,
    chokepoint: false,
    entry: systemId === 1 ? null : { kind: 'jump' as const, distanceLy: 4 },
  });

  it('shows the wait on the landing the pilot sits at, and none that rounds to zero', () => {
    const jump = {
      ...JUMP,
      waits: [
        { systemId: 2, minutes: 5.4 },
        { systemId: 3, minutes: 0.2 },
      ],
    };
    render(
      <MemoryRouter>
        <TripLegs
          legs={[
            { ...legOf([way({ kind: 'jump', jump, inUse: true })]), rows: [1, 2, 3, 4].map(row) },
          ]}
          nameOf={(id) => `S${id}`}
          killWindow={{
            day: false,
            onToggle: () => undefined,
            killsOf: () => ({ status: 'loading' }),
          }}
          avoidAction={() => null}
          ways={{ now: 0, holes: 'ready', bridges: 'off', onSetUpBridges: () => undefined }}
          onUse={() => undefined}
        />
      </MemoryRouter>
    );

    expect(screen.getAllByText(/^wait /).map((el) => el.textContent)).toEqual(['wait 5m']);
    expect(screen.getByText('wait 5m').closest('tr')).toHaveTextContent('S2');
  });
});

describe('TripJumpTotals', () => {
  it('states the whole trip’s jump fuel and arrival', () => {
    render(<TripJumpTotals jump={{ ...JUMP, fuel: 3000, arriveMinutes: 95 }} />);
    expect(cost('Fuel')).toBe('3,000 isotopes');
    expect(cost('Arrive')).toBe('~1h 35m');
  });
});
