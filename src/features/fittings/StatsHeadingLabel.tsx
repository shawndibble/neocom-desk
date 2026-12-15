import { useTranslation } from 'react-i18next';
import { useAppliedPlan, useSkillOverrides } from './statsConditions';

export function StatsHeadingLabel({
  hasCharacter,
  characterName,
}: {
  hasCharacter: boolean;
  characterName: string | null;
}) {
  const { t } = useTranslation();
  const skills = useSkillOverrides((state) => state.skills);
  const plan = useAppliedPlan();
  if (hasCharacter && characterName === null) return null;
  const base = hasCharacter ? skills.base : skills.base === 'all0' ? 'all0' : 'allV';
  const heading = !hasCharacter
    ? t(`fittings.stats.headingNoCharacter.${base}`)
    : plan
      ? t('fittings.stats.headingCharacter.plan', { name: characterName, plan: plan.name })
      : t(`fittings.stats.headingCharacter.${base}`, { name: characterName });
  const set = Object.keys(skills.levels).length;
  return (
    <>
      {heading}
      {set > 0 && ` · ${t('fittings.stats.headingSkillsSet', { count: set })}`}
    </>
  );
}
