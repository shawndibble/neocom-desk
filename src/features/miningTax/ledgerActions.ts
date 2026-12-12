import {
  db,
  type MiningTaxAssignmentRecord,
  type MiningTaxOreLine,
  type MiningTaxPaymentLinkRecord,
  type PayeeRecord,
} from '@/db';
import type { PayeePaymentLink } from '@/engine/miningTax/payeeRunningAccount';
import {
  closedDayRecordChangeId,
  type AssignmentFix,
  type ClosedDayPlan,
} from '@/engine/corpTaxBook/closedDayFix';
import {
  assignmentRecordChange,
  sameTerms,
  type AssignmentChange,
  type AssignmentChangeReason,
  type AssignmentRecordChange,
  type AssignmentTerms,
} from '@/engine/miningTax/recordChanges';
import { addLines, priceMap, sameLines } from '@/engine/miningTax/oreLines';
import { computeAssignmentValue } from '@/engine/miningTax/valuation';
import { scheduleSync } from '@/sync';
import { removeTombstones, tombstoneKey } from '@/sync/localBookkeeping';
import { MINING_TAX_ASSIGNMENTS } from '@/sync/syncedCollections';
import {
  AlreadyAssignedError,
  createAssignment,
  createAssignmentWithHandover,
  deleteAssignments,
  dismissEntries,
  joinAssignments,
  moveAssignmentsToPayee,
  planNeedsReviewResolution,
  loadReleasePrices,
  releaseOreFromAssignment,
  type ReleasePrices,
  splitAssignment,
  uncombineAssignments,
  updateCombinedAssignments,
  type AssignInput,
  type DismissInput,
  type JoinMemberInput,
  type SplitInput,
  type SplitPrices,
  type UpdateCombinedInput,
} from './assignments';
import { recordDefaultOptOuts } from './defaultOptOuts';
import type { GroupMember } from './groupRows';
import { groupPayees, payeeForCharacter } from './payeeGroups';
import { removePayeeRecord } from './payees';
import { linkRecipient, paymentRecipients } from './orphanedPayees';
import type { MadePayment } from './paymentLinks';
import {
  linksReady,
  loadPayeeRunningAccounts,
  removeLinks,
  removePaymentLinks,
  restoreLinks,
  savePaymentLink,
} from './paymentLinkStore';
import type { SessionContinuation } from './sessionContinuation';
import { putAssignments } from './storedAssignments';
import { saveRecordChanges } from './recordChangeStore';
import { withOreFormMarker } from './oreForm';

export type {
  AssignInput,
  CombinedMemberValues,
  DismissInput,
  JoinMemberInput,
  SplitCollector,
  SplitInput,
  SplitPrices,
  UpdateCombinedInput,
} from './assignments';

export type LedgerFailureReason = 'already-assigned' | 'save-failed';

export interface LedgerActionFailure {
  ok: false;
  reason: LedgerFailureReason;
  cause: unknown;
}

export type LedgerActionResult<T = void> = { ok: true; value: T } | LedgerActionFailure;

function failure(cause: unknown): LedgerActionFailure {
  return {
    ok: false,
    reason: cause instanceof AlreadyAssignedError ? 'already-assigned' : 'save-failed',
    cause,
  };
}

async function commit<T>(
  characterIds: Iterable<number> | ((value: T) => Iterable<number>),
  write: () => Promise<T>
): Promise<LedgerActionResult<T>> {
  let value: T;
  try {
    value = await db.transaction(
      'rw',
      [db.miningTaxAssignments, db.payees, db.settings, db.miningTaxRecordChanges],
      write
    );
  } catch (cause) {
    return failure(cause);
  }
  const touched = typeof characterIds === 'function' ? characterIds(value) : characterIds;
  for (const characterId of new Set(touched))
    scheduleSync(characterId, { collections: ['miningTaxAssignments', 'payees'] });
  return { ok: true, value };
}

const charactersOf = (records: readonly { characterId: number }[]) =>
  records.map((r) => r.characterId);

async function paidReader(): Promise<(a: MiningTaxAssignmentRecord) => boolean> {
  const tracked = (await db.characters.toCollection().primaryKeys()) as number[];
  if (!(await linksReady(tracked))) return () => true;
  const accounts = await loadPayeeRunningAccounts();
  return (a) => accounts.isPaid(a);
}

