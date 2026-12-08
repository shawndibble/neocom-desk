import { useMemo } from 'react';
import { buildHullCatalogue, type HullClass } from '@/engine/fittings/hullCatalogue';
import type { FittingCatalogue } from './useFittingCatalogue';

const NO_HULLS: HullClass[] = [];

export function useHullCatalogue(catalogue: FittingCatalogue | null): HullClass[] {
  return useMemo(
    () =>
      catalogue === null
        ? NO_HULLS
        : buildHullCatalogue([...catalogue.groupsById.values()], catalogue.marketTypes),
    [catalogue]
  );
}
