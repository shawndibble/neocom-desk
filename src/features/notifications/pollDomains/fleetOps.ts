import {
  fleetAlertEntries,
  type FleetAlertEntry,
  type FleetAlertSnapshot,
  type FleetOpStartingFire,
} from '@/engine/fleets/fleetAlert';
import { db } from '@/db';
import { SNAPSHOT_SOURCES } from '../eventEntries';
import { is, shapeGuard } from '../snapshotShape';
import { defineDomain } from './defineDomain';

const isFleetAlertEntry = shapeGuard<FleetAlertEntry>({
  opId: is.string,
  title: is.string,
  startsAt: is.number,
});

export const fleetOpsDomain = defineDomain<
  FleetAlertEntry,
  FleetAlertSnapshot,
  FleetOpStartingFire
>({
  source: SNAPSHOT_SOURCES.fleetOps,
  stateKey: 'notifications.pollerState.fleetOps',
  entriesKey: 'entries',
  isEntry: isFleetAlertEntry,
  load: async (characterId) => fleetAlertEntries(await db.fleetOps.toArray(), characterId),
  toSnapshot: (entries, nowMs) => ({ entries: [...entries], nowMs }),
});
