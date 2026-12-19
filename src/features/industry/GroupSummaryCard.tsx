import { useTranslation } from 'react-i18next';
import * as Icon from '@/components/ui/icons';
import { iskToneClass } from '@/features/character/format';
import { cx } from '@/lib/cx';
import { formatIsk } from '@/lib/isk';
import { formatPercent } from './format';
import { hubLabel } from './groupHubLabel';
import type { GroupRollupView } from './groupRollupView';

export function GroupSummaryCard({
  view,
  planCount,
}: {
  view: GroupRollupView;
  planCount: number;
}) {
  const { t } = useTranslation();
  const { members, rollup, savings, verdict } = view;
  const buildIsCheaper = savings !== null && (verdict === 'build' || savings > 0);
  const pct =
    savings !== null && rollup.buyCost !== null && rollup.buyCost > 0
      ? (Math.abs(savings) / rollup.buyCost) * 100
      : null;
  const hub = rollup.singleHub ? hubLabel(rollup.hubIds[0]) : null;
  const comparisonKey = buildIsCheaper
    ? hub
      ? 'industry.groupVerdictCheaperAt'
      : 'industry.groupVerdictCheaper'
    : hub
      ? 'industry.groupVerdictMoreAt'
      : 'industry.groupVerdictMore';

  return (
    <div
      data-testid="group-verdict-band"
      className={cx(
        'space-y-1 rounded-xs border p-3',
        savings === null
          ? 'border-line'
          : verdict === 'build'
            ? 'border-accent-dim bg-accent/5'
            : 'border-warning/50 bg-warning/10'
      )}
    >
      <p className="text-xs text-text-dim">
        {t('industry.groupAgainstBuyingAll', { count: planCount })}
        {rollup.buyCost !== null && ` (${formatIsk(rollup.buyCost)})`}
      </p>
      <p className="text-xs text-text-dim">
        {t('industry.groupAsPicked', { count: members.filter((m) => !m.bought).length })}
      </p>
      <p
        className={cx(
          'flex items-center gap-1.5 font-semibold tabular-nums',
          savings === null ? 'text-sm' : 'text-base',
          savings === null
            ? 'text-text-dim'
            : verdict === 'unknown'
              ? 'text-warning'
              : iskToneClass(savings)
        )}
      >
        <span className="sr-only">{t('industry.acquisitionVerdictLabel')} </span>
        {savings !== null && verdict === 'build' ? (
          <Icon.Done size={Icon.ICON_SIZE.sm} aria-hidden="true" className="shrink-0" />
        ) : (
          <Icon.Warn size={Icon.ICON_SIZE.sm} aria-hidden="true" className="shrink-0" />
        )}
        {savings === null
          ? t('industry.verdictUnknown')
          : verdict === 'build'
            ? t('industry.verdictBuild', { amount: formatIsk(savings) })
            : buildIsCheaper
              ? t('industry.verdictBuildCheaper', { amount: formatIsk(savings) })
              : t('industry.verdictBuy', { amount: formatIsk(-savings) })}
      </p>
      <p className="text-xs tabular-nums text-text-dim">
        {[
          t('industry.groupCosts', { amount: formatIsk(rollup.totalCost) }),
          pct === null ? null : t(comparisonKey, { percent: formatPercent(pct), hub }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {rollup.unpriceable && (
        <p className="text-xs text-warning">{t('industry.groupUnpriceable')}</p>
      )}
    </div>
  );
}
