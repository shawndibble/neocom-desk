import type { CachedResult } from '@/features/skills/data';
import { loadSkillCatalog, type SkillCatalog } from '@/features/skills/skillMap';
import { loadCorrectedSkills } from '@/features/skills/correctedSkills';
import { maxMarketOrders } from '@/engine/market/orderSlots';
import { rememberSpSummary } from '@/stores/characterSp';
import { loadWalletBalanceWithStatus } from '@/features/character/wallet';
import type { RouteSnapshotSignal } from '@/lib/useRouteSnapshot';
import { loadStockBoard } from '@/features/stockTargets/stockBoard';
import type { CharacterSkills, SkillQueueEntry } from '@/esi/endpoints';
import { loadCharacterSkillQueueWithStatus } from '@/features/skills/data';
import { fanOutAllCharacters } from '@/features/character/allCharactersFanOut';
import { anyFromCache, oldestFetchedAt } from '@/features/assets/assetReads';

export interface WalletPanelData {
  result: CachedResult<number> | null;
  needsReauth: boolean;
}

export async function loadWalletPanel(characterId: number): Promise<WalletPanelData> {
  const { cached, needsReauth } = await loadWalletBalanceWithStatus(characterId);
  return { result: cached, needsReauth };
}

export interface SkillsQueuePanelData {
  skillsResult: CachedResult<CharacterSkills> | null;
  queueResult: CachedResult<SkillQueueEntry[]> | null;
  queueNeedsReauth: boolean;
  totalSp: number | null;
  catalog: SkillCatalog;
  maxOrders: number | null;
}

export async function loadSkillsQueuePanel(characterId: number): Promise<SkillsQueuePanelData> {
  const [corrected, catalog] = await Promise.all([
    loadCorrectedSkills(characterId, Date.now()),
    loadSkillCatalog(),
  ]);
  rememberSpSummary(characterId, {
    totalSp: corrected.totalSp,
    unallocatedSp: corrected.skillsResult?.data.unallocated_sp ?? null,
  });
  return {
    skillsResult: corrected.skillsResult,
    queueResult: corrected.queueResult,
    queueNeedsReauth: corrected.queueNeedsReauth,
    totalSp: corrected.totalSp,
    catalog,
    maxOrders: corrected.skillsResult ? maxMarketOrders(corrected.trained) : null,
  };
}

export interface CharacterQueue {
  characterId: number;
  name: string;
  queue: SkillQueueEntry[] | null;
  needsReauth: boolean;
}

export interface TrainingAllData {
  characters: CharacterQueue[];
  skipped: number;
  catalog: SkillCatalog;
  fetchedAt: Date | null;
  fromCache: boolean;
}

export async function loadTrainingAll(): Promise<TrainingAllData> {
  const [fanOut, catalog] = await Promise.all([
    fanOutAllCharacters({
      scope: 'esi-skills.read_skillqueue.v1',
      load: async ({ characterId, name }) => {
        const { cached, needsReauth } = await loadCharacterSkillQueueWithStatus(characterId);
        return cached || needsReauth ? { characterId, name, cached, needsReauth } : null;
      },
    }),
    loadSkillCatalog(),
  ]);
  if (fanOut.entries.length === 0) throw new Error('No skill queue could be read');
  return {
    characters: fanOut.entries.map(({ characterId, name, cached, needsReauth }) => ({
      characterId,
      name,
      queue: cached?.data ?? null,
      needsReauth,
    })),
    skipped: fanOut.skipped.length,
    catalog,
    fetchedAt: oldestFetchedAt(fanOut.entries),
    fromCache: anyFromCache(fanOut.entries),
  };
}

export function loadOrdersBoard(characterId: number, signal: RouteSnapshotSignal) {
  return import('@/features/market/openOrdersSnapshotRows').then((m) =>
    m.loadOpenOrdersSnapshotLazy(characterId, signal)
  );
}

export const loadStockBoardFor = async () => {
  await import('@/features/market/openOrdersData')
    .then((m) => m.loadAllCharactersOpenOrders())
    .catch(() => undefined);
  return { board: await loadStockBoard() };
};