type NewAssignment = Omit<AssignInput, 'isPaid'> & Partial<Pick<AssignInput, 'isPaid'>>;

export async function assign(
  input: NewAssignment,
  ...also: NewAssignment[]
): Promise<LedgerActionResult<MiningTaxAssignmentRecord>> {
  let reader: AssignInput['isPaid'];
  try {
    reader = input.isPaid ?? (await paidReader());
  } catch (cause) {
    return failure(cause);
  }
  return commit(charactersOf([input, ...also]), async () => {
    const record = await createAssignment({ ...input, isPaid: reader });
    for (const next of also) await createAssignment({ ...next, isPaid: next.isPaid ?? reader });
    return record;
  });
}

export async function combine(
  members: readonly JoinMemberInput[],
  payeeId: string,
  taxPct: number,
  pricesOn: (date: string) => ReadonlyMap<number, number>
): Promise<LedgerActionResult<MiningTaxAssignmentRecord[]>> {
  let isPaid: (a: MiningTaxAssignmentRecord) => boolean;
  try {
    isPaid = await paidReader();
  } catch (cause) {
    return failure(cause);
  }
  return commit(charactersOf(members), () =>
    joinAssignments(members, payeeId, taxPct, pricesOn, isPaid)
  );
}

export interface ContinueReceipt {
  characterId: number;
  createdId: string;
  previousId: string;
  previousWasCombined: boolean;
}

export async function continueSession(
  continuation: SessionContinuation,
  pricesOn: (date: string) => ReadonlyMap<number, number>
): Promise<LedgerActionResult<ContinueReceipt>> {
  const { previous, next, payeeId } = continuation;
  const result = await combine(
    [
      {
        characterId: previous.characterId,
        date: previous.date,
        solarSystemId: previous.solarSystemId,
        assignment: previous,
      },
      {
        characterId: next.row.characterId,
        date: next.row.entry.date,
        solarSystemId: next.row.entry.solarSystemId,
        assignment: null,
        oreLines: next.row.unassignedOreLines,
        entryOreLines: next.row.entry.oreLines,
      },
    ],
    payeeId,
    previous.taxPct,
    pricesOn
  );
  if (!result.ok) return result;
  const created = result.value.find((r) => r.id !== previous.id)!;
  return {
    ok: true,
    value: {
      characterId: previous.characterId,
      createdId: created.id,
      previousId: previous.id,
      previousWasCombined: previous.groupId !== undefined,
    },
  };
}

export function undoContinue(receipt: ContinueReceipt): Promise<LedgerActionResult> {
  return commit([receipt.characterId], async () => {
    const created = await db.miningTaxAssignments.get(receipt.createdId);
    if (created) await deleteAssignments([created]);
    if (receipt.previousWasCombined) return;
    const previous = await db.miningTaxAssignments.get(receipt.previousId);
    if (previous) await uncombineAssignments([previous]);
  });
}

export function dismiss(
  inputs: readonly DismissInput[]
): Promise<LedgerActionResult<MiningTaxAssignmentRecord[]>> {
  return commit(charactersOf(inputs), () => dismissEntries(inputs));
}

export async function dismissOwed(
  assignments: readonly MiningTaxAssignmentRecord[]
): Promise<LedgerActionResult> {
  const result = await commit(charactersOf(assignments), async () => {
    await deleteAssignments(assignments);
    await dismissEntries(
      assignments.map((a) => ({
        characterId: a.characterId,
        date: a.date,
        solarSystemId: a.solarSystemId,
        oreLines: a.oreLines,
        estimatedValue: a.estimatedValue,
      }))
    );
  });
  if (result.ok) await recordDefaultOptOuts(assignments).catch(() => undefined);
  return result;
}

export interface DismissOrphanedReceipt {
  originals: MiningTaxAssignmentRecord[];
  dismissed: MiningTaxAssignmentRecord[];
  links: MiningTaxPaymentLinkRecord[];
}

