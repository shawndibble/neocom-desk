import { matchDoctrine, type DoctrineFitSnapshot, type FittedSet } from '../srpDoctrine';
import { FLEET_ROLES, type FleetFit, type FleetOpType, type FleetRole } from './types';

export type FleetFitMatch =
  | { state: 'full'; fitId: string }
  | { state: 'partial'; fitId: string; missing: number[]; extra: number[] }
  | { state: 'none' };

export function fitMatch(
  fitted: FittedSet,
  allowed: readonly { id: string; snapshot: DoctrineFitSnapshot }[]
): FleetFitMatch {
  const check = matchDoctrine(
    fitted,
    allowed.map(({ id, snapshot }) => ({ id, fit: snapshot }))
  );
  if (check.status === 'matched') return { state: 'full', fitId: check.doctrineId! };
  if (check.status === 'not-checked') return { state: 'none' };
  const { missingModules, missingRigs, extraModules, extraRigs } = check.diff!;
  return {
    state: 'partial',
    fitId: check.doctrineId!,
    missing: [...missingModules, ...missingRigs],
    extra: [...extraModules, ...extraRigs],
  };
}

export function roleFor(
  fits: readonly FleetFit[],
  type: FleetOpType,
  shipTypeId: number,
  fitId: string | null
): FleetRole {
  const fit =
    fits.find((entry) => entry.id === fitId) ??
    fits.find((entry) => entry.shipTypeId === shipTypeId);
  return fit?.role ?? FLEET_ROLES[type][0];
}
