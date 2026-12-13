import { db } from '@/db';

export const FLEET_PAYOUTS_SEEN_KEY = 'fleetHasPayouts';

export async function noteFleetPayouts(): Promise<void> {
  await db.settings.put({ key: FLEET_PAYOUTS_SEEN_KEY, value: true });
}
