import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { buildMaterialsGraph } from './materialsGraph';
import {
  ACID,
  BP,
  FIBER,
  GAS,
  ORE,
  SEAL,
  UNIT,
  bought,
  built,
  sample,
} from './materialsGraphFixtures';
import type { MaterialsLayoutKit } from './materialsLayoutKit';
import { MaterialsRunOrder } from './MaterialsRunOrder';
import { MaterialsTree } from './MaterialsTree';

const NAMES: Record<number, string> = {
  [FIBER]: 'Fiber',
  [SEAL]: 'Seal',
  [UNIT]: 'Unit',
  [ACID]: 'Acid',
  [GAS]: 'Gas',
  [ORE]: 'Ore',
  [BP]: 'Seal Blueprint',
  99: 'Ship',
};

const swapped = vi.fn();

beforeEach(() => swapped.mockClear());

function kitFor(overrides: Partial<MaterialsLayoutKit> = {}): MaterialsLayoutKit {
  const graph = buildMaterialsGraph(sample());
  return {
    graph,
    root: { typeID: 99, name: 'Ship', runs: 1, seconds: 600, total: 1000, method: 'manufacturing' },
    methodFor: (typeID) => (typeID === FIBER || typeID === ACID ? 'reaction' : 'manufacturing'),
    nameFor: (typeID) => NAMES[typeID] ?? String(typeID),
    rowFor: (typeID) => graph.rows.get(typeID),
    advice: () => undefined,
    skillGate: () => undefined,
    canToggle: () => true,
    swap: (typeID, built, onSwap) => (
      <button
        type="button"
        onClick={() => {
          onSwap?.();
          swapped(typeID, built);
        }}
      >
        {`${built ? 'Buy' : 'Build'} instead: ${NAMES[typeID] ?? typeID}`}
      </button>
    ),
    haveCell: () => <span>have</span>,
    priceCell: () => <span>price</span>,
    action: () => null,
    ...overrides,
  };
}

