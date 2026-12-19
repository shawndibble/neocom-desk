import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_CHARACTER_MODIFIERS } from '@/engine/industry/characterModifiers';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ItemActionsContext, type ItemActions } from '@/features/market/itemActions';
import '@/i18n';
import type { BuildPlanRecord } from '@/db';
import type { BuildStrategy } from '@/engine/industry/autoMakeOrBuy';
import type { BuildResult, MaterialCostLine } from '@/engine/industry/types';
import { configureClipboard } from '@/lib/clipboard';
import { BuildGroupPanel } from './BuildGroupPanel';
import { PRICING_INPUTS_FIXTURE } from './pricingInputsFixtures.testutil';
import type { BlueprintCatalog, BlueprintCatalogEntry } from './blueprintCatalog';
import type { BuildGroup } from './buildGroups';
import type { OwnedStockSnapshot } from './ownedStockDetection';
import { useComparedBuildResults, type ComparedBuildRow } from './useComparedBuildResults';

async function toastStatus() {
  return waitFor(() => {
    const live = screen.getAllByRole('status').filter((el) => el.textContent);
    expect(live).toHaveLength(1);
    return live[0]!;
  });
}

vi.mock('./useComparedBuildResults', async () => {
  const actual = await vi.importActual<typeof import('./useComparedBuildResults')>(
    './useComparedBuildResults'
  );
  return { ...actual, useComparedBuildResults: vi.fn() };
});

const mockedUseComparedBuildResults = vi.mocked(useComparedBuildResults);

vi.mock('./BlueprintAcquisitionModal', () => ({
  BlueprintAcquisitionModal: (props: {
    blueprintTypeID: number;
    planHubId: string;
    onSourcingChange: (typeID: number, patch: object) => void;
    onPickRuns?: (runs: number) => void;
  }) => (
    <div role="dialog" aria-label="Change tier picker">
      <button
        type="button"
        onClick={() => {
          props.onSourcingChange(props.blueprintTypeID, { customPrice: 5 });
          props.onPickRuns?.(7);
        }}
      >
        {`pick ${props.blueprintTypeID} at ${props.planHubId}`}
      </button>
    </div>
  ),
}));
const loadPlanSnapshots = vi.hoisted(() =>
  vi.fn(() => [{ snapshot: Promise.resolve(null), inventionMarket: Promise.resolve(null) }])
);
vi.mock('./planSnapshots', () => ({ loadPlanSnapshots }));

const CATALOG: BlueprintCatalog = {
  entries: [],
  byBlueprintTypeID: new Map(),
  byProductTypeID: new Map(),
  typesById: {
    '34': { name: 'Tritanium', volume: 0.01 },
    '35': { name: 'Pyerite' },
  } as unknown as BlueprintCatalog['typesById'],
};

const SNAPSHOT: OwnedStockSnapshot = {
  sources: [],
  characterNames: new Map(),
  incompleteCharacters: [],
};

const GROUP: BuildGroup = { id: 'g1', name: 'Rifter fit' } as BuildGroup;

const PRODUCT_ENTRY: BlueprintCatalogEntry = {
  blueprintTypeID: 1,
  blueprint: {
    name: 'Product',
    time: 1,
    materials: [{ typeID: 2, quantity: 1 }],
    products: [{ typeID: 100, quantity: 1 }],
    skills: [],
    activity: 'manufacturing',
  },
  productTypeID: 100,
  productName: 'Product',
  productNameLower: 'product',
};
const SUB_ENTRY: BlueprintCatalogEntry = {
  blueprintTypeID: 2,
  blueprint: {
    name: 'Sub',
    time: 1,
    materials: [],
    products: [{ typeID: 2, quantity: 1 }],
    skills: [],
    activity: 'manufacturing',
  },
  productTypeID: 2,
  productName: 'Sub',
  productNameLower: 'sub',
};
const CHAIN_CATALOG: BlueprintCatalog = {
  entries: [PRODUCT_ENTRY, SUB_ENTRY],
  byBlueprintTypeID: new Map([
    [1, PRODUCT_ENTRY],
    [2, SUB_ENTRY],
  ]),
  byProductTypeID: new Map([
    [100, PRODUCT_ENTRY],
    [2, SUB_ENTRY],
  ]),
  typesById: {},
};

