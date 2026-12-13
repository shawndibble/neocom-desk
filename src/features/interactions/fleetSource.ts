import { pilotMs } from '@/engine/fleets/attendance';
import type { FleetOp } from '@/engine/fleets/types';
import type { Interaction } from '@/engine/interactions/interactions';
import { loadTypeNames } from '@/features/character/typeNames';
import { db } from '@/db';
import { MINUTE_MS } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import type { PersonalSource } from './sourceTypes';

const minutes = (ms: number) => Math.round(ms / MINUTE_MS);

export function fleetInteractions(
  ops: readonly FleetOp[],
  otherId: number,
  otherName: string,
  characterIds: readonly number[],
  hullNames: ReadonlyMap<number, string>,
  t: Translate
): Interaction[] {
  return ops.flatMap((op) => {
    const other = op.attendance.pilots.find((p) => p.characterId === otherId);
    const mine = op.attendance.pilots.find(
      (p) => p.characterId !== otherId && characterIds.includes(p.characterId)
    );
    if (!other || !mine) return [];
    const hull = other.spans.at(-1)!.shipTypeId;
    return [
      {
        id: `fleet-${op.id}`,
        kind: 'fleet' as const,
        at: op.startedAt ?? op.startsAt,
        type: 'interactions.type.flewTogether',
        tone: 'accent' as const,
        title: op.name,
        detail: t('interactions.fleet.detail', {
          name: otherName,
          theirs: minutes(pilotMs(other)),
          hull: hullNames.get(hull) ?? String(hull),
          yours: minutes(pilotMs(mine)),
        }),
        characterId: mine.characterId,
        to: `/fleets/${op.id}`,
      },
    ];
  });
}

export const fleetSource: PersonalSource = async ({ characterIds, otherId, otherName, t }) => {
  const ops = (await db.fleetOps.toArray()).filter((op) =>
    op.attendance.pilots.some((p) => p.characterId === otherId)
  );
  if (ops.length === 0) return [];
  const hulls = ops.flatMap((op) =>
    op.attendance.pilots.flatMap((p) => p.spans.map((s) => s.shipTypeId))
  );
  const names = await loadTypeNames([...new Set(hulls)]);
  return fleetInteractions(ops, otherId, otherName, characterIds, names, t);
};
