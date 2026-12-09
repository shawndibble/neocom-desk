import { captureException } from '@sentry/react';
import { db } from '@/db';
import { autoSaleLinks } from '@/engine/industry/autoSaleLinks';
import { loadWalletTransactionsHistory } from '@/features/character/wallet';
import { scheduleSync } from '@/sync';
import { loadProductionRuns } from './useProductionLedger';

export function autoSaleLinkId(characterId: number, transactionId: number, runId: string): string {
  return `${characterId}:auto:${transactionId}:${runId}`;
}

export async function autoLinkMarketSales(characterId: number): Promise<number> {
  try {
    const runs = await loadProductionRuns(characterId);
    if (runs.length === 0) return 0;
    const transactions = (await loadWalletTransactionsHistory(characterId))?.data ?? [];
    if (transactions.length === 0) return 0;
    const [saleLinks, orderWatches, losses] = await Promise.all([
      db.productionSaleLinks.where('characterId').equals(characterId).toArray(),
      db.productionOrderWatches.where('characterId').equals(characterId).toArray(),
      db.productionLosses.where('characterId').equals(characterId).toArray(),
    ]);
    const matches = autoSaleLinks({ runs, transactions, saleLinks, orderWatches, losses });
    if (matches.length === 0) return 0;
    const now = Date.now();
    await db.productionSaleLinks.bulkPut(
      matches.map((m) => ({
        id: autoSaleLinkId(characterId, m.transactionId, m.runId),
        characterId,
        runId: m.runId,
        transactionId: m.transactionId,
        auto: true,
        quantity: m.quantity,
        unitPrice: m.unitPrice,
        linkedAt: now,
        updatedAt: now,
      }))
    );
    scheduleSync(characterId, { collections: ['productionSaleLinks'] });
    return matches.length;
  } catch (error) {
    captureException(error);
    return 0;
  }
}
