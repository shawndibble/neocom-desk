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
  taxPct: number | null;
}

const only = <T>(values: Iterable<T>): T | undefined => {
  const set = new Set(values);
  return set.size === 1 ? [...set][0] : undefined;
};

function linkPaymentKeys(l: PayeePaymentLink): string[] {
  return [
    ...(l.kind === 'journal' || l.kind === 'contract' ? [paymentLinkKey(l)] : []),
    ...(l.refs ?? []).map(paymentLinkKey),
  ];
}

export type PaymentRecipients = ReadonlyMap<string, number>;

export function paymentRecipients(
  payments: readonly Pick<MadePayment, 'key' | 'counterpartyId'>[]
): PaymentRecipients {
  return new Map(
    payments.flatMap((p) => (p.counterpartyId === undefined ? [] : [[p.key, p.counterpartyId]]))
  );
}

export function linkRecipient(
  link: PayeePaymentLink,
  recipients: PaymentRecipients
): number | undefined {
  return only(linkPaymentKeys(link).flatMap((key) => recipients.get(key) ?? []));
}

function paymentKeysOf(
  payeeId: string,
  rows: readonly MiningTaxAssignmentRecord[],
  links: readonly PayeePaymentLink[]
): string[] {
  const keys = links.filter((l) => l.payeeId === payeeId).flatMap(linkPaymentKeys);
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
): number | undefined {
  const stamped = rows.flatMap((a) => (a.payeeEntityId === undefined ? [] : [a.payeeEntityId]));
  if (stamped.length > 0) return only(stamped);
  const recipients = paymentRecipients(evidence.payments);
  return only(
    paymentKeysOf(payeeId, rows, evidence.links).flatMap((key) => recipients.get(key) ?? [])
  );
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

const isDeletedPayeeId = (
  payeeId: string | undefined,
  known: ReadonlySet<string>
): payeeId is string => payeeId !== undefined && !known.has(payeeId) && !isCorpPayeeId(payeeId);

export function findOrphanGroups(
  evidence: OrphanEvidence,
  known: ReadonlySet<string> = new Set(evidence.payees.map((p) => p.id))
): OrphanGroup[] {
  const byPayee = new Map<string, MiningTaxAssignmentRecord[]>();
  for (const a of evidence.assignments) {
    const id = a.payeeId;
    if (!isDeletedPayeeId(id, known)) continue;
    byPayee.set(id, [...(byPayee.get(id) ?? []), a]);
  }
  return [...byPayee.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([payeeId, assignments]) => {
      const recipient = recipientOf(payeeId, assignments, evidence);
      return {
        payeeId,
        assignments,
        target:
          recipient === undefined ? { kind: 'unmatched' } : targetFor(recipient, evidence.payees),
        taxPct: only(assignments.map((a) => a.taxPct)) ?? null,
      };
    });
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
  return allMembers(dr).some(({ assignment }) => isDeletedPayeeId(assignment.payeeId, known));
}

export function byDate(
  assignments: readonly MiningTaxAssignmentRecord[]
): MiningTaxAssignmentRecord[] {
  return [...assignments].sort(
    (a, b) => a.date.localeCompare(b.date) || a.characterId - b.characterId
  );
}
