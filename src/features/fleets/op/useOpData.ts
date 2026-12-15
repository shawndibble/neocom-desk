import { useCallback } from 'react';
import { characterStanding, loadViewerStandings } from '@/features/character/contactStandings';
import type { EffectiveStanding } from '@/features/character/contactStandings';
import { resolveAffiliations } from '@/features/character/affiliations';
import { resolveNames } from '@/features/character/names';
import { useTypeNames } from '@/features/character/useTypeNames';
import { idSetKey } from '@/lib/idSetKey';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { systemName } from '@/sde/universeRecords';
import { useActiveCharacter } from '@/stores/activeCharacter';
import type { FleetOp } from '@/engine/fleets/types';

const idsIn = (key: string) => (key === '' ? [] : key.split(',').map(Number));

function useById<T>(
  ids: readonly number[],
  read: (ids: number[]) => Promise<ReadonlyMap<number, T>>,
  scope = ''
): ReadonlyMap<number, T> | undefined {
  const key = idSetKey(ids);
  const loader = useCallback(() => read(idsIn(key)), [key, read]);
  return useKeptLoad(useKeyedLoad(key === '' ? null : `${scope}:${key}`, loader), scope).data;
}

async function readSystemNames(ids: number[]) {
  const names = await Promise.all(ids.map((id) => systemName(id)));
  return new Map(ids.flatMap((id, i) => (names[i] ? [[id, names[i]] as const] : [])));
}

export function pilotIdsOf(op: FleetOp): number[] {
  return [
    ...op.attendance.pilots.map((p) => p.characterId),
    ...op.signUps.map((s) => s.characterId),
    ...op.waiting.map((w) => w.characterId),
  ];
}

export function usePilotNames(op: FleetOp): (characterId: number) => string | undefined {
  const known = new Map(
    [...op.signUps, ...op.waiting].map((pilot) => [pilot.characterId, pilot.name])
  );
  const resolved = useById(
    pilotIdsOf(op).filter((id) => !known.has(id)),
    resolveNames
  );
  return (id) => known.get(id) ?? resolved?.get(id);
}

export function useStandings(
  ids: readonly number[]
): ReadonlyMap<number, EffectiveStanding> | undefined {
  const viewer = useActiveCharacter((s) => s.activeCharacterId);
  const read = useCallback(
    async (wanted: number[]) => {
      const [mine, affiliations] = await Promise.all([
        loadViewerStandings(viewer),
        resolveAffiliations(wanted),
      ]);
      return new Map(
        wanted.flatMap((id) => {
          const standing = characterStanding(mine.index, id, affiliations);
          return standing ? [[id, standing] as const] : [];
        })
      );
    },
    [viewer]
  );
  return useById(ids, read, String(viewer));
}

export function useSystemNames(ids: readonly number[]) {
  return useById(ids, readSystemNames);
}

export function useHullNames(op: FleetOp): (typeId: number) => string {
  const names = useTypeNames([
    ...op.fits.map((f) => f.shipTypeId),
    ...op.signUps.map((s) => s.shipTypeId),
    ...op.waiting.map((w) => w.shipTypeId),
    ...op.attendance.pilots.flatMap((p) => p.spans.map((s) => s.shipTypeId)),
  ]);
  return (typeId) => names.get(typeId) ?? `#${typeId}`;
}
