import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { LAWLESS_POLL_MS, loadFreshLawless } from './lawlessSystems';

const NONE: ReadonlySet<number> = new Set();

export function useLawlessSystems(): ReadonlySet<number> {
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const lawless = useWindowedLoad(
    characterId === null ? null : 'lawless',
    loadFreshLawless,
    LAWLESS_POLL_MS
  );
  return lawless.data?.size ? lawless.data : NONE;
}
