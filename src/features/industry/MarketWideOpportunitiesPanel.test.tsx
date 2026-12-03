import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { MemoryRouter } from 'react-router-dom';
import i18n from '@/i18n';
import { formatDuration } from '@/lib/duration';
import type { CharacterModifiers } from '@/engine/industry/characterModifiers';
import type { TradeHub } from '@/market/hubs';
import type { BlueprintCatalog } from './blueprintCatalog';
import type { MarketWideResultRow } from './marketWideOpportunities';
import { MarketWideOpportunitiesPanel } from './MarketWideOpportunitiesPanel';
import {
  MARKET_WIDE_COLUMN_IDS,
  MARKET_WIDE_DEFAULT_COLUMNS,
  useVisibleMarketWideColumns,
} from './marketWideColumns';
import { useSalesShare } from './salesSharePref';
import { fakeItemActions, withItemActions } from '@/features/market/__fixtures__/itemActions';
import type { HaulingDemand } from '@/features/market/haulingDemand';

const row = (
  productTypeID: number,
  productName: string,
  extra: Partial<MarketWideResultRow> = {}
): MarketWideResultRow =>
  ({
    productTypeID,
    productName,
    blueprintTypeID: productTypeID + 1000,
    blueprintSource: productTypeID === 200 ? 'owned' : 'contract',
    priceCapped: productTypeID === 300,
    iskPerHour: 1_000_000,
    buildCost: productTypeID === 300 ? 500_000_000 : 5_000_000,
    orderDepth: 'deep',
    marginPct: 18.4,
    seconds: 3600,
    unitMargin: 1000,
    outputQuantity: 1,
    ...extra,
  }) as unknown as MarketWideResultRow;

const hookState = vi.hoisted(() => ({
  unavailableSources: [] as string[],
  run: vi.fn(),
  loading: false,
  hasRun: true,
  isPhone: false,
  rows: null as unknown,
  error: false,
  fetchedAt: null as Date | null,
  skills: new Map() as ReadonlyMap<number, Record<number, number>>,
  demand: null as HaulingDemand | null,
}));
vi.mock('@/features/market/haulingDemand', () => ({
  useHaulingDemand: () => ({ demand: hookState.demand, settled: true }),
}));
vi.mock('@/lib/useIsPhone', () => ({ useIsPhone: () => hookState.isPhone }));
vi.mock('@/lib/useIsNarrow', () => ({ useIsNarrow: () => hookState.isPhone }));
vi.mock('@/lib/useIsDesktop', () => ({ useIsDesktop: () => !hookState.isPhone }));
vi.mock('./useDailySales', () => ({
  useDailySales: (_ids: readonly number[], _regionId: number, enabled: boolean) => ({
    sales: enabled
      ? new Map([
          [200, 1],
          [300, 50],
        ])
      : new Map(),
    pending: 0,
  }),
}));
vi.mock('./usePriceVsMedian', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./usePriceVsMedian')>()),
  usePriceVsMedian: () => ({
    values: new Map([
      ['jita:200', 25],
      ['jita:300', null],
    ]),
  }),
}));
vi.mock('./useMarketWideOpportunities', () => ({
  useMarketWideOpportunities: () => ({
    rows: (hookState.rows as MarketWideResultRow[] | null) ?? [
      row(200, 'Widget Beta'),
      row(300, 'Widget Gamma'),
    ],
    loading: hookState.loading,
    hasRun: hookState.hasRun,
    error: hookState.error,
    fetchedAt: hookState.fetchedAt,
    unavailableSources: hookState.unavailableSources,
    run: hookState.run,
  }),
}));
vi.mock('./marketWidePage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./marketWidePage')>()),
  MARKET_WIDE_PAGE_SIZE: 5,
}));
vi.mock('@/features/skills/useAccountSkillLevels', () => ({
  useAccountSkillLevels: () => hookState.skills,
}));
vi.mock('@/features/market/useTradeHubStandings', () => ({
  useTradeHubStandings: () => ({}),
  tradeHubStanding: () => undefined,
}));

