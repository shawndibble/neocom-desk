import type { MiningTaxAssignmentRecord, PayeeRecord } from '@/db';
import { paymentLinkKey, type PayeePaymentLink } from '@/engine/miningTax/payeeRunningAccount';
import { isCorpPayeeId } from './corpBook/corpRows';
import { allMembers, type DisplayRow } from './groupRows';
import type { MadePayment } from './paymentLinks';
import { groupPayees } from './payeeGroups';

export interface OrphanEvidence {
  assignments: readonly MiningTaxAssignmentRecord[];
  payees: readonly PayeeRecord[];
  links: readonly PayeePaymentLink[];
  payments: readonly Pick<MadePayment, 'key' | 'counterpartyId'>[];
}

export type OrphanTarget =
  | { kind: 'payee'; entityId: number; payees: PayeeRecord[] }
  | { kind: 'needs-payee'; entityId: number }
  | { kind: 'unmatched' };

export interface OrphanGroup {
  payeeId: string;
  assignments: MiningTaxAssignmentRecord[];
  target: OrphanTarget;
  via: 'entity' | 'payments' | null;
  taxPct: number | null;
}

const only = <T>(values: Iterable<T>): T | undefined => {
  const set = new Set(values);
  return set.size === 1 ? [...set][0] : undefined;
};

function paymentKeysOf(
  payeeId: string,
  rows: readonly MiningTaxAssignmentRecord[],
  links: readonly PayeePaymentLink[]
): string[] {
  const keys: string[] = [];
  for (const l of links) {
    if (l.payeeId !== payeeId) continue;
    if (l.kind === 'journal' || l.kind === 'contract') keys.push(paymentLinkKey(l));
    for (const ref of l.refs ?? []) keys.push(paymentLinkKey(ref));
  }
  for (const a of rows) {
    for (const l of a.payment?.journalLinks ?? []) keys.push(`journal:${l.refId}`);
    for (const l of a.payment?.contractLinks ?? []) keys.push(`contract:${l.refId}`);
  }
  return keys;
}

function recipientOf(
  payeeId: string,
  rows: readonly MiningTaxAssignmentRecord[],
  evidence: OrphanEvidence
): { entityId: number; via: 'entity' | 'payments' } | null {
  const stamped = rows.flatMap((a) => (a.payeeEntityId === undefined ? [] : [a.payeeEntityId]));
  if (stamped.length > 0) {
    const entityId = only(stamped);
    return entityId === undefined ? null : { entityId, via: 'entity' };
  }
  const recipients = new Map(evidence.payments.map((p) => [p.key, p.counterpartyId]));
  const found = paymentKeysOf(payeeId, rows, evidence.links)
    .map((key) => recipients.get(key))
    .filter((id): id is number => id !== undefined);
  const entityId = only(found);
  return entityId === undefined ? null : { entityId, via: 'payments' };
}

function targetFor(entityId: number, payees: readonly PayeeRecord[]): OrphanTarget {
  const linked = payees.filter((p) => p.entityId === entityId);
  if (linked.length === 0) return { kind: 'needs-payee', entityId };
  const groups = groupPayees(linked).sort(
    (a, b) =>
      Number(a.primary.archivedAt !== undefined) - Number(b.primary.archivedAt !== undefined)
  );
  return { kind: 'payee', entityId, payees: groups.flatMap((g) => g.members) };
}

export function findOrphanGroups(evidence: OrphanEvidence): OrphanGroup[] {
  const known = new Set(evidence.payees.map((p) => p.id));
  const byPayee = new Map<string, MiningTaxAssignmentRecord[]>();
  for (const a of evidence.assignments) {
    const id = a.payeeId;
    if (id === undefined || known.has(id) || isCorpPayeeId(id)) continue;
    byPayee.set(id, [...(byPayee.get(id) ?? []), a]);
  }
  return [...byPayee.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([payeeId, assignments]) => {
      const recipient = recipientOf(payeeId, assignments, evidence);
      return {
        payeeId,
        assignments,
        target: recipient ? targetFor(recipient.entityId, evidence.payees) : { kind: 'unmatched' },
        via: recipient?.via ?? null,
        taxPct: only(assignments.map((a) => a.taxPct)) ?? null,
      };
    });
}

export function payeeForCharacter(
  candidates: readonly PayeeRecord[],
  characterId: number
): PayeeRecord {
  return candidates.find((p) => p.characterId === characterId) ?? candidates[0]!;
}

export interface AutoReconnectRules {
  declined: ReadonlySet<string>;
  isBookOwned: (payeeId: string) => boolean;
}

export function autoReconnects(
  groups: readonly OrphanGroup[],
  { declined, isBookOwned }: AutoReconnectRules
): OrphanGroup[] {
  return groups.filter(
    (g) =>
      g.target.kind === 'payee' &&
      !declined.has(g.payeeId) &&
      !g.target.payees.some((p) => isBookOwned(p.id))
  );
}

export function ownerOf(group: Pick<OrphanGroup, 'assignments'>): number {
  const counts = new Map<number, number>();
  for (const a of group.assignments)
    counts.set(a.characterId, (counts.get(a.characterId) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0];
}

export function isOrphanedRow(dr: DisplayRow, known: ReadonlySet<string>): boolean {
  return allMembers(dr).some(
    ({ assignment: { payeeId } }) =>
      payeeId !== undefined && !known.has(payeeId) && !isCorpPayeeId(payeeId)
  );
}
