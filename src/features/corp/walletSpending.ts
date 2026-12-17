import type { StatusResult } from '@/esi/cache';
import type {
  CorporationWalletTransaction,
  WalletJournalEntry,
  WalletTransaction,
} from '@/esi/endpoints';
import { DAY_MS } from '@/lib/age';
import {
  SPENDING_WINDOW_DAYS,
  combineSpending,
  spendingBySource,
  withPrevious,
  type DivisionSpending,
  type PaidSrpClaim,
  type SpendingRowWithPrevious,
  type TypeGroup,
} from '@/engine/corp/spendingBySource';
import {
  archiveResult,
  journalWithArchive,
  loadWalletArchiveInfo,
  transactionsWithArchive,
} from '@/features/character/walletArchive';
import { readAllSrpClaims } from '@/features/corp/srpOfficerClient';
import { loadGroupCategory, loadTypeGroups } from '@/features/travel/routeKillsData';
import { loadCorporationWalletJournal, loadCorporationWalletTransactions } from './wallet';

export function corpArchiveKey(corporationId: number, division: number): number {
  return -(corporationId * 10 + division);
}

export interface CorpSpending {
  rows: SpendingRowWithPrevious[];
  needsReauth: boolean;
  fetchedAt: Date | null;
}

type Stored<T> = StatusResult<T[]>['cached'];

async function archivedJournal(
  key: number,
  result: StatusResult<WalletJournalEntry[]>
): Promise<Stored<WalletJournalEntry>> {
  return journalWithArchive(key, await archiveResult('journal', key, result.cached));
}

async function archivedTransactions(
  key: number,
  result: StatusResult<CorporationWalletTransaction[]>
): Promise<Stored<CorporationWalletTransaction>> {
  const rows = result.cached as Stored<WalletTransaction>;
  const kept = await transactionsWithArchive(key, await archiveResult('transactions', key, rows));
  return kept as Stored<CorporationWalletTransaction>;
}

async function paidClaims(
  characterId: number,
  corporationId: number
): Promise<readonly PaidSrpClaim[]> {
  try {
    const claims = await readAllSrpClaims(characterId, corporationId);
    return claims.flatMap((c) =>
      c.state === 'paid' && c.paidAt !== undefined && c.amount !== null
        ? [{ characterId: c.characterId, amount: c.amount, paidAt: c.paidAt }]
        : []
    );
  } catch {
    return [];
  }
}

async function divisionSpending(
  characterId: number,
  corporationId: number,
  division: number,
  claims: readonly PaidSrpClaim[],
  nowMs: number
): Promise<CorpSpending & DivisionSpending> {
  const key = corpArchiveKey(corporationId, division);
  const [journalLive, txnLive, groupOf, categoryOf] = await Promise.all([
    loadCorporationWalletJournal(characterId, corporationId, division),
    loadCorporationWalletTransactions(characterId, corporationId, division),
    loadTypeGroups(),
    loadGroupCategory(),
  ]);
  const [journal, txns] = await Promise.all([
    archivedJournal(key, journalLive),
    archivedTransactions(key, txnLive),
  ]);
  const typeGroups = (typeId: number): TypeGroup | undefined => {
    const groupId = groupOf(typeId);
    const categoryId = groupId === undefined ? undefined : categoryOf(groupId);
    return groupId === undefined || categoryId === undefined ? undefined : { groupId, categoryId };
  };
  const base = {
    journal: journal?.data ?? [],
    transactions: txns?.data ?? [],
    typeGroups,
    paidSrpClaims: claims,
  };
  const [journalInfo, txnInfo] = await Promise.all([
    loadWalletArchiveInfo(key, nowMs, 'journal'),
    loadWalletArchiveInfo(key, nowMs, 'transactions'),
  ]);
  const previousStart = nowMs - 2 * SPENDING_WINDOW_DAYS * DAY_MS;
  const covered = [journalInfo, txnInfo].every(
    (info) => info.since !== null && info.since <= previousStart && info.gaps.length === 0
  );
  const current = spendingBySource({ ...base, nowMs });
  const previous = covered
    ? spendingBySource({ ...base, nowMs: nowMs - SPENDING_WINDOW_DAYS * DAY_MS })
    : null;
  const stamps = journal && txns ? [journal.fetchedAt, txns.fetchedAt] : [];
  return {
    current,
    previous,
    rows: withPrevious(current, previous),
    needsReauth: journalLive.needsReauth || txnLive.needsReauth,
    fetchedAt: stamps.length === 0 ? null : new Date(Math.min(...stamps.map((d) => d.getTime()))),
  };
}

export async function loadCorpSpending(
  characterId: number,
  corporationId: number,
  division: number,
  nowMs: number = Date.now()
): Promise<CorpSpending> {
  const claims = await paidClaims(characterId, corporationId);
  return divisionSpending(characterId, corporationId, division, claims, nowMs);
}

export async function loadAllCorpSpending(
  characterId: number,
  corporationId: number,
  divisions: readonly number[],
  nowMs: number = Date.now()
): Promise<CorpSpending> {
  const claims = await paidClaims(characterId, corporationId);
  const parts = await Promise.all(
    divisions.map((division) =>
      divisionSpending(characterId, corporationId, division, claims, nowMs)
    )
  );
  const fetched = parts.map((part) => part.fetchedAt);
  return {
    rows: combineSpending(parts),
    needsReauth: parts.some((part) => part.needsReauth),
    fetchedAt: fetched.some((at) => at === null)
      ? null
      : new Date(Math.min(...fetched.map((at) => at!.getTime()))),
  };
}
