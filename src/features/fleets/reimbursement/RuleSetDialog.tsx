import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Fields, IskInput, Modal, NativeSelect, TextInput } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { REIMBURSEMENT_LIMITS } from '@/engine/fleets/reimbursement';
import type { ReimbursementRuleSet } from '@/engine/fleets/settings';
import { HullRulesEditor } from '@/features/corp/srp/HullRulesEditor';
import { PercentField } from '@/features/corp/srp/PercentField';
import { formProblems } from '@/features/corp/srp/srpSettingsForm';
import { useHullCatalog } from '@/features/corp/srp/useHullCatalog';
import { useHullRuleListing } from '@/features/corp/srp/useHullRuleListing';
import { useIsPhone } from '@/lib/useIsPhone';
import {
  draftFromSet,
  draftProblem,
  setFromDraft,
  type DoctrineChoice,
  type RuleSetDraft,
} from './ruleSetForm';

const DOCTRINE_CHOICES: readonly DoctrineChoice[] = ['any', 'only', 'percent'];

export function RuleSetDialog({
  set,
  onClose,
  onSave,
}: {
  set: ReimbursementRuleSet | null;
  onClose: () => void;
  onSave: (set: ReimbursementRuleSet) => void;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const hulls = useHullCatalog();
  const listing = useHullRuleListing(hulls);
  const [draft, setDraft] = useState<RuleSetDraft>(() => draftFromSet(set));
  const [dirty, setDirty] = useState(false);
  const problems = formProblems(draft.rules);
  const blocker = draftProblem(draft);

  const change = (next: Partial<RuleSetDraft>) => {
    setDraft((held) => ({ ...held, ...next }));
    setDirty(true);
  };
  const changeRules = (next: Partial<RuleSetDraft['rules']>) =>
    change({ rules: { ...draft.rules, ...next } });

  const save = () => {
    if (blocker) return;
    onSave(
      setFromDraft(draft, set?.id ?? crypto.randomUUID(), (scope, id) =>
        scope === 'class' ? hulls.className(id) : hulls.catalog?.hull(id)?.name
      )
    );
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t(set ? 'fleets.reimbursement.set.edit' : 'fleets.reimbursement.set.new')}
      dirty={dirty}
      placement={phone ? 'sheet-full' : 'wide'}
      footer={
        <DialogFooter className="flex-wrap items-center">
          {blocker && (
            <p id="rule-set-blocked" className="mr-auto text-xs text-warning">
              {t(`fleets.reimbursement.set.blocked.${blocker}`)}
            </p>
          )}
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            aria-disabled={blocker !== null || undefined}
            aria-describedby={blocker ? 'rule-set-blocked' : undefined}
            onClick={save}
          >
            {t('fleets.reimbursement.set.save')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="space-y-4 p-4 text-sm">
        <Fields variant="form">
          <Field label={t('fleets.reimbursement.set.name')} htmlFor="rule-name">
            <TextInput
              id="rule-name"
              value={draft.name}
              maxLength={REIMBURSEMENT_LIMITS.name}
              onChange={(event) => change({ name: event.target.value })}
            />
          </Field>
          <PercentField
            id="rule-percent"
            label={t('srp.settings.killmailPct')}
            note={t('srp.settings.killmailPctNote')}
            value={draft.rules.killmailPct}
            invalid={problems.killmailPct}
            onChange={(killmailPct) => changeRules({ killmailPct })}
          />
          <PercentField
            id="rule-appraisal"
            label={t('srp.settings.appraisalPct')}
            note={t('srp.settings.appraisalPctNote')}
            value={draft.rules.appraisalPct}
            invalid={problems.appraisalPct}
            onChange={(appraisalPct) => changeRules({ appraisalPct })}
          />
          <Field label={t('fleets.reimbursement.set.max')} htmlFor="rule-max">
            <IskInput id="rule-max" value={draft.max} onChange={(max) => change({ max })} />
          </Field>
          <Field
            label={t('fleets.reimbursement.set.window')}
            htmlFor="rule-window"
            note={t('fleets.reimbursement.set.windowNote', {
              max: REIMBURSEMENT_LIMITS.windowDays,
            })}
          >
            <TextInput
              id="rule-window"
              inputMode="numeric"
              className="w-24"
              value={draft.rules.windowDays}
              onChange={(event) => changeRules({ windowDays: event.target.value })}
            />
          </Field>
          <Field
            label={t('fleets.reimbursement.set.doctrine')}
            htmlFor="rule-doctrine"
            note={t('fleets.reimbursement.set.doctrineNote')}
          >
            <NativeSelect
              id="rule-doctrine"
              value={draft.doctrine}
              onChange={(event) => change({ doctrine: event.target.value as DoctrineChoice })}
            >
              {DOCTRINE_CHOICES.map((choice) => (
                <option key={choice} value={choice}>
                  {t(`fleets.reimbursement.set.doctrineChoice.${choice}`)}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {draft.doctrine === 'percent' && (
            <PercentField
              id="rule-doctrine-pct"
              label={t('fleets.reimbursement.set.doctrinePct')}
              note={t('fleets.reimbursement.set.doctrinePctNote')}
              value={draft.doctrinePct}
              invalid={blocker === 'doctrine'}
              onChange={(doctrinePct) => change({ doctrinePct })}
            />
          )}
        </Fields>
        <div className="space-y-2">
          <p className="text-xs text-text-dim">{t('fleets.reimbursement.set.overrides')}</p>
          <HullRulesEditor
            variant="fleet"
            form={draft.rules}
            onChange={(rules) => change({ rules })}
            hulls={hulls}
            added={listing.added}
            onAdd={listing.onAdd}
            keptClasses={listing.keptClasses}
            onKeepClass={listing.onKeepClass}
            expanded={listing.expanded}
            onToggle={listing.onToggle}
            doctrines={[]}
          />
        </div>
      </div>
    </Modal>
  );
}
