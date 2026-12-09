import type {
  ProductionLossRecord,
  ProductionOrderWatchRecord,
  ProductionRunRecord,
  ProductionSaleLinkRecord,
} from '@/db';
import type { WalletTransaction } from '@/esi/endpoints';
import { parseInstant } from '../esiInstant';
import { computeOrderFillQuantity } from './orderWatch';

export interface AutoSaleLink {
  runId: string;
  transactionId: number;
  quantity: number;
  unitPrice: number;
}

function sum(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}

export function autoSaleLinks(input: {
  runs: readonly ProductionRunRecord[];
  transactions: readonly WalletTransaction[];
  saleLinks: readonly ProductionSaleLinkRecord[];
  orderWatches: readonly ProductionOrderWatchRecord[];
  losses: readonly ProductionLossRecord[];
}): AutoSaleLink[] {
  const room = new Map<string, number>();
  for (const run of input.runs) {
    const taken =
      sum(input.saleLinks.filter((l) => l.runId === run.id).map((l) => l.quantity)) +
      sum(
        input.orderWatches
          .filter((w) => w.runId === run.id)
          .map((w) => computeOrderFillQuantity(w.initialVolumeRemain, w.lastKnownVolumeRemain))
      ) +
      sum(input.losses.filter((l) => l.runId === run.id).map((l) => l.quantity));
    room.set(run.id, Math.max(0, run.quantity - taken));
  }
  const runsOldestFirst = [...input.runs].sort(
    (a, b) => a.loggedAt - b.loggedAt || a.id.localeCompare(b.id)
  );

  const linkedByTransaction = new Map<number, number>();
  for (const link of input.saleLinks) {
    if (link.transactionId === undefined) continue;
    linkedByTransaction.set(
      link.transactionId,
      (linkedByTransaction.get(link.transactionId) ?? 0) + link.quantity
    );
  }

  const sales = input.transactions
    .filter((t) => !t.is_buy && t.quantity > 0)
    .flatMap((t) => {
      const at = parseInstant(t.date);
      return at === null ? [] : [{ t, at }];
    })
    .sort((a, b) => a.at - b.at || a.t.transaction_id - b.t.transaction_id);

  const removed = new Set(input.runs.flatMap((r) => r.dismissedSaleTransactionIds ?? []));

  const links: AutoSaleLink[] = [];
  for (const { t, at } of sales) {
    if (removed.has(t.transaction_id)) continue;
    let unmatched = t.quantity - (linkedByTransaction.get(t.transaction_id) ?? 0);
    for (const run of runsOldestFirst) {
      if (unmatched <= 0) break;
      if (run.productTypeID !== t.type_id || run.loggedAt > at) continue;
      const quantity = Math.min(unmatched, room.get(run.id) ?? 0);
      if (quantity <= 0) continue;
      room.set(run.id, (room.get(run.id) ?? 0) - quantity);
      unmatched -= quantity;
      links.push({
        runId: run.id,
        transactionId: t.transaction_id,
        quantity,
        unitPrice: t.unit_price,
      });
    }
  }
  return links;
}
