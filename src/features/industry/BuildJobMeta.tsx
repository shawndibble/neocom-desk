import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { IskAmount } from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { cx } from '@/lib/cx';
import type { BuildRecipe } from './subBuildPlan';
import { jobsOfRuns } from './subBuildPlan';

const META = 'text-[0.6875rem] tabular-nums';

export function BuildJobMeta({
  recipe,
  buyingSaves,
  action,
}: {
  recipe: BuildRecipe;
  buyingSaves: number | null;
  action?: ReactNode;
}) {
  const { t } = useTranslation();
  const leftOverValue = recipe.unitCost === null ? null : recipe.spare * recipe.unitCost;
  const summary = (
    <>
      {recipe.split
        ? jobsOfRuns(t, recipe.jobRuns)
        : t('industry.layout.runs', { count: recipe.runs, formatted: formatCount(recipe.runs) })}
      {' · '}
      {t('industry.layout.makes', { formatted: formatCount(recipe.unitsMade) })}
    </>
  );
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      {recipe.spare > 0 ? (
        <HintText
          className={cx(META, 'text-text-dim')}
          content={t(
            leftOverValue === null
              ? 'industry.layout.leftOverHint'
              : 'industry.layout.leftOverHintValue',
            {
              needed: formatCount(recipe.unitsMade - recipe.spare),
              made: formatCount(recipe.unitsMade),
              left: formatCount(recipe.spare),
              value: leftOverValue === null ? '' : formatIsk(leftOverValue),
            }
          )}
        >
          {summary}
        </HintText>
      ) : (
        <span className={cx(META, 'text-text-dim')}>{summary}</span>
      )}
      {buyingSaves !== null && (
        <span className={cx(META, 'text-warning')}>
          <Trans
            i18nKey="industry.layout.buyingSaves"
            components={{ amount: <IskAmount value={buyingSaves} /> }}
          />
        </span>
      )}
      {action}
    </span>
  );
}
