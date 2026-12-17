import { DAY_MS } from '@/lib/age';
import { utcDay } from '@/engine/localDay';

export const SPENDING_WINDOW_DAYS = 30;

export interface SpendingJournalEntry {
  id: number;
  date: string;
  ref_type: string;
  amount?: number;
  first_party_id?: number;
  second_party_id?: number;
}

export interface SpendingTransaction {
  transaction_id: number;
  date: string;
  type_id: number;
  unit_price: number;
  quantity: number;
  is_buy: boolean;
}

export interface PaidSrpClaim {
  characterId: number;
  amount: number;
  paidAt: number;
}

export interface TypeGroup {
  groupId: number;
  categoryId: number;
}

export interface SpendingInput {
  journal: readonly SpendingJournalEntry[];
  transactions: readonly SpendingTransaction[];
  typeGroups: (typeId: number) => TypeGroup | undefined;
  paidSrpClaims: readonly PaidSrpClaim[];
  nowMs: number;
}

export interface SpendingRow {
  kind: string;
  amount: number;
  share: number;
}

export interface SpendingRowWithPrevious extends SpendingRow {
  previous: number | null;
}

const FUEL_BLOCK_GROUP = 1136;
const CATEGORY_KIND: Record<number, string> = {
  4: 'materials',
  42: 'planetary',
  43: 'planetary',
  6: 'ships',
  7: 'modules',
  8: 'modules',
  18: 'modules',
  87: 'modules',
};

const JOB_FEE_REFS = new Set([
  'industry_job_tax',
  'manufacturing',
  'copying',
  'researching_technology',
  'researching_time_productivity',
  'researching_material_productivity',
  'reverse_engineering',
  'reprocessing_tax',
]);
const FILL_REFS = new Set(['market_transaction', 'market_escrow']);
const MARKET_FEE_REFS = new Set(['brokers_fee', 'transaction_tax']);

function marketKind(group: TypeGroup | undefined): string {
  if (!group) return 'other_market';
  if (group.groupId === FUEL_BLOCK_GROUP) return 'fuel';
  return CATEGORY_KIND[group.categoryId] ?? 'other_market';
}

function journalKind(refType: string): string {
  if (JOB_FEE_REFS.has(refType)) return 'job_fees';
  if (MARKET_FEE_REFS.has(refType)) return 'fees';
  if (refType.startsWith('contract_')) return 'contracts';
  if (refType === 'office_rental_fee') return 'rent';
  if (refType === 'player_donation') return 'donations';
  return `ref:${refType}`;
}

function claimKey(characterId: number, amount: number, day: string): string {
  return `${characterId}|${amount}|${day}`;
}

export function spendingBySource(input: SpendingInput): SpendingRow[] {
  const { nowMs } = input;
  const from = nowMs - SPENDING_WINDOW_DAYS * DAY_MS;
  const inWindow = (date: string) => {
    const ms = Date.parse(date);
    return Number.isFinite(ms) && ms > from && ms <= nowMs;
  };
  const totals = new Map<string, number>();
  const add = (kind: string, amount: number) => totals.set(kind, (totals.get(kind) ?? 0) + amount);

  for (const txn of input.transactions) {
    if (!txn.is_buy || !inWindow(txn.date)) continue;
    add(marketKind(input.typeGroups(txn.type_id)), txn.unit_price * txn.quantity);
  }

  const unmatched = new Map<string, number>();
  for (const claim of input.paidSrpClaims) {
    const key = claimKey(claim.characterId, claim.amount, utcDay(claim.paidAt));
    unmatched.set(key, (unmatched.get(key) ?? 0) + 1);
  }

  for (const entry of input.journal) {
    const amount = entry.amount ?? 0;
    if (amount >= 0 || FILL_REFS.has(entry.ref_type) || !inWindow(entry.date)) continue;
    const spent = -amount;
    let kind = journalKind(entry.ref_type);
    if (kind === 'donations') {
      const day = utcDay(Date.parse(entry.date));
      const parties = [entry.second_party_id, entry.first_party_id];
      const key = parties
        .filter((id): id is number => id !== undefined)
        .map((id) => claimKey(id, spent, day))
        .find((k) => (unmatched.get(k) ?? 0) > 0);
      if (key) {
        unmatched.set(key, unmatched.get(key)! - 1);
        kind = 'srp';
      }
    }
    add(kind, spent);
  }

  const total = [...totals.values()].reduce((a, b) => a + b, 0);
  return [...totals]
    .filter(([, amount]) => amount > 0)
    .map(([kind, amount]) => ({ kind, amount, share: total > 0 ? amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

export function withPrevious(
  rows: readonly SpendingRow[],
  previous: readonly SpendingRow[] | null
): SpendingRowWithPrevious[] {
  const before = previous && new Map(previous.map((r) => [r.kind, r.amount]));
  return rows.map((row) => ({
    ...row,
    previous: before ? (before.get(row.kind) ?? 0) : null,
  }));
}

export interface DivisionSpending {
  current: readonly SpendingRow[];
  previous: readonly SpendingRow[] | null;
}

function sumByKind(rows: readonly SpendingRow[]): SpendingRow[] {
  const totals = new Map<string, number>();
  for (const { kind, amount } of rows) totals.set(kind, (totals.get(kind) ?? 0) + amount);
  const total = [...totals.values()].reduce((a, b) => a + b, 0);
  return [...totals]
    .map(([kind, amount]) => ({ kind, amount, share: total > 0 ? amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

export function combineSpending(parts: readonly DivisionSpending[]): SpendingRowWithPrevious[] {
  const covered = parts.every((part) => part.previous !== null);
  return withPrevious(
    sumByKind(parts.flatMap((part) => part.current)),
    covered ? sumByKind(parts.flatMap((part) => part.previous ?? [])) : null
  );
}

export function changePercent(
  row: Pick<SpendingRowWithPrevious, 'amount' | 'previous'>
): number | null {
  if (row.previous === null || row.previous <= 0) return null;
  return ((row.amount - row.previous) / row.previous) * 100;
}
