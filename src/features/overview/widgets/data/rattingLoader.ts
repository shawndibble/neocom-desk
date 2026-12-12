import type { WalletJournalEntry } from '@/esi/endpoints';
import { isBountyTick } from '@/engine/ratting/sessions';
import { parseBountyKills } from '@/features/character/bountyKills';

export interface RattingJournal {
  characterId: number;
  entries: WalletJournalEntry[];
}

export interface RattingWidgetData {
  journals: RattingJournal[];
  needsReauth: boolean;
  fetchedAt: Date | null;
  fromCache: boolean;
  factions: Map<number, string | null>;
  systems: Map<number, string>;
}

const NONE: RattingWidgetData = {
  journals: [],
  needsReauth: true,
  fetchedAt: null,
  fromCache: false,
  factions: new Map(),
  systems: new Map(),
};

async function withNames(
  journals: RattingJournal[],
  fetchedAt: Date | null,
  fromCache: boolean
): Promise<RattingWidgetData> {
  const bounties = journals.flatMap((journal) =>
    journal.entries.filter((entry) => isBountyTick(entry))
  );
  const typeIds = [
    ...new Set(
      bounties.flatMap((entry) => (parseBountyKills(entry.reason) ?? []).map((kill) => kill.typeId))
    ),
  ];
  const systemIds = [
    ...new Set(
      bounties.flatMap((entry) =>
        entry.context_id_type === 'system_id' && entry.context_id !== undefined
          ? [entry.context_id]
          : []
      )
    ),
  ];
  const [factions, byId] = await Promise.all([
    typeIds.length === 0
      ? new Map<number, string | null>()
      : import('@/features/character/npcFactions').then((m) => m.loadNpcFactions(typeIds)),
    systemIds.length === 0
      ? null
      : import('@/sde/solarSystems').then((m) => m.loadSolarSystemsById()).catch(() => null),
  ]);
  const systems = new Map<number, string>();
  for (const id of systemIds) {
    const name = byId?.get(id)?.name;
    if (name !== undefined) systems.set(id, name);
  }
  return { journals, needsReauth: false, fetchedAt, fromCache, factions, systems };
}

export async function loadRattingWidget(characterId: number): Promise<RattingWidgetData> {
  const wallet = await import('@/features/character/wallet');
  if (!(await wallet.hasWalletScope(characterId))) return NONE;
  const { cached, needsReauth } = await wallet.loadWalletJournalHistory(characterId);
  if (!cached) {
    if (needsReauth) return NONE;
    throw new Error('The wallet journal could not be read');
  }
  return withNames(
    [{ characterId, entries: cached.data }],
    cached.fetchedAt,
    cached.fromCache ?? false
  );
}

export async function loadAllRattingWidget(): Promise<RattingWidgetData> {
  const { loadAllCharactersJournals, loadWalletScopedCharacterIds } =
    await import('@/features/character/walletJournalAll');
  const [snapshot, scopedIds] = await Promise.all([
    loadAllCharactersJournals(undefined, { typeNames: false, fills: false }),
    loadWalletScopedCharacterIds(),
  ]);
  if (snapshot.loaded.length === 0) {
    if (scopedIds.length > 0) throw new Error('The wallet journal could not be read');
    return NONE;
  }
  return withNames(
    snapshot.loaded.map((c) => ({ characterId: c.characterId, entries: c.journal })),
    new Date(Math.min(...snapshot.loaded.map((c) => c.fetchedAt.getTime()))),
    false
  );
}