const catalog = {
  entries: [],
  byBlueprintTypeID: new Map(),
  byProductTypeID: new Map([[200, { blueprintTypeID: 1200, productTypeID: 200 }]]),
} as unknown as BlueprintCatalog;

function renderPanel(
  actions = fakeItemActions(),
  initialEntries = ['/'],
  onStartPlan: ComponentProps<typeof MarketWideOpportunitiesPanel>['onStartPlan'] = () =>
    Promise.resolve(false),
  extra: {
    catalog?: BlueprintCatalog;
    startFolded?: boolean;
    trees?: Record<string, never> | null;
    treesFailed?: boolean;
    onRetryTrees?: () => void;
  } = {}
) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      {withItemActions(
        <MarketWideOpportunitiesPanel
          hub={{ id: 'jita' } as unknown as TradeHub}
          trees={'trees' in extra ? extra.trees! : {}}
          treesFailed={extra.treesFailed}
          onRetryTrees={extra.onRetryTrees}
          catalog={extra.catalog ?? catalog}
          modifiers={{} as CharacterModifiers}
          activeCharacterId={null}
          onStartPlan={onStartPlan}
          ownedBlueprints={[]}
          assumedMe={0}
          assumedTe={0}
          startFolded={extra.startFolded}
        />,
        actions
      )}
    </MemoryRouter>
  );
}

describe('MarketWideOpportunitiesPanel row context menu', () => {
  it('shows each product against its 90-day median once ticked, amber from +20%', () => {
    renderPanel();
    expect(screen.queryByRole('columnheader', { name: /vs 90d/ })).not.toBeInTheDocument();
    act(() =>
      useVisibleMarketWideColumns.setState({ value: [...MARKET_WIDE_DEFAULT_COLUMNS, 'vs90d'] })
    );
    expect(screen.getByRole('columnheader', { name: /vs 90d/ })).toBeInTheDocument();
    expect(screen.getByText('+25%')).toHaveClass('text-warning');
    act(() => useVisibleMarketWideColumns.setState({ value: MARKET_WIDE_DEFAULT_COLUMNS }));
  });

  it('shows the product name as plain text: the row click is Start plan', () => {
    renderPanel();
    expect(screen.queryByRole('link', { name: 'Widget Beta' })).not.toBeInTheDocument();
    expect(screen.getByText('Widget Beta')).toBeInTheDocument();
  });

  it('starts the plan on a row click; a row with no catalog entry is inert', () => {
    const onStartPlan = vi.fn(() => Promise.resolve(false));
    renderPanel(fakeItemActions(), ['/'], onStartPlan);
    const beta = screen.getByText('Widget Beta').closest('tr')!;
    const gamma = screen.getByText('Widget Gamma').closest('tr')!;
    fireEvent.click(gamma);
    expect(onStartPlan).not.toHaveBeenCalled();
    expect(beta).toHaveAttribute('tabindex', '0');
    fireEvent.click(screen.getByText('Widget Beta'));
    expect(onStartPlan).toHaveBeenCalledTimes(1);
  });

  it('opens the plan at the ME/TE the row was priced at', () => {
    hookState.rows = [row(200, 'Widget Beta', { me: 10, te: 20 })];
    const onStartPlan = vi.fn(() => Promise.resolve(false));
    renderPanel(fakeItemActions(), ['/'], onStartPlan);
    fireEvent.click(screen.getByText('Widget Beta'));
    expect(onStartPlan).toHaveBeenCalledWith(expect.anything(), { me: 10, te: 20 });
    hookState.rows = null;
  });

  it('carries the same row menu as Ranked builds, Price history included', async () => {
    const user = userEvent.setup();
    renderPanel();
    const row = screen.getByText('Widget Beta').closest('tr')!;
    expect(within(row).getByRole('button', { name: 'Plan' })).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: /More actions for Widget Beta/ }));
    expect(await screen.findByRole('menuitem', { name: 'Track' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Show info/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Price history' })).toBeInTheDocument();
  });
});

