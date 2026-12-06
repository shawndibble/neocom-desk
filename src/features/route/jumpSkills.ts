import { useCallback } from 'react';
import {
  JUMP_DRIVE_CALIBRATION_SKILL_ID,
  JUMP_FUEL_CONSERVATION_SKILL_ID,
} from '@/engine/route/jumpDriveReach';
import { loadCorrectedSkills } from '@/features/skills/correctedSkills';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';

export interface JumpSkills {
  calibration: number;
  conservation: number;
  assumed: boolean;
}

const ASSUMED: JumpSkills = { calibration: 5, conservation: 5, assumed: true };

export function useJumpSkills(on: boolean): JumpSkills | null {
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const loader = useCallback(
    () =>
      loadCorrectedSkills(characterId ?? 0, Date.now(), { skipQueueWithoutScope: true }).then(
        (corrected): JumpSkills | null =>
          corrected.skillsResult
            ? {
                calibration: corrected.trained.get(JUMP_DRIVE_CALIBRATION_SKILL_ID)?.level ?? 0,
                conservation: corrected.trained.get(JUMP_FUEL_CONSERVATION_SKILL_ID)?.level ?? 0,
                assumed: false,
              }
            : null
      ),
    [characterId]
  );
  const load = useKeyedLoad(on && characterId !== null ? String(characterId) : null, loader);
  if (on && load.status === 'loading') return null;
  return load.status === 'ready' && load.data !== null ? load.data : ASSUMED;
}
