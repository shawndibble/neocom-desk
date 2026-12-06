import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import type { BpcContractRow } from '@/engine/contracts/bpcSearch';
import type { LoyaltyStoreOffer, RegionOrder } from '@/esi/endpoints';
import { findLpOfferMatches, type LpOfferMatch } from '@/features/market/appraisalLpAcquisition';
import { getOrderBook } from '@/features/market/orderBook';
import { loadGlobalMarkets } from '@/sde/loadMarketSde';
import { loadPublicBpcContracts } from '@/features/bpcContracts/syncedContracts';
import { DEFAULT_LP_VALUE, useLpValue } from '@/features/loyalty/lpValue';
import { ItemContextMenu, ItemMoreActions } from '@/features/market/ItemContextMenu';
import { FakeItemActions } from '@/features/market/__fixtures__/itemActions';
import { BlueprintAcquisitionModal, type AcquisitionOwnedCopy } from './BlueprintAcquisitionModal';
import { inventionQuote } from '@/engine/industry/invention';
import type { InventionQuoteResult } from './inventionSources';

const phone = vi.hoisted(() => ({ value: false }));
vi.mock('@/lib/useIsPhone', () => ({ useIsPhone: () => phone.value }));
vi.mock('@/features/market/appraisalLpAcquisition', () => ({ findLpOfferMatches: vi.fn() }));
vi.mock('@/features/loyalty/marketLpValue', () => ({
  loadMarketLpValues: vi.fn(
    async (ids: Iterable<number>) =>
      new Map([...ids].map((id) => [id, id === 1000125 ? 1000 : id === 1000126 ? 500 : null]))
  ),
}));
vi.mock('@/features/market/orderBook', () => ({ getOrderBook: vi.fn() }));
vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: vi.fn(
    async (ids: readonly number[]) =>
      new Map(
        ids.map((id) => [id, id === 20418 ? 'Datacore - Mechanical Engineering' : `Type #${id}`])
      )
  ),
}));
vi.mock('@/sde/loadMarketSde', () => ({ loadGlobalMarkets: vi.fn() }));
vi.mock('@/features/bpcContracts/syncedContracts', () => ({ loadPublicBpcContracts: vi.fn() }));
vi.mock('@/features/bpcContracts/blueprintLocation', () => ({
  loadContractLocationInfo: vi.fn(async (id: number) => ({
    name: STATION_NAMES[id] ?? null,
    space: null,
  })),
}));
vi.mock('@/features/bpcContracts/BpcContractModal', () => ({
  BpcContractModal: ({ row, regionName }: { row: BpcContractRow; regionName: string }) => (
    <div
      role="dialog"
      aria-label="Contract detail"
    >{`contract ${row.contractId} in ${regionName}`}</div>
  ),
}));
vi.mock('@/features/communities/AskToCopyDialog', () => ({
  AskToCopyDialog: ({ holderName }: { holderName: string }) => (
    <div role="dialog" aria-label="Ask to copy">{`ask ${holderName}`}</div>
  ),
}));
vi.mock('@/features/travel/SetWaypointMenuItem', async () => {
  const { MenuItem } = await import('@/components/ui');
  return {
    SetWaypointMenuItem: ({ locationId, mode = 'set' }: { locationId: number; mode?: string }) => (
      <MenuItem onSelect={() => undefined}>{`${mode} waypoint ${locationId}`}</MenuItem>
    ),
  };
});
vi.mock('@/features/openInEve/OpenInEveMenuItem', async () => {
  const { MenuItem } = await import('@/components/ui');
  return {
    OpenInEveMenuItem: ({ id }: { id: number }) => (
      <MenuItem onSelect={() => undefined}>{`open in EVE ${id}`}</MenuItem>
    ),
  };
});
vi.mock('@/features/bpcContracts/regionNames', () => ({
  loadRegionName: vi.fn(async (id: number) => REGION_NAMES[id] ?? null),
}));

