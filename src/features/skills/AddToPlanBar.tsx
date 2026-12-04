import { useRef } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useFocusAfterCommit } from '@/lib/useFocusAfterCommit';
import { Button } from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import type { PlanEntry } from '@/engine/types';
import { TargetPlanPicker } from './TargetPlanPicker';
import type { TargetPlan } from './useTargetPlan';

export interface AddedToPlan {
  planId: string;
  planName: string;
  entries: readonly PlanEntry[];
}

interface AddToPlanBarProps {
  target: TargetPlan;
  unplannedCount: number;
  addLabel?: string;
  added: AddedToPlan | null;
  onAdd: () => void;
  onUndo: () => void;
}

export function AddToPlanBar({
  target,
  unplannedCount,
  addLabel,
  added,
  onAdd,
  onUndo,
}: AddToPlanBarProps) {
  const { t } = useTranslation();
  const focusAfterCommit = useFocusAfterCommit();
  const addRef = useRef<HTMLButtonElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  if (target.plans === undefined) return null;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {added && (
        <span role="status" className="flex items-center gap-2 text-xs text-success">
          <Trans
            i18nKey="skills.fitCheck.addedToastLinked"
            count={added.entries.length}
            values={{ plan: added.planName }}
            components={{
              plan: <Link to={`/skills/plans/${added.planId}`} className={inlineLinkClassName} />,
            }}
          />
          <button
            type="button"
            className={inlineLinkClassName}
            ref={undoRef}
            onClick={() => {
              onUndo();
              focusAfterCommit(addRef);
            }}
          >
            {t('skills.fitCheck.addedToastUndo')}
          </button>
        </span>
      )}
      <TargetPlanPicker target={target} />
      {unplannedCount > 0 && (
        <Button
          ref={addRef}
          size="sm"
          variant="primary"
          onClick={() => {
            onAdd();
            focusAfterCommit(undoRef);
          }}
        >
          {target.plans.length === 0
            ? t('skills.fitCheck.createPlanAndAdd')
            : (addLabel ?? t('skills.fitCheck.addAllToPlan'))}
        </Button>
      )}
    </div>
  );
}
