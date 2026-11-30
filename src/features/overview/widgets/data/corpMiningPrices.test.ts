import { beforeEach, describe, expect, it, vi } from 'vitest';

const getDocUnlessKnownMissing = vi.fn();
vi.mock('@/sync/notFoundCache', () => ({
  NOT_FOUND_TTL_MS: { corpBook: 1 },
  getDocUnlessKnownMissing: (...a: unknown[]) => getDocUnlessKnownMissing(...a),
}));
vi.mock('@/sync/syncAuth', () => ({ ensureSignedIn: () => Promise.resolve('uid') }));
vi.mock('@/sync/firebaseApp', () => ({ getSyncFirestore: () => ({}) }));
vi.mock('firebase/firestore/lite', () => ({ doc: vi.fn(), getDoc: vi.fn() }));
const tradeHubIdFor = vi.fn();
vi.mock('@/features/market/hub', () => ({
  tradeHubIdFor: (...a: unknown[]) => tradeHubIdFor(...a),
}));
const loadUnitPricesOnDate = vi.fn();
vi.mock('@/features/miningTax/pricing', () => ({
  loadUnitPricesOnDate: (...a: unknown[]) => loadUnitPricesOnDate(...a),
}));
vi.mock('@/features/miningTax/oreForm', () => ({ readCompressedOre: () => Promise.resolve(true) }));
const loadObserverFeed = vi.fn();
vi.mock('@/features/corp/taxBook/esiFeed', () => ({
  loadObserverFeed: (...a: unknown[]) => loadObserverFeed(...a),
}));
const can = vi.fn();
vi.mock('@/features/corp/corpReadAccess', () => ({
  resolveCorpReadAccess: () => Promise.resolve({ corporationId: 98000001, can }),
}));

import {
  forgetSharedObserverReads,
  ledgerPriceHub,
  loadCorpMiningPrices,
  readObserverFeedShared,
} from './corpMiningPrices';

const ledger = {
  rows: [{ typeId: 45490, characterId: 1, date: '2026-11-30', quantity: 10 }],
  structureIds: [1],
  oldestEsiDate: {},
  truncated: false,
  systemIds: {},
};

beforeEach(() => {
  vi.clearAllMocks();
  forgetSharedObserverReads();
  can.mockReturnValue(true);
  tradeHubIdFor.mockResolvedValue('amarr');
  getDocUnlessKnownMissing.mockResolvedValue(undefined);
  loadObserverFeed.mockResolvedValue(ledger);
});

describe('ledgerPriceHub', () => {
  it('prices at the Corp Tax Book’s own hub when the corporation has a book', async () => {
    getDocUnlessKnownMissing.mockResolvedValue({ active: true, hubId: 'dodixie' });
    expect((await ledgerPriceHub(1, 98000001, true)).id).toBe('dodixie');
    expect(tradeHubIdFor).not.toHaveBeenCalled();
  });

  it('falls back to the pilot’s market hub without a book, never assuming Jita', async () => {
    expect((await ledgerPriceHub(1, 98000001, true)).id).toBe('amarr');
    expect(tradeHubIdFor).toHaveBeenCalledWith(1, 'market');
  });

  it('reads no book without the tax book capability', async () => {
    expect((await ledgerPriceHub(1, 98000001, false)).id).toBe('amarr');
    expect(getDocUnlessKnownMissing).not.toHaveBeenCalled();
  });

  it('uses the market hub and warns when the book cannot be read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    getDocUnlessKnownMissing.mockRejectedValue(new Error('offline'));
    expect((await ledgerPriceHub(1, 98000001, true)).id).toBe('amarr');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('loadCorpMiningPrices', () => {
  it('prices the ledger’s ores at the chosen hub and names it', async () => {
    loadUnitPricesOnDate.mockResolvedValue({ prices: new Map([[45490, 120]]) });
    const feed = await loadCorpMiningPrices(1);
    expect(loadUnitPricesOnDate.mock.calls[0]![1].id).toBe('amarr');
    expect(feed).toMatchObject({ hub: 'Amarr', failed: false });
    expect([...(feed.unitPrices ?? [])]).toEqual([[45490, 120]]);
  });

  it('marks a failed price read as failed and warns, rather than as no prices', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    loadUnitPricesOnDate.mockRejectedValue(new Error('down'));
    expect(await loadCorpMiningPrices(1)).toMatchObject({ unitPrices: null, failed: true });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('shares one ledger read with the units feed', async () => {
    loadUnitPricesOnDate.mockResolvedValue({ prices: new Map() });
    await Promise.all([readObserverFeedShared(1, 98000001), loadCorpMiningPrices(1)]);
    expect(loadObserverFeed).toHaveBeenCalledTimes(1);
  });
});
