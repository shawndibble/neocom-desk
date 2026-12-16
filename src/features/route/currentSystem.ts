import { useCallback, useEffect, useMemo } from 'react';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useHydratedStore } from '@/lib/useHydratedStore';
import {
  adoptGameBaseline,
  effectiveCurrentSystem,
  jumpRangeSystems,
  type CurrentSystem,
  type JumpRange,
  type PickedSystem,
} from '@/engine/route/jumpRange';
import { loadCharacterSolarSystemId } from '@/features/character/location';
import { localJumpDistances, type LocalJumpDistances } from '@/features/route/localRoute';
import { useJumpBasis, type JumpBasis } from '@/features/route/jumpBasis';
import { createLocalSetting } from '@/lib/useLocalSetting';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { DEFAULT_TRADE_HUB } from '@/market/hubs';

export const VISITOR_PICK_KEY = 'visitor';

const VISITOR_DEFAULT_PICK: PickedSystem = {
  systemId: DEFAULT_TRADE_HUB.systemId,
  gameSystemId: null,
};

type PickedSystems = Record<string, PickedSystem>;

function isPickedSystem(raw: unknown): raw is PickedSystem {
  if (typeof raw !== 'object' || raw === null) return false;
  const r = raw as Record<string, unknown>;
  return (
    typeof r.systemId === 'number' &&
    (r.gameSystemId === null || typeof r.gameSystemId === 'number')
  );
}

export const usePickedSystems = createLocalSetting<PickedSystems>({
  key: 'currentSystemPicks',
  defaultValue: {},
  parse: (raw) => {
    if (typeof raw !== 'object' || raw === null) return null;
    return Object.fromEntries(Object.entries(raw).filter(([, value]) => isPickedSystem(value)));
  },
});

export interface CurrentSystemState extends CurrentSystem {
  visitor: boolean;
  loaded: boolean;
  pick: (systemId: number) => void;
  clearPick: () => void;
}

export function useCurrentSystem(): CurrentSystemState {
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const picks = usePickedSystems((state) => state.value);
  const picksHydrated = useHydratedStore(usePickedSystems);
  const setPicks = usePickedSystems((state) => state.setValue);
  const loadGameSystem = useCallback(
    () =>
      characterId === null
        ? Promise.resolve(null)
        : loadCharacterSolarSystemId(characterId).catch(() => null),
    [characterId]
  );
  const game = useKeyedLoad(characterId === null ? null : String(characterId), loadGameSystem);

  const gameSystemId = game.status === 'ready' ? game.data : null;
  const pickKey = characterId === null ? VISITOR_PICK_KEY : String(characterId);
  const picked = picks[pickKey] ?? (characterId === null ? VISITOR_DEFAULT_PICK : null);
  const current: CurrentSystem =
    characterId === null
      ? { systemId: picked?.systemId ?? null, source: null }
      : effectiveCurrentSystem(gameSystemId, picked);

  useEffect(() => {
    if (characterId === null) return;
    const adopted = adoptGameBaseline(picked, gameSystemId);
    if (adopted !== null) void setPicks({ ...picks, [String(characterId)]: adopted });
  }, [characterId, picked, gameSystemId, picks, setPicks]);

  return {
    ...current,
    visitor: characterId === null,
    loaded: picksHydrated && (characterId === null || game.status === 'ready'),
    pick: (systemId) => {
      void setPicks({ ...picks, [pickKey]: { systemId, gameSystemId } });
    },
    clearPick: () => {
      const rest = { ...picks };
      delete rest[pickKey];
      void setPicks(rest);
    },
  };
}

export async function loadCurrentSystemId(
  characterId: number,
  staleAfterMs?: number
): Promise<number | null> {
  const [gameSystemId] = await Promise.all([
    loadCharacterSolarSystemId(characterId, staleAfterMs).catch(() => null),
    usePickedSystems.getState().hydrate(),
  ]);
  const picked = usePickedSystems.getState().value[String(characterId)] ?? null;
  return effectiveCurrentSystem(gameSystemId, picked).systemId;
}

export type JumpRangeStatus = 'off' | 'no-origin' | 'loading' | 'unknown' | 'ready';

export type JumpDistanceStatus = 'no-origin' | 'loading' | 'unknown' | 'ready';

export type JumpsCellValue =
  | { kind: 'loading' }
  | { kind: 'no-origin' }
  | { kind: 'unknown' }
  | { kind: 'value'; count: number | null };

export interface JumpRangeFilter {
  status: JumpRangeStatus;
  allowed: ReadonlySet<number> | null;
  jumps: ReadonlyMap<number, number> | null;
  jumpsStatus: JumpDistanceStatus;
}

const NO_DISTANCES: LocalJumpDistances = { kind: 'unknown' };

export interface JumpDistances {
  jumps: ReadonlyMap<number, number> | null;
  jumpsStatus: JumpDistanceStatus;
}

export function useJumpDistances(
  current: Pick<CurrentSystemState, 'systemId' | 'loaded'>,
  basis: JumpBasis
): JumpDistances {
  const originSystemId = current.systemId;
  const { rules, network, key: routeKey, hydrated } = basis;
  const loader = useCallback(
    () =>
      originSystemId === null
        ? Promise.resolve(NO_DISTANCES)
        : localJumpDistances(originSystemId, rules, network),
    [originSystemId, rules, network]
  );
  const load = useKeyedLoad(
    originSystemId !== null && hydrated ? `${originSystemId}|${routeKey}` : null,
    loader
  );
  const jumps = load.status === 'ready' && load.data.kind === 'known' ? load.data.jumps : null;

  const jumpsStatus = ((): JumpDistanceStatus => {
    if (!current.loaded) return 'loading';
    if (originSystemId === null) return 'no-origin';
    if (load.status === 'ready') return jumps === null ? 'unknown' : 'ready';
    if (load.status === 'failed') return 'unknown';
    return 'loading';
  })();

  return useMemo(() => ({ jumps, jumpsStatus }), [jumps, jumpsStatus]);
}

export function jumpsCellAt(distances: JumpDistances, systemId: number | null): JumpsCellValue {
  if (systemId === null) return { kind: 'value', count: null };
  if (distances.jumpsStatus !== 'ready') return { kind: distances.jumpsStatus };
  return { kind: 'value', count: distances.jumps?.get(systemId) ?? null };
}

export function useJumpRangeFilter(
  current: Pick<CurrentSystemState, 'systemId' | 'loaded'>,
  range: JumpRange
): JumpRangeFilter {
  const { jumps, jumpsStatus } = useJumpDistances(current, useJumpBasis());

  return useMemo((): JumpRangeFilter => {
    if (range === 'any') return { status: 'off', allowed: null, jumps, jumpsStatus };
    if (jumpsStatus !== 'ready') {
      return { status: jumpsStatus, allowed: null, jumps, jumpsStatus };
    }
    return {
      status: 'ready',
      allowed: jumpRangeSystems(jumps ?? new Map(), range),
      jumps,
      jumpsStatus,
    };
  }, [range, jumps, jumpsStatus]);
}
