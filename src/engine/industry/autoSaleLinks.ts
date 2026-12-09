import type {
  ProductionLossRecord,
  ProductionOrderWatchRecord,
  ProductionRunRecord,
  ProductionSaleLinkRecord,
} from '@/db';
import type { WalletTransaction } from '@/esi/endpoints';
import { parseInstant } from '../esiInstant';

export interface AutoSaleLink {
  runId: string;
  transactionId: number;
  quantity: number;
  unitPrice: number;
}

interface AutoSaleLinkInput {
  runs: readonly ProductionRunRecord[];
  transactions: readonly WalletTransaction[];
  saleLinks: readonly ProductionSaleLinkRecord[];
  orderWatches: readonly ProductionOrderWatchRecord[];
  losses: readonly ProductionLossRecord[];
}

function quantityByKey<T>(
  rows: readonly T[],
  key: (row: T) => string,
  quantity: (row: T) => number
) {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(key(row), (totals.get(key(row)) ?? 0) + quantity(row));
  return totals;
}

export function autoSaleLinks(input: AutoSaleLinkInput): AutoSaleLink[] {
  const sold = quantityByKey(
    input.saleLinks,
    (l) => l.runId,
    (l) => l.quantity
  );
  const lost = quantityByKey(
    input.losses,
    (l) => l.runId,
    (l) => l.quantity
  );
  const watched = new Set(input.orderWatches.map((w) => w.runId));
  const room = new Map(
    input.runs.map((run) => [
      run.id,
      Math.max(0, run.quantity - (sold.get(run.id) ?? 0) - (lost.get(run.id) ?? 0)),
    ])
  );
  const runsOldestFirst = input.runs
    .filter((run) => !watched.has(run.id))
    .sort((a, b) => a.loggedAt - b.loggedAt || a.id.localeCompare(b.id));

  const linkedByTransaction = new Map<number, number>();
  for (const link of input.saleLinks) {
    if (link.transactionId === undefined) continue;
    linkedByTransaction.set(
      link.transactionId,
      (linkedByTransaction.get(link.transactionId) ?? 0) + link.quantity
    );
  }
  const removed = new Set(input.runs.flatMap((r) => r.dismissedSaleTransactionIds ?? []));

  const sales = input.transactions
    .filter((t) => !t.is_buy && t.quantity > 0 && !removed.has(t.transaction_id))
    .flatMap((t) => {
      const at = parseInstant(t.date);
      return at === null ? [] : [{ t, at }];
    })
    .sort((a, b) => a.at - b.at || a.t.transaction_id - b.t.transaction_id);

  const links: AutoSaleLink[] = [];
  for (const { t, at } of sales) {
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

export function surplusAutoLinkIds(input: {
  runs: readonly ProductionRunRecord[];
  transactions: readonly WalletTransaction[];
  saleLinks: readonly ProductionSaleLinkRecord[];
}): string[] {
  const quantityOf = new Map(input.transactions.map((t) => [t.transaction_id, t.quantity]));
  const loggedAt = new Map(input.runs.map((r) => [r.id, r.loggedAt]));
  const byTransaction = new Map<number, ProductionSaleLinkRecord[]>();
  for (const link of input.saleLinks) {
    if (link.transactionId === undefined) continue;
    byTransaction.set(link.transactionId, [...(byTransaction.get(link.transactionId) ?? []), link]);
  }
  const surplus: string[] = [];
  for (const [transactionId, links] of byTransaction) {
    const sale = quantityOf.get(transactionId);
    if (sale === undefined) continue;
    let linked = links.reduce((sum, l) => sum + l.quantity, 0);
    const droppable = links
      .filter((l) => l.auto)
      .sort(
        (a, b) =>
          (loggedAt.get(b.runId) ?? 0) - (loggedAt.get(a.runId) ?? 0) || b.id.localeCompare(a.id)
      );
    for (const link of droppable) {
      if (linked <= sale) break;
      surplus.push(link.id);
      linked -= link.quantity;
    }
  }
  return surplus;
}
