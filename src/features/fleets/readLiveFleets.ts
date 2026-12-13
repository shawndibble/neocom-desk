import { db } from '@/db';
import { opState } from '@/engine/fleets/ops';
import { recordOutcome } from './fleetStore';
import { readFleet } from './readFleet';

export async function readLiveFleets(): Promise<void> {
  const live = (await db.fleetOps.toArray()).filter(
    (op) => opState(op) === 'live' && op.trackStatus !== 'off'
  );
  for (const op of live) {
    await recordOutcome(op.id, await readFleet(op.bossId, op.fleetId), Date.now());
  }
}