function plan(id: string, hubId: string): BuildPlanRecord {
  return {
    id,
    characterId: 1,
    name: `Plan ${id}`,
    blueprintTypeID: 1,
    runs: 1,
    me: 0,
    te: 0,
    facility: 'npcStation',
    rigLevel: 'none',
    security: 'highsec',
    hubId,
    updatedAt: 0,
  } as BuildPlanRecord;
}

function material(typeID: number, quantity: number, remaining = quantity): MaterialCostLine {
  return {
    typeID,
    baseQuantity: quantity,
    quantity,
    ownedQuantity: quantity - remaining,
    remainingQuantity: remaining,
    unitPrice: 10,
    lineCost: remaining * 10,
    unpriced: false,
  };
}

function builtMaterial(typeID: number, quantity: number): MaterialCostLine {
  return {
    ...material(typeID, quantity),
    unitPrice: null,
    subBuild: { inputs: [] },
  } as MaterialCostLine;
}

function result(materials: MaterialCostLine[]): BuildResult {
  return {
    materials: materials.map((m) => ({ ...m, children: [], decision: 'buy' })),
    seconds: 100,
    jobFee: { eiv: 0, grossCost: 0, sccSurcharge: 0, facilityTax: 0, total: 5 },
    materialCost: 100,
    totalCost: 105,
    buyCost: 200,
    unpricedMaterials: [],
    unpriceable: false,
    recommendation: 'build',
  } as unknown as BuildResult;
}

function row(planId: string, materials: MaterialCostLine[]): ComparedBuildRow {
  const builtResult = result(materials);
  return {
    planId,
    planName: `Plan ${planId}`,
    result: builtResult,
    groupResult: builtResult,
    loading: false,
    error: null,
  } as ComparedBuildRow;
}

function renderMixedGroup() {
  const written: string[] = [];
  configureClipboard(async (text) => {
    written.push(text);
  });
  mockedUseComparedBuildResults.mockReturnValue([
    row('a', [material(34, 100)]),
    row('b', [material(35, 50)]),
  ]);
  renderPanel([plan('a', 'jita'), plan('b', 'amarr')]);
  return written;
}

function renderPanel(
  plans: BuildPlanRecord[],
  overrides: {
    group?: BuildGroup;
    catalog?: BlueprintCatalog;
    onAutoBuild?: (options: { strategy: BuildStrategy; depth: number }) => Promise<void>;
    onOwnedStockChange?: (ownedStock: Record<number, number>) => void;
    onBoughtChange?: (planId: string, bought: boolean) => void;
    onSourcingChange?: (planId: string, typeID: number, patch: object) => void;
    onRunsChange?: (planId: string, runs: number) => void;
  } = {}
) {
  render(
    <ItemActionsContext.Provider value={ITEM_ACTIONS}>
      <MemoryRouter>
        <BuildGroupPanel
          group={overrides.group ?? GROUP}
          plans={plans}
          catalog={overrides.catalog ?? CATALOG}
          pi={null}
          ownedBlueprints={[]}
          modifiers={NO_CHARACTER_MODIFIERS}
          pricingInputs={PRICING_INPUTS_FIXTURE}
          ownedStockSnapshot={SNAPSHOT}
          onAutoBuild={overrides.onAutoBuild ?? (() => Promise.resolve())}
          onOpenPlan={() => {}}
          onRetarget={() => {}}
          onOwnedStockChange={overrides.onOwnedStockChange ?? (() => {})}
          onBoughtChange={overrides.onBoughtChange ?? (() => {})}
          corpOwnedStock={{ quantities: new Map() } as never}
          onSourcingChange={overrides.onSourcingChange ?? (() => {})}
          onRunsChange={overrides.onRunsChange ?? (() => {})}
          onSearchBpcSourcing={() => {}}
          onBuildHere={() => {}}
          onOwnedStockScopeChange={() => {}}
        />
      </MemoryRouter>
    </ItemActionsContext.Provider>
  );
}

function loadingRow(planId: string): ComparedBuildRow {
  return {
    planId,
    planName: `Plan ${planId}`,
    result: null,
    loading: true,
    error: null,
  } as ComparedBuildRow;
}

