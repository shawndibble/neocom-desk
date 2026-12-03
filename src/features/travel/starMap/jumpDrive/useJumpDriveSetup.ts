import { useCallback, useMemo } from 'react';
import {
  JUMP_DRIVE_CALIBRATION_SKILL_ID,
  JUMP_DRIVE_CLASSES,
  jumpDriveClassRangeLy,
  type JumpDriveClassId,
} from '@/engine/route/jumpDriveReach';
import { hullJumpDrive } from '@/engine/route/jumpLegs';
import { useRouteShipTypeId } from '@/features/route/routeShip';
import { loadCorrectedSkills } from '@/features/skills/correctedSkills';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadShipMass } from '@/sde/loadSde';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useJumpDriveRange } from './jumpDriveStore';

export type JumpDriveChoice = JumpDriveClassId | 'hull';

export interface Calibration {
  level: number;
  assumed: boolean;
}

export interface JumpDriveSetup {
  shipClass: JumpDriveChoice;
  hullName: string | null;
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
  const routeShip = routeShipId === null ? undefined : ships.data?.[routeShipId];
  const hull = useMemo(
    () =>
      routeShip?.[3] ? { name: routeShip[0], groupId: routeShip[1], drive: routeShip[3] } : null,
    [routeShip]
  );
  const routeClass = JUMP_DRIVE_CLASSES.find((c) =>
    (c.groupIds as readonly number[]).includes(routeShip?.[1] ?? -1)
  );
  const fallback = hull ? 'hull' : (routeClass?.id ?? 'jumpFreighter');
  const shipClass: JumpDriveChoice = chosen ?? fallback;
  const level = calibration?.level ?? null;
  const rangeLy = useMemo(() => {
    if (!hulls || level === null) return null;
    if (hull && shipClass === 'hull') return hullJumpDrive(hull.groupId, hull.drive, level).rangeLy;
    return jumpDriveClassRangeLy(
      JUMP_DRIVE_CLASSES.find((c) => c.id === shipClass)!,
      hulls,
      level
    );
  }, [hulls, level, shipClass, hull]);
  return {
    shipClass,
    hullName: hull?.name ?? null,
    calibration,
    rangeLy,
    failed: ships.status === 'failed',
    retry: ships.retry,
  };
}
