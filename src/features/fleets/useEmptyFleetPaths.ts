import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { fleetStats } from '@/engine/fleets/stats';
import { FLEET_PAYOUTS_SEEN_KEY } from './fleetPayoutsSeen';

export const FLEET_STATS_PATH = '/fleets/stats';
export const FLEET_PAYOUTS_PATH = '/fleets/payouts';

const BOTH: readonly string[] = [FLEET_STATS_PATH, FLEET_PAYOUTS_PATH];

export function useEmptyFleetPaths(): readonly string[] {
  return (
    useLiveQuery(async () => {
      const [ops, payouts] = await Promise.all([
        db.fleetOps.toArray(),
        db.settings.get(FLEET_PAYOUTS_SEEN_KEY),
      ]);
      const stats = fleetStats(ops, Date.now());
      const hasStats = stats.regulars.length + stats.goneQuiet.length + stats.bosses.length > 0;
      return [
        ...(hasStats ? [] : [FLEET_STATS_PATH]),
        ...(payouts?.value === true || ops.some((op) => op.payouts?.length)
          ? []
          : [FLEET_PAYOUTS_PATH]),
      ];
    }) ?? BOTH
  );
}
