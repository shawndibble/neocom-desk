import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import '@/i18n';
import type { RouteSafetySummary } from '@/engine/route/routeSafety';
import type { AnsiblexGate } from '@/engine/route/ansiblex';
import { LegBody } from './LegWays';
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

const JUMP = { jumps: 4, totalLy: 15.1, fuel: 1200, fatigueMinutes: 26, arriveMinutes: 7 };
const BRIDGE = { from: 1, to: 2, gate: { name: '' } as AnsiblexGate };

function renderLeg(ways: RouteSafetyWay[], gateLegsOnly = true, number = 1, jumpStartLeg = 1) {
  const leg: RouteSafetyLeg = {
    from: 1,
    to: 2,
    rows: [],
    summary: summary(10),
    ways,
    pin: '',
    pinNote: null,
  };
  render(
    <LegBody
      leg={leg}
      number={number}
      multiStop={false}
      nameOf={(id) => `S${id}`}
      now={0}
      holes="ready"
      bridges="off"
      onSetUpBridges={() => undefined}
      jumpStartNote="Assumes no current jump fatigue."
      jumpStartLeg={jumpStartLeg}
      gateLegsOnly={gateLegsOnly}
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
    expect(box).toHaveTextContent('Assumes no current jump fatigue.');
    expect(box).toHaveTextContent('Autopilot time counts gate legs only.');
    expect(screen.getAllByText('Autopilot time counts gate legs only.')).toHaveLength(1);
  });

  it('leaves the gate-legs note out while no trip time is shown', () => {
    renderLeg([way({ kind: 'jump', jump: JUMP, inUse: true }), way({})], false);
    expect(screen.queryByText('Autopilot time counts gate legs only.')).toBeNull();
  });

  it('gives the fatigue note to the first leg that jumps, not always leg 1', () => {
    renderLeg([way({ kind: 'jump', jump: JUMP, inUse: true }), way({})], true, 2, 2);
    expect(screen.getByText('Assumes no current jump fatigue.')).toBeInTheDocument();
  });

  it('leaves the fatigue note off a later jumping leg', () => {
    renderLeg([way({ kind: 'jump', jump: JUMP, inUse: true }), way({})], true, 3, 2);
    expect(screen.queryByText('Assumes no current jump fatigue.')).toBeNull();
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
    expect(screen.getByText('By gate').closest('p')).toHaveTextContent('By gate 9·Ansiblex 1');
  });

  it('adds no line for a gate-only route', () => {
    renderLeg([way({ inUse: true })]);
    expect(screen.queryByText('By gate')).toBeNull();
  });
});
