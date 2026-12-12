import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import type { HoleMassTable } from '@/engine/route/jumpMass';
import { barredFromHighsec, type HullJumpDrive } from '@/engine/route/jumpLegs';
import { loadShipMass, loadWormholeMass } from '@/sde/loadSde';
import { createLocalSetting } from '@/lib/useLocalSetting';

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
  retry: () => void;
}

const NO_HULLS: readonly RouteShipOption[] = [];
const NO_TABLE: HoleMassTable = {};

interface MassTables {
  hulls: readonly RouteShipOption[];
  holeTable: HoleMassTable;
}

const useMassTables = create<{ tables: MassTables | null; failed: boolean }>(() => ({
  tables: null,
  failed: false,
}));

let loading: Promise<void> | null = null;

function loadMassTables() {
  if (useMassTables.getState().tables) return;
  loading ??= Promise.all([loadShipMass(), loadWormholeMass()])
    .then(
      ([ships, holeTable]) => {
        const hulls = Object.entries(ships)
          .map(([id, [name, groupId, massKg, drive]]) => ({
            typeId: Number(id),
            name,
            groupId,
            massKg,
            drive: drive ?? null,
          }))
          .sort((a, b) => a.name.localeCompare(b.name));
        useMassTables.setState({ tables: { hulls, holeTable }, failed: false });
      },
      () => useMassTables.setState({ failed: true })
    )
    .finally(() => {
      loading = null;
    });
}

export function useRouteShipMass(): RouteShipMass {
  const typeId = useRouteShipTypeId((state) => state.value);
  const typeIdHydrated = useRouteShipTypeId((state) => state.hydrated);
  const tables = useMassTables((state) => state.tables);
  const failed = useMassTables((state) => state.failed);
  useEffect(() => {
    void useRouteShipTypeId.getState().hydrate();
    loadMassTables();
  }, []);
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
    retry: loadMassTables,
  };
}