const ITEM_ACTIONS: ItemActions = {
  canAddToQuickbar: false,
  addToQuickbar: vi.fn(),
  showInfo: vi.fn(),
  blueprints: null,
  blueprintFor: () => null,
  requestBlueprints: vi.fn(),
};

describe('BuildGroupPanel — mixed-hub multibuy', () => {
  afterEach(() => configureClipboard(null));

  it('offers one copy control per hub, each pasting that hub’s list alone', async () => {
    const written = renderMixedGroup();

    await userEvent.click(screen.getByRole('button', { name: 'Copy Jita list' }));
    expect(written).toEqual(['Tritanium	100']);

    await userEvent.click(screen.getByRole('button', { name: 'Copy Amarr list' }));
    expect(written).toEqual(['Tritanium	100', 'Pyerite	50']);
  });

  it('reports only the hub actually copied as copied', async () => {
    renderMixedGroup();

    await userEvent.click(screen.getByRole('button', { name: 'Copy Jita list' }));

    expect(screen.getByRole('button', { name: 'Jita list copied' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy Amarr list' })).toBeTruthy();
  });

  it('announces a whole-group copy in a status region', async () => {
    configureClipboard(async () => {});
    mockedUseComparedBuildResults.mockReturnValue([
      row('a', [material(34, 100)]),
      row('b', [material(35, 50)]),
    ]);
    renderPanel([plan('a', 'jita'), plan('b', 'jita')]);

    await userEvent.click(screen.getByRole('button', { name: 'Copy shopping list for multibuy' }));

    await waitFor(() =>
      expect(
        screen.getAllByRole('status').some((el) => el.textContent === 'Shopping list copied')
      ).toBe(true)
    );
  });

  it('leaves the whole-group control disabled — no one list covers both hubs', () => {
    renderMixedGroup();

    const groupCopy = screen.getByRole('button', { name: 'Copy shopping list for multibuy' });
    expect((groupCopy as HTMLButtonElement).getAttribute('aria-disabled')).toBe('true');
  });

  it('says the clipboard refused rather than reporting a copy that never happened', async () => {
    configureClipboard(async () => {
      throw new Error('denied');
    });
    mockedUseComparedBuildResults.mockReturnValue([
      row('a', [material(34, 100)]),
      row('b', [material(35, 50)]),
    ]);
    renderPanel([plan('a', 'jita'), plan('b', 'amarr')]);

    await userEvent.click(screen.getByRole('button', { name: 'Copy Jita list' }));

    expect(screen.getByText(/reach the clipboard/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy Jita list' })).toBeTruthy();
  });

  it('waits for a hub’s own members, without holding up the other hub', () => {
    configureClipboard(async () => {});
    mockedUseComparedBuildResults.mockReturnValue([
      row('a', [material(34, 100)]),
      loadingRow('b'),
      row('c', [material(35, 50)]),
    ]);
    renderPanel([plan('a', 'jita'), plan('b', 'jita'), plan('c', 'amarr')]);

    expect(
      screen.getByRole('button', { name: 'Copy Jita list' }).getAttribute('aria-disabled')
    ).toBe('true');
    expect(screen.getByRole('button', { name: 'Copy Amarr list' })).not.toHaveAttribute(
      'aria-disabled'
    );
  });

  it('disables a hub whose materials are all owned rather than copying nothing', () => {
    configureClipboard(async () => {});
    mockedUseComparedBuildResults.mockReturnValue([
      row('a', [material(34, 100)]),
      row('b', [material(35, 50, 0)]),
    ]);
    renderPanel([plan('a', 'jita'), plan('b', 'amarr')]);

    expect(
      screen.getByRole('button', { name: 'Copy Amarr list' }).getAttribute('aria-disabled')
    ).toBe('true');
    expect(screen.getByRole('button', { name: 'Copy Jita list' })).not.toHaveAttribute(
      'aria-disabled'
    );
  });
});

describe('BuildGroupPanel — Members list', () => {
  it('renders each member as a real link to its plan (#2175)', () => {
    const longName = 'Punisher Hull Line — bulk run for the Amarr Navy Issue reprocessing project';
    mockedUseComparedBuildResults.mockReturnValue([
      { ...row('a', [material(34, 100)]), planName: longName },
    ]);
    renderPanel([{ ...plan('a', 'jita'), name: longName }]);

    expect(screen.getByRole('link', { name: new RegExp(longName) })).toHaveAttribute(
      'href',
      '/industry/plans/a'
    );
  });
});

describe('BuildGroupPanel — Used by (issue #6042)', () => {
  const openRowMenu = async (name: string) => {
    const needsPanel = screen.getByText('Everything this group needs').closest('section')!;
    const row = within(needsPanel).getByText(name).closest('tr')!;
    await userEvent.pointer({ keys: '[MouseRight]', target: row });
  };

  it('lists each plan that needs a shared material, with its quantity and a plan link', async () => {
    mockedUseComparedBuildResults.mockReturnValue([
      row('a', [material(34, 100)]),
      row('b', [material(34, 250)]),
    ]);
    renderPanel([plan('a', 'jita'), plan('b', 'jita')]);

    await openRowMenu('Tritanium');
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Used by' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Tritanium · used by 2 plans/)).toBeTruthy();
    expect(within(dialog).getAllByRole('link')).toHaveLength(2);
    expect(within(dialog).getByText('100')).toBeTruthy();
    expect(within(dialog).getByText('250')).toBeTruthy();
    expect(within(dialog).getByText('Table total 350 · plans need 350')).toBeTruthy();
  });

  it('offers no Used by for a material only one plan needs', async () => {
    mockedUseComparedBuildResults.mockReturnValue([
      row('a', [material(34, 100)]),
      row('b', [material(35, 250)]),
    ]);
    renderPanel([plan('a', 'jita'), plan('b', 'jita')]);

    await openRowMenu('Tritanium');
    await screen.findAllByRole('menuitem');
    expect(screen.queryByRole('menuitem', { name: 'Used by' })).toBeNull();
  });
});

describe('BuildGroupPanel — Auto Build (issue #696)', () => {
  it("pre-fills Build Strategy from the group's persisted default", () => {
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    renderPanel([plan('a', 'jita')], {
      catalog: CHAIN_CATALOG,
      group: { ...GROUP, autoBuildDefault: { strategy: 'build' } },
    });

    expect(screen.getByRole('combobox', { name: 'Build Strategy' }).textContent).toBe('Build');
  });

  it('names how many plans it will affect, and applies with the chosen options', async () => {
    const user = userEvent.setup();
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    const onAutoBuild = vi.fn().mockResolvedValue(undefined);
    renderPanel([plan('a', 'jita')], { catalog: CHAIN_CATALOG, onAutoBuild });

    await user.click(screen.getByRole('button', { name: 'Apply' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(
        'This will replace every build/buy choice on 1 plan in this group, including any you made by hand. Continue?'
      )
    ).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }));

    expect(onAutoBuild).toHaveBeenCalledWith({
      strategy: 'cost-effective',
      depth: 1,
    });
  });

  it('says so when Auto Build changed no plan', async () => {
    const user = userEvent.setup();
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    const onAutoBuild = vi.fn().mockResolvedValue(0);
    renderPanel([plan('a', 'jita')], { catalog: CHAIN_CATALOG, onAutoBuild });

    await user.click(screen.getByRole('button', { name: 'Apply' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }));

    expect((await screen.findAllByText(/Auto Build changed nothing/)).length).toBeGreaterThan(0);
  });

  it('has no depth control and no Planetary chip (issue #798)', () => {
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    renderPanel([plan('a', 'jita')], { catalog: CHAIN_CATALOG });

    expect(screen.queryByRole('combobox', { name: 'Depth' })).not.toBeInTheDocument();
    expect(screen.queryByText('Planetary')).not.toBeInTheDocument();
  });

  it('counts only members whose blueprint still resolves in the catalog, not every plan in the group', async () => {
    const user = userEvent.setup();
    mockedUseComparedBuildResults.mockReturnValue([
      row('a', [material(34, 100)]),
      row('orphan', [material(35, 10)]),
    ]);
    renderPanel([plan('a', 'jita'), { ...plan('orphan', 'jita'), blueprintTypeID: 999 }], {
      catalog: CHAIN_CATALOG,
    });

    await user.click(screen.getByRole('button', { name: 'Apply' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(
        'This will replace every build/buy choice on 1 plan in this group, including any you made by hand. Continue?'
      )
    ).toBeTruthy();
  });
});

describe('BuildGroupPanel — header actions as icon buttons (issue #798)', () => {
  it('opens the Retarget dialog from the icon-only Retarget group control', async () => {
    const user = userEvent.setup();
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    renderPanel([plan('a', 'jita')]);

    await user.click(screen.getByRole('button', { name: 'Retarget group' }));

    expect(await screen.findByRole('dialog')).toBeTruthy();
  });
});

describe('BuildGroupPanel — Group Owned Overlay (issue #697)', () => {
  it('commits a typed owned quantity into the group ledger, leaving the rest of it alone', async () => {
    const user = userEvent.setup();
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    const onOwnedStockChange = vi.fn();
    renderPanel([plan('a', 'jita')], {
      group: { ...GROUP, ownedStock: { 35: 7 } },
      onOwnedStockChange,
    });

    expect(screen.queryByRole('textbox', { name: /Tritanium/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /Edit Have for Tritanium/ }));
    const input = screen.getByRole('textbox', { name: 'Have: Tritanium' });
    await user.type(input, '50');
    await user.tab();

    expect(onOwnedStockChange).toHaveBeenCalledWith({ 35: 7, 34: 50 });
  });

  it('confirms "Use none" with a toast whose Undo restores the ledger', async () => {
    const user = userEvent.setup();
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    const onOwnedStockChange = vi.fn();
    renderPanel([plan('a', 'jita')], {
      group: { ...GROUP, ownedStock: { 34: 40 } },
      onOwnedStockChange,
    });

    await user.click(screen.getByRole('button', { name: 'Use none' }));
    expect(onOwnedStockChange).toHaveBeenLastCalledWith({});
    expect((await toastStatus()).textContent).toContain('Cleared Have on 1 material');

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onOwnedStockChange).toHaveBeenLastCalledWith({ 34: 40 });
    expect(screen.queryAllByRole('status').filter((el) => el.textContent)).toHaveLength(0);
  });

  it('says so when "Use all" has nothing to fill', async () => {
    const user = userEvent.setup();
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    const onOwnedStockChange = vi.fn();
    renderPanel([plan('a', 'jita')], { onOwnedStockChange });

    await user.click(screen.getByRole('button', { name: 'Use all' }));
    expect(onOwnedStockChange).not.toHaveBeenCalled();
    expect((await toastStatus()).textContent).toContain('Nothing to fill');
  });
});

describe('BuildGroupPanel — built materials in the group needs list (issue #802)', () => {
  it('moves a material the plan is fully building into the Crafted section, not the buy table', () => {
    mockedUseComparedBuildResults.mockReturnValue([row('a', [builtMaterial(999, 1)])]);
    renderPanel([plan('a', 'jita')]);

    expect(screen.getByText('Crafted in this group · 1')).toBeTruthy();
    expect(screen.getAllByText('Crafted')).toHaveLength(1);
    const needsPanel = screen.getByText('Everything this group needs').closest('section')!;
    expect(
      within(needsPanel).queryByText('Nothing left to buy — every material is already owned.')
    ).toBeNull();
  });

  it('keeps a stray owned-stock ledger entry clearable after its material becomes fully crafted', async () => {
    const user = userEvent.setup();
    mockedUseComparedBuildResults.mockReturnValue([row('a', [builtMaterial(999, 1)])]);
    const onOwnedStockChange = vi.fn();
    renderPanel([plan('a', 'jita')], {
      group: { ...GROUP, ownedStock: { 999: 1 } },
      onOwnedStockChange,
    });

    await user.click(screen.getByRole('button', { name: 'Use none' }));

    expect(onOwnedStockChange).toHaveBeenCalledWith({});
  });

  it('still shows a genuine buy line in the merged table, unaffected by a crafted row elsewhere', () => {
    mockedUseComparedBuildResults.mockReturnValue([
      row('a', [builtMaterial(999, 1), material(34, 100)]),
    ]);
    renderPanel([plan('a', 'jita')]);

    expect(screen.getByText('Crafted in this group · 1')).toBeTruthy();
    const needsPanel = screen.getByText('Everything this group needs').closest('section')!;
    const buyRow = within(needsPanel).getByText('Tritanium').closest('tr')!;
    expect(within(buyRow).getByText('100', { selector: 'td:nth-of-type(3)' })).toBeTruthy();
  });

  it('nets out the built portion when one member builds a type and another buys the same one', () => {
    mockedUseComparedBuildResults.mockReturnValue([
      row('a', [builtMaterial(999, 10)]),
      row('b', [material(999, 5)]),
    ]);
    renderPanel([plan('a', 'jita'), plan('b', 'jita')]);

    const needsPanel = screen.getByText('Everything this group needs').closest('section')!;
    expect(within(needsPanel).queryByText(/Crafted in this group/)).toBeNull();
    const buyRow = within(needsPanel).getByText('#999').closest('tr')!;
    expect(within(buyRow).getByText('15', { selector: 'td:nth-of-type(3)' })).toBeTruthy();
    expect(within(buyRow).getByText('5')).toBeTruthy();
  });
});

describe('BuildGroupPanel — total volume (issue #874)', () => {
  it('shows each row’s own volume in the merged materials table', () => {
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    renderPanel([plan('a', 'jita')]);

    const buyRow = screen.getByText('Tritanium').closest('tr')!;
    expect(within(buyRow).getByText('1 m³')).toBeTruthy();
  });

  it('shows unknown rather than a bogus figure for a material with no resolvable volume', () => {
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(35, 50)])]);
    renderPanel([plan('a', 'jita')]);

    const buyRow = screen.getByText('Pyerite').closest('tr')!;
    expect(within(buyRow).getByText('—')).toBeTruthy();
  });

  it('states the group’s total volume in the verdict qualifiers, without corrupting it when one material is unresolvable', () => {
    mockedUseComparedBuildResults.mockReturnValue([
      row('a', [material(34, 100), material(35, 50)]),
    ]);
    renderPanel([plan('a', 'jita')]);

    expect(screen.getByText(/at least 1 m³/i)).toBeTruthy();
  });
});

describe('BuildGroupPanel — bulk owned-stock actions', () => {
  it('shows both bulk buttons even when neither has a row to act on', () => {
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    renderPanel([plan('a', 'jita')]);

    expect(screen.getByRole('button', { name: 'Use all' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use none' })).toBeTruthy();
  });
});

describe('BuildGroupPanel — verdict band wording when the verdict is unknown', () => {
  it('says Build is cheaper, with a positive amount, when building is cheaper but a price is missing', () => {
    const unpriced = row('a', [material(34, 100)]);
    (unpriced.groupResult as { unpriceable: boolean }).unpriceable = true;
    mockedUseComparedBuildResults.mockReturnValue([unpriced]);
    renderPanel([plan('a', 'jita')]);

    const band = screen.getByTestId('group-verdict-band');
    expect(band.textContent).toMatch(/Build: \d.* ISK cheaper/);
    expect(band.textContent).not.toContain('<amount');
    expect(band.textContent).not.toMatch(/Buy: \d.* ISK cheaper/);
  });
});

describe('BuildGroupPanel — while the group re-prices', () => {
  it('will not copy a list that is about to change', () => {
    mockedUseComparedBuildResults.mockReturnValue([
      { ...row('a', [material(34, 100)]), refreshing: true },
    ]);
    renderPanel([plan('a', 'jita')]);

    const copy = screen.getByRole('button', { name: /Copy shopping list/ });
    expect(copy.getAttribute('aria-disabled')).toBe('true');
  });
});

describe('BuildGroupPanel — material views', () => {
  it('switches between shopping, by product and run order', () => {
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    renderPanel([plan('a', 'jita')]);

    fireEvent.click(screen.getByRole('button', { name: 'By product' }));
    expect(screen.getByRole('table', { name: 'By product' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Run order' }));
    expect(screen.getByText(/^Stage 1/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Shopping' }));
    expect(screen.queryByText(/^Stage 1/)).toBeNull();
  });
});

describe('BuildGroupPanel — build or buy per plan', () => {
  it('reports the plan the reader chose to buy', () => {
    const onBoughtChange = vi.fn();
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    renderPanel([plan('a', 'jita')], { onBoughtChange });

    const choice = within(screen.getByRole('group', { name: /^Build or buy/ }));
    fireEvent.click(choice.getByRole('button', { name: 'Buy' }));

    expect(onBoughtChange).toHaveBeenCalledWith('a', true);
  });
});

describe('BuildGroupPanel — a product the group buys', () => {
  it('lists the product to buy in place of its materials', () => {
    const bought = row('a', [material(34, 100)]);
    Object.assign(bought, { product: { typeID: 35, quantity: 2 } });
    mockedUseComparedBuildResults.mockReturnValue([bought]);
    renderPanel([plan('a', 'jita')], { group: { ...GROUP, boughtPlanIds: ['a'] } });

    const table = within(screen.getByRole('table', { name: 'Everything this group needs' }));
    expect(table.getByText('Pyerite')).toBeTruthy();
    expect(table.queryByText('Tritanium')).toBeNull();
  });
});

describe('BuildGroupPanel — one unpriced-materials warning (issue #3128)', () => {
  const WARNING = /At least one plan has a material with no price/;

  it('renders the warning once, inside the verdict band, when the rollup is unpriceable', () => {
    const unpriced = row('a', [material(34, 100)]);
    (unpriced.groupResult as { unpriceable: boolean }).unpriceable = true;
    mockedUseComparedBuildResults.mockReturnValue([unpriced]);
    renderPanel([plan('a', 'jita')]);

    const warnings = screen.getAllByText(WARNING);
    expect(warnings).toHaveLength(1);
    expect(screen.getByTestId('group-verdict-band').contains(warnings[0])).toBe(true);
  });

  it('does not render the warning when every material is priced', () => {
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    renderPanel([plan('a', 'jita')]);

    expect(screen.queryByText(WARNING)).toBeNull();
  });
});

const BLUEPRINT_LINE = { ...material(1, 1), acquisitionTier: {} } as unknown as MaterialCostLine;

describe('BuildGroupPanel — Change tier on a plan row', () => {
  it('opens the picker for that plan and writes the pick to that plan alone', async () => {
    const user = userEvent.setup();
    const onSourcingChange = vi.fn();
    const onRunsChange = vi.fn();
    mockedUseComparedBuildResults.mockReturnValue([
      row('a', [BLUEPRINT_LINE]),
      row('b', [BLUEPRINT_LINE]),
    ]);
    renderPanel([plan('a', 'jita'), plan('b', 'amarr')], {
      catalog: CHAIN_CATALOG,
      onSourcingChange,
      onRunsChange,
    });

    await user.click(screen.getByRole('button', { name: 'Change tier: Plan b' }));
    await user.click(await screen.findByRole('button', { name: 'pick 1 at amarr' }));

    expect(onSourcingChange).toHaveBeenCalledWith('b', 1, { customPrice: 5 });
    expect(onRunsChange).toHaveBeenCalledWith('b', 7);
    expect(loadPlanSnapshots).toHaveBeenCalledTimes(1);
  });

  it('offers no Change tier on a plan the group buys', () => {
    mockedUseComparedBuildResults.mockReturnValue([row('a', [BLUEPRINT_LINE])]);
    renderPanel([plan('a', 'jita')], {
      catalog: CHAIN_CATALOG,
      group: { ...GROUP, boughtPlanIds: ['a'] },
    });

    expect(screen.queryByRole('button', { name: 'Change tier: Plan a' })).not.toBeInTheDocument();
  });
});

describe('BuildGroupPanel — owned blueprint original', () => {
  it('offers no Change tier, as the plan page does', () => {
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    renderPanel([plan('a', 'jita')], { catalog: CHAIN_CATALOG });

    expect(screen.queryByRole('button', { name: 'Change tier: Plan a' })).not.toBeInTheDocument();
  });
});

describe('BuildGroupPanel — material view switch', () => {
  it('keeps focus on the switch when the view changes', async () => {
    const user = userEvent.setup();
    mockedUseComparedBuildResults.mockReturnValue([row('a', [material(34, 100)])]);
    renderPanel([plan('a', 'jita')]);

    const runOrder = screen.getByRole('button', { name: 'Run order' });
    await user.click(runOrder);

    expect(runOrder).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Shopping' }));
  });
});