const JITA_44 = 60003760;
const PERIMETER = 60000001;
const AMARR_STATION = 60008494;
const THE_FORGE = 10000002;
const DOMAIN = 10000043;
const STATION_NAMES: Record<number, string> = {
  [JITA_44]: 'Jita IV - Moon 4',
  [PERIMETER]: 'Perimeter II',
  [AMARR_STATION]: 'Amarr VIII',
};
const REGION_NAMES: Record<number, string> = { [THE_FORGE]: 'The Forge', [DOMAIN]: 'Domain' };

const mockedFindLpOfferMatches = vi.mocked(findLpOfferMatches);
const mockedGetOrderBook = vi.mocked(getOrderBook);
const mockedLoadGlobalMarkets = vi.mocked(loadGlobalMarkets);
const mockedLoadContracts = vi.mocked(loadPublicBpcContracts);

const ASTERO_BP = 33468;

const ASTERO_BPC_OFFER: LoyaltyStoreOffer = {
  offer_id: 1,
  type_id: ASTERO_BP,
  quantity: 1,
  isk_cost: 12_000_000,
  lp_cost: 950_000,
  required_items: [],
};

function lpMatch(overrides: Partial<LpOfferMatch> = {}): LpOfferMatch {
  return {
    corporationId: 1000125,
    corpName: 'Sisters of EVE',
    offer: ASTERO_BPC_OFFER,
    playerLp: 1_000_000,
    ...overrides,
  };
}

function lpResult(matches: LpOfferMatch[]) {
  return {
    matchesByTypeId: new Map(matches.length ? [[ASTERO_BP, matches]] : []),
    requiredItemTypeIds: [],
  };
}

function contract(overrides: Partial<BpcContractRow> = {}): BpcContractRow {
  return {
    contractId: 1,
    regionId: THE_FORGE,
    locationId: JITA_44,
    typeId: ASTERO_BP,
    price: 30_000_000,
    isAuction: false,
    me: 10,
    te: 20,
    runs: 10,
    quantity: 1,
    dateExpired: 0,
    isMultiType: false,
    ...overrides,
  };
}

function snapshot(copies: BpcContractRow[], originals: BpcContractRow[] = []) {
  return {
    data: { rows: copies, originals, lastSyncedAt: 0 },
    fromCache: false,
    fetchedAt: 0,
  } as unknown as Awaited<ReturnType<typeof loadPublicBpcContracts>>;
}

function sellOrder(overrides: Partial<RegionOrder> = {}): RegionOrder {
  return {
    duration: 365,
    is_buy_order: false,
    issued: '2026-09-01T00:00:00Z',
    location_id: JITA_44,
    min_volume: 1,
    order_id: 1,
    price: 5_000_000,
    range: 'region',
    system_id: 30000142,
    type_id: ASTERO_BP,
    volume_remain: 3,
    volume_total: 3,
    ...overrides,
  };
}

function orderBook(orders: RegionOrder[]) {
  return { orders, truncated: false, fetchedAt: 0 };
}

beforeEach(async () => {
  await db.settings.clear();
  useLpValue.setState({ value: DEFAULT_LP_VALUE, hydrated: false });
  mockedFindLpOfferMatches.mockResolvedValue(lpResult([]));
  mockedGetOrderBook.mockResolvedValue(orderBook([]));
  mockedLoadGlobalMarkets.mockResolvedValue([]);
  mockedLoadContracts.mockResolvedValue(snapshot([]));
});

afterEach(() => vi.clearAllMocks());

function renderModal(
  overrides: Partial<React.ComponentProps<typeof BlueprintAcquisitionModal>> = {}
) {
  const props: React.ComponentProps<typeof BlueprintAcquisitionModal> = {
    onClose: vi.fn(),
    characterId: 1,
    blueprintTypeID: ASTERO_BP,
    blueprintName: 'Astero Blueprint',
    ownedCopies: [] as readonly AcquisitionOwnedCopy[],
    sourcing: undefined,
    onSourcingChange: vi.fn(),
    onSearchBpcSourcing: vi.fn(),
    planHubId: 'jita',
    ...overrides,
  };
  render(
    <MemoryRouter>
      <BlueprintAcquisitionModal {...props} />
    </MemoryRouter>
  );
  return props;
}

function section(heading: string): HTMLElement {
  return screen.getByRole('heading', { name: heading }).closest('section')!;
}

