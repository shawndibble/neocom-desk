import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import type { WalletTransaction } from '@/esi/endpoints';
import { autoLinkMarketSales } from './autoLinkSales';

const mocks = vi.hoisted(() => ({
  loadWalletTransactionsHistory: vi.fn(),
  scheduleSync: vi.fn(),
  deleteProductionSaleLinks: vi.fn(),
}));

vi.mock('@/features/character/wallet', () => ({
  loadWalletTransactionsHistory: mocks.loadWalletTransactionsHistory,
}));
vi.mock('@/sync', () => ({
  scheduleSync: mocks.scheduleSync,
  deleteProductionSaleLinks: mocks.deleteProductionSaleLinks,
}));

const CHAR = 1;
const T0 = Date.parse('2026-12-01T00:00:00Z');

function sale(id: number, quantity: number): WalletTransaction {
  return {
    transaction_id: id,
    date: '2026-12-03T00:00:00Z',
    type_id: 587,
    quantity,
    unit_price: 100,
    is_buy: false,
    client_id: 1,
    location_id: 1,
    is_personal: true,
    journal_ref_id: id,
  } as WalletTransaction;
}

async function seedRun(id: string, over: Record<string, unknown> = {}) {
  await db.productionRuns.put({
    id,
    characterId: CHAR,
    buildPlanId: 'p',
    productTypeID: 587,
    quantity: 10,
    materialCost: 0,
    jobFee: 0,
    totalCost: 0,
    loggedAt: T0,
    updatedAt: T0,
    ...over,
  });
}

function transactions(list: WalletTransaction[]) {
  mocks.loadWalletTransactionsHistory.mockResolvedValue({ data: list });
}

beforeEach(async () => {
  vi.clearAllMocks();
  await Promise.all([
    db.productionRuns.clear(),
    db.productionSaleLinks.clear(),
    db.productionOrderWatches.clear(),
    db.productionLosses.clear(),
  ]);
});

describe('autoLinkMarketSales', () => {
  it('stores a wallet sale as an auto link and syncs it', async () => {
    await seedRun('a');
    transactions([sale(7, 4)]);

    await autoLinkMarketSales(CHAR);

    expect(await db.productionSaleLinks.get(`${CHAR}:auto:7:a`)).toMatchObject({
      runId: 'a',
      transactionId: 7,
      auto: true,
      quantity: 4,
      unitPrice: 100,
    });
    expect(mocks.scheduleSync).toHaveBeenCalledWith(CHAR, { collections: ['productionSaleLinks'] });
  });

  it('adds nothing the second time', async () => {
    await seedRun('a');
    transactions([sale(7, 4)]);
    await autoLinkMarketSales(CHAR);

    await autoLinkMarketSales(CHAR);
    expect(await db.productionSaleLinks.count()).toBe(1);
  });

  it('leaves a sale the user ignored alone', async () => {
    await seedRun('a');
    await db.productionSaleLinks.put({
      id: `${CHAR}:ignored:txn:7`,
      characterId: CHAR,
      runId: '',
      transactionId: 7,
      ignored: true,
      quantity: 4,
      unitPrice: 100,
      linkedAt: T0,
      updatedAt: T0,
    });
    transactions([sale(7, 4)]);

    await autoLinkMarketSales(CHAR);
    expect(await db.productionSaleLinks.where('runId').equals('a').count()).toBe(0);
  });

  it('does not read the wallet when there are no runs', async () => {
    await autoLinkMarketSales(CHAR);
    expect(mocks.loadWalletTransactionsHistory).not.toHaveBeenCalled();
  });

  it('reports a failed wallet read as no links instead of throwing', async () => {
    await seedRun('a');
    mocks.loadWalletTransactionsHistory.mockRejectedValue(new Error('offline'));

    await expect(autoLinkMarketSales(CHAR)).resolves.toBeUndefined();
  });

  it('adds to an existing auto link instead of overwriting it when a run gains room', async () => {
    await seedRun('a', { quantity: 6 });
    transactions([sale(7, 10)]);
    await autoLinkMarketSales(CHAR);
    await db.productionRuns.update('a', { quantity: 10 });

    await autoLinkMarketSales(CHAR);

    expect((await db.productionSaleLinks.get(`${CHAR}:auto:7:a`))?.quantity).toBe(10);
  });

  it('removes the surplus when two devices linked the same sale to different runs', async () => {
    await seedRun('a');
    await seedRun('b', { loggedAt: T0 + 1000 });
    transactions([sale(7, 4)]);
    for (const runId of ['a', 'b']) {
      await db.productionSaleLinks.put({
        id: `${CHAR}:auto:7:${runId}`,
        characterId: CHAR,
        runId,
        transactionId: 7,
        auto: true,
        quantity: 4,
        unitPrice: 100,
        linkedAt: T0,
        updatedAt: T0,
      });
    }

    await autoLinkMarketSales(CHAR);

    expect(mocks.deleteProductionSaleLinks).toHaveBeenCalledWith(CHAR, [`${CHAR}:auto:7:b`]);
  });
});
