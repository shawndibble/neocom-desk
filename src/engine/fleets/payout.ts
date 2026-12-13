import { MINUTE_MS } from '../../lib/age';
import { MAX_SHARE_WEIGHT } from '../communities/fleetPayouts';
import { pilotMs } from './attendance';
import type { FleetOp } from './types';

export interface FleetPayoutPilot {
  characterId: number;
  minutes: number;
  weight: number;
}

export function payoutPilots(op: FleetOp): FleetPayoutPilot[] {
  const pilots = op.attendance.pilots
    .map((pilot) => ({
      characterId: pilot.characterId,
      minutes: Math.round(pilotMs(pilot) / MINUTE_MS),
    }))
    .sort((a, b) => b.minutes - a.minutes);
  const scale = Math.min(1, MAX_SHARE_WEIGHT / (pilots[0]?.minutes || 1));
  return pilots.map((pilot) => ({
    ...pilot,
    weight: Math.max(1, Math.round(pilot.minutes * scale)),
  }));
}
