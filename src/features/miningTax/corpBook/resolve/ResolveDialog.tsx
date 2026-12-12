import { useState, type ReactNode } from 'react';
import { useTimeZone } from '@/lib/timeFormat';
import { dateTimeAt } from '@/features/corp/moons/moonsFormat';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, IconButton, Modal, TextArea } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { InlineError } from '@/components/ui/InlineError';
import { Pill } from '@/components/ui/Pill';
import type { ClaimedTransfer } from '@/engine/corpTaxBook/overdue';
import { cx } from '@/lib/cx';
import { formatIsk } from '@/lib/isk';
import { IskText } from '../../IskText';
import type { MadePayment } from '../../paymentLinks';
import { isoDay } from '../memberFlag';
import { CHECK_TONE } from './checkTone';
import { TransferPicker } from './TransferPicker';
import { outcomesFor, SELF_SERVICE, type OutcomeId, type ResolveProblem } from './outcomes';
import type { MailContext } from './resolveSubmit';
import { applyOutcome, countsHeldOf, noticeIdOf, type Done } from './applyOutcome';
import { OutcomeChoice } from './OutcomeChoice';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { useDiscardGuard } from '@/components/ui/useDiscardGuard';

const k = (key: string) => `miningTax.resolve.${key}`;

interface Props {
  problem: ResolveProblem;
  mail: MailContext;
  transfers?: ClaimedTransfer[];
  payments?: readonly MadePayment[];
  senderIds?: readonly number[];
  paidSince?: string;
  payeeName?: string;
  facts: ReactNode;
  hideKey: string;
  onHide: (key: string) => Promise<unknown>;
  onPay: () => void;
  onFixRecords?: () => void;
  fixPreview?: ReactNode;
  onSent: () => void;
  onClose: () => void;
  onDone?: () => void;
  step?: { index: number; count: number; onStep: (by: 1 | -1) => void };
}