export async function dismissOrphaned(
  assignments: readonly Pick<MiningTaxAssignmentRecord, 'id'>[]
): Promise<LedgerActionResult<DismissOrphanedReceipt>> {
  let receipt: DismissOrphanedReceipt;
  try {
    receipt = await db.transaction(
      'rw',
      [db.miningTaxAssignments, db.payees, db.settings, db.miningTaxPaymentLinks],
      async () => {
        const known = new Set(await db.payees.toCollection().primaryKeys());
        const originals = (
          await db.miningTaxAssignments.bulkGet(assignments.map((a) => a.id))
        ).filter(
          (a): a is MiningTaxAssignmentRecord =>
            a !== undefined && a.payeeId !== undefined && !known.has(a.payeeId)
        );
        await deleteAssignments(originals);
        const dismissed = await dismissEntries(
          originals.map((a) => ({
            characterId: a.characterId,
            date: a.date,
            solarSystemId: a.solarSystemId,
            oreLines: a.oreLines,
            estimatedValue: a.estimatedValue,
          }))
        );
        const dead = new Set(originals.map((a) => a.payeeId!));
        const holding = new Set((await ownedBy(dead)).map((a) => a.payeeId!));
        const links = await db.miningTaxPaymentLinks
          .filter((l) => dead.has(l.payeeId) && !holding.has(l.payeeId))
          .toArray();
        await removeLinks(links.map((l) => l.id));
        return { originals, dismissed, links };
      }
    );
  } catch (cause) {
    return failure(cause);
  }
  syncDismissOrphaned(receipt);
  if (receipt.originals.length > 0)
    await recordDefaultOptOuts(receipt.originals).catch(() => undefined);
  return { ok: true, value: receipt };
}

export async function undoDismissOrphaned(
  receipt: DismissOrphanedReceipt
): Promise<LedgerActionResult> {
  try {
    await db.transaction(
      'rw',
      [db.miningTaxAssignments, db.settings, db.miningTaxPaymentLinks],
      async () => {
        await deleteAssignments(receipt.dismissed);
        await putBack(receipt.originals);
        await restoreLinks(receipt.links);
      }
    );
  } catch (cause) {
    return failure(cause);
  }
  syncDismissOrphaned(receipt);
  return { ok: true, value: undefined };
}

function syncDismissOrphaned(receipt: DismissOrphanedReceipt): void {
  for (const characterId of new Set(charactersOf(receipt.originals)))
    scheduleSync(characterId, { collections: ['miningTaxAssignments'] });
  for (const characterId of new Set(charactersOf(receipt.links)))
    scheduleSync(characterId, { collections: ['miningTaxPaymentLinks'] });
}

export function editEntry(
  assignments: readonly MiningTaxAssignmentRecord[],
  input: UpdateCombinedInput
): Promise<LedgerActionResult<MiningTaxAssignmentRecord[]>> {
  return commit(charactersOf(assignments), () => updateCombinedAssignments(assignments, input));
}

export function uncombine(
  assignments: readonly MiningTaxAssignmentRecord[]
): Promise<LedgerActionResult> {
  return commit(charactersOf(assignments), () => uncombineAssignments(assignments));
}

export async function unassign(
  assignments: readonly MiningTaxAssignmentRecord[]
): Promise<LedgerActionResult> {
  const result = await commit(charactersOf(assignments), () => deleteAssignments(assignments));
  if (result.ok) await recordDefaultOptOuts(assignments).catch(() => undefined);
  return result;
}

export async function acceptNewTotal(members: readonly GroupMember[]): Promise<LedgerActionResult> {
  let resolved: MiningTaxAssignmentRecord[];
  try {
    resolved = await Promise.all(
      members.map((m) => planNeedsReviewResolution(m.assignment, m.row.entry, m.row.assignments))
    );
  } catch (cause) {
    return failure(cause);
  }
  return commit(charactersOf(resolved), async () => {
    await putAssignments(resolved);
  });
}

export async function releaseOre(
  releases: readonly { assignment: MiningTaxAssignmentRecord; after: MiningTaxOreLine[] }[],
  takeoverFromDefault = false
): Promise<LedgerActionResult> {
  let priced: ReleasePrices[];
  try {
    priced = await Promise.all(releases.map((r) => loadReleasePrices(r.assignment, r.after)));
  } catch (cause) {
    return failure(cause);
  }
  return commit(charactersOf(releases.map((r) => r.assignment)), async () => {
    for (const [i, r] of releases.entries())
      await releaseOreFromAssignment(r.assignment, r.after, priced[i]!, takeoverFromDefault);
  });
}

