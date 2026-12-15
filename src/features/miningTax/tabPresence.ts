import type { MINING_TABS } from '@/app/pageTabs';
import { db } from '@/db';
import { MINING_TAX_ASSIGNMENTS } from '@/sync/syncedCollections';
import { loadAllCharacterYields, type CharacterMiningYield } from './ledger';
import { loadBilledElsewhere, loadBookOwned } from './paymentLinkStore';
import { collectionsPulled } from './syncReadiness';

export type MiningTabId = (typeof MINING_TABS.tabs)[number]['id'];

export interface MiningTabPresence {
  hasLogs: boolean;
  hasTaxRecords: boolean;
}

async function hasSyncedNothingYet(characterIds: readonly number[]): Promise<boolean> {
  const pulled = await Promise.all(
    characterIds.map((id) => collectionsPulled([id], [MINING_TAX_ASSIGNMENTS.remoteName]))
  );
  return pulled.length > 0 && !pulled.includes(true);
}

async function hasStoredTaxRecords(characterIds: readonly number[]): Promise<boolean> {
  if (await hasSyncedNothingYet(characterIds)) return true;
  const [assignments, billedElsewhere, bookOwned] = await Promise.all([
    db.miningTaxAssignments.count(),
    loadBilledElsewhere(),
    loadBookOwned(),
  ]);
  return assignments > 0 || billedElsewhere.size > 0 || bookOwned.size > 0;
}

async function mightOwe(yields: readonly CharacterMiningYield[]): Promise<boolean> {
  if (yields.some((c) => c.needsReauth || c.fetchedAt === null)) return true;
  if ((await db.payees.count()) > 0) return true;
  const { readTrackedCorpBooks } = await import('./corpBook/corpBookSources');
  const { books, failed, unreadable } = await readTrackedCorpBooks();
  return unreadable || books.length > 0 || failed.length > 0;
}

export async function loadMiningTabPresence(): Promise<MiningTabPresence> {
  const yields = await loadAllCharacterYields();
  const hasLogs = yields.some((character) => character.entries.length > 0);
  const recorded = await hasStoredTaxRecords(yields.map((character) => character.characterId));
  return { hasLogs, hasTaxRecords: recorded || (!hasLogs && (await mightOwe(yields))) };
}

export function miningLandingTab({ hasLogs, hasTaxRecords }: MiningTabPresence): MiningTabId {
  if (hasTaxRecords) return 'tax';
  return hasLogs ? 'logs' : 'survey';
}

export function isMiningTabShown(
  presence: MiningTabPresence | null,
  id: MiningTabId,
  keepTax: boolean
): boolean {
  if (presence === null || id === 'survey') return true;
  if (id === 'logs') return presence.hasLogs;
  return keepTax || presence.hasLogs || presence.hasTaxRecords;
}