export function ResolveDialog({
  problem,
  mail,
  transfers: presetTransfers = [],
  payments: allPayments,
  senderIds,
  paidSince,
  payeeName,
  facts,
  hideKey,
  onHide,
  onPay,
  onFixRecords,
  fixPreview,
  onSent,
  onClose,
  onDone = onClose,
  step,
}: Props) {
  const { t } = useTranslation();
  const offer = outcomesFor(problem);
  const [choice, setChoice] = useState<OutcomeId>(offer.preselected);
  const [tell, setTell] = useState(false);
  const [text, setText] = useState('');
  const payments = senderIds
    ? allPayments?.filter((p) => senderIds.includes(p.characterId))
    : allPayments;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [pickedTransfers, setPickedTransfers] = useState<ClaimedTransfer[]>([]);
  const transfers = presetTransfers.length > 0 ? presetTransfers : pickedTransfers;
  const picking = presetTransfers.length === 0 && payments !== undefined;
  const corp = problem.corpName;
  const row = problem.row;
  const noticeId = noticeIdOf(problem);
  const held = problem.kind === 'uncredited' ? problem.held : undefined;
  const countsHeld = countsHeldOf(problem) !== undefined;
  const dirty = text.trim() !== '' && !busy;
  const discard = useDiscardGuard(dirty);

  const needsText =
    choice === 'notOwed' ? problem.kind !== 'conflict' : choice === 'notPaying' && tell;
  const blocked =
    (needsText && text.trim() === '') ||
    (choice === 'paid' && (offer.noNotice || (noticeId === undefined && !countsHeld))) ||
    (choice === 'fixRecords' && !onFixRecords);

  const submit = async () => {
    if (choice === 'pay') return onPay();
    if (choice === 'fixRecords') return onFixRecords?.();
    setBusy(true);
    setError(false);
    try {
      const out = await applyOutcome({
        problem,
        choice,
        tell,
        text,
        mail,
        hideKey,
        onHide,
        transfers,
        ...(payeeName !== undefined ? { payeeName } : {}),
      });
      if (out?.kind === 'sent') onSent();
      if (out) setDone(out);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const title =
    problem.kind === 'uncredited'
      ? t(k(held ? 'title.inReview' : 'title.uncredited'))
      : problem.kind === 'conflict'
        ? t(k('title.conflict'), { date: row?.date ?? '', corp })
        : problem.kind === 'kept'
          ? t(k('title.kept'), { corp })
          : problem.kind === 'overdue'
            ? t(k('title.overdue'), { corp, period: problem.period })
            : problem.kind === 'billed'
              ? t(k('title.billed'), { date: row?.date ?? '', corp })
              : t(k('title.figure'), { date: row?.date ?? '' });

  const stepper = step && step.count > 1 && (
    <div className="flex items-center gap-1">
      <span aria-live="polite" className="text-[0.6875rem] text-text-dim tabular-nums">
        {t(k('step.status'), { n: step.index + 1, count: step.count })}
      </span>
      <IconButton
        size="sm"
        icon={<Icon.Back />}
        label={t(k('step.previous'))}
        disabled={step.index === 0}
        onClick={() => discard.guard(() => step.onStep(-1))}
      />
      <IconButton
        size="sm"
        icon={<Icon.Descend />}
        label={t(k('step.next'))}
        disabled={step.index === step.count - 1}
        onClick={() => discard.guard(() => step.onStep(1))}
      />
    </div>
  );

  if (done) {
    return (
      <Modal
        open
        onClose={onClose}
        title={title}
        placement="medium"
        footer={
          <div className="flex justify-end">
            <Button variant="primary" onClick={onDone}>
              {t(k('done'))}
            </Button>
          </div>
        }
      >
        <DoneView done={done} corp={corp} />
      </Modal>
    );
  }

  const choiceView = (id: OutcomeId) => (
    <OutcomeChoice
      key={id}
      checked={choice === id}
      onSelect={() => setChoice(id)}
      title={t(k(`outcome.${id}.title`), {
        corp,
        payee: payeeName ?? '',
        amount: formatIsk(
          problem.kind === 'uncredited' ? problem.amount : (row?.taxOwed ?? row?.billed ?? 0),
          0
        ),
        context: outcomeContext(problem.kind, id),
      })}
      hint={t(k(`outcome.${id}.hint`), {
        corp,
        payee: payeeName ?? '',
        context: outcomeContext(problem.kind, id),
      })}
    >
      {inputsFor(id)}
    </OutcomeChoice>
  );

  const sendsTo = <span className="block text-xs text-text-dim">{t(k('sendsTo'), { corp })}</span>;

  const inputsFor = (id: OutcomeId): ReactNode => {
    switch (id) {
      case 'notPaying':
        return (
          <>
            {offer.tellWhy && (
              <label
                className={cx(
                  'flex cursor-pointer items-center gap-2 text-sm',
                  tappableRowClassName
                )}
              >
                <Checkbox checked={tell} onChange={(e) => setTell(e.target.checked)} />
                {t(k('tellWhy'), { corp })}
              </label>
            )}
            {tell && (
              <TextArea
                rows={2}
                value={text}
                onChange={(e) => setText(e.target.value)}
                aria-label={t(k('whyLabel'))}
                placeholder={t(k('whyLabel'))}
              />
            )}
            <span className="block text-xs text-text-dim">{t(k('hiddenNote'), { corp })}</span>
            {tell && sendsTo}
          </>
        );
      case 'paid':
        if (countsHeld)
          return (
            <span className="block text-xs text-text-dim">{t(k('countsHeld'), { corp })}</span>
          );
        if (offer.noNotice || noticeId === undefined)
          return <span className="block text-xs text-text-dim">{t(k('noNotice'), { corp })}</span>;
        return (
          <>
            {picking && (
              <TransferPicker
                payments={payments}
                bookCorporationId={problem.corporationId}
                corpName={corp}
                since={paidSince ?? row?.date ?? ''}
                chosen={picked}
                onChange={(next, chosen) => {
                  setPicked(next);
                  setPickedTransfers(chosen);
                }}
              />
            )}
            <TextArea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label={t(k('noteLabel'))}
              placeholder={t(k('noteLabel'))}
            />
            {sendsTo}
          </>
        );
      case 'notOwed':
        return (
          <>
            <TextArea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label={problem.kind === 'conflict' ? t(k('noteLabel')) : t(k('whyLabel'))}
              placeholder={problem.kind === 'conflict' ? t(k('noteLabel')) : t(k('whyLabel'))}
            />
            {sendsTo}
          </>
        );
      case 'fixRecords':
        return fixPreview ?? null;
      default:
        return null;
    }
  };

  const self = offer.outcomes.filter((o) => SELF_SERVICE.includes(o));
  const ask = offer.outcomes.filter((o) => !SELF_SERVICE.includes(o));

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={title}
        titleActions={stepper}
        dirty={dirty}
        placement="medium"
        footer={
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              loading={busy}
              aria-disabled={blocked || undefined}
              onClick={() => void submit()}
            >
              {t(k(`action.${choice}`), {
                context:
                  choice === 'notPaying' && tell
                    ? 'tell'
                    : choice === 'paid' && countsHeld
                      ? 'held'
                      : undefined,
              })}
            </Button>
          </DialogFooter>
        }
      >
        <div className="space-y-4 text-sm">
          <div className="space-y-1 rounded-xs bg-panel-2 p-2.5 text-xs">{facts}</div>
          {self.length > 0 && (
            <section className="space-y-1.5">
              <p className={eyebrowClassName}>{t(k('groupSelf'))}</p>
              {self.map(choiceView)}
            </section>
          )}
          {ask.length > 0 && (
            <section className="space-y-1.5">
              <p className={eyebrowClassName}>{t(k('groupAsk'), { corp })}</p>
              {ask.map(choiceView)}
            </section>
          )}
          {error && <InlineError>{t(k('failed'))}</InlineError>}
        </div>
      </Modal>
      {discard.prompt}
    </>
  );
}

function outcomeContext(kind: ResolveProblem['kind'], id: OutcomeId): string | undefined {
  if (id === 'pay' && kind === 'uncredited') return 'again';
  if (id === 'pay' && kind === 'overdue') return 'plain';
  if (id === 'notOwed' && kind === 'conflict') return 'payee';
  if (id === 'notOwed' && kind === 'kept') return 'kept';
  return undefined;
}

function DoneView({ done, corp }: { done: Done; corp: string }) {
  const zone = useTimeZone();
  const { t } = useTranslation();
  if (done.kind === 'hidden') return <p className="text-sm">{t(k('result.hidden'), { corp })}</p>;
  return (
    <div className="space-y-3 text-sm">
      {done.confirmed ? (
        <p>{t(k(done.held ? 'result.countedHeld' : 'result.credited'), { corp })}</p>
      ) : (
        <p>
          {done.checks && done.checks.length > 0
            ? t(k('result.sentProof'), { corp })
            : done.again
              ? t(k('result.sentAgain'), { corp })
              : done.holdsUntil
                ? t(k('result.sent'), { corp, date: isoDay(done.holdsUntil) })
                : t(k('result.sentPaid'), { corp })}
        </p>
      )}
      {done.checks && done.checks.length > 0 && (
        <ul className="space-y-1">
          {done.checks.map((c, i) => {
            const transfer = done.transfers?.[i];
            return (
              <li key={i} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                {transfer && (
                  <span className="tabular-nums">
                    <span className="font-semibold">
                      <IskText value={transfer.amount} />
                    </span>{' '}
                    · {dateTimeAt(transfer.at, zone)}
                  </span>
                )}
                <Pill tone={CHECK_TONE[c.result]}>
                  {t(k(`check.${c.result}`), { division: c.division ?? '' })}
                </Pill>
              </li>
            );
          })}
        </ul>
      )}
      {done.mailed && (
        <p className="text-xs text-text-dim">
          {t(k(`mailed.${done.mailed.status}`), {
            count: done.mailed.status === 'sent' ? done.mailed.to.length : 0,
          })}
        </p>
      )}
    </div>
  );
}
