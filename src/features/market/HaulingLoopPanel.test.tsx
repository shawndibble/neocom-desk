import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { CarryLegPlan, CarryLine } from '@/engine/market/haulingCarry';
import { TRADE_HUBS } from '@/market/hubs';
import { HaulingLoopPanel, type LoopFill } from './HaulingLoopPanel';
import { withItemActions } from './__fixtures__/itemActions';
import type { InstantHaulingScanRow } from './haulingData';
import { toViewRows } from './haulingView';
import type { HaulingLoopState, LoopEditing } from './useHaulingLoop';
import type { OrderSlots } from './useOrderSlots';

const clipboard = vi.hoisted(() => ({ text: '' }));
vi.mock('@/lib/clipboard', () => ({
  writeToClipboard: (text: string) => {
    clipboard.text = text;
    return Promise.resolve();
  },
}));

const hub = (id: string) => TRADE_HUBS.find((h) => h.id === id)!;
const JITA = hub('jita');
const AMARR = hub('amarr');
const DODIXIE = hub('dodixie');

const FEES = {
  accountingLevel: 5,
  brokerRelationsLevel: 4,
  standing: { factionStanding: 0, corpStanding: 0 },
};

function viewRow(typeId: number, name: string) {
  const row: InstantHaulingScanRow = {
    mode: 'instant',
    typeId,
    name,
    fromHub: JITA,
    toHub: AMARR,
    groupId: 60,
    categoryId: 7,
    unitVolumeM3: 1,
    buyLadder: [{ price: 100, units: 30, orders: 1 }],
    destLadder: [],
    destBuyLadder: [{ price: 130, units: 30, orders: 1 }],
  };
  return toViewRows([row], () => FEES)[0]!;
}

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
    candidate: viewRow(over.typeId ?? 1, over.name ?? 'Scorch M').candidate,
    ...over,
  };
}

function plan(
  bought: CarryLine[],
  carriedIn: CarryLine[] = [],
  unticked: CarryLine[] = []
): CarryLegPlan {
  return {
    profit: bought.reduce((sum, l) => sum + l.profit, 0),
    cost: bought.reduce((sum, l) => sum + l.cost, 0),
    bought,
    unticked,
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
    skipped: [],
  },
  hubOf: (id) => TRADE_HUBS.find((h) => h.id === id),
  startSystemId: JITA.systemId,
  startHub: JITA,
  located: false,
  rowOf: (l) => (l.typeId === 1 ? viewRow(1, 'Scorch M') : undefined),
  fetchedAt: 0,
  preference: 'shortest',
};

