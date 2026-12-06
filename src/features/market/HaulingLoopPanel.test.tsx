import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import type { CarryLegPlan, CarryLine } from '@/engine/market/haulingCarry';
import { TRADE_HUBS } from '@/market/hubs';
import { HaulingLoopPanel } from './HaulingLoopPanel';
import type { HaulingLoopState } from './useHaulingLoop';

const hub = (id: string) => TRADE_HUBS.find((h) => h.id === id)!;
const JITA = hub('jita');
const AMARR = hub('amarr');
const DODIXIE = hub('dodixie');

function line(over: Partial<CarryLine>): CarryLine {
  return {
    typeId: 1,
    name: 'Scorch M',
    quantity: 500,
    volumeM3: 500,
    cost: 1_000_000,
    profit: 9_000_000,
    maxBuyPrice: null,
    selected: true,
    limitedBy: 'none',
    placements: [],
    buyAt: 'jita',
    sellAt: 'amarr',
    ...over,
  };
}

function plan(bought: CarryLine[], carriedIn: CarryLine[] = []): CarryLegPlan {
  return {
    profit: bought.reduce((sum, l) => sum + l.profit, 0),
    cost: bought.reduce((sum, l) => sum + l.cost, 0),
    bought,
    carriedIn,
    holds: [],
    binding: null,
  };
}

const drones = line({ typeId: 2, name: 'Hobgoblin I', sellAt: 'dodixie', profit: 1 });

const ready: HaulingLoopState = {
  status: 'ready',
  loop: {
    legs: [
      { from: 'jita', to: 'amarr', jumps: 9, plan: plan([line({}), drones]) },
      { from: 'amarr', to: 'dodixie', jumps: 9, plan: plan([], [drones]) },
      { from: 'dodixie', to: 'jita', jumps: 9, plan: plan([]) },
    ],
    profit: 9_000_001,
    jumps: 27,
    iskPerJump: 333_333,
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
      <HaulingLoopPanel
        state={state}
        refresh={() => {}}
        budgetSet={budgetSet}
        cargoSet={false}
        cargoControl={<button type="button">Ship</button>}
      />
    </MemoryRouter>
  );
}

describe('HaulingLoopPanel', () => {
  it('asks for two hubs before it plans', () => {
    renderPanel({ status: 'idle' });
    expect(screen.getByText('Pick at least two hubs to plan a loop.')).toBeTruthy();
  });

  it('offers the ship picker while the lanes still scan', () => {
    renderPanel({ status: 'loading', done: 0, total: 6 });
    expect(screen.getByRole('button', { name: 'Ship' })).toBeTruthy();
  });

  it('says what limited the loads for the whole loop, not only the open leg', () => {
    const legs = ready.status === 'ready' ? ready.loop!.legs : [];
    renderPanel({
      ...ready,
      loop: {
        ...ready.loop!,
        legs: legs.map((leg, i) =>
          i === 1 && leg.plan ? { ...leg, plan: { ...leg.plan, binding: 'space' as const } } : leg
        ),
      },
    } as HaulingLoopState);
    expect(screen.getByText('The hold is full; space is the limit.')).toBeTruthy();
  });

  it('lists every leg, marks the empty one, and opens the first carrying leg below', () => {
    renderPanel(ready);
    expect(screen.getByText('empty')).toBeTruthy();
    expect(screen.getByText('Leg 1: Jita → Amarr')).toBeTruthy();
    expect(screen.getByText('333,333')).toBeTruthy();
    expect(screen.getByText(/Your location is unknown/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ship' })).toBeTruthy();
  });

  it('marks an item that rides past the next hub and lists it as carried in on the next leg', () => {
    renderPanel(ready);
    expect(screen.getByText('(carry on)')).toBeTruthy();
    expect(screen.getByText(/2 items to buy · 1 carries on/)).toBeTruthy();
    fireEvent.click(screen.getByText('Amarr → Dodixie'));
    expect(screen.getByText('Leg 2: Amarr → Dodixie')).toBeTruthy();
    expect(screen.getAllByText('Carried in: 1 item').length).toBeGreaterThan(0);
    expect(screen.getByText('Nothing to buy on this leg.')).toBeTruthy();
  });

  it('flies the loop in Route Safety from the start, through each hub station, and back', () => {
    renderPanel(ready);
    const href = screen.getByRole('link', { name: 'Fly in Route Safety' }).getAttribute('href');
    expect(href).toBe(
      `/travel/route?from=${JITA.systemId}&pref=shortest&stops=${AMARR.systemId}%3A${AMARR.stationId}%2C${DODIXIE.systemId}%3A${DODIXIE.stationId}&ret=1`
    );
  });

  it('says how Max spend is shared only when it is set', () => {
    renderPanel(ready, true);
    expect(screen.getByText(/Earlier legs spend first/)).toBeTruthy();
  });
});
