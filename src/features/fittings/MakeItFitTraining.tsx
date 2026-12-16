import { useState } from 'react';
import { VisitorSignInCard } from './VisitorSignInCard';
import { useTranslation } from 'react-i18next';
import { Spinner, Toast } from '@/components/ui';
import { hasSkillOverrides } from '@/engine/fittings/skillOverrides';
import type { PlanEntry } from '@/engine/types';
import { useTargetPlan } from '@/features/skills/useTargetPlan';
import { SkillFixList } from './FittingSkillFixList';
import { useSkillOverrides } from './statsConditions';
import type { SkillGainEvaluator } from './useFittingEvaluation';
import { useSkillFixes } from './useSkillFixes';
import { usePlannedLevels, useTrainingSchedule } from './useTrainingSchedule';
import { MakeItFitSection } from './MakeItFitSection';

interface Props {
  open: boolean;
  evaluator: SkillGainEvaluator | null;
  characterId: number | null;
  fittingName: string;
}

export function MakeItFitTraining({ open, evaluator, characterId, fittingName }: Props) {
  const { t } = useTranslation();
  const overridden = useSkillOverrides((state) => hasSkillOverrides(state.skills));
  if (overridden) return null;
  if (characterId === null)
    return <VisitorSignInCard>{t('fittings.visitorTrain')}</VisitorSignInCard>;
  return (
    <Training
      key={characterId}
      open={open}
      evaluator={evaluator}
      characterId={characterId}
      fittingName={fittingName}
    />
  );
}

function Training({
  open,
  evaluator,
  characterId,
  fittingName,
}: Omit<Props, 'characterId'> & { characterId: number }) {
  const { t } = useTranslation();
  const { fixes, failed } = useSkillFixes(evaluator, open);
  const target = useTargetPlan(characterId);
  const { catalog, trainedSkills, trainedSkillsKnown, scheduleEntriesFor } =
    useTrainingSchedule(characterId);
  const targetPlan = target.plans?.find((plan) => plan.id === target.targetPlanId);
  const plannedLevels = usePlannedLevels(targetPlan, catalog, trainedSkills, trainedSkillsKnown);
  const [added, setAdded] = useState<{
    planId: string;
    planName: string;
    entries: readonly PlanEntry[];
  } | null>(null);

  if (failed || (fixes !== null && fixes.length === 0)) return null;

  async function add(entries: readonly PlanEntry[]) {
    const result = await target.addEntries(entries, fittingName, { name: fittingName });
    if (result.added.length === 0) return;
    setAdded({ planId: result.planId, planName: result.planName, entries: result.added });
  }

  return (
    <MakeItFitSection
      heading={t('fittings.makeItFit.section.train')}
      hint={t('fittings.makeItFit.sectionHint.train')}
    >
      {fixes === null ? (
        <p className="text-text-dim flex items-center gap-2 text-xs">
          <Spinner /> {t('fittings.makeItFit.checkingSkills')}
        </p>
      ) : (
        <SkillFixList
          fixes={fixes}
          skills={catalog?.engineSkills}
          trainedSkills={trainedSkills}
          scheduleEntriesFor={scheduleEntriesFor}
          plan={target.plans === undefined ? undefined : (targetPlan ?? null)}
          plannedLevels={plannedLevels}
          onAdd={(entries) => void add(entries)}
        />
      )}
      {added && (
        <Toast
          message={t('skills.fitCheck.addedToast', {
            count: added.entries.length,
            plan: added.planName,
          })}
          undo={{
            label: t('skills.fitCheck.addedToastUndo'),
            onUndo: () => {
              void target.removeEntries(added.planId, added.entries);
              setAdded(null);
            },
          }}
          onClose={() => setAdded(null)}
        />
      )}
    </MakeItFitSection>
  );
}
