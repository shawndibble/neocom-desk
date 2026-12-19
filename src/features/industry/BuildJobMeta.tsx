import { useTranslation } from 'react-i18next';
import { formatCount } from '@/lib/formatCount';
import { formatIskCompact } from '@/lib/isk';
import { cx } from '@/lib/cx';
import type { MakeOrBuy } from '@/engine/industry/makeOrBuy';
import type { BuildRecipe } from './subBuildPlan';
import { jobsOfRuns } from './subBuildPlan';
import { linkClassName } from './materialsTableStyle';

const META = 'text-[0.6875rem] tabular-nums';

export function AdviceText({ advice, built }: { advice: MakeOrBuy | undefined; built: boolean }) {
  const { t } = useTranslation();
  if (!advice || advice.savings <= 0) return null;
  const amount = formatIskCompact(advice.savings);
  if (built) {
    return advice.verdict === 'build' ? (
      <span className={cx(META, 'text-success')}>
        {t('industry.errands.savesVsBuying', { amount })}
      </span>
    ) : (
      <span className={cx(META, 'text-warning')}>
        {t('industry.layout.buyingSaves', { amount })}
      </span>
    );
  }
  return advice.verdict === 'build' ? (
    <span className={cx(META, 'text-success')}>
      {t('industry.layout.buildingSaves', { amount })}
    </span>
  ) : (
    <span className={cx(META, 'text-text-dim')}>
      {t('industry.layout.buildingCostsMore', { amount })}
    </span>
  );
}

export function BuildJobMeta({
  recipe,
  advice,
  chosen,
  onShowRecipe,
  name,
}: {
  recipe: BuildRecipe;
  advice: MakeOrBuy | undefined;
  chosen: boolean;
  onShowRecipe?: () => void;
  name: string;
}) {
  const { t } = useTranslation();
  const leftOverValue = recipe.unitCost === null ? null : recipe.spare * recipe.unitCost;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <span className={cx(META, 'text-text-dim')}>
        {recipe.split
          ? jobsOfRuns(t, recipe.jobRuns)
          : t('industry.subBuildRuns', { runs: formatCount(recipe.runs) })}
        {' · '}
        {t('industry.layout.makes', { formatted: formatCount(recipe.unitsMade) })}
      </span>
      <AdviceText advice={advice} built />
      {recipe.spare > 0 && (
        <span className={cx(META, 'text-warning')}>
          {leftOverValue === null
            ? t('industry.layout.leftOver', { formatted: formatCount(recipe.spare) })
            : t('industry.layout.leftOverValue', {
                formatted: formatCount(recipe.spare),
                value: formatIskCompact(leftOverValue),
              })}
        </span>
      )}
      {onShowRecipe && (
        <button
          type="button"
          aria-label={t('industry.errands.recipeFor', { material: name })}
          className={linkClassName('accent')}
          onClick={onShowRecipe}
        >
          {t('industry.errands.recipe')}
        </button>
      )}
      {chosen && <YourChoice />}
    </span>
  );
}

export function YourChoice() {
  const { t } = useTranslation();
  return <span className={cx(META, 'text-text-dim')}>{t('industry.layout.yourChoice')}</span>;
}
