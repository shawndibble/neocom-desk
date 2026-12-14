import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Field, Fields, NativeSelect } from '@/components/ui';
import { RuleSetDialog } from './RuleSetDialog';
import { TermsList } from './TermsList';
import type { useReimbursementChoice } from './useReimbursementChoice';

export function ReimbursementField({
  choice,
  onChange,
}: {
  choice: ReturnType<typeof useReimbursementChoice>;
  onChange: () => void;
}) {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  const terms = choice.terms();
  return (
    <div className="space-y-2">
      <Fields variant="stacked">
        <Field label={t('fleets.reimbursement.title')} htmlFor="op-reimbursement">
          <NativeSelect
            id="op-reimbursement"
            value={choice.value}
            disabled={!choice.hydrated}
            onChange={(event) => {
              choice.pick(event.target.value);
              onChange();
            }}
          >
            <option value="none">{t('fleets.reimbursement.none')}</option>
            {choice.own && (
              <option value="keep">
                {t('fleets.reimbursement.keep', { name: choice.own.name })}
              </option>
            )}
            {choice.held.sets.map((set) => (
              <option key={set.id} value={set.id}>
                {set.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </Fields>
      {terms && <TermsList terms={terms} />}
      <Button size="sm" onClick={() => setCreating(true)}>
        {t('fleets.reimbursement.set.new')}
      </Button>
      {creating && (
        <RuleSetDialog
          set={null}
          onClose={() => setCreating(false)}
          onSave={(set) => {
            void choice.add(set);
            onChange();
          }}
        />
      )}
    </div>
  );
}
