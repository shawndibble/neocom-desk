import type { FleetOpStartingFire } from '@/engine/fleets/fleetAlert';
import { fired, type DomainCopy, type NoNames } from './shared';

export const fleetOpStartingCopy: DomainCopy<FleetOpStartingFire, NoNames> = {
  poll: (fire, character) => ({
    title: fired('fleetOpStarting', 'title'),
    body: fired('fleetOpStarting', 'body', { character, op: fire.title }),
  }),
};
