import { useTranslation } from 'react-i18next';
import { textActionClassName } from '@/components/ui';
import type { BuildStrategy } from '@/engine/industry/autoMakeOrBuy';
import type { MakeMethod } from '@/engine/industry/makeOrBuy';
import { CraftScopeChips, BuildStrategySelect } from './autoBuildShared';

interface BuildPlanAutoBuildControlProps {
  maxDepth: number;
  scope: readonly MakeMethod[];
  strategy?: BuildStrategy;
  choiceCount?: number;
  disabled?: boolean;
  onApply: (options: { strategy: BuildStrategy }) => void;
  onReset?: () => void;
}

export function BuildPlanAutoBuildControl({
  maxDepth,
  scope,
  strategy = 'cost-effective',
  choiceCount = 0,
  disabled,
  onApply,
  onReset,
}: BuildPlanAutoBuildControlProps) {
  const { t } = useTranslation();
  const canApply = !disabled && maxDepth > 0;

  function handleStrategyChange(next: BuildStrategy) {
    if (canApply) onApply({ strategy: next });
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="whitespace-nowrap">{t('industry.buildStrategyLabel')}</span>
      <BuildStrategySelect
        strategy={strategy}
        onChange={handleStrategyChange}
        size="sm"
        disabled={!canApply}
      />
      <CraftScopeChips scope={scope} />
      {choiceCount > 0 && onReset && (
        <span className="flex items-center gap-2 whitespace-nowrap text-text-dim">
          {t('industry.buildChoicesCount', { count: choiceCount })}
          <button
            type="button"
            className={textActionClassName()}
            aria-label={t('industry.buildChoicesResetLabel')}
            disabled={!canApply}
            onClick={onReset}
          >
            {t('industry.buildChoicesReset')}
          </button>
        </span>
      )}
    </div>
  );
}