async function putBack(records: readonly MiningTaxAssignmentRecord[]): Promise<void> {
  const idsByCharacter = new Map<number, string[]>();
  for (const r of records) {
    const ids = idsByCharacter.get(r.characterId);
    if (ids) ids.push(r.id);
    else idsByCharacter.set(r.characterId, [r.id]);
  }
  for (const [characterId, ids] of idsByCharacter)
    await removeTombstones(tombstoneKey(MINING_TAX_ASSIGNMENTS, characterId), ids);
  const now = Date.now();
  await putAssignments(records.map((r) => ({ ...r, updatedAt: now })));
}

export function split(
  original: MiningTaxAssignmentRecord,
  input: SplitInput,
  prices: SplitPrices
): Promise<
  LedgerActionResult<{ kept: MiningTaxAssignmentRecord; created: MiningTaxAssignmentRecord }>
> {
  return commit([original.characterId], () => splitAssignment(original, input, prices));
}

async function ownedBy(payeeIds: ReadonlySet<string>): Promise<MiningTaxAssignmentRecord[]> {
  const characterIds = await db.miningTaxAssignments.orderBy('characterId').uniqueKeys();
  return db.miningTaxAssignments
    .where('characterId')
    .anyOf(characterIds)
    .filter((a) => a.payeeId !== undefined && payeeIds.has(a.payeeId))
    .toArray();
}

async function moveByCharacter(
  assignments: readonly MiningTaxAssignmentRecord[],
  candidates: readonly PayeeRecord[]
): Promise<void> {
  const byCharacter = new Map<number, MiningTaxAssignmentRecord[]>();
  for (const a of assignments)
    byCharacter.set(a.characterId, [...(byCharacter.get(a.characterId) ?? []), a]);
  for (const [characterId, rows] of byCharacter)
    await moveAssignmentsToPayee(rows, payeeForCharacter(candidates, characterId));
}

export async function deletePayee(
  payee: PayeeRecord,
  moveToPayeeId?: string
): Promise<LedgerActionResult> {
  let touched: { assignments: number[]; links: number[] };
  try {
    touched = await db.transaction(
      'rw',
      [db.miningTaxAssignments, db.payees, db.settings, db.miningTaxPaymentLinks],
      async () => {
        const remaining = (await db.payees.toArray()).filter((p) => p.id !== payee.id);
        const groupOf = (id: string) =>
          groupPayees(remaining).find((g) => g.members.some((m) => m.id === id));
        const rest =
          groupPayees([...remaining, payee])
            .find((g) => g.members.some((m) => m.id === payee.id))
            ?.members.filter((m) => m.id !== payee.id) ?? [];
        const moveTo = moveToPayeeId === undefined ? undefined : groupOf(moveToPayeeId);
        const rowCandidates = moveTo?.members ?? rest;
        const moved = await ownedBy(new Set([payee.id]));
        const links = await db.miningTaxPaymentLinks
          .filter((l) => l.payeeId === payee.id)
          .toArray();
        if ((moved.length > 0 || links.length > 0) && rowCandidates.length === 0) {
          throw new Error('A Payee with entries or payments needs somewhere to move them');
        }
        await moveByCharacter(moved, rowCandidates);
        const linkCandidates = rest.length > 0 ? rest : rowCandidates;
        const now = Date.now();
        await db.miningTaxPaymentLinks.bulkPut(
          links.map((l) => ({
            ...l,
            payeeId: payeeForCharacter(linkCandidates, l.characterId).id,
            updatedAt: now,
          }))
        );
        await removePayeeRecord(payee);
        return {
          assignments: [payee.characterId, ...charactersOf(moved)],
          links: charactersOf(links),
        };
      }
    );
  } catch (cause) {
    return failure(cause);
  }
  for (const characterId of new Set(touched.assignments))
    scheduleSync(characterId, { collections: ['miningTaxAssignments', 'payees'] });
  for (const characterId of new Set(touched.links))
    scheduleSync(characterId, { collections: ['miningTaxPaymentLinks'] });
  return { ok: true, value: undefined };
}

export interface PayeeChangeInput {
  assignments: readonly MiningTaxAssignmentRecord[];
  create?: readonly Omit<AssignInput, 'isPaid' | 'payeeId' | 'payee'>[];
  onlyDeletedPayees?: boolean;
  payments?: readonly Pick<MadePayment, 'key' | 'counterpartyId'>[];
}

