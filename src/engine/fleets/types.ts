import type { LossClaim, ReimbursementTerms } from '../../../functions/src/fleetReimbursement';
import type { Attendance, FleetReading } from './attendance';

export const FLEET_CAP = 256;

export type FleetAudienceKind = 'private' | 'community' | 'corp' | 'alliance' | 'link';
export type FleetOpType = 'combat' | 'mining' | 'hauling' | 'other';

export const FLEET_ROLES = {
  combat: ['dps', 'logistics', 'boosts', 'tackle', 'scout'],
  mining: ['miner', 'boosts', 'hauler', 'defence'],
  hauling: ['hauler', 'scout', 'defence'],
  other: ['dps', 'logistics', 'boosts', 'tackle', 'scout', 'miner', 'hauler', 'defence'],
} as const satisfies Record<FleetOpType, readonly string[]>;

export type FleetRole = (typeof FLEET_ROLES)[FleetOpType][number];

export interface FleetAudience {
  kind: FleetAudienceKind;
  id: string | null;
  name: string;
}

export interface FleetFit {
  id: string;
  name: string;
  shipTypeId: number;
  role: FleetRole;
  wanted: number | null;
  eft: string;
}

export interface FleetSkillReport {
  missing: { skillTypeId: number; level: number }[];
  canFlyFitIds: string[];
}

export interface FleetPilotShip {
  characterId: number;
  name: string;
  role: FleetRole;
  shipTypeId: number;
  fitId: string | null;
  eft: string | null;
  skills: FleetSkillReport | null;
  at: number;
}

export interface FleetSignUp extends FleetPilotShip {
  answer: 'coming' | 'maybe';
}

export type FleetWaiter = FleetPilotShip;

export type FleetTrackStatus =
  'off' | 'tracking' | 'fleet-gone' | 'not-boss' | 'unreachable' | 'no-access';

export type FleetOutcome =
  | { kind: 'members'; fleetId: number; members: FleetReading[] }
  | { kind: 'fleet-gone' }
  | { kind: 'not-boss' }
  | { kind: 'no-access' }
  | { kind: 'unreachable' };

export interface FleetOp {
  id: string;
  characterId: number;
  creatorName: string;
  bossId: number;
  bossName: string;
  name: string;
  type: FleetOpType;
  audience: FleetAudience;
  startsAt: number;
  formUp: string;
  briefing: string;
  calendarEventId: number | null;
  fits: FleetFit[];
  takesSignUps: boolean;
  hasWaitlist: boolean;
  pilotLimit: number;
  fleetId: number | null;
  startedAt: number | null;
  endedAt: number | null;
  cancelledAt: number | null;
  trackStatus: FleetTrackStatus;
  goneReads?: number;
  attendance: Attendance;
  signUps: FleetSignUp[];
  waiting: FleetWaiter[];
  payouts?: FleetOpPayout[];
  reimbursement?: ReimbursementTerms | null;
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

export type FleetOpState = 'planned' | 'live' | 'done' | 'cancelled';
