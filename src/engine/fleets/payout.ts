import { MINUTE_MS } from '../../lib/age';
import { MAX_SHARE_WEIGHT, type FleetShare } from '../communities/fleetPayouts';
import { linkWindow, type LinkWindow } from '../communities/fleetShareWallet';
import { pilotMs } from './attendance';
import type { FleetOp, FleetOpPayout } from './types';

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

export function walletShares(
  payout: FleetOpPayout
): Pick<FleetShare, 'id' | 'characterId' | 'isk' | 'paid'>[] {
  return payout.shares.map(({ characterId, isk, paid }) => ({
    id: String(characterId),
    characterId,
    isk,
    paid,
  }));
}

export function localLinkWindow(
  ops: readonly FleetOp[],
  op: FleetOp,
  payout: FleetOpPayout
): LinkWindow {
  const windowed = (creatorId: number, entry: FleetOpPayout) => ({
    id: entry.id,
    ownerUid: String(creatorId),
    createdAt: entry.createdAt,
    expiresAt: Infinity,
  });
  return linkWindow(
    windowed(op.characterId, payout),
    ops.flatMap((other) =>
      (other.payouts ?? [])
        .filter((entry) => entry.communityId === null)
        .map((entry) => windowed(other.characterId, entry))
    )
  );
}

export function markPaid(
  payouts: readonly FleetOpPayout[],
  payoutId: string,
  characterIds: readonly number[] | null,
  paid: boolean
): FleetOpPayout[] {
  return payouts.map((payout) =>
    payout.id === payoutId
      ? {
          ...payout,
          shares: payout.shares.map((share) =>
            characterIds === null || characterIds.includes(share.characterId)
              ? { ...share, paid }
              : share
          ),
        }
      : payout
  );
}