function itemMenuFor(typeId: number, trigger: React.ReactElement) {
  return (
    <FakeItemActions>
      <ItemContextMenu typeId={typeId} itemName="Astero Blueprint" blueprintTypeID={null}>
        {trigger}
      </ItemContextMenu>
    </FakeItemActions>
  );
}

function itemActionsFor(typeId: number) {
  return (
    <FakeItemActions>
      <ItemMoreActions typeId={typeId} itemName="Astero Blueprint" blueprintTypeID={null} />
    </FakeItemActions>
  );
}

function table() {
  return screen.findByRole('table', { name: 'Ways to get this blueprint' });
}

async function rowWith(text: string | RegExp): Promise<HTMLElement> {
  const tbl = await table();
  const cell = await within(tbl).findByText(text);
  return cell.closest('[role="row"]') as HTMLElement;
}

const COMMUNITY_COPY = {
  kind: 'community' as const,
  me: 10,
  te: 18,
  runs: null,
  quantity: 1,
  memberName: 'Ana Vex',
  stale: true,
  placeName: 'K2-18 - Home',
  systemId: null,
  askable: null,
};

describe('BlueprintAcquisitionModal — one list of every source', () => {
  it('lists owned, community, contract, market and LP options in one table', async () => {
    mockedLoadContracts.mockResolvedValue(snapshot([contract()]));
    mockedGetOrderBook.mockResolvedValue(orderBook([sellOrder()]));
    mockedFindLpOfferMatches.mockResolvedValue(lpResult([lpMatch()]));
    renderModal({ ownedCopies: [{ me: 8, te: 16, runs: 5 }], communityCopies: [COMMUNITY_COPY] });
    const tbl = await table();
    await waitFor(() => expect(within(tbl).getAllByText('Contract').length).toBe(1));
    for (const source of ['Owned', 'Community', 'Market', 'LP']) {
      expect(within(tbl).getByText(source)).toBeInTheDocument();
    }
    expect(within(tbl).getByText('Shared by Ana Vex')).toBeInTheDocument();
    expect(within(tbl).getByText('Stale')).toBeInTheDocument();
    expect(within(tbl).getByRole('link', { name: /Sisters of EVE/ })).toBeInTheDocument();
  });

  it('writes an owned tier with no price, sets its runs, then closes', async () => {
    const user = userEvent.setup();
    const onPickRuns = vi.fn();
    const props = renderModal({ ownedCopies: [{ me: 8, te: 16, runs: 5 }], onPickRuns });
    await user.click(await rowWith('Owned'));
    expect(props.onSourcingChange).toHaveBeenCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { me: 8, te: 16 },
      overridePrice: undefined,
    });
    expect(onPickRuns).toHaveBeenCalledWith(5);
    expect(props.onClose).toHaveBeenCalled();
  });

  it('writes a Shared Blueprint as its tier with no price', async () => {
    const user = userEvent.setup();
    const props = renderModal({ communityCopies: [COMMUNITY_COPY] });
    await user.click(await rowWith('Shared by Ana Vex'));
    expect(props.onSourcingChange).toHaveBeenCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { me: 10, te: 18 },
      overridePrice: undefined,
    });
  });

  it("writes a picked listing's tier and whole asking price", async () => {
    const user = userEvent.setup();
    mockedLoadContracts.mockResolvedValue(snapshot([contract({ price: 42_000_000 })]));
    const props = renderModal();
    await user.click(await rowWith('Contract'));
    expect(props.onSourcingChange).toHaveBeenCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { me: 10, te: 20, original: false },
      overridePrice: 42_000_000,
    });
  });

  it('spreads a picked original over the jobs typed, keeping its price', async () => {
    const user = userEvent.setup();
    const override = { me: 0, te: 0, original: true };
    const props = renderModal({
      sourcing: { acquisitionTierOverride: override, overridePrice: 40_000_000 },
    });
    await user.type(
      await screen.findByRole('textbox', { name: 'Reusing it? Split its cost over' }),
      '4{Enter}'
    );
    expect(props.onSourcingChange).toHaveBeenCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { ...override, spreadJobs: 4 },
    });
    expect(screen.getByText('jobs')).toBeInTheDocument();
  });

  it('says what share of the original this plan pays', async () => {
    renderModal({
      sourcing: {
        acquisitionTierOverride: { me: 0, te: 0, original: true, spreadJobs: 4 },
        overridePrice: 40_000_000,
      },
    });
    expect(
      await screen.findByText('This plan pays 10,000,000 of 40,000,000 ISK.')
    ).toBeInTheDocument();
  });

  it('offers no spread for a picked copy', async () => {
    renderModal({
      sourcing: { acquisitionTierOverride: { me: 10, te: 20, original: false }, overridePrice: 1 },
    });
    await screen.findByText('Using');
    expect(screen.queryByRole('textbox', { name: 'Reusing it? Split its cost over' })).toBeNull();
  });

  it('shows a bundle but never lets it be picked, and hides it on request', async () => {
    const user = userEvent.setup();
    mockedLoadContracts.mockResolvedValue(snapshot([contract({ isMultiType: true })]));
    const props = renderModal();
    const row = await rowWith('Bundle: the price covers the whole contract');
    await user.click(row);
    expect(props.onSourcingChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    await user.click(
      screen.getByRole('button', { name: 'Hide bundles, barter and unpriced offers' })
    );
    expect(await screen.findByText('Nothing matches these filters.')).toBeInTheDocument();
  });

  it('opens a bundle it cannot pick as the contract itself', async () => {
    const user = userEvent.setup();
    mockedLoadContracts.mockResolvedValue(
      snapshot([contract({ contractId: 77, isMultiType: true })])
    );
    renderModal();
    await user.click(await rowWith('Bundle: the price covers the whole contract'));
    expect(screen.getByRole('dialog', { name: 'Contract detail' })).toHaveTextContent(
      'contract 77 in The Forge'
    );
  });

  it('offers View contract, Open in EVE and a waypoint on a contract row', async () => {
    const user = userEvent.setup();
    mockedLoadContracts.mockResolvedValue(snapshot([contract({ contractId: 42 })]));
    const props = renderModal();
    fireEvent.contextMenu(await rowWith('Contract'));
    expect(screen.getByRole('menuitem', { name: `set waypoint ${JITA_44}` })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'open in EVE 42' })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'View contract' }));
    expect(screen.getByRole('dialog', { name: 'Contract detail' })).toHaveTextContent(
      'contract 42'
    );
    expect(props.onSourcingChange).not.toHaveBeenCalled();
  });

  it('offers set and add waypoint on a market row', async () => {
    mockedGetOrderBook.mockResolvedValue(orderBook([sellOrder()]));
    renderModal();
    fireEvent.contextMenu(await rowWith('Market'));
    expect(screen.getByRole('menuitem', { name: `set waypoint ${JITA_44}` })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: `add waypoint ${JITA_44}` })).toBeInTheDocument();
  });

  it('asks a Community Member to copy their original from the row, and travels to their system', async () => {
    const user = userEvent.setup();
    const original = {
      ...COMMUNITY_COPY,
      systemId: 30000142,
      askable: {
        source: 'community',
        typeId: ASTERO_BP,
        runs: -1,
        memberUid: 'u1',
        communities: [{ id: 'c1', name: 'Haulers' }],
      },
    };
    const props = renderModal({ communityCopies: [original] });
    fireEvent.contextMenu(await rowWith('Shared by Ana Vex'));
    expect(screen.getByRole('menuitem', { name: 'add waypoint 30000142' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'ask Ana Vex to copy' }));
    expect(screen.getByRole('dialog', { name: 'Ask to copy' })).toHaveTextContent('ask Ana Vex');
    expect(props.onSourcingChange).not.toHaveBeenCalled();
  });

  it('gives a bundle no View contract item, since its row click already opens it', async () => {
    mockedLoadContracts.mockResolvedValue(
      snapshot([contract({ contractId: 9, isMultiType: true })])
    );
    renderModal();
    fireEvent.contextMenu(await rowWith('Bundle: the price covers the whole contract'));
    expect(screen.queryByRole('menuitem', { name: 'View contract' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'open in EVE 9' })).toBeInTheDocument();
  });

  it("reads the plan's own hub region for contracts", async () => {
    mockedLoadContracts.mockResolvedValue(
      snapshot([
        contract(),
        contract({ contractId: 2, regionId: DOMAIN, locationId: AMARR_STATION }),
      ])
    );
    renderModal();
    expect(await rowWith('Jita IV - Moon 4')).toBeTruthy();
    expect(screen.queryByText('Amarr VIII')).toBeNull();
  });

  it('writes a picked market order as ME0/TE0 at its price', async () => {
    const user = userEvent.setup();
    mockedGetOrderBook.mockResolvedValue(orderBook([sellOrder({ price: 7_000_000 })]));
    const props = renderModal();
    await user.click(await rowWith('Market'));
    expect(props.onSourcingChange).toHaveBeenCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { me: 0, te: 0, original: true },
      overridePrice: 7_000_000,
    });
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('keeps the jobs typed when another original is picked, and drops them for a copy', async () => {
    const user = userEvent.setup();
    mockedGetOrderBook.mockResolvedValue(orderBook([sellOrder({ price: 7_000_000 })]));
    mockedLoadContracts.mockResolvedValue(snapshot([contract({ price: 42_000_000 })]));
    const props = renderModal({
      sourcing: {
        acquisitionTierOverride: { me: 0, te: 0, original: true, spreadJobs: 4 },
        overridePrice: 9_000_000,
      },
    });
    await user.click(await rowWith('Market'));
    expect(props.onSourcingChange).toHaveBeenLastCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { me: 0, te: 0, original: true, spreadJobs: 4 },
      overridePrice: 7_000_000,
    });
    await user.click(await rowWith('Contract'));
    expect(props.onSourcingChange).toHaveBeenLastCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { me: 10, te: 20, original: false },
      overridePrice: 42_000_000,
    });
  });

  it('counts LP as already earned when the pilot has no LP value', async () => {
    const user = userEvent.setup();
    mockedFindLpOfferMatches.mockResolvedValue(lpResult([lpMatch()]));
    const props = renderModal();
    await user.click(await rowWith('LP'));
    expect(props.onSourcingChange).toHaveBeenCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { me: 0, te: 0, original: false },
      overridePrice: 12_000_000,
    });
    expect(mockedFindLpOfferMatches).toHaveBeenCalledWith(1, [ASTERO_BP]);
  });
});

