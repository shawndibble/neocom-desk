import type { MiningTaxAssignmentRecord } from '@/db';
import type { PayeeOwed } from '@/features/miningTax/PayeeManagerDialog';
import { isBilled, type PayeeRunningAccounts } from './payeeRunningAccounts';

export function computeOwedByPayee(
  everyAssignment: readonly MiningTaxAssignmentRecord[],
  accounts: PayeeRunningAccounts
): Map<string, PayeeOwed> {
  const out = new Map<string, PayeeOwed>();
  for (const a of everyAssignment) {
    if (!a.payeeId || !isBilled(a)) continue;
    const account = accounts.of(a.payeeId);
    const charge = account?.charges.find((c) => c.id === a.id);
    if (!account?.owes || !charge || account.owedOf(charge) < 0.01) continue;
    const entry = out.get(a.payeeId) ?? { amount: account.owes.amount, count: 0 };
    entry.count += 1;
    out.set(a.payeeId, entry);
  }
  return out;
}

export function countEntriesByPayee(
  everyAssignment: readonly MiningTaxAssignmentRecord[]
): Map<string, number> {
  const out = new Map<string, number>();
  for (const a of everyAssignment) {
    if (a.payeeId !== undefined) out.set(a.payeeId, (out.get(a.payeeId) ?? 0) + 1);
  }
  return out;
}
