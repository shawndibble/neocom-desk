import type { TaxContact } from '@/engine/corpTaxBook/bookDocs';
import { disputeHold } from '@/engine/corpTaxBook/disputes';
import type { ClaimCheck, ClaimedTransfer } from '@/engine/corpTaxBook/overdue';
import type { TaxQuestionMailOutcome } from '../sendTaxQuestionMail';
import type { ResolveProblem, SameWayOutcome } from './outcomes';
import {
  countHeldDonations,
  sendProof,
  tellNotOwed,
  tellNotPaying,
  type MailContext,
} from './resolveSubmit';

export type Done =
  | { kind: 'hidden' }
  | {
      kind: 'sent';
      checks?: ClaimCheck[];
      transfers?: readonly ClaimedTransfer[];
      confirmed?: boolean;
      holdsUntil?: string;
      again?: boolean;
      held?: boolean;
      mailed?: TaxQuestionMailOutcome;
    };

export interface OutcomeInput {
  problem: ResolveProblem;
  choice: SameWayOutcome;
  tell: boolean;
  text: string;
  mail: MailContext;
  hideKey: string;
  onHide: (key: string) => Promise<unknown>;
  payeeName?: string;
  transfers?: ClaimedTransfer[];
}

export const noticeIdOf = (problem: ResolveProblem): string | undefined =>
  problem.kind === 'uncredited' || problem.kind === 'kept' || problem.kind === 'overdue'
    ? problem.noticeId
    : undefined;

export const countsHeldOf = (problem: ResolveProblem) =>
  problem.kind === 'uncredited' && problem.held !== undefined && problem.noticeId === undefined
    ? problem.held
    : undefined;

export function mailContextFor(
  problem: ResolveProblem,
  memberName: string,
  contact: TaxContact | undefined
): MailContext {
  return {
    characterId: problem.characterId,
    memberName,
    corporationId: problem.corporationId,
    corpName: problem.corpName,
    contact,
  };
}

const holdsUntil = () => {
  const now = new Date().toISOString();
  return disputeHold({ at: now }, now)?.until ?? now;
};

export async function applyOutcome({
  problem,
  choice,
  tell,
  text: rawText,
  mail,
  hideKey,
  onHide,
  payeeName,
  transfers = [],
}: OutcomeInput): Promise<Done | null> {
  const row = problem.row;
  const text = rawText.trim();
  const noticeId = noticeIdOf(problem);
  const held = countsHeldOf(problem);
  if (choice === 'notPaying') {
    const mailed = tell && row ? await tellNotPaying(mail, row, text) : undefined;
    await onHide(hideKey);
    return mailed ? { kind: 'sent', mailed, holdsUntil: holdsUntil() } : { kind: 'hidden' };
  }
  if (choice === 'notOwed' && row) {
    const mailed = await tellNotOwed(mail, row, text, payeeName);
    return {
      kind: 'sent',
      mailed,
      holdsUntil: holdsUntil(),
      ...(problem.kind === 'kept' ? { again: true } : {}),
    };
  }
  if (choice === 'paid' && held) {
    await countHeldDonations(mail, held);
    return { kind: 'sent', confirmed: true, held: true };
  }
  if (choice === 'paid' && noticeId) {
    const days =
      problem.kind === 'uncredited' && problem.days
        ? problem.days.join(', ')
        : problem.kind === 'overdue'
          ? problem.period
          : (row?.date ?? '');
    const out = await sendProof(mail, noticeId, transfers, text, days);
    return { kind: 'sent', ...out, transfers };
  }
  return null;
}