describe('BlueprintAcquisitionModal — filters', () => {
  it('drops a source when its chip is turned off', async () => {
    const user = userEvent.setup();
    mockedLoadContracts.mockResolvedValue(snapshot([contract()]));
    renderModal({ ownedCopies: [{ me: 8, te: 16, runs: 5 }] });
    await rowWith('Contract');
    await user.click(screen.getByRole('button', { name: /^Contracts/ }));
    expect(within(await table()).queryByText('Contract')).toBeNull();
    expect(within(await table()).getByText('Owned')).toBeInTheDocument();
  });

  it('shows only originals, and only a minimum ME, on request', async () => {
    const user = userEvent.setup();
    mockedLoadContracts.mockResolvedValue(
      snapshot([contract()], [contract({ contractId: 2, runs: -1, price: 900_000_000 })])
    );
    renderModal({ ownedCopies: [{ me: 2, te: 4, runs: 5 }] });
    await rowWith('BPO');
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    await user.click(screen.getByRole('button', { name: 'Originals' }));
    expect(within(await table()).queryByText('BPC')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Copies' }));
    await user.click(
      within(screen.getByRole('group', { name: 'Minimum ME' })).getByRole('button', {
        name: '≥ 10',
      })
    );
    expect(within(await table()).queryByText('Owned')).toBeNull();
  });
});

describe('BlueprintAcquisitionModal — what the plan uses', () => {
  it('names the automatic pick and prices every option for the runs the plan needs', async () => {
    const user = userEvent.setup();
    mockedLoadContracts.mockResolvedValue(snapshot([contract({ runs: 1, price: 300_000 })]));
    renderModal({ currentTier: { me: 10, te: 20, pool: { neededRuns: 2 } } });
    expect(await rowWith('300,000')).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: /For 2 runs/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Columns' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: /For 2 runs/ }));
    await user.keyboard('{Escape}');
    expect(await screen.findByRole('columnheader', { name: /For 2 runs/ })).toBeInTheDocument();
    expect(await rowWith('600,000')).toBeTruthy();
    expect(screen.getByRole('status')).toHaveTextContent(
      /Automatic: Contract · BPC · ME 10% \/ TE 20%/
    );
    expect(within(await table()).getByText('Auto')).toBeInTheDocument();
  });

  it('shows an override and resets it to automatic', async () => {
    const user = userEvent.setup();
    const props = renderModal({
      sourcing: { acquisitionTierOverride: { me: 7, te: 14 }, overridePrice: 25_000_000 },
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      /Manual: ME 7% \/ TE 14% · 25,000,000 ISK/
    );
    await user.click(screen.getByRole('button', { name: 'Reset to automatic' }));
    expect(props.onSourcingChange).toHaveBeenCalledWith(ASTERO_BP, {
      acquisitionTierOverride: undefined,
      overridePrice: undefined,
    });
  });

  it('picks from a quick-pick card', async () => {
    const user = userEvent.setup();
    mockedLoadContracts.mockResolvedValue(snapshot([contract({ price: 42_000_000 })]));
    const props = renderModal();
    await user.click(await screen.findByRole('button', { name: /Cheapest to buy/ }));
    expect(props.onSourcingChange).toHaveBeenCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { me: 10, te: 20, original: false },
      overridePrice: 42_000_000,
    });
  });

  it('picks a row from its Use button', async () => {
    const user = userEvent.setup();
    mockedLoadContracts.mockResolvedValue(
      snapshot([contract({ price: 42_000_000 }), contract({ contractId: 2, price: 50_000_000 })])
    );
    const props = renderModal();
    await user.click(await screen.findByRole('button', { name: /^Use Contract.*50,000,000/ }));
    expect(props.onSourcingChange).toHaveBeenCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { me: 10, te: 20, original: false },
      overridePrice: 50_000_000,
    });
  });

  it('keeps a link to the full BPC Sourcing search', async () => {
    const user = userEvent.setup();
    const props = renderModal();
    await user.click(screen.getByRole('button', { name: 'See all in BPC Sourcing' }));
    expect(props.onSearchBpcSourcing).toHaveBeenCalledWith(ASTERO_BP);
  });
});

