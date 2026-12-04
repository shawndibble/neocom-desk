import { loadCharacterClones } from '@/features/character/clones';
import { cloneOwnName, readCloneNicknames } from '@/features/character/cloneNicknames';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

export interface JumpCloneChoice {
  id: number;
  label: string;
  implants: readonly number[];
}

const NO_CHOICES: readonly JumpCloneChoice[] = [];

export async function loadJumpCloneChoices(characterId: number): Promise<JumpCloneChoice[]> {
  const [{ cached }, nicknames] = await Promise.all([
    loadCharacterClones(characterId),
    readCloneNicknames(),
  ]);
  return (cached?.data.jump_clones ?? []).flatMap((clone, index) =>
    clone.implants.length === 0
      ? []
      : [
          {
            id: clone.jump_clone_id,
            label: cloneOwnName(clone, nicknames) ?? `#${index + 1}`,
            implants: clone.implants,
          },
        ]
  );
}

export function useJumpCloneChoices(characterId: number | null): readonly JumpCloneChoice[] {
  return (
    useKeyedLoad(characterId === null ? null : String(characterId), () =>
      loadJumpCloneChoices(characterId ?? 0)
    ).data ?? NO_CHOICES
  );
}
