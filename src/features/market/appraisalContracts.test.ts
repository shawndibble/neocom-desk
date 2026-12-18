import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicContractOfferRow } from '@/engine/contracts/contractOffers';
import {
  loadOfferIndex,
  loadOffersForTypes,
} from '@/features/contractSearch/publicContractOfferIndex';
import { loadTypes } from '@/sde/loadSde';
import { loadAppraisalContracts } from './appraisalContracts';

vi.mock('@/features/contractSearch/publicContractOfferIndex', () => ({
  loadOfferIndex: vi.fn(),
  loadOffersForTypes: vi.fn(),
}));
vi.mock('@/sde/loadSde', () => ({ loadTypes: vi.fn() }));

const BLUEPRINT = 9001;

function offer(over: Partial<PublicContractOfferRow>): PublicContractOfferRow {
  return {
    contractId: 1,
    regionId: 10000002,
    locationId: 60003760,
    typeId: BLUEPRINT,
    price: 5_000_000,
    isAuction: false,
    quantity: 1,
    lineCount: 1,
    dateExpired: Date.now() + 60_000,
    ...over,
  };
}

function indexOf(typeIds: number[]) {
  return {
    lastSyncedAt: 1,
    regionIds: [],
    r2: {},
    types: new Map(typeIds.map((typeId) => [typeId, { typeId, count: 1, cheapest: 1 }])),
  } as unknown as Awaited<ReturnType<typeof loadOfferIndex>>;
}

beforeEach(() => {
  vi.mocked(loadTypes).mockResolvedValue({
    [BLUEPRINT]: { name: 'Cryonic Sensor Booster Blueprint', groupID: 1, volume: 0.01 },
  });
});

describe('loadAppraisalContracts', () => {
  it('turns a contract-only line into a row and prices it from the cheapest buy-now contract', async () => {
    vi.mocked(loadOfferIndex).mockResolvedValue(indexOf([BLUEPRINT, 34]));
    vi.mocked(loadOffersForTypes).mockResolvedValue([
      offer({ price: 7_000_000 }),
      offer({ contractId: 2, price: 5_000_000 }),
      offer({ contractId: 3, price: 1, isAuction: true }),
    ]);
    const result = await loadAppraisalContracts(
      [34],
      [
        { name: 'Cryonic Sensor Booster Blueprint', lines: [1] },
        { name: 'Nonsense', lines: [2] },
      ],
      [
        { name: 'Cryonic Sensor Booster Blueprint', quantity: 2 },
        { name: 'Nonsense', quantity: 1 },
      ]
    );
    expect(result.contractOnly).toEqual([
      { typeId: BLUEPRINT, name: 'Cryonic Sensor Booster Blueprint', quantity: 2 },
    ]);
    expect(result.unmatched.map((line) => line.name)).toEqual(['Nonsense']);
    expect(result.asks.get(BLUEPRINT)).toBe(5_000_000);
  });

  it('leaves everything unmatched when the offer index is unavailable', async () => {
    vi.mocked(loadOfferIndex).mockResolvedValue(null);
    const unmatched = [{ name: 'Cryonic Sensor Booster Blueprint', lines: [1] }];
    const result = await loadAppraisalContracts([], unmatched, []);
    expect(result.unmatched).toEqual(unmatched);
    expect(result.contractOnly).toEqual([]);
  });

  it('never throws when the contract data cannot be read', async () => {
    vi.mocked(loadOfferIndex).mockRejectedValue(new Error('offline'));
    const result = await loadAppraisalContracts([34], [], []);
    expect(result.asks.size).toBe(0);
  });
});
