import { useCallback } from 'react';
import type { Fitting } from '@/engine/fittings/types';
import type { FleetOp } from '@/engine/fleets/types';
import { useSavedFittings } from '@/features/fittings/useLibraryFittings';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { fittingFromCode, type FleetCatalog } from './fleetFits';

export type FitSource = 'doctrine' | 'saved' | 'paste';

export interface FitChoice {
  source: FitSource;
  fitId: string | null;
  savedId: string | null;
  paste: string;
}

export interface ChosenFit {
  fitting: Fitting;
  fitId: string | null;
  eft: string;
}

export function useChosenFit(
  op: FleetOp,
  catalog: FleetCatalog | undefined,
  characterId: number | null,
  choice: FitChoice
) {
  const saved = useSavedFittings(characterId);
  const record = saved.records?.find((r) => r.id === choice.savedId);
  const code = choice.source === 'saved' ? (record?.code ?? null) : null;
  const load = useCallback(
    () => fittingFromCode(code!, record!.name),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [code]
  );
  const savedFitting = useKeyedLoad(code, load).data ?? null;
  let chosen: ChosenFit | null = null;
  if (catalog) {
    if (choice.source === 'doctrine') {
      const fit = op.fits.find((entry) => entry.id === choice.fitId);
      const fitting = fit ? catalog.fromEft(fit.eft) : null;
      if (fit && fitting) chosen = { fitting, fitId: fit.id, eft: fit.eft };
    } else {
      const fitting =
        choice.source === 'saved'
          ? savedFitting
          : choice.paste.trim() === ''
            ? null
            : catalog.fromEft(choice.paste);
      if (fitting) {
        const match = catalog.match(fitting, op.fits);
        chosen = {
          fitting,
          fitId: match.state === 'full' ? match.fitId : null,
          eft: catalog.toEft(fitting),
        };
      }
    }
  }
  return { chosen, saved };
}
