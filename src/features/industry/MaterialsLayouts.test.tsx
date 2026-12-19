import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { buildMaterialsGraph } from './materialsGraph';
import { ACID, BP, FIBER, GAS, ORE, SEAL, UNIT, sample } from './materialsGraphFixtures';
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

function kitFor(overrides: Partial<MaterialsLayoutKit> = {}): MaterialsLayoutKit {
  const graph = buildMaterialsGraph(sample());
  return {
    graph,
    root: { typeID: 99, name: 'Ship', runs: 1, seconds: 600, total: 1000, method: 'manufacturing' },
    methodFor: (typeID) => (typeID === FIBER || typeID === ACID ? 'reaction' : 'manufacturing'),
    chosen: () => false,
    nameFor: (typeID) => NAMES[typeID] ?? String(typeID),
    rowFor: (typeID) => graph.rows.get(typeID),
    advice: () => undefined,
    canToggle: () => true,
    locked: () => false,
    toggle: vi.fn(),
    haveCell: () => <span>have</span>,
    priceCell: () => <span>price</span>,
    action: () => null,
    ...overrides,
  };
}

function renderWith(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe('MaterialsTree', () => {
  it('shows the plan on top, each build under its only parent, and shared builds once at the end', () => {
    renderWith(<MaterialsTree kit={kitFor()} />);

    expect(screen.getByRole('table', { name: 'Build tree' })).toBeInTheDocument();
    expect(screen.getByText('Shared builds · 1 item')).toBeInTheDocument();
    expect(screen.getAllByText('built below')).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Buy instead: Fiber' })).toHaveLength(3);
  });

  it('closing an open build buys it instead, through the same toggle the other views use', async () => {
    const user = userEvent.setup();
    const kit = kitFor();
    renderWith(<MaterialsTree kit={kit} />);

    await user.click(screen.getAllByRole('button', { name: 'Buy instead: Acid' })[0]!);

    expect(kit.toggle).toHaveBeenCalledWith(kit.graph.rows.get(ACID));
  });

  it('offers to build a bought part that has a recipe, and none for a raw material', () => {
    const kit = kitFor({ canToggle: (typeID) => typeID === GAS });
    renderWith(<MaterialsTree kit={kit} />);

    expect(screen.getAllByRole('button', { name: 'Build instead: Gas' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Build instead: Ore' })).not.toBeInTheDocument();
  });

  it('says why a locked reaction stays bought', () => {
    renderWith(
      <MaterialsTree kit={kitFor({ canToggle: () => false, locked: (typeID) => typeID === GAS })} />
    );

    expect(screen.getAllByText('Reactions are off, so it is bought').length).toBeGreaterThan(0);
  });

  it('marks a manual pick as your choice', () => {
    renderWith(<MaterialsTree kit={kitFor({ chosen: (typeID) => typeID === SEAL })} />);

    expect(screen.getByText('your choice')).toBeInTheDocument();
  });

  it('marks every place an item appears when its used in count is pressed', async () => {
    const user = userEvent.setup();
    renderWith(<MaterialsTree kit={kitFor()} />);

    const trace = screen.getAllByRole('button', { name: 'Mark every place Ore appears' })[0]!;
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

  it('says where each part comes from and what the job buys', () => {
    renderWith(<MaterialsRunOrder kit={kitFor()} />);

    expect(screen.getAllByText('from stage 1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Buy for this job').length).toBe(5);
  });

  it('lets a bought input be built instead, marks a hand pick, and says when it is locked', async () => {
    const user = userEvent.setup();
    const kit = kitFor({
      canToggle: (typeID) => typeID === GAS || typeID === ORE,
      chosen: (typeID) => typeID === GAS,
      locked: (typeID) => typeID === ORE,
    });
    renderWith(<MaterialsRunOrder kit={kit} />);

    await user.click(screen.getAllByRole('button', { name: 'Build instead: Gas' })[0]!);

    expect(kit.toggle).toHaveBeenCalledWith(kit.graph.rows.get(GAS));
    expect(screen.getAllByText('your choice').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Reactions are off, so it is bought').length).toBeGreaterThan(0);
  });

  it('lets a job be bought instead from its card', async () => {
    const user = userEvent.setup();
    const kit = kitFor();
    renderWith(<MaterialsRunOrder kit={kit} />);

    const card = screen.getByRole('link', { name: 'Seal' }).closest('li')!;
    await user.click(within(card).getByRole('button', { name: 'Buy instead: Seal' }));

    expect(kit.toggle).toHaveBeenCalledWith(kit.graph.rows.get(SEAL));
  });
});
