import { hullRoleOf, type HullRef, type HullRole } from '../fittings/improve';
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

const TACKLE_GROUPS: readonly number[] = [541, 831, 894];
const COMMAND_DESTROYER_GROUP = 1534;

const ROLE_OF_HULL: Partial<Record<HullRole, FleetRole>> = {
  logistics: 'logistics',
  command: 'boosts',
  mining: 'miner',
  hauling: 'hauler',
};

function hullJob({ groupId, typeId }: HullRef): FleetRole {
  if (TACKLE_GROUPS.includes(groupId)) return 'tackle';
  if (groupId === COMMAND_DESTROYER_GROUP) return 'boosts';
  return ROLE_OF_HULL[hullRoleOf({ groupId, typeId })] ?? 'dps';
}

export function defaultRole(hull: HullRef | undefined, type: FleetOpType): FleetRole {
  const roles: readonly FleetRole[] = FLEET_ROLES[type];
  if (!hull) return roles[0]!;
  const job = hullJob(hull);
  if (roles.includes(job)) return job;
  return roles.includes('defence') ? 'defence' : roles[0]!;
}

export function fitsNeedingRole(
  fits: readonly FleetFit[],
  chosen: ReadonlySet<string>,
  type: FleetOpType
): string[] {
  const roles: readonly FleetRole[] = FLEET_ROLES[type];
  return fits.filter((fit) => chosen.has(fit.id) && !roles.includes(fit.role)).map((fit) => fit.id);
}

export function roleFor(
  fits: readonly FleetFit[],
  type: FleetOpType,
  shipTypeId: number,
  fitId: string | null,
  groupId?: number
): FleetRole {
  const fit =
    fits.find((entry) => entry.id === fitId) ??
    fits.find((entry) => entry.shipTypeId === shipTypeId);
  const hull = groupId === undefined ? undefined : { groupId, typeId: shipTypeId };
  return fit?.role ?? defaultRole(hull, type);
}
