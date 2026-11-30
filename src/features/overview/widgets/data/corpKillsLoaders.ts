import { loadCorporationId } from '@/features/corp/boardData';
import { isNpcCorporationId } from '@/esi/entityIds';
import {
  fetchCorporationStatsRead,
  fetchKillmailHistory,
  type ZkillFailureReason,
} from '@/lib/zkillboard';
import { loadEveryCorp } from './corpFeedLoaders';
import { UNREADABLE } from './corpFeedRead';
import { killmailEntries, killmailNames } from './killmailFeed';
import type { CorpKillmails, CorpKillmailsFeed, CorpKillsFeed } from './corpFeeds';

export const ZKILL_CORP_CONCURRENCY = 1;

async function playerCorporation(characterId: number) {
  const corporationId = await loadCorporationId(characterId);
  return {
    corporationId,
    player: corporationId !== null && !isNpcCorporationId(corporationId),
  };
}

export async function loadCorpKills(characterId: number): Promise<CorpKillsFeed> {
  const { corporationId, player } = await playerCorporation(characterId);
  const none: CorpKillsFeed = { ...UNREADABLE, corporationId, stats: null, failed: null };
  if (corporationId === null || !player) return none;
  const { result, fetchedAt, fromCache } = await fetchCorporationStatsRead(corporationId);
  const base = { readable: true, needsReauth: false, fetchedAt, fromCache, corporationId };
  if (result.kind === 'failed') return { ...base, stats: null, failed: result.reason };
  return { ...base, stats: result.kind === 'stats' ? result.stats : null, failed: null };
}

async function readKillmails(
  corporationId: number
): Promise<{ killmails: CorpKillmails | null; failed: ZkillFailureReason | null }> {
  try {
    const result = await fetchKillmailHistory('corporationID', corporationId);
    if (!result.ok) {
      console.warn(
        'Corp killmails could not be read from zKillboard',
        corporationId,
        result.reason
      );
      return { killmails: null, failed: result.reason };
    }
    const entries = killmailEntries(result).sort((a, b) => b.timeMs - a.timeMs);
    return {
      killmails: {
        entries,
        reachesBackTo: result.reachesBackTo,
        ...(await killmailNames(entries)),
      },
      failed: null,
    };
  } catch (error) {
    console.warn('Corp killmails could not be read', corporationId, error);
    return { killmails: null, failed: 'parse' };
  }
}

export async function loadCorpKillmails(characterId: number): Promise<CorpKillmailsFeed> {
  const { corporationId, player } = await playerCorporation(characterId);
  if (corporationId === null || !player) {
    return { ...UNREADABLE, corporationId, killmails: null, failed: null };
  }
  return {
    readable: true,
    needsReauth: false,
    fetchedAt: new Date(),
    fromCache: false,
    corporationId,
    ...(await readKillmails(corporationId)),
  };
}

export const loadCorpKillsAll = () => loadEveryCorp(null, 'kills', loadCorpKills);

export const loadCorpKillmailsAll = () =>
  loadEveryCorp(null, 'killmails', loadCorpKillmails, ZKILL_CORP_CONCURRENCY);
