import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import type { ResolvedMaterial } from '@/engine/industry/materialResolution';
import { MaterialsTable } from './MaterialsTable';
import { buildMaterialsGraph } from './materialsGraph';
import { bought, built, FIBER, GAS, ORE, SEAL, UNIT, sample } from './materialsGraphFixtures';
import { useMaterialsLayout } from './materialsLayout';

const NAMES: Record<number, string> = {
  [FIBER]: 'Fiber',
  [SEAL]: 'Seal',
  [UNIT]: 'Unit',
  [GAS]: 'Gas',
  [ORE]: 'Ore',
};

function renderTree(
  resolved: ResolvedMaterial[],
  props: Partial<React.ComponentProps<typeof MaterialsTable>> = {}
) {
  const graph = buildMaterialsGraph(resolved);
  return render(
    <MemoryRouter>
      <MaterialsTable
        materials={[...graph.rows.values()]}
        nameFor={(typeID) => NAMES[typeID] ?? `#${typeID}`}
        volumeFor={() => null}
        sourcing={undefined}
        pricesReady
        onSourcingChange={vi.fn()}
        canBuildHere={() => true}
        onToggleBuildHere={vi.fn()}
        layoutData={{
          graph,
          root: {
            typeID: 99,
            name: 'Ship',
            runs: 1,
            seconds: 600,
            total: 1000,
            method: 'manufacturing',
          },
          methodFor: () => 'manufacturing',
        }}
        {...props}
      />
    </MemoryRouter>
  );
}

describe('MaterialsTable in the Tree view', () => {
  beforeEach(() => {
    useMaterialsLayout.setState({ value: 'tree' });
  });

  it('opens one Have editor when a part shown under several parents is edited', async () => {
    const user = userEvent.setup();
    renderTree(sample());
    const edits = screen.getAllByRole('button', { name: /^Edit Have for Ore,/ });
    expect(edits).toHaveLength(3);

    await user.click(edits[0]!);

    expect(screen.getAllByRole('textbox', { name: 'Have: Ore' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /^Edit Have for Ore,/ })).toHaveLength(2);
  });

  it('opens one price editor for a part shown under several parents', () => {
    renderTree(sample());

    fireEvent.click(screen.getAllByRole('button', { name: /^Edit price for Ore,/ })[0]!);

    expect(screen.getAllByRole('textbox', { name: 'Price for Ore' })).toHaveLength(1);
  });

  it('offers no Build instead on a part that another parent already builds', () => {
    renderTree([
      built(SEAL, 1, [bought(FIBER, 5)]),
      built(UNIT, 1, [built(FIBER, 7, [bought(GAS, 7)])]),
    ]);

    expect(screen.getByRole('button', { name: 'Buy instead: Fiber' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Build instead: Fiber' })).not.toBeInTheDocument();
  });

  it('says why a reaction stays bought while Reactions are off', () => {
    renderTree(sample(), {
      canBuildHere: () => false,
      layoutData: {
        ...buildLayout(sample()),
        methodFor: (typeID) => (typeID === GAS ? 'reaction' : 'manufacturing'),
      },
    });

    expect(screen.getAllByText('Reactions are off, so it is bought').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Build instead: Gas' })).not.toBeInTheDocument();
  });
});

function buildLayout(resolved: ResolvedMaterial[]) {
  return {
    graph: buildMaterialsGraph(resolved),
    root: {
      typeID: 99,
      name: 'Ship',
      runs: 1,
      seconds: 600,
      total: 1000,
      method: 'manufacturing' as const,
    },
    methodFor: () => 'manufacturing' as const,
  };
}