describe('MarketWideOpportunitiesPanel layout', () => {
  it('folds to its header when the pilot owns blueprints, and opens on request', async () => {
    const user = userEvent.setup();
    renderPanel(fakeItemActions(), ['/'], undefined, { startFolded: true });
    expect(screen.queryByText('Widget Beta')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByText('Widget Beta')).toBeInTheDocument();
  });

  it('is open when the pilot owns none', () => {
    renderPanel();
    expect(screen.getByText('Widget Beta')).toBeInTheDocument();
  });

  it('keeps Plan visible and starts with Order depth off the table', () => {
    renderPanel();
    for (const name of ['Depth', 'Time', 'Blueprint'])
      expect(screen.queryByRole('columnheader', { name })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Plan' })).not.toHaveLength(0);
  });
});

describe('MarketWideOpportunitiesPanel skill gate chips', () => {
  const gatedCatalog = {
    entries: [],
    byBlueprintTypeID: new Map(
      [400, 401, 402, 403].map((id) => [
        id + 1000,
        {
          blueprint: {
            skills: [
              { typeID: 1, level: 5 },
              { typeID: 2, level: 5 },
              ...(id === 403 ? [{ typeID: 3, level: 4 }] : []),
            ],
          },
        },
      ])
    ),
    byProductTypeID: new Map(),
  } as unknown as BlueprintCatalog;

  it('quiets the chip on rows sharing the page’s gate; a differing row keeps it', () => {
    hookState.skills = new Map([[1, {}]]);
    hookState.rows = [400, 401, 402, 403].map((id) => row(id, `Gated ${id}`));
    try {
      renderPanel(fakeItemActions(), ['/'], undefined, { catalog: gatedCatalog });
      expect(screen.queryByText('2 skills short')).not.toBeInTheDocument();
      expect(screen.getByText('3 skills short')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /2 skills short/ })).toHaveLength(3);
    } finally {
      hookState.skills = new Map();
      hookState.rows = null;
    }
  });
});

