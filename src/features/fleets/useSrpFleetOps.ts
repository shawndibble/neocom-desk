import { useCallback, useState } from 'react';
import { attendedBy, lossOp, pilotOps, type LossOp } from '@/engine/fleets/lossOp';
import { DAY_MS } from '@/lib/age';
import { useTimeZone } from '@/lib/timeFormat';
import { formatCalendarTimestamp } from '@/lib/timestamp';
import { useFleetOps } from './fleetStore';

export interface SrpOpChoice {
  id: string;
  name: string;
  label: string;
}

export function useSrpOpChoices(characterId: number, windowDays: number): SrpOpChoice[] {
  const ops = useFleetOps();
  const zone = useTimeZone();
  const [now] = useState(() => Date.now());
  return pilotOps(ops ?? [], characterId, now - windowDays * DAY_MS, now).map((op) => ({
    id: op.id,
    name: op.name,
    label: `${op.name} · ${formatCalendarTimestamp(new Date(op.startsAt), zone)}`,
  }));
}

export type TrackedLoss = LossOp | 'untracked' | null;

export function useTrackedLoss(): (claim: {
  characterId: number;
  killedAt: number;
}) => TrackedLoss {
  const ops = useFleetOps();
  return useCallback(
    (claim) => {
      if (!ops || !attendedBy(ops)) return null;
      return lossOp(ops, claim.characterId, claim.killedAt) ?? 'untracked';
    },
    [ops]
  );
}