describe('BlueprintAcquisitionModal — Manual', () => {
  it('forces the typed tier and price, leaving the job runs alone', async () => {
    const user = userEvent.setup();
    const onPickRuns = vi.fn();
    const props = renderModal({ onPickRuns });
    const manual = section('Got one elsewhere?');
    await user.clear(within(manual).getByLabelText('ME'));
    await user.type(within(manual).getByLabelText('ME'), '7');
    await user.clear(within(manual).getByLabelText('TE'));
    await user.type(within(manual).getByLabelText('TE'), '14');
    await user.type(within(manual).getByLabelText('Price'), '25000000');
    await user.click(within(manual).getByRole('button', { name: 'Add & use' }));
    expect(props.onSourcingChange).toHaveBeenCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { me: 7, te: 14 },
      overridePrice: 25_000_000,
    });
    expect(onPickRuns).not.toHaveBeenCalled();
  });
});

describe('BlueprintAcquisitionModal — title actions button (issue #1498)', () => {
  it('renders a focusable "More actions" button beside the title', () => {
    renderModal({ itemActionsFor });
    expect(
      screen.getByRole('button', { name: 'More actions for Astero Blueprint' })
    ).toBeInTheDocument();
  });

  it('opens the identical item menu the title’s right-click path opens', async () => {
    const user = userEvent.setup();
    renderModal({ itemMenuFor, itemActionsFor });

    fireEvent.contextMenu(screen.getByText('Blueprint tier: Astero Blueprint'));
    const contextMenuItems = screen
      .getAllByRole('menuitem')
      .map((item) => item.textContent)
      .sort();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'More actions for Astero Blueprint' }));
    const buttonMenuItems = screen
      .getAllByRole('menuitem')
      .map((item) => item.textContent)
      .sort();

    expect(buttonMenuItems).toEqual(contextMenuItems);
  });
});

