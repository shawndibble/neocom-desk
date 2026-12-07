import { useEffect, useMemo } from 'react';
import {
  indexSystemPositions,
  type JumpSystem,
  type SystemPosition,
} from '@/engine/route/jumpDrive';
import { hullJumpDrive, type JumpDriveOptions } from '@/engine/route/jumpLegs';
import { createLocalSetting } from '@/lib/useLocalSetting';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadSystemPositions } from '@/sde/loadMarketSde';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import { useJumpSkills, type JumpSkills } from './jumpSkills';
import { useRouteDocks, useRouteJumpDocks } from './routeDocks';
import { useRouteShipMass } from './routeShip';

export const ROUTE_JUMPS_KEY = 'routeJumps';
export const ROUTE_JUMP_RANGE_KEY = 'routeJumpRange';

export const useRouteJumpsEnabled = createLocalSetting<boolean>({
  key: ROUTE_JUMPS_KEY,
  defaultValue: false,
});

export const ROUTE_JUMP_RANGES = ['short', 'max'] as const;
export type RouteJumpRange = (typeof ROUTE_JUMP_RANGES)[number];

export const SHORT_JUMP_SHARE = 0.5;

export const useRouteJumpRange = createLocalSetting<RouteJumpRange>({
  key: ROUTE_JUMP_RANGE_KEY,
  defaultValue: 'max',
  parse: (raw) => (raw === 'short' || raw === 'max' ? raw : 'max'),
});

export const useRouteArriveBy = createLocalSetting<number | null>({
  key: 'routeArriveBy',
  defaultValue: null,
  parse: (raw) => (typeof raw === 'number' && Number.isFinite(raw) ? raw : null),
});

export interface RouteJumpSetup {
  key: string;
  systems: readonly JumpSystem[];
  positions: ReadonlyMap<number, SystemPosition>;
  drive: JumpDriveOptions & { fuelTypeId: number };
  docks: ReadonlySet<number> | null;
}

export interface RouteJump {
  setup: RouteJumpSetup | null;
  ready: boolean;
  unavailable: boolean;
  skills: JumpSkills | null;
}

interface JumpMap {
  systems: readonly JumpSystem[];
  positions: ReadonlyMap<number, SystemPosition>;
}

let jumpMap: Promise<JumpMap> | null = null;

function loadJumpMap(): Promise<JumpMap> {
  jumpMap ??= Promise.all([loadSystemPositions(), loadSolarSystemsById()])
    .then(([flat, entries]) => {
      if (!entries) throw new Error('solar systems unavailable');
      const positions = indexSystemPositions(flat);
      const systems: JumpSystem[] = [];
      for (const [id, position] of positions) {
        const entry = entries.get(id);
        if (entry)
          systems.push({ id, ...position, security: entry.security, regionId: entry.regionId });
      }
      return { systems, positions };
    })
    .catch((error: unknown) => {
      jumpMap = null;
      throw error;
    });
  return jumpMap;
}

export function useRouteJump(): RouteJump {
  const enabled = useRouteJumpsEnabled((state) => state.value);
  const enabledHydrated = useRouteJumpsEnabled((state) => state.hydrated);
  const range = useRouteJumpRange((state) => state.value);
  const rangeHydrated = useRouteJumpRange((state) => state.hydrated);
  const docksOn = useRouteJumpDocks((state) => state.value);
  const docksHydrated = useRouteJumpDocks((state) => state.hydrated);
  const { ship } = useRouteShipMass();
  useEffect(() => {
    void useRouteJumpsEnabled.getState().hydrate();
    void useRouteJumpRange.getState().hydrate();
    void useRouteJumpDocks.getState().hydrate();
  }, []);
  const wanted = enabled && ship?.drive != null;
  const { status: mapStatus, data: mapData } = useKeyedLoad(
    wanted ? 'routeJumpMap' : null,
    loadJumpMap
  );
  const skills = useJumpSkills(wanted);
  const docks = useRouteDocks(wanted && docksOn);
  const dockIds = useMemo(
    () => (docks.bySystem ? new Set(docks.bySystem.keys()) : null),
    [docks.bySystem]
  );
  return useMemo((): RouteJump => {
    const hydrated = enabledHydrated && rangeHydrated && docksHydrated;
    if (!hydrated) return { setup: null, ready: false, unavailable: false, skills };
    if (!wanted || !ship?.drive) return { setup: null, ready: true, unavailable: false, skills };
    if (mapStatus === 'failed') return { setup: null, ready: true, unavailable: true, skills };
    if (mapStatus !== 'ready' || skills === null) {
      return { setup: null, ready: false, unavailable: false, skills };
    }
    const hull = hullJumpDrive(ship.groupId, ship.drive, skills.calibration, skills.conservation);
    const drive: JumpDriveOptions & { fuelTypeId: number } = {
      fuelTypeId: hull.fuelTypeId,
      rangeLy: range === 'short' ? hull.rangeLy * SHORT_JUMP_SHARE : hull.rangeLy,
      fuelPerLy: hull.fuelPerLy,
      distanceFactor: hull.distanceFactor,
    };
    const docksKey = dockIds === null ? 'any' : docks.key;
    const key = `${drive.rangeLy}:${drive.fuelPerLy}:${drive.distanceFactor}:${docksKey}`;
    return {
      setup: { key, ...mapData, drive, docks: dockIds },
      ready: true,
      unavailable: false,
      skills,
    };
  }, [
    enabledHydrated,
    rangeHydrated,
    docksHydrated,
    wanted,
    ship,
    mapStatus,
    mapData,
    skills,
    dockIds,
    docks.key,
    range,
  ]);
}