export interface PayeeChangeReceipt {
  originals: MiningTaxAssignmentRecord[];
  links: MiningTaxPaymentLinkRecord[];
  created: Pick<MiningTaxAssignmentRecord, 'id' | 'characterId'>[];
  deletedPayeeIds: string[];
}

function syncPayeeChange(receipt: PayeeChangeReceipt): void {
  for (const characterId of new Set(charactersOf([...receipt.originals, ...receipt.created])))
    scheduleSync(characterId, { collections: ['miningTaxAssignments', 'payees'] });
  for (const characterId of new Set(charactersOf(receipt.links)))
    scheduleSync(characterId, { collections: ['miningTaxPaymentLinks'] });
}

async function linksTakenAlong(
  moved: readonly MiningTaxAssignmentRecord[],
  deleted: ReadonlySet<string>,
  targetEntityId: number | undefined,
  payments: PayeeChangeInput['payments']
): Promise<MiningTaxPaymentLinkRecord[]> {
  if (deleted.size === 0) return [];
  const movedIds = new Set(moved.map((a) => a.id));
  const left = new Set(
    (await ownedBy(deleted)).flatMap((a) => (movedIds.has(a.id) ? [] : [a.payeeId!]))
  );
  const recipients = paymentRecipients(payments ?? []);
  return db.miningTaxPaymentLinks
    .filter(
      (l) =>
        deleted.has(l.payeeId) &&
        (!left.has(l.payeeId) ||
          (targetEntityId !== undefined && linkRecipient(l, recipients) === targetEntityId))
    )
    .toArray();
}

export async function changePayee(
  target: PayeeRecord,
  input: PayeeChangeInput
): Promise<LedgerActionResult<PayeeChangeReceipt>> {
  let receipt: PayeeChangeReceipt;
  try {
    const isPaid = input.create?.length ? await paidReader() : () => false;
    receipt = await db.transaction(
      'rw',
      [db.miningTaxAssignments, db.payees, db.settings, db.miningTaxPaymentLinks],
      async () => {
        const payees = await db.payees.toArray();
        const candidates = groupPayees(payees).find((g) =>
          g.members.some((m) => m.id === target.id)
        )?.members ?? [target];
        const known = new Set(payees.map((p) => p.id));
        const isDeleted = (a: MiningTaxAssignmentRecord) =>
          a.payeeId !== undefined && !known.has(a.payeeId);
        const stored = (
          await db.miningTaxAssignments.bulkGet(input.assignments.map((a) => a.id))
        ).filter((a): a is MiningTaxAssignmentRecord => a !== undefined);
        const originals = input.onlyDeletedPayees ? stored.filter(isDeleted) : stored;
        const deleted = new Set(originals.filter(isDeleted).map((a) => a.payeeId!));
        await moveByCharacter(originals, candidates);
        const links = await linksTakenAlong(
          originals,
          deleted,
          candidates[0]!.entityId,
          input.payments
        );
        const now = Date.now();
        await db.miningTaxPaymentLinks.bulkPut(
          links.map((l) => ({
            ...l,
            payeeId: payeeForCharacter(candidates, l.characterId).id,
            updatedAt: now,
          }))
        );
        const created: PayeeChangeReceipt['created'] = [];
        const handedFrom: MiningTaxAssignmentRecord[] = [];
        for (const c of input.create ?? []) {
          const payee = payeeForCharacter(candidates, c.characterId);
          const made = await createAssignmentWithHandover({
            ...c,
            payeeId: payee.id,
            payee,
            isPaid,
          });
          created.push({ id: made.record.id, characterId: made.record.characterId });
          if (made.handedFrom && !originals.some((a) => a.id === made.handedFrom!.id))
            handedFrom.push(made.handedFrom);
        }
        return {
          originals: [...originals, ...handedFrom],
          links,
          created,
          deletedPayeeIds: [...deleted].sort(),
        };
      }
    );
  } catch (cause) {
    return failure(cause);
  }
  syncPayeeChange(receipt);
  return { ok: true, value: receipt };
}

