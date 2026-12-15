import { useCallback } from 'react';
import type { LossClaim } from '@/engine/fleets/reimbursement';
import type { FleetFit } from '@/engine/fleets/types';
import { matchDoctrine } from '@/engine/srpDoctrine';
import {
  basesOfFromLookup,
  doctrineFitFromEft,
  doctrineFitFromFitting,
} from '@/engine/srpDoctrineFit';
import { loadMutaplasmidLookup } from '@/features/abyssal/mutaplasmidData';
import type { DoctrineCheckRecord } from '@/features/corp/srpTypes';
import { loadItemNameMap } from '@/features/skills/typeCatalog';
import { loadKillmailFit } from '@/features/travel/pilotKillmailFit';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadFittingSlots } from '@/sde/loadSde';

export interface ClaimDoctrine {
  check: DoctrineCheckRecord | undefined;
  onDoctrine: boolean | null;
  failed: boolean;
}

async function checkKill(
  claim: LossClaim,
  fits: readonly FleetFit[]
): Promise<DoctrineCheckRecord> {
  const [kill, typeByName, slots, mutaplasmids] = await Promise.all([
    loadKillmailFit({ killmailId: claim.killmailId, hash: claim.killmailHash }),
    loadItemNameMap(),
    loadFittingSlots(),
    loadMutaplasmidLookup().catch(() => undefined),
  ]);
  if (!kill.ok || !kill.fitting) throw new Error('unreadable killmail');
  const doctrines = fits.flatMap((fit) => {
    const loaded = doctrineFitFromEft(fit.eft, typeByName, slots, mutaplasmids);
    return loaded.ok ? [{ id: fit.id, fit: loaded.fit }] : [];
  });
  const check = matchDoctrine(
    doctrineFitFromFitting(kill.fitting),
    doctrines,
    mutaplasmids && basesOfFromLookup(mutaplasmids)
  );
  const doctrineName = fits.find((fit) => fit.id === check.doctrineId)?.name;
  return doctrineName ? { ...check, doctrineName } : check;
}

export function useClaimDoctrine(
  fits: readonly FleetFit[],
  claim: LossClaim,
  wanted: boolean
): ClaimDoctrine {
  const ofHull = fits.filter((fit) => fit.shipTypeId === claim.shipTypeId);
  const key = ofHull.map((fit) => `${fit.id}:${fit.eft}`).join('\n');
  const load = useCallback(
    () => checkKill(claim, ofHull),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [claim.killmailId, key]
  );
  const read = useKeyedLoad(
    wanted && ofHull.length > 0 ? `${claim.killmailId}\n${key}` : null,
    load
  );
  if (ofHull.length === 0) return { check: undefined, onDoctrine: false, failed: false };
  const check = read.data;
  return {
    check,
    onDoctrine: check ? check.status === 'matched' : null,
    failed: read.status === 'failed',
  };
}