function renderPanel(
  state: HaulingLoopState,
  budgetSet = false,
  orderSlots: OrderSlots | null = null,
  fill: LoopFill | null = null,
  editing: LoopEditing = { locked: false, edit: () => {}, replan: () => {} }
) {
  return render(
    withItemActions(
      <MemoryRouter>
        <HaulingLoopPanel
          state={state}
          refresh={() => {}}
          budgetSet={budgetSet}
          cargoSet={false}
          orderSlots={orderSlots}
          fill={fill}
          editing={editing}
          cargoControl={<button type="button">Ship</button>}
        />
      </MemoryRouter>
    )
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
    expect(screen.getByText('empty · nothing worth carrying')).toBeTruthy();
    expect(screen.getByText('Buy at Jita')).toBeTruthy();
    expect(screen.getByText('333,333')).toBeTruthy();
    expect(screen.getByText(/Your location is unknown/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ship' })).toBeTruthy();
  });

  it('shows the line’s own margin under a bought item’s profit', () => {
    renderPanel(ready);
    expect(screen.getByText('+900.0% margin')).toBeTruthy();
  });

  it('shows what each leg sells for, so sales minus spend is the loop profit', () => {
    renderPanel(ready);
    expect(screen.getByText('10,000,000')).toBeTruthy();
    expect(screen.getByText('1,000,001')).toBeTruthy();
    expect(screen.getAllByText('2,000,000').length).toBeGreaterThan(0);
  });

  it('names a picked hub the loop skips', () => {
    renderPanel({
      ...ready,
      loop: { ...ready.loop!, skipped: [{ hub: 'rens', reason: 'earnsLess' }] },
    } as HaulingLoopState);
    expect(screen.getByText('Skipped Rens: the loop earns more per jump without it.')).toBeTruthy();
  });

  it('says a skipped hub has no known route when its jumps are unknown', () => {
    renderPanel({
      ...ready,
      loop: { ...ready.loop!, skipped: [{ hub: 'rens', reason: 'noRoute' }] },
    } as HaulingLoopState);
    expect(
      screen.getByText('Skipped Rens: no known route to it with your route settings.')
    ).toBeTruthy();
  });

  it('offers to fill the rest with Sell now items when the order slots are the limit', () => {
    const set = vi.fn();
    const legs = ready.status === 'ready' ? ready.loop!.legs : [];
    renderPanel(
      {
        ...ready,
        loop: {
          ...ready.loop!,
          legs: legs.map((leg, i) =>
            i === 0 && leg.plan ? { ...leg, plan: { ...leg.plan, binding: 'slots' as const } } : leg
          ),
        },
      } as HaulingLoopState,
      false,
      null,
      { status: 'off', retry: () => {}, set }
    );
    fireEvent.click(screen.getByLabelText('Fill the rest with Sell now items'));
    expect(set).toHaveBeenCalledWith(true);
  });

  it('keeps the Sell now fill control, checked, once it is on', () => {
    renderPanel(ready, false, null, { status: 'loading', retry: () => {}, set: () => {} });
    expect(screen.getByLabelText('Fill the rest with Sell now items')).toBeChecked();
  });

  it('offers a retry when the Sell now scan fails', () => {
    const retry = vi.fn();
    renderPanel(ready, false, null, { status: 'failed', retry, set: () => {} });
    expect(screen.getByRole('alert').textContent).toBe("Couldn't load buy orders.");
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });

  it('hides the Sell now fill control when nothing limits the order slots', () => {
    renderPanel(ready, false, null, { status: 'off', retry: () => {}, set: () => {} });
    expect(screen.queryByLabelText('Fill the rest with Sell now items')).toBeNull();
  });

  it('says why a leg is empty', () => {
    const legs = ready.status === 'ready' ? ready.loop!.legs : [];
    renderPanel({
      ...ready,
      loop: {
        ...ready.loop!,
        legs: legs.map((leg, i) =>
          i === 2 && leg.plan ? { ...leg, plan: { ...leg.plan, binding: 'slots' as const } } : leg
        ),
      },
    } as HaulingLoopState);
    expect(screen.getByText('empty · no free order slot')).toBeTruthy();
  });

  it('splits a leg into what to buy, what to sell at the next hub, and what stays aboard', () => {
    renderPanel(ready);
    expect(screen.getByText('(carry on)')).toBeTruthy();
    expect(screen.getByText('2 of 2 in the trip')).toBeTruthy();
    expect(screen.getByText('Sell at Amarr')).toBeTruthy();
    expect(screen.getByText('Stays aboard')).toBeTruthy();
    fireEvent.click(screen.getByText('Amarr → Dodixie'));
    expect(screen.getByText('Sell at Dodixie')).toBeTruthy();
    expect(screen.getByText('Nothing to buy on this leg.')).toBeTruthy();
    expect(screen.queryByText('Stays aboard')).toBeNull();
  });

  it('edits a bought line on its own leg: untick, Bring, and select all', () => {
    const edit = vi.fn();
    renderPanel(ready, false, null, null, { locked: false, edit, replan: () => {} });
    fireEvent.click(screen.getByLabelText('Include Scorch M in the multibuy list'));
    expect(edit).toHaveBeenLastCalledWith(0, [expect.objectContaining({ typeId: 1 })], {
      selected: false,
    });
    fireEvent.change(screen.getByLabelText('Quantity of Scorch M to bring'), {
      target: { value: '40' },
    });
    expect(edit).toHaveBeenLastCalledWith(0, [expect.objectContaining({ typeId: 1 })], {
      quantity: 40,
    });
    fireEvent.click(screen.getByLabelText('Select all'));
    expect(edit).toHaveBeenLastCalledWith(0, expect.any(Array), { selected: false });
  });

  it('keeps an unticked line in the buy list, so it can be ticked again', () => {
    const unticked = line({ typeId: 3, name: 'Gist X', quantity: 0, selected: false });
    const legs = ready.status === 'ready' ? ready.loop!.legs : [];
    renderPanel({
      ...ready,
      loop: {
        ...ready.loop!,
        legs: legs.map((leg, i) =>
          i === 0 ? { ...leg, plan: plan([line({}), drones], [], [unticked]) } : leg
        ),
      },
    } as HaulingLoopState);
    expect(screen.getByText('2 of 3 in the trip')).toBeTruthy();
    expect(screen.getByLabelText('Include Gist X in the multibuy list')).not.toBeChecked();
    expect(screen.getByLabelText('Select all')).not.toBeChecked();
  });

  it('offers to re-plan when a kept route carries nothing', () => {
    const replan = vi.fn();
    const legs = ready.status === 'ready' ? ready.loop!.legs : [];
    renderPanel(
      {
        ...ready,
        loop: { ...ready.loop!, legs: legs.map((leg) => ({ ...leg, plan: plan([]) })) },
      } as HaulingLoopState,
      false,
      null,
      null,
      { locked: true, edit: () => {}, replan }
    );
    fireEvent.click(screen.getByRole('button', { name: 'Re-plan the loop' }));
    expect(replan).toHaveBeenCalled();
  });

  it('says the route is kept while edited, and re-plans on request', () => {
    const replan = vi.fn();
    renderPanel(ready, false, null, null, { locked: true, edit: () => {}, replan });
    fireEvent.click(screen.getByRole('button', { name: 'Re-plan the loop' }));
    expect(replan).toHaveBeenCalled();
  });

  it('copies a multisell of only what sells at the next hub, at the lowest buy order it reaches', async () => {
    renderPanel(ready);
    fireEvent.click(screen.getByRole('button', { name: 'Copy multisell' }));
    await screen.findByText('Multisell list copied');
    expect(clipboard.text).toBe('Scorch M 130.00');
  });

  it('shows the free order slots only when given them', () => {
    renderPanel(ready, false, { free: 12, total: 77 });
    expect(screen.getByText('12 free of 77')).toBeTruthy();
    renderPanel(ready);
    expect(screen.getAllByText('12 free of 77')).toHaveLength(1);
  });

  it('opens an item’s price math beside the list, as One way does', () => {
    renderPanel(ready);
    fireEvent.click(screen.getAllByText('Scorch M')[0]!);
    expect(screen.getByRole('dialog', { name: 'Scorch M' })).toBeTruthy();
  });

  it('closes the price math when the open row is clicked again', () => {
    renderPanel(ready);
    fireEvent.click(screen.getAllByText('Scorch M')[0]!);
    fireEvent.click(screen.getAllByText('Scorch M')[0]!);
    expect(screen.queryByRole('dialog', { name: 'Scorch M' })).toBeNull();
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
