import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { loadGrantedScopes } from '@/app/grantedScopes';
import { jumpStartFromFatigue, type JumpStart } from '@/engine/route/jumpLegs';
import type { CharacterFatigue } from '@/esi/endpoints';
import { ESI_REGISTRY } from '@/esi/registry';
import { loadCharacterFatigue } from '@/features/character/jumpTimers';
import { formatAge, MINUTE_MS } from '@/lib/age';
import { formatDuration } from '@/lib/duration';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import { useActiveCharacter } from '@/stores/activeCharacter';

const STALE_MS = 30 * MINUTE_MS;
const REREAD_MS = 5 * MINUTE_MS;

interface FatigueRead {
  fatigue: CharacterFatigue;
  fetchedAt: number;
  failed: boolean;
}

async function readFatigue(characterId: number): Promise<FatigueRead | null> {
  const scopes = await loadGrantedScopes(characterId);
  if (!scopes.has(ESI_REGISTRY.getCharacterFatigue.scope)) return null;
  const { cached, needsReauth, fetchFailed } = await loadCharacterFatigue(characterId);
  if (needsReauth || !cached) return null;
  return {
    fatigue: cached.data,
    fetchedAt: cached.fetchedAt.getTime(),
    failed: fetchFailed === true,
  };
}

export interface RouteJumpStart {
  start: JumpStart | null;
  note: string;
}

export function useJumpStart(wanted: boolean): RouteJumpStart {
  const { t } = useTranslation();
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const loader = useCallback(
    () => (characterId === null ? Promise.resolve(null) : readFatigue(characterId)),
    [characterId]
  );
  const load = useWindowedLoad(
    wanted && characterId !== null ? String(characterId) : null,
    loader,
    REREAD_MS
  );
  const read = load.status === 'ready' ? load.data : null;
  const now = useNow();
  const start = useMemo(() => read && jumpStartFromFatigue(read.fatigue, now), [read, now]);
  if (read === null || start === null) {
    return { start: null, note: t('travel.jumpDrive.startNone') };
  }
  const stale = read.failed || now - read.fetchedAt > STALE_MS;
  const notes = [
    start.cooldownMinutes > 0
      ? t('travel.jumpDrive.startTimer', {
          timer: formatDuration(Math.ceil(start.cooldownMinutes) * 60),
        })
      : null,
    stale
      ? t('travel.jumpDrive.startStale', { age: formatAge(Math.max(0, now - read.fetchedAt), t) })
      : null,
  ];
  return { start, note: notes.filter((note) => note !== null).join(' ') };
}
