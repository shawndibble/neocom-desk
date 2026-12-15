import { db } from '@/db';
import { opState } from '@/engine/fleets/ops';
import { recordOutcome } from './fleetStore';
import { readFleet } from './readFleet';

export async function readLiveFleets(): Promise<void> {
  const mine = new Set((await db.characters.toArray()).map((c) => c.characterId));
  const live = (await db.fleetOps.toArray()).filter(
    (op) => opState(op) === 'live' && op.trackStatus !== 'off' && mine.has(op.bossId)
  );
  for (const op of live) {
    await recordOutcome(op.id, await readFleet(op.bossId, op.fleetId), Date.now());
  }
}