export async function undoPayeeChange(receipt: PayeeChangeReceipt): Promise<LedgerActionResult> {
  try {
    await db.transaction(
      'rw',
      [db.miningTaxAssignments, db.settings, db.miningTaxPaymentLinks],
      async () => {
        await deleteAssignments(receipt.created);
        await putBack(receipt.originals);
        const now = Date.now();
        await db.miningTaxPaymentLinks.bulkPut(
          receipt.links.map((l) => ({ ...l, updatedAt: now }))
        );
      }
    );
  } catch (cause) {
    return failure(cause);
  }
  syncPayeeChange(receipt);
  return { ok: true, value: undefined };
}

export async function linkPayment(
  link: PayeePaymentLink,
  characterId: number,
  replaces?: string
): Promise<LedgerActionResult> {
  try {
    await savePaymentLink(link, characterId, replaces);
    return { ok: true, value: undefined };
  } catch (cause) {
    return failure(cause);
  }
}

export async function unlinkPayments(keys: readonly string[]): Promise<LedgerActionResult> {
  try {
    await removePaymentLinks(keys);
    return { ok: true, value: undefined };
  } catch (cause) {
    return failure(cause);
  }
}

export type ClosedDayFixReason = Extract<AssignmentChangeReason, 'autoFix' | 'fixMyRecords'>;

export interface ClosedDayFixOutcome {
  change: AssignmentRecordChange | null;
  stale: boolean;
  originals: MiningTaxAssignmentRecord[];
}

type ClosedDayWrite = {
  change: AssignmentRecordChange | null;
  originals: MiningTaxAssignmentRecord[];
};

function closedDayOutcome(
  result: LedgerActionResult<ClosedDayWrite | null>
): LedgerActionResult<ClosedDayFixOutcome> {
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value
      ? { ...result.value, stale: false }
      : { change: null, stale: true, originals: [] },
  };
}

const termsOf = (a: MiningTaxAssignmentRecord): AssignmentTerms => ({
  payeeId: a.payeeId ?? null,
  taxPct: a.taxPct,
  taxOwed: a.taxOwed,
  oreLines: addLines(a.oreLines),
});

const closedDayAssignmentId = (plan: ClosedDayPlan, payeeId: string) =>
  `closed-day:${plan.characterId}:${plan.date}:${plan.solarSystemId}:${payeeId}`;

const entryRecords = (plan: ClosedDayPlan) =>
  db.miningTaxAssignments
    .where('characterId')
    .equals(plan.characterId)
    .filter((a) => a.date === plan.date && a.solarSystemId === plan.solarSystemId)
    .toArray();

function stillPlanned(
  plan: ClosedDayPlan,
  stored: readonly MiningTaxAssignmentRecord[]
): Map<AssignmentFix, MiningTaxAssignmentRecord> | null {
  const byId = new Map(stored.map((a) => [a.id, a]));
  const out = new Map<AssignmentFix, MiningTaxAssignmentRecord>();
  for (const fix of plan.fixes) {
    if (fix.assignmentId === null) {
      if (stored.some((a) => a.payeeId === fix.payeeId && a.status !== 'dismissed')) return null;
      continue;
    }
    const record = byId.get(fix.assignmentId);
    if (!record || !fix.before) return null;
    if (record.taxPct !== fix.before.taxPct || !sameLines(record.oreLines, fix.before.oreLines))
      return null;
    out.set(fix, record);
  }
  return out;
}

