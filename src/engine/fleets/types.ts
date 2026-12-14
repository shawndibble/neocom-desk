import type {
  FleetAudienceKind,
  FleetOpHeader,
  FleetSignUp,
  FleetWaiter,
} from '../../../functions/src/fleetModel';
import type { LossClaim } from '../../../functions/src/fleetReimbursement';
import type { Attendance, FleetReading } from './attendance';

export {
  FLEET_CAP,
  FLEET_OP_LIMITS,
  FLEET_ROLES,
  ownedByCorpOrCommunity,
  reimbursesAudience,
  trackingGapsOf,
  type FleetAudience,
  type FleetAudienceKind,
  type FleetFit,
  type FleetOpType,
  type FleetPilotShip,
  type FleetRole,
  type FleetSignUp,
  type FleetSkillReport,
  type FleetWaiter,
} from '../../../functions/src/fleetModel';

export type FleetTrackStatus =
  'off' | 'tracking' | 'fleet-gone' | 'not-boss' | 'unreachable' | 'no-access';

export type FleetOutcome =
  | { kind: 'members'; fleetId: number; members: FleetReading[] }
  | { kind: 'fleet-gone' }
  | { kind: 'not-boss' }
  | { kind: 'no-access' }
  | { kind: 'unreachable' };

export interface FleetRefusal {
  of: 'publish' | 'attendance';
  reason: string;
  header: FleetOpHeader<FleetAudienceKind>;
  lastReadAt: number | null;
}

export interface FleetOp extends FleetOpHeader<FleetAudienceKind> {
  id: string;
  characterId: number;
  creatorName: string;
  bossName: string;
  trackStatus: FleetTrackStatus;
  goneReads?: number;
  reopenedAt?: number;
  refusal?: FleetRefusal;
  attendance: Attendance;
  signUps: FleetSignUp[];
  waiting: FleetWaiter[];
  payouts?: FleetOpPayout[];
  claims?: LossClaim[];
}

export interface FleetOpPayoutShare {
  characterId: number;
  pilotName: string;
  isk: number;
  paid: boolean;
}

export interface FleetOpPayout {
  id: string;
  name: string;
  communityId: string | null;
  createdAt: number;
  totalIsk: number;
  shares: FleetOpPayoutShare[];
}

export type FleetOpState = 'planned' | 'live' | 'done';
