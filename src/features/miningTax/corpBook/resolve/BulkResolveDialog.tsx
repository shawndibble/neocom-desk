import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, IskFigureGroup, Modal, TextArea } from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { cx } from '@/lib/cx';
import { IskText } from '../../IskText';
import type { TaxQuestionMailOutcome } from '../sendTaxQuestionMail';
import { applyOutcome } from './applyOutcome';
import { OutcomeChoice } from './OutcomeChoice';
import { sharedOffer, type SameWayOutcome } from './outcomes';
import type { MailContext } from './resolveSubmit';
import type { ResolveTarget } from './targets';

const k = (key: string) => `miningTax.resolve.${key}`;

interface Props {
  targets: readonly ResolveTarget[];
  mailOf: (target: ResolveTarget) => MailContext;
  onHide: (key: string) => Promise<unknown>;
  onSent: () => void;
  onClose: () => void;
}

interface Result {
  done: number;
  failed: ResolveTarget[];
  mailed: TaxQuestionMailOutcome[];
}

export function BulkResolveDialog({ targets, mailOf, onHide, onSent, onClose }: Props) {
  const { t } = useTranslation();
  const offer = sharedOffer(targets.map((x) => x.problem));
  const [choice, setChoice] = useState<SameWayOutcome | undefined>(offer.preselected);
  const [tell, setTell] = useState(false);
  const [text, setText] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const count = targets.length;

  const dayLine = (target: ResolveTarget) => (
    <li key={target.hideKey}>
      {t(k('bulk.dayLine'), {
        date: target.problem.row?.date ?? '',
        corp: target.problem.corpName,
      })}{' '}
      · <IskText value={target.problem.row?.billed ?? 0} />
    </li>
  );

  const submit = async (picked: SameWayOutcome) => {
    const out: Result = { done: 0, failed: [], mailed: [] };
    let sent = false;
    setProgress(0);
    for (const target of targets) {
      try {
        const done = await applyOutcome({
          problem: target.problem,
          choice: picked,
          tell,
          text,
          mail: mailOf(target),
          hideKey: target.hideKey,
          onHide,
          ...(target.payeeName !== undefined ? { payeeName: target.payeeName } : {}),
        });
        if (!done) out.failed.push(target);
        else {
          out.done += 1;
          if (done.kind === 'sent') sent = true;
          if (done.kind === 'sent' && done.mailed) out.mailed.push(done.mailed);
        }
      } catch {
        out.failed.push(target);
      }
      setProgress(out.done + out.failed.length);
    }
    if (sent) onSent();
    setResult(out);
  };

  const title = t(k('bulk.title'), { count });

  if (result) {
    const statuses = [...new Set(result.mailed.map((m) => m.status))];
    const sentTo = Math.max(
      0,
      ...result.mailed.map((m) => (m.status === 'sent' ? m.to.length : 0))
    );
    return (
      <Modal
        open
        onClose={onClose}
        title={title}
        placement="medium"
        footer={
          <div className="flex justify-end">
            <Button variant="primary" onClick={onClose}>
              {t(k('done'))}
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-sm">
          {result.failed.length === 0 ? (
            <p>{t(k('bulk.result.all'), { count })}</p>
          ) : (
            <>
              <p>{t(k('bulk.result.partial'), { n: result.done, count })}</p>
              <IskFigureGroup>
                <ul className="list-disc space-y-0.5 pl-5 text-xs">{result.failed.map(dayLine)}</ul>
              </IskFigureGroup>
            </>
          )}
          {statuses.map((status) => (
            <p key={status} className="text-xs text-text-dim">
              {t(k(`mailed.${status}`), { count: status === 'sent' ? sentTo : 0 })}
            </p>
          ))}
        </div>
      </Modal>
    );
  }

  const needsText = choice === 'notPaying' && tell;
  const blocked = choice === undefined || (needsText && text.trim() === '');
  const busy = progress !== null;
  const sendsTo = <span className="block text-xs text-text-dim">{t(k('bulk.sendsTo'))}</span>;

  const inputsFor = (id: SameWayOutcome): ReactNode => {
    if (id === 'notPaying')
      return (
        <>
          {offer.tellWhy && (
            <label
              className={cx('flex cursor-pointer items-center gap-2 text-sm', tappableRowClassName)}
            >
              <Checkbox checked={tell} onChange={(e) => setTell(e.target.checked)} />
              {t(k('bulk.tellWhy'))}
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
          <span className="block text-xs text-text-dim">{t(k('hiddenNote'))}</span>
          {tell && sendsTo}
        </>
      );
    if (id === 'notOwed')
      return (
        <>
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
    return null;
  };

  const titleOf = (id: SameWayOutcome) =>
    id === 'notOwed' ? t(k('bulk.notOwedTitle')) : t(k(`outcome.${id}.title`));
  const hintOf = (id: SameWayOutcome) =>
    id === 'notPaying'
      ? t(k('bulk.notPayingHint'))
      : t(k(`outcome.${id}.hint`), { context: id === 'notOwed' ? 'payee' : undefined });

  return (
    <Modal
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      title={title}
      placement="medium"
      dirty={text.trim() !== '' && !busy}
      footer={
        <DialogFooter>
          {busy && (
            <span aria-live="polite" className="mr-auto text-xs text-text-dim tabular-nums">
              {t(k('bulk.progress'), { n: progress, count })}
            </span>
          )}
          <Button
            variant="ghost"
            aria-disabled={busy || undefined}
            onClick={() => !busy && onClose()}
          >
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            aria-disabled={blocked || undefined}
            onClick={() => {
              if (choice && !blocked && !busy) void submit(choice);
            }}
          >
            {choice
              ? t(k(`action.${choice}`), {
                  context: choice === 'notPaying' && tell ? 'tell' : undefined,
                })
              : t(k('done'))}
          </Button>
        </DialogFooter>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="space-y-1 rounded-xs bg-panel-2 p-2.5 text-xs">
          <p>{t(k('bulk.days'))}</p>
          <IskFigureGroup>
            <ul className="list-disc space-y-0.5 pl-5">{targets.map(dayLine)}</ul>
          </IskFigureGroup>
        </div>
        <section className="space-y-1.5">
          {offer.outcomes.map((id) => (
            <OutcomeChoice
              key={id}
              checked={choice === id}
              onSelect={() => setChoice(id)}
              title={titleOf(id)}
              hint={hintOf(id)}
            >
              {inputsFor(id)}
            </OutcomeChoice>
          ))}
        </section>
      </div>
    </Modal>
  );
}
