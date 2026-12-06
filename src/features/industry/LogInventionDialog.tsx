import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Modal } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { InlineError } from '@/components/ui/InlineError';
import { db } from '@/db';
import { scheduleSync } from '@/sync';
import { useCharacterNames } from '@/features/character/useCharacters';
import { unknownCharacterName } from '@/features/corp/playerRows';
import { cx } from '@/lib/cx';
import { formatTimestamp } from '@/lib/timestamp';
import { useTimeZone } from '@/lib/timeFormat';
import { InventionRunForm } from './InventionRunForm';
import type { InventionPlanRecord } from './inventionPlan';
import type { InventionPlanModel } from './inventionPlanModel';
import { inventionRunFields, inventionRunSeed, type InventionRunInput } from './inventionRunLog';
import { inventionOutcome } from './jobHistory';
import type { HistoryJobWithCharacter } from './useJobHistory';

const SEEDED_FIELDS = ['attempts', 'succeeded', 'materialCost', 'jobFee'] as const;

export function LogInventionDialog({
  open,
  onClose,
  plan,
  model,
  jobs,
}: {
  open: boolean;
  onClose: () => void;
  plan: InventionPlanRecord;
  model: InventionPlanModel | null;
  jobs: readonly HistoryJobWithCharacter[];
}) {
  const { t } = useTranslation();
  const formId = useId();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('industry.inventionRuns.logTitle', { name: plan.name })}
      placement="medium"
      footer={
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            {t('industry.inventionRuns.log')}
          </Button>
        </DialogFooter>
      }
    >
      {open && (
        <LogInventionBody
          formId={formId}
          plan={plan}
          model={model}
          jobs={jobs}
          onLogged={onClose}
        />
      )}
    </Modal>
  );
}

function LogInventionBody({
  formId,
  plan,
  model,
  jobs,
  onLogged,
}: {
  formId: string;
  plan: InventionPlanRecord;
  model: InventionPlanModel | null;
  jobs: readonly HistoryJobWithCharacter[];
  onLogged: () => void;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const characterNames = useCharacterNames();
  const [left, setLeft] = useState<ReadonlySet<number>>(new Set());
  const [edits, setEdits] = useState<Partial<InventionRunInput>>({
    went: plan.invention.feedsPlanId !== undefined ? 'used' : 'kept',
  });
  const [saveFailed, setSaveFailed] = useState(false);
  const picked = jobs.filter((job) => !left.has(job.job_id));
  const seed = inventionRunSeed(picked, model);
  const value: InventionRunInput = {
    attempts: seed.attempts,
    succeeded: seed.succeeded,
    runsPerCopy: seed.runsPerCopy,
    materialCost: seed.materialCost,
    jobFee: seed.jobFee,
    ...edits,
  };

  function toggle(jobId: number) {
    const next = new Set(left);
    if (next.has(jobId)) next.delete(jobId);
    else next.add(jobId);
    setLeft(next);
    setEdits((current) => {
      const kept = { ...current };
      for (const field of SEEDED_FIELDS) delete kept[field];
      return kept;
    });
  }

  async function save(input: InventionRunInput) {
    setSaveFailed(false);
    const now = Date.now();
    try {
      await db.productionRuns.add({
        id: crypto.randomUUID(),
        characterId: plan.characterId,
        buildPlanId: plan.id,
        productTypeID: plan.blueprintTypeID,
        ...inventionRunFields(input, {
          decryptorTypeID: model ? seed.decryptorTypeID : (plan.invention.decryptorTypeID ?? null),
          jobIds: seed.jobIds,
        }),
        loggedAt: now,
        updatedAt: now,
      });
    } catch {
      setSaveFailed(true);
      return;
    }
    scheduleSync(plan.characterId, { collections: ['productionRuns'] });
    onLogged();
  }

  const using = model?.using;

  return (
    <InventionRunForm
      formId={formId}
      value={value}
      onChange={(next) => setEdits({ ...edits, ...next })}
      onSubmit={(input) => void save(input)}
    >
      <div className="space-y-1">
        <p className="text-xs text-text-dim">
          {jobs.length > 0
            ? t('industry.inventionRuns.deliveredJobs')
            : t('industry.inventionRuns.noDeliveredJobs')}
        </p>
        {jobs.length > 0 && (
          <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-xs border border-line">
            {jobs.map((job) => {
              const outcome = inventionOutcome(job);
              const name =
                characterNames.get(job.characterId) ?? unknownCharacterName(job.characterId);
              return (
                <li key={job.job_id}>
                  <label
                    className={cx(
                      tappableRowClassName,
                      'flex cursor-pointer items-center gap-3 px-3 py-1.5 text-sm'
                    )}
                  >
                    <Checkbox checked={!left.has(job.job_id)} onChange={() => toggle(job.job_id)} />
                    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
                      <span className="min-w-0 truncate">{name}</span>
                      <span className="text-xs whitespace-nowrap text-text-dim">
                        {formatTimestamp(new Date(job.end_date), timeZone)}
                      </span>
                    </span>
                    <span
                      className={cx(
                        'text-right whitespace-nowrap tabular-nums',
                        outcome?.succeeded ? 'text-text' : 'text-text-dim'
                      )}
                    >
                      {outcome
                        ? t('industry.inventionRuns.jobResult', {
                            succeeded: outcome.succeeded,
                            runs: outcome.runs,
                          })
                        : t('industry.inventionRuns.jobResultUnknown', { count: job.runs })}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {using && (
        <p className="text-xs text-text-dim">
          {t('industry.inventionRuns.decryptorNote', {
            decryptor: using.name ?? t('industry.invention.noDecryptor'),
            runs: t('industry.inventionPage.runsCount', { count: using.runs }),
            me: using.me,
            te: using.te,
          })}
        </p>
      )}
      <p className="text-xs text-text-dim">{t('industry.inventionRuns.costHint')}</p>
      {saveFailed && <InlineError>{t('industry.productionRunSaveError')}</InlineError>}
    </InventionRunForm>
  );
}
