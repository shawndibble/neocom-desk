import { useMemo, useState, type ReactNode } from 'react';
import type { ClosedDayPlan } from '@/engine/corpTaxBook/closedDayFix';
import type { MadePayment } from '../../paymentLinks';
import { ClosedDayFixPreview } from '../ClosedDayConflict';
import type { ConflictNames } from '../closedConflicts';
import type { CorpBookView } from '../corpBookView';
import { useNotPaying } from './notPaying';
import { ProblemFacts } from './ProblemFacts';
import { ResolveDialog } from './ResolveDialog';
import { BulkResolveDialog } from './BulkResolveDialog';
import { mailContextFor, noticeIdOf } from './applyOutcome';
import { claimablePayments } from './paidTransfers';
import { proofSenders, type ResolveTarget } from './targets';

interface Args {
  corpView: CorpBookView | null;
  nameOf: (characterId: number) => string;
  reloadCorpBooks: () => void;
  madePayments: readonly MadePayment[];
  linked: ReadonlySet<string>;
  onPay: (corporationId: number) => void;
  onFixRecords: (plan: ClosedDayPlan) => void;
  names: ConflictNames;
}

export function useResolve({
  corpView,
  nameOf,
  reloadCorpBooks,
  madePayments,
  linked,
  onPay,
  onFixRecords,
  names,
}: Args): {
  open: (target: ResolveTarget) => void;
  review: (targets: readonly ResolveTarget[], start: number) => void;
  sameWay: (targets: readonly ResolveTarget[]) => void;
  hidden: ReadonlySet<string>;
  show: (key: string) => void;
  hide: (key: string) => void;
  dialog: ReactNode;
} {
  const [showing, setShowing] = useState<
    | { kind: 'steps'; list: readonly ResolveTarget[]; index: number }
    | { kind: 'bulk'; list: readonly ResolveTarget[] }
    | null
  >(null);
  const { hidden, hide, show } = useNotPaying();
  const dialog = useMemo(() => {
    const bookOf = (corporationId: number) =>
      corpView?.books.find((b) => b.loaded.corporationId === corporationId);
    const mailOf = ({ problem }: ResolveTarget) =>
      mailContextFor(
        problem,
        nameOf(problem.characterId),
        bookOf(problem.corporationId)?.loaded.taxContact
      );
    if (!showing) return null;
    if (showing.kind === 'bulk')
      return (
        <BulkResolveDialog
          targets={showing.list}
          mailOf={mailOf}
          onHide={hide}
          onSent={reloadCorpBooks}
          onClose={() => setShowing(null)}
        />
      );
    const steps = showing;
    const target = steps.list[steps.index];
    if (!target) return null;
    const { problem } = target;
    const book = bookOf(problem.corporationId);
    const close = () => setShowing(null);
    const settled = () => {
      const list = steps.list.filter((_, i) => i !== steps.index);
      setShowing(
        list.length > 0
          ? { kind: 'steps', list, index: Math.min(steps.index, list.length - 1) }
          : null
      );
    };
    const plan = problem.kind === 'conflict' ? problem.plan : undefined;
    const noticeId = noticeIdOf(problem);
    return (
      <ResolveDialog
        key={target.hideKey}
        problem={problem}
        mail={mailOf(target)}
        {...(target.transfers ? { transfers: target.transfers } : {})}
        payments={claimablePayments(madePayments, {
          bookCorporationId: problem.corporationId,
          linked,
          held: book?.loaded.payments ?? [],
        })}
        senderIds={proofSenders(book?.loaded, {
          characterId: problem.characterId,
          ...(problem.row ? { row: problem.row } : {}),
          ...(noticeId !== undefined ? { noticeId } : {}),
        })}
        {...(target.paidSince !== undefined ? { paidSince: target.paidSince } : {})}
        {...(target.payeeName !== undefined ? { payeeName: target.payeeName } : {})}
        facts={<ProblemFacts target={target} names={names} />}
        hideKey={target.hideKey}
        onHide={hide}
        onPay={() => {
          close();
          onPay(problem.corporationId);
        }}
        {...(plan
          ? {
              fixPreview: <ClosedDayFixPreview plan={plan} names={names} />,
              onFixRecords: () => {
                settled();
                onFixRecords(plan);
              },
            }
          : {})}
        onSent={reloadCorpBooks}
        onClose={close}
        onDone={settled}
        step={{
          index: steps.index,
          count: steps.list.length,
          onStep: (by) => setShowing({ ...steps, index: steps.index + by }),
        }}
      />
    );
  }, [
    showing,
    corpView,
    nameOf,
    hide,
    onPay,
    onFixRecords,
    names,
    reloadCorpBooks,
    madePayments,
    linked,
  ]);
  return {
    open: (target) => setShowing({ kind: 'steps', list: [target], index: 0 }),
    review: (list, start) =>
      setShowing(
        list.length > 0
          ? { kind: 'steps', list, index: Math.min(Math.max(start, 0), list.length - 1) }
          : null
      ),
    sameWay: (list) => setShowing(list.length > 0 ? { kind: 'bulk', list } : null),
    hidden,
    show: (key) => void show(key),
    hide: (key) => void hide(key),
    dialog,
  };
}
