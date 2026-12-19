import { useTranslation } from 'react-i18next';
import { Panel, ValueList, ValueRow } from '@/components/ui';
import { biggestLosses } from '@/engine/industry/groupSummary';
import { formatIsk } from '@/lib/isk';
import { formatPercent } from './format';
import type { GroupPlanFigures } from './groupPlanFigures';

export function GroupBiggestLoss({ figures }: { figures: readonly GroupPlanFigures[] }) {
  const { t } = useTranslation();
  const { losses, topShare } = biggestLosses(
    figures.flatMap(({ planId, buildCost, buyCost }) =>
      buildCost === null ? [] : [{ planId, buildCost, buyCost }]
    )
  );
  if (figures.every((f) => f.buildCost === null || f.buyCost === null)) return null;
  const byId = new Map(figures.map((f) => [f.planId, f]));

  return (
    <Panel title={t('industry.groupBiggestLoss')}>
      {losses.length === 0 ? (
        <p className="text-xs text-text-dim">{t('industry.groupNoLoss')}</p>
      ) : (
        <div className="space-y-2">
          <ValueList className="text-xs">
            {losses.map(({ planId, loss }) => (
              <ValueRow
                key={planId}
                label={`${byId.get(planId)!.name} × ${byId.get(planId)!.runs}`}
                value={formatIsk(-loss)}
                tone="danger"
              />
            ))}
          </ValueList>
          {topShare !== null && (
            <p className="text-xs text-text-dim">
              {t('industry.groupLossShare', {
                name: byId.get(losses[0]!.planId)!.name,
                percent: formatPercent(topShare * 100),
              })}
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}
