import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import type { TripPlan } from '@/engine/market/haulingPlan';
import { TRADE_HUBS } from '@/market/hubs';
import { HaulingLoopPanel } from './HaulingLoopPanel';
import type { HaulingLoopState } from './useHaulingLoop';

const hub = (id: string) => TRADE_HUBS.find((h) => h.id === id)!;
const JITA = hub('jita');
const AMARR = hub('amarr');

function trip(profit: number, items: number): TripPlan {
  return {
    lines:
      items === 0
        ? []
        : [
            {
              typeId: 1,
              name: 'Scorch M',
              quantity: 500,
              volumeM3: 500,
              cost: 1_000_000,
              profit,
              maxBuyPrice: null,
              selected: true,
              limitedBy: 'none',
              placements: [],
            },
          ],
    totals: { volumeM3: items * 500, cost: 1_000_000, profit, items },
    binding: null,
    holds: [],
  };
}

const ready: HaulingLoopState = {
  status: 'ready',
  loop: {
    legs: [
      {
        from: 'jita',
        to: 'amarr',
        jumps: 9,
        plan: { profit: 9_000_000, cost: 1, trip: trip(9_000_000, 1) },
      },
      { from: 'amarr', to: 'jita', jumps: 9, plan: { profit: 0, cost: 0, trip: trip(0, 0) } },
    ],
    profit: 9_000_000,
    jumps: 18,
    iskPerJump: 500_000,
  },
  hubOf: (id) => TRADE_HUBS.find((h) => h.id === id),
  startSystemId: JITA.systemId,
  startHub: JITA,
  located: false,
  fetchedAt: 0,
  preference: 'shortest',
};

function renderPanel(state: HaulingLoopState, budgetSet = false) {
  return render(
    <MemoryRouter>
      <HaulingLoopPanel state={state} refresh={() => {}} railShown budgetSet={budgetSet} />
    </MemoryRouter>
  );
}

describe('HaulingLoopPanel', () => {
  it('asks for two hubs before it plans', () => {
    renderPanel({ status: 'idle' });
    expect(screen.getByText('Pick at least two hubs to plan a loop.')).toBeTruthy();
  });

  it('lists every leg, marks the empty one, and opens the first carrying leg in the rail', () => {
    renderPanel(ready);
    expect(screen.getByText('Jita → Amarr')).toBeTruthy();
    expect(screen.getByText('empty')).toBeTruthy();
    expect(screen.getByText('Leg 1: Jita → Amarr')).toBeTruthy();
    expect(screen.getByText('500,000 ISK/jump')).toBeTruthy();
    expect(screen.getByText(/Your location is unknown/)).toBeTruthy();
  });

  it('flies the loop in Route Safety from the start, through each hub station, and back', () => {
    renderPanel(ready);
    const href = screen.getByRole('link', { name: 'Fly in Route Safety' }).getAttribute('href');
    expect(href).toBe(
      `/travel/route?from=${JITA.systemId}&pref=shortest&stops=${AMARR.systemId}%3A${AMARR.stationId}&ret=1`
    );
  });

  it('says how Max spend is shared only when it is set', () => {
    renderPanel(ready, true);
    expect(screen.getByText(/Earlier legs spend first/)).toBeTruthy();
  });
});
