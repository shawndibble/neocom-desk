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
import { groupPayees } from './payeeGroups';
import { removePayeeRecord } from './payees';
import { payeeForCharacter } from './orphanedPayees';
import {
  linksReady,
  loadPayeeRunningAccounts,
  removePaymentLinks,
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

export async function assign(
  input: Omit<AssignInput, 'isPaid'> & Partial<Pick<AssignInput, 'isPaid'>>
): Promise<LedgerActionResult<MiningTaxAssignmentRecord>> {
  let isPaid: AssignInput['isPaid'];
  try {
    isPaid = input.isPaid ?? (await paidReader());
  } catch (cause) {
    return failure(cause);
  }
  return commit([input.characterId], () => createAssignment({ ...input, isPaid }));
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

async function ownedBy(payeeId: string): Promise<MiningTaxAssignmentRecord[]> {
  const characterIds = await db.miningTaxAssignments.orderBy('characterId').uniqueKeys();
  return db.miningTaxAssignments
    .where('characterId')
    .anyOf(characterIds)
    .filter((a) => a.payeeId === payeeId)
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
    await moveAssignmentsToPayee(rows, payeeForCharacter(candidates, characterId).id);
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
        const moved = await ownedBy(payee.id);
        if (moved.length > 0 && rowCandidates.length === 0) {
          throw new Error('A Payee with entries needs somewhere to move them');
        }
        await moveByCharacter(moved, rowCandidates);
        const primaryOf = (id: string) => groupOf(id)?.primary.id ?? id;
        const to =
          rest.length > 0
            ? primaryOf(rest[0]!.id)
            : moveToPayeeId !== undefined
              ? primaryOf(moveToPayeeId)
              : undefined;
        const links =
          to === undefined
            ? []
            : await db.miningTaxPaymentLinks.filter((l) => l.payeeId === payee.id).toArray();
        const now = Date.now();
        await db.miningTaxPaymentLinks.bulkPut(
          links.map((l) => ({ ...l, payeeId: to!, updatedAt: now }))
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
  create?: readonly Omit<AssignInput, 'isPaid' | 'payeeId'>[];
}

export interface PayeeChangeReceipt {
  originals: MiningTaxAssignmentRecord[];
  links: MiningTaxPaymentLinkRecord[];
  created: Pick<MiningTaxAssignmentRecord, 'id' | 'characterId'>[];
}

function syncPayeeChange(receipt: PayeeChangeReceipt): void {
  for (const characterId of new Set(charactersOf([...receipt.originals, ...receipt.created])))
    scheduleSync(characterId, { collections: ['miningTaxAssignments', 'payees'] });
  for (const characterId of new Set(charactersOf(receipt.links)))
    scheduleSync(characterId, { collections: ['miningTaxPaymentLinks'] });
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
        const originals = (
          await db.miningTaxAssignments.bulkGet(input.assignments.map((a) => a.id))
        ).filter((a): a is MiningTaxAssignmentRecord => a !== undefined);
        const dead = new Set(
          originals.flatMap((a) =>
            a.payeeId === undefined || known.has(a.payeeId) ? [] : [a.payeeId]
          )
        );
        await moveByCharacter(originals, candidates);
        const links =
          dead.size === 0
            ? []
            : await db.miningTaxPaymentLinks.filter((l) => dead.has(l.payeeId)).toArray();
        const now = Date.now();
        await db.miningTaxPaymentLinks.bulkPut(
          links.map((l) => ({ ...l, payeeId: candidates[0]!.id, updatedAt: now }))
        );
        const created: PayeeChangeReceipt['created'] = [];
        for (const c of input.create ?? []) {
          const payee = payeeForCharacter(candidates, c.characterId);
          const record = await createAssignment({
            ...c,
            payeeId: payee.id,
            ...(payee.entityId !== undefined ? { payeeEntityId: payee.entityId } : {}),
            isPaid,
          });
          created.push({ id: record.id, characterId: record.characterId });
        }
        return { originals, links, created };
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
  oreLines: addLines(a.oreLines, []),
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
