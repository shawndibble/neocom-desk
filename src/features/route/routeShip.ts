import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import type { HoleMassTable } from '@/engine/route/jumpMass';
import { barredFromHighsec, type HullJumpDrive } from '@/engine/route/jumpLegs';
import { loadShipMass, loadWormholeMass } from '@/sde/loadSde';
import { createLocalSetting } from '@/lib/useLocalSetting';
import { useRetryOnReconnect } from '@/lib/useRetryOnReconnect';

export const ROUTE_SHIP_KEY = 'routeShipTypeId';

export const useRouteShipTypeId = createLocalSetting<number | null>({
  key: ROUTE_SHIP_KEY,
  defaultValue: null,
  parse: (raw) => (typeof raw === 'number' && Number.isInteger(raw) && raw > 0 ? raw : null),
});

export interface RouteShipOption {
  typeId: number;
  name: string;
  groupId: number;
  massKg: number;
  drive: HullJumpDrive | null;
}

export function shipBarredFromHighsec(ship: RouteShipOption | null): boolean {
  return ship !== null && barredFromHighsec(ship.groupId, ship.drive !== null);
}

export interface RouteShipMass {
  ship: RouteShipOption | null;
  hulls: readonly RouteShipOption[];
  holeTable: HoleMassTable;
  ready: boolean;
  failed: boolean;
  retrying: boolean;
  retry: () => void;
}

const NO_HULLS: readonly RouteShipOption[] = [];
const NO_TABLE: HoleMassTable = {};

interface MassTables {
  hulls: readonly RouteShipOption[];
  holeTable: HoleMassTable;
}

const useMassTables = create<{ tables: MassTables | null; failed: boolean; busy: boolean }>(() => ({
  tables: null,
  failed: false,
  busy: false,
}));

function loadMassTables() {
  const { tables, busy } = useMassTables.getState();
  if (tables || busy) return;
  useMassTables.setState({ busy: true });
  Promise.all([loadShipMass(), loadWormholeMass()])
    .then(([ships, holeTable]) => ({
      hulls: Object.entries(ships)
        .map(([id, [name, groupId, massKg, drive]]) => ({
          typeId: Number(id),
          name,
          groupId,
          massKg,
          drive: drive ?? null,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      holeTable,
    }))
    .then(
      (loaded) => useMassTables.setState({ tables: loaded, failed: false, busy: false }),
      () => useMassTables.setState({ failed: true, busy: false })
    );
}

export function useRouteShipMass(): RouteShipMass {
  const typeId = useRouteShipTypeId((state) => state.value);
  const typeIdHydrated = useRouteShipTypeId((state) => state.hydrated);
  const tables = useMassTables((state) => state.tables);
  const failed = useMassTables((state) => state.failed) && typeId !== null;
  const retrying = useMassTables((state) => state.busy);
  useEffect(() => {
    void useRouteShipTypeId.getState().hydrate();
    loadMassTables();
  }, []);
  useRetryOnReconnect(failed, loadMassTables);
  const hulls = tables?.hulls ?? NO_HULLS;
  const ship = useMemo(
    () => (typeId === null ? null : (hulls.find((hull) => hull.typeId === typeId) ?? null)),
    [typeId, hulls]
  );
  return {
    ship,
    hulls,
    holeTable: tables?.holeTable ?? NO_TABLE,
    ready: typeIdHydrated && (typeId === null || tables !== null || failed),
    failed,
    retrying,
    retry: loadMassTables,
  };
}