describe('MarketWideOpportunitiesPanel blueprint sources', () => {
  it('names where each row’s blueprint comes from', () => {
    renderPanel();
    const beta = screen.getByText('Widget Beta').closest('tr')!;
    const gamma = screen.getByText('Widget Gamma').closest('tr')!;
    expect(within(beta).getByText('Owned')).toBeInTheDocument();
    expect(within(gamma).getByText('Contract')).toBeInTheDocument();
  });

  it('leaves the default NPC market source unsaid', () => {
    hookState.rows = [row(200, 'Widget Beta', { blueprintSource: 'market' })];
    try {
      renderPanel();
      expect(screen.queryByText('NPC market')).not.toBeInTheDocument();
    } finally {
      hookState.rows = null;
    }
  });

  it('says which sources it could not check, since their rows may be missing', () => {
    hookState.unavailableSources = ['contract', 'lpStore'];
    try {
      renderPanel();
      expect(
        screen.getByText(/Couldn't check Contract, LP store — products whose blueprint/)
      ).toBeInTheDocument();
    } finally {
      hookState.unavailableSources = [];
    }
  });

  it('adds no note when every source was read', () => {
    renderPanel();
    expect(screen.queryByText(/Couldn't check/)).not.toBeInTheDocument();
  });
});

describe('MarketWideOpportunitiesPanel filters', () => {
  it('re-scans without a tier the pilot turns off', async () => {
    hookState.run.mockClear();
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    await user.click(screen.getByRole('button', { name: /^Tier:/ }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Faction' }));

    expect(hookState.run).toHaveBeenCalledTimes(1);
    const [filters] = hookState.run.mock.calls[0]!;
    expect(filters.tiers.has('faction')).toBe(false);
    expect(filters.tiers.has('tech1')).toBe(true);
  });

  it('caps build cost on the ranked rows without re-scanning', async () => {
    hookState.run.mockClear();
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    await user.click(screen.getByRole('combobox', { name: 'Max build cost' }));
    await user.click(await screen.findByRole('option', { name: 'Build cost up to 100M' }));

    expect(screen.getByText('Widget Beta')).toBeInTheDocument();
    expect(screen.queryByText('Widget Gamma')).not.toBeInTheDocument();
    expect(hookState.run).not.toHaveBeenCalled();
  });
});

describe('MarketWideOpportunitiesPanel filters: skill gate, mid-scan, phone', () => {
  it('keeps "Hide skill-gated" among the filters, and toggling it does not re-scan', async () => {
    hookState.run.mockClear();
    const user = userEvent.setup();
    renderPanel();
    const skills = screen.queryByRole('group', { name: 'Skills' });
    expect(skills).toBeNull();
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    await user.click(
      within(screen.getByRole('group', { name: 'Skills' })).getByRole('button', {
        name: 'Hide skill-gated',
      })
    );
    expect(hookState.run).not.toHaveBeenCalled();
  });

  it('re-scans on a tier change while the first scan is still running', async () => {
    hookState.run.mockClear();
    hookState.loading = true;
    hookState.hasRun = false;
    try {
      const user = userEvent.setup();
      renderPanel();
      await user.click(screen.getByRole('button', { name: /Filters/ }));
      await user.click(screen.getByRole('button', { name: /^Tier:/ }));
      await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Faction' }));
      expect(hookState.run).toHaveBeenCalledTimes(1);
    } finally {
      hookState.loading = false;
      hookState.hasRun = true;
    }
  });

  it("sizes the title-bar filter button to Scan's own on a phone", () => {
    hookState.isPhone = true;
    try {
      renderPanel();
      const filters = screen.getByRole('button', { name: /Filters/ });
      const scan = screen.getByRole('button', { name: 'Scan' });
      const header = scan.closest('header')!;
      expect(header).toContainElement(filters);
      expect(screen.getAllByRole('button', { name: /Filters/ })).toHaveLength(1);
      expect(filters).toHaveClass('size-9', 'md:size-7');
      expect(scan).toHaveClass('h-9', 'md:h-7');
    } finally {
      hookState.isPhone = false;
    }
  });

  it('puts the filter button in the title bar beside Scan with a pointer too, opening a popover', async () => {
    const user = userEvent.setup();
    renderPanel();
    const filters = screen.getByRole('button', { name: /Filters/ });
    expect(screen.getByRole('button', { name: 'Scan' }).closest('header')).toContainElement(
      filters
    );
    await user.click(filters);
    expect(screen.getByRole('dialog', { name: 'Filters' })).toContainElement(
      screen.getByRole('combobox', { name: 'Max build cost' })
    );
  });
});

describe('MarketWideOpportunitiesPanel on a phone', () => {
  it('ranks the scan as cards rather than table rows', () => {
    hookState.isPhone = true;
    try {
      renderPanel();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(screen.getByText('2 products')).toBeInTheDocument();
      const beta = screen.getByText('Widget Beta').closest('li')!;
      expect(within(beta).getByText('#1')).toBeInTheDocument();
      expect(
        within(beta).getByRole('button', { name: 'Start a plan for Widget Beta' })
      ).toBeInTheDocument();
    } finally {
      hookState.isPhone = false;
    }
  });
});

describe('MarketWideOpportunitiesPanel paging', () => {
  const many = (count: number) =>
    Array.from({ length: count }, (_, i) =>
      row(10_000 + i, `Widget ${i}`, { iskPerHour: 1_000_000 - i })
    );

  afterEach(() => {
    hookState.rows = null;
  });

  it('shows the top page, then the next on request', async () => {
    hookState.rows = many(12);
    const user = userEvent.setup();
    renderPanel();
    expect(screen.getByText('Showing 5 of 12')).toBeInTheDocument();
    expect(screen.queryByText('Widget 5')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show next 5' }));
    expect(screen.getByText('Showing 10 of 12')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show the last 2' }));
    expect(screen.getByText('Widget 11')).toBeInTheDocument();
    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Show (next|the last)/ })).not.toBeInTheDocument();
  });

  it('starts back at the top page on a new scan', async () => {
    hookState.rows = many(12);
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByRole('button', { name: 'Show next 5' }));
    await user.click(screen.getByRole('button', { name: 'Scan' }));
    expect(screen.getByText('Showing 5 of 12')).toBeInTheDocument();
  });

  it('cuts the page from the whole ranking under the URL sort, not the ISK/hour top page', () => {
    hookState.rows = many(12).map((r, i) => (i === 9 ? { ...r, buildCost: 1 } : r));
    renderPanel(undefined, ['/?marketWide.sort=buildCost:asc']);
    expect(screen.getByText('Widget 9')).toBeInTheDocument();
  });
});

describe('MarketWideOpportunitiesPanel sales and price sanity', () => {
  it('hides products that rarely sell once the filter is on, and re-scans nothing', async () => {
    hookState.run.mockClear();
    const user = userEvent.setup();
    renderPanel();
    expect(screen.getByText('Widget Beta')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    await user.click(screen.getByRole('button', { name: 'Hide rarely sold (under 5/day)' }));

    expect(screen.queryByText('Widget Beta')).not.toBeInTheDocument();
    expect(screen.getByText('Widget Gamma')).toBeInTheDocument();
    expect(hookState.run).not.toHaveBeenCalled();
  });

  it('marks a row priced at the average instead of a troll sell order', () => {
    renderPanel();
    const gamma = screen.getByText('Widget Gamma').closest('tr')!;
    const beta = screen.getByText('Widget Beta').closest('tr')!;
    expect(
      within(gamma).getByRole('button', { name: /Priced at the average/ })
    ).toBeInTheDocument();
    expect(within(beta).queryByRole('button', { name: /Priced at the average/ })).toBeNull();
  });
});

describe('MarketWideOpportunitiesPanel margin and time (issue #2297)', () => {
  beforeEach(() => useVisibleMarketWideColumns.setState({ value: MARKET_WIDE_COLUMN_IDS }));
  const productOrder = () =>
    screen
      .getAllByText(/^Widget/)
      .map((node) => node.textContent)
      .filter((name) => name?.startsWith('Widget'));

  afterEach(() => {
    hookState.rows = null;
  });

  it('shows Margin then Time, both before ISK/hour', () => {
    renderPanel();
    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent ?? '');
    const at = (label: string) => headers.findIndex((h) => h.startsWith(label));
    expect(at('Margin')).toBeGreaterThan(-1);
    expect(at('Margin')).toBeLessThan(at('Time'));
    expect(at('Time')).toBeLessThan(at('ISK/hour'));
    const beta = screen.getByText('Widget Beta').closest('tr')!;
    expect(within(beta).getByText('18.4%')).toBeInTheDocument();
    expect(within(beta).getByText(formatDuration(3600))).toBeInTheDocument();
  });

  it('sorts by margin from the URL, with an unknown margin last', () => {
    hookState.rows = [
      row(200, 'Widget Beta', { marginPct: null }),
      row(300, 'Widget Gamma', { marginPct: 40 }),
      row(400, 'Widget Delta', { marginPct: 10 }),
    ];
    renderPanel(undefined, ['/?marketWide.sort=margin:desc']);
    expect(productOrder()).toEqual(['Widget Gamma', 'Widget Delta', 'Widget Beta']);
    expect(
      within(screen.getByText('Widget Beta').closest('tr')!).getByText(i18n.t('common.unknown'))
    ).toBeInTheDocument();
  });

  it('sorts by time from the URL', () => {
    hookState.rows = [
      row(200, 'Widget Beta', { seconds: 7200 }),
      row(300, 'Widget Gamma', { seconds: 1800 }),
      row(400, 'Widget Delta', { seconds: 3600 }),
    ];
    renderPanel(undefined, ['/?marketWide.sort=duration:asc']);
    expect(productOrder()).toEqual(['Widget Gamma', 'Widget Delta', 'Widget Beta']);
  });
});

describe('MarketWideOpportunitiesPanel ISK/day', () => {
  beforeEach(() => useVisibleMarketWideColumns.setState({ value: MARKET_WIDE_COLUMN_IDS }));
  const productOrder = () =>
    screen
      .getAllByText(/^Widget/)
      .map((node) => node.textContent)
      .filter((name) => name?.startsWith('Widget'));

  afterEach(() => {
    hookState.rows = null;
    hookState.demand = null;
  });

  const threeRows = () => [
    row(200, 'Widget Beta'),
    row(300, 'Widget Gamma'),
    row(400, 'Widget Delta'),
  ];

  it('shows ISK/day after ISK/hour, with – where sales are unread', () => {
    hookState.rows = threeRows();
    renderPanel();
    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent ?? '');
    const at = (label: string) => headers.findIndex((h) => h.startsWith(label));
    expect(at('ISK/day')).toBe(at('ISK/hour') + 1);
    expect(
      within(screen.getByText('Widget Delta').closest('tr')!).getAllByText(i18n.t('common.unknown'))
        .length
    ).toBeGreaterThan(0);
  });

  it('marks a bursty product in its ISK/day cell, and leaves a steady one bare', () => {
    const aggregate = (daysWithTrades: number, orderSum: number) => ({
      volume: 3000,
      daysWithTrades,
      orderSum,
      recentSalePrice: 100,
      latestDay: { date: '2026-12-01', highest: 100, lowest: 90 },
    });
    hookState.demand = {
      asOf: '2026-12-01',
      lastSyncedAt: 1,
      days: 30,
      types: new Map([
        [200, aggregate(10, 40)],
        [300, aggregate(28, 200)],
      ]),
    };
    hookState.rows = threeRows();
    renderPanel();
    const rowOf = (name: string) => within(screen.getByText(name).closest('tr')!);
    const bursts = i18n.t('market.hauling.demand.bursts');
    expect(rowOf('Widget Beta').getByText(bursts)).toBeInTheDocument();
    expect(
      rowOf('Widget Beta').getByRole('img', {
        name: i18n.t('market.hauling.demandDays', { count: 10 }),
      })
    ).toBeInTheDocument();
    expect(rowOf('Widget Gamma').queryByText(bursts)).toBeNull();
    expect(rowOf('Widget Gamma').queryByText(i18n.t('market.hauling.demand.rarely'))).toBeNull();
  });

  it('shows no demand mark when demand data is missing', () => {
    hookState.rows = threeRows();
    renderPanel();
    expect(screen.queryByText(i18n.t('market.hauling.demand.bursts'))).toBeNull();
    expect(screen.queryByText(i18n.t('market.hauling.demand.rarely'))).toBeNull();
  });

  it('sorts by ISK/day descending with unknown last, volume-capped below the better seller', () => {
    hookState.rows = threeRows();
    renderPanel(undefined, ['/?marketWide.sort=iskPerDay:desc']);
    expect(productOrder()).toEqual(['Widget Gamma', 'Widget Beta', 'Widget Delta']);
  });

  it('keeps ISK/hour as the default sort', () => {
    hookState.rows = [
      row(200, 'Widget Beta', { iskPerHour: 1 }),
      row(300, 'Widget Gamma', { iskPerHour: 2 }),
    ];
    renderPanel();
    expect(productOrder()).toEqual(['Widget Gamma', 'Widget Beta']);
  });

  it('changes the figures with the share in the funnel, and remembers it', async () => {
    hookState.rows = threeRows();
    const user = userEvent.setup();
    renderPanel();
    const gammaRow = () => screen.getByText('Widget Gamma').closest('tr')!;
    const before = gammaRow().textContent;
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    await user.click(screen.getByRole('combobox', { name: 'Share of daily sales' }));
    await user.click(await screen.findByRole('option', { name: '25% of daily sales' }));
    expect(gammaRow().textContent).not.toBe(before);
    expect(useSalesShare.getState().value).toBe('25');
  });

  it('reads the share from the URL', () => {
    hookState.rows = threeRows();
    const base = renderPanel(undefined, ['/']);
    const before = screen.getByText('Widget Gamma').closest('tr')!.textContent;
    base.unmount();
    renderPanel(undefined, ['/?marketWide.share=5']);
    expect(screen.getByText('Widget Gamma').closest('tr')!.textContent).not.toBe(before);
  });
});

describe('MarketWideOpportunitiesPanel data age and failure (#2845)', () => {
  afterEach(() => {
    hookState.error = false;
    hookState.fetchedAt = null;
    hookState.run.mockClear();
  });

  it('shows how old the last scan is', () => {
    hookState.fetchedAt = new Date();
    const { container } = renderPanel();
    expect(container.querySelector('time')).not.toBeNull();
  });

  it('shows an error with Try again, not "no results", when the scan failed', async () => {
    hookState.error = true;
    hookState.rows = [];
    try {
      const user = userEvent.setup();
      renderPanel();
      expect(screen.getByText('The scan failed')).toBeInTheDocument();
      expect(screen.queryByText(/sells often enough at this hub/)).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      expect(hookState.run).toHaveBeenCalledTimes(1);
    } finally {
      hookState.rows = null;
    }
  });
});

describe('MarketWideOpportunitiesPanel scan outcome announcement', () => {
  afterEach(() => {
    hookState.rows = null;
    hookState.error = false;
  });
  const statusText = () =>
    screen
      .getAllByRole('status')
      .map((el) => el.textContent)
      .join('|');

  it('reads the product count when the scan has rows', async () => {
    hookState.rows = [row(200, 'A'), row(201, 'B'), row(202, 'C')];
    renderPanel();
    await waitFor(() => expect(statusText()).toMatch(/3 products/));
  });

  it('reads the no-results title when the scan found nothing', async () => {
    hookState.rows = [];
    renderPanel();
    await waitFor(() => expect(statusText()).toMatch(/No results|nothing/i));
  });

  it('reads the error title when the scan failed', async () => {
    hookState.error = true;
    renderPanel();
    await waitFor(() => expect(statusText()).toMatch(/fail|couldn|error/i));
  });
});

describe('MarketWideOpportunitiesPanel offline', () => {
  function setOnline(value: boolean | null) {
    if (value === null) Reflect.deleteProperty(navigator, 'onLine');
    else Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value });
  }
  afterEach(() => {
    setOnline(null);
    hookState.hasRun = true;
  });

  it('keeps Scan from running while offline, and says why', async () => {
    setOnline(false);
    const user = userEvent.setup();
    renderPanel();
    const scan = screen.getByRole('button', { name: 'Scan' });
    expect(scan).toHaveAttribute('aria-disabled', 'true');
    await user.click(scan);
    expect(hookState.run).not.toHaveBeenCalled();
    await user.hover(scan);
    expect(await screen.findByRole('tooltip', {}, { timeout: 3000 })).toHaveTextContent(
      'Needs a connection'
    );
  });

  it('scans as usual while online', async () => {
    setOnline(true);
    hookState.run.mockClear();
    renderPanel();
    await userEvent.click(screen.getByRole('button', { name: 'Scan' }));
    expect(hookState.run).toHaveBeenCalledTimes(1);
  });

  it('says the market-wide build data is not downloaded, with a retry, when its trees failed to load', async () => {
    hookState.hasRun = false;
    const onRetryTrees = vi.fn();
    renderPanel(fakeItemActions(), ['/'], undefined, {
      trees: null,
      treesFailed: true,
      onRetryTrees,
    });
    expect(
      screen.getAllByText("Market-wide build data hasn't been downloaded yet").length
    ).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetryTrees).toHaveBeenCalledTimes(1);
  });
});
