import { useCallback, useMemo } from 'react';
import {
  JUMP_DRIVE_CALIBRATION_SKILL_ID,
  JUMP_DRIVE_CLASSES,
  jumpDriveClassRangeLy,
  type JumpDriveClassId,
} from '@/engine/route/jumpDriveReach';
import { useRouteShipTypeId } from '@/features/route/routeShip';
import { loadCorrectedSkills } from '@/features/skills/correctedSkills';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadShipMass } from '@/sde/loadSde';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useJumpDriveRange } from './jumpDriveStore';

export interface Calibration {
  level: number;
  assumed: boolean;
}

export interface JumpDriveSetup {
  shipClass: JumpDriveClassId;
  calibration: Calibration | null;
  rangeLy: number | null;
  failed: boolean;
  retry: () => void;
}

const ASSUMED: Calibration = { level: 5, assumed: true };

function loadHulls() {
  void useRouteShipTypeId.getState().hydrate();
  return loadShipMass();
}

function useCalibration(on: boolean): Calibration | null {
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const loader = useCallback(
    () =>
      loadCorrectedSkills(characterId ?? 0, Date.now(), { skipQueueWithoutScope: true }).then(
        (corrected) =>
          corrected.skillsResult
            ? (corrected.trained.get(JUMP_DRIVE_CALIBRATION_SKILL_ID)?.level ?? 0)
            : null
      ),
    [characterId]
  );
  const load = useKeyedLoad(on && characterId !== null ? String(characterId) : null, loader);
  if (load.status === 'loading') return null;
  return load.status === 'ready' && load.data !== null
    ? { level: load.data, assumed: false }
    : ASSUMED;
}

export function useJumpDriveSetup(): JumpDriveSetup {
  const on = useJumpDriveRange((s) => s.originId !== null);
  const chosen = useJumpDriveRange((s) => s.shipClass);
  const routeShipId = useRouteShipTypeId((s) => s.value);
  const ships = useKeyedLoad(on ? 'shipMass' : null, loadHulls);
  const calibration = useCalibration(on);

  const hulls = useMemo(
    () =>
      ships.data &&
      Object.values(ships.data).map(([, groupId, , drive]) => ({ groupId, drive: drive ?? null })),
    [ships.data]
  );
  const routeGroupId = routeShipId === null ? undefined : ships.data?.[routeShipId]?.[1];
  const routeClass = JUMP_DRIVE_CLASSES.find((c) =>
    (c.groupIds as readonly number[]).includes(routeGroupId ?? -1)
  );
  const shipClass = chosen ?? routeClass?.id ?? 'jumpFreighter';
  const level = calibration?.level ?? null;
  const rangeLy = useMemo(
    () =>
      hulls && level !== null
        ? jumpDriveClassRangeLy(
            JUMP_DRIVE_CLASSES.find((c) => c.id === shipClass)!,
            hulls,
            level
          )
        : null,
    [hulls, level, shipClass]
  );
  return {
    shipClass,
    calibration,
    rangeLy,
    failed: ships.status === 'failed',
    retry: ships.retry,
  };
}
