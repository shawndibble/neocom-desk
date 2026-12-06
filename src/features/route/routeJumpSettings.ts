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
import { useRouteDocks, useRouteJumpDocksSetting } from './routeDocks';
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

export interface RouteJumpSetup {
  key: string;
  systems: readonly JumpSystem[];
  positions: ReadonlyMap<number, SystemPosition>;
  drive: JumpDriveOptions;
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

function dockKey(docks: ReadonlySet<number> | null): string {
  if (docks === null) return 'off';
  let sum = 0;
  for (const id of docks) sum = (sum + id) % 2_147_483_647;
  return `${docks.size}.${sum}`;
}

export function useRouteJump(): RouteJump {
  const enabled = useRouteJumpsEnabled((state) => state.value);
  const enabledHydrated = useRouteJumpsEnabled((state) => state.hydrated);
  const range = useRouteJumpRange((state) => state.value);
  const rangeHydrated = useRouteJumpRange((state) => state.hydrated);
  const docksSetting = useRouteJumpDocksSetting();
  const { ship } = useRouteShipMass();
  useEffect(() => {
    void useRouteJumpsEnabled.getState().hydrate();
    void useRouteJumpRange.getState().hydrate();
  }, []);
  const wanted = enabled && ship?.drive != null;
  const map = useKeyedLoad(wanted ? 'routeJumpMap' : null, loadJumpMap);
  const skills = useJumpSkills(wanted);
  const docksWanted = wanted && docksSetting.enabled;
  const docks = useRouteDocks(docksWanted);
  const dockIds = useMemo(
    () => (docksWanted && docks.bySystem ? new Set(docks.bySystem.keys()) : null),
    [docksWanted, docks.bySystem]
  );
  return useMemo((): RouteJump => {
    const hydrated = enabledHydrated && rangeHydrated && docksSetting.hydrated;
    if (!hydrated) return { setup: null, ready: false, unavailable: false, skills };
    if (!wanted || !ship?.drive) return { setup: null, ready: true, unavailable: false, skills };
    if (map.status === 'failed') return { setup: null, ready: true, unavailable: true, skills };
    const docksPending = docksWanted && dockIds === null && !docks.failed;
    if (map.status !== 'ready' || skills === null || docksPending) {
      return { setup: null, ready: false, unavailable: false, skills };
    }
    const hull = hullJumpDrive(ship.groupId, ship.drive, skills.calibration, skills.conservation);
    const drive: JumpDriveOptions = {
      rangeLy: range === 'short' ? hull.rangeLy * SHORT_JUMP_SHARE : hull.rangeLy,
      fuelPerLy: hull.fuelPerLy,
      distanceFactor: hull.distanceFactor,
    };
    const key = `${drive.rangeLy}:${drive.fuelPerLy}:${drive.distanceFactor}:${dockKey(dockIds)}`;
    return {
      setup: { key, ...map.data, drive, docks: dockIds },
      ready: true,
      unavailable: false,
      skills,
    };
  }, [
    enabledHydrated,
    rangeHydrated,
    docksSetting.hydrated,
    wanted,
    ship,
    map,
    skills,
    docksWanted,
    dockIds,
    docks.failed,
    range,
  ]);
}
