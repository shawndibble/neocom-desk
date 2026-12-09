import { captureException } from '@sentry/react';
import { db } from '@/db';
import { autoSaleLinks, surplusAutoLinkIds } from '@/engine/industry/autoSaleLinks';
import { loadWalletTransactionsHistory } from '@/features/character/wallet';
import { deleteProductionSaleLinks, scheduleSync } from '@/sync';
import { loadProductionRuns } from './useProductionLedger';

function autoSaleLinkId(characterId: number, transactionId: number, runId: string): string {
  return `${characterId}:auto:${transactionId}:${runId}`;
}

export async function autoLinkMarketSales(characterId: number): Promise<void> {
  try {
    const runs = await loadProductionRuns(characterId);
    if (runs.length === 0) return;
    const transactions = (await loadWalletTransactionsHistory(characterId))?.data ?? [];
    if (transactions.length === 0) return;
    const [allLinks, orderWatches, losses] = await Promise.all([
      db.productionSaleLinks.where('characterId').equals(characterId).toArray(),
      db.productionOrderWatches.where('characterId').equals(characterId).toArray(),
      db.productionLosses.where('characterId').equals(characterId).toArray(),
    ]);
    const surplus = surplusAutoLinkIds({ runs, transactions, saleLinks: allLinks });
    if (surplus.length > 0) await deleteProductionSaleLinks(characterId, surplus);
    const saleLinks = allLinks.filter((l) => !surplus.includes(l.id));

    const matches = autoSaleLinks({ runs, transactions, saleLinks, orderWatches, losses });
    if (matches.length === 0) return;
    const existing = new Map(saleLinks.map((l) => [l.id, l]));
    const now = Date.now();
    await db.productionSaleLinks.bulkPut(
      matches.map((m) => {
        const id = autoSaleLinkId(characterId, m.transactionId, m.runId);
        const before = existing.get(id);
        return {
          id,
          characterId,
          runId: m.runId,
          transactionId: m.transactionId,
          auto: true,
          quantity: m.quantity + (before?.quantity ?? 0),
          unitPrice: m.unitPrice,
          linkedAt: before?.linkedAt ?? now,
          updatedAt: now,
        };
      })
    );
    scheduleSync(characterId, { collections: ['productionSaleLinks'] });
  } catch (error) {
    captureException(error);
  }
}
