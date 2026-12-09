import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Contract, ContractBid, ContractItem } from '@/esi/endpoints';
import { loadSoldContractOffers } from './soldContractLoader';

const ME = 90000001;
const TYPE = 587;

const mocks = vi.hoisted(() => ({
  loadContractsWithArchive: vi.fn(),
  loadContractItemsDetailed: vi.fn(),
  loadContractBids: vi.fn(),
}));

vi.mock('@/features/character/contracts', () => ({
  loadContractsWithArchive: mocks.loadContractsWithArchive,
}));
vi.mock('@/features/character/contractItems', () => ({
  loadContractItemsDetailed: mocks.loadContractItemsDetailed,
}));
vi.mock('@/features/character/contractBids', () => ({
  loadContractBids: mocks.loadContractBids,
}));

function contract(id: number, over: Partial<Contract> = {}): Contract {
  return {
    contract_id: id,
    issuer_id: ME,
    issuer_corporation_id: 5,
    assignee_id: 0,
    acceptor_id: 777,
    type: 'item_exchange',
    status: 'finished',
    for_corporation: false,
    availability: 'public',
    date_issued: '2026-12-01T10:00:00Z',
    date_expired: '2026-12-15T10:00:00Z',
    date_completed: '2026-12-02T10:00:00Z',
    price: 1_000,
    ...over,
  };
}

const line = (quantity: number, type_id = TYPE): ContractItem => ({
  record_id: 1,
  type_id,
  quantity,
  is_included: true,
  is_singleton: false,
});

function listed(contracts: Contract[] | null) {
  mocks.loadContractsWithArchive.mockResolvedValue({
    cached: contracts && { data: contracts, fetchedAt: new Date(), fromCache: true },
  });
}

function items(byId: Record<number, ContractItem[] | null>) {
  mocks.loadContractItemsDetailed.mockImplementation(async (_c: number, id: number) => ({
    result: byId[id] ? { data: byId[id] } : null,
  }));
}

function bids(byId: Record<number, ContractBid[] | null>) {
  mocks.loadContractBids.mockImplementation(async (_c: number, id: number) =>
    byId[id] ? { data: byId[id] } : null
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  bids({});
});

describe('loadSoldContractOffers', () => {
  it('lists a finished contract of only the product', async () => {
    listed([contract(1)]);
    items({ 1: [line(10)] });

    const result = await loadSoldContractOffers(ME, TYPE, new Set());

    expect(result.offers).toEqual([
      { contractId: 1, quantity: 10, unitPrice: 100, soldAt: '2026-12-02T10:00:00Z' },
    ]);
    expect(result.incomplete).toBe(false);
  });

  it('never reads the items of a bought, outstanding or already linked contract', async () => {
    listed([contract(1, { issuer_id: 123 }), contract(2, { status: 'outstanding' }), contract(3)]);
    items({ 1: [line(1)], 2: [line(1)], 3: [line(1)] });

    const result = await loadSoldContractOffers(ME, TYPE, new Set([3]));

    expect(result.offers).toEqual([]);
    expect(mocks.loadContractItemsDetailed).not.toHaveBeenCalled();
  });

  it('reads only the 60 newest contracts', async () => {
    const many = Array.from({ length: 70 }, (_, i) =>
      contract(i + 1, { date_completed: new Date(Date.UTC(2026, 0, 1 + i)).toISOString() })
    );
    listed(many);
    items(Object.fromEntries(many.map((c) => [c.contract_id, [line(1)]])));

    await loadSoldContractOffers(ME, TYPE, new Set());

    const read = mocks.loadContractItemsDetailed.mock.calls.map((c) => c[1] as number);
    expect(read).toHaveLength(60);
    expect(read).not.toContain(1);
    expect(read).toContain(70);
  });

  it('prices an auction at its highest bid and reads bids only for matching auctions', async () => {
    listed([contract(1, { type: 'auction' }), contract(2, { type: 'auction' }), contract(3)]);
    items({ 1: [line(4)], 2: [line(1, 34)], 3: [line(1)] });
    bids({
      1: [
        { bid_id: 1, amount: 100, date_bid: '2026-12-01T10:00:00Z', bidder_id: 1 },
        { bid_id: 2, amount: 400, date_bid: '2026-12-01T11:00:00Z', bidder_id: 2 },
      ],
    });

    const result = await loadSoldContractOffers(ME, TYPE, new Set());

    expect(result.offers.find((o) => o.contractId === 1)).toMatchObject({ unitPrice: 100 });
    expect(mocks.loadContractBids.mock.calls.map((c) => c[1])).toEqual([1]);
  });

  it('flags the list incomplete when contracts, items or bids could not be read', async () => {
    listed(null);
    expect((await loadSoldContractOffers(ME, TYPE, new Set())).incomplete).toBe(true);

    listed([contract(1)]);
    items({ 1: null });
    expect((await loadSoldContractOffers(ME, TYPE, new Set())).incomplete).toBe(true);

    listed([contract(2, { type: 'auction' })]);
    items({ 2: [line(1)] });
    bids({ 2: null });
    expect((await loadSoldContractOffers(ME, TYPE, new Set())).incomplete).toBe(true);
  });
});
