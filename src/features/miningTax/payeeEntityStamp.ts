import { db, type MiningTaxAssignmentRecord, type PayeeRecord } from '@/db';
import { scheduleSync } from '@/sync';

export function withPayeeEntity(
  assignment: MiningTaxAssignmentRecord,
  payee: Pick<PayeeRecord, 'entityId'>
): MiningTaxAssignmentRecord {
  const next: MiningTaxAssignmentRecord = { ...assignment };
  if (payee.entityId === undefined) delete next.payeeEntityId;
  else next.payeeEntityId = payee.entityId;
  return next;
}

export function restampedAssignments(
  assignments: readonly MiningTaxAssignmentRecord[],
  payees: readonly PayeeRecord[],
  now: number
): MiningTaxAssignmentRecord[] {
  const byId = new Map(payees.map((p) => [p.id, p]));
  return assignments.flatMap((a) => {
    const payee = a.payeeId === undefined ? undefined : byId.get(a.payeeId);
    if (!payee || payee.entityId === a.payeeEntityId) return [];
    return [{ ...withPayeeEntity(a, payee), updatedAt: now }];
  });
}

export async function stampPayeeEntities(payeeId?: string): Promise<void> {
  const touched = await db.transaction('rw', db.miningTaxAssignments, db.payees, async () => {
    const assignments =
      payeeId === undefined
        ? await db.miningTaxAssignments.toArray()
        : await db.miningTaxAssignments.filter((a) => a.payeeId === payeeId).toArray();
    const stamped = restampedAssignments(assignments, await db.payees.toArray(), Date.now());
    await db.miningTaxAssignments.bulkPut(stamped);
    return new Set(stamped.map((a) => a.characterId));
  });
  for (const characterId of touched)
    scheduleSync(characterId, { collections: ['miningTaxAssignments'] });
}
