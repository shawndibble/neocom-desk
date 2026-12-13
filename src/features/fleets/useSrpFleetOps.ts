import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCharacters } from '@/features/character/useCharacters';
import {
  attendedBy,
  claimOpFlag,
  lossOp,
  pilotOps,
  type ClaimOpFlag,
  type LossOp,
} from '@/engine/fleets/lossOp';
import { DAY_MS } from '@/lib/age';
import { useTimeZone } from '@/lib/timeFormat';
import { useFleetOps } from './fleetStore';
import { formatOpStart } from './opText';

export interface SrpOpChoice {
  id: string;
  name: string;
  label: string;
}

export function useSrpOpChoices(characterId: number, windowDays: number): SrpOpChoice[] {
  const { t } = useTranslation();
  const ops = useFleetOps();
  const zone = useTimeZone();
  const [now] = useState(() => Date.now());
  return pilotOps(ops ?? [], characterId, now - windowDays * DAY_MS, now).map((op) => ({
    id: op.id,
    name: op.name,
    label: `${op.name} · ${formatOpStart(op.startsAt, zone, t)}`,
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

export function useClaimOpFlag(): (claim: Parameters<typeof claimOpFlag>[1]) => ClaimOpFlag {
  const ops = useFleetOps();
  const characters = useCharacters();
  return useCallback(
    (claim) => claimOpFlag(ops ?? [], claim, new Set(characters.map((entry) => entry.characterId))),
    [ops, characters]
  );
}