describe('BlueprintAcquisitionModal — Invent (issue #3990)', () => {
  function invention(copyJobFee: number | null): {
    result: InventionQuoteResult;
    t1BlueprintName: string;
  } {
    const skills = { science: [4, 4], encryption: 3 };
    return {
      t1BlueprintName: 'Gyrostabilizer I Blueprint',
      result: {
        skills,
        recipe: {
          t1BlueprintTypeID: 1,
          baseProbability: 0.34,
          baseRuns: 10,
          copyTime: 600,
          inventionTime: 6000,
          datacores: [{ typeID: 20418, quantity: 8 }],
          scienceSkills: [
            { typeID: 11452, name: 'Mechanical Engineering' },
            { typeID: 11445, name: 'Minmatar Starship Engineering' },
          ],
          encryptionSkill: { typeID: 21791, name: 'Minmatar Encryption Methods' },
        },
        quote: inventionQuote({
          baseProbability: 0.34,
          baseRuns: 10,
          skills,
          datacores: [{ typeID: 20418, quantity: 8, unitPrice: 500_000 }],
          copyJobFee,
          inventionJobFee: 520_000,
          decryptors: [
            {
              typeID: 34207,
              name: 'Optimized Attainment Decryptor',
              probabilityMultiplier: 1.9,
              me: 1,
              te: -2,
              runs: 2,
              unitPrice: 2_400_000,
            },
          ],
        }),
      },
    };
  }

  it('has no Invent details or chip for a blueprint nothing invents', () => {
    renderModal();
    expect(screen.queryByRole('heading', { name: 'Invent' })).toBeNull();
    expect(screen.getByRole('button', { name: /^Invent/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('lists the inputs, and a row per decryptor choice', async () => {
    renderModal({ invention: invention(20_000) });
    const invent = section('Invent');
    expect(
      await within(invent).findByText(/Datacore - Mechanical Engineering × 8 × 500,000/)
    ).toBeTruthy();
    expect(within(invent).getByText(/20,000 ISK · Gyrostabilizer I Blueprint, 1 run/)).toBeTruthy();
    expect(within(invent).getByText('45.6%')).toBeTruthy();
    expect(await rowWith('No decryptor')).toBeTruthy();
    expect(await rowWith('Optimized Attainment Decryptor (2,400,000 ISK)')).toBeTruthy();
  });

  it('writes a picked tier marked invented, and sets the copy’s runs', async () => {
    const user = userEvent.setup();
    const onPickRuns = vi.fn();
    const props = renderModal({ invention: invention(20_000), onPickRuns });
    await user.click(await rowWith('No decryptor'));
    expect(props.onSourcingChange).toHaveBeenCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { me: 2, te: 4, invented: { runs: 10 } },
      overridePrice: undefined,
    });
    expect(onPickRuns).toHaveBeenCalledWith(10);
  });

  it('says the copy job is unavailable without a T1 original, and offers no pick', async () => {
    const user = userEvent.setup();
    const props = renderModal({ invention: invention(null) });
    expect(
      within(section('Invent')).getByText(/no character owns Gyrostabilizer I Blueprint/)
    ).toBeTruthy();
    await user.click(await rowWith('No decryptor'));
    expect(props.onSourcingChange).not.toHaveBeenCalled();
  });

  it('plans invention for an estimate row with Plan it, without picking it', async () => {
    const user = userEvent.setup();
    const onPlanInvention = vi.fn();
    const props = renderModal({
      invention: invention(null),
      onPlanInvention,
      currentTier: { me: 0, te: 0, pool: { neededRuns: 15 } },
    });
    const row = await rowWith('No decryptor');
    await user.click(within(row).getByRole('button', { name: /^Plan it/ }));
    expect(onPlanInvention).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'invent', decryptor: null, runs: 10 }),
      2
    );
    expect(props.onSourcingChange).not.toHaveBeenCalled();
  });

  it('offers Plan it in the phone card, where the Pick column is hidden', async () => {
    phone.value = true;
    try {
      const user = userEvent.setup();
      const onPlanInvention = vi.fn();
      const props = renderModal({
        invention: invention(null),
        onPlanInvention,
        currentTier: { me: 0, te: 0, pool: { neededRuns: 15 } },
      });
      const row = await rowWith('No decryptor');
      await user.click(within(row).getByRole('button', { name: /^Plan it/ }));
      expect(onPlanInvention).toHaveBeenCalledTimes(1);
      expect(props.onSourcingChange).not.toHaveBeenCalled();
    } finally {
      phone.value = false;
    }
  });

  it('lists your Invention Plan as a source and picks it at the plan price', async () => {
    const user = userEvent.setup();
    const props = renderModal({
      invention: invention(20_000),
      inventionPlanRow: {
        kind: 'inventionPlan',
        planId: 'inv',
        planName: 'Astero Blueprint copy',
        decryptorName: 'Optimized Attainment Decryptor',
        me: 3,
        te: 2,
        runs: 12,
        price: 9_000_000,
        perRun: 750_000,
        pickable: true,
      },
    });
    await user.click(await rowWith('Astero Blueprint copy'));
    expect(props.onSourcingChange).toHaveBeenCalledWith(ASTERO_BP, {
      acquisitionTierOverride: { me: 3, te: 2, invented: { runs: 12, planId: 'inv' } },
      overridePrice: 9_000_000,
    });
  });
});

