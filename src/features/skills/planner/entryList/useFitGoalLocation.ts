import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { fittingEditLocation, type FittingEditLocation } from '@/features/fittings/fittingRoutes';

export function useFitGoalLocation(fittingId: string | undefined): FittingEditLocation | null {
  const code = useLiveQuery(
    async () => (fittingId === undefined ? undefined : (await db.fittings.get(fittingId))?.code),
    [fittingId]
  );
  return code ? fittingEditLocation(code) : null;
}
