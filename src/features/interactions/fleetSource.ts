import { pilotMs } from '@/engine/fleets/attendance';
import type { FleetOp } from '@/engine/fleets/types';
import type { Interaction } from '@/engine/interactions/interactions';
import { loadTypeNames } from '@/features/character/typeNames';
import { db } from '@/db';
import { MINUTE_MS } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import type { CorpSource, PersonalSource } from './sourceTypes';

const minutes = (ms: number) => Math.round(ms / MINUTE_MS);

export function fleetInteractions(
  ops: readonly FleetOp[],
  otherId: number,
  otherName: string,
  characterIds: readonly number[],
  hullNames: ReadonlyMap<number, string>,
  t: Translate,
  withoutMe = false
): Interaction[] {
  return ops.flatMap((op) => {
    const other = op.attendance.pilots.find((p) => p.characterId === otherId);
    const mine = op.attendance.pilots.find(
      (p) => p.characterId !== otherId && characterIds.includes(p.characterId)
    );
    if (!other || (!mine && !withoutMe)) return [];
    const hull = other.spans.at(-1)!.shipTypeId;
    const theirs = {
      name: otherName,
      theirs: minutes(pilotMs(other)),
      hull: hullNames.get(hull) ?? String(hull),
    };
    return [
      {
        id: `fleet-${op.id}`,
        kind: 'fleet' as const,
        at: op.startedAt ?? op.startsAt,
        type: 'interactions.type.flewTogether',
        tone: 'accent' as const,
        title: op.name,
        detail: mine
          ? t('interactions.fleet.detail', { ...theirs, yours: minutes(pilotMs(mine)) })
          : t('interactions.fleet.theirs', theirs),
        characterId: mine?.characterId,
        to: `/fleets/${op.id}`,
      },
    ];
  });
}

async function seenWith(otherId: number) {
  const ops = (await db.fleetOps.toArray()).filter((op) =>
    op.attendance.pilots.some((p) => p.characterId === otherId)
  );
  const hulls = ops.flatMap((op) =>
    op.attendance.pilots.flatMap((p) => p.spans.map((s) => s.shipTypeId))
  );
  const names = ops.length === 0 ? new Map() : await loadTypeNames([...new Set(hulls)]);
  return { ops, names };
}

export const fleetSource: PersonalSource = async ({ characterIds, otherId, otherName, t }) => {
  const { ops, names } = await seenWith(otherId);
  return fleetInteractions(ops, otherId, otherName, characterIds, names, t);
};

export const corpFleetSource: CorpSource = async (q) => {
  const { ops, names } = await seenWith(q.otherId);
  const corpOps = ops.filter(
    ({ audience }) => audience.kind === 'corp' && audience.id === String(q.corporationId)
  );
  return fleetInteractions(corpOps, q.otherId, q.otherName, q.characterIds, names, q.t, true);
};
