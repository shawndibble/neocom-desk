import { useMemo } from 'react';
import {
  JUMP_DRIVE_CLASSES,
  jumpDriveClassRangeLy,
  type JumpDriveClassId,
} from '@/engine/route/jumpDriveReach';
import { dockHullOf, type DockHull } from '@/engine/route/docks';
import { classDistanceFactor } from '@/engine/route/jumpChain';
import { hullJumpDrive } from '@/engine/route/jumpLegs';
import { useJumpSkills } from '@/features/route/jumpSkills';
import { useRouteShipTypeId } from '@/features/route/routeShip';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadShipMass } from '@/sde/loadSde';
import { useJumpDriveRange } from './jumpDriveStore';

export type JumpDriveChoice = JumpDriveClassId | 'hull';

export interface Calibration {
  level: number;
  assumed: boolean;
}

export interface PlanDrive {
  fuelPerLy: number;
  distanceFactor: number;
  hasFuel: boolean;
}

export interface JumpDriveSetup {
  shipClass: JumpDriveChoice;
  dockHull: DockHull;
  hullName: string | null;
  calibration: Calibration | null;
  rangeLy: number | null;
  drive: PlanDrive | null;
  failed: boolean;
  retry: () => void;
}

const CLASS_DOCK_HULL: Record<JumpDriveClassId, DockHull> = {
  jumpFreighter: 'any',
  capital: 'capital',
  blackOps: 'any',
  superCapital: 'supercapital',
};

function loadHulls() {
  void useRouteShipTypeId.getState().hydrate();
  return loadShipMass();
}

export function useJumpDriveSetup(): JumpDriveSetup {
  const on = useJumpDriveRange((s) => s.originId !== null);
  const chosen = useJumpDriveRange((s) => s.shipClass);
  const routeShipId = useRouteShipTypeId((s) => s.value);
  const ships = useKeyedLoad(on ? 'shipMass' : null, loadHulls);
  const skills = useJumpSkills(on);
  const calibration = useMemo(
    (): Calibration | null => skills && { level: skills.calibration, assumed: skills.assumed },
    [skills]
  );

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
  const conservation = skills?.conservation ?? null;
  const drive = useMemo((): PlanDrive | null => {
    if (conservation === null || level === null) return null;
    if (hull && shipClass === 'hull') {
      const { fuelPerLy, distanceFactor } = hullJumpDrive(
        hull.groupId,
        hull.drive,
        level,
        conservation
      );
      return { fuelPerLy, distanceFactor, hasFuel: true };
    }
    return {
      fuelPerLy: 0,
      distanceFactor: shipClass === 'hull' ? 1 : classDistanceFactor(shipClass),
      hasFuel: false,
    };
  }, [conservation, level, hull, shipClass]);
  const dockHull =
    shipClass === 'hull' ? dockHullOf(hull?.groupId ?? null) : CLASS_DOCK_HULL[shipClass];
  return {
    shipClass,
    dockHull,
    hullName: hull?.name ?? null,
    calibration,
    rangeLy,
    drive,
    failed: ships.status === 'failed',
    retry: ships.retry,
  };
}
