import type { PilotKillmailHistoryResult } from '@/lib/zkillboard';

export interface KillmailEntry {
  killmailId: number;
  side: 'kill' | 'loss';
  timeMs: number;
  systemId: number | null;
  shipTypeId: number | null;
  flownTypeId: number | null;
  value: number | null;
}

export interface KillmailNames {
  typeNames: Map<number, string>;
  systemNames: Map<number, string>;
}

export const KILLS_NAMED_ENTRIES = 40;

export function killmailEntries(
  result: Extract<PilotKillmailHistoryResult, { ok: true }>
): KillmailEntry[] {
  return result.entries.map((entry) => ({
    killmailId: entry.killmailId,
    side: entry.side,
    timeMs: Date.parse(entry.detail?.time ?? ''),
    systemId: entry.detail?.systemId ?? null,
    shipTypeId: entry.detail?.victim.ship_type_id ?? null,
    flownTypeId:
      entry.side === 'loss'
        ? (entry.detail?.victim.ship_type_id ?? null)
        : (result.flownShips.get(entry.killmailId) ?? null),
    value: entry.value,
  }));
}

export async function killmailNames(newestFirst: readonly KillmailEntry[]): Promise<KillmailNames> {
  const named = newestFirst.slice(0, KILLS_NAMED_ENTRIES);
  const typeIds = [
    ...new Set([
      ...named.flatMap((e) => (e.shipTypeId === null ? [] : [e.shipTypeId])),
      ...newestFirst.flatMap((e) => (e.flownTypeId === null ? [] : [e.flownTypeId])),
    ]),
  ];
  const [typeNames, systems] = await Promise.all([
    typeIds.length === 0
      ? new Map<number, string>()
      : import('@/features/character/typeNames')
          .then((m) => m.loadTypeNames(typeIds))
          .catch(() => new Map<number, string>()),
    import('@/sde/solarSystems').then((m) => m.loadSolarSystemsById()).catch(() => null),
  ]);
  const systemNames = new Map<number, string>();
  for (const entry of named) {
    const name = entry.systemId === null ? undefined : systems?.get(entry.systemId)?.name;
    if (entry.systemId !== null && name !== undefined) systemNames.set(entry.systemId, name);
  }
  return { typeNames, systemNames };
}
