import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import type { SkillPlanRecord } from '@/db';
import type { PlanEntry } from '@/engine/types';
import { cx } from '@/lib/cx';
import { formatCountdown } from '@/lib/duration';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { planTraining } from './planTraining';
import { StatNote } from './StatFacts';
import { useAppliedPlan } from './statsConditions';
import { usePlannedLevels, useTrainingSchedule } from './useTrainingSchedule';

export function AppliedPlanLine({ missing }: { missing: readonly PlanEntry[] }) {
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const plan = useAppliedPlan();
  if (characterId === null || !plan) return null;
  return <Line characterId={characterId} plan={plan} missing={missing} />;
}

function Line({
  characterId,
  plan,
  missing,
}: {
  characterId: number;
  plan: SkillPlanRecord;
  missing: readonly PlanEntry[];
}) {
  const { t } = useTranslation();
  const { catalog, trainedSkills, trainedSkillsKnown, scheduleEntriesFor } =
    useTrainingSchedule(characterId);
  const planned = usePlannedLevels(plan, catalog, trainedSkills, trainedSkillsKnown);
  const training = planTraining(plan, scheduleEntriesFor);
  const covered = missing.filter(
    (entry) => (planned.get(entry.skillTypeID) ?? 0) >= entry.targetLevel
  ).length;

  return (
    <StatNote>
      {training &&
        (training.levels === 0
          ? t('fittings.skillOverrides.planAddsNothing')
          : t('fittings.skillOverrides.planAdds', {
              count: training.levels,
              time: formatCountdown(training.seconds),
            }))}{' '}
      {missing.length > 0 &&
        catalog &&
        (covered === missing.length
          ? t('fittings.skillOverrides.covers', { count: covered })
          : t('fittings.skillOverrides.coversSome', { covered, count: missing.length }))}{' '}
      <Link
        to={`/skills/plans/${plan.id}`}
        className={cx(inlineLinkClassName, 'whitespace-nowrap')}
      >
        {t('fittings.skillOverrides.openPlan')}
      </Link>
    </StatNote>
  );
}
