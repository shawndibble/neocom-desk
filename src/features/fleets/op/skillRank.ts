import type { FleetPilotShip } from '@/engine/fleets/types';

export const skillRank = (pilot: FleetPilotShip) =>
  pilot.skills === null ? -1 : pilot.skills.missing.length === 0 ? 1 : 0;
