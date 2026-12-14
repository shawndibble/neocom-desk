import { useCallback } from 'react';
import { fittingEditLocationFor } from '@/features/fittings/fittingEditLink';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useFleetCatalog, type FleetCatalog } from './fleetFits';

export async function fitLocationFor(catalog: FleetCatalog, eft: string) {
  const fitting = catalog.fromEft(eft);
  return fitting ? fittingEditLocationFor(fitting) : null;
}

export function useFitLocation(eft: string | null) {
  const catalog = useFleetCatalog();
  const load = useCallback(() => fitLocationFor(catalog!, eft!), [catalog, eft]);
  return useKeyedLoad(catalog && eft !== null ? eft : null, load).data ?? null;
}
