import { captureException } from '@sentry/react';
import type Dexie from 'dexie';
import { db, type ArchiveKind } from '@/db';
import type { WalletJournalEntry, WalletTransaction } from '@/esi/endpoints';
import type { CachedResult } from '@/esi/cache';
import {
  addCoverage,
  archiveCutoffIso,
  archiveGaps,
  archiveSince,
  fetchWindow,
} from '@/engine/wallet/archiveCoverage';

interface ArchiveRow {
  characterId: number;
  date: string;
}
type ArchiveTable = Dexie.Table<ArchiveRow, [number, number]>;

interface ArchiveRows {
  journal: WalletJournalEntry;
  transactions: WalletTransaction;
}

const KINDS: {
  [K in ArchiveKind]: {
    table: () => ArchiveTable;
    cursor: boolean;
    idOf: (row: ArchiveRows[K]) => number;
  };
} = {
  journal: {
    table: () => db.walletJournalArchive as unknown as ArchiveTable,
    cursor: false,
    idOf: (row) => row.id,
  },
  transactions: {
    table: () => db.walletTransactionArchive as unknown as ArchiveTable,
    cursor: true,
    idOf: (row) => row.transaction_id,
  },
};

async function rowsNotArchived<K extends ArchiveKind>(
  kind: K,
  characterId: number,
  rows: ReadonlyArray<ArchiveRows[K]>
): Promise<Array<ArchiveRows[K]>> {
  if (rows.length === 0) return [];
  const { table, idOf } = KINDS[kind];
  const ids = rows.map((row) => idOf(row));
  const known = await table()
    .where(':id')
    .between([characterId, Math.min(...ids)], [characterId, Math.max(...ids)], true, true)
    .primaryKeys();
  const knownIds = new Set(known.map(([, id]) => id));
  return rows.filter((row) => !knownIds.has(idOf(row)));
}

function oldestMs(rows: ReadonlyArray<{ date: string }>): number | null {
  let oldest: number | null = null;
  for (const row of rows) {
    const ms = Date.parse(row.date);
    if (Number.isFinite(ms) && (oldest === null || ms < oldest)) oldest = ms;
  }
  return oldest;
}

async function recordCoverage(
  characterId: number,
  kind: ArchiveKind,
  result: CachedResult<ReadonlyArray<{ date: string }>>
): Promise<void> {
  const fetchedAt = result.fetchedAt.getTime();
  const window = result.fromCache
    ? null
    : fetchWindow({
        fetchedAt,
        truncated: result.truncated,
        oldestEntryMs: oldestMs(result.data),
        cursor: KINDS[kind].cursor,
      });
  await db.transaction('rw', db.walletArchiveCoverage, async () => {
    const existing = await db.walletArchiveCoverage.get([characterId, kind]);
    const windows = existing?.windows ?? [];
    await db.walletArchiveCoverage.put({
      characterId,
      kind,
      windows: window ? addCoverage(windows, window, fetchedAt) : windows,
      archivedAt: Math.max(existing?.archivedAt ?? 0, fetchedAt),
    });
  });
}

export async function archiveResult<K extends ArchiveKind>(
  kind: K,
  characterId: number,
  result: CachedResult<Array<ArchiveRows[K]>> | null
): Promise<CachedResult<Array<ArchiveRows[K]>> | null> {
  if (!result) return result;
  try {
    const last = await db.walletArchiveCoverage.get([characterId, kind]);
    if (last?.archivedAt !== undefined && last.archivedAt >= result.fetchedAt.getTime()) {
      return result;
    }
    const table = KINDS[kind].table();
    const fresh = await rowsNotArchived(kind, characterId, result.data);
    if (fresh.length > 0)
      await table.bulkPut(fresh.map((row): ArchiveRow => ({ ...row, characterId })));
    await table
      .where('[characterId+date]')
      .between([characterId, ''], [characterId, archiveCutoffIso(Date.now())], true, false)
      .delete();
    await recordCoverage(characterId, kind, result);
  } catch (error) {
    captureException(error);
  }
  return result;
}

function unionById<T>(live: readonly T[], archived: readonly T[], idOf: (row: T) => number): T[] {
  const liveIds = new Set(live.map(idOf));
  return [...live, ...archived.filter((row) => !liveIds.has(idOf(row)))];
}

function stripCharacter<T extends { characterId: number }>(row: T): Omit<T, 'characterId'> {
  const rest: Partial<T> = { ...row };
  delete rest.characterId;
  return rest as Omit<T, 'characterId'>;
}

async function archivedRows<T>(kind: ArchiveKind, characterId: number): Promise<T[]> {
  const rows = await KINDS[kind].table().where('characterId').equals(characterId).toArray();
  return rows.map((row) => stripCharacter(row) as unknown as T);
}

async function archiveFreshness(
  kind: ArchiveKind,
  characterId: number,
  rows: ReadonlyArray<{ date: string }>
): Promise<Date> {
  const coverage = await db.walletArchiveCoverage.get([characterId, kind]);
  const newestEnd = Math.max(0, ...(coverage?.windows ?? []).map(([, to]) => to));
  if (newestEnd > 0) return new Date(newestEnd);
  return new Date(Math.max(0, ...rows.map((row) => Date.parse(row.date)).filter(Number.isFinite)));
}

async function withArchive<K extends ArchiveKind>(
  kind: K,
  characterId: number,
  live: CachedResult<Array<ArchiveRows[K]>> | null
): Promise<CachedResult<Array<ArchiveRows[K]>> | null> {
  let archived: Array<ArchiveRows[K]>;
  try {
    archived = await archivedRows<ArchiveRows[K]>(kind, characterId);
  } catch (error) {
    captureException(error);
    return live;
  }
  if (live) {
    if (archived.length === 0) return live;
    const { idOf } = KINDS[kind];
    return { ...live, data: unionById(live.data, archived, (row) => idOf(row)) };
  }
  if (archived.length === 0) return null;
  return {
    data: archived,
    fetchedAt: await archiveFreshness(kind, characterId, archived),
    fromCache: true,
    truncated: false,
  };
}

export function journalWithArchive(
  characterId: number,
  live: CachedResult<WalletJournalEntry[]> | null
): Promise<CachedResult<WalletJournalEntry[]> | null> {
  return withArchive('journal', characterId, live);
}

export function transactionsWithArchive(
  characterId: number,
  live: CachedResult<WalletTransaction[]> | null
): Promise<CachedResult<WalletTransaction[]> | null> {
  return withArchive('transactions', characterId, live);
}

export interface WalletArchiveInfo {
  since: number | null;
  gaps: Array<[number, number]>;
  unconfirmed: boolean;
}

export async function loadWalletArchiveInfo(
  characterId: number,
  nowMs: number = Date.now(),
  kind: ArchiveKind = 'journal'
): Promise<WalletArchiveInfo> {
  const row = await db.walletArchiveCoverage.get([characterId, kind]);
  const windows = row?.windows ?? [];
  const unconfirmed =
    windows.length === 0 &&
    (await KINDS[kind].table().where('characterId').equals(characterId).first()) !== undefined;
  return {
    since: archiveSince(windows),
    gaps: archiveGaps(windows, nowMs),
    unconfirmed,
  };
}

export async function clearWalletArchive(characterId: number): Promise<void> {
  await db.walletJournalArchive.where('characterId').equals(characterId).delete();
  await db.walletTransactionArchive.where('characterId').equals(characterId).delete();
  await db.walletArchiveCoverage.where('characterId').equals(characterId).delete();
}