export async function fixClosedDay(
  plan: ClosedDayPlan,
  reason: ClosedDayFixReason,
  at: string = new Date().toISOString()
): Promise<LedgerActionResult<ClosedDayFixOutcome>> {
  const stale = closedDayOutcome({ ok: true, value: null });
  if (plan.fixes.length === 0)
    return { ok: true, value: { change: null, stale: false, originals: [] } };
  const bookPrices = (fix: AssignmentFix): ReleasePrices | undefined => {
    const book = plan.books.find((b) => b.corporationId === fix.corporationId);
    return book
      ? { prices: priceMap({ ...book.unitPrices }), compressed: book.oreForm === 'compressed' }
      : undefined;
  };
  let priced: Map<AssignmentFix, ReleasePrices>;
  try {
    const records = stillPlanned(plan, await entryRecords(plan));
    if (!records) return stale;
    priced = new Map(
      await Promise.all(
        plan.fixes.map(async (fix): Promise<[AssignmentFix, ReleasePrices]> => [
          fix,
          bookPrices(fix) ?? (await loadReleasePrices(records.get(fix)!, fix.after.oreLines)),
        ])
      )
    );
  } catch (cause) {
    return failure(cause);
  }
  const result = await commit([plan.characterId], async (): Promise<ClosedDayWrite | null> => {
    const held = stillPlanned(plan, await entryRecords(plan));
    if (!held) return null;
    const changes: AssignmentChange[] = [];
    for (const fix of plan.fixes) {
      const prices = priced.get(fix)!;
      const record = held.get(fix);
      if (!record) {
        const value = computeAssignmentValue(fix.after.oreLines, prices.prices, fix.after.taxPct);
        const created = withOreFormMarker<MiningTaxAssignmentRecord>(
          {
            id: closedDayAssignmentId(plan, fix.payeeId),
            characterId: plan.characterId,
            date: plan.date,
            solarSystemId: plan.solarSystemId,
            payeeId: fix.payeeId,
            oreLines: fix.after.oreLines,
            taxPct: fix.after.taxPct,
            estimatedValue: value.estimatedValue,
            taxOwed: value.taxOwed,
            status: 'outstanding',
            releasedTypeIds: fix.releasedTypeIds,
            updatedAt: Date.now(),
          },
          prices.compressed
        );
        await putAssignments([created]);
        changes.push({ assignmentId: created.id, before: null, after: termsOf(created) });
        continue;
      }
      const own = fix.corporationId !== undefined;
      const next: MiningTaxAssignmentRecord = {
        ...record,
        taxPct: fix.after.taxPct,
        releasedTypeIds: [...new Set([...(record.releasedTypeIds ?? []), ...fix.releasedTypeIds])],
        ...(own ? { status: 'outstanding' as const } : {}),
      };
      if (own) delete next.reviewDiff;
      const after = await releaseOreFromAssignment(next, fix.after.oreLines, prices, true);
      changes.push({
        assignmentId: record.id,
        before: termsOf(record),
        after: after ? termsOf(after) : null,
      });
    }
    const only = plan.books.length === 1 ? plan.books[0] : undefined;
    const id = closedDayRecordChangeId(plan, reason);
    const change = assignmentRecordChange({
      id: reason === 'fixMyRecords' ? `${id}:${at}` : id,
      reason,
      at,
      date: plan.date,
      ...(only ? { corporationId: only.corporationId, minerId: only.minerId } : {}),
      assignments: changes,
    });
    if (change) await saveRecordChanges([{ characterId: plan.characterId, change }]);
    return { change, originals: [...held.values()] };
  });
  return closedDayOutcome(result);
}

export async function undoClosedDayFix(
  characterId: number,
  change: AssignmentRecordChange,
  originals: readonly MiningTaxAssignmentRecord[],
  at: string = new Date().toISOString()
): Promise<LedgerActionResult<ClosedDayFixOutcome>> {
  const result = await commit([characterId], async (): Promise<ClosedDayWrite | null> => {
    const current = await db.miningTaxAssignments.bulkGet(
      change.assignments.map((a) => a.assignmentId)
    );
    const moved = change.assignments.some((a, i) => {
      const now = current[i];
      return a.after === null ? now !== undefined : !now || !sameTerms(termsOf(now), a.after);
    });
    if (moved) return null;
    const created = change.assignments.flatMap((a, i) =>
      a.before === null && current[i] ? [current[i]!] : []
    );
    await deleteAssignments(created);
    const changed = new Set(change.assignments.map((a) => a.assignmentId));
    await putBack(originals.filter((r) => changed.has(r.id)));
    const undo = assignmentRecordChange({
      id: `undo:${change.id}:${at}`,
      reason: 'undo',
      at,
      date: change.date,
      ...(change.corporationId !== undefined ? { corporationId: change.corporationId } : {}),
      ...(change.minerId !== undefined ? { minerId: change.minerId } : {}),
      assignments: change.assignments.map((a) => ({
        assignmentId: a.assignmentId,
        before: a.after,
        after: a.before,
      })),
    });
    if (undo) await saveRecordChanges([{ characterId, change: undo }]);
    return { change: undo, originals: [] };
  });
  return closedDayOutcome(result);
}
