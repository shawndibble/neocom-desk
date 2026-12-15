import type { FleetOp } from '@/engine/fleets/types';
import type { FleetOpDraft } from './fleetStore';

export function draftOfOp(op: FleetOp): Partial<FleetOpDraft> {
  const { name, type, audience, formUp, briefing, fits, takesSignUps, hasWaitlist, pilotLimit } =
    op;
  return {
    name,
    type,
    audience,
    formUp,
    briefing,
    fits,
    takesSignUps,
    hasWaitlist,
    pilotLimit,
  };
}
