import { useTranslation } from 'react-i18next';
import * as Icon from '@/components/ui/icons';
import { iskToneClass } from '@/features/character/format';
import { cx } from '@/lib/cx';
import { formatIskCompact } from '@/lib/isk';
import type { GroupRollupView } from './groupRollupView';

export function GroupSummaryCard({ view }: { view: GroupRollupView }) {
  const { t } = useTranslation();
  const { rollup, savings, verdict } = view;
  const buildIsCheaper = savings !== null && (verdict === 'build' || savings > 0);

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
          : buildIsCheaper
            ? t('industry.groupVerdictBuild', { amount: formatIskCompact(savings) })
            : t('industry.groupVerdictBuy', { amount: formatIskCompact(-savings) })}
      </p>
      <p className="text-xs tabular-nums text-text-dim">
        {[
          t(
            view.members.some((member) => member.bought)
              ? 'industry.groupCostPicked'
              : 'industry.groupCostBuild',
            { amount: formatIskCompact(rollup.totalCost) }
          ),
          rollup.buyCost === null
            ? null
            : t('industry.groupCostBuy', { amount: formatIskCompact(rollup.buyCost) }),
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
