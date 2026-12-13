import { useEffect } from 'react';
import { ignoreIdbTeardown } from '@/db/teardown';
import { FLEET_READ_INTERVAL_MS } from '@/engine/fleets/attendance';
import { joinTabElection } from '@/lib/tabLeader';
import { isOnline } from '@/stores/network';
import { pruneOldOps } from './fleetStore';
import { refreshFleets } from './fleetSync';
import { readLiveFleets } from './readLiveFleets';

export function FleetTracker() {
  useEffect(() => {
    let reading = false;
    const seat = joinTabElection('fleet', () => void poll());

    async function poll() {
      if (reading || !isOnline() || !seat.isLeader()) return;
      reading = true;
      try {
        await ignoreIdbTeardown(readLiveFleets());
        void ignoreIdbTeardown(refreshFleets());
      } finally {
        reading = false;
      }
    }

    void ignoreIdbTeardown(pruneOldOps(Date.now()));
    void poll();
    const interval = setInterval(() => void poll(), FLEET_READ_INTERVAL_MS);
    return () => {
      seat.leave();
      clearInterval(interval);
    };
  }, []);

  return null;
}