describe('BlueprintAcquisitionModal — empty and failed states', () => {
  it('says no sources were found when nothing is on offer', async () => {
    renderModal();
    expect(await screen.findByText('No sources found')).toBeInTheDocument();
    expect(screen.queryByText(/these filters/)).toBeNull();
  });

  it('resets the filters from the empty state', async () => {
    const user = userEvent.setup();
    mockedLoadContracts.mockResolvedValue(snapshot([contract({ isMultiType: true })]));
    renderModal();
    await rowWith('Bundle: the price covers the whole contract');
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    await user.click(
      screen.getByRole('button', { name: 'Hide bundles, barter and unpriced offers' })
    );
    await user.click(await screen.findByRole('button', { name: 'Reset filters' }));
    await rowWith('Bundle: the price covers the whole contract');
  });

  it('shows a failed source as an alert and retries only that source', async () => {
    const user = userEvent.setup();
    mockedLoadContracts.mockRejectedValueOnce(new Error('down'));
    renderModal();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Public contract offers aren't available right now.");
    expect(screen.queryByText(/these filters/)).toBeNull();
    expect(screen.queryByText('No sources found')).toBeNull();
    const calls = mockedGetOrderBook.mock.calls.length;
    mockedLoadContracts.mockResolvedValue(snapshot([contract()]));
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await rowWith('Contract');
    expect(mockedGetOrderBook.mock.calls.length).toBe(calls);
  });

  it('keeps the filter empty state when another source failed', async () => {
    const user = userEvent.setup();
    mockedLoadContracts.mockResolvedValue(snapshot([contract({ isMultiType: true })]));
    mockedGetOrderBook.mockRejectedValue(new Error('down'));
    renderModal();
    await rowWith('Bundle: the price covers the whole contract');
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    await user.click(
      screen.getByRole('button', { name: 'Hide bundles, barter and unpriced offers' })
    );
    expect(await screen.findByRole('button', { name: 'Reset filters' })).toBeInTheDocument();
    expect(screen.getByText("Couldn't load sell orders.")).toBeInTheDocument();
  });

  it.each([
    ['ME', '50', 'ME must be a whole number from 0 to 10.'],
    ['TE', '99', 'TE must be a whole number from 0 to 20.'],
    ['TE', '-1', 'TE must be a whole number from 0 to 20.'],
  ])('rejects %s %s and saves nothing', async (field, value, message) => {
    const user = userEvent.setup();
    const props = renderModal();
    const input = await screen.findByLabelText(field);
    await user.clear(input);
    await user.type(input, value);
    await user.click(screen.getByRole('button', { name: 'Add & use' }));
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(props.onSourcingChange).not.toHaveBeenCalled();
  });
});
