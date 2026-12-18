import type { FleetOp } from '@/engine/fleets/types';
import { postShortLink } from '@/features/survey/shortStartLink';
import { opLinkFor } from './opText';

const made = new Map<string, Promise<string>>();

export function resetShortOpLinks(): void {
  made.clear();
}

export function shortOpLink(op: Pick<FleetOp, 'id' | 'audience'>): Promise<string> {
  const fallback = opLinkFor(op);
  if (op.audience.kind !== 'link') return Promise.resolve(fallback);
  const held = made.get(op.id);
  if (held) return held;
  const asked = postShortLink({ fleetOp: op.id }).catch(() => {
    made.delete(op.id);
    return fallback;
  });
  made.set(op.id, asked);
  return asked;
}