function renderWith(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

const GATED_KIT = {
  verdict: {
    gated: true as const,
    shortfall: [{ typeID: 3380, haveLevel: 2, needLevel: 5 }],
    bestCharacterId: 7,
  },
  nameForSkill: () => 'Industry',
  nameForCharacter: () => 'Vex Kado',
};
const LOCK = /No character on this account can install this job: Industry V/;

describe('MaterialsTree', () => {
  it('shows each parent with its own copy of a build several parents use, with no shared section', () => {
    renderWith(<MaterialsTree kit={kitFor()} />);

    expect(screen.getByRole('table', { name: 'Build tree' })).toBeInTheDocument();
    expect(screen.queryByText(/shared builds/i)).not.toBeInTheDocument();
    expect(screen.queryByText('built below')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Buy instead: Fiber' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Collapse Fiber' })).toHaveLength(2);
  });

  it('collapses and expands what is under a build without changing whether it is built', async () => {
    const user = userEvent.setup();
    const kit = kitFor();
    renderWith(<MaterialsTree kit={kit} />);
    const gasRows = () => screen.getAllByRole('link', { name: 'Gas' }).length;
    expect(gasRows()).toBe(3);

    await user.click(screen.getByRole('button', { name: 'Collapse Seal' }));

    expect(gasRows()).toBe(2);
    const closed = screen.getByRole('button', { name: 'Expand Seal' });
    expect(closed).toHaveAttribute('aria-expanded', 'false');
    expect(swapped).not.toHaveBeenCalled();

    await user.click(closed);

    expect(gasRows()).toBe(3);
    expect(swapped).not.toHaveBeenCalled();
  });

  it('asks for a buy swap on a built row and a build swap on a bought one', async () => {
    const user = userEvent.setup();
    renderWith(<MaterialsTree kit={kitFor()} />);

    await user.click(screen.getByRole('button', { name: 'Buy instead: Acid' }));
    await user.click(screen.getAllByRole('button', { name: 'Build instead: Gas' })[0]!);

    expect(swapped).toHaveBeenCalledWith(ACID, true);
    expect(swapped).toHaveBeenCalledWith(GAS, false);
  });

  it('opens a folded section again when its build is swapped', async () => {
    const user = userEvent.setup();
    renderWith(<MaterialsTree kit={kitFor()} />);
    const gasRows = () => screen.getAllByRole('link', { name: 'Gas' }).length;
    expect(gasRows()).toBe(3);

    await user.click(screen.getByRole('button', { name: 'Collapse Acid' }));
    expect(gasRows()).toBe(2);
    await user.click(screen.getByRole('button', { name: 'Buy instead: Acid' }));

    expect(gasRows()).toBe(3);
  });

  it('draws no guide for the plan row’s own children, and one more per level below them', () => {
    renderWith(<MaterialsTree kit={kitFor()} />);

    const guides = (name: string) => {
      const row = screen.getAllByRole('link', { name })[0]!.closest('tr') as HTMLElement;
      return row.querySelectorAll('span[aria-hidden="true"] > span.border-l').length;
    };
    expect(guides('Seal')).toBe(0);
    expect(guides('Fiber')).toBe(1);
    expect(guides('Gas')).toBe(2);
  });

  it('prints advice inline only when it recommends the other choice, and leaves the rest to the swap tooltip', () => {
    const advise =
      (verdict: 'build' | 'buy', buyUnitPrice = 10): MaterialsLayoutKit['advice'] =>
      () => ({
        method: 'manufacturing',
        verdict,
        makeUnitPrice: 1,
        buyUnitPrice,
        savings: 5_000_000,
        me: 0,
        blueprintCost: 0,
      });

    const { unmount } = renderWith(<MaterialsTree kit={kitFor({ advice: advise('build') })} />);
    expect(screen.queryByText(/saves .* vs buying/)).not.toBeInTheDocument();
    expect(screen.queryByText(/building (saves|costs)/)).not.toBeInTheDocument();
    expect(screen.queryByText(/buying saves/)).not.toBeInTheDocument();
    unmount();

    const { container } = renderWith(<MaterialsTree kit={kitFor({ advice: advise('buy') })} />);
    expect(container.textContent).toMatch(/buying saves 80\b/);
    expect(screen.queryByText(/building (saves|costs)/)).not.toBeInTheDocument();
  });

  it('works the saving out from the row it sits on, so it never contradicts the row total', () => {
    renderWith(
      <MaterialsTree
        kit={kitFor({
          advice: () => ({
            method: 'manufacturing',
            verdict: 'buy',
            makeUnitPrice: 1,
            buyUnitPrice: 60,
            savings: 5_000_000,
            me: 0,
            blueprintCost: 0,
          }),
        })}
      />
    );

    expect(screen.queryByText(/buying saves/)).not.toBeInTheDocument();
  });

  it('keeps left-over units out of the row and in a tooltip on the runs and makes text', async () => {
    const user = userEvent.setup();
    const materials = sample();
    const seal = materials.find((m) => m.typeID === SEAL)!;
    seal.subBuild!.unitsMade = seal.subBuild!.needed + 10;
    seal.subBuild!.spare = 10;
    const graph = buildMaterialsGraph(materials);
    renderWith(<MaterialsTree kit={kitFor({ graph, rowFor: (id) => graph.rows.get(id) })} />);

    expect(screen.queryByText(/left over/)).not.toBeInTheDocument();
    const hint = screen.getAllByText(/makes/).find((el) => el.classList.contains('cursor-help'))!;
    await user.hover(hint);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/10 are left over/);
  });

  it('puts a lock on a build the character cannot install, and none on a part that is only bought', () => {
    renderWith(
      <MaterialsTree
        kit={kitFor({
          skillGate: (typeID) => (typeID === SEAL || typeID === ORE ? GATED_KIT : undefined),
        })}
      />
    );

    const seal = screen.getAllByRole('link', { name: 'Seal' })[0]!.closest('tr') as HTMLElement;
    expect(within(seal).getByRole('button', { name: LOCK })).toHaveTextContent('');
    const fiber = screen.getAllByRole('link', { name: 'Fiber' })[0]!.closest('tr') as HTMLElement;
    expect(within(fiber).queryByRole('button', { name: LOCK })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: LOCK })).toHaveLength(1);
  });

  it('marks a total that has an unpriced part in it, so a low figure is not read as complete', () => {
    const partial = { ...built(SEAL, 2, [bought(ORE, 4)]), unpriced: true };
    const graph = buildMaterialsGraph([partial]);
    renderWith(<MaterialsTree kit={kitFor({ graph, rowFor: (id) => graph.rows.get(id) })} />);

    const seal = screen.getAllByRole('link', { name: 'Seal' })[0]!.closest('tr') as HTMLElement;
    expect(within(seal).getByText('No price')).toBeInTheDocument();
    expect(seal.textContent).toMatch(/100/);
  });

  it('has no recipe link and no your-choice marker', () => {
    renderWith(<MaterialsTree kit={kitFor()} />);

    expect(screen.queryByRole('button', { name: /^Recipe/ })).not.toBeInTheDocument();
    expect(screen.queryByText('your choice')).not.toBeInTheDocument();
  });

  it('marks every place an item appears when its used in count is pressed', async () => {
    const user = userEvent.setup();
    renderWith(<MaterialsTree kit={kitFor()} />);

    const trace = screen.getAllByRole('button', {
      name: /^used in \d+: mark every place Ore appears$/,
    })[0]!;
    expect(trace).toHaveAttribute('aria-pressed', 'false');
    await user.click(trace);

    expect(trace).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('MaterialsRunOrder', () => {
  it('lists the stages in order with the plan itself last', () => {
    renderWith(<MaterialsRunOrder kit={kitFor()} />);

    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual([
      'Stage 1 · Reactions',
      'Stage 2 · Manufacturing',
      'Stage 3 · Manufacturing',
    ]);
  });

  it('lays the stages out as one list that scrolls sideways, so a late stage is never wrapped away', () => {
    renderWith(<MaterialsRunOrder kit={kitFor()} />);

    const board = screen.getAllByRole('heading', { level: 3 })[0]!.closest('ol') as HTMLElement;
    expect(within(board).getAllByRole('heading', { level: 3 })).toHaveLength(3);
    expect(board.parentElement).toHaveClass('overflow-x-auto');
    expect(board).toHaveClass('@3xl:flex-row');
  });

  it('puts what a stage buys after its time, split by a dot, with no lines about where it starts', () => {
    renderWith(<MaterialsRunOrder kit={kitFor()} />);

    expect(screen.queryByText(/starts from buys/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Uses parts from earlier stages/)).not.toBeInTheDocument();
    for (const heading of screen.getAllByRole('heading', { level: 3 })) {
      const stage = heading.closest('li')!;
      expect(within(stage).getByText('·')).toBeInTheDocument();
    }
  });

  it('says where each part comes from and what the job buys', () => {
    renderWith(<MaterialsRunOrder kit={kitFor()} />);

    expect(screen.getAllByText('from stage 1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Buy for this job').length).toBe(5);
  });

  it('lets a bought input be built instead', async () => {
    const user = userEvent.setup();
    renderWith(<MaterialsRunOrder kit={kitFor()} />);

    await user.click(screen.getAllByRole('button', { name: 'Build instead: Gas' })[0]!);

    expect(swapped).toHaveBeenCalledWith(GAS, false);
    expect(screen.queryByText('your choice')).not.toBeInTheDocument();
  });

  it('says a job, an input and a stage have no price, rather than buying them for nothing', () => {
    const unpriced = (typeID: number) => ({
      ...bought(typeID, 3, 0),
      unitPrice: null,
      lineCost: 0,
      unpriced: true,
    });
    const graph = buildMaterialsGraph([built(SEAL, 1, [unpriced(ORE)])]);
    renderWith(
      <MaterialsRunOrder kit={kitFor({ graph, rowFor: (typeID) => graph.rows.get(typeID) })} />
    );

    const seal = screen.getByRole('link', { name: 'Seal' }).closest('li')!;
    expect(within(seal).getAllByText('No price')).toHaveLength(2);
    expect(within(seal).queryByText('nothing')).not.toBeInTheDocument();
    const stage = seal.closest('ol > li')!;
    expect(within(stage as HTMLElement).getAllByText('No price').length).toBeGreaterThanOrEqual(3);
  });

  it('says "1 run", not "1 runs", for a single-run job', () => {
    const graph = buildMaterialsGraph([built(SEAL, 1, [bought(ORE, 3)])]);
    renderWith(
      <MaterialsRunOrder kit={kitFor({ graph, rowFor: (typeID) => graph.rows.get(typeID) })} />
    );

    const seal = screen.getByRole('link', { name: 'Seal' }).closest('li')!;
    expect(within(seal).getByText(/^1 run · makes 1$/)).toBeInTheDocument();
  });

  it('works the saving out from the one card a shared build merges into, not from one parent', () => {
    const advice: MaterialsLayoutKit['advice'] = (typeID) =>
      typeID === FIBER
        ? {
            method: 'reaction',
            verdict: 'buy',
            makeUnitPrice: 1,
            buyUnitPrice: 10,
            savings: 5_000_000,
            me: 0,
            blueprintCost: 0,
          }
        : undefined;
    const { container } = renderWith(<MaterialsRunOrder kit={kitFor({ advice })} />);

    expect(container.textContent).toMatch(/buying saves 480\b/);
    expect(container.textContent).not.toMatch(/buying saves (200|280)\b/);
  });

  it('has no recipe link, because the card already lists what the job uses', () => {
    renderWith(<MaterialsRunOrder kit={kitFor()} />);

    expect(screen.queryByRole('button', { name: /^Recipe/ })).not.toBeInTheDocument();
  });

  it('puts a lock on a job the character cannot install', () => {
    renderWith(
      <MaterialsRunOrder
        kit={kitFor({ skillGate: (typeID) => (typeID === SEAL ? GATED_KIT : undefined) })}
      />
    );

    const seal = screen.getAllByRole('link', { name: 'Seal' })[0]!.closest('li') as HTMLElement;
    expect(within(seal).getByRole('button', { name: LOCK })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: LOCK })).toHaveLength(1);
  });

  it('lets a job be bought instead from its card', async () => {
    const user = userEvent.setup();
    renderWith(<MaterialsRunOrder kit={kitFor()} />);

    const card = screen.getByRole('link', { name: 'Seal' }).closest('li')!;
    await user.click(within(card).getByRole('button', { name: 'Buy instead: Seal' }));

    expect(swapped).toHaveBeenCalledWith(SEAL, true);
  });
});
